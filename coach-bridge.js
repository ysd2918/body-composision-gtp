/* MY COACH conversation bridge · packages daily close data for the existing ChatGPT thread. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.MYCOACH_BRIDGE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const clone = value => JSON.parse(JSON.stringify(value));
  const addDays = (date, count) => {
    const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + count);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const totals = day => (globalThis.MYCOACH_ENGINE || require('./decision-engine.js')).dayTotals(day || {});

  function buildDailyBrief({ state, date, assessment }) {
    const nextDate = addDays(date, 1);
    const dates = Object.keys(state.logs || {}).filter(d => d <= date).sort().slice(-7);
    const recentRecords = dates.map(dayDate => {
      const day = state.logs[dayDate] || {};
      const t = totals(day);
      return {
        date: dayDate,
        body: clone(day.body || {}),
        reflection: clone(day.reflection || {}),
        close: day.close ? { status: day.close.status, closedAt: day.close.closedAt, snapshot: clone(day.close.snapshot || {}) } : null,
        totals: { calories_kcal: t.kcal, protein_g: t.protein, alcohol_g: Number(t.alcohol.toFixed(1)) },
        meals: clone(day.meals || []), workouts: clone(day.workouts || []), alcohol: clone(day.alcohol || [])
      };
    });
    const packet = {
      app: 'MY COACH',
      packetVersion: 2,
      exportedAt: new Date().toISOString(),
      profile: {
        height_cm: state.settings.height,
        current_reference_weight_kg: state.settings.initialWeight,
        reference_waist_cm: state.settings.initialWaist,
        goal_weight_kg: state.settings.goalWeight,
        wedding_date: '2027-01-09',
        protein_target_g: [state.engineRules.proteinMin, state.engineRules.proteinMax],
        preferred_training_time: state.settings.workoutTime,
        strength_sessions_target_per_week: state.engineRules.strengthSessionsTarget
      },
      closed_day: {
        date,
        status: state.logs[date]?.close?.status || 'not_closed',
        closed_at: state.logs[date]?.close?.closedAt || null,
        reflection: clone(state.logs[date]?.reflection || {}),
        snapshot: clone(state.logs[date]?.close?.snapshot || null)
      },
      next_day: {
        date: nextDate,
        saved_plan: clone(state.plans[nextDate] || null),
        current_engine_assessment: clone(assessment)
      },
      active_decision_engine: {
        version: state.engineVersion || 1,
        rules: clone(state.engineRules),
        rule_change_history: clone((state.engineHistory || []).slice(-10))
      },
      recent_daily_records: recentRecords,
      constraints_and_preferences: [
        '결혼식은 2027-01-09',
        '키 176cm, 현재 참조 체중 69.85kg, 초기 복부 둘레 88cm, 목표 체중 68kg',
        '운동 공백 약 3개월 후 복귀 중이며 적응 후 비교적 높은 강도를 선호',
        'Growingannanas 유튜브 전신 HIIT를 평균 약 25분 수행한다. 앱에서는 HIIT 1회를 고강도 유산소 세션 1회로 계산하며 근력 세션 수와는 별도로 집계한다.',
        '주 1회 테니스, 주 2회 근력운동을 기본으로 하되 실제 일정과 회복에 따라 변경',
        '저녁 20시 이후 운동 선호',
        '러닝을 선호하며 평소 참고 페이스는 약 5:30/km이나 이 페이스가 이지 강도인지 매번 확인 필요',
        '집 앞에 가파른 언덕이 있어 걷기·언덕 활용 가능',
        '20:4 단식은 의무가 아니며 점심을 포함해 식사창 조정 가능',
        '과식·음주·운동 누락이 있어도 보상성 단식이나 벌충 운동 금지',
        '목표는 허리둘레 감소와 근육량 회복·증가를 함께 추구'
      ]
    };

    const template = {
      version: 2,
      effectiveDate: nextDate,
      summary: '이번 마감 기록을 반영한 조정 요약',
      reasoning: '기록과 근거를 연결한 판단 설명. 근거가 불확실하면 불확실하다고 표시.',
      rules: {
        // 변경이 필요한 기준만 적는다. 그대로 둘 기준은 생략한다.
        // sleepLowHours: 6,
        // fatigueHigh: 8,
        // sorenessHigh: 8,
        // alcoholDowngradeThresholdG: 10,
        // alcoholDowngrade: true,
        // painDowngrade: true,
        // proteinMin: 120,
        // proteinMax: 130,
        // minimumStrengthRestHours: 48,
        // strengthSessionsTarget: 2
      },
      nextDayPlan: {
        date: nextDate,
        kind: 'strengthA|strengthB|tennis|run|walk|rest|review',
        title: '다음 날 계획 제목',
        summary: '실행 개요',
        reason: '이 사용자의 기록과 현재 기준에 연결된 판단 근거',
        time: '20:15 이후',
        items: [{ name: '운동명 또는 회복 활동', sets: 2, reps: '8~10', rir: 3, notes: '실행·중단 기준' }],
        meals: [['12:00', '점심', '음식·대략적인 단백질 배분']],
        nutritionNote: '식사창, 단백질 및 운동 전후 영양 조정'
      },
      changeLog: ['변경한 판단 기준과 변경 이유'],
      followUpQuestions: [],
      evidenceNotes: '확인한 가이드라인·논문 출처와 근거 수준. 일반적 근거와 개인화 판단을 분리.'
    };

    return [
      '나는 MY COACH의 개인 맞춤형 코칭을 위해 매일 데이터를 전달한다. 오늘 기록을 평가하고 다음 날 계획과 앱의 판단 엔진 기준을 함께 검토해줘.',
      '',
      '중요한 원칙:',
      '- 성공/실패를 평가하거나 비난하지 말고, 실제 데이터에서 다음 최선의 행동을 정한다.',
      '- 과식·음주·운동 누락을 벌충하려는 단식이나 과도한 운동을 처방하지 않는다.',
      '- 하루 체중 변화만으로 열량을 급격히 줄이지 않는다. 허리둘레와 측정 조건, 식사·음주·수면·운동을 함께 해석한다.',
      '- 통증, 비정상적인 증상, 수면과 회복을 운동 의욕보다 우선한다. 진단을 추정하지 않는다.',
      '- 근력운동은 적응 상태가 양호하면 점진적으로 중량·세트·강도를 높이되, 운동 공백과 최근 훈련량을 고려한다.',
      '- 사용자는 RPE를 기록하지 않는다. RIR도 직접 입력하지 않는다. 동일 운동의 날짜별 중량·반복 수, 한 세션 내 세트 간 중량·반복 변화와 과거 수행 추세를 비교해 RIR을 코치가 추정한다. 실패 지점이나 실제 반복 여유를 확인할 수 없는 데이터만으로 RIR을 확정하지 말고, 추정치와 신뢰도를 표시하거나 판단 불가로 둔다.',
      '- HIIT 기록은 기본 25분, 고강도 유산소 세션 1회로 계산한다. 이는 주간 근력운동 횟수에 포함하지 않는다. 저충격·초급 영상 또는 실제 수행시간이 다르면 기록의 duration과 메모를 우선한다.',
      '- 근육량 증가를 위해 단백질 총량과 분배, 충분한 에너지·탄수화물, 회복을 함께 고려한다.',
      '- 20:4를 고집하지 않는다. 업무, 저녁 훈련, 단백질 분배를 고려해 식사 시간을 정한다.',
      '- 최신·전문 근거가 중요한 판단은 신뢰할 만한 가이드라인이나 논문을 확인하고, 일반적 근거·개인화 추론·불확실성을 구분한다.',
      '- 앱의 기준은 코드 실행이 아니라 아래 허용된 숫자/불리언 설정으로만 수정한다. 지원하지 않는 키나 코드를 제안하지 않는다.',
      '- 수정할 필요가 없는 판단 기준은 rules에서 생략한다. 기존 기준을 유지한다.',
      '- closed_day.status가 closed가 아니라면 최종 마감 자료가 아닌 것으로 취급하고, 기록이 불완전할 수 있음을 명시한다.',
      '',
      '아래 데이터를 먼저 평가한 다음, 사용자 의견·목표·현실적 제약을 반영해 다음 날의 최선의 계획을 제안해줘.',
      '답변에는 ① 오늘의 평가 ② 핵심 이슈와 필요한 확인 ③ 다음 날 계획 ④ 엔진 기준을 바꾸거나 유지하는 이유 ⑤ 근거와 불확실성을 포함해줘.',
      '마지막에는 아래 [COACH_UPDATE_V2] JSON을 반드시 포함해줘. JSON 바깥의 설명은 자유롭게 해도 된다.',
      '허용 가능한 rules 키: sleepLowHours(4~9), fatigueHigh(5~10), sorenessHigh(5~10), alcoholDowngradeThresholdG(0~40), alcoholDowngrade(boolean), painDowngrade(boolean), proteinMin(80~200), proteinMax(80~220), minimumStrengthRestHours(24~96), strengthSessionsTarget(1~4). proteinMin은 proteinMax 이하여야 한다.',
      'nextDayPlan.kind는 strengthA, strengthB, tennis, run, walk, rest, review 중 하나를 정확히 선택한다. 템플릿의 안내용 placeholder를 그대로 출력하지 말고 반드시 실제 값으로 바꾼다. effectiveDate와 nextDayPlan.date는 반드시 일치시킨다.',
      '',
      '[MY_COACH_DAILY_PACKET_V2]',
      JSON.stringify(packet, null, 2),
      '[/MY_COACH_DAILY_PACKET_V2]',
      '',
      '[COACH_UPDATE_V2]',
      JSON.stringify(template, null, 2),
      '[/COACH_UPDATE_V2]'
    ].join('\n');
  }

  function parseCoachUpdate(text) {
    const match = String(text || '').match(/\[COACH_UPDATE_V2\]([\s\S]*?)\[\/COACH_UPDATE_V2\]/);
    if (!match) throw new Error('[COACH_UPDATE_V2] ... [/COACH_UPDATE_V2] 블록이 없습니다.');
    let parsed;
    try { parsed = JSON.parse(match[1].trim()); }
    catch (error) { throw new Error(`코칭 수정안 JSON을 읽지 못했습니다: ${error.message}`); }
    const engine = globalThis.MYCOACH_ENGINE || require('./decision-engine.js');
    return engine.validateCoachUpdate(parsed);
  }

  return { buildDailyBrief, parseCoachUpdate };
});
