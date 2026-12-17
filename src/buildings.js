// 建筑建模模块：对照扬州大学官方电子地图实测轮廓与 101 张实景照精细打磨每栋建筑。
// 核心工艺：
// - 全部建筑采用“严格贴合真实多边形轮廓的石材台基 + 檐口线脚 + 女儿墙”（绝不用粗暴外接矩形盒造成穿模悬空）；
// - 针对老化学馆、敬文图书馆、体育馆、食堂、青砖教学楼、藤花馆/林芳馆、虹桥专家楼、学生公寓分别构建实景特色门厅与屋顶。
import * as THREE from 'three';
import { BUILDING_PALETTES } from './config.js';
import {
  getFacadeTextures,
  getFlatRoofBumpMap,
  getFlatRoofTexture,
  getRoofPBRMaps,
  getRoofTexture,
  getSignTexture,
  getSkylightGridTexture,
  getSoftGlowTexture,
  getStoneBumpMap,
  getStoneTexture,
} from './textures.js';
import { ringBounds, ringCenter } from './data.js';

// 为建筑立面/台基注入世界高度接触暗化（地面 0~heightSpan 米处平滑压暗，模拟建筑接地环境光遮蔽 AO）
function applyGroundContactAO(material, heightSpan = 2.8, minFactor = 0.66) {
  material.customProgramCacheKey = () => `yzu_ground_ao_${heightSpan}_${minFactor}`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vAoWorldY;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvAoWorldY = (modelMatrix * vec4(transformed, 1.0)).y;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAoWorldY;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float yzuContactAo = mix(${minFactor.toFixed(3)}, 1.0, smoothstep(0.0, ${heightSpan.toFixed(2)}, vAoWorldY));
        diffuseColor.rgb *= yzuContactAo;`
      );
  };
  return material;
}

function shapeFromRing(ring) {
  const shape = new THREE.Shape();
  ring.forEach(([x, z], index) => {
    if (index === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

function ringArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    a += x1 * z2 - x2 * z1;
  }
  return Math.abs(a) * 0.5;
}

// 计算多边形主方向角与有向包围盒（归一化到 [-PI/2, PI/2)）
function computeOrientedBox(ring) {
  let longestLen = 0;
  let bestAngle = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len > longestLen) {
      longestLen = len;
      bestAngle = Math.atan2(dz, dx);
    }
  }
  while (bestAngle >= Math.PI / 2) bestAngle -= Math.PI;
  while (bestAngle < -Math.PI / 2) bestAngle += Math.PI;
  const cosA = Math.cos(-bestAngle);
  const sinA = Math.sin(-bestAngle);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const [x, z] of ring) {
    const u = x * cosA - z * sinA;
    const v = x * sinA + z * cosA;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const cu = (minU + maxU) / 2;
  const cv = (minV + maxV) / 2;
  const cosB = Math.cos(bestAngle);
  const sinB = Math.sin(bestAngle);
  return {
    cx: cu * cosB - cv * sinB,
    cz: cu * sinB + cv * cosB,
    length: maxU - minU,
    width: maxV - minV,
    angle: bestAngle,
  };
}

// 严格贴合任意多边形（含 L/U/凹型 35 顶点楼宇）的沿边建筑线脚/女儿墙生成器
function createPerimeterBand(ring, yBottom, bandH, thickness, material) {
  const grp = new THREE.Group();
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.35) continue;
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(thickness, bandH, len + thickness * 0.7),
      material
    );
    seg.position.set((x1 + x2) / 2, yBottom + bandH / 2, (z1 + z2) / 2);
    seg.rotation.y = Math.atan2(dx, dz);
    seg.castShadow = true;
    seg.receiveShadow = true;
    grp.add(seg);
  }
  return grp;
}

// 规范化挤出几何体的侧墙 UV，使每 7.2m 宽 × 3.6m 层高精确平铺立面纹理。
function normalizeFacadeUVs(geometry) {
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    const ny = Math.abs(norm.getY(i));
    if (ny > 0.7) {
      uv.setXY(i, pos.getX(i) / 12, pos.getZ(i) / 12);
    } else {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const nx = Math.abs(norm.getX(i));
      const nz = Math.abs(norm.getZ(i));
      const horiz = nx > nz ? z : x;
      uv.setXY(i, horiz / 7.2, y / 3.6);
    }
  }
  uv.needsUpdate = true;
}

// 四坡瓦屋顶（估算屋脊高 2.8–4.4 米）
function createHipRoof(length, width, roofH, material) {
  const hl = length / 2 + 0.7;
  const hw = width / 2 + 0.7;
  const ridgeHalf = Math.max(0.5, hl - hw * 0.82);
  const vertices = new Float32Array([
    -hl, 0, -hw,
    hl, 0, -hw,
    hl, 0, hw,
    -hl, 0, hw,
    -ridgeHalf, roofH, 0,
    ridgeHalf, roofH, 0,
  ]);
  const indices = [
    0, 4, 5, 0, 5, 1,
    2, 5, 4, 2, 4, 3,
    1, 5, 2,
    3, 4, 0,
    0, 1, 2, 0, 2, 3,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const uvs = new Float32Array((vertices.length / 3) * 2);
  for (let i = 0; i < vertices.length / 3; i += 1) {
    uvs[i * 2] = vertices[i * 3] / 8;
    uvs[i * 2 + 1] = (vertices[i * 3 + 2] + vertices[i * 3 + 1]) / 8;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// 人字双坡屋顶
function createGableRoof(length, width, roofH, material, gableMat) {
  const group = new THREE.Group();
  const hl = length / 2 + 0.7;
  const hw = width / 2 + 0.7;
  const vertices = new Float32Array([
    -hl, 0, -hw,
    hl, 0, -hw,
    hl, 0, hw,
    -hl, 0, hw,
    -hl, roofH, 0,
    hl, roofH, 0,
  ]);
  const slopeGeo = new THREE.BufferGeometry();
  slopeGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  slopeGeo.setIndex([0, 4, 5, 0, 5, 1, 2, 5, 4, 2, 4, 3]);
  slopeGeo.computeVertexNormals();
  const uvs = new Float32Array(12);
  for (let i = 0; i < 6; i += 1) {
    uvs[i * 2] = vertices[i * 3] / 8;
    uvs[i * 2 + 1] = (vertices[i * 3 + 2] + vertices[i * 3 + 1]) / 6;
  }
  slopeGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  const slopeMesh = new THREE.Mesh(slopeGeo, material);
  slopeMesh.castShadow = true;
  slopeMesh.receiveShadow = true;
  group.add(slopeMesh);

  const gableGeo = new THREE.BufferGeometry();
  gableGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  gableGeo.setIndex([1, 5, 2, 3, 4, 0]);
  gableGeo.computeVertexNormals();
  const gableMesh = new THREE.Mesh(gableGeo, gableMat);
  gableMesh.castShadow = true;
  group.add(gableMesh);
  return group;
}

// 古典三角形山花（对照 015老化学馆 实景）
function createPediment(width, height, depth, material) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// 体育馆弧形屋盖（估算拱高 4.0 米）
function createCurvedGymRoof(length, width, material) {
  const radius = width * 0.54;
  const geo = new THREE.CylinderGeometry(radius, radius, length + 0.8, 24, 1, false, -Math.PI / 2, Math.PI);
  geo.rotateZ(Math.PI / 2);
  geo.scale(1, 0.25, 0.90);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// 通用多边形台基 + 主体立面挤出（支持内院空洞）
function createExtrudedPart(ring, holes, plinthH, height, mats) {
  const shape = shapeFromRing(ring);
  for (const inner of holes || []) {
    const path = new THREE.Path();
    inner.forEach(([x, z], idx) => {
      if (idx === 0) path.moveTo(x, -z);
      else path.lineTo(x, -z);
    });
    path.closePath();
    shape.holes.push(path);
  }

  const plinthGeo = new THREE.ExtrudeGeometry(shape, { depth: plinthH, bevelEnabled: false, curveSegments: 1 });
  plinthGeo.rotateX(-Math.PI / 2);
  const plinthMesh = new THREE.Mesh(plinthGeo, mats.plinthMat);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;

  const bodyH = Math.max(3.2, height - plinthH);
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: bodyH, bevelEnabled: false, curveSegments: 1 });
  bodyGeo.rotateX(-Math.PI / 2);
  normalizeFacadeUVs(bodyGeo);
  const bodyMesh = new THREE.Mesh(bodyGeo, [mats.roofCapMat, mats.wallMat]);
  bodyMesh.position.y = plinthH;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;

  return {
    plinthMesh,
    bodyMesh,
    obb: computeOrientedBox(ring),
    bnd: ringBounds(ring),
  };
}

// 015老化学馆东西连廊圆拱过道（对照 12_老建筑连廊_红瓦灰墙圆拱过道.jpg 与官方 2.5D 底图）
function createArchedCorridor(leftTop, leftBot, rightTop, rightBot, archClearW, mats, archWallMat) {
  const lx = (leftTop[0] + leftBot[0]) * 0.5;
  const lz = (leftTop[1] + leftBot[1]) * 0.5;
  const rx = (rightTop[0] + rightBot[0]) * 0.5;
  const rz = (rightTop[1] + rightBot[1]) * 0.5;
  const dx = rx - lx;
  const dz = rz - lz;
  const rawSpanW = Math.hypot(dx, dz);
  const spanW = rawSpanW + 0.6;
  const spanD = Math.min(
    Math.hypot(leftBot[0] - leftTop[0], leftBot[1] - leftTop[1]),
    Math.hypot(rightBot[0] - rightTop[0], rightBot[1] - rightTop[1])
  );
  const angle = Math.atan2(dz, dx);

  const grp = new THREE.Group();
  grp.position.set((lx + rx) * 0.5, 0, (lz + rz) * 0.5);
  grp.rotation.y = -angle;

  // 估算：底层圆拱过道总高 4.6 米，拱脚高 1.75 米，拱顶净高 4.15 米，供校园主道无障碍穿行
  const archDeckY = 4.6;
  const archSpringY = 1.75;
  const archCrownY = 4.15;
  const hw = spanW * 0.5;
  const aw = Math.min(archClearW, rawSpanW - 1.8) * 0.5;

  const archShape = new THREE.Shape();
  archShape.moveTo(-hw, 0);
  archShape.lineTo(-aw, 0);
  archShape.lineTo(-aw, archSpringY);
  archShape.absellipse(0, archSpringY, aw, archCrownY - archSpringY, Math.PI, 0, true, 0);
  archShape.lineTo(aw, 0);
  archShape.lineTo(hw, 0);
  archShape.lineTo(hw, archDeckY);
  archShape.lineTo(-hw, archDeckY);
  archShape.closePath();

  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: spanD, bevelEnabled: false, curveSegments: 24 });
  archGeo.translate(0, 0, -spanD * 0.5);
  const aPos = archGeo.attributes.position;
  const aNorm = archGeo.attributes.normal;
  const aUv = archGeo.attributes.uv;
  for (let i = 0; i < aPos.count; i += 1) {
    const horiz = Math.abs(aNorm.getX(i)) > Math.abs(aNorm.getZ(i)) ? aPos.getZ(i) : aPos.getX(i);
    aUv.setXY(i, horiz / 4.8, aPos.getY(i) / 4.8);
  }
  aUv.needsUpdate = true;
  const archMesh = new THREE.Mesh(archGeo, archWallMat);
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  grp.add(archMesh);

  // 两侧墩柱石材台基与起拱线脚
  const pierW = hw - aw;
  for (const side of [-1, 1]) {
    const px = side * (aw + pierW * 0.5);
    const pierPlinth = new THREE.Mesh(new THREE.BoxGeometry(pierW + 0.16, 0.72, spanD + 0.2), mats.plinthMat);
    pierPlinth.position.set(px, 0.36, 0);
    pierPlinth.castShadow = true;
    pierPlinth.receiveShadow = true;
    const impost = new THREE.Mesh(new THREE.BoxGeometry(pierW + 0.24, 0.22, spanD + 0.26), mats.trimMat);
    impost.position.set(px, archSpringY, 0);
    grp.add(pierPlinth, impost);
  }

  // 二层平台挑檐板与南北两侧镂空栏杆（对照 12号实景图）
  const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.2, 0.28, spanD + 0.48), mats.trimMat);
  deckSlab.position.set(0, archDeckY + 0.04, 0);
  deckSlab.castShadow = true;
  deckSlab.receiveShadow = true;
  grp.add(deckSlab);

  const railCount = Math.max(6, Math.floor((rawSpanW - 0.8) / 0.7));
  for (const zSide of [-1, 1]) {
    const rzPos = zSide * (spanD * 0.5 - 0.14);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(rawSpanW, 0.12, 0.16), mats.trimMat);
    topRail.position.set(0, archDeckY + 0.96, rzPos);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(rawSpanW, 0.14, 0.18), mats.trimMat);
    botRail.position.set(0, archDeckY + 0.25, rzPos);
    grp.add(topRail, botRail);
    for (let i = 0; i <= railCount; i += 1) {
      const bx = -rawSpanW * 0.46 + (i / railCount) * (rawSpanW * 0.92);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.66, 0.12), mats.trimMat);
      post.position.set(bx, archDeckY + 0.6, rzPos);
      grp.add(post);
    }
  }

  // 二层封闭连廊通道（退台设置于圆拱平台之上，估算高 2.85 米）
  const bridgeH = 2.85;
  const bridgeD = Math.max(4.4, spanD - 2.6);
  const bridgeGeo = new THREE.BoxGeometry(spanW, bridgeH, bridgeD);
  const bNorm = bridgeGeo.attributes.normal;
  const bUv = bridgeGeo.attributes.uv;
  for (let i = 0; i < bUv.count; i += 1) {
    if (Math.abs(bNorm.getZ(i)) > 0.7) {
      bUv.setX(i, bUv.getX(i) * (spanW / 7.2));
    } else if (Math.abs(bNorm.getX(i)) > 0.7) {
      bUv.setX(i, bUv.getX(i) * (bridgeD / 7.2));
    }
  }
  bUv.needsUpdate = true;
  const bridgeMesh = new THREE.Mesh(bridgeGeo, [mats.wallMat, mats.wallMat, mats.roofCapMat, mats.trimMat, mats.wallMat, mats.wallMat]);
  bridgeMesh.position.set(0, archDeckY + 0.18 + bridgeH * 0.5, 0);
  bridgeMesh.castShadow = true;
  bridgeMesh.receiveShadow = true;

  const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.18, 0.34, bridgeD + 0.65), mats.trimMat);
  bridgeRoof.position.set(0, archDeckY + 0.18 + bridgeH + 0.14, 0);
  bridgeRoof.castShadow = true;
  grp.add(bridgeMesh, bridgeRoof);

  return { group: grp, archMesh, bridgeMesh };
}

// 构建 015老化学馆 完整建筑群（三层主楼 + 两层东西翼楼 + 东西圆拱连廊 + 古典山花柱廊）
function buildOldChemComplex(bGroup, ring, height, plinthH, mats, darkPortalMat, archWallMat) {
  const mainRing = [ring[0], ring[1], ring[10], ring[11]];
  const westWingRing = [ring[16], ring[17], ring[18], ring[13], ring[14], ring[15]];
  const eastWingRing = [ring[4], ring[5], ring[6], ring[7], ring[8], ring[3]];
  // 估算：东西翼楼为两层红瓦坡顶建筑，高 7.6 米（对照 12号实景图与 21号航拍图）
  const wingHeight = 7.6;

  const mainPart = createExtrudedPart(mainRing, [], plinthH, height, mats);
  const westPart = createExtrudedPart(westWingRing, [], plinthH, wingHeight, mats);
  const eastPart = createExtrudedPart(eastWingRing, [], plinthH, wingHeight, mats);
  bGroup.add(
    mainPart.plinthMesh, mainPart.bodyMesh,
    westPart.plinthMesh, westPart.bodyMesh,
    eastPart.plinthMesh, eastPart.bodyMesh
  );

  // 檐口线脚与三段红瓦四坡屋顶
  bGroup.add(createPerimeterBand(mainRing, height - 0.12, 0.42, 0.55, mats.trimMat));
  bGroup.add(createPerimeterBand(mainRing, plinthH + 3.45, 0.24, 0.36, mats.trimMat));
  const mainRoof = createHipRoof(mainPart.obb.length * 0.96, mainPart.obb.width * 0.96, 4.0, mats.roofTileMat);
  mainRoof.position.set(mainPart.obb.cx, height + 0.25, mainPart.obb.cz);
  mainRoof.rotation.y = -mainPart.obb.angle;
  bGroup.add(mainRoof);

  for (const [wRing, wPart] of [[westWingRing, westPart], [eastWingRing, eastPart]]) {
    bGroup.add(createPerimeterBand(wRing, wingHeight - 0.12, 0.38, 0.48, mats.trimMat));
    bGroup.add(createPerimeterBand(wRing, plinthH + 3.45, 0.22, 0.32, mats.trimMat));
    const wRoof = createHipRoof(wPart.obb.length * 0.96, wPart.obb.width * 0.96, 3.0, mats.roofTileMat);
    wRoof.position.set(wPart.obb.cx, wingHeight + 0.25, wPart.obb.cz);
    wRoof.rotation.y = -wPart.obb.angle;
    bGroup.add(wRoof);
  }

  // 南向古典四柱三角山花柱廊（居中对准主楼正南立面，面向南门林荫大道）
  const southPorticoWrap = new THREE.Group();
  southPorticoWrap.position.set(mainPart.obb.cx, 0, mainPart.obb.cz);
  const frontZ = mainPart.bnd.maxZ - mainPart.obb.cz - 0.8;
  const portW = 19;
  const portD = 4.8;

  const basePodium = new THREE.Mesh(new THREE.BoxGeometry(portW, 4.2, portD), mats.trimMat);
  basePodium.position.set(0, 2.1, frontZ + portD * 0.5);
  basePodium.castShadow = true;
  basePodium.receiveShadow = true;
  southPorticoWrap.add(basePodium);

  for (const ax of [-5.2, 0, 5.2]) {
    const archBody = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.6, 0.5), darkPortalMat);
    archBody.position.set(ax, 1.8, frontZ + portD + 0.02);
    const archTop = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.5, 16), darkPortalMat);
    archTop.rotation.x = Math.PI / 2;
    archTop.position.set(ax, 3.05, frontZ + portD + 0.02);
    southPorticoWrap.add(archBody, archTop);
  }

  for (let s = 0; s < 3; s += 1) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(portW + 1.4 - s * 0.4, 0.26, 2.8 - s * 0.6), mats.trimMat);
    step.position.set(0, 0.13 + s * 0.26, frontZ + portD + 1.4 - s * 0.3);
    step.receiveShadow = true;
    southPorticoWrap.add(step);
  }
  for (const bx of [-3.6, 3.6]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 12), mats.trimMat);
    ball.position.set(bx, 0.42, frontZ + portD + 3.4);
    ball.castShadow = true;
    southPorticoWrap.add(ball);
  }

  const balconyRail = new THREE.Mesh(new THREE.BoxGeometry(portW + 0.3, 0.85, 0.35), mats.trimMat);
  balconyRail.position.set(0, 4.65, frontZ + portD - 0.2);
  southPorticoWrap.add(balconyRail);

  const colH = Math.max(5.6, height - 4.3);
  for (const cx of [-7.2, -2.5, 2.5, 7.2]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.50, colH, 14), mats.trimMat);
    col.position.set(cx, 4.2 + colH / 2, frontZ + portD - 0.6);
    col.castShadow = true;
    southPorticoWrap.add(col);
  }

  const entab = new THREE.Mesh(new THREE.BoxGeometry(portW + 1.0, 1.0, portD + 0.8), mats.trimMat);
  entab.position.set(0, height + 0.05, frontZ + portD * 0.5);
  entab.castShadow = true;
  southPorticoWrap.add(entab);

  const pediment = createPediment(portW + 1.8, 3.6, portD + 1.2, mats.trimMat);
  pediment.position.set(0, height + 0.55, frontZ + portD * 0.5);
  southPorticoWrap.add(pediment);

  const pedRoof = createGableRoof(portD + 1.6, portW + 2.2, 3.8, mats.roofTileMat, mats.trimMat);
  pedRoof.rotation.y = Math.PI / 2;
  pedRoof.position.set(0, height + 0.55, frontZ + portD * 0.5);
  southPorticoWrap.add(pedRoof);

  bGroup.add(southPorticoWrap);

  // 东西两侧二层连廊与圆拱过道（让南北道路从圆拱下穿行）
  const westCorr = createArchedCorridor(ring[18], ring[13], ring[19], ring[12], 8.2, mats, archWallMat);
  const eastCorr = createArchedCorridor(ring[2], ring[9], ring[3], ring[8], 7.2, mats, archWallMat);
  bGroup.add(westCorr.group, eastCorr.group);

  return {
    bodyMesh: mainPart.bodyMesh,
    highlightMeshes: [
      mainPart.bodyMesh,
      westPart.bodyMesh,
      eastPart.bodyMesh,
      westCorr.archMesh,
      westCorr.bridgeMesh,
      eastCorr.archMesh,
      eastCorr.bridgeMesh,
    ],
  };
}

export function buildBuildings(parentGroup, data) {
  const buildingsGroup = new THREE.Group();
  buildingsGroup.name = '校园建筑群';
  parentGroup.add(buildingsGroup);

  const pickables = [];
  const facadeMaterials = [];
  const nightLightMats = [];
  const nightLightHalos = [];
  const nightPointLights = [];
  const buildingRecords = new Map();

  const roofPbr = getRoofPBRMaps();
  const flatRoofBump = getFlatRoofBumpMap();
  const stoneBump = getStoneBumpMap();
  const softGlowTex = getSoftGlowTexture();

  const sharedMats = new Map();
  function getStyleMaterials(styleKey) {
    if (sharedMats.has(styleKey)) return sharedMats.get(styleKey);
    const pal = BUILDING_PALETTES[styleKey] || BUILDING_PALETTES.academic;
    const { map, emissiveMap, roughnessMap, bumpMap } = getFacadeTextures(styleKey);
    const wallMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
      map,
      emissive: new THREE.Color('#fff2d6'),
      emissiveMap,
      emissiveIntensity: 0.04,
      roughnessMap,
      roughness: 1.0,
      bumpMap,
      bumpScale: 0.08,
      metalness: 0.08,
      envMapIntensity: 1.2,
    }), 2.8, 0.68);
    facadeMaterials.push(wallMat);

    const roofCapMat = new THREE.MeshStandardMaterial({
      map: getFlatRoofTexture(pal.roof),
      bumpMap: flatRoofBump,
      bumpScale: 0.04,
      roughness: 0.86,
      metalness: 0.05,
    });
    const roofTileMat = new THREE.MeshStandardMaterial({
      map: getRoofTexture(pal.roof),
      bumpMap: roofPbr.bumpMap,
      bumpScale: 0.09,
      roughnessMap: roofPbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.06,
      envMapIntensity: 0.9,
    });
    const plinthMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.plinth),
      bumpMap: stoneBump,
      bumpScale: 0.05,
      roughness: 0.9,
    }), 0.85, 0.72);
    const trimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.trim),
      roughness: 0.72,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.accent),
      roughness: 0.76,
    });
    const bundle = { wallMat, roofCapMat, roofTileMat, plinthMat, trimMat, accentMat, pal };
    sharedMats.set(styleKey, bundle);
    return bundle;
  }

  const darkPortalMat = new THREE.MeshStandardMaterial({ color: '#1d2730', roughness: 0.16, metalness: 0.35, envMapIntensity: 1.5 });
  const gymBrickMat = applyGroundContactAO(new THREE.MeshStandardMaterial({ color: '#9e453b', bumpMap: stoneBump, bumpScale: 0.05, roughness: 0.84 }), 2.4, 0.70);
  const solarMat = new THREE.MeshStandardMaterial({ color: '#264466', roughness: 0.14, metalness: 0.62, envMapIntensity: 1.5 });
  const dormRoofMat = new THREE.MeshStandardMaterial({
    map: getRoofTexture('#4c545e'),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.08,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.9,
  });
  const blueRoofMat = new THREE.MeshStandardMaterial({
    map: getRoofTexture('#3973b8'),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.08,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.65,
    envMapIntensity: 1.1,
  });
  const skylightMat = new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(),
    roughness: 0.12,
    metalness: 0.35,
    envMapIntensity: 1.75,
  });
  const archWallMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#a29c92'),
    bumpMap: stoneBump,
    bumpScale: 0.07,
    roughness: 0.86,
  }), 2.4, 0.70);
  const solarPanelGeo = new THREE.BoxGeometry(3.2, 0.12, 2.2);
  const campusName = data.元信息?.校区名称 || '';

  for (const building of data.建筑) {
    const styleKey = building.风格 || 'academic';
    const mats = getStyleMaterials(styleKey);
    const bGroup = new THREE.Group();
    bGroup.name = building.名称 || building.OSMid;

    const ring = building.轮廓;
    const height = building.高度米 || 14.4;
    const plinthH = 0.72; // 估算：台基高 0.72 米
    const obb = computeOrientedBox(ring);
    const bnd = ringBounds(ring);
    const topY = height;
    const fillRatio = ringArea(ring) / Math.max(1, obb.length * obb.width);
    const rawRoof = building.屋顶 || 'flat_parapet';
    const roofType = (rawRoof === 'hip' || rawRoof === 'gable' || rawRoof === 'dorm_hip') && fillRatio < 0.74
      ? 'flat_parapet'
      : rawRoof;
    const extras = new Set(building.附属构件 || []);

    let bodyMesh = null;
    let highlightMeshes = null;

    if ((extras.has('old_chem_arches') || roofType === 'historic_tri') && ring.length === 20) {
      const res = buildOldChemComplex(bGroup, ring, height, plinthH, mats, darkPortalMat, archWallMat);
      bodyMesh = res.bodyMesh;
      highlightMeshes = res.highlightMeshes;
    } else {
      const part = createExtrudedPart(ring, building.内院, plinthH, height, mats);
      bodyMesh = part.bodyMesh;
      highlightMeshes = [bodyMesh];
      bGroup.add(part.plinthMesh, bodyMesh);

      // 3. 严格沿真实多边形边界生成的檐口线脚（永不穿模或悬空！）
      bGroup.add(createPerimeterBand(ring, topY - 0.12, 0.42, 0.55, mats.trimMat));

      // 多层建筑加一道一层顶部建筑腰线，增强立面建筑感
      if ((building.层数 || 3) >= 3 && ring.length <= 24) {
        bGroup.add(createPerimeterBand(ring, plinthH + 3.45, 0.24, 0.36, mats.trimMat));
      }

      if (roofType === 'hip') {
        // 四坡瓦屋顶（严格按 2.5D 地图配红棕色或深青灰瓦顶）
        const roof = createHipRoof(obb.length * 0.94, obb.width * 0.94, 3.3, mats.roofTileMat);
        roof.position.set(obb.cx, topY + 0.28, obb.cz);
        roof.rotation.y = -obb.angle;
        bGroup.add(roof);
      } else if (roofType === 'courtyard_slate') {
        // 传统合院青砖黛瓦建筑（038/040/044/045/020）：沿真实凹形/合院轮廓构建黛瓦檐口与高屋脊
        bGroup.add(createPerimeterBand(ring, topY + 0.1, 0.55, 0.75, mats.roofTileMat));
        const ridgeH = 2.2;
        const crown = new THREE.Mesh(
          new THREE.BoxGeometry(obb.length * 0.62, ridgeH, obb.width * 0.36),
          mats.roofTileMat
        );
        crown.position.set(obb.cx, topY + ridgeH / 2, obb.cz);
        crown.rotation.y = -obb.angle;
        crown.castShadow = true;
        bGroup.add(crown);
      } else if (roofType === 'dorm_hip' || roofType === 'dorm_solar') {
        // 学生公寓与教工宿舍深灰坡屋顶（084-089及教工宿舍加装蓝色屋顶太阳能阵列）
        const roof = createHipRoof(obb.length * 0.94, obb.width * 0.92, 2.3, dormRoofMat);
        roof.position.set(obb.cx, topY + 0.28, obb.cz);
        roof.rotation.y = -obb.angle;
        bGroup.add(roof);

        if (roofType === 'dorm_solar') {
          const solarGroup = new THREE.Group();
          solarGroup.position.set(obb.cx, topY + 1.85, obb.cz);
          solarGroup.rotation.y = -obb.angle;
          const numPanels = Math.min(5, Math.max(2, Math.floor(obb.length / 9)));
          for (let sp = 0; sp < numPanels; sp += 1) {
            const px = ((sp + 0.5) / numPanels - 0.5) * obb.length * 0.65;
            const panel = new THREE.Mesh(solarPanelGeo, solarMat);
            panel.position.set(px, 0.2, obb.width * 0.18);
            panel.rotation.x = 0.28;
            solarGroup.add(panel);
          }
          bGroup.add(solarGroup);
        }
      } else if (roofType === 'blue_shed') {
        // 西北角蓝色金属屋面平房（对照 2.5D 地图 095原仓库/大车棚）
        const roof = createGableRoof(obb.length * 0.96, obb.width * 0.96, 1.8, blueRoofMat, mats.trimMat);
        roof.position.set(obb.cx, topY + 0.2, obb.cz);
        roof.rotation.y = -obb.angle;
        bGroup.add(roof);
      } else if (roofType === 'flat_slate' || roofType === 'flat_solar') {
        // 065教育科学院 / 025食堂 / 007化院 / 056商经楼 / 057物理楼：2.5D 地图蓝灰屋面与屋顶设备间
        bGroup.add(createPerimeterBand(ring, topY + 0.22, 0.85, 0.45, mats.trimMat));
        const padW = Math.min(18, obb.length * 0.34);
        const padD = Math.min(10, obb.width * 0.40);
        const equip = new THREE.Mesh(new THREE.BoxGeometry(padW, 1.8, padD), mats.trimMat);
        equip.position.set(obb.cx, topY + 0.9, obb.cz);
        equip.rotation.y = -obb.angle;
        equip.castShadow = true;
        bGroup.add(equip);
        if (roofType === 'flat_solar') {
          const panel = new THREE.Mesh(new THREE.BoxGeometry(padW * 0.8, 0.2, padD * 0.7), solarMat);
          panel.position.set(obb.cx, topY + 1.9, obb.cz);
          panel.rotation.y = -obb.angle;
          bGroup.add(panel);
        }
        if (extras.has('canteen_porch')) {
          const porch = new THREE.Mesh(new THREE.BoxGeometry(14, 0.6, 3.4), mats.trimMat);
          porch.position.set(obb.cx, 4.0, bnd.maxZ + 1.4);
          porch.castShadow = true;
          const door = new THREE.Mesh(new THREE.BoxGeometry(8, 3.3, 0.4), darkPortalMat);
          door.position.set(obb.cx, 1.9, bnd.maxZ + 0.15);
          bGroup.add(porch, door);
        }
      } else if (roofType === 'high_tower') {
        // 现代高层科研/行政塔楼：双层退台玻璃塔冠与屋顶机房（估算）
        bGroup.add(createPerimeterBand(ring, topY + 0.28, 1.0, 0.52, mats.trimMat));
        const crownW = Math.min(24, obb.length * 0.54);
        const crownD = Math.min(14, obb.width * 0.56);
        const core = new THREE.Mesh(new THREE.BoxGeometry(crownW, 2.8, crownD), mats.trimMat);
        core.position.set(obb.cx, topY + 1.4, obb.cz);
        core.rotation.y = -obb.angle;
        core.castShadow = true;
        const capGlass = new THREE.Mesh(new THREE.BoxGeometry(crownW * 0.84, 0.75, crownD * 0.84), skylightMat);
        capGlass.position.set(obb.cx, topY + 3.15, obb.cz);
        capGlass.rotation.y = -obb.angle;
        bGroup.add(core, capGlass);
      } else if (roofType === 'sloped_hall') {
        // 大跨度斜面玻璃与台阶冠顶文体/图书馆原型（如昭文馆、大礼堂，估算）
        bGroup.add(createPerimeterBand(ring, topY + 0.25, 0.9, 0.48, mats.trimMat));
        const hallW = Math.min(34, obb.length * 0.72);
        const hallD = Math.min(24, obb.width * 0.66);
        const step1 = new THREE.Mesh(new THREE.BoxGeometry(hallW, 1.8, hallD), mats.roofTileMat);
        step1.position.set(obb.cx, topY + 0.9, obb.cz);
        step1.rotation.y = -obb.angle;
        step1.castShadow = true;
        const sky = new THREE.Mesh(new THREE.BoxGeometry(hallW * 0.72, 0.9, hallD * 0.65), skylightMat);
        sky.position.set(obb.cx, topY + 2.15, obb.cz);
        sky.rotation.y = -obb.angle;
        bGroup.add(step1, sky);
      } else if (roofType === 'gable') {
        const roof = createGableRoof(obb.length * 0.95, obb.width * 0.95, 3.2, mats.roofTileMat, mats.trimMat);
        roof.position.set(obb.cx, topY + 0.28, obb.cz);
        roof.rotation.y = -obb.angle;
        bGroup.add(roof);
        if (extras.has('boiler_chimney')) {
          const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.68, 12.5, 10), mats.plinthMat);
          stack.position.set(obb.cx - 3, topY + 5.2, obb.cz);
          stack.castShadow = true;
          bGroup.add(stack);
        }
      } else if (roofType === 'library_crown') {
        // === 039敬文图书馆（严格对照 039敬文图书馆.jpg & 05/06/16 号实景图） ===
        bGroup.add(createPerimeterBand(ring, topY + 0.25, 1.1, 0.55, mats.trimMat));

        const libGroup = new THREE.Group();
        libGroup.position.set(obb.cx, 0, obb.cz);

        // 屋顶标志性超大蓝绿采光玻璃中庭天窗（严格对照官方 2.5D 地图 039敬文图书馆屋顶！）
        const atriumW = Math.min(26, bnd.width * 0.58);
        const atriumD = Math.min(28, bnd.depth * 0.54);
        const atriumBase = new THREE.Mesh(new THREE.BoxGeometry(atriumW + 1.2, 1.3, atriumD + 1.2), mats.trimMat);
        atriumBase.position.y = topY + 0.65;
        atriumBase.castShadow = true;
        const atriumGlass = new THREE.Mesh(new THREE.BoxGeometry(atriumW, 0.45, atriumD), skylightMat);
        atriumGlass.position.y = topY + 1.48;
        libGroup.add(atriumBase, atriumGlass);

        // 二层突出白色石材门廊（精准外挑于正南图书馆广场）
        const porticoW = 24;
        const porticoD = 6.0;
        const porticoH = 6.8;
        const southZ = (bnd.maxZ - obb.cz) + porticoD * 0.42;

        const fascia = new THREE.Mesh(new THREE.BoxGeometry(porticoW, 2.4, porticoD), mats.trimMat);
        fascia.position.set(0, porticoH - 0.8, southZ);
        fascia.castShadow = true;
        libGroup.add(fascia);

        for (const px of [-10.2, -4.6, 4.6, 10.2]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(1.15, porticoH - 1.5, 1.15), mats.trimMat);
          pier.position.set(px, (porticoH - 1.5) / 2, southZ + porticoD * 0.36);
          pier.castShadow = true;
          libGroup.add(pier);
        }
        const glassEntry = new THREE.Mesh(new THREE.BoxGeometry(11.4, 4.2, 0.5), darkPortalMat);
        glassEntry.position.set(0, 2.3, southZ - porticoD * 0.35);
        libGroup.add(glassEntry);

        const steps = new THREE.Mesh(new THREE.BoxGeometry(porticoW + 2.4, 0.65, porticoD + 2.4), mats.plinthMat);
        steps.position.set(0, 0.32, southZ + 0.7);
        steps.receiveShadow = true;
        libGroup.add(steps);

        const libTitle = (building.名称 || '图书馆').replace(/^\d+/, '');
        const signTex = getSignTexture(libTitle, 'library_sign');
        const signPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(13.2, 2.2),
          new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 })
        );
        signPlane.position.set(0, porticoH - 0.8, southZ + porticoD * 0.5 + 0.08);
        libGroup.add(signPlane);

        bGroup.add(libGroup);
      } else if (roofType === 'gym_25d' || roofType === 'curved_gym') {
        // 大跨度平屋面体育馆 + 红砖前厅
        bGroup.add(createPerimeterBand(ring, topY + 0.25, 0.85, 0.5, mats.trimMat));
        const vault = createCurvedGymRoof(obb.length * 0.88, obb.width * 0.86, mats.roofTileMat);
        vault.position.set(obb.cx, topY + 0.2, obb.cz);
        vault.rotation.y = -obb.angle;
        bGroup.add(vault);

        const entry = new THREE.Group();
        entry.position.set(obb.cx, 0, bnd.maxZ + 1.6);
        const redWall = new THREE.Mesh(new THREE.BoxGeometry(18, 4.2, 3.2), gymBrickMat);
        redWall.position.y = 2.1;
        redWall.castShadow = true;
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.65, 4.2), mats.trimMat);
        canopy.position.y = 4.4;
        canopy.castShadow = true;
        const door = new THREE.Mesh(new THREE.BoxGeometry(8.5, 3.2, 0.4), darkPortalMat);
        door.position.set(0, 1.7, 1.65);
        const gymLabel = (building.名称 || '体育馆').replace(/^\d+/, '').split('').join(' ');
        const gymSignTex = getSignTexture(gymLabel, 'granite_gold');
        const gymSign = new THREE.Mesh(
          new THREE.PlaneGeometry(8.5, 1.8),
          new THREE.MeshStandardMaterial({ map: gymSignTex, transparent: true, roughness: 0.35 })
        );
        gymSign.position.set(0, 5.2, 1.7);
        entry.add(redWall, canopy, door, gymSign);
        bGroup.add(entry);
      } else {
        // 严格沿真实多边形轮廓生成女儿墙（彻底消除多边形/L型/U型楼宇的悬空矩形顶框！）
        bGroup.add(createPerimeterBand(ring, topY + 0.24, 0.82, 0.42, mats.trimMat));

        // 规整大中型平顶教学楼/公寓补充小巧屋顶楼梯间（严格内缩于质心，绝不越界）
        if (fillRatio >= 0.78 && obb.length > 26 && obb.width > 12 && (building.层数 || 3) >= 3) {
          const pentW = Math.min(8.5, obb.length * 0.20);
          const pentD = Math.min(5.5, obb.width * 0.28);
          const pent = new THREE.Mesh(new THREE.BoxGeometry(pentW, 2.0, pentD), mats.trimMat);
          pent.position.set(obb.cx, topY + 1.0, obb.cz);
          pent.rotation.y = -obb.angle;
          pent.castShadow = true;
          bGroup.add(pent);
        }

        if (extras.has('canteen_porch')) {
          const porch = new THREE.Mesh(new THREE.BoxGeometry(14, 0.6, 3.4), mats.trimMat);
          porch.position.set(obb.cx, 4.0, bnd.maxZ + 1.4);
          porch.castShadow = true;
          const door = new THREE.Mesh(new THREE.BoxGeometry(8, 3.3, 0.4), darkPortalMat);
          door.position.set(obb.cx, 1.9, bnd.maxZ + 0.15);
          bGroup.add(porch, door);
        }
      }
    }

    // 长明灯教室：仅暮色/午夜点亮暖光窗与柔光晕
    if (extras.has('night_light_window')) {
      const lampMat = new THREE.MeshStandardMaterial({
        color: '#ffe8a8',
        emissive: '#ffb84d',
        emissiveMap: null,
        emissiveIntensity: 0.02,
        roughness: 0.35,
      });
      nightLightMats.push(lampMat);
      const winX = obb.cx + 3.2;
      const winY = Math.min(topY - 1.5, 8.8);
      const winZ = bnd.maxZ + 0.14;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), lampMat);
      win.position.set(winX, winY, winZ);
      const haloMat = new THREE.MeshBasicMaterial({
        map: softGlowTex,
        color: '#ffd98a',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      nightLightHalos.push(haloMat);
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4.4), haloMat);
      halo.position.set(winX, winY, winZ + 0.06);
      const glowLight = new THREE.PointLight('#ffcc70', 0, 28, 1.8);
      glowLight.position.set(winX, winY, winZ + 1.8);
      nightPointLights.push(glowLight);
      bGroup.add(win, halo, glowLight);
    }

    const center = ringCenter(ring);
    const meta = {
      kind: 'building',
      id: building.OSMid,
      name: building.名称,
      category: building.分类 || '教学办公',
      levels: building.层数,
      height,
      major: Boolean(building.核心地标),
      journal: Boolean(building.手账收录),
      source: building.数据来源,
      photo: building.实景图 || '',
      description: building.简介 || `扬州大学${campusName}建筑。`,
      center: { x: center.x, y: height * 0.5, z: center.z },
      topY: height + (roofType === 'flat_parapet' ? 3 : 6),
      span: Math.max(obb.length, obb.width),
    };

    for (const pm of highlightMeshes) {
      pm.userData.pickMeta = meta;
      pickables.push(pm);
    }
    buildingRecords.set(building.OSMid, { group: bGroup, bodyMesh, highlightMeshes, meta });
    buildingsGroup.add(bGroup);
  }

  const selectEdgeMat = new THREE.LineBasicMaterial({ color: '#ffd56b', linewidth: 2 });
  const selectTintMat = new THREE.MeshBasicMaterial({
    color: '#ffd56b',
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const hoverEdgeMat = new THREE.LineBasicMaterial({ color: '#9effec', linewidth: 2 });
  const hoverTintMat = new THREE.MeshBasicMaterial({
    color: '#58e6c8',
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });

  function applyOverlay(rec, tintMat, edgeMat, list) {
    const meshes = rec.highlightMeshes || [rec.bodyMesh];
    for (const m of meshes) {
      if (!m || !m.parent) continue;
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 25), edgeMat);
      edge.position.copy(m.position);
      edge.rotation.copy(m.rotation);
      edge.scale.copy(m.scale);
      const tint = new THREE.Mesh(m.geometry, tintMat);
      tint.position.copy(m.position);
      tint.rotation.copy(m.rotation);
      tint.scale.copy(m.scale);
      m.parent.add(tint, edge);
      list.push({ obj: tint, disposeGeo: false }, { obj: edge, disposeGeo: true });
    }
  }

  function clearOverlays(list) {
    while (list.length > 0) {
      const item = list.pop();
      item.obj.parent?.remove(item.obj);
      if (item.disposeGeo) item.obj.geometry.dispose();
    }
  }

  let selectedId = null;
  const highlightOverlays = [];
  function setHighlight(osmId) {
    if (selectedId === osmId) return;
    selectedId = osmId || null;
    clearOverlays(highlightOverlays);
    if (!selectedId || !buildingRecords.has(selectedId)) return;
    applyOverlay(buildingRecords.get(selectedId), selectTintMat, selectEdgeMat, highlightOverlays);
  }

  let hoveredId = null;
  const hoverOverlays = [];
  function setHover(osmId) {
    const nextId = osmId || null;
    if (hoveredId === nextId) return;
    hoveredId = nextId;
    clearOverlays(hoverOverlays);
    if (!hoveredId || !buildingRecords.has(hoveredId)) return;
    applyOverlay(buildingRecords.get(hoveredId), hoverTintMat, hoverEdgeMat, hoverOverlays);
  }

  return {
    buildingsGroup,
    pickables,
    facadeMaterials,
    nightLightMats,
    nightLightHalos,
    nightPointLights,
    buildingRecords,
    setHighlight,
    setHover,
  };
}
