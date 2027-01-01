// 文汇路 · 兽医与动物医院旗舰玩法：《校宠巡诊体检站 · 测温 → 听诊 → 开方》
// ① 拖动额温枪到猫猫耳后按住测温，38.4–38.9°C 时松开；② 听诊器放上胸口，跟随心跳节拍点按 4 次；
// ③ 从药架拖 3 件温和处置到处方单（避开冰镇辣椒酱/冰镇汽水）。
import {
  computeRating,
  createArcadeHud,
  createHiDpiCanvas,
  createParticleSystem,
  playFailTone,
  playHeartbeatSfx,
  playSnapSfx,
  playSuccessChord,
  playTone,
  triggerShake,
} from './core.js';
import { clamp, panel, inRect, drawWrapped, drawResultOverlay, capturePointer, shuffle } from './kit.js';

const W = 560;
const H = 340;
const EAR_ZONE = { x: 292, y: 76, r: 28 };
const CHEST_ZONE = { x: 236, y: 200, r: 48 };
const TRAY = { x: 400, y: 236, w: 148, h: 78 };
const RX_SLOT_X = 30;
const RX_SLOT_YS = [76, 126, 176];
const RX_SLOT_W = 248;
const RX_SLOT_H = 40;
const RX_CARD_X = 314;
const RX_CARD_Y0 = 44;
const RX_CARD_W = 230;
const RX_CARD_H = 42;
const RX_CARD_GAP = 8;

export function renderVetCheckup(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const cfg = game.config || {};
  const tempCfg = cfg.temp || { min: 38.4, max: 38.9, start: 36.2, rate: 0.5 };
  const heartCfg = cfg.heart || { beats: 4, period: 1.1 };
  const rxCfg = cfg.prescription || { good: [], bad: [] };
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'phase', label: '阶段', value: '测温' },
      { id: 'temp', label: '体温', value: '--' },
      { id: 'heart', label: '心音', value: '--' },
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
  ctrlBar.appendChild(hintBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  stageEl.appendChild(hintEl);

  // ---------- 状态 ----------
  let phase = 'temp'; // temp | heart | rx | done
  let temp = tempCfg.start;
  let tool = { x: TRAY.x + TRAY.w / 2, y: TRAY.y + TRAY.h / 2, dragging: false, docked: false };
  let tempOk = false;
  let beatStart = 0;
  let beatIdx = 0;
  let beatHits = 0;
  let beatTaps = [];
  let beatNextSound = 0;
  let beatFlash = null; // { tone, until }
  let heartDoneTimer = 0;
  let rxCards = [];
  let rxSlots = [null, null, null];
  let rxFlash = {};
  let rxWrongSlots = new Set();
  let catMood = 'normal';
  let moodT = 0;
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
  let sparkles = [];

  function calcScore() {
    const timePenalty = elapsedSec > 100 ? Math.min(12, Math.floor((elapsedSec - 100) / 6)) : 0;
    return Math.max(60, Math.min(100, 100 - mistakes * 7 - hintsUsed * 5 - timePenalty));
  }

  function syncHud() {
    const sc = calcScore();
    hud.setStat('phase', phase === 'temp' ? '测温' : phase === 'heart' ? '听诊' : phase === 'rx' ? '开方' : '完成', phase === 'rx' ? 'good' : '');
    hud.setStat('temp', phase === 'temp' ? `${temp.toFixed(1)}°C` : `${temp.toFixed(1)}°C`, tempOk ? 'good' : '');
    if (phase === 'heart') hud.setStat('heart', `${beatHits}/${heartCfg.beats}`, beatHits > 0 ? 'good' : '');
    else if (phase === 'rx' || phase === 'done') hud.setStat('heart', `${beatHits}/${heartCfg.beats}`, beatHits >= 2 ? 'good' : 'warn');
    else hud.setStat('heart', '--', '');
    hud.setStat('score', String(sc), sc >= 92 ? 'good' : sc >= 78 ? '' : 'warn');
  }

  function setupTemp() {
    phase = 'temp';
    temp = tempCfg.start;
    tempOk = false;
    tool = { x: TRAY.x + TRAY.w / 2, y: TRAY.y + TRAY.h / 2, dragging: false, docked: false };
    catMood = 'normal';
    moodT = 0;
    beatHits = 0;
    beatIdx = 0;
    beatTaps = [];
    rxSlots = [null, null, null];
    rxWrongSlots = new Set();
    rxFlash = {};
    const good = (rxCfg.good || []).map((g) => ({ ...g, good: true }));
    const bad = (rxCfg.bad || []).map((b) => ({ ...b, good: false }));
    rxCards = shuffle([...good, ...bad]).map((c, i) => ({
      ...c,
      id: c.id || `rx_${i}`,
      x: RX_CARD_X,
      y: RX_CARD_Y0 + i * (RX_CARD_H + RX_CARD_GAP),
      w: RX_CARD_W,
      h: RX_CARD_H,
    }));
    hintEl.textContent = `① 测温：拖动右下角「额温枪」到猫猫耳后按住不放，体温升到 ${tempCfg.min}–${tempCfg.max}°C 时松开。`;
    syncHud();
  }

  function startHeartPhase() {
    phase = 'heart';
    tempOk = true;
    catMood = 'happy';
    moodT = 0.8;
    tool = { x: TRAY.x + TRAY.w / 2, y: TRAY.y + TRAY.h / 2, dragging: false, docked: false };
    beatStart = 0;
    beatIdx = 0;
    beatHits = 0;
    beatTaps = [];
    beatNextSound = 0;
    beatFlash = null;
    heartDoneTimer = 0;
    playSnapSfx(true);
    particles.emit(EAR_ZONE.x, EAR_ZONE.y, { count: 16, color: '#f4b942', speed: 90, size: 2.8, life: 0.7, gravity: 30, shape: 'star' });
    hintEl.textContent = `② 听诊：把「听诊器」拖到猫猫胸口，听到「噗通」节拍时按空格（或点击画布）跟着点按 ${heartCfg.beats} 次。`;
    syncHud();
  }

  function startRxPhase() {
    phase = 'rx';
    tool.docked = false;
    catMood = 'happy';
    hintEl.textContent = '③ 开方：从右侧药架点选 3 件温和处置放到处方单（点击处方槽可取回，避开冰镇辣椒酱/冰镇汽水）。';
    syncHud();
  }

  function pickRxCard(card) {
    if (phase !== 'rx' || allDone) return;
    if (!card) return;
    if (!card.good) {
      mistakes += 1;
      rxFlash[card.id] = 0.5;
      shakeT = 0.3;
      catMood = 'annoyed';
      moodT = 0.6;
      playFailTone();
      hintEl.textContent = `「${card.label}」太刺激啦，小猫肠胃受不了，换温和处置！`;
      syncHud();
      return;
    }
    const idx = rxSlots.indexOf(card.id);
    if (idx >= 0) {
      rxSlots[idx] = null;
      rxWrongSlots.clear();
      playTone(340, 0.06, 'sine', 0.04);
      hintEl.textContent = `已取回「${card.label}」。`;
      syncHud();
      return;
    }
    const empty = rxSlots.indexOf(null);
    if (empty < 0) {
      hintEl.textContent = '处方单已满 3 项，点击处方槽可取回重选。';
      return;
    }
    rxSlots[empty] = card.id;
    rxWrongSlots.clear();
    playTone(520 + empty * 70, 0.07, 'triangle', 0.06);
    hintEl.textContent = `已开具「${card.label}」（${rxSlots.filter(Boolean).length}/3）。`;
    syncHud();
    if (rxSlots.every(Boolean)) {
      const allGood = rxSlots.every((id) => rxCards.find((c) => c.id === id)?.good);
      if (allGood) finishAll();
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
    catMood = 'happy';
    hintEl.textContent = cfg.successNote || '体检报告全绿通过！';
    playSuccessChord();
    particles.emit(236, 150, { count: 30, color: '#f4b942', speed: 130, size: 3, life: 0.9, gravity: 40, shape: 'star' });
    finish({
      score: rating.score,
      grade: rating.grade,
      note: `校宠巡诊体检评级 ${rating.grade}（${rating.score}分）：体温 ${temp.toFixed(1)}°C · 心音命中 ${beatHits}/${heartCfg.beats} · 处方 3 件 · 失误 ${mistakes} 次`,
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
    sparkles = Array.from({ length: 10 }, () => ({ x: 30 + Math.random() * 500, y: 30 + Math.random() * 280, p: Math.random() * 6, s: 1 + Math.random() * 1.5 }));
    setupTemp();
    resetRun?.();
  }

  // ---------- 绘制 ----------
  function drawBackground(g) {
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#173339');
    grad.addColorStop(0.55, '#1f4a44');
    grad.addColorStop(1, '#1c3f3a');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    g.save();
    g.globalAlpha = 0.25;
    g.fillStyle = '#f6e7a8';
    for (const sp of sparkles) {
      g.beginPath();
      g.arc(sp.x, sp.y, sp.s * (0.6 + 0.4 * Math.sin(tAcc * 1.6 + sp.p)), 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  function drawCat(g, t) {
    const cx = 236;
    const bob = Math.sin(t * 2.2) * 2;
    const moodOff = catMood === 'annoyed' && moodT > 0 ? Math.sin(t * 60) * 3 * (moodT / 0.6) : 0;
    g.save();
    g.translate(cx + moodOff, bob);
    // 尾巴
    g.strokeStyle = '#e8a65a';
    g.lineWidth = 12;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(66, 168);
    g.quadraticCurveTo(140, 176 + Math.sin(t * 3) * 8, 136, 120);
    g.stroke();
    // 身体
    g.fillStyle = '#f2b96a';
    g.beginPath();
    g.ellipse(0, 190, 88, 58, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fbe3bd';
    g.beginPath();
    g.ellipse(0, 204, 54, 38, 0, 0, Math.PI * 2);
    g.fill();
    // 前爪
    g.fillStyle = '#f2b96a';
    g.beginPath();
    g.ellipse(-34, 240, 20, 11, 0, 0, Math.PI * 2);
    g.ellipse(34, 240, 20, 11, 0, 0, Math.PI * 2);
    g.fill();
    // 头
    g.fillStyle = '#f2b96a';
    g.beginPath();
    g.arc(0, 110, 50, 0, Math.PI * 2);
    g.fill();
    // 耳朵
    g.beginPath();
    g.moveTo(-44, 82); g.lineTo(-34, 42); g.lineTo(-8, 66); g.closePath();
    g.moveTo(44, 82); g.lineTo(34, 42); g.lineTo(8, 66); g.closePath();
    g.fill();
    g.fillStyle = '#f8c9c0';
    g.beginPath();
    g.moveTo(-36, 78); g.lineTo(-31, 54); g.lineTo(-16, 68); g.closePath();
    g.moveTo(36, 78); g.lineTo(31, 54); g.lineTo(16, 68); g.closePath();
    g.fill();
    // 脸
    g.fillStyle = '#fbe3bd';
    g.beginPath();
    g.ellipse(0, 124, 30, 22, 0, 0, Math.PI * 2);
    g.fill();
    // 眼睛
    const happy = catMood === 'happy';
    const annoyed = catMood === 'annoyed' && moodT > 0;
    g.strokeStyle = '#3a2a20';
    g.lineWidth = 3.5;
    g.lineCap = 'round';
    if (happy) {
      g.beginPath();
      g.arc(-19, 108, 9, Math.PI * 1.1, Math.PI * 1.9);
      g.arc(19, 108, 9, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
    } else if (annoyed) {
      g.beginPath();
      g.moveTo(-27, 104); g.lineTo(-12, 110);
      g.moveTo(27, 104); g.lineTo(12, 110);
      g.stroke();
    } else {
      g.fillStyle = '#3a2a20';
      g.beginPath();
      g.ellipse(-19, 108, 5.5, 7, 0, 0, Math.PI * 2);
      g.ellipse(19, 108, 5.5, 7, 0, 0, Math.PI * 2);
      g.fill();
    }
    // 鼻子 & 嘴
    g.fillStyle = '#d97a6a';
    g.beginPath();
    g.moveTo(-5, 121); g.lineTo(5, 121); g.lineTo(0, 127); g.closePath();
    g.fill();
    g.strokeStyle = '#7a5a44';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(-6, 130, 6, 0.1, Math.PI - 0.4);
    g.arc(6, 130, 6, 0.4, Math.PI - 0.1);
    g.stroke();
    // 胡须
    g.strokeStyle = 'rgba(90, 70, 50, 0.65)';
    g.lineWidth = 1.5;
    for (const s of [-1, 1]) {
      for (let k = -1; k <= 1; k += 1) {
        g.beginPath();
        g.moveTo(s * 28, 124 + k * 4);
        g.lineTo(s * 58, 118 + k * 9);
        g.stroke();
      }
    }
    g.restore();
  }

  function drawZones(g, t) {
    if (phase === 'temp') {
      g.save();
      g.strokeStyle = `rgba(246, 213, 122, ${0.55 + 0.3 * Math.sin(t * 4)})`;
      g.lineWidth = 2.4;
      g.setLineDash([5, 4]);
      g.beginPath();
      g.arc(EAR_ZONE.x, EAR_ZONE.y, EAR_ZONE.r, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.font = '700 10.5px "Noto Sans SC", sans-serif';
      g.fillStyle = '#ffe9a6';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('耳后测温点', EAR_ZONE.x + 6, EAR_ZONE.y - 38);
      g.restore();
    } else if (phase === 'heart' && !tool.docked) {
      g.save();
      g.strokeStyle = `rgba(246, 213, 122, ${0.55 + 0.3 * Math.sin(t * 4)})`;
      g.lineWidth = 2.4;
      g.setLineDash([5, 4]);
      g.beginPath();
      g.arc(CHEST_ZONE.x, CHEST_ZONE.y, CHEST_ZONE.r, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.font = '700 10.5px "Noto Sans SC", sans-serif';
      g.fillStyle = '#ffe9a6';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('胸口听诊点', CHEST_ZONE.x, CHEST_ZONE.y - CHEST_ZONE.r - 14);
      g.restore();
    }
  }

  function drawTool(g, t) {
    if (phase === 'rx' || phase === 'done') return;
    // 托盘
    panel(g, TRAY.x, TRAY.y, TRAY.w, TRAY.h, { fill: 'rgba(251, 245, 230, 0.95)', stroke: 'rgba(246, 213, 122, 0.6)', r: 10, shadow: true });
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '22px "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    g.fillText(phase === 'temp' ? '🌡️' : '🩺', TRAY.x + TRAY.w / 2, TRAY.y + 26);
    g.font = '700 11px "Noto Sans SC", sans-serif';
    g.fillStyle = '#5b3a16';
    g.fillText(phase === 'temp' ? '额温枪（拖到耳后按住）' : '听诊器（拖到胸口）', TRAY.x + TRAY.w / 2, TRAY.y + 56);
    g.restore();
    if (tool.dragging || tool.docked) {
      const tx = tool.docked ? CHEST_ZONE.x : tool.x;
      const ty = tool.docked ? CHEST_ZONE.y : tool.y;
      g.save();
      g.fillStyle = 'rgba(255, 246, 214, 0.95)';
      g.strokeStyle = '#d99a2b';
      g.lineWidth = 2.4;
      g.beginPath();
      g.arc(tx, ty, 22, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.font = '22px "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(phase === 'temp' ? '🌡️' : '🩺', tx, ty + 1);
      g.restore();
    }
  }

  function drawTempInfo(g, t) {
    // 左上体温读数
    panel(g, 16, 16, 180, 84, { fill: 'rgba(12, 30, 28, 0.72)', stroke: 'rgba(246, 213, 122, 0.4)', r: 12 });
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '700 11px "Noto Sans SC", sans-serif';
    g.fillStyle = '#f3dfae';
    g.fillText('猫猫正常 38.4–38.9°C', 28, 34);
    g.font = '800 26px "Noto Sans SC", sans-serif';
    const inBand = temp >= tempCfg.min && temp <= tempCfg.max;
    g.fillStyle = temp > tempCfg.max ? '#ff9c86' : inBand ? '#7dffd8' : '#fbf4e2';
    g.fillText(`${temp.toFixed(1)}°C`, 28, 64);
    g.font = '600 10.5px "Noto Sans SC", sans-serif';
    g.fillStyle = '#cfe6da';
    g.fillText(phase === 'temp' ? (inBand ? '正好！松开额温枪完成测温' : '按住不放升温中…') : '✓ 体温已记录', 28, 88);
    g.restore();
  }

  function drawHeartBeat(g, t) {
    if (!tool.docked || phase !== 'heart') return;
    if (beatStart <= 0) return;
    const period = heartCfg.period;
    // 当前正在逼近的节拍
    let idx = Math.floor((t - beatStart) / period);
    idx = Math.max(0, Math.min(heartCfg.beats - 1, idx));
    const beatTime = beatStart + idx * period;
    const remain = beatTime - t;
    const p = clamp(1 - remain / 0.7, 0, 1);
    g.save();
    g.strokeStyle = `rgba(125, 255, 216, ${0.35 + 0.55 * p})`;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(CHEST_ZONE.x, CHEST_ZONE.y, 62 - 22 * p, 0, Math.PI * 2);
    g.stroke();
    g.font = '20px "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('💓', CHEST_ZONE.x, CHEST_ZONE.y);
    g.restore();
    if (beatFlash && beatFlash.until > t) {
      g.save();
      g.font = '800 14px "Noto Sans SC", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = beatFlash.tone === 'good' ? '#ffe08a' : '#ff9c86';
      g.fillText(beatFlash.tone === 'good' ? '✓ 节拍命中！' : '节拍没跟上…', CHEST_ZONE.x, CHEST_ZONE.y - 70);
      g.restore();
    }
  }

  function drawRx(g, t) {
    // 处方单
    panel(g, 14, 16, 280, 308, { fill: 'rgba(251, 245, 230, 0.96)', stroke: 'rgba(31, 94, 83, 0.3)', r: 12, shadow: true });
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '800 14px "Noto Serif SC", "Noto Sans SC", serif';
    g.fillStyle = '#5b3a16';
    g.fillText('校宠处方单', 30, 40);
    g.font = '600 10.5px "Noto Sans SC", sans-serif';
    g.fillStyle = '#7a6a50';
    g.fillText('体温 38.6°C · 心音 148 bpm · 请开具 3 项温和处置', 30, 58);
    g.restore();
    const shake = shakeT > 0 ? Math.sin(t * 70) * 3 * (shakeT / 0.3) : 0;
    for (let i = 0; i < 3; i += 1) {
      const id = rxSlots[i];
      const card = id ? rxCards.find((c) => c.id === id) : null;
      const y = RX_SLOT_YS[i];
      panel(g, RX_SLOT_X + shake, y, RX_SLOT_W, RX_SLOT_H, {
        fill: card ? '#fff0c8' : 'rgba(20, 40, 36, 0.07)',
        stroke: card ? '#d99a2b' : 'rgba(31, 94, 83, 0.35)',
        lineWidth: card ? 2 : 1.4,
        r: 9,
        dash: card ? null : [5, 4],
        shadow: false,
      });
      g.save();
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '700 12px "Noto Sans SC", sans-serif';
      g.fillStyle = card ? '#5b3a16' : 'rgba(31, 94, 83, 0.6)';
      g.fillText(card ? `${i + 1}. ${card.label}` : `${i + 1}. 点击右侧药架选择温和处置`, RX_SLOT_X + 12 + shake, y + RX_SLOT_H / 2 + 0.5);
      if (card) {
        g.font = '600 10px "Noto Sans SC", sans-serif';
        g.fillStyle = 'rgba(90, 70, 40, 0.7)';
        g.textAlign = 'right';
        g.fillText('点击取回', RX_SLOT_X + RX_SLOT_W - 10, y + RX_SLOT_H / 2 + 0.5);
      }
      g.restore();
    }
    // 小提示
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '600 11px "Noto Sans SC", sans-serif';
    g.fillStyle = '#7a6a50';
    g.fillText('💡 温和处方：补充营养 + 保暖日光 + 清洁饮水', 30, 250);
    g.fillText('  冰镇辣椒酱、冰镇汽水会刺激小猫肠胃哦', 30, 270);
    g.restore();
    // 药架
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = '700 12px "Noto Sans SC", sans-serif';
    g.fillStyle = '#f3dfae';
    g.fillText('药架 · 点击放入处方单', RX_CARD_X, 26);
    g.restore();
    rxCards.forEach((card) => {
      const flash = (rxFlash[card.id] || 0) > 0;
      const sel = rxSlots.includes(card.id);
      panel(g, card.x, card.y, card.w, card.h, {
        fill: flash ? '#f6c6bd' : sel ? '#fff0c8' : '#fbf5e6',
        stroke: flash ? '#c4573f' : sel ? '#d99a2b' : 'rgba(246, 213, 122, 0.55)',
        lineWidth: sel || flash ? 2 : 1.3,
        r: 9,
        shadow: true,
      });
      g.save();
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '700 12px "Noto Sans SC", sans-serif';
      g.fillStyle = card.good ? '#26332e' : '#a84232';
      g.fillText(`${sel ? '✓ ' : ''}${card.label}`, card.x + 12, card.y + card.h / 2 + 0.5);
      g.restore();
    });
  }

  function render() {
    const g = view.ctx;
    g.clearRect(0, 0, W, H);
    drawBackground(g);
    if (phase === 'rx' || phase === 'done') {
      drawRx(g, tAcc);
      // 右下角小猫头像
      g.save();
      g.globalAlpha = 0.9;
      g.translate(0, 0);
      g.restore();
    } else {
      drawCat(g, tAcc);
      drawZones(g, tAcc);
      drawTempInfo(g, tAcc);
      drawHeartBeat(g, tAcc);
      drawTool(g, tAcc);
      if (phase === 'heart') {
        g.save();
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.font = '700 11px "Noto Sans SC", sans-serif';
        g.fillStyle = '#f3dfae';
        g.fillText(`心音节拍：${beatHits}/${heartCfg.beats} 次命中`, 28, 122);
        g.fillStyle = '#cfe6da';
        g.fillText(tool.docked ? '听到「噗通」就按 空格 / 点击画布' : '先把听诊器拖到胸口', 28, 142);
        g.restore();
      }
    }
    particles.draw(g);
    if (lastRating) {
      drawResultOverlay(g, W, H, lastRating, [
        `校宠巡诊体检 ${lastRating.label} · 体温 ${temp.toFixed(1)}°C · 心音命中 ${beatHits}/${heartCfg.beats}`,
        `处方 3 件 · 失误 ${mistakes} 次 · 用时 ${elapsedSec}s`,
      ], '#f4b942');
    }
  }

  // ---------- 交互 ----------
  function tapBeat() {
    if (phase !== 'heart' || !tool.docked || allDone) return;
    beatTaps.push(tAcc);
    playTone(520, 0.05, 'sine', 0.04);
    gTapRipple = 0.25;
  }
  let gTapRipple = 0;

  view.canvas.addEventListener('pointerdown', (e) => {
    if (allDone) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    if (phase === 'rx') {
      for (let i = 0; i < 3; i += 1) {
        if (inRect(lx, ly, RX_SLOT_X, RX_SLOT_YS[i], RX_SLOT_W, RX_SLOT_H) && rxSlots[i]) {
          const card = rxCards.find((c) => c.id === rxSlots[i]);
          if (card) pickRxCard(card);
          return;
        }
      }
      for (const card of rxCards) {
        if (inRect(lx, ly, card.x, card.y, card.w, card.h)) {
          pickRxCard(card);
          return;
        }
      }
      return;
    }
    if (phase === 'heart' && tool.docked) {
      tapBeat();
      return;
    }
    if (inRect(lx, ly, TRAY.x, TRAY.y, TRAY.w, TRAY.h) || (tool.dragging)) {
      tool.dragging = true;
      tool.x = lx;
      tool.y = ly;
      capturePointer(view.canvas, e);
    }
  }, { signal });

  view.canvas.addEventListener('pointermove', (e) => {
    if (!tool.dragging) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    tool.x = lx;
    tool.y = ly;
  }, { signal });

  view.canvas.addEventListener('pointerup', (e) => {
    if (!tool.dragging) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    tool.x = lx;
    tool.y = ly;
    tool.dragging = false;
    if (phase === 'temp') {
      const nearEar = Math.hypot(lx - EAR_ZONE.x, ly - EAR_ZONE.y) < EAR_ZONE.r + 12;
      if (nearEar && temp >= tempCfg.min && temp <= tempCfg.max) {
        startHeartPhase();
      } else if (nearEar && temp > tempCfg.max) {
        // 超温在 tick 中处理
      } else {
        if (temp > tempCfg.start + 0.05) {
          hintEl.textContent = `体温才 ${temp.toFixed(1)}°C，还没到正常区间（${tempCfg.min}–${tempCfg.max}°C），重新按住测温。`;
        }
        temp = tempCfg.start;
        tool.x = TRAY.x + TRAY.w / 2;
        tool.y = TRAY.y + TRAY.h / 2;
        syncHud();
      }
    } else if (phase === 'heart') {
      const nearChest = Math.hypot(lx - CHEST_ZONE.x, ly - CHEST_ZONE.y) < CHEST_ZONE.r + 8;
      if (nearChest && !tool.docked) {
        tool.docked = true;
        tool.x = CHEST_ZONE.x;
        tool.y = CHEST_ZONE.y;
        beatStart = tAcc + 1.15;
        beatIdx = 0;
        beatHits = 0;
        beatTaps = [];
        beatNextSound = 0;
        hintEl.textContent = '听诊器已放好——听到「噗通」节拍时按空格或点击画布！';
      } else if (!nearChest) {
        tool.x = TRAY.x + TRAY.w / 2;
        tool.y = TRAY.y + TRAY.h / 2;
        hintEl.textContent = '把听诊器拖到胸口发光圆圈处再松手。';
      }
    }
  }, { signal });

  view.canvas.addEventListener('pointercancel', () => { tool.dragging = false; }, { signal });

  hintBtn.addEventListener('click', () => {
    if (allDone) return;
    hintsUsed += 1;
    if (phase === 'temp') hintEl.textContent = `💡 拖额温枪到耳后按住，读数到 ${tempCfg.min}–${tempCfg.max}°C 时立刻松手。`;
    else if (phase === 'heart') hintEl.textContent = '💡 听诊器放上胸口后，看到青绿光圈缩到最小时按空格/点击画布，共 4 拍。';
    else hintEl.textContent = '💡 选冻干小鱼干、暖晒日光、清洁饮水三样，避开冰镇辣椒酱和冰镇汽水。';
    syncHud();
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (allDone) return;
    if (e.code === 'Space' && phase === 'heart') {
      e.preventDefault();
      tapBeat();
    }
  }, { signal });

  // ---------- 主循环 ----------
  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    tAcc += dt;
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    if (moodT > 0) moodT = Math.max(0, moodT - dt);
    if (gTapRipple > 0) gTapRipple = Math.max(0, gTapRipple - dt);
    for (const k of Object.keys(rxFlash)) {
      rxFlash[k] = Math.max(0, rxFlash[k] - dt);
      if (rxFlash[k] <= 0) delete rxFlash[k];
    }
    if (phase === 'temp' && tool.dragging && !allDone) {
      const onEar = Math.hypot(tool.x - EAR_ZONE.x, tool.y - EAR_ZONE.y) < EAR_ZONE.r + 12;
      if (onEar) {
        temp = Math.min(tempCfg.max + 1.0, temp + tempCfg.rate * dt);
        syncHud();
        if (temp > tempCfg.max + 0.05) {
          mistakes += 1;
          catMood = 'annoyed';
          moodT = 0.6;
          shakeT = 0.3;
          playFailTone();
          hintEl.textContent = '🌡 太烫啦！猫猫扭头躲开了——重新按住额温枪，到 38.4–38.9°C 就松开。';
          temp = tempCfg.start;
          tool.dragging = false;
          tool.x = TRAY.x + TRAY.w / 2;
          tool.y = TRAY.y + TRAY.h / 2;
          syncHud();
        }
      }
    }
    if (phase === 'heart' && tool.docked && !allDone && beatStart > 0) {
      const period = heartCfg.period;
      // 节拍提示音
      while (beatNextSound < heartCfg.beats && tAcc >= beatStart + beatNextSound * period) {
        playHeartbeatSfx(false);
        beatNextSound += 1;
      }
      // 判定已过窗的节拍
      while (beatIdx < heartCfg.beats && tAcc >= beatStart + beatIdx * period + 0.26) {
        const bt = beatStart + beatIdx * period;
        const hit = beatTaps.some((tp) => Math.abs(tp - bt) <= 0.25);
        if (hit) {
          beatHits += 1;
          beatFlash = { tone: 'good', until: tAcc + 0.35 };
          playSnapSfx(true);
          particles.emit(CHEST_ZONE.x, CHEST_ZONE.y, { count: 8, color: '#7dffd8', speed: 60, size: 2.2, life: 0.4, gravity: 20, shape: 'star' });
        } else {
          mistakes += 1;
          beatFlash = { tone: 'bad', until: tAcc + 0.35 };
        }
        beatIdx += 1;
        syncHud();
      }
      if (beatIdx >= heartCfg.beats && heartDoneTimer <= 0) {
        heartDoneTimer = 0.7;
        hintEl.textContent = `听诊完成：心音节拍命中 ${beatHits}/${heartCfg.beats} 次，准备开处方…`;
      }
      if (heartDoneTimer > 0) {
        heartDoneTimer -= dt;
        if (heartDoneTimer <= 0) startRxPhase();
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
