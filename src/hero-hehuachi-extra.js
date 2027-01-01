// 荷花池校区补全精雕模块（对照官方电子地图实景图与 2.5D 仿真底图，全 4 立面统一处理）：
// 1) 007 / 008教师公寓（5F 平顶干粘石凹凸阳光阳台 + 灰泥墙 + 南向宣传栏）
// 2) 009点式楼（6F 暖米黄砖勒脚 + 白瓷砖阶梯女儿墙 + 4 跨挑出外廊阳台）
// 3) 010教育超市（1F 平顶白墙灰勒脚 + 自西向东联通/移动/教育超市 NO.72/BQ 饮品店四联门头）
// 4) 011食堂锅炉房及办公室（东栋 2F 白瓷砖开水房 + 西栋 2F 锅炉房及办公室，深灰双坡顶）
// 5) 运输中心办公楼（2F 平顶 + 东南角外廊“扬州大学票务中心”蓝白招牌）
// 6) 运输中心驾校 / 仓库 / 修理厂（1F 奶白粉墙砖红陶瓦双坡顶，驾校东北端局部深灰瓦补片与卷帘门）
// 7) 019体育器材室（2F 浅灰白平顶瓷砖楼 + 器材双开铁门，依据 2.5D 底图估算）
import * as THREE from 'three';
import { addExtraRect } from './extra-solids.js';
import {
  getHehuachiPebbledashTexture,
  getReflectiveWindowTexture,
} from './textures.js';
import {
  addMerged,
  applyRoofSnow,
  createExtrudedPart,
  createGableRoof,
  createPerimeterBand,
  createSignMesh,
  findWallEdgeFacing,
  getCachedSolidMat,
  getCachedTileRoofMat,
  pushBox,
  getCachedSnowRoofMat,
} from './hero-helpers.js';

// OBB 局部坐标方向对齐助手：组 rotation.y = -obb.angle
// local +X -> world (cos(a), sin(a)), local +Z -> world (-sin(a), cos(a))
function getObbFace(obb, dx, dz) {
  const ca = Math.cos(obb.angle);
  const sa = Math.sin(obb.angle);
  const dotX = ca * dx + sa * dz;
  const dotZ = -sa * dx + ca * dz;
  if (Math.abs(dotX) >= Math.abs(dotZ)) {
    return {
      axis: 'x',
      sign: dotX >= 0 ? 1 : -1,
      halfDepth: obb.length * 0.5,
      span: obb.width,
      rotY: dotX >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
    };
  }
  return {
    axis: 'z',
    sign: dotZ >= 0 ? 1 : -1,
    halfDepth: obb.width * 0.5,
    span: obb.length,
    rotY: dotZ >= 0 ? 0 : Math.PI,
  };
}

// 细颗粒水泥拉毛/干粘石纹理缓存（避免 getStoneTexture 的大波点伪影）
const _finePlasterCache = new Map();
function getFinePlasterTex(hex = '#c7c3ba', grain = 16, seedInit = 1337, tileLines = 0) {
  const key = `${hex}|${grain}|${seedInit}|${tileLines}`;
  if (_finePlasterCache.has(key)) return _finePlasterCache.get(key);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);
  const img = ctx.getImageData(0, 0, 256, 256);
  const d = img.data;
  let seed = seedInit;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < d.length; i += 4) {
    const g = (rand() - 0.5) * grain;
    d[i] = Math.max(0, Math.min(255, d[i] + g));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + g - 0.5));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + g - 1));
  }
  ctx.putImageData(img, 0, 0);
  if (tileLines > 0) {
    ctx.strokeStyle = 'rgba(110, 108, 104, 0.22)';
    ctx.lineWidth = 1.5;
    const step = 256 / tileLines;
    for (let i = 0; i < tileLines; i += 1) {
      const p = Math.round(i * step);
      ctx.beginPath();
      ctx.moveTo(0, p); ctx.lineTo(256, p);
      ctx.moveTo(p, 0); ctx.lineTo(p, 256);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.userData.shared = true;
  _finePlasterCache.set(key, tex);
  return tex;
}

function makeFineWallMat(hex, { roughness = 0.88, grain = 16, seed = 1337, tileLines = 0 } = {}) {
  const mat = new THREE.MeshStandardMaterial({
    map: getFinePlasterTex(hex, grain, seed, tileLines),
    roughness,
    metalness: 0.02,
  });
  mat.userData.shared = true;
  return mat;
}

function makeGlassMat(hex = '#486c82', roughness = 0.18, metalness = 0.36) {
  const mat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture(hex),
    color: '#d4e4ee',
    roughness,
    metalness,
  });
  mat.userData.shared = true;
  return mat;
}

function makeFlatRoofCapMat(hex = '#9ea3a8') {
  const mat = applyRoofSnow(new THREE.MeshStandardMaterial({
    color: hex,
    roughness: 0.88,
    metalness: 0.03,
  }), { minUp: 0.55, maxUp: 0.85, strength: 0.92 });
  mat.userData.shared = true;
  return mat;
}

function placeOnFace(arr, face, u, y, dOff, w, h, t) {
  if (face.axis === 'z') {
    pushBox(arr, w, h, t, u, y, face.sign * (face.halfDepth + dOff));
  } else {
    pushBox(arr, t, h, w, face.sign * (face.halfDepth + dOff), y, u);
  }
}

function placeMeshOnFace(mesh, face, u, y, dOff) {
  if (face.axis === 'z') {
    mesh.position.set(u, y, face.sign * (face.halfDepth + dOff));
  } else {
    mesh.position.set(face.sign * (face.halfDepth + dOff), y, u);
  }
  mesh.rotation.y = face.rotY;
  return mesh;
}

function makeEdgeGroup(wall) {
  const g = new THREE.Group();
  g.position.set(wall.mx, 0, wall.mz);
  g.rotation.y = Math.atan2(wall.nx, wall.nz);
  return g;
}

function addTiledBandAndCoping(bGroup, ring, totalH, bandYList, bandMat, copingMat) {
  for (const by of bandYList) {
    bGroup.add(createPerimeterBand(ring, by, 0.24, 0.16, bandMat));
  }
  bGroup.add(createPerimeterBand(ring, totalH - 0.18, 0.36, 0.34, copingMat));
}

// 1) 荷花池 007 / 008 教师公寓（对照 BV1tq 01:55 & 2024 BV1q 航拍：5F 白底黑灰斑点干粘石预制墙板 + 深色防水平顶 + 3 座梯间出屋面小房 + 北侧 3 处内凹楼梯间与凹阳台）
export function buildHehuachiFacultyApt(bGroup, ring, obb, mats, darkPortalMat, { code = '007' } = {}) {
  const plinthH = 0.72; // 估算
  const floorH = 3.0; // 估算：5F × 3.0m
  const H = floorH * 5;
  const totalH = plinthH + H;
  const pdTex = getHehuachiPebbledashTexture();
  const pebbledashWallMat = new THREE.MeshStandardMaterial({
    map: pdTex,
    roughness: 0.90,
    metalness: 0.02,
  });
  pebbledashWallMat.userData.shared = true;
  const pebbledashMat = makeFineWallMat('#dad6cd', { grain: 28, seed: 2008 });
  const plinthMat = getCachedSolidMat('#8e8d87', 0.90);
  const trimMat = getCachedSolidMat('#d2cec6', 0.80);
  const frameMat = getCachedSolidMat('#eef1f3', 0.56, 0.15);
  const acMat = getCachedSolidMat('#eceee9', 0.58, 0.12);
  const pipeMat = getCachedSolidMat('#e8eaec', 0.52);
  const grilleMat = getCachedSolidMat('#5b6168', 0.48, 0.28);
  const recessVoidMat = getCachedSolidMat('#394048', 0.88);
  const glassMat = makeGlassMat('#5c8aa8', 0.16, 0.26);
  const roofCapMat = makeFlatRoofCapMat('#383d42');
  const whiteReflectMat = makeFlatRoofCapMat('#aeb5bc');

  const part = createExtrudedPart(ring, null, plinthH, totalH, {
    ...mats, wallMat: pebbledashWallMat, plinthMat, roofCapMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  addTiledBandAndCoping(bGroup, ring, totalH,
    [plinthH + 3.0, plinthH + 6.0, plinthH + 9.0, plinthH + 12.0], trimMat, trimMat);
  bGroup.add(createPerimeterBand(ring, totalH - 0.10, 0.28, 0.62, trimMat));

  const grp = new THREE.Group();
  grp.position.set(obb.cx, 0, obb.cz);
  grp.rotation.y = -obb.angle;

  const southFace = getObbFace(obb, 0, 1);
  const northFace = getObbFace(obb, 0, -1);
  const eastFace = getObbFace(obb, 1, 0);
  const westFace = getObbFace(obb, -1, 0);

  // 008 西半幅亮白反光防水卷材涂层 + 3 座屋顶楼梯间出屋面小房（估算）
  if (code === '008') {
    const westSign = Math.cos(obb.angle) >= 0 ? -1 : 1;
    const coat = new THREE.Mesh(new THREE.BoxGeometry(obb.length * 0.46, 0.10, obb.width * 0.86), whiteReflectMat);
    coat.position.set(westSign * obb.length * 0.23, totalH + 0.06, 0);
    coat.receiveShadow = true;
    grp.add(coat);
  }
  const pentGeos = [];
  const sSpan = southFace.span;
  const stackUs = [-sSpan * 0.30, 0, sSpan * 0.30];
  for (const pu of stackUs) {
    if (northFace.axis === 'z') {
      pushBox(pentGeos, 4.0, 2.25, 3.6, pu, totalH + 1.12, northFace.sign * (northFace.halfDepth * 0.32));
      pushBox(pentGeos, 4.3, 0.20, 3.9, pu, totalH + 2.30, northFace.sign * (northFace.halfDepth * 0.32));
    } else {
      pushBox(pentGeos, 3.6, 2.25, 4.0, northFace.sign * (northFace.halfDepth * 0.32), totalH + 1.12, pu);
      pushBox(pentGeos, 3.9, 0.20, 4.3, northFace.sign * (northFace.halfDepth * 0.32), totalH + 2.30, pu);
    }
  }
  addMerged(grp, pentGeos, trimMat);

  const bayGeos = [];
  const trimGeos = [];
  const glassGeos = [];
  const frameGeos = [];
  const acGeos = [];
  const pipeGeos = [];
  const grilleGeos = [];
  const voidGeos = [];

  for (const su of stackUs) {
    for (let fl = 0; fl < 5; fl += 1) {
      const fy = plinthH + fl * floorH;
      placeOnFace(trimGeos, southFace, su, fy + 0.08, 0.62, 5.4, 0.18, 1.24);
      placeOnFace(bayGeos, southFace, su, fy + 0.62, 0.58, 5.2, 0.96, 1.16);
      placeOnFace(frameGeos, southFace, su, fy + 1.82, 0.58, 5.1, 1.48, 1.10);
      placeOnFace(glassGeos, southFace, su, fy + 1.82, 0.62, 4.82, 1.28, 1.06);
      for (const mu of [-1.6, 0, 1.6]) {
        placeOnFace(frameGeos, southFace, su + mu, fy + 1.82, 1.15, 0.10, 1.46, 0.10);
      }
      if (fl === 0) {
        placeOnFace(grilleGeos, southFace, su, fy + 1.82, 1.18, 4.9, 1.32, 0.08);
      }
      if ((fl + (su > 0 ? 1 : 0)) % 2 === 1) {
        placeOnFace(acGeos, southFace, su + 2.95, fy + 1.0, 0.28, 0.72, 0.50, 0.30);
      }
    }
    placeOnFace(pipeGeos, southFace, su - 2.95, plinthH + H * 0.5, 0.18, 0.12, H, 0.12);
  }
  for (const wu of [-sSpan * 0.44, -sSpan * 0.15, sSpan * 0.15, sSpan * 0.44]) {
    for (let fl = 0; fl < 5; fl += 1) {
      const fy = plinthH + fl * floorH;
      placeOnFace(frameGeos, southFace, wu, fy + 1.55, 0.08, 1.65, 1.45, 0.14);
      placeOnFace(glassGeos, southFace, wu, fy + 1.55, 0.12, 1.42, 1.24, 0.10);
      if (fl === 0) placeOnFace(grilleGeos, southFace, wu, fy + 1.55, 0.18, 1.46, 1.28, 0.06);
    }
  }

  // 北立面：3 处内凹深阴影楼梯间开间 + 两侧凹阳台窗
  for (const nu of stackUs) {
    for (let fl = 0; fl < 5; fl += 1) {
      const fy = plinthH + fl * floorH;
      placeOnFace(voidGeos, northFace, nu, fy + 1.45, 0.05, 2.25, 2.55, 0.14);
      placeOnFace(frameGeos, northFace, nu, fy + 1.55, 0.10, 1.85, 1.38, 0.10);
      placeOnFace(glassGeos, northFace, nu, fy + 1.55, 0.13, 1.62, 1.18, 0.08);
      placeOnFace(acGeos, northFace, nu + 1.75, fy + 1.0, 0.24, 0.70, 0.48, 0.28);
    }
    placeOnFace(pipeGeos, northFace, nu - 1.7, plinthH + H * 0.5, 0.16, 0.12, H, 0.12);
  }
  for (const wu of [-sSpan * 0.43, -sSpan * 0.15, sSpan * 0.15, sSpan * 0.43]) {
    for (let fl = 0; fl < 5; fl += 1) {
      const fy = plinthH + fl * floorH;
      placeOnFace(voidGeos, northFace, wu, fy + 1.48, 0.04, 2.9, 2.35, 0.12);
      placeOnFace(frameGeos, northFace, wu, fy + 1.55, 0.10, 2.4, 1.42, 0.10);
      placeOnFace(glassGeos, northFace, wu, fy + 1.55, 0.13, 2.15, 1.22, 0.08);
    }
  }

  placeOnFace(pipeGeos, eastFace, eastFace.span * 0.36, plinthH + H * 0.5, 0.18, 0.12, H, 0.12);
  placeOnFace(pipeGeos, westFace, -westFace.span * 0.36, plinthH + H * 0.5, 0.18, 0.12, H, 0.12);
  const plate = createSignMesh(`${code}|教师公寓`, 'yzu_plate_hhc', 1.35, 0.85, { transparent: false });
  placeMeshOnFace(plate, eastFace, (southFace.sign > 0 ? 1 : -1) * (eastFace.span * 0.30), 2.55, 0.14);
  grp.add(plate);

  const boardRedMat = getCachedSolidMat('#b2332a', 0.72);
  const boardYellowMat = getCachedSolidMat('#e8c964', 0.76);
  const boardGeos = [];
  const innerGeos = [];
  for (const bu of [-sSpan * 0.20, sSpan * 0.20]) {
    placeOnFace(boardGeos, southFace, bu, 1.35, 2.05, 3.6, 2.1, 0.16);
    placeOnFace(innerGeos, southFace, bu, 1.38, 2.15, 3.25, 1.45, 0.06);
  }
  addMerged(grp, boardGeos, boardRedMat);
  addMerged(grp, innerGeos, boardYellowMat, { castShadow: false });

  addMerged(grp, bayGeos, pebbledashMat);
  addMerged(grp, trimGeos, trimMat);
  addMerged(grp, voidGeos, recessVoidMat, { castShadow: false });
  addMerged(grp, frameGeos, frameMat, { castShadow: false });
  addMerged(grp, glassGeos, glassMat, { castShadow: false });
  addMerged(grp, acGeos, acMat);
  addMerged(grp, pipeGeos, pipeMat, { castShadow: false });
  addMerged(grp, grilleGeos, grilleMat, { castShadow: false });
  bGroup.add(grp);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: pebbledashWallMat };
}

// 2) 荷花池 009点式楼（6F 暖米黄砖勒脚 + 浅灰白横贴瓷砖 + 4 跨外廊阳台 + 阶梯女儿墙 + SE 楼牌）
export function buildHehuachiPointApt009(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 1.15; // 估算：1F 暖米黄竖砖勒脚
  const floorH = 2.95; // 估算：6F × 2.95m
  const H = floorH * 6;
  const totalH = plinthH + H;
  const tileMat = makeFineWallMat('#e3e5e6', { grain: 10, seed: 2009, tileLines: 8 });
  const tanPlinthMat = getCachedSolidMat('#c8b090', 0.86);
  const darkTrimMat = getCachedSolidMat('#6b6e72', 0.80);
  const woodDoorMat = getCachedSolidMat('#5b3a29', 0.72);
  const creamDoorMat = getCachedSolidMat('#e9e2d2', 0.76);
  const frameMat = getCachedSolidMat('#eef0f2', 0.48, 0.25);
  const railMat = getCachedSolidMat('#bfc6cc', 0.35, 0.62);
  const acMat = getCachedSolidMat('#eceee9', 0.58, 0.12);
  const glassMat = makeGlassMat('#56829e', 0.16, 0.28);
  const roofCapMat = makeFlatRoofCapMat('#383d42');
  const redParapetMat = getCachedSolidMat('#c43a2f', 0.72);
  const solarMat = getCachedSolidMat('#1e2a38', 0.34, 0.26);

  const part = createExtrudedPart(ring, null, plinthH, totalH, {
    ...mats, wallMat: tileMat, plinthMat: tanPlinthMat, roofCapMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, totalH - 0.18, 0.56, 0.38, redParapetMat));

  const grp = new THREE.Group();
  grp.position.set(obb.cx, 0, obb.cz);
  grp.rotation.y = -obb.angle;

  const southFace = getObbFace(obb, 0, 1);
  const northFace = getObbFace(obb, 0, -1);
  const eastFace = getObbFace(obb, 1, 0);
  const westFace = getObbFace(obb, -1, 0);

  const wallGeos = [];
  const frameGeos = [];
  const glassGeos = [];
  const railGeos = [];
  const doorWoodGeos = [];
  const doorCreamGeos = [];
  const acGeos = [];
  const rampGeos = [];

  placeOnFace(wallGeos, eastFace, 0, plinthH + H + 0.55, -0.45, eastFace.span * 0.96, 1.1, 0.9);

  const bays = 4;
  const usable = Math.max(10, southFace.span - 2.4);
  const pitch = usable / bays;
  for (let bi = 0; bi < bays; bi += 1) {
    const bu = -usable * 0.5 + (bi + 0.5) * pitch;
    for (let fl = 1; fl < 6; fl += 1) {
      const fy = plinthH + fl * floorH;
      placeOnFace(wallGeos, southFace, bu, fy + 0.08, 0.56, pitch - 0.28, 0.16, 1.12);
      placeOnFace(wallGeos, southFace, bu, fy + 0.62, 1.06, pitch - 0.28, 0.96, 0.16);
      placeOnFace(railGeos, southFace, bu, fy + 1.24, 1.08, pitch - 0.34, 0.06, 0.06);
      placeOnFace(frameGeos, southFace, bu, fy + 1.56, 0.10, pitch * 0.72, 1.85, 0.14);
      placeOnFace(glassGeos, southFace, bu, fy + 1.56, 0.14, pitch * 0.66, 1.65, 0.10);
      if (bi % 2 === 1 && fl % 2 === 1) {
        placeOnFace(acGeos, southFace, bu + pitch * 0.32, fy + 1.05, 0.30, 0.68, 0.48, 0.28);
      }
    }
    placeOnFace(wallGeos, southFace, bu - pitch * 0.5, plinthH + floorH * 3.5, 0.56, 0.32, floorH * 5, 1.12);
  }
  placeOnFace(wallGeos, southFace, usable * 0.5, plinthH + floorH * 3.5, 0.56, 0.32, floorH * 5, 1.12);

  placeOnFace(doorWoodGeos, southFace, 1.2, 1.35, 0.12, 2.2, 2.45, 0.18);
  placeOnFace(rampGeos, southFace, 1.2, 0.14, 1.05, 3.2, 0.28, 1.8);
  for (const cu of [-6.8, -3.6, 5.2]) {
    placeOnFace(doorCreamGeos, southFace, cu, 1.25, 0.10, 1.15, 2.15, 0.14);
  }
  for (const wu of [-8.8, -5.2, -1.6, 3.4, 7.6]) {
    placeOnFace(frameGeos, southFace, wu, 1.95, 0.08, 1.5, 1.25, 0.14);
    placeOnFace(glassGeos, southFace, wu, 1.95, 0.12, 1.3, 1.05, 0.10);
  }

  const sShift = (southFace.sign > 0 ? 1 : -1) * (eastFace.span * 0.22);
  for (let fl = 0; fl < 6; fl += 1) {
    const fy = plinthH + fl * floorH + 1.55;
    placeOnFace(frameGeos, eastFace, sShift, fy, 0.08, 1.65, 1.55, 0.14);
    placeOnFace(glassGeos, eastFace, sShift, fy, 0.12, 1.42, 1.32, 0.10);
  }
  placeOnFace(frameGeos, eastFace, -sShift, 1.95, 0.08, 1.5, 1.35, 0.14);
  placeOnFace(glassGeos, eastFace, -sShift, 1.95, 0.12, 1.3, 1.15, 0.10);
  placeOnFace(acGeos, eastFace, 0, 2.15, 0.24, 0.72, 0.50, 0.30);

  for (let bi = 0; bi < bays; bi += 1) {
    const bu = -usable * 0.5 + (bi + 0.5) * pitch;
    for (let fl = 0; fl < 6; fl += 1) {
      const fy = plinthH + fl * floorH + 1.55;
      placeOnFace(frameGeos, northFace, bu, fy, 0.08, 2.2, 1.48, 0.14);
      placeOnFace(glassGeos, northFace, bu, fy, 0.12, 1.95, 1.28, 0.10);
    }
  }
  for (let fl = 0; fl < 6; fl += 1) {
    const fy = plinthH + fl * floorH + 1.55;
    placeOnFace(frameGeos, westFace, 0, fy, 0.08, 1.85, 1.55, 0.14);
    placeOnFace(glassGeos, westFace, 0, fy, 0.12, 1.62, 1.32, 0.10);
  }
  // 西北角 2F–6F 挑空转角阳台（对照 2024 BV1q 航拍）
  const nwShift = (northFace.sign > 0 ? 1 : -1) * (westFace.span * 0.28);
  for (let fl = 1; fl < 6; fl += 1) {
    const fy = plinthH + fl * floorH;
    placeOnFace(wallGeos, westFace, nwShift, fy + 0.08, 0.62, 3.2, 0.18, 1.24);
    placeOnFace(railGeos, westFace, nwShift, fy + 1.04, 1.18, 3.1, 0.08, 0.08);
    placeOnFace(wallGeos, westFace, nwShift, fy + 0.52, 1.18, 3.1, 0.80, 0.10);
  }
  // 屋顶黑色太阳能集热板阵列（面向正南倾斜）
  const solarGeos = [];
  for (const sx of [-obb.length * 0.26, 0, obb.length * 0.26]) {
    for (const sz of [-obb.width * 0.20, obb.width * 0.18]) {
      const panel = new THREE.BoxGeometry(3.4, 0.10, 1.85);
      panel.rotateX(0.45);
      panel.translate(sx, totalH + 0.72, sz);
      solarGeos.push(panel);
    }
  }
  addMerged(grp, solarGeos, solarMat);

  const plate = createSignMesh('009|点式楼', 'yzu_plate_hhc', 1.35, 0.85, { transparent: false });
  placeMeshOnFace(plate, southFace, southFace.span * 0.44, 2.75, 0.16);
  grp.add(plate);

  addMerged(grp, wallGeos, tileMat);
  addMerged(grp, frameGeos, frameMat, { castShadow: false });
  addMerged(grp, glassGeos, glassMat, { castShadow: false });
  addMerged(grp, railGeos, railMat, { castShadow: false });
  addMerged(grp, doorWoodGeos, woodDoorMat);
  addMerged(grp, doorCreamGeos, creamDoorMat);
  addMerged(grp, acGeos, acMat);
  addMerged(grp, rampGeos, darkTrimMat, { castShadow: false });
  bGroup.add(grp);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: tileMat };
}

// 3) 荷花池 010教育超市（对照 2024 BV1q 4K 航拍 & DY7311：1F 鲜红单坡彩钢顶 + 白高女儿墙 + 北窄黑天沟 + 自西向东 5 联商户：电信 / 联通 / 移动 / 教育超市 / 瑞幸咖啡）
export function buildHehuachiSupermarket010(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.55; // 估算：中灰水泥油漆勒脚
  const H = 4.25; // 估算：含高耸门头女儿墙共 4.8m
  const totalH = plinthH + H;
  const whiteMat = makeFineWallMat('#eeefec', { grain: 10, seed: 2010 });
  const greyPlinthMat = getCachedSolidMat('#868a8e', 0.88);
  const darkFrameMat = getCachedSolidMat('#3d4248', 0.48, 0.26);
  const luckinBlueMat = getCachedSolidMat('#172952', 0.44, 0.24);
  const glassMat = makeGlassMat('#4b738c', 0.15, 0.26);
  const canopyGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#b8d4de', roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.58, side: THREE.DoubleSide,
  });
  canopyGlassMat.userData.shared = true;
  const steelMat = getCachedSolidMat('#c8cfd4', 0.34, 0.28);
  const redSlopeMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    color: '#c1372c',
    roughness: 0.58,
    metalness: 0.14,
  }), { minUp: 0.50, maxUp: 0.85, strength: 0.92 });
  redSlopeMat.userData.shared = true;
  const gutterBlackMat = getCachedSolidMat('#282d32', 0.65, 0.22);
  const roofCapMat = makeFlatRoofCapMat('#a6aaae');

  const part = createExtrudedPart(ring, null, plinthH, totalH, {
    ...mats, wallMat: whiteMat, plinthMat: greyPlinthMat, roofCapMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, totalH - 0.16, 0.22, 0.22, greyPlinthMat));

  const grp = new THREE.Group();
  grp.position.set(obb.cx, 0, obb.cz);
  grp.rotation.y = -obb.angle;

  const southFace = getObbFace(obb, 0, 1);
  const northFace = getObbFace(obb, 0, -1);
  const eastFace = getObbFace(obb, 1, 0);
  const westFace = getObbFace(obb, -1, 0);

  // 向南倾斜鲜红单坡彩钢屋顶 + 东/西/北三面白色高女儿墙 + 北缘窄黑天沟
  const slopeSign = southFace.sign; // 屋面向南低
  const slopeRoof = new THREE.Mesh(new THREE.BoxGeometry(obb.length - 0.6, 0.18, obb.width + 0.5), redSlopeMat);
  slopeRoof.position.set(0, totalH + 0.58, 0);
  slopeRoof.rotation.x = slopeSign * 0.16;
  slopeRoof.castShadow = true;
  slopeRoof.receiveShadow = true;
  grp.add(slopeRoof);
  const parapetGeos = [];
  pushBox(parapetGeos, obb.length, 1.28, 0.36, 0, totalH + 0.64, northFace.sign * (obb.width * 0.5 - 0.16));
  pushBox(parapetGeos, 0.36, 1.28, obb.width, -obb.length * 0.5 + 0.16, totalH + 0.64, 0);
  pushBox(parapetGeos, 0.36, 1.28, obb.width, obb.length * 0.5 - 0.16, totalH + 0.64, 0);
  addMerged(grp, parapetGeos, whiteMat);
  const gutter = new THREE.Mesh(new THREE.BoxGeometry(obb.length - 0.5, 0.18, 0.38), gutterBlackMat);
  gutter.position.set(0, totalH + 1.16, northFace.sign * (obb.width * 0.5 - 0.52));
  grp.add(gutter);

  const ca = Math.cos(obb.angle);
  const eastSign = ca >= 0 ? 1 : -1;
  const totalL = southFace.span;

  const shops = [
    { u0: -0.50, u1: -0.34, style: 'hhc_shop_telecom', label: '中国电信 5G' },
    { u0: -0.34, u1: -0.18, style: 'hhc_shop_unicom', label: '中国联通' },
    { u0: -0.18, u1: -0.02, style: 'hhc_shop_mobile', label: '中国移动 5G+' },
    { u0: -0.02, u1: 0.34, style: 'hhc_supermarket_yellow', label: '教育超市荷花池校区店', doubleDoor: true },
    { u0: 0.34, u1: 0.50, style: 'hhc_shop_luckin', label: 'luckin coffee', darkBlue: true },
  ];

  const frameGeos = [];
  const luckinFrameGeos = [];
  const glassGeos = [];
  const rodGeos = [];
  const canopyGeos = [];
  const acGeos = [];
  const pipeGeos = [];

  for (const s of shops) {
    const ucRaw = ((s.u0 + s.u1) * 0.5) * totalL;
    const uc = eastSign * ucRaw;
    const w = (s.u1 - s.u0) * totalL;
    placeOnFace(s.darkBlue ? luckinFrameGeos : frameGeos, southFace, uc, 1.85, 0.08, w - 0.32, 2.75, 0.16);
    placeOnFace(glassGeos, southFace, uc, 1.85, 0.13, w - 0.62, 2.48, 0.10);
    const sign = createSignMesh(s.label, s.style, w - 0.14, 1.24, { transparent: false });
    placeMeshOnFace(sign, southFace, uc, 4.10, 0.22);
    grp.add(sign);
    const doorOffsets = s.doubleDoor ? [-w * 0.22, w * 0.22] : [0];
    for (const dOff of doorOffsets) {
      placeOnFace(canopyGeos, southFace, uc + dOff, 2.86, 0.78, 2.8, 0.06, 1.45);
      for (const rs of [-1.0, 1.0]) {
        placeOnFace(rodGeos, southFace, uc + dOff + rs, 3.12, 0.56, 0.04, 0.56, 0.04);
      }
    }
    placeOnFace(pipeGeos, southFace, eastSign * (s.u1 * totalL) - 0.08, 2.35, 0.16, 0.10, 4.7, 0.10);
  }
  placeOnFace(acGeos, westFace, 0, 0.75, 0.30, 0.92, 1.15, 0.34);

  const backBays = 6;
  const bp = totalL / backBays;
  for (let i = 0; i < backBays; i += 1) {
    const bu = -totalL * 0.5 + (i + 0.5) * bp;
    placeOnFace(frameGeos, northFace, bu, 2.55, 0.08, bp * 0.52, 0.95, 0.14);
    placeOnFace(glassGeos, northFace, bu, 2.55, 0.12, bp * 0.46, 0.76, 0.10);
  }
  for (const ef of [eastFace, westFace]) {
    placeOnFace(frameGeos, ef, 0, 2.35, 0.08, 2.2, 1.15, 0.14);
    placeOnFace(glassGeos, ef, 0, 2.35, 0.12, 1.95, 0.96, 0.10);
  }

  addMerged(grp, frameGeos, darkFrameMat, { castShadow: false });
  addMerged(grp, luckinFrameGeos, luckinBlueMat, { castShadow: false });
  addMerged(grp, glassGeos, glassMat, { castShadow: false });
  addMerged(grp, canopyGeos, canopyGlassMat, { castShadow: false });
  addMerged(grp, rodGeos, steelMat, { castShadow: false });
  addMerged(grp, acGeos, steelMat);
  addMerged(grp, pipeGeos, whiteMat, { castShadow: false });
  bGroup.add(grp);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: whiteMat };
}

// 4) 荷花池 011食堂锅炉房及办公室（对照 BV1ws_0150：东栋 2F 白瓷砖平顶开水房 + 西长栋 2F 灰白竖砖平顶锅炉房，无双坡顶与高烟囱）
export function buildHehuachiBoiler011(bGroup, ring, obb, mats, darkPortalMat, roofPbr) {
  const isHotWaterEast = obb.cx > -250;
  const plinthH = 0.52; // 估算
  const H = isHotWaterEast ? 6.5 : 6.1; // 估算：2F
  const totalH = plinthH + H;
  const wallMat = makeFineWallMat('#e5e7e8', { grain: 10, seed: 2011, tileLines: 10 });
  const roofCapMat = makeFlatRoofCapMat('#4c5258'); // 深炭灰平屋面
  const copingMat = getCachedSolidMat('#e8eaec', 0.80);
  const plinthMat = getCachedSolidMat('#8c9094', 0.88);
  const frameMat = getCachedSolidMat('#dbe0e4', 0.48, 0.25);
  const darkMetalMat = getCachedSolidMat('#626c76', 0.46, 0.28);
  const glassMat = makeGlassMat('#5c88a4', 0.16, 0.26);

  const part = createExtrudedPart(ring, null, plinthH, totalH, {
    ...mats, wallMat, plinthMat, roofCapMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, totalH - 0.14, 0.36, 0.28, darkMetalMat));

  const grp = new THREE.Group();
  grp.position.set(obb.cx, 0, obb.cz);
  grp.rotation.y = -obb.angle;

  const southFace = getObbFace(obb, 0, 1);
  const northFace = getObbFace(obb, 0, -1);
  const eastFace = getObbFace(obb, 1, 0);
  const westFace = getObbFace(obb, -1, 0);

  const wallGeos = [];
  const frameGeos = [];
  const glassGeos = [];
  const metalGeos = [];

  if (isHotWaterEast) {
    // 东栋开水房：2F 浅灰白竖砖平顶方楼，南面 2F 三扇白框深蓝方窗 + 1F 门窗 + 东南角竖向「开水房」灯箱牌
    for (const wu of [-southFace.span * 0.28, 0, southFace.span * 0.28]) {
      placeOnFace(frameGeos, southFace, wu, 4.95, 0.08, 1.85, 1.48, 0.14);
      placeOnFace(glassGeos, southFace, wu, 4.95, 0.12, 1.62, 1.28, 0.10);
    }
    for (const du of [-southFace.span * 0.24, southFace.span * 0.24]) {
      placeOnFace(wallGeos, southFace, du, 3.02, 0.65, 3.2, 0.34, 1.3);
      placeOnFace(frameGeos, southFace, du, 1.65, 0.10, 2.0, 2.35, 0.16);
      placeOnFace(glassGeos, southFace, du, 1.65, 0.14, 1.78, 2.15, 0.10);
    }
    const hwBox = createSignMesh('开水房', 'hhc_hotwater_vert', 0.78, 2.34, { transparent: false });
    placeMeshOnFace(hwBox, southFace, southFace.span * 0.43, 3.7, 0.36);
    grp.add(hwBox);
    const plate = createSignMesh('011|开水房', 'yzu_plate_hhc', 1.35, 0.85, { transparent: false });
    placeMeshOnFace(plate, eastFace, 0, 5.1, 0.14);
    grp.add(plate);
  } else {
    // 西长栋锅炉房及办公室：2F 灰白竖砖平顶长楼（无高烟囱，顶面仅设低调设备箱与短排风管）
    const bays = 6;
    const pitch = (southFace.span - 2.0) / bays;
    for (let i = 0; i < bays; i += 1) {
      const bu = -(southFace.span - 2.0) * 0.5 + (i + 0.5) * pitch;
      placeOnFace(frameGeos, southFace, bu, 4.75, 0.08, 2.1, 1.38, 0.14);
      placeOnFace(glassGeos, southFace, bu, 4.75, 0.12, 1.88, 1.18, 0.10);
      if (i === 1 || i === 4) {
        placeOnFace(metalGeos, southFace, bu, 1.82, 0.10, 2.8, 2.7, 0.16);
      } else {
        placeOnFace(frameGeos, southFace, bu, 1.92, 0.08, 1.75, 1.30, 0.14);
        placeOnFace(glassGeos, southFace, bu, 1.92, 0.12, 1.52, 1.10, 0.10);
      }
    }
    // 屋顶低调设备箱与通风短管（估算，替代虚构 4.8m 高烟囱）
    const box1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 2.0), darkMetalMat);
    box1.position.set(-obb.length * 0.24, totalH + 0.55, 0.2);
    const box2 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.85, 1.5), copingMat);
    box2.position.set(obb.length * 0.16, totalH + 0.42, -0.4);
    const shortVent = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.25, 10), darkMetalMat);
    shortVent.position.set(-obb.length * 0.10, totalH + 0.62, -0.5);
    grp.add(box1, box2, shortVent);
  }

  // 背侧北立面与东西端墙门窗（估算）
  const backBays = isHotWaterEast ? 3 : 6;
  const bp = (northFace.span - 2.0) / backBays;
  for (let i = 0; i < backBays; i += 1) {
    const bu = -(northFace.span - 2.0) * 0.5 + (i + 0.5) * bp;
    for (const fy of [1.92, 4.75]) {
      placeOnFace(frameGeos, northFace, bu, fy, 0.08, 1.80, 1.32, 0.14);
      placeOnFace(glassGeos, northFace, bu, fy, 0.12, 1.58, 1.12, 0.10);
    }
  }
  for (const ef of [eastFace, westFace]) {
    if (ef === eastFace && isHotWaterEast) continue;
    placeOnFace(frameGeos, ef, 0, 4.75, 0.08, 1.75, 1.30, 0.14);
    placeOnFace(glassGeos, ef, 0, 4.75, 0.12, 1.52, 1.10, 0.10);
    placeOnFace(metalGeos, ef, 0, 1.72, 0.10, 2.2, 2.4, 0.16);
  }
  // 西长栋东端单层轻钢雨棚通道（朝 016 方向衔接）
  if (!isHotWaterEast) {
    const linkCanopy = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 4.2), copingMat);
    linkCanopy.position.set(eastFace.sign * (eastFace.halfDepth + 1.5), 3.1, 0);
    grp.add(linkCanopy);
  }

  addMerged(grp, wallGeos, wallMat);
  addMerged(grp, frameGeos, frameMat, { castShadow: false });
  addMerged(grp, glassGeos, glassMat, { castShadow: false });
  addMerged(grp, metalGeos, darkMetalMat);
  bGroup.add(grp);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: wallMat };
}

// 5) 荷花池 运输中心办公楼（2F 平顶 + 米黄/粉灰竖砖基座 + 南翼二层铁艺外廊 + SE 角“扬州大学票务中心”蓝白招牌）
export function buildHehuachiTransportOffice(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.65; // 估算
  const H = 6.6; // 估算：2F
  const totalH = plinthH + H;
  const plasterMat = makeFineWallMat('#e2e3df', { grain: 12, seed: 2021 });
  const pinkTileMat = makeFineWallMat('#d6cac6', { grain: 10, seed: 2022, tileLines: 8 });
  const plinthMat = getCachedSolidMat('#cbb89d', 0.86);
  const ironMat = getCachedSolidMat('#2c3035', 0.45, 0.62);
  const frameMat = getCachedSolidMat('#e8ecef', 0.45, 0.30);
  const glassMat = makeGlassMat('#56809b', 0.16, 0.28);
  const roofCapMat = makeFlatRoofCapMat('#9ea3a6');

  const part = createExtrudedPart(ring, null, plinthH, totalH, {
    ...mats, wallMat: plasterMat, plinthMat, roofCapMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, totalH - 0.16, 0.28, 0.48, plasterMat));

  const eastWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 1, 0, 5);
  const southWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, 1, 4);
  const westWall = findWallEdgeFacing(ring, obb.cx, obb.cz, -1, 0, 4);
  const northWall = findWallEdgeFacing(ring, obb.cx, obb.cz, 0, -1, 4);

  if (eastWall) {
    const eg = makeEdgeGroup(eastWall);
    const L = eastWall.len;
    const frameGeos = [];
    const glassGeos = [];
    const ironGeos = [];
    const trimGeos = [];
    pushBox(trimGeos, L * 0.96, 3.0, 0.14, 0, 2.15, 0.05);
    for (const wx of [-L * 0.28, 0, L * 0.28]) {
      pushBox(frameGeos, 1.75, 1.55, 0.14, wx, 5.15, 0.08);
      pushBox(glassGeos, 1.52, 1.32, 0.10, wx, 5.15, 0.13);
      if (wx === 0) {
        pushBox(frameGeos, 1.9, 2.35, 0.16, wx, 1.85, 0.14);
        pushBox(glassGeos, 1.65, 2.15, 0.10, wx, 1.85, 0.19);
      } else {
        pushBox(frameGeos, 1.55, 1.35, 0.14, wx, 2.25, 0.14);
        pushBox(glassGeos, 1.32, 1.15, 0.10, wx, 2.25, 0.19);
        pushBox(ironGeos, 1.35, 1.18, 0.06, wx, 2.25, 0.24);
      }
    }
    const signE = createSignMesh('扬州大学票务中心', 'hhc_ticket_blue', Math.min(7.8, L * 0.44), 1.65, { transparent: false });
    signE.position.set(-L * 0.24, 4.35, 0.28);
    eg.add(signE);
    addMerged(eg, trimGeos, pinkTileMat);
    addMerged(eg, frameGeos, frameMat, { castShadow: false });
    addMerged(eg, glassGeos, glassMat, { castShadow: false });
    addMerged(eg, ironGeos, ironMat, { castShadow: false });
    bGroup.add(eg);
  }

  if (southWall) {
    const sg = makeEdgeGroup(southWall);
    const L = southWall.len;
    const sFrame = [];
    const sGlass = [];
    const sIron = [];
    const sSlab = [];
    pushBox(sSlab, L * 0.92, 0.22, 1.25, 0, 3.72, 0.62);
    pushBox(sSlab, L * 0.96, 0.28, 1.45, 0, 7.12, 0.72);
    pushBox(sIron, L * 0.88, 0.08, 0.08, 0, 4.78, 1.18);
    const pCnt = Math.max(8, Math.floor(L * 2));
    for (let i = 0; i <= pCnt; i += 1) {
      pushBox(sIron, 0.04, 0.95, 0.04, -L * 0.44 + (i / pCnt) * (L * 0.88), 4.28, 1.18);
    }
    for (const wx of [-L * 0.28, 0, L * 0.28]) {
      pushBox(sFrame, 1.65, 2.05, 0.14, wx, 4.95, 0.08);
      pushBox(sGlass, 1.42, 1.85, 0.10, wx, 4.95, 0.12);
      pushBox(sFrame, 1.55, 1.35, 0.14, wx, 2.15, 0.08);
      pushBox(sGlass, 1.32, 1.15, 0.10, wx, 2.15, 0.12);
    }
    const signS = createSignMesh('扬州大学票务中心', 'hhc_ticket_blue', Math.min(7.8, L * 0.62), 1.65, { transparent: false });
    signS.position.set(0.3, 4.38, 1.28);
    sg.add(signS);
    addMerged(sg, sSlab, plasterMat);
    addMerged(sg, sFrame, frameMat, { castShadow: false });
    addMerged(sg, sGlass, glassMat, { castShadow: false });
    addMerged(sg, sIron, ironMat, { castShadow: false });
    bGroup.add(sg);
  }

  for (const w of [westWall, northWall]) {
    if (!w) continue;
    const wg = makeEdgeGroup(w);
    const L = w.len;
    const wf = [];
    const wgArr = [];
    const cnt = Math.max(2, Math.round(L / 4.5));
    for (let i = 0; i < cnt; i += 1) {
      const wx = -L * 0.36 + (cnt === 1 ? 0 : (i / (cnt - 1)) * (L * 0.72));
      for (const fy of [2.15, 5.15]) {
        pushBox(wf, 1.55, 1.38, 0.14, wx, fy, 0.08);
        pushBox(wgArr, 1.32, 1.18, 0.10, wx, fy, 0.12);
      }
    }
    addMerged(wg, wf, frameMat, { castShadow: false });
    addMerged(wg, wgArr, glassMat, { castShadow: false });
    bGroup.add(wg);
  }

  // 西北角天蓝单坡雨棚车棚（对照 BV1ws_0041 航拍，尺寸估算）
  if (westWall) {
    const cg = makeEdgeGroup(westWall);
    const blueCanopyMat = getCachedSnowRoofMat('#3d9be0', 0.48, 0.16);
    const postMat = getCachedSolidMat('#d2d8de', 0.42, 0.24);
    const cRoof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 3.6), blueCanopyMat);
    cRoof.position.set(-westWall.len * 0.26, 2.95, 1.85);
    cRoof.rotation.x = 0.12;
    cRoof.castShadow = true;
    cg.add(cRoof);
    for (const px of [-2.4, 2.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.75, 8), postMat);
      post.position.set(-westWall.len * 0.26 + px, 1.38, 3.35);
      cg.add(post);
    }
    bGroup.add(cg);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: plasterMat };
}

// 6) 荷花池 运输中心驾校 / 仓库 / 修理厂（对照 BV1ws_0041 & BV1kq_0038）
// - 修理厂（garage）：东 2/3 段砖红双坡顶 + 朝北 6 间深色卷帘门；西 1/3 段亮天蓝半圆拱形彩钢大棚 + 朝北 2 间宽车库口
// - 仓库（warehouse）：1F 浅砖红双坡彩钢顶 + 白三角西山墙 + 西南角低矮白墙平顶小附房
// - 驾校（driving）：1F 奶白粉墙 + 深砖红双坡瓦顶 + 深灰补片与投光灯
export function buildHehuachiTransportShed(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { variant = 'driving' } = {}) {
  const plinthH = 0.42; // 估算
  const H = variant === 'garage' ? 4.6 : 3.55; // 估算：1F 平房/厂棚
  const totalH = plinthH + H;
  const wallMat = makeFineWallMat('#eae5db', { grain: 12, seed: 2030 });
  const plinthMat = getCachedSolidMat('#8c9094', 0.88);
  const redRoofMat = getCachedTileRoofMat(variant === 'warehouse' ? '#c26557' : '#b54c3b', roofPbr);
  const blueArchMat = applyRoofSnow(getCachedSolidMat('#3d9be0', 0.46, 0.24), { minUp: 0.45, maxUp: 0.85, strength: 0.85 });
  const darkPatchMat = getCachedTileRoofMat('#5c636b', roofPbr);
  const shutterMat = getCachedSolidMat('#4e5862', 0.54, 0.28);
  const darkDoorMat = getCachedSolidMat('#4a3c35', 0.72);
  const frameMat = getCachedSolidMat('#e4e8ec', 0.48, 0.25);
  const glassMat = makeGlassMat('#56809b', 0.16, 0.28);

  if (variant === 'garage') {
    // 修理厂双段重构：不整块挤出红顶，按 OBB 局部东西方向拆东 2/3 砖红双坡 + 西 1/3 天蓝拱棚
    const grp = new THREE.Group();
    grp.position.set(obb.cx, 0, obb.cz);
    grp.rotation.y = -obb.angle;
    const ca = Math.cos(obb.angle);
    const eastSign = ca >= 0 ? 1 : -1;
    const northFace = getObbFace(obb, 0, -1);
    const southFace = getObbFace(obb, 0, 1);

    const lenEast = obb.length * 0.66;
    const lenWest = obb.length * 0.34;
    const cxEast = eastSign * (obb.length * 0.5 - lenEast * 0.5);
    const cxWest = -eastSign * (obb.length * 0.5 - lenWest * 0.5);
    const wSpan = obb.width;

    // 东段：1F 白墙 + 深砖红双坡屋顶 + 朝北 6 间深色卷帘门
    const ePlinth = new THREE.Mesh(new THREE.BoxGeometry(lenEast, plinthH, wSpan), plinthMat);
    ePlinth.position.set(cxEast, plinthH * 0.5, 0);
    const eBody = new THREE.Mesh(new THREE.BoxGeometry(lenEast, H, wSpan), wallMat);
    eBody.position.set(cxEast, plinthH + H * 0.5, 0);
    eBody.castShadow = true;
    eBody.receiveShadow = true;
    // createGableRoof 内部每侧外挑 +0.7m，故缩短 1.45m 并东移，使西缘严格齐平蓝拱墙无咬缝
    const eRoof = createGableRoof(lenEast - 1.45, wSpan + 0.4, 2.25, redRoofMat, wallMat);
    eRoof.position.set(cxEast + eastSign * 0.65, totalH - 0.1, 0);
    eRoof.castShadow = true;
    eRoof.receiveShadow = true;
    grp.add(ePlinth, eBody, eRoof);

    // 西段：1F 白墙山墙 + 闭合抛物线天蓝彩钢拱棚（避免圆柱旋转与东段坡屋顶撞缝）
    const wPlinth = new THREE.Mesh(new THREE.BoxGeometry(lenWest, plinthH, wSpan), plinthMat);
    wPlinth.position.set(cxWest, plinthH * 0.5, 0);
    const wWall = new THREE.Mesh(new THREE.BoxGeometry(lenWest, H * 0.88, wSpan), wallMat);
    wWall.position.set(cxWest, plinthH + H * 0.44, 0);
    wWall.castShadow = true;
    wWall.receiveShadow = true;
    const archHalfD = wSpan * 0.5 + 0.15;
    const baseArchY = plinthH + H * 0.86;
    const archShape = new THREE.Shape();
    archShape.moveTo(-archHalfD, baseArchY);
    archShape.lineTo(archHalfD, baseArchY);
    for (let i = 16; i >= 0; i -= 1) {
      const u = -archHalfD + (i / 16) * (archHalfD * 2);
      const v = baseArchY + 2.45 * (1 - (u / archHalfD) ** 2);
      archShape.lineTo(u, v);
    }
    archShape.closePath();
    const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: lenWest - 0.2, bevelEnabled: false });
    archGeo.translate(0, 0, -(lenWest - 0.2) * 0.5);
    archGeo.rotateY(Math.PI / 2);
    const archMesh = new THREE.Mesh(archGeo, blueArchMat);
    archMesh.position.set(cxWest - eastSign * 0.08, 0, 0);
    archMesh.castShadow = true;
    archMesh.receiveShadow = true;
    grp.add(wPlinth, wWall, archMesh);

    const shutterGeos = [];
    const frameGeos = [];
    const glassGeos = [];
    // 东段北面 6 间高大深色卷帘门
    const eUsable = lenEast - 2.0;
    const ePitch = eUsable / 6;
    for (let i = 0; i < 6; i += 1) {
      const u = cxEast - eUsable * 0.5 + (i + 0.5) * ePitch;
      placeOnFace(shutterGeos, northFace, u, 2.05, 0.08, Math.min(3.5, ePitch * 0.72), 3.25, 0.16);
      placeOnFace(frameGeos, northFace, u, 3.72, 0.12, Math.min(3.7, ePitch * 0.76), 0.18, 0.18);
    }
    // 西段北面 2 间宽车库口
    const wUsable = lenWest - 1.6;
    const wPitch = wUsable / 2;
    for (let i = 0; i < 2; i += 1) {
      const u = cxWest - wUsable * 0.5 + (i + 0.5) * wPitch;
      placeOnFace(shutterGeos, northFace, u, 1.95, 0.08, Math.min(5.2, wPitch * 0.74), 3.1, 0.16);
    }
    // 南临河侧浅灰工业高窗（估算）
    const backCnt = 7;
    const bp = (obb.length - 4.0) / backCnt;
    for (let i = 0; i < backCnt; i += 1) {
      const u = -(obb.length - 4.0) * 0.5 + (i + 0.5) * bp;
      placeOnFace(frameGeos, southFace, u, 2.8, 0.08, 2.4, 1.15, 0.14);
      placeOnFace(glassGeos, southFace, u, 2.8, 0.12, 2.15, 0.95, 0.10);
    }
    addMerged(grp, shutterGeos, shutterMat);
    addMerged(grp, frameGeos, frameMat, { castShadow: false });
    addMerged(grp, glassGeos, glassMat, { castShadow: false });
    bGroup.add(grp);
    return { bodyMesh: eBody, highlightMeshes: [eBody, wWall], extraWallMat: wallMat };
  }

  const part = createExtrudedPart(ring, null, plinthH, totalH, {
    ...mats, wallMat, plinthMat, roofCapMat: redRoofMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);

  const grp = new THREE.Group();
  grp.position.set(obb.cx, 0, obb.cz);
  grp.rotation.y = -obb.angle;

  const rLen = obb.length + 0.8;
  const rWid = obb.width + 1.0;
  const ridgeH = 1.75;
  const gRoof = createGableRoof(rLen, rWid, ridgeH, redRoofMat, wallMat);
  gRoof.position.set(0, totalH - 0.1, 0);
  gRoof.castShadow = true;
  gRoof.receiveShadow = true;
  grp.add(gRoof);

  if (variant === 'driving') {
    const hl = rLen * 0.5 + 0.7;
    const hw = rWid * 0.5 + 0.7;
    const slopeLen = Math.hypot(hw, ridgeH);
    const tilt = Math.atan2(ridgeH, hw);
    for (const side of [-1, 1]) {
      const patch = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, slopeLen), darkPatchMat);
      patch.position.set(hl - 1.25, totalH - 0.1 + ridgeH * 0.5 + 0.05, side * hw * 0.5);
      patch.rotation.x = side * tilt;
      grp.add(patch);
    }
  } else if (variant === 'warehouse') {
    // 仓库西南角低矮白墙平顶小附房（对照 BV1kq 00:38 & BV1ws 00:41）
    const ca = Math.cos(obb.angle);
    const wSign = ca >= 0 ? -1 : 1;
    const sFace = getObbFace(obb, 0, 1);
    const annex = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.75, 4.2), wallMat);
    annex.position.set(wSign * (obb.length * 0.36), 1.375, sFace.sign * (obb.width * 0.5 + 2.0));
    annex.castShadow = true;
    annex.receiveShadow = true;
    const annexCap = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.22, 4.6), plinthMat);
    annexCap.position.set(wSign * (obb.length * 0.36), 2.86, sFace.sign * (obb.width * 0.5 + 2.0));
    grp.add(annex, annexCap);
  }

  const nwFace = getObbFace(obb, -0.5, -0.86);
  const seFace = getObbFace(obb, 0.5, 0.86);
  const neFace = getObbFace(obb, 0.86, -0.5);
  const swFace = getObbFace(obb, -0.86, 0.5);

  const shutterGeos = [];
  const doorGeos = [];
  const frameGeos = [];
  const glassGeos = [];
  const lampGeos = [];

  const bayCount = variant === 'warehouse' ? 4 : 6;
  const usable = Math.max(8, nwFace.span - 3.0);
  const pitch = usable / bayCount;
  for (let i = 0; i < bayCount; i += 1) {
    const bu = -usable * 0.5 + (i + 0.5) * pitch;
    if (variant === 'driving' && i === 0) {
      placeOnFace(doorGeos, nwFace, bu, 1.55, 0.08, 1.85, 2.35, 0.16);
    } else if (variant === 'driving' && i === bayCount - 1) {
      placeOnFace(frameGeos, nwFace, bu, 2.0, 0.08, 1.35, 1.25, 0.14);
      placeOnFace(glassGeos, nwFace, bu, 2.0, 0.12, 1.15, 1.05, 0.10);
    } else {
      placeOnFace(shutterGeos, nwFace, bu, 1.72, 0.08, Math.min(3.8, pitch * 0.68), 2.75, 0.16);
    }
    if (variant === 'driving' && i % 2 === 1) {
      placeOnFace(lampGeos, nwFace, bu, plinthH + H - 0.15, 0.55, 0.42, 0.24, 0.36);
    }
  }
  const backCnt = Math.max(3, Math.floor(seFace.span / 7));
  const bp = (seFace.span - 3.0) / backCnt;
  for (let i = 0; i < backCnt; i += 1) {
    const bu = -(seFace.span - 3.0) * 0.5 + (i + 0.5) * bp;
    if (variant === 'warehouse' && i % 2 === 1) {
      placeOnFace(doorGeos, seFace, bu, 1.55, 0.08, 2.2, 2.4, 0.16);
    } else {
      placeOnFace(frameGeos, seFace, bu, 2.45, 0.08, 2.1, 1.1, 0.14);
      placeOnFace(glassGeos, seFace, bu, 2.45, 0.12, 1.85, 0.90, 0.10);
    }
  }
  for (const gf of [neFace, swFace]) {
    placeOnFace(frameGeos, gf, 0, 2.05, 0.08, 1.55, 1.25, 0.14);
    placeOnFace(glassGeos, gf, 0, 2.05, 0.12, 1.32, 1.05, 0.10);
  }

  addMerged(grp, shutterGeos, shutterMat);
  addMerged(grp, doorGeos, darkDoorMat);
  addMerged(grp, frameGeos, frameMat, { castShadow: false });
  addMerged(grp, glassGeos, glassMat, { castShadow: false });
  addMerged(grp, lampGeos, darkDoorMat, { castShadow: false });
  bGroup.add(grp);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: wallMat };
}

// 7) 荷花池 019体育器材室（对照 BV1q_0052_4K & BV1tq_0340：1F 纯白抹灰墙 + 浅灰平顶深灰挑檐压边 + 朝田径场深藏蓝长条招牌）
export function buildHehuachiSportsEquip019(bGroup, ring, obb, mats, darkPortalMat) {
  const plinthH = 0.38; // 估算
  const H = 3.35; // 估算：1F 单层平顶
  const totalH = plinthH + H;
  const wallMat = makeFineWallMat('#f0f1ef', { grain: 8, seed: 2019 });
  const plinthMat = getCachedSolidMat('#8b9094', 0.88);
  const copingMat = getCachedSolidMat('#3d4854', 0.72);
  const doorMat = getCachedSolidMat('#4a5c72', 0.48, 0.26);
  const frameMat = getCachedSolidMat('#eef0f2', 0.45, 0.22);
  const glassMat = makeGlassMat('#4c6e86', 0.16, 0.28);
  const roofCapMat = makeFlatRoofCapMat('#b0b5ba');

  const part = createExtrudedPart(ring, null, plinthH, totalH, {
    ...mats, wallMat, plinthMat, roofCapMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 深灰/藏蓝窄女儿墙挑檐压边
  bGroup.add(createPerimeterBand(ring, totalH - 0.10, 0.26, 0.28, copingMat));

  const grp = new THREE.Group();
  grp.position.set(obb.cx, 0, obb.cz);
  grp.rotation.y = -obb.angle;

  const northFace = getObbFace(obb, 0, -1);
  const southFace = getObbFace(obb, 0, 1);
  const eastFace = getObbFace(obb, 1, 0);
  const westFace = getObbFace(obb, -1, 0);

  const doorGeos = [];
  const frameGeos = [];
  const glassGeos = [];

  // 朝向田径场西/北侧立面：深藏蓝长条招牌保持 4:1 比例防拉伸 + 真实通透玻璃门（外围白细框）与 2 扇窄竖格栅窗
  const signFace = westFace.span >= 6 ? westFace : northFace;
  const signW = Math.min(signFace.span - 0.8, 3.8);
  const navyBanner = createSignMesh('体育器材室', 'hhc_equip_navy', signW, signW * 0.25, { transparent: false });
  placeMeshOnFace(navyBanner, signFace, 0, totalH - 0.56, 0.16);
  grp.add(navyBanner);
  if (signFace !== northFace) {
    const nW = Math.min(northFace.span - 2.4, 3.8);
    const nBanner = createSignMesh('体育器材室', 'hhc_equip_navy', nW, nW * 0.25, { transparent: false });
    placeMeshOnFace(nBanner, northFace, 0, totalH - 0.56, 0.16);
    grp.add(nBanner);
  }
  // 北门：玻璃门扇 + 细白门框与中挺（杜绝实心白灰矩形挡住玻璃，且门顶 2.38m 与招牌底 2.70m 留白清晰）
  placeOnFace(glassGeos, northFace, -2.2, 1.38, 0.08, 1.88, 2.02, 0.08);
  placeOnFace(frameGeos, northFace, -2.2, 2.40, 0.11, 2.08, 0.10, 0.12);
  placeOnFace(frameGeos, northFace, -3.18, 1.38, 0.11, 0.10, 2.06, 0.12);
  placeOnFace(frameGeos, northFace, -1.22, 1.38, 0.11, 0.10, 2.06, 0.12);
  placeOnFace(frameGeos, northFace, -2.2, 1.38, 0.12, 0.07, 2.02, 0.10);
  for (const wu of [1.6, 4.6]) {
    placeOnFace(frameGeos, northFace, wu, 1.66, 0.08, 1.28, 1.44, 0.14);
    placeOnFace(glassGeos, northFace, wu, 1.66, 0.12, 1.08, 1.24, 0.10);
  }
  placeOnFace(glassGeos, westFace, -1.0, 1.38, 0.08, 1.56, 2.02, 0.08);
  placeOnFace(frameGeos, westFace, -1.0, 2.40, 0.11, 1.72, 0.10, 0.12);
  placeOnFace(frameGeos, westFace, 1.6, 1.66, 0.08, 1.15, 1.44, 0.14);
  placeOnFace(glassGeos, westFace, 1.6, 1.66, 0.12, 0.95, 1.24, 0.10);
  // 南面/东面简洁窗洞（估算）
  for (const wu of [-4.2, 0, 4.2]) {
    placeOnFace(frameGeos, southFace, wu, 1.72, 0.08, 1.35, 1.22, 0.14);
    placeOnFace(glassGeos, southFace, wu, 1.72, 0.12, 1.15, 1.02, 0.10);
  }
  placeOnFace(frameGeos, eastFace, 0, 1.72, 0.08, 1.25, 1.22, 0.14);
  placeOnFace(glassGeos, eastFace, 0, 1.72, 0.12, 1.05, 1.02, 0.10);

  // 南端延接白色矮围墙（估算）
  const lowWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.55, 5.2), wallMat);
  lowWall.position.set(westFace.sign * (westFace.halfDepth - 0.16), 0.775, southFace.sign * (southFace.halfDepth + 2.6));
  lowWall.castShadow = true;
  grp.add(lowWall);
  addExtraRect(lowWall.position.x, lowWall.position.z, 0.32, 5.2, 0);

  const plate = createSignMesh('019|器材室', 'yzu_plate_hhc', 1.68, 1.04, { transparent: false });
  placeMeshOnFace(plate, northFace, northFace.span * 0.42, 1.95, 0.15);
  grp.add(plate);

  addMerged(grp, doorGeos, doorMat);
  addMerged(grp, frameGeos, frameMat, { castShadow: false });
  addMerged(grp, glassGeos, glassMat, { castShadow: false });
  bGroup.add(grp);

  return { bodyMesh: part.bodyMesh, highlightMeshes: [part.bodyMesh], extraWallMat: wallMat };
}
