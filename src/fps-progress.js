// 午夜模式进度与评级：战功分 → 档位/上限、结算、评级与本地最高分。
// 纯函数 + localStorage 封装；不直接访问 window，便于 Node 端直接 import 做公式校验。

export const TIER_MAX = 10;
export const TIER_STEP = 100;
export const CAP_OFFSET = 50;
export const RATING_DIVISOR = 1050;
export const RATING_S = 0.9;
export const RATING_A = 0.75;
export const RATING_B = 0.6;
export const DEATH_FACTOR = 0.5;
export const TIME_BONUS_MAX = 0.2;
export const TIME_REF_SEC = 240;
export const PROGRESS_STORAGE_KEY = 'yzu_fps_progress_v2';

let cachedBest = null;

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // 忽略无痕模式/隐私策略异常
  }
  return null;
}

function clampTier(tier) {
  const n = Math.round(Number(tier) || 1);
  return Math.max(1, Math.min(TIER_MAX, n));
}

export function tierFromScore(score) {
  const s = Math.max(0, Number(score) || 0);
  return Math.min(TIER_MAX, 1 + Math.floor(s / TIER_STEP));
}

export function capForTier(tier) {
  const t = clampTier(tier);
  return t >= TIER_MAX ? Infinity : t * TIER_STEP + CAP_OFFSET;
}

export function settleScore(rawScore, victory) {
  const raw = Math.max(0, Math.floor(Number(rawScore) || 0));
  return victory ? raw : Math.floor(raw * DEATH_FACTOR);
}

export function computeRating({ rawScore = 0, victory = false, elapsedSec = 0 } = {}) {
  const settled = settleScore(rawScore, victory);
  const ratio = settled / RATING_DIVISOR;
  const elapsed = Math.max(0, Number(elapsedSec) || 0);
  const timeBonus = victory
    ? TIME_BONUS_MAX * Math.min(1, Math.max(0, (TIME_REF_SEC - elapsed) / TIME_REF_SEC))
    : 0;
  const total = ratio + timeBonus;
  const grade = total >= RATING_S ? 'S' : total >= RATING_A ? 'A' : total >= RATING_B ? 'B' : 'C';
  return { settled, ratio, timeBonus, total, grade };
}

export function getBestScore() {
  if (cachedBest !== null) return cachedBest;
  const ls = getStorage();
  if (!ls) {
    cachedBest = 0;
    return cachedBest;
  }
  try {
    const raw = ls.getItem(PROGRESS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const value = Number(parsed?.bestScore);
    cachedBest = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    cachedBest = 0;
  }
  return cachedBest;
}

export function getTier() {
  return tierFromScore(getBestScore());
}

export function commitBestScore(score) {
  const current = getBestScore();
  const value = Math.floor(Math.max(0, Number(score) || 0));
  if (!Number.isFinite(value) || value <= current) return current;
  cachedBest = value;
  const ls = getStorage();
  if (ls) {
    try {
      ls.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ bestScore: value }));
    } catch {
      // 写入失败时仅保留内存值，档位在本局仍生效
    }
  }
  return value;
}
