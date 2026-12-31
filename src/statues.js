// 校园雕像、方鼎与校训石分体精雕模块：严格对照 10 张官方实景照片制作，零外部模型依赖。
import * as THREE from 'three';
import {
  getBronzeBumpMap,
  getBronzeEnvMap,
  getBronzeReliefTexture,
  getBronzeRoughnessMap,
  getBronzeTexture,
  getGraniteTexture,
  getSignTexture,
  getStatuePlaqueTexture,
  getStoneTilePadTexture,
} from './textures.js';
import { applyRoofSnow } from './hero-helpers.js';
import { getCachedBlenderModelSync, instantiateBlenderModel } from './blender-models.js';

function tintGlbMaterials(glbRoot, fn) {
  if (!glbRoot) return;
  const seen = new Set();
  glbRoot.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || seen.has(m)) continue;
      seen.add(m);
      fn(m);
    }
  });
}

function attachBlenderStatueOrKeepProcedural(parentGroup, proceduralGroup, statueKey, onAttach = null) {
  parentGroup.userData.noMerge = true;
  const syncRes = getCachedBlenderModelSync('statues', statueKey);
  if (syncRes) {
    proceduralGroup.visible = false;
    syncRes.group.userData.isBlenderGlb = true;
    parentGroup.add(syncRes.group);
    if (onAttach) onAttach(syncRes.group);
    return true;
  }
  parentGroup.add(proceduralGroup);
  instantiateBlenderModel('statues', statueKey)
    .then((res) => {
      if (!res || !parentGroup.parent) return;
      proceduralGroup.visible = false;
      res.group.userData.isBlenderGlb = true;
      parentGroup.add(res.group);
      if (onAttach) onAttach(res.group);
    })
    .catch(() => {});
  return false;
}

// Batch 8 Part B：人物铜像 GLB 仅替换铜像本体（原点位于 JS 基座顶面 topY / 马恩 baseTop）。
// 花岗岩基座、石栏台、生平牌、《半塘》碑、背面《孔圣颂》、马恩铭牌与紫藤架均留在 JS；
// GLB 未就绪或加载失败时保持 built.figure / 程序化铜像可见作为完整回退。
function attachBlenderFigureOnPedestal(holderParent, statueKey, baseY, { proceduralFig = null, hiddenNodes = null, keepChildren = [] } = {}) {
  if (!holderParent) return false;
  if (proceduralFig) proceduralFig.userData.noMerge = true;

  const mount = (g) => {
    if (!g) return false;
    const holder = new THREE.Group();
    holder.name = `blender-figure-${statueKey}`;
    holder.position.set(0, baseY, 0);
    holder.userData.noMerge = true;

    for (const child of keepChildren) {
      if (child) holder.add(child);
    }
    holder.add(g);

    // 人物铜像青铜色温微调：仅作用于本雕像 GLB 独有的烘焙克隆材质（每 key 独立模板材质），
    // 保持 shared_bronze metalness=0.26 <= 0.28 与 Cycles 烘焙 UV1 AO/旧化叠加，加深暖古铜底色增强面部与衣纹立体度
    const seenMats = new Set();
    holder.traverse((o) => {
      o.userData.noMerge = true;
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m || seenMats.has(m)) continue;
          seenMats.add(m);
          if (m.color) m.color.set('#bfa587');
          if (m.emissive && m.emissive.set) m.emissive.set('#3a2b1c');
          m.metalness = 0.26;
          if (m.roughness !== undefined) m.roughness = 0.50;
          if (m.aoMapIntensity !== undefined) m.aoMapIntensity = 0.28;
          if (m.emissiveIntensity !== undefined) m.emissiveIntensity = 0.24;
          m.envMapIntensity = 1.1;
        }
      }
    });

    holderParent.add(holder);
    if (proceduralFig) proceduralFig.visible = false;
    if (Array.isArray(hiddenNodes)) {
      for (const n of hiddenNodes) {
        if (n) n.visible = false;
      }
    }
    return true;
  };

  const syncRes = getCachedBlenderModelSync('statues', statueKey);
  if (syncRes) return mount(syncRes.group);

  instantiateBlenderModel('statues', statueKey)
    .then((res) => {
      if (!res || !holderParent.parent) return;
      mount(res.group);
    })
    .catch(() => {});
  return false;
}

// 各人物雕像与雕塑的朝向（+Z 为正南，rotation.y 正值为逆时针偏东）与实景定制档案
const STATUE_PROFILES = {
  孙蔚民先生雕像: {
    form: 'bust',
    attire: 'zhongshan',
    pose: 'clasped_hands',
    yaw: 0.15,
    headYaw: 0,
    bodyYaw: 0,
    glasses: 'round',
    hairStyle: 'combed',
    face: { width: 0.94, cheekHollow: 1.0, ageFolds: 0.95, smile: 0.05, forehead: 0.56, brow: 0.95 },
    bronzeTone: 'weathered',
    verdigrisCollar: true,
    graniteTone: 'red',
    plinthSize: [1.55, 1.55, 1.25],
    tiers: 2,
    hasMondoBorder: true,
    plaque: {
      title: '孙蔚民先生',
      bioLines: [
        '孙蔚民（1896.11—1968.1），字斌，',
        '江苏扬州人。1918年毕业于江苏省',
        '立第五师范艺术专修科。1940年加入',
        '中国共产党。我国著名革命教育家，',
        '原扬州师范学院首任院长。',
      ],
      style: 'granite_red',
    },
    scale: 1.15,
  },
  任中敏先生塑像: {
    form: 'bust',
    attire: 'robe',
    pose: 'clasped_robe',
    yaw: 0.35,
    glasses: 'round_dark',
    hairStyle: 'receding_balding',
    mustache: 'drooping',
    beard: 'goatee',
    face: { width: 0.90, cheekHollow: 1.05, ageFolds: 1.1, smile: 0.0, forehead: 0.72, brow: 0.9 },
    shoulderWidth: 0.92,
    bronzeTone: 'charcoal',
    graniteTone: 'red',
    plinthSize: [1.55, 1.55, 1.25],
    tiers: 2,
    hasBantangStele: true,
    plaque: {
      title: '任中敏先生',
      subtitle: '（1897—1991）',
      style: 'granite_red',
    },
    scale: 1.15,
  },
  成克坚雕像: {
    form: 'bust',
    attire: 'zhongshan_cape',
    pose: 'speak_booklet',
    yaw: 0.25,
    hairStyle: 'combed_receding',
    face: { width: 1.08, cheekHollow: 0.25, ageFolds: 0.65, smile: 0.42, forehead: 0.62, brow: 0.92 },
    shoulderWidth: 1.06,
    bronzeTone: 'olive',
    graniteTone: 'red',
    plinthSize: [1.6, 1.55, 1.25],
    tiers: 2,
    plaque: {
      title: '成克坚先生',
      subtitle: '1912.4—1997.12',
      bioLines: ['安徽全椒人，原苏北农学院', '首任党委书记，原扬州师范学院', '党委书记、院长'],
      style: 'granite_red',
    },
    scale: 1.15,
  },
  张謇雕塑: {
    form: 'seated',
    attire: 'republic_suit',
    pose: 'open_scroll',
    yaw: 0.55,
    hairStyle: 'high_short',
    mustache: 'full_drooping',
    beard: 'short_round',
    face: { width: 1.0, cheekHollow: 0.65, ageFolds: 0.95, smile: -0.08, forehead: 0.70, brow: 1.2 },
    bronzeTone: 'gunmetal',
    upwardPatina: 0.24,
    graniteTone: 'red',
    plinthSize: [2.25, 1.25, 1.65],
    tiers: 3,
    plaque: {
      title: '張謇 先生',
      subtitle: '教育家 实业家 创校人 · 1853—1926',
      style: 'granite_red',
    },
    scale: 1.2,
  },
  冯焕文雕像: {
    form: 'bust',
    attire: 'suit_tie',
    pose: 'hand_on_books',
    yaw: 0.45,
    hairStyle: 'parted',
    face: { width: 1.0, cheekHollow: 0.42, ageFolds: 0.58, smile: 0.08, forehead: 0.54, brow: 1.0 },
    bronzeTone: 'dark',
    graniteTone: 'red',
    plinthSize: [1.65, 1.45, 1.3],
    tiers: 2,
    hasRailedTerrace: true,
    plaque: {
      title: '冯焕文先生',
      subtitle: '1908.8—1988.3',
      bioLines: ['江苏宜兴人，著名小麦育种专家', '现代农作物育种奠基人', '原苏北农学院首任院长'],
      style: 'granite_red',
    },
    scale: 1.15,
  },
  方定一雕像: {
    form: 'bust',
    attire: 'suit_coat_arm',
    pose: 'clasped_hands',
    yaw: -0.35,
    headYaw: 0,
    hairStyle: 'high_swept',
    face: { width: 0.91, cheekHollow: 1.15, ageFolds: 1.15, smile: 0.02, forehead: 0.68, brow: 1.12 },
    bronzeTone: 'warm',
    headBronzeTone: 'warm_dark',
    graniteTone: 'red',
    plinthSize: [1.55, 1.55, 1.25],
    tiers: 1,
    hasMondoBorder: true,
    plaque: {
      title: '方定一先生',
      subtitle: '1912——1985',
      bioLines: [
        '浙江嘉兴人，1940年毕业于中央大学，',
        '原苏北农学院、江苏农学院畜牧兽医系',
        '主任、教授，第六届全国政协委员，',
        '我国著名兽医微生物学家。',
      ],
      style: 'granite_red',
    },
    scale: 1.15,
  },
  孔子铜像: {
    form: 'standing',
    attire: 'hanfu',
    pose: 'confucius_teach',
    yaw: 0.42,
    hairStyle: 'topknot',
    mustache: 'sage_long',
    beard: 'sage_long',
    face: { width: 1.08, cheekHollow: 0.12, ageFolds: 0.62, smile: 0.52, forehead: 0.58, brow: 1.05, wiseEars: true },
    bronzeTone: 'slate',
    graniteTone: 'black',
    plinthSize: [1.85, 2.25, 1.85],
    tiers: 2,
    noCap: true,
    hasBronzeSubPlinth: true,
    plaque: {
      title: '孔子聖像',
      subtitle: '揚州大學惠存',
      bioLines: ['香港孔教學院院長湯恩佳敬贈', '公元二〇〇九年仲春'],
      vertical: true,
      style: 'granite_black',
    },
    backPlaque: {
      title: '孔聖頌',
      bioLines: [
        '尼山日月  麟吐玉書',
        '泱泱中華  降生孔子',
        '為無私抱負  大同理想',
        '周遊列國  去傳去揚',
        '受盡苦難  在陳絕糧',
        '四書五經  六藝八德',
        '仁者愛人  環球名揚',
      ],
      style: 'granite_black_back',
    },
    scale: 1.16,
  },
};

function makeMat(type, key, opts) {
  if (type === 'bronze') {
    const isSculpt = Boolean(opts?.vertexColors);
    return new THREE.MeshStandardMaterial({
      map: getBronzeTexture(key),
      bumpMap: getBronzeBumpMap(),
      bumpScale: opts?.bumpScale ?? 0.006,
      roughnessMap: getBronzeRoughnessMap(),
      roughness: opts?.roughness ?? (isSculpt ? 0.56 : 0.48),
      metalness: opts?.metalness ?? (isSculpt ? 0.46 : 0.36),
      envMap: getBronzeEnvMap(),
      envMapIntensity: opts?.envMapIntensity ?? 1.05,
      emissive: opts?.emissive ?? '#2c2217',
      emissiveIntensity: opts?.emissiveIntensity ?? 0.14,
      vertexColors: isSculpt,
      side: opts?.side ?? THREE.FrontSide,
    });
  }
  return new THREE.MeshStandardMaterial({
    map: getGraniteTexture(key),
    roughness: opts?.roughness ?? 0.34,
    metalness: opts?.metalness ?? 0.08,
    envMap: getBronzeEnvMap(),
    envMapIntensity: opts?.envMapIntensity ?? 0.32,
  });
}

// ---------- 通用高精度参数化雕塑曲面工具 ----------
function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function gauss(d, sigma) {
  const k = d / sigma;
  return Math.exp(-0.5 * k * k);
}

function gauss2(dx, dy, sx, sy) {
  const a = dx / sx;
  const b = dy / sy;
  return Math.exp(-0.5 * (a * a + b * b));
}

// 为任意内置 BufferGeometry 赋予雕塑顶点色（使所有子件与高精度顶点色网格共用同一铸铜材质）
function applyUniformSculptColor(geo, brightness = 0.94, tint = null) {
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const tr = tint ? tint[0] : 1.0;
  const tg = tint ? tint[1] : 1.0;
  const tb = tint ? tint[2] : 1.0;
  const norm = geo.attributes.normal;
  for (let i = 0; i < count; i += 1) {
    const ny = norm ? norm.getY(i) : 0;
    const shade = clamp01(brightness + ny * 0.07);
    colors[i * 3] = Math.min(1.25, shade * tr);
    colors[i * 3 + 1] = Math.min(1.25, shade * tg);
    colors[i * 3 + 2] = Math.min(1.25, shade * tb);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// 生成带平滑缝合顶点的参数化雕塑网格（接缝置于背面 -Z，自动平均接缝法线并写入凹陷AO顶点色）
function createLoftedSurface(uSegs, vSegs, evalFn, opts = {}) {
  const closedU = opts.closedU !== false;
  const flipWinding = Boolean(opts.flipWinding);
  const stride = uSegs + 1;
  const vertCount = stride * (vSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const out = { x: 0, y: 0, z: 0, ao: 0.95, r: 1, g: 1, b: 1 };

  for (let iv = 0; iv <= vSegs; iv += 1) {
    const v = iv / vSegs;
    for (let iu = 0; iu <= uSegs; iu += 1) {
      const u = iu / uSegs;
      const theta = closedU ? -Math.PI + u * Math.PI * 2 : u;
      out.ao = 0.95;
      out.r = 1.0;
      out.g = 1.0;
      out.b = 1.0;
      evalFn(u, v, theta, out);
      const idx = iv * stride + iu;
      positions[idx * 3] = out.x;
      positions[idx * 3 + 1] = out.y;
      positions[idx * 3 + 2] = out.z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
      colors[idx * 3] = Math.min(1.3, out.ao * out.r);
      colors[idx * 3 + 1] = Math.min(1.3, out.ao * out.g);
      colors[idx * 3 + 2] = Math.min(1.3, out.ao * out.b);
    }
  }

  const indices = [];
  for (let iv = 0; iv < vSegs; iv += 1) {
    for (let iu = 0; iu < uSegs; iu += 1) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      if (flipWinding) indices.push(a, d, b, a, c, d);
      else indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // 闭合曲面平均首尾接缝法线，消除背面细线；并可按向上法线叠加自然风化氧化包浆
  const norm = geo.attributes.normal;
  if (closedU) {
    for (let iv = 0; iv <= vSegs; iv += 1) {
      const i0 = iv * stride;
      const i1 = i0 + uSegs;
      const nx = norm.getX(i0) + norm.getX(i1);
      const ny = norm.getY(i0) + norm.getY(i1);
      const nz = norm.getZ(i0) + norm.getZ(i1);
      const len = Math.hypot(nx, ny, nz) || 1;
      norm.setXYZ(i0, nx / len, ny / len, nz / len);
      norm.setXYZ(i1, nx / len, ny / len, nz / len);
    }
    const poleAxis = opts.poleAxis === 'z' ? 'z' : 'y';
    if (opts.capBottomPole) {
      for (let iu = 0; iu <= uSegs; iu += 1) {
        if (poleAxis === 'z') norm.setXYZ(iu, 0, 0, -1);
        else norm.setXYZ(iu, 0, -1, 0);
      }
    }
    if (opts.capTopPole) {
      const rowStart = vSegs * stride;
      for (let iu = 0; iu <= uSegs; iu += 1) {
        if (poleAxis === 'z') norm.setXYZ(rowStart + iu, 0, 0, 1);
        else norm.setXYZ(rowStart + iu, 0, 1, 0);
      }
    }
  }

  const upwardPatina = opts.upwardPatina || 0;
  if (upwardPatina > 0) {
    const colAttr = geo.attributes.color;
    for (let i = 0; i < vertCount; i += 1) {
      const up = Math.max(0, norm.getY(i));
      const lift = up * up * upwardPatina;
      colAttr.setXYZ(
        i,
        Math.min(1.28, colAttr.getX(i) + lift * 0.96),
        Math.min(1.28, colAttr.getY(i) + lift * 1.00),
        Math.min(1.28, colAttr.getZ(i) + lift * 1.02)
      );
    }
  }

  return geo;
}

function makeSculptMesh(geo, mat, brightness = 0.94, tint = null) {
  if (!geo.attributes.color) applyUniformSculptColor(geo, brightness, tint);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- 解剖级人物头雕（含眼眶、上下眼睑、眼球、鼻梁鼻翼、人中双唇、颧骨法令纹、耳廓、发丝与胡须） ----------
function buildSculptedEar(side, bronzeMat, wiseEars = false) {
  const ear = new THREE.Group();
  const s = side;
  const lobeDrop = wiseEars ? 0.016 : 0.0;

  // 外耳轮（helix）
  const helixPts = [
    new THREE.Vector3(0.0, 0.036, 0.012),
    new THREE.Vector3(s * 0.010, 0.044, -0.002),
    new THREE.Vector3(s * 0.017, 0.022, -0.020),
    new THREE.Vector3(s * 0.015, -0.012, -0.016),
    new THREE.Vector3(s * 0.010, -0.036 - lobeDrop, -0.004),
    new THREE.Vector3(0.0, -0.032 - lobeDrop, 0.010),
  ];
  const helixGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), 16, 0.0068, 8, false);
  ear.add(makeSculptMesh(helixGeo, bronzeMat, 1.0));

  // 对耳轮（antihelix）
  const antiPts = [
    new THREE.Vector3(s * 0.005, 0.024, 0.002),
    new THREE.Vector3(s * 0.010, 0.012, -0.010),
    new THREE.Vector3(s * 0.008, -0.014, -0.008),
  ];
  const antiGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(antiPts), 10, 0.0052, 7, false);
  ear.add(makeSculptMesh(antiGeo, bronzeMat, 0.90));

  // 耳甲腔背板（暗凹影）
  const bowlGeo = new THREE.SphereGeometry(0.022, 10, 8);
  bowlGeo.scale(0.42, 1.32, 0.88);
  const bowl = makeSculptMesh(bowlGeo, bronzeMat, 0.62);
  bowl.position.set(s * 0.005, 0.003, -0.004);
  ear.add(bowl);

  // 耳垂（孔子像加厚饱满垂耳）
  const lobeGeo = new THREE.SphereGeometry(wiseEars ? 0.0145 : 0.0105, 10, 8);
  lobeGeo.scale(0.65, wiseEars ? 1.38 : 1.05, 0.88);
  const lobe = makeSculptMesh(lobeGeo, bronzeMat, 0.96);
  lobe.position.set(s * 0.007, -0.028 - lobeDrop * 0.8, 0.002);
  ear.add(lobe);

  // 耳屏（tragus）
  const tragusGeo = new THREE.SphereGeometry(0.0065, 8, 6);
  tragusGeo.scale(0.7, 1.1, 0.8);
  const tragus = makeSculptMesh(tragusGeo, bronzeMat, 0.92);
  tragus.position.set(s * 0.004, -0.006, 0.011);
  ear.add(tragus);

  ear.rotation.y = s * -0.22;
  ear.rotation.z = s * -0.08;
  return ear;
}

function buildSculptedEye(side, bronzeMat, ageFolds) {
  const eye = new THREE.Group();
  const s = side;

  // 凹入眼窝的雕塑眼球 + 雕琢虹膜光影环（古典青铜肖像捕捉眼神光的关键）
  const ballGeo = new THREE.SphereGeometry(0.0162, 14, 12);
  const ball = makeSculptMesh(ballGeo, bronzeMat, 0.96);
  eye.add(ball);

  const irisGeo = new THREE.TorusGeometry(0.0064, 0.0014, 6, 14);
  const iris = makeSculptMesh(irisGeo, bronzeMat, 0.56);
  iris.position.z = 0.0152;
  eye.add(iris);

  const pupilGeo = new THREE.SphereGeometry(0.0028, 8, 6);
  const pupil = makeSculptMesh(pupilGeo, bronzeMat, 0.42);
  pupil.position.z = 0.0156;
  eye.add(pupil);

  // 上眼睑与上眼褶（外低内收的真实弧度）
  const upperPts = [
    new THREE.Vector3(s * -0.0195, -0.002, 0.0115),
    new THREE.Vector3(s * -0.008, 0.0095, 0.0185),
    new THREE.Vector3(s * 0.007, 0.0085, 0.0178),
    new THREE.Vector3(s * 0.020, -0.0015, 0.0085),
  ];
  const upperLidGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(upperPts), 14, 0.0042, 8, false);
  eye.add(makeSculptMesh(upperLidGeo, bronzeMat, 0.98));

  const creasePts = [
    new THREE.Vector3(s * -0.018, 0.003, 0.012),
    new THREE.Vector3(s * -0.004, 0.0145, 0.0185),
    new THREE.Vector3(s * 0.018, 0.0055, 0.010),
  ];
  const creaseGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(creasePts), 12, 0.0035, 7, false);
  eye.add(makeSculptMesh(creaseGeo, bronzeMat, 0.82));

  // 下眼睑（年长学者带克制卧蚕/眼袋体积）
  const lowerPts = [
    new THREE.Vector3(s * -0.018, -0.003, 0.0115),
    new THREE.Vector3(0.0, -0.0085, 0.0172),
    new THREE.Vector3(s * 0.019, -0.002, 0.0085),
  ];
  const lowerLidGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lowerPts), 12, 0.0034 + ageFolds * 0.0008, 7, false);
  eye.add(makeSculptMesh(lowerLidGeo, bronzeMat, 0.92));

  return eye;
}

function buildSculptedHair(cfg, bronzeMat, faceWidth) {
  const hairGroup = new THREE.Group();
  const style = cfg.hairStyle || 'combed';
  const yc = 0.312;
  const ry = 0.186;
  const upPat = cfg.upwardPatina || 0;

  if (style === 'topknot') {
    // 孔子束发 + 雕刻发缕 + 传统儒冠发箍与横簪
    const capGeo = createLoftedSurface(
      48,
      24,
      (u, v, theta, out) => {
        const sp = -0.25 + v * 1.25;
        const clampedSp = Math.min(0.998, sp);
        const cp = Math.sqrt(Math.max(0.0004, 1 - clampedSp * clampedSp));
        const st = Math.sin(theta);
        const ct = Math.cos(theta);
        const at = Math.abs(theta);

        // 发际线：正前方高于额头，双鬓绕耳后收束至后颈
        const frontLift = 0.44 * smoothstep(1.3, 0.2, at);
        const sideDrop = -0.32 * smoothstep(0.65, 1.35, at);
        const napeDrop = -0.38 * smoothstep(1.8, 2.7, at);
        const hairlineSp = frontLift + sideDrop + napeDrop;
        const mask = smoothstep(hairlineSp - 0.04, hairlineSp + 0.12, clampedSp);

        const strandWave = (Math.sin(theta * 34) * 0.55 + Math.sin(theta * 58 + v * 3) * 0.45) * 0.0032 * mask;
        // 非头发区与底缘深缩进颅骨内部，杜绝任何部位穿出眼窝或面颊形成暗横带
        const bottomTuck = smoothstep(0.0, 0.09, v);
        const effMask = mask * bottomTuck;
        const inset = -0.032 * (1 - effMask);
        const thick = (0.013 + 0.005 * smoothstep(0.4, 0.95, clampedSp)) * effMask + strandWave * bottomTuck + inset;
        const rx = Math.max(0.002, (0.132 * faceWidth + thick) * cp);
        const rzBase = ct > 0 ? 0.146 : 0.164 * (1 + 0.08 * gauss(clampedSp - 0.25, 0.36));
        const rz = Math.max(0.002, (rzBase + thick) * cp);

        out.x = st * rx;
        out.y = yc + clampedSp * ry + Math.max(0, thick) * 0.55 * clampedSp;
        out.z = ct * rz;
        out.ao = 0.86 + 0.12 * (0.5 + 0.5 * Math.sin(theta * 34)) * effMask;
      },
      { closedU: true, capTopPole: true, upwardPatina: upPat }
    );
    hairGroup.add(makeSculptMesh(capGeo, bronzeMat));

    // 高束发髻
    const bunGeo = createLoftedSurface(
      28,
      16,
      (u, v, theta, out) => {
        const phi = -Math.PI * 0.42 + v * Math.PI * 0.92;
        const cp = Math.cos(phi);
        const sp = Math.sin(phi);
        const flutes = 0.0028 * Math.sin(theta * 20);
        const r = (0.056 + flutes) * cp;
        out.x = Math.sin(theta) * r;
        out.y = 0.528 + sp * 0.058;
        out.z = -0.026 + Math.cos(theta) * r * 1.05;
        out.ao = 0.78 + 0.16 * (0.5 + 0.5 * Math.sin(theta * 20));
      },
      { closedU: true, capTopPole: true, upwardPatina: upPat }
    );
    hairGroup.add(makeSculptMesh(bunGeo, bronzeMat));

    // 儒冠（束发礼冠 + 双环冠梁 + 横向玉簪）
    const crownGeo = createLoftedSurface(
      32,
      14,
      (u, v, theta, out) => {
        const r = 0.059 + 0.005 * Math.sin(v * Math.PI) + 0.002 * Math.sin(v * Math.PI * 5);
        const ct = Math.cos(theta);
        const frontCrest = 0.022 * smoothstep(0.2, 1.0, ct) * Math.sin(v * Math.PI * 0.85);
        out.x = Math.sin(theta) * r * 0.94;
        out.y = 0.495 + v * 0.068 + frontCrest;
        out.z = -0.024 + ct * r * 1.04;
        out.ao = 0.86 + 0.14 * Math.sin(v * Math.PI * 5);
      },
      { closedU: true, upwardPatina: upPat }
    );
    hairGroup.add(makeSculptMesh(crownGeo, bronzeMat));

    const pinGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.165, 10);
    pinGeo.rotateZ(Math.PI / 2);
    const pin = makeSculptMesh(pinGeo, bronzeMat, 1.04);
    pin.position.set(0, 0.525, -0.026);
    hairGroup.add(pin);
    return hairGroup;
  }

  // 现代与民国学者发型（偏分 / 整洁背头 / 高额后掠 / 谢顶环鬓）
  const isBalding = style === 'receding_balding';
  const isParted = style === 'parted';
  const isHighSwept = style === 'high_swept';
  const isHighShort = style === 'high_short';
  const isCombedReceding = style === 'combed_receding';

  const hairGeo = createLoftedSurface(
    52,
    26,
    (u, v, theta, out) => {
      const sp = -0.36 + v * 1.355;
      const clampedSp = Math.min(0.998, sp);
      const cp = Math.sqrt(Math.max(0.0004, 1 - clampedSp * clampedSp));
      const st = Math.sin(theta);
      const ct = Math.cos(theta);
      const at = Math.abs(theta);

      // 定制化发际线轮廓（前额高度、额角 M 型后退、双鬓与后颈收脚）
      let frontLine = 0.48;
      if (isCombedReceding) frontLine = 0.53 + 0.12 * gauss(at - 0.58, 0.24);
      else if (isHighSwept || isHighShort) frontLine = 0.63 + 0.12 * gauss(at - 0.52, 0.26);
      else if (isBalding) frontLine = 0.86;
      else if (isParted) frontLine = 0.44 + 0.09 * gauss(theta - 0.42, 0.14);

      const frontRegion = smoothstep(1.25, 0.35, at);
      const sideRegion = gauss(at - 1.48, 0.38);
      const backRegion = smoothstep(1.75, 2.5, at);

      let hairline = frontLine * frontRegion - 0.12 * sideRegion - 0.30 * backRegion;
      if (isBalding) {
        // 任中敏：高额谢顶，仅两侧耳上至后脑保留梳拢发带
        hairline = 1.05 * smoothstep(1.15, 0.55, at) + 0.12 * sideRegion - 0.24 * backRegion;
      }

      let mask = smoothstep(hairline - 0.04, hairline + 0.11, clampedSp);
      if (isBalding) {
        // 顶部留出光滑圆润光额
        const crownBald = smoothstep(0.42, 0.72, clampedSp) * smoothstep(2.0, 0.9, at);
        mask *= 1 - crownBald * 0.92;
      }

      // 耳廓上方避让刻口，让双耳自然露出
      const earCut = gauss2(at - 1.56, clampedSp + 0.08, 0.24, 0.24);
      mask *= 1 - earCut * 0.75;

      // 真实雕塑梳痕发缕纹理
      let strandPhase = theta * 28 + clampedSp * 8;
      let partGroove = 0;
      if (isParted) {
        // 冯焕文：左侧（+X, theta ≈ +0.44）清晰分缝，向右上方（-X）斜梳饱满发脊
        partGroove = -0.0085 * gauss(theta - 0.44, 0.075) * smoothstep(0.35, 0.88, clampedSp);
        const sweepBoost = 0.0095 * gauss(theta + 0.18, 0.45) * smoothstep(0.45, 0.92, clampedSp);
        strandPhase = (theta - 0.44) * 26 - clampedSp * 12;
        partGroove += sweepBoost;
      } else if (isHighSwept) {
        // 方定一：两鬓微蓬松后掠长发波纹
        strandPhase = theta * 22 + Math.sin(clampedSp * 9) * 1.4;
      }

      const strand = (Math.sin(strandPhase) * 0.6 + Math.sin(strandPhase * 2.1 + 1.2) * 0.4) * 0.0032 * mask;
      const baseVol = isHighSwept
        ? 0.0155 + 0.008 * sideRegion
        : isBalding
          ? 0.0115
          : isParted
            ? 0.0165
            : 0.0145;
      // 非头发区域与底缘深度内缩入颅腔（-0.034），彻底根除眼窝黑圈与面颊横向黑带穿模！
      const bottomTuck = smoothstep(0.0, 0.10, v);
      const effMask = mask * bottomTuck;
      const inset = -0.034 * (1 - effMask);
      const thick = (baseVol + partGroove) * effMask + strand * bottomTuck + inset;

      const rx = Math.max(0.002, (0.131 * faceWidth + thick) * cp);
      const rzBase = ct > 0 ? 0.146 : 0.163 * (1 + 0.08 * gauss(clampedSp - 0.24, 0.36));
      const rz = Math.max(0.002, (rzBase + thick) * cp);

      out.x = st * rx;
      out.y = yc + clampedSp * ry + Math.max(0, thick) * 0.68 * Math.max(0, clampedSp);
      out.z = ct * rz;
      const grooveAo = partGroove < 0 ? partGroove * 20 * effMask : 0;
      out.ao = clamp01(0.84 + 0.14 * (0.5 + 0.5 * Math.sin(strandPhase)) * effMask + grooveAo);
    },
    { closedU: true, capTopPole: true, upwardPatina: upPat }
  );
  hairGroup.add(makeSculptMesh(hairGeo, bronzeMat));

  return hairGroup;
}

// 雕刻多层纤维丝理胡须（八字胡 / 山羊胡 / 圆下颌短须 / 孔子飘逸胸前长须）
function buildSculptedFacialHair(cfg, bronzeMat) {
  const fhGroup = new THREE.Group();
  const upPat = cfg.upwardPatina || 0;

  if (cfg.mustache) {
    const isSage = cfg.mustache === 'sage_long';
    const isFull = cfg.mustache === 'full_drooping' || isSage;
    const len = isSage ? 0.095 : isFull ? 0.068 : 0.056;
    const thick = isSage ? 0.0165 : isFull ? 0.0145 : 0.0115;

    for (const sx of [-1, 1]) {
      const pts = [
        new THREE.Vector3(sx * 0.005, 0.244, 0.151),
        new THREE.Vector3(sx * (len * 0.42), 0.240, 0.147),
        new THREE.Vector3(sx * (len * 0.78), 0.228 - (isSage ? 0.014 : 0.006), 0.135),
        new THREE.Vector3(sx * len, isSage ? 0.186 : 0.214, isSage ? 0.122 : 0.124),
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = createLoftedSurface(
        14,
        18,
        (u, v, theta, out) => {
          const p = curve.getPointAt(v);
          const tan = curve.getTangentAt(v);
          const up = new THREE.Vector3(0, 1, 0);
          const sideVec = new THREE.Vector3().crossVectors(tan, up).normalize();
          const normVec = new THREE.Vector3().crossVectors(sideVec, tan).normalize();
          const taper = Math.sin(v * Math.PI * 0.88 + 0.16) * (1 - 0.55 * v * v);
          const ridge = 1 + 0.14 * Math.sin(theta * 8);
          const rX = thick * taper * 0.95 * ridge;
          const rY = thick * taper * 0.72 * ridge;
          const c = Math.cos(theta);
          const s = Math.sin(theta);
          out.x = p.x + sideVec.x * c * rX + normVec.x * s * rY;
          out.y = p.y + sideVec.y * c * rX + normVec.y * s * rY;
          out.z = p.z + sideVec.z * c * rX + normVec.z * s * rY;
          out.ao = 0.78 + 0.16 * (0.5 + 0.5 * Math.sin(theta * 8)) - 0.12 * v;
        },
        { closedU: true, upwardPatina: upPat, flipWinding: true }
      );
      fhGroup.add(makeSculptMesh(geo, bronzeMat));
    }
  }

  if (cfg.beard === 'goatee') {
    const geo = createLoftedSurface(
      24,
      18,
      (u, v, theta, out) => {
        const y = 0.088 + v * 0.125;
        const widthEnv = Math.sin(v * Math.PI * 0.84 + 0.14) * (0.38 + 0.62 * v);
        const flutes = 0.0026 * Math.sin(theta * 14 + v * 2);
        const rx = Math.max(0.002, 0.040 * widthEnv + flutes);
        const rz = Math.max(0.002, 0.030 * widthEnv + flutes * 0.6);
        const curveZ = 0.104 + 0.016 * v + 0.010 * Math.sin(v * Math.PI);
        out.x = Math.sin(theta) * rx;
        out.y = y;
        out.z = curveZ + Math.cos(theta) * rz;
        out.ao = 0.82 + 0.16 * (0.5 + 0.5 * Math.sin(theta * 14));
      },
      { closedU: true, capBottomPole: true, upwardPatina: upPat }
    );
    fhGroup.add(makeSculptMesh(geo, bronzeMat));
  } else if (cfg.beard === 'short_round') {
    const geo = createLoftedSurface(
      28,
      18,
      (u, v, theta, out) => {
        const y = 0.100 + v * 0.122;
        const env = Math.sin(v * Math.PI * 0.88 + 0.10);
        const flutes = 0.0028 * Math.sin(theta * 18);
        const rx = Math.max(0.002, 0.068 * env + flutes);
        const rz = Math.max(0.002, 0.048 * env + flutes * 0.65);
        out.x = Math.sin(theta) * rx;
        out.y = y;
        out.z = 0.095 + Math.cos(theta) * rz + 0.016 * v;
        out.ao = 0.82 + 0.16 * (0.5 + 0.5 * Math.sin(theta * 18));
      },
      { closedU: true, capBottomPole: true, upwardPatina: upPat }
    );
    fhGroup.add(makeSculptMesh(geo, bronzeMat));
  } else if (cfg.beard === 'sage_long') {
    const beardGeo = createLoftedSurface(
      36,
      28,
      (u, v, theta, out) => {
        const y = -0.155 + v * 0.395;
        const jawWrap = smoothstep(0.68, 1.0, v);
        const taper = Math.pow(v, 0.58) * Math.sin(v * Math.PI * 0.86 + 0.14);
        const lockWave = 0.0055 * Math.sin(theta * 16 + v * 3.5) + 0.003 * Math.sin(theta * 28 - v * 2);
        const rx = Math.max(0.003, (0.078 * taper + 0.034 * jawWrap) + lockWave * taper);
        const rz = Math.max(0.003, (0.052 * taper + 0.022 * jawWrap) + lockWave * 0.55 * taper);
        const windDrift = (1 - v) * (1 - v) * 0.022;
        const chestArch = 0.096 + Math.sin(v * Math.PI * 0.72) * 0.048 + jawWrap * 0.006;
        out.x = Math.sin(theta) * rx + windDrift;
        out.y = y;
        out.z = chestArch + Math.cos(theta) * rz;
        out.ao = 0.80 + 0.18 * (0.5 + 0.5 * Math.sin(theta * 16 + v * 3.5)) - (1 - v) * 0.06;
      },
      { closedU: true, capBottomPole: true, upwardPatina: upPat }
    );
    fhGroup.add(makeSculptMesh(beardGeo, bronzeMat));
  }

  return fhGroup;
}

function buildSculptedHead(cfg, bronzeMat, headMatOverride = null, headScale = 1.16) {
  const headMat = headMatOverride || bronzeMat;
  const headGroup = new THREE.Group();
  const f = cfg.face || {};
  const faceW = f.width ?? 1.0;
  const cheekHollow = f.cheekHollow ?? 0.5;
  const ageFolds = f.ageFolds ?? 0.65;
  const smile = f.smile ?? 0.05;
  const browStr = f.brow ?? 1.0;
  const upPat = cfg.upwardPatina || 0;

  // 1. 紧实自然颈柱（短而有力，紧密坐入领口，完全符合真实人体颈部外露比例）
  const neckGeo = createLoftedSurface(
    30,
    14,
    (u, v, theta, out) => {
      const y = -0.065 + v * 0.140;
      const st = Math.sin(theta);
      const ct = Math.cos(theta);
      const at = Math.abs(theta);
      const flare = 1 + 0.36 * Math.pow(1 - v, 1.8);
      const baseR = 0.094 * flare * (0.95 + 0.05 * faceW);
      const scmAngle = 0.28 + v * 1.05;
      const scm = 0.005 * gauss(at - scmAngle, 0.26) * Math.sin(v * Math.PI * 0.9);
      const adams = 0.0038 * gauss2(theta, v - 0.55, 0.24, 0.18);
      const tiltZ = -0.014 + v * 0.011;
      out.x = st * (baseR + scm) * 1.05;
      out.y = y;
      out.z = tiltZ + ct * (baseR + scm * 0.5 + adams) * 1.06;
      out.ao = clamp01(0.90 + scm * 5 - smoothstep(0.78, 1.0, v) * 0.06);
    },
    { closedU: true, upwardPatina: upPat }
  );
  headGroup.add(makeSculptMesh(neckGeo, headMat));

  // 2. 高精度解剖颅骨与面部雕塑（重心下沉 yc=0.200，下巴紧承领口，彻底告别长颈感）
  const yc = 0.200;
  const ry = 0.186;
  const skullGeo = createLoftedSurface(
    64,
    48,
    (u, v, theta, out) => {
      const phi = -Math.PI * 0.5 + v * Math.PI;
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      const st = Math.sin(theta);
      const ct = Math.cos(theta);
      const at = Math.abs(theta);
      const frontMask = smoothstep(-0.15, 0.35, ct);

      let rxBase = 0.132 * faceW;
      if (sp >= 0) {
        rxBase *= 1 + 0.045 * gauss(sp - 0.42, 0.28);
      } else {
        const jawTaper = smoothstep(0.0, -0.88, sp);
        rxBase *= 1 - 0.25 * jawTaper;
        rxBase += 0.011 * faceW * gauss2(at - 0.95, sp + 0.54, 0.32, 0.20);
      }

      const rzBase = ct >= 0
        ? 0.146 * (1 - 0.04 * smoothstep(0.2, 0.9, ct))
        : 0.162 * (1 + 0.09 * gauss(sp - 0.24, 0.36) - 0.24 * smoothstep(-0.32, -0.82, sp));

      let x = st * cp * rxBase;
      let y = yc + sp * ry;
      let z = ct * cp * rzBase;
      let ao = 0.98;

      if (sp < -0.76) {
        const subChin = smoothstep(-0.76, -0.96, sp);
        z -= subChin * 0.013 * Math.max(0, ct);
        ao -= subChin * 0.10;
      }

      if (frontMask > 0.001) {
        let dz = 0;
        let dx = 0;
        let dy = 0;

        const foreheadBoss = 0.008 * gauss2(theta, sp - 0.44, 0.46, 0.20);
        const frownLines =
          ageFolds * 0.0012 * Math.sin((sp - 0.34) * 52) * gauss2(theta, sp - 0.42, 0.32, 0.12);
        dz += foreheadBoss + frownLines;

        const browArchY = 0.195 + 0.025 * Math.sin(clamp01(at / 0.56) * Math.PI);
        const browRidge =
          0.012 *
          browStr *
          gauss(sp - browArchY, 0.058) *
          smoothstep(0.68, 0.48, at) *
          (0.65 + 0.35 * smoothstep(0.05, 0.22, at));
        dz += browRidge;
        ao += browRidge * 4.5;

        const glabellaFrown = -0.0022 * ageFolds * gauss2(theta, sp - 0.18, 0.058, 0.065);
        dz += glabellaFrown;
        ao += glabellaFrown * 8;

        const eyeSocket = -0.019 * gauss2(at - 0.36, sp - 0.03, 0.17, 0.092);
        dz += eyeSocket;
        ao += eyeSocket * 5.0;

        const nasion = -0.005 * gauss2(theta, sp - 0.065, 0.10, 0.055);
        const noseT = clamp01((0.05 - sp) / 0.31);
        const noseMask = smoothstep(0.08, 0.01, sp) * smoothstep(-0.31, -0.24, sp);
        const bridgeWidth = 0.068 + 0.024 * noseT;
        const noseBridge = (0.012 + 0.025 * Math.pow(noseT, 0.85)) * gauss(theta, bridgeWidth) * noseMask;
        const noseTip = 0.010 * gauss2(theta, sp + 0.245, 0.088, 0.045);
        const nostrilWing = 0.012 * gauss2(at - 0.112, sp + 0.258, 0.054, 0.038);
        const nostrilHole = -0.008 * gauss2(at - 0.064, sp + 0.295, 0.034, 0.022);
        const subNasalCut = -0.0085 * gauss2(theta, sp + 0.325, 0.13, 0.028);

        dz += nasion + noseBridge + noseTip + nostrilWing + nostrilHole + subNasalCut;
        dy -= 0.003 * noseTip;
        ao += (noseBridge + noseTip) * 3.0 + nostrilHole * 10 + subNasalCut * 6;

        const cheekBone = 0.0115 * gauss2(at - 0.56, sp + 0.145, 0.22, 0.13);
        const buccalHollow = -0.0055 * cheekHollow * gauss2(at - 0.52, sp + 0.42, 0.20, 0.16);
        dz += cheekBone + buccalHollow;
        dx += Math.sign(theta || 1) * (cheekBone * 0.42 + buccalHollow * 0.25);
        ao += cheekBone * 3.0 + buccalHollow * 3.5;

        const nlY = -0.26 - Math.max(0, at - 0.15) * 1.15;
        const nlSpan = smoothstep(0.12, 0.20, at) * smoothstep(0.45, 0.34, at);
        const nlCrease = -0.0024 * ageFolds * gauss(sp - nlY, 0.032) * nlSpan;
        const nlFold = 0.0034 * ageFolds * gauss(sp - (nlY + 0.036), 0.045) * nlSpan;
        dz += nlCrease + nlFold;
        ao += nlCrease * 8;

        const philtrum = -0.0028 * gauss2(theta, sp + 0.365, 0.042, 0.042);
        const mouthSpan = smoothstep(0.30, 0.16, at);
        const smileCurve = smile * 0.030 * Math.pow(Math.min(1, at / 0.25), 2);
        const mouthY = -0.465 + smileCurve;
        const cupidsBow = 1 - 0.20 * gauss(theta, 0.040);
        const upperLip = 0.011 * cupidsBow * gauss(sp - (mouthY + 0.036), 0.025) * mouthSpan;
        const mouthPart = -0.0075 * gauss(sp - mouthY, 0.016) * smoothstep(0.31, 0.18, at);
        const mouthCornerDimple = -0.0038 * gauss2(at - 0.255, sp - mouthY, 0.044, 0.034);
        const lowerLip = 0.0105 * gauss(sp - (mouthY - 0.040), 0.026) * smoothstep(0.25, 0.13, at);
        const mentolabial = -0.0065 * gauss2(theta, sp + 0.59, 0.18, 0.046);

        dz += philtrum + upperLip + mouthPart + mouthCornerDimple + lowerLip + mentolabial;
        ao += mouthPart * 10 + mouthCornerDimple * 7 + mentolabial * 4 + (upperLip + lowerLip) * 2.5;

        const chin = 0.015 * gauss2(theta, sp + 0.725, 0.20, 0.088);
        dz += chin;
        dy -= chin * 0.20;
        ao += chin * 3.0;

        x += dx * frontMask;
        y += dy * frontMask;
        z += dz * frontMask;
      }

      const temple = -0.005 * gauss2(at - 0.88, sp - 0.28, 0.20, 0.18);
      x += Math.sign(theta || 1) * temple;

      out.x = x;
      out.y = y;
      out.z = z;
      out.ao = clamp01(Math.max(0.82, ao));
    },
    { closedU: true, capBottomPole: true, capTopPole: true, upwardPatina: upPat }
  );
  headGroup.add(makeSculptMesh(skullGeo, headMat));

  // 3. 双眼、眉峰与双耳（同步对齐新头部中心 yc = 0.200）
  const dyHead = -0.112;
  for (const sx of [-1, 1]) {
    const eye = buildSculptedEye(sx, headMat, ageFolds);
    eye.position.set(sx * 0.0475 * faceW, 0.205, 0.123);
    eye.rotation.y = sx * 0.22;
    headGroup.add(eye);

    const browPts = [
      new THREE.Vector3(sx * 0.018 * faceW, 0.234, 0.146),
      new THREE.Vector3(sx * 0.046 * faceW, 0.242, 0.141),
      new THREE.Vector3(sx * 0.074 * faceW, 0.235, 0.124),
    ];
    const browHairGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(browPts), 10, 0.0046, 7, false);
    headGroup.add(makeSculptMesh(browHairGeo, headMat, 0.90));

    const ear = buildSculptedEar(sx, headMat, Boolean(f.wiseEars));
    ear.position.set(sx * 0.128 * faceW, 0.184, -0.012);
    headGroup.add(ear);
  }

  const hair = buildSculptedHair(cfg, headMat, faceW);
  hair.position.y = dyHead;
  headGroup.add(hair);

  if (cfg.mustache || cfg.beard) {
    const fh = buildSculptedFacialHair(cfg, headMat);
    fh.position.y = dyHead;
    headGroup.add(fh);
  }

  if (cfg.glasses) {
    const isDark = cfg.glasses === 'round_dark';
    const frameMat = new THREE.MeshStandardMaterial({
      color: isDark ? '#4a3f34' : '#9c8a68',
      roughness: 0.32,
      metalness: 0.65,
      envMap: getBronzeEnvMap(),
      envMapIntensity: 1.0,
    });
    const rLens = isDark ? 0.0255 : 0.0265;
    const eyeX = 0.0465 * faceW;
    const eyeY = 0.204;
    const lensZ = 0.148;

    for (const sx of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(rLens, 0.0028, 10, 26), frameMat);
      rim.position.set(sx * eyeX, eyeY, lensZ);
      rim.rotation.y = sx * 0.16;
      headGroup.add(rim);

      const templeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * (eyeX + rLens * 0.94), eyeY + 0.002, lensZ - 0.004),
        new THREE.Vector3(sx * (0.120 * faceW), eyeY + 0.004, 0.075),
        new THREE.Vector3(sx * (0.130 * faceW), eyeY + 0.005, 0.002),
        new THREE.Vector3(sx * (0.126 * faceW), eyeY - 0.018, -0.022),
      ]);
      headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(templeCurve, 16, 0.0022, 6, false), frameMat));
    }
    const bridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-(eyeX - rLens * 0.94), eyeY + 0.003, lensZ + 0.002),
      new THREE.Vector3(0, eyeY + 0.009, lensZ + 0.008),
      new THREE.Vector3(eyeX - rLens * 0.94, eyeY + 0.003, lensZ + 0.002),
    ]);
    headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 10, 0.0024, 6, false), frameMat));
  }

  headGroup.scale.setScalar(headScale);
  return headGroup;
}

// ---------- 饱满贴合古典雕塑手部（并指厚实、腕掌连贯，彻底告别细棒机械手） ----------
function addFingerChain(parent, basePos, yaw, spreadZ, lengths, radii, flexes, mat) {
  let cursor = new THREE.Vector3(...basePos);
  let pitch = 0;
  const dirBase = new THREE.Vector3(0, 0, 1);
  const rotEuler = new THREE.Euler(0, yaw, spreadZ, 'YXZ');

  const knuckle = makeSculptMesh(new THREE.SphereGeometry(radii[0] * 1.12, 8, 6), mat, 1.0);
  knuckle.position.copy(cursor);
  parent.add(knuckle);

  for (let i = 0; i < lengths.length; i += 1) {
    pitch += flexes[i];
    const segDir = dirBase
      .clone()
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), pitch)
      .applyEuler(rotEuler)
      .normalize();
    const nextPos = cursor.clone().addScaledVector(segDir, lengths[i]);
    const mid = cursor.clone().add(nextPos).multiplyScalar(0.5);

    const r0 = radii[i];
    const r1 = radii[i + 1] ?? r0 * 0.85;
    const segGeo = new THREE.CylinderGeometry(r1, r0, lengths[i] * 1.06, 10);
    const seg = makeSculptMesh(segGeo, mat, 0.96 - i * 0.02);
    seg.position.copy(mid);
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), segDir);
    parent.add(seg);

    const joint = makeSculptMesh(new THREE.SphereGeometry(r1 * 1.05, 8, 6), mat, 0.97);
    joint.position.copy(nextPos);
    parent.add(joint);

    cursor = nextPos;
  }
}

function buildSculptedHand(side, pose, bronzeMat, scale = 1.0) {
  const hand = new THREE.Group();
  const s = side;

  // 腕部与手掌平滑连接（避免手腕与袖口之间断空）
  const wristBridge = makeSculptMesh(new THREE.CylinderGeometry(0.044, 0.048, 0.055, 12), bronzeMat, 0.88);
  wristBridge.rotation.x = Math.PI / 2;
  wristBridge.scale.set(1.18, 1.0, 0.72);
  wristBridge.position.set(0, 0, -0.015);
  hand.add(wristBridge);

  const palmGeo = createLoftedSurface(
    24,
    12,
    (u, v, theta, out) => {
      const z = v * 0.118;
      const wEnv = 0.78 + 0.28 * Math.sin(v * Math.PI * 0.82 + 0.25);
      const tEnv = 0.92 - 0.14 * v;
      const st = Math.sin(theta);
      const ct = Math.cos(theta);
      const thenar = 0.014 * gauss2(st + s * 0.55, v - 0.34, 0.45, 0.28) * Math.max(0, -ct);
      const arch = 0.006 * Math.max(0, ct) * Math.sin(v * Math.PI);
      out.x = st * 0.060 * wEnv;
      out.y = ct * (0.028 * tEnv + arch) - thenar;
      out.z = z;
      out.ao = clamp01(0.92 + ct * 0.08 - (1 - v) * 0.06);
    },
    { closedU: true, capBottomPole: true, capTopPole: true, poleAxis: 'z', flipWinding: true }
  );
  hand.add(makeSculptMesh(palmGeo, bronzeMat));

  const presets = {
    flat_rest: {
      fingers: [
        [0.14, 0.18, 0.12],
        [0.16, 0.20, 0.14],
        [0.20, 0.22, 0.15],
        [0.24, 0.24, 0.16],
      ],
      thumb: [0.18, 0.14],
      thumbYaw: -s * 0.40,
      thumbPitch: 0.12,
    },
    relaxed_under: {
      fingers: [
        [0.34, 0.38, 0.22],
        [0.38, 0.42, 0.25],
        [0.44, 0.46, 0.26],
        [0.50, 0.48, 0.28],
      ],
      thumb: [0.30, 0.24],
      thumbYaw: -s * 0.36,
      thumbPitch: 0.22,
    },
    point_up: {
      fingers: [
        [-0.04, 0.02, 0.02],
        [1.15, 1.05, 0.58],
        [1.22, 1.10, 0.62],
        [1.26, 1.12, 0.65],
      ],
      thumb: [0.52, 0.48],
      thumbYaw: -s * 0.24,
      thumbPitch: 0.52,
    },
    pinch_speak: {
      fingers: [
        [0.52, 0.58, 0.38],
        [0.40, 0.44, 0.28],
        [0.54, 0.56, 0.34],
        [0.68, 0.64, 0.40],
      ],
      thumb: [0.46, 0.38],
      thumbYaw: -s * 0.28,
      thumbPitch: 0.46,
    },
    grip_hold: {
      fingers: [
        [0.88, 0.85, 0.52],
        [0.95, 0.88, 0.54],
        [1.00, 0.90, 0.56],
        [1.04, 0.92, 0.56],
      ],
      thumb: [0.48, 0.44],
      thumbYaw: -s * 0.32,
      thumbPitch: 0.50,
    },
  };
  const pr = presets[pose] || presets.flat_rest;

  // 紧密并拢的饱满雕塑手指（间距紧贴半径之和，彻底消除骨架细棒感）
  const fingerSpecs = [
    { xOff: -s * 0.036, zOff: 0.106, yaw: -s * 0.03, lens: [0.044, 0.030, 0.024], rads: [0.0155, 0.0138, 0.0122, 0.0102] },
    { xOff: -s * 0.011, zOff: 0.110, yaw: 0.0, lens: [0.048, 0.033, 0.025], rads: [0.0160, 0.0142, 0.0126, 0.0105] },
    { xOff: s * 0.014, zOff: 0.106, yaw: s * 0.02, lens: [0.044, 0.030, 0.023], rads: [0.0150, 0.0134, 0.0118, 0.0098] },
    { xOff: s * 0.036, zOff: 0.098, yaw: s * 0.05, lens: [0.035, 0.025, 0.020], rads: [0.0136, 0.0120, 0.0106, 0.0088] },
  ];

  fingerSpecs.forEach((fs, idx) => {
    addFingerChain(hand, [fs.xOff, 0.002, fs.zOff], fs.yaw, 0, fs.lens, fs.rads, pr.fingers[idx], bronzeMat);
  });

  addFingerChain(
    hand,
    [-s * 0.048, -0.006, 0.055],
    pr.thumbYaw,
    s * 0.16,
    [0.039, 0.031],
    [0.0172, 0.0148, 0.0120],
    [pr.thumbPitch, pr.thumb[1]],
    bronzeMat
  );

  hand.scale.setScalar(scale);
  return hand;
}

// ---------- 严密封肩封袖的解剖雕琢衣臂（彻底消除“竖起空心烟囱肩”与“袖口露亮底”） ----------
function addSculptedArm(parent, pts, rStart, rEnd, mat, opts = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const uSegs = 22;
  const vSegs = 26;
  const frames = curve.computeFrenetFrames(vSegs, false);
  const creaseAt = opts.elbowT ?? 0.48;
  const foldAmp = opts.foldAmp ?? 0.008;
  const upPat = opts.upwardPatina || 0;

  const geo = createLoftedSurface(
    uSegs,
    vSegs,
    (u, v, theta, out) => {
      const p = curve.getPointAt(v);
      const n = frames.normals[Math.round(v * vSegs)];
      const b = frames.binormals[Math.round(v * vSegs)];
      const baseR = rStart + (rEnd - rStart) * Math.pow(v, 0.85);

      const startCap = smoothstep(0.0, 0.08, v);
      const deltoid = 0.014 * gauss(v - 0.14, 0.12);
      const elbowFolds =
        foldAmp *
        gauss(v - creaseAt, 0.14) *
        (Math.sin((v - creaseAt) * 56) * 0.65 + Math.sin(theta * 3 + v * 16) * 0.35);
      const cuffFlare = opts.cuffFlare ? opts.cuffFlare * smoothstep(0.84, 0.98, v) : 0;
      const r = Math.max(0.006, (baseR + deltoid + elbowFolds + cuffFlare) * (0.12 + 0.88 * startCap));

      const c = Math.cos(theta);
      const s = Math.sin(theta);
      out.x = p.x + (n.x * c + b.x * s) * r;
      out.y = p.y + (n.y * c + b.y * s) * r * 1.03;
      out.z = p.z + (n.z * c + b.z * s) * r;
      out.ao = clamp01(0.92 + elbowFolds * 10 - smoothstep(0.93, 1.0, v) * 0.08);
    },
    { closedU: true, capBottomPole: true, upwardPatina: upPat }
  );
  const mesh = makeSculptMesh(geo, mat);
  parent.add(mesh);

  // 袖口实心超哑光深暗铜腔封口（关闭金属反光，杜绝任何角度出现刺眼灰白圆盘）
  const endPt = curve.getPointAt(1.0);
  const endTan = curve.getTangentAt(1.0).normalize();
  const capRadius = rEnd + (opts.cuffFlare || 0);
  const darkCavityMat = new THREE.MeshStandardMaterial({
    color: '#1b1612',
    roughness: 0.96,
    metalness: 0.02,
    envMapIntensity: 0.04,
  });
  const cuffPlugGeo = new THREE.CylinderGeometry(capRadius * 0.94, capRadius * 0.97, 0.046, 18);
  const cuffPlug = new THREE.Mesh(cuffPlugGeo, darkCavityMat);
  cuffPlug.position.copy(endPt).addScaledVector(endTan, -0.014);
  cuffPlug.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), endTan);
  parent.add(cuffPlug);

  const cuffRimGeo = new THREE.TorusGeometry(capRadius * 0.95, 0.009, 8, 20);
  const cuffRim = makeSculptMesh(cuffRimGeo, mat, 0.88);
  cuffRim.position.copy(endPt);
  cuffRim.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), endTan);
  parent.add(cuffRim);

  return { mesh, endPt, endTan };
}

// ---------- 严丝合缝贴合胸廓的衣服细节（统一以躯干前表面精确 Z 偏移，彻底消除穿模/锯齿） ----------
function addSuitLapelsAndTie(body, bronzeMat, trimMat, opts = {}) {
  const yTop = opts.yTop ?? 0.88;
  const yBot = opts.yBot ?? 0.42;
  const zFront = opts.zChest ?? 0.258;
  const wide = opts.wide ?? 1.0;

  const shirtGeo = createLoftedSurface(
    14,
    14,
    (u, v, _, out) => {
      const y = yBot + 0.02 + v * (yTop - yBot - 0.04);
      const halfW = 0.015 + 0.088 * v;
      const x = (u - 0.5) * 2 * halfW;
      const curveZ = zFront - 0.008 - 0.052 * Math.pow(v, 2.2) - (x * x) * 0.65;
      out.x = x;
      out.y = y;
      out.z = curveZ;
      out.ao = 0.98 - (1 - v) * 0.14;
    },
    { closedU: false }
  );
  body.add(makeSculptMesh(shirtGeo, bronzeMat));

  for (const sx of [-1, 1]) {
    const shirtWing = makeSculptMesh(new THREE.BoxGeometry(0.068, 0.048, 0.016), bronzeMat, 1.02);
    shirtWing.position.set(sx * 0.046, yTop - 0.048, zFront - 0.036);
    shirtWing.rotation.set(0.38, sx * -0.25, sx * -0.42);
    body.add(shirtWing);
  }
  const knotGeo = new THREE.ConeGeometry(0.025, 0.046, 8);
  knotGeo.rotateX(Math.PI);
  knotGeo.scale(1.15, 1.0, 0.60);
  const knot = makeSculptMesh(knotGeo, trimMat, 0.96);
  knot.position.set(0, yTop - 0.082, zFront - 0.018);
  body.add(knot);

  const tieLen = (yTop - yBot) * 0.68;
  const tieCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, yTop - 0.10, zFront - 0.016),
    new THREE.Vector3(0, yTop - 0.10 - tieLen * 0.45, zFront + 0.006),
    new THREE.Vector3(0, yTop - 0.10 - tieLen, zFront + 0.004),
  ]);
  const tieGeo = createLoftedSurface(
    12,
    14,
    (u, v, theta, out) => {
      const p = tieCurve.getPointAt(v);
      const w = 0.018 + 0.024 * smoothstep(0.0, 0.80, v) * (1 - 0.55 * smoothstep(0.88, 1.0, v));
      out.x = p.x + Math.sin(theta) * w;
      out.y = p.y;
      out.z = p.z + Math.cos(theta) * 0.010;
      out.ao = 0.90 + 0.10 * Math.max(0, Math.cos(theta));
    },
    { closedU: true, flipWinding: true }
  );
  body.add(makeSculptMesh(tieGeo, trimMat));

  const backCollarPts = [];
  for (let i = 0; i <= 14; i += 1) {
    const a = -Math.PI * 0.62 + (i / 14) * Math.PI * 1.24;
    backCollarPts.push(new THREE.Vector3(Math.sin(a) * 0.145, yTop - 0.005 + Math.cos(a) * 0.012, -Math.cos(a) * 0.132));
  }
  body.add(
    makeSculptMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(backCollarPts), 18, 0.024, 8, false), bronzeMat, 0.96)
  );

  for (const sx of [-1, 1]) {
    const lapelCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.128, yTop - 0.006, 0.068),
      new THREE.Vector3(sx * (0.142 * wide), yTop - 0.115, zFront - 0.006),
      new THREE.Vector3(sx * (0.112 * wide), yTop - 0.245, zFront + 0.016),
      new THREE.Vector3(sx * 0.026, yBot + 0.02, zFront + 0.016),
    ]);
    const lapelGeo = createLoftedSurface(
      14,
      20,
      (u, v, theta, out) => {
        const p = lapelCurve.getPointAt(v);
        const w = (0.028 + 0.036 * Math.sin(v * Math.PI * 0.85 + 0.15)) * wide;
        const notch = -0.014 * gauss(v - 0.34, 0.055) * Math.max(0, sx * Math.sin(theta));
        const st = Math.sin(theta);
        const ct = Math.cos(theta);
        out.x = p.x + st * Math.max(0.010, w + notch);
        out.y = p.y;
        out.z = p.z + ct * 0.018;
        out.ao = 0.92 + 0.10 * Math.max(0, ct) - 0.08 * Math.max(0, -ct);
      },
      { closedU: true, flipWinding: true }
    );
    body.add(makeSculptMesh(lapelGeo, bronzeMat));
  }

  const btnCount = opts.buttons ?? 1;
  for (let i = 0; i < btnCount; i += 1) {
    const btnGeo = new THREE.CylinderGeometry(0.0135, 0.0135, 0.010, 12);
    btnGeo.rotateX(Math.PI / 2);
    const btn = makeSculptMesh(btnGeo, bronzeMat, 1.04);
    btn.position.set(0, yBot - 0.01 - i * 0.105, zFront + 0.014);
    body.add(btn);
  }

  const welt = makeSculptMesh(new THREE.BoxGeometry(0.098, 0.020, 0.018), bronzeMat, 0.96);
  welt.position.set(0.172, yTop - 0.22, zFront - 0.008);
  welt.rotation.y = 0.24;
  welt.rotation.z = 0.06;
  body.add(welt);
}

function addZhongshanDetails(body, bronzeMat, opts = {}) {
  const zFront = opts.zChest ?? 0.258;
  const collarBaseGeo = createLoftedSurface(
    30,
    8,
    (u, v, theta, out) => {
      const r = 0.138 - v * 0.012;
      out.x = Math.sin(theta) * r;
      out.y = 0.842 + v * 0.056;
      out.z = 0.008 + Math.cos(theta) * r * 1.04;
      out.ao = 0.90 + 0.08 * v;
    },
    { closedU: true }
  );
  body.add(makeSculptMesh(collarBaseGeo, bronzeMat));

  for (const sx of [-1, 1]) {
    const wingCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.015, 0.858, 0.165),
      new THREE.Vector3(sx * 0.075, 0.840, 0.175),
      new THREE.Vector3(sx * 0.135, 0.850, 0.095),
    ]);
    body.add(makeSculptMesh(new THREE.TubeGeometry(wingCurve, 12, 0.019, 8, false), bronzeMat, 0.98));
  }

  const placketCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.86, 0.182),
    new THREE.Vector3(0, 0.72, zFront + 0.008),
    new THREE.Vector3(0, 0.52, zFront + 0.010),
    new THREE.Vector3(0, 0.30, zFront + 0.004),
  ]);
  const placketGeo = createLoftedSurface(
    10,
    16,
    (u, v, theta, out) => {
      const p = placketCurve.getPointAt(v);
      out.x = p.x + Math.sin(theta) * 0.022;
      out.y = p.y;
      out.z = p.z + Math.cos(theta) * 0.012;
      out.ao = 0.93 + 0.08 * Math.max(0, Math.cos(theta));
    },
    { closedU: true, flipWinding: true }
  );
  body.add(makeSculptMesh(placketGeo, bronzeMat));

  for (let i = 0; i < 3; i += 1) {
    const btnGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.011, 12);
    btnGeo.rotateX(Math.PI / 2);
    const btn = makeSculptMesh(btnGeo, bronzeMat, 1.05);
    btn.position.set(0, 0.725 - i * 0.118, zFront + 0.018);
    body.add(btn);
  }

  for (const sx of [-1, 1]) {
    const pocketGroup = new THREE.Group();
    pocketGroup.position.set(sx * 0.165, 0.595, zFront - 0.004);
    pocketGroup.rotation.y = sx * 0.22;

    const bagGeo = createLoftedSurface(
      14,
      10,
      (u, v, theta, out) => {
        const w = 0.064;
        const h = 0.128;
        const st = Math.sin(theta);
        const ct = Math.cos(theta);
        const pleat = -0.0045 * gauss(st, 0.14) * Math.max(0, ct);
        out.x = st * w;
        out.y = (v - 0.5) * h;
        out.z = ct * 0.016 + pleat;
        out.ao = 0.90 + pleat * 18 + 0.08 * Math.max(0, ct);
      },
      { closedU: true }
    );
    pocketGroup.add(makeSculptMesh(bagGeo, bronzeMat));

    const flap = makeSculptMesh(new THREE.BoxGeometry(0.130, 0.034, 0.026), bronzeMat, 0.98);
    flap.position.set(0, 0.056, 0.008);
    pocketGroup.add(flap);

    const pBtnGeo = new THREE.CylinderGeometry(0.010, 0.010, 0.010, 10);
    pBtnGeo.rotateX(Math.PI / 2);
    const pBtn = makeSculptMesh(pBtnGeo, bronzeMat, 1.05);
    pBtn.position.set(0, 0.048, 0.022);
    pocketGroup.add(pBtn);

    body.add(pocketGroup);
  }
}

// ---------- 构建 5 座精雕半身像（宽肩超椭圆体块、严密封肩、无穿模） ----------
function buildBustFigure(cfg, bronzeMat, trimMat, headBronzeMat) {
  const fig = new THREE.Group();
  const body = new THREE.Group();
  if (cfg.bodyYaw) body.rotation.y = cfg.bodyYaw;
  fig.add(body);

  const sw = cfg.shoulderWidth ?? 1.0;
  const isRobe = cfg.attire === 'robe';
  const isCape = cfg.attire === 'zhongshan_cape';
  const isSuit = cfg.attire === 'suit_tie' || cfg.attire === 'suit_coat_arm';
  const upPat = cfg.upwardPatina || 0;

  const torsoGeo = createLoftedSurface(
    56,
    36,
    (u, v, theta, out) => {
      const y = v * 0.90;
      const st = Math.sin(theta);
      const ct = Math.cos(theta);
      const at = Math.abs(theta);

      const sgnX = Math.sign(st);
      const sgnZ = Math.sign(ct);
      const superX = sgnX * Math.pow(Math.abs(st), 0.90);
      const superZ = sgnZ * Math.pow(Math.abs(ct), 0.90);

      let rx;
      let rz;
      if (v < 0.84) {
        const waistDip = -0.022 * Math.sin((v / 0.84) * Math.PI);
        const flareBase = isCape ? 0.09 * (1 - v / 0.84) : 0.015 * (1 - v / 0.84);
        const shoulderBuild = (isRobe ? 0.045 : 0.068) * smoothstep(0.52, 0.84, v);
        rx = (0.375 + waistDip + flareBase + shoulderBuild) * sw;
        rz = 0.242 + 0.014 * Math.sin((v / 0.84) * Math.PI * 0.85) + flareBase * 0.28;
      } else {
        const t = (v - 0.84) / 0.16;
        const slope = isRobe ? Math.pow(t, 1.15) : Math.pow(t, 1.55);
        rx = ((isRobe ? 0.42 : 0.44) * (1 - slope) + 0.145 * slope) * sw;
        rz = 0.244 * (1 - Math.pow(t, 1.35)) + 0.136 * Math.pow(t, 1.35);
      }

      let chestMod = 0.008 * gauss2(theta, v - 0.62, 0.75, 0.22) * Math.max(0, ct);
      if (isSuit) {
        const vHalfW = 0.08 + 0.38 * smoothstep(0.45, 0.90, v);
        const inV = smoothstep(vHalfW + 0.06, vHalfW - 0.06, at) * smoothstep(0.44, 0.56, v) * Math.max(0, ct);
        chestMod -= 0.016 * inV;
      }
      let dajinStep = 0;
      if (isRobe && ct > 0.1) {
        const overlapX = -0.02 - smoothstep(0.92, 0.56, v) * 0.72;
        dajinStep = 0.016 * smoothstep(overlapX - 0.12, overlapX + 0.06, theta) * smoothstep(0.18, 0.30, v);
      }

      const spineDip = -0.012 * gauss(Math.PI - at, 0.24) * smoothstep(0.15, 0.82, v);

      let fold = 0;
      if (isRobe) {
        fold =
          0.011 * Math.sin(v * 20 + Math.cos(theta * 2) * 0.7) * smoothstep(0.12, 0.74, v) +
          0.008 * Math.sin(theta * 5 + v * 5) * smoothstep(0.05, 0.65, v);
      } else {
        fold =
          0.005 * Math.sin(theta * 7 + v * 8) * smoothstep(0.08, 0.74, v) +
          0.004 * Math.sin(v * 24 - at * 2.2) * smoothstep(0.10, 0.52, v);
      }

      const cutRough = 0.006 * (Math.sin(theta * 11) * 0.6 + Math.cos(theta * 19) * 0.4) * smoothstep(0.08, 0.0, v);

      out.x = superX * (rx + fold + cutRough);
      out.y = y;
      out.z = superZ * (rz + chestMod + dajinStep + spineDip + fold * 0.7 + cutRough);
      out.ao = clamp01(0.93 + fold * 8 + dajinStep * 3.5 + spineDip * 10 - smoothstep(0.08, 0.0, v) * 0.10);

      if (cfg.verdigrisCollar) {
        const patinaMask = gauss2(theta + 0.52, v - 0.84, 0.38, 0.14);
        if (patinaMask > 0.05) {
          out.r = 1 - patinaMask * 0.26;
          out.g = 1 + patinaMask * 0.18;
          out.b = 1 + patinaMask * 0.14;
        }
      }
    },
    { closedU: true, capBottomPole: true, upwardPatina: upPat }
  );
  body.add(makeSculptMesh(torsoGeo, bronzeMat));

  if (isRobe) {
    const standCollarGeo = createLoftedSurface(
      30,
      8,
      (u, v, theta, out) => {
        const r = 0.134 - v * 0.010;
        out.x = Math.sin(theta) * r;
        out.y = 0.844 + v * 0.056;
        out.z = 0.008 + Math.cos(theta) * r * 1.04;
        out.ao = 0.90 + 0.08 * v;
      },
      { closedU: true }
    );
    body.add(makeSculptMesh(standCollarGeo, bronzeMat));

    const frogPositions = [
      [-0.06, 0.835, 0.228],
      [-0.175, 0.745, 0.242],
      [-0.275, 0.60, 0.205],
    ];
    for (const [fx, fy, fz] of frogPositions) {
      const frog = makeSculptMesh(new THREE.CapsuleGeometry(0.006, 0.032, 4, 8), bronzeMat, 1.04);
      frog.position.set(fx, fy, fz);
      frog.rotation.z = Math.PI * 0.44;
      frog.rotation.y = -0.32;
      body.add(frog);
    }
  } else if (cfg.attire === 'zhongshan') {
    addZhongshanDetails(body, bronzeMat, { zChest: 0.256 });
  } else if (isCape) {
    addZhongshanDetails(body, bronzeMat, { zChest: 0.254 });

    for (const sx of [-1, 1]) {
      const capeGeo = createLoftedSurface(
        28,
        30,
        (u, v, _, out) => {
          const ang = sx * (0.44 + u * 2.58);
          const flare = 1.0 + 0.26 * (1 - v);
          const shoulderT = smoothstep(0.80, 1.0, v);
          const overShoulder = 1 - Math.pow(shoulderT, 1.45) * 0.66;
          const radX = 0.47 * flare * overShoulder;
          const radZ = 0.30 * flare * (1 - Math.pow(shoulderT, 1.3) * 0.52);

          const fold =
            (0.024 * Math.sin(u * Math.PI * 5.0 + v * 1.2) +
              0.012 * Math.sin(u * Math.PI * 9.0 - v * 2.0)) *
            (1 - 0.72 * shoulderT);
          const lapelRoll = 0.034 * smoothstep(0.24, 0.0, u) * Math.sin(v * Math.PI * 0.85 + 0.15);

          out.x = Math.sin(ang) * (radX + fold) + sx * lapelRoll * 0.5;
          out.y = v * 0.895 + 0.005;
          out.z = Math.cos(ang) * (radZ + fold * 0.72) + lapelRoll * 0.85;
          out.ao = clamp01(0.86 + fold * 7.0 + lapelRoll * 3.5 - (1 - v) * 0.08);
        },
        { closedU: false, upwardPatina: upPat }
      );
      const capeMesh = makeSculptMesh(capeGeo, bronzeMat);
      capeMesh.material = makeMat('bronze', cfg.bronzeTone, { vertexColors: true, side: THREE.DoubleSide });
      body.add(capeMesh);

      const lapelEdge = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.14, 0.885, 0.08),
        new THREE.Vector3(sx * 0.24, 0.73, 0.275),
        new THREE.Vector3(sx * 0.285, 0.42, 0.295),
        new THREE.Vector3(sx * 0.325, 0.04, 0.285),
      ]);
      body.add(makeSculptMesh(new THREE.TubeGeometry(lapelEdge, 22, 0.028, 10, false), bronzeMat, 0.98));
    }
  } else {
    addSuitLapelsAndTie(body, bronzeMat, trimMat, {
      zChest: 0.256,
      buttons: cfg.attire === 'suit_coat_arm' ? 1 : 2,
      wide: cfg.attire === 'suit_coat_arm' ? 1.12 : 1.0,
    });
  }

  if (cfg.pose === 'clasped_hands' || cfg.pose === 'clasped_robe') {
    const isRobePose = cfg.pose === 'clasped_robe';
    const armR = addSculptedArm(
      body,
      [
        [-0.22 * sw, 0.72, -0.02],
        [-0.36 * sw, 0.65, 0.01],
        [-0.41 * sw, 0.41, 0.08],
        [-0.25 * sw, 0.24, 0.25],
        [-0.09, 0.225, 0.295],
      ],
      isRobePose ? 0.112 : 0.108,
      isRobePose ? 0.072 : 0.066,
      bronzeMat,
      { cuffFlare: isRobePose ? 0.008 : 0, upwardPatina: upPat }
    );
    const armL = addSculptedArm(
      body,
      [
        [0.22 * sw, 0.72, -0.02],
        [0.36 * sw, 0.65, 0.01],
        [0.41 * sw, 0.41, 0.08],
        [0.25 * sw, 0.21, 0.24],
        [0.09, 0.195, 0.275],
      ],
      isRobePose ? 0.112 : 0.108,
      isRobePose ? 0.072 : 0.066,
      bronzeMat,
      { cuffFlare: isRobePose ? 0.008 : 0, upwardPatina: upPat }
    );

    const leftHand = buildSculptedHand(1, 'relaxed_under', bronzeMat, 0.96);
    leftHand.position.copy(armL.endPt).add(new THREE.Vector3(-0.01, -0.005, 0.008));
    leftHand.rotation.set(0.30, -1.42, -0.22);
    body.add(leftHand);

    const rightHand = buildSculptedHand(-1, 'flat_rest', bronzeMat, 0.98);
    rightHand.position.copy(armR.endPt).add(new THREE.Vector3(0.01, 0.014, 0.014));
    rightHand.rotation.set(0.26, 1.32, 0.26);
    body.add(rightHand);

    if (cfg.attire === 'suit_coat_arm') {
      const coatDrapeGeo = createLoftedSurface(
        30,
        24,
        (u, v, theta, out) => {
          const y = 0.0 + v * 0.30;
          const topCap = v > 0.72 ? Math.cos(((v - 0.72) / 0.28) * Math.PI * 0.5) : 1.0;
          const spread = 1.0 + 0.30 * (1 - v);
          const diagFolds =
            (0.020 * Math.sin(theta * 5 + v * 6.5) + 0.009 * Math.sin(theta * 10 - v * 3.5)) * topCap;
          const rx = Math.max(0.004, (0.145 * spread + diagFolds) * topCap);
          const rz = Math.max(0.004, (0.118 * spread + diagFolds * 0.75) * topCap);
          out.x = 0.325 + (1 - v) * 0.055 + Math.sin(theta) * rx;
          out.y = y;
          out.z = 0.215 + Math.sin(v * Math.PI * 0.7) * 0.025 + Math.cos(theta) * rz;
          out.ao = clamp01(0.88 + diagFolds * 8.0 - (1 - v) * 0.10);
        },
        { closedU: true, capTopPole: true, upwardPatina: upPat }
      );
      body.add(makeSculptMesh(coatDrapeGeo, bronzeMat));
    }
  } else if (cfg.pose === 'speak_booklet') {
    const armR = addSculptedArm(
      body,
      [
        [-0.22 * sw, 0.70, 0.0],
        [-0.35 * sw, 0.62, 0.06],
        [-0.40 * sw, 0.44, 0.19],
        [-0.29 * sw, 0.58, 0.33],
        [-0.21, 0.70, 0.38],
      ],
      0.108,
      0.072,
      bronzeMat,
      { upwardPatina: upPat }
    );
    const handR = buildSculptedHand(-1, 'pinch_speak', bronzeMat, 0.98);
    handR.position.copy(armR.endPt).add(new THREE.Vector3(0.01, 0.01, 0.01));
    handR.rotation.set(-0.92, 0.42, 0.25);
    body.add(handR);

    const armL = addSculptedArm(
      body,
      [
        [0.22 * sw, 0.70, 0.0],
        [0.35 * sw, 0.62, 0.06],
        [0.39 * sw, 0.43, 0.18],
        [0.24, 0.35, 0.31],
        [0.14, 0.35, 0.35],
      ],
      0.108,
      0.070,
      bronzeMat,
      { upwardPatina: upPat }
    );
    const handL = buildSculptedHand(1, 'grip_hold', bronzeMat, 0.96);
    handL.position.copy(armL.endPt).add(new THREE.Vector3(-0.01, 0.0, 0.01));
    handL.rotation.set(0.18, -1.05, -0.35);
    body.add(handL);

    const rollGeo = createLoftedSurface(
      20,
      16,
      (u, v, theta, out) => {
        const y = 0.15 + v * 0.26;
        const cap = Math.sin(v * Math.PI * 0.90 + 0.10);
        const crease = 0.007 * Math.sin(theta * 5 + v * 4);
        const rx = Math.max(0.006, (0.044 + 0.010 * (1 - v) + crease) * cap);
        const rz = Math.max(0.006, (0.036 + 0.008 * (1 - v) + crease * 0.7) * cap);
        out.x = 0.105 + (1 - v) * 0.012 + Math.sin(theta) * rx;
        out.y = y;
        out.z = 0.365 + Math.cos(theta) * rz;
        out.ao = 0.88 + crease * 10;
      },
      { closedU: true, capBottomPole: true, capTopPole: true }
    );
    body.add(makeSculptMesh(rollGeo, trimMat));
  } else if (cfg.pose === 'hand_on_books') {
    const stackGroup = new THREE.Group();
    stackGroup.position.set(-0.34, 0.0, 0.27);
    const bookHeights = [0.050, 0.046, 0.052, 0.044];
    let curY = 0;
    bookHeights.forEach((bh, i) => {
      const bw = 0.27 - i * 0.008;
      const bd = 0.205 - i * 0.006;
      const bGrp = new THREE.Group();
      bGrp.position.set(i * 0.006, curY + bh * 0.5, -i * 0.004);
      bGrp.rotation.y = 0.20 - i * 0.075;

      const covTop = makeSculptMesh(new THREE.BoxGeometry(bw, 0.008, bd), bronzeMat, 0.98);
      covTop.position.y = bh * 0.5 - 0.004;
      const covBot = makeSculptMesh(new THREE.BoxGeometry(bw, 0.008, bd), bronzeMat, 0.88);
      covBot.position.y = -bh * 0.5 + 0.004;
      const pages = makeSculptMesh(new THREE.BoxGeometry(bw - 0.012, bh - 0.014, bd - 0.012), trimMat, 0.86);
      const spine = makeSculptMesh(
        new THREE.CylinderGeometry(bh * 0.5, bh * 0.5, bw, 10, 1, false, 0, Math.PI),
        bronzeMat,
        1.0
      );
      spine.rotation.z = Math.PI / 2;
      spine.position.z = bd * 0.5 - 0.004;
      bGrp.add(covTop, covBot, pages, spine);
      stackGroup.add(bGrp);
      curY += bh;
    });
    body.add(stackGroup);

    const armR = addSculptedArm(
      body,
      [
        [-0.22, 0.72, -0.02],
        [-0.36, 0.65, 0.01],
        [-0.43, 0.44, 0.10],
        [-0.38, 0.26, 0.22],
        [-0.32, 0.225, 0.25],
      ],
      0.108,
      0.065,
      bronzeMat,
      { upwardPatina: upPat }
    );
    const handR = buildSculptedHand(-1, 'flat_rest', bronzeMat, 0.98);
    handR.position.copy(armR.endPt).add(new THREE.Vector3(0.0, -0.008, 0.012));
    handR.rotation.set(0.08, 0.36, 0.04);
    body.add(handR);

    const armL = addSculptedArm(
      body,
      [
        [0.22, 0.72, -0.02],
        [0.36, 0.65, 0.01],
        [0.42, 0.43, 0.08],
        [0.37, 0.18, 0.19],
        [0.30, 0.072, 0.25],
      ],
      0.108,
      0.062,
      bronzeMat,
      { upwardPatina: upPat }
    );
    const handL = buildSculptedHand(1, 'relaxed_under', bronzeMat, 0.96);
    handL.position.copy(armL.endPt).add(new THREE.Vector3(-0.01, -0.014, 0.01));
    handL.rotation.set(0.30, -0.45, -0.10);
    body.add(handL);
  }

  const head = buildSculptedHead(cfg, bronzeMat, headBronzeMat, 1.16);
  head.position.set(0, 0.892, 0.008);
  if (cfg.headYaw) head.rotation.y = cfg.headYaw;
  body.add(head);

  return { figure: fig, height: 1.44 };
}

// ---------- 张謇全身坐像：实心连体岩座底盘、斧劈粗粝山石、完整西裤皮鞋、大衣摆自然垂落 ----------
function buildSeatedZhangJian(cfg, bronzeMat, trimMat) {
  const fig = new THREE.Group();
  const upPat = cfg.upwardPatina || 0.24;

  const rockMat = makeMat('bronze', cfg.bronzeTone, {
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.28,
    bumpScale: 0.014,
  });
  const plinthGeo = createLoftedSurface(
    42,
    14,
    (u, v, theta, out) => {
      const irreg = 1 + 0.05 * Math.sin(theta * 3 + 0.6) + 0.03 * Math.cos(theta * 5 - 0.4);
      let rFrac;
      let y;
      if (v <= 0.55) {
        const t = v / 0.55;
        rFrac = 1.0 - 0.06 * t;
        y = t * 0.088;
      } else {
        const t = (v - 0.55) / 0.45;
        rFrac = 0.94 * (1 - t);
        y = 0.088;
      }
      out.x = Math.sin(theta) * 0.72 * irreg * rFrac;
      out.y = y;
      out.z = 0.04 + Math.cos(theta) * 0.53 * irreg * rFrac;
      out.ao = clamp01(0.84 + 0.08 * smoothstep(0.0, 0.55, v));
    },
    { closedU: true, capTopPole: true, upwardPatina: 0.08 }
  );
  fig.add(makeSculptMesh(plinthGeo, rockMat));

  const rockGeo = createLoftedSurface(
    24,
    18,
    (u, v, theta, out) => {
      const phi = -Math.PI * 0.46 + v * Math.PI * 0.94;
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      const strata = 0.055 * Math.sign(Math.sin(sp * 9)) * Math.pow(Math.abs(Math.sin(sp * 9)), 0.65);
      const crag = 0.065 * Math.sin(theta * 4 + sp * 4) + 0.038 * Math.cos(theta * 6 - sp * 7) + strata;
      const flatTop = sp > 0.52 ? 0.52 + (sp - 0.52) * 0.28 : sp;
      const rx = Math.max(0.01, (0.58 + crag) * cp);
      const rz = Math.max(0.01, (0.48 + crag * 0.85) * cp);
      out.x = Math.sin(theta) * rx;
      out.y = 0.35 + flatTop * 0.35;
      out.z = -0.14 + Math.cos(theta) * rz;
      out.ao = clamp01(0.80 + crag * 1.8 + 0.12 * Math.max(0, sp));
    },
    { closedU: true, capTopPole: true, upwardPatina: upPat }
  );
  fig.add(makeSculptMesh(rockGeo, rockMat));

  for (const sx of [-1, 1]) {
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.16, 0.62, -0.08),
      new THREE.Vector3(sx * 0.215, 0.64, 0.18),
      new THREE.Vector3(sx * 0.245, 0.585, 0.385),
      new THREE.Vector3(sx * 0.255, 0.36, 0.425),
      new THREE.Vector3(sx * 0.255, 0.165, 0.43),
    ]);
    const legSegs = 28;
    const legFrames = legCurve.computeFrenetFrames(legSegs, false);
    const legGeo = createLoftedSurface(
      22,
      legSegs,
      (u, v, theta, out) => {
        const p = legCurve.getPointAt(v);
        const n = legFrames.normals[Math.round(v * legSegs)];
        const b = legFrames.binormals[Math.round(v * legSegs)];
        const baseR = 0.134 * (1 - 0.24 * v);
        const kneeCrease = 0.011 * gauss(v - 0.48, 0.10) * Math.sin(v * 48 + theta * 2);
        const anklePool = 0.012 * gauss(v - 0.90, 0.08) * Math.sin(v * 58);
        const r = Math.max(0.085, baseR + kneeCrease + anklePool);
        const c = Math.cos(theta);
        const s = Math.sin(theta);
        out.x = p.x + (n.x * c + b.x * s) * r;
        out.y = p.y + (n.y * c + b.y * s) * r;
        out.z = p.z + (n.z * c + b.z * s) * r;
        out.ao = clamp01(0.90 + (kneeCrease + anklePool) * 12 - smoothstep(0.90, 1.0, v) * 0.10);
      },
      { closedU: true, upwardPatina: upPat }
    );
    fig.add(makeSculptMesh(legGeo, bronzeMat));

    const shoeGrp = new THREE.Group();
    shoeGrp.position.set(sx * 0.255, 0.114, 0.425);
    shoeGrp.rotation.y = sx * 0.12;
    const upperGeo = createLoftedSurface(
      20,
      14,
      (u, v, theta, out) => {
        const z = -0.06 + v * 0.265;
        const w = 0.068 * Math.sin(v * Math.PI * 0.85 + 0.18) * (1 - 0.20 * v);
        const h = 0.086 * Math.pow(1 - v, 0.52) + 0.026;
        const st = Math.sin(theta);
        const ct = Math.cos(theta);
        out.x = st * w;
        out.y = ct > 0 ? ct * h : ct * 0.010;
        out.z = z;
        out.ao = clamp01(0.88 + 0.12 * Math.max(0, ct));
      },
      { closedU: true, capTopPole: true, poleAxis: 'z', upwardPatina: 0.06, flipWinding: true }
    );
    const sole = makeSculptMesh(new THREE.BoxGeometry(0.124, 0.024, 0.27), bronzeMat, 0.76);
    sole.position.set(0, -0.012, 0.070);
    shoeGrp.add(makeSculptMesh(upperGeo, bronzeMat), sole);
    fig.add(shoeGrp);
  }

  const torsoGeo = createLoftedSurface(
    52,
    32,
    (u, v, theta, out) => {
      const y = 0.56 + v * 0.81;
      const st = Math.sin(theta);
      const ct = Math.cos(theta);
      const at = Math.abs(theta);
      const superX = Math.sign(st) * Math.pow(Math.abs(st), 0.86);
      const superZ = Math.sign(ct) * Math.pow(Math.abs(ct), 0.88);
      let rx;
      let rz;
      if (v < 0.84) {
        rx = 0.365 - 0.022 * Math.sin((v / 0.84) * Math.PI) + 0.056 * smoothstep(0.52, 0.84, v);
        rz = 0.240 + 0.012 * Math.sin((v / 0.84) * Math.PI);
      } else {
        const t = (v - 0.84) / 0.16;
        rx = 0.420 * (1 - Math.pow(t, 1.5)) + 0.142 * Math.pow(t, 1.5);
        rz = 0.242 * (1 - Math.pow(t, 1.35)) + 0.132 * Math.pow(t, 1.35);
      }
      const leanZ = -0.065 + v * 0.055;
      const vHalfW = 0.08 + 0.36 * smoothstep(0.45, 0.90, v);
      const inV = smoothstep(vHalfW + 0.06, vHalfW - 0.06, at) * smoothstep(0.44, 0.56, v) * Math.max(0, ct);
      const fold = 0.008 * Math.sin(theta * 6 + v * 7) * smoothstep(0.08, 0.78, v);
      out.x = superX * (rx + fold);
      out.y = y;
      out.z = leanZ + superZ * (rz - 0.016 * inV + fold * 0.7);
      out.ao = clamp01(0.91 + fold * 8 - smoothstep(0.12, 0.0, v) * 0.10);
    },
    { closedU: true, upwardPatina: upPat }
  );
  fig.add(makeSculptMesh(torsoGeo, bronzeMat));

  const lapelHolder = new THREE.Group();
  lapelHolder.position.set(0, 0.48, -0.015);
  addSuitLapelsAndTie(lapelHolder, bronzeMat, trimMat, { yTop: 0.88, yBot: 0.40, zChest: 0.248, wide: 1.15, buttons: 0 });
  fig.add(lapelHolder);

  for (const sx of [-1, 1]) {
    const tailGeo = createLoftedSurface(
      18,
      20,
      (u, v, _, out) => {
        const ang = sx * (1.35 + u * 1.65);
        const flare = 1.0 + 0.30 * (1 - v);
        const fold = 0.018 * Math.sin(u * Math.PI * 4.0 + v * 1.5) * (1 - 0.45 * v);
        out.x = Math.sin(ang) * (0.38 * flare + fold);
        out.y = 0.22 + v * 0.46;
        out.z = -0.10 + Math.cos(ang) * (0.31 * flare + fold * 0.75);
        out.ao = clamp01(0.84 + fold * 7.0 - (1 - v) * 0.10);
      },
      { closedU: false, upwardPatina: upPat }
    );
    const tailMesh = makeSculptMesh(tailGeo, bronzeMat);
    tailMesh.material = makeMat('bronze', cfg.bronzeTone, { vertexColors: true, side: THREE.DoubleSide });
    fig.add(tailMesh);
  }

  const scrollMat = makeMat('bronze', 'weathered', {
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.64,
    metalness: 0.36,
  });
  const scrollGeo = createLoftedSurface(
    32,
    18,
    (u, v, _, out) => {
      const x = (u - 0.5) * 0.74;
      const z = 0.10 + v * 0.36;
      const kneeArch = 0.026 * (gauss(u - 0.22, 0.16) + gauss(u - 0.78, 0.16)) - 0.016 * gauss(u - 0.5, 0.18);
      const frontDrape = -0.070 * Math.pow(smoothstep(0.62, 1.0, v), 1.8);
      const edgeCurl = 0.018 * Math.pow(smoothstep(0.84, 1.0, Math.abs(u - 0.5) * 2), 1.5);
      out.x = x;
      out.y = 0.785 - v * 0.056 + kneeArch + frontDrape + edgeCurl;
      out.z = z;
      out.ao = clamp01(0.98 + kneeArch * 3.5 + frontDrape * 1.2);
    },
    { closedU: false, upwardPatina: 0.18 }
  );
  fig.add(makeSculptMesh(scrollGeo, scrollMat));

  for (const sx of [-1, 1]) {
    const rollCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.375, 0.80, 0.11),
      new THREE.Vector3(sx * 0.382, 0.77, 0.30),
      new THREE.Vector3(sx * 0.385, 0.67, 0.45),
    ]);
    fig.add(makeSculptMesh(new THREE.TubeGeometry(rollCurve, 14, 0.024, 10, false), scrollMat, 0.96));
  }

  for (const sx of [-1, 1]) {
    const arm = addSculptedArm(
      fig,
      [
        [sx * 0.22, 1.20, -0.03],
        [sx * 0.35, 1.13, 0.0],
        [sx * 0.40, 0.93, 0.08],
        [sx * 0.34, 0.82, 0.22],
        [sx * 0.26, 0.805, 0.27],
      ],
      0.106,
      0.064,
      bronzeMat,
      { upwardPatina: upPat }
    );
    const hand = buildSculptedHand(sx, 'flat_rest', bronzeMat, 0.96);
    hand.position.copy(arm.endPt).add(new THREE.Vector3(-sx * 0.01, -0.008, 0.01));
    hand.rotation.set(0.24, -sx * 0.42, -sx * 0.08);
    fig.add(hand);
  }

  const head = buildSculptedHead(cfg, bronzeMat, null, 1.02);
  head.position.set(0, 1.362, 0.0);
  fig.add(head);

  return { figure: fig, height: 1.88 };
}

// ---------- 孔子全身立像：7.6头身巍峨修长圣贤比例、清晰外露双履、迎风翻卷广袖儒袍与指道施教 ----------
function buildStandingConfucius(cfg, bronzeMat, trimMat) {
  const fig = new THREE.Group();
  const upPat = 0.14;

  const subBase = makeSculptMesh(new THREE.BoxGeometry(1.28, 0.05, 1.14), bronzeMat, 0.88);
  subBase.position.y = 0.025;
  const subPlinth = makeSculptMesh(new THREE.BoxGeometry(1.22, 0.13, 1.08), bronzeMat, 0.94);
  subPlinth.position.y = 0.115;
  const subCap = makeSculptMesh(new THREE.BoxGeometry(1.25, 0.025, 1.11), bronzeMat, 1.0);
  subCap.position.y = 0.19;
  fig.add(subBase, subPlinth, subCap);

  const subTex = getStatuePlaqueTexture({ title: '萬 世 師 表', style: 'bronze_sub' });
  const subFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.06, 0.125),
    new THREE.MeshStandardMaterial({
      map: subTex,
      roughness: 0.42,
      metalness: 0.35,
      emissive: '#2c2214',
      emissiveIntensity: 0.14,
    })
  );
  subFace.name = 'confucius_sub_plaque';
  subFace.position.set(0, 0.115, 0.545);
  fig.add(subFace);

  // 清晰稳踏于铜座顶面的双脚与古典翘头儒履（袍底前缘拱起，双履鞋头与踝部清晰可见）
  for (const sx of [-1, 1]) {
    const footGrp = new THREE.Group();
    footGrp.position.set(sx * 0.155, 0.205, 0.14);
    footGrp.rotation.y = sx * 0.16;

    const ankle = makeSculptMesh(new THREE.CylinderGeometry(0.058, 0.062, 0.22, 12), bronzeMat, 0.78);
    ankle.position.set(0, 0.12, 0.03);
    footGrp.add(ankle);

    const shoeGeo = createLoftedSurface(
      20,
      16,
      (u, v, theta, out) => {
        const z = -0.04 + v * 0.32;
        const w = 0.072 * Math.sin(v * Math.PI * 0.84 + 0.16) * (1 - 0.16 * v);
        const h = 0.076 * Math.pow(1 - v, 0.55) + 0.026;
        const tipLift = 0.042 * Math.pow(smoothstep(0.62, 1.0, v), 1.65);
        const st = Math.sin(theta);
        const ct = Math.cos(theta);
        out.x = st * w;
        out.y = (ct > 0 ? ct * h : 0) + tipLift;
        out.z = z;
        out.ao = clamp01(0.88 + 0.12 * Math.max(0, ct));
      },
      { closedU: true, capTopPole: true, poleAxis: 'z', upwardPatina: 0.06, flipWinding: true }
    );
    const sole = makeSculptMesh(new THREE.BoxGeometry(0.132, 0.024, 0.29), bronzeMat, 0.76);
    sole.position.set(0, 0.012, 0.105);
    footGrp.add(makeSculptMesh(shoeGeo, bronzeMat), sole);
    fig.add(footGrp);
  }

  // 7.6 头身巍峨修长迎风广袖儒袍（y = 0.205..2.46，修身挺拔、下摆向图右 +X 迎风扬展，前缘微拱露双履）
  const robeGeo = createLoftedSurface(
    64,
    56,
    (u, v, theta, out) => {
      const st = Math.sin(theta);
      const ct = Math.cos(theta);

      const frontFootArch = 0.095 * smoothstep(0.35, 0.92, ct) * smoothstep(0.12, 0.0, v);
      const y = 0.205 + v * 2.255 + frontFootArch;

      let rx;
      let rz;
      if (v < 0.68) {
        const t = v / 0.68;
        rx = 0.44 * (1 - t) + 0.305 * t + 0.05 * Math.pow(1 - t, 2.2);
        rz = 0.32 * (1 - t) + 0.245 * t + 0.03 * Math.pow(1 - t, 2.2);
      } else if (v < 0.90) {
        const t = (v - 0.68) / 0.22;
        rx = 0.305 + 0.072 * Math.sin(t * Math.PI * 0.80);
        rz = 0.245 + 0.016 * Math.sin(t * Math.PI);
      } else {
        const t = (v - 0.90) / 0.10;
        rx = 0.375 * (1 - Math.pow(t, 1.45)) + 0.128 * Math.pow(t, 1.45);
        rz = 0.250 * (1 - Math.pow(t, 1.30)) + 0.122 * Math.pow(t, 1.30);
      }

      const frontPullIn = -0.055 * smoothstep(0.45, 0.95, ct) * smoothstep(0.16, 0.0, v);
      const windZone = smoothstep(0.68, 0.0, v);
      const rightSideMask = smoothstep(-0.1, 0.85, st);
      const windSweepX = 0.26 * Math.pow(windZone, 1.55) * rightSideMask;
      const windSweepZ = -0.05 * Math.pow(windZone, 1.5) * rightSideMask;
      const hemWaveY = 0.026 * Math.sin(theta * 5 + 0.8) * smoothstep(0.12, 0.0, v);

      const foldMask = smoothstep(0.88, 0.60, v);
      const primaryPleats =
        0.032 * Math.sin(theta * 9 + v * 2.2) +
        0.019 * Math.sin(theta * 15 - v * 3.1) +
        0.010 * Math.cos(theta * 21 + v * 1.4);
      const chestFolds = 0.010 * Math.sin(v * 28 + theta * 2.5) * smoothstep(0.58, 0.84, v) * smoothstep(0.95, 0.86, v);
      const disp = primaryPleats * foldMask * (0.55 + 0.65 * (1 - v)) + chestFolds;

      out.x = st * (rx + disp) + windSweepX;
      out.y = y + hemWaveY;
      out.z = ct * (rz + frontPullIn + disp * 0.82) + windSweepZ;
      out.ao = clamp01(0.90 + disp * 5.0 - smoothstep(0.10, 0.0, v) * 0.10);
    },
    { closedU: true, upwardPatina: upPat }
  );
  fig.add(makeSculptMesh(robeGeo, bronzeMat));

  for (const [sx, layer] of [
    [-1, 0],
    [1, 1],
  ]) {
    const collarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.120, 2.43, 0.055),
      new THREE.Vector3(sx * 0.132, 2.28, 0.220),
      new THREE.Vector3(sx * 0.050, 2.04, 0.272 + layer * 0.008),
      new THREE.Vector3(-sx * 0.065, 1.82, 0.264 + layer * 0.006),
    ]);
    const bandGeo = createLoftedSurface(
      14,
      20,
      (u, v, theta, out) => {
        const p = collarCurve.getPointAt(v);
        out.x = p.x + Math.sin(theta) * 0.036;
        out.y = p.y;
        out.z = p.z + Math.cos(theta) * 0.017;
        out.ao = 0.92 + 0.10 * Math.max(0, Math.cos(theta));
      },
      { closedU: true, upwardPatina: upPat, flipWinding: true }
    );
    fig.add(makeSculptMesh(bandGeo, trimMat));
  }

  const sashGeo = new THREE.TorusGeometry(0.298, 0.030, 10, 32);
  sashGeo.rotateX(Math.PI / 2);
  sashGeo.scale(1.06, 1.0, 0.85);
  const sash = makeSculptMesh(sashGeo, trimMat, 0.95);
  sash.position.y = 1.76;
  fig.add(sash);

  const waistKnot = makeSculptMesh(new THREE.SphereGeometry(0.044, 12, 10), trimMat, 1.02);
  waistKnot.scale.set(1.25, 0.85, 0.72);
  waistKnot.position.set(0.0, 1.75, 0.272);
  fig.add(waistKnot);

  const apronGeo = createLoftedSurface(
    18,
    26,
    (u, v, _, out) => {
      const y = 0.54 + v * 1.20;
      const w = 0.082 + (1 - v) * 0.038;
      const border = Math.abs(u - 0.5) > 0.38 ? 0.010 : 0;
      const wave = 0.009 * Math.sin(v * Math.PI * 4.0);
      const driftX = (1 - v) * (1 - v) * 0.055;
      out.x = (u - 0.5) * 2 * w + driftX;
      out.y = y;
      out.z = 0.276 + (1 - v) * 0.068 + wave + border;
      out.ao = clamp01(0.92 + border * 10 + wave * 6);
    },
    { closedU: false, upwardPatina: upPat }
  );
  const apronMesh = makeSculptMesh(apronGeo, trimMat);
  apronMesh.material = makeMat('bronze', cfg.bronzeTone, { vertexColors: true, side: THREE.DoubleSide });
  fig.add(apronMesh);

  for (const sx of [-1, 1]) {
    const cordCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.024, 1.74, 0.285),
      new THREE.Vector3(sx * 0.050 + 0.02, 1.28, 0.315),
      new THREE.Vector3(sx * 0.065 + 0.05, 0.82, 0.340),
    ]);
    fig.add(makeSculptMesh(new THREE.TubeGeometry(cordCurve, 16, 0.012, 8, false), trimMat, 0.98));
  }

  const armR = addSculptedArm(
    fig,
    [
      [-0.20, 2.24, -0.02],
      [-0.34, 2.14, 0.02],
      [-0.40, 1.84, 0.14],
      [-0.30, 2.04, 0.31],
      [-0.24, 2.26, 0.38],
    ],
    0.106,
    0.060,
    bronzeMat,
    { foldAmp: 0.010, upwardPatina: upPat }
  );

  const sleeveRGeo = createLoftedSurface(
    24,
    26,
    (u, v, _, out) => {
      const armZ = 0.05 + u * 0.31;
      const topY = 1.88 + u * 0.34;
      const drop = (0.64 - 0.12 * Math.abs(u - 0.48)) * Math.sin(u * Math.PI * 0.88 + 0.12);
      const y = topY - (1 - v) * drop;
      const folds = 0.020 * Math.sin(u * Math.PI * 4.5 + v * 1.6) * (1 - 0.55 * v);
      out.x = -0.345 + u * 0.07 + folds;
      out.y = y;
      out.z = armZ;
      out.ao = clamp01(0.86 + folds * 7.0 - (1 - v) * 0.10);
    },
    { closedU: false, upwardPatina: upPat }
  );
  const sleeveRMesh = makeSculptMesh(sleeveRGeo, bronzeMat);
  sleeveRMesh.material = makeMat('bronze', cfg.bronzeTone, { vertexColors: true, side: THREE.DoubleSide });
  fig.add(sleeveRMesh);

  const handR = buildSculptedHand(-1, 'point_up', bronzeMat, 0.88);
  handR.position.copy(armR.endPt).add(new THREE.Vector3(0.0, 0.010, 0.004));
  handR.rotation.set(-Math.PI * 0.48, 0.32, -0.10);
  fig.add(handR);

  const armL = addSculptedArm(
    fig,
    [
      [0.20, 2.24, -0.02],
      [0.34, 2.14, 0.02],
      [0.40, 1.82, 0.12],
      [0.28, 1.79, 0.28],
      [0.19, 1.83, 0.35],
    ],
    0.106,
    0.062,
    bronzeMat,
    { foldAmp: 0.010, upwardPatina: upPat }
  );

  const sleeveLGeo = createLoftedSurface(
    24,
    26,
    (u, v, _, out) => {
      const armZ = 0.04 + u * 0.29;
      const topY = 1.85 - 0.04 * Math.sin(u * Math.PI);
      const drop = (0.64 - 0.10 * Math.abs(u - 0.5)) * Math.sin(u * Math.PI * 0.88 + 0.12);
      const y = topY - (1 - v) * drop;
      const folds = 0.020 * Math.sin(u * Math.PI * 4.5 - v * 1.4) * (1 - 0.55 * v);
      const windDrift = (1 - v) * 0.075;
      out.x = 0.375 - u * 0.12 + windDrift + folds;
      out.y = y;
      out.z = armZ;
      out.ao = clamp01(0.86 + folds * 7.0 - (1 - v) * 0.10);
    },
    { closedU: false, upwardPatina: upPat }
  );
  const sleeveLMesh = makeSculptMesh(sleeveLGeo, bronzeMat);
  sleeveLMesh.material = makeMat('bronze', cfg.bronzeTone, { vertexColors: true, side: THREE.DoubleSide });
  fig.add(sleeveLMesh);

  const handL = buildSculptedHand(1, 'flat_rest', bronzeMat, 0.86);
  handL.position.copy(armL.endPt).add(new THREE.Vector3(-0.01, -0.008, 0.01));
  handL.rotation.set(0.14, -1.18, -0.10);
  fig.add(handL);

  const openBookGeo = createLoftedSurface(
    20,
    12,
    (u, v, _, out) => {
      const x = 0.13 + (u - 0.5) * 0.26;
      const z = 0.34 + v * 0.13;
      const arch = 0.014 * Math.sin(u * Math.PI * 2);
      out.x = x;
      out.y = 1.86 + arch * 0.6 + v * 0.022;
      out.z = z;
      out.ao = 0.94 + arch * 4;
    },
    { closedU: false, upwardPatina: upPat }
  );
  const openBook = makeSculptMesh(openBookGeo, trimMat);
  openBook.material = makeMat('bronze', cfg.bronzeTone, { vertexColors: true, side: THREE.DoubleSide });
  fig.add(openBook);

  const scrollRodGeo = createLoftedSurface(
    24,
    18,
    (u, v, theta, out) => {
      const slips = 0.0032 * Math.sin(theta * 20);
      const r = 0.036 + slips;
      out.x = Math.sin(theta) * r;
      out.y = (v - 0.5) * 0.34;
      out.z = Math.cos(theta) * r;
      out.ao = 0.88 + 0.12 * (0.5 + 0.5 * Math.sin(theta * 20));
    },
    { closedU: true, capBottomPole: true, capTopPole: true }
  );
  const scrollRod = makeSculptMesh(scrollRodGeo, trimMat);
  scrollRod.position.set(0.22, 2.02, 0.35);
  scrollRod.rotation.set(0.10, 0, 0.16);
  fig.add(scrollRod);

  const head = buildSculptedHead(cfg, bronzeMat, null, 0.96);
  head.position.set(0, 2.455, 0.010);
  fig.add(head);

  return { figure: fig, height: 2.98 };
}

// 统一花岗岩底座 + 金字碑面 + 附属园景（冯焕文石栏台 / 任中敏半塘石碑 / 沿阶麦冬草丛）
function buildGranitePedestal(cfg, stoneMat, trimStoneMat) {
  const pedGroup = new THREE.Group();
  const [pw, ph, pd] = cfg.plinthSize;
  let topY = 0;

  // 冯焕文独有的浅灰石栏平台 + 前方两级踏步
  if (cfg.hasRailedTerrace) {
    const grayMat = makeMat('granite', 'gray', { roughness: 0.72 });
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.32, 5.2), grayMat);
    terrace.position.y = 0.16;
    terrace.receiveShadow = true;
    pedGroup.add(terrace);
    const stepFront = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.16, 0.5), grayMat);
    stepFront.position.set(0, 0.08, 2.85);
    pedGroup.add(stepFront);
    const posts = [
      [-2.4, -2.4], [0, -2.4], [2.4, -2.4],
      [-2.4, 0], [2.4, 0],
      [-2.4, 2.4], [-0.95, 2.4], [0.95, 2.4], [2.4, 2.4],
    ];
    for (const [px, pz] of posts) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.22), grayMat);
      post.position.set(px, 0.62, pz);
      post.castShadow = true;
      pedGroup.add(post);
    }
    const rails = [
      [4.8, 0, -2.4, 0],
      [4.8, -2.4, 0, Math.PI / 2],
      [4.8, 2.4, 0, Math.PI / 2],
      [1.45, -1.68, 2.4, 0],
      [1.45, 1.68, 2.4, 0],
    ];
    for (const [len, rx, rz, ry] of rails) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.14), grayMat);
      rail.position.set(rx, 0.78, rz);
      rail.rotation.y = ry;
      pedGroup.add(rail);
    }
    topY = 0.32;
  }

  // 底层铺装垫台或一阶宽台基
  if (cfg.tiers >= 2) {
    if (cfg.graniteTone === 'black') {
      const padMat = new THREE.MeshStandardMaterial({
        map: getStoneTilePadTexture(),
        roughness: 0.78,
        metalness: 0.04,
      });
      const pad = new THREE.Mesh(new THREE.BoxGeometry(pw + 2.1, 0.10, pd + 2.1), padMat);
      pad.position.y = topY + 0.05;
      pad.receiveShadow = true;
      pedGroup.add(pad);

      // 实景前方弧形排列的深灰圆形步石
      const stepStoneMat = makeMat('granite', 'black', { roughness: 0.85 });
      for (let i = 0; i < 6; i += 1) {
        const sx = -1.75 + i * 0.72;
        const sz = pd * 0.5 + 1.45 + Math.sin(i * 0.52) * 0.28;
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.07, 14), stepStoneMat);
        st.position.set(sx, topY + 0.035, sz);
        st.receiveShadow = true;
        pedGroup.add(st);
      }
      topY += 0.10;
    }
    const step = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.56, 0.24, pd + 0.56), trimStoneMat);
    step.position.y = topY + 0.12;
    step.receiveShadow = true;
    step.castShadow = true;
    pedGroup.add(step);
    const stepBevel = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.24, 0.05, pd + 0.24), trimStoneMat);
    stepBevel.position.y = topY + 0.265;
    stepBevel.receiveShadow = true;
    pedGroup.add(stepBevel);
    topY += 0.29;
  }

  // 主碑座
  const block = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), stoneMat);
  block.position.y = topY + ph / 2;
  block.castShadow = true;
  block.receiveShadow = true;
  pedGroup.add(block);

  // 正面铭文板（微弱柔光防暮色下辨识度骤降）
  const plaqueTex = getStatuePlaqueTexture(cfg.plaque);
  const plaquePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(pw * 0.90, ph * 0.86),
    new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.36,
      metalness: 0.08,
      emissive: '#2b2214',
      emissiveIntensity: 0.14,
    })
  );
  plaquePlane.position.set(0, topY + ph / 2, pd / 2 + 0.012);
  pedGroup.add(plaquePlane);

  // 背面铭文板（如孔子像《孔圣颂》）
  if (cfg.backPlaque) {
    const backTex = getStatuePlaqueTexture(cfg.backPlaque);
    const backPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(pw * 0.88, ph * 0.84),
      new THREE.MeshStandardMaterial({
        map: backTex,
        roughness: 0.36,
        metalness: 0.08,
        emissive: '#4a3820',
        emissiveIntensity: 0.30,
      })
    );
    backPlane.rotation.y = Math.PI;
    backPlane.position.set(0, topY + ph / 2, -(pd / 2 + 0.012));
    pedGroup.add(backPlane);
  }
  topY += ph;

  // 顶檐处理：张謇还原实景双层收进花岗岩承台，孔子平齐承接铜座，其余为精磨挑檐
  if (!cfg.noCap) {
    if (cfg.tiers >= 3) {
      const cap1 = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.88, 0.16, pd * 0.88), trimStoneMat);
      cap1.position.y = topY + 0.08;
      cap1.castShadow = true;
      cap1.receiveShadow = true;
      const cap2 = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.76, 0.14, pd * 0.76), stoneMat);
      cap2.position.y = topY + 0.23;
      cap2.castShadow = true;
      cap2.receiveShadow = true;
      pedGroup.add(cap1, cap2);
      topY += 0.30;
    } else {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.08, 0.08, pd + 0.08), trimStoneMat);
      cap.position.y = topY + 0.04;
      cap.castShadow = true;
      cap.receiveShadow = true;
      pedGroup.add(cap);
      topY += 0.08;
    }
  }

  // 孙蔚民 / 方定一底座四周低矮葱郁麦冬草丛
  if (cfg.hasMondoBorder) {
    const grassMat = new THREE.MeshStandardMaterial({ color: '#4d7f3e', roughness: 0.92 });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(pw * 0.88, pw * 0.96, 0.06, 12), grassMat);
    ring.scale.set(1.0, 1, (pd / pw) * 0.96);
    ring.position.y = 0.03;
    pedGroup.add(ring);
  }

  // 任中敏右侧伴生灰岩自然石碑《半塘》（自然不规则尖峰岩石造型 + 平切正面嵌红字）
  if (cfg.hasBantangStele) {
    const steleGeo = new THREE.CylinderGeometry(0.36, 0.56, 2.38, 12, 6);
    steleGeo.scale(0.95, 1, 0.46);
    const posAttr = steleGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i += 1) {
      let x = posAttr.getX(i);
      let y = posAttr.getY(i);
      let z = posAttr.getZ(i);
      if (y > 0.35) {
        const slope = (y - 0.35) * (x < 0 ? 0.28 : -0.22);
        y += slope;
      }
      const rough = Math.sin(x * 6.5 + y * 3.1) * 0.045 + Math.cos(y * 5.2 - x * 4.4) * 0.035;
      if (z > 0.14 && Math.abs(x) < 0.36 && Math.abs(y) < 0.92) {
        z = 0.215;
      } else {
        x += rough * (x >= 0 ? 1.1 : -1.1);
        z += rough * 0.65;
      }
      posAttr.setXYZ(i, x, y, z);
    }
    steleGeo.computeVertexNormals();
    const stele = new THREE.Mesh(steleGeo, makeMat('granite', 'gray', { roughness: 0.88 }));
    stele.position.set(pw * 0.95 + 0.85, 1.15, -0.25);
    stele.rotation.y = -0.18;
    stele.castShadow = true;
    const steleTex = getStatuePlaqueTexture({ title: '半塘', vertical: true, style: 'stele_gray' });
    const steleFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 1.75),
      new THREE.MeshStandardMaterial({ map: steleTex, roughness: 0.82 })
    );
    steleFace.position.set(0, 0.08, 0.228);
    stele.add(steleFace);
    pedGroup.add(stele);
  }

  return { pedGroup, topY };
}

// Batch 8 Part B 人物铜像 GLB 映射（模型原点 = 基座顶面 topY 局部坐标）
const STATUE_FIGURE_GLB_KEYS = {
  孙蔚民先生雕像: 'statue_sun_weimin',
  任中敏先生塑像: 'statue_ren_zhongmin',
  成克坚雕像: 'statue_cheng_kejian',
  张謇雕塑: 'statue_zhang_jian',
  冯焕文雕像: 'statue_feng_huanwen',
  方定一雕像: 'statue_fang_dingyi',
  孔子铜像: 'statue_confucius',
};

export function buildStatueMesh(item) {
  const cfg = STATUE_PROFILES[item.名称];
  const stGroup = new THREE.Group();
  const [sx, sz] = item.位置;
  stGroup.position.set(sx, 0.1, sz);

  if (!cfg) {
    // 兜底规范胸像
    const bronzeMat = makeMat('bronze', 'dark', { vertexColors: true });
    const stoneMat = makeMat('granite', 'red');
    const trimMat = makeMat('bronze', 'warm', { vertexColors: true, roughness: 0.50, metalness: 0.68 });
    const fallbackCfg = {
      ...STATUE_PROFILES.孙蔚民先生雕像,
      verdigrisCollar: false,
      plaque: { title: item.名称, style: 'granite_red' },
    };
    const { pedGroup, topY } = buildGranitePedestal(fallbackCfg, stoneMat, stoneMat);
    const { figure } = buildBustFigure(fallbackCfg, bronzeMat, trimMat, null);
    figure.position.y = topY;
    stGroup.add(pedGroup, figure);
    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, topY + 1.6, 2.2),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    proxy.position.y = (topY + 1.6) * 0.5;
    stGroup.add(proxy);
    return { group: stGroup, pickMesh: proxy, topY: topY + 2.0, frontYaw: 0 };
  }

  stGroup.rotation.y = cfg.yaw || 0;
  const sc = cfg.scale || 1.15;
  stGroup.scale.setScalar(sc);

  const bronzeMat = makeMat('bronze', cfg.bronzeTone || 'dark', {
    vertexColors: true,
    roughness: cfg.bronzeTone === 'weathered' || cfg.bronzeTone === 'olive' ? 0.58 : 0.50,
    metalness: cfg.bronzeTone === 'weathered' ? 0.40 : 0.48,
  });
  const headBronzeMat = cfg.headBronzeTone
    ? makeMat('bronze', cfg.headBronzeTone, { vertexColors: true, roughness: 0.48, metalness: 0.46 })
    : null;
  const trimMat = makeMat('bronze', cfg.bronzeTone || 'dark', {
    vertexColors: true,
    roughness: 0.46,
    metalness: 0.52,
    envMapIntensity: 1.12,
  });
  const stoneMat = makeMat('granite', cfg.graniteTone || 'red', { roughness: 0.30 });
  const trimStoneMat = makeMat('granite', cfg.graniteTone === 'black' ? 'taupe' : 'red', { roughness: 0.38 });

  const { pedGroup, topY } = buildGranitePedestal(cfg, stoneMat, trimStoneMat);
  stGroup.add(pedGroup);

  let built;
  if (cfg.form === 'seated') built = buildSeatedZhangJian(cfg, bronzeMat, trimMat);
  else if (cfg.form === 'standing') built = buildStandingConfucius(cfg, bronzeMat, trimMat);
  else built = buildBustFigure(cfg, bronzeMat, trimMat, headBronzeMat);

  built.figure.position.y = topY;
  stGroup.add(built.figure);

  const figureKey = STATUE_FIGURE_GLB_KEYS[item.名称];
  if (figureKey) {
    const keepChildren = [];
    const subFace = built.figure.getObjectByName('confucius_sub_plaque');
    if (subFace) keepChildren.push(subFace);
    attachBlenderFigureOnPedestal(stGroup, figureKey, topY, { proceduralFig: built.figure, keepChildren });
  }

  const totalLocalH = topY + built.height;
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, totalLocalH, 2.4),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitProxy.position.y = totalLocalH * 0.5;
  stGroup.add(hitProxy);

  return { group: stGroup, pickMesh: hitProxy, topY: totalLocalH * sc + 0.6, frontYaw: cfg.yaw || 0 };
}

// 荷花池图书馆前《四足方鼎》：低平黑金石台 + 4条兽面柱足 + 矩形饕餮方腹 + 双立耳
export function buildCauldronMesh(item) {
  const [cx, cz] = item.位置;
  const cGroup = new THREE.Group();
  cGroup.position.set(cx, 0.1, cz);
  const procBody = new THREE.Group();

  const blackGranite = makeMat('granite', 'black', { roughness: 0.28 });
  const bronzeMat = makeMat('bronze', 'olive', { roughness: 0.42, metalness: 0.26 });
  const flangeMat = new THREE.MeshStandardMaterial({
    color: '#7e6c4c',
    roughness: 0.38,
    metalness: 0.32,
    emissive: '#2c2518',
    emissiveIntensity: 0.14,
  });
  const reliefMat = new THREE.MeshStandardMaterial({
    map: getBronzeReliefTexture(),
    roughness: 0.46,
    metalness: 0.26,
    emissive: '#28231a',
    emissiveIntensity: 0.14,
  });

  // 低矮倒角抛光黑金石台座
  const slab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.24, 2.55), blackGranite);
  slab.position.y = 0.12;
  slab.receiveShadow = true;
  slab.castShadow = true;
  procBody.add(slab);

  // 台面中央铭文铜牌
  const centerPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.55), flangeMat);
  centerPlaque.position.set(0, 0.26, 0);
  procBody.add(centerPlaque);

  // 4 条圆柱形带箍兽面纹铜足
  const legPos = [
    [-0.96, -0.62],
    [0.96, -0.62],
    [-0.96, 0.62],
    [0.96, 0.62],
  ];
  for (const [lx, lz] of legPos) {
    const footPad = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.10, 14), bronzeMat);
    footPad.position.set(lx, 0.29, lz);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.92, 14), bronzeMat);
    shaft.position.set(lx, 0.78, lz);
    shaft.castShadow = true;
    const kneeMask = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.21, 0.34, 10), flangeMat);
    kneeMask.position.set(lx, 1.30, lz);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.025, 6, 14), flangeMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(lx, 0.80, lz);
    procBody.add(footPad, shaft, kneeMask, band);
  }

  // 方鼎腹部（上宽下微收梯形方槽）+ 四面饕餮浮雕壁板
  const belly = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.18, 1.62), bronzeMat);
  belly.position.y = 2.02;
  belly.castShadow = true;
  procBody.add(belly);

  for (const sz of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.02, 0.96), reliefMat);
    panel.position.set(0, 2.02, sz * 0.816);
    if (sz < 0) panel.rotation.y = Math.PI;
    procBody.add(panel);
  }
  for (const sx of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.96), reliefMat);
    panel.position.set(sx * 1.182, 2.02, 0);
    panel.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    procBody.add(panel);
  }

  // 四角与四面正中扉棱（凸起铜脊）
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cornerFlange = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.24, 0.12), flangeMat);
      cornerFlange.position.set(sx * 1.18, 2.02, sz * 0.81);
      procBody.add(cornerFlange);
    }
    const midFlangeX = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.20, 0.08), flangeMat);
    midFlangeX.position.set(sx * 1.20, 2.02, 0);
    procBody.add(midFlangeX);
  }
  for (const sz of [-1, 1]) {
    const midFlangeZ = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.20, 0.08), flangeMat);
    midFlangeZ.position.set(0, 2.02, sz * 0.83);
    procBody.add(midFlangeZ);
  }

  // 外折方口沿 + 内膛阴影底
  const lip = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.14, 1.94), bronzeMat);
  lip.position.y = 2.66;
  lip.castShadow = true;
  const innerHole = new THREE.Mesh(
    new THREE.PlaneGeometry(2.15, 1.42),
    new THREE.MeshStandardMaterial({ color: '#1a1714', roughness: 0.9 })
  );
  innerHole.rotation.x = -Math.PI / 2;
  innerHole.position.y = 2.735;
  procBody.add(lip, innerHole);

  // 左右两侧直立双耳（立耳 U 形拱环）
  for (const sx of [-1, 1]) {
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 1.18, 2.70, -0.34),
      new THREE.Vector3(sx * 1.18, 3.35, -0.34),
      new THREE.Vector3(sx * 1.18, 3.55, 0),
      new THREE.Vector3(sx * 1.18, 3.35, 0.34),
      new THREE.Vector3(sx * 1.18, 2.70, 0.34),
    ]);
    const ear = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 16, 0.095, 8, false), flangeMat);
    ear.castShadow = true;
    procBody.add(ear);
  }

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 3.6, 2.55),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitProxy.position.y = 1.8;
  cGroup.add(hitProxy);
  attachBlenderStatueOrKeepProcedural(cGroup, procBody, 'cauldron', (glbRoot) => {
    // 校准 Blender 线性 Base Color 带来的偏亮灰：还原暗青铜鼎身与暖古铜扉棱（metalness 保持 <=0.28）
    tintGlbMaterials(glbRoot, (m) => {
      m.metalness = Math.min(0.26, m.metalness ?? 0.26);
      if (m.name === 'shared_bronze') {
        if (m.color) m.color.set('#b29674');
      } else if (m.name === 'bronze_flange') {
        if (m.color) m.color.set('#6e5638');
      } else if (m.name === 'dark_granite_polished') {
        if (m.color) m.color.set('#2e3034');
      }
    });
  });

  return { group: cGroup, pickMesh: hitProxy, topY: 4.4, frontYaw: 0 };
}

// 荷花池东门《扬大校训石》：双层同心圆形石缘草坪 + 浅水喷泉环 + 宽厚天然黄褐景石与金色《立自苦堅》横刻（对照 2024 DY1080/BV1ws）
export function buildMottoStoneMesh(item) {
  const [mx, mz] = item.位置;
  const mGroup = new THREE.Group();
  mGroup.position.set(mx, 0.08, mz);
  mGroup.rotation.y = 1.48; // 正对东门中轴（-96°）

  // 外圈圆形浅灰石缘 + 草坪与红叶石楠红绿矮灌木带
  const outerCurbMat = makeMat('granite', 'gray', { roughness: 0.78 });
  const outerCurb = new THREE.Mesh(new THREE.TorusGeometry(4.85, 0.20, 8, 36), outerCurbMat);
  outerCurb.rotation.x = Math.PI / 2;
  outerCurb.position.y = 0.14;
  outerCurb.castShadow = true;
  const outerLawn = new THREE.Mesh(
    new THREE.CylinderGeometry(4.78, 4.86, 0.18, 32),
    applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#4d8240', roughness: 0.94 }), { minUp: 0.38, maxUp: 0.78, strength: 0.90 })
  );
  outerLawn.position.y = 0.05;
  outerLawn.receiveShadow = true;
  mGroup.add(outerCurb, outerLawn);

  // 红叶石楠/绿篱环形点缀（接入冬季积雪，收低朝上法线阈值以完整覆霜）
  const redShrubMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#7d2f34', roughness: 0.90 }), { minUp: 0.06, maxUp: 0.45, strength: 0.96 });
  const greenShrubMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#3b6d38', roughness: 0.90 }), { minUp: 0.06, maxUp: 0.45, strength: 0.96 });
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), i % 3 === 0 ? redShrubMat : greenShrubMat);
    bush.scale.set(1.25, 0.62, 1.05);
    bush.position.set(Math.cos(a) * 3.95, 0.34, Math.sin(a) * 3.95);
    mGroup.add(bush);
  }

  // 内圈浅灰石台环 + 2024 浅水喷泉环面
  const innerCurb = new THREE.Mesh(new THREE.TorusGeometry(2.95, 0.16, 8, 32), outerCurbMat);
  innerCurb.rotation.x = Math.PI / 2;
  innerCurb.position.y = 0.28;
  const poolMat = new THREE.MeshStandardMaterial({ color: '#3a7c96', roughness: 0.18, metalness: 0.16 });
  const poolRing = new THREE.Mesh(new THREE.CylinderGeometry(2.86, 2.86, 0.18, 28), poolMat);
  poolRing.position.y = 0.22;
  poolRing.receiveShadow = true;
  const stonePlinth = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.32, 0.42, 24), outerCurbMat);
  stonePlinth.position.y = 0.28;
  stonePlinth.receiveShadow = true;
  mGroup.add(innerCurb, poolRing, stonePlinth);

  // 天然轮廓扰动景石（实景更宽厚饱满、顶部平缓）
  const rockGeo = new THREE.SphereGeometry(1.0, 28, 20);
  const pos = rockGeo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const wave =
      0.08 * Math.sin(x * 3.6 + y * 2.4) +
      0.06 * Math.cos(z * 4.2 - x * 2.0) +
      0.04 * Math.sin(y * 5.8);
    x *= 1 + wave;
    z *= 1 + wave * 0.85;
    if (y < -0.25) y = -0.25 + (y + 0.25) * 0.2;
    else if (y > 0.55) y = 0.55 + (y - 0.55) * 0.48; // 顶部微缓平
    else y *= 1 + wave * 0.6;
    if (z > 0.35 && Math.abs(x) < 0.78 && y > -0.1 && y < 0.58) {
      z = 0.35 + (z - 0.35) * 0.52;
    }
    pos.setXYZ(i, x, y, z);
  }
  rockGeo.scale(2.85, 1.62, 1.38);
  rockGeo.computeVertexNormals();
  const stoneMat = makeMat('granite', 'beige', { roughness: 0.86, metalness: 0.04 });
  const procBody = new THREE.Group();
  const boulder = new THREE.Mesh(rockGeo, stoneMat);
  boulder.position.y = 0.72;
  boulder.castShadow = true;
  boulder.receiveShadow = true;
  procBody.add(boulder);
  // 金字《立自苦堅》石刻面板（保持金字，右起读；深色刻槽描边由 textures.js motto_stone 样式提供）
  const mottoTex = getStatuePlaqueTexture({ title: '立 自 苦 堅', style: 'motto_stone' });
  const mottoPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.10, 1.16, 28, 10),
    new THREE.MeshStandardMaterial({
      map: mottoTex,
      transparent: true,
      roughness: 0.34,
      metalness: 0.22,
      emissive: '#382a0e',
      emissiveIntensity: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  mottoPlane.position.set(0, 1.24, 1.11);
  mottoPlane.rotation.x = -0.18;
  mGroup.add(mottoPlane);

  // 字牌逐顶点射线投影到 GLB 校训石曲面上（留 1.4cm 浮雕余量），并校准暖米黄花岗岩本色；
  // 无 GLB 时程序化巨石与原平面保持不动，完整回退。
  const fitMottoPlaneToRock = (rockRoot) => {
    if (!rockRoot || !mGroup.parent) return;
    mGroup.updateMatrixWorld(true);
    rockRoot.updateMatrixWorld(true);
    mottoPlane.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    const posAttr = mottoPlane.geometry.attributes.position;
    const invPlane = new THREE.Matrix4().copy(mottoPlane.matrix).invert();
    const worldQ = new THREE.Quaternion();
    mGroup.getWorldQuaternion(worldQ);
    const dirW = new THREE.Vector3(0, 0, -1).applyQuaternion(worldQ).normalize();
    for (let i = 0; i < posAttr.count; i += 1) {
      const localP = new THREE.Vector3(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(mottoPlane.matrixWorld);
      const rayOrigin = localP.clone().addScaledVector(dirW, -3.0);
      ray.set(rayOrigin, dirW);
      const hits = ray.intersectObject(rockRoot, true);
      if (hits.length) {
        const hp = mGroup.worldToLocal(hits[0].point.clone());
        const lp = hp.applyMatrix4(invPlane);
        posAttr.setXYZ(i, lp.x, lp.y, lp.z + 0.014);
      }
    }
    posAttr.needsUpdate = true;
    mottoPlane.geometry.computeVertexNormals();
    mottoPlane.geometry.computeBoundingSphere();
  };

  attachBlenderStatueOrKeepProcedural(mGroup, procBody, 'motto_stone', (glbRoot) => {
    tintGlbMaterials(glbRoot, (m) => {
      if (m.name === 'beige_granite_rock' && m.color) m.color.set('#b5a389');
      m.metalness = Math.min(0.06, m.metalness ?? 0.02);
    });
    fitMottoPlaneToRock(glbRoot);
  });

  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(4.8, 4.8, 3.0, 16),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitProxy.position.y = 1.4;
  mGroup.add(hitProxy);

  return { group: mGroup, pickMesh: hitProxy, topY: 3.4, frontYaw: 1.48 };
}

// 林荫大道类纯景观节点：仅放置贴地铜石徽章与无障碍拾取锚点，不再于行车道中央竖立小人占位
export function buildAvenueMarker(item) {
  const [ax, az] = item.位置;
  const aGroup = new THREE.Group();
  aGroup.position.set(ax, 0.14, az);

  const rim = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.38, 28),
    new THREE.MeshStandardMaterial({ color: '#b68e46', roughness: 0.38, metalness: 0.62, side: THREE.DoubleSide })
  );
  rim.rotation.x = -Math.PI / 2;
  aGroup.add(rim);

  const medallion = new THREE.Mesh(
    new THREE.CircleGeometry(1.02, 24),
    new THREE.MeshStandardMaterial({ color: '#4d5258', roughness: 0.68, side: THREE.DoubleSide })
  );
  medallion.rotation.x = -Math.PI / 2;
  medallion.position.y = -0.005;
  aGroup.add(medallion);

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(6.0, 2.5, 6.0),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitProxy.position.y = 1.2;
  aGroup.add(hitProxy);

  return { group: aGroup, pickMesh: hitProxy, topY: 3.2 };
}

// 渐变收尖扁平金属丝带叶片（供环岛现代抽象雕塑使用）
function addSweptSteelBlade(parent, pts, rStart, rEnd, zFlat, mat) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, 22, rStart, 10, false);
  const posAttr = geo.attributes.position;
  const temp = new THREE.Vector3();
  const center = new THREE.Vector3();
  const radial = (geo.parameters.radialSegments || 10) + 1;
  const segs = geo.parameters.tubularSegments || 22;
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    curve.getPointAt(t, center);
    const scale = (rStart + (rEnd - rStart) * t) / rStart;
    for (let j = 0; j < radial; j += 1) {
      const idx = i * radial + j;
      if (idx >= posAttr.count) continue;
      temp.fromBufferAttribute(posAttr, idx).sub(center);
      temp.x *= scale;
      temp.y *= scale;
      temp.z *= scale * zFlat;
      temp.add(center);
      posAttr.setXYZ(idx, temp.x, temp.y, temp.z);
    }
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

// 文汇路南苑环岛《现代金属丝带雕塑》：对照 24_雕像_360.jpg 还原圆形石沿灌木花坛与银白金属钩弧+双斜交椭圆环
export function buildAbstractSculptureMesh(item) {
  const [sx, sz] = item.位置;
  const group = new THREE.Group();
  group.position.set(sx, 0.08, sz);
  group.rotation.y = 0.55; // 面向南门林荫中轴与东南俯视视角
  const procBody = new THREE.Group();

  const concreteMat = new THREE.MeshStandardMaterial({ color: '#c4c8c6', roughness: 0.88 });
  const curbMat = makeMat('granite', 'gray', { roughness: 0.72 });
  const shrubMatA = new THREE.MeshStandardMaterial({ color: '#3b7442', roughness: 0.90 });
  const shrubMatB = new THREE.MeshStandardMaterial({ color: '#4c864e', roughness: 0.88 });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#e2e7ec',
    roughness: 0.26,
    metalness: 0.34,
    emissive: '#3e464e',
    emissiveIntensity: 0.20,
  });

  // 环岛浅灰混凝土地坪外圈与石质弧形花坛沿
  const apron = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.9, 0.08, 36), concreteMat);
  apron.position.y = 0.04;
  apron.receiveShadow = true;
  const soilBed = new THREE.Mesh(
    new THREE.CylinderGeometry(4.15, 4.25, 0.34, 32),
    new THREE.MeshStandardMaterial({ color: '#465839', roughness: 0.95 })
  );
  soilBed.position.y = 0.17;
  soilBed.receiveShadow = true;
  const curb = new THREE.Mesh(new THREE.TorusGeometry(4.22, 0.22, 10, 40), curbMat);
  curb.rotation.x = Math.PI / 2;
  curb.position.y = 0.24;
  curb.castShadow = true;
  group.add(apron, soilBed, curb);

  // 花坛外圈修剪浑圆的低矮常绿灌木带
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const r = 3.35 + (i % 2) * 0.16;
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.68, 10, 8), i % 2 === 0 ? shrubMatA : shrubMatB);
    bush.scale.set(1.1, 0.74, 1.1);
    bush.position.set(Math.cos(a) * r, 0.56, Math.sin(a) * r);
    bush.castShadow = true;
    bush.receiveShadow = true;
    group.add(bush);
  }
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.58, 8, 8), shrubMatB);
    bush.scale.set(1.15, 0.68, 1.15);
    bush.position.set(Math.cos(a) * 1.9, 0.48, Math.sin(a) * 1.9);
    group.add(bush);
  }

  // 中央素白石座
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.28, 0.64, 24), curbMat);
  plinth.position.y = 0.52;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  procBody.add(plinth);

  // 主体银白拉丝不锈钢抽象造型：主立内肋弯成顶部左钩新月 + 并行右肋收尖 + 左侧副弧刃 + 底座飘尾 + 双斜交椭圆环
  addSweptSteelBlade(
    procBody,
    [[0.14, 0.78, 0.0], [0.28, 2.35, 0.04], [0.36, 4.35, 0.06], [0.16, 5.95, 0.02], [-0.45, 6.55, -0.02], [-1.18, 6.18, -0.04]],
    0.26,
    0.045,
    0.42,
    steelMat
  );
  addSweptSteelBlade(
    procBody,
    [[0.36, 0.78, -0.04], [0.54, 2.45, -0.04], [0.64, 4.15, 0.0], [0.58, 5.45, 0.02]],
    0.22,
    0.035,
    0.42,
    steelMat
  );
  addSweptSteelBlade(
    procBody,
    [[-0.18, 0.78, 0.02], [-0.52, 1.85, 0.08], [-0.98, 2.95, 0.06], [-1.36, 4.08, 0.02]],
    0.20,
    0.03,
    0.45,
    steelMat
  );
  addSweptSteelBlade(
    procBody,
    [[0.02, 0.92, 0.14], [-0.45, 1.15, 0.24], [-1.02, 1.62, 0.18]],
    0.15,
    0.03,
    0.45,
    steelMat
  );

  // 两枚交叉斜置椭圆扁环带
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.085, 10, 40), steelMat);
  ring1.scale.set(0.78, 1.48, 0.36);
  ring1.position.set(0.02, 2.58, 0.0);
  ring1.rotation.set(0.18, 0.34, 0.44);
  ring1.castShadow = true;

  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.08, 10, 40), steelMat);
  ring2.scale.set(0.76, 1.42, 0.36);
  ring2.position.set(-0.04, 2.42, 0.0);
  ring2.rotation.set(-0.18, -0.32, -0.48);
  ring2.castShadow = true;
  procBody.add(ring1, ring2);

  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(4.4, 4.4, 7.2, 14),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitProxy.position.y = 3.6;
  group.add(hitProxy);
  attachBlenderStatueOrKeepProcedural(group, procBody, 'abstract_sculpture');

  return { group, pickMesh: hitProxy, topY: 7.4, frontYaw: 0.55 };
}

// 荷花池校区《永恒之歌》雕塑（对照 2024 BV1q 4K & BV1ws：粉灰石沿方池花坛 + 四角修剪球灌 + 双阶深灰磨光花岗岩底座 + 拉丝不锈钢双弧丝带托起金球与四角金星；尺寸估算）
export function buildEternalSongMesh(item) {
  const [sx, sz] = item.位置;
  const group = new THREE.Group();
  group.position.set(sx, 0.08, sz);
  group.rotation.y = 0.0; // 正面朝南

  const stoneCapMat = new THREE.MeshStandardMaterial({ color: '#c8b4ac', roughness: 0.78 });
  const soilMat = new THREE.MeshStandardMaterial({ color: '#455936', roughness: 0.94 });
  const shrubMat = new THREE.MeshStandardMaterial({ color: '#396f3a', roughness: 0.88 });
  const redShrubMat = new THREE.MeshStandardMaterial({ color: '#7a2f32', roughness: 0.88 });
  const darkGraniteMat = makeMat('granite', 'black', { roughness: 0.28, metalness: 0.14 });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#dce2e8',
    roughness: 0.30,
    metalness: 0.28,
    emissive: '#383e46',
    emissiveIntensity: 0.18,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#e6be58',
    roughness: 0.26,
    metalness: 0.28,
    emissive: '#4e3810',
    emissiveIntensity: 0.24,
  });

  // 粉灰石压顶方池花坛（5.6m × 5.6m）
  const planterBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.42, 5.6), stoneCapMat);
  planterBase.position.y = 0.21;
  planterBase.castShadow = true;
  planterBase.receiveShadow = true;
  const soil = new THREE.Mesh(new THREE.BoxGeometry(4.95, 0.08, 4.95), soilMat);
  soil.position.y = 0.42;
  soil.receiveShadow = true;
  group.add(planterBase, soil);

  // 四角修剪球形灌木 + 中心花篱
  for (const [bx, bz, idx] of [[-1.95, -1.95, 0], [1.95, -1.95, 1], [-1.95, 1.95, 2], [1.95, 1.95, 3]]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 10), idx % 2 === 0 ? shrubMat : redShrubMat);
    ball.scale.set(1.0, 0.82, 1.0);
    ball.position.set(bx, 0.78, bz);
    ball.castShadow = true;
    group.add(ball);
  }
  for (const [bx, bz] of [[0, -1.95], [0, 1.95], [-1.95, 0], [1.95, 0]]) {
    const hedge = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), shrubMat);
    hedge.scale.set(1.4, 0.65, 1.1);
    hedge.position.set(bx, 0.60, bz);
    group.add(hedge);
  }

  // 双阶深灰磨光花岗岩底座 + 铭牌面
  const procBody = new THREE.Group();
  const tier1 = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.52, 2.05), darkGraniteMat);
  tier1.position.y = 0.70;
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  const tier2 = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.08, 1.32), darkGraniteMat);
  tier2.position.y = 1.48;
  tier2.castShadow = true;
  tier2.receiveShadow = true;
  const plaqueTex = getStatuePlaqueTexture({ title: '永恒之歌', style: 'granite_black' });
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 0.54),
    new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.34, metalness: 0.16, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  plaque.position.set(0, 1.46, 0.67);
  procBody.add(tier1, tier2);
  group.add(plaque);

  // 拉丝不锈钢双弧流线丝带（托举金球与四角金星）
  addSweptSteelBlade(
    procBody,
    [[-0.36, 1.96, 0.08], [-0.78, 2.75, 0.22], [-0.88, 3.68, 0.14], [-0.46, 4.52, -0.06], [0.18, 4.92, -0.10]],
    0.18,
    0.045,
    0.38,
    steelMat
  );
  addSweptSteelBlade(
    procBody,
    [[0.38, 1.96, -0.06], [0.84, 2.68, -0.18], [0.96, 3.55, -0.10], [0.62, 4.38, 0.08], [-0.08, 4.86, 0.06]],
    0.18,
    0.045,
    0.38,
    steelMat
  );
  addSweptSteelBlade(
    procBody,
    [[0.0, 1.98, 0.12], [-0.28, 2.65, -0.12], [0.30, 3.35, 0.16], [0.02, 4.02, -0.04]],
    0.12,
    0.035,
    0.42,
    steelMat
  );

  // 中央托举金球 + 顶部四角金星（八面尖锥组合）
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 16), goldMat);
  orb.position.set(0, 3.46, 0.02);
  orb.castShadow = true;
  procBody.add(orb);

  const starGrp = new THREE.Group();
  starGrp.position.set(0, 4.46, 0.02);
  for (let i = 0; i < 4; i += 1) {
    const spikeGeo = new THREE.ConeGeometry(0.11, 0.56, 4);
    spikeGeo.rotateY(Math.PI / 4);
    const spike = new THREE.Mesh(spikeGeo, goldMat);
    spike.rotation.z = (i * Math.PI) / 2;
    spike.position.set(-Math.sin((i * Math.PI) / 2) * 0.24, Math.cos((i * Math.PI) / 2) * 0.24, 0);
    starGrp.add(spike);
  }
  const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), goldMat);
  starGrp.add(starCore);
  procBody.add(starGrp);

  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.2, 5.4, 14),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitProxy.position.y = 2.6;
  group.add(hitProxy);
  attachBlenderStatueOrKeepProcedural(group, procBody, 'eternal_song', (glbRoot) => {
    tintGlbMaterials(glbRoot, (m) => {
      if (m.name === 'dark_granite_polished' && m.color) m.color.set('#2f3237');
    });
  });

  return { group, pickMesh: hitProxy, topY: 5.6, frontYaw: 0.0 };
}

// 扬子津校区《朗月湖书法雕塑》（对照 BV1q_1340 高精核查：黑色抛光花岗岩方墩 + 淡金铭文 + 4 段深古铜做旧抽象行草飘带造型；尺寸估算）
export function buildYzjCalligraphySculptureMesh(item) {
  const [sx, sz] = item.位置;
  const group = new THREE.Group();
  group.position.set(sx, 0.04, sz);
  const frontYaw = -1.15; // 正面朝西偏南面向西岸环湖步道，正视碑文时背后为西南朗月湖、左后方隔西北湖湾见 008立学楼西翼
  group.rotation.y = frontYaw;

  const apronMat = new THREE.MeshStandardMaterial({ color: '#c2c4be', roughness: 0.88 });
  const subStoneMat = new THREE.MeshStandardMaterial({ color: '#7a7d78', roughness: 0.82 });
  const darkGraniteMat = makeMat('granite', 'black', { roughness: 0.24, metalness: 0.16 });
  const bronzeRibbonMat = new THREE.MeshStandardMaterial({
    color: '#9c8662',
    roughness: 0.26,
    metalness: 0.56,
    emissive: '#342916',
    emissiveIntensity: 0.32,
  });

  const procBody = new THREE.Group();
  // 浅灰条石草坪承台与紧贴底座的薄倒角基石（加宽遮净周边草地微凸，错开高度防与选中光环共面）
  const apron = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 2.8), apronMat);
  apron.position.y = 0.06;
  apron.receiveShadow = true;
  const subBase = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.16, 1.36), subStoneMat);
  subBase.position.y = 0.18;
  subBase.castShadow = true;
  subBase.receiveShadow = true;
  group.add(apron);
  procBody.add(subBase);

  // 黑色抛光花岗岩方墩基座（1.14×0.78×1.14）+ 正面淡金捐赠铭文
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.78, 1.14), darkGraniteMat);
  plinth.position.y = 0.64;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  const plaqueTex = getSignTexture('善  水', 'yzj_calligraphy_plaque');
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(0.98, 0.46),
    new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.30,
      metalness: 0.12,
      emissive: '#2c2210',
      emissiveIntensity: 0.28,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  plaque.position.set(0, 0.65, 0.576);
  procBody.add(plinth);
  group.add(plaque);

  // 雕塑本体 4 段拓扑（基座顶 y=1.03，本体高约 1.98m，总高约 3.01m，尺寸估算）
  // 1) 底层倾斜扁带椭圆环座
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.078, 12, 36), bronzeRibbonMat);
  baseRing.scale.set(1.05, 0.58, 0.52);
  baseRing.position.set(0.0, 1.18, 0.0);
  baseRing.rotation.set(0.18, 0.15, -0.22);
  baseRing.castShadow = true;
  procBody.add(baseRing);

  // 2) 中段扭转莫比乌斯草书回环 + 向右横扫
  addSweptSteelBlade(
    procBody,
    [
      [-0.24, 1.10, -0.08],
      [-0.44, 1.60, 0.16],
      [-0.14, 1.94, 0.12],
      [0.16, 1.66, 0.02],
      [0.46, 1.68, -0.02],
    ],
    0.11,
    0.09,
    0.34,
    bronzeRibbonMat
  );

  // 3) 右侧双竖直平行圆顶短柱（平滑嵌合横弧）
  for (const px of [0.16, 0.29]) {
    const pillar = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.40, 8, 12), bronzeRibbonMat);
    pillar.position.set(px, 1.88, 0.0);
    pillar.castShadow = true;
    procBody.add(pillar);
  }

  // 4) 高耸飞扬大弯钩/镰刀笔划 + 圆滑收笔端盖
  addSweptSteelBlade(
    procBody,
    [
      [0.46, 1.68, -0.02],
      [0.58, 2.14, 0.02],
      [0.36, 2.70, 0.04],
      [-0.12, 2.98, 0.02],
      [-0.46, 2.86, -0.02],
    ],
    0.09,
    0.055,
    0.34,
    bronzeRibbonMat
  );
  const brushTip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), bronzeRibbonMat);
  brushTip.scale.set(1.2, 0.9, 0.65);
  brushTip.position.set(-0.46, 2.86, -0.02);
  brushTip.castShadow = true;
  procBody.add(brushTip);

  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 1.6, 3.2, 12),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitProxy.position.y = 1.6;
  group.add(hitProxy);
  attachBlenderStatueOrKeepProcedural(group, procBody, 'yzj_calligraphy', (glbRoot) => {
    tintGlbMaterials(glbRoot, (m) => {
      m.metalness = Math.min(0.26, m.metalness ?? 0.26);
      if (m.name === 'antique_bronze_ribbon') {
        if (m.color) m.color.set('#6d4f30');
        m.roughness = 0.42;
      } else if (m.name === 'dark_granite_polished') {
        if (m.color) m.color.set('#2d2f33');
      }
    });
  });

  return { group, pickMesh: hitProxy, topY: 3.1, frontYaw };
}

// 江阳路南校区《马克思恩格斯铜像》（019马院行政楼北庭院：花岗岩宽基座 + 一坐一立双人青铜雕像 + 混凝土紫藤花架，尺寸估算）
export function buildJynMarxEngelsStatueMesh(item) {
  const [sx, sz] = item.位置;
  const group = new THREE.Group();
  group.position.set(sx, 0, sz);
  const frontYaw = ((item.朝向度 || 0) * Math.PI) / 180;
  group.rotation.y = frontYaw;

  const graniteMat = makeMat('granite', 'gray', { roughness: 0.42, metalness: 0.08 });
  const darkGraniteMat = makeMat('granite', 'black', { roughness: 0.28, metalness: 0.14 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: '#594a38', roughness: 0.56, metalness: 0.42 });
  const scrollMat = new THREE.MeshStandardMaterial({ color: '#78654b', roughness: 0.44, metalness: 0.52 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#b4b2aa', roughness: 0.86 });
  const vineMat = new THREE.MeshStandardMaterial({ color: '#3b6a38', roughness: 0.90 });

  // 双级花岗岩台基 + 宽基座（3.6×1.6×1.8m，估算）
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.24, 3.2), graniteMat);
  step1.position.y = 0.12;
  step1.receiveShadow = true;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.56, 1.8), darkGraniteMat);
  plinth.position.y = 1.02;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(3.84, 0.16, 2.02), graniteMat);
  cap.position.y = 1.86;
  group.add(step1, plinth, cap);

  const plaqueTex = getSignTexture('马克思 · 恩格斯', 'stone_black_horiz');
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 0.52),
    new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.34, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  plaque.position.set(0, 1.02, 0.92);
  group.add(plaque);

  const addLimb = (p1, p2, r1, r2, mat) => {
    const a = new THREE.Vector3(...p1);
    const b = new THREE.Vector3(...p2);
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, 12), mat);
    cyl.position.copy(a).addScaledVector(d, 0.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    group.add(cyl);
    const j = new THREE.Mesh(new THREE.SphereGeometry(r2 * 1.06, 10, 8), mat);
    j.position.copy(b);
    group.add(j);
  };

  // 精细匀质青铜群像（颈部/翻领衔接，圆润雕琢须发，关节连贯持书持卷）
  const baseTop = 1.94;
  const meBronzeStartCount = group.children.length;
  // 左侧：坐姿马克思
  const chairBase = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.66, 0.78), bronzeMat);
  chairBase.position.set(-0.76, baseTop + 0.33, -0.10);
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.96, 0.14), bronzeMat);
  chairBack.position.set(-0.76, baseTop + 1.08, -0.44);
  const chairCap = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.10, 0.18), bronzeMat);
  chairCap.position.set(-0.76, baseTop + 1.56, -0.44);
  const mCoatSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.56, 18), bronzeMat);
  mCoatSkirt.scale.set(1.12, 1.0, 0.94);
  mCoatSkirt.position.set(-0.76, baseTop + 0.80, -0.04);
  const mChest = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.72, 18), bronzeMat);
  mChest.scale.set(1.20, 1.0, 0.84);
  mChest.position.set(-0.76, baseTop + 1.28, -0.06);
  const mShoulders = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 12), bronzeMat);
  mShoulders.scale.set(1.30, 0.46, 0.78);
  mShoulders.position.set(-0.76, baseTop + 1.60, -0.06);
  const mCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.27, 0.16, 16), bronzeMat);
  mCollar.position.set(-0.76, baseTop + 1.64, -0.04);
  const mNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.30, 14), bronzeMat);
  mNeck.position.set(-0.76, baseTop + 1.82, -0.02);
  const drapeShape = new THREE.Shape();
  drapeShape.moveTo(-0.18, 0.92);
  drapeShape.quadraticCurveTo(0.08, 0.88, 0.26, 0.84);
  drapeShape.quadraticCurveTo(0.42, 0.80, 0.42, 0.68);
  drapeShape.lineTo(0.40, 0.40);
  drapeShape.lineTo(0.18, 0.40);
  drapeShape.lineTo(-0.18, 0.54);
  drapeShape.closePath();
  const drapeGeo = new THREE.ExtrudeGeometry(drapeShape, {
    depth: 0.54, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4,
  });
  drapeGeo.rotateY(-Math.PI * 0.5);
  drapeGeo.translate(-0.76 + 0.27, baseTop, 0);
  const mLapDrape = new THREE.Mesh(drapeGeo, bronzeMat);
  group.add(mLapDrape);
  // 大衣前摆两条柔和的大腿垂褶隆起，避免整块等宽平板（平滑胶囊体，无锐边）
  for (const rx of [-0.17, 0.17]) {
    const thighRidge = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.28, 8, 14), bronzeMat);
    thighRidge.rotation.x = -0.12;
    thighRidge.position.set(-0.76 + rx, baseTop + 0.63, 0.35);
    group.add(thighRidge);
  }
  for (const sx of [-0.16, 0.16]) {
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.42, 14), bronzeMat);
    shin.position.set(-0.76 + sx, baseTop + 0.27, 0.34);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.28), bronzeMat);
    shoe.position.set(-0.76 + sx, baseTop + 0.06, 0.44);
    group.add(shin, shoe);
  }
  addLimb([-1.14, baseTop + 1.56, -0.04], [-1.16, baseTop + 1.24, 0.12], 0.10, 0.085, bronzeMat);
  addLimb([-1.16, baseTop + 1.24, 0.12], [-0.92, baseTop + 1.04, 0.34], 0.085, 0.072, bronzeMat);
  addLimb([-0.38, baseTop + 1.56, -0.04], [-0.36, baseTop + 1.24, 0.12], 0.10, 0.085, bronzeMat);
  addLimb([-0.36, baseTop + 1.24, 0.12], [-0.60, baseTop + 1.04, 0.34], 0.085, 0.072, bronzeMat);
  const mBook = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.28), bronzeMat);
  mBook.rotation.x = 0.28;
  mBook.position.set(-0.76, baseTop + 1.01, 0.35);
  const mHead = new THREE.Mesh(new THREE.SphereGeometry(0.195, 18, 16), bronzeMat);
  mHead.scale.set(0.94, 1.08, 0.98);
  mHead.position.set(-0.76, baseTop + 2.03, -0.01);
  const mHairTop = new THREE.Mesh(new THREE.SphereGeometry(0.215, 16, 12), bronzeMat);
  mHairTop.scale.set(1.06, 0.94, 1.08);
  mHairTop.position.set(-0.76, baseTop + 2.06, -0.06);
  const mBeardTop = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), bronzeMat);
  mBeardTop.scale.set(0.92, 1.12, 0.50);
  mBeardTop.position.set(-0.76, baseTop + 1.88, 0.07);
  const mBeardLow = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), bronzeMat);
  mBeardLow.scale.set(0.86, 1.10, 0.44);
  mBeardLow.position.set(-0.76, baseTop + 1.76, 0.08);
  group.add(chairBase, chairBack, chairCap, mCoatSkirt, mChest, mShoulders, mCollar, mNeck, mBook, mHead, mHairTop, mBeardTop, mBeardLow);

  // 右侧：立姿恩格斯（挺拔长摆大衣、圆润胡须、左臂扶椅背、右臂曲肘紧握书卷）
  for (const sx of [-0.15, 0.15]) {
    addLimb([0.76 + sx, baseTop + 0.94, -0.02], [0.76 + sx, baseTop + 0.10, 0.02], 0.115, 0.095, bronzeMat);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.28), bronzeMat);
    boot.position.set(0.76 + sx, baseTop + 0.06, 0.09);
    group.add(boot);
  }
  const eCoatLower = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.38, 0.92, 18), bronzeMat);
  eCoatLower.scale.set(1.12, 1.0, 0.80);
  eCoatLower.position.set(0.76, baseTop + 1.08, -0.02);
  const eChest = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.30, 0.82, 18), bronzeMat);
  eChest.scale.set(1.20, 1.0, 0.82);
  eChest.position.set(0.76, baseTop + 1.66, -0.02);
  const eShoulders = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 12), bronzeMat);
  eShoulders.scale.set(1.28, 0.46, 0.78);
  eShoulders.position.set(0.76, baseTop + 2.00, -0.02);
  const eCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.26, 0.18, 16), bronzeMat);
  eCollar.position.set(0.76, baseTop + 2.07, -0.01);
  const eNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.26, 14), bronzeMat);
  eNeck.position.set(0.76, baseTop + 2.18, 0.0);
  addLimb([0.42, baseTop + 1.97, -0.02], [0.14, baseTop + 1.72, -0.18], 0.10, 0.082, bronzeMat);
  addLimb([0.14, baseTop + 1.72, -0.18], [-0.26, baseTop + 1.59, -0.40], 0.082, 0.070, bronzeMat);
  addLimb([1.14, baseTop + 1.98, -0.02], [1.22, baseTop + 1.64, 0.06], 0.10, 0.082, bronzeMat);
  addLimb([1.22, baseTop + 1.64, 0.06], [1.18, baseTop + 1.38, 0.28], 0.082, 0.070, bronzeMat);
  const eScroll = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.56, 14), scrollMat);
  eScroll.rotation.set(Math.PI * 0.44, 0, -0.26);
  eScroll.position.set(1.22, baseTop + 1.36, 0.36);
  const eHead = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 16), bronzeMat);
  eHead.scale.set(0.92, 1.08, 0.96);
  eHead.position.set(0.76, baseTop + 2.37, 0.0);
  const eHair = new THREE.Mesh(new THREE.SphereGeometry(0.194, 16, 12), bronzeMat);
  eHair.scale.set(1.04, 0.84, 1.08);
  eHair.position.set(0.76, baseTop + 2.46, -0.06);
  const eBeardTop = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), bronzeMat);
  eBeardTop.scale.set(1.02, 1.06, 0.82);
  eBeardTop.position.set(0.76, baseTop + 2.26, 0.09);
  const eBeardLow = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), bronzeMat);
  eBeardLow.scale.set(0.95, 1.08, 0.72);
  eBeardLow.position.set(0.76, baseTop + 2.16, 0.11);
  group.add(eCoatLower, eChest, eShoulders, eCollar, eNeck, eScroll, eHead, eHair, eBeardTop, eBeardLow);
  group.traverse((obj) => { if (obj.isMesh && obj.material === bronzeMat) obj.castShadow = true; });
  const meBronzeNodes = group.children.slice(meBronzeStartCount);
  attachBlenderFigureOnPedestal(group, 'statue_marx_engels', baseTop, { hiddenNodes: meBronzeNodes });

  // 后方镂空混凝土紫藤花架（圆润细碎叶片簇 + 叠加圆球淡紫紫藤花穗，关闭柱底重黑方块阴影）
  for (const px of [-3.6, -1.2, 1.2, 3.6]) {
    for (const pz of [-2.2, -4.0]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.05, 0.22), concreteMat);
      col.position.set(px, 1.52, pz);
      group.add(col);
    }
  }
  for (const pz of [-2.2, -4.0]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.20, 0.20), concreteMat);
    beam.position.set(0, 3.08, pz);
    group.add(beam);
  }
  for (let bx = -3.8; bx <= 3.8; bx += 0.65) {
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 2.5), concreteMat);
    purlin.position.set(bx, 3.24, -3.1);
    group.add(purlin);
  }
  for (const lz of [-3.6, -3.1, -2.6]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.08, 0.08), concreteMat);
    slat.position.set(0, 3.32, lz);
    group.add(slat);
  }
  const leafLightMat = new THREE.MeshStandardMaterial({ color: '#588c48', roughness: 0.90 });
  const leafDeepMat = new THREE.MeshStandardMaterial({ color: '#2e592d', roughness: 0.92 });
  const wisteriaMat = new THREE.MeshStandardMaterial({ color: '#a584c4', roughness: 0.78, emissive: '#382246', emissiveIntensity: 0.22 });
  const wisteriaLightMat = new THREE.MeshStandardMaterial({ color: '#c4a6df', roughness: 0.76, emissive: '#3a264d', emissiveIntensity: 0.18 });
  for (let li = 0; li < 90; li += 1) {
    const vx = -3.85 + (li % 15) * 0.55 + ((li * 17) % 5 - 2) * 0.08;
    const vz = -2.26 - Math.floor(li / 15) * 0.35 + ((li * 11) % 3 - 1) * 0.08;
    const lf = new THREE.Mesh(new THREE.SphereGeometry(0.13 + (li % 4) * 0.025, 7, 6), li % 3 === 0 ? leafDeepMat : (li % 2 === 0 ? vineMat : leafLightMat));
    lf.scale.set(1.35, 0.50, 1.15);
    lf.position.set(vx, 3.34 + (li % 3) * 0.055, vz);
    group.add(lf);
  }
  for (let fi = 0; fi < 14; fi += 1) {
    const fx = -3.65 + fi * 0.56;
    const fz = -2.38 - (fi % 3) * 0.52;
    for (let bi = 0; bi < 5; bi += 1) {
      const r = 0.098 - bi * 0.015;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), bi % 2 === 0 ? wisteriaMat : wisteriaLightMat);
      bead.scale.set(1.0, 1.35, 1.0);
      bead.position.set(fx + (bi % 2) * 0.02, 3.12 - bi * 0.165, fz);
      group.add(bead);
    }
  }

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 4.6, 3.0),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitProxy.position.y = 2.3;
  group.add(hitProxy);

  return { group, pickMesh: hitProxy, topY: 4.8, frontYaw };
}
