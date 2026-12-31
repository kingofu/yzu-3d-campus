// 文汇路、江阳路北、江阳路南三校区旗舰建筑真朝向实景精雕模块
// 文汇路：024校史馆（修正 90° 至正西 -X 双对称方石拱门楼 + 镂空合院双红瓦顶）、009大礼堂（修扶壁柱内收倾角 + 旋转对齐 + 正东 +X 2F 有窗门厅）、068生命科学大楼（镂空合院灰白玻璃幕墙 + 砖红压顶 + 屋顶白钢架 + 正西大门厅）、040体育馆、023教学楼、056食堂、015原图书馆南楼
// 江阳路北：005新教学楼（修正 180° 倒置回正南 +Z 面南门 + 裁平南雨棚 + 屋顶红字 + 东北 3F 翼）、016留学生教学楼（还原 2F 青砖灰瓦 U 形楼 + 双卡其拱门塔与金色五角星）、017图书馆（2F+4F 跌落 + 南竖向遮阳肋）、019医学院综合楼（4 柱门廊 + 12m 屋顶铁塔）、006办公楼（降回 3F + 西门廊）、038食堂（南 2F 悬挑 + 双圆舷窗）
// 江阳路南：004老教学楼（裁平南门廊实墙 + 居中 4 枣红方柱 + 7 段对齐双坡灰瓦顶）、013原图书馆（4F 东书库蛋格南廊 + 1F 西红砖边裙房）、018工程馆（西南角 5F 镂空塔与竖书“工 程 馆” + 绿幕墙）、025教学楼（6F 珍珠白 + 双深灰竖带 + 南双圆柱门洞）、020原体育馆（蓝双坡老馆 + 南白平房）、036食堂（修正 90° 朝东 +X 贴墙入口与红栏室外楼梯）
import * as THREE from 'three';
import { getCachedBlenderModelSync } from './blender-models.js';
import {
  getCurtainWallTexture,
  getRoofTexture,
  getStoneTexture,
} from './textures.js';
import {
  addMerged,
  addUvBox,
  applyGroundContactAO,
  applyRoofSnow,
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
  shapeFromRing,
} from './hero-helpers.js';

function makeRoofMat(roofPbr, color) {
  return applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getRoofTexture(color),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.09,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.86,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.96 });
}

function makeGlassMat(tint, emissive = '#162c34') {
  return new THREE.MeshPhysicalMaterial({
    color: '#dcebf4',
    map: getCurtainWallTexture(tint),
    emissive,
    emissiveIntensity: 0.16,
    roughness: 0.08,
    metalness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 2.25,
  });
}

// =========================================================================
// 一、文汇路校区旗舰建筑
// =========================================================================

// 1) 文汇路 024校史馆（核心修正：正立面由南 +Z 改回正西 -X 双对称浅灰花岗岩方石罗马拱门楼 + 镂空合院双坡红瓦顶）
export function buildWenhuiluHistoryHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr, stoneBump) {
  const bl = getCachedBlenderModelSync('buildings', 'wenhuilu_history_hall');
  if (bl?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);
    bl.group.userData.noMerge = true;
    bl.group.traverse((o) => {
      if (o.isMesh) o.userData.noMerge = true;
    });
    wrap.add(bl.group);
    const sign = createSignMesh('校 史 馆', 'gold_brown_plaque', 5.2, 1.25, { transparent: false });
    sign.rotation.y = -Math.PI / 2;
    sign.position.set(-35.30, 6.55, -11.0);
    sign.userData.noMerge = true;
    wrap.add(sign);
    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(66.0, 9.0, 51.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(0, 4.5, 0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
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
  const plinthTrimMat = getCachedSolidMat('#524640', 0.90, 0.04);
  const northWing = reg(new THREE.Mesh(new THREE.BoxGeometry(64.6, H, 15.0), brickInfillMat));
  northWing.position.set(0, H * 0.5, -17.2);
  const southWing = reg(new THREE.Mesh(new THREE.BoxGeometry(64.6, H, 15.0), brickInfillMat));
  southWing.position.set(0, H * 0.5, 17.2);
  const westWing = reg(new THREE.Mesh(new THREE.BoxGeometry(13.2, H, 20.4), brickInfillMat));
  westWing.position.set(-25.7, H * 0.5, 0);
  const eastWing = reg(new THREE.Mesh(new THREE.BoxGeometry(13.2, H, 20.4), brickInfillMat));
  eastWing.position.set(25.7, H * 0.5, 0);

  // 浅青灰花岗岩干挂网格柱梁框架 + 深褐灰砖勒脚（024校史馆_01.jpg）+ 顶部通长深色高窗带（clerestory）
  for (const [bx, bz, bw, bd] of [
    [0, -24.8, 65.2, 0.35],
    [0, 24.8, 65.2, 0.35],
    [-32.4, 0, 0.35, 50.0],
    [32.4, 0, 0.35, 50.0],
  ]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.55, bd + 0.06), plinthTrimMat);
    skirt.position.set(bx, 0.275, bz);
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
  const steelRodMat = getCachedSolidMat('#8f98a0', 0.32, 0.72);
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
      const sign = createSignMesh('校 史 馆', 'gold_brown_plaque', 5.2, 1.25, { transparent: false });
      sign.rotation.y = -Math.PI / 2;
      sign.position.set(-35.30, 6.55, gateSpec.lz);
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
  const bl = getCachedBlenderModelSync('buildings', 'wenhuilu_grand_hall');
  if (bl?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);
    bl.group.userData.noMerge = true;
    bl.group.traverse((o) => {
      if (o.isMesh) o.userData.noMerge = true;
    });
    wrap.add(bl.group);
    const hallSign = createSignMesh('大 礼 堂', 'gold_brown_plaque', 8.4, 1.85, { transparent: false });
    hallSign.rotation.y = Math.PI / 2;
    hallSign.position.set(27.78, 6.2, -0.4);
    hallSign.userData.noMerge = true;
    wrap.add(hallSign);
    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(58.0, 13.5, 71.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(2.0, 6.75, 0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const stuccoMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#c8cbc7'),
    bumpMap: stoneBump,
    bumpScale: 0.07,
    roughness: 0.90,
  }), 2.4, 0.68);
  const buttressMat = getCachedSolidMat('#9c9f9d', 0.92, 0.04);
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
  for (const mz of [-4.2, -1.4, 1.4, 4.2]) {
    const mul = new THREE.Mesh(new THREE.BoxGeometry(0.50, 3.45, 0.18), buttressMat);
    mul.position.set(27.66, 2.0, -0.4 + mz);
    wrap.add(mul);
  }
  const hallSign = createSignMesh('大 礼 堂', 'gold_brown_plaque', 8.4, 1.85, { transparent: false });
  hallSign.rotation.y = Math.PI / 2;
  hallSign.position.set(27.78, 6.2, -0.4);
  wrap.add(eastParapet, entryCanopy, entrySteps, entryDoors, hallSign);

  return { bodyMesh: hallBody, highlightMeshes, extraWallMat: eastWingWall };
}

// 3) 文汇路 068生命科学大楼（双开放合院 + 灰白模块化框架配暖橙褐腰线 + 仅覆盖实体屋翼的白色钢花架与机电房 + 正西大门厅，对照 BV18_0236/0248 & 024校史馆_01.jpg）
export function buildWenhuiluLifeScienceComplex(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const blLife = getCachedBlenderModelSync('buildings', 'wenhuilu_life_science');
  if (blLife?.group) {
    const modernWhiteWall = cloneFacadeMat(mats.wallMat, '#e5e7e6', { cellWidth: 2.2, coolRatio: 0.48 });
    const terracottaBandMat = makeRoofMat(roofPbr, '#c26444');
    const holes = [
      [[136, -102], [178, -102], [178, -54], [136, -54]],
      [[218, -108], [262, -108], [262, -62], [218, -62]],
    ];
    const part = createExtrudedPart(ring, holes, 0.85, 21.6, { ...mats, wallMat: modernWhiteWall });
    bGroup.add(part.plinthMesh);
    bGroup.add(createPerimeterBand(ring, 21.55, 0.85, 0.65, terracottaBandMat));
    bGroup.add(createPerimeterBand(ring, 7.4, 0.36, 0.38, terracottaBandMat));
    bGroup.add(createPerimeterBand(ring, 14.6, 0.36, 0.38, terracottaBandMat));

    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);
    blLife.group.userData.noMerge = true;
    blLife.group.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      o.userData.noMerge = true;
      o.castShadow = o.material?.name !== 'shared_glass';
      o.receiveShadow = true;
    });
    wrap.add(blLife.group);

    const westX = part.bnd.minX;
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.85, 13.8), getCachedSolidMat('#28343e', 0.62));
    signBack.position.set(westX - 6.95, 7.73, -74.0);
    signBack.castShadow = true;
    signBack.userData.noMerge = true;
    const sign = createSignMesh('生 命 科 学 大 楼', 'yzj_gold_header', 13.2, 1.68, { transparent: true });
    sign.rotation.y = -Math.PI / 2;
    sign.position.set(westX - 7.28, 7.73, -74.0);
    sign.userData.noMerge = true;
    bGroup.add(signBack, sign);

    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(170.0, 25.5, 172.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(obb.cx, 12.75, obb.cz);
    pickProxy.rotation.y = -obb.angle;
    pickProxy.userData.noMerge = true;
    bGroup.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const modernWhiteWall = cloneFacadeMat(mats.wallMat, '#e5e7e6', { cellWidth: 2.2, coolRatio: 0.48 });
  const terracottaBandMat = makeRoofMat(roofPbr, '#c26444');
  const whiteSteelMat = getCachedSolidMat('#eff1ef', 0.52, 0.25);
  const hvacGreyMat = getCachedSolidMat('#b0b6bc', 0.72, 0.22);
  const glassLobbyMat = makeGlassMat('#446d82', '#17303c');

  // 切出西合院（6F 封闭口字形）与东内院（5F 翼楼围合），确保双庭院 100% 露天敞空
  const holes = [
    [[136, -102], [178, -102], [178, -54], [136, -54]],
    [[218, -108], [262, -108], [262, -62], [218, -62]],
  ];
  const part = createExtrudedPart(ring, holes, 0.85, 21.6, { ...mats, wallMat: modernWhiteWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 21.55, 0.85, 0.65, terracottaBandMat));
  bGroup.add(createPerimeterBand(ring, 7.4, 0.36, 0.38, terracottaBandMat));
  bGroup.add(createPerimeterBand(ring, 14.6, 0.36, 0.38, terracottaBandMat));
  const highlightMeshes = [part.bodyMesh];

  // 白色钢构格栅花架与灰白机电房严格按真实外轮廓减双内院多边形采样生成（零悬空、零跨庭！）
  const inPoly = (px, pz, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
      const [xi, zi] = poly[i];
      const [xj, zj] = poly[j];
      if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi)) inside = !inside;
    }
    return inside;
  };
  const onSolidRoof = (px, pz, pad = 4.6) => {
    for (const [ox, oz] of [[0, 0], [pad, 0], [-pad, 0], [0, pad], [0, -pad], [pad, pad], [pad, -pad], [-pad, pad], [-pad, -pad]]) {
      const qx = px + ox;
      const qz = pz + oz;
      if (!inPoly(qx, qz, ring)) return false;
      if (holes.some((h) => inPoly(qx, qz, h))) return false;
    }
    return true;
  };
  const pergolaGeos = [];
  const hvacGeos = [];
  const gxMin = 114; const gxMax = 282; const gzMin = -136; const gzMax = -22;
  const stepX = 8.0; const stepZ = 8.0;
  for (let x = gxMin; x < gxMax; x += stepX) {
    for (let z = gzMin; z < gzMax; z += stepZ) {
      const cx = x + stepX * 0.5;
      const cz = z + stepZ * 0.5;
      if (!onSolidRoof(cx, cz, 4.8)) continue;
      pushBox(pergolaGeos, stepX + 0.15, 0.32, 0.36, cx, 23.45, z + 0.4);
      pushBox(pergolaGeos, 0.36, 0.32, stepZ + 0.15, x + 0.4, 23.45, cz);
      pushBox(pergolaGeos, 0.34, 1.85, 0.34, x + 0.4, 22.52, z + 0.4);
      if ((Math.round((x - gxMin) / stepX) + Math.round((z - gzMin) / stepZ)) % 5 === 0) {
        pushBox(hvacGeos, 5.2, 1.35, 4.4, cx, 22.28, cz);
      }
    }
  }
  addMerged(bGroup, pergolaGeos, whiteSteelMat);
  addMerged(bGroup, hvacGeos, hvacGreyMat);

  // 正西 (-X) 面向生命科学西前广场与南门主干道的大尺度挑空玻璃主门厅
  const bnd = part.bnd;
  const westX = bnd.minX;
  const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(1.2, 11.2, 26.0), glassLobbyMat);
  lobbyGlass.position.set(westX - 0.3, 6.2, -74.0);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.85, 28.0), whiteSteelMat);
  canopy.position.set(westX - 3.6, 6.4, -74.0);
  canopy.castShadow = true;
  const steps = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.65, 30.0), mats.plinthMat);
  steps.position.set(westX - 4.2, 0.32, -74.0);
  steps.receiveShadow = true;
  const signBack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.85, 13.8), getCachedSolidMat('#28343e', 0.62));
  signBack.position.set(westX - 7.12, 7.75, -74.0);
  const sign = createSignMesh('生 命 科 学 大 楼', 'yzj_gold_header', 13.2, 1.68, { transparent: true });
  sign.rotation.y = -Math.PI / 2;
  sign.position.set(westX - 7.28, 7.75, -74.0);
  bGroup.add(lobbyGlass, canopy, steps, signBack, sign);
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
  const whitePilasterMat = getCachedSolidMat('#f2f3ef', 0.72, 0.04);
  const tanBrickMat = getCachedSolidMat('#a8846c', 0.84, 0.04);
  const darkPlinthMat = getCachedSolidMat('#6b6862', 0.90, 0.04);

  const H = 9.0;
  const part = createExtrudedPart(ring, null, 1.0, H, { ...mats, wallMat: paleYellowWall, plinthMat: darkPlinthMat });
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

// 5) 文汇路 023教学楼（对照 P2_023 两张 & BV18_0054：北主翼 5F + SW 翼 3F 米白墙砖红压顶女儿墙 + 朝南敞开中庭两层叠置 X 形对称剪刀外楼梯 + 蓝双门红砖阶）
export function buildWenhuiluTeaching023(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const creamWall = cloneFacadeMat(mats.wallMat, '#e6e3da', { cellWidth: 2.2, coolRatio: 0.28 });
  const redCopingMat = makeRoofMat(roofPbr, '#9e3c36');
  const darkRoofCapMat = getCachedSnowRoofMat('#585d62', 0.86);
  const whiteMat = getCachedSolidMat('#f0f1ed', 0.72, 0.04);
  const stairConcreteMat = getCachedSolidMat('#dcd8ce', 0.80, 0.04);
  const granitePlinthMat = getCachedSolidMat('#7d8082', 0.88, 0.04);
  const redBrickMat = getCachedSolidMat('#9e4a3c', 0.86, 0.04);
  const blueDoorMat = getCachedSolidMat('#2d5a8a', 0.45, 0.25);

  const wingH = 11.2; // 3F 西南翼与底层基体
  const mainH = 17.6; // 5F 北主翼
  const part = createExtrudedPart(ring, null, 1.2, wingH, { ...mats, wallMat: creamWall, roofCapMat: darkRoofCapMat, plinthMat: granitePlinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  for (const fy of [3.7, 7.4]) {
    bGroup.add(createPerimeterBand(ring, fy, 0.26, 0.28, whiteMat));
  }
  bGroup.add(createPerimeterBand(ring, wingH - 0.1, 0.72, 0.60, redCopingMat));

  // 北侧 5F 主楼加高段（对齐北墙 -3.5°，严格落于 x=38..103, z=22.4..43.6 内）
  const northBar = new THREE.Group();
  northBar.position.set(70.3, 0, 33.4);
  northBar.rotation.y = Math.atan2(-(23.75 - 27.71), 102.39 - 38.16);
  const barMesh = addUvBox(northBar, 0, 0, 64.0, 18.2, wingH - 0.1, mainH - wingH + 0.1, creamWall, darkRoofCapMat, granitePlinthMat);
  const barBand = new THREE.Mesh(new THREE.BoxGeometry(64.5, 0.30, 18.6), whiteMat);
  barBand.position.set(0, 14.3, 0);
  const barCoping = new THREE.Mesh(new THREE.BoxGeometry(64.8, 0.82, 19.0), redCopingMat);
  barCoping.position.set(0, mainH + 0.08, 0);
  const barTopLine = new THREE.Mesh(new THREE.BoxGeometry(65.0, 0.26, 19.2), whiteMat);
  barTopLine.position.set(0, mainH + 0.62, 0);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(10.0, 2.8, 8.8), creamWall);
  tower.position.set(1.7, mainH + 1.4, 0.1);
  tower.castShadow = true;
  const towerCap = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.42, 9.4), redCopingMat);
  towerCap.position.set(1.7, mainH + 2.85, 0.1);
  const roofBox = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.6, 4.4), whiteMat);
  roofBox.position.set(-18.2, mainH + 0.8, -0.5);
  roofBox.castShadow = true;
  northBar.add(barBand, barCoping, barTopLine, tower, towerCap, roofBox);
  bGroup.add(northBar);

  // 朝南敞开式穿堂中庭（x=61..82, z=43.2..53.5）：硬质基座平台 + 前后柱框架 + 净距错层 X 形剪刀外楼梯（零悬空、零穿插）
  const atrium = new THREE.Group();
  atrium.position.set(71.2, 0, 48.2);
  atrium.rotation.y = northBar.rotation.y;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.36, 11.2), granitePlinthMat);
  deck.position.set(0, 0.18, -0.4);
  deck.receiveShadow = true;
  atrium.add(deck);
  const frameGeos = [];
  for (const cx of [-9.4, 0, 9.4]) {
    pushBox(frameGeos, 0.72, wingH, 0.72, cx, wingH * 0.5, 4.2);
    pushBox(frameGeos, 0.72, wingH, 0.72, cx, wingH * 0.5, -4.4);
  }
  pushBox(frameGeos, 19.6, 0.62, 1.0, 0, wingH - 0.31, 4.2);
  for (let rx = -8.4; rx <= 8.41; rx += 2.8) {
    pushBox(frameGeos, 0.32, 0.44, 8.8, rx, wingH - 0.22, -0.1);
  }
  // 两层 X 形剪刀梯：前后双轨 Z 轴错开 3.2m（每梯宽 1.45m），两端平台宽抵 ±9.6m 嵌入两侧框架柱
  const stairGeos = [];
  const railGeos = [];
  const addStairFlight = (x0, y0, x1, y1, z) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const tilt = Math.atan2(dy, dx);
    pushBox(stairGeos, len, 0.28, 1.45, (x0 + x1) * 0.5, (y0 + y1) * 0.5, z, 0, 0);
    const last = stairGeos[stairGeos.length - 1];
    last.translate(-(x0 + x1) * 0.5, -(y0 + y1) * 0.5, -z);
    last.rotateZ(tilt);
    last.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, z);
    for (const rz of [z - 0.66, z + 0.66]) {
      const hr = new THREE.BoxGeometry(len, 0.08, 0.08);
      hr.rotateZ(tilt);
      hr.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 0.94, rz);
      railGeos.push(hr);
      for (let k = 1; k < 5; k += 1) {
        const t = k / 5;
        pushBox(railGeos, 0.06, 0.94, 0.06, x0 + dx * t, y0 + dy * t + 0.47, rz);
      }
    }
  };
  for (let tier = 0; tier < 2; tier += 1) {
    const yBase = 0.36 + tier * 3.55;
    const yMid = yBase + 1.78;
    const yTop = yBase + 3.55;
    addStairFlight(-7.2, yBase, 0, yMid, -1.65);
    addStairFlight(0, yMid, 7.2, yTop, -1.65);
    addStairFlight(7.2, yBase, 0, yMid, 1.65);
    addStairFlight(0, yMid, -7.2, yTop, 1.65);
    pushBox(stairGeos, 3.8, 0.28, 5.2, 0, yMid, 0);
    pushBox(stairGeos, 3.4, 0.28, 5.6, -8.4, yTop, 0);
    pushBox(stairGeos, 3.4, 0.28, 5.6, 8.4, yTop, 0);
    pushBox(railGeos, 3.8, 0.08, 0.08, 0, yMid + 0.94, 2.55);
    pushBox(railGeos, 3.4, 0.08, 0.08, -8.4, yTop + 0.94, 2.75);
    pushBox(railGeos, 3.4, 0.08, 0.08, 8.4, yTop + 0.94, 2.75);
    // 底层与端平台支撑小柱直落硬质底座
    pushBox(frameGeos, 0.38, yTop - 0.18, 0.38, -9.4, (yTop + 0.18) * 0.5, 0);
    pushBox(frameGeos, 0.38, yTop - 0.18, 0.38, 9.4, (yTop + 0.18) * 0.5, 0);
  }
  addMerged(atrium, frameGeos.concat(railGeos), whiteMat);
  addMerged(atrium, stairGeos, stairConcreteMat);
  bGroup.add(atrium);

  // SW 翼端南墙（真实边 [60.32,75.3] -> [37.91,77.78]）逐层悬挑白阳台
  const swSouthWall = findWallEdgeFacing(ring, 48.0, 68.0, 0, 1, 16);
  if (swSouthWall) {
    const sg = new THREE.Group();
    sg.position.set(swSouthWall.mx, 0, swSouthWall.mz);
    sg.rotation.y = swSouthWall.rotY;
    const bGeos = [];
    for (let fl = 1; fl <= 2; fl += 1) {
      pushBox(bGeos, 6.2, 1.05, 1.5, 0, fl * 3.6 + 0.65, 0.75);
    }
    addMerged(sg, bGeos, whiteMat);
    const door = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.9, 0.24), darkPortalMat);
    door.position.set(0, 1.75, 0.14);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.40, 2.2), whiteMat);
    canopy.position.set(0, 3.85, 1.1);
    sg.add(door, canopy);
    bGroup.add(sg);
  }

  // 南翼东墙（正对成克坚雕像 [68.0,75.5]）：蓝双开门 + 红砖护坡台阶 + 蓝白楼牌 023
  const eastStemWall = findWallEdgeFacing(ring, 52.0, 60.0, 1, 0, 18);
  if (eastStemWall) {
    const eg = new THREE.Group();
    eg.position.set(eastStemWall.mx, 0, eastStemWall.mz);
    eg.rotation.y = eastStemWall.rotY;
    const dz = -6.0;
    const bDoor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.7, 0.24), blueDoorMat);
    bDoor.position.set(dz, 1.55, 0.14);
    const cheekL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.88, 1.8), redBrickMat);
    cheekL.position.set(dz - 1.65, 0.44, 0.9);
    const cheekR = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.88, 1.8), redBrickMat);
    cheekR.position.set(dz + 1.65, 0.44, 0.9);
    const steps = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.45, 1.6), granitePlinthMat);
    steps.position.set(dz, 0.225, 0.8);
    const plate = createSignMesh('023|教学楼', 'yzu_plate_whl', 1.24, 0.78, { transparent: false });
    plate.position.set(dz + 2.35, 2.25, 0.16);
    eg.add(bDoor, cheekL, cheekR, steps, plate);
    bGroup.add(eg);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, barMesh, tower], extraWallMat: creamWall };
}

// 6) 文汇路 056食堂（对照 056食堂.jpg & BV1E_0150/BV18_0142：白小方砖 2F + 南敞廊红门帘 + 东南角退台式方盒挑檐、双镜面不锈钢圆柱与花岗岩大楼梯）
export function buildWenhuiluCanteen056(bGroup, ring, obb, mats, darkPortalMat) {
  const pureWhiteWall = cloneFacadeMat(mats.wallMat, '#f2f3f0', { cellWidth: 2.2, coolRatio: 0.45 });
  const trimWhite = getCachedSolidMat('#f4f5f2', 0.65, 0.04);
  const beigePillarMat = getCachedSolidMat('#cbbba0', 0.78, 0.04);
  const redCurtainMat = getCachedSolidMat('#8c3834', 0.80, 0.04);
  const stepMat = getCachedSolidMat('#b8bcc0', 0.84, 0.04);
  const ductDarkMat = getCachedSolidMat('#6c7278', 0.78, 0.16);
  const stainlessMat = new THREE.MeshStandardMaterial({ color: '#dde2e8', roughness: 0.16, metalness: 0.85, envMapIntensity: 1.9 });
  const railMetalMat = getCachedSolidMat('#cfd6dc', 0.34, 0.65);
  const doorGlassMat = makeGlassMat('#4a7086', '#1b2d36');

  const H = 8.4;
  const part = createExtrudedPart(ring, null, 0.45, H, { ...mats, wallMat: pureWhiteWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 4.15, 0.34, 0.46, trimWhite));
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.78, 0.56, trimWhite));

  // 平屋顶浅灰排风管阵列
  const ductGeos = [];
  for (const dz of [-214, -206, -198]) {
    pushBox(ductGeos, 36.0, 0.58, 1.05, -18.0, H + 0.30, dz);
  }
  pushBox(ductGeos, 1.1, 0.72, 16.0, -34.0, H + 0.36, -206);
  addMerged(bGroup, ductGeos, ductDarkMat);

  // 南立面敞廊与带框玻璃门（低调暗红防寒门帘）
  const southWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 20);
  if (southWall) {
    const sg = new THREE.Group();
    sg.position.set(southWall.mx, 0, southWall.mz);
    sg.rotation.y = southWall.rotY;
    const span = Math.min(southWall.len * 0.82, 46);
    const colGeos = [];
    const nCols = Math.max(6, Math.floor(span / 6.2) + 1);
    for (let i = 0; i < nCols; i += 1) {
      const cx = (i / (nCols - 1) - 0.5) * span;
      pushBox(colGeos, 0.56, 4.0, 0.56, cx, 2.0, 1.35);
    }
    pushBox(colGeos, span + 2.4, 0.36, 2.2, 0, 4.08, 0.9);
    addMerged(sg, colGeos, beigePillarMat);
    const step = new THREE.Mesh(new THREE.BoxGeometry(span + 1.8, 0.38, 2.4), stepMat);
    step.position.set(0, 0.19, 1.0);
    step.receiveShadow = true;
    sg.add(step);
    for (const dx of [-13, 0, 13]) {
      const opening = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.25, 0.28), doorGlassMat);
      opening.position.set(dx, 1.78, 0.14);
      const dFrame = new THREE.Mesh(new THREE.BoxGeometry(7.5, 3.4, 0.18), trimWhite);
      dFrame.position.set(dx, 1.80, 0.08);
      const curtain = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.45, 0.18), redCurtainMat);
      curtain.position.set(dx, 1.42, 0.30);
      sg.add(dFrame, opening, curtain);
    }
    const plate = createSignMesh('056|食堂', 'yzu_plate_whl', 1.48, 0.92, { transparent: false });
    plate.position.set(3.8, 4.08, 2.06);
    sg.add(plate);
    bGroup.add(sg);
  }

  // 东南角主入口（对照 BV1E_0150 & BV18_0142：3 级退台白盒雨棚 + 双镜面不锈钢圆柱 + 正中宽梯 + 左右平顺斜坡侧梯直达 2F 露台）
  const se = new THREE.Group();
  se.position.set(19.7, 0, -186.6);
  se.rotation.y = Math.PI * 0.25;
  const boxTop = new THREE.Mesh(new THREE.BoxGeometry(10.4, 1.65, 4.8), trimWhite);
  boxTop.position.set(0, 8.15, 1.1);
  boxTop.castShadow = true;
  const boxMid = new THREE.Mesh(new THREE.BoxGeometry(14.6, 1.25, 3.4), trimWhite);
  boxMid.position.set(0, 7.65, 0.1);
  boxMid.castShadow = true;
  const boxLow = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.95, 2.2), trimWhite);
  boxLow.position.set(0, 7.15, -0.6);
  boxLow.castShadow = true;
  for (const sx of [-2.8, 2.8]) {
    const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 7.2, 16), stainlessMat);
    sc.position.set(sx, 3.6, 2.8);
    sc.castShadow = true;
    se.add(sc);
  }
  const seWall = new THREE.Mesh(new THREE.BoxGeometry(11.0, 8.0, 1.4), beigePillarMat);
  seWall.position.set(0, 4.0, -1.8);
  seWall.castShadow = true;
  const seDoor = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.8, 0.28), doorGlassMat);
  seDoor.position.set(0, 5.65, -1.06);
  // 宽花岗岩大台阶：正面 8 级直上中平台 y=2.2m，左右对称出挑敞开侧梯并带完整护栏连接至落地门厅墙
  const seStairGeos = [];
  for (let i = 0; i < 8; i += 1) {
    const sh = (i + 1) * 0.275;
    pushBox(seStairGeos, 7.2, sh, 0.48, 0, sh * 0.5, 5.8 - i * 0.44);
  }
  pushBox(seStairGeos, 9.2, 2.2, 2.6, 0, 1.1, 1.6);
  for (const side of [-1, 1]) {
    const ramp = new THREE.BoxGeometry(4.0, 0.36, 2.4);
    ramp.rotateZ(side * 0.48);
    ramp.translate(side * 6.2, 3.22, 1.6);
    seStairGeos.push(ramp);
    pushBox(seStairGeos, 2.8, 0.36, 4.2, side * 7.8, 4.18, 0.6);
    pushBox(seStairGeos, 0.36, 4.18, 0.36, side * 8.9, 2.09, 2.4);
    pushBox(seStairGeos, 0.36, 4.18, 0.36, side * 8.9, 2.09, -1.2);
  }
  addMerged(se, seStairGeos, stepMat);
  const railGeos = [];
  for (const side of [-1, 1]) {
    pushBox(railGeos, 0.08, 0.85, 3.6, side * 3.55, 1.65, 4.3);
    const sRailF = new THREE.BoxGeometry(4.0, 0.08, 0.08);
    sRailF.rotateZ(side * 0.48);
    sRailF.translate(side * 6.2, 4.12, 2.75);
    railGeos.push(sRailF);
    const sRailB = new THREE.BoxGeometry(4.0, 0.08, 0.08);
    sRailB.rotateZ(side * 0.48);
    sRailB.translate(side * 6.2, 4.12, 0.45);
    railGeos.push(sRailB);
    pushBox(railGeos, 2.8, 0.08, 0.08, side * 7.8, 5.05, 2.65);
    pushBox(railGeos, 0.08, 0.08, 4.2, side * 9.15, 5.05, 0.6);
  }
  addMerged(se, railGeos, railMetalMat);
  se.add(boxTop, boxMid, boxLow, seWall, seDoor);
  bGroup.add(se);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, boxTop], extraWallMat: pureWhiteWall };
}

// 7) 文汇路 015原图书馆南楼（实景 3F 米灰带阳台 + 深灰四坡顶，对照 BV18_0042）
export function buildWenhuiluOldLibSouth015(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const blOldLib = getCachedBlenderModelSync('buildings', 'wenhuilu_old_lib_south');
  if (blOldLib?.group) {
    const trimMat = getCachedSolidMat('#eeeae2', 0.76, 0.04);
    const H = 10.6;
    const part = createExtrudedPart(ring, null, 0.65, H, { ...mats, plinthMat: mats.plinthMat });
    bGroup.add(part.plinthMesh);
    bGroup.add(createPerimeterBand(ring, H - 0.1, 0.42, 0.55, trimMat));

    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);
    blOldLib.group.userData.noMerge = true;
    blOldLib.group.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      o.userData.noMerge = true;
      o.castShadow = o.material?.name !== 'shared_glass';
      o.receiveShadow = true;
    });
    wrap.add(blOldLib.group);

    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(obb.length + 2, 14.0, obb.width + 5), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(obb.cx, 7.0, obb.cz);
    pickProxy.rotation.y = -obb.angle;
    pickProxy.userData.noMerge = true;
    bGroup.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const creamGreyWall = cloneFacadeMat(mats.wallMat, '#dcd8cf', { cellWidth: 2.2, coolRatio: 0.28 });
  const darkTileMat = makeRoofMat(roofPbr, '#50565c');
  const trimMat = getCachedSolidMat('#eeeae2', 0.76, 0.04);

  const H = 10.6;
  const part = createExtrudedPart(ring, null, 0.65, H, { ...mats, wallMat: creamGreyWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.42, 0.55, trimMat));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  const roof = createHipRoof(obb.length * 0.96, obb.width * 0.96, 3.0, darkTileMat);
  roof.position.set(0, H + 0.22, 0);
  const sz = obb.width * 0.5;
  const porch = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.48, 2.6), trimMat);
  porch.position.set(0, 4.05, sz + 1.2);
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.24, 3.6), mats.plinthMat);
  step1.position.set(0, 0.12, sz + 1.7);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.44, 2.9), mats.plinthMat);
  step2.position.set(0, 0.22, sz + 1.35);
  const doorGlass015 = makeGlassMat('#527488', '#1d323e');
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.25, 0.24), trimMat);
  doorFrame.position.set(0, 2.02, sz + 0.06);
  const door = new THREE.Mesh(new THREE.BoxGeometry(4.7, 2.85, 0.26), doorGlass015);
  door.position.set(0, 1.98, sz + 0.14);
  const mGeos = [];
  for (const mx of [-2.35, -1.18, 0, 1.18, 2.35]) pushBox(mGeos, 0.14, 2.9, 0.30, mx, 1.98, sz + 0.18);
  pushBox(mGeos, 4.84, 0.14, 0.30, 0, 2.75, sz + 0.18);
  pushBox(mGeos, 4.84, 0.14, 0.30, 0, 1.35, sz + 0.18);
  addMerged(wrap, mGeos, trimMat);
  wrap.add(roof, porch, step1, step2, doorFrame, door);
  for (const px of [-3.6, 3.6]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.65, 0.45), trimMat);
    col.position.set(px, 2.22, sz + 2.1);
    wrap.add(col);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, roof], extraWallMat: creamGreyWall };
}

// =========================================================================
// 二、江阳路北校区旗舰建筑
// =========================================================================

// 8) 江阳路北 005新教学楼（最高危修正：全部正面构件由 -Z 180° 翻转回正南偏东 +Z 面向南门 + 裁平南雨棚脚印 + 屋顶红字 + 东北 3F 翼）
export function buildJybNewTeachingComplex(bGroup, ring, obb, mats, darkPortalMat) {
  // Blender GLB 早返回分支：05 新教学楼（白 5F 主体 + 薄荷绿竖带 + 门架红字 + 银色旗杆 + 北绿棚）
  // Blender GLB 早返回分支：05 新教学楼（白 5F 主体 + 薄荷绿竖带 + 门架红字 + 北绿棚；南侧国旗杆沿用 environment.js 既有 [92,62] 旗杆不重复建）
  const bl005 = getCachedBlenderModelSync('buildings', 'jyb_new_teaching_005');
  if (bl005?.group) {
    const bandMat = getCachedSolidMat('#8a7352', 0.78, 0.04);
    const bannerMat = getCachedSolidMat('#b53932', 0.70, 0.04);
    const mintGlassMat = makeGlassMat('#529289', '#1d403b');
    const whiteTrimMat = getCachedSolidMat('#f4f5f2', 0.62, 0.04);
    const shedRoofMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#3b9482', roughness: 0.42, metalness: 0.22, transparent: true, opacity: 0.88, side: THREE.DoubleSide }));

    const cosA = Math.cos(-obb.angle);
    const sinA = Math.sin(-obb.angle);
    const cosB = Math.cos(obb.angle);
    const sinB = Math.sin(obb.angle);
    const tlrLocal = ring.map(([x, z]) => {
      const dx = x - obb.cx;
      const dz = z - obb.cz;
      const lx = dx * cosA - dz * sinA;
      const lz = dx * sinA + dz * cosA;
      return [lx, (Math.abs(lx) < 7.5 && lz > 7.9) ? 7.8 : lz];
    });
    const trimmedRing = tlrLocal.map(([lx, lz]) => [obb.cx + lx * cosB - lz * sinB, obb.cz + lx * sinB + lz * cosB]);

    const frontGroup = new THREE.Group();
    frontGroup.position.set(obb.cx, 0, obb.cz);
    frontGroup.rotation.y = -obb.angle;
    bGroup.add(frontGroup);
    const frontZ = 7.8;

    let mintGlass005 = null;
    bl005.group.userData.noMerge = true;
    bl005.group.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      o.userData.noMerge = true;
      o.castShadow = o.material?.name !== 'shared_glass';
      o.receiveShadow = true;
      if (o.material?.name === 'shared_glass') {
        if (!mintGlass005) {
          mintGlass005 = o.material.clone();
          mintGlass005.onBeforeCompile = o.material.onBeforeCompile;
          mintGlass005.customProgramCacheKey = o.material.customProgramCacheKey;
          // 乘色将默认蓝灰反光窗贴图压成 005 实拍标志性薄荷绿玻璃（仅 005 实例内共享 1 份克隆）
          mintGlass005.color.set('#8ae8be');
          mintGlass005.name = 'teach005_mint_glass';
        }
        o.material = mintGlass005;
      }
    });
    frontGroup.add(bl005.group);

    // 5 道橄榄褐楼层腰带：精确落在 GLB 窗间空白墙带中心（避开各层窗顶/窗底），南墙断开绕过三道薄荷玻璃竖带
    const pip2 = (px, pz) => {
      let inside = false;
      for (let i = 0, j = tlrLocal.length - 1; i < tlrLocal.length; j = i, i += 1) {
        const [xi, zi] = tlrLocal[i];
        const [xj, zj] = tlrLocal[j];
        if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi)) inside = !inside;
      }
      return inside;
    };
    const bandCentersY = [4.175, 7.625, 11.075, 14.50, 17.62];
    const bandGeos = [];
    for (const yb of bandCentersY) {
      for (let i = 0; i < tlrLocal.length; i += 1) {
        const [x0, z0] = tlrLocal[i];
        const [x1, z1] = tlrLocal[(i + 1) % tlrLocal.length];
        const dx = x1 - x0;
        const dz = z1 - z0;
        const L = Math.hypot(dx, dz);
        if (L < 1.2) continue;
        const ux = dx / L;
        const uz = dz / L;
        let nx = uz;
        let nz = -ux;
        const mx = (x0 + x1) * 0.5;
        const mz = (z0 + z1) * 0.5;
        if (pip2(mx + nx * 0.5, mz + nz * 0.5)) { nx = -nx; nz = -nz; }

        let intervals = [[0.2, L - 0.2]];
        if (nz > 0.82 && mz > 5.0) {
          const cutX = [[-14.0, -11.2], [11.2, 14.2]];
          if (yb >= 7.0) cutX.push([-1.96, 1.96]);
          for (const [cx0, cx1] of cutX) {
            const ua = (cx0 - x0) / (Math.abs(ux) > 1e-4 ? ux : 1e-4);
            const ub = (cx1 - x0) / (Math.abs(ux) > 1e-4 ? ux : 1e-4);
            const lo = Math.min(ua, ub);
            const hi = Math.max(ua, ub);
            const next = [];
            for (const [a, b] of intervals) {
              if (hi <= a || lo >= b) { next.push([a, b]); continue; }
              if (lo > a) next.push([a, lo]);
              if (hi < b) next.push([hi, b]);
            }
            intervals = next;
          }
        }
        const ryB = Math.atan2(-uz, ux);
        for (const [ua, ub] of intervals) {
          const segL = ub - ua;
          if (segL < 0.65) continue;
          const um = (ua + ub) * 0.5;
          const px = x0 + ux * um + nx * 0.09;
          const pz = z0 + uz * um + nz * 0.09;
          pushBox(bandGeos, segL, 0.44, 0.30, px, yb, pz, 0, ryB, 0);
        }
      }
    }
    addMerged(frontGroup, bandGeos, bandMat, { castShadow: false });

    // 屋顶动态红字牌「扬 州 大 学」「医 学 院」（原坐标，牌面距 GLB 门架前表面 0.45m 净距）
    const roofSignL = createSignMesh('扬 州 大 学', 'jyb_roof_red', 11.2, 2.8, { transparent: true });
    roofSignL.position.set(-8.4, 26.55, frontZ + 0.55);
    roofSignL.userData.noMerge = true;
    const roofSignR = createSignMesh('医 学 院', 'jyb_roof_red', 9.8, 2.8, { transparent: true });
    roofSignR.position.set(7.5, 26.55, frontZ + 0.55);
    roofSignR.userData.noMerge = true;
    frontGroup.add(roofSignL, roofSignR);

    // 正红校训横幅（背面嵌入 GLB 雨棚前表面 frontZ+4.40，正面 frontZ+4.57）
    const banner = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.78, 0.20), bannerMat);
    banner.position.set(0, 5.62, frontZ + 4.47);
    banner.userData.noMerge = true;
    frontGroup.add(banner);

    // 北侧外墙薄荷绿玻璃采光区与青翠半透明弧顶单车棚（沿用原 JS 精确 northEdge 组）
    const northEdge = findWallEdgeFacing(trimmedRing, obb.cx, obb.cz, 0, -1, 18);
    if (northEdge) {
      const ng = new THREE.Group();
      ng.position.set(northEdge.mx, 0, northEdge.mz);
      ng.rotation.y = northEdge.rotY;
      const nCenterGlass = new THREE.Mesh(new THREE.BoxGeometry(7.8, 7.6, 0.38), mintGlassMat);
      nCenterGlass.position.set(0, 12.2, 0.16);
      ng.add(nCenterGlass);
      for (const gx of [-Math.min(13.2, northEdge.len * 0.42), Math.min(13.2, northEdge.len * 0.42)]) {
        const nVGlass = new THREE.Mesh(new THREE.BoxGeometry(2.4, 17.6, 0.38), mintGlassMat);
        nVGlass.position.set(gx, 9.4, 0.16);
        ng.add(nVGlass);
      }
      const shedLen = Math.min(22.0, northEdge.len - 6.0);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(shedLen + 1.4, 0.14, 4.9), getCachedSolidMat('#b4b6b8', 0.88));
      pad.position.set(0, 0.07, 2.6);
      pad.receiveShadow = true;
      const shedArch = new THREE.Mesh(
        new THREE.CylinderGeometry(2.2, 2.2, shedLen, 14, 1, true, 0, Math.PI),
        shedRoofMat
      );
      shedArch.rotation.z = Math.PI * 0.5;
      shedArch.scale.set(1, 0.42, 1);
      shedArch.position.set(0, 2.52, 2.6);
      shedArch.castShadow = true;
      const shedPostGeos = [];
      const railSpan = shedLen - 0.6;
      for (let sx = -railSpan * 0.5; sx <= railSpan * 0.5 + 0.01; sx += railSpan / 4) {
        pushBox(shedPostGeos, 0.12, 2.45, 0.12, sx, 1.32, 0.65);
        pushBox(shedPostGeos, 0.12, 2.45, 0.12, sx, 1.32, 4.55);
      }
      pushBox(shedPostGeos, railSpan, 0.12, 0.12, 0, 2.52, 0.65);
      pushBox(shedPostGeos, railSpan, 0.12, 0.12, 0, 2.52, 4.55);
      addMerged(ng, shedPostGeos, whiteTrimMat);
      ng.add(pad, shedArch);
      ng.userData.noMerge = true;
      bGroup.add(ng);
    }

    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(obb.length, 30.0, obb.width), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(0, 15.0, 0);
    pickProxy.userData.noMerge = true;
    frontGroup.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }

  const whiteWallMat = cloneFacadeMat(mats.wallMat, '#f4f6f4', { cellWidth: 2.4, coolRatio: 0.36 });
  const bandMat = getCachedSolidMat('#8a7352', 0.78, 0.04);
  const mintGlassMat = makeGlassMat('#529289', '#1d403b');
  const whiteTrimMat = getCachedSolidMat('#f4f5f2', 0.62, 0.04);
  const steelMat = getCachedSolidMat('#c8d0d8', 0.28, 0.55);
  const bannerMat = getCachedSolidMat('#b53932', 0.70, 0.04);
  const darkRoofMat = getCachedSnowRoofMat('#2a2d30', 0.90);
  const shedRoofMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#3b9482', roughness: 0.42, metalness: 0.22, transparent: true, opacity: 0.88, side: THREE.DoubleSide }));

  // 裁剪 GIS 轮廓中位于局部 +Z 南门雨棚外凸段（lz > +8.0 且 |lx| < 7.0）拉平至 lz=+7.8，避免将 1F 雨棚误挤成 5 层实体墙
  const cosA = Math.cos(-obb.angle);
  const sinA = Math.sin(-obb.angle);
  const cosB = Math.cos(obb.angle);
  const sinB = Math.sin(obb.angle);
  let minLz = Infinity;
  const trimmedRing = ring.map(([x, z]) => {
    const dx = x - obb.cx;
    const dz = z - obb.cz;
    const lx = dx * cosA - dz * sinA;
    const lz = dx * sinA + dz * cosA;
    const clampedLz = (Math.abs(lx) < 7.5 && lz > 7.9) ? 7.8 : lz;
    if (clampedLz < minLz) minLz = clampedLz;
    return [obb.cx + lx * cosB - clampedLz * sinB, obb.cz + lx * sinB + clampedLz * cosB];
  });

  const part = createExtrudedPart(trimmedRing, null, 0.85, 18.2, { ...mats, wallMat: whiteWallMat, roofCapMat: darkRoofMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  const highlightMeshes = [part.bodyMesh];

  // 逐层环绕橄榄棕水平楼层腰带
  for (let fl = 1; fl <= 5; fl += 1) {
    bGroup.add(createPerimeterBand(trimmedRing, 0.85 + fl * 3.45 - 0.15, 0.42, 0.44, bandMat));
  }

  // 【核心修正】面向正南偏东 (+Z，正对南门主轴！rotation.y = -obb.angle = +11.4°)
  const frontGroup = new THREE.Group();
  frontGroup.position.set(obb.cx, 0, obb.cz);
  frontGroup.rotation.y = -obb.angle;
  bGroup.add(frontGroup);

  const frontZ = 7.8; // 实测南主墙前沿

  // 中央抬高 6 层顶体量（高至 21.8m）+ 后方白色混凝土露空网格挑梁框架
  const centerTop = new THREE.Mesh(new THREE.BoxGeometry(31.5, 4.0, 15.2), whiteTrimMat);
  centerTop.position.set(0, 20.0, 0.6);
  centerTop.castShadow = true;
  frontGroup.add(centerTop);
  highlightMeshes.push(centerTop);
  const pergolaGeos = [];
  for (let px = -14.8; px <= 14.8; px += 4.2) {
    pushBox(pergolaGeos, 0.36, 0.48, 6.2, px, 23.6, -3.4);
  }
  for (let pz = -6.2; pz <= -0.6; pz += 1.85) {
    pushBox(pergolaGeos, 30.8, 0.36, 0.36, 0, 23.6, pz);
  }
  for (const px of [-14.8, -5.6, 5.6, 14.8]) {
    pushBox(pergolaGeos, 0.46, 2.0, 0.46, px, 22.8, -6.2);
  }
  addMerged(frontGroup, pergolaGeos, whiteTrimMat);

  // 凌空水平钢结构屋顶挑梁 + 居中银灰刀片塔尖 + 左右分列红色立体大字“扬 州 大 学”与“医 学 院”
  const portalBeam = new THREE.Mesh(new THREE.BoxGeometry(36.0, 0.72, 1.3), whiteTrimMat);
  portalBeam.position.set(0, 24.2, frontZ - 0.2);
  portalBeam.castShadow = true;
  frontGroup.add(portalBeam);
  for (const bx of [-14.8, -5.6, 5.6, 14.8]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.5, 0.55), whiteTrimMat);
    post.position.set(bx, 22.9, frontZ - 0.2);
    frontGroup.add(post);
  }
  const spireLower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 6.2, 0.9), steelMat);
  spireLower.position.set(0, 25.0, frontZ - 0.9);
  spireLower.castShadow = true;
  const spireUpper = new THREE.Mesh(new THREE.BoxGeometry(1.25, 4.4, 0.7), steelMat);
  spireUpper.position.set(0, 28.4, frontZ - 0.9);
  const roofSignL = createSignMesh('扬 州 大 学', 'jyb_roof_red', 11.2, 2.8, { transparent: true });
  roofSignL.position.set(-8.4, 26.55, frontZ + 0.55);
  const roofSignR = createSignMesh('医 学 院', 'jyb_roof_red', 9.8, 2.8, { transparent: true });
  roofSignR.position.set(7.5, 26.55, frontZ + 0.55);
  frontGroup.add(spireLower, spireUpper, roofSignL, roofSignR);

  // 正南 1–2F 白色平顶凸出大门廊 + 薄荷绿玻璃檐带（4 根褐灰方柱 + 3 道水平金属百叶 + 正红校训横幅 + 宽石台阶）
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(13.4, 1.45, 4.6), whiteTrimMat);
  canopy.position.set(0, 5.6, frontZ + 2.3);
  canopy.castShadow = true;
  const canopyMint = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.28, 4.66), mintGlassMat);
  canopyMint.position.set(0, 6.46, frontZ + 2.3);
  const banner = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.78, 0.14), bannerMat);
  banner.position.set(0, 5.6, frontZ + 4.66);
  const steps = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.55, 5.4), bandMat);
  steps.position.set(0, 0.28, frontZ + 2.7);
  steps.receiveShadow = true;
  frontGroup.add(canopy, canopyMint, banner, steps);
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

  // 正南 3–4F 薄荷绿幕墙 + 两侧通高 6F 薄荷绿竖向反光玻璃带（同步补全北立面）
  const centerGlass = new THREE.Mesh(new THREE.BoxGeometry(7.8, 7.6, 0.45), mintGlassMat);
  centerGlass.position.set(0, 12.2, frontZ + 0.22);
  frontGroup.add(centerGlass);
  for (const gx of [-15.2, 15.2]) {
    const vGlass = new THREE.Mesh(new THREE.BoxGeometry(2.6, 22.0, 0.55), mintGlassMat);
    vGlass.position.set(gx, 11.4, frontZ + 0.3);
    frontGroup.add(vGlass);
  }
  // 北墙外侧薄荷绿玻璃采光区与青翠/薄荷绿半透明弧顶单车棚（精确贴合北侧凹进主直墙，消除悬空错位）
  const northEdge = findWallEdgeFacing(trimmedRing, obb.cx, obb.cz, 0, -1, 18);
  if (northEdge) {
    const ng = new THREE.Group();
    ng.position.set(northEdge.mx, 0, northEdge.mz);
    ng.rotation.y = northEdge.rotY;
    const nCenterGlass = new THREE.Mesh(new THREE.BoxGeometry(7.8, 7.6, 0.38), mintGlassMat);
    nCenterGlass.position.set(0, 12.2, 0.16);
    ng.add(nCenterGlass);
    for (const gx of [-Math.min(13.2, northEdge.len * 0.42), Math.min(13.2, northEdge.len * 0.42)]) {
      const nVGlass = new THREE.Mesh(new THREE.BoxGeometry(2.4, 17.6, 0.38), mintGlassMat);
      nVGlass.position.set(gx, 9.4, 0.16);
      ng.add(nVGlass);
    }
    const shedLen = Math.min(22.0, northEdge.len - 6.0);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(shedLen + 1.4, 0.14, 4.9), getCachedSolidMat('#b4b6b8', 0.88));
    pad.position.set(0, 0.07, 2.6);
    pad.receiveShadow = true;
    const shedArch = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.2, shedLen, 14, 1, true, 0, Math.PI),
      shedRoofMat
    );
    shedArch.rotation.z = Math.PI * 0.5;
    shedArch.scale.set(1, 0.42, 1);
    shedArch.position.set(0, 2.52, 2.6);
    shedArch.castShadow = true;
    const shedPostGeos = [];
    const railSpan = shedLen - 0.6;
    for (let sx = -railSpan * 0.5; sx <= railSpan * 0.5 + 0.01; sx += railSpan / 4) {
      pushBox(shedPostGeos, 0.12, 2.45, 0.12, sx, 1.32, 0.65);
      pushBox(shedPostGeos, 0.12, 2.45, 0.12, sx, 1.32, 4.55);
    }
    pushBox(shedPostGeos, railSpan, 0.12, 0.12, 0, 2.52, 0.65);
    pushBox(shedPostGeos, railSpan, 0.12, 0.12, 0, 2.52, 4.55);
    addMerged(ng, shedPostGeos, whiteTrimMat);
    ng.add(pad, shedArch);
    bGroup.add(ng);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: whiteWallMat };
}

// 9) 江阳路北 016留学生教学楼（彻底还原：50 年代 2F 青砖深灰瓦 U 形历史楼 + 南 2F 外廊 + 双卡其抹灰拱门塔楼与金色五角星浮雕！）
export function buildJybIntlTeaching016(bGroup, ring, obb, mats, darkPortalMat, roofPbr, stoneBump) {
  // Blender GLB 早返回分支：16 留学生教学楼（青砖灰瓦 U 形 + 双卡其塔金五角星 + 木栏杆外廊）
  // Blender GLB 早返回分支：16 留学生教学楼（青砖灰瓦 U 形 + 双卡其塔金五角星 + 木栏杆外廊）
  const bl016 = getCachedBlenderModelSync('buildings', 'jyb_intl_teaching_016');
  if (bl016?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);

    let khakiTowerMat = null;
    let blueGreyBrickMat = null;
    bl016.group.userData.noMerge = true;
    bl016.group.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      o.userData.noMerge = true;
      o.castShadow = o.material?.name !== 'shared_glass';
      o.receiveShadow = true;
      const mname = o.material?.name;
      if (mname === 'shared_plaster_warm') {
        if (!khakiTowerMat) {
          khakiTowerMat = o.material.clone();
          khakiTowerMat.onBeforeCompile = o.material.onBeforeCompile;
          khakiTowerMat.customProgramCacheKey = o.material.customProgramCacheKey;
          khakiTowerMat.color.set('#d2b384');
          khakiTowerMat.name = 'intl016_khaki_tower';
        }
        o.material = khakiTowerMat;
      } else if (mname === 'shared_grey_brick') {
        if (!blueGreyBrickMat) {
          blueGreyBrickMat = o.material.clone();
          blueGreyBrickMat.onBeforeCompile = o.material.onBeforeCompile;
          blueGreyBrickMat.customProgramCacheKey = o.material.customProgramCacheKey;
          blueGreyBrickMat.color.set('#c2ccd6'); // 中青灰青砖（略提亮还原青砖灰瓦清爽感）
          blueGreyBrickMat.name = 'intl016_blue_grey_brick';
        }
        o.material = blueGreyBrickMat;
      } else if (mname === 'shared_bronze') {
        // BN 槽带烘焙 AO 通道，小星体 UV1 采样偏暗发黑；隐藏 GLB 星体，改用下方原 JS 参数的无 AO 3D 金星
        o.visible = false;
      }
    });
    wrap.add(bl016.group);

    // 原 JS 立体五角星参数（外径 0.70/内径 0.29、厚 0.22），材质纯金无烘焙暗斑，精确贴两塔正面 t_front=6.32
    const starShape016 = new THREE.Shape();
    for (let si = 0; si < 10; si += 1) {
      const a = (si * Math.PI) / 5 + Math.PI * 0.5;
      const r = si % 2 === 0 ? 0.70 : 0.29;
      if (si === 0) starShape016.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else starShape016.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    starShape016.closePath();
    const starGeo016 = new THREE.ExtrudeGeometry(starShape016, { depth: 0.22, bevelEnabled: false });
    starGeo016.translate(0, 0, -0.11);
    const goldStarClean016 = new THREE.MeshStandardMaterial({ color: '#e8be4c', roughness: 0.32, metalness: 0.25 });
    for (const txStar of [-11.32, 10.82]) {
      const st = new THREE.Mesh(starGeo016, goldStarClean016);
      st.position.set(txStar, 7.88, 6.32 + 0.13);
      st.castShadow = true;
      st.userData.noMerge = true;
      wrap.add(st);
    }

    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(obb.length + 2.0, 12.6, obb.width + 2.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(0, 6.3, 0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }

  const blueBrickMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    color: '#d4dad8',
    map: getStoneTexture('#969d9e'),
    bumpMap: stoneBump,
    bumpScale: 0.07,
    roughness: 0.86,
  }), 2.0, 0.82);
  const darkTileMat = makeRoofMat(roofPbr, '#6c737c');
  const khakiStuccoMat = getCachedSolidMat('#c4b18e', 0.84, 0.04);
  const railBrownMat = getCachedSolidMat('#5c4033', 0.82, 0.04);
  const goldStarMat = getCachedSolidMat('#e6be4c', 0.3, 0.65);
  const grayTrimMat = getCachedSolidMat('#c9ccc9', 0.78, 0.04);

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

  // 南立面中段 2F 通长外挑浅灰楼板与深褐木栏杆外廊（带竖向镂空花格）
  const verandaSlab = new THREE.Mesh(new THREE.BoxGeometry(23.0, 0.28, 1.8), grayTrimMat);
  verandaSlab.position.set(0, 3.85, bw * 0.16);
  const balGeos = [];
  pushBox(balGeos, 22.6, 0.12, 0.14, 0, 4.86, bw * 0.16 + 0.8);
  pushBox(balGeos, 22.6, 0.12, 0.14, 0, 4.06, bw * 0.16 + 0.8);
  for (let bx = -11.0; bx <= 11.0; bx += 0.78) {
    pushBox(balGeos, 0.07, 0.82, 0.07, bx, 4.46, bw * 0.16 + 0.8);
  }
  addMerged(wrap, balGeos, railBrownMat);
  wrap.add(verandaSlab);

  // 立体五角星几何体
  const starShape = new THREE.Shape();
  for (let si = 0; si < 10; si += 1) {
    const a = (si * Math.PI) / 5 + Math.PI * 0.5;
    const r = si % 2 === 0 ? 0.68 : 0.28;
    if (si === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  starShape.closePath();
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.20, bevelEnabled: false });
  starGeo.translate(0, 0, -0.10);
  const archInlayMat = getCachedSolidMat('#b8b9b5', 0.80);

  // 双对称标志性暖卡其黄抹灰方形门楼塔（底层木门 + 二层半圆拱窗洞配浅灰窗心板 + 顶部立体金色五角星）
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
    const archInlay = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.42, 12, 1, false, 0, Math.PI), archInlayMat);
    archInlay.rotation.z = Math.PI / 2;
    archInlay.rotation.y = Math.PI / 2;
    archInlay.position.set(tx, 5.85, tz + 2.57);
    const star = new THREE.Mesh(starGeo, goldStarMat);
    star.position.set(tx, 7.9, tz + 2.66);
    wrap.add(tower, cornice, door, archRect, archTop, archInlay, star);
    highlightMeshes.push(tower);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes };
}

// 10) 江阳路北 017图书馆（北 4F 13.5m + 南 2F 7.8m 跌落淡米白现代楼 + 南立面 2F 竖向梭形混凝土遮阳肋）
export function buildJybLibrary017(bGroup, obb, mats, darkPortalMat, stoneBump) {
  // Blender GLB 早返回分支：17 图书馆（奶油墙 + 灰石柱 + 南遮阳肋 + 西花格窗幕）；未预载时回退下方原 JS
  // Blender GLB 早返回分支：17 图书馆（奶油墙 + 灰石柱 + 南遮阳肋 + 西花格窗幕）；未预载时回退下方原 JS
  const bl017 = getCachedBlenderModelSync('buildings', 'jyb_library_017');
  if (bl017?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);

    let creamPlasterMat = null;
    bl017.group.userData.noMerge = true;
    bl017.group.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      o.userData.noMerge = true;
      o.castShadow = o.material?.name !== 'shared_glass';
      o.receiveShadow = true;
      if (o.material?.name === 'shared_plaster') {
        if (!creamPlasterMat) {
          creamPlasterMat = o.material.clone();
          creamPlasterMat.onBeforeCompile = o.material.onBeforeCompile;
          creamPlasterMat.customProgramCacheKey = o.material.customProgramCacheKey;
          // shared_plaster 漫反射均值约 0.41 线性，用线性倍率校成奶油米白 #e4ded1 同时保留贴图肌理与烘焙 AO
          creamPlasterMat.color.setRGB(1.88, 1.96, 1.82);
          creamPlasterMat.name = 'lib017_cream_plaster';
        }
        o.material = creamPlasterMat;
      }
    });
    wrap.add(bl017.group);

    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(obb.length + 2.4, 14.2, obb.width + 2.4), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(0, 7.1, 0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }

  const creamWall = cloneFacadeMat(mats.wallMat, '#e8e6dc', { cellWidth: 2.0, coolRatio: 0.32 });
  const grayPierMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#a2a6a8'),
    bumpMap: stoneBump,
    bumpScale: 0.05,
    roughness: 0.78,
  }), 2.0, 0.72);
  const trimWhite = getCachedSolidMat('#f0efe7', 0.70, 0.04);

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle; // 对齐 -11.6°
  bGroup.add(wrap);

  const highlightMeshes = [];
  // 北侧 4F 主体（13.5m）+ 大薄片挑檐；南侧 (+Z) 2F 低矮阅览翼（7.8m）
  const northMain = addUvBox(wrap, 0, -2.5, obb.length, obb.width * 0.58, 0, 13.5, creamWall, mats.roofCapMat, grayPierMat, highlightMeshes);
  const southLow = addUvBox(wrap, 0, 3.8, obb.length, obb.width * 0.44, 0, 7.8, creamWall, mats.roofCapMat, grayPierMat, highlightMeshes);
  const topEave = new THREE.Mesh(new THREE.BoxGeometry(obb.length + 0.8, 0.36, obb.width * 0.62 + 1.0), trimWhite);
  topEave.position.set(0.2, 13.65, -2.5);
  topEave.castShadow = true;
  const lowEave = new THREE.Mesh(new THREE.BoxGeometry(obb.length - 0.1, 0.34, obb.width * 0.46 + 0.6), trimWhite);
  lowEave.position.set(0.05, 7.95, 3.8);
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

  // 西立面 (-X，面向 019) 中部 2F–4F 外凸白色几何混凝土镂空花格窗幕（宽 5.5m × 高 9.5m，合批）
  const wx = -obb.length * 0.5 - 0.12;
  const latGeos = [];
  pushBox(latGeos, 0.55, 9.5, 0.36, wx, 8.2, -2.5 - 2.6);
  pushBox(latGeos, 0.55, 9.5, 0.36, wx, 8.2, -2.5 + 2.6);
  pushBox(latGeos, 0.62, 0.82, 5.75, wx, 3.30, -2.5);
  pushBox(latGeos, 0.55, 0.36, 5.5, wx, 12.85, -2.5);
  for (let lz = -2.5 - 1.7; lz <= -2.5 + 1.71; lz += 1.7) {
    pushBox(latGeos, 0.34, 9.1, 0.18, wx - 0.08, 8.2, lz);
  }
  for (let ly = 5.4; ly <= 11.2; ly += 1.9) {
    pushBox(latGeos, 0.34, 0.18, 5.1, wx - 0.08, ly, -2.5);
  }
  addMerged(wrap, latGeos, trimWhite);
  const latGlassMat = new THREE.MeshStandardMaterial({
    color: '#5a8ea6',
    roughness: 0.18,
    metalness: 0.22,
    emissive: '#224455',
    emissiveIntensity: 0.28,
  });
  const latBack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 9.0, 5.0), latGlassMat);
  latBack.position.set(wx + 0.18, 8.2, -2.5);
  wrap.add(latBack);

  return { bodyMesh: northMain, highlightMeshes, extraWallMat: creamWall };
}

// 11) 江阳路北 019医学院综合楼（7F 暖米黄马赛克水平挑带 + 旋转正南 +Z 四柱大门廊 + 屋顶 12m 银灰钢格构通信铁塔）
export function buildJybMedicalComplex019(bGroup, ring, obb, mats, darkPortalMat) {
  const beigeWall = cloneFacadeMat(mats.wallMat, '#cdc5a6', { cellWidth: 2.2, coolRatio: 0.28 });
  const bandMat = getCachedSolidMat('#d8d0b4', 0.78, 0.04);
  const brownPierMat = getCachedSolidMat('#7a6c5d', 0.82, 0.04);
  const darkRoofMat = getCachedSnowRoofMat('#2c2e30', 0.90);
  const whiteMat = getCachedSolidMat('#eeefe9', 0.72);
  const redBannerMat = getCachedSolidMat('#b82a26', 0.66);
  const towerSteelMat = getCachedSolidMat('#bfc6cc', 0.35, 0.72);
  const shedRoofMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#ebeae2', roughness: 0.45, metalness: 0.18, transparent: true, opacity: 0.90, side: THREE.DoubleSide }));

  const H = 25.2;
  const part = createExtrudedPart(ring, null, 0.85, H, { ...mats, wallMat: beigeWall, roofCapMat: darkRoofMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  for (let fl = 1; fl <= 6; fl += 1) {
    bGroup.add(createPerimeterBand(ring, fl * 3.6, 0.36, 0.52, bandMat));
  }
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.85, 0.55, getCachedSnowRoofMat('#d8d0b4', 0.78)));

  // 计算北墙最小局部 lz 用于紧贴布置白色弧形单车棚
  const cosA = Math.cos(-obb.angle);
  const sinA = Math.sin(-obb.angle);
  let minLz = Infinity;
  for (const [x, z] of ring) {
    const lz = (x - obb.cx) * sinA + (z - obb.cz) * cosA;
    if (lz < minLz) minLz = lz;
  }

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle; // 对齐 -13.9°
  bGroup.add(wrap);

  // 正南 (+Z) 1F 4 柱平顶大门廊 + 正红横幅 + 竖旗 + 1F 深褐砖柱 + 宽石台阶
  const sz = obb.width * 0.5 - 1.2;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.85, 4.4), bandMat);
  canopy.position.set(6.0, 4.6, sz + 2.0);
  canopy.castShadow = true;
  const banner = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.58, 0.12), redBannerMat);
  banner.position.set(6.0, 4.62, sz + 4.24);
  const steps = new THREE.Mesh(new THREE.BoxGeometry(17.4, 0.55, 5.2), brownPierMat);
  steps.position.set(6.0, 0.28, sz + 2.4);
  const door = new THREE.Mesh(new THREE.BoxGeometry(10.2, 3.4, 0.4), darkPortalMat);
  door.position.set(6.0, 1.9, sz + 0.1);
  wrap.add(canopy, banner, steps, door);
  for (const px of [-6.8, -2.4, 2.4, 6.8]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.78, 4.4, 0.78), brownPierMat);
    col.position.set(6.0 + px, 2.2, sz + 3.6);
    col.castShadow = true;
    const vFlag = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.2, 0.08), redBannerMat);
    vFlag.position.set(6.0 + px, 2.5, sz + 4.02);
    wrap.add(col, vFlag);
  }
  const f1PilGeos = [];
  for (let fx = -26; fx <= 26; fx += 6.5) {
    if (Math.abs(fx - 6.0) < 6.0) continue;
    pushBox(f1PilGeos, 0.58, 3.5, 0.32, fx, 1.8, sz + 0.2);
  }
  addMerged(wrap, f1PilGeos, brownPierMat);

  // 屋顶白色电梯机房 + 银白拼装水箱 + 精简通信铁塔
  const elevHouse = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 5.6), whiteMat);
  elevHouse.position.set(8.5, H + 1.6, -1.2);
  elevHouse.castShadow = true;
  const waterTank = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 3.2), towerSteelMat);
  waterTank.position.set(16.0, H + 1.1, -1.2);
  const roofSnowCapMat = getCachedSnowRoofMat('#e8ecef', 0.76);
  const elevHouseSnow = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.16, 5.7), roofSnowCapMat);
  elevHouseSnow.position.set(8.5, H + 3.28, -1.2);
  const waterTankSnow = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.16, 3.3), roofSnowCapMat);
  waterTankSnow.position.set(16.0, H + 2.28, -1.2);
  wrap.add(elevHouse, waterTank, elevHouseSnow, waterTankSnow);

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

  // 北墙外侧乳白色半透明弧形钢构车棚（紧贴北侧直墙，深 3.1m 让出 019北侧通道）
  const northEdge19 = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 18);
  if (northEdge19) {
    const ng = new THREE.Group();
    ng.position.set(northEdge19.mx, 0, northEdge19.mz);
    ng.rotation.y = northEdge19.rotY;
    const shedLen = Math.min(28.0, northEdge19.len - 4.0);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(shedLen + 0.8, 0.14, 3.1), getCachedSolidMat('#b4b6b8', 0.88));
    pad.position.set(0, 0.07, 1.65);
    pad.receiveShadow = true;
    const shedArch = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, shedLen, 14, 1, true, 0, Math.PI),
      shedRoofMat
    );
    shedArch.rotation.z = Math.PI * 0.5;
    shedArch.scale.set(1, 0.44, 1);
    shedArch.position.set(0, 2.38, 1.65);
    shedArch.castShadow = true;
    const spGeos = [];
    for (let sx = -shedLen * 0.46; sx <= shedLen * 0.46; sx += shedLen / 5) {
      pushBox(spGeos, 0.12, 2.32, 0.12, sx, 1.22, 0.45);
      pushBox(spGeos, 0.12, 2.32, 0.12, sx, 1.22, 2.85);
    }
    pushBox(spGeos, shedLen, 0.12, 0.12, 0, 2.38, 0.45);
    pushBox(spGeos, shedLen, 0.12, 0.12, 0, 2.38, 2.85);
    addMerged(ng, spGeos, towerSteelMat);
    ng.add(pad, shedArch);
    bGroup.add(ng);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: beigeWall };
}

// 12) 江阳路北 006办公楼（3F 10.8m 浅米白 + 灰角柱 + 深褐红四坡顶 + 正西 -X 平顶玻璃门廊）
export function buildJybOffice006(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const creamWall = cloneFacadeMat(mats.wallMat, '#eae8df', { cellWidth: 2.2, coolRatio: 0.35 });
  const grayTrim = getCachedSolidMat('#b6babd', 0.76, 0.04);
  const darkPlinth = getCachedSolidMat('#626568', 0.88);
  const burgundyRoofMat = roofPbr ? getCachedTileRoofMat('#6e3731', roofPbr) : getCachedSnowRoofMat('#6e3731', 0.82);

  const H = 10.8;
  const part = createExtrudedPart(ring, null, 0.78, H, { ...mats, wallMat: creamWall, plinthMat: darkPlinth });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  for (const fy of [3.6, 7.2]) {
    bGroup.add(createPerimeterBand(ring, fy, 0.24, 0.32, grayTrim));
  }
  bGroup.add(createPerimeterBand(ring, H - 0.08, 0.48, 0.78, grayTrim));

  const hip = createPolygonHipRoof(ring, obb, 2.6, burgundyRoofMat);
  hip.position.y = H + 0.12;
  bGroup.add(hip);

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 四角宽厚浅灰平滑壁柱
  const pilGeos = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pushBox(pilGeos, 1.05, H, 1.05, sx * (obb.length * 0.49), H * 0.5, sz * (obb.width * 0.48));
    }
  }
  addMerged(wrap, pilGeos, grayTrim);

  // 正西 (-X) 面向喷泉广场的 1 层灰白平顶玻璃入口门廊 + 蓝白“006|办公楼”牌
  const wx = -obb.length * 0.5;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.55, 10.6), grayTrim);
  canopy.position.set(wx - 1.8, 4.1, 0);
  canopy.castShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.2, 6.8), darkPortalMat);
  door.position.set(wx - 0.12, 1.8, 0);
  const steps = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.45, 11.4), darkPlinth);
  steps.position.set(wx - 2.1, 0.22, 0);
  const plaque = createSignMesh('办公楼|006', 'campus_blue_white', 2.2, 0.64, { transparent: false });
  plaque.rotation.y = -Math.PI * 0.5;
  plaque.position.set(wx - 0.16, 3.1, -obb.width * 0.34);
  wrap.add(canopy, door, steps, plaque);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, hip], extraWallMat: creamWall };
}

// 13) 江阳路北 038食堂（2F 大层高 10.0m 白色马赛克悬挑餐厅 + 橙紫渐变招牌 + 墨绿门帘 + 东墙室外楼梯与竖灯箱）
export function buildJybCanteen038(bGroup, ring, obb, mats, darkPortalMat) {
  const whiteTileWall = cloneFacadeMat(mats.wallMat, '#eef0ee', { cellWidth: 2.2, coolRatio: 0.4 });
  const trimWhite = getCachedSolidMat('#f2f3f1', 0.68, 0.04);
  const darkRoof = getCachedSnowRoofMat('#323438', 0.90);
  const curtainMat = new THREE.MeshStandardMaterial({ color: '#246652', roughness: 0.45, transparent: true, opacity: 0.62, side: THREE.DoubleSide });
  const concreteMat = getCachedSolidMat('#969a9e', 0.86);

  const H = 10.0;
  const part = createExtrudedPart(ring, null, 0.55, H, { ...mats, wallMat: whiteTileWall, roofCapMat: darkRoof });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.72, 0.48, trimWhite));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle; // 对齐 -14.9°
  bGroup.add(wrap);

  const sz = obb.width * 0.5;
  // 南面 2F 入口门厅挑檐（落地白方柱支撑）+ “路北校区学生餐厅”渐变招牌 + 墨绿透明门帘/玻璃门窗幕/台阶 + 左侧双圆舷窗
  const ovW = 32.0;
  const ovX = 11.0;
  const overhang = new THREE.Mesh(new THREE.BoxGeometry(ovW, 1.35, 2.35), trimWhite);
  overhang.position.set(ovX, 5.2, sz + 1.0);
  overhang.castShadow = true;
  const ovColGeos = [];
  for (let ci = 0; ci <= 5; ci += 1) {
    const cx = ovX - ovW * 0.46 + (ci / 5) * (ovW * 0.92);
    pushBox(ovColGeos, 0.42, 4.08, 0.42, cx, 2.48, sz + 1.72);
  }
  addMerged(wrap, ovColGeos, trimWhite);
  const banner = createSignMesh('路北校区学生餐厅', 'jyb_canteen_grad', ovW * 0.72, 1.44, { transparent: false });
  banner.position.set(ovX, 5.26, sz + 2.24);
  const door = new THREE.Mesh(new THREE.BoxGeometry(16.0, 3.4, 0.40), darkPortalMat);
  door.position.set(ovX, 1.8, sz - 0.06);
  const greenGlass = new THREE.Mesh(new THREE.BoxGeometry(15.2, 3.1, 0.14), new THREE.MeshStandardMaterial({ color: '#2b7862', roughness: 0.24, metalness: 0.34, emissive: '#103429', emissiveIntensity: 0.25 }));
  greenGlass.position.set(ovX, 1.75, sz + 0.14);
  const dMulGeos = [];
  for (let mx = -7.6; mx <= 7.61; mx += 1.9) pushBox(dMulGeos, 0.12, 3.18, 0.22, ovX + mx, 1.75, sz + 0.18);
  pushBox(dMulGeos, 15.4, 0.14, 0.22, ovX, 2.55, sz + 0.18);
  addMerged(wrap, dMulGeos, trimWhite);
  const curtain = new THREE.Mesh(new THREE.BoxGeometry(11.4, 2.4, 0.06), curtainMat);
  curtain.position.set(ovX, 1.38, sz + 0.28);
  const steps = new THREE.Mesh(new THREE.BoxGeometry(ovW * 0.98, 0.44, 2.6), concreteMat);
  steps.position.set(ovX, 0.22, sz + 1.30);
  steps.receiveShadow = true;
  const stepMid = new THREE.Mesh(new THREE.BoxGeometry(ovW * 0.98, 0.28, 0.55), concreteMat);
  stepMid.position.set(ovX, 0.14, sz + 2.86);
  stepMid.receiveShadow = true;
  const stepLow = new THREE.Mesh(new THREE.BoxGeometry(ovW * 0.98, 0.14, 0.55), concreteMat);
  stepLow.position.set(ovX, 0.07, sz + 3.40);
  stepLow.receiveShadow = true;
  wrap.add(overhang, banner, door, greenGlass, curtain, steps, stepMid, stepLow);
  for (const py of [3.0, 7.2]) {
    const porthole = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.35, 16), darkPortalMat);
    porthole.rotation.x = Math.PI / 2;
    porthole.position.set(-obb.length * 0.34, py, sz + 0.08);
    wrap.add(porthole);
  }

  // 东侧墙室外混凝土楼梯 + 扶手（含中间立柱）+ 2F门洞 + 水平拱形雨棚 + 竖向红底黄字“学生餐厅”灯箱
  // 注意：真实 SE 东外墙 ring[3]->ring[4] 位于局部 x≈31.01..31.62（非 OBB 东极值 34.43）
  const ex = 31.40;
  // 一体成形东侧混凝土楼梯+实心平台墩（消除踏步拼接缝与东侧面斜排阴影噪点）
  const stairShape = new THREE.Shape();
  stairShape.moveTo(-3.46, 0);
  stairShape.lineTo(7.90, 0);
  stairShape.lineTo(7.90, 4.86);
  stairShape.lineTo(4.82, 4.86);
  for (let si = 8; si >= 0; si -= 1) {
    const z0 = -3.46 + si * 0.92;
    const z1 = z0 + 0.92;
    const h = (si + 1) * 0.52;
    stairShape.lineTo(z1, h);
    stairShape.lineTo(z0, h);
  }
  stairShape.closePath();
  const stairGeo = new THREE.ExtrudeGeometry(stairShape, { depth: 2.20, bevelEnabled: false });
  stairGeo.rotateY(-Math.PI * 0.5);
  stairGeo.translate(ex + 2.20, 0, 0);
  const stairMesh = new THREE.Mesh(stairGeo, concreteMat);
  stairMesh.castShadow = true;
  stairMesh.receiveShadow = true;
  const landCap = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.24, 3.08), concreteMat);
  landCap.position.set(ex + 1.2, 4.97, 6.36);
  landCap.castShadow = true;
  landCap.receiveShadow = true;
  wrap.add(stairMesh, landCap);
  const eCanGeo = new THREE.CylinderGeometry(1.45, 1.45, 4.4, 12, 1, true, -Math.PI * 0.5, Math.PI);
  eCanGeo.rotateX(-Math.PI * 0.5);
  eCanGeo.scale(0.85, 0.34, 1);
  const eCanopy = new THREE.Mesh(eCanGeo, curtainMat);
  eCanopy.position.set(ex + 1.25, 7.34, 6.2);
  const eMetalGeos = [];
  pushBox(eMetalGeos, 0.12, 2.28, 0.12, ex + 2.22, 6.20, 4.7);
  pushBox(eMetalGeos, 0.12, 2.28, 0.12, ex + 2.22, 6.20, 7.7);
  pushBox(eMetalGeos, 0.12, 0.10, 4.4, ex + 2.22, 7.34, 6.2);
  pushBox(eMetalGeos, 0.08, 0.08, 3.4, ex + 2.22, 5.95, 6.2);
  pushBox(eMetalGeos, 0.06, 0.06, 3.4, ex + 2.22, 5.48, 6.2);
  pushBox(eMetalGeos, 0.06, 0.88, 0.06, ex + 2.22, 5.52, 6.2);
  pushBox(eMetalGeos, 2.28, 0.08, 0.08, ex + 1.08, 5.95, 7.85);
  pushBox(eMetalGeos, 2.28, 0.06, 0.06, ex + 1.08, 5.48, 7.85);
  pushBox(eMetalGeos, 0.06, 0.88, 0.06, ex + 1.15, 5.52, 7.85);
  pushBox(eMetalGeos, 0.08, 0.08, 7.38, ex + 2.20, 4.02, 1.55, -0.549, 0, 0);
  for (const [py, pz] of [[2.1, -1.6], [3.57, 0.8], [5.03, 3.2]]) {
    pushBox(eMetalGeos, 0.06, 1.05, 0.06, ex + 2.20, py - 0.52, pz);
  }
  addMerged(wrap, eMetalGeos, getCachedSolidMat('#5a6268', 0.50, 0.45));
  const eDoorCollar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.38, 2.85), trimWhite);
  eDoorCollar.position.set(ex + 0.01, 6.14, 6.2);
  const eDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.00, 1.72), getCachedSolidMat('#3c6876', 0.22, 0.38));
  eDoorGlass.position.set(ex + 0.08, 6.10, 6.2);
  const eDoorFrm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.12, 1.88), trimWhite);
  eDoorFrm.position.set(ex + 0.04, 6.10, 6.2);
  const vBox = createSignMesh('学生餐厅', 'jyb_canteen_vert', 1.15, 4.2, { transparent: false });
  vBox.rotation.y = Math.PI * 0.5;
  vBox.position.set(31.72, 6.2, 11.0);
  wrap.add(eCanopy, eDoorCollar, eDoorFrm, eDoorGlass, vBox);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteTileWall };
}

// =========================================================================
// 三、江阳路南校区旗舰建筑
// =========================================================================

// 14) 江阳路南 004老教学楼（裁平 2–3F 南门廊实墙 + 居中 lx=-2.35 四根枣红方柱门廊 + 7 段精准落位双坡深灰板岩瓦大屋顶！）
export function buildJynOldTeachingComplex(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  // Blender GLB 早返回分支：04 老教学楼（珍珠白墙灰石勒脚 + 7 段灰瓦坡顶按真实轮廓 + 南红砖柱礼仪门廊）
  const bl004 = getCachedBlenderModelSync('buildings', 'jyn_old_teaching_004');
  if (bl004?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);

    bl004.group.userData.noMerge = true;
    bl004.group.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      o.userData.noMerge = true;
      o.castShadow = o.material?.name !== 'shared_glass';
      o.receiveShadow = true;
    });
    wrap.add(bl004.group);

    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(obb.length + 2.0, 15.6, obb.width + 2.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(0, 7.8, 0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const pearlWallMat = cloneFacadeMat(mats.wallMat, '#eceee9', { cellWidth: 2.4, coolRatio: 0.22 });
  const charcoalTileMat = makeRoofMat(roofPbr, '#4a5058');
  const burgundyBrickMat = getCachedSolidMat('#6e2f2c', 0.82, 0.04);
  const whiteEaveMat = getCachedSolidMat('#f4f5f2', 0.68, 0.04);
  const deepStonePlinth = getCachedSolidMat('#63686d', 0.88);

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
  const part = createExtrudedPart(trimmedRing, null, 1.25, H, { ...mats, wallMat: pearlWallMat, plinthMat: deepStonePlinth });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(trimmedRing, H - 0.25, 0.52, 0.68, whiteEaveMat));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle; // 对齐 -6.1°
  bGroup.add(wrap);

  // 【核心修正】按实测局部坐标拆分为 7 段深青灰瓦双坡人字屋顶（彻底消除旧版翼顶外偏 13.1m 悬空！）
  // ① 中央东西向主楼屋顶（OBB 中心偏移 dv=+1.55，插入两侧南北翼脊下避免白山墙透出）
  const mainRoof = createGableRoof(98.4, 11.4, 3.15, charcoalTileMat, whiteEaveMat);
  mainRoof.position.set(0.25, H + 0.08, 0.35);
  wrap.add(mainRoof);

  // ② 西/东两条南北向长翼双坡顶（主脊 3.4m 高于中央脊与端翼脊）
  for (const [wx, wz, wl, ww] of [[-50.0, 3.10, 52.8, 13.1], [50.3, -3.40, 52.2, 12.5]]) {
    const nsRoof = createGableRoof(wl, ww, 3.4, charcoalTileMat, whiteEaveMat);
    nsRoof.rotation.y = Math.PI / 2;
    nsRoof.position.set(wx, H + 0.08, wz);
    wrap.add(nsRoof);
  }
  // ③ 四座东西端外凸短翼双坡顶（向内插入南北主脊，脊高 2.85m 彻底消除双脊折痕与错位）
  for (const [ex, ez, el, ew] of [
    [-61.7, -19.55, 22.4, 9.4],
    [-62.7, 23.85, 24.4, 11.4],
    [62.9, -24.0, 24.1, 11.1],
    [61.8, 19.35, 21.9, 10.6],
  ]) {
    const endRoof = createGableRoof(el, ew, 2.85, charcoalTileMat, whiteEaveMat);
    endRoof.position.set(ex, H + 0.06, ez);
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
  // Blender GLB 早返回分支：13 原图书馆（东 4F 白书库 + 2x4 西竖窗 + 南水平板外廊 + 西 1F 枣红压顶裙房）
  const bl013 = getCachedBlenderModelSync('buildings', 'jyn_old_library_013');
  if (bl013?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);

    bl013.group.userData.noMerge = true;
    bl013.group.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      o.userData.noMerge = true;
      o.castShadow = o.material?.name !== 'shared_glass';
      o.receiveShadow = true;
    });
    wrap.add(bl013.group);

    // 动态竖排金字「图 书 馆」：贴合主库西斜墙（墙线 (-3.01,11.98)->(-2.72,-6.62)，z=8.8 处墙 x≈-2.960，微转角平行墙线）
    const libSign = createSignMesh('图书馆', 'transparent_gold_vert', 1.8, 5.4, { transparent: true });
    libSign.rotation.y = -Math.PI * 0.5 - 0.0156;
    libSign.position.set(-3.13, 8.4, 8.8);
    libSign.userData.noMerge = true;
    wrap.add(libSign);

    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(obb.length, 15.4, obb.width), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(0, 7.7, 0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const pureWhiteWall = cloneFacadeMat(mats.wallMat, '#f2f3ef', { cellWidth: 2.2, coolRatio: 0.35 });
  const pureWhiteSolid = getCachedSolidMat('#f2f3ef', 0.72, 0.04);
  const burgundyMosaicMat = getCachedSolidMat('#7d2c28', 0.74, 0.04);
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
  const darkRoofMat = getCachedSnowRoofMat('#282b2f', 0.90);
  // ① 东侧 4F 主体书库（lx∈[-3, +31], lz∈[-9, +12], 34×21m, 高 14.4m）
  const mainStack = addUvBox(wrap, 14.0, 1.5, 34.0, 21.0, 0, 14.4, pureWhiteWall, darkRoofMat, grayPlinthMat, highlightMeshes);
  // 西山墙纯白大实墙（3 排 × 4 列窄竖条窗 + 竖向金字“图 书 馆”）
  const blankWest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 13.8, 21.1), pureWhiteSolid);
  blankWest.position.set(-3.12, 7.2, 1.5);
  wrap.add(blankWest);
  const libGlassMat = new THREE.MeshStandardMaterial({
    color: '#527e96',
    roughness: 0.20,
    metalness: 0.34,
    emissive: '#1b3140',
    emissiveIntensity: 0.18,
  });
  for (const wy of [5.4, 8.8, 12.2]) {
    for (let wi = -1.5; wi <= 1.5; wi += 1) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 0.65), libGlassMat);
      slit.position.set(-3.2, wy, 1.5 + wi * 2.8);
      const frm = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.10, 0.72), grayPlinthMat);
      frm.position.set(-3.22, wy, 1.5 + wi * 2.8);
      wrap.add(slit, frm);
    }
  }
  const libSign = createSignMesh('图书馆', 'transparent_gold_vert', 1.45, 5.4, { transparent: true });
  libSign.rotation.y = -Math.PI * 0.5;
  libSign.position.set(-3.45, 8.8, 9.2);
  wrap.add(libSign);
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

  // ② 西侧及西北环绕 1F 矮裙房（lx∈[-31, -3], lz∈[-18, +18], 高 4.2m）+ 深枣红马赛克压顶带 + 西向石材门框入口
  const lowWing = addUvBox(wrap, -17.0, 0, 28.0, 35.0, 0, 4.2, pureWhiteSolid, darkRoofMat, grayPlinthMat, highlightMeshes);
  const redBand = new THREE.Mesh(new THREE.BoxGeometry(28.6, 0.78, 35.6), burgundyMosaicMat);
  redBand.position.set(-17.0, 4.2, 0);
  redBand.castShadow = true;
  const skirtTrim = new THREE.Mesh(new THREE.BoxGeometry(28.9, 0.18, 35.9), pureWhiteSolid);
  skirtTrim.position.set(-17.0, 4.66, 0);
  wrap.add(redBand, skirtTrim);
  // 正西 (-X) 石材门框入口门厅（反光蓝灰玻璃门 + 细金属竖棂）
  const westFrame = new THREE.Mesh(new THREE.BoxGeometry(0.85, 3.8, 9.6), grayPlinthMat);
  westFrame.position.set(-31.1, 1.9, 4.0);
  const westDoor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.1, 8.2), libGlassMat);
  westDoor.position.set(-31.15, 1.65, 4.0);
  const wmGeos = [];
  for (const mz of [0.8, 2.4, 4.0, 5.6, 7.2]) pushBox(wmGeos, 1.0, 3.1, 0.10, -31.18, 1.65, mz);
  addMerged(wrap, wmGeos, pureWhiteSolid);
  wrap.add(westFrame, westDoor);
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
  const trimWhite = getCachedSolidMat('#f5f6f3', 0.66, 0.04);
  const mintGlassMat = makeGlassMat('#4e9086', '#1c3e39');

  const H = 14.4;
  const darkRoofMat = getCachedSnowRoofMat('#2c3034', 0.90);
  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: pureWhiteWall, roofCapMat: darkRoofMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.52, 1.15, trimWhite)); // 宽大外挑薄板平屋檐
  const highlightMeshes = [part.bodyMesh];

  const wrap = new THREE.Group();
  wrap.position.set(-169.0, 0, -153.0);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 精确落于 L 拐角 [-169, -153] 的西南 5F 镂空方框冠塔（内嵌柔和玻璃圆穹鼓座）
  const tx = 0;
  const tz = 0;
  const towerBody = new THREE.Mesh(new THREE.BoxGeometry(8.8, 15.2, 8.8), trimWhite);
  towerBody.position.set(tx, 7.6, tz);
  towerBody.castShadow = true;
  const crownTop = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.95, 9.2), trimWhite);
  crownTop.position.set(tx, 18.8, tz);
  crownTop.castShadow = true;
  const innerDrum = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 2.4, 18), mintGlassMat);
  innerDrum.position.set(tx, 16.4, tz);
  const innerDomeMat = applyRoofSnow(makeGlassMat('#4e9086', '#1c3e39'), { minUp: 0.35, maxUp: 0.78, strength: 0.88 });
  const innerDome = new THREE.Mesh(new THREE.SphereGeometry(2.6, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), innerDomeMat);
  innerDome.position.set(tx, 17.5, tz);
  wrap.add(towerBody, crownTop, innerDrum, innerDome);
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
// 17) 江阳路南 025教学楼（分体精雕：全轮廓 4F 14.4m 北双弧翼 + 南主楼抬升 7F 24.8m 退台 T 形玻璃冠 + 北正立面幕墙与门廊）
export function buildJynTeaching025(bGroup, ring, obb, mats, darkPortalMat) {
  const pearlWall = cloneFacadeMat(mats.wallMat, '#eff1ec', { cellWidth: 2.3, coolRatio: 0.35 });
  const charcoalBandMat = getCachedSolidMat('#464b52', 0.78, 0.04);
  const darkRoofMat = getCachedSnowRoofMat('#2c3034', 0.90);
  const tealGlassMat = makeGlassMat('#2d5852', '#142e2a');
  const whiteTrim = getCachedSolidMat('#f4f5f1', 0.68, 0.04);

  // 完整 14 顶点轮廓挤出 4F 14.4m，准确保留北双弧形退凹翼
  const lowH = 14.4;
  const part = createExtrudedPart(ring, null, 0.78, lowH, { ...mats, wallMat: pearlWall, roofCapMat: darkRoofMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, lowH - 0.1, 0.55, 0.45, whiteTrim));

  // 精确对齐南边缘直线 [-272.26, -50.58] -> [-214.08, -60.54]
  const sx1 = -272.26;
  const sz1 = -50.58;
  const sx2 = -214.08;
  const sz2 = -60.54;
  const dx = sx2 - sx1;
  const dz = sz2 - sz1;
  const southLen = Math.hypot(dx, dz);
  const southMidX = (sx1 + sx2) * 0.5;
  const southMidZ = (sz1 + sz2) * 0.5;
  const yaw = -Math.atan2(dz, dx); // 使局部 +X 沿南墙向东，局部 +Z 朝南外侧，局部 -Z 朝北内侧
  const mainD = 15.6; // 估算：南主楼进深 15.6m
  const mainH = 24.8; // 7F 主楼高度（估算）

  const wrap = new THREE.Group();
  wrap.position.set(southMidX, 0, southMidZ);
  wrap.rotation.y = yaw;
  bGroup.add(wrap);

  const highlightMeshes = [part.bodyMesh];
  // 南主楼 7F 上段自 lowH-0.05 起叠加至 mainH，彻底消除 1F–3F 与 4F 全轮廓共面 Z-fighting
  const mainBox = addUvBox(wrap, 0, -mainD * 0.5, southLen - 0.6, mainD, lowH - 0.05, mainH - lowH + 0.05, pearlWall, darkRoofMat, charcoalBandMat, highlightMeshes);
  const topCornice = new THREE.Mesh(new THREE.BoxGeometry(southLen + 0.4, 0.72, mainD + 0.8), whiteTrim);
  topCornice.position.set(0, mainH + 0.1, -mainD * 0.5);
  wrap.add(topCornice);
  // 屋顶白色退台冠体与中央 T 形墨绿玻璃竖槽
  const crown = new THREE.Mesh(new THREE.BoxGeometry(19.0, 3.2, 8.6), whiteTrim);
  crown.position.set(0, mainH + 1.65, -mainD * 0.5);
  crown.castShadow = true;
  const tStem = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.7, 9.0), tealGlassMat);
  tStem.position.set(0, mainH + 1.5, -mainD * 0.5);
  const tBar = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.9, 9.0), tealGlassMat);
  tBar.position.set(0, mainH + 2.45, -mainD * 0.5);
  wrap.add(crown, tStem, tBar);

  // 正南 (+Z) 双炭灰竖带 + 双粗白圆柱门洞（反光蓝灰玻璃门 + 细白门棂 + 入口铺装垫坪）
  for (const bx of [-16.5, 16.5]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(4.4, mainH - 0.8, 0.38), charcoalBandMat);
    band.position.set(bx, mainH * 0.5 + 0.3, 0.22);
    wrap.add(band);
  }
  const recess = new THREE.Mesh(new THREE.BoxGeometry(12.2, 6.8, 0.42), makeGlassMat('#4e7c90', '#1a3240'));
  recess.position.set(0, 3.6, 0.26);
  const doorMulGeos = [];
  for (const mx of [-4.2, -1.4, 1.4, 4.2]) pushBox(doorMulGeos, 0.12, 6.6, 0.48, mx, 3.6, 0.28);
  pushBox(doorMulGeos, 12.2, 0.18, 0.48, 0, 3.8, 0.28);
  addMerged(wrap, doorMulGeos, whiteTrim);
  const southApron = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.14, 4.6), getCachedSolidMat('#b4b8ba', 0.86));
  southApron.position.set(0, 0.07, 2.5);
  southApron.receiveShadow = true;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.9, 2.2), whiteTrim);
  lintel.position.set(0, 7.2, 0.8);
  lintel.castShadow = true;
  wrap.add(recess, southApron, lintel);
  for (const cx of [-3.6, 3.6]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 7.0, 14), whiteTrim);
    col.position.set(cx, 3.5, 1.3);
    col.castShadow = true;
    wrap.add(col);
  }

  // 北正立面 (-Z)：1F 门廊“教 学 楼” + 2F–5F 通高 13m 暗色玻璃幕墙区 + 两侧炭灰竖条
  const northGlass = new THREE.Mesh(new THREE.BoxGeometry(13.0, 15.0, 0.42), tealGlassMat);
  northGlass.position.set(0, 11.4, -mainD - 0.14);
  const nCanopy = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.68, 2.6), whiteTrim);
  nCanopy.position.set(0, 4.1, -mainD - 1.2);
  const nSign = createSignMesh('教 学 楼', 'stone_black_horiz', 6.4, 0.92, { transparent: false });
  nSign.rotation.y = Math.PI;
  nSign.position.set(0, 4.12, -mainD - 2.55);
  wrap.add(northGlass, nCanopy, nSign);
  for (const bx of [-8.2, 8.2]) {
    const nb = new THREE.Mesh(new THREE.BoxGeometry(2.4, mainH - 0.8, 0.36), charcoalBandMat);
    nb.position.set(bx, mainH * 0.5 + 0.3, -mainD - 0.12);
    wrap.add(nb);
  }

  return { bodyMesh: mainBox, highlightMeshes, extraWallMat: pearlWall };
}

// 18) 江阳路南 020原体育馆（重写：砖红色低坡金属双坡顶 + 东向粉褐山墙青绿玻璃幕墙与 5 开间锯齿折板雨篷 + 南北 1F 白平顶附房）
export function buildJynOldGym020(bGroup, obb, mats, darkPortalMat, roofPbr) {
  // Blender GLB 早返回分支：20 原体育馆（暗粉山墙框 + 青蓝玻璃五边形 + 正 ∧ 锯齿折板雨棚 + 红瓦坡顶）
  // Blender GLB 早返回分支：20 原体育馆（暗粉山墙框 + 青蓝玻璃五边形 + 正 ∧ 锯齿折板雨棚 + 红瓦坡顶）
  const bl020 = getCachedBlenderModelSync('buildings', 'jyn_old_gym_020');
  if (bl020?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);

    let dustyPinkMat = null;
    let brickRedRoofMat = null;
    let whitePlaster020 = null;
    bl020.group.userData.noMerge = true;
    bl020.group.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      o.userData.noMerge = true;
      o.castShadow = o.material?.name !== 'shared_glass';
      o.receiveShadow = true;
      const mname = o.material?.name;
      if (mname === 'shared_plaster_warm') {
        if (!dustyPinkMat) {
          dustyPinkMat = o.material.clone();
          dustyPinkMat.onBeforeCompile = o.material.onBeforeCompile;
          dustyPinkMat.customProgramCacheKey = o.material.customProgramCacheKey;
          dustyPinkMat.color.set('#c69a92'); // 暗粉灰泥山花外框（略提明度还原实拍粉灰泥）
          dustyPinkMat.name = 'gym020_dusty_pink';
        }
        o.material = dustyPinkMat;
      } else if (mname === 'shared_plaster') {
        if (!whitePlaster020) {
          whitePlaster020 = o.material.clone();
          whitePlaster020.onBeforeCompile = o.material.onBeforeCompile;
          whitePlaster020.customProgramCacheKey = o.material.customProgramCacheKey;
          whitePlaster020.color.setRGB(1.92, 2.06, 2.12); // 校成亮白抹灰墙身（保留贴图肌理与烘焙 AO）
          whitePlaster020.name = 'gym020_white_plaster';
        }
        o.material = whitePlaster020;
      } else if (mname === 'shared_roof_clay') {
        if (!brickRedRoofMat) {
          brickRedRoofMat = o.material.clone();
          brickRedRoofMat.onBeforeCompile = o.material.onBeforeCompile;
          brickRedRoofMat.customProgramCacheKey = o.material.customProgramCacheKey;
          // 橙红陶瓦漫反射贴图难乘出深砖红，去 map 改纯砖红乘色，保留瓦楞法线/粗糙度与烘焙、覆雪钩子
          brickRedRoofMat.map = null;
          brickRedRoofMat.color.set('#b84035');
          brickRedRoofMat.name = 'gym020_brick_red_roof';
          brickRedRoofMat.needsUpdate = true;
        }
        o.material = brickRedRoofMat;
      }
    });
    wrap.add(bl020.group);

    // 动态金「体」「育」「馆」三字：transparent_gold_vert 画布恰为 128x384（1:3），牌面取 1:3 使单字方正不拉伸；
    // 置于东凸翼前墙 ex=20.27 窗棂前 0.14m 净距处，三字牌面互不重叠
    const exFront = 20.27; // 东凸翼前墙局部 lx（GIS 实测 20.2684）
    // 视线朝 -X 时屏幕左方为 +Z、右方为 -Z，故 体 置 +Z、馆 置 -Z，使正视从左到右读作「体 育 馆」
    for (const [ch, cz] of [['体', 3.7], ['育', 0.0], ['馆', -3.7]]) {
      const s = createSignMesh(ch, 'transparent_gold_vert', 2.3, 6.9, { transparent: true });
      s.position.set(exFront + 0.28, 7.10, cz);
      s.rotation.y = Math.PI * 0.5;
      s.userData.noMerge = true;
      wrap.add(s);
    }

    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(obb.length + 5.0, 12.4, obb.width + 1.2), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(2.0, 6.2, 0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }

  const redMetalMat = makeRoofMat(roofPbr, '#b24a3e');
  const whiteWall = cloneFacadeMat(mats.wallMat, '#e9ebe6', { cellWidth: 2.2, coolRatio: 0.32 });
  const trimWhite = getCachedSolidMat('#eff0ec', 0.72, 0.04);
  const dustyPinkWall = getCachedSolidMat('#b28a84', 0.80, 0.04);
  const tealGlassMat = new THREE.MeshStandardMaterial({
    color: '#4f969e',
    emissive: '#1d464c',
    emissiveIntensity: 0.30,
    roughness: 0.16,
    metalness: 0.42,
  });
  const darkRoofMat = getCachedSnowRoofMat('#34373c', 0.90);
  const grayTrim = getCachedSolidMat('#7a8086', 0.82, 0.04);

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  const highlightMeshes = [];
  // 主馆（2F 8.4m + 砖红色低坡双坡金属屋顶 + 脊下高侧窗带）
  const mainHall = addUvBox(wrap, -1.5, 0, 35.0, 21.0, 0, 8.4, whiteWall, darkRoofMat, grayTrim, highlightMeshes);
  const redRoof = createGableRoof(33.8, 20.8, 3.2, redMetalMat, dustyPinkWall);
  redRoof.position.set(-1.5, 8.40, 0);
  wrap.add(redRoof);
  const clerestory = new THREE.Mesh(new THREE.BoxGeometry(33.5, 0.85, 21.3), tealGlassMat);
  clerestory.position.set(-1.5, 7.6, 0);
  wrap.add(clerestory);

  // 东向 (+X) 主入口：单体五边形青蓝绿玻璃山墙幕墙（背嵌 mainHall，前面 x=16.26 越过山墙外皮 16.10）+ 坡顶封边压条
  const ex = 16.0;
  const gGlassShape = new THREE.Shape();
  gGlassShape.moveTo(-6.6, 0);
  gGlassShape.lineTo(6.6, 0);
  gGlassShape.lineTo(6.6, 4.4);
  gGlassShape.lineTo(0, 6.85);
  gGlassShape.lineTo(-6.6, 4.4);
  gGlassShape.closePath();
  const gGlassGeo = new THREE.ExtrudeGeometry(gGlassShape, { depth: 0.24, bevelEnabled: false });
  gGlassGeo.rotateY(Math.PI * 0.5);
  const gGlass = new THREE.Mesh(gGlassGeo, tealGlassMat);
  gGlass.position.set(16.02, 4.05, 0);
  wrap.add(gGlass);
  const gmGeos = [];
  for (const gz of [-6.6, -4.4, -2.2, 0, 2.2, 4.4, 6.6]) {
    const topH = 6.85 - Math.abs(gz) * (2.45 / 6.6);
    pushBox(gmGeos, 0.12, topH, 0.12, 16.26, 4.05 + topH * 0.5, gz);
  }
  for (const gy of [4.1, 5.5, 6.9, 8.35]) {
    pushBox(gmGeos, 0.12, 0.12, 13.3, 16.26, gy, 0);
  }
  pushBox(gmGeos, 0.24, 0.22, 11.6, 16.16, 10.0, -5.55, -0.281, 0, 0);
  pushBox(gmGeos, 0.24, 0.22, 11.6, 16.16, 10.0, 5.55, 0.281, 0, 0);
  addMerged(wrap, gmGeos, trimWhite);

  const canopyGeos = [];
  const postGeos = [];
  for (let bi = 0; bi < 5; bi += 1) {
    const cz = -8.4 + bi * 4.2;
    pushBox(canopyGeos, 3.8, 0.24, 2.35, ex + 1.9, 3.9, cz - 1.05, 0.28, 0, 0);
    pushBox(canopyGeos, 3.8, 0.24, 2.35, ex + 1.9, 3.9, cz + 1.05, -0.28, 0, 0);
  }
  for (const pz of [-10.5, -6.3, -2.1, 2.1, 6.3, 10.5]) {
    pushBox(postGeos, 0.24, 3.85, 0.24, ex + 3.45, 1.92, pz);
  }
  addMerged(wrap, canopyGeos, trimWhite);
  addMerged(wrap, postGeos, grayTrim);
  const eastDoor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.05, 3.8), tealGlassMat);
  eastDoor.position.set(ex + 0.08, 1.56, 0);
  const edFrmGeos = [];
  for (const dz of [-1.9, 1.9]) pushBox(edFrmGeos, 0.34, 3.12, 0.18, ex + 0.10, 1.56, dz);
  for (const dz of [-0.65, 0.65]) pushBox(edFrmGeos, 0.34, 3.12, 0.12, ex + 0.10, 1.56, dz);
  pushBox(edFrmGeos, 0.34, 0.18, 3.92, ex + 0.10, 3.12, 0);
  addMerged(wrap, edFrmGeos, trimWhite);
  const apron = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.20, 10.6), grayTrim);
  apron.position.set(ex + 2.1, 0.10, 0);
  apron.receiveShadow = true;
  wrap.add(eastDoor, apron);

  // 南、北两侧均增设 1F 4.0m 白色平顶附房
  for (const szSide of [-1, 1]) {
    addUvBox(wrap, -1.5, szSide * 13.8, 30.0, 6.2, 0, 4.0, whiteWall, darkRoofMat, grayTrim, highlightMeshes);
  }
  return { bodyMesh: mainHall, highlightMeshes, extraWallMat: whiteWall };
}

// 19) 江阳路南 036食堂（移除错误亮红栏杆：东立面白砖方柱门廊 + 白/灰实心混凝土栏板楼梯 + NE 4F 白砖梯塔 + 屋顶太阳能板）
export function buildJynCanteen036(bGroup, ring, obb, mats, darkPortalMat) {
  const mosaicWhiteWall = cloneFacadeMat(mats.wallMat, '#eaedea', { cellWidth: 2.2, coolRatio: 0.42 });
  const grayBandMat = getCachedSolidMat('#9ea4aa', 0.78, 0.04);
  const darkRoofMat = getCachedSnowRoofMat('#323539', 0.90);
  const solarMat = getCachedSolidMat('#284b76', 0.30, 0.55);
  const trimWhite = getCachedSolidMat('#f2f3f1', 0.70, 0.04);

  const H = 10.8;
  const part = createExtrudedPart(ring, null, 0.55, H, { ...mats, wallMat: mosaicWhiteWall, roofCapMat: darkRoofMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 3.8, 0.52, 0.45, grayBandMat));
  bGroup.add(createPerimeterBand(ring, 7.4, 0.52, 0.45, grayBandMat));
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.78, 0.48, trimWhite));

  const eastWrap = new THREE.Group();
  eastWrap.position.set(-255.9, 0, 105.6);
  eastWrap.rotation.y = Math.atan2(11.6, 52.6);
  bGroup.add(eastWrap);

  // 东立面 1F 白砖方柱门廊 + 036 铭牌
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.65, 16.5), trimWhite);
  canopy.position.set(1.6, 4.1, -2.0);
  canopy.castShadow = true;
  const pGeos = [];
  for (const pz of [-9.4, -4.6, 0.6, 5.4]) {
    pushBox(pGeos, 0.46, 3.9, 0.46, 2.9, 1.95, pz);
  }
  addMerged(eastWrap, pGeos, trimWhite);
  const entryGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.4, 11.4), darkPortalMat);
  entryGlass.position.set(0.1, 1.85, -2.0);
  const steps = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.4, 17.5), grayBandMat);
  steps.position.set(1.9, 0.2, -2.0);
  const plaque = createSignMesh('食堂|036', 'campus_blue_white', 2.4, 0.68, { transparent: false });
  plaque.rotation.y = Math.PI * 0.5;
  plaque.position.set(3.36, 4.12, -2.0);
  eastWrap.add(canopy, entryGlass, steps, plaque);

  // 入口南侧贴墙室外混凝土楼梯 + 白/灰实心混凝土栏板（无亮红栏杆）
  const stGeos = [];
  for (let si = 0; si < 7; si += 1) {
    const sh = 0.5 + si * 0.48;
    const sz = 14.0 - si * 1.15;
    pushBox(stGeos, 2.6, sh, 1.2, 1.4, sh * 0.5, sz);
  }
  addMerged(eastWrap, stGeos, grayBandMat);
  const parapetRail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.05, 9.2), trimWhite);
  parapetRail.position.set(2.65, 2.68, 10.6);
  parapetRail.rotation.x = -0.38;
  eastWrap.add(parapetRail);

  // 东北角 4F 白砖楼梯间塔楼（高出主屋顶 +3.2m）+ 屋顶太阳能板
  const neTower = addUvBox(eastWrap, -5.0, -21.0, 7.6, 8.2, H - 0.1, 3.2, mosaicWhiteWall, darkRoofMat, trimWhite);
  neTower.castShadow = true;
  const panelGeos = [];
  for (let pz = -14; pz <= 14; pz += 6.5) {
    for (let px = -14; px <= -32; px -= 5.5) {
      pushBox(panelGeos, 1.9, 0.10, 1.5, px, H + 0.8, pz, 0, 0, -0.45);
    }
  }
  if (panelGeos.length) addMerged(eastWrap, panelGeos, solarMat);
  else {
    const sArr = [];
    for (let pz = -14; pz <= 14; pz += 6.5) pushBox(sArr, 2.0, 0.10, 1.5, -18, H + 0.8, pz, 0, 0, -0.45);
    addMerged(eastWrap, sArr, solarMat);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: mosaicWhiteWall };
}

// 19) 文汇路 017田园餐厅（对照文汇路官方 2.5D 仿真三维底图、34_音乐楼_360.jpg 与实测 10 顶点 C/L 形轮廓精雕）
// - 2–3 层阶梯式平屋顶餐饮综合楼（主翼 H=8.2m + 西北翼局部抬升至 3F 10.6m，钢蓝灰平屋顶配清晰白色女儿墙压顶）；
// - 冷调浅灰白框架立面 + 白色层间水平窗台腰线与立柱 + 东向内合院绿化庭院采光长窗；
// - 西南凸出角块正南（+Z 朝生科礼堂南横道）：2.5D 底图标志性浅砖红/粉陶红单层微坡大门廊雨篷 + 6 根白色方柱 + 宽大花岗岩台阶 + 招牌“田园餐厅”（招牌样式估算）。
export function buildWenhuiluTianyuanCanteen(bGroup, ring, obb, mats, darkPortalMat) {
  const stuccoWhiteWall = cloneFacadeMat(mats.wallMat, '#dce1e4', { cellWidth: 2.3, coolRatio: 0.45 });
  const roofSteelBlueMat = getCachedSnowRoofMat('#8b97a8', 0.84, 0.08);
  const parapetWhiteMat = getCachedSolidMat('#e3e7ec', 0.72, 0.04);
  const terracottaPorchMat = getCachedSnowRoofMat('#ba7072', 0.78, 0.05);
  const warmTimberMat = getCachedSnowRoofMat('#7a543c', 0.80, 0.04);
  const stepStoneMat = getCachedSolidMat('#c4c8cc', 0.82, 0.04);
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
