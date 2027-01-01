// 建模期静态碰撞补充登记（开发用薄模块，零依赖）：
// 建筑门廊台阶、校园围墙、水岸护栏、看台、球场围网、景墙等在各自建模代码处顺手登记，
// 由 campus.js 在 createCampusLife 时一次性并入 life.js 的 solidPolys / solidCircles（初始 R-Tree）。
// 圆形碰撞走 solidCircles（isWalkable 额外 pad = wallPad*0.5 ≈ 0.425m）；多边形与建筑同 pad（0.85m），只用于实体块。
const extraPolys = [];
const extraCircles = [];

export function addExtraPoly(ring) {
  if (Array.isArray(ring) && ring.length >= 3) extraPolys.push(ring);
}

export function addExtraCircle(x, z, r) {
  if (Number.isFinite(x) && Number.isFinite(z) && Number.isFinite(r) && r > 0) extraCircles.push([x, z, r]);
}

// 线段圆串（护栏 / 围墙 / 围网）：沿线段均匀布 n+1 个 r 圆
export function addExtraSegment(x1, z1, x2, z2, r = 0.3, step = 1.1) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  if (!(len > 0.05)) return;
  const n = Math.max(1, Math.ceil(len / Math.max(0.4, step)));
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    addExtraCircle(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t, r);
  }
}

// 实体矩形（局部 X=宽 w、局部 Z=深 d，绕 Y 旋转 yaw，与 three.js rotation.y 一致）
export function addExtraRect(cx, cz, w, d, yaw = 0) {
  if (!(w > 0) || !(d > 0)) return;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const hw = w * 0.5;
  const hd = d * 0.5;
  const pt = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
  extraPolys.push([pt(-hw, -hd), pt(hw, -hd), pt(hw, hd), pt(-hw, hd)]);
}

export function takeExtraSolids() {
  return { polys: extraPolys.slice(), circles: extraCircles.slice() };
}

export function clearExtraSolids() {
  extraPolys.length = 0;
  extraCircles.length = 0;
}
