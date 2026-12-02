/* MY COACH · local-first PWA + optional Supabase sync. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const DAY = 86400000;
  const START = '2026-11-27';
  const END = '2026-12-03';
  const WEDDING = '2027-01-09';
  const KST = 'Asia/Seoul';
  let reflectionSaveTimer = null;
  let bodySaveTimer = null;
  const KIND_LABELS = { strengthA:'근력 A', strengthB:'근력 B', tennis:'테니스', run:'러닝', walk:'걷기·회복', rest:'휴식', review:'주간 평가' };
  const EXERCISE_LABELS = { strength:'근력운동', hiit:'HIIT · 고강도 유산소', tennis:'테니스', run:'러닝', walk:'걷기·언덕 걷기', mobility:'가동성·자세 운동', rest:'휴식' };

  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  };
  const addDays = (date, n) => {
    const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate()+n);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  };
  const fmtDate = (iso, opts={month:'numeric',day:'numeric',weekday:'short'}) => {
    if (!iso) return '';
    return new Intl.DateTimeFormat('ko-KR',opts).format(new Date(`${iso}T12:00:00`));
  };
  const num = (v, fallback=0) => Number.isFinite(Number(v)) && v !== '' ? Number(v) : fallback;
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const ENGINE = window.MYCOACH_ENGINE;
  const BRIDGE = window.MYCOACH_BRIDGE;
  if (!ENGINE || !BRIDGE) throw new Error('코칭 엔진 파일을 불러오지 못했습니다.');
  const escapeHtml = (s='') => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const uid = () => (crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

  const defaultPlans = {
    '2026-11-27': { kind:'strengthA', title:'근력 A · 전신 적응', summary:'3개월 공백 후 첫 주입니다. 자세와 반복 여유를 확인하면서 전신 기본 동작을 수행합니다.', reason:'첫 주는 근육통과 관절 반응을 확인하는 단계입니다. 첫 세트부터 무게를 밀어붙이지 않고 RIR 3~4를 확보합니다.', time:'20:15 이후', items:[
      {name:'바벨 백스쿼트',sets:2,reps:'8',rir:4,notes:'마지막 반복까지 자세 유지'},
      {name:'바벨 루마니안 데드리프트',sets:2,reps:'8',rir:4,notes:'햄스트링 신장감, 허리 중립'},
      {name:'덤벨 플로어 프레스',sets:2,reps:'10',rir:3,notes:'어깨 통증 없는 범위'},
      {name:'바벨 벤트오버 로우',sets:2,reps:'10',rir:3,notes:'몸통 고정, 승모근 으쓱임 방지'},
      {name:'데드버그',sets:2,reps:'8/측',rir:'-',notes:'허리 뜨지 않게 호흡'}
    ], meals:[['12:00','점심','살코기 150g + 밥 150g + 채소'],['16:00','단백질 간식','WPI 또는 달걀·두부 등 단백질 25~30g'],['18:30','저녁','생선·살코기 150~180g + 밥 + 채소'],['21:45','운동 후','WPI 25~30g + 바나나 1개']] },
    '2026-11-28': { kind:'walk', title:'회복 · 활동량 확보', summary:'근력운동 후 회복을 우선합니다. 통증 없는 범위에서 걷기와 가동성 운동만 수행합니다.', reason:'휴식일은 근육 회복과 다음 운동의 질을 확보하는 날입니다. 운동을 보충하려고 강도를 추가하지 않습니다.', time:'편한 시간', items:[{name:'가벼운 걷기',sets:1,reps:'30분',rir:'-',notes:'편안한 호흡'},{name:'고관절·흉추 가동성',sets:1,reps:'10분',rir:'-',notes:'통증 없는 범위'}], meals:[['12:00','점심','생선 또는 살코기 + 밥 + 채소'],['16:00','간식','단백질 25~30g'],['19:00','저녁','닭고기·소고기·생선 + 밥 + 채소']] },
    '2026-11-29': { kind:'tennis', title:'테니스 · 고강도 유산소', summary:'테니스 30분을 주간 고강도 활동으로 취급합니다. 추가 러닝이나 인터벌은 하지 않습니다.', reason:'테니스가 이미 고강도 세션이므로 별도 고강도 유산소를 중복하지 않아 회복 여력을 확보합니다.', time:'고정 일정에 맞춤', items:[{name:'동적 준비운동',sets:1,reps:'10분',rir:'-',notes:'발목·고관절·어깨'}, {name:'테니스',sets:1,reps:'30분',rir:'-',notes:'세션 강도 기록'}, {name:'가벼운 걷기',sets:1,reps:'5분',rir:'-',notes:'마무리'}], meals:[['운동 1~2시간 전','운동 전 식사','탄수화물 + 단백질 25~35g'],['운동 후','회복 식사','단백질 35~40g + 밥'],['저녁','일반식','하루 단백질 120g 이상']] },
    '2026-11-30': { kind:'walk', title:'회복 · 저강도 활동', summary:'테니스 후 피로를 확인합니다. 피로가 크면 걷기 시간을 줄이고 휴식합니다.', reason:'고강도 세션 다음 날은 회복 상태에 따라 저강도 활동을 선택합니다. 피로가 쌓이면 활동을 추가하지 않습니다.', time:'편한 시간', items:[{name:'가벼운 걷기',sets:1,reps:'25~35분',rir:'-',notes:'다리 피로 시 10~15분으로 축소'}, {name:'자세·가동성 루틴',sets:1,reps:'10분',rir:'-',notes:'편안한 범위'}], meals:[['12:00','점심','소고기·닭고기 + 밥 + 채소'],['16:00','간식','단백질 25~30g'],['18:30','저녁','생선 또는 두부·달걀 중심 식사']] },
    '2026-12-01': { kind:'strengthB', title:'근력 B · 하체 후면·상체', summary:'첫 세션 반응이 양호할 때 진행합니다. 세트 수는 2세트로 유지하고 RIR 3~4를 확보합니다.', reason:'복귀 초기에 중량보다 동작 품질과 회복 반응을 먼저 확인합니다. 불편감이 있으면 해당 동작은 대체하거나 생략합니다.', time:'20:15 이후', items:[
      {name:'불가리안 스플릿 스쿼트',sets:2,reps:'8/측',rir:4,notes:'균형과 무릎 정렬'},
      {name:'바벨 글루트 브리지',sets:2,reps:'10',rir:4,notes:'허리 과신전 없이 둔근 수축'},
      {name:'푸시업',sets:2,reps:'8~12',rir:3,notes:'가능한 범위에서'},
      {name:'원암 덤벨 로우',sets:2,reps:'10/측',rir:3,notes:'몸통 회전 최소화'},
      {name:'덤벨 리버스 플라이',sets:2,reps:'12~15',rir:4,notes:'가벼운 중량, 견갑 조절'},
      {name:'사이드 플랭크',sets:2,reps:'30초/측',rir:'-',notes:'골반 정렬'}
    ], meals:[['12:00','점심','단백질 35~40g + 밥 + 채소'],['16:00','간식','단백질 20~25g'],['18:30','저녁','단백질 35~40g + 밥'],['21:45','운동 후','단백질 25~30g']] },
    '2026-12-02': { kind:'run', title:'이지 러닝 · 유산소 적응', summary:'걷기 5분 → 가벼운 조깅 3분 + 걷기 1분 × 5회 → 걷기 5분. 대화 가능한 강도입니다.', reason:'현재 5:30/km가 어느 강도인지 확인되지 않았으므로 페이스를 목표로 삼지 않습니다. 이번 주는 심폐·하지 조직의 반응을 확인합니다.', time:'20:00 이후 또는 편한 시간', items:[{name:'준비 걷기',sets:1,reps:'5분',rir:'-',notes:'가볍게'}, {name:'조깅 3분 + 걷기 1분',sets:5,reps:'20분',rir:'-',notes:'RPE 3~4/10, 대화 가능'}, {name:'마무리 걷기',sets:1,reps:'5분',rir:'-',notes:'가파른 내리막 달리기 금지'}], meals:[['12:00','점심','살코기 150g + 밥 + 채소'],['16:00','간식','단백질 25~30g'],['18:30','저녁','생선·닭고기 + 밥'],['러닝 후','회복','단백질 부족 시 보충제 25~30g']] },
    '2026-12-03': { kind:'review', title:'회복 · 1주차 평가', summary:'가벼운 걷기 30분 또는 완전 휴식. 아침 체중·복부 둘레를 측정하고 한 주 적응 결과를 평가합니다.', reason:'첫 주의 목적은 훈련 가능성을 확인하는 것입니다. 근육통·통증·수면·운동 수행을 함께 확인해 다음 주 운동량을 결정합니다.', time:'아침 측정 / 편한 시간', items:[{name:'아침 체중 측정',sets:1,reps:'1회',rir:'-',notes:'기상 후 화장실, 공복'}, {name:'복부 둘레 측정',sets:1,reps:'1회',rir:'-',notes:'가장 돌출된 부위, 동일 위치'}, {name:'가벼운 걷기',sets:1,reps:'30분',rir:'-',notes:'피로가 있으면 생략'}], meals:[['12:00','점심','일반식 + 단백질 식품'],['16:00','간식','필요 시 단백질 보충'],['18:30','저녁','일반식, 과식 없이 충분히']] }
  };

  const initialData = () => ({
    version:2,
    settings:{height:176,initialWeight:69.85,initialWaist:88,goalWeight:68,proteinMin:120,proteinMax:130,workoutTime:'20:15',tennisDay:0,supabaseUrl:window.APP_CONFIG?.supabaseUrl||'',supabaseKey:window.APP_CONFIG?.supabaseAnonKey||'',_updatedAt:null,syncPending:false},
    plans:clone(defaultPlans),
    logs:{'2026-11-27':{body:{weight:69.85,waist:88,sleep:'',steps:'',fatigue:3,soreness:2,pain:false,note:'초기 기준 기록'},meals:[],workouts:[],alcohol:[],reflection:{},close:null,updatedAt:'2026-11-27T00:00:00.000Z',syncPending:false}},
    engineVersion:1,engineRules:clone(ENGINE.DEFAULT_RULES),engineHistory:[]
  });
  let state = initialData();
  let selectedDate = todayISO();
  let supabaseClient = null;
  let currentUser = null;
  let pendingPlan = null;
  let dbPromise = null;

  function openDB(){
    if (!('indexedDB' in window)) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(resolve => {
      const req = indexedDB.open('my-coach-db',1);
      req.onupgradeneeded = () => { const db=req.result; if(!db.objectStoreNames.contains('state')) db.createObjectStore('state'); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
    return dbPromise;
  }
  async function loadLocal(){
    let stored = null;
    const db = await openDB();
    if(db){
      stored = await new Promise(resolve=>{const tx=db.transaction('state','readonly');const req=tx.objectStore('state').get('main');req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>resolve(null);});
    }
    if(!stored){try{stored=JSON.parse(localStorage.getItem('my-coach-state')||'null');}catch{stored=null;}}
    if(stored && (stored.version===1 || stored.version===2)){
      const base=initialData();
      state={...base,...stored,version:2,settings:{...base.settings,...stored.settings},plans:{...clone(defaultPlans),...(stored.plans||{})},logs:stored.logs||{},engineVersion:Math.max(1,num(stored.engineVersion,1)),engineRules:ENGINE.normalizeRules(stored.engineRules||{proteinMin:num(stored.settings?.proteinMin,120),proteinMax:num(stored.settings?.proteinMax,130)}),engineHistory:Array.isArray(stored.engineHistory)?stored.engineHistory:[]};
      if(!stored.engineRules){state.engineRules.proteinMin=num(state.settings.proteinMin,120);state.engineRules.proteinMax=num(state.settings.proteinMax,130);}
      for(const day of Object.values(state.logs)){day.reflection ||= {};day.close ||= null;day.meals ||= [];day.workouts ||= [];day.alcohol ||= [];}
    }
    await saveLocal(false);
  }
  async function saveLocal(showToast=false){
    const snapshot=clone(state);
    const db=await openDB();
    if(db){await new Promise(resolve=>{const tx=db.transaction('state','readwrite');tx.objectStore('state').put(snapshot,'main');tx.oncomplete=resolve;tx.onerror=resolve;});}
    try{localStorage.setItem('my-coach-state',JSON.stringify(snapshot));}catch{}
    if(showToast) toast('기기에 저장했습니다.');
  }
  function touchDay(date){
    if(!state.logs[date]) state.logs[date]={body:{},meals:[],workouts:[],alcohol:[],updatedAt:null,syncPending:false};
    const day=state.logs[date]; day.body ||= {};day.meals ||= [];day.workouts ||= [];day.alcohol ||= [];day.reflection ||= {};
    day.plannedKind ||= state.plans[date]?.kind || null;
    return day;
  }
  async function commitDay(date, options={}){
    const day=touchDay(date);
    if(day.close?.status==='closed' && !options.preserveClose){day.close.status='updated_after_close';day.close.updatedAfterCloseAt=new Date().toISOString();}
    day.updatedAt=new Date().toISOString();day.syncPending=true;
    await saveLocal();
    if(currentUser && supabaseClient){try{await syncOneDay(date);}catch(e){console.warn('Saved locally; cloud sync will retry',e);toast('기기에는 저장했습니다. 클라우드 동기화는 재시도합니다.');}}
    renderAll();
  }
  async function commitSettings(){
    state.settings._updatedAt=new Date().toISOString();state.settings.syncPending=true;
    await saveLocal();
    if(currentUser&&supabaseClient){try{await syncSettings();}catch(e){console.warn('Settings saved locally; cloud sync will retry',e);toast('설정은 기기에 저장했습니다. 클라우드 동기화는 재시도합니다.');}}
  }
  function toast(message){const el=$('toast');el.textContent=message;el.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(()=>el.classList.remove('show'),2600);}

  function currentPlan(date){
    return state.plans[date] || {kind:'rest',title:'자율 회복일',summary:'계획된 고강도 운동이 없습니다. 컨디션에 맞춰 걷기 또는 휴식을 선택합니다.',reason:'새 주간 계획이 아직 지정되지 않았습니다. 오늘의 상태를 확인한 뒤 다음 계획을 정합니다.',time:'편한 시간',items:[{name:'컨디션 확인',sets:1,reps:'5분',rir:'-',notes:'수면·피로·근육통 점검'},{name:'가벼운 걷기 또는 휴식',sets:1,reps:'20~30분',rir:'-',notes:'상태에 맞게 선택'}],meals:[['12:00','점심','단백질 식품 + 밥 + 채소'],['16:00','간식','필요 시 단백질 보충'],['18:30','저녁','균형 잡힌 일반식']]};
  }
  function dayTotals(day){
    const meals=day?.meals||[],alc=day?.alcohol||[];
    return {kcal:meals.reduce((s,x)=>s+num(x.kcal),0),protein:meals.reduce((s,x)=>s+num(x.protein),0),carbs:meals.reduce((s,x)=>s+num(x.carbs),0),fat:meals.reduce((s,x)=>s+num(x.fat),0),alcohol:alc.reduce((s,x)=>s+num(x.grams),0)};
  }
  function evaluateDay(date){
    return ENGINE.evaluateDay({date,plan:currentPlan(date),logs:state.logs,settings:state.settings,rules:state.engineRules,engineVersion:state.engineVersion});
  }

  function renderAll(){
    $('topbar-date').textContent=fmtDate(todayISO(),{year:'numeric',month:'long',day:'numeric',weekday:'long'});
    $('selected-date').value=selectedDate;$('record-date').value=selectedDate;
    renderDashboard();renderRecord();renderWeekEditor();renderProfile();renderCoach();updateSyncUI();
  }
  function renderDashboard(){
    const plan=evaluateDay(selectedDate),day=touchDay(selectedDate),tot=dayTotals(day),body=day.body;
    $('plan-kind').textContent=KIND_LABELS[plan.kind]||'오늘 계획';
    $('recommendation-title').textContent=plan.title;$('recommendation-summary').textContent=plan.summary;$('recommendation-reason').textContent=plan.reason;
    $('recommendation-metrics').innerHTML=`<span class="metric-chip">운동: ${escapeHtml(KIND_LABELS[plan.kind]||plan.kind)}</span><span class="metric-chip">단백질: ${state.engineRules.proteinMin}~${state.engineRules.proteinMax}g</span><span class="metric-chip">엔진 v${state.engineVersion}</span>`;
    $('checkin-date-label').textContent=fmtDate(selectedDate);
    $('today-weight').textContent=body.weight!==undefined&&body.weight!==''?`${num(body.weight).toFixed(2)}kg`:'미입력';
    $('today-waist').textContent=body.waist!==undefined&&body.waist!==''?`${num(body.waist).toFixed(1)}cm`:isMeasureDay(selectedDate)?'측정 필요':'측정 예정일에 입력';
    $('today-protein').textContent=`${tot.protein.toFixed(0)} / ${state.settings.proteinMin}g`;
    $('today-kcal').textContent=tot.kcal>0?`${tot.kcal.toFixed(0)} kcal`:'미입력';
    $('today-training').textContent=day.workouts.length?`${day.workouts.length}건 기록`:'미기록';
    $('today-alcohol').textContent=`${tot.alcohol.toFixed(1)}g`;
    $('day-close-status').textContent=day.close?.status==='closed'?'마감 완료':day.close?.status==='updated_after_close'?'마감 후 기록 변경 · 재마감 필요':day.close?.status==='reopened'?'재개 상태':'미마감';
    $('workout-time').textContent=currentPlan(selectedDate).time||'편한 시간';
    $('workout-plan-list').innerHTML=(plan.items||[]).map((it,i)=>`<div class="plan-item"><span class="plan-number">${i+1}</span><div><strong>${escapeHtml(it.name)}</strong><small>${escapeHtml(String(it.sets))}세트 · ${escapeHtml(String(it.reps))} · ${it.rir!=='-'?`RIR ${escapeHtml(String(it.rir))}`:''} ${escapeHtml(it.notes||'')}</small></div></div>`).join('')||'<p class="muted">오늘은 별도 운동 계획이 없습니다.</p>';
    const meals=currentPlan(selectedDate).meals||[];
    $('meal-plan-list').innerHTML=meals.map(m=>`<div class="meal-plan-row"><time>${escapeHtml(m[0])}</time><div><strong>${escapeHtml(m[1])}</strong><small>${escapeHtml(m[2])}</small></div></div>`).join('');
    $('measurement-note').innerHTML=isMeasureDay(selectedDate)?'<span class="note-icon">◉</span><div><strong>오늘 아침 측정일</strong><p>기상 후 화장실을 다녀온 뒤 공복 체중과 동일 위치의 복부 둘레를 기록하세요.</p></div>':`<span class="note-icon">◉</span><div><strong>측정 안내</strong><p>다음 측정일은 ${fmtDate(nextMeasurementDate(selectedDate),{month:'long',day:'numeric',weekday:'long'})}입니다. 전날 밤 21:30에 캘린더 알림을 등록하세요.</p></div>`;
    const next=addDays(selectedDate,1),nextPlan=evaluateDay(next);
    $('next-day-date').textContent=fmtDate(next,{month:'numeric',day:'numeric',weekday:'short'});
    $('next-day-title').textContent=nextPlan.title;
    $('next-day-copy').textContent=nextPlan.summary;
    $('next-day-reasons').textContent=nextPlan.adjustments.length?nextPlan.adjustments.join(' '):nextPlan.reason;
    $('recommendation-reason').textContent=plan.reason + (plan.adjustments.length?`\n\n기록 반영: ${plan.adjustments.join(' ')}`:'');
  }
  function isMeasureDay(date){return new Date(`${date}T12:00:00`).getDay()===4;}
  function nextMeasurementDate(date){let d=date;for(let i=0;i<8;i++){if(isMeasureDay(d)&&d>date)return d;d=addDays(d,1);}return addDays(date,7);}
  function renderRecord(){
    const day=touchDay(selectedDate),b=day.body;
    [['weight-input',b.weight??''],['waist-input',b.waist??''],['sleep-input',b.sleep??''],['steps-input',b.steps??''],['fatigue-input',b.fatigue??3],['soreness-input',b.soreness??2],['pain-input',!!b.pain],['condition-note',b.note??'']].forEach(([id,value])=>{const field=$(id);if(document.activeElement!==field){if(field.type==='checkbox')field.checked=value;else field.value=value;}});
    $('fatigue-value').textContent=`${$('fatigue-input').value}/10`;$('soreness-value').textContent=`${$('soreness-input').value}/10`;
    const r=day.reflection||{};[['close-win',r.win??''],['close-hard',r.hard??''],['close-concern',r.concern??''],['close-tomorrow',r.tomorrowConstraints??''],['close-hunger',r.hunger??5],['close-stress',r.stress??5],['close-motivation',r.motivation??5]].forEach(([id,value])=>{const field=$(id);if(document.activeElement!==field)field.value=value;});
    $('close-hunger-value').textContent=`${$('close-hunger').value}/10`;$('close-stress-value').textContent=`${$('close-stress').value}/10`;$('close-motivation-value').textContent=`${$('close-motivation').value}/10`;
    $('day-close-status-record').textContent=day.close?.status==='closed'?`마감 완료 · ${new Date(day.close.closedAt).toLocaleString('ko-KR')}`:day.close?.status==='updated_after_close'?'마감 후 기록이 수정되었습니다. 재마감해야 최신 내용이 상담 자료에 포함됩니다.':day.close?.status==='reopened'?'마감이 해제되었습니다.': '아직 마감하지 않았습니다.';
    $('reopen-day').hidden=!day.close||day.close.status==='reopened';
    $('meal-entries').innerHTML=day.meals.map(x=>entryMarkup(x,'meal')).join('');
    $('workout-entries').innerHTML=day.workouts.map(x=>entryMarkup(x,'workout')).join('');
    $('alcohol-entries').innerHTML=day.alcohol.map(x=>entryMarkup(x,'alcohol')).join('');
  }
  function entryMarkup(x,type){
    let main='',sub='';
    if(type==='meal'){main=`${x.time||''} · ${x.type||'식사'} · ${x.name||''}`;sub=`단백질 ${num(x.protein)}g · ${x.kcal?`${num(x.kcal)}kcal`:'열량 미입력'}`;}
    if(type==='workout'){main=`${x.category?x.category+' | ':''}${EXERCISE_LABELS[x.type]||x.type} · ${x.name||'세션'}`;const detail=Array.isArray(x.setDetails)?x.setDetails.map((s,i)=>`${i+1}세트 ${s.weight}kg × ${s.reps}회${s.rir===null||s.rir===undefined?'':` [RIR ${s.rir}]`}`).join(' / '):'';sub=[x.type==='hiit'?'고강도 유산소 세션 1회':'',x.type!=='hiit'&&x.sets?`${x.sets}세트`:'',x.volume!==undefined?`종목 볼륨 ${Number(x.volume).toLocaleString('ko-KR')}kg`:'',detail,x.duration?`${x.duration}분`:''].filter(Boolean).join(' · ')||'상세 수치 미입력';}
    if(type==='alcohol'){main=`${x.name} · ${x.ml}ml · ${x.abv}%`;sub=`순수 알코올 ${num(x.grams).toFixed(1)}g${x.note?` · ${x.note}`:''}`;}
    return `<div class="entry-row"><div><strong>${escapeHtml(main)}</strong><small>${escapeHtml(sub)}</small></div><button data-delete-type="${type}" data-delete-id="${escapeHtml(x.id)}">삭제</button></div>`;
  }
  function renderWeekEditor(){
    const dates=Object.keys(defaultPlans).sort();
    $('week-plan-editor').innerHTML=dates.map(date=>`<div class="week-edit-row"><span>${fmtDate(date,{month:'numeric',day:'numeric',weekday:'short'})}</span><select data-week-date="${date}">${Object.entries(KIND_LABELS).map(([key,label])=>`<option value="${key}" ${(state.plans[date]?.kind||'rest')===key?'selected':''}>${label}</option>`).join('')}</select></div>`).join('');
  }
  function renderProfile(){
    const s=state.settings;$('setting-height').value=s.height??176;$('setting-weight').value=s.initialWeight??69.85;$('setting-waist').value=s.initialWaist??88;$('setting-goal-weight').value=s.goalWeight??68;$('setting-protein-min').value=s.proteinMin??120;$('setting-protein-max').value=s.proteinMax??130;$('setting-time').value=s.workoutTime??'20:15';$('setting-tennis-day').value=String(s.tennisDay??0);
    $('supabase-url').value=s.supabaseUrl||'';$('supabase-key').value=s.supabaseKey||'';
  }
  function showView(view){document.querySelectorAll('.view').forEach(el=>el.classList.toggle('active',el.id===`view-${view}`));document.querySelectorAll('[data-view]').forEach(el=>el.classList.toggle('active',el.dataset.view===view));window.scrollTo({top:0,behavior:'smooth'});}

  async function saveMeasurement(){
    const day=touchDay(selectedDate);day.body={...day.body,weight:$('weight-input').value===''?'':num($('weight-input').value),waist:$('waist-input').value===''?'':num($('waist-input').value),sleep:$('sleep-input').value===''?'':num($('sleep-input').value),steps:$('steps-input').value===''?'':num($('steps-input').value),fatigue:num($('fatigue-input').value),soreness:num($('soreness-input').value),pain:$('pain-input').checked,note:$('condition-note').value.trim()};
    await commitDay(selectedDate);toast('신체·컨디션 기록을 저장했습니다.');
  }
  async function addMeal(){
    const name=$('meal-name').value.trim();if(!name){toast('먹은 음식과 양을 입력하세요.');return;}
    const day=touchDay(selectedDate);day.meals.push({id:uid(),time:$('meal-time').value,type:$('meal-type').value,name,kcal:num($('meal-kcal').value),protein:num($('meal-protein').value),carbs:num($('meal-carbs').value),fat:num($('meal-fat').value),note:$('meal-note').value.trim()});
    ['meal-name','meal-kcal','meal-protein','meal-carbs','meal-fat','meal-note'].forEach(id=>$(id).value='');await commitDay(selectedDate);toast('식사 기록을 추가했습니다.');
  }
  function parseWorkoutText(raw){
    const text=String(raw||'').trim(),items=[],errors=[],emptyHeaders=[];
    const compact=/(?:^|[,;\n])\s*([^,;()\n]+?)\s*(\d+)\s*세트\s*\(([^()]*)\)/g;
    let match;
    while((match=compact.exec(text))!==null){
      const name=match[1].trim(),setText=match[3];
      const setPattern=/([\d.]+)\s*kg\s*[×xX*]\s*(\d+)\s*회?\s*(?:\[\s*RIR\s*(\d+)\s*\])?/gi;
      const setDetails=[];let setMatch;
      while((setMatch=setPattern.exec(setText))!==null)
        setDetails.push({setNo:setDetails.length+1,weight:Number(setMatch[1]),reps:Number(setMatch[2]),rir:setMatch[3]===undefined?null:Number(setMatch[3])});
      if(setDetails.length)items.push({category:'',name,declaredVolume:null,setDetails});
      else emptyHeaders.push(name);
    }
    if(items.length||emptyHeaders.length)return {items,errors,emptyHeaders};
    const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);let current=null;
    const header=/^\d+\.\s*(.+?)\s*\|\s*(.+?)(?:\s*\(\s*종목\s*볼륨\s*([\d,]+(?:\.\d+)?)\s*kg\s*\))?$/i;
    const setPattern=/^(\d+)\s*세트\s*:\s*([\d,.]+)\s*kg\s*[×xX*]\s*([\d,.]+)\s*회(?:\s*\[\s*RIR\s*(\d+)\s*\])?$/i;
    for(const line of lines){
      const h=line.match(header);
      if(h){if(current)items.push(current);current={category:h[1].trim(),name:h[2].trim(),declaredVolume:h[3]?Number(h[3].replace(/,/g,'')):null,setDetails:[]};continue;}
      const set=line.match(setPattern);
      if(set&&current){current.setDetails.push({setNo:Number(set[1]),weight:Number(set[2].replace(/,/g,'')),reps:Number(set[3].replace(/,/g,'')),rir:set[4]===undefined?null:Number(set[4])});continue;}
      errors.push(line);
    }
    if(current)items.push(current);
    return {items:items.filter(x=>x.setDetails.length),errors,emptyHeaders:items.filter(x=>!x.setDetails.length).map(x=>x.name)};
  }
  async function importWorkoutText(){
    const parsed=parseWorkoutText($('workout-bulk-input').value),preview=$('workout-bulk-preview');
    if(!parsed.items.length){preview.textContent='인식한 운동이 없습니다. “운동명 3세트(0kg×25[RIR 3], ...)” 또는 기존 여러 줄 형식을 확인해 주세요.';toast('운동 텍스트를 읽지 못했습니다.');return;}
    const records=parsed.items.map(x=>{
      const setDetails=x.setDetails.sort((a,b)=>a.setNo-b.setNo).map(s=>({weight:s.weight,reps:s.reps,rir:s.rir===undefined?null:s.rir}));
      const volume=setDetails.reduce((sum,s)=>sum+s.weight*s.reps,0);
      return {id:uid(),type:'strength',category:x.category,name:x.name,start:'',duration:0,sets:setDetails.length,reps:setDetails.map(s=>s.reps).join('/'),weight:0,rir:'',distance:0,pace:'',rpe:0,note:'',setDetails,volume,declaredVolume:x.declaredVolume};
    });
    touchDay(selectedDate).workouts.push(...records);
    await commitDay(selectedDate);
    preview.textContent=records.map(x=>x.name+': '+x.sets+'세트, '+x.setDetails.map((s,i)=>(i+1)+'세트 '+s.weight+'kg × '+s.reps+'회'+(s.rir===null?'':' [RIR '+s.rir+']')).join(' / ')+' · 볼륨 '+x.volume.toLocaleString('ko-KR')+'kg').join('\n')+(parsed.errors.length?'\n읽지 못한 줄: '+parsed.errors.join(' / '):'')+(parsed.emptyHeaders.length?'\n세트가 없는 종목: '+parsed.emptyHeaders.join(', '):'');
    $('workout-bulk-input').value='';
    toast(records.length+'개 종목을 운동 기록에 추가했습니다.');
  }
  function updateWorkoutFields(){
    const hiit=$('workout-type').value==='hiit';
    ['workout-sets-field','workout-reps-field','workout-weight-field','workout-distance-field','workout-pace-field'].forEach(id=>{const el=$(id);if(el)el.hidden=hiit;});
    if(hiit&&!$('workout-duration').value)$('workout-duration').value='25';
    if(hiit&&!$('exercise-name').value)$('exercise-name').value='Growingannanas 전신 HIIT';
    $('hiit-record-note').hidden=!hiit;
  }
  async function addWorkout(){
    const day=touchDay(selectedDate),type=$('workout-type').value,hiit=type==='hiit';
    const name=$('exercise-name').value.trim()||(hiit?'Growingannanas 전신 HIIT':EXERCISE_LABELS[type]);
    day.workouts.push({id:uid(),type,name,start:$('workout-start').value,duration:num($('workout-duration').value,hiit?25:0),sets:hiit?0:num($('workout-sets').value),reps:hiit?'':$('workout-reps').value.trim(),weight:hiit?0:num($('workout-weight').value),distance:hiit?0:num($('workout-distance').value),pace:hiit?'':$('workout-pace').value.trim(),intensityClass:hiit?'vigorous_aerobic':undefined,sessionCount:hiit?1:undefined,note:$('workout-note').value.trim()});
    ['exercise-name','workout-duration','workout-sets','workout-reps','workout-weight','workout-distance','workout-pace','workout-note'].forEach(id=>$(id).value='');await commitDay(selectedDate);updateWorkoutFields();toast('운동 기록을 추가했습니다.');
  }
  function alcoholCalc(){const g=num($('alcohol-ml').value)*num($('alcohol-abv').value)/100*0.789;$('alcohol-result').value=$('alcohol-ml').value&&$('alcohol-abv').value?`${g.toFixed(1)}g`:'';}
  async function addAlcohol(){
    const name=$('alcohol-name').value.trim(),ml=num($('alcohol-ml').value),abv=num($('alcohol-abv').value);if(!name||!ml||!abv){toast('주종, 도수, 용량을 입력하세요.');return;}
    const grams=ml*abv/100*0.789;touchDay(selectedDate).alcohol.push({id:uid(),name,ml,abv,grams,note:$('alcohol-note').value.trim()});
    ['alcohol-name','alcohol-ml','alcohol-abv','alcohol-result','alcohol-note'].forEach(id=>$(id).value='');await commitDay(selectedDate);toast(`순수 알코올 ${grams.toFixed(1)}g을 기록했습니다.`);
  }
  async function deleteEntry(type,id){const day=touchDay(selectedDate),key=type==='meal'?'meals':type==='workout'?'workouts':'alcohol';day[key]=day[key].filter(x=>x.id!==id);await commitDay(selectedDate);toast('기록을 삭제했습니다.');}

  function buildCoachBrief(){
    const next=addDays(selectedDate,1),assessment=evaluateDay(next);
    return BRIDGE.buildDailyBrief({state:clone(state),date:selectedDate,assessment});
  }
  async function copyCoachBrief(){
    const content=buildCoachBrief();$('coach-brief-output').value=content;
    try{await navigator.clipboard.writeText(content);$('copy-status').textContent='복사 완료. 기존 ChatGPT 대화에 붙여 넣으세요. 하루 마감 상태와 엔진 기준이 함께 전달됩니다.';toast('하루 기록과 판단 엔진 자료를 복사했습니다.');}
    catch{$('copy-status').textContent='자동 복사가 제한되어 아래 텍스트를 직접 복사하세요.';toast('코칭 자료를 아래 입력창에 생성했습니다.');}
  }
  async function closeDayAndCopy(){
    const day=touchDay(selectedDate);
    day.body={...day.body,weight:$('weight-input').value===''?'':num($('weight-input').value),waist:$('waist-input').value===''?'':num($('waist-input').value),sleep:$('sleep-input').value===''?'':num($('sleep-input').value),steps:$('steps-input').value===''?'':num($('steps-input').value),fatigue:num($('fatigue-input').value),soreness:num($('soreness-input').value),pain:$('pain-input').checked,note:$('condition-note').value.trim()};
    day.reflection={win:$('close-win').value.trim(),hard:$('close-hard').value.trim(),concern:$('close-concern').value.trim(),tomorrowConstraints:$('close-tomorrow').value.trim(),hunger:num($('close-hunger').value,5),stress:num($('close-stress').value,5),motivation:num($('close-motivation').value,5)};
    day.plannedKind=currentPlan(selectedDate).kind;
    const now=new Date().toISOString();
    day.close={status:'closed',closedAt:now,engineVersion:state.engineVersion,snapshot:{date:selectedDate,body:clone(day.body||{}),reflection:clone(day.reflection),meals:clone(day.meals||[]),workouts:clone(day.workouts||[]),alcohol:clone(day.alcohol||[]),totals:ENGINE.dayTotals(day),planned:clone(currentPlan(selectedDate)),assessment:clone(evaluateDay(selectedDate))}};
    await commitDay(selectedDate,{preserveClose:true});
    $('coach-brief-output').value=buildCoachBrief();
    try{await navigator.clipboard.writeText($('coach-brief-output').value);$('copy-status').textContent='하루 마감 및 상담 자료 복사가 완료되었습니다. 기존 ChatGPT 대화에 붙여 넣으세요.';toast('하루를 마감하고 코칭 자료를 복사했습니다.');}
    catch{$('copy-status').textContent='하루 마감은 저장되었습니다. 아래 상담 자료를 직접 복사하세요.';toast('하루 마감 완료. 상담 자료를 코치 화면에 생성했습니다.');}
    showView('coach');renderAll();
  }
  async function reopenDay(){
    const day=touchDay(selectedDate);if(!day.close)return;
    day.close.status='reopened';day.close.reopenedAt=new Date().toISOString();await commitDay(selectedDate,{preserveClose:true});toast('하루 마감을 해제했습니다. 수정 후 다시 마감하세요.');
  }
  function renderCoach(){
    const labels={sleepLowHours:'수면 부족 기준(시간)',fatigueHigh:'피로도 경고 기준(/10)',sorenessHigh:'근육통 경고 기준(/10)',highRpeThreshold:'고강도 RPE 기준',alcoholDowngradeThresholdG:'음주 후 강도 하향 기준(g)',alcoholDowngrade:'음주 시 강도 조정',painDowngrade:'통증 시 고강도 보류',proteinMin:'단백질 하한(g)',proteinMax:'단백질 상한(g)',minimumStrengthRestHours:'근력 세션 최소 간격(시간)',maxEasyRunRpe:'이지 러닝 RPE 상한',strengthSessionsTarget:'주간 근력 목표(회)'};
    $('engine-version').textContent=`판단 엔진 v${state.engineVersion}`;
    $('engine-rules-list').innerHTML=Object.entries(state.engineRules).map(([key,value])=>`<div class="engine-rule-row"><span>${escapeHtml(labels[key]||key)}</span><strong>${typeof value==='boolean'?(value?'사용':'미사용'):escapeHtml(String(value))}</strong></div>`).join('');
    const history=(state.engineHistory||[]).slice().reverse().slice(0,8);
    $('engine-history').innerHTML=history.length?history.map(item=>`<div class="history-item"><strong>${escapeHtml(item.effectiveDate||'날짜 미기록')} · v${escapeHtml(String(item.toVersion||'?'))}</strong><p>${escapeHtml(item.summary||item.reasoning||'판단 기준 수정')}</p><small>${escapeHtml((item.changeLog||[]).join(' · ') || Object.entries(item.changedRules||{}).map(([k,v])=>`${k}: ${v}`).join(' · '))}</small></div>`).join(''):'<p class="muted micro-note">아직 코치와 합의해 적용한 판단 기준 변경이 없습니다.</p>';
  }
  function requestApplyCoachPlan(){
    try{
      pendingPlan=BRIDGE.parseCoachUpdate($('coach-plan-input').value);
      const p=pendingPlan,labels={sleepLowHours:'수면 부족 기준',fatigueHigh:'피로 경고 기준',sorenessHigh:'근육통 경고 기준',highRpeThreshold:'RPE 경고 기준',alcoholDowngradeThresholdG:'음주 하향 기준',alcoholDowngrade:'음주 시 조정',painDowngrade:'통증 시 보류',proteinMin:'단백질 하한',proteinMax:'단백질 상한',minimumStrengthRestHours:'근력 간격',maxEasyRunRpe:'이지 러닝 RPE',strengthSessionsTarget:'주간 근력 목표'};
      const changes=Object.entries(p.rules||{}).map(([k,v])=>`${labels[k]||k}: ${state.engineRules[k]} → ${v}`);
      $('apply-preview').innerHTML=`<div class="reason-box"><strong>${escapeHtml(p.effectiveDate)} · ${escapeHtml(KIND_LABELS[p.nextDayPlan.kind]||p.nextDayPlan.kind)}</strong><p><b>${escapeHtml(p.nextDayPlan.title)}</b><br>${escapeHtml(p.summary)}<br><br>${escapeHtml(p.reasoning)}</p></div><h3>다음 날 계획</h3><p class="micro-note">${p.nextDayPlan.items.length}개 활동 · ${p.nextDayPlan.meals.length}개 식사 가이드</p><h3>판단 엔진 변경</h3>${changes.length?`<ul>${changes.map(x=>`<li>${escapeHtml(x)}</li>`).join('')}</ul>`:'<p class="micro-note">판단 기준 변경 없이 다음 날 계획만 조정합니다.</p>'}<p class="micro-note">${escapeHtml((p.changeLog||[]).join(' · '))}</p>${p.evidenceNotes?`<div class="reason-box"><strong>근거 메모</strong><p>${escapeHtml(p.evidenceNotes)}</p></div>`:''}${p.followUpQuestions?.length?`<p class="micro-note">추가 확인 질문: ${escapeHtml(p.followUpQuestions.join(' · '))}</p>`:''}<p class="micro-note">적용 전 미리보기입니다. 동의할 때만 반영됩니다.</p>`;
      $('apply-dialog').showModal();
    }catch(e){toast(e.message);}
  }
  async function confirmApply(){
    if(!pendingPlan)return;
    const p=pendingPlan,before=clone(state.engineRules),fromVersion=state.engineVersion||1;
    state.engineRules={...state.engineRules,...p.rules};
    const rulesChanged=Object.keys(p.rules||{}).some(key=>before[key]!==state.engineRules[key]);
    state.engineVersion=rulesChanged?fromVersion+1:fromVersion;
    state.settings.proteinMin=state.engineRules.proteinMin;state.settings.proteinMax=state.engineRules.proteinMax;
    const next=p.nextDayPlan;
    state.plans[next.date]={kind:next.kind,title:next.title,summary:next.summary,reason:next.reason,time:next.time||state.settings.workoutTime,items:next.items,meals:next.meals,nutritionNote:next.nutritionNote||'',coachChanges:p.changeLog||[],coachAppliedAt:new Date().toISOString(),engineVersion:state.engineVersion};
    state.engineHistory.push({id:uid(),effectiveDate:p.effectiveDate,appliedAt:new Date().toISOString(),fromVersion,toVersion:state.engineVersion,summary:p.summary,reasoning:p.reasoning,rulesBefore:before,rulesAfter:clone(state.engineRules),changedRules:clone(p.rules||{}),changeLog:p.changeLog||[],evidenceNotes:p.evidenceNotes||'',source:'ChatGPT handoff'});
    state.engineHistory=state.engineHistory.slice(-50);
    await commitSettings();await saveLocal();
    if(currentUser&&supabaseClient)await syncSettings();
    $('apply-dialog').close();pendingPlan=null;$('coach-plan-input').value='';renderAll();toast(`판단 엔진 v${state.engineVersion} 및 ${next.date} 계획을 적용했습니다.`);
  }

  function saveProfile(){
    const s=state.settings,oldRules=clone(state.engineRules);s.height=num($('setting-height').value,176);s.initialWeight=num($('setting-weight').value,69.85);s.initialWaist=num($('setting-waist').value,88);s.goalWeight=num($('setting-goal-weight').value,68);s.proteinMin=num($('setting-protein-min').value,120);s.proteinMax=num($('setting-protein-max').value,130);if(s.proteinMin>s.proteinMax){toast('단백질 하한은 상한보다 클 수 없습니다.');return;}if(s.proteinMin<80||s.proteinMin>200||s.proteinMax<80||s.proteinMax>220){toast('단백질 기준은 하한 80~200g, 상한 80~220g 범위에서 설정하세요.');return;}state.engineRules.proteinMin=s.proteinMin;state.engineRules.proteinMax=s.proteinMax;if(oldRules.proteinMin!==s.proteinMin||oldRules.proteinMax!==s.proteinMax){const fromVersion=state.engineVersion;state.engineVersion++;state.engineHistory.push({id:uid(),effectiveDate:todayISO(),appliedAt:new Date().toISOString(),fromVersion,toVersion:state.engineVersion,summary:'프로필 설정에서 단백질 목표를 직접 변경',reasoning:'사용자가 설정 화면에서 직접 변경했습니다.',rulesBefore:oldRules,rulesAfter:clone(state.engineRules),changedRules:{proteinMin:s.proteinMin,proteinMax:s.proteinMax},changeLog:[`단백질 목표 ${oldRules.proteinMin}~${oldRules.proteinMax}g → ${s.proteinMin}~${s.proteinMax}g`],source:'manual settings'});state.engineHistory=state.engineHistory.slice(-50);}s.workoutTime=$('setting-time').value||'20:15';const oldDay=num(s.tennisDay,0),newDay=num($('setting-tennis-day').value,0);s.tennisDay=newDay;
    if(oldDay!==newDay){const dates=Object.keys(defaultPlans).sort();const tennisDate=dates.find(d=>state.plans[d]?.kind==='tennis');const target=dates.find(d=>new Date(`${d}T12:00:00`).getDay()===newDay);if(tennisDate&&target&&tennisDate!==target){const priorTarget=clone(state.plans[target]);state.plans[target]={...clone(state.plans[tennisDate]),title:'테니스 · 고정 운동일'};state.plans[tennisDate]={...priorTarget,kind:'walk',title:'회복 · 테니스 일정 이동',summary:'테니스 요일을 설정에 맞춰 이동했습니다.',items:[{name:'가벼운 걷기',sets:1,reps:'20~30분',rir:'-',notes:'컨디션에 맞게'}]};}}
    commitSettings().then(()=>{renderAll();toast('프로필과 주간 일정을 저장했습니다.');});
  }
  function saveWeekPlan(){document.querySelectorAll('[data-week-date]').forEach(sel=>{const date=sel.dataset.weekDate,kind=sel.value;state.plans[date].kind=kind;state.plans[date].title=KIND_LABELS[kind]||kind;if(kind==='rest'||kind==='walk'){state.plans[date].items=kind==='rest'?[{name:'휴식',sets:1,reps:'필요 시',rir:'-',notes:'회복 우선'}]:[{name:'가벼운 걷기',sets:1,reps:'20~30분',rir:'-',notes:'편안한 강도'}];}});commitSettings().then(()=>{renderAll();toast('주간 일정을 저장했습니다.');});}
  function openPlanEditor(){const p=clone(currentPlan(selectedDate));$('edit-plan-type').value=p.kind;$('edit-plan-title').value=p.title;$('edit-plan-summary').value=p.summary;$('edit-plan-items').value=(p.items||[]).map(x=>`${x.name} · ${x.sets}세트 × ${x.reps} · RIR ${x.rir} · ${x.notes||''}`).join('\n');$('plan-dialog').showModal();}
  function savePlanEditor(){const kind=$('edit-plan-type').value,p=currentPlan(selectedDate);state.plans[selectedDate]={...p,kind,title:$('edit-plan-title').value.trim()||KIND_LABELS[kind],summary:$('edit-plan-summary').value.trim(),reason:'사용자가 오늘 계획을 직접 수정했습니다.',items:$('edit-plan-items').value.split('\n').filter(Boolean).map(line=>({name:line,sets:'-',reps:'',rir:'-',notes:''}))};commitSettings().then(()=>{renderAll();$('plan-dialog').close();toast('오늘 계획을 수정했습니다.');});}

  function icsEscape(s){return String(s).replace(/\\/g,'\\\\').replace(/,/g,'\\,').replace(/;/g,'\\;').replace(/\n/g,'\\n');}
  function kstToUtcStamp(date,time){const [y,m,d]=date.split('-').map(Number),[hh,mm]=time.split(':').map(Number);const utc=new Date(Date.UTC(y,m-1,d,hh-9,mm));return `${utc.getUTCFullYear()}${String(utc.getUTCMonth()+1).padStart(2,'0')}${String(utc.getUTCDate()).padStart(2,'0')}T${String(utc.getUTCHours()).padStart(2,'0')}${String(utc.getUTCMinutes()).padStart(2,'0')}00Z`;}
  function downloadCalendar(){let events=[];for(let date='2026-12-03';date<='2027-01-07';date=addDays(date,7)){const eve=addDays(date,-1);events.push({date:eve,time:'21:30',title:'내일 아침 체중·복부 둘레 측정 준비',desc:'취침 전 측정 장소와 줄자를 준비하세요. 내일 기상 후 화장실을 다녀온 뒤 공복 상태에서 측정합니다.'});events.push({date,time:'07:30',title:'체중·복부 둘레 측정',desc:'기상 후 화장실을 다녀온 뒤 음식·음료 섭취 전에 체중과 동일 위치 복부 둘레를 기록하세요.'});}const now=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');let lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MY COACH//Body Recomposition//KO','CALSCALE:GREGORIAN','METHOD:PUBLISH'];events.forEach((e,i)=>{const start=kstToUtcStamp(e.date,e.time),end=kstToUtcStamp(e.date,e.time==='21:30'?'21:40':'07:40');lines.push('BEGIN:VEVENT',`UID:mycoach-${e.date}-${e.time.replace(':','')}-${i}@local`,`DTSTAMP:${now}`,`DTSTART:${start}`,`DTEND:${end}`,`SUMMARY:${icsEscape(e.title)}`,`DESCRIPTION:${icsEscape(e.desc)}`,'BEGIN:VALARM','TRIGGER:PT0M','ACTION:DISPLAY',`DESCRIPTION:${icsEscape(e.title)}`,'END:VALARM','END:VEVENT');});lines.push('END:VCALENDAR');const blob=new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'});downloadBlob(blob,'my-coach-measurement-reminders.ics');toast('측정 알림 캘린더 파일을 만들었습니다.');}
  function downloadBlob(blob,name){const a=document.createElement('a');const url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}
  function exportData(){const payload={...clone(state),exportedAt:new Date().toISOString(),app:'MY COACH'};downloadBlob(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),`my-coach-backup-${todayISO()}.json`);}
  async function importData(file){try{const parsed=JSON.parse(await file.text());if(!parsed||![1,2].includes(parsed.version)||!parsed.logs)throw new Error('MY COACH 백업 파일 형식이 아닙니다.');if(!confirm('현재 기기의 데이터에 백업 내용을 덮어쓸까요?'))return;const base=initialData();state={...base,...parsed,version:2,settings:{...base.settings,...parsed.settings},engineVersion:Math.max(1,num(parsed.engineVersion,1)),engineRules:ENGINE.normalizeRules(parsed.engineRules||{proteinMin:num(parsed.settings?.proteinMin,120),proteinMax:num(parsed.settings?.proteinMax,130)}),engineHistory:Array.isArray(parsed.engineHistory)?parsed.engineHistory:[]};if(!parsed.engineRules){state.engineRules.proteinMin=num(state.settings.proteinMin,120);state.engineRules.proteinMax=num(state.settings.proteinMax,130);}for(const day of Object.values(state.logs)){day.reflection ||= {};day.close ||= null;}await saveLocal();renderAll();toast('백업 데이터를 복원했습니다.');if(currentUser&&supabaseClient)await syncCloud();}catch(e){toast(`복원 실패: ${e.message}`);}}

  function updateSyncUI(){
    const configured=!!(state.settings.supabaseUrl&&state.settings.supabaseKey),pill=$('sync-pill');
    if(currentUser){pill.classList.remove('offline');$('sync-label').textContent='클라우드 동기화 연결';$('mode-tag').textContent='클라우드 연결';}
    else if(configured){pill.classList.add('offline');$('sync-label').textContent='로그인 후 동기화';$('mode-tag').textContent='연결 설정됨';}
    else{pill.classList.add('offline');$('sync-label').textContent='이 기기에 저장 중';$('mode-tag').textContent='로컬 모드';}
  }
  async function loadSupabaseSdk(){
    if(window.supabase?.createClient)return true;
    return new Promise(resolve=>{
      const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';script.async=true;
      script.onload=()=>resolve(!!window.supabase?.createClient);script.onerror=()=>resolve(false);document.head.appendChild(script);
    });
  }
  async function setupSupabase(){
    const {supabaseUrl,supabaseKey}=state.settings;if(!supabaseUrl||!supabaseKey){supabaseClient=null;currentUser=null;updateSyncUI();return;}
    try{
      const sdkLoaded=await loadSupabaseSdk();if(!sdkLoaded)throw new Error('Supabase 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하세요.');
      supabaseClient=window.supabase.createClient(supabaseUrl,supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
      const {data:{session}}=await supabaseClient.auth.getSession();currentUser=session?.user||null;
      supabaseClient.auth.onAuthStateChange((_event,session)=>{currentUser=session?.user||null;updateSyncUI();if(currentUser)setTimeout(()=>syncCloud().catch(err=>console.warn(err)),0);});
      if(currentUser)await syncCloud();
      updateSyncUI();
      $('connection-help').textContent=currentUser?`로그인됨: ${currentUser.email||'계정'} · 여러 기기 간 동기화를 사용할 수 있습니다.`:'Supabase가 설정되었습니다. 이메일 매직링크로 로그인하세요.';
    }catch(e){console.error(e);toast(`Supabase 초기화 오류: ${e.message}`);}
  }
  async function syncOneDay(date){
    if(!currentUser||!supabaseClient)return;
    const day=touchDay(date),payload=clone(day);delete payload.syncPending;delete payload.updatedAt;
    const {data,error}=await supabaseClient.from('daily_logs').upsert({user_id:currentUser.id,log_date:date,payload},{onConflict:'user_id,log_date'}).select('updated_at').single();
    if(error)throw error;day.syncPending=false;day.updatedAt=data?.updated_at||new Date().toISOString();await saveLocal();
  }
  async function syncSettings(){
    if(!currentUser||!supabaseClient)return;
    const settingsPayload=clone(state.settings);delete settingsPayload.syncPending;delete settingsPayload._updatedAt;delete settingsPayload.supabaseUrl;delete settingsPayload.supabaseKey;const payload={settings:settingsPayload,plans:clone(state.plans),engineVersion:state.engineVersion,engineRules:clone(state.engineRules),engineHistory:clone(state.engineHistory)};
    const {data,error}=await supabaseClient.from('user_settings').upsert({user_id:currentUser.id,payload},{onConflict:'user_id'}).select('updated_at').single();
    if(error)throw error;state.settings.syncPending=false;state.settings._updatedAt=data?.updated_at||new Date().toISOString();await saveLocal();
  }
  async function syncCloud(){
    if(!currentUser||!supabaseClient)return;
    try{
      const [{data:remoteLogs,error:logErr},{data:remoteSettings,error:setErr}]=await Promise.all([
        supabaseClient.from('daily_logs').select('log_date,payload,updated_at'),
        supabaseClient.from('user_settings').select('payload,updated_at').maybeSingle()
      ]);
      if(logErr)throw logErr;if(setErr)throw setErr;
      const remoteMap=new Map((remoteLogs||[]).map(r=>[r.log_date,r]));
      for(const [date,local] of Object.entries(state.logs)){
        const remote=remoteMap.get(date);
        if(!remote || (Date.parse(local.updatedAt||0)>Date.parse(remote.updated_at||0))){await syncOneDay(date);}
        else{const p=clone(remote.payload||{});p.updatedAt=remote.updated_at;p.syncPending=false;state.logs[date]={...p};}
      }
      for(const [date,remote] of remoteMap){if(!state.logs[date]){const p=clone(remote.payload||{});p.updatedAt=remote.updated_at;p.syncPending=false;state.logs[date]=p;}}
      if(remoteSettings){const localTime=Date.parse(state.settings._updatedAt||0),remoteTime=Date.parse(remoteSettings.updated_at||0);if(localTime>remoteTime){await syncSettings();}else{const cloudPayload=remoteSettings.payload||{};const remoteValues=cloudPayload.settings||cloudPayload;state.settings={...state.settings,...remoteValues,_updatedAt:remoteSettings.updated_at,syncPending:false};if(cloudPayload.plans)state.plans={...state.plans,...cloudPayload.plans};if(cloudPayload.engineRules)state.engineRules=ENGINE.normalizeRules(cloudPayload.engineRules);else{state.engineRules=ENGINE.normalizeRules({proteinMin:num(remoteValues.proteinMin,state.engineRules.proteinMin),proteinMax:num(remoteValues.proteinMax,state.engineRules.proteinMax)});}if(Array.isArray(cloudPayload.engineHistory))state.engineHistory=cloudPayload.engineHistory;if(cloudPayload.engineVersion)state.engineVersion=cloudPayload.engineVersion;}}
      else{await syncSettings();}
      await saveLocal();renderAll();$('auth-status').textContent=`동기화 완료 · ${new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})}`;
    }catch(e){console.error('Cloud sync failed',e);$('auth-status').textContent=`동기화 오류: ${e.message}`;toast('클라우드 동기화에 실패했습니다. 로컬 기록은 유지됩니다.');}
  }
  async function connectSupabase(){
    const url=$('supabase-url').value.trim().replace(/\/$/,''),key=$('supabase-key').value.trim();if(!/^https:\/\/[\w.-]+\.supabase\.co$/.test(url)||!key){toast('올바른 Supabase Project URL과 공개 키를 입력하세요.');return;}
    state.settings.supabaseUrl=url;state.settings.supabaseKey=key;await saveLocal();toast('연결 설정을 저장했습니다. 앱을 다시 불러옵니다.');setTimeout(()=>location.reload(),700);
  }
  async function sendMagicLink(){if(!supabaseClient){toast('먼저 Supabase 연결 정보를 저장하세요.');return;}const email=$('auth-email').value.trim();if(!email){toast('이메일 주소를 입력하세요.');return;}try{const {error}=await supabaseClient.auth.signInWithOtp({email,options:{emailRedirectTo:location.href}});if(error)throw error;$('auth-status').textContent='로그인 링크를 이메일로 보냈습니다. 같은 기기에서 이메일 링크를 열어 인증하세요.';toast('매직링크를 전송했습니다.');}catch(e){$('auth-status').textContent=`로그인 오류: ${e.message}`;}}
  async function signOut(){if(supabaseClient)await supabaseClient.auth.signOut();currentUser=null;updateSyncUI();toast('로그아웃했습니다. 이 기기의 로컬 기록은 유지됩니다.');}

  function captureReflectionDraft(){
    const date=selectedDate,day=touchDay(date);
    day.reflection={...(day.reflection||{}),win:$('close-win').value,hard:$('close-hard').value,concern:$('close-concern').value,tomorrowConstraints:$('close-tomorrow').value,hunger:num($('close-hunger').value,5),stress:num($('close-stress').value,5),motivation:num($('close-motivation').value,5)};
    day.updatedAt=new Date().toISOString();day.syncPending=true;
    clearTimeout(reflectionSaveTimer);
    reflectionSaveTimer=setTimeout(async()=>{reflectionSaveTimer=null;try{await saveLocal();if(currentUser&&supabaseClient)await syncOneDay(date);}catch(e){console.warn('Reflection draft autosave failed',e);}},350);
  }
  function captureBodyDraft(){
    const date=selectedDate,day=touchDay(date);
    day.body={...day.body,weight:$('weight-input').value===''?'':num($('weight-input').value),waist:$('waist-input').value===''?'':num($('waist-input').value),sleep:$('sleep-input').value===''?'':num($('sleep-input').value),steps:$('steps-input').value===''?'':num($('steps-input').value),fatigue:num($('fatigue-input').value,3),soreness:num($('soreness-input').value,2),pain:$('pain-input').checked,note:$('condition-note').value};
    day.updatedAt=new Date().toISOString();day.syncPending=true;
    clearTimeout(bodySaveTimer);
    bodySaveTimer=setTimeout(async()=>{bodySaveTimer=null;try{await saveLocal();if(currentUser&&supabaseClient)await syncOneDay(date);}catch(e){console.warn('Body check-in draft autosave failed',e);}},350);
  }
  function flushReflectionDraft(){
    if(!reflectionSaveTimer)return;
    clearTimeout(reflectionSaveTimer);reflectionSaveTimer=null;
    try{localStorage.setItem('my-coach-state',JSON.stringify(state));}catch{}
    saveLocal().catch(e=>console.warn('Reflection draft save failed',e));
  }
  function flushBodyDraft(){
    if(!bodySaveTimer)return;
    clearTimeout(bodySaveTimer);bodySaveTimer=null;
    try{localStorage.setItem('my-coach-state',JSON.stringify(state));}catch{}
    saveLocal().catch(e=>console.warn('Body check-in draft save failed',e));
  }
  function flushAllDrafts(){flushReflectionDraft();flushBodyDraft();}
  function bindEvents(){
    document.querySelectorAll('[data-view]').forEach(btn=>btn.addEventListener('click',()=>showView(btn.dataset.view)));
    $('selected-date').addEventListener('change',e=>{flushAllDrafts();selectedDate=e.target.value||todayISO();$('record-date').value=selectedDate;renderAll();});
    $('record-date').addEventListener('change',e=>{flushAllDrafts();selectedDate=e.target.value||todayISO();$('selected-date').value=selectedDate;renderAll();});
    $('go-record').addEventListener('click',()=>{showView('record');});
    $('show-evidence').addEventListener('click',()=>{showView('coach');});
    $('edit-plan').addEventListener('click',openPlanEditor);
    $('save-edited-plan').addEventListener('click',e=>{e.preventDefault();savePlanEditor();});
    $('save-measurement').addEventListener('click',saveMeasurement);
    ['weight-input','waist-input','sleep-input','steps-input','fatigue-input','soreness-input','pain-input','condition-note'].forEach(id=>$(id).addEventListener(id==='pain-input'?'change':'input',captureBodyDraft));
    ['close-hunger','close-stress','close-motivation'].forEach(id=>$(id).addEventListener('input',e=>{$(`${id}-value`).textContent=`${e.target.value}/10`;}));
    ['close-win','close-hard','close-concern','close-tomorrow','close-hunger','close-stress','close-motivation'].forEach(id=>$(id).addEventListener('input',captureReflectionDraft));
    window.addEventListener('pagehide',flushAllDrafts);
    $('close-day-copy').addEventListener('click',closeDayAndCopy);$('reopen-day').addEventListener('click',reopenDay);
    $('fatigue-input').addEventListener('input',e=>$('fatigue-value').textContent=`${e.target.value}/10`);
    $('soreness-input').addEventListener('input',e=>$('soreness-value').textContent=`${e.target.value}/10`);
    $('add-meal').addEventListener('click',addMeal);$('add-workout').addEventListener('click',addWorkout);$('add-alcohol').addEventListener('click',addAlcohol);$('import-workout-text').addEventListener('click',importWorkoutText);$('workout-type').addEventListener('change',updateWorkoutFields);updateWorkoutFields();
    $('alcohol-ml').addEventListener('input',alcoholCalc);$('alcohol-abv').addEventListener('input',alcoholCalc);
    document.body.addEventListener('click',e=>{const b=e.target.closest('[data-delete-type]');if(b)deleteEntry(b.dataset.deleteType,b.dataset.deleteId);});
    $('copy-coach-brief').addEventListener('click',copyCoachBrief);$('apply-coach-plan').addEventListener('click',requestApplyCoachPlan);$('confirm-apply').addEventListener('click',confirmApply);$('cancel-apply').addEventListener('click',()=>$('apply-dialog').close());$('close-apply').addEventListener('click',()=>$('apply-dialog').close());
    $('save-settings').addEventListener('click',saveProfile);$('save-week-plan').addEventListener('click',saveWeekPlan);
    $('connect-supabase').addEventListener('click',connectSupabase);$('disconnect-supabase').addEventListener('click',async()=>{state.settings.supabaseUrl='';state.settings.supabaseKey='';await saveLocal();location.reload();});$('send-magic-link').addEventListener('click',sendMagicLink);$('sign-out').addEventListener('click',signOut);$('sync-now').addEventListener('click',async()=>{if(currentUser){await syncCloud();toast('동기화 상태를 확인했습니다.');}else toast('Supabase 연결 및 로그인이 필요합니다.');});
    $('download-calendar').addEventListener('click',downloadCalendar);$('export-data').addEventListener('click',exportData);$('import-data').addEventListener('change',e=>{if(e.target.files?.[0])importData(e.target.files[0]);e.target.value='';});
    $('clear-local').addEventListener('click',async()=>{if(!confirm('현재 기기의 모든 MY COACH 로컬 기록을 삭제할까요?'))return;state=initialData();await saveLocal();renderAll();toast('로컬 데이터를 초기화했습니다.');});
  }

  async function init(){
    await loadLocal();selectedDate=todayISO();$('selected-date').value=selectedDate;$('record-date').value=selectedDate;
    bindEvents();renderAll();
    if('serviceWorker' in navigator && location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('SW registration',e));
    if(state.settings.supabaseUrl&&state.settings.supabaseKey){await setupSupabase();}
    setInterval(()=>{if(currentUser&&navigator.onLine)syncCloud().catch(()=>{});},60000);
    window.addEventListener('online',()=>{if(currentUser)syncCloud().catch(()=>{});});
  }
  init().catch(e=>{console.error(e);toast(`앱 초기화 오류: ${e.message}`);});
})();
