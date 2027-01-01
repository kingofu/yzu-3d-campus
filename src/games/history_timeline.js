// 瘦西湖 · 社会发展学院旗舰玩法：《百年校史时间线 · 校史长卷拼合》
// 把 4 张校史卡拖到时间轴对应阶段的画框里：1902 通州兴学 → 1952 分科奠基 → 1992 六校合并 → 新时代多校联动。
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
const SLOT_W = 116;
const SLOT_H = 100;
const SLOT_Y = 40;
const SLOT_X0 = 36;
const SLOT_GAP = 8;
const AXIS_Y = 160;
const CARD_W = 250;
const CARD_H = 64;
const CARD_X = [24, 286];
const CARD_Y = [186, 258];

export function renderHistoryTimeline(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const nodes = (game.config?.nodes || []).filter((n) => n && n.id);
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'node', label: '节点', value: `0/${nodes.length}` },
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
  let cards = []; // { id, year, title, desc, color, x, y, w, h, placed, flash }
  let slots = []; // per node { id, filled, pulse }
  let placedCount = 0;
  let selectedId = null;
  let drag = null; // { id, x, y, offX, offY, startX, startY }
  let mistakes = 0;
  let hintsUsed = 0;
  let elapsedSec = 0;
  let startedAt = Date.now();
  let allDone = false;
  let lastRating = null;
  let hintFlash = null; // { id, until }
  let shakeT = 0;
  let finishTimer = 0;
  let rafId = 0;
  let lastTs = performance.now();
  let tAcc = 0;
  let glowT = 0;

  function calcScore() {
    const timePenalty = elapsedSec > 80 ? Math.min(15, Math.floor((elapsedSec - 80) / 5)) : 0;
    return Math.max(60, Math.min(100, 100 - mistakes * 8 - hintsUsed * 5 - timePenalty));
  }

  function syncHud() {
    const sc = calcScore();
    hud.setStat('node', `${placedCount}/${nodes.length}`, placedCount === nodes.length ? 'good' : '');
    hud.setStat('miss', String(mistakes), mistakes > 0 ? 'warn' : '');
    hud.setStat('time', `${elapsedSec}s`, elapsedSec > 100 ? 'warn' : '');
    hud.setStat('score', String(sc), sc >= 92 ? 'good' : sc >= 78 ? '' : 'warn');
  }

  function setup() {
    slots = nodes.map((n) => ({ id: n.id, filled: false, pulse: 0 }));
    const order = shuffle(nodes.map((_, i) => i));
    cards = nodes.map((n, i) => {
      const slot = order.indexOf(i);
      return {
        id: n.id,
        year: n.year,
        title: n.title,
        desc: n.desc,
        color: n.color || '#b07a2a',
        x: CARD_X[slot % 2],
        y: CARD_Y[Math.floor(slot / 2)],
        w: CARD_W,
        h: CARD_H,
        placed: false,
        flash: 0,
      };
    });
    placedCount = 0;
    selectedId = null;
    drag = null;
    hintFlash = null;
    glowT = 0;
    hintEl.textContent = '拖动下方校史卡到时间轴对应阶段的画框中（也可先点卡片再点画框）；放对即显影并点亮时间轴。';
    syncHud();
  }

  function tryPlace(cardId, slotIdx) {
    if (allDone) return;
    const card = cards.find((c) => c.id === cardId);
    const slot = slots[slotIdx];
    if (!card || !slot || card.placed || slot.filled) return;
    if (slot.id === cardId) {
      card.placed = true;
      slot.filled = true;
      slot.pulse = 0.8;
      placedCount += 1;
      selectedId = null;
      playSnapSfx(true);
      const sx = SLOT_X0 + slotIdx * (SLOT_W + SLOT_GAP);
      particles.emit(sx + SLOT_W / 2, SLOT_Y + SLOT_H / 2, { count: 18, color: '#f4b942', speed: 110, size: 2.8, life: 0.8, gravity: 40, shape: 'star' });
      const n = nodes[slotIdx];
      hintEl.textContent = `✓ ${n.period}：${n.year} · ${n.desc}`;
      syncHud();
      if (placedCount >= nodes.length) {
        glowT = 1.5;
        hintEl.textContent = game.config?.successNote || '时间线梳理完成！';
        playSuccessChord();
        finishTimer = 0.85;
      }
    } else {
      mistakes += 1;
      card.flash = 0.45;
      shakeT = 0.32;
      playFailTone();
      const targetNode = nodes.find((n) => n.id === slot.id);
      hintEl.textContent = `「${card.year} · ${card.title}」不属于「${targetNode?.period || '该阶段'}」，再对照年代线索看看。`;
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
      note: `校史时间线 ${nodes.length} 个节点全部归位（失误 ${mistakes} 次，提示 ${hintsUsed} 次，用时 ${elapsedSec}s）`,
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
  function render() {
    const g = view.ctx;
    const t = tAcc;
    g.clearRect(0, 0, W, H);
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#173a38');
    grad.addColorStop(0.55, '#235248');
    grad.addColorStop(1, '#1a3d35');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    // 底纹卷轴
    g.save();
    g.globalAlpha = 0.08;
    g.strokeStyle = '#f6e7b8';
    g.lineWidth = 1;
    for (let x = 0; x < W; x += 28) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 24, H);
      g.stroke();
    }
    g.restore();

    // 阶段标签与画框
    slots.forEach((slot, i) => {
      const n = nodes[i];
      const x = SLOT_X0 + i * (SLOT_W + SLOT_GAP);
      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 10.5px "Noto Sans SC", sans-serif';
      g.fillStyle = '#f3dfae';
      g.fillText(n.period || '', x + SLOT_W / 2, 24);
      g.restore();
      const isHint = hintFlash && hintFlash.until > t && hintFlash.slotIdx === i;
      panel(g, x, SLOT_Y, SLOT_W, SLOT_H, {
        fill: slot.filled ? '#fbf1d6' : isHint ? 'rgba(125, 255, 216, 0.16)' : 'rgba(12, 30, 28, 0.45)',
        stroke: slot.filled ? '#d99a2b' : isHint ? '#5eead4' : 'rgba(246, 213, 122, 0.55)',
        lineWidth: slot.filled || isHint ? 2.2 : 1.4,
        r: 10,
        dash: slot.filled ? null : [5, 4],
        shadow: slot.filled,
      });
      if (slot.filled) {
        const card = cards.find((c) => c.id === slot.id);
        if (card) {
          g.save();
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.font = '800 21px "Noto Serif SC", "Noto Sans SC", serif';
          g.fillStyle = card.color;
          g.fillText(card.year, x + SLOT_W / 2, SLOT_Y + 30);
          g.font = '800 12px "Noto Sans SC", sans-serif';
          g.fillStyle = '#2a241e';
          g.fillText(card.title, x + SLOT_W / 2, SLOT_Y + 54);
          drawWrapped(g, card.desc, x + SLOT_W / 2, SLOT_Y + 66, SLOT_W - 14, 13, {
            align: 'center', font: '600 9.5px "Noto Sans SC", sans-serif', color: '#5a4a38', maxLines: 2,
          });
          g.restore();
        }
      } else {
        g.save();
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '600 10.5px "Noto Sans SC", sans-serif';
        g.fillStyle = 'rgba(246, 230, 190, 0.7)';
        g.fillText('拖入对应校史卡', x + SLOT_W / 2, SLOT_Y + SLOT_H / 2);
        g.restore();
      }
    });

    // 时间轴
    const axisX0 = SLOT_X0 + 10;
    const axisX1 = SLOT_X0 + (nodes.length - 1) * (SLOT_W + SLOT_GAP) + SLOT_W - 10;
    g.save();
    g.strokeStyle = 'rgba(246, 213, 122, 0.35)';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(axisX0, AXIS_Y);
    g.lineTo(axisX1, AXIS_Y);
    g.stroke();
    // 已完成段高亮
    const filledSlots = slots.map((s) => s.filled);
    const filledTotal = filledSlots.filter(Boolean).length;
    if (filledTotal > 0) {
      g.strokeStyle = `rgba(246, 213, 122, ${0.85 + 0.15 * Math.sin(t * 3)})`;
      g.lineWidth = 4.5;
      g.shadowColor = 'rgba(244, 185, 66, 0.7)';
      g.shadowBlur = 10;
      g.beginPath();
      g.moveTo(axisX0, AXIS_Y);
      g.lineTo(axisX0 + (axisX1 - axisX0) * clamp(filledTotal / Math.max(1, nodes.length), 0, 1), AXIS_Y);
      g.stroke();
    }
    g.restore();
    slots.forEach((slot, i) => {
      const cx = SLOT_X0 + i * (SLOT_W + SLOT_GAP) + SLOT_W / 2;
      g.save();
      g.fillStyle = slot.filled ? '#f4b942' : '#1c3b36';
      g.strokeStyle = '#f4b942';
      g.lineWidth = 2.4;
      g.beginPath();
      g.arc(cx, AXIS_Y, slot.filled ? 7 : 5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    });

    // 校史卡
    for (const card of cards) {
      if (card.placed) continue;
      const isDrag = drag && drag.id === card.id;
      const isSel = selectedId === card.id;
      const isHint = hintFlash && hintFlash.until > t && hintFlash.id === card.id;
      const x = isDrag ? drag.x - drag.offX : card.x;
      const y = isDrag ? drag.y - drag.offY : card.y;
      const shake = card.flash > 0 ? Math.sin(t * 70) * 3 : 0;
      panel(g, x + shake, y, card.w, card.h, {
        fill: card.flash > 0 ? '#f6c6bd' : isDrag ? '#fff0c8' : isHint ? '#e6fff4' : '#fbf5e6',
        stroke: card.flash > 0 ? '#c4573f' : isDrag || isSel ? '#d99a2b' : isHint ? '#5eead4' : 'rgba(246, 213, 122, 0.6)',
        lineWidth: isDrag || isSel || isHint ? 2.4 : 1.4,
        r: 10,
        shadow: true,
      });
      g.save();
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '800 15px "Noto Serif SC", "Noto Sans SC", serif';
      g.fillStyle = card.color;
      g.fillText(card.year, x + shake + 12, y + 20);
      g.font = '800 12px "Noto Sans SC", sans-serif';
      g.fillStyle = '#2a241e';
      g.fillText(card.title, x + shake + 68, y + 20);
      drawWrapped(g, card.desc, x + shake + 12, y + 36, card.w - 24, 14, {
        font: '600 10.5px "Noto Sans SC", sans-serif', color: '#5a4a38', maxLines: 2,
      });
      g.restore();
    }

    particles.draw(g);
    if (lastRating) {
      drawResultOverlay(g, W, H, lastRating, [
        `校史时间线 ${nodes.length} 个节点全部归位 · 失误 ${mistakes} 次 · 提示 ${hintsUsed} 次`,
        `用时 ${elapsedSec}s`,
      ], '#f4b942');
    }
  }

  // ---------- 交互 ----------
  function slotAt(lx, ly) {
    for (let i = 0; i < slots.length; i += 1) {
      const x = SLOT_X0 + i * (SLOT_W + SLOT_GAP);
      if (inRect(lx, ly, x, SLOT_Y, SLOT_W, SLOT_H)) return i;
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
    for (const card of cards) {
      if (card.placed) continue;
      if (inRect(lx, ly, card.x, card.y, card.w, card.h)) {
        selectedId = card.id;
        drag = { id: card.id, x: lx, y: ly, offX: lx - card.x, offY: ly - card.y, startX: lx, startY: ly };
        capturePointer(view.canvas, e);
        playTone(450 + (card.year.length * 20), 0.05, 'sine', 0.04);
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
    const card = cards.find((c) => !c.placed);
    if (!card) return;
    const slotIdx = slots.findIndex((s) => s.id === card.id);
    hintsUsed += 1;
    hintFlash = { id: card.id, slotIdx, until: tAcc + 2.8 };
    playTone(620, 0.08, 'triangle', 0.05);
    hintEl.textContent = '💡 已用青绿高亮标出一组正确对应，把高亮卡片拖到同色高亮的画框即可。';
    syncHud();
  }, { signal });

  // ---------- 主循环 ----------
  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    tAcc += dt;
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    if (glowT > 0) glowT = Math.max(0, glowT - dt);
    for (const c of cards) if (c.flash > 0) c.flash = Math.max(0, c.flash - dt);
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
