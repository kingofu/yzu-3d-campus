// 开源骨骼动画动物模型加载与按花色换皮适配器（基于 Three.js GLTFLoader + SkeletonUtils）。
// 模型来源：assets/models/{cat,pigeon,waterfowl}.glb（Polyfork 免费骨骼模型，详见 assets/models/LICENSE.txt）。
// 加载失败时静默返回 null，上层自动无缝回退至程序化几何模型。
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import * as SkeletonUtils from '../vendor/utils/SkeletonUtils.js';

const MODEL_PATHS = {
  cat: './assets/models/cat.glb',
  pigeon: './assets/models/pigeon.glb',
  waterfowl: './assets/models/waterfowl.glb',
};

const templateCache = {
  cat: null,
  pigeon: null,
  waterfowl: null,
};
const catGeoCache = new Map();
const waterfowlGeoCache = new Map();
const pigeonGeoCache = new Map();
let preloadPromise = null;

function findClip(animations, key) {
  if (!animations || animations.length === 0) return null;
  const k = key.toLowerCase();
  return animations.find((a) => (a.name || '').toLowerCase() === k)
    || animations.find((a) => (a.name || '').toLowerCase().includes(k))
    || null;
}

function findBoneByName(root, names) {
  const list = Array.isArray(names) ? names : [names];
  let found = null;
  root.traverse((obj) => {
    if (found) return;
    if (list.includes(obj.name)) found = obj;
  });
  return found;
}

function ensureRigMaterial(mat, { roughness = 0.78, metalness = 0.02 } = {}) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness,
    metalness,
    envMapIntensity: 0.75,
  });
  m.userData.shared = true;
  if (mat && mat.map) {
    m.map = mat.map;
    m.vertexColors = false;
  }
  return m;
}

const sharedCatMat = ensureRigMaterial(null, { roughness: 0.86, metalness: 0.02 });
const sharedBirdMat = ensureRigMaterial(null, { roughness: 0.80, metalness: 0.03 });
const sharedSwanMat = ensureRigMaterial(null, { roughness: 0.68, metalness: 0.06 });

async function loadOne(loader, key, url) {
  if (templateCache[key]) return templateCache[key];
  try {
    const gltf = await loader.loadAsync(url);
    templateCache[key] = {
      scene: gltf.scene,
      animations: gltf.animations || [],
    };
    return templateCache[key];
  } catch (err) {
    console.warn(`[animal-models] 跳过加载 ${url}，回退程序化模型：`, err?.message || err);
    return null;
  }
}

export function preloadAnimalModels() {
  if (!preloadPromise) {
    const loader = new GLTFLoader();
    preloadPromise = Promise.all([
      loadOne(loader, 'cat', MODEL_PATHS.cat),
      loadOne(loader, 'pigeon', MODEL_PATHS.pigeon),
      loadOne(loader, 'waterfowl', MODEL_PATHS.waterfowl),
    ]);
  }
  return preloadPromise;
}

function pickCatCoatPalette(spec = {}) {
  const text = `${spec.coatName || ''} ${spec.name || ''} ${spec.desc || ''}`;
  // 线性色自动由 THREE.Color 转换；优先匹配橘白/大橘/三花/奶牛/布偶，避免“经典橘白虎斑”误落入灰狸花
  if (/橘白|橘猫|大橘|胖橘|橙/.test(text) && !/三花/.test(text)) {
    return { primary: '#e3873a', belly: '#f7f0e4', stripe: '#b85a1c', ear: '#efa298' };
  }
  if (/三花/.test(text)) {
    return { primary: '#f2f0ea', belly: '#fbfaf6', stripe: '#c96f2e', patch: '#2b2d33', ear: '#eba099', calico: true };
  }
  if (/玳瑁/.test(text)) {
    return { primary: '#3a2b24', belly: '#5b3f2d', stripe: '#c87e34', patch: '#1e1917', ear: '#9e6860', calico: true };
  }
  if (/奶牛|黑白|燕尾|警长/.test(text)) {
    return { primary: '#242930', belly: '#f4f4f0', stripe: '#181c22', ear: '#e6a09a' };
  }
  if (/布偶/.test(text)) {
    return { primary: '#f5f0e6', belly: '#fbf9f4', stripe: '#806c5c', ear: '#d9a49c' };
  }
  if (/黑猫|纯黑|小黑|玄猫|煤炭/.test(text)) {
    return { primary: '#20242a', belly: '#323842', stripe: '#13161b', ear: '#6b474a' };
  }
  if (/白猫|纯白|雪球|小白/.test(text)) {
    return { primary: '#f4f3ee', belly: '#ffffff', stripe: '#e0ddd4', ear: '#f0b0aa' };
  }
  if (/蓝白|英短|蓝灰|灰白/.test(text)) {
    return { primary: '#6c7782', belly: '#f1f2f0', stripe: '#4f5862', ear: '#dfb0aa' };
  }
  if (/暹罗|重点色/.test(text)) {
    return { primary: '#e6d8c3', belly: '#f3eadb', stripe: '#473428', ear: '#664a3e' };
  }
  if (/狸花|银渐层|虎斑|灰猫|麻猫|灰狸/.test(text)) {
    return { primary: '#7d7568', belly: '#e4dfd2', stripe: '#38342e', ear: '#c88c84' };
  }
  return { primary: '#e3873a', belly: '#f7f0e4', stripe: '#b85a1c', ear: '#efa298' };
}

function getRecoloredCatGeometry(baseGeo, spec) {
  const pal = pickCatCoatPalette(spec);
  const key = JSON.stringify(pal);
  if (catGeoCache.has(key)) return catGeoCache.get(key);

  const geo = baseGeo.clone();
  const col = geo.attributes.color;
  const pos = geo.attributes.position;
  if (!col || !pos) {
    catGeoCache.set(key, geo);
    return geo;
  }

  const cPrim = new THREE.Color(pal.primary);
  const cBelly = new THREE.Color(pal.belly);
  const cStripe = new THREE.Color(pal.stripe);
  const cPatch = new THREE.Color(pal.patch || pal.stripe);
  const cEar = new THREE.Color(pal.ear);
  const cEye = new THREE.Color('#14171a');
  const tmp = new THREE.Color();

  for (let i = 0; i < col.count; i += 1) {
    const r = col.getX(i);
    const g = col.getY(i);
    const b = col.getZ(i);
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    if (r < 0.08 && g < 0.08 && b < 0.08) {
      // 保留深色眼睛/鼻尖瞳孔
      tmp.copy(cEye);
    } else if (r > 0.65 && b > 0.18 && Math.abs(g - b) < 0.14) {
      // 内耳与粉鼻
      tmp.copy(cEar);
    } else if (r > 0.72 && g > 0.62 && b > 0.42) {
      // 奶油肚腹/下巴/爪子
      tmp.copy(cBelly);
    } else if (r < 0.58 && g < 0.28) {
      // 深色虎斑/耳背/尾纹
      tmp.copy(cStripe);
    } else if (pal.calico) {
      const hash = Math.sin(x * 38.0 + z * 29.0 + y * 19.0);
      tmp.copy(hash > 0.42 ? cPatch : hash < -0.35 ? cStripe : cPrim);
    } else {
      tmp.copy(cPrim);
    }
    col.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  col.needsUpdate = true;
  catGeoCache.set(key, geo);
  return geo;
}

function getRecoloredWaterfowlGeometry(baseGeo, isSwan) {
  const key = isSwan ? 'black_swan' : 'goose';
  if (waterfowlGeoCache.has(key)) return waterfowlGeoCache.get(key);

  const geo = baseGeo.clone();
  const col = geo.attributes.color;
  const pos = geo.attributes.position;
  if (!col || !pos) {
    waterfowlGeoCache.set(key, geo);
    return geo;
  }

  const cBody = new THREE.Color(isSwan ? '#252a33' : '#f4f5f0');
  const cSec = new THREE.Color(isSwan ? '#3f4754' : '#dadfd9');
  const cBeak = new THREE.Color(isSwan ? '#d83226' : '#e8872b');
  const cFeet = new THREE.Color(isSwan ? '#2a2e36' : '#e48126');
  const cEye = new THREE.Color('#111316');
  const tmp = new THREE.Color();

  for (let i = 0; i < col.count; i += 1) {
    const r = col.getX(i);
    const g = col.getY(i);
    const b = col.getZ(i);
    const y = pos.getY(i);

    if (r < 0.14 && g < 0.10 && b < 0.10) {
      tmp.copy(cEye);
    } else if (r > 0.55 && g < 0.30 && b < 0.15) {
      // 鸭喙与脚蹼在原模型均为橙红色，按 Y 高度精准区分
      tmp.copy(y > 0.30 ? cBeak : cFeet);
    } else if (r < 0.35 && g < 0.25) {
      tmp.copy(cSec);
    } else {
      tmp.copy(cBody);
    }
    col.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  col.needsUpdate = true;
  waterfowlGeoCache.set(key, geo);
  return geo;
}

function getRecoloredPigeonGeometry(baseGeo, variant = 0) {
  const key = `pigeon_${variant % 3}`;
  if (pigeonGeoCache.has(key)) return pigeonGeoCache.get(key);

  const geo = baseGeo.clone();
  const col = geo.attributes.color;
  const pos = geo.attributes.position;
  if (!col || !pos) {
    pigeonGeoCache.set(key, geo);
    return geo;
  }

  const cWhite = new THREE.Color(variant % 3 === 0 ? '#f6f8f6' : variant % 3 === 1 ? '#eef1f0' : '#f8f8f4');
  const cWingTip = new THREE.Color(variant % 3 === 2 ? '#d6dce0' : '#e0e5e7');
  const cBeak = new THREE.Color('#df9642');
  const cEye = new THREE.Color('#181c1f');
  const tmp = new THREE.Color();

  for (let i = 0; i < col.count; i += 1) {
    const r = col.getX(i);
    const g = col.getY(i);
    const b = col.getZ(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (r < 0.12 && g < 0.12 && b < 0.12) {
      tmp.copy(cEye);
    } else if (y < 0.08 && r > 0.35) {
      tmp.copy(cBeak);
    } else if (z > 0.095 && y > 0.19 && r > 0.35) {
      tmp.copy(cBeak);
    } else if (z < -0.05 || (r < 0.30 && g < 0.25)) {
      tmp.copy(cWingTip);
    } else {
      tmp.copy(cWhite);
    }
    col.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  col.needsUpdate = true;
  pigeonGeoCache.set(key, geo);
  return geo;
}

export function createRiggedCatModel(spec = {}) {
  const tpl = templateCache.cat;
  if (!tpl) return null;

  const clone = SkeletonUtils.clone(tpl.scene);
  clone.scale.setScalar(1.62); // 估算：放大至校园场景清晰比例（高约 0.54m、体长约 0.75m）
  clone.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry = getRecoloredCatGeometry(obj.geometry, spec);
      obj.material = sharedCatMat;
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
    }
  });

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.add(clone);
  root.add(bodyPivot);

  const headBone = findBoneByName(clone, ['Head', 'head']);
  const neckBone = findBoneByName(clone, ['Neck', 'neck']);
  const tailBone = findBoneByName(clone, ['Tail', 'tail']);
  const leftEar = findBoneByName(clone, ['LeftEar']);
  const rightEar = findBoneByName(clone, ['RightEar']);

  const headBaseQuat = headBone ? headBone.quaternion.clone() : null;
  const tailBaseQuat = tailBone ? tailBone.quaternion.clone() : null;

  // 兼容旧接口的空枢轴，避免 life.js 直接读取属性报错
  const headPivot = new THREE.Group();
  const tailPivot = new THREE.Group();
  const dummyLegs = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()];

  // 透明拾取点击盒
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.58, 1.05),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.30, 0);
  root.add(hitMesh);

  const mixer = new THREE.AnimationMixer(clone);
  const actions = {
    idle: findClip(tpl.animations, 'idle') ? mixer.clipAction(findClip(tpl.animations, 'idle')) : null,
    walk: findClip(tpl.animations, 'walk') ? mixer.clipAction(findClip(tpl.animations, 'walk')) : null,
    run: findClip(tpl.animations, 'run') ? mixer.clipAction(findClip(tpl.animations, 'run')) : null,
  };
  let activeKey = null;

  function setAnim(nextKey, timeScale = 1.0) {
    const key = actions[nextKey] ? nextKey : (actions.idle ? 'idle' : null);
    if (!key) return;
    const act = actions[key];
    act.timeScale = timeScale;
    if (key === activeKey) return;
    const prev = activeKey ? actions[activeKey] : null;
    act.reset().setEffectiveWeight(1).play();
    if (prev && prev !== act) {
      prev.crossFadeTo(act, 0.18, false);
    }
    activeKey = key;
  }

  setAnim('idle', 1.0);
  mixer.update(Math.random() * 0.6);

  const qTmp = new THREE.Quaternion();
  const eTmp = new THREE.Euler(0, 0, 0, 'YXZ');

  function updateRig(dt, {
    mode = 'idle',
    speedScale = 1.0,
    headYaw = 0,
    headPitch = 0,
    tailWag = 0,
    earTwitchL = 0,
    earTwitchR = 0,
  } = {}) {
    setAnim(mode, speedScale);
    mixer.update(dt);
    // 在骨骼动画之后叠加轻柔头部注视与尾尖摆动
    if (headBone && headBaseQuat && (Math.abs(headYaw) > 0.005 || Math.abs(headPitch) > 0.005)) {
      eTmp.set(headPitch * 0.65, headYaw * 0.65, 0);
      qTmp.setFromEuler(eTmp);
      headBone.quaternion.multiply(qTmp);
    }
    if (tailBone && tailBaseQuat && Math.abs(tailWag) > 0.005) {
      eTmp.set(0, tailWag * 0.55, 0);
      qTmp.setFromEuler(eTmp);
      tailBone.quaternion.multiply(qTmp);
    }
    if (leftEar && earTwitchL) leftEar.rotation.x += earTwitchL;
    if (rightEar && earTwitchR) rightEar.rotation.x += earTwitchR;
  }

  return {
    isRigged: true,
    root,
    bodyPivot,
    headPivot,
    tailPivot,
    neckBone,
    headBone,
    tailBone,
    legs: dummyLegs,
    leftEarPivot: leftEar || new THREE.Group(),
    rightEarPivot: rightEar || new THREE.Group(),
    eyeMeshes: [],
    hitMesh,
    mixer,
    setAnim,
    updateRig,
  };
}

export function createRiggedWaterfowlModel(spec = {}) {
  const tpl = templateCache.waterfowl;
  if (!tpl) return null;
  const isSwan = spec.type === 'black_swan';

  const clone = SkeletonUtils.clone(tpl.scene);
  clone.scale.setScalar(isSwan ? 1.50 : 1.32); // 估算：黑天鹅更高雅挺拔，校鹅略小巧
  clone.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry = getRecoloredWaterfowlGeometry(obj.geometry, isSwan);
      obj.material = isSwan ? sharedSwanMat : sharedBirdMat;
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
    }
  });

  const neckBone = findBoneByName(clone, ['Neck']);
  const headBone = findBoneByName(clone, ['Head']);
  const wingL = findBoneByName(clone, ['LeftWing']);
  const wingR = findBoneByName(clone, ['RightWing']);
  const tailBone = findBoneByName(clone, ['Tail']);

  if (neckBone) {
    // 适当拉长颈部骨骼，凸显黑天鹅/校鹅优雅轮廓
    neckBone.scale.set(0.88, isSwan ? 1.55 : 1.32, 0.88);
  }

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.add(clone);
  root.add(bodyPivot);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.05, 1.15),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.52, 0);
  root.add(hitMesh);

  const mixer = new THREE.AnimationMixer(clone);
  const actions = {
    idle: findClip(tpl.animations, 'idle') ? mixer.clipAction(findClip(tpl.animations, 'idle')) : null,
    walk: findClip(tpl.animations, 'walk') ? mixer.clipAction(findClip(tpl.animations, 'walk')) : null,
    run: findClip(tpl.animations, 'run') ? mixer.clipAction(findClip(tpl.animations, 'run')) : null,
  };
  let activeKey = null;

  function setAnim(nextKey, timeScale = 1.0) {
    const key = actions[nextKey] ? nextKey : (actions.idle ? 'idle' : null);
    if (!key) return;
    const act = actions[key];
    act.timeScale = timeScale;
    if (key === activeKey) return;
    const prev = activeKey ? actions[activeKey] : null;
    act.reset().setEffectiveWeight(1).play();
    if (prev && prev !== act) {
      prev.crossFadeTo(act, 0.22, false);
    }
    activeKey = key;
  }

  setAnim('idle', 1.0);
  mixer.update(Math.random() * 0.5);

  function updateRig(dt, {
    mode = 'idle',
    speedScale = 1.0,
    wingSpread = 0,
    neckPitch = 0,
    neckYaw = 0,
  } = {}) {
    setAnim(mode, speedScale);
    mixer.update(dt);
    // 叠加轻柔展翅与颈部优雅转头（避免抽搐）
    if (wingL && wingR && Math.abs(wingSpread) > 0.004) {
      wingL.rotation.z += wingSpread;
      wingR.rotation.z -= wingSpread;
    }
    if (neckBone && (Math.abs(neckPitch) > 0.004 || Math.abs(neckYaw) > 0.004)) {
      neckBone.rotation.x += neckPitch * 0.55;
      neckBone.rotation.y += neckYaw * 0.55;
    }
  }

  return {
    isRigged: true,
    root,
    bodyPivot,
    neckPivot: new THREE.Group(),
    headPivot: new THREE.Group(),
    tailPivot: new THREE.Group(),
    wingL: wingL || new THREE.Group(),
    wingR: wingR || new THREE.Group(),
    neckBone,
    headBone,
    tailBone,
    legs: [new THREE.Group(), new THREE.Group()],
    hitMesh,
    mixer,
    setAnim,
    updateRig,
  };
}

export function createRiggedPigeonModel(variantIdx = 0) {
  const tpl = templateCache.pigeon;
  if (!tpl) return null;

  const clone = SkeletonUtils.clone(tpl.scene);
  clone.scale.setScalar(1.38); // 估算：放大至广场远观清晰的体态（高约 0.40m）
  clone.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry = getRecoloredPigeonGeometry(obj.geometry, variantIdx);
      obj.material = sharedBirdMat;
      obj.castShadow = true;
      obj.receiveShadow = false;
      obj.frustumCulled = false;
    }
  });

  const headBone = findBoneByName(clone, ['Head']);
  const wingL = findBoneByName(clone, ['LeftWing']);
  const wingR = findBoneByName(clone, ['RightWing']);
  const wingTipL = findBoneByName(clone, ['LeftWingTip']);
  const wingTipR = findBoneByName(clone, ['RightWingTip']);

  const mixer = new THREE.AnimationMixer(clone);
  const actions = {
    idle: findClip(tpl.animations, 'idle') ? mixer.clipAction(findClip(tpl.animations, 'idle')) : null,
    walk: findClip(tpl.animations, 'walk') ? mixer.clipAction(findClip(tpl.animations, 'walk')) : null,
    run: findClip(tpl.animations, 'run') ? mixer.clipAction(findClip(tpl.animations, 'run')) : null,
  };
  let activeKey = null;

  function setAnim(nextKey, timeScale = 1.0) {
    const key = actions[nextKey] ? nextKey : (actions.idle ? 'idle' : null);
    if (!key) return;
    const act = actions[key];
    act.timeScale = timeScale;
    if (key === activeKey) return;
    const prev = activeKey ? actions[activeKey] : null;
    act.reset().setEffectiveWeight(1).play();
    if (prev && prev !== act) {
      prev.crossFadeTo(act, 0.16, false);
    }
    activeKey = key;
  }

  setAnim('idle', 1.0);
  mixer.update(Math.random() * 0.5);

  const root = new THREE.Group();
  root.add(clone);

  return {
    isRigged: true,
    mesh: root,
    head: headBone || new THREE.Group(),
    wingL: wingL || new THREE.Group(),
    wingR: wingR || new THREE.Group(),
    wingTipL,
    wingTipR,
    mixer,
    setAnim,
  };
}
