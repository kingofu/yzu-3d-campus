// 校园生态互动模块：10 只不同花色校园小猫（按真实比例建模与多态投喂反应）与随机漫步路人（互动赠送少量猫粮）。
// 所有实体严格约束于校园边界内、避开水体与建筑墙体，且绝不放置车辆或地图插画。
import * as THREE from 'three';
import RBush from '../vendor/rbush.js';
import { createRiggedCatModel, createRiggedWaterfowlModel } from './animal-models.js';
import {
  getAnimalAffinityLabel,
  getAnimalAffinityLevel,
  getPersonalityLabel,
  getPetHeartTexture,
  getPetSparkTexture,
  playPetSound,
} from './pet_companionship.js';
import { yieldFrame } from './frame-yield.js';
import { SCENIC_WALK_VIEWS } from './config.js';
import { loadPeopleTemplates, createPeoplePedModel, setPeoplePedMode, pickPeopleTemplateIndex, applyPeopleSeason } from './campus-people.js';
import { loadMemeTemplates, createMemePedModel, pickMemeTemplateId } from './meme-npcs.js';

function pointInPoly(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z)) {
      if (x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
  }
  return inside;
}

function distToPolyEdge(x, z, ring) {
  let minD = Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 1e-4 ? Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / lenSq)) : 0;
    const d = Math.hypot(x - (x1 + t * dx), z - (z1 + t * dz));
    if (d < minD) minD = d;
  }
  return minD;
}

function makeRng(seedStart = 20261126) {
  let s = seedStart >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 默认校园路人身份池（当校区未配置 路人对话 时自动启用）
const DEFAULT_PEDESTRIAN_ROLES = [
  {
    role: '抱书同学',
    shirt: '#4d7ea8',
    pants: '#34414f',
    hair: '#22201e',
    prop: 'book',
    greeting: '“刚从图书馆借完参考书出来，包里还顺带留了一小袋投喂零食。”',
    actions: [
      { label: '帮稳住书本', minFood: 1, maxFood: 2, msg: '你顺手帮对方扶稳了滑落的书本，获赠 +{n} 份投喂零食！' },
      { label: '打招呼问好', minFood: 1, maxFood: 1, msg: '同学笑着从书包侧袋摸出 +{n} 份投喂零食分给你。' },
    ],
  },
  {
    role: '爱宠同学',
    shirt: '#d6828b',
    pants: '#404c5a',
    hair: '#2c221e',
    prop: 'bag',
    greeting: '“刚才喂完校园萌宠还剩一点冻干零食，你要去看看它们吗？”',
    actions: [
      { label: '聊聊校园萌宠', minFood: 2, maxFood: 2, msg: '聊起校宠出没点位，热心分了你 +{n} 份投喂零食！' },
      { label: '讨要一点零食', minFood: 1, maxFood: 1, msg: '对方爽快地递给你 +{n} 份独立小包装零食。' },
    ],
  },
  {
    role: '背包同学',
    shirt: '#568d71',
    pants: '#2f363d',
    hair: '#1e1d1c',
    prop: 'bag',
    greeting: '“正准备去教学楼上课，口袋里装了几袋刚买的零食和酸奶券。”',
    actions: [
      { label: '问路况并寒暄', minFood: 1, maxFood: 2, msg: '聊了几句校园近况，对方顺手送了你 +{n} 份零食。' },
      { label: '交流打卡点位', minFood: 1, maxFood: 1, msg: '对方记下了推荐打卡点，塞给你 +{n} 份零食！' },
    ],
  },
  {
    role: '摄影社同学',
    shirt: '#697482',
    pants: '#2e343b',
    hair: '#3a3836',
    prop: 'none',
    greeting: '“刚在湖畔和老楼边拍了几张校园风景照，包里还留着一小袋投喂零食。”',
    actions: [
      { label: '聊聊校园取景点', minFood: 1, maxFood: 1, msg: '对方分享了几个出片机位，顺手递来 +{n} 份投喂零食。' },
      { label: '打听校宠出没点', minFood: 1, maxFood: 2, msg: '聊起湖畔与草坪的萌宠常驻点，获赠 +{n} 份投喂零食！' },
    ],
  },
  {
    role: '漫游同学',
    shirt: '#c89b54',
    pants: '#3a424d',
    hair: '#2a2623',
    prop: 'none',
    greeting: '“正在校园里四处闲逛打卡，顺便看看图书馆和湖畔风景！”',
    actions: [
      { label: '推荐校园打卡点', minFood: 2, maxFood: 2, msg: '你分享了几个好看的校园打卡点，对方把随身带的零食（+{n} 份）送给你作谢礼！' },
      { label: '简短打招呼', minFood: 1, maxFood: 1, msg: '同学笑着回应并递给你 +{n} 份投喂零食。' },
    ],
  },
  {
    role: '运动同学',
    shirt: '#d6684f',
    pants: '#2c3138',
    hair: '#201e1d',
    prop: 'none',
    greeting: '“刚从运动场锻炼完过来，喝口扬大酸奶休息一下！”',
    actions: [
      { label: '加油打招呼', minFood: 1, maxFood: 1, msg: '同学把随身带的 +{n} 份小包装零食递给了你。' },
      { label: '分享校宠位置', minFood: 1, maxFood: 2, msg: '得知湖畔与广场附近有校宠，对方送你 +{n} 份零食！' },
    ],
  },
];

// 柔顺绒毛/羽毛逆光菲涅尔柔边着色器（消除低粗糙塑料反光感）
function applySoftFurSheen(mat, rimStrength = 0.16, tintHex = '#fff8ee') {
  const rimCol = new THREE.Color(tintHex);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFurRimStrength = { value: rimStrength };
    shader.uniforms.uFurRimColor = { value: rimCol };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uFurRimStrength;
        uniform vec3 uFurRimColor;`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 furN = normalize(normal);
        vec3 furV = normalize(vViewPosition);
        float furRim = pow(1.0 - clamp(abs(dot(furN, furV)), 0.0, 1.0), 2.4);
        gl_FragColor.rgb += uFurRimColor * furRim * uFurRimStrength;
        #include <dithering_fragment>`
      );
  };
  // 绒边强度与色调已经是 uniform，key 不再带参数，全部校宠共用同一程序
  mat.customProgramCacheKey = () => 'soft_fur_sheen_v1';
  return mat;
}

// 精雕水禽校宠模型构建器（支持 hehuachi 白色校鹅 goose 与 yangzijin 朗月湖黑天鹅 black_swan）
// 估算：校鹅高约 0.85m，黑天鹅优雅 S 颈高约 1.05m
function buildWaterfowlModel(spec) {
  const rigged = createRiggedWaterfowlModel(spec);
  if (rigged) return rigged;
  const isSwan = spec.type === 'black_swan';
  const root = new THREE.Group();

  const featherBump = getCatFurBumpTexture();
  const plumageMat = applySoftFurSheen(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: isSwan ? 0.72 : 0.80,
      metalness: 0.0,
      bumpMap: featherBump,
      bumpScale: 0.0022,
    }),
    isSwan ? 0.22 : 0.16,
    isSwan ? '#9aa8ba' : '#fffaf0'
  );
  const whiteTipMat = new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.82 });
  const beakMat = new THREE.MeshStandardMaterial({
    color: isSwan ? '#d9382e' : '#ea8622',
    roughness: 0.34,
    metalness: 0.04,
  });
  const beakBandMat = new THREE.MeshStandardMaterial({ color: '#f5f2ec', roughness: 0.42 });
  const beakNailMat = new THREE.MeshStandardMaterial({ color: '#242220', roughness: 0.40 });
  const footMat = new THREE.MeshStandardMaterial({
    color: isSwan ? '#292d33' : '#e07a24',
    roughness: 0.62,
  });
  const eyeRingMat = new THREE.MeshStandardMaterial({ color: isSwan ? '#3a2224' : '#3a3228', roughness: 0.60 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: isSwan ? '#1f0b0b' : '#111418', roughness: 0.06, metalness: 0.08 });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  const bodyColBase = new THREE.Color(isSwan ? '#1d2129' : '#faf8f2');
  const bodyColBack = new THREE.Color(isSwan ? '#2f3642' : '#f2eee4');
  const bodyColBelly = new THREE.Color(isSwan ? '#161920' : '#e6e4dc');

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.42;
  root.add(bodyPivot);

  // 1) 水滴流线放样躯干（挺胸收腹、尾端微翘）
  const torsoGeo = buildCatLoftedGeometry(
    24,
    18,
    true,
    (u, v) => {
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const z = -0.34 + v * 0.66;
      const cap = Math.pow(Math.sin(Math.max(0.001, Math.min(0.999, v)) * Math.PI), 0.52);
      const chest = Math.exp(-Math.pow((v - 0.72) / 0.24, 2));
      const rearLift = catSmoothstep(0.32, 0.0, v) * 0.08;
      const cy = 0.01 + rearLift + 0.03 * chest;
      const rx = (0.21 + 0.045 * chest) * cap;
      const ry = (0.17 + 0.045 * chest) * cap;
      const px = -sinT * rx;
      let py = cy + cosT * ry;
      if (cosT < 0) py = cy + cosT * ry * 0.76; // 微扁水禽腹底
      return [px, py, z];
    },
    (px, py, pz, u, v, c) => {
      const dorsal = catSmoothstep(-0.04, 0.14, py);
      c.copy(bodyColBelly).lerp(bodyColBase, 0.5 + dorsal * 0.5).lerp(bodyColBack, dorsal * 0.45);
    }
  );
  const torsoMesh = new THREE.Mesh(torsoGeo, plumageMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyPivot.add(torsoMesh);

  // 2) 黑天鹅背部卷曲饰羽 / 大白鹅饱满尾羽扇
  if (isSwan) {
    const plumeMat = new THREE.MeshStandardMaterial({ color: '#242934', roughness: 0.74 });
    for (let i = 0; i < 4; i += 1) {
      const zPos = -0.02 - i * 0.068;
      const xSide = i % 2 === 0 ? 0.085 : -0.085;
      const plume = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.022, 6, 12, Math.PI * 1.15), plumeMat);
      plume.position.set(xSide, 0.19 - i * 0.008, zPos);
      plume.rotation.set(0.3, Math.PI * 0.5, xSide > 0 ? -0.45 : 0.45);
      plume.castShadow = true;
      bodyPivot.add(plume);
    }
  }

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.11, -0.31);
  bodyPivot.add(tailPivot);
  const tailFeatherMat = new THREE.MeshStandardMaterial({
    color: isSwan ? '#1f242d' : '#f4f1ea',
    roughness: 0.78,
  });
  for (let i = -2; i <= 2; i += 1) {
    const feather = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.19, 6), tailFeatherMat);
    feather.scale.set(1.15, 1.0, 0.30);
    feather.rotation.set(-1.12, i * 0.16, 0);
    feather.position.set(i * 0.036, 0.02 - Math.abs(i) * 0.008, -0.06 + Math.abs(i) * 0.01);
    feather.castShadow = true;
    tailPivot.add(feather);
  }

  // 3) 双层叠羽飞翼（wingL 在 +X 侧，wingR 在 -X 侧；黑天鹅外缘藏白色飞羽尖）
  const buildWing = (side) => {
    const wPivot = new THREE.Group();
    wPivot.position.set(side * 0.165, 0.065, 0.06);
    const upperMat = new THREE.MeshStandardMaterial({
      color: isSwan ? '#252b35' : '#efede6',
      roughness: 0.76,
    });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), upperMat);
    shell.scale.set(0.32, 0.58, 1.55);
    shell.position.set(side * 0.04, 0.01, -0.10);
    shell.rotation.y = side * -0.12;
    shell.castShadow = true;
    wPivot.add(shell);
    for (let ti = 0; ti < 3; ti += 1) {
      const fGeo = new THREE.ConeGeometry(0.045, 0.24 - ti * 0.02, 5);
      fGeo.scale(0.32, 1.0, 1.05);
      const fm = new THREE.Mesh(fGeo, isSwan && ti === 2 ? whiteTipMat : upperMat);
      fm.rotation.set(-Math.PI * 0.52 + ti * 0.05, side * -0.16, 0);
      fm.position.set(side * (0.055 + ti * 0.008), -0.01 - ti * 0.022, -0.22 - ti * 0.04);
      fm.castShadow = true;
      wPivot.add(fm);
    }
    return wPivot;
  };
  const wingL = buildWing(1);
  const wingR = buildWing(-1);
  bodyPivot.add(wingL, wingR);

  // 4) 优雅 S 形弯曲放样长颈（显式正交标架，法线 100% 朝外无扭转）
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.13, 0.23);
  bodyPivot.add(neckPivot);

  const neckCurvePts = isSwan
    ? [
      new THREE.Vector3(0, -0.02, -0.02),
      new THREE.Vector3(0, 0.08, 0.13),
      new THREE.Vector3(0, 0.28, 0.02),
      new THREE.Vector3(0, 0.46, 0.08),
      new THREE.Vector3(0, 0.57, 0.13),
    ]
    : [
      new THREE.Vector3(0, -0.02, -0.01),
      new THREE.Vector3(0, 0.08, 0.09),
      new THREE.Vector3(0, 0.24, 0.03),
      new THREE.Vector3(0, 0.41, 0.09),
    ];
  const neckCurve = new THREE.CatmullRomCurve3(neckCurvePts);
  const neckSegs = 18;
  const neckPts = neckCurve.getPoints(neckSegs);
  const neckRight = new THREE.Vector3(1, 0, 0);
  const neckUps = neckPts.map((_, i) => {
    const tang = neckCurve.getTangent(i / neckSegs).normalize();
    return new THREE.Vector3().crossVectors(tang, neckRight).normalize();
  });
  const neckGeo = buildCatLoftedGeometry(
    14,
    neckSegs,
    true,
    (u, v) => {
      const idx = Math.min(neckSegs, Math.round(v * neckSegs));
      const p = neckPts[idx];
      const U = neckUps[idx];
      const theta = u * Math.PI * 2;
      const rBase = isSwan ? 0.068 : 0.076;
      const rTop = isSwan ? 0.044 : 0.052;
      const r = rBase + (rTop - rBase) * Math.pow(v, 0.72) + 0.008 * Math.sin(v * Math.PI);
      return [
        p.x + Math.cos(theta) * r * 0.92,
        p.y + Math.sin(theta) * U.y * r,
        p.z + Math.sin(theta) * U.z * r,
      ];
    },
    (px, py, pz, u, v, c) => {
      c.copy(bodyColBase).lerp(bodyColBack, 0.28 * (1 - v));
    }
  );
  const neckMesh = new THREE.Mesh(neckGeo, plumageMat);
  neckMesh.castShadow = true;
  neckPivot.add(neckMesh);

  // 5) 精雕头部（独立 headPivot，含高光亮眼与特征扁喙/鹅额瘤/黑天鹅白带红喙）
  const headTop = neckCurvePts[neckCurvePts.length - 1];
  const headPivot = new THREE.Group();
  headPivot.position.set(headTop.x, headTop.y, headTop.z);
  neckPivot.add(headPivot);

  const headGeo = new THREE.SphereGeometry(isSwan ? 0.082 : 0.088, 16, 12);
  headGeo.scale(0.86, 0.90, 1.18);
  const headMat = applySoftFurSheen(
    new THREE.MeshStandardMaterial({ color: isSwan ? '#1f232b' : '#fbf9f3', roughness: 0.74 }),
    isSwan ? 0.22 : 0.14,
    isSwan ? '#9aa8ba' : '#fffaf0'
  );
  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.position.set(0, 0.01, 0.03);
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // 特征扁平鸭/鹅/天鹅喙
  const upperBill = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.034, 0.13), beakMat);
  upperBill.position.set(0, -0.008, 0.155);
  upperBill.rotation.x = 0.08;
  const billTip = new THREE.Mesh(new THREE.SphereGeometry(0.029, 10, 8), beakMat);
  billTip.scale.set(1.0, 0.56, 1.15);
  billTip.position.set(0, -0.015, 0.215);
  const billNail = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), beakNailMat);
  billNail.position.set(0, -0.014, 0.238);
  headPivot.add(upperBill, billTip, billNail);

  if (isSwan) {
    // 黑天鹅标志性红喙前端白环
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.038, 0.022), beakBandMat);
    band.position.set(0, -0.012, 0.192);
    headPivot.add(band);
  } else {
    // 扬州大白鹅标志性橙红圆润额瘤
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.030, 10, 8), beakMat);
    knob.scale.set(0.85, 0.92, 0.78);
    knob.position.set(0, 0.042, 0.118);
    headPivot.add(knob);
  }

  // 双眼 + 深色眼圈 + 白色眼神光
  for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 10, 8), eyeRingMat);
    ring.position.set(side * 0.056, 0.026, 0.072);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), eyeMat);
    ball.position.set(side * 0.062, 0.027, 0.076);
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 6, 6), catchlightMat);
    spark.position.set(side * 0.071, 0.032, 0.083);
    headPivot.add(ring, ball, spark);
  }

  // 6) 修长腿部与三趾扇形蹼足（legs = [左, 右]）
  const footShape = new THREE.Shape();
  footShape.moveTo(0, 0);
  footShape.lineTo(-0.068, 0.11);
  footShape.quadraticCurveTo(-0.022, 0.135, 0, 0.125);
  footShape.quadraticCurveTo(0.022, 0.135, 0.068, 0.11);
  footShape.closePath();
  const webFootGeo = new THREE.ExtrudeGeometry(footShape, { depth: 0.016, bevelEnabled: false });
  webFootGeo.rotateX(Math.PI * 0.5);
  webFootGeo.translate(0, 0.016, -0.02);

  const legs = [];
  for (const lx of [-0.105, 0.105]) {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.28, -0.02);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.28, 8), footMat);
    shin.position.y = -0.14;
    shin.castShadow = true;
    const webFoot = new THREE.Mesh(webFootGeo, footMat);
    webFoot.position.y = -0.28;
    webFoot.castShadow = true;
    legPivot.add(shin, webFoot);
    root.add(legPivot);
    legs.push(legPivot);
  }

  // 柔和接地投影椭圆
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.72),
    new THREE.MeshBasicMaterial({
      map: getCatShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.76,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.012, 0.0);
  root.add(shadowPlane);

  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 8, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.y = 0.55;
  root.add(hitMesh);

  return { root, bodyPivot, neckPivot, headPivot, tailPivot, wingL, wingR, legs, hitMesh };
}

let cachedCatFurBump = null;
let cachedCatShadowTex = null;
const cachedCatEyeTextures = new Map();

function getCatShadowTexture() {
  if (cachedCatShadowTex) return cachedCatShadowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const grad = ctx.createRadialGradient(cx, cx, size * 0.06, cx, cx, size * 0.48);
  grad.addColorStop(0.0, 'rgba(12, 16, 14, 0.52)');
  grad.addColorStop(0.58, 'rgba(12, 16, 14, 0.24)');
  grad.addColorStop(1.0, 'rgba(12, 16, 14, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  cachedCatShadowTex = new THREE.CanvasTexture(canvas);
  cachedCatShadowTex.userData.shared = true;
  return cachedCatShadowTex;
}

function getCatFurBumpTexture() {
  if (cachedCatFurBump) return cachedCatFurBump;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  let seed = 918273645;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 4200; i += 1) {
    const x = rnd() * size;
    const y = rnd() * size;
    const len = 5 + rnd() * 14;
    const dx = (rnd() - 0.5) * 2.4;
    const tone = Math.round(92 + rnd() * 76);
    ctx.strokeStyle = `rgba(${tone},${tone},${tone},0.34)`;
    ctx.lineWidth = 0.7 + rnd() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.userData.shared = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedCatFurBump = tex;
  return tex;
}

function getCatEyeTexture(eyeHex) {
  const key = String(eyeHex || '#3a6838').toLowerCase();
  if (cachedCatEyeTextures.has(key)) return cachedCatEyeTextures.get(key);

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;

  const iris = new THREE.Color(key);
  const irisLum = 0.299 * iris.r + 0.587 * iris.g + 0.114 * iris.b;
  if (irisLum < 0.16) {
    iris.lerp(new THREE.Color('#a86c28'), 0.58);
  }
  const brightIris = iris.clone().lerp(new THREE.Color('#fff5cf'), 0.36);
  const deepIris = iris.clone().multiplyScalar(0.45);

  // Outer dark feline lash rim / soft almond border
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#181414';
  ctx.fillRect(0, 0, size, size);

  // Luminous radial iris body
  const grad = ctx.createRadialGradient(cx, cy, size * 0.12, cx, cy, size * 0.46);
  grad.addColorStop(0.0, `#${brightIris.getHexString()}`);
  grad.addColorStop(0.45, `#${iris.getHexString()}`);
  grad.addColorStop(0.84, `#${deepIris.getHexString()}`);
  grad.addColorStop(1.0, '#141111');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, size * 0.47, size * 0.43, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fine radial iris fibers
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 48; i += 1) {
    const a = (i / 48) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,250,225,0.22)' : 'rgba(15,12,10,0.16)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * size * 0.13, Math.sin(a) * size * 0.12);
    ctx.lineTo(Math.cos(a) * size * 0.43, Math.sin(a) * size * 0.39);
    ctx.stroke();
  }
  ctx.restore();

  // Expressive vertical almond cat pupil (friendly daytime dilation)
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.ellipse(cx, cy, size * 0.155, size * 0.295, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft upper eyelid shadow for depth
  const lidGrad = ctx.createLinearGradient(0, size * 0.05, 0, size * 0.46);
  lidGrad.addColorStop(0, 'rgba(10,8,8,0.58)');
  lidGrad.addColorStop(1, 'rgba(10,8,8,0)');
  ctx.fillStyle = lidGrad;
  ctx.fillRect(0, 0, size, size * 0.46);

  // Subtle dark upper eyelash arch framing almond silhouette
  ctx.strokeStyle = 'rgba(12,10,10,0.92)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(cx, cy + size * 0.08, size * 0.46, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();

  // Dual glossy catchlights
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.beginPath();
  ctx.ellipse(cx - size * 0.13, cy - size * 0.13, size * 0.082, size * 0.062, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.beginPath();
  ctx.arc(cx + size * 0.14, cy + size * 0.11, size * 0.036, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedCatEyeTextures.set(key, tex);
  return tex;
}

function catSmoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

function lerpAngle(cur, target, alpha) {
  let diff = target - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return cur + diff * Math.min(1, Math.max(0, alpha));
}

function buildCatLoftedGeometry(uSegs, vSegs, closedU, evalPoint, evalColor) {
  const cols = uSegs + 1;
  const rows = vSegs + 1;
  const count = cols * rows;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const tmpColor = new THREE.Color();

  for (let iv = 0; iv <= vSegs; iv += 1) {
    const v = iv / vSegs;
    for (let iu = 0; iu <= uSegs; iu += 1) {
      const u = iu / uSegs;
      const idx = iv * cols + iu;
      const [px, py, pz] = evalPoint(u, v);
      positions[idx * 3] = px;
      positions[idx * 3 + 1] = py;
      positions[idx * 3 + 2] = pz;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;

      evalColor(px, py, pz, u, v, tmpColor);
      colors[idx * 3] = tmpColor.r;
      colors[idx * 3 + 1] = tmpColor.g;
      colors[idx * 3 + 2] = tmpColor.b;
    }
  }

  const indices = [];
  for (let iv = 0; iv < vSegs; iv += 1) {
    for (let iu = 0; iu < uSegs; iu += 1) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  if (closedU) {
    const norm = geo.getAttribute('normal');
    for (let iv = 0; iv <= vSegs; iv += 1) {
      const i0 = iv * cols;
      const i1 = iv * cols + uSegs;
      const nx = norm.getX(i0) + norm.getX(i1);
      const ny = norm.getY(i0) + norm.getY(i1);
      const nz = norm.getZ(i0) + norm.getZ(i1);
      const len = Math.hypot(nx, ny, nz) || 1;
      norm.setXYZ(i0, nx / len, ny / len, nz / len);
      norm.setXYZ(i1, nx / len, ny / len, nz / len);
    }
    norm.needsUpdate = true;
  }

  return geo;
}

function evalCatCoatColor(part, x, y, z, u, v, pal, pattern, outColor) {
  outColor.copy(pal.base);
  const ax = Math.abs(x);

  if (part === 'torso') {
    // Belly and chest bib transition (tuned for sleek torso y∈[0.14..0.31], z∈[-0.185..0.18])
    const bellyFactor = catSmoothstep(0.220, 0.148, y) * catSmoothstep(0.082, 0.012, ax);
    const chestBib = catSmoothstep(0.055, 0.155, z) * catSmoothstep(0.295, 0.180, y) * catSmoothstep(0.068, 0.012, ax);
    const ventral = Math.max(bellyFactor, chestBib * (pattern === 'solid' ? 0.32 : 0.92));

    if (pattern === 'tabby') {
      const wave = Math.sin(z * 54 + Math.sin(y * 30) * 1.15 + ax * 11);
      const stripe = catSmoothstep(0.32, 0.78, wave) * catSmoothstep(0.165, 0.235, y);
      const spine = catSmoothstep(0.036, 0.008, ax) * catSmoothstep(0.245, 0.290, y);
      outColor.lerp(pal.patch, Math.min(0.92, Math.max(stripe * 0.85, spine * 0.9)));
      outColor.lerp(pal.belly, ventral * 0.92);
    } else if (pattern === 'calico') {
      const isDarkBase = pal.baseLum < 0.22;
      if (isDarkBase) {
        const m1 = Math.sin(z * 28 + x * 26 + y * 20) * Math.cos(z * 16 - y * 24);
        const m2 = Math.sin(z * 36 - x * 31 + 1.4) * Math.cos(x * 21 + y * 27);
        outColor.lerp(pal.patch, catSmoothstep(0.12, 0.52, m1) * 0.88);
        outColor.lerp(pal.patch2, catSmoothstep(0.22, 0.62, m2) * 0.82);
        outColor.lerp(pal.belly, ventral * 0.68);
      } else {
        const d1 = Math.hypot((x - 0.048) * 1.15, (y - 0.265) * 1.35, (z + 0.06) * 0.9);
        const d2 = Math.hypot((x + 0.052) * 1.1, (y - 0.258) * 1.25, (z - 0.045) * 0.95);
        const d3 = Math.hypot((x - 0.025) * 1.2, (y - 0.262) * 1.3, (z + 0.145) * 1.2);
        const pOrange = Math.max(catSmoothstep(0.120, 0.082, d1), catSmoothstep(0.085, 0.052, d3));
        const pDark = catSmoothstep(0.112, 0.075, d2);
        outColor.lerp(pal.patch, pOrange * 0.96);
        outColor.lerp(pal.patch2, pDark * 0.96);
        outColor.lerp(pal.belly, ventral * 0.88);
      }
    } else if (pattern === 'cow') {
      const saddle = catSmoothstep(0.205, 0.255, y) * catSmoothstep(0.14, 0.07, z) * catSmoothstep(-0.185, -0.12, z);
      const flankBlob = catSmoothstep(0.095, 0.062, Math.hypot(x - 0.06, (y - 0.23) * 1.3, z + 0.025));
      const rumpSpot = catSmoothstep(0.095, 0.065, Math.hypot(x + 0.036, (y - 0.24) * 1.2, z + 0.125));
      outColor.lerp(pal.patch, Math.min(1, Math.max(saddle, flankBlob, rumpSpot)) * 0.97);
      outColor.lerp(pal.belly, ventral * 0.95);
    } else if (pattern === 'bicolor') {
      const saddle = catSmoothstep(0.21, 0.27, y) * catSmoothstep(0.10, 0.015, z) * catSmoothstep(-0.185, -0.10, z);
      outColor.lerp(pal.patch, saddle * 0.85);
      outColor.lerp(pal.belly, Math.max(ventral, catSmoothstep(0.07, 0.145, z) * 0.88));
    } else if (pattern === 'tuxedo_soft') {
      const dorsal = catSmoothstep(0.22, 0.29, y) * 0.55;
      outColor.lerp(pal.patch, dorsal);
      outColor.lerp(pal.belly, ventral * 0.65);
    } else if (pattern === 'siamese') {
      const toast = catSmoothstep(0.225, 0.30, y) * catSmoothstep(0.07, -0.12, z) * 0.26;
      outColor.lerp(pal.patch, toast);
      outColor.lerp(pal.belly, ventral * 0.55);
    } else {
      outColor.lerp(pal.belly, ventral * 0.40);
    }

    const ao = 0.85 + 0.15 * catSmoothstep(0.13, 0.27, y);
    outColor.multiplyScalar(ao);
  } else if (part === 'head') {
    const muzzleWhite = catSmoothstep(0.034, 0.068, z) * catSmoothstep(0.010, -0.022, y) * catSmoothstep(0.044, 0.014, ax);
    const chinWhite = catSmoothstep(-0.014, -0.044, y) * catSmoothstep(0.018, 0.056, z);

    if (pattern === 'siamese') {
      const maskDist = Math.hypot(x * 1.12, (y + 0.004) * 1.25, (z - 0.060) * 0.95);
      const mask = catSmoothstep(0.078, 0.048, maskDist);
      outColor.lerp(pal.patch, mask * 0.96);
    } else if (pattern === 'bicolor') {
      const blazeHalfWidth = 0.010 + Math.max(0, 0.038 - y) * 0.60;
      const inBlaze = catSmoothstep(blazeHalfWidth + 0.013, blazeHalfWidth - 0.006, ax) * catSmoothstep(0.016, 0.046, z) * catSmoothstep(0.054, 0.020, y);
      const cap = catSmoothstep(-0.015, 0.024, y) * (1 - inBlaze);
      outColor.lerp(pal.patch, cap * 0.92);
      outColor.lerp(pal.belly, Math.max(inBlaze, chinWhite) * 0.92);
    } else if (pattern === 'cow') {
      const blazeHalfWidth = 0.009 + Math.max(0, 0.032 - y) * 0.56;
      const inBlaze = catSmoothstep(blazeHalfWidth + 0.012, blazeHalfWidth - 0.005, ax) * catSmoothstep(0.016, 0.048, z) * catSmoothstep(0.048, 0.014, y);
      const mask = catSmoothstep(-0.004, 0.028, y) * (1 - inBlaze);
      outColor.lerp(pal.patch, mask * 0.97);
      outColor.lerp(pal.belly, Math.max(inBlaze, muzzleWhite, chinWhite) * 0.95);
    } else if (pattern === 'calico') {
      const isDarkBase = pal.baseLum < 0.22;
      if (isDarkBase) {
        const blot = Math.sin(x * 48 + y * 42 + z * 34);
        outColor.lerp(pal.patch, catSmoothstep(0.15, 0.65, blot) * 0.85);
        outColor.lerp(pal.belly, chinWhite * 0.65);
      } else {
        const rightCap = catSmoothstep(0.058, 0.034, Math.hypot(x + 0.032, y - 0.036, z - 0.004));
        const leftCap = catSmoothstep(0.056, 0.033, Math.hypot(x - 0.035, y - 0.030, z + 0.006));
        outColor.lerp(pal.patch, rightCap * 0.95);
        outColor.lerp(pal.patch2, leftCap * 0.95);
        outColor.lerp(pal.belly, Math.max(muzzleWhite, chinWhite) * 0.9);
      }
    } else if (pattern === 'tabby') {
      const crownZone = catSmoothstep(0.016, 0.048, y) * catSmoothstep(0.008, 0.055, z);
      const mStripes = catSmoothstep(0.45, 0.85, Math.cos(ax * 195 - y * 24)) * crownZone;
      const cheekLine = catSmoothstep(0.020, 0.046, ax) * catSmoothstep(0.020, 0.055, z)
        * catSmoothstep(0.65, 0.92, Math.cos((y + 0.004) * 225));
      outColor.lerp(pal.patch, Math.max(mStripes * 0.82, cheekLine * 0.55));
      outColor.lerp(pal.belly, Math.max(muzzleWhite * 0.92, chinWhite * 0.95));
    } else if (pattern === 'tuxedo_soft') {
      outColor.lerp(pal.patch, catSmoothstep(0.020, 0.060, y) * 0.35);
      outColor.lerp(pal.belly, Math.max(muzzleWhite * 0.35, chinWhite * 0.55));
    } else {
      outColor.lerp(pal.belly, chinWhite * 0.35);
    }

    // Subtle baked philtrum & gentle mouth seam shading directly beneath nose (zero floating dark wires)
    const philtrumMask = catSmoothstep(0.0042, 0.0012, ax)
      * catSmoothstep(-0.010, -0.014, y) * catSmoothstep(-0.026, -0.019, y)
      * catSmoothstep(0.058, 0.072, z);
    const mouthY = -0.022 + Math.pow(ax / 0.013, 2) * 0.0022;
    const mouthMask = catSmoothstep(0.015, 0.010, ax)
      * catSmoothstep(0.0032, 0.0008, Math.abs(y - mouthY))
      * catSmoothstep(0.058, 0.070, z);
    const seamDark = Math.max(philtrumMask * 0.55, mouthMask * 0.48);
    if (seamDark > 0.01) {
      outColor.lerp(new THREE.Color('#2a2020'), seamDark);
    }

    const headAo = 0.88 + 0.12 * catSmoothstep(-0.060, 0.036, y);
    outColor.multiplyScalar(headAo);
  } else if (part === 'leg') {
    // v = 0 at top hip/shoulder, v = 1 at bottom paw
    if (pattern === 'siamese') {
      const boot = catSmoothstep(0.32, 0.78, v);
      outColor.lerp(pal.patch, boot * 0.95);
    } else if (pattern === 'bicolor' || pattern === 'cow') {
      const sock = catSmoothstep(0.28, 0.58, v);
      outColor.lerp(pal.belly, sock * 0.95);
    } else if (pattern === 'tabby') {
      const band = catSmoothstep(0.42, 0.82, Math.sin(v * 20)) * catSmoothstep(0.84, 0.58, v);
      outColor.lerp(pal.patch, band * 0.78);
      const paw = catSmoothstep(0.76, 0.94, v);
      outColor.lerp(pal.belly, paw * 0.88);
    } else if (pattern === 'calico') {
      const isDarkBase = pal.baseLum < 0.22;
      if (isDarkBase) {
        outColor.lerp(pal.patch, catSmoothstep(0.55, 0.9, v) * 0.55);
      } else {
        outColor.lerp(pal.belly, catSmoothstep(0.42, 0.82, v) * 0.92);
      }
    } else if (pattern === 'tuxedo_soft') {
      outColor.lerp(pal.belly, catSmoothstep(0.72, 0.95, v) * 0.45);
    }
    const legAo = 0.86 + 0.14 * catSmoothstep(0.0, 0.35, v);
    outColor.multiplyScalar(legAo);
  } else if (part === 'tail') {
    // v = 0 at base, v = 1 at tip
    if (pattern === 'tabby') {
      const ring = catSmoothstep(0.18, 0.72, Math.sin(v * 28));
      const tip = catSmoothstep(0.82, 0.97, v);
      outColor.lerp(pal.patch, Math.max(ring * 0.88, tip * 0.94));
    } else if (pattern === 'siamese' || pattern === 'cow' || pattern === 'bicolor') {
      const pt = catSmoothstep(0.05, 0.28, v);
      outColor.lerp(pal.patch, pt * 0.95);
    } else if (pattern === 'calico') {
      const band1 = catSmoothstep(0.2, 0.45, v) * catSmoothstep(0.72, 0.52, v);
      const tip = catSmoothstep(0.68, 0.88, v);
      outColor.lerp(pal.patch, band1 * 0.92);
      outColor.lerp(pal.patch2, tip * 0.92);
    } else if (pattern === 'tuxedo_soft') {
      outColor.lerp(pal.patch, catSmoothstep(0.35, 0.9, v) * 0.45);
    }
  }
}

// 估算：校园小猫体长约 0.48 米、肩高约 0.28 米（含耳尖高约 0.41 米），严格符合真实猫咪与人类/建筑比例
function buildCatModel(spec) {
  const rigged = createRiggedCatModel(spec);
  if (rigged) return rigged;
  const root = new THREE.Group();
  const pattern = spec.pattern || 'solid';

  const baseColor = new THREE.Color(spec.baseColor || '#e08636');
  const bellyColor = new THREE.Color(spec.bellyColor || '#f7eee2');
  const patchColor = new THREE.Color(spec.patchColor || spec.baseColor || '#b5561a');
  const patch2Color = spec.patch2Color ? new THREE.Color(spec.patch2Color) : patchColor.clone();
  const baseLum = 0.299 * baseColor.r + 0.587 * baseColor.g + 0.114 * baseColor.b;

  // Lift very dark solid coats / Siamese points slightly so facial contours stay readable under ACES tone mapping
  if (baseLum < 0.12) {
    baseColor.lerp(new THREE.Color('#3b3f46'), 0.22);
    bellyColor.lerp(new THREE.Color('#474c54'), 0.22);
  }
  if (pattern === 'siamese') {
    patchColor.lerp(new THREE.Color('#664b3e'), 0.18);
  }
  const pal = { base: baseColor, belly: bellyColor, patch: patchColor, patch2: patch2Color, baseLum };

  // Subtle breed build variation within the shared base model
  const plump = (pattern === 'tuxedo_soft' || (pattern === 'tabby' && spec.personality === 'greedy'))
    ? 1.07
    : pattern === 'siamese'
      ? 0.93
      : 1.0;
  const fluffTail = pattern === 'bicolor' ? 1.28 : pattern === 'tuxedo_soft' ? 1.12 : 1.0;

  const furBump = getCatFurBumpTexture();
  const furMat = applySoftFurSheen(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.90,
      metalness: 0.0,
      bumpMap: furBump,
      bumpScale: 0.0040,
    }),
    0.17,
    baseLum < 0.22 ? '#c4cbd4' : '#fff6e8'
  );

  const earInColor = new THREE.Color(spec.earInner || '#efb3a8');
  const earInMat = new THREE.MeshStandardMaterial({
    color: earInColor,
    roughness: 0.82,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const noseHex = (pattern === 'siamese' || pattern === 'tuxedo_soft' || baseLum < 0.16)
    ? '#3a3030'
    : (pattern === 'tabby' && baseLum < 0.45)
      ? '#a86960'
      : '#eb979a';
  const noseMat = new THREE.MeshStandardMaterial({ color: noseHex, roughness: 0.42, metalness: 0.04 });
  const darkDetailMat = new THREE.MeshStandardMaterial({ color: '#1b1716', roughness: 0.55, metalness: 0.02 });
  const padMat = new THREE.MeshStandardMaterial({ color: baseLum < 0.18 ? '#3a3133' : '#e6a0a5', roughness: 0.72 });

  const eyeTex = getCatEyeTexture(spec.eyeColor || '#3a6838');
  const eyeMat = new THREE.MeshStandardMaterial({
    map: eyeTex,
    roughness: 0.08,
    metalness: 0.04,
  });

  const whiskerMat = new THREE.MeshStandardMaterial({
    color: baseLum < 0.18 ? '#c9c6c0' : '#f4f1ea',
    roughness: 0.55,
    transparent: true,
    opacity: 0.78,
  });

  // 身体组（用于翻转打滚/弹跳）
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // 1. 精雕躯干与上扬弧形颈部（CatmullRom 脊柱放样 + 显式正交标架，法线 100% 朝外无折痕）
  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.214, -0.185), // 臀端
    new THREE.Vector3(0, 0.224, -0.105), // 后胯
    new THREE.Vector3(0, 0.218, 0.0),    // 纤细腰腹
    new THREE.Vector3(0, 0.232, 0.108),  // 饱满肩胸
    new THREE.Vector3(0, 0.270, 0.156),  // 挺拔颈中
    new THREE.Vector3(0, 0.305, 0.178),  // 颅底衔接
  ]);
  const spineSegs = 30;
  const spinePts = spineCurve.getPoints(spineSegs);
  const spineRight = new THREE.Vector3(1, 0, 0);
  const spineUps = spinePts.map((_, i) => {
    const tang = spineCurve.getTangent(i / spineSegs).normalize();
    return new THREE.Vector3().crossVectors(tang, spineRight).normalize();
  });

  const torsoGeo = buildCatLoftedGeometry(
    36,
    spineSegs,
    true,
    (u, v) => {
      const idx = Math.min(spineSegs, Math.round(v * spineSegs));
      const p = spinePts[idx];
      const U = spineUps[idx];
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      let rx;
      let ry;
      if (v < 0.74) {
        const s = v / 0.74;
        const rumpCap = catSmoothstep(0.0, 0.15, s);
        const waistDip = Math.exp(-Math.pow((s - 0.46) / 0.22, 2));
        const chestFull = Math.exp(-Math.pow((s - 0.86) / 0.20, 2));
        const haunchFull = Math.exp(-Math.pow((s - 0.18) / 0.17, 2));
        rx = (0.068 + 0.011 * haunchFull - 0.008 * waistDip + 0.009 * chestFull) * plump * Math.pow(rumpCap, 0.48);
        ry = (0.066 + 0.010 * haunchFull - 0.007 * waistDip + 0.012 * chestFull) * plump * Math.pow(rumpCap, 0.48);
        if (v === 0) {
          rx = 0.002;
          ry = 0.002;
        }
      } else {
        const ns = (v - 0.74) / 0.26;
        const cap = v === 1 ? 0.12 : 1.0;
        rx = (0.066 * (1 - ns * 0.34) * plump) * cap;
        ry = (0.068 * (1 - ns * 0.32) * plump) * cap;
      }

      let xOff = -sinT * rx;
      let uOff = cosT * ry;
      if (cosT > 0) {
        xOff *= 1.0 - 0.10 * cosT * cosT;
      } else {
        const chestSoft = Math.exp(-Math.pow((v - 0.70) / 0.10, 2)) * 0.008;
        uOff += cosT * chestSoft;
        xOff *= 1.0 - 0.08 * cosT * cosT;
      }
      return [
        p.x + xOff,
        p.y + U.y * uOff,
        p.z + U.z * uOff,
      ];
    },
    (px, py, pz, u, v, c) => evalCatCoatColor('torso', px, py, pz, u, v, pal, pattern, c)
  );
  const torsoMesh = new THREE.Mesh(torsoGeo, furMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyPivot.add(torsoMesh);

  // 2. 精雕心形圆润猫头枢轴（去除所有拼贴圆球/黑圈/悬空胡线，回归真实优雅家猫轮廓）
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.306, 0.182);
  bodyPivot.add(headPivot);

  const headGeo = buildCatLoftedGeometry(
    36,
    28,
    true,
    (u, v) => {
      const theta = u * Math.PI * 2;
      const phi = (v - 0.5) * Math.PI;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      const rx = 0.068 * plump;
      const ry = 0.064 * (0.98 + 0.02 * plump);
      const rz = 0.066;

      let x = sinT * cosP * rx;
      let y = sinP * ry;
      let z = cosT * cosP * rz;

      // 柔和饱满腮颊向下收窄至精致下巴，形成经典家猫圆润心形脸
      const cheekMask = Math.exp(-Math.pow((Math.abs(sinT) - 0.72) / 0.36, 2))
        * Math.exp(-Math.pow((sinP + 0.24) / 0.38, 2))
        * catSmoothstep(-0.25, 0.65, cosT);
      x *= 1 + cheekMask * (0.11 * plump);
      y -= cheekMask * 0.003;

      // 轻微柔平双耳间额顶
      if (sinP > 0.60) {
        y -= (sinP - 0.60) * 0.007;
      }

      // 短巧秀气吻部 + 柔和胡须垫
      const snoutMask = Math.pow(Math.max(0, cosT), 3.6) * Math.exp(-Math.pow((sinP + 0.18) / 0.34, 2));
      z += snoutMask * 0.019;
      x *= 1 - snoutMask * 0.20;

      const padL = Math.exp(-Math.pow((x - 0.014) / 0.013, 2) - Math.pow((y + 0.018) / 0.012, 2)) * catSmoothstep(0.55, 0.95, cosT);
      const padR = Math.exp(-Math.pow((x + 0.014) / 0.013, 2) - Math.pow((y + 0.018) / 0.012, 2)) * catSmoothstep(0.55, 0.95, cosT);
      z += (padL + padR) * 0.0085;

      const chinMask = Math.pow(Math.max(0, cosT), 2.6) * Math.exp(-Math.pow((sinP + 0.50) / 0.22, 2));
      z += chinMask * 0.008;
      y -= chinMask * 0.002;

      const noseBridge = Math.pow(Math.max(0, cosT), 7) * Math.exp(-Math.pow((sinP - 0.02) / 0.18, 2));
      z += noseBridge * 0.0065;

      // 柔和眼窝凹陷，使杏仁猫眼自然嵌合颅骨
      const eyeL = Math.exp(-Math.pow((x - 0.0285) / 0.016, 2) - Math.pow((y - 0.0075) / 0.014, 2)) * catSmoothstep(0.45, 0.88, cosT);
      const eyeR = Math.exp(-Math.pow((x + 0.0285) / 0.016, 2) - Math.pow((y - 0.0075) / 0.014, 2)) * catSmoothstep(0.45, 0.88, cosT);
      z -= (eyeL + eyeR) * 0.0075;

      return [x, y, z];
    },
    (px, py, pz, u, v, c) => evalCatCoatColor('head', px, py, pz, u, v, pal, pattern, c)
  );
  const headMesh = new THREE.Mesh(headGeo, furMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headPivot.add(headMesh);

  // 2a. 宽基圆尖立体杯状双耳（根部埋入颅骨无缝衔接）
  const earOuterMatForSide = (side) => {
    let col = pal.base.clone();
    if (pattern === 'siamese' || pattern === 'cow' || pattern === 'bicolor') {
      col = pal.patch.clone();
    } else if (pattern === 'calico' && pal.baseLum >= 0.22) {
      col = side < 0 ? pal.patch.clone() : pal.patch2.clone();
    } else if (pattern === 'tabby' || pattern === 'tuxedo_soft') {
      col = pal.base.clone().lerp(pal.patch, 0.42);
    }
    return applySoftFurSheen(
      new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.90,
        metalness: 0.0,
        bumpMap: furBump,
        bumpScale: 0.0032,
        side: THREE.DoubleSide,
      }),
      0.16,
      '#fff5e6'
    );
  };

  // 部分校园常驻亲人猫佩戴贴合颈项的小项圈与金色微铃铛
  const idHash = [...String(spec.id || '')].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  if (spec.collarColor || idHash % 2 === 0) {
    const collarPalette = ['#c94c4c', '#3d7a8c', '#4c8c64', '#d48d3a', '#7c5ca8'];
    const cHex = spec.collarColor || collarPalette[idHash % collarPalette.length];
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.046 * plump, 0.0065, 8, 20),
      new THREE.MeshStandardMaterial({ color: cHex, roughness: 0.62 })
    );
    collar.position.set(0, 0.266, 0.156);
    collar.rotation.x = Math.PI * 0.5 + 0.42;
    const bell = new THREE.Mesh(
      new THREE.SphereGeometry(0.0095, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#ecc048', roughness: 0.25, metalness: 0.72, emissive: '#382805', emissiveIntensity: 0.2 })
    );
    bell.position.set(0, 0.232, 0.190);
    bodyPivot.add(collar, bell);
  }

  const earPivots = [];
  for (const side of [-1, 1]) {
    const earGrp = new THREE.Group();
    earGrp.position.set(side * 0.040 * plump, 0.045, -0.004);
    earGrp.rotation.set(0.08, side * 0.22, -side * 0.20);
    earGrp.userData.baseRotZ = -side * 0.20;

    const outerEarGeo = buildCatLoftedGeometry(
      14,
      10,
      false,
      (u, v) => {
        const angle = (u - 0.5) * Math.PI * 1.12;
        const widthTaper = Math.pow(1 - v, 0.68);
        const w = 0.029 * widthTaper + 0.0028;
        const depth = 0.019 * widthTaper;
        const h = -0.008 + v * 0.070;
        const px = Math.sin(angle) * w;
        const pz = -Math.cos(angle) * depth + 0.005 * v;
        const py = h - Math.pow(Math.abs(u - 0.5) * 2, 2) * 0.006 * (1 - v);
        return [px, py, pz];
      },
      (px, py, pz, u, v, c) => c.set('#ffffff')
    );
    const outerEar = new THREE.Mesh(outerEarGeo, earOuterMatForSide(side));
    outerEar.castShadow = true;
    earGrp.add(outerEar);

    const innerEarGeo = buildCatLoftedGeometry(
      10,
      8,
      false,
      (u, v) => {
        const angle = (u - 0.5) * Math.PI * 0.88;
        const widthTaper = Math.pow(1 - v, 0.74);
        const w = 0.020 * widthTaper + 0.0018;
        const depth = 0.012 * widthTaper;
        const h = 0.002 + v * 0.052;
        const px = Math.sin(angle) * w;
        const pz = -Math.cos(angle) * depth + 0.003 + 0.005 * v;
        return [px, h, pz];
      },
      (px, py, pz, u, v, c) => c.set('#ffffff')
    );
    const innerEar = new THREE.Mesh(innerEarGeo, earInMat);
    earGrp.add(innerEar);

    headPivot.add(earGrp);
    earPivots.push(earGrp);
  }

  // 2b. 灵动杏仁光泽猫眼（缩放式无破面眨眼，彻底告别泳镜黑环与额头穿模眼盖）
  const eyeRadius = 0.0168;
  const eyeGeo = new THREE.SphereGeometry(eyeRadius, 18, 14);
  {
    const posAttr = eyeGeo.getAttribute('position');
    const uvAttr = eyeGeo.getAttribute('uv');
    for (let i = 0; i < posAttr.count; i += 1) {
      const ex = posAttr.getX(i);
      const ey = posAttr.getY(i);
      const ez = posAttr.getZ(i);
      if (ez >= -0.002) {
        const u = Math.max(0.02, Math.min(0.98, 0.5 + (ex / eyeRadius) * 0.52));
        const v = Math.max(0.02, Math.min(0.98, 0.5 + (ey / eyeRadius) * 0.52));
        uvAttr.setXY(i, u, v);
      } else {
        uvAttr.setXY(i, 0.02, 0.02);
      }
    }
    uvAttr.needsUpdate = true;
  }
  const eyelids = [];
  for (const side of [-1, 1]) {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(side * 0.0285, 0.0075, 0.0545);
    eyeGrp.rotation.set(-0.04, side * 0.25, side * 0.09);
    eyeGrp.userData.isScaleLid = true;

    const eyeball = new THREE.Mesh(eyeGeo, eyeMat);
    eyeball.scale.set(1.10, 0.92, 0.65);
    eyeGrp.add(eyeball);

    eyelids.push(eyeGrp);
    headPivot.add(eyeGrp);
  }

  // 2c. 精致贴面小三角鼻头（人中与微笑嘴线已烘焙进面部顶点色，干净自然零浮线）
  const noseGrp = new THREE.Group();
  noseGrp.position.set(0, -0.009, 0.081);
  const noseTop = new THREE.Mesh(new THREE.SphereGeometry(0.0082, 12, 10), noseMat);
  noseTop.scale.set(1.18, 0.72, 0.65);
  const noseTip = new THREE.Mesh(new THREE.ConeGeometry(0.0068, 0.0085, 8), noseMat);
  noseTip.rotation.x = Math.PI;
  noseTip.position.set(0, -0.0038, -0.0005);
  noseGrp.add(noseTop, noseTip);
  headPivot.add(noseGrp);

  // 2d. 根部埋入胡须垫的纤细胡须（左右各 3 根）
  const whiskerGeo = new THREE.CylinderGeometry(0.00045, 0.0009, 0.054, 5);
  whiskerGeo.translate(0, 0.027, 0);
  for (const side of [-1, 1]) {
    for (let w = 0; w < 3; w += 1) {
      const whisk = new THREE.Mesh(whiskerGeo, whiskerMat);
      whisk.position.set(side * 0.024, -0.015 + (w - 1) * 0.0032, 0.068 - Math.abs(w - 1) * 0.002);
      whisk.rotation.z = -side * (Math.PI / 2 + (w - 1) * 0.14 + 0.06);
      whisk.rotation.y = -side * (0.28 + w * 0.06);
      headPivot.add(whisk);
    }
  }

  // 3. 纤细柔韧四肢与紧凑猫爪（保持 legs = [前右, 前左, 后右, 后左] 索引顺序）
  const buildLegMesh = (isHind) => {
    const legGeo = buildCatLoftedGeometry(
      14,
      16,
      true,
      (u, v) => {
        const theta = u * Math.PI * 2;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        const y = 0.048 - v * 0.220;
        let cz;
        let rx;
        let rz;

        if (!isHind) {
          cz = 0.005 * Math.sin(v * Math.PI) + 0.016 * catSmoothstep(0.82, 1.0, v);
          const pawSpread = catSmoothstep(0.84, 0.98, v);
          rx = (0.024 * (1 - 0.34 * v) + 0.004 * pawSpread) * plump;
          rz = (0.027 * (1 - 0.34 * v) + 0.010 * pawSpread) * plump;
        } else {
          const thigh = Math.exp(-Math.pow((v - 0.18) / 0.22, 2));
          const hock = Math.exp(-Math.pow((v - 0.62) / 0.18, 2));
          const pawSpread = catSmoothstep(0.85, 0.98, v);
          cz = 0.020 * thigh - 0.026 * hock + 0.015 * pawSpread;
          rx = (0.029 * (1 - 0.44 * v) + 0.007 * thigh + 0.004 * pawSpread) * plump;
          rz = (0.036 * (1 - 0.46 * v) + 0.014 * thigh + 0.010 * pawSpread) * plump;
        }

        if (v === 0) {
          rx *= 0.78;
          rz *= 0.78;
        } else if (v === 1) {
          rx *= 0.68;
          rz *= 0.68;
        }

        return [-sinT * rx, y, cz + cosT * rz];
      },
      (px, py, pz, u, v, c) => evalCatCoatColor('leg', px, py, pz, u, v, pal, pattern, c)
    );
    const mesh = new THREE.Mesh(legGeo, furMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const legs = [];
  const toeGeo = new THREE.SphereGeometry(0.006, 8, 6);
  const padGeo = new THREE.SphereGeometry(0.0085, 8, 6);
  const legSpecs = [
    { x: -0.044 * plump, y: 0.171, z: 0.105, hind: false },
    { x: 0.044 * plump, y: 0.171, z: 0.105, hind: false },
    { x: -0.046 * plump, y: 0.171, z: -0.108, hind: true },
    { x: 0.046 * plump, y: 0.171, z: -0.108, hind: true },
  ];
  for (const ls of legSpecs) {
    const legPivot = new THREE.Group();
    legPivot.position.set(ls.x, ls.y, ls.z);
    const legMesh = buildLegMesh(ls.hind);
    legPivot.add(legMesh);

    const pawZ = ls.hind ? 0.021 : 0.023;
    const pawColor = (pattern === 'siamese')
      ? pal.patch
      : (pattern === 'cow' || pattern === 'bicolor' || pattern === 'tabby')
        ? pal.belly
        : pal.base;
    const toeMat = new THREE.MeshStandardMaterial({ color: pawColor, roughness: 0.88 });
    for (const tx of [-0.008, 0, 0.008]) {
      const toe = new THREE.Mesh(toeGeo, toeMat);
      toe.scale.set(0.95, 0.72, 1.15);
      toe.position.set(tx, -0.165, pawZ + (tx === 0 ? 0.003 : 0));
      legPivot.add(toe);
    }
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.scale.set(1.12, 0.34, 1.12);
    pad.position.set(0, -0.170, pawZ - 0.008);
    legPivot.add(pad);

    bodyPivot.add(legPivot);
    legs.push(legPivot);
  }

  // 4. 优雅高翘问号形猫尾（显式正交标架，纤细流畅）
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.236, -0.168);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0.014),
    new THREE.Vector3(0, 0.028, -0.068),
    new THREE.Vector3(0, 0.112, -0.132),
    new THREE.Vector3(0, 0.205, -0.145),
    new THREE.Vector3(0, 0.250, -0.102),
  ]);
  const tailSegs = 18;
  const tailPoints = tailCurve.getPoints(tailSegs);
  const tailRight = new THREE.Vector3(1, 0, 0);
  const tailUps = [];
  for (let i = 0; i <= tailSegs; i += 1) {
    const tang = tailCurve.getTangent(i / tailSegs).normalize();
    tailUps.push(new THREE.Vector3().crossVectors(tang, tailRight).normalize());
  }
  const tailGeo = buildCatLoftedGeometry(
    12,
    tailSegs,
    true,
    (u, v) => {
      const idx = Math.min(tailSegs, Math.round(v * tailSegs));
      const p = tailPoints[idx];
      const U = tailUps[idx];
      const theta = u * Math.PI * 2;
      const tipCap = v === 1 ? 0.16 : 1.0;
      const r = (0.0185 * (1 - 0.30 * v) + 0.0025 * Math.sin(v * Math.PI)) * fluffTail * tipCap;
      const ox = Math.cos(theta) * r;
      const oy = Math.sin(theta) * U.y * r;
      const oz = Math.sin(theta) * U.z * r;
      return [p.x + ox, p.y + oy, p.z + oz];
    },
    (px, py, pz, u, v, c) => evalCatCoatColor('tail', px, py, pz, u, v, pal, pattern, c)
  );
  const tailMesh = new THREE.Mesh(tailGeo, furMat);
  tailMesh.castShadow = true;
  tailPivot.add(tailMesh);
  bodyPivot.add(tailPivot);

  // 脚下柔和接地阴影椭圆（增强草地与石板上的贴地实感）
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36 * plump, 0.54),
    new THREE.MeshBasicMaterial({
      map: getCatShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.012, 0.01);
  root.add(shadowPlane);

  // 脚下浅影标识环（便于远距离发现并保持真实体量）
  const ringGeo = new THREE.RingGeometry(0.25, 0.32, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const haloRing = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({ color: '#f3a655', transparent: true, opacity: 0.32, depthWrite: false })
  );
  haloRing.position.y = 0.025;
  root.add(haloRing);

  // 隐形宽容拾取碰撞球（方便在 2.5D 视角下点击小猫）
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 8, 8),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitMesh.position.y = 0.4;
  root.add(hitMesh);

  return { root, bodyPivot, headPivot, tailPivot, legs, haloRing, hitMesh, eyelids, earPivots };
}

// 估算：校园路人身高约 1.68–1.76 米，肩宽约 0.44 米，严格对照 3.6 米层高与门洞比例
// 跨校区共享的路人通用部件材质缓存（按色号/独立键复用并标记 shared，切校区不再重复创建）：
// 只缓存运行期不会被改色的部件；皮肤/上衣会被受击、减速、丧尸化逻辑改色，发光眼会按丧尸类型变色，仍保持每人独立。
const sharedPedMatCache = new Map();
function getSharedPedMat(key, factory) {
  if (sharedPedMatCache.has(key)) return sharedPedMatCache.get(key);
  const mat = factory();
  if (!mat.userData) mat.userData = {};
  mat.userData.shared = true;
  sharedPedMatCache.set(key, mat);
  return mat;
}
function getSharedPedInvisibleMat() {
  return getSharedPedMat('ped_hit_invisible', () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
}

function buildPedestrianModel(roleSpec, scaleH = 1.0) {
  const root = new THREE.Group();

  // 皮肤与上衣会在受击/减速/丧尸化时改色，保留独立实例；发色/裤色/鞋等静态部件按色号共享
  const skinMat = new THREE.MeshStandardMaterial({ color: '#ecc4a4', roughness: 0.78 });
  const hairMat = getSharedPedMat(`ped_hair|${roleSpec.hair}`, () => new THREE.MeshStandardMaterial({ color: roleSpec.hair, roughness: 0.85 }));
  const shirtMat = new THREE.MeshStandardMaterial({ color: roleSpec.shirt, roughness: 0.82 });
  const pantsMat = getSharedPedMat(`ped_pants|${roleSpec.pants}`, () => new THREE.MeshStandardMaterial({ color: roleSpec.pants, roughness: 0.86 }));
  const shoeMat = getSharedPedMat('ped_shoe', () => new THREE.MeshStandardMaterial({ color: '#272a2e', roughness: 0.9 }));

  const body = new THREE.Group();
  body.scale.setScalar(scaleH);
  root.add(body);

  // 腿部（可交替摆动）
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.095, 0.78, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.095, 0.78, 0);
  for (const legGrp of [leftLeg, rightLeg]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.72, 0.14), pantsMat);
    leg.position.y = -0.36;
    leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.07, 0.21), shoeMat);
    shoe.position.set(0, -0.745, 0.03);
    legGrp.add(leg, shoe);
    body.add(legGrp);
  }

  // 躯干
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.56, 0.22), shirtMat);
  torso.position.y = 1.06;
  torso.castShadow = true;
  body.add(torso);

  // 随身双肩包或抱书本
  if (roleSpec.prop === 'bag') {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.36, 0.14),
      getSharedPedMat('ped_pack', () => new THREE.MeshStandardMaterial({ color: '#394652', roughness: 0.85 }))
    );
    pack.position.set(0, 1.08, -0.17);
    pack.castShadow = true;
    body.add(pack);
  } else if (roleSpec.prop === 'book') {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.06, 0.18),
      getSharedPedMat('ped_book', () => new THREE.MeshStandardMaterial({ color: '#d8cfc0', roughness: 0.75 }))
    );
    book.position.set(0.18, 0.98, 0.14);
    body.add(book);
  }

  // 手臂（可摆动或挥手致意）
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.24, 1.30, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.24, 1.30, 0);
  for (const armGrp of [leftArm, rightArm]) {
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.44, 0.11), shirtMat);
    sleeve.position.y = -0.22;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 7, 7), skinMat);
    hand.position.y = -0.47;
    armGrp.add(sleeve, hand);
    body.add(armGrp);
  }

  // 头部与头发
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 12), skinMat);
  head.position.y = 1.50;
  head.castShadow = true;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.set(0, 1.515, -0.01);
  body.add(head, hair);

  // 末日模式丧尸发光红眼（平时隐藏）
  const zEyeMat = new THREE.MeshBasicMaterial({ color: '#ff3428' });
  const zombieEyes = [];
  for (const ex of [-0.046, 0.046]) {
    const ze = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), zEyeMat);
    ze.position.set(ex, 1.515, 0.114);
    ze.visible = false;
    body.add(ze);
    zombieEyes.push(ze);
  }

  // 重装巨汉肩甲（平时隐藏）
  const bruteArmor = new THREE.Group();
  const armorMat = getSharedPedMat('ped_armor', () => new THREE.MeshStandardMaterial({ color: '#4c262b', roughness: 0.55, metalness: 0.45 }));
  for (const sx of [-0.27, 0.27]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.20, 0.24), armorMat);
    pad.position.set(sx, 1.33, 0);
    pad.rotation.z = sx < 0 ? 0.18 : -0.18;
    bruteArmor.add(pad);
  }
  bruteArmor.visible = false;
  body.add(bruteArmor);

  // 毒爆体荧光囊泡（平时隐藏）
  const bomberSacs = new THREE.Group();
  const sacMat = getSharedPedMat('ped_sac', () => new THREE.MeshStandardMaterial({
    color: '#9ce635',
    emissive: '#64c81e',
    emissiveIntensity: 0.85,
    roughness: 0.35,
  }));
  for (const [bx, by, bz, r] of [[-0.12, 1.15, 0.12, 0.11], [0.13, 1.02, 0.10, 0.10], [0, 1.12, -0.14, 0.14]]) {
    const sac = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), sacMat);
    sac.position.set(bx, by, bz);
    bomberSacs.add(sac);
  }
  bomberSacs.visible = false;
  body.add(bomberSacs);

  // FPS 射击专用部位判定体（头部暴击 + 躯干命中）
  const hitMat = getSharedPedInvisibleMat();
  const zombieBodyHit = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.30, 1.25, 8), hitMat);
  zombieBodyHit.position.y = 0.72;
  const zombieHeadHit = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), hitMat);
  zombieHeadHit.position.y = 1.52;
  body.add(zombieBodyHit, zombieHeadHit);

  // 隐形拾取盒（方便在 2.5D 俯视点击）
  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.65, 2.0, 8),
    getSharedPedInvisibleMat()
  );
  hitMesh.position.y = 1.0;
  root.add(hitMesh);

  return {
    root,
    body,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    hitMesh,
    skinMat,
    shirtMat,
    zEyeMat,
    origSkin: '#ecc4a4',
    origShirt: roleSpec.shirt,
    origScale: scaleH,
    zombieEyes,
    bruteArmor,
    bomberSacs,
    zombieBodyHit,
    zombieHeadHit,
  };
}

// 3D 漂浮表情气泡（投喂或互动后在头顶短暂浮现，不常驻污染视野）
function createMoodSprite(text, bgColor = 'rgba(28, 46, 52, 0.88)', width = 2.1) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 56, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.font = '700 28px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillStyle = '#fff9ee';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 37, 218);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(width, width * (72 / 256), 1);
  sp.renderOrder = 22;
  return sp;
}

export async function createCampusLife(parentGroup, data, pickables, bounds = null, bridges = [], options = {}) {
  const lifeGroup = new THREE.Group();
  lifeGroup.name = '校园生态与萌宠';
  parentGroup.add(lifeGroup);

  const boundaryRing = (data.校园边界 && data.校园边界[0]?.轮廓) || [];
  const waterRings = (data.水系 || []).map((w) => w.轮廓);
  const defaultSpawn = data.元信息?.默认出生点 || [bounds?.cx || 0, bounds?.cz || 0];

  // 构建不可穿行建筑与立面障碍碰撞盒：
  // 1) 允许穿行拱洞建筑（如 015老化学馆 20顶点）拆为主楼 + 东西翼楼，保留连廊拱洞穿行
  // 2) 外挑门廊台阶与抬高草坪由 data.额外障碍 数据驱动
  const solidPolys = [];
  const buildCorridorPierPolys = (leftTop, leftBot, rightTop, rightBot, archClearW) => {
    const lx = (leftTop[0] + leftBot[0]) * 0.5;
    const lz = (leftTop[1] + leftBot[1]) * 0.5;
    const rx = (rightTop[0] + rightBot[0]) * 0.5;
    const rz = (rightTop[1] + rightBot[1]) * 0.5;
    const dx = rx - lx;
    const dz = rz - lz;
    const rawSpanW = Math.hypot(dx, dz);
    if (rawSpanW <= 1e-4) return [];
    const spanW = rawSpanW + 0.6;
    const spanD = Math.min(
      Math.hypot(leftBot[0] - leftTop[0], leftBot[1] - leftTop[1]),
      Math.hypot(rightBot[0] - rightTop[0], rightBot[1] - rightTop[1])
    );
    const hw = spanW * 0.5;
    const aw = Math.min(archClearW, rawSpanW - 1.8) * 0.5;
    const hd = spanD * 0.5;
    const cx = (lx + rx) * 0.5;
    const cz = (lz + rz) * 0.5;
    const ux = dx / rawSpanW;
    const uz = dz / rawSpanW;
    const toWorld = (lx0, lz0) => [cx + lx0 * ux - lz0 * uz, cz + lx0 * uz + lz0 * ux];
    return [
      [toWorld(-hw, -hd), toWorld(-aw, -hd), toWorld(-aw, hd), toWorld(-hw, hd)],
      [toWorld(aw, -hd), toWorld(hw, -hd), toWorld(hw, hd), toWorld(aw, hd)],
    ];
  };
  let hasShouxi008Split = false;
  for (const b of data.建筑 || []) {
    const r = b.轮廓;
    if (b.允许穿行拱洞 && r && r.length === 20) {
      solidPolys.push([r[0], r[1], r[10], r[11]]);
      solidPolys.push([r[16], r[17], r[18], r[13], r[14], r[15]]);
      solidPolys.push([r[4], r[5], r[6], r[7], r[8], r[3]]);
      // 同步加入东西二层连廊圆拱两侧实体墩柱，避免穿墩而保留拱洞净空可通行
      solidPolys.push(...buildCorridorPierPolys(r[18], r[13], r[19], r[12], 8.2));
      solidPolys.push(...buildCorridorPierPolys(r[2], r[9], r[3], r[8], 7.2));
    } else if (b.名称 && b.名称.includes('008教学楼') && r && r.length === 35) {
      // 拆分瘦西湖 008教学楼 北翼与南翼，保留中部三层架空连廊中央两跨（Z ∈ [194.8, 210.2]）畅通穿行
      hasShouxi008Split = true;
      solidPolys.push(r.slice(0, 8).concat(r.slice(26, 35)));
      solidPolys.push(r.slice(8, 26).concat([[-48.25, 219.19]]));
      // 东广场松树景石花坛 + 西庭院灰石地库出口亭 + 1F 外跨玻璃护栏
      solidPolys.push([[-39.6, 200.1], [-33.4, 200.1], [-33.4, 203.9], [-39.6, 203.9]]);
      solidPolys.push([[-127.8, 202.1], [-122.2, 202.1], [-122.2, 205.9], [-127.8, 205.9]]);
      solidPolys.push([[-55.7, 187.1], [-55.1, 187.1], [-55.1, 193.9], [-55.7, 193.9]]);
      solidPolys.push([[-49.0, 187.1], [-48.4, 187.1], [-48.4, 193.9], [-49.0, 193.9]]);
      solidPolys.push([[-55.7, 211.1], [-55.1, 211.1], [-55.1, 217.9], [-55.7, 217.9]]);
      solidPolys.push([[-49.0, 211.1], [-48.4, 211.1], [-48.4, 217.9], [-49.0, 217.9]]);
    } else if (r && r.length >= 3) {
      solidPolys.push(r);
    }
  }
  for (const g of data.地下车库出入口 || []) {
    if (g.轮廓 && g.轮廓.length >= 3) solidPolys.push(g.轮廓);
  }
  for (const extraPoly of data.额外障碍 || []) {
    if (Array.isArray(extraPoly) && extraPoly.length >= 3) solidPolys.push(extraPoly);
  }

  const solidCircles = [];
  if (hasShouxi008Split) {
    // 10 根架空连廊方柱、3 座西庭院地面采光天窗、地库排风井与 1F 外跨护栏端柱
    for (const cz of [186.8, 194.2, 202.5, 210.8, 218.2]) {
      for (const cx of [-55.35, -48.75]) solidCircles.push([cx, cz, 0.55]);
    }
    solidCircles.push([-76.5, 196.5, 2.8], [-64.5, 197.5, 2.8], [-105.0, 192.5, 2.7]);
    solidCircles.push([-106.8, 215.5, 1.4]);
    solidCircles.push([-55.4, 190.5, 0.5], [-48.7, 190.5, 0.5], [-55.4, 214.5, 0.5], [-48.7, 214.5, 0.5]);
  }
  for (const t of data.名木古树 || []) {
    if (t.位置) solidCircles.push([t.位置[0], t.位置[1], 2.8]);
  }
  for (const l of data.地标 || []) {
    if ((l.类型 === 'statue' || l.类型 === 'cauldron' || l.类型 === 'motto_stone' || l.类型 === 'abstract_sculpture' || l.类型 === 'eternal_song') && l.位置) {
      const r = l.类型 === 'abstract_sculpture' ? 4.8 : l.类型 === 'motto_stone' && data.元信息?.校区id === 'hehuachi' ? 4.9 : l.类型 === 'eternal_song' ? 3.2 : 2.9;
      solidCircles.push([l.位置[0], l.位置[1], r]);
    }
  }
  // 2027-01-01 补漏：亭、廊、铜像、书法雕塑地标按 environment.js / statues.js 的模型尺寸与偏移登记估算碰撞圆（每项 1–4 圆）
  for (const l of data.地标 || []) {
    if (!l.位置) continue;
    const [lx, lz] = l.位置;
    if (l.类型 === 'pavilion_yangshi') {
      // 瘦西湖仰师亭：六角石台基外接半径约 4.0m
      solidCircles.push([lx, lz, 3.9]);
    } else if (l.类型 === 'pavilion_touhong') {
      // 瘦西湖透红亭：亭台组整体偏移 (-8.2, +6.5)（见 environment.js）；8.8×6.0m 平台 + 东侧引桥
      const px = lx - 8.2;
      const pz = lz + 6.5;
      solidCircles.push([px - 2.4, pz, 2.9], [px + 1.5, pz, 2.9], [px + 5.4, pz, 1.7]);
    } else if (l.类型 === 'pavilion_lake') {
      const nm = l.名称 || '';
      if (nm.includes('思源亭') || nm.includes('春晖亭')) {
        // 扬子津思源亭 / 春晖亭：5.6m 见方石台基（四角双圆覆盖）
        solidCircles.push(
          [lx - 1.35, lz - 1.35, 2.0], [lx + 1.35, lz - 1.35, 2.0],
          [lx - 1.35, lz + 1.35, 2.0], [lx + 1.35, lz + 1.35, 2.0]
        );
      } else {
        // 江阳路南湖心亭：开放式六角凉亭，仅对 6 根朱红柱与 4 面石坐凳（北/东/西）及岛缘太湖石设碰撞，南向双桥与登亭石阶完全畅通可步入亭内
        const colR = 2.62;
        for (let ci = 0; ci < 6; ci += 1) {
          const a = (ci * Math.PI) / 3;
          solidCircles.push([lx + Math.sin(a) * colR, lz + Math.cos(a) * colR, 0.19]);
        }
        for (const bi of [1, 2, 3, 4]) {
          const a0 = (bi * Math.PI) / 3;
          const a1 = ((bi + 1) * Math.PI) / 3;
          const mx = (Math.sin(a0) + Math.sin(a1)) * 0.5 * colR * 0.96;
          const mz = (Math.cos(a0) + Math.cos(a1)) * 0.5 * colR * 0.96;
          solidCircles.push([lx + mx, lz + mz, 0.48]);
        }
        for (const [rx, rz, rr] of [[-5.6, 0.4, 1.05], [5.5, 0.3, 1.0], [-3.8, -4.3, 1.1], [3.9, -3.8, 1.0], [0.0, -5.2, 0.95]]) {
          solidCircles.push([lx + rx, lz + rz, rr]);
        }
      }
    } else if (l.类型 === 'pergola') {
      // 瘦西湖紫藤长廊：沿局部 Z 轴延展（长度 28m、宽约 3.6m），按旋转角排 4 圆
      const len = Number(l.长度) || 28;
      const ry = l.旋转 ?? -0.58;
      const s = Math.sin(ry);
      const c = Math.cos(ry);
      for (const off of [-0.375, -0.125, 0.125, 0.375]) solidCircles.push([lx + s * off * len, lz + c * off * len, 2.1]);
    } else if (l.类型 === 'jyn_marx_engels') {
      // 江阳路南马恩铜像：5.0×3.2m 花岗岩台基沿本地 X 展开，按朝向排 2 圆
      const ry = ((l.朝向度 || 0) * Math.PI) / 180;
      const c = Math.cos(ry);
      const s = Math.sin(ry);
      for (const off of [-1.25, 1.25]) solidCircles.push([lx + off * c, lz - off * s, 1.6]);
    } else if (l.类型 === 'yzj_calligraphy_sculpture') {
      // 扬子津朗月湖书法雕塑：1.14m 方墩基座 + 环带本体
      solidCircles.push([lx, lz, 1.0]);
    }
  }
  for (const g of data.校门 || []) {
    if (g.类型 === 'main_gate' && g.位置) {
      const [gx, gz] = g.位置;
      const yaw = (-(g.朝向度 || 0) * Math.PI) / 180;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      // 同步登记南门居中安全岛与左右实体门墩碰撞圆（保持两侧 6.8m 双向车道宽敞通行）
      for (const [lx, lz, cr] of [[0, -1.1, 1.35], [-11.15, 0, 2.5], [11.15, 0, 2.5]]) {
        solidCircles.push([gx + lx * cosY + lz * sinY, gz - lx * sinY + lz * cosY, cr]);
      }
    } else if (g.类型 === 'shouxi_west1_gate' && g.位置) {
      const [gx, gz] = g.位置;
      const yaw = (-(g.朝向度 || 0) * Math.PI) / 180;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      for (const [lx, lz, cr] of [[-8.0, -0.4, 2.2], [-3.05, -0.25, 0.32], [4.85, -0.25, 0.32], [7.2, 0.2, 0.9], [10.0, 0.2, 0.9], [12.8, 0.2, 0.9]]) {
        solidCircles.push([gx + lx * cosY + lz * sinY, gz - lx * sinY + lz * cosY, cr]);
      }
    } else if (g.类型 === 'shouxi_west2_gate' && g.位置) {
      const [gx, gz] = g.位置;
      const yaw = (-(g.朝向度 || 0) * Math.PI) / 180;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      for (const [lx, lz, cr] of [
        [-4.1, 0, 0.55], [-2.7, -0.35, 0.45], [-1.35, -0.35, 0.45],
        [0, -0.35, 0.45], [1.35, -0.35, 0.45], [2.7, -0.35, 0.45], [4.1, 0, 0.55],
      ]) {
        solidCircles.push([gx + lx * cosY + lz * sinY, gz - lx * sinY + lz * cosY, cr]);
      }
    } else if (g.类型 === 'niansi_gate' && g.位置) {
      const [gx, gz] = g.位置;
      const yaw = (-(g.朝向度 || 0) * Math.PI) / 180;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      for (const [lx, lz, cr] of [[-6.9, -0.4, 2.0], [5.4, 0, 1.3], [10.8, -0.35, 1.2]]) {
        solidCircles.push([gx + lx * cosY + lz * sinY, gz - lx * sinY + lz * cosY, cr]);
      }
    } else if (g.北门精修 && g.位置) {
      // 荷花池北门五段式碰撞圆（朝向 180°：保留东西双向车道畅通，仅注册传达室、中景墙花坛岛与道闸岛）
      const [gx, gz] = g.位置;
      const yaw = (-(g.朝向度 || 0) * Math.PI) / 180;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      for (const [lx, lz, cr] of [
        [15.0, -0.6, 2.8], [21.0, -0.6, 2.8],   // 西传达室
        [-2.2, 0.2, 2.4], [2.2, 0.2, 2.4],      // 正中校名景墙与花坛岛
        [-8.0, -0.4, 1.35],                     // 东车道道闸亭岛
        [-15.5, -0.6, 2.8], [-22.5, -0.6, 2.8], [-29.0, -0.6, 2.8], // 东传达室
      ]) {
        solidCircles.push([gx + lx * cosY + lz * sinY, gz - lx * sinY + lz * cosY, cr]);
      }
    }
  }

  // 建模期顺手登记的静态碰撞（门廊台阶 / 围墙 / 护栏 / 看台 / 围网 / 景墙，来自 src/extra-solids.js）并入同一索引
  const extraSolids = options?.extraSolids;
  if (extraSolids) {
    for (const ring of extraSolids.polys || []) {
      if (Array.isArray(ring) && ring.length >= 3) solidPolys.push(ring);
    }
    for (const c of extraSolids.circles || []) {
      if (Array.isArray(c) && c.length >= 3) solidCircles.push([c[0], c[1], c[2]]);
    }
  }

  const plazaPolys = (data.广场 || []).map((p) => p.轮廓).filter((r) => r && r.length >= 3);
  const ringToBBox = (ring) => {
    let minX = Infinity; let minZ = Infinity; let maxX = -Infinity; let maxZ = -Infinity;
    for (let i = 0; i < ring.length; i += 1) {
      const rx = ring[i][0]; const rz = ring[i][1];
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (rz < minZ) minZ = rz;
      if (rz > maxZ) maxZ = rz;
    }
    return { minX, minY: minZ, maxX, maxY: maxZ, ring };
  };
  // rbush 2D R-Tree 空间索引（世界坐标 Z 映射至 R-Tree Y 轴），将碰撞与地面高度查询由 O(N) 降至 O(log N)
  const solidPolyTree = new RBush();
  solidPolyTree.load(solidPolys.map(ringToBBox));
  const waterPolyTree = new RBush();
  waterPolyTree.load(waterRings.filter((r) => r && r.length >= 3).map(ringToBBox));
  const plazaPolyTree = new RBush();
  plazaPolyTree.load(plazaPolys.map(ringToBBox));
  const solidCircleTree = new RBush();
  solidCircleTree.load(solidCircles.map(([cx, cz, cr]) => ({
    minX: cx - cr, minY: cz - cr, maxX: cx + cr, maxY: cz + cr, cx, cz, cr,
  })));
  // 追加圆形碰撞（供低模街景道具/电瓶车在校园构建后登记，写入同一 R-Tree）
  function makeCircleRecord(cx, cz, cr) {
    return { minX: cx - cr, minY: cz - cr, maxX: cx + cr, maxY: cz + cr, cx, cz, cr };
  }
  function addSolidCircles(circles = []) {
    for (const [cx, cz, cr] of circles) {
      solidCircles.push([cx, cz, cr]);
      solidCircleTree.insert(makeCircleRecord(cx, cz, cr));
    }
  }
  // 可替换的动态圆形碰撞集合：街道路灯/石凳石球随画质与自动夜间亮灯数量变化，停放电瓶车随借还移动
  const dynamicCircleSets = new Map();
  function setSolidCircles(key, circles = []) {
    const k = String(key || 'dynamic');
    const prev = dynamicCircleSets.get(k);
    if (prev) {
      for (const rec of prev) solidCircleTree.remove(rec, (a, b) => a === b);
    }
    const next = [];
    for (const [cx, cz, cr] of circles) {
      const rec = makeCircleRecord(cx, cz, cr);
      solidCircleTree.insert(rec);
      next.push(rec);
    }
    dynamicCircleSets.set(k, next);
  }
  function removeSolidCircles(key) {
    const k = String(key || 'dynamic');
    const prev = dynamicCircleSets.get(k);
    if (!prev) return;
    for (const rec of prev) solidCircleTree.remove(rec, (a, b) => a === b);
    dynamicCircleSets.delete(k);
  }
  const groundZones = (data.高台区域 || []).map((z) => ({
    ...z,
    cosA: Math.cos(z.旋转弧度 || 0),
    sinA: Math.sin(z.旋转弧度 || 0),
  }));
  function sampleBridge(x, z, extraLen = 0.6, widthShrink = 0.45) {
    let best = null;
    for (const br of bridges || []) {
      if (br.kind === 'circle') {
        const dist = Math.hypot(x - br.cx, z - br.cz);
        const effR = Math.max(0.2, (br.radius || 0) - widthShrink * 0.35);
        if (dist <= effR) {
          const y = br.getDeckY(dist, x, z);
          if (!best || y > best.y) best = { bridge: br, u: dist / Math.max(0.01, br.radius), y };
        }
        continue;
      }
      const vx = x - br.x0;
      const vz = z - br.z0;
      const proj = vx * br.dx + vz * br.dz;
      if (proj < -extraLen || proj > br.len + extraLen) continue;
      const lateral = Math.abs(vx * br.rx + vz * br.rz);
      if (lateral <= br.halfWidth - widthShrink) {
        const u = Math.max(0, Math.min(1, proj / br.len));
        const y = br.getDeckY(u);
        if (!best || y > best.y) best = { bridge: br, u, y };
      }
    }
    return best;
  }

  function getGroundY(x, z) {
    const onBridge = sampleBridge(x, z, 0.35, 0);
    if (onBridge) return onBridge.y;
    for (const gz of groundZones) {
      const dx = x - gz.中心[0];
      const dz = z - gz.中心[1];
      const lx = dx * gz.cosA - dz * gz.sinA;
      const lz = dx * gz.sinA + dz * gz.cosA;
      if (Math.abs(lx) <= gz.半宽 && lz >= gz.z起 && lz <= gz.z止) return gz.y || 0.175;
    }
    const pHits = plazaPolyTree.search({ minX: x, minY: z, maxX: x, maxY: z });
    for (let i = 0; i < pHits.length; i += 1) {
      if (pointInPoly(x, z, pHits[i].ring)) return 0.12;
    }
    return 0.125;
  }

  // 是否位于校园边界多边形内（供电瓶车出校判定等使用；不含贴墙安全距离）
  function isInsideCampus(x, z) {
    if (boundaryRing.length < 3) return true;
    return pointInPoly(x, z, boundaryRing);
  }

  function isWalkable(x, z, wallPad = 1.1, enforceBoundary = true) {
    if (enforceBoundary && boundaryRing.length >= 3) {
      if (!pointInPoly(x, z, boundaryRing)) return false;
      if (distToPolyEdge(x, z, boundaryRing) < 2.2) return false;
    }
    const onBridge = sampleBridge(x, z, 0.85, Math.min(0.75, wallPad * 0.5));
    if (!onBridge) {
      const wHits = waterPolyTree.search({ minX: x - 1.35, minY: z - 1.35, maxX: x + 1.35, maxY: z + 1.35 });
      for (let i = 0; i < wHits.length; i += 1) {
        const wr = wHits[i].ring;
        if (pointInPoly(x, z, wr) || distToPolyEdge(x, z, wr) < 1.3) return false;
      }
    }
    const bHits = solidPolyTree.search({ minX: x - wallPad - 0.05, minY: z - wallPad - 0.05, maxX: x + wallPad + 0.05, maxY: z + wallPad + 0.05 });
    for (let i = 0; i < bHits.length; i += 1) {
      const bp = bHits[i].ring;
      if (pointInPoly(x, z, bp) || distToPolyEdge(x, z, bp) < wallPad) return false;
    }
    const cPad = wallPad * 0.5 + 0.05;
    const cHits = solidCircleTree.search({ minX: x - cPad, minY: z - cPad, maxX: x + cPad, maxY: z + cPad });
    for (let i = 0; i < cHits.length; i += 1) {
      const c = cHits[i];
      if (Math.hypot(x - c.cx, z - c.cz) < c.cr + wallPad * 0.5) return false;
    }
    return true;
  }

  // 视线净空检测：只查建筑/围墙/栅栏等实体多边形（solidPolys），忽略水面、边界与低矮街景道具
  function isViewLineClear(ax, az, bx, bz, pad = 0.35) {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.8) return true;
    const steps = Math.max(2, Math.ceil(len / 0.8));
    const p = Math.max(0.12, pad);
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const x = ax + dx * t;
      const z = az + dz * t;
      const bHits = solidPolyTree.search({ minX: x - p, minY: z - p, maxX: x + p, maxY: z + p });
      for (let i = 0; i < bHits.length; i += 1) {
        if (pointInPoly(x, z, bHits[i].ring) || distToPolyEdge(x, z, bHits[i].ring) < p) return false;
      }
    }
    return true;
  }

  // 动态角色碰撞（普通漫游）：玩家不可穿过行人、固定梗 NPC；NPC 步进时同样避开玩家与其他行人。
  // 午夜/凌晨丧尸战斗模式直接关闭，避免影响射击走位与敌人数逻辑；跟随玩家的猫/动物不参与（避免贴身挡路）。
  // 估算：成年路人碰撞半径 0.36m、梗人物 0.42m、玩家 0.34m。
  function isBlockedByActor(x, z, pad = 0, opts = null) {
    if (apocalypseMode) return false;
    const pr = 0.34 + (Number(pad) || 0);
    const ignorePed = opts?.ignorePed || null;
    const ppos = opts?.playerPos || null;
    if (ppos && Math.hypot(x - ppos.x, z - ppos.z) < pr + 0.36) return true;
    for (const ped of pedestrians.values()) {
      if (ped === ignorePed) continue;
      if (ped.alive === false) continue;
      const root = ped.model?.root;
      if (!root || root.visible === false) continue;
      const r = ped.isMeme ? 0.42 : 0.36;
      if (Math.hypot(x - root.position.x, z - root.position.z) < pr + r) return true;
    }
    return false;
  }

  // 校内路径采样点（供路人沿着校园道路与广场散步）
  const campusSpots = [];
  for (const road of data.道路 || []) {
    if (road.等级 && road.等级.startsWith('city_')) continue;
    const pts = road.轮廓 || [];
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const steps = Math.max(1, Math.floor(len / 18));
      for (let s = 0; s <= steps; s += 1) {
        const t = s / Math.max(1, steps);
        const sx = x1 + (x2 - x1) * t;
        const sz = z1 + (z2 - z1) * t;
        if (isWalkable(sx, sz, 1.2)) campusSpots.push([sx, sz]);
      }
    }
  }

  function findSafeSpot(tx, tz, wallPad = 1.1, enforceBoundary = true) {
    if (isWalkable(tx, tz, wallPad, enforceBoundary)) return [tx, tz];
    for (const rad of [3.5, 7, 12, 18, 26, 36]) {
      for (let i = 0; i < 20; i += 1) {
        const a = (i / 20) * Math.PI * 2;
        const cx = tx + Math.cos(a) * rad;
        const cz = tz + Math.sin(a) * rad;
        if (isWalkable(cx, cz, wallPad, enforceBoundary)) return [cx, cz];
      }
    }
    return campusSpots.length > 0 ? campusSpots[0] : [...defaultSpawn];
  }

  const rand = makeRng(20261126);
  const cats = new Map();
  const animals = new Map();
  const pedestrians = new Map();
  const qualityPeds = [];
  const glbPeds = [];
  const memePeds = [];
  const ambientPeds = []; // 额外常驻梗人物路人（仅普通漫游可见，不进入午夜/凌晨战斗池）
  // 校园人物系统：24 名常规路人与固定 NPC 全部使用 Quaternius 低模（多槽位可随机配色），加载失败才回退程序化方盒路人；
  // 质量档可见常规路人数仍为 high 24 / medium 12 / low 8，固定 NPC 常显。
  let currentSeasonKey = options.seasonKey || 'summer';
  let currentWeatherKey = options.weatherKey || 'clear';
  let currentQualityTier = 'high';
  const zombieHitMeshes = [];
  const bubbles = [];
  const petParticles = [];
  const shockwaves = [];
  let lifeElapsed = 0;
  let focusedEntityId = null;
  let timeOfDayKey = 'afternoon';
  let apocalypseMode = false;
  let apocalypsePaused = false;
  let apocalypseWave = 1;
  let apocalypseMods = { bomberBias: 0 };
  let raidStealthMode = false;
  // 午夜 10 档显式难度表（索引 = 档位-1；normal = 1 - runner - brute - bomber）
  const ZOMBIE_TIER_TABLE = [
    { hp: 0.54, speed: 0.65, interval: 1.45, respawn: 4.0, normal: 100, runner: 0, brute: 0, bomber: 0 },
    { hp: 0.65, speed: 0.69, interval: 1.40, respawn: 3.6, normal: 94, runner: 6, brute: 0, bomber: 0 },
    { hp: 0.77, speed: 0.72, interval: 1.35, respawn: 3.2, normal: 85, runner: 9, brute: 4, bomber: 2 },
    { hp: 0.88, speed: 0.76, interval: 1.30, respawn: 2.8, normal: 76, runner: 12, brute: 7, bomber: 5 },
    { hp: 1.00, speed: 0.79, interval: 1.25, respawn: 2.4, normal: 66, runner: 16, brute: 10, bomber: 8 },
    { hp: 1.11, speed: 0.83, interval: 1.20, respawn: 2.0, normal: 57, runner: 20, brute: 13, bomber: 10 },
    { hp: 1.23, speed: 0.87, interval: 1.15, respawn: 1.6, normal: 48, runner: 24, brute: 16, bomber: 12 },
    { hp: 1.34, speed: 0.90, interval: 1.10, respawn: 1.2, normal: 38, runner: 28, brute: 19, bomber: 15 },
    { hp: 1.45, speed: 0.94, interval: 1.05, respawn: 0.8, normal: 28, runner: 32, brute: 22, bomber: 18 },
    { hp: 1.57, speed: 0.97, interval: 1.00, respawn: 0.4, normal: 18, runner: 36, brute: 24, bomber: 22 },
  ];
  function getZombieTierRow(tier = apocalypseWave) {
    const t = Math.max(1, Math.min(10, Math.round(Number(tier) || 1)));
    return ZOMBIE_TIER_TABLE[t - 1];
  }
  function respawnDelayForCurrentTier() {
    return raidStealthMode ? 1.4 : getZombieTierRow().respawn;
  }
  // 午夜感知/吸引范围：玩家靠近 14m 内主动追击、拉开 26m 解除；据点目标只吸引 30m 内、诱饵 40m 内
  const MIDNIGHT_AGGRO_RANGE = 14;
  const MIDNIGHT_AGGRO_LOSE_RANGE = 26;
  const MIDNIGHT_OBJECTIVE_RANGE = 30;
  const MIDNIGHT_LURE_RANGE = 40;
  let raidDetectRange = 18;
  let raidAggroSpeed = 1.0;
  let raidActiveLimit = 999;
  let catCombatDmgMult = 1.0;
  let catCombatCdMult = 1.0;
  let objectiveFocus = null;
  let lureFocus = null;
  let lureTimer = 0;
  let playerAttackCallback = null;
  let onZombieBlastCallback = null;
  let onCatAttackZombieCallback = null;

  // 和平漫游活动委托 3D 光柱指引（末日模式自动隐藏）
  const questBeaconGroup = new THREE.Group();
  const qbRingGeo = new THREE.RingGeometry(2.1, 3.0, 28);
  qbRingGeo.rotateX(-Math.PI / 2);
  const questBeaconRing = new THREE.Mesh(
    qbRingGeo,
    new THREE.MeshBasicMaterial({ color: '#f5b83d', transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
  );
  questBeaconRing.position.y = 0.08;
  const questBeaconGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.85, 0),
    new THREE.MeshStandardMaterial({ color: '#ffcf5c', emissive: '#e69b22', emissiveIntensity: 0.8, roughness: 0.25 })
  );
  questBeaconGem.position.y = 3.2;
  questBeaconGroup.add(questBeaconRing, questBeaconGem);
  questBeaconGroup.visible = false;
  lifeGroup.add(questBeaconGroup);
  let questTargetPos = null;

  // 小猫亲密度衰减与午夜满级助战参数
  const CAT_MAX_AFFINITY = 5;
  const CAT_AFFINITY_DECAY_PER_SEC = 1 / 600; // 约 10 分钟自然下降 1 级亲密度
  const CAT_FEED_GRACE_SEC = 180; // 投喂/抚摸后 180 秒缓冲期
  const CAT_COMBAT_DAMAGE = 14; // 午夜助战克制攻击力（约 10.4 DPS，定位辅助补刀与牵制）
  const CAT_COMBAT_COOLDOWN = 1.35;
  const CAT_COMBAT_PLAYER_RANGE = 28;
  const CAT_COMBAT_ENGAGE_RANGE = 18;

  function lureZombiesTo(x, z, sec = 9.0) {
    lureFocus = { x, z };
    lureTimer = sec;
    spawnShockwave(x, getGroundY(x, z), z, 14, '#38bdf8');
  }

  function applyKnockbackStep(pos, totalDx, totalDz, wallPad = 1.0) {
    const totalDist = Math.hypot(totalDx, totalDz);
    if (totalDist <= 1e-4) return;
    const steps = Math.max(1, Math.ceil(totalDist / 0.6));
    let lastX = pos.x;
    let lastZ = pos.z;
    for (let s = 1; s <= steps; s += 1) {
      const t = s / steps;
      const tx = pos.x + totalDx * t;
      const tz = pos.z + totalDz * t;
      if (!isWalkable(tx, tz, wallPad)) break;
      lastX = tx;
      lastZ = tz;
    }
    if (lastX !== pos.x || lastZ !== pos.z) {
      pos.x = lastX;
      pos.z = lastZ;
      pos.y = getGroundY(lastX, lastZ);
    }
  }

  function applyZombieWakeVisuals(ped) {
    const m = ped.model;
    for (const ze of m.zombieEyes) ze.visible = true;
    if (m.shirtMat && m.origShirt) {
      m.shirtMat.color.set(m.origShirt);
      if (typeof m.shirtMat.color.multiplyScalar === 'function') m.shirtMat.color.multiplyScalar(0.55);
    }
  }

  function repelZombiesFrom(x, z, radius = 22, force = 12, slowSec = 4.0) {
    spawnShockwave(x, getGroundY(x, z), z, radius, '#38bdf8');
    let affected = 0;
    for (const ped of pedestrians.values()) {
      if (!ped.alive || ped.ambientOnly) continue;
      const pos = ped.model.root.position;
      const dx = pos.x - x;
      const dz = pos.z - z;
      const d = Math.hypot(dx, dz) || 0.1;
      if (d <= radius) {
        affected += 1;
        ped.slowTimer = Math.max(ped.slowTimer, slowSec);
        ped.model.skinMat.color.set('#5ec8ff');
        applyKnockbackStep(pos, (dx / d) * force, (dz / d) * force, 1.0);
      }
    }
    return affected;
  }

  function setFocusedEntity(id) {
    focusedEntityId = id || null;
  }

  function setTimeOfDay(key) {
    timeOfDayKey = key || 'afternoon';
  }

  // 季节联动（人物）：同一随机种子只切换当季服装配色与冬季围巾；末日染色态下保持丧尸整体染色
  function setSeason(seasonKey) {
    currentSeasonKey = (seasonKey === 'spring' || seasonKey === 'summer' || seasonKey === 'autumn' || seasonKey === 'winter') ? seasonKey : 'summer';
    for (const ped of glbPeds) {
      const m = ped.model;
      if (!m?.peopleTemplate) continue;
      applyPeopleSeason(m, currentSeasonKey, currentWeatherKey);
      if (apocalypseMode && ped.alive) m.skinMat.color.set(ped.skinColor);
    }
  }

  let drillMode = null;
  let drillRefuges = [];
  let drillHazard = null;

  function setDrillMode(mode = null, refuges = [], hazard = null) {
    drillMode = (mode === 'evacuate' || mode === 'crouch' || mode === 'mud_flee' || mode === 'tornado_shelter' || mode === 'hurry') ? mode : null;
    drillRefuges = Array.isArray(refuges) ? refuges : [];
    drillHazard = hazard || null;
    if (drillMode === 'evacuate' || drillMode === 'mud_flee' || drillMode === 'tornado_shelter') {
      for (const ped of pedestrians.values()) {
        if (ped.isCombatOnly || ped.isBoss || ped.isFixed) continue;
        ped.state = 'walk';
        ped.stateTimer = 0.2;
      }
      for (const cat of cats.values()) {
        cat.state = 'walk';
        cat.stateTimer = 2.8;
      }
    }
    if (!drillMode) {
      for (const ped of pedestrians.values()) {
        ped.model.root.scale.y = 1;
        ped.model.leftArm.rotation.set(0, 0, 0);
        ped.model.rightArm.rotation.set(0, 0, 0);
      }
    }
  }

  function setDrillHazard(pos = null) {
    drillHazard = pos || null;
  }

  // 天气联动（人物）：统一环境状态——降雪切冬季厚装围巾，雨天撑伞
  function setWeather(weatherKey) {
    currentWeatherKey = weatherKey || 'clear';
    for (const ped of glbPeds) {
      const m = ped.model;
      if (!m?.peopleTemplate) continue;
      applyPeopleSeason(m, currentSeasonKey, currentWeatherKey);
      if (apocalypseMode && ped.alive) m.skinMat.color.set(ped.skinColor);
    }
  }

  function setApocalypseModifiers(m = {}) {
    const opts = m || {};
    apocalypseMods = { bomberBias: Number(opts.bomberBias) || 0 };
  }

  function emitNoise(x, z, radius = 34, attractSec = 10) {
    if (!apocalypseMode) return 0;
    if (radius >= 24) spawnShockwave(x, getGroundY(x, z), z, Math.min(14, radius * 0.35), '#f59e0b');
    let woken = 0;
    for (const ped of pedestrians.values()) {
      if (!ped.alive || ped.isBoss || ped.ambientOnly) continue;
      const d = Math.hypot(ped.model.root.position.x - x, ped.model.root.position.z - z);
      if (d <= radius) {
        ped.alertFocus = { x, z };
        ped.alertTimer = Math.max(ped.alertTimer || 0, attractSec);
        woken += 1;
      }
    }
    return woken;
  }

  function setRaidAggroBoost(detectRange = 36, speedScale = 1.25) {
    raidDetectRange = Math.max(12, Number(detectRange) || 36);
    raidAggroSpeed = Math.max(0.8, Number(speedScale) || 1.25);
  }

  function spawnRaidAmbush(tx, tz, count = 3, variant = 'runner') {
    if (!apocalypseMode) return 0;
    const dormantPool = [];
    const farAlivePool = [];
    for (const ped of pedestrians.values()) {
      if (ped.isBoss || ped.ambientOnly) continue;
      // 面积分档新增的午夜专属增援（i >= 52）不进凌晨伏击/唤醒池，保证凌晨模式与分档前完全一致
      if (ped.poolExtra) continue;
      if (ped.dormant) {
        dormantPool.push(ped);
      } else if (ped.alive) {
        const d = Math.hypot(ped.model.root.position.x - tx, ped.model.root.position.z - tz);
        if (d >= 36) farAlivePool.push(ped);
      }
    }
    const candidates = [...dormantPool, ...farAlivePool];
    let spawned = 0;
    for (const ped of candidates) {
      if (spawned >= count) break;
      let ax = tx + (rand() - 0.5) * 44;
      let az = tz + (rand() - 0.5) * 44;
      [ax, az] = findSafeSpot(ax, az, 1.1);
      if (Math.hypot(ax - tx, az - tz) < 16) {
        [ax, az] = findSafeSpot(tx + (spawned % 2 === 0 ? 28 : -28), tz + 24, 1.1);
      }
      ped.model.root.position.set(ax, getGroundY(ax, az), az);
      ped.model.root.rotation.set(0, rand() * Math.PI * 2, 0);
      applyZombieVariant(ped, variant);
      ped.alive = true;
      ped.dormant = false;
      ped.raidRespawnTimer = 0;
      ped.deadTimer = 0;
      ped.hitFlash = 0;
      ped.attackCooldown = 0;
      ped.alertFocus = { x: tx, z: tz };
      ped.alertTimer = 18;
      applyZombieWakeVisuals(ped);
      ped.model.zombieBodyHit.visible = true;
      ped.model.zombieHeadHit.visible = true;
      ped.model.root.visible = true;
      spawned += 1;
    }
    return spawned;
  }

  function setCatCombatBoost(dmgMult = 1.0, cdMult = 1.0) {
    catCombatDmgMult = Math.max(1.0, Number(dmgMult) || 1.0);
    catCombatCdMult = Math.max(0.45, Math.min(1.0, Number(cdMult) || 1.0));
  }

  function setQuestTargetPos(pos) {
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.z)) {
      questTargetPos = { x: pos.x, z: pos.z };
      questBeaconGroup.position.set(pos.x, getGroundY(pos.x, pos.z), pos.z);
      questBeaconGroup.visible = !apocalypseMode;
    } else {
      questTargetPos = null;
      questBeaconGroup.visible = false;
    }
  }

  function stunBlastAt(x, z, radius = 11.5, dmg = 85, force = 9.0, slowSec = 4.0) {
    spawnShockwave(x, getGroundY(x, z), z, radius, '#38bdf8');
    const hits = [];
    for (const ped of pedestrians.values()) {
      if (!ped.alive || ped.ambientOnly) continue;
      const pos = ped.model.root.position;
      const dx = pos.x - x;
      const dz = pos.z - z;
      const d = Math.hypot(dx, dz) || 0.1;
      if (d <= radius) {
        const kDir = new THREE.Vector3(dx / d, 0, dz / d);
        const res = damageZombie(ped.id, dmg, kDir, {
          knockDist: force,
          slowSec,
          fromBlast: true,
        });
        if (res.hit) {
          hits.push({
            pedId: ped.id,
            x: pos.x,
            y: pos.y + 1.4,
            z: pos.z,
            dmg,
            killed: res.killed,
            variant: ped.variant,
            variantLabel: ped.variantLabel,
          });
        }
      }
    }
    return hits;
  }

  function getNearestZombie(x, z, excludePedId = null, maxDist = 10.5) {
    let best = null;
    let bestD = maxDist;
    for (const ped of pedestrians.values()) {
      if (!ped.alive || ped.id === excludePedId || ped.ambientOnly) continue;
      const d = Math.hypot(ped.model.root.position.x - x, ped.model.root.position.z - z);
      if (d <= bestD) {
        bestD = d;
        best = ped;
      }
    }
    return best;
  }

  function setOnPlayerAttack(cb) {
    playerAttackCallback = cb;
  }

  function setOnZombieBlast(cb) {
    onZombieBlastCallback = cb;
  }

  function setOnCatAttackZombie(cb) {
    onCatAttackZombieCallback = cb;
  }

  function setApocalypsePaused(paused) {
    apocalypsePaused = Boolean(paused);
  }

  function setApocalypseWave(waveNum) {
    apocalypseWave = Math.max(1, Math.min(10, Math.round(Number(waveNum) || 1)));
  }

  // 按新档位重算当前存活丧尸（午夜开局 / 无尽新局 / 晋级后调用；凌晨搜打撤保持原逻辑不刷新）
  function refreshApocalypseForTier(tier) {
    setApocalypseWave(tier);
    if (!apocalypseMode || raidStealthMode) return;
    for (const ped of pedestrians.values()) {
      if (ped.isBoss || !ped.alive || ped.ambientOnly) continue;
      applyZombieVariant(ped, pickZombieVariant());
      ped.hitFlash = 0;
      ped.slowTimer = 0;
      ped.attackCooldown = 0;
      ped.aggro = false;
      ped.aggroTimer = 0;
      ped.model.skinMat.color.set(ped.skinColor);
    }
  }

  function setObjectiveFocus(pos) {
    // 仅记录据点/撤离目标点；不再全图调动丧尸（午夜丧尸各自在固定活动范围内，目标点只吸引 30m 内的个体）
    objectiveFocus = pos ? { x: pos.x, z: pos.z } : null;
  }

  function spawnBubble(x, y, z, text, bg, width = 2.1) {
    const sp = createMoodSprite(text, bg, width);
    sp.position.set(x, y, z);
    lifeGroup.add(sp);
    bubbles.push({ sprite: sp, age: 0, life: 2.6, baseY: y });
  }

  function spawnPetParticles(x, y, z, kind = 'heart', count = 4) {
    if (apocalypseMode) return;
    const tex = kind === 'spark' ? getPetSparkTexture() : getPetHeartTexture();
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      const scale = kind === 'spark' ? 0.24 + rand() * 0.14 : 0.26 + rand() * 0.14;
      sp.scale.setScalar(scale);
      sp.renderOrder = 23;
      const ox = (rand() - 0.5) * 0.65;
      const oz = (rand() - 0.5) * 0.65;
      const oy = y + rand() * 0.22;
      sp.position.set(x + ox, oy, z + oz);
      lifeGroup.add(sp);
      petParticles.push({
        sprite: sp,
        age: -i * 0.08,
        life: 1.15 + rand() * 0.35,
        baseX: x + ox,
        baseY: oy,
        baseZ: z + oz,
        swayPhase: rand() * Math.PI * 2,
      });
    }
  }

  await yieldFrame();

  // 黄金广场视野基向量：进校落地后正前方 8–22m 内布置迎宾萌猫与散步学生，保证第一眼有烟火气
  const plazaView = SCENIC_WALK_VIEWS[data.元信息?.校区id || ''] || null;
  let plazaBasis = null;
  if (plazaView?.spawn && plazaView?.lookAt) {
    const fdx = plazaView.lookAt[0] - plazaView.spawn[0];
    const fdz = plazaView.lookAt[2] - plazaView.spawn[1];
    const fLen = Math.hypot(fdx, fdz) || 1;
    const fx = fdx / fLen;
    const fz = fdz / fLen;
    // 右方向 = forward × up = (-fz, fx)
    plazaBasis = { sx: plazaView.spawn[0], sz: plazaView.spawn[1], fx, fz, rx: -fz, rz: fx };
  }
  function pickPlazaStageSpot(aheadDist, rightDist, pad = 1.0) {
    if (!plazaBasis) return null;
    const tx = plazaBasis.sx + plazaBasis.fx * aheadDist + plazaBasis.rx * rightDist;
    const tz = plazaBasis.sz + plazaBasis.fz * aheadDist + plazaBasis.rz * rightDist;
    return findSafeSpot(tx, tz, pad, false);
  }
  function isInPlazaFrontCone(x, z, maxDist = 42) {
    if (!plazaBasis) return false;
    const dx = x - plazaBasis.sx;
    const dz = z - plazaBasis.sz;
    const ahead = dx * plazaBasis.fx + dz * plazaBasis.fz;
    const right = dx * plazaBasis.rx + dz * plazaBasis.rz;
    return ahead >= 2.5 && ahead <= maxDist && Math.abs(right) <= ahead * 0.85 + 3.0;
  }
  function plazaFrontYaw(x, z) {
    return Math.atan2(plazaBasis.sx - x, plazaBasis.sz - z);
  }

  // --- 1. 生成本校区萌猫配置 ---
  const catSpecs = data.萌猫配置 || [];
  for (let catIdx = 0; catIdx < catSpecs.length; catIdx += 1) {
    const spec = catSpecs[catIdx];
    let [hx, hz] = spec.home || defaultSpawn;
    // 首只萌猫优先安排在黄金广场前左方约 8.5m 处迎客（估算视野落点）
    if (catIdx === 0 && plazaBasis) {
      const staged = pickPlazaStageSpot(8.5, -3.2, 0.9);
      if (staged) [hx, hz] = staged;
    }
    if (!isWalkable(hx, hz, 0.9)) {
      let found = false;
      outer: for (const rad of [3.5, 7, 12, 18, 26, 36]) {
        for (let a = 0; a < 24; a += 1) {
          const ang = (a / 24) * Math.PI * 2;
          const cx = hx + Math.cos(ang) * rad;
          const cz = hz + Math.sin(ang) * rad;
          if (isWalkable(cx, cz, 0.9)) {
            hx = cx;
            hz = cz;
            found = true;
            break outer;
          }
        }
      }
      if (!found) [hx, hz] = findSafeSpot(hx, hz, 0.9);
    }

    const groundY = getGroundY(hx, hz);
    const model = buildCatModel(spec);
    model.root.position.set(hx, groundY, hz);
    const facePlazaCat = Boolean(plazaBasis && (catIdx === 0 || isInPlazaFrontCone(hx, hz, 34)));
    model.root.rotation.y = facePlazaCat
      ? plazaFrontYaw(hx, hz)
      : rand() * Math.PI * 2;
    lifeGroup.add(model.root);

    const meta = {
      kind: 'cat',
      id: spec.id,
      name: spec.name,
      category: '校园萌猫',
      coatName: spec.coatName,
      spotName: spec.spotName,
      personality: spec.personality || 'gentle',
      personalityLabel: getPersonalityLabel(spec),
      affinity: 0,
      affinityScore: 0,
      affinityLevel: 0,
      affinityLabel: '初识',
      petCount: 0,
      poseCount: 0,
      followPaused: false,
      moodText: '闲逛晒太阳',
      source: '校园生态互动（估算比例）',
      photo: '',
      description: `${spec.desc}（出没地：${spec.spotName}）`,
      center: { x: hx, y: groundY + 0.26, z: hz },
      frontYaw: model.root.rotation.y,
      topY: 1.6,
      span: 14,
    };

    model.hitMesh.userData.pickMeta = meta;
    pickables.push(model.hitMesh);

    cats.set(spec.id, {
      spec,
      model,
      meta,
      homeX: hx,
      homeZ: hz,
      state: 'idle',
      stateTimer: facePlazaCat ? 8.5 : (1.0 + rand() * 3.0),
      targetX: hx,
      targetZ: hz,
      speed: 0.95 + rand() * 0.45, // 估算：小猫散步速度约 1.0–1.4 米/秒
      reactionKind: null,
      reactionTimer: 0,
      affinityScore: 0,
      decayGraceTimer: 0,
      lastPetAt: -100,
      beckonTarget: null,
      beckonTimer: 0,
      poseLookTarget: null,
      attackCooldown: 0,
      lungeTimer: 0,
      phase: rand() * Math.PI * 2,
      blinkTimer: 1.5 + rand() * 3.5,
      blinkDuration: 0,
      earTwitchTimer: 2.0 + rand() * 4.5,
      earTwitchSide: 0,
      idleStyle: facePlazaCat ? 'sit' : (rand() < 0.45 ? 'sit' : rand() < 0.82 ? 'loaf' : 'stand'),
      idleElapsed: 0,
    });
  }

  await yieldFrame();

  // --- 1b. 生成本校区特色动物校宠（荷花池校鹅 / 扬子津黑天鹅等） ---
  const animalSpecs = data.动物配置 || [];
  for (const spec of animalSpecs) {
    let [hx, hz] = spec.home || defaultSpawn;
    if (!isWalkable(hx, hz, 0.9)) {
      [hx, hz] = findSafeSpot(hx, hz, 1.0);
    }
    const model = buildWaterfowlModel(spec);
    model.root.position.set(hx, getGroundY(hx, hz), hz);
    model.root.rotation.y = rand() * Math.PI * 2;
    lifeGroup.add(model.root);

    const meta = {
      kind: 'animal',
      animalType: spec.type || 'goose',
      id: spec.id,
      name: spec.name,
      category: '校园校宠',
      spotName: spec.spotName || '校园水岸',
      personality: spec.personality || 'proud',
      personalityLabel: getPersonalityLabel({ ...spec, kind: 'animal' }),
      affinity: 0,
      affinityLevel: 0,
      affinityLabel: getAnimalAffinityLabel(0, spec.type || 'goose'),
      petCount: 0,
      poseCount: 0,
      moodText: spec.type === 'black_swan' ? '朗月湖巡游' : '校道昂首巡街',
      source: '校园生态互动（估算比例）',
      photo: '',
      description: spec.desc || `${spec.name}，在校园湖畔悠闲巡游。`,
      center: { x: hx, y: 0.6, z: hz },
      topY: 1.8,
      span: 14,
    };
    model.hitMesh.userData.pickMeta = meta;
    pickables.push(model.hitMesh);

    animals.set(spec.id, {
      spec,
      model,
      meta,
      homeX: hx,
      homeZ: hz,
      state: 'walk',
      targetX: hx,
      targetZ: hz,
      stateTimer: 1.5,
      speed: spec.type === 'black_swan' ? 1.55 : 1.75,
      pacifiedTimer: 0,
      chaseWarnCooldown: 0,
      lastPetAt: -100,
      reactionKind: null,
      reactionTimer: 0,
      beckonTarget: null,
      beckonTimer: 0,
      poseLookTarget: null,
      phase: rand() * Math.PI * 2,
      chasing: false,
      dodgeBaseYaw: 0,
    });
  }

  await yieldFrame();

  // 并行加载 Quaternius 低模人物与梗人物模型模板（任一失败自动回退，不串行阻塞加载）
  const [peopleTemplates, memeTemplates] = await Promise.all([
    loadPeopleTemplates().catch((err) => {
      console.warn('[life] Quaternius 低模人物加载失败，已回退程序化路人', err);
      return null;
    }),
    loadMemeTemplates().catch((err) => {
      console.warn('[life] 梗人物模型加载失败，已回退低模人物', err);
      return null;
    }),
  ]);

  // --- 2. 生成校内随机走动路人（含战斗模式额外增援丧尸池） ---
  const pedRoles = (data.路人对话 && data.路人对话.length > 0) ? data.路人对话 : DEFAULT_PEDESTRIAN_ROLES;
  // 额外常驻梗人物路人：数量随校园可步行路网采样点缩放，角色从全部已加载梗模板轮换（新增角色自动纳入，各校区均可出现）
  // 2027-01-01 新增大肥鱼 / 豆姐（现共 6 种模板；妙脆角猫 / 刀盾狗退役）：总常驻数上调约 25%（新角色均分到同等份额）
  const AMBIENT_MEME_MIN = 36;
  const AMBIENT_MEME_MAX = 140;
  const AMBIENT_MEME_SPOT_RATIO = 0.20;
  const AMBIENT_VISIBLE_LIMIT = { low: 18, medium: 36 };
  const PED_COUNT = 24;
  const BASE_EXTRA_COMBAT_ZOMBIES = 28;
  // 午夜丧尸总数由各校区 campus.json 的 `午夜配置.丧尸总数` 驱动（缺省回退 28 只增援）：
  // 增援 = 目标总数 − 24 常规 − 固定 NPC 数；前 52 只（含凌晨会激活的前 48 只）初始位置分配基数不变，凌晨模式不受影响
  const fixedNpcCount = (data.委托配置 || []).length;
  const midnightTargetTotal = Math.round(Number(data.午夜配置?.丧尸总数) || 0);
  let EXTRA_COMBAT_ZOMBIES = BASE_EXTRA_COMBAT_ZOMBIES;
  if (midnightTargetTotal > 0) {
    EXTRA_COMBAT_ZOMBIES = Math.max(BASE_EXTRA_COMBAT_ZOMBIES, midnightTargetTotal - PED_COUNT - fixedNpcCount);
  }
  const TOTAL_POOL_COUNT = PED_COUNT + EXTRA_COMBAT_ZOMBIES;
  const BASE_POOL_COUNT = PED_COUNT + BASE_EXTRA_COMBAT_ZOMBIES;
  for (let i = 0; i < TOTAL_POOL_COUNT; i += 1) {
    const isCombatOnly = i >= PED_COUNT;
    const roleSpec = pedRoles[i % pedRoles.length];
    const spotFrac = i < BASE_POOL_COUNT
      ? i / BASE_POOL_COUNT
      : (i - BASE_POOL_COUNT + 0.5) / Math.max(1, TOTAL_POOL_COUNT - BASE_POOL_COUNT);
    const spot = campusSpots.length > 0
      ? campusSpots[Math.floor(spotFrac * campusSpots.length)]
      : defaultSpawn;
    const plazaPedOffsets = [
      [12.5, 4.6],
      [15.8, -1.6],
      [19.5, 1.8],
    ];
    const stagedPed = (!isCombatOnly && i < plazaPedOffsets.length && plazaBasis)
      ? pickPlazaStageSpot(plazaPedOffsets[i][0], plazaPedOffsets[i][1], 1.1)
      : null;
    const px = stagedPed ? stagedPed[0] : (spot[0] + (rand() - 0.5) * 2.5);
    const pz = stagedPed ? stagedPed[1] : (spot[1] + (rand() - 0.5) * 2.5);
    const startX = stagedPed ? stagedPed[0] : (isWalkable(px, pz, 1.2) ? px : spot[0]);
    const startZ = stagedPed ? stagedPed[1] : (isWalkable(px, pz, 1.2) ? pz : spot[1]);
    const facePlazaPed = Boolean(!isCombatOnly && plazaBasis && (stagedPed || isInPlazaFrontCone(startX, startZ)));

    const scaleH = 0.96 + rand() * 0.08; // 估算：身高约 1.68–1.78 米
    const pedSeed = Math.floor(rand() * 4294967295) >>> 0;
    const pedMemeId = (i < PED_COUNT && memeTemplates) ? pickMemeTemplateId(memeTemplates, i) : null;
    const pedMemeTpl = pedMemeId ? memeTemplates[pedMemeId] : null;
    const glbTemplateIdx = (!pedMemeTpl && i < PED_COUNT && peopleTemplates) ? pickPeopleTemplateIndex(peopleTemplates.templates, i, { teacher: false }) : undefined;
    const useMemePed = Boolean(pedMemeTpl);
    const useGlbPed = glbTemplateIdx !== undefined;
    let model;
    if (useMemePed) {
      const memeScale = 0.94 + rand() * 0.12; // 估算：梗路人个体身高微差（0.94–1.06）
      model = createMemePedModel(pedMemeTpl, { scaleH: memeScale, phase: rand() });
    } else if (useGlbPed) {
      const tpl = peopleTemplates.templates[glbTemplateIdx];
      model = createPeoplePedModel(tpl, scaleH, peopleTemplates.animSets[tpl.animSet], rand(), pedSeed, {
        seasonKey: currentSeasonKey,
        weatherKey: currentWeatherKey,
      });
    } else {
      model = buildPedestrianModel(roleSpec, scaleH);
    }
    model.shadowMeshes = [];
    model.root.traverse((o) => {
      if (o.isMesh && o.castShadow) model.shadowMeshes.push(o);
    });
    model.root.position.set(startX, getGroundY(startX, startZ), startZ);
    model.root.rotation.y = facePlazaPed ? plazaFrontYaw(startX, startZ) : (rand() * Math.PI * 2);
    if (isCombatOnly) {
      model.root.visible = false;
      model.zombieBodyHit.visible = false;
      model.zombieHeadHit.visible = false;
    }
    lifeGroup.add(model.root);

    const pedId = isCombatOnly ? `combat_z_${i - PED_COUNT + 1}` : `ped_${i + 1}`;
    const meta = {
      kind: 'pedestrian',
      id: pedId,
      name: `${roleSpec.role}`,
      category: '校园路人',
      roleSpec,
      cooldownUntil: 0,
      source: '校园生态互动（估算比例）',
      photo: '',
      description: roleSpec.greeting,
      center: { x: startX, y: 1.1, z: startZ },
      topY: 2.8,
      span: 18,
    };

    if (!isCombatOnly) {
      model.hitMesh.userData.pickMeta = meta;
      pickables.push(model.hitMesh);
    }
    model.zombieBodyHit.userData.zombieInfo = { pedId, isHead: false };
    model.zombieHeadHit.userData.zombieInfo = { pedId, isHead: true };
    zombieHitMeshes.push(model.zombieBodyHit, model.zombieHeadHit);

    pedestrians.set(pedId, {
      id: pedId,
      index: i,
      roleSpec,
      model,
      meta,
      isCombatOnly,
      poolExtra: isCombatOnly && i >= BASE_POOL_COUNT,
      isFixed: false,
      isGlb: useGlbPed || Boolean(model.isGlbPed),
      isMeme: useMemePed,
      dormant: isCombatOnly,
      raidRespawnTimer: 0,
      questRing: null,
      state: facePlazaPed ? 'idle' : (rand() > 0.35 ? 'walk' : 'idle'),
      stateTimer: facePlazaPed ? 8.5 : (1.5 + rand() * 4.0),
      targetX: startX,
      targetZ: startZ,
      speed: 1.35 + rand() * 0.45, // 估算：行人步行速度约 1.35–1.80 米/秒
      zombieSpeed: 3.25 + rand() * 1.15, // 估算：丧尸追击速度约 3.25–4.40 米/秒
      variant: 'normal',
      variantLabel: '普通感染者',
      skinColor: '#6b8a57',
      knockMult: 1.0,
      attackDamage: 15,
      attackInterval: 1.05,
      slowTimer: 0,
      exploded: false,
      waveTimer: 0,
      cooldownUntil: 0,
      hp: 115,
      maxHp: 115,
      alive: !isCombatOnly,
      deadTimer: 0,
      hitFlash: 0,
      attackCooldown: 0,
    });
    const createdPed = pedestrians.get(pedId);
    if (!isCombatOnly) {
      createdPed.qualityRank = qualityPeds.length;
      createdPed.qualityHidden = false;
      qualityPeds.push(createdPed);
      if (useGlbPed || model.glbMixer) glbPeds.push(createdPed);
      if (useMemePed && !model.glbMixer) memePeds.push(createdPed);
    }
  }

  await yieldFrame();

  // --- 3. 生成驻守微委托 NPC（与路人共用同一套低模人物系统，统一使用学生模板） ---
  const quests = new Map();
  const questNpcs = data.委托配置 || [];
  let questNpcIdx = 0;
  for (const qNpc of questNpcs) {
    let [qx, qz] = qNpc.pos || defaultSpawn;
    if (!isWalkable(qx, qz, 1.0)) {
      let found = false;
      outerQ: for (const rad of [2.5, 5, 8]) {
        for (let a = 0; a < 16; a += 1) {
          const ang = (a / 16) * Math.PI * 2;
          const cx = qx + Math.cos(ang) * rad;
          const cz = qz + Math.sin(ang) * rad;
          if (isWalkable(cx, cz, 1.0)) {
            qx = cx;
            qz = cz;
            found = true;
            break outerQ;
          }
        }
      }
      if (!found) [qx, qz] = findSafeSpot(qx, qz, 1.0);
    }

    const npcSeed = (0x51ed270b ^ Math.imul(questNpcIdx + 1, 2654435761)) >>> 0;
    // 梗人物固定 NPC：qNpc.memeId 命中已加载的梗模型时用静态 GLB 实例，否则回退低模人物
    const memeTpl = qNpc.memeId && memeTemplates ? memeTemplates[qNpc.memeId] : null;
    const npcTplIdx = !memeTpl && peopleTemplates ? pickPeopleTemplateIndex(peopleTemplates.templates, questNpcIdx, { teacher: false }) : undefined;
    const useGlbNpc = npcTplIdx !== undefined;
    const isMemeNpc = Boolean(memeTpl);
    let model;
    if (memeTpl) {
      model = createMemePedModel(memeTpl, { scaleH: 1.0, phase: (npcSeed % 1000) / 1000 });
    } else if (useGlbNpc) {
      const tpl = peopleTemplates.templates[npcTplIdx];
      const npcScale = 0.97 + ((npcSeed % 700) / 10000); // 估算：固定 NPC 身高系数 0.97–1.04
      model = createPeoplePedModel(tpl, npcScale, peopleTemplates.animSets[tpl.animSet], (npcSeed % 1000) / 1000, npcSeed, {
        seasonKey: currentSeasonKey,
        weatherKey: currentWeatherKey,
      });
    } else {
      model = buildPedestrianModel(qNpc.roleSpec, 1.0);
    }
    model.root.position.set(qx, getGroundY(qx, qz), qz);
    model.root.rotation.y = (plazaBasis && isInPlazaFrontCone(qx, qz))
      ? plazaFrontYaw(qx, qz)
      : rand() * Math.PI * 2;
    // 脚下金色委托光环，便于识别
    const qRingGeo = new THREE.RingGeometry(0.45, 0.60, 20);
    qRingGeo.rotateX(-Math.PI / 2);
    const qRing = new THREE.Mesh(
      qRingGeo,
      new THREE.MeshBasicMaterial({ color: '#e8b343', transparent: true, opacity: 0.72, depthWrite: false })
    );
    qRing.position.y = 0.03;
    model.root.add(qRing);
    lifeGroup.add(model.root);

    const questState = {
      ...qNpc.quest,
      npcId: qNpc.id,
      npcName: qNpc.name,
      spotName: qNpc.spotName,
      status: 'available', // 'available' | 'active' | 'completed'
      progressSet: new Set(),
    };
    quests.set(questState.id, questState);

    const meta = {
      kind: 'pedestrian',
      id: qNpc.id,
      name: `${qNpc.name} [委托]`,
      category: '校园路人',
      roleSpec: qNpc.roleSpec,
      isQuestNpc: true,
      questId: questState.id,
      cooldownUntil: 0,
      source: '校园微委托 NPC（估算比例）',
      photo: '',
      description: qNpc.roleSpec.greeting,
      center: { x: qx, y: 1.1, z: qz },
      topY: 2.8,
      span: 18,
    };

    model.hitMesh.userData.pickMeta = meta;
    pickables.push(model.hitMesh);
    model.zombieBodyHit.userData.zombieInfo = { pedId: qNpc.id, isHead: false };
    model.zombieHeadHit.userData.zombieInfo = { pedId: qNpc.id, isHead: true };
    zombieHitMeshes.push(model.zombieBodyHit, model.zombieHeadHit);

    const createdNpc = {
      id: qNpc.id,
      index: 100 + quests.size,
      roleSpec: qNpc.roleSpec,
      model,
      meta,
      isGlb: useGlbNpc || Boolean(model.isGlbPed),
      isMeme: isMemeNpc,
      isFixed: true,
      questRing: qRing,
      homeX: qx,
      homeZ: qz,
      state: 'idle',
      stateTimer: 1.2 + rand() * 2.4,
      targetX: qx,
      targetZ: qz,
      speed: 1.05 + rand() * 0.28, // 估算：委托 NPC 漫步速度约 1.05–1.33 米/秒
      zombieSpeed: 2.8,
      variant: 'normal',
      variantLabel: '普通感染者',
      skinColor: '#6b8a57',
      knockMult: 1.0,
      attackDamage: 12,
      attackInterval: 1.15,
      slowTimer: 0,
      exploded: false,
      waveTimer: 0,
      cooldownUntil: 0,
      hp: 100,
      maxHp: 100,
      alive: true,
      deadTimer: 0,
      hitFlash: 0,
      attackCooldown: 0,
    };
    pedestrians.set(qNpc.id, createdNpc);
    if (useGlbNpc || model.glbMixer) glbPeds.push(createdNpc);
    if (isMemeNpc && !model.glbMixer) memePeds.push(createdNpc);
    questNpcIdx += 1;
  }

  // 专用精英首领实体（仅末日关底或无尽每 5 波显现，固定预注册命中盒）
  const bossModel = buildPedestrianModel(
    { role: '变异重装督察', shirt: '#5c1922', pants: '#1f1d24', hair: '#151218', prop: 'none' },
    1.62
  );
  const bossAuraGeo = new THREE.RingGeometry(1.15, 1.55, 24);
  bossAuraGeo.rotateX(-Math.PI / 2);
  const bossAura = new THREE.Mesh(
    bossAuraGeo,
    new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
  );
  bossAura.position.y = 0.05;
  bossModel.root.add(bossAura);
  bossModel.root.visible = false;
  lifeGroup.add(bossModel.root);
  bossModel.zombieBodyHit.userData.zombieInfo = { pedId: 'ped_boss', isHead: false };
  bossModel.zombieHeadHit.userData.zombieInfo = { pedId: 'ped_boss', isHead: true };
  zombieHitMeshes.push(bossModel.zombieBodyHit, bossModel.zombieHeadHit);
  const bossPed = {
    id: 'ped_boss',
    index: 999,
    roleSpec: { role: '变异重装督察' },
    model: bossModel,
    meta: { center: { x: defaultSpawn[0], y: 1.5, z: defaultSpawn[1] } },
    isBoss: true,
    isFixed: false,
    questRing: null,
    state: 'idle',
    stateTimer: 0,
    targetX: defaultSpawn[0],
    targetZ: defaultSpawn[1],
    speed: 0,
    zombieSpeed: 4.15,
    variant: 'boss',
    variantLabel: '变异重装督察',
    skinColor: '#4e2835',
    knockMult: 0.14,
    attackDamage: 32,
    attackInterval: 1.10,
    slowTimer: 0,
    slamCooldown: 4.5,
    exploded: false,
    waveTimer: 0,
    cooldownUntil: 0,
    hp: 0,
    maxHp: 1300,
    alive: false,
    deadTimer: 0,
    hitFlash: 0,
    attackCooldown: 0,
  };
  pedestrians.set('ped_boss', bossPed);

  await yieldFrame();

  // --- 4. 额外常驻梗人物路人（首帧撤罩后分批流式挂载，显著缩短进校加载等待时间；仅普通漫游可见） ---
  let ambientStreamCancelled = false;
  let ambientStreamTimer = null;
  function stopAmbientStream() {
    ambientStreamCancelled = true;
    if (ambientStreamTimer !== null) {
      window.clearTimeout(ambientStreamTimer);
      ambientStreamTimer = null;
    }
  }
  if (memeTemplates) {
    const ambientCount = Math.max(
      AMBIENT_MEME_MIN,
      Math.min(AMBIENT_MEME_MAX, Math.round(campusSpots.length * AMBIENT_MEME_SPOT_RATIO))
    );
    const ambientSeeds = [];
    for (const ped of pedestrians.values()) {
      if (ped.isBoss || ped.isCombatOnly || ped.ambientOnly) continue;
      const pos = ped.model.root.position;
      const sx = ped.isFixed && Number.isFinite(ped.homeX) ? ped.homeX : pos.x;
      const sz = ped.isFixed && Number.isFinite(ped.homeZ) ? ped.homeZ : pos.z;
      if (Number.isFinite(sx) && Number.isFinite(sz)) ambientSeeds.push([sx, sz]);
    }
    const ambientSpots = pickDispersedCampusSpots(ambientCount, ambientSeeds, null, 0);
    let streamIdx = 0;
    const STREAM_BATCH = 6;
    const pumpAmbientBatch = () => {
      ambientStreamTimer = null;
      if (ambientStreamCancelled || streamIdx >= ambientSpots.length) return;
      const end = Math.min(ambientSpots.length, streamIdx + STREAM_BATCH);
      for (; streamIdx < end; streamIdx += 1) {
        const i = streamIdx;
        const [spotX, spotZ] = ambientSpots[i];
        const jx = spotX + (rand() - 0.5) * 3.0;
        const jz = spotZ + (rand() - 0.5) * 3.0;
        const ax = isWalkable(jx, jz, 1.2) ? jx : spotX;
        const az = isWalkable(jx, jz, 1.2) ? jz : spotZ;
        const memeId = pickMemeTemplateId(memeTemplates, i);
        const memeTpl = memeId ? memeTemplates[memeId] : null;
        if (!memeTpl) continue;
        const roleSpec = pedRoles[(PED_COUNT + i) % pedRoles.length];
        const memeScale = 0.90 + rand() * 0.16; // 估算：梗人物个体身高微差（0.90–1.06）
        const model = createMemePedModel(memeTpl, { scaleH: memeScale, phase: rand() });
        model.shadowMeshes = [];
        model.root.traverse((o) => {
          if (o.isMesh && o.castShadow) model.shadowMeshes.push(o);
        });
        const facePlazaAmb = Boolean(plazaBasis && isInPlazaFrontCone(ax, az));
        model.root.position.set(ax, getGroundY(ax, az), az);
        model.root.rotation.y = facePlazaAmb ? plazaFrontYaw(ax, az) : (rand() * Math.PI * 2);
        model.zombieBodyHit.visible = false;
        model.zombieHeadHit.visible = false;
        if (apocalypseMode) model.root.visible = false;
        lifeGroup.add(model.root);

        const pedId = `meme_amb_${i + 1}`;
        const meta = {
          kind: 'pedestrian',
          id: pedId,
          name: `${roleSpec.role}`,
          category: '校园路人',
          roleSpec,
          cooldownUntil: 0,
          source: '校园生态互动（估算比例）',
          photo: '',
          description: roleSpec.greeting,
          center: { x: ax, y: 1.1, z: az },
          topY: 2.8,
          span: 18,
        };
        model.hitMesh.userData.pickMeta = meta;
        pickables.push(model.hitMesh);

        pedestrians.set(pedId, {
          id: pedId,
          index: 200 + i,
          roleSpec,
          model,
          meta,
          isCombatOnly: false,
          poolExtra: false,
          isFixed: false,
          ambientOnly: true,
          isGlb: Boolean(model.isGlbPed),
          isMeme: true,
          dormant: false,
          raidRespawnTimer: 0,
          questRing: null,
          homeX: ax,
          homeZ: az,
          state: facePlazaAmb ? 'idle' : (rand() > 0.3 ? 'walk' : 'idle'),
          stateTimer: facePlazaAmb ? 8.5 : (1.5 + rand() * 4.0),
          targetX: ax,
          targetZ: az,
          speed: 1.15 + rand() * 0.4, // 估算：梗人物步行速度约 1.15–1.55 米/秒
          zombieSpeed: 3.25 + rand() * 1.15,
          variant: 'normal',
          variantLabel: '校园路人',
          skinColor: '#6b8a57',
          knockMult: 1.0,
          attackDamage: 15,
          attackInterval: 1.05,
          slowTimer: 0,
          exploded: false,
          waveTimer: 0,
          cooldownUntil: 0,
          hp: 115,
          maxHp: 115,
          alive: true,
          deadTimer: 0,
          hitFlash: 0,
          attackCooldown: 0,
        });
        const createdAmbient = pedestrians.get(pedId);
        createdAmbient.ambientRank = ambientPeds.length;
        createdAmbient.qualityHidden = false;
        ambientPeds.push(createdAmbient);
        if (model.glbMixer) glbPeds.push(createdAmbient);
        else memePeds.push(createdAmbient);
      }
      applyQualityVisibility();
      if (!ambientStreamCancelled && streamIdx < ambientSpots.length) {
        ambientStreamTimer = window.setTimeout(pumpAmbientBatch, 55);
      }
    };
    ambientStreamTimer = window.setTimeout(pumpAmbientBatch, 260);
  }

  function spawnBoss(nearPos, waveNum = 4) {
    if (!apocalypseMode) return null;
    let bx = defaultSpawn[0];
    let bz = defaultSpawn[1];
    if (campusSpots.length > 0) {
      const anchor = objectiveFocus || nearPos || { x: defaultSpawn[0], z: defaultSpawn[1] };
      const candidates = campusSpots.filter(([sx, sz]) => {
        const d = Math.hypot(sx - anchor.x, sz - anchor.z);
        return d >= 18 && d <= 42;
      });
      const wideCandidates = candidates.length > 0 ? candidates : campusSpots.filter(([sx, sz]) => {
        const d = Math.hypot(sx - anchor.x, sz - anchor.z);
        return d >= 14 && d <= 68;
      });
      const pool = wideCandidates.length > 0 ? wideCandidates : campusSpots;
      const pick = pool[Math.floor(rand() * pool.length)];
      bx = pick[0];
      bz = pick[1];
    }
    const m = bossPed.model;
    bossPed.maxHp = Math.round(780 + waveNum * 180);
    bossPed.hp = bossPed.maxHp;
    bossPed.alive = true;
    bossPed.deadTimer = 0;
    bossPed.hitFlash = 0;
    bossPed.slowTimer = 0;
    bossPed.attackCooldown = 1.1;
    bossPed.slamCooldown = 4.6;
    bossPed.zombieSpeed = Math.min(4.6, 3.45 + (waveNum - 1) * 0.16);
    m.root.position.set(bx, getGroundY(bx, bz), bz);
    m.root.rotation.set(0, rand() * Math.PI * 2, 0);
    m.body.scale.setScalar(m.origScale);
    m.skinMat.color.set(bossPed.skinColor);
    m.bruteArmor.visible = true;
    m.bomberSacs.visible = false;
    for (const ze of m.zombieEyes) ze.visible = true;
    m.zEyeMat.color.set('#ff1e42');
    m.zombieBodyHit.visible = true;
    m.zombieHeadHit.visible = true;
    m.root.visible = true;
    spawnShockwave(bx, getGroundY(bx, bz), bz, 8.5, '#ef4444');
    return bossPed;
  }

  function getBossState() {
    if (!apocalypseMode || !bossPed.alive) return null;
    return {
      alive: true,
      name: bossPed.variantLabel,
      hp: bossPed.hp,
      maxHp: bossPed.maxHp,
      x: bossPed.model.root.position.x,
      z: bossPed.model.root.position.z,
    };
  }

  function pickZombieVariant(idx) {
    const bomberBias = apocalypseMods.bomberBias || 0;
    if (raidStealthMode) {
      // 凌晨搜打撤保留旧逻辑与初始编号保底
      if (idx !== undefined) {
        if (idx % 7 === 1 || idx % 7 === 4) return 'runner';
        if (idx % 9 === 3) return 'brute';
        if (idx % 10 === 6) return 'bomber';
      }
      const r = rand();
      const runnerCut = Math.min(0.38, 0.26 + (apocalypseWave - 1) * 0.03);
      const bruteCut = runnerCut + Math.min(0.26, 0.15 + (apocalypseWave - 1) * 0.025);
      const bomberCut = bruteCut + Math.min(0.28, 0.12 + bomberBias + (apocalypseWave - 1) * 0.02);
      if (r < runnerCut) return 'runner';
      if (r < bruteCut) return 'brute';
      if (r < bomberCut) return 'bomber';
      return 'normal';
    }
    // 午夜：按 10 档表累计概率抽取，去掉编号保底；bomberBias 只从普通占比扣除
    const row = getZombieTierRow();
    const runnerCut = row.runner / 100;
    const bruteCut = runnerCut + row.brute / 100;
    const bomberShare = Math.max(0, Math.min(row.bomber / 100 + bomberBias, (row.bomber + row.normal) / 100));
    const bomberCut = bruteCut + bomberShare;
    const r = rand();
    if (r < runnerCut) return 'runner';
    if (r < bruteCut) return 'brute';
    if (r < bomberCut) return 'bomber';
    return 'normal';
  }

  function applyZombieVariant(ped, variant) {
    const m = ped.model;
    const baseS = m.origScale;
    ped.variant = variant;
    ped.slowTimer = 0;
    ped.exploded = false;
    m.bruteArmor.visible = false;
    m.bomberSacs.visible = false;

    // 午夜走 10 档表；凌晨搜打撤沿用原波次曲线（乘数基准与随机区间保持不变）
    const tierRow = raidStealthMode ? null : getZombieTierRow();
    const isApocalypseOnly = !raidStealthMode;
    const waveBoost = 1 + Math.min(isApocalypseOnly ? 1.0 : 1.4, (apocalypseWave - 1) * (isApocalypseOnly ? 0.12 : 0.18));
    const waveSpeedMult = 1 + Math.min(isApocalypseOnly ? 0.2 : 0.28, (apocalypseWave - 1) * (isApocalypseOnly ? 0.032 : 0.045));
    const hpScale = isApocalypseOnly ? 0.78 : 1.0;
    const speedScale = isApocalypseOnly ? 0.82 : 1.0;
    const intervalScale = isApocalypseOnly ? 1.25 : 1.0;
    const hpMult = tierRow ? tierRow.hp : waveBoost * hpScale;
    const speedMult = tierRow ? tierRow.speed : waveSpeedMult * speedScale;
    const intervalMult = tierRow ? tierRow.interval : intervalScale;
    if (variant === 'runner') {
      ped.variantLabel = '疾行感染者';
      ped.maxHp = Math.round(85 * hpMult);
      ped.zombieSpeed = (6.65 + rand() * 1.35) * speedMult; // 估算：高速突袭变体，超过战斗步行速度
      ped.skinColor = '#a3bd4b';
      ped.knockMult = 1.05;
      ped.attackDamage = 12;
      ped.attackInterval = 0.68 * intervalMult;
      m.body.scale.set(0.90 * baseS, 0.96 * baseS, 0.90 * baseS);
      m.zEyeMat.color.set('#ffae2b');
    } else if (variant === 'brute') {
      ped.variantLabel = '重装巨汉';
      ped.maxHp = Math.round(360 * hpMult);
      ped.zombieSpeed = (2.65 + rand() * 0.55) * speedMult; // 估算：重甲坦克变体
      ped.skinColor = '#495d52';
      ped.knockMult = 0.22;
      ped.attackDamage = 30;
      ped.attackInterval = 1.30 * intervalMult;
      m.body.scale.set(1.38 * baseS, 1.32 * baseS, 1.38 * baseS);
      m.zEyeMat.color.set('#ff2b8a');
      m.bruteArmor.visible = true;
    } else if (variant === 'bomber') {
      ped.variantLabel = '毒爆体';
      ped.maxHp = Math.round(110 * hpMult);
      ped.zombieSpeed = (4.10 + rand() * 0.80) * speedMult; // 估算：中高速逼近自爆
      ped.skinColor = '#557e3f';
      ped.knockMult = 0.85;
      ped.attackDamage = 22;
      ped.attackInterval = 0.98 * intervalMult;
      m.body.scale.set(1.08 * baseS, 1.02 * baseS, 1.08 * baseS);
      m.zEyeMat.color.set('#b6ff38');
      m.bomberSacs.visible = true;
    } else {
      ped.variantLabel = '普通感染者';
      ped.maxHp = Math.round(115 * hpMult);
      ped.zombieSpeed = (3.25 + rand() * 1.15) * speedMult;
      ped.skinColor = '#6b8a57';
      ped.knockMult = 0.92;
      ped.attackDamage = 15;
      ped.attackInterval = 1.05 * intervalMult;
      m.body.scale.setScalar(baseS);
      m.zEyeMat.color.set('#ff3428');
    }
    ped.hp = ped.maxHp;
    m.skinMat.color.set(ped.skinColor);
  }

  function spawnShockwave(x, y, z, maxR = 5.6, color = '#94f238') {
    const geo = new THREE.SphereGeometry(1, 14, 10);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.55,
      wireframe: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.8, z);
    lifeGroup.add(mesh);
    shockwaves.push({ mesh, age: 0, life: 0.42, maxR });
  }

  function triggerBomberExplosion(bomberPed, playerPos) {
    if (!bomberPed || bomberPed.exploded) return;
    bomberPed.exploded = true;
    bomberPed.alive = false;
    bomberPed.hp = 0;
    bomberPed.deadTimer = respawnDelayForCurrentTier();
    bomberPed.model.zombieBodyHit.visible = false;
    bomberPed.model.zombieHeadHit.visible = false;
    bomberPed.model.bomberSacs.visible = false;

    const bx = bomberPed.model.root.position.x;
    const by = bomberPed.model.root.position.y;
    const bz = bomberPed.model.root.position.z;
    const radius = 6.2;
    spawnShockwave(bx, by, bz, radius, '#9eff3b');

    if (playerPos) {
      const pDist = Math.hypot(playerPos.x - bx, playerPos.z - bz);
      if (pDist <= radius && playerAttackCallback) {
        const dmg = Math.max(12, Math.round(34 * (1 - pDist / (radius + 1.8))));
        playerAttackCallback(dmg);
      }
    }

    const blastHits = [];
    for (const other of pedestrians.values()) {
      if (!other.alive || other.id === bomberPed.id || other.ambientOnly) continue;
      const ox = other.model.root.position.x;
      const oz = other.model.root.position.z;
      const dist = Math.hypot(ox - bx, oz - bz);
      if (dist <= radius + 0.6) {
        const kDir = new THREE.Vector3(ox - bx, 0, oz - bz);
        if (kDir.lengthSq() > 0.001) kDir.normalize();
        const res = damageZombie(other.id, 28, kDir, { fromBlast: true });
        if (res.hit) {
          blastHits.push({
            pedId: other.id,
            x: ox,
            y: other.model.root.position.y + 1.4,
            z: oz,
            dmg: 28,
            killed: res.killed,
            variantLabel: other.variantLabel,
          });
        }
      }
    }
    if (onZombieBlastCallback) {
      onZombieBlastCallback({ x: bx, y: by + 1.2, z: bz, blastHits });
    }
  }

  // 午夜初始分散：最远点采样把丧尸尽量均匀铺满全校道路（固定 NPC 岗位作为已占种子点）
  function pickDispersedCampusSpots(count, seedPoints, excludeCenter, excludeRadius) {
    if (count <= 0 || campusSpots.length === 0) return [];
    let pool = campusSpots;
    if (excludeCenter && excludeRadius > 0) {
      const filtered = campusSpots.filter(([sx, sz]) => Math.hypot(sx - excludeCenter.x, sz - excludeCenter.z) >= excludeRadius);
      if (filtered.length >= count) pool = filtered;
    }
    if (pool.length <= count) return pool.map(([x, z]) => [x, z]);
    const minD = new Float64Array(pool.length);
    let hasSeed = false;
    for (let i = 0; i < pool.length; i += 1) {
      let best = Infinity;
      if (seedPoints && seedPoints.length > 0) {
        for (const [px, pz] of seedPoints) {
          const d = Math.hypot(pool[i][0] - px, pool[i][1] - pz);
          if (d < best) best = d;
        }
        if (Number.isFinite(best)) hasSeed = true;
      }
      minD[i] = best;
    }
    const chosen = [];
    if (!hasSeed) {
      const startIdx = Math.floor(rand() * pool.length);
      const [sx, sz] = pool[startIdx];
      chosen.push([sx, sz]);
      for (let i = 0; i < pool.length; i += 1) {
        const d = Math.hypot(pool[i][0] - sx, pool[i][1] - sz);
        if (d < minD[i]) minD[i] = d;
      }
    }
    for (let k = chosen.length; k < count; k += 1) {
      let bestIdx = -1;
      let bestD = 0;
      for (let i = 0; i < pool.length; i += 1) {
        if (minD[i] > bestD) { bestD = minD[i]; bestIdx = i; }
      }
      if (bestIdx < 0) break;
      const [cx, cz] = pool[bestIdx];
      chosen.push([cx, cz]);
      minD[bestIdx] = 0;
      for (let i = 0; i < pool.length; i += 1) {
        const d = Math.hypot(pool[i][0] - cx, pool[i][1] - cz);
        if (d < minD[i]) minD[i] = d;
      }
    }
    return chosen;
  }

  // 午夜丧尸在各自固定活动范围内游荡；被击退/引走后优先走回范围
  function pickZombieRoamTarget(ped, pos) {
    const hx = ped.roamHomeX;
    const hz = ped.roamHomeZ;
    const rr = ped.roamRadius || 10;
    if (!Number.isFinite(hx) || !Number.isFinite(hz)) return pickWalkTarget(pos.x, pos.z, 8, 26);
    if (Math.hypot(pos.x - hx, pos.z - hz) > rr * 0.85) {
      const back = pickWalkTarget(hx, hz, 0, rr * 0.7, hx, hz, rr * 0.85);
      return back || [hx, hz];
    }
    const next = pickWalkTarget(pos.x, pos.z, 2.5, 7.5, hx, hz, rr);
    return next || pickWalkTarget(pos.x, pos.z, 2.5, 7.5, pos.x, pos.z, rr * 1.35);
  }

  function respawnZombieNear(ped, playerPos, minDist = 20, maxDist = 52) {
    let rx = ped.isFixed ? ped.homeX : ped.model.root.position.x;
    let rz = ped.isFixed ? ped.homeZ : ped.model.root.position.z;
    const homeX = ped.roamHomeX;
    const homeZ = ped.roamHomeZ;
    if (!raidStealthMode && Number.isFinite(homeX) && Number.isFinite(homeZ)) {
      // 午夜：在各自固定活动范围内重生，不再刷到玩家/目标周围；避开玩家 12m 内（不贴脸刷出），
      // 若整个活动范围都被玩家占住则暂不重生并 2.5s 后重试
      const rr = ped.roamRadius || 10;
      const safeDist = 12;
      const farFromPlayer = (x, z) => !playerPos || Math.hypot(x - playerPos.x, z - playerPos.z) >= safeDist;
      let spot = pickWalkTarget(homeX, homeZ, 0, rr * 0.8, homeX, homeZ, rr * 0.9);
      if (spot && !farFromPlayer(spot[0], spot[1])) spot = null;
      if (!spot && playerPos) {
        for (let k = 0; k < 18 && !spot; k += 1) {
          const ang = (k / 18) * Math.PI * 2 + rand() * 0.4;
          const rad = rr * (0.35 + 0.55 * ((k % 4) / 3));
          const cx = homeX + Math.cos(ang) * rad;
          const cz = homeZ + Math.sin(ang) * rad;
          if (!farFromPlayer(cx, cz)) continue;
          if (!isWalkable(cx, cz, 1.1)) continue;
          if (!isWalkable((cx + homeX) * 0.5, (cz + homeZ) * 0.5, 0.9)) continue;
          spot = [cx, cz];
        }
      }
      if (spot) {
        rx = spot[0];
        rz = spot[1];
      } else if (farFromPlayer(homeX, homeZ)) {
        rx = homeX;
        rz = homeZ;
      } else {
        ped.deadTimer = 2.5;
        return false;
      }
    } else if (campusSpots.length > 0) {
      const anchor = !raidStealthMode && objectiveFocus && rand() < 0.68 ? objectiveFocus : playerPos;
      const candidates = anchor
        ? campusSpots.filter(([sx, sz]) => {
            const d = Math.hypot(sx - anchor.x, sz - anchor.z);
            return d >= minDist && d <= maxDist;
          })
        : campusSpots;
      const fallback = candidates.length > 0 || !anchor
        ? candidates
        : campusSpots.filter(([sx, sz]) => Math.hypot(sx - anchor.x, sz - anchor.z) >= Math.min(16, minDist));
      const pool = fallback.length > 0 ? fallback : campusSpots;
      const pick = pool[Math.floor(rand() * pool.length)];
      rx = pick[0];
      rz = pick[1];
    }
    ped.model.root.position.set(rx, getGroundY(rx, rz), rz);
    ped.model.root.rotation.set(0, rand() * Math.PI * 2, 0);
    applyZombieVariant(ped, pickZombieVariant());
    ped.alive = true;
    ped.deadTimer = 0;
    ped.hitFlash = 0;
    ped.attackCooldown = 0;
    ped.alertFocus = null;
    ped.alertTimer = 0;
    ped.aggro = false;
    ped.aggroTimer = 0;
    ped.state = 'idle';
    ped.stateTimer = 0.8 + rand() * 2.2;
    ped.targetX = rx;
    ped.targetZ = rz;
    applyZombieWakeVisuals(ped);
    ped.model.zombieBodyHit.visible = true;
    ped.model.zombieHeadHit.visible = true;
  }

  // 画质分级：中/低画质减少随机路人数量并关闭路人投影；末日模式期间保留全部路人充当丧尸池
  function applyQualityVisibility() {
    const castShadowOn = currentQualityTier === 'high';
    const visibleLimit = currentQualityTier === 'low' ? 8 : currentQualityTier === 'medium' ? 12 : qualityPeds.length;
    for (const ped of qualityPeds) {
      const m = ped.model;
      for (const mesh of m.shadowMeshes || []) mesh.castShadow = castShadowOn;
      if (apocalypseMode) {
        ped.qualityHidden = false;
        continue;
      }
      const hide = ped.qualityRank >= visibleLimit;
      ped.qualityHidden = hide;
      if (hide) {
        m.root.visible = false;
        m.hitMesh.visible = false;
        const idx = pickables.indexOf(m.hitMesh);
        if (idx !== -1) pickables.splice(idx, 1);
      } else {
        m.root.visible = true;
        m.hitMesh.visible = true;
        if (!pickables.includes(m.hitMesh)) pickables.push(m.hitMesh);
      }
    }
    // 额外梗人物：按画质档限制可见数量；午夜/凌晨（apocalypseMode）全部退场且不可交互
    const ambientLimit = currentQualityTier === 'low'
      ? Math.min(ambientPeds.length, AMBIENT_VISIBLE_LIMIT.low)
      : currentQualityTier === 'medium'
        ? Math.min(ambientPeds.length, AMBIENT_VISIBLE_LIMIT.medium)
        : ambientPeds.length;
    for (const ped of ambientPeds) {
      const m = ped.model;
      for (const mesh of m.shadowMeshes || []) mesh.castShadow = castShadowOn;
      const hide = apocalypseMode || ped.ambientRank >= ambientLimit;
      ped.qualityHidden = hide;
      if (hide) {
        m.root.visible = false;
        m.hitMesh.visible = false;
        const idx = pickables.indexOf(m.hitMesh);
        if (idx !== -1) pickables.splice(idx, 1);
      } else {
        m.root.visible = true;
        m.hitMesh.visible = true;
        if (!pickables.includes(m.hitMesh)) pickables.push(m.hitMesh);
      }
    }
  }

  function setQuality(tier) {
    currentQualityTier = tier === 'low' || tier === 'medium' ? tier : 'high';
    applyQualityVisibility();
  }

  function setApocalypseMode(enabled, playerPos = null, opts = {}) {
    apocalypseMode = Boolean(enabled);
    apocalypsePaused = false;
    apocalypseWave = 1;
    raidStealthMode = Boolean(opts.stealth);
    raidDetectRange = opts.detectRange || 22;
    raidAggroSpeed = Number.isFinite(opts.speedScale) ? Math.max(0.8, opts.speedScale) : 1.0;
    raidActiveLimit = Number.isFinite(opts.activeLimit) ? opts.activeLimit : 999;
    catCombatDmgMult = 1.0;
    catCombatCdMult = 1.0;
    objectiveFocus = null;
    lureFocus = null;
    lureTimer = 0;
    questBeaconGroup.visible = !apocalypseMode && Boolean(questTargetPos);
    for (const c of cats.values()) {
      const isMidnightAlly = apocalypseMode && c.meta.affinityLevel >= CAT_MAX_AFFINITY;
      c.model.root.visible = !apocalypseMode || isMidnightAlly;
      c.attackCooldown = 0;
      c.lungeTimer = 0;
    }
    for (const a of animals.values()) a.model.root.visible = !apocalypseMode;

    // 午夜：所有丧尸尽量分散到全校道路，各自在固定小范围内游荡（不再围着玩家 22–90m 生成）
    let midnightSpots = [];
    if (apocalypseMode && !raidStealthMode && campusSpots.length > 0) {
      const fixedHomes = [];
      let movableCount = 0;
      for (const ped of pedestrians.values()) {
        if (ped.isBoss || ped.ambientOnly) continue;
        if (ped.isFixed && Number.isFinite(ped.homeX) && Number.isFinite(ped.homeZ)) fixedHomes.push([ped.homeX, ped.homeZ]);
        else movableCount += 1;
      }
      midnightSpots = pickDispersedCampusSpots(movableCount, fixedHomes, playerPos, 16);
      // 保证主线阶段目标点附近有 1–2 只丧尸的固定活动点（目标点只吸引 30m 内），避免 holdout 完全空场
      const stagePts = (data.fps配置?.阶段 || [])
        .map((st) => st && st.pos)
        .filter((p) => Array.isArray(p) && p.length >= 2);
      if (stagePts.length > 0 && midnightSpots.length > 0) {
        const usedIdx = new Set();
        for (const [px, pz] of stagePts) {
          let nearCount = 0;
          for (const [hx, hz] of fixedHomes) if (Math.hypot(hx - px, hz - pz) <= MIDNIGHT_OBJECTIVE_RANGE) nearCount += 1;
          for (const [sx, sz] of midnightSpots) if (Math.hypot(sx - px, sz - pz) <= MIDNIGHT_OBJECTIVE_RANGE) nearCount += 1;
          let need = Math.max(0, 2 - nearCount);
          while (need > 0) {
            let farIdx = -1;
            let farD = -1;
            for (let i = 0; i < midnightSpots.length; i += 1) {
              if (usedIdx.has(i)) continue;
              const [sx, sz] = midnightSpots[i];
              const dStage = Math.hypot(sx - px, sz - pz);
              if (dStage <= MIDNIGHT_OBJECTIVE_RANGE) continue;
              let keepForOther = false;
              for (const [ox, oz] of stagePts) {
                if (ox === px && oz === pz) continue;
                if (Math.hypot(sx - ox, sz - oz) <= MIDNIGHT_OBJECTIVE_RANGE) { keepForOther = true; break; }
              }
              if (keepForOther) continue;
              if (dStage > farD) { farD = dStage; farIdx = i; }
            }
            if (farIdx < 0) break;
            const cand = pickWalkTarget(px, pz, 18, 26, px, pz, MIDNIGHT_OBJECTIVE_RANGE - 2);
            if (!cand) break;
            midnightSpots[farIdx] = [cand[0], cand[1]];
            usedIdx.add(farIdx);
            nearCount += 1;
            need -= 1;
          }
        }
      }
    }
    let midnightSpotIdx = 0;

    let activeIdx = 0;
    for (const ped of pedestrians.values()) {
      const m = ped.model;
      m.root.rotation.x = 0;
      m.root.rotation.z = 0;
      ped.alertFocus = null;
      ped.alertTimer = 0;
      ped.dormant = false;
      ped.raidRespawnTimer = 0;
      // 额外常驻梗人物只属于普通漫游：午夜/凌晨直接退场（不计入存活敌人、不参与任何战斗/重生逻辑）
      if (ped.ambientOnly) {
        ped.alive = !apocalypseMode;
        m.root.visible = !apocalypseMode;
        m.zombieBodyHit.visible = false;
        m.zombieHeadHit.visible = false;
        for (const ze of m.zombieEyes) ze.visible = false;
        if (!apocalypseMode) {
          ped.state = 'idle';
          ped.stateTimer = 0.5 + rand() * 1.5;
          m.skinMat.color.set(m.origSkin);
          m.shirtMat.color.set(m.origShirt);
          m.root.position.y = getGroundY(m.root.position.x, m.root.position.z);
        }
        continue;
      }
      if (ped.isBoss) {
        ped.alive = false;
        ped.hp = 0;
        ped.deadTimer = 0;
        m.root.visible = false;
        m.zombieBodyHit.visible = false;
        m.zombieHeadHit.visible = false;
        continue;
      }
      if (!apocalypseMode && ped.isCombatOnly) {
        ped.alive = false;
        ped.dormant = true;
        m.root.visible = false;
        m.zombieBodyHit.visible = false;
        m.zombieHeadHit.visible = false;
        continue;
      }
      if (apocalypseMode && activeIdx >= raidActiveLimit) {
        ped.alive = false;
        ped.dormant = true;
        m.root.visible = false;
        m.zombieBodyHit.visible = false;
        m.zombieHeadHit.visible = false;
        activeIdx += 1;
        continue;
      }
      activeIdx += 1;
      ped.alive = true;
      m.root.visible = true;
      ped.deadTimer = 0;
      ped.hitFlash = 0;
      ped.attackCooldown = 0;
      ped.slowTimer = 0;
      ped.exploded = false;
      m.zombieBodyHit.visible = apocalypseMode;
      m.zombieHeadHit.visible = apocalypseMode;
      if (ped.questRing) ped.questRing.visible = !apocalypseMode;
      for (const ze of m.zombieEyes) ze.visible = apocalypseMode;

      if (apocalypseMode) {
        applyZombieVariant(ped, pickZombieVariant(ped.index));
        if (m.shirtMat && m.origShirt) {
          m.shirtMat.color.set(m.origShirt);
          if (typeof m.shirtMat.color.multiplyScalar === 'function') m.shirtMat.color.multiplyScalar(0.55);
        }
        ped.aggro = false;
        ped.aggroTimer = 0;
        if (!raidStealthMode) {
          let sx = m.root.position.x;
          let sz = m.root.position.z;
          if (ped.isFixed && Number.isFinite(ped.homeX) && Number.isFinite(ped.homeZ)) {
            // 固定 NPC 午夜在自己的原位附近活动
            sx = ped.homeX;
            sz = ped.homeZ;
          } else if (midnightSpots.length > 0) {
            const spot = midnightSpots[midnightSpotIdx % midnightSpots.length];
            midnightSpotIdx += 1;
            sx = spot[0];
            sz = spot[1];
          }
          m.root.position.set(sx, getGroundY(sx, sz), sz);
          m.root.rotation.y = rand() * Math.PI * 2;
          ped.roamHomeX = sx;
          ped.roamHomeZ = sz;
          ped.roamRadius = (ped.isMeme && ped.isFixed) ? 0.01 : (ped.isFixed ? 8 + rand() * 4 : 9 + rand() * 5);
          ped.state = 'idle';
          ped.stateTimer = 0.8 + rand() * 2.8;
          ped.targetX = sx;
          ped.targetZ = sz;
        } else if (playerPos && Math.hypot(m.root.position.x - playerPos.x, m.root.position.z - playerPos.z) < 18) {
          respawnZombieNear(ped, playerPos, 36, 80);
        }
      } else {
        ped.aggro = false;
        ped.aggroTimer = 0;
        ped.roamHomeX = undefined;
        ped.roamHomeZ = undefined;
        ped.roamRadius = undefined;
        ped.variant = 'normal';
        ped.variantLabel = '校园路人';
        m.body.scale.setScalar(m.origScale);
        m.bruteArmor.visible = false;
        m.bomberSacs.visible = false;
        m.zEyeMat.color.set('#ff3428');
        m.skinMat.color.set(m.origSkin);
        m.shirtMat.color.set(m.origShirt);
        m.leftArm.rotation.set(0, 0, 0);
        m.rightArm.rotation.set(0, 0, 0);
        m.leftLeg.rotation.set(0, 0, 0);
        m.rightLeg.rotation.set(0, 0, 0);
        if (ped.isFixed) {
          m.root.position.set(ped.homeX, getGroundY(ped.homeX, ped.homeZ), ped.homeZ);
        } else {
          m.root.position.y = getGroundY(m.root.position.x, m.root.position.z);
        }
      }
    }
    if (!apocalypseMode) {
      for (const sw of shockwaves) {
        lifeGroup.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        sw.mesh.material.dispose();
      }
      shockwaves.length = 0;
    }
    applyQualityVisibility();
  }

  function damageZombie(pedId, dmg, knockDir, opts = {}) {
    const ped = pedestrians.get(pedId);
    if (!ped || !ped.alive || ped.ambientOnly || !apocalypseMode) return { hit: false, killed: false };
    ped.hp -= dmg;
    ped.hitFlash = 0.14;
    // 被击中后进入追击并短暂保持（远程命中也会朝玩家方向逼近）
    ped.aggro = true;
    ped.aggroTimer = Math.max(ped.aggroTimer || 0, 10);
    if (opts.slowSec) ped.slowTimer = Math.max(ped.slowTimer, opts.slowSec);
    ped.model.skinMat.color.set(opts.slowSec ? '#5ec8ff' : '#b83c35');

    // 受击击退（依据丧尸重量缩放并沿线段步进校验可行走边界）
    if (knockDir) {
      const kScale = (opts.knockDist || 0.65) * ped.knockMult;
      applyKnockbackStep(ped.model.root.position, knockDir.x * kScale, knockDir.z * kScale, 1.0);
    }

    if (ped.hp <= 0) {
      ped.hp = 0;
      ped.alive = false;
      ped.deadTimer = respawnDelayForCurrentTier();
      ped.model.zombieBodyHit.visible = false;
      ped.model.zombieHeadHit.visible = false;
      ped.model.bruteArmor.visible = false;
      if (ped.variant === 'bomber' && !opts.fromBlast) {
        triggerBomberExplosion(ped, opts.playerPos || null);
      } else {
        ped.model.bomberSacs.visible = false;
      }
      return { hit: true, killed: true, variant: ped.variant, variantLabel: ped.variantLabel };
    }
    return { hit: true, killed: false, variant: ped.variant, variantLabel: ped.variantLabel };
  }

  function getAliveZombieCount() {
    let count = 0;
    for (const ped of pedestrians.values()) {
      if (ped.alive && !ped.ambientOnly) count += 1;
    }
    return count;
  }

  function countAliveZombiesInRadius(x, z, radius) {
    let count = 0;
    for (const ped of pedestrians.values()) {
      if (!ped.alive || ped.ambientOnly) continue;
      if (Math.hypot(ped.model.root.position.x - x, ped.model.root.position.z - z) <= radius) {
        count += 1;
      }
    }
    return count;
  }

  function getZombieRadarPoints() {
    const list = [];
    for (const ped of pedestrians.values()) {
      if (!ped.alive || ped.ambientOnly) continue;
      list.push({
        x: ped.model.root.position.x,
        z: ped.model.root.position.z,
        variant: ped.variant,
      });
    }
    return list;
  }

  function getAffinityLevelFromScore(score) {
    if (score <= 0.001) return 0;
    return Math.min(CAT_MAX_AFFINITY, Math.ceil(score - 1e-4));
  }

  function getAffinityLabel(level) {
    return ['初识', '眼熟', '亲近', '挚友 · 漫步随行', '黏人精 · 漫步随行', '灵魂猫友 · 随行 · 午夜助战'][Math.min(5, level)] || '初识';
  }

  function acceptQuest(questId) {
    const q = quests.get(questId);
    if (!q) return { ok: false, message: '未找到该委托。' };
    if (q.status !== 'available') return { ok: false, message: q.status === 'completed' ? '该委托已完成啦。' : '该委托正在进行中。' };
    q.status = 'active';
    const npc = pedestrians.get(q.npcId);
    if (npc) {
      npc.waveTimer = 2.0;
      spawnBubble(npc.model.root.position.x, 2.35, npc.model.root.position.z, '拜托你啦!', 'rgba(44, 122, 109, 0.94)', 2.4);
    }
    return { ok: true, quest: q, message: `已接取委托「${q.title}」：${q.desc}` };
  }

  function recordQuestProgress(event, addFoodFn) {
    if (!event) return [];
    const completedList = [];
    for (const q of quests.values()) {
      if (q.status !== 'active') continue;
      const targetNames = Array.isArray(q.targetNames) ? q.targetNames : [];
      const targetCats = Array.isArray(q.targetCats) ? q.targetCats : [];
      let hit = false;
      if ((q.type === 'visit_name' || q.type === 'cross_campus_send') && event.type === 'visit' && targetNames.includes(event.name)) {
        hit = true;
      } else if (q.type === 'visit_heritage' && event.type === 'visit' && (targetNames.includes(event.name) || event.kind === 'ancient_tree')) {
        hit = true;
      } else if (q.type === 'feed_cat' && event.type === 'feed_cat' && targetCats.includes(event.catId)) {
        hit = true;
      } else if (q.type === 'feed_cats' && event.type === 'feed_cat' && targetCats.includes(event.catId)) {
        q.progressSet.add(event.catId);
        if (q.progressSet.size >= targetCats.length) hit = true;
      }

      if (hit) {
        q.status = 'completed';
        if (addFoodFn) addFoodFn(q.rewardFood);
        const npc = pedestrians.get(q.npcId);
        if (npc) {
          spawnBubble(npc.model.root.position.x, 2.4, npc.model.root.position.z, `委托达成 +${q.rewardFood} 份!`, 'rgba(202, 122, 44, 0.95)', 2.8);
        }
        completedList.push(q);
      }
    }
    return completedList;
  }

  function getQuests() {
    return Array.from(quests.values()).map((q) => ({
      ...q,
      progressCount: q.progressSet.size,
      totalCount: q.targetCats ? q.targetCats.length : 1,
    }));
  }

  function pickWalkTarget(cx, cz, minDist, maxDist, anchorX = cx, anchorZ = cz, maxRadiusFromAnchor = Infinity) {
    for (let attempt = 0; attempt < 18; attempt += 1) {
      const ang = rand() * Math.PI * 2;
      const dist = minDist + rand() * (maxDist - minDist);
      const nx = cx + Math.cos(ang) * dist;
      const nz = cz + Math.sin(ang) * dist;
      if (Math.hypot(nx - anchorX, nz - anchorZ) > maxRadiusFromAnchor) continue;
      if (!isWalkable(nx, nz, 1.1)) continue;
      // 校验中点也不可跨水/穿墙
      const mx = (cx + nx) * 0.5;
      const mz = (cz + nz) * 0.5;
      if (!isWalkable(mx, mz, 0.9)) continue;
      return [nx, nz];
    }
    return null;
  }

  // 投喂小猫：按猫咪性格与亲密度触发不同 3D 动作与反馈
  function feedCat(catId, consumeFoodFn) {
    const cat = cats.get(catId);
    if (!cat) return { ok: false, message: '未找到该小猫。' };
    if (!consumeFoodFn || !consumeFoodFn(1)) {
      spawnBubble(cat.model.root.position.x, 1.65, cat.model.root.position.z, '猫粮不够啦…找路人互动获取', 'rgba(130, 56, 48, 0.92)');
      return { ok: false, message: '背包里没有猫粮啦！去和校内走动的路人互动试试吧。' };
    }

    const prevLevel = cat.meta.affinityLevel;
    cat.meta.affinity += 1;
    cat.affinityScore = Math.min(CAT_MAX_AFFINITY, cat.affinityScore + 1.0);
    cat.decayGraceTimer = CAT_FEED_GRACE_SEC;
    cat.meta.affinityScore = cat.affinityScore;
    cat.meta.affinityLevel = getAffinityLevelFromScore(cat.affinityScore);
    cat.meta.affinityLabel = getAffinityLabel(cat.meta.affinityLevel);
    const p = cat.spec.personality;
    const roll = rand();
    let reaction = 'happy_spin';
    let bubbleText = '喵~ 贴贴转圈!';
    let msg = `${cat.spec.name}开心地围着你转圈蹭腿，尾巴翘得高高的！`;
    let mood = '开心贴贴';

    if (p === 'shy' && cat.meta.affinity <= 1) {
      reaction = 'shy_sniff';
      bubbleText = '谨慎嗅嗅…叼走!';
      msg = `${cat.spec.name}先蹲低谨慎地嗅了嗅猫粮，确认安全后一口叼走啦。`;
      mood = '谨慎试探';
    } else if (cat.meta.affinity >= 4 && roll > 0.45) {
      reaction = 'full_nap';
      bubbleText = '吃饱打盹 zZZ';
      msg = `${cat.spec.name}已经吃饱喝足，眯起眼睛原地端坐舔爪犯困啦~`;
      mood = '吃饱犯困';
    } else if (p === 'quirky' && roll > 0.62) {
      reaction = 'aloof_walk';
      bubbleText = '高冷甩尾巡逻去';
      msg = `${cat.spec.name}吃掉猫粮后傲娇地甩了甩尾巴，迈步去巡视领地了。`;
      mood = '高冷巡逻';
    } else if (p === 'gentle' || roll > 0.68) {
      reaction = 'belly_roll';
      bubbleText = '咕噜~ 翻肚皮!';
      msg = `${cat.spec.name}吃得美滋滋，侧倒打滚露出软肚皮求摸摸！`;
      mood = '翻肚撒娇';
    } else if (p === 'playful' || roll > 0.35) {
      reaction = 'happy_jump';
      bubbleText = '喵嗷! 原地蹦高!';
      msg = `${cat.spec.name}见到猫粮兴奋得原地弹跳扑食，活力满满！`;
      mood = '雀跃扑食';
    }

    cat.reactionKind = reaction;
    cat.reactionTimer = reaction === 'full_nap' ? 4.5 : 3.2;
    cat.meta.moodText = mood;
    if (reaction === 'aloof_walk') {
      const next = pickWalkTarget(cat.model.root.position.x, cat.model.root.position.z, 8, 16, cat.homeX, cat.homeZ, 26);
      if (next) {
        cat.state = 'walk';
        cat.targetX = next[0];
        cat.targetZ = next[1];
        cat.stateTimer = 4.0;
      }
    }

    const cPos = cat.model.root.position;
    spawnBubble(cPos.x, cPos.y + 1.15, cPos.z, bubbleText, 'rgba(44, 122, 109, 0.92)', 1.9);
    spawnPetParticles(cPos.x, cPos.y + 0.62, cPos.z, 'heart', 3);
    playPetSound('cat_meow');
    const levelTip = cat.meta.affinityLevel === 5 && prevLevel < 5
      ? '（亲密度已满 Lv.5，午夜模式下在附近时会协助攻击丧尸！）'
      : cat.meta.affinityLevel === 3 && prevLevel < 3
        ? '（好感度升至 Lv.3 挚友，人视漫步靠近时会主动随行！）'
        : '';
    return {
      ok: true,
      message: `${msg}${levelTip}`,
      mood,
      catId,
    };
  }

  function setPersistedAffinity(saved = {}) {
    const opts = saved || {};
    const savedCats = opts.cats || {};
    const savedAnimals = opts.animals || {};
    for (const [id, c] of cats.entries()) {
      const rec = savedCats[id];
      if (!rec) continue;
      c.meta.affinity = Math.max(0, Number(rec.affinity) || 0);
      c.affinityScore = Math.max(0, Math.min(CAT_MAX_AFFINITY, Number(rec.score) || 0));
      c.meta.affinityScore = c.affinityScore;
      c.meta.affinityLevel = getAffinityLevelFromScore(c.affinityScore);
      c.meta.affinityLabel = getAffinityLabel(c.meta.affinityLevel);
      c.meta.petCount = Math.max(0, Number(rec.petCount) || 0);
      c.meta.poseCount = Math.max(0, Number(rec.poseCount) || 0);
      c.meta.followPaused = Boolean(rec.followPaused);
      c.decayGraceTimer = 240;
    }
    for (const [id, a] of animals.entries()) {
      const rec = savedAnimals[id];
      if (!rec) continue;
      if (typeof rec === 'number') {
        a.meta.affinity = Math.max(0, rec);
      } else {
        a.meta.affinity = Math.max(0, Number(rec.affinity) || 0);
        a.meta.petCount = Math.max(0, Number(rec.petCount) || 0);
        a.meta.poseCount = Math.max(0, Number(rec.poseCount) || 0);
      }
      a.meta.affinityLevel = getAnimalAffinityLevel(a.meta.affinity, a.meta.petCount, a.meta.poseCount);
      a.meta.affinityLabel = getAnimalAffinityLabel(a.meta.affinityLevel, a.meta.animalType);
    }
  }

  function getAffinitySnapshot() {
    const outCats = {};
    for (const [id, c] of cats.entries()) {
      if (c.meta.affinity > 0 || c.affinityScore > 0 || c.meta.petCount > 0 || c.meta.poseCount > 0 || c.meta.followPaused) {
        outCats[id] = {
          affinity: c.meta.affinity,
          score: +c.affinityScore.toFixed(2),
          petCount: c.meta.petCount || 0,
          poseCount: c.meta.poseCount || 0,
          followPaused: Boolean(c.meta.followPaused),
        };
      }
    }
    const outAnimals = {};
    for (const [id, a] of animals.entries()) {
      if (a.meta.affinity > 0 || a.meta.petCount > 0 || a.meta.poseCount > 0) {
        outAnimals[id] = {
          affinity: a.meta.affinity,
          petCount: a.meta.petCount || 0,
          poseCount: a.meta.poseCount || 0,
        };
      }
    }
    return { cats: outCats, animals: outAnimals };
  }

  // 与路人互动获取少量猫粮（每次 1–2 份，单人冷却 30 秒）
  function interactPedestrian(pedId, actionIdx, addFoodFn) {
    const ped = pedestrians.get(pedId);
    if (!ped || (ped.ambientOnly && apocalypseMode)) return { ok: false, delta: 0, message: '未找到该路人。' };
    const now = performance.now();
    if (now < ped.cooldownUntil) {
      const remain = Math.ceil((ped.cooldownUntil - now) / 1000);
      return { ok: false, delta: 0, message: `刚刚才跟这位${ped.roleSpec.role}聊过啦（${remain} 秒后再来，或去问问别的同学吧）。` };
    }

    const actions = ped.roleSpec.actions;
    const act = actions[Math.max(0, Math.min(actions.length - 1, actionIdx || 0))];
    const amount = act.minFood + Math.floor(rand() * (act.maxFood - act.minFood + 1));
    ped.cooldownUntil = now + 30000;
    ped.meta.cooldownUntil = ped.cooldownUntil;
    ped.waveTimer = 2.2;
    ped.state = 'idle';
    ped.stateTimer = 2.6;

    if (addFoodFn) addFoodFn(amount);
    spawnBubble(ped.model.root.position.x, 2.35, ped.model.root.position.z, `猫粮 +${amount} 份`, 'rgba(202, 122, 44, 0.94)', 2.5);
    const timeQuip = (timeOfDayKey === 'morning' || timeOfDayKey === 'sunrise')
      ? '（清晨早八路上精神满满~）'
      : timeOfDayKey === 'dusk'
        ? '（傍晚霞光里的校园真适合散步呀~）'
        : (timeOfDayKey === 'night' || timeOfDayKey === 'midnight' || timeOfDayKey === 'predawn')
          ? '（夜色下的校园路灯安静又温柔~）'
          : '';
    return {
      ok: true,
      delta: amount,
      message: `${act.msg.replace('{n}', String(amount))}${timeQuip}`,
    };
  }

  function feedAnimal(animalId, consumeSnackFn) {
    const a = animals.get(animalId);
    if (!a) return { ok: false, message: '未找到该校宠。' };
    if (!consumeSnackFn || !consumeSnackFn()) {
      spawnBubble(a.model.root.position.x, 1.5, a.model.root.position.z, '没有扬大酸奶/投喂零食啦…', 'rgba(130, 56, 48, 0.92)');
      return { ok: false, message: '背包缺少投喂补给，请向路人领取或饮用/留存酸奶！' };
    }
    a.meta.affinity += 1;
    a.meta.affinityLevel = getAnimalAffinityLevel(a.meta.affinity, a.meta.petCount, a.meta.poseCount);
    a.meta.affinityLabel = getAnimalAffinityLabel(a.meta.affinityLevel, a.meta.animalType);
    a.pacifiedTimer = 25;
    a.reactionKind = 'happy_flap';
    a.reactionTimer = 2.8;
    a.meta.moodText = '满足拍翅';
    const isSwan = a.spec.type === 'black_swan';
    const text = isSwan ? '优雅点头~ 送你玄学上上签!' : '嘎嘎! 乖巧合影中~';
    const pos = a.model.root.position;
    spawnBubble(pos.x, pos.y + 1.55, pos.z, text, 'rgba(44, 122, 109, 0.94)', 2.4);
    spawnPetParticles(pos.x, pos.y + 0.95, pos.z, 'heart', 4);
    playPetSound(isSwan ? 'swan_call' : 'goose_honk');
    return {
      ok: true,
      message: isSwan
        ? `${a.spec.name}收下零食后满意地扇动双翼，不再拦截路人并为你解锁了期中/期末玄学好运！`
        : `${a.spec.name}叼走了零食开心拍翅嘎嘎叫，态度变得十分亲近！`,
    };
  }

  function petCat(catId) {
    const cat = cats.get(catId);
    if (!cat) return { ok: false, message: '未找到该小猫。' };
    const pos = cat.model.root.position;
    const prevLevel = cat.meta.affinityLevel;
    cat.meta.petCount = (cat.meta.petCount || 0) + 1;

    const offCooldown = (lifeElapsed - cat.lastPetAt) >= 8;
    if (offCooldown) {
      cat.lastPetAt = lifeElapsed;
      const gain = (cat.spec.personality === 'shy' && prevLevel === 0) ? 0.35 : 0.45;
      cat.affinityScore = Math.min(CAT_MAX_AFFINITY, cat.affinityScore + gain);
      cat.decayGraceTimer = Math.max(cat.decayGraceTimer, CAT_FEED_GRACE_SEC);
      cat.meta.affinityScore = cat.affinityScore;
      cat.meta.affinityLevel = getAffinityLevelFromScore(cat.affinityScore);
      cat.meta.affinityLabel = getAffinityLabel(cat.meta.affinityLevel);
    }

    const p = cat.spec.personality;
    let reaction = 'purr_nuzzle';
    let bubbleText = '蹭蹭手心 ♥';
    let mood = '蹭手撒娇';
    let msg = `你顺着脊背轻抚${cat.spec.name}，它眯起眼睛歪头往你掌心拱了拱！`;

    if (p === 'shy' && prevLevel === 0) {
      reaction = 'shy_peek';
      bubbleText = '悄悄偷看…';
      mood = '害羞探头';
      msg = `${cat.spec.name}还有点慢热，轻轻缩了缩耳朵又忍不住探头嗅你的指尖。`;
      playPetSound('cat_meow');
      spawnPetParticles(pos.x, pos.y + 0.58, pos.z, 'spark', 3);
    } else if (p === 'gentle' || cat.meta.affinityLevel >= 3 || rand() > 0.45) {
      reaction = 'purr_knead';
      bubbleText = '呼噜踩奶 ♥';
      mood = '呼噜踩奶';
      msg = `${cat.spec.name}喉咙里响起柔软的呼噜声，前爪还一左一右踩起了小奶步！`;
      playPetSound('cat_purr');
      spawnPetParticles(pos.x, pos.y + 0.62, pos.z, 'heart', 5);
    } else {
      playPetSound('cat_purr');
      spawnPetParticles(pos.x, pos.y + 0.62, pos.z, 'heart', 4);
    }

    cat.reactionKind = reaction;
    cat.reactionTimer = 3.2;
    cat.meta.moodText = mood;
    spawnBubble(pos.x, pos.y + 1.12, pos.z, bubbleText, 'rgba(196, 86, 108, 0.92)', 1.9);

    const levelTip = cat.meta.affinityLevel === 5 && prevLevel < 5
      ? '（亲密度已满 Lv.5，午夜模式下在附近时会协助攻击丧尸！）'
      : cat.meta.affinityLevel === 3 && prevLevel < 3
        ? '（好感度升至 Lv.3 挚友，人视漫步靠近时会主动随行！）'
        : '';
    return {
      ok: true,
      message: `${msg}${levelTip}`,
      mood,
      petCount: cat.meta.petCount,
      affinityLevel: cat.meta.affinityLevel,
    };
  }

  function petAnimal(animalId) {
    const a = animals.get(animalId);
    if (!a) return { ok: false, message: '未找到该校宠。' };
    const pos = a.model.root.position;
    const isSwan = a.spec.type === 'black_swan';

    if (a.spec.personality === 'proud' && a.pacifiedTimer <= 0 && a.meta.affinity === 0) {
      a.reactionKind = 'sassy_dodge';
      a.dodgeBaseYaw = a.model.root.rotation.y;
      a.reactionTimer = 1.8;
      a.meta.moodText = '霸总戒备';
      spawnBubble(pos.x, pos.y + 1.5, pos.z, '先喂零食或酸奶再摸头!', 'rgba(186, 86, 32, 0.94)', 2.3);
      playPetSound(isSwan ? 'swan_call' : 'goose_honk');
      return {
        ok: false,
        needFeed: true,
        message: `${a.spec.name}傲娇地扭头闪开——先投喂 1 次零食或扬大酸奶混个脸熟吧！`,
      };
    }

    a.meta.petCount = (a.meta.petCount || 0) + 1;
    a.pacifiedTimer = Math.max(a.pacifiedTimer, 20);
    a.meta.affinityLevel = getAnimalAffinityLevel(a.meta.affinity, a.meta.petCount, a.meta.poseCount);
    a.meta.affinityLabel = getAnimalAffinityLabel(a.meta.affinityLevel, a.meta.animalType);
    a.reactionKind = 'pet_preen';
    a.reactionTimer = 3.0;
    a.meta.moodText = '顺毛贴贴';
    spawnBubble(pos.x, pos.y + 1.55, pos.z, isSwan ? '优雅顺羽 ♥' : '乖巧蹭蹭 ♥', 'rgba(196, 86, 108, 0.92)', 2.1);
    spawnPetParticles(pos.x, pos.y + 0.95, pos.z, 'heart', 4);
    playPetSound(isSwan ? 'swan_call' : 'goose_honk');
    return {
      ok: true,
      message: isSwan
        ? `${a.spec.name}配合地低下长颈让你顺羽，还用嘴喙轻轻碰了碰你的手背！`
        : `${a.spec.name}收起“校道霸总”气场，乖巧地低头享受了一波顺毛服务！`,
      petCount: a.meta.petCount,
    };
  }

  function posePet(kind, id, lookPos = null) {
    if (kind === 'cat') {
      const cat = cats.get(id);
      if (!cat) return { ok: false, message: '未找到该小猫。' };
      const pos = cat.model.root.position;
      cat.meta.poseCount = (cat.meta.poseCount || 0) + 1;
      cat.reactionKind = 'photo_pose';
      cat.reactionTimer = 6.5;
      cat.poseLookTarget = lookPos ? { x: lookPos.x, z: lookPos.z } : null;
      cat.meta.moodText = '摆拍营业中';
      if (cat.poseLookTarget) {
        cat.model.root.rotation.y = Math.atan2(cat.poseLookTarget.x - pos.x, cat.poseLookTarget.z - pos.z);
      }
      spawnBubble(pos.x, pos.y + 1.15, pos.z, '端坐比耶~ 📷', 'rgba(44, 122, 109, 0.94)', 2.0);
      spawnPetParticles(pos.x, pos.y + 0.65, pos.z, 'spark', 5);
      playPetSound('cat_pose');
      return {
        ok: true,
        message: `${cat.spec.name}端端正正坐好歪头看镜头（保持 6.5 秒），趁现在点右上「拍照」留念吧！`,
      };
    }

    const a = animals.get(id);
    if (!a) return { ok: false, message: '未找到该校宠。' };
    const pos = a.model.root.position;
    const isSwan = a.spec.type === 'black_swan';
    if (a.spec.personality === 'proud' && a.pacifiedTimer <= 0 && a.meta.affinity === 0) {
      a.reactionKind = 'sassy_dodge';
      a.dodgeBaseYaw = a.model.root.rotation.y;
      a.reactionTimer = 1.8;
      spawnBubble(pos.x, pos.y + 1.5, pos.z, '霸总出场费：先投喂一份!', 'rgba(186, 86, 32, 0.94)', 2.4);
      playPetSound(isSwan ? 'swan_call' : 'goose_honk');
      return {
        ok: false,
        needFeed: true,
        message: `${a.spec.name}高冷地背过身去——先投喂 1 次零食或酸奶再邀请它合拍吧！`,
      };
    }
    a.meta.poseCount = (a.meta.poseCount || 0) + 1;
    a.meta.affinityLevel = getAnimalAffinityLevel(a.meta.affinity, a.meta.petCount, a.meta.poseCount);
    a.meta.affinityLabel = getAnimalAffinityLabel(a.meta.affinityLevel, a.meta.animalType);
    a.reactionKind = 'wing_pose';
    a.reactionTimer = 6.5;
    a.poseLookTarget = lookPos ? { x: lookPos.x, z: lookPos.z } : null;
    a.meta.moodText = '优雅营业中';
    if (a.poseLookTarget) {
      a.model.root.rotation.y = Math.atan2(a.poseLookTarget.x - pos.x, a.poseLookTarget.z - pos.z);
    }
    spawnBubble(pos.x, pos.y + 1.58, pos.z, '展翅营业中 ✨', 'rgba(44, 122, 109, 0.94)', 2.1);
    spawnPetParticles(pos.x, pos.y + 1.0, pos.z, 'spark', 5);
    playPetSound(isSwan ? 'swan_call' : 'goose_honk');
    return {
      ok: true,
      message: `${a.spec.name}大方展开双翼面向镜头定格营业（保持 6.5 秒），快点「拍照」定格吧！`,
    };
  }

  function beckonPet(kind, id, playerPos = null, cameraPos = null) {
    if (kind === 'cat') {
      const cat = cats.get(id);
      if (!cat) return { ok: false, message: '未找到该小猫。' };
      const pos = cat.model.root.position;
      if (playerPos) {
        const dist = Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z);
        if (dist > 45) {
          return {
            ok: false,
            message: `${cat.spec.name}距离你约 ${Math.round(dist)} 米太远啦，先靠近些或点击「人视漫步至此」吧！`,
          };
        }
        cat.meta.followPaused = false;
        if (dist <= 2.3) {
          cat.model.root.rotation.y = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
          cat.reactionKind = 'purr_knead';
          cat.reactionTimer = 2.6;
          cat.meta.moodText = '开心贴贴';
          spawnBubble(pos.x, pos.y + 1.15, pos.z, '就在你脚边喵! ♥', 'rgba(196, 86, 108, 0.92)', 1.9);
          spawnPetParticles(pos.x, pos.y + 0.62, pos.z, 'heart', 4);
          playPetSound('cat_purr');
          return { ok: true, message: `${cat.spec.name}就在你脚边，亲昵地蹭了蹭你的裤脚！` };
        }
        cat.reactionKind = 'beckon_run';
        cat.reactionTimer = 5.0;
        cat.beckonTarget = { x: playerPos.x, z: playerPos.z };
        cat.meta.moodText = '飞奔而来';
        spawnBubble(pos.x, pos.y + 1.15, pos.z, '来啦来啦! ♪', 'rgba(44, 122, 109, 0.94)', 1.9);
        spawnPetParticles(pos.x, pos.y + 0.62, pos.z, 'spark', 4);
        playPetSound('cat_meow');
        return { ok: true, message: `你轻轻呼唤${cat.spec.name}，它竖起耳朵一路小跑奔向你！` };
      }
      if (cameraPos) {
        cat.model.root.rotation.y = Math.atan2(cameraPos.x - pos.x, cameraPos.z - pos.z);
      }
      cat.reactionKind = 'happy_jump';
      cat.reactionTimer = 2.6;
      cat.meta.moodText = '抬头回应';
      spawnBubble(pos.x, pos.y + 1.15, pos.z, '喵~ 听到啦! ♥', 'rgba(44, 122, 109, 0.94)', 1.9);
      spawnPetParticles(pos.x, pos.y + 0.62, pos.z, 'heart', 4);
      playPetSound('cat_meow');
      return { ok: true, message: `${cat.spec.name}抬头朝你欢快地“喵”了一声（切换人视漫步即可把它唤到身边）！` };
    }

    const a = animals.get(id);
    if (!a) return { ok: false, message: '未找到该校宠。' };
    const pos = a.model.root.position;
    const isSwan = a.spec.type === 'black_swan';
    if (a.spec.personality === 'proud' && a.pacifiedTimer <= 0 && a.meta.affinity === 0) {
      a.reactionKind = 'sassy_dodge';
      a.dodgeBaseYaw = a.model.root.rotation.y;
      a.reactionTimer = 1.8;
      spawnBubble(pos.x, pos.y + 1.5, pos.z, '没有零食喊不动哦~', 'rgba(186, 86, 32, 0.94)', 2.3);
      playPetSound(isSwan ? 'swan_call' : 'goose_honk');
      return { ok: false, message: `${a.spec.name}瞥了你一眼——先投喂一次再招手呼唤吧！` };
    }
    if (playerPos) {
      const dist = Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z);
      if (dist > 45) {
        return { ok: false, message: `${a.spec.name}在 ${Math.round(dist)} 米外的水岸，稍微靠近些再呼唤吧！` };
      }
      if (dist <= 2.5) {
        a.model.root.rotation.y = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
        a.reactionKind = 'pet_preen';
        a.reactionTimer = 2.4;
        a.meta.moodText = '乖巧贴近';
        spawnBubble(pos.x, pos.y + 1.55, pos.z, '就在身旁呢! ♥', 'rgba(44, 122, 109, 0.94)', 1.9);
        spawnPetParticles(pos.x, pos.y + 0.95, pos.z, 'heart', 4);
        playPetSound(isSwan ? 'swan_call' : 'goose_honk');
        return { ok: true, message: `${a.spec.name}就在你身旁，顺从地扇了扇翅膀！` };
      }
      a.reactionKind = 'beckon_waddle';
      a.reactionTimer = 5.0;
      a.beckonTarget = { x: playerPos.x, z: playerPos.z };
      a.meta.moodText = '摇摆赶来';
      spawnBubble(pos.x, pos.y + 1.55, pos.z, '嘎嘎赶来中!', 'rgba(44, 122, 109, 0.94)', 2.0);
      spawnPetParticles(pos.x, pos.y + 0.95, pos.z, 'spark', 4);
      playPetSound(isSwan ? 'swan_call' : 'goose_honk');
      return { ok: true, message: `${a.spec.name}听到你的呼唤，正大摇大摆地朝你小跑过来！` };
    }
    if (cameraPos) {
      a.model.root.rotation.y = Math.atan2(cameraPos.x - pos.x, cameraPos.z - pos.z);
    }
    a.reactionKind = 'happy_flap';
    a.reactionTimer = 2.6;
    a.meta.moodText = '拍翅回应';
    spawnBubble(pos.x, pos.y + 1.55, pos.z, '在这儿呢!', 'rgba(44, 122, 109, 0.94)', 1.9);
    spawnPetParticles(pos.x, pos.y + 0.95, pos.z, 'spark', 4);
    playPetSound(isSwan ? 'swan_call' : 'goose_honk');
    return { ok: true, message: `${a.spec.name}扇动翅膀朝你鸣叫回应！` };
  }

  function toggleCatFollow(catId) {
    const cat = cats.get(catId);
    if (!cat) return { ok: false, message: '未找到该小猫。' };
    if (cat.meta.affinityLevel < 3) {
      return {
        ok: false,
        message: `${cat.spec.name}当前为 Lv.${cat.meta.affinityLevel}，升至 Lv.3「挚友」即可开启人视漫步随行！`,
      };
    }
    cat.meta.followPaused = !cat.meta.followPaused;
    const pos = cat.model.root.position;
    if (cat.meta.followPaused) {
      cat.meta.moodText = '原地等候';
      spawnBubble(pos.x, pos.y + 1.1, pos.z, '原地休息啦 zZ', 'rgba(72, 92, 86, 0.92)', 1.9);
      return { ok: true, followPaused: true, message: `已让${cat.spec.name}在原地休息，随时可再次开启随行。` };
    }
    cat.meta.moodText = '开心随行';
    spawnBubble(pos.x, pos.y + 1.1, pos.z, '继续贴身随行! ♥', 'rgba(44, 122, 109, 0.94)', 2.0);
    spawnPetParticles(pos.x, pos.y + 0.6, pos.z, 'heart', 3);
    playPetSound('cat_meow');
    return { ok: true, followPaused: false, message: `${cat.spec.name}已重新进入贴身随行状态！` };
  }

  function boostCatsHealthCheckup(bonus = 0.45) {
    let count = 0;
    for (const cat of cats.values()) {
      cat.affinityScore = Math.min(CAT_MAX_AFFINITY, (cat.affinityScore || 0) + bonus);
      cat.decayGraceTimer = Math.max(cat.decayGraceTimer || 0, CAT_FEED_GRACE_SEC);
      cat.meta.affinityScore = cat.affinityScore;
      cat.meta.affinityLevel = getAffinityLevelFromScore(cat.affinityScore);
      cat.meta.affinityLabel = getAffinityLabel(cat.meta.affinityLevel);
      cat.meta.moodText = '体检满分 ♥';
      count += 1;
    }
    return count;
  }

  function getNearbyPosedPet(refPos = null, maxDist = 11) {
    if (apocalypseMode) return null;
    for (const c of cats.values()) {
      if (c.reactionKind === 'photo_pose') return { kind: 'cat', id: c.spec.id, meta: c.meta };
    }
    for (const a of animals.values()) {
      if (a.reactionKind === 'wing_pose') return { kind: 'animal', id: a.spec.id, meta: a.meta };
    }
    if (!refPos) return null;
    let best = null;
    let bestD = maxDist;
    for (const c of cats.values()) {
      const p = c.model.root.position;
      const d = Math.hypot(p.x - refPos.x, p.z - refPos.z);
      if (d <= bestD && (c.meta.affinityLevel >= 1 || c.meta.petCount > 0 || c.meta.poseCount > 0)) {
        bestD = d;
        best = { kind: 'cat', id: c.spec.id, meta: c.meta };
      }
    }
    for (const a of animals.values()) {
      const p = a.model.root.position;
      const d = Math.hypot(p.x - refPos.x, p.z - refPos.z);
      if (d <= bestD && (a.meta.affinity >= 1 || a.meta.petCount > 0 || a.meta.poseCount > 0)) {
        bestD = d;
        best = { kind: 'animal', id: a.spec.id, meta: a.meta };
      }
    }
    return best;
  }

  function update(dt, elapsed, playerPos = null, cameraPos = null) {
    const stepDt = Math.max(0, Math.min(Number.isFinite(dt) ? dt : 0.016, 0.06));
    lifeElapsed = Number.isFinite(elapsed) ? elapsed : (lifeElapsed + stepDt);
    const safeElapsed = Number.isFinite(elapsed) ? elapsed : lifeElapsed;
    if (lureTimer > 0) {
      lureTimer = Math.max(0, lureTimer - stepDt);
      if (lureTimer <= 0) lureFocus = null;
    }

    // 1. 更新小猫亲密度自然衰减、行为动画与午夜满级助战
    const decayActive = !(apocalypseMode && apocalypsePaused);
    for (const cat of cats.values()) {
      const { model, meta } = cat;
      const pos = model.root.position;

      // 亲密度随时间推移自然下降（暂停弹窗期间暂停衰减）
      if (decayActive && cat.affinityScore > 0) {
        if (cat.decayGraceTimer > 0) {
          cat.decayGraceTimer = Math.max(0, cat.decayGraceTimer - stepDt);
        } else {
          cat.affinityScore = Math.max(0, cat.affinityScore - CAT_AFFINITY_DECAY_PER_SEC * stepDt);
          meta.affinityScore = cat.affinityScore;
          const nextLevel = getAffinityLevelFromScore(cat.affinityScore);
          if (nextLevel !== meta.affinityLevel) {
            const prevLevel = meta.affinityLevel;
            meta.affinityLevel = nextLevel;
            meta.affinityLabel = getAffinityLabel(nextLevel);
            if (nextLevel < prevLevel && model.root.visible) {
              const dropTip = apocalypseMode && prevLevel >= CAT_MAX_AFFINITY
                ? '好感下降，先撤退啦喵…'
                : '饿了喵…亲密度下降';
              spawnBubble(pos.x, pos.y + 1.05, pos.z, dropTip, 'rgba(130, 82, 48, 0.90)', 2.2);
            }
          }
        }
      }

      // 复位身体姿态与自然呼吸律动
      const breath = Math.sin(safeElapsed * 2.5 + (cat.phase || 0)) * 0.014;
      model.bodyPivot.position.y = 0;
      model.bodyPivot.rotation.set(0, 0, 0);
      model.bodyPivot.scale.set(1 + breath * 0.6, 1 + breath, 1);
      model.headPivot.rotation.set(0, 0, 0);
      model.tailPivot.rotation.set(0, 0, 0);

      // 自然眨眼与独立抖耳微动作（缩放式眼睑零破面）
      if (model.eyelids?.length === 2) {
        cat.blinkTimer -= stepDt;
        if (cat.blinkDuration > 0) {
          cat.blinkDuration = Math.max(0, cat.blinkDuration - stepDt);
        } else if (cat.blinkTimer <= 0) {
          cat.blinkDuration = 0.16;
          cat.blinkTimer = 2.8 + rand() * 2.6;
        }
        const blinkAmt = cat.blinkDuration > 0 ? Math.sin((cat.blinkDuration / 0.16) * Math.PI) : 0;
        const happySquint = (cat.reactionKind === 'purr_knead' || cat.reactionKind === 'purr_nuzzle' || cat.reactionKind === 'full_nap')
          ? 0.65
          : (cat.idleElapsed > 1.8 && cat.idleStyle === 'loaf')
            ? 0.42
            : 0;
        const closeAmt = Math.max(blinkAmt, happySquint);
        for (const lid of model.eyelids) {
          if (lid.userData?.isScaleLid) {
            lid.scale.y = Math.max(0.14, 1.0 - closeAmt * 0.86);
          } else {
            lid.rotation.x = -1.25 + closeAmt * 1.48;
          }
        }
      }
      if (model.earPivots?.length === 2) {
        cat.earTwitchTimer -= stepDt;
        let twitchOffset = 0;
        if (cat.earTwitchTimer <= 0 && cat.earTwitchTimer > -0.18) {
          twitchOffset = Math.sin(((-cat.earTwitchTimer) / 0.18) * Math.PI * 2) * 0.28;
        } else if (cat.earTwitchTimer <= -0.18) {
          cat.earTwitchTimer = 2.6 + rand() * 5.2;
          cat.earTwitchSide = rand() < 0.5 ? 0 : 1;
        }
        for (let ei = 0; ei < 2; ei += 1) {
          const baseZ = model.earPivots[ei].userData.baseRotZ || 0;
          model.earPivots[ei].rotation.z = baseZ + (ei === cat.earTwitchSide ? twitchOffset : 0);
        }
      }

      // 午夜模式：仅最高亲密度（Lv.5）小猫出战，在玩家附近时自动协助抓击丧尸
      if (apocalypseMode) {
        const isMaxAlly = meta.affinityLevel >= CAT_MAX_AFFINITY;
        model.root.visible = isMaxAlly;
        if (!isMaxAlly || apocalypsePaused) {
          meta.center.x = pos.x;
          meta.center.y = pos.y + 0.26;
          meta.center.z = pos.z;
          meta.frontYaw = model.root.rotation.y;
          continue;
        }

        if (cat.attackCooldown > 0) cat.attackCooldown = Math.max(0, cat.attackCooldown - stepDt);
        if (cat.lungeTimer > 0) cat.lungeTimer = Math.max(0, cat.lungeTimer - stepDt);

        const distToPlayer = playerPos ? Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z) : Infinity;
        let targetZombie = null;
        let targetDist = Infinity;

        if (playerPos && distToPlayer <= CAT_COMBAT_PLAYER_RANGE) {
          for (const ped of pedestrians.values()) {
            if (!ped.alive || ped.ambientOnly) continue;
            const zp = ped.model.root.position;
            const dzCat = Math.hypot(zp.x - pos.x, zp.z - pos.z);
            const dzPlayer = Math.hypot(zp.x - playerPos.x, zp.z - playerPos.z);
            if (dzCat <= CAT_COMBAT_ENGAGE_RANGE && dzPlayer <= CAT_COMBAT_PLAYER_RANGE && dzCat < targetDist) {
              targetDist = dzCat;
              targetZombie = ped;
            }
          }
        }

        if (targetZombie) {
          const zp = targetZombie.model.root.position;
          const dx = zp.x - pos.x;
          const dz = zp.z - pos.z;
          model.root.rotation.y = Math.atan2(dx, dz);

          if (targetDist > 1.75) {
            const step = Math.min(targetDist - 1.45, cat.speed * 2.75 * stepDt);
            const nx = pos.x + (dx / targetDist) * step;
            const nz = pos.z + (dz / targetDist) * step;
            if (isWalkable(nx, nz, 0.7)) {
              pos.x = nx;
              pos.y = getGroundY(nx, nz);
              pos.z = nz;
            }
            const swing = Math.sin(safeElapsed * 18) * 0.56;
            model.legs[0].rotation.x = swing;
            model.legs[1].rotation.x = -swing;
            model.legs[2].rotation.x = -swing;
            model.legs[3].rotation.x = swing;
            model.tailPivot.rotation.z = Math.sin(safeElapsed * 13) * 0.42;
          } else {
            for (const leg of model.legs) leg.rotation.x = 0;
            model.tailPivot.rotation.z = Math.sin(safeElapsed * 14) * 0.45;
            if (cat.attackCooldown <= 0) {
              cat.attackCooldown = CAT_COMBAT_COOLDOWN * catCombatCdMult;
              cat.lungeTimer = 0.34;
              const hitDmg = Math.round(CAT_COMBAT_DAMAGE * catCombatDmgMult);
              const knockDir = new THREE.Vector3(dx, 0, dz);
              if (knockDir.lengthSq() > 0.001) knockDir.normalize();
              const res = damageZombie(targetZombie.id, hitDmg, knockDir, {
                knockDist: catCombatDmgMult > 1 ? 1.1 : 0.45,
                playerPos,
              });
              if (res.hit) {
                spawnBubble(pos.x, pos.y + 0.95, pos.z, catCombatDmgMult > 1 ? '狂热喵爪!' : '喵爪!', 'rgba(224, 146, 52, 0.92)', 1.35);
                onCatAttackZombieCallback?.({
                  catName: cat.spec.name,
                  x: zp.x,
                  y: zp.y + 1.15,
                  z: zp.z,
                  dmg: hitDmg,
                  killed: res.killed,
                  variantLabel: res.variantLabel,
                });
              }
            }
          }
        } else if (playerPos && distToPlayer > 3.2 && distToPlayer <= CAT_COMBAT_PLAYER_RANGE) {
          const dx = playerPos.x - pos.x;
          const dz = playerPos.z - pos.z;
          const step = Math.min(distToPlayer - 2.6, cat.speed * 2.15 * stepDt);
          const nx = pos.x + (dx / distToPlayer) * step;
          const nz = pos.z + (dz / distToPlayer) * step;
          if (isWalkable(nx, nz, 0.8)) {
            pos.x = nx;
            pos.y = getGroundY(nx, nz);
            pos.z = nz;
            model.root.rotation.y = Math.atan2(dx, dz);
            const swing = Math.sin(safeElapsed * 14) * 0.50;
            model.legs[0].rotation.x = swing;
            model.legs[1].rotation.x = -swing;
            model.legs[2].rotation.x = -swing;
            model.legs[3].rotation.x = swing;
            model.tailPivot.rotation.z = Math.sin(safeElapsed * 10) * 0.36;
          }
        } else {
          for (const leg of model.legs) leg.rotation.x = 0;
          model.tailPivot.rotation.z = Math.sin(safeElapsed * 5.2 + pos.x) * 0.24;
          model.headPivot.rotation.y = Math.sin(safeElapsed * 2.2 + pos.z) * 0.30;
        }

        if (cat.lungeTimer > 0) {
          const p = Math.sin((cat.lungeTimer / 0.34) * Math.PI);
          model.bodyPivot.position.y = p * 0.42;
          model.legs[0].rotation.x = -p * 1.1;
          model.legs[1].rotation.x = -p * 1.1;
          model.headPivot.rotation.x = -p * 0.22;
        }
        if (model.isRigged) {
          const moveMode = (targetZombie && targetDist > 1.75) || (playerPos && distToPlayer > 3.2 && distToPlayer <= CAT_COMBAT_PLAYER_RANGE)
            ? 'run'
            : 'idle';
          model.updateRig(stepDt, {
            mode: moveMode,
            speedScale: moveMode === 'run' ? 1.25 : 1.0,
            headYaw: model.headPivot.rotation.y,
            headPitch: model.headPivot.rotation.x,
            tailWag: model.tailPivot.rotation.z,
          });
        }

        meta.center.x = pos.x;
        meta.center.y = pos.y + 0.26;
        meta.center.z = pos.z;
        meta.frontYaw = model.root.rotation.y;
        continue;
      }

      if (cat.reactionTimer > 0) {
        cat.reactionTimer -= stepDt;
        if (cat.reactionKind === 'happy_spin') {
          model.root.rotation.y += stepDt * 5.2;
          model.tailPivot.rotation.z = Math.sin(safeElapsed * 14) * 0.45;
          model.headPivot.rotation.x = -0.22;
        } else if (cat.reactionKind === 'happy_jump') {
          model.bodyPivot.position.y = Math.abs(Math.sin(safeElapsed * 8.5)) * 0.34;
          model.tailPivot.rotation.z = Math.sin(safeElapsed * 12) * 0.35;
        } else if (cat.reactionKind === 'belly_roll') {
          model.bodyPivot.rotation.z = Math.sin(safeElapsed * 4.5) * 1.15;
          model.bodyPivot.position.y = 0.06;
          model.tailPivot.rotation.z = Math.sin(safeElapsed * 10) * 0.3;
        } else if (cat.reactionKind === 'shy_sniff') {
          model.headPivot.rotation.x = 0.38;
          model.headPivot.rotation.z = Math.sin(safeElapsed * 6) * 0.18;
          model.bodyPivot.position.y = -0.03;
        } else if (cat.reactionKind === 'shy_peek') {
          model.bodyPivot.position.y = -0.03;
          model.headPivot.rotation.x = 0.12;
          model.headPivot.rotation.y = Math.sin(safeElapsed * 4.2) * 0.28;
          model.tailPivot.rotation.z = Math.sin(safeElapsed * 4.5) * 0.16;
        } else if (cat.reactionKind === 'purr_knead') {
          const knead = Math.sin(safeElapsed * 9.0) * 0.24;
          model.bodyPivot.position.y = -0.02 + Math.abs(Math.sin(safeElapsed * 4.5)) * 0.02;
          model.legs[0].rotation.x = knead;
          model.legs[1].rotation.x = -knead;
          model.headPivot.rotation.x = -0.14;
          model.headPivot.rotation.z = Math.sin(safeElapsed * 4.5) * 0.18;
          model.tailPivot.rotation.z = Math.sin(safeElapsed * 6.5) * 0.36;
        } else if (cat.reactionKind === 'purr_nuzzle') {
          model.bodyPivot.rotation.z = Math.sin(safeElapsed * 5.0) * 0.14;
          model.headPivot.rotation.x = -0.18;
          model.headPivot.rotation.z = Math.sin(safeElapsed * 6.0) * 0.28;
          model.tailPivot.rotation.z = Math.sin(safeElapsed * 9.5) * 0.4;
        } else if (cat.reactionKind === 'photo_pose') {
          for (const leg of model.legs) leg.rotation.x = 0;
          if (cat.poseLookTarget) {
            model.root.rotation.y = Math.atan2(cat.poseLookTarget.x - pos.x, cat.poseLookTarget.z - pos.z);
          }
          model.bodyPivot.rotation.x = -0.14;
          model.bodyPivot.position.y = -0.02;
          model.headPivot.rotation.x = -0.08 + Math.sin(safeElapsed * 2.2) * 0.05;
          model.headPivot.rotation.z = 0.24;
          model.tailPivot.rotation.z = Math.sin(safeElapsed * 4.2) * 0.28;
        } else if (cat.reactionKind === 'beckon_run') {
          const tgt = playerPos || cat.beckonTarget;
          if (tgt) {
            const dx = tgt.x - pos.x;
            const dz = tgt.z - pos.z;
            const dist = Math.hypot(dx, dz);
            if (dist <= 2.1) {
              model.root.rotation.y = Math.atan2(dx, dz);
              for (const leg of model.legs) leg.rotation.x = 0;
              cat.reactionKind = 'purr_knead';
              cat.reactionTimer = 2.6;
              cat.beckonTarget = null;
              meta.moodText = '开心赶到';
              spawnBubble(pos.x, pos.y + 1.12, pos.z, '赶到贴贴! ♥', 'rgba(196, 86, 108, 0.92)', 1.9);
              spawnPetParticles(pos.x, pos.y + 0.62, pos.z, 'heart', 4);
            } else {
              const step = Math.min(dist - 1.75, cat.speed * 1.95 * stepDt);
              const nx = pos.x + (dx / dist) * step;
              const nz = pos.z + (dz / dist) * step;
              if (isWalkable(nx, nz, 0.85)) {
                pos.x = nx;
                pos.y = getGroundY(nx, nz);
                pos.z = nz;
                model.root.rotation.y = Math.atan2(dx, dz);
                const swing = Math.sin(safeElapsed * 16) * 0.54;
                model.legs[0].rotation.x = swing;
                model.legs[1].rotation.x = -swing;
                model.legs[2].rotation.x = -swing;
                model.legs[3].rotation.x = swing;
                model.tailPivot.rotation.z = Math.sin(safeElapsed * 12) * 0.4;
              } else {
                cat.reactionKind = 'happy_jump';
                cat.reactionTimer = 1.4;
                meta.moodText = '隔岸呼应';
              }
            }
          }
        } else if (cat.reactionKind === 'full_nap') {
          model.bodyPivot.position.y = -0.05;
          model.headPivot.rotation.x = 0.25 + Math.sin(safeElapsed * 1.8) * 0.05;
          model.tailPivot.rotation.z = Math.sin(safeElapsed * 2.2) * 0.12;
        }
        if (cat.reactionTimer <= 0) {
          cat.reactionKind = null;
          cat.beckonTarget = null;
          cat.poseLookTarget = null;
          for (const leg of model.legs) leg.rotation.x = 0;
          meta.moodText = (meta.affinityLevel >= 3 && !meta.followPaused) ? '开心随行' : '闲逛晒太阳';
        }
      }

      if (cat.reactionKind === null || cat.reactionKind === 'aloof_walk') {
        cat.stateTimer -= stepDt;
        const isFocused = focusedEntityId === cat.spec.id && cat.reactionKind !== 'aloof_walk';
        const distToPlayer = playerPos ? Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z) : Infinity;
        const followRange = meta.affinityLevel >= 4 ? 22 : 16;
        const shouldFollow = playerPos && meta.affinityLevel >= 3 && !meta.followPaused && !isFocused && cat.reactionKind !== 'aloof_walk' && distToPlayer < followRange;

        if (shouldFollow) {
          cat.idleElapsed = 0;
          const dx = playerPos.x - pos.x;
          const dz = playerPos.z - pos.z;
          if (distToPlayer > 2.5) {
            const step = Math.min(distToPlayer - 2.2, cat.speed * 1.55 * stepDt);
            const nx = pos.x + (dx / distToPlayer) * step;
            const nz = pos.z + (dz / distToPlayer) * step;
            if (isWalkable(nx, nz, 0.9)) {
              pos.x = nx;
              pos.y = getGroundY(nx, nz);
              pos.z = nz;
              model.root.rotation.y = lerpAngle(model.root.rotation.y, Math.atan2(dx, dz), stepDt * 7.5);
              const swing = Math.sin(safeElapsed * 13) * 0.48;
              model.legs[0].rotation.x = swing;
              model.legs[1].rotation.x = -swing;
              model.legs[2].rotation.x = -swing;
              model.legs[3].rotation.x = swing;
              model.tailPivot.rotation.z = Math.sin(safeElapsed * 9) * 0.35;
            }
          } else {
            for (const leg of model.legs) leg.rotation.x = 0;
            model.root.rotation.y = lerpAngle(model.root.rotation.y, Math.atan2(dx, dz), stepDt * 6.5);
            model.headPivot.rotation.x = -0.14;
            model.tailPivot.rotation.z = Math.sin(safeElapsed * 8) * 0.32;
          }
        } else if (cat.state === 'walk' && !isFocused) {
          cat.idleElapsed = 0;
          const dx = cat.targetX - pos.x;
          const dz = cat.targetZ - pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.35 || cat.stateTimer <= 0) {
            cat.state = 'idle';
            cat.idleStyle = rand() < 0.45 ? 'sit' : rand() < 0.85 ? 'loaf' : 'stand';
            cat.stateTimer = 2.0 + rand() * 4.5;
            for (const leg of model.legs) leg.rotation.x = 0;
          } else {
            const catDrillMul = (drillMode === 'evacuate' || drillMode === 'crouch' || drillMode === 'mud_flee' || drillMode === 'tornado_shelter') ? 1.85 : 1;
            const step = Math.min(dist, cat.speed * catDrillMul * stepDt);
            const nx = pos.x + (dx / dist) * step;
            const nz = pos.z + (dz / dist) * step;
            if (isWalkable(nx, nz, 0.9)) {
              pos.x = nx;
              pos.y = getGroundY(nx, nz);
              pos.z = nz;
              model.root.rotation.y = lerpAngle(model.root.rotation.y, Math.atan2(dx, dz), stepDt * 7.5);
              const swing = Math.sin(safeElapsed * 11) * 0.45;
              model.legs[0].rotation.x = swing;
              model.legs[1].rotation.x = -swing;
              model.legs[2].rotation.x = -swing;
              model.legs[3].rotation.x = swing;
              model.tailPivot.rotation.z = Math.sin(safeElapsed * 6) * 0.22;
            } else {
              cat.state = 'idle';
              cat.stateTimer = 1.5;
            }
          }
        } else {
          cat.idleElapsed = (cat.idleElapsed || 0) + stepDt;
          for (const leg of model.legs) leg.rotation.x = 0;
          // 闲置时真实端坐 / 揣手母鸡蹲
          if (cat.idleElapsed > 1.5 && !isFocused) {
            const t = Math.min(1, (cat.idleElapsed - 1.5) / 0.8);
            if (cat.idleStyle === 'sit') {
              model.bodyPivot.position.y = -0.042 * t;
              model.bodyPivot.rotation.x = -0.44 * t;
              model.legs[0].rotation.x = 0.44 * t;
              model.legs[1].rotation.x = 0.44 * t;
              model.legs[2].rotation.x = -0.92 * t;
              model.legs[3].rotation.x = -0.92 * t;
              model.headPivot.rotation.x += 0.38 * t;
              model.tailPivot.rotation.x = -0.52 * t;
              model.tailPivot.rotation.y = 0.42 * t;
            } else if (cat.idleStyle === 'loaf') {
              model.bodyPivot.position.y = -0.092 * t;
              model.legs[0].rotation.x = -1.16 * t;
              model.legs[1].rotation.x = -1.16 * t;
              model.legs[2].rotation.x = -1.12 * t;
              model.legs[3].rotation.x = -1.12 * t;
              model.tailPivot.rotation.x = -0.68 * t;
              model.tailPivot.rotation.y = 0.72 * t;
            }
          }
          model.tailPivot.rotation.z = Math.sin(safeElapsed * 2.8 + pos.x) * 0.16;
          // 玩家靠近 8.5m 内好奇转头盯人
          if (playerPos && distToPlayer < 8.5) {
            const targetYaw = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
            let relYaw = targetYaw - model.root.rotation.y;
            while (relYaw > Math.PI) relYaw -= Math.PI * 2;
            while (relYaw < -Math.PI) relYaw += Math.PI * 2;
            model.headPivot.rotation.y = Math.max(-0.65, Math.min(0.65, relYaw));
            model.headPivot.rotation.x = -0.12;
          } else {
            model.headPivot.rotation.y = Math.sin(safeElapsed * 1.4 + pos.z) * 0.22;
          }
          if (cat.stateTimer <= 0) {
            const next = pickWalkTarget(pos.x, pos.z, 4, 14, cat.homeX, cat.homeZ, 24);
            if (next) {
              cat.state = 'walk';
              cat.targetX = next[0];
              cat.targetZ = next[1];
              cat.stateTimer = 4.5 + rand() * 4.0;
            } else {
              cat.stateTimer = 2.5;
            }
          }
        }
      }

      if (model.isRigged) {
        const isCatMoving = cat.reactionKind === 'beckon_run'
          || (cat.state === 'walk' && focusedEntityId !== cat.spec.id)
          || (playerPos && meta.affinityLevel >= 3 && !meta.followPaused && focusedEntityId !== cat.spec.id && cat.reactionKind !== 'aloof_walk' && Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z) > 2.5 && Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z) < (meta.affinityLevel >= 4 ? 22 : 16));
        const mode = cat.reactionKind === 'beckon_run' ? 'run' : (isCatMoving ? 'walk' : 'idle');
        model.bodyPivot.rotation.x = Math.max(-0.22, Math.min(0.22, model.bodyPivot.rotation.x));
        if (cat.reactionKind === null && !isCatMoving) {
          model.bodyPivot.position.y = Math.max(0, model.bodyPivot.position.y);
        }
        model.updateRig(stepDt, {
          mode,
          speedScale: mode === 'run' ? 1.2 : 1.0,
          headYaw: model.headPivot.rotation.y,
          headPitch: model.headPivot.rotation.x,
          tailWag: model.tailPivot.rotation.z,
        });
      }

      meta.center.x = pos.x;
      meta.center.y = pos.y + 0.26;
      meta.center.z = pos.z;
      meta.frontYaw = model.root.rotation.y;
    }

    // 1b. 更新特色水禽校宠巡游、陪伴互动与轻追赶
    if (!apocalypseMode) {
      for (const a of animals.values()) {
        const { model, meta } = a;
        const pos = model.root.position;
        if (a.pacifiedTimer > 0) a.pacifiedTimer = Math.max(0, a.pacifiedTimer - stepDt);
        if (a.chaseWarnCooldown > 0) a.chaseWarnCooldown = Math.max(0, a.chaseWarnCooldown - stepDt);

        const phase = a.phase || 0;
        const basePivotY = model.isRigged ? 0 : 0.42;
        model.bodyPivot.position.y = basePivotY;
        model.bodyPivot.rotation.set(0, 0, 0);
        model.neckPivot.rotation.set(0, 0, 0);
        model.headPivot?.rotation.set(0, 0, 0);
        model.tailPivot?.rotation.set(0, 0, 0);
        model.wingL.rotation.z = 0;
        model.wingR.rotation.z = 0;

        if (a.reactionTimer > 0) {
          a.reactionTimer -= stepDt;
          a.chasing = false;
          model.legs[0].rotation.x = 0;
          model.legs[1].rotation.x = 0;
          if (a.reactionKind === 'happy_flap') {
            const flap = (0.5 - 0.5 * Math.cos(safeElapsed * 7.0 + phase)) * 0.56;
            model.wingL.rotation.z = flap;
            model.wingR.rotation.z = -flap;
            model.bodyPivot.position.y = basePivotY + (0.5 - 0.5 * Math.cos(safeElapsed * 7.0 + phase)) * 0.035;
            model.neckPivot.rotation.x = -0.10 + Math.sin(safeElapsed * 3.5 + phase) * 0.08;
          } else if (a.reactionKind === 'pet_preen') {
            model.neckPivot.rotation.x = 0.18 + Math.sin(safeElapsed * 3.5 + phase) * 0.09;
            model.neckPivot.rotation.z = Math.sin(safeElapsed * 2.8 + phase) * 0.10;
            const ruffle = 0.10 + (0.5 - 0.5 * Math.cos(safeElapsed * 4.5 + phase)) * 0.16;
            model.wingL.rotation.z = ruffle;
            model.wingR.rotation.z = -ruffle;
          } else if (a.reactionKind === 'wing_pose') {
            if (a.poseLookTarget) {
              model.root.rotation.y = lerpAngle(
                model.root.rotation.y,
                Math.atan2(a.poseLookTarget.x - pos.x, a.poseLookTarget.z - pos.z),
                stepDt * 6.0
              );
            }
            model.bodyPivot.position.y = basePivotY + 0.02;
            model.wingL.rotation.z = 0.78;
            model.wingR.rotation.z = -0.78;
            model.neckPivot.rotation.x = -0.12;
            model.neckPivot.rotation.z = Math.sin(safeElapsed * 2.2 + phase) * 0.06;
          } else if (a.reactionKind === 'sassy_dodge') {
            // 优雅傲娇侧身昂首（替代高速原地旋转与高频尖角抖翅）
            model.root.rotation.y = lerpAngle(model.root.rotation.y, (a.dodgeBaseYaw || 0) + 0.65, stepDt * 4.5);
            model.neckPivot.rotation.x = -0.18;
            if (model.headPivot) model.headPivot.rotation.y = -0.35;
            const puff = (0.5 - 0.5 * Math.cos(safeElapsed * 5.8 + phase)) * 0.44;
            model.wingL.rotation.z = puff;
            model.wingR.rotation.z = -puff;
          } else if (a.reactionKind === 'beckon_waddle') {
            const tgt = playerPos || a.beckonTarget;
            if (tgt) {
              const dx = tgt.x - pos.x;
              const dz = tgt.z - pos.z;
              const dist = Math.hypot(dx, dz);
              if (dist <= 2.4) {
                model.root.rotation.y = lerpAngle(model.root.rotation.y, Math.atan2(dx, dz), stepDt * 6.5);
                a.reactionKind = 'pet_preen';
                a.reactionTimer = 2.4;
                a.beckonTarget = null;
                meta.moodText = '乖巧报到';
                spawnBubble(pos.x, pos.y + 1.55, pos.z, '报到啦! ♥', 'rgba(44, 122, 109, 0.94)', 1.9);
                spawnPetParticles(pos.x, pos.y + 0.95, pos.z, 'heart', 4);
              } else {
                const step = Math.min(dist - 2.0, a.speed * 1.45 * stepDt);
                const nx = pos.x + (dx / dist) * step;
                const nz = pos.z + (dz / dist) * step;
                if (isWalkable(nx, nz, 0.9)) {
                  pos.x = nx;
                  pos.y = getGroundY(nx, nz);
                  pos.z = nz;
                  model.root.rotation.y = lerpAngle(model.root.rotation.y, Math.atan2(dx, dz), stepDt * 6.5);
                  const waddle = Math.sin(safeElapsed * 9 + phase) * 0.38;
                  model.legs[0].rotation.x = waddle;
                  model.legs[1].rotation.x = -waddle;
                  model.wingL.rotation.z = Math.abs(waddle) * 0.35;
                  model.wingR.rotation.z = -Math.abs(waddle) * 0.35;
                } else {
                  a.reactionKind = 'happy_flap';
                  a.reactionTimer = 1.6;
                }
              }
            }
          }
          if (a.reactionTimer <= 0) {
            a.reactionKind = null;
            a.beckonTarget = null;
            a.poseLookTarget = null;
            meta.moodText = a.spec.type === 'black_swan' ? '朗月湖巡游' : '校道昂首巡街';
          }
          if (model.isRigged) {
            model.updateRig(stepDt, {
              mode: a.reactionKind === 'beckon_waddle' ? 'walk' : 'idle',
              wingSpread: model.wingL.rotation.z * 0.55,
              neckPitch: model.neckPivot.rotation.x,
              neckYaw: model.headPivot?.rotation.y || 0,
            });
          }
          meta.center.x = pos.x;
          meta.center.y = pos.y + 0.6;
          meta.center.z = pos.z;
          continue;
        }

        const distP = playerPos ? Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z) : Infinity;
        const isFocused = focusedEntityId === a.spec.id;
        if (isFocused) {
          // 选中聚焦时保持优雅原地停驻并缓慢转向玩家（彻底消除点击后追逐回弹抽搐）
          a.chasing = false;
          model.legs[0].rotation.x = 0;
          model.legs[1].rotation.x = 0;
          if (playerPos && distP < 14 && distP > 0.2) {
            model.root.rotation.y = lerpAngle(model.root.rotation.y, Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z), stepDt * 4.2);
          }
        } else {
          // 迟滞追逐状态机（进入阈值 6.8m / 退出阈值 8.5m，近身 <=2.35m 原地昂首威慑）
          if (!a.chasing && playerPos && a.pacifiedTimer <= 0 && a.spec.personality === 'proud' && distP < 6.8 && distP > 2.4) {
            a.chasing = true;
          } else if (a.chasing && (!playerPos || a.pacifiedTimer > 0 || distP > 8.5)) {
            a.chasing = false;
          }

          if (a.chasing) {
            const dx = playerPos.x - pos.x;
            const dz = playerPos.z - pos.z;
            model.root.rotation.y = lerpAngle(model.root.rotation.y, Math.atan2(dx, dz), stepDt * 6.5);
            if (distP > 2.35) {
              const step = Math.min(distP - 2.30, a.speed * 1.35 * stepDt);
              const nx = pos.x + (dx / distP) * step;
              const nz = pos.z + (dz / distP) * step;
              if (isWalkable(nx, nz, 0.9)) {
                pos.x = nx;
                pos.y = getGroundY(nx, nz);
                pos.z = nz;
                const waddle = Math.sin(safeElapsed * 9 + phase) * 0.38;
                model.legs[0].rotation.x = waddle;
                model.legs[1].rotation.x = -waddle;
                model.wingL.rotation.z = Math.abs(waddle) * 0.42;
                model.wingR.rotation.z = -Math.abs(waddle) * 0.42;
              } else {
                model.legs[0].rotation.x = 0;
                model.legs[1].rotation.x = 0;
              }
            } else {
              model.legs[0].rotation.x = 0;
              model.legs[1].rotation.x = 0;
              model.wingL.rotation.z = 0.22;
              model.wingR.rotation.z = -0.22;
              model.neckPivot.rotation.x = -0.12;
            }
            if (a.chaseWarnCooldown <= 0 && distP < 4.8) {
              a.chaseWarnCooldown = 7.0;
              const call = a.spec.type === 'black_swan' ? '朗月湖霸总巡街中 · 请礼让!' : '校鹅嘎嘎追人中 · 喂零食安抚!';
              spawnBubble(pos.x, 1.5, pos.z, call, 'rgba(186, 86, 32, 0.94)', 2.6);
            }
          } else {
            a.stateTimer -= stepDt;
            const dx = a.targetX - pos.x;
            const dz = a.targetZ - pos.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.5 || a.stateTimer <= 0) {
              const next = pickWalkTarget(pos.x, pos.z, 3, 12, a.homeX, a.homeZ, a.spec.radius || 22);
              if (next) {
                a.targetX = next[0];
                a.targetZ = next[1];
                a.stateTimer = 4.0 + rand() * 4.0;
              } else {
                a.stateTimer = 2.0;
              }
              model.legs[0].rotation.x = 0;
              model.legs[1].rotation.x = 0;
              model.wingL.rotation.z = 0;
              model.wingR.rotation.z = 0;
            } else {
              const step = Math.min(dist, a.speed * stepDt);
              const nx = pos.x + (dx / dist) * step;
              const nz = pos.z + (dz / dist) * step;
              if (isWalkable(nx, nz, 0.9)) {
                pos.x = nx;
                pos.y = getGroundY(nx, nz);
                pos.z = nz;
                model.root.rotation.y = lerpAngle(model.root.rotation.y, Math.atan2(dx, dz), stepDt * 5.2);
                const waddle = Math.sin(safeElapsed * 8 + phase) * 0.35;
                model.legs[0].rotation.x = waddle;
                model.legs[1].rotation.x = -waddle;
              } else {
                model.legs[0].rotation.x = 0;
                model.legs[1].rotation.x = 0;
                a.stateTimer = 1.6;
              }
            }
          }
        }
        model.bodyPivot.position.y = basePivotY + (model.isRigged ? 0 : Math.sin(safeElapsed * 2.2 + phase) * 0.012);
        if (!a.chasing || distP > 2.35) {
          model.neckPivot.rotation.x = Math.sin(safeElapsed * 2.0 + phase) * 0.07;
        }
        model.neckPivot.rotation.z = Math.sin(safeElapsed * 1.3 + phase) * 0.04;
        if (model.headPivot) {
          model.headPivot.rotation.y = Math.sin(safeElapsed * 1.6 + phase) * 0.18;
        }
        if (model.tailPivot) {
          model.tailPivot.rotation.y = Math.sin(safeElapsed * 3.1 + phase) * 0.12;
        }
        if (model.isRigged) {
          const isBirdMoving = !isFocused && (
            (a.chasing && distP > 2.35)
            || (!a.chasing && Math.hypot(a.targetX - pos.x, a.targetZ - pos.z) >= 0.5 && a.stateTimer > 0)
          );
          model.updateRig(stepDt, {
            mode: a.chasing && isBirdMoving ? 'run' : (isBirdMoving ? 'walk' : 'idle'),
            speedScale: a.chasing ? 1.15 : 0.95,
            wingSpread: model.wingL.rotation.z * 0.5,
            neckPitch: model.neckPivot.rotation.x,
            neckYaw: model.headPivot?.rotation.y || 0,
          });
        }
        meta.center.x = pos.x;
        meta.center.y = pos.y + 0.6;
        meta.center.z = pos.z;
      }
    }

    if (questBeaconGroup.visible) {
      questBeaconGem.rotation.y = safeElapsed * 1.8;
      questBeaconGem.position.y = 3.2 + Math.sin(safeElapsed * 2.8) * 0.35;
      const pSc = 1 + Math.sin(safeElapsed * 3.4) * 0.1;
      questBeaconRing.scale.set(pSc, 1, pSc);
    }

    // 2. 更新校园路人 / 末日丧尸
    for (const ped of pedestrians.values()) {
      const { model, meta } = ped;
      const pos = model.root.position;

      if (ped.ambientOnly && apocalypseMode) {
        model.root.visible = false;
        continue;
      }

      if (ped.isBoss && (!apocalypseMode || (!ped.alive && ped.deadTimer <= 0))) {
        model.root.visible = false;
        continue;
      }

      if (ped.isCombatOnly && !apocalypseMode) {
        model.root.visible = false;
        continue;
      }

      if (ped.qualityHidden && !apocalypseMode) {
        model.root.visible = false;
        continue;
      }

      if (ped.dormant && apocalypseMode) {
        if (!apocalypsePaused && raidStealthMode && ped.raidRespawnTimer > 0) {
          ped.raidRespawnTimer -= stepDt;
          if (ped.raidRespawnTimer <= 0) {
            if (getAliveZombieCount() < raidActiveLimit) {
              respawnZombieNear(ped, playerPos, 42, 85);
              applyZombieWakeVisuals(ped);
              ped.dormant = false;
              model.root.visible = true;
            } else {
              ped.raidRespawnTimer = 4.0;
            }
          }
        }
        if (ped.dormant) {
          model.root.visible = false;
          continue;
        }
      }

      if (apocalypseMode) {
        if (apocalypsePaused) continue;
        if (!ped.alive) {
          ped.deadTimer -= stepDt;
          model.root.rotation.x = Math.max(-Math.PI / 2, model.root.rotation.x - stepDt * 8.5);
          pos.y = getGroundY(pos.x, pos.z) + 0.14;
          if (ped.deadTimer <= 0) {
            if (ped.isBoss) {
              model.root.visible = false;
            } else if (raidStealthMode) {
              ped.dormant = true;
              ped.raidRespawnTimer = 22 + rand() * 8;
              model.root.visible = false;
            } else {
              respawnZombieNear(ped, playerPos, 20, 52);
            }
          }
          continue;
        }

        if (ped.isBoss) {
          if (ped.slamCooldown > 0) ped.slamCooldown -= stepDt;
          const distBossP = playerPos ? Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z) : Infinity;
          if (distBossP <= 6.2 && ped.slamCooldown <= 0) {
            ped.slamCooldown = 5.2;
            spawnShockwave(pos.x, pos.y, pos.z, 7.2, '#ef4444');
            if (playerAttackCallback) playerAttackCallback(24);
          }
        }

        if (ped.slowTimer > 0) {
          ped.slowTimer = Math.max(0, ped.slowTimer - stepDt);
          if (ped.slowTimer <= 0 && ped.hitFlash <= 0) model.skinMat.color.set(ped.skinColor);
        }
        if (ped.hitFlash > 0) {
          ped.hitFlash -= stepDt;
          if (ped.hitFlash <= 0) model.skinMat.color.set(ped.slowTimer > 0 ? '#5ec8ff' : ped.skinColor);
        }
        if (ped.attackCooldown > 0) ped.attackCooldown -= stepDt;
        if (ped.alertTimer > 0) {
          ped.alertTimer = Math.max(0, ped.alertTimer - stepDt);
          if (ped.alertTimer <= 0) ped.alertFocus = null;
        }

        // 毒爆体囊泡呼吸膨胀特效
        if (ped.variant === 'bomber' && model.bomberSacs.visible) {
          const pulse = 1 + Math.sin(safeElapsed * 9 + pos.x) * 0.16;
          model.bomberSacs.scale.setScalar(pulse);
        }

        const speedFactor = (ped.slowTimer > 0 ? 0.45 : 1.0) * (raidStealthMode ? raidAggroSpeed : 1.0);
        const distP = playerPos ? Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z) : Infinity;
        let chaseTarget = null;
        if (lureFocus && (ped.isBoss || Math.hypot(lureFocus.x - pos.x, lureFocus.z - pos.z) <= MIDNIGHT_LURE_RANGE)) {
          // 广播诱饵只吸引 40m 内的丧尸，避免全图丧尸被拖离各自活动范围
          chaseTarget = lureFocus;
        }
        if (!chaseTarget) {
          if (raidStealthMode) {
            if (ped.isBoss || distP <= raidDetectRange) chaseTarget = playerPos;
            else if (ped.alertFocus && ped.alertTimer > 0) chaseTarget = ped.alertFocus;
          } else if (ped.isBoss) {
            chaseTarget = playerPos || objectiveFocus;
          } else {
            // 午夜：各丧尸只在自己固定活动范围附近；玩家靠近 14m 内（或被击中）才主动追击，拉开 26m 解除
            if (ped.aggroTimer > 0) ped.aggroTimer = Math.max(0, ped.aggroTimer - stepDt);
            if (playerPos && distP <= MIDNIGHT_AGGRO_RANGE) ped.aggro = true;
            else if (ped.aggro && ped.aggroTimer <= 0 && (!playerPos || distP > MIDNIGHT_AGGRO_LOSE_RANGE)) ped.aggro = false;
            if (ped.aggro && playerPos) {
              chaseTarget = playerPos;
            } else if (objectiveFocus && Math.hypot(objectiveFocus.x - pos.x, objectiveFocus.z - pos.z) <= MIDNIGHT_OBJECTIVE_RANGE) {
              chaseTarget = objectiveFocus;
            }
          }
        }
        // 梗人物（静态网格）午夜原地驻守：不追击、不游荡，避免贴地滑行
        if (ped.isMeme && ped.isFixed) {
          ped.aggro = false;
          chaseTarget = null;
        }
        const distTarget = chaseTarget ? Math.hypot(chaseTarget.x - pos.x, chaseTarget.z - pos.z) : Infinity;

        if (ped.variant === 'bomber' && playerPos && distP < 2.55) {
          triggerBomberExplosion(ped, playerPos);
          continue;
        }

        if (chaseTarget && (!raidStealthMode || distTarget < 96 || ped.isBoss)) {
          const dx = chaseTarget.x - pos.x;
          const dz = chaseTarget.z - pos.z;
          model.root.rotation.y = Math.atan2(dx, dz);
          const animFreq = ped.variant === 'runner' ? 14.5 : ped.variant === 'brute' ? 5.6 : 8.5;
          const lurch = Math.sin(safeElapsed * animFreq + pos.x * 0.4);
          model.leftArm.rotation.x = -Math.PI * 0.48 + lurch * 0.18;
          model.rightArm.rotation.x = -Math.PI * 0.48 - lurch * 0.18;
          model.root.rotation.x = ped.variant === 'runner' ? 0.18 : 0;
          model.root.rotation.z = lurch * (ped.variant === 'brute' ? 0.09 : 0.05);

          const stopDist = playerPos && chaseTarget === playerPos ? 1.45 : 3.0;
          if (distTarget > stopDist) {
            const step = Math.min(distTarget - 1.1, ped.zombieSpeed * speedFactor * stepDt);
            const nx = pos.x + (dx / distTarget) * step;
            const nz = pos.z + (dz / distTarget) * step;
            if (isWalkable(nx, nz, 1.0)) {
              pos.x = nx;
              pos.z = nz;
            } else if (isWalkable(nx, pos.z, 1.0)) {
              pos.x = nx;
            } else if (isWalkable(pos.x, nz, 1.0)) {
              pos.z = nz;
            }
            pos.y = getGroundY(pos.x, pos.z);
            const legSwing = Math.sin(safeElapsed * animFreq + pos.x * 0.3) * 0.56;
            model.leftLeg.rotation.x = legSwing;
            model.rightLeg.rotation.x = -legSwing;
          }
          // 独立近战攻击窗口，允许贴身追击过程中直接挥击
          const atkRange = ped.isBoss ? 2.55 : ped.variant === 'brute' ? 2.25 : 2.05;
          if (playerPos && distP <= atkRange && ped.attackCooldown <= 0) {
            ped.attackCooldown = ped.attackInterval;
            if (playerAttackCallback) playerAttackCallback(ped.attackDamage);
          }
        } else {
          model.root.rotation.x = 0;
          model.root.rotation.z = 0;
          model.leftArm.rotation.x = -Math.PI * 0.42;
          model.rightArm.rotation.x = -Math.PI * 0.42;
          if (ped.isMeme && ped.isFixed) {
            // 梗人物午夜原地驻守：回到岗位坐标，不游荡
            ped.state = 'idle';
            pos.x = ped.homeX;
            pos.z = ped.homeZ;
            pos.y = getGroundY(pos.x, pos.z);
            meta.center.x = pos.x;
            meta.center.y = pos.y + 1.1;
            meta.center.z = pos.z;
            continue;
          }
          ped.stateTimer -= stepDt;
          if (ped.state === 'walk') {
            const dx = ped.targetX - pos.x;
            const dz = ped.targetZ - pos.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.6 || ped.stateTimer <= 0) {
              ped.state = 'idle';
              ped.stateTimer = 1.5;
            } else {
              const step = Math.min(dist, 1.6 * stepDt);
              const nx = pos.x + (dx / dist) * step;
              const nz = pos.z + (dz / dist) * step;
              if (isWalkable(nx, nz, 1.0)) {
                pos.x = nx;
                pos.y = getGroundY(nx, nz);
                pos.z = nz;
                model.root.rotation.y = Math.atan2(dx, dz);
              } else {
                ped.state = 'idle';
              }
            }
          } else if (ped.stateTimer <= 0) {
            const next = (apocalypseMode && !raidStealthMode && Number.isFinite(ped.roamHomeX))
              ? pickZombieRoamTarget(ped, pos)
              : pickWalkTarget(pos.x, pos.z, 8, 26);
            if (next) {
              ped.state = 'walk';
              ped.targetX = next[0];
              ped.targetZ = next[1];
              ped.stateTimer = 6.0;
            } else {
              ped.stateTimer = 2.0;
            }
          }
        }
        meta.center.x = pos.x;
        meta.center.y = pos.y + 1.1;
        meta.center.z = pos.z;
        continue;
      }

      if (ped.waveTimer > 0) {
        ped.waveTimer -= stepDt;
        model.rightArm.rotation.x = -2.1 + Math.sin(safeElapsed * 10) * 0.35;
        model.rightArm.rotation.z = 0.25;
        model.leftArm.rotation.x = 0;
        model.leftLeg.rotation.x = 0;
        model.rightLeg.rotation.x = 0;
      } else if (focusedEntityId === ped.id) {
        model.rightArm.rotation.z = 0;
        model.leftLeg.rotation.x = 0;
        model.rightLeg.rotation.x = 0;
        model.leftArm.rotation.x = 0;
        model.rightArm.rotation.x = 0;
        // 固定 NPC 在 12m 内、普通路人被选中后在 10m 内面向玩家；约 0.4 秒平滑转身（指数收敛，帧率无关）
        // 鸟瞰模式 playerPos 为 null：被点击选中的 NPC 改为面向镜头（聚焦镜头水平距约 10.5m，固定 NPC 12m 内生效）
        const faceTarget = playerPos || (focusedEntityId === ped.id ? cameraPos : null);
        if (faceTarget) {
          const dx = faceTarget.x - pos.x;
          const dz = faceTarget.z - pos.z;
          const dist = Math.hypot(dx, dz);
          const faceRange = ped.isFixed ? 12 : 10;
          if (dist < faceRange && dist > 0.25) {
            const turnAlpha = 1 - Math.exp(-stepDt * 9);
            model.root.rotation.y = lerpAngle(model.root.rotation.y, Math.atan2(dx, dz), turnAlpha);
          }
        }
      } else if (drillMode === 'crouch') {
        // 强震主震峰值：路人原地蹲伏护头，跳过行走步进
        model.root.scale.y = 0.72;
        model.leftArm.rotation.x = -2.35;
        model.rightArm.rotation.x = -2.35;
        model.leftArm.rotation.z = 0.35;
        model.rightArm.rotation.z = -0.35;
        model.leftLeg.rotation.x = 0;
        model.rightLeg.rotation.x = 0;
      } else {
        model.root.scale.y = 1;
        model.leftArm.rotation.z = 0;
        model.rightArm.rotation.z = 0;
        ped.stateTimer -= stepDt;
        const isFlee = drillMode === 'evacuate' || drillMode === 'mud_flee' || drillMode === 'tornado_shelter';
        const speedMul = isFlee ? 2.35 : drillMode === 'hurry' ? 1.45 : 1.0;
        if (drillMode === 'evacuate' && drillHazard) {
          const hdx = pos.x - drillHazard.x;
          const hdz = pos.z - drillHazard.z;
          const hdist = Math.hypot(hdx, hdz);
          if (hdist < 58 && hdist > 0.5) {
            ped.state = 'walk';
            ped.targetX = pos.x + (hdx / hdist) * 28;
            ped.targetZ = pos.z + (hdz / hdist) * 28;
            ped.stateTimer = 1.6;
          }
        } else if (drillMode === 'mud_flee' && drillHazard && Number.isFinite(drillHazard.dirX)) {
          // 泥石流：沿垂直泥流方向 (-dirZ, dirX) 按奇偶向两侧高地侧向逃离 28m
          const dirZ = Number.isFinite(drillHazard.dirZ) ? drillHazard.dirZ : 0;
          const side = ((ped.index || 0) % 2 === 0) ? 1 : -1;
          ped.state = 'walk';
          ped.targetX = pos.x + (-dirZ * side) * 28;
          ped.targetZ = pos.z + (drillHazard.dirX * side) * 28;
          ped.stateTimer = 1.6;
        } else if (drillMode === 'tornado_shelter') {
          const tdx = drillHazard && Number.isFinite(drillHazard.x) ? pos.x - drillHazard.x : 0;
          const tdz = drillHazard && Number.isFinite(drillHazard.z) ? pos.z - drillHazard.z : 0;
          const tdist = drillHazard ? Math.hypot(tdx, tdz) : Infinity;
          if (tdist < 95) {
            let refuge = null;
            let bestD = Infinity;
            for (const rf of drillRefuges) {
              if (!Array.isArray(rf)) continue;
              const d = Math.hypot(rf[0] - pos.x, rf[1] - pos.z);
              if (d < bestD) { bestD = d; refuge = rf; }
            }
            ped.state = 'walk';
            if (refuge) {
              const ang = ((ped.index || 0) * 2.39996) % (Math.PI * 2);
              const rad = 3.5 + ((ped.index || 0) % 5) * 2.4;
              const tx = refuge[0] + Math.cos(ang) * rad;
              const tz = refuge[1] + Math.sin(ang) * rad;
              if (isWalkable(tx, tz, 1.1)) {
                ped.targetX = tx;
                ped.targetZ = tz;
              } else {
                ped.targetX = refuge[0];
                ped.targetZ = refuge[1];
              }
            } else {
              const safeD = tdist > 0.5 ? tdist : 0.5;
              ped.targetX = pos.x + (tdx / safeD) * 32;
              ped.targetZ = pos.z + (tdz / safeD) * 32;
            }
            ped.stateTimer = 1.6;
          }
        }
        if (ped.state === 'walk') {
          const dx = ped.targetX - pos.x;
          const dz = ped.targetZ - pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist < (isFlee ? 2.2 : 0.5) || ped.stateTimer <= 0) {
            ped.state = 'idle';
            ped.stateTimer = isFlee ? (0.4 + rand() * 0.9) : drillMode === 'hurry' ? (0.6 + rand() * 1.4) : (1.5 + rand() * 3.5);
            model.leftLeg.rotation.x = 0;
            model.rightLeg.rotation.x = 0;
            model.leftArm.rotation.x = 0;
            model.rightArm.rotation.x = 0;
          } else {
            const step = Math.min(dist, ped.speed * speedMul * stepDt);
            const nx = pos.x + (dx / dist) * step;
            const nz = pos.z + (dz / dist) * step;
            if (isWalkable(nx, nz, 1.1) && !isBlockedByActor(nx, nz, 0, { ignorePed: ped, playerPos })) {
              pos.x = nx;
              pos.y = getGroundY(nx, nz);
              pos.z = nz;
              model.root.rotation.y = Math.atan2(dx, dz);
              const swing = Math.sin(safeElapsed * (6.5 * Math.min(1.8, speedMul)) + pos.x * 0.2) * (isFlee ? 0.62 : 0.42);
              model.leftLeg.rotation.x = swing;
              model.rightLeg.rotation.x = -swing;
              model.leftArm.rotation.x = -swing * 0.75;
              model.rightArm.rotation.x = swing * 0.75;
            } else {
              ped.state = 'idle';
              ped.stateTimer = isFlee ? 0.35 : 1.2;
            }
          }
        } else {
          model.leftLeg.rotation.x = 0;
          model.rightLeg.rotation.x = 0;
          model.leftArm.rotation.x = 0;
          model.rightArm.rotation.x = 0;
          if (ped.stateTimer <= 0) {
            let next = null;
            if ((drillMode === 'evacuate' || drillMode === 'tornado_shelter') && drillRefuges.length > 0) {
              let best = drillRefuges[0];
              let bestD = Infinity;
              for (const rf of drillRefuges) {
                const d = Math.hypot(rf[0] - pos.x, rf[1] - pos.z);
                if (d < bestD) { bestD = d; best = rf; }
              }
              if (bestD > 14) {
                const ang = ((ped.index || 0) * 2.39996) % (Math.PI * 2);
                const rad = 3.5 + ((ped.index || 0) % 5) * 2.4;
                const tx = best[0] + Math.cos(ang) * rad;
                const tz = best[1] + Math.sin(ang) * rad;
                next = isWalkable(tx, tz, 1.1) ? [tx, tz] : [best[0], best[1]];
              }
            }
            if (!next && ped.isFixed && Number.isFinite(ped.homeX) && Number.isFinite(ped.homeZ)) {
              // 委托 NPC 在各自岗位附近散步（估算：活动半径约 11 米），不远离委托点位
              next = pickWalkTarget(pos.x, pos.z, 3.5, 12, ped.homeX, ped.homeZ, 11)
                || pickWalkTarget(pos.x, pos.z, 2.5, 8, ped.homeX, ped.homeZ, 8);
            }
            if (!next && ped.ambientOnly && Number.isFinite(ped.homeX) && Number.isFinite(ped.homeZ)) {
              // 额外梗人物在各自分散点附近活动，保持全校密度均匀不漂移
              next = pickWalkTarget(pos.x, pos.z, 6, 22, ped.homeX, ped.homeZ, 26);
            }
            if (!next && !ped.isFixed) next = pickWalkTarget(pos.x, pos.z, 10, 32);
            if (next) {
              ped.state = 'walk';
              ped.targetX = next[0];
              ped.targetZ = next[1];
              ped.stateTimer = isFlee ? 7.0 : (8.0 + rand() * 8.0);
            } else {
              ped.stateTimer = isFlee ? 0.8 : 2.0;
            }
          }
        }
      }

      meta.center.x = pos.x;
      meta.center.y = pos.y + 1.1;
      meta.center.z = pos.z;
    }

    // 2.5 Quaternius 低模人物骨骼动画：复用既有路网/广场移动与丧尸追击结果，按逐帧真实位移在 Walk / Idle 间切换
    for (const ped of glbPeds) {
      const m = ped.model;
      if (!m.glbMixer) continue;
      if (!m.root.visible) {
        ped.glbLastX = undefined;
        continue;
      }
      if (apocalypseMode && apocalypsePaused) continue;
      const pos = m.root.position;
      let moveSpeed = 0;
      if (ped.glbLastX !== undefined && stepDt > 0) {
        const moved = Math.hypot(pos.x - ped.glbLastX, pos.z - ped.glbLastZ);
        // 单帧位移 ≥2m 视为重生/传送/死亡倾倒，不计入步速
        if (moved < 2.0) moveSpeed = moved / stepDt;
      }
      ped.glbLastX = pos.x;
      ped.glbLastZ = pos.z;
      const walking = ped.alive && moveSpeed > 0.18;
      setPeoplePedMode(m, walking ? 'walk' : 'idle', walking ? moveSpeed / 1.32 : 1);
      m.glbMixer.update(stepDt);
    }

    // 2.6 梗人物固定 NPC（静态 GLB，无骨骼）：按逐帧位移切换待机浮动 / 移动弹跳
    for (const ped of memePeds) {
      const m = ped.model;
      if (m.glbMixer) continue;
      if (!m.root.visible) {
        ped.memeLastX = undefined;
        continue;
      }
      if (apocalypseMode && apocalypsePaused) continue;
      const pos = m.root.position;
      let moving = false;
      if (ped.memeLastX !== undefined && stepDt > 0) {
        const moved = Math.hypot(pos.x - ped.memeLastX, pos.z - ped.memeLastZ);
        if (moved < 2.0) moving = moved / stepDt > 0.25;
      }
      ped.memeLastX = pos.x;
      ped.memeLastZ = pos.z;
      m.updateMeme(safeElapsed, ped.alive && moving);
    }

    // 3. 更新漂浮气泡、萌宠爱心粒子与毒爆冲击波动画
    for (let i = bubbles.length - 1; i >= 0; i -= 1) {
      const b = bubbles[i];
      b.age += stepDt;
      b.sprite.position.y = b.baseY + b.age * 0.45;
      b.sprite.material.opacity = Math.max(0, 1 - Math.max(0, b.age - 1.4) / (b.life - 1.4));
      if (b.age >= b.life) {
        lifeGroup.remove(b.sprite);
        b.sprite.material.map.dispose();
        b.sprite.material.dispose();
        bubbles.splice(i, 1);
      }
    }
    for (let i = petParticles.length - 1; i >= 0; i -= 1) {
      const pt = petParticles[i];
      pt.age += stepDt;
      if (pt.age < 0) {
        pt.sprite.visible = false;
        continue;
      }
      pt.sprite.visible = true;
      const p = Math.min(1, pt.age / pt.life);
      pt.sprite.position.x = pt.baseX + Math.sin(pt.age * 4.5 + pt.swayPhase) * 0.16;
      pt.sprite.position.y = pt.baseY + p * 0.85;
      pt.sprite.material.opacity = p < 0.25 ? p / 0.25 : Math.max(0, 1 - (p - 0.25) / 0.75);
      if (pt.age >= pt.life) {
        lifeGroup.remove(pt.sprite);
        pt.sprite.material.dispose();
        petParticles.splice(i, 1);
      }
    }
    for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
      const sw = shockwaves[i];
      sw.age += stepDt;
      const p = Math.min(1, sw.age / sw.life);
      sw.mesh.scale.setScalar(0.6 + p * sw.maxR);
      sw.mesh.material.opacity = 0.65 * (1 - p);
      if (sw.age >= sw.life) {
        lifeGroup.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        sw.mesh.material.dispose();
        shockwaves.splice(i, 1);
      }
    }
  }

  return {
    lifeGroup,
    cats,
    animals,
    pedestrians,
    ambientPeds,
    zombieHitMeshes,
    isWalkable,
    isBlockedByActor,
    isInsideCampus,
    isViewLineClear,
    addSolidCircles,
    setSolidCircles,
    removeSolidCircles,
    getGroundY,
    findSafeSpot,
    lureZombiesTo,
    repelZombiesFrom,
    stunBlastAt,
    getNearestZombie,
    spawnBoss,
    getBossState,
    setFocusedEntity,
    setTimeOfDay,
    setSeason,
    setWeather,
    setDrillMode,
    setDrillHazard,
    setApocalypseModifiers,
    setCatCombatBoost,
    setQuestTargetPos,
    setPersistedAffinity,
    getAffinitySnapshot,
    setOnPlayerAttack,
    setOnZombieBlast,
    setOnCatAttackZombie,
    setApocalypseMode,
    setQuality,
    setRaidMode: setApocalypseMode,
    setRaidAggroBoost,
    emitNoise,
    spawnRaidAmbush,
    setApocalypsePaused,
    setApocalypseWave,
    refreshApocalypseForTier,
    setObjectiveFocus,
    damageZombie,
    getAliveZombieCount,
    countAliveZombiesInRadius,
    getZombieRadarPoints,
    feedCat,
    feedAnimal,
    petCat,
    petAnimal,
    posePet,
    beckonPet,
    toggleCatFollow,
    boostCatsHealthCheckup,
    getNearbyPosedPet,
    interactPedestrian,
    acceptQuest,
    recordQuestProgress,
    getQuests,
    stopAmbientStream,
    update,
  };
}
