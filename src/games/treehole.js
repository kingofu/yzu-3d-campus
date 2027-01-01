// 瘦西湖 · 教育科学学院旗舰玩法：《心灵解忧树洞 · 树洞回信台》
// 先为匿名便签贴上情绪标签，再把回信话术块按「共情 → 建议 → 行动」顺序拖入回信槽。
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
import { clamp, panel, roundRect, inRect, drawWrapped, drawResultOverlay, shuffle, capturePointer } from './kit.js';

const W = 560;
const H = 356;
const NOTE_X = 140;
const NOTE_Y = 12;
const NOTE_W = 406;
const NOTE_H = 84;
const SLOT_X = 140;
const SLOT_W = 406;
const SLOT_H = 32;
const SLOT_YS = [112, 152, 192];
const BLOCK_COLS = [140, 344];
const BLOCK_W = 196;
const BLOCK_H = 30;
const BLOCK_ROW_YS = [240, 276, 312];
const SLOT_LABELS = ['① 先共情', '② 给建议', '③ 小行动'];

export function renderTreeHole(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const notes = (game.config?.notes || []).filter((n) => n && n.blocks && n.blocks.length >= 3);
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'note', label: '便签', value: `1/${notes.length}` },
      { id: 'calm', label: '安心值', value: '100' },
      { id: 'miss', label: '失误', value: '0' },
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
  const submitBtn = document.createElement('button');
  submitBtn.type = 'button';
  submitBtn.className = '互动主钮';
  submitBtn.textContent = '寄出回信 [Enter]';
  submitBtn.disabled = true;
  ctrlBar.append(hintBtn, submitBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  stageEl.appendChild(hintEl);

  // ---------- 状态 ----------
  let noteIdx = 0;
  let phase = 'mood'; // mood | reply | solved
  let moodTags = []; // { id, text, x, y, w, h }
  let blocks = []; // { id, text, x, y, w, h, correctOrder, used, flash }
  let slots = [null, null, null]; // block ids
  let wrongSlots = new Set();
  let drag = null;
  let mistakes = 0;
  let hintsUsed = 0;
  let hintUsedThisNote = false;
  let elapsedSec = 0;
  let startedAt = Date.now();
  let rafId = 0;
  let lastTs = performance.now();
  let tAcc = 0;
  let noteGlow = 0;
  let holeGlow = 0;
  let shakeT = 0;
  let lastRating = null;
  let allDone = false;
  let fireflies = [];

  function currentNote() {
    return notes[noteIdx] || { text: '', moods: [], moodAnswer: 0, blocks: [], decoys: [], explain: '', hint: '' };
  }

  function calcScore() {
    const timePenalty = elapsedSec > 100 ? Math.min(15, Math.floor((elapsedSec - 100) / 5)) : 0;
    return Math.max(60, Math.min(100, 100 - mistakes * 8 - hintsUsed * 5 - timePenalty));
  }

  function syncHud() {
    const sc = calcScore();
    hud.setStat('note', `${Math.min(notes.length, noteIdx + 1)}/${notes.length}`, phase === 'solved' ? 'good' : '');
    hud.setStat('calm', String(sc), sc >= 92 ? 'good' : sc >= 78 ? '' : 'warn');
    hud.setStat('miss', String(mistakes), mistakes > 0 ? 'warn' : '');
    hud.setStat('score', String(sc), sc >= 92 ? 'good' : sc >= 78 ? '' : 'warn');
  }

  function setupNote() {
    const n = currentNote();
    phase = 'mood';
    slots = [null, null, null];
    wrongSlots = new Set();
    hintUsedThisNote = false;
    noteGlow = 0;
    holeGlow = 0;
    drag = null;
    const moods = (n.moods || []).slice(0, 3);
    moodTags = moods.map((text, i) => ({
      id: i,
      text,
      x: NOTE_X + i * 136,
      y: 112,
      w: 128,
      h: 34,
    }));
    const real = (n.blocks || []).slice(0, 3).map((text, i) => ({ text, order: i, real: true }));
    const decoys = (n.decoys || []).map((text) => ({ text, order: -1, real: false }));
    const pool = shuffle([...real, ...decoys]);
    blocks = pool.map((b, i) => ({
      id: i,
      text: b.text,
      order: b.order,
      real: b.real,
      used: false,
      flash: 0,
      x: BLOCK_COLS[i % 2],
      y: BLOCK_ROW_YS[Math.floor(i / 2)],
      w: BLOCK_W,
      h: BLOCK_H,
    }));
    submitBtn.textContent = '寄出回信 [Enter]';
    submitBtn.disabled = true;
    hintEl.textContent = `第 ${noteIdx + 1}/${notes.length} 张便签：先选一个最贴近的情绪标签，拖到便签上（也可直接点选）`;
    syncHud();
  }

  function checkMood(tagId) {
    if (phase !== 'mood') return;
    const n = currentNote();
    if (tagId === n.moodAnswer) {
      phase = 'reply';
      noteGlow = 0.6;
      holeGlow = 0.8;
      playSnapSfx(true);
      particles.emit(70, 138, { count: 16, color: '#f6d57a', speed: 80, size: 2.8, life: 0.7, gravity: 30, shape: 'star' });
      hintEl.textContent = '✓ 情绪标签贴好啦！把下方话术块按「先共情 → 给建议 → 小行动」拖入回信槽，再点「寄出回信」';
      syncHud();
    } else {
      mistakes += 1;
      shakeT = 0.3;
      playFailTone();
      hintEl.textContent = '这张便签的情绪更接近另一种感受，再读一遍便签里的关键词～';
      syncHud();
    }
  }

  function placeBlock(blockId, slotIdx = -1) {
    if (phase !== 'reply') return;
    const b = blocks.find((x) => x.id === blockId);
    if (!b || b.used) return;
    let target = slotIdx;
    if (target < 0 || target > 2 || slots[target] !== null) target = slots.indexOf(null);
    if (target < 0) {
      hintEl.textContent = '回信槽已经填满，点击已填槽位可取回重排。';
      return;
    }
    slots[target] = b.id;
    b.used = true;
    wrongSlots.clear();
    playTone(520 + target * 70, 0.08, 'triangle', 0.06);
    submitBtn.disabled = slots.some((s) => s === null);
    hintEl.textContent = slots.some((s) => s === null)
      ? '继续拖入下一句话术块（点击已填槽位可撤回）。'
      : '回信已排好，点击「寄出回信」校验顺序！';
  }

  function removeSlot(slotIdx) {
    if (phase !== 'reply' || slots[slotIdx] === null) return;
    const b = blocks.find((x) => x.id === slots[slotIdx]);
    if (b) b.used = false;
    slots[slotIdx] = null;
    wrongSlots.clear();
    submitBtn.disabled = true;
    playTone(360, 0.06, 'sine', 0.04);
  }

  function submitReply() {
    if (phase !== 'reply' || slots.some((s) => s === null)) {
      hintEl.textContent = '先把 3 个回信槽都填满，再寄出回信。';
      return;
    }
    const n = currentNote();
    wrongSlots.clear();
    let ok = true;
    slots.forEach((bid, idx) => {
      const b = blocks.find((x) => x.id === bid);
      if (!b || !b.real || b.order !== idx) {
        ok = false;
        wrongSlots.add(idx);
      }
    });
    if (ok) {
      phase = 'solved';
      noteGlow = 1.2;
      holeGlow = 1.4;
      playSuccessChord();
      particles.emit(70, 138, { count: 24, color: '#f4b942', speed: 110, size: 3, life: 0.9, gravity: 30, shape: 'star' });
      particles.emitText(W / 2, 30, '回信寄出 · 树洞亮啦', { color: '#ffe9a6', size: 16, life: 1.0 });
      submitBtn.textContent = noteIdx + 1 >= notes.length ? '完成打卡 [Enter]' : '下一张便签 [Enter]';
      submitBtn.disabled = false;
      hintEl.textContent = `✓ ${n.explain || '暖心回信已送达！'}`;
      syncHud();
    } else {
      mistakes += 1;
      shakeT = 0.32;
      playFailTone();
      hintEl.textContent = '回信顺序或话术还不太合适（标红槽位需调整）：先共情接住情绪，再给建议，最后落到小行动。';
      syncHud();
    }
  }

  function advance() {
    if (allDone) return;
    if (phase === 'mood') {
      hintEl.textContent = '先给便签贴上正确的情绪标签，再写回信哦。';
      return;
    }
    if (phase === 'reply') {
      submitReply();
      return;
    }
    if (noteIdx + 1 >= notes.length) {
      finishAll();
      return;
    }
    noteIdx += 1;
    setupNote();
  }

  function finishAll() {
    if (allDone) return;
    allDone = true;
    const score = calcScore();
    const rating = computeRating(score);
    lastRating = rating;
    submitBtn.disabled = true;
    hintBtn.disabled = true;
    hintEl.textContent = '全部便签回信完成！点击右上角「再来一局」继续传递温暖。';
    playSuccessChord();
    finish({
      score: rating.score,
      grade: rating.grade,
      note: `解忧树洞 ${notes.length} 张便签全部回信（失误 ${mistakes} 次，提示 ${hintsUsed} 次，用时 ${elapsedSec}s）`,
    });
  }

  function restart() {
    noteIdx = 0;
    allDone = false;
    mistakes = 0;
    hintsUsed = 0;
    elapsedSec = 0;
    startedAt = Date.now();
    lastRating = null;
    hintBtn.disabled = false;
    particles.clear();
    fireflies = Array.from({ length: 14 }, () => ({
      x: 20 + Math.random() * (W - 40),
      y: 40 + Math.random() * (H - 80),
      p: Math.random() * Math.PI * 2,
      r: 1.2 + Math.random() * 1.6,
      sp: 0.5 + Math.random() * 0.8,
    }));
    setupNote();
    resetRun?.();
  }

  // ---------- 绘制 ----------
  function drawBackground(g, t) {
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#122b30');
    grad.addColorStop(0.6, '#1c4640');
    grad.addColorStop(1, '#275246');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    // 萤火
    for (const f of fireflies) {
      const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * f.sp + f.p));
      g.save();
      g.globalAlpha = a;
      g.fillStyle = '#f6e7a8';
      g.beginPath();
      g.arc(f.x + Math.sin(t * f.sp * 0.7 + f.p) * 8, f.y + Math.cos(t * f.sp + f.p) * 6, f.r, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    // 大树与树洞
    g.save();
    const trunkGrad = g.createLinearGradient(0, 0, 140, 0);
    trunkGrad.addColorStop(0, '#3a2a20');
    trunkGrad.addColorStop(0.55, '#5a3f2c');
    trunkGrad.addColorStop(1, '#2e211a');
    g.fillStyle = trunkGrad;
    g.beginPath();
    g.moveTo(8, H);
    g.quadraticCurveTo(36, 220, 40, 96);
    g.quadraticCurveTo(48, 30, 82, 0);
    g.lineTo(132, 0);
    g.quadraticCurveTo(120, 70, 118, 150);
    g.quadraticCurveTo(126, 250, 140, H);
    g.closePath();
    g.fill();
    // 树冠
    g.fillStyle = 'rgba(28, 82, 66, 0.85)';
    for (const [cx, cy, cr] of [[36, 30, 34], [92, 22, 38], [128, 44, 26], [12, 66, 24]]) {
      g.beginPath();
      g.arc(cx, cy, cr, 0, Math.PI * 2);
      g.fill();
    }
    // 树洞
    const glow = 0.55 + 0.25 * Math.sin(t * 2.2) + holeGlow * 0.5;
    const holeGrad = g.createRadialGradient(70, 140, 6, 70, 140, 48);
    holeGrad.addColorStop(0, `rgba(255, 226, 150, ${clamp(glow, 0.2, 1)})`);
    holeGrad.addColorStop(0.55, `rgba(160, 110, 52, ${clamp(glow * 0.6, 0.15, 0.8)})`);
    holeGrad.addColorStop(1, 'rgba(26, 18, 14, 0.95)');
    g.fillStyle = holeGrad;
    g.beginPath();
    g.ellipse(70, 140, 40, 46, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(24, 16, 12, 0.85)';
    g.lineWidth = 3;
    g.stroke();
    g.restore();
    // 树洞小牌子
    g.save();
    g.font = '700 11px "Noto Sans SC", sans-serif';
    g.fillStyle = 'rgba(246, 224, 170, 0.85)';
    g.textAlign = 'center';
    g.fillText('解忧树洞', 70, 206);
    g.restore();
  }

  function drawNote(g, t) {
    const n = currentNote();
    const shake = shakeT > 0 ? Math.sin(t * 65) * 3 * (shakeT / 0.3) : 0;
    g.save();
    g.translate(shake, 0);
    panel(g, NOTE_X, NOTE_Y, NOTE_W, NOTE_H, {
      fill: noteGlow > 0 ? '#fff6dc' : '#fdf8ec',
      stroke: noteGlow > 0 ? '#d99a2b' : 'rgba(31, 94, 83, 0.3)',
      lineWidth: noteGlow > 0 ? 2.2 : 1.4,
      r: 10,
      shadow: true,
    });
    // 便签别针
    g.fillStyle = '#c4573f';
    g.beginPath();
    g.arc(NOTE_X + 18, NOTE_Y + 14, 5, 0, Math.PI * 2);
    g.fill();
    g.font = '700 11px "Noto Sans SC", sans-serif';
    g.fillStyle = '#8a5a3a';
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(`树洞便签 · 第 ${noteIdx + 1} 张`, NOTE_X + 30, NOTE_Y + 8);
    // 情绪标签（已贴）
    if (phase !== 'mood') {
      const mood = (n.moods || [])[n.moodAnswer] || '';
      panel(g, NOTE_X + NOTE_W - 98, NOTE_Y + 6, 88, 20, { fill: '#fbe3b8', stroke: '#d99a2b', r: 10, shadow: false });
      g.font = '700 11px "Noto Sans SC", sans-serif';
      g.fillStyle = '#7a4a12';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(mood, NOTE_X + NOTE_W - 54, NOTE_Y + 16.5);
    }
    drawWrapped(g, n.text, NOTE_X + 16, NOTE_Y + 32, NOTE_W - 32, 17, {
      font: '600 13px "Noto Sans SC", sans-serif',
      color: '#22332e',
      maxLines: 3,
    });
    g.restore();
  }

  function drawMoodPhase(g, t) {
    g.save();
    g.font = '700 12.5px "Noto Sans SC", sans-serif';
    g.fillStyle = '#f3dfae';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText('这张便签最贴近哪种情绪？拖到便签上（或直接点选）', NOTE_X, 164);
    g.restore();
    for (const tag of moodTags) {
      const hovered = drag && drag.kind === 'mood' && drag.id === tag.id;
      const shake = shakeT > 0 ? Math.sin(t * 65) * 2 : 0;
      panel(g, tag.x + shake, tag.y, tag.w, tag.h, {
        fill: hovered ? '#fff0c8' : '#fbf5e6',
        stroke: 'rgba(246, 213, 122, 0.75)',
        lineWidth: hovered ? 2.2 : 1.5,
        r: 12,
        shadow: true,
      });
      g.save();
      g.font = '700 13px "Noto Sans SC", sans-serif';
      g.fillStyle = '#24403a';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(tag.text, tag.x + shake + tag.w / 2, tag.y + tag.h / 2 + 0.5);
      g.restore();
    }
    // 提示插画：树洞引出的箭头
    g.save();
    g.strokeStyle = 'rgba(246, 213, 122, 0.5)';
    g.setLineDash([5, 4]);
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(112, 128);
    g.quadraticCurveTo(130, 128, NOTE_X, 124);
    g.stroke();
    g.restore();
  }

  function drawReplyPhase(g, t) {
    const shake = shakeT > 0 ? Math.sin(t * 65) * 3 * (shakeT / 0.3) : 0;
    // 回信槽
    for (let i = 0; i < 3; i += 1) {
      const y = SLOT_YS[i];
      const bid = slots[i];
      const wrong = wrongSlots.has(i);
      const filled = bid !== null;
      const b = filled ? blocks.find((x) => x.id === bid) : null;
      panel(g, SLOT_X + shake, y, SLOT_W, SLOT_H, {
        fill: wrong ? '#f7d4cb' : filled ? '#fff6dc' : 'rgba(15, 38, 36, 0.42)',
        stroke: wrong ? '#c4573f' : filled ? '#d99a2b' : 'rgba(246, 213, 122, 0.55)',
        lineWidth: wrong ? 2 : 1.5,
        r: 9,
        dash: filled ? null : [5, 4],
      });
      g.save();
      g.textBaseline = 'middle';
      if (filled && b) {
        g.font = '700 12px "Noto Sans SC", sans-serif';
        g.fillStyle = '#213b35';
        g.textAlign = 'left';
        g.fillText(`${SLOT_LABELS[i].slice(0, 1)} ${b.text}`, SLOT_X + 12, y + SLOT_H / 2 + 0.5);
        g.font = '600 10.5px "Noto Sans SC", sans-serif';
        g.fillStyle = 'rgba(60, 80, 72, 0.75)';
        g.textAlign = 'right';
        g.fillText('点击取回', SLOT_X + SLOT_W - 10, y + SLOT_H / 2 + 0.5);
      } else {
        g.font = '600 12px "Noto Sans SC", sans-serif';
        g.fillStyle = 'rgba(246, 230, 190, 0.75)';
        g.textAlign = 'left';
        g.fillText(`${SLOT_LABELS[i]} · 待拖入话术块`, SLOT_X + 12, y + SLOT_H / 2 + 0.5);
      }
      g.restore();
    }
    // 话术块
    for (const b of blocks) {
      if (b.used) continue;
      const isDrag = drag && drag.kind === 'block' && drag.id === b.id;
      const x = isDrag ? drag.x - drag.offX : b.x;
      const y = isDrag ? drag.y - drag.offY : b.y;
      const shake = b.flash > 0 ? Math.sin(t * 70) * 2 : 0;
      panel(g, x + shake, y, b.w, b.h, {
        fill: isDrag ? '#fff0c8' : '#fbf5e6',
        stroke: isDrag ? '#d99a2b' : 'rgba(31, 94, 83, 0.35)',
        lineWidth: isDrag ? 2.2 : 1.4,
        r: 9,
        shadow: true,
      });
      g.save();
      g.font = '600 11.5px "Noto Sans SC", sans-serif';
      g.fillStyle = '#22332e';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(b.text, x + shake + 10, y + b.h / 2 + 0.5);
      g.restore();
    }
  }

  function render(now) {
    const g = view.ctx;
    const t = tAcc;
    g.clearRect(0, 0, W, H);
    drawBackground(g, t);
    drawNote(g, t);
    if (phase === 'mood') drawMoodPhase(g, t);
    else drawReplyPhase(g, t);
    // 拖拽中的情绪标签跟随指针
    if (drag && drag.kind === 'mood') {
      const tag = moodTags.find((x) => x.id === drag.id);
      if (tag) {
        const x = drag.x - drag.offX;
        const y = drag.y - drag.offY;
        panel(g, x, y, tag.w, tag.h, { fill: '#fff0c8', stroke: '#d99a2b', lineWidth: 2.2, r: 12, shadow: true });
        g.save();
        g.font = '700 13px "Noto Sans SC", sans-serif';
        g.fillStyle = '#24403a';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(tag.text, x + tag.w / 2, y + tag.h / 2 + 0.5);
        g.restore();
      }
    }
    particles.draw(g);
    if (lastRating) {
      drawResultOverlay(g, W, H, lastRating, [
        `解忧树洞 ${notes.length} 张便签全部回信 · 失误 ${mistakes} 次`,
        `提示 ${hintsUsed} 次 · 用时 ${elapsedSec}s`,
      ], '#f4b942');
    }
  }

  // ---------- 拖拽交互 ----------
  view.canvas.addEventListener('pointerdown', (e) => {
    if (allDone) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    if (phase === 'mood') {
      for (const tag of moodTags) {
        if (inRect(lx, ly, tag.x, tag.y, tag.w, tag.h)) {
          drag = { kind: 'mood', id: tag.id, x: lx, y: ly, offX: lx - tag.x, offY: ly - tag.y, startX: lx, startY: ly };
          capturePointer(view.canvas, e);
          return;
        }
      }
    } else if (phase === 'reply') {
      // 点击已填槽位取回
      for (let i = 0; i < 3; i += 1) {
        if (inRect(lx, ly, SLOT_X, SLOT_YS[i], SLOT_W, SLOT_H)) {
          if (slots[i] !== null) removeSlot(i);
          return;
        }
      }
      for (const b of blocks) {
        if (b.used) continue;
        if (inRect(lx, ly, b.x, b.y, b.w, b.h)) {
          drag = { kind: 'block', id: b.id, x: lx, y: ly, offX: lx - b.x, offY: ly - b.y, startX: lx, startY: ly };
          capturePointer(view.canvas, e);
          return;
        }
      }
    }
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
    const moved = Math.hypot(lx - d.startX, ly - d.startY);
    if (d.kind === 'mood') {
      if (moved < 8 || inRect(lx, ly, NOTE_X - 60, NOTE_Y - 10, NOTE_W + 60, NOTE_H + 30)) checkMood(d.id);
      return;
    }
    if (d.kind === 'block') {
      let slotIdx = -1;
      for (let i = 0; i < 3; i += 1) {
        if (inRect(lx, ly, SLOT_X, SLOT_YS[i], SLOT_W, SLOT_H)) { slotIdx = i; break; }
      }
      if (slotIdx >= 0) placeBlock(d.id, slotIdx);
      else if (moved < 8) placeBlock(d.id);
    }
  }, { signal });

  view.canvas.addEventListener('pointercancel', () => { drag = null; }, { signal });

  submitBtn.addEventListener('click', advance, { signal });
  hintBtn.addEventListener('click', () => {
    if (allDone) return;
    if (!hintUsedThisNote) {
      hintUsedThisNote = true;
      hintsUsed += 1;
      syncHud();
    }
    hintEl.textContent = `💡 ${currentNote().hint || '先接住情绪，再给可执行的小步骤。'}`;
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (allDone) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      advance();
    }
  }, { signal });

  // ---------- 主循环 ----------
  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    tAcc += dt;
    if (noteGlow > 0) noteGlow = Math.max(0, noteGlow - dt);
    if (holeGlow > 0) holeGlow = Math.max(0, holeGlow - dt * 0.6);
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    for (const b of blocks) if (b.flash > 0) b.flash = Math.max(0, b.flash - dt);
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
    particles.clear();
  }, { once: true });

  restart();
  rafId = requestAnimationFrame(tick);
}
