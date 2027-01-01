// 荷花池 · 教学主楼通识中心旗舰玩法：《理想校园作息表 · 一日节律转盘》
// 把 4 张校园活动卡拖到 24 小时节律转盘对应时段扇区：早八 → 午餐 → 午后运动 → 晚修，精力值随安排起落。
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
const DIAL_CX = 176;
const DIAL_CY = 178;
const DIAL_R = 116;
const DIAL_INNER = 40;
const CARD_X = 318;
const CARD_W = 226;
const CARD_H = 58;
const CARD_GAP = 10;
const CARD_Y0 = 36;
const SECTOR_COLORS = ['#f2c46a', '#f09a6a', '#7fc9a6', '#8aa8d8'];
const SECTOR_ICONS = ['📖', '🍚', '🏸', '🌙'];
const SECTOR_NAMES = ['晨光早八', '中心食堂', '绿茵活动', '主楼晚修'];

function sectorMidAngle(i) {
  return (-45 + i * 90) * (Math.PI / 180);
}

export function renderCampusSchedule(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const cfg = game.config || {};
  const slots = cfg.slots || [];
  const activitiesCfg = cfg.activities || [];
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'done', label: '课表', value: `0/${slots.length}` },
      { id: 'energy', label: '精力', value: '78' },
      { id: 'time', label: '用时', value: '0s' },
      { id: 'score', label: '预计分', value: '78' },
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
  let cards = []; // { id, label, desc, x, y, w, h, placed, flash }
  let placed = {}; // id -> true
  let placedCount = 0;
  let energy = 78;
  let selectedId = null;
  let drag = null;
  let mistakes = 0;
  let hintsUsed = 0;
  let elapsedSec = 0;
  let startedAt = Date.now();
  let allDone = false;
  let lastRating = null;
  let hintFlash = null; // { id, sector, until }
  let sectorFlash = -1;
  let sectorFlashT = 0;
  let finishTimer = 0;
  let rafId = 0;
  let lastTs = performance.now();
  let tAcc = 0;

  function calcScore() {
    const timePenalty = elapsedSec > 85 ? Math.min(12, Math.floor((elapsedSec - 85) / 5)) : 0;
    return Math.max(40, Math.min(100, energy - hintsUsed * 5 - timePenalty));
  }

  function syncHud() {
    const sc = calcScore();
    hud.setStat('done', `${placedCount}/${slots.length}`, placedCount === slots.length ? 'good' : '');
    hud.setStat('energy', String(energy), energy >= 85 ? 'good' : energy >= 60 ? 'warn' : 'bad');
    hud.setStat('time', `${elapsedSec}s`, elapsedSec > 110 ? 'warn' : '');
    hud.setStat('score', String(sc), sc >= 92 ? 'good' : sc >= 78 ? '' : 'warn');
  }

  function setup() {
    placed = {};
    placedCount = 0;
    energy = 78;
    selectedId = null;
    drag = null;
    hintFlash = null;
    sectorFlash = -1;
    sectorFlashT = 0;
    const order = shuffle(activitiesCfg.map((_, i) => i));
    cards = activitiesCfg.map((a, i) => ({
      id: a.id,
      label: a.label,
      desc: a.desc || '',
      x: CARD_X,
      y: CARD_Y0 + order.indexOf(i) * (CARD_H + CARD_GAP),
      w: CARD_W,
      h: CARD_H,
      placed: false,
      flash: 0,
    }));
    hintEl.textContent = '拖动右侧活动卡到左侧转盘对应时段扇区（也可先点卡片再点扇区）：早八 → 午餐 → 午后运动 → 晚修。';
    syncHud();
  }

  function sectorAt(lx, ly) {
    const dx = lx - DIAL_CX;
    const dy = ly - DIAL_CY;
    const r = Math.hypot(dx, dy);
    if (r > DIAL_R + 6 || r < DIAL_INNER - 10) return -1;
    const ang = Math.atan2(dy, dx); // -π..π
    // sector 0: -90..0, 1: 0..90, 2: 90..180, 3: -180..-90
    let deg = (ang * 180) / Math.PI;
    if (deg >= -90 && deg < 0) return 0;
    if (deg >= 0 && deg < 90) return 1;
    if (deg >= 90) return 2;
    return 3;
  }

  function tryPlace(cardId, sectorIdx) {
    if (allDone) return;
    const card = cards.find((c) => c.id === cardId);
    const slot = slots[sectorIdx];
    if (!card || !slot || card.placed || placed[slot.id]) return;
    if (slot.id === cardId) {
      card.placed = true;
      placed[cardId] = true;
      placedCount += 1;
      energy = Math.min(100, energy + 6);
      selectedId = null;
      playSnapSfx(true);
      const a = sectorMidAngle(sectorIdx);
      particles.emit(DIAL_CX + Math.cos(a) * 78, DIAL_CY + Math.sin(a) * 78, { count: 16, color: '#f4b942', speed: 100, size: 2.6, life: 0.7, gravity: 30, shape: 'star' });
      hintEl.textContent = `✓ ${slot.time} ${slot.label}：${card.label} —— ${card.desc}`;
      syncHud();
      if (placedCount >= slots.length) {
        hintEl.textContent = cfg.successNote || '张弛有度的神仙课表拼装完成，效率拉满！';
        playSuccessChord();
        finishTimer = 0.85;
      }
    } else {
      mistakes += 1;
      energy = Math.max(20, energy - 6);
      card.flash = 0.45;
      sectorFlash = sectorIdx;
      sectorFlashT = 0.45;
      triggerShake(shell, 3, 130);
      playFailTone();
      hintEl.textContent = `「${card.label}」放在「${slot.time} ${slot.label}」不太合适，再想想这个时段适合做什么～`;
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
      note: `理想作息表 ${slots.length} 个时段全部排好（精力 ${energy}，失误 ${mistakes} 次，提示 ${hintsUsed} 次，用时 ${elapsedSec}s）`,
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
  function drawDial(g, t) {
    // 外圈
    g.save();
    g.fillStyle = 'rgba(12, 30, 28, 0.55)';
    g.beginPath();
    g.arc(DIAL_CX, DIAL_CY, DIAL_R + 10, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(246, 213, 122, 0.45)';
    g.lineWidth = 2;
    g.stroke();
    g.restore();
    // 4 扇区
    slots.forEach((slot, i) => {
      const a0 = (-90 + i * 90) * (Math.PI / 180);
      const a1 = a0 + Math.PI / 2;
      const isDone = Boolean(placed[slot.id]);
      const isHint = hintFlash && hintFlash.until > t && hintFlash.sector === i;
      const flash = sectorFlash === i && sectorFlashT > 0;
      g.save();
      g.beginPath();
      g.moveTo(DIAL_CX, DIAL_CY);
      g.arc(DIAL_CX, DIAL_CY, DIAL_R, a0, a1);
      g.closePath();
      const base = SECTOR_COLORS[i % SECTOR_COLORS.length];
      g.globalAlpha = flash ? 0.85 : isDone ? 0.55 : 0.26;
      g.fillStyle = flash ? '#ef6b5a' : base;
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = isDone ? '#ffe08a' : isHint ? '#5eead4' : 'rgba(255, 248, 232, 0.55)';
      g.lineWidth = isDone || isHint ? 2.6 : 1.2;
      g.stroke();
      g.restore();
      // 扇区文字
      const mid = sectorMidAngle(i);
      const tx = DIAL_CX + Math.cos(mid) * 76;
      const ty = DIAL_CY + Math.sin(mid) * 76;
      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '22px "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
      g.fillText(SECTOR_ICONS[i], tx, ty - 18);
      g.font = '800 12px "Noto Sans SC", sans-serif';
      g.fillStyle = '#fff6dc';
      g.fillText(slot.time || '', tx, ty + 4);
      g.font = '700 10.5px "Noto Sans SC", sans-serif';
      g.fillStyle = '#f3dfae';
      g.fillText(isDone ? (slot.label || '') : (slot.label || ''), tx, ty + 20);
      if (isDone) {
        g.fillStyle = '#7dffd8';
        g.font = '800 10px "Noto Sans SC", sans-serif';
        g.fillText('✓ 已排好', tx, ty + 34);
      }
      g.restore();
    });
    // 中心
    g.save();
    g.fillStyle = '#fbf5e6';
    g.beginPath();
    g.arc(DIAL_CX, DIAL_CY, DIAL_INNER, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#d99a2b';
    g.lineWidth = 2;
    g.stroke();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '800 11px "Noto Sans SC", sans-serif';
    g.fillStyle = '#5b3a16';
    g.fillText('一日', DIAL_CX, DIAL_CY - 10);
    g.fillText('节律', DIAL_CX, DIAL_CY + 4);
    g.font = '700 10px "Noto Sans SC", sans-serif';
    g.fillStyle = '#8a5a2a';
    g.fillText(`${energy}`, DIAL_CX, DIAL_CY + 22);
    g.restore();
    // 指针
    g.save();
    g.translate(DIAL_CX, DIAL_CY);
    g.rotate(t * 0.35);
    g.strokeStyle = '#d99a2b';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -DIAL_INNER + 6);
    g.stroke();
    g.restore();
  }

  function render() {
    const g = view.ctx;
    const t = tAcc;
    g.clearRect(0, 0, W, H);
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#1a2e3a');
    grad.addColorStop(0.55, '#234a4c');
    grad.addColorStop(1, '#1b3a38');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    // 标题
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '800 13px "Noto Serif SC", "Noto Sans SC", serif';
    g.fillStyle = '#f3dfae';
    g.fillText('一日校园节律转盘', 20, 22);
    g.restore();
    drawDial(g, t);
    // 精力条
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '700 11px "Noto Sans SC", sans-serif';
    g.fillStyle = '#f3dfae';
    g.fillText(`精力 ${energy}`, 24, 318);
    g.restore();
    panel(g, 92, 313, 180, 9, { fill: 'rgba(12, 30, 28, 0.7)', stroke: 'rgba(246, 213, 122, 0.35)', lineWidth: 1, r: 5, shadow: false });
    g.save();
    g.beginPath();
    g.rect(92, 313, 180 * clamp(energy / 100, 0, 1), 9);
    g.fillStyle = energy >= 85 ? '#7dffd8' : energy >= 60 ? '#f4b942' : '#ef6b5a';
    g.fill();
    g.restore();
    // 活动卡
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '700 12px "Noto Sans SC", sans-serif';
    g.fillStyle = '#f3dfae';
    g.fillText('校园活动卡 · 拖到对应时段', CARD_X, 22);
    g.restore();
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
      g.font = '800 12.5px "Noto Sans SC", sans-serif';
      g.fillStyle = '#26332e';
      g.fillText(card.label, x + shake + 12, y + 20);
      drawWrapped(g, card.desc, x + shake + 12, y + 34, card.w - 24, 14, {
        font: '600 10.5px "Noto Sans SC", sans-serif', color: '#5a4a38', maxLines: 1,
      });
      g.restore();
    }
    particles.draw(g);
    if (lastRating) {
      drawResultOverlay(g, W, H, lastRating, [
        `理想作息表 ${slots.length} 个时段全部排好 · 精力 ${energy} · 失误 ${mistakes} 次`,
        `提示 ${hintsUsed} 次 · 用时 ${elapsedSec}s`,
      ], '#f4b942');
    }
  }

  // ---------- 交互 ----------
  view.canvas.addEventListener('pointerdown', (e) => {
    if (allDone) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    const sec = sectorAt(lx, ly);
    if (sec >= 0 && selectedId) {
      tryPlace(selectedId, sec);
      return;
    }
    for (const card of cards) {
      if (card.placed) continue;
      if (inRect(lx, ly, card.x, card.y, card.w, card.h)) {
        selectedId = card.id;
        drag = { id: card.id, x: lx, y: ly, offX: lx - card.x, offY: ly - card.y, startX: lx, startY: ly };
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
    const sec = sectorAt(lx, ly);
    if (sec >= 0) tryPlace(d.id, sec);
  }, { signal });

  view.canvas.addEventListener('pointercancel', () => { drag = null; }, { signal });

  hintBtn.addEventListener('click', () => {
    if (allDone) return;
    const card = cards.find((c) => !c.placed);
    if (!card) return;
    const sec = slots.findIndex((s) => s.id === card.id);
    hintsUsed += 1;
    hintFlash = { id: card.id, sector: sec, until: tAcc + 2.8 };
    playTone(620, 0.08, 'triangle', 0.05);
    hintEl.textContent = '💡 已用青绿高亮标出一组正确对应：把高亮活动卡拖到同色高亮的时段扇区。';
    syncHud();
  }, { signal });

  // ---------- 主循环 ----------
  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    tAcc += dt;
    if (sectorFlashT > 0) {
      sectorFlashT = Math.max(0, sectorFlashT - dt);
      if (sectorFlashT <= 0) sectorFlash = -1;
    }
    for (const c of cards) if (c.flash > 0) c.flash = Math.max(0, c.flash - dt);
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
