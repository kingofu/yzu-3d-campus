// 扬子津 · 商学院情景化玩法：《商院创业沙盘 · 扬大文创三日集市》
import {
  computeRating,
  createArcadeHud,
  createHiDpiCanvas,
  playFailTone,
  playSnapSfx,
  playSuccessChord,
  playTone,
  triggerShake,
} from './core.js';

const W = 560;
const H = 112;
const INIT_CASH = 1000;
const STALL_RENT = 120;

export const BIZ_SKUS = [
  { id: 'yogurt', name: '茉莉酸奶盲盒', cost: 7, basePrice: 12, perishable: true, tag: '当日易损' },
  { id: 'bookmark', name: '瘦西湖书签', cost: 10, basePrice: 17, perishable: false, tag: '可结转' },
  { id: 'fan', name: '非遗漆扇包', cost: 16, basePrice: 27, perishable: false, tag: '高毛利结转' },
];

export const BIZ_PRICING = [
  { id: 'low', label: '薄利 0.85x', mult: 0.85, demandMul: 1.32, repDelta: 6 },
  { id: 'std', label: '标准 1.0x', mult: 1.0, demandMul: 1.0, repDelta: 2 },
  { id: 'high', label: '溢价 1.22x', mult: 1.22, demandMul: 0.76, repDelta: -4 },
];

export const BIZ_DAYS = [
  {
    day: 1,
    weather: '☀ 晴朗开市',
    forecast: '新生游园客流旺 · 冷饮酸奶与书签热销',
    baseDemand: { yogurt: 54, bookmark: 32, fan: 18 },
    suggested: { yogurt: 40, bookmark: 30, fan: 10, pricing: 'std', tactic: 'promo' },
    tactics: [
      { id: 'promo', label: '免费试饮 (-¥60 · 客流+22% 口碑+12)', cost: 60 },
      { id: 'save', label: '稳健节流 (¥0 · 常规客流)', cost: 0 },
    ],
  },
  {
    day: 2,
    weather: '🌧 午后微雨',
    forecast: '露天客流腰斩 · 室内漆扇热卖，酸奶需求骤降',
    baseDemand: { yogurt: 18, bookmark: 30, fan: 38 },
    suggested: { yogurt: 20, bookmark: 30, fan: 30, pricing: 'std', tactic: 'shelter' },
    tactics: [
      { id: 'shelter', label: '租防雨连廊 (-¥90 · 保客流 100%)', cost: 90 },
      { id: 'open', label: '露天硬扛 (¥0 · 客流减半口碑-6)', cost: 0 },
    ],
  },
  {
    day: 3,
    weather: '🎉 校庆高峰',
    forecast: '返校校友云集 · 口碑加成释放，文创礼盒冲刺',
    baseDemand: { yogurt: 45, bookmark: 48, fan: 45 },
    suggested: { yogurt: 40, bookmark: 40, fan: 40, pricing: 'std', tactic: 'collab' },
    tactics: [
      { id: 'collab', label: '校友联名礼盒 (-¥110 · 书签漆扇+35%)', cost: 110 },
      { id: 'clear', label: '全品清仓折让 (¥0 · 客流+45% 88折)', cost: 0 },
    ],
  },
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// 纯函数导出，便于离线经济学单测校验
export function simulateBizDay(state, plan) {
  const daySpec = BIZ_DAYS[state.dayIdx];
  const priceSpec = BIZ_PRICING.find((p) => p.id === plan.pricing) || BIZ_PRICING[1];
  const tacticSpec = daySpec.tactics.find((t) => t.id === plan.tactic) || daySpec.tactics[0];

  const orderCost = BIZ_SKUS.reduce((sum, s) => sum + (plan.orders[s.id] || 0) * s.cost, 0);
  const fixedOut = STALL_RENT + tacticSpec.cost;
  const totalOut = orderCost + fixedOut;

  let rep = state.rep;
  let demandMulAll = priceSpec.demandMul;
  let giftMul = 1.0;
  let clearPriceMul = 1.0;

  if (daySpec.day === 1 && tacticSpec.id === 'promo') {
    demandMulAll *= 1.22;
    rep += 12;
  } else if (daySpec.day === 2) {
    if (tacticSpec.id === 'shelter') {
      demandMulAll *= 1.04;
      rep += 6;
    } else {
      demandMulAll *= 0.50;
      rep -= 6;
    }
  } else if (daySpec.day === 3) {
    demandMulAll *= 0.84 + rep / 220;
    if (tacticSpec.id === 'collab') {
      giftMul = 1.35;
      rep += 8;
    } else {
      demandMulAll *= 1.45;
      clearPriceMul = 0.88;
    }
  }
  rep = clamp(Math.round(rep + priceSpec.repDelta), 25, 100);

  const sold = {};
  const nextStock = {};
  let revenue = 0;
  let spoiledYogurt = 0;

  for (const sku of BIZ_SKUS) {
    const avail = (state.stock[sku.id] || 0) + (plan.orders[sku.id] || 0);
    const skuMul = sku.id === 'yogurt' ? demandMulAll : demandMulAll * giftMul;
    const rawDemand = Math.round(daySpec.baseDemand[sku.id] * skuMul);
    const qty = Math.min(avail, Math.max(0, rawDemand));
    const unitPrice = Math.max(1, Math.round(sku.basePrice * priceSpec.mult * clearPriceMul));
    sold[sku.id] = qty;
    revenue += qty * unitPrice;
    const remain = avail - qty;
    if (sku.perishable) {
      spoiledYogurt = remain;
      nextStock[sku.id] = 0;
    } else {
      nextStock[sku.id] = remain;
    }
  }

  let salvage = 0;
  if (state.dayIdx === BIZ_DAYS.length - 1) {
    for (const sku of BIZ_SKUS) {
      if (!sku.perishable && nextStock[sku.id] > 0) {
        salvage += Math.round(nextStock[sku.id] * sku.cost * 0.5);
        nextStock[sku.id] = 0;
      }
    }
  }

  const nextCash = state.cash - totalOut + revenue + salvage;
  const dayNet = revenue + salvage - totalOut;
  const totalProfit = nextCash - INIT_CASH;

  return {
    day: daySpec.day,
    revenue: revenue + salvage,
    cost: totalOut,
    dayNet,
    salvage,
    spoiledYogurt,
    sold,
    nextCash,
    nextRep: rep,
    nextStock,
    totalProfit,
  };
}

export function scoreBizProfit(totalProfit) {
  if (totalProfit >= 1150) return clamp(Math.round(92 + ((totalProfit - 1150) / 320) * 8), 92, 100);
  if (totalProfit >= 750) return clamp(Math.round(78 + ((totalProfit - 750) / 400) * 13), 78, 91);
  if (totalProfit >= 320) return clamp(Math.round(60 + ((totalProfit - 320) / 430) * 17), 60, 77);
  return clamp(Math.round(32 + (totalProfit / 320) * 26), 15, 58);
}

export function renderBizSandbox(stageEl, game, ctx) {
  const { signal, finish, bestRecord, resetRun } = ctx;

  const hud = createArcadeHud(stageEl, {
    items: [
      { id: 'day', label: '营业日', value: '第 1/3 天' },
      { id: 'cash', label: '流动资金', value: `¥${INIT_CASH}` },
      { id: 'rep', label: '口碑', value: '70' },
      { id: 'profit', label: '累计净利', value: '¥0' },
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

  const decisionBox = document.createElement('div');
  decisionBox.className = '商盘决策区';
  const skuRow = document.createElement('div');
  skuRow.className = '商盘货品行';
  const stratRow = document.createElement('div');
  stratRow.className = '商盘策略行';
  decisionBox.append(skuRow, stratRow);
  stageEl.appendChild(decisionBox);

  const ctrlBar = document.createElement('div');
  ctrlBar.className = '旗舰控制栏';
  const runBtn = document.createElement('button');
  runBtn.type = 'button';
  runBtn.className = '互动主钮';
  const suggestBtn = document.createElement('button');
  suggestBtn.type = 'button';
  suggestBtn.className = '小游戏次钮';
  suggestBtn.textContent = '参考配货建议';
  ctrlBar.append(runBtn, suggestBtn);
  stageEl.appendChild(ctrlBar);

  const hintEl = document.createElement('div');
  hintEl.className = '小游戏提示字';
  stageEl.appendChild(hintEl);

  let state = null;
  let plan = null;
  let history = [];
  let done = false;
  let finalRating = null;

  function spentToday() {
    const daySpec = BIZ_DAYS[state.dayIdx];
    const tac = daySpec.tactics.find((t) => t.id === plan.tactic) || daySpec.tactics[0];
    const ord = BIZ_SKUS.reduce((s, sku) => s + (plan.orders[sku.id] || 0) * sku.cost, 0);
    return ord + STALL_RENT + tac.cost;
  }

  function drawDashboard() {
    const g = view.ctx;
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0f1c24');
    bg.addColorStop(1, '#172b35');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // 左侧：三日收支柱状图
    g.save();
    g.fillStyle = 'rgba(255,255,255,0.04)';
    g.beginPath();
    g.roundRect(10, 8, 250, 96, 8);
    g.fill();
    g.font = '700 10px "Noto Sans SC", sans-serif';
    g.fillStyle = '#9fd3c6';
    g.textAlign = 'left';
    g.fillText('三日营收 / 成本财务图', 20, 23);
    g.fillStyle = '#4ec9a8';
    g.fillRect(154, 15, 8, 8);
    g.fillStyle = '#d4e9e2';
    g.fillText('营收', 165, 23);
    g.fillStyle = '#d9921e';
    g.fillRect(200, 15, 8, 8);
    g.fillStyle = '#d4e9e2';
    g.fillText('成本', 211, 23);

    const baseLine = 88;
    g.strokeStyle = 'rgba(180,220,210,0.22)';
    g.beginPath();
    g.moveTo(20, baseLine);
    g.lineTo(248, baseLine);
    g.stroke();

    const maxVal = Math.max(1800, ...history.map((h) => Math.max(h.revenue, h.cost)));
    for (let i = 0; i < 3; i += 1) {
      const cx = 56 + i * 74;
      const rec = history[i];
      g.font = '600 9.5px "Noto Sans SC", sans-serif';
      g.fillStyle = i === state.dayIdx && !done ? '#ffd166' : '#8fb5ac';
      g.textAlign = 'center';
      g.fillText(`Day ${i + 1}`, cx, 100);
      if (rec) {
        const rh = Math.max(4, (rec.revenue / maxVal) * 52);
        const ch = Math.max(4, (rec.cost / maxVal) * 52);
        g.fillStyle = '#4ec9a8';
        g.fillRect(cx - 16, baseLine - rh, 14, rh);
        g.fillStyle = '#d9921e';
        g.fillRect(cx + 2, baseLine - ch, 14, ch);
        g.font = '700 9px "Consolas", monospace';
        g.fillStyle = rec.dayNet >= 0 ? '#6ee7b7' : '#fca5a5';
        g.fillText(`${rec.dayNet >= 0 ? '+' : ''}¥${rec.dayNet}`, cx, baseLine - Math.max(rh, ch) - 4);
      } else {
        g.fillStyle = 'rgba(255,255,255,0.08)';
        g.fillRect(cx - 16, baseLine - 12, 14, 12);
        g.fillRect(cx + 2, baseLine - 12, 14, 12);
      }
    }
    g.restore();

    // 右侧：当日市场情报或最终评级卡
    g.save();
    g.fillStyle = 'rgba(255,255,255,0.05)';
    g.strokeStyle = done ? 'rgba(240, 192, 82, 0.5)' : 'rgba(94, 234, 212, 0.25)';
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(272, 8, 278, 96, 8);
    g.fill();
    g.stroke();

    if (done && finalRating) {
      const col = finalRating.grade === 'S' ? '#f0be4a' : finalRating.grade === 'A' ? '#4ec9a8' : finalRating.grade === 'B' ? '#58a6c4' : '#d65a4e';
      g.fillStyle = col;
      g.beginPath();
      g.arc(312, 56, 24, 0, Math.PI * 2);
      g.fill();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 24px "Noto Sans SC", sans-serif';
      g.fillStyle = '#0e181e';
      g.fillText(finalRating.grade, 312, 57);
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      g.font = '700 14px "Noto Sans SC", sans-serif';
      g.fillStyle = '#f5f0e2';
      g.fillText(`三日结账 · ${finalRating.label} ${finalRating.score}分`, 348, 44);
      const prof = state.cash - INIT_CASH;
      g.font = '600 11.5px "Noto Sans SC", sans-serif';
      g.fillStyle = prof >= 0 ? '#6ee7b7' : '#fca5a5';
      g.fillText(`累计净利：${prof >= 0 ? '+' : ''}¥${prof}　最终口碑：${state.rep}`, 348, 66);
      g.fillStyle = '#f6d57a';
      g.font = '600 10.5px "Noto Sans SC", sans-serif';
      g.fillText('点右上「再来一局」刷新最高收益', 348, 88);
    } else {
      const daySpec = BIZ_DAYS[state.dayIdx];
      g.textAlign = 'left';
      g.font = '700 12.5px "Noto Sans SC", sans-serif';
      g.fillStyle = '#ffd166';
      g.fillText(`Day ${daySpec.day} · ${daySpec.weather}`, 284, 29);
      g.textAlign = 'right';
      g.font = '700 10px "Consolas", "Noto Sans SC", monospace';
      g.fillStyle = '#f6d57a';
      g.fillText('S级目标 ¥1150', 538, 29);
      g.textAlign = 'left';
      g.font = '600 10.5px "Noto Sans SC", sans-serif';
      g.fillStyle = '#d8ece6';
      g.fillText(daySpec.forecast, 284, 50);

      const remCash = state.cash - spentToday();
      g.fillStyle = remCash < 0 ? '#f87171' : '#8fd8c5';
      g.fillText(`当日投入 ¥${spentToday()}（含摊位费 ¥${STALL_RENT}）｜余钱 ¥${remCash}`, 284, 71);

      const profNow = state.cash - INIT_CASH;
      const pct = clamp(profNow / 1150, 0, 1);
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.beginPath();
      g.roundRect(284, 83, 254, 10, 5);
      g.fill();
      if (pct > 0) {
        g.fillStyle = pct >= 1 ? '#f0be4a' : '#4ec9a8';
        g.beginPath();
        g.roundRect(284, 83, Math.max(8, 254 * pct), 10, 5);
        g.fill();
      }
    }
    g.restore();
  }

  function syncHud() {
    const prof = state.cash - INIT_CASH;
    hud.setStat('day', done ? '已结账' : `第 ${state.dayIdx + 1}/3 天`, done ? 'good' : '');
    hud.setStat('cash', `¥${state.cash}`, state.cash < 200 ? 'warn' : '');
    hud.setStat('rep', String(state.rep), state.rep >= 82 ? 'good' : state.rep < 55 ? 'warn' : '');
    hud.setStat('profit', `${prof >= 0 ? '+' : ''}¥${prof}`, prof >= 750 ? 'good' : prof < 0 ? 'bad' : '');
  }

  function renderControls() {
    const daySpec = BIZ_DAYS[Math.min(state.dayIdx, BIZ_DAYS.length - 1)];
    skuRow.replaceChildren();
    for (const sku of BIZ_SKUS) {
      const card = document.createElement('div');
      card.className = '商盘货品卡';
      const ord = plan.orders[sku.id] || 0;
      const stk = state.stock[sku.id] || 0;
      card.innerHTML = `
        <div class="商盘货头"><strong>${sku.name}</strong><span>${sku.tag}</span></div>
        <div class="商盘货价">进 ¥${sku.cost} / 售 ¥${sku.basePrice} · 存 ${stk}</div>
      `;
      const stepBar = document.createElement('div');
      stepBar.className = '商盘步进栏';
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = '小游戏标签钮';
      minus.textContent = '-10';
      minus.disabled = done || ord <= 0;
      const qtyEl = document.createElement('strong');
      qtyEl.textContent = `+${ord}`;
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = '小游戏标签钮';
      plus.textContent = '+10';
      plus.disabled = done || (spentToday() + 10 * sku.cost > state.cash);
      minus.addEventListener('click', () => {
        plan.orders[sku.id] = Math.max(0, ord - 10);
        playTone(360, 0.05, 'sine', 0.04);
        refreshUI();
      }, { signal });
      plus.addEventListener('click', () => {
        if (spentToday() + 10 * sku.cost > state.cash) return;
        plan.orders[sku.id] = ord + 10;
        playTone(520, 0.05, 'sine', 0.045);
        refreshUI();
      }, { signal });
      stepBar.append(minus, qtyEl, plus);
      card.appendChild(stepBar);
      skuRow.appendChild(card);
    }

    stratRow.replaceChildren();
    // 定价组
    const priceGrp = document.createElement('div');
    priceGrp.className = '商盘策略组';
    priceGrp.innerHTML = '<span class="商盘组标">定价档位</span>';
    const priceBtns = document.createElement('div');
    priceBtns.className = '商盘钮行';
    for (const pr of BIZ_PRICING) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `小游戏标签钮${plan.pricing === pr.id ? ' 激活' : ''}`;
      b.textContent = pr.label;
      b.disabled = done;
      b.addEventListener('click', () => {
        plan.pricing = pr.id;
        playTone(460, 0.05, 'sine', 0.04);
        refreshUI();
      }, { signal });
      priceBtns.appendChild(b);
    }
    priceGrp.appendChild(priceBtns);

    // 战术卡组
    const tacGrp = document.createElement('div');
    tacGrp.className = '商盘策略组';
    tacGrp.innerHTML = `<span class="商盘组标">Day ${daySpec.day} 风控/营销战术</span>`;
    const tacBtns = document.createElement('div');
    tacBtns.className = '商盘钮行';
    for (const tc of daySpec.tactics) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `小游戏标签钮${plan.tactic === tc.id ? ' 激活' : ''}`;
      b.textContent = tc.label;
      b.disabled = done;
      b.addEventListener('click', () => {
        plan.tactic = tc.id;
        playTone(500, 0.05, 'sine', 0.04);
        refreshUI();
      }, { signal });
      tacBtns.appendChild(b);
    }
    tacGrp.appendChild(tacBtns);
    stratRow.append(priceGrp, tacGrp);

    runBtn.disabled = done;
    suggestBtn.disabled = done;
    runBtn.textContent = done ? '三日经营已结账' : `开启第 ${state.dayIdx + 1} 天营业结算 [Enter]`;
  }

  function refreshUI() {
    syncHud();
    renderControls();
    drawDashboard();
  }

  function settleDay() {
    if (done) return;
    if (spentToday() > state.cash) {
      playFailTone();
      triggerShake(shell, 4, 140);
      hintEl.textContent = `流动资金不足！当前投入 ¥${spentToday()} 超过可用资金 ¥${state.cash}，请减少进货或调整战术。`;
      return;
    }
    const totalAvail = BIZ_SKUS.reduce((s, sku) => s + (state.stock[sku.id] || 0) + (plan.orders[sku.id] || 0), 0);
    if (totalAvail <= 0) {
      playFailTone();
      triggerShake(shell, 3, 120);
      hintEl.textContent = '货架空空如也！请先为货品补货（或点「参考配货建议」）再开市。';
      return;
    }

    const res = simulateBizDay(state, plan);
    history.push(res);
    state = {
      dayIdx: state.dayIdx + 1,
      cash: res.nextCash,
      rep: res.nextRep,
      stock: res.nextStock,
    };

    const spoilTxt = res.spoiledYogurt > 0 ? ` · 酸奶过期损耗 ${res.spoiledYogurt} 份` : '';
    const salvTxt = res.salvage > 0 ? ` · 尾货回收 ¥${res.salvage}` : '';

    if (state.dayIdx >= BIZ_DAYS.length) {
      done = true;
      const sc = scoreBizProfit(res.totalProfit);
      finalRating = computeRating(sc);
      refreshUI();
      hintEl.textContent = `三日闭市结账！累计净利 ${res.totalProfit >= 0 ? '+' : ''}¥${res.totalProfit}（口碑 ${state.rep}${salvTxt}），评级 ${finalRating.grade}。`;
      if (finalRating.passed) {
        playSuccessChord();
        finish({
          score: finalRating.score,
          grade: finalRating.grade,
          note: `商院三日沙盘评级 ${finalRating.grade}（${finalRating.score}分）：累计净利 ¥${res.totalProfit}，最终口碑 ${state.rep}`,
        });
      } else {
        playFailTone();
      }
      return;
    }

    playSnapSfx(res.dayNet >= 0);
    const nextSpec = BIZ_DAYS[state.dayIdx];
    plan = {
      orders: { yogurt: 0, bookmark: 0, fan: 0 },
      pricing: 'std',
      tactic: nextSpec.tactics[0].id,
    };
    hintEl.textContent = `Day ${res.day} 结算：营收 ¥${res.revenue} − 投入 ¥${res.cost} = 净利 ${res.dayNet >= 0 ? '+' : ''}¥${res.dayNet}${spoilTxt}。请备战 Day ${nextSpec.day}（${nextSpec.weather}）！`;
    refreshUI();
  }

  runBtn.addEventListener('click', settleDay, { signal });

  suggestBtn.addEventListener('click', () => {
    if (done) return;
    const sug = BIZ_DAYS[state.dayIdx].suggested;
    plan.pricing = sug.pricing;
    plan.tactic = sug.tactic;
    plan.orders = { yogurt: 0, bookmark: 0, fan: 0 };
    const daySpec = BIZ_DAYS[state.dayIdx];
    const tacCost = (daySpec.tactics.find((t) => t.id === plan.tactic)?.cost) || 0;
    let rem = state.cash - STALL_RENT - tacCost;
    for (const sku of BIZ_SKUS) {
      const want = Math.max(0, sug[sku.id] - (state.stock[sku.id] || 0));
      const affordable = Math.floor(rem / (10 * sku.cost)) * 10;
      const take = Math.min(Math.floor(want / 10) * 10, Math.max(0, affordable));
      plan.orders[sku.id] = take;
      rem -= take * sku.cost;
    }
    playTone(580, 0.08, 'triangle', 0.055);
    hintEl.textContent = '已填入当日参考配货与风控方案，你可继续微调进货量或定价档位后开市！';
    refreshUI();
  }, { signal });

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'Enter' && !done) {
      e.preventDefault();
      settleDay();
    }
  }, { signal });

  function restart() {
    state = { dayIdx: 0, cash: INIT_CASH, rep: 70, stock: { yogurt: 0, bookmark: 0, fan: 0 } };
    plan = { orders: { yogurt: 30, bookmark: 20, fan: 10 }, pricing: 'std', tactic: BIZ_DAYS[0].tactics[0].id };
    history = [];
    done = false;
    finalRating = null;
    hintEl.textContent = '依据天气与客流预报调配 3 类文创货品、定价档位与风控战术，3 天累计净利 ≥ ¥1150 斩获 S 级！';
    refreshUI();
    resetRun?.();
  }

  restart();
}
