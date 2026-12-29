// 瘦西湖 · 化学化工学院旗舰玩法：《真实滴定管液滴物理实验》（3 轮递增精度考核 + 实时 pH 曲线 + 酚酞扩散涟漪）
import {
  computeRating,
  createArcadeHud,
  createHiDpiCanvas,
  createParticleSystem,
  playFailTone,
  playSuccessChord,
  playWaterDropSfx,
  triggerShake,
} from './core.js';

const DEFAULT_ROUNDS = [
  { label: '标样 1：盐酸标定', targetMin: 8.0, targetMax: 8.6, veqMin: 14.5, veqMax: 16.5, steepness: 0.95, pHStart: 1.9 },
  { label: '标样 2：醋酸缓冲滴定', targetMin: 8.0, targetMax: 8.6, veqMin: 17.0, veqMax: 19.5, steepness: 0.72, pHStart: 3.1 },
  { label: '标样 3：微量精密滴定', targetMin: 8.1, targetMax: 8.5, veqMin: 19.5, veqMax: 22.0, steepness: 1.25, pHStart: 1.7 },
];

const MAX_VOL = 25.0;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function sampleVeq(round) {
  const raw = round.veqMin + Math.random() * (round.veqMax - round.veqMin);
  return Math.round(raw * 20) / 20;
}

function computePH(vol, round) {
  // 平滑非对称 S 型滴定曲线：在 vol = veq 处陡跃穿过 pH 8.3
  const u = (vol - round.veq) * round.steepness;
  const logistic = 1 / (1 + Math.exp(-u * 1.45));
  const acidBase = round.pHStart + (12.2 - round.pHStart) * logistic;
  const drift = vol < round.veq ? (vol / Math.max(1, round.veq)) * 0.9 : 0;
  const anchor = 8.3 - (round.pHStart + (12.2 - round.pHStart) * 0.5 + 0.9);
  const weight = Math.exp(-u * u * 0.45);
  return clamp(acidBase + drift + anchor * weight, 1.0, 13.0);
}

export function renderTitrationLab(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const roundConfigs = (Array.isArray(game?.config?.rounds) && game.config.rounds.length >= 3)
    ? game.config.rounds
    : DEFAULT_ROUNDS;

  const particles = createParticleSystem();
  let rounds = roundConfigs.map((r) => ({ ...r, veq: sampleVeq(r) }));
  let roundIdx = 0;
  let roundScores = [];
  let vol = 0;
  let ph = computePH(0, rounds[0]);
  let curvePts = [{ v: 0, ph }];
  let droplets = [];
  let plumes = [];
  let swirlAmp = 0.35;
  let swirlPhase = 0;
  let stopcockAngle = 0;
  let holdMode = 'off'; // off | slow | fast
  let dropAcc = 0;
  let redoCount = 0;
  let unmixedPink = 0;
  let phase = 'playing'; // playing | feedback | done
  let feedbackText = '';
  let feedbackTimer = 0;
  let resultData = null;
  let lastTs = performance.now();
  let rafId = 0;

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'round', label: '标样', value: `1/${rounds.length}` },
      { id: 'vol', label: '体积', value: '0.00mL' },
      { id: 'ph', label: 'pH', value: ph.toFixed(2) },
      { id: 'avg', label: '均分', value: '--' },
    ],
    bestRecord,
    onRestart: () => restartAll(),
    signal,
  });

  const shell = document.createElement('div');
  shell.className = '旗舰画布壳';
  const view = createHiDpiCanvas(560, 340, '旗舰画布');
  shell.appendChild(view.canvas);
  stageEl.appendChild(shell);

  const ctrlBar = document.createElement('div');
  ctrlBar.className = '旗舰控制栏';

  const makeHoldBtn = (label, modeName) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = '小游戏标签钮';
    b.textContent = label;
    const stop = () => {
      if (holdMode === modeName) holdMode = 'off';
      b.classList.remove('激活');
    };
    b.addEventListener('pointerdown', (e) => {
      if (phase !== 'playing') return;
      e.preventDefault();
      holdMode = modeName;
      b.classList.add('激活');
    }, { signal });
    b.addEventListener('pointerup', stop, { signal });
    b.addEventListener('pointerleave', stop, { signal });
    b.addEventListener('pointercancel', stop, { signal });
    return { b, stop };
  };

  const fastCtrl = makeHoldBtn('按住快滴 [F]', 'fast');
  const slowCtrl = makeHoldBtn('按住慢滴 [D]', 'slow');

  const halfBtn = document.createElement('button');
  halfBtn.type = 'button';
  halfBtn.className = '小游戏次钮';
  halfBtn.textContent = '精准半滴 [空格]';
  halfBtn.addEventListener('click', () => addVolume(0.08, true), { signal });

  const swirlBtn = document.createElement('button');
  swirlBtn.type = 'button';
  swirlBtn.className = '小游戏次钮';
  swirlBtn.textContent = '摇匀锥形瓶 [S]';
  swirlBtn.addEventListener('click', () => doSwirl(), { signal });

  const redoBtn = document.createElement('button');
  redoBtn.type = 'button';
  redoBtn.className = '小游戏次钮';
  redoBtn.textContent = '重做本轮';
  redoBtn.addEventListener('click', () => redoRound(), { signal });

  const lockBtn = document.createElement('button');
  lockBtn.type = 'button';
  lockBtn.className = '互动主钮';
  lockBtn.textContent = '锁定终点 [Enter]';
  lockBtn.addEventListener('click', () => lockEndpoint(), { signal });

  ctrlBar.append(fastCtrl.b, slowCtrl.b, halfBtn, swirlBtn, redoBtn, lockBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  hintEl.textContent = '临近终点时改用慢滴与「精准半滴」，勤摇匀观察锥形瓶微粉红酚酞稳定色（目标 pH 8.0~8.6）';
  stageEl.appendChild(hintEl);

  function releaseHolds() {
    holdMode = 'off';
    fastCtrl.b.classList.remove('激活');
    slowCtrl.b.classList.remove('激活');
  }

  function currentRound() {
    return rounds[Math.min(roundIdx, rounds.length - 1)];
  }

  function syncHud() {
    const r = currentRound();
    const inZone = ph >= r.targetMin && ph <= r.targetMax;
    hud.setStat('round', `${Math.min(roundIdx + 1, rounds.length)}/${rounds.length}`);
    hud.setStat('vol', `${vol.toFixed(2)}mL`);
    hud.setStat('ph', ph.toFixed(2), inZone ? 'good' : ph > r.targetMax ? 'bad' : '');
    if (roundScores.length > 0) {
      const avg = Math.round(roundScores.reduce((a, b) => a + b, 0) / roundScores.length);
      hud.setStat('avg', `${avg}`, avg >= 85 ? 'good' : avg < 60 ? 'bad' : '');
    } else {
      hud.setStat('avg', '--');
    }
  }

  function spawnDroplet(isHalf = false) {
    droplets.push({ x: 162, y: 170, vy: isHalf ? 70 : 120, r: isHalf ? 2.6 : 3.6 });
  }

  function addVolume(dv, isSingle = false) {
    if (phase !== 'playing') return;
    const prev = vol;
    vol = clamp(vol + dv, 0, MAX_VOL);
    if (vol === prev) return;
    ph = computePH(vol, currentRound());
    if (curvePts.length === 0 || vol - curvePts[curvePts.length - 1].v >= 0.08 || isSingle) {
      curvePts.push({ v: vol, ph });
      if (curvePts.length > 260) curvePts.shift();
    }
    unmixedPink = clamp(unmixedPink + (ph >= 7.2 ? dv * 2.2 : dv * 1.1), 0, 1);
    if (isSingle) {
      spawnDroplet(true);
      playWaterDropSfx(0.95 + (ph / 14) * 0.35);
    }
    syncHud();
  }

  function doSwirl() {
    if (phase === 'done') return;
    swirlAmp = Math.min(2.6, swirlAmp + 1.45);
    unmixedPink = Math.max(0, unmixedPink - 0.55);
    for (const pl of plumes) pl.life *= 0.45;
    playWaterDropSfx(0.75);
    particles.emitText(162, 232, '摇匀混合', { color: '#9ee8d6', size: 12, life: 0.48, vy: -22 });
  }

  function redoRound() {
    if (phase !== 'playing') return;
    releaseHolds();
    redoCount += 1;
    vol = 0;
    ph = computePH(0, currentRound());
    curvePts = [{ v: 0, ph }];
    droplets = [];
    plumes = [];
    unmixedPink = 0;
    particles.emitText(162, 165, '重做本轮 (-10)', { color: '#f5be6b', size: 13, life: 0.72 });
    syncHud();
  }

  function lockEndpoint() {
    if (phase !== 'playing') return;
    releaseHolds();
    const r = currentRound();
    let dist = 0;
    if (ph < r.targetMin) dist = r.targetMin - ph;
    else if (ph > r.targetMax) dist = ph - r.targetMax;

    let sc = 0;
    if (dist === 0) {
      const centerErr = Math.abs(ph - (r.targetMin + r.targetMax) * 0.5);
      const unmixedPen = unmixedPink > 0.45 ? 4 : 0;
      sc = Math.round(clamp(100 - centerErr * 14 - unmixedPen - redoCount * 10, 62, 100));
      playSuccessChord();
      particles.emit(162, 255, { count: 16, color: '#f4a7c1', speed: 95, size: 4.5, life: 0.65, shape: 'star' });
      feedbackText = `${r.label} 精准！${sc} 分`;
    } else if (dist <= 0.6) {
      sc = Math.round(clamp(88 - dist * 26 - redoCount * 10, 48, 88));
      playWaterDropSfx(1.2);
      feedbackText = `${r.label} 略偏${ph < r.targetMin ? '酸' : '碱'} · ${sc} 分`;
    } else {
      sc = Math.round(clamp(65 - dist * 22 - redoCount * 10, 15, 62));
      playFailTone();
      triggerShake(shell, 5, 160);
      feedbackText = `${r.label} ${ph < r.targetMin ? '滴定不足' : '过量变紫红'} · ${sc} 分`;
    }

    roundScores.push(sc);
    particles.emitText(162, 212, feedbackText, { color: dist === 0 ? '#ffd866' : '#ff9c9c', size: 14, life: 1.0 });
    phase = 'feedback';
    feedbackTimer = 1.15;
    syncHud();
  }

  function advanceRound() {
    if (roundIdx + 1 >= rounds.length) {
      phase = 'done';
      const avg = Math.round(roundScores.reduce((a, b) => a + b, 0) / roundScores.length);
      const rating = computeRating(avg);
      resultData = { rating, scores: [...roundScores] };
      if (rating.passed) {
        playSuccessChord();
        finish({
          score: rating.score,
          grade: rating.grade,
          note: `3 轮精密滴定均分 ${rating.score}（${rating.grade}级）`,
        });
      } else {
        playFailTone();
        hintEl.textContent = '本次均分未达及格线，点击「再来一局」重新标定！';
      }
      return;
    }
    roundIdx += 1;
    redoCount = 0;
    vol = 0;
    ph = computePH(0, currentRound());
    curvePts = [{ v: 0, ph }];
    droplets = [];
    plumes = [];
    unmixedPink = 0;
    phase = 'playing';
    syncHud();
  }

  function restartAll() {
    releaseHolds();
    rounds = roundConfigs.map((r) => ({ ...r, veq: sampleVeq(r) }));
    roundIdx = 0;
    roundScores = [];
    redoCount = 0;
    vol = 0;
    ph = computePH(0, rounds[0]);
    curvePts = [{ v: 0, ph }];
    droplets = [];
    plumes = [];
    swirlAmp = 0.35;
    unmixedPink = 0;
    phase = 'playing';
    feedbackTimer = 0;
    resultData = null;
    particles.clear();
    hintEl.textContent = '临近终点时改用慢滴与「精准半滴」，勤摇匀观察锥形瓶微粉红酚酞稳定色（目标 pH 8.0~8.6）';
    resetRun?.();
    syncHud();
  }

  function liquidColor() {
    const r = currentRound();
    if (ph < 7.6) {
      const tint = unmixedPink * 0.24 * clamp((ph - 4.0) / 3.6, 0, 1);
      return `rgba(${Math.round(212 + 34 * tint)}, ${Math.round(234 - 72 * tint)}, ${Math.round(244 - 36 * tint)}, 0.72)`;
    }
    if (ph <= r.targetMax) {
      const f = clamp((ph - 7.6) / Math.max(0.1, r.targetMax - 7.6), 0, 1);
      return `rgba(${Math.round(228 + 18 * f)}, ${Math.round(205 - 38 * f)}, ${Math.round(218 - 22 * f)}, 0.80)`;
    }
    const over = clamp((ph - r.targetMax) / 2.2, 0, 1);
    return `rgba(${Math.round(230 - 46 * over)}, ${Math.round(138 - 96 * over)}, ${Math.round(176 - 70 * over)}, 0.86)`;
  }

  function update(dt) {
    particles.update(dt);
    swirlPhase += dt * (2.6 + swirlAmp * 3.4);
    swirlAmp = Math.max(0.25, swirlAmp - dt * 0.72);
    unmixedPink = Math.max(0, unmixedPink - dt * (0.16 + swirlAmp * 0.14));

    const targetAngle = holdMode === 'fast' ? Math.PI * 0.45 : holdMode === 'slow' ? Math.PI * 0.20 : 0;
    stopcockAngle += (targetAngle - stopcockAngle) * Math.min(1, dt * 14);

    if (phase === 'playing' && holdMode !== 'off') {
      const rate = holdMode === 'fast' ? 3.2 : 0.75;
      addVolume(rate * dt, false);
      dropAcc += dt;
      const interval = holdMode === 'fast' ? 0.08 : 0.22;
      if (dropAcc >= interval) {
        dropAcc = 0;
        spawnDroplet(false);
        playWaterDropSfx(holdMode === 'fast' ? 1.15 : 0.92);
      }
    } else if (phase === 'feedback') {
      feedbackTimer -= dt;
      if (feedbackTimer <= 0) advanceRound();
    }

    // 液滴物理落入锥形瓶液面
    const surfaceY = 278 - clamp(vol / MAX_VOL, 0, 1) * 28;
    for (let i = droplets.length - 1; i >= 0; i -= 1) {
      const d = droplets[i];
      d.vy += 680 * dt;
      d.y += d.vy * dt;
      if (d.y >= surfaceY) {
        droplets.splice(i, 1);
        particles.emit(162, surfaceY + 3, {
          count: 1,
          color: '#d8f1ff',
          speed: 0,
          size: 3.5,
          life: 0.26,
          gravity: 0,
          shape: 'ring',
        });
        plumes.push({
          x: 162 + (Math.random() - 0.5) * 14,
          y: surfaceY + 8,
          r: 6,
          life: 1.0,
          maxLife: 1.0,
        });
        if (plumes.length > 14) plumes.shift();
      }
    }
    for (let i = plumes.length - 1; i >= 0; i -= 1) {
      const p = plumes[i];
      p.life -= dt * (0.45 + swirlAmp * 0.45);
      p.r += dt * (18 + swirlAmp * 16);
      p.y += dt * 10;
      if (p.life <= 0) plumes.splice(i, 1);
    }
  }

  function drawLabBench(g) {
    const r = currentRound();
    // 铁架台底座与竖杆
    g.save();
    g.fillStyle = '#2d3b42';
    g.fillRect(62, 304, 198, 12);
    g.fillStyle = '#536872';
    g.fillRect(78, 26, 7, 280);
    g.fillRect(85, 86, 72, 6);

    // 滴定管玻璃主体
    const bx = 152;
    const bw = 20;
    const bt = 30;
    const bh = 122;
    g.fillStyle = 'rgba(205, 232, 240, 0.14)';
    g.fillRect(bx, bt, bw, bh);

    // 管内 NaOH 液柱（随体积下降）
    const remainFrac = clamp(1 - vol / MAX_VOL, 0.04, 1);
    const liqH = bh * remainFrac;
    const liqY = bt + (bh - liqH);
    g.fillStyle = 'rgba(182, 224, 240, 0.62)';
    g.fillRect(bx + 2, liqY, bw - 4, liqH);
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(bx + 2, liqY);
    g.quadraticCurveTo(bx + bw * 0.5, liqY + 3, bx + bw - 2, liqY);
    g.stroke();

    // 刻度线（0..25 mL）
    g.strokeStyle = 'rgba(220, 242, 248, 0.55)';
    g.lineWidth = 1;
    for (let i = 0; i <= 10; i += 1) {
      const ty = bt + (i / 10) * bh;
      const len = i % 2 === 0 ? 8 : 4;
      g.beginPath();
      g.moveTo(bx + 2, ty);
      g.lineTo(bx + 2 + len, ty);
      g.stroke();
    }
    g.strokeStyle = 'rgba(218, 240, 248, 0.72)';
    g.lineWidth = 1.6;
    g.strokeRect(bx, bt, bw, bh);

    // 尖嘴与旋塞阀
    g.beginPath();
    g.moveTo(bx + 4, bt + bh);
    g.lineTo(160, 170);
    g.lineTo(164, 170);
    g.lineTo(bx + bw - 4, bt + bh);
    g.closePath();
    g.fillStyle = 'rgba(205, 232, 240, 0.30)';
    g.fill();
    g.stroke();

    g.save();
    g.translate(162, 158);
    g.rotate(stopcockAngle);
    g.fillStyle = holdMode !== 'off' ? '#5ae2c0' : '#4a6872';
    g.fillRect(-13, -3.5, 26, 7);
    g.fillStyle = '#e8f4f8';
    g.beginPath();
    g.arc(0, 0, 4.5, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // 下落液滴
    g.fillStyle = '#c8ecff';
    for (const d of droplets) {
      g.beginPath();
      g.ellipse(d.x, d.y, d.r * 0.78, d.r * 1.15, 0, 0, Math.PI * 2);
      g.fill();
    }

    // 锥形瓶路径辅助（Canvas 2D 的 save/restore 不保存路径，描边前需重建轮廓！）
    const fx = 162;
    const fShift = Math.sin(swirlPhase) * (swirlAmp * 2.2);
    const traceFlaskPath = () => {
      g.beginPath();
      g.moveTo(fx - 13, 212);
      g.lineTo(fx - 13, 232);
      g.lineTo(fx - 56, 300);
      g.quadraticCurveTo(fx, 306, fx + 56, 300);
      g.lineTo(fx + 13, 232);
      g.lineTo(fx + 13, 212);
      g.closePath();
    };

    const surfY = 278 - clamp(vol / MAX_VOL, 0, 1) * 28;
    g.save();
    traceFlaskPath();
    g.fillStyle = 'rgba(205, 232, 240, 0.08)';
    g.fill();
    g.clip();

    // 摇晃液面
    g.fillStyle = liquidColor();
    g.beginPath();
    g.moveTo(96, 314);
    g.lineTo(96, surfY - fShift);
    g.quadraticCurveTo(fx, surfY + fShift * 1.6, 228, surfY - fShift);
    g.lineTo(228, 314);
    g.closePath();
    g.fill();

    // 局部粉红扩散羽团（严格裁剪在液面以下，杜绝溢出瓶外半空）
    g.save();
    g.beginPath();
    g.moveTo(96, 314);
    g.lineTo(96, surfY - fShift);
    g.quadraticCurveTo(fx, surfY + fShift * 1.6, 228, surfY - fShift);
    g.lineTo(228, 314);
    g.closePath();
    g.clip();
    for (const pl of plumes) {
      const a = clamp(pl.life / pl.maxLife, 0, 1) * (ph > 7.2 ? 0.68 : 0.36);
      const rg = g.createRadialGradient(pl.x, pl.y, 1, pl.x, pl.y, pl.r);
      rg.addColorStop(0, `rgba(244, 148, 186, ${a})`);
      rg.addColorStop(1, 'rgba(244, 148, 186, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();

    // 玻璃斜肩高光
    const glassGlint = g.createLinearGradient(fx - 46, 240, fx - 14, 290);
    glassGlint.addColorStop(0, 'rgba(255,255,255,0.22)');
    glassGlint.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glassGlint;
    g.beginPath();
    g.moveTo(fx - 10, 214);
    g.lineTo(fx - 44, 296);
    g.lineTo(fx - 31, 296);
    g.lineTo(fx - 5, 214);
    g.closePath();
    g.fill();
    g.restore();

    // 重建完整锥形瓶玻璃外框与翻口瓶唇
    traceFlaskPath();
    g.strokeStyle = 'rgba(220, 244, 250, 0.88)';
    g.lineWidth = 2.0;
    g.stroke();
    g.strokeStyle = 'rgba(235, 249, 255, 0.92)';
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(fx - 17, 212);
    g.lineTo(fx + 17, 212);
    g.stroke();

    // 标样名称置于左上独立区域，远离铁架台底座
    g.font = '700 12px "Noto Sans SC", sans-serif';
    g.fillStyle = '#d7ecf0';
    g.textAlign = 'left';
    g.fillText(r.label, 18, 28);
    g.restore();
  }

  function drawPlotter(g) {
    const r = currentRound();
    const px = 336;
    const py = 54;
    const pw = 202;
    const phH = 206;

    g.save();
    g.fillStyle = 'rgba(8, 16, 20, 0.56)';
    g.beginPath();
    g.roundRect(px - 14, 22, pw + 26, 294, 10);
    g.fill();
    g.strokeStyle = 'rgba(130, 200, 208, 0.28)';
    g.lineWidth = 1;
    g.stroke();

    g.font = '700 11.5px "Noto Sans SC", sans-serif';
    g.fillStyle = '#bfe3ea';
    g.textAlign = 'left';
    g.fillText('实时 pH 滴定曲线', px - 2, 40);

    // 网格
    g.strokeStyle = 'rgba(180, 220, 226, 0.14)';
    for (let i = 0; i <= 7; i += 1) {
      const yy = py + (i / 7) * phH;
      g.beginPath();
      g.moveTo(px, yy);
      g.lineTo(px + pw, yy);
      g.stroke();
    }
    for (let j = 0; j <= 5; j += 1) {
      const xx = px + (j / 5) * pw;
      g.beginPath();
      g.moveTo(xx, py);
      g.lineTo(xx, py + phH);
      g.stroke();
    }

    // 目标 pH 粉红带与标注
    const yHi = py + (1 - r.targetMax / 14) * phH;
    const yLo = py + (1 - r.targetMin / 14) * phH;
    g.fillStyle = 'rgba(244, 167, 193, 0.32)';
    g.fillRect(px, yHi, pw, Math.max(5, yLo - yHi));
    g.font = '600 9.5px "Noto Sans SC", sans-serif';
    g.fillStyle = '#f8c3d5';
    g.textAlign = 'right';
    g.fillText(`目标 ${r.targetMin}~${r.targetMax}`, px + pw - 4, yHi - 4);

    // 坐标轴刻度（等距 0 / 5 / 10 / 15 / 20 / 25 mL，避开原点重合）
    g.font = '600 9.5px "Noto Sans SC", monospace';
    g.fillStyle = '#8eb5bd';
    g.textAlign = 'right';
    for (const v of [0, 7, 14]) {
      g.fillText(`${v}`, px - 5, py + (1 - v / 14) * phH + 3);
    }
    g.textAlign = 'center';
    for (const v of [0, 5, 10, 15, 20, 25]) {
      const tx = v === 0 ? px + 4 : px + (v / MAX_VOL) * pw;
      g.fillText(`${v}`, tx, py + phH + 14);
    }

    // 曲线绘制
    if (curvePts.length > 0) {
      g.strokeStyle = '#62e6c0';
      g.lineWidth = 2.4;
      g.beginPath();
      curvePts.forEach((pt, idx) => {
        const x = px + (pt.v / MAX_VOL) * pw;
        const y = py + (1 - pt.ph / 14) * phH;
        if (idx === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      });
      g.stroke();

      const lx = px + (vol / MAX_VOL) * pw;
      const ly = py + (1 - ph / 14) * phH;
      g.fillStyle = ph >= r.targetMin && ph <= r.targetMax ? '#ffd866' : '#f4a7c1';
      g.beginPath();
      g.arc(lx, ly, 4.5, 0, Math.PI * 2);
      g.fill();
    }

    // 数字读数框
    g.fillStyle = 'rgba(15, 30, 34, 0.85)';
    g.beginPath();
    g.roundRect(px, 282, pw, 26, 6);
    g.fill();
    g.font = '700 11.5px "Noto Sans SC", monospace';
    g.fillStyle = ph >= r.targetMin && ph <= r.targetMax ? '#7cf0cc' : '#e6f2f5';
    g.textAlign = 'center';
    g.fillText(`V=${vol.toFixed(2)} mL  |  pH=${ph.toFixed(2)}`, px + pw * 0.5, 299);
    g.restore();
  }

  function drawResultOverlay(g) {
    if (!resultData) return;
    const { rating, scores } = resultData;
    g.save();
    g.fillStyle = 'rgba(11, 18, 22, 0.82)';
    g.fillRect(0, 0, view.width, view.height);
    const col = rating.grade === 'S' ? '#f0be4a' : rating.grade === 'A' ? '#4ec9a8' : rating.grade === 'B' ? '#58a6c4' : '#d65a4e';
    g.fillStyle = col;
    g.beginPath();
    g.arc(280, 108, 34, 0, Math.PI * 2);
    g.fill();
    g.font = '800 34px "Noto Sans SC", sans-serif';
    g.fillStyle = '#122024';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(rating.grade, 280, 110);
    g.font = '700 18px "Noto Sans SC", sans-serif';
    g.fillStyle = '#edf7f9';
    g.fillText(`${rating.label} · 均分 ${rating.score}`, 280, 168);
    g.font = '600 13px "Noto Sans SC", sans-serif';
    g.fillStyle = '#b4d6dc';
    g.fillText(scores.map((s, i) => `标样${i + 1}: ${s}分`).join('   ·   '), 280, 208);
    g.fillStyle = '#f6d57a';
    g.fillText('点击右上角「再来一局」可重新生成随机标样浓度', 280, 258);
    g.restore();
  }

  function render() {
    const g = view.ctx;
    const bg = g.createLinearGradient(0, 0, 0, view.height);
    bg.addColorStop(0, '#132024');
    bg.addColorStop(1, '#1c2d32');
    g.fillStyle = bg;
    g.fillRect(0, 0, view.width, view.height);
    drawLabBench(g);
    drawPlotter(g);
    particles.draw(g);
    drawResultOverlay(g);
  }

  window.addEventListener('keydown', (e) => {
    if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
    if (phase === 'done') return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) addVolume(0.08, true);
    } else if (e.code === 'Enter') {
      e.preventDefault();
      if (!e.repeat && phase === 'playing') lockEndpoint();
    } else if (e.code === 'KeyF') {
      if (phase === 'playing') {
        holdMode = 'fast';
        fastCtrl.b.classList.add('激活');
      }
    } else if (e.code === 'KeyD') {
      if (phase === 'playing') {
        holdMode = 'slow';
        slowCtrl.b.classList.add('激活');
      }
    } else if (e.code === 'KeyS') {
      if (!e.repeat) doSwirl();
    }
  }, { signal });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyF' && holdMode === 'fast') fastCtrl.stop();
    if (e.code === 'KeyD' && holdMode === 'slow') slowCtrl.stop();
  }, { signal });

  window.addEventListener('blur', releaseHolds, { signal });
  window.addEventListener('pointerup', releaseHolds, { signal });

  const tick = (now) => {
    if (signal.aborted) return;
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    update(dt);
    render();
    rafId = requestAnimationFrame(tick);
  };
  signal.addEventListener('abort', () => cancelAnimationFrame(rafId), { once: true });
  syncHud();
  render();
  rafId = requestAnimationFrame(tick);
}
