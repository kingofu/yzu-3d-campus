// 江阳路南 · 水利科学与工程学院旗舰玩法：《大禹治水·实时闸门水力学》
import {
  computeRating,
  createArcadeHud,
  createHiDpiCanvas,
  createParticleSystem,
  playFailTone,
  playSluiceSfx,
  playSuccessChord,
  playWaterDropSfx,
  triggerShake,
} from './core.js';

const GAME_DURATION = 40;
const START_LEVEL = 52;
const CANVAS_W = 560;
const CANVAS_H = 304;
const WARNING_LEAD = 2.5;
const CRESTS = [
  { t: 11, name: '1号洪峰' },
  { t: 27, name: '2号洪峰' },
];

const LEVEL_SAFE_LO = 35;
const LEVEL_SAFE_HI = 78;
const LEVEL_FLOOD_LINE = 86;
const LEVEL_DROUGHT_LINE = 22;

const RES_TOP = 64;
const RES_BOTTOM = 284;
const DAM_X0 = 195;
const DAM_X1 = 315;
const DAM_TOP = 56;
const DAM_BOTTOM = 290;
const GATE_TOP = 182;
const GATE_BOTTOM = 286;
const GATE_H = GATE_BOTTOM - GATE_TOP;
const SHAFT_TOP = GATE_TOP - GATE_H;
const GATE_STEP = 25;

// 估算：单闸满开过流能力（m³/s），溢洪闸 72、发电闸 64、生态闸 48
const SPILL_CAP = 72;
const TURBINE_CAP = 64;
const ECO_CAP = 48;
const TOTAL_CAP = SPILL_CAP + TURBINE_CAP + ECO_CAP;

const TURBINE_OPT_LO = 25;
const TURBINE_OPT_HI = 48;
const CAVITATION_FLOW = 56;
const ECO_TARGET = 12;
const ECO_SCORE_MIN = 10;

const MAX_SAFETY = 40;
const MAX_POWER = 35;
const MAX_ECO = 25;
const POWER_BUILD_TIME = 24;
const ECO_BUILD_TIME = 20;

const POOL_TOP = 188;
const FONT = '"Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif';

const GATE_DEFS = [
  { key: 'spillGate', name: '溢洪闸', no: 1, keys: 'Q/A', cx: 219, cap: SPILL_CAP, color: '#f2bd56', rgb: '242,189,86' },
  { key: 'turbineGate', name: '发电闸', no: 2, keys: 'W/S', cx: 255, cap: TURBINE_CAP, color: '#5fe0c2', rgb: '95,224,194' },
  { key: 'ecoGate', name: '生态闸', no: 3, keys: 'E/D', cx: 291, cap: ECO_CAP, color: '#6dc6ff', rgb: '109,198,255' },
];

const HINT_TEXT = '点击画布闸门或按 Q/W/E 提闸、A/S/D 落闸；洪峰前开溢洪闸，发电闸 25~48 m³/s、生态闸 ≥12 m³/s';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function isOptimalFlow(flow) {
  return flow >= TURBINE_OPT_LO - 1e-6 && flow <= TURBINE_OPT_HI + 1e-6;
}

// 平滑来水波：28~92 m³/s，含 11s / 27s 两处洪峰与 3s / 19s / 35s 三处枯水低谷
function inflowAt(t) {
  const wave = 46 + 6 * Math.cos((Math.PI * 2 * (t - 11)) / 16) + 3 * Math.sin(t * 1.23 + 0.4);
  const crestA = 37 * Math.exp(-Math.pow((t - 11) / 1.9, 2));
  const crestB = 37.5 * Math.exp(-Math.pow((t - 27) / 1.9, 2));
  const dipA = 9.6 * Math.exp(-Math.pow((t - 3) / 1.25, 2));
  const dipB = 9.1 * Math.exp(-Math.pow((t - 19) / 1.3, 2));
  const dipC = 10.5 * Math.exp(-Math.pow((t - 35) / 1.3, 2));
  return clamp(wave + crestA + crestB - dipA - dipB - dipC, 28, 92);
}

function crestInfoAt(t) {
  for (let i = 0; i < CRESTS.length; i += 1) {
    const c = CRESTS[i];
    if (t >= c.t - WARNING_LEAD && t < c.t) {
      return { mode: 'warning', crestIndex: i, remain: c.t - t };
    }
    if (t >= c.t && t < c.t + 2.3) {
      return { mode: 'crest', crestIndex: i, remain: 0 };
    }
  }
  return { mode: 'steady', crestIndex: -1, remain: 0 };
}

function levelToY(lv) {
  return RES_BOTTOM - (clamp(lv, 0, 100) / 100) * (RES_BOTTOM - RES_TOP);
}

function downSurfaceY(frac) {
  return 292 - clamp(frac, 0, 1) * 60;
}

function powerMWFor(turbineFlow) {
  if (turbineFlow <= 0) return 0;
  let eff = 1;
  if (turbineFlow > CAVITATION_FLOW + 1e-6) eff = 0.55;
  else if (isOptimalFlow(turbineFlow)) eff = 1;
  else if (turbineFlow < TURBINE_OPT_LO) eff = 0.55 + (turbineFlow / TURBINE_OPT_LO) * 0.25;
  else eff = 0.86;
  return turbineFlow * 0.28 * eff;
}

function fillRoundRect(g, x, y, w, h, r, fill, stroke, lineWidth = 1) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
    g.stroke();
  }
}

function drawCanvasTag(g, text, x, y, opts = {}) {
  const {
    color = '#dff6fb',
    bg = 'rgba(5,18,26,0.84)',
    border = 'rgba(130,205,220,0.32)',
    font = `700 10px ${FONT}`,
    padX = 7,
    h = 17,
    radius = 5,
  } = opts;
  g.save();
  g.font = font;
  const w = g.measureText(text).width + padX * 2;
  g.beginPath();
  g.roundRect(x, y, w, h, radius);
  g.fillStyle = bg;
  g.fill();
  g.strokeStyle = border;
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = color;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(text, x + padX, y + h / 2 + 0.5);
  g.restore();
  return w;
}

export function renderWaterSluice(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'time', label: '洪峰', value: '40s' },
      { id: 'level', label: '库水位', value: '50%' },
      { id: 'power', label: '泵站出力', value: '0 MW' },
      { id: 'stab', label: '稳态分', value: '100' },
    ],
    bestRecord,
    onRestart: () => restart(),
    signal,
  });

  const shell = document.createElement('div');
  shell.className = '旗舰画布壳';
  const view = createHiDpiCanvas(CANVAS_W, CANVAS_H, '旗舰画布');
  shell.appendChild(view.canvas);
  stageEl.appendChild(shell);

  const ctrlBar = document.createElement('div');
  ctrlBar.className = '旗舰控制栏';
  const gateBtns = new Map();
  for (const def of GATE_DEFS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = '小游戏标签钮';
    btn.style.borderLeft = `3px solid ${def.color}`;
    btn.title = `点击开启度 +25%（${def.keys.split('/')[0]} 提闸 / ${def.keys.split('/')[1]} 落闸）`;
    btn.addEventListener('click', () => stepGate(def, 1), { signal });
    ctrlBar.appendChild(btn);
    gateBtns.set(def.key, btn);
  }

  const floodBtn = document.createElement('button');
  floodBtn.type = 'button';
  floodBtn.className = '小游戏次钮';
  floodBtn.textContent = '一键防洪 [F]';
  floodBtn.addEventListener('click', () => applyPreset('flood'), { signal });

  const steadyBtn = document.createElement('button');
  steadyBtn.type = 'button';
  steadyBtn.className = '小游戏次钮';
  steadyBtn.textContent = '一键稳发 [R]';
  steadyBtn.addEventListener('click', () => applyPreset('steady'), { signal });

  const startBtn = document.createElement('button');
  startBtn.type = 'button';
  startBtn.className = '互动主钮';
  startBtn.textContent = '开始调度 [空格]';
  startBtn.addEventListener('click', () => {
    if (ended) return;
    if (!started) startRun();
    else togglePause();
  }, { signal });

  ctrlBar.append(floodBtn, steadyBtn, startBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  hintEl.textContent = HINT_TEXT;
  stageEl.appendChild(hintEl);

  // ---------- 游戏状态 ----------
  const gates = { spillGate: 0, turbineGate: 50, ecoGate: 25 };
  const openAnim = { spillGate: 0, turbineGate: 0.5, ecoGate: 0.25 };
  const flags = {
    overtop: false,
    drought: false,
    cavitating: false,
    announced: [false, false],
    arrived: [false, false],
  };

  let started = false;
  let paused = false;
  let ended = false;
  let timeLeft = GAME_DURATION;
  let level = START_LEVEL;
  let safetyScore = MAX_SAFETY;
  let powerScore = 0;
  let ecoScore = 0;
  let totalEnergy = 0;
  let turbineAngle = 0;
  let downAnim = 0.33;
  let visualClock = 0;
  let shakeCooldown = 0;
  let resultData = null;
  let lastTs = performance.now();
  let rafId = 0;
  let hudAcc = 0;

  function computeFlows() {
    const spill = (gates.spillGate / 100) * SPILL_CAP;
    const turbine = (gates.turbineGate / 100) * TURBINE_CAP;
    const eco = (gates.ecoGate / 100) * ECO_CAP;
    return { spill, turbine, eco, total: spill + turbine + eco };
  }

  function downstreamTarget(totalOutflow) {
    return clamp(0.18 + (totalOutflow / TOTAL_CAP) * 0.72, 0.18, 0.92);
  }

  function elapsedSeconds() {
    return GAME_DURATION - timeLeft;
  }

  function liveScore() {
    return clamp(Math.round(safetyScore + powerScore + ecoScore), 0, 100);
  }

  function setControlsEnabled(enabled) {
    for (const btn of gateBtns.values()) btn.disabled = !enabled;
    floodBtn.disabled = !enabled;
    steadyBtn.disabled = !enabled;
    startBtn.disabled = !enabled;
  }

  function syncGateButtons() {
    for (const def of GATE_DEFS) {
      const btn = gateBtns.get(def.key);
      if (btn) btn.textContent = `${def.name} ${gates[def.key]}% [${def.keys}]`;
    }
  }

  function syncHud() {
    const t = elapsedSeconds();
    const info = crestInfoAt(t);
    const flows = computeFlows();

    const timeTone = timeLeft <= 10 || info.mode === 'crest'
      ? 'bad'
      : info.mode === 'warning' ? 'warn' : '';
    hud.setStat('time', `${Math.ceil(Math.max(0, timeLeft))}s`, timeTone);

    const lvTone = level > LEVEL_FLOOD_LINE || level < LEVEL_DROUGHT_LINE
      ? 'bad'
      : level > LEVEL_SAFE_HI || level < LEVEL_SAFE_LO ? 'warn' : 'good';
    hud.setStat('level', `${Math.round(level)}%`, lvTone);

    const mw = started ? powerMWFor(flows.turbine) : 0;
    const cav = flows.turbine > CAVITATION_FLOW + 1e-6;
    const pTone = cav ? 'bad' : isOptimalFlow(flows.turbine) ? 'good' : flows.turbine > 0 ? 'warn' : '';
    hud.setStat('power', `${Math.round(mw)} MW`, pTone);

    const sc = liveScore();
    hud.setStat('stab', `${sc}`, sc >= 78 ? 'good' : sc >= 60 ? 'warn' : 'bad');
  }

  function ensureStarted() {
    if (started || ended) return;
    started = true;
    paused = false;
    startBtn.textContent = '暂停 [空格]';
  }

  function startRun() {
    if (started || ended) return;
    ensureStarted();
    playWaterDropSfx(0.95);
    particles.emitText(112, 84, '调度开始!', { color: '#8ff0d8', size: 14, life: 0.85, vy: -16 });
    syncHud();
  }

  function togglePause() {
    if (!started || ended) return;
    paused = !paused;
    startBtn.textContent = paused ? '继续 [空格]' : '暂停 [空格]';
    syncHud();
  }

  function stepGate(def, dir) {
    if (ended) return;
    ensureStarted();
    const idx = Math.round(gates[def.key] / GATE_STEP);
    const next = (((idx + dir) % 5) + 5) % 5 * GATE_STEP;
    gates[def.key] = next;
    playSluiceSfx(next / 100);
    particles.emitText(def.cx, 100, `${def.name} ${next}%`, {
      color: def.color,
      size: 11.5,
      life: 0.62,
      vy: -22,
    });
    syncGateButtons();
    syncHud();
  }

  function applyPreset(kind) {
    if (ended) return;
    ensureStarted();
    if (kind === 'flood') {
      gates.spillGate = 75;
      gates.turbineGate = 50;
      gates.ecoGate = 25;
    } else {
      gates.spillGate = 0;
      gates.turbineGate = 50;
      gates.ecoGate = 25;
    }
    playSluiceSfx(clamp((gates.spillGate + gates.turbineGate + gates.ecoGate) / 300, 0.15, 0.92));
    particles.emitText(255, 88, kind === 'flood' ? '一键防洪 75%' : '一键稳发', {
      color: kind === 'flood' ? '#ffd866' : '#7fe3cf',
      size: 12.5,
      life: 0.72,
      vy: -22,
    });
    syncGateButtons();
    syncHud();
  }

  function resetState() {
    started = false;
    paused = false;
    ended = false;
    timeLeft = GAME_DURATION;
    level = START_LEVEL;

    gates.spillGate = 0;
    gates.turbineGate = 50;
    gates.ecoGate = 25;
    openAnim.spillGate = 0;
    openAnim.turbineGate = 0.5;
    openAnim.ecoGate = 0.25;

    safetyScore = MAX_SAFETY;
    powerScore = 0;
    ecoScore = 0;
    totalEnergy = 0;
    turbineAngle = 0;
    visualClock = 0;
    shakeCooldown = 0;
    hudAcc = 0;
    downAnim = downstreamTarget(computeFlows().total);

    flags.overtop = false;
    flags.drought = false;
    flags.cavitating = false;
    flags.announced = [false, false];
    flags.arrived = [false, false];

    resultData = null;
    particles.clear();
    startBtn.textContent = '开始调度 [空格]';
    setControlsEnabled(true);
    hintEl.textContent = HINT_TEXT;
    syncGateButtons();
    syncHud();
    lastTs = performance.now();
  }

  function restart() {
    resetState();
    resetRun?.();
    render();
  }

  function handleCrestSignals(elapsed) {
    for (let i = 0; i < CRESTS.length; i += 1) {
      const c = CRESTS[i];
      if (!flags.announced[i] && elapsed >= c.t - WARNING_LEAD) {
        flags.announced[i] = true;
        particles.emitText(104, 78, `${c.name}将至!`, { color: '#ffd166', size: 13.5, life: 0.95, vy: -12 });
        particles.emit(52, 60, {
          count: 8,
          color: '#ffd166',
          speed: 38,
          spread: Math.PI * 0.7,
          angle: -Math.PI / 2,
          size: 2.4,
          life: 0.6,
          gravity: 40,
          shape: 'ring',
        });
        playWaterDropSfx(0.62);
      }
      if (!flags.arrived[i] && elapsed >= c.t) {
        flags.arrived[i] = true;
        particles.emitText(104, 96, `${c.name}过境!`, { color: '#ff9f90', size: 13, life: 0.85, vy: -12 });
      }
    }
  }

  function handleHazards(dtStep) {
    shakeCooldown = Math.max(0, shakeCooldown - dtStep);

    if (level > LEVEL_FLOOD_LINE) {
      if (!flags.overtop) {
        flags.overtop = true;
        shakeCooldown = 1.0;
        particles.emitText(96, 82, '超汛限!', { color: '#ff8b7a', size: 15, life: 0.9, vy: -16 });
        particles.emit(100, levelToY(level), {
          count: 12,
          color: '#ff9c8c',
          speed: 80,
          spread: Math.PI * 0.9,
          angle: -Math.PI / 2,
          size: 3.2,
          life: 0.55,
          gravity: 120,
        });
        playWaterDropSfx(0.55);
        triggerShake(shell, 6, 200);
      } else if (shakeCooldown <= 0) {
        shakeCooldown = 1.1;
        triggerShake(shell, 5, 160);
      }
    } else if (level < LEVEL_FLOOD_LINE - 2) {
      flags.overtop = false;
    }

    if (level < LEVEL_DROUGHT_LINE) {
      if (!flags.drought) {
        flags.drought = true;
        particles.emitText(96, 224, '枯水预警!', { color: '#f3c869', size: 14, life: 0.85, vy: -16 });
      }
    } else if (level > LEVEL_DROUGHT_LINE + 3) {
      flags.drought = false;
    }

    const cav = computeFlows().turbine > CAVITATION_FLOW + 1e-6;
    if (cav) {
      if (!flags.cavitating) {
        flags.cavitating = true;
        particles.emitText(486, 132, '空化告警!', { color: '#ff8b7a', size: 12.5, life: 0.85, vy: -18 });
        triggerShake(shell, 3, 130);
      }
    } else {
      flags.cavitating = false;
    }
  }

  function concludeRun() {
    if (ended) return;
    ended = true;
    paused = false;
    const safetyInt = Math.round(clamp(safetyScore, 0, MAX_SAFETY));
    const powerInt = Math.round(clamp(powerScore, 0, MAX_POWER));
    const ecoInt = Math.round(clamp(ecoScore, 0, MAX_ECO));
    const finalScore = clamp(safetyInt + powerInt + ecoInt, 0, 100);
    const rating = computeRating(finalScore);

    resultData = {
      rating,
      safety: safetyInt,
      power: powerInt,
      eco: ecoInt,
      energy: totalEnergy,
    };

    setControlsEnabled(false);
    startBtn.textContent = '调度结束';

    if (rating.passed) {
      playSuccessChord();
      finish({
        score: rating.score,
        grade: rating.grade,
        note: '大禹治水调度评级 ' + rating.grade + '（' + rating.score + '分）：累计发电 ' + Math.round(totalEnergy) + ' MWh',
      });
    } else {
      playFailTone();
    }
    syncHud();
  }

  function update(dt) {
    visualClock += dt;

    for (const def of GATE_DEFS) {
      const target = gates[def.key] / 100;
      openAnim[def.key] += (target - openAnim[def.key]) * Math.min(1, dt * 11);
    }

    if (!started) {
      turbineAngle += dt * 0.35;
    }

    if (started && !paused && !ended) {
      const dtStep = Math.min(dt, Math.max(0, timeLeft));
      if (dtStep > 0) {
        const elapsed = elapsedSeconds();
        const inflow = inflowAt(elapsed);
        const flows = computeFlows();

        timeLeft = Math.max(0, timeLeft - dtStep);
        level = clamp(level + (inflow - flows.total) * 0.16 * dtStep, 0, 100);

        // 防洪安全 40 分：超 82% / 低于 24% 平滑扣分，超 88% 重罚
        let dmg = 0;
        if (level > 88) dmg = 5.5 + (level - 88) * 1.8;
        else if (level > 82) dmg = (level - 82) * 1.3;
        if (level < 24) dmg = Math.max(dmg, 3 + (24 - level) * 1.2);
        if (dmg > 0) safetyScore = Math.max(0, safetyScore - dmg * dtStep);

        // 稳态发电 35 分：涡轮流量处于 25~48 m³/s 时平滑累积
        const optimal = isOptimalFlow(flows.turbine);
        if (optimal) {
          powerScore = Math.min(MAX_POWER, powerScore + dtStep * (MAX_POWER / POWER_BUILD_TIME));
        }

        // 生态流量 25 分：渠道流量 ≥10 m³/s 且无空化过载时累积
        const cav = flows.turbine > CAVITATION_FLOW + 1e-6;
        if (flows.eco >= ECO_SCORE_MIN - 1e-6 && !cav) {
          ecoScore = Math.min(MAX_ECO, ecoScore + dtStep * (MAX_ECO / ECO_BUILD_TIME));
        }

        // 40 秒压缩调度按 1s≈1min 折算累计发电量（MWh）
        totalEnergy += (powerMWFor(flows.turbine) * dtStep) / 60;
        turbineAngle += flows.turbine * 0.095 * dtStep;

        handleCrestSignals(elapsed);
        handleHazards(dtStep);
      }

      if (timeLeft <= 0.0001) {
        timeLeft = 0;
        concludeRun();
      }
    }

    const downTarget = downstreamTarget(computeFlows().total);
    downAnim += (downTarget - downAnim) * Math.min(1, dt * 3.5);
    particles.update(dt);
  }

  // ---------- Canvas 2D 绘制 ----------
  function drawBackdrop(g) {
    const bg = g.createLinearGradient(0, 0, 0, CANVAS_H);
    bg.addColorStop(0, '#0f1f27');
    bg.addColorStop(1, '#17303b');
    g.fillStyle = bg;
    g.fillRect(0, 0, CANVAS_W, CANVAS_H);

    g.save();
    g.strokeStyle = 'rgba(125,190,210,0.055)';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = 0; x <= CANVAS_W; x += 28) {
      g.moveTo(x + 0.5, 0);
      g.lineTo(x + 0.5, CANVAS_H);
    }
    for (let y = 0; y <= CANVAS_H; y += 28) {
      g.moveTo(0, y + 0.5);
      g.lineTo(CANVAS_W, y + 0.5);
    }
    g.stroke();

    const glowA = g.createRadialGradient(88, 168, 10, 88, 168, 190);
    glowA.addColorStop(0, 'rgba(44,138,178,0.20)');
    glowA.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glowA;
    g.fillRect(0, 34, 200, 270);

    const glowB = g.createRadialGradient(402, 120, 8, 402, 120, 150);
    glowB.addColorStop(0, 'rgba(74,196,170,0.12)');
    glowB.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glowB;
    g.fillRect(315, 36, 245, 152);
    g.restore();
  }

  function drawTopBanners(g, info, inflow) {
    const isWarn = info.mode === 'warning';
    const isCrest = info.mode === 'crest';
    const pulse = 0.5 + 0.5 * Math.sin(visualClock * 8);
    const color = isWarn ? '#ffd166' : isCrest ? '#ff8d7d' : '#7fe3cf';
    const border = isWarn
      ? `rgba(255,209,102,${0.45 + 0.35 * pulse})`
      : isCrest
        ? `rgba(255,141,125,${0.5 + 0.3 * pulse})`
        : 'rgba(127,227,207,0.35)';
    const status = isWarn ? '洪峰将至!' : isCrest ? '洪峰过境!' : '稳态调度中';

    g.save();
    // 上游预警徽章
    fillRoundRect(g, 10, 8, 192, 26, 8, 'rgba(6,18,26,0.88)', border, 1.2);
    g.beginPath();
    g.arc(23, 21, 3.2, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    if (isWarn || isCrest) {
      g.beginPath();
      g.arc(23, 21, 5.2 + pulse * 2, 0, Math.PI * 2);
      g.strokeStyle = border;
      g.lineWidth = 1.2;
      g.stroke();
    }
    g.font = `800 11.5px ${FONT}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(status, 32, 21.5);

    let subText = '上游水情平稳';
    if (isWarn) subText = `${info.remain.toFixed(1)}s 后到峰`;
    else if (isCrest) subText = `峰值 ${Math.round(inflow)} m³/s`;
    g.font = `600 9.5px ${FONT}`;
    g.textAlign = 'right';
    g.fillStyle = 'rgba(210,236,242,0.8)';
    g.fillText(subText, 194, 21.5);

    // 顶部中央剖面标注
    g.font = `600 9.5px ${FONT}`;
    g.textAlign = 'center';
    g.fillStyle = 'rgba(165,215,230,0.55)';
    g.fillText('实时水力学', 260, 21.5);

    // 顶部右侧来水遥测
    fillRoundRect(g, 326, 8, 226, 26, 8, 'rgba(6,18,26,0.82)', 'rgba(120,200,215,0.26)', 1);
    g.textAlign = 'left';
    g.font = `800 11px ${FONT}`;
    g.fillStyle = color;
    g.fillText(status, 338, 21.5);
    g.textAlign = 'right';
    g.font = `700 10px ${FONT}`;
    g.fillStyle = '#c9f1ff';
    g.fillText(`来水 ${Math.round(inflow)} m³/s`, 544, 21.5);
    g.restore();
  }

  function drawReservoir(g, inflow) {
    const surfaceY = levelToY(level);
    const ySafeHi = levelToY(LEVEL_SAFE_HI);
    const ySafeLo = levelToY(LEVEL_SAFE_LO);
    const yFlood = levelToY(LEVEL_FLOOD_LINE);
    const yDrought = levelToY(LEVEL_DROUGHT_LINE);
    const floodPulse = 0.5 + 0.5 * Math.sin(visualClock * 7);
    const waveY = (x) => surfaceY + Math.sin(x * 0.058 + visualClock * 2.1) * 2.2 + Math.sin(x * 0.127 - visualClock * 1.35) * 1.1;

    g.save();
    g.beginPath();
    g.rect(0, 38, DAM_X0, CANVAS_H - 38);
    g.clip();

    // 剖面底色与安全库容带
    const back = g.createLinearGradient(0, 38, 0, CANVAS_H);
    back.addColorStop(0, 'rgba(8,24,34,0.48)');
    back.addColorStop(1, 'rgba(5,18,26,0.82)');
    g.fillStyle = back;
    g.fillRect(0, 38, DAM_X0, CANVAS_H - 38);

    g.fillStyle = 'rgba(76,214,148,0.09)';
    g.fillRect(0, ySafeHi, DAM_X0, ySafeLo - ySafeHi);
    g.save();
    g.strokeStyle = 'rgba(110,228,170,0.34)';
    g.lineWidth = 1;
    g.setLineDash([4, 4]);
    g.beginPath();
    g.moveTo(0, ySafeHi + 0.5);
    g.lineTo(DAM_X0, ySafeHi + 0.5);
    g.moveTo(0, ySafeLo + 0.5);
    g.lineTo(DAM_X0, ySafeLo + 0.5);
    g.stroke();
    g.restore();

    // 库水水体
    const floodK = clamp((level - 80) / 12, 0, 1);
    const lowK = clamp((24 - level) / 12, 0, 1);
    const wg = g.createLinearGradient(0, surfaceY, 0, CANVAS_H);
    if (floodK > 0) {
      wg.addColorStop(0, `rgba(${Math.round(82 + 110 * floodK)}, ${Math.round(174 - 40 * floodK)}, ${Math.round(214 - 30 * floodK)}, 0.78)`);
      wg.addColorStop(1, `rgba(${Math.round(18 + 80 * floodK)}, ${Math.round(82 - 20 * floodK)}, ${Math.round(120 - 30 * floodK)}, 0.9)`);
    } else if (lowK > 0) {
      wg.addColorStop(0, 'rgba(120,168,176,0.66)');
      wg.addColorStop(1, 'rgba(30,86,102,0.86)');
    } else {
      wg.addColorStop(0, 'rgba(82,174,214,0.68)');
      wg.addColorStop(1, 'rgba(13,70,106,0.88)');
    }
    g.beginPath();
    g.moveTo(0, CANVAS_H);
    g.lineTo(0, waveY(0));
    for (let x = 4; x <= DAM_X0; x += 4) g.lineTo(x, waveY(x));
    g.lineTo(DAM_X0, CANVAS_H);
    g.closePath();
    g.fillStyle = wg;
    g.fill();

    // 水下暗流虚线与水面高光
    g.save();
    g.strokeStyle = 'rgba(170,230,248,0.14)';
    g.lineWidth = 1.2;
    g.setLineDash([11, 15]);
    g.lineDashOffset = -visualClock * (22 + inflow * 0.6);
    for (let k = 0; k < 4; k += 1) {
      const ly = surfaceY + 22 + k * 26;
      if (ly > 299) continue;
      g.beginPath();
      g.moveTo(0, ly);
      g.lineTo(DAM_X0, ly + 2);
      g.stroke();
    }
    g.restore();

    g.save();
    g.strokeStyle = level > LEVEL_FLOOD_LINE ? `rgba(255,196,186,${0.78 + 0.2 * floodPulse})` : 'rgba(196,244,255,0.84)';
    g.lineWidth = level > LEVEL_FLOOD_LINE ? 2.2 : 1.6;
    g.beginPath();
    for (let x = 0; x <= DAM_X0; x += 4) {
      const yy = waveY(x);
      if (x === 0) g.moveTo(x, yy);
      else g.lineTo(x, yy);
    }
    g.stroke();
    g.restore();

    // 洪水位与枯水位警戒线
    g.save();
    g.strokeStyle = level > LEVEL_FLOOD_LINE ? `rgba(255,116,102,${0.65 + 0.3 * floodPulse})` : 'rgba(255,116,102,0.62)';
    g.lineWidth = level > LEVEL_FLOOD_LINE ? 2 : 1.5;
    g.setLineDash([7, 5]);
    g.beginPath();
    g.moveTo(0, yFlood + 0.5);
    g.lineTo(DAM_X0, yFlood + 0.5);
    g.stroke();
    g.strokeStyle = 'rgba(240,193,86,0.6)';
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(0, yDrought + 0.5);
    g.lineTo(DAM_X0, yDrought + 0.5);
    g.stroke();
    g.restore();

    // 靠坝水尺刻度
    g.save();
    g.strokeStyle = 'rgba(180,228,240,0.26)';
    g.lineWidth = 1;
    g.beginPath();
    for (let p = 0; p <= 100; p += 10) {
      const ty = levelToY(p);
      const len = p % 50 === 0 ? 8 : 4;
      g.moveTo(DAM_X0 - len, ty + 0.5);
      g.lineTo(DAM_X0 - 1, ty + 0.5);
    }
    g.stroke();
    g.restore();

    // 库区文字标签
    drawCanvasTag(g, '安全库容 35~78%', 8, ySafeHi + 3, {
      color: '#9ff0c6',
      border: 'rgba(110,228,170,0.35)',
      bg: 'rgba(6,24,22,0.72)',
      font: `600 9px ${FONT}`,
      h: 16,
      padX: 6,
    });
    drawCanvasTag(g, '洪水位 86%', 8, yFlood - 19, {
      color: '#ffb2a5',
      border: 'rgba(255,126,110,0.5)',
      bg: 'rgba(30,10,12,0.78)',
      font: `700 9.5px ${FONT}`,
      h: 16,
      padX: 6,
    });
    drawCanvasTag(g, '枯水位 22%', 8, yDrought + 4, {
      color: '#f4d18a',
      border: 'rgba(240,193,86,0.42)',
      bg: 'rgba(28,22,8,0.72)',
      font: `600 9.5px ${FONT}`,
      h: 16,
      padX: 6,
    });

    const levelY = clamp(surfaceY - 24, 38, 276);
    drawCanvasTag(g, `库水位 ${Math.round(level)}%`, 126, levelY, {
      color: level > LEVEL_FLOOD_LINE || level < LEVEL_DROUGHT_LINE ? '#ffd7cf' : '#e8fbff',
      border: level > LEVEL_FLOOD_LINE || level < LEVEL_DROUGHT_LINE
        ? `rgba(255,126,110,${0.55 + 0.3 * floodPulse})`
        : 'rgba(160,230,250,0.35)',
      bg: 'rgba(5,20,28,0.76)',
      font: `700 9.5px ${FONT}`,
      h: 17,
      padX: 6,
    });

    // 来水标签与动态箭头
    const inW = drawCanvasTag(g, `来水 ${Math.round(inflow)} m³/s`, 8, 40, {
      color: '#c8f2ff',
      border: 'rgba(110,206,235,0.46)',
      bg: 'rgba(6,20,28,0.82)',
      font: `700 10.5px ${FONT}`,
      h: 19,
      padX: 7,
    });
    const ax0 = 8 + inW + 6;
    const ax1 = 186;
    if (ax1 - ax0 > 16) {
      g.save();
      g.strokeStyle = 'rgba(126,214,238,0.7)';
      g.lineWidth = 1.5;
      g.setLineDash([5, 4]);
      g.lineDashOffset = -visualClock * (18 + inflow * 0.55);
      g.beginPath();
      g.moveTo(ax0, 49.5);
      g.lineTo(ax1 - 5, 49.5);
      g.stroke();
      g.setLineDash([]);
      g.beginPath();
      g.moveTo(ax1, 49.5);
      g.lineTo(ax1 - 7, 45.5);
      g.lineTo(ax1 - 7, 53.5);
      g.closePath();
      g.fillStyle = 'rgba(126,214,238,0.85)';
      g.fill();
      g.restore();
    }

    g.font = `600 9px ${FONT}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(180,225,235,0.38)';
    g.fillText('上游水库', 10, 297);
    g.restore();
  }

  function drawDam(g) {
    g.save();

    // 坝基阴影
    g.beginPath();
    g.ellipse(256, 293, 74, 7, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fill();

    // 混凝土重力坝剖面
    const bodyGrad = g.createLinearGradient(DAM_X0, 0, DAM_X1, 0);
    bodyGrad.addColorStop(0, '#334e58');
    bodyGrad.addColorStop(0.45, '#29424b');
    bodyGrad.addColorStop(1, '#1a2e36');
    g.beginPath();
    g.moveTo(197, DAM_TOP);
    g.lineTo(313, DAM_TOP);
    g.lineTo(318, DAM_BOTTOM);
    g.lineTo(192, DAM_BOTTOM);
    g.closePath();
    g.fillStyle = bodyGrad;
    g.fill();
    g.strokeStyle = 'rgba(174,222,233,0.38)';
    g.lineWidth = 1.2;
    g.stroke();

    // 坝体分缝
    g.save();
    g.beginPath();
    g.rect(196, DAM_TOP, 118, DAM_BOTTOM - DAM_TOP);
    g.clip();
    g.strokeStyle = 'rgba(195,230,238,0.08)';
    g.lineWidth = 1;
    g.beginPath();
    for (let yy = DAM_TOP + 18; yy < DAM_BOTTOM; yy += 22) {
      g.moveTo(192, yy + 0.5);
      g.lineTo(319, yy + 0.5);
    }
    for (let xx = 205; xx < 315; xx += 18) {
      g.moveTo(xx + 0.5, DAM_TOP);
      g.lineTo(xx + 0.5, DAM_BOTTOM);
    }
    g.stroke();
    g.restore();

    // 坝顶启闭机平台
    fillRoundRect(g, 190, 50, 130, 9, 3, '#506d77', 'rgba(190,232,240,0.45)', 1);
    g.fillStyle = 'rgba(14,30,38,0.6)';
    g.fillRect(193, 58, 124, 3);

    for (const def of GATE_DEFS) {
      const cx = def.cx;
      const open = clamp(openAnim[def.key], 0, 1);
      const slabBottom = GATE_BOTTOM - open * GATE_H;
      const slabTop = slabBottom - GATE_H;

      // 闸槽
      g.fillStyle = '#06141b';
      g.fillRect(cx - 13, SHAFT_TOP, 26, GATE_BOTTOM - SHAFT_TOP + 1);
      g.strokeStyle = 'rgba(150,205,220,0.30)';
      g.lineWidth = 1;
      g.strokeRect(cx - 13.5, SHAFT_TOP + 0.5, 27, GATE_BOTTOM - SHAFT_TOP + 1);

      // 导轨
      g.strokeStyle = 'rgba(190,225,235,0.22)';
      g.beginPath();
      g.moveTo(cx - 15.5, SHAFT_TOP);
      g.lineTo(cx - 15.5, GATE_BOTTOM + 1);
      g.moveTo(cx + 15.5, SHAFT_TOP);
      g.lineTo(cx + 15.5, GATE_BOTTOM + 1);
      g.stroke();

      // 闸门下方过水通道
      const waterH = GATE_BOTTOM - slabBottom;
      if (waterH > 0.4) {
        const wgrad = g.createLinearGradient(0, slabBottom, 0, GATE_BOTTOM);
        wgrad.addColorStop(0, `rgba(${def.rgb},0.88)`);
        wgrad.addColorStop(1, 'rgba(22,108,155,0.92)');
        g.fillStyle = wgrad;
        g.fillRect(cx - 12, slabBottom, 24, waterH);

        g.save();
        g.beginPath();
        g.rect(cx - 12, slabBottom, 24, waterH);
        g.clip();
        g.strokeStyle = 'rgba(235,252,255,0.55)';
        g.lineWidth = 1.4;
        g.setLineDash([5, 7]);
        g.lineDashOffset = -visualClock * (50 + open * 40);
        for (let k = -1; k < 3; k += 1) {
          const yy = slabBottom + ((visualClock * 32 + k * 18) % (waterH + 12));
          g.beginPath();
          g.moveTo(cx - 10, yy);
          g.lineTo(cx + 10, yy + 4);
          g.stroke();
        }
        g.restore();

        g.strokeStyle = 'rgba(230,250,255,0.75)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(cx - 11, slabBottom + 0.8);
        g.lineTo(cx + 11, slabBottom + 0.8);
        g.stroke();
      }

      // 钢闸门门叶（随开启度上下滑动）
      const sg = g.createLinearGradient(cx - 11, 0, cx + 11, 0);
      sg.addColorStop(0, '#8da4ae');
      sg.addColorStop(0.28, '#708892');
      sg.addColorStop(0.6, '#4e6570');
      sg.addColorStop(1, '#2f434d');
      g.fillStyle = sg;
      g.fillRect(cx - 11, slabTop, 22, GATE_H);
      g.strokeStyle = 'rgba(220,242,248,0.55)';
      g.lineWidth = 1;
      g.strokeRect(cx - 11.5, slabTop + 0.5, 23, GATE_H - 1);

      g.strokeStyle = 'rgba(16,34,42,0.5)';
      g.beginPath();
      for (let ry = slabTop + 18; ry < slabBottom - 6; ry += 20) {
        g.moveTo(cx - 10, ry);
        g.lineTo(cx + 10, ry);
      }
      g.stroke();

      g.fillStyle = def.color;
      g.fillRect(cx - 10.5, slabBottom - 4, 21, 3);

      g.font = `800 12px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = 'rgba(9,24,31,0.86)';
      g.fillText(String(def.no), cx, slabTop + 12);

      // 坝顶小型启闭机与吊索
      fillRoundRect(g, cx - 10, 62, 20, 12, 3, '#213a45', def.color, 1);
      g.strokeStyle = 'rgba(205,232,240,0.35)';
      g.beginPath();
      g.moveTo(cx, 74);
      g.lineTo(cx, Math.min(GATE_BOTTOM, slabTop + 1));
      g.stroke();
      g.beginPath();
      g.arc(cx, 68, 2.2, 0, Math.PI * 2);
      g.fillStyle = def.color;
      g.fill();

      // 底部闸名与开启度
      g.font = `700 8.5px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = def.color;
      g.globalAlpha = 0.94;
      g.fillText(`${def.no}号 ${gates[def.key]}%`, cx, 298);
      g.globalAlpha = 1;
    }

    g.restore();
  }

  function drawWaterJet(g, {
    x,
    y,
    length,
    thickness,
    endY,
    colorStart,
    colorMid,
    speed,
  }) {
    const endX = x + length;
    const qx = x + length * 0.5;
    const qy = y - 4 - thickness * 0.5;
    const grad = g.createLinearGradient(x, y, endX, endY);
    grad.addColorStop(0, colorStart);
    grad.addColorStop(0.55, colorMid);
    grad.addColorStop(1, 'rgba(140,220,245,0.12)');

    g.save();
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x, y - thickness / 2);
    g.quadraticCurveTo(qx, qy, endX, endY - 1.5);
    g.quadraticCurveTo(qx, qy + thickness, x, y + thickness / 2);
    g.closePath();
    g.fill();

    g.strokeStyle = 'rgba(240,253,255,0.85)';
    g.lineWidth = 1.4;
    g.lineCap = 'round';
    for (let k = 0; k < 4; k += 1) {
      const f = (visualClock * speed + k * 0.27) % 1;
      const inv = 1 - f;
      const px = inv * inv * x + 2 * inv * f * qx + f * f * endX;
      const py = inv * inv * y + 2 * inv * f * qy + f * f * endY;
      const dx = 2 * inv * (qx - x) + 2 * f * (endX - qx);
      const dy = 2 * inv * (qy - y) + 2 * f * (endY - qy);
      const dl = Math.hypot(dx, dy) || 1;
      const tx = dx / dl;
      const ty = dy / dl;
      g.globalAlpha = Math.sin(Math.PI * f) * 0.75;
      g.beginPath();
      g.moveTo(px - tx * 4, py - ty * 4);
      g.lineTo(px + tx * 5, py + ty * 5);
      g.stroke();
    }
    g.restore();
  }

  function drawRightRegion(g, flows) {
    const downY = downSurfaceY(downAnim);
    const downPct = Math.round(clamp(downAnim, 0, 1) * 100);
    const turbineFlow = flows.turbine;
    const optimal = isOptimalFlow(turbineFlow);
    const cav = turbineFlow > CAVITATION_FLOW + 1e-6;
    const low = turbineFlow > 1e-6 && turbineFlow < TURBINE_OPT_LO - 1e-6;
    const pulse = 0.5 + 0.5 * Math.sin(visualClock * 16);
    const flowColor = cav ? '#ff6b5e' : optimal ? '#62e5c6' : turbineFlow > 0 ? '#e7bd63' : '#4f6f79';
    const displayPower = started ? powerMWFor(turbineFlow) : 0;

    // 下游河道尾水
    g.save();
    g.beginPath();
    g.rect(DAM_X1, POOL_TOP, CANVAS_W - DAM_X1, CANVAS_H - POOL_TOP);
    g.clip();
    g.fillStyle = 'rgba(5,16,22,0.5)';
    g.fillRect(DAM_X1, POOL_TOP, CANVAS_W - DAM_X1, CANVAS_H - POOL_TOP);

    const downWave = (x) => downY + Math.sin(x * 0.06 + visualClock * 1.8) * 1.6 + Math.sin(x * 0.14 - visualClock * 1.1) * 0.8;
    const pg = g.createLinearGradient(0, downY, 0, CANVAS_H);
    pg.addColorStop(0, 'rgba(78,170,208,0.68)');
    pg.addColorStop(1, 'rgba(12,64,94,0.9)');
    g.beginPath();
    g.moveTo(DAM_X1, CANVAS_H);
    g.lineTo(DAM_X1, downWave(DAM_X1));
    for (let x = DAM_X1 + 4; x <= CANVAS_W; x += 4) g.lineTo(x, downWave(x));
    g.lineTo(CANVAS_W, CANVAS_H);
    g.closePath();
    g.fillStyle = pg;
    g.fill();

    g.save();
    g.strokeStyle = 'rgba(190,240,252,0.7)';
    g.lineWidth = 1.4;
    g.beginPath();
    for (let x = DAM_X1; x <= CANVAS_W; x += 4) {
      const yy = downWave(x);
      if (x === DAM_X1) g.moveTo(x, yy);
      else g.lineTo(x, yy);
    }
    g.stroke();
    g.restore();

    g.save();
    g.strokeStyle = 'rgba(165,228,248,0.14)';
    g.lineWidth = 1.1;
    g.setLineDash([10, 14]);
    g.lineDashOffset = -visualClock * (20 + flows.total * 0.5);
    for (let k = 0; k < 4; k += 1) {
      const ly = downY + 12 + k * 13;
      if (ly > 301) continue;
      g.beginPath();
      g.moveTo(DAM_X1 + 2, ly);
      g.lineTo(CANVAS_W - 2, ly);
      g.stroke();
    }
    g.restore();

    g.strokeStyle = 'rgba(150,205,220,0.18)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(DAM_X1, POOL_TOP + 0.5);
    g.lineTo(CANVAS_W, POOL_TOP + 0.5);
    g.stroke();
    g.restore();

    // 水轮发电机组面板
    const panelGrad = g.createLinearGradient(326, 40, 552, 180);
    panelGrad.addColorStop(0, 'rgba(8,24,33,0.92)');
    panelGrad.addColorStop(1, 'rgba(10,33,42,0.88)');
    fillRoundRect(g, 326, 40, 226, 140, 9, panelGrad, 'rgba(125,200,215,0.28)', 1);

    // 压力钢管（引水至水轮机）
    fillRoundRect(g, 313, 113.5, 48, 15, 4, 'rgba(12,33,42,0.96)', 'rgba(150,210,225,0.35)', 1);
    const pipeGrad = g.createLinearGradient(0, 115, 0, 127);
    pipeGrad.addColorStop(0, 'rgba(25,62,76,0.9)');
    pipeGrad.addColorStop(1, 'rgba(8,24,32,0.95)');
    fillRoundRect(g, 315.5, 115.5, 43, 11, 2.5, pipeGrad, null);
    if (turbineFlow > 0.3) {
      g.save();
      g.beginPath();
      g.rect(316, 116, 42, 10);
      g.clip();
      g.strokeStyle = flowColor;
      g.globalAlpha = started ? 0.72 + 0.24 * Math.sin(visualClock * 9) : 0.35;
      g.lineWidth = 3;
      g.lineCap = 'round';
      g.setLineDash([6, 8]);
      g.lineDashOffset = -visualClock * (26 + turbineFlow * 3.2);
      g.beginPath();
      g.moveTo(313, 121);
      g.lineTo(360, 121);
      g.stroke();
      g.restore();
    }

    // 尾水管（水轮机排至下游）
    const tubeBottom = clamp(downY + 10, 250, 294);
    fillRoundRect(g, 383.5, 153, 17, tubeBottom - 153, 4, 'rgba(12,33,42,0.94)', 'rgba(150,210,225,0.3)', 1);
    const draftGrad = g.createLinearGradient(385, 0, 399, 0);
    draftGrad.addColorStop(0, 'rgba(8,24,32,0.95)');
    draftGrad.addColorStop(0.5, 'rgba(25,62,76,0.9)');
    draftGrad.addColorStop(1, 'rgba(8,24,32,0.95)');
    fillRoundRect(g, 385.5, 155, 13, Math.max(2, tubeBottom - 157), 2, draftGrad, null);
    if (turbineFlow > 0.3) {
      g.save();
      g.beginPath();
      g.rect(386, 156, 12, Math.max(1, tubeBottom - 158));
      g.clip();
      g.strokeStyle = flowColor;
      g.globalAlpha = started ? 0.72 : 0.35;
      g.lineWidth = 3;
      g.lineCap = 'round';
      g.setLineDash([6, 9]);
      g.lineDashOffset = -visualClock * (30 + turbineFlow * 3.4);
      g.beginPath();
      g.moveTo(392, 154);
      g.lineTo(392, tubeBottom);
      g.stroke();
      g.restore();
    }

    // 水轮机转轮
    const tcx = 392;
    const tcy = 121;
    g.save();
    g.beginPath();
    g.arc(tcx, tcy, 37, 0, Math.PI * 2);
    g.fillStyle = '#0c222c';
    g.fill();
    g.strokeStyle = 'rgba(180,226,238,0.5)';
    g.lineWidth = 2;
    g.stroke();

    g.fillStyle = 'rgba(180,222,235,0.55)';
    for (let k = 0; k < 10; k += 1) {
      const a = (k / 10) * Math.PI * 2 + 0.15;
      g.beginPath();
      g.arc(tcx + Math.cos(a) * 32.2, tcy + Math.sin(a) * 32.2, 1.5, 0, Math.PI * 2);
      g.fill();
    }

    const ringAlpha = !started ? 0.42 : cav ? 0.55 + 0.45 * pulse : optimal ? 0.92 : turbineFlow > 0 ? 0.72 : 0.35;
    g.save();
    g.shadowColor = flowColor;
    g.shadowBlur = started && (optimal || cav) ? 15 : 6;
    g.beginPath();
    g.arc(tcx, tcy, 29, 0, Math.PI * 2);
    const ringGrad = g.createRadialGradient(tcx - 8, tcy - 9, 4, tcx, tcy, 30);
    ringGrad.addColorStop(0, 'rgba(220,255,248,0.92)');
    ringGrad.addColorStop(0.55, flowColor);
    ringGrad.addColorStop(1, 'rgba(8,28,36,0.95)');
    g.globalAlpha = ringAlpha;
    g.fillStyle = ringGrad;
    g.fill();
    g.restore();

    g.save();
    g.translate(tcx, tcy);
    g.rotate(turbineAngle);
    for (let k = 0; k < 8; k += 1) {
      g.save();
      g.rotate((k * Math.PI * 2) / 8);
      g.beginPath();
      g.moveTo(6, 0);
      g.quadraticCurveTo(15, -7, 27, -5);
      g.quadraticCurveTo(19, 3, 8, 5);
      g.closePath();
      g.fillStyle = 'rgba(7,26,34,0.86)';
      g.fill();
      g.strokeStyle = 'rgba(225,250,250,0.75)';
      g.lineWidth = 1;
      g.stroke();
      g.restore();
    }
    g.beginPath();
    g.arc(0, 0, 8.5, 0, Math.PI * 2);
    g.fillStyle = '#0b2029';
    g.fill();
    g.strokeStyle = flowColor;
    g.lineWidth = 2;
    g.stroke();
    g.beginPath();
    g.arc(0, 0, 2.8, 0, Math.PI * 2);
    g.fillStyle = flowColor;
    g.fill();
    g.restore();
    g.restore();

    // 面板读数与稳态进度条
    g.save();
    g.textBaseline = 'middle';
    g.font = `700 10px ${FONT}`;
    g.textAlign = 'left';
    g.fillStyle = '#d3edf4';
    g.fillText('水轮发电机组', 336, 53);
    g.font = `600 8.5px ${FONT}`;
    g.textAlign = 'right';
    g.fillStyle = '#7fcdbf';
    g.fillText('最优 25~48', 546, 53);

    g.textAlign = 'left';
    g.font = `600 9.5px ${FONT}`;
    g.fillStyle = '#98c2cf';
    g.fillText('泵站出力', 438, 70);
    g.font = `800 23px ${FONT}`;
    g.fillStyle = cav && started && pulse > 0.5 ? '#ff9b90' : '#f1fbff';
    g.fillText(displayPower.toFixed(1), 438, 92);
    g.font = `700 10px ${FONT}`;
    g.fillStyle = '#9dd6e2';
    g.textAlign = 'right';
    g.fillText('MW', 545, 98);

    g.textAlign = 'left';
    g.font = `600 9.5px ${FONT}`;
    g.fillStyle = optimal ? '#8ff0d8' : (low || cav || !started) ? '#e9c77d' : '#93b9c5';
    g.fillText(`涡轮 ${turbineFlow.toFixed(0)} m³/s`, 438, 111);

    let statusTxt = '待并网';
    let statusCol = '#8fb5c2';
    if (started) {
      if (cav) {
        statusTxt = '空化告警!';
        statusCol = `rgba(255,111,97,${0.55 + 0.45 * pulse})`;
      } else if (optimal) {
        statusTxt = '高效发电';
        statusCol = '#74e9cc';
      } else if (low) {
        statusTxt = '流量偏低';
        statusCol = '#f0c36a';
      } else if (turbineFlow <= 0.01) {
        statusTxt = '发电停机';
        statusCol = '#93b9c5';
      } else {
        statusTxt = '偏离高效区';
        statusCol = '#f0c36a';
      }
      if (paused) {
        statusTxt = '调度暂停';
        statusCol = '#f0c36a';
      }
    }
    g.font = `700 10.5px ${FONT}`;
    g.fillStyle = statusCol;
    g.fillText(statusTxt, 438, 129);

    g.font = `600 9.5px ${FONT}`;
    g.fillStyle = '#98c2cf';
    g.fillText('系统稳态', 438, 147);
    const sc = liveScore();
    g.font = `700 10.5px ${FONT}`;
    g.textAlign = 'right';
    g.fillStyle = sc >= 78 ? '#8ff0d8' : sc >= 60 ? '#f0c36a' : '#ff9a8d';
    g.fillText(`${sc}/100`, 546, 147);

    fillRoundRect(g, 438, 154, 108, 8, 4, 'rgba(4,16,23,0.9)', 'rgba(140,200,215,0.22)', 1);
    const barCol = sc >= 78 ? '#5fe0c2' : sc >= 60 ? '#e6ba5c' : '#ef6b5e';
    const fillW = Math.max(0, (sc / 100) * 108);
    if (fillW > 0.5) {
      g.beginPath();
      g.roundRect(438, 154, Math.max(4, fillW), 8, 4);
      g.fillStyle = barCol;
      g.fill();
    }
    g.restore();

    // 溢洪闸喷射水舌
    if (openAnim.spillGate > 0.015) {
      const o = openAnim.spillGate;
      const jetY = 278 - o * 62;
      const len = 42 + o * 38;
      const endY = Math.max(downY + 4, jetY + 4);
      drawWaterJet(g, {
        x: 313,
        y: jetY,
        length: len,
        thickness: 4 + o * 6,
        endY,
        colorStart: 'rgba(232,250,255,0.92)',
        colorMid: 'rgba(132,212,238,0.7)',
        speed: 1.45 + o * 0.9,
      });
      g.save();
      g.strokeStyle = 'rgba(200,242,255,0.5)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(313 + len, endY + 2, 7 + o * 5, 2.5, 0, Math.PI, Math.PI * 2);
      g.stroke();
      g.restore();
    }

    // 生态补水闸喷射水舌
    if (openAnim.ecoGate > 0.015) {
      const o = openAnim.ecoGate;
      const jetY = 281 - o * 19;
      const len = 78 + o * 74;
      const endY = Math.max(downY + 7, jetY + 3);
      drawWaterJet(g, {
        x: 313,
        y: jetY,
        length: len,
        thickness: 3 + o * 4,
        endY,
        colorStart: 'rgba(170,240,255,0.88)',
        colorMid: 'rgba(84,196,238,0.62)',
        speed: 1.2 + o * 0.7,
      });
    }

    // 生态流量指示卡
    const ecoOk = flows.eco >= ECO_TARGET - 1e-6;
    const ecoCol = ecoOk ? '#7fe6d0' : '#ffab7c';
    const ecoBorder = ecoOk ? 'rgba(127,227,207,0.45)' : `rgba(255,171,124,${0.45 + 0.3 * pulse})`;
    fillRoundRect(g, 452, 190, 100, 38, 7, 'rgba(5,18,26,0.86)', ecoBorder, 1);
    g.beginPath();
    g.arc(462, 202, 2.6, 0, Math.PI * 2);
    g.fillStyle = ecoCol;
    g.fill();
    g.font = `700 10px ${FONT}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = ecoCol;
    g.fillText(ecoOk ? '生态流量 达标' : '生态流量 偏低', 468, 202);
    g.font = `600 9px ${FONT}`;
    g.fillStyle = '#bcdde6';
    g.fillText(`渠道 ${flows.eco.toFixed(0)}/${ECO_TARGET} m³/s`, 461, 217);

    g.font = `700 9px ${FONT}`;
    g.textAlign = 'left';
    g.fillStyle = 'rgba(217,243,250,0.8)';
    g.fillText(`下游水位 ${downPct}%`, 322, 297);
  }

  function drawOvertopping(g) {
    if (level <= LEVEL_FLOOD_LINE) return;
    const k = clamp((level - LEVEL_FLOOD_LINE) / (100 - LEVEL_FLOOD_LINE), 0, 1);
    const pulse = 0.5 + 0.5 * Math.sin(visualClock * 9);
    const downY = downSurfaceY(downAnim);

    g.save();
    g.globalAlpha = 0.28 + 0.5 * k + 0.12 * pulse;
    const sheetGrad = g.createLinearGradient(0, 44, 0, 242);
    sheetGrad.addColorStop(0, 'rgba(210,247,255,0.92)');
    sheetGrad.addColorStop(0.35, 'rgba(122,210,238,0.75)');
    sheetGrad.addColorStop(1, 'rgba(95,190,228,0.15)');
    g.fillStyle = sheetGrad;

    // 漫过坝顶的水舌
    g.beginPath();
    g.moveTo(190, 50);
    for (let x = 190; x <= 318; x += 8) {
      g.lineTo(x, 48.5 + Math.sin(x * 0.11 + visualClock * 5.2) * (1.5 + k * 1.6));
    }
    g.lineTo(318, 58);
    g.lineTo(190, 58);
    g.closePath();
    g.fill();

    // 沿坝体下游面倾泻的水幕
    g.beginPath();
    g.moveTo(310, 50);
    g.lineTo(322, 50);
    for (let yy = 50; yy <= downY + 4; yy += 7) {
      const px = 322 + Math.sin(yy * 0.17 - visualClock * 6) * (2.2 + k * 1.6) + k * 5;
      g.lineTo(px, yy);
    }
    g.lineTo(320, downY + 4);
    g.lineTo(312, 54);
    g.closePath();
    g.fill();

    g.globalAlpha = 0.5 + 0.2 * pulse;
    g.strokeStyle = 'rgba(240,253,255,0.85)';
    g.lineWidth = 1.3;
    g.setLineDash([8, 8]);
    g.lineDashOffset = -visualClock * 70;
    g.beginPath();
    for (let sx = 313; sx <= 323; sx += 5) {
      g.moveTo(sx, 54);
      g.lineTo(sx + k * 3, downY);
    }
    g.stroke();
    g.restore();

    // 漫坝风险警示
    const label = '漫坝风险!';
    g.save();
    g.font = `800 10.5px ${FONT}`;
    const w = g.measureText(label).width + 16;
    g.globalAlpha = 0.78 + 0.22 * pulse;
    fillRoundRect(g, 260 - w / 2, 36, w, 18, 6, 'rgba(54,12,12,0.88)', 'rgba(255,120,105,0.8)', 1.2);
    g.fillStyle = '#ffb0a4';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, 260, 45.5);
    g.restore();
  }

  function drawRibbon(g, text, color, bg, border) {
    g.save();
    g.font = `600 11px ${FONT}`;
    const w = Math.max(220, g.measureText(text).width + 34);
    const x = 280 - w / 2;
    fillRoundRect(g, x, 276, w, 22, 11, bg, border, 1);
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 280, 287.5);
    g.restore();
  }

  function drawResultOverlay(g) {
    if (!resultData) return;
    const { rating, safety, power, eco, energy } = resultData;
    const badgeCol = rating.grade === 'S'
      ? '#f0be4a'
      : rating.grade === 'A'
        ? '#4ec9a8'
        : rating.grade === 'B'
          ? '#58a6c4'
          : '#d65a4e';

    g.save();
    g.fillStyle = 'rgba(10, 20, 26, 0.88)';
    g.fillRect(0, 0, CANVAS_W, CANVAS_H);
    g.strokeStyle = 'rgba(120,200,215,0.16)';
    g.lineWidth = 1;
    g.strokeRect(8.5, 8.5, CANVAS_W - 17, CANVAS_H - 17);

    g.font = `600 9.5px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(160,210,225,0.55)';
    g.fillText('大禹治水 · 40 秒调度结算', 280, 23);

    // 评级徽章
    g.save();
    g.shadowColor = badgeCol;
    g.shadowBlur = 20;
    g.beginPath();
    g.arc(280, 62, 29, 0, Math.PI * 2);
    g.fillStyle = badgeCol;
    g.fill();
    g.restore();
    g.save();
    g.globalAlpha = 0.4;
    g.beginPath();
    g.arc(280, 62, 34, 0, Math.PI * 2);
    g.strokeStyle = badgeCol;
    g.lineWidth = 2;
    g.stroke();
    g.restore();

    g.font = `800 32px ${FONT}`;
    g.fillStyle = '#0c1c22';
    g.fillText(rating.grade, 280, 64);

    g.font = `800 17px ${FONT}`;
    g.fillStyle = '#f0f9fb';
    g.fillText(`调度评级 ${rating.label} · ${rating.score} 分`, 280, 112);

    // 三项得分分解
    const cards = [
      { label: '防洪安全', val: `${safety}/40`, ratio: safety / MAX_SAFETY, col: '#5fe0c2', x: 112 },
      { label: '稳态发电', val: `${power}/35`, ratio: power / MAX_POWER, col: '#f0c35a', x: 230 },
      { label: '生态流量', val: `${eco}/25`, ratio: eco / MAX_ECO, col: '#6fc8ff', x: 348 },
    ];
    for (const c of cards) {
      fillRoundRect(g, c.x, 132, 100, 52, 8, 'rgba(17,40,50,0.88)', 'rgba(130,200,215,0.24)', 1);
      g.textAlign = 'left';
      g.font = `600 10px ${FONT}`;
      g.fillStyle = '#9dc5d1';
      g.fillText(c.label, c.x + 10, 146);
      g.textAlign = 'right';
      g.font = `800 13px ${FONT}`;
      g.fillStyle = c.col;
      g.fillText(c.val, c.x + 90, 148);
      fillRoundRect(g, c.x + 10, 163, 80, 6, 3, 'rgba(4,16,22,0.9)', null);
      const fw = clamp(c.ratio, 0, 1) * 80;
      if (fw > 0.5) {
        g.beginPath();
        g.roundRect(c.x + 10, 163, Math.max(3, fw), 6, 3);
        g.fillStyle = c.col;
        g.fill();
      }
    }

    g.textAlign = 'center';
    g.font = `600 11.5px ${FONT}`;
    g.fillStyle = '#9ed9ce';
    g.fillText(`累计发电 ${Math.round(energy)} MWh`, 280, 203);

    // 重开提示
    const prompt = '点击「再来一局」再次挑战';
    g.font = `700 12.5px ${FONT}`;
    const pw = g.measureText(prompt).width + 36;
    const promptCol = rating.passed ? '#ffd866' : '#ffb3a8';
    fillRoundRect(
      g,
      280 - pw / 2,
      220,
      pw,
      32,
      16,
      rating.passed ? 'rgba(255,216,102,0.10)' : 'rgba(255,150,135,0.10)',
      rating.passed ? 'rgba(255,216,102,0.55)' : 'rgba(255,150,135,0.55)',
      1.2,
    );
    g.fillStyle = promptCol;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(prompt, 280, 236.5);
    g.restore();
  }

  function render() {
    const g = view.ctx;
    const elapsed = elapsedSeconds();
    const inflow = inflowAt(elapsed);
    const info = crestInfoAt(elapsed);
    const flows = computeFlows();

    drawBackdrop(g);
    drawTopBanners(g, info, inflow);
    drawReservoir(g, inflow);
    drawDam(g);
    drawRightRegion(g, flows);
    drawOvertopping(g);
    particles.draw(g);

    if (!started && !ended) {
      drawRibbon(g, '空格开始 · 或点击闸门 / 按 Q W E 调闸', '#d9f7f4', 'rgba(8,24,32,0.86)', 'rgba(111,227,205,0.55)');
    } else if (paused && !ended) {
      drawRibbon(g, '已暂停 · 按空格或点「继续」恢复调度', '#ffe2a0', 'rgba(24,20,10,0.86)', 'rgba(255,209,102,0.5)');
    }

    drawResultOverlay(g);
  }

  // ---------- 输入事件 ----------
  view.canvas.addEventListener('pointerdown', (e) => {
    if (ended) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    if (ly < 58 || ly > 292) return;
    for (const def of GATE_DEFS) {
      if (Math.abs(lx - def.cx) <= 18) {
        stepGate(def, 1);
        return;
      }
    }
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat || ended) return;
      if (!started) startRun();
      else togglePause();
      return;
    }
    if (ended || e.repeat) return;
    switch (e.code) {
      case 'KeyQ': stepGate(GATE_DEFS[0], 1); break;
      case 'KeyA': stepGate(GATE_DEFS[0], -1); break;
      case 'KeyW': stepGate(GATE_DEFS[1], 1); break;
      case 'KeyS': stepGate(GATE_DEFS[1], -1); break;
      case 'KeyE': stepGate(GATE_DEFS[2], 1); break;
      case 'KeyD': stepGate(GATE_DEFS[2], -1); break;
      case 'KeyF': applyPreset('flood'); break;
      case 'KeyR': applyPreset('steady'); break;
      default: break;
    }
  }, { signal });

  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    update(dt);
    hudAcc += dt;
    if (hudAcc >= 0.08) {
      hudAcc = 0;
      syncHud();
    }
    if (!signal.aborted) {
      render();
      rafId = requestAnimationFrame(tick);
    }
  }

  signal.addEventListener('abort', () => cancelAnimationFrame(rafId), { once: true });

  resetState();
  render();
  rafId = requestAnimationFrame(tick);
}
