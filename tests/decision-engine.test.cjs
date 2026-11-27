const assert = require('node:assert/strict');
const engine = require('../decision-engine.js');
const bridge = require('../coach-bridge.js');

const plan = (kind='strengthA') => ({kind,title:'Test plan',summary:'Summary',reason:'Reason',time:'20:15',items:[{name:'Squat',sets:2,reps:'8',rir:3,notes:''}],meals:[['12:00','Lunch','protein']]});

// Current-morning pain suppresses the high-intensity plan.
{
  const result = engine.evaluateDay({date:'2026-11-28',plan:plan(),logs:{'2026-11-28':{body:{pain:true,fatigue:2,soreness:2,sleep:8}}}});
  assert.equal(result.kind,'rest');
  assert.ok(result.decisionTrace.triggers.includes('pain'));
}

// Previous-day alcohol adjusts the next day's intense plan.
{
  const result = engine.evaluateDay({date:'2026-11-29',plan:plan(),logs:{
    '2026-11-28':{body:{sleep:7,fatigue:3,soreness:2},alcohol:[{grams:35.5}],workouts:[]},
    '2026-11-29':{body:{sleep:7,fatigue:3,soreness:2}}
  }});
  assert.equal(result.kind,'walk');
  assert.ok(result.decisionTrace.triggers.includes('alcohol'));
}

// Current morning sleep/fatigue is used for today's readiness, not yesterday's check-in.
{
  const result = engine.evaluateDay({date:'2026-11-30',plan:plan('run'),logs:{
    '2026-11-29':{body:{sleep:8,fatigue:2,soreness:2},workouts:[]},
    '2026-11-30':{body:{sleep:5.5,fatigue:3,soreness:2}}
  }});
  assert.equal(result.kind,'walk');
  assert.ok(result.decisionTrace.triggers.includes('recovery'));
}

// A harder-than-easy previous run is treated as a recovery signal.
{
  const result = engine.evaluateDay({date:'2026-12-01',plan:plan('strengthB'),logs:{
    '2026-11-30':{body:{sleep:7,fatigue:3,soreness:2},workouts:[{type:'run',rpe:6}]},
    '2026-12-01':{body:{sleep:7,fatigue:3,soreness:2}}
  }});
  assert.equal(result.kind,'walk');
  assert.ok(result.decisionTrace.triggers.includes('recovery'));
}

// Strength session interval is enforced using KST timestamps.
{
  const result = engine.evaluateDay({date:'2026-12-01',plan:plan('strengthB'),settings:{workoutTime:'20:15'},logs:{
    '2026-11-30':{body:{sleep:7,fatigue:3,soreness:2},workouts:[{type:'strength',start:'20:15',rpe:7}]},
    '2026-12-01':{body:{sleep:7,fatigue:3,soreness:2}}
  }});
  assert.equal(result.kind,'walk');
  assert.ok(result.decisionTrace.triggers.includes('strength_rest_interval'));
}

// Normalization rejects malformed local/cloud rule values.
{
  const normalized = engine.normalizeRules({sleepLowHours:99,proteinMin:150,proteinMax:130,arbitrary:'x',painDowngrade:false});
  assert.equal(normalized.sleepLowHours,6);
  assert.equal(normalized.proteinMin,120);
  assert.equal(normalized.proteinMax,130);
  assert.equal(normalized.painDowngrade,false);
}

// Structured coach updates accept permitted changes and reject unknown rule keys.
{
  const valid = engine.validateCoachUpdate({version:2,effectiveDate:'2026-12-02',summary:'Adjust',reasoning:'Based on logs',rules:{sleepLowHours:6.5,proteinMin:125,proteinMax:135},nextDayPlan:{date:'2026-12-02',kind:'run',title:'Easy run',summary:'Easy',reason:'Recovery is good',items:[{name:'Jog',sets:1,reps:'20m',rir:'-',notes:'Talk test'}],meals:[['12:00','Lunch','Protein + rice']]}});
  assert.equal(valid.rules.proteinMin,125);
  assert.equal(valid.nextDayPlan.date,'2026-12-02');
  assert.throws(() => engine.validateCoachUpdate({version:2,effectiveDate:'2026-12-02',rules:{arbitraryJavascript:1},nextDayPlan:{date:'2026-12-02',kind:'run',title:'x',summary:'',reason:'',items:[],meals:[]}}), /지원하지 않는 판단 기준/);
}

// Daily brief contains the close reflection, current rules and structured import contract.
{
  const state={settings:{height:176,initialWeight:69.85,initialWaist:88,goalWeight:68,workoutTime:'20:15'},engineRules:{...engine.DEFAULT_RULES},engineVersion:2,engineHistory:[],plans:{'2026-11-28':plan('walk')},logs:{'2026-11-27':{body:{weight:69.8},reflection:{concern:'Knee soreness question'},close:{status:'closed',closedAt:'2026-11-27T14:00:00.000Z',snapshot:{reflection:{concern:'Knee soreness question'}}},meals:[],workouts:[],alcohol:[]}}};
  const brief=bridge.buildDailyBrief({state,date:'2026-11-27',assessment:{kind:'walk'}});
  assert.ok(brief.includes('Knee soreness question'));
  assert.ok(brief.includes('[COACH_UPDATE_V2]'));
  assert.ok(brief.includes('minimumStrengthRestHours'));
  const tagged='[COACH_UPDATE_V2]'+JSON.stringify({version:2,effectiveDate:'2026-11-28',rules:{fatigueHigh:7},nextDayPlan:{date:'2026-11-28',kind:'walk',title:'Recovery',summary:'Easy',reason:'Based on close',items:[{name:'Walk'}],meals:[]}})+'[/COACH_UPDATE_V2]';
  assert.equal(bridge.parseCoachUpdate(tagged).rules.fatigueHigh,7);
}

console.log('MY COACH decision-engine tests passed.');
