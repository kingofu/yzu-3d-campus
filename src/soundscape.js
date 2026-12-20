// 零外部音频依赖的程序化校园空间环境声场（Web Audio API）：
// - 日间（晨光/暖阳）：微风穿林沙沙声 + 柔和偶发林间鸟鸣
// - 暮色（霞光）：温润晚风 + 细微远景夏蝉/夜虫轻鸣
// - 凌晨潜行（雨夜）：柔和稳态细雨沙声与低频雨幕
// - 空间感知联动：人视漫步靠近湖泊水岸自动淡入水波涟漪声，靠近球场/操场淡入轻柔远景运动脉动，靠近林荫草地增强鸟鸣
// 默认关闭，点击界面“环境音效”按钮后柔和淡入，随光照时段与空间位置自动平滑过渡。

function distPointToRing(x, z, ring) {
  let minD = Infinity;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    const hit = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-9) + xi;
    if (hit) inside = !inside;
    const dx = xi - xj;
    const dz = zi - zj;
    const l2 = dx * dx + dz * dz;
    const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((x - xj) * dx + (z - zj) * dz) / l2)) : 0;
    const d = Math.hypot(x - (xj + t * dx), z - (zj + t * dz));
    if (d < minD) minD = d;
  }
  return inside ? 0 : minD;
}

export function createCampusSoundscape() {
  let ctx = null;
  let masterGain = null;
  let windGain = null;
  let windFilter = null;
  let rainGain = null;
  let rainFilter = null;
  let waterGain = null;
  let waterFilter = null;
  let enabled = false;
  let presetKey = 'afternoon';
  let birdTimer = null;
  let courtTimer = null;
  let suspendTimer = null;
  const pendingTimeouts = new Set();

  function trackTimeout(fn, delay) {
    const id = window.setTimeout(() => {
      pendingTimeouts.delete(id);
      fn();
    }, delay);
    pendingTimeouts.add(id);
    return id;
  }

  function cancelTimeout(id) {
    if (id !== null && id !== undefined) {
      window.clearTimeout(id);
      pendingTimeouts.delete(id);
    }
    return null;
  }

  function clearPendingTimeouts() {
    for (const id of pendingTimeouts) window.clearTimeout(id);
    pendingTimeouts.clear();
    birdTimer = null;
    courtTimer = null;
    suspendTimer = null;
  }

  // 当前校区空间声源几何缓存
  let waterRings = [];
  let sportCenters = [];
  let greenCenters = [];
  let waterProx = 0;
  let sportProx = 0;
  let greenProx = 0.45;
  let altAtten = 0.65;

  function ensureContext() {
    if (ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    ctx = new AudioCtx();

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(ctx.destination);

    // 2 秒粉红噪声循环缓冲，分别供林间微风、细雨与滨水涟漪复用
    const sampleRate = ctx.sampleRate;
    const len = sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }

    // 通道 1：微风穿树林声
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buffer;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.85;
    windGain = ctx.createGain();
    windGain.gain.value = 0.24;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windSrc.start();

    // 柔和风速起伏 LFO
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(windFilter.frequency);
    lfo.start();

    // 通道 2：细雨雨幕声
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = buffer;
    rainSrc.loop = true;
    rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1150;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.0001;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(masterGain);
    rainSrc.start();

    // 通道 3：滨湖水岸涟漪声（随人视位置靠近水系自然淡入）
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = buffer;
    waterSrc.loop = true;
    waterFilter = ctx.createBiquadFilter();
    waterFilter.type = 'bandpass';
    waterFilter.frequency.value = 340;
    waterFilter.Q.value = 1.25;
    waterGain = ctx.createGain();
    waterGain.gain.value = 0.0001;
    waterSrc.connect(waterFilter);
    waterFilter.connect(waterGain);
    waterGain.connect(masterGain);
    waterSrc.start();

    const waveLfo = ctx.createOscillator();
    waveLfo.type = 'sine';
    waveLfo.frequency.value = 0.24;
    const waveLfoGain = ctx.createGain();
    waveLfoGain.gain.value = 105;
    waveLfo.connect(waveLfoGain);
    waveLfoGain.connect(waterFilter.frequency);
    waveLfo.start();

    return true;
  }

  function triggerBirdChirp() {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    if (presetKey !== 'afternoon' && presetKey !== 'morning' && presetKey !== 'dusk') return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const isDusk = presetKey === 'dusk';
    const baseFreq = isDusk
      ? (3200 + Math.random() * 650)
      : (2300 + Math.random() * 1250);
    const amp = (isDusk ? 0.012 : 0.021) * (0.55 + greenProx * 0.65) * altAtten;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * (isDusk ? 0.94 : 1.24), now + 0.075);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.96, now + 0.16);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.max(0.001, amp), now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  function triggerCourtPulse() {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    if (sportProx < 0.15 || (presetKey !== 'afternoon' && presetKey !== 'morning' && presetKey !== 'dusk')) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(118 + Math.random() * 16, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.09);
    const amp = 0.022 * sportProx * altAtten;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.max(0.001, amp), now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  function scheduleBirds() {
    birdTimer = cancelTimeout(birdTimer);
    if (!enabled) return;
    const baseDelay = presetKey === 'morning'
      ? (2000 + Math.random() * 3200)
      : presetKey === 'afternoon'
        ? (3100 + Math.random() * 4400)
        : (4400 + Math.random() * 5400);
    const delay = baseDelay / (0.75 + greenProx * 0.55);
    birdTimer = trackTimeout(() => {
      birdTimer = null;
      triggerBirdChirp();
      if (Math.random() > 0.55) {
        trackTimeout(triggerBirdChirp, 210 + Math.random() * 160);
      }
      scheduleBirds();
    }, delay);
  }

  function scheduleCourt() {
    courtTimer = cancelTimeout(courtTimer);
    if (!enabled) return;
    const delay = 1400 + Math.random() * 2600;
    courtTimer = trackTimeout(() => {
      courtTimer = null;
      triggerCourtPulse();
      if (sportProx > 0.45 && Math.random() > 0.45) {
        trackTimeout(triggerCourtPulse, 460 + Math.random() * 240);
      }
      scheduleCourt();
    }, delay);
  }

  function applyMix() {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const isRain = presetKey === 'dawn';
    const isApoc = presetKey === 'apocalypse';
    const targetMaster = enabled ? 0.34 : 0.0001;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(targetMaster, now, 0.22);

    const windBase = isRain ? 0.14 : isApoc ? 0.34 : (0.20 + (1 - altAtten) * 0.10);
    windGain.gain.setTargetAtTime(windBase, now, 0.35);
    windFilter.frequency.setTargetAtTime(isApoc ? 260 : isRain ? 340 : 440, now, 0.35);
    rainGain.gain.setTargetAtTime(isRain ? 0.42 : 0.0001, now, 0.35);
    if (waterGain) {
      const targetWater = isRain ? 0.08 * waterProx : 0.29 * waterProx * altAtten;
      waterGain.gain.setTargetAtTime(Math.max(0.0001, targetWater), now, 0.35);
    }
  }

  function setCampusData(data) {
    waterRings = (data?.水系 || [])
      .filter((w) => w.轮廓?.length >= 3)
      .map((w) => w.轮廓);
    sportCenters = (data?.运动场 || [])
      .filter((s) => s.轮廓?.length >= 3)
      .map((s) => {
        let sx = 0; let sz = 0;
        for (const p of s.轮廓) { sx += p[0]; sz += p[1]; }
        const cx = sx / s.轮廓.length;
        const cz = sz / s.轮廓.length;
        let maxR = 16;
        for (const p of s.轮廓) maxR = Math.max(maxR, Math.hypot(p[0] - cx, p[1] - cz));
        return { x: cx, z: cz, r: maxR };
      });
    greenCenters = (data?.绿地 || [])
      .filter((g) => g.轮廓?.length >= 3)
      .map((g) => {
        let gx = 0; let gz = 0;
        for (const p of g.轮廓) { gx += p[0]; gz += p[1]; }
        return { x: gx / g.轮廓.length, z: gz / g.轮廓.length };
      });
    waterProx = 0;
    sportProx = 0;
    greenProx = 0.45;
    if (ctx && ctx.state === 'running') applyMix();
  }

  function updateListener(pos, isFp = false, camY = 60) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return;
    const prevAltAtten = altAtten;
    altAtten = isFp ? 1.0 : Math.max(0.32, Math.min(0.85, 1.0 - (Math.max(0, camY - 24) / 220)));

    let minWaterD = Infinity;
    for (const ring of waterRings) {
      const d = distPointToRing(pos.x, pos.z, ring);
      if (d < minWaterD) minWaterD = d;
    }
    const nextWater = minWaterD < 52 ? Math.max(0, Math.min(1, 1 - (minWaterD - 8) / 44)) : 0;

    let minSportD = Infinity;
    for (const sc of sportCenters) {
      const d = Math.max(0, Math.hypot(pos.x - sc.x, pos.z - sc.z) - sc.r * 0.72);
      if (d < minSportD) minSportD = d;
    }
    const nextSport = minSportD < 48 ? Math.max(0, Math.min(1, 1 - minSportD / 48)) : 0;

    let minGreenD = Infinity;
    for (const gc of greenCenters) {
      const d = Math.hypot(pos.x - gc.x, pos.z - gc.z);
      if (d < minGreenD) minGreenD = d;
    }
    const nextGreen = Math.max(0.25, Math.min(1, 0.35 + (minGreenD < 75 ? (1 - minGreenD / 75) * 0.65 : 0) + nextWater * 0.25));

    const changed = Math.abs(nextWater - waterProx) > 0.04
      || Math.abs(nextSport - sportProx) > 0.05
      || Math.abs(altAtten - prevAltAtten) > 0.03;
    waterProx = nextWater;
    sportProx = nextSport;
    greenProx = nextGreen;
    if (enabled && changed) applyMix();
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
    if (enabled) {
      suspendTimer = cancelTimeout(suspendTimer);
      if (!ensureContext()) {
        enabled = false;
        return false;
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      applyMix();
      scheduleBirds();
      scheduleCourt();
    } else {
      clearPendingTimeouts();
      applyMix();
      if (ctx && ctx.state === 'running') {
        const activeCtx = ctx;
        suspendTimer = trackTimeout(() => {
          suspendTimer = null;
          if (!enabled && ctx === activeCtx && activeCtx.state === 'running') {
            activeCtx.suspend?.().catch?.(() => {});
          }
        }, 900);
      }
    }
    return enabled;
  }

  function setPreset(key) {
    presetKey = key || 'afternoon';
    applyMix();
  }

  function dispose() {
    enabled = false;
    clearPendingTimeouts();
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
    masterGain = null;
    windGain = null;
    windFilter = null;
    rainGain = null;
    rainFilter = null;
    waterGain = null;
    waterFilter = null;
  }

  return {
    setEnabled,
    toggle: () => setEnabled(!enabled),
    isEnabled: () => enabled,
    setPreset,
    setCampusData,
    updateListener,
    dispose,
  };
}
