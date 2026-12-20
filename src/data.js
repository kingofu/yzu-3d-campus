// 数据模块：读取本地 campuses/index.json 与各校区 campus.json，运行时零外网请求。
import { SCENIC_WALK_VIEWS } from './config.js';
export async function loadCampusIndex() {
  const response = await fetch('./campuses/index.json');
  if (!response.ok) {
    throw new Error('全校区索引读取失败');
  }
  return response.json();
}

export async function loadCampusData(requestedId = null, preloadedIndex = null) {
  const indexData = preloadedIndex || (await loadCampusIndex());
  const list = indexData.campuses || [];
  const targetId = requestedId || indexData.defaultCampus || 'shouxi';
  const entry = list.find((c) => c.id === targetId && c.status === 'ready')
    || list.find((c) => c.id === indexData.defaultCampus)
    || list.find((c) => c.status === 'ready')
    || list[0];
  if (!entry) {
    throw new Error('未找到可用校区配置');
  }
  const response = await fetch(entry.dataUrl);
  if (!response.ok) {
    throw new Error(`校区数据读取失败：${entry.name}`);
  }
  const data = await response.json();
  return { indexData, entry, data };
}

export function ringCenter(ring) {
  if (!ring || ring.length === 0) return { x: 0, z: 0 };
  let sx = 0;
  let sz = 0;
  for (const [x, z] of ring) {
    sx += x;
    sz += z;
  }
  return { x: sx / ring.length, z: sz / ring.length };
}

export function ringBounds(ring) {
  if (!ring || ring.length === 0) {
    return { minX: 0, maxX: 0, minZ: 0, maxZ: 0, width: 0, depth: 0, cx: 0, cz: 0 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    width: maxX - minX,
    depth: maxZ - minZ,
    cx: (minX + maxX) / 2,
    cz: (minZ + maxZ) / 2,
  };
}

// 计算校园中心与斜 45° 俯视全景机位（优先使用校区预设 overview 机位；未配置时按跨度估算）。
export function getCampusView(data) {
  const points = (data.校园边界 || []).flatMap((item) => item.轮廓 || []);
  const b = ringBounds(points.length ? points : [[-200, -200], [200, 200]]);
  const walkPoints = [
    ...points,
    ...(data.建筑 || []).flatMap((item) => item.轮廓 || []),
    ...(data.绿地 || []).flatMap((item) => item.轮廓 || []),
    ...(data.广场 || []).flatMap((item) => item.轮廓 || []),
  ];
  const wb = ringBounds(walkPoints.length ? walkPoints : [[-200, -200], [200, 200]]);
  const span = Math.max(b.width, b.depth, 400);
  const presets = data.元信息?.预设机位 || [];
  const overview = presets.find((p) => p.id === 'overview') || presets[0];
  const height = Math.round(span * 0.56);
  const offsetZ = Math.round(span * 0.62);
  const offsetX = Math.round(span * 0.34);
  const campusId = data.元信息?.校区id || '';
  return {
    bounds: b,
    walkBounds: wb,
    center: { x: b.cx, z: b.cz },
    defaultSpawn: data.元信息?.默认出生点 || [b.cx, b.cz],
    scenicWalk: SCENIC_WALK_VIEWS[campusId] || null,
    target: overview?.target
      ? { x: overview.target[0], y: overview.target[1], z: overview.target[2] }
      : { x: b.cx, y: 0, z: b.cz },
    position: overview?.position
      ? { x: overview.position[0], y: overview.position[1], z: overview.position[2] }
      : { x: b.cx + offsetX, y: height, z: b.cz + offsetZ },
    span,
  };
}
