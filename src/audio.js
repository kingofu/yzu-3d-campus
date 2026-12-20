// 全局共享音效 AudioContext（与 Soundscape 环境音上下文隔离，避免静音环境音影响交互/枪声/小游戏音效）
let sharedSfxCtx = null;

export function getSharedSfxAudioContext() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!sharedSfxCtx || sharedSfxCtx.state === 'closed') {
      sharedSfxCtx = new Ctor();
    }
    if (sharedSfxCtx.state === 'suspended') {
      sharedSfxCtx.resume().catch(() => {});
    }
    return sharedSfxCtx;
  } catch {
    return null;
  }
}
