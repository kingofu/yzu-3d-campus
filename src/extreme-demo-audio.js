// 极端气候与灾害演练程序化 Web Audio 音效合成器（零外部音频文件依赖）
// 负责台风/暴雪/沙尘/龙卷风啸声、特大暴雨、地震预警音与低频地鸣、冰雹敲击、碎瓦滚石撞击、盛夏蝉鸣及极光空灵垫音。

const SCENARIO_PROFILES = {
  typhoon: { wind: 0.44, windFreq: 310, windQ: 1.4, lfoHz: 0.36, lfoDepth: 190, rain: 0.46, rainFreq: 1050, rumble: 0.14, rumbleFreq: 75, cicada: 0, aurora: 0 },
  blizzard: { wind: 0.46, windFreq: 520, windQ: 2.2, lfoHz: 0.28, lfoDepth: 260, rain: 0.04, rainFreq: 2400, rumble: 0.08, rumbleFreq: 68, cicada: 0, aurora: 0 },
  dense_fog: { wind: 0.11, windFreq: 210, windQ: 0.9, lfoHz: 0.12, lfoDepth: 45, rain: 0, rainFreq: 1400, rumble: 0.04, rumbleFreq: 55, cicada: 0, aurora: 0 },
  sandstorm: { wind: 0.42, windFreq: 680, windQ: 1.8, lfoHz: 0.42, lfoDepth: 320, rain: 0.12, rainFreq: 3200, rumble: 0.10, rumbleFreq: 80, cicada: 0, aurora: 0 },
  heatwave: { wind: 0.07, windFreq: 360, windQ: 0.8, lfoHz: 0.15, lfoDepth: 50, rain: 0, rainFreq: 1400, rumble: 0, rumbleFreq: 65, cicada: 0.22, aurora: 0 },
  hailstorm: { wind: 0.36, windFreq: 400, windQ: 1.5, lfoHz: 0.38, lfoDepth: 210, rain: 0.38, rainFreq: 1550, rumble: 0.12, rumbleFreq: 82, cicada: 0, aurora: 0 },
  earthquake: { wind: 0.12, windFreq: 240, windQ: 1.0, lfoHz: 0.22, lfoDepth: 80, rain: 0, rainFreq: 1200, rumble: 0.56, rumbleFreq: 62, cicada: 0, aurora: 0 },
  mudslide: { wind: 0.26, windFreq: 320, windQ: 1.2, lfoHz: 0.30, lfoDepth: 120, rain: 0.36, rainFreq: 1100, rumble: 0.48, rumbleFreq: 88, cicada: 0, aurora: 0 },
  tornado: { wind: 0.50, windFreq: 440, windQ: 2.8, lfoHz: 0.58, lfoDepth: 290, rain: 0.10, rainFreq: 1800, rumble: 0.44, rumbleFreq: 72, cicada: 0, aurora: 0 },
  aurora: { wind: 0.08, windFreq: 260, windQ: 1.0, lfoHz: 0.10, lfoDepth: 40, rain: 0, rainFreq: 1400, rumble: 0, rumbleFreq: 55, cicada: 0, aurora: 0.16 },
};

export function createExtremeDemoAudio() {
  let ctx = null;
  let masterGain = null;
  let noiseBuf = null;
  let windGain = null;
  let windFilter = null;
  let windLfo = null;
  let windLfoGain = null;
  let rainGain = null;
  let rainFilter = null;
  let rumbleGain = null;
  let rumbleFilter = null;
  let rumbleOsc = null;
  let cicadaGain = null;
  let auroraGain = null;

  let enabled = false;
  let scenarioId = null;
  let intensity = 1.0;
  let suspendTimer = null;
  const timers = new Set();

  function trackTimeout(fn, ms) {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  }

  function clearTimers() {
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
    if (suspendTimer) {
      window.clearTimeout(suspendTimer);
      suspendTimer = null;
    }
  }

  function ensureContext() {
    if (ctx) return true;
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      ctx = new AudioCtx();
    } catch {
      return false;
    }

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(ctx.destination);

    // 4 秒循环粉红/棕噪混合基底缓冲
    const sr = ctx.sampleRate;
    const len = sr * 4;
    noiseBuf = ctx.createBuffer(1, len, sr);
    const ch = noiseBuf.getChannelData(0);
    let b0 = 0; let b1 = 0; let b2 = 0;
    for (let i = 0; i < len; i += 1) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      ch[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.22) * 1.45));
    }

    // 1. 狂风呼啸层
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.4;
    windGain = ctx.createGain();
    windGain.gain.value = 0.0001;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windSrc.start();

    windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.3;
    windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 140;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windLfo.start();

    // 2. 暴雨 / 飞沙高频冲击层
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuf;
    rainSrc.loop = true;
    rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1200;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.0001;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(masterGain);
    rainSrc.start();

    // 3. 低频地鸣 / 泥浆洪流 / 龙卷风涡旋轰鸣层
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = noiseBuf;
    rumbleSrc.loop = true;
    rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 78;
    rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.0001;
    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(masterGain);
    rumbleSrc.start();

    rumbleOsc = ctx.createOscillator();
    rumbleOsc.type = 'triangle';
    rumbleOsc.frequency.value = 46;
    const oscGain = ctx.createGain();
    oscGain.gain.value = 0.16;
    rumbleOsc.connect(oscGain);
    oscGain.connect(rumbleFilter);
    rumbleOsc.start();

    // 4a. 盛夏酷暑高亢蝉鸣层
    const cicadaSrc = ctx.createBufferSource();
    cicadaSrc.buffer = noiseBuf;
    cicadaSrc.loop = true;
    const cicadaBand = ctx.createBiquadFilter();
    cicadaBand.type = 'bandpass';
    cicadaBand.frequency.value = 4650;
    cicadaBand.Q.value = 6.5;
    const cicadaAmp = ctx.createGain();
    cicadaAmp.gain.value = 0.65;
    const cicadaLfo = ctx.createOscillator();
    cicadaLfo.frequency.value = 14.5;
    const cicadaLfoGain = ctx.createGain();
    cicadaLfoGain.gain.value = 0.35;
    cicadaLfo.connect(cicadaLfoGain);
    cicadaLfoGain.connect(cicadaAmp.gain);
    cicadaGain = ctx.createGain();
    cicadaGain.gain.value = 0.0001;
    cicadaSrc.connect(cicadaBand);
    cicadaBand.connect(cicadaAmp);
    cicadaAmp.connect(cicadaGain);
    cicadaGain.connect(masterGain);
    cicadaSrc.start();
    cicadaLfo.start();

    // 4b. 极光夜空空灵五度和声氛围垫音
    const auroraFilter = ctx.createBiquadFilter();
    auroraFilter.type = 'lowpass';
    auroraFilter.frequency.value = 620;
    auroraGain = ctx.createGain();
    auroraGain.gain.value = 0.0001;
    auroraFilter.connect(auroraGain);
    auroraGain.connect(masterGain);
    for (const [freq, detune] of [[220, -4], [329.63, 3], [440, 2]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq;
      o.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = 0.28;
      o.connect(g);
      g.connect(auroraFilter);
      o.start();
    }
    const auroraLfo = ctx.createOscillator();
    auroraLfo.frequency.value = 0.14;
    const auroraLfoGain = ctx.createGain();
    auroraLfoGain.gain.value = 180;
    auroraLfo.connect(auroraLfoGain);
    auroraLfoGain.connect(auroraFilter.frequency);
    auroraLfo.start();

    return true;
  }

  function applyMix() {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const active = enabled && Boolean(scenarioId);
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(active ? 0.36 : 0.0001, now, 0.22);

    const p = SCENARIO_PROFILES[scenarioId] || null;
    const scale = Math.max(0.05, Math.min(1.8, intensity));
    if (!p || !active) {
      windGain.gain.setTargetAtTime(0.0001, now, 0.25);
      rainGain.gain.setTargetAtTime(0.0001, now, 0.25);
      rumbleGain.gain.setTargetAtTime(0.0001, now, 0.25);
      cicadaGain.gain.setTargetAtTime(0.0001, now, 0.25);
      auroraGain.gain.setTargetAtTime(0.0001, now, 0.25);
      return;
    }

    windGain.gain.setTargetAtTime(Math.max(0.0001, p.wind * scale), now, 0.30);
    windFilter.frequency.setTargetAtTime(p.windFreq * (0.85 + 0.25 * scale), now, 0.30);
    windFilter.Q.setTargetAtTime(p.windQ, now, 0.30);
    windLfo.frequency.setTargetAtTime(p.lfoHz, now, 0.30);
    windLfoGain.gain.setTargetAtTime(p.lfoDepth * Math.min(1.4, scale), now, 0.30);

    rainGain.gain.setTargetAtTime(Math.max(0.0001, p.rain * Math.min(1.4, scale)), now, 0.30);
    rainFilter.frequency.setTargetAtTime(p.rainFreq, now, 0.30);

    rumbleGain.gain.setTargetAtTime(Math.max(0.0001, p.rumble * scale), now, 0.22);
    rumbleFilter.frequency.setTargetAtTime(p.rumbleFreq * (0.85 + 0.2 * scale), now, 0.25);

    cicadaGain.gain.setTargetAtTime(Math.max(0.0001, p.cicada * scale), now, 0.35);
    auroraGain.gain.setTargetAtTime(Math.max(0.0001, p.aurora * scale), now, 0.45);
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
    if (enabled) {
      if (suspendTimer) { window.clearTimeout(suspendTimer); suspendTimer = null; }
      if (!ensureContext()) { enabled = false; return false; }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      applyMix();
    } else {
      clearTimers();
      applyMix();
      if (ctx && ctx.state === 'running') {
        const cur = ctx;
        suspendTimer = window.setTimeout(() => {
          suspendTimer = null;
          if (!enabled && ctx === cur && cur.state === 'running') cur.suspend?.().catch?.(() => {});
        }, 650);
      }
    }
    return enabled;
  }

  function setScenario(nextId) {
    scenarioId = nextId || null;
    intensity = 1.0;
    if (enabled && scenarioId && ensureContext() && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    applyMix();
  }

  function setIntensity(nextMult = 1.0) {
    const clamped = Math.max(0.05, Math.min(1.8, Number(nextMult) || 0.05));
    if (Math.abs(clamped - intensity) < 0.03) return;
    intensity = clamped;
    applyMix();
  }

  function triggerThunder(strength = 1.0, delayMs = 200) {
    if (!enabled || !ctx || ctx.state !== 'running' || !noiseBuf) return;
    trackTimeout(() => {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const s = Math.max(0.3, Math.min(1.4, strength));
      // 炸裂初声 + 2.6 秒低通滚雷尾音
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400 * s, now);
      lp.frequency.exponentialRampToValueAtTime(95, now + 0.35);
      lp.frequency.exponentialRampToValueAtTime(52, now + 2.5);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.68 * s, now + 0.035);
      g.gain.exponentialRampToValueAtTime(0.28 * s, now + 0.45);
      g.gain.exponentialRampToValueAtTime(0.001, now + 2.7);
      src.connect(lp);
      lp.connect(g);
      g.connect(masterGain);
      src.start(now, Math.random() * 1.2, 2.8);
    }, Math.max(0, delayMs));
  }

  function triggerHailPelt(strength = 1.0) {
    if (!enabled || !ctx || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime;
    const count = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i += 1) {
      const t0 = now + i * (0.025 + Math.random() * 0.045);
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2100 + Math.random() * 2400;
      bp.Q.value = 4.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.24 * strength, t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.042);
      src.connect(bp);
      bp.connect(g);
      g.connect(masterGain);
      src.start(t0, Math.random() * 2.5, 0.06);
    }
  }

  function triggerEarthquakeAlarm() {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i += 1) {
      const t0 = now + i * 0.42;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(860, t0);
      osc.frequency.setValueAtTime(1160, t0 + 0.11);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.18, t0 + 0.02);
      g.gain.setValueAtTime(0.18, t0 + 0.21);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.28);
    }
  }

  function triggerDebrisImpact(strength = 1.0) {
    if (!enabled || !ctx || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95 + Math.random() * 35, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.28 * strength, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(og);
    og.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.28);

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 950 + Math.random() * 650;
    bp.Q.value = 1.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.18 * strength, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(masterGain);
    src.start(now, Math.random() * 2.0, 0.2);
  }

  function stop() {
    clearTimers();
    scenarioId = null;
    intensity = 1.0;
    applyMix();
  }

  function dispose() {
    enabled = false;
    stop();
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
    masterGain = null;
    noiseBuf = null;
    windGain = null;
    rainGain = null;
    rumbleGain = null;
    cicadaGain = null;
    auroraGain = null;
  }

  return {
    setEnabled,
    isEnabled: () => enabled,
    setScenario,
    setIntensity,
    triggerThunder,
    triggerHailPelt,
    triggerEarthquakeAlarm,
    triggerDebrisImpact,
    stop,
    dispose,
  };
}
