// 文汇路 · 音乐学院旗舰玩法：《文汇琴房·4轨下落音游 + 自由钢琴演奏》
import {
  computeRating,
  createArcadeHud,
  createHiDpiCanvas,
  createParticleSystem,
  playComboHitSfx,
  playFailTone,
  playPianoNote,
  playSuccessChord,
  triggerShake,
} from './core.js';

const PIANO_WHITE = [
  { note: 'C4', label: 'Do', key: 'A', freq: 261.63 },
  { note: 'D4', label: 'Re', key: 'S', freq: 293.66 },
  { note: 'E4', label: 'Mi', key: 'D', freq: 329.63 },
  { note: 'F4', label: 'Fa', key: 'F', freq: 349.23 },
  { note: 'G4', label: 'Sol', key: 'G', freq: 392.0 },
  { note: 'A4', label: 'La', key: 'H', freq: 440.0 },
  { note: 'B4', label: 'Ti', key: 'J', freq: 493.88 },
  { note: 'C5', label: "Do'", key: 'K', freq: 523.25 },
];
const PIANO_BLACK = [
  { note: 'C#4', key: 'W', freq: 277.18, leftPct: 9.2 },
  { note: 'D#4', key: 'E', freq: 311.13, leftPct: 21.7 },
  { note: 'F#4', key: 'T', freq: 369.99, leftPct: 46.7 },
  { note: 'G#4', key: 'Y', freq: 415.3, leftPct: 59.2 },
  { note: 'A#4', key: 'U', freq: 466.16, leftPct: 71.7 },
];
const ALL_NOTES = Object.fromEntries([...PIANO_WHITE, ...PIANO_BLACK].map((n) => [n.note, n]));
const KEY_TO_PIANO = Object.fromEntries([...PIANO_WHITE, ...PIANO_BLACK].map((n) => [`Key${n.key}`, n.note]));

const LANE_KEYS = ['D', 'F', 'J', 'K'];
const LANE_CODES = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
const LANE_COLORS = ['#38b29b', '#5bc0be', '#e6b84c', '#d96b78'];
const LANE_FALLBACK_NOTES = ['E4', 'G4', 'A4', 'C5'];
const JUDGE_Y = 236;
const TRAVEL_TIME = 1.48;
const TRACK_X = 76;
const TRACK_W = 408;
const LANE_W = TRACK_W / 4;

const stripBrackets = (s) => String(s || '').replace(/^《|》$/g, '');

export function renderRhythmPiano(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const songs = game?.config?.songs || [];
  let activeSongIdx = 0;
  let mode = 'rhythm';

  const activeOscs = new Set();
  const activeTimers = new Set();
  let modeAbort = null;

  function trackOscs(oscs) {
    for (const osc of oscs || []) {
      if (!osc) continue;
      activeOscs.add(osc);
      osc.addEventListener?.('ended', () => activeOscs.delete(osc), { once: true });
    }
  }

  function stopAudioAndTimers() {
    for (const tid of activeTimers) clearTimeout(tid);
    activeTimers.clear();
    for (const osc of activeOscs) {
      try { osc.stop(); } catch { /* ignore */ }
      try { osc.disconnect(); } catch { /* ignore */ }
    }
    activeOscs.clear();
  }

  signal.addEventListener('abort', () => {
    stopAudioAndTimers();
    modeAbort?.abort();
  }, { once: true });

  function getChartForSong(song) {
    if (Array.isArray(song?.chart) && song.chart.length > 0) {
      return song.chart.map((n, i) => ({
        id: i,
        time: Number(n.time),
        lane: Math.max(0, Math.min(3, Number(n.lane) || 0)),
        note: n.note || 'C4',
        state: 'pending',
      }));
    }
    const notes = song?.notes || ['C4', 'E4', 'G4', 'C5'];
    return notes.map((note, i) => ({
      id: i,
      time: 1.4 + i * 0.65,
      lane: i % 4,
      note,
      state: 'pending',
    }));
  }

  function playSongDemo() {
    stopAudioAndTimers();
    const song = songs[activeSongIdx];
    if (!song) return;
    const seq = Array.isArray(song.chart) && song.chart.length > 0
      ? song.chart.map((c) => ({ t: c.time * 420, note: c.note }))
      : (song.notes || []).map((note, i) => ({ t: i * 280, note }));
    const minT = seq.length ? Math.min(...seq.map((s) => s.t)) : 0;
    for (const item of seq) {
      const info = ALL_NOTES[item.note];
      if (!info) continue;
      const tid = setTimeout(() => {
        activeTimers.delete(tid);
        if (signal.aborted) return;
        trackOscs(playPianoNote(info.freq, 0.42, 0.1, 0));
      }, Math.max(0, item.t - minT));
      activeTimers.add(tid);
    }
  }

  // ---------- 顶部模式与曲目单行紧凑切换栏（消除 720p 纵向滚动条） ----------
  const topBar = document.createElement('div');
  topBar.className = '小游戏选项卡行';
  const modeRhythmBtn = document.createElement('button');
  modeRhythmBtn.type = 'button';
  modeRhythmBtn.className = '小游戏标签钮 激活';
  modeRhythmBtn.textContent = '4轨音游';

  const modeFreeBtn = document.createElement('button');
  modeFreeBtn.type = 'button';
  modeFreeBtn.className = '小游戏标签钮';
  modeFreeBtn.textContent = '自由钢琴';

  const demoBtn = document.createElement('button');
  demoBtn.type = 'button';
  demoBtn.className = '小游戏次钮';
  demoBtn.textContent = '示范试听';
  demoBtn.addEventListener('click', playSongDemo, { signal });
  topBar.append(modeRhythmBtn, modeFreeBtn, demoBtn);

  const songBtns = songs.map((s, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `小游戏标签钮${idx === 0 ? ' 激活' : ''}`;
    b.textContent = s.difficulty ? `${stripBrackets(s.name)}·${s.difficulty}` : stripBrackets(s.name);
    b.addEventListener('click', () => {
      activeSongIdx = idx;
      songBtns.forEach((btn, i) => btn.classList.toggle('激活', i === idx));
      mountMode();
    }, { signal });
    topBar.appendChild(b);
    return b;
  });

  const bodyHost = document.createElement('div');
  bodyHost.style.display = 'flex';
  bodyHost.style.flexDirection = 'column';
  bodyHost.style.gap = '6px';
  stageEl.append(topBar, bodyHost);

  modeRhythmBtn.addEventListener('click', () => {
    if (mode === 'rhythm') return;
    mode = 'rhythm';
    modeRhythmBtn.classList.add('激活');
    modeFreeBtn.classList.remove('激活');
    mountMode();
  }, { signal });

  modeFreeBtn.addEventListener('click', () => {
    if (mode === 'free') return;
    mode = 'free';
    modeFreeBtn.classList.add('激活');
    modeRhythmBtn.classList.remove('激活');
    mountMode();
  }, { signal });

  function mountMode() {
    stopAudioAndTimers();
    modeAbort?.abort();
    modeAbort = new AbortController();
    const localSig = modeAbort.signal;
    bodyHost.replaceChildren();
    if (mode === 'rhythm') mountRhythm(localSig);
    else mountFreePiano(localSig);
  }

  // ---------- 4 轨下落式音游模式 ----------
  function mountRhythm(localSig) {
    const song = songs[activeSongIdx] || { name: '琴房练习曲', notes: ['C4', 'E4', 'G4', 'C5'] };
    const particles = createParticleSystem();
    let chart = getChartForSong(song);
    const totalNotes = chart.length;
    const endTime = totalNotes ? chart[totalNotes - 1].time + 0.65 : 2;

    const hud = createArcadeHud(bodyHost, {
      items: [
        { id: 'score', label: '得分', value: '0' },
        { id: 'combo', label: '连击', value: '0' },
        { id: 'acc', label: '准度', value: '100%' },
        { id: 'prog', label: '进度', value: `0/${totalNotes}` },
      ],
      bestRecord,
      onRestart: () => restartChart(true),
      signal: localSig,
    });

    const shell = document.createElement('div');
    shell.className = '旗舰画布壳';
    const view = createHiDpiCanvas(560, 286, '旗舰画布');
    shell.appendChild(view.canvas);
    bodyHost.appendChild(shell);

    const padRow = document.createElement('div');
    padRow.className = '旗舰轨道键行';
    const padBtns = LANE_KEYS.map((k, lane) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = '旗舰轨道键';
      b.style.borderBottom = `3px solid ${LANE_COLORS[lane]}`;
      b.innerHTML = `${k}<small>第 ${lane + 1} 轨</small>`;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        pressLane(lane);
      }, { signal: localSig });
      padRow.appendChild(b);
      return b;
    });
    bodyHost.appendChild(padRow);

    const hintEl = document.createElement('div');
    hintEl.className = '小游戏提示字';
    hintEl.textContent = '音符落至青瓷发光判定线时敲击 D / F / J / K 或点按对应轨道键（支持直接点画布）';
    bodyHost.appendChild(hintEl);

    let phase = 'ready'; // ready | countdown | playing | done
    let countdown = 1.05;
    let songElapsed = 0;
    let combo = 0;
    let maxCombo = 0;
    let weightedSum = 0;
    let judged = 0;
    let counts = { perfect: 0, great: 0, good: 0, miss: 0 };
    let laneFlash = [0, 0, 0, 0];
    let waveEnergy = 0;
    let resultData = null;
    let lastTs = performance.now();
    let rafId = 0;

    function currentScore() {
      if (totalNotes === 0) return 0;
      const acc = judged > 0 ? weightedSum / totalNotes : 0;
      const cBonus = Math.min(10, (maxCombo / totalNotes) * 10);
      return Math.round(Math.min(100, acc * 90 + cBonus));
    }

    function syncHud() {
      const accPct = judged > 0 ? Math.round((weightedSum / judged) * 100) : 100;
      hud.setStat('score', `${currentScore()}`);
      hud.setStat('combo', `${combo}`, combo >= 5 ? 'good' : '');
      hud.setStat('acc', `${accPct}%`, accPct >= 88 ? 'good' : accPct < 65 ? 'bad' : '');
      hud.setStat('prog', `${judged}/${totalNotes}`);
    }

    function restartChart(autoStart = false) {
      stopAudioAndTimers();
      chart = getChartForSong(song);
      combo = 0;
      maxCombo = 0;
      weightedSum = 0;
      judged = 0;
      counts = { perfect: 0, great: 0, good: 0, miss: 0 };
      songElapsed = 0;
      countdown = 1.05;
      laneFlash = [0, 0, 0, 0];
      resultData = null;
      particles.clear();
      phase = autoStart ? 'countdown' : 'ready';
      resetRun?.();
      syncHud();
    }

    function flashPad(lane) {
      laneFlash[lane] = 1.0;
      const btn = padBtns[lane];
      if (!btn) return;
      btn.classList.add('按下');
      const tid = setTimeout(() => {
        activeTimers.delete(tid);
        if (!localSig.aborted) btn.classList.remove('按下');
      }, 110);
      activeTimers.add(tid);
    }

    function resolveHit(target, judge, weight, label, color) {
      target.state = judge;
      judged += 1;
      weightedSum += weight;
      counts[judge] += 1;
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      waveEnergy = 1.0;
      const lx = TRACK_X + target.lane * LANE_W + LANE_W * 0.5;
      const info = ALL_NOTES[target.note];
      if (info) trackOscs(playPianoNote(info.freq, 0.44, 0.12));
      playComboHitSfx(combo, judge);
      particles.emit(lx, JUDGE_Y, {
        count: judge === 'perfect' ? 14 : 9,
        color,
        speed: judge === 'perfect' ? 120 : 85,
        size: judge === 'perfect' ? 4.5 : 3.5,
        life: 0.45,
        gravity: 110,
        shape: judge === 'perfect' ? 'star' : 'circle',
      });
      particles.emitText(lx, JUDGE_Y - 26, label, { color, size: 15, life: 0.55 });
      syncHud();
    }

    function pressLane(lane) {
      if (phase === 'ready') {
        phase = 'countdown';
        countdown = 0.9;
        return;
      }
      if (phase === 'done') return;
      flashPad(lane);

      if (phase === 'countdown') {
        const fb = ALL_NOTES[LANE_FALLBACK_NOTES[lane]];
        if (fb) trackOscs(playPianoNote(fb.freq, 0.25, 0.08));
        return;
      }

      // 在对应轨道寻找时间差最小的 pending 音符
      let best = null;
      let bestDelta = Infinity;
      for (const n of chart) {
        if (n.state !== 'pending' || n.lane !== lane) continue;
        const d = Math.abs(n.time - songElapsed);
        if (d < bestDelta) {
          bestDelta = d;
          best = n;
        }
      }
      if (!best || bestDelta > 0.21) {
        const fb = ALL_NOTES[LANE_FALLBACK_NOTES[lane]];
        if (fb) trackOscs(playPianoNote(fb.freq, 0.22, 0.07));
        return;
      }
      if (bestDelta <= 0.065) resolveHit(best, 'perfect', 1.0, 'PERFECT', '#ffd866');
      else if (bestDelta <= 0.135) resolveHit(best, 'great', 0.75, 'GREAT', '#62e6c0');
      else resolveHit(best, 'good', 0.45, 'GOOD', '#9ad0ff');
    }

    function finishSong() {
      phase = 'done';
      const score = currentScore();
      const accPct = totalNotes > 0 ? Math.round((weightedSum / totalNotes) * 100) : 0;
      const rating = computeRating(score);
      resultData = { rating, accPct };
      if (rating.passed) {
        playSuccessChord();
        finish({
          score: rating.score,
          grade: rating.grade,
          note: `《${stripBrackets(song.name)}》${rating.grade}级（准度 ${accPct}% · 最大连击 ×${maxCombo}）`,
        });
      } else {
        playFailTone();
        hintEl.textContent = '节奏差了一拍，点击「再来一局」重新演奏！';
      }
    }

    function update(dt) {
      particles.update(dt);
      waveEnergy = Math.max(0, waveEnergy - dt * 2.4);
      for (let i = 0; i < 4; i += 1) laneFlash[i] = Math.max(0, laneFlash[i] - dt * 5.2);

      if (phase === 'countdown') {
        countdown -= dt;
        if (countdown <= 0) {
          phase = 'playing';
          songElapsed = 0;
        }
      } else if (phase === 'playing') {
        songElapsed += dt;
        for (const n of chart) {
          if (n.state === 'pending' && songElapsed - n.time > 0.21) {
            n.state = 'miss';
            judged += 1;
            counts.miss += 1;
            combo = 0;
            const lx = TRACK_X + n.lane * LANE_W + LANE_W * 0.5;
            particles.emitText(lx, JUDGE_Y - 18, 'MISS', { color: '#ff8a8a', size: 14, life: 0.52 });
            triggerShake(shell, 3, 120);
            syncHud();
          }
        }
        if (songElapsed >= endTime) {
          finishSong();
        }
      }
    }

    function render() {
      const g = view.ctx;
      const bg = g.createLinearGradient(0, 0, 0, view.height);
      bg.addColorStop(0, '#121d1b');
      bg.addColorStop(1, '#1c2d29');
      g.fillStyle = bg;
      g.fillRect(0, 0, view.width, view.height);

      // 顶部动态音浪装饰
      const barCount = 28;
      for (let i = 0; i < barCount; i += 1) {
        const x = TRACK_X + 6 + (i / barCount) * (TRACK_W - 12);
        const h = 8 + Math.abs(Math.sin(performance.now() * 0.004 + i * 0.7)) * (14 + waveEnergy * 26);
        g.fillStyle = `rgba(90, 210, 180, ${0.12 + waveEnergy * 0.14})`;
        g.fillRect(x, 0, 8, h);
      }

      // 4 条下落轨道
      for (let lane = 0; lane < 4; lane += 1) {
        const lx = TRACK_X + lane * LANE_W;
        g.fillStyle = lane % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.12)';
        g.fillRect(lx, 0, LANE_W, view.height);

        if (laneFlash[lane] > 0.01) {
          const beam = g.createLinearGradient(0, JUDGE_Y, 0, 40);
          beam.addColorStop(0, `rgba(110, 232, 198, ${laneFlash[lane] * 0.42})`);
          beam.addColorStop(1, 'rgba(110, 232, 198, 0)');
          g.fillStyle = beam;
          g.fillRect(lx + 2, 40, LANE_W - 4, JUDGE_Y - 40);
        }

        g.strokeStyle = 'rgba(200, 235, 226, 0.14)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(lx, 0);
        g.lineTo(lx, view.height);
        g.stroke();

        // 底部键帽标记
        g.font = '800 14px "Noto Sans SC", monospace';
        g.fillStyle = laneFlash[lane] > 0.2 ? '#ffffff' : 'rgba(235,246,242,0.72)';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(LANE_KEYS[lane], lx + LANE_W * 0.5, 264);
      }
      g.strokeStyle = 'rgba(200, 235, 226, 0.14)';
      g.beginPath();
      g.moveTo(TRACK_X + TRACK_W, 0);
      g.lineTo(TRACK_X + TRACK_W, view.height);
      g.stroke();

      // 发光判定线
      g.save();
      g.shadowColor = '#5ee8c4';
      g.shadowBlur = 12;
      g.strokeStyle = '#9ef5dd';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(TRACK_X, JUDGE_Y);
      g.lineTo(TRACK_X + TRACK_W, JUDGE_Y);
      g.stroke();
      g.restore();

      // 中央柔和连击水印
      if (phase === 'playing' && combo >= 2) {
        g.save();
        g.font = '800 48px "Noto Sans SC", monospace';
        g.fillStyle = 'rgba(230, 198, 108, 0.24)';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(`${combo}`, 280, 152);
        g.font = '700 12px "Noto Sans SC", sans-serif';
        g.fillText('COMBO', 280, 184);
        g.restore();
      }

      // 下落音符
      for (const n of chart) {
        if (n.state !== 'pending') continue;
        const dt = n.time - songElapsed;
        if (dt > TRAVEL_TIME || dt < -0.22) continue;
        const progress = 1 - dt / TRAVEL_TIME;
        const ny = progress * JUDGE_Y;
        const lx = TRACK_X + n.lane * LANE_W + 9;
        const nw = LANE_W - 18;
        const nh = 26;
        g.save();
        g.fillStyle = LANE_COLORS[n.lane];
        g.beginPath();
        g.roundRect(lx, ny - nh * 0.5, nw, nh, 7);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.68)';
        g.lineWidth = 1.5;
        g.stroke();
        const label = ALL_NOTES[n.note]?.label || n.note;
        g.font = '800 12px "Noto Sans SC", sans-serif';
        g.fillStyle = '#12201d';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(label, lx + nw * 0.5, ny + 0.5);
        g.restore();
      }

      particles.draw(g);

      if (phase === 'ready') {
        g.save();
        g.fillStyle = 'rgba(12, 20, 18, 0.72)';
        g.fillRect(0, 0, view.width, view.height);
        g.font = '700 19px "Noto Serif SC", serif';
        g.fillStyle = '#f5f0e2';
        g.textAlign = 'center';
        g.fillText(`《${stripBrackets(song.name)}》`, 280, 102);
        g.font = '600 12px "Noto Sans SC", sans-serif';
        g.fillStyle = '#a8cfc3';
        g.fillText(`${song.difficulty || '标准'} · 共 ${totalNotes} 音符 · 键盘 D/F/J/K 或点击轨道`, 280, 130);
        g.fillStyle = '#257c6a';
        g.beginPath();
        g.roundRect(212, 156, 136, 40, 20);
        g.fill();
        g.strokeStyle = '#8ef0d4';
        g.lineWidth = 1.8;
        g.stroke();
        g.font = '700 15px "Noto Sans SC", sans-serif';
        g.fillStyle = '#ffffff';
        g.fillText('开始演奏', 280, 177);
        g.restore();
      } else if (phase === 'countdown') {
        const num = Math.max(1, Math.ceil((countdown / 1.05) * 3));
        g.save();
        g.font = '800 58px "Noto Sans SC", monospace';
        g.fillStyle = '#ffd866';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(`${num}`, 280, 142);
        g.restore();
      } else if (phase === 'done' && resultData) {
        const { rating, accPct } = resultData;
        g.save();
        g.fillStyle = 'rgba(10, 18, 16, 0.84)';
        g.fillRect(0, 0, view.width, view.height);
        const col = rating.grade === 'S' ? '#f0be4a' : rating.grade === 'A' ? '#4ec9a8' : rating.grade === 'B' ? '#58a6c4' : '#d65a4e';
        g.fillStyle = col;
        g.beginPath();
        g.arc(280, 92, 32, 0, Math.PI * 2);
        g.fill();
        g.font = '800 32px "Noto Sans SC", sans-serif';
        g.fillStyle = '#12201d';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(rating.grade, 280, 94);
        g.font = '700 18px "Noto Sans SC", sans-serif';
        g.fillStyle = '#f5f0e2';
        g.fillText(`${rating.label} · ${rating.score} 分`, 280, 148);
        g.font = '600 12.5px "Noto Sans SC", sans-serif';
        g.fillStyle = '#b4d6cb';
        g.fillText(`准度 ${accPct}%  ·  最大连击 ×${maxCombo}`, 280, 178);
        g.fillText(`PERFECT ${counts.perfect}  ·  GREAT ${counts.great}  ·  GOOD ${counts.good}  ·  MISS ${counts.miss}`, 280, 204);
        g.fillStyle = '#f6d57a';
        g.fillText('点击右上角「再来一局」可冲刺更高评级', 280, 240);
        g.restore();
      }
    }

    view.canvas.addEventListener('pointerdown', (e) => {
      if (phase === 'ready') {
        phase = 'countdown';
        countdown = 0.9;
        return;
      }
      if (phase !== 'playing') return;
      const [lx] = view.toLocal(e.clientX, e.clientY);
      if (lx >= TRACK_X && lx <= TRACK_X + TRACK_W) {
        const lane = Math.floor((lx - TRACK_X) / LANE_W);
        pressLane(Math.max(0, Math.min(3, lane)));
      }
    }, { signal: localSig });

    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
      const lane = LANE_CODES.indexOf(e.code);
      if (lane >= 0) {
        e.preventDefault();
        pressLane(lane);
      } else if (e.code === 'Space' && phase === 'ready') {
        e.preventDefault();
        phase = 'countdown';
        countdown = 0.9;
      }
    }, { signal: localSig });

    const tick = (now) => {
      if (localSig.aborted || signal.aborted) return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      update(dt);
      render();
      rafId = requestAnimationFrame(tick);
    };
    localSig.addEventListener('abort', () => cancelAnimationFrame(rafId), { once: true });
    syncHud();
    render();
    rafId = requestAnimationFrame(tick);
  }

  // ---------- 自由钢琴演奏 + 曲谱跟弹模式 ----------
  function mountFreePiano(localSig) {
    const song = songs[activeSongIdx] || { name: '练习曲', notes: ['C4', 'E4', 'G4', 'C5'] };
    let cursor = 0;
    let completedOnce = false;
    const keyMap = new Map();
    const keyTimers = new Map();

    localSig.addEventListener('abort', () => {
      for (const [btn, tid] of keyTimers.entries()) {
        clearTimeout(tid);
        btn.classList.remove('按下');
      }
      keyTimers.clear();
    }, { once: true });

    const guideLine = document.createElement('div');
    guideLine.className = '小游戏引导行';
    const pianoWrap = document.createElement('div');
    pianoWrap.className = '钢琴舞台';

    const refreshGuide = () => {
      for (const el of keyMap.values()) el.classList.remove('目标音');
      const nextNote = song.notes?.[cursor];
      if (nextNote && keyMap.has(nextNote)) keyMap.get(nextNote).classList.add('目标音');
      const info = ALL_NOTES[nextNote];
      const title = stripBrackets(song.name);
      guideLine.textContent = nextNote
        ? `曲谱跟弹《${title}》（${cursor}/${song.notes.length}）：按下「${nextNote} · ${info?.label || ''} [键盘 ${info?.key || ''}]」，也可自由弹奏`
        : `完成《${title}》跟弹！`;
    };

    const triggerNote = (noteId) => {
      const info = ALL_NOTES[noteId];
      if (!info) return;
      trackOscs(playPianoNote(info.freq, 0.52, 0.13));
      const btn = keyMap.get(noteId);
      if (btn) {
        const prev = keyTimers.get(btn);
        if (prev) clearTimeout(prev);
        btn.classList.add('按下');
        const tid = setTimeout(() => {
          keyTimers.delete(btn);
          if (!localSig.aborted) btn.classList.remove('按下');
        }, 160);
        keyTimers.set(btn, tid);
      }
      if (song.notes?.[cursor] === noteId) {
        cursor += 1;
        if (cursor >= song.notes.length) {
          cursor = 0;
          if (!completedOnce) {
            completedOnce = true;
            playSuccessChord();
            finish({ score: 80, grade: 'A', note: `自由琴房完整奏响《${stripBrackets(song.name)}》` });
          }
        }
        refreshGuide();
      }
    };

    const whiteRow = document.createElement('div');
    whiteRow.className = '钢琴白键行';
    for (const wk of PIANO_WHITE) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = '钢琴白键';
      b.innerHTML = `<span class="音名">${wk.label}</span><small>${wk.key}</small>`;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        triggerNote(wk.note);
      }, { signal: localSig });
      whiteRow.appendChild(b);
      keyMap.set(wk.note, b);
    }

    const blackRow = document.createElement('div');
    blackRow.className = '钢琴黑键层';
    for (const bk of PIANO_BLACK) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = '钢琴黑键';
      b.style.left = `${bk.leftPct}%`;
      b.innerHTML = `<small>${bk.key}</small>`;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        triggerNote(bk.note);
      }, { signal: localSig });
      blackRow.appendChild(b);
      keyMap.set(bk.note, b);
    }

    pianoWrap.append(whiteRow, blackRow);
    const tip = document.createElement('div');
    tip.className = '小游戏提示字';
    tip.textContent = '键盘白键 A~K · 黑键 W/E/T/Y/U；完整跟弹曲谱或切回「节奏闯关」挑战 S 级！';
    bodyHost.append(guideLine, pianoWrap, tip);
    refreshGuide();

    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
      const note = KEY_TO_PIANO[e.code];
      if (note) {
        e.preventDefault();
        triggerNote(note);
      }
    }, { signal: localSig });
  }

  mountMode();
}
