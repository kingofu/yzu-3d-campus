// 六校区 P2 核心地标楼宇实景精雕模块（18 座，对照官方实景照、sxxy 官网多角度实景与官方 2.5D 底图）
// 所有重复线脚、柱列、阳台栏板、百叶与屋面构件经 mergeTexturedGeometries 合批，严控 DrawCall
// 凡未在实景中直接量测的背面、屋顶设备及局部尺寸均以“估算”标明
import * as THREE from 'three';
import {
  addCompactPortico,
  addMerged,
  addUvBox,
  applyGroundContactAO,
  applyRoofSnow,
  buildMerged,
  getCachedSolidMat,
  getCachedTileRoofMat,
  pushBox,
  cloneFacadeMat,
  createExtrudedPart,
  createGableRoof,
  createHipRoof,
  createPolygonHipRoof,
  createPerimeterBand,
  createSignMesh,
  findWallEdgeFacing,
  mergeTexturedGeometries,
} from './hero-helpers.js';
import {
  getCampusBoardTexture,
  getCrispTileRoofTexture,
  getReflectiveWindowTexture,
  getSmoothPanelTexture,
  getStoneTexture,
  getWindowNightEmissiveTexture,
} from './textures.js';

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
  const H = 21.6; // 实景 6F 现代教学科研楼（每层 3.6m，估算）
  const eastH = 14.4; // 东侧 4F 退台附楼（估算）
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
  const eyebrowSlabMat = getCachedSolidMat('#8a8176', 0.82);
  const roofDeckMat = getCachedSolidMat('#d0cec8', 0.86);
  const winBrightMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#6c8ea4', '#f0f2f4'),
    color: '#dcebf4',
    roughness: 0.16,
    metalness: 0.36,
    envMapIntensity: 1.75,
  });
  const acBoxMat = getCachedSolidMat('#eaede8', 0.65, 0.12);
  const spireRoofMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getCrispTileRoofTexture('#6e7680'), roughness: 0.76,
  }), { minUp: 0.42, maxUp: 0.82, strength: 0.94 });
  const stairGlassMat = getCachedSolidMat('#5a86a0', 0.14, 0.50, 1.85);
  const stepMat = getCachedSolidMat('#c4c2bc', 0.76);
  const goldAwardMat = getCachedSolidMat('#d4a644', 0.30, 0.75);
  const sconceMat = new THREE.MeshStandardMaterial({ color: '#f5e2a8', emissive: '#ffcf70', emissiveIntensity: 0.6, roughness: 0.3 });
  const lawnMat = getCachedSolidMat('#4e7d40', 0.94);
  const taihuMat = new THREE.MeshStandardMaterial({ map: getStoneTexture('#c9cdd0'), bumpMap: stoneBump, bumpScale: 0.08, roughness: 0.84 });
  const cedarMat = getCachedSolidMat('#2d5630', 0.90);
  const barkMat = getCachedSolidMat('#5a4636', 0.92);

  // 1) 三段体量精准对齐官方 10 顶点 GIS 轮廓（x∈[101.35, 162.54], z∈[-133.19, -105.64]）
  const mainBody = addUvBox(bGroup, 130.7, -123.1, 58.0, 19.6, 0, H, whiteWallMat, roofDeckMat, pebbleBrownMat);
  const swWing = addUvBox(bGroup, 109.68, -109.94, 16.56, 6.90, 0, H, whiteWallMat, roofDeckMat, marblePierMat);
  const eastAnnex = addUvBox(bGroup, 161.0, -122.5, 3.25, 6.2, 0, eastH, whiteWallMat, roofDeckMat, pebbleBrownMat);
  const highlightMeshes = [mainBody, swWing, eastAnnex];

  // 2) 合批主东西翼 6F 灰褐水刷石勒脚、柱墩、逐层出挑眉板、乳白窗下墙裙及统一明亮白框窗带 + 空调外机
  const pierGeos = [];
  const slabGeos = [];
  const spandrelGeos = [];
  const winGeos = [];
  const acGeos = [];
  const parapetGeos = [];
  const stairGeos = [];

  pushBox(pierGeos, 41.9, plinthH, 0.32, 138.8, plinthH * 0.5, -113.28);
  pushBox(pierGeos, 57.6, plinthH, 0.32, 130.8, plinthH * 0.5, -132.92);
  pushBox(pierGeos, 0.32, plinthH, 19.8, 101.68, plinthH * 0.5, -123.15);
  pushBox(pierGeos, 0.32, plinthH, 19.2, 159.72, plinthH * 0.5, -123.10);
  pushBox(pierGeos, 16.6, plinthH, 0.32, 109.68, plinthH * 0.5, -113.45);

  addRibbonEdgeDetail(pierGeos, slabGeos, spandrelGeos, winGeos, 118.2, -113.3, 159.6, -113.2, {
    floors: 6, floorH: 3.6, bayW: 4.1, outwardSign: 1, plinthH,
  });
  addRibbonEdgeDetail(pierGeos, slabGeos, spandrelGeos, winGeos, 159.4, -132.9, 102.0, -133.0, {
    floors: 6, floorH: 3.6, bayW: 4.1, outwardSign: 1, plinthH,
  });
  addRibbonEdgeDetail(pierGeos, slabGeos, spandrelGeos, winGeos, 101.7, -132.8, 101.65, -113.5, {
    floors: 6, floorH: 3.6, bayW: 3.9, outwardSign: 1, plinthH,
  });
  addRibbonEdgeDetail(slabGeos, slabGeos, spandrelGeos, winGeos, 162.6, -125.2, 162.6, -119.6, {
    floors: 4, floorH: 3.6, bayW: 2.8, pierW: 0.25, slabProj: 0.25, outwardSign: -1, plinthH: 0.9,
  });
  // 南主翼各层眉板整齐空调室外机
  for (let f = 1; f < 6; f += 1) {
    for (let bi = 0; bi < 8; bi += 1) {
      if ((f + bi) % 2 !== 0) continue;
      pushBox(acGeos, 0.85, 0.62, 0.34, 121.5 + bi * 5.0, f * 3.6 + 0.42, -112.95);
    }
  }

  // 平屋顶女儿墙 + 主翼全长白色镂空混凝土花架廊
  pushBox(parapetGeos, 58.2, 0.72, 0.42, 130.7, H + 0.36, -132.85);
  pushBox(parapetGeos, 42.0, 0.72, 0.42, 138.8, H + 0.36, -113.45);
  pushBox(parapetGeos, 0.42, 0.72, 27.3, 101.62, H + 0.36, -119.4);
  pushBox(parapetGeos, 0.42, 0.72, 19.6, 159.55, H + 0.36, -123.1);
  pushBox(parapetGeos, 16.9, 0.72, 0.42, 109.68, H + 0.36, -105.95);
  pushBox(parapetGeos, 0.42, 0.72, 7.6, 117.85, H + 0.36, -109.6);
  pushBox(parapetGeos, 3.4, 0.55, 6.4, 161.0, eastH + 0.27, -122.5);
  addRooftopBox(parapetGeos, 148.5, -122.8, 7.4, 2.2, 5.2, H);

  // 主翼全长白色镂空混凝土花架廊（x=108..156, z=-123, y=21.6..23.8）
  for (let px = 108; px <= 156; px += 6.0) {
    pushBox(parapetGeos, 0.38, 2.2, 0.38, px, H + 1.1, -126.2);
    pushBox(parapetGeos, 0.38, 2.2, 0.38, px, H + 1.1, -119.8);
  }
  pushBox(parapetGeos, 48.6, 0.28, 0.38, 132.0, H + 2.25, -126.2);
  pushBox(parapetGeos, 48.6, 0.28, 0.38, 132.0, H + 2.25, -119.8);
  for (let rx = 108; rx <= 156; rx += 2.0) {
    pushBox(parapetGeos, 0.22, 0.22, 6.8, rx, H + 2.42, -123.0);
  }

  // SW 入口翼楼屋顶：方形玻璃采光亭 + 浅灰四坡尖顶
  addRooftopBox(parapetGeos, 109.7, -109.6, 6.2, 0.75, 5.2, H);
  pushBox(stairGeos, 5.8, 1.9, 4.8, 109.7, H + 1.7, -109.6);
  const swSpire = createHipRoof(7.0, 6.0, 2.4, spireRoofMat);
  swSpire.position.set(109.7, H + 2.65, -109.6);
  bGroup.add(swSpire);

  // 3) 西南入口翼楼（6F 4 白石柱 + 3 跨玻璃门厅 + 2F–6F 外挑阳台 + 全部匾额）
  const swFrontZ = -105.77;
  const swCenterX = 109.68;
  const swWidth = 16.56;
  const swGroup = new THREE.Group();
  swGroup.position.set(swCenterX, 0, swFrontZ);
  swGroup.rotation.y = Math.atan2(0.031, 0.9995);

  const swStepGeos = [];
  for (let i = 0; i < 3; i += 1) {
    pushBox(swStepGeos, swWidth - 0.6, 0.17 * (3 - i), 0.44, 0, 0.085 * (3 - i), 0.45 + i * 0.42);
  }
  addMerged(swGroup, swStepGeos, stepMat, { castShadow: false });

  const swPierGeos = [];
  for (const px of [-6.85, -2.28, 2.28, 6.85]) {
    pushBox(swPierGeos, 0.95, 3.65, 1.25, px, 1.825, 0.18);
  }
  addMerged(swGroup, swPierGeos, marblePierMat);

  const lobbyDoor = new THREE.Mesh(new THREE.BoxGeometry(13.4, 3.25, 0.3), darkPortalMat);
  lobbyDoor.position.set(0, 1.92, -0.52);
  swGroup.add(lobbyDoor);
  const swUpperWall = new THREE.Mesh(new THREE.BoxGeometry(swWidth, H - 3.6, 0.78), whiteWallMat);
  swUpperWall.position.set(0, 3.6 + (H - 3.6) * 0.5, -0.44);
  swUpperWall.castShadow = true;
  swUpperWall.receiveShadow = true;
  swGroup.add(swUpperWall);

  for (const sx of [-2.28, 2.28]) {
    const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.12), sconceMat);
    sconce.position.set(sx, 2.42, 0.84);
    swGroup.add(sconce);
  }

  const balSlabGeos = [];
  const balRailGeos = [];
  const balWinGeos = [];
  for (let f = 1; f <= 5; f += 1) {
    const fy = f * 3.6;
    pushBox(balSlabGeos, swWidth + 0.15, 0.28, 1.48, 0, fy + 0.14, 0.68);
    pushBox(balRailGeos, swWidth + 0.12, 0.14, 0.16, 0, fy + 1.16, 1.32);
    pushBox(balRailGeos, swWidth + 0.12, 0.52, 0.14, 0, fy + 0.52, 1.32);
    for (let bi = -3; bi <= 3; bi += 1) {
      pushBox(balRailGeos, 0.20, 0.96, 0.18, bi * 2.42, fy + 0.76, 1.32);
    }
    for (const wx of [-4.55, 0, 4.55]) {
      pushBox(balWinGeos, 3.65, 2.15, 0.14, wx, fy + 1.68, -0.02);
    }
  }
  pushBox(slabGeos, swWidth + 0.45, 0.34, 1.62, swCenterX, H + 0.05, swFrontZ + 0.65);

  addMerged(swGroup, balSlabGeos, eyebrowSlabMat);
  addMerged(swGroup, balRailGeos, creamSpandrelMat);
  addMerged(swGroup, balWinGeos, winBrightMat);

  const vertPlaque = createSignMesh('数学科学学院', 'vertical_stone_black', 0.54, 1.72, { transparent: false });
  vertPlaque.position.set(-6.85, 2.12, 0.84);
  swGroup.add(vertPlaque);
  for (const [bx, ch] of [[-5.1, '数'], [0, '科'], [5.1, '院']]) {
    const sq = createSignMesh(ch, 'square_green_gold', 0.92, 0.92, { transparent: false });
    sq.position.set(bx, 3.6 + 0.76, 1.43);
    swGroup.add(sq);
  }
  const awardGeos = [];
  for (let ai = -3; ai <= 3; ai += 1) {
    pushBox(awardGeos, 0.62, 0.40, 0.06, ai * 1.48, 3.40, 1.38);
  }
  addMerged(swGroup, awardGeos, goldAwardMat);

  // SW 翼西侧强化通高蓝灰玻璃楼梯间井道
  pushBox(stairGeos, 0.52, H - 1.4, 3.8, 101.28, H * 0.52, -111.2);
  pushBox(parapetGeos, 0.60, H - 1.0, 0.24, 101.26, H * 0.52, -113.15);
  pushBox(parapetGeos, 0.60, H - 1.0, 0.24, 101.26, H * 0.52, -109.25);

  // 前庭草坪（x=123..148, z=-109.5..-105.8）+ 2.6m 浅灰太湖石与朱红篆印“數” + 4 株垂枝雪松
  const fLawn = new THREE.Mesh(new THREE.BoxGeometry(25.0, 0.14, 3.7), lawnMat);
  fLawn.position.set(135.5, 0.07, -107.65);
  fLawn.receiveShadow = true;
  bGroup.add(fLawn);
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), taihuMat);
  rock.scale.set(1.22, 1.28, 0.72);
  rock.position.set(134.5, 1.35, -107.6);
  rock.castShadow = true;
  const seal = createSignMesh('數', 'taihu_seal_red', 0.95, 0.95, { transparent: true });
  seal.position.set(134.5, 1.48, -106.72);
  bGroup.add(rock, seal);
  const trunkGeos = [];
  const leafGeos = [];
  for (const [cx, cz, ch] of [[126.5, -107.8, 6.2], [130.2, -107.2, 5.4], [140.5, -107.5, 6.6], [145.0, -107.9, 5.8]]) {
    const t = new THREE.CylinderGeometry(0.10, 0.18, ch * 0.65, 6);
    t.translate(cx, ch * 0.325, cz);
    trunkGeos.push(t);
    for (let lv = 0; lv < 4; lv += 1) {
      const cone = new THREE.ConeGeometry(1.45 - lv * 0.24, 1.55, 8);
      cone.translate(cx, 2.2 + lv * (ch * 0.18), cz);
      leafGeos.push(cone);
    }
  }
  addMerged(bGroup, trunkGeos, barkMat);
  addMerged(bGroup, leafGeos, cedarMat);

  bGroup.add(swGroup);
  for (const [geos, mat] of [
    [pierGeos, pebbleBrownMat],
    [slabGeos, eyebrowSlabMat],
    [spandrelGeos, creamSpandrelMat],
    [winGeos, winBrightMat],
    [acGeos, acBoxMat],
    [parapetGeos, whiteWallMat],
    [stairGeos, stairGlassMat],
  ]) {
    const m = buildMerged(geos, mat);
    if (m) bGroup.add(m);
  }

  return { bodyMesh: mainBody, highlightMeshes };
}

// 2. 瘦西湖 057物理楼（对照实拍：暖奶油黄墙面 #ebe2be 与冷浅灰白混凝土 #dde0e2 + 宽 2F 露台与直墙无框黑字“物理科学与技术学院” + 较窄 3F–5F 外凸柱悬挑阳台 + 东顶白花架与东南亭）
export function buildShouxiPhysics057(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const H = 18.0; // 主体 5F
  const swH = 21.6; // SW 突出入口翼楼 6F
  const butterCreamWall = cloneFacadeMat(mats.wallMat, '#ebe2be', { cellWidth: 2.3, coolRatio: 0.22 });
  const butterSolidMat = getCachedSolidMat('#ebe2be', 0.80);
  const coolConcreteMat = getCachedSolidMat('#dde0e2', 0.78);
  const coolBrowMat = getCachedSolidMat('#c8cdd2', 0.80);
  const plinthMat = getCachedSolidMat('#888a88', 0.86);
  const roofMat = getCachedSolidMat('#c9cac6', 0.86);
  const acBoxMat = getCachedSolidMat('#eaede8', 0.65, 0.12);
  const pavilionRoofMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getCrispTileRoofTexture('#686e74'), roughness: 0.78,
  }), { minUp: 0.42, maxUp: 0.82, strength: 0.94 });
  const silverGlassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#6c90a8'),
    color: '#dcebf4',
    roughness: 0.14,
    metalness: 0.42,
    envMapIntensity: 1.85,
  });
  const soffitLightMat = new THREE.MeshStandardMaterial({ color: '#fff8e8', emissive: '#ffdf9e', emissiveIntensity: 0.35, roughness: 0.3 });

  const part = createExtrudedPart(ring, null, 0.9, H, { ...mats, wallMat: butterCreamWall, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.15, 0.55, 0.55, coolConcreteMat));

  // SW 突出翼楼 6F 加高体量
  const swWing6F = addUvBox(bGroup, -45.5, -90.9, 21.8, 12.6, H - 0.1, swH - H + 0.1, butterCreamWall, roofMat, plinthMat);
  const eaveGeos = [];
  pushBox(eaveGeos, 24.2, 0.58, 14.8, -45.5, swH + 0.12, -90.9);
  pushBox(eaveGeos, 22.0, 0.52, 0.45, -45.5, swH + 0.65, -84.6);
  pushBox(eaveGeos, 22.0, 0.52, 0.45, -45.5, swH + 0.65, -97.1);
  // 东主翼屋顶白色镂空混凝土花架（x=-18..+12, z=-111, y=18.0..20.2）
  for (let px = -18; px <= 12; px += 6.0) {
    pushBox(eaveGeos, 0.38, 2.2, 0.38, px, H + 1.1, -114.2);
    pushBox(eaveGeos, 0.38, 2.2, 0.38, px, H + 1.1, -107.8);
  }
  pushBox(eaveGeos, 30.6, 0.28, 0.38, -3.0, H + 2.25, -114.2);
  pushBox(eaveGeos, 30.6, 0.28, 0.38, -3.0, H + 2.25, -107.8);
  for (let rx = -18; rx <= 12; rx += 2.0) {
    pushBox(eaveGeos, 0.22, 0.22, 6.8, rx, H + 2.42, -111.0);
  }
  // 东南转角深出挑灰檐屋顶小亭（x=+10.5, z=-106.5）
  for (const dx of [-2.4, 2.4]) {
    for (const dz of [-2.4, 2.4]) {
      pushBox(eaveGeos, 0.36, 3.0, 0.36, 10.5 + dx, H + 1.5, -106.5 + dz);
    }
  }
  const sePavRoof = createHipRoof(7.2, 7.2, 1.8, pavilionRoofMat);
  sePavRoof.position.set(10.5, H + 3.0, -106.5);
  bGroup.add(sePavRoof);
  addMerged(bGroup, eaveGeos, coolConcreteMat);

  // SW 翼楼南立面（z=-84.45）
  const fGroup = new THREE.Group();
  fGroup.position.set(-45.5, 0, -84.45);
  const porticoWall = new THREE.Mesh(new THREE.BoxGeometry(21.6, 3.8, 0.56), butterSolidMat);
  porticoWall.position.set(0, 1.9, 0.12);
  fGroup.add(porticoWall);
  // 1F 右侧中柱分格银铝框玻璃门厅 + 2 级石阶
  const lobbyFrame = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.15, 0.24), coolConcreteMat);
  lobbyFrame.position.set(2.4, 1.72, 0.44);
  const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.86, 0.16), silverGlassMat);
  lobbyGlass.position.set(2.4, 1.72, 0.50);
  fGroup.add(lobbyFrame, lobbyGlass);
  const coolGeos = [];
  for (const mx of [0.5, 2.4, 4.3]) pushBox(coolGeos, 0.10, 2.88, 0.18, mx, 1.72, 0.56);
  const stepGeos = [];
  for (let i = 0; i < 2; i += 1) {
    pushBox(stepGeos, 10.2, 0.16 * (2 - i), 0.46, 2.4, 0.08 * (2 - i), 0.85 + i * 0.44);
  }
  addMerged(fGroup, stepGeos, coolConcreteMat, { castShadow: false });

  // 1F 光滑奶油黄左墙直接挂装无底板黑字书法“物理科学与技术学院”
  const phySign = createSignMesh('物理科学与技术学院', 'transparent_dark_horiz', 7.4, 1.38, { transparent: true });
  phySign.position.set(-5.6, 2.45, 0.44);
  fGroup.add(phySign);

  // 2F 宽大露台板（w=24.4m, d=2.2m, y=3.8m）+ 板底方形吸顶灯
  pushBox(coolGeos, 24.4, 0.34, 2.2, 0, 3.82, 1.05);
  pushBox(coolGeos, 24.4, 0.16, 0.16, 0, 4.88, 2.05);
  for (let rx = -11.4; rx <= 11.4; rx += 2.85) pushBox(coolGeos, 0.18, 0.92, 0.18, rx, 4.40, 2.05);
  const lightGeos = [];
  for (const lx of [-8.0, -2.5, 2.5, 8.0]) pushBox(lightGeos, 0.55, 0.06, 0.55, lx, 3.63, 1.25);

  // 3F–5F 较窄悬挑阳台（w=18.6m，凸出扶手外侧的粗壮方形混凝土竖柱 + 镂空槽栏板 + 筒灯 + 内退实墙衬底与玻璃门）
  const glassGeos = [];
  const balBackGeos = [];
  for (let f = 2; f <= 4; f += 1) {
    const fy = f * 3.6;
    pushBox(balBackGeos, 19.0, 3.25, 0.72, 0, fy + 1.62, 0.16);
    pushBox(coolGeos, 18.6, 0.30, 1.65, 0, fy + 0.15, 0.78);
    // 4 根凸出扶手外侧的粗壮混凝土方柱
    for (const px of [-8.9, -2.95, 2.95, 8.9]) {
      pushBox(coolGeos, 0.54, 3.6, 0.54, px, fy + 1.8, 1.62);
    }
    // 镂空槽混凝土栏板（上/下实带 + 竖向分隔形成通风槽）
    pushBox(coolGeos, 18.4, 0.18, 0.18, 0, fy + 1.16, 1.48);
    pushBox(coolGeos, 18.4, 0.32, 0.18, 0, fy + 0.44, 1.48);
    for (let sx = -8.0; sx <= 8.0; sx += 1.6) pushBox(coolGeos, 0.18, 0.52, 0.16, sx, fy + 0.84, 1.48);
    for (const lx of [-5.9, 0, 5.9]) pushBox(lightGeos, 0.42, 0.05, 0.42, lx, fy - 0.03, 1.05);
    for (const wx of [-5.9, 0, 5.9]) pushBox(glassGeos, 3.4, 2.2, 0.16, wx, fy + 1.4, 0.56);
  }
  addMerged(fGroup, balBackGeos, butterSolidMat);
  addMerged(fGroup, coolGeos, coolConcreteMat);
  addMerged(fGroup, glassGeos, silverGlassMat, { castShadow: false });
  addMerged(fGroup, lightGeos, soffitLightMat, { castShadow: false });
  bGroup.add(fGroup);

  // 5F 东主翼南立面（x=-33..+16, z=-101.6）纤细冷灰水平窗眉板 + 成排白色空调外机
  const browGeos = [];
  const acGeos = [];
  for (let f = 1; f <= 4; f += 1) {
    const fy = f * 3.6;
    pushBox(browGeos, 49.0, 0.18, 0.48, -8.5, fy + 0.05, -101.55);
    for (let ax = -30; ax <= 14; ax += 6.2) {
      if ((f + Math.abs(Math.round(ax))) % 2 !== 0) continue;
      pushBox(acGeos, 0.86, 0.62, 0.36, ax, fy + 0.46, -101.35);
    }
  }
  addMerged(bGroup, browGeos, coolBrowMat);
  addMerged(bGroup, acGeos, acBoxMat);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, swWing6F], extraWallMat: butterCreamWall };
}

// 3. 瘦西湖 008教学楼（严格对照 5 张实景照：18a4b119 / 9000_abe1 / I2ZmZm / b64d / e0f5c2f4 及 35 顶点 GIS 轮廓）
// 新中式浅银灰分格石材壁柱 + 暖米白窗间墙 + 灰瓦白底挑檐坡顶（中空平顶设备槽）+ 3F/4F/5F 错落退台
// + 三层全通透四跨架空连廊 + 西庭院折线步道与 3 座地面采光天窗 + 东广场松树景石花坛与公告栏
// 凡未在实景中直接量测的北立面、东南南/东立面与室内细部均按实景语言估算（标注“估算”）
export function buildShouxiTeaching008(bGroup, ring, obb, mats, darkPortalMat, roofPbr, stoneBump) {
  const stoneWallMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getSmoothPanelTexture('#cfd4da', '#9aa2ab', { cols: 4, rows: 4 }),
    roughness: 0.78,
    metalness: 0.03,
  }), 2.2, 0.74);
  const stoneSolidMat = getCachedSolidMat('#cfd4da', 0.78);
  const creamSpandrelMat = getCachedSolidMat('#d8c2ab', 0.80);
  const eaveSoffitMat = getCachedSolidMat('#eaedf0', 0.76);
  const greyTileRoofMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getCrispTileRoofTexture('#4f545c'),
    bumpMap: roofPbr?.bumpMap || null,
    bumpScale: 0.08,
    roughnessMap: roofPbr?.roughnessMap || null,
    roughness: 0.82,
    metalness: 0.04,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.96 });
  const roofWellMat = getCachedSolidMat('#787d82', 0.88);
  const hvacMat = getCachedSolidMat('#a8b0ad', 0.72, 0.18);
  const frameMat = getCachedSolidMat('#32383e', 0.42, 0.35);
  const glassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#6389a3'),
    color: '#d4e6f0',
    emissive: '#ffdca0',
    emissiveMap: getWindowNightEmissiveTexture(),
    emissiveIntensity: 0.0,
    roughness: 0.14,
    metalness: 0.42,
    envMapIntensity: 1.9,
  });
  const doorGlassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#6a8ea2'),
    color: '#cae0ec',
    emissive: '#ffdca0',
    emissiveMap: getWindowNightEmissiveTexture(),
    emissiveIntensity: 0.0,
    roughness: 0.14,
    metalness: 0.42,
  });
  const stairGlassBrightMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#8cb0c4'),
    color: '#dcebf2',
    emissive: '#345264',
    emissiveIntensity: 0.30,
    roughness: 0.14,
    metalness: 0.38,
    envMapIntensity: 1.85,
  });
  const plinthMat = getCachedSolidMat('#64686e', 0.86);
  const colLimestoneMat = getCachedSolidMat('#b8a38c', 0.78);
  const grooveLightMat = getCachedSolidMat('#84888c', 0.78);
  const blackGraniteMat = getCachedSolidMat('#2c3035', 0.34, 0.08);
  const fasciaPanelMat = getCachedSolidMat('#dfd6c7', 0.72);
  const fasciaSeamMat = getCachedSolidMat('#b6bcc4', 0.76);
  const louverWhiteMat = getCachedSolidMat('#e6e9ec', 0.68);
  const ceilingWhiteMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e6eaee',
    emissiveIntensity: 0.48,
    roughness: 0.90,
  });
  const ledDiscMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#fff8e8',
    emissiveIntensity: 0.55,
    roughness: 0.22,
  });
  const breezewayGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#9ad4e4',
    emissive: '#2e5866',
    emissiveIntensity: 0.26,
    roughness: 0.10,
    metalness: 0.14,
    transparent: true,
    opacity: 0.66,
    side: THREE.DoubleSide,
  });
  const steelRailMat = getCachedSolidMat('#eceff2', 0.22, 0.38);
  const redStripeMat = getCachedSolidMat('#a83234', 0.56);
  const woodDeckMat = getCachedSolidMat('#7f4630', 0.84);
  const plazaGraniteMat = new THREE.MeshStandardMaterial({
    map: getSmoothPanelTexture('#d4d8dc', '#adb3ba', { cols: 4, rows: 4 }),
    roughness: 0.84,
  });
  const walkwayDarkMat = new THREE.MeshStandardMaterial({
    map: getSmoothPanelTexture('#70767d', '#9fa5ac', { cols: 3, rows: 3 }),
    roughness: 0.86,
  });
  const walkwayCurbMat = getCachedSolidMat('#dcdfe2', 0.82);
  const lawnMat = getCachedSolidMat('#4f7c42', 0.94);
  const skylightBaseMat = getCachedSolidMat('#565d64', 0.80);
  const skylightGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#7aa6bc',
    emissive: '#10202a',
    emissiveIntensity: 0.02,
    roughness: 0.16,
    metalness: 0.14,
    envMapIntensity: 0.50,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const planterRockMat = getCachedSolidMat('#c8ccd0', 0.86);
  const photiniaRedMat = getCachedSolidMat('#6e2630', 0.88);
  const pineTrunkMat = getCachedSolidMat('#5b4636', 0.92);
  const pineLeafMat = getCachedSolidMat('#345e32', 0.88);
  const shrubMat = getCachedSolidMat('#3e6e36', 0.90);
  const boardFrameMat = getCachedSolidMat('#dfe3e8', 0.42, 0.35);
  const highlightMeshes = [];

  const stoneBodyGeos = [];
  const plinthGeos = [];
  const pilasterGeos = [];
  const spandrelGeos = [];
  const frameGeos = [];
  const glassGeos = [];
  const doorGlassGeos = [];
  const stairGlassGeos = [];
  const soffitGeos = [];
  const tileSlopeGeos = [];
  const roofWellGeos = [];
  const hvacGeos = [];
  const louverGeos = [];
  const colGeos = [];
  const grooveGeos = [];
  const fasciaSeamGeos = [];
  const blackGraniteGeos = [];
  const fasciaGeos = [];
  const ceilingGeos = [];
  const ledGeos = [];
  const bGlassGeos = [];
  const railGeos = [];
  const redStripeGeos = [];
  const woodGeos = [];
  const plazaGeos = [];
  const walkwayGeos = [];
  const curbGeos = [];
  const lawnGeos = [];
  const skyBaseGeos = [];
  const skyGlassGeos = [];
  const boardFrameGeos = [];

  const pushScaledBox = (arr, w, h, d, x, y, z, tile = 3.2) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i += 1) {
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      if (ny > 0.6) uv.setXY(i, (pos.getX(i) + x) / tile, (pos.getZ(i) + z) / tile);
      else if (nx > 0.6) uv.setXY(i, (pos.getZ(i) + z) / tile, (pos.getY(i) + y) / tile);
      else uv.setXY(i, (pos.getX(i) + x) / tile, (pos.getY(i) + y) / tile);
    }
    uv.needsUpdate = true;
    g.translate(x, y, z);
    arr.push(g);
  };

  const pushQuad = (arr, p0, p1, p2, p3, tileU = 2.4, tileV = 2.2) => {
    const lenU = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    const lenV = Math.hypot(p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]);
    const topU = Math.hypot(p2[0] - p3[0], p2[1] - p3[1], p2[2] - p3[2]);
    const insetU = (lenU - topU) * 0.5;
    const pos = new Float32Array([
      p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2],
      p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2],
    ]);
    const uvs = new Float32Array([
      0, 0, lenU / tileU, 0, (lenU - insetU) / tileU, lenV / tileV,
      0, 0, (lenU - insetU) / tileU, lenV / tileV, insetU / tileU, lenV / tileV,
    ]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    arr.push(g);
  };

  // 新中式白底灰瓦四坡檐顶（中心平顶 recessed 设备天井，小体量自动退化为全封闭四坡顶）
  const addChinesePitchedRoof = (x0, x1, z0, z1, yEave, riseH, { overhang = 1.05, wellInset = 3.2, addHvac = true } = {}) => {
    const ex0 = x0 - overhang;
    const ex1 = x1 + overhang;
    const ez0 = z0 - overhang;
    const ez1 = z1 + overhang;
    const w = ex1 - ex0;
    const d = ez1 - ez0;
    pushBox(soffitGeos, w, 0.24, d, (ex0 + ex1) * 0.5, yEave + 0.12, (ez0 + ez1) * 0.5);

    const spanX = x1 - x0;
    const spanZ = z1 - z0;
    if (spanX < wellInset * 2 + 2.2 || spanZ < wellInset * 2 + 2.2) {
      const hr = createHipRoof(w, d, riseH, greyTileRoofMat);
      hr.position.set((ex0 + ex1) * 0.5, yEave + 0.24, (ez0 + ez1) * 0.5);
      bGroup.add(hr);
      return;
    }
    const ix0 = x0 + wellInset;
    const ix1 = x1 - wellInset;
    const iz0 = z0 + wellInset;
    const iz1 = z1 - wellInset;
    const y0 = yEave + 0.22;
    const y1 = y0 + riseH;
    // 4 向坡面（法线严格朝外上方）
    pushQuad(tileSlopeGeos, [ex0, y0, ez1], [ex1, y0, ez1], [ix1, y1, iz1], [ix0, y1, iz1]); // South (+Z)
    pushQuad(tileSlopeGeos, [ex1, y0, ez0], [ex0, y0, ez0], [ix0, y1, iz0], [ix1, y1, iz0]); // North (-Z)
    pushQuad(tileSlopeGeos, [ex0, y0, ez0], [ex0, y0, ez1], [ix0, y1, iz1], [ix0, y1, iz0]); // West (-X)
    pushQuad(tileSlopeGeos, [ex1, y0, ez1], [ex1, y0, ez0], [ix1, y1, iz0], [ix1, y1, iz1]); // East (+X)
    // 内侧屋脊压顶 + 下凹平顶设备槽
    const rW = 0.34;
    const rw = ix1 - ix0;
    const rd = iz1 - iz0;
    pushBox(soffitGeos, rw + rW, 0.26, rW, (ix0 + ix1) * 0.5, y1 + 0.04, iz0);
    pushBox(soffitGeos, rw + rW, 0.26, rW, (ix0 + ix1) * 0.5, y1 + 0.04, iz1);
    pushBox(soffitGeos, rW, 0.26, rd + rW, ix0, y1 + 0.04, (iz0 + iz1) * 0.5);
    pushBox(soffitGeos, rW, 0.26, rd + rW, ix1, y1 + 0.04, (iz0 + iz1) * 0.5);
    pushBox(roofWellGeos, rw - 0.1, 0.36, rd - 0.1, (ix0 + ix1) * 0.5, yEave + 0.52, (iz0 + iz1) * 0.5);
    if (addHvac && rw > 4.0 && rd > 3.5) {
      const nH = Math.max(1, Math.min(3, Math.floor(rw / 12)));
      for (let i = 0; i < nH; i += 1) {
        const hx = ix0 + ((i + 0.5) / nH) * rw;
        pushBox(hvacGeos, 2.2, 1.05, 1.5, hx, yEave + 1.22, (iz0 + iz1) * 0.5);
      }
    }
    // 中空设备天井上方浅灰混凝土网格花架（消除深色死凹天井）
    if (rw > 5.0 && rd > 4.0) {
      const nGrid = Math.max(2, Math.floor(rw / 3.8));
      for (let gi = 0; gi <= nGrid; gi += 1) {
        const gx = ix0 + (gi / nGrid) * rw;
        pushBox(soffitGeos, 0.22, 0.22, rd, gx, y1 - 0.12, (iz0 + iz1) * 0.5);
      }
      pushBox(soffitGeos, rw, 0.22, 0.22, (ix0 + ix1) * 0.5, y1 - 0.12, (iz0 + iz1) * 0.5);
    }
  };

  // 立面单元：指定面（沿 X 的南/北墙 或 沿 Z 的东/西墙）生成转角巨柱、主结构通顶壁柱、窗间墙、深炭灰框与玻璃窗列
  const addWindowRunX = (x0, x1, zFace, outwardZ, floorYs, bayCount, {
    bayRatio = 0.72,
    pilasterW = 0.48,
    pilasterProj = 0.34,
    spandrelH = 1.12,
    addMullionV = 1,
    addMullionH = 1,
    skipFirstFloorRange = null,
    isClerestoryTop = true,
    endPierW = 0,
    mainPierIndices = [],
  } = {}) => {
    const xStart = x0 + endPierW;
    const xEnd = x1 - endPierW;
    const span = xEnd - xStart;
    const step = span / bayCount;
    const yTopMax = floorYs[floorYs.length - 1][1];
    const yBotMin = floorYs[0][0];
    const hAll = yTopMax - yBotMin;
    if (endPierW > 0) {
      for (const px of [x0 + endPierW * 0.5, x1 - endPierW * 0.5]) {
        pushScaledBox(pilasterGeos, endPierW, hAll, pilasterProj + 0.22, px, (yBotMin + yTopMax) * 0.5, zFace + outwardZ * ((pilasterProj + 0.22) * 0.42), 2.8);
      }
    }
    // 竖向壁柱贯通（主结构壁柱加宽至 1.10m 通顶直抵檐底）
    for (let i = 0; i <= bayCount; i += 1) {
      if (endPierW > 0 && (i === 0 || i === bayCount)) continue;
      const isMain = mainPierIndices.includes(i);
      const pw = isMain ? 1.10 : pilasterW;
      const pp = isMain ? pilasterProj + 0.14 : pilasterProj;
      const px = xStart + i * step;
      pushBox(pilasterGeos, pw, hAll, pp, px, (yBotMin + yTopMax) * 0.5, zFace + outwardZ * (pp * 0.42));
    }
    for (let fi = 0; fi < floorYs.length; fi += 1) {
      const [fy0, fy1] = floorYs[fi];
      const fh = fy1 - fy0;
      const isTop = isClerestoryTop && fi === floorYs.length - 1;
      for (let bi = 0; bi < bayCount; bi += 1) {
        const cx = xStart + (bi + 0.5) * step;
        if (fi === 0 && skipFirstFloorRange && cx >= skipFirstFloorRange[0] && cx <= skipFirstFloorRange[1]) continue;
        const leftMain = mainPierIndices.includes(bi) ? 0.55 : pilasterW * 0.5;
        const rightMain = mainPierIndices.includes(bi + 1) ? 0.55 : pilasterW * 0.5;
        const bayNet = Math.max(0.85, step - (isTop ? (mainPierIndices.includes(bi) || mainPierIndices.includes(bi + 1) ? (leftMain + rightMain) * 0.65 : 0.10) : pilasterW * 0.45));
        const ww = isTop ? bayNet : Math.max(0.55, step * bayRatio - pilasterW * 0.45);
        const spH = isTop ? fh * 0.30 : spandrelH;
        const wh = isTop ? Math.max(0.82, fh * 0.56) : Math.max(0.65, fh - spH - 0.36);
        const wy = fy0 + spH + wh * 0.5;
        pushBox(isTop ? pilasterGeos : spandrelGeos, isTop ? step - 0.04 : step - pilasterW * 0.78, spH, 0.14, cx, fy0 + spH * 0.5, zFace + outwardZ * 0.05);
        pushBox(frameGeos, ww + (isTop ? 0.06 : 0.12), wh + 0.10, 0.12, cx, wy, zFace + outwardZ * (isTop ? 0.14 : 0.07));
        pushBox(glassGeos, ww, wh, 0.08, cx, wy, zFace + outwardZ * (isTop ? 0.19 : 0.12));
        if (isTop) {
          pushBox(frameGeos, ww + 0.02, 0.06, 0.10, cx, wy + wh * 0.22, zFace + outwardZ * 0.22);
          if (addMullionV > 0) {
            for (let mi = 1; mi <= addMullionV; mi += 1) {
              const mx = cx - ww * 0.5 + (mi / (addMullionV + 1)) * ww;
              pushBox(frameGeos, 0.06, wh, 0.10, mx, wy, zFace + outwardZ * 0.22);
            }
          }
        }
      }
      if (isTop) {
        // 顶层连续横向带窗下醒目白色连续挑檐腰线（越过壁柱出挑 0.55m，无缝闭合转角）
        pushBox(soffitGeos, (x1 - x0) + 1.0, 0.52, pilasterProj + 0.58, (x0 + x1) * 0.5, fy0 + 0.06, zFace + outwardZ * 0.42);
      }
    }
  };

  const addWindowRunZ = (z0, z1, xFace, outwardX, floorYs, bayCount, {
    bayRatio = 0.72,
    pilasterW = 0.48,
    pilasterProj = 0.32,
    spandrelH = 1.12,
    addMullionV = 1,
    isClerestoryTop = true,
    onlyTopFloor = false,
    endPierW = 0,
    mainPierIndices = [],
  } = {}) => {
    const zStart = z0 + endPierW;
    const zEnd = z1 - endPierW;
    const span = zEnd - zStart;
    const step = span / bayCount;
    const yBotMin = floorYs[0][0];
    const yTopMax = floorYs[floorYs.length - 1][1];
    const hAll = yTopMax - yBotMin;
    const startF = onlyTopFloor ? floorYs.length - 1 : 0;
    if (!onlyTopFloor && endPierW > 0) {
      for (const pz of [z0 + endPierW * 0.5, z1 - endPierW * 0.5]) {
        pushScaledBox(pilasterGeos, pilasterProj + 0.22, hAll, endPierW, xFace + outwardX * ((pilasterProj + 0.22) * 0.42), (yBotMin + yTopMax) * 0.5, pz, 2.8);
      }
    }
    if (!onlyTopFloor) {
      for (let i = 0; i <= bayCount; i += 1) {
        if (endPierW > 0 && (i === 0 || i === bayCount)) continue;
        const isMain = mainPierIndices.includes(i);
        const pw = isMain ? 1.10 : pilasterW;
        const pp = isMain ? pilasterProj + 0.14 : pilasterProj;
        const pz = zStart + i * step;
        pushBox(pilasterGeos, pp, hAll, pw, xFace + outwardX * (pp * 0.42), (yBotMin + yTopMax) * 0.5, pz);
      }
    }
    for (let fi = startF; fi < floorYs.length; fi += 1) {
      const [fy0, fy1] = floorYs[fi];
      const fh = fy1 - fy0;
      const isTop = isClerestoryTop && fi === floorYs.length - 1;
      for (let bi = 0; bi < bayCount; bi += 1) {
        const cz = zStart + (bi + 0.5) * step;
        const leftMain = mainPierIndices.includes(bi) ? 0.55 : pilasterW * 0.5;
        const rightMain = mainPierIndices.includes(bi + 1) ? 0.55 : pilasterW * 0.5;
        const bayNet = Math.max(0.85, step - (isTop ? (mainPierIndices.includes(bi) || mainPierIndices.includes(bi + 1) ? (leftMain + rightMain) * 0.65 : 0.10) : pilasterW * 0.45));
        const ww = isTop ? bayNet : Math.max(0.55, step * bayRatio - pilasterW * 0.45);
        const spH = isTop ? fh * 0.30 : spandrelH;
        const wh = isTop ? Math.max(0.82, fh * 0.56) : Math.max(0.65, fh - spH - 0.30);
        const wy = fy0 + spH + wh * 0.5;
        pushBox(isTop ? pilasterGeos : spandrelGeos, 0.14, spH, isTop ? step - 0.04 : step - pilasterW * 0.78, xFace + outwardX * 0.05, fy0 + spH * 0.5, cz);
        pushBox(frameGeos, 0.14, wh + 0.10, ww + (isTop ? 0.06 : 0.12), xFace + outwardX * (isTop ? 0.14 : 0.08), wy, cz);
        pushBox(glassGeos, 0.08, wh, ww, xFace + outwardX * (isTop ? 0.19 : 0.12), wy, cz);
        if (isTop) {
          pushBox(frameGeos, 0.10, 0.06, ww + 0.02, xFace + outwardX * 0.22, wy + wh * 0.22, cz);
        }
        for (let mi = 1; mi <= addMullionV; mi += 1) {
          const mz = cz - ww * 0.5 + (mi / (addMullionV + 1)) * ww;
          pushBox(frameGeos, 0.10, wh, 0.07, xFace + outwardX * (isTop ? 0.22 : 0.14), wy, mz);
        }
      }
      if (isTop) {
        // 与 addWindowRunX 对齐的白色连续水平挑檐腰线，确保东/西端面与南/北面转角无缝咬合
        pushBox(soffitGeos, pilasterProj + 0.58, 0.52, (z1 - z0) + 1.0, xFace + outwardX * 0.42, fy0 + 0.06, (z0 + z1) * 0.5);
      }
    }
  };

  // 层高划分（估算：1F 4.0m，标准层 3.6m，顶层檐下高窗层 3.2m）
  const F3 = [[0.0, 4.0], [4.0, 7.6], [7.6, 11.2]];
  const F4 = [[0.0, 4.0], [4.0, 7.6], [7.6, 11.2], [11.2, 14.8]];
  const F5 = [[0.0, 4.0], [4.0, 7.6], [7.6, 11.2], [11.2, 14.8], [14.8, 18.2]];

  const addMass = (x0, x1, z0, z1, h, pH = 0.72) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    pushScaledBox(stoneBodyGeos, w, h, d, cx, h * 0.5, cz, 3.6);
    pushBox(plinthGeos, w + 0.12, pH, d + 0.12, cx, pH * 0.5, cz);
  };

  // 1) 北楼 A1 最西附体（X: -139.4..-132.9, Z: 166.4..179.5，2.5–3F，补全西/北/南三向开窗估算）
  addMass(-139.4, -132.87, 166.4, 179.46, 10.2);
  addChinesePitchedRoof(-139.4, -132.87, 166.4, 179.46, 10.2, 1.7, { overhang: 0.9, wellInset: 2.2, addHvac: false });
  addWindowRunZ(167.2, 178.6, -139.4, -1, [[0.0, 4.0], [4.0, 7.6], [7.6, 10.2]], 3, { addMullionV: 1 }); // 西侧估算
  addWindowRunX(-138.8, -133.4, 166.4, -1, [[0.0, 4.0], [4.0, 7.6], [7.6, 10.2]], 2, { bayRatio: 0.66, addMullionV: 1 }); // 北侧估算
  addWindowRunX(-138.8, -133.4, 179.46, 1, [[0.0, 4.0], [4.0, 7.6], [7.6, 10.2]], 2, { bayRatio: 0.66, addMullionV: 1 }); // 南侧估算

  // 2) 北楼 A2 西退台 3F 翼（X: -132.87..-116.75, Z: 165.8..188.9）
  addMass(-132.87, -116.75, 165.8, 188.9, 11.0);
  addChinesePitchedRoof(-132.87, -116.75, 165.8, 188.9, 11.0, 1.8, { overhang: 1.05, wellInset: 3.0 });
  addWindowRunX(-132.2, -117.3, 188.9, 1, F3, 6, { bayRatio: 0.56, pilasterW: 0.58, addMullionV: 0, addMullionH: 1 });
  addWindowRunX(-132.2, -117.3, 165.8, -1, F3, 5, { bayRatio: 0.68, addMullionV: 1, addMullionH: 1 }); // 北立面估算

  // 3) 北楼 A3 主体 5F 长条（修正 GIS 凹凸：中央门厅突出北面 Z=163.0，东西两翼统一退回 Z=165.0）
  addMass(-116.75, -99.63, 165.0, 187.2, 18.2);
  addMass(-99.63, -79.0, 163.0, 189.8, 18.2);
  addMass(-79.0, -49.26, 165.0, 186.0, 18.2);
  addMass(-49.26, -39.7, 165.0, 185.0, 18.2);
  addChinesePitchedRoof(-116.75, -99.63, 165.0, 187.2, 18.2, 2.0, { overhang: 1.05, wellInset: 3.4 });
  addChinesePitchedRoof(-99.63, -79.0, 163.0, 189.8, 18.2, 2.0, { overhang: 1.15, wellInset: 3.4 });
  addChinesePitchedRoof(-79.0, -39.7, 165.0, 186.0, 18.2, 2.0, { overhang: 1.05, wellInset: 3.4 });

  // 北楼西段南向庭院立面（6 列窄竖凹窗 + 5F 高窗）
  addWindowRunX(-116.1, -100.2, 187.2, 1, F5, 6, { bayRatio: 0.56, pilasterW: 0.58, addMullionV: 0, addMullionH: 1 });
  // 北楼中央突出门厅段（两侧 1.8m 通高灰石巨柱 + 3+3 窄竖窗 + 1F 轻薄透光玻璃雨棚，无巨型牌匾）
  for (const gx of [-98.7, -79.9]) {
    pushScaledBox(pilasterGeos, 1.8, 18.2, 0.95, gx, 9.1, 190.02, 2.8);
  }
  pushScaledBox(pilasterGeos, 0.95, 18.2, 0.48, -89.3, 9.1, 189.92, 2.8);
  addWindowRunX(-97.5, -89.9, 189.8, 1, F5, 3, { bayRatio: 0.58, pilasterW: 0.44, addMullionV: 0, addMullionH: 1, skipFirstFloorRange: [-98.0, -89.5] });
  addWindowRunX(-88.7, -81.0, 189.8, 1, F5, 3, { bayRatio: 0.58, pilasterW: 0.44, addMullionV: 0, addMullionH: 1 });
  // 1F 左半庭院主入口玻璃双门 + 柔和红色防撞条 + 轻薄钢框透明玻璃雨棚
  pushBox(frameGeos, 5.2, 3.1, 0.22, -93.7, 1.55, 189.92);
  pushBox(doorGlassGeos, 4.7, 2.8, 0.14, -93.7, 1.48, 189.98);
  pushBox(frameGeos, 0.09, 2.8, 0.16, -93.7, 1.48, 190.02);
  pushBox(redStripeGeos, 4.65, 0.08, 0.18, -93.7, 1.18, 190.04);
  pushBox(railGeos, 4.8, 0.07, 2.2, -93.7, 3.58, 190.95);
  pushBox(bGlassGeos, 4.6, 0.04, 2.05, -93.7, 3.62, 190.95);
  for (const rx of [-95.7, -91.7]) {
    const wRod = new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6);
    wRod.rotateX(-0.72);
    wRod.translate(rx, 4.28, 190.75);
    railGeos.push(wRod);
  }

  // 北楼东段教室立面（2 窄窗 + 宽壁柱 + 7 跨宽大教室窗）
  addWindowRunX(-78.4, -73.8, 186.0, 1, F5, 2, { bayRatio: 0.58, pilasterW: 0.45, addMullionV: 0, addMullionH: 1 });
  pushScaledBox(pilasterGeos, 1.15, 18.2, 0.48, -73.1, 9.1, 186.18, 2.8);
  addWindowRunX(-72.4, -56.0, 186.0, 1, F5, 7, { bayRatio: 0.78, pilasterW: 0.42, addMullionV: 1, addMullionH: 1 });

  // 北楼东伸端（X: -48.3..-39.7, Z=185.0）：移除竖向百叶，延续 3 跨凹窗带 + 1F 玻璃双门与轻薄雨篷
  addWindowRunX(-48.2, -40.2, 185.0, 1, F5, 3, { bayRatio: 0.70, addMullionV: 1, addMullionH: 1, skipFirstFloorRange: [-45.8, -42.4] });
  pushBox(frameGeos, 3.3, 3.0, 0.22, -44.2, 1.5, 185.05);
  pushBox(doorGlassGeos, 2.9, 2.75, 0.14, -44.2, 1.42, 185.11);
  pushBox(frameGeos, 0.08, 2.75, 0.16, -44.2, 1.42, 185.15);
  pushBox(redStripeGeos, 2.85, 0.08, 0.18, -44.2, 1.18, 185.17);
  pushBox(railGeos, 3.8, 0.07, 1.9, -44.2, 3.45, 185.95);
  pushBox(bGlassGeos, 3.6, 0.04, 1.75, -44.2, 3.48, 185.95);

  // 北楼北立面（严格对照 21_瘦西湖校区体育馆_360.jpg 第 4 屏：中央门厅前突 Z=163.0，东段 3+4+2 韵律配通顶主壁柱与环绕腰线）
  addWindowRunX(-116.75, -99.63, 165.0, -1, F5, 5, { endPierW: 1.4, mainPierIndices: [2, 3], bayRatio: 0.70, addMullionV: 1 });
  addWindowRunX(-99.63, -79.0, 163.0, -1, F5, 6, { endPierW: 1.6, mainPierIndices: [3], bayRatio: 0.68, addMullionV: 1, skipFirstFloorRange: [-92.2, -86.4] });
  pushBox(frameGeos, 5.2, 3.1, 0.24, -89.3, 1.55, 162.88);
  pushBox(doorGlassGeos, 4.7, 2.8, 0.14, -89.3, 1.48, 162.82);
  pushBox(frameGeos, 0.09, 2.8, 0.16, -89.3, 1.48, 162.78);
  pushBox(redStripeGeos, 4.65, 0.08, 0.18, -89.3, 1.18, 162.76);
  pushBox(railGeos, 5.2, 0.08, 2.2, -89.3, 3.55, 161.9);
  pushBox(bGlassGeos, 5.0, 0.04, 2.05, -89.3, 3.59, 161.9);
  for (const rx of [-91.5, -87.1]) {
    const nRod = new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6);
    nRod.rotateX(0.72);
    nRod.translate(rx, 4.28, 162.1);
    railGeos.push(nRod);
  }
  for (let si = 0; si < 3; si += 1) {
    const sh = 0.42 - si * 0.12;
    pushBox(plazaGeos, 5.8, sh, 0.46, -89.3, sh * 0.5, 162.65 - si * 0.46);
  }
  addWindowRunX(-79.0, -39.7, 165.0, -1, F5, 9, { endPierW: 1.5, mainPierIndices: [3, 7], bayRatio: 0.72, addMullionV: 1 });
  addWindowRunZ(165.0, 185.0, -39.7, 1, F5, 5, { endPierW: 1.5, mainPierIndices: [2, 3], bayRatio: 0.70, addMullionV: 1 }); // 东端墙转角闭合

  // 4) 中部三层全通透四跨架空连廊（X: -55.8..-48.3, Z: 186.0..219.2，严禁封墙！）
  const bzCoords = [187.4, 194.8, 202.5, 210.2, 217.6];
  // 1F 抬高花岗岩台基（+0.60m）
  pushBox(plazaGeos, 7.6, 0.60, 33.2, -52.05, 0.30, 202.6);
  // 东侧 4 级全宽花岗岩踏步（下降至东广场 y=0.08）
  for (let si = 0; si < 4; si += 1) {
    const sh = 0.60 - si * 0.13;
    pushBox(plazaGeos, 0.42, sh, 31.8, -48.05 + si * 0.40, sh * 0.5, 202.6);
    pushBox(grooveGeos, 0.03, 0.04, 31.8, -47.84 + si * 0.40, sh - 0.02, 202.6);
  }
  // 北端贴步无障碍坡道（X=-46.05，与东侧台阶齐平贴地）
  const rampGeo = new THREE.BoxGeometry(1.15, 0.60, 6.2);
  rampGeo.translate(-45.95, 0.30, 189.9);
  plazaGeos.push(rampGeo);
  const rampSlope = new THREE.BoxGeometry(1.15, 0.14, 6.3);
  rampSlope.rotateX(Math.atan2(0.50, 6.2));
  rampSlope.translate(-45.95, 0.33, 189.9);
  curbGeos.push(rampSlope);
  // 不锈钢斜扶手与端柱
  const rampRail = new THREE.BoxGeometry(0.06, 0.06, 6.4);
  rampRail.rotateX(Math.atan2(0.50, 6.2));
  rampRail.translate(-45.40, 1.18, 189.9);
  railGeos.push(rampRail);
  for (const rz of [187.0, 189.9, 192.8]) {
    pushBox(railGeos, 0.05, 0.88, 0.05, -45.40, 0.72 + (rz - 187.0) * 0.08, rz);
  }
  // 西侧中央两开放跨宽阔踏步
  for (let si = 0; si < 3; si += 1) {
    const sh = 0.58 - si * 0.16;
    pushBox(plazaGeos, 0.42, sh, 16.0, -56.05 - si * 0.42, sh * 0.5, 202.5);
  }

  // 5 对全高浅暖灰白石材方柱（每层 2 道极细 2.5cm 浅灰暗缝 + 薄黑花岗岩踢脚）
  for (const cz of bzCoords) {
    for (const cx of [-55.35, -48.75]) {
      pushBox(colGeos, 0.72, 11.8, 0.72, cx, 6.5, cz);
      pushBox(blackGraniteGeos, 0.76, 0.18, 0.76, cx, 0.69, cz);
      for (const gy of [2.1, 3.5, 6.0, 7.4, 9.7, 11.0]) {
        pushBox(grooveGeos, 0.74, 0.025, 0.74, cx, gy, cz);
      }
    }
    // 各层横向白色下挂结构梁（严格藏于楼板底面之下，杜绝突穿 2F/3F 地面形成多余台阶！）
    for (const by of [3.86, 7.66, 11.58]) {
      pushBox(ceilingGeos, 6.7, 0.36, 0.48, -52.05, by, cz);
    }
  }
  // 2F (地坪顶 y=4.60), 3F (地坪顶 y=8.40), 顶板封檐 (y=11.8..13.2) —— 外包细竖缝浅灰白铝板
  for (const [syTop, thick] of [[4.60, 0.56], [8.40, 0.56], [13.20, 1.40]]) {
    const slabMid = syTop - thick * 0.5;
    pushBox(plazaGeos, 7.55, 0.16, 33.2, -52.05, syTop - 0.08, 202.6);
    pushBox(ceilingGeos, 7.2, 0.10, 32.8, -52.05, syTop - thick + 0.05, 202.6);
    for (const fx of [-55.82, -48.28]) {
      pushBox(fasciaGeos, 0.16, thick, 33.3, fx, slabMid, 202.6);
      for (let jz = 187.2; jz <= 218.2; jz += 1.6) {
        pushBox(fasciaSeamGeos, 0.18, thick - 0.04, 0.02, fx, slabMid, jz);
      }
    }
  }
  pushBox(roofWellGeos, 7.4, 0.18, 33.0, -52.05, 13.18, 202.6);

  // 吊顶中轴圆形吸顶 LED 灯（每跨 3 盏 + 银色细外圈）
  for (let bi = 0; bi < 4; bi += 1) {
    const za = bzCoords[bi];
    const zb = bzCoords[bi + 1];
    for (const dy of [4.00, 7.80, 11.74]) {
      for (let li = 1; li <= 3; li += 1) {
        const lz = za + (li / 4) * (zb - za);
        const disc = new THREE.CylinderGeometry(0.14, 0.14, 0.015, 16);
        disc.translate(-52.05, dy + 0.005, lz);
        ledGeos.push(disc);
      }
    }
    // 护栏：2F & 3F 两侧全长（无 20cm 黑底槛）；1F 仅北端第 1 跨（南端 3 跨完全敞开通行！）
    const railFloors = (bi === 0) ? [0.60, 4.60, 8.40] : [4.60, 8.40];
    const segLen = zb - za - 0.72;
    const zMid = (za + zb) * 0.5;
    for (const fy of railFloors) {
      for (const rx of [-55.45, -48.65]) {
        if (fy < 1.0) pushBox(blackGraniteGeos, 0.22, 0.20, segLen, rx, fy + 0.10, zMid);
        pushBox(bGlassGeos, 0.04, fy < 1.0 ? 0.90 : 1.08, segLen - 0.08, rx, fy < 1.0 ? fy + 0.65 : fy + 0.56, zMid);
        pushBox(railGeos, 0.09, 0.05, segLen, rx, fy + 1.13, zMid);
        for (let si = 1; si <= 4; si += 1) {
          const szPos = za + 0.36 + (si / 5) * segLen;
          pushBox(railGeos, 0.06, fy < 1.0 ? 0.95 : 1.10, 0.06, rx, fy < 1.0 ? fy + 0.67 : fy + 0.58, szPos);
          pushBox(railGeos, 0.09, 0.08, 0.09, rx, fy + 0.44, szPos);
          pushBox(railGeos, 0.09, 0.08, 0.09, rx, fy + 0.88, szPos);
        }
      }
    }
  }
  // 2F & 3F 南北尽端深炭灰铝框玻璃门厅（带柔和红色防撞警示条）
  for (const [ez, dirZ] of [[186.22, 1], [218.92, -1]]) {
    for (const fy of [4.60, 8.40]) {
      pushBox(frameGeos, 5.8, 3.0, 0.22, -52.05, fy + 1.5, ez);
      pushBox(doorGlassGeos, 5.4, 2.75, 0.12, -52.05, fy + 1.48, ez + dirZ * 0.08);
      for (const mx of [-53.85, -50.25]) {
        pushBox(frameGeos, 0.09, 2.8, 0.16, mx, fy + 1.48, ez + dirZ * 0.11);
      }
      pushBox(redStripeGeos, 5.3, 0.08, 0.16, -52.05, fy + 1.15, ez + dirZ * 0.13);
    }
  }

  // 5) 西南合院 3F 楼（X: -105.67..-82.0, Z: 210.52..230.55，中空平屋面天井 + 西南角架空门廊 + 2F 转角凸窗 + L 形红褐木栈道）
  addMass(-105.67, -82.0, 210.52, 224.54, 11.4);
  addMass(-100.64, -82.0, 224.54, 230.55, 11.4);
  // 2F–3F 西南转角悬挑覆盖 1F 架空柱廊
  pushScaledBox(stoneBodyGeos, 5.05, 7.4, 6.02, -103.16, 7.7, 227.55, 3.6);
  // 1F 西南角粗壮白色方柱 + 2F–3F 外凸转角平折玻璃凸窗（突出西墙 0.95m 清晰可见！）
  pushBox(soffitGeos, 0.85, 4.0, 0.85, -105.15, 2.0, 229.95);
  pushBox(soffitGeos, 2.0, 0.26, 3.6, -105.85, 4.18, 229.2);
  pushBox(soffitGeos, 2.0, 0.26, 3.6, -105.85, 10.65, 229.2);
  pushBox(soffitGeos, 1.85, 6.2, 3.35, -105.85, 7.42, 229.2);
  pushBox(stairGlassGeos, 1.94, 5.7, 2.95, -105.90, 7.42, 229.2);
  pushBox(stairGlassGeos, 1.55, 5.7, 3.46, -105.85, 7.42, 229.22);

  // 中空平顶天井 + 灰瓦坡檐
  addChinesePitchedRoof(-105.67, -82.0, 210.52, 230.55, 11.4, 1.8, { overhang: 1.05, wellInset: 3.4 });
  // 西/南立面：3F 横向高窗带 + 南面 1F–2F 浅灰壁柱与 y=7.6m 挑檐腰线（严止于 X=-89.2，避免穿入前伸块！）
  addWindowRunZ(211.2, 229.8, -105.67, -1, F3, 5, { bayRatio: 0.82, addMullionV: 1, onlyTopFloor: true });
  addWindowRunX(-105.0, -89.2, 230.55, 1, [[7.6, 11.2]], 4, { bayRatio: 0.80, addMullionV: 1, addMullionH: 0 });
  for (let i = 0; i <= 4; i += 1) {
    pushBox(pilasterGeos, 0.48, 7.6, 0.30, -105.0 + i * ((105.0 - 89.2) / 4), 3.8, 230.68);
  }
  pushBox(soffitGeos, 17.2, 0.50, 0.90, -97.1, 7.66, 230.92);
  // 北面竖向凹窗（朝西庭院）
  addWindowRunX(-104.8, -82.8, 210.52, -1, F3, 6, { bayRatio: 0.56, pilasterW: 0.52, addMullionV: 0, addMullionH: 1 });
  // 东侧靠西庭院实墙竖排 2 个清晰百叶风口（含深灰衬底防白墙吞色）+ 西立面下部竖窗列 + 北楼西南山墙窗
  for (const [lx, lz, rx] of [[-81.86, 212.8, 0.22], [-81.86, 215.8, 0.22]]) {
    for (const ly of [3.8, 7.6]) {
      pushBox(grooveGeos, rx, 1.28, 1.42, lx, ly, lz);
      for (let li = -2; li <= 2; li += 1) {
        pushBox(louverGeos, rx + 0.05, 0.08, 1.26, lx + 0.03, ly + li * 0.22, lz);
      }
    }
  }
  addWindowRunZ(212.0, 223.2, -105.67, -1, F3, 3, { bayRatio: 0.65, pilasterW: 0.42, addMullionV: 1 });
  addWindowRunZ(180.5, 187.8, -132.87, -1, F3, 2, { bayRatio: 0.65, pilasterW: 0.42, addMullionV: 1 });
  // 5F 主翼突出西侧山墙（X=-116.75，高出 3F 翼 2 层）与西南前伸体块东折角侧窗
  addWindowRunZ(167.0, 185.0, -116.75, -1, [[11.2, 14.8], [14.8, 18.2]], 3, { bayRatio: 0.68, addMullionV: 1 });
  addWindowRunZ(238.8, 242.3, -55.0, 1, F3, 1, { bayRatio: 0.56, addMullionV: 1 });
  // L 形红褐色防腐木栈道平台（沿西南转角西/南墙脚）
  pushBox(woodGeos, 2.6, 0.18, 22.8, -106.95, 0.09, 221.9);
  pushBox(woodGeos, 18.0, 0.18, 2.6, -99.2, 0.09, 231.9);

  // 6) 西南前伸 3F 体块（X: -88.55..-55.0, Z: 230.55..242.58）+ 南向四望亭路完整 1F–3F 窗阵与通顶主壁柱（据官方 2.5D 底图）
  addMass(-88.55, -55.0, 230.55, 242.58, 11.4);
  addChinesePitchedRoof(-88.55, -55.9, 231.4, 242.58, 11.4, 1.8, { overhang: 0.85, wellInset: 2.8 });
  pushBox(railGeos, 0.44, 11.2, 4.2, -88.72, 5.6, 232.6);
  pushBox(stairGlassGeos, 0.32, 10.3, 3.6, -88.94, 5.5, 232.6);
  for (const ty of [3.8, 7.2]) pushBox(railGeos, 0.38, 0.14, 3.7, -88.96, ty, 232.6);
  addWindowRunZ(235.6, 241.6, -88.55, -1, F3, 2, { bayRatio: 0.72, pilasterW: 0.42, addMullionV: 1 });
  addWindowRunZ(231.4, 241.8, -88.55, -1, F3, 3, { bayRatio: 0.80, addMullionV: 1, onlyTopFloor: true });
  addWindowRunX(-88.55, -55.0, 242.58, 1, F3, 6, { endPierW: 1.4, mainPierIndices: [3], bayRatio: 0.72, addMullionV: 1 });

  // 7) 南楼中段退台 4F（退止于 Z=230.55 消除穿模！）与东南 4F 主翼（单通长屋脊消除双坡三角穿插）
  addMass(-81.0, -55.0, 219.19, 230.55, 14.8);
  addMass(-55.0, -48.25, 219.19, 238.5, 14.8);
  addMass(-48.25, -7.46, 217.6, 238.5, 14.8);
  addChinesePitchedRoof(-81.0, -55.0, 219.19, 230.55, 14.8, 1.9, { overhang: 1.05, wellInset: 3.4 });
  addChinesePitchedRoof(-55.0, -7.46, 217.6, 238.5, 14.8, 1.9, { overhang: 1.05, wellInset: 3.4 });
  // 中段 4F 高出前方 3F 屋面的南向带窗
  addWindowRunX(-80.8, -55.2, 230.55, 1, [[11.2, 14.8]], 6, { endPierW: 1.2, bayRatio: 0.76, addMullionV: 1 });

  // 东侧突出楼梯间（X: -48.25..-36.17, Z: 211.07..218.58，升至 4.5F = 16.2m）
  addMass(-48.25, -36.17, 211.07, 218.58, 16.2);
  addChinesePitchedRoof(-48.25, -36.17, 211.07, 218.58, 16.2, 1.4, { overhang: 0.9, wellInset: 2.2, addHvac: false });
  // 北/东/西三面连续环绕白色水平腰线挑檐（y = 12.65m）
  pushBox(soffitGeos, 13.0, 0.48, 0.92, -42.21, 12.65, 210.72);
  pushBox(soffitGeos, 0.92, 0.48, 8.2, -35.82, 12.65, 214.82);
  pushBox(soffitGeos, 0.92, 0.48, 8.2, -48.60, 12.65, 214.82);
  // 楼梯间北面（Z = 211.07，正对东广场）：1F 玻璃双门 + 2 级踏步 + 玻璃雨篷 + 2F–4F 通高玻璃幕墙
  for (const px of [-47.6, -36.82]) {
    pushScaledBox(pilasterGeos, 1.3, 16.2, 0.46, px, 8.1, 210.95, 2.8);
  }
  pushBox(frameGeos, 3.6, 3.0, 0.20, -42.21, 1.5, 211.01);
  pushBox(doorGlassGeos, 3.15, 2.75, 0.12, -42.21, 1.42, 210.95);
  pushBox(frameGeos, 0.08, 2.76, 0.14, -42.21, 1.42, 210.91);
  pushBox(redStripeGeos, 3.10, 0.08, 0.16, -42.21, 1.18, 210.89);
  for (let si = 0; si < 2; si += 1) {
    const sh = 0.28 - si * 0.13;
    pushBox(plazaGeos, 4.0, sh, 0.44, -42.21, sh * 0.5, 210.68 - si * 0.44);
  }
  pushBox(frameGeos, 4.0, 0.12, 1.9, -42.21, 3.55, 210.05);
  pushBox(bGlassGeos, 3.8, 0.06, 1.75, -42.21, 3.58, 210.05);
  for (const rx of [-43.9, -40.5]) {
    const rod = new THREE.CylinderGeometry(0.03, 0.03, 2.0, 6);
    rod.rotateX(0.72);
    rod.translate(rx, 4.25, 210.22);
    railGeos.push(rod);
  }
  for (const wx of [-45.4, -39.0]) {
    for (const [wy, wh] of [[2.4, 1.75], [5.8, 1.75], [9.4, 1.75], [11.4, 1.25]]) {
      pushBox(frameGeos, 1.75, wh, 0.14, wx, wy, 211.01);
      pushBox(glassGeos, 1.52, wh - 0.22, 0.08, wx, wy, 210.95);
      pushBox(frameGeos, 0.07, wh - 0.20, 0.10, wx, wy, 210.92);
    }
  }
  pushBox(frameGeos, 3.35, 8.6, 0.16, -42.21, 8.15, 211.01);
  pushBox(stairGlassGeos, 3.12, 8.3, 0.10, -42.21, 8.15, 210.95);
  for (const mx of [-43.25, -41.17]) pushBox(frameGeos, 0.08, 8.3, 0.12, mx, 8.15, 210.92);
  for (const ty of [7.6, 11.2]) pushBox(frameGeos, 3.16, 0.10, 0.12, -42.21, ty, 210.92);
  for (let bi = 0; bi < 3; bi += 1) {
    const wx = -45.4 + bi * 3.19;
    pushBox(frameGeos, 2.95, 2.2, 0.14, wx, 14.1, 211.01);
    pushBox(glassGeos, 2.75, 1.98, 0.08, wx, 14.1, 210.95);
    pushBox(frameGeos, 0.07, 2.0, 0.10, wx, 14.1, 210.92);
  }
  // 楼梯间西面（贴近连廊）：2F/3F 单方窗 + 白色正方形横百叶排风口 + 4.5F 3 格高窗
  for (const fy of [5.8, 9.4]) {
    pushBox(frameGeos, 0.14, 1.65, 1.65, -48.30, fy, 214.0);
    pushBox(glassGeos, 0.08, 1.45, 1.45, -48.34, fy, 214.0);
    pushBox(louverGeos, 0.16, 1.05, 1.05, -48.30, fy - 0.1, 216.6);
  }
  pushBox(frameGeos, 0.14, 2.2, 3.8, -48.30, 14.1, 214.8);
  pushBox(glassGeos, 0.08, 2.0, 3.55, -48.34, 14.1, 214.8);
  for (const mz of [213.6, 216.0]) pushBox(frameGeos, 0.10, 2.0, 0.08, -48.37, 14.1, mz);
  // 楼梯间东面（朝东广场）：实心 1F 墙基 + 2F–4F 每层居中 1 扇 2×2 方窗
  for (const [fy, wh] of [[5.6, 1.85], [8.8, 1.85], [11.4, 1.65]]) {
    pushBox(frameGeos, 0.14, wh, 2.05, -36.12, fy, 214.8);
    pushBox(glassGeos, 0.08, wh - 0.22, 1.82, -36.06, fy, 214.8);
    pushBox(frameGeos, 0.10, wh - 0.20, 0.07, -36.02, fy, 214.8);
    pushBox(frameGeos, 0.10, 0.07, 1.84, -36.02, fy, 214.8);
  }
  pushBox(frameGeos, 0.14, 2.2, 3.8, -36.12, 14.1, 214.8);
  pushBox(glassGeos, 0.08, 2.0, 3.55, -36.06, 14.1, 214.8);
  for (const mz of [213.6, 214.8, 216.0]) pushBox(frameGeos, 0.10, 2.0, 0.07, -36.02, 14.1, mz);

  // 南楼北向庭院立面 + 东南翼北/南/东立面（1F 南门严格居中第 4 跨 X=-33.46，零壁柱切门！）
  addWindowRunX(-80.2, -55.8, 219.19, -1, F4, 7, { bayRatio: 0.72, pilasterW: 0.48, addMullionV: 1, addMullionH: 1 });
  addWindowRunX(-36.0, -7.46, 217.6, -1, F4, 7, { endPierW: 1.4, mainPierIndices: [2, 5], bayRatio: 0.72, addMullionV: 1 });
  addWindowRunX(-55.0, -7.46, 238.5, 1, F4, 10, { endPierW: 1.5, mainPierIndices: [3, 7], bayRatio: 0.72, addMullionV: 1, skipFirstFloorRange: [-35.5, -31.4] }); // 南立面估算
  pushBox(frameGeos, 3.6, 2.9, 0.22, -33.46, 1.45, 238.56);
  pushBox(doorGlassGeos, 3.2, 2.65, 0.14, -33.46, 1.38, 238.62);
  pushBox(frameGeos, 0.08, 2.66, 0.16, -33.46, 1.38, 238.66);
  pushBox(redStripeGeos, 3.15, 0.08, 0.18, -33.46, 1.18, 238.68);
  addWindowRunZ(217.6, 238.5, -7.46, 1, F4, 5, { endPierW: 1.5, mainPierIndices: [2, 3], bayRatio: 0.70, addMullionV: 1 }); // 东端墙转角闭合

  // 8) 西庭院草坪 + Z 字形深灰白边步道 + 3 座地面角锥形玻璃采光天窗 + 地库风井/出口亭
  pushBox(lawnGeos, 75.0, 0.06, 31.8, -94.0, 0.03, 202.4);
  // 门厅前方形铺装广场
  pushBox(plazaGeos, 19.6, 0.10, 6.2, -89.8, 0.05, 192.7);
  // Z 字形折线几何步道（深灰石板 + 0.25m 浅白花岗岩压边条）
  const addWalkSeg = (x0, x1, z0, z1) => {
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    const w = x1 - x0;
    const d = z1 - z0;
    pushBox(curbGeos, w + 0.50, 0.085, d + 0.50, cx, 0.0425, cz);
    pushBox(walkwayGeos, w, 0.095, d, cx, 0.0475, cz);
  };
  addWalkSeg(-87.0, -84.8, 195.6, 202.2);  // Leg A 南出
  addWalkSeg(-87.0, -56.9, 200.0, 202.2);  // Leg B 东通架空连廊
  addWalkSeg(-102.0, -84.8, 197.0, 199.2); // Leg C 西折
  addWalkSeg(-102.0, -99.8, 197.0, 210.5); // Leg D 南接西南合院楼

  // 3 座地下车库地面四坡玻璃采光天窗（均靠向北楼/东侧草坪）
  for (const [sx, sz, sw, sd] of [
    [-76.5, 196.5, 5.2, 4.2],
    [-64.5, 197.5, 5.2, 4.2],
    [-105.0, 192.5, 5.0, 4.0],
  ]) {
    pushBox(skyBaseGeos, sw, 0.56, sd, sx, 0.28, sz);
    for (let li = -1; li <= 1; li += 1) {
      pushBox(grooveGeos, sw - 0.5, 0.06, sd + 0.06, sx, 0.20 + (li + 1) * 0.12, sz);
    }
    const r = Math.hypot(sw, sd) * 0.5;
    const pyr = new THREE.ConeGeometry(r, 0.95, 4);
    pyr.rotateY(Math.PI / 4);
    pyr.scale((sw / r) * 0.72, 1, (sd / r) * 0.72);
    pyr.translate(sx, 0.56 + 0.475, sz);
    skyGlassGeos.push(pyr);
    pushBox(railGeos, sw + 0.18, 0.08, sd + 0.18, sx, 0.58, sz);
    // 4 条对角银色金属屋脊骨架
    for (const [cxOff, czOff] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const dx = -cxOff * sw * 0.5;
      const dz = -czOff * sd * 0.5;
      const ribLen = Math.hypot(dx, 0.95, dz);
      const rib = new THREE.BoxGeometry(0.07, 0.07, ribLen);
      const dir = new THREE.Vector3(dx, 0.95, dz).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      rib.applyQuaternion(q);
      rib.translate(sx + cxOff * sw * 0.25, 0.56 + 0.475, sz + czOff * sd * 0.25);
      railGeos.push(rib);
    }
  }
  // 西南楼西侧紧贴外墙的低调地库排风井
  pushScaledBox(stoneBodyGeos, 2.2, 2.0, 1.5, -106.8, 1.0, 215.5, 2.4);
  for (let li = -2; li <= 2; li += 1) {
    pushBox(grooveGeos, 1.9, 0.06, 1.56, -106.8, 1.2 + li * 0.18, 215.5);
  }
  // 西庭院靠西围墙浅灰石材百叶地库人行出口亭（南面清晰可见亮框门洞 + 右侧横百叶格栅）
  pushScaledBox(stoneBodyGeos, 5.2, 2.5, 3.6, -125.0, 1.25, 204.0, 2.8);
  pushBox(railGeos, 1.5, 2.05, 0.18, -126.2, 1.025, 205.82);
  pushBox(stairGlassGeos, 1.25, 1.85, 0.22, -126.2, 1.025, 205.85);
  pushBox(grooveGeos, 1.65, 0.9, 0.20, -123.6, 1.75, 205.84);
  for (let li = -2; li <= 2; li += 1) {
    pushBox(louverGeos, 1.55, 0.06, 0.24, -123.6, 1.75 + li * 0.16, 205.88);
  }
  const vpRoof = createHipRoof(5.8, 4.2, 0.85, greyTileRoofMat);
  vpRoof.position.set(-125.0, 2.5, 204.0);
  bGroup.add(vpRoof);

  // 9) 东侧花岗岩广场 + 矩形景石造型松花坛（移至 -36.5, 202.0 清晰入框，五层错落云片松 + 双太湖石）+ 3 块校园公告栏
  pushBox(plazaGeos, 37.2, 0.08, 32.8, -29.6, 0.04, 201.9);
  pushBox(curbGeos, 6.2, 0.46, 3.8, -36.5, 0.23, 202.0);
  pushBox(lawnGeos, 5.6, 0.48, 3.2, -36.5, 0.24, 202.0);
  const planterGroup = new THREE.Group();
  planterGroup.position.set(-36.5, 0.46, 202.0);
  const rockA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.76, 1), planterRockMat);
  rockA.scale.set(1.25, 1.05, 0.82);
  rockA.position.set(-1.55, 0.56, 0.55);
  const rockB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 1), planterRockMat);
  rockB.scale.set(1.32, 0.82, 0.88);
  rockB.position.set(1.65, 0.40, -0.60);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 2.2, 8), pineTrunkMat);
  trunk.position.set(-0.05, 1.05, 0.0);
  trunk.rotation.z = -0.14;
  const trunk2 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 2.4, 8), pineTrunkMat);
  trunk2.position.set(0.28, 3.0, 0.08);
  trunk2.rotation.z = 0.16;
  planterGroup.add(rockA, rockB, trunk, trunk2);
  for (const [lx, ly, lz, lr, sy] of [
    [0.05, 4.15, 0.08, 1.05, 0.36],
    [-1.05, 3.45, -0.35, 0.86, 0.34],
    [1.18, 3.15, 0.42, 0.82, 0.32],
    [-0.55, 2.55, 0.55, 0.72, 0.30],
    [0.85, 2.25, -0.45, 0.65, 0.30],
    [-1.65, 0.46, -0.60, 0.52, 0.55],
    [1.55, 0.42, 0.65, 0.48, 0.55],
  ]) {
    const pad = new THREE.Mesh(new THREE.DodecahedronGeometry(lr, 1), ly > 1.2 ? pineLeafMat : shrubMat);
    pad.scale.set(1.38, sy, 1.15);
    pad.position.set(lx, ly, lz);
    planterGroup.add(pad);
  }
  bGroup.add(planterGroup);

  // 东广场花坛旁 3 丛酒红红叶石楠球 + 北广场（z≈154.5）3 根 11.5m 白色旗杆与对称绿篱
  for (const [px, pz, pr] of [[-38.2, 200.9, 0.56], [-34.7, 200.9, 0.52], [-35.8, 203.2, 0.48]]) {
    const ball = new THREE.Mesh(new THREE.DodecahedronGeometry(pr, 1), photiniaRedMat);
    ball.scale.set(1.12, 0.88, 1.08);
    ball.position.set(px, 0.46 + pr * 0.65, pz);
    ball.castShadow = true;
    bGroup.add(ball);
  }
  for (const fx of [-92.5, -89.3, -86.1]) {
    pushBox(plazaGeos, 0.65, 0.55, 0.65, fx, 0.275, 154.5);
    const pole = new THREE.CylinderGeometry(0.05, 0.09, 11.5, 8);
    pole.translate(fx, 0.55 + 5.75, 154.5);
    railGeos.push(pole);
  }
  pushBox(lawnGeos, 9.6, 0.56, 0.82, -89.3, 0.28, 155.8);

  // 西庭院 4 株多枝有机分层小乔木 + 不规则簇状灌木
  const yardShrubGeos = [];
  for (const [tx, tz, th] of [[-113, 194, 4.8], [-116, 206, 5.4], [-77, 193, 4.5], [-62, 207, 4.9]]) {
    const tg = new THREE.Group();
    tg.position.set(tx, 0, tz);
    const baseTr = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, th * 0.42, 6), pineTrunkMat);
    baseTr.position.y = th * 0.21;
    tg.add(baseTr);
    for (const [bx, bz, angX, angZ, rad] of [
      [-0.45, -0.3, -0.35, 0.42, 1.05],
      [0.48, 0.25, 0.32, -0.45, 0.98],
      [0.08, -0.42, -0.38, -0.18, 0.92],
      [0.0, 0.15, 0.10, 0.08, 1.18],
    ]) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, th * 0.32, 5), pineTrunkMat);
      br.position.set(bx * 0.5, th * 0.46, bz * 0.5);
      br.rotation.set(angX, 0, angZ);
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), pineLeafMat);
      puff.scale.set(1.12, 0.68, 1.08);
      puff.position.set(bx * 1.15, th * 0.62 + (rad > 1.1 ? 0.55 : 0), bz * 1.15);
      tg.add(br, puff);
    }
    bGroup.add(tg);
  }
  for (const [sx, sz, sr] of [
    [-108, 203, 0.72], [-78, 211, 0.75], [-61, 193, 0.70],
    [-103.5, 208.5, 0.58], [-89, 206, 0.66],
  ]) {
    for (const [ox, oz, scale] of [[0, 0, 1.0], [0.42, 0.28, 0.72], [-0.36, 0.22, 0.66]]) {
      const sg = new THREE.DodecahedronGeometry(sr * scale, 0);
      sg.scale(1.12, 0.66, 1.04);
      sg.translate(sx + ox, sr * scale * 0.52, sz + oz);
      yardShrubGeos.push(sg);
    }
  }
  addMerged(bGroup, yardShrubGeos, shrubMat, { castShadow: true });

  // 1F 连廊东沿 3 块细银框宣传展板（双细支架落地，严格避开第 3 根柱 Z=202.5）
  [196.2, 199.2, 208.8].forEach((bz, idx) => {
    pushBox(boardFrameGeos, 0.10, 1.40, 1.72, -49.15, 1.78, bz);
    for (const lo of [-0.68, 0.68]) {
      pushBox(railGeos, 0.06, 0.56, 0.06, -49.15, 0.88, bz + lo);
    }
    const pMat = new THREE.MeshStandardMaterial({ map: getCampusBoardTexture(idx), roughness: 0.62 });
    const pMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.26), pMat);
    pMesh.rotation.y = Math.PI * 0.5;
    pMesh.position.set(-49.08, 1.78, bz);
    bGroup.add(pMesh);
  });

  // 合批挂接并登记拾取/高亮主体
  const mainBodyMesh = buildMerged(stoneBodyGeos, stoneWallMat);
  bGroup.add(mainBodyMesh);
  highlightMeshes.push(mainBodyMesh);

  addMerged(bGroup, plinthGeos, plinthMat);
  addMerged(bGroup, pilasterGeos, stoneSolidMat);
  addMerged(bGroup, spandrelGeos, creamSpandrelMat);
  addMerged(bGroup, frameGeos, frameMat);
  addMerged(bGroup, glassGeos, glassMat, { castShadow: false });
  addMerged(bGroup, doorGlassGeos, doorGlassMat, { castShadow: false });
  addMerged(bGroup, stairGlassGeos, stairGlassBrightMat, { castShadow: false });
  addMerged(bGroup, soffitGeos, eaveSoffitMat);
  addMerged(bGroup, tileSlopeGeos, greyTileRoofMat);
  addMerged(bGroup, roofWellGeos, roofWellMat);
  addMerged(bGroup, hvacGeos, hvacMat);
  addMerged(bGroup, louverGeos, louverWhiteMat);
  addMerged(bGroup, colGeos, colLimestoneMat);
  addMerged(bGroup, grooveGeos, grooveLightMat, { castShadow: false });
  addMerged(bGroup, fasciaSeamGeos, fasciaSeamMat, { castShadow: false });
  addMerged(bGroup, blackGraniteGeos, blackGraniteMat);
  addMerged(bGroup, fasciaGeos, fasciaPanelMat);
  addMerged(bGroup, ceilingGeos, ceilingWhiteMat);
  addMerged(bGroup, ledGeos, ledDiscMat, { castShadow: false });
  addMerged(bGroup, bGlassGeos, breezewayGlassMat, { castShadow: false });
  addMerged(bGroup, railGeos, steelRailMat);
  addMerged(bGroup, redStripeGeos, redStripeMat, { castShadow: false });
  addMerged(bGroup, woodGeos, woodDeckMat);
  addMerged(bGroup, plazaGeos, plazaGraniteMat, { castShadow: false });
  addMerged(bGroup, walkwayGeos, walkwayDarkMat, { castShadow: false });
  addMerged(bGroup, curbGeos, walkwayCurbMat, { castShadow: false });
  addMerged(bGroup, lawnGeos, lawnMat, { castShadow: false });
  addMerged(bGroup, skyBaseGeos, skylightBaseMat);
  addMerged(bGroup, skyGlassGeos, skylightGlassMat, { castShadow: false });
  addMerged(bGroup, boardFrameGeos, boardFrameMat);

  return { bodyMesh: mainBodyMesh, highlightMeshes, extraWallMats: [glassMat, doorGlassMat] };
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

// 10. 文汇路 028动科楼（对照 028动科楼_01/_02.jpg & BV1E_0410：2F 青灰砖 U 形楼 + 红陶瓦四坡顶 + 南向 4 灰褐方柱红釉方砖厚檐门厅 + “I ♥ 动科”牌）
export function buildWenhuiluAnimalSci028(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.65;
  const totalH = 8.2;
  const greyBrickMat = cloneFacadeMat(mats.wallMat, '#8a8e8c', { cellWidth: 2.3, coolRatio: 0.32 });
  const pillarMat = getCachedSolidMat('#8d857b', 0.80);
  const soffitWhiteMat = getCachedSolidMat('#eceee9', 0.72);
  const lightBandMat = getCachedSolidMat('#d8d6cf', 0.80);
  const redTileRoof = getCachedTileRoofMat('#9c4738', roofPbr);
  const glazedRedFascia = getCachedSolidMat('#92332a', 0.56, 0.12);
  const plinthMat = getCachedSolidMat('#6c6d6a', 0.88);
  const acUnitMat = getCachedSolidMat('#e4e6e4', 0.52, 0.14);

  const part = createExtrudedPart(ring, null, plinthH, totalH, { ...mats, wallMat: greyBrickMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  for (const fy of [3.85, 7.95]) {
    bGroup.add(createPerimeterBand(ring, fy, 0.30, 0.36, lightBandMat));
  }
  const hip = createPolygonHipRoof(ring, obb, 2.6, redTileRoof);
  hip.position.y = totalH + 0.05;
  bGroup.add(hip);

  // 实景确认主门廊朝南（+Z，对照 BV1E_0410 & BV18_0306）
  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 18) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 18);
  if (frontWall) {
    const pg = new THREE.Group();
    pg.position.set(frontWall.mx, 0, frontWall.mz);
    pg.rotation.y = frontWall.rotY;
    const pGeos = [];
    for (const sx of [-6.0, -2.0, 2.0, 6.0]) {
      pushBox(pGeos, 0.56, 3.8, 0.56, sx, 1.9, 3.25);
    }
    addMerged(pg, pGeos, pillarMat);
    const stepBase = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.34, 4.1), lightBandMat);
    stepBase.position.set(0, 0.17, 2.0);
    stepBase.receiveShadow = true;
    const soffit = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.24, 3.8), soffitWhiteMat);
    soffit.position.set(0, 3.74, 1.9);
    const acGeos = [];
    const span = Math.min(frontWall.len * 0.72, 42);
    for (let ax = -span * 0.5; ax <= span * 0.5; ax += 6.2) {
      if (Math.abs(ax) < 8.0) continue;
      pushBox(acGeos, 0.85, 0.62, 0.38, ax, 4.35, 0.24);
    }
    if (acGeos.length) addMerged(pg, acGeos, acUnitMat);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(14.9, 0.76, 3.92), glazedRedFascia);
    fascia.position.set(0, 4.02, 1.92);
    fascia.castShadow = true;
    const dripEave = new THREE.Mesh(new THREE.BoxGeometry(15.3, 0.16, 4.35), redTileRoof);
    dripEave.position.set(0, 4.42, 1.96);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(7.5, 3.15, 0.18), soffitWhiteMat);
    doorFrame.position.set(0, 1.82, 0.12);
    const door = new THREE.Mesh(new THREE.BoxGeometry(7.0, 2.9, 0.24), darkPortalMat);
    door.position.set(0, 1.8, 0.18);
    const mGeos = [];
    for (const mx of [-2.2, 0, 2.2]) pushBox(mGeos, 0.14, 2.9, 0.28, mx, 1.8, 0.22);
    addMerged(pg, mGeos, soffitWhiteMat);
    const sign = createSignMesh('动 科 楼', 'teaching_plaque', 5.2, 0.96, { transparent: false });
    sign.position.set(0, 4.02, 3.92);
    const vSignL = createSignMesh('动物科学与技术学院', 'whl_vertical_white', 0.46, 1.85, { transparent: false });
    vSignL.position.set(-6.0, 2.05, 3.60);
    const vSignR = createSignMesh('家禽种质资源研究所', 'whl_vertical_white', 0.46, 1.85, { transparent: false });
    vSignR.position.set(6.0, 2.05, 3.60);
    const loveBoard = createSignMesh('I♥动科', 'whl_i_love_dk', 3.4, 0.90, { transparent: false });
    loveBoard.position.set(4.8, 0.78, 5.25);
    const loveBase = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.34, 0.46), plinthMat);
    loveBase.position.set(4.8, 0.17, 5.25);
    const plate = createSignMesh('028|动科楼', 'yzu_plate_whl', 1.22, 0.76, { transparent: false });
    plate.position.set(6.65, 2.25, 3.35);
    pg.add(stepBase, soffit, fascia, dripEave, doorFrame, door, sign, vSignL, vSignR, loveBoard, loveBase, plate);
    bGroup.add(pg);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, hip], extraWallMat: greyBrickMat };
}

// 11. 文汇路 071牛奶加工厂（对照 生活设施_扬大康行乳业鲜奶吧.jpg & BV18_0230：2F 米白深灰平屋顶 + 鲜奶吧 + 悠优/美特茶饮）
export function buildWenhuiluDairy071(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.6;
  const totalH = 7.4; // 2F 奶吧与科研工坊
  const creamWall = cloneFacadeMat(mats.wallMat, '#ece8dc', { cellWidth: 2.5, coolRatio: 0.30 });
  const trimMat = getCachedSolidMat('#e4e2d8', 0.76);
  const railMat = getCachedSolidMat('#dfe3e6', 0.50, 0.45);
  const plinthMat = getCachedSolidMat('#7f868c', 0.84);
  const roofCapMat = getCachedSolidMat('#565c62', 0.86);

  const part = createExtrudedPart(ring, null, plinthH, totalH, { ...mats, wallMat: creamWall, roofCapMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 3.85, 0.24, 0.26, trimMat));
  bGroup.add(createPerimeterBand(ring, totalH - 0.14, 0.52, 0.44, trimMat));
  bGroup.add(createPerimeterBand(ring, totalH + 0.18, 0.22, 0.56, roofCapMat));

  // 东立面（+X，面大学北路）：平顶挑檐门厅 + 墨绿黄边“扬大康行乳业鲜奶吧” + 屋顶桁架“扬农·扬大乳业”广告牌
  const eastWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 12);
  if (eastWall) {
    const eg = new THREE.Group();
    eg.position.set(eastWall.mx, 0, eastWall.mz);
    eg.rotation.y = eastWall.rotY;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.42, 2.6), trimMat);
    canopy.position.set(0, 3.85, 1.3);
    canopy.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.9, 0.24), darkPortalMat);
    door.position.set(0, 1.75, 0.14);
    const barSign = createSignMesh('扬大康行乳业 鲜奶吧', 'whl_dairy_bar', 9.6, 1.48, { transparent: false });
    barSign.position.set(0, 4.48, 2.62);
    const trussGeos = [];
    for (const tx of [-3.6, 0, 3.6]) {
      pushBox(trussGeos, 0.18, 1.4, 0.18, tx, totalH + 0.7, -0.4);
    }
    addMerged(eg, trussGeos, railMat);
    const topBoard = createSignMesh('扬农 · 扬大乳业', 'whl_dairy_rooftop', 9.8, 2.05, { transparent: false });
    topBoard.position.set(0, totalH + 2.05, -0.32);
    const plate = createSignMesh('071|牛奶加工厂', 'yzu_plate_whl', 1.25, 0.78, { transparent: false });
    plate.position.set(5.4, 2.15, 0.18);
    eg.add(canopy, door, barSign, topBoard, plate);
    bGroup.add(eg);
  }

  // 西南内侧（z ≈ -119.6 朝南 +Z 庭院口，避让 068 东缘 287.7）：1F 连排茶饮亭“悠优”与“美特茶饮”+ 屋顶栏杆（估算）
  const kiosk = new THREE.Group();
  kiosk.position.set(297.0, 0, -118.2);
  const kBody = new THREE.Mesh(new THREE.BoxGeometry(13.2, 3.5, 2.8), getCachedSolidMat('#e8e9e6', 0.80));
  kBody.position.set(0, 1.75, 0);
  kBody.castShadow = true;
  const kRoof = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.24, 3.2), getCachedSolidMat('#b8bec4', 0.74));
  kRoof.position.set(0, 3.58, 0.1);
  const rGeos = [];
  pushBox(rGeos, 13.2, 0.08, 0.08, 0, 4.35, 1.48);
  for (let rx = -6.2; rx <= 6.21; rx += 1.55) {
    pushBox(rGeos, 0.06, 0.72, 0.06, rx, 3.98, 1.48);
  }
  addMerged(kiosk, rGeos, railMat);
  const yySign = createSignMesh('悠优', 'whl_shop_youyou', 6.0, 1.15, { transparent: false });
  yySign.position.set(-3.2, 2.98, 1.46);
  const mtSign = createSignMesh('美特茶饮', 'whl_shop_meite', 6.0, 1.15, { transparent: false });
  mtSign.position.set(3.2, 2.98, 1.46);
  const kWinL = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.9, 0.14), darkPortalMat);
  kWinL.position.set(-3.2, 1.35, 1.38);
  const kWinR = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.9, 0.14), darkPortalMat);
  kWinR.position.set(3.2, 1.35, 1.38);
  kiosk.add(kBody, kRoof, yySign, mtSign, kWinL, kWinR);
  bGroup.add(kiosk);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, kBody], extraWallMat: creamWall };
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

// 19. 荷花池 012–015学生宿舍 1#–4#（对照 2024 BV1q 4K 航拍 & BV1tq：6F 浅灰竖条砖 + 暖米黄砖勒脚 + 深炭黑沥青防水平屋顶 + 仅南北长檐窄条鲜红坡边 + 北面齐墙无挑出阳台/南面凹廊阳台 + 端头山墙楼梯窗仅 1F–5F）
export function buildHehuachiDorm(bGroup, ring, obb, mats, darkPortalMat, roofPbr, {
  code = '012',
  label = '012 学生宿舍 1#',
  entrySide = 'west',
} = {}) {
  const plinthH = 1.2; // 估算：1F 暖米黄劈开砖勒脚
  const floorH = 3.15; // 估算：6F × 3.15m
  const H = plinthH + floorH * 6; // 20.1m（估算）
  const lightGreyWall = cloneFacadeMat(mats.wallMat, '#e2e5e8', { cellWidth: 2.3, coolRatio: 0.30 });
  const tanPlinthMat = getCachedSolidMat('#c8b090', 0.86);
  const stripeMat = getCachedSolidMat('#969da4', 0.80);
  const whiteMat = getCachedSolidMat('#f0f1ee', 0.78);
  const redEdgeMat = getCachedSolidMat('#bf362d', 0.72);
  const redEaveTileMat = getCachedTileRoofMat('#c03a30', roofPbr);
  const asphaltRoofMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    color: '#363b40',
    roughness: 0.92,
    metalness: 0.04,
  }), { minUp: 0.55, maxUp: 0.85, strength: 0.92 });
  asphaltRoofMat.userData.shared = true;
  const penthouseMat = getCachedSolidMat('#c6cacd', 0.84);
  const tankGreenMat = getCachedSolidMat('#3c7856', 0.56, 0.14);
  const pipeRedMat = getCachedSolidMat('#b84438', 0.58, 0.16);
  const acMat = getCachedSolidMat('#eceee9', 0.58, 0.12);
  const metalMat = getCachedSolidMat('#8c949c', 0.38, 0.28);
  const recessMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#587f9a'),
    color: '#d2e2ec',
    roughness: 0.16,
    metalness: 0.26,
  });
  recessMat.userData.shared = true;
  const stairVoidMat = getCachedSolidMat('#3b4248', 0.88);
  const doorCreamMat = getCachedSolidMat('#e8e1d2', 0.76);
  const boardMat = getCachedSolidMat('#284b36', 0.85);

  const part = createExtrudedPart(ring, null, plinthH, H, { ...mats, wallMat: lightGreyWall, roofCapMat: asphaltRoofMat, plinthMat: tanPlinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);

  // 连续中灰瓷砖横向腰线 + 顶部白挑檐（严格贴合 H）
  for (let f = 1; f < 6; f += 1) {
    bGroup.add(createPerimeterBand(ring, plinthH + f * floorH - 0.12, 0.24, 0.28, stripeMat));
  }
  bGroup.add(createPerimeterBand(ring, plinthH + 0.08, 0.22, 0.24, stripeMat));
  bGroup.add(createPerimeterBand(ring, H - 0.34, 0.38, 0.52, whiteMat));

  // 在 OBB 局部坐标下用点积核对真实东西/南北方向（rotation.y = -obb.angle）
  const localGrp = new THREE.Group();
  localGrp.position.set(obb.cx, 0, obb.cz);
  localGrp.rotation.y = -obb.angle;
  const ca = Math.cos(obb.angle);
  const halfL = obb.length * 0.5;
  const halfW = obb.width * 0.5;
  const eastIsPosX = ca >= 0;
  const northIsNegZ = ca >= 0;
  const endSign = entrySide === 'east' ? (eastIsPosX ? 1 : -1) : (eastIsPosX ? -1 : 1);
  const northSignZ = northIsNegZ ? -1 : 1;
  const southSignZ = -northSignZ;

  // 2024 屋顶：深炭黑沥青防水平屋顶（收进女儿墙）+ 仅南北长檐窄条鲜红坡檐饰边 + 阶梯白山墙女儿墙
  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(obb.length - 0.8, 0.22, obb.width - 0.6), asphaltRoofMat);
  roofDeck.position.set(0, H + 0.06, 0);
  roofDeck.receiveShadow = true;
  localGrp.add(roofDeck);

  const redTrimGeos = [];
  for (const s of [-1, 1]) {
    const eave = new THREE.BoxGeometry(obb.length - 0.2, 0.18, 1.55);
    eave.rotateX(s * 0.42);
    eave.translate(0, H + 0.26, s * (halfW - 0.12));
    redTrimGeos.push(eave);
  }
  addMerged(localGrp, redTrimGeos, redEaveTileMat);

  // 屋顶设施：2 座浅灰楼梯间出屋面小房 + 绿色圆柱水箱 + 红白保温管道环（估算尺寸）
  const pentGeos = [];
  const tankGeos = [];
  const hotPipeGeos = [];
  const whitePipeGeos = [];
  for (const px of [-obb.length * 0.24, obb.length * 0.24]) {
    pushBox(pentGeos, 4.6, 2.35, 3.8, px, H + 1.25, northSignZ * (halfW * 0.22));
    pushBox(pentGeos, 5.0, 0.22, 4.2, px, H + 2.48, northSignZ * (halfW * 0.22));
  }
  for (const tx of [-obb.length * 0.34, 0, obb.length * 0.34]) {
    const tank = new THREE.CylinderGeometry(0.92, 0.92, 1.75, 14);
    tank.translate(tx, H + 1.02, southSignZ * (halfW * 0.16));
    tankGeos.push(tank);
  }
  // 屋顶保温水管闭合环路（严格连接三座绿色水箱，无悬空断头管）
  const pipeZ = southSignZ * (halfW * 0.16);
  pushBox(hotPipeGeos, obb.length * 0.68, 0.18, 0.18, 0, H + 0.56, pipeZ - 0.55);
  pushBox(whitePipeGeos, obb.length * 0.68, 0.18, 0.18, 0, H + 0.56, pipeZ + 0.55);
  for (const tx of [-obb.length * 0.34, 0, obb.length * 0.34]) {
    pushBox(hotPipeGeos, 0.16, 0.16, 1.15, tx, H + 0.56, pipeZ);
  }
  addMerged(localGrp, pentGeos, penthouseMat);
  addMerged(localGrp, tankGeos, tankGreenMat);
  addMerged(localGrp, hotPipeGeos, pipeRedMat, { castShadow: false });
  addMerged(localGrp, whitePipeGeos, whiteMat, { castShadow: false });

  const slabGeos = [];
  const recessGeos = [];
  const stairVoidGeos = [];
  const acGeos = [];
  const railGeos = [];
  const pipeGeos = [];
  const boardGeos = [];

  // 端头山墙阶梯状白砖女儿墙
  for (const sSign of [-1, 1]) {
    pushBox(slabGeos, 0.46, 0.92, obb.width + 0.08, sSign * (halfL - 0.18), H + 0.48, 0);
    pushBox(slabGeos, 0.46, 0.48, obb.width * 0.62, sSign * (halfL - 0.18), H + 1.10, 0);
    pushBox(slabGeos, 0.46, 0.28, obb.width * 0.32, sSign * (halfL - 0.18), H + 1.44, 0);
  }

  // 南立面：10 跨凹廊阳台 + 白竖向隔板 + 栏杆 + 空调外机
  const southBayCount = 10;
  const usableL = Math.max(12, obb.length - 4.4);
  const sPitch = usableL / southBayCount;
  const sFaceZ = southSignZ * halfW;
  for (let bi = 0; bi < southBayCount; bi += 1) {
    const bx = -usableL * 0.5 + (bi + 0.5) * sPitch;
    for (let fl = 1; fl < 6; fl += 1) {
      const fy = plinthH + fl * floorH;
      pushBox(slabGeos, sPitch * 0.80, 0.18, 0.54, bx, fy + 0.08, sFaceZ + southSignZ * 0.16);
      pushBox(slabGeos, 0.22, floorH - 0.22, 0.52, bx - sPitch * 0.44, fy + floorH * 0.5, sFaceZ + southSignZ * 0.16);
      pushBox(recessGeos, sPitch * 0.68, 2.15, 0.16, bx, fy + 1.28, sFaceZ + southSignZ * 0.04);
      pushBox(railGeos, sPitch * 0.72, 0.06, 0.06, bx, fy + 1.04, sFaceZ + southSignZ * 0.40);
      if (bi < southBayCount - 1 && (fl % 2 === 1 || bi % 2 === 0)) {
        const px = bx + sPitch * 0.5;
        pushBox(acGeos, 0.70, 0.48, 0.28, px - 0.38, fy + 0.82, sFaceZ + southSignZ * 0.20);
        pushBox(acGeos, 0.70, 0.48, 0.28, px + 0.38, fy + 0.82, sFaceZ + southSignZ * 0.20);
      }
    }
    pushBox(recessGeos, sPitch * 0.56, 1.45, 0.14, bx, plinthH + 1.35, sFaceZ + southSignZ * 0.04);
    if (bi % 3 === 0) {
      pushBox(pipeGeos, 0.11, H - 0.4, 0.11, bx - sPitch * 0.44, (H - 0.4) * 0.5, sFaceZ + southSignZ * 0.18);
    }
  }

  // 北立面：齐墙 12 跨推拉窗（无挑出阳台板/栏杆）+ 2 处内凹敞开式楼梯间 + 密集白色空调外机
  const northBayCount = 12;
  const nPitch = usableL / northBayCount;
  const nFaceZ = northSignZ * halfW;
  for (let bi = 0; bi < northBayCount; bi += 1) {
    const bx = -usableL * 0.5 + (bi + 0.5) * nPitch;
    const isStair = bi === 3 || bi === 8;
    for (let fl = 0; fl < 6; fl += 1) {
      const fy = plinthH + fl * floorH;
      if (isStair) {
        pushBox(stairVoidGeos, nPitch * 0.78, floorH - 0.42, 0.18, bx, fy + floorH * 0.5, nFaceZ + northSignZ * 0.04);
        pushBox(railGeos, nPitch * 0.76, 0.08, 0.06, bx, fy + 1.02, nFaceZ + northSignZ * 0.14);
      } else {
        pushBox(recessGeos, nPitch * 0.64, 1.56, 0.14, bx, fy + 1.55, nFaceZ + northSignZ * 0.05);
        pushBox(acGeos, 0.68, 0.48, 0.28, bx + nPitch * 0.36, fy + 1.08, nFaceZ + northSignZ * 0.20);
      }
    }
    if (bi % 4 === 0) {
      pushBox(pipeGeos, 0.10, H - 0.4, 0.10, bx - nPitch * 0.45, (H - 0.4) * 0.5, nFaceZ + northSignZ * 0.15);
    }
  }

  // 两端短山墙：偏北半部仅 1F–5F 竖向楼梯间条窗（6F 实墙无窗）+ 端头红平顶门厅、黑板公告橱窗与蓝白楼牌
  const stairZ = northSignZ * (halfW * 0.36);
  for (const sSign of [-1, 1]) {
    const sx = sSign * halfL;
    for (let fl = 0; fl < 5; fl += 1) {
      pushBox(recessGeos, 0.16, 1.80, 1.70, sx + sSign * 0.06, plinthH + fl * floorH + 1.35, stairZ);
    }
  }
  const endX = endSign * halfL;
  const entryBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.25, 8.2), tanPlinthMat);
  entryBox.position.set(endX + endSign * 1.25, 1.625, 0);
  entryBox.castShadow = true;
  entryBox.receiveShadow = true;
  const entryFascia = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.38, 8.9), redEdgeMat);
  entryFascia.position.set(endX + endSign * 1.38, 3.40, 0);
  entryFascia.castShadow = true;
  const entryDoor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.50, 2.35), doorCreamMat);
  entryDoor.position.set(endX + endSign * 2.56, 1.35, 0);
  for (const bz of [-2.75, 2.75]) {
    pushBox(boardGeos, 0.14, 1.32, 1.95, endX + endSign * 2.56, 1.68, bz);
  }
  const plate = createSignMesh(`${code}|学生公寓`, 'yzu_plate_hhc', 1.45, 0.90, { transparent: false });
  const southCornerZ = southSignZ * (halfW * 0.72);
  plate.position.set(endX + endSign * 0.14, 2.65, southCornerZ);
  plate.rotation.y = endSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
  localGrp.add(entryBox, entryFascia, entryDoor, plate);

  addMerged(localGrp, slabGeos, whiteMat);
  addMerged(localGrp, recessGeos, recessMat, { castShadow: false });
  addMerged(localGrp, stairVoidGeos, stairVoidMat, { castShadow: false });
  addMerged(localGrp, boardGeos, boardMat, { castShadow: false });
  addMerged(localGrp, acGeos, acMat);
  addMerged(localGrp, railGeos, metalMat, { castShadow: false });
  addMerged(localGrp, pipeGeos, whiteMat, { castShadow: false });
  bGroup.add(localGrp);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: lightGreyWall };
}

export function buildHehuachiDorm012(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  return buildHehuachiDorm(bGroup, ring, obb, mats, darkPortalMat, roofPbr, {
    code: '012', label: '012 学生宿舍 1#', entrySide: 'west',
  });
}

// 20. 瘦西湖 念泗1#(学生公寓)（暖米黄 6F + 砖红转角竖带与屋顶梯间冠帽 + 深色竖杆凹拱阳台，已移除实景不存在的太阳能板）
export function buildShouxiNiansi01(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.85; // 估算
  const H = 21.6; // 6F 学生公寓
  const warmBeigeWall = cloneFacadeMat(mats.wallMat, '#eadec6', { cellWidth: 2.4, coolRatio: 0.22 });
  const brickRedMat = getCachedSolidMat('#82473c', 0.84);
  const whiteTrim = getCachedSolidMat('#f2efe8', 0.78);
  const plinthMat = getCachedSolidMat('#7d8082', 0.86);
  const roofMat = getCachedSolidMat('#bcbeb9', 0.86);
  const darkIronMat = getCachedSolidMat('#2c3035', 0.42, 0.62);
  const acWhiteMat = getCachedSolidMat('#e8eae6', 0.68, 0.14);
  const recessMat = getCachedSolidMat('#34404a', 0.85);

  const part = createExtrudedPart(ring, null, plinthH, H, { ...mats, wallMat: warmBeigeWall, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.08, 0.85, 0.42, whiteTrim));
  for (const fy of [4.45, 7.85, 11.25, 14.65, 18.05]) {
    bGroup.add(createPerimeterBand(ring, fy, 0.22, 0.28, whiteTrim));
  }

  // 7 座北侧凸出楼梯间对应的砖红屋顶梯间冠帽 + 转角砖红竖带（严格取自 GIS 北向锯齿凸耳）
  const stairRedGeos = [];
  const capGeos = [];
  const winGeos = [];
  const acGeos = [];
  const northBays = [
    [-495.4, 86.9], [-480.7, 86.5], [-466.1, 86.2],
    [-450.9, 84.8], [-436.5, 83.3], [-421.3, 81.7], [-408.0, 79.8],
  ];
  for (const [bx, bz] of northBays) {
    pushBox(stairRedGeos, 3.6, 2.55, 2.7, bx, H + 1.275, bz);
    pushBox(capGeos, 4.0, 0.30, 3.1, bx, H + 2.70, bz);
    pushBox(winGeos, 1.4, 1.15, 0.14, bx, H + 1.35, bz - 1.38);
  }
  // 东/西端头砖红竖向饰带（实拍标志性色块）
  for (const [cx, cz] of [[-503.8, 92.6], [-400.2, 85.5], [-443.4, 96.2], [-458.0, 97.6]]) {
    pushBox(stairRedGeos, 1.35, H - plinthH, 1.35, cx, plinthH + (H - plinthH) * 0.5, cz);
  }

  // 南侧 5 段折线外墙浅弧拱顶凹阳台 + 深色竖杆铁艺护栏 + 内藏空调外机（严格对齐 GIS 南缘顶点 38..45）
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
    if (nz < 0) { nx = -nx; nz = -nz; }
    const rotY = Math.atan2(nx, nz);
    const balW = len - 1.4;
    for (let fl = 1; fl < 6; fl += 1) {
      const fy = plinthH + fl * 3.4;
      pushBox(slabGeos, balW, 0.24, 0.85, mx + nx * 0.42, fy + 0.12, mz + nz * 0.42, 0, rotY);
      // 顶部微弧横额与底横档
      pushBox(railGeos, balW, 0.08, 0.08, mx + nx * 0.82, fy + 1.12, mz + nz * 0.82, 0, rotY);
      pushBox(railGeos, balW, 0.08, 0.08, mx + nx * 0.82, fy + 0.26, mz + nz * 0.82, 0, rotY);
      // 深色竖杆栏杆
      const nBars = Math.max(8, Math.floor(balW / 1.1));
      for (let bi = 0; bi <= nBars; bi += 1) {
        const t = (bi / nBars) - 0.5;
        const bx = mx + (dx / len) * (t * balW) + nx * 0.82;
        const bz = mz + (dz / len) * (t * balW) + nz * 0.82;
        pushBox(railGeos, 0.06, 0.88, 0.06, bx, fy + 0.69, bz, 0, rotY);
      }
      // 每 2 跨放置内藏白色空调外机
      const acStep = Math.max(1, Math.floor(balW / 10.4));
      for (let ai = 0; ai < acStep; ai += 1) {
        const t = ((ai + 0.5) / acStep) - 0.5;
        pushBox(acGeos, 0.72, 0.54, 0.34, mx + (dx / len) * (t * balW) + nx * 0.44, fy + 0.52, mz + (dz / len) * (t * balW) + nz * 0.44, 0, rotY);
      }
    }
    const divs = Math.max(2, Math.round(len / 5.2));
    for (let di = 1; di < divs; di += 1) {
      const t = di / divs;
      pushBox(finGeos, 0.22, H - plinthH - 3.4, 0.85, x1 + dx * t + nx * 0.42, plinthH + 3.4 + (H - plinthH - 3.4) * 0.5, z1 + dz * t + nz * 0.42, 0, rotY);
    }
  }

  addMerged(bGroup, stairRedGeos, brickRedMat);
  addMerged(bGroup, capGeos, whiteTrim);
  addMerged(bGroup, winGeos, recessMat, { castShadow: false });
  addMerged(bGroup, slabGeos, whiteTrim);
  addMerged(bGroup, finGeos, warmBeigeWall);
  addMerged(bGroup, railGeos, darkIronMat, { castShadow: false });
  addMerged(bGroup, acGeos, acWhiteMat);

  const southWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 20);
  addCompactPortico(bGroup, southWall, {
    width: 9.2, depth: 2.8, canopyY: 3.9, canopyMat: whiteTrim, pierMat: plinthMat,
    darkPortalMat, steps: 2, signText: '念泗1# 学生公寓', signStyle: 'dorm_blue_plaque', signW: 5.8, signH: 0.96,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: warmBeigeWall };
}

// 21. 瘦西湖 念泗2#/3#/4#(学生公寓)（统一暖米黄 6F + 砖红转角竖带与屋顶梯间冠帽 + 深色竖杆铁艺护栏）
export function buildShouxiNiansiDorm(bGroup, ring, obb, mats, darkPortalMat, labelName = '念泗公寓') {
  const plinthH = 0.85;
  const H = 21.6;
  const warmBeigeWall = cloneFacadeMat(mats.wallMat, '#eadec6', { cellWidth: 2.4, coolRatio: 0.22 });
  const brickRedMat = getCachedSolidMat('#82473c', 0.84);
  const whiteTrim = getCachedSolidMat('#f2efe8', 0.78);
  const plinthMat = getCachedSolidMat('#7d8082', 0.86);
  const roofMat = getCachedSolidMat('#bcbeb9', 0.86);
  const darkIronMat = getCachedSolidMat('#2c3035', 0.42, 0.62);

  const part = createExtrudedPart(ring, null, plinthH, H, { ...mats, wallMat: warmBeigeWall, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.08, 0.85, 0.42, whiteTrim));
  for (const fy of [4.45, 7.85, 11.25, 14.65, 18.05]) {
    bGroup.add(createPerimeterBand(ring, fy, 0.22, 0.28, whiteTrim));
  }

  // 根据 GIS 北侧凸耳自动定位屋顶砖红梯间冠帽 + 东西转角砖红竖带
  let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  for (const [rx, rz] of ring) {
    if (rx < minX) minX = rx;
    if (rx > maxX) maxX = rx;
    if (rz < minZ) minZ = rz;
    if (rz > maxZ) maxZ = rz;
  }
  const redGeos = [];
  const capGeos = [];
  const railGeos = [];
  const midZ = (minZ + maxZ) * 0.5;
  for (const cx of [minX + 0.7, maxX - 0.7]) {
    pushBox(redGeos, 1.4, H - plinthH, 1.5, cx, plinthH + (H - plinthH) * 0.5, midZ + 1.8);
    pushBox(redGeos, 1.4, H - plinthH, 1.5, cx, plinthH + (H - plinthH) * 0.5, midZ - 1.8);
  }
  const numStairs = Math.max(2, Math.round((maxX - minX) / 14.5));
  for (let i = 0; i < numStairs; i += 1) {
    const sx = minX + 6.5 + (i / Math.max(1, numStairs - 1)) * Math.max(0, (maxX - minX) - 13.0);
    pushBox(redGeos, 3.6, 2.55, 2.7, sx, H + 1.275, minZ + 3.2);
    pushBox(capGeos, 4.0, 0.30, 3.1, sx, H + 2.70, minZ + 3.2);
  }
  // 南面逐层简洁深色竖杆阳台护栏
  const southLen = (maxX - minX) - 4.0;
  const scx = (minX + maxX) * 0.5;
  for (let fl = 1; fl < 6; fl += 1) {
    const fy = plinthH + fl * 3.4;
    pushBox(railGeos, southLen, 0.09, 0.09, scx, fy + 1.05, maxZ - 0.15);
    pushBox(capGeos, southLen, 0.18, 0.55, scx, fy + 0.09, maxZ - 0.25);
  }

  addMerged(bGroup, redGeos, brickRedMat);
  addMerged(bGroup, capGeos, whiteTrim);
  addMerged(bGroup, railGeos, darkIronMat, { castShadow: false });

  const southWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14);
  const shortLabel = labelName.replace(/\(.*\)/, '').trim();
  addCompactPortico(bGroup, southWall, {
    width: 7.4, depth: 2.3, canopyY: 3.7, canopyMat: whiteTrim, pierMat: plinthMat,
    darkPortalMat, steps: 2, signText: shortLabel, signStyle: 'dorm_blue_plaque', signW: 4.8, signH: 0.88,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: warmBeigeWall };
}

// 22. 瘦西湖 念泗5#(生活服务楼)（暖米黄 2F + 2F 白格半圆拱窗与砖红窗裙 + 浅红褐四坡瓦顶）
export function buildShouxiNiansi05(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.55;
  const H = 7.4; // 2F 服务楼
  const warmBeigeWall = getCachedSolidMat('#ebd9b8', 0.84);
  const whiteTrim = getCachedSolidMat('#f4f1ea', 0.72);
  const brickRedMat = getCachedSolidMat('#82473c', 0.84);
  const plinthMat = getCachedSolidMat('#8b867e', 0.86);
  const redHipMat = getCachedTileRoofMat('#8b4437', roofPbr);
  const archGlassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#4a6070'),
    color: '#c8dae4',
    emissive: '#ffdca0',
    emissiveMap: getWindowNightEmissiveTexture(),
    emissiveIntensity: 0.0,
    roughness: 0.16,
    metalness: 0.36,
  });

  const part = createExtrudedPart(ring, null, plinthH, H, { ...mats, wallMat: warmBeigeWall, roofCapMat: redHipMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.10, 0.48, 0.56, whiteTrim));
  bGroup.add(createPerimeterBand(ring, plinthH + 3.55, 0.22, 0.34, whiteTrim));

  const roof = createHipRoof(obb.length * 1.04, obb.width * 1.04, 2.35, redHipMat);
  roof.position.set(obb.cx, H + 0.16, obb.cz);
  roof.rotation.y = -obb.angle;
  bGroup.add(roof);

  // 2F 白格半圆拱窗 + 砖红窗台裙板（使用 ExtrudeGeometry 避免半圆柱旋转翻转成鲨鱼鳍！）
  const whiteGeos = [];
  const redSillGeos = [];
  const glassGeos = [];
  const makeSemiArch = (outerR, depth) => {
    const sh = new THREE.Shape();
    sh.absarc(0, 0, outerR, 0, Math.PI, false);
    sh.closePath();
    return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 12 });
  };
  const addArchRow = (axis, fixed, outward, s0, s1, count) => {
    const step = (s1 - s0) / count;
    for (let i = 0; i < count; i += 1) {
      const p = s0 + (i + 0.5) * step;
      const ry = axis === 'z' ? (outward > 0 ? Math.PI / 2 : -Math.PI / 2) : (outward > 0 ? 0 : Math.PI);
      const tx = axis === 'z' ? fixed : p;
      const tz = axis === 'z' ? p : fixed;
      const place = (list, geo, lx, ly, lz) => {
        geo.translate(lx, ly, lz);
        if (ry) geo.rotateY(ry);
        geo.translate(tx, ly * 0, tz);
        list.push(geo);
      };
      // 砖红窗台裙板
      place(redSillGeos, new THREE.BoxGeometry(1.52, 0.62, 0.22), 0, 4.46, 0.08);
      // 白色拱框与玻璃（底矩形 + 顶部半圆 Extrude）
      place(whiteGeos, new THREE.BoxGeometry(1.56, 1.38, 0.20), 0, 5.48, 0.06);
      place(whiteGeos, makeSemiArch(0.78, 0.20), 0, 6.16, -0.04);
      place(glassGeos, new THREE.BoxGeometry(1.26, 1.24, 0.14), 0, 5.46, 0.13);
      place(glassGeos, makeSemiArch(0.64, 0.14), 0, 6.16, 0.05);
      // 十字白窗格
      place(whiteGeos, new THREE.BoxGeometry(0.08, 1.92, 0.12), 0, 5.76, 0.18);
      place(whiteGeos, new THREE.BoxGeometry(1.30, 0.08, 0.12), 0, 6.16, 0.18);
    }
  };
  addArchRow('z', -400.4, 1, 59.5, 70.5, 4);
  addArchRow('x', 51.6, -1, -415.5, -403.5, 4);
  addArchRow('x', 71.7, 1, -415.5, -402.0, 4);
  addArchRow('z', -416.8, -1, 53.5, 70.0, 5);
  addMerged(bGroup, whiteGeos, whiteTrim);
  addMerged(bGroup, redSillGeos, brickRedMat);
  addMerged(bGroup, glassGeos, archGlassMat, { castShadow: false });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: warmBeigeWall, extraWallMats: [archGlassMat] };
}
