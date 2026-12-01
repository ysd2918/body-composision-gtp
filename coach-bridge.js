/* MY COACH conversation bridge · compact, loss-aware coaching handoff. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.MYCOACH_BRIDGE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const clone = value => JSON.parse(JSON.stringify(value));
  const addDays = (date, count) => {
    const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + count);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  const totals = day => (globalThis.MYCOACH_ENGINE || require('./decision-engine.js')).dayTotals(day || {});
  const empty = value => value === undefined || value === null || value === '' ||
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0);
  function compact(value) {
    if (Array.isArray(value)) return value.map(compact).filter(v => !empty(v));
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, compact(v)]).filter(([, v]) => !empty(v)));
    }
    return value;
  }
  function compactDay(day, dayDate, detail) {
    const t = totals(day);
    const out = {
      date: dayDate,
      body: compact(clone(day.body || {})),
      reflection: compact(clone(day.reflection || {})),
      totals: {
        food_kcal: Number(t.kcal.toFixed(0)),
        protein_g: Number(t.protein.toFixed(1)),
        alcohol_g: Number(t.alcohol.toFixed(1)),
        alcohol_kcal_est: Number((t.alcohol * 7).toFixed(0)),
        estimated_total_kcal: Number((t.kcal + t.alcohol * 7).toFixed(0))
      },
      workouts: (day.workouts || []).map(w => compact({
        type: w.type, category: w.category, name: w.name, duration_min: w.duration,
        sets: w.sets, reps: w.reps, weight_kg: w.weight, set_details: w.setDetails,
        distance_km: w.distance, pace: w.pace, start: w.start,
        intensity: w.intensityClass, session_count: w.sessionCount, note: w.note
      })),
      alcohol: (day.alcohol || []).map(a => compact({
        name: a.name, volume_ml: a.ml, abv_percent: a.abv, ethanol_g: a.grams, note: a.note
      }))
    };
    if (detail) out.meals = (day.meals || []).map(m => compact({
      time: m.time, type: m.type, name: m.name, kcal: m.kcal,
      protein_g: m.protein, carbs_g: m.carbs, fat_g: m.fat, note: m.note
    }));
    else {
      out.meal_summary = (day.meals || []).map(m => m.name).filter(Boolean);
      delete out.reflection;
    }
    if (day.close?.status) out.close_status = day.close.status;
    return compact(out);
  }

  function buildDailyBrief({ state, date, assessment }) {
    const nextDate = addDays(date, 1);
    const dates = Object.keys(state.logs || {}).filter(d => {
      if (d > date) return false;
      const day = state.logs[d] || {};
      return d === date || Object.keys(day.body || {}).some(k => day.body[k] !== '' && day.body[k] !== null && day.body[k] !== undefined) ||
        (day.meals || []).length > 0 || (day.workouts || []).length > 0 || (day.alcohol || []).length > 0 ||
        Object.values(day.reflection || {}).some(v => v !== '' && v !== null && v !== undefined) || !!day.close;
    }).sort();
    const recentDates = dates.slice(-7);
    const recentRecords = recentDates.map((dayDate, index) => {
      const day = state.logs[dayDate] || {};
      return compactDay(day, dayDate, index >= recentDates.length - 4);
    });
    const olderDates = dates.slice(0, -7);
    const olderDays = olderDates.map(d => state.logs[d] || {});
    const olderSummary = olderDays.length ? {
      period: [olderDates[0], olderDates[olderDates.length - 1]],
      logged_days: olderDays.length,
      weight_kg: olderDays.map(d => d.body?.weight).filter(v => v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number),
      waist_cm: olderDays.map(d => d.body?.waist).filter(v => v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number),
      average_protein_g: Number((olderDays.reduce((s, d) => s + totals(d).protein, 0) / olderDays.length).toFixed(1)),
      alcohol_days: olderDays.filter(d => totals(d).alcohol > 0).length,
      alcohol_total_g: Number(olderDays.reduce((s, d) => s + totals(d).alcohol, 0).toFixed(1)),
      workout_counts: olderDays.reduce((acc, d) => {
        for (const w of d.workouts || []) acc[w.type || 'other'] = (acc[w.type || 'other'] || 0) + 1;
        return acc;
      }, {})
    } : null;

    const packet = compact({
      app: 'MY COACH',
      packetVersion: 3,
      date,
      profile: {
        height_cm: state.settings.height,
        reference_weight_kg: state.settings.initialWeight,
        reference_waist_cm: state.settings.initialWaist,
        goal_weight_kg: state.settings.goalWeight,
        wedding_date: '2027-01-09',
        protein_target_g: [state.engineRules.proteinMin, state.engineRules.proteinMax],
        training_time: state.settings.workoutTime,
        strength_target_per_week: state.engineRules.strengthSessionsTarget
      },
      closed_day: {
        status: state.logs[date]?.close?.status || 'not_closed',
        closed_at: state.logs[date]?.close?.closedAt
      },
      next_day: {
        date: nextDate,
        saved_plan: clone(state.plans[nextDate] || null),
        engine_assessment: clone(assessment)
      },
      engine: {
        version: state.engineVersion || 1,
        rules: clone(state.engineRules),
        recent_changes: clone((state.engineHistory || []).slice(-3))
      },
      recent_daily_records: recentRecords,
      older_history_summary: olderSummary,
      coaching_context: [
        '목표: 허리둘레 감소와 근육량 회복·증가를 함께 추구.',
        '운동 공백 약 3개월 후 복귀 중. 주 2회 근력, 주 1회 테니스가 기본이며 HIIT는 근력 횟수와 별도 집계.',
        '주간 테니스 30분은 랠리 중심의 고강도 인터벌 세션으로 취급. 테니스 당일 추가 HIIT·인터벌 러닝 금지.',
        'HIIT는 보통 Growingannanas 영상 약 25분. 실제 duration과 메모가 있으면 기록 우선.',
        '저녁 20시 이후 운동 선호. 러닝은 페이스보다 대화 가능 강도와 회복 반응을 우선.',
        '20:4 단식은 의무가 아니며 업무·훈련·단백질 분배에 맞춰 식사창 조정.',
        '단백질 목표는 총량뿐 아니라 3~4회 분배, 충분한 에너지·탄수화물·회복을 함께 고려.',
        '과식·음주·운동 누락에 대한 보상성 단식이나 과도한 운동 금지.'
      ]
    });

    const template = {
      version: 2,
      effectiveDate: nextDate,
      summary: '',
      reasoning: '',
      rules: {},
      nextDayPlan: {
        date: nextDate,
        kind: 'strengthA|strengthB|tennis|run|walk|rest|review',
        title: '',
        summary: '',
        reason: '',
        time: '20:15 이후',
        items: [],
        meals: [],
        nutritionNote: ''
      },
      changeLog: [],
      followUpQuestions: [],
      evidenceNotes: ''
    };

    return [
      'MY COACH 일일 코칭 자료다. 데이터를 평가하고 다음 날 계획을 제안해줘.',
      '',
      '핵심 원칙:',
      '- 비난·성공실패 평가 금지. 데이터에 근거해 다음 최선의 행동을 정한다.',
      '- 단일 체중 변화만으로 열량을 급격히 조정하지 말고 허리·측정조건·식사·음주·수면·운동을 함께 본다.',
      '- 통증·이상 증상·수면·회복을 의욕보다 우선하며 진단하지 않는다.',
      '- 근력은 운동 공백과 최근 훈련량을 고려해 점진적으로 진행한다.',
      '- RPE/RIR은 사용자가 입력하지 않는다. 기록으로 추정할 때는 추정치와 신뢰도를 밝히고, 근거가 부족하면 판단 불가로 둔다.',
      '- HIIT와 테니스는 고강도 유산소로 근력 횟수와 별도 집계한다. 테니스는 이미 고강도이므로 같은 날 추가 고강도 유산소를 권하지 않는다.',
      '- 최신 근거가 중요한 판단은 신뢰할 수 있는 가이드라인·논문을 확인하고 일반 근거, 개인화 추론, 불확실성을 구분한다.',
      '- 마감 상태가 closed가 아니면 미완료 자료로 취급한다.',
      '- 바뀔 필요가 없는 엔진 기준은 rules에서 생략한다. 허용 키만 사용한다.',
      '',
      '최근 4일은 상세 기록, 그 이전 최근 3일은 요약이다. 더 오래된 기록은 추세 통계만 제공한다. 빈 값은 생략했다. kcal는 음식 열량과 에탄올 추정 열량을 구분하며 총량에 에탄올 열량을 포함했다(에탄올 g × 7 kcal).',
      '먼저 기록의 누락·불일치·이상 신호를 확인한 뒤 ① 짧은 평가 ② 핵심 이슈 ③ 다음 날 실행 계획 ④ 엔진 기준 변경 여부 ⑤ 근거·불확실성을 간결하게 답해줘.',
      '답변은 핵심 위주로 작성하고 반복적인 프로필 설명이나 기록 재나열은 피한다.',
      '마지막에 아래 COACH_UPDATE_V2 블록을 반드시 출력한다. 템플릿의 안내용 kind를 실제 값으로 바꾸고, 변경 없는 rules는 빈 객체로 둔다.',
      '허용 rules: sleepLowHours(4~9), fatigueHigh(5~10), sorenessHigh(5~10), alcoholDowngradeThresholdG(0~40), alcoholDowngrade(boolean), painDowngrade(boolean), proteinMin(80~200), proteinMax(80~220), minimumStrengthRestHours(24~96), strengthSessionsTarget(1~4). proteinMin은 proteinMax 이하여야 한다.',
      'nextDayPlan.kind는 strengthA, strengthB, tennis, run, walk, rest, review 중 하나. effectiveDate와 nextDayPlan.date는 일치해야 한다.',
      '',
      '[MY_COACH_DAILY_PACKET_V3]',
      JSON.stringify(packet),
      '[/MY_COACH_DAILY_PACKET_V3]',
      '',
      '[COACH_UPDATE_V2]',
      JSON.stringify(template),
      '[/COACH_UPDATE_V2]'
    ].join('\n');
  }

  function parseCoachUpdate(text) {
    const match = String(text || '').match(/\[COACH_UPDATE_V2\]([\s\S]*?)\[\/COACH_UPDATE_V2\]/);
    if (!match) throw new Error('[COACH_UPDATE_V2] ... [/COACH_UPDATE_V2] 블록이 없습니다.');
    let parsed;
    try { parsed = JSON.parse(match[1].trim()); }
    catch (error) { throw new Error('코칭 수정안 JSON을 읽지 못했습니다: ' + error.message); }
    const engine = globalThis.MYCOACH_ENGINE || require('./decision-engine.js');
    return engine.validateCoachUpdate(parsed);
  }

  return { buildDailyBrief, parseCoachUpdate };
});
