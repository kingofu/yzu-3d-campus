// 扬子津 · 旅游烹饪学院旗舰玩法：《淮扬颠勺·扬州炒饭》（45s 实时锅温/按序下料/抛翻物理/金裹银评级）
import {
  computeRating,
  createArcadeHud,
  createHiDpiCanvas,
  createParticleSystem,
  playFailTone,
  playSizzleSfx,
  playSuccessChord,
  playWokTossSfx,
  triggerShake,
} from './core.js';

const GAME_DURATION = 45;
const WOK_CX = 280;
const WOK_CY = 192;
const WOK_RX = 132;
const WOK_RY = 46;

const HEAT_MODES = [
  { id: 'small', key: '1', label: '小火', target: 135, flame: 0.48, color: '#4da6e8' },
  { id: 'medium', key: '2', label: '中火', target: 185, flame: 0.78, color: '#f0b84c' },
  { id: 'high', key: '3', label: '大火', target: 238, flame: 1.08, color: '#ee5c3a' },
];

const AUTH_ORDER = ['egg', 'rice', 'shrimp', 'scallion'];
const INGREDIENTS = [
  { id: 'egg', label: '草鸡蛋', auth: true, color: '#f4c842', count: 10 },
  { id: 'rice', label: '隔夜籼米饭', auth: true, color: '#f6f2e8', count: 18 },
  { id: 'shrimp', label: '虾仁火腿丁', auth: true, color: '#eb8b84', count: 9 },
  { id: 'scallion', label: '翠绿香葱碎', auth: true, color: '#4bb264', count: 9 },
  { id: 'sugar', label: '白砂糖', auth: false, color: '#e6e8f2' },
  { id: 'vinegar', label: '老陈醋', auth: false, color: '#6b4560' },
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerpHex(hexA, hexB, t) {
  const f = clamp(t, 0, 1);
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * f);
  const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * f);
  const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * f);
  return `rgb(${r}, ${g}, ${bl})`;
}

export function renderFriedRice(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'time', label: '倒计时', value: `${GAME_DURATION}s` },
      { id: 'temp', label: '锅温', value: '120°C' },
      { id: 'even', label: '金裹银', value: '0%' },
      { id: 'combo', label: '连击', value: '0' },
    ],
    bestRecord,
    onRestart: () => restart(),
    signal,
  });

  const shell = document.createElement('div');
  shell.className = '旗舰画布壳';
  const view = createHiDpiCanvas(560, 340, '旗舰画布');
  shell.appendChild(view.canvas);
  stageEl.appendChild(shell);

  const ingBar = document.createElement('div');
  ingBar.className = '旗舰食材栏';
  const ingButtons = new Map();

  for (const ing of INGREDIENTS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = '小游戏芯片钮';
    btn.dataset.id = ing.id;
    btn.textContent = ing.label;
    btn.addEventListener('click', () => addIngredient(ing), { signal });
    ingBar.appendChild(btn);
    ingButtons.set(ing.id, btn);
  }
  stageEl.appendChild(ingBar);

  const ctrlBar = document.createElement('div');
  ctrlBar.className = '旗舰控制栏';
  const heatBtns = new Map();
  for (const h of HEAT_MODES) {
    const hb = document.createElement('button');
    hb.type = 'button';
    hb.className = `小游戏标签钮${h.id === 'medium' ? ' 激活' : ''}`;
    hb.textContent = `${h.key} ${h.label}`;
    hb.addEventListener('click', () => setHeat(h.id), { signal });
    ctrlBar.appendChild(hb);
    heatBtns.set(h.id, hb);
  }
  const tossBtn = document.createElement('button');
  tossBtn.type = 'button';
  tossBtn.className = '互动主钮';
  tossBtn.textContent = '颠勺抛翻 [空格]';
  tossBtn.addEventListener('click', () => doToss(), { signal });

  const serveBtn = document.createElement('button');
  serveBtn.type = 'button';
  serveBtn.className = '小游戏次钮';
  serveBtn.textContent = '出锅装盘 [Enter]';
  serveBtn.disabled = true;
  serveBtn.addEventListener('click', () => serveDish(), { signal });

  ctrlBar.append(tossBtn, serveBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  hintEl.textContent = '口诀：蛋 → 饭 → 虾仁火腿 → 葱花，中火控温 165~205°C 颠勺连击出「金裹银」';
  stageEl.appendChild(hintEl);

  // ---------- 游戏状态 ----------
  let started = false;
  let ended = false;
  let timeLeft = GAME_DURATION;
  let temp = 120;
  let heatId = 'medium';
  let evenness = 0;
  let cookProgress = 0;
  let burn = 0;
  let combo = 0;
  let maxCombo = 0;
  let trapCount = 0;
  let addedOrder = [];
  let addedSet = new Set();
  let foods = [];
  let wokTilt = 0;
  let wokLift = 0;
  let wokTiltVel = 0;
  let sizzleAcc = 0;
  let lastTs = performance.now();
  let clock = 0;
  let resultData = null;
  let rafId = 0;

  function ensureStarted() {
    if (!started && !ended) {
      started = true;
    }
  }

  function setHeat(id) {
    if (ended) return;
    ensureStarted();
    heatId = id;
    for (const [hid, btn] of heatBtns.entries()) {
      btn.classList.toggle('激活', hid === id);
    }
    const mode = HEAT_MODES.find((m) => m.id === id);
    particles.emitText(WOK_CX, 286, `切换${mode?.label || ''}`, { color: mode?.color || '#ffd866', size: 13, life: 0.55, vy: -26 });
  }

  function spawnFoodParticles(ing) {
    const baseCount = ing.count || 8;
    for (let i = 0; i < baseCount; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 0.72;
      foods.push({
        kind: ing.id,
        x: Math.cos(a) * WOK_RX * r * 0.78,
        y: Math.sin(a) * WOK_RY * r * 0.68,
        z: 36 + Math.random() * 28,
        vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 16,
        vz: -20 - Math.random() * 35,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 6,
        size: ing.id === 'rice' ? 4.2 + Math.random() * 1.4
          : ing.id === 'shrimp' ? 6.2 + Math.random() * 2.0
            : ing.id === 'egg' ? 5.6 + Math.random() * 1.8
              : 4.0 + Math.random() * 1.2,
      });
    }
  }

  function addIngredient(ing) {
    if (ended || addedSet.has(ing.id)) return;
    ensureStarted();
    addedSet.add(ing.id);
    const btn = ingButtons.get(ing.id);
    if (btn) {
      btn.disabled = true;
      btn.classList.add(ing.auth ? '激活' : '错选');
    }

    if (!ing.auth) {
      trapCount += 1;
      combo = 0;
      playFailTone();
      triggerShake(shell, 6, 190);
      particles.emit(WOK_CX, WOK_CY - 8, {
        count: 14,
        color: '#8f5f87',
        speed: 72,
        size: 10,
        life: 0.75,
        gravity: -40,
        shape: 'steam',
      });
      particles.emitText(WOK_CX, WOK_CY - 38, `错料：${ing.label}！-15`, { color: '#ff8a8a', size: 15, life: 0.9 });
      if (btn) btn.textContent = `${ing.label} ×`;
      hintEl.textContent = `啊呀！「${ing.label}」不属于正宗淮扬扬州炒饭，风味扣 15 分。`;
      return;
    }

    addedOrder.push(ing.id);
    if (btn) btn.textContent = `${addedOrder.length}. ${ing.label} ✓`;
    spawnFoodParticles(ing);
    playSizzleSfx(clamp((temp - 100) / 140, 0.25, 1));
    particles.emit(WOK_CX, WOK_CY - 6, {
      count: 10,
      color: ing.color,
      speed: 85,
      size: 4.5,
      life: 0.5,
      gravity: 160,
    });
    const isExactNext = addedOrder[addedOrder.length - 1] === AUTH_ORDER[addedOrder.length - 1];
    particles.emitText(
      WOK_CX,
      WOK_CY - 40,
      isExactNext ? `下料：${ing.label} ✓` : `下料：${ing.label}`,
      { color: isExactNext ? '#ffd866' : '#d8ebe6', size: 14, life: 0.72 }
    );
    if (addedOrder.length === AUTH_ORDER.length && cookProgress >= 60) {
      serveBtn.disabled = false;
      serveBtn.classList.add('就绪高亮');
    }
  }

  function doToss() {
    if (ended) return;
    ensureStarted();
    playWokTossSfx();
    wokTiltVel = -7.8;
    wokLift = -14;

    const inSweetZone = temp >= 165 && temp <= 205;
    if (foods.length > 0) {
      playSizzleSfx(inSweetZone ? 0.85 : 0.45);
      for (const f of foods) {
        f.vz = 138 + Math.random() * 92;
        f.vx += (Math.random() - 0.5) * 84 - 20;
        f.vy += (Math.random() - 0.5) * 24;
        f.vrot = (Math.random() - 0.5) * 14;
      }
      const boost = inSweetZone ? 14 : temp >= 145 ? 9 : 4;
      const beforeEven = Math.round(evenness);
      evenness = clamp(evenness + boost, 0, 100);
      cookProgress = clamp(cookProgress + (inSweetZone ? 6 : 3), 0, 100);
      burn = clamp(burn - 18, 0, 100);

      if (inSweetZone) {
        combo += 1;
        maxCombo = Math.max(maxCombo, combo);
        particles.emit(WOK_CX, WOK_CY - 22, {
          count: 14,
          color: '#f5cb54',
          speed: 112,
          spread: Math.PI * 0.85,
          angle: -Math.PI / 2,
          size: 4.5,
          life: 0.5,
          gravity: 135,
          shape: 'star',
        });
        particles.emitText(WOK_CX + 132, 112, `火候刚好! ×${combo}`, { color: '#ffd866', size: 15, life: 0.58, vy: -22 });
      } else {
        combo = 0;
        const gain = Math.round(evenness) - beforeEven;
        particles.emitText(WOK_CX + 132, 112, temp < 165 ? `锅温偏低 +${gain}%` : `火太猛防糊!`, {
          color: temp < 165 ? '#9cd3ff' : '#ff9a76',
          size: 13.5,
          life: 0.52,
          vy: -20,
        });
      }
      particles.emit(WOK_CX, WOK_CY - 12, {
        count: 6,
        color: '#ece6da',
        speed: 48,
        spread: Math.PI * 0.7,
        angle: -Math.PI / 2,
        size: 11,
        life: 0.7,
        gravity: -42,
        shape: 'steam',
      });
    } else {
      particles.emitText(WOK_CX, WOK_CY - 48, '空锅热身！快下料', { color: '#d8ebe6', size: 14, life: 0.6 });
    }
    triggerShake(shell, inSweetZone ? 3 : 2, 100);
  }

  function computeOrderScore() {
    // 计算 4 项正宗食材的相对顺序正确对数（共 6 对，满分 15）
    const posMap = {};
    addedOrder.forEach((id, idx) => { posMap[id] = idx; });
    let goodPairs = 0;
    for (let i = 0; i < AUTH_ORDER.length; i += 1) {
      for (let j = i + 1; j < AUTH_ORDER.length; j += 1) {
        const a = AUTH_ORDER[i];
        const b = AUTH_ORDER[j];
        if (posMap[a] !== undefined && posMap[b] !== undefined && posMap[a] < posMap[b]) {
          goodPairs += 1;
        }
      }
    }
    return Math.round((goodPairs / 6) * 15);
  }

  function serveDish() {
    if (ended) return;
    ended = true;
    tossBtn.disabled = true;
    serveBtn.disabled = true;
    serveBtn.classList.remove('就绪高亮');
    for (const btn of ingButtons.values()) btn.disabled = true;
    for (const hb of heatBtns.values()) hb.disabled = true;
    particles.clear();

    const authScore = (addedOrder.length / AUTH_ORDER.length) * 30;
    const orderScore = computeOrderScore();
    const cookScore = clamp(cookProgress / 92, 0, 1) * 18 + (evenness / 100) * 17;
    const comboScore = Math.min(20, maxCombo * 3.6 + 6);
    const burnPenalty = Math.max(0, burn - 25) * 0.28;
    const raw = authScore + orderScore + cookScore + (comboScore - burnPenalty) - trapCount * 15;
    const rating = computeRating(raw);

    resultData = {
      rating,
      authScore: Math.round(authScore),
      orderScore,
      cookScore: Math.round(cookScore),
      comboScore: Math.round(Math.max(0, comboScore - burnPenalty)),
      trapPenalty: trapCount * 15,
    };

    if (rating.passed) {
      playSuccessChord();
      particles.emit(WOK_CX, 150, {
        count: 28,
        color: '#ffd866',
        speed: 145,
        size: 5,
        life: 0.9,
        gravity: 110,
        shape: 'star',
      });
      finish({
        score: rating.score,
        grade: rating.grade,
        note: `出品评级 ${rating.grade}（${rating.score}分）：金裹银 ${Math.round(evenness)}% · 最大连击 ×${maxCombo}`,
      });
    } else {
      playFailTone();
      hintEl.textContent = '这次差一点火候或漏了主料，点击「再来一局」冲击金裹银 S 级！';
    }
  }

  function restart() {
    started = false;
    ended = false;
    timeLeft = GAME_DURATION;
    temp = 120;
    heatId = 'medium';
    evenness = 0;
    cookProgress = 0;
    burn = 0;
    combo = 0;
    maxCombo = 0;
    trapCount = 0;
    addedOrder = [];
    addedSet = new Set();
    foods = [];
    wokTilt = 0;
    wokLift = 0;
    wokTiltVel = 0;
    resultData = null;
    particles.clear();
    tossBtn.disabled = false;
    serveBtn.disabled = true;
    serveBtn.classList.remove('就绪高亮');
    for (const [hid, btn] of heatBtns.entries()) {
      btn.disabled = false;
      btn.classList.toggle('激活', hid === 'medium');
    }
    for (const ing of INGREDIENTS) {
      const btn = ingButtons.get(ing.id);
      if (btn) {
        btn.disabled = false;
        btn.classList.remove('激活', '错选');
        btn.textContent = ing.label;
      }
    }
    hintEl.textContent = '口诀：蛋 → 饭 → 虾仁火腿 → 葱花，中火控温 165~205°C 颠勺连击出「金裹银」';
    syncHud();
    resetRun?.();
  }

  function syncHud() {
    hud.setStat('time', `${Math.ceil(timeLeft)}s`, timeLeft <= 10 ? 'bad' : '');
    const tTone = temp >= 165 && temp <= 205 ? 'good' : temp > 205 ? 'bad' : 'warn';
    hud.setStat('temp', `${Math.round(temp)}°C`, tTone);
    hud.setStat('even', `${Math.round(evenness)}%`, evenness >= 80 ? 'good' : '');
    hud.setStat('combo', `${combo}`, combo >= 3 ? 'good' : '');
  }

  function update(dt) {
    clock += dt;
    particles.update(dt);

    // 锅体回弹物理
    const k = 42;
    const damp = 8.5;
    wokTiltVel += (-wokTilt * k - wokTiltVel * damp) * dt;
    wokTilt += wokTiltVel * dt;
    wokLift += (0 - wokLift) * Math.min(1, dt * 11);

    if (started && !ended) {
      timeLeft = Math.max(0, timeLeft - dt);
      const heat = HEAT_MODES.find((h) => h.id === heatId) || HEAT_MODES[1];
      temp += (heat.target - temp) * Math.min(1, dt * 0.58);

      const hasEgg = addedSet.has('egg');
      const hasRice = addedSet.has('rice');
      if (hasEgg && hasRice && temp >= 150) {
        const rate = temp <= 208 ? 4.6 : 6.0;
        cookProgress = clamp(cookProgress + rate * dt, 0, 100);
        evenness = clamp(evenness + 0.65 * dt, 0, 100);
      }

      if (foods.length > 0 && temp > 196) {
        const burnRate = temp > 218 ? 9.2 : 3.2;
        burn = clamp(burn + burnRate * dt, 0, 100);
      } else if (burn > 0) {
        burn = clamp(burn - 1.2 * dt, 0, 100);
      }

      if (addedOrder.length === AUTH_ORDER.length && cookProgress >= 60 && serveBtn.disabled) {
        serveBtn.disabled = false;
        serveBtn.classList.add('就绪高亮');
        particles.emitText(WOK_CX, 110, '火候到位，可随时出锅！', { color: '#78e6c6', size: 14, life: 1.1 });
      }

      sizzleAcc += dt;
      if (foods.length > 0 && sizzleAcc > (temp > 205 ? 0.25 : 0.48)) {
        sizzleAcc = 0;
        particles.emit(WOK_CX + (Math.random() - 0.5) * 90, WOK_CY - 8, {
          count: 1,
          color: burn > 55 ? '#6e584e' : '#ece7dc',
          speed: 22,
          angle: -Math.PI / 2,
          spread: 0.6,
          size: burn > 55 ? 10 : 7,
          life: 0.9,
          gravity: -28,
          shape: 'steam',
        });
      }

      if (timeLeft <= 0) {
        serveDish();
      }
    }

    // 锅内食材抛翻物理
    for (const f of foods) {
      if (f.z > 0 || f.vz > 0) {
        f.vz -= 640 * dt;
        f.z += f.vz * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.rot += f.vrot * dt;
        if (f.z <= 0) {
          f.z = 0;
          f.vz = f.vz < -85 ? -f.vz * 0.22 : 0;
          f.vx *= 0.42;
          f.vy *= 0.42;
          f.vrot *= 0.4;
        } else if (f.z > 96) {
          // 限制抛翻粒子最高高度，避免越界遮挡顶部火候条
          f.z = 96;
          f.vz = Math.min(0, f.vz * -0.15);
        }
        // 锅壁水平约束
        const d = Math.hypot(f.x / (WOK_RX * 0.78), f.y / (WOK_RY * 0.72));
        if (d > 1) {
          f.x /= d;
          f.y /= d;
          f.vx *= -0.45;
          f.vy *= -0.45;
        }
      }
    }

    syncHud();
  }

  function drawGauge(g) {
    // 顶部锅温甜区仪表条（标题置顶独立分区，消除与指针三角碰撞）
    const gx = 92;
    const gy = 30;
    const gw = 376;
    const gh = 14;
    g.save();
    g.fillStyle = 'rgba(10, 12, 14, 0.62)';
    g.beginPath();
    g.roundRect(gx - 2, gy - 2, gw + 4, gh + 4, 9);
    g.fill();

    const grad = g.createLinearGradient(gx, 0, gx + gw, 0);
    grad.addColorStop(0, '#3e84c9');
    grad.addColorStop(0.50, '#58b3d4');
    grad.addColorStop(0.52, '#e6b84c');
    grad.addColorStop(0.73, '#f0a630');
    grad.addColorStop(0.76, '#e04f38');
    grad.addColorStop(1, '#a92820');
    g.fillStyle = grad;
    g.beginPath();
    g.roundRect(gx, gy, gw, gh, 7);
    g.fill();

    // 甜区框线（165..205°C 对应 80..250°C 的 50%..73.5%）
    const z0 = gx + ((165 - 80) / 170) * gw;
    const z1 = gx + ((205 - 80) / 170) * gw;
    g.strokeStyle = '#fff5cf';
    g.lineWidth = 2;
    g.strokeRect(z0, gy - 2, z1 - z0, gh + 4);

    // 当前温度指针（置于槽底）
    const px = gx + clamp((temp - 80) / 170, 0, 1) * gw;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(px, gy + gh + 4);
    g.lineTo(px - 6, gy + gh + 12);
    g.lineTo(px + 6, gy + gh + 12);
    g.closePath();
    g.fill();

    g.font = '700 11px "Noto Sans SC", sans-serif';
    g.fillStyle = '#f2ede4';
    g.textAlign = 'right';
    g.fillText('火候', gx - 10, gy + 11);
    g.textAlign = 'left';
    g.fillText(`熟度 ${Math.round(cookProgress)}%`, gx + gw + 10, gy + 11);
    g.textAlign = 'center';
    g.font = '700 10.5px "Noto Sans SC", sans-serif';
    g.fillStyle = 'rgba(255,244,204,0.95)';
    g.fillText('黄金甜区 165~205°C', (z0 + z1) * 0.5, gy - 10);

    // 右下角焦糊条
    if (burn > 4) {
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.beginPath();
      g.roundRect(436, 298, 108, 12, 6);
      g.fill();
      g.fillStyle = burn > 60 ? '#e04236' : '#d98f28';
      g.beginPath();
      g.roundRect(438, 300, clamp(burn / 100, 0, 1) * 104, 8, 4);
      g.fill();
      g.font = '700 10px "Noto Sans SC", sans-serif';
      g.fillStyle = '#ffded8';
      g.textAlign = 'right';
      g.fillText(`防糊 ${Math.round(burn)}%`, 430, 308);
    }
    g.restore();
  }

  function drawBurnerAndWok(g) {
    const heat = HEAT_MODES.find((h) => h.id === heatId) || HEAT_MODES[1];
    // 炉架
    g.save();
    g.fillStyle = '#1b1a1c';
    g.beginPath();
    g.ellipse(WOK_CX, 266, 108, 22, 0, 0, Math.PI * 2);
    g.fill();

    // 动态燃气火苗环
    const numFlames = 14;
    for (let i = 0; i < numFlames; i += 1) {
      const a = (i / numFlames) * Math.PI * 2;
      const fx = WOK_CX + Math.cos(a) * 86;
      const fy = 262 + Math.sin(a) * 15;
      const sway = Math.sin(clock * 14 + i * 1.9) * 3;
      const fh = (14 + Math.sin(clock * 18 + i) * 4) * heat.flame;
      g.fillStyle = heat.id === 'high' ? 'rgba(255,140,60,0.88)' : heat.id === 'medium' ? 'rgba(70,175,245,0.85)' : 'rgba(60,150,235,0.68)';
      g.beginPath();
      g.moveTo(fx - 6, fy);
      g.quadraticCurveTo(fx + sway, fy - fh, fx + 6, fy);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(215, 244, 255, 0.72)';
      g.beginPath();
      g.moveTo(fx - 3, fy);
      g.quadraticCurveTo(fx + sway * 0.5, fy - fh * 0.55, fx + 3, fy);
      g.closePath();
      g.fill();
    }
    g.restore();

    // 铁锅主体（跟随颠勺微倾）
    g.save();
    g.translate(WOK_CX, WOK_CY + wokLift);
    g.rotate(wokTilt * 0.04);

    // 手柄
    g.save();
    g.strokeStyle = '#6c4830';
    g.lineWidth = 14;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(WOK_RX - 6, 4);
    g.lineTo(WOK_RX + 68, -22);
    g.stroke();
    g.strokeStyle = '#8b5e3c';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(WOK_RX + 4, 0);
    g.lineTo(WOK_RX + 62, -21);
    g.stroke();
    g.restore();

    // 锅外底弧影
    const bodyGrad = g.createLinearGradient(-WOK_RX, -20, WOK_RX, 72);
    bodyGrad.addColorStop(0, '#2a2e33');
    bodyGrad.addColorStop(0.5, '#191c20');
    bodyGrad.addColorStop(1, '#393d42');
    g.fillStyle = bodyGrad;
    g.beginPath();
    g.moveTo(-WOK_RX, 0);
    g.quadraticCurveTo(0, 128, WOK_RX, 0);
    g.closePath();
    g.fill();

    // 锅内碗面
    const innerGrad = g.createRadialGradient(-20, -14, 16, 0, 0, WOK_RX);
    innerGrad.addColorStop(0, burn > 50 ? '#3a2b24' : '#403f3d');
    innerGrad.addColorStop(0.75, '#252629');
    innerGrad.addColorStop(1, '#121316');
    g.fillStyle = innerGrad;
    g.beginPath();
    g.ellipse(0, 0, WOK_RX, WOK_RY, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#646a72';
    g.lineWidth = 3;
    g.stroke();

    // 锅内颗粒感米饭铺底（替代单色平涂椭圆）
    if (addedSet.has('rice') || addedSet.has('egg')) {
      const coat = evenness / 100;
      const bedCol = burn > 55
        ? lerpHex('#b8893c', '#503425', (burn - 55) / 45)
        : addedSet.has('egg')
          ? lerpHex('#e8dfc5', '#e2b43e', 0.25 + coat * 0.65)
          : '#e5dfd0';
      g.save();
      g.beginPath();
      g.ellipse(0, 6, WOK_RX * 0.78, WOK_RY * 0.64, 0, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = bedCol;
      g.globalAlpha = 0.26 + Math.min(0.62, foods.length * 0.024);
      g.fillRect(-WOK_RX, -WOK_RY, WOK_RX * 2, WOK_RY * 2);
      g.globalAlpha = 0.55;
      for (let gi = 0; gi < 38; gi += 1) {
        const ang = gi * 2.39996;
        const rad = Math.sqrt((gi + 0.5) / 38) * 0.88;
        const gx = Math.cos(ang) * WOK_RX * 0.74 * rad;
        const gy = 6 + Math.sin(ang) * WOK_RY * 0.6 * rad;
        g.fillStyle = gi % 5 === 0 ? '#f6d260' : gi % 3 === 0 ? '#d8bd84' : '#fbf6e8';
        g.beginPath();
        g.ellipse(gx, gy, 3.6, 2.0, ang * 0.7, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }

    // 按 y+z 排序绘制食材粒子
    const sorted = [...foods].sort((a, b) => (a.y - b.y) || (a.z - b.z));
    for (const f of sorted) {
      const px = f.x;
      const py = f.y - f.z;
      g.save();
      g.translate(px, py);
      g.rotate(f.rot);
      const scale = 1 + Math.min(0.35, f.z * 0.0022);
      g.scale(scale, scale);
      if (f.kind === 'rice') {
        const rawCol = lerpHex('#f7f4ec', '#f3c140', (evenness / 100) * (addedSet.has('egg') ? 0.92 : 0.2));
        g.fillStyle = burn > 45 ? lerpHex(rawCol, '#4a3122', (burn - 45) / 55) : rawCol;
        g.beginPath();
        g.ellipse(0, 0, f.size * 1.1, f.size * 0.62, 0, 0, Math.PI * 2);
        g.fill();
      } else if (f.kind === 'egg') {
        g.fillStyle = burn > 55 ? lerpHex('#f4c842', '#704926', (burn - 55) / 45) : '#f6cd4f';
        g.beginPath();
        g.ellipse(0, 0, f.size * 1.15, f.size * 0.72, 0.3, 0, Math.PI * 2);
        g.fill();
      } else if (f.kind === 'shrimp') {
        g.fillStyle = '#eb847b';
        g.beginPath();
        g.roundRect(-f.size * 0.6, -f.size * 0.45, f.size * 1.2, f.size * 0.9, 3);
        g.fill();
      } else if (f.kind === 'scallion') {
        g.strokeStyle = '#47b85e';
        g.lineWidth = 2.6;
        g.beginPath();
        g.arc(0, 0, f.size * 0.65, 0, Math.PI * 2);
        g.stroke();
      }
      g.restore();
    }
    g.restore();
  }

  function drawResultOverlay(g) {
    if (!resultData) return;
    const { rating, authScore, orderScore, cookScore, comboScore, trapPenalty } = resultData;
    g.save();
    g.fillStyle = 'rgba(18, 14, 12, 0.88)';
    g.fillRect(0, 0, view.width, view.height);

    // 青瓷白瓷碗成品
    g.fillStyle = '#edf3f0';
    g.beginPath();
    g.ellipse(280, 118, 86, 30, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1f5e53';
    g.beginPath();
    g.ellipse(280, 124, 78, 22, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = rating.score >= 78 ? '#f2c44e' : '#c6a265';
    g.beginPath();
    g.ellipse(280, 110, 68, 26, 0, 0, Math.PI * 2);
    g.fill();
    // 有机打散米粒、虾仁丁与葱花点缀
    for (let i = 0; i < 28; i += 1) {
      const a = i * 2.39996 + 0.4;
      const r = Math.sqrt((i + 0.7) / 28) * 56;
      const bx = 280 + Math.cos(a) * r;
      const by = 109 + Math.sin(a) * r * 0.36;
      if (i % 6 === 0) {
        g.fillStyle = '#eb847b';
        g.fillRect(bx - 3, by - 2.4, 6, 4.8);
      } else if (i % 5 === 0) {
        g.strokeStyle = '#47b85e';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(bx, by, 2.7, 0, Math.PI * 2);
        g.stroke();
      } else {
        g.fillStyle = i % 2 === 0 ? '#fae6a8' : '#e6b842';
        g.beginPath();
        g.ellipse(bx, by, 3.6, 2.0, a * 0.6, 0, Math.PI * 2);
        g.fill();
      }
    }

    // 评级圆章
    const badgeCol = rating.grade === 'S' ? '#f0be4a' : rating.grade === 'A' ? '#4ec9a8' : rating.grade === 'B' ? '#58a6c4' : '#d65a4e';
    g.fillStyle = badgeCol;
    g.beginPath();
    g.arc(280, 186, 30, 0, Math.PI * 2);
    g.fill();
    g.font = '800 30px "Noto Sans SC", sans-serif';
    g.fillStyle = '#1c1814';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(rating.grade, 280, 187);

    g.font = '700 18px "Noto Sans SC", sans-serif';
    g.fillStyle = '#f8f2e6';
    g.fillText(`${rating.label} · ${rating.score} 分`, 280, 236);

    g.font = '600 12px "Noto Sans SC", sans-serif';
    g.fillStyle = '#d4cbc0';
    const trapTxt = trapPenalty > 0 ? `  扣分 -${trapPenalty}` : '';
    g.fillText(`食材 ${authScore}/30  ·  顺序 ${orderScore}/15  ·  火候 ${cookScore}/35  ·  连击 ${comboScore}/20${trapTxt}`, 280, 266);
    g.fillStyle = '#f6d57a';
    g.fillText('点击右上角「再来一局」可再次挑战更高评级', 280, 294);
    g.restore();
  }

  function render() {
    const g = view.ctx;
    const bg = g.createLinearGradient(0, 0, 0, view.height);
    bg.addColorStop(0, '#1e1814');
    bg.addColorStop(0.6, '#2d221b');
    bg.addColorStop(1, '#181412');
    g.fillStyle = bg;
    g.fillRect(0, 0, view.width, view.height);

    // 柔和暖光灶台背墙
    const glow = g.createRadialGradient(WOK_CX, 210, 20, WOK_CX, 210, 220);
    glow.addColorStop(0, temp > 205 ? 'rgba(235, 100, 50, 0.20)' : 'rgba(240, 190, 90, 0.14)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, view.width, view.height);

    drawGauge(g);
    drawBurnerAndWok(g);
    if (!ended) particles.draw(g);

    if (!started && !ended) {
      g.save();
      g.fillStyle = 'rgba(20, 16, 12, 0.44)';
      g.beginPath();
      g.roundRect(148, 294, 264, 28, 14);
      g.fill();
      g.font = '600 12px "Noto Sans SC", sans-serif';
      g.fillStyle = '#f6e4b8';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('点选食材下锅或按 [空格] 颠勺即可点火开炒', 280, 308);
      g.restore();
    } else if (!ended) {
      g.save();
      g.font = '600 11px "Noto Sans SC", sans-serif';
      g.fillStyle = 'rgba(242,235,222,0.75)';
      g.textAlign = 'left';
      g.fillText(`已入锅：${addedOrder.length}/4 主料`, 22, 314);
      g.restore();
    }

    drawResultOverlay(g);
    if (ended) particles.draw(g);
  }

  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    update(dt);
    render();
    rafId = requestAnimationFrame(tick);
  }

  view.canvas.addEventListener('pointerdown', (e) => {
    if (ended) return;
    const [lx, ly] = view.toLocal(e.clientX, e.clientY);
    if (Math.hypot((lx - WOK_CX) / WOK_RX, (ly - WOK_CY) / (WOK_RY + 44)) <= 1.15) {
      doToss();
    }
  }, { signal });

  window.addEventListener('keydown', (e) => {
    if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
    if (ended) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) doToss();
    } else if (e.code === 'Enter' && !serveBtn.disabled) {
      e.preventDefault();
      serveDish();
    } else if (e.key === '1') {
      setHeat('small');
    } else if (e.key === '2') {
      setHeat('medium');
    } else if (e.key === '3') {
      setHeat('high');
    }
  }, { signal });

  signal.addEventListener('abort', () => cancelAnimationFrame(rafId), { once: true });
  syncHud();
  render();
  rafId = requestAnimationFrame(tick);
}
