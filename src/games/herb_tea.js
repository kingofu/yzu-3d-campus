// 江阳路北 · 药学系旗舰玩法：《本草茶饮配伍台 · 抓药称量 + 文火煎煮》
// 阶段一「抓药称量」：按处方从药柜抓药入戥子，每点一次 +1g，称到目标克数后封包；
// 阶段二「文火煎煮」：添柴/撤火稳住火候在文火区间，把三味本草煎成一盏明目醒神茶。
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
import { clamp, panel, roundRect, inRect, drawWrapped, drawBar, drawResultOverlay } from './kit.js';

const W = 560;
const H = 340;
const SHELF_X = [300, 428];
const SHELF_Y = [42, 96, 150];
const SHELF_W = 118;
const SHELF_H = 44;
const PAN_X = 128;
const PAN_Y = 186;
const PAN_R = 58;

export function renderHerbTea(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const cfg = game.config || {};
  const prescription = cfg.prescription || [];
  const shelf = cfg.shelf || [];
  const heatCfg = cfg.heat || { targetMin: 52, targetMax: 74, duration: 8 };
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'phase', label: '阶段', value: '抓药称量' },
      { id: 'progress', label: '称量/火候', value: `0/${prescription.length}` },
      { id: 'time', label: '用时', value: '0s' },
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
  const minusBtn = document.createElement('button');
  minusBtn.type = 'button';
  minusBtn.className = '小游戏次钮';
  minusBtn.textContent = '取回 1g [↓]';
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = '小游戏次钮';
  addBtn.textContent = '添柴 +8 [↑]';
  const mainBtn = document.createElement('button');
  mainBtn.type = 'button';
  mainBtn.className = '互动主钮';
  mainBtn.textContent = '封包入库 [Enter]';
  ctrlBar.append(hintBtn, minusBtn, addBtn, mainBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  stageEl.appendChild(hintEl);

  // ---------- 状态 ----------
  let phase = 'weigh'; // weigh | boil
  let herbIdx = 0;
  let panWeight = 0;
  let wrapped = 0;
  let heat = 34;
  let progress = 0;
  let draftTimer = 0;
  let draftFlash = 0;
  let draftText = '';
  let overflowT = 0;
  let overflowCooldown = 0;
  let heatPenalty = 0;
  let mistakes = 0;
  let hintsUsed = 0;
  let elapsedSec = 0;
  let startedAt = Date.now();
  let cardFlash = {}; // id -> t
  let panFlash = 0;
  let allDone = false;
  let lastRating = null;
  let rafId = 0;
  let lastTs = performance.now();
  let tAcc = 0;
  let steamAcc = 0;
  let shakeT = 0;

  function currentHerb() {
    return prescription[herbIdx] || null;
  }

  function calcScore() {
    const timePenalty = elapsedSec > 110 ? Math.min(12, Math.floor((elapsedSec - 110) / 6)) : 0;
    return Math.max(60, Math.min(100, 100 - mistakes * 5 - heatPenalty - timePenalty));
  }

  function syncHud() {
    const sc = calcScore();
    hud.setStat('phase', phase === 'weigh' ? '抓药称量' : '文火煎煮', phase === 'boil' ? 'good' : '');
    if (phase === 'weigh') {
      hud.setStat('progress', `${wrapped}/${prescription.length} 味`, wrapped > 0 ? 'good' : '');
    } else {
      const inBand = heat >= heatCfg.targetMin && heat <= heatCfg.targetMax;
      hud.setStat('progress', `火候 ${Math.round(heat)}°`, heat > 86 ? 'bad' : inBand ? 'good' : 'warn');
    }
    hud.setStat('time', `${elapsedSec}s`, elapsedSec > 130 ? 'warn' : '');
    hud.setStat('score', String(sc), sc >= 92 ? 'good' : sc >= 78 ? '' : 'warn');
  }

  function setupWeigh() {
    phase = 'weigh';
    herbIdx = 0;
    panWeight = 0;
    wrapped = 0;
    heat = 34;
    progress = 0;
    draftTimer = 0;
    draftFlash = 0;
    overflowT = 0;
    overflowCooldown = 0;
    heatPenalty = 0;
    cardFlash = {};
    panFlash = 0;
    addBtn.hidden = true;
    minusBtn.hidden = false;
    mainBtn.textContent = '封包入库 [Enter]';
    hintEl.textContent = `当前处方：${prescription.map((p) => `${p.label} ${p.grams}g`).join('、')}。点击右侧药柜抓药（每次 +1g），称准后点「封包入库」。`;
    syncHud();
  }

  function addHerb(id) {
    if (phase !== 'weigh' || allDone) return;
    const cur = currentHerb();
    if (!cur) return;
    const item = shelf.find((s) => s.id === id);
    if (!item) return;
    if (item.id !== cur.id) {
      mistakes += 1;
      cardFlash[id] = 0.5;
      shakeT = 0.3;
      playFailTone();
      hintEl.textContent = `「${item.label}」不合本方：${item.note || '请按处方抓取清润三味'}。当前应抓「${cur.label}」。`;
      syncHud();
      return;
    }
    panWeight += 1;
    panFlash = 0.2;
    playTone(460 + Math.min(12, panWeight) * 22, 0.06, 'triangle', 0.05);
    if (panWeight > cur.grams) {
      hintEl.textContent = `已超量 ${panWeight - cur.grams}g！点击药盘或「取回 1g」取下多余药材。`;
    } else if (panWeight === cur.grams) {
      hintEl.textContent = `⚖ 戥子平衡：${cur.label} 正好 ${cur.grams}g！点击「封包入库」锁定这味药。`;
    } else {
      hintEl.textContent = `${cur.label} 已抓 ${panWeight}g / 目标 ${cur.grams}g，继续点击药柜称量。`;
    }
    syncHud();
  }

  function removeGram() {
    if (phase !== 'weigh' || allDone) return;
    if (panWeight <= 0) {
      hintEl.textContent = '药盘已经是空的啦。';
      return;
    }
    panWeight -= 1;
    playTone(330, 0.05, 'sine', 0.04);
    const cur = currentHerb();
    hintEl.textContent = cur ? `${cur.label} 盘内 ${panWeight}g / 目标 ${cur.grams}g` : '';
  }

  function wrapHerb() {
    if (phase !== 'weigh' || allDone) return;
    const cur = currentHerb();
    if (!cur) return;
    if (panWeight !== cur.grams) {
      panFlash = 0.5;
      triggerShake(shell, 3, 120);
      playTone(230, 0.12, 'sine', 0.05);
      hintEl.textContent = `戥子还没平衡：${cur.label} 当前 ${panWeight}g，目标 ${cur.grams}g。`;
      return;
    }
    wrapped += 1;
    playSnapSfx(true);
    particles.emit(PAN_X, PAN_Y - 10, { count: 14, color: '#f4b942', speed: 80, size: 2.6, life: 0.6, gravity: 40, shape: 'star' });
    herbIdx += 1;
    panWeight = 0;
    if (herbIdx >= prescription.length) {
      phase = 'boil';
      heat = 34;
      progress = 0;
      draftTimer = 1.2;
      minusBtn.hidden = true;
      addBtn.hidden = false;
      mainBtn.textContent = '文火慢煎中… [↑/↓ 调火]';
      mainBtn.disabled = true;
      hintEl.textContent = `三味药材已封包入锅！用「添柴 +8 / 撤火 -8」把火候稳在文火区 ${heatCfg.targetMin}–${heatCfg.targetMax}°，煎煮 ${heatCfg.duration} 秒即可出茶。`;
      playSuccessChord();
    } else {
      const next = currentHerb();
      hintEl.textContent = `✓ ${cur.label} 已封包！下一味：${next.label}，目标 ${next.grams}g。`;
    }
    syncHud();
  }

  function adjustHeat(delta) {
    if (phase !== 'boil' || allDone) return;
    heat = clamp(heat + delta, 0, 100);
    playTone(delta > 0 ? 560 : 380, 0.06, 'sine', 0.045);
    syncHud();
  }

  function finishAll() {
    if (allDone) return;
    allDone = true;
    const score = calcScore();
    const rating = computeRating(score);
    lastRating = rating;
    hintBtn.disabled = true;
    addBtn.disabled = true;
    minusBtn.disabled = true;
    mainBtn.disabled = true;
    hintEl.textContent = '一盏清香四溢的「扬大本草明目醒神茶」出炉！点击右上角「再来一局」可再次调配。';
    playSuccessChord();
    finish({
      score: rating.score,
      grade: rating.grade,
      note: `本草茶饮配伍评级 ${rating.grade}（${rating.score}分）：三味称量封包，文火煎煮 ${elapsedSec}s，失误 ${mistakes} 次`,
    });
  }

  function restart() {
    allDone = false;
    mistakes = 0;
    hintsUsed = 0;
    elapsedSec = 0;
    startedAt = Date.now();
    lastRating = null;
    hintBtn.disabled = false;
    minusBtn.disabled = false;
    addBtn.disabled = false;
    mainBtn.disabled = false;
    particles.clear();
    setupWeigh();
    resetRun?.();
  }

  // ---------- 绘制 ----------
  function drawBackground(g) {
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#1c3a34');
    grad.addColorStop(0.55, '#264b40');
    grad.addColorStop(1, '#1e3a30');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
  }

  function drawWeigh(g, t) {
    // 处方卡
    panel(g, 14, 14, 266, 124, { fill: 'rgba(251, 245, 230, 0.96)', stroke: 'rgba(217, 154, 43, 0.5)', r: 12, shadow: true });
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '800 13px "Noto Serif SC", "Noto Sans SC", serif';
    g.fillStyle = '#5b3a16';
    g.fillText('明目醒神茶 · 处方', 26, 32);
    prescription.forEach((p, i) => {
      const y = 56 + i * 25;
      const done = i < wrapped;
      const cur = i === herbIdx;
      if (cur) panel(g, 22, y - 11, 250, 22, { fill: 'rgba(244, 185, 66, 0.28)', stroke: '#d99a2b', lineWidth: 1.4, r: 6, shadow: false });
      g.font = `${cur ? '800' : '600'} 12px "Noto Sans SC", sans-serif`;
      g.fillStyle = done ? '#1f6b55' : '#3a2e20';
      g.fillText(`${done ? '✓' : cur ? '▶' : '·'} ${p.label} ${p.grams}g · ${p.note}`, 30, y);
    });
    g.restore();

    // 戥子药盘
    const cur = currentHerb();
    const shake = shakeT > 0 ? Math.sin(t * 70) * 3 * (shakeT / 0.3) : 0;
    g.save();
    g.translate(shake, 0);
    panel(g, 14, 152, 266, 172, { fill: 'rgba(12, 30, 26, 0.55)', stroke: 'rgba(246, 213, 122, 0.35)', r: 12 });
    // 盘
    g.save();
    g.strokeStyle = '#d9b36a';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(PAN_X, PAN_Y, PAN_R, 0, Math.PI);
    g.stroke();
    g.fillStyle = panFlash > 0 ? 'rgba(244, 185, 66, 0.35)' : 'rgba(251, 245, 230, 0.16)';
    g.beginPath();
    g.arc(PAN_X, PAN_Y, PAN_R, 0, Math.PI);
    g.closePath();
    g.fill();
    // 药材堆
    if (cur) {
      const pile = Math.min(14, panWeight);
      for (let i = 0; i < pile; i += 1) {
        const a = i * 2.39996;
        const rr = 8 + (i % 5) * 4;
        g.fillStyle = i % 2 === 0 ? '#7fb069' : '#b7d37e';
        g.beginPath();
        g.ellipse(PAN_X + Math.cos(a) * rr, PAN_Y - 4 - Math.sin(a) * rr * 0.45, 5, 2.6, a, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 12px "Noto Sans SC", sans-serif';
    g.fillStyle = '#f3dfae';
    g.fillText(cur ? `正在称：${cur.label}` : '已全部封包', PAN_X, 168);
    g.font = '800 26px "Noto Sans SC", sans-serif';
    g.fillStyle = panWeight === (cur?.grams ?? -1) ? '#ffe08a' : '#fbf4e2';
    g.fillText(`${panWeight} g`, PAN_X, 214);
    g.font = '700 12px "Noto Sans SC", sans-serif';
    g.fillStyle = '#cfe6da';
    g.fillText(cur ? `目标 ${cur.grams} g · 点击药盘取回 1g` : '', PAN_X, 244);
    // 平衡刻度条
    const target = cur?.grams || 1;
    drawBar(g, 34, 266, 226, 10, panWeight / target, { fill: panWeight === target ? '#5eead4' : panWeight > target ? '#ef6b5a' : '#f4b942', bg: 'rgba(255,255,255,0.12)' });
    g.font = '600 10.5px "Noto Sans SC", sans-serif';
    g.fillStyle = '#cfe6da';
    g.fillText(panWeight === target ? '⚖ 戥子平衡！可封包入库' : panWeight > target ? '已超量，请取回多余药材' : '继续抓药至平衡', PAN_X, 292);
    g.restore();
    g.restore();

    // 药柜
    shelf.forEach((item, i) => {
      const x = SHELF_X[i % 2];
      const y = SHELF_Y[Math.floor(i / 2)];
      const flash = (cardFlash[item.id] || 0) > 0;
      const isCur = cur && item.id === cur.id;
      panel(g, x, y, SHELF_W, SHELF_H, {
        fill: flash ? '#f6c6bd' : isCur ? '#fff0c8' : '#f7ecd2',
        stroke: flash ? '#c4573f' : isCur ? '#d99a2b' : 'rgba(120, 80, 34, 0.45)',
        lineWidth: isCur || flash ? 2.2 : 1.4,
        r: 9,
        shadow: true,
      });
      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 11px "Noto Sans SC", sans-serif';
      g.fillStyle = '#4a3320';
      g.fillText(item.label, x + SHELF_W / 2, y + 14);
      g.font = '600 9.5px "Noto Sans SC", sans-serif';
      g.fillStyle = item.good ? '#5d6e55' : '#a84232';
      g.fillText(item.note || '', x + SHELF_W / 2, y + 31);
      g.restore();
    });
    // 药柜标题
    g.save();
    g.font = '700 12px "Noto Sans SC", sans-serif';
    g.fillStyle = '#f3dfae';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText('药柜 · 点击抓药 +1g', 300, 26);
    g.restore();
  }

  function drawBoil(g, t) {
    const inBand = heat >= heatCfg.targetMin && heat <= heatCfg.targetMax;
    // 左侧火候面板
    panel(g, 14, 14, 250, 312, { fill: 'rgba(251, 245, 230, 0.96)', stroke: 'rgba(217, 154, 43, 0.5)', r: 12, shadow: true });
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '800 13px "Noto Serif SC", "Noto Sans SC", serif';
    g.fillStyle = '#5b3a16';
    g.fillText('文火煎煮 · 火候控制', 28, 34);
    // 火候条
    const barX = 40;
    const barY = 60;
    const barW = 40;
    const barH = 170;
    panel(g, barX, barY, barW, barH, { fill: 'rgba(40, 26, 14, 0.85)', stroke: 'rgba(120, 80, 34, 0.6)', lineWidth: 1.4, r: 8, shadow: false });
    const yOf = (v) => barY + barH * (1 - clamp(v, 0, 100) / 100);
    // 目标区间
    g.fillStyle = 'rgba(94, 234, 212, 0.28)';
    g.fillRect(barX + 2, yOf(heatCfg.targetMax), barW - 4, yOf(heatCfg.targetMin) - yOf(heatCfg.targetMax));
    // 当前火候
    const hy = yOf(heat);
    g.fillStyle = heat > 86 ? '#ef6b5a' : inBand ? '#5eead4' : '#f4b942';
    g.fillRect(barX + 4, hy - 3, barW - 8, 6);
    g.font = '700 10px "Noto Sans SC", sans-serif';
    g.fillStyle = '#5b3a16';
    g.textAlign = 'left';
    g.fillText(`${heatCfg.targetMax}°`, barX + barW + 8, yOf(heatCfg.targetMax));
    g.fillText(`${heatCfg.targetMin}°`, barX + barW + 8, yOf(heatCfg.targetMin));
    g.fillText('文火区', barX + barW + 8, yOf((heatCfg.targetMin + heatCfg.targetMax) / 2));
    g.font = '800 22px "Noto Sans SC", sans-serif';
    g.fillStyle = heat > 86 ? '#c4573f' : inBand ? '#1f6b55' : '#8a5a2a';
    g.fillText(`${Math.round(heat)}°`, 108, 112);
    g.font = '700 11px "Noto Sans SC", sans-serif';
    g.fillStyle = '#6b5a44';
    g.fillText(heat > 86 ? '武火过猛，药汁将溢！' : inBand ? '火候正好，药香渐浓' : heat < 40 ? '火太小啦，快添柴' : '正在升温…', 108, 140);
    // 煎煮进度
    g.font = '700 11.5px "Noto Sans SC", sans-serif';
    g.fillStyle = '#5b3a16';
    g.fillText(`煎煮进度 ${Math.round(progress * 100)}%`, 28, 250);
    drawBar(g, 28, 262, 220, 12, progress, { fill: '#d99a2b', bg: 'rgba(90, 60, 30, 0.18)' });
    g.font = '600 10.5px "Noto Sans SC", sans-serif';
    g.fillStyle = '#6b5a44';
    g.fillText(`火候在 ${heatCfg.targetMin}–${heatCfg.targetMax}° 内才会累积进度`, 28, 292);
    g.fillText('键盘 ↑ 添柴 / ↓ 撤火', 28, 310);
    g.restore();

    // 右侧砂锅
    g.save();
    const cx = 408;
    const cy = 176;
    // 灶台
    g.fillStyle = 'rgba(20, 16, 12, 0.55)';
    g.beginPath();
    g.ellipse(cx, 286, 112, 22, 0, 0, Math.PI * 2);
    g.fill();
    // 火焰
    const flameH = 18 + heat * 0.9;
    for (let i = 0; i < 5; i += 1) {
      const fx = cx - 56 + i * 28;
      const flick = Math.sin(t * 9 + i * 1.7) * 5;
      g.fillStyle = heat > 86 ? 'rgba(255, 120, 70, 0.85)' : 'rgba(255, 176, 70, 0.82)';
      g.beginPath();
      g.moveTo(fx - 10, 282);
      g.quadraticCurveTo(fx + flick, 282 - flameH * 0.6, fx, 282 - flameH);
      g.quadraticCurveTo(fx - flick, 282 - flameH * 0.6, fx + 10, 282);
      g.closePath();
      g.fill();
    }
    // 砂锅
    g.fillStyle = '#3a2a22';
    g.beginPath();
    g.ellipse(cx, 190, 88, 60, 0, 0, Math.PI);
    g.fill();
    g.fillStyle = '#5a4034';
    g.beginPath();
    g.ellipse(cx, 190, 88, 22, 0, 0, Math.PI * 2);
    g.fill();
    // 药汤
    const soupHue = 40 + progress * 20;
    g.fillStyle = `hsl(${soupHue}, 62%, ${34 + progress * 16}%)`;
    g.beginPath();
    g.ellipse(cx, 192, 76, 16, 0, 0, Math.PI * 2);
    g.fill();
    // 锅耳
    g.strokeStyle = '#3a2a22';
    g.lineWidth = 7;
    g.beginPath();
    g.arc(cx - 94, 184, 12, Math.PI * 0.5, Math.PI * 1.5);
    g.stroke();
    g.beginPath();
    g.arc(cx + 94, 184, 12, Math.PI * 1.5, Math.PI * 0.5);
    g.stroke();
    // 蒸汽
    g.globalAlpha = 0.5;
    g.fillStyle = '#f5f0e2';
    for (let i = 0; i < 4; i += 1) {
      const sx = cx - 42 + i * 28;
      const sy = 150 - ((t * 22 + i * 37) % 60);
      g.beginPath();
      g.arc(sx + Math.sin(t * 2 + i) * 6, sy, 8 + (150 - sy) * 0.08, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();

    // 扰动提示
    if (draftFlash > 0 && draftText) {
      g.save();
      g.font = '800 12px "Noto Sans SC", sans-serif';
      g.fillStyle = '#ffe08a';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(draftText, cx, 40);
      g.restore();
    }
    if (overflowT > 0) {
      g.save();
      g.font = '800 12px "Noto Sans SC", sans-serif';
      g.fillStyle = '#ff9c86';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('⚠ 武火过猛！快撤火，药汁要溢出来啦', cx, 316);
      g.restore();
    }
  }

  function render() {
    const g = view.ctx;
    g.clearRect(0, 0, W, H);
    drawBackground(g);
    if (phase === 'weigh') drawWeigh(g, tAcc);
    else drawBoil(g, tAcc);
    particles.draw(g);
    if (lastRating) {
      drawResultOverlay(g, W, H, lastRating, [
        `本草茶饮配伍 ${lastRating.label} · 三味称量封包 · 失误 ${mistakes} 次`,
        `用时 ${elapsedSec}s · 火候偏差扣分 ${Math.round(heatPenalty)}`,
      ], '#f4b942');
    }
  }

  // ---------- 交互 ----------
  view.canvas.addEventListener('pointerdown', (e) => {
    if (allDone) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    if (phase === 'weigh') {
      shelf.forEach((item, i) => {
        const x = SHELF_X[i % 2];
        const y = SHELF_Y[Math.floor(i / 2)];
        if (inRect(lx, ly, x, y, SHELF_W, SHELF_H)) addHerb(item.id);
      });
      if (Math.hypot(lx - PAN_X, ly - (PAN_Y - 10)) < PAN_R + 8) removeGram();
    }
  }, { signal });

  minusBtn.addEventListener('click', removeGram, { signal });
  addBtn.addEventListener('click', () => adjustHeat(8), { signal });
  mainBtn.addEventListener('click', wrapHerb, { signal });
  hintBtn.addEventListener('click', () => {
    if (allDone) return;
    hintsUsed += 1;
    if (phase === 'weigh') {
      const cur = currentHerb();
      hintEl.textContent = cur ? `💡 当前应抓「${cur.label}」${cur.grams}g：每次点击 +1g，称准后封包。` : '';
    } else {
      hintEl.textContent = `💡 火候高于 ${heatCfg.targetMax}° 就撤火，低于 ${heatCfg.targetMin}° 就添柴，尽量让火候指针停在青绿区间。`;
    }
    syncHud();
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (allDone) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (phase === 'weigh') wrapHerb();
    } else if (e.key === 'ArrowUp' || e.key === 'w') {
      e.preventDefault();
      adjustHeat(8);
    } else if (e.key === 'ArrowDown' || e.key === 's') {
      e.preventDefault();
      if (phase === 'weigh') removeGram();
      else adjustHeat(-8);
    }
  }, { signal });

  // ---------- 主循环 ----------
  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    tAcc += dt;
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    if (panFlash > 0) panFlash = Math.max(0, panFlash - dt);
    for (const k of Object.keys(cardFlash)) {
      cardFlash[k] = Math.max(0, cardFlash[k] - dt);
      if (cardFlash[k] <= 0) delete cardFlash[k];
    }
    if (draftFlash > 0) draftFlash = Math.max(0, draftFlash - dt);
    if (overflowCooldown > 0) overflowCooldown = Math.max(0, overflowCooldown - dt);

    if (phase === 'boil' && !allDone) {
      const inBand = heat >= heatCfg.targetMin && heat <= heatCfg.targetMax;
      if (inBand) progress = Math.min(1, progress + dt / heatCfg.duration);
      if (heat > 86) {
        overflowT = 0.8;
        heatPenalty = Math.min(22, heatPenalty + dt * 10);
        if (overflowCooldown <= 0) {
          overflowCooldown = 1.4;
          heat = Math.max(0, heat - 16);
          draftText = '溢锅啦！火候骤降，快稳住文火';
          draftFlash = 1.4;
          playFailTone();
          syncHud();
        }
      } else {
        overflowT = Math.max(0, overflowT - dt);
      }
      draftTimer -= dt;
      if (draftTimer <= 0) {
        draftTimer = 1.1 + Math.random() * 0.8;
        const drift = (Math.random() > 0.5 ? 1 : -1) * (6 + Math.random() * 6);
        heat = clamp(heat + drift, 0, 100);
        draftText = drift > 0 ? `一阵穿堂风：火候 +${Math.round(drift)}°` : `柴火稍弱：火候 ${Math.round(drift)}°`;
        draftFlash = 1.1;
        playTone(drift > 0 ? 430 : 320, 0.05, 'sine', 0.035);
        syncHud();
      }
      if (progress >= 1) finishAll();
    }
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
