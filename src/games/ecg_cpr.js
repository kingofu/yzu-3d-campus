// 江阳路北 · 护理学院/医学院旗舰玩法：《急诊心电监护与 CPR》
import {
  computeRating,
  createArcadeHud,
  createHiDpiCanvas,
  createParticleSystem,
  playComboHitSfx,
  playFailTone,
  playHeartbeatSfx,
  playSuccessChord,
  triggerShake,
} from './core.js';

const TOTAL_BEATS = 18;
const BPM = 110;
const BEAT_PERIOD = 60 / BPM;
const COUNTIN_BEATS = 2;
const COUNTIN_TIME = COUNTIN_BEATS * BEAT_PERIOD;
const PERFECT_WINDOW = 0.080;
const GOOD_WINDOW = 0.155;
const EVENT_TIME_LIMIT = 4.0;

const TARGET_X = 120;
const TRACK_X0 = 42;
const TRACK_X1 = 360;
const TRACK_Y = 236;
const TRACK_TOP = 214;
const TRACK_H = 44;
const PPS = 185;
const PERFECT_PX = PERFECT_WINDOW * PPS;
const GOOD_PX = GOOD_WINDOW * PPS;
const ECG_BASE_Y = 86;
const ECG_AMP = 40;
const ECG_SPEED = 150;
const MAX_DEPTH_CM = 7;

const HINT_READY = '点击「胸外按压 / 空格」开始：踩准 110 BPM 金标按压 18 次，血氧下降按 O、室颤按 E';
const HINT_PLAY = '踩准 110 BPM 金标落入青瓷甜区时按压；血氧骤降按 O 给氧，室颤按 E 除颤';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function gauss(x, mu, sigma) {
  const d = (x - mu) / sigma;
  return Math.exp(-0.5 * d * d);
}

// 正常窦性心律 P-QRS-T 波形（u 为 0..1 心动周期相位）
function normalEcg(u) {
  return (
    0.14 * gauss(u, 0.10, 0.032) -
    0.16 * gauss(u, 0.225, 0.016) +
    0.95 * gauss(u, 0.248, 0.020) -
    0.24 * gauss(u, 0.272, 0.018) +
    0.26 * gauss(u, 0.42, 0.048)
  );
}

// 室颤波：不规则高频锯齿抖动
function vfibEcg(t) {
  return (
    Math.sin(t * 37) * 0.46 +
    Math.sin(t * 59 + 1.3) * 0.3 +
    Math.sin(t * 17 + 0.4) * 0.26
  ) * (0.62 + 0.38 * Math.sin(t * 7.3));
}

function drawHeart(g, cx, cy, scale, color, glow) {
  g.save();
  g.translate(cx, cy);
  g.scale(scale, scale);
  g.beginPath();
  g.moveTo(0, 14);
  g.bezierCurveTo(-22, -2, -16, -18, 0, -8);
  g.bezierCurveTo(16, -18, 22, -2, 0, 14);
  g.closePath();
  g.shadowColor = color;
  g.shadowBlur = glow;
  g.fillStyle = color;
  g.fill();
  g.shadowBlur = 0;
  g.strokeStyle = 'rgba(255, 230, 235, 0.55)';
  g.lineWidth = 1.4;
  g.stroke();
  g.restore();
}

export function renderEcgCpr(stageEl, game, ctx) {
  const { signal, finish, resetRun } = ctx;
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'beats', label: '有效按压', value: '0/18' },
      { id: 'bpm', label: '节律', value: '110 BPM' },
      { id: 'spo2', label: '血氧', value: '88%' },
      { id: 'combo', label: '连击', value: '0' },
    ],
    bestRecord: ctx.bestRecord,
    onRestart: () => restart(),
    signal: ctx.signal,
  });

  const shell = document.createElement('div');
  shell.className = '旗舰画布壳';
  const view = createHiDpiCanvas(560, 304, '旗舰画布');
  shell.appendChild(view.canvas);
  stageEl.appendChild(shell);

  const ctrlBar = document.createElement('div');
  ctrlBar.className = '旗舰控制栏';

  const primaryBtn = document.createElement('button');
  primaryBtn.type = 'button';
  primaryBtn.className = '互动主钮';
  primaryBtn.textContent = '胸外按压 [空格 / 点击]';
  primaryBtn.addEventListener('click', () => handlePrimary(), { signal });

  const oxygenBtn = document.createElement('button');
  oxygenBtn.type = 'button';
  oxygenBtn.className = '小游戏次钮';
  oxygenBtn.textContent = '通气给氧 [O]';
  oxygenBtn.addEventListener('click', () => handleEventAction('oxygen'), { signal });

  const defibBtn = document.createElement('button');
  defibBtn.type = 'button';
  defibBtn.className = '小游戏次钮';
  defibBtn.textContent = 'AED 除颤 [E]';
  defibBtn.addEventListener('click', () => handleEventAction('defib'), { signal });

  ctrlBar.append(primaryBtn, oxygenBtn, defibBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  hintEl.textContent = HINT_READY;
  stageEl.appendChild(hintEl);

  // ---------- 运行状态 ----------
  let phase = 'ready'; // ready | countin | playing | event | done
  let elapsed = 0;
  let countinElapsed = 0;
  let countinNextBeat = 0;
  let hits = 0;
  let resolved = 0;
  let combo = 0;
  let maxCombo = 0;
  let weightedSum = 0;
  let beats = [];
  let events = [];
  let activeEvent = null;
  let eventCleanCount = 0;
  let eventBonus = 0;
  let spo2 = 88;
  let spo2Target = 88;
  let heartPulse = 0;
  let depthVal = 0;
  let targetFlash = 0;
  let ecgTime = 0;
  let alertSfxAcc = 0;
  let resultData = null;
  let lastHudKey = '';
  let lastTs = performance.now();
  let rafId = 0;

  function setButtonAlert(btn, on) {
    btn.classList.toggle('就绪高亮', on);
    btn.style.boxShadow = on ? '0 0 0 2px rgba(255, 191, 84, 0.95), 0 0 14px rgba(217, 119, 6, 0.65)' : '';
    btn.style.background = on ? '#b45309' : '';
    btn.style.borderColor = on ? '#fbbf24' : '';
    btn.style.color = on ? '#ffffff' : '';
  }

  function updateActionButtons() {
    setButtonAlert(oxygenBtn, phase === 'event' && activeEvent?.type === 'oxygen');
    setButtonAlert(defibBtn, phase === 'event' && activeEvent?.type === 'defib');
  }

  function syncHud() {
    const isVFib = phase === 'event' && activeEvent?.type === 'defib';
    const bpmTxt = isVFib ? 'VF 室颤' : `${BPM} BPM`;
    const spTxt = `${Math.round(spo2)}%`;
    const key = `${hits}|${bpmTxt}|${spTxt}|${combo}|${phase}`;
    if (key === lastHudKey) return;
    lastHudKey = key;
    hud.setStat('beats', `${hits}/${TOTAL_BEATS}`, hits >= TOTAL_BEATS ? 'good' : '');
    hud.setStat('bpm', bpmTxt, isVFib ? 'bad' : '');
    hud.setStat('spo2', spTxt, spo2 >= 95 ? 'good' : spo2 < 88 ? 'bad' : '');
    hud.setStat('combo', `${combo}`, combo >= 5 ? 'good' : '');
  }

  function initState() {
    phase = 'ready';
    elapsed = 0;
    countinElapsed = 0;
    countinNextBeat = 0;
    hits = 0;
    resolved = 0;
    combo = 0;
    maxCombo = 0;
    weightedSum = 0;
    beats = Array.from({ length: TOTAL_BEATS }, (_, i) => ({
      index: i,
      time: i * BEAT_PERIOD,
      state: 'pending',
    }));
    events = [
      { type: 'oxygen', status: 'locked' },
      { type: 'defib', status: 'locked' },
    ];
    activeEvent = null;
    eventCleanCount = 0;
    eventBonus = 0;
    spo2 = 88;
    spo2Target = 88;
    heartPulse = 0;
    depthVal = 0;
    targetFlash = 0;
    ecgTime = 0;
    alertSfxAcc = 0;
    resultData = null;
    lastHudKey = '';
    particles.clear();
    hintEl.textContent = HINT_READY;
    updateActionButtons();
    syncHud();
  }

  function restart() {
    initState();
    resetRun?.();
  }

  function startGame() {
    if (phase !== 'ready') return;
    phase = 'countin';
    countinElapsed = 0;
    countinNextBeat = BEAT_PERIOD;
    elapsed = 0;
    alertSfxAcc = 0;
    playHeartbeatSfx(false);
    hintEl.textContent = '2 拍起搏计数预备… 金标抵达青瓷线即开始按压';
    syncHud();
  }

  function startEvent(type) {
    const ev = events.find((e) => e.type === type);
    if (!ev || ev.status !== 'locked') return;
    ev.status = 'active';
    activeEvent = { type, elapsed: 0, clean: true };
    phase = 'event';
    alertSfxAcc = 0;
    playHeartbeatSfx(true);
    triggerShake(shell, 4, 200);
    particles.emitText(280, 104, type === 'oxygen' ? '血氧骤降！' : '室颤告警！', {
      color: type === 'oxygen' ? '#ffb347' : '#ff6464',
      size: 15,
      life: 0.8,
    });
    hintEl.textContent = type === 'oxygen'
      ? '血氧骤降！立即点击高亮「通气给氧 [O]」或按 O 键'
      : '室颤告警！立即点击高亮「AED 除颤 [E]」或按 E 键';
    updateActionButtons();
    syncHud();
  }

  function resolveEvent() {
    const ev = activeEvent;
    if (!ev) return;
    const rec = events.find((e) => e.type === ev.type);
    if (rec) rec.status = 'done';
    const timely = ev.elapsed <= EVENT_TIME_LIMIT;
    const clean = ev.clean && timely;
    if (clean) eventCleanCount += 1;
    eventBonus += 2;
    spo2 = Math.min(99, spo2 + 4);
    activeEvent = null;
    phase = 'playing';
    hintEl.textContent = HINT_PLAY;
    updateActionButtons();
    const label = clean
      ? (ev.type === 'oxygen' ? '通气及时 +10' : '除颤及时 +10')
      : (ev.clean ? '逾时处置 · 无应急加分' : '处置完成 · 按错按钮无加分');
    particles.emit(280, 132, {
      count: clean ? 18 : 8,
      color: clean ? '#4bf0a8' : '#ffd166',
      speed: clean ? 130 : 80,
      size: clean ? 4.4 : 3.4,
      life: 0.55,
      gravity: 130,
      shape: clean ? 'star' : 'circle',
    });
    particles.emitText(280, 104, label, { color: clean ? '#8ef5d4' : '#ffd166', size: 14, life: 0.85 });
    playComboHitSfx(clean ? 14 : 2, clean ? 'perfect' : 'great');
    targetFlash = Math.max(targetFlash, 0.5);
    syncHud();
  }

  function handleEventAction(type) {
    if (phase === 'event' && activeEvent) {
      if (activeEvent.type === type) {
        resolveEvent();
      } else {
        activeEvent.clean = false;
        triggerShake(shell, 3, 140);
        hintEl.textContent = type === 'oxygen'
          ? '当前需要 AED 除颤 [E]！按错按钮将失去本事件应急加分'
          : '当前需要人工通气给氧 [O]！按错按钮将失去本事件应急加分';
        particles.emitText(280, 112, type === 'oxygen' ? '此时应 AED 除颤 [E]！' : '此时应通气给氧 [O]！', {
          color: '#ffb347',
          size: 13,
          life: 0.75,
        });
      }
      return;
    }
    hintEl.textContent = '当前无需除颤/给氧，请专注保持 110 BPM 按压节律';
    particles.emitText(280, 196, '当前无需除颤/给氧', { color: '#9ad0ff', size: 12, life: 0.6 });
  }

  function finishGame() {
    if (phase === 'done') return;
    phase = 'done';
    const compPts = (weightedSum / TOTAL_BEATS) * 70;
    const emgPts = eventCleanCount * 10;
    const comboPts = Math.min(1, maxCombo / TOTAL_BEATS) * 5
      + clamp((spo2 - 88) / (99 - 88), 0, 1) * 5;
    const score = Math.round(clamp(compPts + emgPts + comboPts, 0, 100));
    const rating = computeRating(score);
    const accPct = resolved > 0 ? Math.round((weightedSum / resolved) * 100) : 0;
    resultData = {
      rating,
      accPct,
      compPts: Math.round(compPts),
      emgPts,
      comboPts: Math.round(comboPts),
    };
    updateActionButtons();
    hintEl.textContent = rating.passed
      ? `急救完成！获批「${rating.grade} 级 · ${rating.score} 分」，点击右上角「再来一局」可刷新更高评级`
      : '急救评级未达标，点击右上角「再来一局」重新挑战 110 BPM 黄金按压节律！';
    syncHud();
    if (rating.passed) {
      playSuccessChord();
      finish({
        score: rating.score,
        grade: rating.grade,
        note: '急诊心肺复苏评级 ' + rating.grade + '（' + rating.score + '分）：最大连击 ×' + maxCombo + '，血氧稳定 ' + Math.round(spo2) + '%',
      });
    } else {
      playFailTone();
    }
  }

  function resolveBeat(beat, judge) {
    if (!beat || beat.state !== 'pending') return;
    beat.state = judge;
    resolved += 1;
    if (judge === 'miss') {
      combo = 0;
      targetFlash = Math.max(targetFlash, 0.4);
    } else {
      hits += 1;
      weightedSum += judge === 'perfect' ? 1 : 0.75;
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      heartPulse = 1;
      depthVal = judge === 'perfect' ? 5.6 : 5.2;
      targetFlash = 1;
    }
    if (resolved >= 6 && events[0].status === 'locked') {
      startEvent('oxygen');
      return;
    }
    if (resolved >= 12 && events[1].status === 'locked') {
      startEvent('defib');
      return;
    }
    if (resolved >= TOTAL_BEATS) {
      finishGame();
      return;
    }
    syncHud();
  }

  function liveElapsedNow() {
    const extra = clamp((performance.now() - lastTs) / 1000, 0, 0.06);
    return elapsed + extra;
  }

  function handlePrimary() {
    if (phase === 'ready') {
      startGame();
      return;
    }
    if (phase === 'countin') return;
    if (phase === 'event') {
      hintEl.textContent = '紧急事件处理中！请先点击高亮按钮或按对应按键处置';
      return;
    }
    if (phase !== 'playing') return;

    hintEl.textContent = HINT_PLAY;
    const nowElapsed = liveElapsedNow();
    let best = null;
    let bestDelta = Infinity;
    for (const b of beats) {
      if (b.state !== 'pending') continue;
      const d = Math.abs(b.time - nowElapsed);
      if (d < bestDelta) {
        bestDelta = d;
        best = b;
      }
    }
    if (!best) return;

    if (bestDelta <= PERFECT_WINDOW) {
      playComboHitSfx(Math.min(20, combo + 1), 'perfect');
      resolveBeat(best, 'perfect');
      particles.emit(TARGET_X, TRACK_Y, {
        count: 14,
        color: '#ffd866',
        speed: 120,
        size: 4.4,
        life: 0.45,
        gravity: 120,
        shape: 'star',
      });
      particles.emitText(TARGET_X, TRACK_Y - 34, 'PERFECT', { color: '#ffd866', size: 15, life: 0.55 });
    } else if (bestDelta <= GOOD_WINDOW) {
      playComboHitSfx(Math.min(20, combo + 1), 'great');
      resolveBeat(best, 'great');
      particles.emit(TARGET_X, TRACK_Y, {
        count: 9,
        color: '#62e6c0',
        speed: 90,
        size: 3.5,
        life: 0.42,
        gravity: 110,
        shape: 'circle',
      });
      particles.emitText(TARGET_X, TRACK_Y - 34, 'GREAT', { color: '#62e6c0', size: 14, life: 0.5 });
    } else {
      combo = 0;
      triggerShake(shell, 2, 90);
      particles.emitText(TARGET_X, TRACK_Y - 34, best.time > nowElapsed ? '偏早' : '偏晚', {
        color: '#ff8a8a',
        size: 13,
        life: 0.5,
      });
      syncHud();
    }
  }

  // ---------- 每帧逻辑 ----------
  function update(dt) {
    particles.update(dt);
    ecgTime += dt;
    heartPulse = Math.max(0, heartPulse - dt * 3.4);
    depthVal = Math.max(0, depthVal - dt * 19);
    targetFlash = Math.max(0, targetFlash - dt * 4.5);

    if (phase === 'countin') {
      countinElapsed += dt;
      if (countinElapsed >= COUNTIN_TIME) {
        phase = 'playing';
        elapsed = 0;
        hintEl.textContent = HINT_PLAY;
        syncHud();
      } else if (countinElapsed >= countinNextBeat - 1e-6) {
        playHeartbeatSfx(false);
        countinNextBeat += BEAT_PERIOD;
      }
    } else if (phase === 'playing') {
      elapsed += dt;
      for (const beat of beats) {
        if (beat.state === 'pending' && elapsed - beat.time > GOOD_WINDOW) {
          resolveBeat(beat, 'miss');
          if (phase !== 'playing') break;
        }
      }
    } else if (phase === 'event' && activeEvent) {
      activeEvent.elapsed += dt;
      alertSfxAcc += dt;
      if (alertSfxAcc >= BEAT_PERIOD) {
        alertSfxAcc -= BEAT_PERIOD;
        playHeartbeatSfx(true);
      }
    }

    if (phase === 'playing') {
      spo2Target = clamp(88 + hits * 0.55 + eventBonus, 88, 99);
      spo2 += (spo2Target - spo2) * Math.min(1, dt * 1.9);
    } else if (phase === 'event' && activeEvent) {
      spo2Target = activeEvent.type === 'oxygen' ? 82 : 84;
      spo2 += (spo2Target - spo2) * Math.min(1, dt * 4.2);
    } else if (phase === 'ready') {
      spo2Target = 88;
      spo2 += (spo2Target - spo2) * Math.min(1, dt * 2);
    }
    syncHud();
  }

  function drawEventBanner(g, nowSec) {
    if (!(phase === 'event' && activeEvent)) return;
    const isOxy = activeEvent.type === 'oxygen';
    const accent = isOxy ? '#ffb347' : '#ff6464';
    const bg = isOxy ? 'rgba(64, 38, 8, 0.92)' : 'rgba(70, 16, 16, 0.92)';
    const pulse = 0.72 + 0.28 * Math.sin(nowSec * 9);
    const bx = 28;
    const by = 108;
    const bw = 504;
    const bh = 54;

    g.save();
    g.fillStyle = bg;
    g.beginPath();
    g.roundRect(bx, by, bw, bh, 10);
    g.fill();
    g.globalAlpha = pulse;
    g.strokeStyle = accent;
    g.lineWidth = 2;
    g.shadowColor = accent;
    g.shadowBlur = 12;
    g.stroke();
    g.restore();

    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '800 14px "Noto Sans SC", system-ui, sans-serif';
    g.fillStyle = '#fff3e2';
    const msg = isOxy
      ? '⚠ 血氧跌破 85%！请立即点击「人工通气给氧 [O]」'
      : '⚡ 检测到室颤波！请立即点击「AED 电击除颤 [E]」';
    g.fillText(msg, 280, by + 20);

    const remaining = Math.max(0, EVENT_TIME_LIMIT - activeEvent.elapsed);
    g.font = '600 10px "Noto Sans SC", system-ui, sans-serif';
    g.fillStyle = remaining > 0 ? 'rgba(255, 233, 196, 0.86)' : 'rgba(255, 160, 150, 0.9)';
    g.fillText(
      remaining > 0
        ? `及时处置奖励倒计时 ${remaining.toFixed(1)}s · 请避免按错按钮`
        : '已超时 · 仍可处置但无法获得及时加分',
      280,
      by + 39,
    );
    const ratio = clamp(remaining / EVENT_TIME_LIMIT, 0, 1);
    g.fillStyle = 'rgba(255, 255, 255, 0.12)';
    g.fillRect(bx + 17, by + bh - 7, bw - 34, 3);
    g.fillStyle = accent;
    g.fillRect(bx + 17, by + bh - 7, (bw - 34) * ratio, 3);
    g.restore();
  }

  function render(nowSec) {
    const g = view.ctx;
    const W = view.width;
    const H = view.height;
    const isVFib = phase === 'event' && activeEvent?.type === 'defib';
    const isOxyEvent = phase === 'event' && activeEvent?.type === 'oxygen';

    // 1) ICU 深墨绿监护底与医疗毫米网格
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a1718');
    bg.addColorStop(1, '#112426');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    g.save();
    g.strokeStyle = 'rgba(90, 220, 170, 0.055)';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = 0; x <= W; x += 8) {
      g.moveTo(x + 0.5, 0);
      g.lineTo(x + 0.5, H);
    }
    for (let y = 0; y <= H; y += 8) {
      g.moveTo(0, y + 0.5);
      g.lineTo(W, y + 0.5);
    }
    g.stroke();
    g.strokeStyle = 'rgba(90, 220, 170, 0.10)';
    g.beginPath();
    for (let x = 0; x <= W; x += 40) {
      g.moveTo(x + 0.5, 0);
      g.lineTo(x + 0.5, H);
    }
    for (let y = 0; y <= H; y += 40) {
      g.moveTo(0, y + 0.5);
      g.lineTo(W, y + 0.5);
    }
    g.stroke();
    g.restore();

    // 2) 顶部心电监护面板
    g.save();
    g.fillStyle = 'rgba(3, 12, 13, 0.55)';
    g.strokeStyle = 'rgba(75, 240, 168, 0.22)';
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(12, 10, 536, 154, 10);
    g.fill();
    g.stroke();
    g.restore();

    // 3) 实时滚动心电波形
    const traceColor = isVFib ? '#ff6464' : '#4bf0a8';
    g.save();
    g.beginPath();
    g.rect(16, 14, 528, 146);
    g.clip();
    g.strokeStyle = 'rgba(75, 240, 168, 0.16)';
    g.lineWidth = 1;
    g.setLineDash([4, 6]);
    g.beginPath();
    g.moveTo(16, ECG_BASE_Y + 0.5);
    g.lineTo(544, ECG_BASE_Y + 0.5);
    g.stroke();
    g.setLineDash([]);

    g.beginPath();
    for (let x = 16; x <= 544; x += 1) {
      const t = ecgTime - (544 - x) / ECG_SPEED;
      let v;
      if (isVFib) {
        v = vfibEcg(t);
      } else {
        const u = ((t / BEAT_PERIOD) % 1 + 1) % 1;
        v = normalEcg(u) * (isOxyEvent ? 0.78 : 1);
      }
      const y = ECG_BASE_Y - v * ECG_AMP;
      if (x === 16) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.shadowColor = traceColor;
    g.shadowBlur = 7;
    g.strokeStyle = traceColor;
    g.lineWidth = isVFib ? 2 : 2.1;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.stroke();
    g.restore();

    // II 导联角标
    g.save();
    g.font = '700 9px "Noto Sans SC", system-ui, sans-serif';
    g.fillStyle = 'rgba(120, 220, 185, 0.55)';
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillText('II 导联 · 实时心电监护', 20, 157);
    g.restore();

    // 4) 右上角体征小面板：BPM / SpO2 / BP 灌注
    const spColor = spo2 >= 95 ? '#4bf0a8' : spo2 >= 88 ? '#ffd166' : '#ff6464';
    const spRatio = clamp((spo2 - 70) / 30, 0.02, 1);
    g.save();
    g.fillStyle = 'rgba(5, 16, 17, 0.87)';
    g.strokeStyle = 'rgba(75, 240, 168, 0.35)';
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(388, 18, 152, 76, 8);
    g.fill();
    g.stroke();

    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.font = '700 9px "Noto Sans SC", system-ui, sans-serif';
    g.fillStyle = 'rgba(150, 225, 200, 0.72)';
    g.fillText('HR', 398, 34);
    g.font = '800 21px "Consolas", "Noto Sans SC", monospace';
    g.fillStyle = isVFib ? '#ff6464' : '#4bf0a8';
    g.fillText(isVFib ? 'VF' : String(BPM), 416, 38);
    g.font = '700 9px "Noto Sans SC", system-ui, sans-serif';
    g.fillStyle = 'rgba(150, 225, 200, 0.72)';
    g.fillText(isVFib ? '室颤' : 'BPM', 462, 37);

    g.font = '700 9px "Noto Sans SC", system-ui, sans-serif';
    g.fillStyle = 'rgba(150, 225, 200, 0.78)';
    g.fillText('SpO2 血氧', 398, 56);
    g.textAlign = 'right';
    g.font = '800 11px "Consolas", "Noto Sans SC", monospace';
    g.fillStyle = spColor;
    g.fillText(`${Math.round(spo2)}%`, 532, 56);
    g.fillStyle = 'rgba(140, 220, 195, 0.16)';
    g.beginPath();
    g.roundRect(398, 61, 136, 7, 3.5);
    g.fill();
    g.fillStyle = spColor;
    g.beginPath();
    g.roundRect(398, 61, Math.max(4, 136 * spRatio), 7, 3.5);
    g.fill();

    g.textAlign = 'left';
    g.font = '700 8.5px "Noto Sans SC", system-ui, sans-serif';
    g.fillStyle = 'rgba(150, 225, 200, 0.7)';
    g.fillText('BP 灌注', 398, 85);
    const perfCount = Math.round(clamp((spo2 - 78) / 21, 0, 1) * 5);
    for (let i = 0; i < 5; i += 1) {
      g.fillStyle = i < perfCount ? spColor : 'rgba(120, 200, 175, 0.18)';
      g.beginPath();
      g.arc(446 + i * 9, 82, 2.6, 0, Math.PI * 2);
      g.fill();
    }
    g.textAlign = 'right';
    g.fillStyle = spColor;
    g.fillText(spo2 >= 94 ? '灌注良好' : spo2 >= 88 ? '灌注偏低' : '灌注不足', 532, 85);
    g.restore();

    // 5) 底部按压节律面板
    g.save();
    g.fillStyle = 'rgba(3, 12, 13, 0.5)';
    g.strokeStyle = 'rgba(75, 240, 168, 0.18)';
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(12, 172, 536, 116, 10);
    g.fill();
    g.stroke();
    g.restore();

    // 5-1) 节律时间轴
    const timelineElapsed = phase === 'countin' ? countinElapsed - COUNTIN_TIME : elapsed;
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.font = '700 11px "Noto Sans SC", system-ui, sans-serif';
    g.fillStyle = '#bfeadb';
    g.fillText('按压节律 · 110 BPM', 42, 191);
    g.textAlign = 'right';
    g.font = '600 9.5px "Noto Sans SC", system-ui, sans-serif';
    g.fillStyle = 'rgba(160, 220, 200, 0.72)';
    g.fillText('金标落入青瓷甜区时按压', 354, 191);

    // 次甜区与完美甜区
    g.fillStyle = 'rgba(75, 240, 168, 0.10)';
    g.beginPath();
    g.roundRect(TARGET_X - GOOD_PX, TRACK_TOP, GOOD_PX * 2, TRACK_H, 6);
    g.fill();
    g.strokeStyle = 'rgba(75, 240, 168, 0.35)';
    g.lineWidth = 1;
    g.stroke();
    g.fillStyle = 'rgba(75, 240, 168, 0.26)';
    g.beginPath();
    g.roundRect(TARGET_X - PERFECT_PX, TRACK_TOP, PERFECT_PX * 2, TRACK_H, 4);
    g.fill();
    g.strokeStyle = 'rgba(140, 255, 216, 0.75)';
    g.stroke();

    // 轨道基线
    g.strokeStyle = 'rgba(120, 220, 190, 0.28)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(TRACK_X0, TRACK_Y);
    g.lineTo(TRACK_X1, TRACK_Y);
    g.stroke();

    // 目标线
    g.save();
    g.strokeStyle = '#8ef5d4';
    g.lineWidth = 3;
    g.shadowColor = '#6ef2c8';
    g.shadowBlur = 10 + targetFlash * 12;
    g.beginPath();
    g.moveTo(TARGET_X, TRACK_Y - 28);
    g.lineTo(TARGET_X, TRACK_Y + 28);
    g.stroke();
    g.restore();

    if (targetFlash > 0.02) {
      g.save();
      g.globalAlpha = targetFlash * 0.8;
      g.strokeStyle = '#8ef5d4';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(TARGET_X, TRACK_Y, 8 + (1 - targetFlash) * 26, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }

    // 金色节拍标记自右向左滑入
    for (const b of beats) {
      if (b.state !== 'pending') continue;
      const x = TARGET_X + (b.time - timelineElapsed) * PPS;
      if (x < 34 || x > 364) continue;
      const dist = Math.abs(x - TARGET_X);
      const inGood = dist <= GOOD_PX;
      g.save();
      g.shadowColor = '#ffcf5a';
      g.shadowBlur = inGood ? 12 : 7;
      g.fillStyle = inGood ? '#ffe08a' : '#f4b942';
      g.beginPath();
      g.roundRect(x - 3.5, TRACK_Y - 15, 7, 30, 3.5);
      g.fill();
      g.restore();
      g.fillStyle = 'rgba(255, 255, 255, 0.65)';
      g.beginPath();
      g.roundRect(x - 1, TRACK_Y - 11, 2, 22, 1);
      g.fill();
    }

    g.textAlign = 'left';
    g.font = '600 9.5px "Noto Sans SC", system-ui, sans-serif';
    g.fillStyle = 'rgba(170, 220, 205, 0.7)';
    g.fillText('空格 / 点击主按钮踩点按压 · 甜区 ±80ms', 42, 274);
    g.restore();

    // 5-2) 右侧按压深度计与心跳图标
    const gx = 398;
    const gTop = 203;
    const gH = 54;
    const gW = 13;
    const bandTop = gTop + (1 - 6 / MAX_DEPTH_CM) * gH;
    const bandBot = gTop + (1 - 5 / MAX_DEPTH_CM) * gH;
    const depthInTarget = depthVal >= 5 && depthVal <= 6;

    g.save();
    g.fillStyle = 'rgba(3, 12, 13, 0.55)';
    g.strokeStyle = 'rgba(75, 240, 168, 0.18)';
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(382, 180, 154, 96, 8);
    g.fill();
    g.stroke();

    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.font = '700 10px "Noto Sans SC", system-ui, sans-serif';
    g.fillStyle = '#bfeadb';
    g.fillText('按压深度', 394, 194);
    g.textAlign = 'right';
    g.font = '600 8.5px "Noto Sans SC", system-ui, sans-serif';
    g.fillStyle = '#8ef0d4';
    g.fillText('目标 5~6 cm', 524, 194);

    g.fillStyle = 'rgba(120, 200, 175, 0.14)';
    g.beginPath();
    g.roundRect(gx, gTop, gW, gH, 4);
    g.fill();
    g.fillStyle = 'rgba(75, 240, 168, 0.34)';
    g.fillRect(gx, bandTop, gW, bandBot - bandTop);
    g.strokeStyle = 'rgba(140, 255, 216, 0.75)';
    g.lineWidth = 1;
    g.strokeRect(gx - 1, bandTop, gW + 2, bandBot - bandTop);

    const fillH = clamp(depthVal / MAX_DEPTH_CM, 0, 1) * gH;
    if (fillH > 0.5) {
      g.fillStyle = depthInTarget ? '#ffd166' : '#ff8a5b';
      g.beginPath();
      g.roundRect(gx + 2, gTop + gH - fillH, gW - 4, fillH, 2.5);
      g.fill();
    }

    g.textAlign = 'left';
    g.font = '700 9.5px "Noto Sans SC", system-ui, sans-serif';
    g.fillStyle = depthInTarget ? '#ffd166' : 'rgba(190, 232, 217, 0.85)';
    g.fillText(`当前 ${depthVal.toFixed(1)} cm`, 394, 270);

    // 心跳图标（每次有效按压同步搏动）
    const heartScale = 0.78 + heartPulse * 0.34;
    drawHeart(g, 486, 228, heartScale, '#ff5f72', 6 + heartPulse * 14);
    g.textAlign = 'center';
    g.font = '600 8.5px "Noto Sans SC", system-ui, sans-serif';
    g.fillStyle = 'rgba(170, 220, 205, 0.65)';
    g.fillText('同步按压', 486, 270);
    g.restore();

    // 6) 警报横幅（紧急事件期间）
    drawEventBanner(g, nowSec);

    // 7) 粒子与飘字
    particles.draw(g);

    // 8) 状态遮罩
    if (phase === 'ready') {
      g.save();
      g.fillStyle = 'rgba(5, 15, 17, 0.80)';
      g.fillRect(0, 0, W, H);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#f5f0e2';
      g.font = '700 21px "Noto Serif SC", "Noto Sans SC", serif';
      g.fillText('准备就绪 · 110 BPM 黄金按压节律', 280, 96);
      g.font = '600 12px "Noto Sans SC", system-ui, sans-serif';
      g.fillStyle = '#a8cfc3';
      g.fillText('对准青瓷甜区完成 18 次胸外按压，及时处置血氧骤降与室颤', 280, 128);
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 4);
      g.fillStyle = '#1f7a68';
      g.beginPath();
      g.roundRect(196, 158, 168, 42, 21);
      g.fill();
      g.strokeStyle = `rgba(142, 240, 212, ${0.65 + pulse * 0.35})`;
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = '#ffffff';
      g.font = '700 15px "Noto Sans SC", system-ui, sans-serif';
      g.fillText('开始急救 [空格]', 280, 180);
      g.fillStyle = 'rgba(190, 232, 217, 0.78)';
      g.font = '600 11px "Noto Sans SC", system-ui, sans-serif';
      g.fillText('点击画布 / 主按钮或按空格键开始', 280, 228);
      g.restore();
    } else if (phase === 'countin') {
      const beatIdx = countinElapsed < BEAT_PERIOD ? 0 : 1;
      const num = COUNTIN_BEATS - beatIdx;
      const frac = clamp((countinElapsed - beatIdx * BEAT_PERIOD) / BEAT_PERIOD, 0, 1);
      g.save();
      g.fillStyle = 'rgba(5, 15, 17, 0.35)';
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1 - frac * 0.75;
      g.strokeStyle = '#ffd166';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(280, 86, 34 + frac * 30, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 54px "Noto Sans SC", "Consolas", sans-serif';
      g.fillStyle = '#ffd866';
      g.shadowColor = 'rgba(255, 200, 90, 0.7)';
      g.shadowBlur = 14;
      g.fillText(String(num), 280, 88);
      g.shadowBlur = 0;
      g.font = '700 13px "Noto Sans SC", system-ui, sans-serif';
      g.fillStyle = '#f5f0e2';
      g.fillText('预备节律 · 110 BPM 起搏计数', 280, 134);
      g.restore();
    } else if (phase === 'done' && resultData) {
      const { rating, accPct, compPts, emgPts, comboPts } = resultData;
      const col = rating.grade === 'S' ? '#f0be4a'
        : rating.grade === 'A' ? '#4ec9a8'
          : rating.grade === 'B' ? '#58a6c4' : '#d65a4e';
      g.save();
      g.fillStyle = 'rgba(8, 18, 20, 0.88)';
      g.fillRect(0, 0, W, H);
      g.fillStyle = col;
      g.beginPath();
      g.arc(280, 66, 30, 0, Math.PI * 2);
      g.fill();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 30px "Noto Sans SC", sans-serif';
      g.fillStyle = '#0b1819';
      g.fillText(rating.grade, 280, 68);
      g.font = '700 18px "Noto Sans SC", system-ui, sans-serif';
      g.fillStyle = '#f5f0e2';
      g.fillText(`急诊心肺复苏 · ${rating.label} ${rating.score} 分`, 280, 118);
      g.font = '600 12.5px "Noto Sans SC", system-ui, sans-serif';
      g.fillStyle = '#b4d6cb';
      g.fillText(
        `有效按压 ${hits}/${TOTAL_BEATS}　准度 ${accPct}%　最大连击 ×${maxCombo}　应急处置 ${eventCleanCount}/2`,
        280,
        148,
      );
      g.font = '600 11.5px "Noto Sans SC", system-ui, sans-serif';
      g.fillStyle = 'rgba(160, 214, 200, 0.86)';
      g.fillText(`按压得分 ${compPts}/70　应急加分 ${emgPts}/20　连击与血氧 ${comboPts}/10`, 280, 174);
      g.fillStyle = '#f6d57a';
      g.font = '700 12.5px "Noto Sans SC", system-ui, sans-serif';
      g.fillText('点击右上角「再来一局」重新开始急救', 280, 216);
      g.restore();
    }
  }

  // ---------- 事件监听 ----------
  view.canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (phase === 'ready') startGame();
    else if (phase === 'playing') handlePrimary();
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      handlePrimary();
    } else if (e.code === 'KeyO') {
      if (e.repeat) return;
      handleEventAction('oxygen');
    } else if (e.code === 'KeyE') {
      if (e.repeat) return;
      handleEventAction('defib');
    }
  }, { signal });

  function tick() {
    if (signal.aborted) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    update(dt);
    render(now / 1000);
    rafId = requestAnimationFrame(tick);
  }

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(rafId);
    particles.clear();
  }, { once: true });

  initState();
  render(performance.now() / 1000);
  lastTs = performance.now();
  rafId = requestAnimationFrame(tick);
}
