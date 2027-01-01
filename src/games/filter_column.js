// 扬子津 · 环境科学与工程学院旗舰玩法：《朗月湖净水滤柱装配 · 透明滤柱净水模拟》
// 把 4 层滤料按「由粗到细、逐级拦截吸附」拖入透明滤柱（鹅卵石 → 石英砂 → 活性炭 → 超滤膜），
// 点击「注入浑水」观察颗粒逐层被拦截、水色由浑变清、浊度从 128 NTU 降到达标 3 NTU。
import {
  computeRating,
  createArcadeHud,
  createHiDpiCanvas,
  createParticleSystem,
  playFailTone,
  playSnapSfx,
  playSuccessChord,
  playTone,
  playWaterDropSfx,
  triggerShake,
} from './core.js';
import { clamp, panel, roundRect, inRect, drawWrapped, drawBar, drawResultOverlay, shuffle, capturePointer } from './kit.js';

const W = 560;
const H = 340;
const COL_X = 170;
const COL_W = 128;
const COL_Y = 24;
const COL_H = 266;
const LAYER_X = 176;
const LAYER_W = 116;
const LAYER_H = 58;
const LAYER_Y0 = 30;
const LAYER_GAP = 5;
const CARD_X = 318;
const CARD_W = 230;
const CARD_H = 58;
const CARD_Y0 = 30;
const CARD_GAP = 8;

export function renderFilterColumn(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const cfg = game.config || {};
  const layers = cfg.layers || [];
  const dirtyTurb = Number(cfg.dirtyTurbidity) || 128;
  const cleanTurb = Number(cfg.cleanTurbidity) || 3;
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'layer', label: '滤层', value: `0/${layers.length}` },
      { id: 'turb', label: '浊度', value: '-- NTU' },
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
  hintBtn.textContent = '提示一层 (-5分)';
  const mainBtn = document.createElement('button');
  mainBtn.type = 'button';
  mainBtn.className = '互动主钮';
  mainBtn.textContent = '注入浑水 [Enter]';
  ctrlBar.append(hintBtn, mainBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  stageEl.appendChild(hintEl);

  // ---------- 状态 ----------
  let slots = []; // { id, filled, pulse }
  let cards = []; // { id, label, role, desc, color, x, y, w, h, placed, flash }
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
  let phase = 'assemble'; // assemble | flush | done
  let flushT = 0;
  let turbNow = dirtyTurb;
  let shakeT = 0;
  let finishTimer = 0;
  let rafId = 0;
  let lastTs = performance.now();
  let tAcc = 0;
  let mudDots = [];

  function calcScore() {
    const timePenalty = elapsedSec > 80 ? Math.min(15, Math.floor((elapsedSec - 80) / 5)) : 0;
    return Math.max(60, Math.min(100, 100 - mistakes * 8 - hintsUsed * 5 - timePenalty));
  }

  function syncHud() {
    const sc = calcScore();
    hud.setStat('layer', `${filledCount}/${layers.length}`, filledCount === layers.length ? 'good' : '');
    hud.setStat('turb', phase === 'assemble' ? '-- NTU' : `${Math.round(turbNow)} NTU`, phase === 'flush' ? 'warn' : phase === 'done' ? 'good' : '');
    hud.setStat('time', `${elapsedSec}s`, elapsedSec > 100 ? 'warn' : '');
    hud.setStat('score', String(sc), sc >= 92 ? 'good' : sc >= 78 ? '' : 'warn');
  }

  function setup() {
    slots = layers.map((l) => ({ id: l.id, filled: false, pulse: 0 }));
    const order = shuffle(layers.map((_, i) => i));
    cards = layers.map((l, i) => ({
      id: l.id,
      label: l.label,
      role: l.role || '',
      desc: l.desc || '',
      color: l.color || '#b9a58a',
      x: CARD_X,
      y: CARD_Y0 + order.indexOf(i) * (CARD_H + CARD_GAP),
      w: CARD_W,
      h: CARD_H,
      placed: false,
      flash: 0,
    }));
    filledCount = 0;
    selectedId = null;
    drag = null;
    hintFlash = null;
    phase = 'assemble';
    flushT = 0;
    turbNow = dirtyTurb;
    mudDots = [];
    mainBtn.disabled = false;
    mainBtn.textContent = '注入浑水 [Enter]';
    hintEl.textContent = '把右侧 4 张滤料卡拖入透明滤柱（自上而下：粗格栅 → 石英砂 → 活性炭 → 超滤膜），装好后点「注入浑水」验证净水效果。';
    syncHud();
  }

  function tryPlace(cardId, slotIdx) {
    if (allDone || phase !== 'assemble') return;
    const card = cards.find((c) => c.id === cardId);
    const slot = slots[slotIdx];
    if (!card || !slot || card.placed || slot.filled) return;
    if (slot.id === cardId) {
      card.placed = true;
      slot.filled = true;
      slot.pulse = 0.8;
      filledCount += 1;
      selectedId = null;
      playSnapSfx(true);
      const lx = LAYER_X + LAYER_W / 2;
      const ly = LAYER_Y0 + slotIdx * (LAYER_H + LAYER_GAP) + LAYER_H / 2;
      particles.emit(lx, ly, { count: 14, color: card.color, speed: 80, size: 3, life: 0.6, gravity: 50 });
      hintEl.textContent = `✓ ${layers[slotIdx].role}：${card.label} —— ${card.desc}`;
      syncHud();
      if (filledCount >= layers.length) {
        hintEl.textContent = '四层滤料全部装配到位！点击「注入浑水」，看看浑水能否逐层变清。';
      }
    } else {
      mistakes += 1;
      card.flash = 0.45;
      shakeT = 0.32;
      triggerShake(shell, 3, 130);
      playFailTone();
      const targetLayer = layers[slotIdx];
      hintEl.textContent = `「${card.label}」不适合放在「${targetLayer?.role || '该层'}」：净水要遵循「由粗到细、逐级拦截吸附」。`;
      syncHud();
    }
  }

  function startFlush() {
    if (allDone || phase !== 'assemble') return;
    if (filledCount < layers.length) {
      shakeT = 0.3;
      playTone(230, 0.12, 'sine', 0.05);
      hintEl.textContent = `还有 ${layers.length - filledCount} 层滤料未装好，先装齐 4 层再注入浑水。`;
      return;
    }
    phase = 'flush';
    flushT = 0;
    turbNow = dirtyTurb;
    mainBtn.disabled = true;
    mainBtn.textContent = '净水模拟中…';
    mudDots = Array.from({ length: 34 }, (_, i) => ({
      x: COL_X + 20 + Math.random() * (COL_W - 40),
      stopLayer: Math.min(layers.length - 1, Math.floor(Math.random() * layers.length)),
      delay: Math.random() * 0.5,
      speed: 0.5 + Math.random() * 0.4,
      r: 1.6 + Math.random() * 2.2,
      hue: Math.random() > 0.5 ? '#8a6a3a' : '#6a5230',
    }));
    playWaterDropSfx(0.8);
    hintEl.textContent = '浑浊湖水注入滤柱——颗粒正被逐层拦截、吸附，观察浊度计变化…';
    syncHud();
  }

  function finishAll() {
    if (allDone) return;
    allDone = true;
    phase = 'done';
    turbNow = cleanTurb;
    const score = calcScore();
    const rating = computeRating(score);
    lastRating = rating;
    hintBtn.disabled = true;
    mainBtn.disabled = true;
    hintEl.textContent = cfg.successNote || '出水浊度远优于地表 I 类标准，朗月湖水波更清冽啦！';
    playSuccessChord();
    finish({
      score: rating.score,
      grade: rating.grade,
      note: `净水滤柱 ${layers.length} 层全部装对（浊度 ${dirtyTurb} → ${cleanTurb} NTU，失误 ${mistakes} 次，提示 ${hintsUsed} 次，用时 ${elapsedSec}s）`,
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
  function layerRect(i) {
    return { x: LAYER_X, y: LAYER_Y0 + i * (LAYER_H + LAYER_GAP), w: LAYER_W, h: LAYER_H };
  }

  function render() {
    const g = view.ctx;
    const t = tAcc;
    g.clearRect(0, 0, W, H);
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#12323c');
    grad.addColorStop(0.55, '#1a4a4e');
    grad.addColorStop(1, '#16363a');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    // 标题
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '800 13px "Noto Serif SC", "Noto Sans SC", serif';
    g.fillStyle = '#f3dfae';
    g.fillText('朗月湖净水滤柱 · 由粗到细逐级净化', 16, 16);
    g.restore();

    // 左侧浊度计
    panel(g, 10, 34, 148, 286, { fill: 'rgba(251, 245, 230, 0.94)', stroke: 'rgba(31, 94, 83, 0.3)', r: 12, shadow: true });
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '800 12px "Noto Sans SC", sans-serif';
    g.fillStyle = '#5b3a16';
    g.fillText('浊度监测', 24, 56);
    g.font = '800 22px "Noto Sans SC", sans-serif';
    g.fillStyle = phase === 'assemble' ? '#8a7a62' : turbNow > 30 ? '#a84232' : '#1f6b55';
    g.fillText(phase === 'assemble' ? '--' : `${Math.round(turbNow)}`, 24, 88);
    g.font = '700 10.5px "Noto Sans SC", sans-serif';
    g.fillStyle = '#6b5a44';
    g.fillText('NTU（目标 ≤ 5）', 24, 108);
    g.restore();
    // 浊度条（倒置：越低越靠右绿区）
    const barX = 24;
    const barY = 126;
    const barW = 120;
    const barH = 12;
    panel(g, barX, barY, barW, barH, { fill: 'rgba(31, 94, 83, 0.14)', stroke: 'rgba(31, 94, 83, 0.3)', lineWidth: 1, r: 6, shadow: false });
    g.save();
    g.fillStyle = 'rgba(94, 180, 150, 0.5)';
    g.fillRect(barX, barY, barW * 0.14, barH);
    g.fillStyle = phase === 'assemble' ? 'rgba(120, 100, 70, 0.5)' : turbNow > 30 ? '#a84232' : '#1f6b55';
    g.fillRect(barX + barW * clamp(1 - (phase === 'assemble' ? 0 : turbNow / dirtyTurb), 0, 1) - 2, barY - 3, 4, barH + 6);
    g.restore();
    // 图例说明
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'top';
    const tips = [
      '原水：朗月湖浑水',
      `初始浊度 ${dirtyTurb} NTU`,
      '装配顺序：',
      '① 粗格栅拦截大颗粒',
      '② 石英砂去微细泥沙',
      '③ 活性炭吸附异味',
      '④ 超滤膜末端把关',
    ];
    g.font = '600 10.5px "Noto Sans SC", sans-serif';
    tips.forEach((ln, i) => {
      g.fillStyle = i === 0 ? '#a84232' : '#4a4034';
      g.fillText(ln, 22, 156 + i * 20);
    });
    g.restore();

    // 滤柱玻璃外壳
    g.save();
    roundRect(g, COL_X, COL_Y, COL_W, COL_H, 18);
    g.fillStyle = 'rgba(190, 226, 232, 0.22)';
    g.fill();
    g.strokeStyle = 'rgba(207, 236, 240, 0.8)';
    g.lineWidth = 3.5;
    g.stroke();
    // 水面 & 流动水色
    const waterTop = COL_Y + 6;
    g.save();
    roundRect(g, COL_X + 4, COL_Y + 4, COL_W - 8, COL_H - 8, 15);
    g.clip();
    if (phase === 'assemble') {
      g.fillStyle = 'rgba(140, 196, 210, 0.18)';
      g.fillRect(COL_X, waterTop, COL_W, COL_H);
    } else {
      const p = clamp(flushT / 2.8, 0, 1);
      // 上部浑水
      const mudBottom = COL_Y + 4 + (COL_H - 8) * clamp(0.16 + p * 0.3, 0, 0.55);
      const mg = g.createLinearGradient(0, COL_Y, 0, mudBottom);
      mg.addColorStop(0, `rgba(122, 92, 52, ${0.85 - p * 0.25})`);
      mg.addColorStop(1, `rgba(150, 118, 72, ${0.6 - p * 0.2})`);
      g.fillStyle = mg;
      g.fillRect(COL_X, COL_Y, COL_W, mudBottom - COL_Y);
      // 下部净水
      const clearAlpha = 0.15 + p * 0.45;
      g.fillStyle = `rgba(150, 220, 235, ${clearAlpha})`;
      g.fillRect(COL_X, mudBottom, COL_W, COL_Y + COL_H - mudBottom);
    }
    g.restore();
    g.restore();

    // 4 层滤料槽
    slots.forEach((slot, i) => {
      const r = layerRect(i);
      const layer = layers[i];
      const isHint = hintFlash && hintFlash.until > t && hintFlash.slot === i;
      const pulse = slot.pulse > 0 ? 1 + slot.pulse * 0.08 : 1;
      g.save();
      g.translate(r.x + r.w / 2, r.y + r.h / 2);
      g.scale(pulse, pulse);
      g.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));
      panel(g, r.x, r.y, r.w, r.h, {
        fill: slot.filled ? layer?.color || '#d8c7a8' : isHint ? 'rgba(125, 255, 216, 0.16)' : 'rgba(12, 30, 28, 0.35)',
        stroke: slot.filled ? '#d99a2b' : isHint ? '#5eead4' : 'rgba(246, 213, 122, 0.55)',
        lineWidth: slot.filled || isHint ? 2.2 : 1.4,
        r: 8,
        dash: slot.filled ? null : [5, 4],
        shadow: slot.filled,
      });
      if (slot.filled && layer) {
        // 滤料纹理点
        g.save();
        roundRect(g, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 6);
        g.clip();
        for (let k = 0; k < 18; k += 1) {
          const px = r.x + 8 + ((k * 37 + i * 19) % (r.w - 16));
          const py = r.y + 8 + ((k * 53 + i * 11) % (r.h - 16));
          g.fillStyle = i === 3 ? 'rgba(255,255,255,0.55)' : i === 2 ? 'rgba(20,20,20,0.5)' : 'rgba(255,255,255,0.28)';
          g.beginPath();
          g.arc(px, py, i === 0 ? 4 : i === 1 ? 2.6 : 2, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
        g.save();
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '800 11.5px "Noto Sans SC", sans-serif';
        g.fillStyle = i === 2 ? '#fff2d6' : '#2a241e';
        g.fillText(`${layer.role || ''}`, r.x + r.w / 2, r.y + 22);
        g.font = '700 11px "Noto Sans SC", sans-serif';
        g.fillText(layer.label, r.x + r.w / 2, r.y + 38);
        g.restore();
      } else {
        g.save();
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '700 11px "Noto Sans SC", sans-serif';
        g.fillStyle = 'rgba(246, 230, 190, 0.8)';
        g.fillText(`${layer?.role || `第 ${i + 1} 层`}`, r.x + r.w / 2, r.y + 24);
        g.font = '600 10px "Noto Sans SC", sans-serif';
        g.fillStyle = 'rgba(246, 230, 190, 0.55)';
        g.fillText('拖入滤料', r.x + r.w / 2, r.y + 40);
        g.restore();
      }
      g.restore();
    });

    // 浑水颗粒（注入动画）
    if (phase !== 'assemble') {
      const p = clamp(flushT / 2.8, 0, 1);
      for (const d of mudDots) {
        const startY = COL_Y + 8;
        const stopY = layerRect(d.stopLayer).y + LAYER_H * (0.3 + ((d.x * 7) % 1) * 0.5);
        const prog = clamp((flushT - d.delay) * d.speed, 0, 1);
        const y = startY + (stopY - startY) * Math.min(1, prog);
        g.save();
        g.fillStyle = d.hue;
        g.globalAlpha = 0.85;
        g.beginPath();
        g.arc(d.x, y, d.r, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      // 清水滴落
      if (p > 0.55) {
        const dropY = COL_Y + COL_H - 6 + ((t * 90) % 18);
        g.save();
        g.fillStyle = 'rgba(150, 220, 235, 0.85)';
        g.beginPath();
        g.ellipse(COL_X + COL_W / 2, dropY, 4, 6, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }

    // 右侧滤料卡
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '700 11px "Noto Sans SC", sans-serif';
    g.fillStyle = 'rgba(243, 223, 174, 0.85)';
    g.fillText('滤料卡 · 拖到滤柱对应层位', CARD_X, 16);
    g.restore();
    if (phase === 'assemble') {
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
          r: 9,
          shadow: true,
        });
        g.save();
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.font = '800 12px "Noto Sans SC", sans-serif';
        g.fillStyle = '#26332e';
        g.fillText(`${card.role} · ${card.label}`, x + shake + 12, y + 20);
        g.font = '600 10px "Noto Sans SC", sans-serif';
        g.fillStyle = '#5a4a38';
        g.fillText(card.desc, x + shake + 12, y + 38);
        g.restore();
      }
    } else {
      // 净水完成状态提示
      g.save();
      g.textAlign = 'left';
      g.textBaseline = 'top';
      g.font = '700 12px "Noto Sans SC", sans-serif';
      g.fillStyle = phase === 'done' ? '#7dffd8' : '#f3dfae';
      const lines = phase === 'done'
        ? ['✓ 净水达标！', `出水浊度 ${cleanTurb} NTU`, '远优于地表 I 类标准', '朗月湖水波更清冽啦']
        : ['浑水正在穿过滤柱…', '大颗粒 → 粗格栅', '细泥沙 → 石英砂', '异味色素 → 活性炭', '末端把关 → 超滤膜'];
      lines.forEach((ln, i) => g.fillText(ln, CARD_X + 6, 52 + i * 24));
      g.restore();
    }

    particles.draw(g);
    if (lastRating) {
      drawResultOverlay(g, W, H, lastRating, [
        `净水滤柱 ${layers.length} 层全部装对 · 浊度 ${dirtyTurb} → ${cleanTurb} NTU`,
        `失误 ${mistakes} 次 · 提示 ${hintsUsed} 次 · 用时 ${elapsedSec}s`,
      ], '#5eead4');
    }
  }

  // ---------- 交互 ----------
  function slotAt(lx, ly) {
    for (let i = 0; i < slots.length; i += 1) {
      const r = layerRect(i);
      if (inRect(lx, ly, r.x - 4, r.y - 4, r.w + 8, r.h + 8)) return i;
    }
    return -1;
  }

  view.canvas.addEventListener('pointerdown', (e) => {
    if (allDone || phase !== 'assemble') return;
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
        playTone(450, 0.05, 'sine', 0.04);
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

  mainBtn.addEventListener('click', startFlush, { signal });
  hintBtn.addEventListener('click', () => {
    if (allDone) return;
    if (phase !== 'assemble') {
      hintEl.textContent = '净水模拟进行中，稍等片刻即可看到浊度变化。';
      return;
    }
    const card = cards.find((c) => !c.placed);
    if (!card) return;
    const slotIdx = slots.findIndex((s) => s.id === card.id);
    hintsUsed += 1;
    hintFlash = { id: card.id, slot: slotIdx, until: tAcc + 2.8 };
    playTone(620, 0.08, 'triangle', 0.05);
    hintEl.textContent = '💡 已用青绿高亮标出一组正确对应：把高亮滤料卡拖到同色高亮的层位。';
    syncHud();
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (allDone) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      startFlush();
    }
  }, { signal });

  // ---------- 主循环 ----------
  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    tAcc += dt;
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    for (const c of cards) if (c.flash > 0) c.flash = Math.max(0, c.flash - dt);
    for (const s of slots) if (s.pulse > 0) s.pulse = Math.max(0, s.pulse - dt);
    if (phase === 'flush' && !allDone) {
      flushT += dt;
      const p = clamp(flushT / 2.8, 0, 1);
      const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      turbNow = dirtyTurb - (dirtyTurb - cleanTurb) * eased;
      syncHud();
      if (flushT >= 2.9) {
        phase = 'done';
        turbNow = cleanTurb;
        finishAll();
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
