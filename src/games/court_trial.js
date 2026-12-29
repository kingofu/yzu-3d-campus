// 扬子津 · 外国语学院·法学院情景化玩法：《扬大模拟法庭 · 证物举证质证》
import {
  computeRating,
  createArcadeHud,
  playFailTone,
  playSnapSfx,
  playSuccessChord,
  playTone,
  triggerShake,
} from './core.js';

export const COURT_EXHIBITS = [
  {
    code: 'A',
    icon: '🔐',
    title: '门禁刷卡记录',
    brief: '笃行北楼智能门禁日志',
    detail: '笃行北楼电子门禁原始日志显示：被告于 14:42 刷卡离开教学楼，至 15:18 才再次刷卡返回，期间离楼长达 36 分钟。',
  },
  {
    code: 'B',
    icon: '🌤️',
    title: '扬州气象实况单',
    brief: '当日 14–16 时天气监测',
    detail: '扬州气象台逐小时观测单证实：当日 14:00–16:00 扬子津片区为多云微风（2 级），降水量 0.0 mm，全程无大风雷暴。',
  },
  {
    code: 'C',
    icon: '⚠️',
    title: '双语警示铭牌',
    brief: '展台电源箱英文禁拔提示',
    detail: '义卖展台电源箱显著位置贴有中英警示标：「Authorized Staff Only — Do Not Unplug Cooler」（仅限工作人员使用，严禁拔除冰柜电源）。',
  },
  {
    code: 'D',
    icon: '🔧',
    title: '物业巡检工单',
    brief: '15:12 后勤电工现场勘验',
    detail: '校园物业电工 15:12 到场勘验记录：冰柜插排无短路或烧焦痕迹，系制冷插头被人拔出并改接两轮电瓶车充电器导致断电。',
  },
];

export const COURT_ROUNDS = [
  {
    stageTitle: '一审质证 · 时间线破绽',
    witness: '被告证人 · 辩称',
    before: '「15:00 左右我',
    suspect: '全程坐在笃行北楼二楼听外院学术讲座，根本没有离开过教学楼',
    after: '！朗月湖义卖展台断电和我毫无关系。」',
    accepts: ['A'],
    hint: '法条思路：被告主张“从未离开笃行北楼”的不在场抗辩，核对哪份客观电子记录直接推翻该时间线？',
    successMap: {
      A: '⚡ 异议成立！电子门禁日志证实被告 14:42–15:18 离楼长达 36 分钟，不在场辩解彻底崩塌！',
    },
    wrongTip: '该证物暂无法直接推翻被告“15:00 未离开笃行北楼”的不在场陈述，请重新核对时间线证物。',
  },
  {
    stageTitle: '二审质证 · 不可抗力抗辩',
    witness: '被告证人 · 改口',
    before: '「好吧，我确实路过朗月湖边！但当时',
    suspect: '突然刮起狂风暴雨把冰柜插头吹松断电',
    after: '，纯属自然不可抗力，怎么能怪到我头上？」',
    accepts: ['B', 'D'],
    hint: '法条思路：不可抗力须具备客观自然灾害事实，核查当日气象监测单或后勤电工勘验工单！',
    successMap: {
      B: '⚡ 异议成立！扬州气象实况单证明当日多云微风无降水，所谓“狂风暴雨”纯属虚构！',
      D: '⚡ 异议成立！物业电工勘验证实插头系被人拔出改接电瓶车充电器，根本不是风雨吹松！',
    },
    wrongTip: '此项证物未针对“狂风暴雨吹松插头”的因果陈述，请查验气象记录或电工勘验单。',
  },
  {
    stageTitle: '终审质证 · 双语警示与过错认定',
    witness: '被告证人 · 狡辩',
    before: '「就算是我顺手拔掉插头借电瓶车充电，可电源箱上只写了 ',
    suspect: 'Authorized Staff Only — Do Not Unplug Cooler',
    after: '，我以为是给路人共享充电的免费插孔！」',
    accepts: ['C'],
    hint: '外院+法学提示：精准核对英文警示铭牌的规范中文释义，击破被告“不知情免责”抗辩！',
    successMap: {
      C: '⚡ 异议成立！“仅限工作人员使用，严禁拔除冰柜电源”警示明确清晰，被告存在重大过失，依法应赔偿酸奶义卖损耗！',
    },
    wrongTip: '请出示载有该英文警示语及其规范中文释义的证物，正面驳斥“误以为免费充电”的辩解。',
  },
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function renderCourtTrial(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'stage', label: '质证阶段', value: '1/3' },
      { id: 'trust', label: '法庭信赖', value: '100%' },
      { id: 'miss', label: '失误', value: '0' },
      { id: 'score', label: '预计分', value: '100' },
    ],
    bestRecord,
    onRestart: () => restart(),
    signal,
  });

  // 证人证词暗色法庭屏
  const screenEl = document.createElement('div');
  screenEl.className = '法庭证词屏';
  const headRow = document.createElement('div');
  headRow.className = '法庭屏顶';
  const caseTagEl = document.createElement('span');
  caseTagEl.className = '法庭案卷标';
  const flashEl = document.createElement('span');
  flashEl.className = '法庭异议徽';
  flashEl.hidden = true;
  headRow.append(caseTagEl, flashEl);

  const witnessEl = document.createElement('div');
  witnessEl.className = '法庭证人名';
  const quoteEl = document.createElement('div');
  quoteEl.className = '法庭证词文';
  screenEl.append(headRow, witnessEl, quoteEl);

  // 证物 2x2 卷宗格 + 详情栏
  const gridEl = document.createElement('div');
  gridEl.className = '法庭证物格';

  const detailEl = document.createElement('div');
  detailEl.className = '法庭卷宗详情';

  // 结案判决书卡
  const verdictEl = document.createElement('div');
  verdictEl.className = '法庭判决书';
  verdictEl.hidden = true;

  const ctrlBar = document.createElement('div');
  ctrlBar.className = '旗舰控制栏';
  const submitBtn = document.createElement('button');
  submitBtn.type = 'button';
  submitBtn.className = '互动主钮';
  submitBtn.textContent = '⚡ 出示证物 · 提出异议！ [Enter]';
  const hintBtn = document.createElement('button');
  hintBtn.type = 'button';
  hintBtn.className = '小游戏次钮';
  hintBtn.textContent = '法条提示 (-6分)';
  ctrlBar.append(submitBtn, hintBtn);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';

  stageEl.append(screenEl, gridEl, detailEl, verdictEl, ctrlBar, hintEl);

  let roundIdx = 0;
  let selectedCode = 'A';
  let trust = 100;
  let misses = 0;
  let hintsUsed = 0;
  let hintUsedThisRound = false;
  let roundCleared = false;
  let done = false;
  let solvedNotes = [];

  function calcScore() {
    return clamp(100 - misses * 12 - hintsUsed * 6, 62, 100);
  }

  function syncHud() {
    const sc = calcScore();
    hud.setStat('stage', `${Math.min(COURT_ROUNDS.length, roundIdx + 1)}/${COURT_ROUNDS.length}`, done && trust > 0 ? 'good' : '');
    hud.setStat('trust', `${trust}%`, trust <= 25 ? 'bad' : trust <= 50 ? 'warn' : 'good');
    hud.setStat('miss', String(misses), misses > 0 ? 'warn' : '');
    hud.setStat('score', String(done && trust <= 0 ? 45 : sc), sc >= 92 ? 'good' : '');
  }

  function renderExhibitDetail() {
    const ex = COURT_EXHIBITS.find((e) => e.code === selectedCode) || COURT_EXHIBITS[0];
    detailEl.innerHTML = `<strong>卷宗【证物 ${ex.code} · ${ex.title}】</strong><span>${ex.detail}</span>`;
  }

  function renderExhibitCards() {
    gridEl.replaceChildren();
    COURT_EXHIBITS.forEach((ex, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `法庭证物卡${ex.code === selectedCode ? ' 选中' : ''}`;
      btn.disabled = roundCleared || done;
      btn.innerHTML = `<span class="证物序">[${i + 1}] 证物 ${ex.code}</span><strong>${ex.icon} ${ex.title}</strong><small>${ex.brief}</small>`;
      btn.addEventListener('click', () => {
        if (roundCleared || done) return;
        selectedCode = ex.code;
        playTone(470 + i * 50, 0.06, 'sine', 0.045);
        renderExhibitCards();
        renderExhibitDetail();
      }, { signal });
      gridEl.appendChild(btn);
    });
  }

  function renderRound() {
    const rd = COURT_ROUNDS[roundIdx];
    caseTagEl.textContent = `案卷：朗月湖义卖断电纠纷案 · ${rd.stageTitle}`;
    witnessEl.textContent = rd.witness;
    quoteEl.innerHTML = `${rd.before}<mark class="法庭疑点">${rd.suspect}</mark>${rd.after}`;
    flashEl.hidden = true;
    flashEl.dataset.tone = '';
    roundCleared = false;
    hintUsedThisRound = false;
    submitBtn.disabled = false;
    submitBtn.textContent = '⚡ 出示证物 · 提出异议！ [Enter]';
    hintBtn.disabled = false;
    hintEl.textContent = '点击上方证物查阅卷宗详情，选定能击穿高亮疑点的关键证物后点「提出异议！」（支持 1–4 选证 + Enter）';
    renderExhibitCards();
    renderExhibitDetail();
    syncHud();
  }

  function showFinalVerdict(passed) {
    done = true;
    gridEl.hidden = true;
    detailEl.hidden = true;
    verdictEl.hidden = false;
    submitBtn.disabled = true;
    hintBtn.disabled = true;

    const finalScore = passed ? calcScore() : 45;
    const rating = computeRating(finalScore);
    verdictEl.replaceChildren();
    const titleRow = document.createElement('div');
    titleRow.className = '算式结算头';
    titleRow.innerHTML = passed
      ? `<span class="旗舰评级徽章 评级-${rating.grade}">${rating.grade} · ${rating.score}分</span><strong>当庭宣判：原告胜诉！真相与正义还原</strong>`
      : `<span class="旗舰评级徽章 评级-C">C · ${rating.score}分</span><strong>法庭信赖度耗尽 · 休庭重审</strong>`;
    const list = document.createElement('div');
    list.className = '算式结算列';
    if (passed) {
      solvedNotes.forEach((line, i) => {
        const p = document.createElement('div');
        p.textContent = `${i + 1}. ${line}`;
        list.appendChild(p);
      });
    } else {
      const p = document.createElement('div');
      p.textContent = '多次误举不相关证物导致法庭休庭。点击右上角「再来一局」重新梳理卷宗证据链！';
      list.appendChild(p);
    }
    verdictEl.append(titleRow, list);
    syncHud();

    if (passed) {
      hintEl.textContent = '三轮质证全部精准举证！已触发法学院 3D 实景庆贺与法商护航增益。';
      playSuccessChord();
      finish({
        score: rating.score,
        grade: rating.grade,
        note: `模拟法庭质证评级 ${rating.grade}（${rating.score}分）：3 轮关键举证全破，失误 ${misses} 次`,
      });
    } else {
      hintEl.textContent = '点击右上角「再来一局」重新开庭举证！';
      playFailTone();
    }
  }

  function handleSubmit() {
    if (done) return;
    if (roundCleared) {
      if (roundIdx + 1 >= COURT_ROUNDS.length) {
        showFinalVerdict(true);
      } else {
        roundIdx += 1;
        renderRound();
      }
      return;
    }

    const rd = COURT_ROUNDS[roundIdx];
    if (rd.accepts.includes(selectedCode)) {
      roundCleared = true;
      const msg = rd.successMap[selectedCode];
      solvedNotes.push(`证物 ${selectedCode}：${msg.replace(/^⚡\s*/, '')}`);
      flashEl.textContent = '⚡ 反对！异议成立！';
      flashEl.dataset.tone = 'good';
      flashEl.hidden = false;
      playSnapSfx(true);
      triggerShake(screenEl, 3, 140);
      hintEl.textContent = msg;
      renderExhibitCards();
      if (roundIdx + 1 >= COURT_ROUNDS.length) {
        showFinalVerdict(true);
      } else {
        submitBtn.textContent = '进入下一质证 [Enter]';
        hintBtn.disabled = true;
      }
    } else {
      misses += 1;
      trust = Math.max(0, trust - 25);
      flashEl.textContent = '⚠ 证据关联不足';
      flashEl.dataset.tone = 'bad';
      flashEl.hidden = false;
      playFailTone();
      triggerShake(screenEl, 5, 180);
      hintEl.textContent = `法官提示：${rd.wrongTip}（法庭信赖 -25%）`;
      syncHud();
      if (trust <= 0) {
        showFinalVerdict(false);
      }
    }
  }

  submitBtn.addEventListener('click', handleSubmit, { signal });

  hintBtn.addEventListener('click', () => {
    if (roundCleared || done) return;
    if (!hintUsedThisRound) {
      hintUsedThisRound = true;
      hintsUsed += 1;
      syncHud();
    }
    playTone(560, 0.08, 'sine', 0.05);
    hintEl.textContent = `💡 ${COURT_ROUNDS[roundIdx].hint}`;
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (done) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
      return;
    }
    if (roundCleared) return;
    if (['1', '2', '3', '4'].includes(e.key)) {
      e.preventDefault();
      const idx = Number(e.key) - 1;
      selectedCode = COURT_EXHIBITS[idx].code;
      playTone(470 + idx * 50, 0.06, 'sine', 0.045);
      renderExhibitCards();
      renderExhibitDetail();
    }
  }, { signal });

  function restart() {
    roundIdx = 0;
    selectedCode = 'A';
    trust = 100;
    misses = 0;
    hintsUsed = 0;
    hintUsedThisRound = false;
    roundCleared = false;
    done = false;
    solvedNotes = [];
    gridEl.hidden = false;
    detailEl.hidden = false;
    verdictEl.hidden = true;
    renderRound();
    resetRun?.();
  }

  restart();
}
