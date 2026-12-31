// 六校区第二梯队玩法核心与地标楼宇实景精雕模块（12 座，严格对照官方实景照与 360° 全景图）
// 所有重复线脚、柱网、栏杆、空调罩与台阶均经 mergeTexturedGeometries 合批，严控 DrawCall 不增加卡顿
import * as THREE from 'three';
import {
  addCompactPortico,
  addMerged,
  addUvBox,
  cloneFacadeMat,
  getCachedSolidMat,
  getCachedTileRoofMat,
  createExtrudedPart,
  createGableRoof,
  createHipRoof,
  createPerimeterBand,
  createPolygonHipRoof,
  createSignMesh,
  findWallEdgeFacing,
  mergeTexturedGeometries,
  pushBox,
  ringArea,
  getCachedSnowRoofMat,
  applyRoofSnow,
} from './hero-helpers.js';
import { getReflectiveWindowTexture, getRoofTexture, getStoneTexture } from './textures.js';
import { getCachedBlenderModelSync } from './blender-models.js';
import { buildBambooClumpGroup } from './foliage-cards.js';

// 1. 瘦西湖 036藤花馆（对照 036藤花馆.jpg：砖红墙体+浅灰勒脚+后段红棕四坡顶+前平挑檐门厅+三方匾额）
export function buildShouxiTenghuaHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const blTenghua = getCachedBlenderModelSync('buildings', 'shouxi_tenghua_hall');
  if (blTenghua?.group) {
    const greyTrimMat = getCachedSolidMat('#d2d0c8', 0.8);
    const plinthPart = createExtrudedPart(ring, [], 0.95, 8.4, {
      ...mats,
      wallMat: greyTrimMat,
      plinthMat: greyTrimMat,
    });
    bGroup.add(plinthPart.plinthMesh);
    bGroup.add(createPerimeterBand(ring, 9.35 - 0.18, 0.42, 0.62, greyTrimMat));

    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);
    blTenghua.group.userData.noMerge = true;
    blTenghua.group.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      o.userData.noMerge = true;
      o.castShadow = o.material?.name !== 'shared_glass';
      o.receiveShadow = true;
    });
    wrap.add(blTenghua.group);

    // 红瓦坡顶按 036 精确 ring 生成（对照 036 实拍深红瓦 #8b4338，包裹至女儿墙内缘无黑边台沿）
    const redRoofMat = getCachedTileRoofMat('#8b4338', roofPbr);
    // 抽稀轮廓 <1.25m 微折角，避免 PolygonHipRoof 坐标聚类均值把檐口外推到局部墙面外
    let roofRing = ring;
    for (let pass = 0; pass < 2; pass += 1) {
      const out = [];
      const n = roofRing.length;
      for (let i = 0; i < n; i += 1) {
        const [px, pz] = roofRing[(i - 1 + n) % n];
        const [cx, cz] = roofRing[i];
        const [nx, nz] = roofRing[(i + 1) % n];
        const dx = nx - px, dz = nz - pz;
        const l2 = dx * dx + dz * dz || 1e-9;
        const t = Math.max(0, Math.min(1, ((cx - px) * dx + (cz - pz) * dz) / l2));
        const perp = Math.hypot(cx - (px + t * dx), cz - (pz + t * dz));
        if (perp > 1.25) out.push([cx, cz]);
      }
      if (out.length >= 4) roofRing = out;
    }
    const roof = createPolygonHipRoof(roofRing, obb, 2.35, redRoofMat);
    roof.position.y = 9.28;
    bGroup.add(roof);

    const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 6);
    addCompactPortico(bGroup, wall, {
      width: 6.2, depth: 2.4, canopyY: 3.7, canopyH: 0.36, steps: 2,
      canopyMat: greyTrimMat, pierMat: getCachedSolidMat('#a85140', 0.8), stepMat: greyTrimMat, darkPortalMat,
    });
    if (wall) {
      const sign = createSignMesh('藤 花 馆', 'library_sign', 3.4, 0.82, { transparent: false });
      sign.position.set(wall.mx + wall.nx * 0.38, 9.35 - 0.95, wall.mz + wall.nz * 0.38);
      sign.rotation.y = wall.rotY;
      sign.userData.noMerge = true;
      bGroup.add(sign);
    }
    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(obb.length + 4, 12.0, obb.width + 5), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(obb.cx, 6.0, obb.cz);
    pickProxy.rotation.y = -obb.angle;
    pickProxy.userData.noMerge = true;
    bGroup.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const plinthH = 0.95; // 估算：浅灰抹灰墙裙勒脚
  const height = 8.4; // 估算：二层历史馆舍高度
  const topY = plinthH + height;
  const brickWallMat = cloneFacadeMat(mats.wallMat, '#b55b48', { cellWidth: 2.2 });
  const greyTrimMat = getCachedSolidMat('#d2d0c8', 0.8);
  const darkWoodMat = getCachedSolidMat('#463129', 0.76);
  const redRoofMat = getCachedTileRoofMat('#8b4338', roofPbr);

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
    canopyMat: greyTrimMat, pierMat: getCachedSolidMat('#a85140', 0.8), stepMat: greyTrimMat, darkPortalMat,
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
  const greyWhiteMat = getCachedSolidMat('#e6e3dc', 0.76);
  const terrazzoMat = getCachedSolidMat('#8b837a', 0.86);
  const redParapetMat = getCachedSolidMat('#b65445', 0.8);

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

// 3. 瘦西湖 020虹桥专家楼（对照 020虹桥专家楼_正面_02.jpg 与背面航拍：纯白拉缝抹灰墙+0.45m低灰勒脚+白檐口+北翼错层双坡黛瓦与阶梯山墙+内凹空调平台+“虹桥阁”中式门楼、11级宽石阶、斜坡与石狮）
export function buildShouxiHongqiaoHotel(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.45;
  const whiteWallMat = cloneFacadeMat(mats.wallMat, '#f4f2ec', { cellWidth: 2.4 });
  const lightGreyPlinthMat = getCachedSolidMat('#a6a8aa', 0.84);
  const whiteCorniceMat = getCachedSolidMat('#eeece6', 0.72);
  const darkSlateTileMat = getCachedTileRoofMat('#33383e', roofPbr);
  const darkRoofDeckMat = getCachedSnowRoofMat('#3c4147', 0.90);
  const hvacGreyMat = getCachedSolidMat('#b8bec4', 0.62, 0.22);
  const crimsonBeamMat = getCachedSolidMat('#8c2620', 0.68);
  const blueBrickMat = getCachedSolidMat('#5b6168', 0.86);
  const stoneStepMat = getCachedSolidMat('#cccac2', 0.80);
  const lionStoneMat = getCachedSolidMat('#c8c5bc', 0.76);
  const lanternGoldMat = new THREE.MeshStandardMaterial({ color: '#ffcf6e', emissive: '#ffb84d', emissiveIntensity: 0.45, roughness: 0.35 });

  // 错层双段北翼（东高 11.8m / 西低 10.6m）+ 南延西翼（10.4m），严控 GIS 6 顶点范围 x=237.2..282.3, z=12.5..59.1
  const nwWest = addUvBox(bGroup, 249.5, 21.8, 23.6, 18.0, 0, 10.6, whiteWallMat, darkRoofDeckMat, lightGreyPlinthMat);
  const neEast = addUvBox(bGroup, 271.8, 21.8, 21.0, 17.6, 0, 11.8, whiteWallMat, darkSlateTileMat, lightGreyPlinthMat);
  const southWest = addUvBox(bGroup, 243.0, 44.8, 11.4, 28.4, 0, 10.4, whiteWallMat, darkSlateTileMat, lightGreyPlinthMat);
  const highlightMeshes = [nwWest, neEast, southWest];

  const trimGeos = [];
  const hvacGeos = [];
  // 白混凝土檐口与 0.45m 浅灰勒脚线
  pushBox(trimGeos, 24.4, 0.42, 18.8, 249.5, 10.6, 21.8);
  pushBox(trimGeos, 21.8, 0.42, 18.4, 271.8, 11.8, 21.8);
  pushBox(trimGeos, 12.2, 0.42, 29.0, 243.0, 10.4, 44.8);
  // 北翼阶梯状白粉山墙压顶（东高段与西低段两端）
  for (const [gx, topH] of [[282.0, 11.8], [261.3, 11.8], [238.0, 10.6]]) {
    pushBox(trimGeos, 0.55, 1.35, 18.4, gx, topH + 0.5, 21.8);
    pushBox(trimGeos, 0.62, 1.9, 12.0, gx, topH + 1.0, 21.8);
    pushBox(trimGeos, 0.68, 2.2, 5.2, gx, topH + 1.5, 21.8);
  }
  // 南侧 L 肘内凹空调设备平台（x=249..264, z=25..31）
  pushBox(hvacGeos, 14.5, 0.2, 5.4, 256.5, 10.7, 28.0);
  for (let i = 0; i < 4; i += 1) {
    pushBox(hvacGeos, 1.9, 1.25, 1.4, 251.5 + i * 3.1, 11.4, 28.1);
  }

  // 双坡黛瓦屋顶（严格避开空调平台，包裹 applyRoofSnow）
  const eastRoof = createGableRoof(20.6, 17.8, 3.0, darkSlateTileMat, whiteCorniceMat);
  eastRoof.position.set(271.8, 11.95, 21.8);
  const westNRoof = createGableRoof(22.8, 12.2, 2.5, darkSlateTileMat, whiteCorniceMat);
  westNRoof.position.set(249.5, 10.75, 19.2);
  const westSRoof = createHipRoof(12.2, 29.0, 2.7, darkSlateTileMat);
  westSRoof.position.set(243.0, 10.55, 44.8);
  bGroup.add(eastRoof, westNRoof, westSRoof);

  // 西翼南端墙东侧落地转角实墙墩（x=248.05，自勒脚顶直贯檐底），挂“虹橋專家樓”，避开窗列
  const vPier = new THREE.Mesh(new THREE.BoxGeometry(1.65, 9.95, 0.20), whiteCorniceMat);
  vPier.position.set(248.05, 5.425, 59.10);
  const vSign = createSignMesh('虹橋專家樓', 'transparent_gold_vert', 1.24, 5.4, { transparent: true });
  vSign.position.set(248.05, 6.2, 59.24);
  bGroup.add(vPier, vSign);

  // 门楼前浅灰石材铺装小广场（覆盖台阶、斜坡与石狮底座）
  const forecourt = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.14, 12.6), stoneStepMat);
  forecourt.position.set(234.0, 0.07, 65.8);
  forecourt.receiveShadow = true;
  bGroup.add(forecourt);

  // === “虹桥阁”中式黛瓦门楼 + 11 级宽石阶 + 双侧斜坡 + 青砖阶梯墙 + 一对石狮（x=233.5, z=59.8）===
  const gateGrp = new THREE.Group();
  gateGrp.position.set(233.5, 0, 59.8);
  const gRoof = createHipRoof(9.6, 5.6, 2.35, darkSlateTileMat);
  gRoof.position.set(0, 4.95, 0);
  gateGrp.add(gRoof);
  const crimsonGeos = [];
  const brickGeos = [];
  const stepGeos = [];
  // 门楼朱红楹联方柱与额枋 + 白墙门墩
  for (const cx of [-3.4, 3.4]) {
    pushBox(brickGeos, 1.3, 4.8, 3.6, cx * 1.15, 2.4, 0);
    pushBox(crimsonGeos, 0.36, 4.2, 0.36, cx * 0.65, 2.4, 1.55);
  }
  pushBox(crimsonGeos, 8.2, 0.55, 4.0, 0, 4.72, 0);
  const hqgPlaque = createSignMesh('虹 桥 阁', 'gold_brown_plaque', 3.4, 0.92, { transparent: false });
  hqgPlaque.position.set(0, 4.22, 2.08);
  gateGrp.add(hqgPlaque);
  // 悬挂一对黄宫灯
  for (const lx of [-2.2, 2.2]) {
    const lan = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.42, 8), lanternGoldMat);
    lan.position.set(lx, 3.72, 1.85);
    gateGrp.add(lan);
  }
  // 11 级宽石阶（z = +1.0..+6.4），平台高 y = 1.65m 顺接门楼
  for (let si = 0; si < 11; si += 1) {
    const sh = 1.65 - si * 0.145;
    pushBox(stepGeos, 6.2, sh, 0.50, 0, sh * 0.5, 1.2 + si * 0.48);
  }
  // 两侧斜坡道与青砖阶梯矮墙
  for (const side of [-1, 1]) {
    const rampG = new THREE.BoxGeometry(1.15, 0.26, 5.6);
    rampG.rotateX(0.28);
    rampG.translate(side * 4.35, 0.78, 3.7);
    stepGeos.push(rampG);
    for (let bi = 0; bi < 3; bi += 1) {
      pushBox(brickGeos, 0.42, 1.45 - bi * 0.35, 1.8, side * 3.35, (1.45 - bi * 0.35) * 0.5, 1.9 + bi * 1.75);
    }
    // 石狮坐墩与多部件蹲坐石狮（基座 + 胸腹 + 狮首 + 鬓毛环，替代简单球体）
    pushBox(brickGeos, 1.05, 0.86, 1.05, side * 3.9, 0.43, 6.6);
    const lPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.94), lionStoneMat);
    lPlinth.position.set(side * 3.9, 0.93, 6.6);
    const lTorso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.68), lionStoneMat);
    lTorso.position.set(side * 3.9, 1.28, 6.56);
    lTorso.rotation.x = -0.22;
    const lChest = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.42, 0.36), lionStoneMat);
    lChest.position.set(side * 3.9, 1.38, 6.80);
    const lHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 1), lionStoneMat);
    lHead.position.set(side * 3.9, 1.72, 6.82);
    const lMane = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.08, 6, 8), lionStoneMat);
    lMane.position.set(side * 3.9, 1.72, 6.72);
    lTorso.castShadow = true;
    gateGrp.add(lPlinth, lTorso, lChest, lHead, lMane);
  }
  addMerged(gateGrp, crimsonGeos, crimsonBeamMat);
  addMerged(gateGrp, brickGeos, blueBrickMat);
  addMerged(gateGrp, stepGeos, stoneStepMat, { castShadow: false });
  bGroup.add(gateGrp);

  addMerged(bGroup, trimGeos, whiteCorniceMat);
  addMerged(bGroup, hvacGeos, hvacGreyMat);

  return { bodyMesh: nwWest, highlightMeshes, extraWallMat: whiteWallMat };
}

// 3b. 瘦西湖 021虹桥专家楼餐厅（2F 江南白墙黛瓦合院 + “虹桥阁”后方独立 2F 坡顶阁楼 + 2 座弧形绿色庭院雨棚）
export function buildShouxiHongqiaoRestaurant021(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.50;
  const height = 7.4;
  const topY = plinthH + height;
  const whiteWallMat = cloneFacadeMat(mats.wallMat, '#f2f0ea', { cellWidth: 2.3 });
  const lightPlinthMat = getCachedSolidMat('#a4a6a8', 0.84);
  const whiteEaveMat = getCachedSolidMat('#efede6', 0.74);
  const blackTileMat = getCachedTileRoofMat('#32373d', roofPbr);
  const greenCanopyMat = new THREE.MeshStandardMaterial({
    color: '#2f6b4f',
    roughness: 0.36,
    metalness: 0.14,
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
  });
  const metalPoleMat = getCachedSolidMat('#424a46', 0.45, 0.55);

  const part = createExtrudedPart(ring, [], plinthH, height, {
    ...mats,
    wallMat: whiteWallMat,
    plinthMat: lightPlinthMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.12, 0.36, 0.56, whiteEaveMat));

  // 主体分区黛瓦坡顶（北长厅 + 中段 + 南独立阁楼）
  const northRoof = createHipRoof(7.8, 22.8, 2.2, blackTileMat);
  northRoof.position.set(217.2, topY + 0.1, 22.8);
  const midRoof = createHipRoof(19.2, 13.6, 2.4, blackTileMat);
  midRoof.position.set(222.8, topY + 0.1, 37.8);
  // 南侧紧邻“虹桥阁”后方的独立 2F 白墙黑瓦歇山/四坡阁楼（x=233.0, z=48.2，透过门楼清晰可见）
  const southPavBody = addUvBox(bGroup, 233.0, 48.2, 8.0, 8.0, 0, 8.6, whiteWallMat, blackTileMat, lightPlinthMat);
  const southPavRoof = createHipRoof(9.6, 9.6, 3.0, blackTileMat);
  southPavRoof.position.set(233.0, 8.75, 48.2);
  const pavEave = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.36, 9.0), whiteEaveMat);
  pavEave.position.set(233.0, 8.60, 48.2);
  const southWingBody = addUvBox(bGroup, 221.8, 52.9, 14.0, 14.0, 0.5, 7.6, whiteWallMat, blackTileMat, lightPlinthMat);
  const southWingRoof = createHipRoof(15.2, 15.2, 2.5, blackTileMat);
  southWingRoof.position.set(221.8, 8.2, 52.9);
  bGroup.add(northRoof, midRoof, pavEave, southPavRoof, southWingRoof);

  // 内院 2 座明显可见的弧形翠绿庭院雨棚（移至内院空地，避免被主楼遮挡）
  const brightGreenCanopyMat = new THREE.MeshStandardMaterial({
    color: '#2e8858', roughness: 0.34, metalness: 0.12, transparent: true, opacity: 0.90, side: THREE.DoubleSide,
  });
  const poleGeos = [];
  for (const [cx, cz, cw, cd] of [[228.5, 19.5, 5.8, 9.2], [233.2, 36.2, 5.4, 8.0]]) {
    const canopyGeo = new THREE.CylinderGeometry(cw * 0.62, cw * 0.62, cd, 12, 1, true, -0.82, 1.64);
    canopyGeo.rotateZ(Math.PI / 2);
    canopyGeo.rotateY(Math.PI / 2);
    canopyGeo.scale(1.0, 0.45, 1.0);
    const canopy = new THREE.Mesh(canopyGeo, brightGreenCanopyMat);
    canopy.position.set(cx, 3.6, cz);
    canopy.castShadow = true;
    bGroup.add(canopy);
    for (const px of [-cw * 0.42, cw * 0.42]) {
      for (const pz of [-cd * 0.42, cd * 0.42]) {
        pushBox(poleGeos, 0.14, 3.8, 0.14, cx + px, 1.9, cz + pz);
      }
    }
  }
  addMerged(bGroup, poleGeos, metalPoleMat);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, southPavBody, southWingBody], extraWallMat: whiteWallMat };
}

// 3c. 瘦西湖 038/040/044/045 四座 U 形青砖黛瓦历史合院（高对比白缝青砖 + 深炭灰腰线 + 朱红木檐底 + 完整三翼暖中灰瓦顶 + 逐栋个性化差异）
export function buildShouxiHistoricCourtyard(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { is044 = false, code = '' } = {}) {
  const is040 = code === '040';
  const is038 = code === '038';
  const is045 = code === '045';
  const isSfa = is044 || code === '044';
  const plinthH = 0.65;
  const height = 7.8; // 2F 历史合院（估算）
  const topY = plinthH + height;
  // mats.wallMat 为深青灰砖，使用高明度乘色还原清晰蓝灰青砖与白色灰缝
  const brickWallMat = cloneFacadeMat(mats.wallMat, '#e2e8ee', { cellWidth: 2.2 });
  const solidBrickGableMat = new THREE.MeshStandardMaterial({
    map: getStoneTexture('#7a818a'),
    roughness: 0.88,
    metalness: 0.02,
  });
  const darkPlinthMat = getCachedSolidMat('#424850', 0.88);
  const charcoalBandMat = getCachedSolidMat('#3d434a', 0.84);
  const crimsonFasciaMat = getCachedSolidMat('#8f2d26', 0.72);
  const warmGreyTileMat = getCachedTileRoofMat('#78756e', roofPbr);
  const stoneRailMat = getCachedSolidMat('#e6e2d8', 0.78);

  const part = createExtrudedPart(ring, [], plinthH, height, {
    ...mats,
    wallMat: brickWallMat,
    plinthMat: darkPlinthMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 深炭灰 1F/2F 水平腰线 + 灰瓦檐口正下方朱红色木封檐板（严密搭接消除 16cm 缝隙）
  bGroup.add(createPerimeterBand(ring, plinthH + 3.65, 0.24, 0.34, charcoalBandMat));
  bGroup.add(createPerimeterBand(ring, topY - 0.36, 0.22, 0.22, crimsonFasciaMat));
  bGroup.add(createPerimeterBand(ring, topY - 0.14, 0.14, 0.65, warmGreyTileMat));

  // 完整三翼暖中灰小青瓦四坡顶：直接依据 12 顶点阶梯 Π 形 GIS 轮廓建屋顶（北主翼宽~38.3m，东南/西南耳翼向外扩宽），消除 NW/NE 悬空与平顶裸露
  let innerW = 16;
  let innerCx = obb.cx;
  let innerZ = obb.cz;
  if (ring.length === 12) {
    const nX0 = Math.min(ring[0][0], ring[11][0]);
    const nX1 = Math.max(ring[1][0], ring[2][0]);
    const nZ0 = Math.min(ring[0][1], ring[1][1]);
    const nZ1 = Math.max(ring[6][1], ring[7][1], ring[2][1], ring[11][1]);
    const mainNorthRoof = createHipRoof((nX1 - nX0) + 1.8, (nZ1 - nZ0) + 1.9, 2.75, warmGreyTileMat);
    mainNorthRoof.position.set((nX0 + nX1) * 0.5, topY - 0.02, (nZ0 + nZ1) * 0.5);
    bGroup.add(mainNorthRoof);

    const eX0 = Math.min(ring[5][0], ring[6][0]);
    const eX1 = Math.max(ring[3][0], ring[4][0]);
    const eZ0 = Math.min(ring[2][1], ring[3][1], ring[6][1]) - 1.4;
    const eZ1 = Math.max(ring[4][1], ring[5][1]);
    const eRoof = createHipRoof((eX1 - eX0) + 1.8, (eZ1 - eZ0) + 1.6, 2.55, warmGreyTileMat);
    eRoof.position.set((eX0 + eX1) * 0.5, topY - 0.02, (eZ0 + eZ1) * 0.5);
    bGroup.add(eRoof);

    const wX0 = Math.min(ring[9][0], ring[10][0]);
    const wX1 = Math.max(ring[7][0], ring[8][0]);
    const wZ0 = Math.min(ring[10][1], ring[11][1], ring[7][1]) - 1.4;
    const wZ1 = Math.max(ring[8][1], ring[9][1]);
    const wRoof = createHipRoof((wX1 - wX0) + 1.8, (wZ1 - wZ0) + 1.6, 2.55, warmGreyTileMat);
    wRoof.position.set((wX0 + wX1) * 0.5, topY - 0.02, (wZ0 + wZ1) * 0.5);
    bGroup.add(wRoof);

    innerW = Math.max(8, (eX0 - wX1) - 0.4);
    innerCx = (wX1 + eX0) * 0.5;
    innerZ = Math.max(ring[6][1], ring[7][1]);
  } else {
    let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
    for (const [rx, rz] of ring) {
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (rz < minZ) minZ = rz;
      if (rz > maxZ) maxZ = rz;
    }
    innerCx = (minX + maxX) * 0.5;
    const totalW = maxX - minX;
    const totalD = maxZ - minZ;
    const northRoofD = 11.4;
    const wingW = 11.2;
    const mainNorthRoof = createHipRoof(totalW * 0.96 + 0.6, northRoofD + 0.8, 2.75, warmGreyTileMat);
    mainNorthRoof.position.set(innerCx, topY + 0.12, minZ + northRoofD * 0.5 + 0.2);
    bGroup.add(mainNorthRoof);
    for (const sx of [-1, 1]) {
      const wx = sx < 0 ? minX + wingW * 0.5 + 0.1 : maxX - wingW * 0.5 - 0.1;
      const wingD = totalD - 2.0;
      const wRoof = createHipRoof(wingW + 0.8, wingD, 2.45, warmGreyTileMat);
      wRoof.position.set(wx, topY + 0.12, maxZ - wingD * 0.5 + 0.2);
      bGroup.add(wRoof);
    }
    innerW = Math.max(8, totalW - wingW * 2 - 0.6);
    innerZ = minZ + northRoofD + 0.2;
  }

  // 南向内院 2F 退凹宝瓶栏杆外廊（严限内院净宽，镂空竖栏杆替代实心白板）
  const railGeos = [];
  const pierGeos = [];
  pushBox(railGeos, innerW, 0.20, 1.35, innerCx, plinthH + 3.65, innerZ + 0.55);
  pushBox(railGeos, innerW, 0.14, 0.20, innerCx, plinthH + 4.62, innerZ + 1.16);
  pushBox(railGeos, innerW, 0.14, 0.20, innerCx, plinthH + 3.82, innerZ + 1.16);
  const nBal = Math.max(8, Math.floor(innerW / 0.9));
  for (let i = 0; i <= nBal; i += 1) {
    const bx = innerCx - innerW * 0.48 + (i / nBal) * (innerW * 0.96);
    pushBox(railGeos, 0.12, 0.72, 0.12, bx, plinthH + 4.22, innerZ + 1.16);
  }
  for (let i = -2; i <= 2; i += 1) {
    pushBox(pierGeos, 0.38, 3.6, 0.38, innerCx + i * (innerW * 0.24), plinthH + 5.6, innerZ + 1.10);
  }
  const darkMaroonRailMat = getCachedSolidMat('#6e2420', 0.72);
  const latticeWhiteMat = getCachedSolidMat('#f2f0ea', 0.80);
  addMerged(bGroup, railGeos, is040 ? darkMaroonRailMat : stoneRailMat);
  addMerged(bGroup, pierGeos, solidBrickGableMat);

  // 040原外语楼（文学院）：屋顶白色方亭通气帽 + 深棕红栏杆 + 4 幅先贤柱牌 + 竖金铜牌 + 圆形校徽 + 侧墙白花格亮窗
  if (is040) {
    const cupola = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 2.6), latticeWhiteMat);
    cupola.position.set(innerCx, topY + 2.75, innerZ - 5.2);
    const cupolaCap = createHipRoof(3.1, 3.1, 0.85, warmGreyTileMat);
    cupolaCap.position.set(innerCx, topY + 3.85, innerZ - 5.2);
    bGroup.add(cupola, cupolaCap);
    const scholars = ['孙龙父', '任中敏', '顾随', '钱玄同'];
    for (let i = 0; i < 4; i += 1) {
      const px = innerCx + (i - 1.5) * (innerW * 0.24);
      const sp = createSignMesh(scholars[i], 'scholar_portrait', 0.56, 0.56, { transparent: false });
      sp.position.set(px, plinthH + 2.35, innerZ + 1.32);
      bGroup.add(sp);
    }
    const v1 = createSignMesh('文学院', 'vertical_gold', 0.52, 1.55, { transparent: false });
    v1.position.set(innerCx - innerW * 0.12, plinthH + 2.85, innerZ + 1.34);
    const v2 = createSignMesh('扬州大学', 'vertical_gold', 0.52, 1.55, { transparent: false });
    v2.position.set(innerCx - innerW * 0.12, plinthH + 1.25, innerZ + 1.34);
    const emblem = createSignMesh('扬大', 'yzu_emblem', 1.25, 1.25, { transparent: true });
    emblem.position.set(innerCx + innerW * 0.48, plinthH + 5.4, innerZ + 1.15);
    bGroup.add(v1, v2, emblem);
    for (const sx of [-1, 1]) {
      const lx = sx < 0 ? innerCx - innerW * 0.5 - 11.4 : innerCx + innerW * 0.5 + 11.4;
      const lat = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, 1.6), latticeWhiteMat);
      lat.position.set(lx, plinthH + 5.6, innerZ);
      bGroup.add(lat);
    }
  }
  // 038原数学楼：中央砖柱叠挂两块竖金铜牌 + 院内水泥硬铺地坪
  if (is038) {
    const v1 = createSignMesh('原数学楼', 'vertical_gold', 0.52, 1.55, { transparent: false });
    v1.position.set(innerCx - innerW * 0.24, plinthH + 2.85, innerZ + 1.34);
    const v2 = createSignMesh('扬州大学', 'vertical_gold', 0.52, 1.55, { transparent: false });
    v2.position.set(innerCx - innerW * 0.24, plinthH + 1.25, innerZ + 1.34);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(innerW + 0.8, 0.08, 9.2), getCachedSolidMat('#c8cac6', 0.90));
    apron.position.set(innerCx, 0.04, innerZ + 4.8);
    apron.receiveShadow = true;
    bGroup.add(v1, v2, apron);
  }
  // 045中文楼：青砖山墙十字交叉老虎窗 + 东西翼山墙实测中心白色镂空花格窗 + 蓝白 045 楼牌
  if (is045) {
    const dormer = createGableRoof(7.2, 6.2, 1.65, warmGreyTileMat, solidBrickGableMat);
    dormer.position.set(innerCx, topY + 2.25, innerZ - 5.4);
    dormer.rotation.y = Math.PI / 2;
    bGroup.add(dormer);
    for (const [gx, gz, sx] of [[-42.58, -62.3, -1], [16.58, -63.75, 1]]) {
      // 实心青砖衬墙遮蔽通用 2F 窗贴图，再嵌白色镂空花格亮窗
      const blankBack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.6, 10.6), solidBrickGableMat);
      blankBack.position.set(gx - sx * 0.06, plinthH + 5.75, gz);
      bGroup.add(blankBack);
      const bg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.56, 2.16), darkPortalMat);
      bg.position.set(gx + sx * 0.06, plinthH + 5.7, gz);
      bGroup.add(bg);
      const latGeos = [];
      for (const dy of [-0.74, -0.25, 0.25, 0.74]) pushBox(latGeos, 0.12, 0.08, 2.20, gx + sx * 0.11, plinthH + 5.7 + dy, gz);
      for (const dz of [-1.04, -0.52, 0, 0.52, 1.04]) pushBox(latGeos, 0.12, 1.58, 0.08, gx + sx * 0.11, plinthH + 5.7, gz + dz);
      addMerged(bGroup, latGeos, latticeWhiteMat, { castShadow: false });
    }
    const plate = createSignMesh('045|原中文楼', 'street_plate_blue', 0.96, 0.58, { transparent: false });
    plate.rotation.y = -Math.PI / 2;
    plate.position.set(-42.72, plinthH + 2.2, -59.8);
    bGroup.add(plate);
  }
  // 044原历史楼（社会发展学院）：西侧山墙文化墙徽记 + 南向 2F 外廊橙金横匾“揚州大學 社會發展學院”
  if (isSfa) {
    const sfaBanner = createSignMesh('揚州大學 社會發展學院', 'sfa_gold_banner', 6.4, 0.88, { transparent: false });
    sfaBanner.position.set(innerCx, plinthH + 4.24, innerZ + 1.32);
    bGroup.add(sfaBanner);
    const wallX = 110.86;
    const wallZ = -76.05;
    // 无窗实心青砖山墙覆面（完全遮蔽通用窗户贴图）+ 浅灰白勾缝细线
    const blankGable = new THREE.Mesh(new THREE.BoxGeometry(0.24, height - 0.15, 11.4), solidBrickGableMat);
    blankGable.position.set(wallX, plinthH + (height - 0.15) * 0.5, wallZ);
    bGroup.add(blankGable);
    const signX = wallX - 0.16;
    const emblem = createSignMesh('社发', 'sfa_emblem', 1.65, 1.65, { transparent: true });
    emblem.rotation.y = -Math.PI / 2;
    emblem.position.set(signX, 6.25, wallZ + 3.2);
    const mottoL = createSignMesh('忠實不欺', 'sfa_motto_vert', 0.96, 3.45, { transparent: true });
    mottoL.rotation.y = -Math.PI / 2;
    mottoL.position.set(signX, 4.85, wallZ + 0.92);
    const mottoR = createSignMesh('積健為雄', 'sfa_motto_vert', 0.96, 3.45, { transparent: true });
    mottoR.rotation.y = -Math.PI / 2;
    mottoR.position.set(signX, 4.85, wallZ - 0.92);
    const donorArch = createSignMesh('修缮志', 'sfa_donor_arch', 1.38, 1.68, { transparent: true });
    donorArch.rotation.y = -Math.PI / 2;
    donorArch.position.set(signX, 2.35, wallZ - 3.35);
    const introPlaque = createSignMesh('社会发展学院', 'sfa_intro_plaque', 1.85, 1.85, { transparent: false });
    introPlaque.rotation.y = -Math.PI / 2;
    introPlaque.position.set(signX, 2.45, wallZ + 3.2);
    bGroup.add(emblem, mottoL, mottoR, donorArch, introPlaque);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: brickWallMat };
}

// 4. 荷花池 003校友馆（对照 2024 BV1ws_0041 航拍：2020 平改坡后 3F 暖米黄纯实面立面 + L/T 形鲜红组合四坡顶（白脊白檐）+ 北立面红坡两柱门廊与竖排黑字「校友馆」+ 移除旧西侧黑色外挂钢梯）
export function buildHehuachiAlumniHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.72; // 估算
  const height = 10.6; // 估算：三层檐口高（红四坡顶另起 2.8m 至约 13.4m）
  const topY = height;
  // 纯暖米黄粉刷墙面（不用 cloneFacadeMat，避免底层叠加程序化假窗造成双层重影）
  const creamWallMat = getCachedSolidMat('#efe5d0', 0.84);
  const trimWhiteMat = getCachedSolidMat('#f2efe8', 0.78);
  const redHipRoofMat = getCachedTileRoofMat('#c43f35', roofPbr);
  const concretePlinthMat = getCachedSolidMat('#8b8d8e', 0.90);
  const darkFrameMat = getCachedSolidMat('#3d2f28', 0.54, 0.24);
  const rollerMat = getCachedSolidMat('#d2d6d8', 0.58, 0.26);
  const acMat = getCachedSolidMat('#eceee9', 0.58, 0.12);
  const glassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#466270'),
    color: '#c9dae2',
    roughness: 0.18,
    metalness: 0.26,
  });
  glassMat.userData.shared = true;

  const part = createExtrudedPart(ring, [], plinthH, height, {
    ...mats, wallMat: creamWallMat, plinthMat: concretePlinthMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, plinthH + 3.35, 0.20, 0.18, trimWhiteMat));
  bGroup.add(createPerimeterBand(ring, plinthH + 6.75, 0.20, 0.18, trimWhiteMat));
  bGroup.add(createPerimeterBand(ring, topY - 0.18, 0.38, 0.52, trimWhiteMat));

  // 2020 平改坡：按真实 8 顶点 L/T 轮廓生成的鲜红组合四坡屋顶
  const roof = createPolygonHipRoof(ring, obb, 2.75, redHipRoofMat);
  roof.position.y = topY + 0.04;
  roof.castShadow = true;
  roof.receiveShadow = true;
  bGroup.add(roof);

  const makeWallGrp = (w) => {
    const g = new THREE.Group();
    g.position.set(w.mx, 0, w.mz);
    g.rotation.y = Math.atan2(w.nx, w.nz);
    return g;
  };
  const sWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0.35, 0.94, 10) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 6);
  const nWall = findWallEdgeFacing(ring, obb.cx, obb.cz, -0.35, -0.94, 5) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 4);
  const wWall = findWallEdgeFacing(ring, obb.cx, obb.cz, -0.94, 0.35, 4) || findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 4);
  const eWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0.94, -0.35, 4) || findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 4);

  const buildWindowBays = (wall, bays, isSouth) => {
    if (!wall) return;
    const wg = makeWallGrp(wall);
    const usable = Math.max(2.0, wall.len - 1.4);
    const safeBays = Math.max(1, Math.min(bays, Math.floor(usable / 2.2)));
    const pitch = usable / safeBays;
    const fGeos = [];
    const gGeos = [];
    const acGeos = [];
    for (let i = 0; i < safeBays; i += 1) {
      const bx = -usable * 0.5 + (i + 0.5) * pitch;
      const ww = Math.min(2.1, pitch * 0.68);
      for (let fl = 0; fl < 3; fl += 1) {
        if (isSouth && fl === 0 && i === Math.min(safeBays - 1, 3)) {
          const canopy = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.8, 0.22, 1.35), trimWhiteMat);
          canopy.position.set(bx, 3.45, 0.68);
          canopy.castShadow = true;
          const door = new THREE.Mesh(new THREE.BoxGeometry(ww * 0.92, 2.75, 0.14), rollerMat);
          door.position.set(bx, 1.65, 0.06);
          const stoop = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.5, 0.28, 0.8), concretePlinthMat);
          stoop.position.set(bx, 0.14, 0.4);
          wg.add(canopy, door, stoop);
          continue;
        }
        const wy = plinthH + fl * 3.35 + 1.65;
        pushBox(fGeos, ww + 0.12, 1.88, 0.08, bx, wy, 0.03);
        pushBox(gGeos, ww - 0.08, 1.68, 0.06, bx, wy, 0.06);
        pushBox(fGeos, 0.05, 1.70, 0.07, bx, wy, 0.07);
        pushBox(fGeos, ww, 0.05, 0.07, bx, wy + 0.22, 0.07);
      }
      if (isSouth && (i === 1 || i === 4)) {
        pushBox(acGeos, 0.68, 0.46, 0.26, bx + ww * 0.42, plinthH + 4.1, 0.18);
      }
    }
    addMerged(wg, fGeos, darkFrameMat, { castShadow: false });
    addMerged(wg, gGeos, glassMat, { castShadow: false });
    addMerged(wg, acGeos, acMat);
    bGroup.add(wg);
  };

  buildWindowBays(sWall, 6, true);
  // 东立面细节无近照（估算）
  buildWindowBays(eWall, 3, false);
  // 西立面：移除旧外置黑钢楼梯，替换为干净 3×3 矩形窗格
  buildWindowBays(wWall, 3, false);

  // 北立面主入口：严格收敛在 7.95m 真实墙段内，防止窗框悬空越出转角
  if (nWall) {
    const wg = makeWallGrp(nWall);
    const fGeos = [];
    const gGeos = [];
    const sideOff = Math.min(2.45, Math.max(1.8, nWall.len * 0.30));
    for (const bx of [-sideOff, sideOff]) {
      for (let fl = 0; fl < 3; fl += 1) {
        const wy = plinthH + fl * 3.35 + 1.65;
        pushBox(fGeos, 1.55, 1.75, 0.08, bx, wy, 0.03);
        pushBox(gGeos, 1.38, 1.56, 0.06, bx, wy, 0.06);
      }
    }
    // 中央深色竖向楼梯玻璃槽
    pushBox(fGeos, 1.65, 8.2, 0.10, 0, plinthH + 4.6, 0.04);
    pushBox(gGeos, 1.38, 7.8, 0.08, 0, plinthH + 4.6, 0.07);
    addMerged(wg, fGeos, darkFrameMat, { castShadow: false });
    addMerged(wg, gGeos, glassMat, { castShadow: false });
    for (const px of [-1.45, 1.45]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.3, 10), trimWhiteMat);
      col.position.set(px, 1.90, 2.05);
      col.castShadow = true;
      wg.add(col);
    }
    const pDeck = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.32, 2.4), concretePlinthMat);
    pDeck.position.set(0, 0.16, 1.2);
    const pRoof = createHipRoof(4.6, 2.8, 1.05, redHipRoofMat);
    pRoof.position.set(0, 3.55, 1.25);
    pRoof.castShadow = true;
    const pDoor = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.50, 0.12), darkPortalMat);
    pDoor.position.set(0, 1.58, 0.05);
    const vSign = createSignMesh('校友馆', 'vertical_black_gold', 0.84, 2.24, { transparent: false });
    vSign.material.emissiveMap = vSign.material.map;
    vSign.material.emissive = new THREE.Color('#ffdf75');
    vSign.material.emissiveIntensity = 0.85;
    vSign.position.set(-1.35, 7.65, 0.16);
    wg.add(pDeck, pRoof, pDoor, vSign);
    bGroup.add(wg);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: creamWallMat };
}

// 5. 文汇路 020音乐学院行政楼（对照 34_音乐楼_360.jpg：青灰砖墙+深黑小青瓦大幅飞檐坡顶+四周深褐柱廊与青灰镂空矮栏+白木双开门+院内修竹与太湖石）
export function buildWenhuiluMusicHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.68; // 估算
  const totalH = plinthH + 8.6; // 估算：带传统大坡顶礼乐厅高度
  const topY = totalH;
  const greyBrickMat = cloneFacadeMat(mats.wallMat, '#8d9296', { cellWidth: 2.1 });
  const darkColMat = getCachedSolidMat('#3d2a22', 0.75);
  const blackTileMat = getCachedTileRoofMat('#2d3339', roofPbr);
  const whiteTrimMat = getCachedSolidMat('#f0ede6', 0.78);
  const rockMat = getCachedSolidMat('#84888a', 0.90);

  const part = createExtrudedPart(ring, [], plinthH, totalH, { ...mats, wallMat: greyBrickMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.18, 0.45, 1.15, darkColMat));

  const fillRatio = ringArea(ring) / Math.max(1, obb.length * obb.width);
  const roof = fillRatio < 0.78
    ? createPolygonHipRoof(ring, obb, 3.2, blackTileMat)
    : createHipRoof(obb.length * 0.98, obb.width * 0.98, 3.4, blackTileMat);
  if (fillRatio >= 0.78) {
    roof.position.set(obb.cx, topY + 0.12, obb.cz);
    roof.rotation.y = -obb.angle;
  } else {
    roof.position.y = topY + 0.12;
  }
  bGroup.add(roof);

  // 南向中式柱廊门厅 + 青灰矮栏 + 米白木门 + 白色山花与深色圆窗花 + 蓝白楼号牌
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
    const railMesh = new THREE.Mesh(mergeTexturedGeometries(railGeos), getCachedSolidMat('#7d8388', 0.84));
    const creamDoor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 0.22), whiteTrimMat);
    creamDoor.position.set(0, 1.85, 0.16);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.9, 3.0, 0.16), darkColMat);
    doorFrame.position.set(0, 1.85, 0.10);
    const doorSeam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.8, 0.26), darkColMat);
    doorSeam.position.set(0, 1.85, 0.18);
    const paneL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.25, 0.25), darkPortalMat);
    paneL.position.set(-0.62, 2.25, 0.18);
    const paneR = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.25, 0.25), darkPortalMat);
    paneR.position.set(0.62, 2.25, 0.18);
    // 白色山花三角形与镂空深色圆饰（34_音乐楼_360.jpg）
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-4.2, 0); pedShape.lineTo(4.2, 0); pedShape.lineTo(0, 1.6); pedShape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.24, bevelEnabled: false });
    const pedMesh = new THREE.Mesh(pedGeo, whiteTrimMat);
    pedMesh.position.set(0, topY - 0.05, 0.22);
    const medMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.30, 16), darkColMat);
    medMesh.rotation.x = Math.PI / 2;
    medMesh.position.set(0, topY + 0.56, 0.36);
    const plate = createSignMesh('020|音乐学院', 'yzu_plate_whl', 1.25, 0.78, { transparent: false });
    plate.position.set(span * 0.46, 2.25, 0.12);
    pGroup.add(colMesh, railMesh, doorFrame, creamDoor, doorSeam, paneL, paneR, pedMesh, medMesh, plate);
    bGroup.add(pGroup);
  }

  // C 形合院内庭修竹丛与太湖石景（估算，置于西侧开口庭院）
  const yardX = obb.cx - 4.0;
  const yardZ = obb.cz;
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), rockMat);
  rock.scale.set(1.2, 1.4, 0.85);
  rock.position.set(yardX + 1.8, 0.95, yardZ + 0.8);
  rock.castShadow = true;
  const bambooClump = buildBambooClumpGroup({ count: 8, radius: 1.05, minH: 3.0, maxH: 4.5, seed: 2002 });
  bambooClump.position.set(yardX - 1.2, 0.0, yardZ - 0.4);
  bGroup.add(rock, bambooClump);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: greyBrickMat };
}

// 6. 文汇路 034动物医院（对照 034动物医院.jpg：米黄仿石分格四层主楼+暗红褐瓦檐+成排灰白卷帘盒与深灰百叶空调罩+单层青瓦披檐入口）
export function buildWenhuiluAnimalHospital(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.72; // 估算
  const totalH = plinthH + 14.2; // 四层主体真实顶标高
  const topY = totalH;
  const khakiWallMat = cloneFacadeMat(mats.wallMat, '#dec8a2', { cellWidth: 2.3 });
  const redEaveMat = getCachedTileRoofMat('#7a312c', roofPbr);
  const darkLouverMat = getCachedSolidMat('#42484e', 0.65, 0.2);
  const shutterBoxMat = getCachedSolidMat('#dfe2e4', 0.58, 0.14);

  const part = createExtrudedPart(ring, [], plinthH, totalH, { ...mats, wallMat: khakiWallMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.16, 0.52, 0.82, redEaveMat));

  const roof = createHipRoof(obb.length * 0.94, obb.width * 0.94, 2.7, redEaveMat);
  roof.position.set(obb.cx, topY + 0.10, obb.cz);
  roof.rotation.y = -obb.angle;
  bGroup.add(roof);

  // 面向主路立面合批卷帘窗盒 + 深灰百叶空调罩 + 单层深灰波纹披檐门厅（对照 034动物医院.jpg）
  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 8) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 6);
  if (wall) {
    const fGroup = new THREE.Group();
    fGroup.position.set(wall.mx, 0, wall.mz);
    fGroup.rotation.y = wall.rotY;
    const acGeos = [];
    const shutterGeos = [];
    const cols = Math.min(6, Math.max(4, Math.floor(wall.len / 5.4)));
    for (let fl = 1; fl <= 3; fl += 1) {
      for (let ci = 0; ci < cols; ci += 1) {
        const ax = ((ci + 0.5) / cols - 0.5) * (wall.len * 0.78);
        const ag = new THREE.BoxGeometry(1.12, 0.76, 0.52);
        ag.translate(ax, plinthH + fl * 3.55 - 1.15, 0.28);
        acGeos.push(ag);
        const sb = new THREE.BoxGeometry(2.15, 0.34, 0.30);
        sb.translate(ax, plinthH + fl * 3.55 + 1.18, 0.18);
        shutterGeos.push(sb);
      }
    }
    addMerged(fGroup, acGeos, darkLouverMat);
    addMerged(fGroup, shutterGeos, shutterBoxMat);

    // 左侧单层接诊翼披檐（深灰波纹披檐+暗红檐边+四级石阶+蓝白楼号牌）
    const ax0 = -wall.len * 0.24;
    const annex = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.6, 2.8), khakiWallMat);
    annex.position.set(ax0, 1.8, 1.35);
    annex.castShadow = true;
    const pitchRoof = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.26, 3.2), getCachedSolidMat('#32383e', 0.8));
    pitchRoof.position.set(ax0, 3.82, 1.55);
    pitchRoof.rotation.x = 0.22;
    const redTrim = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.22, 0.26), redEaveMat);
    redTrim.position.set(ax0, 3.50, 3.06);
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.6, 0.24), darkPortalMat);
    door.position.set(ax0, 1.55, 2.74);
    const steps = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.44, 1.1), getCachedSolidMat('#b8bcc0', 0.82));
    steps.position.set(ax0, 0.22, 3.15);
    const plate = createSignMesh('034|动物医院', 'yzu_plate_whl', 1.22, 0.76, { transparent: false });
    plate.position.set(ax0 + 2.25, 2.15, 2.78);
    const vBlue = createSignMesh('动物医院', 'hhc_sign_detour_vert', 0.46, 1.4, { transparent: false });
    vBlue.position.set(ax0 - 2.35, 2.05, 2.78);
    fGroup.add(annex, pitchRoof, redTrim, door, steps, plate, vBlue);
    bGroup.add(fGroup);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: khakiWallMat };
}

// 7. 文汇路 029农牧实验楼（对照 28_农牧实验楼_360.jpg：米白五层+淡粉竖柱与层间饰带+浅灰石基座+宽弧形拱券门廊+四级石阶）
export function buildWenhuiluAgriLab(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.85; // 估算
  const totalH = plinthH + 17.6; // 五层主体真实顶标高
  const topY = totalH;
  const lightWallMat = cloneFacadeMat(mats.wallMat, '#ece8e3', { cellWidth: 2.3 });
  const pinkAccentMat = getCachedSolidMat('#d9b2b4', 0.76);
  const whiteTrimMat = getCachedSolidMat('#ecebe6', 0.76);
  const stonePlinthMat = getCachedSolidMat('#96999c', 0.86);

  const part = createExtrudedPart(ring, [], plinthH, totalH, { ...mats, wallMat: lightWallMat, plinthMat: stonePlinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.14, 0.48, 0.68, whiteTrimMat));
  // 淡粉色四道层间水平饰带（对照 28_农牧实验楼_360.jpg）
  for (const fy of [3.5, 7.05, 10.6, 14.15]) {
    bGroup.add(createPerimeterBand(ring, plinthH + fy, 0.28, 0.34, pinkAccentMat));
  }
  bGroup.add(createPerimeterBand(ring, topY + 0.28, 0.76, 0.42, whiteTrimMat));

  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 8);
  if (wall) {
    const pGeos = [];
    const fg = new THREE.Group();
    fg.position.set(wall.mx, 0, wall.mz);
    fg.rotation.y = wall.rotY;
    for (const px of [-4.6, -2.3, 2.3, 4.6]) {
      pushBox(pGeos, 0.46, totalH - plinthH - 0.4, 0.34, px, plinthH + (totalH - plinthH - 0.4) * 0.5, 0.18);
    }
    addMerged(fg, pGeos, pinkAccentMat);
    const plate = createSignMesh('029|农牧实验楼', 'yzu_plate_whl', 1.25, 0.78, { transparent: false });
    plate.position.set(5.6, 2.25, 0.16);
    fg.add(plate);
    bGroup.add(fg);
  }
  addCompactPortico(bGroup, wall, {
    width: 9.2, depth: 3.1, canopyY: 4.15, canopyH: 0.48, steps: 4,
    canopyMat: whiteTrimMat, pierMat: pinkAccentMat, stepMat: getCachedSolidMat('#b5b3ac', 0.84),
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
  const lightEaveMat = getCachedSolidMat('#e2e0da', 0.78);
  const slateRoofMat = getCachedTileRoofMat('#464d54', roofPbr);

  const part = createExtrudedPart(ring, [], plinthH, height, {
    ...mats,
    wallMat: greyBrickMat,
    plinthMat: getCachedSolidMat('#a8a9a6', 0.86),
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.14, 0.34, 0.72, lightEaveMat));

  const roof = createHipRoof(obb.length * 0.96, obb.width * 0.96, 2.2, slateRoofMat);
  roof.position.set(obb.cx, topY + 0.16, obb.cz);
  roof.rotation.y = -obb.angle;
  bGroup.add(roof);

  const wall = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 6);
  if (wall) {
    const eGroup = new THREE.Group();
    eGroup.position.set(wall.mx, 0, wall.mz);
    eGroup.rotation.y = wall.rotY;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 1.8), lightEaveMat);
    canopy.position.set(0, 3.2, 0.9);
    canopy.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.7, 0.22), getCachedSolidMat('#4c3328', 0.78));
    door.position.set(0, 1.6, 0.12);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.9, 0.16), darkPortalMat);
    doorFrame.position.set(0, 1.65, 0.08);
    // 二层木格窗 + 圆形浅灰浮雕徽记 + 左右双黑板报 + 无障碍坡道 + 蓝底白字“011号楼”牌（对照 011解剖楼.jpg）
    const woodWin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.65, 0.18), getCachedSolidMat('#5b4032', 0.76));
    woodWin.position.set(0, 4.75, 0.10);
    const medallion = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.12, 16), lightEaveMat);
    medallion.rotation.x = Math.PI * 0.5;
    medallion.position.set(0, 6.25, 0.14);
    const boardMat = getCachedSolidMat('#2d3a34', 0.85);
    const bGeos = [];
    pushBox(bGeos, 1.65, 1.1, 0.12, -2.9, 1.9, 0.12);
    pushBox(bGeos, 1.65, 1.1, 0.12, 2.9, 1.9, 0.12);
    addMerged(eGroup, bGeos, boardMat);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.48, 2.2), getCachedSolidMat('#9a9c9a', 0.86));
    ramp.position.set(0, 0.24, 1.2);
    const numSign = createSignMesh('011号楼', 'dorm_blue_plaque', 1.5, 0.45, { transparent: false });
    numSign.position.set(Math.min(wall.len * 0.36, 4.4), 2.9, 0.22);
    eGroup.add(canopy, doorFrame, door, woodWin, medallion, ramp, numSign);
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
  const trimMat = getCachedSolidMat('#dcdad4', 0.78);
  const darkPlinthMat = getCachedSolidMat('#686a6b', 0.88);

  const darkRoofMat = getCachedSnowRoofMat('#2d3034', 0.90);
  const part = createExtrudedPart(ring, [], plinthH, height, {
    ...mats,
    wallMat: creamWallMat,
    roofCapMat: darkRoofMat,
    plinthMat: darkPlinthMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.14, 0.42, 0.72, trimMat));
  bGroup.add(createPerimeterBand(ring, plinthH + 3.55, 0.24, 0.36, trimMat));
  bGroup.add(createPerimeterBand(ring, plinthH + 7.15, 0.24, 0.36, trimMat));
  // 实际轮廓外角浅灰壁柱（避免 OBB 矩形角悬空穿缝）+ 3 组屋顶白色通风排烟风管（估算尺寸）
  const pilGeos = [];
  const cs = Math.cos(-obb.angle);
  const sn = Math.sin(-obb.angle);
  const c2 = Math.cos(obb.angle);
  const s2 = Math.sin(obb.angle);
  for (const [vx, vz] of ring.slice(0, 4)) {
    pushBox(pilGeos, 0.58, height - 0.1, 0.58, vx, plinthH + (height - 0.1) * 0.5, vz, 0, -obb.angle);
  }
  addMerged(bGroup, pilGeos, trimMat);
  const ductGeos = [];
  for (const dx of [-obb.length * 0.26, 0, obb.length * 0.24]) {
    const wx = obb.cx + dx * c2;
    const wz = obb.cz + dx * s2;
    pushBox(ductGeos, 2.2, 1.35, 1.35, wx, topY + 0.68, wz, 0, -obb.angle);
    pushBox(ductGeos, 0.55, 0.85, 0.55, wx + 0.9 * cs, topY + 1.55, wz - 0.9 * sn, 0, -obb.angle);
  }
  addMerged(bGroup, ductGeos, getCachedSolidMat('#e8e9e6', 0.62, 0.12));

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

// 10. 江阳路南 021水工试验大厅（修正 createExtrudedPart 顶面 height 对齐消除屋檐透缝 + 压型天蓝双坡顶 + 带窗北附房 + 东偏北清晰竖排牌）
export function buildJynHydraulicHall(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 1.1; // 估算：深灰仿石砌块勒脚
  const height = 9.4; // 估算：高大单层试验厂房（createExtrudedPart 顶面精确位于 y=height）
  const steelWallMat = cloneFacadeMat(mats.wallMat, '#e2e6ea', { cellWidth: 3.4, coolRatio: 0.45 });
  const annexWallMat = cloneFacadeMat(mats.wallMat, '#eff0ec', { cellWidth: 2.2, coolRatio: 0.36 });
  const darkBlockMat = getCachedSolidMat('#5d6268', 0.88);
  const skyBlueRoofMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getRoofTexture('#7baed6'),
    roughness: 0.52,
    metalness: 0.25,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.92 });
  const clerestoryMat = getCachedSolidMat('#324858', 0.22, 0.35);
  const whiteTrimMat = getCachedSolidMat('#eef1f4', 0.72);
  const darkFlatMat = getCachedSolidMat('#34373c', 0.90);

  const part = createExtrudedPart(ring, [], plinthH, height, {
    ...mats,
    wallMat: steelWallMat,
    plinthMat: darkBlockMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 严格贴合 bodyMesh 顶面 height=9.4（白檐上沿止于 9.42 低于坡顶底面 9.48，彻底消除穿模楔形板）
  bGroup.add(createPerimeterBand(ring, height - 2.2, 1.45, 0.24, clerestoryMat));
  bGroup.add(createPerimeterBand(ring, height - 0.36, 0.36, 0.42, whiteTrimMat));

  const roof = createGableRoof(obb.length * 1.01, obb.width * 1.01, 2.9, skyBlueRoofMat, whiteTrimMat);
  roof.position.set(obb.cx, height + 0.08, obb.cz);
  roof.rotation.y = -obb.angle;
  bGroup.add(roof);

  // 北端 2F 带窗白色平顶附房（H≈7.2m，估算尺寸）
  const nWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 10);
  if (nWall) {
    const annex = addUvBox(bGroup, nWall.mx + nWall.nx * 3.0, nWall.mz + nWall.nz * 3.0, Math.min(20, nWall.len * 0.72), 6.0, 0, 7.2, annexWallMat, darkFlatMat, darkBlockMat);
    annex.rotation.y = nWall.rotY;
  }

  const wall = nWall || findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 10);
  addCompactPortico(bGroup, wall, {
    width: 6.8, depth: 2.2, canopyY: 3.8, canopyH: 0.28, steps: 1,
    canopyMat: whiteTrimMat, pierMat: whiteTrimMat, darkPortalMat,
  });
  // 将竖排“水工试验大厅”移至东侧无遮挡墙段并加浅灰衬底板，避免被北附房遮挡“厅”字且确保“水”字高对比
  const eWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 10) || wall;
  if (eWall) {
    const tx = -eWall.nz;
    const tz = eWall.nx;
    const sx = eWall.mx + tx * Math.min(eWall.len * 0.34, 10) + eWall.nx * 0.30;
    const sz = eWall.mz + tz * Math.min(eWall.len * 0.34, 10) + eWall.nz * 0.30;
    const backing = new THREE.Mesh(new THREE.BoxGeometry(1.75, 5.8, 0.08), whiteTrimMat);
    backing.position.set(sx - eWall.nx * 0.06, 5.4, sz - eWall.nz * 0.06);
    backing.rotation.y = eWall.rotY;
    const vSign = createSignMesh('水工试验大厅', 'transparent_dark_vert', 1.45, 5.5, { transparent: true });
    vSign.position.set(sx, 5.4, sz);
    vSign.rotation.y = eWall.rotY;
    bGroup.add(backing, vSign);
  }
  const sWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 8);
  if (sWall) {
    const sBack = new THREE.Mesh(new THREE.BoxGeometry(1.75, 5.8, 0.08), whiteTrimMat);
    sBack.position.set(sWall.mx + sWall.nx * 0.28, 5.4, sWall.mz + sWall.nz * 0.28);
    sBack.rotation.y = sWall.rotY;
    const sSign = createSignMesh('水工试验大厅', 'transparent_dark_vert', 1.45, 5.5, { transparent: true });
    sSign.position.set(sWall.mx + sWall.nx * 0.35, 5.4, sWall.mz + sWall.nz * 0.35);
    sSign.rotation.y = sWall.rotY;
    bGroup.add(sBack, sSign);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, roof], extraWallMat: steelWallMat };
}

// 11. 江阳路南 022水利行政楼（修正 createExtrudedPart height 对齐 + 放射状扇顶拱肋贴面 + NW 玻璃门框）
export function buildJynHydraulicAdmin(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.95; // 估算
  const pureWhiteMat = cloneFacadeMat(mats.wallMat, '#f6f7f8', { cellWidth: 2.5 });
  const darkStoneMat = getCachedSolidMat('#5b6066', 0.88);
  const slateBlueCopingMat = getCachedSolidMat('#344c63', 0.68, 0.16);
  const whiteSlabMat = getCachedSolidMat('#f2f4f6', 0.70);
  const fanRoofMat = getCachedSnowRoofMat('#b6cad8', 0.44, 0.32);
  const fanRibMat = getCachedSolidMat('#8ba8be', 0.48, 0.36);

  const canSplit = ring.length >= 20;
  const northPoly = canSplit
    ? [...ring.slice(0, 5), ...ring.slice(13, 17)]
    : ring;
  const fanPoly = canSplit ? ring.slice(4, 14) : null;

  const mainH = 14.6;
  const darkRoofCapMat = getCachedSnowRoofMat('#34383d', 0.90);
  const mainPart = createExtrudedPart(northPoly, [], plinthH, mainH, {
    ...mats, wallMat: pureWhiteMat, plinthMat: darkStoneMat, roofCapMat: darkRoofCapMat,
  });
  bGroup.add(mainPart.plinthMesh, mainPart.bodyMesh);
  // 严格贴合 mainPart 顶面 mainH=14.6，消除多余悬空盖板与空框
  bGroup.add(createPerimeterBand(northPoly, mainH - 0.16, 0.56, 0.30, slateBlueCopingMat));
  bGroup.add(createPerimeterBand(northPoly, plinthH + 3.55, 0.22, 0.30, whiteSlabMat));
  const highlightMeshes = [mainPart.bodyMesh];

  if (fanPoly && fanPoly.length >= 4) {
    const fanH = 7.4;
    const fanPart = createExtrudedPart(fanPoly, [], 0.68, fanH, {
      ...mats, wallMat: pureWhiteMat, plinthMat: darkStoneMat, roofCapMat: fanRoofMat,
    });
    bGroup.add(fanPart.plinthMesh, fanPart.bodyMesh);
    bGroup.add(createPerimeterBand(fanPoly, fanH - 0.12, 0.42, 0.28, slateBlueCopingMat));
    // 紧贴 fanPoly 顶面 (y=fanH+0.04) 合批 6 条放射状浅蓝灰屋面拱肋，杜绝悬空圆柱与拐角毛刺
    const pivot = fanPoly[0];
    const ribGeos = [];
    for (let i = 1; i < fanPoly.length - 2; i += 1) {
      const [px, pz] = fanPoly[i];
      const dx = px - pivot[0];
      const dz = pz - pivot[1];
      const len = Math.hypot(dx, dz) * 0.88;
      if (len < 2) continue;
      const g = new THREE.BoxGeometry(0.45, 0.22, len);
      g.rotateY(Math.atan2(dx, dz));
      g.translate(pivot[0] + dx * 0.48, fanH + 0.11, pivot[1] + dz * 0.48);
      ribGeos.push(g);
    }
    if (ribGeos.length) bGroup.add(new THREE.Mesh(mergeTexturedGeometries(ribGeos), fanRibMat));
    highlightMeshes.push(fanPart.bodyMesh);
  }

  // NW 悬挑主门廊：严格贴合 4F 西立面 edge 13（[-197.76,-76.24]->[-200.52,-94.27]），消除倾斜穿墙与悬浮字
  const nwGrp = new THREE.Group();
  nwGrp.position.set(-199.14, 0, -85.25);
  nwGrp.rotation.y = Math.atan2(-0.988, 0.151);
  const nwCanopy = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.72, 3.4), whiteSlabMat);
  nwCanopy.position.set(0, 4.55, 1.7);
  nwCanopy.castShadow = true;
  const nwFascia = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.84, 0.12), slateBlueCopingMat);
  nwFascia.position.set(0, 4.55, 3.38);
  const nwSign = createSignMesh('水利科学与工程学院', 'transparent_gold_horiz', 7.4, 0.78, { transparent: true });
  nwSign.position.set(0, 4.58, 3.48);
  const nwLanding = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.30, 4.8), darkStoneMat);
  nwLanding.position.set(0, 0.15, 2.4);
  nwLanding.receiveShadow = true;
  const nwMotto = createSignMesh('坚苦自立', 'sign_wall_maroon', 4.2, 1.05, { transparent: false });
  nwMotto.position.set(5.6, 1.48, 2.4);
  const mottoBaseGeos = [];
  pushBox(mottoBaseGeos, 0.38, 1.05, 0.38, 4.0, 0.52, 2.32);
  pushBox(mottoBaseGeos, 0.38, 1.05, 0.38, 7.2, 0.52, 2.32);
  pushBox(mottoBaseGeos, 4.4, 0.22, 0.52, 5.6, 0.11, 2.32);
  addMerged(nwGrp, mottoBaseGeos, darkStoneMat);
  const nwDoor = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.4, 0.26), getCachedSolidMat('#4a7284', 0.22, 0.42));
  nwDoor.position.set(0, 1.98, 0.14);
  const nwMulGeos = [];
  for (const mx of [-2.2, 0, 2.2]) pushBox(nwMulGeos, 0.10, 3.4, 0.32, mx, 1.98, 0.16);
  pushBox(nwMulGeos, 6.8, 0.12, 0.32, 0, 2.75, 0.16);
  pushBox(nwMulGeos, 6.8, 0.12, 0.32, 0, 3.68, 0.16);
  addMerged(nwGrp, nwMulGeos, whiteSlabMat);
  nwGrp.add(nwCanopy, nwFascia, nwSign, nwLanding, nwMotto, nwDoor);
  bGroup.add(nwGrp);

  return { bodyMesh: mainPart.bodyMesh, highlightMeshes, extraWallMat: pureWhiteMat };
}

// 12. 江阳路南 017美术学院设计楼（修正压顶带 y=lowH-0.12 / mainH-0.12，彻底消除悬空空心白框与空心投影）
export function buildJynArtDesignHall(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.78;
  const lowH = 14.0; // 西附翼 4F（估算）
  const mainH = 20.4; // 东主楼 6F（估算）
  const whiteTileMat = cloneFacadeMat(mats.wallMat, '#f3f2ee', { cellWidth: 2.4 });
  const redBrickCanopyMat = getCachedSnowRoofMat('#8b3b34', 0.76);
  const whitePierMat = getCachedSolidMat('#efeee9', 0.76);
  const whiteParapetSnowMat = getCachedSnowRoofMat('#efeee9', 0.76);
  const darkRoofMat = getCachedSnowRoofMat('#323539', 0.90);

  const lowPart = createExtrudedPart(ring, [], plinthH, lowH, { ...mats, wallMat: whiteTileMat, roofCapMat: darkRoofMat });
  bGroup.add(lowPart.plinthMesh, lowPart.bodyMesh);
  bGroup.add(createPerimeterBand(ring, lowH - 0.12, 0.55, 0.36, whiteParapetSnowMat));
  const highlightMeshes = [lowPart.bodyMesh];

  const eastPoly = ring.length >= 15 ? ring.slice(3, 15) : ring;
  const mainPart = createExtrudedPart(eastPoly, [], plinthH, mainH, { ...mats, wallMat: whiteTileMat, roofCapMat: darkRoofMat });
  bGroup.add(mainPart.bodyMesh);
  bGroup.add(createPerimeterBand(eastPoly, mainH - 0.12, 0.85, 0.42, whiteParapetSnowMat));
  bGroup.add(createPerimeterBand(eastPoly, plinthH + 3.6, 0.24, 0.34, whitePierMat));
  highlightMeshes.push(mainPart.bodyMesh);

  // 东南角红砖色门廊（x≈-316..-306, z≈-148）
  const seGrp = new THREE.Group();
  seGrp.position.set(-309.5, 0, -146.5);
  seGrp.rotation.y = 0.14;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.72, 3.4), redBrickCanopyMat);
  canopy.position.set(0, 4.1, 1.6);
  canopy.castShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.2, 0.28), darkPortalMat);
  door.position.set(0, 1.7, 0.14);
  const banner = createSignMesh('扬州大学美术与设计学院', 'sign_wall_maroon', 7.6, 0.85, { transparent: false });
  banner.position.set(0, 4.88, 3.28);
  seGrp.add(canopy, door, banner);
  bGroup.add(seGrp);

  // 东山墙 2F–5F 4 个竖排圆形舷窗
  const east = findWallEdgeFacing(eastPoly, -330, -149, 1, 0, 8);
  if (east) {
    const eg = new THREE.Group();
    eg.position.set(east.mx, 0, east.mz);
    eg.rotation.y = east.rotY;
    for (const py of [5.4, 8.8, 12.2, 15.6]) {
      const port = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.28, 16), darkPortalMat);
      port.rotation.x = Math.PI * 0.5;
      port.position.set(0, py, 0.14);
      eg.add(port);
    }
    bGroup.add(eg);
  }
  return { bodyMesh: mainPart.bodyMesh, highlightMeshes, extraWallMat: whiteTileMat };
}
