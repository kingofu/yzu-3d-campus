// 扬子津 · 体育学院交互玩法：《文体馆抛物线三分投篮》
import {
  computeRating,
  createArcadeHud,
  createHiDpiCanvas,
  createParticleSystem,
  playComboHitSfx,
  playFailTone,
  playSuccessChord,
  playSwishSfx,
  playTone,
  triggerShake,
} from './core.js';

const W = 560;
const H = 304;
const TOTAL_SHOTS = 5;
const FLOOR_Y = 266;
const GRAVITY = 520;
const BALL_R = 11;
const BOARD_X = 502;
const BOARD_TOP = 76;
const BOARD_BOT = 148;
const RIM_Y = 132;
const RIM_LEFT = 456;
const RIM_RIGHT = 498;
const MIN_SPEED = 370;
const MAX_SPEED = 685;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function renderBasketballArc(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;
  const particles = createParticleSystem();

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'shot', label: '回合', value: '1/5' },
      { id: 'made', label: '命中', value: '0/5' },
      { id: 'wind', label: '馆风', value: '0.0' },
      { id: 'score', label: '得分', value: '0' },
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

  const angDownBtn = document.createElement('button');
  angDownBtn.type = 'button';
  angDownBtn.className = '小游戏次钮';
  angDownBtn.textContent = '仰角 - [↓]';

  const angReadout = document.createElement('span');
  angReadout.className = '旗舰状态粒';
  angReadout.textContent = '52°';

  const angUpBtn = document.createElement('button');
  angUpBtn.type = 'button';
  angUpBtn.className = '小游戏次钮';
  angUpBtn.textContent = '仰角 + [↑]';

  const shootBtn = document.createElement('button');
  shootBtn.type = 'button';
  shootBtn.className = '互动主钮';
  shootBtn.textContent = '按住蓄力松手出手 [空格]';

  ctrlBar.append(angDownBtn, angReadout, angUpBtn, shootBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  hintEl.textContent = '画布拖拽直接瞄准松手投篮，或用 ↑/↓ 调仰角 + 按住空格蓄力松手出手！注意上方馆内风速。';
  stageEl.appendChild(hintEl);

  // ---------- 状态 ----------
  let shotIndex = 0;
  let made = 0;
  let swishes = 0;
  let streak = 0;
  let maxStreak = 0;
  let score = 0;
  let phase = 'aim'; // aim | charging | flying | done
  let angleDeg = 53;
  let power = 0.72;
  let chargeDir = 1;
  let windMs = 0;
  let windAcc = 0;
  let originX = 104;
  let originY = 222;
  let ball = { x: 104, y: 222, vx: 0, vy: 0, rot: 0, spin: 0 };
  let trail = [];
  let touchedRim = false;
  let touchedBoard = false;
  let shotScored = false;
  let flyTime = 0;
  let settleTimer = 0;
  let netSway = 0;
  let dragging = false;
  let resultData = null;
  let rafId = 0;
  let lastTs = performance.now();

  const SHOT_XS = [118, 96, 134, 84, 108];

  function setupShot(idx) {
    shotIndex = idx;
    phase = 'aim';
    originX = SHOT_XS[idx % SHOT_XS.length];
    originY = 222;
    windMs = idx === 0 ? 0 : Number(((Math.random() * 3.4 - 1.7)).toFixed(1));
    windAcc = windMs * 30;
    ball = { x: originX, y: originY, vx: 0, vy: 0, rot: 0, spin: 0 };
    trail = [];
    touchedRim = false;
    touchedBoard = false;
    shotScored = false;
    flyTime = 0;
    settleTimer = 0;
    dragging = false;
    chargeDir = 1;
    syncHud();
  }

  function syncHud() {
    hud.setStat('shot', `${Math.min(TOTAL_SHOTS, shotIndex + 1)}/${TOTAL_SHOTS}`);
    hud.setStat('made', `${made}/${TOTAL_SHOTS}`, made >= 3 ? 'good' : '');
    const windStr = Math.abs(windMs) < 0.05 ? '无风' : `${windMs > 0 ? '顺风 +' : '逆风 '}${windMs.toFixed(1)}`;
    hud.setStat('wind', windStr, Math.abs(windMs) >= 1.1 ? 'warn' : '');
    hud.setStat('score', String(score), score >= 78 ? 'good' : '');
    angReadout.textContent = `${Math.round(angleDeg)}°`;
  }

  function launchBall() {
    if (phase !== 'aim' && phase !== 'charging') return;
    phase = 'flying';
    dragging = false;
    const rad = (angleDeg * Math.PI) / 180;
    const spd = MIN_SPEED + clamp(power, 0.4, 1.0) * (MAX_SPEED - MIN_SPEED);
    ball.x = originX;
    ball.y = originY;
    ball.vx = Math.cos(rad) * spd;
    ball.vy = -Math.sin(rad) * spd;
    ball.spin = -7.5;
    trail = [];
    flyTime = 0;
    settleTimer = 0;
    playTone(320 + power * 180, 0.09, 'triangle', 0.06);
  }

  function finishRound() {
    phase = 'done';
    const finalScore = clamp(Math.round(score), 0, 100);
    const rating = computeRating(finalScore);
    resultData = { rating };
    syncHud();
    if (rating.passed) {
      playSuccessChord();
      finish({
        score: rating.score,
        grade: rating.grade,
        note: `三分投篮评级 ${rating.grade}（${rating.score}分）：命中 ${made}/${TOTAL_SHOTS} 球，空心 ${swishes} 球`,
      });
    } else {
      playFailTone();
    }
  }

  function nextOrDone() {
    if (!shotScored) {
      streak = 0;
      particles.emitText(476, 108, '差一点！', { color: '#ff9b85', size: 14, life: 0.7 });
    }
    if (shotIndex + 1 >= TOTAL_SHOTS) {
      finishRound();
    } else {
      setupShot(shotIndex + 1);
    }
  }

  function collidePin(px, py) {
    const dx = ball.x - px;
    const dy = ball.y - py;
    const dist = Math.hypot(dx, dy);
    const minD = BALL_R + 3.5;
    if (dist < minD && dist > 0.001) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = px + nx * minD;
      ball.y = py + ny * minD;
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        ball.vx -= 1.56 * vn * nx;
        ball.vy -= 1.56 * vn * ny;
        touchedRim = true;
        playTone(360, 0.08, 'square', 0.038);
      }
    }
  }

  function update(dt) {
    particles.update(dt);
    netSway = Math.max(0, netSway - dt * 2.2);

    if (phase === 'charging') {
      power += chargeDir * dt * 0.85;
      if (power >= 1) { power = 1; chargeDir = -1; }
      else if (power <= 0.42) { power = 0.42; chargeDir = 1; }
    }

    if (phase === 'flying') {
      flyTime += dt;
      const sub = 4;
      const subDt = dt / sub;
      for (let s = 0; s < sub; s += 1) {
        const prevY = ball.y;
        ball.vx += windAcc * subDt;
        ball.vy += GRAVITY * subDt;
        ball.x += ball.vx * subDt;
        ball.y += ball.vy * subDt;
        ball.rot += ball.spin * subDt;

        // 篮板碰撞
        if (ball.x + BALL_R > BOARD_X && ball.x - BALL_R < BOARD_X + 10 && ball.y > BOARD_TOP - 4 && ball.y < BOARD_BOT + 4 && ball.vx > 0) {
          ball.x = BOARD_X - BALL_R;
          ball.vx = -ball.vx * 0.62;
          ball.vy *= 0.88;
          touchedBoard = true;
          playTone(175, 0.08, 'triangle', 0.06);
        }

        // 篮筐前后缘碰撞
        collidePin(RIM_LEFT, RIM_Y);
        collidePin(RIM_RIGHT, RIM_Y);

        // 地面反弹
        if (ball.y + BALL_R > FLOOR_Y) {
          ball.y = FLOOR_Y - BALL_R;
          if (Math.abs(ball.vy) > 65) playTone(130, 0.07, 'sine', 0.05);
          ball.vy = -ball.vy * 0.56;
          ball.vx *= 0.84;
        }

        // 进球判定
        if (!shotScored && prevY < RIM_Y && ball.y >= RIM_Y && ball.vy > 0 && ball.x > RIM_LEFT + 4 && ball.x < RIM_RIGHT - 4) {
          shotScored = true;
          made += 1;
          streak += 1;
          maxStreak = Math.max(maxStreak, streak);
          netSway = 1.0;
          const isSwish = !touchedRim && !touchedBoard;
          const isBank = touchedBoard && !touchedRim;
          if (isSwish) swishes += 1;
          const basePts = isSwish ? 22 : isBank ? 20 : 17;
          const bonus = streak > 1 ? (streak - 1) * 2 : 0;
          score = clamp(score + basePts + bonus, 0, 100);
          playSwishSfx();
          playComboHitSfx(streak, isSwish ? 'perfect' : 'great');
          particles.emit((RIM_LEFT + RIM_RIGHT) / 2, RIM_Y + 12, {
            count: isSwish ? 20 : 12,
            color: isSwish ? '#ffd166' : '#5eead4',
            speed: 130,
            size: 4.5,
            life: 0.6,
            gravity: 160,
            shape: 'star',
          });
          const label = isSwish ? `空心刷网！+${basePts + bonus}` : isBank ? `打板命中！+${basePts + bonus}` : `弹框命中 +${basePts + bonus}`;
          particles.emitText(466, RIM_Y - 26, label, { color: isSwish ? '#ffd866' : '#7ef3d3', size: 15, life: 0.85 });
          syncHud();
        }
      }

      trail.push({ x: ball.x, y: ball.y });
      if (trail.length > 26) trail.shift();

      if (shotScored) {
        settleTimer += dt;
        if (settleTimer >= 0.95) nextOrDone();
      } else if (ball.x > W + 30 || ball.x < -30 || flyTime > 3.6 || (ball.y >= FLOOR_Y - BALL_R - 1 && Math.abs(ball.vy) < 40 && flyTime > 1.2)) {
        settleTimer += dt;
        if (settleTimer >= 0.45) nextOrDone();
      }
    }
  }

  function render() {
    const g = view.ctx;
    // 1) 体育馆深蓝暗场背景
    const bg = g.createLinearGradient(0, 0, 0, FLOOR_Y);
    bg.addColorStop(0, '#121d24');
    bg.addColorStop(1, '#1e2f3a');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // 顶灯柔光
    for (const lx of [120, 280, 440]) {
      const lg = g.createRadialGradient(lx, 12, 4, lx, 22, 90);
      lg.addColorStop(0, 'rgba(255, 244, 214, 0.20)');
      lg.addColorStop(1, 'rgba(255, 244, 214, 0)');
      g.fillStyle = lg;
      g.fillRect(lx - 90, 0, 180, 110);
    }

    // 扬州大学文体馆墙面横幅
    g.save();
    g.fillStyle = 'rgba(255, 255, 255, 0.05)';
    g.fillRect(40, 56, 360, 26);
    g.font = '700 11px "Noto Sans SC", sans-serif';
    g.fillStyle = 'rgba(180, 220, 212, 0.48)';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('扬州大学 · 扬子津文体馆三分挑战赛', 220, 69);
    g.restore();

    // 2) 木地板与三分线
    const wood = g.createLinearGradient(0, FLOOR_Y, 0, H);
    wood.addColorStop(0, '#8a5d34');
    wood.addColorStop(1, '#5c3b1e');
    g.fillStyle = wood;
    g.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
    g.strokeStyle = 'rgba(255, 232, 195, 0.45)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, FLOOR_Y);
    g.lineTo(W, FLOOR_Y);
    g.stroke();
    // 三分起跳点标记
    g.fillStyle = '#5eead4';
    g.fillRect(originX - 18, FLOOR_Y, 36, 4);

    // 3) 风速指示胶囊（顶中）
    g.save();
    g.fillStyle = 'rgba(10, 20, 26, 0.78)';
    g.strokeStyle = Math.abs(windMs) >= 1.0 ? 'rgba(251, 191, 36, 0.65)' : 'rgba(94, 234, 212, 0.45)';
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(198, 12, 164, 26, 13);
    g.fill();
    g.stroke();
    g.font = '700 11px "Noto Sans SC", sans-serif';
    g.fillStyle = '#e8f5f1';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const arrow = Math.abs(windMs) < 0.05 ? '•' : windMs > 0 ? '→→' : '←←';
    g.fillText(`馆风 ${arrow} ${Math.abs(windMs).toFixed(1)} m/s`, 280, 25);
    g.restore();

    // 4) 篮球架、篮板与动态球网
    g.fillStyle = '#475569';
    g.fillRect(520, 108, 12, FLOOR_Y - 108);
    g.fillRect(BOARD_X + 6, 114, 18, 10);
    // 玻璃篮板
    g.fillStyle = 'rgba(226, 240, 248, 0.22)';
    g.strokeStyle = '#cbd5e1';
    g.lineWidth = 2.5;
    g.fillRect(BOARD_X, BOARD_TOP, 7, BOARD_BOT - BOARD_TOP);
    g.strokeRect(BOARD_X, BOARD_TOP, 7, BOARD_BOT - BOARD_TOP);
    g.strokeStyle = '#ef4444';
    g.lineWidth = 2;
    g.strokeRect(BOARD_X - 1, 106, 8, 26);

    // 动态编织球网
    g.save();
    g.strokeStyle = 'rgba(241, 245, 249, 0.85)';
    g.lineWidth = 1.4;
    const sway = Math.sin(netSway * Math.PI * 3) * netSway * 9;
    const netBotY = RIM_Y + 38;
    for (let i = 0; i <= 5; i += 1) {
      const t = i / 5;
      const topX = RIM_LEFT + t * (RIM_RIGHT - RIM_LEFT);
      const botX = RIM_LEFT + 7 + t * (RIM_RIGHT - RIM_LEFT - 14) + sway;
      g.beginPath();
      g.moveTo(topX, RIM_Y + 2);
      g.lineTo(botX, netBotY);
      g.stroke();
    }
    for (let row = 1; row <= 3; row += 1) {
      const f = row / 4;
      const y = RIM_Y + f * 38;
      const xl = RIM_LEFT + f * 7 + sway * f;
      const xr = RIM_RIGHT - f * 7 + sway * f;
      g.beginPath();
      g.moveTo(xl, y);
      g.lineTo(xr, y);
      g.stroke();
    }
    g.restore();

    // 橙红篮筐
    g.strokeStyle = '#f97316';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(RIM_LEFT, RIM_Y);
    g.lineTo(RIM_RIGHT, RIM_Y);
    g.stroke();

    // 5) 射手极简剪影
    g.save();
    g.fillStyle = '#334155';
    g.beginPath();
    g.arc(originX - 14, FLOOR_Y - 52, 8, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#475569';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(originX - 14, FLOOR_Y - 44);
    g.lineTo(originX - 16, FLOOR_Y - 20);
    g.lineTo(originX - 24, FLOOR_Y);
    g.moveTo(originX - 16, FLOOR_Y - 20);
    g.lineTo(originX - 7, FLOOR_Y);
    g.moveTo(originX - 14, FLOOR_Y - 38);
    g.lineTo(originX - 2, originY + 2);
    g.stroke();
    g.restore();

    // 6) 瞄准虚线轨迹预览（前 38% 飞行段）与左侧蓄力条
    if (phase === 'aim' || phase === 'charging') {
      const rad = (angleDeg * Math.PI) / 180;
      const spd = MIN_SPEED + clamp(power, 0.4, 1.0) * (MAX_SPEED - MIN_SPEED);
      const vx0 = Math.cos(rad) * spd;
      const vy0 = -Math.sin(rad) * spd;
      g.save();
      for (let i = 1; i <= 10; i += 1) {
        const t = i * 0.048;
        const px = originX + vx0 * t + 0.5 * windAcc * t * t;
        const py = originY + vy0 * t + 0.5 * GRAVITY * t * t;
        g.globalAlpha = 0.85 - i * 0.068;
        g.fillStyle = phase === 'charging' ? '#ffd166' : '#5eead4';
        g.beginPath();
        g.arc(px, py, 3.2 - i * 0.14, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();

      // 左侧竖向蓄力条
      const bx = 22;
      const by = 112;
      const bh = 120;
      const bw = 12;
      g.save();
      g.fillStyle = 'rgba(10, 18, 24, 0.78)';
      g.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      g.lineWidth = 1;
      g.beginPath();
      g.roundRect(bx, by, bw, bh, 6);
      g.fill();
      g.stroke();
      const fillRatio = clamp((power - 0.4) / 0.6, 0, 1);
      const fh = fillRatio * (bh - 4);
      const pg = g.createLinearGradient(0, by + bh, 0, by);
      pg.addColorStop(0, '#38bdf8');
      pg.addColorStop(0.55, '#4ade80');
      pg.addColorStop(1, '#f97316');
      g.fillStyle = pg;
      g.beginPath();
      g.roundRect(bx + 2, by + bh - 2 - fh, bw - 4, Math.max(4, fh), 4);
      g.fill();
      g.font = '700 10px "Consolas", monospace';
      g.fillStyle = '#e2f1ec';
      g.textAlign = 'center';
      g.fillText(`${Math.round(power * 100)}%`, bx + bw / 2, by - 8);
      g.fillText(`${Math.round(angleDeg)}°`, bx + bw / 2, by + bh + 14);
      g.restore();
    }

    // 7) 篮球轨迹与球体
    if (trail.length > 1) {
      g.save();
      for (let i = 0; i < trail.length; i += 1) {
        g.globalAlpha = (i / trail.length) * 0.32;
        g.fillStyle = '#fb923c';
        g.beginPath();
        g.arc(trail[i].x, trail[i].y, 3 + (i / trail.length) * 4, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }

    g.save();
    g.translate(ball.x, ball.y);
    g.rotate(ball.rot);
    const bgBall = g.createRadialGradient(-3, -3, 2, 0, 0, BALL_R);
    bgBall.addColorStop(0, '#fdba74');
    bgBall.addColorStop(0.55, '#ea580c');
    bgBall.addColorStop(1, '#9a3412');
    g.fillStyle = bgBall;
    g.beginPath();
    g.arc(0, 0, BALL_R, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(42, 16, 6, 0.72)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-BALL_R, 0);
    g.lineTo(BALL_R, 0);
    g.moveTo(0, -BALL_R);
    g.lineTo(0, BALL_R);
    g.stroke();
    g.restore();

    // 8) 粒子与结算遮罩
    particles.draw(g);

    if (phase === 'done' && resultData) {
      const { rating } = resultData;
      const col = rating.grade === 'S' ? '#f0be4a' : rating.grade === 'A' ? '#4ec9a8' : rating.grade === 'B' ? '#58a6c4' : '#d65a4e';
      g.save();
      g.fillStyle = 'rgba(12, 20, 26, 0.88)';
      g.fillRect(0, 0, W, H);
      g.fillStyle = col;
      g.beginPath();
      g.arc(W / 2, 74, 30, 0, Math.PI * 2);
      g.fill();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 30px "Noto Sans SC", sans-serif';
      g.fillStyle = '#0e171d';
      g.fillText(rating.grade, W / 2, 76);
      g.font = '700 18px "Noto Sans SC", sans-serif';
      g.fillStyle = '#f5f0e2';
      g.fillText(`三分挑战 · ${rating.label} ${rating.score} 分`, W / 2, 128);
      g.font = '600 13px "Noto Sans SC", sans-serif';
      g.fillStyle = '#b4d6cb';
      g.fillText(`命中 ${made}/${TOTAL_SHOTS} 球　空心入网 ${swishes} 球　最高连中 ${maxStreak}`, W / 2, 162);
      g.font = '700 12.5px "Noto Sans SC", sans-serif';
      g.fillStyle = '#f6d57a';
      g.fillText('点击右上角「再来一局」继续刷分', W / 2, 210);
      g.restore();
    }
  }

  // ---------- 交互控制 ----------
  function updateDragAim(clientX, clientY) {
    const [lx, ly] = view.toLocal(clientX, clientY);
    let dx = lx - originX;
    let dy = originY - ly;
    if (dx < 0) {
      dx = -dx;
      dy = -dy;
    }
    const dist = Math.hypot(dx, dy);
    if (dist < 10) return;
    angleDeg = clamp((Math.atan2(Math.max(12, dy), Math.max(14, dx)) * 180) / Math.PI, 28, 74);
    power = clamp(0.42 + (dist / 170) * 0.58, 0.42, 1.0);
    syncHud();
  }

  view.canvas.addEventListener('pointerdown', (e) => {
    if (phase !== 'aim') return;
    e.preventDefault();
    dragging = true;
    view.canvas.setPointerCapture?.(e.pointerId);
    updateDragAim(e.clientX, e.clientY);
  }, { signal });

  view.canvas.addEventListener('pointermove', (e) => {
    if (!dragging || phase !== 'aim') return;
    updateDragAim(e.clientX, e.clientY);
  }, { signal });

  view.canvas.addEventListener('pointerup', () => {
    if (!dragging || phase !== 'aim') return;
    dragging = false;
    launchBall();
  }, { signal });

  angDownBtn.addEventListener('click', () => {
    if (phase !== 'aim') return;
    angleDeg = clamp(angleDeg - 2, 32, 70);
    syncHud();
  }, { signal });

  angUpBtn.addEventListener('click', () => {
    if (phase !== 'aim') return;
    angleDeg = clamp(angleDeg + 2, 32, 70);
    syncHud();
  }, { signal });

  shootBtn.addEventListener('pointerdown', (e) => {
    if (phase !== 'aim') return;
    e.preventDefault();
    phase = 'charging';
    power = 0.46;
    chargeDir = 1;
  }, { signal });

  window.addEventListener('pointerup', () => {
    if (phase === 'charging') launchBall();
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (phase === 'aim') { angleDeg = clamp(angleDeg + 2, 32, 70); syncHud(); }
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      if (phase === 'aim') { angleDeg = clamp(angleDeg - 2, 32, 70); syncHud(); }
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat && phase === 'aim') {
        phase = 'charging';
        power = 0.46;
        chargeDir = 1;
      }
    }
  }, { signal });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && phase === 'charging') {
      e.preventDefault();
      launchBall();
    }
  }, { signal });

  function restart() {
    made = 0;
    swishes = 0;
    streak = 0;
    maxStreak = 0;
    score = 0;
    angleDeg = 53;
    power = 0.72;
    netSway = 0;
    resultData = null;
    particles.clear();
    setupShot(0);
    resetRun?.();
  }

  function tick(now) {
    if (signal.aborted) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    update(dt);
    render();
    rafId = requestAnimationFrame(tick);
  }

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(rafId);
    particles.clear();
  }, { once: true });

  restart();
  rafId = requestAnimationFrame(tick);
}
