// 静态装饰件空间分块合批（全画质生效）：
// 将建筑群 / 环境景观中大量不可交互的静态 Mesh，按「材质 + 分块 + 属性签名 + 阴影标记」合并为单个 Mesh，
// 把主画面、阴影与水面倒影三遍场景绘制的 Draw Call 一并压低；保留可拾取地标、建筑高亮主体、
// 透明 / 实例化 / 蒙皮对象、自定义着色器对象，以及标记了 userData.noMerge 的动态组。
import * as THREE from 'three';
import { yieldFrame } from './frame-yield.js';

// 估算：120m 见方分块，兼顾视锥剔除粒度（避免整校合批后无法裁剪）与合批收益
const DEFAULT_CHUNK_SIZE = 120;
const SAFE_ATTRIBUTES = new Set(['position', 'normal', 'uv', 'uv1', 'uv2', 'color']);

function geometrySignature(geo) {
  const names = Object.keys(geo.attributes);
  for (const name of names) {
    if (!SAFE_ATTRIBUTES.has(name)) return null;
  }
  const pos = geo.attributes.position;
  if (!pos || !geo.attributes.normal) return null;
  if (pos.itemSize !== 3 || geo.attributes.normal.itemSize !== 3) return null;
  if (geo.morphAttributes && Object.keys(geo.morphAttributes).length > 0) return null;
  if (geo.isInstancedBufferGeometry) return null;
  const dr = geo.drawRange;
  if (dr && (dr.start !== 0 || dr.count !== Infinity)) return null;
  let sig = '';
  for (const name of names.slice().sort()) {
    const attr = geo.attributes[name];
    if (attr.isInterleavedBufferAttribute) return null;
    sig += `${name}:${attr.itemSize},`;
  }
  return `${sig}${geo.index ? 'idx' : 'raw'}`;
}

function isMergeableMesh(obj) {
  if (!obj.isMesh) return false;
  if (obj.isInstancedMesh || obj.isSkinnedMesh || obj.isBatchedMesh) return false;
  if (obj.userData.noMerge || obj.userData.pickMeta) return false;
  if (Array.isArray(obj.material)) return false;
  const mat = obj.material;
  if (!mat || mat.isShaderMaterial || mat.isRawShaderMaterial) return false;
  if (mat.userData?.noMerge) return false;
  if (mat.transparent || mat.depthWrite === false) return false;
  if (mat.blending !== undefined && mat.blending !== THREE.NormalBlending) return false;
  if (!obj.geometry || !obj.geometry.attributes || !obj.geometry.attributes.position) return false;
  return true;
}

function mergeBucket(items, material) {
  const first = items[0].mesh;
  const indexed = Boolean(first.geometry.index);
  const attrNames = Object.keys(first.geometry.attributes).sort();
  let totalVerts = 0;
  let totalIndices = 0;
  for (const { mesh } of items) {
    const geo = mesh.geometry;
    totalVerts += geo.attributes.position.count;
    if (indexed) totalIndices += geo.index.count;
  }
  const outArrays = {};
  for (const name of attrNames) {
    const itemSize = first.geometry.attributes[name].itemSize;
    outArrays[name] = { itemSize, array: new Float32Array(totalVerts * itemSize) };
  }
  let indexArray = null;
  if (indexed) {
    indexArray = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);
  }

  let vOffset = 0;
  let iOffset = 0;
  for (const { mesh, matrix } of items) {
    const geo = mesh.geometry;
    const e = matrix.elements;
    // 世界矩阵左上 3×3 与位置列（列主序）
    const a = e[0], b = e[4], c = e[8];
    const d = e[1], f = e[5], g = e[9];
    const h = e[2], i = e[6], j = e[10];
    const tx = e[12], ty = e[13], tz = e[14];
    // 法线矩阵 = 逆转置（用伴随矩阵，归一化后无需除行列式）
    const c00 = f * j - g * i, c01 = -(d * j - g * h), c02 = d * i - f * h;
    const c10 = -(b * j - c * i), c11 = a * j - c * h, c12 = -(a * i - b * h);
    const c20 = b * g - c * f, c21 = -(a * g - c * d), c22 = a * f - b * d;

    const posAttr = geo.attributes.position;
    const vc = posAttr.count;
    const posSrc = posAttr.array;
    const posDst = outArrays.position.array;
    const posBase = vOffset * 3;
    const posFast = posSrc instanceof Float32Array && !posAttr.normalized;
    if (posFast) {
      for (let k = 0; k < vc; k += 1) {
        const k3 = k * 3;
        const x = posSrc[k3];
        const y = posSrc[k3 + 1];
        const z = posSrc[k3 + 2];
        const o = posBase + k3;
        posDst[o] = a * x + b * y + c * z + tx;
        posDst[o + 1] = d * x + f * y + g * z + ty;
        posDst[o + 2] = h * x + i * y + j * z + tz;
      }
    } else {
      for (let k = 0; k < vc; k += 1) {
        const x = posAttr.getX(k);
        const y = posAttr.getY(k);
        const z = posAttr.getZ(k);
        const o = posBase + k * 3;
        posDst[o] = a * x + b * y + c * z + tx;
        posDst[o + 1] = d * x + f * y + g * z + ty;
        posDst[o + 2] = h * x + i * y + j * z + tz;
      }
    }

    const nrmAttr = geo.attributes.normal;
    const nrmSrc = nrmAttr.array;
    const nrmDst = outArrays.normal.array;
    const nrmFast = nrmSrc instanceof Float32Array && !nrmAttr.normalized;
    for (let k = 0; k < vc; k += 1) {
      let nx, ny, nz;
      if (nrmFast) {
        const k3 = k * 3;
        nx = nrmSrc[k3];
        ny = nrmSrc[k3 + 1];
        nz = nrmSrc[k3 + 2];
      } else {
        nx = nrmAttr.getX(k);
        ny = nrmAttr.getY(k);
        nz = nrmAttr.getZ(k);
      }
      let ox = c00 * nx + c01 * ny + c02 * nz;
      let oy = c10 * nx + c11 * ny + c12 * nz;
      let oz = c20 * nx + c21 * ny + c22 * nz;
      const len = Math.hypot(ox, oy, oz);
      if (len > 1e-8) {
        ox /= len;
        oy /= len;
        oz /= len;
      }
      const o = posBase + k * 3;
      nrmDst[o] = ox;
      nrmDst[o + 1] = oy;
      nrmDst[o + 2] = oz;
    }

    for (let ai = 0; ai < attrNames.length; ai += 1) {
      const name = attrNames[ai];
      if (name === 'position' || name === 'normal') continue;
      const srcAttr = geo.attributes[name];
      const dst = outArrays[name];
      const is = dst.itemSize;
      const srcArr = srcAttr.array;
      const base = vOffset * is;
      if (srcArr instanceof Float32Array && !srcAttr.normalized) {
        dst.array.set(srcArr, base);
      } else {
        for (let k = 0; k < vc; k += 1) {
          const o = base + k * is;
          dst.array[o] = srcAttr.getX(k);
          if (is > 1) dst.array[o + 1] = srcAttr.getY(k);
          if (is > 2) dst.array[o + 2] = srcAttr.getZ(k);
          if (is > 3) dst.array[o + 3] = srcAttr.getW(k);
        }
      }
    }

    if (indexed) {
      const srcIdx = geo.index.array;
      const len = geo.index.count;
      for (let k = 0; k < len; k += 1) indexArray[iOffset + k] = srcIdx[k] + vOffset;
      iOffset += len;
    }
    vOffset += vc;
  }

  const merged = new THREE.BufferGeometry();
  for (const name of attrNames) {
    merged.setAttribute(name, new THREE.BufferAttribute(outArrays[name].array, outArrays[name].itemSize));
  }
  if (indexed) merged.setIndex(new THREE.BufferAttribute(indexArray, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();

  const mesh = new THREE.Mesh(merged, material);
  mesh.name = '静态合批';
  mesh.castShadow = first.castShadow;
  mesh.receiveShadow = first.receiveShadow;
  mesh.renderOrder = first.renderOrder;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export async function mergeStaticMeshes(root, { chunkSize = DEFAULT_CHUNK_SIZE, exclude = null, budgetMs = 60 } = {}) {
  const t0 = performance.now();
  if (!root) return { sourceMeshes: 0, mergedMeshes: 0, buckets: 0, ms: 0 };
  root.updateMatrixWorld(true);
  const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMatrix = new THREE.Matrix4();

  const buckets = new Map();
  const candidates = [];
  let sourceMeshes = 0;

  const walk = (obj, blocked) => {
    const skipSubtree = blocked || obj.visible === false || obj.userData.noMerge === true;
    if (!skipSubtree && isMergeableMesh(obj) && !(exclude && exclude.has(obj))) {
      const geo = obj.geometry;
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const sig = geometrySignature(geo);
      if (sig) {
        relMatrix.multiplyMatrices(rootInverse, obj.matrixWorld);
        const e = relMatrix.elements;
        // 行列式 ≤ 0（镜像/零缩放）不合批，避免绕序翻转
        const det =
          e[0] * (e[5] * e[10] - e[6] * e[9]) -
          e[4] * (e[1] * e[10] - e[7] * e[9]) +
          e[8] * (e[1] * e[6] - e[2] * e[5]);
        if (det > 1e-6) {
          if (!geo.boundingBox) geo.computeBoundingBox();
          const bb = geo.boundingBox;
          const lx = (bb.min.x + bb.max.x) * 0.5;
          const lz = (bb.min.z + bb.max.z) * 0.5;
          const wx = e[0] * lx + e[8] * lz + e[12];
          const wz = e[2] * lx + e[10] * lz + e[14];
          const cx = Math.floor(wx / chunkSize);
          const cz = Math.floor(wz / chunkSize);
          const key = `${obj.material.uuid}|${sig}|${obj.castShadow ? 1 : 0}${obj.receiveShadow ? 1 : 0}|${obj.renderOrder || 0}|${cx},${cz}`;
          let bucket = buckets.get(key);
          if (!bucket) {
            bucket = { material: obj.material, items: [] };
            buckets.set(key, bucket);
          }
          bucket.items.push({ mesh: obj, matrix: relMatrix.clone() });
          candidates.push(obj);
        }
      }
    }
    const children = obj.children;
    for (let ci = 0; ci < children.length; ci += 1) walk(children[ci], skipSubtree);
  };
  walk(root, false);

  let lastYield = performance.now();
  let mergedMeshes = 0;
  const mergedSet = new Set();
  const mergedGeometries = [];
  for (const bucket of buckets.values()) {
    if (bucket.items.length < 2) continue;
    const mergedMesh = mergeBucket(bucket.items, bucket.material);
    root.add(mergedMesh);
    mergedMeshes += 1;
    for (const { mesh } of bucket.items) {
      mergedSet.add(mesh);
      mergedGeometries.push(mesh.geometry);
    }
    if (performance.now() - lastYield > budgetMs) {
      await yieldFrame();
      lastYield = performance.now();
    }
  }
  sourceMeshes = mergedSet.size;

  // 移出被合并的原始 Mesh，并释放不再被任何保留 Mesh 引用的几何体
  const keptGeometries = new Set();
  root.traverse((obj) => {
    if (obj.isMesh && !mergedSet.has(obj) && obj.geometry) keptGeometries.add(obj.geometry);
  });
  for (const mesh of mergedSet) {
    if (mesh.parent) mesh.parent.remove(mesh);
  }
  const disposed = new Set();
  for (const geo of mergedGeometries) {
    if (keptGeometries.has(geo) || disposed.has(geo)) continue;
    disposed.add(geo);
    geo.dispose();
  }

  const stats = {
    sourceMeshes,
    mergedMeshes,
    buckets: buckets.size,
    chunks: new Set([...buckets.keys()].map((k) => k.split('|').pop())).size,
    ms: Math.round(performance.now() - t0),
  };
  root.userData.staticMerge = stats;
  return stats;
}
