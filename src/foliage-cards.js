// 阔叶树干几何：带主枝的程序化树干（实例化）。
// 原叶片卡面实现（图集、卡面几何、卡面材质）已移除，树冠由 environment.js 的蓬松球簇承担。
import * as THREE from 'three';

// 把一个 BufferGeometry（可带索引）按矩阵追加进数组
function appendGeometry(out, geo, matrix, color = null) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const base = out.pos.length / 3;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const nm = new THREE.Matrix3().getNormalMatrix(matrix);
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
    out.pos.push(v.x, v.y, v.z);
    if (nor) {
      n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      out.nor.push(n.x, n.y, n.z);
    } else {
      out.nor.push(0, 1, 0);
    }
    if (uv) out.uv.push(uv.getX(i), uv.getY(i));
    else out.uv.push(0, 0);
    if (color) out.col.push(color[0], color[1], color[2]);
    else out.col.push(1, 1, 1);
  }
  if (geo.index) {
    const idx = geo.index;
    for (let i = 0; i < idx.count; i += 1) out.idx.push(base + idx.getX(i));
  } else {
    for (let i = 0; i < pos.count; i += 1) out.idx.push(base + i);
  }
}

function toBufferGeometry(out) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3));
  geo.setIndex(out.idx);
  geo.computeBoundingSphere();
  return geo;
}

function makeRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 树干 + 主枝（与既有 upperTrunkGeo 同尺寸，替换后所有阔叶树共用）；主枝短而细，不抢叶片戏
export function buildBranchTrunkGeometry({ trunkH = 3.3, trunkR = 0.30, branches = 5, seed = 11 } = {}) {
  const out = { pos: [], nor: [], uv: [], col: [], idx: [] };
  const rnd = makeRand(seed);
  const bark = [0.36, 0.27, 0.2];
  const m = new THREE.Matrix4();
  const trunk = new THREE.CylinderGeometry(trunkR * 0.6, trunkR, trunkH, 7);
  trunk.translate(0, 2.85, 0);
  appendGeometry(out, trunk, m, bark);
  for (let b = 0; b < branches; b += 1) {
    const ang = (b / branches) * Math.PI * 2 + rnd() * 0.7;
    const tilt = 0.5 + rnd() * 0.3;
    const len = 1.0 + rnd() * 0.6;
    const r0 = 0.055 + rnd() * 0.02;
    const g = new THREE.CylinderGeometry(r0 * 0.45, r0, len, 5);
    g.translate(0, len * 0.5, 0);
    const rot = new THREE.Matrix4().makeRotationZ(tilt);
    const yaw = new THREE.Matrix4().makeRotationY(ang);
    const tr = new THREE.Matrix4().makeTranslation(0, 3.5 + rnd() * 0.4, 0);
    appendGeometry(out, g, tr.multiply(yaw).multiply(rot), bark);
  }
  return toBufferGeometry(out);
}
