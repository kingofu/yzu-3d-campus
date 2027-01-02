// Batch 9 运行时几何探测挂载器（只处理非 GLB 旗舰建筑：bGroup 子树含 blenderAssetKey 的定制 GLB 建筑一律不动）：
// 1) 采光天窗玻璃棱锥与屋顶不锈钢水箱太阳能：在真实水平屋面板（|y-height|<deckTol、法线近竖直）上做 9 点射线落面 + AABB 净空 + HVAC/天窗互避；
// 2) 民国老虎窗（瘦西湖/文汇路/江阳南的历史教学楼与宿舍，排除锅炉房/配电房/仓库等附属房）：共面坡面聚类 + 9 点坡面共面射线 + 背端抬升约束 + 非坡面凸出物避让；
// 3) 江南飞檐翘角：非 GLB 直线四坡顶外檐角（createHipRoof 精确顶点 + 真实坡面射线贴坡净空验证，对称成组）与古建景墙转角（environment.js）；
// 4) 入口钢拉杆玻璃雨棚（非 GLB 且未经精确门廊占用的建筑）：原位替换悬挑厚方块雨棚（隐藏旧厚板/薄檐线/板下旧细柱，校验墙锚与上方净空）；
// 5) 古典柱头柱础：对非 GLB 非精确门廊建筑的既有圆立柱（CylinderGeometry）按柱径外包络缩放，柱础束腰与柱头颈圈全程大于柱半径，零穿出。
import * as THREE from 'three';
import { buildTriCollisionIndex, hasB9Subs, getB9Material, queueB9Sub, queueB9Unit, queueBalustradeRun, triIndexBoxClash } from './arch-lego.js';

const AUX_NAME_RE = /锅炉|水泵|配电|变电|车棚|门卫|传达|仓库|污水|垃圾|厕所|浴室|泵房|钴室|印刷|解剖|垃圾房|换热站|制冷站/;
const TANK_AUX_RE = /锅炉|水泵|配电|变电|车棚|门卫|传达|仓库|污水|垃圾|厕所|浴室|泵房|钴室|印刷/;

function localXZ(mx, mz, ry, lx, lz) {
  const c = Math.cos(ry), s = Math.sin(ry);
  return [mx + lx * c + lz * s, mz - lx * s + lz * c];
}

function ptInPoly(x, z, poly) {
  if (!poly || poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const xi = poly[i][0], zi = poly[i][1];
    const xj = poly[j][0], zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-12) + xi) inside = !inside;
  }
  return inside;
}

function distToSeg(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1;
  const l2 = dx * dx + dz * dz;
  let t = l2 > 1e-9 ? ((px - x1) * dx + (pz - z1) * dz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
}

function distToPolyEdges(x, z, poly) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const d = distToSeg(x, z, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}

// 从 bGroup 构建世界坐标三角形汤 + (x,z) 均匀网格空间索引（垂直射线只查单格，水平射线步进跨格去重）
function buildTriSoup(bGroup) {
  bGroup.updateMatrixWorld(true);
  const verts = [];
  const meshIdx = [];
  const meshes = [];
  const meshBoxes = [];

  bGroup.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position || !o.material) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.visible === false) return;
    let ancVisible = true;
    for (let p = o; p; p = p.parent) { if (!p.visible) { ancVisible = false; break; } }
    if (!ancVisible || o.geometry.type === 'PlaneGeometry') return;

    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (o.geometry.boundingBox) {
      const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      if (Number.isFinite(b.min.x)) {
        meshBoxes.push({ mesh: o, x0: b.min.x, y0: b.min.y, z0: b.min.z, x1: b.max.x, y1: b.max.y, z1: b.max.z });
      }
    }

    const pos = o.geometry.attributes.position;
    const idx = o.geometry.index;
    const tCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    if (verts.length / 9 > 160000 && tCount > 400) return;
    const mi = meshes.length;
    meshes.push(o);
    const e = o.matrixWorld.elements;
    for (let t = 0; t < tCount; t += 1) {
      for (let k = 0; k < 3; k += 1) {
        const vi = idx ? idx.getX(t * 3 + k) : t * 3 + k;
        const lx = pos.getX(vi), ly = pos.getY(vi), lz = pos.getZ(vi);
        verts.push(
          e[0] * lx + e[4] * ly + e[8] * lz + e[12],
          e[1] * lx + e[5] * ly + e[9] * lz + e[13],
          e[2] * lx + e[6] * ly + e[10] * lz + e[14],
        );
      }
      meshIdx.push(mi);
    }
  });

  const n = meshIdx.length;
  const v = new Float32Array(verts);
  const mi = new Int32Array(meshIdx);
  const bb = new Float32Array(n * 6);
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < n; i += 1) {
    const p = i * 9;
    const ax = v[p], ay = v[p + 1], az = v[p + 2];
    const bx = v[p + 3], by = v[p + 4], bz = v[p + 5];
    const cx = v[p + 6], cy = v[p + 7], cz = v[p + 8];
    const b = i * 6;
    const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx);
    const z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz);
    bb[b] = x0; bb[b + 1] = Math.min(ay, by, cy); bb[b + 2] = z0;
    bb[b + 3] = x1; bb[b + 4] = Math.max(ay, by, cy); bb[b + 5] = z1;
    if (x0 < minX) minX = x0;
    if (z0 < minZ) minZ = z0;
    if (x1 > maxX) maxX = x1;
    if (z1 > maxZ) maxZ = z1;
  }

  const cell = 4.0;
  const gx0 = Math.floor((minX - 1) / cell), gz0 = Math.floor((minZ - 1) / cell);
  const gw = Math.max(1, Math.ceil((maxX + 1) / cell) - gx0 + 1);
  const gd = Math.max(1, Math.ceil((maxZ + 1) / cell) - gz0 + 1);
  const buckets = new Array(gw * gd).fill(null);
  const bigTris = [];
  if (n > 0 && Number.isFinite(gw) && gw * gd < 3000000) {
    for (let i = 0; i < n; i += 1) {
      const b = i * 6;
      const ix0 = Math.max(0, Math.floor(bb[b] / cell) - gx0);
      const iz0 = Math.max(0, Math.floor(bb[b + 2] / cell) - gz0);
      const ix1 = Math.min(gw - 1, Math.floor(bb[b + 3] / cell) - gx0);
      const iz1 = Math.min(gd - 1, Math.floor(bb[b + 5] / cell) - gz0);
      if ((ix1 - ix0 + 1) * (iz1 - iz0 + 1) > 225) { bigTris.push(i); continue; }
      for (let gz = iz0; gz <= iz1; gz += 1) {
        for (let gx = ix0; gx <= ix1; gx += 1) {
          const k = gz * gw + gx;
          if (!buckets[k]) buckets[k] = [];
          buckets[k].push(i);
        }
      }
    }
  }

  return {
    v, bb, mi, n, meshes, meshBoxes, buckets, bigTris, cell, gx0, gz0, gw, gd,
    stamp: new Int32Array(n), stampId: 0, candOut: new Int32Array(120000),
  };
}

function collectRayCandidates(soup, ox, oz, dx, dz, maxT) {
  const { cell, gx0, gz0, gw, gd, buckets, bigTris, stamp, candOut } = soup;
  soup.stampId += 1;
  const st = soup.stampId;
  let cnt = 0;
  const pushArr = (arr) => {
    if (!arr) return;
    for (let k = 0; k < arr.length; k += 1) {
      const ti = arr[k];
      if (stamp[ti] === st) continue;
      stamp[ti] = st;
      if (cnt < candOut.length) candOut[cnt++] = ti;
    }
  };
  const l2 = Math.hypot(dx, dz);
  if (l2 < 1e-6) {
    const ix = Math.floor(ox / cell) - gx0, iz = Math.floor(oz / cell) - gz0;
    if (ix >= 0 && ix < gw && iz >= 0 && iz < gd) pushArr(buckets[iz * gw + ix]);
    for (let k = 0; k < bigTris.length; k += 1) {
      const ti = bigTris[k];
      if (stamp[ti] !== st) { stamp[ti] = st; if (cnt < candOut.length) candOut[cnt++] = ti; }
    }
    return cnt;
  }
  const ux = dx / l2, uz = dz / l2;
  const step = cell * 0.42;
  const steps = Math.ceil(maxT / step) + 1;
  for (let s = 0; s <= steps; s += 1) {
    const t = Math.min(maxT, s * step);
    const px = ox + ux * t, pz = oz + uz * t;
    const ix = Math.floor(px / cell) - gx0, iz = Math.floor(pz / cell) - gz0;
    if (ix >= 0 && ix < gw && iz >= 0 && iz < gd) pushArr(buckets[iz * gw + ix]);
  }
  for (let k = 0; k < bigTris.length; k += 1) {
    const ti = bigTris[k];
    if (stamp[ti] !== st) { stamp[ti] = st; if (cnt < candOut.length) candOut[cnt++] = ti; }
  }
  return cnt;
}

// Möller–Trumbore 双面射线求交（空间网格候选集加速 + 射线段 AABB 预剪枝）
function raySoup(soup, ox, oy, oz, dx, dy, dz, maxT, onlySet = null, ignoreMesh = null) {
  const ex = ox + dx * maxT, ey = oy + dy * maxT, ez = oz + dz * maxT;
  const sx0 = Math.min(ox, ex), sx1 = Math.max(ox, ex);
  const sy0 = Math.min(oy, ey), sy1 = Math.max(oy, ey);
  const sz0 = Math.min(oz, ez), sz1 = Math.max(oz, ez);
  const cnt = collectRayCandidates(soup, ox, oz, dx, dz, maxT);
  const { v, bb, candOut } = soup;
  let bestT = maxT, bestI = -1;
  for (let ci = 0; ci < cnt; ci += 1) {
    const i = candOut[ci];
    if (onlySet && !onlySet.has(i)) continue;
    const m = soup.meshes[soup.mi[i]];
    if (!m.visible || (ignoreMesh && ignoreMesh.has(m))) continue;
    const b = i * 6;
    if (bb[b + 3] < sx0 || bb[b] > sx1 || bb[b + 4] < sy0 || bb[b + 1] > sy1 || bb[b + 5] < sz0 || bb[b + 2] > sz1) continue;
    const p = i * 9;
    const ax = v[p], ay = v[p + 1], az = v[p + 2];
    const e1x = v[p + 3] - ax, e1y = v[p + 4] - ay, e1z = v[p + 5] - az;
    const e2x = v[p + 6] - ax, e2y = v[p + 7] - ay, e2z = v[p + 8] - az;
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-8) continue;
    const inv = 1 / det;
    const svx = ox - ax, svy = oy - ay, svz = oz - az;
    const u = (svx * px + svy * py + svz * pz) * inv;
    if (u < -1e-5 || u > 1.00001) continue;
    const qx = svy * e1z - svz * e1y, qy = svz * e1x - svx * e1z, qz = svx * e1y - svy * e1x;
    const w = (dx * qx + dy * qy + dz * qz) * inv;
    if (w < -1e-5 || u + w > 1.00001) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t > 1e-3 && t < bestT) { bestT = t; bestI = i; }
  }
  if (bestI < 0) return null;
  const p = bestI * 9;
  const ax = v[p], ay = v[p + 1], az = v[p + 2];
  const e1x = v[p + 3] - ax, e1y = v[p + 4] - ay, e1z = v[p + 5] - az;
  const e2x = v[p + 6] - ax, e2y = v[p + 7] - ay, e2z = v[p + 8] - az;
  const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
  const nl = Math.hypot(nx, ny, nz) || 1;
  return { t: bestT, x: ox + dx * bestT, y: oy + dy * bestT, z: oz + dz * bestT, nx: nx / nl, ny: ny / nl, nz: nz / nl, ti: bestI, mesh: soup.meshes[soup.mi[bestI]] };
}

const _b9RayCam = new THREE.PerspectiveCamera(); // 非 null 的相机供 Sprite.raycast 读取 camera.matrixWorld 防抛异常
_b9RayCam.updateMatrixWorld(true);

function collectRayMeshes(root, out = [], seen = new Set()) {
  const walk = (o) => {
    if (!o || seen.has(o)) return;
    seen.add(o);
    if (!o.visible) return;
    if (o.isMesh && !o.isSkinnedMesh && o.geometry?.attributes?.position) out.push(o);
    for (const ch of o.children || []) walk(ch);
  };
  walk(root);
  return out;
}

// 逐 Mesh 容错射线求交（每个 mesh 独立 try/catch，绝不因单个异常对象导致整批 hits 丢失），返回最近的 N 个有效命中
function safeRaycastNearest(meshes, origin, dir, far, maxKeep = 4, filterFn = null) {
  const rc = new THREE.Raycaster(origin, dir, 0.02, far);
  rc.camera = _b9RayCam;
  const all = [];
  for (let i = 0; i < meshes.length; i += 1) {
    const m = meshes[i];
    if (!m.visible) continue;
    try {
      const hs = rc.intersectObject(m, false);
      for (let j = 0; j < hs.length; j += 1) {
        const h = hs[j];
        if (!h || !Number.isFinite(h.distance) || h.distance <= 0.02) continue;
        if (!effMeshVisible(h.object)) continue;
        if (filterFn && !filterFn(h)) continue;
        all.push(h);
      }
    } catch (e) { /* 跳过单个不可求交对象 */ }
  }
  all.sort((a, b) => a.distance - b.distance);
  return maxKeep ? all.slice(0, maxKeep) : all;
}

function effMeshVisible(o) {
  for (let p = o; p; p = p.parent) {
    if (!p.visible) return false;
    if (p.userData && (p.userData.b9CanopyReplaced || p.userData.b9CanopyTrimHidden || p.userData.b9CanopyPostHidden)) return false;
  }
  const m = o.material;
  if (Array.isArray(m)) return m.some((mm) => mm && mm.visible !== false);
  return !m || m.visible !== false;
}

const B9_SELF_KEYS = new Set(['eave_corner_jiangnan', 'republican_dormer', 'entry_canopy_modern', 'column_capital_classic', 'balustrade_stone_seg', 'roof_skylight_prism', 'roof_water_tank', 'campus_wayfinding_sign', 'planter_granite_box']);

// 上方精确净空 + 外扩安全边距：对校区级三角形空间索引（含 InstancedMesh 展开、不含本批 9 件构件）做局部盒 SAT 精确求交。
// 与稀疏射线不同，SAT 对圆罐边缘新月区、细桅杆/斜拉索、高出 yDeck+6m 的球体天线等均 100% 不漏检，且无网格合并 AABB 误杀。
function hasOverheadObstacles(rec, wx, wz, ry, halfW, halfD, yDeck, heightClear) {
  const soup = rec._campusTriIndex;
  if (!soup) return false;
  const yMinOff = 0.065, yMaxOff = Math.max(yMinOff + 0.2, heightClear || 1.45);
  const cy = yDeck + (yMinOff + yMaxOff) * 0.5, hy = (yMaxOff - yMinOff) * 0.5;
  return triIndexBoxClash(soup, wx, cy, wz, ry, halfW, hy, halfD);
}

function overlapsBox(box, x0, y0, z0, x1, y1, z1, pad = 0) {
  return !(box.x1 < x0 - pad || box.x0 > x1 + pad || box.y1 < y0 - pad || box.y0 > y1 + pad || box.z1 < z0 - pad || box.z0 > z1 + pad);
}

function bGroupHasPreciseCanopy(bGroup) {
  let found = false;
  bGroup.traverse((o) => { if (o.userData && o.userData.b9PreciseCanopy) found = true; });
  return found;
}

// 非 GLB 旗舰判定：bGroup 子树不含 getCachedBlenderModelSync 克隆资产标记
function signedRingAreaLocal(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    s += x1 * z2 - x2 * z1;
  }
  return s * 0.5;
}

export function isBlenderHeroGroup(bGroup) {
  let found = false;
  bGroup.traverse((o) => { if (o.userData && o.userData.blenderAssetKey) found = true; });
  return found;
}

// 屋顶真实平台探测：在 ring 内撒栅格点向下打射线，以众数高度识别大面积屋面平台（不受标称高度米偏差与女儿墙顶干扰）
function findRoofDeckGrid(rec, soup) {
  const { height, ring, building } = rec;
  const holes = building.内院 || [];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const pt of ring) {
    minX = Math.min(minX, pt[0]); maxX = Math.max(maxX, pt[0]);
    minZ = Math.min(minZ, pt[1]); maxZ = Math.max(maxZ, pt[1]);
  }
  let step = 1.7;
  const estCount = Math.ceil((maxX - minX) / step) * Math.ceil((maxZ - minZ) / step);
  if (estCount > 1600) step *= Math.sqrt(estCount / 1600);

  const samples = [];
  const buckets = new Map();
  for (let x = minX + step * 0.5; x <= maxX - 0.2; x += step) {
    for (let z = minZ + step * 0.5; z <= maxZ - 0.2; z += step) {
      if (!ptInPoly(x, z, ring) || distToPolyEdges(x, z, ring) < 0.35) continue;
      if (holes.some((h) => ptInPoly(x, z, h))) continue;
      const hit = raySoup(soup, x, height + 16.0, z, 0, -1, 0, 34.0);
      if (!hit || Math.abs(hit.ny) < 0.975) continue;
      if (hit.y < height - 2.8 || hit.y > height + 12.0) continue;
      const key = Math.round(hit.y * 4); // 0.25m 桶
      let bk = buckets.get(key);
      if (!bk) { bk = { cnt: 0, sy: 0, pts: [] }; buckets.set(key, bk); }
      bk.cnt += 1; bk.sy += hit.y; bk.pts.push([x, hit.y, z]);
      samples.push([x, hit.y, z]);
    }
  }
  if (!samples.length) return [];
  let best = null;
  for (const bk of buckets.values()) {
    if (!best || bk.cnt > best.cnt || (bk.cnt === best.cnt && bk.sy < best.sy)) best = bk;
  }
  if (!best || best.cnt < 4) return [];
  const yMain = best.sy / best.cnt;
  // 合并与主平台同标高（±0.10m）的点作为候选池，并带邻居间距信息
  const pool = best.pts.filter((pt) => Math.abs(pt[1] - yMain) <= 0.12);
  return pool;
}

// 平顶落面探测：候选池内以 9 点共面射线落面 + 8 角退距 + 15 点上方垂直净空射线（不被整圈女儿墙 AABB 误杀）+ HVAC/已放构件避让
function findFlatSpots(rec, soup, opts) {
  const { halfW0, halfD0, heightClear, maxCount, minSep, inset } = opts;
  const { obb, ring, roofHvacSpots, b9PlacedBoxes } = rec;
  const ry = -obb.angle;
  const cosA = Math.cos(ry), sinA = Math.sin(ry);
  const fxs = [1, 0.86, 0.74];

  for (const sc of fxs) {
    const halfW = halfW0 * sc, halfD = halfD0 * sc;
    const ix = halfW - 0.12, iz = halfD - 0.12;
    const ex = halfW * Math.abs(cosA) + halfD * Math.abs(sinA);
    const ez = halfW * Math.abs(sinA) + halfD * Math.abs(cosA);
    const pool = rec.deckPool || (rec.deckPool = findRoofDeckGrid(rec, soup));
    if (!pool.length) return [];

    // 候选池中心
    let cxSum = 0, czSum = 0;
    for (const p of pool) { cxSum += p[0]; czSum += p[2]; }
    const mxC = cxSum / pool.length, mzC = czSum / pool.length;
    const sorted = [...pool].sort((a, b) => (Math.hypot(a[0] - mxC, a[2] - mzC) - Math.hypot(b[0] - mxC, b[2] - mzC)));

    const items = [];
    for (const candPt of sorted) {
      if (items.length >= maxCount) break;
      const [wx, wz] = [candPt[0], candPt[2]];

      // 轮廓内缩退距（避开内院与女儿墙内缘）+ 已放置构件中心距
      let inside = true;
      for (const ox of [-ix, 0, ix]) {
        for (const oz of [-iz, 0, iz]) {
          const [px, pz] = localXZ(wx, wz, ry, ox, oz);
          if (!ptInPoly(px, pz, ring) || distToPolyEdges(px, pz, ring) < inset) { inside = false; break; }
        }
        if (!inside) break;
      }
      if (!inside) continue;

      // 9 点共面屋顶板高程
      let sumY = 0, minY = Infinity, maxY = -Infinity, ok = true;
      for (const ox of [-ix, 0, ix]) {
        for (const oz of [-iz, 0, iz]) {
          const [px, pz] = localXZ(wx, wz, ry, ox, oz);
          const hit = raySoup(soup, px, candPt[1] + 1.8, pz, 0, -1, 0, 3.6);
          if (!hit || Math.abs(hit.ny) < 0.975) { ok = false; break; }
          sumY += hit.y; minY = Math.min(minY, hit.y); maxY = Math.max(maxY, hit.y);
        }
        if (!ok) break;
      }
      if (!ok) continue;
      const yDeck = sumY / 9;
      if (maxY - minY > 0.035) continue;

      // 15 点上方净空：从构件顶上方往下打到屋面，任何点在 yDeck+0.10 以上碰到凸起物即视为被占用
      // 使用 THREE.Raycaster 覆盖 bGroup 内全部 Mesh 与 InstancedMesh（含 Instanced 格栅梁），确保上方 6m 无压顶梁架
      const clearAbove = !hasOverheadObstacles(rec, wx, wz, ry, halfW, halfD, yDeck, heightClear);
      if (!clearAbove) continue;

      // HVAC 点位与已放置 B9 屋顶构件精确避让
      let clash = false;
      const vx0 = wx - ex, vx1 = wx + ex, vz0 = wz - ez, vz1 = wz + ez, vy1 = yDeck + heightClear;
      for (const u of roofHvacSpots || []) {
        const hx = (u.sx || 2) * 0.5 + 0.75, hz = (u.sz || 2) * 0.5 + 0.75;
        const uy0 = u.y - (u.sy || 1.3) * 0.5, uy1 = u.y + (u.sy || 1.3) * 0.5;
        if (overlapsBox({ x0: u.x - hx, x1: u.x + hx, y0: uy0, y1: uy1, z0: u.z - hz, z1: u.z + hz }, vx0, yDeck, vz0, vx1, vy1, vz1, 0)) { clash = true; break; }
      }
      if (clash) continue;
      for (const b of b9PlacedBoxes) {
        if (overlapsBox(b, vx0, yDeck - 0.4, vz0, vx1, vy1 + 0.4, vz1, 0.95)) { clash = true; break; }
      }
      if (clash) continue;
      for (const it of items) {
        if (Math.hypot(it.x - wx, it.z - wz) < minSep) { clash = true; break; }
      }
      if (clash) continue;

      items.push({ x: wx, y: yDeck - 0.004, z: wz, rotY: ry, sx: Number(sc.toFixed(3)), sy: 1, sz: Number(sc.toFixed(3)) });
      b9PlacedBoxes.push({ x0: vx0, x1: vx1, y0: yDeck, y1: vy1, z0: vz0, z1: vz1 });
    }
    if (items.length) return items;
  }
  return [];
}

// 坡屋面共面三角面聚类（法向分桶哈希索引，复杂度 O(N)，避免碎瓦面产生上万簇时 O(N×K) 卡死主线程）
function extractSlopeClusters(soup, height) {
  const { v, n } = soup;
  const clusters = [];
  const binMap = new Map();
  const binKey = (ix, iy, iz) => ix + ',' + iy + ',' + iz;

  for (let i = 0; i < n; i += 1) {
    const m = soup.meshes[soup.mi[i]];
    if (!m.visible) continue;
    const p = i * 9;
    const ax = v[p], ay = v[p + 1], az = v[p + 2];
    const e1x = v[p + 3] - ax, e1y = v[p + 4] - ay, e1z = v[p + 5] - az;
    const e2x = v[p + 6] - ax, e2y = v[p + 7] - ay, e2z = v[p + 8] - az;
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz);
    const area = len * 0.5;
    if (area < 0.08) continue;
    nx /= len; ny /= len; nz /= len;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    if (ny < 0.30 || ny > 0.962) continue;
    const cx = (ax + v[p + 3] + v[p + 6]) / 3, cy = (ay + v[p + 4] + v[p + 7]) / 3, cz = (az + v[p + 5] + v[p + 8]) / 3;
    if (cy < height - 1.8 || cy > height + 26) continue;
    const d = nx * cx + ny * cy + nz * cz;

    const ix = Math.round(nx * 10), iy = Math.round(ny * 10), iz = Math.round(nz * 10);
    let hitC = null;
    for (let dx = -1; dx <= 1 && !hitC; dx += 1) {
      for (let dy = -1; dy <= 1 && !hitC; dy += 1) {
        for (let dz = -1; dz <= 1 && !hitC; dz += 1) {
          const arr = binMap.get(binKey(ix + dx, iy + dy, iz + dz));
          if (!arr) continue;
          for (let k = 0; k < arr.length; k += 1) {
            const c = arr[k];
            if (c.nx * nx + c.ny * ny + c.nz * nz < 0.992) continue;
            if (Math.abs(nx * c.cx + ny * c.cy + nz * c.cz - c.d) > 0.32) continue;
            hitC = c;
            break;
          }
        }
      }
    }
    if (hitC) {
      const na = hitC.area + area;
      hitC.nx = (hitC.nx * hitC.area + nx * area) / na;
      hitC.ny = (hitC.ny * hitC.area + ny * area) / na;
      hitC.nz = (hitC.nz * hitC.area + nz * area) / na;
      const nl = Math.hypot(hitC.nx, hitC.ny, hitC.nz) || 1;
      hitC.nx /= nl; hitC.ny /= nl; hitC.nz /= nl;
      hitC.area = na;
      hitC.sx += cx * area; hitC.sy += cy * area; hitC.sz += cz * area;
      hitC.d = (hitC.sx * hitC.nx + hitC.sy * hitC.ny + hitC.sz * hitC.nz) / Math.max(1e-6, hitC.area);
      if (hitC.pts.length < 900) hitC.pts.push([ax, ay, az], [v[p + 3], v[p + 4], v[p + 5]], [v[p + 6], v[p + 7], v[p + 8]]);
      hitC.triSet.add(i); // 所有同坡面三角形索引全量入集，保证 9 点共面射线核验不漏小瓦面
    } else {
      const c = { nx, ny, nz, d, area, cx, cy, cz, sx: cx * area, sy: cy * area, sz: cz * area, triSet: new Set([i]), pts: [[ax, ay, az], [v[p + 3], v[p + 4], v[p + 5]], [v[p + 6], v[p + 7], v[p + 8]]] };
      clusters.push(c);
      const key = binKey(ix, iy, iz);
      let arr = binMap.get(key);
      if (!arr) { arr = []; binMap.set(key, arr); }
      arr.push(c);
    }
  }
  return clusters.filter((c) => c.area >= 6).map((c) => ({ ...c, cx: c.sx / c.area, cy: c.sy / c.area, cz: c.sz / c.area }));
}

function mountDormersOnRecord(rec, soup, clusters) {
  if (!hasB9Subs('republican_dormer', ['wall', 'trim', 'roof', 'glass'])) return;
  if (rec.fillRatio < 0.74 || rec.height < 5.8 || rec.obb.length < 7.5 || rec.obb.width < 7.0) return;
  const cat = rec.building.分类 || '';
  const nm = rec.building.名称 || '';
  if (!['教学办公', '宿舍生活', '图书馆与地标'].includes(cat)) return;
  if (AUX_NAME_RE.test(nm) || /体育馆|运动馆|食堂|餐厅/.test(nm)) return;
  if (!['hip', 'gable', 'dorm_gable_warm', 'dorm_hip', 'dorm_hip_warm', 'courtyard_slate'].includes(rec.roofType)) return;

  const placed = [];
  const maxTotal = 4;
  const sorted = clusters.filter((c) => {
    const tanS = Math.hypot(c.nx, c.nz) / c.ny;
    return tanS >= 0.22 && tanS <= 0.72;
  }).sort((a, b) => b.area - a.area);

  // 建立坡面三角形到 mesh 的映射，用于排除坡面自身而检测烟囱/天窗等凸出物碰撞
  const slopeMeshesOf = (c) => {
    if (!c._meshes) {
      const ms = new Set();
      for (const ti of c.triSet) ms.add(soup.meshes[soup.mi[ti]]);
      c._meshes = ms;
    }
    return c._meshes;
  };

  for (const c of sorted) {
    if (placed.length >= maxTotal) break;
    const tanS = Math.hypot(c.nx, c.nz) / c.ny;
    const hl = Math.hypot(c.nx, c.nz) || 1;
    const dirX = c.nx / hl, dirZ = c.nz / hl; // 顺坡向下的水平朝向（虎窗局部 +Z 朝檐外）
    const ry = Math.atan2(dirX, dirZ);
    const tx = -dirZ, tz = dirX; // 顺檐口水平切向
    const slopeItems = [];
    const myMeshes = slopeMeshesOf(c);

    for (const off of [0, -3.2, 3.2, -6.2, 6.2, -9.0, 9.0, -12.0, 12.0]) {
      for (const sOff of [0, -0.8, 0.8, -1.5, 1.5]) {
        if (placed.length + slopeItems.length >= maxTotal || slopeItems.length >= 2) break;
        // 质心沿坡向微调后作为虎窗水平中心参考（随后以原点中心落位）
        const cx = c.cx + tx * off + dirX * sOff, cz = c.cz + tz * off + dirZ * sOff;
        let ok = true;
        for (const lx of [-1.12, 0, 1.12]) {
          for (const lz of [-1.10, 0, 1.05]) {
            const [px, pz] = localXZ(cx, cz, ry, lx, lz);
            const yPlane = (c.d - c.nx * px - c.nz * pz) / c.ny;
            const hit = raySoup(soup, px, yPlane + 3.4, pz, 0, -1, 0, 6.8, c.triSet);
            if (!hit || Math.abs(hit.y - yPlane) > 0.11) { ok = false; break; }
          }
          if (!ok) break;
        }
        if (!ok) continue;

        // 前墙线 z_local=+0.90 处坡面高程，虎窗原点埋其下 6cm → 窗洞 y∈[0.26,1.20] 全部高出坡面 20–114cm
        const fwx = cx + dirX * 0.90, fwz = cz + dirZ * 0.90;
        const yFrontSurf = (c.d - c.nx * fwx - c.nz * fwz) / c.ny;
        const yOrigin = yFrontSurf - 0.06;
        const backRise = 0.06 + tanS * 2.02; // 背端 z=-1.12 处主坡相对原点抬升
        if (backRise > 1.58) continue;

        // 非坡面凸出物（天窗/烟囱/屋面水箱/邻墙）不得侵入虎窗主体包络
        const cosR = Math.cos(ry), sinR = Math.sin(ry);
        const hxL = 1.15, hzL = 1.12;
        const ex = hxL * Math.abs(cosR) + hzL * Math.abs(sinR);
        const ez = hxL * Math.abs(sinR) + hzL * Math.abs(cosR);
        let clash = false;
        for (const mb of soup.meshBoxes) {
          const m = mb.mesh;
          if (!m.visible || myMeshes.has(m)) continue;
          // 仅拦截在虎窗高度带内明显高出坡面的异物（屋面以下楼板墙体忽略）
          if (mb.y1 <= yOrigin + 1.12 || mb.y0 >= yOrigin + 1.92) continue;
          if (overlapsBox(mb, cx - ex, yOrigin + 1.12, cz - ez, cx + ex, yOrigin + 1.92, cz + ez, -0.04)) { clash = true; break; }
        }
        if (clash) continue;
        for (const p of placed.concat(slopeItems)) {
          if (Math.hypot(p.x - cx, p.z - cz) < 3.8) { clash = true; break; }
        }
        if (clash) continue;
        for (const b of rec.b9PlacedBoxes) {
          if (overlapsBox(b, cx - ex, yOrigin, cz - ez, cx + ex, yOrigin + 2.0, cz + ez, 0.35)) { clash = true; break; }
        }
        if (clash) continue;

        slopeItems.push({ x: cx, y: yOrigin, z: cz, rotY: ry, sx: 1, sy: 1, sz: 1 });
        rec.b9PlacedBoxes.push({ cx, cz, x0: cx - ex, x1: cx + ex, y0: yOrigin, y1: yOrigin + 2.0, z0: cz - ez, z1: cz + ez });
      }
    }
    queueB9Unit(rec.b9Root, 'republican_dormer', slopeItems);
    for (const it of slopeItems) placed.push(it);
  }
}

// 江南飞檐翘角：仅挂真实 createHipRoof 直线四坡顶外檐角（非索引 24 顶点几何精确识别，排除自带翘翼的异形曲面顶与 GLB 子模型）。
// 外指方向取该外檐角两条相邻檐边的外角平分线（45° 角平分对称），固定 sx=sz=1.0, sy=0.85；
// 在真实三角形汤 soup 上做垂直射线验证：翼缘外侧贴坡（悬空间隙 <=4.5cm）、瓦面不被上方邻坡/凸出物穿出、外挑尖伸入檐外开敞净空；
// 按对称 4 角或对称 2 角成组配置，并将占位盒写入 rec.b9PlacedBoxes 供后续老虎窗避让。
const EAVE_SAMPLE_ROWS = (() => {
  const arr = [];
  const us = [0, 0.06, 0.14, 0.22, 0.32, 0.42, 0.52, 0.64, 0.76, 0.88, 1.0];
  for (const u of us) {
    const sm = -0.9 + 2.7 * u;
    const halfW = 0.62 - 0.47 * u;
    const ySpine = 0.16 + 0.18 * u + 0.66 * (u ** 2.4);
    for (const f of [-1, -0.5, 0, 0.5, 1]) {
      arr.push({
        u, f,
        lx: (sm + halfW * f) * Math.SQRT1_2,
        lz: (sm - halfW * f) * Math.SQRT1_2,
        dyBot: ySpine - 0.46 * halfW * Math.abs(f) + 0.06 * u * u * f * f - 0.10,
        tipRow: u >= 0.88,
      });
    }
  }
  return arr;
})();

function isGreyTileRoofMaterial(mat) {
  if (!mat || !mat.map || !mat.map.image) return false;
  if (mat.userData && typeof mat.userData.b9GreyTile === 'boolean') return mat.userData.b9GreyTile;
  let ok = false;
  try {
    const img = mat.map.image;
    if (img.width >= 8 && img.height >= 8) {
      const cv = document.createElement('canvas');
      cv.width = 16; cv.height = 16;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0, 16, 16);
      const data = ctx.getImageData(0, 0, 16, 16).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < data.length; i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; n += 1; }
      r /= n; g /= n; b /= n;
      const spread = Math.max(r, g, b) - Math.min(r, g, b);
      const lum = (r + g + b) / 3;
      ok = spread < 38 && lum < 185; // 灰/黛色瓦（排除红瓦与彩钢）
    }
  } catch (e) { ok = false; }
  if (!mat.userData) mat.userData = {};
  mat.userData.b9GreyTile = ok;
  return ok;
}

function extractCreateHipRoofInfo(hm) {
  const geo = hm.geometry;
  if (!geo || geo.index || !geo.attributes || !geo.attributes.position) return null;
  const pos = geo.attributes.position;
  if (pos.count !== 24) return null;
  const uniq = [];
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (!uniq.some((p) => Math.abs(p[0] - x) < 1e-3 && Math.abs(p[1] - y) < 1e-3 && Math.abs(p[2] - z) < 1e-3)) {
      uniq.push([x, y, z]);
    }
  }
  if (uniq.length !== 6 || maxY - minY < 1.1) return null;
  const eaveLocal = uniq.filter((p) => Math.abs(p[1] - minY) < 1e-3);
  const ridgeLocal = uniq.filter((p) => Math.abs(p[1] - maxY) < 1e-3);
  if (eaveLocal.length !== 4 || ridgeLocal.length !== 2) return null;
  let hl = 0, hw = 0;
  for (const p of uniq) { hl = Math.max(hl, Math.abs(p[0])); hw = Math.max(hw, Math.abs(p[2])); }
  if (hl < 2.4 || hw < 2.2) return null;
  if (!eaveLocal.every((p) => Math.abs(Math.abs(p[0]) - hl) < 1e-2 && Math.abs(Math.abs(p[2]) - hw) < 1e-2)) return null;
  if (!ridgeLocal.every((p) => Math.abs(p[0]) < 1e-2 || Math.abs(p[2]) < 1e-2)) return null;
  const invMat = hm.matrixWorld.clone().invert();
  const byQ = {};
  for (const p of eaveLocal) {
    const v = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(hm.matrixWorld);
    const q = (p[0] >= 0 ? 1 : 0) | (p[2] >= 0 ? 2 : 0);
    byQ[q] = { x: v.x, y: v.y, z: v.z, q };
  }
  return { hm, hl, hw, roofH: maxY - minY, invMat, byQ };
}

function mountEaveCornersOnRecord(rec, soup) {
  if (!hasB9Subs('eave_corner_jiangnan', ['tiles', 'ridge'])) return;
  const rt = String(rec.roofType || '');
  const bName = String(rec.building.名称 || '');
  if (rt === 'blue_shed' || rt.startsWith('flat')) { rec.diag.eaveDiag = { roofs: 0, placed: 0, skip: 'roofType' }; return; }
  if (/学生公寓|青年教师公寓|沁苑/.test(bName) || AUX_NAME_RE.test(bName)) { rec.diag.eaveDiag = { roofs: 0, placed: 0, skip: 'name' }; return; }
  const hmList = [];
  rec.bGroup.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.visible) return;
    for (let p = o; p; p = p.parent) {
      if (!p.visible) return;
      if (p !== o && p.userData && p.userData.blenderAssetKey) return;
    }
    if (hmList.length >= 24) return;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    // 仅挂黛瓦/小青瓦等灰黑色瓦屋面，红瓦/彩钢坡顶不配小青瓦嫩戗翘角
    if (!isGreyTileRoofMaterial(mat)) return;
    const info = extractCreateHipRoofInfo(o);
    if (info) hmList.push(info);
  });
  if (!hmList.length) { rec.diag.eaveDiag = { roofs: 0, placed: 0 }; return; }

  const sy = 0.85;
  const d0List = [0.10, 0.15, 0.20, 0.26, 0.33];
  const dyList = [];
  for (let i = 0; i <= 24; i += 1) dyList.push(0.04 + i * 0.01);
  const _lv = new THREE.Vector3();

  // 屋顶檐角候选逐个求最优 (d0, dy)
  const perHm = [];
  for (const info of hmList) {
    const candsByQ = {};
    for (const q of [0, 1, 2, 3]) {
      const c = info.byQ[q];
      const n1 = info.byQ[q ^ 1], n2 = info.byQ[q ^ 2];
      if (!c || !n1 || !n2) continue;
      const l1x = n1.x - c.x, l1z = n1.z - c.z, l2x = n2.x - c.x, l2z = n2.z - c.z;
      const len1 = Math.hypot(l1x, l1z) || 1, len2 = Math.hypot(l2x, l2z) || 1;
      const e1x = l1x / len1, e1z = l1z / len1, e2x = l2x / len2, e2z = l2z / len2;
      if (Math.abs(e1x * e2x + e1z * e2z) > 0.15) continue;
      let bx = -(e1x + e2x), bz = -(e1z + e2z);
      const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
      const rotY = Math.atan2(bx - bz, bx + bz);
      const yEave = c.y;
      let best = null;
      for (const d0 of d0List) {
        const ox = c.x - bx * d0, oz = c.z - bz * d0;
        const samples = [];
        for (const r of EAVE_SAMPLE_ROWS) {
          const [wx, wz] = localXZ(ox, oz, rotY, r.lx, r.lz);
          _lv.set(wx, yEave, wz).applyMatrix4(info.invMat);
          const inFoot = Math.abs(_lv.x) <= info.hl - 0.03 && Math.abs(_lv.z) <= info.hw - 0.03;
          const hit = raySoup(soup, wx, yEave + info.roofH + 6.0, wz, 0, -1, 0, 18.0);
          samples.push({ r, hit, inFoot });
        }
        for (const dy of dyList) {
          const yOrg = yEave + dy;
          let wgMax = -Infinity, cMax = -Infinity, nWingContact = 0, ok = true;
          let failReason = null;
          for (const s of samples) {
            const yBot = yOrg + sy * s.r.dyBot;
            const yTop = yBot + 0.10 * sy;
            const h = s.hit;
            if (s.inFoot) {
              if (!h || h.ny <= 0.25) { failReason = 'noHit'; break; }
              if (h.y < yEave - 1.0 || h.y > yEave + info.roofH + 1.2) { failReason = 'range'; break; }
              const g = yBot - h.y;
              if (Math.abs(s.r.f) > 0.9) {
                if (g > wgMax) wgMax = g;
                if (g >= -0.32 && g <= 0.045) nWingContact += 1;
              } else if (g > cMax) cMax = g;
            } else if (h && h.ny > 0.2 && h.y >= yEave - 0.55) {
              if (s.r.tipRow && h.y > yBot - 0.02) { failReason = 'adjPoke'; break; }
              if (h.y > yTop + 0.02) { failReason = 'adjPoke'; break; }
            }
          }
          if (!failReason && wgMax > 0.045) failReason = 'wg';
          if (!failReason && nWingContact < 2) failReason = 'wingN';
          if (!failReason && cMax > 0.30) failReason = 'cMax';
          if (failReason) continue;
          const score = Math.abs(wgMax) + 0.3 * Math.max(0, cMax) + 0.2 * d0;
          if (!best || score < best.score) {
            best = {
              score,
              q,
              bx, bz,
              item: { x: ox, y: yOrg, z: oz, rotY, sx: 1, sy, sz: 1 },
            };
          }
        }
      }
      if (best) candsByQ[q] = best;
    }
    perHm.push({ info, candsByQ });
  }

  const kept = [];
  let acceptedPairs = 0;
  for (const { candsByQ } of perHm) {
    const avail = [0, 1, 2, 3].filter((q) => Boolean(candsByQ[q]));
    if (avail.length < 2) continue;
    const pairs = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]];
    const options = [];
    if (avail.length === 4) {
      const sumScore = [0, 1, 2, 3].reduce((acc, q) => acc + candsByQ[q].score, 0);
      options.push({ qs: [0, 1, 2, 3], score: -1000 + sumScore }); // 四角完整形制绝对优先
    }
    for (const pr of pairs) {
      if (candsByQ[pr[0]] && candsByQ[pr[1]]) {
        options.push({ qs: pr, score: candsByQ[pr[0]].score + candsByQ[pr[1]].score });
      }
    }
    options.sort((a, b) => a.score - b.score);
    for (const opt of options) {
      // 同一栋内跨屋面檐口互避（间距 <2.6m 视为冲突，整组放弃以保持对称）
      let clash = false;
      const items = opt.qs.map((q) => candsByQ[q].item);
      for (const it of items) {
        if (kept.some((k) => Math.hypot(k.x - it.x, k.z - it.z) < 2.6)) { clash = true; break; }
      }
      if (clash) continue;
      for (const c of opt.qs) {
        const cd = candsByQ[c];
        kept.push(cd.item);
        const it = cd.item;
        // 占位盒（覆盖根部 s=-0.9 至外挑尖 s=+1.85）供老虎窗避让
        const [rx, rz] = localXZ(it.x, it.z, it.rotY, -0.9 * Math.SQRT1_2, -0.9 * Math.SQRT1_2);
        const [tx, tz] = localXZ(it.x, it.z, it.rotY, 1.85 * Math.SQRT1_2, 1.85 * Math.SQRT1_2);
        const xs = [it.x, rx, tx], zs = [it.z, rz, tz];
        for (const f of [-1, 1]) {
          const [ax, az] = localXZ(it.x, it.z, it.rotY, 0, f * 0.66);
          xs.push(ax); zs.push(az);
        }
        rec.b9PlacedBoxes.push({
          x0: Math.min(...xs) - 0.15, x1: Math.max(...xs) + 0.15,
          y0: it.y - 0.30, y1: it.y + 1.15,
          z0: Math.min(...zs) - 0.15, z1: Math.max(...zs) + 0.15,
        });
      }
      acceptedPairs += 1;
      break; // 每个独立屋面 hm 取一组最优对称子集
    }
  }

  rec.diag.eaveDiag = { roofs: hmList.length, pairs: acceptedPairs, placed: kept.length };
  if (kept.length) queueB9Unit(rec.b9Root, 'eave_corner_jiangnan', kept);
}

// 原位替换厚方块悬挑雨棚：隐藏旧厚板、紧贴薄檐线与旧板下顶板细柱，纯钢拉杆玻璃雨棚落在墙面上
function mountExistingThickCanopies(rec, soup) {
  if (!hasB9Subs('entry_canopy_modern', ['frame', 'glass'])) return;
  const b = rec.building;
  const cat = b.分类 || '';
  const nm = b.名称 || '';
  if (!['教学办公', '宿舍生活', '运动休闲', '图书馆与地标'].includes(cat)) return;
  if (AUX_NAME_RE.test(nm)) return;

  const cands = [];
  for (const mb of soup.meshBoxes) {
    const o = mb.mesh;
    if (!o || o.isInstancedMesh || !o.geometry || o.geometry.type !== 'BoxGeometry' || !o.visible) continue;
    const prm = o.geometry.parameters || {};
    const sy = prm.height, sx = prm.width, sz = prm.depth;
    if (!(sy >= 0.20 && sy <= 0.75 && sx >= 3.8 && sx <= 20.5 && sz >= 1.5 && sz <= 7.0)) continue;
    if (sy / Math.min(sx, sz) > 0.45) continue;
    if (mb.y0 < 2.5 || mb.y0 > 6.8) continue;
    const e = o.matrixWorld.elements;
    if (Math.abs(e[5]) < 0.995 || Math.abs(e[1]) > 0.04) continue;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.transparent || m.visible === false) continue;

    // 世界 8 角投影到板局部水平两轴，得到精确中心与外挑轴向
    let ux = e[0], uz = e[2];
    const ul = Math.hypot(ux, uz) || 1;
    ux /= ul; uz /= ul;
    const vx = -uz, vz = ux; // 板局部 +Z 对应的世界水平方向候选
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const px of [mb.x0, mb.x1]) {
      for (const pz of [mb.z0, mb.z1]) {
        const pu = px * ux + pz * uz, pv = px * vx + pz * vz;
        minU = Math.min(minU, pu); maxU = Math.max(maxU, pu);
        minV = Math.min(minV, pv); maxV = Math.max(maxV, pv);
      }
    }
    const W = maxU - minU, D = maxV - minV;
    if (W < 3.6 || D < 1.4 || W / D > 6.8) continue;
    const midU = (minU + maxU) * 0.5, midV = (minV + maxV) * 0.5;
    const scx = ux * midU + vx * midV, scz = uz * midU + vz * midV;

    let dx = vx, dz = vz;
    const outA = !ptInPoly(scx + dx * (D * 0.5 + 2.5), scz + dz * (D * 0.5 + 2.5), rec.ring)
      && ptInPoly(scx - dx * (D * 0.5 + 2.5), scz - dz * (D * 0.5 + 2.5), rec.ring);
    const outB = !ptInPoly(scx - dx * (D * 0.5 + 2.5), scz - dz * (D * 0.5 + 2.5), rec.ring)
      && ptInPoly(scx + dx * (D * 0.5 + 2.5), scz + dz * (D * 0.5 + 2.5), rec.ring);
    if (outB && !outA) { dx = -dx; dz = -dz; } else if (!outA && !outB) continue;

    // 下方通透检测（排除连续阳台：阳台下方必有下层阳台板被射线打到）
    const ignoreSelf = new Set([o]);
    let openBelow = 0;
    const spanU = Math.min(W * 0.28, 2.8);
    for (const fu of [-spanU, 0, spanU]) {
      for (const fv of [0, D * 0.22]) {
        const px = scx + ux * fu + dx * fv, pz = scz + uz * fu + dz * fv;
        const h = raySoup(soup, px, mb.y0 - 0.04, pz, 0, -1, 0, 5.0, null, ignoreSelf);
        if (!h || h.t >= 2.3) openBelow += 1;
      }
    }
    if (openBelow < 4) continue;
    cands.push({ o, W, D, scx, scz, yMin: mb.y0, yMax: mb.y1, dx, dz, boxX0: mb.x0, boxX1: mb.x1, boxZ0: mb.z0, boxZ1: mb.z1, ux, uz });
  }

  // 优先挑靠近 obb 中心宽 6–19m 的标准入口雨棚（避免选中转角小门斗）
  cands.sort((a, b) => {
    const da = Math.hypot(a.scx - rec.obb.cx, a.scz - rec.obb.cz) - Math.abs(a.W - 10) * 1.5;
    const db = Math.hypot(b.scx - rec.obb.cx, b.scz - rec.obb.cz) - Math.abs(b.W - 10) * 1.5;
    return da - db;
  });

  let replaced = 0;
  for (const cand of cands) {
    if (replaced >= 1) break;
    const { o, W, D, scx, scz, yMin, yMax, dx, dz, ux, uz } = cand;
    const ignoreSlab = new Set([o]);
    // 沿 -d 向墙内水平打射线量取墙面真实位置（取左右 3 点中位，防门洞凹入误判）
    const wallProjs = [];
    for (const fu of [-Math.min(W * 0.25, 2.4), 0, Math.min(W * 0.25, 2.4)]) {
      const wx0 = scx + ux * fu + dx * 1.0, wz0 = scz + uz * fu + dz * 1.0;
      const h = raySoup(soup, wx0, yMin - 0.55, wz0, -dx, 0, -dz, 12.0, null, ignoreSlab);
      if (h) wallProjs.push(((h.x - scx) * dx + (h.z - scz) * dz));
    }
    if (wallProjs.length < 2) continue;
    wallProjs.sort((a, b) => a - b);
    const wallProj = wallProjs[Math.floor(wallProjs.length / 2)];
    const projDepth = D * 0.5 - wallProj; // 原板自墙面外挑深度（相对板中心）
    if (wallProj > -0.15 || wallProj < -8.0 || projDepth < 1.2) continue;

    // 单模块进深按 projDepth 适配（允许雨棚在原外挑基础上适度外挑至 2.2–4.6m，更有玻璃雨棚舒展感）
    const targetProj = Math.max(projDepth, Math.min(3.4, projDepth * 1.25 + 0.4));
    const szS = Math.max(0.62, Math.min(1.85, (targetProj + 0.08) / 3.06)); // 使槽钢背 -1.56*sz 略嵌墙、前滴水唇伸出 targetProj
    const sxS = Math.max(0.55, Math.min(1.80, W / 8.0));
    // 模型墙锚槽钢中心 z_local=-1.48、后缘 -1.56；令槽钢背落在墙面内 4cm（局部坐标 z_wall_local = -0.04*szS 相对新原点）
    const sOrig = wallProj - 0.04 + 1.56 * szS;
    const ox = scx + dx * sOrig, oz = scz + dz * sOrig;
    const oy = yMin - 1.14; // 钢梁底 y_local=1.14 对齐原雨棚板底 yMin
    const rotY = Math.atan2(dx, dz);

    // 墙锚槽钢上下节点射线校验：左右 ±2.72*sxS 槽钢墙表面须落在 [-1.555, -1.39] 区间内
    let anchorsOk = true;
    for (const sxSign of [-1, 1]) {
      for (const ay of [oy + 0.24, oy + 0.68]) {
        const [rx0, rz0] = localXZ(ox, oz, rotY, sxSign * 2.72 * sxS, -1.95 * szS);
        const h = raySoup(soup, rx0, ay, rz0, dx, 0, dz, 1.6 * szS, null, ignoreSlab);
        if (!h) { anchorsOk = false; break; }
        const relZ = ((h.x - ox) * dx + (h.z - oz) * dz) / szS;
        if (relZ < -1.555 || relZ > -1.39) { anchorsOk = false; break; }
      }
      if (!anchorsOk) break;
    }
    if (!anchorsOk) continue;

    // 先隐藏旧板并做上部空间净空校验
    o.visible = false;
    o.userData.b9CanopyReplaced = true;
    const toRestore = [o];
    // 隐藏紧贴雨棚板的薄檐线（严格限原板厚范围内 ±0.12m，不碰下方门楣/牌匾）
    for (const mb of soup.meshBoxes) {
      const m = mb.mesh;
      if (!m || m === o || !m.visible || m.isInstancedMesh || m.geometry?.type !== 'BoxGeometry') continue;
      if ((mb.y1 - mb.y0) > 0.30) continue;
      if (mb.y0 < yMin - 0.12 || mb.y1 > yMax + 0.26) continue;
      const mx = (mb.x0 + mb.x1) * 0.5, mz = (mb.z0 + mb.z1) * 0.5;
      if (mx >= cand.boxX0 - 0.3 && mx <= cand.boxX1 + 0.3 && mz >= cand.boxZ0 - 0.3 && mz <= cand.boxZ1 + 0.3) {
        m.visible = false; m.userData.b9CanopyTrimHidden = true; toRestore.push(m);
      }
    }

    const hxL = 3.95 * sxS, hzL0 = -1.40 * szS, hzL1 = 1.56 * szS;
    let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
    for (const lx of [-hxL, hxL]) for (const lz of [hzL0, hzL1]) {
      const [px, pz] = localXZ(ox, oz, rotY, lx, lz);
      bx0 = Math.min(bx0, px); bx1 = Math.max(bx1, px);
      bz0 = Math.min(bz0, pz); bz1 = Math.max(bz1, pz);
    }
    const by0 = oy + 0.58, by1 = oy + 1.30;
    let clash = false;
    for (const mb of soup.meshBoxes) {
      const m = mb.mesh;
      if (!m || !m.visible) continue;
      if (!overlapsBox(mb, bx0, by0, bz0, bx1, by1, bz1, 0.02)) continue;
      const mhx = mb.x1 - mb.x0, mhz = mb.z1 - mb.z0;
      // 支撑旧立柱顶在玻璃顶以下（不顶穿玻璃）或整体位于墙锚面以内（墙体内结构）则不算冲突
      const isLowPost = mhx < 1.3 && mhz < 1.3 && mb.y1 <= oy + 1.26;
      if (isLowPost) continue;
      const centerProjLocal = (((mb.x0 + mb.x1) * 0.5 - ox) * dx + ((mb.z0 + mb.z1) * 0.5 - oz) * dz) / szS;
      if (centerProjLocal < -1.45) continue; // 墙体内部结构
      clash = true;
      break;
    }
    if (clash) {
      for (const m of toRestore) m.visible = true;
      for (const m of toRestore) delete m.userData.b9CanopyReplaced;
      continue;
    }

    // 净空通过后，隐藏原雨棚下方顶着旧板底、位于新雨棚投影内的细立柱（避免旧柱悬空托空气；新雨棚由钢拉杆悬挑受力）
    for (const mb of soup.meshBoxes) {
      const m = mb.mesh;
      if (!m || !m.visible || m.isInstancedMesh || !m.geometry) continue;
      const gtype = m.geometry.type;
      let isColShape = false;
      if (gtype === 'CylinderGeometry') {
        const r = Math.max(m.geometry.parameters?.radiusTop || 0, m.geometry.parameters?.radiusBottom || 0);
        if (r >= 0.14 && r <= 0.5) isColShape = true;
      } else if (gtype === 'BoxGeometry') {
        const w = m.geometry.parameters?.width || 99, d = m.geometry.parameters?.depth || 99;
        if (w >= 0.2 && w <= 0.75 && d >= 0.2 && d <= 0.75) isColShape = true;
      }
      if (!isColShape) continue;
      if (mb.y1 < yMin - 0.35 || mb.y1 > yMin + 0.18 || mb.y0 > 1.2) continue;
      const cx = (mb.x0 + mb.x1) * 0.5, cz = (mb.z0 + mb.z1) * 0.5;
      if (cx < bx0 || cx > bx1 || cz < bz0 || cz > bz1) continue;
      // 必须在新雨棚靠外挑区域（距墙至少 0.8m 外侧），排除贴墙门框壁柱
      const distOutFromWall = (cx - (scx + dx * wallProj)) * dx + (cz - (scz + dz * wallProj)) * dz;
      if (distOutFromWall > 0.8) {
        m.visible = false; m.userData.b9CanopyPostHidden = true; toRestore.push(m);
      }
    }

    queueB9Unit(rec.b9Root, 'entry_canopy_modern', [{ x: ox, y: oy, z: oz, rotY, sx: sxS, sy: 1, sz: szS }]);
    rec.b9PlacedBoxes.push({ x0: bx0, x1: bx1, y0: oy - 0.5, y1: by1 + 1.2, z0: bz0, z1: bz1 });
    replaced += 1;
  }
}

// 古典柱头柱础外加组件：按柱身外接半径放大套壳，保证束腰最细处(0.37*scB)与颈圈最细处(0.33*scC)均大于柱半径
function mountClassicColumnCaps(rec, soup) {
  if (!hasB9Subs('column_capital_classic', ['capital', 'base'])) return;
  const itemsB = [], itemsC = [];
  for (const mb of soup.meshBoxes) {
    if (itemsB.length >= 8) break;
    const o = mb.mesh;
    if (!o || o.isInstancedMesh || o.geometry?.type !== 'CylinderGeometry' || !o.visible) continue;
    const prm = o.geometry.parameters || {};
    const rTop = prm.radiusTop || 0, rBot = prm.radiusBottom || 0, h = prm.height || 0;
    if (rTop < 0.20 || rTop > 0.75 || rBot < 0.20 || rBot > 0.75 || h < 2.5 || h > 11.0) continue;
    const e = o.matrixWorld.elements;
    if (Math.abs(e[5]) < 0.99) continue;
    const cx = (mb.x0 + mb.x1) * 0.5, cz = (mb.z0 + mb.z1) * 0.5;
    const yBot = mb.y0, yTop = mb.y1;
    if (yBot < -0.4 || yBot > 3.2) continue;
    const rAvg = (rTop + rBot) * 0.5;
    if (Math.abs(rTop - rBot) > rAvg * 0.25) continue;

    // 避开已被精确门廊柱础柱头覆盖的柱子（按附近 b9 已放盒或柱距排重）
    if (itemsB.some((it) => Math.hypot(it.x - cx, it.z - cz) < 2.2)) continue;

    const ignoreCol = new Set([o]);
    const fl = [];
    for (const [ox, oz] of [[rAvg * 0.7, 0], [-rAvg * 0.7, 0], [0, rAvg * 0.7], [0, -rAvg * 0.7]]) {
      const hit = raySoup(soup, cx + ox, yBot + 0.2, cz + oz, 0, -1, 0, 0.85, null, ignoreCol);
      if (hit) fl.push(hit.y);
    }
    if (fl.length < 3) { rec.diag.capNoFloor = (rec.diag.capNoFloor || 0) + 1; continue; }
    const yFloor = fl.sort((a, b) => a - b)[Math.floor(fl.length / 2)];
    if (Math.abs(yFloor - yBot) > 0.32) { rec.diag.capFloorDiff = (rec.diag.capFloorDiff || 0) + 1; continue; }

    const upHit = raySoup(soup, cx, yTop - 0.32, cz, 0, 1, 0, 0.85, null, ignoreCol);
    if (!upHit) { rec.diag.capNoBeam = (rec.diag.capNoBeam || 0) + 1; continue; }
    const yUp = upHit.y;
    if (yUp < yTop - 0.48 || yUp > yTop + 0.45) { rec.diag.capBeamDist = (rec.diag.capBeamDist || 0) + 1; continue; }

    const scB = Number(Math.max(rAvg * 2.4, (rAvg + 0.03) / 0.37).toFixed(3));
    const scC = Number(Math.max(rAvg * 3.0, (rAvg + 0.03) / 0.33).toFixed(3));
    const bHalf = 0.50 * scB + 0.02;
    const cHalf = 0.54 * scC + 0.02;
    const bY0 = yFloor - 0.005, bY1 = yFloor + 0.34 * scB;
    const cY0 = (yUp + 0.01) - 0.40 * scC, cY1 = yUp + 0.012;

    let clash = false;
    for (const ob of soup.meshBoxes) {
      const m = ob.mesh;
      if (m === o || !m.visible) continue;
      const ow = ob.x1 - ob.x0, od = ob.z1 - ob.z0;
      // 忽略上方大梁与楼地面、忽略大型墙体（附墙柱柱头柱础半嵌墙属正常构造）、忽略同组相邻圆柱
      if (ob.y1 <= yFloor + 0.04 || ob.y0 >= yUp - 0.01) continue;
      if (ow > 4.5 || od > 4.5) continue;
      if (m.geometry?.type === 'CylinderGeometry') continue; // 邻近圆柱子柱身互不冲突（柱距 >2.2m 已控）
      if (overlapsBox(ob, cx - bHalf, bY0, cz - bHalf, cx + bHalf, bY1, cz + bHalf, 0)
        || overlapsBox(ob, cx - cHalf, cY0, cz - cHalf, cx + cHalf, cY1, cz + cHalf, 0)) {
        clash = true; break;
      }
    }
    if (clash) { rec.diag.capClash = (rec.diag.capClash || 0) + 1; continue; }

    itemsB.push({ x: cx, y: yFloor - 0.005, z: cz, sx: scB, sy: scB, sz: scB });
    itemsC.push({ x: cx, y: (yUp + 0.01) - 0.40 * scC, z: cz, sx: scC, sy: scC, sz: scC });
    rec.b9PlacedBoxes.push({ x0: cx - bHalf, x1: cx + bHalf, y0: bY0, y1: cY1, z0: cz - bHalf, z1: cz + bHalf });
  }
  queueB9Sub(rec.b9Root, 'column_capital_classic', 'base', itemsB);
  queueB9Sub(rec.b9Root, 'column_capital_classic', 'capital', itemsC);
}

// 门前轻量门廊三件套：在非 GLB 教学楼/图书馆/礼堂的干净直墙前（实测平整地面 + 上方无既有雨棚/立柱遮挡）
// 挂载 GLB 钢拉杆玻璃雨棚 + 同色古典圆柱/柱础/柱头 + 两侧石栏杆。柱身加进 bGroup 交静态合批，零额外 DrawCall。
// 门廊三件套补建：对尚未建有精确门廊、朝路外墙前方 3.5m 内无既有门柱/雨棚突出的非 GLB 建筑，
// 调用项目成熟的 addTeachingBuildingEntrance 统一补建（自带朝路台阶、门洞、贴墙楼名牌、GLB 雨棚、圆柱柱头柱础与两侧石栏杆）。
function installMissingEntrancePorticos({ bldRecords, darkPortalMat, roads, addEntrance, findNearestRoadDir, campusId }) {
  const limit = { shouxi: 18, hehuachi: 14, yangzijin: 16, wenhuilu: 16 }[campusId] ?? 12;
  let left = limit;
  let installed = 0, skippedBusy = 0, skippedNoEdge = 0;
  if (!addEntrance || !darkPortalMat || !findNearestRoadDir) return { installed, skippedBusy, skippedNoEdge };

  for (const rec of bldRecords) {
    if (left <= 0) break;
    if (rec.isGlbHero || isBlenderHeroGroup(rec.bGroup)) continue;
    if (bGroupHasPreciseCanopy(rec.bGroup)) continue;
    const b = rec.building;
    const cat = b.分类 || '', nm = b.名称 || '';
    if (!['教学办公', '图书馆与地标', '宿舍生活'].includes(cat)) continue;
    if (AUX_NAME_RE.test(nm) || /体育馆|运动馆|食堂|餐厅|车库|招待所/.test(nm)) continue;
    if (rec.height < 5.0 || rec.fillRatio < 0.62) continue;

    const ring = rec.ring;
    const areaSign = signedRingAreaLocal(ring) >= 0 ? 1 : -1;
    const { dirX, dirZ } = findNearestRoadDir(rec.obb.cx, rec.obb.cz, roads);
    let bestEdge = null, bestScore = -Infinity;
    for (let i = 0; i < ring.length; i += 1) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 10.5) continue;
      const nx = (dz / len) * areaSign, nz = (-dx / len) * areaSign;
      const mx = (x1 + x2) * 0.5, mz = (z1 + z2) * 0.5;
      if (ptInPoly(mx + nx * 2.2, mz + nz * 2.2, ring)) continue;
      const alignRoad = nx * dirX + nz * dirZ;
      const score = alignRoad * 34 + nz * 10 + Math.min(len, 50) * 0.22;
      if (score > bestScore) { bestScore = score; bestEdge = { mx, mz, nx, nz, len }; }
    }
    if (!bestEdge) { skippedNoEdge += 1; continue; }

    // 预检朝路墙外侧 [0.4, 4.2]m 无突出门柱/雨棚（水平射线在墙前 0.6m 以外碰到障碍即视为已有入口构件）
    const soup = rec._soup || (rec._soup = buildTriSoup(rec.bGroup));
    rec.soupMeshBoxes = soup.meshBoxes;
    let busy = false;
    const plinthH = rec.plinthH || 0.72;
    const checkYs = [plinthH + 1.5, plinthH + 3.55, plinthH + 3.95];
    for (const off of [-2.4, -1.2, 0, 1.2, 2.4]) {
      if (Math.abs(off) > bestEdge.len * 0.42) continue;
      for (const wy of checkYs) {
        // 切向取垂直外法线方向 (-nz, nx)
        const px0 = bestEdge.mx + (-bestEdge.nz) * off + bestEdge.nx * 3.6;
        const pz0 = bestEdge.mz + (bestEdge.nx) * off + bestEdge.nz * 3.6;
        const h = raySoup(soup, px0, wy, pz0, -bestEdge.nx, 0, -bestEdge.nz, 4.4);
        if (h) {
          // 沿墙外法线的垂直投影距离：>0.45m 表示在墙外挑出构件（旧柱/雨棚）上命中，而非墙面本身
          const dOut = (h.x - bestEdge.mx) * bestEdge.nx + (h.z - bestEdge.mz) * bestEdge.nz;
          if (dOut > 0.45) { busy = true; break; }
        }
      }
      if (busy) break;
    }
    if (busy) { skippedBusy += 1; continue; }

    addEntrance(rec.bGroup, rec.building, rec.ring, rec.obb, rec.height, rec.plinthH || 0.72, rec.mats, darkPortalMat, roads);
    left -= 1;
    installed += 1;
  }
  return { installed, skippedBusy, skippedNoEdge };
}

export async function runB9BuildingPostPass({ bldRecords, roofHvacSpots, campusId, b9Root, yieldFrame, darkPortalMat, roads, addEntrance, findNearestRoadDir }) {
  if (!bldRecords || !bldRecords.length) return { stats: {} };
  const isDormerCampus = ['shouxi', 'wenhuilu', 'jiangyangnan'].includes(campusId);
  let lastYield = performance.now();
  let processed = 0, skippedGlb = 0;
  const diagRows = [];
  const kitBudget = { left: { shouxi: 18, hehuachi: 14, yangzijin: 16, wenhuilu: 18 }[campusId] ?? 14 };
  const tankBudget = { left: 46 };
  const kitDiag = installMissingEntrancePorticos({ bldRecords, darkPortalMat, roads, addEntrance, findNearestRoadDir, campusId });
  let rootScene = b9Root || null; while (rootScene && rootScene.parent) rootScene = rootScene.parent;
  const campusTriIndex = rootScene ? buildTriCollisionIndex(rootScene, { excludeLegoKeys: B9_SELF_KEYS }) : null;
  for (const r of bldRecords) r._campusTriIndex = campusTriIndex;

  for (let i = 0; i < bldRecords.length; i += 1) {
    const rec = bldRecords[i];
    rec.buildingIndex = i;
    rec.roofHvacSpots = roofHvacSpots;
    rec.b9Root = b9Root;
    rec.b9PlacedBoxes = [];
    rec.diag = { name: rec.building.名称 || '', roofType: rec.roofType, cat: rec.building.分类 || '' };
    if (rec.isGlbHero || isBlenderHeroGroup(rec.bGroup)) {
      skippedGlb += 1;
      rec.diag.skippedGlb = true;
      diagRows.push(rec.diag);
      continue;
    }

    const nm = rec.building.名称 || '';
    const needFlat = (rec.roofType === 'flat_parapet' || rec.roofType === 'flat_slate')
      && rec.fillRatio >= 0.40 && rec.height >= 4.5
      && !TANK_AUX_RE.test(nm)
      && !(campusId === 'shouxi' && (nm.includes('093学生公寓') || nm.includes('056商经楼')));
    const hasTank = hasB9Subs('roof_water_tank', ['tank', 'solar_frame', 'solar_panel']);
    const hasSky = hasB9Subs('roof_skylight_prism', ['curb', 'glass', 'metal']);
    const isLib = rec.building.分类 === '图书馆与地标' || nm.includes('图书馆') || rec.building.风格 === 'library';
    const hasCourt = Array.isArray(rec.building.内院) && rec.building.内院.length > 0;
    const isLargeTeachFlat = needFlat && (rec.building.分类 === '教学办公') && ((rec.obb.length >= 28 && rec.obb.width >= 13.5) || (hasCourt && rec.fillRatio >= 0.55 && rec.obb.width >= 11));
    const isBigDormFlat = needFlat && (rec.building.分类 === '宿舍生活') && !/教育超市|超市|器材/.test(nm) && rec.obb.length >= 25 && rec.obb.width >= 11.5;
    const wantSky = ((needFlat && isLib && rec.obb.length >= 18) || isLargeTeachFlat || isBigDormFlat) ? hasSky : false;
    const wantTank = needFlat && hasTank && tankBudget.left > 0 && !(rec.roofType === 'flat_solar' && rec.fillRatio < 0.72);
    const wantDormer = isDormerCampus && !String(rec.roofType).startsWith('flat');
    const wantEave = hasB9Subs('eave_corner_jiangnan', ['tiles', 'ridge']);
    const preciseDone = bGroupHasPreciseCanopy(rec.bGroup);
    const wantKit = !preciseDone && kitBudget.left > 0 && ['教学办公', '图书馆与地标', '宿舍生活'].includes(rec.building.分类 || '');
    const wantCanopy = !preciseDone && ['教学办公', '宿舍生活', '运动休闲', '图书馆与地标'].includes(rec.building.分类 || '') && !AUX_NAME_RE.test(nm);
    const wantCaps = !preciseDone;

    if (!(wantTank || wantSky || wantDormer || wantEave || wantCanopy || wantCaps || wantKit)) continue;
    processed += 1;
    const soup = rec._soup || (rec._soup = buildTriSoup(rec.bGroup));
    rec.soupMeshBoxes = soup.meshBoxes;

    // 1) 采光天窗棱锥优先进驻屋面中心，水箱太阳能随后避让天窗与 HVAC
    if (wantSky) {
      const skyMax = isLib ? 2 : 1;
      const skys = findFlatSpots(rec, soup, { halfW0: 2.32, halfD0: 1.82, heightClear: 1.55, maxCount: skyMax, minSep: 5.0, inset: 0.42 });
      queueB9Unit(b9Root, 'roof_skylight_prism', skys);
    }
    if (wantTank) {
      const tanks = findFlatSpots(rec, soup, { halfW0: 2.38, halfD0: 1.48, heightClear: 2.45, maxCount: 2, minSep: 5.8, inset: 0.42 });
      tankBudget.left -= tanks.length;
      queueB9Unit(b9Root, 'roof_water_tank', tanks);
    }

    // 2) 飞檐先落真实直线四坡顶外檐角（写入 b9PlacedBoxes），老虎窗随后避让；仅老虎窗需要坡面聚类
    if (wantEave) mountEaveCornersOnRecord(rec, soup);
    const clusters = wantDormer ? extractSlopeClusters(soup, rec.height) : null;
    if (wantDormer && clusters) mountDormersOnRecord(rec, soup, clusters);

    // 3) 雨棚原位替换与圆立柱头柱础
    if (wantCanopy) mountExistingThickCanopies(rec, soup);
    if (wantCaps) mountClassicColumnCaps(rec, soup);

    rec.diag.want = { sky: wantSky, tank: wantTank, dormer: wantDormer, eave: wantEave, canopy: wantCanopy, caps: wantCaps };
    rec.diag.cylCount = soup.meshBoxes.filter((mb) => mb.mesh.geometry?.type === 'CylinderGeometry').length;
    rec.diag.boxCanopyCount = soup.meshBoxes.filter((mb) => {
      const p = mb.mesh.geometry?.parameters;
      return mb.mesh.geometry?.type === 'BoxGeometry' && p && p.height >= 0.2 && p.height <= 0.75 && p.width >= 3.8 && p.width <= 20.5 && p.depth >= 1.5 && p.depth <= 7.0 && mb.y0 >= 2.5 && mb.y0 <= 6.8;
    }).length;
    diagRows.push(rec.diag);

    if (performance.now() - lastYield > 90) {
      await yieldFrame();
      lastYield = performance.now();
    }
  }
  for (const r of bldRecords) delete r._campusTriIndex;
  if (b9Root) { b9Root.userData.b9Diag = diagRows; b9Root.userData.b9KitDiag = kitDiag; }
  return { stats: { processed, skippedGlb } };
}


// Batch 9 后置环境净空清扫（在 buildEnvironment 完成、mergeStaticMeshes 合批之前调用）：
// 屋顶天线桅杆/航空障碍灯/高杆灯等由 buildEnvironment 在 buildBuildings 之后生成，放置期索引不可见；
// 此处对既有环境组全部实心三角形做精确 SAT 盒体复核，重叠的天窗/水箱整组同步剔除，保证 0 穿模。
export function pruneB9RooftopEnvClashes(buildingsGroup, envGroup) {
  const stats = { skyRemoved: 0, tankRemoved: 0 };
  if (!buildingsGroup || !envGroup) return stats;
  buildingsGroup.updateMatrixWorld(true);
  const envObsIndex = buildTriCollisionIndex(envGroup, { excludeLegoKeys: B9_SELF_KEYS, skipThinGround: true });

  const groups = new Map();
  buildingsGroup.traverse((o) => {
    if (!o.isInstancedMesh) return;
    const k = o.userData?.legoKey;
    if (k !== 'roof_skylight_prism' && k !== 'roof_water_tank') return;
    let rec = groups.get(k);
    if (!rec) { rec = { meshes: {}, parent: o.parent }; groups.set(k, rec); }
    rec.meshes[o.userData.legoSub || ''] = o;
  });

  const _m4 = new THREE.Matrix4(), _w4 = new THREE.Matrix4();
  for (const [key, rec] of groups) {
    const subs = key === 'roof_skylight_prism' ? ['curb', 'glass', 'metal'] : ['tank', 'solar_frame', 'solar_panel'];
    if (!subs.every((s) => rec.meshes[s])) continue;
    const insts = subs.map((s) => rec.meshes[s]);
    const baseInst = insts[0];
    const n = baseInst.count;
    if (!n) continue;
    baseInst.geometry.computeBoundingBox();
    let lx0 = Infinity, ly0 = Infinity, lz0 = Infinity, lx1 = -Infinity, ly1 = -Infinity, lz1 = -Infinity;
    for (const im of insts) {
      im.geometry.computeBoundingBox();
      const b = im.geometry.boundingBox;
      lx0 = Math.min(lx0, b.min.x); ly0 = Math.min(ly0, b.min.y); lz0 = Math.min(lz0, b.min.z);
      lx1 = Math.max(lx1, b.max.x); ly1 = Math.max(ly1, b.max.y); lz1 = Math.max(lz1, b.max.z);
    }
    const liftedY0 = ly0 + 0.065, liftedY1 = ly1 - 0.015;
    const lcx = (lx0 + lx1) * 0.5, lcz = (lz0 + lz1) * 0.5;
    const lhx = (lx1 - lx0) * 0.5 - 0.04, lhz = (lz1 - lz0) * 0.5 - 0.04;
    const lcyOff = ((liftedY0 + liftedY1) * 0.5), lhy = (liftedY1 - liftedY0) * 0.5;

    const keepFlags = [];
    for (let i = 0; i < n; i += 1) {
      baseInst.getMatrixAt(i, _m4);
      _w4.multiplyMatrices(baseInst.matrixWorld, _m4);
      const e = _w4.elements;
      const sx = Math.hypot(e[0], e[2]) || 1, sy = e[5] || 1, sz = Math.hypot(e[8], e[10]) || 1;
      const rotY = Math.atan2(-e[2], e[0]);
      const px = e[12], py = e[13], pz = e[14];
      const c = Math.cos(rotY), s = Math.sin(rotY);
      // Three rotY: local (lx,lz) -> world (px + lx*c + lz*s, pz - lx*s + lz*c)
      const wcx = px + lcx * sx * c + lcz * sz * s;
      const wcz = pz - lcx * sx * s + lcz * sz * c;
      const wcy = py + lcyOff * sy;
      const clash = triIndexBoxClash(envObsIndex, wcx, wcy, wcz, rotY, lhx * sx, lhy * sy, lhz * sz);
      keepFlags.push(!clash);
    }
    const keepCount = keepFlags.reduce((acc, b) => acc + (b ? 1 : 0), 0);
    if (keepCount === n) continue;
    for (const im of insts) {
      const mats = [];
      for (let i = 0; i < n; i += 1) { const m = new THREE.Matrix4(); im.getMatrixAt(i, m); mats.push(m); }
      let w = 0;
      for (let i = 0; i < n; i += 1) if (keepFlags[i]) { im.setMatrixAt(w, mats[i]); w += 1; }
      im.count = keepCount;
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      if (im.computeBoundingBox) im.computeBoundingBox();
    }
    if (key === 'roof_skylight_prism') stats.skyRemoved += (n - keepCount);
    else stats.tankRemoved += (n - keepCount);
  }
  let rootB = buildingsGroup;
  rootB.traverse((o) => { if (o.name === 'b9_arch_lego') o.userData.b9EnvPrune = stats; });
  return stats;
}
