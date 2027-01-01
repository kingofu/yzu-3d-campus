// 扬子津 · 外国语学院·法学院旗舰玩法：《扬大模拟法庭 · 卷宗审查与当庭质证》
// 阶段一「阅卷取证」：翻阅五份卷宗，在证物正文中点出关键疑点收进证据链；
// 阶段二「当庭质证」：把对应证物卡拖到证人证词的高亮疑点上提出异议，四轮质证全破即胜诉。
import {
  computeRating,
  createArcadeHud,
  createHiDpiCanvas,
  createParticleSystem,
  playFailTone,
  playSnapSfx,
  playSuccessChord,
  playTone,
  triggerShake,
} from './core.js';
import { clamp, panel, roundRect, inRect, drawWrapped, drawResultOverlay, capturePointer } from './kit.js';

const W = 560;
const H = 340;
const CARD_W = 100;
const CARD_H = 104;
const CARD_GAP = 7;
const CARD_Y = 30;
const CARD_X0 = 14;
const DETAIL_X = 14;
const DETAIL_Y = 146;
const DETAIL_W = 532;
const DETAIL_H = 186;
const SUSPECT_RECT = { x: 24, y: 72, w: 512, h: 44 };
const TRIAL_CARD_Y = 178;
const TRIAL_CARD_H = 112;

export function renderCourtTrial(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const cfg = game.config || {};
  const exhibits = cfg.exhibits || [];
  const rounds = cfg.rounds || [];
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'phase', label: '阶段', value: '阅卷取证' },
      { id: 'clue', label: '线索', value: `0/${exhibits.length}` },
      { id: 'trust', label: '信赖', value: '100%' },
      { id: 'score', label: '预计分', value: '100' },
    ],
    bestRecord,
    onRestart: () => restart(),
    signal,
  });

  const shell = document.createElement('div');
  shell.className = '旗舰画布壳';
  const view = createHiDpiCanvas(W, H, '旗舰画布');
  shell.appendChild(view.canvas);
  stageEl.appendChild(shell);

  const ctrlBar = document.createElement('div');
  ctrlBar.className = '旗舰控制栏';
  const hintBtn = document.createElement('button');
  hintBtn.type = 'button';
  hintBtn.className = '小游戏次钮';
  hintBtn.textContent = '提示 (-5分)';
  const mainBtn = document.createElement('button');
  mainBtn.type = 'button';
  mainBtn.className = '互动主钮';
  mainBtn.textContent = '开庭质证 [Enter]';
  ctrlBar.append(hintBtn, mainBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  stageEl.appendChild(hintEl);

  // ---------- 状态 ----------
  let phase = 'inspect'; // inspect | trial | verdict
  let openedCode = null;
  let clues = new Set(); // exhibit codes
  let roundIdx = 0;
  let roundCleared = false;
  let trust = 100;
  let mistakes = 0;
  let hintsUsed = 0;
  let elapsedSec = 0;
  let startedAt = Date.now();
  let selectedCode = null;
  let dragCard = null; // { code, x, y, offX, offY, startX, startY }
  let hoverSuspect = false;
  let flash = null; // { text, tone, until }
  let shakeT = 0;
  let allDone = false;
  let lastRating = null;
  let rafId = 0;
  let lastTs = performance.now();
  let tAcc = 0;

  function calcScore() {
    const timePenalty = elapsedSec > 110 ? Math.min(12, Math.floor((elapsedSec - 110) / 6)) : 0;
    return Math.max(45, Math.min(100, 100 - mistakes * 12 - hintsUsed * 5 - timePenalty));
  }

  function syncHud() {
    const sc = calcScore();
    hud.setStat('phase', phase === 'inspect' ? '阅卷取证' : phase === 'trial' ? `质证 ${Math.min(rounds.length, roundIdx + 1)}/${rounds.length}` : '已结案', phase === 'inspect' ? '' : 'good');
    hud.setStat('clue', `${clues.size}/${exhibits.length}`, clues.size === exhibits.length ? 'good' : '');
    hud.setStat('trust', `${trust}%`, trust >= 75 ? '' : trust >= 50 ? 'warn' : 'bad');
    hud.setStat('score', String(sc), sc >= 92 ? 'good' : sc >= 78 ? '' : 'warn');
  }

  function setMainBtn(text) {
    mainBtn.textContent = text;
    mainBtn.disabled = false;
  }

  function setupInspect() {
    phase = 'inspect';
    openedCode = exhibits[0]?.code || null;
    clues = new Set();
    selectedCode = null;
    roundIdx = 0;
    roundCleared = false;
    trust = 100;
    dragCard = null;
    flash = null;
    setMainBtn('开庭质证 [Enter]');
    hintEl.textContent = '点击上方卷宗卡翻阅证物，在下方正文里点出 1 处关键疑点（集齐 5 条线索后开庭质证）。';
    syncHud();
  }

  function inspectLine(lineIdx) {
    if (phase !== 'inspect') return;
    const ex = exhibits.find((e) => e.code === openedCode);
    if (!ex) return;
    if (clues.has(ex.code)) {
      hintEl.textContent = `证物 ${ex.code} 已锁定疑点：${ex.clue}`;
      return;
    }
    if (lineIdx === ex.hotspot) {
      clues.add(ex.code);
      playSnapSfx(true);
      particles.emit(300, 250, { count: 14, color: '#f4b942', speed: 90, size: 2.8, life: 0.7, gravity: 40, shape: 'star' });
      hintEl.textContent = `✓ 锁定关键线索：${ex.clue}`;
      syncHud();
      if (clues.size >= exhibits.length) {
        setMainBtn('开庭质证 [Enter]');
        hintEl.textContent = '五份证物的关键疑点已全部收入证据链！点击下方「开庭质证」进入庭审。';
      }
    } else {
      playTone(240, 0.1, 'sine', 0.05);
      hintEl.textContent = `第 ${lineIdx + 1} 行不是最关键的疑点，再找找时间、数字或英文警示。`;
    }
  }

  function startTrial() {
    if (phase !== 'inspect') return;
    if (clues.size < exhibits.length) {
      hintEl.textContent = `还有 ${exhibits.length - clues.size} 份证物未找到关键疑点，点开卷宗逐行细看吧。`;
      triggerShake(shell, 3, 120);
      return;
    }
    phase = 'trial';
    roundIdx = 0;
    roundCleared = false;
    selectedCode = null;
    setupRound();
  }

  function setupRound() {
    roundCleared = false;
    selectedCode = null;
    flash = null;
    setMainBtn('提出异议 [Enter]');
    hintEl.textContent = `第 ${roundIdx + 1}/${rounds.length} 轮：把能击破高亮疑点的证物卡拖到证词疑点上，再点「提出异议」（也可点选证物后点疑点）。`;
    syncHud();
  }

  function submitEvidence(code) {
    if (phase !== 'trial' || allDone) return;
    if (roundCleared) {
      advanceTrial();
      return;
    }
    const rd = rounds[roundIdx];
    if (!rd) return;
    if (!code) {
      hintEl.textContent = '先从下方选择或拖动一张证物卡到证词疑点上。';
      return;
    }
    if (rd.accepts.includes(code)) {
      roundCleared = true;
      const msg = rd.successMap?.[code] || '⚡ 异议成立！';
      flash = { text: '⚡ 反对！异议成立！', tone: 'good', until: tAcc + 1.6 };
      playSnapSfx(true);
      particles.emit(SUSPECT_RECT.x + SUSPECT_RECT.w / 2, SUSPECT_RECT.y + 22, { count: 22, color: '#f4b942', speed: 140, size: 3, life: 0.8, gravity: 60, shape: 'star' });
      hintEl.textContent = msg;
      setMainBtn(roundIdx + 1 >= rounds.length ? '当庭宣判 [Enter]' : '进入下一质证 [Enter]');
      syncHud();
    } else {
      mistakes += 1;
      trust = Math.max(0, trust - 25);
      shakeT = 0.35;
      flash = { text: '⚠ 证据关联不足', tone: 'bad', until: tAcc + 1.3 };
      playFailTone();
      hintEl.textContent = `法官提示：${rd.wrongTip}（法庭信赖 -25%）`;
      syncHud();
      if (trust <= 0) {
        phase = 'verdict';
        allDone = true;
        const rating = computeRating(45);
        lastRating = rating;
        mainBtn.disabled = true;
        hintEl.textContent = '法庭信赖度耗尽，休庭重审！点击右上角「再来一局」重新梳理卷宗证据链。';
        playFailTone();
        finish({ score: 45, grade: 'C', note: '多次误举不相关证物导致法庭休庭（信赖度耗尽）' });
      }
    }
  }

  function advanceTrial() {
    if (phase !== 'trial' || allDone) return;
    if (!roundCleared) {
      hintEl.textContent = '先出示能击破高亮疑点的证物，再点「提出异议」。';
      return;
    }
    if (roundIdx + 1 >= rounds.length) {
      finishAll();
      return;
    }
    roundIdx += 1;
    setupRound();
  }

  function finishAll() {
    if (allDone) return;
    allDone = true;
    phase = 'verdict';
    const score = calcScore();
    const rating = computeRating(score);
    lastRating = rating;
    mainBtn.disabled = true;
    hintBtn.disabled = true;
    hintEl.textContent = `${rounds.length} 轮质证全部精准举证！点击右上角「再来一局」可重新挑战。`;
    playSuccessChord();
    finish({
      score: rating.score,
      grade: rating.grade,
      note: `模拟法庭质证评级 ${rating.grade}（${rating.score}分）：${rounds.length} 轮关键举证全破，失误 ${mistakes} 次，提示 ${hintsUsed} 次`,
    });
  }

  function handleMain() {
    if (allDone) return;
    if (phase === 'inspect') startTrial();
    else if (phase === 'trial') {
      if (roundCleared) advanceTrial();
      else submitEvidence(selectedCode);
    }
  }

  function restart() {
    allDone = false;
    mistakes = 0;
    hintsUsed = 0;
    elapsedSec = 0;
    startedAt = Date.now();
    lastRating = null;
    hintBtn.disabled = false;
    particles.clear();
    setupInspect();
    resetRun?.();
  }

  // ---------- 绘制 ----------
  function drawBackground(g) {
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#1a2228');
    grad.addColorStop(0.55, '#233239');
    grad.addColorStop(1, '#1b262b');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
  }

  function drawInspect(g) {
    exhibits.forEach((ex, i) => {
      const x = CARD_X0 + i * (CARD_W + CARD_GAP);
      const opened = openedCode === ex.code;
      const found = clues.has(ex.code);
      panel(g, x, CARD_Y, CARD_W, CARD_H, {
        fill: found ? '#f7e6b8' : opened ? '#fff6dc' : '#fbf5e6',
        stroke: found ? '#d99a2b' : opened ? '#5eead4' : 'rgba(246, 213, 122, 0.5)',
        lineWidth: opened || found ? 2.2 : 1.4,
        r: 10,
        shadow: true,
      });
      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 10.5px "Noto Sans SC", sans-serif';
      g.fillStyle = '#7a5a2a';
      g.fillText(`证物 ${ex.code}`, x + CARD_W / 2, CARD_Y + 15);
      g.font = '22px "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
      g.fillText(ex.icon || '📄', x + CARD_W / 2, CARD_Y + 40);
      drawWrapped(g, ex.title, x + CARD_W / 2, CARD_Y + 60, CARD_W - 12, 13, {
        align: 'center', font: '700 11px "Noto Sans SC", sans-serif', color: '#2a241e', maxLines: 2,
      });
      g.font = '700 10px "Noto Sans SC", sans-serif';
      g.fillStyle = found ? '#b07a2a' : 'rgba(90, 70, 40, 0.65)';
      g.fillText(found ? '✓ 已锁定疑点' : opened ? '正在翻阅…' : '点击查阅', x + CARD_W / 2, CARD_Y + CARD_H - 10);
      g.restore();
    });

    panel(g, DETAIL_X, DETAIL_Y, DETAIL_W, DETAIL_H, {
      fill: 'rgba(250, 244, 230, 0.97)',
      stroke: 'rgba(31, 94, 83, 0.3)',
      r: 12,
      shadow: true,
    });
    const ex = exhibits.find((e) => e.code === openedCode);
    if (!ex) return;
    const found = clues.has(ex.code);
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '800 14px "Noto Serif SC", "Noto Sans SC", serif';
    g.fillStyle = '#26332e';
    g.fillText(`卷宗【证物 ${ex.code} · ${ex.title}】`, DETAIL_X + 14, DETAIL_Y + 20);
    g.font = '600 10.5px "Noto Sans SC", sans-serif';
    g.fillStyle = '#7d6f58';
    g.fillText(`${ex.brief || ''} · 点击正文行找出关键疑点`, DETAIL_X + 14, DETAIL_Y + 38);
    g.restore();

    const lines = ex.lines || [];
    lines.forEach((ln, i) => {
      const ly = DETAIL_Y + 60 + i * 25;
      const isHot = i === ex.hotspot;
      const rowX = DETAIL_X + 10;
      const rowW = DETAIL_W - 20;
      if (found && isHot) {
        panel(g, rowX, ly - 11, rowW, 22, { fill: 'rgba(244, 185, 66, 0.35)', stroke: '#d99a2b', lineWidth: 1.6, r: 6, shadow: false });
      }
      g.save();
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = `${found && isHot ? '800' : '600'} 12px "Noto Sans SC", sans-serif`;
      g.fillStyle = found && isHot ? '#6b4a12' : '#2e3a35';
      g.fillText(`${i + 1}. ${ln}`, rowX + 8, ly);
      if (found && isHot) {
        g.fillStyle = '#a84232';
        g.textAlign = 'right';
        g.font = '800 11px "Noto Sans SC", sans-serif';
        g.fillText('🔍 关键疑点', rowX + rowW - 8, ly);
      }
      g.restore();
    });
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '700 11px "Noto Sans SC", sans-serif';
    g.fillStyle = found ? '#1f6b55' : '#8a5a3a';
    g.fillText(found ? `已入证据链：${ex.clue}` : '提示：重点找时间、数字、英文警示或“改接”等关键动作', DETAIL_X + 14, DETAIL_Y + DETAIL_H - 14);
    g.restore();
  }

  function drawTrial(g, t) {
    const rd = rounds[roundIdx];
    if (!rd) return;
    const shake = shakeT > 0 ? Math.sin(t * 70) * 3 * (shakeT / 0.35) : 0;
    panel(g, 14 + shake, 12, 532, 146, {
      fill: 'rgba(12, 20, 26, 0.92)',
      stroke: roundCleared ? '#f4b942' : 'rgba(160, 200, 190, 0.35)',
      lineWidth: roundCleared ? 2.2 : 1.5,
      r: 12,
      shadow: true,
    });
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '800 12.5px "Noto Sans SC", sans-serif';
    g.fillStyle = '#f6d57a';
    g.fillText(`案卷：朗月湖义卖断电纠纷案 · ${rd.stageTitle}`, 28 + shake, 30);
    g.font = '600 11px "Noto Sans SC", sans-serif';
    g.fillStyle = '#b9cfc5';
    g.fillText(rd.witness || '被告证人', 28 + shake, 48);
    g.restore();
    drawWrapped(g, rd.before || '', 28 + shake, 61, 504, 14, { font: '600 11.5px "Noto Sans SC", sans-serif', color: '#e9dfc6', maxLines: 1 });
    const hot = hoverSuspect && !roundCleared;
    panel(g, SUSPECT_RECT.x + shake, SUSPECT_RECT.y, SUSPECT_RECT.w, SUSPECT_RECT.h, {
      fill: roundCleared ? 'rgba(244, 185, 66, 0.28)' : hot ? 'rgba(244, 185, 66, 0.22)' : 'rgba(180, 60, 42, 0.34)',
      stroke: roundCleared ? '#f4b942' : hot ? '#ffe9a6' : '#ef8a6a',
      lineWidth: hot || roundCleared ? 2.4 : 1.5,
      r: 9,
      dash: roundCleared ? null : [6, 4],
    });
    drawWrapped(g, `「${rd.suspect}」`, SUSPECT_RECT.x + 12 + shake, SUSPECT_RECT.y + 13, SUSPECT_RECT.w - 24, 17, {
      align: 'center',
      font: '800 12.5px "Noto Sans SC", sans-serif',
      color: '#fff2d6',
      maxLines: 2,
    });
    drawWrapped(g, rd.after || '', 28 + shake, 124, 504, 14, { font: '600 11px "Noto Sans SC", sans-serif', color: '#d8cdb4', maxLines: 2 });

    if (flash && flash.until > t) {
      g.save();
      g.font = '800 14px "Noto Sans SC", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = flash.tone === 'good' ? '#ffe08a' : '#ff9c86';
      g.fillText(flash.text, W / 2, 152);
      g.restore();
    }

    exhibits.forEach((ex, i) => {
      const baseX = 12 + i * 108;
      const y = TRIAL_CARD_Y;
      const isSel = selectedCode === ex.code;
      const isDrag = dragCard && dragCard.code === ex.code;
      const x = isDrag ? dragCard.x - dragCard.offX : baseX;
      const cy = isDrag ? dragCard.y - dragCard.offY : y;
      panel(g, x, cy, CARD_W, TRIAL_CARD_H, {
        fill: isDrag ? '#fff0c8' : isSel ? '#fff6dc' : '#fbf5e6',
        stroke: isDrag || isSel ? '#5eead4' : 'rgba(246, 213, 122, 0.55)',
        lineWidth: isDrag || isSel ? 2.4 : 1.4,
        r: 10,
        shadow: true,
      });
      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 10.5px "Noto Sans SC", sans-serif';
      g.fillStyle = '#7a5a2a';
      g.fillText(`证物 ${ex.code}`, x + CARD_W / 2, cy + 15);
      g.font = '22px "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
      g.fillText(ex.icon || '📄', x + CARD_W / 2, cy + 40);
      drawWrapped(g, ex.title, x + CARD_W / 2, cy + 59, CARD_W - 12, 13, {
        align: 'center', font: '700 11px "Noto Sans SC", sans-serif', color: '#2a241e', maxLines: 2,
      });
      drawWrapped(g, ex.clue || '', x + CARD_W / 2, cy + 86, CARD_W - 10, 11, {
        align: 'center', font: '600 9px "Noto Sans SC", sans-serif', color: '#7a6a50', maxLines: 2,
      });
      g.restore();
    });
    if (dragCard) {
      g.save();
      g.fillStyle = 'rgba(246, 213, 122, 0.9)';
      g.beginPath();
      g.arc(dragCard.x, dragCard.y, 5, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    g.save();
    g.font = '700 10.5px "Noto Sans SC", sans-serif';
    g.fillStyle = '#b9cfc5';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(`法庭信赖 ${trust}%`, 18, 166);
    g.restore();
    panel(g, 96, 161, 170, 9, { fill: 'rgba(20, 34, 38, 0.8)', stroke: 'rgba(160, 200, 190, 0.3)', lineWidth: 1, r: 5, shadow: false });
    g.save();
    roundRect(g, 96, 161, 170, 9, 5);
    g.clip();
    g.fillStyle = trust >= 75 ? '#5eead4' : trust >= 50 ? '#f4b942' : '#ef6b5a';
    g.fillRect(96, 161, 170 * clamp(trust / 100, 0, 1), 9);
    g.restore();
  }

  function render() {
    const g = view.ctx;
    g.clearRect(0, 0, W, H);
    drawBackground(g);
    if (phase === 'inspect') drawInspect(g);
    else drawTrial(g, tAcc);
    particles.draw(g);
    if (lastRating) {
      const lines = [
        `模拟法庭质证 ${lastRating.grade === 'C' ? '休庭重审' : `${rounds.length} 轮全破`} · 失误 ${mistakes} 次 · 提示 ${hintsUsed} 次`,
        `用时 ${elapsedSec}s · 法庭信赖 ${trust}%`,
      ];
      drawResultOverlay(g, W, H, lastRating, lines, lastRating.grade === 'C' ? '#ef6b5a' : '#f4b942');
    }
  }

  // ---------- 交互 ----------
  view.canvas.addEventListener('pointerdown', (e) => {
    if (allDone) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    if (phase === 'inspect') {
      for (let i = 0; i < exhibits.length; i += 1) {
        const x = CARD_X0 + i * (CARD_W + CARD_GAP);
        if (inRect(lx, ly, x, CARD_Y, CARD_W, CARD_H)) {
          openedCode = exhibits[i].code;
          playTone(470 + i * 40, 0.06, 'sine', 0.045);
          return;
        }
      }
      const ex = exhibits.find((e2) => e2.code === openedCode);
      if (ex && inRect(lx, ly, DETAIL_X + 10, DETAIL_Y + 46, DETAIL_W - 20, 128)) {
        const idx = Math.floor((ly - (DETAIL_Y + 48)) / 25);
        if (idx >= 0 && idx < (ex.lines || []).length) inspectLine(idx);
      }
      return;
    }
    if (phase !== 'trial') return;
    for (let i = 0; i < exhibits.length; i += 1) {
      const x = 12 + i * 108;
      if (inRect(lx, ly, x, TRIAL_CARD_Y, CARD_W, TRIAL_CARD_H)) {
        selectedCode = exhibits[i].code;
        dragCard = { code: exhibits[i].code, x: lx, y: ly, offX: lx - x, offY: ly - TRIAL_CARD_Y, startX: lx, startY: ly };
        capturePointer(view.canvas, e);
        playTone(470 + i * 40, 0.06, 'sine', 0.045);
        return;
      }
    }
    if (inRect(lx, ly, SUSPECT_RECT.x, SUSPECT_RECT.y, SUSPECT_RECT.w, SUSPECT_RECT.h)) {
      if (selectedCode) submitEvidence(selectedCode);
      else hintEl.textContent = '先点选或拖动一张证物卡，再点击证词疑点提出异议。';
    }
  }, { signal });

  view.canvas.addEventListener('pointermove', (e) => {
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    if (dragCard) {
      dragCard.x = lx;
      dragCard.y = ly;
    }
    hoverSuspect = inRect(lx, ly, SUSPECT_RECT.x, SUSPECT_RECT.y, SUSPECT_RECT.w, SUSPECT_RECT.h);
  }, { signal });

  view.canvas.addEventListener('pointerup', (e) => {
    if (!dragCard) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    const d = dragCard;
    dragCard = null;
    if (inRect(lx, ly, SUSPECT_RECT.x, SUSPECT_RECT.y, SUSPECT_RECT.w, SUSPECT_RECT.h)) {
      submitEvidence(d.code);
    } else if (Math.hypot(lx - d.startX, ly - d.startY) < 8) {
      selectedCode = d.code;
    }
  }, { signal });

  view.canvas.addEventListener('pointercancel', () => { dragCard = null; }, { signal });

  mainBtn.addEventListener('click', handleMain, { signal });
  hintBtn.addEventListener('click', () => {
    if (allDone) return;
    hintsUsed += 1;
    if (phase === 'inspect') {
      const ex = exhibits.find((e2) => !clues.has(e2.code));
      if (ex) {
        openedCode = ex.code;
        const line = (ex.lines || [])[ex.hotspot] || '';
        hintEl.textContent = `💡 证物 ${ex.code} 的关键疑点在第 ${ex.hotspot + 1} 行：「${line}」`;
      }
    } else if (phase === 'trial') {
      const rd = rounds[roundIdx];
      if (rd) hintEl.textContent = `💡 ${rd.hint || ''}`;
    }
    syncHud();
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (allDone) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      handleMain();
    } else if (phase === 'trial' && ['1', '2', '3', '4', '5'].includes(e.key)) {
      const ex = exhibits[Number(e.key) - 1];
      if (ex) {
        selectedCode = ex.code;
        hintEl.textContent = `已选中证物 ${ex.code} · ${ex.title}，点「提出异议」或点击证词疑点出示。`;
      }
    }
  }, { signal });

  // ---------- 主循环 ----------
  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    tAcc += dt;
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    particles.update(dt);
    render();
    rafId = requestAnimationFrame(tick);
  }

  const timerId = setInterval(() => {
    if (allDone || signal.aborted) return;
    elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
    syncHud();
  }, 1000);

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(rafId);
    clearInterval(timerId);
    particles.clear();
  }, { once: true });

  restart();
  rafId = requestAnimationFrame(tick);
}
