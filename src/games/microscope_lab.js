// 文汇路 · 生物科学与技术学院交互玩法：《显微载物台·活菌搜寻与调焦》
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

const W = 560;
const H = 304;
const EYE_X = 196;
const EYE_Y = 152;
const EYE_R = 132;
const SLIDE_W = 680;
const SLIDE_H = 440;
const SHARP_THRESHOLD = 86;

const TARGET_SPECS = [
  { id: 'bifido', name: '双歧杆菌群', band: '浅层', color: '#4ef2c2', zBase: 30, kind: 'rod' },
  { id: 'lacto', name: '乳酸链球菌', band: '中层', color: '#ffd166', zBase: 60, kind: 'chain' },
  { id: 'yeast', name: '出芽酵母菌', band: '深层', color: '#d896ff', zBase: 84, kind: 'yeast' },
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function renderMicroscopeLab(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'found', label: '标定菌株', value: '0/3' },
      { id: 'sharp', label: '视野清晰度', value: '36%' },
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

  const mkSlider = (labelText, min, max, step, initVal) => {
    const wrap = document.createElement('label');
    wrap.className = '显微旋钮组';
    const sp = document.createElement('span');
    sp.textContent = labelText;
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(initVal);
    wrap.append(sp, inp);
    return { wrap, inp };
  };

  const coarseCtrl = mkSlider('粗准焦', 0, 100, 2, 50);
  const fineCtrl = mkSlider('细准焦', -10, 10, 0.5, 0);

  const captureBtn = document.createElement('button');
  captureBtn.type = 'button';
  captureBtn.className = '互动主钮';
  captureBtn.textContent = '标定采样 [空格]';

  ctrlBar.append(coarseCtrl.wrap, fineCtrl.wrap, captureBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  hintEl.textContent = '拖拽圆形目镜或按 WASD 移动载物台寻菌，调准粗/细准焦令清晰度 ≥ 86% 后点菌株或按空格标定！';
  stageEl.appendChild(hintEl);

  // ---------- 状态 ----------
  let stageX = SLIDE_W / 2;
  let stageY = SLIDE_H / 2;
  let coarse = 50;
  let fine = 0;
  let targets = [];
  let microbes = [];
  let capturedCount = 0;
  let wrongCaptures = 0;
  let done = false;
  let startedAt = Date.now();
  let elapsedSec = 0;
  let flashAlpha = 0;
  let dragging = false;
  let dragStart = null;
  let dragMoved = false;
  let heldKeys = new Set();
  let resultData = null;
  let rafId = 0;
  let lastTs = performance.now();

  const currentFocus = () => clamp(coarse + fine, 0, 100);

  function sharpnessFor(z) {
    const d = Math.abs(currentFocus() - z);
    return clamp(Math.round(100 * Math.exp(-(d * d) / 280)), 8, 100);
  }

  function spawnSlideWorld() {
    const quadrants = [
      { xMin: 120, xMax: 270, yMin: 100, yMax: 200 },
      { xMin: 410, xMax: 560, yMin: 110, yMax: 210 },
      { xMin: 220, xMax: 470, yMin: 275, yMax: 355 },
    ];
    for (let i = quadrants.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [quadrants[i], quadrants[j]] = [quadrants[j], quadrants[i]];
    }
    targets = TARGET_SPECS.map((spec, idx) => {
      const q = quadrants[idx];
      return {
        ...spec,
        x: q.xMin + Math.random() * (q.xMax - q.xMin),
        y: q.yMin + Math.random() * (q.yMax - q.yMin),
        z: clamp(spec.zBase + Math.round(Math.random() * 8 - 4), 16, 92),
        captured: false,
        phase: Math.random() * Math.PI * 2,
      };
    });

    microbes = Array.from({ length: 18 }, (_, i) => ({
      x: 70 + Math.random() * (SLIDE_W - 140),
      y: 70 + Math.random() * (SLIDE_H - 140),
      vx: (Math.random() - 0.5) * 26,
      vy: (Math.random() - 0.5) * 20,
      z: 16 + ((i * 19) % 76),
      size: 6 + Math.random() * 7,
      rot: Math.random() * Math.PI * 2,
      kind: i % 3,
    }));
  }

  function findNearestTargetInView() {
    let best = null;
    let bestDist = Infinity;
    for (const t of targets) {
      if (t.captured) continue;
      const sx = EYE_X + (t.x - stageX);
      const sy = EYE_Y + (t.y - stageY);
      const d = Math.hypot(sx - EYE_X, sy - EYE_Y);
      if (d <= EYE_R - 14 && d < bestDist) {
        bestDist = d;
        best = { target: t, sx, sy, dist: d, sharp: sharpnessFor(t.z) };
      }
    }
    return best;
  }

  function calcLiveScore() {
    const over = Math.max(0, elapsedSec - 38);
    const timePen = Math.min(22, Math.floor(over / 2.5));
    return clamp(100 - timePen - wrongCaptures * 3, 64, 100);
  }

  function syncHud() {
    const inView = findNearestTargetInView();
    const sharpVal = inView ? inView.sharp : sharpnessFor(50);
    hud.setStat('found', `${capturedCount}/3`, capturedCount >= 3 ? 'good' : '');
    hud.setStat('sharp', `${sharpVal}%`, inView && sharpVal >= SHARP_THRESHOLD ? 'good' : '');
    hud.setStat('time', `${elapsedSec}s`, elapsedSec > 55 ? 'warn' : '');
    hud.setStat('score', String(calcLiveScore()), calcLiveScore() >= 90 ? 'good' : '');
  }

  function tryCapture(clickTarget = null) {
    if (done) return;
    const candidate = clickTarget || findNearestTargetInView();
    if (!candidate) {
      playTone(220, 0.09, 'triangle', 0.05);
      particles.emitText(EYE_X, EYE_Y - 10, '视野内无待采菌株，拖移载物台搜寻', { color: '#9ad0ff', size: 12, life: 0.75 });
      return;
    }
    const { target, sx, sy, sharp } = candidate;
    if (sharp < SHARP_THRESHOLD) {
      wrongCaptures += 1;
      playFailTone();
      triggerShake(shell, 3, 130);
      const dirHint = currentFocus() < target.z ? '焦距偏浅，调大粗/细准焦' : '焦距偏深，调小粗/细准焦';
      particles.emitText(EYE_X, EYE_Y - 12, `清晰度 ${sharp}% 不足 · ${dirHint}`, { color: '#ffb347', size: 12.5, life: 0.9 });
      hintEl.textContent = `当前清晰度 ${sharp}%（需 ≥ ${SHARP_THRESHOLD}%）：${dirHint}！`;
      syncHud();
      return;
    }

    target.captured = true;
    capturedCount += 1;
    flashAlpha = 0.85;
    playSnapSfx(true);
    particles.emit(sx, sy, {
      count: 18,
      color: target.color,
      speed: 110,
      size: 4.2,
      life: 0.55,
      gravity: 40,
      shape: 'star',
    });
    particles.emitText(sx, sy - 18, `✓ ${target.name}已标定`, { color: target.color, size: 13.5, life: 0.85 });
    hintEl.textContent = capturedCount < 3
      ? `成功标定「${target.name}」（${capturedCount}/3）！参考右侧载物台雷达继续搜寻下一株。`
      : '3 株目标菌落全部清晰成像并标定完成！';

    if (capturedCount >= 3) {
      done = true;
      const finalScore = calcLiveScore();
      const rating = computeRating(finalScore);
      resultData = { rating };
      playSuccessChord();
      finish({
        score: rating.score,
        grade: rating.grade,
        note: `显微活菌标定评级 ${rating.grade}（${rating.score}分）：3 株目标全检，用时 ${elapsedSec}s`,
      });
    }
    syncHud();
  }

  function drawColony(g, t, sx, sy, nowSec) {
    const d = Math.abs(currentFocus() - t.z);
    const blurNorm = clamp(d / 28, 0, 1);
    const sharp = sharpnessFor(t.z);
    const swayX = Math.sin(nowSec * 1.8 + t.phase) * 2.2;
    const swayY = Math.cos(nowSec * 1.4 + t.phase) * 1.8;
    const x = sx + swayX;
    const y = sy + swayY;

    g.save();
    g.translate(x, y);

    if (blurNorm > 0.2) {
      const rHalo = 16 + blurNorm * 22;
      const grad = g.createRadialGradient(0, 0, 2, 0, 0, rHalo);
      grad.addColorStop(0, t.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.45 * (1 - blurNorm * 0.55);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, rHalo, 0, Math.PI * 2);
      g.fill();
    }

    const coreAlpha = clamp(1 - blurNorm * 0.78, 0.16, 1);
    g.globalAlpha = coreAlpha;
    g.fillStyle = t.color;
    g.strokeStyle = '#ffffff';
    g.lineWidth = sharp >= SHARP_THRESHOLD ? 1.5 : 0.7;

    if (t.kind === 'rod') {
      // 双歧杆菌 Y 形分支杆簇
      const angles = [-0.6, 0.55, 2.2, -2.1];
      for (const a of angles) {
        g.save();
        g.rotate(a);
        g.beginPath();
        g.roundRect(-3, -15, 6, 17, 3);
        g.fill();
        if (sharp >= 75) g.stroke();
        g.restore();
      }
      g.beginPath();
      g.arc(0, 0, 4.5, 0, Math.PI * 2);
      g.fill();
    } else if (t.kind === 'chain') {
      // 乳酸链球菌 珠串形
      for (let i = -2; i <= 2; i += 1) {
        const cx = i * 8.5;
        const cy = Math.sin(i * 1.1 + nowSec * 2) * 3.5;
        g.beginPath();
        g.arc(cx, cy, 4.6, 0, Math.PI * 2);
        g.fill();
        if (sharp >= 75) g.stroke();
      }
    } else {
      // 出芽酵母 大小椭球出芽体
      g.beginPath();
      g.ellipse(-4, 2, 10, 7.5, 0.25, 0, Math.PI * 2);
      g.fill();
      if (sharp >= 75) g.stroke();
      g.beginPath();
      g.ellipse(8, -5, 5.5, 4.5, -0.3, 0, Math.PI * 2);
      g.fill();
      if (sharp >= 75) g.stroke();
      if (sharp >= 82) {
        g.fillStyle = 'rgba(255,255,255,0.65)';
        g.beginPath();
        g.arc(-5, 1, 2.6, 0, Math.PI * 2);
        g.fill();
      }
    }

    // 清晰且未标定时出现细青瓷准星环
    if (!t.captured && sharp >= 82) {
      g.globalAlpha = 0.85;
      g.strokeStyle = sharp >= SHARP_THRESHOLD ? '#4ef2c2' : '#ffd166';
      g.lineWidth = 1.6;
      g.setLineDash([4, 3]);
      g.beginPath();
      g.arc(0, 0, 23 + Math.sin(nowSec * 5) * 1.5, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    } else if (t.captured) {
      g.globalAlpha = 0.9;
      g.strokeStyle = '#4ef2c2';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, 20, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
  }

  function update(dt) {
    particles.update(dt);
    flashAlpha = Math.max(0, flashAlpha - dt * 3.6);
    if (!done) {
      elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
      const speed = 155;
      let dx = 0;
      let dy = 0;
      if (heldKeys.has('ArrowLeft') || heldKeys.has('KeyA')) dx -= 1;
      if (heldKeys.has('ArrowRight') || heldKeys.has('KeyD')) dx += 1;
      if (heldKeys.has('ArrowUp') || heldKeys.has('KeyW')) dy -= 1;
      if (heldKeys.has('ArrowDown') || heldKeys.has('KeyS')) dy += 1;
      if (dx || dy) {
        const len = Math.hypot(dx, dy);
        stageX = clamp(stageX + (dx / len) * speed * dt, 90, SLIDE_W - 90);
        stageY = clamp(stageY + (dy / len) * speed * dt, 90, SLIDE_H - 90);
      }
    }

    for (const m of microbes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.rot += 0.4 * dt;
      if (m.x < 40 || m.x > SLIDE_W - 40) m.vx *= -1;
      if (m.y < 40 || m.y > SLIDE_H - 40) m.vy *= -1;
    }
    syncHud();
  }

  function render(nowSec) {
    const g = view.ctx;
    // 1) 实验室暗面板
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0c1618');
    bg.addColorStop(1, '#142428');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // 2) 圆形目镜内部（带 clip，恢复后重新 beginPath）
    g.save();
    g.beginPath();
    g.arc(EYE_X, EYE_Y, EYE_R, 0, Math.PI * 2);
    g.clip();

    const optBg = g.createRadialGradient(EYE_X, EYE_Y, 12, EYE_X, EYE_Y, EYE_R);
    optBg.addColorStop(0, '#1e3c3c');
    optBg.addColorStop(0.72, '#13282a');
    optBg.addColorStop(1, '#081214');
    g.fillStyle = optBg;
    g.fillRect(EYE_X - EYE_R, EYE_Y - EYE_R, EYE_R * 2, EYE_R * 2);

    // 玻片参考网格（随载物台平滑平移）
    g.strokeStyle = 'rgba(130, 225, 210, 0.08)';
    g.lineWidth = 1;
    const step = 44;
    const offX = ((-stageX % step) + step) % step;
    const offY = ((-stageY % step) + step) % step;
    g.beginPath();
    for (let x = EYE_X - EYE_R + offX; x <= EYE_X + EYE_R; x += step) {
      g.moveTo(x, EYE_Y - EYE_R);
      g.lineTo(x, EYE_Y + EYE_R);
    }
    for (let y = EYE_Y - EYE_R + offY; y <= EYE_Y + EYE_R; y += step) {
      g.moveTo(EYE_X - EYE_R, y);
      g.lineTo(EYE_X + EYE_R, y);
    }
    g.stroke();

    // 游动背景微生物
    const f = currentFocus();
    for (const m of microbes) {
      const sx = EYE_X + (m.x - stageX);
      const sy = EYE_Y + (m.y - stageY);
      if (Math.hypot(sx - EYE_X, sy - EYE_Y) > EYE_R + 24) continue;
      const bd = clamp(Math.abs(f - m.z) / 26, 0, 1);
      g.save();
      g.translate(sx, sy);
      g.rotate(m.rot);
      g.globalAlpha = 0.2 + (1 - bd) * 0.32;
      g.fillStyle = m.kind === 0 ? '#7dd3fc' : m.kind === 1 ? '#94a3b8' : '#a7f3d0';
      g.beginPath();
      g.ellipse(0, 0, m.size * (1 + bd * 0.6), m.size * 0.45 * (1 + bd * 0.6), 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // 3 株目标菌落
    for (const t of targets) {
      const sx = EYE_X + (t.x - stageX);
      const sy = EYE_Y + (t.y - stageY);
      if (Math.hypot(sx - EYE_X, sy - EYE_Y) <= EYE_R + 36) {
        drawColony(g, t, sx, sy, nowSec);
      }
    }

    // 十字分划丝与标尺
    g.strokeStyle = 'rgba(180, 240, 225, 0.22)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(EYE_X - 18, EYE_Y);
    g.lineTo(EYE_X + 18, EYE_Y);
    g.moveTo(EYE_X, EYE_Y - 18);
    g.lineTo(EYE_X, EYE_Y + 18);
    g.stroke();

    g.fillStyle = 'rgba(200, 245, 232, 0.68)';
    g.fillRect(EYE_X - 92, EYE_Y + 94, 34, 2);
    g.font = '600 9.5px "Consolas", monospace';
    g.textAlign = 'left';
    g.fillText('50 µm', EYE_X - 92, EYE_Y + 90);

    // 拍照快门闪光
    if (flashAlpha > 0.02) {
      g.fillStyle = `rgba(240, 255, 250, ${flashAlpha * 0.6})`;
      g.fillRect(EYE_X - EYE_R, EYE_Y - EYE_R, EYE_R * 2, EYE_R * 2);
    }
    g.restore();

    // 目镜黄铜光圈外环（clip 外重开路径）
    g.save();
    g.strokeStyle = '#4f7a73';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(EYE_X, EYE_Y, EYE_R, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = 'rgba(244, 198, 102, 0.45)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(EYE_X, EYE_Y, EYE_R + 3, 0, Math.PI * 2);
    g.stroke();
    g.restore();

    // 3) 右侧实验台控制台
    const rx = 352;
    const rw = 196;
    g.save();
    g.fillStyle = 'rgba(7, 18, 20, 0.72)';
    g.strokeStyle = 'rgba(94, 234, 212, 0.24)';
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(rx, 12, rw, 280, 10);
    g.fill();
    g.stroke();

    // 3-1) 载物台雷达图
    const mx = rx + 12;
    const my = 34;
    const mw = rw - 24;
    const mh = 96;
    g.font = '700 10px "Noto Sans SC", sans-serif';
    g.fillStyle = '#a5d8cc';
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillText('载物台 XY 雷达', mx, 26);
    g.fillStyle = '#0d1f22';
    g.strokeStyle = 'rgba(130, 220, 200, 0.3)';
    g.fillRect(mx, my, mw, mh);
    g.strokeRect(mx, my, mw, mh);

    // 菌株信号区脉冲（给方向感而不直接剧透精确坐标）
    for (const t of targets) {
      const tx = mx + (t.x / SLIDE_W) * mw;
      const ty = my + (t.y / SLIDE_H) * mh;
      if (t.captured) {
        g.fillStyle = t.color;
        g.beginPath();
        g.arc(tx, ty, 3.5, 0, Math.PI * 2);
        g.fill();
      } else {
        const pulse = 5 + ((nowSec * 9 + t.phase * 3) % 10);
        g.strokeStyle = t.color;
        g.globalAlpha = 0.55 * (1 - (pulse - 5) / 10);
        g.lineWidth = 1.3;
        g.beginPath();
        g.arc(tx, ty, pulse, 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 0.7;
        g.fillStyle = t.color;
        g.beginPath();
        g.arc(tx, ty, 2.2, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = 1;
      }
    }

    // 当前目镜视口圈
    const vx = mx + (stageX / SLIDE_W) * mw;
    const vy = my + (stageY / SLIDE_H) * mh;
    const vr = (EYE_R / SLIDE_W) * mw;
    g.strokeStyle = '#5eead4';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(vx, vy, vr, 0, Math.PI * 2);
    g.stroke();

    // 3-2) 目标菌株清单
    g.font = '700 10px "Noto Sans SC", sans-serif';
    g.fillStyle = '#a5d8cc';
    g.fillText('待标定菌株（3 株）', mx, 148);
    targets.forEach((t, idx) => {
      const rowY = 160 + idx * 25;
      g.fillStyle = t.captured ? 'rgba(78, 242, 194, 0.14)' : 'rgba(255, 255, 255, 0.04)';
      g.beginPath();
      g.roundRect(mx, rowY, mw, 21, 5);
      g.fill();
      g.fillStyle = t.color;
      g.beginPath();
      g.arc(mx + 9, rowY + 10.5, 4, 0, Math.PI * 2);
      g.fill();
      g.font = '600 10.5px "Noto Sans SC", sans-serif';
      g.fillStyle = '#e7f4f0';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(`${t.name}`, mx + 18, rowY + 10.5);
      g.textAlign = 'right';
      g.font = '700 9.5px "Noto Sans SC", sans-serif';
      g.fillStyle = t.captured ? '#4ef2c2' : '#b9dcd4';
      g.fillText(t.captured ? '✓ 已标定' : `${t.band}待寻`, mx + mw - 6, rowY + 10.5);
    });

    // 3-3) 光学调焦锐度条
    const inView = findNearestTargetInView();
    const sharpVal = inView ? inView.sharp : 0;
    const barY = 246;
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.font = '700 10px "Noto Sans SC", sans-serif';
    g.fillStyle = '#cfeae2';
    g.fillText(`焦距 ${currentFocus().toFixed(1)}`, mx, barY);
    g.textAlign = 'right';
    g.fillStyle = sharpVal >= SHARP_THRESHOLD ? '#4ef2c2' : inView ? '#ffd166' : '#7f9b95';
    g.fillText(inView ? (sharpVal >= SHARP_THRESHOLD ? `清晰 ${sharpVal}% · 可采样!` : `清晰 ${sharpVal}%`) : '视野内无目标', mx + mw, barY);
    g.fillStyle = 'rgba(255, 255, 255, 0.12)';
    g.beginPath();
    g.roundRect(mx, barY + 7, mw, 10, 5);
    g.fill();
    if (sharpVal > 0) {
      g.fillStyle = sharpVal >= SHARP_THRESHOLD ? '#4ef2c2' : '#ffd166';
      g.beginPath();
      g.roundRect(mx, barY + 7, Math.max(6, (sharpVal / 100) * mw), 10, 5);
      g.fill();
    }
    g.textAlign = 'left';
    g.font = '600 9px "Noto Sans SC", sans-serif';
    g.fillStyle = 'rgba(170, 215, 205, 0.65)';
    g.fillText('提示：拖拽目镜盘或 WASD 移动载物台', mx, 282);
    g.restore();

    particles.draw(g);

    if (done && resultData) {
      const { rating } = resultData;
      const col = rating.grade === 'S' ? '#f0be4a' : rating.grade === 'A' ? '#4ec9a8' : '#58a6c4';
      g.save();
      g.fillStyle = 'rgba(10, 20, 22, 0.88)';
      g.fillRect(0, 0, W, H);
      g.fillStyle = col;
      g.beginPath();
      g.arc(W / 2, 74, 30, 0, Math.PI * 2);
      g.fill();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 30px "Noto Sans SC", sans-serif';
      g.fillStyle = '#0b1819';
      g.fillText(rating.grade, W / 2, 76);
      g.font = '700 18px "Noto Sans SC", sans-serif';
      g.fillStyle = '#f5f0e2';
      g.fillText(`活菌标定 · ${rating.label} ${rating.score} 分`, W / 2, 128);
      g.font = '600 13px "Noto Sans SC", sans-serif';
      g.fillStyle = '#b4d6cb';
      g.fillText(`标定 3/3 菌株　用时 ${elapsedSec}s　误拍 ${wrongCaptures} 次`, W / 2, 162);
      g.font = '700 12.5px "Noto Sans SC", sans-serif';
      g.fillStyle = '#f6d57a';
      g.fillText('点击右上角「再来一局」重新制备玻片样本', W / 2, 210);
      g.restore();
    }
  }

  // ---------- 交互 ----------
  coarseCtrl.inp.addEventListener('input', () => {
    coarse = Number(coarseCtrl.inp.value);
    syncHud();
  }, { signal });

  fineCtrl.inp.addEventListener('input', () => {
    fine = Number(fineCtrl.inp.value);
    syncHud();
  }, { signal });

  captureBtn.addEventListener('click', () => tryCapture(), { signal });

  view.canvas.addEventListener('pointerdown', (e) => {
    if (done) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    if (Math.hypot(lx - EYE_X, ly - EYE_Y) <= EYE_R + 6) {
      e.preventDefault();
      dragging = true;
      dragMoved = false;
      dragStart = { lx, ly, sx: stageX, sy: stageY };
      view.canvas.setPointerCapture?.(e.pointerId);
    }
  }, { signal });

  view.canvas.addEventListener('pointermove', (e) => {
    if (!dragging || !dragStart || done) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    const dx = lx - dragStart.lx;
    const dy = ly - dragStart.ly;
    if (Math.hypot(dx, dy) > 4) dragMoved = true;
    stageX = clamp(dragStart.sx - dx, 90, SLIDE_W - 90);
    stageY = clamp(dragStart.sy - dy, 90, SLIDE_H - 90);
  }, { signal });

  view.canvas.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    if (!dragMoved && !done) {
      const [lx, ly] = view.toLocal(e.clientX, e.clientY);
      for (const t of targets) {
        if (t.captured) continue;
        const sx = EYE_X + (t.x - stageX);
        const sy = EYE_Y + (t.y - stageY);
        if (Math.hypot(lx - sx, ly - sy) <= 28) {
          tryCapture({ target: t, sx, sy, sharp: sharpnessFor(t.z) });
          return;
        }
      }
    }
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (done) return;
    if (e.code === 'Space') {
      if (!e.repeat) tryCapture();
      return;
    }
    heldKeys.add(e.code);
  }, { signal });

  window.addEventListener('keyup', (e) => {
    heldKeys.delete(e.code);
  }, { signal });

  window.addEventListener('blur', () => heldKeys.clear(), { signal });

  function restart() {
    stageX = SLIDE_W / 2;
    stageY = SLIDE_H / 2;
    coarse = 50;
    fine = 0;
    coarseCtrl.inp.value = '50';
    fineCtrl.inp.value = '0';
    capturedCount = 0;
    wrongCaptures = 0;
    done = false;
    startedAt = Date.now();
    elapsedSec = 0;
    flashAlpha = 0;
    resultData = null;
    heldKeys.clear();
    particles.clear();
    spawnSlideWorld();
    hintEl.textContent = '拖拽圆形目镜或按 WASD 移动载物台寻菌，调准粗/细准焦令清晰度 ≥ 86% 后点菌株或按空格标定！';
    syncHud();
    resetRun?.();
  }

  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    update(dt);
    render(now / 1000);
    rafId = requestAnimationFrame(tick);
  }

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(rafId);
    heldKeys.clear();
    particles.clear();
  }, { once: true });

  restart();
  rafId = requestAnimationFrame(tick);
}
