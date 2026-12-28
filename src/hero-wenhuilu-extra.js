// 文汇路校区补全精雕模块（对照 113 张官方实景图、13 张 360° 全景图与官方 2.5D 仿真底图）
// 所有重复柱列、壁柱、阳台、雨棚、温室骨架、水箱及杂物房均经 pushBox + addMerged 合批，严控 DrawCall
// 凡未在实景中直接量测的背面与局部尺寸均以“估算”标明
import * as THREE from 'three';
import { getReflectiveWindowTexture } from './textures.js';
import {
  addMerged,
  cloneFacadeMat,
  createExtrudedPart,
  createGableRoof,
  createHipRoof,
  createPerimeterBand,
  createPolygonHipRoof,
  createSignMesh,
  findWallEdgeFacing,
  getCachedSnowRoofMat,
  getCachedSolidMat,
  getCachedTileRoofMat,
  pushBox,
} from './hero-helpers.js';

function addPlateOnEdge(parent, edge, text, w = 1.22, h = 0.76, xOff = 0, y = 2.2, zOff = 0.16) {
  if (!edge) return null;
  const g = new THREE.Group();
  g.position.set(edge.mx, 0, edge.mz);
  g.rotation.y = edge.rotY;
  const p = createSignMesh(text, 'yzu_plate_whl', w, h, { transparent: false });
  p.position.set(xOff, y, zOff);
  g.add(p);
  parent.add(g);
  return g;
}

function makeEdgeGroup(edge) {
  const g = new THREE.Group();
  g.position.set(edge.mx, 0, edge.mz);
  g.rotation.y = edge.rotY;
  return g;
}

// 1) 003南门邮局（1F 白墙 + 墨绿中国邮政檐带 + 红陶瓦四坡顶 + SW 红色邮筒与白护栏）
export function buildWenhuiluPostOffice003(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.45;
  const totalH = 4.6;
  const whiteWall = cloneFacadeMat(mats.wallMat, '#f0f1ee', { cellWidth: 2.4, coolRatio: 0.35 });
  const greenFasciaMat = getCachedSolidMat('#18663a', 0.65);
  const redTileMat = getCachedTileRoofMat('#b64c38', roofPbr);
  const whiteTrimMat = getCachedSolidMat('#f2f3f0', 0.72);
  const postRedMat = getCachedSolidMat('#c82822', 0.46, 0.22);

  const part = createExtrudedPart(ring, null, plinthH, totalH, { ...mats, wallMat: whiteWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, totalH - 0.55, 0.72, 0.28, greenFasciaMat));
  bGroup.add(createPerimeterBand(ring, totalH + 0.04, 0.22, 0.46, whiteTrimMat));

  const roof = createPolygonHipRoof(ring, obb, 1.85, redTileMat);
  roof.position.y = totalH + 0.06;
  bGroup.add(roof);

  const southEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 16);
  if (southEdge) {
    const sg = makeEdgeGroup(southEdge);
    const door = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.75, 0.24), darkPortalMat);
    door.position.set(-southEdge.len * 0.22, 1.65, 0.14);
    const signL = createSignMesh('中国邮政 · 大学邮政局', 'whl_post_green', 8.4, 1.05, { transparent: false });
    signL.position.set(-southEdge.len * 0.18, 4.02, 0.26);
    const signR = createSignMesh('中国邮政 CHINA POST', 'whl_post_green', 7.4, 1.05, { transparent: false });
    signR.position.set(southEdge.len * 0.22, 4.02, 0.26);
    const plate = createSignMesh('003|南门邮局', 'yzu_plate_whl', 1.18, 0.74, { transparent: false });
    plate.position.set(southEdge.len * 0.42, 2.1, 0.18);
    // 红色圆筒中国邮政邮筒（估算位置西南角前）
    const pbox = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 1.35, 12), postRedMat);
    pbox.position.set(-southEdge.len * 0.42, 0.68, 1.25);
    pbox.castShadow = true;
    const pCap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 12), postRedMat);
    pCap.position.set(-southEdge.len * 0.42, 1.38, 1.25);
    // 门前白色护栏
    const rGeos = [];
    pushBox(rGeos, 9.6, 0.08, 0.06, -southEdge.len * 0.18, 0.96, 1.25);
    for (let i = -3; i <= 3; i += 1) {
      pushBox(rGeos, 0.06, 0.96, 0.06, -southEdge.len * 0.18 + i * 1.55, 0.48, 1.25);
    }
    addMerged(sg, rGeos, whiteTrimMat);
    sg.add(door, signL, signR, plate, pbox, pCap);
    bGroup.add(sg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, roof], extraWallMat: whiteWall };
}

// 2) 005幼儿园（3F 彩块平顶主楼 + 橘粉压顶 + 内凹庭院圆亭 + 翻新浅薄荷绿城堡垛口南门房，对照 005_01.jpg & 33_360.jpg）
export function buildWenhuiluKindergarten005(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.55;
  const totalH = 11.4;
  const creamWall = cloneFacadeMat(mats.wallMat, '#f2ecd8', { cellWidth: 2.3, coolRatio: 0.25 });
  const orangeMat = getCachedSolidMat('#e8925a', 0.72);
  const peachBandMat = getCachedSolidMat('#ebd2bf', 0.78);
  const skyBandMat = getCachedSolidMat('#c2dce8', 0.76);
  const mintBandMat = getCachedSolidMat('#c4e0c8', 0.76);
  const mintGateMat = getCachedSolidMat('#9cc9ac', 0.72);
  const towerGreenMat = getCachedSolidMat('#7ec262', 0.72);
  const turfMat = getCachedSolidMat('#3f9b3a', 0.90);
  const whiteMat = getCachedSolidMat('#f2f3ef', 0.72);
  const darkPlinthMat = getCachedSolidMat('#5e6266', 0.88);
  const roofCapMat = getCachedSnowRoofMat('#d6d4cc', 0.84);

  const part = createExtrudedPart(ring, null, plinthH, totalH, { ...mats, wallMat: creamWall, roofCapMat, plinthMat: darkPlinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 彩带对齐窗间墙/层间腰线，避开窗洞及南门房立面
  bGroup.add(createPerimeterBand(ring, 0.78, 0.40, 0.16, peachBandMat));
  bGroup.add(createPerimeterBand(ring, 3.85, 0.44, 0.16, skyBandMat));
  bGroup.add(createPerimeterBand(ring, 7.55, 0.44, 0.16, mintBandMat));
  bGroup.add(createPerimeterBand(ring, totalH - 0.16, 0.56, 0.38, orangeMat));

  // 西侧内凹庭院（x=285..303, z=391..403）草绿半圆形 3F 旋转筒体 + 橘顶 + 人工草坪
  const rot = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, totalH, 20), towerGreenMat);
  rot.position.set(299.6, totalH * 0.5, 397.4);
  rot.castShadow = true;
  const rotCap = new THREE.Mesh(new THREE.CylinderGeometry(4.95, 4.95, 0.55, 20), orangeMat);
  rotCap.position.set(299.6, totalH + 0.2, 397.4);
  const winGeos = [];
  for (const wy of [2.1, 5.7, 9.3]) {
    const wg = new THREE.CylinderGeometry(4.72, 4.72, 1.45, 20, 1, true);
    wg.translate(299.6, wy, 397.4);
    winGeos.push(wg);
  }
  addMerged(bGroup, winGeos, darkPortalMat);
  const turf = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.16, 10.6), turfMat);
  turf.position.set(291.2, 0.14, 397.4);
  turf.receiveShadow = true;
  bGroup.add(rot, rotCap, turf);

  // 南向城堡垛口 1F 翻新浅薄荷绿门房（对照 33_360.jpg）
  const southEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 20);
  if (southEdge) {
    const sg = makeEdgeGroup(southEdge);
    const gateHouse = new THREE.Mesh(new THREE.BoxGeometry(14.0, 4.2, 2.8), mintGateMat);
    gateHouse.position.set(0, 2.1, 1.4);
    gateHouse.castShadow = true;
    const gBase = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.85, 3.0), darkPlinthMat);
    gBase.position.set(0, 0.425, 1.4);
    const gGeos = [];
    for (let cx = -6.0; cx <= 6.01; cx += 2.0) {
      pushBox(gGeos, 0.95, 0.65, 0.48, cx, 4.52, 2.56);
    }
    addMerged(sg, gGeos, mintGateMat);
    for (const tx of [-5.8, 5.8]) {
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.10, 0.85, 12), mintGateMat);
      turret.position.set(tx, 4.62, 1.85);
      turret.castShadow = true;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.22, 1.75, 12), orangeMat);
      cone.position.set(tx, 5.92, 1.85);
      cone.castShadow = true;
      sg.add(turret, cone);
    }
    const archDoor = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.9, 0.28), darkPortalMat);
    archDoor.position.set(0, 1.55, 2.74);
    const sign = createSignMesh('扬州大学 第二幼儿园', 'whl_kg_castle', 9.2, 1.38, { transparent: false });
    sign.position.set(0, 3.45, 2.84);
    const plate = createSignMesh('005|幼儿园', 'yzu_plate_whl', 1.18, 0.74, { transparent: false });
    plate.position.set(5.4, 2.1, 2.84);
    const winL = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.25, 0.16), whiteMat);
    winL.position.set(-4.2, 2.1, 2.76);
    sg.add(gateHouse, gBase, archDoor, sign, plate, winL);
    bGroup.add(sg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, rot], extraWallMat: creamWall };
}

// 3) 007国际联合实验楼（6F 灰白主楼 + 7F 屋顶塔 + 南暖米柱廊 + 东 2F 报告厅/文化交流中心镂空齿状女儿墙）
export function buildWenhuiluIntlLab007(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.85;
  const totalH = 22.0; // 6F
  const tileWall = cloneFacadeMat(mats.wallMat, '#e3e5e2', { cellWidth: 2.3, coolRatio: 0.42 });
  const darkCopingMat = getCachedSolidMat('#6b7075', 0.80);
  const beigeStoneMat = getCachedSolidMat('#d6c4ac', 0.78);
  const lightPilMat = getCachedSolidMat('#eceee9', 0.76);
  const stepMat = getCachedSolidMat('#b6b8ba', 0.84);

  const part = createExtrudedPart(ring, null, plinthH, totalH, { ...mats, wallMat: tileWall, plinthMat: darkCopingMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, totalH - 0.12, 0.82, 0.50, darkCopingMat));

  // 西翼 7F 屋顶楼梯电梯塔（严格落位主轮廓内部）
  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(12.0, 3.4, 9.0), tileWall);
  tower.position.set(-obb.length * 0.30, totalH + 1.7, 0);
  tower.castShadow = true;
  const towerCap = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.45, 9.6), darkCopingMat);
  towerCap.position.set(-obb.length * 0.30, totalH + 3.45, 0);
  wrap.add(tower, towerCap);

  // 南北竖向浅灰壁柱合批（2F–6F）
  const pilGeos = [];
  const pSpan = obb.length * 0.86;
  const nBays = Math.max(8, Math.floor(pSpan / 5.4));
  for (let i = 0; i <= nBays; i += 1) {
    const px = (i / nBays - 0.5) * pSpan;
    for (const side of [-1, 1]) {
      pushBox(pilGeos, 0.42, totalH - 4.4, 0.34, px, 4.4 + (totalH - 4.4) * 0.5, side * (obb.width * 0.5 - 2.6));
    }
  }
  addMerged(wrap, pilGeos, lightPilMat);

  // 南向连续 1F 暖米石材柱廊（对照 007_01.jpg & 25_国际交流学术报告厅_360.jpg）
  const southEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 20);
  if (southEdge) {
    const sg = makeEdgeGroup(southEdge);
    const span = Math.min(southEdge.len * 0.86, 52);
    const colGeos = [];
    const nCols = Math.max(6, Math.floor(span / 6.0) + 1);
    for (let i = 0; i < nCols; i += 1) {
      const cx = (i / (nCols - 1) - 0.5) * span;
      pushBox(colGeos, 0.62, 4.1, 0.62, cx, 2.05, 2.85);
    }
    addMerged(sg, colGeos, beigeStoneMat);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(span + 1.8, 1.05, 3.5), beigeStoneMat);
    fascia.position.set(0, 4.42, 1.65);
    fascia.castShadow = true;
    const steps = new THREE.Mesh(new THREE.BoxGeometry(span + 1.6, 0.55, 3.8), stepMat);
    steps.position.set(0, 0.275, 1.9);
    steps.receiveShadow = true;
    const banner = createSignMesh(
      '农业与农产品安全国际合作联合实验室|Joint International Research Lab',
      'whl_lab_banner', Math.min(20, span * 0.45), 1.0, { transparent: false }
    );
    banner.position.set(-span * 0.16, 4.42, 3.44);
    const hallBanner = createSignMesh('国际交流学术报告厅|International Lecture Hall', 'whl_lab_banner', 9.6, 0.96, { transparent: false });
    hallBanner.position.set(span * 0.30, 4.42, 3.44);
    const plate = createSignMesh('007|国际实验楼', 'yzu_plate_whl', 1.24, 0.78, { transparent: false });
    plate.position.set(-span * 0.48, 2.25, 3.22);
    const door = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 0.26), darkPortalMat);
    door.position.set(-span * 0.16, 1.85, 0.16);
    sg.add(fascia, steps, banner, hallBanner, plate, door);
    bGroup.add(sg);
  }

  // 东侧 2F 外凸文化交流中心翼楼 + 标志性镂空齿状女儿墙（对照 26_国际文化交流中心_360.jpg）
  const eastEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 8);
  if (eastEdge) {
    const eg = makeEdgeGroup(eastEdge);
    const annex = new THREE.Mesh(new THREE.BoxGeometry(11.6, 8.4, 5.2), beigeStoneMat);
    annex.position.set(0, 4.2, 2.6);
    annex.castShadow = true;
    const tGeos = [];
    for (let tx = -5.2; tx <= 5.21; tx += 1.3) {
      pushBox(tGeos, 0.72, 0.72, 0.42, tx, 8.76, 4.98);
    }
    pushBox(tGeos, 11.8, 0.24, 0.46, 0, 9.22, 4.98);
    addMerged(eg, tGeos, lightPilMat);
    const eSign = createSignMesh('国际文化交流中心|Center of International Cultural Exchange', 'whl_lab_banner', 9.2, 1.05, { transparent: false });
    eSign.position.set(0, 5.95, 5.24);
    const eDoor = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.6, 0.26), darkPortalMat);
    eDoor.position.set(0, 2.0, 5.22);
    const eSteps = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.36, 1.4), stepMat);
    eSteps.position.set(0, 0.18, 5.85);
    eSteps.receiveShadow = true;
    eg.add(annex, eSign, eDoor, eSteps);
    bGroup.add(eg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, tower], extraWallMat: tileWall };
}

// 4) 008生技楼（6F 浅灰白主楼 + 右偏 4 跨蓝绿反射幕墙 + 7F 顶层白格栅女儿墙）
export function buildWenhuiluBiotech008(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.8;
  const totalH = 22.0; // 6F
  const whiteWall = cloneFacadeMat(mats.wallMat, '#e6e8e6', { cellWidth: 2.3, coolRatio: 0.46 });
  const trimWhite = getCachedSolidMat('#f2f4f2', 0.70);
  const curtainTex = getReflectiveWindowTexture('#4a92a4');
  curtainTex.wrapS = THREE.RepeatWrapping;
  curtainTex.wrapT = THREE.RepeatWrapping;
  curtainTex.repeat.set(2, 4);
  const curtainMat = new THREE.MeshStandardMaterial({
    map: curtainTex,
    color: '#7abed0',
    emissive: '#1e424e',
    emissiveIntensity: 0.25,
    roughness: 0.14,
    metalness: 0.44,
    envMapIntensity: 1.7,
  });

  const part = createExtrudedPart(ring, null, plinthH, totalH, { ...mats, wallMat: whiteWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  for (const by of [4.1, 18.3, 21.85]) {
    bGroup.add(createPerimeterBand(ring, by, 0.42, 0.48, trimWhite));
  }

  // 东翼 7F 屋顶设备层 + 白色镂空装饰格栅女儿墙
  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);
  const pentX = obb.length * 0.22;
  const pent = new THREE.Mesh(new THREE.BoxGeometry(18.0, 3.2, 11.0), whiteWall);
  pent.position.set(pentX, totalH + 1.6, 0);
  pent.castShadow = true;
  wrap.add(pent);
  const latGeos = [];
  for (let lx = -8.6; lx <= 8.61; lx += 1.43) {
    pushBox(latGeos, 0.20, 1.05, 0.22, pentX + lx, totalH + 3.72, 5.38);
    pushBox(latGeos, 0.20, 1.05, 0.22, pentX + lx, totalH + 3.72, -5.38);
  }
  pushBox(latGeos, 18.2, 0.24, 0.30, pentX, totalH + 4.30, 5.38);
  pushBox(latGeos, 18.2, 0.24, 0.30, pentX, totalH + 4.30, -5.38);
  addMerged(wrap, latGeos, trimWhite);

  // 南立面中右偏 4 跨竖向蓝绿反射幕墙 + 门厅台阶 + “生物科学与技术学院”
  const southEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 20);
  if (southEdge) {
    const sg = makeEdgeGroup(southEdge);
    const curtain = new THREE.Mesh(new THREE.BoxGeometry(14.0, 17.2, 0.45), curtainMat);
    curtain.position.set(5.0, 13.0, 0.24);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.48, 3.2), trimWhite);
    canopy.position.set(5.0, 4.15, 1.6);
    canopy.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.2, 0.24), darkPortalMat);
    door.position.set(5.0, 1.85, 0.14);
    const sign = createSignMesh('生物科学与技术学院', 'teaching_plaque', 9.2, 1.08, { transparent: false });
    sign.position.set(5.0, 4.25, 3.24);
    const plate = createSignMesh('008|生技楼', 'yzu_plate_whl', 1.24, 0.78, { transparent: false });
    plate.position.set(-2.8, 2.25, 0.2);
    sg.add(curtain, canopy, door, sign, plate);
    bGroup.add(sg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, pent], extraWallMat: whiteWall };
}

// 5) 010植保楼（翻新现状：两翼 3F 暖米黄涂料 + 中段 4F 天蓝反射幕墙 6×6 格 + 深灰小青瓦四坡 4 柱门廊“园艺与植物保护学院”，对照 P1/P2 园艺植保实拍与 010_01.jpg）
export function buildWenhuiluPlantProt010(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.8;
  const totalH = 11.4; // 两翼 3F
  const creamWall = cloneFacadeMat(mats.wallMat, '#ece4d0', { cellWidth: 2.3, coolRatio: 0.22 });
  const creamSolidMat = getCachedSolidMat('#ece4d0', 0.78);
  const plinthStoneMat = getCachedSolidMat('#8c9094', 0.88);
  const roofCapMat = getCachedSnowRoofMat('#6c7278', 0.86);
  const darkGreyTileMat = getCachedTileRoofMat('#3e464e', roofPbr);
  const mullionMat = getCachedSolidMat('#464e54', 0.62, 0.28);
  const brassMat = getCachedSolidMat('#c89c46', 0.30, 0.76);
  const stepMat = getCachedSolidMat('#c4c8cc', 0.82);
  const blueTex = getReflectiveWindowTexture('#4a92c4');
  blueTex.wrapS = THREE.RepeatWrapping;
  blueTex.wrapT = THREE.RepeatWrapping;
  blueTex.repeat.set(3, 3);
  const blueGlassMat = new THREE.MeshStandardMaterial({
    map: blueTex,
    color: '#88c4e4',
    emissive: '#183a52',
    emissiveIntensity: 0.20,
    roughness: 0.14,
    metalness: 0.45,
    envMapIntensity: 1.75,
  });

  const part = createExtrudedPart(ring, null, plinthH, totalH, { ...mats, wallMat: creamWall, roofCapMat, plinthMat: plinthStoneMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 4.0, 0.22, 0.24, creamSolidMat));
  bGroup.add(createPerimeterBand(ring, 7.6, 0.22, 0.24, creamSolidMat));
  bGroup.add(createPerimeterBand(ring, totalH - 0.12, 0.50, 0.40, roofCapMat));

  // 西主立面面向南北梧桐干道（实拍左缘见蓝白楼号牌 010）
  const westEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 18);
  const highlights = [part.bodyMesh];
  if (westEdge) {
    const wg = makeEdgeGroup(westEdge);
    // 4F 中段主楼块（严格收于西翼纵深内）
    const mid4F = new THREE.Mesh(new THREE.BoxGeometry(16.0, 3.8, 14.5), creamWall);
    mid4F.position.set(0, totalH + 1.9, -7.25);
    mid4F.castShadow = true;
    const midCap = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.36, 14.9), roofCapMat);
    midCap.position.set(0, totalH + 3.86, -7.25);
    wg.add(mid4F, midCap);
    highlights.push(mid4F);

    // 2F–4F 中央 6×6 格天蓝反射玻璃幕墙 + 深灰铝框格栅
    const cw = 13.2;
    const ch = 10.6;
    const cy = 9.5;
    const curtain = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, 0.34), blueGlassMat);
    curtain.position.set(0, cy, 0.18);
    wg.add(curtain);
    const mGeos = [];
    for (let i = 0; i <= 6; i += 1) {
      const mx = (i / 6 - 0.5) * cw;
      const my = cy + (i / 6 - 0.5) * ch;
      pushBox(mGeos, 0.14, ch + 0.12, 0.16, mx, cy, 0.38);
      pushBox(mGeos, cw + 0.12, 0.14, 0.16, 0, my, 0.38);
    }
    // 两侧 3F 翼窗下深灰百叶空调罩
    const wingSpan = Math.max(4, Math.min(10, westEdge.len * 0.5 - 8.2));
    for (const side of [-1, 1]) {
      for (let fl = 0; fl < 3; fl += 1) {
        const wy = plinthH + fl * 3.55 + 1.25;
        for (let wx = 0; wx < Math.max(1, Math.floor(wingSpan / 3.8)); wx += 1) {
          const ax = side * (8.2 + wx * 3.6);
          pushBox(mGeos, 1.05, 0.72, 0.38, ax, wy, 0.22);
        }
      }
    }
    addMerged(wg, mGeos, mullionMat);

    // 1F 四方柱暖米黄门廊 + 深青灰小青瓦四坡挑檐（抬高避让横幅文字）+ 两级花岗岩台阶 + 框式玻璃门 + 铜牌 + 柱面 010 楼牌
    const pColGeos = [];
    for (const px of [-6.2, -2.1, 2.1, 6.2]) {
      pushBox(pColGeos, 0.56, 4.35, 0.56, px, 2.175, 2.95);
    }
    pushBox(pColGeos, 14.6, 0.96, 3.25, 0, 4.02, 1.62);
    addMerged(wg, pColGeos, creamSolidMat);
    const pSteps = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.36, 3.6), stepMat);
    pSteps.position.set(0, 0.18, 1.8);
    pSteps.receiveShadow = true;
    const pRoof = createHipRoof(15.2, 3.8, 1.12, darkGreyTileMat);
    pRoof.position.set(0, 4.62, 1.65);
    const doorBack = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.55, 0.22), creamSolidMat);
    doorBack.position.set(0, 1.85, 0.12);
    const door = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.8, 0.24), blueGlassMat);
    door.position.set(0, 1.70, 0.20);
    const doorMullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.82, 0.30), mullionMat);
    doorMullion.position.set(0, 1.70, 0.24);
    const doorTransom = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.14, 0.30), mullionMat);
    doorTransom.position.set(0, 2.45, 0.24);
    const banner = createSignMesh('园艺与植物保护学院|College of Horticulture & Plant Protection', 'whl_hort_banner', 12.6, 1.00, { transparent: false });
    banner.position.set(0, 3.96, 3.30);
    const plaqueGeos = [];
    for (const px of [-3.6, -2.95, 2.95, 3.6]) {
      pushBox(plaqueGeos, 0.50, 0.36, 0.06, px, 1.85, 0.26);
    }
    addMerged(wg, plaqueGeos, brassMat);
    const plate = createSignMesh('010|植保楼', 'yzu_plate_whl', 1.15, 0.72, { transparent: false });
    plate.position.set(-6.2, 2.15, 3.28);
    wg.add(pSteps, pRoof, doorBack, door, doorMullion, doorTransom, banner, plate);
    bGroup.add(wg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: highlights, extraWallMat: creamWall };
}

// 6) 016院士楼（刘院士，2F 白粉墙 + 深灰矮勒脚 + 红陶瓦四坡顶，对照 016院士楼.jpg）
export function buildWenhuiluAcademicianLiu016(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.55;
  const totalH = 7.8;
  const whiteWall = cloneFacadeMat(mats.wallMat, '#eceee9', { cellWidth: 2.3, coolRatio: 0.30 });
  const darkPlinthMat = getCachedSolidMat('#585c60', 0.88);
  const whiteTrimMat = getCachedSolidMat('#f2f3ef', 0.72);
  const redTileMat = getCachedTileRoofMat('#b84e3b', roofPbr);

  const part = createExtrudedPart(ring, null, plinthH, totalH, { ...mats, wallMat: whiteWall, plinthMat: darkPlinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, totalH - 0.14, 0.42, 0.56, whiteTrimMat));
  const roof = createPolygonHipRoof(ring, obb, 2.5, redTileMat);
  roof.position.y = totalH + 0.05;
  bGroup.add(roof);

  const southEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 12);
  if (southEdge) {
    const sg = makeEdgeGroup(southEdge);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.36, 2.2), whiteTrimMat);
    canopy.position.set(0, 3.8, 1.1);
    const door = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.8, 0.22), darkPortalMat);
    door.position.set(0, 1.65, 0.14);
    const plate = createSignMesh('016|院士楼', 'yzu_plate_whl', 1.20, 0.76, { transparent: false });
    plate.position.set(3.2, 2.2, 0.16);
    sg.add(canopy, door, plate);
    bGroup.add(sg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, roof], extraWallMat: whiteWall };
}

// 7) 022推广楼（3F 浅灰水刷石 + 标志性红陶方砖厚女儿墙 + 层间水平遮阳板 + 3F 转角白镂空花格）
export function buildWenhuiluExtension022(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.8;
  const totalH = 11.4;
  const washedWall = cloneFacadeMat(mats.wallMat, '#cccfca', { cellWidth: 2.3, coolRatio: 0.32 });
  const plinthMat = getCachedSolidMat('#7b7f7c', 0.88);
  const redFasciaMat = getCachedTileRoofMat('#ad4738', roofPbr);
  const whiteMat = getCachedSolidMat('#eceee9', 0.76);

  const part = createExtrudedPart(ring, null, plinthH, totalH, { ...mats, wallMat: washedWall, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 4.0, 0.28, 0.42, whiteMat));
  bGroup.add(createPerimeterBand(ring, 7.6, 0.28, 0.42, whiteMat));
  bGroup.add(createPerimeterBand(ring, totalH - 0.12, 0.92, 0.72, redFasciaMat));

  // 3F 四角白色镂空混凝土花格（022推广楼.jpg）
  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  const latGeos = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let i = 0; i < 4; i += 1) {
        pushBox(latGeos, 0.18, 2.4, 0.18, sx * (obb.length * 0.46 - i * 0.72), 9.2, sz * (obb.width * 0.49));
      }
    }
  }
  addMerged(wrap, latGeos, whiteMat);
  bGroup.add(wrap);

  const endEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 8) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 10);
  if (endEdge) {
    const eg = makeEdgeGroup(endEdge);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.36, 2.4), whiteMat);
    canopy.position.set(0, 3.85, 1.2);
    const steps = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.48, 2.6), plinthMat);
    steps.position.set(0, 0.24, 1.3);
    const door = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.8, 0.24), darkPortalMat);
    door.position.set(0, 1.65, 0.14);
    const plate = createSignMesh('022|推广楼', 'yzu_plate_whl', 1.20, 0.76, { transparent: false });
    plate.position.set(2.8, 2.2, 0.16);
    eg.add(canopy, steps, door, plate);
    bGroup.add(eg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: washedWall };
}

// 8) 025测试中心楼（7F 白壁柱 + 1F/2F 暖粉米条砖腰带 + 屋顶白钢花架 + 暖棕面砖门厅竖牌）
export function buildWenhuiluTestingCenter025(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.8;
  const totalH = 25.4; // 7F
  const whiteWall = cloneFacadeMat(mats.wallMat, '#eceee9', { cellWidth: 2.3, coolRatio: 0.38 });
  const whiteMat = getCachedSolidMat('#f2f3f0', 0.72);
  const pinkBeigeBandMat = getCachedSolidMat('#cfb0a2', 0.76);
  const brownTileMat = getCachedSnowRoofMat('#9e745c', 0.78);

  const part = createExtrudedPart(ring, null, plinthH, totalH, { ...mats, wallMat: whiteWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 4.05, 0.95, 0.38, pinkBeigeBandMat));
  bGroup.add(createPerimeterBand(ring, totalH - 0.15, 0.62, 0.72, whiteMat));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 2F–7F 规整白竖向壁柱 + 屋顶东半段开放白色花架
  const pGeos = [];
  const pSpan = obb.length * 0.86;
  const bays = Math.max(8, Math.floor(pSpan / 5.6));
  for (let i = 0; i <= bays; i += 1) {
    const px = (i / bays - 0.5) * pSpan;
    for (const side of [-1, 1]) {
      pushBox(pGeos, 0.44, totalH - 4.6, 0.36, px, 4.6 + (totalH - 4.6) * 0.5, side * (obb.width * 0.5 - 1.2));
    }
  }
  const pgX0 = obb.length * 0.05;
  for (let gx = pgX0; gx <= obb.length * 0.42; gx += 4.6) {
    pushBox(pGeos, 0.36, 2.0, 0.36, gx, totalH + 1.0, -5.2);
    pushBox(pGeos, 0.36, 2.0, 0.36, gx, totalH + 1.0, 5.2);
    pushBox(pGeos, 0.36, 0.32, 11.2, gx, totalH + 2.05, 0);
  }
  pushBox(pGeos, obb.length * 0.38, 0.32, 0.32, obb.length * 0.235, totalH + 2.05, -5.2);
  pushBox(pGeos, obb.length * 0.38, 0.32, 0.32, obb.length * 0.235, totalH + 2.05, 5.2);
  addMerged(wrap, pGeos, whiteMat);

  // 南侧暖棕面砖 1F 门厅 + 4 方柱 + 白底竖向机构铭牌（对照 30_推广楼_360.jpg）
  const southEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 18);
  if (southEdge) {
    const sg = makeEdgeGroup(southEdge);
    const port = new THREE.Mesh(new THREE.BoxGeometry(12.2, 4.1, 3.2), brownTileMat);
    port.position.set(-southEdge.len * 0.14, 2.05, 1.6);
    port.castShadow = true;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.0, 0.26), darkPortalMat);
    glass.position.set(-southEdge.len * 0.14, 1.75, 3.16);
    const s1 = createSignMesh('扬州大学测试中心', 'whl_vertical_white', 0.62, 2.2, { transparent: false });
    s1.position.set(-southEdge.len * 0.14 - 4.4, 2.1, 3.26);
    const s2 = createSignMesh('扬州大学司法鉴定所', 'whl_vertical_white', 0.62, 2.2, { transparent: false });
    s2.position.set(-southEdge.len * 0.14 + 4.4, 2.1, 3.26);
    const s3 = createSignMesh('物质微区测试服务', 'whl_vertical_white', 0.56, 2.0, { transparent: false });
    s3.position.set(-southEdge.len * 0.14 - 5.5, 2.0, 3.26);
    const plate = createSignMesh('025|测试中心', 'yzu_plate_whl', 1.24, 0.78, { transparent: false });
    plate.position.set(-southEdge.len * 0.14 + 5.6, 2.35, 3.26);
    sg.add(port, glass, s1, s2, s3, plate);
    bGroup.add(sg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteWall };
}

// 9) 026农学楼（对照 026农学楼.jpg：中段 2F 平顶 6 圆柱额枋“農 學 樓” + 对称红陶瓦坡顶东西翼）
export function buildWenhuiluAgronomy026(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.65;
  const totalH = 8.4; // 2F
  const stuccoWall = cloneFacadeMat(mats.wallMat, '#dfe1dd', { cellWidth: 2.3, coolRatio: 0.30 });
  const whiteMat = getCachedSolidMat('#eef0ec', 0.72);
  const redTileMat = getCachedTileRoofMat('#b54c3b', roofPbr);

  const part = createExtrudedPart(ring, null, plinthH, totalH, { ...mats, wallMat: stuccoWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 中段突出 2F 平顶柱廊阁楼 + 6 根粗大白圆柱 + 立体鎏金繁体“農 學 樓”
  const midPav = new THREE.Mesh(new THREE.BoxGeometry(22.0, 9.6, obb.width + 2.6), stuccoWall);
  midPav.position.set(0, 4.8, 0.4);
  midPav.castShadow = true;
  const midParapet = new THREE.Mesh(new THREE.BoxGeometry(22.8, 0.72, obb.width + 3.2), whiteMat);
  midParapet.position.set(0, 9.65, 0.4);
  wrap.add(midPav, midParapet);

  const colGeos = [];
  const sz = obb.width * 0.5 + 1.55;
  for (let i = 0; i < 6; i += 1) {
    const cx = (i / 5 - 0.5) * 19.2;
    const cg = new THREE.CylinderGeometry(0.42, 0.46, 3.85, 14);
    cg.translate(cx, 1.925, sz);
    colGeos.push(cg);
    pushBox(colGeos, 0.48, 4.4, 0.42, cx, 7.1, sz - 0.25);
  }
  pushBox(colGeos, 22.8, 1.10, 2.2, 0, 4.40, sz - 0.55);
  addMerged(wrap, colGeos, whiteMat);

  const door = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.1, 0.30), darkPortalMat);
  door.position.set(0, 1.8, sz - 1.25);
  const goldSign = createSignMesh('農學樓', 'gate_gold_relief', 9.2, 2.2, { transparent: true });
  goldSign.position.set(0, 4.42, sz + 0.62);
  const plate = createSignMesh('026|农学楼', 'yzu_plate_whl', 1.24, 0.78, { transparent: false });
  plate.position.set(10.7, 2.2, sz + 0.28);
  wrap.add(door, goldSign, plate);

  // 左右对称 2F 红陶瓦坡顶翼（严格在 |lx| > 11.4 外，零碰中段平顶女儿墙）
  const wingLen = Math.max(12, obb.length * 0.5 - 11.6);
  for (const side of [-1, 1]) {
    const wRoof = createHipRoof(wingLen, obb.width * 0.90, 2.75, redTileMat);
    wRoof.position.set(side * (11.4 + wingLen * 0.5), totalH + 0.08, -0.4);
    wrap.add(wRoof);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, midPav], extraWallMat: stuccoWall };
}

// 10) 027院士楼（张院士，2F 两侧翼 + 中段 3F 跌落主楼 + 米白条形面砖，对照 027_01/_02.jpg）
export function buildWenhuiluAcademicianZhang027(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.65;
  const baseH = 7.6;
  const creamTileWall = cloneFacadeMat(mats.wallMat, '#eae4d6', { cellWidth: 2.3, coolRatio: 0.25 });
  const trimWhite = getCachedSolidMat('#f2eee4', 0.74);
  const plinthMat = getCachedSolidMat('#7d8082', 0.86);

  const part = createExtrudedPart(ring, null, plinthH, baseH, { ...mats, wallMat: creamTileWall, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, baseH - 0.12, 0.48, 0.44, trimWhite));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  const crown = new THREE.Mesh(new THREE.BoxGeometry(obb.length * 0.62, 3.6, obb.width * 0.92), creamTileWall);
  crown.position.set(0, baseH + 1.8, 0);
  crown.castShadow = true;
  const crownCap = new THREE.Mesh(new THREE.BoxGeometry(obb.length * 0.64, 0.48, obb.width * 0.95), trimWhite);
  crownCap.position.set(0, baseH + 3.65, 0);
  wrap.add(crown, crownCap);
  bGroup.add(wrap);

  const southEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 10);
  if (southEdge) {
    const sg = makeEdgeGroup(southEdge);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.36, 2.2), trimWhite);
    canopy.position.set(0, 3.8, 1.1);
    const steps = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.36, 2.4), plinthMat);
    steps.position.set(0, 0.18, 1.2);
    const door = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.75, 0.22), darkPortalMat);
    door.position.set(0, 1.65, 0.14);
    const plate = createSignMesh('027|张院士楼', 'yzu_plate_whl', 1.22, 0.76, { transparent: false });
    plate.position.set(4.2, 2.2, 0.16);
    sg.add(canopy, steps, door, plate);
    bGroup.add(sg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, crown], extraWallMat: creamTileWall };
}

// 11) 078禽业楼（2F 浅灰平顶转深灰四坡顶 + 1m 中灰勒脚 + 凸出灰壁柱，对照 078禽业楼.jpg & BV18_0230）
export function buildWenhuiluPoultry078(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 1.0;
  const totalH = 7.6;
  const greyWall = cloneFacadeMat(mats.wallMat, '#dfe2e0', { cellWidth: 2.3, coolRatio: 0.35 });
  const midGreyMat = getCachedSolidMat('#83888b', 0.86);
  const trimMat = getCachedSolidMat('#c9cdce', 0.78);
  const darkGreyRoofMat = getCachedTileRoofMat('#525860', roofPbr);

  const part = createExtrudedPart(ring, null, plinthH, totalH, { ...mats, wallMat: greyWall, plinthMat: midGreyMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, totalH - 0.12, 0.42, 0.44, trimMat));
  const roof = createPolygonHipRoof(ring, obb, 1.85, darkGreyRoofMat);
  roof.position.y = totalH + 0.05;
  bGroup.add(roof);

  // 紧贴真实多边形顶点（L 形轮廓零悬空！）生成灰壁柱
  const pGeos = [];
  for (const [vx, vz] of ring) {
    pushBox(pGeos, 0.44, totalH - plinthH, 0.44, vx, plinthH + (totalH - plinthH) * 0.5, vz);
  }
  addMerged(bGroup, pGeos, midGreyMat);

  const front = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 8);
  if (front) {
    const fg = makeEdgeGroup(front);
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.5, 0.22), darkPortalMat);
    door.position.set(0, 1.5, 0.14);
    fg.add(door);
    bGroup.add(fg);
    addPlateOnEdge(bGroup, front, '078|禽业楼', 1.18, 0.74, 2.4, 2.1);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, roof], extraWallMat: greyWall };
}

// 12) 045田径场看台（7 色分区阶梯看台 + 2F 播音室 + 平直悬挑银白顶棚 + 4 粗银柱/钢肋 + 4 白锥桅杆与斜拉钢索 + 南端白色镂空塔，对照 P2_045 & BV18_0124）
export function buildWenhuiluTrackStand045(bGroup, ring, obb, mats) {
  const plinthH = 0.5;
  const baseH = 3.2;
  const whiteWall = cloneFacadeMat(mats.wallMat, '#e5e7e6', { cellWidth: 2.5, coolRatio: 0.40 });
  const boothMat = getCachedSolidMat('#d4d0c8', 0.80);
  const whiteMat = getCachedSolidMat('#eef1f4', 0.64, 0.18);
  const silverColMat = getCachedSolidMat('#b6bcc2', 0.42, 0.52);
  const darkSteelMat = getCachedSolidMat('#464e56', 0.54, 0.46);
  const aisleMat = getCachedSolidMat('#c8ccce', 0.86);
  const glassDarkMat = getCachedSolidMat('#283440', 0.18, 0.45);
  const seatMats = {
    yellow: getCachedSolidMat('#e6c838', 0.72),
    green: getCachedSolidMat('#449c48', 0.74),
    mint: getCachedSolidMat('#8cc894', 0.74),
    orange: getCachedSolidMat('#e86a2c', 0.70),
  };

  const part = createExtrudedPart(ring, null, plinthH, baseH, { ...mats, wallMat: whiteWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  const eastDir = Math.sin(-obb.angle) >= 0 ? 1 : -1;
  const southXSign = Math.sin(obb.angle) >= 0 ? 1 : -1;
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(obb.length * 0.86, 4.4, 3.6), whiteWall);
  backWall.position.set(0, baseH + 2.2, -eastDir * (obb.width * 0.30));
  backWall.castShadow = true;
  wrap.add(backWall);

  // 南北对称 7 色区阶梯看台（南→北：黄|草绿|薄荷绿|亮橙红|薄荷绿|草绿|黄）+ 混凝土过道
  const zoneDefs = [
    ['yellow', 11.0],
    ['green', 11.0],
    ['mint', 10.6],
    ['orange', 14.0],
    ['mint', 10.6],
    ['green', 11.0],
    ['yellow', 11.0],
  ];
  const aisleW = 1.1;
  const totalSpan = zoneDefs.reduce((s, [, w]) => s + w, 0) + (zoneDefs.length - 1) * aisleW;
  const seatGeos = { yellow: [], green: [], mint: [], orange: [] };
  const aisleGeos = [];
  let cursor = -totalSpan * 0.5;
  zoneDefs.forEach(([key, zw], zi) => {
    const cx = (cursor + zw * 0.5) * southXSign;
    for (let r = 0; r < 6; r += 1) {
      const rowH = 0.64 * (r + 1);
      pushBox(seatGeos[key], zw - 0.14, rowH, 1.46, cx, baseH + rowH * 0.5, eastDir * (obb.width * 0.38 - r * 1.42));
    }
    cursor += zw;
    if (zi < zoneDefs.length - 1) {
      const ax = (cursor + aisleW * 0.5) * southXSign;
      for (let r = 0; r < 6; r += 1) {
        const rowH = 0.64 * (r + 1);
        pushBox(aisleGeos, aisleW, rowH + 0.04, 1.48, ax, baseH + rowH * 0.5, eastDir * (obb.width * 0.38 - r * 1.42));
      }
      cursor += aisleW;
    }
  });
  Object.entries(seatGeos).forEach(([k, arr]) => addMerged(wrap, arr, seatMats[k]));
  addMerged(wrap, aisleGeos, aisleMat);

  // 中部后凹 2F 播音/观礼室（抬升前移以便跑道侧清晰可见 3 组白框大窗 + 深灰格栅额枋）
  const boothZ = -eastDir * (obb.width * 0.02);
  const booth = new THREE.Mesh(new THREE.BoxGeometry(26.0, 3.6, 5.4), boothMat);
  booth.position.set(0, baseH + 5.1, boothZ);
  booth.castShadow = true;
  const boothFascia = new THREE.Mesh(new THREE.BoxGeometry(26.6, 0.56, 5.8), darkSteelMat);
  boothFascia.position.set(0, baseH + 6.85, boothZ);
  const bwGeos = [];
  for (const wx of [-8.0, 0, 8.0]) {
    pushBox(bwGeos, 5.6, 1.95, 0.24, wx, baseH + 5.2, boothZ + eastDir * 2.74);
  }
  addMerged(wrap, bwGeos, glassDarkMat);
  wrap.add(booth, boothFascia);

  // 平直矩形悬挑银白铝塑板顶棚 + 4 道深灰梭形悬挑肋梁 + 4 根粗银灰圆柱（对齐分色混凝土过道）
  const canopyZ = eastDir * (obb.width * 0.22);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(46.0, 0.52, 11.4), whiteMat);
  canopy.position.set(0, 10.65, canopyZ);
  canopy.castShadow = true;
  wrap.add(canopy);

  const colGeos = [];
  const ribGeos = [];
  const mastGeos = [];
  const cableGeos = [];
  for (const mx of [-18.1, -6.9, 6.9, 18.1]) {
    const cg = new THREE.CylinderGeometry(0.42, 0.48, 7.45, 12);
    cg.translate(mx, baseH + 3.72, eastDir * obb.width * 0.06);
    colGeos.push(cg);
    pushBox(ribGeos, 0.46, 0.56, 11.2, mx, 10.30, canopyZ);
    const mast = new THREE.ConeGeometry(0.32, 4.9, 10);
    mast.translate(mx, 13.35, eastDir * obb.width * 0.14);
    mastGeos.push(mast);
    for (const endOff of [-4.4, 4.4]) {
      const z0 = eastDir * obb.width * 0.14;
      const z1 = canopyZ + eastDir * endOff;
      const y0 = 15.4;
      const y1 = 10.92;
      const len = Math.hypot(z1 - z0, y1 - y0);
      const cab = new THREE.CylinderGeometry(0.03, 0.03, len, 5);
      cab.rotateX(Math.atan2(z1 - z0, y1 - y0));
      cab.translate(mx, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
      cableGeos.push(cab);
    }
  }
  // 南端白色镂空构架高塔（严格落于看台南端轮廓内）
  const tx = southXSign * (obb.length * 0.43);
  const tz = -eastDir * (obb.width * 0.14);
  for (const dx of [-1.05, 1.05]) {
    for (const dz of [-1.05, 1.05]) {
      pushBox(mastGeos, 0.22, 14.8, 0.22, tx + dx, 7.4, tz + dz);
    }
  }
  for (let ty = 3.5; ty <= 14.6; ty += 2.7) {
    pushBox(mastGeos, 2.3, 0.18, 0.18, tx, ty, tz - 1.05);
    pushBox(mastGeos, 2.3, 0.18, 0.18, tx, ty, tz + 1.05);
    pushBox(mastGeos, 0.18, 0.18, 2.3, tx - 1.05, ty, tz);
    pushBox(mastGeos, 0.18, 0.18, 2.3, tx + 1.05, ty, tz);
  }
  addMerged(wrap, colGeos, silverColMat);
  addMerged(wrap, ribGeos, darkSteelMat);
  addMerged(wrap, mastGeos, whiteMat);
  addMerged(wrap, cableGeos, darkSteelMat);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, backWall, booth, canopy], extraWallMat: whiteWall };
}

// 13) 043智能温室（园植） / 常温温室（矮白砖墙 + 白色钢骨 + 多连栋半透明天蓝玻璃锯齿人字顶）
export function buildWenhuiluGreenhouse043(bGroup, ring, obb, mats) {
  const plinthH = 0.2;
  const totalH = 0.95; // 矮白砖裙墙
  const whiteMat = getCachedSolidMat('#eef0ee', 0.74);
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#9ad0e6', roughness: 0.08, metalness: 0.14, transparent: true, opacity: 0.48, side: THREE.DoubleSide,
  });

  const part = createExtrudedPart(ring, null, plinthH, totalH, { ...mats, wallMat: whiteMat, plinthMat: whiteMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  const nSpans = Math.max(2, Math.round(obb.width / 6.8));
  const spanW = obb.width / nSpans;
  const len = obb.length * 0.96;
  const frameGeos = [];
  for (let i = 0; i <= nSpans; i += 1) {
    const sz = -obb.width * 0.5 + i * spanW;
    for (let k = 0; k <= 5; k += 1) {
      const px = (k / 5 - 0.5) * len;
      pushBox(frameGeos, 0.16, 2.8, 0.16, px, 2.2, sz);
    }
    pushBox(frameGeos, len, 0.16, 0.18, 0, 3.6, sz);
  }
  for (let i = 0; i < nSpans; i += 1) {
    const cz = -obb.width * 0.5 + (i + 0.5) * spanW;
    pushBox(frameGeos, len + 0.2, 0.14, 0.16, 0, 5.02, cz);
    for (const sx of [-len * 0.49, len * 0.49]) {
      pushBox(frameGeos, 0.16, 1.4, 0.16, sx, 4.32, cz);
    }
  }
  addMerged(wrap, frameGeos, whiteMat);

  for (let i = 0; i < nSpans; i += 1) {
    const cz = -obb.width * 0.5 + (i + 0.5) * spanW;
    const gRoof = createGableRoof(len - 0.4, spanW - 0.2, 1.35, glassMat, glassMat);
    gRoof.position.set(0, 3.62, cz);
    wrap.add(gRoof);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh] };
}

// 14) 北区学生公寓/宿舍家族（严格按 A/B/C/D/E 五家族 + 052/053 独立商铺综合楼分组实景还原）
export function buildWenhuiluDormCluster(bGroup, ring, obb, mats, darkPortalMat, roofPbr, bName) {
  const num = (bName.match(/(\d{3})/) || [])[1] || '047';
  const isFamA = num === '047' || num === '048';
  const isFamB = num === '054' || num === '055';
  const isFamC = ['080', '081', '082', '083', '084', '085', '086', '087', '088'].includes(num);
  const isFamD = num === '049' || num === '050' || num === '058' || num === '051';
  const isFamE = num === '079' || num === '089';
  const is052 = num === '052';
  const is053 = num === '053';

  const plinthH = 0.65;
  const totalH = isFamA || isFamB || isFamC || isFamE ? 20.2 : num === '051' ? 14.0 : is053 ? 17.4 : 17.2;
  const wallTint = isFamB ? '#f0eee8' : isFamC ? '#f2f3f1' : isFamD ? '#eef0ec' : '#f2f3f0';
  const wallMat = cloneFacadeMat(mats.wallMat, wallTint, { cellWidth: 2.2, coolRatio: 0.36 });
  const whiteMat = getCachedSolidMat('#f2f3ef', 0.72);
  const plinthHex = isFamC ? '#8a9096' : isFamD || is052 ? '#7e7b76' : '#a8aca8';
  const plinthMat = getCachedSolidMat(plinthHex, 0.86);
  const grillMat = getCachedSolidMat('#464e54', 0.56, 0.45);
  const redEaveMat = getCachedTileRoofMat('#a6503c', roofPbr);
  const blueCyanRoofMat = getCachedTileRoofMat('#4d7482', roofPbr);
  const darkGreyRoofMat = getCachedTileRoofMat('#50565c', roofPbr);
  const darkFlatCapMat = getCachedSnowRoofMat('#525860', 0.86);
  const blueBoardMat = getCachedSolidMat('#2c66a8', 0.62);

  const part = createExtrudedPart(ring, null, plinthH, totalH, {
    ...mats,
    wallMat,
    plinthMat,
    ...(isFamB || num === '079' || num === '080' ? { roofCapMat: darkFlatCapMat } : {}),
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);
  const dormHighlights = [part.bodyMesh];

  if (isFamA) {
    // 6F 白色镂空混凝土花架挑檐（两端 6 根悬挑梁）+ 1F/2F 防盗网 + 3F–6F 开放阳台
    bGroup.add(createPerimeterBand(ring, totalH - 0.14, 0.55, 0.52, whiteMat));
    const pGeos = [];
    for (const sx of [-1, 1]) {
      for (let k = -2.5; k <= 2.51; k += 1.0) {
        pushBox(pGeos, 2.2, 0.36, 0.24, sx * (obb.length * 0.5 + 0.9), totalH + 0.18, k * 1.9);
      }
    }
    const balSpan = obb.length * 0.84;
    for (let fl = 2; fl <= 5; fl += 1) {
      pushBox(pGeos, balSpan, 0.78, 0.88, 0, fl * 3.3 + 0.85, obb.width * 0.5 + 0.40);
      pushBox(pGeos, balSpan, 0.08, 0.08, 0, fl * 3.3 + 1.55, obb.width * 0.5 + 0.80);
    }
    addMerged(wrap, pGeos, whiteMat);
    const gGeos = [];
    for (const fy of [2.1, 5.2]) pushBox(gGeos, balSpan, 1.5, 0.18, 0, fy, obb.width * 0.5 + 0.14);
    addMerged(wrap, gGeos, grillMat);
  } else if (isFamB) {
    // 054/055：6F 红褐女儿墙檐带 + 深灰平屋顶 + 实心栏板外廊阳台（对照 BV18_0142）
    bGroup.add(createPerimeterBand(ring, totalH - 0.12, 0.65, 0.62, redEaveMat));
    const bGeos = [];
    for (let fl = 1; fl <= 5; fl += 1) {
      pushBox(bGeos, obb.length * 0.88, 1.02, 0.92, 0, fl * 3.25 + 0.9, obb.width * 0.5 + 0.42);
    }
    addMerged(wrap, bGeos, whiteMat);
  } else if (isFamC) {
    // 080–088：6F 双层深挑白水平檐口 + 中灰 1F 基座 + 端山墙楼梯间（平齐檐口）+ 蓝青双坡顶（080 半坡半平）
    bGroup.add(createPerimeterBand(ring, 3.35, 0.36, 0.22, plinthMat));
    bGroup.add(createPerimeterBand(ring, 16.6, 0.48, 0.95, whiteMat));
    bGroup.add(createPerimeterBand(ring, totalH - 0.18, 0.52, 0.95, whiteMat));
    const tGeos = [];
    const twGeos = [];
    pushBox(tGeos, 1.4, totalH - 0.55, 4.8, -obb.length * 0.5 - 0.25, (totalH - 0.55) * 0.5, 0);
    pushBox(tGeos, 1.4, totalH - 0.55, 4.8, obb.length * 0.5 + 0.25, (totalH - 0.55) * 0.5, 0);
    for (let fl = 0; fl < 6; fl += 1) {
      pushBox(twGeos, 0.18, 1.35, 1.6, -obb.length * 0.5 - 0.96, fl * 3.1 + 2.2, 0);
      pushBox(twGeos, 0.18, 1.35, 1.6, obb.length * 0.5 + 0.96, fl * 3.1 + 2.2, 0);
    }
    addMerged(wrap, tGeos, whiteMat);
    addMerged(wrap, twGeos, darkPortalMat);
    if (num === '080') {
      const eastSign = Math.cos(obb.angle) >= 0 ? 1 : -1;
      const gHalf = createGableRoof(obb.length * 0.50, obb.width * 1.03, 2.55, blueCyanRoofMat, whiteMat);
      gHalf.position.set(eastSign * obb.length * 0.25, totalH + 0.04, 0);
      wrap.add(gHalf);
      dormHighlights.push(gHalf);
    } else {
      const gFull = createGableRoof(obb.length * 0.99, obb.width * 1.03, 2.55, blueCyanRoofMat, whiteMat);
      gFull.position.set(0, totalH + 0.04, 0);
      wrap.add(gFull);
      dormHighlights.push(gFull);
    }
    const cEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14);
    if (cEdge) {
      const cg = makeEdgeGroup(cEdge);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.36, 2.2), whiteMat);
      canopy.position.set(0, 3.6, 1.1);
      const door = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.6, 0.22), darkPortalMat);
      door.position.set(0, 1.5, 0.12);
      cg.add(canopy, door);
      bGroup.add(cg);
    }
  } else if (isFamD) {
    // 5F（051 为 4F）老式单层挑白檐 + 1m 灰褐粗糙基座 + 小平雨棚（058 加建深灰四坡顶）
    bGroup.add(createPerimeterBand(ring, totalH - 0.14, 0.42, 0.56, whiteMat));
    if (num === '058') {
      const hip58 = createPolygonHipRoof(ring, obb, 2.1, darkGreyRoofMat);
      hip58.position.y = totalH + 0.06;
      bGroup.add(hip58);
      dormHighlights.push(hip58);
    }
    const cEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 12);
    if (cEdge) {
      const cg = makeEdgeGroup(cEdge);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.34, 1.9), whiteMat);
      canopy.position.set(0, 3.55, 0.95);
      const door = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.5, 0.22), darkPortalMat);
      door.position.set(0, 1.45, 0.12);
      cg.add(canopy, door);
      if (num === '058') {
        for (const bx of [-4.2, 4.2]) {
          const bd = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.35, 0.14), blueBoardMat);
          bd.position.set(bx, 1.85, 0.18);
          cg.add(bd);
        }
      }
      bGroup.add(cg);
    }
  } else if (isFamE) {
    // 079/089：6F + 1F/2F 混凝土腰线 + 单白檐 + 蓝青双坡顶（079 半坡半平）
    bGroup.add(createPerimeterBand(ring, 3.55, 0.44, 0.50, whiteMat));
    bGroup.add(createPerimeterBand(ring, totalH - 0.14, 0.44, 0.56, whiteMat));
    if (num === '079') {
      const eastSign = Math.cos(obb.angle) >= 0 ? 1 : -1;
      const gHalf = createGableRoof(obb.length * 0.50, obb.width * 1.03, 2.55, blueCyanRoofMat, whiteMat);
      gHalf.position.set(eastSign * obb.length * 0.25, totalH + 0.04, 0);
      wrap.add(gHalf);
      dormHighlights.push(gHalf);
      const cwGeos = [];
      for (const fl of [1, 2, 3, 4, 5]) {
        pushBox(cwGeos, 2.8, 1.45, 0.26, -obb.length * 0.48, fl * 3.25 + 1.9, obb.width * 0.5 + 0.08);
        pushBox(cwGeos, 0.26, 1.45, 2.8, -obb.length * 0.5 - 0.08, fl * 3.25 + 1.9, obb.width * 0.42);
      }
      addMerged(wrap, cwGeos, darkPortalMat);
    } else {
      const gFull = createGableRoof(obb.length * 0.99, obb.width * 1.03, 2.55, blueCyanRoofMat, whiteMat);
      gFull.position.set(0, totalH + 0.04, 0);
      wrap.add(gFull);
      dormHighlights.push(gFull);
      const eEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 8) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 10);
      if (eEdge) {
        const eg = makeEdgeGroup(eEdge);
        const lobby = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, 1.4), whiteMat);
        lobby.position.set(0, 1.6, 0.7);
        const bd = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 0.16), blueBoardMat);
        bd.position.set(4.6, 1.8, 0.18);
        eg.add(lobby, bd);
        bGroup.add(eg);
      }
    }
  } else if (is052) {
    // 052学生社团综合楼：5F 实心白阳台 + 北向 1F 校园商铺条（教育超市 NO:071 + 中国移动）
    bGroup.add(createPerimeterBand(ring, totalH - 0.14, 0.46, 0.56, whiteMat));
    const bGeos = [];
    for (let fl = 1; fl <= 4; fl += 1) {
      pushBox(bGeos, obb.length * 0.88, 1.0, 0.85, 0, fl * 3.25 + 0.9, obb.width * 0.5 + 0.36);
    }
    addMerged(wrap, bGeos, whiteMat);
    const nEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 12);
    if (nEdge) {
      const ng = makeEdgeGroup(nEdge);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.36, 2.2), whiteMat);
      canopy.position.set(0, 3.72, 1.1);
      const sSup = createSignMesh('江苏省教育超市', 'whl_supermarket_blue', 11.4, 1.25, { transparent: false });
      sSup.position.set(-5.8, 3.35, 2.22);
      const sMob = createSignMesh('中国移动', 'hhc_shop_mobile', 11.4, 1.25, { transparent: false });
      sMob.position.set(5.8, 3.35, 2.22);
      const gWin = new THREE.Mesh(new THREE.BoxGeometry(22.0, 2.55, 0.22), darkPortalMat);
      gWin.position.set(0, 1.35, 0.14);
      const mGeos = [];
      for (let mx = -11.0; mx <= 11.01; mx += 3.66) pushBox(mGeos, 0.18, 2.6, 0.28, mx, 1.35, 0.18);
      addMerged(ng, mGeos, whiteMat);
      ng.add(canopy, sSup, sMob, gWin);
      bGroup.add(ng);
    }
  } else if (is053) {
    // 053学生公寓综合楼：5F 端头垂直 5 层悬挑箱式阳台 + 5F 斜切倒角罩檐 + 北侧电信联通商铺
    bGroup.add(createPerimeterBand(ring, totalH - 0.14, 0.48, 0.56, whiteMat));
    const core = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.2, 8.2), whiteMat);
    core.position.set(-obb.length * 0.36, totalH + 1.1, 0);
    wrap.add(core);
    const bGeos = [];
    for (let fl = 0; fl < 5; fl += 1) {
      pushBox(bGeos, 2.1, fl === 0 ? 0.52 : 1.05, 5.2, -obb.length * 0.5 - 1.0, fl === 0 ? 3.5 : fl * 3.3 + 0.9, 0);
    }
    addMerged(wrap, bGeos, whiteMat);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.42, 5.8), whiteMat);
    hood.position.set(-obb.length * 0.5 - 1.1, totalH + 0.18, 0);
    hood.rotation.z = -0.26;
    wrap.add(hood);
    const nEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 14);
    if (nEdge) {
      const ng = makeEdgeGroup(nEdge);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.34, 2.0), whiteMat);
      canopy.position.set(-nEdge.len * 0.15, 3.65, 1.0);
      const sUni = createSignMesh('中国联通', 'hhc_shop_unicom', 9.2, 1.18, { transparent: false });
      sUni.position.set(-nEdge.len * 0.15 - 4.7, 3.32, 2.04);
      const sTel = createSignMesh('天翼', 'whl_shop_telecom', 9.2, 1.18, { transparent: false });
      sTel.position.set(-nEdge.len * 0.15 + 4.7, 3.32, 2.04);
      const gWin = new THREE.Mesh(new THREE.BoxGeometry(17.8, 2.5, 0.22), darkPortalMat);
      gWin.position.set(-nEdge.len * 0.15, 1.32, 0.14);
      const mGeos = [];
      for (let mx = -8.9; mx <= 8.91; mx += 3.56) pushBox(mGeos, 0.18, 2.56, 0.28, -nEdge.len * 0.15 + mx, 1.32, 0.18);
      addMerged(ng, mGeos, whiteMat);
      ng.add(canopy, sUni, sTel, gWin);
      bGroup.add(ng);
    }
  }

  addPlateOnEdge(bGroup, findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 10), num, 1.05, 0.68, 0, 2.25, 0.18);
  return { bodyMesh: part.bodyMesh, highlightMeshes: dormHighlights, extraWallMat: wallMat };
}

// 15) 苏农五村 1–19 栋家族化精雕（对照 苏农五村1–18栋.jpg：车库平房 / 绿半圆阳台 / 球形水箱 / 平改坡红瓦檐 / 淡粉紫阳台）
export function buildWenhuiluSunongBlock(bGroup, ring, obb, mats, darkPortalMat, roofPbr, bName) {
  const m = bName.match(/(\d+)栋/);
  const num = m ? parseInt(m[1], 10) : 1;
  const isFam1A = [2, 4, 5, 6].includes(num);
  const isFam1B = [1, 3].includes(num);
  const isFam2 = [7, 8, 9].includes(num);
  const isFam3A = [10, 11, 12].includes(num);
  const isFam3B = [13, 14, 15, 17].includes(num);
  const isFam4 = [16, 18, 19].includes(num);

  const is6F = num >= 10;
  const plinthH = isFam3A || isFam3B ? 1.2 : 0.65;
  const totalH = isFam3B ? 19.6 : is6F ? 19.4 : 16.2;
  const wallTint = isFam4 ? '#f0f1ef' : isFam3B ? '#e4e6e4' : isFam3A ? '#e2ceb4' : isFam2 ? '#d9c5a4' : '#decab2';
  const wallMat = cloneFacadeMat(mats.wallMat, wallTint, { cellWidth: 2.2, coolRatio: 0.28 });
  const plinthMat = getCachedSolidMat('#686c70', 0.88);
  const eaveGreyMat = getCachedSolidMat('#b5b8ba', 0.82);
  const redTileMat = getCachedTileRoofMat('#b04636', roofPbr);
  const greenSemiMat = getCachedSolidMat('#2e6e46', 0.72);
  const mauveMat = getCachedSolidMat('#c8a8b8', 0.74);
  const whiteFrameMat = getCachedSolidMat('#eceee9', 0.72);
  const tankMat = getCachedSolidMat('#b8c4cc', 0.56, 0.20);
  const solarMat = getCachedSolidMat('#2c4462', 0.28, 0.45);
  const shedRedDoor = getCachedSolidMat('#963b32', 0.74);

  const part = createExtrudedPart(ring, null, plinthH, totalH, { ...mats, wallMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  if (isFam3B) {
    // 标志性平改坡红瓦檐压顶
    bGroup.add(createPerimeterBand(ring, totalH - 0.14, 1.05, 0.75, redTileMat));
  } else if (isFam4) {
    bGroup.add(createPerimeterBand(ring, totalH - 0.16, 0.40, 0.56, whiteFrameMat));
    bGroup.add(createPerimeterBand(ring, totalH + 0.12, 0.26, 0.62, redTileMat));
  } else if (num === 1) {
    bGroup.add(createPerimeterBand(ring, totalH - 0.55, 0.34, 0.42, eaveGreyMat));
    bGroup.add(createPerimeterBand(ring, totalH - 0.10, 0.38, 0.68, eaveGreyMat));
  } else {
    bGroup.add(createPerimeterBand(ring, totalH - 0.12, 0.42, 0.62, eaveGreyMat));
  }

  // 阳台韵律合批
  const nBays = Math.max(3, Math.floor((obb.length * 0.80) / 8.5));
  const baySpan = obb.length * 0.80;
  const nFloors = is6F ? 6 : 5;
  const balGeos = [];
  const accentGeos = [];
  for (let b = 0; b < nBays; b += 1) {
    const bx = nBays === 1 ? 0 : (b / (nBays - 1) - 0.5) * baySpan;
    for (let fl = 1; fl < nFloors; fl += 1) {
      const by = plinthH + fl * 3.05 + 1.0;
      pushBox(balGeos, 3.6, 1.15, 0.95, bx, by, obb.width * 0.5 + 0.44);
      if (isFam2 || isFam3A || isFam3B) {
        const sc = new THREE.CylinderGeometry(0.62, 0.62, 0.16, 10, 1, false, 0, Math.PI);
        sc.rotateZ(Math.PI);
        sc.rotateX(Math.PI / 2);
        sc.translate(bx, by + 0.02, obb.width * 0.5 + 0.94);
        accentGeos.push(sc);
      } else if (isFam4) {
        pushBox(accentGeos, 3.66, 0.92, 0.16, bx, by - 0.05, obb.width * 0.5 + 0.94);
      }
    }
  }
  addMerged(wrap, balGeos, isFam4 ? whiteFrameMat : eaveGreyMat);
  if (accentGeos.length) addMerged(wrap, accentGeos, isFam4 ? mauveMat : greenSemiMat);

  // 家族一 (1–6栋)：南侧连排 1F 单层自行车/杂物平房 + 红/灰门
  if (isFam1A || isFam1B) {
    const sW = obb.length * 0.86;
    const shedGeos = [];
    const doorGeos = [];
    pushBox(shedGeos, sW, 2.35, 2.3, 0, 1.175, obb.width * 0.5 + 1.45);
    pushBox(shedGeos, sW + 0.3, 0.18, 2.6, 0, 2.42, obb.width * 0.5 + 1.48);
    const nDoors = Math.max(4, Math.floor(sW / 4.2));
    for (let di = 0; di < nDoors; di += 1) {
      const dx = (di / (nDoors - 1) - 0.5) * (sW - 2.4);
      pushBox(doorGeos, 1.15, 1.85, 0.12, dx, 0.95, obb.width * 0.5 + 2.62);
    }
    addMerged(wrap, shedGeos, eaveGreyMat);
    addMerged(wrap, doorGeos, shedRedDoor);
  }

  // 家族二与家族三 (7–15, 17栋)：屋顶球形水箱（3–4 座）+ 太阳能板阵列
  if (isFam2 || isFam3A || isFam3B) {
    const tankGeos = [];
    const solGeos = [];
    const nt = Math.min(4, Math.max(2, Math.floor(obb.length / 13)));
    for (let ti = 0; ti < nt; ti += 1) {
      const tx = (ti / Math.max(1, nt - 1) - 0.5) * obb.length * 0.62;
      const sp = new THREE.SphereGeometry(0.76, 12, 10);
      sp.translate(tx, totalH + 1.05, -1.6);
      tankGeos.push(sp);
      pushBox(solGeos, 1.8, 0.10, 1.25, tx + 2.1, totalH + 0.85, 1.8, 0.42);
    }
    addMerged(wrap, tankGeos, tankMat);
    addMerged(wrap, solGeos, solarMat);
  }

  addPlateOnEdge(bGroup, findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 10), `${num}栋`, 0.95, 0.62, 0, 2.2, 0.2);
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: wallMat };
}

// 16) 其余具背景照片/2.5D 底图支撑的精修楼宇（032/033/038P2/065/090/植保楼东实验室）
export function buildWenhuiluMinorLab(bGroup, ring, obb, mats, darkPortalMat, roofPbr, bName) {
  if (bName.includes('065水泵实验室')) {
    // 对照 BV18_0248/0254/0306：与 029 平行的 5F 纯白长条实验楼 + 深灰平屋顶 + 西端凸起 6F 电梯塔
    const whiteWall = cloneFacadeMat(mats.wallMat, '#f2f3f0', { cellWidth: 2.3, coolRatio: 0.42 });
    const trimMat = getCachedSolidMat('#eceee9', 0.74);
    const roofCapMat = getCachedSnowRoofMat('#565c62', 0.86);
    const totalH = 17.8;
    const part = createExtrudedPart(ring, null, 0.75, totalH, { ...mats, wallMat: whiteWall, roofCapMat });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    for (const fy of [3.7, 7.2, 10.7, 14.2]) {
      bGroup.add(createPerimeterBand(ring, fy, 0.24, 0.28, trimMat));
    }
    bGroup.add(createPerimeterBand(ring, totalH - 0.12, 0.56, 0.42, trimMat));
    const tower = new THREE.Mesh(new THREE.BoxGeometry(10.0, 3.2, 8.5), whiteWall);
    tower.position.set(242.0, totalH + 1.6, 5.0);
    tower.castShadow = true;
    const tCap = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.36, 8.9), roofCapMat);
    tCap.position.set(242.0, totalH + 3.26, 5.0);
    bGroup.add(tower, tCap);
    addPlateOnEdge(bGroup, findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14), '065|水泵实验', 1.24, 0.76);
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, tower], extraWallMat: whiteWall };
  }
  if (bName.includes('033微生物')) {
    // 对照 BV18_0324：2F 暖米白 U 形实验楼 + 砖红陶瓦四坡顶（抬升亮度并双面防护避免背光全黑）
    const creamGreyWall = cloneFacadeMat(mats.wallMat, '#ede8de', { cellWidth: 2.3, coolRatio: 0.22 });
    const redTileMat = getCachedTileRoofMat('#b24a38', roofPbr);
    const totalH = 7.6;
    const part = createExtrudedPart(ring, null, 0.65, totalH, { ...mats, wallMat: creamGreyWall });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    const roof = createPolygonHipRoof(ring, obb, 2.3, redTileMat);
    roof.position.y = totalH + 0.05;
    bGroup.add(roof);
    addPlateOnEdge(bGroup, findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 8) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 10), '033|微生物', 1.65, 1.02, 2.6, 2.15, 0.24);
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, roof], extraWallMat: creamGreyWall };
  }
  if (bName.includes('032方定一')) {
    // 对照 方定一雕像_02.jpg & 香樟_02.jpg 背景：3F 洁白平顶 + 厚重粗面花岗岩勒脚 + 水平条窗
    const whiteWall = cloneFacadeMat(mats.wallMat, '#eff0ee', { cellWidth: 2.3, coolRatio: 0.36 });
    const stonePlinthMat = getCachedSolidMat('#787b7d', 0.90);
    const whiteMat = getCachedSolidMat('#f2f3f0', 0.72);
    const totalH = 11.4;
    const part = createExtrudedPart(ring, null, 1.2, totalH, { ...mats, wallMat: whiteWall, plinthMat: stonePlinthMat });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, totalH - 0.14, 0.48, 0.48, whiteMat));
    addPlateOnEdge(bGroup, findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 6) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 8), '032|方定一', 1.2, 0.74);
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteWall };
  }
  if (bName.includes('038P2')) {
    // 2.5D 底图：2F 浅灰墙 + 亮蓝坡顶动物房
    const greyWall = cloneFacadeMat(mats.wallMat, '#dcdfe0', { cellWidth: 2.4, coolRatio: 0.35 });
    const blueRoofMat = getCachedSnowRoofMat('#2e6ca8', 0.48, 0.28);
    const totalH = 7.2;
    const part = createExtrudedPart(ring, null, 0.55, totalH, { ...mats, wallMat: greyWall });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    const roof = createHipRoof(obb.length * 0.94, obb.width * 0.94, 2.2, blueRoofMat);
    roof.position.set(obb.cx, totalH + 0.08, obb.cz);
    roof.rotation.y = -obb.angle;
    bGroup.add(roof);
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, roof], extraWallMat: greyWall };
  }
  if (bName.includes('090科技产业')) {
    // 2.5D 底图：3F 浅灰狭长平顶 + 淡砖红女儿墙饰边
    const greyWall = cloneFacadeMat(mats.wallMat, '#e2e4e4', { cellWidth: 2.4, coolRatio: 0.42 });
    const redAccentMat = getCachedSolidMat('#a84d3d', 0.78);
    const totalH = 11.6;
    const part = createExtrudedPart(ring, null, 0.65, totalH, { ...mats, wallMat: greyWall });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, totalH - 0.14, 0.58, 0.46, redAccentMat));
    addPlateOnEdge(bGroup, findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 12), '090|科技产业', 1.24, 0.76);
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: greyWall };
  }
  // 植保楼东实验室：同 010 水刷石 3F 平顶
  const washedWall = cloneFacadeMat(mats.wallMat, '#b5b9b4', { cellWidth: 2.3, coolRatio: 0.30 });
  const roofMat = getCachedSnowRoofMat('#8e9294', 0.88);
  const totalH = 11.4;
  const part = createExtrudedPart(ring, null, 0.75, totalH, { ...mats, wallMat: washedWall, roofCapMat: roofMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, totalH - 0.12, 0.48, 0.42, roofMat));
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: washedWall };
}
