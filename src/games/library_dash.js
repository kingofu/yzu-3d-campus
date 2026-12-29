// 荷花池 · 逸夫图书馆旗舰玩法：《中图法书库速递》
// 14×7 俯视书架迷宫：读借阅单辨学科 → 寻对应中图法书架区 → 取书送回借阅台；小心横穿中厅的巡馆推车。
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

const VIEW_W = 560;
const VIEW_H = 304;
const COLS = 14;
const ROWS = 7;
const TILE = 38;
const GRID_X = (VIEW_W - COLS * TILE) / 2;
const GRID_Y = (VIEW_H - ROWS * TILE) / 2;

const GAME_DURATION = 50;
const TOTAL_REQUESTS = 5;
const MOVE_SPEED = 6.4; // 估算：格/秒，兼顾顺滑与可控
const CART_SPEED = 1.5; // 估算：格/秒，中厅慢速巡逻
const CART_LANE_ROW = 3;
const CART_MIN_COL = 3;
const CART_MAX_COL = 10;
const CART_HIT_DIST = 0.72;
const START_TILE = { c: 6, r: 5 };
const DESK_C0 = 6;
const DESK_C1 = 7;
const DESK_R = 6;
const DESK_CENTER = {
  x: GRID_X + (DESK_C0 + DESK_C1 + 1) * 0.5 * TILE,
  y: GRID_Y + (DESK_R + 0.5) * TILE,
};

const RESULT_BTN = { x: 210, y: 214, w: 140, h: 34 };
const FONT_SANS = '"Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif';
const DEFAULT_HINT = 'WASD / 方向键或点击地砖移动 · 靠近目标书架按 [空格] 取书 · 当心横穿中厅的巡馆推车';

const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];
const FACE_VEC = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};
const FACE_ANGLE = {
  up: -Math.PI / 2,
  right: 0,
  down: Math.PI / 2,
  left: Math.PI,
};

// 6 个颜色编码的中图法书架区（均为不可穿越的书架实体，靠近相邻过道即可取书）
const ZONES = [
  { key: 'K', label: 'K 史地', where: '左上', color: '#e59558', c0: 0, c1: 2, r0: 0, r1: 1 },
  { key: 'O', label: 'O 数理', where: '中上', color: '#50bccf', c0: 5, c1: 8, r0: 0, r1: 1 },
  { key: 'TU', label: 'TU 建筑', where: '右上', color: '#e6bb5a', c0: 11, c1: 13, r0: 0, r1: 1 },
  { key: 'I', label: 'I 文学', where: '左中', color: '#bf8be6', c0: 0, c1: 2, r0: 3, r1: 4 },
  { key: 'R', label: 'R 医药', where: '右中', color: '#e77c7c', c0: 11, c1: 13, r0: 3, r1: 4 },
  { key: 'S', label: 'S 农林', where: '左下', color: '#91cc66', c0: 0, c1: 2, r0: 6, r1: 6 },
];
const ZONE_BY_KEY = new Map(ZONES.map((z) => [z.key, z]));

// 阅读桌（2×1 格，同样为不可穿越陈设）
const READING_DESKS = [
  { c0: 4, r0: 4, tiles: 2 },
  { c0: 8, r0: 4, tiles: 2 },
];

// 10+ 本扬大主题馆藏（实际按需求清单列全 12 册，每局随机抽取 5 册）
const BOOK_POOL = [
  { zone: 'K', title: '扬州画舫录', subject: '扬州地方史志' },
  { zone: 'K', title: '中国运河通史', subject: '历史地理' },
  { zone: 'O', title: '线性代数及其应用', subject: '高等数学' },
  { zone: 'O', title: '光学与近代物理', subject: '数理科学' },
  { zone: 'TU', title: '扬州古典园林营造', subject: '建筑艺术' },
  { zone: 'TU', title: '结构力学精讲', subject: '土木建筑' },
  { zone: 'I', title: '唐诗三百首鉴赏', subject: '古典文学' },
  { zone: 'I', title: '广陵散文选', subject: '文学作品' },
  { zone: 'R', title: '实用临床解剖学', subject: '医药卫生' },
  { zone: 'R', title: '本草纲目图注', subject: '中药医典' },
  { zone: 'S', title: '江淮水稻栽培学', subject: '农业科学' },
  { zone: 'S', title: '现代乳品微生物', subject: '农牧养殖' },
];

const zoneGrid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
for (const zone of ZONES) {
  for (let r = zone.r0; r <= zone.r1; r += 1) {
    for (let c = zone.c0; c <= zone.c1; c += 1) {
      zoneGrid[r][c] = zone;
    }
  }
}

const deskGrid = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
for (let c = DESK_C0; c <= DESK_C1; c += 1) deskGrid[DESK_R][c] = true;

const WALKABLE = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => {
  if (zoneGrid[r][c]) return false;
  if (deskGrid[r][c]) return false;
  return !READING_DESKS.some((d) => r === d.r0 && c >= d.c0 && c < d.c0 + d.tiles);
}));

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function isWalkable(c, r) {
  return Number.isInteger(c) && Number.isInteger(r) && c >= 0 && c < COLS && r >= 0 && r < ROWS && WALKABLE[r][c];
}

function tileToPx(tx, ty) {
  return {
    x: GRID_X + (tx + 0.5) * TILE,
    y: GRID_Y + (ty + 0.5) * TILE,
  };
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

function dirName(dc, dr) {
  if (dc > 0) return 'right';
  if (dc < 0) return 'left';
  if (dr > 0) return 'down';
  return 'up';
}

function shufflePickRequests() {
  const pool = [...BOOK_POOL];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, TOTAL_REQUESTS);
}

function zonePxRect(zone) {
  return {
    x: GRID_X + zone.c0 * TILE,
    y: GRID_Y + zone.r0 * TILE,
    w: (zone.c1 - zone.c0 + 1) * TILE,
    h: (zone.r1 - zone.r0 + 1) * TILE,
  };
}

function zoneCenterPx(zone) {
  const rect = zonePxRect(zone);
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

export function renderLibraryDash(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const particles = createParticleSystem();

  // ---------- 顶栏、借阅单、画布与紧凑控制栏 ----------
  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'time', label: '剩余', value: '50s' },
      { id: 'found', label: '已送达', value: '0/5' },
      { id: 'combo', label: '连击', value: '0' },
      { id: 'score', label: '得分', value: '0' },
    ],
    bestRecord,
    onRestart: () => restart(),
    signal,
  });

  const guideEl = document.createElement('div');
  guideEl.className = '小游戏引导行';
  stageEl.appendChild(guideEl);

  const shell = document.createElement('div');
  shell.className = '旗舰画布壳';
  const view = createHiDpiCanvas(VIEW_W, VIEW_H, '旗舰画布');
  shell.appendChild(view.canvas);
  stageEl.appendChild(shell);

  const ctrlBar = document.createElement('div');
  ctrlBar.className = '旗舰控制栏';

  const dpad = document.createElement('div');
  dpad.style.cssText = 'display:grid;grid-template-columns:repeat(3,30px);grid-template-rows:repeat(2,26px);gap:2px;flex:0 0 auto;';

  const DPAD_SPECS = [
    { label: '↑', dc: 0, dr: -1, aria: '向上移动', col: 2, row: 1, title: '上移（W / ↑）' },
    { label: '←', dc: -1, dr: 0, aria: '向左移动', col: 1, row: 2, title: '左移（A / ←）' },
    { label: '↓', dc: 0, dr: 1, aria: '向下移动', col: 2, row: 2, title: '下移（S / ↓）' },
    { label: '→', dc: 1, dr: 0, aria: '向右移动', col: 3, row: 2, title: '右移（D / →）' },
  ];

  let dpadTimer = 0;
  let dpadBtn = null;

  const dpadButtons = DPAD_SPECS.map((spec) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = '小游戏标签钮';
    b.textContent = spec.label;
    b.title = spec.title;
    b.setAttribute('aria-label', spec.aria);
    b.style.cssText = `grid-column:${spec.col};grid-row:${spec.row};padding:0;width:30px;height:26px;font-size:13px;font-weight:700;line-height:1;display:flex;align-items:center;justify-content:center;touch-action:manipulation;user-select:none;`;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      pressDpad(b, spec.dc, spec.dr);
    }, { signal });
    b.addEventListener('pointerleave', () => {
      if (dpadBtn === b) stopDpad();
    }, { signal });
    b.addEventListener('pointercancel', () => {
      if (dpadBtn === b) stopDpad();
    }, { signal });
    dpad.appendChild(b);
    return b;
  });

  const primaryBtn = document.createElement('button');
  primaryBtn.type = 'button';
  primaryBtn.className = '互动主钮';
  primaryBtn.textContent = '取书 / 交书 [空格]';
  primaryBtn.addEventListener('click', () => primaryAction(), { signal });

  const hintBtn = document.createElement('button');
  hintBtn.type = 'button';
  hintBtn.className = '小游戏次钮';
  hintBtn.textContent = '中图法提示 (-5分)';
  hintBtn.addEventListener('click', () => useHint(), { signal });

  ctrlBar.append(dpad, primaryBtn, hintBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  hintEl.textContent = DEFAULT_HINT;
  stageEl.appendChild(hintEl);

  // ---------- 游戏状态 ----------
  let requests = shufflePickRequests();
  let found = 0;
  let timeLeft = GAME_DURATION;
  let combo = 0;
  let maxCombo = 0;
  let wrongPicks = 0;
  let hintsUsed = 0;
  let started = false;
  let ended = false;
  let carrying = false;
  let resultData = null;
  let clock = 0;
  let lastTs = performance.now();
  let rafId = 0;
  let lastHudKey = '';
  let lastWarnSec = 11;
  let hintTarget = null; // 区域 key 或 'desk'
  let hintUntil = 0;
  let pendingZone = null;
  let path = [];
  let buffered = null; // { dc, dr, until }
  let collideCd = 0;

  const heldDirs = new Map();
  const player = {
    tc: START_TILE.c,
    tr: START_TILE.r,
    x: START_TILE.c,
    y: START_TILE.r,
    fromX: START_TILE.c,
    fromY: START_TILE.r,
    stepT: 0,
    moving: false,
    dir: 'up',
    prevC: START_TILE.c,
    prevR: START_TILE.r,
  };
  const cart = { x: CART_MIN_COL, dir: 1, pause: 0 };

  // ---------- 基础判定 ----------
  function currentRequest() {
    return requests[Math.min(found, requests.length - 1)];
  }

  function isAdjacentToZone(c, r, zoneKey) {
    for (const [dc, dr] of DIRS) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS && zoneGrid[nr][nc]?.key === zoneKey) return true;
    }
    return false;
  }

  function isAdjacentToDesk(c, r) {
    if (!isWalkable(c, r)) return false;
    for (const [dc, dr] of DIRS) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS && deskGrid[nr][nc]) return true;
    }
    return false;
  }

  function pickAdjacentZone(c, r, facing = player.dir) {
    const fv = FACE_VEC[facing] || FACE_VEC.up;
    const candidates = [];
    const seen = new Set();
    for (const [dc, dr] of DIRS) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
      const zone = zoneGrid[nr][nc];
      if (zone && !seen.has(zone.key)) {
        seen.add(zone.key);
        candidates.push(zone);
        if (Math.abs(dc - fv[0]) + Math.abs(dr - fv[1]) === 0) return zone.key;
      }
    }
    if (candidates.length === 1) return candidates[0].key;
    if (candidates.length === 0) return null;
    let best = candidates[0].key;
    let bestScore = -Infinity;
    for (const zone of candidates) {
      const center = zoneCenterPx(zone);
      const vx = center.x - tileToPx(c, r).x;
      const vy = center.y - tileToPx(c, r).y;
      const score = vx * fv[0] + vy * fv[1];
      if (score > bestScore) {
        bestScore = score;
        best = zone.key;
      }
    }
    return best;
  }

  function isHintActive() {
    return Boolean(hintTarget) && clock < hintUntil;
  }

  function computeFinalParts() {
    const base = 16 * found;
    const rawBonus = timeLeft * 0.4 + maxCombo * 2.5;
    const bonus = clamp(rawBonus, 0, 20);
    const wrongPenalty = 4 * wrongPicks;
    const hintPenalty = 5 * hintsUsed;
    const rating = computeRating(base + bonus - wrongPenalty - hintPenalty);
    return { base, bonus, wrongPenalty, hintPenalty, rating };
  }

  function liveScore() {
    const raw = 16 * found + Math.min(20, maxCombo * 2.5) - 4 * wrongPicks - 5 * hintsUsed;
    return clamp(Math.round(raw), 0, 100);
  }

  // ---------- HUD / 引导同步 ----------
  function syncGuide() {
    if (found >= TOTAL_REQUESTS) {
      guideEl.textContent = '🎉 5 册借阅单全部送达！书库速递完成！';
      return;
    }
    const req = requests[found];
    if (carrying) {
      guideEl.textContent = `已拿到《${req.title}》→ 快送回下方青瓷「借阅台」！`;
    } else {
      guideEl.textContent = `📖 借阅单 ${found + 1}/5：请寻《${req.title}》（${req.subject}）并送回前台借阅处！`;
    }
  }

  function syncHud(force = false) {
    const sec = Math.max(0, Math.ceil(timeLeft));
    const scoreNow = ended && resultData ? resultData.rating.score : liveScore();
    const key = `${sec}|${found}|${combo}|${scoreNow}|${started}|${ended ? 1 : 0}`;
    if (!force && key === lastHudKey) return;
    lastHudKey = key;
    hud.setStat('time', `${sec}s`, sec <= 10 ? 'bad' : sec <= 20 ? 'warn' : '');
    hud.setStat('found', `${found}/${TOTAL_REQUESTS}`, found >= TOTAL_REQUESTS ? 'good' : '');
    hud.setStat('combo', `${combo}`, combo >= 2 ? 'good' : '');
    hud.setStat('score', `${scoreNow}`, scoreNow >= 78 ? 'good' : '');
  }

  function syncControlState() {
    const hintActive = !ended && isHintActive();
    primaryBtn.disabled = ended;
    hintBtn.disabled = ended || hintActive;
    const ready = !ended && (carrying || Boolean(pickAdjacentZone(player.tc, player.tr)));
    primaryBtn.classList.toggle('就绪高亮', ready);
  }

  // ---------- 计时与流程 ----------
  function ensureStarted() {
    if (!started && !ended) {
      started = true;
    }
  }

  function deliverBook() {
    if (ended || !carrying) return;
    ensureStarted();
    carrying = false;
    found += 1;
    combo += 1;
    maxCombo = Math.max(maxCombo, combo);
    timeLeft += 5;
    pendingZone = null;
    hintTarget = null;
    hintUntil = 0;

    const cx = DESK_CENTER.x;
    const cy = DESK_CENTER.y - 4;
    const confettiColors = ['#f6cd5a', '#63d6bf', '#f08a7e', '#b9e36d', '#ffffff', '#b58be8'];
    confettiColors.forEach((color, i) => {
      particles.emit(cx, cy, {
        count: 6,
        color,
        speed: 140 + (i % 3) * 18,
        spread: Math.PI * 1.05,
        angle: -Math.PI / 2,
        size: 4.5,
        life: 0.92,
        gravity: 185,
        shape: i % 2 === 0 ? 'star' : 'circle',
      });
    });
    particles.emit(cx, cy + 4, {
      count: 1,
      color: '#ffe6a3',
      speed: 0,
      size: 18,
      life: 0.48,
      gravity: 0,
      shape: 'ring',
    });

    playSnapSfx(true);
    playTone(880, 0.18, 'sine', 0.055, 0.04);

    const justFinished = found >= TOTAL_REQUESTS;
    if (justFinished) {
      guideEl.textContent = '🎉 5 册借阅单全部送达！书库速递完成！';
      particles.emitText(DESK_CENTER.x, 196, '五册全部送达！', { color: '#ffe082', size: 17, life: 1.3, vy: -28 });
    } else {
      particles.emitText(DESK_CENTER.x, 196, `送达 +1 · +5s · 连击 ×${combo}`, { color: '#8ff0dc', size: 14.5, life: 1.05, vy: -30 });
      hintTarget = null;
      hintUntil = 0;
      hintEl.textContent = DEFAULT_HINT;
      syncGuide();
    }
    syncHud(true);
    if (justFinished) endGame('complete');
  }

  function interactWithZone(zoneKey) {
    if (ended || carrying) return;
    const req = currentRequest();
    if (!req) return;
    ensureStarted();
    path = [];
    pendingZone = null;
    buffered = null;

    if (req.zone === zoneKey) {
      carrying = true;
      hintTarget = null;
      hintUntil = 0;
      playSnapSfx(true);

      const p = tileToPx(player.x, player.y);
      particles.emit(p.x, p.y - 4, {
        count: 16,
        color: '#ffd866',
        speed: 105,
        spread: Math.PI * 2,
        size: 4.2,
        life: 0.62,
        gravity: 120,
        shape: 'star',
      });
      particles.emit(p.x, p.y - 2, {
        count: 8,
        color: '#9af0dd',
        speed: 72,
        spread: Math.PI * 2,
        size: 3,
        life: 0.45,
        gravity: 40,
        shape: 'circle',
      });
      particles.emitText(
        clamp(p.x, 92, 468),
        clamp(p.y - 26, 44, 278),
        '+取书成功！送回前台',
        { color: '#ffe082', size: 15, life: 1.2, vy: -34 },
      );
      syncGuide();
      hintEl.textContent = '已取到图书：快送回画面下方青瓷「借阅台」！靠近即自动交书并 +5 秒。';
      syncHud(true);
      return;
    }

    wrongPicks += 1;
    combo = 0;
    playFailTone();
    triggerShake(shell, 4, 140);

    const wrongZone = ZONE_BY_KEY.get(zoneKey);
    const zc = wrongZone ? zoneCenterPx(wrongZone) : tileToPx(player.x, player.y);
    particles.emit(zc.x, zc.y, {
      count: 12,
      color: wrongZone?.color || '#ff9b8f',
      speed: 82,
      spread: Math.PI * 2,
      size: 3.8,
      life: 0.55,
      gravity: 140,
      shape: 'circle',
    });
    particles.emitText(
      clamp(zc.x, 94, 466),
      clamp(zc.y - 15, 44, 280),
      '分类不对！再核对书类',
      { color: '#ff9b8f', size: 15, life: 1.25, vy: -32 },
    );
    hintEl.textContent = '分类不对：-4 分并中断连击。抓住借阅单里的学科关键词，再找对应书架区。';
    syncHud(true);
  }

  function endGame(reason) {
    if (ended) return;
    ended = true;
    started = true;
    stopDpad();
    heldDirs.clear();
    buffered = null;
    path = [];
    pendingZone = null;
    player.x = player.tc;
    player.y = player.tr;
    player.fromX = player.tc;
    player.fromY = player.tr;
    player.moving = false;
    player.stepT = 0;
    hintTarget = null;
    hintUntil = 0;

    const parts = computeFinalParts();
    const remainSec = Math.max(0, Math.ceil(timeLeft));
    resultData = {
      reason,
      ...parts,
      remainSec,
      found,
      maxCombo,
      wrongPicks,
      hintsUsed,
    };

    syncControlState();
    syncHud(true);

    if (parts.rating.passed) {
      playSuccessChord();
      finish({
        score: parts.rating.score,
        grade: parts.rating.grade,
        note: '逸夫书库速递评级 ' + parts.rating.grade + '（' + parts.rating.score + '分）：送达 ' + found + '/5 册，最大连击 ×' + maxCombo,
      });
    } else {
      playFailTone();
      hintEl.textContent = '本次未达及格线，点击「再来一局」重新挑战；先读学科关键词，再抄近路避开推车！';
    }
  }

  function restart() {
    stopDpad();
    heldDirs.clear();
    buffered = null;
    path = [];
    pendingZone = null;

    requests = shufflePickRequests();
    found = 0;
    timeLeft = GAME_DURATION;
    combo = 0;
    maxCombo = 0;
    wrongPicks = 0;
    hintsUsed = 0;
    started = false;
    ended = false;
    carrying = false;
    resultData = null;
    clock = 0;
    lastWarnSec = 11;
    collideCd = 0;
    hintTarget = null;
    hintUntil = 0;
    lastHudKey = '';
    lastTs = performance.now();

    player.tc = START_TILE.c;
    player.tr = START_TILE.r;
    player.x = START_TILE.c;
    player.y = START_TILE.r;
    player.fromX = START_TILE.c;
    player.fromY = START_TILE.r;
    player.stepT = 0;
    player.moving = false;
    player.dir = 'up';
    player.prevC = START_TILE.c;
    player.prevR = START_TILE.r;

    cart.x = CART_MIN_COL;
    cart.dir = 1;
    cart.pause = 0;

    particles.clear();
    hintEl.textContent = DEFAULT_HINT;
    syncGuide();
    resetRun?.();
    syncControlState();
    syncHud(true);
    draw();
  }

  // ---------- 输入：键盘 / 方向键 / 画布点击寻路 ----------
  function bufferDirection(dc, dr) {
    buffered = { dc, dr, until: performance.now() + 280 };
  }

  function requestManualDir(dc, dr) {
    if (ended) return;
    ensureStarted();
    path = [];
    pendingZone = null;
    player.dir = dirName(dc, dr);
    bufferDirection(dc, dr);
  }

  function pressDpad(btn, dc, dr) {
    if (ended) return;
    stopDpad();
    dpadBtn = btn;
    btn.classList.add('激活');
    requestManualDir(dc, dr);
    dpadTimer = window.setInterval(() => {
      if (ended || signal.aborted) {
        stopDpad();
        return;
      }
      requestManualDir(dc, dr);
    }, 145);
  }

  function stopDpad() {
    if (dpadTimer) {
      clearInterval(dpadTimer);
      dpadTimer = 0;
    }
    if (dpadBtn) {
      dpadBtn.classList.remove('激活');
      dpadBtn = null;
    }
  }

  function currentHeldDir() {
    let last = null;
    for (const v of heldDirs.values()) last = v;
    return last;
  }

  function pressHeldDir(code, dc, dr) {
    heldDirs.delete(code);
    heldDirs.set(code, [dc, dr]);
  }

  function bfsPath(goalTest) {
    const sc = player.tc;
    const sr = player.tr;
    if (goalTest(sc, sr)) return [];
    const startIdx = sr * COLS + sc;
    const visited = new Uint8Array(COLS * ROWS);
    const parent = new Int16Array(COLS * ROWS).fill(-1);
    const queue = [startIdx];
    visited[startIdx] = 1;
    let head = 0;
    while (head < queue.length) {
      const idx = queue[head];
      head += 1;
      const cc = idx % COLS;
      const rrIdx = Math.floor(idx / COLS);
      for (const [dc, dr] of DIRS) {
        const nc = cc + dc;
        const nr = rrIdx + dr;
        if (!isWalkable(nc, nr)) continue;
        const ni = nr * COLS + nc;
        if (visited[ni]) continue;
        visited[ni] = 1;
        parent[ni] = idx;
        if (goalTest(nc, nr)) {
          const result = [];
          let cur = ni;
          while (cur !== startIdx) {
            result.push({ c: cur % COLS, r: Math.floor(cur / COLS) });
            cur = parent[cur];
          }
          result.reverse();
          return result;
        }
        queue.push(ni);
      }
    }
    return null;
  }

  function setPathFromBfs(nextPath) {
    if (!nextPath) return false;
    if (nextPath.length > 0) {
      path = nextPath;
      ensureStarted();
      return true;
    }
    return false;
  }

  function clickShelf(zoneKey) {
    heldDirs.clear();
    buffered = null;
    if (!player.moving && isAdjacentToZone(player.tc, player.tr, zoneKey)) {
      ensureStarted();
      interactWithZone(zoneKey);
      return;
    }
    const p = bfsPath((c, r) => isAdjacentToZone(c, r, zoneKey));
    if (!p) return;
    if (p.length > 0) {
      pendingZone = null;
      setPathFromBfs(p);
    } else {
      // 已在移动且目标格本就紧邻该书架区：到达后立即取书
      pendingZone = zoneKey;
      ensureStarted();
    }
  }

  function clickDesk() {
    heldDirs.clear();
    buffered = null;
    if (carrying) {
      if (!player.moving && isAdjacentToDesk(player.tc, player.tr)) {
        deliverBook();
        return;
      }
      const p = bfsPath(isAdjacentToDesk);
      if (p && p.length > 0) {
        pendingZone = null;
        setPathFromBfs(p);
      } else if (p && p.length === 0) {
        ensureStarted();
      }
      return;
    }
    const p = bfsPath(isAdjacentToDesk);
    if (p && p.length > 0) {
      pendingZone = null;
      setPathFromBfs(p);
    } else if (!player.moving) {
      ensureStarted();
      const pp = tileToPx(player.x, player.y);
      particles.emitText(
        clamp(pp.x, 95, 465),
        clamp(pp.y - 26, 50, 280),
        '请先到书架区取书',
        { color: '#ffe082', size: 13, life: 0.95, vy: -26 },
      );
      playTone(520, 0.08, 'sine', 0.035);
    }
  }

  function handleCanvasPointer(e) {
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    if (ended) {
      if (
        resultData
        && lx >= RESULT_BTN.x && lx <= RESULT_BTN.x + RESULT_BTN.w
        && ly >= RESULT_BTN.y && ly <= RESULT_BTN.y + RESULT_BTN.h
      ) {
        restart();
      }
      return;
    }
    if (typeof e.button === 'number' && e.button !== 0) return;
    const c = Math.floor((lx - GRID_X) / TILE);
    const r = Math.floor((ly - GRID_Y) / TILE);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return;

    const zone = zoneGrid[r][c];
    if (zone) {
      clickShelf(zone.key);
      return;
    }
    if (deskGrid[r][c]) {
      clickDesk();
      return;
    }
    if (!WALKABLE[r][c]) {
      // 点击阅读桌等陈设：自动走到最近可站立的相邻地砖
      const adjacentPath = bfsPath((tc, tr) => Math.abs(tc - c) + Math.abs(tr - r) === 1);
      if (adjacentPath && adjacentPath.length > 0) {
        heldDirs.clear();
        buffered = null;
        pendingZone = null;
        setPathFromBfs(adjacentPath);
      }
      return;
    }

    const p = bfsPath((tc, tr) => tc === c && tr === r);
    if (!p) return;
    if (p.length > 0) {
      heldDirs.clear();
      buffered = null;
      pendingZone = null;
      setPathFromBfs(p);
    }
  }

  function primaryAction() {
    if (ended) return;
    ensureStarted();

    if (carrying) {
      if (player.moving) return;
      if (isAdjacentToDesk(player.tc, player.tr)) {
        deliverBook();
        return;
      }
      const pp = tileToPx(player.x, player.y);
      particles.emitText(
        clamp(pp.x, 95, 465),
        clamp(pp.y - 24, 44, 280),
        '书已在手 → 快送回借阅台',
        { color: '#ffe082', size: 13.5, life: 0.95, vy: -28 },
      );
      hintEl.textContent = '书已在手：借阅台在画面下方中央，走到旁边即自动交书并 +5 秒。';
      playTone(540, 0.08, 'sine', 0.035);
      return;
    }

    if (player.moving) {
      const zk = pickAdjacentZone(player.tc, player.tr);
      if (zk) pendingZone = zk;
      return;
    }

    const zk = pickAdjacentZone(player.tc, player.tr);
    if (!zk) {
      const pp = tileToPx(player.x, player.y);
      particles.emitText(
        clamp(pp.x, 100, 460),
        clamp(pp.y - 24, 44, 280),
        '请靠近书架区再取书',
        { color: '#d8ebe6', size: 13, life: 0.95, vy: -26 },
      );
      playTone(500, 0.07, 'sine', 0.03);
      return;
    }
    pendingZone = null;
    interactWithZone(zk);
  }

  function useHint() {
    if (ended || isHintActive()) return;
    ensureStarted();
    hintsUsed += 1;
    hintUntil = clock + 5.2;

    if (carrying) {
      hintTarget = 'desk';
      hintEl.textContent = '中图法提示（-5分）：图书已在手，借阅台就在画面下方中央，靠近即自动交书。';
      playTone(700, 0.14, 'sine', 0.055);
    } else {
      const req = currentRequest();
      const zone = ZONE_BY_KEY.get(req.zone);
      hintTarget = zone.key;
      hintEl.textContent = `中图法提示（-5分）：目标在「${zone.label}」书架区（画面${zone.where}），靠近后按 [空格] 取书。`;
      playTone(660, 0.14, 'sine', 0.055);
      playTone(880, 0.16, 'sine', 0.04, 0.06);
    }

    const pp = tileToPx(player.x, player.y);
    particles.emitText(
      clamp(pp.x, 95, 465),
      clamp(pp.y - 24, 44, 280),
      '中图法提示已开启 -5分',
      { color: '#ffe082', size: 13, life: 0.95, vy: -26 },
    );
    syncHud(true);
  }

  // ---------- 移动、推车与计分更新 ----------
  function startStep(dc, dr) {
    const nc = player.tc + dc;
    const nr = player.tr + dr;
    player.dir = dirName(dc, dr);
    if (!isWalkable(nc, nr)) return false;
    player.prevC = player.tc;
    player.prevR = player.tr;
    player.fromX = player.x;
    player.fromY = player.y;
    player.tc = nc;
    player.tr = nr;
    player.stepT = 0;
    player.moving = true;
    return true;
  }

  function onArriveTile() {
    if (ended) return;
    if (carrying && isAdjacentToDesk(player.tc, player.tr)) {
      deliverBook();
    }
  }

  function chooseNextMove() {
    if (pendingZone) {
      const zoneKey = pendingZone;
      pendingZone = null;
      interactWithZone(zoneKey);
      return false;
    }
    while (path.length > 0) {
      const nxt = path.shift();
      const dc = nxt.c - player.tc;
      const dr = nxt.r - player.tr;
      if (Math.abs(dc) + Math.abs(dr) === 1 && isWalkable(nxt.c, nxt.r)) {
        return startStep(dc, dr);
      }
      path = [];
    }
    const held = currentHeldDir();
    if (held) return startStep(held[0], held[1]);
    if (buffered) {
      if (performance.now() <= buffered.until) {
        const { dc, dr } = buffered;
        buffered = null;
        return startStep(dc, dr);
      }
      buffered = null;
    }
    return false;
  }

  function updatePlayer(dt) {
    let remaining = dt;
    let guard = 0;
    while (guard < 5) {
      guard += 1;
      if (player.moving) {
        const dur = 1 / MOVE_SPEED;
        const need = (1 - player.stepT) * dur;
        const use = Math.min(remaining, need);
        player.stepT = Math.min(1, player.stepT + use / dur);
        remaining -= use;
        const t = player.stepT;
        player.x = player.fromX + (player.tc - player.fromX) * t;
        player.y = player.fromY + (player.tr - player.fromY) * t;
        if (player.stepT < 1) break;
        player.x = player.tc;
        player.y = player.tr;
        player.moving = false;
        onArriveTile();
        if (ended || remaining <= 1e-6) break;
        continue;
      }
      if (ended) break;
      if (!chooseNextMove()) break;
      if (remaining <= 1e-6) break;
    }
  }

  function bumpPlayerBack() {
    const candidates = [{ c: player.prevC, r: player.prevR }];
    if (Math.abs(player.y - CART_LANE_ROW) < 0.65) {
      const side = Math.round(player.x) < cart.x ? -1 : 1;
      candidates.push({ c: Math.round(player.x) + side, r: CART_LANE_ROW });
    }
    candidates.push({ c: player.tc, r: player.tr - 1 });
    candidates.push({ c: player.tc, r: player.tr + 1 });
    candidates.push({ c: player.tc, r: player.tr + 1 });

    let target = null;
    for (const cand of candidates) {
      if (!isWalkable(cand.c, cand.r)) continue;
      if (cand.c === player.tc && cand.r === player.tr && !player.moving) continue;
      const dCart = Math.hypot(cart.x - cand.c, CART_LANE_ROW - cand.r);
      if (dCart < 1.0) continue;
      if (cand.r === CART_LANE_ROW && Math.abs(cand.c - cart.x) < 1.05) continue;
      target = cand;
      break;
    }
    if (!target && isWalkable(player.tc, player.tr)) {
      const dCart = Math.hypot(cart.x - player.tc, CART_LANE_ROW - player.tr);
      if (dCart >= 0.95) target = { c: player.tc, r: player.tr };
    }
    if (!target) {
      // 兜底：向上/下/左/右找一个离推车足够远的可走格
      const around = [
        { c: player.tc, r: player.tr - 1 },
        { c: player.tc, r: player.tr + 1 },
        { c: player.tc - 1, r: player.tr },
        { c: player.tc + 1, r: player.tr },
        { c: START_TILE.c, r: START_TILE.r },
      ];
      for (const cand of around) {
        if (isWalkable(cand.c, cand.r) && Math.hypot(cart.x - cand.c, CART_LANE_ROW - cand.r) >= 1.0) {
          target = cand;
          break;
        }
      }
    }
    if (target) {
      player.tc = target.c;
      player.tr = target.r;
      player.x = target.c;
      player.y = target.r;
      player.fromX = target.c;
      player.fromY = target.r;
      player.stepT = 0;
      player.moving = false;
      player.prevC = target.c;
      player.prevR = target.r;
    }
  }

  function handleCartHit() {
    if (!started || ended || collideCd > 0) return;
    collideCd = 1.15;
    combo = 0;
    timeLeft = Math.max(0, timeLeft - 3);
    path = [];
    pendingZone = null;
    buffered = null;

    const hx = tileToPx(player.x, player.y).x;
    const hy = tileToPx(player.x, player.y).y - 2;
    playFailTone();
    triggerShake(shell, 4, 140);
    particles.emit(hx, hy, {
      count: 12,
      color: '#f0c27a',
      speed: 92,
      spread: Math.PI * 2,
      size: 3.3,
      life: 0.5,
      gravity: 130,
      shape: 'circle',
    });
    particles.emit(hx, hy, {
      count: 1,
      color: '#ffb07c',
      speed: 0,
      size: 14,
      life: 0.35,
      gravity: 0,
      shape: 'ring',
    });

    bumpPlayerBack();

    particles.emitText(
      clamp(hx, 94, 466),
      clamp(hy - 22, 46, 280),
      '巡馆推车碰撞 -3s',
      { color: '#ff9b8f', size: 14.5, life: 1.1, vy: -32 },
    );
    hintEl.textContent = '被巡馆推车撞到了：-3 秒并中断连击，看准空档再穿过中厅通道。';
    syncHud(true);
    if (timeLeft <= 0) endGame('timeout');
  }

  function checkCartCollision() {
    if (!started || ended || collideCd > 0) return;
    const dx = cart.x - player.x;
    const dy = CART_LANE_ROW - player.y;
    if (Math.hypot(dx, dy) < CART_HIT_DIST) handleCartHit();
  }

  function update(dt) {
    clock += dt;
    particles.update(dt);
    if (collideCd > 0) collideCd = Math.max(0, collideCd - dt);

    if (started && !ended) {
      timeLeft = Math.max(0, timeLeft - dt);
      if (timeLeft <= 10) {
        const sec = Math.ceil(timeLeft);
        if (sec > 0 && sec !== lastWarnSec) {
          lastWarnSec = sec;
          playTone(520 + (10 - sec) * 20, 0.06, 'sine', 0.03);
        }
      } else {
        lastWarnSec = 11;
      }

      // 巡馆推车：中厅横向通道慢速往返，端点短暂停顿
      if (cart.pause > 0) {
        cart.pause = Math.max(0, cart.pause - dt);
      } else {
        cart.x += cart.dir * CART_SPEED * dt;
        if (cart.x >= CART_MAX_COL) {
          cart.x = CART_MAX_COL;
          cart.dir = -1;
          cart.pause = 0.32;
        } else if (cart.x <= CART_MIN_COL) {
          cart.x = CART_MIN_COL;
          cart.dir = 1;
          cart.pause = 0.32;
        }
      }

      updatePlayer(dt);
      if (!ended) checkCartCollision();
      if (!ended && timeLeft <= 0) endGame('timeout');
    }

    syncControlState();
    syncHud();
  }

  // ---------- Canvas 绘制 ----------
  function drawPill(g, cx, cy, text, {
    bg = 'rgba(13, 22, 20, 0.94)',
    border = '#e8c46d',
    color = '#ffe08a',
    height = 16,
    padX = 7,
    font = `700 10px ${FONT_SANS}`,
    pointerDown = false,
    pointerColor = border,
  } = {}) {
    g.save();
    g.font = font;
    const textW = g.measureText(text).width;
    const w = Math.ceil(textW + padX * 2);
    const h = height;
    const x = clamp(cx - w / 2, 4, VIEW_W - w - 4);
    const y = clamp(cy - h / 2, 2, VIEW_H - h - (pointerDown ? 6 : 2));

    g.shadowColor = 'rgba(0, 0, 0, 0.45)';
    g.shadowBlur = 5;
    g.shadowOffsetY = 1.4;
    rr(g, x, y, w, h, h / 2);
    g.fillStyle = bg;
    g.fill();
    g.shadowColor = 'transparent';
    g.shadowBlur = 0;
    g.shadowOffsetY = 0;
    g.strokeStyle = border;
    g.lineWidth = 1.1;
    g.stroke();

    if (pointerDown) {
      const px = clamp(cx, x + 10, x + w - 10);
      g.beginPath();
      g.moveTo(px - 4, y + h - 0.6);
      g.lineTo(px + 4, y + h - 0.6);
      g.lineTo(px, y + h + 4.6);
      g.closePath();
      g.fillStyle = pointerColor;
      g.fill();
    }

    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, x + w / 2, y + h / 2 + 0.5);
    g.restore();
  }

  function drawBackdrop(g) {
    const bg = g.createLinearGradient(0, 0, VIEW_W, VIEW_H);
    bg.addColorStop(0, '#111917');
    bg.addColorStop(0.45, '#18211f');
    bg.addColorStop(1, '#0f1614');
    g.fillStyle = bg;
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    const warm = g.createRadialGradient(130, 42, 8, 130, 42, 330);
    warm.addColorStop(0, 'rgba(226, 172, 102, 0.12)');
    warm.addColorStop(1, 'rgba(226, 172, 102, 0)');
    g.fillStyle = warm;
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    const cool = g.createRadialGradient(438, 268, 8, 438, 268, 250);
    cool.addColorStop(0, 'rgba(74, 178, 158, 0.12)');
    cool.addColorStop(1, 'rgba(74, 178, 158, 0)');
    g.fillStyle = cool;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  function drawFloor(g) {
    const gw = COLS * TILE;
    const gh = ROWS * TILE;
    g.save();
    g.fillStyle = 'rgba(0, 0, 0, 0.32)';
    rr(g, GRID_X - 3, GRID_Y - 2, gw + 6, gh + 6, 7);
    g.fill();

    g.fillStyle = '#1a2220';
    g.fillRect(GRID_X, GRID_Y, gw, gh);

    // 极淡的地砖棋盘与暖木纹理，让俯视书库地面不呆板
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const x = GRID_X + c * TILE;
        const y = GRID_Y + r * TILE;
        if ((r + c) % 2 === 0) {
          g.fillStyle = 'rgba(255, 255, 255, 0.018)';
          g.fillRect(x, y, TILE, TILE);
        } else {
          g.fillStyle = 'rgba(0, 0, 0, 0.07)';
          g.fillRect(x, y, TILE, TILE);
        }
        g.strokeStyle = 'rgba(120, 96, 68, 0.07)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x + 5, y + 12);
        g.lineTo(x + TILE - 5, y + 12);
        g.moveTo(x + 5, y + 26);
        g.lineTo(x + TILE - 5, y + 26);
        g.stroke();
      }
    }

    g.strokeStyle = 'rgba(164, 224, 208, 0.065)';
    g.lineWidth = 1;
    g.beginPath();
    for (let c = 0; c <= COLS; c += 1) {
      const x = GRID_X + c * TILE + 0.5;
      g.moveTo(x, GRID_Y);
      g.lineTo(x, GRID_Y + gh);
    }
    for (let r = 0; r <= ROWS; r += 1) {
      const y = GRID_Y + r * TILE + 0.5;
      g.moveTo(GRID_X, y);
      g.lineTo(GRID_X + gw, y);
    }
    g.stroke();
    g.restore();

    g.save();
    g.strokeStyle = 'rgba(160, 215, 200, 0.17)';
    g.lineWidth = 1;
    rr(g, GRID_X - 3.5, GRID_Y - 3.5, gw + 7, gh + 7, 7);
    g.stroke();
    g.restore();
  }

  function drawRunners(g) {
    g.save();
    // 中厅巡馆推车通道：横向青瓷暗纹长毯
    const laneX = GRID_X + CART_MIN_COL * TILE + 3;
    const laneY = GRID_Y + CART_LANE_ROW * TILE + 4;
    const laneW = (CART_MAX_COL - CART_MIN_COL + 1) * TILE - 6;
    const laneH = TILE - 8;
    const lg = g.createLinearGradient(laneX, laneY, laneX + laneW, laneY);
    lg.addColorStop(0, 'rgba(34, 76, 69, 0.32)');
    lg.addColorStop(0.5, 'rgba(45, 98, 88, 0.46)');
    lg.addColorStop(1, 'rgba(34, 76, 69, 0.32)');
    rr(g, laneX, laneY, laneW, laneH, 8);
    g.fillStyle = lg;
    g.fill();
    g.strokeStyle = 'rgba(140, 214, 194, 0.17)';
    g.lineWidth = 1;
    g.stroke();

    g.setLineDash([6, 8]);
    g.strokeStyle = 'rgba(236, 202, 126, 0.22)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(laneX + 12, laneY + laneH / 2 + 0.5);
    g.lineTo(laneX + laneW - 12, laneY + laneH / 2 + 0.5);
    g.stroke();
    g.setLineDash([]);

    // 两端导向小箭头
    g.strokeStyle = 'rgba(236, 202, 126, 0.42)';
    g.lineWidth = 1.6;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const cy = laneY + laneH / 2;
    g.beginPath();
    g.moveTo(laneX + 7, cy - 4);
    g.lineTo(laneX + 3, cy);
    g.lineTo(laneX + 7, cy + 4);
    g.moveTo(laneX + laneW - 7, cy - 4);
    g.lineTo(laneX + laneW - 3, cy);
    g.lineTo(laneX + laneW - 7, cy + 4);
    g.stroke();

    // 借阅台前厅：青瓷迎宾地毯
    const hallX = GRID_X + 5 * TILE + 2;
    const hallY = GRID_Y + 5 * TILE + 2;
    const hallW = 4 * TILE - 4;
    const hallH = 2 * TILE - 4;
    const hg = g.createLinearGradient(hallX, hallY, hallX, hallY + hallH);
    hg.addColorStop(0, 'rgba(32, 92, 82, 0.28)');
    hg.addColorStop(1, 'rgba(27, 78, 70, 0.48)');
    rr(g, hallX, hallY, hallW, hallH, 10);
    g.fillStyle = hg;
    g.fill();
    g.strokeStyle = 'rgba(140, 226, 204, 0.20)';
    g.lineWidth = 1;
    g.stroke();
    rr(g, hallX + 4, hallY + 4, hallW - 8, hallH - 8, 7);
    g.strokeStyle = 'rgba(240, 214, 150, 0.13)';
    g.stroke();

    // 右下阅览区淡雅青瓷团花地纹
    const mx = GRID_X + 11.4 * TILE;
    const my = GRID_Y + 5.55 * TILE;
    g.strokeStyle = 'rgba(140, 220, 200, 0.075)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(mx, my, 36, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(mx, my, 23, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.ellipse(mx + Math.cos(a) * 29, my + Math.sin(a) * 29, 6.5, 3.2, a, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
  }

  function drawShelfZone(g, zone, idx) {
    const x = GRID_X + zone.c0 * TILE;
    const y = GRID_Y + zone.r0 * TILE;
    const w = (zone.c1 - zone.c0 + 1) * TILE;
    const h = (zone.r1 - zone.r0 + 1) * TILE;
    const bx = x + 1.5;
    const by = y + 1.5;
    const bw = w - 3;
    const bh = h - 3;

    g.save();
    g.fillStyle = 'rgba(0, 0, 0, 0.34)';
    rr(g, bx + 1.5, by + 2.2, bw - 1, bh - 1, 4);
    g.fill();

    const wood = g.createLinearGradient(bx, by, bx, by + bh);
    wood.addColorStop(0, '#7b5739');
    wood.addColorStop(0.48, '#6f4d34');
    wood.addColorStop(1, '#5a3c28');
    rr(g, bx, by, bw, bh, 4);
    g.fillStyle = wood;
    g.fill();
    g.strokeStyle = 'rgba(26, 15, 8, 0.72)';
    g.lineWidth = 1;
    g.stroke();

    // 书架上的彩色书脊
    g.save();
    rr(g, bx + 1, by + 1, bw - 2, bh - 2, 3);
    g.clip();
    const bookColors = ['#d9c8a8', '#79a89d', zone.color, '#cfa055', '#8a6a52', '#e0e8df', '#4f7169'];
    const rowStep = 16;
    let rowIdx = 0;
    for (let ry = by + 4; ry < by + bh - 4; ry += rowStep, rowIdx += 1) {
      g.fillStyle = 'rgba(22, 12, 6, 0.36)';
      g.fillRect(bx, ry + 11, bw, 2.6);
      let k = 0;
      for (let sx = bx + 3; sx < bx + bw - 3; sx += 6) {
        const seed = (idx + 1) * 131 + rowIdx * 53 + k * 17;
        const rnd = Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;
        const sh = 8 + Math.floor(rnd * 4);
        const col = bookColors[(k + rowIdx * 2 + idx) % bookColors.length];
        g.globalAlpha = 0.86;
        g.fillStyle = col;
        g.fillRect(sx, ry + 11 - sh, 4.4, sh);
        g.globalAlpha = 1;
        g.fillStyle = 'rgba(255, 255, 255, 0.15)';
        g.fillRect(sx + 0.8, ry + 11 - sh + 1, 1, Math.max(1, sh - 3));
        k += 1;
        if (k % 5 === 0) sx += 3;
      }
    }
    g.strokeStyle = 'rgba(33, 19, 10, 0.34)';
    g.lineWidth = 1;
    for (let vx = bx + 19; vx < bx + bw - 6; vx += 19) {
      g.beginPath();
      g.moveTo(vx, by + 2);
      g.lineTo(vx, by + bh - 2);
      g.stroke();
    }
    g.fillStyle = 'rgba(255, 226, 188, 0.14)';
    g.fillRect(bx, by, bw, 2);
    g.restore();

    // 中央分类标牌（清晰标注中图法大类）
    const pw = zone.key === 'TU' ? 72 : 66;
    const ph = 21;
    const px = bx + (bw - pw) / 2;
    const py = by + (bh - ph) / 2;
    g.save();
    g.shadowColor = zone.color;
    g.shadowBlur = 7;
    rr(g, px, py, pw, ph, 5);
    g.fillStyle = 'rgba(13, 22, 20, 0.93)';
    g.fill();
    g.shadowBlur = 0;
    g.shadowColor = 'transparent';
    g.strokeStyle = zone.color;
    g.lineWidth = 1.6;
    g.stroke();
    g.fillStyle = zone.color;
    rr(g, px + 4.2, py + ph / 2 - 3.6, 2.2, 7.2, 1);
    g.fill();
    g.font = `800 11.5px ${FONT_SANS}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff8ea';
    g.fillText(zone.label, px + pw / 2 + 2.2, py + ph / 2 + 0.6);
    g.restore();
    g.restore();
  }

  function drawReadingDesk(g, desk) {
    const x = GRID_X + desk.c0 * TILE;
    const y = GRID_Y + desk.r0 * TILE;
    const w = desk.tiles * TILE;
    const h = TILE;
    const bx = x + 2;
    const by = y + 2;
    const bw = w - 4;
    const bh = h - 4;

    g.save();
    g.fillStyle = 'rgba(0, 0, 0, 0.3)';
    rr(g, bx + 1.5, by + 2, bw - 1, bh - 1, 6);
    g.fill();

    const dg = g.createLinearGradient(bx, by, bx, by + bh);
    dg.addColorStop(0, '#48605a');
    dg.addColorStop(0.55, '#3f524c');
    dg.addColorStop(1, '#32433e');
    rr(g, bx, by, bw, bh, 6);
    g.fillStyle = dg;
    g.fill();
    g.strokeStyle = 'rgba(126, 164, 152, 0.62)';
    g.lineWidth = 1;
    g.stroke();

    rr(g, bx + 2.5, by + 2.5, bw - 5, bh - 5, 4);
    g.strokeStyle = 'rgba(232, 196, 109, 0.22)';
    g.stroke();

    for (let i = 0; i < desk.tiles; i += 1) {
      const cx = GRID_X + (desk.c0 + i + 0.5) * TILE;
      const cy = GRID_Y + (desk.r0 + 0.5) * TILE + 1;

      // 摊开的书
      g.fillStyle = 'rgba(0, 0, 0, 0.28)';
      rr(g, cx - 10, cy - 2, 20, 11, 2);
      g.fill();
      g.fillStyle = '#f6eedb';
      rr(g, cx - 9.5, cy - 4, 9, 10.5, 1.6);
      g.fill();
      g.fillStyle = '#ebe1ca';
      rr(g, cx + 0.5, cy - 4, 9, 10.5, 1.6);
      g.fill();
      g.strokeStyle = 'rgba(104, 82, 54, 0.55)';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(cx, cy - 4);
      g.lineTo(cx, cy + 6.5);
      g.stroke();
      g.strokeStyle = 'rgba(104, 82, 54, 0.42)';
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(cx - 7.4, cy - 1);
      g.lineTo(cx - 2.4, cy - 1);
      g.moveTo(cx - 7.4, cy + 1.6);
      g.lineTo(cx - 2.8, cy + 1.6);
      g.moveTo(cx + 2.6, cy - 1);
      g.lineTo(cx + 7.4, cy - 1);
      g.moveTo(cx + 2.6, cy + 1.6);
      g.lineTo(cx + 7, cy + 1.6);
      g.stroke();

      // 暖色阅读台灯
      const lx = cx + 12.5;
      const ly = cy - 8.5;
      const glow = g.createRadialGradient(lx, ly, 0.5, lx, ly, 8);
      glow.addColorStop(0, 'rgba(255, 214, 126, 0.55)');
      glow.addColorStop(1, 'rgba(255, 214, 126, 0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(lx, ly, 8, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#f5d27a';
      g.beginPath();
      g.arc(lx, ly, 2.2, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  function drawFrontDesk(g) {
    const x = GRID_X + DESK_C0 * TILE;
    const y = GRID_Y + DESK_R * TILE;
    const w = 2 * TILE;
    const h = TILE;
    const bx = x + 1.5;
    const by = y + 1.5;
    const bw = w - 3;
    const bh = h - 3;
    const active = !ended && (carrying || (hintTarget === 'desk' && clock < hintUntil));
    const pulse = 0.5 + 0.5 * Math.sin(clock * 7);

    g.save();
    if (active) {
      g.shadowColor = '#ffd36b';
      g.shadowBlur = 10 + pulse * 10;
    } else {
      g.shadowColor = 'rgba(0, 0, 0, 0.38)';
      g.shadowBlur = 6;
      g.shadowOffsetY = 2;
    }
    const dg = g.createLinearGradient(bx, by, bx, by + bh);
    dg.addColorStop(0, '#339789');
    dg.addColorStop(0.55, '#236e61');
    dg.addColorStop(1, '#184c43');
    rr(g, bx, by, bw, bh, 6);
    g.fillStyle = dg;
    g.fill();
    g.shadowColor = 'transparent';
    g.shadowBlur = 0;
    g.shadowOffsetY = 0;
    g.strokeStyle = '#e8c46d';
    g.lineWidth = 1.7;
    g.stroke();

    g.fillStyle = 'rgba(255, 255, 255, 0.14)';
    g.fillRect(bx + 4, by + 3, bw - 8, 1.8);
    g.fillStyle = '#6f4d34';
    rr(g, bx + 4, by + bh - 6.5, bw - 8, 3.6, 1.8);
    g.fill();

    // 台面左侧小书册、右侧服务铃
    g.fillStyle = '#fff4dc';
    rr(g, bx + 8, by + bh / 2 - 4, 7.4, 8.6, 1.5);
    g.fill();
    g.strokeStyle = '#c8a45c';
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(bx + 11.7, by + bh / 2 - 4);
    g.lineTo(bx + 11.7, by + bh / 2 + 4.6);
    g.stroke();
    g.fillStyle = '#f2c95c';
    g.beginPath();
    g.arc(bx + bw - 10.5, by + bh / 2 - 0.5, 2.8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#8f5f1f';
    g.beginPath();
    g.arc(bx + bw - 10.5, by + bh / 2 - 4.2, 1.1, 0, Math.PI * 2);
    g.fill();

    g.font = `800 12.5px ${FONT_SANS}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(8, 24, 20, 0.6)';
    g.fillText('借阅台', bx + bw / 2 + 0.6, by + bh / 2 + 1.1);
    g.fillStyle = '#fff8e8';
    g.fillText('借阅台', bx + bw / 2, by + bh / 2 + 0.3);
    g.restore();

    if (active) {
      g.save();
      g.strokeStyle = `rgba(255, 214, 107, ${0.45 + pulse * 0.45})`;
      g.lineWidth = 2;
      g.shadowColor = '#ffd66b';
      g.shadowBlur = 8 + pulse * 6;
      rr(g, bx - 2, by - 2, bw + 4, bh + 4, 8);
      g.stroke();
      g.restore();
    }
  }

  function drawPathHints(g) {
    if (ended) return;
    const nodes = [];
    if (player.moving) {
      const isFinalStep = path.length === 0;
      if (!isFinalStep) nodes.push({ c: player.tc, r: player.tr, dest: false });
    }
    for (const node of path) nodes.push({ c: node.c, r: node.r, dest: false });
    if (nodes.length > 0) nodes[nodes.length - 1].dest = true;
    if (nodes.length === 0) return;

    g.save();
    for (const node of nodes) {
      const p = tileToPx(node.c, node.r);
      if (node.dest) {
        const pulse = 0.5 + 0.5 * Math.sin(clock * 6);
        g.strokeStyle = `rgba(126, 232, 208, ${0.42 + pulse * 0.38})`;
        g.lineWidth = 1.6;
        g.beginPath();
        g.arc(p.x, p.y, 9 + pulse * 2, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = 'rgba(126, 232, 208, 0.9)';
        g.beginPath();
        g.arc(p.x, p.y, 2.7, 0, Math.PI * 2);
        g.fill();
      } else {
        g.fillStyle = 'rgba(164, 240, 220, 0.36)';
        g.beginPath();
        g.arc(p.x, p.y, 2.1, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
  }

  function drawCart(g) {
    const p = tileToPx(cart.x, CART_LANE_ROW);
    const rolling = started && !ended && cart.pause <= 0;
    const bob = rolling ? Math.abs(Math.sin(clock * 7.5)) * 1.1 : 0;
    const cx = p.x;
    const cy = p.y - 2 - bob;
    const dir = cart.dir;

    g.save();
    // 地面投影
    g.fillStyle = 'rgba(0, 0, 0, 0.36)';
    g.beginPath();
    g.ellipse(cx, p.y + 13, 15, 4.8, 0, 0, Math.PI * 2);
    g.fill();

    // 推车木把手（在行进方向前侧的小推把）
    g.strokeStyle = '#cba36c';
    g.lineWidth = 2.2;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx + dir * 13, cy + 4);
    g.lineTo(cx + dir * 17.5, cy + 4);
    g.stroke();

    // 车身
    const bodyGrad = g.createLinearGradient(cx, cy - 10, cx, cy + 12);
    bodyGrad.addColorStop(0, '#9c7048');
    bodyGrad.addColorStop(0.55, '#855b3b');
    bodyGrad.addColorStop(1, '#6a4830');
    rr(g, cx - 14, cy - 9, 28, 21, 5);
    g.fillStyle = bodyGrad;
    g.fill();
    g.strokeStyle = '#33200f';
    g.lineWidth = 1.2;
    g.stroke();
    g.strokeStyle = 'rgba(42, 25, 12, 0.42)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(cx - 12.5, cy + 3);
    g.lineTo(cx + 12.5, cy + 3);
    g.stroke();

    // 车轮
    g.fillStyle = '#1b1512';
    g.beginPath();
    g.arc(cx - 8, cy + 12.2, 3.6, 0, Math.PI * 2);
    g.arc(cx + 8, cy + 12.2, 3.6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e0b45c';
    g.beginPath();
    g.arc(cx - 8, cy + 12.2, 1.3, 0, Math.PI * 2);
    g.arc(cx + 8, cy + 12.2, 1.3, 0, Math.PI * 2);
    g.fill();

    // 车上的书堆
    g.fillStyle = '#e46f6f';
    rr(g, cx - 10, cy - 15, 15, 6, 1.5);
    g.fill();
    g.fillStyle = '#efe4ce';
    g.fillRect(cx - 9, cy - 12.2, 13, 1.1);
    g.fillStyle = '#4fc3ae';
    rr(g, cx - 6, cy - 20, 14, 6, 1.5);
    g.fill();
    g.fillStyle = '#f2c14e';
    rr(g, cx - 1, cy - 15.2, 11, 6, 1.5);
    g.fill();

    // 车头小旗（指示行进方向）
    g.strokeStyle = '#eadcc2';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(cx + dir * 6, cy - 18);
    g.lineTo(cx + dir * 6, cy - 27);
    g.stroke();
    g.fillStyle = '#f2c14e';
    g.beginPath();
    g.moveTo(cx + dir * 6, cy - 27);
    g.lineTo(cx + dir * 6 + dir * 7.5, cy - 24);
    g.lineTo(cx + dir * 6, cy - 21);
    g.closePath();
    g.fill();

    // 车灯
    const lampX = cx + dir * 10;
    const lampY = cy - 11;
    const lglow = g.createRadialGradient(lampX, lampY, 0, lampX, lampY, 9);
    lglow.addColorStop(0, 'rgba(255, 214, 120, 0.55)');
    lglow.addColorStop(1, 'rgba(255, 214, 120, 0)');
    g.fillStyle = lglow;
    g.beginPath();
    g.arc(lampX, lampY, 9, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffe08a';
    g.beginPath();
    g.arc(lampX, lampY, 2.2, 0, Math.PI * 2);
    g.fill();

    // 标牌
    g.fillStyle = 'rgba(18, 24, 20, 0.74)';
    rr(g, cx - 11.5, cy + 5, 23, 9.5, 3);
    g.fill();
    g.font = `700 8px ${FONT_SANS}`;
    g.fillStyle = '#ffe6b8';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('巡馆', cx, cy + 10.2);
    g.restore();
  }

  function drawPlayer(g) {
    const p = tileToPx(player.x, player.y);
    const stepBob = player.moving ? Math.sin(player.stepT * Math.PI) * 1.3 : Math.sin(clock * 2.4) * 0.7;
    const cx = p.x;
    const cy = p.y + 1 - stepBob;
    const pulse = 0.5 + 0.5 * Math.sin(clock * 5);
    const fv = FACE_VEC[player.dir] || FACE_VEC.up;
    const ang = FACE_ANGLE[player.dir] ?? FACE_ANGLE.up;

    g.save();
    if (carrying) {
      const aura = g.createRadialGradient(cx, cy, 4, cx, cy, 25 + pulse * 3);
      aura.addColorStop(0, 'rgba(255, 214, 110, 0.44)');
      aura.addColorStop(1, 'rgba(255, 214, 110, 0)');
      g.fillStyle = aura;
      g.beginPath();
      g.arc(cx, cy, 26 + pulse * 3, 0, Math.PI * 2);
      g.fill();
    }

    // 脚底软影
    g.fillStyle = 'rgba(0, 0, 0, 0.38)';
    g.beginPath();
    g.ellipse(cx, p.y + 14, 11.5, 4, 0, 0, Math.PI * 2);
    g.fill();

    // 朝向金色小指针
    g.save();
    g.translate(cx + fv[0] * 15.6, cy + fv[1] * 15.6);
    g.rotate(ang);
    g.fillStyle = '#ffd66b';
    g.beginPath();
    g.moveTo(4.6, 0);
    g.lineTo(-2.4, -3.8);
    g.lineTo(-2.4, 3.8);
    g.closePath();
    g.fill();
    g.restore();

    // 青瓷徽章外环
    g.save();
    g.shadowColor = carrying ? 'rgba(255, 216, 120, 0.85)' : 'rgba(90, 220, 195, 0.55)';
    g.shadowBlur = carrying ? 12 : 7;
    const ringGrad = g.createLinearGradient(cx - 13, cy - 13, cx + 13, cy + 13);
    ringGrad.addColorStop(0, carrying ? '#ffe7a2' : '#a9f4e5');
    ringGrad.addColorStop(0.55, carrying ? '#e9b94c' : '#4dbba6');
    ringGrad.addColorStop(1, carrying ? '#b57a22' : '#1f6b5d');
    g.fillStyle = ringGrad;
    g.beginPath();
    g.arc(cx, cy, 13.6, 0, Math.PI * 2);
    g.fill();
    g.shadowColor = 'transparent';
    g.shadowBlur = 0;
    g.strokeStyle = '#f0fffa';
    g.lineWidth = 1.4;
    g.stroke();

    // 徽章内底
    g.fillStyle = '#fdf3dd';
    g.beginPath();
    g.arc(cx, cy, 10.5, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(31, 94, 83, 0.28)';
    g.lineWidth = 1;
    g.stroke();

    // 学子脸颊与五官
    g.fillStyle = '#f8dfbf';
    g.beginPath();
    g.arc(cx, cy + 0.7, 6.8, 0, Math.PI * 2);
    g.fill();

    // 鬓发与刘海
    g.fillStyle = '#263438';
    g.beginPath();
    g.arc(cx, cy + 0.1, 7.1, Math.PI * 1.03, Math.PI * 1.97);
    g.lineTo(cx + 5.6, cy - 0.6);
    g.quadraticCurveTo(cx, cy - 2.8, cx - 5.6, cy - 0.6);
    g.closePath();
    g.fill();

    // 青瓷方巾小帽
    rr(g, cx - 7.2, cy - 9.7, 14.4, 4.8, 2.1);
    g.fillStyle = '#3a9584';
    g.fill();
    g.strokeStyle = '#1b5a4f';
    g.lineWidth = 1;
    g.stroke();
    rr(g, cx - 2.4, cy - 11, 4.8, 2.4, 1);
    g.fillStyle = '#e8b84c';
    g.fill();

    // 帽穗
    g.strokeStyle = '#d9a43c';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(cx + 6.8, cy - 7.2);
    g.quadraticCurveTo(cx + 10.4, cy - 5.6, cx + 9.6, cy - 2);
    g.stroke();

    // 圆框眼镜 + 眼睛
    g.strokeStyle = '#31514b';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(cx - 2.8, cy + 1, 2.0, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(cx + 2.8, cy + 1, 2.0, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(cx - 0.8, cy + 1);
    g.lineTo(cx + 0.8, cy + 1);
    g.stroke();
    g.fillStyle = '#22302f';
    g.beginPath();
    g.arc(cx - 2.8, cy + 1.1, 0.82, 0, Math.PI * 2);
    g.arc(cx + 2.8, cy + 1.1, 0.82, 0, Math.PI * 2);
    g.fill();

    // 腮红与微笑
    g.fillStyle = 'rgba(236, 142, 128, 0.35)';
    g.beginPath();
    g.arc(cx - 4.8, cy + 3.6, 1.2, 0, Math.PI * 2);
    g.arc(cx + 4.8, cy + 3.6, 1.2, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#9a5c48';
    g.lineWidth = 0.9;
    g.beginPath();
    g.arc(cx, cy + 3.2, 1.6, 0.16 * Math.PI, 0.84 * Math.PI);
    g.stroke();

    // 青瓷学子长衫衣领
    g.fillStyle = '#1f6b5d';
    g.beginPath();
    g.moveTo(cx - 7.4, cy + 8.7);
    g.quadraticCurveTo(cx, cy + 5.4, cx + 7.4, cy + 8.7);
    g.quadraticCurveTo(cx + 5.4, cy + 11.6, cx, cy + 12);
    g.quadraticCurveTo(cx - 5.4, cy + 11.6, cx - 7.4, cy + 8.7);
    g.closePath();
    g.fill();
    g.strokeStyle = '#f7ecd6';
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(cx - 2.6, cy + 7.5);
    g.lineTo(cx, cy + 10.2);
    g.lineTo(cx + 2.6, cy + 7.5);
    g.stroke();

    // 已取书：金色发光书本悬浮在肩侧
    if (carrying) {
      const bx = cx + 12.5;
      const by = cy - 10.5 + Math.sin(clock * 4.5) * 1.8;
      g.save();
      g.translate(bx, by);
      g.rotate(-0.18 + Math.sin(clock * 3.2) * 0.06);
      g.shadowColor = '#ffd76b';
      g.shadowBlur = 11;
      rr(g, -6.6, -5, 13.2, 10, 2);
      g.fillStyle = '#f5c94f';
      g.fill();
      g.strokeStyle = '#a16a1a';
      g.lineWidth = 1;
      g.stroke();
      g.shadowColor = 'transparent';
      g.shadowBlur = 0;
      g.fillStyle = '#fff8e6';
      rr(g, -4.5, -3.5, 9.1, 7, 1);
      g.fill();
      g.strokeStyle = '#c18a25';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(-2.5, -4.6);
      g.lineTo(-2.5, 4.6);
      g.stroke();
      g.strokeStyle = 'rgba(161, 106, 26, 0.55)';
      g.beginPath();
      g.moveTo(-0.8, -1.7);
      g.lineTo(3.4, -1.7);
      g.moveTo(-0.8, 0.5);
      g.lineTo(3, 0.5);
      g.stroke();
      g.fillStyle = '#fffbe8';
      g.beginPath();
      g.arc(6, -6.6, 1.3 + pulse * 0.6, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    g.restore();
  }

  function drawPulseOutline(g, x, y, w, h, r, color, pulse) {
    g.save();
    g.strokeStyle = color;
    g.globalAlpha = 0.58 + pulse * 0.38;
    g.lineWidth = 2.2;
    g.shadowColor = color;
    g.shadowBlur = 8 + pulse * 7;
    rr(g, x, y, w, h, r);
    g.stroke();
    g.restore();
  }

  function drawHintBadge(g) {
    if (ended || !isHintActive()) return;
    const pulse = 0.5 + 0.5 * Math.sin(clock * 6);
    if (hintTarget === 'desk') {
      const x = GRID_X + DESK_C0 * TILE;
      const y = GRID_Y + DESK_R * TILE;
      const w = 2 * TILE;
      const h = TILE;
      drawPulseOutline(g, x + 0.5, y + 0.5, w - 1, h - 1, 8, '#ffd66b', pulse);
      drawPill(g, DESK_CENTER.x, y - 11, '交书目标 · 借阅台', {
        border: '#ffd66b',
        color: '#ffe7a3',
        pointerDown: true,
        pointerColor: '#ffd66b',
        font: `700 10px ${FONT_SANS}`,
      });
      return;
    }
    const zone = ZONE_BY_KEY.get(hintTarget);
    if (!zone) return;
    const rect = zonePxRect(zone);
    drawPulseOutline(g, rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1, 7, '#ffd66b', pulse);
    drawPill(g, rect.x + rect.w / 2, rect.y - 11, `提示目标：${zone.label}（${zone.where}）`, {
      border: '#ffd66b',
      color: '#ffe7a3',
      pointerDown: true,
      pointerColor: '#ffd66b',
      font: `700 10px ${FONT_SANS}`,
    });
  }

  function drawAdjacentPrompt(g) {
    if (ended || carrying || player.moving || isHintActive()) return;
    const zoneKey = pickAdjacentZone(player.tc, player.tr);
    if (!zoneKey) return;
    const zone = ZONE_BY_KEY.get(zoneKey);
    if (!zone) return;
    const rect = zonePxRect(zone);
    const pulse = 0.5 + 0.5 * Math.sin(clock * 5);
    drawPulseOutline(g, rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1, 7, '#8fe9d6', pulse);
    drawPill(g, rect.x + rect.w / 2, rect.y - 11, '[空格] 取书', {
      bg: 'rgba(12, 26, 23, 0.95)',
      border: '#7fe6d0',
      color: '#d8fff6',
      pointerDown: true,
      pointerColor: '#7fe6d0',
      font: `700 10px ${FONT_SANS}`,
    });
  }

  function drawDeskCallout(g) {
    if (ended || !carrying || isHintActive()) return;
    const y = GRID_Y + DESK_R * TILE;
    drawPill(g, DESK_CENTER.x, y - 11, '交书 +5s', {
      border: '#ffd66b',
      color: '#ffe7a3',
      pointerDown: true,
      pointerColor: '#ffd66b',
      font: `700 10px ${FONT_SANS}`,
    });
  }

  function drawStartPill(g) {
    if (started || ended) return;
    drawPill(g, VIEW_W / 2, VIEW_H - 9, '点击地砖自动寻路 · 靠近书架按 [空格] 取书', {
      bg: 'rgba(12, 24, 21, 0.93)',
      border: 'rgba(232, 196, 109, 0.72)',
      color: '#ffe8b0',
      height: 16,
      padX: 9,
      font: `700 9.5px ${FONT_SANS}`,
    });
  }

  function drawResultOverlay(g) {
    if (!resultData) return;
    const {
      rating,
      base,
      bonus,
      wrongPenalty,
      hintPenalty,
      remainSec,
      reason,
      found: resultFound,
      maxCombo: resultMaxCombo,
    } = resultData;

    g.save();
    g.fillStyle = 'rgba(14, 20, 18, 0.88)';
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    const glow = g.createRadialGradient(280, 62, 8, 280, 62, 140);
    glow.addColorStop(0, 'rgba(246, 205, 90, 0.14)');
    glow.addColorStop(1, 'rgba(246, 205, 90, 0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    rr(g, 80, 10, 400, 278, 14);
    g.fillStyle = 'rgba(22, 35, 32, 0.84)';
    g.fill();
    g.strokeStyle = 'rgba(232, 196, 109, 0.32)';
    g.lineWidth = 1.2;
    g.stroke();

    const badgeCol = rating.grade === 'S' ? '#f0be4a'
      : rating.grade === 'A' ? '#4ec9a8'
        : rating.grade === 'B' ? '#58a6c4'
          : '#d65a4e';
    g.shadowColor = badgeCol;
    g.shadowBlur = 18;
    g.fillStyle = badgeCol;
    g.beginPath();
    g.arc(280, 63, 29, 0, Math.PI * 2);
    g.fill();
    g.shadowColor = 'transparent';
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(280, 63, 25, 0, Math.PI * 2);
    g.stroke();
    g.font = `800 31px ${FONT_SANS}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#16201d';
    g.fillText(rating.grade, 280, 64.5);

    g.font = `800 20px ${FONT_SANS}`;
    g.fillStyle = '#f8f2e6';
    g.fillText(`${rating.label} · ${rating.score} 分`, 280, 114);

    g.strokeStyle = 'rgba(255, 255, 255, 0.11)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(124, 132);
    g.lineTo(436, 132);
    g.stroke();

    g.font = `700 13.5px ${FONT_SANS}`;
    g.fillStyle = '#e9dcc4';
    g.fillText(`送达 ${resultFound}/5 · 最大连击 ×${resultMaxCombo} · 剩余 ${remainSec}s`, 280, 153);

    g.font = `600 11.5px ${FONT_SANS}`;
    g.fillStyle = '#a9c9c0';
    g.fillText(`送达分 ${Math.round(base)} + 速度连击 ${Math.round(bonus)} − 错架 ${wrongPenalty} − 提示 ${hintPenalty}`, 280, 175);

    g.font = `600 11.5px ${FONT_SANS}`;
    g.fillStyle = reason === 'complete' ? '#8fe7d3' : '#f2b880';
    g.fillText(reason === 'complete' ? '五册借阅单全部准时送达！' : '时间到！本次借阅速递结束。', 280, 197);

    const b = RESULT_BTN;
    const btnGrad = g.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    btnGrad.addColorStop(0, '#f5d27a');
    btnGrad.addColorStop(1, '#dfa940');
    rr(g, b.x, b.y, b.w, b.h, 17);
    g.fillStyle = btnGrad;
    g.fill();
    g.strokeStyle = 'rgba(255, 246, 214, 0.8)';
    g.lineWidth = 1.2;
    g.stroke();
    g.fillStyle = '#33220a';
    g.font = `800 14px ${FONT_SANS}`;
    g.fillText('再来一局', b.x + b.w / 2, b.y + b.h / 2 + 0.6);

    g.font = `600 10.5px ${FONT_SANS}`;
    g.fillStyle = 'rgba(236, 228, 210, 0.74)';
    g.fillText('或点击右上角「再来一局」再次挑战', 280, 268);
    g.restore();
  }

  function draw() {
    const g = view.ctx;
    g.clearRect(0, 0, VIEW_W, VIEW_H);
    drawBackdrop(g);
    drawFloor(g);
    drawRunners(g);
    ZONES.forEach((zone, idx) => drawShelfZone(g, zone, idx));
    READING_DESKS.forEach((desk) => drawReadingDesk(g, desk));
    drawFrontDesk(g);
    drawPathHints(g);
    drawCart(g);
    drawPlayer(g);

    if (!ended) {
      drawHintBadge(g);
      drawAdjacentPrompt(g);
      drawDeskCallout(g);
      drawStartPill(g);
      particles.draw(g);
    } else {
      drawResultOverlay(g);
      particles.draw(g);
    }
  }

  // ---------- 主循环与生命周期 ----------
  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    update(dt);
    draw();
    if (!signal.aborted) rafId = requestAnimationFrame(tick);
  }

  const MOVE_KEY_MAP = {
    ArrowUp: [0, -1],
    KeyW: [0, -1],
    ArrowDown: [0, 1],
    KeyS: [0, 1],
    ArrowLeft: [-1, 0],
    KeyA: [-1, 0],
    ArrowRight: [1, 0],
    KeyD: [1, 0],
  };

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
    }
    if (ended) return;
    if (e.code === 'Space') {
      if (!e.repeat) primaryAction();
      return;
    }
    const mv = MOVE_KEY_MAP[e.code];
    if (!mv) return;
    if (e.repeat) return;
    ensureStarted();
    pressHeldDir(e.code, mv[0], mv[1]);
    path = [];
    pendingZone = null;
    player.dir = dirName(mv[0], mv[1]);
    bufferDirection(mv[0], mv[1]);
  }, { signal });

  window.addEventListener('keyup', (e) => {
    if (MOVE_KEY_MAP[e.code]) heldDirs.delete(e.code);
  }, { signal });

  window.addEventListener('blur', () => {
    heldDirs.clear();
    buffered = null;
    stopDpad();
  }, { signal });

  window.addEventListener('pointerup', () => {
    stopDpad();
  }, { signal });

  window.addEventListener('pointercancel', () => {
    stopDpad();
  }, { signal });

  view.canvas.addEventListener('pointerdown', (e) => {
    handleCanvasPointer(e);
  }, { signal });

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(rafId);
    stopDpad();
    heldDirs.clear();
  }, { once: true });

  syncGuide();
  syncControlState();
  syncHud(true);
  draw();
  rafId = requestAnimationFrame(tick);
}
