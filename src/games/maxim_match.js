// 江阳路南 · 马克思主义学院旗舰玩法：《校训与时代金句对韵 · 金句连线》
// 左栏上阕/关键词，右栏下阕/释义：拖线配对 5 组金句，连对即落印生辉。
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
const H = 320;
const COL_W = 176;
const CARD_H = 44;
const GAP = 8;
const START_Y = 18;
const LEFT_X = 14;
const RIGHT_X = 370;

export function renderMaximMatch(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const pairs = (game.config?.pairs || []).filter((p) => p && p.left && p.right);
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'match', label: '对韵', value: `0/${pairs.length}` },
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
  hintBtn.textContent = '提示一对 (-5分)';
  ctrlBar.appendChild(hintBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  stageEl.appendChild(hintEl);

  // ---------- 状态 ----------
  let leftCards = [];
  let rightCards = [];
  let matchedCount = 0;
  let mistakes = 0;
  let hintsUsed = 0;
  let elapsedSec = 0;
  let startedAt = Date.now();
  let allDone = false;
  let selectedLeft = null;
  let drag = null; // { leftId, x, y }
  let hoverRight = null;
  let shakeId = -1;
  let shakeT = 0;
  let hintPair = null; // { leftId, until }
  let wrongFlash = null; // { leftId, rightId, until }
  let lastRating = null;
  let rafId = 0;
  let lastTs = performance.now();
  let tAcc = 0;

  function calcScore() {
    const timePenalty = elapsedSec > 80 ? Math.min(15, Math.floor((elapsedSec - 80) / 5)) : 0;
    return Math.max(60, Math.min(100, 100 - mistakes * 8 - hintsUsed * 5 - timePenalty));
  }

  function syncHud() {
    const sc = calcScore();
    hud.setStat('match', `${matchedCount}/${pairs.length}`, matchedCount === pairs.length ? 'good' : '');
    hud.setStat('miss', String(mistakes), mistakes > 0 ? 'warn' : '');
    hud.setStat('time', `${elapsedSec}s`, elapsedSec > 100 ? 'warn' : '');
    hud.setStat('score', String(sc), sc >= 92 ? 'good' : sc >= 78 ? '' : 'warn');
  }

  function setup() {
    const order = shuffle(pairs.map((_, i) => i));
    leftCards = pairs.map((p, i) => ({
      id: i,
      text: p.left,
      matched: false,
      y: START_Y + order.indexOf(i) * (CARD_H + GAP),
    }));
    const rightOrder = shuffle(pairs.map((_, i) => i));
    rightCards = pairs.map((p, i) => ({
      id: i,
      text: p.right,
      matched: false,
      y: START_Y + rightOrder.indexOf(i) * (CARD_H + GAP),
    }));
    matchedCount = 0;
    selectedLeft = null;
    drag = null;
    hoverRight = null;
    hintPair = null;
    wrongFlash = null;
    hintEl.textContent = '拖动左栏「上阕」到右栏对应的「下阕/释义」连线；也可先点左卡再点右卡。';
    syncHud();
  }

  function tryMatch(leftId, rightId) {
    if (allDone) return;
    const lc = leftCards.find((c) => c.id === leftId);
    const rc = rightCards.find((c) => c.id === rightId);
    if (!lc || !rc || lc.matched || rc.matched) return;
    if (leftId === rightId) {
      lc.matched = true;
      rc.matched = true;
      matchedCount += 1;
      selectedLeft = null;
      playSnapSfx(true);
      const cy = (lc.y + rc.y) / 2 + CARD_H / 2;
      particles.emit(LEFT_X + COL_W, lc.y + CARD_H / 2, { count: 10, color: '#f4b942', speed: 80, size: 2.6, life: 0.6, gravity: 20, shape: 'star' });
      particles.emit(RIGHT_X, rc.y + CARD_H / 2, { count: 10, color: '#f4b942', speed: 80, size: 2.6, life: 0.6, gravity: 20, shape: 'star' });
      particles.emitText(W / 2, cy, '对韵成双！', { color: '#ffe9a6', size: 15, life: 0.8 });
      hintEl.textContent = `✓ ${pairs[leftId].note || '金句配对成功！'}`;
      syncHud();
      if (matchedCount >= pairs.length) {
        finishAll();
      }
    } else {
      mistakes += 1;
      selectedLeft = null;
      shakeId = leftId;
      shakeT = 0.32;
      wrongFlash = { leftId, rightId, until: tAcc + 0.45 };
      playFailTone();
      hintEl.textContent = `「${pairs[leftId].left}」与所选下阕不对应，再读读关键词的意象。`;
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
    hintEl.textContent = '五组金句全部对韵成双！点击右上角「再来一局」继续挑战。';
    playSuccessChord();
    finish({
      score: rating.score,
      grade: rating.grade,
      note: `金句对韵 ${pairs.length} 组全对（失误 ${mistakes} 次，提示 ${hintsUsed} 次，用时 ${elapsedSec}s）`,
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
    particles.clear();
    setup();
    resetRun?.();
  }

  // ---------- 绘制 ----------
  function drawCurve(g, x1, y1, x2, y2, { stroke = '#f4b942', width = 2.2, dash = null, alpha = 1, glow = false } = {}) {
    const cx = (x1 + x2) / 2;
    g.save();
    g.globalAlpha = alpha;
    g.strokeStyle = stroke;
    g.lineWidth = width;
    if (dash) g.setLineDash(dash);
    if (glow) {
      g.shadowColor = 'rgba(244, 185, 66, 0.75)';
      g.shadowBlur = 10;
    }
    g.beginPath();
    g.moveTo(x1, y1);
    g.bezierCurveTo(cx, y1, cx, y2, x2, y2);
    g.stroke();
    g.restore();
  }

  function render() {
    const g = view.ctx;
    const t = tAcc;
    g.clearRect(0, 0, W, H);
    // 背景：深绛红 + 金色纹样
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#3b1d1a');
    grad.addColorStop(0.55, '#5a2620');
    grad.addColorStop(1, '#3c1d18');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    g.save();
    g.globalAlpha = 0.08;
    g.strokeStyle = '#f6d57a';
    g.lineWidth = 1;
    for (let r = 30; r < 320; r += 34) {
      g.beginPath();
      g.arc(W / 2, H + 60, r, Math.PI, Math.PI * 2);
      g.stroke();
    }
    g.restore();
    // 标题
    g.save();
    g.font = '700 13px "Noto Serif SC", "Noto Sans SC", serif';
    g.fillStyle = '#f3dfae';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillText('上阕 · 关键词', LEFT_X, 9);
    g.textAlign = 'right';
    g.fillText('下阕 · 释义/出处', RIGHT_X + COL_W, 9);
    g.restore();
    g.save();
    g.font = '700 11px "Noto Sans SC", sans-serif';
    g.fillStyle = 'rgba(243, 223, 174, 0.55)';
    g.textAlign = 'center';
    g.fillText('拖 线 对 韵', W / 2, 160);
    g.restore();

    // 已连线
    for (const lc of leftCards) {
      if (!lc.matched) continue;
      const rc = rightCards.find((c) => c.id === lc.id);
      if (!rc) continue;
      const pulse = 0.75 + 0.25 * Math.sin(t * 2.4 + lc.id);
      drawCurve(g, LEFT_X + COL_W, lc.y + CARD_H / 2, RIGHT_X, rc.y + CARD_H / 2, {
        stroke: `rgba(244, 185, 66, ${0.75 + pulse * 0.25})`,
        width: 2.6,
        glow: true,
      });
    }
    // 拖拽/选中连线
    const activeLeft = drag ? drag.leftId : selectedLeft;
    if (activeLeft !== null && activeLeft !== undefined) {
      const lc = leftCards.find((c) => c.id === activeLeft);
      if (lc && !lc.matched) {
        const sx = LEFT_X + COL_W;
        const sy = lc.y + CARD_H / 2;
        let ex = W / 2;
        let ey = sy;
        if (drag) { ex = drag.x; ey = drag.y; }
        else if (hoverRight !== null) {
          const rc = rightCards.find((c) => c.id === hoverRight);
          if (rc) { ex = RIGHT_X; ey = rc.y + CARD_H / 2; }
        }
        drawCurve(g, sx, sy, ex, ey, { stroke: 'rgba(246, 213, 122, 0.9)', width: 2, dash: [5, 4] });
        g.save();
        g.fillStyle = '#f6d57a';
        g.beginPath();
        g.arc(ex, ey, 4, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
    // 错误闪红
    if (wrongFlash && wrongFlash.until > t) {
      const lc = leftCards.find((c) => c.id === wrongFlash.leftId);
      const rc = rightCards.find((c) => c.id === wrongFlash.rightId);
      if (lc && rc) drawCurve(g, LEFT_X + COL_W, lc.y + CARD_H / 2, RIGHT_X, rc.y + CARD_H / 2, { stroke: 'rgba(239, 100, 80, 0.85)', width: 2.2, dash: [4, 4] });
    }
    // 提示闪烁
    if (hintPair && hintPair.until > t) {
      const lc = leftCards.find((c) => c.id === hintPair.leftId);
      const rc = rightCards.find((c) => c.id === hintPair.leftId);
      if (lc && rc && !lc.matched) {
        drawCurve(g, LEFT_X + COL_W, lc.y + CARD_H / 2, RIGHT_X, rc.y + CARD_H / 2, { stroke: 'rgba(94, 234, 212, 0.8)', width: 2, dash: [3, 5] });
      }
    }

    // 左卡
    for (const c of leftCards) {
      const shake = shakeId === c.id && shakeT > 0 ? Math.sin(t * 70) * 3 * (shakeT / 0.32) : 0;
      const isActive = selectedLeft === c.id || (drag && drag.leftId === c.id);
      const isHint = hintPair && hintPair.until > t && hintPair.leftId === c.id;
      panel(g, LEFT_X + shake, c.y, COL_W, CARD_H, {
        fill: c.matched ? '#f7e6b8' : isActive ? '#fff0c8' : isHint ? '#e6fff4' : '#fbf5e6',
        stroke: c.matched ? '#d99a2b' : isActive || isHint ? '#5eead4' : 'rgba(246, 213, 122, 0.7)',
        lineWidth: isActive || isHint ? 2.2 : 1.5,
        r: 10,
        shadow: true,
      });
      g.save();
      g.font = '800 14px "Noto Serif SC", "Noto Sans SC", serif';
      g.fillStyle = c.matched ? '#6b4a12' : '#2a1b17';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const shortText = c.text.length > 10 ? c.text.slice(0, 10) : c.text;
      g.fillText(shortText, LEFT_X + shake + COL_W / 2, c.y + CARD_H / 2 + 1);
      if (c.matched) {
        g.fillStyle = '#b07a2a';
        g.font = '700 10px "Noto Sans SC", sans-serif';
        g.textAlign = 'right';
        g.fillText('已对韵', LEFT_X + COL_W - 8, c.y + 9);
      }
      g.restore();
    }
    // 右卡
    for (const c of rightCards) {
      const isHover = hoverRight === c.id && !c.matched;
      panel(g, RIGHT_X, c.y, COL_W, CARD_H, {
        fill: c.matched ? '#f7e6b8' : isHover ? '#fff6dc' : '#fbf5e6',
        stroke: c.matched ? '#d99a2b' : isHover ? '#5eead4' : 'rgba(246, 213, 122, 0.55)',
        lineWidth: isHover ? 2.2 : 1.4,
        r: 10,
        shadow: true,
      });
      drawWrapped(g, c.text, RIGHT_X + 9, c.y + 7, COL_W - 18, 14, {
        font: '600 10.5px "Noto Sans SC", sans-serif',
        color: c.matched ? '#6b4a12' : '#3a2a24',
        maxLines: 2,
      });
    }
    // 拖拽源卡浮起描边
    if (drag) {
      const lc = leftCards.find((c) => c.id === drag.leftId);
      if (lc) {
        g.save();
        g.fillStyle = 'rgba(246, 213, 122, 0.9)';
        g.beginPath();
        g.arc(LEFT_X + COL_W, lc.y + CARD_H / 2, 4.5, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
    particles.draw(g);
    if (lastRating) {
      drawResultOverlay(g, W, H, lastRating, [
        `金句对韵 ${pairs.length} 组全对 · 失误 ${mistakes} 次 · 提示 ${hintsUsed} 次`,
        `用时 ${elapsedSec}s`,
      ], '#f4b942');
    }
  }

  // ---------- 交互 ----------
  function cardAt(lx, ly) {
    for (const c of leftCards) {
      if (!c.matched && inRect(lx, ly, LEFT_X, c.y, COL_W, CARD_H)) return { side: 'left', card: c };
    }
    for (const c of rightCards) {
      if (!c.matched && inRect(lx, ly, RIGHT_X, c.y, COL_W, CARD_H)) return { side: 'right', card: c };
    }
    return null;
  }

  view.canvas.addEventListener('pointerdown', (e) => {
    if (allDone) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    const hit = cardAt(lx, ly);
    if (!hit) {
      selectedLeft = null;
      return;
    }
    if (hit.side === 'left') {
      selectedLeft = hit.card.id;
      drag = { leftId: hit.card.id, x: lx, y: ly, startX: lx, startY: ly };
      capturePointer(view.canvas, e);
      playTone(420 + hit.card.id * 30, 0.05, 'sine', 0.04);
    } else if (hit.side === 'right') {
      if (selectedLeft !== null && selectedLeft !== undefined) {
        tryMatch(selectedLeft, hit.card.id);
      } else {
        hintEl.textContent = '请先选择左栏的上阕/关键词，再连到右栏对应的下阕。';
      }
    }
  }, { signal });

  view.canvas.addEventListener('pointermove', (e) => {
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    if (drag) {
      drag.x = lx;
      drag.y = ly;
    }
    const hit = cardAt(lx, ly);
    hoverRight = hit && hit.side === 'right' ? hit.card.id : null;
  }, { signal });

  view.canvas.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    const d = drag;
    drag = null;
    const hit = cardAt(lx, ly);
    if (hit && hit.side === 'right') {
      tryMatch(d.leftId, hit.card.id);
    } else if (hit && hit.side === 'left' && hit.card.id === d.leftId && Math.hypot(lx - d.startX, ly - d.startY) < 8) {
      // 点击左卡：保持选中，等待点击右卡
      selectedLeft = d.leftId;
    } else if (hit && hit.side === 'left') {
      selectedLeft = hit.card.id;
    }
  }, { signal });

  view.canvas.addEventListener('pointercancel', () => { drag = null; }, { signal });

  hintBtn.addEventListener('click', () => {
    if (allDone) return;
    const lc = leftCards.find((c) => !c.matched);
    if (!lc) return;
    hintsUsed += 1;
    hintPair = { leftId: lc.id, until: tAcc + 2.6 };
    playTone(620, 0.08, 'triangle', 0.05);
    hintEl.textContent = '💡 已用青绿虚线标出一组正确对韵，看清它们的对应关系！';
    syncHud();
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'Escape') selectedLeft = null;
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
