// 扬子津校区补全精雕模块（对照官方电子地图实景图与补充实拍 68 张视觉审计定稿）
// 所有重复竖肋、阳台板、栏杆、格栅与桁架杆件均经 pushBox + addMerged 合批，严控 DrawCall
// 凡未在实景中直接量测的背面与局部尺寸均以“估算”标明
import * as THREE from 'three';
import {
  addMerged,
  applyGroundContactAO,
  createExtrudedPart,
  createHipRoof,
  createPerimeterBand,
  createSignMesh,
  findWallEdgeFacing,
  getCachedSnowRoofMat,
  getCachedSolidMat,
  getCachedTileRoofMat,
  pushBox,
} from './hero-helpers.js';
import { getCurtainWallTexture, getFacadeTextures } from './textures.js';

// 基于 modern_cream 中性浅底贴图生成真色立面材质（避免 brick_modern 红砖底图乘以浅灰 tint 变成暗褐黑块）
function makeCleanWallMat(baseWallMat, tintHex, { cellWidth = 2.3, coolRatio = 0.34 } = {}) {
  const cleanFac = getFacadeTextures('modern_cream');
  return applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: cleanFac.map,
    emissive: new THREE.Color('#fff0d2'),
    emissiveMap: cleanFac.emissiveMap,
    emissiveIntensity: baseWallMat.emissiveIntensity,
    roughnessMap: cleanFac.roughnessMap,
    roughness: 1.0,
    normalMap: cleanFac.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    color: tintHex,
    metalness: 0.06,
    envMapIntensity: 1.4,
  }), 2.6, 0.66, { interiorMapping: true, cellWidth, coolRatio });
}

function makeBrightGlassMat(tint = '#4a7284') {
  return new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture(tint),
    emissive: '#1e3642',
    emissiveIntensity: 0.22,
    roughness: 0.20,
    metalness: 0.36,
    envMapIntensity: 1.75,
  });
}

function signedArea(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    s += x1 * z2 - x2 * z1;
  }
  return s * 0.5;
}

function worldToLocalUV(ring, obb) {
  const cosA = Math.cos(obb.angle);
  const sinA = Math.sin(obb.angle);
  return ring.map(([wx, wz]) => {
    const dx = wx - obb.cx;
    const dz = wz - obb.cz;
    return [dx * cosA + dz * sinA, -dx * sinA + dz * cosA];
  });
}

function pointInPoly2D(u, v, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [ui, vi] = pts[i];
    const [uj, vj] = pts[j];
    if ((vi > v) !== (vj > v) && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) {
      inside = !inside;
    }
  }
  return inside;
}

// 通用弧形桶状拱顶（长轴沿局部 X，两侧月牙山花朝 ±X；capStart/capEnd 控制折翼内端省略白山花避免穿插露白楔；尺寸估算）
function createBarrelVaultRoof(length, width, archH, roofMat, gableMat, ventMat, ringTrimMat, { ventRadius = 0.85, addVents = true, capStart = true, capEnd = true } = {}) {
  const grp = new THREE.Group();
  const hw = (width + 0.6) * 0.5;
  const hl = length + 0.4;
  const segs = 16;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const theta = Math.PI * (1 - t); // PI -> 0
    shape.lineTo(Math.cos(theta) * hw, Math.sin(theta) * archH);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: hl, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -hl * 0.5);
  geo.rotateY(Math.PI * 0.5); // 挤出长度对齐局部 X，月牙山花位于 ±hl/2 朝 ±X
  const mesh = new THREE.Mesh(geo, [capStart && capEnd ? gableMat : roofMat, roofMat]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  grp.add(mesh);

  // 若仅一端外露白山花（如 024/027 折翼），单独补外露端薄月牙山花避免内端白楔穿出灰屋顶
  if (capStart !== capEnd) {
    const capGeo = new THREE.ShapeGeometry(shape, 1);
    const sideSign = capEnd ? 1 : -1;
    capGeo.rotateY(capEnd ? Math.PI * 0.5 : -Math.PI * 0.5);
    const capMesh = new THREE.Mesh(capGeo, gableMat);
    capMesh.position.x = sideSign * (hl * 0.5 + 0.03);
    grp.add(capMesh);
  }

  // 檐口横向白挑沿（沿 ±Z 两侧长檐）
  const eaveGeos = [];
  for (const side of [-1, 1]) {
    pushBox(eaveGeos, hl + 0.25, 0.34, 0.55, 0, 0.08, side * (hw + 0.05));
  }
  addMerged(grp, eaveGeos, ringTrimMat, { castShadow: false });

  if (addVents) {
    const ventSides = [];
    if (capStart) ventSides.push(-1);
    if (capEnd) ventSides.push(1);
    for (const side of ventSides) {
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(ventRadius, ventRadius, 0.16, 16), ventMat);
      vent.rotation.z = Math.PI * 0.5;
      vent.position.set(side * (hl * 0.5 + 0.08), archH * 0.44, 0);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(ventRadius + 0.06, 0.08, 6, 18), ringTrimMat);
      trim.rotation.y = Math.PI * 0.5;
      trim.position.set(side * (hl * 0.5 + 0.14), archH * 0.44, 0);
      grp.add(vent, trim);
    }
  }
  return grp;
}

// 1) 029浴室、开水房（4F 砖红白墙双翼正交桶状拱顶综合服务楼，含三层叠置白阳台、圆气窗、029 与快递牌）
export function buildYangzijinBathhouse029(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 14.4; // 估算：4 层服务楼高 14.4m（每层 3.6m）
  const brickWall = makeCleanWallMat(mats.wallMat, '#9c433a', { cellWidth: 2.3, coolRatio: 0.26 });
  const offWhiteMat = getCachedSolidMat('#e0dfd8', 0.76);
  const plinthWhiteMat = getCachedSolidMat('#d6d5ce', 0.80);
  const vaultRoofMat = getCachedSnowRoofMat('#6c7074', 0.76, 0.16);
  const ventMat = getCachedSolidMat('#9ea2a4', 0.65, 0.28);
  const railMat = getCachedSolidMat('#c0c5ca', 0.36, 0.60);

  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: brickWall, plinthMat: plinthWhiteMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 1F 浅灰白柱廊底座 + 4F 通长浅灰白高窗廊带（微降 0.18m 并加厚防与桶拱底缘 Z-fighting 露黑缝）
  bGroup.add(createPerimeterBand(ring, 0.72, 2.95, 0.22, plinthWhiteMat));
  bGroup.add(createPerimeterBand(ring, 10.95, 3.25, 0.26, getCachedSolidMat('#dcdcd5', 0.76)));
  bGroup.add(createPerimeterBand(ring, H - 0.28, 0.48, 0.58, offWhiteMat));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 动态测量 L 形双翼（主横翼 + 南向伸翼）局部 UV 范围
  const localPts = worldToLocalUV(ring, obb);
  const uMin = Math.min(...localPts.map((p) => p[0]));
  const uMax = Math.max(...localPts.map((p) => p[0]));
  const vMin = Math.min(...localPts.map((p) => p[1]));
  const vMax = Math.max(...localPts.map((p) => p[1]));
  const uMid = (uMin + uMax) * 0.5;
  const vMid = (vMin + vMax) * 0.5;

  // 判定主横翼是在 vMin 侧还是 vMax 侧，伸翼在 uMin 侧还是 uMax 侧
  const mainAtVMin = pointInPoly2D(uMid, vMin + 6, localPts);
  const spurAtUMin = pointInPoly2D(uMin + 6, mainAtVMin ? vMax - 6 : vMin + 6, localPts);
  const mainV0 = mainAtVMin ? vMin : vMax - 16.4;
  const mainV1 = mainAtVMin ? vMin + 16.4 : vMax;
  const mainLen = uMax - uMin - 0.4;
  const mainWid = 16.2;
  const mainCz = (mainV0 + mainV1) * 0.5;

  const vaultMain = createBarrelVaultRoof(mainLen, mainWid, 2.7, vaultRoofMat, offWhiteMat, ventMat, offWhiteMat, { ventRadius: 0.92, capStart: !spurAtUMin, capEnd: spurAtUMin });
  vaultMain.position.set((uMin + uMax) * 0.5, H - 0.16, mainCz);
  wrap.add(vaultMain);

  const spurU0 = spurAtUMin ? uMin : uMax - 15.8;
  const spurU1 = spurAtUMin ? uMin + 15.8 : uMax;
  const spurCx = (spurU0 + spurU1) * 0.5;
  const spurLen = vMax - vMin - 0.4;
  const vaultSpur = createBarrelVaultRoof(spurLen, 15.6, 2.6, vaultRoofMat, offWhiteMat, ventMat, offWhiteMat, { ventRadius: 0.85, capStart: mainAtVMin ? false : true, capEnd: mainAtVMin ? true : false });
  vaultSpur.rotation.y = Math.PI * 0.5;
  vaultSpur.position.set(spurCx, H - 0.18, (vMin + vMax) * 0.5);
  wrap.add(vaultSpur);

  // 端山墙中央浅米白凹框 + 2F/3F/4F 三层叠置悬挑白混凝土阳台 + 横管栏杆 + 4F 顶平挑雨棚
  const addGableBalconies = (gx, gz, rotY, frameW = 7.4) => {
    const gg = new THREE.Group();
    gg.position.set(gx, 0, gz);
    gg.rotation.y = rotY;
    const whiteGeos = [];
    const railGeos = [];
    // 1F–3F 米白竖向凹框背景
    pushBox(whiteGeos, frameW, 13.6, 0.24, 0, 7.2, 0.12);
    for (const by of [4.0, 7.45, 10.9]) {
      pushBox(whiteGeos, frameW - 0.8, 0.24, 1.35, 0, by, 0.72);
      pushBox(railGeos, frameW - 0.9, 0.08, 0.08, 0, by + 0.92, 1.32);
      pushBox(railGeos, frameW - 0.9, 0.07, 0.07, 0, by + 0.52, 1.32);
      for (let rx = -2.8; rx <= 2.8; rx += 1.4) {
        pushBox(railGeos, 0.07, 0.92, 0.07, rx, by + 0.46, 1.32);
      }
      const door = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, 0.22), darkPortalMat);
      door.position.set(0, by + 1.25, 0.26);
      gg.add(door);
    }
    pushBox(whiteGeos, frameW - 0.2, 0.34, 1.75, 0, 13.9, 0.88);
    addMerged(gg, whiteGeos, offWhiteMat);
    addMerged(gg, railGeos, railMat, { castShadow: false });
    wrap.add(gg);
  };

  // 主横翼无伸翼端山墙 + 伸翼远端山墙
  const eastX = spurAtUMin ? uMax : uMin;
  addGableBalconies(eastX, mainCz, spurAtUMin ? Math.PI * 0.5 : -Math.PI * 0.5, 7.6);
  const spurEndZ = mainAtVMin ? vMax : vMin;
  addGableBalconies(spurCx, spurEndZ, mainAtVMin ? 0 : Math.PI, 7.0);

  // 正面楼牌 029 与 快递服务中心 深蓝标牌（挂于东端山墙两侧）
  const plateEdge = new THREE.Group();
  plateEdge.position.set(eastX, 0, mainCz);
  plateEdge.rotation.y = spurAtUMin ? Math.PI * 0.5 : -Math.PI * 0.5;
  const numPlate = createSignMesh('029', 'dorm_blue_plaque', 2.4, 1.15, { transparent: false });
  numPlate.position.set(-5.2, 9.6, 0.28);
  const expressSign = createSignMesh('扬子津校区 快递服务中心', 'yzj_express_blue', 5.8, 1.15, { transparent: false });
  expressSign.position.set(0, 3.3, 1.55);
  plateEdge.add(numPlate, expressSign);
  wrap.add(plateEdge);

  // 长立面朝球场侧加装浅灰白竖肋窗框节奏（合批）
  const ribGeos = [];
  const frontZ = mainAtVMin ? mainV1 : mainV0;
  const startU = spurAtUMin ? spurU1 + 2.5 : uMin + 2.5;
  const endU = spurAtUMin ? uMax - 2.5 : spurU0 - 2.5;
  for (let u = startU; u <= endU; u += 4.6) {
    pushBox(ribGeos, 0.42, H - 1.2, 0.34, u, H * 0.5, frontZ + (mainAtVMin ? 0.16 : -0.16));
  }
  addMerged(wrap, ribGeos, offWhiteMat, { castShadow: false });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, vaultMain, vaultSpur], extraWallMat: brickWall };
}

// 2) 031–034沁苑（C 形 6F + 退缩 7F 阁窗带 + 精确三翼深石板蓝灰四坡瓦顶 + 2F 坡顶连廊 + 红棕竖百叶 + 圆徽章）
export function buildYangzijinQinyuanDorm(bGroup, ring, obb, mats, darkPortalMat, roofPbr, bName) {
  const H = 22.6; // 估算：1F(3.5m) + 2F–6F(5×3.38m) + 7F阁窗带(2.2m) = 22.6m
  const creamWall = makeCleanWallMat(mats.wallMat, '#e5e4dc', { cellWidth: 2.3, coolRatio: 0.36 });
  const eaveWhiteMat = getCachedSolidMat('#d8d8d2', 0.76);
  const redLouverMat = getCachedSolidMat('#743e32', 0.80);
  const grayPanelMat = getCachedSolidMat('#868a8e', 0.78);
  const atticDarkMat = getCachedSolidMat('#464d54', 0.72);
  const slateTileMat = getCachedTileRoofMat('#555c63', roofPbr);
  const hallRoofMat = getCachedTileRoofMat('#52585e', roofPbr);
  const doorGreenMat = getCachedSolidMat('#213028', 0.65);

  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: creamWall, plinthMat: grayPanelMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 7F 紧贴深挑檐下的低矮阁窗带 + 浅灰白薄挑檐口（上抬减薄避免切挡顶层窗）
  bGroup.add(createPerimeterBand(ring, H - 2.15, 1.48, 0.16, atticDarkMat));
  bGroup.add(createPerimeterBand(ring, H + 0.08, 0.38, 0.82, eaveWhiteMat));
  bGroup.add(createPerimeterBand(ring, 3.55, 0.34, 0.36, eaveWhiteMat));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 动态分解 C 形三翼（北翼 / 南翼 / 连脊），避免 createPolygonHipRoof 回退为巨型外接矩形
  const localPts = worldToLocalUV(ring, obb);
  const uMin = Math.min(...localPts.map((p) => p[0]));
  const uMax = Math.max(...localPts.map((p) => p[0]));
  const vMin = Math.min(...localPts.map((p) => p[1]));
  const vMax = Math.max(...localPts.map((p) => p[1]));
  const vMid = (vMin + vMax) * 0.5;
  const spineAtMin = pointInPoly2D(uMin + 11, vMid, localPts);

  // 测量两翼深度与连脊厚度（实测 031–034：翼深约 20.4m，连脊厚约 23.0m）
  const wingD = 20.4;
  const spineW = 22.8;
  const fullL = uMax - uMin;
  const fullW = vMax - vMin;
  const roofH = 3.3;

  const wingN = createHipRoof(fullL - 0.8, wingD + 0.8, roofH, slateTileMat);
  wingN.position.set((uMin + uMax) * 0.5, H + 0.22, vMin + wingD * 0.5);
  const wingS = createHipRoof(fullL - 0.8, wingD + 0.8, roofH, slateTileMat);
  wingS.position.set((uMin + uMax) * 0.5, H + 0.22, vMax - wingD * 0.5);
  const spineCx = spineAtMin ? uMin + spineW * 0.5 : uMax - spineW * 0.5;
  const spineRoof = createHipRoof(spineW + 0.6, fullW - 0.8, roofH, slateTileMat);
  spineRoof.position.set(spineCx, H + 0.22, vMid);
  wrap.add(wingN, wingS, spineRoof);

  // 合批 2F–6F 竖向红棕色百叶空调格栅 & 冷中灰竖向实板（内收贴合外墙，消除转角悬空飞出）
  const louverGeos = [];
  const grayGeos = [];
  const wingUs = [];
  for (let u = uMin + 7.5; u <= uMax - 7.0; u += 8.6) wingUs.push(u);
  for (const wz of [vMin + 0.08, vMin + wingD - 0.08, vMax - wingD + 0.08, vMax - 0.08]) {
    for (const u of wingUs) {
      if (spineAtMin && u < uMin + spineW + 1.0 && Math.abs(wz - vMid) < fullW * 0.35) continue;
      if (!spineAtMin && u > uMax - spineW - 1.0 && Math.abs(wz - vMid) < fullW * 0.35) continue;
      pushBox(louverGeos, 0.78, 16.4, 0.30, u, 12.0, wz);
      pushBox(grayGeos, 0.62, 16.4, 0.22, u + 3.2, 12.0, wz);
    }
  }
  // 四角紧贴建筑实体内收的红棕竖百叶
  for (const cx of [uMin + 1.15, uMax - 1.15]) {
    for (const cz of [vMin + 1.15, vMax - 1.15]) {
      pushBox(louverGeos, 0.96, 16.6, 0.96, cx, 12.1, cz);
    }
  }
  addMerged(wrap, louverGeos, redLouverMat, { castShadow: false });
  addMerged(wrap, grayGeos, grayPanelMat, { castShadow: false });

  // 2F 低矮深灰小青瓦坡顶连廊裙房（位于 C 形连脊内院开口侧，使用带窗立面材质）
  const hallW = 14.5;
  const hallD = Math.max(18.0, fullW - wingD * 2 - 2.0);
  const hallX = spineAtMin ? uMin + spineW + hallW * 0.45 : uMax - spineW - hallW * 0.45;
  const hallBody = new THREE.Mesh(new THREE.BoxGeometry(hallW, 7.4, hallD), creamWall);
  hallBody.position.set(hallX, 3.7, vMid);
  hallBody.castShadow = true;
  hallBody.receiveShadow = true;
  const hallRoof = createHipRoof(hallW + 1.4, hallD + 1.2, 2.2, hallRoofMat);
  hallRoof.position.set(hallX, 7.42, vMid);
  const hallDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.5, 6.8), eaveWhiteMat);
  hallDoorFrame.position.set(hallX + (spineAtMin ? hallW * 0.5 + 0.06 : -hallW * 0.5 - 0.06), 1.85, vMid);
  const hallDoor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.2, 6.2), makeBrightGlassMat('#3b626e'));
  hallDoor.position.set(hallX + (spineAtMin ? hallW * 0.5 + 0.16 : -hallW * 0.5 - 0.16), 1.8, vMid);
  wrap.add(hallBody, hallRoof, hallDoorFrame, hallDoor);

  // 山墙标志性浅蓝灰圆形楼号徽章（缩放至 2.6m ≈ 0.85 层高，居中内收不贴边）
  let badgeLabel = '1·2';
  let plaqueLabel = '沁苑1·2号楼';
  if (bName.includes('031')) { badgeLabel = '7·8'; plaqueLabel = '沁苑7·8号楼'; }
  else if (bName.includes('033')) { badgeLabel = '5·6'; plaqueLabel = '沁苑5·6号楼'; }
  else if (bName.includes('034')) { badgeLabel = '3·4'; plaqueLabel = '沁苑3·4号楼'; }

  const endX = spineAtMin ? uMax : uMin;
  const endRotY = spineAtMin ? Math.PI * 0.5 : -Math.PI * 0.5;
  for (const wz of [vMin + wingD * 0.5, vMax - wingD * 0.5]) {
    const badge = createSignMesh(badgeLabel, 'yzj_qinyuan_badge', 2.6, 2.6, { transparent: true });
    badge.position.set(endX + (spineAtMin ? 0.25 : -0.25), 16.5, wz);
    badge.rotation.y = endRotY;
    wrap.add(badge);
  }
  const dormPlaque = createSignMesh(plaqueLabel, 'dorm_blue_plaque', 5.4, 1.15, { transparent: false });
  dormPlaque.position.set(hallX + (spineAtMin ? hallW * 0.5 + 0.18 : -hallW * 0.5 - 0.18), 4.6, vMid);
  dormPlaque.rotation.y = endRotY;
  wrap.add(dormPlaque);

  // 033沁苑5、6号楼底层绿底白字创业苗圃招牌
  if (bName.includes('033')) {
    const nursery = createSignMesh('扬州大学大学生创业苗圃', 'yzj_green_nursery', 7.2, 1.3, { transparent: false });
    nursery.position.set(hallX + (spineAtMin ? hallW * 0.5 + 0.2 : -hallW * 0.5 - 0.2), 6.2, vMid);
    nursery.rotation.y = endRotY;
    wrap.add(nursery);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, wingN, wingS, spineRoof], extraWallMat: creamWall };
}

// 3) 024–027驿苑1–4号楼 & 017/018留学生公寓（6F 砖红/浅珊瑚红 + 6F 米白通长廊带 + 桶状拱顶，024/027 支持八字 3 段折翼拱顶）
export function buildYangzijinYiyuanVaultDorm(bGroup, ring, obb, mats, darkPortalMat, bName, { isIntl = false } = {}) {
  const H = 21.0; // 估算：6 层公寓（1F 灰白 + 2F–5F 砖红 + 6F 米白通长廊）
  const wallColor = isIntl ? '#bd756c' : '#9c5048';
  const mainWall = makeCleanWallMat(mats.wallMat, wallColor, { cellWidth: 2.3, coolRatio: 0.30 });
  const offWhiteMat = getCachedSolidMat(isIntl ? '#dddfd8' : '#deddd6', 0.76);
  const plinthMat = getCachedSolidMat(isIntl ? '#d6d8d2' : '#dedcd6', 0.80);
  const vaultRoofMat = getCachedSnowRoofMat('#72767a', 0.74, 0.16);
  const ventMat = getCachedSolidMat('#7c8286', 0.65, 0.28);
  const railMat = getCachedSolidMat(isIntl ? '#dfdfd9' : '#c4c8cc', 0.38, 0.52);

  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: mainWall, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 0.72, 2.85, 0.22, plinthMat));
  // 6F 整圈浅米白通长廊窗带
  bGroup.add(createPerimeterBand(ring, 17.55, 3.25, 0.24, offWhiteMat));
  bGroup.add(createPerimeterBand(ring, H - 0.12, 0.44, 0.42, offWhiteMat));

  const highlightMeshes = [part.bodyMesh];
  const isSplayed = bName.includes('024') || bName.includes('027');

  const addEndBalconyStack = (parent, x, z, rotY, width = 6.2) => {
    const gg = new THREE.Group();
    gg.position.set(x, 0, z);
    gg.rotation.y = rotY;
    const whiteGeos = [];
    const railGeos = [];
    pushBox(whiteGeos, width + 0.6, 17.2, 0.24, 0, 9.2, 0.12);
    for (let fl = 1; fl <= 4; fl += 1) {
      const by = 0.72 + fl * 3.38;
      pushBox(whiteGeos, width, 0.24, 1.25, 0, by, 0.64);
      if (isIntl) {
        for (let rx = -width * 0.44; rx <= width * 0.44; rx += 0.65) {
          pushBox(railGeos, 0.08, 0.92, 0.08, rx, by + 0.52, 1.18);
        }
        pushBox(railGeos, width - 0.2, 0.08, 0.10, 0, by + 0.96, 1.18);
      } else {
        pushBox(railGeos, width - 0.2, 0.08, 0.08, 0, by + 0.92, 1.18);
        pushBox(railGeos, width - 0.2, 0.07, 0.07, 0, by + 0.52, 1.18);
        for (let rx = -width * 0.42; rx <= width * 0.42; rx += 1.25) {
          pushBox(railGeos, 0.07, 0.92, 0.07, rx, by + 0.46, 1.18);
        }
      }
      const d = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.1, 0.22), darkPortalMat);
      d.position.set(0, by + 1.2, 0.24);
      gg.add(d);
    }
    pushBox(whiteGeos, width + 0.4, 0.34, 1.55, 0, 17.65, 0.78);
    addMerged(gg, whiteGeos, offWhiteMat);
    addMerged(gg, railGeos, railMat, { castShadow: false });
    parent.add(gg);
  };

  if (isSplayed && ring.length >= 8) {
    // 八字折翼宿舍（024/027）：以最长外边为中段直翼，两侧相邻长边为左/右 40°–49° 折翼，分别向内偏半宽安置 3 座桶拱顶
    const areaSign = signedArea(ring) >= 0 ? 1 : -1;
    let iMax = 0;
    let maxLen = 0;
    const n = ring.length;
    for (let i = 0; i < n; i += 1) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % n];
      const l = Math.hypot(x2 - x1, z2 - z1);
      if (l > maxLen) { maxLen = l; iMax = i; }
    }
    const wingIndices = [(iMax - 1 + n) % n, iMax, (iMax + 1) % n];
    wingIndices.forEach((idx, k) => {
      const [x1, z1] = ring[idx];
      const [x2, z2] = ring[(idx + 1) % n];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const segLen = Math.hypot(dx, dz);
      const outNx = (dz / segLen) * areaSign;
      const outNz = (-dx / segLen) * areaSign;
      const halfW = 10.6;
      const cx = (x1 + x2) * 0.5 - outNx * halfW;
      const cz = (z1 + z2) * 0.5 - outNz * halfW;
      const rotY = -Math.atan2(dz, dx);
      // 仅外露端翼保留白月牙山花，内端交接处改全灰密封并加略微退让，消除转角白楔穿模
      const vLen = k === 1 ? segLen + 0.4 : segLen + 0.2;
      const archH = k === 1 ? 2.86 : 2.66;
      const vault = createBarrelVaultRoof(vLen, halfW * 1.92, archH, vaultRoofMat, offWhiteMat, ventMat, offWhiteMat, {
        ventRadius: 0.92,
        addVents: k !== 1,
        capStart: k === 0,
        capEnd: k === 2,
      });
      vault.position.set(cx, H - 0.14, cz);
      vault.rotation.y = rotY;
      bGroup.add(vault);
      highlightMeshes.push(vault);
      if (k === 0 || k === 2) {
        const endShift = k === 0 ? -segLen * 0.48 : segLen * 0.48;
        const ex = cx + (dx / segLen) * endShift;
        const ez = cz + (dz / segLen) * endShift;
        addEndBalconyStack(bGroup, ex, ez, rotY + (k === 0 ? -Math.PI * 0.5 : Math.PI * 0.5), 6.2);
      }
    });
  } else {
    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    const vault = createBarrelVaultRoof(obb.length - 0.3, obb.width - 0.4, 2.8, vaultRoofMat, offWhiteMat, ventMat, offWhiteMat, { ventRadius: 0.95 });
    vault.position.set(0, H, 0);
    wrap.add(vault);
    highlightMeshes.push(vault);
    for (const side of [-1, 1]) {
      addEndBalconyStack(wrap, side * (obb.length * 0.5), 0, side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 6.2);
    }
    bGroup.add(wrap);
  }

  // 统一朝南或东侧外墙加设蓝底白字门牌
  const label = bName.replace(/^\d+/, '');
  const entryEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14) || findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 14);
  if (entryEdge) {
    const eg = new THREE.Group();
    eg.position.set(entryEdge.mx, 0, entryEdge.mz);
    eg.rotation.y = entryEdge.rotY;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.38, 2.4), offWhiteMat);
    canopy.position.set(0, 3.85, 1.2);
    canopy.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.1, 0.24), darkPortalMat);
    door.position.set(0, 1.85, 0.14);
    const plaque = createSignMesh(label, 'dorm_blue_plaque', 5.2, 1.1, { transparent: false });
    plaque.position.set(0, 4.65, 2.38);
    eg.add(canopy, door, plaque);
    bGroup.add(eg);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: mainWall };
}

// 4) 037–040驿苑5–12号楼（7F 平屋顶：1F 纯白 + 2F–6F 砖红密肋细白竖条 + 7F 纯白顶层；038 圆角白裙房，040 绿门头）
export function buildYangzijinYiyuanFlatDorm(bGroup, ring, obb, mats, darkPortalMat, bName) {
  const H = 23.8; // 估算：7 层（1F 3.9m + 2F–6F 5×3.34m + 7F 3.2m）
  const brickWall = makeCleanWallMat(mats.wallMat, '#b26254', { cellWidth: 2.3, coolRatio: 0.30 });
  const whiteMat = getCachedSolidMat('#e8e9e4', 0.76);
  const louverMat = getCachedSolidMat('#b5b8b4', 0.72);
  const plinthMat = getCachedSolidMat('#e4e4de', 0.80);

  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: brickWall, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 1F 纯白柱廊基座 + 7F 整圈纯白顶层 + 白色女儿墙薄压顶（抬高避开 H 平面共面闪烁）
  bGroup.add(createPerimeterBand(ring, 0.72, 3.2, 0.22, plinthMat));
  bGroup.add(createPerimeterBand(ring, 21.3, 2.35, 0.24, whiteMat));
  bGroup.add(createPerimeterBand(ring, H + 0.04, 0.42, 0.36, whiteMat));

  // 合批沿外墙每 3.8m 一条贯通 2F–7F 的细长白色竖向混凝土肋条 + 山墙偏心白楼梯间窗带
  const areaSign = signedArea(ring) >= 0 ? 1 : -1;
  const ribGeos = [];
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 12) continue;
    const nx = (dz / len) * areaSign;
    const nz = (-dx / len) * areaSign;
    const rotY = Math.atan2(nx, nz);
    if (len >= 22) {
      const steps = Math.max(3, Math.floor((len - 4.4) / 3.8));
      // 跳过首尾转角 k=0/steps，避免竖肋在建筑转角处错位挑出 L 型缺口
      for (let k = 1; k < steps; k += 1) {
        const t = (2.2 + k * ((len - 4.4) / steps)) / len;
        pushBox(ribGeos, 0.32, 16.5, 0.28, x1 + dx * t + nx * 0.10, 12.15, z1 + dz * t + nz * 0.10, 0, rotY);
      }
    } else {
      // 山墙偏心纤细白色楼梯间通窗竖带（与主竖肋同色同节奏）
      const t = 0.38;
      pushBox(ribGeos, 1.15, 18.4, 0.22, x1 + dx * t + nx * 0.10, 12.8, z1 + dz * t + nz * 0.10, 0, rotY);
    }
  }
  addMerged(bGroup, ribGeos, whiteMat, { castShadow: false });

  const entryEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14) || findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 14);
  if (entryEdge) {
    const eg = new THREE.Group();
    eg.position.set(entryEdge.mx, 0, entryEdge.mz);
    eg.rotation.y = entryEdge.rotY;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.4, 2.4), whiteMat);
    canopy.position.set(0, 3.9, 1.2);
    canopy.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.1, 0.24), darkPortalMat);
    door.position.set(0, 1.85, 0.14);
    const label = bName.replace(/^\d+/, '');
    const plaque = createSignMesh(label, 'dorm_blue_plaque', 5.6, 1.1, { transparent: false });
    plaque.position.set(0, 4.75, 2.42);
    eg.add(canopy, door, plaque);

    if (bName.includes('040')) {
      const greenBanner = createSignMesh('扬州大学大学生创业苗圃E区', 'yzj_green_nursery', 8.4, 1.25, { transparent: false });
      greenBanner.position.set(0, 3.95, 2.48);
      eg.add(greenBanner);
    }
    bGroup.add(eg);
  }

  // 038驿苑6、8号楼特有：西南街角 1F–2F 浅灰白圆角商业裙房 + 2F 水平百叶 + 石球
  if (bName.includes('038')) {
    const cornerEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, -0.5, 0.86, 14);
    if (cornerEdge) {
      const pg = new THREE.Group();
      pg.position.set(cornerEdge.mx, 0, cornerEdge.mz);
      pg.rotation.y = cornerEdge.rotY;
      const podium = new THREE.Mesh(new THREE.BoxGeometry(16.5, 7.2, 4.6), whiteMat);
      podium.position.set(0, 3.6, 2.2);
      podium.castShadow = true;
      podium.receiveShadow = true;
      const louvGlass = new THREE.Mesh(new THREE.BoxGeometry(15.6, 2.6, 0.22), makeBrightGlassMat('#4a7284'));
      louvGlass.position.set(0, 5.4, 4.52);
      const louvSlats = [];
      for (const ly of [4.5, 5.1, 5.7, 6.3]) {
        pushBox(louvSlats, 15.8, 0.14, 0.24, 0, ly, 4.62);
      }
      addMerged(pg, louvSlats, louverMat, { castShadow: false });
      const shopDoor = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.0, 0.26), darkPortalMat);
      shopDoor.position.set(0, 1.7, 4.54);
      const bGeos = [];
      for (let bi = -3; bi <= 3; bi += 1) {
        const bg = new THREE.SphereGeometry(0.32, 8, 6);
        bg.translate(bi * 2.4, 0.32, 5.4);
        bGeos.push(bg);
      }
      pg.add(podium, louvGlass, shopDoor);
      addMerged(pg, bGeos, louverMat, { castShadow: false });
      bGroup.add(pg);
    }
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: brickWall };
}

// 5) 011文荟楼（6F 浅白灰框架 + 双暗砖红水平腰带 + 西端 7F 红砖白冠镂空塔）
export function buildYangzijinWenhui011(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 21.6; // 6F
  const lightWall = makeCleanWallMat(mats.wallMat, '#e6e8e4', { cellWidth: 2.3, coolRatio: 0.42 });
  const redBandMat = getCachedSolidMat('#8f4942', 0.80);
  const brickTowerMat = getCachedSolidMat('#8b4840', 0.82);
  const whiteCrownMat = getCachedSolidMat('#e4e6e4', 0.74);
  const glassMat = makeBrightGlassMat('#4a7286');
  const frameDarkMat = getCachedSolidMat('#2d343a', 0.45, 0.45);

  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: lightWall, plinthMat: redBandMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 1F 顶与 5F/6F 间两条醒目暗砖红水平腰带（紧凑不喧宾夺主）
  bGroup.add(createPerimeterBand(ring, 3.85, 0.56, 0.34, redBandMat));
  bGroup.add(createPerimeterBand(ring, 17.9, 0.62, 0.36, redBandMat));
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.56, 0.44, whiteCrownMat));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 西端（uMin 侧）抬升至 7F 红褐面砖塔体 + 2.4m 高白色镂空方格女儿墙冠部 + 三联竖向玻璃窗（完整包覆西翼消除与主翼红带穿插）
  const towerW = 18.4;
  const towerD = Math.max(24.0, obb.width + 1.2);
  const towerX = -obb.length * 0.5 + 11.3;
  const tower = new THREE.Mesh(new THREE.BoxGeometry(towerW, 25.2, towerD), brickTowerMat);
  tower.position.set(towerX, 12.6, 0);
  tower.castShadow = true;
  tower.receiveShadow = true;
  wrap.add(tower);

  const crownGeos = [];
  for (const sz of [-towerD * 0.5, towerD * 0.5]) {
    pushBox(crownGeos, towerW + 0.4, 0.45, 0.45, towerX, 27.4, sz);
    pushBox(crownGeos, towerW + 0.4, 0.38, 0.42, towerX, 25.4, sz);
    for (let cx = -towerW * 0.45; cx <= towerW * 0.45; cx += 3.2) {
      pushBox(crownGeos, 0.46, 2.2, 0.42, towerX + cx, 26.4, sz);
    }
  }
  for (const sx of [-towerW * 0.5, towerW * 0.5]) {
    pushBox(crownGeos, 0.45, 0.45, towerD + 0.4, towerX + sx, 27.4, 0);
    for (let cz = -towerD * 0.42; cz <= towerD * 0.42; cz += 3.6) {
      pushBox(crownGeos, 0.42, 2.2, 0.46, towerX + sx, 26.4, cz);
    }
  }
  addMerged(wrap, crownGeos, whiteCrownMat);

  const winGeos = [];
  for (const side of [-1, 1]) {
    for (const off of [-4.2, 0, 4.2]) {
      pushBox(winGeos, 1.15, 19.2, 0.24, towerX + off, 14.2, side * (towerD * 0.5 + 0.14));
    }
  }
  addMerged(wrap, winGeos, glassMat, { castShadow: false });

  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 18) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 18);
  if (frontWall) {
    const fg = new THREE.Group();
    fg.position.set(frontWall.mx, 0, frontWall.mz);
    fg.rotation.y = frontWall.rotY;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.56, 3.2), whiteCrownMat);
    canopy.position.set(0, 4.05, 1.6);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.1, 0.28), glassMat);
    doorGlass.position.set(0, 1.85, 0.22);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(5.9, 3.3, 0.18), frameDarkMat);
    doorFrame.position.set(0, 1.85, 0.12);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.22, 4.6), whiteCrownMat);
    apron.position.set(0, 0.11, 2.2);
    apron.receiveShadow = true;
    const sign = createSignMesh('文 荟 楼', 'gold_brown_plaque', 7.6, 1.55, { transparent: false });
    sign.position.set(0, 4.28, 3.26);
    for (const sx of [-4.4, 4.4]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.0, 0.42), whiteCrownMat);
      col.position.set(sx, 2.0, 2.85);
      fg.add(col);
    }
    fg.add(apron, canopy, doorFrame, doorGlass, sign);
    bGroup.add(fg);
  }
  void darkPortalMat;

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, tower], extraWallMat: lightWall };
}

// 6) 021恒学楼（5F 砖红+1F 灰绿底座 + 6F 东端塔楼与白框挑盒 + 9m 银白钢桁架气象/无线电观测塔）
export function buildYangzijinHengxue021(bGroup, ring, obb, mats, darkPortalMat) {
  const H = 18.2; // 5F
  const brickWall = makeCleanWallMat(mats.wallMat, '#9e524a', { cellWidth: 2.3, coolRatio: 0.30 });
  const baseGreenMat = getCachedSolidMat('#d6d9d1', 0.78);
  const frameWhiteMat = getCachedSolidMat('#d0d3cc', 0.74);
  const trussMat = getCachedSolidMat('#d8dee2', 0.38, 0.56);

  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: brickWall, plinthMat: baseGreenMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 0.72, 2.95, 0.22, baseGreenMat));
  bGroup.add(createPerimeterBand(ring, H - 0.12, 0.65, 0.44, getCachedSolidMat('#8a4540', 0.80)));

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 东端 6F 塔楼（21.6m，低于挑盒顶面 21.8m 0.2m 消除屋顶红白共面闪烁）+ 上端外凸浅灰白方框挑盒（西面外扩 0.2m 消除侧墙共面）
  const towerW = 14.0;
  const towerD = Math.max(15.0, obb.width * 0.44);
  const tx = obb.length * 0.5 - towerW * 0.5 - 0.8;
  const tz = 0;
  const tower = new THREE.Mesh(new THREE.BoxGeometry(towerW, 21.6, towerD), getCachedSolidMat('#8a4540', 0.82));
  tower.position.set(tx, 10.8, tz);
  tower.castShadow = true;
  const frameBox = new THREE.Mesh(new THREE.BoxGeometry(towerW + 1.2, 7.2, towerD + 1.2), frameWhiteMat);
  frameBox.position.set(tx + 0.4, 18.2, tz);
  frameBox.castShadow = true;
  wrap.add(tower, frameBox);

  // 屋顶标志性 9m 银白钢桁架气象/无线电观测塔（估算尺寸；合批为 1 DrawCall）
  const tGeos = [];
  const baseY = 21.8;
  const towerH = 9.0;
  const rBot = 1.65;
  const rTop = 0.55;
  const legCorners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sz] of legCorners) {
    const mx = tx + sx * ((rBot + rTop) * 0.5);
    const mz = tz + sz * ((rBot + rTop) * 0.5);
    const tilt = Math.atan2(rBot - rTop, towerH);
    pushBox(tGeos, 0.14, towerH + 0.2, 0.14, mx, baseY + towerH * 0.5, mz, sz * tilt, 0, -sx * tilt);
  }
  for (const frac of [0.28, 0.56, 0.82]) {
    const y = baseY + towerH * frac;
    const w = (rBot + (rTop - rBot) * frac) * 2;
    pushBox(tGeos, w, 0.12, 0.12, tx, y, tz - w * 0.5);
    pushBox(tGeos, w, 0.12, 0.12, tx, y, tz + w * 0.5);
    pushBox(tGeos, 0.12, 0.12, w, tx - w * 0.5, y, tz);
    pushBox(tGeos, 0.12, 0.12, w, tx + w * 0.5, y, tz);
  }
  // 顶部避雷针天线
  pushBox(tGeos, 0.08, 2.4, 0.08, tx, baseY + towerH + 1.2, tz);
  const ringPlat = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.12, 6, 18), trussMat);
  ringPlat.rotation.x = Math.PI * 0.5;
  ringPlat.position.set(tx, baseY + towerH * 0.56, tz);
  addMerged(wrap, tGeos, trussMat);
  wrap.add(ringPlat);

  // 1F 东侧白色附属门洞连廊与圆形墙洞（外移出塔楼东面并内缩 0.5m 避开南面共面闪烁）
  const porch = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.2, 5.2), baseGreenMat);
  porch.position.set(tx + towerW * 0.5 + 3.2, 2.1, tz + towerD * 0.5 - 3.1);
  const oculus = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 5.4, 16), darkPortalMat);
  oculus.rotation.x = Math.PI * 0.5;
  oculus.position.set(tx + towerW * 0.5 + 3.4, 2.2, tz + towerD * 0.5 - 3.1);
  wrap.add(porch, oculus);

  const frontWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 18) || findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 18);
  if (frontWall) {
    const fg = new THREE.Group();
    fg.position.set(frontWall.mx, 0, frontWall.mz);
    fg.rotation.y = frontWall.rotY;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.42, 2.8), frameWhiteMat);
    canopy.position.set(0, 4.0, 1.4);
    const door = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.2, 0.24), darkPortalMat);
    door.position.set(0, 1.85, 0.16);
    const sign = createSignMesh('恒 学 楼', 'yzj_gold_header', 5.2, 1.2, { transparent: true });
    sign.position.set(0, 4.8, 2.75);
    fg.add(canopy, door, sign);
    bGroup.add(fg);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, tower, frameBox], extraWallMat: brickWall };
}

// 7) 003配电房（南）（非对称 2 层现代主义小品：0.9m 炭灰通风勒脚 + 外露柱撑起架空悬浮平屋顶 + 棕木露台花架 + 浅陶橘红铁门）
export function buildYangzijinSubstation003(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthMat = getCachedSolidMat('#4b4e50', 0.86);
  const wallMat = makeCleanWallMat(mats.wallMat, '#cbcbc0', { cellWidth: 3.4, coolRatio: 0.22 });
  const colCharcoalMat = getCachedSolidMat('#575a5c', 0.72);
  const roofLightMat = getCachedSnowRoofMat('#d5d8d4', 0.70);
  const cedarMat = getCachedSolidMat('#a46b4f', 0.78);
  const doorSalmonMat = getCachedSolidMat('#c4725c', 0.56, 0.24);
  const railMat = getCachedSolidMat('#a6a9a8', 0.50, 0.40);
  const apronMat = getCachedSolidMat('#aeb0aa', 0.90);

  const part = createExtrudedPart(ring, null, 0.9, 7.2, { ...mats, wallMat, roofCapMat: roofLightMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 周边混凝土铺装基垫
  const apron = new THREE.Mesh(new THREE.BoxGeometry(obb.length + 3.0, 0.14, obb.width + 3.0), apronMat);
  apron.position.y = 0.07;
  apron.receiveShadow = true;
  wrap.add(apron);

  // 架空悬浮薄平屋顶仅覆盖主 2F 体量（另一侧敞开露台完整露出暖雪松棕木格栅花架与护栏）
  const rW = Math.max(11.0, obb.length * 0.54);
  const rD = Math.max(14.0, obb.width * 0.78);
  const mainCx = obb.length * 0.18;
  const colGeos = [];
  for (const sx of [-0.48, 0.48]) {
    for (const sz of [-0.48, 0.48]) {
      pushBox(colGeos, 0.48, 8.25, 0.48, mainCx + sx * (rW + 1.8), 4.12, sz * (rD + 1.8));
    }
  }
  addMerged(wrap, colGeos, colCharcoalMat);

  const floatRoof = new THREE.Mesh(new THREE.BoxGeometry(rW + 2.4, 0.44, rD + 2.4), roofLightMat);
  floatRoof.position.set(mainCx, 8.32, 0);
  floatRoof.castShadow = true;
  floatRoof.receiveShadow = true;
  wrap.add(floatRoof);

  // 低段敞开露台顶暖雪松棕木格栅花架与露台护栏（暴露于露天清晰可见）
  const pergolaGeos = [];
  const px0 = -obb.length * 0.25;
  const pz0 = 0;
  for (let i = -4; i <= 4; i += 1) {
    pushBox(pergolaGeos, 0.24, 0.28, rD * 0.85, px0 + i * 1.15, 7.65, pz0);
  }
  pushBox(pergolaGeos, 10.6, 0.30, 0.28, px0, 7.42, pz0 - rD * 0.4);
  pushBox(pergolaGeos, 10.6, 0.30, 0.28, px0, 7.42, pz0 + rD * 0.4);
  addMerged(wrap, pergolaGeos, cedarMat);

  const rGeos = [];
  pushBox(rGeos, 10.6, 0.12, 0.12, px0, 7.95, pz0 + rD * 0.42);
  pushBox(rGeos, 10.6, 0.12, 0.12, px0, 7.95, pz0 - rD * 0.42);
  for (let i = -4; i <= 4; i += 1) {
    pushBox(rGeos, 0.10, 0.90, 0.10, px0 + i * 1.2, 7.50, pz0 + rD * 0.42);
    pushBox(rGeos, 0.10, 0.90, 0.10, px0 + i * 1.2, 7.50, pz0 - rD * 0.42);
  }
  addMerged(wrap, rGeos, railMat, { castShadow: false });

  // 接地浅陶橘红配电铁门（加厚深色门框，紧贴真实外边）+ 紧贴真实多边形勒脚的通风百叶
  const dGeos = [];
  const frameGeos = [];
  const doorEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 10) || findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 10);
  if (doorEdge) {
    const dg = new THREE.Group();
    dg.position.set(doorEdge.mx, 0, doorEdge.mz);
    dg.rotation.y = doorEdge.rotY;
    pushBox(frameGeos, 2.95, 2.85, 0.42, 0, 1.42, 0.08);
    pushBox(dGeos, 2.35, 2.58, 0.28, 0, 1.29, 0.22);
    addMerged(dg, frameGeos, colCharcoalMat);
    addMerged(dg, dGeos, doorSalmonMat);
    bGroup.add(dg);
  }
  const areaSign003 = signedArea(ring) >= 0 ? 1 : -1;
  const vGeos = [];
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 7.0) continue;
    const nx = (dz / len) * areaSign003;
    const nz = (-dx / len) * areaSign003;
    const rotY = Math.atan2(nx, nz);
    const count = Math.max(1, Math.floor((len - 3.0) / 3.8));
    for (let k = 0; k < count; k += 1) {
      const t = (k + 0.5) / count;
      pushBox(vGeos, 1.2, 0.42, 0.14, x1 + dx * t + nx * 0.06, 0.48, z1 + dz * t + nz * 0.06, 0, rotY);
    }
  }
  addMerged(bGroup, vGeos, darkPortalMat, { castShadow: false });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, floatRoof], extraWallMat: wallMat };
}
