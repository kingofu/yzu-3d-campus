// 第一批低模资产接入：近景电瓶车 1 辆 + 远景低模电瓶车 + 街景道具（CC0，顶点色合批为 1 次绘制）+ 程序化淡水鱼（鲫鱼/鲤鱼/草鱼，InstancedMesh 贴水面）。
// 资产均为本地 GLB（assets/models/，来源与许可见 CREDITS.md），无外网与构建依赖。
// 数量按校区可用陆地面积/水体面积分档（见 ASSET_TARGETS 与 buildFishPlacement 注释）；全部街景道具、近景/远景电瓶车与淡水鱼
// 均支持点击交互（隐藏代理或实例命中），道具与车辆同时以估算圆形登记碰撞（life.addSolidCircles），不新增官方地图没有的建筑、树木或四轮车辆。
import * as THREE from 'three';
import { createCampusGltfLoader } from './gltf-loader.js';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';
import { getParkedScooterGeometry, pickScooterLook } from './scooters.js';

const MODEL_BASE = './assets/models';
const PATHS = {
  props: {
    bench: `${MODEL_BASE}/props/bench.glb`,
    trash_bin: `${MODEL_BASE}/props/trash_bin.glb`,
    street_sign: `${MODEL_BASE}/props/street_sign.glb`,
    aframe_sign: `${MODEL_BASE}/props/aframe_sign.glb`,
    bike_rack: `${MODEL_BASE}/props/bike_rack.glb`,
    notice_board: `${MODEL_BASE}/props/notice_board.glb`,
  },
};

// 程序化淡水鱼（鲫鱼/鲤鱼/草鱼）参数：体型比例与自然体色；不加载任何外部鱼模型（热带/海水观赏鱼不适用校园湖河）
const FRESHWATER_FISH_KINDS = [
  { key: 'crucian', name: '鲫鱼', rx: 0.078, ry: 0.132, tail: 0.155, colors: { back: '#5f6c5e', side: '#aeb8a8', belly: '#e6e9df', fin: '#7f8878' } },
  { key: 'carp', name: '鲤鱼', rx: 0.082, ry: 0.126, tail: 0.165, colors: { back: '#a95528', side: '#df9c46', belly: '#f1d49b', fin: '#d27135' } },
  { key: 'grass_carp', name: '草鱼', rx: 0.060, ry: 0.094, tail: 0.150, colors: { back: '#4f6140', side: '#919f68', belly: '#d8ddc1', fin: '#6f7d52' } },
];

// 低模道具相对原始“玩具单位”的真实尺寸换算（估算）：长椅宽约 1.7m、垃圾桶高约 0.95m、导览牌高约 2.3m 等
// solidR 为估算的行走碰撞半径（米）：长椅约 1.73m 宽、垃圾桶约 0.6m、路牌/牌架约 0.8–1.9m
const PROP_SPECS = {
  bench: { scale: 2.4, spacing: 4.2, castShadow: true, solidR: 0.95 },
  trash_bin: { scale: 1.2, spacing: 2.0, castShadow: true, solidR: 0.42 },
  street_sign: { scale: 2.55, spacing: 3.4, castShadow: true, solidR: 0.38 },
  aframe_sign: { scale: 2.05, spacing: 3.0, castShadow: true, solidR: 0.58 },
  bike_rack: { scale: 2.35, spacing: 4.0, castShadow: true, solidR: 0.95 },
  notice_board: { scale: 2.2, spacing: 4.0, castShadow: true, solidR: 0.62 },
};

// 全部街景道具的点击交互文案（尺寸/用途为估算；点击后打开详情卡并触发对应动作反馈）
const PROP_INTERACTIONS = {
  bench: {
    name: (p) => (p.anchor === 'lake' ? '湖畔休憩长椅' : '广场休憩长椅'),
    desc: '低模休憩长椅（估算宽约 1.7m、高约 0.9m）：木质座面配深色铸铁扶手，沿湖岸与广场布置。点击可坐下歇脚，行走时会被碰撞阻挡。',
    actionLabel: '坐下歇一会儿',
    actionText: '在长椅上小坐片刻，微风拂面，继续漫步吧。',
    focusDist: 4.2, key: 'bench',
  },
  trash_bin: {
    name: (p) => (p.pairedWith === 'bench' ? '长椅旁分类垃圾桶' : '步道分类垃圾桶'),
    desc: '低模分类垃圾桶（估算高约 0.95m）：半数贴身放在长椅侧后方方便随手投放，其余沿广场与湖岸步道布置，行走时会被碰撞阻挡。',
    actionLabel: '查看垃圾桶',
    actionText: '分类投放，校园更整洁；本批低模桶身为无文字造型。',
    focusDist: 3.2, key: 'trash_bin',
  },
  street_sign: {
    name: () => '街道路名牌',
    desc: '低模街道路名牌（估算高约 2.4m）：立柱配深蓝色双面路牌，布置在校门与广场路口，牌面为无文字低模；行走时会被碰撞阻挡。',
    actionLabel: '查看路名牌',
    actionText: '低模路名牌：牌面无文字，可结合左侧名录与地图确认所在道路与地标。',
    focusDist: 4.0, key: 'street_sign',
  },
  aframe_sign: {
    name: () => 'A 字提示牌',
    desc: '低模 A 字提示牌（估算高约 1.0m、宽约 0.7m）：折叠支架式活动告示牌，多摆在广场与楼宇入口，行走时会被碰撞阻挡。',
    actionLabel: '查看提示牌',
    actionText: 'A 字提示牌：用于活动指引与通行提示，本批为无文字低模牌面。',
    focusDist: 3.4, key: 'aframe_sign',
  },
  bike_rack: {
    name: () => '非机动车停放架',
    desc: '低模非机动车停放架（估算长约 1.9m、高约 0.8m）：金属车位架，布置在公寓、教学楼与食堂等建筑外围，行走时会被碰撞阻挡。',
    actionLabel: '查看停放架',
    actionText: '非机动车停放架：可停放自行车与电瓶车；骑行玩法请使用校内电瓶车。',
    focusDist: 4.0, key: 'bike_rack',
  },
  notice_board: {
    name: (p) => (p.anchor === 'building' ? '楼前校园导览牌' : '校园导览牌'),
    desc: '低模导览牌（估算高约 1.5m、牌面无文字）：布置在教学楼与广场周边，点击可查看设施说明。',
    actionLabel: '浏览导览牌',
    actionText: '校园导览牌：本批为无文字低模牌面，可结合左侧名录查看校园地物详情。',
    focusDist: 4.0, key: 'notice_board',
  },
};

// 各校区第一批资产目标：
// 可用陆地 = 边界面积 − 建筑底面积 − 水域面积；道具目标 = clamp(18 + ceil((可用陆地km² − 0.20) × 40), 18, 40)，
// 实算六校区为 18/18/20/18/30/40；近景电瓶车统一 1 辆；远景电瓶车小型 3–4 辆，文汇路 6 辆（2 排×3）、扬子津 8 辆（2 排×4）。
const ASSET_TARGETS = {
  shouxi: { props: 18, farScooters: 3 },
  hehuachi: { props: 18, farScooters: 4 },
  jiangyangbei: { props: 20, farScooters: 4 },
  jiangyangnan: { props: 18, farScooters: 3 },
  wenhuilu: { props: 30, farScooters: 6 },
  yangzijin: { props: 40, farScooters: 8 },
};
// 18 件基准配比（长椅5/垃圾桶4/路名牌3/导览牌2/A字牌2/停放架2），扩量时按比例放大并用最大余数法取整
const BASE_PROP_MIX = [
  ['bench', 5], ['trash_bin', 4], ['street_sign', 3], ['notice_board', 2], ['aframe_sign', 2], ['bike_rack', 2],
];
const PROP_MIX_TIE_BREAK = { trash_bin: 6, aframe_sign: 5, street_sign: 4, notice_board: 3, bike_rack: 2, bench: 1 };

function resolveAssetTargets(data) {
  const id = data.元信息?.校区id || '';
  if (ASSET_TARGETS[id]) return ASSET_TARGETS[id];
  let land = 0;
  for (const r of data.校园边界 || []) land += polyArea(r.轮廓 || r);
  for (const b of data.建筑 || []) land -= polyArea(b.轮廓 || []);
  for (const w of data.水系 || []) land -= polyArea(w.轮廓 || []);
  const km2 = Math.max(0, land) / 1e6;
  const props = Math.max(18, Math.min(40, 18 + Math.ceil(Math.max(0, km2 - 0.20) * 40)));
  const farScooters = km2 >= 0.80 ? 8 : km2 >= 0.45 ? 6 : (props <= 18 && km2 < 0.19 ? 3 : 4);
  return { props, farScooters };
}

function scalePropMix(total) {
  const baseTotal = BASE_PROP_MIX.reduce((sum, [, n]) => sum + n, 0);
  const items = BASE_PROP_MIX.map(([type, n]) => {
    const exact = (n * total) / baseTotal;
    return { type, exact, count: Math.floor(exact) };
  });
  let remain = total - items.reduce((sum, it) => sum + it.count, 0);
  const order = [...items].sort((a, b) => {
    const ra = a.exact - a.count; const rb = b.exact - b.count;
    if (Math.abs(rb - ra) > 1e-9) return rb - ra;
    return (PROP_MIX_TIE_BREAK[b.type] || 0) - (PROP_MIX_TIE_BREAK[a.type] || 0);
  });
  for (let i = 0; i < remain; i += 1) order[i % order.length].count += 1;
  return Object.fromEntries(items.map((it) => [it.type, it.count]));
}

// 共享顶点色材质（道具/远景车/鱼共用着色器程序，仅 uniform 不同；切校区不释放）
const vertexColorMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.82,
  metalness: 0.0,
  envMapIntensity: 0.75,
  side: THREE.DoubleSide,
});
vertexColorMat.userData.shared = true;
const fishMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.46,
  metalness: 0.04,
  envMapIntensity: 1.0,
  side: THREE.DoubleSide,
});
fishMat.userData.shared = true;

// 程序化淡水鱼低模：流线体躯（8 边环截面）+ 分叉尾鳍 + 胸鳍 + 背鳍，顶点色渐变；长度约 1.0m
// （估算：按常见校园湖塘淡水鱼比例，俯视可见背脊与尾鳍，贴水面游动时下半身由不透明水面遮挡）
function buildFreshwaterFishGeometry(kindIdx) {
  const spec = FRESHWATER_FISH_KINDS[kindIdx];
  const positions = [];
  const colors = [];
  const col = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
  const pal = {
    back: col(spec.colors.back),
    side: col(spec.colors.side),
    belly: col(spec.colors.belly),
    fin: col(spec.colors.fin),
  };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const pushTri = (a, b, c) => {
    for (const v of [a, b, c]) {
      positions.push(v.p[0], v.p[1], v.p[2]);
      colors.push(v.c[0], v.c[1], v.c[2], 1);
    }
  };
  const ringAt = (z, rx, ry, segs = 8) => {
    const pts = [];
    for (let i = 0; i < segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      const x = Math.cos(a) * rx;
      const y = Math.sin(a) * ry;
      const t = (Math.sin(a) + 1) / 2;
      const c = t < 0.5 ? mix(pal.belly, pal.side, t * 2) : mix(pal.side, pal.back, (t - 0.5) * 2);
      pts.push({ p: [x, y, z], c });
    }
    return pts;
  };
  const rings = [
    ringAt(0.48, spec.rx * 0.10, spec.ry * 0.10),
    ringAt(0.30, spec.rx * 0.62, spec.ry * 0.62),
    ringAt(0.06, spec.rx, spec.ry),
    ringAt(-0.20, spec.rx * 0.68, spec.ry * 0.70),
    ringAt(-0.36, spec.rx * 0.22, spec.ry * 0.28),
  ];
  for (let r = 0; r < rings.length - 1; r += 1) {
    const cur = rings[r];
    const next = rings[r + 1];
    for (let i = 0; i < cur.length; i += 1) {
      const j = (i + 1) % cur.length;
      pushTri(cur[i], cur[j], next[i]);
      pushTri(cur[j], next[j], next[i]);
    }
  }
  // 尾鳍（俯视分叉三角扇）
  const pedL = { p: [-spec.rx * 0.22, 0.005, -0.34], c: pal.fin };
  const pedR = { p: [spec.rx * 0.22, 0.005, -0.34], c: pal.fin };
  const tipL = { p: [-spec.tail, 0.01, -0.53], c: pal.fin };
  const tipR = { p: [spec.tail, 0.01, -0.53], c: pal.fin };
  const notch = { p: [0, 0.005, -0.45], c: mix(pal.fin, pal.belly, 0.25) };
  pushTri(pedL, tipL, notch);
  pushTri(pedL, notch, pedR);
  pushTri(pedR, notch, tipR);
  // 胸鳍（左右各一，贴合俯视轮廓）
  for (const side of [-1, 1]) {
    const rootF = { p: [side * spec.rx * 0.86, -0.015, 0.14], c: pal.fin };
    const rootB = { p: [side * spec.rx * 0.72, -0.02, -0.01], c: pal.fin };
    const tip = { p: [side * spec.rx * 2.15, -0.035, -0.08], c: mix(pal.fin, pal.side, 0.3) };
    pushTri(rootF, rootB, tip);
  }
  // 背鳍（小三角，侧视可见）
  pushTri(
    { p: [0, spec.ry * 0.94, 0.14], c: pal.back },
    { p: [0, spec.ry * 0.78, -0.14], c: pal.back },
    { p: [0, spec.ry + 0.075, -0.10], c: pal.fin },
  );
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function buildFreshwaterFishGeometries() {
  return FRESHWATER_FISH_KINDS.map((_, idx) => buildFreshwaterFishGeometry(idx));
}

const gltfLoader = createCampusGltfLoader();
const bufferCache = new Map();
const geometryTemplateCache = new Map();

function fetchBuffer(url) {
  if (!bufferCache.has(url)) {
    bufferCache.set(url, fetch(url).then((res) => {
      if (!res.ok) throw new Error(`资产加载失败 ${url} (${res.status})`);
      return res.arrayBuffer();
    }));
  }
  return bufferCache.get(url);
}

async function parseGltf(url) {
  const buf = await fetchBuffer(url);
  return new Promise((resolve, reject) => {
    gltfLoader.parse(buf, '', resolve, reject);
  });
}

function extractMergedGeometry(gltf) {
  gltf.scene.updateMatrixWorld(true);
  const geos = [];
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const g = obj.geometry.clone();
    g.applyMatrix4(obj.matrixWorld);
    // 统一属性：合并要求各几何属性集合一致
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'color') g.deleteAttribute(key);
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('color')) {
      const count = g.getAttribute('position').count;
      const arr = new Float32Array(count * 4).fill(1);
      g.setAttribute('color', new THREE.BufferAttribute(arr, 4));
    }
    const col = g.getAttribute('color');
    if (col.itemSize === 3) {
      const arr = new Float32Array(col.count * 4);
      for (let i = 0; i < col.count; i += 1) {
        arr[i * 4] = col.getX(i); arr[i * 4 + 1] = col.getY(i); arr[i * 4 + 2] = col.getZ(i); arr[i * 4 + 3] = 1;
      }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 4));
    }
    if (!g.index) {
      const idx = new Uint32Array(g.getAttribute('position').count);
      for (let i = 0; i < idx.length; i += 1) idx[i] = i;
      g.setIndex(new THREE.BufferAttribute(idx, 1));
    }
    geos.push(g);
  });
  if (geos.length === 0) throw new Error('资产 GLB 内无网格');
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
  if (geos.length > 1) for (const g of geos) g.dispose();
  merged.computeBoundingBox();
  return merged;
}

function getGeometryTemplate(url) {
  if (!geometryTemplateCache.has(url)) {
    geometryTemplateCache.set(url, parseGltf(url).then(extractMergedGeometry));
  }
  return geometryTemplateCache.get(url);
}

// ---------- 几何工具（与地图数据一致的平面坐标，+X 东，+Z 南） ----------
function pointInPoly(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = ring[i][0]; const zi = ring[i][1];
    const xj = ring[j][0]; const zj = ring[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi) inside = !inside;
  }
  return inside;
}

function distPointSeg(px, pz, ax, az, bx, bz) {
  const vx = bx - ax; const vz = bz - az;
  const wx = px - ax; const wz = pz - az;
  const len2 = vx * vx + vz * vz;
  let t = len2 > 1e-9 ? (wx * vx + wz * vz) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + vx * t; const cz = az + vz * t;
  return Math.hypot(px - cx, pz - cz);
}

function distToRingEdge(x, z, ring) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i]; const b = ring[(i + 1) % ring.length];
    const d = distPointSeg(x, z, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}

function distToPolyline(x, z, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]; const b = pts[i + 1];
    const d = distPointSeg(x, z, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}

function polyCentroid(ring) {
  let cx = 0; let cz = 0;
  for (const p of ring) { cx += p[0]; cz += p[1]; }
  return [cx / ring.length, cz / ring.length];
}

function polyArea(ring) {
  let a = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const p = ring[i]; const q = ring[(i + 1) % ring.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a) * 0.5;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// 低模道具落地高度：按环境实际绘制层高取值（地形 0、草地 0.048、广场 0.095、高台 0.17、停车位 0.11、运动场 0.11）
// 不直接沿用 life.getGroundY（其默认 0.125 是玩家行走高度，用在草地将产生约 12cm 悬浮）
function assetGroundY(x, z, data) {
  let y = 0;
  const has = (ring) => Array.isArray(ring) && ring.length >= 3 && pointInPoly(x, z, ring);
  for (const g of data.绿地 || []) {
    if (has(g.轮廓)) y = Math.max(y, 0.048);
  }
  for (const p of data.广场 || []) {
    if (has(p.轮廓)) y = Math.max(y, 0.095);
  }
  for (const s of data.运动场 || []) {
    if (has(s.轮廓)) y = Math.max(y, 0.11);
  }
  for (const lot of data.停车场 || []) {
    if (!Array.isArray(lot.位置) || !Array.isArray(lot.尺寸)) continue;
    const dx = x - lot.位置[0]; const dz = z - lot.位置[1];
    const rot = lot.旋转 || 0;
    const c = Math.cos(rot); const s = Math.sin(rot);
    const lx = dx * c - dz * s; const lz = dx * s + dz * c;
    if (Math.abs(lx) <= lot.尺寸[0] / 2 && Math.abs(lz) <= lot.尺寸[1] / 2) y = Math.max(y, 0.11);
  }
  for (const gz of data.高台区域 || []) {
    const dx = x - gz.中心[0]; const dz = z - gz.中心[1];
    const c = Math.cos(gz.旋转弧度 || 0); const s = Math.sin(gz.旋转弧度 || 0);
    const lx = dx * c - dz * s; const lz = dx * s + dz * c;
    if (Math.abs(lx) <= gz.半宽 && lz >= gz.z起 && lz <= gz.z止) y = Math.max(y, 0.17);
  }
  return y;
}

function buildPlacementContext(data, life) {
  const boundaryRings = (data.校园边界 || []).map((b) => b.轮廓).filter((r) => Array.isArray(r) && r.length >= 3);
  const buildings = (data.建筑 || []).filter((b) => Array.isArray(b.轮廓) && b.轮廓.length >= 3).map((b) => ({
    name: b.名称 || '', ring: b.轮廓, center: polyCentroid(b.轮廓), area: polyArea(b.轮廓),
  }));
  const roads = (data.道路 || []).filter((r) => Array.isArray(r.轮廓) && r.轮廓.length >= 2).map((r) => ({
    pts: r.轮廓, half: Math.max(1.2, (Number(r.宽度米) || 5) * 0.5), name: r.名称 || '',
  }));
  const waters = (data.水系 || []).filter((w) => Array.isArray(w.轮廓) && w.轮廓.length >= 3).map((w) => ({
    name: w.名称 || '', type: w.类型 || '', ring: w.轮廓, center: polyCentroid(w.轮廓), area: polyArea(w.轮廓),
  }));
  const plazas = (data.广场 || []).filter((p) => Array.isArray(p.轮廓) && p.轮廓.length >= 3).map((p) => ({
    name: p.名称 || '', ring: p.轮廓, center: polyCentroid(p.轮廓),
  }));
  const gates = (data.校门 || []).filter((g) => Array.isArray(g.位置)).map((g) => ({
    name: g.名称 || '', x: g.位置[0], z: g.位置[1],
  }));

  const insideBoundary = (x, z, edgePad = 2.6) => boundaryRings.some((ring) => pointInPoly(x, z, ring) && distToRingEdge(x, z, ring) >= edgePad);
  const roadClearance = (x, z) => {
    let min = Infinity;
    for (const r of roads) {
      const d = distToPolyline(x, z, r.pts) - r.half;
      if (d < min) min = d;
    }
    return min;
  };
  const nearestRoadDir = (x, z) => {
    let bestD = Infinity; let dir = null;
    for (const r of roads) {
      for (let i = 0; i < r.pts.length - 1; i += 1) {
        const a = r.pts[i]; const b = r.pts[i + 1];
        const d = distPointSeg(x, z, a[0], a[1], b[0], b[1]) - r.half;
        if (d < bestD) {
          bestD = d;
          const dx = b[0] - a[0]; const dz = b[1] - a[1];
          const len = Math.hypot(dx, dz) || 1;
          dir = [dx / len, dz / len];
        }
      }
    }
    return { dist: bestD, dir };
  };
  const openGround = (x, z, { roadPad = 1.7, wallPad = 1.45, waterPad = 1.35, boundaryPad = 2.8, lifePad = 0.8 } = {}) => {
    if (!insideBoundary(x, z, boundaryPad)) return false;
    if (roadClearance(x, z) < roadPad) return false;
    for (const b of buildings) {
      if (pointInPoly(x, z, b.ring) || distToRingEdge(x, z, b.ring) < wallPad) return false;
    }
    for (const w of waters) {
      if (pointInPoly(x, z, w.ring) || distToRingEdge(x, z, w.ring) < waterPad) return false;
    }
    if (life && typeof life.isWalkable === 'function') {
      if (!life.isWalkable(x, z, lifePad, true)) return false;
    }
    return true;
  };
  return { boundaryRings, buildings, roads, waters, plazas, gates, insideBoundary, roadClearance, nearestRoadDir, openGround };
}

function collectCandidates(ctx, data, rng) {
  const { waters, plazas, buildings, gates, openGround, roadClearance, nearestRoadDir } = ctx;
  const lake = [];
  const innerWaters = waters.filter((w) => w.type !== 'outer_river');
  const outerWaters = waters.filter((w) => w.type === 'outer_river');
  for (const w of [...innerWaters, ...outerWaters]) {
    const ring = w.ring;
    for (let i = 0; i < ring.length; i += 1) {
      const a = ring[i]; const b = ring[(i + 1) % ring.length];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(1, Math.floor(segLen / 9));
      for (let s = 0; s < steps; s += 1) {
        const f = (s + 0.5) / steps;
        const px = a[0] + (b[0] - a[0]) * f;
        const pz = a[1] + (b[1] - a[1]) * f;
        let ox = px - w.center[0]; let oz = pz - w.center[1];
        const len = Math.hypot(ox, oz) || 1;
        ox /= len; oz /= len;
        for (const off of [2.2, 3.1, 4.2]) {
          const x = px + ox * off; const z = pz + oz * off;
          if (openGround(x, z, { roadPad: 1.8, waterPad: 1.5 })) {
            lake.push({ x, z, lookX: w.center[0], lookZ: w.center[1], label: w.name, kind: 'lake' });
            break;
          }
        }
      }
    }
  }
  const plaza = [];
  for (const p of plazas) {
    const ring = p.ring;
    for (let i = 0; i < ring.length; i += 1) {
      const a = ring[i]; const b = ring[(i + 1) % ring.length];
      const mx = (a[0] + b[0]) / 2; const mz = (a[1] + b[1]) / 2;
      let ix = p.center[0] - mx; let iz = p.center[1] - mz;
      const il = Math.hypot(ix, iz) || 1;
      ix /= il; iz /= il;
      for (const [dx, dz] of [[ix * 2.0, iz * 2.0], [-ix * 2.4, -iz * 2.4], [ix * 3.2, iz * 3.2]]) {
        const x = mx + dx; const z = mz + dz;
        if (openGround(x, z, { roadPad: 1.8 })) {
          plaza.push({ x, z, lookX: p.center[0], lookZ: p.center[1], label: p.name, kind: 'plaza' });
        }
      }
    }
  }
  const building = [];
  const keyWords = ['图书馆', '教学楼', '食堂', '活动中心', '体育馆', '公寓', '宿舍', '实验'];
  const sortedB = [...buildings].sort((a, b) => {
    const ka = keyWords.some((k) => a.name.includes(k)) ? 1 : 0;
    const kb = keyWords.some((k) => b.name.includes(k)) ? 1 : 0;
    if (ka !== kb) return kb - ka;
    return b.area - a.area;
  }).slice(0, 22);
  for (const b of sortedB) {
    const ring = b.ring;
    for (let i = 0; i < ring.length; i += 1) {
      const a = ring[i]; const c = ring[(i + 1) % ring.length];
      const segLen = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (segLen < 4) continue;
      const mx = (a[0] + c[0]) / 2; const mz = (a[1] + c[1]) / 2;
      let ox = mx - b.center[0]; let oz = mz - b.center[1];
      const ol = Math.hypot(ox, oz) || 1;
      ox /= ol; oz /= ol;
      for (const off of [3.1, 4.3]) {
        const x = mx + ox * off; const z = mz + oz * off;
        if (openGround(x, z, { roadPad: 1.9 })) {
          building.push({ x, z, lookX: b.center[0], lookZ: b.center[1], label: b.name, kind: 'building' });
          break;
        }
      }
    }
  }
  const gate = [];
  for (const g of gates) {
    for (let k = 0; k < 16; k += 1) {
      const ang = (k / 16) * Math.PI * 2;
      for (const r of [6, 8, 10, 13]) {
        const x = g.x + Math.cos(ang) * r; const z = g.z + Math.sin(ang) * r;
        if (openGround(x, z, { roadPad: 2.2 })) {
          gate.push({ x, z, lookX: g.x, lookZ: g.z, label: g.name, kind: 'gate' });
          break;
        }
      }
    }
  }
  // 兜底：在校园边界内确定性撒点，确保任何校区都能补足道具数量
  const random = [];
  let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  for (const ring of ctx.boundaryRings) {
    for (const p of ring) {
      minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
      minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]);
    }
  }
  if (Number.isFinite(minX)) {
    for (let i = 0; i < 900 && random.length < 220; i += 1) {
      const x = minX + rng() * (maxX - minX);
      const z = minZ + rng() * (maxZ - minZ);
      if (openGround(x, z, { roadPad: 2.0, wallPad: 1.8, waterPad: 1.6 })) {
        const nd = nearestRoadDir(x, z);
        random.push({ x, z, lookX: x + (nd.dir ? nd.dir[0] : 1), lookZ: z + (nd.dir ? nd.dir[1] : 0), label: 'open', kind: 'open' });
      }
    }
  }
  return {
    lake: shuffle(lake, rng),
    plaza: shuffle(plaza, rng),
    building: shuffle(building, rng),
    gate: shuffle(gate, rng),
    random: shuffle(random, rng),
  };
}

// 放置器：维护已占点位，按候选池顺序取不与已有物件重叠且可通过地面校验的位置
class Placer {
  constructor(ctx, pools, rng) {
    this.ctx = ctx;
    this.pools = pools;
    this.rng = rng;
    this.used = [];
  }

  isFree(x, z, spacing, ignore = null) {
    for (const u of this.used) {
      if (u === ignore) continue;
      if (Math.hypot(x - u.x, z - u.z) < Math.max(spacing, u.r)) return false;
    }
    return true;
  }

  mark(x, z, r = 0) {
    const entry = { x, z, r };
    this.used.push(entry);
    return entry;
  }

  findIn(list, spacing, extra = {}) {
    for (const c of list) {
      if (c.__used) continue;
      if (!this.isFree(c.x, c.z, spacing)) continue;
      if (extra.validate && !extra.validate(c)) continue;
      c.__used = true;
      return c;
    }
    return null;
  }

  pick(prefs, spacing, extra = {}) {
    for (const pref of prefs) {
      const list = this.pools[pref.pool] || [];
      const max = pref.max ?? Infinity;
      let picked = 0;
      const out = [];
      for (const c of list) {
        if (picked >= max) break;
        if (c.__used) continue;
        if (!this.isFree(c.x, c.z, spacing)) continue;
        if (extra.validate && !extra.validate(c)) continue;
        c.__used = true;
        out.push(c);
        picked += 1;
        if (pref.stopAfter) break;
      }
      if (out.length > 0) return pref.count === 1 ? out[0] : out;
    }
    return null;
  }
}

function faceYaw(x, z, tx, tz) {
  // 低模道具正面朝本地 -Z：旋转后 -Z 指向目标
  return Math.atan2(-(tx - x), -(tz - z));
}

function roadAlignedYaw(ctx, x, z) {
  const nd = ctx.nearestRoadDir(x, z);
  if (nd.dir) return Math.atan2(nd.dir[0], nd.dir[1]);
  return 0;
}

// 淡水鱼按水体面积配额：内湖/池 round(面积/2000㎡)（单水体 2–8 条，<300㎡ 小池 1 条）；
// 外河/护校河 round(面积/2000㎡)（单水体 3–8 条）。用于修正旧版固定 12 条导致的小水池/窄内河过密、大湖与宽护城河过稀。
function buildFishPlacement(data, rng) {
  const waters = (data.水系 || []).filter((w) => Array.isArray(w.轮廓) && w.轮廓.length >= 3).map((w) => {
    const ring = w.轮廓;
    let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
    for (const p of ring) {
      minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
      minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]);
    }
    return { name: w.名称 || '', type: w.类型 || '', ring, area: polyArea(ring), minX, maxX, minZ, maxZ };
  });
  waters.sort((a, b) => (a.type === 'outer_river' ? 1 : 0) - (b.type === 'outer_river' ? 1 : 0) || b.area - a.area);
  const fish = [];
  let fishId = 0;
  for (const w of waters) {
    const rawQuota = Math.round(w.area / 2000);
    let quota;
    if (w.type === 'outer_river') quota = Math.max(3, Math.min(8, rawQuota));
    else if (w.area < 300) quota = 1;
    else quota = Math.max(2, Math.min(8, rawQuota));
    // 水体内部候选中心（距岸 ≥ 1.1m，与旧版一致）
    const centers = [];
    const step = 1.3;
    for (let x = w.minX; x <= w.maxX; x += step) {
      for (let z = w.minZ; z <= w.maxZ; z += step) {
        if (!pointInPoly(x, z, w.ring)) continue;
        const edge = distToRingEdge(x, z, w.ring);
        if (edge < 1.1) continue;
        centers.push({ x, z, maxR: Math.min(1.5, edge - 0.55) });
      }
    }
    if (!centers.length) continue;
    const chosen = [];
    // 同一水体先尽量拉开间距，放不下再逐级放宽，避免小水池鱼群挤成一团
    for (const minSep of [8, 6, 4.5, 3.4, 2.6, 2.0, 1.5, 1.1, 0.85, 0.6]) {
      let attempts = 0;
      while (chosen.length < quota && attempts < 120) {
        attempts += 1;
        const cand = centers[Math.floor(rng() * centers.length)];
        if (!cand) break;
        if (chosen.some((c) => Math.hypot(c.x - cand.x, c.z - cand.z) < minSep)) continue;
        chosen.push(cand);
      }
      if (chosen.length >= quota) break;
    }
    while (chosen.length < quota) chosen.push(centers[chosen.length % centers.length]);
    for (const c of chosen) {
      const r1 = rng(); const r2 = rng(); const r3 = rng();
      const kind = fishId % 3;
      const radius = Math.max(0.55, Math.min(c.maxR, 0.65 + r1 * 0.85));
      fish.push({
        waterName: w.name,
        waterType: w.type,
        type: FRESHWATER_FISH_KINDS[kind].key,
        kind,
        cx: c.x,
        cz: c.z,
        surfaceY: w.type === 'outer_river' ? 0.295 : 0.425,
        radius,
        rx: radius * (0.85 + r2 * 0.35),
        rz: radius * (0.75 + r3 * 0.35),
        baseAngle: r2 * Math.PI * 2,
        omega: (0.16 + r3 * 0.15) * (r1 > 0.5 ? 1 : -1),
        bobPhase: r1 * Math.PI * 2,
        scale: 0.6 + r2 * 0.36,
        fishId: fishId++,
      });
    }
  }
  return fish;
}

export async function createCampusAssets({ campus, data, bounds, life, pickables = [], onProgress }) {
  const campusId = data.元信息?.校区id || 'campus';
  const rng = mulberry32(hashString(campusId + '|lowpoly-v1'));
  const targets = resolveAssetTargets(data);
  const propCounts = scalePropMix(targets.props);
  const ctx = buildPlacementContext(data, life);
  const pools = collectCandidates(ctx, data, rng);
  // 停放架候选池：仅公寓/宿舍/教学/食堂/活动等建筑外围，不再使用随机空地兜底
  const prefBike = pools.building.filter((c) => /公寓|宿舍|教学|食堂|活动/.test(c.label || ''));
  pools.bike = [...prefBike, ...pools.building.filter((c) => !prefBike.includes(c))];
  const placer = new Placer(ctx, pools, rng);
  const layout = {
    props: [], scooters: [], fish: [],
    targets: { props: targets.props, farScooters: targets.farScooters, fish: 0 },
    shortfall: {},
  };
  const group = new THREE.Group();
  group.name = '低模资产';
  group.userData.noMerge = true;

  // ---------- 1) 街景道具（按面积分档数量；锚点：湖岸/广场/校门/建筑，open 兜底为 0） ----------
  const propPlacements = [];
  const addProp = (type, cand, yaw, anchorOverride = null) => {
    if (!cand) return null;
    const spec = PROP_SPECS[type];
    // 建筑墙距提高到 3.0m（估算），避免长椅/垃圾箱贴墙塞进楼侧窄缝或雨棚下
    if (!ctx.openGround(cand.x, cand.z, { roadPad: 1.5, wallPad: 3.0, waterPad: 1.15 })) return null;
    if (!placer.isFree(cand.x, cand.z, spec.spacing * 0.55)) return null;
    const mark = placer.mark(cand.x, cand.z, spec.spacing * 0.45);
    const rec = {
      type, x: cand.x, z: cand.z, yaw, scale: spec.scale,
      anchor: anchorOverride || cand.kind || 'open', label: cand.label || '', mark,
      pairedWith: null,
    };
    propPlacements.push(rec);
    return rec;
  };
  const pickAndPlace = (type, poolNames, yawFn, spacing) => {
    for (const name of poolNames) {
      for (const c of pools[name] || []) {
        if (c.__used) continue;
        if (!placer.isFree(c.x, c.z, spacing)) continue;
        const rec = addProp(type, c, yawFn(c));
        if (rec) { c.__used = true; return rec; }
      }
    }
    return null;
  };

  // 1.1 长椅：前 60% 优先湖岸（至少 4 件），其余广场；湖岸不足时回退广场
  const benchCount = propCounts.bench || 0;
  const lakeBenchQuota = Math.min(benchCount, Math.max(4, Math.round(benchCount * 0.6)));
  const benches = [];
  for (let i = 0; i < benchCount; i += 1) {
    const preferLake = i < lakeBenchQuota;
    const rec = pickAndPlace('bench', preferLake ? ['lake', 'plaza'] : ['plaza', 'lake'],
      (c) => faceYaw(c.x, c.z, c.lookX, c.lookZ), 4.0);
    if (rec) benches.push(rec);
  }
  // 1.2 垃圾桶：优先放在长椅侧后方 1.55m（修正旧版 1.45m 小于长椅占位半径 1.8m 导致恒被拒绝的问题），其余放广场/湖岸
  const binCount = propCounts.trash_bin || 0;
  let binsPlaced = 0;
  // 半数垃圾桶贴身配长椅（其余落广场/湖岸），兼顾“垃圾桶随长椅”与广场锚点数量
  const binPairLimit = Math.min(binCount, Math.ceil(binCount / 2));
  for (const b of benches) {
    if (binsPlaced >= binPairLimit) break;
    const spec = PROP_SPECS.trash_bin;
    for (const side of [1, -1]) {
      const sx = b.x + Math.cos(b.yaw) * 1.55 * side;
      const sz = b.z - Math.sin(b.yaw) * 1.55 * side;
      if (!ctx.openGround(sx, sz, { roadPad: 1.5, wallPad: 3.0, waterPad: 1.15 })) continue;
      if (!placer.isFree(sx, sz, 1.15, b.mark)) continue;
      const mark = placer.mark(sx, sz, 0.8);
      propPlacements.push({
        type: 'trash_bin', x: sx, z: sz, yaw: b.yaw, scale: spec.scale,
        anchor: b.anchor, label: b.label, mark, pairedWith: 'bench',
      });
      binsPlaced += 1;
      break;
    }
  }
  while (binsPlaced < binCount) {
    const rec = pickAndPlace('trash_bin', ['plaza', 'lake', 'gate'],
      (c) => faceYaw(c.x, c.z, c.lookX, c.lookZ), 2.0);
    if (!rec) break;
    binsPlaced += 1;
  }
  // 1.3 街道路名牌：校门优先
  const signCount = propCounts.street_sign || 0;
  for (let i = 0; i < signCount; i += 1) {
    if (!pickAndPlace('street_sign', ['gate', 'plaza'], (c) => faceYaw(c.x, c.z, c.lookX, c.lookZ), 3.2)) break;
  }
  // 1.4 导览/科普牌：建筑入口与外围
  const noticeCount = propCounts.notice_board || 0;
  for (let i = 0; i < noticeCount; i += 1) {
    if (!pickAndPlace('notice_board', ['building', 'plaza'], (c) => faceYaw(c.x, c.z, c.lookX, c.lookZ), 4.0)) break;
  }
  // 1.5 A 字提示牌：广场为主、建筑入口为辅
  const aframeCount = propCounts.aframe_sign || 0;
  const aframePlaza = Math.round(aframeCount * 0.6);
  for (let i = 0; i < aframeCount; i += 1) {
    const poolsTry = i < aframePlaza ? ['plaza', 'building'] : ['building', 'plaza'];
    if (!pickAndPlace('aframe_sign', poolsTry, (c) => faceYaw(c.x, c.z, c.lookX, c.lookZ) + Math.PI, 3.0)) break;
  }
  // 1.6 自行/电瓶车停放架：建筑外围（公寓/宿舍/教学/食堂/活动优先）
  const rackCount = propCounts.bike_rack || 0;
  for (let i = 0; i < rackCount; i += 1) {
    if (!pickAndPlace('bike_rack', ['bike', 'building'], (c) => roadAlignedYaw(ctx, c.x, c.z) + Math.PI / 2, 4.0)) break;
  }
  const placedTypeCount = {};
  for (const p of propPlacements) placedTypeCount[p.type] = (placedTypeCount[p.type] || 0) + 1;
  for (const [type, want] of Object.entries(propCounts)) {
    if ((placedTypeCount[type] || 0) < want) layout.shortfall[type] = want - (placedTypeCount[type] || 0);
  }

  // ---------- 2) 电瓶车点位：近景 1 辆（靠近道具集群）+ 远景低模按分档成排 ----------
  // 近景点位：优先广场核心词且距最近道具 2.6–8.5m，避免旧版孤立停放（瘦西湖曾距最近道具 29.8m）
  const nearPref = (c) => /图书|昭文|迎宾|南门|新教学/.test(c.label || '');
  const nearestPropDist = (c) => {
    let best = Infinity;
    for (const p of propPlacements) best = Math.min(best, Math.hypot(c.x - p.x, c.z - p.z));
    return best;
  };
  let nearSpot = null;
  const nearCandidates = [...pools.plaza, ...pools.building];
  let bestNearScore = Infinity;
  for (const c of nearCandidates) {
    if (c.__used) continue;
    if (!ctx.openGround(c.x, c.z, { roadPad: 2.6, wallPad: 3.0, waterPad: 1.6 })) continue;
    if (ctx.roadClearance(c.x, c.z) <= 2.2) continue;
    if (!placer.isFree(c.x, c.z, 2.6)) continue;
    const d = nearestPropDist(c);
    if (d < 2.6 || d > 8.5) continue;
    const score = d + (nearPref(c) ? 0 : 2.2) + Math.abs(d - 4.6) * 0.35;
    if (score < bestNearScore) { bestNearScore = score; nearSpot = c; }
  }
  if (!nearSpot) {
    bestNearScore = Infinity;
    for (const c of nearCandidates) {
      if (c.__used) continue;
      if (!ctx.openGround(c.x, c.z, { roadPad: 2.2, wallPad: 2.4, waterPad: 1.6 })) continue;
      if (ctx.roadClearance(c.x, c.z) <= 1.8) continue;
      if (!placer.isFree(c.x, c.z, 2.2)) continue;
      const d = nearestPropDist(c);
      const score = d + (nearPref(c) ? 0 : 2.2);
      if (score < bestNearScore) { bestNearScore = score; nearSpot = c; }
    }
  }
  if (!nearSpot) nearSpot = { x: 0, z: 0, label: 'open' };
  const nearYaw = roadAlignedYaw(ctx, nearSpot.x, nearSpot.z) + (rng() - 0.5) * 0.25;
  const scooterSpots = [{ kind: 'scooter_near', x: nearSpot.x, z: nearSpot.z, yaw: nearYaw, scale: 1.0, label: nearSpot.label || 'open' }];
  placer.mark(nearSpot.x, nearSpot.z, 2.2);

  // 远景电瓶车：按目标数成排（每排 ≤4 辆、间距 0.88m；文汇路/扬子津各 2 排）
  const farPref = pools.building.filter((c) => /公寓|宿舍|教学|食堂|活动/.test(c.label || ''));
  const farPool = shuffle([...farPref, ...pools.building.filter((c) => !farPref.includes(c))], rng);
  function tryFarRow(k, rowCenters, minRowSep, wallPad = 3.0) {
    for (const base of farPool) {
      if (base.__used) continue;
      if (Math.hypot(base.x - nearSpot.x, base.z - nearSpot.z) < 11) continue;
      if (rowCenters.some((rc) => Math.hypot(base.x - rc.x, base.z - rc.z) < minRowSep)) continue;
      const yaw = roadAlignedYaw(ctx, base.x, base.z) + (rng() - 0.5) * 0.14;
      const sideX = Math.cos(yaw); const sideZ = -Math.sin(yaw);
      const slots = [];
      for (let i = 0; i < k; i += 1) {
        const off = (i - (k - 1) / 2) * 0.88;
        const x = base.x + sideX * off;
        const z = base.z + sideZ * off;
        if (Math.hypot(x - nearSpot.x, z - nearSpot.z) < 3.2) continue;
        if (!placer.isFree(x, z, 0.72)) continue;
        if (!ctx.openGround(x, z, { roadPad: 1.5, wallPad, waterPad: 1.2 })) continue;
        slots.push({ x, z });
      }
      if (slots.length < k) continue;
      base.__used = true;
      for (const s of slots) placer.mark(s.x, s.z, 0.55);
      return { yaw, slots, cx: base.x, cz: base.z };
    }
    return null;
  }
  const farTarget = targets.farScooters;
  const perRow = farTarget === 6 ? 3 : 4;
  const rowCenters = [];
  let farRemaining = farTarget;
  while (farRemaining > 0) {
    const want = Math.min(perRow, farRemaining);
    let row = null;
    for (const wp of [3.0, 2.2]) {
      row = tryFarRow(want, rowCenters, 18, wp) || tryFarRow(want, rowCenters, 11, wp);
      if (!row && want > 3) row = tryFarRow(3, rowCenters, 11, wp);
      if (!row && want > 2) row = tryFarRow(2, rowCenters, 11, wp);
      if (row) break;
    }
    if (!row) break;
    rowCenters.push({ x: row.cx, z: row.cz });
    for (const s of row.slots) {
      scooterSpots.push({ kind: 'scooter_far', x: s.x, z: s.z, yaw: row.yaw + (rng() - 0.5) * 0.08, scale: 1.0, label: 'parking' });
    }
    farRemaining -= row.slots.length;
  }
  if (farRemaining > 0) layout.shortfall.farScooters = farRemaining;
  layout.rows = rowCenters.length;

  // ---------- 3) 加载低模道具 GLB 并合并街景道具 + 停放/远景电瓶车（统一精细度 3 造型随机配色）为单一顶点色网格 ----------
  onProgress?.('正在摆放低模街景与游鱼…');
  const propTypes = Object.keys(PATHS.props);
  const [propTemplates] = await Promise.all([
    Promise.all(propTypes.map((t) => getGeometryTemplate(PATHS.props[t]))),
  ]);
  const fishTemplates = buildFreshwaterFishGeometries();
  const propTemplateMap = Object.fromEntries(propTypes.map((t, i) => [t, propTemplates[i]]));
  const propBBoxMap = {};
  for (const t of propTypes) {
    const g = propTemplateMap[t];
    g.computeBoundingBox();
    propBBoxMap[t] = g.boundingBox.clone();
  }

  const dummy = new THREE.Object3D();
  const mergedParts = [];
  const addMergedGeometry = (template, x, z, yaw, scale) => {
    const gy = assetGroundY(x, z, data);
    dummy.position.set(x, gy, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    const g = template.clone();
    g.applyMatrix4(dummy.matrix);
    mergedParts.push(g);
  };
  for (const p of propPlacements) {
    const gy = assetGroundY(p.x, p.z, data);
    addMergedGeometry(propTemplateMap[p.type], p.x, p.z, p.yaw, p.scale);
    layout.props.push({
      type: p.type, x: Math.round(p.x * 100) / 100, y: Math.round(gy * 100) / 100,
      z: Math.round(p.z * 100) / 100, yaw: Math.round(p.yaw * 100) / 100,
      scale: p.scale, anchor: p.anchor, label: p.label,
    });
  }
  for (const s of scooterSpots) {
    const gy = assetGroundY(s.x, s.z, data);
    const look = pickScooterLook(rng);
    s.look = look;
    layout.scooters.push({
      kind: s.kind, style: look.style, palette: look.paletteId, label: look.label,
      x: Math.round(s.x * 100) / 100, y: Math.round(gy * 100) / 100,
      z: Math.round(s.z * 100) / 100, yaw: Math.round(s.yaw * 100) / 100,
    });
    addMergedGeometry(getParkedScooterGeometry(look.style, look.paletteId), s.x, s.z, s.yaw, 1.0);
  }
  if (mergedParts.length > 0) {
    const merged = mergedParts.length === 1 ? mergedParts[0] : mergeGeometries(mergedParts, false);
    if (mergedParts.length > 1) for (const g of mergedParts) g.dispose();
    merged.computeBoundingSphere();
    const staticPropsMesh = new THREE.Mesh(merged, vertexColorMat);
    staticPropsMesh.name = '低模街景道具与停放电瓶车';
    staticPropsMesh.castShadow = true;
    staticPropsMesh.receiveShadow = true;
    group.add(staticPropsMesh);
  }

  // ---------- 4) 停放/远景电瓶车已与街景道具合批（零额外 draw call），此处不再单独加载 GLB ----------

  // ---------- 5) 交互代理（全部街景道具 / 近景与远景电瓶车）与行走碰撞 ----------
  // 交互代理是不渲染的独立包围盒（不加入场景图，不增加 draw call / 着色器程序），仅进入 campus.pickables 供射线拾取；
  // 合并道具网格无法反查单个道具，因此对每件街景道具与每辆电瓶车各生成一个包围盒代理（估算尺寸，取自 GLB 包围盒）。
  const proxyGeo = new THREE.BoxGeometry(1, 1, 1);
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const proxyGroup = new THREE.Group();
  proxyGroup.name = '设施交互代理';
  const addPickProxy = (x, centerY, z, yaw, sx, sy, sz, meta) => {
    const m = new THREE.Mesh(proxyGeo, proxyMat);
    m.name = `交互_${meta.id}`;
    m.visible = false;
    m.position.set(x, centerY, z);
    m.rotation.y = yaw;
    m.scale.set(Math.max(0.45, sx), Math.max(0.45, sy), Math.max(0.45, sz));
    m.userData.pickMeta = meta;
    m.userData.assetInteract = true;
    m.updateMatrixWorld(true);
    proxyGroup.add(m); // 仅作容器保存引用，不挂入场景/资产组
    pickables.push(m);
    return m;
  };
  const makeFacilityMeta = (key, name, description, center, opts) => ({
    kind: 'facility',
    id: `asset/${campusId}/${key}`,
    name,
    category: '校园设施',
    major: false,
    inDirectory: false,
    description,
    center: { x: center.x, y: center.y, z: center.z },
    topY: opts.topY,
    span: opts.span,
    focusDist: opts.focusDist,
    focusHeight: opts.focusHeight,
    frontYaw: opts.frontYaw,
    facilityAction: opts.actionLabel ? { label: opts.actionLabel, feedback: opts.actionText } : null,
  });
  const propSeq = {};
  for (const p of propPlacements) {
    const spec = PROP_SPECS[p.type];
    const info = PROP_INTERACTIONS[p.type];
    if (!spec || !info) continue;
    const gy = assetGroundY(p.x, p.z, data);
    const bb = propBBoxMap[p.type];
    const size = bb.getSize(new THREE.Vector3()).multiplyScalar(p.scale);
    const localCenter = bb.getCenter(new THREE.Vector3()).multiplyScalar(p.scale);
    const cosY = Math.cos(p.yaw); const sinY = Math.sin(p.yaw);
    const cx = p.x + localCenter.x * cosY + localCenter.z * sinY;
    const cz = p.z - localCenter.x * sinY + localCenter.z * cosY;
    const cy = gy + localCenter.y;
    const idx = propSeq[p.type] = (propSeq[p.type] ?? -1) + 1;
    const meta = makeFacilityMeta(`${info.key}/${idx}`, info.name(p), info.desc, { x: cx, y: gy + 0.55, z: cz }, {
      topY: gy + Math.max(1.0, size.y),
      span: Math.max(1.8, Math.max(size.x, size.z)),
      focusDist: info.focusDist,
      focusHeight: gy + Math.max(1.5, size.y + 0.7),
      frontYaw: p.yaw,
      actionLabel: info.actionLabel,
      actionText: info.actionText,
    });
    addPickProxy(cx, cy, cz, p.yaw, size.x, size.y, size.z, meta);
  }
  const near = scooterSpots.find((s) => s.kind === 'scooter_near');
  if (near) {
    const gy = assetGroundY(near.x, near.z, data);
    const nearLabel = near.look?.label || '校园电瓶车';
    const meta = makeFacilityMeta('scooter/0', `校园电瓶车（${nearLabel}）`,
      `校园两轮电瓶车停放点（${nearLabel}，估算长约 1.8m、高约 1.1m；与小龟王/踏板车/电动自行车同精细度，车漆随机）。点击查看说明；骑行请使用校内电瓶车玩法。`,
      { x: near.x, y: gy + 0.65, z: near.z }, {
        topY: gy + 1.25, span: 2.4, focusDist: 4.4, focusHeight: gy + 1.8, frontYaw: near.yaw,
        actionLabel: '查看停车点',
        actionText: `${nearLabel}已撑好脚撑停放；靠近校内可借骑电瓶车按 F 骑行，出校未戴头盔会被交警罚款 ¥20。`,
      });
    addPickProxy(near.x, gy + 0.72, near.z, near.yaw, 1.05, 1.45, 2.0, meta);
  }
  // 停放/远景电瓶车同样可点击（每辆独立代理，成排停放点位）
  let farSeq = 0;
  for (const s of scooterSpots) {
    if (s.kind !== 'scooter_far') continue;
    const gy = assetGroundY(s.x, s.z, data);
    const key = `scooter-far/${farSeq}`;
    const farLabel = s.look?.label || '校园电瓶车';
    const meta = makeFacilityMeta(key, '成排停放电瓶车',
      `成排停放的两轮电瓶车（${farLabel}，估算长约 1.8m、高约 1.1m）：造型与小龟王/踏板车/电动自行车统一精细度，车漆随机。`,
      { x: s.x, y: gy + 0.6, z: s.z }, {
        topY: gy + 1.15, span: 2.0, focusDist: 4.6, focusHeight: gy + 1.7, frontYaw: s.yaw,
        actionLabel: '查看停放区',
        actionText: `${farLabel}成排撑好脚撑停放；靠近校内可借骑电瓶车按 F 骑行。`,
      });
    addPickProxy(s.x, gy + 0.64, s.z, s.yaw, 0.9, 1.35, 1.95, meta);
    farSeq += 1;
  }
  // 行走碰撞：全部街景道具 + 近景/远景电瓶车（估算圆形，life.addSolidCircles 写入 R-Tree）
  if (typeof life?.addSolidCircles === 'function') {
    const circles = [];
    for (const p of propPlacements) circles.push([p.x, p.z, PROP_SPECS[p.type].solidR]);
    for (const s of scooterSpots) circles.push([s.x, s.z, s.kind === 'scooter_near' ? 1.0 : 0.5]);
    life.addSolidCircles(circles);
  }

  // ---------- 6) 淡水鱼（按水体面积配额）：贴水面 InstancedMesh（每形态 1 个网格，共 ≤3 次绘制 / 同一着色器程序） ----------
  const fishStates = buildFishPlacement(data, rng);
  layout.targets.fish = fishStates.length;
  const fishMeshes = [];
  let fishTime = 0;
  if (fishStates.length > 0) {
    const byKind = [[], [], []];
    for (const f of fishStates) byKind[f.kind].push(f);
    for (let k = 0; k < 3; k += 1) {
      const list = byKind[k];
      if (list.length === 0) continue;
      const mesh = new THREE.InstancedMesh(fishTemplates[k], fishMat, list.length);
      mesh.name = `淡水鱼_${FRESHWATER_FISH_KINDS[k].name}`;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.userData.fishList = list;
      mesh.userData.isFish = true;
      // 鱼为动态 InstancedMesh：按命中实例序号返回缓存元数据，进入 pickables 供点击/悬停拾取（无需额外代理网格）
      mesh.userData.getPickMeta = (hit) => {
        const f = list[Number.isInteger(hit?.instanceId) ? hit.instanceId : 0];
        if (!f) return null;
        if (!f.meta) {
          const kind = FRESHWATER_FISH_KINDS[f.kind];
          f.meta = makeFacilityMeta(`fish/${f.fishId}`, `湖塘淡水鱼（${kind.name}）`,
            `程序化淡水鱼（${kind.name}，估算体长约 ${(0.9 * f.scale).toFixed(1)}–${(1.1 * f.scale).toFixed(1)}m）：贴水面游动于${f.waterName || '校园水体'}，为常见淡水鱼，不使用热带鱼或海水鱼模型。`,
            { x: f.cx, y: f.surfaceY + 0.06, z: f.cz }, {
              topY: f.surfaceY + 0.3, span: 1.6, focusDist: 4.4, focusHeight: f.surfaceY + 1.15, frontYaw: f.baseAngle,
              actionLabel: '观察游鱼',
              actionText: `${kind.name}在${f.waterName || '水面'}缓缓摆尾，背鳍与分叉尾鳍轻轻晃动。`,
            });
        }
        return f.meta;
      };
      group.add(mesh);
      fishMeshes.push(mesh);
      pickables.push(mesh);
    }
    for (const f of fishStates) {
      layout.fish.push({ type: f.type, x: Math.round(f.cx * 100) / 100, z: Math.round(f.cz * 100) / 100, surfaceY: f.surfaceY, radius: Math.round(f.radius * 100) / 100, scale: Math.round(f.scale * 100) / 100, water: f.waterName });
    }
  }

  const fishMatrixDummy = new THREE.Object3D();
  function updateFish(elapsed, dt) {
    if (fishMeshes.length === 0) return;
    fishTime += Math.max(0, Math.min(dt || 0.016, 0.1));
    for (const mesh of fishMeshes) {
      const list = mesh.userData.fishList;
      for (let i = 0; i < list.length; i += 1) {
        const f = list[i];
        const ang = f.baseAngle + f.omega * fishTime;
        const px = f.cx + Math.cos(ang) * f.rx;
        const pz = f.cz + Math.sin(ang) * f.rz;
        const vx = -Math.sin(ang) * f.rx * f.omega;
        const vz = Math.cos(ang) * f.rz * f.omega;
        const yaw = Math.atan2(vx, vz);
        const bob = Math.sin(fishTime * 2.1 + f.bobPhase) * 0.018;
        // 贴水面：鱼体中心略高于水面，下半身由不透明水面遮挡，远看为贴水游动的背脊与尾鳍
        fishMatrixDummy.position.set(px, f.surfaceY + 0.05 + bob, pz);
        fishMatrixDummy.rotation.set(0.06 * Math.sin(fishTime * 1.7 + f.bobPhase), yaw, 0.08 * Math.sin(fishTime * 1.3 + f.bobPhase));
        fishMatrixDummy.scale.setScalar(f.scale);
        fishMatrixDummy.updateMatrix();
        mesh.setMatrixAt(i, fishMatrixDummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  // 初始摆位一次，避免首帧实例矩阵为单位阵堆在原点
  updateFish(0, 0.016);

  group.userData.layout = layout;
  campus.add(group);

  return {
    group,
    layout,
    pickProxies: proxyGroup.children,
    update(elapsed, camera, dt = 0.016) {
      updateFish(elapsed, dt);
    },
  };
}
