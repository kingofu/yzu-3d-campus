// 瘦西湖 · 文学院旗舰玩法：《四望亭飞花令 · 撷字拼诗》
// 花瓣字笺飘落于四望亭夜色，按顺序点选汉字补全扬州名篇佳句。
import {
  computeRating,
  createArcadeHud,
  createHiDpiCanvas,
  createParticleSystem,
  playFailTone,
  playPianoNote,
  playSnapSfx,
  playSuccessChord,
  triggerShake,
} from './core.js';
import { clamp, panel, roundRect, inRect, drawWrapped, drawResultOverlay, shuffle } from './kit.js';

const W = 560;
const H = 316;
const TILE_W = 40;
const TILE_H = 36;
const TILE_GAP_X = 10;
const TILE_GAP_Y = 8;
const TILE_ROWS_Y = [224, 268];
const SCALE_NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];

export function renderFeihualing(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const rounds = (game.config?.rounds || []).filter((r) => r && r.answer);
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'round', label: '联句', value: `1/${rounds.length}` },
      { id: 'time', label: '用时', value: '0s' },
      { id: 'miss', label: '错字', value: '0' },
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
  const undoBtn = document.createElement('button');
  undoBtn.type = 'button';
  undoBtn.className = '小游戏次钮';
  undoBtn.textContent = '退格 [Backspace]';
  const hintBtn = document.createElement('button');
  hintBtn.type = 'button';
  hintBtn.className = '小游戏次钮';
  hintBtn.textContent = '提示 (-5分)';
  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = '互动主钮';
  nextBtn.textContent = '下一联 [Enter]';
  nextBtn.hidden = true;
  ctrlBar.append(undoBtn, hintBtn, nextBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  stageEl.appendChild(hintEl);

  // ---------- 状态 ----------
  let roundIdx = 0;
  let tiles = [];
  let placed = [];
  let solved = false;
  let allDone = false;
  let mistakes = 0;
  let hintsUsed = 0;
  let hintUsedThisRound = false;
  let elapsedSec = 0;
  let startedAt = Date.now();
  let rafId = 0;
  let lastTs = performance.now();
  let tAcc = 0;
  let hintTimer = 0;
  let petals = [];
  let slotFlash = 0;
  let lastRating = null;

  function currentRound() {
    return rounds[roundIdx] || { source: '', before: '', answer: '', explain: '', hint: '' };
  }

  function calcScore() {
    const timePenalty = elapsedSec > 90 ? Math.min(15, Math.floor((elapsedSec - 90) / 5)) : 0;
    return Math.max(60, Math.min(100, 100 - mistakes * 5 - hintsUsed * 5 - timePenalty));
  }

  function syncHud() {
    const sc = calcScore();
    hud.setStat('round', `${Math.min(rounds.length, roundIdx + 1)}/${rounds.length}`, solved ? 'good' : '');
    hud.setStat('time', `${elapsedSec}s`, elapsedSec > 110 ? 'warn' : '');
    hud.setStat('miss', String(mistakes), mistakes > 0 ? 'warn' : '');
    hud.setStat('score', String(sc), sc >= 92 ? 'good' : sc >= 78 ? '' : 'warn');
  }

  function layoutSlots() {
    const r = currentRound();
    const n = [...r.answer].length;
    const slotW = 34;
    const gap = 6;
    const total = n * slotW + (n - 1) * gap;
    const beforeW = Math.min(210, Math.max(120, [...r.before].length * 19));
    const startX = Math.max(14, (W - (beforeW + 14 + total)) / 2 + beforeW + 14);
    return { slotW, gap, startX, n, beforeW, total };
  }

  function setupRound() {
    const r = currentRound();
    const chars = [...r.answer];
    const decoys = (r.decoys || []).filter((c) => !chars.includes(c));
    const pool = shuffle([...chars.map((ch) => ({ ch, real: true })), ...decoys.map((ch) => ({ ch, real: false }))]);
    const perRow = 5;
    const totalW = perRow * TILE_W + (perRow - 1) * TILE_GAP_X;
    const startX = (W - totalW) / 2;
    tiles = pool.map((t, i) => ({
      id: i,
      ch: t.ch,
      used: false,
      flash: 0,
      x: startX + (i % perRow) * (TILE_W + TILE_GAP_X),
      y: TILE_ROWS_Y[Math.floor(i / perRow)],
      phase: Math.random() * Math.PI * 2,
    }));
    placed = [];
    solved = false;
    hintUsedThisRound = false;
    slotFlash = 0;
    hintTimer = 0;
    nextBtn.hidden = true;
    nextBtn.textContent = roundIdx + 1 >= rounds.length ? '完成打卡 [Enter]' : '下一联 [Enter]';
    hintEl.textContent = `第 ${roundIdx + 1}/${rounds.length} 联 · 点击下方字笺，按顺序补全「${r.source}」名句`;
    syncHud();
  }

  function popPlaced() {
    if (solved || allDone || placed.length === 0) return;
    const t = tiles[placed.pop()];
    if (t) t.used = false;
    hintEl.textContent = '已撤回一字，继续按顺序点选字笺。';
    syncHud();
  }

  function placeTile(tile) {
    if (solved || allDone || tile.used) return;
    const chars = [...currentRound().answer];
    const nextIdx = placed.length;
    if (tile.ch === chars[nextIdx]) {
      placed.push(tile.id);
      tile.used = true;
      playPianoNote(SCALE_NOTES[Math.min(SCALE_NOTES.length - 1, nextIdx)], 0.32, 0.11);
      const lay = layoutSlots();
      const sx = lay.startX + nextIdx * (lay.slotW + lay.gap) + lay.slotW / 2;
      particles.emit(sx, 148, { count: 8, color: '#f6d57a', speed: 70, size: 2.6, life: 0.5, gravity: 40, shape: 'star' });
      slotFlash = 0.25;
      if (placed.length === chars.length) {
        solved = true;
        playSnapSfx(true);
        nextBtn.hidden = false;
        const r = currentRound();
        hintEl.textContent = `✓ ${r.explain || '回答准确！'}`;
        particles.emit(W / 2, 130, { count: 26, color: '#f4b942', speed: 150, size: 3.2, life: 0.9, gravity: 60, shape: 'star' });
        particles.emitText(W / 2, 96, '名句拼合！', { color: '#ffe9a6', size: 17, life: 0.9 });
      }
      syncHud();
    } else {
      mistakes += 1;
      tile.flash = 0.4;
      triggerShake(shell, 3, 130);
      playFailTone();
      hintEl.textContent = `「${tile.ch}」不是这一位置的字，再想想这句诗的意象～`;
      syncHud();
    }
  }

  function advance() {
    if (allDone) return;
    if (!solved) {
      hintEl.textContent = '先把整句按顺序点齐，系统会自动校验哦。';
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
    const score = calcScore();
    const rating = computeRating(score);
    lastRating = rating;
    nextBtn.hidden = true;
    undoBtn.disabled = true;
    hintBtn.disabled = true;
    hintEl.textContent = '五联飞花令全部拼合！点击右上角「再来一局」可挑战新顺序。';
    playSuccessChord();
    finish({
      score: rating.score,
      grade: rating.grade,
      note: `飞花令 ${rounds.length} 联全对（错字 ${mistakes} 次，提示 ${hintsUsed} 次，用时 ${elapsedSec}s）`,
    });
  }

  function restart() {
    roundIdx = 0;
    allDone = false;
    mistakes = 0;
    hintsUsed = 0;
    elapsedSec = 0;
    startedAt = Date.now();
    lastRating = null;
    undoBtn.disabled = false;
    hintBtn.disabled = false;
    particles.clear();
    initPetals();
    setupRound();
    resetRun?.();
  }

  function initPetals() {
    petals = Array.from({ length: 16 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vx: -12 - Math.random() * 14,
      vy: 10 + Math.random() * 14,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 1.4,
      s: 3 + Math.random() * 3,
      a: 0.25 + Math.random() * 0.35,
      hue: Math.random() > 0.5 ? '#f7c8d4' : '#f3dfae',
    }));
  }

  // ---------- 绘制 ----------
  function drawBackground(g, t) {
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#102f36');
    grad.addColorStop(0.55, '#1c4c47');
    grad.addColorStop(1, '#2a5c4d');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    // 明月
    g.save();
    g.globalAlpha = 0.9;
    g.fillStyle = '#f6e7b8';
    g.beginPath();
    g.arc(486, 52, 26, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 0.16;
    g.beginPath();
    g.arc(486, 52, 44, 0, Math.PI * 2);
    g.fill();
    g.restore();
    // 四望亭剪影
    g.save();
    g.fillStyle = 'rgba(10, 26, 28, 0.42)';
    g.beginPath();
    g.moveTo(36, 236);
    g.lineTo(92, 196);
    g.lineTo(148, 236);
    g.closePath();
    g.fill();
    g.fillRect(62, 236, 60, 44);
    g.fillStyle = 'rgba(10, 26, 28, 0.34)';
    g.beginPath();
    g.moveTo(48, 200);
    g.lineTo(92, 166);
    g.lineTo(136, 200);
    g.closePath();
    g.fill();
    g.fillRect(72, 200, 40, 20);
    g.fillStyle = 'rgba(246, 213, 122, 0.28)';
    g.beginPath();
    g.arc(92, 250, 6, 0, Math.PI * 2);
    g.fill();
    g.restore();
    // 飘落花瓣
    for (const p of petals) {
      g.save();
      g.globalAlpha = p.a;
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.fillStyle = p.hue;
      g.beginPath();
      g.ellipse(0, 0, p.s * 1.5, p.s * 0.75, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }

  function render(now) {
    const g = view.ctx;
    const t = tAcc;
    g.clearRect(0, 0, W, H);
    drawBackground(g, t);

    const r = currentRound();
    const lay = layoutSlots();
    // 出处
    g.save();
    g.font = '700 13px "Noto Serif SC", "Noto Sans SC", serif';
    g.fillStyle = '#f3dfae';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(`第 ${roundIdx + 1}/${rounds.length} 联 · ${r.source}`, 18, 24);
    g.restore();

    // 上句 + 空白槽
    const rowY = 104;
    const promptY = 78;
    g.save();
    g.font = '700 19px "Noto Serif SC", "Noto Sans SC", serif';
    g.fillStyle = '#fbf4e2';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(r.before, Math.max(14, lay.startX - lay.beforeW - 14), promptY + 14);
    g.restore();

    const chars = [...r.answer];
    for (let i = 0; i < lay.n; i += 1) {
      const sx = lay.startX + i * (lay.slotW + lay.gap);
      const isFilled = i < placed.length;
      const isCurrent = !solved && i === placed.length;
      const fill = isFilled ? (solved ? 'rgba(255, 238, 190, 0.96)' : 'rgba(251, 245, 230, 0.95)') : 'rgba(15, 38, 36, 0.45)';
      const stroke = solved ? '#f4b942' : isCurrent ? `rgba(246, 213, 122, ${0.65 + Math.sin(t * 5) * 0.3})` : 'rgba(246, 213, 122, 0.5)';
      panel(g, sx, rowY, lay.slotW, 42, { fill, stroke, lineWidth: isCurrent ? 2.2 : 1.4, r: 8, dash: isFilled ? null : [4, 3] });
      if (isFilled) {
        const tile = tiles[placed[i]];
        g.save();
        g.font = '800 21px "Noto Serif SC", "Noto Sans SC", serif';
        g.fillStyle = '#1d3b36';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(tile ? tile.ch : chars[i], sx + lay.slotW / 2, rowY + 22);
        g.restore();
      } else if (isCurrent) {
        g.save();
        g.strokeStyle = 'rgba(246, 213, 122, 0.55)';
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(sx + 8, rowY + 21);
        g.lineTo(sx + lay.slotW - 8, rowY + 21);
        g.stroke();
        g.restore();
      }
    }
    // 句末标点
    if (r.punct) {
      g.save();
      g.font = '700 19px "Noto Serif SC", serif';
      g.fillStyle = '#fbf4e2';
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      g.fillText(r.punct, lay.startX + lay.total + 8, rowY + 22);
      g.restore();
    }

    // 字笺
    for (const tile of tiles) {
      const bob = Math.sin(t * 2.1 + tile.phase) * 2;
      const shake = tile.flash > 0 ? Math.sin(t * 70) * 3 * (tile.flash / 0.4) : 0;
      const x = tile.x + shake;
      const y = tile.y + bob;
      if (tile.used) {
        g.save();
        g.globalAlpha = 0.22;
        panel(g, x, y, TILE_W, TILE_H, { fill: 'rgba(251, 245, 230, 0.6)', stroke: 'rgba(246, 213, 122, 0.35)', r: 9 });
        g.restore();
        continue;
      }
      panel(g, x, y, TILE_W, TILE_H, {
        fill: tile.flash > 0 ? '#f6c6bd' : '#fbf5e6',
        stroke: tile.flash > 0 ? '#c4573f' : 'rgba(246, 213, 122, 0.85)',
        lineWidth: 1.6,
        r: 9,
        shadow: true,
      });
      g.save();
      g.font = '800 19px "Noto Serif SC", "Noto Sans SC", serif';
      g.fillStyle = '#213b35';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(tile.ch, x + TILE_W / 2, y + TILE_H / 2 + 1);
      g.restore();
    }

    particles.draw(g);
    if (lastRating) {
      const lines = [
        `飞花令 ${rounds.length} 联全对 · 错字 ${mistakes} 次 · 提示 ${hintsUsed} 次`,
        `用时 ${elapsedSec}s`,
      ];
      drawResultOverlay(g, W, H, lastRating, lines, '#f4b942');
    }
  }

  // ---------- 交互 ----------
  view.canvas.addEventListener('pointerdown', (e) => {
    if (allDone) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    // 点击已填槽位：撤回该字
    if (!solved) {
      const lay = layoutSlots();
      for (let i = 0; i < placed.length; i += 1) {
        const sx = lay.startX + i * (lay.slotW + lay.gap);
        if (inRect(lx, ly, sx, 100, lay.slotW, 50)) {
          while (placed.length > i) popPlaced();
          return;
        }
      }
    }
    for (const tile of tiles) {
      if (tile.used) continue;
      const bob = Math.sin(tAcc * 2.1 + tile.phase) * 2;
      if (inRect(lx, ly, tile.x - 2, tile.y + bob - 2, TILE_W + 4, TILE_H + 4)) {
        placeTile(tile);
        return;
      }
    }
  }, { signal });

  undoBtn.addEventListener('click', popPlaced, { signal });
  hintBtn.addEventListener('click', () => {
    if (solved || allDone) return;
    if (!hintUsedThisRound) {
      hintUsedThisRound = true;
      hintsUsed += 1;
      syncHud();
    }
    hintEl.textContent = `💡 ${currentRound().hint || '结合诗句意象想一想～'}`;
  }, { signal });
  nextBtn.addEventListener('click', advance, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (allDone) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (solved) advance();
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      popPlaced();
    }
  }, { signal });

  // ---------- 主循环 ----------
  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    tAcc += dt;
    for (const p of petals) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.y > H + 8) { p.y = -8; p.x = Math.random() * W; }
      if (p.x < -10) p.x = W + 8;
    }
    for (const tile of tiles) if (tile.flash > 0) tile.flash = Math.max(0, tile.flash - dt);
    if (slotFlash > 0) slotFlash = Math.max(0, slotFlash - dt);
    particles.update(dt);
    render(now);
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
    clearTimeout(hintTimer);
    particles.clear();
  }, { once: true });

  restart();
  rafId = requestAnimationFrame(tick);
}
