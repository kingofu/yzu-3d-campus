// Batch 9：建筑乐高构件库实例化辅助模块（9 件全六校区共享，campus: 'all'）
// 职责：
// 1) 按子网格名从已预载 GLB 提取干净几何（getCachedBlenderSubmeshGeometrySync，保留 UV 并带 userData.shared）；
// 2) 为每个 (key, sub) 配套共享 PBR 材质（metalness <= 0.28，userData.shared 跨校区不销毁）；
// 3) 合批收集并统一生成 InstancedMesh（调用方在收集前用 hasB9Subs 做全子网格原子检查，缺失时走原程序化回退）。
import * as THREE from 'three';
import { getCachedBlenderSubmeshGeometrySync } from './blender-models.js';
import {
  getBronzeTexture,
  getRoofPBRMaps,
  getRoofTexture,
  getSkylightGridTexture,
  getStoneBumpMap,
  getStoneTexture,
} from './textures.js';

export const B9_SUBS = {
  eave_corner_jiangnan: ['tiles', 'ridge'],
  republican_dormer: ['wall', 'trim', 'roof', 'glass'],
  entry_canopy_modern: ['frame', 'glass'],
  column_capital_classic: ['capital', 'base'],
  balustrade_stone_seg: ['rail', 'post'],
  roof_skylight_prism: ['curb', 'glass', 'metal'],
  roof_water_tank: ['tank', 'solar_frame', 'solar_panel'],
  campus_wayfinding_sign: ['wayfind', 'notice'],
  planter_granite_box: ['stone'],
};

export function b9SubGeo(key, sub) {
  return getCachedBlenderSubmeshGeometrySync('lego', key, sub);
}

// 原子可用性检查：仅当指定（或全部）子网格几何均已预载就绪时返回 true
export function hasB9Subs(key, subs = null) {
  const all = B9_SUBS[key];
  if (!all) return false;
  const list = subs && subs.length ? subs : all;
  return list.every((s) => Boolean(b9SubGeo(key, s)));
}

let sharedMats = null;
function markMat(m) {
  m.userData.shared = true;
  return m;
}

function getMats() {
  if (sharedMats) return sharedMats;
  const roofPbr = getRoofPBRMaps();
  const stoneBump = getStoneBumpMap();
  const eaveTile = markMat(new THREE.MeshStandardMaterial({
    map: getRoofTexture('#929ca6'), bumpMap: roofPbr.bumpMap, bumpScale: 0.05, roughness: 0.78,
  }));
  const eaveRidge = markMat(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#cdd1d3'), bumpMap: stoneBump, bumpScale: 0.03, roughness: 0.78,
  }));
  const dormerWall = markMat(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#a94f3f'), bumpMap: stoneBump, bumpScale: 0.04, roughness: 0.86,
  }));
  const dormerRoof = markMat(new THREE.MeshStandardMaterial({
    map: getRoofTexture('#a43f2e'), bumpMap: roofPbr.bumpMap, bumpScale: 0.07, roughness: 0.82,
  }));
  const whiteTrim = markMat(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#eeece4'), roughness: 0.72,
  }));
  const glassBlue = markMat(new THREE.MeshStandardMaterial({
    color: '#6d9db8', roughness: 0.10, metalness: 0.22, envMapIntensity: 1.7, emissive: '#14242e', emissiveIntensity: 0.2,
  }));
  const steelFrame = markMat(new THREE.MeshStandardMaterial({
    color: '#4d555e', roughness: 0.38, metalness: 0.28,
  }));
  const canopyGlass = markMat(new THREE.MeshStandardMaterial({
    color: '#a4d2e2', roughness: 0.08, metalness: 0.22, envMapIntensity: 1.8, emissive: '#24424e', emissiveIntensity: 0.24,
  }));
  const classicStone = markMat(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#e4e0d5'), bumpMap: stoneBump, bumpScale: 0.03, roughness: 0.74,
  }));
  const whiteMarble = markMat(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#eceae2'), roughness: 0.62,
  }));
  const curb = markMat(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#d2d2cc'), roughness: 0.82,
  }));
  const skyGlass = markMat(new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(), color: '#b4d8e8', roughness: 0.08, metalness: 0.22, envMapIntensity: 1.9, emissive: '#1c3542', emissiveIntensity: 0.2,
  }));
  const aluFrame = markMat(new THREE.MeshStandardMaterial({
    color: '#c4ccd4', roughness: 0.32, metalness: 0.26,
  }));
  const stainless = markMat(new THREE.MeshStandardMaterial({
    color: '#b9c4cf', roughness: 0.22, metalness: 0.28, envMapIntensity: 2.0,
  }));
  const solarFrame = markMat(new THREE.MeshStandardMaterial({
    color: '#3c434c', roughness: 0.5, metalness: 0.26,
  }));
  const solarCell = markMat(new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(), color: '#2b5a8c', roughness: 0.18, metalness: 0.24, envMapIntensity: 1.5,
  }));
  const bronzeFrame = markMat(new THREE.MeshStandardMaterial({
    map: getBronzeTexture('dark'), color: '#d8ccb8', emissive: '#1a1510', emissiveIntensity: 0.14, roughness: 0.46, metalness: 0.26,
  }));
  const granitePlanter = markMat(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#d6d2c8'), bumpMap: stoneBump, bumpScale: 0.04, roughness: 0.74,
  }));

  sharedMats = {
    eave_corner_jiangnan: { tiles: eaveTile, ridge: eaveRidge },
    republican_dormer: { wall: dormerWall, trim: whiteTrim, roof: dormerRoof, glass: glassBlue },
    entry_canopy_modern: { frame: steelFrame, glass: canopyGlass },
    column_capital_classic: { capital: classicStone, base: classicStone },
    balustrade_stone_seg: { rail: whiteMarble, post: whiteMarble },
    roof_skylight_prism: { curb, glass: skyGlass, metal: aluFrame },
    roof_water_tank: { tank: stainless, solar_frame: solarFrame, solar_panel: solarCell },
    campus_wayfinding_sign: { wayfind: bronzeFrame, notice: bronzeFrame },
    planter_granite_box: { stone: granitePlanter },
  };
  return sharedMats;
}

export function getB9Material(key, sub) {
  const m = getMats()[key];
  return m ? m[sub] : null;
}

// 待合批收集队列：key 为 `${key}::${sub}::${parent.uuid}`
const pendingBatches = new Map();

export function queueB9Sub(parent, key, sub, items) {
  if (!parent || !items || items.length === 0) return;
  const bkey = `${key}::${sub}::${parent.uuid}`;
  let entry = pendingBatches.get(bkey);
  if (!entry) {
    entry = { parent, key, sub, items: [] };
    pendingBatches.set(bkey, entry);
  }
  for (const it of items) entry.items.push(it);
}

export function queueB9Unit(parent, key, items) {
  if (!items || items.length === 0) return;
  for (const sub of B9_SUBS[key] || []) queueB9Sub(parent, key, sub, items);
}

// 沿任意水平直线段生成等长模数石栏杆节段（rail 拉伸匹配精确分段长，望柱 post 位于全部分格缝含首尾）
export function queueBalustradeRun(parent, ax, az, bx, bz, yTop) {
  if (!hasB9Subs('balustrade_stone_seg', ['rail', 'post'])) return;
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.8) return;
  const n = Math.max(1, Math.round(len / 1.0));
  const seg = len / n;
  const ux = dx / len;
  const uz = dz / len;
  const yaw = Math.atan2(-dz, dx); // 局部 +X -> (cos yaw, -sin yaw) = (ux, uz)
  const yBase = yTop - 0.002; // 望柱与栏板底微嵌台顶 2mm，消除悬空细缝且无共面
  const rails = [];
  const posts = [];
  for (let k = 0; k < n; k += 1) {
    const d = (k + 0.5) * seg;
    rails.push({ x: ax + ux * d, y: yBase, z: az + uz * d, rotY: yaw, sx: seg, sy: 1, sz: 1 });
  }
  for (let k = 0; k <= n; k += 1) {
    const d = k * seg;
    posts.push({ x: ax + ux * d, y: yBase, z: az + uz * d, rotY: yaw, sx: 1, sy: 1, sz: 1 });
  }
  queueB9Sub(parent, 'balustrade_stone_seg', 'rail', rails);
  queueB9Sub(parent, 'balustrade_stone_seg', 'post', posts);
}

const _dummy = new THREE.Object3D();

export function flushB9() {
  if (pendingBatches.size === 0) return 0;
  let created = 0;
  for (const entry of pendingBatches.values()) {
    const { parent, key, sub, items } = entry;
    if (!items.length) continue;
    const geo = b9SubGeo(key, sub);
    const mat = getB9Material(key, sub);
    if (!geo || !mat) continue; // 理论不发生（收集前已原子检查），安全兜底跳过
    const inst = new THREE.InstancedMesh(geo, mat, items.length);
    inst.userData.legoKey = key;
    inst.userData.legoSub = sub;
    inst.userData.noMerge = true;
    inst.castShadow = sub !== 'glass';
    inst.receiveShadow = true;
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      _dummy.position.set(it.x, it.y, it.z);
      _dummy.rotation.set(0, it.rotY || 0, 0);
      _dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    parent.add(inst);
    created += 1;
  }
  pendingBatches.clear();
  return created;
}


// ============================================================================
// 精确三角形索引 + SAT 盒体相交（供天窗/水箱屋面障碍避让与花箱实体净空检查共用）
// 优点：不做稀疏采样射线（杜绝细杆/圆球边缘落入采样缝隙），不做整组 AABB 粗判（杜绝合并网格大盒误杀）。
// ============================================================================
function satAxisOverlap(ux, uy, uz, x0, y0, z0, x1, y1, z1, x2, y2, z2, hx, hy, hz) {
  if (Math.abs(ux) + Math.abs(uy) + Math.abs(uz) < 1e-9) return true;
  const p0 = ux * x0 + uy * y0 + uz * z0;
  const p1 = ux * x1 + uy * y1 + uz * z1;
  const p2 = ux * x2 + uy * y2 + uz * z2;
  const mn = Math.min(p0, p1, p2), mx = Math.max(p0, p1, p2);
  const r = hx * Math.abs(ux) + hy * Math.abs(uy) + hz * Math.abs(uz);
  return mn <= r + 1e-7 && mx >= -r - 1e-7;
}

function triBoxSat(hx, hy, hz, x0, y0, z0, x1, y1, z1, x2, y2, z2) {
  if (Math.min(x0, x1, x2) > hx || Math.max(x0, x1, x2) < -hx) return false;
  if (Math.min(y0, y1, y2) > hy || Math.max(y0, y1, y2) < -hy) return false;
  if (Math.min(z0, z1, z2) > hz || Math.max(z0, z1, z2) < -hz) return false;
  const e0x = x1 - x0, e0y = y1 - y0, e0z = z1 - z0;
  const e1x = x2 - x1, e1y = y2 - y1, e1z = z2 - z1;
  const e2x = x0 - x2, e2y = y0 - y2, e2z = z0 - z2;
  if (!satAxisOverlap(e0y * e1z - e0z * e1y, e0z * e1x - e0x * e1z, e0x * e1y - e0y * e1x, x0, y0, z0, x1, y1, z1, x2, y2, z2, hx, hy, hz)) return false;
  // 9 个边叉积轴（局部盒半边向量 (1,0,0),(0,1,0),(0,0,1) 与边叉积）
  const edges = [[e0x, e0y, e0z], [e1x, e1y, e1z], [e2x, e2y, e2z]];
  for (let ei = 0; ei < 3; ei += 1) {
    const ex = edges[ei][0], ey = edges[ei][1], ez = edges[ei][2];
    if (!satAxisOverlap(0, ez, -ey, x0, y0, z0, x1, y1, z1, x2, y2, z2, hx, hy, hz)) return false;
    if (!satAxisOverlap(-ez, 0, ex, x0, y0, z0, x1, y1, z1, x2, y2, z2, hx, hy, hz)) return false;
    if (!satAxisOverlap(ey, -ex, 0, x0, y0, z0, x1, y1, z1, x2, y2, z2, hx, hy, hz)) return false;
  }
  return true;
}

export function buildTriCollisionIndex(root, opts = {}) {
  root.updateMatrixWorld(true);
  const excludeKeys = opts.excludeLegoKeys || null;
  const skipThinGround = !!opts.skipThinGround;
  const verts = [], tags = [];
  const _m4 = new THREE.Matrix4(), _w4 = new THREE.Matrix4();
  let triTotal = 0;
  const MAX_TRIS = opts.maxTris || 2400000;

  const emitMesh = (geo, e, tag) => {
    const pos = geo.attributes.position, idx = geo.index;
    const tc = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    for (let t = 0; t < tc; t += 1) {
      for (let k = 0; k < 3; k += 1) {
        const vi = idx ? idx.getX(t * 3 + k) : t * 3 + k;
        const lx = pos.getX(vi), ly = pos.getY(vi), lz = pos.getZ(vi);
        verts.push(
          e[0] * lx + e[4] * ly + e[8] * lz + e[12],
          e[1] * lx + e[5] * ly + e[9] * lz + e[13],
          e[2] * lx + e[6] * ly + e[10] * lz + e[14],
        );
      }
      tags.push(tag);
    }
    triTotal += tc;
  };

  const emitList = [];
  const walk = (o) => {
    if (!o || !o.visible) return;
    if (o.isMesh && !o.isSprite && o.geometry?.attributes?.position && o.geometry.type !== 'PlaneGeometry') {
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      const legKey = o.userData?.legoKey || '';
      const okKey = !(excludeKeys && excludeKeys.has(legKey));
      if (m && m.visible !== false && !(m.transparent && (m.opacity ?? 1) < 0.28) && okKey) {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const perTris = o.geometry.index ? Math.floor(o.geometry.index.count / 3) : Math.floor(o.geometry.attributes.position.count / 3);
        const estTris = o.isInstancedMesh ? perTris * Math.min(o.count, 2000) : perTris;
        emitList.push({ o, perTris, estTris });
      }
    }
    for (const ch of o.children || []) walk(ch);
  };
  walk(root);
  // 两遍优先入库：先放小中型构件（天线球/避雷针/细管/栏杆/设备/格栅实例），再放大型合批网格，防止总量上限把小型屋顶障碍截断在末尾
  emitList.sort((a, b) => a.estTris - b.estTris);
  for (const item of emitList) {
    const { o, perTris } = item;
    if (triTotal >= MAX_TRIS) break;
    const gb = o.geometry.boundingBox;
    const tag = o.userData?.legoKey || '';
    if (!o.isInstancedMesh) {
      const wb = gb.clone().applyMatrix4(o.matrixWorld);
      const spanX = wb.max.x - wb.min.x, spanZ = wb.max.z - wb.min.z, spanY = wb.max.y - wb.min.y;
      let skip = spanX > 1500 || spanZ > 1500;
      if (skipThinGround && (wb.max.y < 0.12 || (wb.min.y < 0.45 && spanY < 0.55 && Math.max(spanX, spanZ) > 3.5))) skip = true;
      if (skip || triTotal + perTris >= MAX_TRIS) continue;
      emitMesh(o.geometry, o.matrixWorld.elements, tag);
    } else {
      const instTris = o.count * perTris;
      if (triTotal + instTris >= MAX_TRIS) continue;
      for (let i = 0; i < o.count; i += 1) {
        o.getMatrixAt(i, _m4); _w4.multiplyMatrices(o.matrixWorld, _m4);
        if (skipThinGround) {
          const wb = gb.clone().applyMatrix4(_w4);
          if (wb.max.y < 0.12) continue;
        }
        emitMesh(o.geometry, _w4.elements, tag);
      }
    }
  }

  const n = tags.length;
  const v = new Float32Array(verts);
  const bb = new Float32Array(n * 6);
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < n; i += 1) {
    const p = i * 9, b = i * 6;
    const x0 = Math.min(v[p], v[p + 3], v[p + 6]), x1 = Math.max(v[p], v[p + 3], v[p + 6]);
    const y0 = Math.min(v[p + 1], v[p + 4], v[p + 7]), y1 = Math.max(v[p + 1], v[p + 4], v[p + 7]);
    const z0 = Math.min(v[p + 2], v[p + 5], v[p + 8]), z1 = Math.max(v[p + 2], v[p + 5], v[p + 8]);
    bb[b] = x0; bb[b + 1] = y0; bb[b + 2] = z0; bb[b + 3] = x1; bb[b + 4] = y1; bb[b + 5] = z1;
    if (x0 < minX) minX = x0; if (z0 < minZ) minZ = z0;
    if (x1 > maxX) maxX = x1; if (z1 > maxZ) maxZ = z1;
  }
  const cell = 4.0;
  const gx0 = Math.floor(((minX || 0) - 1) / cell), gz0 = Math.floor(((minZ || 0) - 1) / cell);
  const gw = n ? Math.max(1, Math.ceil((maxX + 1) / cell) - gx0 + 1) : 1;
  const gd = n ? Math.max(1, Math.ceil((maxZ + 1) / cell) - gz0 + 1) : 1;
  const buckets = new Array(gw * gd).fill(null);
  const bigTris = [];
  if (n && gw * gd < 3000000) {
    for (let i = 0; i < n; i += 1) {
      const b = i * 6;
      const ix0 = Math.max(0, Math.floor(bb[b] / cell) - gx0), ix1 = Math.min(gw - 1, Math.floor(bb[b + 3] / cell) - gx0);
      const iz0 = Math.max(0, Math.floor(bb[b + 2] / cell) - gz0), iz1 = Math.min(gd - 1, Math.floor(bb[b + 5] / cell) - gz0);
      if ((ix1 - ix0 + 1) * (iz1 - iz0 + 1) > 256) { bigTris.push(i); continue; }
      for (let gz = iz0; gz <= iz1; gz += 1) {
        for (let gx = ix0; gx <= ix1; gx += 1) {
          const k = gz * gw + gx;
          if (!buckets[k]) buckets[k] = [];
          buckets[k].push(i);
        }
      }
    }
  }
  return { v, bb, tags, n, cell, gx0, gz0, gw, gd, buckets, bigTris, stamp: new Int32Array(n), stampId: 0 };
}

// 精确检测旋转盒 (中心 cx,cy,cz, 绕 Y 旋转 rotY, 局部半尺寸 hx,hy,hz) 是否与索引内任意三角形相交
export function triIndexBoxClash(soup, cx, cy, cz, rotY, hx, hy, hz, filterFn) {
  if (!soup || !soup.n) return false;
  const c = Math.cos(ry0(rotY)), s = Math.sin(ry0(rotY));
  const wxH = hx * Math.abs(c) + hz * Math.abs(s), wzH = hx * Math.abs(s) + hz * Math.abs(c);
  const x0 = cx - wxH, x1 = cx + wxH, y0 = cy - hy, y1 = cy + hy, z0 = cz - wzH, z1 = cz + wzH;
  soup.stampId += 1;
  const st = soup.stampId, { stamp, v, bb, buckets, bigTris, cell, gx0, gz0, gw, gd, tags } = soup;
  const checkTri = (ti) => {
    if (stamp[ti] === st) return false;
    stamp[ti] = st;
    const b = ti * 6;
    if (bb[b + 3] < x0 || bb[b] > x1 || bb[b + 4] < y0 || bb[b + 1] > y1 || bb[b + 5] < z0 || bb[b + 2] > z1) return false;
    if (filterFn && !filterFn(tags[ti], ti)) return false;
    const p = ti * 9;
    const coords = [];
    for (let k = 0; k < 3; k += 1) {
      const dx = v[p + k * 3] - cx, dy = v[p + k * 3 + 1] - cy, dz = v[p + k * 3 + 2] - cz;
      coords.push(dx * c - dz * s, dy, dx * s + dz * c);
    }
    return triBoxSat(hx, hy, hz, coords[0], coords[1], coords[2], coords[3], coords[4], coords[5], coords[6], coords[7], coords[8]);
  };
  const ix0 = Math.max(0, Math.floor(x0 / cell) - gx0), ix1 = Math.min(gw - 1, Math.floor(x1 / cell) - gx0);
  const iz0 = Math.max(0, Math.floor(z0 / cell) - gz0), iz1 = Math.min(gd - 1, Math.floor(z1 / cell) - gz0);
  for (let gz = iz0; gz <= iz1; gz += 1) {
    for (let gx = ix0; gx <= ix1; gx += 1) {
      const arr = buckets[gz * gw + gx];
      if (!arr) continue;
      for (let k = 0; k < arr.length; k += 1) if (checkTri(arr[k])) return true;
    }
  }
  for (let k = 0; k < bigTris.length; k += 1) if (checkTri(bigTris[k])) return true;
  return false;
}
function ry0(v) { return v || 0; }
