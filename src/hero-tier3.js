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
  applySeasonalLawn,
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
  getCachedSnowRoofMat,
} from './hero-helpers.js';
import {
  getCampusBoardTexture,
  getCrispTileRoofTexture,
  getCurtainWallTexture,
  getFacadeTextures,
  getReflectiveWindowTexture,
  getSmoothPanelTexture,
  getStoneTexture,
  getWindowNightEmissiveTexture,
} from './textures.js';
import {
  buildBranchTrunkGeometry,
  buildBroadleafCanopyCardsGeo,
  buildCedarCanopyCardsGeo,
  getBarkMaterial,
  getBlenderTreeFullTrunkSync,
  getBlenderTreePartsSync,
  getHeroFoliageMaterial,
} from './foliage-cards.js';

function makeYzjCleanWall(baseWallMat, tintHex, cellWidth = 2.3, coolRatio = 0.34) {
  const cleanFac = getFacadeTextures('modern_cream');
  return applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: cleanFac.map,
    emissive: new THREE.Color('#fff0d2'),
    emissiveMap: cleanFac.emissiveMap,
    emissiveIntensity: baseWallMat.emissiveIntensity,
    roughnessMap: cleanFac.roughnessMap,
    roughness: 1.0,
    normalMap: cleanFac.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    color: tintHex,
    metalness: 0.06,
    envMapIntensity: 1.4,
  }), 2.6, 0.66, { interiorMapping: true, cellWidth, coolRatio });
}

function makeYzjGlassMat(tint = '#4b788a') {
  return new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture(tint),
    emissive: '#1e3642',
    emissiveIntensity: 0.24,
    roughness: 0.18,
    metalness: 0.34,
    envMapIntensity: 1.8,
  });
}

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
  pierBetweenWindowsOnly = false,
} = {}) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 2.0) return;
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

  // 竖向柱墩（默认通高贯通；pierBetweenWindowsOnly 时仅落于各层窗带之间，保持乳白水平窗裙连续不断裂）
  const bayCount = Math.max(2, Math.round(len / bayW));
  if (pierBetweenWindowsOnly) {
    for (let f = 0; f < floors; f += 1) {
      const wyBase = f === 0 ? plinthH : f * floorH + spandrelH + 0.02;
      const wyTop = (f + 1) * floorH - slabH * 0.5;
      const pH = Math.max(0.8, wyTop - wyBase);
      for (let i = 0; i <= bayCount; i += 1) {
        const u = -len * 0.5 + (i / bayCount) * len;
        const [wx, wz] = localToWorld(u, pierD * 0.45);
        pushBox(pierGeos, pierW, pH, pierD, wx, wyBase + pH * 0.5, wz, 0, faceAngle);
      }
    }
  } else {
    for (let i = 0; i <= bayCount; i += 1) {
      const u = -len * 0.5 + (i / bayCount) * len;
      const [wx, wz] = localToWorld(u, pierD * 0.35);
      const totalH = floors * floorH;
      pushBox(pierGeos, pierW, totalH, pierD, wx, totalH * 0.5, wz, 0, faceAngle);
    }
  }

  // 2F–顶层白色平滑窗下墙裙（1F 直接落在深灰水刷石勒脚上）
  const spandrelD = pierBetweenWindowsOnly ? 0.22 : 0.16;
  const spandrelOff = pierBetweenWindowsOnly ? 0.15 : 0.14;
  for (let f = Math.max(1, startFloor); f < floors; f += 1) {
    const sy = f * floorH;
    const [wx, wz] = localToWorld(0, spandrelOff);
    pushBox(spandrelGeos, len - 0.08, spandrelH, spandrelD, wx, sy + spandrelH * 0.5 + 0.02, wz, 0, faceAngle);
  }

  // 分格金属窗带
  const baySpan = len / bayCount;
  for (let f = 0; f < floors; f += 1) {
    const wyBase = f === 0 ? plinthH : f * floorH + spandrelH;
    const wyTop = (f + 1) * floorH - slabH * 0.5;
    const actualWinH = pierBetweenWindowsOnly
      ? Math.max(0.9, wyTop - wyBase)
      : (f === 0 ? Math.min(winH + 0.25, floorH - plinthH - 0.22) : winH);
    const targetWin = (winMat5FGeos && f === floors - 1) ? winMat5FGeos : winGeos;
    for (let bi = 0; bi < bayCount; bi += 1) {
      const u = -len * 0.5 + (bi + 0.5) * baySpan;
      const [wx, wz] = localToWorld(u, winBaseOffset);
      pushBox(targetWin, Math.max(1.2, baySpan - pierW - 0.10), actualWinH, 0.12, wx, wyBase + actualWinH * 0.5, wz, 0, faceAngle);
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

// 1. 瘦西湖 056商经楼（数学科学学院）—— 严格对照 056商经楼_数学科学学院_正面_01.jpg、17_商经楼_阳台外立面侧影.jpg、中心湖庭院_北侧楼群_航拍_01.jpg、敬文图书馆_屋顶俯视_航拍_01.jpg 与 仰师亭_01.jpg
// 构成：主东西向 6F 条楼（灰褐水刷石勒脚/挑眉板/窗间柱墩 + 连续乳白水平窗下墙裙 + 白框明窗；北立面与东端附楼无近景实拍，按南立面同模数估算）
//       + 西立面实景构图：南半段（西南翼西侧）通高 6F 洁白平整无窗实墙 + 底部 1m 水刷石勒脚 + 白色挑檐；北半段（主楼西端至西北白角柱前）通高 6F 宽幅浅蓝灰玻璃幕墙楼梯间（4 竖跨银白楼层横梁与竖梃）
//       + 西南突出 6F 入口翼楼（白石 4 柱 3 跨内凹玻璃门厅 + 3 级宽石阶 + 2F–6F 冷灰混凝土额缘与东西侧折返栏板外挑阳台 + 竖牌“数学科学学院” + “数”“科”“院”方匾 + 7 块金色荣誉铜牌）
//       + 屋顶构造：西南翼宽幅白框多窗采光亭配浅银灰四坡顶 + 主楼沿南檐白色镂空混凝土花架廊 + 东北角梯间机房
//       + 东侧 4F 退台附楼（估算高度 14.4m）
export function buildShouxiShangjing056(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const H = 21.6; // 实景 6F 现代教学科研楼（每层 3.6m，估算）
  const eastH = 14.4; // 东侧 4F 退台附楼（估算）
  const plinthH = 1.05;

  const whiteWallMat = getCachedSolidMat('#eeebe4', 0.78);
  const creamSpandrelMat = getCachedSolidMat('#f2eee6', 0.76);
  const balconyGrayMat = getCachedSolidMat('#969ba1', 0.78);
  const curtainFrameMat = getCachedSolidMat('#e4e8ec', 0.40, 0.22);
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
  const roofDeckMat = getCachedSnowRoofMat('#babcb8', 0.88);
  const winBrightMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#6c8ea4', '#f0f2f4'),
    color: '#dcebf4',
    roughness: 0.16,
    metalness: 0.36,
    envMapIntensity: 1.75,
  });
  const acBoxMat = getCachedSolidMat('#eaede8', 0.65, 0.12);
  const spireRoofMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getCrispTileRoofTexture('#b8bab6'), roughness: 0.72,
  }), { minUp: 0.42, maxUp: 0.82, strength: 0.94 });
  const stairGlassMat = new THREE.MeshStandardMaterial({
    color: '#7fa6bd',
    emissive: '#35566b',
    emissiveIntensity: 0.16,
    roughness: 0.10,
    metalness: 0.54,
    envMapIntensity: 2.15,
  });
  const stepMat = getCachedSolidMat('#c4c2bc', 0.76);
  const goldAwardMat = getCachedSolidMat('#d4a644', 0.30, 0.75);
  const sconceMat = new THREE.MeshStandardMaterial({ color: '#f5e2a8', emissive: '#ffcf70', emissiveIntensity: 0.6, roughness: 0.3 });
  const lawnMat = applySeasonalLawn(new THREE.MeshStandardMaterial({ color: '#4e7d40', roughness: 0.94 }));
  const taihuMat = new THREE.MeshStandardMaterial({ map: getStoneTexture('#c9cdd0'), bumpMap: stoneBump, bumpScale: 0.08, roughness: 0.84 });

  // 1) 三段体量精准对齐官方 10 顶点 GIS 轮廓（x∈[101.35, 162.54], z∈[-133.19, -105.64]）
  const mainBody = addUvBox(bGroup, 130.7, -123.1, 58.0, 19.6, 0, H, whiteWallMat, roofDeckMat, pebbleBrownMat);
  const swWing = addUvBox(bGroup, 109.68, -109.94, 16.56, 6.90, 0, H, whiteWallMat, roofDeckMat, marblePierMat);
  const eastAnnex = addUvBox(bGroup, 161.0, -122.5, 3.25, 6.2, 0, eastH, whiteWallMat, roofDeckMat, pebbleBrownMat);
  const highlightMeshes = [mainBody, swWing, eastAnnex];

  // 2) 合批主东西翼 6F 灰褐水刷石勒脚、窗间柱墩、逐层出挑眉板、连续乳白窗下墙裙及白框窗带 + 西立面实墙/幕墙 + 空调外机
  const pierGeos = [];
  const slabGeos = [];
  const spandrelGeos = [];
  const winGeos = [];
  const acGeos = [];
  const parapetGeos = [];
  const stairGeos = [];
  const curtainFrameGeos = [];

  // 四周水刷石勒脚（西立面南段白墙、西北白角柱与西南翼东墙分别贴合对应墙面；北/东侧无近景实拍按南侧高度估算）
  pushBox(pierGeos, 41.9, plinthH, 0.32, 138.8, plinthH * 0.5, -113.28);
  pushBox(pierGeos, 57.6, plinthH, 0.32, 130.8, plinthH * 0.5, -132.92);
  pushBox(pierGeos, 0.32, plinthH, 19.2, 159.72, plinthH * 0.5, -123.10);
  pushBox(pierGeos, 0.22, plinthH, 7.6, 117.98, plinthH * 0.5, -109.6);
  pushBox(pierGeos, 0.22, plinthH, 12.65, 101.36, plinthH * 0.5, -111.875);
  pushBox(pierGeos, 0.22, plinthH, 2.70, 101.40, plinthH * 0.5, -131.65);
  pushBox(pierGeos, 0.24, 0.45, 12.15, 101.60, 0.225, -124.275);

  // 南主翼（实拍验证：连续不断裂乳白窗裙 + 仅落于窗间的灰褐柱墩 + 挑眉板）
  addRibbonEdgeDetail(pierGeos, slabGeos, spandrelGeos, winGeos, 118.2, -113.3, 159.6, -113.2, {
    floors: 6, floorH: 3.6, bayW: 4.1, pierW: 0.56, pierD: 0.28, slabH: 0.30, spandrelH: 1.08,
    outwardSign: 1, plinthH, pierBetweenWindowsOnly: true,
  });
  // 北立面（无实景近照，按南立面同模数估算）
  addRibbonEdgeDetail(pierGeos, slabGeos, spandrelGeos, winGeos, 159.4, -132.9, 102.0, -133.0, {
    floors: 6, floorH: 3.6, bayW: 4.1, pierW: 0.56, pierD: 0.28, slabH: 0.30, spandrelH: 1.08,
    outwardSign: 1, plinthH, pierBetweenWindowsOnly: true,
  });
  // 东侧 4F 退台附楼（无近景实拍，按 4F 估算）
  addRibbonEdgeDetail(slabGeos, slabGeos, spandrelGeos, winGeos, 162.6, -125.2, 162.6, -119.6, {
    floors: 4, floorH: 3.6, bayW: 2.8, pierW: 0.28, pierD: 0.24, slabProj: 0.25, spandrelH: 1.05,
    outwardSign: -1, plinthH: 0.9, pierBetweenWindowsOnly: true,
  });

  // 西立面精准实景重构（对照 中心湖庭院_北侧楼群_航拍_01.jpg、敬文图书馆_屋顶俯视_航拍_01.jpg、仰师亭_01.jpg 与 17_商经楼）：
  // 1) 南半段（z∈[-118.20, -105.52]，宽约 12.7m）：通高 6F 洁白平整无窗实墙（无缝收口至西南转角）+ 转角白色落水管
  pushBox(parapetGeos, 0.62, H, 12.68, 101.69, H * 0.5, -111.86);
  pushBox(curtainFrameGeos, 0.11, H - 0.4, 0.11, 101.32, H * 0.5, -105.75);
  // 2) 西北角窄白边框实体角柱（z∈[-132.95, -130.35]，宽 2.6m）
  pushBox(parapetGeos, 0.56, H, 2.60, 101.68, H * 0.5, -131.65);
  // 3) 北半段（z∈[-130.35, -118.20]，宽 12.15m）：通高 6F 浅蓝灰玻璃幕墙楼梯间（4 大跨 8 细格 + 逐层银白水平楼层横梁与竖梃）
  const westCwStartZ = -118.20;
  const westCwEndZ = -130.35;
  const westCwSpan = westCwStartZ - westCwEndZ;
  const westCwMidZ = (westCwStartZ + westCwEndZ) * 0.5;
  pushBox(stairGeos, 0.14, H - 0.55, westCwSpan, 101.64, 0.42 + (H - 0.55) * 0.5, westCwMidZ);
  for (let f = 1; f <= 5; f += 1) {
    pushBox(curtainFrameGeos, 0.28, 0.44, westCwSpan + 0.08, 101.54, f * 3.6, westCwMidZ);
  }
  pushBox(curtainFrameGeos, 0.26, 0.24, westCwSpan + 0.08, 101.55, 0.52, westCwMidZ);
  pushBox(curtainFrameGeos, 0.26, 0.26, westCwSpan + 0.08, 101.55, H - 0.14, westCwMidZ);
  for (let f = 0; f < 6; f += 1) {
    pushBox(curtainFrameGeos, 0.14, 0.09, westCwSpan, 101.56, f * 3.6 + 1.82, westCwMidZ);
  }
  const westCwBays = 4;
  for (let i = 0; i <= westCwBays; i += 1) {
    const mz = westCwStartZ - (i / westCwBays) * westCwSpan;
    pushBox(curtainFrameGeos, 0.26, H - 0.25, 0.18, 101.54, H * 0.5, mz);
    if (i < westCwBays) {
      const subZ = westCwStartZ - ((i + 0.5) / westCwBays) * westCwSpan;
      pushBox(curtainFrameGeos, 0.16, H - 0.35, 0.09, 101.56, H * 0.5, subZ);
    }
  }

  // 南主翼各层眉板整齐空调室外机
  for (let f = 1; f < 6; f += 1) {
    for (let bi = 0; bi < 8; bi += 1) {
      if ((f + bi) % 2 !== 0) continue;
      pushBox(acGeos, 0.85, 0.62, 0.34, 121.5 + bi * 5.0, f * 3.6 + 0.42, -112.95);
    }
  }

  // 平屋顶女儿墙 + 西立面贯通白色挑檐 + 东北角梯间机房
  pushBox(parapetGeos, 58.2, 0.72, 0.42, 130.7, H + 0.36, -132.85);
  pushBox(parapetGeos, 42.0, 0.72, 0.42, 138.8, H + 0.36, -113.45);
  pushBox(parapetGeos, 0.42, 0.72, 27.3, 101.52, H + 0.36, -119.4);
  pushBox(parapetGeos, 0.72, 0.36, 27.5, 101.34, H + 0.06, -119.4);
  pushBox(parapetGeos, 0.42, 0.72, 19.6, 159.55, H + 0.36, -123.1);
  pushBox(parapetGeos, 16.9, 0.72, 0.42, 109.68, H + 0.36, -105.95);
  pushBox(parapetGeos, 0.42, 0.72, 7.6, 117.85, H + 0.36, -109.6);
  pushBox(parapetGeos, 3.4, 0.55, 6.4, 161.0, eastH + 0.27, -122.5);
  addRooftopBox(parapetGeos, 149.5, -127.8, 7.2, 2.2, 4.8, H);

  // 主翼沿南檐白色镂空混凝土花架廊（对照两幅航拍：靠南侧屋檐全长排布，x=118..158, z∈[-120.8, -114.6]）
  for (let px = 118; px <= 158; px += 5.0) {
    pushBox(parapetGeos, 0.36, 2.35, 0.36, px, H + 1.175, -120.8);
    pushBox(parapetGeos, 0.36, 2.35, 0.36, px, H + 1.175, -114.6);
  }
  pushBox(parapetGeos, 40.8, 0.30, 0.36, 138.0, H + 2.38, -120.8);
  pushBox(parapetGeos, 40.8, 0.30, 0.36, 138.0, H + 2.38, -114.6);
  for (let rx = 118; rx <= 158; rx += 2.0) {
    pushBox(parapetGeos, 0.22, 0.24, 6.8, rx, H + 2.58, -117.7);
  }

  // SW 入口翼楼屋顶：宽幅白框多窗采光亭（8.8×7.2m）+ 白色出挑檐口 + 浅银灰四坡尖顶
  const pavX = 109.7;
  const pavZ = -110.2;
  addRooftopBox(parapetGeos, pavX, pavZ, 8.8, 0.85, 7.2, H);
  pushBox(winGeos, 8.3, 2.25, 6.7, pavX, H + 0.85 + 1.125, pavZ);
  for (const sx of [-4.18, 4.18]) {
    for (const sz of [-3.38, 3.38]) {
      pushBox(parapetGeos, 0.48, 2.38, 0.48, pavX + sx, H + 0.85 + 1.19, pavZ + sz);
    }
  }
  for (const ix of [-1.42, 1.42]) {
    for (const sz of [-3.40, 3.40]) {
      pushBox(parapetGeos, 0.34, 2.38, 0.32, pavX + ix, H + 0.85 + 1.19, pavZ + sz);
    }
  }
  for (const sx of [-4.20, 4.20]) {
    for (const iz of [-1.12, 1.12]) {
      pushBox(parapetGeos, 0.32, 2.38, 0.34, pavX + sx, H + 0.85 + 1.19, pavZ + iz);
    }
  }
  pushBox(parapetGeos, 9.5, 0.28, 7.9, pavX, H + 3.24, pavZ);
  const swSpire = createHipRoof(9.6, 8.0, 2.35, spireRoofMat);
  swSpire.position.set(pavX, H + 3.38, pavZ);
  bGroup.add(swSpire);

  // 3) 西南入口翼楼（6F 4 白石柱 + 3 跨玻璃门厅 + 2F–6F 冷灰额缘/东西折返栏板外挑阳台 + 全部匾额）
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
    const fasciaH = f === 1 ? 0.50 : 0.28;
    const fasciaY = f === 1 ? fy + 0.04 : fy + 0.14;
    pushBox(balSlabGeos, swWidth + 0.18, fasciaH, 1.48, 0, fasciaY, 0.68);
    // 冷灰混凝土栏杆顶扶手与 7 根立柱（含两端角柱）
    pushBox(balSlabGeos, swWidth + 0.14, 0.12, 0.14, 0, fy + 1.16, 1.32);
    for (let bi = -3; bi <= 3; bi += 1) {
      pushBox(balSlabGeos, 0.18, 0.98, 0.16, bi * 2.72, fy + 0.72, 1.32);
    }
    // 浅米白实心栏板（上下留通透空隙）
    pushBox(balRailGeos, swWidth - 0.12, 0.56, 0.12, 0, fy + 0.60, 1.31);
    // 西、东两端垂直折返侧栏板与顶扶手（对照 17_商经楼_阳台外立面侧影.jpg）
    for (const sideX of [-8.18, 8.18]) {
      pushBox(balSlabGeos, 0.14, 0.12, 1.34, sideX, fy + 1.16, 0.66);
      pushBox(balSlabGeos, 0.18, 0.98, 0.18, sideX, fy + 0.72, 0.04);
      pushBox(balRailGeos, 0.12, 0.56, 1.16, sideX, fy + 0.60, 0.66);
    }
    for (const wx of [-4.55, 0, 4.55]) {
      pushBox(balWinGeos, 3.65, 2.15, 0.14, wx, fy + 1.68, -0.02);
    }
  }
  // 6F 顶层西南翼白色挑檐（置于 swGroup 内与各层阳台保持完全同倾角，并与西立面白色挑檐交圈）
  const swRoofEave = new THREE.Mesh(new THREE.BoxGeometry(swWidth + 0.55, 0.34, 1.82), whiteWallMat);
  swRoofEave.position.set(0, H + 0.06, 0.64);
  swRoofEave.castShadow = true;
  swRoofEave.receiveShadow = true;
  swGroup.add(swRoofEave);

  addMerged(swGroup, balSlabGeos, balconyGrayMat);
  addMerged(swGroup, balRailGeos, creamSpandrelMat);
  addMerged(swGroup, balWinGeos, winBrightMat);

  const vertPlaque = createSignMesh('数学科学学院', 'vertical_stone_black', 0.54, 1.72, { transparent: false });
  vertPlaque.position.set(-6.85, 2.12, 0.84);
  swGroup.add(vertPlaque);
  for (const [bx, ch] of [[-5.1, '数'], [0, '科'], [5.1, '院']]) {
    const sq = createSignMesh(ch, 'square_green_gold', 0.88, 0.88, { transparent: false });
    sq.position.set(bx, 3.6 + 0.78, 1.43);
    swGroup.add(sq);
  }
  const awardGeos = [];
  for (let ai = -3; ai <= 3; ai += 1) {
    pushBox(awardGeos, 0.60, 0.34, 0.06, ai * 1.48, 3.64, 1.45);
  }
  addMerged(swGroup, awardGeos, goldAwardMat);

  // 前庭草坪（x=123..148, z=-109.5..-105.8）+ 2.6m 浅灰太湖石与朱红篆印“數” + 4 株摄影级枝叶卡垂枝雪松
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
  const cedarSpecs = [[126.5, -107.8, 6.2], [130.2, -107.2, 5.4], [140.5, -107.5, 6.6], [145.0, -107.9, 5.8]];
  const blCedar = getBlenderTreePartsSync('tree_cedar');
  const useBlCedar = Boolean(blCedar?.trunkGeo && blCedar?.crownGeo);
  const cedarTrunkGeo = useBlCedar
    ? blCedar.trunkGeo
    : buildBranchTrunkGeometry({
      trunkH: 9.45, trunkR: 0.32, topRadiusRatio: 0.08, baseY: 0.0,
      branches: 12, branchStartY: 2.7, branchSpanY: 5.8, branchLen: 1.85,
      taperBranches: true, seed: 561, barkRepeatY: 3.5,
    });
  const cedarCrownGeo = useBlCedar ? blCedar.crownGeo : buildCedarCanopyCardsGeo(562);
  const cedarTrunkInst = new THREE.InstancedMesh(
    cedarTrunkGeo,
    useBlCedar ? getBarkMaterial('cedar', null, { vertexColors: true }) : getBarkMaterial('cedar'),
    cedarSpecs.length
  );
  const cedarCrownInst = new THREE.InstancedMesh(
    cedarCrownGeo,
    getHeroFoliageMaterial('cedar', { color: '#3b583a', deciduous: false }),
    cedarSpecs.length
  );
  cedarTrunkInst.castShadow = true;
  cedarTrunkInst.receiveShadow = true;
  cedarTrunkInst.frustumCulled = false;
  cedarCrownInst.castShadow = true;
  cedarCrownInst.receiveShadow = true;
  cedarCrownInst.frustumCulled = false;
  const cedarDummy = new THREE.Object3D();
  cedarSpecs.forEach(([cx, cz, ch], ci) => {
    const sc = ch / 9.8;
    cedarDummy.position.set(cx, 0.12, cz);
    cedarDummy.rotation.set(0, ci * 1.45 + 0.35, 0);
    cedarDummy.scale.setScalar(sc);
    cedarDummy.updateMatrix();
    cedarTrunkInst.setMatrixAt(ci, cedarDummy.matrix);
    cedarCrownInst.setMatrixAt(ci, cedarDummy.matrix);
  });
  cedarTrunkInst.instanceMatrix.needsUpdate = true;
  cedarCrownInst.instanceMatrix.needsUpdate = true;
  bGroup.add(cedarTrunkInst, cedarCrownInst);

  bGroup.add(swGroup);
  for (const [geos, mat] of [
    [pierGeos, pebbleBrownMat],
    [slabGeos, eyebrowSlabMat],
    [spandrelGeos, creamSpandrelMat],
    [winGeos, winBrightMat],
    [acGeos, acBoxMat],
    [parapetGeos, whiteWallMat],
    [stairGeos, stairGlassMat],
    [curtainFrameGeos, curtainFrameMat],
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
  const roofMat = getCachedSnowRoofMat('#c9cac6', 0.86);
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
  const roofWellMat = getCachedSnowRoofMat('#787d82', 0.88);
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
  const lawnMat = applySeasonalLawn(new THREE.MeshStandardMaterial({ color: '#4f7c42', roughness: 0.94 }));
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
  const shrubMat = getCachedSnowRoofMat('#3e6e36', 0.90, 0.02, { minUp: 0.32, maxUp: 0.74, strength: 0.88 });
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

// 4. 扬子津 007向学楼（商学院）（对照 007.jpg、009_02.jpg、百度 2D/3D 与街景：3F 平屋顶白女儿墙 + 屋顶白色镂空框架 + SSE 临湖 edge8 柱廊/阳台/金字 + 西延退阶裙房 + 无缝截头圆台天窗鼓 + 八角实心墙墩圆环亭）
export function buildYangzijinXiangxue007(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 12.0; // 实景核验：3 层（1F 3.8m + 2F 4.0m + 3F 4.0m）
  const brickMat = makeYzjCleanWall(mats.wallMat, '#823d36', 2.3, 0.30);
  const brickSolidMat = getCachedSolidMat('#823d36', 0.80);
  const roofCapMat = getCachedSnowRoofMat('#3d434a', 0.86);
  const podiumDeckMat = getCachedSnowRoofMat('#3d434a', 0.86);
  const whiteMat = getCachedSolidMat('#e5e4d8', 0.76);
  const plinthMat = getCachedSolidMat('#7a7874', 0.86);
  const railMat = getCachedSolidMat('#dfe2dc', 0.46, 0.28);
  const glassMat = makeYzjGlassMat('#4a7284');
  const skylightMat = new THREE.MeshStandardMaterial({
    color: '#5fa498',
    emissive: '#1e4640',
    emissiveIntensity: 0.24,
    roughness: 0.20,
    metalness: 0.24,
    transparent: true,
    opacity: 0.82,
  });

  const part = createExtrudedPart(ring, null, 0.75, H, { ...mats, wallMat: brickMat, roofCapMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 0.75, 3.0, 0.24, whiteMat));
  for (const fy of [3.85, 7.85, 11.75]) {
    bGroup.add(createPerimeterBand(ring, fy, 0.32, 0.42, whiteMat));
  }
  // 白色平屋顶女儿墙冠带（对照卫星图与街景 yzj13_02：平整深炭灰屋顶，无顶面巨型白网格花架）
  bGroup.add(createPerimeterBand(ring, H, 0.65, 0.46, whiteMat));

  // 1) 主立面 edge 8（42.3m，朝 SSE 临湖方向）：1F 米白柱廊 + 2F/3F 退凹外廊白栏杆阳台 + 屋顶金色“扬州大学商学院”
  const southLakeWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0.4, 0.9, 25);
  if (southLakeWall) {
    const sg = new THREE.Group();
    sg.position.set(southLakeWall.mx, 0, southLakeWall.mz);
    sg.rotation.y = southLakeWall.rotY;
    const span = Math.min(southLakeWall.len - 2.0, 39.0);
    const wGeos = [];
    const rGeos = [];
    for (let u = -span * 0.5; u <= span * 0.5 + 0.1; u += 4.5) {
      pushBox(wGeos, 0.52, 3.85, 0.52, u, 1.925, 1.75);
      pushBox(wGeos, 0.42, 8.1, 0.42, u, 7.85, 1.55);
    }
    // 1F/2F/3F 外挑白檐板与阳台板
    pushBox(wGeos, span + 1.2, 0.36, 2.35, 0, 3.92, 1.05);
    pushBox(wGeos, span + 1.2, 0.32, 2.05, 0, 7.85, 0.95);
    pushBox(wGeos, span + 1.2, 0.42, 1.85, 0, 11.95, 0.85);
    // 2F/3F 白色水平金属阳台栏杆
    for (const fy of [4.1, 8.0]) {
      pushBox(rGeos, span + 0.8, 0.10, 0.10, 0, fy + 1.02, 1.88);
      pushBox(rGeos, span + 0.8, 0.06, 0.06, 0, fy + 0.58, 1.88);
      for (let u = -span * 0.5; u <= span * 0.5 + 0.1; u += 2.25) {
        pushBox(rGeos, 0.06, 0.98, 0.06, u, fy + 0.52, 1.88);
      }
    }
    addMerged(sg, wGeos, whiteMat);
    addMerged(sg, rGeos, railMat, { castShadow: false });
    const recessGlass = new THREE.Mesh(new THREE.BoxGeometry(span - 1.2, 3.4, 0.24), glassMat);
    recessGlass.position.set(0, 1.9, 0.16);
    sg.add(recessGlass);
    // 屋顶女儿墙醒目金色“扬州大学商学院”
    const roofSign = createSignMesh('扬州大学商学院', 'yzj_gold_header', 12.8, 2.1, { transparent: true });
    roofSign.position.set(2.0, H + 1.68, 1.55);
    sg.add(roofSign);
    bGroup.add(sg);
  }

  // 2) 东道路立面 edge 7（41.3m，朝 ENE 道路）：整洁红砖 + 米白竖向楼梯核 + 紧凑 1F 东入口雨棚
  const eastRoadWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0.9, -0.4, 25);
  if (eastRoadWall) {
    const eg = new THREE.Group();
    eg.position.set(eastRoadWall.mx, 0, eastRoadWall.mz);
    eg.rotation.y = eastRoadWall.rotY;
    const stairTower = new THREE.Mesh(new THREE.BoxGeometry(4.4, H + 0.8, 1.6), whiteMat);
    stairTower.position.set(0, (H + 0.8) * 0.5, 0.65);
    stairTower.castShadow = true;
    const stairGlass = new THREE.Mesh(new THREE.BoxGeometry(1.8, H - 1.6, 0.22), glassMat);
    stairGlass.position.set(0, H * 0.5 + 0.6, 1.48);
    eg.add(stairTower, stairGlass);
    bGroup.add(eg);
    addCompactPortico(bGroup, eastRoadWall, {
      width: 8.6, depth: 2.6, canopyY: 4.0, canopyMat: whiteMat, pierMat: whiteMat,
      darkPortalMat, signText: '向 学 楼', signStyle: 'gold_brown_plaque', signW: 4.8, signH: 0.92,
    });
  }

  // 3) 007 西延 1F–2F 退阶柱廊裙房（带窗扇、水平白腰线与幕墙，消除空白灰盒感）
  const podWing = new THREE.Group();
  const podAng = Math.atan2(326 - 314, -168 - (-141.5));
  podWing.position.set(-154.5, 0, 320.0);
  podWing.rotation.y = -podAng;
  const pwWhite = [];
  const pwDeck = [];
  const pwGlass = [];
  pushBox(pwWhite, 28.0, 0.55, 16.4, 2.0, 5.52, 0.0);
  pushBox(pwDeck, 27.2, 0.16, 15.2, 2.0, 5.84, 0.0);
  pushBox(pwWhite, 27.6, 0.85, 0.36, 2.0, 6.26, 7.85);
  pushBox(pwWhite, 27.6, 0.85, 0.36, 2.0, 6.26, -7.85);
  // 北缘 4 级锯齿退阶实墙 bay + 外立面横梁与深青落地窗
  for (let si = 0; si < 4; si += 1) {
    const sx = -8.0 + si * 5.8;
    const depth = 2.0 + si * 1.4;
    const backZ = -8.2 - depth;
    pushBox(pwWhite, 5.4, 5.8, depth, sx, 2.9, -8.2 - depth * 0.5);
    pushBox(pwDeck, 5.0, 0.16, depth - 0.3, sx, 5.84, -8.2 - depth * 0.5);
    pushBox(pwWhite, 5.65, 0.34, 0.32, sx, 5.88, backZ);
    pushBox(pwWhite, 5.55, 0.24, 0.26, sx, 3.35, backZ);
    pushBox(pwGlass, 3.8, 2.1, 0.18, sx, 2.05, backZ - 0.06);
    pushBox(pwGlass, 3.8, 1.65, 0.18, sx, 4.55, backZ - 0.06);
    pushBox(pwWhite, 0.18, 1.7, 0.22, sx, 4.55, backZ - 0.10);
  }
  // 南侧 1F 米白方柱列与退凹幕墙 + 2F 水平腰线与细栏杆
  for (let cu = -10.5; cu <= 13.5; cu += 4.8) {
    pushBox(pwWhite, 0.56, 5.4, 0.56, cu, 2.7, 7.6);
  }
  pushBox(pwGlass, 25.0, 4.9, 0.28, 1.5, 2.65, 5.8);
  pushBox(pwWhite, 25.4, 0.28, 0.36, 1.5, 3.4, 6.0);
  // 西侧衔接八角亭的 2F 标高过渡台（y=3.5m）
  pushBox(pwWhite, 10.0, 0.48, 13.0, -14.0, 3.26, 1.0);
  pushBox(pwDeck, 9.6, 0.16, 12.2, -14.0, 3.55, 1.0);
  addMerged(podWing, pwWhite, whiteMat);
  addMerged(podWing, pwDeck, podiumDeckMat, { castShadow: false });
  addMerged(podWing, pwGlass, glassMat, { castShadow: false });
  bGroup.add(podWing);

  // 4) 无缝衔接 007 西北凹弧的深灰弧翼 + 圆形青绿玻璃采光穹顶（对照 Google 卫星图）
  const skyDrum = new THREE.Group();
  skyDrum.position.set(-141.5, 0, 314.0);
  const drumWall = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 12.2, 5.8, 32), whiteMat);
  drumWall.position.y = 2.9;
  drumWall.castShadow = true;
  drumWall.receiveShadow = true;
  const drumRoof = new THREE.Mesh(new THREE.CylinderGeometry(12.4, 12.3, 0.44, 32), roofCapMat);
  drumRoof.position.y = 5.95;
  const drumCurb = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.3, 0.55, 28), whiteMat);
  drumCurb.position.y = 6.25;
  const skyWinBand = new THREE.Mesh(new THREE.CylinderGeometry(12.28, 12.28, 1.85, 28), glassMat);
  skyWinBand.position.y = 3.85;
  // 舒展圆形青绿玻璃穹顶 + 径向白肋
  const domeGeo = new THREE.SphereGeometry(9.0, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.34);
  domeGeo.scale(1.0, 0.62, 1.0);
  const skyDome = new THREE.Mesh(domeGeo, skylightMat);
  skyDome.position.y = 3.95;
  const ribGeos = [];
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const rg = new THREE.BoxGeometry(0.16, 0.16, 8.6);
    rg.rotateX(0.24);
    rg.translate(0, 7.45, 4.3);
    rg.rotateY(a);
    ribGeos.push(rg);
  }
  addMerged(skyDrum, ribGeos, whiteMat, { castShadow: false });
  skyDrum.add(drumWall, drumRoof, drumCurb, skyWinBand, skyDome);
  bGroup.add(skyDrum);

  // 5) 东平台 3F 八角开放实心墙墩圆环亭（[-168.0, 326.0]，严格对照 009_02.jpg：8 根宽厚斜角白墙墩 + 八角红砖女儿墙 + 通透中心旋梯 + 圆形悬浮白环）
  const pav = new THREE.Group();
  pav.position.set(-168.0, 0, 326.0);
  const octRot = Math.PI / 8;
  const pPlinth = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 8.8, 0.45, 8), getCachedSolidMat('#8e938c', 0.86));
  pPlinth.position.y = 0.225;
  pPlinth.rotation.y = octRot;
  const pSlab2 = new THREE.Mesh(new THREE.CylinderGeometry(8.35, 8.35, 0.36, 8), whiteMat);
  pSlab2.position.y = 3.5; // 与二层高架大平台 3.5m 齐平
  pSlab2.rotation.y = octRot;
  const pSlab3 = new THREE.Mesh(new THREE.CylinderGeometry(8.35, 8.35, 0.36, 8), whiteMat);
  pSlab3.position.y = 7.2;
  pSlab3.rotation.y = octRot;
  // 八角形空心红砖砖纹顶冠女儿墙（中空采光 + 清晰八角砖墙质感，替换原实心光滑圆饼）
  const octWallShape = new THREE.Shape();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + octRot;
    const ox = Math.cos(a) * 8.45;
    const oy = Math.sin(a) * 8.45;
    if (i === 0) octWallShape.moveTo(ox, oy);
    else octWallShape.lineTo(ox, oy);
  }
  octWallShape.closePath();
  const octHole = new THREE.Path();
  for (let i = 7; i >= 0; i -= 1) {
    const a = (i / 8) * Math.PI * 2 + octRot;
    const ix = Math.cos(a) * 7.25;
    const iy = Math.sin(a) * 7.25;
    if (i === 7) octHole.moveTo(ix, iy);
    else octHole.lineTo(ix, iy);
  }
  octHole.closePath();
  octWallShape.holes.push(octHole);
  const octGeo = new THREE.ExtrudeGeometry(octWallShape, { depth: 1.35, bevelEnabled: false });
  octGeo.rotateX(-Math.PI * 0.5);
  const pParapet = new THREE.Mesh(octGeo, brickMat);
  pParapet.position.y = 10.6;
  pParapet.castShadow = true;
  // 短柱托起的悬浮扁平圆形白色混凝土圆环
  const pavHaloShape = new THREE.Shape();
  pavHaloShape.absarc(0, 0, 8.75, 0, Math.PI * 2, false);
  const pavHaloHole = new THREE.Path();
  pavHaloHole.absarc(0, 0, 6.2, 0, Math.PI * 2, true);
  pavHaloShape.holes.push(pavHaloHole);
  const pavHaloGeo = new THREE.ExtrudeGeometry(pavHaloShape, { depth: 0.50, bevelEnabled: false, curveSegments: 36 });
  pavHaloGeo.rotateX(-Math.PI * 0.5);
  const pHalo = new THREE.Mesh(pavHaloGeo, whiteMat);
  pHalo.position.y = 12.55;
  pHalo.castShadow = true;

  // 8 根宽厚实心米白斜角八角墙墩 + 8 根圆环短撑柱
  const pPierGeos = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + octRot;
    pushBox(pPierGeos, 1.55, 10.6, 0.72, Math.sin(a) * 7.65, 5.5, Math.cos(a) * 7.65, 0, a);
    const st = new THREE.CylinderGeometry(0.18, 0.18, 0.75, 8);
    st.translate(Math.sin(a) * 7.4, 12.22, Math.cos(a) * 7.4);
    pPierGeos.push(st);
  }
  addMerged(pav, pPierGeos, whiteMat);

  // 2F/3F 开放阳台水平白金属栏杆
  const pRailGeos = [];
  for (const ry of [4.45, 8.15]) {
    for (let i = 0; i < 8; i += 1) {
      const a1 = (i / 8) * Math.PI * 2 + octRot;
      const a2 = ((i + 1) / 8) * Math.PI * 2 + octRot;
      const mx = (Math.sin(a1) + Math.sin(a2)) * 0.5 * 7.65;
      const mz = (Math.cos(a1) + Math.cos(a2)) * 0.5 * 7.65;
      const am = (a1 + a2) * 0.5;
      pushBox(pRailGeos, 4.4, 0.08, 0.08, mx, ry, mz, 0, am);
      pushBox(pRailGeos, 4.4, 0.06, 0.06, mx, ry - 0.42, mz, 0, am);
    }
  }
  addMerged(pav, pRailGeos, railMat, { castShadow: false });

  // 通透中心螺旋楼梯 + 稳固落座楼板带径向支撑臂的红/青弧形座环（修复漂浮环 Bug）
  const stairShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 10.4, 12), whiteMat);
  stairShaft.position.y = 5.4;
  const treadGeos = [];
  const seatBracketGeos = [];
  for (let ti = 0; ti < 24; ti += 1) {
    const a = (ti / 12) * Math.PI * 2;
    const ty = 0.6 + ti * 0.30;
    pushBox(treadGeos, 1.85, 0.14, 0.48, Math.sin(a) * 1.7, ty, Math.cos(a) * 1.7, 0, a + Math.PI * 0.5);
  }
  for (const sy of [3.5 + 0.18, 7.2 + 0.18]) {
    for (let bi = 0; bi < 4; bi += 1) {
      const a = (bi / 4) * Math.PI * 2;
      pushBox(seatBracketGeos, 0.28, 0.42, 3.0, Math.sin(a) * 2.2, sy + 0.21, Math.cos(a) * 2.2, 0, a);
    }
  }
  addMerged(pav, treadGeos, getCachedSolidMat('#c8cac2', 0.82), { castShadow: false });
  addMerged(pav, seatBracketGeos, whiteMat, { castShadow: false });
  const pSeat2 = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.0, 0.46, 20, 1, true), getCachedSolidMat('#b8443c', 0.78));
  pSeat2.position.y = 3.5 + 0.18 + 0.23;
  const pSeat2Top = new THREE.Mesh(new THREE.RingGeometry(3.45, 4.05, 20), getCachedSolidMat('#b8443c', 0.78));
  pSeat2Top.rotation.x = -Math.PI * 0.5;
  pSeat2Top.position.y = 3.5 + 0.18 + 0.46;
  const pSeat3 = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.0, 0.46, 20, 1, true), getCachedSolidMat('#3b7888', 0.78));
  pSeat3.position.y = 7.2 + 0.18 + 0.23;
  const pSeat3Top = new THREE.Mesh(new THREE.RingGeometry(3.45, 4.05, 20), getCachedSolidMat('#3b7888', 0.78));
  pSeat3Top.rotation.x = -Math.PI * 0.5;
  pSeat3Top.position.y = 7.2 + 0.18 + 0.46;
  const pRoofCap = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.6, 0.36, 8), roofCapMat);
  pRoofCap.position.y = 10.95;
  pRoofCap.rotation.y = octRot;
  pav.add(pPlinth, pSlab2, pSlab3, pRoofCap, pParapet, pHalo, stairShaft, pSeat2, pSeat2Top, pSeat3, pSeat3Top);
  bGroup.add(pav);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, drumWall, pHalo], extraWallMat: brickMat };
}

// 5. 扬子津 008立学楼（信息）（对照高清卫星图与百度街景 yzj20_09/61_01：深炭灰平屋顶 + 暖砖红主墙配米白水平挑板连廊与亲水白柱廊）
export function buildYangzijinLixue008(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 11.8; // 实拍核验：临湖弧形主翼为 3 层
  const brickWall = makeYzjCleanWall(mats.wallMat, '#86423a', 2.3, 0.30);
  const redBrickMat = getCachedSolidMat('#823e38', 0.80);
  const whiteMat = getCachedSolidMat('#e4e4dc', 0.74);
  const railMat = getCachedSolidMat('#dfe2dc', 0.46, 0.28);
  const glassMat = makeYzjGlassMat('#466c7a');
  const stepMat = getCachedSolidMat('#4e504e', 0.86);
  const roofMat = getCachedSnowRoofMat('#3a4048', 0.86);

  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: brickWall, roofCapMat: roofMat, plinthMat: stepMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 0.72, 3.05, 0.22, whiteMat));
  bGroup.add(createPerimeterBand(ring, H - 0.08, 0.72, 0.44, whiteMat));
  bGroup.add(createPerimeterBand(ring, 7.75, 0.34, 0.48, whiteMat));
  bGroup.add(createPerimeterBand(ring, 3.82, 0.38, 0.50, whiteMat));

  // 真实 SW/S 临湖弧形主立面（v[3..13]：1F 米白亲水柱廊 + 2F/3F 暖米白水平挑板阳台与细栏杆）
  const colGeos = [];
  const railGeos = [];
  const stepGeos = [];
  const glassGeos = [];
  const brickAccGeos = [];
  const arcEnd = Math.min(13, ring.length - 1);
  for (let i = 3; i < arcEnd; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 1.5) continue;
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    let nx = dz / segLen;
    let nz = -dx / segLen;
    if ((mx - obb.cx) * nx + (mz - obb.cz) * nz < 0) {
      nx = -nx;
      nz = -nz;
    }
    const rotY = Math.atan2(nx, nz);
    const tx = -nz;
    const tz = nx;

    // 1F 退缩玻璃幕墙 + 1F/2F/3F 外挑白檐板 + 细白圆柱亲水连廊 + 2F/3F 白色阳台横栏杆
    pushBox(glassGeos, segLen + 0.15, 3.5, 0.24, mx + nx * 0.16, 1.95, mz + nz * 0.16, 0, rotY);
    pushBox(colGeos, segLen + 0.45, 0.36, 1.95, mx + nx * 0.92, 3.96, mz + nz * 0.92, 0, rotY);
    pushBox(colGeos, segLen + 0.45, 0.30, 1.65, mx + nx * 0.82, 7.82, mz + nz * 0.82, 0, rotY);
    pushBox(colGeos, segLen + 0.45, 0.36, 1.55, mx + nx * 0.78, 11.72, mz + nz * 0.78, 0, rotY);
    for (const fy of [4.12, 7.98]) {
      pushBox(railGeos, segLen + 0.3, 0.08, 0.08, mx + nx * 1.52, fy + 0.96, mz + nz * 1.52, 0, rotY);
      pushBox(railGeos, segLen + 0.3, 0.06, 0.06, mx + nx * 1.52, fy + 0.52, mz + nz * 1.52, 0, rotY);
    }
    const nCols = Math.max(2, Math.round(segLen / 4.4));
    for (let ci = 0; ci <= nCols; ci += 1) {
      const f = (ci / nCols) - 0.5;
      const cx = mx + tx * (f * segLen) + nx * 1.62;
      const cz = mz + tz * (f * segLen) + nz * 1.62;
      const cg = new THREE.CylinderGeometry(0.24, 0.24, 3.9, 8);
      cg.translate(cx, 1.95, cz);
      colGeos.push(cg);
    }

    // 中南段 i=4..10：4 级深灰花岗岩滨水石阶朝西湖跌落
    if (i >= 4 && i <= 10) {
      for (let si = 0; si < 4; si += 1) {
        const sh = 0.17 * (4 - si);
        const sd = 2.0 + si * 0.48;
        pushBox(stepGeos, segLen + 0.4, sh, 0.46, mx + nx * sd, sh * 0.5, mz + nz * sd, 0, rotY);
      }
    }

    // 中右段 i=5..7：2F–3F 通高双层挑空柱廊中庭（居中粗白方柱 + 高玻璃幕墙）
    if (i >= 5 && i <= 7) {
      pushBox(glassGeos, segLen + 0.1, H - 2.2, 0.30, mx + nx * 0.20, (H - 1.4) * 0.5, mz + nz * 0.20, 0, rotY);
      pushBox(colGeos, i === 6 ? 0.58 : 0.50, H - 0.8, i === 6 ? 0.58 : 0.50, mx + nx * 1.64, (H - 0.8) * 0.5, mz + nz * 1.64, 0, rotY);
    }

    // 西端弧尖 i=11..12：2F 局部凸出红砖体块
    if (i >= 11 && i <= 12) {
      pushBox(brickAccGeos, segLen + 0.2, 3.6, 0.85, mx + nx * 0.38, 5.75, mz + nz * 0.38, 0, rotY);
    }
  }
  addMerged(bGroup, colGeos, whiteMat);
  addMerged(bGroup, railGeos, railMat, { castShadow: false });
  addMerged(bGroup, glassGeos, glassMat, { castShadow: false });
  addMerged(bGroup, stepGeos, stepMat, { castShadow: false });
  if (brickAccGeos.length) addMerged(bGroup, brickAccGeos, redBrickMat);

  // 东北直线背墙（edge 2，92.3m 面向 008/009 庭院）：暖红砖墙带配米白腰线
  const backWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0.9, -0.35, 30);
  if (backWall) {
    const bw = new THREE.Mesh(new THREE.BoxGeometry(backWall.len - 2.0, 2.2, 0.26), redBrickMat);
    bw.position.set(backWall.mx + backWall.nx * 0.14, 1.85, backWall.mz + backWall.nz * 0.14);
    bw.rotation.y = backWall.rotY;
    bGroup.add(bw);
  }
  void darkPortalMat;

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: brickWall };
}

// 6. 扬子津 009笃学楼（商学院）（严格对照 009_01.jpg、40_商学院_360.jpg、百度 2D/3D 与街景：
//    修复阳台/角垛叠压与屋面悬挑；连接颈改 3F 通透米白柱廊框；增北广场大台阶与镂空门洞景墙；
//    连续 2F 浅灰格纹大平台 + 2 处真实下沉竹林采光井 + 木质花箱坐凳 + 双座跨湖古典米白柱廊桥 + 32m 阶梯种植台大台阶）
export function buildYangzijinDuxue009(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const H = 18.0; // 含架空底层共 5 层（平台上 4 层）
  const deckY = 3.5; // 统一二层架空大平台与八角亭标高 3.5m
  const brickMat = makeYzjCleanWall(mats.wallMat, '#783834', 2.3, 0.28);
  const brickSolidMat = getCachedSolidMat('#783834', 0.80);
  const whiteMat = getCachedSolidMat('#e5e4d8', 0.74);
  const drumWhiteMat = getCachedSolidMat('#dde0da', 0.76);
  const metalRoofMat = getCachedSnowRoofMat('#8f5440', 0.74, 0.12);
  const plinthMat = getCachedSolidMat('#6e7270', 0.84);
  const deckTileMat = getCachedSnowRoofMat('#bcbab2', 0.88);
  const deckGridMat = getCachedSolidMat('#cabaa0', 0.88);
  const northBrickPlazaMat = getCachedSolidMat('#9e6858', 0.88);
  const railMat = getCachedSolidMat('#424648', 0.52, 0.42);
  const woodPlanterMat = getCachedSolidMat('#7a4836', 0.84);
  const bambooStemMat = getCachedSolidMat('#4e7d3c', 0.88);
  const bambooLeafDarkMat = getCachedSnowRoofMat('#3a6d2e', 0.90, 0.02, { minUp: 0.30, maxUp: 0.74, strength: 0.88 });
  const bambooLeafLightMat = getCachedSnowRoofMat('#4c823b', 0.90, 0.02, { minUp: 0.30, maxUp: 0.74, strength: 0.88 });
  const shrubGoldMat = getCachedSnowRoofMat('#6e8c32', 0.90, 0.02, { minUp: 0.30, maxUp: 0.74, strength: 0.88 });
  const shrubPhotiniaMat = getCachedSnowRoofMat('#7e3a38', 0.90, 0.02, { minUp: 0.30, maxUp: 0.74, strength: 0.88 });
  const glassMat = makeYzjGlassMat('#4a7284');
  const recessWinMat = new THREE.MeshStandardMaterial({
    color: '#1b2932',
    emissive: '#0c1820',
    emissiveIntensity: 0.20,
    roughness: 0.26,
    metalness: 0.35,
  });
  void roofPbr;
  void obb;

  const mainRing = ring.length >= 26 ? [...ring.slice(0, 10), ...ring.slice(22)] : ring;
  const part = createExtrudedPart(mainRing, null, 0.8, H, { ...mats, wallMat: brickMat, roofCapMat: metalRoofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);

  // 对齐 mainRing 前沿（edge 8–9，约 -25.69°）
  const p1 = mainRing.length >= 10 ? mainRing[8] : [0, 0];
  const p2 = mainRing.length >= 10 ? mainRing[9] : [1, 0];
  const ang = Math.atan2(p1[1] - p2[1], p1[0] - p2[0]);
  const cosN = Math.cos(-ang);
  const sinN = Math.sin(-ang);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const [x, z] of mainRing) {
    const u = x * cosN - z * sinN;
    const v = x * sinN + z * cosN;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const u0 = (minU + maxU) * 0.5;
  const v0 = (minV + maxV) * 0.5;
  const cosB = Math.cos(ang);
  const sinB = Math.sin(ang);
  const mainWrap = new THREE.Group();
  mainWrap.position.set(u0 * cosB - v0 * sinB, 0, u0 * sinB + v0 * cosB);
  mainWrap.rotation.y = -ang;
  bGroup.add(mainWrap);

  const highlightMeshes = [part.bodyMesh];

  // === 1) 主立面：5 开间浅灰白框格 + 2 开间深酒红褐砖 + 不穿模东阳台 + 内缩角垛 ===
  const whiteZone = new THREE.Mesh(new THREE.BoxGeometry(24.4, 14.3, 0.36), drumWhiteMat);
  whiteZone.position.set(-3.0, deckY + 7.15, 9.95);
  whiteZone.receiveShadow = true;
  mainWrap.add(whiteZone);
  highlightMeshes.push(whiteZone);
  const gridGeos = [];
  const winGridGeos = [];
  for (const pu of [-15.0, -10.2, -5.4, -0.6, 4.2, 9.0]) {
    pushBox(gridGeos, 0.62, 14.4, 0.46, pu, deckY + 7.2, 10.18);
  }
  for (const py of [deckY + 0.1, 6.95, 10.55, 14.15, 17.75]) {
    pushBox(gridGeos, 24.6, 0.46, 0.44, -3.0, py, 10.18);
  }
  const bayCenters = [-12.6, -7.8, -3.0, 1.8, 6.6];
  const rowYs = [5.25, 8.75, 12.35, 15.9];
  for (let ri = 0; ri < rowYs.length; ri += 1) {
    for (let bi = 0; bi < bayCenters.length; bi += 1) {
      if (ri === 0 && bi >= 3) continue;
      pushBox(winGridGeos, 3.6, 2.08, 0.16, bayCenters[bi], rowYs[ri], 10.16);
      pushBox(gridGeos, 0.22, 2.10, 0.22, bayCenters[bi], rowYs[ri], 10.22);
      pushBox(gridGeos, 3.65, 0.16, 0.22, bayCenters[bi], rowYs[ri] + 0.36, 10.22);
      pushBox(gridGeos, 3.8, 0.16, 0.26, bayCenters[bi], rowYs[ri] - 1.08, 10.25);
    }
  }
  // 修复东侧平台层外挑白阳台（u ∈ [9.4, 17.55]，严禁侵入 cornerPier [17.68, 19.62]）
  pushBox(gridGeos, 8.15, 0.30, 1.45, 13.475, deckY + 0.15, 10.62);
  pushBox(gridGeos, 8.15, 1.02, 0.22, 13.475, deckY + 0.78, 11.25);
  pushBox(gridGeos, 0.22, 1.02, 1.45, 9.51, deckY + 0.78, 10.62);
  pushBox(gridGeos, 0.22, 1.02, 1.45, 17.44, deckY + 0.78, 10.62);
  for (const au of [11.8, 15.6]) {
    for (const ay of [7.9, 11.5, 15.1]) {
      pushBox(gridGeos, 0.75, 0.52, 0.32, au, ay, 10.08);
    }
  }
  addMerged(mainWrap, gridGeos, whiteMat, { castShadow: false });
  addMerged(mainWrap, winGridGeos, glassMat, { castShadow: false });

  const railGeos = [];
  pushBox(railGeos, 8.15, 0.09, 0.09, 13.475, deckY + 1.36, 11.25);

  const entryGlass = new THREE.Mesh(new THREE.BoxGeometry(8.4, 3.1, 0.24), glassMat);
  entryGlass.position.set(4.2, deckY + 1.55, 10.16);
  mainWrap.add(entryGlass);
  const entryMullionGeos = [];
  for (const mu of [1.4, 4.2, 7.0]) {
    pushBox(entryMullionGeos, 0.14, 3.1, 0.28, mu, deckY + 1.55, 10.18);
  }
  addMerged(mainWrap, entryMullionGeos, whiteMat, { castShadow: false });
  const centerPlaque = createSignMesh('扬州大学 教育中心', 'dorm_blue_plaque', 9.2, 1.22, { transparent: false });
  centerPlaque.position.set(4.2, deckY + 3.45, 10.46);
  mainWrap.add(centerPlaque);

  // 修复最东端无窗深红砖角垛（u = 18.65, w = 1.94 -> [17.68, 19.62]，严格位于 v[8] u=19.72 内侧）
  const cornerPier = new THREE.Mesh(new THREE.BoxGeometry(1.94, 14.5, 0.50), brickSolidMat);
  cornerPier.position.set(18.65, deckY + 7.25, 10.06);
  mainWrap.add(cornerPier);
  const vSign = createSignMesh('笃学楼', 'transparent_gold_vert', 1.40, 5.8, { transparent: true });
  vSign.position.set(18.68, 12.6, 10.36);
  mainWrap.add(vSign);

  // 009 东北山墙（对照百度全景：暖砖红端墙 + 北侧 2F/3F/4F 白色悬挑开放阳台与银灰细栏杆 + 简洁白平檐，移除错误竖向玻璃条）
  const eastGableTilt = Math.atan2(0.9, 12.1);
  const eastBalGroup = new THREE.Group();
  eastBalGroup.position.set(27.32, 0, -2.6);
  eastBalGroup.rotation.y = eastGableTilt;
  const ebWhite = [];
  const ebRail = [];
  pushBox(ebWhite, 0.36, 14.2, 6.2, -0.05, deckY + 7.1, 0);
  for (const by of [deckY + 0.1, 7.2, 10.8, 14.4, 17.85]) {
    pushBox(ebWhite, 1.45, 0.28, 4.6, 0.55, by, -0.4);
  }
  for (const by of [7.2, 10.8, 14.4]) {
    pushBox(ebRail, 0.08, 0.08, 4.5, 1.18, by + 0.96, -0.4);
    pushBox(ebRail, 1.20, 0.08, 0.08, 0.58, by + 0.96, -2.65);
    pushBox(ebRail, 1.20, 0.08, 0.08, 0.58, by + 0.96, 1.85);
    for (let bz = -2.4; bz <= 1.7; bz += 0.85) {
      pushBox(ebRail, 0.06, 0.88, 0.06, 1.18, by + 0.52, bz);
    }
  }
  addMerged(eastBalGroup, ebWhite, whiteMat);
  addMerged(eastBalGroup, ebRail, railMat, { castShadow: false });
  mainWrap.add(eastBalGroup);

  // 009 北立面精修（紧贴真实 mainRing 北墙面 v=-7.55，彻底消除悬浮横条；东段暖砖红 + 中西段浅白框架窗墙）
  const northWhiteZone = new THREE.Mesh(new THREE.BoxGeometry(22.6, 14.2, 0.32), drumWhiteMat);
  northWhiteZone.position.set(1.0, deckY + 7.1, -7.62);
  northWhiteZone.receiveShadow = true;
  mainWrap.add(northWhiteZone);
  const nGridGeos = [];
  const nWinGeos = [];
  for (let pu = -10.0; pu <= 12.2; pu += 4.4) {
    pushBox(nGridGeos, 0.50, 14.2, 0.38, pu, deckY + 7.1, -7.76);
  }
  for (const py of [deckY + 0.1, 7.0, 10.6, 14.2, 17.75]) {
    pushBox(nGridGeos, 23.0, 0.36, 0.38, 1.0, py, -7.76);
  }
  for (const ry of [5.25, 8.8, 12.4, 16.0]) {
    for (let bu = -7.8; bu <= 10.0; bu += 4.4) {
      pushBox(nWinGeos, 3.2, 2.05, 0.14, bu, ry, -7.82);
    }
  }
  // 东段红砖北墙面（v=-7.70）贴墙窗框线脚（与实体墙零缝隙）
  for (const py of [7.0, 10.6, 14.2]) {
    pushBox(nGridGeos, 12.2, 0.28, 0.22, 18.4, py, -7.76);
  }
  addMerged(mainWrap, nGridGeos, whiteMat, { castShadow: false });
  addMerged(mainWrap, nWinGeos, glassMat, { castShadow: false });

  // === 2) 低坡度内退微拱金属顶 + 沿 mainRing 真实外轮廓紧贴生成白色屋顶女儿墙压顶（零悬空、东北山墙顶面齐平利落） ===
  const archHalfW = 6.8;
  const archH = 0.95;
  const archShape = new THREE.Shape();
  archShape.moveTo(-archHalfW, 0);
  archShape.quadraticCurveTo(0, archH * 2, archHalfW, 0);
  archShape.lineTo(-archHalfW, 0);
  archShape.closePath();
  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 31.0, bevelEnabled: false, curveSegments: 16 });
  archGeo.translate(0, 0, -15.5);
  archGeo.rotateY(Math.PI * 0.5);
  const camberRoof = new THREE.Mesh(archGeo, metalRoofMat);
  camberRoof.position.set(7.2, H + 0.08, 0.6);
  camberRoof.castShadow = true;
  camberRoof.receiveShadow = true;
  mainWrap.add(camberRoof);
  highlightMeshes.push(camberRoof);

  bGroup.add(createPerimeterBand(mainRing, H - 0.04, 0.72, 0.32, whiteMat));

  const westFlatRoof = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.32, 16.8), deckTileMat);
  westFlatRoof.position.set(-18.2, H + 0.14, -0.4);
  westFlatRoof.receiveShadow = true;
  mainWrap.add(westFlatRoof);

  // === 3) 电梯/楼梯间核心筒方塔 ===
  addUvBox(mainWrap, -18.0, 6.2, 9.2, 10.6, 11.2, 10.2, whiteMat, deckTileMat, plinthMat, highlightMeshes);
  const slitGeos = [];
  for (const su of [-20.4, -18.0, -15.6]) {
    pushBox(slitGeos, 0.65, 8.6, 0.24, su, 16.2, 11.54);
  }
  addMerged(mainWrap, slitGeos, glassMat, { castShadow: false });

  // === 4) 替换封闭连接颈 -> 3F 全通透米白混凝土框架柱廊（对照 step_225_shot_2：3 开间 × 3 层大矩形空洞） ===
  const neckGeos = [];
  for (const nu of [-22.1, -18.3, -14.5]) {
    for (const nv of [11.0, 14.8, 18.6]) {
      pushBox(neckGeos, 0.62, 11.4, 0.62, nu, 5.7, nv);
    }
  }
  for (const ny of [3.5, 7.3, 11.15]) {
    pushBox(neckGeos, 8.4, 0.52, 8.4, -18.3, ny, 14.8);
  }
  addMerged(mainWrap, neckGeos, whiteMat);

  // === 5) 精修南圆形报告厅（缩小中层退台 r=9.5->8.2、去除外露突兀栏杆圈、西侧补高大竖向长窗） ===
  const rx = -18.6;
  const rz = 27.6;
  const rotunda = new THREE.Group();
  rotunda.position.set(rx, 0, rz);
  const lowerBrick = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 5.5, 36), brickSolidMat);
  lowerBrick.position.y = 2.75;
  lowerBrick.castShadow = true;
  const lowerWhite = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 9.6, 4.3, 36), drumWhiteMat);
  lowerWhite.position.y = 7.65;
  lowerWhite.castShadow = true;
  const lowerCornice = new THREE.Mesh(new THREE.CylinderGeometry(9.9, 9.8, 0.40, 36), whiteMat);
  lowerCornice.position.y = 10.0;
  const punchWinGeos = [];
  const punchFrameGeos = [];
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const isWest = Math.sin(a) < -0.25;
    if (isWest) {
      // 西侧高大米白竖框长窗（对照 step_225_shot_1/2）
      pushBox(punchFrameGeos, 2.15, 5.6, 0.24, Math.sin(a) * 9.56, 7.2, Math.cos(a) * 9.56, 0, a);
      pushBox(punchWinGeos, 1.72, 5.1, 0.30, Math.sin(a) * 9.58, 7.2, Math.cos(a) * 9.58, 0, a);
    } else {
      pushBox(punchFrameGeos, 2.22, 1.98, 0.20, Math.sin(a) * 9.56, 7.65, Math.cos(a) * 9.56, 0, a);
      pushBox(punchWinGeos, 1.82, 1.62, 0.28, Math.sin(a) * 9.58, 7.65, Math.cos(a) * 9.58, 0, a);
    }
  }
  addMerged(rotunda, punchFrameGeos, whiteMat, { castShadow: false });
  addMerged(rotunda, punchWinGeos, recessWinMat, { castShadow: false });
  // 收敛退台（9.5 -> 8.2m，去除 20 柱外露护栏圈）
  const upperPlinth = new THREE.Mesh(new THREE.CylinderGeometry(8.4, 8.4, 0.6, 36), whiteMat);
  upperPlinth.position.y = 10.3;
  const upperBrick = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.2, 2.8, 36), brickSolidMat);
  upperBrick.position.y = 12.0;
  upperBrick.castShadow = true;
  const upperCornice = new THREE.Mesh(new THREE.CylinderGeometry(8.55, 8.45, 0.56, 36), whiteMat);
  upperCornice.position.y = 13.7;
  const colGeos = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const cg = new THREE.CylinderGeometry(0.22, 0.22, 3.0, 10);
    cg.translate(Math.sin(a) * 7.9, 15.4, Math.cos(a) * 7.9);
    colGeos.push(cg);
  }
  addMerged(rotunda, colGeos, whiteMat);
  const haloShape = new THREE.Shape();
  haloShape.absarc(0, 0, 8.85, 0, Math.PI * 2, false);
  const haloHole = new THREE.Path();
  haloHole.absarc(0, 0, 6.75, 0, Math.PI * 2, true);
  haloShape.holes.push(haloHole);
  const haloGeo = new THREE.ExtrudeGeometry(haloShape, { depth: 0.52, bevelEnabled: false, curveSegments: 36 });
  haloGeo.rotateX(-Math.PI * 0.5);
  const ringCap = new THREE.Mesh(haloGeo, whiteMat);
  ringCap.position.y = 16.9;
  ringCap.castShadow = true;
  ringCap.receiveShadow = true;
  rotunda.add(lowerBrick, lowerWhite, lowerCornice, upperPlinth, upperBrick, upperCornice, ringCap);
  mainWrap.add(rotunda);
  highlightMeshes.push(lowerWhite, ringCap);

  // === 6) 009 东北角精确多边形红砖大广场 + 东延 2F 大片开阔红褐露台（大台阶直通露台无遮挡楼体，绕东山墙连通南侧 2F 主廊）+ 东缘白色镂空景墙 ===
  const plazaPoly = [
    [14.0, -8.0],
    [40.5, -8.0],
    [45.0, -21.0],
    [35.0, -47.0],
    [23.5, -59.0],
    [10.0, -58.0],
    [8.0, -28.0],
  ];
  const plazaShape = new THREE.Shape();
  plazaPoly.forEach(([pu, pv], idx) => {
    if (idx === 0) plazaShape.moveTo(pu, -pv);
    else plazaShape.lineTo(pu, -pv);
  });
  plazaShape.closePath();
  const npPadGeo = new THREE.ExtrudeGeometry(plazaShape, { depth: 0.08, bevelEnabled: false });
  npPadGeo.rotateX(-Math.PI * 0.5);
  const npPad = new THREE.Mesh(npPadGeo, northBrickPlazaMat);
  npPad.position.y = 0.03;
  npPad.receiveShadow = true;
  mainWrap.add(npPad);

  const nStepGeos = [];
  const nStepNoseGeos = [];
  const nWhiteGeos = [];
  const nRailGeos = [];

  // 009 东山墙外侧大台阶（u∈[27.5, 37.5]，位于楼体东端以外；朝 NNE -v 敞开，拾级而上直抵大片开阔 2F 露台，台阶顶后无建筑楼体遮挡）
  const stairU0 = 27.5;
  const stairU1 = 37.5;
  const stairW = stairU1 - stairU0;
  const stairUC = (stairU0 + stairU1) * 0.5;
  const nStepsCount = 14;
  const stairRunV = 9.2;
  const stepDv = stairRunV / nStepsCount;
  for (let si = 0; si < nStepsCount; si += 1) {
    const sh = deckY * ((nStepsCount - si) / nStepsCount);
    const sv = -8.0 - (si + 0.5) * stepDv;
    pushBox(nStepGeos, stairW, sh, stepDv + 0.04, stairUC, sh * 0.5, sv);
    pushBox(nStepNoseGeos, stairW + 0.04, 0.07, 0.10, stairUC, sh + 0.01, sv - stepDv * 0.44);
  }
  // 紧贴 009 东北转角（u=27.32）的西侧单道连续斜坡白护墙 + 东侧矮斜坡缘石（衔接白色景墙）
  const cheekShape = new THREE.Shape();
  cheekShape.moveTo(8.0, 0);
  cheekShape.lineTo(17.4, 0);
  cheekShape.lineTo(17.4, 0.95);
  cheekShape.lineTo(8.0, deckY + 1.02);
  cheekShape.closePath();
  const cheekGeoW = new THREE.ExtrudeGeometry(cheekShape, { depth: 0.36, bevelEnabled: false });
  cheekGeoW.rotateY(Math.PI * 0.5);
  cheekGeoW.translate(stairU0 - 0.34, 0, 0);
  nWhiteGeos.push(cheekGeoW);
  const cheekGeoE = new THREE.ExtrudeGeometry(cheekShape, { depth: 0.34, bevelEnabled: false });
  cheekGeoE.rotateY(Math.PI * 0.5);
  cheekGeoE.translate(stairU1, 0, 0);
  nWhiteGeos.push(cheekGeoE);

  // 2F 大片开阔露台下方的 1F 封闭玻璃展厅/架空大厅（u∈[27.5, 37.6], v∈[-7.8, 12.0], y=0..3.4m）
  pushBox(nWhiteGeos, 0.52, deckY, 0.52, 37.6, deckY * 0.5, -7.6);
  pushBox(nWhiteGeos, 0.52, deckY, 0.52, 37.6, deckY * 0.5, 2.2);
  pushBox(nWhiteGeos, 0.52, deckY, 0.52, 37.6, deckY * 0.5, 11.8);
  pushBox(nWhiteGeos, 0.52, deckY, 0.52, 37.6, deckY * 0.5, 17.2);
  const neLobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.2, 18.8), glassMat);
  neLobbyGlass.position.set(32.5, 1.65, 2.0);
  mainWrap.add(neLobbyGlass);

  // 2F 露台东缘标志性白色巨型镂空门洞景墙（立于露台东缘 u=37.8，面向东偏南 +u 广场，右侧开高大竖矩形窗洞俯瞰露台与阶顶）
  pushBox(nWhiteGeos, 0.92, 8.8, 4.4, 37.8, 4.4, -0.4);   // 左侧（南侧）宽厚白色实墙面 (v: -2.6..+1.8)
  pushBox(nWhiteGeos, 0.92, 8.8, 1.6, 37.8, 4.4, -7.4);   // 右侧（北侧）白色门框立柱 (v: -8.2..-6.6)
  pushBox(nWhiteGeos, 0.92, 1.6, 10.0, 37.8, 8.0, -3.2);  // 顶部宽厚白色横梁 (v: -8.2..+1.8)
  pushBox(nWhiteGeos, 0.92, 3.8, 4.0, 37.8, 1.9, -4.6);   // 右侧大窗洞下方底座实墙

  // 2F 大片开阔露台东缘（v=+1.8..+17.5）与南缘（u=15.0..38.0）连续白色金属栏杆
  pushBox(nRailGeos, 0.08, 0.08, 15.6, 37.9, deckY + 1.05, 9.6);
  pushBox(nRailGeos, 0.06, 0.06, 15.6, 37.9, deckY + 0.62, 9.6);
  for (let rv = 2.2; rv <= 17.4; rv += 1.5) {
    pushBox(nRailGeos, 0.06, 0.95, 0.06, 37.9, deckY + 0.56, rv);
  }
  pushBox(nRailGeos, 22.8, 0.08, 0.08, 26.5, deckY + 1.05, 17.4);
  pushBox(nRailGeos, 22.8, 0.06, 0.06, 26.5, deckY + 0.62, 17.4);

  addMerged(mainWrap, nStepGeos, deckTileMat, { castShadow: false });
  addMerged(mainWrap, nStepNoseGeos, plinthMat, { castShadow: false });
  addMerged(mainWrap, nWhiteGeos, whiteMat);
  addMerged(mainWrap, nRailGeos, railMat, { castShadow: false });

  // === 7) 红褐色陶土砖 T/十字形二层架空主廊 + 东延大片 2F 露台（直连东北大台阶）+ 垂直西连 008 + 东接 007 八角亭 ===
  const terracottaDeckMat = getCachedSnowRoofMat('#9a5646', 0.86);
  const darkPodiumRoofMat = getCachedSnowRoofMat('#3c4249', 0.86);
  const podWhite = [];
  const podDeck = [];
  const podDarkRoof = [];
  const podRail = [];
  const addDeckStrip = (umin, umax, vmin, vmax) => {
    const w = umax - umin;
    const d = vmax - vmin;
    const cu = (umin + umax) * 0.5;
    const cv = (vmin + vmax) * 0.5;
    pushBox(podWhite, w, 0.46, d, cu, deckY - 0.30, cv);
    pushBox(podDeck, w - 0.24, 0.16, d - 0.24, cu, deckY - 0.02, cv);
  };
  // 009 正门二层平台带 + 东侧大片开阔 2F 露台（u∈[27.3,38.0], v∈[-8.0,17.5]，与东北大台阶顶无缝衔接）+ 中轴南北主廊
  addDeckStrip(-24.0, 27.3, 9.6, 17.5);
  addDeckStrip(27.3, 38.0, -8.0, 17.5);
  addDeckStrip(2.0, 15.0, 17.5, 83.2);
  // 东延平接 007 八角圆环亭（local u=53.8, v=83.2）
  addDeckStrip(15.0, 53.8, 68.5, 83.2);
  // 西延垂直连廊直抵 008立学楼 东侧直立面中下部（local u=-70.5, v∈[67.5,76.8]）
  addDeckStrip(-70.5, 2.0, 67.5, 76.8);
  // 绕 009 圆塔南/东侧 L 形细廊（围合 008-009 落地绿化庭院）
  addDeckStrip(-20.8, -15.6, 36.2, 67.5);
  addDeckStrip(-15.6, 2.0, 42.5, 47.6);
  // 主廊西侧深炭灰平屋顶 1F 裙房翼（卫星图红褐主廊左侧暗灰矩形屋顶体量）
  pushBox(podWhite, 13.8, 3.85, 19.6, -5.0, 1.925, 57.5);
  pushBox(podDarkRoof, 13.2, 0.18, 19.0, -5.0, 3.94, 57.5);
  pushBox(podWhite, 13.8, 0.42, 0.30, -5.0, 4.10, 47.85);
  pushBox(podWhite, 13.8, 0.42, 0.30, -5.0, 4.10, 67.15);
  pushBox(podWhite, 0.30, 0.42, 19.6, -11.75, 4.10, 57.5);

  // 平台支撑米白方柱（0.62×0.62m）
  for (const cu of [2.6, 14.4]) {
    for (const cv of [24.0, 36.0, 48.0, 60.0, 72.0, 82.0]) {
      pushBox(podWhite, 0.62, deckY - 0.35, 0.62, cu, (deckY - 0.35) * 0.5, cv);
    }
  }
  for (const cu of [-62.0, -50.0, -38.0, -26.0, -14.0]) {
    for (const cv of [68.2, 76.0]) {
      pushBox(podWhite, 0.58, deckY - 0.35, 0.58, cu, (deckY - 0.35) * 0.5, cv);
    }
  }
  for (const cu of [24.0, 34.0, 44.0]) {
    for (const cv of [69.2, 82.4]) {
      pushBox(podWhite, 0.62, deckY - 0.35, 0.62, cu, (deckY - 0.35) * 0.5, cv);
    }
  }
  for (const cv of [44.0, 54.0, 62.0]) {
    pushBox(podWhite, 0.50, deckY - 0.35, 0.50, -18.2, (deckY - 0.35) * 0.5, cv);
  }

  // 平台外缘米白实体矮女儿墙 + 深灰扶手
  const addSolidParapet = (x1, z1, x2, z2) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) return;
    const ry = Math.atan2(dx, dz);
    pushBox(podWhite, 0.28, 0.88, len, (x1 + x2) * 0.5, deckY + 0.48, (z1 + z2) * 0.5, 0, ry);
    pushBox(podRail, 0.32, 0.12, len, (x1 + x2) * 0.5, deckY + 0.96, (z1 + z2) * 0.5, 0, ry);
  };
  addSolidParapet(15.0, 17.5, 15.0, 68.5);
  addSolidParapet(2.0, 17.5, 2.0, 42.5);
  addSolidParapet(2.0, 47.6, 2.0, 67.5);
  addSolidParapet(15.0, 68.5, 49.0, 68.5);
  addSolidParapet(22.0, 83.2, 49.0, 83.2);
  addSolidParapet(-70.0, 67.5, -20.8, 67.5);
  addSolidParapet(-15.6, 67.5, 2.0, 67.5);
  addSolidParapet(-70.0, 76.8, -2.5, 76.8);
  addSolidParapet(-20.8, 36.2, -20.8, 67.5);
  addSolidParapet(-15.6, 47.6, -15.6, 67.5);

  // 008 与 009 围合落地绿化庭院（内设碎石步径、灌木绿丛与乔木点缀）
  const cPath = new THREE.Mesh(new THREE.BoxGeometry(28.0, 0.08, 3.2), deckTileMat);
  cPath.position.set(-44.0, 0.06, 52.0);
  cPath.receiveShadow = true;
  mainWrap.add(cPath);
  const courtTrees = [[-54, 42], [-44, 35], [-35, 43], [-54, 53], [-42, 54]];
  const blCourtTrunk = getBlenderTreeFullTrunkSync('tree_broadleaf_a');
  const blCourt = getBlenderTreePartsSync('tree_broadleaf_a');
  const useBlCourt = Boolean(blCourtTrunk && blCourt?.crownGeo);
  const courtTrunkGeo = useBlCourt
    ? blCourtTrunk
    : buildBranchTrunkGeometry({ trunkH: 3.1, trunkR: 0.22, baseY: 0, branches: 5, branchStartY: 2.2, branchLen: 1.4, seed: 909 });
  const courtCrownGeo = useBlCourt ? blCourt.crownGeo : buildBroadleafCanopyCardsGeo(910);
  const courtTrunkInst = new THREE.InstancedMesh(
    courtTrunkGeo,
    useBlCourt ? getBarkMaterial('platanus', null, { vertexColors: true }) : getBarkMaterial('platanus'),
    courtTrees.length
  );
  const courtCrownInst = new THREE.InstancedMesh(courtCrownGeo, getHeroFoliageMaterial('broadleaf', { color: '#547840', deciduous: true }), courtTrees.length);
  courtTrunkInst.castShadow = true;
  courtTrunkInst.frustumCulled = false;
  courtCrownInst.castShadow = true;
  courtCrownInst.receiveShadow = true;
  courtCrownInst.frustumCulled = false;
  const courtDummy = new THREE.Object3D();
  courtTrees.forEach(([tx, tz], ti) => {
    const th = 5.4 + (ti % 3) * 1.1;
    const sc = th / 7.0;
    courtDummy.position.set(tx, 0, tz);
    courtDummy.rotation.set(0, 0, 0);
    courtDummy.scale.setScalar(sc);
    courtDummy.updateMatrix();
    courtTrunkInst.setMatrixAt(ti, courtDummy.matrix);
    courtCrownInst.setMatrixAt(ti, courtDummy.matrix);
  });
  courtTrunkInst.instanceMatrix.needsUpdate = true;
  courtCrownInst.instanceMatrix.needsUpdate = true;
  mainWrap.add(courtTrunkInst, courtCrownInst);

  // 4 组红棕木质花箱坐凳
  const planterGeos = [];
  const shrubRedGeos = [];
  const shrubGreenGeos = [];
  for (const [pu, pv] of [[4.2, 26.0], [12.8, 44.0], [12.8, 62.0], [32.0, 75.5]]) {
    pushBox(planterGeos, 2.0, 0.52, 2.0, pu, deckY + 0.32, pv);
    const bush = new THREE.IcosahedronGeometry(0.56, 0);
    bush.scale(1.18, 0.72, 1.08);
    bush.translate(pu, deckY + 0.84, pv);
    shrubRedGeos.push(bush);
  }
  addMerged(mainWrap, podWhite, whiteMat);
  addMerged(mainWrap, podDeck, terracottaDeckMat, { castShadow: false });
  addMerged(mainWrap, podDarkRoof, darkPodiumRoofMat, { castShadow: false });
  addMerged(mainWrap, podRail, railMat, { castShadow: false });
  addMerged(mainWrap, railGeos, railMat, { castShadow: false });
  addMerged(mainWrap, planterGeos, woodPlanterMat);
  addMerged(mainWrap, shrubRedGeos, shrubPhotiniaMat, { castShadow: false });
  addMerged(mainWrap, shrubGreenGeos, shrubGoldMat, { castShadow: false });

  // === 8) 南向迎宾宽大石阶（local u=8.5, v=83.2->98.8，直对旗杆岛与西南环岛；清晰踏面线条 + 双侧低矮阶梯绿篱带） ===
  const gStepGeos = [];
  const gStepNosingGeos = [];
  const planterWallGeos = [];
  const planterShrubGeos = [];
  const stepCenterU = 8.5;
  const stepStartV = 83.2;
  const stepRun = 15.2;
  const stepN = 14;
  const stepDepth = stepRun / stepN;
  for (let si = 0; si < stepN; si += 1) {
    const sh = deckY * ((stepN - si) / stepN);
    const sv = stepStartV + (si + 0.5) * stepDepth;
    pushBox(gStepGeos, 20.4, sh, stepDepth + 0.04, stepCenterU, sh * 0.5, sv);
    // 每级前缘深灰踢面/防滑条，确保中高视角下阶梯层次分明
    pushBox(gStepNosingGeos, 20.42, 0.08, 0.14, stepCenterU, sh + 0.01, stepStartV + (si + 1) * stepDepth - 0.05);
  }
  // 台阶底部窄幅浅灰石板集散带（不侵入停车位与车行道）
  pushBox(gStepGeos, 25.0, 0.10, 2.4, stepCenterU, 0.05, stepStartV + stepRun + 1.2);
  // 两侧简洁低矮阶梯式种植坛与深绿修剪灌木带
  for (const side of [-1, 1]) {
    const px = stepCenterU + side * 11.8;
    for (let ti = 0; ti < 4; ti += 1) {
      const th = Math.max(0.45, deckY * (1 - ti / 4) * 0.85);
      const tv = stepStartV + (ti + 0.5) * (stepRun / 4);
      pushBox(planterWallGeos, 2.8, th, stepRun / 4 + 0.04, px, th * 0.5, tv);
      const bush = new THREE.IcosahedronGeometry(0.95, 0);
      bush.scale(1.15, 0.48, 1.55);
      bush.translate(px, th + 0.24, tv);
      planterShrubGeos.push(bush);
    }
  }
  addMerged(mainWrap, gStepGeos, deckTileMat, { castShadow: false });
  addMerged(mainWrap, gStepNosingGeos, plinthMat, { castShadow: false });
  addMerged(mainWrap, planterWallGeos, whiteMat);
  addMerged(mainWrap, planterShrubGeos, bambooLeafDarkMat, { castShadow: false });

  // === 9) 朗月湖双侧白色弧形涉水开放式柱廊景墙（全柱落水不侵岸、东廊朝东北外凸弧线，严格对照 Google 卫星图与百度街景） ===
  const skyGroup = new THREE.Group();
  const colWhite = [];
  const colCoping = [];
  const colBase = [];
  const addCurvedWaterColonnade = (ctrlPts, pierCount = 10) => {
    const curve = new THREE.CatmullRomCurve3(ctrlPts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const pts = curve.getPoints(pierCount);
    const lintelY = 4.15;
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i];
      const tan = curve.getTangent(i / pierCount);
      const ry = Math.atan2(tan.x, tan.z);
      // 涉水方柱基础墩（y=-0.55..0.55）+ 4.1m 米白方形混凝土立柱（无桥面、无栏杆、通透见水）
      pushBox(colBase, 0.88, 1.10, 0.88, p.x, 0.0, p.z, 0, ry);
      pushBox(colWhite, 0.56, lintelY, 0.56, p.x, lintelY * 0.5, p.z, 0, ry);
      // 柱顶横向悬挑短肋板（还原卫星图节律白肋剪影）
      pushBox(colWhite, 1.55, 0.44, 0.52, p.x, lintelY + 0.16, p.z, 0, ry);
      if (i < pts.length - 1) {
        const q = pts[i + 1];
        const dx = q.x - p.x;
        const dz = q.z - p.z;
        const slen = Math.hypot(dx, dz);
        const sry = Math.atan2(dx, dz);
        const mx = (p.x + q.x) * 0.5;
        const mz = (p.z + q.z) * 0.5;
        pushBox(colWhite, 0.96, 0.56, slen + 0.18, mx, lintelY + 0.12, mz, 0, sry);
        pushBox(colCoping, 1.06, 0.12, slen + 0.22, mx, lintelY + 0.44, mz, 0, sry);
      }
    }
  };
  // 西湖东北岸涉水 S 弧白柱廊（两端完整落于西湖浅水内，零侵草岸）
  addCurvedWaterColonnade([
    [-268, 395], [-253, 388], [-237, 391], [-221, 401], [-210, 415],
  ], 10);
  // 东小湖西南岸涉水外凸（凸向东北）弧形白柱廊（完整落于春晖亭湖区浅水内，远离前坪与东堤道路缘）
  addCurvedWaterColonnade([
    [-156, 387], [-145, 381], [-132, 382], [-120, 388], [-111, 396],
  ], 8);
  addMerged(skyGroup, colBase, plinthMat, { castShadow: false });
  addMerged(skyGroup, colWhite, whiteMat);
  addMerged(skyGroup, colCoping, plinthMat, { castShadow: false });
  bGroup.add(skyGroup);

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: brickMat };
}

// 7. 扬子津 010博学楼（信息）（修复重大反向 bug：主门廊移至 SSE 庭院 47.6m 长边 edge 33 正常排布双槽竖壁柱；裁剪重建东端 3–4F 圆形报告厅与“信息工程学院”悬浮白环；补西端红砖垂直带、副翼红砖西山墙与庭院青铜方鼎）
export function buildYangzijinBoxue010(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 18.2; // 主翼 5F
  const creamWall = makeYzjCleanWall(mats.wallMat, '#e6e4dc', 2.3, 0.34);
  const pilasterMat = getCachedSolidMat('#ecebe2', 0.74);
  const baseGreenMat = getCachedSolidMat('#9fa79d', 0.78);
  const plinthRedMat = getCachedSolidMat('#7c3930', 0.84);
  const brickSolidMat = getCachedSolidMat('#823d36', 0.80);
  const canopyStoneMat = getCachedSnowRoofMat('#dedbd2', 0.74);
  const eaveTaupeMat = getCachedSolidMat('#968e82', 0.72);
  const highGlassMat = makeYzjGlassMat('#507888');
  const darkFrameMat = getCachedSolidMat('#3e4042', 0.48, 0.42);
  const bronzeMat = getCachedSolidMat('#526052', 0.38, 0.65);
  const roofMat = getCachedSnowRoofMat('#8f5440', 0.76, 0.10);
  const silverCapMat = getCachedSnowRoofMat('#cfd4d8', 0.62, 0.16);
  const whiteMat = getCachedSolidMat('#e5e4d8', 0.74);
  const stepMat = getCachedSolidMat('#b6bab4', 0.88);
  const recessWinMat = new THREE.MeshStandardMaterial({
    color: '#1b2932',
    emissive: '#0c1820',
    emissiveIntensity: 0.20,
    roughness: 0.26,
    metalness: 0.35,
  });

  // 裁剪掉东端圆形报告厅及狭长尖角顶点（ring[5..23]），单独精建 3–4F 圆厅与方正连廊颈部
  const mainRing = ring.length >= 30 ? [...ring.slice(0, 5), ...ring.slice(24)] : ring;
  let mCx = 0;
  let mCz = 0;
  for (const [rx, rz] of mainRing) {
    mCx += rx;
    mCz += rz;
  }
  mCx /= mainRing.length || 1;
  mCz /= mainRing.length || 1;

  const part = createExtrudedPart(mainRing, null, 0.65, H, { ...mats, wallMat: creamWall, roofCapMat: roofMat, plinthMat: plinthRedMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 基座与 2F 线脚略作上下叠压并关闭线脚投阴影，彻底消除 1–2px 纯黑水平接缝与阴影痤疮
  const plinthBand = createPerimeterBand(mainRing, 0.65, 3.30, 0.26, baseGreenMat);
  const beltBand = createPerimeterBand(mainRing, 3.82, 0.46, 0.50, canopyStoneMat);
  beltBand.castShadow = false;
  bGroup.add(plinthBand, beltBand);
  bGroup.add(createPerimeterBand(mainRing, H - 0.12, 0.82, 0.46, roofMat));

  // 1) 修复主立面朝向：严格锁定 SSE 庭院主长边 edge 33（47.6m），并将屋顶楼梯间安全挂入 fg 旋转坐标系内部（彻底消除悬空凸出屋檐的灰盒！）
  const frontWall = findWallEdgeFacing(mainRing, mCx, mCz, 0.4, 0.9, 30) || findWallEdgeFacing(mainRing, mCx, mCz, 0.4, 0.9, 20);
  if (frontWall) {
    const fg = new THREE.Group();
    fg.position.set(frontWall.mx, 0, frontWall.mz);
    fg.rotation.y = frontWall.rotY;

    const pGeos = [];
    pushBox(pGeos, 8.2, 2.2, 4.4, -14.0, H + 1.1, -5.8);
    pushBox(pGeos, 8.0, 2.2, 4.4, 12.0, H + 1.1, -5.8);
    addMerged(fg, pGeos, roofMat);

    // 2F–5F 双槽宽竖壁柱（4.6m = 2×2.3m 贴合贴图实墙间垛，避免横切玻璃窗）
    const pColGeos = [];
    const span = Math.min(frontWall.len - 4.0, 42.0);
    for (let u = -18.4; u <= 18.4; u += 4.6) {
      if (Math.abs(u) < 7.8) continue;
      pushBox(pColGeos, 0.72, H - 4.3, 0.36, u, 4.1 + (H - 4.3) * 0.5, 0.18);
    }
    addMerged(fg, pColGeos, pilasterMat, { castShadow: false });

    // 最西端 1 开间深红褐砖垂直装饰带
    const westBrick = new THREE.Mesh(new THREE.BoxGeometry(4.4, H - 0.8, 0.34), brickSolidMat);
    westBrick.position.set(-frontWall.len * 0.5 + 2.4, H * 0.5 + 0.2, 0.16);
    fg.add(westBrick);
    void span;

    // 外凸现代扁平石材门廊
    const portCols = [];
    for (const sx of [-5.2, 5.2]) {
      pushBox(portCols, 0.95, 4.3, 0.95, sx, 2.15, 3.2);
    }
    pushBox(portCols, 12.2, 1.55, 3.6, 0, 4.85, 1.9);
    addMerged(fg, portCols, canopyStoneMat);

    const eave = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.62, 4.6), eaveTaupeMat);
    eave.position.set(0, 5.9, 2.25);
    eave.rotation.x = -0.06;
    eave.castShadow = true;
    const highWin = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.85, 0.24), highGlassMat);
    highWin.position.set(0, 6.2, 1.2);
    const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.85, 0.32), highGlassMat);
    lobbyGlass.position.set(0, 2.05, 0.22);
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.22, 0.4), darkFrameMat);
    frameL.position.set(0, 2.15, 0.32);
    const headerSign = createSignMesh('信息工程学院（人工智能学院）', 'yzj_gold_header', 11.2, 1.62, { transparent: true });
    headerSign.position.set(0, 4.92, 3.76);

    const sGeos = [];
    for (let i = 0; i < 4; i += 1) {
      pushBox(sGeos, 10.4, 0.16 * (4 - i), 0.44, 0, 0.08 * (4 - i), 3.6 + i * 0.44);
    }
    addMerged(fg, sGeos, roofMat, { castShadow: false });
    const bollardGeos = [];
    for (let bi = -2; bi <= 2; bi += 1) {
      const bg = new THREE.SphereGeometry(0.32, 8, 6);
      bg.translate(bi * 2.5, 0.32, 5.8);
      bollardGeos.push(bg);
    }
    addMerged(fg, bollardGeos, eaveTaupeMat, { castShadow: false });

    // SSE 庭院青铜方鼎（对照 44_信息工程学院_360.jpg）
    const ding = new THREE.Group();
    ding.position.set(0, 0, 11.2);
    const dPlinth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.72, 2.6), stepMat);
    dPlinth.position.y = 0.36;
    const dBody = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.25, 1.35), bronzeMat);
    dBody.position.y = 1.68;
    dBody.castShadow = true;
    const dLegGeos = [];
    for (const lx of [-0.62, 0.62]) {
      for (const lz of [-0.42, 0.42]) {
        const lg = new THREE.CylinderGeometry(0.11, 0.09, 0.68, 8);
        lg.translate(lx, 1.02, lz);
        dLegGeos.push(lg);
      }
      pushBox(dLegGeos, 0.14, 0.52, 0.36, lx, 2.48, 0);
    }
    addMerged(ding, dLegGeos, bronzeMat);
    ding.add(dPlinth, dBody);

    fg.add(eave, highWin, lobbyGlass, frameL, headerSign, ding);
    bGroup.add(fg);
  }

  // 2) 东南伸出副翼西山墙（edge 28）：红褐砖墙 + 白色水平楼层腰带 + 竖向楼梯间条窗（消除空白红板）
  if (ring.length >= 30) {
    const [gx1, gz1] = ring[28];
    const [gx2, gz2] = ring[29];
    const gLen = Math.hypot(gx2 - gx1, gz2 - gz1);
    const gRot = Math.atan2(gz2 - gz1, gx2 - gx1);
    const gg = new THREE.Group();
    gg.position.set((gx1 + gx2) * 0.5 - 0.18, 0, (gz1 + gz2) * 0.5);
    gg.rotation.y = -gRot;
    gg.add(new THREE.Mesh(new THREE.BoxGeometry(gLen, H - 0.8, 0.36), brickSolidMat));
    gg.children[0].position.y = H * 0.5 + 0.1;
    const gbTrim = [];
    for (const fy of [3.85, 7.6, 11.3, 15.0]) {
      pushBox(gbTrim, gLen + 0.2, 0.30, 0.48, 0, fy, 0);
    }
    addMerged(gg, gbTrim, whiteMat, { castShadow: false });
    const gbWin = new THREE.Mesh(new THREE.BoxGeometry(2.2, H - 4.8, 0.42), highGlassMat);
    gbWin.position.y = H * 0.5 + 1.0;
    gg.add(gbWin);
    bGroup.add(gg);
  }

  // 3) 精修东端圆形报告厅与品字形三向大台阶（100% 对照用户 3 张百度全景实拍：
  //    1F-2F 方形/弧形砖红入口基座 -> 3F 纯白素面圆柱（零黑条码窗） -> 4F 内缩红砖上筒与悬浮白圆环 -> 屋顶后墙“信息工程学院”深灰大字 -> 三向灰石大台阶与叠落石墩）
  const r10 = new THREE.Group();
  r10.position.set(-264.0, 0, 228.9);
  const mutedBrickMat = getCachedSolidMat('#8a4b44', 0.82);
  const ashlarStoneMat = getCachedSolidMat('#bdbdb6', 0.86);
  const woodBoxMat = getCachedSolidMat('#7d523c', 0.84);
  const planterBushMat = getCachedSolidMat('#3c6632', 0.90);

  const lowDrum = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 9.6, 6.2, 36), mutedBrickMat);
  lowDrum.position.y = 3.1;
  lowDrum.castShadow = true;
  const upDrum = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 4.1, 36), whiteMat);
  upDrum.position.y = 8.25;
  upDrum.castShadow = true;
  const upCornice = new THREE.Mesh(new THREE.CylinderGeometry(9.82, 9.75, 0.34, 36), whiteMat);
  upCornice.position.y = 10.42;
  const topRecessDrum = new THREE.Mesh(new THREE.CylinderGeometry(8.35, 8.35, 2.35, 36), whiteMat);
  topRecessDrum.position.y = 11.75;
  const topClerestoryBand = new THREE.Mesh(new THREE.CylinderGeometry(8.42, 8.42, 1.05, 36), recessWinMat);
  topClerestoryBand.position.y = 11.95;
  // 卫星图实景：浅银灰直立锁边低坡圆锥金属顶 + 16 道径向锁边脊 + 居中采光小顶帽
  const r10RoofCap = new THREE.Mesh(new THREE.ConeGeometry(8.75, 1.38, 32), silverCapMat);
  r10RoofCap.position.y = 13.62;
  const r10CapVent = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.42, 16), whiteMat);
  r10CapVent.position.y = 14.38;
  const rStrutGeos = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const st = new THREE.CylinderGeometry(0.19, 0.19, 3.1, 8);
    st.translate(Math.sin(a) * 9.05, 12.15, Math.cos(a) * 9.05);
    rStrutGeos.push(st);
  }
  addMerged(r10, rStrutGeos, whiteMat);
  const h10Shape = new THREE.Shape();
  h10Shape.absarc(0, 0, 10.10, 0, Math.PI * 2, false);
  const h10Hole = new THREE.Path();
  h10Hole.absarc(0, 0, 8.75, 0, Math.PI * 2, true);
  h10Shape.holes.push(h10Hole);
  const h10Geo = new THREE.ExtrudeGeometry(h10Shape, { depth: 0.52, bevelEnabled: false, curveSegments: 36 });
  h10Geo.rotateX(-Math.PI * 0.5);
  const h10Ring = new THREE.Mesh(h10Geo, whiteMat);
  h10Ring.position.y = 13.72;
  h10Ring.castShadow = true;

  // 严格对照放大卫星图像素实测（中心轴 yaw=1.80 rad ≈ 103°，三段台阶 2.28 / 1.80 / 1.32 rad，外缘半径 14.6m）与百度三向全景实拍
  const seGrp = new THREE.Group();
  seGrp.rotation.y = 1.80;
  const seBrick = [];
  const seStone = [];
  const seSteps = [];
  const seNose = [];
  const seWhite = [];
  const seWood = [];
  const seBush = [];

  // 紧贴圆筒东弧面的光滑弧形红砖基座（r=9.10..10.45m，张角 ±0.74 rad，顶高 6.2m，彻底消除方形凸角侵入台阶）
  const brickArcShape = new THREE.Shape();
  brickArcShape.absarc(0, 0, 10.45, -0.74, 0.74, false);
  brickArcShape.absarc(0, 0, 9.10, 0.74, -0.74, true);
  brickArcShape.closePath();
  const brickArcGeo = new THREE.ExtrudeGeometry(brickArcShape, { depth: 6.2, bevelEnabled: false, curveSegments: 28 });
  brickArcGeo.rotateX(-Math.PI * 0.5);
  brickArcGeo.rotateY(-Math.PI * 0.5);
  seBrick.push(brickArcGeo);

  // 沿弧面 r=10.45 径向贴装内凹门厅：居中主入口（0 rad）、左侧副入口（-0.38 rad）、右侧方窗与底层小门（+0.44 rad），零方盒凸出
  const addRadialPortal = (angY, w, h, yBottom, depth, isDoor = true) => {
    const rFace = 10.48;
    const pg = new THREE.Group();
    pg.rotation.y = angY;
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.22, h + 0.12, depth), whiteMat);
    frameL.position.set(-w * 0.5 - 0.11, yBottom + h * 0.5, rFace - depth * 0.25);
    const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.22, h + 0.12, depth), whiteMat);
    frameR.position.set(w * 0.5 + 0.11, yBottom + h * 0.5, rFace - depth * 0.25);
    const frameT = new THREE.Mesh(new THREE.BoxGeometry(w + 0.44, 0.24, depth + 0.08), whiteMat);
    frameT.position.set(0, yBottom + h + 0.12, rFace - depth * 0.22);
    const voidMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.18), isDoor ? recessWinMat : darkFrameMat);
    voidMesh.position.set(0, yBottom + h * 0.5, rFace + 0.04);
    const cheekL = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, 0.36), mutedBrickMat);
    cheekL.position.set(-w * 0.5 + 0.07, yBottom + h * 0.5, rFace + 0.02);
    const cheekR = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, 0.36), mutedBrickMat);
    cheekR.position.set(w * 0.5 - 0.07, yBottom + h * 0.5, rFace + 0.02);
    pg.add(frameL, frameR, frameT, voidMesh, cheekL, cheekR);
    seGrp.add(pg);
  };
  addRadialPortal(0, 3.05, 3.05, 3.0, 0.42, true);       // 居中主入口门厅
  addRadialPortal(-0.37, 1.92, 2.65, 3.0, 0.38, true);   // 左侧副入口门厅
  addRadialPortal(0.42, 1.25, 1.55, 3.85, 0.26, true);   // 右侧高窗
  addRadialPortal(0.45, 1.35, 2.30, 0.05, 0.26, false);  // 右侧底层小门

  // 同心弧形扇面 2F 灰石露台（r=9.6..11.75m，张角 -0.68..+0.68 rad，rotateY(-PI/2) 朝 +Z 外展）+ 3 段径向大台阶（0 / ±0.48 rad，外缘 r=14.8m）
  const deckH = 3.0;
  const fanShape = new THREE.Shape();
  const fanA0 = -0.68;
  const fanA1 = 0.68;
  fanShape.absarc(0, 0, 11.75, fanA0, fanA1, false);
  fanShape.absarc(0, 0, 9.60, fanA1, fanA0, true);
  fanShape.closePath();
  const fanGeo = new THREE.ExtrudeGeometry(fanShape, { depth: deckH, bevelEnabled: false, curveSegments: 28 });
  fanGeo.rotateX(-Math.PI * 0.5);
  fanGeo.rotateY(-Math.PI * 0.5);
  seStone.push(fanGeo);

  // 3 段径向放射大台阶：正中（0° -> 1.80 rad）、北东翼（+0.48 -> 2.28 rad）、南东翼（-0.48 -> 1.32 rad）
  const addRadialFlight = (angY, width, rStart, rEnd, nSt) => {
    const run = rEnd - rStart;
    const dr = run / nSt;
    for (let si = 0; si < nSt; si += 1) {
      const sh = deckH * ((nSt - si) / nSt);
      const r = rStart + (si + 0.5) * dr;
      const sx = Math.sin(angY) * r;
      const sz = Math.cos(angY) * r;
      pushBox(seSteps, width, sh, dr + 0.05, sx, sh * 0.5, sz, 0, angY);
      const nr = rStart + (si + 1) * dr - 0.04;
      pushBox(seNose, width + 0.04, 0.06, 0.09, Math.sin(angY) * nr, sh + 0.01, Math.cos(angY) * nr, 0, angY);
    }
  };
  addRadialFlight(0, 3.7, 11.60, 14.85, 10);
  addRadialFlight(0.48, 3.5, 11.55, 14.70, 10);
  addRadialFlight(-0.48, 3.5, 11.55, 14.70, 10);

  // 夹在三段台阶之间的 2 组修长 3 级叠落灰石方墩 + 两侧端头护墩 + 阶脚 4 座木质花箱（100% 对照百度全景）
  for (const side of [-1, 1]) {
    const pierAng = side * 0.24;
    for (let ti = 0; ti < 3; ti += 1) {
      const th = deckH * (0.96 - ti * 0.28);
      const pr = 12.05 + ti * 1.05;
      pushBox(seStone, 1.55, th, 1.08, Math.sin(pierAng) * pr, th * 0.5, Math.cos(pierAng) * pr, 0, pierAng);
    }
    const endAng = side * 0.67;
    for (let ti = 0; ti < 3; ti += 1) {
      const th = deckH * (0.92 - ti * 0.28);
      const pr = 11.95 + ti * 1.02;
      pushBox(seStone, 0.92, th, 1.05, Math.sin(endAng) * pr, th * 0.5, Math.cos(endAng) * pr, 0, endAng);
    }
    for (const boxAng of [pierAng, endAng]) {
      const br = 14.95;
      const bx = Math.sin(boxAng) * br;
      const bz = Math.cos(boxAng) * br;
      pushBox(seWood, 1.12, 0.64, 1.12, bx, 0.32, bz, 0, boxAng);
      const bsh = new THREE.IcosahedronGeometry(0.46, 0);
      bsh.scale(1.1, 0.78, 1.1);
      bsh.translate(bx, 0.85, bz);
      seBush.push(bsh);
    }
  }

  // 圆厅西侧与主楼东翼之间的 4F 连廊颈部 + 紧贴圆厅后缘的“信 息 工 程 学 院”浅灰高女儿墙（严格与 seGrp 同轴 yaw=1.80，居中冠顶圆厅）
  const neckBridge = new THREE.Mesh(new THREE.BoxGeometry(7.2, 13.8, 13.0), creamWall);
  neckBridge.position.set(0, 6.9, -14.2);
  neckBridge.castShadow = true;
  const neckCap = new THREE.Mesh(new THREE.BoxGeometry(7.35, 0.28, 13.15), canopyStoneMat);
  neckCap.position.set(0, 13.92, -14.2);
  const swParapet = new THREE.Mesh(new THREE.BoxGeometry(11.4, 9.2, 1.35), whiteMat);
  swParapet.position.set(0, 14.8, -10.6);
  swParapet.castShadow = true;
  const rSign = createSignMesh('信 息 工 程 学 院', 'yzj_charcoal_header', 10.8, 2.0, { transparent: true });
  rSign.position.set(0, 17.75, -9.88);
  seGrp.add(neckBridge, neckCap, swParapet, rSign);

  addMerged(seGrp, seBrick, mutedBrickMat);
  addMerged(seGrp, seStone, ashlarStoneMat);
  addMerged(seGrp, seSteps, stepMat, { castShadow: false });
  addMerged(seGrp, seNose, darkFrameMat, { castShadow: false });
  addMerged(seGrp, seWhite, whiteMat);
  addMerged(seGrp, seWood, woodBoxMat);
  addMerged(seGrp, seBush, planterBushMat, { castShadow: false });

  r10.add(lowDrum, upDrum, upCornice, topRecessDrum, topClerestoryBand, r10RoofCap, r10CapVent, h10Ring, seGrp);
  bGroup.add(r10);
  void darkPortalMat;

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, upDrum, h10Ring], extraWallMat: creamWall };
}

// 8. 扬子津 020实学楼（建工）（对照 020实学楼（建工）_01.jpg & P1_020：5F + 1F 浅灰白基座 + 2F–5F 暖砖红 + 花岗岩双柱门廊透明亮金字 + 3F/4F 厚实白阳台）
export function buildYangzijinShixue020(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const H = 18.2; // 实拍核验：5F
  const brickMat = makeYzjCleanWall(mats.wallMat, '#be6e62', 2.3, 0.30);
  const whiteMat = getCachedSolidMat('#e6e8e3', 0.76);
  const glassMat = makeYzjGlassMat('#4a7284');
  const graniteMat = new THREE.MeshStandardMaterial({
    map: getStoneTexture('#c8c3b8'),
    bumpMap: stoneBump,
    bumpScale: 0.045,
    roughness: 0.66,
  });
  const plinthMat = getCachedSolidMat('#84827b', 0.86);
  const roofMat = getCachedSnowRoofMat('#c2bfb7', 0.86);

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
    const pGeos = [];
    for (const sx of [-4.15, 4.15]) {
      pushBox(pGeos, 1.15, 3.85, 1.15, sx, 1.925, 2.55);
    }
    addMerged(pg, pGeos, graniteMat);
    const cGeos = [];
    pushBox(cGeos, 10.6, 0.52, 3.6, 0, 4.05, 1.8);
    pushBox(cGeos, 11.2, 0.34, 4.0, 0, 4.46, 1.95);
    // 3F 与 4F 厚实外挑白色混凝土阳台（加侧护墙板与内退阳台门）
    for (const by of [7.35, 10.95]) {
      pushBox(cGeos, 9.8, 0.36, 1.55, 0, by, 0.78);
      pushBox(cGeos, 9.8, 0.14, 0.14, 0, by + 1.02, 1.48);
      pushBox(cGeos, 0.26, 1.10, 1.45, -4.77, by + 0.54, 0.72);
      pushBox(cGeos, 0.26, 1.10, 1.45, 4.77, by + 0.54, 0.72);
      for (let rx = -3.8; rx <= 3.8; rx += 1.52) {
        pushBox(cGeos, 0.12, 0.88, 0.12, rx, by + 0.54, 1.48);
      }
      const bDoor = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.2, 0.24), glassMat);
      bDoor.position.set(0, by + 1.25, 0.16);
      pg.add(bDoor);
    }
    addMerged(pg, cGeos, whiteMat);

    const sGeos = [];
    for (let i = 0; i < 3; i += 1) {
      pushBox(sGeos, 9.2, 0.17 * (3 - i), 0.44, 0, 0.085 * (3 - i), 2.85 + i * 0.44);
    }
    addMerged(pg, sGeos, graniteMat, { castShadow: false });

    const door = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.25, 0.26), glassMat);
    door.position.set(0, 1.9, 0.16);
    pg.add(door);

    const lintelSign = createSignMesh('建筑科学与工程学院', 'yzj_gold_header', 9.8, 1.38, { transparent: true });
    lintelSign.position.set(0, 4.55, 4.10);
    const pierPlaque = createSignMesh('建工学院', 'vertical_gold', 0.42, 1.25, { transparent: false });
    pierPlaque.position.set(-4.15, 2.05, 3.16);
    const vTitle = createSignMesh('实学楼', 'transparent_gold_vert', 2.6, 8.2, { transparent: true });
    vTitle.position.set(Math.min(frontWall.len * 0.34, 14.5), 12.6, 0.44);
    pg.add(lintelSign, pierPlaque, vTitle);
    bGroup.add(pg);
  }
  void darkPortalMat;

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
  const roofMat = getCachedSnowRoofMat('#b9c2bd', 0.86);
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
  const roofCapMat = getCachedSnowRoofMat('#565c62', 0.86);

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
  const roofMat = getCachedSnowRoofMat('#c2c1bc', 0.86);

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

// 13. 江阳北 002行园（对照 002行园.jpg & BV1i_0124/0130：5F 白小瓷砖 + 深黑灰防水顶 + 东端通高 5 层弧形墨绿玻璃幕墙塔 + 暗红陶方饰）
export function buildJybXingyuan002(bGroup, ring, obb, mats, darkPortalMat) {
  // 估算：实景照为五层现代楼体，修正原层高估算 10.8m -> 15.2m
  const H = 15.2;
  const whiteTileWall = cloneFacadeMat(mats.wallMat, '#e9eae6', { cellWidth: 2.2, coolRatio: 0.38 });
  const whiteMat = getCachedSolidMat('#f0f1ec', 0.72);
  const midGreyBand = getCachedSolidMat('#8d9296', 0.78);
  const rustPanelMat = getCachedSolidMat('#9e3f32', 0.74);
  const roofMat = getCachedSnowRoofMat('#303235', 0.90);
  const plinthMat = getCachedSolidMat('#6f7478', 0.86);
  const tealGlassMat = getCachedSolidMat('#254d42', 0.22, 0.55, 1.15);

  const part = createExtrudedPart(ring, null, 0.75, H, { ...mats, wallMat: whiteTileWall, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  for (const fy of [3.2, 6.2, 9.2, 12.2]) {
    bGroup.add(createPerimeterBand(ring, fy, 1.05, 0.28, midGreyBand));
  }
  bGroup.add(createPerimeterBand(ring, H - 0.15, 0.65, 0.78, whiteMat));

  // 东/东北转角标志性通高 5 层半圆柱墨绿反光玻璃幕墙塔（估算半径 3.4m）
  const eastEnd = findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 6);
  if (eastEnd) {
    const eg = new THREE.Group();
    eg.position.set(eastEnd.mx, 0, eastEnd.mz);
    eg.rotation.y = eastEnd.rotY;
    const glassDrum = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.35, H + 0.4, 20, 1, false, -Math.PI * 0.5, Math.PI), tealGlassMat);
    glassDrum.position.set(-0.2, H * 0.5 + 0.2, 0.1);
    glassDrum.castShadow = true;
    const capDrum = new THREE.Mesh(new THREE.CylinderGeometry(3.65, 3.65, 0.75, 20), whiteMat);
    capDrum.position.set(-0.2, H + 0.65, 0.1);
    capDrum.castShadow = true;
    eg.add(glassDrum, capDrum);
    for (const ry of [3.2, 6.2, 9.2, 12.2]) {
      const mRing = new THREE.Mesh(new THREE.CylinderGeometry(3.42, 3.42, 0.22, 20, 1, false, -Math.PI * 0.5, Math.PI), whiteMat);
      mRing.position.set(-0.2, ry, 0.1);
      eg.add(mRing);
    }
    // 玻璃塔旁竖排 4 块暗红陶方饰块
    const rGeos = [];
    for (let f = 1; f <= 4; f += 1) {
      pushBox(rGeos, 1.75, 1.75, 0.34, 0, f * 3.05 + 0.9, 3.6);
    }
    addMerged(eg, rGeos, rustPanelMat);
    bGroup.add(eg);
  }

  // 西端墙保留竖向暗红陶方饰 + 屋顶白色楼梯间机房
  const endWall = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 8) || eastEnd;
  if (endWall) {
    const rGeos = [];
    for (let f = 1; f <= 4; f += 1) {
      pushBox(rGeos, 1.85, 1.85, 0.36, endWall.mx + endWall.nx * 0.24, f * 3.05 + 0.9, endWall.mz + endWall.nz * 0.24, 0, endWall.rotY);
    }
    addMerged(bGroup, rGeos, rustPanelMat);
    const tower = addUvBox(bGroup, endWall.mx - endWall.nx * 2.6, endWall.mz - endWall.nz * 2.6, 5.6, 6.2, H - 0.1, 2.2, whiteTileWall, roofMat, plinthMat);
    tower.rotation.y = endWall.rotY;
  }

  // 北侧 1F 暖赭色挑檐入口（行园餐厅门头）
  const northWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 10) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14);
  addCompactPortico(bGroup, northWall, {
    width: 9.2, depth: 2.8, canopyY: 3.45, canopyMat: getCachedSolidMat('#b87442', 0.72), pierMat: whiteMat,
    darkPortalMat, signText: '行园餐厅', signStyle: 'teaching_plaque', signW: 4.8, signH: 0.92,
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
  const roofMat = getCachedSnowRoofMat('#34373c', 0.90);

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
  const roofMat = getCachedSnowRoofMat('#323539', 0.90);
  const greyBandMat = getCachedSolidMat('#aeb3b7', 0.78);
  const tealStripMat = getCachedSolidMat('#2d6056', 0.25, 0.50, 1.0);

  const part = createExtrudedPart(ring, null, 0.82, H, { ...mats, wallMat: creamWall, roofCapMat: roofMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 0.82, 2.75, 0.24, getCachedSolidMat('#dcdad4', 0.76)));
  for (const fy of [3.65, 7.25, 10.85]) {
    bGroup.add(createPerimeterBand(ring, fy, 0.42, 0.34, greyBandMat));
  }
  bGroup.add(createPerimeterBand(ring, H - 0.14, 0.56, 0.68, whiteMat));

  // 转角通高墨绿反光玻璃幕墙竖条（对照 045医疗中心楼_02.jpg）
  const seWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 10) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 10);
  if (seWall) {
    const gStripe = new THREE.Mesh(new THREE.BoxGeometry(2.6, H - 1.2, 0.36), tealStripMat);
    gStripe.position.set(seWall.mx - seWall.tx * (seWall.len * 0.28) + seWall.nx * 0.20, H * 0.5 + 0.4, seWall.mz - seWall.tz * (seWall.len * 0.28) + seWall.nz * 0.20);
    gStripe.rotation.y = seWall.rotY;
    bGroup.add(gStripe);
  }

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

// 17. 江阳南 019马院行政楼（重写：高挑 2F 8.2m 青灰砖墙 + 陶土砖红瓦 H 形四坡顶 + 墨绿窗框 + 单道 1F 腰线）
export function buildJynMarxAdmin019(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const H = 8.2; // 高挑 2F 民国历史楼（估算）
  const blueGreyBrick = cloneFacadeMat(mats.wallMat, '#7d8387', { cellWidth: 2.3, coolRatio: 0.30 });
  const greyConcrete = getCachedSolidMat('#c9c9c4', 0.80);
  const darkGreenFrame = getCachedSolidMat('#2f5946', 0.68);
  const redTileRoof = getCachedTileRoofMat('#b8423a', roofPbr);

  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: blueGreyBrick, plinthMat: greyConcrete });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 4.1, 0.28, 0.32, greyConcrete));
  bGroup.add(createPerimeterBand(ring, H - 0.12, 0.36, 0.42, darkGreenFrame));
  const hip = createPolygonHipRoof(ring, obb, 2.7, redTileRoof);
  hip.position.y = H - 0.02;
  bGroup.add(hip);

  // 南北长墙通长墨绿窗台水平线（杜绝竖框与 UV 窗格错位）
  bGroup.add(createPerimeterBand(ring, 1.25, 0.14, 0.22, darkGreenFrame));
  bGroup.add(createPerimeterBand(ring, 4.95, 0.14, 0.22, darkGreenFrame));

  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 14) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14);
  if (frontWall) {
    const fg = new THREE.Group();
    fg.position.set(frontWall.mx, 0, frontWall.mz);
    fg.rotation.y = frontWall.rotY;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.54, 2.4), greyConcrete);
    canopy.position.set(0, 3.74, 1.2);
    canopy.castShadow = true;
    const colGeos = [];
    for (const cx of [-2.9, 2.9]) pushBox(colGeos, 0.30, 3.50, 0.30, cx, 1.75, 2.15);
    addMerged(fg, colGeos, greyConcrete);
    const steps = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.42, 2.7), greyConcrete);
    steps.position.set(0, 0.21, 1.35);
    steps.receiveShadow = true;
    const dGlass = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 2.9, 0.18),
      new THREE.MeshStandardMaterial({ color: '#5b90a4', emissive: '#22414e', emissiveIntensity: 0.30, roughness: 0.18, metalness: 0.36 })
    );
    dGlass.position.set(0, 1.85, 0.22);
    const dFrmGeos = [];
    for (const mx of [-1.9, 0, 1.9]) pushBox(dFrmGeos, 0.12, 2.98, 0.22, mx, 1.85, 0.28);
    pushBox(dFrmGeos, 3.92, 0.14, 0.22, 0, 3.32, 0.28);
    pushBox(dFrmGeos, 3.92, 0.12, 0.22, 0, 2.25, 0.28);
    pushBox(dFrmGeos, 3.92, 0.10, 0.22, 0, 1.55, 0.28);
    pushBox(dFrmGeos, 3.92, 0.12, 0.22, 0, 0.42, 0.28);
    addMerged(fg, dFrmGeos, greyConcrete);
    const handleGeos = [];
    for (const hx of [-0.18, 0.18]) pushBox(handleGeos, 0.05, 0.56, 0.08, hx, 1.38, 0.36);
    addMerged(fg, handleGeos, getCachedSolidMat('#c89d42', 0.32, 0.72));
    const plaque = createSignMesh('马院行政楼|019', 'campus_blue_white', 2.1, 0.46, { transparent: false });
    plaque.position.set(0, 3.74, 2.46);
    fg.add(canopy, steps, dGlass, plaque);
    bGroup.add(fg);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, hip], extraWallMat: blueGreyBrick };
}

// 18. 江阳南 050水文大厅（现代水文监测文化地标，2F 19.4m × 9.8m；白石+通高蓝灰展窗+青蓝檐饰+门口水文标尺雕塑，细部估算）
export function buildJynHydrology050(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 7.2; // 2F 文化展厅
  const whiteStone = cloneFacadeMat(mats.wallMat, '#edece6', { cellWidth: 2.4, coolRatio: 0.42 });
  const whiteTrim = getCachedSolidMat('#f4f3ee', 0.74);
  const tealTrim = getCachedSolidMat('#2c6b78', 0.56, 0.16);
  const glassMat = getCachedSolidMat('#3b6a82', 0.12, 0.58, 2.0);
  const plinthMat = getCachedSolidMat('#6f7478', 0.86);
  const roofMat = getCachedSnowRoofMat('#c4c8ca', 0.84);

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
  const roofMat = getCachedSnowRoofMat('#bcbeb9', 0.86);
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
  const roofMat = getCachedSnowRoofMat('#bcbeb9', 0.86);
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
