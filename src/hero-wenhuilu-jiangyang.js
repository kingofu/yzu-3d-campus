// 文汇路、江阳路北、江阳路南三校区旗舰建筑真朝向实景精雕模块
// 文汇路：024校史馆（修正 90° 至正西 -X 双对称方石拱门楼 + 镂空合院双红瓦顶）、009大礼堂（修扶壁柱内收倾角 + 旋转对齐 + 正东 +X 2F 有窗门厅）、068生命科学大楼（镂空合院灰白玻璃幕墙 + 砖红压顶 + 屋顶白钢架 + 正西大门厅）、040体育馆、023教学楼、056食堂、015原图书馆南楼
// 江阳路北：005新教学楼（修正 180° 倒置回正南 +Z 面南门 + 裁平南雨棚 + 屋顶红字 + 东北 3F 翼）、016留学生教学楼（还原 2F 青砖灰瓦 U 形楼 + 双卡其拱门塔与金色五角星）、017图书馆（2F+4F 跌落 + 南竖向遮阳肋）、019医学院综合楼（4 柱门廊 + 12m 屋顶铁塔）、006办公楼（降回 3F + 西门廊）、038食堂（南 2F 悬挑 + 双圆舷窗）
// 江阳路南：004老教学楼（裁平南门廊实墙 + 居中 4 枣红方柱 + 7 段对齐双坡灰瓦顶）、013原图书馆（4F 东书库蛋格南廊 + 1F 西红砖边裙房）、018工程馆（西南角 5F 镂空塔与竖书“工 程 馆” + 绿幕墙）、025教学楼（6F 珍珠白 + 双深灰竖带 + 南双圆柱门洞）、020原体育馆（蓝双坡老馆 + 南白平房）、036食堂（修正 90° 朝东 +X 贴墙入口与红栏室外楼梯）
import * as THREE from 'three';
import {
  getCurtainWallTexture,
  getRoofTexture,
  getStoneTexture,
} from './textures.js';
import {
  addUvBox,
  applyGroundContactAO,
  cloneFacadeMat,
  createExtrudedPart,
  createGableRoof,
  createHipRoof,
  createPerimeterBand,
  createSignMesh,
  shapeFromRing,
} from './hero-helpers.js';

function makeRoofMat(roofPbr, color) {
  return new THREE.MeshStandardMaterial({
    map: getRoofTexture(color),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.09,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.86,
  });
}

function makeGlassMat(tint, emissive = '#162c34') {
  return new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture(tint),
    emissive,
    emissiveIntensity: 0.14,
    roughness: 0.14,
    metalness: 0.45,
    envMapIntensity: 1.85,
  });
}

// =========================================================================
// 一、文汇路校区旗舰建筑
// =========================================================================

// 1) 文汇路 024校史馆（核心修正：正立面由南 +Z 改回正西 -X 双对称浅灰花岗岩方石罗马拱门楼 + 镂空合院双坡红瓦顶）
export function buildWenhuiluHistoryHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr, stoneBump) {
  const brickInfillMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#4a4f52'),
    bumpMap: stoneBump,
    bumpScale: 0.08,
    roughness: 0.90,
  }), 2.0, 0.72);
  const stoneFrameMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#b7bcb7'),
    bumpMap: stoneBump,
    bumpScale: 0.05,
    roughness: 0.76,
  }), 2.0, 0.72);
  const redTileMat = makeRoofMat(roofPbr, '#c25d45');
  const glassCanopyMat = new THREE.MeshStandardMaterial({
    color: '#aad4e4',
    roughness: 0.10,
    metalness: 0.22,
    transparent: true,
    opacity: 0.56,
  });

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle; // 对齐 -4.4°
  bGroup.add(wrap);

  const highlightMeshes = [];
  const reg = (m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    wrap.add(m);
    highlightMeshes.push(m);
    return m;
  };

  // 合院四翼围合矩形露天内庭（北翼、南翼、西廊、东廊；中间 38×20m 留空呈现真实庭院格局）
  const H = 5.8;
  const northWing = reg(new THREE.Mesh(new THREE.BoxGeometry(64.6, H, 15.0), brickInfillMat));
  northWing.position.set(0, H * 0.5, -17.2);
  const southWing = reg(new THREE.Mesh(new THREE.BoxGeometry(64.6, H, 15.0), brickInfillMat));
  southWing.position.set(0, H * 0.5, 17.2);
  const westWing = reg(new THREE.Mesh(new THREE.BoxGeometry(13.2, H, 20.4), brickInfillMat));
  westWing.position.set(-25.7, H * 0.5, 0);
  const eastWing = reg(new THREE.Mesh(new THREE.BoxGeometry(13.2, H, 20.4), brickInfillMat));
  eastWing.position.set(25.7, H * 0.5, 0);

  // 浅青灰花岗岩干挂网格柱梁框架 + 顶部通长深色高窗带（clerestory）+ 裙墙
  for (const [bx, bz, bw, bd] of [
    [0, -24.8, 65.2, 0.35],
    [0, 24.8, 65.2, 0.35],
    [-32.4, 0, 0.35, 50.0],
    [32.4, 0, 0.35, 50.0],
  ]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(bw, 1.0, bd), stoneFrameMat);
    skirt.position.set(bx, 0.5, bz);
    const beamMid = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.55, bd), stoneFrameMat);
    beamMid.position.set(bx, 4.15, bz);
    const clerestory = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.98, 1.0, bd * 0.98), darkPortalMat);
    clerestory.position.set(bx, 4.95, bz);
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.3, 0.55, bd + 0.3), stoneFrameMat);
    cornice.position.set(bx, 5.65, bz);
    wrap.add(skirt, beamMid, clerestory, cornice);
  }
  // 西立面与南北面浅灰干挂石材柱列框架
  for (let lz = -22; lz <= 22; lz += 5.5) {
    const pW = new THREE.Mesh(new THREE.BoxGeometry(0.42, H, 0.52), stoneFrameMat);
    pW.position.set(-32.45, H * 0.5, lz);
    wrap.add(pW);
  }

  // 南北双红瓦四坡翼顶 + 东西连廊红瓦屋顶（留空中央庭院！）
  const nRoof = createHipRoof(65.2, 15.6, 2.7, redTileMat);
  nRoof.position.set(0, H + 0.1, -17.2);
  const sRoof = createHipRoof(65.2, 15.6, 2.7, redTileMat);
  sRoof.position.set(0, H + 0.1, 17.2);
  const wRoof = createHipRoof(22.0, 13.4, 2.1, redTileMat);
  wRoof.rotation.y = Math.PI / 2;
  wRoof.position.set(-25.7, H + 0.1, 0);
  const eRoof = createHipRoof(22.0, 13.4, 2.1, redTileMat);
  eRoof.rotation.y = Math.PI / 2;
  eRoof.position.set(25.7, H + 0.1, 0);
  wrap.add(nRoof, sRoof, wRoof, eRoof);

  // 【核心修正】正西主立面（lx=-32.4）南北双对称浅灰花岗岩方石罗马拱门楼（北=主入口+钢拉杆玻璃雨棚+3 级石台阶，南=对称拱窗门楼）
  const steelRodMat = new THREE.MeshStandardMaterial({ color: '#8f98a0', roughness: 0.32, metalness: 0.72 });
  for (const gateSpec of [{ lz: -11.0, isEntry: true }, { lz: 11.2, isEntry: false }]) {
    const tower = reg(new THREE.Mesh(new THREE.BoxGeometry(3.4, 7.9, 6.8), stoneFrameMat));
    tower.position.set(-33.4, 3.95, gateSpec.lz);
    // 清晰外露的深邃罗马半圆拱门洞与石质拱券框
    const archBody = new THREE.Mesh(new THREE.BoxGeometry(0.56, 3.6, 3.4), darkPortalMat);
    archBody.position.set(-35.12, 2.1, gateSpec.lz);
    const archTop = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.56, 18, 1, false, 0, Math.PI), darkPortalMat);
    archTop.rotation.z = Math.PI / 2;
    archTop.position.set(-35.12, 3.85, gateSpec.lz);
    wrap.add(archBody, archTop);

    if (gateSpec.isEntry) {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 6.0), glassCanopyMat);
      canopy.position.set(-36.6, 4.95, gateSpec.lz);
      const canopyRim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 6.1), steelRodMat);
      canopyRim.position.set(-38.15, 4.95, gateSpec.lz);
      for (const rz of [-2.4, 2.4]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.4, 6), steelRodMat);
        rod.position.set(-36.5, 5.8, gateSpec.lz + rz);
        rod.rotation.z = -1.05;
        wrap.add(rod);
      }
      const steps = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.55, 6.6), stoneFrameMat);
      steps.position.set(-36.4, 0.28, gateSpec.lz);
      steps.receiveShadow = true;
      const sign = createSignMesh('校 史 馆', 'granite_gold', 5.2, 1.25, { transparent: true });
      sign.rotation.y = -Math.PI / 2;
      sign.position.set(-35.22, 6.55, gateSpec.lz);
      wrap.add(canopy, canopyRim, steps, sign);
    }
    // 东墙对称方石凸起
    const eTower = new THREE.Mesh(new THREE.BoxGeometry(2.4, 7.2, 6.4), stoneFrameMat);
    eTower.position.set(33.0, 3.6, gateSpec.lz);
    eTower.castShadow = true;
    wrap.add(eTower);
  }

  return { bodyMesh: northWing, highlightMeshes };
}

// 2) 文汇路 009大礼堂（修扶壁柱向内收分倾角 + 对齐 -2.9° + 西侧铁锈红双坡大厅 + 东侧 70.6m 有窗 2F 前厅与正东 +X 主入口）
export function buildWenhuiluGrandHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr, stoneBump) {
  const stuccoMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#c8cbc7'),
    bumpMap: stoneBump,
    bumpScale: 0.07,
    roughness: 0.90,
  }), 2.4, 0.68);
  const buttressMat = new THREE.MeshStandardMaterial({ color: '#9c9f9d', roughness: 0.92 });
  const rustTileMat = makeRoofMat(roofPbr, '#c26045');
  const eastWingWall = cloneFacadeMat(mats.wallMat, '#d5d7d3', { cellWidth: 2.2, coolRatio: 0.25 });

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle; // 精准对齐 -2.9°
  bGroup.add(wrap);

  const highlightMeshes = [];
  const reg = (m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    wrap.add(m);
    highlightMeshes.push(m);
    return m;
  };

  // ① 西侧礼堂主厅（lx∈[-26.8, +16.5], lz∈[-17.6, +13.1] -> 43.3m × 30.7m, 檐口高 8.2m）+ 东西向人字双坡铁锈红瓦顶
  const hallW = 43.3;
  const hallD = 30.7;
  const hallCx = -5.1;
  const hallCz = -2.2;
  const hallBody = reg(new THREE.Mesh(new THREE.BoxGeometry(hallW, 8.2, hallD), stuccoMat));
  hallBody.position.set(hallCx, 4.1, hallCz);
  const gable = createGableRoof(hallW, hallD, 4.8, rustTileMat, stuccoMat);
  gable.position.set(hallCx, 8.25, hallCz);
  wrap.add(gable);

  // 南北两侧斜收分水刷石扶壁柱（修正倾角符号为 -side * 0.09：下宽上窄向内收分！）+ 柱间高窗带与水平雨檐
  for (let bx = hallCx - hallW * 0.44; bx <= hallCx + hallW * 0.44; bx += 4.6) {
    for (const side of [-1, 1]) {
      const zFace = hallCz + side * (hallD * 0.5 + 0.55);
      const baseBlock = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.2, 1.7), buttressMat);
      baseBlock.position.set(bx, 0.6, zFace);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.6, 1.35), buttressMat);
      pier.position.set(bx, 4.0, zFace);
      pier.rotation.x = -side * 0.09; // 柱顶向内收分紧贴檐口！
      pier.castShadow = true;
      wrap.add(baseBlock, pier);
    }
  }
  for (const side of [-1, 1]) {
    const highWin = new THREE.Mesh(new THREE.BoxGeometry(hallW - 2.0, 2.2, 0.35), darkPortalMat);
    highWin.position.set(hallCx, 5.8, hallCz + side * (hallD * 0.5 + 0.04));
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(hallW, 0.32, 0.72), buttressMat);
    ledge.position.set(hallCx, 4.3, hallCz + side * (hallD * 0.5 + 0.25));
    wrap.add(highWin, ledge);
  }

  // ② 东侧 70.6m 长 2 层平顶 T 字前厅翼（lx∈[+16.5, +26.8], lz∈[-35.3, +35.3]，带窗立面材质 + 水平窗遮阳挑板）
  const eastWing = addUvBox(wrap, 21.0, 0, 9.6, 70.4, 0, 8.0, eastWingWall, mats.roofCapMat, buttressMat, highlightMeshes);
  const eastParapet = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.75, 71.0), buttressMat);
  eastParapet.position.set(21.0, 8.3, 0);
  // 东立面中轴外凸入口门厅（lx=+26.8, lz∈[-10.5, +9.6]）+ 宽石台阶 + 平顶雨棚 + “大 礼 堂”牌匾
  const entryBox = addUvBox(wrap, 25.8, -0.4, 3.6, 20.0, 0, 8.2, eastWingWall, mats.roofCapMat, buttressMat, highlightMeshes);
  const entryCanopy = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.55, 16.4), stuccoMat);
  entryCanopy.position.set(29.0, 4.4, -0.4);
  entryCanopy.castShadow = true;
  const entrySteps = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.55, 18.0), buttressMat);
  entrySteps.position.set(29.2, 0.28, -0.4);
  entrySteps.receiveShadow = true;
  const entryDoors = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.4, 11.4), darkPortalMat);
  entryDoors.position.set(27.65, 2.0, -0.4);
  const hallSign = createSignMesh('大 礼 堂', 'gold_brown_plaque', 8.4, 1.85, { transparent: false });
  hallSign.rotation.y = Math.PI / 2;
  hallSign.position.set(27.78, 6.2, -0.4);
  wrap.add(eastParapet, entryCanopy, entrySteps, entryDoors, hallSign);

  return { bodyMesh: hallBody, highlightMeshes, extraWallMat: eastWingWall };
}

// 3) 文汇路 068生命科学大楼（切出西侧大合院空庭与东侧 U 形内院，改灰白现代框架 + 大面蓝灰幕墙 + 顶层砖红压顶线 + 屋顶白色钢构挑檐 + 正西 -X 主门厅）
export function buildWenhuiluLifeScienceComplex(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const modernWhiteWall = cloneFacadeMat(mats.wallMat, '#e5e7e6', { cellWidth: 2.2, coolRatio: 0.48 });
  const redCopingMat = makeRoofMat(roofPbr, '#b64938');
  const whiteSteelMat = new THREE.MeshStandardMaterial({ color: '#eff1ef', roughness: 0.52, metalness: 0.25 });
  const glassLobbyMat = makeGlassMat('#446d82', '#17303c');

  // 在原 176×122m 巨型轮廓中切出西侧 42×48m 合院中庭与东侧 40×46m 内院（彻底终结实心混凝土巨块！）
  const holes = [
    [[138, -104], [182, -104], [182, -54], [138, -54]], // 西合院大中庭
    [[218, -106], [262, -106], [262, -52], [218, -52]], // 东侧采光内院
  ];
  const part = createExtrudedPart(ring, holes, 0.85, 21.6, { ...mats, wallMat: modernWhiteWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 标志性顶层砖红女儿墙压顶边
  bGroup.add(createPerimeterBand(ring, 21.55, 0.85, 0.65, redCopingMat));
  const highlightMeshes = [part.bodyMesh];

  // 屋顶白色镂空钢桁架檐廊（pergola，实拍于 024校史馆_01.jpg 背景）
  const bnd = part.bnd;
  for (let pz = bnd.minZ + 12; pz <= bnd.maxZ - 12; pz += 14) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(168, 0.45, 0.55), whiteSteelMat);
    beam.position.set(199.5, 23.6, pz);
    bGroup.add(beam);
  }
  for (const px of [118, 198, 280]) {
    const girder = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 110), whiteSteelMat);
    girder.position.set(px, 23.4, -78.8);
    bGroup.add(girder);
  }

  // 正西 (-X) 面向生命科学西前广场与南门主干道的大尺度挑空玻璃主门厅
  const westX = bnd.minX;
  const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(1.2, 11.2, 26.0), glassLobbyMat);
  lobbyGlass.position.set(westX - 0.3, 6.2, -74.0);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.85, 28.0), whiteSteelMat);
  canopy.position.set(westX - 3.6, 6.4, -74.0);
  canopy.castShadow = true;
  const steps = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.65, 30.0), mats.plinthMat);
  steps.position.set(westX - 4.2, 0.32, -74.0);
  steps.receiveShadow = true;
  const sign = createSignMesh('生 命 科 学 大 楼', 'granite_gold', 13.5, 2.5, { transparent: true });
  sign.rotation.y = -Math.PI / 2;
  sign.position.set(westX - 7.35, 6.6, -74.0);
  bGroup.add(lobbyGlass, canopy, steps, sign);
  for (const cz of [-11.5, -4.0, 4.0, 11.5]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.75, 6.2, 0.75), whiteSteelMat);
    col.position.set(westX - 6.4, 3.1, -74.0 + cz);
    col.castShadow = true;
    bGroup.add(col);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: modernWhiteWall };
}

// 4) 文汇路 040体育馆（移除假穹顶与斜飘红砖棚：2F 平屋顶淡鹅黄 L 形现代老体育馆 + 密集白竖向壁柱 + 旋转贴墙南门斗）
export function buildWenhuiluGym(bGroup, ring, obb, mats, darkPortalMat) {
  const paleYellowWall = cloneFacadeMat(mats.wallMat, '#e6dfb8', { cellWidth: 2.2, coolRatio: 0.25 });
  const whitePilasterMat = new THREE.MeshStandardMaterial({ color: '#f2f3ef', roughness: 0.72 });
  const tanBrickMat = new THREE.MeshStandardMaterial({ color: '#a8846c', roughness: 0.84 });

  const H = 9.0;
  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: paleYellowWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.75, 0.62, whitePilasterMat));
  const highlightMeshes = [part.bodyMesh];

  // 旋转贴合 -11.3°：正南 (+Z) 密集白色通高壁柱与西主厅南立面小巧浅褐面砖门斗
  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 从真实多边形局部坐标读取西主厅内退南墙 v 位置（避免按外翼 OBB 宽定位导致悬空）
  const cosO = Math.cos(-obb.angle);
  const sinO = Math.sin(-obb.angle);
  const localPts = ring.map(([x, z]) => {
    const dx = x - obb.cx;
    const dz = z - obb.cz;
    return [dx * cosO - dz * sinO, dx * sinO + dz * cosO];
  });
  let southZ = obb.width * 0.5 - 4.0;
  let bestWestV = -Infinity;
  for (let i = 0; i < localPts.length; i += 1) {
    const [u1, v1] = localPts[i];
    const [u2, v2] = localPts[(i + 1) % localPts.length];
    if ((u1 <= -8.0 && u2 >= -8.0) || (u2 <= -8.0 && u1 >= -8.0)) {
      const span = u2 - u1;
      const t = Math.abs(span) > 1e-4 ? (-8.0 - u1) / span : 0.5;
      const v = v1 + (v2 - v1) * t;
      if (v > bestWestV) bestWestV = v;
    }
  }
  if (Number.isFinite(bestWestV)) southZ = bestWestV;
  const pilBeam = new THREE.Mesh(new THREE.BoxGeometry(obb.length * 0.64, 0.62, 0.85), whitePilasterMat);
  pilBeam.position.set(-obb.length * 0.16, H - 0.3, southZ + 0.22);
  wrap.add(pilBeam);
  for (let px = -obb.length * 0.46; px <= obb.length * 0.14; px += 4.2) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.55, H, 0.55), whitePilasterMat);
    pil.position.set(px, H * 0.5, southZ + 0.18);
    wrap.add(pil);
  }
  const vest = new THREE.Mesh(new THREE.BoxGeometry(10.2, 4.2, 2.8), tanBrickMat);
  vest.position.set(-10.0, 2.1, southZ + 1.4);
  vest.castShadow = true;
  const vestRoof = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.45, 3.4), whitePilasterMat);
  vestRoof.position.set(-10.0, 4.35, southZ + 1.5);
  const door = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.0, 0.35), darkPortalMat);
  door.position.set(-10.0, 1.65, southZ + 2.85);
  wrap.add(vest, vestRoof, door);

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: paleYellowWall };
}

// 5) 文汇路 023教学楼（浅灰水刷石 + 标志性顶部砖红坡瓦檐口饰带 + 端头逐层悬挑白阳台 + 正南入口）
export function buildWenhuiluTeaching023(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const stuccoWall = cloneFacadeMat(mats.wallMat, '#cfd2cc', { cellWidth: 2.2, coolRatio: 0.28 });
  const redTrimMat = makeRoofMat(roofPbr, '#b34b39');
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eceee9', roughness: 0.74 });

  const H = 14.4;
  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: stuccoWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 标志性屋顶四周约 0.9m 高砖红坡面檐口饰带
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.92, 0.78, redTrimMat));
  bGroup.add(createPerimeterBand(ring, H + 0.78, 0.32, 0.45, whiteMat));

  // 西南伸出翼端头逐层白色悬挑方形小阳台（对照 023教学楼_02.jpg）
  const bnd = part.bnd;
  for (let fl = 1; fl <= 3; fl += 1) {
    const bal = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.05, 1.6), whiteMat);
    bal.position.set(bnd.minX + 12.0, fl * 3.6 + 0.7, bnd.maxZ + 0.7);
    bal.castShadow = true;
    bGroup.add(bal);
  }
  const entry = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.48, 2.8), whiteMat);
  entry.position.set(obb.cx, 4.0, bnd.maxZ - 2.0);
  const door = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.1, 0.35), darkPortalMat);
  door.position.set(obb.cx, 1.8, bnd.maxZ - 3.2);
  bGroup.add(entry, door);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: stuccoWall };
}

// 6) 文汇路 056食堂（纯白细条瓷砖 2F + 正南内退敞廊柱列与标志性正红挡风门帘，消除外凸脱体雨棚）
export function buildWenhuiluCanteen056(bGroup, ring, obb, mats, darkPortalMat) {
  const pureWhiteWall = cloneFacadeMat(mats.wallMat, '#f2f4f2', { cellWidth: 2.2, coolRatio: 0.45 });
  const trimWhite = new THREE.MeshStandardMaterial({ color: '#f4f6f4', roughness: 0.65 });
  const redCurtainMat = new THREE.MeshStandardMaterial({ color: '#c4312a', roughness: 0.78 });

  const H = 8.4;
  const part = createExtrudedPart(ring, null, 0.45, H, { ...mats, wallMat: pureWhiteWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.72, 0.45, trimWhite));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 正南 1F 内凹玻璃入口与标志性正红挡风门帘
  const sz = obb.width * 0.5 - 0.2;
  for (const dx of [-12, 0, 12]) {
    const opening = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 0.45), darkPortalMat);
    opening.position.set(dx, 1.7, sz);
    const curtain = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.7, 0.22), redCurtainMat);
    curtain.position.set(dx, 1.5, sz + 0.22);
    wrap.add(opening, curtain);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: pureWhiteWall };
}

// 7) 文汇路 015原图书馆南楼（淡暖米粉灰抹灰 + 红瓦四坡顶 + 正南中轴小门廊与石台阶）
export function buildWenhuiluOldLibSouth015(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const pinkCreamWall = cloneFacadeMat(mats.wallMat, '#e5d4cc', { cellWidth: 2.2, coolRatio: 0.2 });
  const redTileMat = makeRoofMat(roofPbr, '#bd523d');
  const trimMat = new THREE.MeshStandardMaterial({ color: '#eee6df', roughness: 0.76 });

  const H = 7.4;
  const part = createExtrudedPart(ring, null, 0.65, H, { ...mats, wallMat: pinkCreamWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.42, 0.55, trimMat));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  const roof = createHipRoof(obb.length * 0.96, obb.width * 0.96, 3.0, redTileMat);
  roof.position.set(0, H + 0.22, 0);
  const sz = obb.width * 0.5;
  const porch = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.48, 2.6), trimMat);
  porch.position.set(0, 3.8, sz + 1.2);
  const steps = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.5, 3.2), mats.plinthMat);
  steps.position.set(0, 0.25, sz + 1.5);
  const door = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.0, 0.35), darkPortalMat);
  door.position.set(0, 1.75, sz + 0.1);
  wrap.add(roof, porch, steps, door);
  for (const px of [-3.6, 3.6]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.6, 0.45), trimMat);
    col.position.set(px, 1.8, sz + 2.1);
    wrap.add(col);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: pinkCreamWall };
}

// =========================================================================
// 二、江阳路北校区旗舰建筑
// =========================================================================

// 8) 江阳路北 005新教学楼（最高危修正：全部正面构件由 -Z 180° 翻转回正南偏东 +Z 面向南门 + 裁平南雨棚脚印 + 屋顶红字 + 东北 3F 翼）
export function buildJybNewTeachingComplex(bGroup, ring, obb, mats, darkPortalMat) {
  const whiteWallMat = cloneFacadeMat(mats.wallMat, '#f4f6f4', { cellWidth: 2.4, coolRatio: 0.36 });
  const bandMat = new THREE.MeshStandardMaterial({ color: '#7f7868', roughness: 0.78 });
  const mintGlassMat = makeGlassMat('#529289', '#1d403b');
  const whiteTrimMat = new THREE.MeshStandardMaterial({ color: '#f4f5f2', roughness: 0.62 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#8f98a0', roughness: 0.35, metalness: 0.65 });
  const bannerMat = new THREE.MeshStandardMaterial({ color: '#b53932', roughness: 0.70 });

  // 裁剪 GIS 轮廓中位于局部 +Z 南门雨棚外凸段（lz > +8.0 且 |lx| < 7.0）拉平至 lz=+7.8，避免将 1F 雨棚误挤成 5 层实体墙
  const cosA = Math.cos(-obb.angle);
  const sinA = Math.sin(-obb.angle);
  const cosB = Math.cos(obb.angle);
  const sinB = Math.sin(obb.angle);
  const trimmedRing = ring.map(([x, z]) => {
    const dx = x - obb.cx;
    const dz = z - obb.cz;
    const lx = dx * cosA - dz * sinA;
    const lz = dx * sinA + dz * cosA;
    const clampedLz = (Math.abs(lx) < 7.5 && lz > 7.9) ? 7.8 : lz;
    return [obb.cx + lx * cosB - clampedLz * sinB, obb.cz + lx * sinB + clampedLz * cosB];
  });

  const part = createExtrudedPart(trimmedRing, null, 0.85, 18.2, { ...mats, wallMat: whiteWallMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  const highlightMeshes = [part.bodyMesh];

  // 逐层环绕橄榄灰水平楼层腰带
  for (let fl = 1; fl <= 5; fl += 1) {
    bGroup.add(createPerimeterBand(trimmedRing, 0.85 + fl * 3.45 - 0.15, 0.42, 0.44, bandMat));
  }

  // 【核心修正】面向正南偏东 (+Z，正对南门主轴！rotation.y = -obb.angle = +11.4°)
  const frontGroup = new THREE.Group();
  frontGroup.position.set(obb.cx, 0, obb.cz);
  frontGroup.rotation.y = -obb.angle;
  bGroup.add(frontGroup);

  const frontZ = 7.8; // 实测南主墙前沿

  // 中央抬高 6 层顶体量（高至 21.8m）
  const centerTop = new THREE.Mesh(new THREE.BoxGeometry(31.5, 4.0, 15.2), whiteTrimMat);
  centerTop.position.set(0, 20.0, 0.6);
  centerTop.castShadow = true;
  frontGroup.add(centerTop);
  highlightMeshes.push(centerTop);

  // 凌空水平钢结构屋顶挑梁 + 后退 1.9m 的银灰金属刀片塔尖（绝不穿插前方红色校名大字）+ 红色立体屋顶校名大字
  const portalBeam = new THREE.Mesh(new THREE.BoxGeometry(36.0, 0.72, 1.3), whiteTrimMat);
  portalBeam.position.set(0, 24.2, frontZ - 0.2);
  portalBeam.castShadow = true;
  frontGroup.add(portalBeam);
  for (const bx of [-14.8, -5.6, 5.6, 14.8]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.5, 0.55), whiteTrimMat);
    post.position.set(bx, 22.9, frontZ - 0.2);
    frontGroup.add(post);
  }
  const spireLower = new THREE.Mesh(new THREE.BoxGeometry(2.8, 6.2, 0.9), steelMat);
  spireLower.position.set(0, 25.0, frontZ - 2.1);
  spireLower.castShadow = true;
  const spireUpper = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.4, 0.7), steelMat);
  spireUpper.position.set(0, 28.4, frontZ - 2.1);
  const roofSign = createSignMesh('扬 州 大 学', 'transparent_red', 16.5, 3.2, { transparent: true });
  roofSign.position.set(0, 25.95, frontZ + 0.55);
  frontGroup.add(spireLower, spireUpper, roofSign);

  // 正南 1–2F 白色平顶凸出大门廊（4 根褐灰方柱 + 3 道水平金属百叶 + 正红校训横幅 + 宽石台阶）
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(13.4, 1.45, 4.6), whiteTrimMat);
  canopy.position.set(0, 5.6, frontZ + 2.3);
  canopy.castShadow = true;
  const banner = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.78, 0.14), bannerMat);
  banner.position.set(0, 5.6, frontZ + 4.66);
  const steps = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.55, 5.4), bandMat);
  steps.position.set(0, 0.28, frontZ + 2.7);
  steps.receiveShadow = true;
  frontGroup.add(canopy, banner, steps);
  for (let l = 0; l < 3; l += 1) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.16, 0.65), steelMat);
    fin.position.set(0, 6.8 + l * 0.42, frontZ + 4.2);
    frontGroup.add(fin);
  }
  for (const px of [-5.4, -2.0, 2.0, 5.4]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.62, 5.1, 0.62), bandMat);
    col.position.set(px, 2.6, frontZ + 4.0);
    col.castShadow = true;
    frontGroup.add(col);
  }
  const entryDoor = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.8, 0.4), darkPortalMat);
  entryDoor.position.set(0, 2.1, frontZ + 0.12);
  frontGroup.add(entryDoor);

  // 正南 3–4F 薄荷绿幕墙 + 两侧通高 6F 薄荷绿竖向反光玻璃带
  const centerGlass = new THREE.Mesh(new THREE.BoxGeometry(7.8, 7.6, 0.45), mintGlassMat);
  centerGlass.position.set(0, 12.2, frontZ + 0.22);
  frontGroup.add(centerGlass);
  for (const gx of [-15.2, 15.2]) {
    const vGlass = new THREE.Mesh(new THREE.BoxGeometry(2.6, 22.0, 0.55), mintGlassMat);
    vGlass.position.set(gx, 11.4, frontZ + 0.3);
    frontGroup.add(vGlass);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: whiteWallMat };
}

// 9) 江阳路北 016留学生教学楼（彻底还原：50 年代 2F 青砖深灰瓦 U 形历史楼 + 南 2F 外廊 + 双卡其抹灰拱门塔楼与金色五角星浮雕！）
export function buildJybIntlTeaching016(bGroup, ring, obb, mats, darkPortalMat, roofPbr, stoneBump) {
  const blueBrickMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#737877'),
    bumpMap: stoneBump,
    bumpScale: 0.08,
    roughness: 0.90,
  }), 2.0, 0.72);
  const darkTileMat = makeRoofMat(roofPbr, '#4a5058');
  const khakiStuccoMat = new THREE.MeshStandardMaterial({ color: '#c4b18e', roughness: 0.84 });
  const railBrownMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.82 });
  const goldStarMat = new THREE.MeshStandardMaterial({ color: '#e6be4c', roughness: 0.3, metalness: 0.65 });
  const grayTrimMat = new THREE.MeshStandardMaterial({ color: '#c9ccc9', roughness: 0.78 });

  const H = 7.6;
  const part = createExtrudedPart(ring, null, 0.65, H, { ...mats, wallMat: blueBrickMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.38, 0.55, grayTrimMat));
  const highlightMeshes = [part.bodyMesh];

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle; // 对齐 -12.0°
  bGroup.add(wrap);

  // U 形青灰瓦双坡主屋顶 + 左右南伸两翼四坡顶（严格按 obb.width 适配，绝不超界悬空）
  const bw = Math.max(9.5, obb.width);
  const mainRoof = createGableRoof(obb.length * 0.94, bw * 0.62, 2.5, darkTileMat, blueBrickMat);
  mainRoof.position.set(0, H + 0.12, -bw * 0.17);
  wrap.add(mainRoof);
  for (const side of [-1, 1]) {
    const wRoof = createHipRoof(11.0, bw * 0.48, 2.1, darkTileMat);
    wRoof.position.set(side * (obb.length * 0.38), H + 0.12, bw * 0.24);
    wrap.add(wRoof);
  }

  // 南立面中段 2F 通长外挑浅灰楼板与深褐木栏杆外廊
  const verandaSlab = new THREE.Mesh(new THREE.BoxGeometry(23.0, 0.28, 1.8), grayTrimMat);
  verandaSlab.position.set(0, 3.85, bw * 0.16);
  const verandaRail = new THREE.Mesh(new THREE.BoxGeometry(22.6, 0.95, 0.18), railBrownMat);
  verandaRail.position.set(0, 4.45, bw * 0.16 + 0.8);
  wrap.add(verandaSlab, verandaRail);

  // 双对称标志性暖卡其黄抹灰方形门楼塔（底层木门 + 二层半圆拱窗洞 + 顶部金色五角星浮雕！）
  for (const side of [-1, 1]) {
    const tx = side * 12.4;
    const tz = bw * 0.24;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(5.6, 8.9, 5.2), khakiStuccoMat);
    tower.position.set(tx, 4.45, tz);
    tower.castShadow = true;
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.45, 5.6), grayTrimMat);
    cornice.position.set(tx, 8.95, tz);
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.9, 0.35), railBrownMat);
    door.position.set(tx, 1.55, tz + 2.55);
    const archRect = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 0.35), darkPortalMat);
    archRect.position.set(tx, 5.1, tz + 2.55);
    const archTop = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.38, 12, 1, false, 0, Math.PI), darkPortalMat);
    archTop.rotation.z = Math.PI / 2;
    archTop.rotation.y = Math.PI / 2;
    archTop.position.set(tx, 5.85, tz + 2.55);
    // 女儿墙正中金色立体五角星徽饰
    const star = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.22, 5), goldStarMat);
    star.rotation.x = Math.PI / 2;
    star.position.set(tx, 7.9, tz + 2.66);
    wrap.add(tower, cornice, door, archRect, archTop, star);
    highlightMeshes.push(tower);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes };
}

// 10) 江阳路北 017图书馆（北 4F 13.5m + 南 2F 7.8m 跌落淡米白现代楼 + 南立面 2F 竖向梭形混凝土遮阳肋）
export function buildJybLibrary017(bGroup, obb, mats, darkPortalMat, stoneBump) {
  const creamWall = cloneFacadeMat(mats.wallMat, '#e8e6dc', { cellWidth: 2.0, coolRatio: 0.32 });
  const grayPierMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#a2a6a8'),
    bumpMap: stoneBump,
    bumpScale: 0.05,
    roughness: 0.78,
  }), 2.0, 0.72);
  const trimWhite = new THREE.MeshStandardMaterial({ color: '#f0efe7', roughness: 0.70 });

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle; // 对齐 -11.6°
  bGroup.add(wrap);

  const highlightMeshes = [];
  // 北侧 4F 主体（13.5m）+ 大薄片挑檐；南侧 (+Z) 2F 低矮阅览翼（7.8m）
  const northMain = addUvBox(wrap, 0, -2.5, obb.length, obb.width * 0.58, 0, 13.5, creamWall, mats.roofCapMat, grayPierMat, highlightMeshes);
  const southLow = addUvBox(wrap, 0, 3.8, obb.length, obb.width * 0.44, 0, 7.8, creamWall, mats.roofCapMat, grayPierMat, highlightMeshes);
  const topEave = new THREE.Mesh(new THREE.BoxGeometry(obb.length + 1.8, 0.36, obb.width * 0.62 + 1.4), trimWhite);
  topEave.position.set(0, 13.65, -2.5);
  topEave.castShadow = true;
  const lowEave = new THREE.Mesh(new THREE.BoxGeometry(obb.length + 1.4, 0.34, obb.width * 0.48 + 1.0), trimWhite);
  lowEave.position.set(0, 7.95, 3.8);
  wrap.add(topEave, lowEave);

  // 转角竖向浅灰花岗岩粗方柱 + 南立面 2F 标志性竖向混凝土遮阳肋（brise-soleil）
  const southZ = obb.width * 0.5 + 0.1;
  for (const sx of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.05, 7.8, 1.05), grayPierMat);
    col.position.set(sx * (obb.length * 0.5 - 0.5), 3.9, southZ - 0.4);
    wrap.add(col);
  }
  for (let fx = -obb.length * 0.40; fx <= obb.length * 0.40; fx += 1.45) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.4, 0.85), trimWhite);
    fin.position.set(fx, 5.7, southZ + 0.25);
    fin.castShadow = true;
    wrap.add(fin);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.0, 0.35), darkPortalMat);
  door.position.set(0, 1.7, southZ);
  wrap.add(door);

  return { bodyMesh: northMain, highlightMeshes, extraWallMat: creamWall };
}

// 11) 江阳路北 019医学院综合楼（7F 暖米黄马赛克水平挑带 + 旋转正南 +Z 四柱大门廊 + 屋顶 12m 银灰钢格构通信铁塔）
export function buildJybMedicalComplex019(bGroup, ring, obb, mats, darkPortalMat) {
  const beigeWall = cloneFacadeMat(mats.wallMat, '#cdc5a6', { cellWidth: 2.2, coolRatio: 0.28 });
  const bandMat = new THREE.MeshStandardMaterial({ color: '#d8d0b4', roughness: 0.78 });
  const brownPierMat = new THREE.MeshStandardMaterial({ color: '#7a6c5d', roughness: 0.82 });
  const towerSteelMat = new THREE.MeshStandardMaterial({ color: '#bfc6cc', roughness: 0.35, metalness: 0.72 });

  const H = 25.2;
  const part = createExtrudedPart(ring, null, 0.85, H, { ...mats, wallMat: beigeWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  for (let fl = 1; fl <= 6; fl += 1) {
    bGroup.add(createPerimeterBand(ring, fl * 3.6, 0.36, 0.52, bandMat));
  }
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.85, 0.55, bandMat));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle; // 对齐 -13.9°
  bGroup.add(wrap);

  // 正南 (+Z) 1F 4 柱平顶大门廊 + 宽石台阶
  const sz = obb.width * 0.5 - 1.2;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.85, 4.4), bandMat);
  canopy.position.set(6.0, 4.6, sz + 2.0);
  canopy.castShadow = true;
  const steps = new THREE.Mesh(new THREE.BoxGeometry(17.4, 0.55, 5.2), brownPierMat);
  steps.position.set(6.0, 0.28, sz + 2.4);
  const door = new THREE.Mesh(new THREE.BoxGeometry(10.2, 3.4, 0.4), darkPortalMat);
  door.position.set(6.0, 1.9, sz + 0.1);
  wrap.add(canopy, steps, door);
  for (const px of [-6.8, -2.4, 2.4, 6.8]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.78, 4.4, 0.78), brownPierMat);
    col.position.set(6.0 + px, 2.2, sz + 3.6);
    col.castShadow = true;
    wrap.add(col);
  }

  // 屋顶中偏西标志性 12m 高银灰钢格构通信铁塔
  const towerGrp = new THREE.Group();
  towerGrp.position.set(-10.0, H, 0);
  for (const [tx, tz] of [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 12.0, 6), towerSteelMat);
    leg.position.set(tx * 0.55, 6.0, tz * 0.55);
    leg.rotation.z = tx > 0 ? 0.08 : -0.08;
    leg.rotation.x = tz > 0 ? -0.08 : 0.08;
    towerGrp.add(leg);
  }
  for (let ly = 2.4; ly <= 10.8; ly += 2.6) {
    const s = 2.1 * (1 - ly / 16);
    const ringBar = new THREE.Mesh(new THREE.BoxGeometry(s, 0.14, s), towerSteelMat);
    ringBar.position.y = ly;
    towerGrp.add(ringBar);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 3.2, 6), towerSteelMat);
  mast.position.y = 13.4;
  towerGrp.add(mast);
  wrap.add(towerGrp);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: beigeWall };
}

// 12) 江阳路北 006办公楼（高度修正为实景 3F 10.8m + 淡米白配灰角柱 + 正西 -X 面向喷泉广场平顶玻璃门廊）
export function buildJybOffice006(bGroup, ring, obb, mats, darkPortalMat) {
  const creamWall = cloneFacadeMat(mats.wallMat, '#eae8df', { cellWidth: 2.2, coolRatio: 0.35 });
  const grayTrim = new THREE.MeshStandardMaterial({ color: '#b4b8ba', roughness: 0.76 });

  const H = 10.8;
  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: creamWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.08, 0.55, 0.78, grayTrim));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 正西 (-X) 面向喷泉广场的 1 层灰白平顶玻璃入口门廊
  const wx = -obb.length * 0.5;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.55, 10.6), grayTrim);
  canopy.position.set(wx - 1.8, 4.1, 0);
  canopy.castShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.2, 6.8), darkPortalMat);
  door.position.set(wx - 0.12, 1.8, 0);
  const steps = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.45, 11.4), mats.plinthMat);
  steps.position.set(wx - 2.1, 0.22, 0);
  wrap.add(canopy, door, steps);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: creamWall };
}

// 13) 江阳路北 038食堂（2F 大层高白色马赛克悬挑餐厅 + 正南内凹入口 + 橙紫招牌 + 左侧双圆舷窗，消除脱体雨棚）
export function buildJybCanteen038(bGroup, ring, obb, mats, darkPortalMat) {
  const whiteTileWall = cloneFacadeMat(mats.wallMat, '#eef0ee', { cellWidth: 2.2, coolRatio: 0.4 });
  const trimWhite = new THREE.MeshStandardMaterial({ color: '#f2f3f1', roughness: 0.68 });
  const bannerMat = new THREE.MeshStandardMaterial({ color: '#c45b48', roughness: 0.65 });

  const H = 10.2;
  const part = createExtrudedPart(ring, null, 0.55, H, { ...mats, wallMat: whiteTileWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.72, 0.48, trimWhite));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle; // 对齐 -14.9°
  bGroup.add(wrap);

  const sz = obb.width * 0.5;
  // 南面 2F 整体外挑檐板 + 橙紫招牌 + 1F 内凹门洞 + 左侧两枚标志性圆形舷窗
  const overhang = new THREE.Mesh(new THREE.BoxGeometry(obb.length * 0.72, 1.2, 2.2), trimWhite);
  overhang.position.set(0, 5.2, sz + 0.9);
  overhang.castShadow = true;
  const banner = new THREE.Mesh(new THREE.BoxGeometry(22.0, 1.05, 0.18), bannerMat);
  banner.position.set(2.0, 5.2, sz + 2.08);
  const door = new THREE.Mesh(new THREE.BoxGeometry(12.0, 3.4, 0.45), darkPortalMat);
  door.position.set(2.0, 1.8, sz - 0.08);
  wrap.add(overhang, banner, door);
  for (const py of [3.0, 7.2]) {
    const porthole = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.35, 16), darkPortalMat);
    porthole.rotation.x = Math.PI / 2;
    porthole.position.set(-obb.length * 0.34, py, sz + 0.08);
    wrap.add(porthole);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteTileWall };
}

// =========================================================================
// 三、江阳路南校区旗舰建筑
// =========================================================================

// 14) 江阳路南 004老教学楼（裁平 2–3F 南门廊实墙 + 居中 lx=-2.35 四根枣红方柱门廊 + 7 段精准落位双坡深灰板岩瓦大屋顶！）
export function buildJynOldTeachingComplex(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const pearlWallMat = cloneFacadeMat(mats.wallMat, '#eceee9', { cellWidth: 2.4, coolRatio: 0.22 });
  const charcoalTileMat = makeRoofMat(roofPbr, '#4e555e');
  const burgundyBrickMat = new THREE.MeshStandardMaterial({ color: '#6e2f2c', roughness: 0.82 });
  const whiteEaveMat = new THREE.MeshStandardMaterial({ color: '#f4f5f2', roughness: 0.68 });

  // 裁平南缘门廊凸起（lx ∈ [-10.5, +6.0] && lz > 6.6 -> 压平至 lz = 6.5），彻底解除 3F 实心墙吞没门廊问题！
  const cosA = Math.cos(-obb.angle);
  const sinA = Math.sin(-obb.angle);
  const cosB = Math.cos(obb.angle);
  const sinB = Math.sin(obb.angle);
  const trimmedRing = ring.map(([x, z]) => {
    const dx = x - obb.cx;
    const dz = z - obb.cz;
    const lx = dx * cosA - dz * sinA;
    const lz = dx * sinA + dz * cosA;
    const clampedLz = (lx >= -10.5 && lx <= 6.2 && lz > 6.6) ? 6.5 : lz;
    return [obb.cx + lx * cosB - clampedLz * sinB, obb.cz + lx * sinB + clampedLz * cosB];
  });

  const H = 11.2;
  const part = createExtrudedPart(trimmedRing, null, 1.15, H, { ...mats, wallMat: pearlWallMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(trimmedRing, H - 0.25, 0.52, 0.68, whiteEaveMat));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle; // 对齐 -6.1°
  bGroup.add(wrap);

  // 【核心修正】按实测局部坐标拆分为 7 段深青灰瓦双坡人字屋顶（彻底消除旧版翼顶外偏 13.1m 悬空！）
  // ① 中央东西向主楼屋顶（lx∈[-44,+44], lz∈[-5.6,+6.5]）
  const mainRoof = createGableRoof(90.0, 12.6, 3.6, charcoalTileMat, whiteEaveMat);
  mainRoof.position.set(0, H + 0.12, 0.45);
  wrap.add(mainRoof);

  // ② 西/东两条南北向长翼双坡顶（严格居中于 lx = ±50.3，不再外偏至 ±63.4！）
  for (const [wx, wz] of [[-50.3, 2.5], [50.3, -2.5]]) {
    const nsRoof = createGableRoof(52.0, 13.4, 3.4, charcoalTileMat, whiteEaveMat);
    nsRoof.rotation.y = Math.PI / 2;
    nsRoof.position.set(wx, H + 0.12, wz);
    wrap.add(nsRoof);
  }
  // ③ 四座东西端外凸短翼人字山墙双坡顶（西端南/北、东端南/北）
  for (const [ex, ez] of [[-65.0, -19.5], [-65.0, 23.8], [65.0, -23.8], [65.0, 19.5]]) {
    const endRoof = createGableRoof(20.0, 11.8, 3.1, charcoalTileMat, whiteEaveMat);
    endRoof.position.set(ex, H + 0.12, ez);
    wrap.add(endRoof);
  }

  // 正南 (+Z) 1F 礼仪大门廊（精准居中于 lx=-2.35，紧贴 lz=+6.5 主墙前凸至 +10.4）
  const portX = -2.35;
  const portZ = 8.45;
  const portRoofSlab = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.72, 4.4), whiteEaveMat);
  portRoofSlab.position.set(portX, 4.35, portZ);
  portRoofSlab.castShadow = true;
  const portTileHood = createHipRoof(15.6, 4.8, 1.15, charcoalTileMat);
  portTileHood.position.set(portX, 4.7, portZ);
  const portBackWall = new THREE.Mesh(new THREE.BoxGeometry(12.2, 4.0, 0.5), burgundyBrickMat);
  portBackWall.position.set(portX, 2.1, 6.65);
  const portDoor = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.2, 0.35), darkPortalMat);
  portDoor.position.set(portX, 1.85, 6.95);
  const steps = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.6, 5.4), mats.plinthMat);
  steps.position.set(portX, 0.3, portZ + 0.6);
  steps.receiveShadow = true;
  wrap.add(portRoofSlab, portTileHood, portBackWall, portDoor, steps);
  for (const px of [-6.0, -2.1, 2.1, 6.0]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.88, 4.1, 0.88), burgundyBrickMat);
    col.position.set(portX + px, 2.05, portZ + 1.8);
    col.castShadow = true;
    wrap.add(col);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: pearlWallMat };
}

// 15) 江阳路南 013原图书馆（东侧 4F 14.4m 纯白现代书库含西竖窗与正南深遮阳蛋格廊 + 西侧 1F 4.2m 枣红马赛克压顶矮裙房与西向入口）
export function buildJynOldLibrary013(bGroup, obb, mats, darkPortalMat, stoneBump) {
  const pureWhiteWall = cloneFacadeMat(mats.wallMat, '#f2f3ef', { cellWidth: 2.2, coolRatio: 0.35 });
  const pureWhiteSolid = new THREE.MeshStandardMaterial({ color: '#f2f3ef', roughness: 0.72 });
  const burgundyMosaicMat = new THREE.MeshStandardMaterial({ color: '#7d2c28', roughness: 0.74 });
  const grayPlinthMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#8a8e92'),
    bumpMap: stoneBump,
    bumpScale: 0.05,
    roughness: 0.86,
  }), 1.4, 0.72);

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle; // 对齐 -8.6°
  bGroup.add(wrap);

  const highlightMeshes = [];
  // ① 东侧 4F 主体书库（lx∈[-3, +31], lz∈[-9, +12], 34×21m, 高 14.4m）
  const mainStack = addUvBox(wrap, 14.0, 1.5, 34.0, 21.0, 0, 14.4, pureWhiteWall, mats.roofCapMat, grayPlinthMat, highlightMeshes);
  // 西山墙纯白大实墙（遮西晒）仅在 3–4F 开 2 排 × 4 条窄竖条窗
  const blankWest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 13.8, 21.1), pureWhiteSolid);
  blankWest.position.set(-3.12, 7.2, 1.5);
  wrap.add(blankWest);
  for (const wy of [8.8, 12.2]) {
    for (let wi = -1.5; wi <= 1.5; wi += 1) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 0.65), darkPortalMat);
      slit.position.set(-3.2, wy, 1.5 + wi * 2.8);
      wrap.add(slit);
    }
  }
  // 正南 (+Z) 2–4F 标志性深挑白色混凝土蛋格遮阳方格廊（brise-soleil grid）
  for (const fy of [4.2, 7.6, 11.0, 14.2]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(34.4, 0.28, 1.6), pureWhiteSolid);
    slab.position.set(14.0, fy, 12.6);
    slab.castShadow = true;
    wrap.add(slab);
  }
  for (let gx = -1.5; gx <= 29.5; gx += 3.8) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 10.2, 1.5), pureWhiteSolid);
    fin.position.set(gx, 9.2, 12.55);
    wrap.add(fin);
  }

  // ② 西侧及西北环绕 1F 矮裙房（lx∈[-31, -3], lz∈[-18, +18], 高 4.2m）+ 顶缘一整圈深枣红马赛克压顶带 + 西向内凹灰柱门廊
  const lowWing = addUvBox(wrap, -17.0, 0, 28.0, 35.0, 0, 4.2, pureWhiteSolid, mats.roofCapMat, grayPlinthMat, highlightMeshes);
  const redBand = new THREE.Mesh(new THREE.BoxGeometry(28.6, 0.78, 35.6), burgundyMosaicMat);
  redBand.position.set(-17.0, 4.2, 0);
  redBand.castShadow = true;
  wrap.add(redBand);
  // 正西 (-X) 内凹灰柱入口门厅
  const westDoor = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.1, 8.6), darkPortalMat);
  westDoor.position.set(-31.05, 1.75, 4.0);
  wrap.add(westDoor);
  for (const cz of [-0.5, 8.5]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.8, 0.65), grayPlinthMat);
    col.position.set(-31.8, 1.9, cz);
    wrap.add(col);
  }

  return { bodyMesh: mainStack, highlightMeshes, extraWallMat: pureWhiteWall };
}

// 16) 江阳路南 018工程馆（4F 纯白 L 形现代楼 + 西南角 5F 镂空方框塔楼、西立面竖书“工 程 馆” + 薄荷绿玻璃幕墙与屋顶白混凝土挑梁格栅）
export function buildJynEngineeringHall018(bGroup, ring, obb, mats, darkPortalMat) {
  const pureWhiteWall = cloneFacadeMat(mats.wallMat, '#f2f3f0', { cellWidth: 2.2, coolRatio: 0.4 });
  const trimWhite = new THREE.MeshStandardMaterial({ color: '#f5f6f3', roughness: 0.66 });
  const mintGlassMat = makeGlassMat('#4e9086', '#1c3e39');

  const H = 14.4;
  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: pureWhiteWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.52, 1.15, trimWhite)); // 宽大外挑薄板平屋檐
  const highlightMeshes = [part.bodyMesh];

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 西南外转角标志性 5F 白色方形楼梯塔（高 18.8m，顶部贯通镂空大方框冠 + 薄荷绿竖窗带 + 西面竖排书法“工 程 馆”）
  const tx = -23.0;
  const tz = 15.0;
  const towerBody = new THREE.Mesh(new THREE.BoxGeometry(8.8, 15.2, 8.8), trimWhite);
  towerBody.position.set(tx, 7.6, tz);
  towerBody.castShadow = true;
  // 顶部贯通镂空大方框冠（15.2 -> 19.0m）
  const crownTop = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.95, 9.2), trimWhite);
  crownTop.position.set(tx, 18.8, tz);
  crownTop.castShadow = true;
  wrap.add(towerBody, crownTop);
  highlightMeshes.push(towerBody);
  for (const sx of [-3.9, 3.9]) {
    for (const sz of [-3.9, 3.9]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.8, 0.95), trimWhite);
      post.position.set(tx + sx, 16.8, tz + sz);
      wrap.add(post);
    }
  }
  const towerSlit = new THREE.Mesh(new THREE.BoxGeometry(0.4, 14.2, 1.4), mintGlassMat);
  towerSlit.position.set(tx - 4.46, 7.8, tz + 2.2);
  const vSign = createSignMesh('工程馆', 'transparent_dark_vert', 2.4, 7.2, { transparent: true });
  vSign.rotation.y = -Math.PI / 2;
  vSign.position.set(tx - 4.52, 9.4, tz - 1.2);
  wrap.add(towerSlit, vSign);

  // 西翼北侧（面西 -X）：3–4F 薄荷绿幕墙 + 顶层露空白混凝土挑梁格栅（pergola）+ 1F 内凹深玻璃主入口
  const westGlass = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7.2, 14.5), mintGlassMat);
  westGlass.position.set(tx - 4.5, 10.6, -2.5);
  const westEntry = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.8, 9.2), darkPortalMat);
  westEntry.position.set(tx - 4.4, 2.0, -2.5);
  wrap.add(westGlass, westEntry);
  for (let pz = -12; pz <= 8; pz += 3.2) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.45, 0.45), trimWhite);
    beam.position.set(tx - 5.2, 14.8, pz);
    wrap.add(beam);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: pureWhiteWall };
}

// 17) 江阳路南 025教学楼（修正至实景 6F 21.6m 珍珠白南主楼 + 双通高深炭灰竖带 + 正南 +Z 2F 双粗白圆柱通高门洞）
export function buildJynTeaching025(bGroup, ring, obb, mats, darkPortalMat) {
  const pearlWall = cloneFacadeMat(mats.wallMat, '#eff1ec', { cellWidth: 2.3, coolRatio: 0.35 });
  const charcoalBandMat = new THREE.MeshStandardMaterial({ color: '#464b52', roughness: 0.78 });
  const whiteTrim = new THREE.MeshStandardMaterial({ color: '#f4f5f1', roughness: 0.68 });

  const H = 21.6;
  const part = createExtrudedPart(ring, null, 0.85, H, { ...mats, wallMat: pearlWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.85, 0.55, whiteTrim));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle; // 对齐 -9.7°
  bGroup.add(wrap);

  const sz = 16.8; // 实测南缘 59m 长直立面
  // 左右对称两条通高深炭灰竖向色带
  for (const bx of [-16.5, 16.5]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(4.4, H - 0.8, 0.38), charcoalBandMat);
    band.position.set(bx, H * 0.5 + 0.3, sz + 0.12);
    wrap.add(band);
  }
  // 正南中轴 2 层通高内凹门厅 + 两根粗壮白色圆柱
  const recess = new THREE.Mesh(new THREE.BoxGeometry(12.2, 6.8, 0.5), darkPortalMat);
  recess.position.set(0, 3.6, sz + 0.08);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.9, 2.2), whiteTrim);
  lintel.position.set(0, 7.2, sz + 0.8);
  lintel.castShadow = true;
  wrap.add(recess, lintel);
  for (const cx of [-3.6, 3.6]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 7.0, 14), whiteTrim);
    col.position.set(cx, 3.5, sz + 1.3);
    col.castShadow = true;
    wrap.add(col);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: pearlWall };
}

// 18) 江阳路南 020原体育馆（移除假穹顶与红砖棚：2F 蓝顶低坡金属双坡老馆朝东 +X + 南侧 1F 平顶白色活动附房）
export function buildJynOldGym020(bGroup, obb, mats, darkPortalMat, roofPbr) {
  const blueMetalMat = makeRoofMat(roofPbr, '#3a74b8');
  const whiteWall = cloneFacadeMat(mats.wallMat, '#e9ebe6', { cellWidth: 2.2, coolRatio: 0.32 });
  const trimWhite = new THREE.MeshStandardMaterial({ color: '#eff0ec', roughness: 0.72 });
  const grayTrim = new THREE.MeshStandardMaterial({ color: '#7a8086', roughness: 0.82 });

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle; // 对齐 -6.1°
  bGroup.add(wrap);

  const highlightMeshes = [];
  // 主馆（2F 8.2m + 低坡蓝色双坡金属屋顶）
  const mainHall = addUvBox(wrap, -2.0, -2.5, 36.0, 22.0, 0, 8.2, whiteWall, mats.roofCapMat, grayTrim, highlightMeshes);
  const blueRoof = createGableRoof(36.8, 22.8, 2.8, blueMetalMat, trimWhite);
  blueRoof.position.set(-2.0, 8.25, -2.5);
  wrap.add(blueRoof);
  // 东侧 (+X) 小门厅
  const eastVest = new THREE.Mesh(new THREE.BoxGeometry(3.8, 4.2, 14.0), trimWhite);
  eastVest.position.set(17.8, 2.1, -2.5);
  eastVest.castShadow = true;
  const eastDoor = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.0, 6.2), darkPortalMat);
  eastDoor.position.set(19.75, 1.65, -2.5);
  wrap.add(eastVest, eastDoor);

  // 南侧 (+Z) 1F 3.8m 平顶白墙附房
  const southAnnex = addUvBox(wrap, -2.0, 12.0, 32.0, 6.8, 0, 3.8, whiteWall, mats.roofCapMat, grayTrim, highlightMeshes);
  const annexCanopy = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.28, 1.8), trimWhite);
  annexCanopy.position.set(0, 3.2, 16.0);
  wrap.add(annexCanopy);

  return { bodyMesh: mainHall, highlightMeshes, extraWallMat: whiteWall };
}

// 19) 江阳路南 036食堂（核心修正：取消正南脱墙 4.1m 错向雨棚，在旋转贴合的正东 +X 立面构建 1F 双玻璃门厅、马赛克挑檐与红栏杆 2F 室外大台阶）
export function buildJynCanteen036(bGroup, ring, obb, mats, darkPortalMat) {
  const mosaicWhiteWall = cloneFacadeMat(mats.wallMat, '#eaedea', { cellWidth: 2.2, coolRatio: 0.42 });
  const grayBandMat = new THREE.MeshStandardMaterial({ color: '#9ea4aa', roughness: 0.78 });
  const redRailMat = new THREE.MeshStandardMaterial({ color: '#c43a32', roughness: 0.72 });
  const trimWhite = new THREE.MeshStandardMaterial({ color: '#f2f3f1', roughness: 0.70 });

  const H = 10.8;
  const part = createExtrudedPart(ring, null, 0.55, H, { ...mats, wallMat: mosaicWhiteWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 3.8, 0.52, 0.45, grayBandMat));
  bGroup.add(createPerimeterBand(ring, 7.4, 0.52, 0.45, grayBandMat));
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.78, 0.48, trimWhite));

  // 对齐真实东墙走向（东缘 (-261.7,79.3)->(-250.1,131.9)，外法线 (+0.98, -0.20)，rotY ≈ Math.atan2(0.98, -0.20)）
  const eastWrap = new THREE.Group();
  eastWrap.position.set(-255.9, 0, 105.6);
  eastWrap.rotation.y = Math.atan2(11.6, 52.6); // 使局部 +X 精确垂直东墙朝外、局部 +Z 沿东墙向南
  bGroup.add(eastWrap);

  // 东立面 1F 内凹双开大玻璃门厅 + 外挑水平马赛克雨棚檐板
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.65, 16.5), trimWhite);
  canopy.position.set(1.6, 4.1, -2.0);
  canopy.castShadow = true;
  const entryGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.4, 11.4), darkPortalMat);
  entryGlass.position.set(0.1, 1.85, -2.0);
  const steps = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.4, 17.5), grayBandMat);
  steps.position.set(1.9, 0.2, -2.0);
  eastWrap.add(canopy, entryGlass, steps);

  // 入口南侧贴墙向上至 2F 的室外混凝土大台阶 + 标志性红栏杆
  for (let si = 0; si < 7; si += 1) {
    const sh = 0.5 + si * 0.48;
    const sz = 14.0 - si * 1.15;
    const st = new THREE.Mesh(new THREE.BoxGeometry(2.6, sh, 1.2), grayBandMat);
    st.position.set(1.4, sh * 0.5, sz);
    st.castShadow = true;
    eastWrap.add(st);
  }
  const redRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 9.2), redRailMat);
  redRail.position.set(2.65, 2.7, 10.6);
  redRail.rotation.x = -0.38;
  eastWrap.add(redRail);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: mosaicWhiteWall };
}

// 19) 文汇路 017田园餐厅（对照文汇路官方 2.5D 仿真三维底图、34_音乐楼_360.jpg 与实测 10 顶点 C/L 形轮廓精雕）
// - 2–3 层阶梯式平屋顶餐饮综合楼（主翼 H=8.2m + 西北翼局部抬升至 3F 10.6m，钢蓝灰平屋顶配清晰白色女儿墙压顶）；
// - 冷调浅灰白框架立面 + 白色层间水平窗台腰线与立柱 + 东向内合院绿化庭院采光长窗；
// - 西南凸出角块正南（+Z 朝生科礼堂南横道）：2.5D 底图标志性浅砖红/粉陶红单层微坡大门廊雨篷 + 6 根白色方柱 + 宽大花岗岩台阶 + 招牌“田园餐厅”（招牌样式估算）。
export function buildWenhuiluTianyuanCanteen(bGroup, ring, obb, mats, darkPortalMat) {
  const stuccoWhiteWall = cloneFacadeMat(mats.wallMat, '#dce1e4', { cellWidth: 2.3, coolRatio: 0.45 });
  const roofSteelBlueMat = new THREE.MeshStandardMaterial({ color: '#8b97a8', roughness: 0.84, metalness: 0.08 });
  const parapetWhiteMat = new THREE.MeshStandardMaterial({ color: '#e3e7ec', roughness: 0.72 });
  const terracottaPorchMat = new THREE.MeshStandardMaterial({ color: '#ba7072', roughness: 0.78, metalness: 0.05 });
  const warmTimberMat = new THREE.MeshStandardMaterial({ color: '#7a543c', roughness: 0.80 });
  const stepStoneMat = new THREE.MeshStandardMaterial({ color: '#c4c8cc', roughness: 0.82 });
  const diningGlassMat = makeGlassMat('#5a7d8f', '#1c2d36');

  // 主体 2 层（8.2m，严格贴合真实 10 顶点轮廓）
  const H = 8.2;
  const part = createExtrudedPart(ring, null, 0.65, H, { ...mats, wallMat: stuccoWhiteWall, roofCapMat: roofSteelBlueMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 4.15, 0.34, 0.30, parapetWhiteMat));
  bGroup.add(createPerimeterBand(ring, H + 0.14, 0.76, 0.44, parapetWhiteMat));
  const highlightMeshes = [part.bodyMesh];

  // 西北翼 3F 跌落抬升体块（严格落位西北翼轮廓 x=-112.5..-90.8, z=183.7..196.9 内，与 2.5D 底图高位亮面屋顶一致）
  const nwCrown = new THREE.Mesh(new THREE.BoxGeometry(20.6, 2.55, 12.2), stuccoWhiteWall);
  nwCrown.position.set(-101.6, H + 1.25, 190.4);
  nwCrown.castShadow = true;
  nwCrown.receiveShadow = true;
  const nwRoof = new THREE.Mesh(new THREE.BoxGeometry(20.0, 0.22, 11.6), roofSteelBlueMat);
  nwRoof.position.set(-101.6, H + 2.56, 190.4);
  const nwParapet = new THREE.Mesh(new THREE.BoxGeometry(21.1, 0.56, 12.7), parapetWhiteMat);
  nwParapet.position.set(-101.6, H + 2.66, 190.4);
  bGroup.add(nwCrown, nwRoof, nwParapet);
  highlightMeshes.push(nwCrown);

  // =========================================================================
  // 1) 西南角块正南主入口：浅砖红微坡单层门廊雨篷 + 6 白方柱 + 双玻璃入口 + “田园餐厅”横匾（招牌估算）
  // 真实西南角南墙：x=-111.98..-90.32, z=221.70，生科礼堂南横道北侧路缘石在 z≈224.85，门廊严格控制在 z<=224.25 内
  // =========================================================================
  const swCx = -101.1;
  const swSouthZ = 221.7;
  const porchW = 20.6;
  const porchD = 2.25;

  // 低坡浅砖红雨篷顶面（向南微倾，前缘配白色挑檐封边）
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(porchW, 0.30, porchD), terracottaPorchMat);
  porchRoof.position.set(swCx, 4.02, swSouthZ + porchD * 0.48);
  porchRoof.rotation.x = 0.14;
  porchRoof.castShadow = true;
  porchRoof.receiveShadow = true;
  const porchFascia = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.25, 0.36, 0.24), parapetWhiteMat);
  porchFascia.position.set(swCx, 3.82, swSouthZ + porchD - 0.04);
  porchFascia.castShadow = true;
  bGroup.add(porchRoof, porchFascia);

  // 6 根白色方柱支撑雨篷前缘
  for (let i = 0; i < 6; i += 1) {
    const px = swCx - 9.2 + i * 3.68;
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.70, 0.36), parapetWhiteMat);
    col.position.set(px, 1.96, swSouthZ + porchD - 0.28);
    col.castShadow = true;
    col.receiveShadow = true;
    bGroup.add(col);
  }
  // 宽大石材入口台阶与双开玻璃门厅（严格收于北侧路缘石 z=224.85 以内）
  const swSteps = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.6, 0.40, porchD + 0.36), stepStoneMat);
  swSteps.position.set(swCx, 0.20, swSouthZ + porchD * 0.52);
  swSteps.receiveShadow = true;
  for (const dx of [-4.6, 4.6]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.1, 0.38), darkPortalMat);
    door.position.set(swCx + dx, 1.88, swSouthZ + 0.08);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.3, 0.22), parapetWhiteMat);
    doorFrame.position.set(swCx + dx, 1.95, swSouthZ + 0.04);
    bGroup.add(doorFrame, door);
  }
  // 估算：门廊正中横匾“田 园 餐 厅”（深暖褐底金字，面向南侧主通道）
  const mainSign = createSignMesh('田 园 餐 厅', 'gold_brown_plaque', 6.4, 1.32, { transparent: false });
  mainSign.position.set(swCx, 4.68, swSouthZ + porchD - 0.04);
  bGroup.add(swSteps, mainSign);

  // =========================================================================
  // 2) 东南长翼（x=-90.3..-57.6, z=209.5..218.7）南立面水平窗带、白框柱列与次入口
  // =========================================================================
  const seMidX = -73.8;
  const seGlassBand = new THREE.Mesh(new THREE.BoxGeometry(28.0, 2.2, 0.28), diningGlassMat);
  seGlassBand.position.set(seMidX, 5.85, 218.78);
  bGroup.add(seGlassBand);
  for (let px = -87.5; px <= -60.5; px += 5.4) {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.42, H - 0.8, 0.36), parapetWhiteMat);
    pilaster.position.set(px, H * 0.5, 218.76);
    bGroup.add(pilaster);
  }
  const seCanopy = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.36, 2.2), parapetWhiteMat);
  seCanopy.position.set(seMidX, 3.85, 219.75);
  seCanopy.castShadow = true;
  const seDoor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.0, 0.34), darkPortalMat);
  seDoor.position.set(seMidX, 1.82, 218.76);
  const seStep = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.36, 2.4), stepStoneMat);
  seStep.position.set(seMidX, 0.18, 219.8);
  bGroup.add(seCanopy, seDoor, seStep);

  // =========================================================================
  // 3) 东向内庭院木色休闲廊檐与西立面后勤雨棚（呼应 2.5D 底图东向绿院）
  // =========================================================================
  const courtGlass = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.6, 10.0), diningGlassMat);
  courtGlass.position.set(-103.85, 2.2, 203.6);
  const courtCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.24, 10.6), warmTimberMat);
  courtCanopy.position.set(-102.7, 3.72, 203.6);
  courtCanopy.castShadow = true;
  const westCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.36, 6.8), parapetWhiteMat);
  westCanopy.position.set(-113.4, 3.85, 203.6);
  westCanopy.castShadow = true;
  const westDoor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.9, 4.0), darkPortalMat);
  westDoor.position.set(-112.35, 1.8, 203.6);
  bGroup.add(courtGlass, courtCanopy, westCanopy, westDoor);

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: stuccoWhiteWall };
}
