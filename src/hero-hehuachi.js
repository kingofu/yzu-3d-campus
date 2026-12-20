// 荷花池校区五大旗舰建筑真朝向实景精雕模块：
// 1) 005教学主楼（正北 -Z 朝向中心广场，-1.8° 精对齐 48 顶点轮廓 + 4 座独立 6F 角塔 + 双 3F 报告厅 + 4 处端门厅 + 二层宏伟大台阶）
// 2) 002逸夫图书馆（正西 -X 朝向中心广场与铜鼎，三顶红檐 + 双棕红大圆柱 + 3F 蓝绿玻璃中庭 + 东 5F 悬挑菱形窗书库）
// 3) 001大学生活动中心（正东 +X 隔广场对望逸夫图书馆，冷灰白 6F 双牛腿大挑檐翼 + 4 圆柱红顶大门廊 + 蓝绿玻璃竖带）
// 4) 004行政楼（正东 +X 正对校训石与东门，王字 37 顶点平面 + 三联红顶门廊 + 湛蓝幕墙 + 酒红菱形校徽 + 揚州大學 + 三座 6F 镂空框廊红顶塔亭）
// 5) 018体育馆（南 +Z 展翼深灰大悬挑主馆双大台阶 + 东 +X 114m 运动场双白塔阶梯看台、10 对竖窗与南塔竖挂金色“体 育 馆”）
import * as THREE from 'three';
import {
  getCurtainWallTexture,
  getFacadeTextures,
  getRoofTexture,
  getSkylightGridTexture,
  getStoneTexture,
} from './textures.js';
import {
  addUvBox,
  applyGroundContactAO,
  cloneFacadeMat,
  createExtrudedPart,
  createHipRoof,
  createPerimeterBand,
  createSignMesh,
  shapeFromRing,
} from './hero-helpers.js';

function makeBrickRedRoofMat(roofPbr, color = '#b84838') {
  return new THREE.MeshStandardMaterial({
    map: getRoofTexture(color),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.09,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.85,
    metalness: 0.05,
  });
}

function makeTealGlassMat(tint = '#458a94', emissive = '#1c4249') {
  return new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture(tint),
    emissive,
    emissiveIntensity: 0.14,
    roughness: 0.14,
    metalness: 0.46,
    envMapIntensity: 1.9,
  });
}

// 1) 荷花池 005教学主楼（正北 -Z，以 (188.0, -106.0) 为原点绕 Y 旋转 +1.8° 严格贴合 48 顶点基座）
export function buildHehuachiMainTowerComplex(bGroup, ring, mats, darkPortalMat, roofPbr, stoneBump) {
  const rusticatedPlinthMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#7d7a74'),
    bumpMap: stoneBump,
    bumpScale: 0.08,
    roughness: 0.92,
  }), 1.65, 0.72);
  const redTileMat = makeBrickRedRoofMat(roofPbr, '#b84838');
  const curtainGlassMat = makeTealGlassMat('#4a8d96', '#1e464d');
  const porticoGraniteMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#8d5b4c'),
    bumpMap: stoneBump,
    bumpScale: 0.06,
    roughness: 0.72,
    metalness: 0.08,
  }), 2.6, 0.72);
  const creamTrimMat = new THREE.MeshStandardMaterial({ color: '#e3dfd5', roughness: 0.74 });
  const silverMetalMat = new THREE.MeshStandardMaterial({ color: '#c4cbd0', roughness: 0.3, metalness: 0.75 });
  const coolCreamWall = cloneFacadeMat(mats.wallMat, '#e6e3da', { cellWidth: 2.4, coolRatio: 0.35 });

  // 全楼 1.65m 粗凿蘑菇石基座（严格沿 48 顶点实测轮廓）
  const plinthShape = shapeFromRing(ring);
  const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, { depth: 1.65, bevelEnabled: false, curveSegments: 1 });
  plinthGeo.rotateX(-Math.PI / 2);
  const plinthMesh = new THREE.Mesh(plinthGeo, rusticatedPlinthMat);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  bGroup.add(plinthMesh);

  // 局部旋转坐标系：u 向东(+X)、v 向南(+Z)，倾角 -1.8°（绕 Y 旋转 +0.0314 rad）
  const wrap = new THREE.Group();
  wrap.position.set(188.0, 0, -106.0);
  wrap.rotation.y = (1.8 * Math.PI) / 180;
  bGroup.add(wrap);

  const highlightMeshes = [];
  const addBox = (u, v, w, d, y0, h, mat = coolCreamWall) =>
    addUvBox(wrap, u, v, w, d, y0, h, mat, mats.roofCapMat, mats.plinthMat, highlightMeshes);

  // ① 中轴 12 层阶梯主塔（u∈[-21.8, 22.6], v∈[-13.8, 14.5]；北缘内退形成 U 型礼仪前庭）
  const mainTower = addBox(0.4, 0.35, 44.2, 28.2, 1.65, 34.4); // 1–10F 至 36.05m
  addBox(0.4, 0.35, 32.0, 22.0, 36.05, 3.6);                   // 11F 退台至 39.65m
  addBox(0.4, 0.35, 24.0, 16.0, 39.65, 4.5);                   // 12F 塔冠至 44.15m
  const crownRoof = createHipRoof(22.2, 14.4, 2.2, redTileMat);
  crownRoof.position.set(0.4, 44.15, 0.35);
  const mechPent = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.0, 6.2), creamTrimMat);
  mechPent.position.set(0.4, 46.2, 0.35);
  mechPent.castShadow = true;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.17, 6.5, 8), silverMetalMat);
  mast.position.set(0.4, 50.2, 0.35);
  wrap.add(crownRoof, mechPent, mast);

  // 中轴北立面竖向壁柱肋条 + 12F 塔冠 5 条细长竖窗
  for (let i = -5; i <= 5; i += 1) {
    if (Math.abs(i) <= 1) continue;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.68, 34.0, 0.68), creamTrimMat);
    rib.position.set(0.4 + i * 3.8, 18.7, -13.9);
    rib.castShadow = true;
    wrap.add(rib);
  }
  for (let i = -2; i <= 2; i += 1) {
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.9, 0.28), darkPortalMat);
    slit.position.set(0.4 + i * 2.4, 41.9, -7.72);
    wrap.add(slit);
  }

  // 北立面 3–10F 蓝绿反光玻璃竖轴 + 10F T 字形横向玻璃带
  const glassShaft = new THREE.Mesh(new THREE.BoxGeometry(8.8, 25.4, 0.55), curtainGlassMat);
  glassShaft.position.set(0.4, 23.0, -14.0);
  const glassCrownT = new THREE.Mesh(new THREE.BoxGeometry(15.6, 3.3, 0.65), curtainGlassMat);
  glassCrownT.position.set(0.4, 34.0, -14.1);
  wrap.add(glassShaft, glassCrownT);

  // 北立面跨越 U 型前庭的宏伟直通二层花岗岩大台阶（宽 16m，爬升至 y=3.8m）+ 暖棕红四方柱大门廊
  const stairSteps = 8;
  for (let si = 0; si < stairSteps; si += 1) {
    const frac = (si + 1) / stairSteps;
    const stH = 3.8 * frac;
    const stD = 10.4 - si * 0.92;
    const st = new THREE.Mesh(new THREE.BoxGeometry(16.2, stH, stD), rusticatedPlinthMat);
    st.position.set(0.4, stH * 0.5, -14.0 - stD * 0.5);
    st.receiveShadow = true;
    wrap.add(st);
  }
  for (const sx of [-8.2, 8.2]) {
    const stairRail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.4, 10.6), creamTrimMat);
    stairRail.position.set(0.4 + sx, 2.2, -19.2);
    stairRail.rotation.x = 0.28;
    stairRail.castShadow = true;
    wrap.add(stairRail);
  }
  const podiumDeck = new THREE.Mesh(new THREE.BoxGeometry(19.6, 3.8, 5.4), rusticatedPlinthMat);
  podiumDeck.position.set(0.4, 1.9, -16.4);
  podiumDeck.receiveShadow = true;
  const porticoFascia = new THREE.Mesh(new THREE.BoxGeometry(17.4, 2.2, 5.0), porticoGraniteMat);
  porticoFascia.position.set(0.4, 9.8, -16.4);
  porticoFascia.castShadow = true;
  wrap.add(podiumDeck, porticoFascia);
  for (const px of [-7.0, -2.5, 2.5, 7.0]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.15, 6.2, 1.15), porticoGraniteMat);
    pier.position.set(0.4 + px, 6.7, -18.2);
    pier.castShadow = true;
    wrap.add(pier);
  }
  // 门廊两侧砖红坡瓦挑檐 + 中段平顶檐口
  for (const side of [-1, 1]) {
    const sideEave = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.95, 2.1), redTileMat);
    sideEave.position.set(0.4 + side * 6.0, 11.0, -18.3);
    sideEave.rotation.x = -0.32;
    sideEave.castShadow = true;
    wrap.add(sideEave);
  }
  const mainDoor = new THREE.Mesh(new THREE.BoxGeometry(10.0, 4.4, 0.45), darkPortalMat);
  mainDoor.position.set(0.4, 6.0, -13.95);
  wrap.add(mainDoor);

  // 南立面凸出楼梯服务核（u∈[-6.8, 9.3], v∈[14.2, 33.5]）
  addBox(1.2, 23.6, 16.0, 19.0, 1.65, 30.0);

  // ② 东西对称 5 层内连接翼（高 18.5m，北侧靠中轴前庭内角设砖红坡顶门厅）
  const innerSpecs = [
    { u: -31.8, v: -2.0, w: 20.6, d: 48.6, side: -1, porchU: -24.5 },
    { u: 33.4, v: -2.0, w: 22.2, d: 48.6, side: 1, porchU: 25.5 },
  ];
  for (const is of innerSpecs) {
    addBox(is.u, is.v, is.w, is.d, 1.65, 16.85);
    for (let k = -3; k <= 3; k += 1) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.44, 16.4, 0.5), creamTrimMat);
      fin.position.set(is.u + k * 2.8, 10.1, is.v - is.d * 0.5 - 0.18);
      wrap.add(fin);
    }
    // 靠中轴 U 型前庭内侧的 1 层红瓦坡顶侧门厅（对照 4_中央广场_360.jpg）
    const pBox = new THREE.Mesh(new THREE.BoxGeometry(7.8, 4.2, 3.8), creamTrimMat);
    pBox.position.set(is.porchU, 3.2, -27.2);
    pBox.castShadow = true;
    const pRoof = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.15, 2.3), redTileMat);
    pRoof.position.set(is.porchU, 5.55, -28.4);
    pRoof.rotation.x = -0.36;
    pRoof.castShadow = true;
    const pDoor = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.1, 0.36), darkPortalMat);
    pDoor.position.set(is.porchU, 2.7, -29.15);
    wrap.add(pBox, pRoof, pDoor);
  }

  // ③ 四座独立 6 层端角塔楼（NW / SW / NE / SE，高 22.2m，中间留出 3F 报告厅通透视线）
  const cornerTowers = [
    { u: -50.8, v: -18.3, w: 17.4, d: 15.6 }, // NW
    { u: -49.1, v: 15.0, w: 14.2, d: 16.0 },  // SW
    { u: 52.6, v: -19.5, w: 16.2, d: 15.2 },  // NE
    { u: 52.0, v: 14.1, w: 15.0, d: 16.4 },   // SE
  ];
  for (const ct of cornerTowers) {
    addBox(ct.u, ct.v, ct.w, ct.d, 1.65, 20.55);
    const tRoof = createHipRoof(ct.w - 1.4, ct.d - 1.4, 2.1, redTileMat);
    tRoof.position.set(ct.u, 22.2, ct.v);
    wrap.add(tRoof);
  }

  // ④ 东西对称 3 层报告厅翼（高 13.2m，底层 4 柱敞廊 + 蓝绿玻璃转角楼梯 + 阶梯红坡顶 + 4 座端面红顶门厅）
  const audSpecs = [
    { u: -56.6, v: -1.8, w: 28.6, d: 17.4, side: -1, endU: -71.0, porchU: -60.2 },
    { u: 59.3, v: -3.1, w: 29.2, d: 17.6, side: 1, endU: 73.9, porchU: 62.6 },
  ];
  for (const aud of audSpecs) {
    // 2–3F 报告厅主体 + 1F 内凹底层开放柱廊
    addBox(aud.u, aud.v, aud.w, aud.d, 4.6, 8.6);
    addBox(aud.u - aud.side * 1.4, aud.v, aud.w - 3.0, aud.d - 1.6, 1.65, 3.0);
    for (let ci = -1.5; ci <= 1.5; ci += 1) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.85, 3.1, 0.85), creamTrimMat);
      col.position.set(aud.endU - aud.side * 0.6, 3.15, aud.v + ci * 4.4);
      col.castShadow = true;
      wrap.add(col);
    }
    const audRoof = createHipRoof(aud.w - 1.6, aud.d - 1.6, 2.4, redTileMat);
    audRoof.position.set(aud.u, 13.2, aud.v);
    wrap.add(audRoof);
    // 端头南北转角 2–3F 蓝绿玻璃楼梯幕墙
    for (const vSide of [-1, 1]) {
      const sg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 8.8, 2.8), curtainGlassMat);
      sg.position.set(aud.endU, 8.6, aud.v + vSide * (aud.d * 0.5 - 2.0));
      wrap.add(sg);
      // 夹在报告厅与 6F 角塔之间的 4 座红瓦坡顶端部门厅（对照 005教学主楼_01.jpg）
      const epBox = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.0, 5.4), creamTrimMat);
      epBox.position.set(aud.porchU, 3.2, aud.v + vSide * (aud.d * 0.5 + 2.2));
      epBox.castShadow = true;
      const epRoof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 5.6), redTileMat);
      epRoof.position.set(aud.porchU + aud.side * 2.4, 5.3, aud.v + vSide * (aud.d * 0.5 + 2.2));
      epRoof.rotation.z = -aud.side * 0.38;
      epRoof.castShadow = true;
      const epDoor = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.9, 3.2), darkPortalMat);
      epDoor.position.set(aud.porchU + aud.side * 2.65, 2.7, aud.v + vSide * (aud.d * 0.5 + 2.2));
      wrap.add(epBox, epRoof, epDoor);
    }
  }

  return { bodyMesh: mainTower, highlightMeshes, extraWallMat: coolCreamWall };
}

// 2) 荷花池 002逸夫图书馆（正西 -X 面向中央广场与铜鼎，三顶红檐大圆柱玻璃中庭 + 东 5F 悬挑菱形窗书库）
export function buildHehuachiYifuLibrary(bGroup, ring, mats, darkPortalMat, roofPbr, stoneBump) {
  const redTileMat = makeBrickRedRoofMat(roofPbr, '#bd4c3b');
  const terracottaMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#b88278'),
    bumpMap: stoneBump,
    bumpScale: 0.06,
    roughness: 0.82,
  }), 2.4, 0.72);
  const brownGraniteMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#7c4d42'),
    bumpMap: stoneBump,
    bumpScale: 0.05,
    roughness: 0.68,
    metalness: 0.08,
  }), 2.6, 0.74);
  const creamGridWall = cloneFacadeMat(mats.wallMat, '#dcd8cd', { cellWidth: 2.2, coolRatio: 0.4 });
  const creamTrimMat = new THREE.MeshStandardMaterial({ color: '#e5e1d6', roughness: 0.72 });
  const darkBaseMat = new THREE.MeshStandardMaterial({ color: '#5c5a57', roughness: 0.88 });
  const tealGlassMat = makeTealGlassMat('#438791', '#1a3f46');
  const silverRailMat = new THREE.MeshStandardMaterial({ color: '#d0d5d8', roughness: 0.35, metalness: 0.68 });

  // 底层基座严格沿 36 顶点实测轮廓
  const plinthShape = shapeFromRing(ring);
  const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, { depth: 0.9, bevelEnabled: false, curveSegments: 1 });
  plinthGeo.rotateX(-Math.PI / 2);
  const plinthMesh = new THREE.Mesh(plinthGeo, darkBaseMat);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  bGroup.add(plinthMesh);

  // 局部旋转坐标系（原点 291.0, -211.9，倾角 -2.0°）
  const wrap = new THREE.Group();
  wrap.position.set(291.0, 0, -211.9);
  wrap.rotation.y = (2.0 * Math.PI) / 180;
  bGroup.add(wrap);

  const highlightMeshes = [];
  const addBox = (u, v, w, d, y0, h, mat = creamGridWall) =>
    addUvBox(wrap, u, v, w, d, y0, h, mat, mats.roofCapMat, darkBaseMat, highlightMeshes);

  // ① 西半段：礼仪主馆（u∈[-59.2, +6.5], v∈[-31.2, +31.2]）
  // 中央后退大厅主块（向东内凹 6.8m 形成壮观西向中庭）
  const mainBody = addBox(-23.0, 0.0, 58.6, 32.0, 0.9, 18.8);
  // 南北两座突出陶红端翼（西缘直抵 u=-59.2）
  for (const side of [-1, 1]) {
    const vz = side * 23.2;
    addBox(-26.4, vz, 65.4, 15.6, 0.9, 19.2, terracottaMat);
    // 翼楼正西立面（u=-59.2）：倒 L 形蓝绿玻璃窗带 + 白色传统方格花窗 + 鲜砖红梯形雨披
    const glassLVert = new THREE.Mesh(new THREE.BoxGeometry(0.42, 13.0, 2.8), tealGlassMat);
    glassLVert.position.set(-59.25, 11.2, vz + side * 4.8);
    const glassLTop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.8, 12.2), tealGlassMat);
    glassLTop.position.set(-59.25, 17.0, vz);
    const latticeBg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.6, 4.6), darkPortalMat);
    latticeBg.position.set(-59.25, 11.8, vz - side * 1.2);
    const latticeFrame = new THREE.Mesh(new THREE.BoxGeometry(0.48, 4.9, 4.9), creamTrimMat);
    latticeFrame.position.set(-59.15, 11.8, vz - side * 1.2);
    // 传统白花格十字棂条
    const latH = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.36, 4.6), creamTrimMat);
    latH.position.set(-59.35, 11.8, vz - side * 1.2);
    const latV = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.6, 0.36), creamTrimMat);
    latV.position.set(-59.35, 11.8, vz - side * 1.2);
    // 鲜砖红坡瓦小雨披
    const wingHood = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 7.6), redTileMat);
    wingHood.position.set(-60.1, 14.7, vz - side * 1.2);
    wingHood.rotation.z = 0.42;
    wingHood.castShadow = true;
    wrap.add(glassLVert, glassLTop, latticeFrame, latticeBg, latH, latV, wingHood);

    // 每翼顶部砖红四坡屋顶
    const wingRoof = createHipRoof(62.0, 14.0, 2.2, redTileMat);
    wingRoof.position.set(-26.4, 20.1, vz);
    wrap.add(wingRoof);
  }

  // 中央礼仪主馆屋顶砖红四坡顶 + 标志性浅米灰镂空门式建筑装饰框
  const centerRoof = createHipRoof(54.0, 29.0, 2.6, redTileMat);
  centerRoof.position.set(-23.0, 19.7, 0);
  wrap.add(centerRoof);
  const crownTop = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.3, 18.0), creamTrimMat);
  crownTop.position.set(-48.5, 24.4, 0);
  crownTop.castShadow = true;
  wrap.add(crownTop);
  for (const cz of [-8.2, 8.2]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1.4, 4.6, 1.4), creamTrimMat);
    leg.position.set(-48.5, 21.8, cz);
    leg.castShadow = true;
    wrap.add(leg);
  }

  // 西立面中央深凹中庭：双巨型暖棕红花岗岩圆柱 + 通长砖红大挑檐 + “逸夫图书馆”金边深棕牌匾
  for (const cz of [-7.4, 7.4]) {
    const colBase = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 1.1, 18), darkBaseMat);
    colBase.position.set(-58.0, 1.45, cz);
    const giantCol = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.98, 12.2, 20), brownGraniteMat);
    giantCol.position.set(-58.0, 8.0, cz);
    giantCol.castShadow = true;
    const colCap = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 0.96, 0.7, 18), darkBaseMat);
    colCap.position.set(-58.0, 14.3, cz);
    wrap.add(colBase, giantCol, colCap);
  }
  const atriumHeader = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.8, 31.4), creamTrimMat);
  atriumHeader.position.set(-56.2, 17.2, 0);
  atriumHeader.castShadow = true;
  const atriumRedEave = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 29.8), redTileMat);
  atriumRedEave.position.set(-59.4, 14.8, 0);
  atriumRedEave.rotation.z = 0.36;
  atriumRedEave.castShadow = true;
  wrap.add(atriumHeader, atriumRedEave);

  // “逸夫图书馆”牌匾（朝正西 -X，稳固悬于砖红大挑檐上方浅米灰高檐梁正中，绝不被坡檐遮挡）
  const yifuSign = createSignMesh('逸 夫 图 书 馆', 'gold_brown_plaque', 12.4, 2.5, { transparent: false });
  yifuSign.rotation.y = -Math.PI / 2;
  yifuSign.position.set(-59.12, 17.35, 0);
  wrap.add(yifuSign);

  // 中庭深凹内墙：3 层通高蓝绿反光玻璃幕墙 + 暖棕红倒 U 门框 + 鲜砖红小坡雨棚 + 宽石台阶
  const innerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.5, 12.8, 14.2), tealGlassMat);
  innerGlass.position.set(-52.45, 7.6, 0);
  const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 10.6), brownGraniteMat);
  doorFrameTop.position.set(-53.2, 5.2, 0);
  const doorHood = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 11.2), redTileMat);
  doorHood.position.set(-54.2, 6.2, 0);
  doorHood.rotation.z = 0.40;
  const entryGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.8, 7.8), darkPortalMat);
  entryGlass.position.set(-52.6, 2.9, 0);
  const entrySteps = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.85, 22.0), darkBaseMat);
  entrySteps.position.set(-57.6, 0.42, 0);
  entrySteps.receiveShadow = true;
  wrap.add(innerGlass, doorFrameTop, doorHood, entryGlass, entrySteps);
  for (const dz of [-4.6, 4.6]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(1.6, 5.0, 1.2), brownGraniteMat);
    jamb.position.set(-53.2, 3.0, dz);
    wrap.add(jamb);
  }

  // ② 东半段：5 层悬挑书库与阅览附楼（u∈[+6.5, +59.0], v∈[-32.5, +32.5]）
  addBox(32.0, 0.0, 50.8, 62.6, 0.9, 14.2); // 1–4F 书库主块（高至 15.1m）
  // 5F 显著四向外挑 1.6m（悬挑体块高 15.1 -> 19.0m）
  addBox(32.6, 0.0, 53.8, 65.8, 15.1, 3.9);
  // 东南/东北 5F 实墙转角标志性 45° 菱形采光窗
  for (const side of [-1, 1]) {
    const dia = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.6, 1.6), darkPortalMat);
    dia.position.set(59.6, 17.0, side * 29.8);
    dia.rotation.x = Math.PI / 4;
    const diaS = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 0.32), darkPortalMat);
    diaS.position.set(56.0, 17.0, side * 32.98);
    diaS.rotation.z = Math.PI / 4;
    wrap.add(dia, diaS);
  }
  // 5F 屋顶银白细金属栏杆
  for (const [rx, rz, rw, rd] of [
    [32.6, -32.7, 53.6, 0.14],
    [32.6, 32.7, 53.6, 0.14],
    [59.4, 0, 0.14, 65.4],
  ]) {
    const rBar = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.14, rd), silverRailMat);
    rBar.position.set(rx, 19.85, rz);
    wrap.add(rBar);
  }
  // 东南角小巧暖棕红花岗岩侧入口雨棚（对照 002逸夫图书馆.jpg）
  const sePorch = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.7, 3.4), brownGraniteMat);
  sePorch.position.set(46.0, 4.1, 33.4);
  sePorch.castShadow = true;
  wrap.add(sePorch);

  return { bodyMesh: mainBody, highlightMeshes, extraWallMat: creamGridWall };
}

// 3) 荷花池 001大学生活动中心（正东 +X 隔中央广场正对逸夫图书馆，冷灰白 6F 双牛腿大挑檐翼 + 4 圆柱红顶大门廊）
export function buildHehuachiActivityCenter(bGroup, ring, mats, darkPortalMat, roofPbr, stoneBump) {
  const redTileMat = makeBrickRedRoofMat(roofPbr, '#ba4938');
  // 独立读取 modern_cream 冷浅灰白网格立面贴图（覆写 campus.json 中误配的 dorm_warm 暖棕墙面）
  const cleanFac = getFacadeTextures('modern_cream');
  const coolWhiteWall = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: cleanFac.map,
    emissive: new THREE.Color('#fff2d6'),
    emissiveMap: cleanFac.emissiveMap,
    emissiveIntensity: mats.wallMat.emissiveIntensity,
    roughnessMap: cleanFac.roughnessMap,
    roughness: 1.0,
    bumpMap: cleanFac.bumpMap,
    bumpScale: 0.08,
    color: '#eff2ef',
    metalness: 0.06,
    envMapIntensity: 1.2,
  }), 2.6, 0.66, { interiorMapping: true, cellWidth: 2.2, coolRatio: 0.42 });
  const trimWhiteMat = new THREE.MeshStandardMaterial({ color: '#eceee9', roughness: 0.68 });
  const amberGraniteMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#a67c5a'),
    bumpMap: stoneBump,
    bumpScale: 0.05,
    roughness: 0.65,
    metalness: 0.08,
  }), 2.4, 0.72);
  const darkBaseMat = new THREE.MeshStandardMaterial({ color: '#6b6d6c', roughness: 0.88 });
  const tealGlassMat = makeTealGlassMat('#438791', '#1a3f46');

  const plinthShape = shapeFromRing(ring);
  const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, { depth: 0.85, bevelEnabled: false, curveSegments: 1 });
  plinthGeo.rotateX(-Math.PI / 2);
  const plinthMesh = new THREE.Mesh(plinthGeo, darkBaseMat);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  bGroup.add(plinthMesh);

  const wrap = new THREE.Group();
  wrap.position.set(94.6, 0, -202.3);
  wrap.rotation.y = (3.0 * Math.PI) / 180;
  bGroup.add(wrap);

  const highlightMeshes = [];
  const addBox = (u, v, w, d, y0, h, mat = coolWhiteWall) =>
    addUvBox(wrap, u, v, w, d, y0, h, mat, mats.roofCapMat, darkBaseMat, highlightMeshes);

  // ① 西侧后部礼堂主体（高 16.5m）+ 西凸舞台箱
  const rearHall = addBox(-9.5, 0.0, 31.0, 56.0, 0.85, 15.8);
  addBox(-25.5, 0.0, 6.2, 24.0, 0.85, 17.6);

  // ② 中央 4 层凹入大门厅（高 15.6m，东墙 u=+19.8）
  addBox(12.2, 0.0, 15.2, 21.6, 0.85, 14.8);
  // 中轴 3–4F 山字形阶梯蓝绿反光玻璃构图（面向 +X 东）
  const centerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.6, 4.8), tealGlassMat);
  centerGlass.position.set(19.95, 11.4, 0);
  wrap.add(centerGlass);
  for (const gz of [-5.8, 5.8]) {
    const topGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.2, 3.6), tealGlassMat);
    topGlass.position.set(19.95, 13.4, gz);
    wrap.add(topGlass);
  }

  // 东向 1.5 层礼仪大门廊（4 根暖黄褐花岗岩圆柱 + 粗檐梁 + 砖红四坡大屋顶 + 宽台阶）
  const portRoof = createHipRoof(7.4, 18.8, 2.2, redTileMat);
  portRoof.position.set(23.2, 6.2, 0);
  const portBeam = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.1, 17.8), trimWhiteMat);
  portBeam.position.set(23.1, 5.65, 0);
  portBeam.castShadow = true;
  const portSteps = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.75, 19.6), darkBaseMat);
  portSteps.position.set(23.6, 0.38, 0);
  portSteps.receiveShadow = true;
  const portDoor = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.8, 9.2), darkPortalMat);
  portDoor.position.set(19.9, 2.75, 0);
  wrap.add(portRoof, portBeam, portSteps, portDoor);
  for (const cz of [-7.4, -2.6, 2.6, 7.4]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.50, 4.9, 14), amberGraniteMat);
    col.position.set(25.8, 3.1, cz);
    col.castShadow = true;
    wrap.add(col);
  }

  // ③ 南北对称 6 层端翼塔楼（高 21.5m，宽大悬挑混凝土平板檐 + 白色悬挑牛腿托梁 + 低红四坡顶 + 蓝绿玻璃竖带与底框）
  for (const side of [-1, 1]) {
    const vz = side * 21.2;
    addBox(13.6, vz, 22.8, 20.4, 0.85, 20.65);
    // 顶部大挑檐平板 + 清晰悬挑牛腿托梁
    const eaveSlab = new THREE.Mesh(new THREE.BoxGeometry(25.2, 0.55, 22.8), trimWhiteMat);
    eaveSlab.position.set(13.6, 21.5, vz);
    eaveSlab.castShadow = true;
    wrap.add(eaveSlab);
    for (let bi = -3; bi <= 3; bi += 1) {
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.68, 0.42), trimWhiteMat);
      corbel.position.set(25.4, 21.0, vz + bi * 3.0);
      wrap.add(corbel);
    }
    const wingRoof = createHipRoof(21.4, 19.0, 2.0, redTileMat);
    wingRoof.position.set(13.6, 21.75, vz);
    wrap.add(wingRoof);

    // 东立面（u=+25.05）通高 1–6F 蓝绿反光玻璃竖带 + 1–2F 蓝绿回字方框（内嵌分格窗框避免纯白空白方块）
    const vStrip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 19.6, 2.5), tealGlassMat);
    vStrip.position.set(25.15, 11.2, vz);
    const botGlass = new THREE.Mesh(new THREE.BoxGeometry(0.42, 6.2, 8.6), tealGlassMat);
    botGlass.position.set(25.12, 4.3, vz);
    const botInsetFrame = new THREE.Mesh(new THREE.BoxGeometry(0.50, 3.6, 4.2), trimWhiteMat);
    botInsetFrame.position.set(25.14, 4.3, vz);
    const botInsetWin = new THREE.Mesh(new THREE.BoxGeometry(0.54, 2.3, 2.8), tealGlassMat);
    botInsetWin.position.set(25.18, 4.3, vz);
    wrap.add(vStrip, botGlass, botInsetFrame, botInsetWin);
  }

  return { bodyMesh: rearHall, highlightMeshes, extraWallMat: coolWhiteWall };
}

// 4) 荷花池 004行政楼（正东 +X 正对校训石与东门，王字 37 顶点平面 + 三联红顶门廊 + 湛蓝幕墙 + 酒红菱形校徽 + 揚州大學 + 三座 6F 镂空框廊红顶塔亭）
export function buildHehuachiAdminBuilding(bGroup, ring, mats, darkPortalMat, roofPbr, stoneBump) {
  const redTileMat = makeBrickRedRoofMat(roofPbr, '#bd4c3a');
  const wallWhite = cloneFacadeMat(mats.wallMat, '#e6e4dc', { cellWidth: 2.2, coolRatio: 0.42 });
  const trimWhiteMat = new THREE.MeshStandardMaterial({ color: '#eceae2', roughness: 0.70 });
  const plinthMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#7a7c7d'),
    bumpMap: stoneBump,
    bumpScale: 0.06,
    roughness: 0.88,
  }), 1.2, 0.72);
  const cobaltGlassMat = makeTealGlassMat('#2f649c', '#142d4c');

  // ① 裁平东侧 1F 门廊凸起脚印（x>318.5 且 z∈[-111,-99] 压回 318.3），避免 5F 实心墙吞没湛蓝幕墙与酒红菱形校徽！
  const trimmedRing = ring.map(([x, z]) => ((x > 318.5 && z >= -111.5 && z <= -98.5) ? [318.3, z] : [x, z]));
  const part = createExtrudedPart(trimmedRing, null, 1.0, 18.0, {
    ...mats,
    wallMat: wallWhite,
    plinthMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 5F 屋檐周圈浅砖红窄坡檐线
  bGroup.add(createPerimeterBand(trimmedRing, 17.7, 0.65, 0.72, redTileMat));
  bGroup.add(createPerimeterBand(trimmedRing, 18.15, 0.42, 0.48, trimWhiteMat));
  const highlightMeshes = [part.bodyMesh];

  // 局部坐标系对齐王字中轴（中心 313.6, -104.1，倾角 -2.3° -> rotation.y = +2.3°）
  const wrap = new THREE.Group();
  wrap.position.set(313.6, 0, -104.1);
  wrap.rotation.y = (2.3 * Math.PI) / 180;
  bGroup.add(wrap);

  // ② 中央凹入东立面（u=+4.9）：2–5F 湛蓝反光玻璃幕墙竖带 + 酒红正方菱形立体校徽 + “揚州大學”金色立体题字
  const curtain = new THREE.Mesh(new THREE.BoxGeometry(0.55, 12.6, 7.4), cobaltGlassMat);
  curtain.position.set(5.05, 11.4, -0.2);
  wrap.add(curtain);
  // 白色铝合金竖/横分格杆件
  for (const mz of [-2.4, 0, 2.4]) {
    const mV = new THREE.Mesh(new THREE.BoxGeometry(0.65, 12.6, 0.16), trimWhiteMat);
    mV.position.set(5.12, 11.4, -0.2 + mz);
    wrap.add(mV);
  }
  // 酒红色立体方框校徽（3D 红色外框 + 透明底菱形金徽，位于 3–4F 高处清晰可见）
  const crimsonFrameMat = new THREE.MeshStandardMaterial({ color: '#9a2a28', roughness: 0.45, metalness: 0.2 });
  const emblemBackdrop = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.4, 6.4), crimsonFrameMat);
  emblemBackdrop.position.set(5.45, 12.6, -0.2);
  const emblemPlane = createSignMesh('扬大', 'yzu_emblem', 6.8, 6.8, { transparent: true });
  emblemPlane.rotation.y = Math.PI / 2;
  emblemPlane.position.set(5.72, 12.6, -0.2);
  const titleBeam = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 13.2), trimWhiteMat);
  titleBeam.position.set(5.2, 18.3, -0.2);
  titleBeam.castShadow = true;
  const titleSign = createSignMesh('揚 州 大 學', 'granite_gold', 9.6, 2.2, { transparent: true });
  titleSign.rotation.y = Math.PI / 2;
  titleSign.position.set(5.82, 18.3, -0.2);
  wrap.add(emblemBackdrop, emblemPlane, titleBeam, titleSign);

  // ③ 正东中轴三联砖红坡顶大门廊（4 道白色阶梯翼墙分割左窄+中宽+右窄三联红坡顶）
  const portSteps = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.55, 12.6), plinthMat);
  portSteps.position.set(10.8, 0.28, -0.2);
  portSteps.receiveShadow = true;
  wrap.add(portSteps);
  for (const wz of [-5.4, -2.5, 2.1, 5.0]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.4, 0.52), trimWhiteMat);
    fin.position.set(7.6, 2.7, wz);
    fin.castShadow = true;
    wrap.add(fin);
  }
  const baySpecs = [
    { z: -3.95, w: 2.5, h: 4.8 },
    { z: -0.2, w: 4.3, h: 5.7 },
    { z: 3.55, w: 2.5, h: 4.8 },
  ];
  for (const bay of baySpecs) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, bay.w + 0.2), redTileMat);
    roof.position.set(9.4, bay.h, bay.z);
    roof.rotation.z = -0.36;
    roof.castShadow = true;
    wrap.add(roof);
  }
  const entryGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.8, 7.6), darkPortalMat);
  entryGlass.position.set(9.6, 2.2, -0.2);
  wrap.add(entryGlass);

  // ④ 南北双东伸翼端面（u≈+14.8）：标志性通高 3–5F 双竖条湛蓝玻璃窗
  for (const wz of [-24.0, 23.6]) {
    for (const dz of [-2.0, 2.0]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 10.6, 1.65), cobaltGlassMat);
      strip.position.set(15.2, 11.8, wz + dz);
      wrap.add(strip);
    }
  }

  // ⑤ 顶部三座 6 层镂空框廊红顶塔亭（中央、北东翼、南东翼，高 18.0 -> 22.0m + 2.2m 攒尖/四坡红瓦顶）
  const pavSpecs = [
    { u: 0.2, v: -0.2, w: 12.6, d: 13.8 },
    { u: 6.2, v: -23.8, w: 12.2, d: 11.4 },
    { u: 6.8, v: 23.6, w: 12.2, d: 11.4 },
  ];
  for (const pv of pavSpecs) {
    // 内退深蓝玻璃核心盒
    const core = new THREE.Mesh(new THREE.BoxGeometry(pv.w - 2.6, 3.7, pv.d - 2.6), cobaltGlassMat);
    core.position.set(pv.u, 19.9, pv.v);
    wrap.add(core);
    // 四周镂空方混凝土框廊（4 根角柱 + 顶梁）
    for (const su of [-1, 1]) {
      for (const sv of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.72, 4.0, 0.72), trimWhiteMat);
        col.position.set(pv.u + su * (pv.w * 0.5 - 0.36), 20.0, pv.v + sv * (pv.d * 0.5 - 0.36));
        col.castShadow = true;
        wrap.add(col);
      }
    }
    const ringBeamN = new THREE.Mesh(new THREE.BoxGeometry(pv.w, 0.65, 0.68), trimWhiteMat);
    ringBeamN.position.set(pv.u, 21.8, pv.v - pv.d * 0.5 + 0.34);
    const ringBeamS = new THREE.Mesh(new THREE.BoxGeometry(pv.w, 0.65, 0.68), trimWhiteMat);
    ringBeamS.position.set(pv.u, 21.8, pv.v + pv.d * 0.5 - 0.34);
    const ringBeamW = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.65, pv.d), trimWhiteMat);
    ringBeamW.position.set(pv.u - pv.w * 0.5 + 0.34, 21.8, pv.v);
    const ringBeamE = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.65, pv.d), trimWhiteMat);
    ringBeamE.position.set(pv.u + pv.w * 0.5 - 0.34, 21.8, pv.v);
    const pavRoof = createHipRoof(pv.w + 0.8, pv.d + 0.8, 2.3, redTileMat);
    pavRoof.position.set(pv.u, 22.1, pv.v);
    wrap.add(ringBeamN, ringBeamS, ringBeamW, ringBeamE, pavRoof);
    highlightMeshes.push(pavRoof);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: wallWhite };
}

// 5) 荷花池 018体育馆（西侧南向 +Z 展翼深灰大悬挑主馆双大台阶 + 东侧东向 +X 114m 运动场双白塔阶梯看台与竖排金字“体 育 馆”）
export function buildHehuachiGymComplex(bGroup, ring, mats, darkPortalMat, stoneBump) {
  const whitePanelMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#e4e6e7'),
    bumpMap: stoneBump,
    bumpScale: 0.04,
    roughness: 0.74,
    metalness: 0.04,
  }), 2.8, 0.68);
  const graniteBaseMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#878a8b'),
    bumpMap: stoneBump,
    bumpScale: 0.07,
    roughness: 0.88,
  }), 2.4, 0.72);
  const titaniumRoofMat = new THREE.MeshStandardMaterial({
    color: '#545a62',
    roughness: 0.42,
    metalness: 0.52,
    envMapIntensity: 1.4,
  });
  const curtainMat = makeTealGlassMat('#334c5c', '#14222c');
  const concreteBleacherMat = new THREE.MeshStandardMaterial({ color: '#cfd3d4', roughness: 0.86 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#dfe3e6', roughness: 0.5, metalness: 0.4 });

  // 局部坐标系对齐体育馆轴线（西主馆+东看台整体倾角 -3.6°）
  const wrap = new THREE.Group();
  wrap.position.set(-340.3, 0, 215.1);
  wrap.rotation.y = (3.6 * Math.PI) / 180;
  bGroup.add(wrap);

  const highlightMeshes = [];
  const reg = (m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    wrap.add(m);
    highlightMeshes.push(m);
    return m;
  };

  // ① 西侧主体育馆大厅（u∈[-55.5, +28.5] 宽 84m, v∈[-49.5, +49.5] 深 99m，高 19.2m）
  const mainBase = reg(new THREE.Mesh(new THREE.BoxGeometry(84.0, 4.5, 99.0), graniteBaseMat));
  mainBase.position.set(-13.5, 2.25, 0);
  const mainUpper = reg(new THREE.Mesh(new THREE.BoxGeometry(82.8, 14.5, 97.6), whitePanelMat));
  mainUpper.position.set(-13.5, 11.75, 0);

  // 标志性深金属钛灰大跨度展翼悬挑屋盖（向南与东西两侧巨幅外挑 ~7.5m，微上翘薄翼）
  const wingCanopy = reg(new THREE.Mesh(new THREE.BoxGeometry(96.0, 1.25, 110.5), titaniumRoofMat));
  wingCanopy.position.set(-13.5, 19.8, 1.8);
  const roofCrown = new THREE.Mesh(new THREE.BoxGeometry(66.0, 2.2, 74.0), titaniumRoofMat);
  roofCrown.position.set(-13.5, 21.4, -1.0);
  roofCrown.castShadow = true;
  wrap.add(roofCrown);

  // 南主立面（v=+49.0，面朝南广场）：48m 宽巨幅深蓝灰横向分格玻璃幕墙 + 双宽大室外花岗岩大台阶
  const southGlass = new THREE.Mesh(new THREE.BoxGeometry(48.0, 13.4, 0.55), curtainMat);
  southGlass.position.set(-13.5, 11.6, 48.95);
  wrap.add(southGlass);
  // 鲜明白色宽水平遮阳分格横条（6 道）
  for (let bi = 0; bi < 6; bi += 1) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(48.8, 0.36, 0.72), whitePanelMat);
    bar.position.set(-13.5, 5.4 + bi * 2.35, 49.1);
    wrap.add(bar);
  }
  // 精准落位于 38 顶点南凸双耳的 2 座宽大室外大台阶（宽 12.6m，直上 y=4.5m 二层平台）
  const podium = new THREE.Mesh(new THREE.BoxGeometry(58.0, 4.5, 6.2), graniteBaseMat);
  podium.position.set(-13.5, 2.25, 51.4);
  podium.receiveShadow = true;
  wrap.add(podium);
  for (const su of [-29.0, -3.5]) {
    for (let si = 0; si < 7; si += 1) {
      const sh = 4.5 * ((si + 1) / 7);
      const sd = 8.4 - si * 0.95;
      const step = new THREE.Mesh(new THREE.BoxGeometry(12.6, sh, sd), graniteBaseMat);
      step.position.set(su, sh * 0.5, 54.0 + sd * 0.5);
      step.receiveShadow = true;
      wrap.add(step);
    }
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.2, 8.6), whitePanelMat);
      curb.position.set(su + side * 6.5, 2.4, 58.0);
      curb.rotation.x = -0.32;
      wrap.add(curb);
    }
  }

  // 主馆东侧与东翼看台南塔之间的架空空中连廊（保留底层 14m 通透通道）
  const skyBridge = reg(new THREE.Mesh(new THREE.BoxGeometry(15.5, 5.2, 11.0), whitePanelMat));
  skyBridge.position.set(35.8, 9.8, 43.0);
  const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(13.6, 2.4, 11.2), curtainMat);
  bridgeWin.position.set(35.8, 9.8, 43.0);
  wrap.add(bridgeWin);

  // ② 东侧集成运动场观礼看台（u∈[+37.5, +57.5], v∈[-60.5, +53.5]，正东 +X 面向田径足球场）
  // 南北双标志性白色端塔（高 19.2m），南塔正南面竖挂金色立体“体 育 馆”
  const towerSpecs = [
    { v: -56.2, d: 9.2, isSouth: false },
    { v: 49.0, d: 9.2, isSouth: true },
  ];
  for (const tw of towerSpecs) {
    const tMesh = reg(new THREE.Mesh(new THREE.BoxGeometry(16.0, 19.2, tw.d), whitePanelMat));
    tMesh.position.set(47.2, 9.6, tw.v);
    // 面向跑道的通高转角深灰竖窗
    const cornerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.42, 16.5, 3.2), curtainMat);
    cornerGlass.position.set(55.3, 9.6, tw.v);
    wrap.add(cornerGlass);
    if (tw.isSouth) {
      const vSign = createSignMesh('体育馆', 'transparent_gold_vert', 3.6, 11.0, { transparent: true });
      vSign.position.set(47.2, 11.8, tw.v + tw.d * 0.5 + 0.22);
      wrap.add(vSign);
    }
  }

  // 下层多级阶梯露天看台（v∈[-51, +44], 长 95m，自东向西逐级抬高 0.6 -> 5.4m）
  const tierCount = 6;
  for (let ti = 0; ti < tierCount; ti += 1) {
    const th = 0.8 + ti * 0.78;
    const tx = 56.2 - ti * 2.4;
    const tier = new THREE.Mesh(new THREE.BoxGeometry(2.5, th, 94.0), concreteBleacherMat);
    tier.position.set(tx, th * 0.5, -3.5);
    tier.castShadow = true;
    tier.receiveShadow = true;
    wrap.add(tier);
  }
  // 看台背墙 + 中央混凝土主席台
  const backWall = reg(new THREE.Mesh(new THREE.BoxGeometry(3.5, 10.2, 95.0), whitePanelMat));
  backWall.position.set(41.2, 5.1, -3.5);
  const rostrum = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 20.0), whitePanelMat);
  rostrum.position.set(50.0, 4.4, -3.5);
  rostrum.castShadow = true;
  wrap.add(rostrum);

  // 上层悬挑观礼长廊与长梁（y=9.6 -> 15.6m，东立面等距开 10 对共 20 条竖向暗灰窗 + 顶部栏杆）
  const upperGallery = reg(new THREE.Mesh(new THREE.BoxGeometry(15.2, 5.8, 96.0), whitePanelMat));
  upperGallery.position.set(47.6, 12.6, -3.5);
  const galleryRail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.95, 96.0), railMat);
  galleryRail.position.set(55.0, 16.0, -3.5);
  wrap.add(galleryRail);
  for (let pi = 0; pi < 9; pi += 1) {
    const pz = -46.0 + pi * 10.6;
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.2, 0.95), whitePanelMat);
    col.position.set(53.4, 7.2, pz);
    col.castShadow = true;
    wrap.add(col);
  }
  // 10 对成双窄高深灰竖窗（节奏鲜明）
  for (let wi = 0; wi < 10; wi += 1) {
    const pairZ = -45.5 + wi * 9.3;
    for (const dz of [-1.05, 1.05]) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.4, 0.92), darkPortalMat);
      slit.position.set(55.3, 12.6, pairZ + dz);
      wrap.add(slit);
    }
  }

  return { bodyMesh: mainUpper, highlightMeshes };
}

// 6) 荷花池 016中心食堂（严格对照 016中心食堂_01.jpg、02.jpg 与 2.5D 底图精雕）
// - 纯白小条砖现代二层主体 + 三层退台砖红压顶采光中庭；
// - 东南角标志性 45° 向上凌空拉升白色斜切三角屏墙 + 宽大红砖室外大台阶直通二层内凹大厅；
// - 正南节奏鲜明的宽方柱深凹长窗柱廊 + 正东（面向 012-015 学生宿舍）绿字横幅“荷花池校区学生餐厅”与红色门帘玻璃门斗。
export function buildHehuachiCenterCanteen(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const whiteTileWall = cloneFacadeMat(mats.wallMat, '#ebeeef', { cellWidth: 2.2, coolRatio: 0.45 });
  const whiteTileMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#e8ecef'),
    bumpMap: stoneBump,
    bumpScale: 0.04,
    roughness: 0.68,
    metalness: 0.04,
  }), 2.4, 0.72);
  const grayBandMat = new THREE.MeshStandardMaterial({ color: '#aeb5bc', roughness: 0.74 });
  const redStepMat = new THREE.MeshStandardMaterial({ color: '#94483c', roughness: 0.84 });
  const redCrownMat = new THREE.MeshStandardMaterial({ color: '#a04b3e', roughness: 0.78 });
  const glassMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#4a6e80'),
    emissive: '#223644',
    emissiveIntensity: 0.16,
    roughness: 0.16,
    metalness: 0.42,
    envMapIntensity: 1.8,
  });
  const skylightMat = new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(),
    roughness: 0.14,
    metalness: 0.35,
    envMapIntensity: 1.7,
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#d8dfe6', roughness: 0.34, metalness: 0.72 });
  const curtainRedMat = new THREE.MeshStandardMaterial({ color: '#b5282b', roughness: 0.76 });

  const H = 8.8; // 估算：二层高大餐厅主体 8.8m，三层退台天窗冠顶 11.8m
  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: whiteTileWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.75, 0.52, whiteTileMat));
  bGroup.add(createPerimeterBand(ring, 4.55, 0.55, 0.32, grayBandMat));
  const highlightMeshes = [part.bodyMesh];

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // ① 三层退台屋顶采光厅与砖红压顶（对照荷花池 2.5D 底图）
  const crown = new THREE.Mesh(new THREE.BoxGeometry(34.0, 2.8, 28.0), whiteTileMat);
  crown.position.set(-2.0, H + 1.4, -4.0);
  crown.castShadow = true;
  crown.receiveShadow = true;
  const crownRim = new THREE.Mesh(new THREE.BoxGeometry(34.8, 0.48, 28.8), redCrownMat);
  crownRim.position.set(-2.0, H + 2.85, -4.0);
  const crownSky = new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.35, 16.0), skylightMat);
  crownSky.position.set(-2.0, H + 3.05, -4.0);
  wrap.add(crown, crownRim, crownSky);
  highlightMeshes.push(crown);

  // ② 正南立面（v≈+21.1，面向南侧广场与体育馆横道）：节奏鲜明的白砖方柱框架 + 1F/2F 宽幅多格餐厅长窗
  for (let pi = 0; pi < 6; pi += 1) {
    const px = -22.8 + pi * 7.2;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.15, H - 0.2, 1.1), whiteTileMat);
    pier.position.set(px, H * 0.5, 21.15);
    pier.castShadow = true;
    wrap.add(pier);
  }
  const southWin1 = new THREE.Mesh(new THREE.BoxGeometry(35.8, 2.75, 0.26), glassMat);
  southWin1.position.set(-4.8, 2.45, 20.95);
  const southWin2 = new THREE.Mesh(new THREE.BoxGeometry(35.8, 2.85, 0.26), glassMat);
  southWin2.position.set(-4.8, 6.45, 20.95);
  wrap.add(southWin1, southWin2);

  // ③ 东南角标志性斜切向上三角屏墙 + 红砖室外大台阶直达二层内凹入口大厅（严格对照 016中心食堂_01.jpg！）
  // 上升三角屏墙（从南东折角向上斜升至 y=15.6m，留标志性顶部镂空方框与中灰斜带）
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 8.2);
  finShape.lineTo(13.2, 8.2);
  finShape.lineTo(13.2, 15.6);
  finShape.lineTo(1.2, 8.8);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.9, bevelEnabled: false });
  finGeo.rotateY(-Math.PI / 2);
  const finMesh = new THREE.Mesh(finGeo, whiteTileMat);
  finMesh.position.set(24.6, 0, 21.8);
  finMesh.rotation.y = -0.32;
  finMesh.castShadow = true;
  finMesh.receiveShadow = true;
  wrap.add(finMesh);
  highlightMeshes.push(finMesh);

  // 二层内凹大厅玻璃门洞 + 宽大红砖室外大台阶（u≈+17.5, v=+20.0 -> +26.8）
  const loggiaBack = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.8, 0.4), glassMat);
  loggiaBack.position.set(17.5, 6.4, 20.1);
  const stairGroup = new THREE.Group();
  stairGroup.position.set(17.5, 0, 20.2);
  const stepCount = 10;
  const stairW = 7.4;
  const stairRun = 6.2;
  const stairRise = 4.55;
  for (let si = 0; si < stepCount; si += 1) {
    const frac = (si + 1) / stepCount;
    const sh = stairRise * (1 - si / stepCount);
    const sz = (si + 0.5) * (stairRun / stepCount);
    const tread = new THREE.Mesh(new THREE.BoxGeometry(stairW, sh, stairRun / stepCount + 0.08), redStepMat);
    tread.position.set(0, sh * 0.5, sz);
    tread.castShadow = true;
    tread.receiveShadow = true;
    stairGroup.add(tread);
  }
  // 台阶中央防滑隔道与两侧白色斜栏板 + 不锈钢扶手
  const stairLen = Math.hypot(stairRun, stairRise);
  const stairTilt = Math.atan2(stairRise, stairRun);
  const midRunner = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, stairLen), grayBandMat);
  midRunner.position.set(0, stairRise * 0.5 + 0.16, stairRun * 0.5);
  midRunner.rotation.x = -stairTilt;
  stairGroup.add(midRunner);
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, stairLen), whiteTileMat);
    cheek.position.set(side * (stairW * 0.5 + 0.18), stairRise * 0.5 + 0.45, stairRun * 0.5);
    cheek.rotation.x = -stairTilt;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, stairLen + 0.2), steelMat);
    rail.position.set(side * (stairW * 0.5 + 0.18), stairRise * 0.5 + 1.08, stairRun * 0.5);
    rail.rotation.x = -stairTilt;
    stairGroup.add(cheek, rail);
  }
  wrap.add(loggiaBack, stairGroup);

  // ④ 正东立面（u≈+24.6，面向 012–015 学生宿舍）：连续宽窗 + 红色门帘玻璃门斗 + “荷花池校区学生餐厅”绿字横幅牌（016_02.jpg）
  const eastWin1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.75, 34.5), glassMat);
  eastWin1.position.set(24.65, 2.4, -7.5);
  const eastWin2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.85, 34.5), glassMat);
  eastWin2.position.set(24.65, 6.45, -7.5);
  // 东侧玻璃防风门斗与标志性红门帘
  const vestibule = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.25, 6.4), glassMat);
  vestibule.position.set(25.45, 1.75, -5.5);
  const vestTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 6.6), steelMat);
  vestTop.position.set(25.45, 3.42, -5.5);
  const redCurtain = new THREE.Mesh(new THREE.BoxGeometry(1.96, 3.1, 1.35), curtainRedMat);
  redCurtain.position.set(25.46, 1.7, -3.0);
  // 醒目绿字横幅牌“荷花池校区学生餐厅”（严格面向正东 +X 学生宿舍群）
  const eastSign = createSignMesh('荷花池校区学生餐厅', 'canteen_green_banner', 16.5, 2.35, { transparent: false });
  eastSign.rotation.y = Math.PI / 2;
  eastSign.position.set(24.95, 4.7, -5.5);
  wrap.add(eastWin1, eastWin2, vestibule, vestTop, redCurtain, eastSign);

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: whiteTileWall };
}
