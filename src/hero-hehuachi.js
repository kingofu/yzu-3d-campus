// 荷花池校区五大旗舰建筑真朝向实景精雕模块：
// 1) 005教学主楼（正北 -Z 朝向中心广场，-1.8° 精对齐 48 顶点轮廓 + 4 座独立 6F 角塔 + 双 3F 报告厅 + 4 处端门厅 + 二层宏伟大台阶）
// 2) 002逸夫图书馆（正西 -X 朝向中心广场与铜鼎，三顶红檐 + 双棕红大圆柱 + 3F 蓝绿玻璃中庭 + 东 5F 悬挑菱形窗书库）
// 3) 001大学生活动中心（正东 +X 隔广场对望逸夫图书馆，冷灰白 6F 双牛腿大挑檐翼 + 4 圆柱红顶大门廊 + 蓝绿玻璃竖带）
// 4) 004行政楼（正东 +X 正对校训石与东门，王字 37 顶点平面 + 三联红顶门廊 + 湛蓝幕墙 + 酒红菱形校徽 + 揚州大學 + 三座 6F 镂空框廊红顶塔亭）
// 5) 018体育馆（南 +Z 展翼深灰大悬挑主馆双大台阶 + 东 +X 114m 运动场双白塔阶梯看台、10 对竖窗与南塔竖挂金色“体 育 馆”）
import * as THREE from 'three';
import {
  getChineseLatticeTexture,
  getCrispTileRoofTexture,
  getCurtainWallTexture,
  getFacadeTextures,
  getReflectiveTealCurtainTexture,
  getReflectiveWindowTexture,
  getRoofTexture,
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
} from './hero-helpers.js';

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
  return new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture(tint),
    emissive,
    emissiveIntensity: 0.14,
    roughness: 0.14,
    metalness: 0.46,
    envMapIntensity: 1.9,
  });
}

// 1) 荷花池 005教学主楼（严格对照 荷花池主楼.webp、005教学主楼_02.jpg 与 48 顶点基座）
// 11F 全宽主塔身 + 12F 退台 T 字青绿玻璃幕墙冠 + 13F 柱廊顶冠（直接覆鲜红截顶四坡顶与避雷桅）+ 暖粉褐花岗岩无字大门廊 + 双翼 10 肋槽
export function buildHehuachiMainTowerComplex(bGroup, ring, mats, darkPortalMat, roofPbr, stoneBump) {
  const rusticatedPlinthMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getSmoothPanelTexture('#878986', '#666865', { cols: 4, rows: 3 }),
    roughness: 0.88,
  }), 1.65, 0.76);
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
  // 平滑暖象牙分格石材墙（彻底消除旧版预设窗格叠影与背阴发暗发绿）
  const coolCreamWall = new THREE.MeshStandardMaterial({
    map: getSmoothPanelTexture('#ebe2d2', '#cec2ae', { cols: 4, rows: 4 }),
    roughness: 0.78,
    metalness: 0.02,
  });
  const creamTrimMat = getCachedSolidMat('#e8dfd0', 0.76, 0.03);
  const mullionMat = getCachedSolidMat('#e4e7ea', 0.46, 0.22);
  const winFrameMat = getCachedSolidMat('#d7dce0', 0.42, 0.32);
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
  const silverMetalMat = getCachedSolidMat('#c8cfd4', 0.30, 0.75);
  const darkLampMat = getCachedSolidMat('#2d3135', 0.50, 0.40);

  const plinthShape = shapeFromRing(ring);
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
  const addBox = (u, v, w, d, y0, h, mat = coolCreamWall) =>
    addUvBox(wrap, u, v, w, d, y0, h, mat, mats.roofCapMat, mats.plinthMat, highlightMeshes);

  // ① 中轴 11F 全宽主塔 + 12F T 字青绿玻璃退台 + 13F 柱廊顶冠 + 显眼鲜红截顶四坡顶（抬高至 4.4m）
  const mainTower = addBox(0.4, 0.35, 44.2, 28.2, 1.65, 36.55); // 1.65 -> 38.20m
  addBox(0.4, 0.35, 36.8, 23.0, 38.20, 3.60);                  // 38.20 -> 41.80m
  addBox(0.4, 0.35, 27.6, 17.6, 41.80, 3.80);                  // 41.80 -> 45.60m
  const crownRoof = createHipRoof(29.0, 19.0, 4.4, redTileMat);
  crownRoof.position.set(0.4, 45.60, 0.35);
  wrap.add(crownRoof);
  const mast = new THREE.CylinderGeometry(0.08, 0.16, 5.4, 8);
  mast.translate(0.4, 52.6, 0.35);
  steelGeos.push(mast);
  for (const lx of [-11.2, 12.0]) {
    const rod = new THREE.CylinderGeometry(0.04, 0.06, 3.2, 6);
    rod.translate(lx, 47.4, -6.5);
    steelGeos.push(rod);
  }

  // 主塔北立面（v = -13.75）
  for (const side of [-1, 1]) {
    const baseU = 0.4 + side * 5.2;
    for (let ri = 0; ri <= 4; ri += 1) {
      pushBox(ribGeos, 0.58, 29.4, 0.62, baseU + side * (ri * 2.15), 20.1, -13.98);
    }
    for (let si = 0; si < 4; si += 1) {
      const wu = baseU + side * ((si + 0.5) * 2.15);
      for (const fy of [7.1, 10.5, 13.9, 17.3, 20.7, 24.1, 27.5, 30.9, 34.3]) {
        pushBox(slotGlassGeos, 1.56, 2.55, 0.16, wu, fy, -13.80);
      }
    }
    // 水平楼层腰线横跨 4 道竖槽（将连续黑条拆分为清晰逐层窗格！）
    for (const sy of [5.4, 8.8, 12.2, 15.6, 19.0, 22.4, 25.8, 29.2, 32.6]) {
      pushBox(ribGeos, 8.8, 0.62, 0.56, baseU + side * 4.3, sy, -13.95);
    }
    // 1F 底层连续方窗（前推至 -13.94，保证在主塔正面清晰可见）
    for (let si = 0; si < 4; si += 1) {
      const wu = baseU + side * ((si + 0.5) * 2.15);
      pushBox(frameGeos, 1.62, 1.85, 0.20, wu, 3.3, -13.90);
      pushBox(slotGlassGeos, 1.42, 1.62, 0.18, wu, 3.3, -13.96);
    }
    // 11F 上方整齐横排窗带
    for (let si = 0; si < 4; si += 1) {
      const wu = baseU + side * ((si + 0.5) * 2.15);
      pushBox(frameGeos, 1.66, 1.95, 0.16, wu, 36.4, -13.80);
      pushBox(slotGlassGeos, 1.48, 1.72, 0.12, wu, 36.4, -13.84);
    }
    // 外侧 2 列实墙方窗（2F–11F）
    for (let ci = 0; ci < 2; ci += 1) {
      const wu = 0.4 + side * (16.4 + ci * 3.15);
      for (let fy = 7.0; fy <= 36.4; fy += 3.26) {
        pushBox(frameGeos, 1.78, 1.92, 0.16, wu, fy, -13.80);
        pushBox(slotGlassGeos, 1.56, 1.68, 0.12, wu, fy, -13.84);
      }
    }
    // 12F T 翼外侧 2 扇方窗（与 T 臂整齐对齐）
    for (let ci = 0; ci < 2; ci += 1) {
      const wu = 0.4 + side * (12.8 + ci * 3.0);
      pushBox(frameGeos, 1.80, 2.05, 0.16, wu, 40.0, -11.18);
      pushBox(slotGlassGeos, 1.56, 1.80, 0.12, wu, 40.0, -11.22);
    }
    // 13F 顶冠左右各 3 组竖长窗
    for (let ci = 0; ci < 3; ci += 1) {
      const wu = 0.4 + side * (6.2 + ci * 2.65);
      pushBox(frameGeos, 1.48, 2.65, 0.16, wu, 43.7, -8.48);
      pushBox(slotGlassGeos, 1.24, 2.40, 0.12, wu, 43.7, -8.52);
    }
  }
  for (let i = -2; i <= 2; i += 1) {
    pushBox(slotGlassGeos, 0.72, 2.65, 0.24, 0.4 + i * 1.65, 43.7, -8.50);
  }

  // 中央 3 列明亮青绿幕墙竖轴 + 12F 7 格横向展宽 T 字幕墙
  const glassShaft = new THREE.Mesh(new THREE.BoxGeometry(8.8, 25.6, 0.45), curtainGlassMat);
  glassShaft.position.set(0.4, 25.4, -13.88);
  const glassCrownT = new THREE.Mesh(new THREE.BoxGeometry(19.6, 3.2, 0.50), curtainGlassMat);
  glassCrownT.position.set(0.4, 40.0, -11.35);
  wrap.add(glassShaft, glassCrownT);
  for (let mi = 0; mi <= 3; mi += 1) {
    pushBox(mullionGeos, 0.18, 25.7, 0.56, 0.4 - 4.4 + mi * (8.8 / 3), 25.4, -13.94);
  }
  for (let fy = 15.8; fy <= 36.2; fy += 3.4) {
    pushBox(mullionGeos, 8.9, 0.12, 0.52, 0.4, fy, -13.92);
  }
  for (let mi = 0; mi <= 7; mi += 1) {
    pushBox(mullionGeos, 0.18, 3.25, 0.58, 0.4 - 9.8 + mi * (19.6 / 7), 40.0, -11.40);
  }

  // 北立面 15 级花岗岩室外大台阶 + 暖粉褐花岗岩双巨柱无字大门廊（红檐下加实体支承壁柱）
  for (let si = 0; si < 15; si += 1) {
    const frac = (si + 1) / 15;
    const stH = 3.85 * frac;
    const stD = 7.4 - si * 0.46;
    const st = new THREE.Mesh(new THREE.BoxGeometry(17.2, stH, stD), rusticatedPlinthMat);
    st.position.set(0.4, stH * 0.5, -19.2 - stD * 0.5);
    st.receiveShadow = true;
    wrap.add(st);
  }
  for (const sx of [-8.8, 8.8]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.2, 7.6), rusticatedPlinthMat);
    cheek.position.set(0.4 + sx, 1.4, -22.9);
    cheek.rotation.x = 0.25;
    cheek.castShadow = true;
    wrap.add(cheek);
  }
  const podiumDeck = new THREE.Mesh(new THREE.BoxGeometry(19.6, 3.85, 5.4), rusticatedPlinthMat);
  podiumDeck.position.set(0.4, 1.925, -16.5);
  podiumDeck.receiveShadow = true;
  const porticoFascia = new THREE.Mesh(new THREE.BoxGeometry(16.4, 2.8, 5.2), porticoGraniteMat);
  porticoFascia.position.set(0.4, 10.6, -16.5);
  porticoFascia.castShadow = true;
  wrap.add(podiumDeck, porticoFascia);
  for (const px of [-6.4, 6.4]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.85, 6.2, 1.85), porticoGraniteMat);
    pier.position.set(0.4 + px, 6.95, -18.1);
    pier.castShadow = true;
    wrap.add(pier);
  }
  // 门廊两侧鲜红陡坡瓦檐饰板 + 下方支承侧墙墩柱（彻底杜绝悬空）
  for (const side of [-1, 1]) {
    const wingWall = new THREE.Mesh(new THREE.BoxGeometry(3.8, 6.0, 2.6), porticoGraniteMat);
    wingWall.position.set(0.4 + side * 9.8, 6.6, -15.4);
    const sideEave = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.95, 2.6), redTileMat);
    sideEave.position.set(0.4 + side * 9.8, 9.6, -16.6);
    sideEave.rotation.x = -0.45;
    sideEave.castShadow = true;
    wrap.add(wingWall, sideEave);
  }
  // 玻璃双开大门厅与铝框分梃（不再死黑空洞）
  pushBox(frameGeos, 10.6, 4.6, 0.35, 0.4, 6.1, -13.86);
  pushBox(slotGlassGeos, 10.0, 4.2, 0.22, 0.4, 6.0, -13.94);
  for (const mx of [-2.8, 0.4, 3.6]) pushBox(mullionGeos, 0.14, 4.3, 0.28, mx, 6.0, -13.98);

  // 主塔南立面（v = +14.45，对照 校园景观_荷花池_01.jpg & 官方2.5D底图：无青绿幕墙，通体暖象牙分格石材）
  for (const side of [-1, 1]) {
    const baseU = 0.4 + side * 5.2;
    for (let ri = 0; ri <= 4; ri += 1) {
      const ru = baseU + side * (ri * 2.15);
      const isOverHall = Math.abs(ru - 0.05) < 8.2;
      const yBot = isOverHall ? 14.0 : 5.4;
      const hRib = 34.8 - yBot;
      pushBox(ribGeos, 0.58, hRib, 0.62, ru, yBot + hRib * 0.5, 14.68);
    }
    for (let si = 0; si < 4; si += 1) {
      const wu = baseU + side * ((si + 0.5) * 2.15);
      const isOverHall = Math.abs(wu - 0.05) < 8.2;
      for (const fy of [7.1, 10.5, 13.9, 17.3, 20.7, 24.1, 27.5, 30.9, 34.3]) {
        if (isOverHall && fy < 15.0) continue;
        pushBox(slotGlassGeos, 1.56, 2.55, 0.16, wu, fy, 14.50);
      }
      if (!isOverHall) {
        pushBox(frameGeos, 1.62, 1.85, 0.20, wu, 3.3, 14.54);
        pushBox(slotGlassGeos, 1.42, 1.62, 0.18, wu, 3.3, 14.60);
      }
      pushBox(frameGeos, 1.66, 1.95, 0.16, wu, 36.4, 14.50);
      pushBox(slotGlassGeos, 1.48, 1.72, 0.12, wu, 36.4, 14.54);
    }
    for (const sy of [5.4, 8.8, 12.2, 15.6, 19.0, 22.4, 25.8, 29.2, 32.6]) {
      if (sy <= 13.5) {
        pushBox(ribGeos, 6.45, 0.62, 0.56, 0.4 + side * 10.6, sy, 14.65);
      } else {
        pushBox(ribGeos, 8.8, 0.62, 0.56, baseU + side * 4.3, sy, 14.65);
      }
    }
    for (let ci = 0; ci < 2; ci += 1) {
      const wu = 0.4 + side * (16.4 + ci * 3.15);
      pushBox(frameGeos, 1.78, 1.92, 0.16, wu, 3.3, 14.50);
      pushBox(slotGlassGeos, 1.56, 1.68, 0.12, wu, 3.3, 14.54);
      for (let fy = 7.0; fy <= 36.4; fy += 3.26) {
        pushBox(frameGeos, 1.78, 1.92, 0.16, wu, fy, 14.50);
        pushBox(slotGlassGeos, 1.56, 1.68, 0.12, wu, fy, 14.54);
      }
    }
    // 12F 南立面外翼方窗 + 13F 南立面竖长窗
    for (let ci = 0; ci < 2; ci += 1) {
      const wu = 0.4 + side * (12.8 + ci * 3.0);
      pushBox(frameGeos, 1.80, 2.05, 0.16, wu, 40.0, 11.90);
      pushBox(slotGlassGeos, 1.56, 1.80, 0.12, wu, 40.0, 11.94);
    }
    for (let ci = 0; ci < 3; ci += 1) {
      const wu = 0.4 + side * (6.2 + ci * 2.65);
      pushBox(frameGeos, 1.48, 2.65, 0.16, wu, 43.7, 9.20);
      pushBox(slotGlassGeos, 1.24, 2.40, 0.12, wu, 43.7, 9.24);
    }
  }
  // 主塔南中央轴线（4F–11F 3 跨米白肋槽窗带，无青绿幕墙）
  for (let ri = 0; ri <= 3; ri += 1) {
    pushBox(ribGeos, 0.52, 23.4, 0.58, -4.0 + ri * (8.8 / 3), 25.7, 14.66);
  }
  for (let si = 0; si < 3; si += 1) {
    const wu = -4.0 + (si + 0.5) * (8.8 / 3);
    for (const fy of [17.3, 20.7, 24.1, 27.5, 30.9, 34.3]) {
      pushBox(slotGlassGeos, 2.25, 2.55, 0.16, wu, fy, 14.50);
    }
    pushBox(slotGlassGeos, 2.25, 1.35, 0.16, wu, 37.0, 14.50);
  }
  for (const sy of [15.6, 19.0, 22.4, 25.8, 29.2, 32.6, 36.0]) {
    pushBox(ribGeos, 9.0, 0.56, 0.52, 0.4, sy, 14.64);
  }
  // 12F 南中央 5 跨框窗带 + 13F 南中央 5 道竖缝窗
  for (let si = 0; si < 5; si += 1) {
    const wu = -7.6 + (si + 0.5) * (16.0 / 5);
    pushBox(frameGeos, 2.65, 2.15, 0.18, wu, 40.0, 11.90);
    pushBox(slotGlassGeos, 2.38, 1.90, 0.12, wu, 40.0, 11.94);
    pushBox(mullionGeos, 0.10, 1.94, 0.16, wu, 40.0, 11.96);
  }
  for (let i = -2; i <= 2; i += 1) {
    pushBox(slotGlassGeos, 0.72, 2.65, 0.24, 0.4 + i * 1.65, 43.7, 9.20);
  }

  // 主塔东/西立面（u = +22.5 / -21.7，严格对照 005教学主楼_01.jpg 与 校园景观_荷花池_01.jpg 镜像对称）
  for (const outU of [-1, 1]) {
    const u13 = 0.4 + outU * 13.8;
    const u12 = 0.4 + outU * 18.4;
    const u11 = 0.4 + outU * 22.1;
    // 13F：5 道极窄竖条缝窗 + 南北角各 1 扇 2×2 田字方窗 + 屋顶泛光灯架
    for (let i = -2; i <= 2; i += 1) {
      pushBox(slotGlassGeos, 0.22, 2.35, 0.48, u13 + outU * 0.04, 43.7, 0.35 + i * 1.35);
    }
    for (const cv of [-6.2, 6.9]) {
      pushBox(frameGeos, 0.18, 2.48, 2.48, u13 + outU * 0.05, 43.7, cv);
      pushBox(slotGlassGeos, 0.12, 2.22, 2.22, u13 + outU * 0.09, 43.7, cv);
      pushBox(mullionGeos, 0.16, 2.26, 0.10, u13 + outU * 0.11, 43.7, cv);
      pushBox(mullionGeos, 0.16, 0.10, 2.26, u13 + outU * 0.11, 43.7, cv);
    }
    for (let li = 0; li < 6; li += 1) {
      pushBox(lampGeos, 0.24, 0.28, 0.22, u13, 45.72, -7.2 + li * 3.0);
    }
    // 12F：正中宽幅 4 格横条窗（高度对齐下层窗带，加横挺），两侧纯米白实墙
    pushBox(frameGeos, 0.22, 1.72, 6.95, u12 + outU * 0.06, 39.85, 0.35);
    pushBox(slotGlassGeos, 0.14, 1.50, 6.65, u12 + outU * 0.11, 39.85, 0.35);
    for (let mi = 1; mi <= 3; mi += 1) {
      pushBox(mullionGeos, 0.18, 1.54, 0.10, u12 + outU * 0.13, 39.85, -3.0 + mi * 1.67);
    }
    pushBox(mullionGeos, 0.18, 0.08, 6.68, u12 + outU * 0.13, 40.15, 0.35);
    // 11F–6F（露于 5F 连接翼之上）：中央深凹竖井 4 格横条窗 + 两侧单列小窗 + 外侧纯实墙
    for (const rv of [-3.15, 3.85]) {
      pushBox(ribGeos, 0.56, 19.4, 0.42, u11 + outU * 0.22, 28.5, rv);
    }
    for (const fy of [20.6, 23.8, 27.0, 30.2, 33.4, 36.4]) {
      pushBox(frameGeos, 0.20, 1.98, 6.72, u11 + outU * 0.05, fy, 0.35);
      pushBox(slotGlassGeos, 0.14, 1.76, 6.48, u11 + outU * 0.09, fy, 0.35);
      for (let mi = 1; mi <= 3; mi += 1) {
        pushBox(mullionGeos, 0.18, 1.80, 0.09, u11 + outU * 0.11, fy, -2.9 + mi * 1.62);
      }
      pushBox(mullionGeos, 0.18, 0.08, 6.50, u11 + outU * 0.11, fy + 0.35, 0.35);
      for (const sv of [-5.6, 6.3]) {
        pushBox(frameGeos, 0.18, 1.40, 1.64, u11 + outU * 0.05, fy, sv);
        pushBox(slotGlassGeos, 0.12, 1.18, 1.42, u11 + outU * 0.09, fy, sv);
        pushBox(mullionGeos, 0.16, 1.22, 0.08, u11 + outU * 0.11, fy, sv);
      }
    }
  }

  // 南侧二阶退台 3F→2F 阶梯报告厅/多功能厅（替换旧版错误 30m 裸盒，据 校园景观_荷花池_01.jpg & 2.5D 底图实测）
  addBox(0.05, 19.35, 16.1, 10.3, 1.65, 11.55); // 北段 3F (v: 14.2..24.5, top 13.2m)
  addBox(0.05, 28.95, 16.1, 8.9, 1.65, 7.75);   // 南段 2F (v: 24.5..33.4, top 9.4m)
  // 3F 平顶实砌米白女儿墙（0.8m）+ 退台 3F 上层南墙（v=24.5, y=9.4..13.2）6 窗分格与腰线
  for (const [pu, pv, pw, pd] of [
    [0.05, 14.42, 16.1, 0.44], [0.05, 24.28, 16.1, 0.44],
    [-7.78, 19.35, 0.44, 10.3], [7.88, 19.35, 0.44, 10.3],
  ]) pushBox(ribGeos, pw, 0.80, pd, pu, 13.60, pv);
  pushBox(ribGeos, 16.3, 0.42, 0.42, 0.05, 9.5, 24.56);
  for (let wi = 0; wi < 6; wi += 1) {
    const wu = -6.2 + wi * 2.5;
    pushBox(ribGeos, 0.42, 3.8, 0.46, wu - 1.25, 11.3, 24.58);
    pushBox(frameGeos, 1.78, 2.15, 0.18, wu, 11.25, 24.54);
    pushBox(slotGlassGeos, 1.55, 1.92, 0.12, wu, 11.25, 24.58);
    pushBox(mullionGeos, 0.08, 1.94, 0.16, wu, 11.25, 24.62);
  }
  pushBox(ribGeos, 0.42, 3.8, 0.46, 7.55, 11.3, 24.58);
  // 2F 平顶实砌米白女儿墙（0.7m）
  for (const [pu, pv, pw, pd] of [
    [0.05, 33.18, 16.1, 0.44],
    [-7.78, 28.95, 0.44, 8.9], [7.88, 28.95, 0.44, 8.9],
  ]) pushBox(ribGeos, pw, 0.70, pd, pu, 9.75, pv);
  // 与主塔交接处对称鲜红坡檐侧门厅
  for (const side of [-1, 1]) {
    const jx = 0.05 + side * 8.95;
    const jBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.0, 4.2), creamTrimMat);
    jBox.position.set(jx, 3.2, 16.8);
    jBox.castShadow = true;
    const jRoof = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.65, 4.4), redTileMat);
    jRoof.position.set(jx + side * 0.42, 5.32, 16.8);
    jRoof.rotation.z = -side * 0.42;
    jRoof.castShadow = true;
    pushBox(frameGeos, 0.22, 2.75, 2.6, jx + side * 1.32, 2.75, 16.8);
    pushBox(slotGlassGeos, 0.16, 2.50, 2.32, jx + side * 1.36, 2.75, 16.8);
    wrap.add(jBox, jRoof);
  }
  // 报告厅东/西侧墙 5 跨壁柱与分阶窗阵（北段 3 跨 3F，南段 2 跨 2F）
  for (const side of [-1, 1]) {
    const su = 0.05 + side * 8.05;
    for (const [pv, pTop] of [[14.8, 13.2], [18.0, 13.2], [21.2, 13.2], [24.4, 13.2], [28.7, 9.4], [32.9, 9.4]]) {
      pushBox(ribGeos, 0.48, pTop - 1.65, 0.56, su + side * 0.18, (pTop + 1.65) * 0.5, pv);
    }
    pushBox(ribGeos, 0.44, 0.42, 19.2, su + side * 0.14, 5.3, 23.8);
    pushBox(ribGeos, 0.44, 0.42, 10.6, su + side * 0.14, 9.3, 19.35);
    for (const bv of [16.4, 19.6, 22.8]) {
      pushBox(frameGeos, 0.18, 2.25, 2.35, su + side * 0.05, 7.25, bv);
      pushBox(slotGlassGeos, 0.12, 2.02, 2.12, su + side * 0.09, 7.25, bv);
      pushBox(frameGeos, 0.18, 2.25, 2.35, su + side * 0.05, 11.2, bv);
      pushBox(slotGlassGeos, 0.12, 2.02, 2.12, su + side * 0.09, 11.2, bv);
    }
    for (const bv of [26.55, 30.8]) {
      pushBox(frameGeos, 0.18, 1.85, 2.6, su + side * 0.05, 3.3, bv);
      pushBox(slotGlassGeos, 0.12, 1.62, 2.35, su + side * 0.09, 3.3, bv);
      pushBox(frameGeos, 0.18, 2.25, 2.8, su + side * 0.05, 7.25, bv);
      pushBox(slotGlassGeos, 0.12, 2.02, 2.55, su + side * 0.09, 7.25, bv);
    }
  }
  // 报告厅南端墙（v = +33.4）：1F 居中双开玻璃门 + 3 级花岗岩台阶 + 两侧 2 窗；2F 6 窗韵律带
  pushBox(frameGeos, 4.9, 3.05, 0.24, 0.05, 3.15, 33.46);
  pushBox(slotGlassGeos, 4.5, 2.75, 0.16, 0.05, 3.12, 33.52);
  pushBox(mullionGeos, 0.12, 2.78, 0.20, 0.05, 3.12, 33.56);
  for (let si = 0; si < 3; si += 1) {
    const sh = 1.65 * (1 - si / 3);
    const st = new THREE.Mesh(new THREE.BoxGeometry(5.6, sh, 0.56), rusticatedPlinthMat);
    st.position.set(0.05, sh * 0.5, 33.75 + si * 0.52);
    st.receiveShadow = true;
    wrap.add(st);
  }
  for (const wu of [-6.0, -3.9, 4.0, 6.1]) {
    pushBox(frameGeos, 1.55, 1.85, 0.18, wu, 3.3, 33.46);
    pushBox(slotGlassGeos, 1.35, 1.62, 0.12, wu, 3.3, 33.52);
  }
  for (let wi = 0; wi < 6; wi += 1) {
    const wu = -6.2 + wi * 2.5;
    pushBox(ribGeos, 0.42, 4.2, 0.46, wu - 1.25, 7.25, 33.54);
    pushBox(frameGeos, 1.78, 2.25, 0.18, wu, 7.25, 33.46);
    pushBox(slotGlassGeos, 1.55, 2.02, 0.12, wu, 7.25, 33.52);
    pushBox(mullionGeos, 0.08, 2.04, 0.16, wu, 7.25, 33.56);
  }
  pushBox(ribGeos, 0.42, 4.2, 0.46, 7.55, 7.25, 33.54);

  // ② 东西对称 5F 连接翼（北 v=-26.3，南对齐 GIS v=+18.8，南北双面 10 槽 11 肋 + 实位红顶门厅）
  const innerSpecs = [
    { u: -31.8, v: -3.75, w: 20.6, d: 45.1, porchU: -38.5, sPorchU: -29.15, sPorchD: 3.4, innerU: -21.5, outX: 1 },
    { u: 33.4, v: -3.75, w: 22.2, d: 45.1, porchU: 40.9, sPorchU: 29.0, sPorchD: 3.0, innerU: 22.3, outX: -1 },
  ];
  for (const is of innerSpecs) {
    addBox(is.u, is.v, is.w, is.d, 1.65, 17.15);
    const northV = is.v - is.d * 0.5;
    const southV = is.v + is.d * 0.5;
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
      if (Math.abs(wu - is.sPorchU) > 3.6) {
        pushBox(frameGeos, step - 0.52, 1.95, 0.22, wu, 3.3, southV + 0.14);
        pushBox(slotGlassGeos, step - 0.68, 1.72, 0.20, wu, 3.3, southV + 0.20);
      }
    }
    for (const sy of [5.4, 8.8, 12.2, 15.6]) {
      pushBox(ribGeos, spanW + 0.4, 0.62, 0.50, is.u, sy, northV - 0.22);
      pushBox(ribGeos, spanW + 0.4, 0.62, 0.50, is.u, sy, southV + 0.22);
    }
    // 北/南内端外露山墙双列/单列 5 层侧窗
    const endU = is.u + (is.u < 0 ? is.w * 0.5 : -is.w * 0.5);
    const outX = is.u < 0 ? 1 : -1;
    for (const fz of [-23.5, -19.2, 16.5]) {
      for (const fy of [3.3, 7.1, 10.5, 13.9, 17.0]) {
        pushBox(frameGeos, 0.20, 1.72, 1.65, endU + outX * 0.10, fy, fz);
        pushBox(slotGlassGeos, 0.18, 1.50, 1.45, endU + outX * 0.16, fy, fz);
      }
    }
    // 北侧红顶侧门厅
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
    // 南侧 GIS 实位红顶门厅（对照官方 2.5D 底图与 48 顶点轮廓凸包）
    const spBox = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.2, is.sPorchD), creamTrimMat);
    spBox.position.set(is.sPorchU, 3.2, southV + is.sPorchD * 0.5);
    spBox.castShadow = true;
    const spRoof = new THREE.Mesh(new THREE.BoxGeometry(7.4, 1.05, 2.5), redTileMat);
    spRoof.position.set(is.sPorchU, 5.45, southV + is.sPorchD - 0.55);
    spRoof.rotation.x = 0.42;
    spRoof.castShadow = true;
    pushBox(frameGeos, 4.8, 3.0, 0.24, is.sPorchU, 2.7, southV + is.sPorchD + 0.02);
    pushBox(slotGlassGeos, 4.3, 2.7, 0.18, is.sPorchU, 2.7, southV + is.sPorchD + 0.10);
    pushBox(mullionGeos, 0.12, 2.75, 0.24, is.sPorchU, 2.7, southV + is.sPorchD + 0.14);
    for (let si = 0; si < 3; si += 1) {
      const sh = 1.65 * (1 - si / 3);
      const st = new THREE.Mesh(new THREE.BoxGeometry(5.8, sh, 0.52), rusticatedPlinthMat);
      st.position.set(is.sPorchU, sh * 0.5, southV + is.sPorchD + 0.36 + si * 0.48);
      st.receiveShadow = true;
      wrap.add(st);
    }
    wrap.add(spBox, spRoof);
  }

  // ③ 四座独立 6F 端角塔楼（全向立面：NW/NE 北面 + SW/SE 南面镜像 + 全部东/西端面分段窗阵 + 1F 夹墩红檐门厅）
  const cornerTowers = [
    { u: -50.8, v: -18.3, w: 17.4, d: 15.6, side: -1, isNorth: true },
    { u: -49.1, v: 15.0, w: 14.2, d: 16.0, side: -1, isNorth: false },
    { u: 52.6, v: -19.5, w: 16.2, d: 15.2, side: 1, isNorth: true },
    { u: 52.0, v: 14.1, w: 15.0, d: 16.4, side: 1, isNorth: false },
  ];
  for (const ct of cornerTowers) {
    addBox(ct.u, ct.v, ct.w, ct.d, 1.65, 21.85);
    // 6F 角塔四周 0.85m 米白女儿墙 + 泛光灯架 + 鲜红截顶四坡屋顶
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
    const tRoof = createHipRoof(ct.w - 1.5, ct.d - 1.5, 2.2, redTileMat);
    tRoof.position.set(ct.u, 23.58, ct.v);
    wrap.add(tRoof);

    // 北面（NW/NE）或南面（SW/SE）镜像立面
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
    // 角塔朝向 3F 报告厅的内侧高墙（4F–6F 露出屋面之上，补齐 3 列采光窗避免大面积空白）
    const innerZ = -outZ;
    const fzIn = ct.v + innerZ * (ct.d * 0.5);
    for (let ci = 0; ci < 3; ci += 1) {
      const wu = ct.u + ct.side * (ct.w * 0.10 + ci * 2.15);
      for (const fy of [15.6, 18.2, 20.8]) {
        pushBox(frameGeos, 1.55, 1.68, 0.18, wu, fy, fzIn + innerZ * 0.08);
        pushBox(slotGlassGeos, 1.32, 1.46, 0.12, wu, fy, fzIn + innerZ * 0.12);
        pushBox(mullionGeos, 0.07, 1.48, 0.16, wu, fy, fzIn + innerZ * 0.15);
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
      // SW/SE 南向内侧退台窄侧面 5 层单窗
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

    // 全部四座 6F 角塔东/西外端面（对照 005教学主楼_01.jpg & 005教学主楼_02.jpg）
    const outU = ct.side;
    const uFace = ct.u + outU * (ct.w * 0.5);
    const vOutSign = ct.isNorth ? -1 : 1;
    const vOutC = ct.v + vOutSign * (ct.d * 0.25);
    const vInC = ct.v - vOutSign * (ct.d * 0.25);
    // 外半段：6F 四窗，5F–2F 居中双联窗，1F 加高双联窗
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
    // 内半段：NW/NE 6F–2F 每层 4 窗；SW/SE 6F 4 窗、5F–2F 双联窗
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
    // 1F 夹墩鲜红陡坡瓦檐端角大门厅（NW/SW/NE/SE 四处全对齐实景 005_01 / 005_02）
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

  // ④ 东西对称 3F 报告厅翼（端面 4 柱 3 跨柱廊 + 2F/3F 4+4+4 十二竖窗 + 二阶红顶 + 南北外角青绿玻璃竖带）
  const audSpecs = [
    { u: -58.1, v: -2.25, w: 28.6, d: 16.5, side: -1, endU: -72.4 },
    { u: 59.3, v: -3.1, w: 29.2, d: 17.6, side: 1, endU: 73.9 },
  ];
  for (const aud of audSpecs) {
    addBox(aud.u, aud.v, aud.w, aud.d, 4.6, 9.0);
    // 1F 柱廊加深退进至 2.4m，强化柱后阴影廊道
    addBox(aud.u - aud.side * 1.2, aud.v, aud.w - 2.4, aud.d - 0.8, 1.65, 2.95);
    const colSpan = aud.d - 1.1;
    for (let ci = 0; ci < 4; ci += 1) {
      const cv = aud.v - colSpan * 0.5 + (ci / 3) * colSpan;
      pushBox(ribGeos, 0.85, 4.6, 0.85, aud.endU - aud.side * 0.45, 2.3, cv);
    }
    // 1F 柱廊内凹墙 3 跨 × 2 组带十字分梃宽窗
    for (let bi = 0; bi < 3; bi += 1) {
      const bv = aud.v - colSpan * 0.5 + (bi + 0.5) * (colSpan / 3);
      for (const dv of [-1.05, 1.05]) {
        pushBox(frameGeos, 0.18, 2.2, 1.85, aud.endU - aud.side * 2.42, 3.1, bv + dv);
        pushBox(slotGlassGeos, 0.12, 1.98, 1.65, aud.endU - aud.side * 2.46, 3.1, bv + dv);
        pushBox(mullionGeos, 0.16, 2.00, 0.08, aud.endU - aud.side * 2.49, 3.1, bv + dv);
        pushBox(mullionGeos, 0.16, 0.08, 1.68, aud.endU - aud.side * 2.49, 3.45, bv + dv);
      }
    }
    // 2F & 3F 端面严格对齐柱廊的 4+4+4 十二竖长窗（零青绿玻璃）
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
    // 高耸米白实砌女儿墙（13.5..14.8m）遮蔽红坡底脚 + 顶沿 9 盏泛光灯架
    for (const [pu, pv, pw, pd] of [
      [aud.u, aud.v - aud.d * 0.5 + 0.22, aud.w, 0.44],
      [aud.u, aud.v + aud.d * 0.5 - 0.22, aud.w, 0.44],
      [aud.u - aud.w * 0.5 + 0.22, aud.v, 0.44, aud.d],
      [aud.u + aud.w * 0.5 - 0.22, aud.v, 0.44, aud.d],
    ]) {
      pushBox(ribGeos, pw, 1.30, pd, pu, 14.15, pv);
    }
    for (let li = 0; li < 9; li += 1) {
      pushBox(lampGeos, 0.20, 0.24, 0.22, aud.endU, 14.92, aud.v - aud.d * 0.44 + (li / 8) * (aud.d * 0.88));
    }
    // 内收二阶红顶 + 米白采光高窗罩盒（对照 005教学主楼_02.jpg）
    const audRoof1 = createHipRoof(aud.w - 2.2, aud.d - 2.2, 1.8, redTileMat);
    audRoof1.position.set(aud.u, 14.0, aud.v);
    wrap.add(audRoof1);
    addBox(aud.u, aud.v, aud.w - 5.2, aud.d - 5.2, 15.1, 1.3, creamTrimMat);
    const audRoof2 = createHipRoof(aud.w - 5.0, aud.d - 5.0, 0.9, redTileMat);
    audRoof2.position.set(aud.u, 16.4, aud.v);
    wrap.add(audRoof2);
    // 4 处青绿玻璃楼梯间竖带内退至距端角 2.35m，杜绝端面青边渗漏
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
  addMerged(wrap, lampGeos, darkLampMat);

  return { bodyMesh: mainTower, highlightMeshes, extraWallMats: [darkWinGlassMat] };
}

// 2) 荷花池 002逸夫图书馆（Round 2 精修：平滑米砂/玫瑰褐石材零波点零叠影 + 缩紧凑镂空冠架 + 矮平五红顶 + 东附楼护栏与菱形窗）
export function buildHehuachiYifuLibrary(bGroup, ring, mats, darkPortalMat, roofPbr, stoneBump) {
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
  const flatRoofDarkMat = getCachedSolidMat('#686c70', 0.88);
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

  // 五座低平紧凑鲜红四坡亭（带横向高窗座鼓）+ 居中按实景缩小 ~55% 的米白镂空门框冠架
  const corners = [
    [-49.5, -23.5], [-49.5, 22.8], [-3.5, -23.5], [-3.5, 22.8],
  ];
  for (const [cu, cv] of corners) {
    addBox(cu, cv, 14.5, 13.5, 19.2, 1.8, creamTrimMat);
    pushBox(winGeos, 14.62, 0.72, 10.6, cu, 20.1, cv);
    pushBox(winGeos, 11.2, 0.72, 13.62, cu, 20.1, cv);
    for (let mi = -2; mi <= 2; mi += 1) {
      pushBox(finGeos, 14.70, 0.80, 0.22, cu, 20.1, cv + mi * 2.1);
      pushBox(finGeos, 0.22, 0.80, 13.70, cu + mi * 2.2, 20.1, cv);
    }
    const cr = createHipRoof(14.8, 13.8, 2.1, redTileMat);
    cr.position.set(cu, 21.0, cv);
    wrap.add(cr);
  }
  addBox(-42.0, -0.5, 18.0, 22.0, 19.2, 2.1, creamTrimMat);
  pushBox(winGeos, 18.14, 0.80, 17.5, -42.0, 20.25, -0.5);
  for (let mi = -3; mi <= 3; mi += 1) {
    pushBox(finGeos, 18.22, 0.88, 0.24, -42.0, 20.25, -0.5 + mi * 2.4);
  }
  const centralRoof = createHipRoof(18.4, 22.4, 2.5, redTileMat);
  centralRoof.position.set(-42.0, 21.3, -0.5);
  wrap.add(centralRoof);
  // 紧凑暖米色门框冠架（宽 7.8m × 高 2.3m，稳固坐于屋脊正中）
  pushBox(finGeos, 1.15, 0.90, 7.8, -42.0, 24.85, -0.5);
  for (const cz of [-3.3, 2.3]) {
    pushBox(finGeos, 1.05, 2.3, 1.05, -42.0, 23.45, cz);
  }
  for (const [hu, hv] of [[-26.5, -23.6], [-26.5, 22.5], [-3.5, -4.0], [-3.5, 5.5]]) {
    pushBox(hvacGeos, 3.6, 1.2, 2.4, hu, 19.8, hv);
  }

  // 西立面主入口：双通高玫瑰褐圆柱 + 5F 明亮青绿高窗 + 陡坡鲜红双披檐夹暖陶红金字“逸夫图书馆”牌匾
  for (const cz of [-7.2, 7.2]) {
    const colBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.9, 16), darkBaseMat);
    colBase.position.set(-56.6, 1.35, cz);
    const giantCol = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 11.2, 20), roseGraniteMat);
    giantCol.position.set(-56.6, 7.3, cz);
    giantCol.castShadow = true;
    const colCap = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.72, 0.65, 16), darkBaseMat);
    colCap.position.set(-56.6, 12.95, cz);
    wrap.add(colBase, giantCol, colCap);
  }
  // 天桥 5F 连续青绿高窗带（前推至 -58.36 防叠影）
  pushBox(glassGeos, 0.22, 2.0, 30.0, -58.36, 17.4, -0.4);
  for (let mz = -14.8; mz <= 14.0; mz += 1.9) {
    pushBox(finGeos, 0.30, 2.1, 0.14, -58.40, 17.4, mz);
  }
  // 4F 左右陡坡鲜红瓦披檐（以 v=0.0 严格对称，左右各留 0.6m 边距绝不压字！）
  for (const side of [-1, 1]) {
    const eave = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.32, 9.2), redTileMat);
    eave.position.set(-58.72, 14.3, side * 10.9);
    eave.rotation.z = 0.92;
    eave.castShadow = true;
    wrap.add(eave);
  }
  const yifuSign = createSignMesh('逸 夫 图 书 馆', 'yifu_terracotta_gold', 11.4, 2.5, { transparent: false });
  yifuSign.rotation.y = -Math.PI / 2;
  yifuSign.position.set(-58.42, 14.3, 0.0);
  wrap.add(yifuSign);

  // 中庭深凹内墙：缩窄明亮青绿幕墙 + 两侧窗格 + 垂直侧壁窗 + 降低门斗防止顶面穿出坡瓦
  const innerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, 10.6, 18.0), tealGlassMat);
  innerGlass.position.set(-51.55, 7.4, 0.0);
  for (const sSide of [-1, 1]) {
    pushBox(winGeos, 0.24, 9.6, 4.2, -51.56, 7.4, sSide * 12.2);
    // 门廊垂直内侧壁（精确贴合北内墙 v=-15.42 与南内墙 v=+14.72！）
    const wallV = sSide < 0 ? -15.42 : 14.72;
    for (const uu of [-56.4, -53.6]) {
      for (const yy of [3.2, 6.8, 10.2]) {
        pushBox(winGeos, 1.8, 2.2, 0.24, uu, yy, wallV);
      }
    }
  }
  // 内庭院四面内墙成排采光窗（消除纯白素墙）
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
  const vestBody = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 9.2), roseGraniteMat);
  vestBody.position.set(-53.5, 2.5, 0.0);
  const vestRoof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.36, 9.8), redTileMat);
  vestRoof.position.set(-55.2, 4.92, 0.0);
  vestRoof.rotation.z = 0.44;
  vestRoof.castShadow = true;
  pushBox(winGeos, 0.32, 2.8, 6.2, -55.66, 2.3, 0.0);
  wrap.add(innerGlass, vestBody, vestRoof);
  for (let si = 0; si < 7; si += 1) {
    const sh = 0.90 * (1 - si / 7);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.76, sh, 23.0), plazaApronMat);
    st.position.set(-56.5 - si * 0.74, sh * 0.5, -0.4);
    st.receiveShadow = true;
    wrap.add(st);
  }

  // NW & SW 端翼正西立面：玫瑰褐镶板 + 双侧窄青绿条 + 3F 连续横青绿玻带 + 下移 1.3m 的中式菱形白花格窗 + 陡坡鲜红披檐
  for (const side of [-1, 1]) {
    const vz = side * 23.5;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 12.6, 9.6), roseGraniteMat);
    panel.position.set(-58.28, 7.2, vz);
    wrap.add(panel);
    for (const sOff of [-5.7, 5.7]) {
      pushBox(glassGeos, 0.28, 14.4, 1.5, -58.28, 8.6, vz + sOff);
    }
    // 翼楼 3F 连续横向青绿玻带
    pushBox(glassGeos, 0.26, 2.2, 13.8, -58.36, 17.4, vz);
    // 4F 方形中式白色几何菱格镂空花窗（下移至 y=11.2m，使用真实高清花格纹理！）
    const latticeMat = new THREE.MeshStandardMaterial({ map: getChineseLatticeTexture(), roughness: 0.42, metalness: 0.14 });
    const latPanel = new THREE.Mesh(new THREE.PlaneGeometry(3.85, 3.85), latticeMat);
    latPanel.rotation.y = -Math.PI / 2;
    latPanel.position.set(-58.43, 11.2, vz);
    wrap.add(latPanel);
    for (const lo of [-1.96, 1.96]) {
      pushBox(latticeGeos, 0.32, 4.16, 0.24, -58.32, 11.2, vz + lo);
      pushBox(latticeGeos, 0.32, 0.24, 4.16, -58.32, 11.2 + lo, vz);
    }
    // 陡坡鲜红瓦披檐（≈53°，严格收于端翼宽内）
    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.32, 5.8), redTileMat);
    hood.position.set(-58.82, 14.3, vz);
    hood.rotation.z = 0.92;
    hood.castShadow = true;
    wrap.add(hood);
    // NW 1F 小侧门与迷你红坡雨棚：内移至内侧竖玻带旁 v=-16.8
    if (side === -1) {
      const miniHood = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.36, 3.4), redTileMat);
      miniHood.position.set(-58.85, 3.9, -16.8);
      miniHood.rotation.z = 0.72;
      pushBox(winGeos, 0.32, 2.8, 2.4, -58.32, 2.3, -16.8);
      wrap.add(miniHood);
    }
  }

  // 西主馆北立面（v = -31.67，对照 006北门传达室（左右）_01.jpg：13 跨 5F 齐平带窗 + 26 槽竖肋 + 26 个 1F 方窗 + 实墙角墩）
  addRibbedFacadeX(-50.8, -2.0, -31.7, -1, 13, { isCantilever: false, v5F: -31.7 });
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

  // 密集银白竖栏杆：仅设于抬高 19.8m 的 SE/NE 角与东翼女儿墙顶沿！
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
  const trimWhiteMat = getCachedSolidMat('#eceee9', 0.68, 0.04);
  const amberGraniteMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#a67c5a'),
    bumpMap: stoneBump,
    bumpScale: 0.05,
    roughness: 0.65,
    metalness: 0.08,
  }), 2.4, 0.72);
  const darkBaseMat = getCachedSolidMat('#6b6d6c', 0.88, 0.04);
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
  const trimWhiteMat = getCachedSolidMat('#eceae2', 0.70, 0.04);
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
  const crimsonFrameMat = getCachedSolidMat('#9a2a28', 0.45, 0.2);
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
  const concreteBleacherMat = getCachedSolidMat('#cfd3d4', 0.86, 0.04);
  const railMat = getCachedSolidMat('#dfe3e6', 0.5, 0.4);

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
  const grayBandMat = getCachedSolidMat('#aeb5bc', 0.74, 0.04);
  const redStepMat = getCachedSolidMat('#94483c', 0.84, 0.04);
  const redCrownMat = getCachedSolidMat('#a04b3e', 0.78, 0.04);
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
  const steelMat = getCachedSolidMat('#d8dfe6', 0.34, 0.72);
  const curtainRedMat = getCachedSolidMat('#b5282b', 0.76, 0.04);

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
