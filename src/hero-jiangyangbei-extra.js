// 江阳路北校区补全精雕模块（对照官方实景照、360° 全景图与 BV1i/BV1U 航拍及漫步帧）
// 所有重复壁柱、阳台、空调板、挑檐梁肋、太阳能热水器与围栏均经 pushBox + addMerged 合批，严控 DrawCall
// 凡未在实景中直接量测的局部尺寸均以“估算”标明
import * as THREE from 'three';
import { addExtraSegment } from './extra-solids.js';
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
  GLOBAL_SNOW_UNIFORM,
  pushBox,
} from './hero-helpers.js';
import {
  buildBranchTrunkGeometry,
  buildBroadleafCanopyCardsGeo,
  getBarkMaterial,
  getBlenderTreeFullTrunkSync,
  getBlenderTreePartsSync,
  getHeroFoliageMaterial,
} from './foliage-cards.js';

const winterFrostMatCache = new Map();
// 冬季全向霜灰化 + 顶面自然积雪共享材质（用于自定义乔木、草坡土堆、池塘荷叶，避免冬季下半部留亮春绿）
function getCachedWinterFrostMat(colorHex, winterTintHex, roughness = 0.88, { minUp = 0.44, maxUp = 0.82, strength = 0.92 } = {}) {
  const key = `${colorHex}|${winterTintHex}|${roughness}|${minUp}|${maxUp}|${strength}`;
  if (!winterFrostMatCache.has(key)) {
    const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness, metalness: 0.02 });
    const winterCol = new THREE.Color(winterTintHex);
    mat.customProgramCacheKey = () => 'yzu_winter_frost_v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uGlobalSnow = GLOBAL_SNOW_UNIFORM;
      shader.uniforms.uWinterBase = { value: winterCol };
      shader.uniforms.uSnowMinUp = { value: minUp };
      shader.uniforms.uSnowMaxUp = { value: maxUp };
      shader.uniforms.uSnowStrength = { value: strength };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vFrostWPos;\nvarying vec3 vFrostWNorm;`)
        .replace('#include <project_vertex>', `#include <project_vertex>\nvec4 fWp = modelMatrix * vec4(transformed, 1.0);\nvFrostWPos = fWp.xyz;\nvFrostWNorm = normalize(mat3(modelMatrix) * objectNormal);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uGlobalSnow;\nuniform vec3 uWinterBase;\nuniform float uSnowMinUp;\nuniform float uSnowMaxUp;\nuniform float uSnowStrength;\nvarying vec3 vFrostWPos;\nvarying vec3 vFrostWNorm;`)
        .replace('#include <map_fragment>', `#include <map_fragment>\nif (uGlobalSnow > 0.01) {\n  diffuseColor.rgb = mix(diffuseColor.rgb, uWinterBase, clamp(uGlobalSnow * 0.92, 0.0, 0.92));\n  vec3 sN = normalize(vFrostWNorm);\n  float upMask = smoothstep(uSnowMinUp, uSnowMaxUp, sN.y);\n  float drift = 0.78 + 0.28 * (sin(vFrostWPos.x * 0.19 + vFrostWPos.z * 0.15) * 0.5 + 0.5);\n  float snowAmt = clamp(upMask * uGlobalSnow * uSnowStrength * drift, 0.0, 0.95);\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 0.98), snowAmt);\n}`);
    };
    mat.userData.shared = true;
    winterFrostMatCache.set(key, mat);
  }
  return winterFrostMatCache.get(key);
}

function makeEdgeGroup(edge) {
  const g = new THREE.Group();
  g.position.set(edge.mx, 0, edge.mz);
  g.rotation.y = edge.rotY;
  return g;
}

// 1) 013护理实验楼（2020s 现状「敦行楼」：2F 8.8m 白墙 + 暖桃杏跌级檐口与壁柱 + 黑平顶 + 东立面暗红栏杆金字门廊 + 南端室外楼梯）
export function buildJybDunxing013(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.68; // 估算
  const H = 8.8; // 估算：2 层高挑老实验楼
  const whiteWall = cloneFacadeMat(mats.wallMat, '#f0f1ef', { cellWidth: 2.3, coolRatio: 0.34 });
  const peachTrim = getCachedSolidMat('#dfb387', 0.78);
  const darkRoof = getCachedSnowRoofMat('#282a2c', 0.90);
  const plinthMat = getCachedSolidMat('#a8aaac', 0.86);
  const redRailMat = getCachedSolidMat('#8b2a2e', 0.56, 0.25);
  const woodDoorMat = getCachedSolidMat('#5a3928', 0.78);

  const part = createExtrudedPart(ring, null, plinthH, H, {
    ...mats,
    wallMat: whiteWall,
    roofCapMat: darkRoof,
    plinthMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.12, 0.55, 0.62, peachTrim));
  bGroup.add(createPerimeterBand(ring, H + 0.38, 0.30, 0.36, peachTrim));
  bGroup.add(createPerimeterBand(ring, plinthH + 4.05, 0.22, 0.34, peachTrim));

  // 四角与长墙暖桃杏竖向壁柱（合批）
  const eastEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 12);
  if (eastEdge) {
    const eg = makeEdgeGroup(eastEdge);
    const pGeos = [];
    const nPil = Math.max(4, Math.floor(eastEdge.len / 7.5));
    for (let i = 0; i <= nPil; i += 1) {
      const px = -eastEdge.len * 0.46 + (i / nPil) * (eastEdge.len * 0.92);
      pushBox(pGeos, 0.42, H - 0.4, 0.24, px, H * 0.5, 0.12);
    }
    addMerged(eg, pGeos, peachTrim);

    // 东立面外挑 2F 敞开阳台门廊（暗绛红金属栏杆 + 金字“敦 行 樓” + 抬高挑檐 + 1F 三开间木门与坡道）
    const pOff = eastEdge.len * 0.08;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.34, 3.0), peachTrim);
    slab.position.set(pOff, 4.18, 1.5);
    slab.castShadow = true;
    const topCanopy = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.65, 3.4), peachTrim);
    topCanopy.position.set(pOff, H + 0.95, 1.6);
    topCanopy.castShadow = true;
    const colGeos = [];
    const colBaseGeos = [];
    for (const cx of [-4.6, -1.6, 1.6, 4.6]) {
      pushBox(colBaseGeos, 0.62, 0.48, 0.62, pOff + cx, 0.80, 2.75);
      pushBox(colGeos, 0.44, H - 0.42, 0.44, pOff + cx, 1.04 + (H - 0.42) * 0.5, 2.75);
    }
    const cleanColMat = getCachedSolidMat('#f2f3f0', 0.72);
    addMerged(eg, colBaseGeos, plinthMat);
    addMerged(eg, colGeos, cleanColMat);

    const railGeos = [];
    pushBox(railGeos, 10.4, 0.08, 0.08, pOff, 5.26, 2.86);
    pushBox(railGeos, 10.4, 0.08, 0.08, pOff, 4.46, 2.86);
    for (let rx = -5.0; rx <= 5.0; rx += 0.35) {
      pushBox(railGeos, 0.045, 0.84, 0.045, pOff + rx, 4.86, 2.86);
    }
    addMerged(eg, railGeos, redRailMat);

    const signBg = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.08, 0.08), getCachedSolidMat('#4a1f22', 0.62));
    signBg.position.set(pOff, 4.95, 2.98);
    const sign = createSignMesh('敦 行 樓', 'transparent_gold_horiz', 5.0, 0.96, { transparent: true });
    sign.position.set(pOff, 4.95, 3.06);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(7.3, 2.98, 0.18), getCachedSolidMat('#426a7a', 0.22, 0.42));
    doorGlass.position.set(pOff, 1.92, 0.14);
    const doorFrmGeos = [];
    for (const mx of [-3.65, -1.22, 1.22, 3.65]) pushBox(doorFrmGeos, 0.12, 3.05, 0.26, pOff + mx, 1.92, 0.18);
    pushBox(doorFrmGeos, 7.42, 0.14, 0.26, pOff, 3.42, 0.18);
    pushBox(doorFrmGeos, 7.42, 0.12, 0.26, pOff, 2.48, 0.18);
    pushBox(doorFrmGeos, 7.42, 0.12, 0.26, pOff, 0.48, 0.18);
    addMerged(eg, doorFrmGeos, woodDoorMat);
    const doorBg = new THREE.Mesh(new THREE.BoxGeometry(7.8, 3.3, 0.16), darkPortalMat);
    doorBg.position.set(pOff, 1.92, 0.08);
    const steps = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.56, 3.6), plinthMat);
    steps.position.set(pOff, 0.28, 1.8);
    steps.receiveShadow = true;
    const stepLow = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.28, 0.8), plinthMat);
    stepLow.position.set(pOff, 0.14, 3.95);
    stepLow.receiveShadow = true;
    const plaque = createSignMesh('护理实验楼|013', 'campus_blue_white', 2.2, 0.64, { transparent: false });
    plaque.position.set(Math.min(eastEdge.len * 0.44, pOff + 7.2), 2.6, 0.24);
    eg.add(slab, topCanopy, signBg, sign, doorBg, doorGlass, steps, stepLow, plaque);
    bGroup.add(eg);
  }

  // 南短端墙室外敞开混凝土/钢扶手楼梯直上 2F（估算尺寸）
  const southEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 6);
  if (southEdge) {
    const sg = makeEdgeGroup(southEdge);
    const sGeos = [];
    pushBox(sGeos, 5.2, 0.28, 2.2, -1.6, 4.18, 1.1);
    for (let si = 0; si < 12; si += 1) {
      pushBox(sGeos, 0.45, (si + 1) * 0.34, 1.85, 3.4 - si * 0.36, (si + 1) * 0.17, 1.0);
    }
    addMerged(sg, sGeos, plinthMat);
    const hr = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.08, 0.08), redRailMat);
    hr.position.set(1.2, 2.9, 1.95);
    hr.rotation.z = -0.68;
    sg.add(hr);
    bGroup.add(sg);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteWall };
}

// 2) 021医学院学生活动中心（2F 8.6m 纯白 + 黑平顶 + 外露白挑檐梁肋暖杏封边 + 东立面招生就业/大学生活动中心双分区 + 双端室外楼梯）
export function buildJybActivity021(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.56; // 估算
  const H = 8.6; // 估算
  const whiteWall = cloneFacadeMat(mats.wallMat, '#f0f1ee', { cellWidth: 2.2, coolRatio: 0.38 });
  const darkRoof = getCachedSnowRoofMat('#292b2d', 0.90);
  const apricotEdge = getCachedSolidMat('#dcb584', 0.76);
  const whiteBeam = getCachedSolidMat('#f2f3f0', 0.72);
  const redGranite = getCachedSolidMat('#84423b', 0.72);
  const plinthMat = getCachedSolidMat('#86898c', 0.86);

  const part = createExtrudedPart(ring, null, plinthH, H, {
    ...mats,
    wallMat: whiteWall,
    roofCapMat: darkRoof,
    plinthMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H + 0.02, 0.24, 1.15, apricotEdge));

  // 东西长檐每 2.2m 外露白色混凝土挑檐梁肋（合批）
  const eastEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 12);
  const westEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 12);
  for (const edge of [eastEdge, westEdge]) {
    if (!edge) continue;
    const eg = makeEdgeGroup(edge);
    const ribGeos = [];
    for (let rx = -edge.len * 0.48; rx <= edge.len * 0.48; rx += 2.2) {
      pushBox(ribGeos, 0.22, 0.42, 1.15, rx, H - 0.14, 0.54);
    }
    addMerged(eg, ribGeos, whiteBeam);
    if (edge === eastEdge) {
      // 南半段（局部 +X 偏右，朝向中心道）1F 落地窗 + 2F 金字“招生就业办公室”
      const g1 = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.2, 0.22), darkPortalMat);
      g1.position.set(edge.len * 0.22, 2.0, 0.12);
      const sSign = createSignMesh('招生就业办公室', 'transparent_gold_horiz', 6.4, 0.96, { transparent: true });
      sSign.position.set(edge.len * 0.22, 5.2, 0.24);
      // 北半段（局部偏左）4 根褐红花岗岩方柱白顶门廊 + 黑字“大学生活动中心”
      const pCanopy = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.52, 3.0), whiteBeam);
      pCanopy.position.set(-edge.len * 0.22, 4.1, 1.5);
      pCanopy.castShadow = true;
      const pColGeos = [];
      for (const cx of [-4.6, -1.6, 1.6, 4.6]) {
        pushBox(pColGeos, 0.52, 3.9, 0.52, -edge.len * 0.22 + cx, 1.95, 2.6);
      }
      addMerged(eg, pColGeos, redGranite);
      const nDoor = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.1, 0.22), darkPortalMat);
      nDoor.position.set(-edge.len * 0.22, 1.95, 0.12);
      const aSign = createSignMesh('大学生活动中心', 'stone_black_horiz', 6.6, 0.92, { transparent: false });
      aSign.position.set(-edge.len * 0.22, 4.12, 3.06);
      eg.add(g1, sSign, pCanopy, nDoor, aSign);
    }
    bGroup.add(eg);
  }

  // 南北短端墙室外楼梯（估算尺寸）
  for (const edge of [findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 6), findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 6)]) {
    if (!edge) continue;
    const sg = makeEdgeGroup(edge);
    const sGeos = [];
    pushBox(sGeos, 4.4, 0.26, 2.0, 0, 4.0, 1.0);
    for (let i = 0; i < 10; i += 1) {
      pushBox(sGeos, 0.42, (i + 1) * 0.38, 1.65, 2.6 - i * 0.42, (i + 1) * 0.19, 1.0);
    }
    addMerged(sg, sGeos, plinthMat);
    bGroup.add(sg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteWall };
}

// 3) 004毓贤楼（4F 14.4m 白小马赛克方体 + 黑平顶双小机房 + 东北竖挂铜金“毓 贤 楼” + 东半圆拱顶楼梯竖窗 + 西圆舷窗）
export function buildJybYuxian004(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.65;
  const H = 14.4;
  const whiteTile = cloneFacadeMat(mats.wallMat, '#eff0ed', { cellWidth: 2.0, coolRatio: 0.40 });
  const whiteTrim = getCachedSolidMat('#f2f3f0', 0.72);
  const darkRoof = getCachedSnowRoofMat('#2a2d30', 0.90);

  const part = createExtrudedPart(ring, null, plinthH, H, {
    ...mats,
    wallMat: whiteTile,
    roofCapMat: darkRoof,
    plinthMat: getCachedSolidMat('#7c8084', 0.86),
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.10, 0.65, 0.34, whiteTrim));

  // 屋顶两处白色小机房（估算尺寸）
  for (const off of [-4.2, 4.6]) {
    const pBox = addUvBox(bGroup, obb.cx + off * 0.8, obb.cz - off * 0.4, 3.8, 3.4, H, 2.2, whiteTile, darkRoof, whiteTrim);
    pBox.rotation.y = -obb.angle;
  }

  const eastEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 8);
  if (eastEdge) {
    const eg = makeEdgeGroup(eastEdge);
    // 标志性顶带半圆拱窗的通高楼梯竖窗（反光蓝绿玻璃 + 白色窗棂）+ 东北转角铜金“毓 贤 楼”
    const archGlassMat = getCachedSolidMat('#3b6878', 0.22, 0.50);
    const stairWin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 10.6, 0.24), archGlassMat);
    stairWin.position.set(0, 6.4, 0.12);
    const archTop = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.26, 14, 1, false, 0, Math.PI), archGlassMat);
    archTop.rotation.z = Math.PI * 0.5;
    archTop.rotation.y = Math.PI * 0.5;
    archTop.position.set(0, 11.7, 0.12);
    const mullionGeos = [];
    pushBox(mullionGeos, 0.10, 11.6, 0.28, 0, 6.9, 0.14);
    for (const my of [3.6, 6.4, 9.2, 11.6]) pushBox(mullionGeos, 2.46, 0.12, 0.28, 0, my, 0.14);
    addMerged(eg, mullionGeos, whiteTrim);
    const vSign = createSignMesh('毓贤楼', 'transparent_gold_vert', 1.15, 4.8, { transparent: true });
    vSign.position.set(-eastEdge.len * 0.40, 9.6, 0.26);
    eg.add(stairWin, archTop, vSign);
    bGroup.add(eg);
  }
  const westEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 8);
  if (westEdge) {
    const wg = makeEdgeGroup(westEdge);
    const bayMask = new THREE.Mesh(new THREE.BoxGeometry(2.7, 13.4, 0.12), getCachedSolidMat('#eff0ed', 0.78));
    bayMask.position.set(0, 7.65, 0.08);
    wg.add(bayMask);
    const portGlassMat = getCachedSolidMat('#3b6878', 0.22, 0.48);
    const frameGeos = [];
    for (const py of [3.5, 6.65, 9.8, 12.85]) {
      const port = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.22, 24), portGlassMat);
      port.rotation.x = Math.PI * 0.5;
      port.position.set(0, py, 0.15);
      const ringGeo = new THREE.TorusGeometry(0.70, 0.09, 12, 24);
      ringGeo.translate(0, py, 0.24);
      frameGeos.push(ringGeo);
      pushBox(frameGeos, 1.32, 0.08, 0.12, 0, py, 0.23);
      pushBox(frameGeos, 0.08, 1.32, 0.12, 0, py, 0.23);
      wg.add(port);
    }
    addMerged(wg, frameGeos, whiteTrim);
    bGroup.add(wg);
  }
  const northEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 8);
  addCompactPortico(bGroup, northEdge, {
    width: 6.2, depth: 2.2, canopyY: 3.4, canopyMat: whiteTrim, pierMat: whiteTrim, darkPortalMat,
  });

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteTile };
}

// 4) 008仓库、离退处活动室（实景 008 乒乓馆：1.5F 5.8m 劈裂灰石勒脚 + 白墙 + 天蓝框柱檐条 + 银白低坡金属顶 + 东端金字“乒 乓 馆”）
export function buildJybPingpong008(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 1.2; // 估算：深灰仿劈裂石块勒脚
  const H = 5.8; // 估算：单层高大球馆
  const whiteWall = cloneFacadeMat(mats.wallMat, '#f2f3f0', { cellWidth: 2.8, coolRatio: 0.42 });
  const skyBlue = getCachedSolidMat('#4a86b8', 0.56, 0.18);
  const splitStone = getCachedSolidMat('#7d8184', 0.88);
  const silverRoof = getCachedSnowRoofMat('#cfd6dc', 0.36, 0.46);

  const part = createExtrudedPart(ring, null, plinthH, H, {
    ...mats,
    wallMat: whiteWall,
    roofCapMat: silverRoof,
    plinthMat: splitStone,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.24, 0.34, 0.42, skyBlue));

  const solidWhite = getCachedSolidMat('#f2f3f0', 0.78);
  const roof = createGableRoof(obb.length * 1.01, obb.width * 1.02, 1.72, silverRoof, solidWhite);
  roof.position.set(obb.cx, H - 0.02, obb.cz);
  roof.rotation.y = -obb.angle;
  bGroup.add(roof);

  // 长侧墙天蓝框柱与高侧窗带（合批）
  for (const edge of [findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14), findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 14)]) {
    if (!edge) continue;
    const eg = makeEdgeGroup(edge);
    const frameGeos = [];
    for (let x = -edge.len * 0.48; x <= edge.len * 0.48; x += edge.len / 6) {
      pushBox(frameGeos, 0.38, H, 0.24, x, H * 0.5, 0.12);
    }
    pushBox(frameGeos, edge.len, 0.26, 0.24, 0, 4.35, 0.12);
    addMerged(eg, frameGeos, skyBlue);
    const highStrip = new THREE.Mesh(new THREE.BoxGeometry(edge.len * 0.92, 0.95, 0.16), darkPortalMat);
    highStrip.position.set(0, 4.95, 0.08);
    eg.add(highStrip);
    bGroup.add(eg);
  }

  // 东无窗端面实墙覆板 + 金字“乒 乓 馆” + “008号楼”牌 + 带立柱天蓝小雨棚与玻璃门
  const eastEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 8);
  if (eastEdge) {
    const eg = makeEdgeGroup(eastEdge);
    const endClad = new THREE.Mesh(new THREE.BoxGeometry(eastEdge.len - 0.08, H - plinthH - 0.06, 0.12), solidWhite);
    endClad.position.set(0, plinthH + (H - plinthH - 0.06) * 0.5, 0.06);
    const title = createSignMesh('乒 乓 馆', 'transparent_gold_horiz', 5.4, 1.35, { transparent: true });
    title.position.set(-1.6, 4.45, 0.24);
    const plate = createSignMesh('008号楼', 'dorm_blue_plaque', 1.7, 0.52, { transparent: false });
    plate.position.set(-1.6, 2.85, 0.24);
    const dx = eastEdge.len * 0.28;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.22, 1.55), skyBlue);
    canopy.position.set(dx, 2.95, 0.80);
    const cPostGeos = [];
    for (const px of [-1.42, 1.42]) pushBox(cPostGeos, 0.16, 2.95, 0.16, dx + px, 1.475, 1.42);
    addMerged(eg, cPostGeos, skyBlue);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.55, 0.18), getCachedSolidMat('#426a7a', 0.22, 0.42));
    doorGlass.position.set(dx, 1.42, 0.15);
    const dFrmGeos = [];
    for (const mx of [-1.05, 0, 1.05]) pushBox(dFrmGeos, 0.10, 2.62, 0.24, dx + mx, 1.42, 0.18);
    pushBox(dFrmGeos, 2.2, 0.12, 0.24, dx, 2.72, 0.18);
    addMerged(eg, dFrmGeos, solidWhite);
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 1.2), splitStone);
    step.position.set(dx, 0.11, 0.65);
    step.receiveShadow = true;
    eg.add(endClad, title, plate, canopy, doorGlass, step);
    bGroup.add(eg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, roof], extraWallMat: whiteWall };
}

// 5) 014综合楼（3F 11.2m 浅米黄平顶 + 黑灰顶 + 西转角 2F/3F L 形镂空阳台）
export function buildJybComplex014(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.65;
  const H = 11.2;
  const creamWall = cloneFacadeMat(mats.wallMat, '#e6e5cf', { cellWidth: 2.3, coolRatio: 0.30 });
  const trimWhite = getCachedSolidMat('#f2f1eb', 0.72);
  const darkRoof = getCachedSnowRoofMat('#2f3235', 0.90);

  const part = createExtrudedPart(ring, null, plinthH, H, {
    ...mats,
    wallMat: creamWall,
    roofCapMat: darkRoof,
    plinthMat: getCachedSolidMat('#8e9193', 0.86),
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.10, 0.28, 0.76, trimWhite));

  const westEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 6);
  if (westEdge) {
    const wg = makeEdgeGroup(westEdge);
    const balGeos = [];
    for (const fy of [3.9, 7.5]) {
      pushBox(balGeos, 7.2, 0.24, 1.6, 2.2, fy, 0.8);
      pushBox(balGeos, 7.2, 0.34, 0.14, 2.2, fy + 0.95, 1.54);
      pushBox(balGeos, 7.2, 0.24, 0.14, 2.2, fy + 0.30, 1.54);
      for (let bx = -1.2; bx <= 5.6; bx += 0.85) {
        pushBox(balGeos, 0.12, 0.56, 0.12, bx, fy + 0.62, 1.54);
      }
    }
    addMerged(wg, balGeos, trimWhite);
    const door = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 0.22), darkPortalMat);
    door.position.set(2.2, 1.5, 0.12);
    wg.add(door);
    bGroup.add(wg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: creamWall };
}

// 5B) 023第三幼儿园（对照实景卫星图：大门朝南紧邻 019 东北角；东侧 3F 弧角主教学楼 + 2F 东副楼 + L 形绿草坪；
// 西侧户外游乐园含弯曲小池塘、沙土场地、彩色滑梯、草坡小土堆、白蘑菇亭、卡通小动物与 1F 隔断长廊；未实测尺寸均估算）
export function buildJybKindergarten023(bGroup, ring, obb, mats, darkPortalMat) {
  // 校园东北网格坐标系（u 朝东偏北 -14°，v 朝南偏东 +76°）
  const GRID_ANG = (-14.0 * Math.PI) / 180;

  const yardGroup = new THREE.Group();
  // 在 (u, v) 局部坐标搭建全部庭院与小品，再一次性对齐世界网格（local x = u, local z = v, rotY = -GRID_ANG）
  yardGroup.rotation.y = -GRID_ANG;
  bGroup.add(yardGroup);

  const creamWall = cloneFacadeMat(mats.wallMat, '#f2ecd4', { cellWidth: 2.3, coolRatio: 0.22 });
  const whiteTrim = getCachedSolidMat('#f5f4ee', 0.72);
  const coralMat = getCachedSolidMat('#de7f4c', 0.72);
  const skyBlueMat = getCachedSolidMat('#4e94d4', 0.54, 0.12);
  const sunnyYellowMat = getCachedSolidMat('#eab93c', 0.56, 0.08);
  const slideRedMat = getCachedSolidMat('#d94b43', 0.42, 0.14);
  const mintGreenMat = getCachedSolidMat('#6eb878', 0.68);
  const brownWoodMat = getCachedSolidMat('#8f5f3c', 0.80);
  const darkBrownMat = getCachedSolidMat('#5a3d28', 0.82);
  const pinkMat = getCachedSolidMat('#e899a8', 0.68);
  const stonePlinthMat = getCachedSolidMat('#aba89f', 0.86);
  const plazaMat = getCachedSnowRoofMat('#b6b8b5', 0.88, 0.02, { minUp: 0.55, maxUp: 0.88, strength: 0.88 });
  const sandCourtMat = getCachedSnowRoofMat('#d4b183', 0.92, 0.02, { minUp: 0.55, maxUp: 0.88, strength: 0.86 });
  const turfMat = getCachedSnowRoofMat('#439045', 0.92, 0.02, { minUp: 0.58, maxUp: 0.90, strength: 0.86 });
  const moundGrassMat = getCachedWinterFrostMat('#5ca14c', '#c6d1d6', 0.90, { minUp: 0.36, maxUp: 0.78, strength: 0.94 });
  const lilyMat = getCachedWinterFrostMat('#5ca66a', '#507278', 0.82, { minUp: 0.55, maxUp: 0.90, strength: 0.65 });
  const ribRoofMat = getCachedSnowRoofMat('#b8bec4', 0.74, 0.16);
  const ribRidgeMat = getCachedSnowRoofMat('#ced4da', 0.68, 0.20);
  const shedWallMat = getCachedSolidMat('#c8b69d', 0.84);
  const fenceWallMat = getCachedSolidMat('#ebe4cf', 0.80);
  const copingMat = getCachedSnowRoofMat('#e4e6e2', 0.78, 0.04);
  const pondWaterMat = new THREE.MeshPhysicalMaterial({
    color: '#3b7c8e',
    roughness: 0.08,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.9,
  });
  const pondBedMat = getCachedSolidMat('#2d616e', 0.85);

  // --- 1. 东侧主体建筑（严格按 GIS 真实 L 形轮廓拆分为 3F 北教学主楼 + 2F 东侧副楼，层高估算） ---
  const H_MAIN = 10.2; // 估算：3F 主教学楼
  const H_EAST = 6.8;  // 估算：2F 东副楼
  // 在 pt[4] (u=189.2, v=-107.4) 处沿 u 向横切 GIS 15 点轮廓，精确分离北主楼与东副楼
  let northRing = ring;
  let eastRing = null;
  if (ring.length >= 14) {
    const p1 = ring[1];
    const p2 = ring[2];
    const p4 = ring[4];
    const splitEast = [p1[0] + (p2[0] - p1[0]) * 0.42, p1[1] + (p2[1] - p1[1]) * 0.42];
    northRing = [ring[0], p1, splitEast, p4, ...ring.slice(5)];
    eastRing = [splitEast, p2, ring[3], p4];
  }
  const northPart = createExtrudedPart(northRing, null, 0.52, H_MAIN, {
    ...mats, wallMat: creamWall, roofCapMat: ribRoofMat, plinthMat: stonePlinthMat,
  });
  bGroup.add(northPart.plinthMesh, northPart.bodyMesh);
  bGroup.add(createPerimeterBand(northRing, 3.55, 0.30, 0.26, skyBlueMat));
  bGroup.add(createPerimeterBand(northRing, 6.95, 0.30, 0.26, coralMat));
  bGroup.add(createPerimeterBand(northRing, H_MAIN - 0.10, 0.38, 0.32, whiteTrim));

  const highlightMeshes = [northPart.bodyMesh];
  if (eastRing) {
    const eastPart = createExtrudedPart(eastRing, null, 0.48, H_EAST, {
      ...mats, wallMat: creamWall, roofCapMat: ribRoofMat, plinthMat: stonePlinthMat,
    });
    bGroup.add(eastPart.plinthMesh, eastPart.bodyMesh);
    bGroup.add(createPerimeterBand(eastRing, 3.45, 0.28, 0.24, coralMat));
    bGroup.add(createPerimeterBand(eastRing, H_EAST - 0.10, 0.34, 0.28, whiteTrim));
    highlightMeshes.push(eastPart.bodyMesh);
  }

  // 主教学楼西端半圆形 3F 弧角筒体 + 条形灰蓝弧窗（对照卫星图西端圆弧塔楼，估算）
  const bayCyl = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.1, H_MAIN, 18), creamWall);
  bayCyl.position.set(147.6, H_MAIN * 0.5, -121.6);
  bayCyl.castShadow = true;
  bayCyl.receiveShadow = true;
  const bayRoof = new THREE.Mesh(new THREE.CylinderGeometry(4.32, 4.32, 0.38, 18), ribRoofMat);
  bayRoof.position.set(147.6, H_MAIN + 0.12, -121.6);
  const bayWinGeos = [];
  for (const wy of [2.0, 5.4, 8.6]) {
    const wg = new THREE.CylinderGeometry(4.20, 4.20, 1.32, 18, 1, true, Math.PI * 0.15, Math.PI * 1.15);
    wg.translate(147.6, wy, -121.6);
    bayWinGeos.push(wg);
  }
  addMerged(yardGroup, bayWinGeos, darkPortalMat);
  yardGroup.add(bayCyl, bayRoof);
  highlightMeshes.push(bayCyl);

  // 北楼与东楼屋面浅灰压型瓦条肋（还原卫星图屋顶浅灰条纹肌理，合批）
  const ribGeos = [];
  for (let u = 152.5; u <= 191.5; u += 2.6) {
    pushBox(ribGeos, 0.32, 0.18, 10.6, u, H_MAIN + 0.09, -124.2);
  }
  for (let v = -105.5; v <= -76.5; v += 2.6) {
    pushBox(ribGeos, 5.2, 0.16, 0.30, 192.4, H_EAST + 0.08, v);
  }
  addMerged(yardGroup, ribGeos, ribRidgeMat);

  // --- 2. 东院 L 形绿草坪操场（精确绕开 017图书馆 u=[140.8,161.9], v=[-83.6,-70.5]） ---
  const lawnShape = new THREE.Shape();
  lawnShape.moveTo(143.5, 117.0);
  lawnShape.lineTo(189.0, 117.0);
  lawnShape.lineTo(189.0, 74.8);
  lawnShape.lineTo(163.6, 74.8);
  lawnShape.lineTo(163.6, 85.4);
  lawnShape.lineTo(143.5, 85.4);
  lawnShape.closePath();
  const lawnGeo = new THREE.ShapeGeometry(lawnShape);
  lawnGeo.rotateX(-Math.PI / 2);
  const lawnMesh = new THREE.Mesh(lawnGeo, turfMat);
  lawnMesh.position.y = 0.06;
  lawnMesh.receiveShadow = true;
  yardGroup.add(lawnMesh);

  // 东院草坪内白色小跑道环线（合批）
  const trackGeos = [];
  pushBox(trackGeos, 24.0, 0.03, 0.24, 173.0, 0.08, -108.0);
  pushBox(trackGeos, 24.0, 0.03, 0.24, 173.0, 0.08, -94.0);
  pushBox(trackGeos, 0.24, 0.03, 14.0, 161.0, 0.08, -101.0);
  pushBox(trackGeos, 0.24, 0.03, 14.0, 185.0, 0.08, -101.0);
  addMerged(yardGroup, trackGeos, whiteTrim);

  // --- 3. 灰石入口广场 + 朝南幼儿园大门（正对 019 东北角 T 字路口 u=135.5, v=-98.6） ---
  const plazaMesh = new THREE.Mesh(new THREE.BoxGeometry(20.5, 0.10, 13.6), plazaMat);
  plazaMesh.position.set(133.2, 0.04, -105.4);
  plazaMesh.receiveShadow = true;
  yardGroup.add(plazaMesh);

  // 入口广场中央矮花坛与长凳（对照卫星图，估算）
  const planter = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.52, 2.2), coralMat);
  planter.position.set(128.8, 0.30, -105.8);
  const planterSoil = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.18, 1.6), moundGrassMat);
  planterSoil.position.set(128.8, 0.56, -105.8);
  yardGroup.add(planter, planterSoil);

  // 朝南大门（u=135.5, v=-98.6，面向 +v 南侧 019北侧通道与幼儿园入口通道交口）
  const gateGroup = new THREE.Group();
  gateGroup.position.set(135.5, 0, -98.6);
  yardGroup.add(gateGroup);
  const gateCreamGeos = [];
  pushBox(gateCreamGeos, 1.05, 3.6, 1.05, -3.55, 1.8, 0);
  pushBox(gateCreamGeos, 1.05, 3.6, 1.05, 3.55, 1.8, 0);
  pushBox(gateCreamGeos, 8.8, 0.92, 1.15, 0, 3.92, 0);
  // 西侧小门卫室（2.6×2.8×2.3m 估算，内退至院内与 019 东北角留足余量）
  pushBox(gateCreamGeos, 2.6, 2.85, 2.3, -5.35, 1.425, -2.05);
  addMerged(gateGroup, gateCreamGeos, creamWall);

  const gateAccentGeos = [];
  pushBox(gateAccentGeos, 1.25, 0.34, 1.25, -3.55, 3.62, 0);
  pushBox(gateAccentGeos, 1.25, 0.34, 1.25, 3.55, 3.62, 0);
  pushBox(gateAccentGeos, 9.2, 0.24, 1.32, 0, 4.46, 0);
  pushBox(gateAccentGeos, 2.86, 0.22, 2.54, -5.35, 2.94, -2.05);
  addMerged(gateGroup, gateAccentGeos, coralMat);

  const guardWin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.05, 0.14), darkPortalMat);
  guardWin.position.set(-5.35, 1.62, -0.88);
  // 两侧开启的蓝彩铁艺推拉门扇（合批）
  const gateBarGeos = [];
  for (const side of [-2.45, 2.45]) {
    pushBox(gateBarGeos, 1.4, 0.12, 0.12, side, 0.35, 0);
    pushBox(gateBarGeos, 1.4, 0.12, 0.12, side, 1.65, 0);
    for (let bx = -0.55; bx <= 0.56; bx += 0.28) {
      pushBox(gateBarGeos, 0.06, 1.45, 0.06, side + bx, 1.0, 0);
    }
  }
  addMerged(gateGroup, gateBarGeos, skyBlueMat);
  gateGroup.add(guardWin);

  // 校门正反双面门牌（高对比蓝底白字 + 夜间自发光）
  const kgSignFront = createSignMesh('扬州大学第三幼儿园', 'dorm_blue_plaque', 7.0, 0.88, { transparent: false });
  kgSignFront.position.set(0, 3.92, 0.62);
  const kgSignBack = createSignMesh('扬州大学第三幼儿园', 'dorm_blue_plaque', 7.0, 0.88, { transparent: false });
  kgSignBack.position.set(0, 3.92, -0.62);
  kgSignBack.rotation.y = Math.PI;
  gateGroup.add(kgSignFront, kgSignBack);

  // --- 4. 西院户外游乐园场地、低彩围墙与 1F 东隔断平房棚 ---
  // 西院外围草坪底垫（u=86..141, v=-155..-98.6，为南侧 019北侧通道留出完整通行廊道）
  const westLawn = new THREE.Mesh(new THREE.BoxGeometry(55.0, 0.08, 56.4), turfMat);
  westLawn.position.set(113.5, 0.02, -126.8);
  westLawn.receiveShadow = true;
  yardGroup.add(westLawn);

  // 西院中央暖沙土活动场地（u=99..132, v=-148..-112）
  const sandPad = new THREE.Mesh(new THREE.BoxGeometry(33.2, 0.10, 36.0), sandCourtMat);
  sandPad.position.set(115.6, 0.05, -130.0);
  sandPad.receiveShadow = true;
  yardGroup.add(sandPad);

  // 西院东侧 1F 隔断平房/活动连廊（u=133.2..139.6, v=-153..-127, H=3.6m 估算）
  const shedBody = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.5, 25.6), shedWallMat);
  shedBody.position.set(136.4, 1.75, -140.0);
  shedBody.castShadow = true;
  shedBody.receiveShadow = true;
  const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.24, 26.2), ribRoofMat);
  shedRoof.position.set(136.4, 3.62, -140.0);
  shedRoof.castShadow = true;
  yardGroup.add(shedBody, shedRoof);

  // 低矮幼儿园围墙与彩色护栏（u=86..141, v=-155..-94，南墙留出 u=131.6..139.4 大门口）
  const wallBaseGeos = [];
  const wallRailGeos = [];
  const addFenceSeg = (x1, z1, x2, z2) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) return;
    addExtraSegment(x1, z1, x2, z2, 0.3, 1.1);
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    const isZ = Math.abs(dz) > Math.abs(dx);
    if (isZ) {
      pushBox(wallBaseGeos, 0.30, 0.78, len, mx, 0.39, mz);
      pushBox(wallRailGeos, 0.14, 0.12, len, mx, 1.56, mz);
      pushBox(wallRailGeos, 0.14, 0.10, len, mx, 1.05, mz);
      const step = 4.2;
      for (let t = 0; t <= len; t += step) {
        const pz = z1 + (dz / len) * t;
        pushBox(wallBaseGeos, 0.42, 1.72, 0.42, mx, 0.86, pz);
      }
    } else {
      pushBox(wallBaseGeos, len, 0.78, 0.30, mx, 0.39, mz);
      pushBox(wallRailGeos, len, 0.12, 0.14, mx, 1.56, mz);
      pushBox(wallRailGeos, len, 0.10, 0.14, mx, 1.05, mz);
      const step = 4.2;
      for (let t = 0; t <= len; t += step) {
        const px = x1 + (dx / len) * t;
        pushBox(wallBaseGeos, 0.42, 1.72, 0.42, px, 0.86, mz);
      }
    }
  };
  addFenceSeg(86.0, -155.0, 141.0, -155.0);  // 北围墙
  addFenceSeg(86.0, -155.0, 86.0, -98.6);    // 西围墙
  addFenceSeg(86.0, -98.6, 129.8, -98.6);    // 南围墙（大门西段，退让 019北侧通道）
  addFenceSeg(139.2, -98.6, 143.5, -98.6);   // 南围墙（大门东短段）
  addFenceSeg(141.0, -155.0, 141.0, -130.5); // 东北隔断段
  addMerged(yardGroup, wallBaseGeos, fenceWallMat);
  addMerged(yardGroup, wallRailGeos, mintGreenMat);

  // --- 5. 西侧弯曲 S 形小池塘（白石驳岸 + 浅碧水面 + 小木拱桥 + 荷叶 + 小黄鸭，对照卫星图） ---
  const makePondShape = (expand = 0) => {
    const s = new THREE.Shape();
    // Shape 坐标系：(x = u, y = -v)，对应 rotateX(-PI/2) 后 world (u, v)
    const e = expand;
    s.moveTo(92.0 - e, 138.8 + e);
    s.bezierCurveTo(96.5 + e, 139.5 + e, 98.5 + e, 135.2, 96.4 + e, 130.2);
    s.bezierCurveTo(94.8 + e, 126.2, 95.8 + e, 123.0, 98.4 + e, 118.5);
    s.bezierCurveTo(100.8 + e, 114.2, 99.6 + e, 108.4 - e, 94.6, 107.8 - e);
    s.bezierCurveTo(90.0 - e, 107.2 - e, 88.8 - e, 113.0, 91.2 - e, 118.2);
    s.bezierCurveTo(93.0 - e, 122.4, 92.2 - e, 126.2, 89.8 - e, 131.0);
    s.bezierCurveTo(87.8 - e, 135.0, 88.4 - e, 138.4 + e, 92.0 - e, 138.8 + e);
    return s;
  };
  const outerPond = makePondShape(0.65);
  outerPond.holes.push(makePondShape(0.0));
  const copingGeo = new THREE.ExtrudeGeometry(outerPond, { depth: 0.34, bevelEnabled: false, curveSegments: 14 });
  copingGeo.rotateX(-Math.PI / 2);
  const copingMesh = new THREE.Mesh(copingGeo, copingMat);
  copingMesh.position.y = 0.04;
  copingMesh.castShadow = true;
  copingMesh.receiveShadow = true;

  const waterGeo = new THREE.ShapeGeometry(makePondShape(0.08), 14);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(waterGeo, pondWaterMat);
  waterMesh.position.y = 0.16;
  waterMesh.receiveShadow = true;

  const bedGeo = new THREE.ShapeGeometry(makePondShape(0.10), 14);
  bedGeo.rotateX(-Math.PI / 2);
  const bedMesh = new THREE.Mesh(bedGeo, pondBedMat);
  bedMesh.position.y = 0.08;
  yardGroup.add(bedMesh, waterMesh, copingMesh);

  // 小木拱桥（跨小池塘细腰 u=94.2, v=-123.5，估算）
  const bridgeGeos = [];
  pushBox(bridgeGeos, 5.2, 0.16, 1.8, 94.2, 0.56, -123.5);
  pushBox(bridgeGeos, 1.6, 0.14, 1.8, 91.1, 0.34, -123.5, 0, 0, 0.28);
  pushBox(bridgeGeos, 1.6, 0.14, 1.8, 97.3, 0.34, -123.5, 0, 0, -0.28);
  for (const bz of [-124.3, -122.7]) {
    pushBox(bridgeGeos, 5.4, 0.10, 0.10, 94.2, 1.28, bz);
    for (let bx = 91.8; bx <= 96.61; bx += 1.2) {
      pushBox(bridgeGeos, 0.10, 0.72, 0.10, bx, 0.92, bz);
    }
  }
  addMerged(yardGroup, bridgeGeos, brownWoodMat);

  // 池塘荷叶（绿色小圆片，冬季自动退饱和防穿帮）
  const lilyGeos = [];
  for (const [lu, lv, lr] of [[92.8, -134.8, 0.55], [95.0, -133.2, 0.42], [95.8, -112.5, 0.58], [93.2, -114.2, 0.44]]) {
    const g = new THREE.CylinderGeometry(lr, lr, 0.04, 10);
    g.translate(lu, 0.19, lv);
    lilyGeos.push(g);
  }
  addMerged(yardGroup, lilyGeos, lilyMat);

  // --- 6. 彩色滑梯组合 + 秋千 + 跷跷板（估算尺寸，按色合批） ---
  const redPlayGeos = [];
  const yellowPlayGeos = [];
  const bluePlayGeos = [];
  const woodPlayGeos = [];

  // 主双塔彩虹城堡滑梯（中心 u=107.5, v=-125.0）
  // 塔架立柱与平台
  for (const [tx, tz] of [[105.4, -126.4], [107.8, -126.4], [105.4, -124.0], [107.8, -124.0], [110.2, -126.4], [110.2, -124.0]]) {
    pushBox(woodPlayGeos, 0.18, 2.9, 0.18, tx, 1.45, tz);
  }
  pushBox(woodPlayGeos, 5.1, 0.20, 2.7, 107.8, 1.65, -125.2);
  // 护栏与攀爬阶梯
  pushBox(bluePlayGeos, 5.1, 0.55, 0.12, 107.8, 2.02, -126.48);
  pushBox(bluePlayGeos, 0.12, 0.55, 2.6, 105.35, 2.02, -125.2);
  for (let si = 0; si < 5; si += 1) {
    pushBox(woodPlayGeos, 1.1, 0.12, 0.34, 104.7 - si * 0.36, 1.42 - si * 0.28, -125.2);
  }
  // 双尖塔彩屋顶（覆雪材质单独加网格以兼顾冬季积雪）
  const slideRoofA = new THREE.Mesh(new THREE.ConeGeometry(1.95, 1.35, 4), getCachedSnowRoofMat('#d94b43', 0.48, 0.10));
  slideRoofA.position.set(106.6, 3.55, -125.2);
  slideRoofA.rotation.y = Math.PI * 0.25;
  slideRoofA.castShadow = true;
  const slideRoofB = new THREE.Mesh(new THREE.ConeGeometry(1.85, 1.25, 4), getCachedSnowRoofMat('#4e94d4', 0.48, 0.10));
  slideRoofB.position.set(109.2, 3.48, -125.2);
  slideRoofB.rotation.y = Math.PI * 0.25;
  slideRoofB.castShadow = true;
  yardGroup.add(slideRoofA, slideRoofB);

  // 红色长滑道（朝南滑出，含双侧护边）
  pushBox(redPlayGeos, 1.15, 0.14, 3.8, 106.6, 0.90, -122.2, 0.44);
  pushBox(redPlayGeos, 0.12, 0.36, 3.8, 106.0, 1.06, -122.2, 0.44);
  pushBox(redPlayGeos, 0.12, 0.36, 3.8, 107.2, 1.06, -122.2, 0.44);
  // 黄色长滑道（朝东滑出，含双侧护边）
  pushBox(yellowPlayGeos, 3.6, 0.14, 1.12, 111.9, 0.90, -125.2, 0, 0, -0.44);
  pushBox(yellowPlayGeos, 3.6, 0.34, 0.12, 111.9, 1.05, -124.65, 0, 0, -0.44);
  pushBox(yellowPlayGeos, 3.6, 0.34, 0.12, 111.9, 1.05, -125.75, 0, 0, -0.44);

  // 第二座低龄小滑梯（u=123.5, v=-139.0）
  for (const [tx, tz] of [[122.7, -139.7], [124.3, -139.7], [122.7, -138.3], [124.3, -138.3]]) {
    pushBox(bluePlayGeos, 0.14, 1.8, 0.14, tx, 0.9, tz);
  }
  pushBox(yellowPlayGeos, 1.7, 0.16, 1.5, 123.5, 1.2, -139.0);
  pushBox(redPlayGeos, 0.95, 0.12, 2.7, 123.5, 0.66, -137.1, 0.44);
  pushBox(yellowPlayGeos, 0.95, 0.12, 2.0, 123.5, 0.64, -140.5, -0.52);

  // 双人秋千架（u=115.5, v=-143.5）
  pushBox(bluePlayGeos, 4.4, 0.16, 0.16, 115.5, 2.65, -143.5);
  for (const sx of [113.4, 117.6]) {
    pushBox(bluePlayGeos, 0.14, 2.75, 0.14, sx, 1.35, -144.05, 0.22);
    pushBox(bluePlayGeos, 0.14, 2.75, 0.14, sx, 1.35, -142.95, -0.22);
  }
  for (const seatX of [114.6, 116.4]) {
    pushBox(woodPlayGeos, 0.04, 1.9, 0.04, seatX - 0.28, 1.65, -143.5);
    pushBox(woodPlayGeos, 0.04, 1.9, 0.04, seatX + 0.28, 1.65, -143.5);
    pushBox(redPlayGeos, 0.66, 0.10, 0.34, seatX, 0.72, -143.5);
  }

  // 跷跷板（u=107.0, v=-142.0）
  pushBox(bluePlayGeos, 0.34, 0.65, 0.42, 107.0, 0.33, -142.0);
  pushBox(yellowPlayGeos, 3.6, 0.12, 0.36, 107.0, 0.74, -142.0, 0, 0, 0.16);

  addMerged(yardGroup, redPlayGeos, slideRedMat);
  addMerged(yardGroup, yellowPlayGeos, sunnyYellowMat);
  addMerged(yardGroup, bluePlayGeos, skyBlueMat);
  addMerged(yardGroup, woodPlayGeos, brownWoodMat);

  // --- 7. 草坡小土堆与双白色圆蘑菇亭（对照卫星图沙地中的绿色土坡与两个醒目白圆点，估算） ---
  const moundSpecs = [
    { u: 111.5, v: -135.2, rx: 3.6, ry: 1.55, rz: 2.8 },
    { u: 124.2, v: -124.0, rx: 2.8, ry: 1.22, rz: 2.5 },
    { u: 105.0, v: -115.2, rx: 2.6, ry: 1.05, rz: 2.4 },
    { u: 127.2, v: -133.6, rx: 2.0, ry: 0.88, rz: 1.85 },
  ];
  for (const m of moundSpecs) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), moundGrassMat);
    dome.scale.set(m.rx, m.ry, m.rz);
    dome.position.set(m.u, 0.06, m.v);
    dome.castShadow = true;
    dome.receiveShadow = true;
    yardGroup.add(dome);
  }
  // 主土堆南北贯通彩色钻洞拱门（伸出土坡南北坡面外侧，确保南视与俯视清晰可见，估算）
  const tunnelArch = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 6.2, 16, 1, false, -Math.PI * 0.5, Math.PI), coralMat);
  tunnelArch.rotation.x = -Math.PI * 0.5;
  tunnelArch.position.set(111.5, 0.08, -135.2);
  tunnelArch.castShadow = true;
  const tunnelDark = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 6.32, 14, 1, false, -Math.PI * 0.5, Math.PI), darkPortalMat);
  tunnelDark.rotation.x = -Math.PI * 0.5;
  tunnelDark.position.set(111.5, 0.08, -135.2);
  // 南北两端彩色拱门框（左右柱 + 顶横梁，中间保持洞口敞开）
  const portalGeos = [];
  for (const pz of [-138.22, -132.18]) {
    pushBox(portalGeos, 0.24, 1.06, 0.28, 111.5 - 0.94, 0.56, pz);
    pushBox(portalGeos, 0.24, 1.06, 0.28, 111.5 + 0.94, 0.56, pz);
    pushBox(portalGeos, 2.12, 0.22, 0.28, 111.5, 1.08, pz);
  }
  addMerged(yardGroup, portalGeos, sunnyYellowMat);
  yardGroup.add(tunnelArch, tunnelDark);

  // 两个醒目白色圆顶小蘑菇游乐亭（精确对应卫星图中央偏右的两个白色圆点）
  for (const [mu, mv, mr] of [[118.4, -126.4, 1.35], [120.2, -122.4, 1.28]]) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(mr * 0.42, mr * 0.48, 1.15, 12), coralMat);
    stem.position.set(mu, 0.62, mv);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(mr, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), getCachedSnowRoofMat('#f6f6f2', 0.68));
    cap.position.set(mu, 1.15, mv);
    cap.scale.set(1, 0.68, 1);
    cap.castShadow = true;
    yardGroup.add(stem, cap);
  }

  // --- 8. 卡通小动物雕塑群（小象、小长颈鹿、双小白兔、小棕熊、池塘小黄鸭，合批控 DrawCall） ---
  const eleGeos = [];
  const girGeos = [];
  const bunGeos = [];
  const bearGeos = [];
  const duckGeos = [];
  const accentPinkGeos = [];
  const accentBrownGeos = [];

  // (a) 天蓝小象（u=114.6, v=-117.2，估算高 ~1.55m）
  const eu = 114.6, ev = -117.2;
  const pushSphere = (arr, r, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const g = new THREE.SphereGeometry(r, 10, 8);
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    arr.push(g);
  };
  pushSphere(eleGeos, 0.68, eu, 0.92, ev, 1.25, 0.95, 0.90);        // 身体
  pushSphere(eleGeos, 0.46, eu + 0.78, 1.28, ev, 1.0, 0.95, 0.95);  // 头
  for (const [lx, lz] of [[-0.45, -0.32], [-0.45, 0.32], [0.42, -0.32], [0.42, 0.32]]) {
    pushBox(eleGeos, 0.28, 0.65, 0.28, eu + lx, 0.35, ev + lz);
  }
  pushSphere(eleGeos, 0.36, eu + 0.66, 1.30, ev - 0.46, 0.35, 1.05, 0.85); // 左大耳
  pushSphere(eleGeos, 0.36, eu + 0.66, 1.30, ev + 0.46, 0.35, 1.05, 0.85); // 右大耳
  pushBox(eleGeos, 0.20, 0.72, 0.20, eu + 1.22, 1.05, ev, 0, 0, 0.42);     // 象鼻下段
  pushBox(eleGeos, 0.16, 0.42, 0.16, eu + 1.46, 1.02, ev, 0, 0, -0.58);    // 象鼻上翘
  pushBox(bunGeos, 0.32, 0.08, 0.08, eu + 1.12, 1.04, ev - 0.18, 0, 0, 0.2); // 象牙
  pushBox(bunGeos, 0.32, 0.08, 0.08, eu + 1.12, 1.04, ev + 0.18, 0, 0, 0.2);

  // (b) 暖黄小长颈鹿（置于平坦沙地 u=120.2, v=-132.4，远离东北小土坡，估算高 ~2.6m）
  const gu = 120.2, gv = -132.4;
  pushSphere(girGeos, 0.48, gu, 1.18, gv, 1.25, 0.82, 0.75);
  for (const [lx, lz] of [[-0.36, -0.20], [-0.36, 0.20], [0.36, -0.20], [0.36, 0.20]]) {
    pushBox(girGeos, 0.14, 1.05, 0.14, gu + lx, 0.55, gv + lz);
  }
  pushBox(girGeos, 0.22, 1.28, 0.22, gu + 0.50, 1.86, gv, 0, 0, -0.20); // 长脖
  pushSphere(girGeos, 0.26, gu + 0.72, 2.52, gv, 1.35, 0.85, 0.85);     // 头
  pushBox(accentBrownGeos, 0.06, 0.24, 0.06, gu + 0.62, 2.76, gv - 0.10); // 鹿角
  pushBox(accentBrownGeos, 0.06, 0.24, 0.06, gu + 0.62, 2.76, gv + 0.10);
  pushSphere(accentBrownGeos, 0.12, gu, 1.26, gv + 0.34);               // 斑点
  pushSphere(accentBrownGeos, 0.11, gu - 0.24, 1.18, gv - 0.32);

  // (c) 两只小白兔（u=113.8, v=-128.8 与 u=116.0, v=-130.2）
  for (const [ru, rv] of [[113.8, -128.8], [116.0, -130.2]]) {
    pushSphere(bunGeos, 0.38, ru, 0.44, rv, 1.15, 0.95, 0.95);
    pushSphere(bunGeos, 0.28, ru + 0.28, 0.78, rv);
    pushSphere(bunGeos, 0.12, ru - 0.38, 0.42, rv); // 尾巴
    pushBox(bunGeos, 0.10, 0.42, 0.10, ru + 0.24, 1.14, rv - 0.12, 0.14);
    pushBox(bunGeos, 0.10, 0.42, 0.10, ru + 0.24, 1.14, rv + 0.12, -0.14);
    pushBox(accentPinkGeos, 0.05, 0.30, 0.05, ru + 0.28, 1.12, rv - 0.12, 0.14);
    pushBox(accentPinkGeos, 0.05, 0.30, 0.05, ru + 0.28, 1.12, rv + 0.12, -0.14);
  }

  // (d) 坐姿小棕熊（u=105.6, v=-131.6）
  const bu = 105.6, bv = -131.6;
  pushSphere(bearGeos, 0.48, bu, 0.56, bv, 1.0, 1.12, 0.96);
  pushSphere(bearGeos, 0.36, bu, 1.24, bv);
  pushSphere(bearGeos, 0.12, bu - 0.26, 1.56, bv);
  pushSphere(bearGeos, 0.12, bu + 0.26, 1.56, bv);
  pushSphere(bearGeos, 0.18, bu - 0.28, 0.24, bv + 0.42, 0.9, 0.85, 1.35);
  pushSphere(bearGeos, 0.18, bu + 0.28, 0.24, bv + 0.42, 0.9, 0.85, 1.35);

  // (e) 池塘三只小黄鸭（水面 u=93.2/-133.5, 96.4/-114.8 与池边草地 99.6/-126.5）
  for (const [du, dv, dy] of [[93.2, -133.5, 0.26], [96.4, -114.8, 0.26], [99.6, -126.5, 0.20]]) {
    pushSphere(duckGeos, 0.24, du, dy, dv, 1.25, 0.85, 0.95);
    pushSphere(duckGeos, 0.17, du + 0.22, dy + 0.24, dv);
    pushBox(accentPinkGeos, 0.18, 0.07, 0.12, du + 0.38, dy + 0.22, dv);
  }

  addMerged(yardGroup, eleGeos, skyBlueMat);
  addMerged(yardGroup, girGeos, sunnyYellowMat);
  addMerged(yardGroup, bunGeos, whiteTrim);
  addMerged(yardGroup, bearGeos, brownWoodMat);
  addMerged(yardGroup, duckGeos, sunnyYellowMat);
  addMerged(yardGroup, accentPinkGeos, pinkMat);
  addMerged(yardGroup, accentBrownGeos, darkBrownMat);

  // --- 9. 院内大树（还原卫星图东院两棵大冠树 + 西院北/西南围墙边乔木，InstancedMesh 合批且支持冬季落叶积雪） ---
  const treeSpecs = [
    // 东院草坪两棵标志性大树（紧贴北楼前与大门东侧）
    [175.5, -108.5, 5.2, 4.6, true],
    [150.0, -96.5, 4.8, 4.2, false],
    // 西院北围墙与西南树篱
    [93.0, -150.5, 3.6, 2.8, false],
    [104.0, -151.0, 3.8, 3.0, true],
    [119.5, -151.0, 3.6, 2.9, false],
    [129.0, -150.5, 3.4, 2.6, true],
    [92.0, -102.6, 3.4, 2.7, true],
    [104.5, -102.2, 3.2, 2.5, false],
  ];
  const blTreeTrunk = getBlenderTreeFullTrunkSync('tree_broadleaf_b');
  const blTree = getBlenderTreePartsSync('tree_broadleaf_b');
  const useBlTree = Boolean(blTreeTrunk && blTree?.crownGeo);
  const treeTrunkGeo = useBlTree
    ? blTreeTrunk
    : buildBranchTrunkGeometry({ trunkH: 3.1, trunkR: 0.22, baseY: 0, branches: 5, branchStartY: 2.2, branchLen: 1.4, seed: 231 });
  const treeCrownGeo = useBlTree ? blTree.crownGeo : buildBroadleafCanopyCardsGeo(232);
  const treeTrunkInst = new THREE.InstancedMesh(
    treeTrunkGeo,
    useBlTree ? getBarkMaterial('platanus', null, { vertexColors: true }) : getBarkMaterial('platanus'),
    treeSpecs.length
  );
  const treeCrownInst = new THREE.InstancedMesh(treeCrownGeo, getHeroFoliageMaterial('broadleaf', { color: '#587c44', deciduous: true }), treeSpecs.length);
  treeTrunkInst.castShadow = true;
  treeTrunkInst.frustumCulled = false;
  treeCrownInst.castShadow = true;
  treeCrownInst.receiveShadow = true;
  treeCrownInst.frustumCulled = false;
  const treeDummy = new THREE.Object3D();
  treeSpecs.forEach(([tu, tv, th], i) => {
    const sc = th / 5.2;
    treeDummy.position.set(tu, 0, tv);
    treeDummy.rotation.set(0, 0, 0);
    treeDummy.scale.setScalar(sc);
    treeDummy.updateMatrix();
    treeTrunkInst.setMatrixAt(i, treeDummy.matrix);
    treeCrownInst.setMatrixAt(i, treeDummy.matrix);
  });
  treeTrunkInst.instanceMatrix.needsUpdate = true;
  treeCrownInst.instanceMatrix.needsUpdate = true;
  yardGroup.add(treeTrunkInst, treeCrownInst);

  return { bodyMesh: northPart.bodyMesh, highlightMeshes, extraWallMat: creamWall };
}

// 6) 小型建筑组团（009、003、033移动营业厅、044浴室、单身教工宿舍）
export function buildJybMinorGroup(bGroup, ring, obb, mats, darkPortalMat, roofPbr, bName) {
  const darkRoof = getCachedSnowRoofMat('#2e3135', 0.90);
  const whiteTrim = getCachedSolidMat('#f2f3f0', 0.72);
  if (bName.includes('009')) {
    const H = 7.2;
    const whiteWall = cloneFacadeMat(mats.wallMat, '#f2f3f0', { cellWidth: 2.3, coolRatio: 0.40 });
    const part = createExtrudedPart(ring, null, 0.50, H, { ...mats, wallMat: whiteWall, roofCapMat: getCachedSnowRoofMat('#dce0e2', 0.86) });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, H - 0.10, 0.32, 0.36, whiteTrim));
    // 西南侧 1F 天蓝色金属坡顶小棚（估算尺寸）
    const shedMat = getCachedSnowRoofMat('#4b88c4', 0.42, 0.38);
    const sEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 6);
    if (sEdge) {
      const sg = makeEdgeGroup(sEdge);
      const shed = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.8, 2.6), whiteWall);
      shed.position.set(-sEdge.len * 0.24, 1.4, 1.3);
      const sRoof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.22, 3.0), shedMat);
      sRoof.position.set(-sEdge.len * 0.24, 2.95, 1.35);
      sRoof.rotation.x = 0.18;
      sg.add(shed, sRoof);
      bGroup.add(sg);
    }
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteWall };
  }
  if (bName.includes('003')) {
    const H = 10.4;
    const creamWall = cloneFacadeMat(mats.wallMat, '#ece9d2', { cellWidth: 2.2, coolRatio: 0.32 });
    const beanGreen = getCachedSolidMat('#6c9b84', 0.72);
    const darkGreen = getCachedSolidMat('#2d6148', 0.62);
    const part = createExtrudedPart(ring, null, 0.56, H, { ...mats, wallMat: creamWall, roofCapMat: darkRoof });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, H - 0.1, 0.34, 0.42, whiteTrim));
    const nEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 8);
    if (nEdge) {
      const ng = makeEdgeGroup(nEdge);
      const bGeos = [];
      for (const fy of [3.6, 7.0]) {
        pushBox(bGeos, nEdge.len * 0.88, 0.96, 0.16, 0, fy + 0.5, 1.05);
      }
      addMerged(ng, bGeos, beanGreen);
      const sGeos = [];
      for (const fy of [3.5, 6.9]) pushBox(sGeos, nEdge.len * 0.9, 0.22, 1.25, 0, fy, 0.6);
      addMerged(ng, sGeos, whiteTrim);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(nEdge.len * 0.88, 0.18, 1.6), darkGreen);
      awning.position.set(0, 10.1, 0.85);
      awning.rotation.x = 0.24;
      ng.add(awning);
      bGroup.add(ng);
    }
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: creamWall };
  }
  if (bName.includes('033')) {
    const H = 7.4;
    const whiteWall = cloneFacadeMat(mats.wallMat, '#eff0ec', { cellWidth: 2.3, coolRatio: 0.38 });
    const tanBand = getCachedSolidMat('#c8b08a', 0.78);
    const charRoof = getCachedSnowRoofMat('#33383e', 0.88);
    const part = createExtrudedPart(ring, null, 0.45, H, { ...mats, wallMat: whiteWall, roofCapMat: charRoof });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, 3.5, 0.32, 0.34, tanBand));
    bGroup.add(createPerimeterBand(ring, H - 0.1, 0.42, 0.48, charRoof));
    const front = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 6);
    if (front) {
      const fg = makeEdgeGroup(front);
      const shopSign = createSignMesh('校园通信营业厅', 'dorm_blue_plaque', 6.4, 0.92, { transparent: false });
      shopSign.position.set(0, 3.3, 0.24);
      fg.add(shopSign);
      bGroup.add(fg);
    }
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteWall };
  }
  if (bName.includes('044')) {
    const H = 8.0;
    const whiteWall = cloneFacadeMat(mats.wallMat, '#eeefec', { cellWidth: 1.8, coolRatio: 0.42 });
    const part = createExtrudedPart(ring, null, 0.52, H, { ...mats, wallMat: whiteWall, roofCapMat: darkRoof });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, H - 0.12, 0.42, 0.44, whiteTrim));
    const tankBox = addUvBox(bGroup, obb.cx, obb.cz, 4.6, 3.8, H, 2.2, whiteWall, darkRoof, whiteTrim);
    tankBox.rotation.y = -obb.angle;
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteWall };
  }
  // 单身教工宿舍（1F 4.6m 白抹灰 + 通长白方柱外廊 + 深灰小青瓦坡顶）
  const H = 4.6;
  const whiteWall = cloneFacadeMat(mats.wallMat, '#f0f1ee', { cellWidth: 2.2, coolRatio: 0.36 });
  const tileMat = getCachedTileRoofMat('#464c52', roofPbr);
  const part = createExtrudedPart(ring, null, 0.42, H, { ...mats, wallMat: whiteWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  const roof = createPolygonHipRoof(ring, obb, 1.95, tileMat);
  roof.position.y = H + 0.05;
  bGroup.add(roof);
  const south = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14);
  if (south) {
    const sg = makeEdgeGroup(south);
    const colGeos = [];
    for (let x = -south.len * 0.44; x <= south.len * 0.44; x += 3.2) {
      pushBox(colGeos, 0.28, 3.2, 0.28, x, 1.6, 1.35);
    }
    pushBox(colGeos, south.len * 0.9, 0.22, 1.6, 0, 3.3, 0.78);
    addMerged(sg, colGeos, whiteTrim);
    bGroup.add(sg);
  }
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh, roof], extraWallMat: whiteWall };
}

// 7) 宿舍与公寓组团（030/031/041/042/043 6F 姜黄窗下带、032 5F、教工宿舍 14/15/19/20 4F 太阳能、工专 9 幢 3F、曙光西苑 53–64 5F）
export function buildJybDormGroup(bGroup, ring, obb, mats, darkPortalMat, bName) {
  const whiteTrim = getCachedSolidMat('#f2f3f0', 0.74);
  const darkRoof = getCachedSnowRoofMat('#34383d', 0.90);
  const solarMat = getCachedSolidMat('#284b76', 0.30, 0.55);
  const solarFrameMat = getCachedSolidMat('#cbd2d8', 0.42, 0.50);

  if (bName.includes('032')) {
    const H = 17.2;
    const whiteWall = cloneFacadeMat(mats.wallMat, '#f2f3f0', { cellWidth: 2.3, coolRatio: 0.38 });
    const yellowBand = getCachedSolidMat('#cfa94e', 0.76);
    const greyLine = getCachedSolidMat('#b4b8ba', 0.78);
    const part = createExtrudedPart(ring, null, 0.62, H, { ...mats, wallMat: whiteWall, roofCapMat: darkRoof });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    for (let fl = 1; fl <= 4; fl += 1) {
      bGroup.add(createPerimeterBand(ring, fl * 3.35, 0.18, 0.24, greyLine));
    }
    bGroup.add(createPerimeterBand(ring, H - 0.12, 0.48, 0.32, whiteTrim));
    const sWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14);
    if (sWall) {
      const sg = makeEdgeGroup(sWall);
      const yGeos = [];
      for (let fl = 1; fl <= 4; fl += 1) pushBox(yGeos, sWall.len * 0.78, 0.78, 0.30, 0, fl * 3.35 + 0.45, 0.16);
      addMerged(sg, yGeos, yellowBand);
      bGroup.add(sg);
    }
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteWall };
  }

  if (bName.includes('030') || bName.includes('031') || bName.includes('041') || bName.includes('042') || bName.includes('043')) {
    const H = 20.4;
    const whiteWall = cloneFacadeMat(mats.wallMat, '#f3f4f1', { cellWidth: 2.3, coolRatio: 0.38 });
    const baseBrick = getCachedSolidMat('#b6ad96', 0.84);
    const mustardBand = getCachedSolidMat('#cfa94e', 0.76);
    const topGroove = getCachedSolidMat('#7d8286', 0.82);
    const part = createExtrudedPart(ring, null, 0.68, H, { ...mats, wallMat: whiteWall, roofCapMat: darkRoof, plinthMat: baseBrick });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, 0.68, 0.42, 0.20, baseBrick));
    for (let fl = 1; fl <= 5; fl += 1) {
      bGroup.add(createPerimeterBand(ring, fl * 3.32 + 0.3, 0.56, 0.22, mustardBand));
    }
    bGroup.add(createPerimeterBand(ring, H - 0.52, 0.22, 0.28, topGroove));
    bGroup.add(createPerimeterBand(ring, H - 0.10, 0.52, 0.34, whiteTrim));

    // 合批外挑白色空调板（南立面）
    const south = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 14);
    if (south) {
      const sg = makeEdgeGroup(south);
      const acGeos = [];
      for (let x = -south.len * 0.42; x <= south.len * 0.42; x += 6.2) {
        for (let fl = 1; fl <= 5; fl += 1) {
          pushBox(acGeos, 0.96, 0.14, 0.52, x, fl * 3.32 + 0.08, 0.28);
        }
      }
      addMerged(sg, acGeos, whiteTrim);
      if (bName.includes('041')) {
        const plaque = createSignMesh('41 学生公寓', 'dorm_blue_plaque', 2.8, 0.72, { transparent: false });
        plaque.position.set(0, 3.2, 0.28);
        sg.add(plaque);
      }
      bGroup.add(sg);
    }
    // 端墙外凸姜黄色封闭玻璃楼梯间（估算）
    const end = findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 8) || findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 8);
    if (end) {
      const eg = makeEdgeGroup(end);
      const stairBox = new THREE.Mesh(new THREE.BoxGeometry(3.2, H + 1.0, 1.3), mustardBand);
      stairBox.position.set(0, (H + 1.0) * 0.5, 0.65);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.6, H - 2.4, 0.16), darkPortalMat);
      glass.position.set(0, H * 0.5 + 0.4, 1.30);
      eg.add(stairBox, glass);
      bGroup.add(eg);
    }
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteWall };
  }

  if (bName.includes('教工宿舍')) {
    const H = 12.6;
    const greyWall = cloneFacadeMat(mats.wallMat, '#a6a095', { cellWidth: 2.3, coolRatio: 0.26 });
    const part = createExtrudedPart(ring, null, 0.58, H, { ...mats, wallMat: greyWall, roofCapMat: getCachedSnowRoofMat('#44474a', 0.90) });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, H - 0.10, 0.34, 0.38, getCachedSolidMat('#8c867b', 0.86)));
    // 屋顶两排明亮蓝硅太阳能热水器阵列 + 银色圆柱水箱（合批，提高屋面可见度）
    const pvMat = getCachedSolidMat('#2b72c8', 0.24, 0.45);
    const panelGeos = [];
    const tankGeos = [];
    const c = Math.cos(obb.angle);
    const s = Math.sin(obb.angle);
    for (const lzOff of [-obb.width * 0.20, obb.width * 0.18]) {
      for (let lx = -obb.length * 0.36; lx <= obb.length * 0.36; lx += 4.6) {
        const wx = obb.cx + lx * c - lzOff * s;
        const wz = obb.cz + lx * s + lzOff * c;
        pushBox(panelGeos, 2.2, 0.14, 1.75, wx, H + 1.15, wz, 0.52, -obb.angle);
        const tk = new THREE.CylinderGeometry(0.24, 0.24, 1.85, 10);
        tk.rotateZ(Math.PI * 0.5);
        tk.rotateY(-obb.angle);
        tk.translate(wx - (-0.82) * s, H + 1.72, wz + (-0.82) * c);
        tankGeos.push(tk);
      }
    }
    addMerged(bGroup, panelGeos, pvMat);
    addMerged(bGroup, tankGeos, solarFrameMat);
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: greyWall };
  }

  if (bName.includes('工专宿舍')) {
    const H = 10.2;
    const khakiWall = cloneFacadeMat(mats.wallMat, '#b2a896', { cellWidth: 2.2, coolRatio: 0.26 });
    const part = createExtrudedPart(ring, null, 0.52, H, { ...mats, wallMat: khakiWall, roofCapMat: darkRoof });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, H - 0.08, 0.22, 0.58, khakiWall));
    return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: khakiWall };
  }

  // 曙光西苑53–64（5F 16.0m 暖赭黄平顶住宅 + 屋顶太阳能 + 南檐白瓷三角饰顶）
  const H = 16.0;
  const ochreWall = cloneFacadeMat(mats.wallMat, '#c8b076', { cellWidth: 2.4, coolRatio: 0.24 });
  const part = createExtrudedPart(ring, null, 0.58, H, { ...mats, wallMat: ochreWall, roofCapMat: getCachedSnowRoofMat('#504e48', 0.88) });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.12, 0.44, 0.36, whiteTrim));
  const sEdge = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 12);
  if (sEdge) {
    const sg = makeEdgeGroup(sEdge);
    const tri = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.4, 3), whiteTrim);
    tri.rotation.y = Math.PI * 0.5;
    tri.scale.set(0.32, 1, 1.2);
    tri.position.set(0, H + 0.65, 0.12);
    sg.add(tri);
    bGroup.add(sg);
  }
  const panelGeos = [];
  const c = Math.cos(obb.angle);
  const s = Math.sin(obb.angle);
  for (let lx = -obb.length * 0.34; lx <= obb.length * 0.34; lx += 6.2) {
    const wx = obb.cx + lx * c;
    const wz = obb.cz + lx * s;
    pushBox(panelGeos, 2.2, 0.14, 1.7, wx, H + 1.15, wz, 0.52, -obb.angle);
  }
  addMerged(bGroup, panelGeos, getCachedSolidMat('#2b72c8', 0.24, 0.45));
  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: ochreWall };
}
