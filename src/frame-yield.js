// 分帧让出：在耗时搭建步骤之间让出一帧，让加载遮罩下的小猫动画继续出帧；
// 标签页在后台或被内嵌预览面板节流、拿不到 rAF 时，等待只会白耗时间（超时还会被浏览器钳到 1s），
// 因此检测到连续拿不到及时帧后自动跳过等待直接放行；回到前台或定期探测到 rAF 恢复后重新让帧。
let rafStrikes = 0;
let skipBudget = 0;
let skipUntil = 0;

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      rafStrikes = 0;
      skipBudget = 0;
      skipUntil = 0;
    }
  });
}

export function yieldFrame(maxWaitMs = 300) {
  if (typeof document !== 'undefined' && document.hidden) return Promise.resolve();
  if (skipBudget > 0) {
    if (performance.now() < skipUntil) {
      skipBudget -= 1;
      return Promise.resolve();
    }
    skipBudget = 0;
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (fromRaf) => {
      if (settled) return;
      settled = true;
      if (fromRaf) {
        rafStrikes = 0;
      } else {
        rafStrikes += 1;
        // 连续 3 次等满超时仍未出帧：判定 rAF 被节流，跳过后续让帧，15 秒后再探测一次
        if (rafStrikes >= 3) {
          rafStrikes = 0;
          skipBudget = 1000;
          skipUntil = performance.now() + 15000;
        }
      }
      resolve();
    };
    requestAnimationFrame(() => finish(true));
    window.setTimeout(() => finish(false), maxWaitMs);
  });
}
