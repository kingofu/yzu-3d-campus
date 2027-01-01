// 写实摄影级枝叶植被系统：真树皮分枝树干 + 曲面透明叶片集群卡面（球面柔化法线 + 冠内深暗 AO + 逆光透射 + 镂空投影）
import * as THREE from 'three';
import { loadStaticPbrTexture } from './textures.js';
import { GLOBAL_SNOW_UNIFORM, applyRoofSnow } from './hero-helpers.js';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';
import { getCachedBlenderSubmeshGeometrySync, getCachedBlenderBakeTextureSync } from './blender-models.js';
import { applyCyclesBakeShader } from './gltf-loader.js';

function appendGeometry(out, geo, matrix, color = null, normalCenter = null, normalBlend = 0) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const base = out.pos.length / 3;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const rad = new THREE.Vector3();
  const nm = new THREE.Matrix3().getNormalMatrix(matrix);
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
    out.pos.push(v.x, v.y, v.z);
    if (nor) {
      n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
    } else {
      n.set(0, 1, 0);
    }
    if (normalCenter && normalBlend > 0) {
      rad.copy(v).sub(normalCenter);
      if (rad.lengthSq() > 1e-6) {
        rad.normalize();
        n.multiplyScalar(1 - normalBlend).addScaledVector(rad, normalBlend).normalize();
      }
    }
    out.nor.push(n.x, n.y, n.z);
    if (uv) out.uv.push(uv.getX(i), uv.getY(i));
    else out.uv.push(0, 0);
    if (color) {
      const c = typeof color === 'function' ? color(v) : color;
      out.col.push(c[0], c[1], c[2]);
    } else {
      out.col.push(1, 1, 1);
    }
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

// 微微拱起的 2×2 曲面叶卡（打破平直纸片感，侧视同样饱满无刀片穿帮）
function createBentCardGeo(width, height, bend = 0.22) {
  const geo = new THREE.PlaneGeometry(width, height, 2, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i) / (width * 0.5 || 1);
    const y = pos.getY(i) / (height * 0.5 || 1);
    // 中心微凸、四角自然微卷
    const z = (1.0 - (x * x * 0.65 + y * y * 0.55)) * bend * Math.min(width, height);
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// 通用枝叶簇构建器：按给定卡面配置数组组装带球面柔化法线与冠内深暗 AO 的单网格几何
function buildCardClusterGeo(cards, centerY, {
  normalBlend = 0.74,
  aoMin = 0.36,
  yBottom = 2.0,
  yTop = 8.0,
  radiusRef = 2.8,
} = {}) {
  const out = { pos: [], nor: [], uv: [], col: [], idx: [] };
  const center = new THREE.Vector3(0, centerY, 0);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3(1, 1, 1);

  for (const card of cards) {
    const g = createBentCardGeo(card.w, card.h, card.bend ?? 0.20);
    if (card.flipU) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i += 1) uv.setX(i, 1.0 - uv.getX(i));
    }
    e.set(card.rx || 0, card.ry || 0, card.rz || 0, 'YXZ');
    q.setFromEuler(e);
    p.set(card.x, card.y, card.z);
    m.compose(p, q, sc);
    const toneMul = card.tone ?? 1.0;

    appendGeometry(out, g, m, (v) => {
      const hRatio = Math.max(0, Math.min(1, (v.y - yBottom) / Math.max(0.5, yTop - yBottom)));
      const dist = v.distanceTo(center);
      const rRatio = Math.max(0, Math.min(1, dist / Math.max(0.5, radiusRef)));
      // 冠心与底部强遮蔽（模拟真实光追/GI 树冠暗核），顶梢与外缘暖亮
      const ao = aoMin + (1.0 - aoMin) * (0.48 * hRatio + 0.52 * Math.pow(rRatio, 0.85));
      const shade = ao * toneMul;
      return [
        Math.min(1.22, shade * (0.94 + hRatio * 0.14)),
        Math.min(1.22, shade * (0.97 + hRatio * 0.08)),
        Math.min(1.16, shade * (1.04 - hRatio * 0.11)),
      ];
    }, center, normalBlend);
    g.dispose();
  }
  return toBufferGeometry(out);
}

// 1) 带真实树皮 UV 的分枝树干（主干 + 多级斜展主枝 + 细副枝）
export function buildBranchTrunkGeometry({
  trunkH = 3.6,
  trunkR = 0.28,
  baseY = 1.25,
  branches = 6,
  branchStartY = 3.3,
  branchLen = 1.6,
  seed = 11,
  barkRepeatY = 2.0,
  topRadiusRatio = 0.56,
  branchSpanY = 0.9,
  taperBranches = false,
} = {}) {
  const out = { pos: [], nor: [], uv: [], col: [], idx: [] };
  const rnd = makeRand(seed);
  const m = new THREE.Matrix4();
  const trunk = new THREE.CylinderGeometry(trunkR * topRadiusRatio, trunkR * 1.06, trunkH, 8, 4);
  trunk.translate(0, baseY + trunkH * 0.5, 0);
  const uv = trunk.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, uv.getY(i) * barkRepeatY);
  appendGeometry(out, trunk, m, [0.92, 0.90, 0.88]);
  trunk.dispose();

  for (let b = 0; b < branches; b += 1) {
    if (taperBranches) {
      // 塔形针叶树：沿主干自下而上按黄金角螺旋分布，逐层收短收细直达树尖
      const t = b / Math.max(1, branches - 1);
      const ang = b * 2.39996 + rnd() * 0.45;
      const tilt = 1.08 - t * 0.50 + (rnd() - 0.5) * 0.14;
      const len = branchLen * (1.0 - t * 0.68) * (0.85 + rnd() * 0.30);
      const r0 = trunkR * Math.max(0.08, 0.28 - t * 0.18);
      const g = new THREE.CylinderGeometry(r0 * 0.36, r0, len, 6);
      g.translate(0, len * 0.5, 0);
      const rot = new THREE.Matrix4().makeRotationZ(tilt);
      const yaw = new THREE.Matrix4().makeRotationY(ang);
      const tr = new THREE.Matrix4().makeTranslation(0, branchStartY + t * branchSpanY + (rnd() - 0.5) * 0.25, 0);
      appendGeometry(out, g, tr.multiply(yaw).multiply(rot), [0.80, 0.78, 0.76]);
      g.dispose();
      continue;
    }
    const ang = (b / branches) * Math.PI * 2 + rnd() * 0.65;
    const tilt = 0.42 + rnd() * 0.42;
    const len = branchLen * (0.78 + rnd() * 0.46);
    const r0 = trunkR * (0.28 + rnd() * 0.10);
    const g = new THREE.CylinderGeometry(r0 * 0.36, r0, len, 6);
    g.translate(0, len * 0.5, 0);
    const rot = new THREE.Matrix4().makeRotationZ(tilt);
    const yaw = new THREE.Matrix4().makeRotationY(ang);
    const tr = new THREE.Matrix4().makeTranslation(0, branchStartY + rnd() * 0.9, 0);
    appendGeometry(out, g, tr.multiply(yaw).multiply(rot), [0.80, 0.78, 0.76]);
    g.dispose();
  }
  return toBufferGeometry(out);
}

// 2) 阔叶乔木（法桐 / 香樟 / 银杏 / 枫树）：38 片多角度交错曲面叶簇卡，饱满伞冠 + 透光锯齿剪影
export function buildBroadleafCanopyCardsGeo(seed = 101) {
  const rnd = makeRand(seed);
  const cards = [];
  const cx = 0;
  const cy = 5.45;
  const cz = 0;

  // 内部暗核骨架卡（柔和内芯，保持丰富深翠暗部而非死黑）
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2 + rnd() * 0.4;
    cards.push({
      x: cx + Math.cos(ang) * 0.72,
      y: cy - 0.10 + (rnd() - 0.5) * 0.9,
      z: cz + Math.sin(ang) * 0.72,
      w: 3.35,
      h: 3.10,
      rx: (rnd() - 0.5) * 0.55,
      ry: ang + Math.PI * 0.5,
      rz: (rnd() - 0.5) * 0.48,
      bend: 0.26,
      tone: 0.84,
      flipU: i % 2 === 0,
    });
  }

  // 外层三维伞形叶团（3 层环形 + 顶冠，共 36 张，饱满柔和且无明显交叉平板接缝）
  const rings = [
    { n: 12, y: 4.35, rMin: 1.50, rMax: 2.40, w: 2.95, h: 2.72, tilt: 0.30, tone: 0.92 },
    { n: 13, y: 5.55, rMin: 1.65, rMax: 2.55, w: 3.05, h: 2.82, tilt: -0.18, tone: 1.02 },
    { n: 8, y: 6.75, rMin: 0.90, rMax: 1.68, w: 2.75, h: 2.50, tilt: -0.58, tone: 1.09 },
    { n: 3, y: 7.45, rMin: 0.18, rMax: 0.58, w: 2.45, h: 2.30, tilt: -1.05, tone: 1.14 },
  ];
  for (const ring of rings) {
    for (let i = 0; i < ring.n; i += 1) {
      const ang = (i / ring.n) * Math.PI * 2 + (rnd() - 0.5) * 0.48;
      const rad = ring.rMin + rnd() * (ring.rMax - ring.rMin);
      const px = cx + Math.cos(ang) * rad;
      const pz = cz + Math.sin(ang) * rad;
      const py = ring.y + (rnd() - 0.5) * 0.65;
      const sc = 0.88 + rnd() * 0.28;
      cards.push({
        x: px,
        y: py,
        z: pz,
        w: ring.w * sc,
        h: ring.h * sc,
        rx: ring.tilt + (rnd() - 0.5) * 0.45,
        ry: Math.atan2(px, pz) + (rnd() - 0.5) * 0.72,
        rz: (rnd() - 0.5) * 0.52,
        bend: 0.24,
        tone: ring.tone * (0.93 + rnd() * 0.14),
        flipU: rnd() > 0.5,
      });
    }
  }
  return buildCardClusterGeo(cards, cy, { normalBlend: 0.82, aoMin: 0.56, yBottom: 3.1, yTop: 8.1, radiusRef: 2.95 });
}

// 3) 挺拔水杉（Metasequoia）：10 层紧凑重叠羽状层盘 + 顶尖合抱锥簇，消除层间大缝与顶层悬浮（高 3.0..13.2m）
export function buildMetasequoiaCanopyCardsGeo(seed = 202) {
  const rnd = makeRand(seed);
  const cards = [];
  const tiers = [
    { y: 3.5, r: 1.45, n: 5, w: 3.00, h: 2.55, rx: -0.82, tone: 0.86 },
    { y: 4.5, r: 1.40, n: 5, w: 2.90, h: 2.45, rx: -0.77, tone: 0.92 },
    { y: 5.5, r: 1.32, n: 5, w: 2.78, h: 2.36, rx: -0.72, tone: 0.96 },
    { y: 6.5, r: 1.22, n: 5, w: 2.62, h: 2.24, rx: -0.66, tone: 1.00 },
    { y: 7.5, r: 1.10, n: 5, w: 2.45, h: 2.10, rx: -0.61, tone: 1.03 },
    { y: 8.5, r: 0.96, n: 4, w: 2.24, h: 1.96, rx: -0.56, tone: 1.06 },
    { y: 9.45, r: 0.80, n: 4, w: 2.02, h: 1.82, rx: -0.51, tone: 1.09 },
    { y: 10.35, r: 0.63, n: 4, w: 1.80, h: 1.68, rx: -0.46, tone: 1.11 },
    { y: 11.2, r: 0.46, n: 4, w: 1.58, h: 1.56, rx: -0.41, tone: 1.13 },
    { y: 11.95, r: 0.28, n: 4, w: 1.38, h: 1.50, rx: -0.36, tone: 1.15 },
  ];
  for (let ti = 0; ti < tiers.length; ti += 1) {
    const t = tiers[ti];
    for (let i = 0; i < t.n; i += 1) {
      const ang = (i / t.n) * Math.PI * 2 + ti * 0.58 + (rnd() - 0.5) * 0.34;
      const rad = t.r * (0.72 + rnd() * 0.38);
      const px = Math.cos(ang) * rad;
      const pz = Math.sin(ang) * rad;
      cards.push({
        x: px,
        y: t.y + (rnd() - 0.5) * 0.30,
        z: pz,
        w: t.w * (0.90 + rnd() * 0.22),
        h: t.h * (0.90 + rnd() * 0.22),
        rx: t.rx + (rnd() - 0.5) * 0.16,
        ry: Math.atan2(px, pz) + (rnd() - 0.5) * 0.55,
        rz: (rnd() - 0.5) * 0.22,
        bend: 0.22,
        tone: t.tone * (0.93 + rnd() * 0.14),
        flipU: (i + ti) % 2 === 0,
      });
    }
  }
  // 顶部锥形尖簇：4 片柔和合抱卡封住树尖（收敛尖细毛刺感）
  for (let i = 0; i < 4; i += 1) {
    const ang = (i / 4) * Math.PI * 2 + 0.35;
    const px = Math.cos(ang) * 0.12;
    const pz = Math.sin(ang) * 0.12;
    cards.push({
      x: px,
      y: 12.38,
      z: pz,
      w: 1.32,
      h: 1.40,
      rx: -0.24 + (rnd() - 0.5) * 0.10,
      ry: Math.atan2(px, pz) + (rnd() - 0.5) * 0.25,
      rz: (rnd() - 0.5) * 0.14,
      bend: 0.18,
      tone: 1.16,
      flipU: i % 2 === 0,
    });
  }
  // 降低球面法线混合权重（0.42），保留各层枝盘自身朝上法线，让水杉自下而上逐层自然挂雪而非半腰“蘸白漆”
  return buildCardClusterGeo(cards, 7.6, { normalBlend: 0.42, aoMin: 0.58, yBottom: 3.0, yTop: 13.2, radiusRef: 2.45 });
}

// 4) 宽展层状雪松（Cedar / Spruce）：8 层紧凑重叠枝盘（底舒上层收拢）+ 顶尖合抱锥簇（高 2.5..9.8m）
export function buildCedarCanopyCardsGeo(seed = 303) {
  const rnd = makeRand(seed);
  const cards = [];
  const tiers = [
    { y: 2.9, r: 2.05, n: 8, w: 3.35, h: 2.90, rx: -1.08, tone: 0.84 },
    { y: 3.85, r: 1.90, n: 7, w: 3.18, h: 2.74, rx: -0.98, tone: 0.90 },
    { y: 4.8, r: 1.70, n: 7, w: 2.92, h: 2.50, rx: -0.88, tone: 0.96 },
    { y: 5.75, r: 1.45, n: 6, w: 2.60, h: 2.24, rx: -0.78, tone: 1.01 },
    { y: 6.7, r: 1.18, n: 5, w: 2.26, h: 1.98, rx: -0.68, tone: 1.05 },
    { y: 7.6, r: 0.88, n: 5, w: 1.96, h: 1.76, rx: -0.58, tone: 1.09 },
    { y: 8.45, r: 0.55, n: 4, w: 1.66, h: 1.56, rx: -0.48, tone: 1.13 },
  ];
  for (let ti = 0; ti < tiers.length; ti += 1) {
    const t = tiers[ti];
    for (let i = 0; i < t.n; i += 1) {
      const ang = (i / t.n) * Math.PI * 2 + ti * 0.62 + (rnd() - 0.5) * 0.28;
      const rad = t.r * (0.74 + rnd() * 0.36);
      const px = Math.cos(ang) * rad;
      const pz = Math.sin(ang) * rad;
      cards.push({
        x: px,
        y: t.y + (rnd() - 0.5) * 0.24,
        z: pz,
        w: t.w * (0.92 + rnd() * 0.20),
        h: t.h * (0.92 + rnd() * 0.20),
        rx: t.rx + (rnd() - 0.5) * 0.16,
        ry: Math.atan2(px, pz) + (rnd() - 0.5) * 0.45,
        rz: (rnd() - 0.5) * 0.20,
        bend: 0.24,
        tone: t.tone * (0.93 + rnd() * 0.14),
        flipU: i % 2 === 0,
      });
    }
  }
  // 顶部合抱锥簇：4 片竖斜合抱卡封住 9.45m 树干尖梢
  for (let i = 0; i < 4; i += 1) {
    const ang = (i / 4) * Math.PI * 2 + 0.42;
    const px = Math.cos(ang) * 0.10;
    const pz = Math.sin(ang) * 0.10;
    cards.push({
      x: px,
      y: 9.22,
      z: pz,
      w: 1.28,
      h: 1.48,
      rx: -0.22 + (rnd() - 0.5) * 0.10,
      ry: Math.atan2(px, pz) + (rnd() - 0.5) * 0.25,
      rz: (rnd() - 0.5) * 0.14,
      bend: 0.18,
      tone: 1.18,
      flipU: i % 2 === 0,
    });
  }
  // 降低球面法线混合权重（0.46），让雪松每一层枝盘都能承接自然层级积雪
  return buildCardClusterGeo(cards, 5.8, { normalBlend: 0.46, aoMin: 0.54, yBottom: 2.5, yTop: 9.8, radiusRef: 3.0 });
}

// 5) 滨水垂柳（Weeping Willow）：顶部蓬松圆冠 + 外圈垂坠柳帘
export function buildWillowCanopyCardsGeo(seed = 404) {
  const rnd = makeRand(seed);
  const cards = [];
  const cx = 0;
  const cy = 4.25;
  const cz = 0.45;
  // 顶部伞冠
  for (let i = 0; i < 10; i += 1) {
    const ang = (i / 10) * Math.PI * 2 + rnd() * 0.35;
    const rad = 0.75 + rnd() * 1.15;
    const px = cx + Math.cos(ang) * rad;
    const pz = cz + Math.sin(ang) * rad;
    cards.push({
      x: px,
      y: 5.05 + (rnd() - 0.5) * 0.55,
      z: pz,
      w: 2.45 + rnd() * 0.45,
      h: 2.25 + rnd() * 0.45,
      rx: -0.78 + (rnd() - 0.5) * 0.35,
      ry: Math.atan2(px - cx, pz - cz),
      rz: (rnd() - 0.5) * 0.35,
      bend: 0.20,
      tone: 1.04,
      flipU: i % 2 === 0,
    });
  }
  // 外圈自然垂落柳帘（16 片垂直轻斜垂幕）
  for (let i = 0; i < 16; i += 1) {
    const ang = (i / 16) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
    const rad = 1.35 + rnd() * 0.95;
    const px = cx + Math.cos(ang) * rad;
    const pz = cz + Math.sin(ang) * rad;
    cards.push({
      x: px,
      y: 3.25 + (rnd() - 0.5) * 0.55,
      z: pz,
      w: 2.15 + rnd() * 0.55,
      h: 3.35 + rnd() * 0.65,
      rx: 0.10 + (rnd() - 0.5) * 0.18,
      ry: Math.atan2(px - cx, pz - cz) + (rnd() - 0.5) * 0.45,
      rz: (rnd() - 0.5) * 0.14,
      bend: 0.16,
      tone: 0.88 + rnd() * 0.22,
      flipU: i % 2 === 1,
    });
  }
  return buildCardClusterGeo(cards, cy, { normalBlend: 0.78, aoMin: 0.58, yBottom: 1.5, yTop: 6.3, radiusRef: 2.8 });
}

// 6) 修剪灌木丛（黄杨 / 红叶石楠 / 金叶女贞）：12 片紧凑交错灌木叶簇
export function buildShrubCardsGeo(seed = 505) {
  const rnd = makeRand(seed);
  const cards = [];
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2 + rnd() * 0.4;
    const rad = 0.28 + rnd() * 0.36;
    const px = Math.cos(ang) * rad;
    const pz = Math.sin(ang) * rad;
    cards.push({
      x: px,
      y: 0.52 + (rnd() - 0.5) * 0.18,
      z: pz,
      w: 1.32 + rnd() * 0.28,
      h: 1.05 + rnd() * 0.22,
      rx: -0.25 + (rnd() - 0.5) * 0.35,
      ry: Math.atan2(px, pz) + (rnd() - 0.5) * 0.65,
      rz: (rnd() - 0.5) * 0.35,
      bend: 0.20,
      tone: 0.88 + rnd() * 0.20,
      flipU: i % 2 === 0,
    });
  }
  for (let i = 0; i < 4; i += 1) {
    const ang = (i / 4) * Math.PI * 2 + 0.4;
    cards.push({
      x: Math.cos(ang) * 0.18,
      y: 0.76 + (rnd() - 0.5) * 0.12,
      z: Math.sin(ang) * 0.18,
      w: 1.25,
      h: 1.15,
      rx: -1.10 + (rnd() - 0.5) * 0.3,
      ry: ang,
      rz: 0,
      bend: 0.18,
      tone: 1.06,
      flipU: i % 2 === 1,
    });
  }
  return buildCardClusterGeo(cards, 0.52, { normalBlend: 0.80, aoMin: 0.56, yBottom: 0.05, yTop: 1.15, radiusRef: 1.05 });
}

// 7) 墙根麦冬草丛（6 片交叉低矮草簇）
export function buildGrassTuftCardsGeo(seed = 606) {
  const rnd = makeRand(seed);
  const cards = [];
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2 + rnd() * 0.35;
    cards.push({
      x: Math.cos(ang) * 0.16,
      y: 0.24 + rnd() * 0.08,
      z: Math.sin(ang) * 0.16,
      w: 0.88 + rnd() * 0.22,
      h: 0.56 + rnd() * 0.16,
      rx: -0.45 + (rnd() - 0.5) * 0.3,
      ry: ang,
      rz: (rnd() - 0.5) * 0.25,
      bend: 0.16,
      tone: 0.86 + rnd() * 0.22,
      flipU: i % 2 === 0,
    });
  }
  return buildCardClusterGeo(cards, 0.25, { normalBlend: 0.75, aoMin: 0.42, yBottom: 0.0, yTop: 0.55, radiusRef: 0.65 });
}

// 8) 百年名木古树冠（宽展古银杏/古樟：52 片丰盈分层叶簇，高 4.0..10.2m）
export function buildAncientTreeCardsGeo(seed = 707) {
  const rnd = makeRand(seed);
  const cards = [];
  const cy = 6.6;
  const rings = [
    { n: 12, y: 5.0, rMin: 2.1, rMax: 3.4, w: 3.4, h: 3.0, tilt: 0.28, tone: 0.82 },
    { n: 14, y: 6.4, rMin: 2.2, rMax: 3.5, w: 3.5, h: 3.1, tilt: -0.15, tone: 0.96 },
    { n: 10, y: 7.9, rMin: 1.4, rMax: 2.5, w: 3.1, h: 2.8, tilt: -0.52, tone: 1.06 },
    { n: 6, y: 9.0, rMin: 0.4, rMax: 1.2, w: 2.8, h: 2.5, tilt: -0.95, tone: 1.12 },
  ];
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2;
    cards.push({
      x: Math.cos(ang) * 0.9,
      y: 6.2 + (rnd() - 0.5) * 1.2,
      z: Math.sin(ang) * 0.9,
      w: 3.6,
      h: 3.3,
      rx: (rnd() - 0.5) * 0.5,
      ry: ang + Math.PI * 0.5,
      rz: 0,
      bend: 0.24,
      tone: 0.68,
    });
  }
  for (const ring of rings) {
    for (let i = 0; i < ring.n; i += 1) {
      const ang = (i / ring.n) * Math.PI * 2 + (rnd() - 0.5) * 0.45;
      const rad = ring.rMin + rnd() * (ring.rMax - ring.rMin);
      const px = Math.cos(ang) * rad;
      const pz = Math.sin(ang) * rad;
      cards.push({
        x: px,
        y: ring.y + (rnd() - 0.5) * 0.7,
        z: pz,
        w: ring.w * (0.88 + rnd() * 0.26),
        h: ring.h * (0.88 + rnd() * 0.26),
        rx: ring.tilt + (rnd() - 0.5) * 0.4,
        ry: Math.atan2(px, pz) + (rnd() - 0.5) * 0.65,
        rz: (rnd() - 0.5) * 0.45,
        bend: 0.22,
        tone: ring.tone * (0.92 + rnd() * 0.16),
        flipU: i % 2 === 0,
      });
    }
  }
  return buildCardClusterGeo(cards, cy, { normalBlend: 0.80, aoMin: 0.56, yBottom: 3.8, yTop: 10.2, radiusRef: 4.1 });
}

// 摄影级透明叶片材质（支持微风摇曳、日照次表面透光、世界空间随机微色差与自然镂空阴影）
const foliageMatCache = new Map();
export function createRealisticFoliageMaterial(envUniforms, {
  species = 'broadleaf',
  windAmp = 0.18,
  windMinY = 2.0,
  alphaTest = 0.42,
  roughness = 0.74,
  deciduous = false,
} = {}) {
  const key = `real_foliage|${species}|${windAmp}|${windMinY}|${alphaTest}|${deciduous ? 1 : 0}`;
  if (foliageMatCache.has(key)) return foliageMatCache.get(key);

  const map = loadStaticPbrTexture(`./assets/textures/foliage/${species}_diff.webp`, { repeatX: 1, repeatY: 1, srgb: true });
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  const normalMap = loadStaticPbrTexture(`./assets/textures/foliage/${species}_nor.webp`, { repeatX: 1, repeatY: 1, srgb: false });
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;

  const mat = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    vertexColors: true,
    side: THREE.DoubleSide,
    alphaTest,
    roughness,
    metalness: 0.0,
    envMapIntensity: 0.48,
  });
  mat.userData.shared = true;
  mat.customProgramCacheKey = () => 'yzu_real_foliage_v4';
  mat.onBeforeCompile = (shader) => {
    const eu = envUniforms || {};
    const pick = (k, fallback) => eu[k] || fallback;
    shader.uniforms.uWindTime = pick('uTime', { value: 0 });
    shader.uniforms.uQuakeShake = pick('uQuakeShake', { value: 0 });
    shader.uniforms.uTornadoPos = pick('uTornadoPos', { value: new THREE.Vector4(0, 0, 120, 0) });
    shader.uniforms.uMudFlow = pick('uMudFlow', { value: new THREE.Vector4(1, 0, 0, 0) });
    shader.uniforms.uSunDir = pick('uSunDir', { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() });
    shader.uniforms.uBacklightColor = pick('uBacklightColor', { value: new THREE.Color('#24300d') });
    shader.uniforms.uSnowBlend = pick('uSnowBlend', { value: 0 });
    shader.uniforms.uRoofSnow = pick('uRoofSnow', { value: 0 });
    shader.uniforms.uRain = pick('uRain', { value: 0 });
    shader.uniforms.uWindBoost = pick('uWindBoost', { value: 1 });
    shader.uniforms.uSkyFillColor = pick('uSkyFillColor', { value: new THREE.Color().setRGB(0.24, 0.32, 0.25) });
    shader.uniforms.uSeasonShift = pick('uSeasonShift', { value: 0 });
    shader.uniforms.uWinterFactor = pick('uWinterFactor', { value: 0 });
    shader.uniforms.uDeciduous = { value: deciduous ? 1.0 : 0.0 };
    shader.uniforms.uWindAmp = { value: windAmp };
    shader.uniforms.uWindMinY = { value: windMinY };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uQuakeShake;
        uniform vec4 uTornadoPos;
        uniform vec4 uMudFlow;
        uniform float uWindAmp;
        uniform float uWindMinY;
        uniform float uWindBoost;
        uniform float uRain;
        varying vec3 vLeafWorld;
        varying vec3 vLeafWorldNormal;
        varying float vLeafLocalY;`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        // 球面柔化法线（双面翻转之前）的世界空间朝向，供顶部积雪与枝干判断
        vec3 lfN = objectNormal;
        #ifdef USE_INSTANCING
          lfN = mat3(instanceMatrix) * lfN;
        #endif
        vLeafWorldNormal = normalize(mat3(modelMatrix) * lfN);`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vLeafLocalY = position.y;
        vec4 lfAnchor = vec4(0.0, 0.0, 0.0, 1.0);
        #ifdef USE_INSTANCING
          lfAnchor = instanceMatrix * lfAnchor;
        #endif
        vec3 lfWorld = (modelMatrix * lfAnchor).xyz;
        float sway = smoothstep(uWindMinY, uWindMinY + 5.0, position.y);
        float ph = lfWorld.x * 0.11 + lfWorld.z * 0.09 + position.x * 0.35 + position.z * 0.35;
        float wT = uWindTime * (1.0 + uRain * 0.40);
        float w1 = sin(wT * 1.55 + ph);
        float w2 = cos(wT * 2.75 + ph * 1.8 + position.y * 0.6) * 0.38;
        transformed.x += (w1 + w2) * uWindAmp * uWindBoost * sway;
        transformed.z += (w1 * 0.62 - w2 * 0.48) * uWindAmp * uWindBoost * sway;`
      )
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        vec4 bendWp = modelMatrix * mvPosition;
        float hBend = pow(clamp(position.y / 7.5, 0.0, 1.8), 1.35);
        vec2 dBend = vec2(0.0);
        if (uQuakeShake > 0.001) {
          dBend += vec2(sin(uWindTime * 28.0 + ph * 3.1), cos(uWindTime * 33.0 + ph * 2.7)) * uQuakeShake * hBend * 0.85;
        }
        if (uTornadoPos.w > 0.001) {
          vec2 toF = uTornadoPos.xy - lfWorld.xz;
          float td = length(toF);
          float tm = (1.0 - smoothstep(4.0, max(28.0, uTornadoPos.z * 1.25), td)) * uTornadoPos.w;
          vec2 radD = toF / max(td, 1.0);
          vec2 tanD = vec2(-radD.y, radD.x);
          dBend += (radD * 0.52 + tanD * 0.85) * tm * hBend * 4.8 + vec2(sin(uWindTime * 19.0 + ph), cos(uWindTime * 22.0 + ph)) * tm * hBend * 0.9;
        }
        if (uMudFlow.w > 0.001) {
          dBend += uMudFlow.xy * uMudFlow.w * hBend * 3.4;
        }
        bendWp.xz += dBend;
        bendWp.y -= length(dBend) * 0.22;
        mvPosition = viewMatrix * bendWp;
        gl_Position = projectionMatrix * mvPosition;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 lfInstPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lfInstPos = instanceMatrix * lfInstPos;
        #endif
        vLeafWorld = (modelMatrix * lfInstPos).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDir;
        uniform vec3 uBacklightColor;
        uniform float uSnowBlend;
        uniform float uRoofSnow;
        uniform float uRain;
        uniform vec3 uSkyFillColor;
        uniform float uSeasonShift;
        uniform float uWinterFactor;
        uniform float uDeciduous;
        varying vec3 vLeafWorld;
        varying vec3 vLeafWorldNormal;
        varying float vLeafLocalY;`
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        vec3 tintRgb = diffuse;
        #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
          tintRgb *= vColor.rgb;
        #endif
        float greenDom = clamp((tintRgb.g - max(tintRgb.r, tintRgb.b)) / max(tintRgb.g, 0.001), 0.0, 1.0);
        // 冬季落叶树稀疏化：采用精细枝叶尺度双频扰动+边缘羽化扣减，显露枝干骨架而不产生生硬卡片裂口
        float isWinterDecid = step(0.5, uWinterFactor) * step(0.5, uDeciduous) * (1.0 - smoothstep(0.06, 0.22, greenDom));
        if (isWinterDecid > 0.5) {
          float thinA = 0.5 + 0.5 * sin(vLeafWorld.x * 3.8 + vLeafWorld.z * 3.4) * cos(vLeafWorld.y * 4.3 - vLeafWorld.x * 2.9);
          float thinB = 0.5 + 0.5 * sin(vLeafWorld.x * 7.6 - vLeafWorld.z * 6.9 + vLeafWorld.y * 5.2);
          float edgeBias = 1.0 - smoothstep(0.45, 0.96, sampledDiffuseColor.a) * 0.35;
          sampledDiffuseColor.a -= isWinterDecid * (0.12 + (thinA * 0.65 + thinB * 0.35) * 0.34) * edgeBias;
        }
        // 四季真色解耦：非夏季将偏绿贴图去绿转为中性亮叶，再由实例色决定冬白/秋金/春樱/冬枯
        float leafLuma = dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float leafDetail = clamp(leafLuma * 1.48, 0.0, 1.0);
        vec3 neutralLeaf = vec3(clamp(leafLuma * 1.48, 0.04, 1.35));
        float neutralMix = clamp(uSeasonShift * mix(0.95, 0.20, smoothstep(0.05, 0.35, greenDom)), 0.0, 0.96);
        sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, neutralLeaf, neutralMix);
        diffuseColor *= sampledDiffuseColor;
        #endif`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // 世界空间微弱斑驳明暗变化，让相邻树冠层次更自然
        float dapple = sin(vLeafWorld.x * 0.42 + vLeafWorld.z * 0.37) * cos(vLeafWorld.y * 0.55 - vLeafWorld.x * 0.28);
        diffuseColor.rgb *= (0.95 + dapple * 0.10);
        // 雨天叶片湿润加深
        diffuseColor.rgb *= mix(1.0, 0.80, uRain);
        // 簇状自然积雪：收紧朝上法线阈值 + 双频三维团簇噪声 + 叶片明暗纹理破碎，杜绝光滑“冰淇淋球”雪帽
        float leafSnowMask = 0.0;
        float snowAmt = max(uSnowBlend, uRoofSnow * 0.42);
        if (snowAmt > 0.01) {
          float upNorm = smoothstep(0.14, 0.78, vLeafWorldNormal.y);
          float sMacro = 0.5 + 0.5 * sin(vLeafWorld.x * 1.35 + vLeafWorld.z * 1.15) * cos(vLeafWorld.y * 1.65 - vLeafWorld.x * 0.95);
          float sMicro = 0.5 + 0.5 * sin(vLeafWorld.x * 4.2 - vLeafWorld.z * 3.7 + vLeafWorld.y * 2.9) * cos(vLeafWorld.z * 4.8 + vLeafWorld.y * 3.4);
          float tuftCatch = smoothstep(0.22, 0.82, leafDetail * 0.65 + sMicro * 0.45);
          float rawSnow = (upNorm * 0.80 + sMacro * 0.26 + sMicro * 0.20 - 0.34) * (0.58 + 0.42 * tuftCatch);
          float crownBias = smoothstep(0.3, 4.5, vLeafLocalY) * 0.22 + 0.78;
          float maxCap = mix(0.84, 0.66, isWinterDecid);
          leafSnowMask = clamp(smoothstep(0.05, 0.48, rawSnow) * crownBias * snowAmt * 1.08, 0.0, maxCap);
          vec3 snowCol = mix(vec3(0.75, 0.82, 0.90), vec3(0.95, 0.97, 1.00), clamp(upNorm * 0.48 + leafDetail * 0.34 + sMicro * 0.24, 0.0, 1.0));
          snowCol *= (0.78 + 0.24 * leafDetail);
          diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, leafSnowMask);
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        // 雨天保持亚光湿润感，避免球面柔化法线产生塑料/陶瓷高光块
        roughnessFactor = mix(roughnessFactor, 0.64 + (1.0 - leafDetail) * 0.16, uRain * 0.65);
        roughnessFactor = mix(roughnessFactor, 0.92, leafSnowMask);`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        // 树冠天光包裹漫射（Wrap Sky Fill）：随时间天气季节联动，消除背光面发黑死块
        float upFill = clamp(vLeafLocalY * 0.11, 0.0, 1.0);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uSkyFillColor * mix(0.78, 1.18, upFill);`
      )
      .replace(
        '#include <dithering_fragment>',
        `// 逆光叶片次表面暖透射（雪/雨时自然衰减，非夏季关闭硬编码绿光补色）
        vec3 lv = normalize(cameraPosition - vLeafWorld);
        float sssFade = (1.0 - snowAmt * 0.85) * (1.0 - uRain * 0.82);
        float sss = pow(max(dot(-lv, normalize(uSunDir)), 0.0), 2.8) * smoothstep(1.0, 6.0, vLeafLocalY) * sssFade;
        gl_FragColor.rgb += (uBacklightColor + vec3(0.08, 0.12, 0.02) * (1.0 - uSeasonShift)) * sss * 0.36;
        #include <dithering_fragment>`
      );
  };

  foliageMatCache.set(key, mat);
  return mat;
}

// 真实树皮 PBR 材质（法桐斑驳树皮 / 水杉雪松纵裂红棕树皮 / 柔和做旧涂白树干）
const barkMatCache = new Map();
export function getBarkMaterial(kind = 'platanus', envUniforms = null, opts = null) {
  const useVertexColors = Boolean(opts?.vertexColors);
  const bakeTex = opts?.bakeTex || null;
  const baseKey = `${kind}|${envUniforms ? 'env' : 'plain'}|${useVertexColors ? 'vc' : 'novc'}`;
  if (bakeTex) {
    const bakeKey = `${baseKey}|bake:${bakeTex.uuid}`;
    if (barkMatCache.has(bakeKey)) return barkMatCache.get(bakeKey);
    const baseMat = getBarkMaterial(kind, envUniforms, { vertexColors: useVertexColors });
    const bakedMat = applyCyclesBakeShader(baseMat, bakeTex);
    if (bakedMat) {
      // 补偿 Cycles 烘焙 AO 与旧化叠乘衰减，防止红褐/深灰古树皮背光发黑
      bakedMat.color.multiplyScalar(kind === 'cedar' ? 1.38 : 1.20);
      bakedMat.userData.shared = true;
    }
    barkMatCache.set(bakeKey, bakedMat);
    return bakedMat;
  }
  if (barkMatCache.has(baseKey)) return barkMatCache.get(baseKey);
  let mat;
  if (kind === 'whitewash') {
    // 校园石灰涂白：哑光米白石灰覆盖树皮原色，保留真实树皮法线凹凸沟壑
    const normalMap = loadStaticPbrTexture('./assets/textures/foliage/bark_platanus_nor.webp', { repeatX: 1, repeatY: 1, srgb: false });
    mat = new THREE.MeshStandardMaterial({
      color: '#dedbd2',
      normalMap,
      normalScale: new THREE.Vector2(0.68, 0.68),
      roughness: 0.96,
      metalness: 0.0,
    });
  } else if (kind === 'crape' || kind === 'poplar') {
    const map = loadStaticPbrTexture('./assets/textures/foliage/bark_platanus_diff.webp', { repeatX: 1, repeatY: 2, srgb: true });
    const normalMap = loadStaticPbrTexture('./assets/textures/foliage/bark_platanus_nor.webp', { repeatX: 1, repeatY: 2, srgb: false });
    const isCrape = kind === 'crape';
    mat = new THREE.MeshStandardMaterial({
      color: isCrape ? '#d0bc9f' : '#c4c6be',
      map,
      normalMap,
      normalScale: new THREE.Vector2(isCrape ? 0.42 : 0.56, isCrape ? 0.42 : 0.56),
      roughness: isCrape ? 0.72 : 0.86,
      metalness: 0.0,
    });
  } else {
    const prefix = kind === 'cedar' ? 'bark_cedar' : 'bark_platanus';
    const map = loadStaticPbrTexture(`./assets/textures/foliage/${prefix}_diff.webp`, { repeatX: 1, repeatY: 2, srgb: true });
    const normalMap = loadStaticPbrTexture(`./assets/textures/foliage/${prefix}_nor.webp`, { repeatX: 1, repeatY: 2, srgb: false });
    mat = new THREE.MeshStandardMaterial({
      color: kind === 'cedar' ? '#aa9280' : '#b2a698',
      map,
      normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.92,
      metalness: 0.0,
    });
  }
  if (useVertexColors) mat.vertexColors = true;
  mat.userData.shared = true;
  if (envUniforms) {
    mat.customProgramCacheKey = () => 'yzu_real_bark_v2';
    mat.onBeforeCompile = (shader) => {
      const eu = envUniforms || {};
      shader.uniforms.uRain = eu.uRain || { value: 0 };
      shader.uniforms.uSnowBlend = eu.uSnowBlend || { value: 0 };
      shader.uniforms.uWindTime = eu.uTime || { value: 0 };
      shader.uniforms.uQuakeShake = eu.uQuakeShake || { value: 0 };
      shader.uniforms.uTornadoPos = eu.uTornadoPos || { value: new THREE.Vector4(0, 0, 120, 0) };
      shader.uniforms.uMudFlow = eu.uMudFlow || { value: new THREE.Vector4(1, 0, 0, 0) };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
        uniform float uWindTime;
        uniform float uQuakeShake;
        uniform vec4 uTornadoPos;
        uniform vec4 uMudFlow;
        varying vec3 vBarkWorldNormal;`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec3 bkN = objectNormal;
        #ifdef USE_INSTANCING
          bkN = mat3(instanceMatrix) * bkN;
        #endif
        vBarkWorldNormal = normalize(mat3(modelMatrix) * bkN);`)
        .replace('#include <project_vertex>', `vec4 mvPosition = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        vec4 bendWp = modelMatrix * mvPosition;
        vec4 lfAnchor = vec4(0.0, 0.0, 0.0, 1.0);
        #ifdef USE_INSTANCING
          lfAnchor = instanceMatrix * lfAnchor;
        #endif
        vec3 lfWorld = (modelMatrix * lfAnchor).xyz;
        float ph = lfWorld.x * 0.11 + lfWorld.z * 0.09 + position.x * 0.35 + position.z * 0.35;
        float hBend = pow(clamp(position.y / 7.5, 0.0, 1.8), 1.35);
        vec2 dBend = vec2(0.0);
        if (uQuakeShake > 0.001) {
          dBend += vec2(sin(uWindTime * 28.0 + ph * 3.1), cos(uWindTime * 33.0 + ph * 2.7)) * uQuakeShake * hBend * 0.85;
        }
        if (uTornadoPos.w > 0.001) {
          vec2 toF = uTornadoPos.xy - lfWorld.xz;
          float td = length(toF);
          float tm = (1.0 - smoothstep(4.0, max(28.0, uTornadoPos.z * 1.25), td)) * uTornadoPos.w;
          vec2 radD = toF / max(td, 1.0);
          vec2 tanD = vec2(-radD.y, radD.x);
          dBend += (radD * 0.52 + tanD * 0.85) * tm * hBend * 4.8 + vec2(sin(uWindTime * 19.0 + ph), cos(uWindTime * 22.0 + ph)) * tm * hBend * 0.9;
        }
        if (uMudFlow.w > 0.001) {
          dBend += uMudFlow.xy * uMudFlow.w * hBend * 3.4;
        }
        bendWp.xz += dBend;
        bendWp.y -= length(dBend) * 0.22;
        mvPosition = viewMatrix * bendWp;
        gl_Position = projectionMatrix * mvPosition;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
        uniform float uRain;
        uniform float uSnowBlend;
        varying vec3 vBarkWorldNormal;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        // 雨天湿树皮加深，朝上枝干面覆薄霜雪
        diffuseColor.rgb *= mix(1.0, 0.72, uRain);
        if (uSnowBlend > 0.01) {
          float barkSnow = smoothstep(0.32, 0.82, vBarkWorldNormal.y) * clamp(uSnowBlend * 1.15, 0.0, 1.0) * 0.72;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.94, 0.98), barkSnow);
        }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.64, uRain * 0.60);`);
    };
  }
  barkMatCache.set(baseKey, mat);
  return mat;
}

// 供各校区英雄建筑/庭院小品共用的写实叶片卡材质（绑定 GLOBAL_SNOW_UNIFORM，自动呈现冬季常绿/落叶退饱和与团簇积雪）
const heroFoliageMatCache = new Map();
export function getHeroFoliageMaterial(species = 'broadleaf', { color = '#567842', deciduous = false } = {}) {
  const key = `hero_foliage|${species}|${color}|${deciduous ? 1 : 0}`;
  if (heroFoliageMatCache.has(key)) return heroFoliageMatCache.get(key);
  const map = loadStaticPbrTexture(`./assets/textures/foliage/${species}_diff.webp`, { repeatX: 1, repeatY: 1, srgb: true });
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  const normalMap = loadStaticPbrTexture(`./assets/textures/foliage/${species}_nor.webp`, { repeatX: 1, repeatY: 1, srgb: false });
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  const mat = new THREE.MeshStandardMaterial({
    color,
    map,
    normalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    vertexColors: true,
    side: THREE.DoubleSide,
    alphaTest: 0.42,
    roughness: 0.76,
    metalness: 0.0,
    envMapIntensity: 0.48,
  });
  mat.userData.shared = true;
  mat.customProgramCacheKey = () => 'yzu_hero_foliage_v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlobalSnow = GLOBAL_SNOW_UNIFORM;
    shader.uniforms.uHeroDecid = { value: deciduous ? 1.0 : 0.0 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
      varying vec3 vHeroLeafWorld;
      varying vec3 vHeroLeafNorm;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      vec3 hlN = objectNormal;
      #ifdef USE_INSTANCING
        hlN = mat3(instanceMatrix) * hlN;
      #endif
      vHeroLeafNorm = normalize(mat3(modelMatrix) * hlN);`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vec4 hlP = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        hlP = instanceMatrix * hlP;
      #endif
      vHeroLeafWorld = (modelMatrix * hlP).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
      uniform float uGlobalSnow;
      uniform float uHeroDecid;
      varying vec3 vHeroLeafWorld;
      varying vec3 vHeroLeafNorm;`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
      vec4 sampledDiffuseColor = texture2D( map, vMapUv );
      float hLuma = dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      float hDetail = clamp(hLuma * 1.48, 0.0, 1.0);
      if (uGlobalSnow > 0.01) {
        if (uHeroDecid > 0.5) {
          float thA = 0.5 + 0.5 * sin(vHeroLeafWorld.x * 3.8 + vHeroLeafWorld.z * 3.4) * cos(vHeroLeafWorld.y * 4.2 - vHeroLeafWorld.x * 2.8);
          sampledDiffuseColor.a -= (0.12 + thA * 0.28) * uGlobalSnow;
          vec3 dormant = vec3(0.45, 0.39, 0.34) * clamp(hLuma * 1.55, 0.08, 1.35);
          sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, dormant, uGlobalSnow * 0.90);
        } else {
          vec3 evGray = vec3(hLuma);
          sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, mix(evGray, sampledDiffuseColor.rgb * vec3(0.56, 0.72, 0.72), 0.50), uGlobalSnow * 0.78);
        }
      }
      diffuseColor *= sampledDiffuseColor;
      #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (uGlobalSnow > 0.01) {
        float upN = smoothstep(0.14, 0.78, vHeroLeafNorm.y);
        float sMac = 0.5 + 0.5 * sin(vHeroLeafWorld.x * 1.35 + vHeroLeafWorld.z * 1.15) * cos(vHeroLeafWorld.y * 1.65 - vHeroLeafWorld.x * 0.95);
        float sMic = 0.5 + 0.5 * sin(vHeroLeafWorld.x * 4.2 - vHeroLeafWorld.z * 3.7 + vHeroLeafWorld.y * 2.9);
        float rawS = (upN * 0.80 + sMac * 0.26 + sMic * 0.18 - 0.34) * (0.60 + 0.40 * smoothstep(0.22, 0.82, hDetail * 0.65 + sMic * 0.45));
        float hSnow = clamp(smoothstep(0.05, 0.48, rawS) * uGlobalSnow * 1.05, 0.0, mix(0.84, 0.68, uHeroDecid));
        vec3 sCol = mix(vec3(0.75, 0.82, 0.90), vec3(0.95, 0.97, 1.00), clamp(upN * 0.5 + hDetail * 0.35 + sMic * 0.2, 0.0, 1.0)) * (0.78 + 0.24 * hDetail);
        diffuseColor.rgb = mix(diffuseColor.rgb, sCol, hSnow);
      }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse += diffuseColor.rgb * mix(vec3(0.22, 0.30, 0.23), vec3(0.26, 0.31, 0.36), uGlobalSnow);`);
  };
  heroFoliageMatCache.set(key, mat);
  return mat;
}

// 同步读取已预载的 Blender 写实分枝乔木/古树分件几何与 Cycles 树干烘焙图（未预载时返回 null）
export function getBlenderTreePartsSync(treeKey) {
  const trunkGeo = getCachedBlenderSubmeshGeometrySync('trees', treeKey, 'trunk');
  const trunkBaseGeo = getCachedBlenderSubmeshGeometrySync('trees', treeKey, 'trunk_base');
  const trunkUpperGeo = getCachedBlenderSubmeshGeometrySync('trees', treeKey, 'trunk_upper');
  const crownGeo = getCachedBlenderSubmeshGeometrySync('trees', treeKey, 'canopy');
  const bakeTex = getCachedBlenderBakeTextureSync('trees', treeKey);
  if (!trunkGeo && !trunkBaseGeo && !trunkUpperGeo && !crownGeo) return null;
  return { trunkGeo, trunkBaseGeo, trunkUpperGeo, crownGeo, bakeTex };
}

const fullTrunkCache = new Map();
export function getBlenderTreeFullTrunkSync(treeKey) {
  if (fullTrunkCache.has(treeKey)) return fullTrunkCache.get(treeKey);
  const direct = getCachedBlenderSubmeshGeometrySync('trees', treeKey, 'trunk');
  if (direct) {
    fullTrunkCache.set(treeKey, direct);
    return direct;
  }
  const base = getCachedBlenderSubmeshGeometrySync('trees', treeKey, 'trunk_base');
  const upper = getCachedBlenderSubmeshGeometrySync('trees', treeKey, 'trunk_upper');
  if (base && upper) {
    const merged = mergeGeometries([base, upper], false);
    if (merged) {
      merged.userData.shared = true;
      fullTrunkCache.set(treeKey, merged);
      return merged;
    }
  }
  const fallback = upper || base || null;
  if (fallback) fullTrunkCache.set(treeKey, fallback);
  return fallback;
}

// 摄影级庭院修竹丛（清晰竹节竹竿 + 球面柔化向上法线羽状竹叶簇，消除暗块与脱节）
const bambooCulmMatCache = { mat: null };
export function buildBambooClumpGroup({ count = 7, radius = 0.65, minH = 2.4, maxH = 3.6, seed = 808 } = {}) {
  const rnd = makeRand(seed);
  const grp = new THREE.Group();
  const culmParts = [];
  const leafCards = [];

  for (let i = 0; i < count; i += 1) {
    const ang = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.48;
    const dist = i === 0 ? 0.06 : radius * (0.28 + rnd() * 0.62);
    const bx = Math.cos(ang) * dist;
    const bz = Math.sin(ang) * dist;
    const bh = minH + rnd() * (maxH - minH);
    const leanX = Math.cos(ang) * (0.16 + rnd() * 0.14);
    const leanZ = Math.sin(ang) * (0.16 + rnd() * 0.14);
    const segs = 4;
    for (let s = 0; s < segs; s += 1) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const sh = bh / segs;
      const rBot = 0.056 * (1 - t0 * 0.46);
      const rTop = 0.056 * (1 - t1 * 0.46);
      const g = new THREE.CylinderGeometry(rTop, rBot, sh + 0.03, 7);
      const tm = (t0 + t1) * 0.5;
      const mx = bx + leanX * tm * tm;
      const mz = bz + leanZ * tm * tm;
      g.rotateZ(-leanX * 0.15 * (s + 1));
      g.rotateX(leanZ * 0.15 * (s + 1));
      g.translate(mx, tm * bh, mz);
      culmParts.push(g);
    }
    // 沿每根竹竿中上段（0.48H ~ 0.98H）成对布置交错轻斜细竹叶簇
    for (let k = 0; k < 3; k += 1) {
      const tf = 0.50 + k * 0.22 + (rnd() - 0.5) * 0.06;
      const cx = bx + leanX * tf * tf;
      const cz = bz + leanZ * tf * tf;
      const ly = bh * tf;
      const ka = ang + (k - 1) * 1.15 + (rnd() - 0.5) * 0.35;
      leafCards.push({
        x: cx + Math.cos(ka) * 0.16,
        y: ly,
        z: cz + Math.sin(ka) * 0.16,
        w: (0.86 - k * 0.06) + rnd() * 0.18,
        h: (0.76 - k * 0.05) + rnd() * 0.16,
        rx: -0.62 - k * 0.12 + (rnd() - 0.5) * 0.18,
        ry: ka,
        rz: (rnd() - 0.5) * 0.22,
        bend: 0.20,
        tone: 0.96 + k * 0.08,
        flipU: (i + k) % 2 === 0,
      });
    }
  }

  if (!bambooCulmMatCache.mat) {
    bambooCulmMatCache.mat = new THREE.MeshStandardMaterial({
      color: '#648646',
      roughness: 0.74,
      metalness: 0.0,
    });
    bambooCulmMatCache.mat.userData.shared = true;
  }
  const culmGeo = mergeGeometries(culmParts, false);
  for (const p of culmParts) p.dispose();
  if (culmGeo) {
    const culmMesh = new THREE.Mesh(culmGeo, bambooCulmMatCache.mat);
    culmMesh.castShadow = true;
    grp.add(culmMesh);
  }
  // 中心放在低位使全部竹叶法线柔和朝上外展，彻底杜绝背光灰蓝暗片
  const leafGeo = buildCardClusterGeo(leafCards, minH * 0.25, {
    normalBlend: 0.90,
    aoMin: 0.74,
    yBottom: minH * 0.35,
    yTop: maxH + 0.3,
    radiusRef: radius + 0.8,
  });
  const leafMesh = new THREE.Mesh(
    leafGeo,
    getHeroFoliageMaterial('metasequoia', { color: '#588444', deciduous: false })
  );
  leafMesh.castShadow = true;
  leafMesh.receiveShadow = true;
  grp.add(leafMesh);
  return grp;
}

// ---------------------------------------------------------------------------
// 紫藤花架透明叶卡与花穗系统（Batch 7）
// - 叶卡：摄影级阔叶簇贴图 broadleaf_diff.webp（alphaTest 0.42 镂空）+ 季节 tPal.vine 调色 + 屋顶雪量 shader 积霜
// - 花穗：程序化淡紫白底色紫藤总状花序透明贴图（淡底保证乘以季节紫后不浑浊）+ tPal.wisteria 季节色
// 坐标系与 pergola_wisteria_bay 单跨模块一致（椽格栅顶 y≈3.54，花架步距沿 Z [-2.0,+2.0]），供 InstancedMesh 复用。
// ---------------------------------------------------------------------------
let _wisteriaMats = null;
let _wisteriaGeos = null;
let _wisteriaRacemeTex = null;

function getWisteriaRacemeTexture() {
  if (_wisteriaRacemeTex) return _wisteriaRacemeTex;
  const W = 128;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const rnd = makeRand(202704);
  // 主花轴细梗（浅灰紫，乘色后自然）
  ctx.strokeStyle = '#dcd4e4';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W * 0.5, 4);
  ctx.quadraticCurveTo(W * 0.48, H * 0.45, W * 0.5, H - 6);
  ctx.stroke();

  // 总状花序：顶部宽圆、向下收成尖锥（蝶形花小簇层层叠合）
  const palette = ['#faf5ff', '#f0e4fb', '#e6d3f7', '#f6ecff', '#dcc2f2'];
  const N = 135;
  for (let i = 0; i < N; i += 1) {
    const t = i / (N - 1); // 0 顶部 -> 1 顶端尖部
    const y = 14 + t * (H - 28) + (rnd() - 0.5) * 6;
    const halfSpan = (1 - Math.pow(t, 1.35)) * (W * 0.36) + 2.5;
    const x = W * 0.5 + (rnd() - 0.5) * 2.0 * halfSpan;
    const rx = (7.5 + rnd() * 4.5) * (1.0 - t * 0.45);
    const ry = (8.0 + rnd() * 5.0) * (1.0 - t * 0.40);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rnd() - 0.5) * 0.9);
    ctx.fillStyle = palette[i % palette.length];
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // 旗瓣浅亮斑与花心暗影（增强花瓣层次）
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.22, -ry * 0.25, rx * 0.42, ry * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(128,92,168,0.22)';
    ctx.beginPath();
    ctx.arc(0, ry * 0.18, Math.max(1.4, rx * 0.2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  _wisteriaRacemeTex = tex;
  return tex;
}

export function getWisteriaCardMaterial(kind = 'leaf') {
  if (!_wisteriaMats) {
    const leafMap = loadStaticPbrTexture('./assets/textures/foliage/broadleaf_diff.webp', { repeatX: 1, repeatY: 1, srgb: true });
    leafMap.wrapS = THREE.ClampToEdgeWrapping;
    leafMap.wrapT = THREE.ClampToEdgeWrapping;
    const leafMat = applyRoofSnow(new THREE.MeshStandardMaterial({
      name: 'wisteria_leaf_card',
      map: leafMap,
      color: '#4d7a4a',
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.0,
    }), { minUp: 0.35, maxUp: 0.88, strength: 0.80 });
    const bloomMat = new THREE.MeshStandardMaterial({
      name: 'wisteria_bloom_card',
      map: getWisteriaRacemeTexture(),
      color: '#7c5d9e',
      emissive: '#341d4e',
      emissiveIntensity: 0.16,
      alphaTest: 0.40,
      side: THREE.DoubleSide,
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.0,
    });
    _wisteriaMats = { leaf: leafMat, bloom: bloomMat };
  }
  return kind === 'bloom' ? _wisteriaMats.bloom : _wisteriaMats.leaf;
}

export function syncWisteriaCardSeason(vineHex, wisteriaHex) {
  const mats = getWisteriaCardMaterial('leaf') && _wisteriaMats;
  if (!mats) return;
  if (vineHex) mats.leaf.color.set(vineHex);
  if (wisteriaHex) mats.bloom.color.set(wisteriaHex);
}

export function getWisteriaFoliageGeos() {
  if (_wisteriaGeos) return _wisteriaGeos;
  const rnd = makeRand(70713);
  const leafCards = [];
  // 顶棚连续绿冠叶簇（4×5 网格微扰 + 多倾角交叠，消除平板拼缝）
  for (let ix = 0; ix < 4; ix += 1) {
    for (let iz = 0; iz < 5; iz += 1) {
      const px = -1.35 + ix * 0.90 + (rnd() - 0.5) * 0.34;
      const pz = -1.56 + iz * 0.78 + (rnd() - 0.5) * 0.26;
      leafCards.push({
        x: px,
        y: 3.70 + rnd() * 0.24,
        z: pz,
        w: 1.62 + rnd() * 0.38,
        h: 1.48 + rnd() * 0.36,
        rx: -Math.PI * 0.5 + (rnd() - 0.5) * 0.52,
        ry: rnd() * Math.PI * 2,
        rz: (rnd() - 0.5) * 0.36,
        bend: 0.20,
        tone: 0.90 + rnd() * 0.22,
        flipU: rnd() > 0.5,
      });
    }
  }
  // 两侧檐口自然垂蔓外探叶簇（打破平直边界）
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k += 1) {
      leafCards.push({
        x: side * (1.76 + rnd() * 0.14),
        y: 3.42 + rnd() * 0.16,
        z: -1.55 + k * 0.78 + (rnd() - 0.5) * 0.2,
        w: 1.15 + rnd() * 0.25,
        h: 1.10 + rnd() * 0.2,
        rx: -1.08 + (rnd() - 0.5) * 0.25,
        ry: side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
        rz: side * (0.25 + rnd() * 0.2),
        bend: 0.18,
        tone: 0.86 + rnd() * 0.14,
      });
    }
  }
  const leafGeo = buildCardClusterGeo(leafCards, 3.55, { normalBlend: 0.25, aoMin: 0.70, yBottom: 3.1, yTop: 4.05, radiusRef: 2.2 });

  // 垂挂紫藤花穗（十字交叉双卡保证各视角立体饱满，自椽下 y≈3.46 垂至 2.55）
  const bloomCards = [];
  for (let ix = 0; ix < 5; ix += 1) {
    for (let iz = 0; iz < 4; iz += 1) {
      if ((ix === 2 && iz === 1) || (ix === 0 && iz === 3)) continue; // 少量自然疏密错落
      const cx = -1.36 + ix * 0.68 + (rnd() - 0.5) * 0.26;
      const cz = -1.44 + iz * 0.96 + (rnd() - 0.5) * 0.30;
      const hC = 0.78 + rnd() * 0.28;
      const wC = 0.40 + rnd() * 0.10;
      const yc = 3.46 - hC * 0.5;
      const baseA = rnd() * Math.PI;
      for (const off of [0, Math.PI * 0.5]) {
        bloomCards.push({
          x: cx + (rnd() - 0.5) * 0.03,
          y: yc,
          z: cz + (rnd() - 0.5) * 0.03,
          w: wC,
          h: hC,
          rx: (rnd() - 0.5) * 0.10,
          ry: baseA + off,
          rz: (rnd() - 0.5) * 0.08,
          bend: 0.05,
          tone: 0.94 + rnd() * 0.14,
        });
      }
    }
  }
  const bloomGeo = buildCardClusterGeo(bloomCards, 3.0, { normalBlend: 0.0, aoMin: 0.90, yBottom: 2.5, yTop: 3.5, radiusRef: 1.6 });
  _wisteriaGeos = { leafGeo, bloomGeo };
  return _wisteriaGeos;
}
