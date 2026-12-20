const submitted = { 1: 0, 2: 0 };

export function fpsScore(rec) {
  if (!rec) return 0;
  const wave = Number(rec.bestWave) || 1;
  const kills = Number(rec.bestKills) || 0;
  if (wave <= 1 && kills <= 0) return 0;
  return wave * 1000 + kills;
}

export function exploreScore(passport) {
  let n = 0;
  for (const c of Object.values(passport?.campuses || {})) {
    n += (c.visited || []).length + (c.fed || []).length + (c.quests || []).length;
  }
  n += (passport?.eggs || []).length;
  for (const g of Object.values(passport?.collegeGames || {})) {
    if ((Number(g?.clears) || 0) > 0) n++;
  }
  return n;
}

export function isRankAvailable() {
  return typeof window !== 'undefined' && typeof window.toy !== 'undefined';
}

export function submitIfHigher(board, score) {
  if (!isRankAvailable() || !score || score <= submitted[board]) return;
  submitted[board] = score;
  Promise.resolve(window.toy.submitScore({ board, score })).catch(() => {
    submitted[board] = 0;
  });
}

export async function getBoard(board) {
  if (!isRankAvailable()) return null;
  try {
    const [list, mine] = await Promise.all([
      window.toy.getRankList({ board, period: 'all', limit: 20 }),
      window.toy.getMyRank({ board, period: 'all' }),
    ]);
    return { list, mine };
  } catch {
    return null;
  }
}
