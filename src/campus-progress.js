// 校园卡进度系统：校园积分、星级称号、永久改装/学院天赋、每日挑战与跨模式存档
// 纯静态零依赖，可在浏览器与 Node 中直接 import；模块顶层不访问 window/localStorage。
import { loadDawnStash, saveDawnStash } from './dawn-data.js';

export const CAMPUS_CARD_STORAGE_KEY = 'yzu_campus_card_v1';

export const CAMPUS_RANKS = [
  { level: 1, title: '新生报到', min: 0 },
  { level: 2, title: '扬大骑手', min: 180 },
  { level: 3, title: '校园百事通', min: 450 },
  { level: 4, title: '瘦西湖达人', min: 850 },
  { level: 5, title: '六校通学霸', min: 1400 },
  { level: 6, title: '应急先锋', min: 2100 },
  { level: 7, title: '疾风御猫使', min: 3000 },
  { level: 8, title: '扬大传奇', min: 4200 },
];

export const CAMPUS_UPGRADES = [
  { id: 'scooter_motor', group: 'scooter', badge: '动力', name: '电机涡轮改装', desc: '提升电瓶车极速与加速（+8%/级，急送、竞速与救援生效）', maxLevel: 3, costs: [120, 260, 450] },
  { id: 'scooter_drift', group: 'scooter', badge: '操控', name: '氮气漂移套件', desc: '过弯更稳，出弯自动触发冲刺推力（+18%/级）', maxLevel: 2, costs: [160, 340] },
  { id: 'scooter_helmet', group: 'scooter', badge: '护具', name: '安全头盔与通行证', desc: '校门免罚护盾，保卫处消星速度加快（+30%/级）', maxLevel: 2, costs: [140, 300] },
  { id: 'talent_med', group: 'talent', badge: '医学', name: '医学院 · 急救体魄', desc: '午夜与凌晨最大生命 +25/级，救援体力上限提升并减伤', maxLevel: 2, costs: [180, 360] },
  { id: 'talent_chem', group: 'talent', badge: '化学', name: '化学院 · 高能配方', desc: '午夜与凌晨武器伤害 +12%/级，开局额外携带 1 枚震爆弹', maxLevel: 2, costs: [200, 420] },
  { id: 'talent_pe', group: 'talent', badge: '体育', name: '体院 · 田径冲刺', desc: '漫步与战斗移速 +10%/级，扬大酸奶加速延长 4 秒/级', maxLevel: 2, costs: [160, 340] },
  { id: 'talent_vet', group: 'talent', badge: '农牧', name: '农牧院 · 校宠亲和', desc: '午夜满级校猫助战伤害 +35%/级，救援寻人半径扩大', maxLevel: 2, costs: [150, 320] },
  { id: 'talent_biz', group: 'talent', badge: '商科', name: '商学院 · 积分生息', desc: '急送、灾害救援与学院挑战积分收益 +20%/级', maxLevel: 2, costs: [180, 380] },
];

const DAILY_CHALLENGE_DEFS = [
  { id: 'delivery_2', title: '校园急送达人', desc: '完成 2 单校园急送', reward: 100 },
  { id: 'rescue_1', title: '灾害应急救援', desc: '完成 1 次灾害应急救援', reward: 120 },
  { id: 'college_1', title: '学院小游戏', desc: '通关 1 门学院小游戏', reward: 90 },
];

const RATING_SCORE = { S: 4, A: 3, B: 2, C: 1 };
const listeners = new Set();
let memoryRaw = null;

function createDefaultCard() {
  return {
    points: 60,
    lifetimePoints: 60,
    upgrades: {},
    delivery: { totalOrders: 0, bestCombo: 0, bestScore: 0, campusBest: {} },
    rescue: { totalRuns: 0, totalRescued: 0, scenarioBest: {} },
    daily: {},
  };
}

function toNonNegInt(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

function readRaw() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(CAMPUS_CARD_STORAGE_KEY);
      if (raw != null) {
        memoryRaw = raw;
        return raw;
      }
    }
  } catch {
    // 无 localStorage 或隐私模式时降级到内存缓存
  }
  return memoryRaw;
}

function writeRaw(raw) {
  memoryRaw = raw;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CAMPUS_CARD_STORAGE_KEY, raw);
    }
  } catch {
    // 写盘失败时保留内存副本
  }
}

function normalizeCard(raw) {
  const base = createDefaultCard();
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const out = createDefaultCard();
  out.points = toNonNegInt(src.points, base.points);
  out.lifetimePoints = toNonNegInt(src.lifetimePoints, base.lifetimePoints);
  const up = src.upgrades && typeof src.upgrades === 'object' && !Array.isArray(src.upgrades) ? src.upgrades : {};
  for (const item of CAMPUS_UPGRADES) {
    const lv = toNonNegInt(up[item.id], 0);
    if (lv > 0) out.upgrades[item.id] = Math.min(item.maxLevel, lv);
  }
  const d = src.delivery && typeof src.delivery === 'object' ? src.delivery : {};
  out.delivery.totalOrders = toNonNegInt(d.totalOrders, 0);
  out.delivery.bestCombo = toNonNegInt(d.bestCombo, 0);
  out.delivery.bestScore = toNonNegInt(d.bestScore, 0);
  const cb = d.campusBest && typeof d.campusBest === 'object' && !Array.isArray(d.campusBest) ? d.campusBest : {};
  for (const [k, v] of Object.entries(cb)) {
    if (!v || typeof v !== 'object') continue;
    out.delivery.campusBest[String(k)] = {
      orders: toNonNegInt(v.orders, 0),
      score: toNonNegInt(v.score, 0),
      combo: toNonNegInt(v.combo, 0),
    };
  }
  const r = src.rescue && typeof src.rescue === 'object' ? src.rescue : {};
  out.rescue.totalRuns = toNonNegInt(r.totalRuns, 0);
  out.rescue.totalRescued = toNonNegInt(r.totalRescued, 0);
  const sb = r.scenarioBest && typeof r.scenarioBest === 'object' && !Array.isArray(r.scenarioBest) ? r.scenarioBest : {};
  for (const [k, v] of Object.entries(sb)) {
    if (!v || typeof v !== 'object') continue;
    const rating = typeof v.rating === 'string' && RATING_SCORE[v.rating] ? v.rating : 'C';
    out.rescue.scenarioBest[String(k)] = { rating, score: toNonNegInt(v.score, 0) };
  }
  const daily = src.daily && typeof src.daily === 'object' && !Array.isArray(src.daily) ? src.daily : {};
  for (const [day, rec] of Object.entries(daily)) {
    if (!rec || typeof rec !== 'object') continue;
    const clean = {};
    for (const [cid, done] of Object.entries(rec)) {
      if (done) clean[String(cid)] = true;
    }
    out.daily[String(day)] = clean;
  }
  return out;
}

export function loadCampusCard() {
  const raw = readRaw();
  let parsed = null;
  try {
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    parsed = null;
  }
  return normalizeCard(parsed);
}

export function onCampusCardChange(cb) {
  if (typeof cb !== 'function') return () => {};
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function saveCampusCard(card) {
  const normalized = normalizeCard(card);
  writeRaw(JSON.stringify(normalized));
  for (const cb of [...listeners]) {
    try {
      cb(loadCampusCard());
    } catch {
      // 订阅回调异常不影响主流程
    }
  }
  return normalized;
}

export function getCampusRankInfo(lifetimePoints) {
  const points = lifetimePoints === undefined || lifetimePoints === null
    ? loadCampusCard().lifetimePoints
    : toNonNegInt(lifetimePoints, 0);
  let rank = CAMPUS_RANKS[0];
  for (const r of CAMPUS_RANKS) {
    if (points >= r.min) rank = r;
  }
  const next = CAMPUS_RANKS[CAMPUS_RANKS.indexOf(rank) + 1] || null;
  const nextMin = next ? next.min : null;
  let progressPct = 100;
  if (next) {
    const span = next.min - rank.min;
    progressPct = span > 0 ? Math.round(Math.max(0, Math.min(1, (points - rank.min) / span)) * 100) : 100;
  }
  return { level: rank.level, title: rank.title, current: points, nextMin, progressPct };
}

export function getCampusPerks(card) {
  const c = card && typeof card === 'object' ? normalizeCard(card) : loadCampusCard();
  const lv = (id) => toNonNegInt(c.upgrades[id], 0);
  const motorLv = lv('scooter_motor');
  const driftLv = lv('scooter_drift');
  const helmetLv = lv('scooter_helmet');
  const medLv = lv('talent_med');
  const chemLv = lv('talent_chem');
  const peLv = lv('talent_pe');
  const vetLv = lv('talent_vet');
  const bizLv = lv('talent_biz');
  return {
    scooterSpeedMult: +(1 + motorLv * 0.08).toFixed(2),
    scooterDriftBoost: +(driftLv * 0.18).toFixed(2),
    helmetShields: helmetLv,
    wantedDecayMult: +(1 + helmetLv * 0.30).toFixed(2),
    combatMaxHpBonus: medLv * 25,
    rescueHpBonus: medLv * 25,
    rescueDmgMult: +(1 - medLv * 0.18).toFixed(2),
    combatDmgMult: +(1 + chemLv * 0.12).toFixed(2),
    combatExtraTactical: chemLv,
    moveSpeedMult: +(1 + peLv * 0.10).toFixed(2),
    yogurtDurationBonus: peLv * 4,
    catCombatBoostMult: +(1 + vetLv * 0.35).toFixed(2),
    rescuePickupBonus: +(vetLv * 2.5).toFixed(1),
    pointsGainMult: +(1 + bizLv * 0.20).toFixed(2),
  };
}

export function awardCampusPoints(baseAmount, reason = '', opts = {}) {
  const card = loadCampusCard();
  const base = Number.isFinite(Number(baseAmount)) ? Math.max(0, Math.round(Number(baseAmount))) : 0;
  const mult = opts && opts.applyBonus !== false ? getCampusPerks(card).pointsGainMult : 1;
  const gained = base > 0 ? Math.max(1, Math.round(base * mult)) : 0;
  const prevInfo = getCampusRankInfo(card.lifetimePoints);
  card.points += gained;
  card.lifetimePoints += gained;
  const rankInfo = getCampusRankInfo(card.lifetimePoints);
  saveCampusCard(card);
  return {
    gained,
    totalPoints: card.points,
    lifetimePoints: card.lifetimePoints,
    rankUp: rankInfo.level > prevInfo.level,
    rankInfo,
    reason,
  };
}

export function buyCampusUpgrade(upgradeId) {
  const card = loadCampusCard();
  const item = CAMPUS_UPGRADES.find((u) => u.id === upgradeId);
  if (!item) return { ok: false, message: '未找到该改装项目', level: 0, card };
  const level = toNonNegInt(card.upgrades[item.id], 0);
  if (level >= item.maxLevel) {
    return { ok: false, message: `「${item.name}」已达最高等级`, level, card };
  }
  const cost = item.costs[level] || 0;
  if (card.points < cost) {
    return { ok: false, message: `校园积分不足（需要 ${cost}）`, level, card };
  }
  card.points -= cost;
  card.upgrades[item.id] = level + 1;
  const saved = saveCampusCard(card);
  return { ok: true, message: `已购买「${item.name}」Lv.${level + 1}`, level: level + 1, card: saved };
}

export function exchangePointsToDawnCredits(pointsAmount = 100) {
  const pts = toNonNegInt(pointsAmount, 0);
  const card = loadCampusCard();
  if (pts <= 0) {
    return { ok: false, message: '兑换积分需大于 0', pointsSpent: 0, creditsGained: 0, totalCredits: 0, totalPoints: card.points };
  }
  if (card.points < pts) {
    return { ok: false, message: `校园积分不足（需要 ${pts}）`, pointsSpent: 0, creditsGained: 0, totalCredits: 0, totalPoints: card.points };
  }
  const stash = loadDawnStash();
  const creditsGained = Math.round(pts * 1.5);
  stash.credits = toNonNegInt(stash.credits, 0) + creditsGained;
  saveDawnStash(stash);
  card.points -= pts;
  saveCampusCard(card);
  return {
    ok: true,
    message: `消耗 ${pts} 校园积分，兑换 ${creditsGained} 凌晨科研学分`,
    pointsSpent: pts,
    creditsGained,
    totalCredits: stash.credits,
    totalPoints: card.points,
  };
}

export function recordDeliveryRun(campusId, stats = {}) {
  const card = loadCampusCard();
  const d = card.delivery;
  const orders = toNonNegInt(stats.orders ?? stats.ordersDone, 0);
  const score = toNonNegInt(stats.score, 0);
  const combo = toNonNegInt(stats.combo ?? stats.maxCombo, 0);
  d.totalOrders += orders;
  d.bestCombo = Math.max(d.bestCombo, combo);
  d.bestScore = Math.max(d.bestScore, score);
  const key = String(campusId || 'default');
  const prev = d.campusBest[key] ? { ...d.campusBest[key] } : null;
  const isNewBest = !prev || score > prev.score;
  if (isNewBest) {
    d.campusBest[key] = { orders, score, combo };
  }
  saveCampusCard(card);
  return { isNewBest, prevBest: prev };
}

export function recordRescueRun(campusId, scenarioId, stats = {}) {
  const card = loadCampusCard();
  const r = card.rescue;
  const rawRating = stats.rating || stats.grade;
  const rating = typeof rawRating === 'string' && RATING_SCORE[rawRating.toUpperCase()] ? rawRating.toUpperCase() : 'C';
  const score = toNonNegInt(stats.score, 0);
  r.totalRuns += 1;
  r.totalRescued += toNonNegInt(stats.rescued, 0);
  const key = String(scenarioId || campusId || 'default');
  const prev = r.scenarioBest[key] || null;
  const newRank = RATING_SCORE[rating];
  const prevRank = prev ? (RATING_SCORE[prev.rating] || 0) : 0;
  const isNewBest = !prev || newRank > prevRank || (newRank === prevRank && score > prev.score);
  if (isNewBest) {
    r.scenarioBest[key] = { rating, score };
  }
  saveCampusCard(card);
  return { isNewBest };
}

function resolveDateStr(dateStr) {
  if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDailyChallenges(campusId = '', dateStr = null) {
  const day = resolveDateStr(dateStr);
  const card = loadCampusCard();
  const doneMap = card.daily[day] || {};
  return DAILY_CHALLENGE_DEFS.map((c) => ({
    id: c.id,
    title: c.title,
    desc: c.desc,
    reward: c.reward,
    done: Boolean(doneMap[c.id]),
  }));
}

export function markDailyChallenge(challengeId, dateStr = null) {
  const def = DAILY_CHALLENGE_DEFS.find((c) => c.id === challengeId);
  if (!def) return { newlyCompleted: false, reward: 0, title: '' };
  const day = resolveDateStr(dateStr);
  const card = loadCampusCard();
  const dayMap = card.daily[day] || (card.daily[day] = {});
  if (dayMap[def.id]) {
    return { newlyCompleted: false, reward: def.reward, title: def.title };
  }
  dayMap[def.id] = true;
  saveCampusCard(card);
  awardCampusPoints(def.reward, '今日挑战奖励', { applyBonus: false });
  return { newlyCompleted: true, reward: def.reward, title: def.title };
}
