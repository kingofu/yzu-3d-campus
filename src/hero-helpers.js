// 建筑几何与立面精雕共享工具模块（供 buildings.js 与各校区 hero-*.js 复用）
import * as THREE from 'three';
import { getSignTexture } from './textures.js';
import { ringBounds } from './data.js';

// 为建筑立面注入：接地环境光遮蔽 AO + 窗户室内视差映射（Interior Mapping）+ 逐室随机冷暖夜灯 + 宏尺度墙面自然层次
export function applyGroundContactAO(material, heightSpan = 2.8, minFactor = 0.66, { interiorMapping = false, cellWidth = 2.4, coolRatio = 0.28 } = {}) {
  const key = `yzu_bldg_v2_${heightSpan}_${minFactor}_${interiorMapping ? 1 : 0}_${cellWidth.toFixed(1)}_${coolRatio.toFixed(2)}`;
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBldgWorldPos;
        varying vec3 vBldgWorldNormal;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 bldgWp = modelMatrix * vec4(transformed, 1.0);
        vBldgWorldPos = bldgWp.xyz;
        vBldgWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    const interiorChunk = interiorMapping
      ? `
        float isGlass = 1.0 - smoothstep(0.16, 0.34, roughnessFactor);
        vec3 bN = normalize(vBldgWorldNormal);
        float wallFace = 1.0 - smoothstep(0.65, 0.85, abs(bN.y));
        float glassMask = isGlass * wallFace;

        float horizCoord = abs(bN.x) > abs(bN.z) ? vBldgWorldPos.z : vBldgWorldPos.x;
        float roomX = floor(horizCoord / ${cellWidth.toFixed(2)});
        float floorY = floor(max(0.0, vBldgWorldPos.y - 0.72) / 3.6);
        float faceBucket = floor((bN.x * 2.0 + bN.z * 3.0) + 0.5);
        vec2 roomId = vec2(roomX + faceBucket * 31.7, floorY + floor((vBldgWorldPos.x + vBldgWorldPos.z) * 0.04) * 19.3);
        float rHashA = fract(sin(dot(roomId, vec2(127.1, 311.7))) * 43758.5453);
        float rHashB = fract(sin(dot(roomId, vec2(269.5, 183.3))) * 43758.5453);
        float rHashC = fract(sin(dot(roomId, vec2(419.2, 371.9))) * 43758.5453);

        float wallMacro = sin(vBldgWorldPos.x * 0.14 + vBldgWorldPos.z * 0.11) * cos(vBldgWorldPos.y * 0.26) * 0.032;
        float storyFrac = fract(max(0.0, vBldgWorldPos.y - 0.72) / 3.6);
        float ledgeAo = mix(0.90, 1.0, smoothstep(0.0, 0.12, 1.0 - storyFrac));
        diffuseColor.rgb *= mix(1.0 + wallMacro, 1.0, glassMask) * mix(ledgeAo, 1.0, glassMask);

        if (glassMask > 0.02) {
          vec3 V = normalize(vBldgWorldPos - cameraPosition);
          vec3 T = normalize(abs(bN.x) > abs(bN.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0));
          vec3 B = vec3(0.0, 1.0, 0.0);
          vec3 localRay = vec3(dot(V, T), dot(V, B), -abs(dot(V, bN)) - 0.18);
          vec2 localUv = vec2(fract(horizCoord / ${cellWidth.toFixed(2)}), storyFrac);
          float depthT = 0.58 / max(0.22, -localRay.z);
          vec2 backUv = localUv + localRay.xy * depthT * 0.42;

          float inBackWall = step(0.08, backUv.x) * step(backUv.x, 0.92) * step(0.14, backUv.y) * step(backUv.y, 0.86);
          float ceilingBand = smoothstep(0.76, 0.95, backUv.y);
          float floorBand = 1.0 - smoothstep(0.06, 0.24, backUv.y);
          float curtainH = 0.72 + rHashB * 0.24;
          float curtain = smoothstep(curtainH, curtainH + 0.06, localUv.y);

          vec3 roomTint = mix(vec3(0.12, 0.17, 0.22), vec3(0.24, 0.29, 0.34), inBackWall);
          roomTint = mix(roomTint, vec3(0.32, 0.36, 0.40), ceilingBand * 0.65);
          roomTint = mix(roomTint, vec3(0.08, 0.11, 0.14), floorBand * 0.6);
          roomTint = mix(roomTint, vec3(0.46, 0.44, 0.40), curtain * 0.48 * step(0.38, rHashC));
          diffuseColor.rgb = mix(diffuseColor.rgb, roomTint, glassMask * 0.68);
        }
      `
      : '';

    const emissiveChunk = interiorMapping
      ? `
        float roomLitProb = smoothstep(0.44, 0.56, rHashA);
        float roomBright = 0.48 + rHashB * 0.98;
        vec3 warmLamp = vec3(1.00, 0.78, 0.44);
        vec3 neutralLamp = vec3(1.00, 0.90, 0.68);
        vec3 coolLamp = vec3(0.76, 0.90, 1.00);
        vec3 lampTint = rHashC < ${coolRatio.toFixed(2)}
          ? coolLamp
          : (rHashC < 0.68 ? warmLamp : neutralLamp);
        float nightCurtainDim = 1.0 - smoothstep(0.72 + rHashB * 0.22, 0.96, storyFrac) * 0.42;
        totalEmissiveRadiance *= lampTint * roomLitProb * roomBright * nightCurtainDim * (1.28 + 0.35 * step(0.84, rHashB));
      `
      : '';

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBldgWorldPos;
        varying vec3 vBldgWorldNormal;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float yzuContactAo = mix(${minFactor.toFixed(3)}, 1.0, smoothstep(0.0, ${heightSpan.toFixed(2)}, vBldgWorldPos.y));
        diffuseColor.rgb *= yzuContactAo;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        ${interiorChunk}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        ${emissiveChunk}`
      );
  };
  return material;
}

export function shapeFromRing(ring) {
  const shape = new THREE.Shape();
  ring.forEach(([x, z], index) => {
    if (index === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

export function ringArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    a += x1 * z2 - x2 * z1;
  }
  return Math.abs(a) * 0.5;
}

export function computeOrientedBox(ring) {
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

// 合并多个含 position/normal/uv 的简单几何体为单一 BufferGeometry（大幅削减建筑檐口与异形屋顶 DrawCall）
export function mergeTexturedGeometries(rawGeos) {
  const geos = rawGeos.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of geos) totalVerts += g.attributes.position.count;
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (const g of geos) {
    const pos = g.attributes.position;
    if (!g.attributes.normal) g.computeVertexNormals();
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i += 1) {
      const dst3 = (offset + i) * 3;
      const dst2 = (offset + i) * 2;
      positions[dst3] = pos.getX(i);
      positions[dst3 + 1] = pos.getY(i);
      positions[dst3 + 2] = pos.getZ(i);
      normals[dst3] = norm.getX(i);
      normals[dst3 + 1] = norm.getY(i);
      normals[dst3 + 2] = norm.getZ(i);
      if (uv) {
        uvs[dst2] = uv.getX(i);
        uvs[dst2 + 1] = uv.getY(i);
      }
    }
    offset += pos.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return merged;
}

export function createPerimeterBand(ring, yBottom, bandH, thickness, material) {
  const geos = [];
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.35) continue;
    const g = new THREE.BoxGeometry(thickness, bandH, len + thickness * 0.7);
    g.rotateY(Math.atan2(dx, dz));
    g.translate((x1 + x2) / 2, yBottom + bandH / 2, (z1 + z2) / 2);
    geos.push(g);
  }
  if (geos.length === 0) return new THREE.Group();
  const mesh = new THREE.Mesh(mergeTexturedGeometries(geos), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function normalizeFacadeUVs(geometry) {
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

function buildHipRoofGeo(length, width, roofH) {
  const hl = length / 2 + 0.55;
  const hw = width / 2 + 0.55;
  const alongX = hl >= hw;
  const ridgeHalf = alongX ? Math.max(0.45, hl - hw * 0.82) : Math.max(0.45, hw - hl * 0.82);
  const vertices = alongX
    ? new Float32Array([
      -hl, 0, -hw,
      hl, 0, -hw,
      hl, 0, hw,
      -hl, 0, hw,
      -ridgeHalf, roofH, 0,
      ridgeHalf, roofH, 0,
    ])
    : new Float32Array([
      -hl, 0, -hw,
      hl, 0, -hw,
      hl, 0, hw,
      -hl, 0, hw,
      0, roofH, -ridgeHalf,
      0, roofH, ridgeHalf,
    ]);
  const indices = alongX
    ? [
      0, 4, 5, 0, 5, 1,
      2, 5, 4, 2, 4, 3,
      1, 5, 2,
      3, 4, 0,
      0, 1, 2, 0, 2, 3,
    ]
    : [
      0, 4, 1,
      1, 4, 5, 1, 5, 2,
      2, 5, 3,
      3, 5, 4, 3, 4, 0,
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
  return geo;
}

export function createHipRoof(length, width, roofH, material) {
  const geo = buildHipRoofGeo(length, width, roofH);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// 异形（L/U/T/H 型）多边形建筑贴合式分区四坡顶：在 OBB 局部坐标系下自动拆分为若干实心翼段并合批为单 DrawCall，消除凹院悬挑穿帮
export function createPolygonHipRoof(ring, obb, roofH, material) {
  const cosA = Math.cos(-obb.angle);
  const sinA = Math.sin(-obb.angle);
  const uvRing = ring.map(([x, z]) => [x * cosA - z * sinA, x * sinA + z * cosA]);

  const ptInUv = (u, v) => {
    let inside = false;
    for (let i = 0, j = uvRing.length - 1; i < uvRing.length; j = i, i += 1) {
      const [ui, vi] = uvRing[i];
      const [uj, vj] = uvRing[j];
      if ((vi > v) !== (vj > v) && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) {
        inside = !inside;
      }
    }
    return inside;
  };

  const clusterCoords = (vals, tol = 2.2) => {
    const sorted = [...vals].sort((a, b) => a - b);
    const out = [];
    for (const val of sorted) {
      if (out.length === 0 || val - out[out.length - 1] > tol) out.push(val);
      else out[out.length - 1] = (out[out.length - 1] + val) * 0.5;
    }
    return out;
  };

  const us = clusterCoords(uvRing.map((p) => p[0]));
  const vs = clusterCoords(uvRing.map((p) => p[1]));
  if (us.length < 2 || vs.length < 2 || us.length > 14 || vs.length > 14) {
    const fallback = createHipRoof(obb.length * 0.94, obb.width * 0.94, roofH, material);
    fallback.position.set(obb.cx, 0, obb.cz);
    fallback.rotation.y = -obb.angle;
    return fallback;
  }

  const cols = us.length - 1;
  const rows = vs.length - 1;
  const grid = Array.from({ length: cols }, (_, ci) =>
    Array.from({ length: rows }, (__, ri) => {
      const cu = (us[ci] + us[ci + 1]) * 0.5;
      const cv = (vs[ri] + vs[ri + 1]) * 0.5;
      return ptInUv(cu, cv);
    })
  );

  const colRects = [];
  for (let ci = 0; ci < cols; ci += 1) {
    let ri = 0;
    while (ri < rows) {
      if (!grid[ci][ri]) { ri += 1; continue; }
      let rEnd = ri + 1;
      while (rEnd < rows && grid[ci][rEnd]) rEnd += 1;
      colRects.push({ u0: us[ci], u1: us[ci + 1], v0: vs[ri], v1: vs[rEnd], ci0: ci, ci1: ci + 1, ri0: ri, ri1: rEnd });
      ri = rEnd;
    }
  }
  const mergedRects = [];
  for (const r of colRects) {
    const prev = mergedRects.find((m) => m.ci1 === r.ci0 && m.ri0 === r.ri0 && m.ri1 === r.ri1);
    if (prev) {
      prev.u1 = r.u1;
      prev.ci1 = r.ci1;
    } else {
      mergedRects.push({ ...r });
    }
  }

  const validRects = mergedRects.filter((r) => (r.u1 - r.u0) >= 3.2 && (r.v1 - r.v0) >= 3.2);
  if (validRects.length === 0 || validRects.length > 7) {
    const fallback = createHipRoof(obb.length * 0.94, obb.width * 0.94, roofH, material);
    fallback.position.set(obb.cx, 0, obb.cz);
    fallback.rotation.y = -obb.angle;
    return fallback;
  }

  const cosB = Math.cos(obb.angle);
  const sinB = Math.sin(obb.angle);
  const wingGeos = [];
  for (const rect of validRects) {
    const wLen = rect.u1 - rect.u0;
    const wWid = rect.v1 - rect.v0;
    const cu = (rect.u0 + rect.u1) * 0.5;
    const cv = (rect.v0 + rect.v1) * 0.5;
    const wx = cu * cosB - cv * sinB;
    const wz = cu * sinB + cv * cosB;
    const localH = Math.min(roofH, Math.max(1.6, Math.min(wLen, wWid) * 0.24));
    const g = buildHipRoofGeo(wLen, wWid, localH);
    g.rotateY(-obb.angle);
    g.translate(wx, 0, wz);
    wingGeos.push(g);
  }
  const mesh = new THREE.Mesh(mergeTexturedGeometries(wingGeos), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createGableRoof(length, width, roofH, material, gableMat) {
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
  const gableUvs = new Float32Array(12);
  for (let i = 0; i < 6; i += 1) {
    gableUvs[i * 2] = vertices[i * 3 + 2] / 6;
    gableUvs[i * 2 + 1] = vertices[i * 3 + 1] / 4;
  }
  gableGeo.setAttribute('uv', new THREE.BufferAttribute(gableUvs, 2));
  const gableMesh = new THREE.Mesh(gableGeo, gableMat);
  gableMesh.castShadow = true;
  group.add(gableMesh);
  return group;
}

export function createPediment(width, height, depth, material) {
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

export function createCurvedGymRoof(length, width, material) {
  const radius = width * 0.54;
  const geo = new THREE.CylinderGeometry(radius, radius, length + 0.8, 24, 1, false, -Math.PI / 2, Math.PI);
  geo.rotateZ(Math.PI / 2);
  geo.scale(1, 0.25, 0.90);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createExtrudedPart(ring, holes, plinthH, height, mats) {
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

// UV 归一化立面方盒（7.2m × 3.6m 精准窗格平铺）
export function addUvBox(parent, cx, cz, w, d, y0, h, wallMat, roofMat, plinthMat, highlightList = null) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    const ny = Math.abs(norm.getY(i));
    if (ny > 0.7) {
      uv.setXY(i, (pos.getX(i) + cx) / 10, (pos.getZ(i) + cz) / 10);
    } else {
      const horiz = Math.abs(norm.getX(i)) > Math.abs(norm.getZ(i)) ? pos.getZ(i) : pos.getX(i);
      uv.setXY(i, horiz / 7.2, (pos.getY(i) + h * 0.5) / 3.6);
    }
  }
  uv.needsUpdate = true;
  const mesh = new THREE.Mesh(geo, [wallMat, wallMat, roofMat, plinthMat, wallMat, wallMat]);
  mesh.position.set(cx, y0 + h * 0.5, cz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (highlightList) highlightList.push(mesh);
  return mesh;
}

// 透明或实底建筑题字/校徽牌匾平面
export function createSignMesh(text, style, width, height, { transparent = true, doubleSide = false } = {}) {
  const tex = getSignTexture(text, style);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent,
    alphaTest: transparent ? 0.08 : 0,
    roughness: 0.28,
    metalness: style.includes('gold') ? 0.42 : 0.12,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
}

// 沿真实多边形边界查询指定 X 坐标处的精确南墙 Z（消除缩进/斜置建筑贴片悬空）
export function findSouthWallZAtX(ring, targetX, fallbackZ) {
  let bestZ = -Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    if ((x1 <= targetX && x2 >= targetX) || (x2 <= targetX && x1 >= targetX)) {
      const span = x2 - x1;
      const t = Math.abs(span) > 1e-4 ? (targetX - x1) / span : 0.5;
      const z = z1 + (z2 - z1) * t;
      if (z > bestZ) bestZ = z;
    }
  }
  return Number.isFinite(bestZ) ? bestZ : fallbackZ;
}

// 查询真实多边形最贴合目标方向（如最近广场/道路）的外墙边中点与外法线（避免未旋转雨棚脱体）
export function findWallEdgeFacing(ring, cx, cz, dirX = 0, dirZ = 1, minEdgeLen = 10) {
  let best = null;
  let bestScore = -Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < minEdgeLen) continue;
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    let nx = dz / len;
    let nz = -dx / len;
    if ((mx - cx) * nx + (mz - cz) * nz < 0) {
      nx = -nx;
      nz = -nz;
    }
    const align = nx * dirX + nz * dirZ;
    if (align < 0.45) continue;
    const reach = (mx - cx) * dirX + (mz - cz) * dirZ;
    const score = align * 40 + reach + Math.min(len, 40) * 0.3;
    if (score > bestScore) {
      bestScore = score;
      best = { mx, mz, nx, nz, len, rotY: Math.atan2(nx, nz) };
    }
  }
  return best;
}

// 克隆可自发光立面材质（修改底色同时保留 Interior Mapping 与夜灯着色器）
export function cloneFacadeMat(baseWallMat, tintHex, { cellWidth = 2.4, coolRatio = 0.28 } = {}) {
  const m = applyGroundContactAO(
    new THREE.MeshStandardMaterial({
      map: baseWallMat.map,
      emissive: baseWallMat.emissive.clone(),
      emissiveMap: baseWallMat.emissiveMap,
      emissiveIntensity: baseWallMat.emissiveIntensity,
      roughnessMap: baseWallMat.roughnessMap,
      roughness: 1.0,
      bumpMap: baseWallMat.bumpMap,
      bumpScale: 0.08,
      color: tintHex,
      metalness: 0.06,
      envMapIntensity: 1.2,
    }),
    2.6,
    0.66,
    { interiorMapping: true, cellWidth, coolRatio }
  );
  return m;
}
