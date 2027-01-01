// 江阳路北 · 医学院旗舰玩法：《临床生理链路配对 · 血液循环链路》
// 沿人体循环简图把 5 个环节节点拖入链路槽位：肺泡摄氧 → 左心泵血 → 组织代谢 → 肾脏滤过 → 脑区记忆，
// 接通后血管亮起、血氧粒子沿链路流动。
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
import { clamp, panel, inRect, drawWrapped, drawResultOverlay, shuffle, capturePointer } from './kit.js';

const W = 560;
const H = 340;
const SLOT_POS = [
  [82, 82],
  [204, 60],
  [330, 80],
  [456, 118],
  [378, 214],
];
const SLOT_R = 28;
const CHIP_Y = 294;
const CHIP_H = 34;
const CHIP_W = 96;

export function renderPhysioChain(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const steps = (game.config?.steps || []).filter((s) => s && s.id);
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'chain', label: '链路', value: `0/${steps.length}` },
      { id: 'miss', label: '失误', value: '0' },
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
  hintBtn.textContent = '提示一组 (-5分)';
  ctrlBar.appendChild(hintBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  stageEl.appendChild(hintEl);

  // ---------- 状态 ----------
  let slots = []; // { id, filled, pulse }
  let chips = []; // { id, short, x, y, w, h, placed, flash }
  let filledCount = 0;
  let selectedId = null;
  let drag = null;
  let mistakes = 0;
  let hintsUsed = 0;
  let elapsedSec = 0;
  let startedAt = Date.now();
  let allDone = false;
  let lastRating = null;
  let hintFlash = null;
  let shakeT = 0;
  let finishTimer = 0;
  let flowT = 0;
  let rafId = 0;
  let lastTs = performance.now();
  let tAcc = 0;

  function calcScore() {
    const timePenalty = elapsedSec > 80 ? Math.min(15, Math.floor((elapsedSec - 80) / 5)) : 0;
    return Math.max(60, Math.min(100, 100 - mistakes * 8 - hintsUsed * 5 - timePenalty));
  }

  function syncHud() {
    const sc = calcScore();
    hud.setStat('chain', `${filledCount}/${steps.length}`, filledCount === steps.length ? 'good' : '');
    hud.setStat('miss', String(mistakes), mistakes > 0 ? 'warn' : '');
    hud.setStat('time', `${elapsedSec}s`, elapsedSec > 100 ? 'warn' : '');
    hud.setStat('score', String(sc), sc >= 92 ? 'good' : sc >= 78 ? '' : 'warn');
  }

  function setup() {
    slots = steps.map((s) => ({ id: s.id, filled: false, pulse: 0 }));
    const order = shuffle(steps.map((_, i) => i));
    const totalW = steps.length * CHIP_W + (steps.length - 1) * 6;
    const startX = (W - totalW) / 2;
    chips = steps.map((s, i) => ({
      id: s.id,
      short: s.short || s.id,
      x: startX + order.indexOf(i) * (CHIP_W + 6),
      y: CHIP_Y,
      w: CHIP_W,
      h: CHIP_H,
      placed: false,
      flash: 0,
    }));
    filledCount = 0;
    selectedId = null;
    drag = null;
    hintFlash = null;
    flowT = 0;
    hintEl.textContent = '把下方环节卡拖到链路对应编号的槽位（也可先点卡片再点槽位）：① 肺泡摄氧 → ② 左心泵血 → ③ 组织代谢 → ④ 肾脏滤过 → ⑤ 脑区记忆。';
    syncHud();
  }

  function tryPlace(chipId, slotIdx) {
    if (allDone) return;
    const chip = chips.find((c) => c.id === chipId);
    const slot = slots[slotIdx];
    if (!chip || !slot || chip.placed || slot.filled) return;
    if (slot.id === chipId) {
      chip.placed = true;
      slot.filled = true;
      slot.pulse = 0.8;
      filledCount += 1;
      selectedId = null;
      playSnapSfx(true);
      const [px, py] = SLOT_POS[slotIdx] || [280, 140];
      particles.emit(px, py, { count: 16, color: '#f4b942', speed: 100, size: 2.6, life: 0.7, gravity: 30, shape: 'star' });
      const step = steps[slotIdx];
      hintEl.textContent = `✓ 环节 ${slotIdx + 1} ${step.short}：${step.label}`;
      syncHud();
      if (filledCount >= steps.length) {
        flowT = 1.6;
        hintEl.textContent = '生命循环链路全部接通！血氧沿血管奔流，点击右上角「再来一局」可重新挑战。';
        playSuccessChord();
        finishTimer = 0.85;
      }
    } else {
      mistakes += 1;
      chip.flash = 0.45;
      shakeT = 0.32;
      triggerShake(shell, 3, 130);
      playFailTone();
      const targetStep = steps[slotIdx];
      hintEl.textContent = `「${chip.short}」不属于「环节 ${slotIdx + 1} · ${targetStep?.short || ''}」，按血液循环先后顺序再想想。`;
      syncHud();
    }
  }

  function finishAll() {
    if (allDone) return;
    allDone = true;
    const score = calcScore();
    const rating = computeRating(score);
    lastRating = rating;
    hintBtn.disabled = true;
    finish({
      score: rating.score,
      grade: rating.grade,
      note: `临床生理链路 ${steps.length} 个环节全部接通（失误 ${mistakes} 次，提示 ${hintsUsed} 次，用时 ${elapsedSec}s）`,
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
    finishTimer = 0;
    particles.clear();
    setup();
    resetRun?.();
  }

  // ---------- 绘制 ----------
  function pathPoint(i, tFrac = 0.5) {
    const a = SLOT_POS[i];
    const b = SLOT_POS[Math.min(SLOT_POS.length - 1, i + 1)];
    if (!a || !b) return [0, 0];
    return [a[0] + (b[0] - a[0]) * tFrac, a[1] + (b[1] - a[1]) * tFrac];
  }

  function render() {
    const g = view.ctx;
    const t = tAcc;
    g.clearRect(0, 0, W, H);
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#132e36');
    grad.addColorStop(0.55, '#1b4447');
    grad.addColorStop(1, '#16333a');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    // 人体轮廓剪影
    g.save();
    g.strokeStyle = 'rgba(160, 210, 200, 0.14)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(150, 122, 34, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(150, 156);
    g.quadraticCurveTo(96, 176, 82, 262);
    g.quadraticCurveTo(150, 280, 222, 258);
    g.quadraticCurveTo(212, 180, 150, 156);
    g.stroke();
    g.restore();

    // 标题
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '800 13px "Noto Serif SC", "Noto Sans SC", serif';
    g.fillStyle = '#f3dfae';
    g.fillText('人体血液循环链路', 20, 22);
    g.font = '600 10.5px "Noto Sans SC", sans-serif';
    g.fillStyle = 'rgba(207, 230, 218, 0.75)';
    g.fillText('拖入环节卡接通血管', 154, 23);
    g.restore();

    // 血管通路
    for (let i = 0; i < steps.length - 1; i += 1) {
      const a = SLOT_POS[i];
      const b = SLOT_POS[i + 1];
      const active = slots[i].filled && slots[i + 1].filled;
      g.save();
      g.strokeStyle = active ? 'rgba(255, 140, 110, 0.85)' : 'rgba(246, 230, 190, 0.28)';
      g.lineWidth = active ? 7 : 4;
      g.lineCap = 'round';
      if (active) {
        g.shadowColor = 'rgba(255, 120, 90, 0.7)';
        g.shadowBlur = 10;
      }
      if (!active) g.setLineDash([8, 7]);
      g.beginPath();
      g.moveTo(a[0], a[1]);
      const mx = (a[0] + b[0]) / 2;
      const my = (a[1] + b[1]) / 2 - 14;
      g.quadraticCurveTo(mx, my, b[0], b[1]);
      g.stroke();
      g.restore();
      if (active) {
        // 血氧粒子流动
        for (let k = 0; k < 3; k += 1) {
          const frac = ((t * 0.45 + k / 3 + i * 0.13) % 1);
          const qx = (1 - frac) * (1 - frac) * a[0] + 2 * (1 - frac) * frac * mx + frac * frac * b[0];
          const qy = (1 - frac) * (1 - frac) * a[1] + 2 * (1 - frac) * frac * my + frac * frac * b[1];
          g.save();
          g.fillStyle = k === 0 ? '#ffd6a6' : '#ff9d7e';
          g.beginPath();
          g.arc(qx, qy, 4.5, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
      }
    }

    // 槽位
    steps.forEach((step, i) => {
      const [px, py] = SLOT_POS[i];
      const slot = slots[i];
      const isHint = hintFlash && hintFlash.until > t && hintFlash.slot === i;
      const pulse = slot.pulse > 0 ? 1 + slot.pulse * 0.12 : 1;
      g.save();
      g.translate(px, py);
      g.scale(pulse, pulse);
      g.beginPath();
      g.arc(0, 0, SLOT_R, 0, Math.PI * 2);
      g.fillStyle = slot.filled ? '#fbf1d6' : isHint ? 'rgba(125, 255, 216, 0.22)' : 'rgba(12, 30, 28, 0.62)';
      g.fill();
      g.strokeStyle = slot.filled ? '#d99a2b' : isHint ? '#5eead4' : 'rgba(246, 213, 122, 0.65)';
      g.lineWidth = slot.filled || isHint ? 2.6 : 1.6;
      if (!slot.filled) g.setLineDash([5, 4]);
      g.stroke();
      g.setLineDash([]);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (slot.filled) {
        g.font = '800 12px "Noto Sans SC", sans-serif';
        g.fillStyle = '#5b3a16';
        g.fillText(step.short || '', 0, 0);
      } else {
        g.font = '800 15px "Noto Sans SC", sans-serif';
        g.fillStyle = '#f3dfae';
        g.fillText(String(i + 1), 0, 0);
      }
      g.restore();
      // 槽位说明
      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 10.5px "Noto Sans SC", sans-serif';
      g.fillStyle = slot.filled ? '#ffe08a' : 'rgba(246, 230, 190, 0.8)';
      g.fillText(`环节 ${i + 1} · ${step.short || ''}`, px, py + SLOT_R + 14);
      g.restore();
    });

    // 底部环节卡
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '700 11px "Noto Sans SC", sans-serif';
    g.fillStyle = 'rgba(243, 223, 174, 0.85)';
    g.fillText('环节卡 · 拖到链路槽位', 20, 278);
    g.restore();
    for (const chip of chips) {
      if (chip.placed) continue;
      const isDrag = drag && drag.id === chip.id;
      const isSel = selectedId === chip.id;
      const isHint = hintFlash && hintFlash.until > t && hintFlash.id === chip.id;
      const x = isDrag ? drag.x - drag.offX : chip.x;
      const y = isDrag ? drag.y - drag.offY : chip.y;
      const shake = chip.flash > 0 ? Math.sin(t * 70) * 3 : 0;
      panel(g, x + shake, y, chip.w, chip.h, {
        fill: chip.flash > 0 ? '#f6c6bd' : isDrag ? '#fff0c8' : isHint ? '#e6fff4' : '#fbf5e6',
        stroke: chip.flash > 0 ? '#c4573f' : isDrag || isSel ? '#d99a2b' : isHint ? '#5eead4' : 'rgba(246, 213, 122, 0.6)',
        lineWidth: isDrag || isSel || isHint ? 2.4 : 1.4,
        r: 9,
        shadow: true,
      });
      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 12px "Noto Sans SC", sans-serif';
      g.fillStyle = '#26332e';
      g.fillText(chip.short, x + shake + chip.w / 2, y + chip.h / 2 + 0.5);
      g.restore();
    }

    particles.draw(g);
    if (lastRating) {
      drawResultOverlay(g, W, H, lastRating, [
        `临床生理链路 ${steps.length} 个环节全部接通 · 失误 ${mistakes} 次 · 提示 ${hintsUsed} 次`,
        `用时 ${elapsedSec}s`,
      ], '#f4b942');
    }
  }

  // ---------- 交互 ----------
  function slotAt(lx, ly) {
    for (let i = 0; i < SLOT_POS.length; i += 1) {
      const [px, py] = SLOT_POS[i];
      if (Math.hypot(lx - px, ly - py) <= SLOT_R + 10) return i;
    }
    return -1;
  }

  view.canvas.addEventListener('pointerdown', (e) => {
    if (allDone) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    const si = slotAt(lx, ly);
    if (si >= 0 && selectedId) {
      tryPlace(selectedId, si);
      return;
    }
    for (const chip of chips) {
      if (chip.placed) continue;
      if (inRect(lx, ly, chip.x, chip.y, chip.w, chip.h)) {
        selectedId = chip.id;
        drag = { id: chip.id, x: lx, y: ly, offX: lx - chip.x, offY: ly - chip.y, startX: lx, startY: ly };
        capturePointer(view.canvas, e);
        playTone(460, 0.05, 'sine', 0.04);
        return;
      }
    }
    selectedId = null;
  }, { signal });

  view.canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    drag.x = lx;
    drag.y = ly;
  }, { signal });

  view.canvas.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    const d = drag;
    drag = null;
    const si = slotAt(lx, ly);
    if (si >= 0) tryPlace(d.id, si);
  }, { signal });

  view.canvas.addEventListener('pointercancel', () => { drag = null; }, { signal });

  hintBtn.addEventListener('click', () => {
    if (allDone) return;
    const chip = chips.find((c) => !c.placed);
    if (!chip) return;
    const slotIdx = slots.findIndex((s) => s.id === chip.id);
    hintsUsed += 1;
    hintFlash = { id: chip.id, slot: slotIdx, until: tAcc + 2.8 };
    playTone(620, 0.08, 'triangle', 0.05);
    hintEl.textContent = '💡 已用青绿高亮标出一组正确对应：把高亮环节卡拖到同色高亮的槽位。';
    syncHud();
  }, { signal });

  // ---------- 主循环 ----------
  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    tAcc += dt;
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    if (flowT > 0) flowT = Math.max(0, flowT - dt);
    for (const c of chips) if (c.flash > 0) c.flash = Math.max(0, c.flash - dt);
    for (const s of slots) if (s.pulse > 0) s.pulse = Math.max(0, s.pulse - dt);
    if (finishTimer > 0 && !allDone) {
      finishTimer -= dt;
      if (finishTimer <= 0) finishAll();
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
