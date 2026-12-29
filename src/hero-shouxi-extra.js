// 瘦西湖校区专项实景精雕扩展模块（对应 9 类补齐建筑 + 抖音视频新增室外细节）
// 包含：027人防会堂（含东侧防空洞遗迹）、094湖海浴室、011化工科研楼、018原体育楼、028原电教楼、
//       058/059外籍专家楼、005原总务楼、西区学生公寓 S1–S5（078–093）、教工宿舍 F1–F4（021–027/052–055/060–063）
import * as THREE from 'three';
import {
  addMerged,
  addUvBox,
  applyRoofSnow,
  cloneFacadeMat,
  createExtrudedPart,
  createGableRoof,
  createHipRoof,
  createPerimeterBand,
  createPolygonHipRoof,
  createSignMesh,
  findWallEdgeFacing,
  getCachedSolidMat,
  getCachedTileRoofMat,
  pushBox,
  ringArea,
  getCachedSnowRoofMat,
} from './hero-helpers.js';
import {
  getCrispTileRoofTexture,
  getReflectiveWindowTexture,
  getSmoothPanelTexture,
  getStoneTexture,
} from './textures.js';

function buildSouthWallWrap(ring, obb, dirX = 0, dirZ = 1, minEdgeLen = 6) {
  const edge = findWallEdgeFacing(ring, obb.cx, obb.cz, dirX, dirZ, minEdgeLen);
  if (!edge) return null;
  const wrap = new THREE.Group();
  wrap.position.set(edge.mx, 0, edge.mz);
  wrap.rotation.y = edge.rotY; // 局部 +Z 严格垂直于外墙朝外
  return { wrap, len: edge.len, edge };
}

function getBuildingCode(name = '') {
  const m = String(name).match(/^(\d{3})/);
  return m ? m[1] : '';
}

function addBlueNumberPlate(parent, code, x, y, z, rotY = 0) {
  if (!code) return;
  const p = createSignMesh(`${code}|瘦西湖`, 'street_plate_blue', 0.92, 0.56, { transparent: false });
  p.position.set(x, y, z);
  p.rotation.y = rotY;
  parent.add(p);
}

// 1. 027人防会堂（礼堂前厅宽挑檐 + 1F混凝土花架附房 + 2F院落水池与太湖石 + 东侧防空洞遗迹）
export function buildShouxiAuditorium027(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const plinthH = 0.55;
  const height = 8.2; // 估算：2F 礼堂主厅通高约 8.75m
  const topY = plinthH + height;
  const wallMat = cloneFacadeMat(mats.wallMat, '#dcded9', { cellWidth: 2.6, coolRatio: 0.25 });
  const solidWallMat = getCachedSolidMat('#e0dfd6', 0.82);
  const plinthMat = getCachedSolidMat('#8d9ea8', 0.84);
  const tanMosaicMat = getCachedSolidMat('#c7b89b', 0.78);
  const darkRedDoorMat = getCachedSolidMat('#5a221e', 0.74);
  const railMat = getCachedSolidMat('#4c545b', 0.52, 0.45);
  const waterMat = new THREE.MeshStandardMaterial({ color: '#3b6a58', roughness: 0.16, metalness: 0.22 });
  const stoneCurbMat = getCachedSolidMat('#7e8684', 0.86);
  const redBrickMat = getCachedSolidMat('#8c4738', 0.84);
  const greyBrickMat = new THREE.MeshStandardMaterial({ map: getStoneTexture('#7d8286'), bumpMap: stoneBump, bumpScale: 0.04, roughness: 0.88 });
  const posterMat = getCachedSolidMat('#d6a945', 0.72);
  const leafMat = getCachedSolidMat('#3d6c3a', 0.88);
  const glassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#4f6b7c'), color: '#cfe0ea', roughness: 0.14, metalness: 0.36,
  });

  const part = createExtrudedPart(ring, null, plinthH, height, { ...mats, wallMat, plinthMat, roofCapMat: mats.roofCapMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.12, 0.36, 0.46, solidWallMat));

  // 屋顶细金属护栏
  const rGeos = [];
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 1.5) continue;
    const yaw = Math.atan2(x2 - x1, z2 - z1);
    pushBox(rGeos, 0.06, 0.06, len, (x1 + x2) * 0.5, topY + 0.56, (z1 + z2) * 0.5, 0, yaw, 0);
    const nPost = Math.max(1, Math.floor(len / 2.2));
    for (let k = 0; k <= nPost; k += 1) {
      const t = k / nPost;
      pushBox(rGeos, 0.06, 0.56, 0.06, x1 + (x2 - x1) * t, topY + 0.28, z1 + (z2 - z1) * t);
    }
  }
  addMerged(bGroup, rGeos, railMat, { castShadow: false });

  // 西向礼堂正门柱廊（x ≈ 278.5, z ∈ [-22.1..-14.1]）
  const pGeos = [];
  pushBox(pGeos, 2.6, 0.48, 8.8, 277.3, 4.42, -18.1); // 宽阔米白平挑檐
  for (const cz of [-22.0, -19.4, -16.8, -14.2]) {
    pushBox(pGeos, 0.48, 4.2, 0.48, 276.4, 2.1, cz);
  }
  // 3 级宽台阶
  for (let s = 0; s < 3; s += 1) {
    pushBox(pGeos, 0.48, 0.16 * (3 - s), 8.2, 278.0 - s * 0.44, 0.08 * (3 - s), -18.1);
  }
  addMerged(bGroup, pGeos, solidWallMat);
  const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.9, 5.2), glassMat);
  doorMesh.position.set(278.48, 1.98, -18.1);
  bGroup.add(doorMesh);
  for (const pz of [-21.4, -14.8]) {
    const poster = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 0.92), posterMat);
    poster.position.set(278.42, 1.9, pz);
    bGroup.add(poster);
  }

  // NW/SW 1F 附房混凝土马赛克花架（x = 281.0, z = -25.4）与暗红木侧门 + 027 牌
  const pergGeos = [];
  for (const px of [279.6, 282.4]) {
    pushBox(pergGeos, 0.34, 3.6, 0.34, px, 1.8, -26.8);
    pushBox(pergGeos, 0.34, 3.6, 0.34, px, 1.8, -23.0);
  }
  pushBox(pergGeos, 3.8, 0.28, 4.6, 281.0, 3.65, -24.9);
  addMerged(bGroup, pergGeos, tanMosaicMat);
  const sideDoor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.25, 1.1), darkRedDoorMat);
  sideDoor.position.set(282.22, 1.65, -23.6);
  bGroup.add(sideDoor);
  addBlueNumberPlate(bGroup, '027', 278.38, 2.65, -13.9, -Math.PI / 2);

  // SW 内凹庭院多边形景观水池 + 太湖石 + 竹丛（严限 x=280.6, z=-10.8，避开道路）
  const pondCurb = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.95, 0.42, 6), stoneCurbMat);
  pondCurb.position.set(280.6, 0.21, -10.8);
  const pondWater = new THREE.Mesh(new THREE.CylinderGeometry(1.60, 1.60, 0.44, 6), waterMat);
  pondWater.position.set(280.6, 0.22, -10.8);
  const taihuRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 0), stoneCurbMat);
  taihuRock.scale.set(0.85, 1.45, 0.72);
  taihuRock.position.set(280.3, 0.85, -10.7);
  const bamboo = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.3, 7), leafMat);
  bamboo.position.set(281.3, 1.55, -10.3);
  bGroup.add(pondCurb, pondWater, taihuRock, bamboo);

  // 东侧林木土丘早期防空洞遗迹（青砖挡土墙+3扇铁栅窗+红砖半圆拱门洞+阶梯扶壁，面朝 +X 草坪）
  const shelter = new THREE.Group();
  shelter.position.set(296.6, 0, -18.0);
  const rw = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.2, 10.6), greyBrickMat);
  rw.position.set(0, 1.6, 0);
  rw.castShadow = true; rw.receiveShadow = true;
  shelter.add(rw);
  const archShape = new THREE.Shape();
  archShape.moveTo(-2.15, 0); archShape.lineTo(2.15, 0); archShape.lineTo(2.15, 2.1);
  archShape.absarc(0, 2.1, 2.15, 0, Math.PI, false);
  archShape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-1.25, 0); hole.lineTo(-1.25, 1.45);
  hole.absarc(0, 1.45, 1.25, Math.PI, 0, true);
  hole.lineTo(1.25, 0); hole.closePath();
  archShape.holes.push(hole);
  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 1.4, bevelEnabled: false, curveSegments: 20 });
  archGeo.rotateY(Math.PI / 2);
  const archMesh = new THREE.Mesh(archGeo, redBrickMat);
  archMesh.position.set(0.42, 0, 0);
  archMesh.castShadow = true;
  shelter.add(archMesh);
  const darkRecessShape = new THREE.Shape();
  darkRecessShape.moveTo(-1.22, 0); darkRecessShape.lineTo(-1.22, 1.45);
  darkRecessShape.absarc(0, 1.45, 1.22, Math.PI, 0, true);
  darkRecessShape.lineTo(1.22, 0); darkRecessShape.closePath();
  const darkRecessGeo = new THREE.ExtrudeGeometry(darkRecessShape, { depth: 0.45, bevelEnabled: false, curveSegments: 16 });
  darkRecessGeo.rotateY(Math.PI / 2);
  const darkRecess = new THREE.Mesh(darkRecessGeo, darkPortalMat);
  darkRecess.position.set(0.68, 0, 0);
  shelter.add(darkRecess);
  const gateBarGeos = [];
  for (let bz = -0.9; bz <= 0.91; bz += 0.30) {
    const bh = 1.45 + Math.sqrt(Math.max(0, 1.22 * 1.22 - bz * bz));
    pushBox(gateBarGeos, 0.05, bh, 0.05, 1.62, bh * 0.5, bz);
  }
  pushBox(gateBarGeos, 0.06, 0.08, 2.38, 1.62, 1.45, 0);
  pushBox(gateBarGeos, 0.06, 0.08, 2.38, 1.62, 0.72, 0);
  for (const wz of [-3.7, -2.75, 3.45]) {
    const winBg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.75, 0.72), darkPortalMat);
    winBg.position.set(0.84, 1.85, wz);
    shelter.add(winBg);
    for (const o of [-0.18, 0, 0.18]) pushBox(gateBarGeos, 0.04, 0.74, 0.04, 0.94, 1.85, wz + o);
  }
  addMerged(shelter, gateBarGeos, railMat);
  const buttGeos = [];
  for (const sz of [-2.4, 2.4]) {
    pushBox(buttGeos, 0.9, 1.5, 0.52, 1.32, 0.75, sz);
    pushBox(buttGeos, 0.55, 2.25, 0.52, 1.12, 1.12, sz);
  }
  addMerged(shelter, buttGeos, redBrickMat);
  bGroup.add(shelter);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: wallMat };
}

// 2. 094浴室（瘦西湖校区湖海浴室：2F入口翼+3F后主翼+3F东南盲墙塔楼+墨绿灯箱招牌+绿白条纹雨篷）
export function buildShouxiBathhouse094(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const plinthH = 1.10;
  const h2 = 6.4; // 2F 顶高 7.5m
  const wallMat = cloneFacadeMat(mats.wallMat, '#d6d9d8', { cellWidth: 2.5, coolRatio: 0.30 });
  const solidWallMat = getCachedSolidMat('#d6d9d8', 0.84);
  const plinthMat = getCachedSolidMat('#7a8084', 0.86);
  const darkGreenMat = getCachedSolidMat('#1e5c3a', 0.68);
  const whiteMat = getCachedSolidMat('#f2f3f0', 0.78);
  const railMat = getCachedSolidMat('#565c62', 0.5, 0.45);
  const pcMat = new THREE.MeshPhysicalMaterial({
    color: '#c4dce2', roughness: 0.25, transparent: true, opacity: 0.65, side: THREE.DoubleSide,
  });

  const part = createExtrudedPart(ring, null, plinthH, h2, { ...mats, wallMat, plinthMat, roofCapMat: mats.roofCapMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, plinthH + h2 - 0.12, 0.32, 0.40, solidWallMat));

  // 3F 后主翼（x=[-294..-260], z=[-33.5..-18.5], y=7.4..10.6）
  const rear3F = addUvBox(bGroup, -277.0, -26.0, 34.0, 15.0, 7.4, 3.2, wallMat, solidWallMat, plinthMat);
  // 3F 东南前突无窗楼梯/水箱盲墙塔楼（x=[-267.4..-259.6], z=[-16.0..-10.2], y=0..11.2）
  const tower = new THREE.Mesh(new THREE.BoxGeometry(7.8, 11.2, 5.8), solidWallMat);
  tower.position.set(-263.5, 5.6, -13.1);
  tower.castShadow = true; tower.receiveShadow = true;
  const towerBase = new THREE.Mesh(new THREE.BoxGeometry(8.0, 1.12, 6.0), plinthMat);
  towerBase.position.set(-263.5, 0.56, -13.1);
  const towerCap = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.28, 6.2), solidWallMat);
  towerCap.position.set(-263.5, 11.25, -13.1);
  bGroup.add(tower, towerBase, towerCap);
  addBlueNumberPlate(bGroup, '094', -260.0, 2.2, -10.12, 0);

  // 塔楼右下黑铁栅安全门与雨水管
  const grateGeos = [];
  pushBox(grateGeos, 1.1, 2.0, 0.08, -261.2, 1.0, -10.16);
  pushBox(grateGeos, 0.12, 11.1, 0.12, -267.3, 5.55, -10.12);
  addMerged(bGroup, grateGeos, railMat);

  // 2F 入口顶金属管护栏（严格贴合 [-288.5,-14.7]→[-268.3,-16.0] 倾斜南墙）
  const south094 = buildSouthWallWrap(ring, obb, 0, 1, 14);
  if (south094) {
    const rGeos = [];
    const rLen = Math.min(south094.len - 0.6, 18.8);
    pushBox(rGeos, rLen, 0.06, 0.06, 0, 8.05, -0.05);
    for (let rx = -rLen * 0.5; rx <= rLen * 0.5; rx += 2.0) pushBox(rGeos, 0.06, 0.56, 0.06, rx, 7.77, -0.05);
    addMerged(south094.wrap, rGeos, railMat, { castShadow: false });

    // 南向主入口门斗 + 墨绿底边 + 大号白底灯箱“瘦西湖校区湖海浴室” + 下移至檐下不穿模的 5 扇百叶窗
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.40, 2.2), solidWallMat);
    canopy.position.set(0.6, 3.55, 1.05);
    canopy.castShadow = true;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(7.68, 0.16, 2.28), darkGreenMat);
    trim.position.set(0.6, 3.35, 1.05);
    const door = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.9, 0.25), darkPortalMat);
    door.position.set(0.6, 1.45, 0.12);
    const sign = createSignMesh('瘦西湖校区湖海浴室', 'bath_sign', 6.8, 1.32, { transparent: false });
    sign.position.set(0.6, 4.65, 0.22);
    south094.wrap.add(canopy, trim, door, sign);

    const louverGeos = [];
    for (let i = -2; i <= 2; i += 1) pushBox(louverGeos, 1.12, 0.48, 0.16, 0.6 + i * 1.42, 5.88, 0.12);
    addMerged(south094.wrap, louverGeos, plinthMat);

    // 入口左侧绿白相间斜纹伸缩遮阳篷
    for (let i = 0; i < 6; i += 1) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 1.85), i % 2 === 0 ? darkGreenMat : whiteMat);
      seg.position.set(-7.6 + i * 0.72, 2.98, 0.92);
      seg.rotation.x = 0.36;
      south094.wrap.add(seg);
    }
    bGroup.add(south094.wrap);
  }
  const eastCanopy = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 7.6), pcMat);
  eastCanopy.position.set(-258.5, 3.2, -23.0);
  eastCanopy.rotation.z = -0.14;
  bGroup.add(eastCanopy);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, rear3F, tower], extraWallMat: wallMat };
}

// 3. 011化工科研楼（2F 米白竖条瓷砖 + 3 道暖米驼横带 + 深酒红方砖点缀 + 黛瓦厕所附房 + 铁丝围网）
export function buildShouxiChemLab011(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.55;
  const height = 7.2; // 2F 实测高度（估算）
  const topY = plinthH + height;
  const tileWall = cloneFacadeMat(mats.wallMat, '#dddcd7', { cellWidth: 2.3, coolRatio: 0.25 });
  const tanBandMat = getCachedSolidMat('#c5b08e', 0.78);
  const burgundyMat = getCachedSolidMat('#7a3234', 0.74);
  const plinthMat = getCachedSolidMat('#7c7e77', 0.86);
  const slateTileMat = getCachedTileRoofMat('#3e4348', roofPbr);
  const wireMat = getCachedSolidMat('#8e969a', 0.55, 0.55);

  const part = createExtrudedPart(ring, null, plinthH, height, { ...mats, wallMat: tileWall, plinthMat, roofCapMat: tanBandMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, plinthH + 3.1, 0.34, 0.32, tanBandMat));
  bGroup.add(createPerimeterBand(ring, plinthH + 6.45, 0.34, 0.32, tanBandMat));
  bGroup.add(createPerimeterBand(ring, topY - 0.14, 0.42, 0.52, tanBandMat));

  // 深紫红/酒红方砖点缀（2F 横带角部/窗间）
  const redGeos = [];
  for (let i = 0; i < ring.length; i += 1) {
    const [rx, rz] = ring[i];
    pushBox(redGeos, 0.48, 0.42, 0.48, rx, plinthH + 6.45, rz);
  }
  addMerged(bGroup, redGeos, burgundyMat, { castShadow: false });

  // 东北凹角内 1F 黛瓦厕所附房（严格留在 011 轮廓内凹处 x=-158.8, z=120.8）
  const annex = addUvBox(bGroup, -158.8, 120.8, 5.2, 6.2, 0.4, 3.0, tileWall, slateTileMat, plinthMat);
  const annexRoof = createGableRoof(6.6, 5.6, 1.3, slateTileMat, tileWall);
  annexRoof.position.set(-158.8, 3.4, 120.8);
  annexRoof.rotation.y = Math.PI / 2;
  bGroup.add(annexRoof);

  // 西/北低矮混凝土挡墙 + 镀锌圆管铁丝围网
  const wallGeos = [];
  const fGeos = [];
  pushBox(wallGeos, 0.24, 0.9, 10.6, -161.4, 0.45, 118.8);
  pushBox(fGeos, 0.06, 0.06, 10.6, -161.4, 2.85, 118.8);
  pushBox(fGeos, 0.06, 0.06, 10.6, -161.4, 1.9, 118.8);
  for (let fz = 113.8; fz <= 123.8; fz += 2.0) pushBox(fGeos, 0.07, 2.0, 0.07, -161.4, 1.9, fz);
  addMerged(bGroup, wallGeos, plinthMat);
  addMerged(bGroup, fGeos, wireMat, { castShadow: false });
  addBlueNumberPlate(bGroup, '011', -175.4, 2.2, 112.4, -Math.PI / 2);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, annex], extraWallMat: tileWall };
}

// 4. 018原体育楼（3F 浅米白通长外廊 + 米黄砖柱 1F 落地窗 + 天蓝教室门 + 屋顶格构通信铁塔）
export function buildShouxiOldGym018(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.55;
  const height = 10.2; // 3F 外廊楼
  const topY = plinthH + height;
  const paleWall = cloneFacadeMat(mats.wallMat, '#eae7e4', { cellWidth: 2.5, coolRatio: 0.24 });
  const whiteSolid = getCachedSolidMat('#eceae6', 0.80);
  const brickPierMat = getCachedSolidMat('#d5ccb2', 0.82);
  const skyBlueDoorMat = getCachedSolidMat('#3f7896', 0.72);
  const steelMat = getCachedSolidMat('#8a929a', 0.48, 0.65);
  const glassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#5f8096'), color: '#d4e6f0', roughness: 0.14, metalness: 0.40,
  });

  const part = createExtrudedPart(ring, null, plinthH, height, { ...mats, wallMat: paleWall, roofCapMat: mats.roofCapMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.12, 0.42, 0.62, whiteSolid));

  // 南向内凹立面（严格沿 [-197.0,94.6]→[-160.9,93.2] 倾斜南墙对齐，天蓝教室门严格退于栏板内侧）
  const south018 = buildSouthWallWrap(ring, obb, 0, 1, 20);
  if (south018) {
    const vLen = Math.min(south018.len - 0.6, 35.6);
    const brickGeos = [];
    const paraGeos = [];
    const doorGeos = [];
    const railGeos = [];
    for (let i = 0; i <= 7; i += 1) {
      const px = -vLen * 0.5 + (i / 7) * vLen;
      pushBox(brickGeos, 0.54, 3.6, 0.48, px, plinthH + 1.8, 0.22);
    }
    const storefront = new THREE.Mesh(new THREE.BoxGeometry(vLen - 0.6, 3.1, 0.20), glassMat);
    storefront.position.set(0, plinthH + 1.65, 0.08);
    south018.wrap.add(storefront);
    for (const fy of [plinthH + 3.45, plinthH + 6.85]) {
      pushBox(paraGeos, vLen, 0.22, 1.05, 0, fy, 0.52);
      pushBox(paraGeos, vLen, 1.02, 0.22, 0, fy + 0.52, 0.96);
      pushBox(railGeos, vLen, 0.06, 0.06, 0, fy + 1.24, 0.96);
      for (let i = 0; i < 6; i += 1) {
        const dx = -vLen * 0.42 + (i / 5) * vLen * 0.84;
        pushBox(doorGeos, 0.95, 2.05, 0.16, dx, fy + 1.12, 0.10);
      }
    }
    addMerged(south018.wrap, brickGeos, brickPierMat);
    addMerged(south018.wrap, paraGeos, whiteSolid);
    addMerged(south018.wrap, doorGeos, skyBlueDoorMat);
    addMerged(south018.wrap, railGeos, steelMat, { castShadow: false });
    bGroup.add(south018.wrap);
  }

  // 屋顶格构式钢架通信铁塔（高 9.5m）+ 避雷针
  const towerGeos = [];
  const tx = -179.0; const tz = 90.0;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pushBox(towerGeos, 0.12, 9.5, 0.12, tx + sx * 0.48, topY + 4.75, tz + sz * 0.48);
    }
  }
  for (let h = 1.6; h <= 9.0; h += 1.6) {
    pushBox(towerGeos, 1.05, 0.08, 0.08, tx, topY + h, tz + 0.48);
    pushBox(towerGeos, 1.05, 0.08, 0.08, tx, topY + h, tz - 0.48);
    pushBox(towerGeos, 0.08, 0.08, 1.05, tx + 0.48, topY + h, tz);
    pushBox(towerGeos, 0.08, 0.08, 1.05, tx - 0.48, topY + h, tz);
  }
  pushBox(towerGeos, 0.07, 2.4, 0.07, tx, topY + 10.6, tz);
  pushBox(towerGeos, 0.05, 2.0, 0.05, -199.5, topY + 1.0, 91.0);
  pushBox(towerGeos, 0.05, 2.0, 0.05, -158.0, topY + 1.0, 91.0);
  addMerged(bGroup, towerGeos, steelMat);
  addBlueNumberPlate(bGroup, '018', -203.7, 2.2, 98.2, 0);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: paleWall };
}

// 5. 028原电教楼（2F 橄榄黄马赛克 + 东半圆 1F 玻璃门厅 + 黑白马赛克 2F 露台 + 珊瑚红瓦顶 3F 塔楼）
export function buildShouxiEduTech028(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const plinthH = 0.95;
  const height = 7.2; // 2F 主楼
  const topY = plinthH + height;
  const oliveWall = cloneFacadeMat(mats.wallMat, '#a89f5c', { cellWidth: 2.3, coolRatio: 0.16 });
  const oliveSolid = getCachedSolidMat('#968c4c', 0.80);
  const plinthMat = getCachedSolidMat('#7e7b70', 0.88);
  const speckleMat = new THREE.MeshStandardMaterial({
    map: getSmoothPanelTexture('#d4d6d8', '#3c4044', { cols: 8, rows: 4 }), roughness: 0.72,
  });
  const whiteMat = getCachedSolidMat('#efefef', 0.72);
  const coralRoofMat = getCachedTileRoofMat('#c86c62', roofPbr);
  const glassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#4f7086'), color: '#d0e4f0', roughness: 0.14, metalness: 0.42,
  });

  const part = createExtrudedPart(ring, null, plinthH, height, { ...mats, wallMat: oliveWall, plinthMat, roofCapMat: oliveSolid });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.10, 0.36, 0.44, speckleMat));

  // 东侧突出 1F 半圆形弧形玻璃大厅 + 2F 黑白碎拼马赛克露台栏板
  const drumBase = new THREE.Mesh(new THREE.CylinderGeometry(4.15, 4.15, 1.0, 20, 1, false, 0, Math.PI), plinthMat);
  drumBase.position.set(184.2, 0.5, 11.5);
  const drumGlass = new THREE.Mesh(new THREE.CylinderGeometry(4.05, 4.05, 3.1, 20, 1, false, 0, Math.PI), glassMat);
  drumGlass.position.set(184.2, 2.55, 11.5);
  const drumSlab = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.35, 0.38, 20, 1, false, 0, Math.PI), speckleMat);
  drumSlab.position.set(184.2, 4.22, 11.5);
  const drumRail = new THREE.Mesh(new THREE.CylinderGeometry(4.28, 4.28, 0.96, 20, 1, true, 0, Math.PI), speckleMat);
  drumRail.material = speckleMat.clone();
  drumRail.material.side = THREE.DoubleSide;
  drumRail.position.set(184.2, 4.86, 11.5);
  bGroup.add(drumBase, drumGlass, drumSlab, drumRail);

  // 右后方 3F 级珊瑚红瓦顶电教中心塔楼（x=[165..179], z=[-1..10]）
  const tower = addUvBox(bGroup, 172.0, 4.5, 14.0, 11.0, topY - 0.1, 3.4, oliveWall, coralRoofMat, plinthMat);
  const towerRoof = createHipRoof(15.2, 12.2, 2.4, coralRoofMat);
  towerRoof.position.set(172.0, topY + 3.35, 4.5);
  bGroup.add(towerRoof);

  // 东南入口 3 级白瓷砖踏步 + 白色花台坐凳 + 南向与东向双面竖排“电教中心”
  const stGeos = [];
  for (let i = 0; i < 3; i += 1) pushBox(stGeos, 5.2, 0.18, 0.52, 179.8, 0.09 + (2 - i) * 0.16, 17.3 + i * 0.48);
  pushBox(stGeos, 2.4, 0.62, 0.95, 183.8, 0.31, 17.4);
  addMerged(bGroup, stGeos, whiteMat, { castShadow: false });
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 0.25), darkPortalMat);
  door.position.set(179.8, 1.55, 16.75);
  const matRed = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.04, 1.2), getCachedSolidMat('#9e322a', 0.9));
  matRed.position.set(179.8, 0.04, 19.1);
  const vSignS = createSignMesh('电教中心', 'vertical_black_gold', 0.95, 3.0, { transparent: false });
  vSignS.position.set(174.2, 6.2, 20.36);
  const vSignE = createSignMesh('电教中心', 'vertical_black_gold', 1.15, 2.85, { transparent: false });
  vSignE.rotation.y = Math.PI / 2;
  vSignE.position.set(179.16, 9.85, 4.5);
  bGroup.add(door, matRed, vSignS, vSignE);
  addBlueNumberPlate(bGroup, '028', 164.3, 2.2, 20.32, 0);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, tower], extraWallMat: oliveWall };
}

// 6. 058 / 059外籍专家楼（2F 独立砖红瓦双坡顶别墅式；059 鹅黄墙+粉红腰线+NE 1F 附房）
export function buildShouxiExpertVilla(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { is059 = false } = {}) {
  const plinthH = 0.65;
  const height = 6.6; // 2F 别墅高度
  const topY = plinthH + height;
  const wallTint = is059 ? '#e5d78a' : '#b8aea4';
  const wallMat = cloneFacadeMat(mats.wallMat, wallTint, { cellWidth: 2.3, coolRatio: 0.14 });
  const whiteSoffitMat = getCachedSolidMat('#e6e7e4', 0.80);
  const plinthMat = getCachedSolidMat(is059 ? '#d4c87c' : '#8d8680', 0.86);
  const brickRoofMat = getCachedTileRoofMat(is059 ? '#b85a4a' : '#a6554e', roofPbr);
  const pinkBandMat = getCachedSolidMat('#c96d6b', 0.76);

  const part = createExtrudedPart(ring, null, plinthH, height, { ...mats, wallMat, plinthMat, roofCapMat: whiteSoffitMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.12, 0.34, 0.72, whiteSoffitMat));
  if (is059) {
    for (const by of [0.80, 3.95, 7.10]) {
      bGroup.add(createPerimeterBand(ring, by, 0.22, 0.26, pinkBandMat));
    }
  }
  const roof = createGableRoof(obb.length + 1.1, obb.width + 1.1, 2.35, brickRoofMat, wallMat);
  roof.position.set(obb.cx, topY + 0.14, obb.cz);
  roof.rotation.y = -obb.angle;
  bGroup.add(roof);

  // 南向简洁平雨棚与门洞
  const south = buildSouthWallWrap(ring, obb, 0, 1, 6);
  if (south) {
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 1.4), whiteSoffitMat);
    canopy.position.set(0, 3.1, 0.7);
    canopy.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.4, 0.22), darkPortalMat);
    door.position.set(0, 1.25, 0.08);
    south.wrap.add(canopy, door);
    addBlueNumberPlate(south.wrap, is059 ? '059' : '058', south.len * 0.40, 2.2, 0.16, 0);
    bGroup.add(south.wrap);
  }
  if (is059) {
    // 右后侧 1F 小型附属平房（淡黄墙 + 砖红双坡顶）
    const ax = obb.cx + 7.6; const az = obb.cz - 3.6;
    const annex = addUvBox(bGroup, ax, az, 4.6, 5.2, 0.3, 2.9, wallMat, brickRoofMat, plinthMat);
    const aRoof = createGableRoof(5.6, 5.0, 1.2, brickRoofMat, wallMat);
    aRoof.position.set(ax, 3.2, az);
    aRoof.rotation.y = Math.PI / 2;
    bGroup.add(annex, aRoof);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: wallMat };
}

let _admin005CurtainTex = null;
function getAdmin005CurtainTex() {
  if (_admin005CurtainTex) return _admin005CurtainTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  for (let x = 0; x < 128; x += 1) {
    const wave = Math.sin((x / 128) * Math.PI * 2 * 7) * 0.5 + 0.5;
    const wave2 = Math.sin((x / 128) * Math.PI * 2 * 14 + 0.8) * 0.12;
    const t = Math.max(0, Math.min(1, wave * 0.88 + wave2));
    const r = Math.round(16 + t * 24);
    const g = Math.round(55 + t * 45);
    const b = Math.round(150 + t * 74);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, 0, 1, 128);
  }
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(6, 20, 68, 0.34)');
  grad.addColorStop(0.25, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, 'rgba(8, 26, 80, 0.24)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  _admin005CurtainTex = tex;
  return tex;
}

let _admin005PlasterTex = null;
function getAdmin005PlasterTex() {
  if (_admin005PlasterTex) return _admin005PlasterTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8c3ba';
  ctx.fillRect(0, 0, 256, 256);
  const img = ctx.getImageData(0, 0, 256, 256);
  const d = img.data;
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < d.length; i += 4) {
    const g = (rand() - 0.5) * 18;
    d[i] = Math.max(0, Math.min(255, d[i] + g));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + g - 1));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + g - 2));
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  _admin005PlasterTex = tex;
  return tex;
}

// 7. 005原总务楼（对照实景图：浅暖灰水刷石楼梯间高塔+地球浮雕+005蓝白楼牌+挑檐平顶+2F白框宝蓝窗帘阳台+1F内凹回纹花格门厅）
export function buildShouxiAdmin005(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const plasterMat = new THREE.MeshStandardMaterial({
    map: getAdmin005PlasterTex(),
    bumpMap: stoneBump || null,
    bumpScale: 0.025,
    roughness: 0.90,
    metalness: 0.02,
  });
  const plasterLightMat = getCachedSolidMat('#d4cfc6', 0.88);
  const plasterTrimMat = getCachedSolidMat('#b8b3aa', 0.86);
  const plinthMat = getCachedSolidMat('#8e8982', 0.88);
  const grooveMat = getCachedSolidMat('#68645e', 0.90);
  const whiteSoffitMat = getCachedSolidMat('#f2f1eb', 0.84);
  const porchBrownMat = getCachedSolidMat('#b88458', 0.84);
  const whiteMullionMat = getCachedSolidMat('#f6f7fa', 0.36, 0.16);
  const huiwenMat = getCachedSolidMat('#e2dfd8', 0.86);
  const roofDeckMat = getCachedSnowRoofMat('#6e7276', 0.92);
  const apronMat = getCachedSolidMat('#c4c1ba', 0.90);
  const stepMat = getCachedSolidMat('#b0ada6', 0.88);
  const curtainMat = new THREE.MeshStandardMaterial({
    map: getAdmin005CurtainTex(),
    roughness: 0.35,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  const glassPaneMat = new THREE.MeshStandardMaterial({
    color: '#d8e9f8',
    roughness: 0.08,
    metalness: 0.35,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });

  // A. 西北角突出高耸楼梯间（x: 126.32..133.20, z: 188.04..194.05）
  const towerBodyMesh = new THREE.Mesh(new THREE.BoxGeometry(6.88, 8.77, 6.01), plasterMat);
  towerBodyMesh.position.set(129.76, 4.765, 191.045);
  towerBodyMesh.castShadow = true;
  towerBodyMesh.receiveShadow = true;
  bGroup.add(towerBodyMesh);

  // B. 中东侧 2F 主体（x: 132.80..152.65, z: 188.35..201.85）
  const mainBodyMesh = new THREE.Mesh(new THREE.BoxGeometry(19.85, 6.87, 13.50), plasterMat);
  mainBodyMesh.position.set(142.725, 3.815, 195.10);
  mainBodyMesh.castShadow = true;
  mainBodyMesh.receiveShadow = true;
  bGroup.add(mainBodyMesh);

  const plinthGeos = [];
  const plasterGeos = [];
  const trimGeos = [];
  const lightGeos = [];
  const grooveGeos = [];
  const mullionGeos = [];
  const glassGeos = [];
  const curtainGeos = [];
  const porchGeos = [];
  const darkGeos = [];
  const huiwenGeos = [];

  // 台基
  pushBox(plinthGeos, 6.96, 0.38, 6.09, 129.76, 0.19, 191.045);
  pushBox(plinthGeos, 19.95, 0.38, 13.60, 142.725, 0.19, 195.10);

  // 塔楼压顶与四道水平分格缝
  pushBox(plasterGeos, 7.06, 0.18, 6.19, 129.76, 9.24, 191.045);
  for (const gy of [2.05, 4.15, 6.25, 8.20]) {
    pushBox(grooveGeos, 0.06, 0.055, 6.04, 126.30, gy, 191.045);
    pushBox(grooveGeos, 6.90, 0.055, 0.06, 129.76, gy, 188.02);
    if (gy > 7.6) {
      pushBox(grooveGeos, 6.88, 0.055, 0.06, 129.76, gy, 194.07);
    } else {
      pushBox(grooveGeos, 2.03, 0.055, 0.06, 127.335, gy, 194.07);
    }
  }

  // 主体腰线与三面水平分格缝
  pushBox(lightGeos, 20.21, 0.21, 13.86, 142.725, 3.655, 195.10);
  for (const gy of [2.05, 5.45]) {
    pushBox(grooveGeos, 19.89, 0.055, 0.06, 142.725, gy, 201.87);
    pushBox(grooveGeos, 19.89, 0.055, 0.06, 142.725, gy, 188.33);
    pushBox(grooveGeos, 0.06, 0.055, 13.54, 152.67, gy, 195.10);
  }

  // 悬挑混凝土平顶檐板（北出塔楼 1.39m 使西视角左上探出薄檐，西退塔楼面 0.43m，西出二层阳台 1.40m）
  pushBox(plasterGeos, 26.90, 0.27, 16.30, 140.20, 7.385, 194.80);
  pushBox(lightGeos, 26.82, 0.05, 16.22, 140.20, 7.225, 194.80);
  // 屋顶低女儿墙压边
  pushBox(plasterGeos, 25.70, 0.26, 0.24, 140.20, 7.65, 202.28);
  pushBox(plasterGeos, 25.70, 0.26, 0.24, 140.20, 7.65, 187.30);
  pushBox(plasterGeos, 0.24, 0.26, 15.20, 152.98, 7.65, 194.80);
  pushBox(plasterGeos, 0.24, 0.26, 15.20, 127.45, 7.65, 194.80);

  // C. 西南内凹一层门厅 + 二层白框宝蓝窗帘封闭阳台
  pushBox(lightGeos, 5.15, 0.21, 8.10, 130.525, 3.655, 198.10);
  // 阳台实心浅暖灰水泥石漆栏板（与塔楼同材质）+ 中段水平凹槽 + 压顶
  pushBox(plasterGeos, 0.22, 0.99, 7.90, 128.15, 4.255, 198.00);
  pushBox(plasterGeos, 4.95, 0.99, 0.22, 130.625, 4.255, 201.88);
  pushBox(grooveGeos, 0.04, 0.045, 7.92, 128.03, 4.26, 198.00);
  pushBox(grooveGeos, 4.97, 0.045, 0.04, 130.625, 4.26, 202.00);
  pushBox(lightGeos, 0.28, 0.08, 8.00, 128.15, 4.79, 198.00);
  pushBox(lightGeos, 5.05, 0.08, 0.28, 130.625, 4.79, 201.88);

  // 二层封闭阳光房白框 + 玻璃 + 宝蓝褶皱窗帘（西面 5 跨、南面 3 跨）
  const svY0 = 4.83;
  const svY1 = 7.22;
  const svH = svY1 - svY0;
  const svMidY = (svY0 + svY1) * 0.5;
  const svTransomY = 6.32;
  // 西面（x = 128.26, z = 194.15..201.80）
  pushBox(glassGeos, 0.03, svH - 0.08, 7.58, 128.30, svMidY, 197.975);
  pushBox(mullionGeos, 0.08, 0.08, 7.65, 128.26, svY0 + 0.04, 197.975);
  pushBox(mullionGeos, 0.08, 0.08, 7.65, 128.26, svY1 - 0.04, 197.975);
  pushBox(mullionGeos, 0.08, 0.07, 7.65, 128.26, svTransomY, 197.975);
  for (let i = 0; i <= 5; i += 1) {
    const mz = 194.19 + (i / 5) * 7.57;
    pushBox(mullionGeos, 0.08, svH, 0.07, 128.26, svMidY, mz);
  }
  const westCurtainTex = getAdmin005CurtainTex().clone();
  westCurtainTex.needsUpdate = true;
  westCurtainTex.repeat.set(3.2, 1);
  const westCurtain = new THREE.Mesh(
    new THREE.PlaneGeometry(7.58, svH - 0.06),
    new THREE.MeshStandardMaterial({ map: westCurtainTex, roughness: 0.35, metalness: 0.12, side: THREE.DoubleSide }),
  );
  westCurtain.rotation.y = -Math.PI / 2;
  westCurtain.position.set(128.44, svMidY, 197.975);
  bGroup.add(westCurtain);

  // 南面（z = 201.76, x = 128.26..132.95）
  pushBox(glassGeos, 4.62, svH - 0.08, 0.03, 130.605, svMidY, 201.72);
  pushBox(mullionGeos, 4.69, 0.08, 0.08, 130.605, svY0 + 0.04, 201.76);
  pushBox(mullionGeos, 4.69, 0.08, 0.08, 130.605, svY1 - 0.04, 201.76);
  pushBox(mullionGeos, 4.69, 0.07, 0.08, 130.605, svTransomY, 201.76);
  for (let i = 0; i <= 3; i += 1) {
    const mx = 128.30 + (i / 3) * 4.61;
    pushBox(mullionGeos, 0.07, svH, 0.08, mx, svMidY, 201.76);
  }
  const southCurtainTex = getAdmin005CurtainTex().clone();
  southCurtainTex.needsUpdate = true;
  southCurtainTex.repeat.set(2.0, 1);
  const southCurtain = new THREE.Mesh(
    new THREE.PlaneGeometry(4.62, svH - 0.06),
    new THREE.MeshStandardMaterial({ map: southCurtainTex, roughness: 0.35, metalness: 0.12, side: THREE.DoubleSide }),
  );
  southCurtain.position.set(130.605, svMidY, 201.58);
  bGroup.add(southCurtain);

  // 一层内凹门厅：暖棕内墙、白色平顶、深框玻璃门、两级台阶、西南方柱、中式回纹花格窗
  const apron = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.14, 8.3), apronMat);
  apron.position.set(129.5, 0.09, 198.15);
  apron.receiveShadow = true;
  bGroup.add(apron);

  const porchCeiling = new THREE.Mesh(new THREE.BoxGeometry(4.70, 0.08, 7.90), whiteSoffitMat);
  porchCeiling.position.set(130.50, 3.51, 198.00);
  bGroup.add(porchCeiling);

  pushBox(porchGeos, 0.30, 3.34, 7.75, 132.45, 1.83, 197.925);
  pushBox(porchGeos, 4.10, 3.34, 0.24, 130.45, 1.83, 194.14);
  // 门厅入口门与两级台阶
  pushBox(darkGeos, 0.12, 2.40, 2.40, 132.28, 1.55, 199.0);
  pushBox(mullionGeos, 0.14, 2.44, 0.08, 132.26, 1.55, 197.80);
  pushBox(mullionGeos, 0.14, 2.44, 0.08, 132.26, 1.55, 200.20);
  pushBox(mullionGeos, 0.14, 2.44, 0.07, 132.26, 1.55, 199.0);
  pushBox(mullionGeos, 0.14, 0.08, 2.48, 132.26, 2.75, 199.0);
  const stepGeos = [];
  pushBox(stepGeos, 0.65, 0.18, 2.80, 131.975, 0.25, 199.0);
  pushBox(stepGeos, 0.35, 0.18, 2.80, 132.125, 0.43, 199.0);
  addMerged(bGroup, stepGeos, stepMat, { castShadow: false });

  // 中式镂空回纹水泥花格屏（x = 128.95, z = 194.40..196.25, y = 0.85..3.35，无实心黑背板）
  pushBox(huiwenGeos, 0.14, 2.54, 0.10, 128.95, 2.10, 194.40);
  pushBox(huiwenGeos, 0.14, 2.54, 0.10, 128.95, 2.10, 196.25);
  pushBox(huiwenGeos, 0.14, 0.10, 1.95, 128.95, 0.85, 195.325);
  pushBox(huiwenGeos, 0.14, 0.10, 1.95, 128.95, 3.35, 195.325);
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      const cy = 1.18 + row * 0.61;
      const cz = 194.71 + col * 0.61;
      // 外环回纹
      pushBox(huiwenGeos, 0.12, 0.055, 0.48, 128.95, cy + 0.22, cz);
      pushBox(huiwenGeos, 0.12, 0.055, 0.48, 128.95, cy - 0.22, cz);
      pushBox(huiwenGeos, 0.12, 0.48, 0.055, 128.95, cy, cz - 0.22);
      pushBox(huiwenGeos, 0.12, 0.48, 0.055, 128.95, cy, cz + 0.22);
      // 内环回纹
      pushBox(huiwenGeos, 0.12, 0.05, 0.24, 128.95, cy + 0.09, cz);
      pushBox(huiwenGeos, 0.12, 0.05, 0.24, 128.95, cy - 0.09, cz);
      pushBox(huiwenGeos, 0.12, 0.22, 0.05, 128.95, cy, cz - 0.09);
      pushBox(huiwenGeos, 0.12, 0.22, 0.05, 128.95, cy, cz + 0.09);
    }
  }

  // 西南角方柱
  const swPillar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 3.40, 0.76), plasterMat);
  swPillar.position.set(128.48, 1.86, 201.55);
  swPillar.castShadow = true;
  swPillar.receiveShadow = true;
  bGroup.add(swPillar);

  // 三面（南/北/东）统一白框宝蓝窗帘外窗
  const addWindowBay = (wx, wz, w, y0, y1, face) => {
    const h = y1 - y0;
    const my = (y0 + y1) * 0.5;
    const transomY = y1 - 0.52;
    if (face === 'S' || face === 'N') {
      const s = face === 'S' ? 1 : -1;
      pushBox(curtainGeos, w - 0.08, h - 0.08, 0.02, wx, my, wz + s * 0.02);
      pushBox(glassGeos, w - 0.06, h - 0.06, 0.02, wx, my, wz + s * 0.05);
      pushBox(mullionGeos, w, 0.08, 0.08, wx, y0 + 0.04, wz + s * 0.08);
      pushBox(mullionGeos, w, 0.08, 0.08, wx, y1 - 0.04, wz + s * 0.08);
      pushBox(mullionGeos, w, 0.06, 0.08, wx, transomY, wz + s * 0.08);
      for (let i = 0; i <= 3; i += 1) {
        pushBox(mullionGeos, 0.07, h, 0.08, wx - w * 0.5 + (i / 3) * w, my, wz + s * 0.08);
      }
      pushBox(trimGeos, w + 0.20, 0.09, 0.16, wx, y0 - 0.03, wz + s * 0.08);
    } else {
      pushBox(curtainGeos, 0.02, h - 0.08, w - 0.08, wx + 0.02, my, wz);
      pushBox(glassGeos, 0.02, h - 0.06, w - 0.06, wx + 0.05, my, wz);
      pushBox(mullionGeos, 0.08, 0.08, w, wx + 0.08, y0 + 0.04, wz);
      pushBox(mullionGeos, 0.08, 0.08, w, wx + 0.08, y1 - 0.04, wz);
      pushBox(mullionGeos, 0.08, 0.06, w, wx + 0.08, transomY, wz);
      for (let i = 0; i <= 3; i += 1) {
        pushBox(mullionGeos, 0.08, h, 0.07, wx + 0.08, my, wz - w * 0.5 + (i / 3) * w);
      }
      pushBox(trimGeos, 0.16, 0.09, w + 0.20, wx + 0.08, y0 - 0.03, wz);
    }
  };
  for (const [y0, y1] of [[1.25, 2.95], [4.65, 6.45]]) {
    for (const bx of [135.2, 138.8, 142.4, 146.0, 149.6]) {
      addWindowBay(bx, 201.85, 2.4, y0, y1, 'S');
      addWindowBay(bx, 188.35, 2.4, y0, y1, 'N');
    }
    for (const bz of [191.2, 195.1, 199.0]) {
      addWindowBay(152.65, bz, 2.4, y0, y1, 'E');
    }
  }

  // 屋顶防水面层
  const deckGeos = [];
  pushBox(deckGeos, 19.3, 0.06, 13.4, 142.85, 7.55, 195.10);
  pushBox(deckGeos, 5.35, 0.06, 8.1, 130.525, 7.55, 198.10);
  addMerged(bGroup, deckGeos, roofDeckMat, { castShadow: false });

  addMerged(bGroup, plinthGeos, plinthMat);
  addMerged(bGroup, plasterGeos, plasterMat);
  addMerged(bGroup, trimGeos, plasterTrimMat);
  addMerged(bGroup, lightGeos, plasterLightMat);
  addMerged(bGroup, grooveGeos, grooveMat, { castShadow: false });
  addMerged(bGroup, porchGeos, porchBrownMat);
  addMerged(bGroup, darkGeos, darkPortalMat, { castShadow: false });
  addMerged(bGroup, huiwenGeos, huiwenMat, { castShadow: false });
  addMerged(bGroup, curtainGeos, curtainMat, { castShadow: false });
  addMerged(bGroup, glassGeos, glassPaneMat, { castShadow: false, receiveShadow: false });
  addMerged(bGroup, mullionGeos, whiteMullionMat, { castShadow: false });

  // 标牌与浮雕：塔楼西面居中地球托举浮雕 + 右下 005 蓝白楼牌 + 西南方柱小蓝牌与金色铜牌
  const globeRelief = createSignMesh('admin005', 'admin005_globe_relief', 1.65, 1.65, { transparent: true });
  globeRelief.rotation.y = -Math.PI / 2;
  globeRelief.position.set(126.27, 6.95, 191.05);
  bGroup.add(globeRelief);

  const plate005 = createSignMesh('005', 'yzu_plate_005', 0.98, 0.58, { transparent: false });
  plate005.rotation.y = -Math.PI / 2;
  plate005.position.set(126.26, 2.75, 193.02);
  bGroup.add(plate005);

  const entryTag = createSignMesh('005|入口', 'street_plate_blue', 0.48, 0.24, { transparent: false });
  entryTag.rotation.y = -Math.PI / 2;
  entryTag.position.set(128.08, 3.16, 201.55);
  bGroup.add(entryTag);

  const brassPlaque = createSignMesh('后勤保障', 'admin005_brass_plaque', 0.76, 0.42, { transparent: false });
  brassPlaque.rotation.y = -Math.PI / 2;
  brassPlaque.position.set(128.08, 1.98, 201.55);
  bGroup.add(brassPlaque);

  return { bodyMesh: mainBodyMesh, highlightMeshes: [mainBodyMesh, towerBodyMesh] };
}

// 8. 西区学生公寓 S1–S5（078–093）
export function buildShouxiStudentDorm(bGroup, ring, obb, building, mats, darkPortalMat, roofPbr) {
  const code = getBuildingCode(building.名称);
  const isS1 = code === '078' || code === '079';
  const isS2 = code === '080' || code === '081';
  const isS3 = ['082', '083', '084', '085', '086', '087'].includes(code);
  const isS5 = code === '090' || code === '091';
  const floors = isS1 || isS2 || isS3 ? 4 : 6;
  const plinthH = isS5 ? 3.4 : isS2 ? 1.0 : 0.72;
  const bodyH = floors * 3.1 - (isS5 ? 2.6 : 0);
  const topY = plinthH + bodyH;
  const fillRatio = ringArea(ring) / Math.max(1, obb.length * obb.width);

  const wallTint = isS1 ? '#eceae4'
    : isS2 ? '#e8dec2'
    : (code === '086' || code === '087') ? '#ebe2ca'
    : isS3 ? '#ecebe6'
    : isS5 ? '#f0ece2'
    : '#eae4d6';
  const wallMat = cloneFacadeMat(mats.wallMat, wallTint, { cellWidth: 2.4, coolRatio: 0.22 });
  const plinthMat = getCachedSolidMat(isS5 ? '#8d9296' : '#808488', 0.86);
  const whiteTrim = getCachedSolidMat('#f0eee8', 0.76);
  const darkRoofMat = getCachedTileRoofMat('#434950', roofPbr);
  const gableRoofMat = getCachedTileRoofMat('#8b8378', roofPbr);
  const flatMembraneMat = getCachedSolidMat('#4e545a', 0.90);
  const solarMat = getCachedSolidMat('#1e3d5c', 0.26, 0.42);
  const steelMat = getCachedSolidMat('#c8cfd6', 0.40, 0.58);
  const glassStairMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#62849e'), color: '#d8eaf4', roughness: 0.14, metalness: 0.44,
  });

  const part = createExtrudedPart(ring, null, plinthH, bodyH, { ...mats, wallMat, plinthMat, roofCapMat: flatMembraneMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.12, 0.36, 0.50, isS2 ? getCachedSolidMat('#dfd4b4', 0.8) : whiteTrim));
  if (isS5) bGroup.add(createPerimeterBand(ring, plinthH, 0.28, 0.34, whiteTrim));

  // 屋顶按 S1–S5 细分
  if (isS3) {
    const roof = fillRatio < 0.78 && ring.length >= 6
      ? createPolygonHipRoof(ring, obb, 2.2, gableRoofMat)
      : createGableRoof(obb.length + 0.6, obb.width + 0.6, 2.3, gableRoofMat, wallMat);
    if (fillRatio >= 0.78 || ring.length < 6) {
      roof.position.set(obb.cx, topY + 0.12, obb.cz);
      roof.rotation.y = -obb.angle;
    } else roof.position.y = topY + 0.12;
    bGroup.add(roof);
  } else if (isS5) {
    const roof = fillRatio < 0.78 && ring.length >= 6
      ? createPolygonHipRoof(ring, obb, 2.6, darkRoofMat)
      : createHipRoof(obb.length + 0.8, obb.width + 0.8, 2.6, darkRoofMat);
    if (fillRatio >= 0.78 || ring.length < 6) {
      roof.position.set(obb.cx, topY + 0.14, obb.cz);
      roof.rotation.y = -obb.angle;
    } else roof.position.y = topY + 0.14;
    bGroup.add(roof);
    // 连续南向太阳能集热板阵列（抬升至坡屋面外表面之上）
    const sg = new THREE.Group();
    sg.position.set(obb.cx, topY + 1.92, obb.cz);
    sg.rotation.y = -obb.angle;
    const sGeos = [];
    for (let sx = -obb.length * 0.34; sx <= obb.length * 0.34; sx += 4.6) {
      pushBox(sGeos, 3.6, 0.12, 2.1, sx, 0, obb.width * 0.19, 0.32, 0, 0);
    }
    addMerged(sg, sGeos, solarMat);
    bGroup.add(sg);
  } else {
    // S1/S2/S4 平屋顶女儿墙；S4 增设出屋面楼梯机房 + 白色圆柱水箱 + 零星太阳能
    bGroup.add(createPerimeterBand(ring, topY + 0.32, 0.65, 0.36, isS2 ? getCachedSolidMat('#dfd4b4', 0.82) : whiteTrim));
    if (!isS1 && !isS2) {
      const pent = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.6, 4.4), whiteTrim);
      pent.position.set(obb.cx - 4.0, topY + 1.3, obb.cz);
      pent.castShadow = true;
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.0, 12), whiteTrim);
      tank.position.set(obb.cx + 6.5, topY + 1.0, obb.cz);
      const sol = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.10, 2.2), solarMat);
      sol.position.set(obb.cx + 1.5, topY + 0.65, obb.cz + 2.0);
      sol.rotation.x = 0.28;
      bGroup.add(pent, tank, sol);
    }
  }

  // 南向立面细部按 S1–S5 分化
  const south = buildSouthWallWrap(ring, obb, 0, 1, 8);
  if (south) {
    if (isS1) {
      // S1 连续首层混凝土挑檐 + 彩色底商招牌条
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(south.len * 0.96, 0.28, 1.4), getCachedSolidMat('#6d7276', 0.84));
      canopy.position.set(0, 3.55, 0.7);
      canopy.castShadow = true;
      south.wrap.add(canopy);
      const colors = ['#2b6cb0', '#d97706', '#c53030', '#2f855a'];
      const segW = Math.min(5.2, (south.len * 0.86) / 4);
      for (let i = 0; i < 4; i += 1) {
        const fasc = new THREE.Mesh(new THREE.BoxGeometry(segW - 0.4, 0.72, 0.12), getCachedSolidMat(colors[i], 0.72));
        fasc.position.set((i - 1.5) * segW, 3.02, 0.18);
        south.wrap.add(fasc);
      }
    } else if (isS2) {
      // S2 深凹阳台竖向分户翼墙 + 双横不锈钢栏杆
      const finGeos = [];
      const rGeos = [];
      const nFins = Math.max(3, Math.floor(south.len / 4.5));
      for (let i = 0; i <= nFins; i += 1) {
        const fx = -south.len * 0.45 + (i / nFins) * south.len * 0.90;
        pushBox(finGeos, 0.28, topY - plinthH, 0.62, fx, plinthH + (topY - plinthH) * 0.5, 0.30);
      }
      for (let f = 1; f < floors; f += 1) {
        const fy = plinthH + f * 3.1;
        pushBox(finGeos, south.len * 0.90, 0.20, 0.56, 0, fy, 0.26);
        pushBox(rGeos, south.len * 0.90, 0.06, 0.06, 0, fy + 0.78, 0.50);
        pushBox(rGeos, south.len * 0.90, 0.06, 0.06, 0, fy + 1.06, 0.50);
      }
      addMerged(south.wrap, finGeos, wallMat);
      addMerged(south.wrap, rGeos, steelMat, { castShadow: false });
    } else if (isS5) {
      // S5 通高白色边框玻璃楼梯间幕墙（1F–6F）
      const stGeos = [];
      const gGeos = [];
      for (const sx of [-south.len * 0.28, south.len * 0.28]) {
        pushBox(stGeos, 2.8, topY - 0.2, 0.55, sx, topY * 0.5, 0.28);
        pushBox(gGeos, 2.1, topY - 1.2, 0.16, sx, topY * 0.5, 0.52);
      }
      addMerged(south.wrap, stGeos, whiteTrim);
      addMerged(south.wrap, gGeos, glassStairMat, { castShadow: false });
    } else if (isS3) {
      // S3 简洁混凝土入口雨棚
      const c = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.24, 1.4), whiteTrim);
      c.position.set(south.len * 0.18, 2.9, 0.7);
      south.wrap.add(c);
    }
    addBlueNumberPlate(south.wrap, code, -south.len * 0.42, 2.2, 0.24, 0);
    bGroup.add(south.wrap);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: wallMat };
}

// 9. 东区教工宿舍 F1–F4（021–027, 052–055, 060–061, 063）
export function buildShouxiFacultyDorm(bGroup, ring, obb, building, mats, darkPortalMat, roofPbr) {
  const code = getBuildingCode(building.名称);
  const isF4 = code === '055' || code === '061' || code === '063';
  const isF3 = code === '052' || code === '053' || code === '054' || code === '060';
  const isF2 = code === '026';
  const fillRatio = ringArea(ring) / Math.max(1, obb.length * obb.width);

  if (isF4) {
    // F4: 1F 传统青砖小青瓦平房 + 红漆木檐口 + 门前小雨棚
    const plinthH = 0.38; const bodyH = 3.22; const topY = plinthH + bodyH;
    const brickMat = cloneFacadeMat(mats.wallMat, '#828890', { cellWidth: 2.2, coolRatio: 0.28 });
    const slateMat = getCachedTileRoofMat('#45494e', roofPbr);
    const redEave = getCachedSolidMat('#8f2d26', 0.74);
    const plinthMat = getCachedSolidMat('#909290', 0.88);
    const part = createExtrudedPart(ring, null, plinthH, bodyH, { ...mats, wallMat: brickMat, plinthMat, roofCapMat: slateMat });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, topY - 0.24, 0.34, 0.92, redEave));
    const roof = createGableRoof(obb.length + 0.8, obb.width + 0.8, 1.85, slateMat, brickMat);
    roof.position.set(obb.cx, topY + 0.08, obb.cz);
    roof.rotation.y = -obb.angle;
    bGroup.add(roof);
    const south = buildSouthWallWrap(ring, obb, 0, 1, 6);
    if (south) {
      const hood = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.16, 0.9), plinthMat);
      hood.position.set(0, 2.55, 0.45);
      south.wrap.add(hood);
      addBlueNumberPlate(south.wrap, code, -south.len * 0.40, 1.9, 0.18, 0);
      bGroup.add(south.wrap);
    }
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: brickMat };
  }

  if (isF3) {
    // F3: 2F 明黄/米白双坡顶小洋楼教工住宅
    const plinthH = 0.55; const bodyH = 6.25; const topY = plinthH + bodyH;
    const wallTint = code === '060' ? '#e6e2d4' : '#e8d57a';
    const wallMat = cloneFacadeMat(mats.wallMat, wallTint, { cellWidth: 2.2, coolRatio: 0.14 });
    const trimMat = getCachedSolidMat('#d4cfc2', 0.80);
    const roofMat = getCachedTileRoofMat('#665e58', roofPbr);
    const ironMat = getCachedSolidMat('#2c3238', 0.48, 0.62);
    const part = createExtrudedPart(ring, null, plinthH, bodyH, { ...mats, wallMat, plinthMat: trimMat, roofCapMat: roofMat });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, plinthH + 3.1, 0.24, 0.30, trimMat));
    bGroup.add(createPerimeterBand(ring, topY - 0.12, 0.28, 0.46, trimMat));
    const roof = fillRatio < 0.78 && ring.length >= 6
      ? createPolygonHipRoof(ring, obb, 2.1, roofMat)
      : createGableRoof(obb.length + 0.9, obb.width + 0.9, 2.15, roofMat, wallMat);
    if (fillRatio >= 0.78 || ring.length < 6) {
      roof.position.set(obb.cx, topY + 0.10, obb.cz);
      roof.rotation.y = -obb.angle;
    } else roof.position.y = topY + 0.10;
    bGroup.add(roof);
    const south = buildSouthWallWrap(ring, obb, 0, 1, 6);
    if (south) {
      if (code === '054') {
        const bal = new THREE.Mesh(new THREE.BoxGeometry(south.len * 0.24, 2.4, 1.0), trimMat);
        bal.position.set(0, 4.9, 0.5);
        const fence = new THREE.Mesh(new THREE.BoxGeometry(south.len * 0.85, 0.9, 0.08), ironMat);
        fence.position.set(0, 0.45, 2.0);
        south.wrap.add(bal, fence);
      } else {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(south.len * 0.46, 0.85, 0.08), ironMat);
        rail.position.set(0, 4.05, 0.55);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(south.len * 0.48, 0.22, 1.2), trimMat);
        slab.position.set(0, 3.55, 0.6);
        south.wrap.add(slab, rail);
      }
      addBlueNumberPlate(south.wrap, code, -south.len * 0.38, 2.1, 0.18, 0);
      bGroup.add(south.wrap);
    }
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: wallMat };
  }

  // F1 (4F 挑阳台+1F杂物间) 与 F2 (026 3F 平齐+弧形雨棚+1F杂物间)
  const floors = isF2 ? 3 : 4;
  const plinthH = 0.65;
  const bodyH = floors * 3.0;
  const topY = plinthH + bodyH;
  const isRedBrick = code === '022' || code === '024';
  const wallMat = cloneFacadeMat(mats.wallMat, isRedBrick ? '#d8c298' : '#dbd2c2', { cellWidth: 2.3, coolRatio: 0.18 });
  const redBrickMat = getCachedSolidMat('#a65344', 0.84);
  const shedMat = getCachedSolidMat('#aeb0ad', 0.88);
  const doorBrownMat = getCachedSolidMat('#5a3228', 0.80);
  const trimMat = getCachedSolidMat('#d2d0c8', 0.80);
  const glassBalMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#627f94'), color: '#d6e6ef', roughness: 0.16, metalness: 0.38,
  });

  const part = createExtrudedPart(ring, null, plinthH, bodyH, { ...mats, wallMat, plinthMat: shedMat, roofCapMat: mats.roofCapMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, topY - 0.12, 0.34, 0.56, trimMat));

  const south = buildSouthWallWrap(ring, obb, 0, 1, 8);
  if (south) {
    if (!isF2) {
      // F1 封闭挑阳台列 + 红砖壁柱
      const balGeos = [];
      const glassGeos = [];
      const pierGeos = [];
      const nBays = Math.max(2, Math.floor(south.len / 7.5));
      const bayW = Math.min(3.8, (south.len * 0.82) / nBays);
      for (let i = 0; i < nBays; i += 1) {
        const bx = (i - (nBays - 1) * 0.5) * (south.len * 0.82 / nBays);
        for (let f = 1; f < floors; f += 1) {
          const fy = plinthH + f * 3.0;
          pushBox(balGeos, bayW, 1.05, 0.96, bx, fy + 0.52, 0.48);
          pushBox(glassGeos, bayW - 0.24, 1.35, 0.82, bx, fy + 1.72, 0.44);
          pushBox(balGeos, bayW + 0.08, 0.16, 1.04, bx, fy + 2.48, 0.50);
        }
        if (isRedBrick) pushBox(pierGeos, 0.48, bodyH, 0.32, bx + bayW * 0.58, plinthH + bodyH * 0.5, 0.16);
      }
      addMerged(south.wrap, balGeos, trimMat);
      addMerged(south.wrap, glassGeos, glassBalMat, { castShadow: false });
      if (isRedBrick && pierGeos.length) addMerged(south.wrap, pierGeos, redBrickMat);
    } else {
      // F2 弧形透明阳光板入口雨棚
      const canopy = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 1.4, 2.8, 12, 1, true, 0, Math.PI),
        new THREE.MeshPhysicalMaterial({ color: '#c4dbe4', roughness: 0.22, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
      );
      canopy.rotation.z = Math.PI / 2;
      canopy.position.set(0, 2.75, 0.85);
      south.wrap.add(canopy);
    }
    // 1F 平顶灰色水泥杂物间排屋（深灰屋面压顶 + 深棕铁门，清晰可读）
    const shedLen = south.len * 0.68;
    const shed = new THREE.Mesh(new THREE.BoxGeometry(shedLen, 2.35, 2.1), shedMat);
    shed.position.set(0, 1.18, 1.15);
    shed.castShadow = true; shed.receiveShadow = true;
    const shedCap = new THREE.Mesh(new THREE.BoxGeometry(shedLen + 0.3, 0.18, 2.35), getCachedSolidMat('#6d7276', 0.86));
    shedCap.position.set(0, 2.40, 1.18);
    shedCap.castShadow = true;
    south.wrap.add(shed, shedCap);
    const doorGeos = [];
    const nDoors = Math.max(2, Math.floor(shedLen / 3.4));
    for (let d = 0; d < nDoors; d += 1) {
      const dx = (d - (nDoors - 1) * 0.5) * (shedLen * 0.84 / nDoors);
      pushBox(doorGeos, 1.15, 1.85, 0.10, dx, 0.92, 2.22);
    }
    addMerged(south.wrap, doorGeos, doorBrownMat, { castShadow: false });
    addBlueNumberPlate(south.wrap, code, -south.len * 0.42, 2.2, 0.20, 0);
    bGroup.add(south.wrap);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: wallMat };
}
