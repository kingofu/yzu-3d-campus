// 六校区第二梯队玩法核心与地标楼宇实景精雕模块（12 座，严格对照官方实景照与 360° 全景图）
// 所有重复线脚、柱网、栏杆、空调罩与台阶均经 mergeTexturedGeometries 合批，严控 DrawCall 不增加卡顿
import * as THREE from 'three';
import {
  cloneFacadeMat,
  createExtrudedPart,
  createGableRoof,
  createHipRoof,
  createPerimeterBand,
  createPolygonHipRoof,
  createSignMesh,
  findWallEdgeFacing,
  mergeTexturedGeometries,
  ringArea,
} from './hero-helpers.js';
import { getRoofTexture } from './textures.js';

function makeSolidMat(color, roughness = 0.78, metalness = 0.04) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function makeTileRoofMat(colorHex, roofPbr) {
  return new THREE.MeshStandardMaterial({
    map: getRoofTexture(colorHex),
    bumpMap: roofPbr?.bumpMap || null,
    bumpScale: 0.08,
    roughnessMap: roofPbr?.roughnessMap || null,
    roughness: 0.84,
  });
}

// 沿选定外墙生成合批入口门厅（挑檐 + 支柱 + 阶梯 + 暗色门洞）
function addCompactPortico(bGroup, wall, {
  width = 7.4,
  depth = 2.6,
  canopyY = 3.6,
  canopyH = 0.42,
  steps = 3,
  canopyMat,
  pierMat,
  stepMat,
  darkPortalMat,
  arched = false,
  bannerText = '',
  bannerStyle = 'red_gold',
} = {}) {
  if (!wall) return;
  const pGroup = new THREE.Group();
  pGroup.position.set(wall.mx, 0, wall.mz);
  pGroup.rotation.y = wall.rotY;

  const canGeo = new THREE.BoxGeometry(width, canopyH, depth);
  canGeo.translate(0, canopyY, depth * 0.5);
  const canMesh = new THREE.Mesh(canGeo, canopyMat);
  canMesh.castShadow = true;
  canMesh.receiveShadow = true;
  pGroup.add(canMesh);

  // 合批门厅支柱与（可选）拱券额枋
  const pierGeos = [];
  const pierX = width * 0.43;
  for (const sx of [-pierX, pierX]) {
    const pg = new THREE.BoxGeometry(0.55, canopyY - canopyH * 0.5, 0.55);
    pg.translate(sx, (canopyY - canopyH * 0.5) * 0.5, depth - 0.35);
    pierGeos.push(pg);
  }
  if (arched) {
    // 门厅拱券额枋（左右肩墙 + 上楣，对照 28_农牧实验楼_360.jpg）
    for (const sx of [-pierX * 0.62, pierX * 0.62]) {
      const sp = new THREE.BoxGeometry(width * 0.2, 0.95, 0.45);
      sp.translate(sx, canopyY - 0.65, depth - 0.35);
      pierGeos.push(sp);
    }
    const lintel = new THREE.BoxGeometry(width * 0.9, 0.42, 0.45);
    lintel.translate(0, canopyY - 0.36, depth - 0.35);
    pierGeos.push(lintel);
  }
  const piersMesh = new THREE.Mesh(mergeTexturedGeometries(pierGeos), pierMat);
  piersMesh.castShadow = true;
  piersMesh.receiveShadow = true;
  pGroup.add(piersMesh);

  // 合批入口台阶
  if (steps > 0) {
    const stepGeos = [];
    for (let i = 0; i < steps; i += 1) {
      const sh = 0.18;
      const sd = 0.42;
      const sg = new THREE.BoxGeometry(width * 0.78, sh * (steps - i), sd);
      sg.translate(0, sh * (steps - i) * 0.5, depth * 0.35 + i * sd);
      stepGeos.push(sg);
    }
    const stepMesh = new THREE.Mesh(mergeTexturedGeometries(stepGeos), stepMat || pierMat);
    stepMesh.receiveShadow = true;
    pGroup.add(stepMesh);
  }

  // 深色入口玻璃门洞
  const door = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, Math.min(2.9, canopyY - 0.6), 0.22), darkPortalMat);
  door.position.set(0, Math.min(2.9, canopyY - 0.6) * 0.5 + 0.3, 0.14);
  pGroup.add(door);

  if (bannerText) {
    const sign = createSignMesh(bannerText, bannerStyle, width * 0.72, 0.56, { transparent: false });
    sign.position.set(0, canopyY - canopyH * 0.5 - 0.34, depth - 0.08);
    pGroup.add(sign);
  }
  bGroup.add(pGroup);
}

// 1. 瘦西湖 036藤花馆（对照 036藤花馆.jpg：砖红墙体+浅灰勒脚+后段红棕四坡顶+前平挑檐门厅+三方匾额）
export function buildShouxiTenghuaHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.95; // 估算：浅灰抹灰墙裙勒脚
  const height = 8.4; // 估算：二层历史馆舍高度
  const topY = plinthH + height;
  const brickWallMat = cloneFacadeMat(mats.wallMat, '#b55b48', { cellWidth: 2.2 });
  const greyTrimMat = makeSolidMat('#d2d0c8', 0.8);
  const darkWoodMat = makeSolidMat('#463129', 0.76);
  const redRoofMat = makeTileRoofMat('#8b4338', roofPbr);

  const part = createExtrudedPart(ring, [], plinthH, height, {
    ...mats,
    wallMat: brickWallMat,
    plinthMat: greyTrimMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.18, 0.42, 0.62, greyTrimMat));
  bGroup.add(createPerimeterBand(ring, plinthH + 3.55, 0.22, 0.32, darkWoodMat));

  const fillRatio = ringArea(ring) / Math.max(1, obb.length * obb.width);
  const roof = fillRatio < 0.78
    ? createPolygonHipRoof(ring, obb, 2.5, redRoofMat)
    : createHipRoof(obb.length * 0.92, obb.width * 0.92, 2.6, redRoofMat);
  if (fillRatio >= 0.78) {
    roof.position.set(obb.cx, topY + 0.18, obb.cz);
    roof.rotation.y = -obb.angle;
  } else {
    roof.position.y = topY + 0.18;
  }
  bGroup.add(roof);

  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 6);
  addCompactPortico(bGroup, wall, {
    width: 6.2, depth: 2.4, canopyY: 3.7, canopyH: 0.36, steps: 2,
    canopyMat: greyTrimMat, pierMat: makeSolidMat('#a85140', 0.8), stepMat: greyTrimMat, darkPortalMat,
  });
  if (wall) {
    // 顶部三方浅灰底“藤花馆”匾额（对照 036藤花馆.jpg）
    const sign = createSignMesh('藤 花 馆', 'library_sign', 3.4, 0.82, { transparent: false });
    sign.position.set(wall.mx + wall.nx * 0.38, topY - 0.95, wall.mz + wall.nz * 0.38);
    sign.rotation.y = wall.rotY;
    bGroup.add(sign);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: brickWallMat };
}

// 2. 瘦西湖 037林芳馆（对照 037林芳馆.jpg：珊瑚砖红二层平顶+浅灰白平挑檐+右下红栏外梯+白圆花格露台角墙）
export function buildShouxiLinfangHall(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.85; // 估算：灰褐水刷石基座
  const height = 7.8; // 估算：二层高度
  const topY = plinthH + height;
  const coralWallMat = cloneFacadeMat(mats.wallMat, '#c46352', { cellWidth: 2.3 });
  const greyWhiteMat = makeSolidMat('#e6e3dc', 0.76);
  const terrazzoMat = makeSolidMat('#8b837a', 0.86);
  const redParapetMat = makeSolidMat('#b65445', 0.8);

  const part = createExtrudedPart(ring, [], plinthH, height, {
    ...mats,
    wallMat: coralWallMat,
    plinthMat: terrazzoMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.14, 0.38, 0.75, greyWhiteMat));
  bGroup.add(createPerimeterBand(ring, topY + 0.24, 0.58, 0.32, redParapetMat));

  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 6);
  if (wall) {
    // 右下侧附红墙栏板室外阶梯 + 白色露台花格屏墙（合批减少 DrawCall）
    const sGroup = new THREE.Group();
    sGroup.position.set(wall.mx, 0, wall.mz);
    sGroup.rotation.y = wall.rotY;
    const stairGeos = [];
    for (let i = 0; i < 6; i += 1) {
      const sg = new THREE.BoxGeometry(1.8, 0.42 + i * 0.48, 0.65);
      sg.translate(Math.min(wall.len * 0.3, 5.2) - i * 0.55, (0.42 + i * 0.48) * 0.5, 1.35);
      stairGeos.push(sg);
    }
    const stairMesh = new THREE.Mesh(mergeTexturedGeometries(stairGeos), redParapetMat);
    stairMesh.castShadow = true;
    const latticeScreen = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 0.24), greyWhiteMat);
    latticeScreen.position.set(Math.min(wall.len * 0.28, 4.8), 4.6, 1.35);
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.5, 0.2), darkPortalMat);
    door.position.set(Math.min(wall.len * 0.18, 2.6), 1.4, 0.14);
    sGroup.add(stairMesh, latticeScreen, door);
    bGroup.add(sGroup);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: coralWallMat };
}

// 3. 瘦西湖 020虹桥专家楼（对照 020虹桥专家楼_01.jpg：白墙浅灰壁柱线脚+棕黄石勒脚+深灰黑青瓦坡顶+棕红檐木+金色竖字）
export function buildShouxiHongqiaoHotel(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 1.0; // 估算：浅棕黄粗面石勒脚
  const height = 11.4; // 估算：三层专家楼
  const topY = plinthH + height;
  const whiteWallMat = cloneFacadeMat(mats.wallMat, '#f2efe8', { cellWidth: 2.4 });
  const tanStoneMat = makeSolidMat('#b59d7a', 0.88);
  const darkWoodEaveMat = makeSolidMat('#543027', 0.74);
  const blackTileMat = makeTileRoofMat('#2f353b', roofPbr);

  const part = createExtrudedPart(ring, [], plinthH, height, {
    ...mats,
    wallMat: whiteWallMat,
    plinthMat: tanStoneMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.18, 0.42, 0.72, darkWoodEaveMat));
  bGroup.add(createPerimeterBand(ring, plinthH + 3.6, 0.24, 0.36, makeSolidMat('#d4d2cc', 0.8)));

  const fillRatio = ringArea(ring) / Math.max(1, obb.length * obb.width);
  const roof = fillRatio < 0.78
    ? createPolygonHipRoof(ring, obb, 3.1, blackTileMat)
    : createHipRoof(obb.length * 0.96, obb.width * 0.96, 3.2, blackTileMat);
  if (fillRatio >= 0.78) {
    roof.position.set(obb.cx, topY + 0.16, obb.cz);
    roof.rotation.y = -obb.angle;
  } else {
    roof.position.y = topY + 0.16;
  }
  bGroup.add(roof);

  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 8);
  if (wall) {
    // 左侧山墙金色竖排“虹桥专家楼”大字（对照 020虹桥专家楼_01.jpg）
    const vSign = createSignMesh('虹桥专家楼', 'transparent_gold_vert', 1.35, 5.4, { transparent: true });
    const tx = -wall.nz;
    const tz = wall.nx;
    vSign.position.set(
      wall.mx - tx * Math.min(wall.len * 0.36, 12) + wall.nx * 0.34,
      plinthH + height * 0.56,
      wall.mz - tz * Math.min(wall.len * 0.36, 12) + wall.nz * 0.34
    );
    vSign.rotation.y = wall.rotY;
    bGroup.add(vSign);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteWallMat };
}

// 4. 荷花池 003校友馆（对照 003校友馆.jpg：白瓷砖三层六跨柱网+淡黄层间带+鲜红平齐女儿墙压顶+偏右平板门厅）
export function buildHehuachiAlumniHall(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.72; // 估算
  const height = 10.8; // 估算：三层
  const topY = plinthH + height;
  const whiteTileMat = cloneFacadeMat(mats.wallMat, '#f2f2ee', { cellWidth: 2.6 });
  const creamBandMat = makeSolidMat('#e6d9a8', 0.78);
  const brightRedCopingMat = makeSolidMat('#b8352e', 0.72);

  const part = createExtrudedPart(ring, [], plinthH, height, { ...mats, wallMat: whiteTileMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 淡黄层间面砖带 + 顶部鲜红平齐女儿墙饰带（对照 003校友馆.jpg）
  bGroup.add(createPerimeterBand(ring, plinthH + 3.45, 0.52, 0.32, creamBandMat));
  bGroup.add(createPerimeterBand(ring, plinthH + 7.05, 0.52, 0.32, creamBandMat));
  bGroup.add(createPerimeterBand(ring, topY - 0.12, 0.88, 0.42, brightRedCopingMat));

  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 8) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 6);
  addCompactPortico(bGroup, wall, {
    width: 6.0, depth: 2.2, canopyY: 3.5, canopyH: 0.38, steps: 2,
    canopyMat: makeSolidMat('#e8e8e4', 0.75), pierMat: makeSolidMat('#e2e2de', 0.78), darkPortalMat,
  });
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteTileMat };
}

// 5. 文汇路 020音乐学院行政楼（对照 34_音乐楼_360.jpg：青灰砖墙+深黑小青瓦大幅飞檐坡顶+四周深褐柱廊与青灰镂空矮栏+白木双开门）
export function buildWenhuiluMusicHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.68; // 估算
  const height = 8.6; // 估算：带传统大坡顶礼乐厅高度
  const topY = plinthH + height;
  const greyBrickMat = cloneFacadeMat(mats.wallMat, '#8d9296', { cellWidth: 2.1 });
  const darkColMat = makeSolidMat('#3d2a22', 0.75);
  const blackTileMat = makeTileRoofMat('#2d3339', roofPbr);
  const whiteTrimMat = makeSolidMat('#f0ede6', 0.78);

  const part = createExtrudedPart(ring, [], plinthH, height, { ...mats, wallMat: greyBrickMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.18, 0.45, 1.15, darkColMat));

  const fillRatio = ringArea(ring) / Math.max(1, obb.length * obb.width);
  const roof = fillRatio < 0.78
    ? createPolygonHipRoof(ring, obb, 3.2, blackTileMat)
    : createHipRoof(obb.length * 0.98, obb.width * 0.98, 3.4, blackTileMat);
  if (fillRatio >= 0.78) {
    roof.position.set(obb.cx, topY + 0.15, obb.cz);
    roof.rotation.y = -obb.angle;
  } else {
    roof.position.y = topY + 0.15;
  }
  bGroup.add(roof);

  // 南向中式柱廊门厅 + 青灰矮栏 + 米白木门（合批柱列）
  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 8);
  if (wall) {
    const pGroup = new THREE.Group();
    pGroup.position.set(wall.mx, 0, wall.mz);
    pGroup.rotation.y = wall.rotY;
    const span = Math.min(wall.len * 0.82, 18);
    const colGeos = [];
    const nCols = Math.max(4, Math.min(7, Math.floor(span / 3.2) + 1));
    for (let i = 0; i < nCols; i += 1) {
      const cx = ((i / (nCols - 1)) - 0.5) * span;
      const cg = new THREE.CylinderGeometry(0.16, 0.18, 3.6, 8);
      cg.translate(cx, 2.2, 1.65);
      colGeos.push(cg);
    }
    const eaveG = new THREE.BoxGeometry(span + 1.2, 0.34, 2.2);
    eaveG.translate(0, 4.05, 1.1);
    colGeos.push(eaveG);
    const colMesh = new THREE.Mesh(mergeTexturedGeometries(colGeos), darkColMat);
    colMesh.castShadow = true;

    const railGeos = [];
    for (const side of [-1, 1]) {
      const rg = new THREE.BoxGeometry(span * 0.36, 0.82, 0.18);
      rg.translate(side * (span * 0.31), 0.82, 1.65);
      railGeos.push(rg);
    }
    const railMesh = new THREE.Mesh(mergeTexturedGeometries(railGeos), makeSolidMat('#7d8388', 0.84));
    const creamDoor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 0.22), whiteTrimMat);
    creamDoor.position.set(0, 1.85, 0.16);
    pGroup.add(colMesh, railMesh, creamDoor);
    bGroup.add(pGroup);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: greyBrickMat };
}

// 6. 文汇路 034动物医院（对照 034动物医院.jpg：米黄仿石分格四层主楼+红褐瓦檐+成排深灰百叶空调罩+单层青瓦披檐入口）
export function buildWenhuiluAnimalHospital(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.72; // 估算
  const height = 14.2; // 估算：四层
  const topY = plinthH + height;
  const khakiWallMat = cloneFacadeMat(mats.wallMat, '#dec8a2', { cellWidth: 2.3 });
  const redEaveMat = makeTileRoofMat('#8b4639', roofPbr);
  const darkLouverMat = makeSolidMat('#42484e', 0.65, 0.2);

  const part = createExtrudedPart(ring, [], plinthH, height, { ...mats, wallMat: khakiWallMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.16, 0.44, 0.78, redEaveMat));

  const roof = createHipRoof(obb.length * 0.94, obb.width * 0.94, 2.8, redEaveMat);
  roof.position.set(obb.cx, topY + 0.2, obb.cz);
  roof.rotation.y = -obb.angle;
  bGroup.add(roof);

  // 面向主路立面合批成排深灰百叶空调罩 + 单坡披檐入口（对照 034动物医院.jpg）
  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 8) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 6);
  if (wall) {
    const fGroup = new THREE.Group();
    fGroup.position.set(wall.mx, 0, wall.mz);
    fGroup.rotation.y = wall.rotY;
    const acGeos = [];
    const cols = Math.min(6, Math.max(3, Math.floor(wall.len / 4.2)));
    for (let fl = 1; fl <= 3; fl += 1) {
      for (let ci = 0; ci < cols; ci += 1) {
        const ax = ((ci + 0.5) / cols - 0.5) * (wall.len * 0.78);
        const ag = new THREE.BoxGeometry(0.95, 0.72, 0.48);
        ag.translate(ax, plinthH + fl * 3.55 - 1.1, 0.26);
        acGeos.push(ag);
      }
    }
    fGroup.add(new THREE.Mesh(mergeTexturedGeometries(acGeos), darkLouverMat));
    // 左侧单层深灰青瓦披檐入口
    const pitchRoof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.28, 2.6), makeSolidMat('#32383e', 0.8));
    pitchRoof.position.set(-wall.len * 0.24, 3.6, 1.25);
    pitchRoof.rotation.x = 0.22;
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 0.22), darkPortalMat);
    door.position.set(-wall.len * 0.24, 1.5, 0.14);
    fGroup.add(pitchRoof, door);
    bGroup.add(fGroup);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: khakiWallMat };
}

// 7. 文汇路 029农牧实验楼（对照 28_农牧实验楼_360.jpg：浅灰白五层+淡粉层间与壁柱饰带+平挑檐+正中拱券门廊与四级台阶）
export function buildWenhuiluAgriLab(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.85; // 估算
  const height = 17.6; // 估算：五层
  const topY = plinthH + height;
  const lightWallMat = cloneFacadeMat(mats.wallMat, '#eceae4', { cellWidth: 2.3 });
  const pinkAccentMat = makeSolidMat('#d9b2b4', 0.76);
  const whiteTrimMat = makeSolidMat('#e6e4de', 0.76);

  const part = createExtrudedPart(ring, [], plinthH, height, { ...mats, wallMat: lightWallMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.14, 0.42, 0.68, whiteTrimMat));
  // 淡粉色层间水平饰带（对照 28_农牧实验楼_360.jpg）
  bGroup.add(createPerimeterBand(ring, plinthH + 3.5, 0.28, 0.34, pinkAccentMat));
  bGroup.add(createPerimeterBand(ring, plinthH + 10.6, 0.28, 0.34, pinkAccentMat));
  bGroup.add(createPerimeterBand(ring, topY + 0.28, 0.72, 0.4, whiteTrimMat));

  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 8);
  addCompactPortico(bGroup, wall, {
    width: 8.2, depth: 2.8, canopyY: 4.1, canopyH: 0.46, steps: 4,
    canopyMat: whiteTrimMat, pierMat: pinkAccentMat, stepMat: makeSolidMat('#b5b3ac', 0.84),
    darkPortalMat, arched: true,
  });
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: lightWallMat };
}

// 8. 江阳路北 011解剖楼（对照 011解剖楼.jpg：民国青灰清水砖二层+低坡挑檐屋顶+凹入双开木门雨篷+圆形浮雕徽记+011号楼牌）
export function buildJybAnatomyHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.72; // 估算
  const height = 7.4; // 估算：二层民国建筑
  const topY = plinthH + height;
  const greyBrickMat = cloneFacadeMat(mats.wallMat, '#7c8286', { cellWidth: 2.1 });
  const lightEaveMat = makeSolidMat('#e2e0da', 0.78);
  const slateRoofMat = makeTileRoofMat('#464d54', roofPbr);

  const part = createExtrudedPart(ring, [], plinthH, height, {
    ...mats,
    wallMat: greyBrickMat,
    plinthMat: makeSolidMat('#a8a9a6', 0.86),
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.14, 0.34, 0.72, lightEaveMat));

  const roof = createHipRoof(obb.length * 0.96, obb.width * 0.96, 2.2, slateRoofMat);
  roof.position.set(obb.cx, topY + 0.16, obb.cz);
  roof.rotation.y = -obb.angle;
  bGroup.add(roof);

  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 6);
  if (wall) {
    const eGroup = new THREE.Group();
    eGroup.position.set(wall.mx, 0, wall.mz);
    eGroup.rotation.y = wall.rotY;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 1.6), lightEaveMat);
    canopy.position.set(0, 3.2, 0.85);
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.6, 0.2), darkPortalMat);
    door.position.set(0, 1.6, 0.12);
    // 二层圆形浅灰浮雕徽记 + 蓝底白字“011号楼”牌（对照 011解剖楼.jpg）
    const medallion = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 14), lightEaveMat);
    medallion.rotation.x = Math.PI * 0.5;
    medallion.position.set(0, 5.8, 0.12);
    const numSign = createSignMesh('011号楼', 'dorm_blue_plaque', 1.5, 0.45, { transparent: false });
    numSign.position.set(Math.min(wall.len * 0.36, 5.0), 2.8, 0.22);
    eGroup.add(canopy, door, medallion, numSign);
    bGroup.add(eGroup);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: greyBrickMat };
}

// 9. 江阳路北 010药学实验楼（对照 010药学实验楼.jpg：乳白抹灰四层+浅灰白壁柱腰线+深灰水刷石勒脚+平挑檐+010门牌）
export function buildJybPharmacyLab(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.9; // 估算：深灰水刷石勒脚
  const height = 14.4; // 估算：四层
  const topY = plinthH + height;
  const creamWallMat = cloneFacadeMat(mats.wallMat, '#f2eee4', { cellWidth: 2.3 });
  const trimMat = makeSolidMat('#dcdad4', 0.78);
  const darkPlinthMat = makeSolidMat('#686a6b', 0.88);

  const part = createExtrudedPart(ring, [], plinthH, height, {
    ...mats,
    wallMat: creamWallMat,
    plinthMat: darkPlinthMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.14, 0.42, 0.72, trimMat));
  bGroup.add(createPerimeterBand(ring, plinthH + 3.55, 0.24, 0.36, trimMat));
  bGroup.add(createPerimeterBand(ring, plinthH + 7.15, 0.24, 0.36, trimMat));

  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 8);
  addCompactPortico(bGroup, wall, {
    width: 5.8, depth: 2.0, canopyY: 3.5, canopyH: 0.34, steps: 2,
    canopyMat: trimMat, pierMat: trimMat, darkPortalMat,
  });
  if (wall) {
    const sign = createSignMesh('010 药学楼', 'dorm_blue_plaque', 2.2, 0.52, { transparent: false });
    sign.position.set(wall.mx + wall.nx * 0.28, 3.0, wall.mz + wall.nz * 0.28);
    sign.rotation.y = wall.rotY;
    bGroup.add(sign);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: creamWallMat };
}

// 10. 江阳路南 021水工试验大厅（对照 021水工试验大厅.jpg：浅灰白竖向压型彩钢大跨厂房+深灰石勒脚+轻钢双坡人字顶+通长高侧窗+竖排黑字）
export function buildJynHydraulicHall(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 1.1; // 估算：深灰仿石砌块勒脚
  const height = 9.4; // 估算：高大单层试验厂房
  const topY = plinthH + height;
  const steelWallMat = cloneFacadeMat(mats.wallMat, '#e2e6ea', { cellWidth: 3.4, coolRatio: 0.45 });
  const darkBlockMat = makeSolidMat('#5d6268', 0.88);
  const steelRoofMat = makeSolidMat('#cfd8e0', 0.56, 0.28);
  const clerestoryMat = makeSolidMat('#324858', 0.22, 0.35);
  const whiteTrimMat = makeSolidMat('#eef1f4', 0.72);

  const part = createExtrudedPart(ring, [], plinthH, height, {
    ...mats,
    wallMat: steelWallMat,
    plinthMat: darkBlockMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 通长高侧采光窗带 + 白色彩钢收边
  bGroup.add(createPerimeterBand(ring, topY - 2.35, 1.55, 0.26, clerestoryMat));
  bGroup.add(createPerimeterBand(ring, topY - 0.16, 0.32, 0.42, whiteTrimMat));

  const roof = createGableRoof(obb.length * 0.98, obb.width * 0.98, 2.9, steelRoofMat, whiteTrimMat);
  roof.position.set(obb.cx, topY + 0.14, obb.cz);
  roof.rotation.y = -obb.angle;
  bGroup.add(roof);

  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 10) || findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 10);
  addCompactPortico(bGroup, wall, {
    width: 6.8, depth: 2.2, canopyY: 3.8, canopyH: 0.28, steps: 1,
    canopyMat: whiteTrimMat, pierMat: whiteTrimMat, darkPortalMat,
  });
  if (wall) {
    // 右侧转角竖排黑色“水工试验大厅”大字（对照 021水工试验大厅.jpg）
    const tx = -wall.nz;
    const tz = wall.nx;
    const vSign = createSignMesh('水工试验大厅', 'transparent_dark_vert', 1.45, 6.2, { transparent: true });
    vSign.position.set(
      wall.mx + tx * Math.min(wall.len * 0.36, 14) + wall.nx * 0.32,
      plinthH + height * 0.54,
      wall.mz + tz * Math.min(wall.len * 0.36, 14) + wall.nz * 0.32
    );
    vSign.rotation.y = wall.rotY;
    bGroup.add(vSign);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: steelWallMat };
}

// 11. 江阳路南 022水利行政楼（对照 022水利行政楼_01.jpg：洁白分格墙体+深灰蘑菇石勒脚+深蓝灰平齐女儿墙压顶+厚重白色悬挑入口门厅）
export function buildJynHydraulicAdmin(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.95; // 估算：深灰蘑菇石勒脚
  const height = 14.6; // 估算：四层行政主楼
  const topY = plinthH + height;
  const pureWhiteMat = cloneFacadeMat(mats.wallMat, '#f6f7f8', { cellWidth: 2.5 });
  const darkStoneMat = makeSolidMat('#5b6066', 0.88);
  const slateBlueCopingMat = makeSolidMat('#344c63', 0.68, 0.16);
  const whiteSlabMat = makeSolidMat('#f2f4f6', 0.7);

  const part = createExtrudedPart(ring, [], plinthH, height, {
    ...mats,
    wallMat: pureWhiteMat,
    plinthMat: darkStoneMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 顶部一圈深蓝灰色水平女儿墙压顶带（对照 022水利行政楼_01.jpg）
  bGroup.add(createPerimeterBand(ring, topY - 0.12, 0.92, 0.48, slateBlueCopingMat));
  bGroup.add(createPerimeterBand(ring, plinthH + 3.55, 0.22, 0.32, whiteSlabMat));

  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 8) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 8);
  addCompactPortico(bGroup, wall, {
    width: 8.6, depth: 3.1, canopyY: 4.0, canopyH: 0.68, steps: 4,
    canopyMat: whiteSlabMat, pierMat: whiteSlabMat, stepMat: darkStoneMat, darkPortalMat,
  });
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: pureWhiteMat };
}

// 12. 江阳路南 017美术学院设计楼（对照 017美术学院设计楼.jpg：白色竖条瓷砖高层柱网+平齐女儿墙+外凸白柱红褐砖厚平板雨篷门厅+红砖四级台阶）
export function buildJynArtDesignHall(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.78; // 估算
  const height = 18.6; // 估算：五至六层柱网教学楼
  const topY = plinthH + height;
  const whiteTileMat = cloneFacadeMat(mats.wallMat, '#f3f2ee', { cellWidth: 2.4 });
  const redBrickCanopyMat = makeSolidMat('#8b3b34', 0.76);
  const whitePierMat = makeSolidMat('#efeee9', 0.76);

  const part = createExtrudedPart(ring, [], plinthH, height, { ...mats, wallMat: whiteTileMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.12, 0.85, 0.45, whitePierMat));
  bGroup.add(createPerimeterBand(ring, plinthH + 3.6, 0.24, 0.34, whitePierMat));

  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 8) || findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 8);
  addCompactPortico(bGroup, wall, {
    width: 8.8, depth: 3.2, canopyY: 4.1, canopyH: 0.72, steps: 4,
    canopyMat: redBrickCanopyMat, pierMat: whitePierMat, stepMat: redBrickCanopyMat,
    darkPortalMat, bannerText: '扬州大学美术与设计学院', bannerStyle: 'sign_wall_maroon',
  });
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteTileMat };
}
