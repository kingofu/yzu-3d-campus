// 文汇路 · 动物科学与技术学院旗舰玩法：《扬大酸奶研发实验室 · 配料 → 发酵 → 灌装》
// ① 投料：鲜牛乳 + 菌种 + 1 款风味；② 恒温发酵：升/降温稳住 40–44°C；③ 灌装：液位到刻度线时停灌。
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
const SHELF_X = 356;
const SHELF_Y0 = 22;
const SHELF_W = 188;
const SHELF_H = 34;
const SHELF_GAP = 5;
const TANK_X = 64;
const TANK_Y = 58;
const TANK_W = 222;
const TANK_H = 188;
const SLOT_Y = 276;

export function renderYogurtLab(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const cfg = game.config || {};
  const bases = cfg.bases || [];
  const flavors = cfg.flavors || [];
  const decoys = cfg.decoys || [];
  const fermentCfg = cfg.ferment || { targetMin: 40, targetMax: 44, duration: 7 };
  const fillCfg = cfg.fill || { bottles: 3, targetMin: 84, targetMax: 96 };
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'phase', label: '阶段', value: '配料投料' },
      { id: 'stat', label: '温度/进度', value: '0/3' },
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
  const upBtn = document.createElement('button');
  upBtn.type = 'button';
  upBtn.className = '小游戏次钮';
  upBtn.textContent = '升温 +2 [↑]';
  upBtn.hidden = true;
  const downBtn = document.createElement('button');
  downBtn.type = 'button';
  downBtn.className = '小游戏次钮';
  downBtn.textContent = '降温 -2 [↓]';
  downBtn.hidden = true;
  const mainBtn = document.createElement('button');
  mainBtn.type = 'button';
  mainBtn.className = '互动主钮';
  mainBtn.textContent = '投料完成 · 开始发酵 [Enter]';
  ctrlBar.append(hintBtn, upBtn, downBtn, mainBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  stageEl.appendChild(hintEl);

  // ---------- 状态 ----------
  let phase = 'mix'; // mix | ferment | fill | done
  let selected = []; // ids
  let cardFlash = {};
  let temp = 26;
  let progress = 0;
  let driftTimer = 0;
  let overheatT = 0;
  let overheatCooldown = 0;
  let fermentPenalty = 0;
  let fillLevel = 0; // 0..1.1
  let bottleIdx = 0;
  let bottleScores = [];
  let fillPenalty = 0;
  let chosenFlavor = null;
  let mistakes = 0;
  let hintsUsed = 0;
  let elapsedSec = 0;
  let startedAt = Date.now();
  let allDone = false;
  let lastRating = null;
  let rafId = 0;
  let lastTs = performance.now();
  let tAcc = 0;
  let shakeT = 0;
  let bubbleT = 0;

  function allItems() {
    return [...bases, ...flavors, ...decoys];
  }

  function calcScore() {
    const timePenalty = elapsedSec > 120 ? Math.min(12, Math.floor((elapsedSec - 120) / 6)) : 0;
    return Math.max(60, Math.min(100, 100 - mistakes * 6 - fermentPenalty - fillPenalty - timePenalty));
  }

  function syncHud() {
    const sc = calcScore();
    hud.setStat('phase', phase === 'mix' ? '配料投料' : phase === 'ferment' ? '恒温发酵' : phase === 'fill' ? '冷链灌装' : '已出库', phase === 'mix' ? '' : 'good');
    if (phase === 'mix') hud.setStat('stat', `${selected.length}/3`, selected.length === 3 ? 'good' : '');
    else if (phase === 'ferment') hud.setStat('stat', `${Math.round(temp)}°C`, temp > 50 ? 'bad' : temp >= fermentCfg.targetMin && temp <= fermentCfg.targetMax ? 'good' : 'warn');
    else hud.setStat('stat', `${Math.min(fillCfg.bottles, bottleIdx + 1)}/${fillCfg.bottles} 瓶`, '');
    hud.setStat('time', `${elapsedSec}s`, elapsedSec > 140 ? 'warn' : '');
    hud.setStat('score', String(sc), sc >= 92 ? 'good' : sc >= 78 ? '' : 'warn');
  }

  function setupMix() {
    phase = 'mix';
    selected = [];
    cardFlash = {};
    temp = 26;
    progress = 0;
    driftTimer = 0;
    overheatT = 0;
    overheatCooldown = 0;
    fermentPenalty = 0;
    fillLevel = 0;
    bottleIdx = 0;
    bottleScores = [];
    fillPenalty = 0;
    chosenFlavor = null;
    upBtn.hidden = true;
    downBtn.hidden = true;
    mainBtn.disabled = false;
    mainBtn.textContent = '投料完成 · 开始发酵 [Enter]';
    hintEl.textContent = '点击右侧原料投入发酵罐：牧场鲜牛乳 + 保加利亚乳杆菌 + 任选 1 款风味（共 3 项，避开朝天椒粉/冰镇汽水）。';
    syncHud();
  }

  function pickIngredient(item) {
    if (phase !== 'mix' || allDone) return;
    if (!item) return;
    const isDecoy = decoys.some((d) => d.id === item.id);
    if (isDecoy) {
      mistakes += 1;
      cardFlash[item.id] = 0.5;
      shakeT = 0.3;
      playFailTone();
      hintEl.textContent = `「${item.label}」会破坏发酵风味，别投进发酵罐！`;
      syncHud();
      return;
    }
    const idx = selected.indexOf(item.id);
    if (idx >= 0) {
      selected.splice(idx, 1);
      playTone(340, 0.06, 'sine', 0.04);
      hintEl.textContent = `已从发酵罐取出「${item.label}」。`;
    } else if (selected.length >= 3) {
      hintEl.textContent = '发酵罐最多投入 3 项原料，点击罐内已投原料可取回。';
      return;
    } else {
      selected.push(item.id);
      playTone(500 + selected.length * 70, 0.07, 'triangle', 0.06);
      hintEl.textContent = `已投入「${item.label}」（${selected.length}/3）。`;
    }
    syncHud();
  }

  function startFerment() {
    if (phase !== 'mix' || allDone) return;
    const baseOk = bases.every((b) => selected.includes(b.id));
    const chosenFlavors = flavors.filter((f) => selected.includes(f.id));
    if (!baseOk || chosenFlavors.length !== 1 || selected.length !== 3) {
      shakeT = 0.3;
      playTone(230, 0.12, 'sine', 0.05);
      hintEl.textContent = '配方不完整：需要「鲜牛乳 + 发酵菌种 + 恰好 1 款风味」，共 3 项原料。';
      return;
    }
    chosenFlavor = chosenFlavors[0];
    phase = 'ferment';
    temp = 26;
    progress = 0;
    driftTimer = 1.0;
    overheatT = 0;
    overheatCooldown = 0;
    upBtn.hidden = false;
    downBtn.hidden = false;
    mainBtn.disabled = true;
    mainBtn.textContent = '恒温发酵中…';
    hintEl.textContent = `开始发酵！用「升温 +2 / 降温 -2」把温度稳在 ${fermentCfg.targetMin}–${fermentCfg.targetMax}°C，保持 ${fermentCfg.duration} 秒。`;
    playSnapSfx(true);
    syncHud();
  }

  function adjustTemp(delta) {
    if (phase !== 'ferment' || allDone) return;
    temp = clamp(temp + delta, 0, 60);
    playTone(delta > 0 ? 540 : 400, 0.06, 'sine', 0.045);
    syncHud();
  }

  function startFill() {
    phase = 'fill';
    fillLevel = 0;
    bottleIdx = 0;
    bottleScores = [];
    upBtn.hidden = true;
    downBtn.hidden = true;
    mainBtn.disabled = false;
    mainBtn.textContent = '停止灌装 [Enter]';
    hintEl.textContent = `灌装第 1/${fillCfg.bottles} 瓶：液位升到刻度线 ${fillCfg.targetMin}%–${fillCfg.targetMax}% 时，点击画布或按「停止灌装」。`;
    syncHud();
  }

  function stopFill() {
    if (phase !== 'fill' || allDone) return;
    const pct = fillLevel * 100;
    if (pct < fillCfg.targetMin) {
      hintEl.textContent = `液位 ${Math.round(pct)}% 还没到刻度线（${fillCfg.targetMin}%–${fillCfg.targetMax}%），再灌一会儿。`;
      return;
    }
    let note = '';
    if (pct > fillCfg.targetMax) {
      const over = pct - fillCfg.targetMax;
      fillPenalty += 8 + Math.min(8, over * 0.4);
      mistakes += 1;
      playFailTone();
      note = `第 ${bottleIdx + 1} 瓶略溢出（${Math.round(pct)}%），扣 ${Math.round(8 + Math.min(8, over * 0.4))} 分`;
    } else {
      const err = Math.abs(pct - (fillCfg.targetMin + fillCfg.targetMax) / 2);
      const pen = Math.round(err * 0.25);
      fillPenalty += pen;
      playSnapSfx(true);
      note = `第 ${bottleIdx + 1} 瓶灌装精准（${Math.round(pct)}%，扣 ${pen} 分）`;
    }
    bottleScores.push(Math.round(pct));
    bottleIdx += 1;
    fillLevel = 0;
    if (bottleIdx >= fillCfg.bottles) {
      finishAll();
    } else {
      hintEl.textContent = `${note} · 继续灌装第 ${bottleIdx + 1}/${fillCfg.bottles} 瓶。`;
      syncHud();
    }
  }

  function finishAll() {
    if (allDone) return;
    allDone = true;
    phase = 'done';
    const score = calcScore();
    const rating = computeRating(score);
    lastRating = rating;
    hintBtn.disabled = true;
    upBtn.disabled = true;
    downBtn.disabled = true;
    mainBtn.disabled = true;
    hintEl.textContent = `${cfg.successNote || '新批次扬大酸奶检验合格！'}（${chosenFlavor?.flavorName || '扬大酸奶'}）`;
    playSuccessChord();
    finish({
      score: rating.score,
      grade: rating.grade,
      note: `酸奶研发评级 ${rating.grade}（${rating.score}分）：${chosenFlavor?.flavorName || '扬大酸奶'}，灌装 ${bottleScores.join('% / ')}%，用时 ${elapsedSec}s`,
      extraFlavor: chosenFlavor?.flavorName || cfg.defaultFlavor || '扬大研发限定酸奶',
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
    upBtn.disabled = false;
    downBtn.disabled = false;
    particles.clear();
    setupMix();
    resetRun?.();
  }

  // ---------- 绘制 ----------
  function drawBackground(g) {
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#16333a');
    grad.addColorStop(0.55, '#1f4a4c');
    grad.addColorStop(1, '#1a3b3b');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
  }

  function drawTank(g, t) {
    panel(g, 16, 14, 322, 312, { fill: 'rgba(251, 245, 230, 0.95)', stroke: 'rgba(31, 94, 83, 0.3)', r: 12, shadow: true });
    // 罐体
    g.save();
    roundRect(g, TANK_X, TANK_Y, TANK_W, TANK_H, 26);
    g.fillStyle = 'rgba(190, 220, 214, 0.35)';
    g.fill();
    g.strokeStyle = '#6a8f88';
    g.lineWidth = 4;
    g.stroke();
    // 奶液
    if (phase === 'mix') {
      const level = 0.12 + selected.length * 0.13;
      const lh = TANK_H * level;
      g.save();
      roundRect(g, TANK_X + 5, TANK_Y + TANK_H - lh - 5, TANK_W - 10, lh, 18);
      g.fillStyle = '#fdf8ec';
      g.fill();
      g.restore();
      // 已投原料粒子
      selected.forEach((id, i) => {
        const item = allItems().find((x) => x.id === id);
        const color = flavors.some((f) => f.id === id) ? '#f2b84b' : '#8fc7b8';
        g.fillStyle = color;
        for (let k = 0; k < 5; k += 1) {
          g.beginPath();
          g.arc(TANK_X + 50 + i * 46 + Math.cos(t * 1.4 + k) * 12, TANK_Y + 120 + Math.sin(t * 1.2 + k * 2) * 14, 4, 0, Math.PI * 2);
          g.fill();
        }
      });
      drawWrapped(g, selected.length ? selected.map((id) => allItems().find((x) => x.id === id)?.label || id).join(' + ') : '等待投料…', TANK_X + TANK_W / 2, TANK_Y + 20, TANK_W - 30, 16, {
        align: 'center', font: '700 12px "Noto Sans SC", sans-serif', color: '#2a4a44', maxLines: 2,
      });
    } else if (phase === 'ferment' || phase === 'fill' || phase === 'done') {
      // 发酵奶液
      roundRect(g, TANK_X + 5, TANK_Y + 16, TANK_W - 10, TANK_H - 21, 20);
      g.fillStyle = '#fbf4e2';
      g.fill();
      // 气泡
      bubbleT += 0.016;
      for (let k = 0; k < 7; k += 1) {
        const bx = TANK_X + 34 + ((k * 47 + Math.sin(t * 0.8 + k) * 8) % (TANK_W - 68));
        const by = TANK_Y + TANK_H - 16 - ((t * 26 + k * 29) % (TANK_H - 50));
        g.strokeStyle = 'rgba(90, 130, 120, 0.45)';
        g.lineWidth = 1.4;
        g.beginPath();
        g.arc(bx, by, 3 + (k % 3), 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = '#1f6b55';
      g.font = '800 13px "Noto Sans SC", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(phase === 'ferment' ? '恒温发酵中' : '灌装出库', TANK_X + TANK_W / 2, TANK_Y + 34);
    }
    g.restore();

    if (phase === 'mix') {
      // 3 个投料槽
      for (let i = 0; i < 3; i += 1) {
        const id = selected[i];
        const item = id ? allItems().find((x) => x.id === id) : null;
        const x = 26 + i * 102;
        panel(g, x, SLOT_Y, 96, 32, {
          fill: item ? '#fff0c8' : 'rgba(20, 40, 36, 0.08)',
          stroke: item ? '#d99a2b' : 'rgba(31, 94, 83, 0.3)',
          lineWidth: item ? 2 : 1.3,
          r: 8,
          dash: item ? null : [4, 3],
          shadow: false,
        });
        g.save();
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '700 10.5px "Noto Sans SC", sans-serif';
        g.fillStyle = item ? '#5b3a16' : 'rgba(31, 94, 83, 0.6)';
        g.fillText(item ? item.label.slice(0, 8) : `槽位 ${i + 1}`, x + 48, SLOT_Y + 16.5);
        g.restore();
      }
    } else {
      // 温度与进度
      const inBand = temp >= fermentCfg.targetMin && temp <= fermentCfg.targetMax;
      g.save();
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '700 12px "Noto Sans SC", sans-serif';
      g.fillStyle = '#5b3a16';
      g.fillText(phase === 'ferment' ? '温度计' : '发酵已完成', 28, 274);
      g.font = '800 24px "Noto Sans SC", sans-serif';
      g.fillStyle = temp > 50 ? '#c4573f' : inBand ? '#1f6b55' : '#8a5a2a';
      g.fillText(`${Math.round(temp)}°C`, 28, 302);
      g.restore();
      // 温度条
      const barX = 150;
      const barY = 268;
      const barW = 160;
      const barH = 14;
      const lo = (fermentCfg.targetMin / 60) * barW;
      const hi = (fermentCfg.targetMax / 60) * barW;
      panel(g, barX, barY, barW, barH, { fill: 'rgba(31, 94, 83, 0.14)', stroke: 'rgba(31, 94, 83, 0.3)', lineWidth: 1, r: 7, shadow: false });
      g.save();
      g.fillStyle = 'rgba(94, 180, 150, 0.55)';
      g.fillRect(barX + lo, barY + 1, hi - lo, barH - 2);
      const mx = barX + clamp(temp / 60, 0, 1) * barW;
      g.fillStyle = temp > 50 ? '#ef6b5a' : inBand ? '#1f6b55' : '#d99a2b';
      g.beginPath();
      g.arc(mx, barY + barH / 2, 7, 0, Math.PI * 2);
      g.fill();
      g.restore();
      g.save();
      g.font = '600 10px "Noto Sans SC", sans-serif';
      g.fillStyle = '#6b5a44';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(`目标 ${fermentCfg.targetMin}–${fermentCfg.targetMax}°C`, barX, barY + 28);
      g.fillText(`发酵进度 ${Math.round(progress * 100)}%`, barX, barY - 12);
      g.restore();
      drawBar(g, barX, barY - 5, barW, 5, progress, { fill: '#d99a2b', bg: 'rgba(31,94,83,0.14)' });
    }
  }

  function drawShelf(g, t) {
    g.save();
    g.font = '700 12px "Noto Sans SC", sans-serif';
    g.fillStyle = '#f3dfae';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText('原料架 · 点击投料 / 取回', SHELF_X, 12);
    g.restore();
    allItems().forEach((item, i) => {
      const y = SHELF_Y0 + i * (SHELF_H + SHELF_GAP);
      const flash = (cardFlash[item.id] || 0) > 0;
      const sel = selected.includes(item.id);
      const isDecoy = decoys.some((d) => d.id === item.id);
      panel(g, SHELF_X, y, SHELF_W, SHELF_H, {
        fill: flash ? '#f6c6bd' : sel ? '#fff0c8' : '#fbf5e6',
        stroke: flash ? '#c4573f' : sel ? '#d99a2b' : 'rgba(246, 213, 122, 0.55)',
        lineWidth: sel || flash ? 2 : 1.3,
        r: 9,
        shadow: true,
      });
      g.save();
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '700 11px "Noto Sans SC", sans-serif';
      g.fillStyle = isDecoy ? '#a84232' : '#26332e';
      g.fillText(`${sel ? '✓ ' : ''}${item.label}`, SHELF_X + 10, y + SHELF_H / 2 + 0.5);
      g.restore();
    });
  }

  function drawFill(g, t) {
    panel(g, 16, 14, 528, 312, { fill: 'rgba(251, 245, 230, 0.95)', stroke: 'rgba(31, 94, 83, 0.3)', r: 12, shadow: true });
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '800 13px "Noto Serif SC", "Noto Sans SC", serif';
    g.fillStyle = '#5b3a16';
    g.fillText(`冷链灌装 · 第 ${Math.min(fillCfg.bottles, bottleIdx + 1)}/${fillCfg.bottles} 瓶（液位到刻度线 ${fillCfg.targetMin}%–${fillCfg.targetMax}% 时停止）`, 30, 36);
    g.restore();
    for (let i = 0; i < fillCfg.bottles; i += 1) {
      const cx = 104 + i * 176;
      const bx = cx - 46;
      const by = 70;
      const bw = 92;
      const bh = 196;
      const done = i < bottleIdx;
      const cur = i === bottleIdx;
      const lvl = done ? (bottleScores[i] || 90) / 100 : cur ? Math.min(1.1, fillLevel) : 0;
      // 瓶身
      panel(g, bx, by, bw, bh, { fill: 'rgba(214, 236, 230, 0.5)', stroke: '#5c8a80', lineWidth: 2.2, r: 16, shadow: false });
      // 液面
      g.save();
      roundRect(g, bx + 4, by + 4, bw - 8, bh - 8, 12);
      g.clip();
      const lh = Math.min(1.12, lvl) * (bh - 8);
      g.fillStyle = chosenFlavor?.id === 'peach' ? '#f7d79a' : chosenFlavor?.id === 'boba' ? '#f3e3c8' : '#fdf8ec';
      g.fillRect(bx + 4, by + bh - 4 - lh, bw - 8, lh);
      g.restore();
      // 目标刻度带
      const yHi = by + bh - 4 - (fillCfg.targetMax / 100) * (bh - 8);
      const yLo = by + bh - 4 - (fillCfg.targetMin / 100) * (bh - 8);
      g.save();
      g.fillStyle = 'rgba(94, 180, 150, 0.22)';
      g.fillRect(bx + 2, yHi, bw - 4, yLo - yHi);
      g.strokeStyle = '#1f6b55';
      g.setLineDash([5, 3]);
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(bx - 6, yHi); g.lineTo(bx + bw + 6, yHi);
      g.moveTo(bx - 6, yLo); g.lineTo(bx + bw + 6, yLo);
      g.stroke();
      g.restore();
      // 当前液位指示
      if (cur) {
        const yL = by + bh - 4 - Math.min(1.1, fillLevel) * (bh - 8);
        g.save();
        g.fillStyle = '#a84232';
        g.beginPath();
        g.moveTo(bx - 8, yL);
        g.lineTo(bx - 18, yL - 6);
        g.lineTo(bx - 18, yL + 6);
        g.closePath();
        g.fill();
        g.restore();
      }
      // 标签
      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 11px "Noto Sans SC", sans-serif';
      g.fillStyle = '#5b3a16';
      g.fillText(done ? `第 ${i + 1} 瓶 ${bottleScores[i]}%` : cur ? `第 ${i + 1} 瓶 ${Math.round(Math.min(1.1, fillLevel) * 100)}%` : `第 ${i + 1} 瓶待灌装`, cx, 286);
      g.restore();
    }
    // 提示
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '600 11px "Noto Sans SC", sans-serif';
    g.fillStyle = '#6b5a44';
    g.fillText('液位上升中——到青绿刻度带时点击画布或按 Enter / 空格 停止灌装', W / 2, 312);
    g.restore();
  }

  function render() {
    const g = view.ctx;
    g.clearRect(0, 0, W, H);
    drawBackground(g);
    if (phase === 'fill') {
      drawFill(g, tAcc);
    } else {
      drawTank(g, tAcc);
      if (phase === 'mix') drawShelf(g, tAcc);
      else {
        // 发酵阶段右侧配方回显
        panel(g, 356, 22, 188, 150, { fill: 'rgba(251, 245, 230, 0.9)', stroke: 'rgba(31, 94, 83, 0.25)', r: 10, shadow: false });
        g.save();
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.font = '800 12px "Noto Sans SC", sans-serif';
        g.fillStyle = '#5b3a16';
        g.fillText('本批配方', 370, 42);
        g.font = '600 11px "Noto Sans SC", sans-serif';
        g.fillStyle = '#3a4a44';
        const lines = [
          ...bases.map((b) => `✓ ${b.label}`),
          `✓ ${chosenFlavor?.label || '风味'}`,
          `→ ${chosenFlavor?.flavorName || '扬大酸奶'}`,
        ];
        lines.forEach((ln, i) => g.fillText(ln, 370, 66 + i * 22));
        g.restore();
      }
    }
    particles.draw(g);
    if (lastRating) {
      drawResultOverlay(g, W, H, lastRating, [
        `酸奶研发 ${lastRating.label} · ${chosenFlavor?.flavorName || '扬大酸奶'} · 灌装 ${bottleScores.join('% / ')}%`,
        `失误 ${mistakes} 次 · 用时 ${elapsedSec}s`,
      ], '#f4b942');
    }
  }

  // ---------- 交互 ----------
  view.canvas.addEventListener('pointerdown', (e) => {
    if (allDone) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    if (phase === 'mix') {
      allItems().forEach((item, i) => {
        const y = SHELF_Y0 + i * (SHELF_H + SHELF_GAP);
        if (inRect(lx, ly, SHELF_X, y, SHELF_W, SHELF_H)) pickIngredient(item);
      });
      // 点击槽位取回
      for (let i = 0; i < selected.length; i += 1) {
        if (inRect(lx, ly, 26 + i * 102, SLOT_Y, 96, 32)) {
          const id = selected[i];
          const item = allItems().find((x) => x.id === id);
          if (item) pickIngredient(item);
          return;
        }
      }
    } else if (phase === 'fill') {
      stopFill();
    }
  }, { signal });

  mainBtn.addEventListener('click', () => {
    if (allDone) return;
    if (phase === 'mix') startFerment();
    else if (phase === 'fill') stopFill();
  }, { signal });
  upBtn.addEventListener('click', () => adjustTemp(2), { signal });
  downBtn.addEventListener('click', () => adjustTemp(-2), { signal });
  hintBtn.addEventListener('click', () => {
    if (allDone) return;
    hintsUsed += 1;
    if (phase === 'mix') hintEl.textContent = '💡 配方 = 鲜牛乳 + 发酵菌种 + 1 款风味（茉莉花露/黄桃果粒/脆啵啵任选其一），共 3 项。';
    else if (phase === 'ferment') hintEl.textContent = `💡 温度高于 ${fermentCfg.targetMax}°C 就降温，低于 ${fermentCfg.targetMin}°C 就升温；超过 50°C 会过热扣分。`;
    else hintEl.textContent = `💡 液位进入青绿刻度带（${fillCfg.targetMin}%–${fillCfg.targetMax}%）时立刻停止灌装。`;
    syncHud();
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (allDone) return;
    if (e.key === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      if (phase === 'mix') startFerment();
      else if (phase === 'fill') stopFill();
    } else if (phase === 'ferment' && (e.key === 'ArrowUp' || e.key === 'w')) {
      e.preventDefault();
      adjustTemp(2);
    } else if (phase === 'ferment' && (e.key === 'ArrowDown' || e.key === 's')) {
      e.preventDefault();
      adjustTemp(-2);
    }
  }, { signal });

  // ---------- 主循环 ----------
  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    tAcc += dt;
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    if (overheatCooldown > 0) overheatCooldown = Math.max(0, overheatCooldown - dt);
    for (const k of Object.keys(cardFlash)) {
      cardFlash[k] = Math.max(0, cardFlash[k] - dt);
      if (cardFlash[k] <= 0) delete cardFlash[k];
    }
    if (phase === 'ferment' && !allDone) {
      const inBand = temp >= fermentCfg.targetMin && temp <= fermentCfg.targetMax;
      if (inBand) progress = Math.min(1, progress + dt / fermentCfg.duration);
      if (temp > 50) {
        fermentPenalty = Math.min(22, fermentPenalty + dt * 9);
        if (overheatCooldown <= 0) {
          overheatCooldown = 1.3;
          temp = Math.max(0, temp - 10);
          hintEl.textContent = '⚠ 温度过高，乳酸菌要失活啦！已自动降温，快稳住 40–44°C。';
          playFailTone();
          syncHud();
        }
      }
      driftTimer -= dt;
      if (driftTimer <= 0) {
        driftTimer = 1.0 + Math.random() * 0.8;
        const drift = (Math.random() > 0.5 ? 1 : -1) * (2 + Math.random() * 3);
        temp = clamp(temp + drift, 0, 60);
        hintEl.textContent = drift > 0 ? `发酵罐微微升温 +${Math.round(drift)}°C，注意降温！` : `发酵罐微微降温 ${Math.round(drift)}°C，记得补温！`;
        playTone(drift > 0 ? 430 : 340, 0.05, 'sine', 0.035);
        syncHud();
      }
      if (progress >= 1) {
        progress = 1;
        playSnapSfx(true);
        startFill();
      }
    } else if (phase === 'fill' && !allDone) {
      fillLevel = Math.min(1.12, fillLevel + dt * 0.34);
      if (fillLevel >= 1.1) {
        // 自动判定溢出并停灌
        stopFill();
      }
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
