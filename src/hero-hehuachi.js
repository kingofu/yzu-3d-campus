// 荷花池校区五大旗舰建筑真朝向实景精雕模块：
// 1) 005教学主楼（正北 -Z 朝向中心广场，-1.8° 精对齐 48 顶点轮廓 + 4 座独立 6F 角塔 + 双 3F 报告厅 + 4 处端门厅 + 二层宏伟大台阶）
// 2) 002逸夫图书馆（正西 -X 朝向中心广场与铜鼎，三顶红檐 + 双棕红大圆柱 + 3F 蓝绿玻璃中庭 + 东 5F 悬挑菱形窗书库）
// 3) 001大学生活动中心（正东 +X 隔广场对望逸夫图书馆，冷灰白 6F 双牛腿大挑檐翼 + 4 圆柱红顶大门廊 + 蓝绿玻璃竖带）
// 4) 004行政楼（正东 +X 正对校训石与东门，王字 37 顶点平面 + 三联红顶门廊 + 湛蓝幕墙 + 酒红菱形校徽 + 揚州大學 + 三座 6F 镂空框廊红顶塔亭）
// 5) 018体育馆（南 +Z 展翼深灰大悬挑主馆双大台阶 + 东 +X 114m 运动场双白塔阶梯看台、10 对竖窗与南塔竖挂金色“体 育 馆”）
import * as THREE from 'three';
import { getCachedBlenderModelSync } from './blender-models.js';
import {
  getChineseLatticeTexture,
  getCrispTileRoofTexture,
  getCurtainWallTexture,
  getFacadeTextures,
  getReflectiveTealCurtainTexture,
  getReflectiveWindowTexture,
  getRoofTexture,
  getSignTexture,
  getSkylightGridTexture,
  getSmoothPanelTexture,
  getStoneTexture,
  getWindowNightEmissiveTexture,
} from './textures.js';
import {
  addMerged,
  addUvBox,
  applyGroundContactAO,
  applyRoofSnow,
  cloneFacadeMat,
  createExtrudedPart,
  createHipRoof,
  createPerimeterBand,
  createSignMesh,
  pushBox,
  shapeFromRing,
  getCachedSolidMat,
  getCachedSnowRoofMat,
} from './hero-helpers.js';
import {
  buildBranchTrunkGeometry,
  buildBroadleafCanopyCardsGeo,
  buildShrubCardsGeo,
  getBarkMaterial,
  getBlenderTreeFullTrunkSync,
  getBlenderTreePartsSync,
  getHeroFoliageMaterial,
} from './foliage-cards.js';

function makeBrickRedRoofMat(roofPbr, color = '#b84838') {
  return applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getRoofTexture(color),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.09,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.85,
    metalness: 0.05,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.96 });
}

function makeTealGlassMat(tint = '#458a94', emissive = '#1c4249') {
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

// 1) 荷花池 005教学主楼（对照 2024 4K/1080p 航拍与 BV1tq 正南实景，16 层构图）
// - 1F 底层格窗 + 2F–10F 九层竖肋窗槽 + 11F/12F 两整排独立方窗（12F 全宽主塔，层高估算）
// - 13F 退台 T 字青绿玻璃幕墙（左右各 3 窗）+ 14F 顶冠（南北 6 窄竖缝、东西 5 竖缝+四角双联 2×2）
// - 15F 鲜红截顶四坡屋顶（南坡 4 个白色百叶老虎窗）+ 16F 白瓷砖设备间（百叶+黑钢围栏+2 卫星锅+偏置桅杆）
// - 正南镜像通高青绿幕墙 + 贴地 4 柱 3 跨粉褐花岗岩夹墩门廊（移除旧 2.5D 误描南凸报告厅与南翼小门厅）
// - 东西 5F 连接翼为中空露天天井内院（深黑防水顶+成排空调制冷机组）；3F 报告厅/6F 角塔为单层红瓦裙顶+宽深灰平顶凹井
export function buildHehuachiMainTowerComplex(bGroup, ring, mats, darkPortalMat, roofPbr, stoneBump) {
  const blHero = getCachedBlenderModelSync('buildings', 'hehuachi_main_tower');
  if (blHero?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(188.0, 0, -106.0);
    wrap.rotation.y = (1.8 * Math.PI) / 180;
    bGroup.add(wrap);
    blHero.group.userData.noMerge = true;
    blHero.group.traverse((o) => { o.userData.noMerge = true; });
    wrap.add(blHero.group);
    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(144.0, 61.5, 62.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(0.5, 30.75, 1.0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const rusticatedPlinthMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getSmoothPanelTexture('#7f8280', '#5e615f', { cols: 5, rows: 3 }),
    bumpMap: stoneBump,
    bumpScale: 0.06,
    roughness: 0.90,
  }), 1.65, 0.78);
  const redTileMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getCrispTileRoofTexture('#d63b3f'),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.08,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.78,
    metalness: 0.04,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.96 });
  const curtainGlassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveTealCurtainTexture('#38d4ce'),
    emissive: '#1e8c88',
    emissiveIntensity: 0.12,
    roughness: 0.14,
    metalness: 0.38,
    envMapIntensity: 1.9,
  });
  const porticoGraniteMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getSmoothPanelTexture('#b28376', '#8d5f54', { cols: 4, rows: 3 }),
    roughness: 0.56,
    metalness: 0.06,
  }), 2.8, 0.78);
  const coolCreamWall = new THREE.MeshStandardMaterial({
    map: getSmoothPanelTexture('#ebe2d2', '#cec2ae', { cols: 4, rows: 4 }),
    roughness: 0.78,
    metalness: 0.02,
  });
  const creamTrimMat = getCachedSolidMat('#e8dfd0', 0.76, 0.03);
  const mullionMat = getCachedSolidMat('#e4e7ea', 0.46, 0.22);
  const winFrameMat = getCachedSolidMat('#d7dce0', 0.42, 0.32);
  const darkRoofWellMat = applyRoofSnow(getCachedSolidMat('#3d4247', 0.90, 0.04), { minUp: 0.55, maxUp: 0.85, strength: 0.92 });
  const darkWinGlassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#6689a4'),
    color: '#cfe0eb',
    emissive: '#ffdca0',
    emissiveMap: getWindowNightEmissiveTexture(),
    emissiveIntensity: 0.0,
    roughness: 0.14,
    metalness: 0.42,
    envMapIntensity: 1.85,
  });
  const silverMetalMat = getCachedSolidMat('#c8cfd4', 0.30, 0.28);
  const blackSteelMat = getCachedSolidMat('#2d3135', 0.50, 0.28);
  const hedgeSlopeMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#456b3c', roughness: 0.92 }), { minUp: 0.35, maxUp: 0.78, strength: 0.88 });
  const brassPlaqueMat = getCachedSolidMat('#c99d3b', 0.36, 0.26);

  // 裁平南侧旧 2.5D 误描报告厅凸耳（x∈[178,200], z>-91.5 压至 -91.5）
  const trimmedRing = ring.map(([x, z]) => ((x >= 178 && x <= 200 && z > -91.5) ? [x, -91.5] : [x, z]));
  const plinthShape = shapeFromRing(trimmedRing);
  const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, { depth: 1.65, bevelEnabled: false, curveSegments: 1 });
  plinthGeo.rotateX(-Math.PI / 2);
  const plinthMesh = new THREE.Mesh(plinthGeo, rusticatedPlinthMat);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  bGroup.add(plinthMesh);

  const wrap = new THREE.Group();
  wrap.position.set(188.0, 0, -106.0);
  wrap.rotation.y = (1.8 * Math.PI) / 180;
  bGroup.add(wrap);

  const highlightMeshes = [];
  const ribGeos = [];
  const slotGlassGeos = [];
  const frameGeos = [];
  const mullionGeos = [];
  const steelGeos = [];
  const lampGeos = [];
  const roofWellGeos = [];
  const acGeos = [];
  const brassGeos = [];
  const addBox = (u, v, w, d, y0, h, mat = coolCreamWall) =>
    addUvBox(wrap, u, v, w, d, y0, h, mat, mats.roofCapMat, mats.plinthMat, highlightMeshes);

  // ① 中轴 12F 全宽主塔（y=1.65..41.70 估算）+ 13F T 字退台（41.70..45.30）+ 14F 顶冠（45.30..49.20）
  const mainTower = addBox(0.4, 0.35, 44.2, 28.2, 1.65, 40.05);
  addBox(0.4, 0.35, 36.8, 23.0, 41.70, 3.60);
  addBox(0.4, 0.35, 27.6, 17.6, 45.30, 3.90);

  // 12F 露台外圈金属安全栏杆与少量空调外机
  for (const [pu, pv, pw, pd] of [
    [0.4, -13.6, 43.6, 0.10], [0.4, 14.3, 43.6, 0.10],
    [-21.55, 0.35, 0.10, 27.9], [22.35, 0.35, 0.10, 27.9],
  ]) {
    pushBox(steelGeos, pw, 0.08, pd, pu, 42.68, pv);
    pushBox(steelGeos, pw, 0.06, pd, pu, 42.20, pv);
  }
  for (const rx of [-20.0, -14.0, -8.0, 8.0, 14.0, 20.0]) {
    for (const rz of [-13.6, 14.3]) pushBox(steelGeos, 0.08, 1.0, 0.08, 0.4 + rx, 42.20, rz);
  }
  for (const [au, av] of [[-18.8, -11.6], [19.6, -11.6], [-18.8, 12.4], [19.6, 12.4]]) {
    pushBox(acGeos, 1.8, 1.1, 1.0, au, 42.25, av);
  }

  // 15F 鲜红截顶四坡屋顶（49.20..53.60）+ 南坡 4 个白色百叶老虎窗
  const crownRoof = createHipRoof(29.0, 19.0, 4.4, redTileMat);
  crownRoof.position.set(0.4, 49.20, 0.35);
  wrap.add(crownRoof);
  for (const du of [-6.6, -2.2, 2.2, 6.6]) {
    pushBox(ribGeos, 1.65, 1.65, 2.2, 0.4 + du, 50.95, 6.15);
    pushBox(lampGeos, 1.25, 0.92, 0.14, 0.4 + du, 50.85, 7.26);
    const dCap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 2.55), creamTrimMat);
    dCap.position.set(0.4 + du, 51.84, 6.18);
    wrap.add(dCap);
  }

  // 16F 方形白色瓷砖设备间（y=52.2..56.4）+ 四面下百叶缝 + 顶黑钢围栏 + 2 座白色抛物面卫星锅 + 偏置铁塔桅杆
  addBox(0.4, 0.35, 11.6, 9.6, 52.2, 4.2, creamTrimMat);
  for (const side of [-1, 1]) {
    pushBox(lampGeos, 8.8, 0.95, 0.14, 0.4, 53.35, 0.35 + side * 4.82);
    pushBox(lampGeos, 0.14, 0.95, 6.8, 0.4 + side * 5.82, 53.35, 0.35);
  }
  for (const [pu, pv, pw, pd] of [
    [0.4, -4.3, 11.2, 0.10], [0.4, 5.0, 11.2, 0.10],
    [-5.25, 0.35, 0.10, 9.3], [6.05, 0.35, 0.10, 9.3],
  ]) {
    pushBox(lampGeos, pw, 0.08, pd, pu, 57.45, pv);
    pushBox(lampGeos, pw, 0.06, pd, pu, 56.95, pv);
  }
  for (const su of [-5.2, 0.4, 6.0]) {
    for (const sv of [-4.3, 5.0]) pushBox(lampGeos, 0.08, 1.1, 0.08, su, 56.95, sv);
  }
  // 2 座白色抛物面卫星天线锅
  for (const [du, dv] of [[-2.4, 1.2], [2.2, -1.0]]) {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.1, 8), silverMetalMat);
    ped.position.set(0.4 + du, 56.95, 0.35 + dv);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), creamTrimMat);
    dish.position.set(0.4 + du, 57.55, 0.35 + dv);
    dish.rotation.set(0.65, 0.35, Math.PI);
    wrap.add(ped, dish);
  }
  // 偏置铁塔避雷桅
  const mast = new THREE.CylinderGeometry(0.09, 0.22, 6.2, 8);
  mast.translate(4.2, 59.5, -2.4);
  steelGeos.push(mast);
  for (const lx of [-10.8, 11.6]) {
    const rod = new THREE.CylinderGeometry(0.04, 0.06, 3.0, 6);
    rod.translate(lx, 50.8, -6.5);
    steelGeos.push(rod);
  }
  // 14F 女儿墙顶沿深红褐投光灯
  for (let li = 0; li < 7; li += 1) {
    const lu = -11.4 + li * 3.9;
    pushBox(lampGeos, 0.26, 0.26, 0.24, 0.4 + lu, 49.34, -8.35);
    pushBox(lampGeos, 0.26, 0.26, 0.24, 0.4 + lu, 49.34, 9.05);
  }

  // 主塔北（vSign=-1, vWall=-13.75）与南（vSign=+1, vWall=+14.45）镜像立面
  const ribFloors = [7.05, 10.35, 13.65, 16.95, 20.25, 23.55, 26.85, 30.15, 33.45]; // 2F-10F
  const ribBands = [5.4, 8.7, 12.0, 15.3, 18.6, 21.9, 25.2, 28.5, 31.8, 35.1];
  for (const vSign of [-1, 1]) {
    const vWall = vSign < 0 ? -13.75 : 14.45;
    const v13 = vSign < 0 ? -11.15 : 11.85;
    const v14 = vSign < 0 ? -8.45 : 9.15;
    const vShaft = vSign < 0 ? -13.88 : 14.58;
    const vT = vSign < 0 ? -11.35 : 12.05;

    for (const side of [-1, 1]) {
      const baseU = 0.4 + side * 5.2;
      // 2F-10F 9 层竖肋窗槽
      for (let ri = 0; ri <= 4; ri += 1) {
        pushBox(ribGeos, 0.58, 29.7, 0.62, baseU + side * (ri * 2.15), 20.25, vWall + vSign * 0.23);
      }
      for (let si = 0; si < 4; si += 1) {
        const wu = baseU + side * ((si + 0.5) * 2.15);
        for (const fy of ribFloors) {
          pushBox(slotGlassGeos, 1.56, 2.48, 0.16, wu, fy, vWall + vSign * 0.05);
        }
        // 1F 底层连续格窗
        pushBox(frameGeos, 1.62, 1.85, 0.20, wu, 3.4, vWall + vSign * 0.15);
        pushBox(slotGlassGeos, 1.42, 1.62, 0.18, wu, 3.4, vWall + vSign * 0.21);
        // 11F & 12F 两整排无竖肋独立方窗
        for (const fy of [36.75, 40.05]) {
          pushBox(frameGeos, 1.68, 1.98, 0.16, wu, fy, vWall + vSign * 0.05);
          pushBox(slotGlassGeos, 1.48, 1.74, 0.12, wu, fy, vWall + vSign * 0.09);
        }
      }
      for (const sy of ribBands) {
        pushBox(ribGeos, 8.8, 0.58, 0.56, baseU + side * 4.3, sy, vWall + vSign * 0.20);
      }
      // 外侧 2 列实墙方窗（1F-12F）
      for (let ci = 0; ci < 2; ci += 1) {
        const wu = 0.4 + side * (16.4 + ci * 3.15);
        for (const fy of [3.4, ...ribFloors, 36.75, 40.05]) {
          pushBox(frameGeos, 1.78, 1.90, 0.16, wu, fy, vWall + vSign * 0.05);
          pushBox(slotGlassGeos, 1.56, 1.66, 0.12, wu, fy, vWall + vSign * 0.09);
        }
      }
      // 13F T 翼外侧 3 扇独立方窗
      for (let ci = 0; ci < 3; ci += 1) {
        const wu = 0.4 + side * (11.6 + ci * 2.55);
        pushBox(frameGeos, 1.68, 1.98, 0.16, wu, 43.5, v13 + vSign * 0.05);
        pushBox(slotGlassGeos, 1.46, 1.74, 0.12, wu, 43.5, v13 + vSign * 0.09);
      }
      // 14F 顶冠左右各 3 组竖长窗
      for (let ci = 0; ci < 3; ci += 1) {
        const wu = 0.4 + side * (6.6 + ci * 2.45);
        pushBox(frameGeos, 1.42, 2.75, 0.16, wu, 47.25, v14 + vSign * 0.05);
        pushBox(slotGlassGeos, 1.20, 2.50, 0.12, wu, 47.25, v14 + vSign * 0.09);
      }
    }
    // 14F 南北中央 6 道窄竖缝窗
    for (let i = 0; i < 6; i += 1) {
      pushBox(slotGlassGeos, 0.68, 2.75, 0.24, 0.4 + (i - 2.5) * 1.65, 47.25, v14 + vSign * 0.07);
    }

    // 中央 3 列明亮青绿幕墙竖轴（通高至 12F 顶）+ 13F 7 格横向 T 字幕墙（南北镜像！）
    const shaftBot = vSign < 0 ? 12.0 : 9.4;
    const shaftH = 41.70 - shaftBot;
    const shaftMid = shaftBot + shaftH * 0.5;
    const glassShaft = new THREE.Mesh(new THREE.BoxGeometry(8.8, shaftH, 0.45), curtainGlassMat);
    glassShaft.position.set(0.4, shaftMid, vShaft);
    const glassCrownT = new THREE.Mesh(new THREE.BoxGeometry(19.6, 3.2, 0.50), curtainGlassMat);
    glassCrownT.position.set(0.4, 43.5, vT);
    wrap.add(glassShaft, glassCrownT);
    for (let mi = 0; mi <= 3; mi += 1) {
      pushBox(mullionGeos, 0.18, shaftH + 0.1, 0.56, 0.4 - 4.4 + mi * (8.8 / 3), shaftMid, vShaft + vSign * 0.06);
    }
    for (let fy = Math.ceil(shaftBot / 3.3) * 3.3; fy <= 40.5; fy += 3.3) {
      pushBox(mullionGeos, 8.9, 0.12, 0.52, 0.4, fy, vShaft + vSign * 0.04);
    }
    for (let mi = 0; mi <= 7; mi += 1) {
      pushBox(mullionGeos, 0.18, 3.25, 0.58, 0.4 - 9.8 + mi * (19.6 / 7), 43.5, vT + vSign * 0.05);
    }
  }

  // 主塔北侧 12 级三股花岗岩大台阶（2 道白斜栏板 + 两侧斜坡修剪绿篱护坎 + 偏左无障碍坡道）+ 4 柱 3 跨夹墩红檐门廊
  const northStepRise = 3.6;
  const northStepRun = 7.2;
  for (let si = 0; si < 12; si += 1) {
    const frac = (si + 1) / 12;
    const stH = northStepRise * frac;
    const stD = northStepRun - si * (northStepRun / 12);
    const st = new THREE.Mesh(new THREE.BoxGeometry(18.0, stH, stD), rusticatedPlinthMat);
    st.position.set(0.4, stH * 0.5, -19.2 - stD * 0.5);
    st.receiveShadow = true;
    wrap.add(st);
  }
  const nTilt = Math.atan2(northStepRise, northStepRun);
  const nLen = Math.hypot(northStepRun, northStepRise);
  // 2 道白色斜坡栏板（分三股）+ 两侧外沿斜栏板；北立面朝 -Z 向北降坡，故绕 X 轴取 -nTilt
  for (const bx of [-9.2, -3.1, 3.1, 9.2]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.95, nLen), creamTrimMat);
    rail.position.set(0.4 + bx, northStepRise * 0.5 + 0.36, -19.2 - northStepRun * 0.5);
    rail.rotation.x = -nTilt;
    rail.castShadow = true;
    wrap.add(rail);
  }
  // 两侧实心直角三角棱柱斜坡修剪绿篱护坎（高端贴 z=-19.2 紧靠建筑，向北 -Z 平缓收尖至地面）
  const wedgeShape = new THREE.Shape();
  wedgeShape.moveTo(0, 0);
  wedgeShape.lineTo(northStepRun, 0);
  wedgeShape.lineTo(0, northStepRise);
  wedgeShape.closePath();
  const hedgeWedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: 6.2, bevelEnabled: false });
  hedgeWedgeGeo.translate(0, 0, -3.1);
  hedgeWedgeGeo.rotateY(Math.PI / 2); // +x -> -z, extruded z -> +x
  for (const side of [-1, 1]) {
    const slopeHedge = new THREE.Mesh(hedgeWedgeGeo, hedgeSlopeMat);
    slopeHedge.position.set(0.4 + side * 12.6, 0, -19.2);
    slopeHedge.castShadow = true;
    slopeHedge.receiveShadow = true;
    wrap.add(slopeHedge);
  }
  // 偏左（自北向南望偏东 +U）实心三角楔体无障碍斜坡道（抬高至踏步外棱线之上 +0.04m，防止被踏步外角吞没）
  const rampShape = new THREE.Shape();
  rampShape.moveTo(0, 0);
  rampShape.lineTo(northStepRun, 0);
  rampShape.lineTo(0, northStepRise + 0.32);
  rampShape.closePath();
  const rampWedgeGeo = new THREE.ExtrudeGeometry(rampShape, { depth: 2.2, bevelEnabled: false });
  rampWedgeGeo.translate(0, 0, -1.1);
  rampWedgeGeo.rotateY(Math.PI / 2);
  const rampSlope = new THREE.Mesh(rampWedgeGeo, rusticatedPlinthMat);
  rampSlope.position.set(6.15, 0, -19.2);
  rampSlope.castShadow = true;
  rampSlope.receiveShadow = true;
  wrap.add(rampSlope);

  // 北 4 柱 3 跨夹墩收口红檐门廊（两片红瓦陡坡檐内嵌于中央高额枋与高起的外侧粉褐转角墩柱之间）
  const buildPortico = (vSign, baseY, vBase) => {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(19.6, baseY, 5.4), rusticatedPlinthMat);
    deck.position.set(0.4, baseY * 0.5, vBase + vSign * 2.7);
    deck.receiveShadow = true;
    wrap.add(deck);
    const fasciaY = baseY + 6.75;
    const midFascia = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.4, 5.2), porticoGraniteMat);
    midFascia.position.set(0.4, fasciaY, vBase + vSign * 2.7);
    midFascia.castShadow = true;
    wrap.add(midFascia);
    // 2 根内柱 + 2 座高起外侧粉褐转角墩柱（高出红檐夹墩收口！）
    for (const px of [-3.9, 3.9]) {
      const innerPier = new THREE.Mesh(new THREE.BoxGeometry(1.35, 5.6, 1.45), porticoGraniteMat);
      innerPier.position.set(0.4 + px, baseY + 2.8, vBase + vSign * 4.4);
      innerPier.castShadow = true;
      wrap.add(innerPier);
      if (vSign < 0) {
        // 北大门廊内柱拉丝铜学院铭牌装饰
        for (let pi = 0; pi < 3; pi += 1) {
          pushBox(brassGeos, 0.42, 0.62, 0.08, 0.4 + px + (pi - 1) * 0.36, baseY + 1.85 + (pi % 2) * 0.85, vBase - 5.14);
        }
      }
    }
    for (const side of [-1, 1]) {
      const outerPier = new THREE.Mesh(new THREE.BoxGeometry(1.85, 8.6, 3.4), porticoGraniteMat);
      outerPier.position.set(0.4 + side * 8.65, baseY + 4.3, vBase + vSign * 3.4);
      outerPier.castShadow = true;
      wrap.add(outerPier);
      // 夹于中央额枋 (±4.8) 与外侧高墩 (±7.72) 之间的鲜红陡坡瓦檐
      const flap = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.38, 2.6), redTileMat);
      flap.position.set(0.4 + side * 6.26, fasciaY - 0.65, vBase + vSign * 4.45);
      flap.rotation.x = vSign * 0.48;
      flap.castShadow = true;
      wrap.add(flap);
    }
    pushBox(frameGeos, 10.6, 4.4, 0.35, 0.4, baseY + 2.2, vBase + vSign * 0.12);
    pushBox(slotGlassGeos, 10.0, 4.0, 0.22, 0.4, baseY + 2.1, vBase + vSign * 0.20);
    for (const mx of [-2.8, 0.4, 3.6]) pushBox(mullionGeos, 0.14, 4.1, 0.28, mx, baseY + 2.1, vBase + vSign * 0.24);
  };
  buildPortico(-1, northStepRise, -13.75);

  // 正南贴地 3–4 级低踏步暖粉褐大门廊（无南凸报告厅！）
  for (let si = 0; si < 4; si += 1) {
    const sh = 0.95 * ((si + 1) / 4);
    const sd = 2.4 - si * 0.56;
    const st = new THREE.Mesh(new THREE.BoxGeometry(16.8, sh, sd), rusticatedPlinthMat);
    st.position.set(0.4, sh * 0.5, 19.85 + sd * 0.5);
    st.receiveShadow = true;
    wrap.add(st);
  }
  buildPortico(1, 0.95, 14.45);

  // 主塔东/西立面（u = +22.5 / -21.7，12F 主体 + 13F 横条窗 + 14F 5 窄竖缝与成对双联 2×2 角窗）
  for (const outU of [-1, 1]) {
    const u14 = 0.4 + outU * 13.8;
    const u13 = 0.4 + outU * 18.4;
    const u12 = 0.4 + outU * 22.1;
    // 14F：5 道极窄竖条缝窗 + 南北角各一对 2×2 双联窗
    for (let i = -2; i <= 2; i += 1) {
      pushBox(slotGlassGeos, 0.22, 2.55, 0.48, u14 + outU * 0.04, 47.25, 0.35 + i * 1.35);
    }
    for (const cv of [-6.0, 6.7]) {
      for (const dv of [-0.98, 0.98]) {
        pushBox(frameGeos, 0.18, 2.42, 1.55, u14 + outU * 0.05, 47.25, cv + dv);
        pushBox(slotGlassGeos, 0.12, 2.16, 1.32, u14 + outU * 0.09, 47.25, cv + dv);
        pushBox(mullionGeos, 0.16, 2.18, 0.08, u14 + outU * 0.11, 47.25, cv + dv);
        pushBox(mullionGeos, 0.16, 0.08, 1.34, u14 + outU * 0.11, 47.25, cv + dv);
      }
    }
    for (let li = 0; li < 6; li += 1) {
      pushBox(lampGeos, 0.24, 0.28, 0.22, u14, 49.34, -7.2 + li * 3.0);
    }
    // 13F：中央宽幅 4 格横条窗
    pushBox(frameGeos, 0.22, 1.72, 6.95, u13 + outU * 0.06, 43.5, 0.35);
    pushBox(slotGlassGeos, 0.14, 1.50, 6.65, u13 + outU * 0.11, 43.5, 0.35);
    for (let mi = 1; mi <= 3; mi += 1) {
      pushBox(mullionGeos, 0.18, 1.54, 0.10, u13 + outU * 0.13, 43.5, -3.0 + mi * 1.67);
    }
    // 12F–6F 露于 5F 连接翼之上
    for (const rv of [-3.15, 3.85]) {
      pushBox(ribGeos, 0.56, 22.8, 0.42, u12 + outU * 0.22, 30.2, rv);
    }
    for (const fy of [20.25, 23.55, 26.85, 30.15, 33.45, 36.75, 40.05]) {
      pushBox(frameGeos, 0.20, 1.98, 6.72, u12 + outU * 0.05, fy, 0.35);
      pushBox(slotGlassGeos, 0.14, 1.76, 6.48, u12 + outU * 0.09, fy, 0.35);
      for (let mi = 1; mi <= 3; mi += 1) {
        pushBox(mullionGeos, 0.18, 1.80, 0.09, u12 + outU * 0.11, fy, -2.9 + mi * 1.62);
      }
      for (const sv of [-5.6, 6.3]) {
        pushBox(frameGeos, 0.18, 1.40, 1.64, u12 + outU * 0.05, fy, sv);
        pushBox(slotGlassGeos, 0.12, 1.18, 1.42, u12 + outU * 0.09, fy, sv);
      }
    }
  }

  // ② 东西对称 5F 中空天井内院连接翼（拆分为北/南/西/东四条围合楼体，深黑防水顶+成排空调机组）
  const innerSpecs = [
    { u: -31.8, v: -3.75, w: 20.6, d: 45.1, porchU: -38.5, innerU: -21.5, outX: -1 },
    { u: 33.4, v: -3.75, w: 22.2, d: 45.1, porchU: 40.9, innerU: 22.3, outX: 1 },
  ];
  for (const is of innerSpecs) {
    const northV = is.v - is.d * 0.5;
    const southV = is.v + is.d * 0.5;
    const barD = 7.4; // 南北条楼进深（估算）
    const barW = 5.4; // 东西边廊进深（估算）
    // 北条楼 + 南条楼 + 外侧/内侧连廊（留中空露天天井！）
    addBox(is.u, northV + barD * 0.5, is.w, barD, 1.65, 17.15);
    addBox(is.u, southV - barD * 0.5, is.w, barD, 1.65, 17.15);
    addBox(is.u + is.outX * (is.w * 0.5 - barW * 0.5), is.v, barW, is.d - barD * 2 + 0.4, 1.65, 17.15);
    addBox(is.u - is.outX * (is.w * 0.5 - barW * 0.5), is.v, barW, is.d - barD * 2 + 0.4, 1.65, 17.15);
    // 天井深灰地面铺装
    const cW = is.w - barW * 2;
    const cD = is.d - barD * 2;
    pushBox(roofWellGeos, cW + 0.4, 0.25, cD + 0.4, is.u, 1.72, is.v);
    // 北/南条楼深黑防水卷材平屋面 + 白色女儿墙 + 成排大型白色空调机组
    for (const [rv, acRows] of [[northV + barD * 0.5, 1], [southV - barD * 0.5, 2]]) {
      pushBox(roofWellGeos, is.w - 0.9, 0.16, barD - 0.9, is.u, 18.88, rv);
      for (let ri = 0; ri < acRows; ri += 1) {
        const zOff = acRows === 1 ? 0 : (ri === 0 ? -1.4 : 1.4);
        for (let ai = 0; ai < 5; ai += 1) {
          pushBox(acGeos, 1.85, 1.35, 1.45, is.u - 6.8 + ai * 3.4, 19.62, rv + zOff);
        }
      }
    }
    // 东西连廊平屋面
    pushBox(roofWellGeos, barW - 0.8, 0.16, cD + 0.4, is.u + is.outX * (is.w * 0.5 - barW * 0.5), 18.88, is.v);
    pushBox(roofWellGeos, barW - 0.8, 0.16, cD + 0.4, is.u - is.outX * (is.w * 0.5 - barW * 0.5), 18.88, is.v);
    // 四面外圈女儿墙
    for (const [pu, pv, pw, pd] of [
      [is.u, northV + 0.22, is.w, 0.44], [is.u, southV - 0.22, is.w, 0.44],
      [is.u - is.w * 0.5 + 0.22, is.v, 0.44, is.d], [is.u + is.w * 0.5 - 0.22, is.v, 0.44, is.d],
    ]) pushBox(ribGeos, pw, 0.85, pd, pu, 19.22, pv);
    // 天井四面内壁分层栏板与窗阵
    for (const fl of [0, 1, 2, 3, 4]) {
      const fy = 3.4 + fl * 3.3;
      const by = 2.0 + fl * 3.3;
      for (const zv of [northV + barD, southV - barD]) {
        const zIn = zv === northV + barD ? 1 : -1;
        pushBox(ribGeos, cW, 0.9, 0.22, is.u, by + 0.5, zv + zIn * 0.10);
        pushBox(slotGlassGeos, cW - 1.2, 1.85, 0.14, is.u, fy + 0.35, zv + zIn * 0.04);
      }
      for (const xv of [is.u - cW * 0.5, is.u + cW * 0.5]) {
        const xIn = xv < is.u ? 1 : -1;
        pushBox(ribGeos, 0.22, 0.9, cD, xv + xIn * 0.10, by + 0.5, is.v);
        pushBox(slotGlassGeos, 0.14, 1.85, cD - 1.2, xv + xIn * 0.04, fy + 0.35, is.v);
      }
    }

    // 南北外立面 10 槽 11 肋（南面平齐，无旧版红顶南门厅！）
    const spanW = is.w - 1.6;
    const step = spanW / 10;
    for (let k = 0; k <= 10; k += 1) {
      const ku = is.u - spanW * 0.5 + k * step;
      pushBox(ribGeos, 0.40, 13.0, 0.56, ku, 11.9, northV - 0.24);
      pushBox(ribGeos, 0.40, 13.0, 0.56, ku, 11.9, southV + 0.24);
    }
    for (let k = 0; k < 10; k += 1) {
      const wu = is.u - spanW * 0.5 + (k + 0.5) * step;
      for (const fy of [7.1, 10.5, 13.9, 17.1]) {
        pushBox(slotGlassGeos, step - 0.52, 2.55, 0.14, wu, fy, northV - 0.10);
        pushBox(slotGlassGeos, step - 0.52, 2.55, 0.14, wu, fy, southV + 0.10);
      }
      pushBox(frameGeos, step - 0.52, 1.95, 0.22, wu, 3.3, northV - 0.14);
      pushBox(slotGlassGeos, step - 0.68, 1.72, 0.20, wu, 3.3, northV - 0.20);
      pushBox(frameGeos, step - 0.52, 1.95, 0.22, wu, 3.3, southV + 0.14);
      pushBox(slotGlassGeos, step - 0.68, 1.72, 0.20, wu, 3.3, southV + 0.20);
    }
    for (const sy of [5.4, 8.8, 12.2, 15.6]) {
      pushBox(ribGeos, spanW + 0.4, 0.62, 0.50, is.u, sy, northV - 0.22);
      pushBox(ribGeos, spanW + 0.4, 0.62, 0.50, is.u, sy, southV + 0.22);
    }
    // 北/南内端外露山墙双列 5 层侧窗
    const endU = is.u + (is.u < 0 ? is.w * 0.5 : -is.w * 0.5);
    const outX = is.u < 0 ? 1 : -1;
    for (const fz of [-23.5, -19.2, 16.5]) {
      for (const fy of [3.3, 7.1, 10.5, 13.9, 17.0]) {
        pushBox(frameGeos, 0.20, 1.72, 1.65, endU + outX * 0.10, fy, fz);
        pushBox(slotGlassGeos, 0.18, 1.50, 1.45, endU + outX * 0.16, fy, fz);
      }
    }
    // 北侧红顶侧门厅（实景仅北侧有）
    const pBox = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.2, 3.4), creamTrimMat);
    pBox.position.set(is.porchU, 3.2, northV - 1.7);
    pBox.castShadow = true;
    const pRoof = new THREE.Mesh(new THREE.BoxGeometry(7.4, 1.05, 2.5), redTileMat);
    pRoof.position.set(is.porchU, 5.45, northV - 2.8);
    pRoof.rotation.x = -0.42;
    pRoof.castShadow = true;
    pushBox(frameGeos, 4.8, 3.0, 0.24, is.porchU, 2.7, northV - 3.42);
    pushBox(slotGlassGeos, 4.3, 2.7, 0.18, is.porchU, 2.7, northV - 3.50);
    pushBox(mullionGeos, 0.12, 2.75, 0.24, is.porchU, 2.7, northV - 3.54);
    wrap.add(pBox, pRoof);
  }

  // ③ 四座独立 6F 端角塔楼（截顶四坡红瓦裙顶 + 中央宽大深灰平顶凹井）
  const cornerTowers = [
    { u: -50.8, v: -18.3, w: 17.4, d: 15.6, side: -1, isNorth: true },
    { u: -49.1, v: 15.0, w: 14.2, d: 16.0, side: -1, isNorth: false },
    { u: 52.6, v: -19.5, w: 16.2, d: 15.2, side: 1, isNorth: true },
    { u: 52.0, v: 14.1, w: 15.0, d: 16.4, side: 1, isNorth: false },
  ];
  for (const ct of cornerTowers) {
    addBox(ct.u, ct.v, ct.w, ct.d, 1.65, 21.85);
    for (const [px, pz, pw, pd] of [
      [ct.u, ct.v - ct.d * 0.5 + 0.22, ct.w, 0.44],
      [ct.u, ct.v + ct.d * 0.5 - 0.22, ct.w, 0.44],
      [ct.u - ct.w * 0.5 + 0.22, ct.v, 0.44, ct.d],
      [ct.u + ct.w * 0.5 - 0.22, ct.v, 0.44, ct.d],
    ]) {
      pushBox(ribGeos, pw, 0.85, pd, px, 23.5 + 0.425, pz);
    }
    for (let li = 0; li < 5; li += 1) {
      const t = -0.38 + (li / 4) * 0.76;
      pushBox(lampGeos, 0.22, 0.24, 0.20, ct.u + t * ct.w, 24.47, ct.v + (ct.isNorth ? -1 : 1) * (ct.d * 0.5 - 0.2));
      pushBox(lampGeos, 0.20, 0.24, 0.22, ct.u + ct.side * (ct.w * 0.5 - 0.2), 24.47, ct.v + t * ct.d);
    }
    const tRoof = createHipRoof(ct.w - 1.2, ct.d - 1.2, 2.4, redTileMat);
    tRoof.position.set(ct.u, 23.58, ct.v);
    wrap.add(tRoof);
    // 截顶平凹井（盖平红顶尖脊形成实景平心截顶裙顶）
    pushBox(roofWellGeos, ct.w * 0.46, 0.24, ct.d * 0.46, ct.u, 25.38, ct.v);
    pushBox(ribGeos, ct.w * 0.48, 0.36, 0.28, ct.u, 25.44, ct.v - ct.d * 0.23);
    pushBox(ribGeos, ct.w * 0.48, 0.36, 0.28, ct.u, 25.44, ct.v + ct.d * 0.23);

    const outZ = ct.isNorth ? -1 : 1;
    const fz = ct.v + outZ * (ct.d * 0.5);
    const innerStart = ct.u - ct.side * (ct.w * 0.5 - 1.0);
    for (let ri = 0; ri <= 4; ri += 1) {
      pushBox(ribGeos, 0.44, 13.0, 0.58, innerStart + ct.side * (ri * 2.1), 11.9, fz + outZ * 0.24);
    }
    for (let si = 0; si < 4; si += 1) {
      const wu = innerStart + ct.side * ((si + 0.5) * 2.1);
      for (const fy of [7.1, 10.5, 13.9, 17.1]) {
        pushBox(slotGlassGeos, 1.56, 2.55, 0.14, wu, fy, fz + outZ * 0.10);
      }
    }
    const innerZ = -outZ;
    const fzIn = ct.v + innerZ * (ct.d * 0.5);
    for (let ci = 0; ci < 3; ci += 1) {
      const wu = ct.u + ct.side * (ct.w * 0.10 + ci * 2.15);
      for (const fy of [15.6, 18.2, 20.8]) {
        pushBox(frameGeos, 1.55, 1.68, 0.18, wu, fy, fzIn + innerZ * 0.08);
        pushBox(slotGlassGeos, 1.32, 1.46, 0.12, wu, fy, fzIn + innerZ * 0.12);
      }
    }
    for (const sy of [5.4, 8.8, 12.2, 15.6]) {
      pushBox(ribGeos, 8.8, 0.62, 0.52, innerStart + ct.side * 4.2, sy, fz + outZ * 0.22);
    }
    const outerU = ct.u + ct.side * (ct.w * 0.5 - 3.2);
    if (ct.isNorth) {
      pushBox(frameGeos, 1.85, 1.85, 0.18, outerU, 17.0, fz + outZ * 0.10);
      pushBox(slotGlassGeos, 1.55, 1.55, 0.22, outerU, 17.0, fz + outZ * 0.13);
    } else {
      for (const fy of [7.1, 10.5, 13.9, 17.0]) {
        pushBox(frameGeos, 1.45, 1.55, 0.18, outerU, fy, fz + outZ * 0.10);
        pushBox(slotGlassGeos, 1.22, 1.32, 0.14, outerU, fy, fz + outZ * 0.14);
      }
      for (const dOff of [-1.2, 1.2]) {
        pushBox(frameGeos, 1.15, 2.15, 0.18, outerU + dOff, 3.2, fz + outZ * 0.10);
        pushBox(slotGlassGeos, 0.94, 1.92, 0.14, outerU + dOff, 3.2, fz + outZ * 0.14);
      }
      const cheekU = ct.u - ct.side * (ct.w * 0.5);
      for (const fy of [7.1, 10.5, 13.9, 17.0, 20.8]) {
        pushBox(frameGeos, 0.18, 1.55, 1.55, cheekU - ct.side * 0.08, fy, 20.6);
        pushBox(slotGlassGeos, 0.14, 1.32, 1.32, cheekU - ct.side * 0.12, fy, 20.6);
      }
    }
    for (let wi = 0; wi < 5; wi += 1) {
      const wu = ct.u - ct.w * 0.40 + (wi / 4) * (ct.w * 0.80);
      pushBox(frameGeos, 2.2, 2.0, 0.18, wu, 20.8, fz + outZ * 0.10);
      pushBox(slotGlassGeos, 1.92, 1.72, 0.22, wu, 20.8, fz + outZ * 0.13);
      pushBox(mullionGeos, 0.10, 1.76, 0.25, wu, 20.8, fz + outZ * 0.15);
    }

    const outU = ct.side;
    const uFace = ct.u + outU * (ct.w * 0.5);
    const vOutSign = ct.isNorth ? -1 : 1;
    const vOutC = ct.v + vOutSign * (ct.d * 0.25);
    const vInC = ct.v - vOutSign * (ct.d * 0.25);
    for (let wi = 0; wi < 4; wi += 1) {
      const wv = vOutC - 2.6 + wi * 1.73;
      pushBox(frameGeos, 0.18, 1.85, 1.25, uFace + outU * 0.08, 20.8, wv);
      pushBox(slotGlassGeos, 0.14, 1.62, 1.04, uFace + outU * 0.12, 20.8, wv);
    }
    for (const [fy, wh] of [[3.3, 2.0], [7.1, 1.75], [10.5, 1.75], [13.9, 1.75], [17.0, 1.75]]) {
      for (const dv of [-0.95, 0.95]) {
        pushBox(frameGeos, 0.18, wh, 1.48, uFace + outU * 0.08, fy, vOutC + dv);
        pushBox(slotGlassGeos, 0.14, wh - 0.22, 1.26, uFace + outU * 0.12, fy, vOutC + dv);
      }
    }
    for (let wi = 0; wi < 4; wi += 1) {
      const wv = vInC - 2.6 + wi * 1.73;
      pushBox(frameGeos, 0.18, 1.85, 1.25, uFace + outU * 0.08, 20.8, wv);
      pushBox(slotGlassGeos, 0.14, 1.62, 1.04, uFace + outU * 0.12, 20.8, wv);
    }
    for (const fy of [7.1, 10.5, 13.9, 17.0]) {
      const cnt = ct.isNorth ? 4 : 2;
      for (let wi = 0; wi < cnt; wi += 1) {
        const wv = cnt === 4 ? vInC - 2.6 + wi * 1.73 : vInC - 0.95 + wi * 1.9;
        pushBox(frameGeos, 0.18, 1.75, cnt === 4 ? 1.25 : 1.48, uFace + outU * 0.08, fy, wv);
        pushBox(slotGlassGeos, 0.14, 1.52, cnt === 4 ? 1.04 : 1.26, uFace + outU * 0.12, fy, wv);
      }
    }
    for (const pvOff of [-2.92, 2.92]) {
      pushBox(ribGeos, 0.75, 5.6, 0.75, uFace + outU * 2.42, 2.8, vInC + pvOff);
      pushBox(ribGeos, 2.8, 1.55, 0.44, uFace + outU * 1.40, 4.82, vInC + pvOff);
    }
    const cCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.30, 5.85), redTileMat);
    cCanopy.position.set(uFace + outU * 1.45, 4.85, vInC);
    cCanopy.rotation.z = -outU * 0.61;
    cCanopy.castShadow = true;
    wrap.add(cCanopy);
    pushBox(frameGeos, 0.22, 3.2, 5.0, uFace + outU * 0.10, 3.25, vInC);
    pushBox(slotGlassGeos, 0.16, 2.95, 4.7, uFace + outU * 0.16, 3.25, vInC);
    for (const mv of [-1.2, 0, 1.2]) pushBox(mullionGeos, 0.20, 2.98, 0.10, uFace + outU * 0.19, 3.25, vInC + mv);
    for (let si = 0; si < 3; si += 1) {
      const sh = 1.65 * (1 - si / 3);
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.56, sh, 5.8), rusticatedPlinthMat);
      st.position.set(uFace + outU * (2.88 + si * 0.52), sh * 0.5, vInC);
      st.receiveShadow = true;
      wrap.add(st);
    }
  }

  // ④ 东西对称 3F 报告厅翼（单层截顶红瓦裙顶 + 中央宽大深灰平顶凹井，替换旧双层叠红顶）
  const audSpecs = [
    { u: -58.1, v: -2.25, w: 28.6, d: 16.5, side: -1, endU: -72.4 },
    { u: 59.3, v: -3.1, w: 29.2, d: 17.6, side: 1, endU: 73.9 },
  ];
  for (const aud of audSpecs) {
    addBox(aud.u, aud.v, aud.w, aud.d, 4.6, 9.0);
    addBox(aud.u - aud.side * 1.2, aud.v, aud.w - 2.4, aud.d - 0.8, 1.65, 2.95);
    const colSpan = aud.d - 1.1;
    for (let ci = 0; ci < 4; ci += 1) {
      const cv = aud.v - colSpan * 0.5 + (ci / 3) * colSpan;
      pushBox(ribGeos, 0.85, 4.6, 0.85, aud.endU - aud.side * 0.45, 2.3, cv);
    }
    for (let bi = 0; bi < 3; bi += 1) {
      const bv = aud.v - colSpan * 0.5 + (bi + 0.5) * (colSpan / 3);
      for (const dv of [-1.05, 1.05]) {
        pushBox(frameGeos, 0.18, 2.2, 1.85, aud.endU - aud.side * 2.42, 3.1, bv + dv);
        pushBox(slotGlassGeos, 0.12, 1.98, 1.65, aud.endU - aud.side * 2.46, 3.1, bv + dv);
        pushBox(mullionGeos, 0.16, 2.00, 0.08, aud.endU - aud.side * 2.49, 3.1, bv + dv);
        pushBox(mullionGeos, 0.16, 0.08, 1.68, aud.endU - aud.side * 2.49, 3.45, bv + dv);
      }
    }
    const winStepBay = colSpan / 3;
    for (const fy of [6.3, 9.7]) {
      for (let bi = 0; bi < 3; bi += 1) {
        const bayStart = aud.v - colSpan * 0.5 + bi * winStepBay;
        for (let wi = 0; wi < 4; wi += 1) {
          const wv = bayStart + 0.55 + (wi + 0.5) * ((winStepBay - 1.1) / 4);
          pushBox(frameGeos, 0.18, 2.25, 0.92, aud.endU + aud.side * 0.05, fy, wv);
          pushBox(slotGlassGeos, 0.12, 2.04, 0.76, aud.endU + aud.side * 0.09, fy, wv);
          pushBox(mullionGeos, 0.16, 0.08, 0.78, aud.endU + aud.side * 0.11, fy + 0.55, wv);
        }
      }
    }
    for (const [pu, pv, pw, pd] of [
      [aud.u, aud.v - aud.d * 0.5 + 0.22, aud.w, 0.44],
      [aud.u, aud.v + aud.d * 0.5 - 0.22, aud.w, 0.44],
      [aud.u - aud.w * 0.5 + 0.22, aud.v, 0.44, aud.d],
      [aud.u + aud.w * 0.5 - 0.22, aud.v, 0.44, aud.d],
    ]) {
      pushBox(ribGeos, pw, 1.15, pd, pu, 14.08, pv);
    }
    for (let li = 0; li < 9; li += 1) {
      pushBox(lampGeos, 0.20, 0.24, 0.22, aud.endU, 14.78, aud.v - aud.d * 0.44 + (li / 8) * (aud.d * 0.88));
    }
    // 单层截顶四坡红瓦裙顶 + 宽大深灰平顶凹井
    const audRoof = createHipRoof(aud.w - 1.8, aud.d - 1.8, 2.2, redTileMat);
    audRoof.position.set(aud.u, 13.85, aud.v);
    wrap.add(audRoof);
    pushBox(roofWellGeos, aud.w * 0.56, 0.26, aud.d * 0.50, aud.u, 15.62, aud.v);
    pushBox(ribGeos, aud.w * 0.58, 0.36, 0.26, aud.u, 15.68, aud.v - aud.d * 0.25);
    pushBox(ribGeos, aud.w * 0.58, 0.36, 0.26, aud.u, 15.68, aud.v + aud.d * 0.25);
    for (const vSide of [-1, 1]) {
      const sv = aud.v + vSide * (aud.d * 0.5);
      const gu = aud.endU - aud.side * 2.35;
      const sg = new THREE.Mesh(new THREE.BoxGeometry(2.3, 7.2, 0.30), curtainGlassMat);
      sg.position.set(gu, 8.2, sv + vSide * 0.12);
      wrap.add(sg);
      for (const mv of [-1.15, 0, 1.15]) pushBox(mullionGeos, 0.08, 7.24, 0.36, gu + mv, 8.2, sv + vSide * 0.16);
      for (let ty = 5.4; ty <= 11.4; ty += 1.2) pushBox(mullionGeos, 2.36, 0.08, 0.36, gu, ty, sv + vSide * 0.16);
      pushBox(frameGeos, 2.1, 1.9, 0.18, gu, 3.1, aud.v + vSide * (aud.d * 0.5 - 0.40));
      pushBox(slotGlassGeos, 1.88, 1.66, 0.14, gu, 3.1, aud.v + vSide * (aud.d * 0.5 - 0.34));
    }
  }

  addMerged(wrap, ribGeos, creamTrimMat);
  addMerged(wrap, frameGeos, winFrameMat);
  addMerged(wrap, mullionGeos, mullionMat);
  addMerged(wrap, slotGlassGeos, darkWinGlassMat, { castShadow: false });
  addMerged(wrap, steelGeos, silverMetalMat);
  addMerged(wrap, lampGeos, blackSteelMat);
  addMerged(wrap, roofWellGeos, darkRoofWellMat);
  addMerged(wrap, acGeos, mullionMat);
  addMerged(wrap, brassGeos, brassPlaqueMat, { castShadow: false });

  return { bodyMesh: mainTower, highlightMeshes, extraWallMats: [darkWinGlassMat] };
}

// 2) 荷花池 002逸夫图书馆（Round 2 精修：平滑米砂/玫瑰褐石材零波点零叠影 + 缩紧凑镂空冠架 + 矮平五红顶 + 东附楼护栏与菱形窗）
export function buildHehuachiYifuLibrary(bGroup, ring, mats, darkPortalMat, roofPbr, stoneBump) {
  const blHero = getCachedBlenderModelSync('buildings', 'hehuachi_yifu_library');
  if (blHero?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(291.0, 0, -211.9);
    wrap.rotation.y = (2.0 * Math.PI) / 180;
    bGroup.add(wrap);
    blHero.group.userData.noMerge = true;
    blHero.group.traverse((o) => { o.userData.noMerge = true; });
    wrap.add(blHero.group);
    const yifuSign = createSignMesh('逸 夫 图 书 馆', 'yifu_terracotta_gold', 10.6, 2.4, { transparent: false });
    yifuSign.rotation.y = -Math.PI / 2;
    yifuSign.position.set(-58.42, 14.3, 0.0);
    yifuSign.userData.noMerge = true;
    wrap.add(yifuSign);
    const subLibSign = createSignMesh('扬州大学图书馆', 'gold_brown_plaque', 5.2, 0.92, { transparent: false });
    subLibSign.rotation.y = -Math.PI / 2;
    subLibSign.position.set(-55.72, 4.15, 0.0);
    subLibSign.userData.noMerge = true;
    wrap.add(subLibSign);
    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(126.5, 30.0, 67.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(0.75, 15.0, 0.0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const redTileMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getCrispTileRoofTexture('#dc3230'),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.08,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.78,
    metalness: 0.04,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.96 });
  const roseGraniteMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getSmoothPanelTexture('#c4968c', '#a2746a', { cols: 4, rows: 4 }),
    roughness: 0.64,
    metalness: 0.04,
  }), 2.4, 0.76);
  const creamWall = new THREE.MeshStandardMaterial({
    map: getSmoothPanelTexture('#e7dcc9', '#d2c4ad', { cols: 4, rows: 4 }),
    roughness: 0.78,
    metalness: 0.02,
  });
  const creamTrimMat = getCachedSolidMat('#e6dcc8', 0.74, 0.03);
  const latticeWhiteMat = getCachedSolidMat('#f0eee8', 0.72, 0.03);
  const darkBaseMat = getCachedSolidMat('#5c5a57', 0.86, 0.04);
  const plazaApronMat = new THREE.MeshStandardMaterial({
    map: getSmoothPanelTexture('#c2c7ce', '#9da4ad', { cols: 5, rows: 5 }),
    roughness: 0.84,
  });
  const flatRoofDarkMat = getCachedSnowRoofMat('#686c70', 0.88);
  const tealGlassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveTealCurtainTexture('#2aa2a8'),
    emissive: '#10585c',
    emissiveIntensity: 0.10,
    roughness: 0.14,
    metalness: 0.42,
    envMapIntensity: 1.9,
  });
  const winGlassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#5b8194'),
    color: '#cce0ea',
    emissive: '#ffdca0',
    emissiveMap: getWindowNightEmissiveTexture(),
    emissiveIntensity: 0.0,
    roughness: 0.14,
    metalness: 0.42,
  });
  const deepRoseGraniteMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getSmoothPanelTexture('#7e4d41', '#633930', { cols: 3, rows: 3 }),
    roughness: 0.44,
    metalness: 0.08,
  }), 2.4, 0.76);
  const acBoxMat = getCachedSolidMat('#e8eaec', 0.65, 0.15);
  const darkLampMat = getCachedSolidMat('#2d3135', 0.50, 0.40);
  const silverRailMat = getCachedSolidMat('#eef1f4', 0.30, 0.70);
  const hvacMat = getCachedSolidMat('#a8adb0', 0.70, 0.16);

  const plinthShape = shapeFromRing(ring);
  const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, { depth: 0.9, bevelEnabled: false, curveSegments: 1 });
  plinthGeo.rotateX(-Math.PI / 2);
  const plinthMesh = new THREE.Mesh(plinthGeo, darkBaseMat);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  bGroup.add(plinthMesh);

  const wrap = new THREE.Group();
  wrap.position.set(291.0, 0, -211.9);
  wrap.rotation.y = (2.0 * Math.PI) / 180;
  bGroup.add(wrap);

  // 西入口浅灰花岗岩迎宾前坪（承接西侧大台阶）
  const westApron = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.14, 62.0), plazaApronMat);
  westApron.position.set(-65.5, 0.07, -0.4);
  westApron.receiveShadow = true;
  wrap.add(westApron);

  const highlightMeshes = [];
  const finGeos = [];
  const glassGeos = [];
  const winGeos = [];
  const latticeGeos = [];
  const railGeos = [];
  const hvacGeos = [];
  const acGeos = [];
  const lampGeos = [];
  const addBox = (u, v, w, d, y0, h, mat = creamWall) =>
    addUvBox(wrap, u, v, w, d, y0, h, mat, flatRoofDarkMat, darkBaseMat, highlightMeshes);

  // 分层竖肋立面助手：1F 独立方窗 + 1F/2F 横腰带 + 2F–4F 逐层独立窗与实墙腰带 + 5F 三联高窗
  const addRibbedFacadeX = (u0, u1, vWall, outZ, bays5F, { isCantilever = false, v5F = vWall, addAC = false } = {}) => {
    const bays24 = bays5F * 2;
    const step24 = (u1 - u0) / bays24;
    const step5 = (u1 - u0) / bays5F;
    // 1F 独立白框方窗
    for (let i = 0; i < bays24; i += 1) {
      const cu = u0 + (i + 0.5) * step24;
      const ww = Math.max(0.85, step24 * 0.62);
      pushBox(finGeos, ww + 0.18, 1.82, 0.12, cu, 2.65, vWall + outZ * 0.05);
      pushBox(winGeos, ww, 1.62, 0.08, cu, 2.65, vWall + outZ * 0.10);
      pushBox(finGeos, ww + 0.04, 0.07, 0.10, cu, 2.98, vWall + outZ * 0.13);
      pushBox(finGeos, 0.06, 1.64, 0.10, cu, 2.65, vWall + outZ * 0.13);
    }
    // 1F/2F 连续水平腰带（终止竖向壁肋）
    pushBox(finGeos, u1 - u0 + 0.2, 0.80, 0.34, (u0 + u1) * 0.5, 4.5, vWall + outZ * 0.16);
    // 2F–4F 竖肋与逐层独立窗（实墙腰带分隔，西主馆适当减薄肋深便于斜视观窗）
    const ribD = isCantilever ? 0.56 : 0.36;
    for (let i = 0; i <= bays24; i += 1) {
      const fu = u0 + i * step24;
      pushBox(finGeos, 0.42, 10.2, ribD, fu, 10.0, vWall + outZ * (ribD * 0.5));
    }
    for (let i = 0; i < bays24; i += 1) {
      const cu = u0 + (i + 0.5) * step24;
      const ww = Math.max(0.80, step24 - 0.58);
      for (const [fi, wy] of [[0, 6.55], [1, 9.95], [2, 13.35]]) {
        pushBox(finGeos, ww + 0.16, 2.02, 0.12, cu, wy, vWall + outZ * 0.06);
        pushBox(winGeos, ww, 1.82, 0.08, cu, wy, vWall + outZ * 0.11);
        pushBox(finGeos, ww + 0.04, 0.07, 0.10, cu, wy + 0.34, vWall + outZ * 0.14);
        pushBox(finGeos, 0.06, 1.84, 0.10, cu, wy, vWall + outZ * 0.14);
        if (addAC && ((i * 7 + fi * 3) % 5 === 0)) {
          pushBox(acGeos, 0.72, 0.52, 0.32, cu + 0.18, wy - 1.25, vWall + outZ * 0.20);
        }
      }
    }
    // 5F 宽幅三联高窗带
    for (let i = 0; i < bays5F; i += 1) {
      const cu = u0 + (i + 0.5) * step5;
      const ww = Math.max(1.8, step5 * 0.74);
      const zOff = isCantilever ? outZ * 0.06 : outZ * 0.06;
      pushBox(finGeos, ww + 0.18, 1.88, 0.14, cu, 17.05, v5F + zOff);
      pushBox(winGeos, ww, 1.68, 0.10, cu, 17.05, v5F + outZ * 0.11);
      pushBox(finGeos, ww + 0.04, 0.07, 0.12, cu, 17.36, v5F + outZ * 0.14);
      for (const mv of [-ww / 6, ww / 6]) {
        pushBox(finGeos, 0.07, 1.70, 0.12, cu + mv, 17.05, v5F + outZ * 0.14);
      }
    }
  };

  // === A. 西侧 5F 回字形中空内院主馆 ===
  const northBar = addBox(-26.4, -23.6, 63.6, 16.2, 0.9, 18.3);
  addBox(-26.4, 22.65, 63.6, 15.7, 0.9, 18.3);
  addBox(-2.8, -0.35, 16.4, 30.3, 0.9, 18.3);
  addBox(-44.25, -0.35, 14.5, 30.3, 0.9, 18.3);
  const courtFloor = new THREE.Mesh(new THREE.BoxGeometry(26.4, 0.2, 30.6), darkBaseMat);
  courtFloor.position.set(-24.0, 0.95, -0.35);
  courtFloor.receiveShadow = true;
  wrap.add(courtFloor);
  // 南凸翼严格对齐 GIS（西凸翼 u:-40.2..-23.5, v:+33.45；东凸翼 u:-16.7..-2.3, v:+33.05）
  addBox(-31.85, 31.95, 16.7, 3.0, 0.9, 18.3);
  addBox(-9.5, 31.75, 14.4, 2.6, 0.9, 18.3);
  // 中央南退庭 5F 实墙横梁（青绿幕墙止于 4F 顶 y=15.1m）
  addBox(-20.1, 30.1, 6.8, 1.4, 15.1, 4.1, creamWall);
  // 北立面 NW / NE 实墙角墩微突出 0.4m 并高出女儿墙 0.4m（对照 006北门传达室（左右）_01.jpg）
  addBox(-54.55, -31.85, 7.5, 0.5, 0.9, 18.7, creamWall);
  addBox(1.72, -31.85, 7.45, 0.5, 0.9, 18.7, creamWall);
  addBox(-54.85, -0.4, 6.7, 31.2, 12.2, 7.0);

  // 五座高耸饱满鲜红四坡顶（四角抬高至 3.6m、中央 4.4m；移除多余屋脊镂空门框冠架，对照 BV1ws_0226 & 4K 俯瞰）
  const corners = [
    [-49.5, -23.5], [-49.5, 22.8], [-3.5, -23.5], [-3.5, 22.8],
  ];
  for (const [cu, cv] of corners) {
    addBox(cu, cv, 15.2, 14.2, 19.2, 1.8, creamTrimMat);
    pushBox(winGeos, 15.32, 0.72, 11.2, cu, 20.1, cv);
    pushBox(winGeos, 11.8, 0.72, 14.32, cu, 20.1, cv);
    for (let mi = -2; mi <= 2; mi += 1) {
      pushBox(finGeos, 15.40, 0.80, 0.22, cu, 20.1, cv + mi * 2.2);
      pushBox(finGeos, 0.22, 0.80, 14.40, cu + mi * 2.3, 20.1, cv);
    }
    const cr = createHipRoof(16.0, 15.0, 3.6, redTileMat);
    cr.position.set(cu, 21.0, cv);
    wrap.add(cr);
  }
  // 西入口 5F 主檐上方 6F–7F 米黄退台中央阁楼（两侧各 3 个带微型红瓦小披檐竖长窗 + 上层座鼓托高耸主红顶，层高估算）
  addBox(-42.0, -0.5, 19.2, 23.6, 19.2, 3.6, creamWall);
  for (const side of [-1, 1]) {
    for (let wi = 0; wi < 3; wi += 1) {
      const wz = -0.5 + side * (5.2 + wi * 2.2);
      pushBox(finGeos, 0.20, 2.25, 1.38, -51.66, 21.0, wz);
      pushBox(winGeos, 0.14, 2.02, 1.15, -51.72, 21.0, wz);
      const miniRed = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 1.55), redTileMat);
      miniRed.position.set(-51.96, 22.25, wz);
      miniRed.rotation.z = 0.52;
      wrap.add(miniRed);
    }
  }
  addBox(-42.0, -0.5, 15.2, 17.6, 22.8, 2.4, creamTrimMat);
  for (const dz of [-4.2, 4.2]) {
    pushBox(winGeos, 15.34, 1.15, 4.6, -42.0, 24.0, -0.5 + dz);
    for (const mz of [-1.2, 1.2]) pushBox(finGeos, 15.42, 1.22, 0.16, -42.0, 24.0, -0.5 + dz + mz);
  }
  const centralRoof = createHipRoof(16.8, 19.2, 4.4, redTileMat);
  centralRoof.position.set(-42.0, 25.2, -0.5);
  wrap.add(centralRoof);
  for (const [hu, hv] of [[-26.5, -23.6], [-26.5, 22.5], [-3.5, -4.0], [-3.5, 5.5]]) {
    pushBox(hvacGeos, 3.6, 1.2, 2.4, hu, 19.8, hv);
  }

  // 西立面主入口：双通高玫瑰褐巨柱置于最外侧（±11.2），紧贴包夹内侧「红披檐 — 枣红金字『逸夫图书馆』大匾 — 红披檐」
  for (const cz of [-11.2, 11.2]) {
    const colBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.9, 16), darkBaseMat);
    colBase.position.set(-56.8, 1.35, cz);
    const giantCol = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.76, 11.6, 20), roseGraniteMat);
    giantCol.position.set(-56.8, 7.5, cz);
    giantCol.castShadow = true;
    const colCap = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.76, 0.65, 16), darkBaseMat);
    colCap.position.set(-56.8, 13.35, cz);
    wrap.add(colBase, giantCol, colCap);
  }
  // 双巨柱外侧 1F–4F 浅米黄墙面：4 列 × 6 层白色方形中式花格窗阵（合批面板复用）
  const latticeMatShared = new THREE.MeshStandardMaterial({ map: getChineseLatticeTexture(), roughness: 0.42, metalness: 0.14 });
  latticeMatShared.userData.shared = true;
  for (const side of [-1, 1]) {
    for (let ci = 0; ci < 2; ci += 1) {
      const wz = side * (12.8 + ci * 2.4);
      for (let ri = 0; ri < 4; ri += 1) {
        const wy = 3.2 + ri * 3.1;
        const lp = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.75), latticeMatShared);
        lp.rotation.y = -Math.PI / 2;
        lp.position.set(-58.30, wy, wz);
        wrap.add(lp);
        pushBox(latticeGeos, 0.18, 1.92, 0.14, -58.24, wy, wz - 0.90);
        pushBox(latticeGeos, 0.18, 1.92, 0.14, -58.24, wy, wz + 0.90);
      }
    }
  }
  // 5F 天桥窗带改为米黄墙体上的深色分格凹窗带（无反光青绿幕墙）
  pushBox(winGeos, 0.22, 1.9, 30.0, -58.34, 17.4, -0.4);
  for (let mz = -14.8; mz <= 14.0; mz += 1.9) {
    pushBox(finGeos, 0.30, 2.0, 0.18, -58.38, 17.4, mz);
  }
  // 内侧两片陡坡鲜红瓦披檐夹于双巨柱 (±11.2) 之内
  for (const side of [-1, 1]) {
    const eave = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.32, 5.2), redTileMat);
    eave.position.set(-58.72, 14.3, side * 8.1);
    eave.rotation.z = 0.92;
    eave.castShadow = true;
    wrap.add(eave);
  }
  const yifuSign = createSignMesh('逸 夫 图 书 馆', 'yifu_terracotta_gold', 10.6, 2.4, { transparent: false });
  yifuSign.rotation.y = -Math.PI / 2;
  yifuSign.position.set(-58.42, 14.3, 0.0);
  wrap.add(yifuSign);

  // 中庭深凹内墙：正中改暖玫瑰褐石材饰面墙 + 黑底金字「扬州大学图书馆」小门匾，左右保留深绿玻璃幕墙
  const centerStoneWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 11.4, 9.6), roseGraniteMat);
  centerStoneWall.position.set(-51.55, 7.6, 0.0);
  wrap.add(centerStoneWall);
  const subLibSign = createSignMesh('扬州大学图书馆', 'gold_brown_plaque', 5.2, 0.92, { transparent: false });
  subLibSign.rotation.y = -Math.PI / 2;
  subLibSign.position.set(-55.72, 4.15, 0.0);
  wrap.add(subLibSign);
  for (const sSide of [-1, 1]) {
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.42, 10.6, 5.8), tealGlassMat);
    sideGlass.position.set(-51.55, 7.4, sSide * 7.8);
    wrap.add(sideGlass);
    pushBox(winGeos, 0.24, 9.6, 4.2, -51.56, 7.4, sSide * 12.2);
    const wallV = sSide < 0 ? -15.42 : 14.72;
    for (const uu of [-56.4, -53.6]) {
      for (const yy of [3.2, 6.8, 10.2]) {
        pushBox(winGeos, 1.8, 2.2, 0.24, uu, yy, wallV);
      }
    }
  }
  // 回字内院西凹槽（中央阁楼南北两侧）2F–3F 浅灰金属网格玻璃采光顶；东半部露天深灰铺装 + 低模绿植
  const courtSkyMat = new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(), color: '#c8dce6', roughness: 0.16, metalness: 0.28,
  });
  courtSkyMat.userData.shared = true;
  for (const cv of [-11.8, 11.4]) {
    const cSky = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.24, 7.4), courtSkyMat);
    cSky.position.set(-31.2, 8.6, cv);
    wrap.add(cSky);
  }
  const tShrubGeo = buildShrubCardsGeo();
  const tShrubMat = getHeroFoliageMaterial('shrub', { color: '#466838', deciduous: false });
  for (const [tx, tz] of [[-19.5, -6.5], [-16.5, 4.2], [-22.8, 6.0], [-14.2, -3.5]]) {
    const tShrub = new THREE.Mesh(tShrubGeo, tShrubMat);
    tShrub.scale.set(2.1, 1.9, 2.1);
    tShrub.position.set(tx, 1.03, tz);
    tShrub.castShadow = true;
    wrap.add(tShrub);
  }
  // 内庭院四面内墙成排采光窗
  for (let iu = -34.0; iu <= -14.0; iu += 4.8) {
    for (const yy of [5.8, 9.8, 13.8, 17.2]) {
      pushBox(winGeos, 2.6, 2.1, 0.22, iu, yy, -15.42);
      pushBox(winGeos, 2.6, 2.1, 0.22, iu, yy, 14.72);
    }
  }
  for (let iv = -11.5; iv <= 11.5; iv += 4.8) {
    for (const yy of [5.8, 9.8, 13.8, 17.2]) {
      pushBox(winGeos, 0.22, 2.1, 2.6, -11.08, yy, iv);
      pushBox(winGeos, 0.22, 2.1, 2.6, -36.92, yy, iv);
    }
  }
  // 门斗内套第二层鲜红坡檐小门斗（对照 BV1tq_0112）
  const vestBody = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 9.2), roseGraniteMat);
  vestBody.position.set(-53.5, 2.5, 0.0);
  const vestRoof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.36, 9.8), redTileMat);
  vestRoof.position.set(-55.2, 4.92, 0.0);
  vestRoof.rotation.z = 0.44;
  vestRoof.castShadow = true;
  const innerDoorCanopy = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.28, 5.2), redTileMat);
  innerDoorCanopy.position.set(-55.85, 3.65, 0.0);
  innerDoorCanopy.rotation.z = 0.48;
  pushBox(winGeos, 0.32, 2.8, 6.2, -55.66, 2.3, 0.0);
  wrap.add(vestBody, vestRoof, innerDoorCanopy);
  for (let si = 0; si < 7; si += 1) {
    const sh = 0.90 * (1 - si / 7);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.76, sh, 23.0), plazaApronMat);
    st.position.set(-56.5 - si * 0.74, sh * 0.5, -0.4);
    st.receiveShadow = true;
    wrap.add(st);
  }

  // NW & SW 端翼正西立面：仅最外缘保留单侧竖青绿玻璃条 + 4F 白色菱格花格窗 + 陡坡鲜红披檐
  for (const side of [-1, 1]) {
    const vz = side * 23.5;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 12.6, 9.6), roseGraniteMat);
    panel.position.set(-58.28, 7.2, vz);
    wrap.add(panel);
    // 仅在最外缘一侧保留通高青绿竖条（NW 靠北 -5.7，SW 靠南 +5.7）
    pushBox(glassGeos, 0.28, 14.4, 1.5, -58.28, 8.6, vz + side * 5.7);
    pushBox(glassGeos, 0.26, 2.2, 13.8, -58.36, 17.4, vz);
    const latPanel = new THREE.Mesh(new THREE.PlaneGeometry(3.85, 3.85), latticeMatShared);
    latPanel.rotation.y = -Math.PI / 2;
    latPanel.position.set(-58.43, 11.2, vz);
    wrap.add(latPanel);
    for (const lo of [-1.96, 1.96]) {
      pushBox(latticeGeos, 0.32, 4.16, 0.24, -58.32, 11.2, vz + lo);
      pushBox(latticeGeos, 0.32, 0.24, 4.16, -58.32, 11.2 + lo, vz);
    }
    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.32, 5.8), redTileMat);
    hood.position.set(-58.82, 14.3, vz);
    hood.rotation.z = 0.92;
    hood.castShadow = true;
    wrap.add(hood);
    if (side === -1) {
      const miniHood = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.36, 3.4), redTileMat);
      miniHood.position.set(-58.85, 3.9, -16.8);
      miniHood.rotation.z = 0.72;
      pushBox(winGeos, 0.32, 2.8, 2.4, -58.32, 2.3, -16.8);
      wrap.add(miniHood);
    }
  }

  // 西主馆北立面（v = -31.67）+ 2F–3F 3 跨鲜红斜坡雨棚（对照 DY1080_0032）
  addRibbedFacadeX(-50.8, -2.0, -31.7, -1, 13, { isCantilever: false, v5F: -31.7 });
  for (let ri = 0; ri < 3; ri += 1) {
    const ru = -31.0 + ri * 4.6;
    const nRedCanopy = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.34, 2.6), redTileMat);
    nRedCanopy.position.set(ru, 5.2, -33.0);
    nRedCanopy.rotation.x = -0.45;
    nRedCanopy.castShadow = true;
    wrap.add(nRedCanopy);
  }
  for (let li = 0; li < 9; li += 1) {
    pushBox(lampGeos, 0.24, 0.24, 0.22, -48.0 + li * 5.6, 19.32, -31.6);
  }
  for (const lu of [-56.0, -53.0, 0.2, 3.2]) {
    pushBox(lampGeos, 0.24, 0.24, 0.22, lu, 19.72, -31.85);
  }

  // 西主馆南立面（对照 002逸夫图书馆.jpg 左侧：SE/SW 纯实墙角墩 + 退凹 6.8m 青绿中庭 + 5F 实墙横梁 + 逐层独立窗）
  addRibbedFacadeX(-49.4, -40.1, 30.5, 1, 3, { isCantilever: false, v5F: 30.5 });
  addRibbedFacadeX(-40.2, -23.5, 33.45, 1, 6, { isCantilever: false, v5F: 33.45 });
  addRibbedFacadeX(-16.7, -2.3, 33.05, 1, 5, { isCantilever: false, v5F: 33.05 });
  for (const lu of [-48.0, -42.0, -37.0, -31.8, -26.5, -14.2, -9.5, -4.8]) {
    pushBox(lampGeos, 0.24, 0.24, 0.22, lu, 19.32, lu > -40.1 && lu < -16.7 ? 33.2 : 30.4);
  }
  // 中央退凹 2.5m 青绿玻璃中庭（仅 2F–4F，u:-23.5..-16.7, v=+30.65）+ 紧凑玫瑰褐花岗岩门斗与鲜红坡檐
  const southGlass = new THREE.Mesh(new THREE.BoxGeometry(6.6, 9.8, 0.40), tealGlassMat);
  southGlass.position.set(-20.1, 10.2, 30.65);
  wrap.add(southGlass);
  for (let si = 0; si <= 4; si += 1) {
    pushBox(finGeos, 0.14, 9.8, 0.48, -23.4 + si * (6.6 / 4), 10.2, 30.72);
  }
  for (let sy = 6.9; sy <= 13.5; sy += 1.65) {
    pushBox(finGeos, 6.7, 0.10, 0.46, -20.1, sy, 30.72);
  }
  const sFrame = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.3, 1.0), roseGraniteMat);
  sFrame.position.set(-20.1, 3.05, 30.9);
  const sHood = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.55, 2.2), redTileMat);
  sHood.position.set(-20.1, 5.25, 31.85);
  sHood.rotation.x = 0.55;
  sHood.castShadow = true;
  pushBox(winGeos, 4.6, 3.1, 0.30, -20.1, 2.55, 31.42);
  wrap.add(sFrame, sHood);
  // 南门接地硬质平台（外延衔接南侧步道）+ 6 级踏步与两侧矮挡墙
  const southApron = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.14, 8.4), plazaApronMat);
  southApron.position.set(-20.1, 0.07, 35.8);
  southApron.receiveShadow = true;
  wrap.add(southApron);
  for (let si = 0; si < 6; si += 1) {
    const sh = 0.90 * (1 - si / 6);
    const st = new THREE.Mesh(new THREE.BoxGeometry(6.6, sh, 0.44), plazaApronMat);
    st.position.set(-20.1, sh * 0.5, 31.7 + si * 0.42);
    st.receiveShadow = true;
    wrap.add(st);
  }
  for (const bx of [-23.5, -16.7]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.90, 2.8), creamTrimMat);
    wall.position.set(bx, 0.45, 32.8);
    wrap.add(wall);
  }

  // === B. 东侧 5F 悬挑平顶书库附楼（对照 002逸夫图书馆.jpg 与 东门传达室_01.jpg 全向重构） ===
  // 退凹连接核（内缩于南北两面之后，南北各设通高白框楼梯采光井）
  addBox(7.5, -1.35, 4.2, 57.9, 0.9, 17.3, creamWall);
  for (const [su, sv, outZ] of [[7.6, 27.6, 1], [7.0, -30.3, -1]]) {
    pushBox(finGeos, 2.35, 14.8, 0.18, su, 10.5, sv + outZ * 0.08);
    pushBox(winGeos, 2.05, 14.5, 0.10, su, 10.5, sv + outZ * 0.13);
    for (const mu of [-0.68, 0.68]) pushBox(finGeos, 0.08, 14.5, 0.16, su + mu, 10.5, sv + outZ * 0.16);
    for (let ty = 4.2; ty <= 17.2; ty += 1.35) pushBox(finGeos, 2.1, 0.07, 0.16, su, ty, sv + outZ * 0.16);
    if (outZ > 0) {
      pushBox(winGeos, 1.8, 2.3, 0.18, su, 2.05, sv + 0.10);
      const land = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.90, 2.2), plazaApronMat);
      land.position.set(su, 0.45, sv + 1.15);
      wrap.add(land);
    }
  }

  // 1F–4F 主书库体块（u:+9.6..+47.2, v:-32.6..+29.9）+ 5F 悬挑九窗盒（u:+9.6..+46.4, v:-34.4..+31.7, y:15.1..19.0）
  addBox(28.4, -1.35, 37.6, 62.5, 0.9, 14.2);
  addBox(28.0, -1.35, 36.8, 66.1, 15.1, 3.9);
  // 东端实墙角与翼体 1F–4F（u:+47.2..+55.7, v:-31.1..+29.0）+ 抬高 0.8m 的 5F 悬挑盒（y:15.1..19.8, u:+46.4..+57.2）
  addBox(51.45, -1.05, 8.5, 60.1, 0.9, 14.2);
  addBox(51.8, -0.4, 10.8, 61.4, 15.1, 4.7);
  // 东立面中央凸出塔楼（u:+55.5..+59.4, v:-11.2..+2.4）+ 高出东翼屋顶 19.8m 的四面镂空门框冠（净高 2.4m 透见蓝天，消除 0.2m 暗缝）
  addBox(57.45, -4.4, 3.9, 13.6, 0.9, 14.6);
  for (const pv of [-10.2, 1.4]) {
    addBox(58.6, pv, 1.6, 2.0, 15.5, 6.7, creamWall);
  }
  addBox(58.6, -4.4, 1.6, 13.6, 22.2, 1.4, creamWall);

  // 附楼南/北主肋立面（18 槽逐层独立窗 + 9 组 5F 三联高窗 + 19th 退台过渡竖窗列）
  addRibbedFacadeX(9.6, 46.4, 29.9, 1, 9, { isCantilever: true, v5F: 31.7, addAC: true });
  addRibbedFacadeX(9.6, 46.4, -32.6, -1, 9, { isCantilever: true, v5F: -34.4, addAC: true });
  for (const [jv, outZ] of [[29.4, 1], [-31.8, -1]]) {
    for (const wy of [6.55, 9.95, 13.35]) {
      pushBox(finGeos, 1.15, 2.02, 0.14, 46.8, wy, jv + outZ * 0.05);
      pushBox(winGeos, 0.92, 1.82, 0.10, 46.8, wy, jv + outZ * 0.10);
    }
  }

  // SE & NE 抬高 5F 实墙角块四面 45° 菱形窗（1F–4F 保持 100% 纯整实墙！）
  for (const [du, dv, rotAxis] of [
    [51.8, 30.38, 'z'], [57.28, 26.2, 'x'],
    [51.8, -31.18, 'z'], [57.28, -27.2, 'x'],
  ]) {
    const fGeo = rotAxis === 'x' ? new THREE.BoxGeometry(0.18, 1.72, 1.72) : new THREE.BoxGeometry(1.72, 1.72, 0.18);
    const gGeo = rotAxis === 'x' ? new THREE.BoxGeometry(0.24, 1.44, 1.44) : new THREE.BoxGeometry(1.44, 1.44, 0.24);
    const fMesh = new THREE.Mesh(fGeo, creamTrimMat);
    const gMesh = new THREE.Mesh(gGeo, winGlassMat);
    fMesh.position.set(du, 17.6, dv);
    gMesh.position.set(du, 17.6, dv);
    if (rotAxis === 'x') { fMesh.rotation.x = Math.PI / 4; gMesh.rotation.x = Math.PI / 4; }
    else { fMesh.rotation.z = Math.PI / 4; gMesh.rotation.z = Math.PI / 4; }
    wrap.add(fMesh, gMesh);
  }

  // 东立面（+X）南翼 4 条 / 北翼 3 条齐平通高玻璃竖列（无凸肋）+ 5F 独立小方窗 + 空调外机
  for (const [cv, cw] of [[20.0, 1.85], [15.5, 2.3], [11.0, 2.3], [6.5, 2.3], [-13.5, 2.2], [-17.4, 2.2], [-21.3, 2.2]]) {
    pushBox(finGeos, 0.16, 13.2, cw + 0.18, 55.76, 8.1, cv);
    pushBox(winGeos, 0.10, 12.9, cw, 55.82, 8.1, cv);
    pushBox(finGeos, 0.14, 13.0, 0.08, 55.86, 8.1, cv);
    for (const sy of [4.6, 8.1, 11.6]) {
      pushBox(finGeos, 0.16, 0.24, cw + 0.14, 55.86, sy, cv);
    }
    pushBox(finGeos, 0.18, 1.66, 1.86, 57.26, 17.4, cv);
    pushBox(winGeos, 0.12, 1.46, 1.66, 57.32, 17.4, cv);
    pushBox(finGeos, 0.16, 1.48, 0.07, 57.36, 17.4, cv);
    if (cv > 0 && cv < 18) pushBox(acGeos, 0.34, 0.52, 0.72, 55.90, 6.2, cv + 1.85);
  }

  // 东中央塔 2F–4F 三列竖窗 + 1F 深玫瑰褐抛光花岗岩入口门廊与石阶（对照 002逸夫图书馆.jpg）
  for (const tv of [-7.4, -4.4, -1.4]) {
    pushBox(finGeos, 0.18, 9.6, 2.15, 59.46, 10.1, tv);
    pushBox(winGeos, 0.12, 9.3, 1.92, 59.52, 10.1, tv);
    for (const sy of [8.2, 11.5]) pushBox(finGeos, 0.16, 0.24, 2.0, 59.56, sy, tv);
  }
  const eCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 10.2), deepRoseGraniteMat);
  eCanopy.position.set(60.4, 3.95, -3.5);
  eCanopy.castShadow = true;
  wrap.add(eCanopy);
  for (const pv of [-8.1, -5.0, -2.0, 1.1]) {
    const ePier = new THREE.Mesh(new THREE.BoxGeometry(0.75, 3.3, 0.75), deepRoseGraniteMat);
    ePier.position.set(61.1, 1.65, pv);
    ePier.castShadow = true;
    wrap.add(ePier);
  }
  pushBox(finGeos, 0.26, 3.1, 4.5, 59.46, 2.35, -3.5);
  pushBox(winGeos, 0.20, 2.85, 4.15, 59.52, 2.35, -3.5);
  for (let si = 0; si < 5; si += 1) {
    const sh = 0.90 * (1 - si / 5);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.46, sh, 8.4), plazaApronMat);
    st.position.set(61.65 + si * 0.42, sh * 0.5, -3.5);
    st.receiveShadow = true;
    wrap.add(st);
  }

  // 密集银白竖栏杆 + 东附楼屋顶中央大型网格玻璃天窗、空调机组、东/北侧混凝土井字构架梁与南沿红瓦白柱花架（对照 BV1ws_0226/0212）
  const eastBigSky = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.28, 28.0), courtSkyMat);
  eastBigSky.position.set(27.5, 19.22, -1.5);
  wrap.add(eastBigSky);
  for (let ai = 0; ai < 6; ai += 1) {
    pushBox(hvacGeos, 1.8, 1.25, 1.4, 15.6, 19.72, -14.0 + ai * 5.2);
    pushBox(hvacGeos, 1.8, 1.25, 1.4, 18.2, 19.72, -14.0 + ai * 5.2);
  }
  // 东/北侧白色混凝土井字镂空构架梁
  for (let gx = 40.5; gx <= 52.5; gx += 4.0) {
    pushBox(finGeos, 0.42, 0.55, 56.0, gx, 20.6, -1.0);
  }
  for (let gz = -28.0; gz <= 26.0; gz += 5.4) {
    pushBox(finGeos, 14.0, 0.55, 0.42, 46.5, 20.6, gz);
  }
  for (let gz = -28.0; gz <= 26.0; gz += 10.8) {
    for (const gx of [40.5, 52.5]) pushBox(finGeos, 0.46, 1.2, 0.46, gx, 19.9, gz);
  }
  // 南侧 5F 悬挑屋沿连续砖红坡檐白柱镂空花架梁
  const southPergolaRoof = new THREE.Mesh(new THREE.BoxGeometry(36.8, 0.26, 2.2), redTileMat);
  southPergolaRoof.position.set(28.0, 20.85, 30.8);
  southPergolaRoof.rotation.x = 0.28;
  wrap.add(southPergolaRoof);
  for (let px = 11.0; px <= 45.0; px += 4.2) {
    pushBox(finGeos, 0.36, 1.85, 0.36, px, 19.9, 31.3);
  }
  const addPicketRail = (x0, z0, x1, z1, yBase = 19.8) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const isX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    for (const ry of [yBase + 0.15, yBase + 1.05]) {
      pushBox(railGeos, isX ? len : 0.08, 0.07, isX ? 0.08 : len, cx, ry, cz);
    }
    const n = Math.max(2, Math.floor(len / 0.38));
    for (let i = 0; i <= n; i += 1) {
      const t = i / n;
      pushBox(railGeos, 0.04, 1.05, 0.04, x0 + (x1 - x0) * t, yBase + 0.525, z0 + (z1 - z0) * t);
    }
  };
  addPicketRail(46.5, 30.15, 57.1, 30.15);
  addPicketRail(57.05, 2.6, 57.05, 30.15);
  addPicketRail(57.05, -30.95, 57.05, -11.4);
  addPicketRail(46.5, -30.95, 57.1, -30.95);

  addMerged(wrap, finGeos, creamTrimMat);
  addMerged(wrap, latticeGeos, latticeWhiteMat);
  addMerged(wrap, glassGeos, tealGlassMat, { castShadow: false });
  addMerged(wrap, winGeos, winGlassMat, { castShadow: false });
  addMerged(wrap, railGeos, silverRailMat);
  addMerged(wrap, hvacGeos, hvacMat);
  addMerged(wrap, acGeos, acBoxMat);
  addMerged(wrap, lampGeos, darkLampMat);

  return { bodyMesh: northBar, highlightMeshes, extraWallMats: [winGlassMat] };
}

// 3) 荷花池 001大学生活动中心（对照 DY1080_0057 & BV1q_0014_4K & BV1tq_0106：二阶错落 6F 端翼 + 截顶平凹井红顶 + 大礼堂深黑平顶 + LED 移入门廊内正中）
export function buildHehuachiActivityCenter(bGroup, ring, mats, darkPortalMat, roofPbr, stoneBump) {
  const blHero = getCachedBlenderModelSync('buildings', 'hehuachi_activity_center');
  if (blHero?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(94.6, 0, -202.3);
    wrap.rotation.y = (3.0 * Math.PI) / 180;
    bGroup.add(wrap);
    blHero.group.userData.noMerge = true;
    blHero.group.traverse((o) => { o.userData.noMerge = true; });
    wrap.add(blHero.group);
    const ledScreen = createSignMesh('扬州大学大学生活动中心', 'gate_led_scroll', 8.4, 1.15, { transparent: false });
    ledScreen.rotation.y = Math.PI * 0.5;
    ledScreen.position.set(20.32, 4.55, 0);
    ledScreen.userData.noMerge = true;
    wrap.add(ledScreen);
    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(56.0, 24.0, 64.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(1.0, 12.0, 0.0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const redTileMat = makeBrickRedRoofMat(roofPbr, '#ba4938');
  const cleanFac = getFacadeTextures('modern_cream');
  const coolWhiteWall = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: cleanFac.map,
    emissive: new THREE.Color('#fff2d6'),
    emissiveMap: cleanFac.emissiveMap,
    emissiveIntensity: mats.wallMat.emissiveIntensity,
    roughnessMap: cleanFac.roughnessMap,
    roughness: 1.0,
    normalMap: cleanFac.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    color: '#eff2ef',
    metalness: 0.04,
    envMapIntensity: 1.4,
  }), 2.6, 0.66, { interiorMapping: true, cellWidth: 2.2, coolRatio: 0.42 });
  const trimWhiteMat = getCachedSolidMat('#eceee9', 0.68, 0.04);
  const darkFlatRoofMat = applyRoofSnow(getCachedSolidMat('#34393e', 0.90, 0.04), { minUp: 0.55, maxUp: 0.85, strength: 0.92 });
  const amberGraniteMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#a67c5a'),
    bumpMap: stoneBump,
    bumpScale: 0.05,
    roughness: 0.65,
    metalness: 0.06,
  }), 2.4, 0.72);
  const darkBaseMat = getCachedSolidMat('#6b6d6c', 0.88, 0.04);
  const tealGlassMat = makeTealGlassMat('#438791', '#1a3f46');
  const darkLampMat = getCachedSolidMat('#2d3135', 0.5, 0.26);
  const acMat = getCachedSolidMat('#e8eaec', 0.58, 0.12);
  const redWaistMat = getCachedSolidMat('#b52b2d', 0.65);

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
    addUvBox(wrap, u, v, w, d, y0, h, mat, darkFlatRoofMat, darkBaseMat, highlightMeshes);

  // ① 西侧后部礼堂主体（高 16.5m，移除旧西凸窄舞台箱）+ 整片深黑防水平顶、白女儿墙与西沿砖红压顶
  const rearHall = addBox(-9.5, 0.0, 31.0, 56.0, 0.85, 15.8);
  const hallFlatTop = new THREE.Mesh(new THREE.BoxGeometry(29.8, 0.22, 54.6), darkFlatRoofMat);
  hallFlatTop.position.set(-9.5, 16.72, 0);
  const westRedCoping = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 56.2), redTileMat);
  westRedCoping.position.set(-24.8, 17.05, 0);
  wrap.add(hallFlatTop, westRedCoping);
  for (const [pu, pv, pw, pd] of [
    [-9.5, -27.8, 31.0, 0.48], [-9.5, 27.8, 31.0, 0.48],
  ]) {
    const pp = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.72, pd), trimWhiteMat);
    pp.position.set(pu, 17.0, pv);
    wrap.add(pp);
  }
  // 礼堂屋顶西南角空调机组群与白色设备盒
  const equipBox = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.2, 5.2), trimWhiteMat);
  equipBox.position.set(-14.5, 17.85, 14.0);
  wrap.add(equipBox);
  for (let ai = 0; ai < 4; ai += 1) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.25, 1.3), acMat);
    ac.position.set(-19.5 + (ai % 2) * 2.4, 17.4, 19.5 + Math.floor(ai / 2) * 2.0);
    wrap.add(ac);
  }

  // ② 中央 4 层凹入大门厅（高 15.6m，东墙 u=+19.8）
  addBox(12.2, 0.0, 15.2, 21.6, 0.85, 14.8);
  const centerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.6, 4.8), tealGlassMat);
  centerGlass.position.set(19.95, 11.4, 0);
  wrap.add(centerGlass);
  // 中厅高位两侧方窗 + 精细白色 45° 菱格窗框（十字 + 菱形边）+ 内折角 3F–5F 竖青绿玻璃窄带
  for (const gz of [-5.8, 5.8]) {
    const topGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.2, 3.6), tealGlassMat);
    topGlass.position.set(19.95, 13.4, gz);
    wrap.add(topGlass);
    // 细框外沿 + 内部 45° 菱形网格（替代粗大单“×”）
    for (const dy of [-1.55, 0, 1.55]) {
      const hb = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.09, 3.6), trimWhiteMat);
      hb.position.set(20.00, 13.4 + dy, gz);
      wrap.add(hb);
    }
    for (const dz of [-1.75, 0, 1.75]) {
      const vb = new THREE.Mesh(new THREE.BoxGeometry(0.50, 3.2, 0.09), trimWhiteMat);
      vb.position.set(20.00, 13.4, gz + dz);
      wrap.add(vb);
    }
    for (const rot of [Math.PI * 0.25, -Math.PI * 0.25]) {
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.07, 2.35), trimWhiteMat);
      diag.position.set(20.01, 13.4, gz);
      diag.rotation.x = rot;
      wrap.add(diag);
    }
    // 内折角竖青绿窄带（紧贴端翼）
    const cornerStrip = new THREE.Mesh(new THREE.BoxGeometry(0.40, 8.8, 1.35), tealGlassMat);
    cornerStrip.position.set(19.95, 10.6, gz + Math.sign(gz) * 4.2);
    wrap.add(cornerStrip);
  }

  // 东向 1.5 层礼仪大门廊：外挑白檐梁留白无字，LED 电子屏移入大门廊内侧中央（两中柱间、大门正上方）
  const portRoof = createHipRoof(7.4, 18.8, 2.2, redTileMat);
  portRoof.position.set(23.2, 6.2, 0);
  const portBeam = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.05, 17.8), trimWhiteMat);
  portBeam.position.set(23.1, 5.65, 0);
  portBeam.castShadow = true;
  const portSteps = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.75, 19.6), darkBaseMat);
  portSteps.position.set(23.6, 0.38, 0);
  portSteps.receiveShadow = true;
  // 门廊底墙改为深绿反光玻璃幕墙 + 4 扇带红校徽腰线的玻璃大门
  const portGlassWall = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.9, 13.4), tealGlassMat);
  portGlassWall.position.set(19.92, 3.3, 0);
  const redBand = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 9.4), redWaistMat);
  redBand.position.set(20.02, 1.95, 0);
  // LED 电子大屏内挂于门廊中央大门正上方（x=21.2，不贴最外白梁）
  const ledScreen = createSignMesh('扬州大学大学生活动中心', 'gate_led_scroll', 8.4, 1.15, { transparent: false });
  ledScreen.rotation.y = Math.PI * 0.5;
  ledScreen.position.set(20.32, 4.55, 0);
  const rampSlab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.42, 6.2), darkBaseMat);
  rampSlab.position.set(26.5, 0.38, 12.6);
  rampSlab.rotation.x = 0.12;
  const rampRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 6.2), getCachedSolidMat('#cfd6dc', 0.32, 0.28));
  rampRail.position.set(27.4, 1.18, 12.6);
  rampRail.rotation.x = 0.12;
  wrap.add(portRoof, portBeam, portSteps, portGlassWall, redBand, ledScreen, rampSlab, rampRail);
  for (const cz of [-7.4, -2.6, 2.6, 7.4]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.50, 4.9, 14), amberGraniteMat);
    col.position.set(25.8, 3.1, cz);
    col.castShadow = true;
    wrap.add(col);
  }

  // 西侧与南北墙协调窗阵（北近景窗格估算）
  const actWinGeos = [];
  const actFrameGeos = [];
  const actAcGeos = [];
  for (let wi = 0; wi < 6; wi += 1) {
    const wz = -22 + wi * 8.8;
    for (const fy of [3.4, 7.2, 11.0, 14.4]) {
      pushBox(actWinGeos, 0.24, 2.0, 3.6, -25.1, fy, wz);
    }
  }
  for (const side of [-1, 1]) {
    for (let wi = 0; wi < 4; wi += 1) {
      const wx = -20 + wi * 7.8;
      for (const fy of [3.4, 7.2, 11.0, 14.4]) {
        pushBox(actWinGeos, 3.4, 1.9, 0.24, wx, fy, side * 28.08);
      }
      if (side === 1 && wi > 0) {
        pushBox(actAcGeos, 0.72, 0.50, 0.30, wx + 2.2, 6.2, side * 28.25);
        pushBox(actAcGeos, 0.72, 0.50, 0.30, wx + 2.2, 9.8, side * 28.25);
      }
    }
  }

  // ③ 南北对称 6F 端翼：东正面拆为「内凸(+2.4m) + 外退(-2.4m)」二阶错落体量 + 截顶四坡红瓦裙顶平凹井
  for (const side of [-1, 1]) {
    const vz = side * 21.2;
    const innerVz = side * 16.0;
    const outerVz = side * 26.2;
    // 内凸半段（宽 10.4m，东沿 u=+25.4）
    addBox(13.8, innerVz, 23.2, 10.4, 0.85, 20.65);
    // 外退半段（宽 10.4m，东沿 u=+23.0）
    addBox(12.6, outerVz, 20.8, 10.4, 0.85, 20.65);
    // 大挑檐平板与牛腿托梁
    const eaveSlab = new THREE.Mesh(new THREE.BoxGeometry(25.2, 0.55, 22.8), trimWhiteMat);
    eaveSlab.position.set(13.6, 21.5, vz);
    eaveSlab.castShadow = true;
    wrap.add(eaveSlab);
    for (let bi = -3; bi <= 3; bi += 1) {
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.68, 0.42), trimWhiteMat);
      corbel.position.set(25.4, 21.0, vz + bi * 3.0);
      wrap.add(corbel);
    }
    // 截顶四坡鲜红瓦裙顶 + 中央深灰平顶凹井
    const wingRoof = createHipRoof(21.4, 19.2, 2.3, redTileMat);
    wingRoof.position.set(13.6, 21.75, vz);
    const wingFlatWell = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.24, 9.8), darkFlatRoofMat);
    wingFlatWell.position.set(13.6, 23.48, vz);
    wrap.add(wingRoof, wingFlatWell);
    for (let li = -3; li <= 3; li += 2) {
      const lHead = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.24), darkLampMat);
      lHead.position.set(25.8, 21.85, vz + li * 3.0);
      wrap.add(lHead);
    }

    // 内凸半段东立面（u=+25.45）：通高青绿竖带 + 1F–2F 墨绿玻璃窗框（内嵌带细横挺浅灰白实墙芯板，消除空白块感）
    const vStrip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 19.6, 2.4), tealGlassMat);
    vStrip.position.set(25.55, 11.2, innerVz);
    const botFrame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 6.0, 7.6), tealGlassMat);
    botFrame.position.set(25.52, 4.2, innerVz);
    const botWhiteCore = new THREE.Mesh(new THREE.BoxGeometry(0.46, 4.2, 5.4), getCachedSolidMat('#e4e7ea', 0.80));
    botWhiteCore.position.set(25.55, 4.2, innerVz);
    for (const gy of [2.9, 4.2, 5.5]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.08, 5.4), darkLampMat);
      seam.position.set(25.57, gy, innerVz);
      wrap.add(seam);
    }
    wrap.add(vStrip, botFrame, botWhiteCore);

    // 外退半段东立面（u=+23.08）：外缘 2F–6F 竖向白框楼梯条窗 + 3F 连续横窗带 + 4F–6F 双联窗 + 1F–2F 双列高窗
    pushBox(actFrameGeos, 0.22, 16.4, 1.5, 23.08, 12.2, outerVz + side * 3.6);
    pushBox(actWinGeos, 0.16, 15.8, 1.15, 23.14, 12.2, outerVz + side * 3.6);
    pushBox(actWinGeos, 0.20, 1.65, 5.6, 23.12, 9.6, outerVz - side * 0.6); // 3F 横窗带
    for (const fy of [13.0, 16.3, 19.5]) {
      for (const dv of [-1.2, 1.2]) {
        pushBox(actWinGeos, 0.20, 1.55, 1.35, 23.12, fy, outerVz - side * 0.6 + dv);
      }
    }
    for (const dv of [-1.4, 1.4]) {
      pushBox(actWinGeos, 0.20, 3.8, 1.45, 23.12, 3.8, outerVz - side * 0.6 + dv);
    }
  }
  addMerged(wrap, actFrameGeos, trimWhiteMat);
  addMerged(wrap, actWinGeos, tealGlassMat, { castShadow: false });
  addMerged(wrap, actAcGeos, acMat);

  return { bodyMesh: rearHall, highlightMeshes, extraWallMat: coolWhiteWall };
}

// 4) 荷花池 004行政楼（对照 BV1ws_0034/0212 & DY1080_0016：5 座 6F 镂空框廊红顶塔亭 + 西凸 2.5F–3F 白大会堂 + 连续宽红瓦翼顶 + 镂空酒红菱框校徽 + 实体窗阵）
export function buildHehuachiAdminBuilding(bGroup, ring, mats, darkPortalMat, roofPbr, stoneBump) {
  const blHero = getCachedBlenderModelSync('buildings', 'hehuachi_admin_building');
  if (blHero?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(313.6, 0, -104.1);
    wrap.rotation.y = (2.3 * Math.PI) / 180;
    bGroup.add(wrap);
    blHero.group.userData.noMerge = true;
    blHero.group.traverse((o) => { o.userData.noMerge = true; });
    wrap.add(blHero.group);

    const crimsonMat = getCachedSolidMat('#9a2a28', 0.45, 0.20);
    const emblemGrp = new THREE.Group();
    emblemGrp.position.set(5.56, 12.6, -0.2);
    const barT = 0.42, sz = 5.4;
    for (const s of [-1, 1]) {
      const hB = new THREE.Mesh(new THREE.BoxGeometry(0.26, barT, sz), crimsonMat);
      hB.position.set(0, s * (sz * 0.5 - barT * 0.5), 0);
      const vB = new THREE.Mesh(new THREE.BoxGeometry(0.26, sz, barT), crimsonMat);
      vB.position.set(0, 0, s * (sz * 0.5 - barT * 0.5));
      emblemGrp.add(hB, vB);
    }
    const diaGrp = new THREE.Group();
    diaGrp.rotation.x = Math.PI * 0.25;
    const diaSz = 3.6;
    for (const s of [-1, 1]) {
      const hD = new THREE.Mesh(new THREE.BoxGeometry(0.28, barT * 0.85, diaSz), crimsonMat);
      hD.position.set(0, s * (diaSz * 0.5 - barT * 0.4), 0);
      const vD = new THREE.Mesh(new THREE.BoxGeometry(0.28, diaSz, barT * 0.85), crimsonMat);
      vD.position.set(0, 0, s * (diaSz * 0.5 - barT * 0.4));
      diaGrp.add(hD, vD);
    }
    emblemGrp.add(diaGrp);
    // 中央校徽圆徽徽芯（对照 004行政楼_02.jpg 方框菱架内嵌圆徽：酒红圆环 + 金芯圆章，嵌于菱形内不触玻璃）
    const goldSealMat = getCachedSolidMat('#d9b45b', 0.42, 0.28);
    const sealRing = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.14, 10, 32), crimsonMat);
    sealRing.rotation.y = Math.PI / 2;
    const sealDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.14, 32), crimsonMat);
    sealDisc.rotation.z = Math.PI / 2;
    sealDisc.position.x = -0.04;
    const goldRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.09, 8, 28), goldSealMat);
    goldRing.rotation.y = Math.PI / 2;
    goldRing.position.x = 0.06;
    const goldCore = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 24), goldSealMat);
    goldCore.rotation.z = Math.PI / 2;
    goldCore.position.x = 0.05;
    emblemGrp.add(sealRing, sealDisc, goldRing, goldCore);
    emblemGrp.traverse((o) => { o.userData.noMerge = true; });
    wrap.add(emblemGrp);

    const titleBack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.34, 5.8), getCachedSolidMat('#5e1918', 0.48, 0.16));
    titleBack.position.set(6.54, 18.6, -0.2);
    titleBack.userData.noMerge = true;
    wrap.add(titleBack);
    const titleSign = createSignMesh('揚 州 大 學', 'granite_gold', 5.3, 1.14, { transparent: true });
    titleSign.rotation.y = Math.PI / 2;
    titleSign.position.set(6.66, 18.6, -0.2);
    titleSign.userData.noMerge = true;
    wrap.add(titleSign);

    const ledBar = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.52), new THREE.MeshStandardMaterial({
      map: getSignTexture('扬州大学行政楼 欢迎您', 'gate_led_scroll'), roughness: 0.35, emissive: '#d83820', emissiveIntensity: 0.55,
    }));
    ledBar.rotation.y = Math.PI * 0.5;
    ledBar.position.set(10.95, 4.15, -0.2);
    ledBar.userData.noMerge = true;
    wrap.add(ledBar);

    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(34.0, 25.0, 62.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(0.5, 12.5, 0.0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const redTileMat = makeBrickRedRoofMat(roofPbr, '#bd4c3a');
  const wallWhite = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getSmoothPanelTexture('#e8e9ea', '#ced1d4', { cols: 5, rows: 4 }),
    roughness: 0.78,
    metalness: 0.02,
  }), 2.0, 0.72);
  const trimWhiteMat = getCachedSolidMat('#eceae2', 0.70, 0.04);
  const darkRoofMat = applyRoofSnow(getCachedSolidMat('#3d4247', 0.90, 0.04), { minUp: 0.55, maxUp: 0.85, strength: 0.92 });
  const plinthMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#7a7c7d'),
    bumpMap: stoneBump,
    bumpScale: 0.06,
    roughness: 0.88,
  }), 1.2, 0.72);
  const cobaltGlassMat = makeTealGlassMat('#2f649c', '#142d4c');
  const crimsonFrameMat = getCachedSolidMat('#9a2a28', 0.45, 0.20);
  const acMat = getCachedSolidMat('#eceee9', 0.58, 0.12);

  // ① 裁平东侧 1F 门廊凸起与西侧 2.5F–3F 居中大会堂凸耳，挤出 5F 主楼体
  const trimmedRing = ring.map(([x, z]) => {
    let nx = x;
    if (x > 318.5 && z >= -111.5 && z <= -98.5) nx = 318.3;
    if (x < 309.5 && z >= -112.0 && z <= -95.0) nx = 309.5;
    return [nx, z];
  });
  const part = createExtrudedPart(trimmedRing, null, 1.0, 18.0, {
    ...mats,
    wallMat: wallWhite,
    plinthMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(trimmedRing, 18.05, 0.36, 0.42, trimWhiteMat));
  const highlightMeshes = [part.bodyMesh];

  const wrap = new THREE.Group();
  wrap.position.set(313.6, 0, -104.1);
  wrap.rotation.y = (2.3 * Math.PI) / 180;
  bGroup.add(wrap);

  // 连续宽幅砖红瓦坡屋顶连接五座塔亭（替代旧版 0.65m 窄饰条）
  const spineRoof = createHipRoof(10.8, 56.0, 2.2, redTileMat);
  spineRoof.position.set(-0.2, 18.1, -0.2);
  const nWingRoof = createHipRoof(28.5, 11.4, 2.1, redTileMat);
  nWingRoof.position.set(0.4, 18.1, -23.8);
  const sWingRoof = createHipRoof(28.5, 11.4, 2.1, redTileMat);
  sWingRoof.position.set(0.8, 18.1, 23.6);
  wrap.add(spineRoof, nWingRoof, sWingRoof);

  // 西凸居中 2.5F–3F 无窗纯白大会堂（9.8m 估算）+ 深黑平顶心 + 四周宽鲜红四坡女儿墙裙边
  const westHall = new THREE.Mesh(new THREE.BoxGeometry(12.2, 9.8, 12.6), trimWhiteMat);
  westHall.position.set(-10.2, 4.9, 0.6);
  westHall.castShadow = true; westHall.receiveShadow = true;
  const whRoofSkirt = createHipRoof(13.2, 13.6, 1.55, redTileMat);
  whRoofSkirt.position.set(-10.2, 9.8, 0.6);
  const whFlatCenter = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.34, 9.6), darkRoofMat);
  whFlatCenter.position.set(-10.2, 11.26, 0.6);
  wrap.add(westHall, whRoofSkirt, whFlatCenter);

  // ② 中央凹入东立面：2–5F 湛蓝幕墙 + 镂空酒红「方框套 45° 菱框+斜撑」立体校徽 + 紧凑金字「揚 州 大 學」
  const curtain = new THREE.Mesh(new THREE.BoxGeometry(0.55, 12.6, 7.6), cobaltGlassMat);
  curtain.position.set(5.05, 11.4, -0.2);
  wrap.add(curtain);
  for (const mz of [-2.5, 0, 2.5]) {
    const mV = new THREE.Mesh(new THREE.BoxGeometry(0.65, 12.6, 0.16), trimWhiteMat);
    mV.position.set(5.12, 11.4, -0.2 + mz);
    wrap.add(mV);
  }
  // 镂空酒红钢架校徽（透见背后湛蓝幕墙！）
  const emblemGrp = new THREE.Group();
  emblemGrp.position.set(5.56, 12.6, -0.2);
  const barT = 0.42;
  const sz = 5.4;
  for (const s of [-1, 1]) {
    const hB = new THREE.Mesh(new THREE.BoxGeometry(0.26, barT, sz), crimsonFrameMat);
    hB.position.set(0, s * (sz * 0.5 - barT * 0.5), 0);
    const vB = new THREE.Mesh(new THREE.BoxGeometry(0.26, sz, barT), crimsonFrameMat);
    vB.position.set(0, 0, s * (sz * 0.5 - barT * 0.5));
    emblemGrp.add(hB, vB);
  }
  const diaSz = 3.6;
  const diaGrp = new THREE.Group();
  diaGrp.rotation.x = Math.PI * 0.25;
  for (const s of [-1, 1]) {
    const hD = new THREE.Mesh(new THREE.BoxGeometry(0.28, barT * 0.85, diaSz), crimsonFrameMat);
    hD.position.set(0, s * (diaSz * 0.5 - barT * 0.4), 0);
    const vD = new THREE.Mesh(new THREE.BoxGeometry(0.28, diaSz, barT * 0.85), crimsonFrameMat);
    vD.position.set(0, 0, s * (diaSz * 0.5 - barT * 0.4));
    diaGrp.add(hD, vD);
  }
  emblemGrp.add(diaGrp);
  // 紧凑「揚 州 大 學」金字配深酒红衬匾底板（前移越过中柱外沿 x=6.42，彻底消除立柱穿字）
  const titleBeam = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.55, 8.2), trimWhiteMat);
  titleBeam.position.set(5.2, 18.6, -0.2);
  titleBeam.castShadow = true;
  const titleBack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.34, 5.8), getCachedSolidMat('#5e1918', 0.48, 0.16));
  titleBack.position.set(6.54, 18.6, -0.2);
  const titleSign = createSignMesh('揚 州 大 學', 'granite_gold', 5.3, 1.14, { transparent: true });
  titleSign.rotation.y = Math.PI / 2;
  titleSign.position.set(6.66, 18.6, -0.2);
  wrap.add(emblemGrp, titleBeam, titleBack, titleSign);

  // ③ 正东三联红顶大门廊：4 道阶梯白翼墙 + 4 方柱 + 红 LED 走马灯 + 通透门厅
  const portSteps = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.55, 12.6), plinthMat);
  portSteps.position.set(10.8, 0.28, -0.2);
  portSteps.receiveShadow = true;
  wrap.add(portSteps);
  for (const wz of [-5.4, -2.5, 2.1, 5.0]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(5.6, 6.2, 0.52), trimWhiteMat);
    fin.position.set(7.6, 3.1, wz); fin.castShadow = true;
    const pCol = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.4, 0.55), trimWhiteMat);
    pCol.position.set(10.6, 2.7, wz); pCol.castShadow = true;
    wrap.add(fin, pCol);
  }
  for (const bay of [{ z: -3.95, w: 2.5, h: 4.85 }, { z: -0.2, w: 4.3, h: 5.55 }, { z: 3.55, w: 2.5, h: 4.85 }]) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.55, bay.w + 0.15), redTileMat);
    roof.position.set(9.4, bay.h, bay.z);
    roof.rotation.z = -0.36;
    roof.castShadow = true;
    wrap.add(roof);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 11.2), trimWhiteMat);
  lintel.position.set(10.65, 4.15, -0.2);
  const ledBar = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.52), new THREE.MeshStandardMaterial({
    map: getSignTexture('扬州大学行政楼 欢迎您', 'gate_led_scroll'), roughness: 0.35, emissive: '#d83820', emissiveIntensity: 0.55,
  }));
  ledBar.rotation.y = Math.PI * 0.5;
  ledBar.position.set(10.95, 4.15, -0.2);
  const entryGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.8, 7.6), cobaltGlassMat);
  entryGlass.position.set(9.2, 2.2, -0.2);
  wrap.add(lintel, ledBar, entryGlass);
  // 北翼拐角 3 株法桐（真树皮分枝树干 + 阔叶叶簇卡）
  const blNorthTrunk = getBlenderTreeFullTrunkSync('tree_broadleaf_a');
  const blNorth = getBlenderTreePartsSync('tree_broadleaf_a');
  const useBlNorth = Boolean(blNorthTrunk && blNorth?.crownGeo);
  const northTreeTrunkGeo = useBlNorth
    ? blNorthTrunk
    : buildBranchTrunkGeometry({ trunkH: 2.6, trunkR: 0.18, baseY: 0, branches: 4, branchStartY: 1.8, branchLen: 1.1, seed: 404 });
  const northTreeCrownGeo = useBlNorth ? blNorth.crownGeo : buildBroadleafCanopyCardsGeo(404);
  const northTreeBarkMat = useBlNorth
    ? getBarkMaterial('platanus', null, { vertexColors: true })
    : getBarkMaterial('platanus');
  const northTreeLeafMat = getHeroFoliageMaterial('broadleaf', { color: '#4c703e', deciduous: false });
  for (const [px, pz] of [[12.6, -15.5], [15.4, -14.8], [13.8, -12.6]]) {
    const trunk = new THREE.Mesh(northTreeTrunkGeo, northTreeBarkMat);
    trunk.position.set(px, 0, pz);
    trunk.castShadow = true;
    const crown = new THREE.Mesh(northTreeCrownGeo, northTreeLeafMat);
    crown.scale.setScalar(0.58);
    crown.position.set(px, 0, pz);
    crown.castShadow = true;
    wrap.add(trunk, crown);
  }

  // ④ 全向实体窗阵（东中段 3 列蓝方窗 + 5F 狭长横条高窗 + 东西翼端头偏内侧双竖蓝窗 + 西背 2F–4F 横窗与空调外机，南/北山墙估算）
  const winGeos = [];
  const acGeos = [];
  for (const side of [-1, 1]) {
    const zBase = -0.2 + side * 6.8;
    // 东中段 3 列深蓝方窗 + 靠幕墙小窗
    for (let ci = 0; ci < 3; ci += 1) {
      const wz = zBase + side * ci * 3.1;
      for (const fy of [3.2, 6.6, 10.0, 13.4]) {
        pushBox(winGeos, 0.22, 1.85, 1.75, 5.10, fy, wz);
      }
      pushBox(winGeos, 0.22, 0.95, 2.55, 5.10, 16.4, wz);
    }
    pushBox(winGeos, 0.22, 1.05, 0.95, 5.10, 13.4, -0.2 + side * 4.8);
    // 东翼与西翼端头偏内侧双竖蓝窗（3F–5F）
    const wzEnd = side < 0 ? -24.0 : 23.6;
    for (const dz of [-1.4, 1.4]) {
      pushBox(winGeos, 0.36, 10.6, 1.55, 15.2, 11.8, wzEnd + dz - side * 1.4);
      pushBox(winGeos, 0.36, 7.6, 1.55, -15.4, 13.2, wzEnd + dz - side * 1.4);
    }
  }
  // 西背面 2F–4F 通长横窗带 + 空调外机（避开西凸白大会堂）
  for (const zPart of [-14.2, 13.8]) {
    for (const fy of [6.6, 10.0, 13.4]) {
      pushBox(winGeos, 0.24, 1.55, 8.2, -5.6, fy, zPart);
      pushBox(acGeos, 0.32, 0.50, 0.72, -5.75, fy - 0.95, zPart + 2.8);
    }
  }
  addMerged(wrap, winGeos, cobaltGlassMat, { castShadow: false });
  addMerged(wrap, acGeos, acMat);

  // ⑤ 顶部 5 座 6F 镂空框廊红顶塔亭（补齐 NW / SW；东侧两角亭正面 1 中柱分 2 跨，中央塔亭正面 2 中柱分 3 跨 + 细竖栏杆）
  const pavSpecs = [
    { u: 0.2, v: -0.2, w: 12.6, d: 13.8, midCols: 2, hasRail: true },
    { u: 6.2, v: -23.8, w: 12.2, d: 11.4, midCols: 1, hasRail: false },
    { u: 6.8, v: 23.6, w: 12.2, d: 11.4, midCols: 1, hasRail: false },
    { u: -6.5, v: -23.8, w: 11.6, d: 11.4, midCols: 1, hasRail: false },
    { u: -6.5, v: 23.6, w: 11.6, d: 11.4, midCols: 1, hasRail: false },
  ];
  for (const pv of pavSpecs) {
    const core = new THREE.Mesh(new THREE.BoxGeometry(pv.w - 2.6, 3.7, pv.d - 2.6), cobaltGlassMat);
    core.position.set(pv.u, 19.9, pv.v);
    wrap.add(core);
    for (const su of [-1, 1]) {
      for (const sv of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.72, 4.0, 0.72), trimWhiteMat);
        col.position.set(pv.u + su * (pv.w * 0.5 - 0.36), 20.0, pv.v + sv * (pv.d * 0.5 - 0.36));
        col.castShadow = true;
        wrap.add(col);
      }
    }
    // 东正面中柱分跨
    for (let mi = 1; mi <= pv.midCols; mi += 1) {
      const fz = pv.v - pv.d * 0.5 + (mi / (pv.midCols + 1)) * pv.d;
      const mCol = new THREE.Mesh(new THREE.BoxGeometry(0.56, 4.0, 0.56), trimWhiteMat);
      mCol.position.set(pv.u + pv.w * 0.5 - 0.36, 20.0, fz);
      wrap.add(mCol);
    }
    if (pv.hasRail) {
      for (let ri = -5; ri <= 5; ri += 1) {
        const bal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), trimWhiteMat);
        bal.position.set(pv.u + pv.w * 0.5 - 0.36, 18.6, pv.v + ri * 1.15);
        wrap.add(bal);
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
    const pavRoof = createHipRoof(pv.w + 0.8, pv.d + 0.8, 2.35, redTileMat);
    pavRoof.position.set(pv.u, 22.1, pv.v);
    wrap.add(ringBeamN, ringBeamS, ringBeamW, ringBeamE, pavRoof);
    highlightMeshes.push(pavRoof);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: wallWhite };
}

// 5) 荷花池 018体育馆（对照 BV1q_0027_4K & BV1ws_0327 & BV1tq_0322/0343：微拱古铜金属屋顶+3x2天窗+弧形双台阶半圆花坛+10x9百叶连廊+繁体「體育館」切角白塔+翠绿棚与冷却塔）
export function buildHehuachiGymComplex(bGroup, ring, mats, darkPortalMat, stoneBump) {
  const blHero = getCachedBlenderModelSync('buildings', 'hehuachi_gym');
  if (blHero?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(-340.3, 0, 215.1);
    wrap.rotation.y = (3.6 * Math.PI) / 180;
    bGroup.add(wrap);
    blHero.group.userData.noMerge = true;
    blHero.group.traverse((o) => { o.userData.noMerge = true; });
    wrap.add(blHero.group);
    const vSign = createSignMesh('體育館', 'transparent_gold_vert', 3.6, 11.2, { transparent: true });
    vSign.position.set(47.2, 11.8, 54.12);
    vSign.userData.noMerge = true;
    wrap.add(vSign);
    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(124.0, 22.0, 122.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(2.0, 11.0, 0.0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const whitePanelMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#e4e6e7'),
    bumpMap: stoneBump,
    bumpScale: 0.04,
    roughness: 0.74,
    metalness: 0.04,
  }), 2.8, 0.68);
  const graniteBaseMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#7a7d7e'),
    bumpMap: stoneBump,
    bumpScale: 0.08,
    roughness: 0.90,
  }), 2.4, 0.74);
  const bronzeArchRoofMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    color: '#6e6358', // 暖古铜/深金属灰立边咬合屋面
    roughness: 0.44,
    metalness: 0.28,
    envMapIntensity: 1.4,
  }), { minUp: 0.45, maxUp: 0.85, strength: 0.90 });
  const darkSkylightMat = getCachedSolidMat('#2d333a', 0.22, 0.28);
  const curtainMat = makeTealGlassMat('#334c5c', '#14222c');
  const grooveMat = getCachedSolidMat('#5b6168', 0.72);
  const concreteBleacherMat = getCachedSolidMat('#cfd3d4', 0.86, 0.04);
  const emeraldCanopyMat = applyRoofSnow(getCachedSolidMat('#3ca86a', 0.56, 0.16), { minUp: 0.48, maxUp: 0.85, strength: 0.85 });
  const brownDeckMat = getCachedSolidMat('#7d6352', 0.82);
  const acWhiteMat = getCachedSolidMat('#eceee9', 0.56, 0.14);
  const blackCapMat = getCachedSolidMat('#2c3035', 0.48, 0.26);
  const grassMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#3f783b', roughness: 0.92 }), { minUp: 0.35, maxUp: 0.78, strength: 0.88 });
  const shrubMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#2f6332', roughness: 0.90 }), { minUp: 0.35, maxUp: 0.78, strength: 0.88 });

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

  // ① 西侧主体育馆大厅（1F 蘑菇石基座 + 白墙）
  const mainBase = reg(new THREE.Mesh(new THREE.BoxGeometry(84.0, 4.5, 99.0), graniteBaseMat));
  mainBase.position.set(-13.5, 2.25, 0);
  const mainUpper = reg(new THREE.Mesh(new THREE.BoxGeometry(82.8, 14.5, 97.6), whitePanelMat));
  mainUpper.position.set(-13.5, 11.75, 0);

  // 锐利纯白宽挑檐 + 微拱暖古铜立边咬合金属屋盖（移除旧高凸方盒 roofCrown！）
  const whiteFascia = reg(new THREE.Mesh(new THREE.BoxGeometry(96.4, 1.05, 110.8), whitePanelMat));
  whiteFascia.position.set(-13.5, 19.65, 1.6);
  const archHalfD = 53.5;
  const archShape = new THREE.Shape();
  archShape.moveTo(-archHalfD, 20.10);
  archShape.lineTo(archHalfD, 20.10);
  for (let i = 20; i >= 0; i -= 1) {
    const u = -archHalfD + (i / 20) * (archHalfD * 2);
    const v = 20.15 + 2.15 * (1 - (u / archHalfD) ** 2);
    archShape.lineTo(u, v);
  }
  archShape.closePath();
  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 94.6, bevelEnabled: false });
  archGeo.translate(0, 0, -47.3);
  archGeo.rotateY(Math.PI / 2);
  const archRoof = new THREE.Mesh(archGeo, bronzeArchRoofMat);
  archRoof.position.set(-13.5, 0, 1.6);
  archRoof.castShadow = true; archRoof.receiveShadow = true;
  wrap.add(archRoof);
  // 拱顶正脊 3×2 六格深炭黑采光天窗阵列 + 近南檐半透明横采光带
  const skyGeos = [];
  for (let r = -1; r <= 1; r += 1) {
    for (const c of [-1, 1]) {
      pushBox(skyGeos, 7.6, 0.45, 11.0, -13.5 + c * 5.2, 22.15, -1.0 + r * 14.5);
    }
  }
  pushBox(skyGeos, 54.0, 0.32, 3.6, -13.5, 21.15, 38.0);
  addMerged(wrap, skyGeos, darkSkylightMat, { castShadow: false });
  // 西立面与北立面协调窗带（北立面细部估算）
  const backCurtainW = new THREE.Mesh(new THREE.BoxGeometry(0.45, 8.2, 58.0), curtainMat);
  backCurtainW.position.set(-55.05, 11.4, 0);
  const backCurtainN = new THREE.Mesh(new THREE.BoxGeometry(46.0, 8.2, 0.45), curtainMat);
  backCurtainN.position.set(-13.5, 11.4, -48.95);
  wrap.add(backCurtainW, backCurtainN);

  // 南广场 2 座白色圆形环状放射灯盘高杆灯塔 + 矩形绿篱花池 + 中轴三旗杆圆环岛
  const towerPoleMat = getCachedSolidMat('#e8edf0', 0.36, 0.28);
  const lampGlowMat = new THREE.MeshStandardMaterial({ color: '#eef4fa', emissive: '#fff4d6', emissiveIntensity: 0.35, roughness: 0.22 });
  for (const tx of [-46.0, 18.0]) {
    const tPole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 18.5, 10), towerPoleMat);
    tPole.position.set(tx, 9.25, 62.5);
    tPole.castShadow = true;
    const ringDisk = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.24, 8, 18), lampGlowMat);
    ringDisk.rotation.x = Math.PI / 2;
    ringDisk.position.set(tx, 18.6, 62.5);
    const tBase = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.55, 3.4), shrubMat);
    tBase.position.set(tx, 0.28, 62.5);
    wrap.add(tPole, ringDisk, tBase);
  }
  // 南广场中轴圆形绿化环岛与 3 根银色旗杆（置于 campus boundary 内部 v=65.5）
  const islandLawn = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.8, 0.36, 20), grassMat);
  islandLawn.position.set(-13.5, 0.18, 65.5);
  wrap.add(islandLawn);
  for (const fx of [-2.0, 0, 2.0]) {
    const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.10, fx === 0 ? 11.2 : 9.8, 8), towerPoleMat);
    fPole.position.set(-13.5 + fx, fx === 0 ? 5.6 : 4.9, 65.5);
    wrap.add(fPole);
  }

  // 南主立面：大幕墙上方 8 跨深色百叶高窗带 + 8 道白细横挺与 5 道竖缝 + 两侧 4 道深灰横凹槽
  const southGlass = new THREE.Mesh(new THREE.BoxGeometry(48.0, 11.6, 0.55), curtainMat);
  southGlass.position.set(-13.5, 10.6, 48.95);
  wrap.add(southGlass);
  const louverGeos = [];
  for (let li = 0; li < 8; li += 1) {
    pushBox(louverGeos, 5.4, 1.9, 0.48, -34.5 + li * 6.0, 17.65, 49.02);
  }
  addMerged(wrap, louverGeos, grooveMat, { castShadow: false });
  const mullGeos = [];
  for (let bi = 0; bi < 8; bi += 1) pushBox(mullGeos, 48.6, 0.24, 0.66, -13.5, 5.2 + bi * 1.52, 49.08);
  for (let vi = 0; vi < 6; vi += 1) pushBox(mullGeos, 0.24, 13.6, 0.66, -37.5 + vi * 9.6, 11.4, 49.08);
  addMerged(wrap, mullGeos, whitePanelMat, { castShadow: false });
  // 两侧浅灰石材墙各 4 道深灰横向凹槽
  const gLineGeos = [];
  for (const cx of [-46.2, 19.2]) {
    for (let gi = 0; gi < 4; gi += 1) pushBox(gLineGeos, 14.5, 0.26, 0.22, cx, 7.2 + gi * 3.0, 48.92);
  }
  addMerged(wrap, gLineGeos, grooveMat, { castShadow: false });

  // 对称外展弧形双大台阶 + 白色弧形挡墙合围半圆形草坪与 3 棵修剪球灌木 + 平台下 6 扇方窗
  const podium = new THREE.Mesh(new THREE.BoxGeometry(58.0, 4.5, 6.2), graniteBaseMat);
  podium.position.set(-13.5, 2.25, 51.4); podium.receiveShadow = true;
  wrap.add(podium);
  const underWinGeos = [];
  for (let wi = 0; wi < 6; wi += 1) {
    pushBox(underWinGeos, 1.8, 1.4, 0.20, -23.5 + wi * 4.0, 2.6, 54.52);
  }
  addMerged(wrap, underWinGeos, curtainMat, { castShadow: false });
  const semiLawn = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.8, 0.30, 18, 1, false, 0, Math.PI), grassMat);
  semiLawn.rotation.y = -Math.PI * 0.5;
  semiLawn.position.set(-13.5, 0.15, 54.5);
  wrap.add(semiLawn);
  const gymShrubGeo = buildShrubCardsGeo();
  const gymShrubMat = getHeroFoliageMaterial('shrub', { color: '#466838', deciduous: false });
  for (const [bx, bz] of [[-17.2, 57.5], [-13.5, 59.8], [-9.8, 57.5]]) {
    const b = new THREE.Mesh(gymShrubGeo, gymShrubMat);
    b.scale.setScalar(1.5);
    b.position.set(bx, 0.30, bz);
    b.castShadow = true;
    wrap.add(b);
  }
  for (const side of [-1, 1]) {
    const baseU = -13.5 + side * 17.6; // 外扩至半圆草坪（r=8.5）外侧，彻底消除阶梯压草坪重叠
    const stairGrp = new THREE.Group();
    stairGrp.position.set(baseU, 0, 54.4);
    stairGrp.rotation.y = side * 0.24; // 对称向外撇开弧势
    for (let si = 0; si < 8; si += 1) {
      const sh = 4.5 * ((si + 1) / 8);
      const sd = 9.2 - si * 0.95;
      const step = new THREE.Mesh(new THREE.BoxGeometry(10.8, sh, sd), graniteBaseMat);
      step.position.set(0, sh * 0.5, sd * 0.5);
      step.receiveShadow = true;
      stairGrp.add(step);
    }
    const cheekIn = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.25, 10.2), whitePanelMat);
    cheekIn.position.set(-side * 5.6, 2.35, 4.4);
    cheekIn.rotation.x = Math.atan2(4.5, 9.2);
    stairGrp.add(cheekIn);
    wrap.add(stairGrp);
  }

  // 主馆东侧衔接体量：两阶白色楼梯间副楼 + 10 跨×9 道深灰横百叶双层架空连廊（底层通行通道）
  const stairAnnex1 = reg(new THREE.Mesh(new THREE.BoxGeometry(6.8, 9.2, 12.0), whitePanelMat));
  stairAnnex1.position.set(31.2, 4.6, 44.5);
  const stairAnnex2 = reg(new THREE.Mesh(new THREE.BoxGeometry(5.6, 13.8, 12.0), whitePanelMat));
  stairAnnex2.position.set(30.6, 11.4, 34.5);
  const skyBridge = reg(new THREE.Mesh(new THREE.BoxGeometry(15.6, 6.2, 11.4), whitePanelMat));
  skyBridge.position.set(38.0, 10.2, 43.0);
  const bridgeLouverGeos = [];
  for (let ri = 0; ri < 9; ri += 1) {
    pushBox(bridgeLouverGeos, 14.2, 0.22, 11.7, 38.0, 7.6 + ri * 0.58, 43.0);
  }
  addMerged(wrap, bridgeLouverGeos, grooveMat, { castShadow: false });

  // ② 东侧集成运动场观礼看台（南北双白塔，南塔斜切角 9 凹槽 + 立体金色繁体「體 育 館」）
  for (const tw of [{ v: -56.2, d: 9.2, isSouth: false }, { v: 49.0, d: 9.8, isSouth: true }]) {
    const tMesh = reg(new THREE.Mesh(new THREE.BoxGeometry(16.0, 19.2, tw.d), whitePanelMat));
    tMesh.position.set(47.2, 9.6, tw.v);
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.55, tw.d + 0.5), blackCapMat);
    topCap.position.set(47.2, 19.45, tw.v);
    const cornerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.42, 16.5, 3.2), curtainMat);
    cornerGlass.position.set(55.3, 9.6, tw.v);
    wrap.add(topCap, cornerGlass);
    // 9 道水平深灰凹槽
    const tGroove = [];
    for (let gi = 0; gi < 9; gi += 1) {
      pushBox(tGroove, 16.2, 0.16, tw.d + 0.16, 47.2, 2.2 + gi * 1.9, tw.v);
    }
    addMerged(wrap, tGroove, grooveMat, { castShadow: false });
    if (tw.isSouth) {
      const vSign = createSignMesh('體育館', 'transparent_gold_vert', 3.6, 11.2, { transparent: true });
      vSign.position.set(47.2, 11.8, tw.v + tw.d * 0.5 + 0.22);
      wrap.add(vSign);
    }
  }

  // 8 级混凝土阶梯露天看台 + 中央深灰外凸主席台
  for (let ti = 0; ti < 8; ti += 1) {
    const th = 0.65 + ti * 0.66;
    const tx = 56.4 - ti * 1.85;
    const tier = new THREE.Mesh(new THREE.BoxGeometry(1.95, th, 94.0), concreteBleacherMat);
    tier.position.set(tx, th * 0.5, -3.5);
    tier.castShadow = true; tier.receiveShadow = true;
    wrap.add(tier);
  }
  const backWall = reg(new THREE.Mesh(new THREE.BoxGeometry(3.5, 10.2, 95.0), whitePanelMat));
  backWall.position.set(41.2, 5.1, -3.5);
  const rostrum = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 20.0), grooveMat);
  rostrum.position.set(50.0, 4.4, -3.5);
  rostrum.castShadow = true;
  wrap.add(rostrum);

  // 上层观礼长廊（移除银白顶栏杆改为矮女儿墙）+ 11 跨双窄竖窗 + 白色牛腿小遮阳檐 + 11 盏顶沿射灯
  const upperGallery = reg(new THREE.Mesh(new THREE.BoxGeometry(15.2, 5.8, 96.0), whitePanelMat));
  upperGallery.position.set(47.6, 12.6, -3.5);
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.72, 96.0), whitePanelMat);
  parapet.position.set(55.0, 15.86, -3.5);
  wrap.add(parapet);
  for (let pi = 0; pi < 9; pi += 1) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.2, 0.95), whitePanelMat);
    col.position.set(53.4, 7.2, -46.0 + pi * 10.6);
    col.castShadow = true;
    wrap.add(col);
  }
  const hoodGeos = [];
  const lampGeos = [];
  for (let wi = 0; wi < 11; wi += 1) {
    const pairZ = -46.5 + wi * 8.6;
    for (const dz of [-0.95, 0.95]) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.4, 0.88), darkPortalMat);
      slit.position.set(55.3, 12.6, pairZ + dz);
      wrap.add(slit);
    }
    pushBox(hoodGeos, 0.92, 0.24, 3.2, 55.65, 14.48, pairZ);
    pushBox(lampGeos, 0.34, 0.26, 0.32, 55.25, 16.36, pairZ);
  }
  addMerged(wrap, hoodGeos, whitePanelMat);
  addMerged(wrap, lampGeos, blackCapMat);

  // 看台背侧与主馆夹层：翠绿压型斜屋面顶棚 + 棕色平顶夹层 + 北端 2 组共 10 台白色冷却塔/空调机组
  const greenCanopy = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.38, 66.0), emeraldCanopyMat);
  greenCanopy.position.set(34.5, 16.4, -14.0);
  greenCanopy.rotation.z = -0.10;
  wrap.add(greenCanopy);
  const brownTerrace = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.5, 24.0), brownDeckMat);
  brownTerrace.position.set(34.5, 16.0, 29.0);
  wrap.add(brownTerrace);
  const coolGeos = [];
  for (const gz of [-38.0, -24.0]) {
    for (let ci = 0; ci < 5; ci += 1) {
      pushBox(coolGeos, 2.2, 2.0, 2.2, 30.8 + (ci % 2) * 3.0, 17.6, gz + Math.floor(ci / 2) * 3.0);
    }
  }
  addMerged(wrap, coolGeos, acWhiteMat);

  return { bodyMesh: mainUpper, highlightMeshes };
}

// 6) 荷花池 016中心食堂（对照 BV1ws_0150/0341 & BV1q_0031_4K & BV1tq_0317：南低 2F 深灰平顶 + 北高 3F 退台 + 45° 一体化斜切屏墙「集食行乐」+ 东 7 短柱长梁与 NE 3F 蓝玻璃楼梯间）
export function buildHehuachiCenterCanteen(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const whiteTileWall = cloneFacadeMat(mats.wallMat, '#ebeeef', { cellWidth: 2.2, coolRatio: 0.45 });
  const whiteTileMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#e8ecef'),
    bumpMap: stoneBump,
    bumpScale: 0.04,
    roughness: 0.68,
    metalness: 0.04,
  }), 2.4, 0.72);
  const darkRoofMat = applyRoofSnow(getCachedSolidMat('#3d4247', 0.90, 0.04), { minUp: 0.55, maxUp: 0.85, strength: 0.92 });
  const grayBandMat = getCachedSolidMat('#aeb5bc', 0.74, 0.04);
  const redStepMat = getCachedSolidMat('#94483c', 0.84, 0.04);
  const redSlopeMat = applyRoofSnow(getCachedSolidMat('#a84638', 0.76, 0.05), { minUp: 0.45, maxUp: 0.85, strength: 0.90 });
  const glassMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#4a6e80'),
    emissive: '#223644',
    emissiveIntensity: 0.16,
    roughness: 0.16,
    metalness: 0.36,
    envMapIntensity: 1.8,
  });
  const blueStairMat = makeTealGlassMat('#2d5c8c', '#122842');
  const steelMat = getCachedSolidMat('#d8dfe6', 0.34, 0.28);
  const darkLampMat = getCachedSolidMat('#2c3035', 0.48, 0.26);
  const curtainRedMat = getCachedSolidMat('#b5282b', 0.76, 0.04);
  const blCanteenTrunk = getBlenderTreeFullTrunkSync('tree_broadleaf_a');
  const blCanteen = getBlenderTreePartsSync('tree_broadleaf_a');
  const useBlCanteen = Boolean(blCanteenTrunk && blCanteen?.crownGeo);
  const canteenTrunkGeo = useBlCanteen
    ? blCanteenTrunk
    : buildBranchTrunkGeometry({ trunkH: 2.8, trunkR: 0.18, baseY: 0, branches: 4, branchStartY: 2.0, branchLen: 1.1, seed: 224 });
  const canteenBarkMat = useBlCanteen
    ? getBarkMaterial('platanus', null, { vertexColors: true })
    : getBarkMaterial('platanus');
  const canteenCrownGeo = useBlCanteen ? blCanteen.crownGeo : buildBroadleafCanopyCardsGeo(224);
  const canteenCrownMat = getHeroFoliageMaterial('broadleaf', { color: '#4c703e', deciduous: false });

  const H = 8.8; // 估算：二层餐厅主体 8.8m
  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: whiteTileWall, roofCapMat: darkRoofMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.75, 0.52, whiteTileMat));
  bGroup.add(createPerimeterBand(ring, 4.55, 0.55, 0.32, grayBandMat));
  const highlightMeshes = [part.bodyMesh];

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // ① 南低 2F 深灰平顶 + 北高 3F 白色退台楼体（移除居中玻璃天窗与红压顶环）
  const southFlat = new THREE.Mesh(new THREE.BoxGeometry(49.0, 0.20, 22.0), darkRoofMat);
  southFlat.position.set(-1.0, H + 0.10, 9.5);
  wrap.add(southFlat);
  const north3F = new THREE.Mesh(new THREE.BoxGeometry(42.0, 3.2, 20.0), whiteTileMat);
  north3F.position.set(-2.0, H + 1.6, -11.5);
  north3F.castShadow = true; north3F.receiveShadow = true;
  const north3FRoof = new THREE.Mesh(new THREE.BoxGeometry(41.4, 0.22, 19.4), darkRoofMat);
  north3FRoof.position.set(-2.0, H + 3.28, -11.5);
  wrap.add(north3F, north3FRoof);
  highlightMeshes.push(north3F);
  // 3F 朝南开 8 扇规整方窗
  const win3FGeos = [];
  for (let wi = 0; wi < 8; wi += 1) {
    pushBox(win3FGeos, 2.2, 1.45, 0.18, -19.5 + wi * 5.0, H + 1.65, -1.42);
  }
  addMerged(wrap, win3FGeos, glassMat, { castShadow: false });
  // 3F 屋顶 2 座白出屋面机房、银白油烟风管与不锈钢圆柱水箱
  const mech1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.1, 3.8), whiteTileMat);
  mech1.position.set(-14.0, H + 4.3, -12.0);
  const mech2 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.9, 3.2), whiteTileMat);
  mech2.position.set(10.5, H + 4.2, -13.0);
  const duct = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.65, 0.85), steelMat);
  duct.position.set(-2.0, H + 3.7, -9.5);
  const waterTank = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 2.4, 12), steelMat);
  waterTank.position.set(4.5, H + 4.4, -15.5);
  wrap.add(mech1, mech2, duct, waterTank);
  // 3F 东端与东南屏墙间小段砖红斜坡金属屋面
  const smallRedSlope = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.28, 12.0), redSlopeMat);
  smallRedSlope.position.set(19.5, H + 1.2, 5.2);
  smallRedSlope.rotation.z = -0.22;
  wrap.add(smallRedSlope);

  // 西南角女儿墙 4 格白色镂空混凝土装饰框
  for (let i = 0; i < 4; i += 1) {
    const fCol = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.8, 0.36), whiteTileMat);
    fCol.position.set(-24.2 + i * 2.2, H + 0.9, 20.6);
    wrap.add(fCol);
  }
  const fTop = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.36, 0.42), whiteTileMat);
  fTop.position.set(-20.9, H + 1.82, 20.6);
  wrap.add(fTop);

  // ② 正南立面：白砖方柱框架 + 宽幅餐厅长窗 + 梯下室外不锈钢洗手槽
  for (let pi = 0; pi < 6; pi += 1) {
    const px = -22.8 + pi * 7.2;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.15, H - 0.2, 1.1), whiteTileMat);
    pier.position.set(px, H * 0.5, 21.15); pier.castShadow = true;
    wrap.add(pier);
  }
  const southWin1 = new THREE.Mesh(new THREE.BoxGeometry(35.8, 2.75, 0.26), glassMat);
  southWin1.position.set(-4.8, 2.45, 20.95);
  const southWin2 = new THREE.Mesh(new THREE.BoxGeometry(35.8, 2.85, 0.26), glassMat);
  southWin2.position.set(-4.8, 6.45, 20.95);
  wrap.add(southWin1, southWin2);

  // ③ 东南一体化斜切白砖屏墙（高段南侧靠台阶 z∈[14..21.4]，北端斜降至 9.2m）+ 枣红「集 食 行 乐」横幅完整落于实墙内
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0.2);
  finShape.lineTo(13.6, 0.2);
  finShape.lineTo(13.6, 9.2);
  finShape.lineTo(6.8, 14.8);
  finShape.lineTo(0, 15.2);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.95, bevelEnabled: false });
  finGeo.rotateY(Math.PI / 2); // +x -> -z，高段贴南端 z=21.4
  const finMesh = new THREE.Mesh(finGeo, whiteTileMat);
  finMesh.position.set(24.0, 0, 21.4);
  finMesh.castShadow = true; finMesh.receiveShadow = true;
  const jishiSign = createSignMesh('集 食 行 乐', 'hhc_canteen_jishi', 5.8, 1.38, { transparent: false });
  jishiSign.rotation.y = Math.PI * 0.5;
  jishiSign.position.set(25.02, 10.6, 17.6);
  wrap.add(finMesh, jishiSign);
  highlightMeshes.push(finMesh);

  // 二层内凹大厅 + 红砖室外直跑大台阶（中央推车窄通道 + 两侧白砖斜栏板与不锈钢扶手）
  const loggiaBack = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.8, 0.4), glassMat);
  loggiaBack.position.set(17.5, 6.4, 20.1);
  const stairGroup = new THREE.Group();
  stairGroup.position.set(17.5, 0, 20.2);
  const stepCount = 10;
  const stairW = 7.4;
  const stairRun = 6.2;
  const stairRise = 4.55;
  for (let si = 0; si < stepCount; si += 1) {
    const sh = stairRise * (1 - si / stepCount);
    const sz = (si + 0.5) * (stairRun / stepCount);
    const tread = new THREE.Mesh(new THREE.BoxGeometry(stairW, sh, stairRun / stepCount + 0.08), redStepMat);
    tread.position.set(0, sh * 0.5, sz);
    tread.castShadow = true; tread.receiveShadow = true;
    stairGroup.add(tread);
  }
  const stairLen = Math.hypot(stairRun, stairRise);
  const stairTilt = Math.atan2(stairRise, stairRun);
  const midRunner = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.38, stairLen), grayBandMat);
  midRunner.position.set(0, stairRise * 0.5 + 0.44, stairRun * 0.5);
  midRunner.rotation.x = stairTilt;
  stairGroup.add(midRunner);
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.92, stairLen), whiteTileMat);
    cheek.position.set(side * (stairW * 0.5 + 0.18), stairRise * 0.5 + 0.40, stairRun * 0.5);
    cheek.rotation.x = stairTilt;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, stairLen + 0.12), steelMat);
    rail.position.set(side * (stairW * 0.5 + 0.18), stairRise * 0.5 + 0.94, stairRun * 0.5);
    rail.rotation.x = stairTilt;
    stairGroup.add(cheek, rail);
  }
  const sink = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 2.2), steelMat);
  sink.position.set(23.8, 0.85, 20.6);
  wrap.add(loggiaBack, stairGroup, sink);

  // ④ 正东立面：7 短方柱悬空混凝土长梁框架 + NE 角 3F 5×6 深蓝玻璃幕墙楼梯间 + 4 黑挑臂射灯 + 红 LED 走马灯 + 4 棕榈树
  const eastBeam = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.72, 34.8), whiteTileMat);
  eastBeam.position.set(24.95, H + 2.35, -3.5);
  wrap.add(eastBeam);
  for (let i = 0; i < 7; i += 1) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.56, 2.2, 0.56), whiteTileMat);
    post.position.set(24.95, H + 1.1, -19.5 + i * 5.2);
    wrap.add(post);
  }
  // 东北角 3F 5×6 深蓝玻璃楼梯间
  const neStair = new THREE.Mesh(new THREE.BoxGeometry(5.6, 11.8, 7.6), blueStairMat);
  neStair.position.set(22.6, 6.2, -18.2);
  wrap.add(neStair);
  const antPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 4.2, 6), steelMat);
  antPole.position.set(22.6, 14.2, -18.2);
  wrap.add(antPole);

  const eastWin1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.75, 31.0), glassMat);
  eastWin1.position.set(24.65, 2.4, -3.5);
  const eastWin2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.85, 31.0), glassMat);
  eastWin2.position.set(24.65, 6.45, -3.5);
  const vestibule = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.25, 6.4), glassMat);
  vestibule.position.set(25.45, 1.75, -5.5);
  const vestTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 6.6), steelMat);
  vestTop.position.set(25.45, 3.42, -5.5);
  const redCurtain = new THREE.Mesh(new THREE.BoxGeometry(1.96, 3.1, 1.35), curtainRedMat);
  redCurtain.position.set(25.46, 1.7, -3.0);
  const eastLed = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.56), new THREE.MeshStandardMaterial({
    map: getSignTexture('荷花池校区学生餐厅 欢迎光临', 'gate_led_scroll'), roughness: 0.35, emissive: '#d83820', emissiveIntensity: 0.52,
  }));
  eastLed.rotation.y = Math.PI / 2;
  eastLed.position.set(26.54, 3.05, -5.5);
  const eastSign = createSignMesh('荷花池校区学生餐厅', 'canteen_green_banner', 16.5, 2.35, { transparent: false });
  eastSign.rotation.y = Math.PI / 2;
  eastSign.position.set(24.95, 4.7, -5.5);
  wrap.add(eastWin1, eastWin2, vestibule, vestTop, redCurtain, eastLed, eastSign);
  for (let si = -1.5; si <= 1.5; si += 1) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 0.14), darkLampMat);
    arm.position.set(25.25, 6.02, -5.5 + si * 4.2);
    wrap.add(arm);
  }
  const barGeos = [];
  for (let bz = -18.5; bz <= 9.2; bz += 0.65) {
    if (bz > -8.9 && bz < -2.1) continue;
    pushBox(barGeos, 0.04, 1.32, 0.04, 24.84, 1.68, bz);
  }
  addMerged(wrap, barGeos, steelMat, { castShadow: false });
  const planterMat = getCachedSolidMat('#e0e2e4', 0.85);
  const shrubMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#2f6430', roughness: 0.90 }), { minUp: 0.35, maxUp: 0.78, strength: 0.88 });
  for (const pz of [-13.5, 5.2]) {
    const pBox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 7.2), planterMat);
    pBox.position.set(25.35, 0.225, pz);
    const bush = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 6.8), shrubMat);
    bush.position.set(25.35, 0.68, pz);
    wrap.add(pBox, bush);
  }
  // 东门前 4 株阔叶树（真树皮分枝树干 + 阔叶叶簇卡冠）
  for (const pz of [-12.0, -9.2, 2.5, 6.2]) {
    const trunk = new THREE.Mesh(canteenTrunkGeo, canteenBarkMat);
    trunk.position.set(28.0, 0, pz);
    trunk.castShadow = true;
    const crown = new THREE.Mesh(canteenCrownGeo, canteenCrownMat);
    crown.scale.setScalar(0.62);
    crown.position.set(28.0, 0, pz);
    crown.castShadow = true;
    wrap.add(trunk, crown);
  }
  const plateE = createSignMesh('016|中心食堂', 'yzu_plate_hhc', 1.35, 0.85, { transparent: false });
  plateE.rotation.y = Math.PI * 0.5;
  plateE.position.set(24.85, 2.75, -1.6);
  const plateS = createSignMesh('016|中心食堂', 'yzu_plate_hhc', 1.35, 0.85, { transparent: false });
  plateS.position.set(12.2, 2.85, 21.3);
  wrap.add(plateE, plateS);
  // 西立面与北后勤立面规整矩形窗与卸货门洞（北后勤细部估算）
  const westWin1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.75, 34.0), glassMat);
  westWin1.position.set(-24.85, 2.4, -4.0);
  const westWin2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.85, 34.0), glassMat);
  westWin2.position.set(-24.85, 6.45, -4.0);
  const northWin1 = new THREE.Mesh(new THREE.BoxGeometry(36.0, 2.75, 0.26), glassMat);
  northWin1.position.set(-2.0, 2.4, -22.2);
  const northWin2 = new THREE.Mesh(new THREE.BoxGeometry(36.0, 2.85, 0.26), glassMat);
  northWin2.position.set(-2.0, 6.45, -22.2);
  const loadDoor = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 0.30), darkLampMat);
  loadDoor.position.set(-14.0, 2.0, -22.28);
  wrap.add(westWin1, westWin2, northWin1, northWin2, loadDoor);

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: whiteTileWall };
}
