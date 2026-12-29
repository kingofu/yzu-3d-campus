// 共用 Canvas 2D 结构受力压测引擎：支持钢桁架桥（jyn_struct）与江南榫卯梁架（yzj_arch）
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
const DECK_Y = 216;
const TOP_Y = 132;
const WATER_Y = 264;
const MAX_BUDGET = 1200;
const MAX_SPAN = 136;
const EA_DECK = 36000;
const EA_BRACE = 32000;
const FAIL_STRAIN = 0.032;
const MAX_SAG_PX = 22;
const LOAD_FORCE = 420;

const NODE_LAYOUT = [
  // 下弦桥面节点 0..5（0 与 5 锚固支座）
  { x: 70, y: DECK_Y, fixed: true, deck: true },
  { x: 154, y: DECK_Y, fixed: false, deck: true },
  { x: 238, y: DECK_Y, fixed: false, deck: true },
  { x: 322, y: DECK_Y, fixed: false, deck: true },
  { x: 406, y: DECK_Y, fixed: false, deck: true },
  { x: 490, y: DECK_Y, fixed: true, deck: true },
  // 上弦节点 6..10
  { x: 112, y: TOP_Y, fixed: false, deck: false },
  { x: 196, y: TOP_Y, fixed: false, deck: false },
  { x: 280, y: TOP_Y, fixed: false, deck: false },
  { x: 364, y: TOP_Y, fixed: false, deck: false },
  { x: 448, y: TOP_Y, fixed: false, deck: false },
];

const DECK_PAIRS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]];
const STARTER_PAIRS = [[0, 6], [5, 10]];
const WARREN_REF_PAIRS = [
  [0, 6], [6, 1], [1, 7], [7, 2], [2, 8], [8, 3], [3, 9], [9, 4], [4, 10], [10, 5],
  [6, 7], [7, 8], [8, 9], [9, 10],
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function pairKey(a, b) {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function pairLength(a, b) {
  const na = NODE_LAYOUT[a];
  const nb = NODE_LAYOUT[b];
  return Math.hypot(nb.x - na.x, nb.y - na.y);
}

function barCost(a, b) {
  return Math.round(pairLength(a, b) * 0.65);
}

// 纯函数导出供离线力学自检校验
export function simulateTrussLoadStep(nodes, bars, cartX, substeps = 24) {
  const h = 0.012;
  const connected = new Set([0, 1, 2, 3, 4, 5]);
  for (const bar of bars) {
    if (bar.broken) continue;
    connected.add(bar.a);
    connected.add(bar.b);
  }
  let maxStress = 0;
  let maxSag = 0;
  let failedBar = null;

  for (let s = 0; s < substeps; s += 1) {
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      n.fx = 0;
      n.fy = (!n.fixed && connected.has(i)) ? 22 : 0;
    }

    // 车辆荷载线性分配至下方相邻两个桥面节点
    const segF = clamp((cartX - 70) / 84, 0, 4.999);
    const segIdx = Math.floor(segF);
    const t = segF - segIdx;
    const nL = nodes[segIdx];
    const nR = nodes[segIdx + 1];
    if (nL && !nL.fixed) nL.fy += LOAD_FORCE * (1 - t);
    if (nR && !nR.fixed) nR.fy += LOAD_FORCE * t;

    for (const bar of bars) {
      if (bar.broken) continue;
      const na = nodes[bar.a];
      const nb = nodes[bar.b];
      const dx = nb.x - na.x;
      const dy = nb.y - na.y;
      const len = Math.hypot(dx, dy) || 1e-4;
      const eps = (len - bar.restLen) / bar.restLen;
      bar.strain = eps;
      const ea = bar.isDeck ? EA_DECK : EA_BRACE;
      const force = ea * eps;
      const ux = dx / len;
      const uy = dy / len;
      na.fx += force * ux;
      na.fy += force * uy;
      nb.fx -= force * ux;
      nb.fy -= force * uy;
      const ratio = Math.abs(eps) / FAIL_STRAIN;
      if (ratio > maxStress) maxStress = ratio;
      if (Math.abs(eps) > FAIL_STRAIN && !failedBar) failedBar = bar;
    }

    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      if (n.fixed || !connected.has(i)) {
        n.x = n.rx;
        n.y = n.ry;
        n.vx = 0;
        n.vy = 0;
        continue;
      }
      n.vx = (n.vx + n.fx * h) * 0.86;
      n.vy = (n.vy + n.fy * h) * 0.86;
      n.x += n.vx * h;
      n.y += n.vy * h;
      if (n.deck) {
        const sag = n.y - DECK_Y;
        if (sag > maxSag) maxSag = sag;
      }
    }
    if (failedBar) break;
  }

  return { maxStress, maxSag, failedBar };
}

export function renderTrussBridge(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const isTimber = game.config?.theme === 'timber';
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'budget', label: '剩余预算', value: `¥${MAX_BUDGET}` },
      { id: 'bars', label: isTimber ? '木构件' : '腹杆数', value: '2' },
      { id: 'stress', label: '最大应力', value: '0%' },
      { id: 'state', label: '状态', value: '搭设中' },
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

  const testBtn = document.createElement('button');
  testBtn.type = 'button';
  testBtn.className = '互动主钮';
  testBtn.textContent = '通车压测 [空格]';

  const undoBtn = document.createElement('button');
  undoBtn.type = 'button';
  undoBtn.className = '小游戏次钮';
  undoBtn.textContent = '撤销构件';

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = '小游戏次钮';
  clearBtn.textContent = isTimber ? '清空梁架' : '清空腹杆';

  const refBtn = document.createElement('button');
  refBtn.type = 'button';
  refBtn.className = '小游戏次钮';
  refBtn.textContent = '力学参考 (-8分)';

  ctrlBar.append(testBtn, undoBtn, clearBtn, refBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  stageEl.appendChild(hintEl);

  // ---------- 状态 ----------
  let phase = 'build'; // build | test | failed | passed
  let nodes = [];
  let userBars = []; // [{ a, b, cost, starter }]
  let simBars = [];
  let selectedNode = -1;
  let hoverPos = null;
  let cartX = 70;
  let peakStress = 0;
  let peakSag = 0;
  let hintsUsed = 0;
  let refTimer = 0;
  let failPause = 0;
  let resultData = null;
  let rafId = 0;
  let lastTs = performance.now();

  const defaultHint = isTimber
    ? '点击两个节点连接榫卯木梁（再点已有杆件可拆除），构筑三角稳固梁架后按空格「通车压测」！'
    : '点击两个蓝点连接钢桁架腹杆（再点已有腹杆可拆除），拼出稳固三角形体系后按空格「通车压测」！';

  function spentBudget() {
    return userBars.reduce((acc, b) => acc + (b.starter ? 0 : b.cost), 0);
  }

  function resetNodes() {
    nodes = NODE_LAYOUT.map((n) => ({ ...n, rx: n.x, ry: n.y, vx: 0, vy: 0, fx: 0, fy: 0 }));
  }

  function rebuildSimBars() {
    simBars = [
      ...DECK_PAIRS.map(([a, b]) => ({ a, b, isDeck: true, restLen: pairLength(a, b), strain: 0, broken: false })),
      ...userBars.map((u) => ({ a: u.a, b: u.b, isDeck: false, restLen: pairLength(u.a, u.b), strain: 0, broken: false })),
    ];
  }

  function syncHud() {
    const rem = MAX_BUDGET - spentBudget();
    hud.setStat('budget', `¥${rem}`, rem < 120 ? 'warn' : '');
    hud.setStat('bars', String(userBars.length));
    const pct = Math.min(100, Math.round(peakStress * 100));
    hud.setStat('stress', `${pct}%`, pct >= 85 ? 'bad' : pct >= 55 ? 'warn' : pct > 0 ? 'good' : '');
    const stTxt = phase === 'build' ? '搭设中' : phase === 'test' ? '压测中' : phase === 'passed' ? '通过 ✓' : '屈服断裂';
    hud.setStat('state', stTxt, phase === 'passed' ? 'good' : phase === 'failed' ? 'bad' : '');
    testBtn.textContent = phase === 'build' ? '通车压测 [空格]' : '返回修改构件 [空格]';
    undoBtn.disabled = phase !== 'build' || userBars.every((b) => b.starter);
    clearBtn.disabled = phase !== 'build';
    refBtn.disabled = phase !== 'build';
  }

  function returnToBuild() {
    phase = 'build';
    cartX = 70;
    peakStress = 0;
    peakSag = 0;
    failPause = 0;
    resultData = null;
    resetNodes();
    rebuildSimBars();
    hintEl.textContent = defaultHint;
    syncHud();
  }

  function startLoadTest() {
    if (phase !== 'build') return;
    phase = 'test';
    selectedNode = -1;
    cartX = 70;
    peakStress = 0;
    peakSag = 0;
    failPause = 0;
    resetNodes();
    rebuildSimBars();
    playTone(360, 0.08, 'triangle', 0.06);
    hintEl.textContent = '荷载车匀速过桥中：观察构件红蓝应力变化（蓝=受压 · 红=受拉）…';
    syncHud();
  }

  function toggleBar(a, b) {
    if (a === b) return;
    const key = pairKey(a, b);
    if (DECK_PAIRS.some(([x, y]) => pairKey(x, y) === key)) return;
    const idx = userBars.findIndex((u) => pairKey(u.a, u.b) === key);
    if (idx >= 0) {
      userBars.splice(idx, 1);
      playTone(300, 0.06, 'sine', 0.05);
      rebuildSimBars();
      syncHud();
      return;
    }
    const len = pairLength(a, b);
    if (len > MAX_SPAN) {
      playFailTone();
      particles.emitText((NODE_LAYOUT[a].x + NODE_LAYOUT[b].x) / 2, (NODE_LAYOUT[a].y + NODE_LAYOUT[b].y) / 2, '跨距过长！请选择邻近节点', { color: '#ffb347', size: 12, life: 0.75 });
      return;
    }
    const cost = barCost(a, b);
    if (spentBudget() + cost > MAX_BUDGET) {
      playFailTone();
      triggerShake(shell, 3, 120);
      particles.emitText(W / 2, 110, '材料预算不足！可点旧杆件拆除返还', { color: '#ff8a8a', size: 12.5, life: 0.8 });
      return;
    }
    userBars.push({ a, b, cost, starter: false });
    playSnapSfx(true);
    rebuildSimBars();
    syncHud();
  }

  function stressColor(strain, isDeck) {
    const u = clamp(Math.abs(strain) / FAIL_STRAIN, 0, 1);
    if (phase === 'build' || u < 0.06) {
      if (isTimber) return isDeck ? '#8c5a32' : '#c68b59';
      return isDeck ? '#7f96a6' : '#94b8c8';
    }
    if (strain < 0) {
      // 受压：冷蓝渐变
      const r = Math.round(90 - u * 55);
      const g = Math.round(195 - u * 85);
      const b = Math.round(248);
      return `rgb(${r},${g},${b})`;
    }
    // 受拉：暖黄到报警红
    const r = Math.round(235 + u * 20);
    const g = Math.round(200 - u * 145);
    const b = Math.round(70 - u * 30);
    return `rgb(${r},${g},${b})`;
  }

  function update(dt) {
    particles.update(dt);
    if (refTimer > 0) refTimer = Math.max(0, refTimer - dt);

    if (phase === 'test') {
      cartX += 96 * dt;
      const res = simulateTrussLoadStep(nodes, simBars, cartX, 24);
      if (res.maxStress > peakStress) peakStress = res.maxStress;
      if (res.maxSag > peakSag) peakSag = res.maxSag;

      const overSag = res.maxSag > MAX_SAG_PX;
      if (res.failedBar || overSag) {
        const targetBar = res.failedBar || simBars.reduce((acc, b) => (!b.broken && Math.abs(b.strain) > Math.abs(acc?.strain || 0) ? b : acc), simBars[2]);
        if (targetBar) {
          targetBar.broken = true;
          const mx = (nodes[targetBar.a].x + nodes[targetBar.b].x) / 2;
          const my = (nodes[targetBar.a].y + nodes[targetBar.b].y) / 2;
          particles.emit(mx, my, { count: 22, color: '#ff6b6b', speed: 150, size: 4, life: 0.65, gravity: 240, shape: 'star' });
          particles.emitText(mx, my - 18, overSag ? '跨中挠度超限断裂！' : '构件应力超限屈服！', { color: '#ff7b7b', size: 14, life: 0.95 });
        }
        phase = 'failed';
        failPause = 0;
        playFailTone();
        triggerShake(shell, 5, 220);
        hintEl.textContent = '结构在荷载下失稳断裂！点击「返回修改构件 [空格]」保留已有构件继续加固三角形骨架。';
        syncHud();
        return;
      }

      if (cartX >= 490) {
        phase = 'passed';
        const spent = spentBudget();
        const rem = MAX_BUDGET - spent;
        const safetyPts = 55 * clamp(1 - peakStress * 0.72, 0.38, 1);
        const ecoPts = 45 * clamp(rem / 460, 0.42, 1);
        const rawScore = Math.round(clamp(safetyPts + ecoPts - hintsUsed * 8, 62, 100));
        const rating = computeRating(rawScore);
        resultData = { rating, spent, sagMm: (peakSag * 1.4).toFixed(1) };
        playSuccessChord();
        particles.emit(490, DECK_Y - 24, { count: 24, color: '#ffd166', speed: 140, size: 4.5, life: 0.7, gravity: 150, shape: 'star' });
        hintEl.textContent = `压测通过！获评「${rating.grade} 级 · ${rating.score} 分」，点右上角「再来一局」挑战更轻巧省料的骨架。`;
        syncHud();
        finish({
          score: rating.score,
          grade: rating.grade,
          note: `${isTimber ? '榫卯梁架承重评级' : '桁架桥压测评级'} ${rating.grade}（${rating.score}分）：峰值应力 ${Math.round(peakStress * 100)}%，耗材 ¥${spent}`,
        });
        return;
      }
      syncHud();
    } else if (phase === 'failed') {
      failPause += dt;
      simulateTrussLoadStep(nodes, simBars, cartX, 8);
    }
  }

  function render(nowSec) {
    const g = view.ctx;
    // 1) 背景与水岸
    const sky = g.createLinearGradient(0, 0, 0, WATER_Y);
    if (isTimber) {
      sky.addColorStop(0, '#1a1d1c');
      sky.addColorStop(1, '#2a302c');
    } else {
      sky.addColorStop(0, '#0e1b24');
      sky.addColorStop(1, '#1a2f3d');
    }
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    // 工程蓝图细网格
    g.strokeStyle = isTimber ? 'rgba(218, 188, 140, 0.055)' : 'rgba(120, 200, 235, 0.06)';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = 28; x < W; x += 42) { g.moveTo(x, 0); g.lineTo(x, WATER_Y); }
    for (let y = 28; y < WATER_Y; y += 42) { g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();

    // 运河水面
    const water = g.createLinearGradient(0, WATER_Y, 0, H);
    water.addColorStop(0, isTimber ? '#184244' : '#14384e');
    water.addColorStop(1, '#0c202c');
    g.fillStyle = water;
    g.fillRect(0, WATER_Y, W, H - WATER_Y);
    g.strokeStyle = 'rgba(160, 230, 240, 0.28)';
    g.beginPath();
    for (let x = 86; x < 474; x += 36) {
      const wx = x + Math.sin(nowSec * 2 + x * 0.05) * 6;
      g.moveTo(wx, WATER_Y + 14);
      g.lineTo(wx + 18, WATER_Y + 14);
    }
    g.stroke();

    // 左右桥墩/青石台基
    g.fillStyle = isTimber ? '#5d6562' : '#4a5a66';
    g.fillRect(0, DECK_Y - 2, 82, H - DECK_Y + 2);
    g.fillRect(478, DECK_Y - 2, 82, H - DECK_Y + 2);
    g.fillStyle = isTimber ? '#7a837e' : '#647987';
    g.fillRect(0, DECK_Y - 4, 84, 8);
    g.fillRect(476, DECK_Y - 4, 84, 8);

    // 左上应力图例
    g.save();
    g.fillStyle = 'rgba(8, 16, 22, 0.72)';
    g.beginPath();
    g.roundRect(12, 10, 148, 24, 6);
    g.fill();
    g.font = '700 10px "Noto Sans SC", sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = '#38bdf8';
    g.fillText('● 蓝=受压', 20, 22);
    g.fillStyle = '#f87171';
    g.fillText('● 红=受拉', 86, 22);
    g.restore();

    // 2) 力学参考虚线骨架（点参考按钮后淡金闪烁 4s）
    if (refTimer > 0 && phase === 'build') {
      g.save();
      g.globalAlpha = Math.min(0.65, refTimer * 0.35);
      g.strokeStyle = '#ffd166';
      g.lineWidth = 2;
      g.setLineDash([5, 5]);
      for (const [a, b] of WARREN_REF_PAIRS) {
        g.beginPath();
        g.moveTo(NODE_LAYOUT[a].x, NODE_LAYOUT[a].y);
        g.lineTo(NODE_LAYOUT[b].x, NODE_LAYOUT[b].y);
        g.stroke();
      }
      g.setLineDash([]);
      g.restore();
    }

    // 3) 构件连杆渲染
    for (const bar of simBars) {
      if (bar.broken) continue;
      const na = nodes[bar.a];
      const nb = nodes[bar.b];
      g.save();
      g.strokeStyle = stressColor(bar.strain, bar.isDeck);
      g.lineWidth = bar.isDeck ? 7 : 4.6;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(na.x, na.y);
      g.lineTo(nb.x, nb.y);
      g.stroke();
      g.restore();
    }

    // 搭设悬停虚线预览
    if (phase === 'build' && selectedNode >= 0 && hoverPos) {
      const sn = nodes[selectedNode];
      const dist = Math.hypot(hoverPos.x - sn.x, hoverPos.y - sn.y);
      g.save();
      g.strokeStyle = dist <= MAX_SPAN ? '#5eead4' : '#f87171';
      g.lineWidth = 2.2;
      g.setLineDash([6, 4]);
      g.beginPath();
      g.moveTo(sn.x, sn.y);
      g.lineTo(hoverPos.x, hoverPos.y);
      g.stroke();
      g.setLineDash([]);
      g.restore();
    }

    // 4) 结构节点铰链
    nodes.forEach((n, idx) => {
      const isSel = idx === selectedNode;
      g.save();
      if (isSel) {
        g.strokeStyle = '#ffd166';
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(n.x, n.y, 11 + Math.sin(nowSec * 6) * 1.5, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = n.fixed ? '#f59e0b' : isSel ? '#ffd166' : isTimber ? '#e6c298' : '#38bdf8';
      g.strokeStyle = '#0f172a';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(n.x, n.y, n.fixed ? 6.5 : 5.6, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    });

    // 5) 荷载试验车
    const segF = clamp((cartX - 70) / 84, 0, 4.999);
    const segIdx = Math.floor(segF);
    const t = segF - segIdx;
    const roadY = nodes[segIdx].y * (1 - t) + nodes[segIdx + 1].y * t;
    const slope = Math.atan2(nodes[segIdx + 1].y - nodes[segIdx].y, nodes[segIdx + 1].x - nodes[segIdx].x);

    g.save();
    g.translate(cartX, roadY - 5);
    g.rotate(slope);
    g.fillStyle = isTimber ? '#b45309' : '#f97316';
    g.beginPath();
    g.roundRect(-20, -24, 40, 17, 4);
    g.fill();
    g.fillStyle = isTimber ? '#fde68a' : '#bae6fd';
    g.fillRect(6, -21, 10, 8);
    g.fillStyle = '#0f172a';
    g.font = '800 8.5px "Noto Sans SC", sans-serif';
    g.textAlign = 'center';
    g.fillText(isTimber ? '石料' : '12t', -6, -13);
    g.fillStyle = '#1e293b';
    g.beginPath();
    g.arc(-12, -4, 5, 0, Math.PI * 2);
    g.arc(12, -4, 5, 0, Math.PI * 2);
    g.fill();
    g.restore();

    particles.draw(g);

    // 6) 压测通过总结遮罩
    if (phase === 'passed' && resultData) {
      const { rating, spent, sagMm } = resultData;
      const col = rating.grade === 'S' ? '#f0be4a' : rating.grade === 'A' ? '#4ec9a8' : '#58a6c4';
      g.save();
      g.fillStyle = 'rgba(10, 18, 24, 0.88)';
      g.fillRect(0, 0, W, H);
      g.fillStyle = col;
      g.beginPath();
      g.arc(W / 2, 74, 30, 0, Math.PI * 2);
      g.fill();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 30px "Noto Sans SC", sans-serif';
      g.fillStyle = '#0d171f';
      g.fillText(rating.grade, W / 2, 76);
      g.font = '700 18px "Noto Sans SC", sans-serif';
      g.fillStyle = '#f5f0e2';
      g.fillText(`${isTimber ? '榫卯梁架' : '桁架桥'}压测 · ${rating.label} ${rating.score} 分`, W / 2, 128);
      g.font = '600 13px "Noto Sans SC", sans-serif';
      g.fillStyle = '#b4d6cb';
      g.fillText(`峰值应力 ${Math.round(peakStress * 100)}%　耗材 ¥${spent}　跨中挠度 ${sagMm} mm`, W / 2, 162);
      g.font = '700 12.5px "Noto Sans SC", sans-serif';
      g.fillStyle = '#f6d57a';
      g.fillText('点击右上角「再来一局」挑战更轻量化设计', W / 2, 210);
      g.restore();
    }
  }

  // ---------- 交互 ----------
  function findNodeNear(lx, ly) {
    let best = -1;
    let bestD = 18;
    nodes.forEach((n, idx) => {
      const d = Math.hypot(lx - n.x, ly - n.y);
      if (d < bestD) { bestD = d; best = idx; }
    });
    return best;
  }

  function findUserBarNear(lx, ly) {
    for (let i = userBars.length - 1; i >= 0; i -= 1) {
      const u = userBars[i];
      const na = NODE_LAYOUT[u.a];
      const nb = NODE_LAYOUT[u.b];
      const dx = nb.x - na.x;
      const dy = nb.y - na.y;
      const len2 = dx * dx + dy * dy || 1;
      const t = clamp(((lx - na.x) * dx + (ly - na.y) * dy) / len2, 0.12, 0.88);
      const px = na.x + t * dx;
      const py = na.y + t * dy;
      if (Math.hypot(lx - px, ly - py) <= 9) return i;
    }
    return -1;
  }

  view.canvas.addEventListener('pointermove', (e) => {
    if (phase !== 'build') return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    hoverPos = { x: lx, y: ly };
  }, { signal });

  view.canvas.addEventListener('pointerleave', () => {
    hoverPos = null;
  }, { signal });

  view.canvas.addEventListener('pointerdown', (e) => {
    if (phase !== 'build') return;
    e.preventDefault();
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    const hitNode = findNodeNear(lx, ly);
    if (hitNode >= 0) {
      if (selectedNode < 0) {
        selectedNode = hitNode;
        playTone(520, 0.05, 'sine', 0.045);
      } else if (selectedNode === hitNode) {
        selectedNode = -1;
      } else {
        toggleBar(selectedNode, hitNode);
        selectedNode = hitNode;
      }
      return;
    }
    selectedNode = -1;
    const hitBar = findUserBarNear(lx, ly);
    if (hitBar >= 0) {
      userBars.splice(hitBar, 1);
      playTone(300, 0.06, 'sine', 0.05);
      rebuildSimBars();
      syncHud();
    }
  }, { signal });

  testBtn.addEventListener('click', () => {
    if (phase === 'build') startLoadTest();
    else returnToBuild();
  }, { signal });

  undoBtn.addEventListener('click', () => {
    if (phase !== 'build') return;
    for (let i = userBars.length - 1; i >= 0; i -= 1) {
      if (!userBars[i].starter) {
        userBars.splice(i, 1);
        playTone(300, 0.06, 'sine', 0.05);
        rebuildSimBars();
        syncHud();
        return;
      }
    }
  }, { signal });

  clearBtn.addEventListener('click', () => {
    if (phase !== 'build') return;
    userBars = STARTER_PAIRS.map(([a, b]) => ({ a, b, cost: 0, starter: true }));
    selectedNode = -1;
    rebuildSimBars();
    syncHud();
  }, { signal });

  refBtn.addEventListener('click', () => {
    if (phase !== 'build') return;
    if (refTimer <= 0) hintsUsed += 1;
    refTimer = 4.2;
    playTone(580, 0.08, 'sine', 0.05);
    hintEl.textContent = '已亮起 4 秒金线 Warren 三角桁架参考骨架：按节点依次连成连续三角形与顶弦即可稳过！';
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      if (phase === 'build') startLoadTest();
      else returnToBuild();
    }
  }, { signal });

  function restart() {
    userBars = STARTER_PAIRS.map(([a, b]) => ({ a, b, cost: 0, starter: true }));
    selectedNode = -1;
    hintsUsed = 0;
    refTimer = 0;
    particles.clear();
    returnToBuild();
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
    particles.clear();
  }, { once: true });

  restart();
  rafId = requestAnimationFrame(tick);
}
