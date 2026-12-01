/* MY COACH decision engine · configurable, versioned rules · no network/API calls. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.MYCOACH_ENGINE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_RULES = Object.freeze({
    sleepLowHours: 6,
    fatigueHigh: 8,
    sorenessHigh: 8,
    alcoholDowngradeThresholdG: 10,
    alcoholDowngrade: true,
    painDowngrade: true,
    proteinMin: 120,
    proteinMax: 130,
    minimumStrengthRestHours: 48,
    strengthSessionsTarget: 2
  });

  const RULE_SCHEMA = Object.freeze({
    sleepLowHours: [4, 9],
    fatigueHigh: [5, 10],
    sorenessHigh: [5, 10],
    alcoholDowngradeThresholdG: [0, 40],
    proteinMin: [80, 200],
    proteinMax: [80, 220],
    minimumStrengthRestHours: [24, 96],
    strengthSessionsTarget: [1, 4]
  });
  const BOOLEAN_RULES = ['alcoholDowngrade', 'painDowngrade'];
  const PLAN_KINDS = ['strengthA', 'strengthB', 'tennis', 'run', 'walk', 'rest', 'review'];


  function normalizeRules(input = {}) {
    const normalized = { ...DEFAULT_RULES };
    for (const [key, value] of Object.entries(input || {})) {
      if (BOOLEAN_RULES.includes(key) && typeof value === 'boolean') normalized[key] = value;
      else if (Object.prototype.hasOwnProperty.call(RULE_SCHEMA, key)) {
        const [min, max] = RULE_SCHEMA[key];
        if (typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max) normalized[key] = value;
      }
    }
    if (normalized.proteinMin > normalized.proteinMax) {
      normalized.proteinMin = DEFAULT_RULES.proteinMin;
      normalized.proteinMax = DEFAULT_RULES.proteinMax;
    }
    return normalized;
  }

  function addDays(date, count) {
    const d = new Date(`${date}T12:00:00`);
    d.setDate(d.getDate() + count);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function number(value, fallback = 0) {
    return value !== '' && value !== null && value !== undefined && Number.isFinite(Number(value)) ? Number(value) : fallback;
  }
  function dayTotals(day) {
    const meals = day?.meals || [];
    const alcohol = day?.alcohol || [];
    return {
      kcal: meals.reduce((sum, item) => sum + number(item.kcal), 0),
      protein: meals.reduce((sum, item) => sum + number(item.protein), 0),
      alcohol: alcohol.reduce((sum, item) => sum + number(item.grams), 0)
    };
  }
  function dateTimeKst(date, time) {
    const t = /^\d{2}:\d{2}$/.test(time || '') ? time : '20:00';
    return new Date(`${date}T${t}:00+09:00`).getTime();
  }
  function latestStrengthSession(date, logs, preferredTime) {
    let latest = null;
    for (const [logDate, day] of Object.entries(logs || {})) {
      if (logDate >= date) continue;
      for (const workout of day.workouts || []) {
        if (workout.type !== 'strength') continue;
        const ts = dateTimeKst(logDate, workout.start || preferredTime || '20:00');
        if (Number.isFinite(ts) && (latest === null || ts > latest)) latest = ts;
      }
    }
    return latest;
  }

  function evaluateDay({ date, plan, logs = {}, settings = {}, rules = DEFAULT_RULES, engineVersion = 1 }) {
    const activeRules = { ...DEFAULT_RULES, ...(rules || {}) };
    const p = plan || {
      kind: 'rest', title: '자율 회복일', summary: '컨디션에 따라 걷기 또는 휴식을 선택합니다.',
      reason: '지정된 기본 계획이 없습니다.', time: '편한 시간', items: [], meals: []
    };
    let kind = p.kind;
    let title = p.title;
    let summary = p.summary;
    let reason = p.reason;
    let items = JSON.parse(JSON.stringify(p.items || []));
    const adjustments = [];
    const triggers = [];
    const previousDate = addDays(date, -1);
    const currentDay = logs[date] || {};
    const previous = logs[previousDate] || {};
    const currentBody = currentDay.body || {};
    const previousBody = previous.body || {};
    const hasCheckinValue = body => ['sleep', 'fatigue', 'soreness', 'pain'].some(key => body[key] !== '' && body[key] !== null && body[key] !== undefined);
    // For a next-day plan, use the check-in attached to the previous closed day
    // when the evaluated date has no check-in of its own.
    const useCurrentCheckin = hasCheckinValue(currentBody);
    const body = useCurrentCheckin ? currentBody : previousBody;
    const checkinDate = useCurrentCheckin ? date : previousDate;
    const totals = dayTotals(previous);
    const sleep = body.sleep === '' || body.sleep === null || body.sleep === undefined ? null : number(body.sleep);
    const fatigue = body.fatigue === '' || body.fatigue === null || body.fatigue === undefined ? null : number(body.fatigue);
    const soreness = body.soreness === '' || body.soreness === null || body.soreness === undefined ? null : number(body.soreness);
    const previousWorkouts = previous.workouts || [];
    const previousDayHiitMinutes = previousWorkouts.filter(workout => workout.type === 'hiit').reduce((sum, workout) => sum + number(workout.duration, 25), 0);
    const highIntensity = ['strengthA', 'strengthB', 'run', 'tennis'].includes(kind);
    const recoverySignals = [];

    if (body.pain && activeRules.painDowngrade) {
      kind = 'rest';
      title = '통증 우선 · 고강도 운동 보류';
      summary = '통증이 기록되어 있습니다. 통증을 유발하는 근력·러닝은 보류하고 통증 없는 일상 움직임만 선택합니다.';
      reason = '통증의 위치·양상·기능 제한을 확인하지 않은 상태에서 운동을 강행하지 않습니다. 지속·악화되거나 기능 제한이 있으면 의료진 평가가 필요합니다.';
      items = [
        { name: '통증 부위·양상 확인', sets: 1, reps: '기록', rir: '-', notes: '통증을 유발하는 동작 피하기' },
        { name: '통증 없는 일상 활동', sets: 1, reps: '선택', rir: '-', notes: '증상이 나타나면 중단' }
      ];
      triggers.push('pain');
      adjustments.push('통증 신호에 따라 고강도 운동을 보류했습니다.');
    } else {
      if (sleep !== null && sleep < activeRules.sleepLowHours) recoverySignals.push(`수면 ${sleep.toFixed(1)}시간`);
      if (fatigue !== null && fatigue >= activeRules.fatigueHigh) recoverySignals.push(`피로 ${fatigue}/10`);
      if (soreness !== null && soreness >= activeRules.sorenessHigh) recoverySignals.push(`근육통 ${soreness}/10`);

      if (activeRules.alcoholDowngrade && totals.alcohol >= activeRules.alcoholDowngradeThresholdG && highIntensity) {
        kind = 'walk';
        title = '음주 다음 날 · 회복 우선';
        summary = '전날 음주 기록이 있습니다. 숙취·수면·수분 상태를 확인하고 오늘은 고강도 운동 대신 휴식 또는 편안한 걷기를 선택합니다.';
        reason = `전날 순수 알코올 ${totals.alcohol.toFixed(1)}g이 기록되었습니다. 음주 후 컨디션을 확인하고 강도를 낮춥니다. 땀으로 술을 빼려 하거나 보상 운동을 하지 않습니다.`;
        items = [
          { name: '수분·컨디션 확인', sets: 1, reps: '5분', rir: '-', notes: '어지럼·메스꺼움·심한 두통이 있으면 운동하지 않기' },
          { name: '편안한 걷기', sets: 1, reps: '10~20분', rir: '-', notes: '완전히 회복되지 않았다면 생략' }
        ];
        triggers.push('alcohol');
        adjustments.push(`전날 순수 알코올 ${totals.alcohol.toFixed(1)}g을 반영해 고강도 계획을 회복 활동으로 조정했습니다.`);
      } else if (recoverySignals.length && highIntensity) {
        kind = 'walk';
        title = '회복 지표 반영 · 강도 낮추기';
        summary = '전날 수면·피로·근육통·운동강도 기록에서 회복 부담 신호가 확인됩니다. 고강도 세션을 미루고 저강도 활동을 선택합니다.';
        reason = `판단에 사용한 신호: ${recoverySignals.join(', ')}. 오늘은 운동 강도보다 회복을 우선합니다.`;
        items = [
          { name: '가벼운 걷기', sets: 1, reps: '15~25분', rir: '-', notes: '상태가 좋지 않으면 생략' },
          { name: '가동성 운동', sets: 1, reps: '5~10분', rir: '-', notes: '통증 없는 범위' }
        ];
        triggers.push('recovery');
        adjustments.push('전날 회복 신호를 반영해 계획을 저강도로 조정했습니다.');
      }

      if (['strengthA', 'strengthB'].includes(kind)) {
        const latest = latestStrengthSession(date, logs, settings.workoutTime);
        const targetTime = dateTimeKst(date, settings.workoutTime || '20:15');
        const hoursSince = latest === null ? null : (targetTime - latest) / 3600000;
        if (hoursSince !== null && hoursSince >= 0 && hoursSince < activeRules.minimumStrengthRestHours) {
          kind = 'walk';
          title = '근력 세션 간 회복시간 확보';
          summary = '최근 근력운동과 예정된 운동 사이의 간격이 현재 설정한 최소 회복시간보다 짧습니다.';
          reason = `직전 근력운동 이후 약 ${hoursSince.toFixed(0)}시간입니다. 현재 엔진의 근력운동 간 최소 간격은 ${activeRules.minimumStrengthRestHours}시간으로 설정되어 있어 고강도 근력운동을 뒤로 미룹니다.`;
          items = [{ name: '가벼운 걷기 또는 휴식', sets: 1, reps: '20~30분', rir: '-', notes: '회복 상태에 따라 선택' }];
          triggers.push('strength_rest_interval');
          adjustments.push('근력 세션 간 최소 회복시간 기준을 적용했습니다.');
        }
      }
    }

    const protein = totals.protein;
    const nutritionNote = protein > 0 && protein < activeRules.proteinMin
      ? `전날 단백질은 ${protein.toFixed(0)}g입니다. 다음 날 점심·간식·저녁에 단백질 식품을 배분해 ${activeRules.proteinMin}~${activeRules.proteinMax}g을 목표로 합니다.`
      : `하루 단백질 ${activeRules.proteinMin}~${activeRules.proteinMax}g을 목표로 3~4회에 나누어 섭취합니다.`;
    if (protein > 0 && protein < activeRules.proteinMin) {
      triggers.push('protein_below_target');
      adjustments.push(`전날 단백질 ${protein.toFixed(0)}g을 반영해 다음 날 단백질 배분을 강조했습니다.`);
    }
    const previousPlanned = logs[previousDate] ? logs[previousDate] : null;
    const previousPlan = previousPlanned ? previousPlanned.plannedKind : null;
    if (!previous.workouts?.length && previousPlan && ['strengthA', 'strengthB', 'tennis', 'run'].includes(previousPlan)) {
      adjustments.push('전날 계획 운동의 수행 기록이 없습니다. 보상 운동을 추가하지 않고 오늘 상태에 맞춰 진행합니다.');
      triggers.push('planned_workout_not_logged');
    }
    const weekStart = addDays(date, -6);
    const weeklyStrengthSessions = Object.entries(logs).filter(([logDate]) => logDate >= weekStart && logDate < date).filter(([, log]) => (log.workouts || []).some(workout => workout.type === 'strength')).length;
    const weeklyHiitSessions = Object.entries(logs).filter(([logDate]) => logDate >= weekStart && logDate < date).reduce((sum, [, log]) => sum + (log.workouts || []).filter(workout => workout.type === 'hiit').length, 0);
    if (['strengthA', 'strengthB'].includes(kind) && weeklyStrengthSessions >= activeRules.strengthSessionsTarget) {
      adjustments.push(`최근 7일에 근력운동 ${weeklyStrengthSessions}회를 이미 기록했습니다. 주간 목표 ${activeRules.strengthSessionsTarget}회를 넘겨 추가할 경우 회복 상태를 먼저 확인합니다.`);
      triggers.push('weekly_strength_target_reached');
    } else if (['rest', 'walk'].includes(kind) && weeklyStrengthSessions < activeRules.strengthSessionsTarget && recoverySignals.length === 0) {
      adjustments.push(`최근 7일 근력운동 기록은 ${weeklyStrengthSessions}/${activeRules.strengthSessionsTarget}회입니다. 회복이 확보되면 이후 일정에 분산해 수행하고 오늘 몰아서 보충하지 않습니다.`);
      triggers.push('weekly_strength_target_context');
    }
    const missingRecoveryFields = [
      ...(sleep === null ? ['sleep'] : []),
      ...(fatigue === null ? ['fatigue'] : []),
      ...(soreness === null ? ['soreness'] : [])
    ];
    if (missingRecoveryFields.length) {
      adjustments.push(`회복 체크인(${checkinDate})에서 ${missingRecoveryFields.join(', ')} 항목이 비어 있습니다. 운동 전 실제 컨디션을 확인합니다.`);
      triggers.push('incomplete_recovery_checkin');
    }

    return {
      kind, title, summary, reason, items, nutritionNote, adjustments,
      baseKind: p.kind,
      engineVersion,
      rulesVersion: 1,
      decisionTrace: {
        evaluatedDate: date,
        previousDate,
        triggers,
        observed: { recoveryCheckinDate: checkinDate, recoveryCheckinSource: useCurrentCheckin ? 'evaluated_day' : 'previous_day_fallback', recoverySleepHours: sleep, recoveryFatigue10: fatigue, recoverySoreness10: soreness, recoveryPain: !!body.pain, missingRecoveryFields, previousDayHiitMinutes, weeklyHiitSessions, previousDayAlcoholG: Number(totals.alcohol.toFixed(1)), previousDayProteinG: Number(totals.protein.toFixed(1)), weeklyStrengthSessions, weeklyStrengthSessionsTarget: activeRules.strengthSessionsTarget },
        thresholds: { ...activeRules }
      }
    };
  }

  function validateCoachUpdate(update) {
    if (!update || typeof update !== 'object' || Array.isArray(update)) throw new Error('코칭 수정안은 JSON 객체여야 합니다.');
    if (Number(update.version) !== 2) throw new Error('지원하는 수정안 버전은 2입니다.');
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    if (!iso.test(update.effectiveDate || '')) throw new Error('effectiveDate는 YYYY-MM-DD 형식이어야 합니다.');
    if (!update.nextDayPlan || typeof update.nextDayPlan !== 'object') throw new Error('nextDayPlan이 필요합니다.');
    const plan = update.nextDayPlan;
    if (plan.date !== update.effectiveDate) throw new Error('nextDayPlan.date와 effectiveDate가 일치해야 합니다.');
    if (!PLAN_KINDS.includes(plan.kind)) throw new Error(`허용되지 않은 운동 종류입니다: ${plan.kind}`);
    if (!String(plan.title || '').trim()) throw new Error('nextDayPlan.title이 필요합니다.');
    if (typeof plan.summary !== 'string' || typeof plan.reason !== 'string') throw new Error('계획의 summary와 reason은 문자열이어야 합니다.');
    if (update.rules !== undefined && (!update.rules || typeof update.rules !== 'object' || Array.isArray(update.rules))) throw new Error('rules는 객체여야 합니다.');
    const rules = update.rules || {};
    const allowed = new Set([...Object.keys(RULE_SCHEMA), ...BOOLEAN_RULES]);
    for (const [key, value] of Object.entries(rules)) {
      if (!allowed.has(key)) throw new Error(`지원하지 않는 판단 기준: ${key}`);
      if (BOOLEAN_RULES.includes(key)) {
        if (typeof value !== 'boolean') throw new Error(`${key}는 true 또는 false여야 합니다.`);
      } else {
        const [min, max] = RULE_SCHEMA[key];
        if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(`${key}는 ${min}~${max} 범위의 숫자여야 합니다.`);
      }
    }
    const mergedRules = { ...DEFAULT_RULES, ...rules };
    if (mergedRules.proteinMin > mergedRules.proteinMax) throw new Error('proteinMin은 proteinMax보다 클 수 없습니다.');
    const items = Array.isArray(plan.items) ? plan.items : [];
    if (items.length > 20) throw new Error('운동·활동 항목은 최대 20개까지 가능합니다.');
    for (const [index, item] of items.entries()) {
      if (!item || typeof item.name !== 'string' || !item.name.trim()) throw new Error(`운동 항목 ${index + 1}의 name이 필요합니다.`);
    }
    const meals = Array.isArray(plan.meals) ? plan.meals : [];
    if (meals.length > 12 || meals.some(row => !Array.isArray(row) || row.length < 3 || row.slice(0, 3).some(v => typeof v !== 'string'))) throw new Error('meals는 [시간, 구분, 가이드] 문자열 배열이어야 합니다(최대 12개).');
    return {
      version: 2,
      effectiveDate: update.effectiveDate,
      summary: String(update.summary || '').slice(0, 1000),
      reasoning: String(update.reasoning || '').slice(0, 3000),
      rules: { ...rules },
      nextDayPlan: {
        ...plan,
        title: String(plan.title).slice(0, 120),
        summary: String(plan.summary).slice(0, 1000),
        reason: String(plan.reason).slice(0, 2000),
        time: String(plan.time || '20:15').slice(0, 40),
        items: items.map(item => ({ name: String(item.name).slice(0, 120), sets: item.sets ?? 1, reps: String(item.reps ?? ''), rir: item.rir ?? '-', notes: String(item.notes || '').slice(0, 300) })),
        meals: meals.map(row => row.slice(0, 3).map(v => String(v).slice(0, 300))),
        nutritionNote: String(plan.nutritionNote || '').slice(0, 1000)
      },
      changeLog: Array.isArray(update.changeLog) ? update.changeLog.map(x => String(x).slice(0, 300)).slice(0, 20) : [],
      followUpQuestions: Array.isArray(update.followUpQuestions) ? update.followUpQuestions.map(x => String(x).slice(0, 300)).slice(0, 10) : [],
      evidenceNotes: String(update.evidenceNotes || '').slice(0, 2000)
    };
  }

  return { DEFAULT_RULES, RULE_SCHEMA, BOOLEAN_RULES, PLAN_KINDS, normalizeRules, dayTotals, evaluateDay, validateCoachUpdate };
});
