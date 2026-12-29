// 扬州大学 3D 院系主题轻互动核心引擎：5 套传统模板 + Phase 1/2 旗舰与专业交互玩法与统一评级。
import { computeRating, playSuccessChord, playTone } from './games/core.js';
import { renderFriedRice } from './games/fried_rice.js';
import { renderRhythmPiano } from './games/rhythm_piano.js';
import { renderTitrationLab } from './games/titration_lab.js';
import { renderWaterSluice } from './games/water_sluice.js';
import { renderEcgCpr } from './games/ecg_cpr.js';
import { renderLibraryDash } from './games/library_dash.js';
import { renderMath24 } from './games/math24.js';
import { renderBasketballArc } from './games/basketball_arc.js';
import { renderMicroscopeLab } from './games/microscope_lab.js';
import { renderTrussBridge } from './games/truss_bridge.js';
import { renderCourtTrial } from './games/court_trial.js';
import { renderBizSandbox } from './games/biz_sandbox.js';

// ---------- 纯函数：格网连线 / 光路折射求解器（供渲染与自检复用） ----------
// 方向约定：0=北(-row), 1=东(+col), 2=南(+row), 3=西(-col)
const DIR_DR = [-1, 0, 1, 0];
const DIR_DC = [0, 1, 0, -1];
const OPP_DIR = [2, 3, 0, 1];

export function getTilePorts(type, rot = 0) {
  const r = ((rot % 4) + 4) % 4;
  let base = [false, false, false, false];
  if (type === 'straight') base = [true, false, true, false];
  else if (type === 'corner') base = [true, true, false, false];
  else if (type === 'tee') base = [true, true, true, false];
  else if (type === 'cross') base = [true, true, true, true];
  else return base;
  const out = [false, false, false, false];
  for (let i = 0; i < 4; i += 1) {
    out[(i + r) % 4] = base[i];
  }
  return out;
}

export function evaluateGridPuzzle(cfg, rots) {
  const { rows, cols, cells, start, goal } = cfg;
  const subType = cfg.subType || 'pipe';

  if (subType === 'laser') {
    const beamCells = new Set();
    const beamSegments = [];
    let r = start.row;
    let c = start.col;
    let dir = start.dir;
    const seenState = new Set();
    let solved = false;
    for (let step = 0; step < 36; step += 1) {
      if (r < 0 || r >= rows || c < 0 || c >= cols) break;
      const key = `${r},${c},${dir}`;
      if (seenState.has(key)) break;
      seenState.add(key);
      const idx = r * cols + c;
      const cell = cells[idx];
      if (!cell || cell.type === 'block') break;
      beamCells.add(idx);
      const inSide = OPP_DIR[dir];
      let outDir = dir;
      if (cell.type === 'mirror') {
        const rot = (rots[idx] ?? cell.rot ?? 0) % 2;
        if (rot === 0) {
          // '/' 镜：东<->北(1<->0), 南<->西(2<->3)
          outDir = dir === 1 ? 0 : dir === 0 ? 1 : dir === 2 ? 3 : 2;
        } else {
          // '\' 镜：东<->南(1<->2), 北<->西(0<->3)
          outDir = dir === 1 ? 2 : dir === 2 ? 1 : dir === 0 ? 3 : 0;
        }
      }
      beamSegments.push({ r, c, inSide, outDir });
      if (r === goal.row && c === goal.col && outDir === goal.dir) {
        solved = true;
        break;
      }
      r += DIR_DR[outDir];
      c += DIR_DC[outDir];
      dir = outDir;
    }
    return { solved, energized: beamCells, beamSegments };
  }

  const energized = new Set();
  const queue = [];
  const startIdx = start.row * cols + start.col;
  const startCell = cells[startIdx];
  const startPorts = startCell ? getTilePorts(startCell.type, rots[startIdx] ?? startCell.rot ?? 0) : [false, false, false, false];
  if (startPorts[start.dir]) {
    energized.add(startIdx);
    queue.push(startIdx);
  }
  while (queue.length > 0) {
    const idx = queue.shift();
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const cell = cells[idx];
    const ports = getTilePorts(cell.type, rots[idx] ?? cell.rot ?? 0);
    for (let d = 0; d < 4; d += 1) {
      if (!ports[d]) continue;
      const nr = r + DIR_DR[d];
      const nc = c + DIR_DC[d];
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nIdx = nr * cols + nc;
      if (energized.has(nIdx)) continue;
      const nCell = cells[nIdx];
      if (!nCell || nCell.type === 'block') continue;
      const nPorts = getTilePorts(nCell.type, rots[nIdx] ?? nCell.rot ?? 0);
      if (nPorts[OPP_DIR[d]]) {
        energized.add(nIdx);
        queue.push(nIdx);
      }
    }
  }
  const goalIdx = goal.row * cols + goal.col;
  const goalCell = cells[goalIdx];
  const goalPorts = goalCell ? getTilePorts(goalCell.type, rots[goalIdx] ?? goalCell.rot ?? 0) : [false, false, false, false];
  const solved = energized.has(goalIdx) && goalPorts[goal.dir];
  return { solved, energized, beamSegments: [] };
}

function shuffledCopy(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ---------- 模板一：韵律与节拍（Piano + Beat） ----------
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
const ALL_PIANO_NOTES = Object.fromEntries([...PIANO_WHITE, ...PIANO_BLACK].map((k) => [k.note, k]));
const KEY_TO_NOTE = Object.fromEntries([...PIANO_WHITE, ...PIANO_BLACK].map((k) => [`Key${k.key}`, k.note]));

function renderRhythm(stageEl, game, { signal, finish }) {
  const cfg = game.config || {};
  if (game.variant === 'piano') {
    const songs = cfg.songs || [];
    let activeSongIdx = 0;
    let freePlay = false;
    let cursor = 0;
    let completedOnce = false;

    const topBar = document.createElement('div');
    topBar.className = '小游戏选项卡行';
    const guideLine = document.createElement('div');
    guideLine.className = '小游戏引导行';
    const pianoWrap = document.createElement('div');
    pianoWrap.className = '钢琴舞台';
    const keyMap = new Map();
    const activeDemoOscs = new Set();
    const activeDemoTimers = new Set();
    const keyHighlightTimers = new Map();

    const stopDemoPlayback = () => {
      for (const tid of activeDemoTimers) clearTimeout(tid);
      activeDemoTimers.clear();
      for (const osc of activeDemoOscs) {
        try {
          osc.stop();
        } catch {
          // 忽略已停止节点
        }
        try {
          osc.disconnect();
        } catch {
          // 忽略断开异常
        }
      }
      activeDemoOscs.clear();
    };

    const clearKeyHighlightTimers = () => {
      for (const [btn, tid] of keyHighlightTimers.entries()) {
        clearTimeout(tid);
        btn.classList.remove('按下');
      }
      keyHighlightTimers.clear();
    };

    signal.addEventListener('abort', () => {
      stopDemoPlayback();
      clearKeyHighlightTimers();
    });

    const refreshGuide = () => {
      for (const el of keyMap.values()) el.classList.remove('目标音');
      if (freePlay) {
        guideLine.textContent = '自由演奏模式：点击琴键或按键盘 A~K / W·E·T·Y·U 随心创作旋律';
        return;
      }
      const song = songs[activeSongIdx];
      const nextNote = song?.notes?.[cursor];
      if (nextNote && keyMap.has(nextNote)) {
        keyMap.get(nextNote).classList.add('目标音');
      }
      const info = ALL_PIANO_NOTES[nextNote];
      guideLine.textContent = nextNote
        ? `曲谱跟弹 ${song.name}（${cursor}/${song.notes.length}）：请按下「${nextNote} · ${info?.label || ''} [键盘 ${info?.key || ''}]」`
        : `完成 ${song?.name} 演奏！`;
    };

    const triggerPianoNote = (noteId) => {
      const info = ALL_PIANO_NOTES[noteId];
      if (!info) return;
      playTone(info.freq, 0.45, 'triangle', 0.13);
      const btn = keyMap.get(noteId);
      if (btn) {
        const prevTid = keyHighlightTimers.get(btn);
        if (prevTid) clearTimeout(prevTid);
        btn.classList.add('按下');
        const tid = setTimeout(() => {
          keyHighlightTimers.delete(btn);
          if (!signal.aborted) btn.classList.remove('按下');
        }, 160);
        keyHighlightTimers.set(btn, tid);
      }
      if (!freePlay) {
        const song = songs[activeSongIdx];
        if (song && song.notes[cursor] === noteId) {
          cursor += 1;
          if (cursor >= song.notes.length) {
            cursor = 0;
            if (!completedOnce) {
              completedOnce = true;
              playSuccessChord();
              finish({ note: `${cfg.successNote || '演奏完成'}（已奏响${song.name}）` });
            }
          }
          refreshGuide();
        }
      }
    };

    songs.forEach((s, idx) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = `小游戏标签钮${idx === 0 ? ' 激活' : ''}`;
      tab.textContent = s.name;
      tab.addEventListener('click', () => {
        stopDemoPlayback();
        freePlay = false;
        activeSongIdx = idx;
        cursor = 0;
        for (const el of topBar.querySelectorAll('.小游戏标签钮')) el.classList.remove('激活');
        tab.classList.add('激活');
        refreshGuide();
      }, { signal });
      topBar.appendChild(tab);
    });

    const freeTab = document.createElement('button');
    freeTab.type = 'button';
    freeTab.className = '小游戏标签钮';
    freeTab.textContent = '自由演奏';
    freeTab.addEventListener('click', () => {
      stopDemoPlayback();
      freePlay = true;
      for (const el of topBar.querySelectorAll('.小游戏标签钮')) el.classList.remove('激活');
      freeTab.classList.add('激活');
      refreshGuide();
    }, { signal });
    topBar.appendChild(freeTab);

    const demoBtn = document.createElement('button');
    demoBtn.type = 'button';
    demoBtn.className = '小游戏次钮';
    demoBtn.textContent = '示范试听';
    demoBtn.addEventListener('click', () => {
      stopDemoPlayback();
      const song = songs[activeSongIdx];
      if (!song) return;
      song.notes.forEach((n, i) => {
        const info = ALL_PIANO_NOTES[n];
        if (!info) return;
        const tid = setTimeout(() => {
          activeDemoTimers.delete(tid);
          if (signal.aborted) return;
          const osc = playTone(info.freq, 0.36, 'triangle', 0.1, 0);
          if (osc) {
            activeDemoOscs.add(osc);
            osc.addEventListener('ended', () => activeDemoOscs.delete(osc), { once: true });
          }
        }, i * 240);
        activeDemoTimers.add(tid);
      });
    }, { signal });
    topBar.appendChild(demoBtn);

    const whiteRow = document.createElement('div');
    whiteRow.className = '钢琴白键行';
    for (const wk of PIANO_WHITE) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = '钢琴白键';
      btn.innerHTML = `<span class="音名">${wk.label}</span><small>${wk.key}</small>`;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        triggerPianoNote(wk.note);
      }, { signal });
      whiteRow.appendChild(btn);
      keyMap.set(wk.note, btn);
    }

    const blackRow = document.createElement('div');
    blackRow.className = '钢琴黑键层';
    for (const bk of PIANO_BLACK) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = '钢琴黑键';
      btn.style.left = `${bk.leftPct}%`;
      btn.innerHTML = `<small>${bk.key}</small>`;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        triggerPianoNote(bk.note);
      }, { signal });
      blackRow.appendChild(btn);
      keyMap.set(bk.note, btn);
    }

    pianoWrap.append(whiteRow, blackRow);
    stageEl.append(topBar, guideLine, pianoWrap);
    refreshGuide();

    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.target?.tagName === 'INPUT') return;
      const note = KEY_TO_NOTE[e.code];
      if (note) {
        e.preventDefault();
        triggerPianoNote(note);
      }
    }, { signal });
    return;
  }

  // beat 模式：节拍命中游标
  const targetHits = cfg.targetHits || 5;
  const speed = cfg.speed || 0.95;
  const zoneWidth = cfg.zoneWidth || 25;
  let hits = 0;
  let phase = 0;
  let lastTs = performance.now();
  let solved = false;
  let rafId = 0;

  const progressEl = document.createElement('div');
  progressEl.className = '小游戏引导行';
  const track = document.createElement('div');
  track.className = '节拍轨';
  const zone = document.createElement('div');
  zone.className = '节拍绿区';
  zone.style.width = `${zoneWidth}%`;
  zone.style.left = `${(100 - zoneWidth) / 2}%`;
  const cursorEl = document.createElement('div');
  cursorEl.className = '节拍光标';
  track.append(zone, cursorEl);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  hintEl.textContent = '留意节奏游标滑入青瓷绿区时稳稳触发';

  const hitBtn = document.createElement('button');
  hitBtn.type = 'button';
  hitBtn.className = '互动主钮 小游戏大钮';
  hitBtn.textContent = cfg.hitLabel || '精准判定 [空格 / 点击]';

  const updateProgress = () => {
    const dots = Array.from({ length: targetHits }, (_, i) => (i < hits ? '●' : '○')).join(' ');
    progressEl.textContent = `当前达标：${hits} / ${targetHits}　${dots}`;
  };

  const triggerHit = () => {
    if (solved) return;
    const pct = (0.5 - 0.5 * Math.cos(phase)) * 100;
    const half = zoneWidth / 2;
    if (Math.abs(pct - 50) <= half) {
      hits += 1;
      playTone(587.33 + hits * 45, 0.22, 'triangle', 0.11);
      hintEl.textContent = `节拍精准！（${hits}/${targetHits}）`;
      updateProgress();
      if (hits >= targetHits) {
        solved = true;
        hitBtn.disabled = true;
        playSuccessChord();
        finish({ note: cfg.successNote });
      }
    } else {
      playTone(196, 0.16, 'sine', 0.07);
      hintEl.textContent = '稍早或稍晚一点，放平呼吸抓准绿色甜区！';
    }
  };

  hitBtn.addEventListener('click', triggerHit, { signal });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      if (e.repeat) return;
      e.preventDefault();
      triggerHit();
    }
  }, { signal });

  const tick = (now) => {
    if (signal.aborted || solved) return;
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    phase += dt * speed * Math.PI * 1.9;
    const pct = (0.5 - 0.5 * Math.cos(phase)) * 100;
    cursorEl.style.left = `${pct.toFixed(2)}%`;
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
  signal.addEventListener('abort', () => cancelAnimationFrame(rafId));

  updateProgress();
  stageEl.append(progressEl, track, hintEl, hitBtn);
}

// ---------- 模板二：配方与合成（Titration + Mix） ----------
function renderFormula(stageEl, game, { signal, finish }) {
  const cfg = game.config || {};
  if (game.variant === 'titration') {
    let val = cfg.initial ?? 4.0;
    let solved = false;
    const min = cfg.min ?? 0;
    const max = cfg.max ?? 14;

    const meterBox = document.createElement('div');
    meterBox.className = '滴定容器';
    const readout = document.createElement('div');
    readout.className = '滴定读数';
    const tube = document.createElement('div');
    tube.className = '滴定液柱';
    const targetBand = document.createElement('div');
    targetBand.className = '滴定目标带';
    const loPct = ((cfg.targetMin - min) / (max - min)) * 100;
    const hiPct = ((cfg.targetMax - min) / (max - min)) * 100;
    targetBand.style.left = `${loPct}%`;
    targetBand.style.width = `${hiPct - loPct}%`;
    const fill = document.createElement('div');
    fill.className = '滴定液面';
    tube.append(fill, targetBand);

    const stateLabel = document.createElement('div');
    stateLabel.className = '小游戏提示字';

    const btnRow = document.createElement('div');
    btnRow.className = '小游戏控制列';

    const actionRow = document.createElement('div');
    actionRow.className = '小游戏底动作行';
    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = '互动主钮';
    submitBtn.textContent = cfg.submitLabel || '锁定测定结果';
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = '小游戏次钮';
    resetBtn.textContent = '重置重调';

    const refresh = () => {
      const pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
      fill.style.width = `${pct.toFixed(1)}%`;
      const inZone = val >= cfg.targetMin && val <= cfg.targetMax;
      if (val < cfg.targetMin) {
        fill.style.background = cfg.liquidColors?.low || '#cfe2ec';
        stateLabel.textContent = `${cfg.liquidLabels?.low || '尚未达标'} · 目标：${cfg.targetText}`;
      } else if (inZone) {
        fill.style.background = cfg.liquidColors?.mid || '#f3a6bf';
        stateLabel.textContent = `${cfg.liquidLabels?.mid || '已进入理想目标区间'} · 点击下方按钮提交！`;
      } else {
        fill.style.background = cfg.liquidColors?.high || '#b8326a';
        stateLabel.textContent = `${cfg.liquidLabels?.high || '过量偏高'} · 请微量回滴或重置！`;
      }
      readout.textContent = `${val.toFixed(2)} ${cfg.unit || ''}　（目标 ${cfg.targetMin} ~ ${cfg.targetMax}）`;
      submitBtn.classList.toggle('就绪高亮', inZone);
    };

    for (const ctrl of cfg.controls || []) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = '小游戏芯片钮';
      b.textContent = ctrl.label;
      b.addEventListener('click', () => {
        if (solved) return;
        val = Math.max(min, Math.min(max, Math.round((val + ctrl.delta) * 100) / 100));
        playTone(ctrl.delta > 0 ? 640 : 410, 0.12, 'sine', 0.07);
        refresh();
      }, { signal });
      btnRow.appendChild(b);
    }

    resetBtn.addEventListener('click', () => {
      if (solved) return;
      val = cfg.initial ?? 4.0;
      refresh();
    }, { signal });

    submitBtn.addEventListener('click', () => {
      if (solved) return;
      if (val >= cfg.targetMin && val <= cfg.targetMax) {
        solved = true;
        playSuccessChord();
        finish({ note: cfg.successNote });
      } else {
        playTone(220, 0.18, 'sine', 0.08);
        stateLabel.textContent = val < cfg.targetMin
          ? `还差 ${(cfg.targetMin - val).toFixed(2)} ${cfg.unit} 才到目标区间，再加一点！`
          : `超出目标 ${(val - cfg.targetMax).toFixed(2)} ${cfg.unit}，请微量回滴或点击重置！`;
      }
    }, { signal });

    actionRow.append(resetBtn, submitBtn);
    meterBox.append(readout, tube, stateLabel);
    stageEl.append(meterBox, btnRow, actionRow);
    refresh();
    return;
  }

  // mix 模式：原料槽位调配
  const maxSelect = cfg.maxSelect || 3;
  const selected = [];
  let solved = false;
  const ingMap = Object.fromEntries((cfg.ingredients || []).map((i) => [i.id, i]));

  const slotBox = document.createElement('div');
  slotBox.className = '配方槽盒';
  const poolEl = document.createElement('div');
  poolEl.className = '配方原料池';
  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  hintEl.textContent = cfg.hintText || '点选下方材料放入调配槽';
  const craftBtn = document.createElement('button');
  craftBtn.type = 'button';
  craftBtn.className = '互动主钮 小游戏大钮';
  craftBtn.textContent = cfg.actionLabel || '开始调配';

  let slotAbort = null;
  signal.addEventListener('abort', () => slotAbort?.abort(), { once: true });
  const refreshSlots = () => {
    slotAbort?.abort();
    slotAbort = new AbortController();
    const slotSig = slotAbort.signal;
    slotBox.replaceChildren();
    for (let i = 0; i < maxSelect; i += 1) {
      const id = selected[i];
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `配方槽格${id ? ' 已填' : ''}`;
      cell.textContent = id ? `${ingMap[id]?.label || id} ×` : `槽位 ${i + 1}`;
      if (id) {
        cell.addEventListener('click', () => {
          if (solved) return;
          selected.splice(i, 1);
          refreshSlots();
          refreshPool();
        }, { signal: slotSig });
      }
      slotBox.appendChild(cell);
    }
  };

  const refreshPool = () => {
    for (const btn of poolEl.children) {
      btn.classList.toggle('激活', selected.includes(btn.dataset.id));
    }
  };

  for (const ing of cfg.ingredients || []) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = '小游戏芯片钮';
    b.dataset.id = ing.id;
    b.textContent = ing.label;
    b.addEventListener('click', () => {
      if (solved) return;
      const idx = selected.indexOf(ing.id);
      if (idx >= 0) {
        selected.splice(idx, 1);
      } else if (selected.length < maxSelect) {
        selected.push(ing.id);
        playTone(540 + selected.length * 60, 0.12, 'triangle', 0.07);
      } else {
        hintEl.textContent = `调配槽最多投入 ${maxSelect} 项材料，可点击上方已投槽位撤回。`;
      }
      refreshSlots();
      refreshPool();
    }, { signal });
    poolEl.appendChild(b);
  }

  craftBtn.addEventListener('click', () => {
    if (solved) return;
    const selSet = new Set(selected);
    const req = cfg.required || [];
    const missing = req.filter((id) => !selSet.has(id));
    const hasWrong = !cfg.flavorMap && selected.some((id) => !req.includes(id));

    if (missing.length > 0) {
      playTone(210, 0.18, 'sine', 0.07);
      hintEl.textContent = `还缺少核心原料：「${missing.map((id) => ingMap[id]?.label || id).join('、')}」`;
      return;
    }
    if (hasWrong) {
      playTone(210, 0.18, 'sine', 0.07);
      hintEl.textContent = '混入了不太搭的暗黑风味配料！点击上方槽位取出后重试。';
      return;
    }
    let extraFlavor = cfg.defaultFlavor || null;
    if (cfg.flavorMap) {
      const pickedFlavor = selected.find((id) => cfg.flavorMap[id]);
      if (pickedFlavor) extraFlavor = cfg.flavorMap[pickedFlavor];
    }
    solved = true;
    craftBtn.disabled = true;
    playSuccessChord();
    const flavorSuffix = extraFlavor ? `（出品：${extraFlavor}）` : '';
    finish({ note: `${cfg.successNote}${flavorSuffix}`, extraFlavor });
  }, { signal });

  refreshSlots();
  stageEl.append(slotBox, poolEl, hintEl, craftBtn);
}

// ---------- 模板三：节点拼装与连线（Grid + Order） ----------
function dirCenterPoint(d) {
  if (d === 0) return [30, 0];
  if (d === 1) return [60, 30];
  if (d === 2) return [30, 60];
  return [0, 30];
}

function drawTileSvg(cell, rot, active, subType, themeColor, beamSeg = null) {
  if (cell.type === 'block') {
    return '<svg viewBox="0 0 60 60"><rect x="10" y="10" width="40" height="40" rx="5" fill="#d9d5cb" stroke="#9ea6a2" stroke-width="2"/><path d="M16 16 L44 44 M44 16 L16 44" stroke="#9ea6a2" stroke-width="2"/></svg>';
  }
  if (subType === 'laser') {
    let beamSvg = '';
    if (beamSeg) {
      const [ix, iy] = dirCenterPoint(beamSeg.inSide);
      const [ox, oy] = dirCenterPoint(beamSeg.outDir);
      beamSvg = `<path d="M${ix} ${iy} L30 30 L${ox} ${oy}" fill="none" stroke="${themeColor}" stroke-width="5" stroke-linecap="round"/><path d="M${ix} ${iy} L30 30 L${ox} ${oy}" fill="none" stroke="#ffd6d6" stroke-width="1.8" stroke-linecap="round"/>`;
    }
    if (cell.type === 'empty') {
      return `<svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="2.8" fill="rgba(24,34,32,0.16)"/>${beamSvg}</svg>`;
    }
    const rMod = rot % 2;
    const mirrorPath = rMod === 0 ? 'M14 46 L46 14' : 'M14 14 L46 46';
    return `<svg viewBox="0 0 60 60">${beamSvg}<path d="${mirrorPath}" stroke="${active ? '#1d4d5a' : '#2c4c57'}" stroke-width="5.5" stroke-linecap="round"/><path d="${mirrorPath}" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  }
  const ports = getTilePorts(cell.type, rot);
  const segs = [];
  if (ports[0]) segs.push('M30 30 L30 0');
  if (ports[1]) segs.push('M30 30 L60 30');
  if (ports[2]) segs.push('M30 30 L30 60');
  if (ports[3]) segs.push('M30 30 L0 30');
  const col = active ? themeColor : '#7f8f8b';
  return `<svg viewBox="0 0 60 60"><path d="${segs.join(' ')}" fill="none" stroke="${col}" stroke-width="${active ? 10 : 8}" stroke-linecap="round"/><circle cx="30" cy="30" r="5.5" fill="${active ? themeColor : '#f7f4ec'}" stroke="${col}" stroke-width="2"/></svg>`;
}

function renderPuzzle(stageEl, game, { signal, finish, resetRun }) {
  const cfg = game.config || {};
  if (game.variant === 'grid') {
    const subType = cfg.subType || game.subType || 'pipe';
    const themeColor = cfg.themeColor || '#1f5e53';
    const levels = Array.isArray(cfg.levels) && cfg.levels.length > 0
      ? cfg.levels
      : [{
          title: '标准校准',
          rows: cfg.rows,
          cols: cfg.cols,
          start: cfg.start,
          goal: cfg.goal,
          cells: cfg.cells,
          hintText: cfg.hintText,
          parMoves: cfg.parMoves,
        }];

    let levelIdx = 0;
    let rots = [];
    let levelSolved = false;
    let allSolved = false;
    let totalMoves = 0;
    let hintsUsed = 0;
    let hintRevealed = false;
    let nextTimer = 0;

    const topMeta = document.createElement('div');
    topMeta.className = '小游戏引导行';

    const boardWrap = document.createElement('div');
    boardWrap.className = '连线棋盘框';
    const gridEl = document.createElement('div');
    gridEl.className = '连线棋盘';

    const hintEl = document.createElement('div');
    hintEl.className = '小游戏提示字';

    const actionRow = document.createElement('div');
    actionRow.className = '棋盘操作行';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = '小游戏次钮';
    resetBtn.textContent = '恢复本关布局';

    const hintBtn = document.createElement('button');
    hintBtn.type = 'button';
    hintBtn.className = '小游戏次钮';
    hintBtn.textContent = '查看思路 (-5分)';

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = '互动主钮';
    nextBtn.textContent = '进入下一关';
    nextBtn.hidden = true;

    actionRow.append(resetBtn, hintBtn, nextBtn);

    let boardAbort = null;
    signal.addEventListener('abort', () => {
      clearTimeout(nextTimer);
      boardAbort?.abort();
    }, { once: true });

    const loadLevel = (idx) => {
      clearTimeout(nextTimer);
      levelIdx = idx;
      const lv = levels[levelIdx];
      rots = lv.cells.map((c) => c.rot || 0);
      levelSolved = false;
      hintRevealed = false;
      nextBtn.hidden = true;
      hintBtn.disabled = false;
      gridEl.style.gridTemplateColumns = `repeat(${lv.cols}, ${lv.rows >= 4 ? 52 : 58}px)`;
      const lvPrefix = levels.length > 1 ? `第 ${levelIdx + 1}/${levels.length} 关${lv.title ? `·${lv.title}` : ''} ｜ ` : '';
      topMeta.textContent = `${lvPrefix}入口 ${lv.start.row + 1}行左 → 出口 ${lv.goal.row + 1}行右（点格旋转 90°）`;
      hintEl.textContent = '点击可旋转格块连通入口与出口；卡壳时可点下方「查看思路 (-5分)」。';
      drawBoard();
    };

    const drawBoard = () => {
      boardAbort?.abort();
      boardAbort = new AbortController();
      const boardSig = boardAbort.signal;
      const lv = levels[levelIdx];
      const evalCfg = { ...lv, subType };
      const res = evaluateGridPuzzle(evalCfg, rots);
      const segMap = new Map(res.beamSegments.map((s) => [`${s.r},${s.c}`, s]));
      gridEl.replaceChildren();
      lv.cells.forEach((cell, idx) => {
        const r = Math.floor(idx / lv.cols);
        const c = idx % lv.cols;
        const btn = document.createElement('button');
        btn.type = 'button';
        const isActive = res.energized.has(idx);
        const isStart = r === lv.start.row && c === lv.start.col;
        const isGoal = r === lv.goal.row && c === lv.goal.col;
        btn.className = `连线格${cell.type === 'block' ? ' 障碍' : ''}${isActive ? ' 通路' : ''}`;
        btn.innerHTML = drawTileSvg(cell, rots[idx], isActive, subType, themeColor, segMap.get(`${r},${c}`) || null);
        if (isStart) {
          const tag = document.createElement('span');
          tag.className = '棋盘角标 入';
          tag.textContent = '入';
          btn.appendChild(tag);
        }
        if (isGoal) {
          const tag = document.createElement('span');
          tag.className = '棋盘角标 出';
          tag.textContent = '终';
          btn.appendChild(tag);
        }
        if (cell.type !== 'block' && !(subType === 'laser' && cell.type === 'empty')) {
          btn.addEventListener('click', () => {
            if (levelSolved || allSolved) return;
            rots[idx] = (rots[idx] + 1) % 4;
            totalMoves += 1;
            playTone(480 + (rots[idx] * 45), 0.08, 'sine', 0.06);
            drawBoard();
          }, { signal: boardSig });
        } else {
          btn.disabled = true;
        }
        gridEl.appendChild(btn);
      });

      if (res.solved && !levelSolved) {
        levelSolved = true;
        hintBtn.disabled = true;
        if (levelIdx + 1 < levels.length) {
          playTone(660, 0.14, 'triangle', 0.08);
          playTone(880, 0.2, 'triangle', 0.08, 0.08);
          hintEl.textContent = `✓ 第 ${levelIdx + 1} 关通路校准成功！准备进入第 ${levelIdx + 2} 关进阶阵型…`;
          nextBtn.hidden = false;
        } else if (!allSolved) {
          allSolved = true;
          const parTotal = levels.reduce((acc, item) => acc + (item.parMoves || Math.max(10, item.cells.length)), 0);
          const overMoves = Math.max(0, totalMoves - parTotal);
          const score = Math.max(65, Math.min(100, 100 - hintsUsed * 5 - Math.floor(overMoves * 1.2)));
          const rating = computeRating(score);
          hintEl.textContent = `全部 ${levels.length} 关通路校准完成（总计旋转 ${totalMoves} 次，使用提示 ${hintsUsed} 次）！`;
          playSuccessChord();
          finish({
            score: rating.score,
            grade: rating.grade,
            note: `${cfg.successNote || '全关连通成功！'}（${levels.length} 关 · ${totalMoves} 步）`,
          });
        }
      }
    };

    resetBtn.addEventListener('click', () => {
      if (allSolved) {
        totalMoves = 0;
        hintsUsed = 0;
        allSolved = false;
        resetRun?.();
        loadLevel(0);
        return;
      }
      if (levelSolved) return;
      const lv = levels[levelIdx];
      lv.cells.forEach((c, i) => {
        rots[i] = c.rot || 0;
      });
      drawBoard();
    }, { signal });

    hintBtn.addEventListener('click', () => {
      if (levelSolved || allSolved) return;
      const lv = levels[levelIdx];
      if (!hintRevealed) {
        hintRevealed = true;
        hintsUsed += 1;
      }
      playTone(540, 0.07, 'sine', 0.05);
      hintEl.textContent = lv.hintText || '从入口起逐格顺推连通端口即可抵达出口。';
    }, { signal });

    nextBtn.addEventListener('click', () => {
      if (levelIdx + 1 < levels.length) loadLevel(levelIdx + 1);
    }, { signal });

    boardWrap.appendChild(gridEl);
    stageEl.append(topMeta, boardWrap, hintEl, actionRow);
    loadLevel(0);
    return;
  }

  // order 模式：步骤槽位依次装配
  const slots = cfg.slots || [];
  const solution = cfg.solution || [];
  const placed = new Array(slots.length).fill(null);
  let pool = shuffledCopy(cfg.pieces || []);
  if (pool.every((p, idx) => p.id === solution[idx]) && pool.length >= 2) {
    [pool[0], pool[pool.length - 1]] = [pool[pool.length - 1], pool[0]];
  }
  const pieceMap = Object.fromEntries((cfg.pieces || []).map((p) => [p.id, p]));
  let solved = false;

  const slotListEl = document.createElement('div');
  slotListEl.className = '拼装槽列';
  const poolEl = document.createElement('div');
  poolEl.className = '拼装备选列';
  const statusEl = document.createElement('div');
  statusEl.className = '小游戏提示字';
  statusEl.textContent = '按正确顺序点击下方卡片填入槽位（点击已填槽位可撤回）';
  const verifyBtn = document.createElement('button');
  verifyBtn.type = 'button';
  verifyBtn.className = '互动主钮 小游戏大钮';
  verifyBtn.textContent = '校验拼装顺序';

  let checkedWrongSet = new Set();

  let orderAbort = null;
  signal.addEventListener('abort', () => orderAbort?.abort(), { once: true });
  const renderOrder = () => {
    orderAbort?.abort();
    orderAbort = new AbortController();
    const orderSig = orderAbort.signal;
    slotListEl.replaceChildren();
    slots.forEach((slotLabel, idx) => {
      const row = document.createElement('button');
      row.type = 'button';
      const pid = placed[idx];
      const isWrong = checkedWrongSet.has(idx);
      const isRight = pid && checkedWrongSet.size === 0 && solved;
      row.className = `拼装槽钮${pid ? ' 已填' : ''}${isWrong ? ' 错位' : ''}${isRight ? ' 正确' : ''}`;
      row.innerHTML = `<span class="槽序号">${slotLabel}</span><strong>${pid ? pieceMap[pid]?.label : '（待选入）'}</strong>`;
      if (pid && !solved) {
        row.addEventListener('click', () => {
          placed[idx] = null;
          checkedWrongSet.clear();
          renderOrder();
        }, { signal: orderSig });
      }
      slotListEl.appendChild(row);
    });

    poolEl.replaceChildren();
    for (const p of pool) {
      if (placed.includes(p.id)) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = '小游戏芯片钮 宽卡片';
      btn.textContent = p.label;
      btn.addEventListener('click', () => {
        if (solved) return;
        const emptyIdx = placed.indexOf(null);
        if (emptyIdx < 0) return;
        placed[emptyIdx] = p.id;
        checkedWrongSet.clear();
        playTone(520 + emptyIdx * 55, 0.1, 'triangle', 0.06);
        renderOrder();
      }, { signal: orderSig });
      poolEl.appendChild(btn);
    }
  };

  verifyBtn.addEventListener('click', () => {
    if (solved) return;
    if (placed.includes(null)) {
      statusEl.textContent = '请先将所有阶段槽位填满后再校验！';
      return;
    }
    checkedWrongSet.clear();
    placed.forEach((pid, idx) => {
      if (pid !== solution[idx]) checkedWrongSet.add(idx);
    });
    if (checkedWrongSet.size === 0) {
      solved = true;
      verifyBtn.disabled = true;
      playSuccessChord();
      renderOrder();
      finish({ note: cfg.successNote });
    } else {
      playTone(210, 0.16, 'sine', 0.07);
      statusEl.textContent = `有 ${checkedWrongSet.size} 处顺序需调整（已标红），点击标红槽位即可取出重排。`;
      renderOrder();
    }
  }, { signal });

  renderOrder();
  stageEl.append(slotListEl, poolEl, statusEl, verifyBtn);
}

// ---------- 模板四：创作与观察（Draw / Specimen / Microscope / Vet） ----------
function exportResizedSticker(srcCanvas) {
  const out = document.createElement('canvas');
  out.width = 128;
  out.height = 128;
  const ctx = out.getContext('2d');
  ctx.drawImage(srcCanvas, 0, 0, 128, 128);
  return out.toDataURL('image/png');
}

function renderCraft(stageEl, game, { signal, finish, onCustomSticker }) {
  const cfg = game.config || {};
  if (game.variant === 'draw') {
    const palette = cfg.palette || ['#1f5e53', '#a84232', '#d49a2a', '#182220'];
    let color = palette[0];
    let size = 8;
    let eraser = false;
    let hasInk = false;
    let drawing = false;

    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 240;
    canvas.className = '涂鸦画布';
    const ctx = canvas.getContext('2d');
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const toolBar = document.createElement('div');
    toolBar.className = '画板工具栏';
    const swatches = [];
    for (const c of palette) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `色卡钮${c === color ? ' 激活' : ''}`;
      sw.style.background = c;
      sw.title = c;
      sw.addEventListener('click', () => {
        color = c;
        eraser = false;
        eraserBtn.classList.remove('激活');
        swatches.forEach((s) => s.classList.toggle('激活', s === sw));
      }, { signal });
      swatches.push(sw);
      toolBar.appendChild(sw);
    }

    const sizeBtn = document.createElement('button');
    sizeBtn.type = 'button';
    sizeBtn.className = '小游戏次钮';
    sizeBtn.textContent = '笔粗：中';
    const sizes = [4, 8, 14];
    const sizeNames = ['细', '中', '粗'];
    let sizeIdx = 1;
    sizeBtn.addEventListener('click', () => {
      sizeIdx = (sizeIdx + 1) % sizes.length;
      size = sizes[sizeIdx];
      sizeBtn.textContent = `笔粗：${sizeNames[sizeIdx]}`;
    }, { signal });

    const eraserBtn = document.createElement('button');
    eraserBtn.type = 'button';
    eraserBtn.className = '小游戏次钮';
    eraserBtn.textContent = '橡皮';
    eraserBtn.addEventListener('click', () => {
      eraser = !eraser;
      eraserBtn.classList.toggle('激活', eraser);
    }, { signal });

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = '小游戏次钮';
    clearBtn.textContent = '清空';
    clearBtn.addEventListener('click', () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      hasInk = false;
    }, { signal });

    toolBar.append(sizeBtn, eraserBtn, clearBtn);

    const stampRow = document.createElement('div');
    stampRow.className = '小游戏选项卡行';
    const drawPreset = (kind) => {
      hasInk = true;
      ctx.save();
      if (kind === 'paw') {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(120, 140, 34, 28, 0, 0, Math.PI * 2);
        ctx.fill();
        for (const [tx, ty] of [[84, 96], [108, 80], [134, 80], [156, 96]]) {
          ctx.beginPath();
          ctx.arc(tx, ty, 13, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kind === 'lotus') {
        ctx.fillStyle = '#d96b78';
        for (const a of [-0.55, -0.25, 0, 0.25, 0.55]) {
          ctx.save();
          ctx.translate(120, 152);
          ctx.rotate(a);
          ctx.beginPath();
          ctx.ellipse(0, -40, 17, 46, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = '#1f5e53';
        ctx.beginPath();
        ctx.ellipse(120, 168, 56, 12, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = color;
        ctx.lineWidth = 6;
        ctx.strokeRect(20, 20, 200, 200);
        ctx.font = '700 32px "Noto Serif SC", serif';
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.fillText('扬大印', 120, 132);
      }
      ctx.restore();
      playTone(620, 0.12, 'triangle', 0.08);
    };
    for (const [k, txt] of [['paw', '+ 猫爪图案'], ['lotus', '+ 荷花底纹'], ['seal', '+ 校徽方框']]) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = '小游戏次钮';
      sb.textContent = txt;
      sb.addEventListener('click', () => drawPreset(k), { signal });
      stampRow.appendChild(sb);
    }

    const canvasPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * canvas.width,
        y: ((e.clientY - rect.top) / rect.height) * canvas.height,
      };
    };
    const paintDot = (pt) => {
      ctx.save();
      ctx.globalCompositeOperation = eraser ? 'destination-out' : 'source-over';
      ctx.fillStyle = color;
      const radius = Math.max(1.5, (eraser ? size * 1.8 : size) * 0.5);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    let lastPt = null;
    canvas.addEventListener('pointerdown', (e) => {
      drawing = true;
      if (!eraser) hasInk = true;
      const pt = canvasPos(e);
      lastPt = pt;
      paintDot(pt);
      canvas.setPointerCapture?.(e.pointerId);
    }, { signal });
    canvas.addEventListener('pointermove', (e) => {
      if (!drawing || !lastPt) return;
      const pt = canvasPos(e);
      if (!eraser) hasInk = true;
      ctx.save();
      ctx.globalCompositeOperation = eraser ? 'destination-out' : 'source-over';
      ctx.strokeStyle = color;
      ctx.lineWidth = eraser ? size * 1.8 : size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPt.x, lastPt.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      ctx.restore();
      lastPt = pt;
    }, { signal });
    const stopDraw = () => {
      drawing = false;
      lastPt = null;
    };
    canvas.addEventListener('pointerup', stopDraw, { signal });
    canvas.addEventListener('pointercancel', stopDraw, { signal });

    const saveRow = document.createElement('div');
    saveRow.className = '小游戏底动作行';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = '贴纸名输入';
    nameInput.maxLength = 10;
    nameInput.value = cfg.defaultName || '美院贴纸';
    nameInput.placeholder = '输入贴纸名称';
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = '互动主钮';
    saveBtn.textContent = '存为明信片贴纸并打卡';
    const msgEl = document.createElement('div');
    msgEl.className = '小游戏提示字';
    msgEl.textContent = '提示：透明背景可直接印上校园明信片，支持画笔涂鸦与快捷底纹叠加';

    saveBtn.addEventListener('click', () => {
      if (!hasInk) {
        msgEl.textContent = '画布还是空的！请画几笔或点一个快捷底纹再保存。';
        return;
      }
      const dataUrl = exportResizedSticker(canvas);
      const title = (nameInput.value || '').trim() || '美院手绘印';
      onCustomSticker?.({ title, dataUrl });
      playSuccessChord();
      finish({ note: `${cfg.successNote}（贴纸「${title}」已保存）` });
    }, { signal });

    saveRow.append(nameInput, saveBtn);
    stageEl.append(toolBar, stampRow, canvas, msgEl, saveRow);
    return;
  }

  if (game.variant === 'specimen') {
    const stamps = cfg.stamps || [];
    let activeStamp = stamps[0];
    let count = 0;

    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 240;
    canvas.className = '标本画布';
    const ctx = canvas.getContext('2d');

    const drawPaperBase = () => {
      ctx.clearRect(0, 0, 240, 240);
      ctx.fillStyle = '#faf6ec';
      ctx.beginPath();
      ctx.roundRect(8, 8, 224, 224, 16);
      ctx.fill();
      ctx.strokeStyle = '#1f5e53';
      ctx.lineWidth = 3;
      ctx.strokeRect(18, 18, 204, 204);
      ctx.fillStyle = '#52605b';
      ctx.font = '600 13px "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText('扬大农植 · 压花标本签', 120, 210);
      count = 0;
    };
    drawPaperBase();

    const stampAt = (x, y, s = activeStamp) => {
      if (!s) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((Math.random() - 0.5) * 0.45);
      ctx.fillStyle = `${s.color}28`;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.icon, 0, 2);
      ctx.restore();
      count += 1;
    };

    const bar = document.createElement('div');
    bar.className = '小游戏选项卡行';
    stamps.forEach((s, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `小游戏标签钮${idx === 0 ? ' 激活' : ''}`;
      b.textContent = `${s.icon} ${s.label}`;
      b.addEventListener('click', () => {
        activeStamp = s;
        for (const el of bar.querySelectorAll('.小游戏标签钮')) el.classList.remove('激活');
        b.classList.add('激活');
      }, { signal });
      bar.appendChild(b);
    });

    const autoBtn = document.createElement('button');
    autoBtn.type = 'button';
    autoBtn.className = '小游戏次钮';
    autoBtn.textContent = '一键对称排版';
    autoBtn.addEventListener('click', () => {
      drawPaperBase();
      stampAt(82, 86, stamps[0]);
      stampAt(158, 86, stamps[1] || stamps[0]);
      stampAt(120, 126, stamps[2] || stamps[0]);
      stampAt(90, 158, stamps[3] || stamps[0]);
      stampAt(150, 158, stamps[3] || stamps[0]);
      playTone(620, 0.14, 'triangle', 0.08);
    }, { signal });
    bar.appendChild(autoBtn);

    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      stampAt(x, y);
      playTone(580, 0.1, 'triangle', 0.06);
    }, { signal });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = '互动主钮 小游戏大钮';
    saveBtn.textContent = '装裱压花标本并收为明信片贴纸';
    const hintEl = document.createElement('div');
    hintEl.className = '小游戏提示字';
    hintEl.textContent = '点击宣纸卡片自由按压植物拓印，或点「一键对称排版」后装裱保存';

    saveBtn.addEventListener('click', () => {
      if (count < 1) {
        hintEl.textContent = '请至少在标本卡上按压 1 枚植物印记！';
        return;
      }
      const dataUrl = exportResizedSticker(canvas);
      const title = cfg.defaultName || '古树压花签';
      onCustomSticker?.({ title, dataUrl });
      playSuccessChord();
      finish({ note: cfg.successNote });
    }, { signal });

    stageEl.append(bar, canvas, hintEl, saveBtn);
    return;
  }

  if (game.variant === 'microscope') {
    let focusVal = 18;
    let solved = false;
    const targetFocus = cfg.targetFocus || 68;
    const tol = cfg.tolerance || 11;

    const canvas = document.createElement('canvas');
    canvas.width = 220;
    canvas.height = 220;
    canvas.className = '显微镜画布';
    const ctx = canvas.getContext('2d');

    const colonies = [
      { x: 146, y: 84, r: 22, color: '#24b496', isTarget: true, label: '益生菌落' },
      { x: 74, y: 128, r: 20, color: '#d49a2a', isTarget: false },
      { x: 138, y: 156, r: 16, color: '#c45b68', isTarget: false },
    ];

    const sharpness = () => Math.max(0, 1 - Math.abs(focusVal - targetFocus) / 55);

    const drawScope = () => {
      const sh = sharpness();
      const fuzz = (1 - sh) * 16;
      ctx.clearRect(0, 0, 220, 220);
      ctx.fillStyle = '#0f201e';
      ctx.fillRect(0, 0, 220, 220);
      ctx.strokeStyle = 'rgba(130, 220, 196, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(110, 12);
      ctx.lineTo(110, 208);
      ctx.moveTo(12, 110);
      ctx.lineTo(208, 110);
      ctx.stroke();

      for (const col of colonies) {
        const g = ctx.createRadialGradient(col.x, col.y, Math.max(2, col.r * 0.2), col.x, col.y, col.r + fuzz);
        g.addColorStop(0, col.color);
        g.addColorStop(0.6 + sh * 0.3, col.color);
        g.addColorStop(1, 'rgba(15, 32, 30, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(col.x, col.y, col.r + fuzz, 0, Math.PI * 2);
        ctx.fill();
        if (sh > 0.72) {
          ctx.strokeStyle = 'rgba(255,255,255,0.65)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(col.x, col.y, col.r * 0.65, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    };

    const sliderWrap = document.createElement('div');
    sliderWrap.className = '调焦控制行';
    const focusLabel = document.createElement('span');
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.value = String(focusVal);
    const hintEl = document.createElement('div');
    hintEl.className = '小游戏提示字';

    const syncScope = () => {
      drawScope();
      const crispPct = Math.round(sharpness() * 100);
      const focused = Math.abs(focusVal - targetFocus) <= tol;
      focusLabel.textContent = `精细调焦旋钮 · 清晰度 ${crispPct}%`;
      hintEl.textContent = focused
        ? '对焦极佳！请直接在视野内点选青瓷绿色的「益生菌落」'
        : '滑动调焦杆让视野内圆斑轮廓最锐利后，点击青瓷绿色菌落';
    };

    slider.addEventListener('input', () => {
      focusVal = Number(slider.value);
      syncScope();
    }, { signal });

    canvas.addEventListener('click', (e) => {
      if (solved) return;
      if (Math.abs(focusVal - targetFocus) > tol) {
        playTone(210, 0.16, 'sine', 0.07);
        hintEl.textContent = '当前焦距仍然偏虚！请先调节滑块至清晰度 80% 以上。';
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      const tgt = colonies[0];
      if (Math.hypot(x - tgt.x, y - tgt.y) <= tgt.r + 12) {
        solved = true;
        playSuccessChord();
        finish({ note: cfg.successNote });
      } else {
        playTone(220, 0.14, 'sine', 0.07);
        hintEl.textContent = '点中了杂菌参考斑，目标益生菌呈「青瓷翠绿发光圈」，再试一次！';
      }
    }, { signal });

    sliderWrap.append(focusLabel, slider);
    stageEl.append(canvas, sliderWrap, hintEl);
    syncScope();
    return;
  }

  // vet 模式：动物医院 3 步体检
  let tempOk = false;
  let heartOk = false;
  let rxOk = false;
  const stepBox = document.createElement('div');
  stepBox.className = '拼装槽列';

  const s1Btn = document.createElement('button');
  s1Btn.type = 'button';
  s1Btn.className = '小游戏芯片钮 宽卡片';
  s1Btn.textContent = '1. 红外额温测量（检测体表温度）';

  const s2Btn = document.createElement('button');
  s2Btn.type = 'button';
  s2Btn.className = '小游戏芯片钮 宽卡片';
  s2Btn.textContent = '2. 听诊心音节律（倾听呼噜心跳）';

  const s3Row = document.createElement('div');
  s3Row.className = '小游戏底动作行';
  const rxGood = document.createElement('button');
  rxGood.type = 'button';
  rxGood.className = '互动主钮';
  rxGood.textContent = '3. 开具「冻干小鱼干 + 暖晒日光」处方';
  const rxBad = document.createElement('button');
  rxBad.type = 'button';
  rxBad.className = '小游戏次钮';
  rxBad.textContent = '加喂冰镇辣椒酱';

  const msgEl = document.createElement('div');
  msgEl.className = '小游戏提示字';
  msgEl.textContent = '请依次完成测温、听诊与开方三项校宠体检流程';

  s1Btn.addEventListener('click', () => {
    tempOk = true;
    s1Btn.textContent = '✓ 体温读数：38.6°C（猫猫健康常温）';
    s1Btn.classList.add('激活');
    playTone(680, 0.14, 'sine', 0.08);
  }, { signal });

  s2Btn.addEventListener('click', () => {
    heartOk = true;
    s2Btn.textContent = '✓ 心音读数：148 bpm · 伴有温暖呼噜声';
    s2Btn.classList.add('激活');
    playTone(130, 0.12, 'sine', 0.15, 0);
    playTone(105, 0.14, 'sine', 0.15, 0.16);
    playTone(130, 0.12, 'sine', 0.15, 0.44);
    playTone(105, 0.14, 'sine', 0.15, 0.6);
  }, { signal });

  rxBad.addEventListener('click', () => {
    playTone(190, 0.16, 'sine', 0.08);
    msgEl.textContent = '小猫拼命摇头躲开啦！辛辣生冷食物伤肠胃，请开具温和营养处方。';
  }, { signal });

  rxGood.addEventListener('click', () => {
    if (rxOk) return;
    if (!tempOk || !heartOk) {
      msgEl.textContent = '先完成前两项测温与听诊，再开具处方更严谨！';
      return;
    }
    rxOk = true;
    rxGood.disabled = true;
    playSuccessChord();
    finish({ note: cfg.successNote });
  }, { signal });

  s3Row.append(rxBad, rxGood);
  stepBox.append(s1Btn, s2Btn, s3Row);
  stageEl.append(stepBox, msgEl);
}

// ---------- 模板五：卡牌与轻决策（Quiz Cards） ----------
function renderQuiz(stageEl, game, { signal, finish }) {
  const rounds = game.config?.rounds || [];
  let idx = 0;
  let solved = false;
  let hadMistake = false;

  const box = document.createElement('div');
  box.className = '问答卡盒';
  const progressEl = document.createElement('div');
  progressEl.className = '小游戏引导行';
  const promptEl = document.createElement('div');
  promptEl.className = '问答题目';
  const optsEl = document.createElement('div');
  optsEl.className = '问答选项列';
  const explainEl = document.createElement('div');
  explainEl.className = '小游戏提示字';
  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = '互动主钮';
  nextBtn.hidden = true;

  let roundAbort = null;
  signal.addEventListener('abort', () => roundAbort?.abort(), { once: true });
  const drawRound = () => {
    roundAbort?.abort();
    roundAbort = new AbortController();
    const roundSig = roundAbort.signal;
    const r = rounds[idx];
    if (!r) return;
    progressEl.textContent = `第 ${idx + 1} / ${rounds.length} 题 · ${game.collegeName}`;
    promptEl.textContent = r.prompt;
    explainEl.textContent = '请从下列卡片中选择最契合的一项';
    nextBtn.hidden = true;
    optsEl.replaceChildren();

    r.options.forEach((optText, optIdx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = '小游戏芯片钮 宽卡片';
      b.textContent = `${String.fromCharCode(65 + optIdx)}. ${optText}`;
      b.addEventListener('click', () => {
        if (solved || !nextBtn.hidden) return;
        if (optIdx === r.answer) {
          b.classList.add('激活');
          playTone(659.25, 0.18, 'triangle', 0.08);
          explainEl.textContent = `✓ ${r.explain || '回答准确！'}`;
          nextBtn.textContent = idx + 1 >= rounds.length ? '完成打卡并领奖' : '下一题 →';
          nextBtn.hidden = false;
          if (idx + 1 >= rounds.length) {
            solved = true;
            nextBtn.hidden = true;
            playSuccessChord();
            finish({
              note: `${r.explain || ''} 全部 ${rounds.length} 题通关！`,
              score: hadMistake ? 85 : 100,
            });
          }
        } else {
          hadMistake = true;
          b.disabled = true;
          b.classList.add('错选');
          playTone(210, 0.14, 'sine', 0.06);
          explainEl.textContent = '差一点点，结合线索再换一张卡试试！';
        }
      }, { signal: roundSig });
      optsEl.appendChild(b);
    });
  };

  nextBtn.addEventListener('click', () => {
    idx += 1;
    drawRound();
  }, { signal });

  box.append(progressEl, promptEl, optsEl, explainEl, nextBtn);
  stageEl.appendChild(box);
  drawRound();
}

// ---------- 弹窗主控器 ----------
export function createCollegeGameModal({
  modalEl,
  closeBtn,
  titleEl,
  badgeEl,
  subtitleEl,
  stageEl,
  resultEl,
  signal = null,
  onComplete,
  onCustomSticker,
  onOpenChange = null,
}) {
  let activeAbort = null;
  let currentGame = null;
  let currentMeta = null;

  function cleanup() {
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    stageEl?.replaceChildren();
  }

  function close() {
    const wasOpen = Boolean(modalEl && !modalEl.hidden);
    cleanup();
    currentGame = null;
    currentMeta = null;
    if (modalEl) modalEl.hidden = true;
    if (wasOpen) onOpenChange?.(false);
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', close, signal ? { signal } : undefined);
  }
  if (signal) {
    signal.addEventListener('abort', close);
  }

  function open(game, buildingMeta = null, bestRecord = null) {
    if (!modalEl || !stageEl || !game) return;
    cleanup();
    currentGame = game;
    currentMeta = buildingMeta;
    activeAbort = new AbortController();

    const dialogEl = modalEl.querySelector('.小游戏弹窗');
    dialogEl?.classList.toggle('旗舰宽版', Boolean(game.flagship || game.wideModal));

    if (badgeEl) {
      badgeEl.textContent = game.flagship
        ? `${game.collegeName} · ★ 旗舰玩法`
        : game.wideModal
          ? `${game.collegeName} · 专业交互`
          : `${game.collegeName} · 学院轻互动`;
    }
    if (titleEl) titleEl.textContent = game.title;
    if (subtitleEl) subtitleEl.textContent = game.subtitle || '';
    if (resultEl) {
      resultEl.hidden = true;
      resultEl.replaceChildren();
    }

    let finishedInSession = false;
    const renderResult = (prefix, grade, score, noteText, rewardText) => {
      if (!resultEl) return;
      resultEl.replaceChildren();
      const badge = document.createElement('span');
      badge.className = `旗舰评级徽章 评级-${grade}`;
      badge.textContent = `${grade} · ${score}分`;
      const body = document.createElement('span');
      const rewardSuffix = rewardText ? ` ｜ 收获：${rewardText}` : '';
      body.textContent = `${prefix}${noteText || ''}${rewardSuffix}`;
      resultEl.append(badge, body);
      resultEl.hidden = false;
    };

    const resetRun = () => {
      finishedInSession = false;
      if (resultEl) {
        resultEl.hidden = true;
        resultEl.replaceChildren();
      }
    };

    const finish = (outcome = {}) => {
      const rating = computeRating(outcome.score ?? 100);
      const grade = outcome.grade || rating.grade;
      const finalOutcome = { ...outcome, score: rating.score, grade };
      if (finishedInSession) {
        if (outcome.note) {
          renderResult('✓ 已更新保存：', grade, rating.score, outcome.note, '');
        }
        return;
      }
      finishedInSession = true;
      const rewardInfo = onComplete?.(game, finalOutcome, currentMeta) || {};
      const newBestSuffix = rewardInfo.isNewBest ? '（刷新最高分！）' : '';
      renderResult('🎉 挑战达成！', grade, rating.score, `${outcome.note || ''}${newBestSuffix}`, rewardInfo.rewardText || '');
    };

    const ctx = {
      signal: activeAbort.signal,
      finish,
      bestRecord,
      resetRun,
      onCustomSticker: (stk) => onCustomSticker?.(game, stk),
    };

    if (game.template === 'flagship') {
      if (game.variant === 'wok_fry') renderFriedRice(stageEl, game, ctx);
      else if (game.variant === 'rhythm_piano') renderRhythmPiano(stageEl, game, ctx);
      else if (game.variant === 'titration_lab') renderTitrationLab(stageEl, game, ctx);
      else if (game.variant === 'water_sluice') renderWaterSluice(stageEl, game, ctx);
      else if (game.variant === 'ecg_cpr') renderEcgCpr(stageEl, game, ctx);
      else if (game.variant === 'library_dash') renderLibraryDash(stageEl, game, ctx);
      else if (game.variant === 'math24') renderMath24(stageEl, game, ctx);
      else if (game.variant === 'basketball_arc') renderBasketballArc(stageEl, game, ctx);
      else if (game.variant === 'microscope_lab') renderMicroscopeLab(stageEl, game, ctx);
      else if (game.variant === 'truss_bridge') renderTrussBridge(stageEl, game, ctx);
      else if (game.variant === 'court_trial') renderCourtTrial(stageEl, game, ctx);
      else if (game.variant === 'biz_sandbox') renderBizSandbox(stageEl, game, ctx);
      else renderQuiz(stageEl, game, ctx);
    } else if (game.template === 'rhythm') renderRhythm(stageEl, game, ctx);
    else if (game.template === 'formula') renderFormula(stageEl, game, ctx);
    else if (game.template === 'puzzle') renderPuzzle(stageEl, game, ctx);
    else if (game.template === 'craft') renderCraft(stageEl, game, ctx);
    else renderQuiz(stageEl, game, ctx);

    modalEl.hidden = false;
    onOpenChange?.(true);
  }

  return {
    open,
    close,
    isOpen: () => Boolean(modalEl && !modalEl.hidden),
    getCurrentGame: () => currentGame,
  };
}
