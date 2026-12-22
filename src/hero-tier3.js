// 六校区 P2 核心地标楼宇实景精雕模块（18 座，对照官方实景照、sxxy 官网多角度实景与官方 2.5D 底图）
// 所有重复线脚、柱列、阳台栏板、百叶与屋面构件经 mergeTexturedGeometries 合批，严控 DrawCall
// 凡未在实景中直接量测的背面、屋顶设备及局部尺寸均以“估算”标明
import * as THREE from 'three';
import {
  addCompactPortico,
  addMerged,
  addUvBox,
  buildMerged,
  getCachedSolidMat,
  getCachedTileRoofMat,
  pushBox,
  cloneFacadeMat,
  createExtrudedPart,
  createPolygonHipRoof,
  createPerimeterBand,
  createSignMesh,
  findWallEdgeFacing,
  mergeTexturedGeometries,
} from './hero-helpers.js';
import { getStoneTexture } from './textures.js';

// 沿指定边段构建连续横梁/遮阳眉/窗间墙与竖向柱墩（返回 Group 便于合批挂接）
function addRibbonEdgeDetail(pierGeos, slabGeos, spandrelGeos, winGeos, x1, z1, x2, z2, {
  floors = 5,
  floorH = 3.6,
  bayW = 4.2,
  pierW = 0.42,
  pierD = 0.34,
  slabProj = 0.42,
  slabH = 0.28,
  spandrelH = 1.15,
  outwardSign = 1,
  winBaseOffset = 0.16,
  winH = 1.92,
  winMat5FGeos = null,
  startFloor = 0,
  plinthH = 0.95,
} = {}) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 2.0) return;
  const rotY = Math.atan2(dz, dx); // 局部 +X 沿边段
  // 局部 +Z = (-sin(rotY), cos(rotY))，若需要翻转则用 outwardSign
  const nx = -(dz / len) * outwardSign;
  const nz = (dx / len) * outwardSign;
  const tx = dx / len;
  const tz = dz / len;
  const mx = (x1 + x2) * 0.5;
  const mz = (z1 + z2) * 0.5;

  const localToWorld = (u, v) => [mx + tx * u + nx * v, mz + tz * u + nz * v];
  const faceAngle = Math.atan2(nx, nz);

  // 各层水平出挑眉板（含屋顶挑檐）
  for (let f = 1; f <= floors; f += 1) {
    const sy = f * floorH;
    const [wx, wz] = localToWorld(0, slabProj * 0.5);
    pushBox(slabGeos, len + 0.28, slabH, slabProj + 0.18, wx, sy - slabH * 0.5 + 0.04, wz, 0, faceAngle);
  }

  // 竖向柱墩（从勒脚顶贯通至檐下）
  const bayCount = Math.max(2, Math.round(len / bayW));
  for (let i = 0; i <= bayCount; i += 1) {
    const u = -len * 0.5 + (i / bayCount) * len;
    const [wx, wz] = localToWorld(u, pierD * 0.35);
    const totalH = floors * floorH;
    pushBox(pierGeos, pierW, totalH, pierD, wx, totalH * 0.5, wz, 0, faceAngle);
  }

  // 2F–5F 白色平滑窗下墙裙（1F 直接落在深灰水刷石勒脚上）
  for (let f = Math.max(1, startFloor); f < floors; f += 1) {
    const sy = f * floorH;
    const [wx, wz] = localToWorld(0, 0.14);
    pushBox(spandrelGeos, len - 0.16, spandrelH, 0.16, wx, sy + spandrelH * 0.5 + 0.02, wz, 0, faceAngle);
  }

  // 分格金属窗带
  const baySpan = len / bayCount;
  for (let f = 0; f < floors; f += 1) {
    const wyBase = f === 0 ? plinthH : f * floorH + spandrelH;
    const actualWinH = f === 0 ? Math.min(winH + 0.25, floorH - plinthH - 0.22) : winH;
    const targetWin = (winMat5FGeos && f === floors - 1) ? winMat5FGeos : winGeos;
    for (let bi = 0; bi < bayCount; bi += 1) {
      const u = -len * 0.5 + (bi + 0.5) * baySpan;
      const [wx, wz] = localToWorld(u, winBaseOffset);
      pushBox(targetWin, Math.max(1.2, baySpan - pierW - 0.16), actualWinH, 0.12, wx, wyBase + actualWinH * 0.5, wz, 0, faceAngle);
    }
  }
}

function addRooftopBox(geos, x, z, w, h, d, roofY) {
  pushBox(geos, w, h, d, x, roofY + h * 0.5, z);
}

// 计算外墙边外法线朝向向量（保证朝外背离中心点）
function outwardSignForEdge(x1, z1, x2, z2, refX, refZ) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz) || 1;
  const mx = (x1 + x2) * 0.5;
  const mz = (z1 + z2) * 0.5;
  const nx = -dz / len;
  const nz = dx / len;
  return ((mx - refX) * nx + (mz - refZ) * nz) >= 0 ? 1 : -1;
}

// =========================================================================
// 一、瘦西湖校区（3 座）
// =========================================================================

// 1. 瘦西湖 056商经楼（数学科学学院）—— 严格对照 056商经楼（数学科学院）.jpg、sxxy 官网正立面/中庭多角度实景照及官方 2.5D 底图
// 构成：主东西向 5F 条楼（灰褐水刷石勒脚/柱墩/挑眉板 + 乳白窗下墙裙 + 1F–4F 银灰窗/5F 深灰窗）
//       + 西南突出 5F 入口翼楼（白石 4 柱 3 跨内凹玻璃门厅 + 3 级宽石阶 + 2F–5F 连续外挑阳台栏板 + 竖牌“数学科学学院” + “数”“科”“院”绿底金字方匾 + 7 块金色荣誉铜牌）
//       + 东侧 4F 错层附楼（估算高度 14.0m）
export function buildShouxiShangjing056(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const H = 18.0; // 5F 标准教学科研楼（每层 3.6m，估算）
  const eastH = 14.0; // 东侧 4F 退台附楼（官方 2.5D 明确低于主楼，估算）
  const plinthH = 1.05;

  const whiteWallMat = getCachedSolidMat('#ece8e0', 0.80);
  const creamSpandrelMat = getCachedSolidMat('#f0ece4', 0.78);
  const marblePierMat = new THREE.MeshStandardMaterial({
    map: getStoneTexture('#eae6de'),
    bumpMap: stoneBump,
    bumpScale: 0.03,
    roughness: 0.42,
    metalness: 0.06,
  });
  const pebbleBrownMat = new THREE.MeshStandardMaterial({
    color: '#6b635b',
    bumpMap: stoneBump,
    bumpScale: 0.06,
    roughness: 0.88,
  });
  const eyebrowSlabMat = getCachedSolidMat('#82796e', 0.82);
  const roofDeckMat = getCachedSolidMat('#d0cec8', 0.86);
  const winSilverMat = new THREE.MeshStandardMaterial({ color: '#8f9ea8', emissive: '#9c783c', emissiveIntensity: 0.04, roughness: 0.24, metalness: 0.48, envMapIntensity: 1.5 });
  const winDark5FMat = new THREE.MeshStandardMaterial({ color: '#394148', emissive: '#826230', emissiveIntensity: 0.04, roughness: 0.28, metalness: 0.50, envMapIntensity: 1.4 });
  const stairGlassMat = getCachedSolidMat('#5c7c8e', 0.16, 0.55, 1.8);
  const stepMat = getCachedSolidMat('#c4c2bc', 0.76);
  const goldAwardMat = getCachedSolidMat('#d4a644', 0.30, 0.75);
  const sconceMat = new THREE.MeshStandardMaterial({ color: '#f5e2a8', emissive: '#ffcf70', emissiveIntensity: 0.6, roughness: 0.3 });

  // 1) 三段体量精准对齐官方 10 顶点 GIS 轮廓（x∈[101.35, 162.54], z∈[-133.19, -105.64]）
  const mainBody = addUvBox(bGroup, 130.7, -123.1, 58.0, 19.6, 0, H, whiteWallMat, roofDeckMat, pebbleBrownMat);
  const swWing = addUvBox(bGroup, 109.68, -109.94, 16.56, 6.90, 0, H, whiteWallMat, roofDeckMat, marblePierMat);
  const eastAnnex = addUvBox(bGroup, 161.0, -122.5, 3.25, 6.2, 0, eastH, whiteWallMat, roofDeckMat, pebbleBrownMat);
  const highlightMeshes = [mainBody, swWing, eastAnnex];

  // 2) 合批主东西翼 5F 灰褐水刷石勒脚、柱墩、逐层出挑眉板、乳白窗下墙裙及 1F–4F 银灰/5F 深灰窗带
  const pierGeos = [];
  const slabGeos = [];
  const spandrelGeos = [];
  const winGeos = [];
  const win5FGeos = [];
  const parapetGeos = [];
  const stairGeos = [];

  // 主翼 1F 勒脚圈（除 SW 翼交接处外围）
  pushBox(pierGeos, 41.9, plinthH, 0.32, 138.8, plinthH * 0.5, -113.28); // 南
  pushBox(pierGeos, 57.6, plinthH, 0.32, 130.8, plinthH * 0.5, -132.92); // 北
  pushBox(pierGeos, 0.32, plinthH, 19.8, 101.68, plinthH * 0.5, -123.15); // 西
  pushBox(pierGeos, 0.32, plinthH, 19.2, 159.72, plinthH * 0.5, -123.10); // 东
  pushBox(pierGeos, 16.6, plinthH, 0.32, 109.68, plinthH * 0.5, -113.45); // SW 西北内侧衔接

  // 南向主翼（避开 SW 翼东侧 x=117.97..159.7）
  addRibbonEdgeDetail(pierGeos, slabGeos, spandrelGeos, winGeos, 118.2, -113.3, 159.6, -113.2, {
    floors: 5, floorH: 3.6, bayW: 4.1, outwardSign: 1, winMat5FGeos: win5FGeos, plinthH,
  });
  // 北向主翼（全长 57.4m，实景背面按主翼同构估算）
  addRibbonEdgeDetail(pierGeos, slabGeos, spandrelGeos, winGeos, 159.4, -132.9, 102.0, -133.0, {
    floors: 5, floorH: 3.6, bayW: 4.1, outwardSign: 1, winMat5FGeos: win5FGeos, plinthH,
  });
  // 主翼西端（NW 侧）
  addRibbonEdgeDetail(pierGeos, slabGeos, spandrelGeos, winGeos, 101.7, -132.8, 101.65, -113.5, {
    floors: 5, floorH: 3.6, bayW: 3.9, outwardSign: 1, winMat5FGeos: win5FGeos, plinthH,
  });
  // 东翼东立面简洁窗格与檐带（outwardSign = -1 朝 +X 正东）
  addRibbonEdgeDetail(slabGeos, slabGeos, spandrelGeos, winGeos, 162.6, -125.2, 162.6, -119.6, {
    floors: 4, floorH: 3.5, bayW: 2.8, pierW: 0.25, slabProj: 0.25, outwardSign: -1, plinthH: 0.9,
  });

  // 平屋顶女儿墙 + 2 处白色楼梯间机房（官方 2.5D 底图实证）
  pushBox(parapetGeos, 58.2, 0.72, 0.42, 130.7, H + 0.36, -132.85);
  pushBox(parapetGeos, 42.0, 0.72, 0.42, 138.8, H + 0.36, -113.45);
  pushBox(parapetGeos, 0.42, 0.72, 27.3, 101.62, H + 0.36, -119.4);
  pushBox(parapetGeos, 0.42, 0.72, 19.6, 159.55, H + 0.36, -123.1);
  pushBox(parapetGeos, 16.9, 0.72, 0.42, 109.68, H + 0.36, -105.95);
  pushBox(parapetGeos, 0.42, 0.72, 7.6, 117.85, H + 0.36, -109.6);
  // 东附楼女儿墙
  pushBox(parapetGeos, 3.4, 0.55, 6.4, 161.0, eastH + 0.27, -122.5);
  // 屋顶设备/楼梯间白盒（估算）
  addRooftopBox(parapetGeos, 115.2, -120.5, 7.4, 2.35, 5.4, H);
  addRooftopBox(parapetGeos, 148.5, -122.8, 8.2, 2.15, 5.6, H);
  addRooftopBox(parapetGeos, 109.7, -109.6, 6.4, 1.85, 4.2, H);

  // 主翼顶局部白色山墙坡顶采光/机房小屋（对照 056商经楼（数学科学院）.jpg 上部白色三角山墙）
  const gableGeo = new THREE.ConeGeometry(3.2, 2.15, 4);
  gableGeo.rotateY(Math.PI * 0.25);
  gableGeo.scale(1.6, 1.0, 0.9);
  gableGeo.translate(132.4, H + 1.05, -117.6);
  parapetGeos.push(gableGeo);

  // 3) 西南入口翼楼（严格对照 sxxy 官网正立面照：4 根白大理石方柱 + 3 跨内凹玻璃门厅 + 3 级宽石阶 + 2F–5F 外挑阳台 + 全部匾额！）
  const swFrontZ = -105.77;
  const swCenterX = 109.68;
  const swWidth = 16.56;
  const swGroup = new THREE.Group();
  swGroup.position.set(swCenterX, 0, swFrontZ);
  swGroup.rotation.y = Math.atan2(0.031, 0.9995); // 微对齐 GIS 南边倾角

  // 1F 三级宽石阶
  const swStepGeos = [];
  for (let i = 0; i < 3; i += 1) {
    pushBox(swStepGeos, swWidth - 0.6, 0.17 * (3 - i), 0.44, 0, 0.085 * (3 - i), 0.45 + i * 0.42);
  }
  addMerged(swGroup, swStepGeos, stepMat, { castShadow: false });

  // 1F 四根白石方柱与内凹 3 跨深框玻璃门厅
  const swPierGeos = [];
  for (const px of [-6.85, -2.28, 2.28, 6.85]) {
    pushBox(swPierGeos, 0.95, 3.65, 1.25, px, 1.825, 0.18);
  }
  addMerged(swGroup, swPierGeos, marblePierMat);

  const lobbyDoor = new THREE.Mesh(new THREE.BoxGeometry(13.4, 3.25, 0.3), darkPortalMat);
  lobbyDoor.position.set(0, 1.92, -0.52);
  swGroup.add(lobbyDoor);
  // 2F–5F 实体外墙衬底（遮覆 1F 退缩门厅上方至阳台背墙，确保 1F 真正凹入、2F–5F 窗体贴墙无缝）
  const swUpperWall = new THREE.Mesh(new THREE.BoxGeometry(swWidth, H - 3.6, 0.78), whiteWallMat);
  swUpperWall.position.set(0, 3.6 + (H - 3.6) * 0.5, -0.44);
  swUpperWall.castShadow = true;
  swUpperWall.receiveShadow = true;
  swGroup.add(swUpperWall);

  // 内侧两柱竖向壁灯
  for (const sx of [-2.28, 2.28]) {
    const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.12), sconceMat);
    sconce.position.set(sx, 2.42, 0.84);
    swGroup.add(sconce);
  }

  // 2F–5F 四层全宽外挑阳台板 + 白混凝土柱式栏板 + 内退 3 跨铝框大窗
  const balSlabGeos = [];
  const balRailGeos = [];
  const balWinGeos = [];
  for (let f = 1; f <= 4; f += 1) {
    const fy = f * 3.6;
    pushBox(balSlabGeos, swWidth + 0.15, 0.28, 1.48, 0, fy + 0.14, 0.68);
    // 栏板顶扶手与底踢脚
    pushBox(balRailGeos, swWidth + 0.12, 0.14, 0.16, 0, fy + 1.16, 1.32);
    pushBox(balRailGeos, swWidth + 0.12, 0.52, 0.14, 0, fy + 0.52, 1.32);
    for (let bi = -3; bi <= 3; bi += 1) {
      pushBox(balRailGeos, 0.20, 0.96, 0.18, bi * 2.42, fy + 0.76, 1.32);
    }
    // 阳台后侧 3 跨大窗
    for (const wx of [-4.55, 0, 4.55]) {
      pushBox(balWinGeos, 3.65, 2.15, 0.14, wx, fy + 1.68, -0.02);
    }
  }
  // 5F 顶挑檐板（对齐主翼 5F 挑眉）
  pushBox(slabGeos, swWidth + 0.45, 0.34, 1.62, swCenterX, H + 0.05, swFrontZ + 0.65);

  addMerged(swGroup, balSlabGeos, eyebrowSlabMat);
  addMerged(swGroup, balRailGeos, creamSpandrelMat);
  addMerged(swGroup, balWinGeos, winSilverMat);

  // 最左侧 1F 大理石柱竖牌“数学科学学院”
  const vertPlaque = createSignMesh('数学科学学院', 'vertical_stone_black', 0.54, 1.72, { transparent: false });
  vertPlaque.position.set(-6.85, 2.12, 0.84);
  swGroup.add(vertPlaque);

  // 2F 阳台栏板 3 块深墨绿金字方匾：“数”“科”“院”
  for (const [bx, ch] of [[-5.1, '数'], [0, '科'], [5.1, '院']]) {
    const sq = createSignMesh(ch, 'square_green_gold', 0.92, 0.92, { transparent: false });
    sq.position.set(bx, 3.6 + 0.76, 1.43);
    swGroup.add(sq);
  }

  // 2F 阳台板下沿一排 7 块金色荣誉铜牌（对照 sxxy 官网正立面照）
  const awardGeos = [];
  for (let ai = -3; ai <= 3; ai += 1) {
    pushBox(awardGeos, 0.62, 0.40, 0.06, ai * 1.48, 3.40, 1.38);
  }
  addMerged(swGroup, awardGeos, goldAwardMat);

  // SW 翼西侧内凹竖向玻璃楼梯间带（估算）
  pushBox(stairGeos, 0.28, H - 1.8, 3.1, 101.32, H * 0.52, -111.2);

  bGroup.add(swGroup);
  for (const [geos, mat] of [
    [pierGeos, pebbleBrownMat],
    [slabGeos, eyebrowSlabMat],
    [spandrelGeos, creamSpandrelMat],
    [winGeos, winSilverMat],
    [win5FGeos, winDark5FMat],
    [parapetGeos, whiteWallMat],
    [stairGeos, stairGlassMat],
  ]) {
    const m = buildMerged(geos, mat);
    if (m) bGroup.add(m);
  }

  return { bodyMesh: mainBody, highlightMeshes, extraWallMats: [winSilverMat, winDark5FMat] };
}

// 2. 瘦西湖 057物理楼（对照 057物理楼.jpg：左主 5F 乳白教学楼 + 右突出 6F 入口翼楼高出一层 + 深出挑白顶檐 + 1F 米黄石门厅“物理科学与技术学院”）
export function buildShouxiPhysics057(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const H = 18.0; // 主体 5F
  const swH = 21.6; // SW 突出入口翼楼 6F（比主翼高出一层！）
  const creamWall = cloneFacadeMat(mats.wallMat, '#ede8de', { cellWidth: 2.3, coolRatio: 0.36 });
  const whiteMat = getCachedSolidMat('#f0eee8', 0.80);
  const concreteSlabMat = getCachedSolidMat('#cac8c0', 0.82);
  const beigeStoneMat = new THREE.MeshStandardMaterial({
    map: getStoneTexture('#d9c59d'),
    bumpMap: stoneBump,
    bumpScale: 0.04,
    roughness: 0.72,
  });
  const plinthMat = getCachedSolidMat('#888a88', 0.86);
  const roofMat = getCachedSolidMat('#c9c9c4', 0.86);

  // 严格贴合 GIS 12 顶点主体（5F）
  const part = createExtrudedPart(ring, null, 0.9, H, { ...mats, wallMat: creamWall, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.15, 0.55, 0.55, whiteMat));

  // SW 突出翼楼 6F 加高体量（x∈[-56.8, -34.4], z∈[-97.5, -84.2]）
  const swWing6F = addUvBox(bGroup, -45.5, -90.9, 21.8, 12.6, H - 0.1, swH - H + 0.1, creamWall, roofMat, plinthMat);
  const eaveGeos = [];
  pushBox(eaveGeos, 23.8, 0.58, 14.6, -45.5, swH + 0.12, -90.9); // 深出挑白色屋顶大檐
  pushBox(eaveGeos, 22.0, 0.52, 0.45, -45.5, swH + 0.65, -84.6);
  pushBox(eaveGeos, 22.0, 0.52, 0.45, -45.5, swH + 0.65, -97.1);
  addMerged(bGroup, eaveGeos, whiteMat);

  // SW 翼楼南立面：1F 米黄石门厅 + 2 级石阶 + 2F–5F 连续外挑阳台栏板 + “物理科学与技术学院”横牌
  const fGroup = new THREE.Group();
  fGroup.position.set(-45.5, 0, -84.45);
  const porticoWall = new THREE.Mesh(new THREE.BoxGeometry(19.6, 3.85, 0.65), beigeStoneMat);
  porticoWall.position.set(0, 1.925, 0.18);
  fGroup.add(porticoWall);
  const lobby = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.1, 0.3), darkPortalMat);
  lobby.position.set(1.5, 1.75, 0.52);
  fGroup.add(lobby);

  const stepGeos = [];
  for (let i = 0; i < 2; i += 1) {
    pushBox(stepGeos, 10.6, 0.16 * (2 - i), 0.44, 1.5, 0.08 * (2 - i), 0.85 + i * 0.42);
  }
  addMerged(fGroup, stepGeos, concreteSlabMat, { castShadow: false });

  const balGeos = [];
  const railGeos = [];
  for (let f = 1; f <= 4; f += 1) {
    const fy = f * 3.6;
    pushBox(balGeos, 21.8, 0.28, 1.35, 0, fy + 0.14, 0.62);
    pushBox(railGeos, 21.8, 0.14, 0.14, 0, fy + 1.12, 1.24);
    for (let rx = -9.6; rx <= 9.6; rx += 2.4) {
      pushBox(railGeos, 0.16, 0.88, 0.16, rx, fy + 0.68, 1.24);
    }
    pushBox(railGeos, 21.8, 0.12, 0.12, 0, fy + 0.62, 1.24);
  }
  addMerged(fGroup, balGeos, concreteSlabMat);
  addMerged(fGroup, railGeos, whiteMat);

  const phySign = createSignMesh('物理科学与技术学院', 'stone_black_horiz', 6.8, 1.12, { transparent: false });
  phySign.position.set(-4.6, 2.72, 0.56);
  fGroup.add(phySign);
  bGroup.add(fGroup);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, swWing6F], extraWallMat: creamWall };
}

// 3. 瘦西湖 008教学楼（对照 25d_shouxi_008.jpg：4F 多翼合院 + 褐灰/米白横条立面 + 3 组白格玻璃采光天窗 + 南向入口门厅）
export function buildShouxiTeaching008(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 14.4; // 4F 综合教学楼
  const wallMat = cloneFacadeMat(mats.wallMat, '#dcd6cb', { cellWidth: 2.4, coolRatio: 0.34 });
  const taupeMat = getCachedSolidMat('#8d8478', 0.82);
  const creamMat = getCachedSolidMat('#efeae0', 0.78);
  const glassSkyMat = getCachedSolidMat('#466c84', 0.14, 0.52, 1.9);
  const plinthMat = getCachedSolidMat('#696763', 0.88);
  const roofMat = getCachedSolidMat('#c4c3be', 0.86);

  const part = createExtrudedPart(ring, null, 0.85, H, { ...mats, wallMat, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  for (const fy of [3.6, 7.2, 10.8, 14.2]) {
    bGroup.add(createPerimeterBand(ring, fy, 0.38, 0.34, fy > 13 ? creamMat : taupeMat));
  }

  // 3 组标志性白色格栅玻璃采光天窗（均校验严格位于屋顶轮廓内，距屋檐 ≥10m，估算尺寸）
  const frameGeos = [];
  const glassGeos = [];
  for (const [sx, sz, sw, sd] of [
    [-119.0, 178.0, 10.6, 5.6],
    [-91.0, 178.0, 10.8, 5.8],
    [-55.0, 230.0, 10.8, 5.8],
  ]) {
    pushBox(glassGeos, sw, 0.65, sd, sx, H + 0.55, sz);
    for (let xi = -sw * 0.5; xi <= sw * 0.5; xi += sw / 4) {
      pushBox(frameGeos, 0.24, 0.92, sd + 0.4, sx + xi, H + 0.55, sz);
    }
    pushBox(frameGeos, sw + 0.4, 0.92, 0.26, sx, H + 0.55, sz - sd * 0.5);
    pushBox(frameGeos, sw + 0.4, 0.92, 0.26, sx, H + 0.55, sz + sd * 0.5);
  }
  addMerged(bGroup, glassGeos, glassSkyMat, { castShadow: false });
  addMerged(bGroup, frameGeos, creamMat);

  const southWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14);
  addCompactPortico(bGroup, southWall, {
    width: 11.8, depth: 3.4, canopyY: 4.1, canopyMat: creamMat, pierMat: taupeMat,
    darkPortalMat, signText: '008 教 学 楼', signStyle: 'teaching_plaque', signW: 6.2, signH: 1.05,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: wallMat };
}

// =========================================================================
// 二、扬子津校区（5 座：红陶面砖 + 白混凝土柱廊阳台体系）
// =========================================================================

// 4. 扬子津 007向学楼（商学院）（对照 007向学楼（商学院）.jpg：1F 白色通长方柱廊 + 2F–5F 红陶砖墙 + 白色水平层带与栏杆）
export function buildYangzijinXiangxue007(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 18.0;
  const brickMat = cloneFacadeMat(mats.wallMat, '#a84b3e', { cellWidth: 2.3, coolRatio: 0.30 });
  const whiteMat = getCachedSolidMat('#ecebe5', 0.76);
  const plinthMat = getCachedSolidMat('#7a7874', 0.86);
  const roofMat = getCachedSolidMat('#b9b6ae', 0.86);

  const part = createExtrudedPart(ring, null, 0.75, H, { ...mats, wallMat: brickMat, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 1F 白柱廊层带 + 各层白挑线 + 平屋顶白女儿墙
  bGroup.add(createPerimeterBand(ring, 0.75, 2.95, 0.24, whiteMat));
  for (const fy of [3.75, 7.35, 10.95, 14.55, 17.85]) {
    bGroup.add(createPerimeterBand(ring, fy, fy > 17 ? 0.65 : 0.32, 0.42, whiteMat));
  }

  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0.2, 16) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14);
  if (frontWall) {
    const colGeos = [];
    const span = Math.min(frontWall.len - 2, 34);
    for (let u = -span * 0.5; u <= span * 0.5; u += 4.2) {
      const px = frontWall.mx - frontWall.nz * u + frontWall.nx * 1.45;
      const pz = frontWall.mz + frontWall.nx * u + frontWall.nz * 1.45;
      pushBox(colGeos, 0.48, 3.8, 0.48, px, 1.9, pz, 0, frontWall.rotY);
    }
    pushBox(colGeos, span + 1.2, 0.36, 2.4, frontWall.mx + frontWall.nx * 1.0, 3.92, frontWall.mz + frontWall.nz * 1.0, 0, frontWall.rotY);
    pushBox(colGeos, span + 1.2, 0.14, 0.12, frontWall.mx + frontWall.nx * 2.05, 4.92, frontWall.mz + frontWall.nz * 2.05, 0, frontWall.rotY);
    addMerged(bGroup, colGeos, whiteMat);
  }
  addCompactPortico(bGroup, frontWall, {
    width: 9.8, depth: 3.1, canopyY: 4.1, canopyMat: whiteMat, pierMat: whiteMat,
    darkPortalMat, signText: '向 学 楼', signStyle: 'gold_brown_plaque', signW: 5.4, signH: 1.05,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: brickMat };
}

// 5. 扬子津 008立学楼（信息）（对照 008立学楼（信息）.jpg：1F 退缩玻璃幕墙+白柱廊 + 2F–5F 浅灰白饰面 + 顶层厚红陶女儿墙 + 双层挑空玻璃中庭）
export function buildYangzijinLixue008(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 18.0;
  const lightWall = cloneFacadeMat(mats.wallMat, '#dfe1de', { cellWidth: 2.3, coolRatio: 0.44 });
  const redBrickMat = getCachedSolidMat('#9c4438', 0.80);
  const whiteMat = getCachedSolidMat('#efeee8', 0.75);
  const glassMat = getCachedSolidMat('#3b5868', 0.14, 0.56, 1.9);
  const stepMat = getCachedSolidMat('#6c6f73', 0.84);
  const roofMat = getCachedSolidMat('#b9b6ae', 0.86);

  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: lightWall, roofCapMat: roofMat, plinthMat: stepMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 标志性顶层高大红陶砖女儿墙 + 白色檐下腰带
  bGroup.add(createPerimeterBand(ring, H - 0.1, 1.35, 0.48, redBrickMat));
  bGroup.add(createPerimeterBand(ring, H - 0.42, 0.34, 0.54, whiteMat));
  bGroup.add(createPerimeterBand(ring, 3.72, 0.42, 0.52, whiteMat));

  // 滨湖长边：通高 1F 退缩幕墙 + 白色细长柱廊 + 双层挑空玻璃中庭 + 4 级深色石阶（对照 008立学楼（信息）.jpg）
  const lakeWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 30) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 12);
  if (lakeWall) {
    const lg = new THREE.Group();
    lg.position.set(lakeWall.mx, 0, lakeWall.mz);
    lg.rotation.y = lakeWall.rotY;
    const span = Math.min(lakeWall.len - 4, 48);
    const colGeos = [];
    for (let u = -span * 0.5; u <= span * 0.5; u += 4.6) {
      pushBox(colGeos, 0.42, 3.9, 0.42, u, 1.95, 1.65);
    }
    pushBox(colGeos, span + 1.5, 0.38, 2.2, 0, 3.98, 0.95);
    // 挑空玻璃中庭两侧高白柱
    for (const sx of [-4.2, 4.2]) {
      pushBox(colGeos, 0.52, 11.4, 0.52, sx, 5.7, 1.5);
    }
    addMerged(lg, colGeos, whiteMat);
    const atriumGlass = new THREE.Mesh(new THREE.BoxGeometry(10.8, 10.6, 0.35), glassMat);
    atriumGlass.position.set(0, 5.5, 0.16);
    lg.add(atriumGlass);
    const stepGeos = [];
    for (let i = 0; i < 4; i += 1) {
      pushBox(stepGeos, 12.0, 0.16 * (4 - i), 0.42, 0, 0.08 * (4 - i), 1.95 + i * 0.42);
    }
    addMerged(lg, stepGeos, stepMat, { castShadow: false });
    const sign = createSignMesh('立 学 楼', 'gold_brown_plaque', 5.8, 1.15, { transparent: false });
    sign.position.set(0, 4.62, 2.1);
    lg.add(sign);
    bGroup.add(lg);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: lightWall };
}

// 6. 扬子津 009笃学楼（商学院）（对照 009笃学楼（商学院）_01.jpg：红陶砖墙 + 白竖向饰带 + 标志性白色圆柱塔与顶部镂空圆环檐）
export function buildYangzijinDuxue009(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const H = 18.0;
  const brickMat = cloneFacadeMat(mats.wallMat, '#a6483a', { cellWidth: 2.3, coolRatio: 0.30 });
  const whiteMat = getCachedSolidMat('#ecebe5', 0.76);
  const darkRoofMat = getCachedTileRoofMat('#4d4b49', roofPbr);
  const plinthMat = getCachedSolidMat('#767b78', 0.86);

  const part = createExtrudedPart(ring, null, 0.8, H, { ...mats, wallMat: brickMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 7.2, 0.35, 0.38, whiteMat));
  bGroup.add(createPerimeterBand(ring, H - 0.18, 0.48, 0.56, whiteMat));

  const hip = createPolygonHipRoof(ring, obb, 2.4, darkRoofMat);
  hip.position.y = H + 0.30;
  bGroup.add(hip);

  // 标志性圆柱塔 + 红陶腰带 + 8 支撑短柱托起镂空圆环檐（对照 009笃学楼（商学院）_01.jpg，外移避免与坡顶碰撞穿插）
  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, -0.5, 0.86, 10) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 10);
  const rx = frontWall ? frontWall.mx + frontWall.nx * 4.8 : obb.cx - obb.length * 0.25;
  const rz = frontWall ? frontWall.mz + frontWall.nz * 4.8 : obb.cz + obb.width * 0.22;
  const rotunda = new THREE.Group();
  rotunda.position.set(rx, 0, rz);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, H + 0.4, 24), whiteMat);
  cyl.position.y = (H + 0.4) * 0.5;
  cyl.castShadow = true;
  rotunda.add(cyl);
  const redBand = new THREE.Mesh(new THREE.CylinderGeometry(4.52, 4.52, 2.8, 24), getCachedSolidMat('#9e4234', 0.80));
  redBand.position.y = H - 3.6;
  rotunda.add(redBand);
  const strutGeos = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    pushBox(strutGeos, 0.24, 1.35, 0.24, Math.cos(a) * 4.05, H + 1.05, Math.sin(a) * 4.05, 0, -a);
  }
  const ringCap = new THREE.Mesh(new THREE.TorusGeometry(4.1, 0.34, 8, 28), getCachedSolidMat('#d2d1cb', 0.78));
  ringCap.rotation.x = Math.PI * 0.5;
  ringCap.position.y = H + 1.75;
  ringCap.castShadow = true;
  addMerged(rotunda, strutGeos, whiteMat);
  rotunda.add(ringCap);
  bGroup.add(rotunda);

  addCompactPortico(bGroup, frontWall, {
    width: 9.2, depth: 2.8, canopyY: 4.0, canopyMat: whiteMat, pierMat: whiteMat,
    darkPortalMat, signText: '笃 学 楼', signStyle: 'gold_brown_plaque', signW: 5.4, signH: 1.05,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, cyl], extraWallMat: brickMat };
}

// 7. 扬子津 010博学楼（信息）（扬子津统一红陶砖+白柱廊现代学院群风格，6F 平屋顶，部分细部估算）
export function buildYangzijinBoxue010(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 21.6; // 6F
  const brickMat = cloneFacadeMat(mats.wallMat, '#a44a3c', { cellWidth: 2.3, coolRatio: 0.34 });
  const whiteMat = getCachedSolidMat('#ecebe5', 0.76);
  const glassMat = getCachedSolidMat('#3f5f72', 0.14, 0.54, 1.8);
  const roofMat = getCachedSolidMat('#bab8b0', 0.86);
  const plinthMat = getCachedSolidMat('#787670', 0.86);

  const part = createExtrudedPart(ring, null, 0.8, H, { ...mats, wallMat: brickMat, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 0.8, 2.95, 0.25, whiteMat));
  for (const fy of [3.75, 10.95, 18.15, 21.45]) {
    bGroup.add(createPerimeterBand(ring, fy, fy > 21 ? 0.72 : 0.36, 0.44, whiteMat));
  }

  // 屋顶双楼梯间白盒（估算）
  const pGeos = [];
  addRooftopBox(pGeos, obb.cx - obb.length * 0.2, obb.cz, 10.5, 2.4, 6.2, H);
  addRooftopBox(pGeos, obb.cx + obb.length * 0.2, obb.cz, 10.5, 2.4, 6.2, H);
  addMerged(bGroup, pGeos, whiteMat);

  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 12) || findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 12);
  if (frontWall) {
    const gStrip = new THREE.Mesh(new THREE.BoxGeometry(8.8, H - 5.2, 0.42), glassMat);
    gStrip.position.set(frontWall.mx + frontWall.nx * 0.24, 4.4 + (H - 5.2) * 0.5, frontWall.mz + frontWall.nz * 0.24);
    gStrip.rotation.y = frontWall.rotY;
    bGroup.add(gStrip);
  }
  addCompactPortico(bGroup, frontWall, {
    width: 10.6, depth: 3.2, canopyY: 4.2, canopyMat: whiteMat, pierMat: whiteMat,
    darkPortalMat, signText: '博 学 楼', signStyle: 'gold_brown_plaque', signW: 5.8, signH: 1.1,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: brickMat };
}

// 8. 扬子津 020实学楼（建工）（对照 020实学楼（建工）_01.jpg：1F 灰白抹灰 + 2F–6F 红陶砖 + 厚重双阶白檐花岗岩巨柱门厅“建筑科学与工程学院” + 3F 阳台）
export function buildYangzijinShixue020(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const H = 21.6; // 6F
  const brickMat = cloneFacadeMat(mats.wallMat, '#a24638', { cellWidth: 2.3, coolRatio: 0.30 });
  const whiteMat = getCachedSolidMat('#eceae4', 0.78);
  const graniteMat = new THREE.MeshStandardMaterial({
    map: getStoneTexture('#c9c5bc'),
    bumpMap: stoneBump,
    bumpScale: 0.045,
    roughness: 0.66,
  });
  const plinthMat = getCachedSolidMat('#7c7a74', 0.86);
  const roofMat = getCachedSolidMat('#b9b6ae', 0.86);

  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: brickMat, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 0.72, 3.05, 0.24, whiteMat));
  bGroup.add(createPerimeterBand(ring, 3.78, 0.42, 0.56, whiteMat));
  bGroup.add(createPerimeterBand(ring, H - 0.15, 0.72, 0.52, whiteMat));

  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 18) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 18);
  if (frontWall) {
    const pg = new THREE.Group();
    pg.position.set(frontWall.mx, 0, frontWall.mz);
    pg.rotation.y = frontWall.rotY;
    // 2 根厚重花岗岩方柱 + 双阶白色大挑檐 + 3 级花岗岩石阶
    const pGeos = [];
    for (const sx of [-4.15, 4.15]) {
      pushBox(pGeos, 1.15, 3.85, 1.15, sx, 1.925, 2.55);
    }
    addMerged(pg, pGeos, graniteMat);
    const cGeos = [];
    pushBox(cGeos, 10.6, 0.52, 3.6, 0, 4.05, 1.8);
    pushBox(cGeos, 11.2, 0.34, 4.0, 0, 4.46, 1.95);
    // 3F 标志性外挑白栏阳台（对照实景图）
    pushBox(cGeos, 9.8, 0.26, 1.35, 0, 7.35, 0.68);
    pushBox(cGeos, 9.8, 0.12, 0.12, 0, 8.32, 1.28);
    for (let rx = -4.6; rx <= 4.6; rx += 1.53) {
      pushBox(cGeos, 0.12, 0.88, 0.12, rx, 7.86, 1.28);
    }
    addMerged(pg, cGeos, whiteMat);

    const sGeos = [];
    for (let i = 0; i < 3; i += 1) {
      pushBox(sGeos, 9.2, 0.17 * (3 - i), 0.44, 0, 0.085 * (3 - i), 2.85 + i * 0.44);
    }
    addMerged(pg, sGeos, graniteMat, { castShadow: false });

    const door = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.25, 0.24), darkPortalMat);
    door.position.set(0, 1.9, 0.16);
    pg.add(door);

    const lintelSign = createSignMesh('建筑科学与工程学院', 'gold_brown_plaque', 7.4, 0.96, { transparent: false });
    lintelSign.position.set(0, 4.46, 3.98);
    const pierPlaque = createSignMesh('建工学院', 'vertical_gold', 0.42, 1.25, { transparent: false });
    pierPlaque.position.set(-4.15, 2.05, 3.16);
    pg.add(lintelSign, pierPlaque);
    bGroup.add(pg);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: brickMat };
}

// =========================================================================
// 三、文汇路校区（4 座）
// =========================================================================

// 9. 文汇路 021生技科研楼（对照 25d_wenhuilu_021.jpg：5F 浅粉白实验楼 + 淡粉褐竖向壁柱 + 淡绿灰平顶女儿墙与屋顶风箱）
export function buildWenhuiluBiotech021(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 18.0; // 5F
  const wallMat = cloneFacadeMat(mats.wallMat, '#e8e0dc', { cellWidth: 2.3, coolRatio: 0.40 });
  const accentMat = getCachedSolidMat('#d1b8ae', 0.78);
  const whiteMat = getCachedSolidMat('#f0ede8', 0.78);
  const roofMat = getCachedSolidMat('#b9c2bd', 0.86);
  const plinthMat = getCachedSolidMat('#7a7874', 0.86);

  const part = createExtrudedPart(ring, null, 0.75, H, { ...mats, wallMat, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.12, 0.82, 0.46, whiteMat));
  bGroup.add(createPerimeterBand(ring, 3.7, 0.32, 0.34, accentMat));

  const pGeos = [];
  addRooftopBox(pGeos, obb.cx - obb.length * 0.32, obb.cz - 3.0, 7.2, 2.5, 5.2, H);
  addRooftopBox(pGeos, obb.cx + 4.0, obb.cz + 1.5, 3.8, 1.45, 3.2, H);
  addMerged(bGroup, pGeos, accentMat);

  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 12);
  addCompactPortico(bGroup, frontWall, {
    width: 9.2, depth: 2.9, canopyY: 4.0, canopyMat: whiteMat, pierMat: accentMat,
    darkPortalMat, signText: '生技科研楼', signStyle: 'teaching_plaque', signW: 5.4, signH: 0.98,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: wallMat };
}

// 10. 文汇路 028动科楼（对照 028动科楼_01.jpg：青灰砖砌墙体 + 红陶瓦四坡顶 + 浅灰白混凝土腰线 + 标志性 4 柱红陶条砖大平挑檐门厅）
export function buildWenhuiluAnimalSci028(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const H = 14.4; // GIS 标注 4F，部分实景老翼 2F 按真实轮廓做四坡红陶瓦顶
  const greyBrickMat = cloneFacadeMat(mats.wallMat, '#8d908e', { cellWidth: 2.3, coolRatio: 0.32 });
  const lightBandMat = getCachedSolidMat('#d8d6cf', 0.80);
  const redTileRoof = getCachedTileRoofMat('#9c4738', roofPbr);
  const terracottaFascia = getCachedSolidMat('#a44c3c', 0.78);
  const plinthMat = getCachedSolidMat('#6c6d6a', 0.88);

  const part = createExtrudedPart(ring, null, 0.8, H, { ...mats, wallMat: greyBrickMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  for (const fy of [3.6, 7.2, 10.8, 14.15]) {
    bGroup.add(createPerimeterBand(ring, fy, 0.30, 0.36, lightBandMat));
  }
  const hip = createPolygonHipRoof(ring, obb, 2.8, redTileRoof);
  hip.position.y = H + 0.08;
  bGroup.add(hip);

  // 标志性 4 方柱大平挑檐红陶条砖额枋门厅（对照 028动科楼_01.jpg）
  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 18) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 18);
  if (frontWall) {
    const pg = new THREE.Group();
    pg.position.set(frontWall.mx, 0, frontWall.mz);
    pg.rotation.y = frontWall.rotY;
    const pGeos = [];
    for (const sx of [-6.0, -2.0, 2.0, 6.0]) {
      pushBox(pGeos, 0.56, 3.8, 0.56, sx, 1.9, 3.25);
    }
    pushBox(pGeos, 14.6, 0.32, 3.8, 0, 0.16, 1.9);
    addMerged(pg, pGeos, lightBandMat);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.72, 3.85), terracottaFascia);
    fascia.position.set(0, 4.12, 1.9);
    fascia.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.0, 0.24), darkPortalMat);
    door.position.set(0, 1.8, 0.14);
    const sign = createSignMesh('动 科 楼', 'teaching_plaque', 5.2, 0.96, { transparent: false });
    sign.position.set(0, 4.14, 3.86);
    pg.add(fascia, door, sign);
    bGroup.add(pg);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: greyBrickMat };
}

// 11. 文汇路 071牛奶加工厂（扬大康源乳业 blue_shed 2F：洁净白厂房 + 钢蓝腰带 + 弧脊蓝彩钢顶 + 双不锈钢储奶立罐，罐体估算）
export function buildWenhuiluDairy071(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 7.2; // 2F 洁净工坊
  const whiteWall = cloneFacadeMat(mats.wallMat, '#eff1f0', { cellWidth: 2.8, coolRatio: 0.48 });
  const whiteMat = getCachedSolidMat('#eff1f0', 0.72);
  const blueMat = getCachedSolidMat('#34689c', 0.54, 0.18);
  const blueRoofMat = getCachedSolidMat('#2e6296', 0.44, 0.34);
  const steelMat = getCachedSolidMat('#cfd6dc', 0.22, 0.78, 1.8);
  const plinthMat = getCachedSolidMat('#7f868c', 0.84);

  const part = createExtrudedPart(ring, null, 0.6, H, { ...mats, wallMat: whiteWall, roofCapMat: blueRoofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 0.6, 1.35, 0.24, blueMat));
  bGroup.add(createPerimeterBand(ring, H - 0.15, 0.42, 0.42, blueMat));

  // 轻钢彩钢双坡大跨屋盖 + 银色檩条（估算）
  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(obb.width * 0.42, obb.width * 0.42, obb.length * 0.86, 16, 1, false, -Math.PI / 2, Math.PI),
    blueRoofMat
  );
  roof.rotation.z = Math.PI * 0.5;
  roof.rotation.y = -obb.angle;
  roof.scale.set(1, 0.24, 0.86);
  roof.position.set(obb.cx, H + 0.1, obb.cz);
  roof.castShadow = true;
  bGroup.add(roof);

  // 标志性双立式不锈钢储奶罐（康源乳业源头标识，估算）
  const siloGeos = [];
  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 10) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 10);
  const baseX = frontWall ? frontWall.mx + frontWall.nx * 2.1 - frontWall.nz * 8.5 : obb.cx - 8;
  const baseZ = frontWall ? frontWall.mz + frontWall.nz * 2.1 + frontWall.nx * 8.5 : obb.cz + 8;
  for (let si = 0; si < 2; si += 1) {
    const sx = baseX + (frontWall ? -frontWall.nz : 1) * (si * 3.4);
    const sz = baseZ + (frontWall ? frontWall.nx : 0) * (si * 3.4);
    const cyl = new THREE.CylinderGeometry(1.32, 1.32, 8.2, 18);
    cyl.translate(sx, 4.1, sz);
    siloGeos.push(cyl);
    const dome = new THREE.SphereGeometry(1.32, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    dome.translate(sx, 8.2, sz);
    siloGeos.push(dome);
  }
  addMerged(bGroup, siloGeos, steelMat);

  addCompactPortico(bGroup, frontWall, {
    width: 11.2, depth: 3.4, canopyY: 4.1, canopyMat: blueMat, pierMat: whiteMat,
    darkPortalMat, signText: '扬大康源乳业 · 牛奶加工厂', signStyle: 'dorm_blue_plaque', signW: 7.4, signH: 1.05,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, roof], extraWallMat: whiteWall };
}

// 12. 文汇路 标本馆（对照 标本馆.jpg：毛石灰勒脚 + 2F 洁白平顶高女儿墙 + 节奏感白立壁柱 + 阶梯檐线，修正原错误四坡顶）
export function buildWenhuiluSpecimenHall(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const H = 8.4; // 含高女儿墙
  const whiteWall = cloneFacadeMat(mats.wallMat, '#eeece6', { cellWidth: 2.3, coolRatio: 0.34 });
  const whiteTrim = getCachedSolidMat('#f4f2ec', 0.78);
  const ashlarMat = new THREE.MeshStandardMaterial({
    map: getStoneTexture('#7a7d7f'),
    bumpMap: stoneBump,
    bumpScale: 0.08,
    roughness: 0.90,
  });
  const roofMat = getCachedSolidMat('#c2c1bc', 0.86);

  const part = createExtrudedPart(ring, null, 1.15, H, { ...mats, wallMat: whiteWall, roofCapMat: roofMat, plinthMat: ashlarMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 阶梯檐口线脚与高女儿墙（完全匹配 标本馆.jpg）
  bGroup.add(createPerimeterBand(ring, 4.35, 0.22, 0.30, whiteTrim));
  bGroup.add(createPerimeterBand(ring, H - 1.35, 0.32, 0.48, whiteTrim));
  bGroup.add(createPerimeterBand(ring, H - 0.12, 0.65, 0.36, whiteTrim));

  // 四面节奏感白色外凸壁柱
  const pilGeos = [];
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const sign = outwardSignForEdge(x1, z1, x2, z2, obb.cx, obb.cz);
    const count = Math.max(2, Math.round(len / 4.2));
    for (let k = 0; k <= count; k += 1) {
      const t = k / count;
      const px = x1 + (x2 - x1) * t;
      const pz = z1 + (z2 - z1) * t;
      const ang = Math.atan2(-(z2 - z1) * sign, (x2 - x1) * sign);
      pushBox(pilGeos, 0.46, H - 1.3, 0.38, px, 1.15 + (H - 1.3) * 0.5, pz, 0, ang);
    }
  }
  addMerged(bGroup, pilGeos, whiteTrim);

  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 14) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14);
  addCompactPortico(bGroup, frontWall, {
    width: 8.6, depth: 2.5, canopyY: 4.1, canopyMat: whiteTrim, pierMat: ashlarMat,
    darkPortalMat, signText: '标 本 馆', signStyle: 'teaching_plaque', signW: 4.8, signH: 0.96,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteWall };
}

// =========================================================================
// 四、江阳路北校区（4 座）
// =========================================================================

// 13. 江阳北 002行园（对照 002行园.jpg：5F 白小瓷砖体量 + 中灰砖水平窗下带 + 端墙 4 块竖排外凸红陶方饰 + 左侧加高楼梯塔）
export function buildJybXingyuan002(bGroup, ring, obb, mats, darkPortalMat) {
  // 估算：实景照为五层现代楼体，修正原层高估算 10.8m -> 15.2m
  const H = 15.2;
  const whiteTileWall = cloneFacadeMat(mats.wallMat, '#e9eae6', { cellWidth: 2.2, coolRatio: 0.38 });
  const whiteMat = getCachedSolidMat('#f0f1ec', 0.72);
  const midGreyBand = getCachedSolidMat('#8d9296', 0.78);
  const rustPanelMat = getCachedSolidMat('#b54b38', 0.76);
  const roofMat = getCachedSolidMat('#c4c6c4', 0.86);
  const plinthMat = getCachedSolidMat('#6f7478', 0.86);

  const part = createExtrudedPart(ring, null, 0.75, H, { ...mats, wallMat: whiteTileWall, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  for (const fy of [3.2, 6.2, 9.2, 12.2]) {
    bGroup.add(createPerimeterBand(ring, fy, 1.05, 0.28, midGreyBand));
  }
  // 标志性厚实白色平出挑檐板
  bGroup.add(createPerimeterBand(ring, H - 0.15, 0.65, 0.78, whiteMat));

  // 短端墙 4 块竖向排列外凸红陶/铁锈红方形饰板（对照 002行园.jpg）
  const endWall = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 8) || findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 8);
  if (endWall) {
    const rGeos = [];
    for (let f = 1; f <= 4; f += 1) {
      pushBox(rGeos, 1.85, 1.85, 0.36, endWall.mx + endWall.nx * 0.24, f * 3.05 + 0.9, endWall.mz + endWall.nz * 0.24, 0, endWall.rotY);
    }
    addMerged(bGroup, rGeos, rustPanelMat);
    // 加高楼梯塔体量（对照 002行园.jpg 左侧高出主屋顶）
    const tower = addUvBox(bGroup, endWall.mx - endWall.nx * 2.6, endWall.mz - endWall.nz * 2.6, 5.6, 6.2, H - 0.1, 2.2, whiteTileWall, roofMat, plinthMat);
    tower.rotation.y = endWall.rotY;
  }

  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 14);
  addCompactPortico(bGroup, frontWall, {
    width: 8.8, depth: 2.8, canopyY: 3.4, canopyMat: whiteMat, pierMat: whiteMat,
    darkPortalMat, signText: '行 园', signStyle: 'teaching_plaque', signW: 4.4, signH: 0.92,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteTileWall };
}

// 14. 江阳北 007实验动物楼（对照 007实验动物楼.jpg：2F 青炭灰砖砌 + 米卡其勒脚/三道腰线/转角 + 暗红铁锈檐边浅坡顶 + 标准“实验动物楼|007”蓝白牌）
export function buildJybAnimalLab007(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const H = 7.2;
  const charBrick = cloneFacadeMat(mats.wallMat, '#666868', { cellWidth: 2.3, coolRatio: 0.30 });
  const tanTrim = getCachedSolidMat('#c7b898', 0.80);
  const rustFascia = getCachedSolidMat('#7c382c', 0.78);
  const darkRoof = getCachedTileRoofMat('#505458', roofPbr);

  const part = createExtrudedPart(ring, null, 0.78, H, { ...mats, wallMat: charBrick, plinthMat: tanTrim });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  for (const fy of [1.25, 3.65, 6.66]) {
    bGroup.add(createPerimeterBand(ring, fy, 0.28, 0.30, tanTrim));
  }
  bGroup.add(createPerimeterBand(ring, H - 0.24, 0.20, 0.34, rustFascia));

  const hip = createPolygonHipRoof(ring, obb, 1.9, darkRoof);
  hip.position.y = H + 0.04;
  bGroup.add(hip);

  // 左端无窗山墙悬挂扬大标准蓝白牌“实验动物楼|007”
  const endWall = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 8) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 10);
  if (endWall) {
    const plaque = createSignMesh('实验动物楼|007', 'campus_blue_white', 2.4, 0.72, { transparent: false });
    plaque.position.set(endWall.mx + endWall.nx * 0.22, 4.45, endWall.mz + endWall.nz * 0.22);
    plaque.rotation.y = endWall.rotY;
    bGroup.add(plaque);
  }
  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 12);
  addCompactPortico(bGroup, frontWall, {
    width: 6.8, depth: 2.2, canopyY: 3.45, noColumns: true, canopyMat: tanTrim, pierMat: tanTrim,
    darkPortalMat, steps: 2,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: charBrick };
}

// 15. 江阳北 028医学院科研楼（对照 028医学院科研楼.jpg：6F 洁白平滑抹灰 + 逐层深灰分格凹缝 + 齐平白女儿墙 + 无柱悬挑灰混凝土雨棚）
export function buildJybMedLab028(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 21.6;
  const whiteWall = cloneFacadeMat(mats.wallMat, '#edece6', { cellWidth: 2.3, coolRatio: 0.42 });
  const grooveMat = getCachedSolidMat('#6c7175', 0.80);
  const canopyMat = getCachedSolidMat('#9fa2a4', 0.76);
  const whiteParapet = getCachedSolidMat('#f2f1eb', 0.78);
  const roofMat = getCachedSolidMat('#c4c5c2', 0.86);

  const part = createExtrudedPart(ring, null, 0.7, H, { ...mats, wallMat: whiteWall, roofCapMat: roofMat, plinthMat: grooveMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  for (const fy of [3.6, 7.2, 10.8, 14.4, 18.0]) {
    bGroup.add(createPerimeterBand(ring, fy, 0.14, 0.24, grooveMat));
  }
  bGroup.add(createPerimeterBand(ring, H - 0.12, 0.62, 0.34, whiteParapet));

  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14);
  addCompactPortico(bGroup, frontWall, {
    width: 8.6, depth: 2.9, canopyY: 3.7, canopyH: 0.38, noColumns: true, canopyMat, pierMat: whiteParapet,
    darkPortalMat, steps: 2, signText: '医学院科研楼', signStyle: 'teaching_plaque', signW: 5.6, signH: 1.0,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteWall };
}

// 16. 江阳北 045医疗中心楼（对照 045医疗中心楼_01.jpg：4F 米白立面 + 1F 浅灰横条砖 + 外挑白檐退台女儿墙 + 东端敞开外楼梯 + “教育超市 →”蓝牌 + 弧顶车棚）
export function buildJybMedCenter045(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 14.4;
  const creamWall = cloneFacadeMat(mats.wallMat, '#edeae2', { cellWidth: 2.3, coolRatio: 0.38 });
  const whiteMat = getCachedSolidMat('#f2f0ea', 0.78);
  const plinthMat = getCachedSolidMat('#696d70', 0.86);
  const shedMat = getCachedSolidMat('#39464f', 0.42, 0.45);
  const roofMat = getCachedSolidMat('#c4c4bf', 0.86);

  const part = createExtrudedPart(ring, null, 0.82, H, { ...mats, wallMat: creamWall, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 0.82, 2.75, 0.24, getCachedSolidMat('#dcdad4', 0.76)));
  for (const fy of [3.65, 7.25, 10.85]) {
    bGroup.add(createPerimeterBand(ring, fy, 0.24, 0.38, whiteMat));
  }
  bGroup.add(createPerimeterBand(ring, H - 0.14, 0.56, 0.68, whiteMat));

  // 东侧敞开外挂混凝土楼梯间 + “教育超市 →”蓝牌（对照 045医疗中心楼_01.jpg）
  const eastWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 12);
  if (eastWall) {
    const sg = new THREE.Group();
    sg.position.set(eastWall.mx, 0, eastWall.mz);
    sg.rotation.y = eastWall.rotY;
    const stGeos = [];
    for (let f = 0; f < 3; f += 1) {
      pushBox(stGeos, 4.2, 1.1, 2.6, 0, f * 3.6 + 1.2, 1.3);
      pushBox(stGeos, 4.2, 0.22, 2.7, 0, (f + 1) * 3.6, 1.35);
    }
    addMerged(sg, stGeos, creamWall);
    const dirSign = createSignMesh('教育超市 →', 'dorm_blue_plaque', 2.4, 0.64, { transparent: false });
    dirSign.position.set(0, 2.25, 2.64);
    sg.add(dirSign);
    bGroup.add(sg);
  }

  // 南侧紧凑弧顶单车棚（估算）与标准楼牌“医疗中心楼|045”
  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 16);
  if (frontWall) {
    const shed = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.2, Math.min(18, frontWall.len * 0.48), 10, 1, false, -Math.PI / 2, Math.PI),
      shedMat
    );
    shed.rotation.z = Math.PI * 0.5;
    shed.rotation.y = frontWall.rotY + Math.PI * 0.5;
    shed.scale.set(1, 0.35, 1);
    shed.position.set(frontWall.mx + frontWall.nx * 3.0, 2.35, frontWall.mz + frontWall.nz * 3.0);
    bGroup.add(shed);
    const plaque = createSignMesh('医疗中心楼|045', 'campus_blue_white', 2.6, 0.78, { transparent: false });
    plaque.position.set(frontWall.mx + frontWall.nx * 0.26, 4.3, frontWall.mz + frontWall.nz * 0.26);
    plaque.rotation.y = frontWall.rotY;
    bGroup.add(plaque);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: creamWall };
}

// =========================================================================
// 五、江阳路南校区（2 座）
// =========================================================================

// 17. 江阳南 019马院行政楼（对照 019马院行政楼_01.jpg：青灰老砖砌体 + 浅灰勒脚/腰线 + 深灰双坡屋顶 + 无柱平挑混凝土雨棚 + “马院行政楼|019”蓝白牌）
export function buildJynMarxAdmin019(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const H = 14.4; // GIS 标注 4F，延续实景青灰砖+浅灰混凝土腰线形制
  const blueGreyBrick = cloneFacadeMat(mats.wallMat, '#7d8387', { cellWidth: 2.3, coolRatio: 0.30 });
  const greyConcrete = getCachedSolidMat('#c9c9c4', 0.80);
  const darkRoof = getCachedTileRoofMat('#4d5258', roofPbr);

  const part = createExtrudedPart(ring, null, 0.78, H, { ...mats, wallMat: blueGreyBrick, plinthMat: greyConcrete });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  for (const fy of [3.65, 7.25, 10.85, 14.2]) {
    bGroup.add(createPerimeterBand(ring, fy, 0.30, 0.34, greyConcrete));
  }
  const hip = createPolygonHipRoof(ring, obb, 2.5, darkRoof);
  hip.position.y = H + 0.10;
  bGroup.add(hip);

  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 14);
  addCompactPortico(bGroup, frontWall, {
    width: 6.4, depth: 2.3, canopyY: 3.65, canopyH: 0.30, noColumns: true,
    canopyMat: greyConcrete, pierMat: greyConcrete, darkPortalMat, steps: 2,
  });
  if (frontWall) {
    const plaque = createSignMesh('马院行政楼|019', 'campus_blue_white', 2.6, 0.78, { transparent: false });
    plaque.position.set(frontWall.mx - frontWall.nz * 5.2 + frontWall.nx * 0.24, 3.05, frontWall.mz + frontWall.nx * 5.2 + frontWall.nz * 0.24);
    plaque.rotation.y = frontWall.rotY;
    bGroup.add(plaque);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: blueGreyBrick };
}

// 18. 江阳南 050水文大厅（现代水文监测文化地标，2F 19.4m × 9.8m；白石+通高蓝灰展窗+青蓝檐饰+门口水文标尺雕塑，细部估算）
export function buildJynHydrology050(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 7.2; // 2F 文化展厅
  const whiteStone = cloneFacadeMat(mats.wallMat, '#edece6', { cellWidth: 2.4, coolRatio: 0.42 });
  const whiteTrim = getCachedSolidMat('#f4f3ee', 0.74);
  const tealTrim = getCachedSolidMat('#2c6b78', 0.56, 0.16);
  const glassMat = getCachedSolidMat('#3b6a82', 0.12, 0.58, 2.0);
  const plinthMat = getCachedSolidMat('#6f7478', 0.86);
  const roofMat = getCachedSolidMat('#c4c8ca', 0.84);

  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: whiteStone, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.15, 0.58, 0.82, whiteTrim));
  bGroup.add(createPerimeterBand(ring, H + 0.35, 0.22, 0.90, tealTrim));

  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 10) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 10);
  if (frontWall) {
    const gBay = new THREE.Mesh(new THREE.BoxGeometry(Math.min(12.8, frontWall.len * 0.68), H - 1.5, 0.32), glassMat);
    gBay.position.set(frontWall.mx + frontWall.nx * 0.18, 0.9 + (H - 1.5) * 0.5, frontWall.mz + frontWall.nz * 0.18);
    gBay.rotation.y = frontWall.rotY;
    bGroup.add(gBay);

    // 门口竖立“水文标尺”文化雕塑柱（估算）
    const gGeos = [];
    const sx = frontWall.mx + frontWall.nx * 3.1 + frontWall.nz * 5.2;
    const sz = frontWall.mz + frontWall.nz * 3.1 - frontWall.nx * 5.2;
    pushBox(gGeos, 0.42, 4.2, 0.18, sx, 2.1, sz, 0, frontWall.rotY);
    addMerged(bGroup, gGeos, tealTrim);
    const tickGeos = [];
    for (let yi = 0; yi < 7; yi += 1) {
      pushBox(tickGeos, 0.28, 0.08, 0.22, sx, 0.65 + yi * 0.52, sz, 0, frontWall.rotY);
    }
    addMerged(bGroup, tickGeos, whiteTrim);
  }
  addCompactPortico(bGroup, frontWall, {
    width: 7.4, depth: 2.5, canopyY: 3.65, canopyMat: whiteTrim, pierMat: tealTrim,
    darkPortalMat, steps: 2, signText: '水 文 大 厅', signStyle: 'teaching_plaque', signW: 4.8, signH: 0.96,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteStone };
}

// =========================================================================
// 六、收官 2 栋核心地标学生宿舍（达成 70/70 全校区核心地标精雕）
// =========================================================================

// 19. 荷花池 012学生宿舍1#（对照 012学生宿舍1＃.jpg：6F 长条矩形浅灰瓷砖外墙 + 暖米黄砖勒脚 + 6 道深灰横向腰线 + 双联内凹阳台/晾衣杆/双空调外机 + 西端单层门厅公告栏）
export function buildHehuachiDorm012(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 1.2; // 估算：1F 暖米黄劈开砖勒脚
  const H = 20.4; // 6F（1.2 + 6×3.2m，估算）
  const lightGreyWall = cloneFacadeMat(mats.wallMat, '#dfe3e6', { cellWidth: 2.3, coolRatio: 0.30 });
  const tanPlinthMat = getCachedSolidMat('#cbb89d', 0.86);
  const stripeMat = getCachedSolidMat('#9ba2a8', 0.80);
  const whiteMat = getCachedSolidMat('#f0f1ee', 0.78);
  const redEdgeMat = getCachedSolidMat('#9c493a', 0.78);
  const roofMat = getCachedSolidMat('#b8bcc0', 0.86);
  const acMat = getCachedSolidMat('#eceee9', 0.58, 0.12);
  const metalMat = getCachedSolidMat('#8c949c', 0.38, 0.62);
  const recessMat = getCachedSolidMat('#394148', 0.85);

  const part = createExtrudedPart(ring, null, plinthH, H, { ...mats, wallMat: lightGreyWall, roofCapMat: roofMat, plinthMat: tanPlinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);

  // 每层楼板线连续中灰瓷砖横向腰线 + 顶部白挑檐 + 微露砖红檐边
  for (let f = 1; f < 6; f += 1) {
    bGroup.add(createPerimeterBand(ring, plinthH + f * 3.2 - 0.13, 0.26, 0.32, stripeMat));
  }
  bGroup.add(createPerimeterBand(ring, H - 0.14, 0.38, 0.56, whiteMat));
  bGroup.add(createPerimeterBand(ring, H + 0.24, 0.18, 0.36, redEdgeMat));

  // 在 OBB 局部坐标下布置南北长立面双联内凹阳台、晾衣杆、落水管与双联空调外机（估算）
  const localGrp = new THREE.Group();
  localGrp.position.set(obb.cx, 0, obb.cz);
  localGrp.rotation.y = -obb.angle;
  const halfL = obb.length * 0.5;
  const halfW = obb.width * 0.5;

  const slabGeos = [];
  const recessGeos = [];
  const acGeos = [];
  const railGeos = [];
  const pipeGeos = [];

  const bayCount = 14;
  const usableL = Math.max(12, obb.length - 4.4);
  const pitch = usableL / bayCount;
  for (const side of [-1, 1]) {
    const faceZ = side * halfW;
    for (let bi = 0; bi < bayCount; bi += 1) {
      const bx = -usableL * 0.5 + (bi + 0.5) * pitch;
      for (let fl = 1; fl < 6; fl += 1) {
        const fy = plinthH + fl * 3.2;
        pushBox(slabGeos, pitch * 0.68, 0.18, 0.52, bx, fy + 0.08, faceZ + side * 0.18);
        pushBox(recessGeos, pitch * 0.62, 2.25, 0.16, bx, fy + 1.32, faceZ + side * 0.05);
        pushBox(railGeos, pitch * 0.64, 0.07, 0.07, bx, fy + 1.05, faceZ + side * 0.40);
        // 隔间实体墙墩上成对挂装白色分体空调外机
        if (bi % 2 === 1 && bi < bayCount - 1) {
          const px = bx + pitch * 0.5;
          pushBox(acGeos, 0.72, 0.50, 0.30, px - 0.40, fy + 0.85, faceZ + side * 0.22);
          pushBox(acGeos, 0.72, 0.50, 0.30, px + 0.40, fy + 0.85, faceZ + side * 0.22);
        }
      }
      if (bi % 3 === 0) {
        pushBox(pipeGeos, 0.11, H - 0.4, 0.11, bx - pitch * 0.44, (H - 0.4) * 0.5, faceZ + side * 0.18);
      }
    }
  }

  // 西端短山墙：6 层竖向楼梯间条窗 + 单层平顶突出门厅与两侧黑板公告橱窗
  const endX = -halfL;
  for (let fl = 0; fl < 6; fl += 1) {
    pushBox(recessGeos, 0.16, 1.85, 1.65, endX - 0.06, plinthH + fl * 3.2 + 1.35, -3.2);
  }
  const entryBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.3, 8.6), tanPlinthMat);
  entryBox.position.set(endX - 1.25, 1.65, 0);
  entryBox.castShadow = true;
  entryBox.receiveShadow = true;
  const entryFascia = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.46, 9.1), stripeMat);
  entryFascia.position.set(endX - 1.35, 3.45, 0);
  entryFascia.castShadow = true;
  const entryDoor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.55, 2.4), darkPortalMat);
  entryDoor.position.set(endX - 2.56, 1.38, 0);
  for (const bz of [-2.85, 2.85]) {
    pushBox(recessGeos, 0.14, 1.35, 1.95, endX - 2.56, 1.68, bz);
  }
  const dormSign = createSignMesh('012 学生宿舍 1#', 'dorm_blue_plaque', 3.4, 0.68, { transparent: false });
  dormSign.position.set(endX - 2.87, 3.46, 0);
  dormSign.rotation.y = -Math.PI * 0.5;
  localGrp.add(entryBox, entryFascia, entryDoor, dormSign);

  addMerged(localGrp, slabGeos, whiteMat);
  addMerged(localGrp, recessGeos, recessMat, { castShadow: false });
  addMerged(localGrp, acGeos, acMat);
  addMerged(localGrp, railGeos, metalMat, { castShadow: false });
  addMerged(localGrp, pipeGeos, whiteMat, { castShadow: false });
  bGroup.add(localGrp);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: lightGreyWall };
}

// 20. 瘦西湖 念泗1#(学生公寓)（严格贴合 46 顶点锯齿 GIS 轮廓，6F 米白外廊 + 7 座北侧屋顶楼梯间机房 + 南侧 5 段折线阳台栏杆 + 屋顶太阳能阵列，细部估算）
export function buildShouxiNiansi01(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 1.05; // 估算
  const H = 21.6; // 6F 学生公寓
  const warmCreamWall = cloneFacadeMat(mats.wallMat, '#e7e4dc', { cellWidth: 2.4, coolRatio: 0.28 });
  const whiteTrim = getCachedSolidMat('#f0eee8', 0.78);
  const plinthMat = getCachedSolidMat('#7d8082', 0.86);
  const roofMat = getCachedSolidMat('#bcbeb9', 0.86);
  const metalMat = getCachedSolidMat('#8b939a', 0.36, 0.64);
  const solarMat = getCachedSolidMat('#284c74', 0.16, 0.62, 1.5);
  const recessMat = getCachedSolidMat('#34404a', 0.85);

  const part = createExtrudedPart(ring, null, plinthH, H, { ...mats, wallMat: warmCreamWall, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.08, 0.85, 0.42, whiteTrim));
  for (const fy of [4.45, 7.85, 11.25, 14.65, 18.05]) {
    bGroup.add(createPerimeterBand(ring, fy, 0.24, 0.30, whiteTrim));
  }

  // 7 座北侧凸出楼梯间对应的屋顶梯间机房（位置严格取自 GIS 北向锯齿凸耳）
  const stairGeos = [];
  const capGeos = [];
  const winGeos = [];
  const northBays = [
    [-495.4, 86.9], [-480.7, 86.5], [-466.1, 86.2],
    [-450.9, 84.8], [-436.5, 83.3], [-421.3, 81.7], [-408.0, 79.8],
  ];
  for (const [bx, bz] of northBays) {
    pushBox(stairGeos, 3.6, 2.55, 2.7, bx, H + 1.275, bz);
    pushBox(capGeos, 3.9, 0.24, 3.0, bx, H + 2.67, bz);
    pushBox(winGeos, 1.4, 1.15, 0.14, bx, H + 1.35, bz - 1.38);
  }

  // 屋顶太阳能集热板阵列（估算）
  const solarGeos = [];
  for (const [sx, sz, n] of [
    [-488.0, 92.6, 3], [-473.0, 92.2, 3], [-458.0, 91.0, 3], [-429.0, 88.2, 3], [-414.5, 86.5, 2],
  ]) {
    for (let i = 0; i < n; i += 1) {
      pushBox(solarGeos, 3.1, 0.14, 1.9, sx + i * 3.8, H + 0.95, sz, 0.34, 0, 0);
    }
  }

  // 南侧 5 段折线外墙连续 2F–6F 阳台板、金属护栏与分户隔板（严格对齐 GIS 南缘顶点 38..45）
  const slabGeos = [];
  const railGeos = [];
  const finGeos = [];
  const southSegs = [
    [[-399.89, 91.18], [-415.0, 93.43]],
    [[-415.0, 93.43], [-429.11, 94.92]],
    [[-429.11, 94.92], [-442.96, 94.91]],
    [[-443.72, 96.42], [-457.82, 96.16]],
    [[-458.08, 98.16], [-503.92, 98.39]],
  ];
  for (const [[x1, z1], [x2, z2]] of southSegs) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 6) continue;
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    let nx = dz / len;
    let nz = -dx / len;
    if (nz < 0) {
      nx = -nx;
      nz = -nz;
    }
    const rotY = Math.atan2(nx, nz);
    const balW = len - 1.2;
    for (let fl = 1; fl < 6; fl += 1) {
      const fy = plinthH + fl * 3.4;
      pushBox(slabGeos, balW, 0.22, 0.95, mx + nx * 0.48, fy + 0.11, mz + nz * 0.48, 0, rotY);
      pushBox(railGeos, balW, 0.10, 0.10, mx + nx * 0.90, fy + 1.12, mz + nz * 0.90, 0, rotY);
      pushBox(finGeos, balW, 0.52, 0.10, mx + nx * 0.90, fy + 0.52, mz + nz * 0.90, 0, rotY);
    }
    const divs = Math.max(2, Math.round(len / 5.2));
    for (let di = 1; di < divs; di += 1) {
      const t = di / divs;
      const fx = x1 + dx * t + nx * 0.46;
      const fz = z1 + dz * t + nz * 0.46;
      pushBox(finGeos, 0.14, H - plinthH - 3.4, 0.90, fx, plinthH + 3.4 + (H - plinthH - 3.4) * 0.5, fz, 0, rotY);
    }
  }

  addMerged(bGroup, stairGeos, warmCreamWall);
  addMerged(bGroup, capGeos, whiteTrim);
  addMerged(bGroup, winGeos, recessMat, { castShadow: false });
  addMerged(bGroup, solarGeos, solarMat);
  addMerged(bGroup, slabGeos, whiteTrim);
  addMerged(bGroup, finGeos, whiteTrim);
  addMerged(bGroup, railGeos, metalMat, { castShadow: false });

  const southWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 20);
  addCompactPortico(bGroup, southWall, {
    width: 9.2, depth: 2.8, canopyY: 3.9, canopyMat: whiteTrim, pierMat: plinthMat,
    darkPortalMat, steps: 2, signText: '念泗1# 学生公寓', signStyle: 'dorm_blue_plaque', signW: 5.8, signH: 0.96,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: warmCreamWall };
}
