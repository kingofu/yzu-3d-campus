// 建筑建模模块：对照扬州大学官方电子地图实测轮廓、360° 全景、2.5D 底图与实景照精细打磨全部 6 校区建筑。
// 核心工艺：
// - 全部建筑采用“严格贴合真实多边形轮廓的石材台基 + 檐口线脚 + 女儿墙”（绝不用粗暴外接矩形盒造成穿模悬空）；
// - 全 6 校区 33 座核心旗舰建筑由 hero-hehuachi.js / hero-yangzijin-shouxi.js / hero-wenhuilu-jiangyang.js 按真实朝向与实景造型独立精雕。
import * as THREE from 'three';
import { BUILDING_PALETTES } from './config.js';
import {
  getContactShadowTexture,
  getCrispTileRoofTexture,
  getFacadeTextures,
  getFlatRoofBumpMap,
  getFlatRoofTexture,
  getReflectiveWindowTexture,
  getRoofPBRMaps,
  getRoofTexture,
  getSignTexture,
  getSkylightGridTexture,
  getSoftGlowTexture,
  getStoneBumpMap,
  getStoneTexture,
} from './textures.js';
import { ringBounds, ringCenter } from './data.js';
import { yieldFrame } from './frame-yield.js';
import { getMergedBlenderColorGeometrySync } from './blender-models.js';
import { flushB9, getB9Material, hasB9Subs, queueB9Sub, queueB9Unit, queueBalustradeRun } from './arch-lego.js';
import { runB9BuildingPostPass } from './arch-lego-place.js';
import {
  applyGroundContactAO,
  applyRoofSnow,
  computeOrientedBox,
  createCurvedGymRoof,
  createExtrudedPart,
  createGableRoof,
  createHipRoof,
  createPediment,
  createPerimeterBand,
  createFacade3DRelief,
  createPolygonHipRoof,
  findSouthWallZAtX,
  findWallEdgeFacing,
  ringArea,
} from './hero-helpers.js';
// 校园 Hero 模块按校区原生 ES Module 动态 import() 懒加载（首屏仅下载当前校区所需精雕模块）
const heroModuleCache = new Map();
function loadHeroModule(specifier) {
  if (!heroModuleCache.has(specifier)) {
    heroModuleCache.set(specifier, import(specifier));
  }
  return heroModuleCache.get(specifier);
}

export async function loadCampusHeroBuilders(campusId) {
  const specs = campusId === 'hehuachi'
    ? ['./hero-hehuachi.js', './hero-tier2.js', './hero-tier3.js', './hero-hehuachi-extra.js']
    : campusId === 'shouxi'
      ? ['./hero-yangzijin-shouxi.js', './hero-tier2.js', './hero-tier3.js', './hero-shouxi-extra.js']
      : campusId === 'yangzijin'
        ? ['./hero-yangzijin-shouxi.js', './hero-tier3.js', './hero-yangzijin-extra.js']
        : campusId === 'wenhuilu'
          ? ['./hero-wenhuilu-jiangyang.js', './hero-tier2.js', './hero-tier3.js', './hero-wenhuilu-extra.js']
          : campusId === 'jiangyangbei'
            ? ['./hero-wenhuilu-jiangyang.js', './hero-tier2.js', './hero-tier3.js', './hero-jiangyangbei-extra.js']
            : ['./hero-wenhuilu-jiangyang.js', './hero-tier2.js', './hero-tier3.js', './hero-jiangyangnan-extra.js'];
  const mods = await Promise.all(specs.map(loadHeroModule));
  return Object.assign({}, ...mods);
}
import {
  addTeachingBuildingEntrance,
  collectDormDetails,
  createDormDetailCollector,
  finalizeDormInstancedMeshes,
  isDormBuilding,
  isTeachingEntranceEligible,
  findNearestRoadDir,
} from './dormitories.js';

// 015老化学馆东西连廊圆拱过道（对照 12_老建筑连廊_红瓦灰墙圆拱过道.jpg 与官方 2.5D 底图）
function createArchedCorridor(leftTop, leftBot, rightTop, rightBot, archClearW, mats, archWallMat) {
  const lx = (leftTop[0] + leftBot[0]) * 0.5;
  const lz = (leftTop[1] + leftBot[1]) * 0.5;
  const rx = (rightTop[0] + rightBot[0]) * 0.5;
  const rz = (rightTop[1] + rightBot[1]) * 0.5;
  const dx = rx - lx;
  const dz = rz - lz;
  const rawSpanW = Math.hypot(dx, dz);
  const spanW = rawSpanW + 0.6;
  const spanD = Math.min(
    Math.hypot(leftBot[0] - leftTop[0], leftBot[1] - leftTop[1]),
    Math.hypot(rightBot[0] - rightTop[0], rightBot[1] - rightTop[1])
  );
  const angle = Math.atan2(dz, dx);

  const grp = new THREE.Group();
  grp.position.set((lx + rx) * 0.5, 0, (lz + rz) * 0.5);
  grp.rotation.y = -angle;

  // 估算：底层圆拱过道总高 4.6 米，拱脚高 1.75 米，拱顶净高 4.15 米，供校园主道无障碍穿行
  const archDeckY = 4.6;
  const archSpringY = 1.75;
  const archCrownY = 4.15;
  const hw = spanW * 0.5;
  const aw = Math.min(archClearW, rawSpanW - 1.8) * 0.5;

  const archShape = new THREE.Shape();
  archShape.moveTo(-hw, 0);
  archShape.lineTo(-aw, 0);
  archShape.lineTo(-aw, archSpringY);
  archShape.absellipse(0, archSpringY, aw, archCrownY - archSpringY, Math.PI, 0, true, 0);
  archShape.lineTo(aw, 0);
  archShape.lineTo(hw, 0);
  archShape.lineTo(hw, archDeckY);
  archShape.lineTo(-hw, archDeckY);
  archShape.closePath();

  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: spanD, bevelEnabled: false, curveSegments: 24 });
  archGeo.translate(0, 0, -spanD * 0.5);
  const aPos = archGeo.attributes.position;
  const aNorm = archGeo.attributes.normal;
  const aUv = archGeo.attributes.uv;
  for (let i = 0; i < aPos.count; i += 1) {
    const horiz = Math.abs(aNorm.getX(i)) > Math.abs(aNorm.getZ(i)) ? aPos.getZ(i) : aPos.getX(i);
    aUv.setXY(i, horiz / 4.8, aPos.getY(i) / 4.8);
  }
  aUv.needsUpdate = true;
  const archMesh = new THREE.Mesh(archGeo, archWallMat);
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  grp.add(archMesh);

  // 两侧墩柱石材台基与起拱线脚
  const pierW = hw - aw;
  for (const side of [-1, 1]) {
    const px = side * (aw + pierW * 0.5);
    const pierPlinth = new THREE.Mesh(new THREE.BoxGeometry(pierW + 0.16, 0.72, spanD + 0.2), mats.plinthMat);
    pierPlinth.position.set(px, 0.36, 0);
    pierPlinth.castShadow = true;
    pierPlinth.receiveShadow = true;
    const impost = new THREE.Mesh(new THREE.BoxGeometry(pierW + 0.24, 0.22, spanD + 0.26), mats.trimMat);
    impost.position.set(px, archSpringY, 0);
    grp.add(pierPlinth, impost);
  }

  // 二层平台挑檐板与南北两侧镂空栏杆（对照 12号实景图）
  const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.2, 0.28, spanD + 0.48), mats.trimMat);
  deckSlab.position.set(0, archDeckY + 0.04, 0);
  deckSlab.castShadow = true;
  deckSlab.receiveShadow = true;
  grp.add(deckSlab);

  const railCount = Math.max(6, Math.floor((rawSpanW - 0.8) / 0.7));
  // 南半幅开敞浅灰水泥露台仅保留南缘围栏（对照航拍：北半幅为窄体封闭廊道）
  {
    const rzPos = spanD * 0.5 - 0.14;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(rawSpanW, 0.12, 0.16), mats.trimMat);
    topRail.position.set(0, archDeckY + 0.96, rzPos);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(rawSpanW, 0.14, 0.18), mats.trimMat);
    botRail.position.set(0, archDeckY + 0.25, rzPos);
    grp.add(topRail, botRail);
    for (let i = 0; i <= railCount; i += 1) {
      const bx = -rawSpanW * 0.46 + (i / railCount) * (rawSpanW * 0.92);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.66, 0.12), mats.trimMat);
      post.position.set(bx, archDeckY + 0.6, rzPos);
      grp.add(post);
    }
  }

  // 二层南半幅开敞浅灰水泥露台 + 北半幅窄体低矮封闭廊道（低于 7.6m 翼楼檐口）
  const southDeck = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.16, spanD * 0.64), new THREE.MeshStandardMaterial({ color: '#c4c8cc', roughness: 0.86 }));
  southDeck.position.set(0, archDeckY + 0.24, spanD * 0.20);
  southDeck.receiveShadow = true;
  grp.add(southDeck);

  const bridgeH = 1.85;
  const bridgeD = Math.max(2.3, spanD * 0.30);
  const bridgeZ = -spanD * 0.35;
  const bridgeGeo = new THREE.BoxGeometry(spanW, bridgeH, bridgeD);
  const bNorm = bridgeGeo.attributes.normal;
  const bUv = bridgeGeo.attributes.uv;
  for (let i = 0; i < bUv.count; i += 1) {
    if (Math.abs(bNorm.getZ(i)) > 0.7) {
      bUv.setX(i, bUv.getX(i) * (spanW / 7.2));
    } else if (Math.abs(bNorm.getX(i)) > 0.7) {
      bUv.setX(i, bUv.getX(i) * (bridgeD / 7.2));
    }
  }
  bUv.needsUpdate = true;
  const bridgeMesh = new THREE.Mesh(bridgeGeo, [mats.wallMat, mats.wallMat, mats.roofCapMat, mats.trimMat, mats.wallMat, mats.wallMat]);
  bridgeMesh.position.set(0, archDeckY + 0.18 + bridgeH * 0.5, bridgeZ);
  bridgeMesh.castShadow = true;
  bridgeMesh.receiveShadow = true;

  const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.18, 0.28, bridgeD + 0.48), mats.trimMat);
  bridgeRoof.position.set(0, archDeckY + 0.18 + bridgeH + 0.12, bridgeZ);
  bridgeRoof.castShadow = true;
  grp.add(bridgeMesh, bridgeRoof);

  return { group: grp, archMesh, bridgeMesh };
}

// 构建 015老化学馆 完整建筑群（三层主楼 + 两层东西翼楼 + 东西圆拱连廊 + 古典山花柱廊）
function buildOldChemComplex(bGroup, ring, height, plinthH, mats, darkPortalMat, archWallMat) {
  const mainRing = [ring[0], ring[1], ring[10], ring[11]];
  const westWingRing = [ring[16], ring[17], ring[18], ring[13], ring[14], ring[15]];
  const eastWingRing = [ring[4], ring[5], ring[6], ring[7], ring[8], ring[3]];
  // 估算：东西翼楼为两层红瓦坡顶建筑，高 7.6 米（对照 12号实景图与 21号航拍图）
  const wingHeight = 7.6;

  const mainPart = createExtrudedPart(mainRing, [], plinthH, height, mats);
  const westPart = createExtrudedPart(westWingRing, [], plinthH, wingHeight, mats);
  const eastPart = createExtrudedPart(eastWingRing, [], plinthH, wingHeight, mats);
  bGroup.add(
    mainPart.plinthMesh, mainPart.bodyMesh,
    westPart.plinthMesh, westPart.bodyMesh,
    eastPart.plinthMesh, eastPart.bodyMesh
  );

  // 檐口线脚与三段外挑陶红瓦坡屋顶（配浅白灰脊线、北檐通风口、东西翼半歇山小山花）
  const ridgeWhiteMat = new THREE.MeshStandardMaterial({ color: '#e6e4de', roughness: 0.74 });
  const ventWhiteMat = new THREE.MeshStandardMaterial({ color: '#edece7', roughness: 0.72 });
  const ridgeLen = (mainPart.obb.length * 1.04) - (mainPart.obb.width * 0.72);
  bGroup.add(createPerimeterBand(mainRing, height - 0.12, 0.42, 0.55, mats.trimMat));
  bGroup.add(createPerimeterBand(mainRing, plinthH + 3.45, 0.24, 0.36, mats.trimMat));
  const mainRoofWrap = new THREE.Group();
  mainRoofWrap.position.set(mainPart.obb.cx, height + 0.25, mainPart.obb.cz);
  mainRoofWrap.rotation.y = -mainPart.obb.angle;
  const mainRoof = createHipRoof(mainPart.obb.length * 1.04, mainPart.obb.width * 1.04, 4.0, mats.roofTileMat);
  mainRoofWrap.add(mainRoof);
  const mainRidge = new THREE.Mesh(new THREE.BoxGeometry(Math.max(4, ridgeLen), 0.28, 0.30), ridgeWhiteMat);
  mainRidge.position.set(0, 4.10, 0);
  mainRoofWrap.add(mainRidge);
  // 北檐口 6 个小型白色通风烟道口（对照航拍）
  for (let vi = 0; vi < 6; vi += 1) {
    const vx = -mainPart.obb.length * 0.38 + (vi / 5) * (mainPart.obb.length * 0.76);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.82, 0.62), ventWhiteMat);
    vent.position.set(vx, 1.35, -mainPart.obb.width * 0.34);
    mainRoofWrap.add(vent);
  }
  bGroup.add(mainRoofWrap);

  for (const [wRing, wPart] of [[westWingRing, westPart], [eastWingRing, eastPart]]) {
    bGroup.add(createPerimeterBand(wRing, wingHeight - 0.12, 0.38, 0.48, mats.trimMat));
    bGroup.add(createPerimeterBand(wRing, plinthH + 3.45, 0.22, 0.32, mats.trimMat));
    // 东西翼楼四坡红瓦屋顶（动态判定长轴防屋脊与山花穿模 Z-fighting）
    const wWrap = new THREE.Group();
    wWrap.position.set(wPart.obb.cx, wingHeight + 0.25, wPart.obb.cz);
    wWrap.rotation.y = -wPart.obb.angle;
    const wL = wPart.obb.length * 1.04;
    const wW = wPart.obb.width * 1.04;
    const wRoof = createHipRoof(wL, wW, 3.0, mats.roofTileMat);
    wWrap.add(wRoof);
    const wAlongX = wL >= wW;
    const wRidgeLen = Math.max(2.0, Math.abs(wL - wW) + 0.6);
    const wRidge = new THREE.Mesh(
      wAlongX ? new THREE.BoxGeometry(wRidgeLen, 0.26, 0.26) : new THREE.BoxGeometry(0.26, 0.26, wRidgeLen),
      ridgeWhiteMat
    );
    wRidge.position.set(0, 3.06, 0);
    wWrap.add(wRidge);
    for (const dir of [-1, 1]) {
      const miniGable = createPediment(3.2, 1.15, 0.44, mats.trimMat);
      const miniVent = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.48, 0.16), darkPortalMat);
      if (wAlongX) {
        const endX = dir * (wRidgeLen * 0.5 + 0.24);
        miniGable.rotation.y = Math.PI / 2;
        miniGable.position.set(endX, 1.92, 0);
        miniVent.rotation.y = Math.PI / 2;
        miniVent.position.set(endX + dir * 0.26, 2.24, 0);
      } else {
        const endZ = dir * (wRidgeLen * 0.5 + 0.24);
        miniGable.position.set(0, 1.92, endZ);
        miniVent.position.set(0, 2.24, endZ + dir * 0.26);
      }
      wWrap.add(miniGable, miniVent);
    }
    bGroup.add(wWrap);
  }

  // 南向古典三角山花柱廊（微凸 portD=1.2m，屋顶向北无缝丁字交接主屋脊，外墩 1F–3F 竖向 3 连窗）
  const southPorticoWrap = new THREE.Group();
  southPorticoWrap.position.set(mainPart.obb.cx, 0, mainPart.obb.cz);
  southPorticoWrap.rotation.y = -mainPart.obb.angle;
  const frontZ = mainPart.obb.width * 0.5 - 0.15;
  const portW = 19.2;
  const portD = 1.2;

  const porticoStoneMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#cec8bc'),
    bumpMap: getStoneBumpMap(),
    bumpScale: 0.045,
    roughness: 0.84,
    metalness: 0.02,
  }), 2.6, 0.62);

  const basePodium = new THREE.Mesh(new THREE.BoxGeometry(portW, 4.2, portD), porticoStoneMat);
  basePodium.position.set(0, 2.1, frontZ + portD * 0.5);
  basePodium.castShadow = true;
  basePodium.receiveShadow = true;
  southPorticoWrap.add(basePodium);

  // 2F–3F 柱廊后背清漆镜面天空反射玻璃（Clearcoat 物理蓝灰玻璃，消除纯黑死洞，呈现锐利天空云层反光）
  const winPaneMat = new THREE.MeshPhysicalMaterial({
    map: getReflectiveWindowTexture('#4f7898'),
    color: '#8ab0cb',
    roughness: 0.06,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    envMapIntensity: 2.5,
  });
  for (const ax of [-4.6, 0, 4.6]) {
    const archFrame = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.6, 0.38), porticoStoneMat);
    archFrame.position.set(ax, 1.75, frontZ + portD - 0.12);
    const archGlass = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.35, 0.42), winPaneMat);
    archGlass.position.set(ax, 1.75, frontZ + portD - 0.11);
    const archTop = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.42, 16), winPaneMat);
    archTop.rotation.x = Math.PI / 2;
    archTop.position.set(ax, 2.92, frontZ + portD - 0.11);
    const archM = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.45, 0.46), porticoStoneMat);
    archM.position.set(ax, 1.75, frontZ + portD - 0.10);
    southPorticoWrap.add(archFrame, archGlass, archTop, archM);
  }

  for (let s = 0; s < 3; s += 1) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(portW + 1.4 - s * 0.4, 0.26, 2.8 - s * 0.6), porticoStoneMat);
    step.position.set(0, 0.13 + s * 0.26, frontZ + portD + 1.4 - s * 0.3);
    step.receiveShadow = true;
    southPorticoWrap.add(step);
  }
  for (const bx of [-3.6, 3.6]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 12), porticoStoneMat);
    ball.position.set(bx, 0.42, frontZ + portD + 3.4);
    ball.castShadow = true;
    southPorticoWrap.add(ball);
  }

  // 2F 柱廊镂空竖杆栏板（顶扶手 + 底槛 + 间距 0.55m 竖向宝瓶柱，微暖深仿石色与背墙拉开层次）
  const balStoneMat = new THREE.MeshStandardMaterial({ map: getStoneTexture('#bcb5a8'), bumpMap: getStoneBumpMap(), bumpScale: 0.035, roughness: 0.84 });
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(portW - 4.4, 0.14, 0.28), balStoneMat);
  railTop.position.set(0, 5.06, frontZ + portD - 0.10);
  const railBot = new THREE.Mesh(new THREE.BoxGeometry(portW - 4.4, 0.18, 0.30), balStoneMat);
  railBot.position.set(0, 4.34, frontZ + portD - 0.10);
  southPorticoWrap.add(railTop, railBot);
  for (let bx = -(portW - 4.8) * 0.5; bx <= (portW - 4.8) * 0.5 + 0.01; bx += 0.55) {
    const balPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.14), balStoneMat);
    balPost.position.set(bx, 4.70, frontZ + portD - 0.10);
    southPorticoWrap.add(balPost);
  }

  // 2F–3F 柱廊后背实墙衬底 + 分格玻璃大窗（彻底消除与后墙程序窗重叠错影）
  const backWallSlab = new THREE.Mesh(new THREE.BoxGeometry(portW - 2.6, height - 4.2, 0.26), porticoStoneMat);
  backWallSlab.position.set(0, 4.2 + (height - 4.2) * 0.5, frontZ + 0.08);
  southPorticoWrap.add(backWallSlab);
  for (const wx of [-4.6, 0, 4.6]) {
    for (const wy of [6.2, 9.6]) {
      const bFrame = new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.35, 0.16), porticoStoneMat);
      bFrame.position.set(wx, wy, frontZ + 0.22);
      const bWin = new THREE.Mesh(new THREE.BoxGeometry(2.25, 2.05, 0.18), winPaneMat);
      bWin.position.set(wx, wy, frontZ + 0.25);
      const bMulV = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.08, 0.22), porticoStoneMat);
      bMulV.position.set(wx, wy, frontZ + 0.26);
      const bMulH = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.09, 0.22), porticoStoneMat);
      bMulH.position.set(wx, wy + 0.28, frontZ + 0.26);
      southPorticoWrap.add(bFrame, bWin, bMulV, bMulH);
    }
  }

  const colH = Math.max(5.6, height - 4.3);
  // 两侧通高仿石转角墩柱（加宽至 3.4m、深埋主墙内 1.2m，彻底封死东侧 2F–3F 竖缝）
  for (const side of [-1, 1]) {
    const endPier = new THREE.Mesh(new THREE.BoxGeometry(3.4, colH + 0.1, portD + 1.2), porticoStoneMat);
    endPier.position.set(side * (portW * 0.5 - 1.6), 4.2 + colH * 0.5, frontZ + portD * 0.5 - 0.5);
    endPier.castShadow = true;
    southPorticoWrap.add(endPier);
    for (const wy of [2.1, 6.2, 9.6]) {
      const ewFrame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.15, 0.18), porticoStoneMat);
      ewFrame.position.set(side * (portW * 0.5 - 1.6), wy, frontZ + portD + 0.10);
      const endWin = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.92, 0.22), winPaneMat);
      endWin.position.set(side * (portW * 0.5 - 1.6), wy, frontZ + portD + 0.12);
      const ewMul = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.25), porticoStoneMat);
      ewMul.position.set(side * (portW * 0.5 - 1.6), wy + 0.2, frontZ + portD + 0.13);
      southPorticoWrap.add(ewFrame, endWin, ewMul);
    }
  }
  for (const cx of [-2.4, 2.4]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.76, colH, 0.76), porticoStoneMat);
    col.position.set(cx, 4.2 + colH / 2, frontZ + portD - 0.35);
    col.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.35, 1.06), porticoStoneMat);
    cap.position.set(cx, 4.2 + colH - 0.18, frontZ + portD - 0.35);
    southPorticoWrap.add(col, cap);
  }

  const entab = new THREE.Mesh(new THREE.BoxGeometry(portW + 1.0, 1.0, portD + 0.8), porticoStoneMat);
  entab.position.set(0, height + 0.05, frontZ + portD * 0.5);
  entab.castShadow = true;
  southPorticoWrap.add(entab);

  // 山花三角墙位于坡顶正前方，高度略低于红瓦坡顶防止白角斜穿瓦面；内凹暖灰山花心带凸线脚
  const pedLen = mainPart.obb.width * 0.5 + portD - 0.2;
  const pediment = createPediment(portW + 1.2, 3.65, 0.45, porticoStoneMat);
  pediment.position.set(0, height + 0.42, frontZ + portD + 0.58);
  const pedRecess = createPediment(portW - 2.4, 2.35, 0.18, new THREE.MeshStandardMaterial({ color: '#c8c0b0', roughness: 0.82 }));
  pedRecess.position.set(0, height + 0.78, frontZ + portD + 0.80);
  southPorticoWrap.add(pediment, pedRecess);

  const pedRoof = createGableRoof(pedLen, portW + 1.0, 3.85, mats.roofTileMat, mats.trimMat);
  pedRoof.rotation.y = Math.PI / 2;
  pedRoof.position.set(0, height + 0.35, frontZ + portD + 0.35 - pedLen * 0.5);
  southPorticoWrap.add(pedRoof);
  const pedRidge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, pedLen + 0.2), ridgeWhiteMat);
  pedRidge.position.set(0, height + 4.24, frontZ + portD + 0.35 - pedLen * 0.5);
  southPorticoWrap.add(pedRidge);

  bGroup.add(southPorticoWrap);

  // 东西两侧二层连廊与圆拱过道（让南北道路从圆拱下穿行）
  const westCorr = createArchedCorridor(ring[18], ring[13], ring[19], ring[12], 8.2, mats, archWallMat);
  const eastCorr = createArchedCorridor(ring[2], ring[9], ring[3], ring[8], 7.2, mats, archWallMat);
  bGroup.add(westCorr.group, eastCorr.group);

  return {
    bodyMesh: mainPart.bodyMesh,
    highlightMeshes: [
      mainPart.bodyMesh,
      westPart.bodyMesh,
      eastPart.bodyMesh,
      westCorr.archMesh,
      westCorr.bridgeMesh,
      eastCorr.archMesh,
      eastCorr.bridgeMesh,
    ],
  };
}

// 跨校区共享建筑材质缓存：
// 墙体/屋顶/台基/檐口/装饰等按风格只创建一次并标记 shared，切校区时 disposeObject3D 保留它们，
// 使立面和屋顶贴图、以及 yzu_bldg_v3_* / yzu_roof_snow_v2 等着色器程序不会随旧校区销毁而重编译。
function markSharedMat(mat) {
  if (!mat.userData) mat.userData = {};
  mat.userData.shared = true;
  return mat;
}

const styleMaterialCache = new Map();
function getSharedStyleMaterials(styleKey) {
  if (styleMaterialCache.has(styleKey)) return styleMaterialCache.get(styleKey);
  const roofPbr = getRoofPBRMaps();
  const flatRoofBump = getFlatRoofBumpMap();
  const stoneBump = getStoneBumpMap();
  const pal = BUILDING_PALETTES[styleKey] || BUILDING_PALETTES.academic;
  const { map, emissiveMap, roughnessMap, normalMap } = getFacadeTextures(styleKey);
  const isModernStyle = styleKey === 'library' || styleKey === 'modern' || styleKey === 'slate_modern' || styleKey === 'taupe_modern';
  const wallMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map,
    emissive: new THREE.Color('#fff2d6'),
    emissiveMap,
    emissiveIntensity: 0.04,
    roughnessMap,
    roughness: 1.0,
    normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    metalness: 0.08,
    envMapIntensity: 1.95,
  }), 3.2, 0.56, {
    interiorMapping: true,
    cellWidth: styleKey === 'library' ? 1.8 : 2.4,
    coolRatio: isModernStyle ? 0.44 : 0.22,
  });

  const roofCapMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getFlatRoofTexture(pal.roof),
    bumpMap: flatRoofBump,
    bumpScale: 0.04,
    roughness: 0.86,
    metalness: 0.05,
  }), { minUp: 0.50, maxUp: 0.84, strength: 1.0 });
  const roofTileMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getRoofTexture(pal.roof),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.09,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.92,
    metalness: 0.06,
    envMapIntensity: 0.9,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.96 });
  const plinthMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.plinth),
    bumpMap: stoneBump,
    bumpScale: 0.05,
    roughness: 0.9,
  }), 0.85, 0.72);
  const trimMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.trim),
    bumpMap: stoneBump,
    bumpScale: 0.028,
    roughness: 0.78,
  }), { minUp: 0.72, maxUp: 0.92, strength: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.accent),
    roughness: 0.76,
  });
  const bundle = { wallMat, roofCapMat, roofTileMat, plinthMat, trimMat, accentMat, pal };
  for (const m of [wallMat, roofCapMat, roofTileMat, plinthMat, trimMat, accentMat]) markSharedMat(m);
  styleMaterialCache.set(styleKey, bundle);
  return bundle;
}

let sharedBaseBuildingMats = null;
function getSharedBaseBuildingMats() {
  if (sharedBaseBuildingMats) return sharedBaseBuildingMats;
  const roofPbr = getRoofPBRMaps();
  const stoneBump = getStoneBumpMap();
  // 物理清漆天空反光玻璃门厅（消除旧版深暗高金属材质导致 009大礼堂/036文体馆等入口门洞死黑）
  const darkPortalMat = markSharedMat(new THREE.MeshPhysicalMaterial({
    color: '#5a7890',
    map: getReflectiveWindowTexture('#4a6982', '#9ab8ce', 4, 3),
    roughness: 0.08,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.85,
  }));
  const gymBrickMat = markSharedMat(applyGroundContactAO(new THREE.MeshStandardMaterial({ color: '#9e453b', bumpMap: stoneBump, bumpScale: 0.05, roughness: 0.84 }), 2.4, 0.70));
  const solarMat = markSharedMat(new THREE.MeshStandardMaterial({ color: '#264466', roughness: 0.14, metalness: 0.62, envMapIntensity: 1.5 }));
  const dormRoofMat = markSharedMat(applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getRoofTexture('#4c545e'),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.08,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.9,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.96 }));
  const warmDormRoofMat = markSharedMat(applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getCrispTileRoofTexture('#8e7460'),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.08,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.80,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.94 }));
  const blueWaterTankMat = markSharedMat(applyRoofSnow(new THREE.MeshStandardMaterial({
    color: '#2a6fb5', roughness: 0.36, metalness: 0.18,
  }), { minUp: 0.52, maxUp: 0.84, strength: 0.85 }));
  const blueRoofMat = markSharedMat(applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getRoofTexture('#3973b8'),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.08,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.65,
    envMapIntensity: 1.1,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.86 }));
  const skylightMat = markSharedMat(new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(),
    roughness: 0.07,
    metalness: 0.45,
    envMapIntensity: 2.2,
  }));
  const archWallMat = markSharedMat(applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#a29c92'),
    bumpMap: stoneBump,
    bumpScale: 0.07,
    roughness: 0.86,
  }), 2.4, 0.70));
  const hvacMat = markSharedMat(new THREE.MeshStandardMaterial({ color: '#cfd5da', roughness: 0.65, metalness: 0.18 }));
  const hvacLouverMat = markSharedMat(new THREE.MeshStandardMaterial({ color: '#58626c', roughness: 0.72, metalness: 0.25 }));
  const acUnitMat = markSharedMat(new THREE.MeshStandardMaterial({ color: '#eceee9', roughness: 0.62, metalness: 0.12 }));
  sharedBaseBuildingMats = { darkPortalMat, gymBrickMat, solarMat, dormRoofMat, warmDormRoofMat, blueWaterTankMat, blueRoofMat, skylightMat, archWallMat, hvacMat, hvacLouverMat, acUnitMat };
  return sharedBaseBuildingMats;
}

let sharedNightLampMats = null;
function getSharedNightLampMats() {
  if (sharedNightLampMats) return sharedNightLampMats;
  const lampMat = markSharedMat(new THREE.MeshStandardMaterial({
    color: '#3e5262',
    emissive: '#ffb84d',
    emissiveMap: null,
    emissiveIntensity: 0.02,
    roughness: 0.24,
    metalness: 0.30,
  }));
  const haloMat = markSharedMat(new THREE.MeshBasicMaterial({
    map: getSoftGlowTexture(),
    color: '#ffd98a',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  sharedNightLampMats = { lampMat, haloMat };
  return sharedNightLampMats;
}

// 建筑底边柔化接触阴影（伪 AO）：沿每栋建筑真实轮廓向外生成一圈贴地渐隐条带，全部合并为 1 次绘制。
// 估算：条带宽 1.9m、最暗端不透明度 0.5，贴合 y≈0 的建筑周边地面。
function buildFootprintAoSkirt(rings, width = 1.9, y = 0.035) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (const ring of rings) {
    if (!ring || ring.length < 3) continue;
    // 去掉重复点与闭合重复点
    const pts = [];
    for (const p of ring) {
      const q = pts[pts.length - 1];
      if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3) pts.push([p[0], p[1]]);
    }
    if (pts.length > 2) {
      const a = pts[0];
      const b = pts[pts.length - 1];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3) pts.pop();
    }
    const n = pts.length;
    if (n < 3) continue;
    // 有向面积定外法线方向
    let area = 0;
    for (let i = 0; i < n; i += 1) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      area += p[0] * q[1] - q[0] * p[1];
    }
    const sign = area >= 0 ? 1 : -1;
    const edgeN = [];
    for (let i = 0; i < n; i += 1) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      const dx = q[0] - p[0];
      const dz = q[1] - p[1];
      const len = Math.hypot(dx, dz) || 1;
      edgeN.push([(sign * dz) / len, (-sign * dx) / len]);
    }
    const base = pos.length / 3;
    for (let i = 0; i < n; i += 1) {
      const prev = edgeN[(i - 1 + n) % n];
      const curr = edgeN[i];
      let mx = prev[0] + curr[0];
      let mz = prev[1] + curr[1];
      const ml = Math.hypot(mx, mz);
      if (ml < 1e-4) {
        mx = curr[0];
        mz = curr[1];
      } else {
        mx /= ml;
        mz /= ml;
      }
      // 斜接限幅，避免锐角处外缘尖刺
      const cosHalf = Math.max(0.35, mx * curr[0] + mz * curr[1]);
      const d = width / cosHalf;
      const p = pts[i];
      pos.push(p[0], y, p[1]);
      uv.push(0, 0);
      pos.push(p[0] + mx * d, y, p[1] + mz * d);
      uv.push(0, 1);
    }
    for (let i = 0; i < n; i += 1) {
      const a = base + i * 2;
      const b = base + ((i + 1) % n) * 2;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  if (pos.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  const mat = new THREE.MeshBasicMaterial({
    color: '#15171a',
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = '建筑接地接触阴影';
  mesh.renderOrder = 1;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export async function buildBuildings(parentGroup, data, heroBuilders = {}) {
  const buildingsGroup = new THREE.Group();
  buildingsGroup.name = '校园建筑群';
  parentGroup.add(buildingsGroup);

  const pickables = [];
  const facadeMaterials = [];
  const nightLightMats = [];
  const nightLightHalos = [];
  const nightPointLights = [];
  const buildingRecords = new Map();

  const roofPbr = getRoofPBRMaps();
  const stoneBump = getStoneBumpMap();
  const {
    darkPortalMat,
    gymBrickMat,
    solarMat,
    dormRoofMat,
    warmDormRoofMat,
    blueWaterTankMat,
    blueRoofMat,
    skylightMat,
    archWallMat,
    hvacMat,
    hvacLouverMat,
    acUnitMat,
  } = getSharedBaseBuildingMats();
  const solarPanelGeo = new THREE.BoxGeometry(3.2, 0.12, 2.2);
  const acSpots = [];
  const roofHvacSpots = [];
  const dormCollector = createDormDetailCollector();
  const campusName = data.元信息?.校区名称 || '';

  // Batch 9 乐高构件可用性原子开关（全部子网格就绪才启用 GLB 合批，否则完整保留原程序化构件）
  const blCanopyOk = hasB9Subs('entry_canopy_modern', ['frame', 'glass']);
  const blCapOk = hasB9Subs('column_capital_classic', ['capital', 'base']);
  const blBalOk = hasB9Subs('balustrade_stone_seg', ['rail', 'post']);

  // Three 绕 Y 旋转 ry 的局部点转世界平面坐标（wx = mx + lx cos ry + lz sin ry, wz = mz - lx sin ry + lz cos ry）
  const localToWorldXZ = (mx, mz, ry, lx, lz) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    return [mx + lx * c + lz * s, mz - lx * s + lz * c];
  };
  const ptInRingXZ = (x, z, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
      const xi = poly[i][0], zi = poly[i][1];
      const xj = poly[j][0], zj = poly[j][1];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-12) + xi) inside = !inside;
    }
    return inside;
  };

  // 门廊柱础/柱头（圆柱 r≈0.21m 精确配套，柱身底嵌柱础上承盘、顶嵌柱头颈圈）与两侧石栏杆（止于柱础后缘外，不穿柱础）
  function collectColumnBaseCapAndBalustrade(parent, mx, mz, ry, colHalfOff, colZ, colTopY, platTopY, platHalfW, balZ0, balZ1) {
    const scB = 0.66, scC = 0.76;
    const yBase0 = platTopY - 0.002;
    const yBaseTop = yBase0 + 0.34 * scB;
    const yCapBot = colTopY - 0.40 * scC;
    if (blCapOk) {
      for (const sx of [-1, 1]) {
        const cx = sx * colHalfOff;
        const [wx, wz] = localToWorldXZ(mx, mz, ry, cx, colZ);
        queueB9Sub(parent, 'column_capital_classic', 'base', [{ x: wx, y: yBase0, z: wz, rotY: ry, sx: scB, sy: scB, sz: scB }]);
        queueB9Sub(parent, 'column_capital_classic', 'capital', [{
          x: wx, y: yCapBot, z: wz, rotY: ry, sx: scC, sy: scC, sz: scC,
        }]);
      }
    }
    if (blBalOk) {
      const zEnd = Math.min(balZ1, colZ - 0.5 * scB - 0.12);
      if (zEnd - balZ0 >= 0.75) {
        for (const sx of [-1, 1]) {
          const [x0, z0] = localToWorldXZ(mx, mz, ry, sx * platHalfW, balZ0);
          const [x1, z1] = localToWorldXZ(mx, mz, ry, sx * platHalfW, zEnd);
          queueBalustradeRun(parent, x0, z0, x1, z1, platTopY);
        }
      }
    }
  }

  // 辅助：沿真实多边形外墙贴合构建带落地圆柱与石台阶的入口雨棚（严格随墙体法线旋转，杜绝脱体悬空）
  // Batch 9：入口雨棚采用 GLB 钢拉杆玻璃雨棚（frame/glass 双子网格），圆柱顶在雨棚前封口钢梁正下方，配古典柱础柱头与侧石栏杆
  function addGroundedPorticoOnWall(parent, ring, obb, width, depth, heightY, matsBundle, dirX = 0, dirZ = 1) {
    const edge = findWallEdgeFacing(ring, obb.cx, obb.cz, dirX, dirZ, 8);
    if (!edge) return;
    const pWrap = new THREE.Group();
    pWrap.position.set(edge.mx, 0, edge.mz);
    pWrap.rotation.y = edge.rotY;
    const clampedW = Math.min(width, Math.max(7.2, edge.len - 2.4));
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(clampedW, 0.48, depth), matsBundle.trimMat);
    canopy.position.set(0, heightY, depth * 0.48);
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    const sz = depth / 3.0;
    const zcLocal = -0.03 + 1.50 * sz;
    const zFrontBeam = zcLocal + 1.46 * sz;
    const colTopY = heightY - 0.02; // GLB 雨棚原点 y=heightY-1.16，钢梁底 y_local=1.14 → 梁底 heightY-0.02
    const colH = blCanopyOk ? colTopY : Math.max(2.6, heightY - 0.24);
    const colOffX = blCanopyOk ? Math.min(Math.max(2.2, clampedW * 0.40), 3.2 * (clampedW / 8.0)) : Math.max(2.2, clampedW * 0.42);
    const colZ = blCanopyOk ? zFrontBeam : depth * 0.82;

    let shaftYBot = 0, shaftYTop = colH, shaftH = colH;
    if (blCanopyOk && blCapOk) {
      shaftYBot = (0.42 - 0.002 + 0.34 * 0.66) - 0.012; // 柱础上承盘顶内 1.2cm
      shaftYTop = (colTopY - 0.40 * 0.76) + 0.03; // 柱头颈圈内部（颈圈 y∈[0,0.05]*scC）
      if (shaftYTop - shaftYBot < 1.8) {
        shaftYBot = 0.42; shaftYTop = colTopY;
      }
      shaftH = shaftYTop - shaftYBot;
    }

    for (const side of [-1, 1]) {
      const col = blCanopyOk
        ? new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, shaftH, 16), matsBundle.trimMat)
        : new THREE.Mesh(new THREE.BoxGeometry(0.42, shaftH, 0.42), matsBundle.trimMat);
      const cy = blCanopyOk ? (shaftYBot + shaftYTop) * 0.5 : shaftH * 0.5;
      col.position.set(side * colOffX, cy, colZ);
      col.castShadow = true;
      col.receiveShadow = true;
      pWrap.add(col);
    }
    const stepMat = blCanopyOk ? (getB9Material('planter_granite_box', 'stone') || matsBundle.plinthMat) : matsBundle.plinthMat;
    const step = new THREE.Mesh(new THREE.BoxGeometry(clampedW + 0.8, 0.42, depth + 0.6), stepMat);
    step.position.set(0, 0.21, depth * 0.5);
    step.receiveShadow = true;
    if (blCanopyOk) {
      const lowerStep = new THREE.Mesh(new THREE.BoxGeometry(clampedW + 2.0, 0.22, depth + 1.75), stepMat);
      lowerStep.position.set(0, 0.08, depth * 0.5 + 0.15);
      lowerStep.receiveShadow = true;
      lowerStep.castShadow = true;
      pWrap.add(lowerStep);
    }
    const doorH = Math.min(3.2, blCanopyOk ? (heightY - 0.93) : (colH - 0.35));
    const door = new THREE.Mesh(new THREE.BoxGeometry(Math.min(7.8, clampedW * 0.58), doorH, 0.35), darkPortalMat);
    door.position.set(0, doorH * 0.5 + 0.38, 0.16);
    if (!blCanopyOk) pWrap.add(canopy);
    pWrap.add(step, door);
    if (blCanopyOk) pWrap.userData.b9PreciseCanopy = true;
    parent.add(pWrap);
    if (blCanopyOk) {
      const [wx, wz] = localToWorldXZ(edge.mx, edge.mz, edge.rotY, 0, zcLocal);
      queueB9Unit(parent, 'entry_canopy_modern', [{
        x: wx, y: heightY - 1.16, z: wz, rotY: edge.rotY, sx: clampedW / 8.0, sy: 1, sz,
      }]);
    }
    collectColumnBaseCapAndBalustrade(
      parent, edge.mx, edge.mz, edge.rotY, colOffX, colZ, colTopY, 0.42,
      (clampedW + 0.8) * 0.5 - 0.16, 0.45, depth + 0.05
    );
  }

  let lastYieldAt = performance.now();
  const b9BldRecords = [];
  const b9Root = new THREE.Group();
  b9Root.name = 'b9_arch_lego';
  buildingsGroup.add(b9Root);
  const aoRings = [];
  // 自动筛选每校区最多 6 栋可损毁演练建筑（近中心优质候选：最多 2 栋低矮 + 4 栋中层）
  const collapsibleIds = new Set();
  const collapsibleBuildings = [];
  {
    let sumX = 0;
    let sumZ = 0;
    let cnt = 0;
    for (const b of data.建筑) {
      const r = b.轮廓;
      if (!r || r.length < 3) continue;
      const c = ringCenter(r);
      sumX += c.x;
      sumZ += c.z;
      cnt += 1;
    }
    const campusCx = cnt > 0 ? sumX / cnt : 0;
    const campusCz = cnt > 0 ? sumZ / cnt : 0;
    const allValid = [];
    for (const b of data.建筑) {
      const r = b.轮廓;
      if (!r || r.length < 3) continue;
      const c = ringCenter(r);
      allValid.push({
        b,
        dist: Math.hypot(c.x - campusCx, c.z - campusCz),
        h: b.高度米 || 14.4,
        name: b.名称 || '',
      });
    }
    let pool = allValid.filter((x) => !x.b.核心地标);
    if (pool.length < 4) {
      pool = allValid.filter((x) => !/图书馆|老化学楼/.test(x.name) && x.h <= 26);
    }
    pool.sort((a, b) => a.dist - b.dist);
    const chosen = new Set();
    let lowCount = 0;
    let midCount = 0;
    for (const x of pool) {
      if (chosen.size >= 6) break;
      if (x.h <= 11) {
        if (lowCount < 2) {
          chosen.add(x.b);
          lowCount += 1;
        }
      } else if (x.h > 11 && x.h <= 26) {
        if (midCount < 4) {
          chosen.add(x.b);
          midCount += 1;
        }
      }
    }
    for (const x of pool) {
      if (chosen.size >= 6) break;
      if (!chosen.has(x.b)) chosen.add(x.b);
    }
    for (const b of chosen) collapsibleIds.add(b.OSMid);
  }
  for (const building of data.建筑) {
    const styleKey = building.风格 || 'academic';
    const mats = getSharedStyleMaterials(styleKey);
    if (!facadeMaterials.includes(mats.wallMat)) facadeMaterials.push(mats.wallMat);
    const bGroup = new THREE.Group();
    bGroup.name = building.名称 || building.OSMid;

    const ring = building.轮廓;
    if (ring && ring.length >= 3) aoRings.push(ring);
    const height = building.高度米 || 14.4;
    const plinthH = 0.72; // 估算：台基高 0.72 米
    const obb = computeOrientedBox(ring);
    const bnd = ringBounds(ring);
    const topY = height;
    const fillRatio = ringArea(ring) / Math.max(1, obb.length * obb.width);
    const rawRoof = building.屋顶 || 'flat_parapet';
    const roofType = (rawRoof === 'hip' || rawRoof === 'gable' || rawRoof === 'dorm_hip' || rawRoof === 'blue_shed' || rawRoof === 'dorm_solar') && fillRatio < 0.74
      ? 'flat_parapet'
      : rawRoof;
    const extras = new Set(building.附属构件 || []);
    const roofAvoidLocal = []; // 本栋屋顶机房平面尺寸避让（供水箱太阳能组合落点避开）

    let bodyMesh = null;
    let highlightMeshes = null;
    let heroTopY = null;

    const bName = building.名称 || '';
    const campusId = data.元信息?.校区id || '';
    let heroRes = null;

    if ((extras.has('old_chem_arches') || roofType === 'historic_tri') && ring.length === 20) {
      heroRes = buildOldChemComplex(bGroup, ring, height, plinthH, mats, darkPortalMat, archWallMat);
    } else if (campusId === 'hehuachi') {
      if (bName.includes('005教学主楼')) {
        heroRes = heroBuilders.buildHehuachiMainTowerComplex(bGroup, ring, mats, darkPortalMat, roofPbr, stoneBump);
        heroTopY = 63.0;
      } else if (bName.includes('002逸夫图书馆')) {
        heroRes = heroBuilders.buildHehuachiYifuLibrary(bGroup, ring, mats, darkPortalMat, roofPbr, stoneBump);
        heroTopY = 32.0;
      } else if (bName.includes('001大学生活动中心')) {
        heroRes = heroBuilders.buildHehuachiActivityCenter(bGroup, ring, mats, darkPortalMat, roofPbr, stoneBump);
        heroTopY = 25.0;
      } else if (bName.includes('004行政楼')) {
        heroRes = heroBuilders.buildHehuachiAdminBuilding(bGroup, ring, mats, darkPortalMat, roofPbr, stoneBump);
        heroTopY = 26.5;
      } else if (bName.includes('018体育馆')) {
        heroRes = heroBuilders.buildHehuachiGymComplex(bGroup, ring, mats, darkPortalMat, stoneBump);
        heroTopY = 24.0;
      } else if (bName.includes('016中心食堂')) {
        heroRes = heroBuilders.buildHehuachiCenterCanteen(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 16.0;
      } else if (bName.includes('003校友馆')) {
        heroRes = heroBuilders.buildHehuachiAlumniHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 14.2;
      } else if (bName.includes('012学生宿舍1#')) {
        heroRes = heroBuilders.buildHehuachiDorm(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { code: '012', label: '012 学生宿舍 1#', entrySide: 'west' });
        heroTopY = 20.8;
      } else if (bName.includes('013学生宿舍2#')) {
        heroRes = heroBuilders.buildHehuachiDorm(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { code: '013', label: '013 学生宿舍 2#', entrySide: 'east' });
        heroTopY = 20.8;
      } else if (bName.includes('014学生宿舍3#')) {
        heroRes = heroBuilders.buildHehuachiDorm(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { code: '014', label: '014 学生宿舍 3#', entrySide: 'west' });
        heroTopY = 20.8;
      } else if (bName.includes('015学生宿舍4#')) {
        heroRes = heroBuilders.buildHehuachiDorm(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { code: '015', label: '015 学生宿舍 4#', entrySide: 'east' });
        heroTopY = 20.8;
      } else if (bName.includes('007教师公寓')) {
        heroRes = heroBuilders.buildHehuachiFacultyApt(bGroup, ring, obb, mats, darkPortalMat, { code: '007' });
        heroTopY = 17.5;
      } else if (bName.includes('008教师公寓')) {
        heroRes = heroBuilders.buildHehuachiFacultyApt(bGroup, ring, obb, mats, darkPortalMat, { code: '008' });
        heroTopY = 17.5;
      } else if (bName.includes('009点式楼')) {
        heroRes = heroBuilders.buildHehuachiPointApt009(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 20.5;
      } else if (bName.includes('010教育超市')) {
        heroRes = heroBuilders.buildHehuachiSupermarket010(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 5.6;
      } else if (bName.includes('011食堂锅炉房及办公室')) {
        heroRes = heroBuilders.buildHehuachiBoiler011(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 7.8;
      } else if (bName.includes('019体育器材室')) {
        heroRes = heroBuilders.buildHehuachiSportsEquip019(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 4.2;
      } else if (bName.includes('运输中心办公楼')) {
        heroRes = heroBuilders.buildHehuachiTransportOffice(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 8.2;
      } else if (bName.includes('运输中心驾校')) {
        heroRes = heroBuilders.buildHehuachiTransportShed(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { variant: 'driving' });
        heroTopY = 5.6;
      } else if (bName.includes('运输中心仓库')) {
        heroRes = heroBuilders.buildHehuachiTransportShed(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { variant: 'warehouse' });
        heroTopY = 5.6;
      } else if (bName.includes('运输中心修理厂')) {
        heroRes = heroBuilders.buildHehuachiTransportShed(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { variant: 'garage' });
        heroTopY = 6.4;
      }
    } else if (campusId === 'yangzijin') {
      if (bName.includes('014昭文图书馆')) {
        heroRes = heroBuilders.buildZhaowenLibraryComplex(bGroup, obb, darkPortalMat, stoneBump);
        heroTopY = 28.5;
      } else if (bName.includes('016文津楼')) {
        heroRes = heroBuilders.buildYangzijinWenjinBuilding(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 22.0;
      } else if (bName.includes('036文体馆')) {
        heroRes = heroBuilders.buildYangzijinSportsCenter(bGroup, obb, darkPortalMat, stoneBump);
        heroTopY = 20.5;
      } else if (bName.includes('019润园')) {
        heroRes = heroBuilders.buildYangzijinRunyuanCanteen(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 14.5;
      } else if (bName.includes('035津园')) {
        heroRes = heroBuilders.buildYangzijinJinyuanCanteen(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 14.5;
      } else if (bName.includes('011文荟楼')) {
        heroRes = heroBuilders.buildYangzijinWenhui011(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 26.5;
      } else if (bName.includes('012文萃楼')) {
        heroRes = heroBuilders.buildYangzijinWencuiBuilding(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 23.0;
      } else if (bName.includes('015笃行北楼')) {
        heroRes = heroBuilders.buildYangzijinDuxingBuilding(bGroup, ring, obb, mats, darkPortalMat, stoneBump, { isNorth: true });
        heroTopY = 21.0;
      } else if (bName.includes('015笃行南楼')) {
        heroRes = heroBuilders.buildYangzijinDuxingBuilding(bGroup, ring, obb, mats, darkPortalMat, stoneBump, { isNorth: false });
        heroTopY = 21.0;
      } else if (bName.includes('013力行楼')) {
        heroRes = heroBuilders.buildYangzijinCollegeHall(bGroup, ring, obb, mats, darkPortalMat, stoneBump, { frontDir: -1, label: '力行楼' });
        heroTopY = 22.8;
      } else if (bName.includes('006学行楼')) {
        heroRes = heroBuilders.buildYangzijinCollegeHall(bGroup, ring, obb, mats, darkPortalMat, stoneBump, { frontDir: 1, label: '学行楼' });
        heroTopY = 22.5;
      } else if (bName.includes('005知行楼')) {
        heroRes = heroBuilders.buildYangzijinCollegeHall(bGroup, ring, obb, mats, darkPortalMat, stoneBump, { frontDir: -1, label: '知行楼' });
        heroTopY = 22.5;
      } else if (bName.includes('007向学楼')) {
        heroRes = heroBuilders.buildYangzijinXiangxue007(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 20.5;
      } else if (bName.includes('008立学楼')) {
        heroRes = heroBuilders.buildYangzijinLixue008(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 13.5;
      } else if (bName.includes('009笃学楼')) {
        heroRes = heroBuilders.buildYangzijinDuxue009(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 20.5;
      } else if (bName.includes('010博学楼')) {
        heroRes = heroBuilders.buildYangzijinBoxue010(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 20.5;
      } else if (bName.includes('020实学楼')) {
        heroRes = heroBuilders.buildYangzijinShixue020(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 20.5;
      } else if (bName.includes('021恒学楼')) {
        heroRes = heroBuilders.buildYangzijinHengxue021(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 31.0;
      } else if (bName.includes('029浴室')) {
        heroRes = heroBuilders.buildYangzijinBathhouse029(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 18.2;
      } else if (/^03[1-4]沁苑/.test(bName)) {
        heroRes = heroBuilders.buildYangzijinQinyuanDorm(bGroup, ring, obb, mats, darkPortalMat, roofPbr, bName);
        heroTopY = 26.8;
      } else if (/^02[4-7]驿苑/.test(bName)) {
        heroRes = heroBuilders.buildYangzijinYiyuanVaultDorm(bGroup, ring, obb, mats, darkPortalMat, bName, { isIntl: false });
        heroTopY = 24.8;
      } else if (bName.includes('017留学生公寓') || bName.includes('018留学生公寓')) {
        heroRes = heroBuilders.buildYangzijinYiyuanVaultDorm(bGroup, ring, obb, mats, darkPortalMat, bName, { isIntl: true });
        heroTopY = 24.6;
      } else if (/^(037|038|039|040)驿苑/.test(bName)) {
        heroRes = heroBuilders.buildYangzijinYiyuanFlatDorm(bGroup, ring, obb, mats, darkPortalMat, bName);
        heroTopY = 25.2;
      } else if (bName.includes('003配电房')) {
        heroRes = heroBuilders.buildYangzijinSubstation003(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 9.2;
      }
    } else if (campusId === 'shouxi') {
      if (bName.includes('039敬文图书馆')) {
        heroRes = heroBuilders.buildShouxiJingwenLibrary(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 20.5;
      } else if (bName.includes('017体育馆')) {
        heroRes = heroBuilders.buildShouxiGym(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 14.5;
      } else if (bName.includes('025食堂')) {
        heroRes = heroBuilders.buildShouxiCanteen(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 14.8;
      } else if (bName.includes('043东苑餐厅')) {
        heroRes = heroBuilders.buildShouxiDongyuanCanteen(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 10.5;
      } else if (bName.includes('007化学化工学院')) {
        heroRes = heroBuilders.buildShouxiChemistryHall(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 22.5;
      } else if (bName.includes('022文科楼')) {
        heroRes = heroBuilders.buildShouxiTwinBrickHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { label: '文 科 楼', railColor: '#f0eee8' });
        heroTopY = 15.5;
      } else if (bName.includes('023理科楼')) {
        heroRes = heroBuilders.buildShouxiTwinBrickHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { label: '理 科 楼', railColor: '#a8473b' });
        heroTopY = 15.5;
      } else if (bName.includes('065教育科学院')) {
        heroRes = heroBuilders.buildShouxiEduScienceHall(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 14.0;
      } else if (bName.includes('036藤花馆')) {
        heroRes = heroBuilders.buildShouxiTenghuaHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 12.0;
      } else if (bName.includes('037林芳馆')) {
        heroRes = heroBuilders.buildShouxiLinfangHall(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 9.4;
      } else if (bName.includes('020虹桥专家楼') && !bName.includes('餐厅')) {
        heroRes = heroBuilders.buildShouxiHongqiaoHotel(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 15.6;
      } else if (bName.includes('021虹桥专家楼餐厅')) {
        heroRes = heroBuilders.buildShouxiHongqiaoRestaurant021(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 12.2;
      } else if (bName.includes('038原数学楼') || bName.includes('040原外语楼') || bName.includes('044原历史楼') || bName.includes('045中文楼')) {
        heroRes = heroBuilders.buildShouxiHistoricCourtyard(bGroup, ring, obb, mats, darkPortalMat, roofPbr, {
          is044: bName.includes('044'),
          code: bName.slice(0, 3),
        });
        heroTopY = 11.4;
      } else if (bName.includes('027人防会堂')) {
        heroRes = heroBuilders.buildShouxiAuditorium027(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 9.5;
      } else if (bName.includes('094浴室')) {
        heroRes = heroBuilders.buildShouxiBathhouse094(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 11.4;
      } else if (bName.includes('011化工科研楼')) {
        heroRes = heroBuilders.buildShouxiChemLab011(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 8.4;
      } else if (bName.includes('018原体育楼')) {
        heroRes = heroBuilders.buildShouxiOldGym018(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 20.5;
      } else if (bName.includes('028原电教楼')) {
        heroRes = heroBuilders.buildShouxiEduTech028(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 14.0;
      } else if (bName.includes('058外籍专家楼') || bName.includes('059外籍专家楼')) {
        heroRes = heroBuilders.buildShouxiExpertVilla(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { is059: bName.includes('059') });
        heroTopY = 9.8;
      } else if (bName.includes('005原总务楼')) {
        heroRes = heroBuilders.buildShouxiAdmin005(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 9.6;
      } else if (!bName.startsWith('念泗') && bName.includes('学生公寓')) {
        heroRes = heroBuilders.buildShouxiStudentDorm(bGroup, ring, obb, building, mats, darkPortalMat, roofPbr);
        heroTopY = (building.层数 || 4) * 3.1 + 3.0;
      } else if (bName.includes('教工宿舍')) {
        heroRes = heroBuilders.buildShouxiFacultyDorm(bGroup, ring, obb, building, mats, darkPortalMat, roofPbr);
        heroTopY = (building.层数 || 4) * 3.0 + 2.5;
      } else if (bName.includes('056商经楼')) {
        heroRes = heroBuilders.buildShouxiShangjing056(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 25.5;
      } else if (bName.includes('057物理楼')) {
        heroRes = heroBuilders.buildShouxiPhysics057(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 24.5;
      } else if (bName.includes('008教学楼')) {
        heroRes = heroBuilders.buildShouxiTeaching008(bGroup, ring, obb, mats, darkPortalMat, roofPbr, stoneBump);
        heroTopY = 21.5;
      } else if (bName.includes('念泗1#')) {
        heroRes = heroBuilders.buildShouxiNiansi01(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 24.5;
      } else if (bName.includes('念泗2#') || bName.includes('念泗3#') || bName.includes('念泗4#')) {
        heroRes = heroBuilders.buildShouxiNiansiDorm(bGroup, ring, obb, mats, darkPortalMat, bName);
        heroTopY = 24.5;
      } else if (bName.includes('念泗5#')) {
        heroRes = heroBuilders.buildShouxiNiansi05(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 10.6;
      }
    } else if (campusId === 'wenhuilu') {
      if (bName.includes('024校史馆')) {
        heroRes = heroBuilders.buildWenhuiluHistoryHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr, stoneBump);
        heroTopY = 11.5;
      } else if (bName.includes('009大礼堂')) {
        heroRes = heroBuilders.buildWenhuiluGrandHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr, stoneBump);
        heroTopY = 15.5;
      } else if (bName.includes('068生命科学大楼')) {
        heroRes = heroBuilders.buildWenhuiluLifeScienceComplex(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 26.0;
      } else if (bName.includes('040体育馆')) {
        heroRes = heroBuilders.buildWenhuiluGym(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 12.5;
      } else if (bName.includes('023教学楼')) {
        heroRes = heroBuilders.buildWenhuiluTeaching023(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 21.5;
      } else if (bName.includes('056食堂')) {
        heroRes = heroBuilders.buildWenhuiluCanteen056(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 11.5;
      } else if (bName.includes('017田园餐厅')) {
        heroRes = heroBuilders.buildWenhuiluTianyuanCanteen(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 12.0;
      } else if (bName.includes('015原图书馆南楼')) {
        heroRes = heroBuilders.buildWenhuiluOldLibSouth015(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 14.5;
      } else if (bName.includes('020音乐学院行政楼')) {
        heroRes = heroBuilders.buildWenhuiluMusicHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 12.8;
      } else if (bName.includes('034动物医院')) {
        heroRes = heroBuilders.buildWenhuiluAnimalHospital(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 17.8;
      } else if (bName.includes('029农牧实验楼')) {
        heroRes = heroBuilders.buildWenhuiluAgriLab(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 21.0;
      } else if (bName.includes('021生技科研楼')) {
        heroRes = heroBuilders.buildWenhuiluBiotech021(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 21.5;
      } else if (bName.includes('028动科楼')) {
        heroRes = heroBuilders.buildWenhuiluAnimalSci028(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 11.8;
      } else if (bName.includes('071牛奶加工厂')) {
        heroRes = heroBuilders.buildWenhuiluDairy071(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 11.2;
      } else if (bName.includes('标本馆')) {
        heroRes = heroBuilders.buildWenhuiluSpecimenHall(bGroup, ring, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 10.6;
      } else if (bName.includes('003南门邮局')) {
        heroRes = heroBuilders.buildWenhuiluPostOffice003(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 6.8;
      } else if (bName.includes('005幼儿园')) {
        heroRes = heroBuilders.buildWenhuiluKindergarten005(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 12.8;
      } else if (bName.includes('007国际联合实验楼')) {
        heroRes = heroBuilders.buildWenhuiluIntlLab007(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 26.2;
      } else if (bName.includes('008生技楼')) {
        heroRes = heroBuilders.buildWenhuiluBiotech008(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 26.8;
      } else if (bName.includes('010植保楼')) {
        heroRes = heroBuilders.buildWenhuiluPlantProt010(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 17.2;
      } else if (bName.includes('016院士楼')) {
        heroRes = heroBuilders.buildWenhuiluAcademicianLiu016(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 10.6;
      } else if (bName.includes('022推广楼')) {
        heroRes = heroBuilders.buildWenhuiluExtension022(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 12.6;
      } else if (bName.includes('025测试中心楼')) {
        heroRes = heroBuilders.buildWenhuiluTestingCenter025(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 27.8;
      } else if (bName.includes('026农学楼')) {
        heroRes = heroBuilders.buildWenhuiluAgronomy026(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 11.6;
      } else if (bName.includes('027院士楼')) {
        heroRes = heroBuilders.buildWenhuiluAcademicianZhang027(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 12.0;
      } else if (bName.includes('078禽业楼')) {
        heroRes = heroBuilders.buildWenhuiluPoultry078(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 10.6;
      } else if (bName.includes('045田径场看台')) {
        heroRes = heroBuilders.buildWenhuiluTrackStand045(bGroup, ring, obb, mats);
        heroTopY = 15.8;
      } else if (bName.includes('043智能温室') || bName.includes('常温温室')) {
        heroRes = heroBuilders.buildWenhuiluGreenhouse043(bGroup, ring, obb, mats);
        heroTopY = 5.4;
      } else if (/^(047|048|049|050|051|052|053|054|055|058|079|080|081|082|083|084|085|086|087|088|089)/.test(bName)) {
        heroRes = heroBuilders.buildWenhuiluDormCluster(bGroup, ring, obb, mats, darkPortalMat, roofPbr, bName);
        heroTopY = 24.5;
      } else if (bName.includes('苏农五村')) {
        heroRes = heroBuilders.buildWenhuiluSunongBlock(bGroup, ring, obb, mats, darkPortalMat, roofPbr, bName);
        heroTopY = 21.8;
      } else if (bName.includes('032方定一') || bName.includes('033微生物') || bName.includes('038P2') || bName.includes('065水泵实验室') || bName.includes('090科技产业') || bName.includes('植保楼东实验室')) {
        heroRes = heroBuilders.buildWenhuiluMinorLab(bGroup, ring, obb, mats, darkPortalMat, roofPbr, bName);
        heroTopY = bName.includes('065') ? 21.8 : 12.4;
      }
    } else if (campusId === 'jiangyangbei') {
      if (bName.includes('005新教学楼')) {
        heroRes = heroBuilders.buildJybNewTeachingComplex(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 30.5;
      } else if (bName.includes('016留学生教学楼')) {
        heroRes = heroBuilders.buildJybIntlTeaching016(bGroup, ring, obb, mats, darkPortalMat, roofPbr, stoneBump);
        heroTopY = 12.0;
      } else if (bName.includes('017图书馆')) {
        heroRes = heroBuilders.buildJybLibrary017(bGroup, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 16.5;
      } else if (bName.includes('019医学院综合楼')) {
        heroRes = heroBuilders.buildJybMedicalComplex019(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 38.0;
      } else if (bName.includes('006办公楼')) {
        heroRes = heroBuilders.buildJybOffice006(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 14.0;
      } else if (bName.includes('038食堂')) {
        heroRes = heroBuilders.buildJybCanteen038(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 12.0;
      } else if (bName.includes('011解剖楼')) {
        heroRes = heroBuilders.buildJybAnatomyHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 10.6;
      } else if (bName.includes('010药学实验楼')) {
        heroRes = heroBuilders.buildJybPharmacyLab(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 17.5;
      } else if (bName.includes('002行园')) {
        heroRes = heroBuilders.buildJybXingyuan002(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 18.2;
      } else if (bName.includes('007实验动物楼')) {
        heroRes = heroBuilders.buildJybAnimalLab007(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 10.5;
      } else if (bName.includes('028医学院科研楼')) {
        heroRes = heroBuilders.buildJybMedLab028(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 23.8;
      } else if (bName.includes('045医疗中心楼')) {
        heroRes = heroBuilders.buildJybMedCenter045(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 16.8;
      } else if (bName.includes('013护理实验楼')) {
        heroRes = heroBuilders.buildJybDunxing013(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 10.6;
      } else if (bName.includes('021医学院学生活动中心')) {
        heroRes = heroBuilders.buildJybActivity021(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 10.2;
      } else if (bName.includes('004毓贤楼')) {
        heroRes = heroBuilders.buildJybYuxian004(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 16.8;
      } else if (bName.includes('008仓库')) {
        heroRes = heroBuilders.buildJybPingpong008(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 7.6;
      } else if (bName.includes('014综合楼')) {
        heroRes = heroBuilders.buildJybComplex014(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 12.6;
      } else if (bName.includes('023第三幼儿园')) {
        heroRes = heroBuilders.buildJybKindergarten023(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 11.4;
      } else if (bName.includes('009护理学院活动室') || bName.includes('003文印') || bName.includes('033移动营业厅') || bName.includes('044浴室') || bName.includes('单身教工宿舍')) {
        heroRes = heroBuilders.buildJybMinorGroup(bGroup, ring, obb, mats, darkPortalMat, roofPbr, bName);
        heroTopY = bName.includes('单身') ? 6.8 : (bName.includes('003') ? 12.0 : 9.6);
      } else if (bName.includes('030学生公寓') || bName.includes('031留学生公寓') || bName.includes('032学生公寓') || bName.includes('041科研实验楼') || bName.includes('042学生公寓') || bName.includes('043学生公寓') || bName.includes('教工宿舍') || bName.includes('工专宿舍') || bName.includes('曙光西苑')) {
        heroRes = heroBuilders.buildJybDormGroup(bGroup, ring, obb, mats, darkPortalMat, bName);
        heroTopY = bName.includes('032') ? 18.6 : (bName.includes('曙光') ? 18.2 : (bName.includes('教工') ? 14.8 : (bName.includes('工专') ? 11.4 : 22.0)));
      }
    } else if (campusId === 'jiangyangnan') {
      if (bName.includes('004老教学楼')) {
        heroRes = heroBuilders.buildJynOldTeachingComplex(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 16.5;
      } else if (bName.includes('013原图书馆')) {
        heroRes = heroBuilders.buildJynOldLibrary013(bGroup, obb, mats, darkPortalMat, stoneBump);
        heroTopY = 17.5;
      } else if (bName.includes('018工程馆')) {
        heroRes = heroBuilders.buildJynEngineeringHall018(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 21.0;
      } else if (bName.includes('025教学楼')) {
        heroRes = heroBuilders.buildJynTeaching025(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 28.5;
      } else if (bName.includes('020原体育馆')) {
        heroRes = heroBuilders.buildJynOldGym020(bGroup, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 12.5;
      } else if (bName.includes('036食堂')) {
        heroRes = heroBuilders.buildJynCanteen036(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 14.8;
      } else if (bName.includes('021水工试验大厅')) {
        heroRes = heroBuilders.buildJynHydraulicHall(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 13.5;
      } else if (bName.includes('022水利行政楼')) {
        heroRes = heroBuilders.buildJynHydraulicAdmin(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 17.5;
      } else if (bName.includes('017美术学院设计楼')) {
        heroRes = heroBuilders.buildJynArtDesignHall(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 22.0;
      } else if (bName.includes('019马院行政楼')) {
        heroRes = heroBuilders.buildJynMarxAdmin019(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 11.5;
      } else if (bName.includes('050水文大厅')) {
        heroRes = heroBuilders.buildJynHydrology050(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 10.2;
      } else if (bName.includes('016美术学院行政楼')) {
        heroRes = heroBuilders.buildJynArtAdmin016(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 11.8;
      } else if (bName.includes('012原工会楼')) {
        heroRes = heroBuilders.buildJynOldUnion012(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 8.6;
      } else if (bName.includes('014保卫处办公楼')) {
        heroRes = heroBuilders.buildJynSecurity014(bGroup, ring, obb, mats, darkPortalMat);
        heroTopY = 18.8;
      } else if (bName.includes('023原医务楼') || bName.includes('024离退办')) {
        heroRes = heroBuilders.buildJynMedicalRetire023_024(bGroup, ring, obb, mats, darkPortalMat, bName);
        heroTopY = 8.4;
      } else if (bName.includes('047原女单宿舍')) {
        heroRes = heroBuilders.buildJynOldWomenDorm047(bGroup, ring, obb, mats, darkPortalMat, roofPbr);
        heroTopY = 9.8;
      } else if (bName.includes('学生公寓')) {
        heroRes = heroBuilders.buildJynStudentDormGroup(bGroup, ring, obb, mats, darkPortalMat, bName);
        heroTopY = bName.includes('031') ? 15.2 : (bName.includes('029') || bName.includes('030') || bName.includes('051') ? 18.8 : 21.8);
      } else if (bName.includes('水院宿舍') || bName.includes('号楼') || bName.includes('东平房') || bName.includes('花房') || bName.includes('035浴室')) {
        heroRes = heroBuilders.buildJynWaterDormGroup(bGroup, ring, obb, mats, darkPortalMat, roofPbr, bName);
        heroTopY = bName.includes('花房') ? 5.6 : (bName.includes('东平房') || bName.includes('035') ? 9.0 : 19.0);
      }
    }

    if (heroRes) {
      bodyMesh = heroRes.bodyMesh;
      highlightMeshes = heroRes.highlightMeshes;
      if (heroRes.extraWallMat) facadeMaterials.push(heroRes.extraWallMat);
      if (Array.isArray(heroRes.extraWallMats)) facadeMaterials.push(...heroRes.extraWallMats);
    } else {
      const part = createExtrudedPart(ring, building.内院, plinthH, height, mats);
      bodyMesh = part.bodyMesh;
      highlightMeshes = [bodyMesh];
      bGroup.add(part.plinthMesh, bodyMesh);

      // 3. 严格沿真实多边形边界生成的檐口线脚与立面真 3D 凹凸构件（永不穿模或悬空！）
      bGroup.add(createPerimeterBand(ring, topY - 0.12, 0.42, 0.55, mats.trimMat));

      // 多层建筑加一道一层顶部建筑腰线 + 真 3D 逐层窗台线脚与竖向结构壁柱，打破平贴纸盒感
      if ((building.层数 || 3) >= 2 && ring.length <= 28) {
        if ((building.层数 || 3) >= 3) {
          bGroup.add(createPerimeterBand(ring, plinthH + 3.45, 0.24, 0.38, mats.trimMat));
        }
        const relief = createFacade3DRelief(ring, plinthH, height, building.层数 || 3, mats.trimMat);
        if (relief) bGroup.add(relief);
      }

      if (roofType === 'hip') {
        // 四坡瓦屋顶（凹形/L/U 型轮廓自动分区贴合屋脊，规避凹院悬挑穿帮）
        if (fillRatio < 0.78 && ring.length >= 6) {
          const roof = createPolygonHipRoof(ring, obb, 3.2, mats.roofTileMat);
          roof.position.y = topY + 0.24;
          bGroup.add(roof);
        } else {
          const roof = createHipRoof(obb.length * 0.94, obb.width * 0.94, 3.3, mats.roofTileMat);
          roof.position.set(obb.cx, topY + 0.28, obb.cz);
          roof.rotation.y = -obb.angle;
          bGroup.add(roof);
        }
      } else if (roofType === 'courtyard_slate') {
        // 传统合院青砖黛瓦建筑：fillRatio<0.74 自动接入 createPolygonHipRoof 还原完整三翼坡屋顶
        bGroup.add(createPerimeterBand(ring, topY + 0.06, 0.52, 0.72, mats.roofTileMat));
        if (fillRatio < 0.74 && ring.length >= 6) {
          const roof = createPolygonHipRoof(ring, obb, 2.8, mats.roofTileMat);
          roof.position.y = topY + 0.24;
          bGroup.add(roof);
        } else {
          const roof = createHipRoof(obb.length * 0.96, obb.width * 0.96, 2.9, mats.roofTileMat);
          roof.position.set(obb.cx, topY + 0.24, obb.cz);
          roof.rotation.y = -obb.angle;
          bGroup.add(roof);
        }
      } else if (roofType === 'dorm_gable_warm') {
        const roof = fillRatio < 0.78 && ring.length >= 6
          ? createPolygonHipRoof(ring, obb, 2.5, warmDormRoofMat)
          : createGableRoof(obb.length * 0.96, obb.width * 0.96, 2.6, warmDormRoofMat, mats.trimMat);
        if (fillRatio >= 0.78 || ring.length < 6) {
          roof.position.set(obb.cx, topY + 0.24, obb.cz);
          roof.rotation.y = -obb.angle;
        } else {
          roof.position.y = topY + 0.24;
        }
        bGroup.add(roof);
      } else if (roofType === 'dorm_hip_warm') {
        const roof = fillRatio < 0.78 && ring.length >= 6
          ? createPolygonHipRoof(ring, obb, 2.5, warmDormRoofMat)
          : createHipRoof(obb.length * 0.96, obb.width * 0.94, 2.5, warmDormRoofMat);
        if (fillRatio >= 0.78 || ring.length < 6) {
          roof.position.set(obb.cx, topY + 0.24, obb.cz);
          roof.rotation.y = -obb.angle;
        } else {
          roof.position.y = topY + 0.24;
        }
        bGroup.add(roof);
      } else if (roofType === 'dorm_hip' || roofType === 'dorm_solar') {
        // 学生公寓与教工宿舍深灰坡屋顶（凹形转角宿舍自动分区贴合，084-089加装蓝色屋顶太阳能阵列）
        if (fillRatio < 0.78 && ring.length >= 6) {
          const roof = createPolygonHipRoof(ring, obb, 2.3, dormRoofMat);
          roof.position.y = topY + 0.24;
          bGroup.add(roof);
        } else {
          const roof = createHipRoof(obb.length * 0.94, obb.width * 0.92, 2.3, dormRoofMat);
          roof.position.set(obb.cx, topY + 0.28, obb.cz);
          roof.rotation.y = -obb.angle;
          bGroup.add(roof);
        }

        if (roofType === 'dorm_solar') {
          const solarGroup = new THREE.Group();
          solarGroup.position.set(obb.cx, topY + 1.85, obb.cz);
          solarGroup.rotation.y = -obb.angle;
          const numPanels = Math.min(5, Math.max(2, Math.floor(obb.length / 9)));
          for (let sp = 0; sp < numPanels; sp += 1) {
            const px = ((sp + 0.5) / numPanels - 0.5) * obb.length * 0.65;
            const panel = new THREE.Mesh(solarPanelGeo, solarMat);
            panel.position.set(px, 0.2, obb.width * 0.18);
            panel.rotation.x = 0.28;
            solarGroup.add(panel);
          }
          bGroup.add(solarGroup);
        }
      } else if (roofType === 'blue_shed') {
        // 西北角蓝色金属屋面平房（对照 2.5D 地图 095原仓库/大车棚）
        const roof = createGableRoof(obb.length * 0.96, obb.width * 0.96, 1.8, blueRoofMat, mats.trimMat);
        roof.position.set(obb.cx, topY + 0.2, obb.cz);
        roof.rotation.y = -obb.angle;
        bGroup.add(roof);
      } else if (roofType === 'flat_slate' || roofType === 'flat_solar') {
        // 065教育科学院 / 025食堂 / 007化院 / 068生命科学大楼等大型现代楼：女儿墙 + 格栅机房 + 采光条 + 屋顶空调机组
        bGroup.add(createPerimeterBand(ring, topY + 0.22, 0.85, 0.45, mats.trimMat));
        const padW = Math.min(20, obb.length * 0.34);
        const padD = Math.min(11, obb.width * 0.38);
        const equipH = obb.length > 42 ? 2.4 : 1.9;
        const equip = new THREE.Mesh(new THREE.BoxGeometry(padW, equipH, padD), mats.trimMat);
        equip.position.set(obb.cx, topY + equipH * 0.5, obb.cz);
        equip.rotation.y = -obb.angle;
        equip.castShadow = true;
        equip.receiveShadow = true;
        const equipLouver = new THREE.Mesh(new THREE.BoxGeometry(padW + 0.16, 0.52, padD + 0.16), hvacLouverMat);
        equipLouver.position.set(obb.cx, topY + equipH - 0.52, obb.cz);
        equipLouver.rotation.y = -obb.angle;
        bGroup.add(equip, equipLouver);
        roofAvoidLocal.push({ lx: 0, lz: 0, hw: padW * 0.5 + 0.4, hd: padD * 0.5 + 0.4 });
        if (obb.length > 34 && obb.width > 14) {
          const cosA = Math.cos(-obb.angle);
          const sinA = Math.sin(-obb.angle);
          for (const f of [-0.28, 0.28]) {
            const lx = f * obb.length;
            roofHvacSpots.push({
              x: obb.cx + lx * cosA,
              y: topY + 0.72,
              z: obb.cz - lx * sinA,
              rot: -obb.angle,
              sx: 2.8,
              sy: 1.35,
              sz: 2.0,
            });
          }
          if (roofType !== 'flat_solar') {
            const skyBar = new THREE.Mesh(new THREE.BoxGeometry(padW * 0.76, 0.45, padD * 0.64), skylightMat);
            skyBar.position.set(obb.cx, topY + equipH + 0.22, obb.cz);
            skyBar.rotation.y = -obb.angle;
            bGroup.add(skyBar);
          }
        }
        if (roofType === 'flat_solar') {
          const panel = new THREE.Mesh(new THREE.BoxGeometry(padW * 0.8, 0.2, padD * 0.7), solarMat);
          panel.position.set(obb.cx, topY + equipH + 0.12, obb.cz);
          panel.rotation.y = -obb.angle;
          bGroup.add(panel);
        }
        if (extras.has('canteen_porch')) {
          const isEastFacing = bName.includes('019润园');
          addGroundedPorticoOnWall(bGroup, ring, obb, 14, 3.4, 4.0, mats, isEastFacing ? 1 : 0, isEastFacing ? 0 : 1);
        }
      } else if (roofType === 'high_tower') {
        // 现代高层科研/行政塔楼：双层退台玻璃塔冠与屋顶机房（估算）
        bGroup.add(createPerimeterBand(ring, topY + 0.28, 1.0, 0.52, mats.trimMat));
        const crownW = Math.min(24, obb.length * 0.54);
        const crownD = Math.min(14, obb.width * 0.56);
        const core = new THREE.Mesh(new THREE.BoxGeometry(crownW, 2.8, crownD), mats.trimMat);
        core.position.set(obb.cx, topY + 1.4, obb.cz);
        core.rotation.y = -obb.angle;
        core.castShadow = true;
        const capGlass = new THREE.Mesh(new THREE.BoxGeometry(crownW * 0.84, 0.75, crownD * 0.84), skylightMat);
        capGlass.position.set(obb.cx, topY + 3.15, obb.cz);
        capGlass.rotation.y = -obb.angle;
        bGroup.add(core, capGlass);
      } else if (roofType === 'sloped_hall') {
        // 大跨度斜面玻璃与台阶冠顶文体/图书馆原型（如昭文馆、大礼堂，估算）
        bGroup.add(createPerimeterBand(ring, topY + 0.25, 0.9, 0.48, mats.trimMat));
        const hallW = Math.min(34, obb.length * 0.72);
        const hallD = Math.min(24, obb.width * 0.66);
        const step1 = new THREE.Mesh(new THREE.BoxGeometry(hallW, 1.8, hallD), mats.roofTileMat);
        step1.position.set(obb.cx, topY + 0.9, obb.cz);
        step1.rotation.y = -obb.angle;
        step1.castShadow = true;
        const sky = new THREE.Mesh(new THREE.BoxGeometry(hallW * 0.72, 0.9, hallD * 0.65), skylightMat);
        sky.position.set(obb.cx, topY + 2.15, obb.cz);
        sky.rotation.y = -obb.angle;
        bGroup.add(step1, sky);
      } else if (roofType === 'gable') {
        const roof = createGableRoof(obb.length * 0.95, obb.width * 0.95, 3.2, mats.roofTileMat, mats.trimMat);
        roof.position.set(obb.cx, topY + 0.28, obb.cz);
        roof.rotation.y = -obb.angle;
        bGroup.add(roof);
        if (extras.has('boiler_chimney')) {
          const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.68, 12.5, 10), mats.plinthMat);
          stack.position.set(obb.cx - 3, topY + 5.2, obb.cz);
          stack.castShadow = true;
          bGroup.add(stack);
        }
      } else if (roofType === 'library_crown') {
        // === 039敬文图书馆（严格对照 039敬文图书馆.jpg & 05/06/16 号实景图） ===
        bGroup.add(createPerimeterBand(ring, topY + 0.25, 1.1, 0.55, mats.trimMat));

        const libGroup = new THREE.Group();
        libGroup.position.set(obb.cx, 0, obb.cz);

        // 屋顶标志性超大蓝绿采光玻璃中庭天窗（严格对照官方 2.5D 地图 039敬文图书馆屋顶！）
        const atriumW = Math.min(26, bnd.width * 0.58);
        const atriumD = Math.min(28, bnd.depth * 0.54);
        const atriumBase = new THREE.Mesh(new THREE.BoxGeometry(atriumW + 1.2, 1.3, atriumD + 1.2), mats.trimMat);
        atriumBase.position.y = topY + 0.65;
        atriumBase.castShadow = true;
        const atriumGlass = new THREE.Mesh(new THREE.BoxGeometry(atriumW, 0.45, atriumD), skylightMat);
        atriumGlass.position.y = topY + 1.48;
        libGroup.add(atriumBase, atriumGlass);

        // 二层突出白色石材门廊（精准外挑于正南图书馆广场）
        const porticoW = 24;
        const porticoD = 6.0;
        const porticoH = 6.8;
        const southZ = (bnd.maxZ - obb.cz) + porticoD * 0.42;

        const fascia = new THREE.Mesh(new THREE.BoxGeometry(porticoW, 2.4, porticoD), mats.trimMat);
        fascia.position.set(0, porticoH - 0.8, southZ);
        fascia.castShadow = true;
        libGroup.add(fascia);

        for (const px of [-10.2, -4.6, 4.6, 10.2]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(1.15, porticoH - 1.5, 1.15), mats.trimMat);
          pier.position.set(px, (porticoH - 1.5) / 2, southZ + porticoD * 0.36);
          pier.castShadow = true;
          libGroup.add(pier);
        }
        const glassEntry = new THREE.Mesh(new THREE.BoxGeometry(11.4, 4.2, 0.5), darkPortalMat);
        glassEntry.position.set(0, 2.3, southZ - porticoD * 0.35);
        libGroup.add(glassEntry);

        const steps = new THREE.Mesh(new THREE.BoxGeometry(porticoW + 2.4, 0.65, porticoD + 2.4), mats.plinthMat);
        steps.position.set(0, 0.32, southZ + 0.7);
        steps.receiveShadow = true;
        libGroup.add(steps);

        const libTitle = (building.名称 || '图书馆').replace(/^\d+/, '');
        const signTex = getSignTexture(libTitle, 'library_sign');
        const signPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(13.2, 2.2),
          new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 })
        );
        signPlane.position.set(0, porticoH - 0.8, southZ + porticoD * 0.5 + 0.08);
        libGroup.add(signPlane);

        bGroup.add(libGroup);
      } else if (roofType === 'gym_25d' || roofType === 'curved_gym') {
        // 大跨度平屋面体育馆 + 红砖前厅
        bGroup.add(createPerimeterBand(ring, topY + 0.25, 0.85, 0.5, mats.trimMat));
        const vault = createCurvedGymRoof(obb.length * 0.88, obb.width * 0.86, mats.roofTileMat);
        vault.position.set(obb.cx, topY + 0.2, obb.cz);
        vault.rotation.y = -obb.angle;
        bGroup.add(vault);

        const entry = new THREE.Group();
        entry.position.set(obb.cx, 0, bnd.maxZ + 1.6);
        const redWall = new THREE.Mesh(new THREE.BoxGeometry(18, 4.2, 3.2), gymBrickMat);
        redWall.position.y = 2.1;
        redWall.castShadow = true;
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.65, 4.2), mats.trimMat);
        canopy.position.y = 4.4;
        canopy.castShadow = true;
        const door = new THREE.Mesh(new THREE.BoxGeometry(8.5, 3.2, blCanopyOk ? 0.06 : 0.4), darkPortalMat);
        door.position.set(0, 1.7, blCanopyOk ? 1.62 : 1.65);
        const gymLabel = (building.名称 || '体育馆').replace(/^\d+/, '').split('').join(' ');
        const gymSignTex = getSignTexture(gymLabel, 'granite_gold');
        const gymSign = new THREE.Mesh(
          new THREE.PlaneGeometry(8.5, 1.8),
          new THREE.MeshStandardMaterial({
            map: gymSignTex,
            alphaTest: 0.35,
            roughness: 0.30,
            metalness: 0.28,
            emissive: '#3a2706',
            emissiveIntensity: 0.20,
          })
        );
        gymSign.position.set(0, blCanopyOk ? 5.15 : 5.2, blCanopyOk ? 1.64 : 1.7);
        if (!blCanopyOk) entry.add(canopy);
        entry.add(redWall, door, gymSign);
        bGroup.add(entry);
        if (blCanopyOk) {
          // 原提示词点名的第二处厚雨棚（gym 19.5m 厚板）→ 3 个 6.48m 宽 GLB 钢拉杆玻璃雨棚无重叠拼接；
          // 槽钢背嵌前厅墙（z=1.6 局部墙面前 5cm 嵌墙），梁底 4.075m 对齐原厚板底，斜拉杆下铰点高 3.655m 高于门顶 3.3m 且位于门外 0.11m
          entry.userData.b9PreciseCanopy = true;
          const sx = 0.81, sz = 1.0;
          const items = [-6.5, 0, 6.5].map((dx) => ({
            x: obb.cx + dx, y: 2.935, z: (bnd.maxZ + 3.2) + 1.51, rotY: 0, sx, sy: 1, sz,
          }));
          queueB9Unit(bGroup, 'entry_canopy_modern', items);
        }
      } else {
        // 严格沿真实多边形轮廓生成女儿墙（彻底消除多边形/L型/U型楼宇的悬空矩形顶框！）
        bGroup.add(createPerimeterBand(ring, topY + 0.24, 0.82, 0.42, mats.trimMat));
        if (campusId === 'shouxi' && bName.includes('093学生公寓')) {
          // 实景 093学生公寓 西南角楼顶蓝色立式圆柱水箱（估算 d=2.4m, h=3.2m）
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 3.2, 16), blueWaterTankMat);
          tank.position.set(bnd.minX + 3.4, topY + 1.6, bnd.maxZ - 3.4);
          tank.castShadow = true;
          bGroup.add(tank);
        }

        // 规整大中型平顶教学楼/科研楼/公寓（含 L/U 型大型实验楼）补充立体屋顶机房、格栅百叶与空调冷却机组
        if (fillRatio >= 0.48 && obb.length > 22 && obb.width > 11 && (building.层数 || 3) >= 3) {
          const pentW = Math.min(12.0, obb.length * 0.26);
          const pentD = Math.min(7.2, obb.width * 0.32);
          const pentH = obb.length > 42 ? 2.6 : 2.1;
          roofAvoidLocal.push({ lx: 0, lz: 0, hw: pentW * 0.5 + 0.4, hd: pentD * 0.5 + 0.4 });
          const pent = new THREE.Mesh(new THREE.BoxGeometry(pentW, pentH, pentD), mats.trimMat);
          pent.position.set(obb.cx, topY + pentH * 0.5, obb.cz);
          pent.rotation.y = -obb.angle;
          pent.castShadow = true;
          pent.receiveShadow = true;
          const louver = new THREE.Mesh(new THREE.BoxGeometry(pentW + 0.14, 0.55, pentD + 0.14), hvacLouverMat);
          louver.position.set(obb.cx, topY + pentH - 0.55, obb.cz);
          louver.rotation.y = -obb.angle;
          bGroup.add(pent, louver);

          // 大型现代楼宇屋顶额外布置采光条与分体空调主机阵列
          const cosA = Math.cos(-obb.angle);
          const sinA = Math.sin(-obb.angle);
          const unitPairs = obb.length > 48 ? [-0.30, 0.30] : [0.28];
          for (const f of unitPairs) {
            const lx = f * obb.length;
            const wx = obb.cx + lx * cosA;
            const wz = obb.cz - lx * sinA;
            roofHvacSpots.push({ x: wx, y: topY + 0.7, z: wz, rot: -obb.angle, sx: 2.6, sy: 1.3, sz: 1.9 });
          }
          if (obb.length > 46 && obb.width > 16 && building.分类 !== '宿舍生活') {
            const skyStrip = new THREE.Mesh(
              new THREE.BoxGeometry(Math.min(18, obb.length * 0.34), 0.55, Math.min(6.5, obb.width * 0.28)),
              skylightMat
            );
            skyStrip.position.set(obb.cx, topY + pentH + 0.25, obb.cz);
            skyStrip.rotation.y = -obb.angle;
            bGroup.add(skyStrip);
          }
        }

        if (extras.has('canteen_porch')) {
          const isEastFacing = bName.includes('019润园');
          addGroundedPorticoOnWall(bGroup, ring, obb, 14, 3.4, 4.0, mats, isEastFacing ? 1 : 0, isEastFacing ? 0 : 1);
        }
      }

      // 为全部 6 校区学生宿舍/教工公寓批量生成 3D 外挑阳台、金属护栏、分户隔板、入口雨篷与扬大蓝底白字楼栋牌
      const dormUpgraded = isDormBuilding(building);
      if (dormUpgraded) {
        collectDormDetails(dormCollector, bGroup, building, ring, obb, height, plinthH, mats, darkPortalMat, data.道路);
      } else if (isTeachingEntranceEligible(building) && !extras.has('canteen_porch')) {
        // 为其余高频公共教学/学院楼统一补建贴墙入口雨篷与醒目枣红金字楼名牌（人视漫步清晰辨楼）
        addTeachingBuildingEntrance(bGroup, building, ring, obb, height, plinthH, mats, darkPortalMat, data.道路);
      }

      // 为普通多层教学/办公楼沿外墙采集中近景白色空调外机点位（宿舍外机已由 dormitories.js 精准避开阳台门合批）
      const floors = Math.max(1, Math.round((height - plinthH) / 3.6));
      if (
        !dormUpgraded
        && floors >= 2
        && styleKey !== 'historic_grand'
        && styleKey !== 'historic'
        && styleKey !== 'library'
        && acSpots.length < 760
      ) {
        let signedArea = 0;
        for (let ai = 0; ai < ring.length; ai += 1) {
          const [ax1, az1] = ring[ai];
          const [ax2, az2] = ring[(ai + 1) % ring.length];
          signedArea += ax1 * az2 - ax2 * az1;
        }
        const areaSign = signedArea >= 0 ? 1 : -1;
        for (let ei = 0; ei < ring.length && acSpots.length < 760; ei += 1) {
          const [x1, z1] = ring[ei];
          const [x2, z2] = ring[(ei + 1) % ring.length];
          const dx = x2 - x1;
          const dz = z2 - z1;
          const segLen = Math.hypot(dx, dz);
          if (segLen < 12) continue;
          const onx = (dz / segLen) * areaSign;
          const onz = (-dx / segLen) * areaSign;
          const rotY = Math.atan2(onx, onz);
          const colsOnEdge = Math.min(4, Math.floor((segLen - 4) / 7.2));
          for (let ci = 0; ci < colsOnEdge && acSpots.length < 760; ci += 1) {
            const frac = (ci + 0.5) / colsOnEdge;
            const px = x1 + dx * frac + onx * 0.22;
            const pz = z1 + dz * frac + onz * 0.22;
            for (let fl = 1; fl < Math.min(floors, 5) && acSpots.length < 760; fl += 1) {
              if (((ei * 7 + ci * 13 + fl * 5) % 3) !== 0) continue;
              acSpots.push({ x: px, y: plinthH + fl * 3.6 + 1.05, z: pz, rot: rotY });
            }
          }
        }
      }
    }

    // 长明灯教室：仅暮色/午夜点亮暖光窗与柔光晕
    if (extras.has('night_light_window')) {
      const { lampMat, haloMat } = getSharedNightLampMats();
      nightLightMats.push(lampMat);
      const winY = Math.min(topY - 1.5, 8.8);
      let winX = obb.cx + 3.2;
      let winZ = findSouthWallZAtX(ring, winX, bnd.maxZ) + 0.14;
      let winRotY = 0;
      let lightX = winX;
      let lightZ = winZ + 1.8;
      if (campusId === 'shouxi' && bName.includes('022文科楼')) {
        // 对齐 022文科楼 GLB 门楼 3F 最右侧窗（x=3.1, y=9.25）：灯片置于玻璃面(z=southZ+1.265)与木窗梃(z=southZ+1.31)之间，避免白天灰卡浮在窗棂外
        const southZ = Math.max(3.8, findSouthWallZAtX(ring, obb.cx, obb.cz + obb.width * 0.42) - obb.cz);
        const gateFrontZ = southZ + 1.285;
        const localX = 3.1;
        winRotY = -obb.angle;
        const sinA = Math.sin(winRotY);
        const cosA = Math.cos(winRotY);
        winX = obb.cx + localX * cosA + gateFrontZ * sinA;
        winZ = obb.cz - localX * sinA + gateFrontZ * cosA;
        lightX = winX + sinA * 1.8;
        lightZ = winZ + cosA * 1.8;
      }
      const win = new THREE.Mesh(new THREE.PlaneGeometry(campusId === 'shouxi' && bName.includes('022文科楼') ? 1.92 : 2.6, 1.6), lampMat);
      win.position.set(winX, campusId === 'shouxi' && bName.includes('022文科楼') ? 9.25 : winY, winZ);
      win.rotation.y = winRotY;
      nightLightHalos.push(haloMat);
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4.4), haloMat);
      halo.position.set(winX + Math.sin(winRotY) * 0.06, winY, winZ + Math.cos(winRotY) * 0.06);
      halo.rotation.y = winRotY;
      const glowLight = new THREE.PointLight('#ffcc70', 0, 28, 1.8);
      glowLight.position.set(lightX, winY, lightZ);
      nightPointLights.push(glowLight);
      bGroup.add(win, halo, glowLight);
    }

    const center = ringCenter(ring);
    const meta = {
      kind: 'building',
      id: building.OSMid,
      name: building.名称,
      category: building.分类 || '教学办公',
      levels: building.层数,
      height,
      major: Boolean(building.核心地标),
      journal: Boolean(building.手账收录),
      source: building.数据来源,
      description: building.简介 || `${campusName}校园建筑。`,
      center: { x: center.x, y: height * 0.5, z: center.z },
      topY: heroTopY ?? (height + (roofType === 'flat_parapet' ? 3 : 6)),
      span: Math.max(obb.length, obb.width),
    };

    for (const pm of highlightMeshes) {
      pm.userData.pickMeta = meta;
      pickables.push(pm);
    }
    buildingRecords.set(building.OSMid, { group: bGroup, bodyMesh, highlightMeshes, meta });
    b9BldRecords.push({ bGroup, building, ring, obb, height, fillRatio, roofType, mats, plinthH, hasProceduralHero: Boolean(heroRes) });
    if (collapsibleIds.has(building.OSMid) && ring && ring.length >= 3) {
      const cx = center.x;
      const cz = center.z;
      bGroup.updateMatrixWorld(true);
      const roofPivot = new THREE.Group();
      roofPivot.position.set(0, height, 0);
      const roofInner = new THREE.Group();
      roofInner.position.set(-cx, -height, -cz);
      roofPivot.add(roofInner);
      const protectedObjects = new Set();
      for (const hm of highlightMeshes || []) {
        let p = hm;
        while (p && p !== bGroup) {
          protectedObjects.add(p);
          p = p.parent;
        }
      }
      for (const child of [...bGroup.children]) {
        if (child.isPointLight || protectedObjects.has(child)) continue;
        const box = new THREE.Box3().setFromObject(child);
        if (!box.isEmpty() && box.min.y >= height * 0.76 && box.max.y >= height * 0.86) {
          roofInner.add(child);
        }
      }
      const pivotGroup = new THREE.Group();
      pivotGroup.name = '可损毁建筑枢轴_' + (building.名称 || building.OSMid);
      pivotGroup.position.set(cx, 0, cz);
      pivotGroup.userData.noMerge = true;
      bGroup.position.set(-cx, 0, -cz);
      pivotGroup.add(bGroup, roofPivot);
      buildingsGroup.add(pivotGroup);
      collapsibleBuildings.push({
        id: building.OSMid,
        name: building.名称 || '',
        category: building.分类 || '',
        cx,
        cz,
        height,
        topY: meta.topY,
        span: meta.span,
        ring,
        obb,
        isLowRise: height <= 11,
        pivotGroup,
        roofPivot,
        bodyMesh,
        basePivotInv: new THREE.Matrix4(),
        attachments: [],
      });
    } else {
      buildingsGroup.add(bGroup);
    }
    // 逐栋让帧：单栋建模较重时（尤其旗舰建筑）按约 80ms 预算让出一帧，避免整段同步阻塞加载动画
    if (performance.now() - lastYieldAt > 80) {
      await yieldFrame();
      lastYieldAt = performance.now();
    }
  }

  // 合批绘制全校屋顶空调主机与外墙空调外机（仅增 2 次 Draw Call，大幅提升中近景建筑真实感）
  const detailDummy = new THREE.Object3D();
  if (roofHvacSpots.length > 0) {
    const blenderHvacGeo = getMergedBlenderColorGeometrySync('lego', 'roof_hvac');
    let hvacInst;
    if (blenderHvacGeo) {
      const hvacVertexMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.56,
        metalness: 0.30,
      });
      hvacVertexMat.userData.shared = true;
      hvacInst = new THREE.InstancedMesh(blenderHvacGeo, hvacVertexMat, roofHvacSpots.length);
    } else {
      hvacInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), hvacMat, roofHvacSpots.length);
    }
    hvacInst.castShadow = true;
    hvacInst.receiveShadow = true;
    roofHvacSpots.forEach((u, idx) => {
      detailDummy.position.set(u.x, u.y, u.z);
      detailDummy.rotation.set(0, u.rot, 0);
      detailDummy.scale.set(u.sx, u.sy, u.sz);
      detailDummy.updateMatrix();
      hvacInst.setMatrixAt(idx, detailDummy.matrix);
    });
    hvacInst.instanceMatrix.needsUpdate = true;
    buildingsGroup.add(hvacInst);
  }
  if (acSpots.length > 0) {
    const blenderAcGeo = getMergedBlenderColorGeometrySync('lego', 'ac_unit');
    let acInst;
    if (blenderAcGeo) {
      const acVertexMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.48,
        metalness: 0.22,
      });
      acVertexMat.userData.shared = true;
      acInst = new THREE.InstancedMesh(blenderAcGeo, acVertexMat, acSpots.length);
    } else {
      acInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.82, 0.56, 0.34), acUnitMat, acSpots.length);
    }
    acInst.castShadow = true;
    acSpots.forEach((u, idx) => {
      detailDummy.position.set(u.x, u.y, u.z);
      detailDummy.rotation.set(0, u.rot, 0);
      detailDummy.scale.set(1, 1, 1);
      detailDummy.updateMatrix();
      acInst.setMatrixAt(idx, detailDummy.matrix);
    });
    acInst.instanceMatrix.needsUpdate = true;
    buildingsGroup.add(acInst);
  }
  // 合批绘制全部宿舍楼 3D 阳台板、内凹壁龛（含霞光/午夜“万家灯火”自发光联动）、金属护栏、分户隔板与空调搁板
  const dormNightRes = finalizeDormInstancedMeshes(buildingsGroup, dormCollector);
  const dormNightMats = dormNightRes.mats;
  const dormLitMeshes = dormNightRes.litMeshes;
  facadeMaterials.push(...dormNightMats);

  // 建筑选中/悬停均不再叠加 3D 描边与蒙版；选中提示改由校园铭牌文字变色（campus.js setLabelHighlight）
  function setHover() {}

  // 固定长明灯点光源槽位（1 盏）：无长明灯窗的校区补一盏强度 0 的占位 PointLight，
  // 让 Three.js 的 NUM_POINT_LIGHTS 跨校区保持一致，已编译的着色器程序才能直接复用而无需重编译。
  if (nightPointLights.length < 1) {
    const placeholderLight = new THREE.PointLight('#ffcc70', 0, 1, 2);
    placeholderLight.position.set(0, -60, 0);
    buildingsGroup.add(placeholderLight);
  }

  // 建筑底边柔化接触阴影（伪 AO），全校区合并为 1 次绘制
  const aoSkirt = buildFootprintAoSkirt(aoRings);
  if (aoSkirt) buildingsGroup.add(aoSkirt);

  await runB9BuildingPostPass({
    bldRecords: b9BldRecords,
    roofHvacSpots,
    campusId: data.元信息?.校区id || '',
    b9Root,
    darkPortalMat,
    roads: data.道路 || [],
    addEntrance: addTeachingBuildingEntrance,
    findNearestRoadDir,
    yieldFrame: () => new Promise((resolve) => setTimeout(resolve, 0)),
  });
  flushB9(); // Batch 9：统一落地全部建筑乐高 InstancedMesh（缺失子网格已在收集前回退）
  return {
    buildingsGroup,
    pickables,
    facadeMaterials,
    nightLightMats,
    nightLightHalos,
    nightPointLights,
    dormLitMeshes,
    buildingRecords,
    collapsibleBuildings,
    setHover,
  };
}

export function bindCollapsibleAttachments(buildingsGroup, collapsibleBuildings) {
  if (!buildingsGroup || !Array.isArray(collapsibleBuildings) || collapsibleBuildings.length === 0) return;
  const ptInPoly = (x, z, ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const xi = ring[i][0];
      const zi = ring[i][1];
      const xj = ring[j][0];
      const zj = ring[j][1];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-12) + xi) {
        inside = !inside;
      }
    }
    return inside;
  };
  const distToPolyEdge = (x, z, ring) => {
    let minD = Infinity;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const ax = ring[j][0];
      const az = ring[j][1];
      const bx = ring[i][0];
      const bz = ring[i][1];
      const dx = bx - ax;
      const dz = bz - az;
      const len2 = dx * dx + dz * dz;
      let t = len2 > 1e-12 ? ((x - ax) * dx + (z - az) * dz) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
      if (d < minD) minD = d;
    }
    return minD;
  };
  buildingsGroup.updateMatrixWorld(true);
  for (const rec of collapsibleBuildings) {
    rec.pivotGroup.updateMatrixWorld(true);
    rec.basePivotInv.copy(rec.pivotGroup.matrixWorld).invert();
    rec.attachments = [];
  }
  const pivotSet = new Set(collapsibleBuildings.map((rec) => rec.pivotGroup));
  const tmpLocal = new THREE.Matrix4();
  const tmpWorld = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  buildingsGroup.traverse((obj) => {
    if (!obj.isInstancedMesh || obj.count <= 0) return;
    let anc = obj.parent;
    while (anc) {
      if (pivotSet.has(anc)) return;
      anc = anc.parent;
    }
    for (let i = 0; i < obj.count; i += 1) {
      obj.getMatrixAt(i, tmpLocal);
      tmpWorld.multiplyMatrices(obj.matrixWorld, tmpLocal);
      tmpPos.setFromMatrixPosition(tmpWorld);
      const wx = tmpPos.x;
      const wy = tmpPos.y;
      const wz = tmpPos.z;
      if (wy < 0.15) continue;
      for (const rec of collapsibleBuildings) {
        if (Math.hypot(wx - rec.cx, wz - rec.cz) > rec.span * 0.78 + 2.5) continue;
        if (ptInPoly(wx, wz, rec.ring) || distToPolyEdge(wx, wz, rec.ring) <= 1.35) {
          rec.attachments.push({
            inst: obj,
            idx: i,
            baseLocalMatrix: tmpLocal.clone(),
            instWorldInv: new THREE.Matrix4().copy(obj.matrixWorld).invert(),
            baseWorldMatrix: tmpWorld.clone(),
            isRoof: wy >= rec.height * 0.76,
          });
          break;
        }
      }
    }
  });
}
