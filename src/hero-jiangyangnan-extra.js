// 江阳路南校区补全精雕模块（对照官方实景照、360° 全景图与官方 2.5D 仿真三维底图）
// 所有重复壁柱、阳台、楼梯、花格、水箱与屋顶太阳能均经 pushBox + addMerged 合批，严控 DrawCall
// 凡未在实景中直接量测的局部尺寸均以“估算”标明
import * as THREE from 'three';
import {
  addCompactPortico,
  addMerged,
  addUvBox,
  cloneFacadeMat,
  createExtrudedPart,
  createGableRoof,
  createPerimeterBand,
  createPolygonHipRoof,
  createSignMesh,
  findWallEdgeFacing,
  getCachedSnowRoofMat,
  getCachedSolidMat,
  getCachedTileRoofMat,
  pushBox,
} from './hero-helpers.js';

function makeEdgeGroup(edge) {
  const g = new THREE.Group();
  g.position.set(edge.mx, 0, edge.mz);
  g.rotation.y = edge.rotY;
  return g;
}

// 1) 016美术学院行政楼（高挑 2F 8.6m 青灰砖 + 红瓦四坡顶 + 北侧 3 开间凸出跌级山墙门廊 10.2m 配白圆徽章）
export function buildJynArtAdmin016(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.78; // 估算
  const H = 8.6; // 估算：高挑 2F 民国建筑
  const greyBrick = cloneFacadeMat(mats.wallMat, '#7c8286', { cellWidth: 2.2, coolRatio: 0.30 });
  const redTile = getCachedTileRoofMat('#b64c38', roofPbr);
  const creamTrim = getCachedSolidMat('#e4e0d4', 0.78);

  const part = createExtrudedPart(ring, null, plinthH, H, { ...mats, wallMat: greyBrick, plinthMat: creamTrim });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.14, 0.30, 0.36, creamTrim));
  bGroup.add(createPerimeterBand(ring, plinthH + 3.9, 0.20, 0.26, creamTrim));

  const porchBrickMat = getCachedSolidMat('#7b8286', 0.84);
  const mainRect = ring.length >= 4 ? ring.slice(0, 4) : ring;
  const hip = createPolygonHipRoof(mainRect, obb, 2.4, redTile);
  hip.position.y = H + 0.06;
  bGroup.add(hip);

  // 直接锚定中央北侧凸出山墙门廊（ring[5]->ring[6]，外法线 (-0.1511, -0.9885)）
  const pg = new THREE.Group();
  pg.position.set(-273.11, 0, -168.37);
  pg.rotation.y = Math.atan2(-0.1511, -0.9885);
  const porch = new THREE.Mesh(new THREE.BoxGeometry(7.4, 9.1, 3.2), porchBrickMat);
  porch.position.set(0, 4.55, -1.30);
  porch.castShadow = true;
  porch.receiveShadow = true;
  const porchCornice = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.28, 3.4), creamTrim);
  porchCornice.position.set(0, 9.10, -1.30);
  const gableRoof = createGableRoof(3.8, 7.8, 2.2, redTile, porchBrickMat);
  gableRoof.rotation.y = Math.PI * 0.5;
  gableRoof.position.set(0, 9.22, -1.35);
  const rakeGeos = [];
  pushBox(rakeGeos, 5.10, 0.24, 0.24, -2.3, 10.32, 1.24, 0, 0, 0.446);
  pushBox(rakeGeos, 5.10, 0.24, 0.24, 2.3, 10.32, 1.24, 0, 0, -0.446);
  addMerged(pg, rakeGeos, redTile);
  const medallion = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.18, 20), creamTrim);
  medallion.rotation.x = Math.PI * 0.5;
  medallion.position.set(0, 7.65, 0.38);
  const doorRecess = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.20, 0.24), getCachedSolidMat('#2d3740', 0.85));
  doorRecess.position.set(0, 1.80, 0.28);
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.95, 0.16), getCachedSolidMat('#4e7d8f', 0.20, 0.40));
  doorGlass.position.set(0, 1.72, 0.36);
  const dmGeos = [];
  for (const mx of [-1.9, -0.63, 0.63, 1.9]) pushBox(dmGeos, 0.11, 3.0, 0.22, mx, 1.74, 0.41);
  pushBox(dmGeos, 3.92, 0.12, 0.22, 0, 2.45, 0.41);
  pushBox(dmGeos, 3.92, 0.14, 0.22, 0, 3.22, 0.41);
  addMerged(pg, dmGeos, creamTrim);
  const steps = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.36, 1.4), getCachedSolidMat('#a8aaa6', 0.86));
  steps.position.set(0, 0.18, 1.0);
  steps.receiveShadow = true;
  const plaque = createSignMesh('美术学院行政楼|016', 'campus_blue_white', 2.4, 0.68, { transparent: false });
  plaque.position.set(0, 4.35, 0.40);
  pg.add(porch, porchCornice, gableRoof, medallion, doorRecess, doorGlass, steps, plaque);
  bGroup.add(pg);
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, hip], extraWallMat: greyBrick };
}

// 2) 012原工会楼（2F 7.4m 浅米黄抹灰平顶 + 西侧 1F 平雨篷 + 2F 紫色遮阳棚）
export function buildJynOldUnion012(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 7.4; // 估算
  const creamWall = cloneFacadeMat(mats.wallMat, '#e8e3cf', { cellWidth: 2.3, coolRatio: 0.24 });
  const trimWhite = getCachedSolidMat('#f2f0ea', 0.76);
  const purpleAwn = getCachedSolidMat('#6b4b7a', 0.68);
  const darkRoof = getCachedSnowRoofMat('#34373c', 0.90);

  const part = createExtrudedPart(ring, null, 0.52, H, { ...mats, wallMat: creamWall, roofCapMat: darkRoof });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.10, 0.34, 0.42, trimWhite));

  const westEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 10);
  if (westEdge) {
    const wg = makeEdgeGroup(westEdge);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.28, 2.2), trimWhite);
    canopy.position.set(0, 3.4, 1.1);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.18, 1.6), purpleAwn);
    awning.position.set(0, 6.2, 0.85);
    awning.rotation.x = 0.28;
    const door = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.8, 0.22), darkPortalMat);
    door.position.set(0, 1.5, 0.12);
    wg.add(canopy, awning, door);
    bGroup.add(wg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: creamWall };
}

// 3) 014保卫处办公楼（西翼 4F 14.4m 带屋顶华夫格花架 + 东翼 5F 17.6m + 东南赭砖门廊与双铭牌）
export function buildJynSecurity014(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 14.4; // 西主翼 4F（估算）
  const wallMat = cloneFacadeMat(mats.wallMat, '#e6e4dc', { cellWidth: 2.3, coolRatio: 0.34 });
  const trimWhite = getCachedSolidMat('#f0efe9', 0.72);
  const darkRoof = getCachedSnowRoofMat('#323539', 0.90);
  const ochreTile = getCachedSolidMat('#9e6438', 0.74);

  const part = createExtrudedPart(ring, null, 0.65, H, { ...mats, wallMat, roofCapMat: darkRoof });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.10, 0.42, 0.52, trimWhite));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 东翼局部抬高至 5F（17.6m，估算）
  addUvBox(wrap, obb.length * 0.28, 0, obb.length * 0.42, obb.width * 0.92, H - 0.1, 3.2, wallMat, darkRoof, trimWhite);

  // 西翼屋顶混凝土华夫格露空花架（合批）
  const pergGeos = [];
  for (let px = -obb.length * 0.42; px <= -obb.length * 0.04; px += 3.2) {
    pushBox(pergGeos, 0.28, 0.36, obb.width * 0.72, px, H + 2.2, 0);
  }
  for (let pz = -obb.width * 0.32; pz <= obb.width * 0.32; pz += 2.6) {
    pushBox(pergGeos, obb.length * 0.42, 0.28, 0.28, -obb.length * 0.23, H + 2.2, pz);
  }
  for (const px of [-obb.length * 0.40, -obb.length * 0.06]) {
    for (const pz of [-obb.width * 0.30, obb.width * 0.30]) {
      pushBox(pergGeos, 0.38, 2.2, 0.38, px, H + 1.1, pz);
    }
  }
  addMerged(wrap, pergGeos, trimWhite);

  // 东南赭砖门廊与双铭牌
  const seEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 10);
  if (seEdge) {
    const sg = makeEdgeGroup(seEdge);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.65, 2.6), ochreTile);
    canopy.position.set(seEdge.len * 0.25, 3.8, 1.3);
    canopy.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.1, 0.24), darkPortalMat);
    door.position.set(seEdge.len * 0.25, 1.7, 0.14);
    const s1 = createSignMesh('扬州大学工程设计研究院', 'gold_brown_plaque', 5.2, 0.68, { transparent: false });
    s1.position.set(seEdge.len * 0.25, 4.45, 0.24);
    const s2 = createSignMesh('保卫部(处)', 'dorm_blue_plaque', 2.6, 0.62, { transparent: false });
    s2.position.set(seEdge.len * 0.25 - 4.2, 2.4, 0.24);
    sg.add(canopy, door, s1, s2);
    bGroup.add(sg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: wallMat };
}

// 4) 023原医务楼 与 024离退办（2F 7.2m 浅驼水刷石平顶 + 白色水泥镂空花格屏 + “老年之家”院门牌坊）
export function buildJynMedicalRetire023_024(bGroup, ring, obb, mats, darkPortalMat, bName) {
  const H = 7.2; // 估算
  const tanWall = cloneFacadeMat(mats.wallMat, '#cbb898', { cellWidth: 2.3, coolRatio: 0.20 });
  const whiteScreen = getCachedSolidMat('#eef0ec', 0.80);
  const darkRoof = getCachedSnowRoofMat('#34373c', 0.90);

  const part = createExtrudedPart(ring, null, 0.52, H, { ...mats, wallMat: tanWall, roofCapMat: darkRoof });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.10, 0.34, 0.42, whiteScreen));

  const front = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 8) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 8);
  if (front) {
    const fg = makeEdgeGroup(front);
    // 左侧 2F 白色水泥镂空花格屏（合批）
    const scrGeos = [];
    const sx0 = -front.len * 0.30;
    for (let cx = -1.6; cx <= 1.6; cx += 0.8) {
      pushBox(scrGeos, 0.14, 5.2, 0.22, sx0 + cx, 3.6, 0.22);
    }
    for (let cy = 1.4; cy <= 6.2; cy += 1.2) {
      pushBox(scrGeos, 3.4, 0.14, 0.22, sx0, cy, 0.22);
    }
    addMerged(fg, scrGeos, whiteScreen);
    const door = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.7, 0.20), darkPortalMat);
    door.position.set(1.8, 1.5, 0.12);
    const plaqueText = bName.includes('023') ? '校卫生所' : '离退休办公室';
    const plaque = createSignMesh(plaqueText, 'gold_brown_plaque', 2.8, 0.64, { transparent: false });
    plaque.position.set(1.8, 3.2, 0.24);
    fg.add(door, plaque);
    if (bName.includes('023')) {
      const arch = createSignMesh('老年之家', 'stone_black_horiz', 3.4, 0.72, { transparent: false });
      arch.position.set(-front.len * 0.42, 4.4, 2.2);
      fg.add(arch);
    }
    bGroup.add(fg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: tanWall };
}

// 5) 047原女单宿舍（2F 7.0m 青灰砖 + 深灰瓦双坡顶 + 山墙圆通风口 + 室外混凝土楼梯）
export function buildJynOldWomenDorm047(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const H = 7.0; // 估算
  const greyBrick = cloneFacadeMat(mats.wallMat, '#787e82', { cellWidth: 2.2, coolRatio: 0.30 });
  const darkTile = getCachedTileRoofMat('#464c52', roofPbr);
  const concrete = getCachedSolidMat('#a8aaa6', 0.86);

  const part = createExtrudedPart(ring, null, 0.56, H, { ...mats, wallMat: greyBrick, plinthMat: concrete });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  const roof = createGableRoof(obb.length * 0.98, obb.width * 0.98, 2.2, darkTile, greyBrick);
  roof.position.set(obb.cx, H + 0.12, obb.cz);
  roof.rotation.y = -obb.angle;
  bGroup.add(roof);

  const east = findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 6);
  if (east) {
    const eg = makeEdgeGroup(east);
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.22, 12), darkPortalMat);
    vent.rotation.x = Math.PI * 0.5;
    vent.position.set(0, H + 1.1, 0.12);
    const sGeos = [];
    for (let i = 0; i < 8; i += 1) {
      pushBox(sGeos, 1.4, (i + 1) * 0.42, 0.45, -2.6, (i + 1) * 0.21, 0.4 + i * 0.44);
    }
    addMerged(eg, sGeos, concrete);
    eg.add(vent);
    bGroup.add(eg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, roof], extraWallMat: greyBrick };
}

// 6) 西苑学生公寓组团（026–032、051 全部修正为平顶，4 类实景配色子型）
export function buildJynStudentDormGroup(bGroup, ring, obb, mats, darkPortalMat, bName) {
  const darkRoof = getCachedSnowRoofMat('#32363b', 0.90);
  const whiteTrim = getCachedSolidMat('#f2f3f0', 0.74);

  if (bName.includes('029') || bName.includes('030') || bName.includes('051')) {
    // 子型 C：5F 17.2m 纯白 + 浅蓝灰层间带 + 枣红女儿墙压顶 #7e3234 + 屋顶绿色水箱
    const H = 17.2;
    const whiteWall = cloneFacadeMat(mats.wallMat, '#f2f3f1', { cellWidth: 2.3, coolRatio: 0.40 });
    const paleBlueBand = getCachedSolidMat('#c2cbd2', 0.76);
    const maroonTrim = getCachedSolidMat('#7e3234', 0.70);
    const tankGreen = getCachedSolidMat('#2c6e46', 0.56);
    const part = createExtrudedPart(ring, null, 0.62, H, { ...mats, wallMat: whiteWall, roofCapMat: darkRoof });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    for (let fl = 1; fl <= 4; fl += 1) {
      bGroup.add(createPerimeterBand(ring, fl * 3.35, 0.34, 0.28, paleBlueBand));
    }
    bGroup.add(createPerimeterBand(ring, H - 0.08, 0.68, 0.36, maroonTrim));
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 1.8, 14), tankGreen);
    tank.position.set(obb.cx, H + 0.95, obb.cz);
    bGroup.add(tank);
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteWall };
  }
  if (bName.includes('031')) {
    // 子型 D1：4F 14.0m 浅暖灰 + 灰梅褐 #8c5e5c 角柱与檐口
    const H = 14.0;
    const warmGrey = cloneFacadeMat(mats.wallMat, '#dedcd4', { cellWidth: 2.3, coolRatio: 0.32 });
    const plumTrim = getCachedSolidMat('#8c5e5c', 0.76);
    const part = createExtrudedPart(ring, null, 0.58, H, { ...mats, wallMat: warmGrey, roofCapMat: darkRoof });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, H - 0.10, 0.52, 0.38, plumTrim));
    const pilGeos = [];
    const c = Math.cos(obb.angle);
    const s = Math.sin(obb.angle);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const lx = sx * (obb.length * 0.48);
        const lz = sz * (obb.width * 0.47);
        pushBox(pilGeos, 0.85, H, 0.85, obb.cx + lx * c - lz * s, H * 0.5, obb.cz + lx * s + lz * c, 0, -obb.angle);
      }
    }
    addMerged(bGroup, pilGeos, plumTrim);
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: warmGrey };
  }
  if (bName.includes('032')) {
    // 子型 D2：6F 20.4m 纯白 + 淡藕荷粉 #cbb8c2 封闭出挑阳台 bay
    const H = 20.4;
    const whiteWall = cloneFacadeMat(mats.wallMat, '#f2f3f0', { cellWidth: 2.3, coolRatio: 0.40 });
    const lavenderBay = getCachedSolidMat('#cbb8c2', 0.76);
    const part = createExtrudedPart(ring, null, 0.65, H, { ...mats, wallMat: whiteWall, roofCapMat: darkRoof });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, H - 0.10, 0.48, 0.34, whiteTrim));
    const south = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14);
    if (south) {
      const sg = makeEdgeGroup(south);
      const bGeos = [];
      for (let x = -south.len * 0.36; x <= south.len * 0.36; x += 6.8) {
        pushBox(bGeos, 3.2, H - 2.6, 0.75, x, H * 0.5 + 0.5, 0.38);
      }
      addMerged(sg, bGeos, lavenderBay);
      bGroup.add(sg);
    }
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteWall };
  }
  if (bName.includes('028')) {
    // 子型 B：6F 20.4m 奶白 + 北立面双通高深色玻璃楼梯间
    const H = 20.4;
    const offWhite = cloneFacadeMat(mats.wallMat, '#f0f0ec', { cellWidth: 2.3, coolRatio: 0.36 });
    const part = createExtrudedPart(ring, null, 0.65, H, { ...mats, wallMat: offWhite, roofCapMat: darkRoof });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, H - 0.10, 0.52, 0.34, whiteTrim));
    const north = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 14);
    if (north) {
      const ng = makeEdgeGroup(north);
      const gGeos = [];
      for (const sx of [-north.len * 0.24, north.len * 0.24]) {
        pushBox(gGeos, 2.2, H - 1.2, 0.55, sx, H * 0.5 + 0.4, 0.28);
      }
      addMerged(ng, gGeos, darkPortalMat);
      bGroup.add(ng);
    }
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: offWhite };
  }
  // 子型 A（026/027）：6F 20.4m 暖米白平顶
  const H = 20.4;
  const creamDorm = cloneFacadeMat(mats.wallMat, '#ebe7dc', { cellWidth: 2.3, coolRatio: 0.28 });
  const part = createExtrudedPart(ring, null, 0.65, H, { ...mats, wallMat: creamDorm, roofCapMat: darkRoof });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.10, 0.48, 0.34, whiteTrim));
  addCompactPortico(bGroup, findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 12), {
    width: 6.2, depth: 1.8, canopyY: 3.4, canopyMat: whiteTrim, pierMat: whiteTrim, darkPortalMat,
  });
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: creamDorm };
}

// 7) 东区水院宿舍 / 号楼 / 东平房 / 005花房 / 035浴室
export function buildJynWaterDormGroup(bGroup, ring, obb, mats, darkPortalMat, roofPbr, bName) {
  const darkRoof = getCachedSnowRoofMat('#3a3d42', 0.90);
  const whiteTrim = getCachedSolidMat('#efeee8', 0.74);

  if (bName.includes('东平房')) {
    const H = 6.8;
    const greyBrick = cloneFacadeMat(mats.wallMat, '#7a7e80', { cellWidth: 2.2, coolRatio: 0.28 });
    const tile = getCachedTileRoofMat('#505458', roofPbr);
    const part = createExtrudedPart(ring, null, 0.48, H, { ...mats, wallMat: greyBrick });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    const roof = createPolygonHipRoof(ring, obb, 2.0, tile);
    roof.position.y = H + 0.08;
    bGroup.add(roof);
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, roof], extraWallMat: greyBrick };
  }
  if (bName.includes('花房')) {
    const H = 3.8;
    const wall = cloneFacadeMat(mats.wallMat, '#dce0dc', { cellWidth: 2.4, coolRatio: 0.42 });
    const tile = getCachedTileRoofMat('#5e646a', roofPbr);
    const part = createExtrudedPart(ring, null, 0.35, H, { ...mats, wallMat: wall });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    const roof = createPolygonHipRoof(ring, obb, 1.4, tile);
    roof.position.y = H + 0.06;
    bGroup.add(roof);
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, roof], extraWallMat: wall };
  }
  if (bName.includes('035浴室')) {
    const H = 7.2;
    const white = cloneFacadeMat(mats.wallMat, '#eff0ec', { cellWidth: 2.2, coolRatio: 0.40 });
    const part = createExtrudedPart(ring, null, 0.50, H, { ...mats, wallMat: white, roofCapMat: darkRoof });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, H - 0.1, 0.36, 0.42, whiteTrim));
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: white };
  }

  let floors = 5;
  let isHip = false;
  if (bName.includes('004水院宿舍') || bName.includes('水院宿舍2#') || bName.includes('007号楼')) { floors = 2; isHip = true; }
  else if (bName.includes('006号楼')) { floors = 3; isHip = true; }
  else if (bName.includes('005水院宿舍') || bName.includes('008水院宿舍') || bName.includes('011水院宿舍')) { floors = 4; isHip = true; }
  else if (bName.includes('009号楼') || bName.includes('015水院宿舍')) { floors = 4; isHip = false; }
  else if (bName.includes('029水院宿舍')) { floors = 6; isHip = false; }

  const H = floors * 3.3 + 0.5;
  const wallTint = isHip ? '#ded7c8' : '#e6e4dc';
  const wallMat = cloneFacadeMat(mats.wallMat, wallTint, { cellWidth: 2.3, coolRatio: 0.28 });
  const part = createExtrudedPart(ring, null, 0.55, H, { ...mats, wallMat, roofCapMat: darkRoof });
  bGroup.add(part.plinthMesh, part.bodyMesh);

  if (isHip) {
    const tileColor = floors <= 2 ? '#8f4438' : '#585c62';
    const roof = createPolygonHipRoof(ring, obb, 2.1, getCachedTileRoofMat(tileColor, roofPbr));
    roof.position.y = H + 0.08;
    bGroup.add(roof);
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, roof], extraWallMat: wallMat };
  }

  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.42, 0.34, whiteTrim));
  if (bName.includes('027水院宿舍')) {
    const redBrick = getCachedSolidMat('#8c463c', 0.78);
    const solarMat = getCachedSolidMat('#284b76', 0.30, 0.55);
    const south = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 10);
    if (south) {
      const sg = makeEdgeGroup(south);
      const bGeos = [];
      for (let x = -south.len * 0.36; x <= south.len * 0.36; x += 6.2) {
        pushBox(bGeos, 2.6, H - 2.4, 0.45, x, H * 0.5 + 0.5, 0.22);
      }
      addMerged(sg, bGeos, redBrick);
      bGroup.add(sg);
    }
    const panelGeos = [];
    const c = Math.cos(obb.angle);
    const s = Math.sin(obb.angle);
    for (let lx = -obb.length * 0.34; lx <= obb.length * 0.34; lx += 5.4) {
      pushBox(panelGeos, 1.8, 0.10, 1.45, obb.cx + lx * c, H + 0.85, obb.cz + lx * s, 0.48, -obb.angle);
    }
    addMerged(bGroup, panelGeos, solarMat);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: wallMat };
}
