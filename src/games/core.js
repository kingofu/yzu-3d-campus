// 扬州大学 3D 学院旗舰小游戏共用引擎：WebAudio 拟真音效、HiDPI 画布、粒子/飘字、街机顶栏与 S/A/B/C 评级。
import { getSharedSfxAudioContext } from '../audio.js';

let cachedNoiseBuffer = null;

export function getAudioCtx() {
  const ctx = getSharedSfxAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    try {
      ctx.resume?.().catch(() => {});
    } catch {
      // 忽略自动播放策略限制
    }
  }
  return ctx;
}

function getNoiseBuffer(ctx) {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const len = Math.max(1, Math.floor(ctx.sampleRate * 0.4));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuffer = buf;
  return buf;
}

export function playTone(freq, duration = 0.28, type = 'triangle', gainPeak = 0.1, delay = 0) {
  const ctx = getAudioCtx();
  if (!ctx) return null;
  try {
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
    return osc;
  } catch {
    return null;
  }
}

export function playPianoNote(freq, duration = 0.55, gainPeak = 0.13, delay = 0) {
  const ctx = getAudioCtx();
  if (!ctx) return [];
  try {
    const t0 = ctx.currentTime + delay;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g1 = ctx.createGain();
    const g2 = ctx.createGain();
    const master = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, t0);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, t0);

    g1.gain.setValueAtTime(0.76, t0);
    g2.gain.setValueAtTime(0.24, t0);

    master.gain.setValueAtTime(0.0008, t0);
    master.gain.linearRampToValueAtTime(gainPeak, t0 + 0.012);
    master.gain.exponentialRampToValueAtTime(gainPeak * 0.42, t0 + Math.min(0.14, duration * 0.3));
    master.gain.exponentialRampToValueAtTime(0.0006, t0 + duration);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(master);
    g2.connect(master);
    master.connect(ctx.destination);

    osc1.start(t0);
    osc2.start(t0);
    const stopAt = t0 + duration + 0.03;
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    return [osc1, osc2];
  } catch {
    return [];
  }
}

export function playSuccessChord() {
  playTone(523.25, 0.28, 'triangle', 0.08, 0);
  playTone(659.25, 0.3, 'triangle', 0.08, 0.08);
  playTone(783.99, 0.38, 'triangle', 0.09, 0.16);
  playTone(1046.5, 0.45, 'sine', 0.07, 0.24);
}

export function playFailTone() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, t0);
    osc.frequency.exponentialRampToValueAtTime(165, t0 + 0.24);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, t0);
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(0.065, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.28);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.3);
  } catch {
    // 忽略音频播放异常
  }
}

export function playSizzleSfx(intensity = 0.5) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3200 + intensity * 1800, t0);
    bp.Q.setValueAtTime(1.1, t0);
    const gain = ctx.createGain();
    const peak = 0.025 + Math.max(0, Math.min(1, intensity)) * 0.055;
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.18);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + 0.2);
  } catch {
    // 忽略音频播放异常
  }
}

export function playWokTossSfx() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime;
    // 锅风呼啸噪声
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, t0);
    bp.frequency.exponentialRampToValueAtTime(1850, t0 + 0.09);
    bp.frequency.exponentialRampToValueAtTime(680, t0 + 0.14);
    bp.Q.setValueAtTime(1.8, t0);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, t0);
    ng.gain.linearRampToValueAtTime(0.075, t0 + 0.03);
    ng.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.14);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + 0.16);

    // 金属锅铲轻碰
    const clink = ctx.createOscillator();
    const cg = ctx.createGain();
    clink.type = 'triangle';
    clink.frequency.setValueAtTime(1420, t0 + 0.02);
    clink.frequency.exponentialRampToValueAtTime(980, t0 + 0.09);
    cg.gain.setValueAtTime(0.001, t0 + 0.02);
    cg.gain.linearRampToValueAtTime(0.04, t0 + 0.028);
    cg.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.11);
    clink.connect(cg);
    cg.connect(ctx.destination);
    clink.start(t0 + 0.02);
    clink.stop(t0 + 0.12);
  } catch {
    // 忽略音频播放异常
  }
}

export function playWaterDropSfx(pitchMul = 1.0) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = Math.max(0.5, Math.min(2.0, pitchMul));
    osc.frequency.setValueAtTime(540 * base, t0);
    osc.frequency.exponentialRampToValueAtTime(980 * base, t0 + 0.07);
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(0.055, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.085);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.095);
  } catch {
    // 忽略音频播放异常
  }
}

export function playComboHitSfx(combo = 1, judge = 'perfect') {
  const mul = judge === 'perfect' ? 1.0 : judge === 'great' ? 0.88 : 0.74;
  const freq = Math.min(1800, 920 + Math.min(20, combo) * 28) * mul;
  playTone(freq, 0.065, 'sine', 0.032 * (judge === 'good' ? 0.7 : 1.0), 0);
}

export function playHeartbeatSfx(highAlert = false) {
  playTone(highAlert ? 960 : 840, 0.055, 'sine', 0.065, 0);
  playTone(135, 0.11, 'triangle', 0.11, 0.02);
  playTone(105, 0.13, 'triangle', 0.09, 0.16);
}

export function playSwishSfx() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, t0);
    bp.frequency.exponentialRampToValueAtTime(950, t0 + 0.19);
    bp.Q.setValueAtTime(1.4, t0);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(0.085, t0 + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.21);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + 0.23);
  } catch {
    // 忽略音频播放异常
  }
}

export function playSluiceSfx(openRatio = 0.5) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420 + Math.max(0, Math.min(1, openRatio)) * 900, t0);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(0.045, t0 + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.22);
    src.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + 0.24);
  } catch {
    // 忽略音频播放异常
  }
}

export function playSnapSfx(good = true) {
  if (good) {
    playTone(620, 0.08, 'triangle', 0.075, 0);
    playTone(880, 0.11, 'sine', 0.06, 0.05);
  } else {
    playTone(210, 0.12, 'sawtooth', 0.05, 0);
  }
}

// ---------- 评级与得分计算 ----------
export function computeRating(score, thresholds = { S: 92, A: 78, B: 60 }) {
  const s = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  if (s >= thresholds.S) {
    return { score: s, grade: 'S', label: '完美大师', stars: 3, passed: true };
  }
  if (s >= thresholds.A) {
    return { score: s, grade: 'A', label: '表现优秀', stars: 2, passed: true };
  }
  if (s >= thresholds.B) {
    return { score: s, grade: 'B', label: '顺利达标', stars: 1, passed: true };
  }
  return { score: s, grade: 'C', label: '继续加油', stars: 0, passed: false };
}

// ---------- HiDPI 画布创建与坐标转换 ----------
export function createHiDpiCanvas(logicalW, logicalH, className = '旗舰画布') {
  const canvas = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(logicalW * dpr);
  canvas.height = Math.round(logicalH * dpr);
  canvas.className = className;
  canvas.style.aspectRatio = `${logicalW} / ${logicalH}`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return {
    canvas,
    ctx,
    width: logicalW,
    height: logicalH,
    dpr,
    toLocal(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return [0, 0];
      return [
        ((clientX - rect.left) / rect.width) * logicalW,
        ((clientY - rect.top) / rect.height) * logicalH,
      ];
    },
  };
}

// ---------- 轻量粒子与飘字系统 ----------
export function createParticleSystem() {
  const particles = [];
  const texts = [];

  function emit(x, y, {
    count = 10,
    color = '#f4b942',
    speed = 90,
    spread = Math.PI * 2,
    angle = -Math.PI / 2,
    size = 4,
    life = 0.55,
    gravity = 180,
    shape = 'circle',
  } = {}) {
    for (let i = 0; i < count; i += 1) {
      const a = angle + (Math.random() - 0.5) * spread;
      const spd = speed * (0.45 + Math.random() * 0.75);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: size * (0.7 + Math.random() * 0.6),
        life: life * (0.75 + Math.random() * 0.45),
        maxLife: life,
        gravity,
        color,
        shape,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 6,
      });
    }
    if (particles.length > 260) particles.splice(0, particles.length - 260);
  }

  function emitText(x, y, text, {
    color = '#ffd866',
    size = 16,
    life = 0.75,
    vy = -44,
  } = {}) {
    texts.push({ x, y, text, color, size, life, maxLife: life, vy });
    if (texts.length > 24) texts.splice(0, texts.length - 24);
  }

  function update(dt) {
    const step = Math.max(0, Math.min(0.06, dt));
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= step;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * step;
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.rot += p.vrot * step;
    }
    for (let i = texts.length - 1; i >= 0; i -= 1) {
      const t = texts[i];
      t.life -= step;
      if (t.life <= 0) {
        texts.splice(i, 1);
        continue;
      }
      t.y += t.vy * step;
      t.vy *= Math.pow(0.28, step);
    }
  }

  function draw(ctx) {
    for (const p of particles) {
      const alpha = Math.max(0, Math.min(1, p.life / Math.max(0.01, p.maxLife)));
      ctx.save();
      ctx.globalAlpha = p.shape === 'steam' ? alpha * 0.42 : alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.shape === 'ring') {
        const radius = p.size * (1 + (1 - alpha) * 2.8);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, 2.5 * alpha);
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'star') {
        ctx.fillStyle = p.color;
        const rOuter = p.size * 1.15;
        const rInner = p.size * 0.48;
        ctx.beginPath();
        for (let k = 0; k < 8; k += 1) {
          const r = k % 2 === 0 ? rOuter : rInner;
          const a = (k / 8) * Math.PI * 2;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'steam') {
        const sr = p.size * (1 + (1 - alpha) * 1.7);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, sr, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.8, p.size * (0.45 + alpha * 0.55)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (const t of texts) {
      const alpha = Math.max(0, Math.min(1, (t.life / Math.max(0.01, t.maxLife)) * 1.35));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${t.size}px "Noto Sans SC", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(15, 22, 20, 0.72)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }
  }

  function clear() {
    particles.length = 0;
    texts.length = 0;
  }

  return { emit, emitText, update, draw, clear };
}

// ---------- 街机顶栏 HUD ----------
export function createArcadeHud(stageEl, {
  items = [],
  bestRecord = null,
  onRestart = null,
  signal = null,
} = {}) {
  const el = document.createElement('div');
  el.className = '旗舰顶栏';
  const statMap = new Map();

  for (const item of items) {
    const pill = document.createElement('div');
    pill.className = '旗舰状态粒';
    const labelEl = document.createElement('span');
    labelEl.className = '旗舰粒名';
    labelEl.textContent = item.label;
    const valEl = document.createElement('strong');
    valEl.className = '旗舰粒值';
    valEl.textContent = String(item.value ?? '');
    pill.append(labelEl, valEl);
    el.appendChild(pill);
    statMap.set(item.id, { pill, valEl });
  }

  const rightWrap = document.createElement('div');
  rightWrap.className = '旗舰顶右';

  const bestEl = document.createElement('span');
  bestEl.className = '旗舰最佳徽章';
  const applyBest = (rec) => {
    if (rec && Number(rec.clears) > 0) {
      const gradeTxt = rec.bestGrade ? `${rec.bestGrade} · ` : '';
      bestEl.textContent = `最高 ${gradeTxt}${rec.bestScore || 0}分`;
      bestEl.hidden = false;
    } else {
      bestEl.hidden = true;
    }
  };
  applyBest(bestRecord);
  rightWrap.appendChild(bestEl);

  if (typeof onRestart === 'function') {
    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = '小游戏次钮 旗舰重开钮';
    restartBtn.textContent = '再来一局';
    restartBtn.addEventListener('click', () => onRestart(), signal ? { signal } : undefined);
    rightWrap.appendChild(restartBtn);
  }

  el.appendChild(rightWrap);
  stageEl?.appendChild(el);

  return {
    el,
    setStat(id, value, tone = '') {
      const entry = statMap.get(id);
      if (!entry) return;
      entry.valEl.textContent = String(value ?? '');
      entry.pill.dataset.tone = tone || '';
    },
    setBest(rec) {
      applyBest(rec);
    },
  };
}

// ---------- 轻震反馈 ----------
const shakeTimers = new WeakMap();
export function triggerShake(el, px = 4, ms = 160) {
  if (!el || !el.style) return;
  const prev = shakeTimers.get(el);
  if (prev) clearTimeout(prev.timer);
  const start = performance.now();
  const baseTransform = el.dataset.shakeBaseTransform ?? el.style.transform ?? '';
  el.dataset.shakeBaseTransform = baseTransform;

  const step = () => {
    const elapsed = performance.now() - start;
    if (elapsed >= ms) {
      el.style.transform = baseTransform;
      shakeTimers.delete(el);
      return;
    }
    const falloff = 1 - elapsed / ms;
    const dx = (Math.random() * 2 - 1) * px * falloff;
    const dy = (Math.random() * 2 - 1) * px * 0.65 * falloff;
    el.style.transform = `${baseTransform} translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`.trim();
    const timer = setTimeout(step, 24);
    shakeTimers.set(el, { timer });
  };
  step();
}
