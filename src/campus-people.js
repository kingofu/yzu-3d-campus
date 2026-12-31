// 校园人物系统（非游戏模式全量替换）：
// - 12 个 Quaternius CC0 低模校园角色（CharacterArmature 6 套 + HumanArmature 6 套），查看 assets/models/CREDITS.md；
// - 每个角色由 4–6 个 SkinnedMesh 槽位（skin/hair/top/bottom/shoes/accent）组成，共享同一骨架；
//   顶点色只保留槽位内相对明暗，运行时按实例随机赋予东亚肤色、黑/深棕发色、校园服装配色；
// - 随机配置：模板轮换、身高系数（由 life.js 传入）、配色（确定性随机种子，跨刷新稳定）、双肩包；
// - 冬季深色厚装由 life.js 的 setSeason 驱动（围巾/雨伞因低模躯干易穿模已取消）；位置/路网避让/丧尸追击仍由 life.js 驱动。
import * as THREE from 'three';
import { createCampusGltfLoader } from './gltf-loader.js';
import { clone as cloneSkinned } from '../vendor/utils/SkeletonUtils.js';

const PEOPLE_BASE = './assets/models/people';

// 估算：人物标准身高约 1.72m（统一缩放到此高度后在 life.js 再乘 0.96–1.04 身高系数）
const TARGET_HEIGHT = 1.72;
const SLOTS = ['skin', 'hair', 'top', 'bottom', 'shoes', 'accent'];

// (文件, 骨架动画组, 性别, 是否教师/教职工模板)
const TEMPLATE_DEFS = [
  { file: 'quaternius_animated_woman_casual.glb', animSet: 'woman', sex: 'f', isTeacher: false },
  { file: 'quaternius_animated_woman_formal.glb', animSet: 'woman', sex: 'f', isTeacher: true },
  { file: 'quaternius_business_man.glb', animSet: 'char', sex: 'm', isTeacher: true },
  { file: 'quaternius_casual_char.glb', animSet: 'char', sex: 'm', isTeacher: false },
  { file: 'quaternius_hoodie.glb', animSet: 'char', sex: 'm', isTeacher: false },
  { file: 'quaternius_suit.glb', animSet: 'woman', sex: 'm', isTeacher: true },
  { file: 'quaternius_man.glb', animSet: 'human', sex: 'm', isTeacher: false },
  { file: 'quaternius_man2.glb', animSet: 'human', sex: 'm', isTeacher: false },
  { file: 'quaternius_man_long_sleeves.glb', animSet: 'human', sex: 'm', isTeacher: false },
  { file: 'quaternius_woman2.glb', animSet: 'human', sex: 'f', isTeacher: false },
  { file: 'quaternius_woman_casual2.glb', animSet: 'human', sex: 'f', isTeacher: false },
];

// 东亚肤色 / 黑与深棕发色（不出现金发）
const SKIN_TONES = ['#f3d7c3', '#efcdb2', '#e9c3a4', '#e2b896', '#d9ab87', '#f6dfcf', '#e6bfa0'];
const HAIR_COLORS = ['#17120f', '#1c1512', '#221a15', '#2a2019', '#141110', '#1b1513'];

const TOP_STUDENT = {
  spring: ['#e8e3da', '#d8e2dc', '#c7d8c6', '#a8c0a0', '#f0d9cf', '#d6b8a8', '#9fb8c8', '#7c97b0', '#e9d29c', '#c9b8d9', '#e6e6e2', '#33424f', '#5b6b73', '#8a9a5b', '#b46a7a', '#40918b', '#d99a6c'],
  summer: ['#f4f4f1', '#ffffff', '#dfeaf2', '#b8d4e3', '#9ec5d8', '#f2e6c9', '#e8d2b5', '#d7e8d0', '#a8cfb5', '#f0c8c0', '#e6b8a8', '#88b0c8', '#f5e6a8', '#d0d8e0', '#566a7a', '#c7d6c9', '#e9e2d0', '#77b7b0'],
  autumn: ['#8a6f4d', '#a0522d', '#b5651d', '#6b7f4b', '#566b5a', '#7a5c48', '#c9a227', '#b8865a', '#5c4a3a', '#9b6b43', '#d9c7a7', '#3f4a3a', '#7d5a50', '#e0cba8', '#4a5d6b', '#c97b4a', '#9a4f3f'],
  winter: ['#2b3440', '#1f2a36', '#3b4a5a', '#4a5a68', '#5c4a44', '#6d5a4b', '#7b3f46', '#435b73', '#33383d', '#e8e4dc', '#d6d9dc', '#566b5a', '#8a7f6d', '#4d4a45', '#26323f', '#5a4a5a', '#8f2f2f'],
};
const TOP_TEACHER = {
  spring: ['#e8e4dc', '#d6d9dc', '#b8c4cf', '#8a9aa8', '#5c6b57', '#6d5a4b', '#435b73', '#7b3f46', '#2b3440', '#e6d8c8'],
  summer: ['#f0f0ec', '#ffffff', '#dfe7ee', '#c4d3df', '#a7bccd', '#e8dfd0', '#5c6b57', '#435b73', '#7b3f46', '#d6d9dc'],
  autumn: ['#6d5a4b', '#7b5a48', '#566b5a', '#4a5d6b', '#8a6f4d', '#9b6b43', '#5c4a44', '#33424f', '#b8a88f', '#7b3f46'],
  winter: ['#2b3440', '#1f2a36', '#3b4a5a', '#4a5a68', '#5c4a44', '#6d5a4b', '#7b3f46', '#33383d', '#566b5a', '#e8e4dc'],
};
const BOTTOMS = {
  spring: ['#2b3440', '#1f2328', '#3a4a5c', '#4a5663', '#5c6b78', '#6b6f5a', '#8a7f6d', '#b9a88f', '#2f3b33', '#3f4f63'],
  summer: ['#3a4a5c', '#4a5663', '#6b6f5a', '#8a7f6d', '#b9a88f', '#a8a08f', '#5c6b78', '#2b3440', '#d0c7b8', '#4f6d86'],
  autumn: ['#2b3440', '#2f3b33', '#3b3f4a', '#4a3f38', '#5c4a3a', '#4d4a45', '#6b6f5a', '#3f4f63', '#22262b', '#7a6a55'],
  winter: ['#1f2328', '#22262b', '#2b3440', '#2f3b33', '#33383d', '#3b3f4a', '#3a3a40', '#26323f', '#4a3f38', '#4d4a45'],
};
const SHOES = ['#f0f0ee', '#dcdcd8', '#1e2124', '#2a2d31', '#e6e1d6', '#8a8f96', '#3c4a5c', '#5a3d33', '#b8b2a8', '#4a5c4a', '#c95b4a', '#d8d2c4'];
const ACCENTS = ['#8f2f2f', '#b23a48', '#2f5d8a', '#3a6b5a', '#c9a23b', '#d9d4c8', '#1c1c1c', '#6b4b7a', '#33506b', '#8a4b3a'];
const BACKPACKS = ['#1f2933', '#2f3e4e', '#3d5a80', '#5b4b4a', '#4f6d5a', '#8a7f6d', '#b36a5e', '#c9a66b', '#e6e1d6', '#5b4b8a', '#38424b', '#26736b'];

const peopleInvisibleMat = new THREE.MeshBasicMaterial({ visible: false });
const peopleArmorMat = new THREE.MeshStandardMaterial({ color: '#4c262b', roughness: 0.55, metalness: 0.45 });
const peopleSacMat = new THREE.MeshStandardMaterial({
  color: '#9ce635', emissive: '#64c81e', emissiveIntensity: 0.85, roughness: 0.35,
});

// 共享配件几何（每实例只新建材质，几何不重复分配）
const backpackGeo = new THREE.BoxGeometry(0.23, 0.24, 0.10);
const backpackFlapGeo = new THREE.BoxGeometry(0.215, 0.065, 0.105);
const backpackPocketGeo = new THREE.BoxGeometry(0.15, 0.10, 0.04);

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickFrom(list, rng) {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

function pickDifferent(list, avoid, rng) {
  let c = pickFrom(list, rng);
  for (let i = 0; i < 5 && c === avoid; i += 1) c = pickFrom(list, rng);
  return c;
}

function normalizeSeason(seasonKey) {
  return (seasonKey === 'spring' || seasonKey === 'summer' || seasonKey === 'autumn' || seasonKey === 'winter') ? seasonKey : 'summer';
}

// 统一环境状态：降雪天气的着装与围巾按冬季处理，其余按实际季节
export function wearSeasonFor(seasonKey, weatherKey = 'clear') {
  return weatherKey === 'snow' ? 'winter' : normalizeSeason(seasonKey);
}

// 确定性人物外观：同一 seed/模板/季节 → 稳定结果；换季节只改变服装配色，不改变肤色发色与是否带背包
export function buildPeopleLook(template, seed, seasonKey = 'summer') {
  const season = normalizeSeason(seasonKey);
  const rngA = makeRng((seed ^ 0x9e3779b9) >>> 0);
  const skin = pickFrom(SKIN_TONES, rngA);
  const hair = pickFrom(HAIR_COLORS, rngA);
  const hasBackpack = rngA() < (template.isTeacher ? 0.18 : 0.56);
  const rngB = makeRng((seed ^ hashStr(season)) >>> 0);
  const rngC = makeRng((seed ^ 0x85ebca6b) >>> 0);
  const topList = template.isTeacher ? TOP_TEACHER[season] : TOP_STUDENT[season];
  const top = pickFrom(topList, rngB);
  const bottom = pickDifferent(BOTTOMS[season], top, rngB);
  const shoes = pickFrom(SHOES, rngB);
  const accent = pickFrom(template.isTeacher ? [ACCENTS[2], ACCENTS[3], ACCENTS[8], ACCENTS[4], ACCENTS[0], ACCENTS[5]] : ACCENTS, rngB);
  const backpackColor = pickFrom(BACKPACKS, rngC);
  return {
    palette: { skin, hair, top, bottom, shoes, accent },
    hasBackpack, backpackColor,
    season,
  };
}

function slotFromMesh(o) {
  if (o.userData?.slot) return o.userData.slot;
  const fromName = (o.name || '').replace(/^Slot_/i, '');
  if (SLOTS.includes(fromName)) return fromName;
  const fromMat = (o.material?.name || '').replace(/^People_/i, '');
  if (SLOTS.includes(fromMat)) return fromMat;
  return 'top';
}

let templatePromise = null;

// 加载 3 套共用动画库与 11 个角色模板（模块级缓存，多校区切换复用）
// 注意：animated_woman_casual / animated_woman_formal / suit 的骨骼绑定姿势（rest rotation）与其余 CharacterArmature 男性组不同，
// 必须使用各自的 woman 动画库，否则 Idle/Walk 会把双臂反扭到背后（正面看像缺胳膊）。
export function loadPeopleTemplates() {
  if (!templatePromise) {
    templatePromise = (async () => {
      const loader = createCampusGltfLoader();
      const [charAnimGltf, humanAnimGltf, womanAnimGltf, ...charGltfs] = await Promise.all([
        loader.loadAsync(`${PEOPLE_BASE}/quaternius_people_anims.glb`),
        loader.loadAsync(`${PEOPLE_BASE}/quaternius_human_anims.glb`),
        loader.loadAsync(`${PEOPLE_BASE}/quaternius_woman_anims.glb`),
        ...TEMPLATE_DEFS.map((def) => loader.loadAsync(`${PEOPLE_BASE}/${def.file}`)),
      ]);
      const findClip = (gltf, name, idx) => gltf.animations.find((clip) => clip.name === name) || gltf.animations[idx];
      const charClips = { idle: findClip(charAnimGltf, 'Idle', 0), walk: findClip(charAnimGltf, 'Walk', 1) };
      const womanClips = { idle: findClip(womanAnimGltf, 'Idle', 0), walk: findClip(womanAnimGltf, 'Walk', 1) };
      const humanClips = { idle: findClip(humanAnimGltf, 'Idle', 0), walk: findClip(humanAnimGltf, 'Walk', 1), sit: findClip(humanAnimGltf, 'Sitting', 2) };
      if (!charClips.idle || !charClips.walk || !womanClips.idle || !womanClips.walk || !humanClips.idle || !humanClips.walk || !humanClips.sit) {
        throw new Error('Quaternius 人物动画库缺少 Idle/Walk/Sitting');
      }
      const templates = charGltfs.map((gltf, idx) => {
        const def = TEMPLATE_DEFS[idx];
        const scene = gltf.scene;
        scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(scene);
        const h = box.getSize(new THREE.Vector3()).y;
        scene.traverse((o) => {
          if (!o.isSkinnedMesh) return;
          // 模板几何体跨校区/多实例共享：标记 shared，切校区 disposeObject3D 不释放，避免下次切回重新上传 GPU
          if (o.geometry) o.geometry.userData.shared = true;
        });
        return {
          key: def.file.replace(/\.glb$/, ''),
          ...def,
          scene,
          normScale: h > 0.5 ? TARGET_HEIGHT / h : 1.0,
        };
      });
      return { templates, animSets: { char: charClips, woman: womanClips, human: humanClips } };
    })().catch((err) => {
      templatePromise = null;
      throw err;
    });
  }
  return templatePromise;
}

// 模块加载后立即并行预取人物模板与动画库（与首屏加载重叠；失败静默，稍后由 life.js 重试并回退程序化路人）
if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    loadPeopleTemplates().catch(() => {});
  }, 0);
}

// 按是否需要教师/教职工形象选择模板池，并用与下标互质的步长轮换，保证同屏模板分布均衡
export function pickPeopleTemplateIndex(templates, index, { teacher = false } = {}) {
  if (!Array.isArray(templates) || templates.length === 0) return 0;
  let pool = templates.map((t, i) => (t.isTeacher === Boolean(teacher) ? i : -1)).filter((i) => i >= 0);
  if (pool.length === 0) pool = templates.map((_, i) => i);
  const stride = pool.length % 2 === 0 ? 5 : 3;
  return pool[(index * stride + 1) % pool.length];
}

function setSlotPalette(model, palette) {
  for (const slot of SLOTS) {
    const mat = model.slotMats[slot];
    if (!mat) continue;
    const base = model.slotBase[slot];
    base.set(palette[slot] || '#888888');
    mat.color.copy(base);
  }
}

function applyTint(model, hex) {
  const tint = new THREE.Color(hex || '#ffffff');
  for (const slot of SLOTS) {
    const mat = model.slotMats[slot];
    if (!mat) continue;
    mat.color.copy(model.slotBase[slot]).multiply(tint);
  }
}

function syncAccessories(model, look) {
  model.peopleLook = look;
  if (model.backpack) {
    model.backpack.visible = look.hasBackpack;
    model.backpackMat.color.set(look.backpackColor);
  }
}

// 构建一个可随机配色的低模人物；返回字段与 life.js 程序化路人模型保持兼容（受击改色/丧尸变体/命中盒/画质阴影）
export function createPeoplePedModel(template, scaleH, clips, phase = 0, seed = 1, opts = {}) {
  const root = new THREE.Group();
  root.name = `低模人物_${template.key}`;
  const body = new THREE.Group();
  const baseScale = scaleH * template.normScale;
  body.scale.setScalar(baseScale);
  root.add(body);

  const seasonKey = normalizeSeason(opts.seasonKey);
  const weatherKey = opts.weatherKey || 'clear';
  const look = buildPeopleLook(template, seed, wearSeasonFor(seasonKey, weatherKey));

  const cloneScene = cloneSkinned(template.scene);
  // 每个实例按槽位独立材质以支持随机配色/受击/丧尸整体染色；同类材质共享同一着色器程序
  const slotMats = {};
  const slotBase = {};
  const skinnedMeshes = [];
  cloneScene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const slot = slotFromMesh(o);
    if (!slotMats[slot]) {
      slotMats[slot] = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: slot === 'shoes' ? 0.62 : 0.84,
        metalness: slot === 'shoes' ? 0.04 : 0.0,
        vertexColors: true,
        side: THREE.FrontSide,
      });
      slotBase[slot] = new THREE.Color('#ffffff');
    }
    o.material = slotMats[slot];
    o.castShadow = true;
    o.receiveShadow = false;
    o.frustumCulled = false;
    skinnedMeshes.push(o);
  });
  body.add(cloneScene);
  // 以“米”为单位的配件/命中盒容器：抵消 body 的模板归一化缩放（12 套模板原始单位不同，Char≈0.94 / Human≈0.36）
  const metric = new THREE.Group();
  metric.scale.setScalar(1 / baseScale);
  body.add(metric);

  // 以骨盆以上骨架实测定位配件（Char 与 Human 两套骨架的颈/胸高度不同），并挂到 Torso/Chest 骨骼上随动画与坐姿一起移动
  root.updateMatrixWorld(true);
  const rigBones = {};
  cloneScene.traverse((o) => { if (o.isBone) rigBones[o.name] = o; });
  const torsoBone = rigBones.Chest || rigBones.Torso || rigBones.Abdomen || rigBones.Hips || null;
  const neckBone = rigBones.Neck || rigBones.Head || torsoBone;
  const neckW = new THREE.Vector3(0, 1.40 * scaleH, 0.05 * scaleH);
  const torsoW = new THREE.Vector3(0, 1.15 * scaleH, 0.04 * scaleH);
  if (neckBone) neckBone.getWorldPosition(neckW);
  if (torsoBone) torsoBone.getWorldPosition(torsoW);

  // 骨骼动画：Idle（驻足）/ Walk（行走），按生活逻辑给定状态交叉淡入
  const mixer = new THREE.AnimationMixer(cloneScene);
  const idleAction = mixer.clipAction(clips.idle);
  const walkAction = mixer.clipAction(clips.walk);
  idleAction.setLoop(THREE.LoopRepeat, Infinity);
  walkAction.setLoop(THREE.LoopRepeat, Infinity);
  idleAction.reset().setEffectiveWeight(1).play();
  idleAction.time = (phase % 1) * idleAction.getClip().duration;
  walkAction.reset().setEffectiveWeight(0);
  walkAction.time = (phase % 1) * walkAction.getClip().duration;

  // 既有 life.js 步行/丧尸逻辑会写这些四肢节点的 rotation；低模人物由骨骼动画驱动，这里仅提供空占位节点
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  leftLeg.position.set(-0.095, 0.78, 0);
  rightLeg.position.set(0.095, 0.78, 0);
  leftArm.position.set(-0.24, 1.3, 0);
  rightArm.position.set(0.24, 1.3, 0);
  metric.add(leftLeg, rightLeg, leftArm, rightArm);

  // 随机配置：双肩包（学生约 56%，教师约 18%）
  // 双肩包挂在上背（贴合胸背表面，随躯干动画移动）
  const backpackMat = new THREE.MeshStandardMaterial({ color: look.backpackColor, roughness: 0.82, metalness: 0.02 });
  const backpack = new THREE.Group();
  {
    backpack.position.set(torsoW.x, neckW.y - 0.245 * scaleH, torsoW.z - 0.150 * scaleH);
    backpack.rotation.x = -0.12;
    backpack.scale.setScalar(scaleH);
    const main = new THREE.Mesh(backpackGeo, backpackMat); main.position.set(0, 0, 0);
    const flap = new THREE.Mesh(backpackFlapGeo, backpackMat); flap.position.set(0, 0.088, -0.006);
    const pocket = new THREE.Mesh(backpackPocketGeo, backpackMat); pocket.position.set(0, -0.058, -0.058);
    backpack.add(main, flap, pocket);
    backpack.visible = look.hasBackpack;
    backpack.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
    metric.add(backpack);
    root.updateMatrixWorld(true);
    if (torsoBone) torsoBone.attach(backpack);
  }
  // 末日模式丧尸红眼（平时隐藏；沿用既有配色切换逻辑）
  const zEyeMat = new THREE.MeshBasicMaterial({ color: '#ff3428' });
  const zombieEyes = [];
  for (const ex of [-0.043, 0.043]) {
    const ze = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), zEyeMat);
    ze.position.set(ex, 1.56, 0.108);
    ze.visible = false;
    metric.add(ze);
    zombieEyes.push(ze);
  }

  // 重装巨汉肩甲 / 毒爆体囊泡（平时隐藏，沿用原变体尺寸与位置估算）
  const bruteArmor = new THREE.Group();
  for (const sx of [-0.27, 0.27]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.24), peopleArmorMat);
    pad.position.set(sx, 1.34, 0);
    pad.rotation.z = sx < 0 ? 0.18 : -0.18;
    bruteArmor.add(pad);
  }
  bruteArmor.visible = false;
  metric.add(bruteArmor);

  const bomberSacs = new THREE.Group();
  for (const [bx, by, bz, r] of [[-0.12, 1.15, 0.12, 0.11], [0.13, 1.02, 0.1, 0.1], [0, 1.12, -0.14, 0.14]]) {
    const sac = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), peopleSacMat);
    sac.position.set(bx, by, bz);
    bomberSacs.add(sac);
  }
  bomberSacs.visible = false;
  metric.add(bomberSacs);

  // FPS 射击部位判定体与隐藏拾取盒（visible/材质不可见，不增加 draw call；Raycaster 仍可命中）
  const zombieBodyHit = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 1.25, 8), peopleInvisibleMat);
  zombieBodyHit.position.y = 0.72;
  zombieBodyHit.visible = false;
  const zombieHeadHit = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), peopleInvisibleMat);
  zombieHeadHit.position.y = 1.52;
  zombieHeadHit.visible = false;
  metric.add(zombieBodyHit, zombieHeadHit);

  const hitMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 2.0, 8), peopleInvisibleMat);
  hitMesh.position.y = 1.0;
  hitMesh.visible = false;
  root.add(hitMesh);

  const model = {
    root,
    body,
    isRider: false,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    hitMesh,
    // 兼容既有 life.js 的改色接口：skinMat.color.set(hex) 视为整体染色（#ffffff 恢复随机配色），shirtMat 仅占位
    skinMat: { color: { set: (hex) => applyTint(model, hex) } },
    shirtMat: { color: { set: () => {} } },
    zEyeMat,
    origSkin: '#ffffff',
    origShirt: '#ffffff',
    origScale: baseScale,
    zombieEyes,
    bruteArmor,
    bomberSacs,
    zombieBodyHit,
    zombieHeadHit,
    skinnedMeshes,
    isGlbPed: true,
    glbMixer: mixer,
    glbActions: { idle: idleAction, walk: walkAction },
    glbCurrent: idleAction,
    glbMode: 'idle',
    peopleTemplate: template,
    peopleSeed: seed >>> 0,
    peopleWeather: weatherKey,
    peopleSeason: seasonKey,
    slotMats,
    slotBase,
    backpack,
    backpackMat,
  };
  setSlotPalette(model, look.palette);
  syncAccessories(model, look);
  return model;
}

// ---------- 骑行骑手（电瓶车 NPC/玩家共用的低模 GLB 坐姿人物） ----------
// 坐姿取自 HumanArmature 的 Sitting 动画（第 1 秒稳定帧），再按各车型座垫/车把/踏板位置：
// 髋关节对齐座垫中心 → 上身前倾 → 两骨 IK 握把 → 两骨 IK 踩踏板（脚掌恢复水平）；模型挂到 riderGroup（rotation.y = π 面向车头）。
export const RIDER_POSE = {
  hipAboveSeat: 0.09, // 估算：髋关节中心高于座垫顶面的距离（1.72m 人物坐姿）
  gripX: 0.255,       // 估算：车把握把横向半宽（与 scooters.js 车把一致）
  gripY: 1.02,        // 估算：握把高度（与 scooters.js 车把 y=0.24+0.78 一致）
  gripZ: -0.40,       // 估算：握把前后位置（steerPivot z=-0.46 + 车把 z=0.06）
  torsoLean: 0.74,    // 估算：上身前倾角（弧度，约 42°；绕 Abdomen 从髋部整体前倾，使肩到握把距离落入臂长 0.54–0.56m 内并留出屈肘余量）
  gripBack: 0.035,    // 估算：掌心包住握把，腕掌骨（Palm）落在握把中心后方 3.5cm
  footX: 0.115,       // 估算：默认脚踝横向位置（车体坐标，小龟王踏板半宽内）
  footY: 0.305,       // 估算：默认脚踝高度（踏板面 0.285 + 脚踝距脚底约 0.02）
  footZ: 0.05,        // 估算：默认脚踝前后位置（踏板中部）
};

function findBone(bones, names) {
  for (const n of names) if (bones[n]) return bones[n];
  return null;
}

// 将骨骼按其子骨骼当前世界方向转向目标世界点（不改长度，仅旋转）
function aimBoneToward(bone, child, target) {
  const bp = bone.getWorldPosition(new THREE.Vector3());
  const cp = child.getWorldPosition(new THREE.Vector3());
  const cur = cp.sub(bp).normalize();
  const want = target.clone().sub(bp).normalize();
  const parentQ = new THREE.Quaternion();
  bone.parent.getWorldQuaternion(parentQ);
  const worldQ = new THREE.Quaternion();
  bone.getWorldQuaternion(worldQ);
  const delta = new THREE.Quaternion().setFromUnitVectors(cur, want);
  const newWorld = delta.multiply(worldQ);
  bone.quaternion.copy(parentQ.invert().multiply(newWorld));
  bone.updateMatrixWorld(true);
}

// 绕 root 坐标系 X 轴旋转骨骼（正角度 = 上身向前 +Z 前倾 / 负角度 = 后仰）
function rotateBoneWorldX(bone, angle) {
  const parentQ = new THREE.Quaternion();
  bone.parent.getWorldQuaternion(parentQ);
  const worldQ = new THREE.Quaternion();
  bone.getWorldQuaternion(worldQ);
  const delta = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), angle);
  const newWorld = delta.multiply(worldQ);
  bone.quaternion.copy(parentQ.invert().multiply(newWorld));
  bone.updateMatrixWorld(true);
}

// 两骨 IK：肩-肘-手，目标点超出臂展时沿肩→目标方向自然伸直
function solveRiderArm(upper, lower, hand, target, side) {
  const S = upper.getWorldPosition(new THREE.Vector3());
  const E = lower.getWorldPosition(new THREE.Vector3());
  const H = hand.getWorldPosition(new THREE.Vector3());
  const L1 = S.distanceTo(E);
  const L2 = E.distanceTo(H);
  const rawDist = S.distanceTo(target);
  const d = Math.max(1e-4, Math.min(L1 + L2 - 0.002, rawDist));
  const dir = target.clone().sub(S).normalize();
  // 肘部向外、向下、略向后突出，避免手臂笔直僵硬
  const pole = new THREE.Vector3(side * 0.78, -0.52, -0.16);
  pole.addScaledVector(dir, -pole.dot(dir));
  if (pole.lengthSq() < 1e-6) pole.set(side * 0.5, -0.5, 0);
  pole.normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const elbowTarget = S.clone().addScaledVector(dir, a).addScaledVector(pole, h);
  aimBoneToward(upper, lower, elbowTarget);
  aimBoneToward(lower, hand, target);
}

// 两骨 IK：髋-膝-踝，膝盖朝前上方自然弯曲（不顶进车体/座垫）
function solveRiderLeg(upper, lower, foot, target, side) {
  const S = upper.getWorldPosition(new THREE.Vector3());
  const E = lower.getWorldPosition(new THREE.Vector3());
  const H = foot.getWorldPosition(new THREE.Vector3());
  const L1 = S.distanceTo(E);
  const L2 = E.distanceTo(H);
  const rawDist = S.distanceTo(target);
  const d = Math.max(1e-4, Math.min(L1 + L2 - 0.002, rawDist));
  const dir = target.clone().sub(S).normalize();
  const pole = new THREE.Vector3(side * 0.2, 0.5, 1.0);
  pole.addScaledVector(dir, -pole.dot(dir));
  if (pole.lengthSq() < 1e-6) pole.set(side * 0.2, 0.6, 0.8);
  pole.normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const kneeTarget = S.clone().addScaledVector(dir, a).addScaledVector(pole, h);
  aimBoneToward(upper, lower, kneeTarget);
  aimBoneToward(lower, foot, target);
}

// 构建一名骑手：使用 HumanArmature 模板 + Sitting 坐姿；在 root 本地（未旋转）解算髋/手/脚姿态，
// 计算 root 挂载位置使髋关节落在座垫中心（riderFit.rootPos），由 attachRiderToScooter 挂到电瓶车 riderGroup。
export function createPeopleRiderModel(template, clips, seed = 1, opts = {}) {
  if (!clips?.sit) throw new Error('人物动画库缺少 Sitting 坐姿');
  const model = createPeoplePedModel(template, opts.scaleH ?? 1.0, clips, 0, seed, {
    seasonKey: opts.seasonKey,
    weatherKey: opts.weatherKey,
  });
  model.isRider = true;
  model.glbMixer.stopAllAction();
  const sit = model.glbMixer.clipAction(clips.sit);
  sit.reset().play();
  model.glbMixer.setTime(1.0);
  model.glbMode = 'sit';
  model.root.updateMatrixWorld(true);

  const bones = {};
  const nodes = {};
  model.root.traverse((o) => { nodes[o.name] = o; if (o.isBone) bones[o.name] = o; });
  const hips = findBone(bones, ['Hips']);
  // HumanArmature：Body → Hips → Abdomen → Torso；UpperLeg 直接挂在 Body 下，所以绕 Abdomen 前倾只动上身、骨盆保持坐姿
  const spine = findBone(bones, ['Abdomen', 'Spine', 'Torso']);
  const neck = findBone(bones, ['Neck']);
  const head = findBone(bones, ['Head']);
  const armDefs = [
    { side: 1, upper: findBone(bones, ['UpperArm.L', 'UpperArmL']), lower: findBone(bones, ['LowerArm.L', 'LowerArmL']), hand: findBone(bones, ['Palm.L', 'PalmL', 'Wrist.L', 'WristL']) },
    { side: -1, upper: findBone(bones, ['UpperArm.R', 'UpperArmR']), lower: findBone(bones, ['LowerArm.R', 'LowerArmR']), hand: findBone(bones, ['Palm.R', 'PalmR', 'Wrist.R', 'WristR']) },
  ];
  // 腿链：UpperLeg → LowerLeg → LowerLeg_end（小腿末端=脚踝）；Foot 是独立控制器骨骼（挂在根 Bone 下），IK 后需手动移到脚踝目标
  const legDefs = [
    { side: 1, upper: findBone(bones, ['UpperLeg.L', 'UpperLegL']), lower: findBone(bones, ['LowerLeg.L', 'LowerLegL']), end: nodes['LowerLegL_end'] || nodes['LowerLeg.L_end'], foot: findBone(bones, ['Foot.L', 'FootL']) },
    { side: -1, upper: findBone(bones, ['UpperLeg.R', 'UpperLegR']), lower: findBone(bones, ['LowerLeg.R', 'LowerLegR']), end: nodes['LowerLegR_end'] || nodes['LowerLeg.R_end'], foot: findBone(bones, ['Foot.R', 'FootR']) },
  ];
  if (!hips || !spine) throw new Error('骑手骨架缺少 Hips/Abdomen');

  // 记录坐姿初始：髋在 root 本地的位置；脚踝初始朝向（IK 后用来把脚掌恢复水平朝前）
  const hipsLocal = model.root.worldToLocal(hips.getWorldPosition(new THREE.Vector3()));
  const footRestQ = legDefs.map((leg) => (leg.foot ? leg.foot.getWorldQuaternion(new THREE.Quaternion()) : null));

  const seatTop = opts.seatTop ?? 0.695;
  const seatZ = opts.seatZ ?? 0.34;
  const hipWorld = new THREE.Vector3(0, seatTop + (opts.hipAboveSeat ?? RIDER_POSE.hipAboveSeat), seatZ);
  // root 挂载位姿（rotation.y = π）：世界坐标 = rootPos + (-lx, ly, -lz)
  const rootPos = new THREE.Vector3(
    hipWorld.x + hipsLocal.x,
    hipWorld.y - hipsLocal.y,
    hipWorld.z + hipsLocal.z,
  );
  const toLocal = (x, y, z) => new THREE.Vector3(-(x - rootPos.x), y - rootPos.y, -(z - rootPos.z));

  // 上身前倾（绕 Abdomen 从髋部整体向前 +Z 旋转，使肩靠近车把），颈/头反向微仰保持平视
  const lean = opts.torsoLean ?? RIDER_POSE.torsoLean;
  if (lean) {
    rotateBoneWorldX(spine, lean);
    const lift = opts.headLift ?? lean * 0.78;
    if (neck) rotateBoneWorldX(neck, -lift * 0.65);
    if (head) rotateBoneWorldX(head, -lift * 0.35);
  }

  // 双手握住车把握把（车体坐标 x：左手 -gripX / 右手 +gripX；经 rotation.y=π 后与人物左右一致）
  const gripX = opts.gripX ?? RIDER_POSE.gripX;
  const gripY = opts.gripY ?? RIDER_POSE.gripY;
  const gripZ = opts.gripZ ?? RIDER_POSE.gripZ;
  const gripBack = opts.gripBack ?? RIDER_POSE.gripBack;
  const armReach = [];
  for (const arm of armDefs) {
    if (!arm.upper || !arm.lower || !arm.hand) { armReach.push(null); continue; }
    const target = toLocal(arm.side > 0 ? -gripX : gripX, gripY, gripZ + gripBack);
    const S = arm.upper.getWorldPosition(new THREE.Vector3());
    const E = arm.lower.getWorldPosition(new THREE.Vector3());
    const H = arm.hand.getWorldPosition(new THREE.Vector3());
    armReach.push({ raw: +S.distanceTo(target).toFixed(3), max: +(S.distanceTo(E) + E.distanceTo(H)).toFixed(3) });
    solveRiderArm(arm.upper, arm.lower, arm.hand, target, arm.side);
  }
  model.root.updateMatrixWorld(true);

  // 双腿：小腿末端（脚踝）落到各车型踏板（车体坐标 x：左脚 -footX / 右脚 +footX）
  const footX = opts.footX ?? RIDER_POSE.footX;
  const footY = opts.footY ?? RIDER_POSE.footY;
  const footZ = opts.footZ ?? RIDER_POSE.footZ;
  legDefs.forEach((leg) => {
    if (!leg.upper || !leg.lower || !leg.end) return;
    leg.target = toLocal(leg.side > 0 ? -footX : footX, footY, footZ);
    solveRiderLeg(leg.upper, leg.lower, leg.end, leg.target, leg.side);
  });
  model.root.updateMatrixWorld(true);
  // 独立脚骨移到脚踝目标并恢复坐姿初始朝向（水平朝前），不随小腿 IK 角度下垂
  legDefs.forEach((leg, i) => {
    if (!leg.foot || !footRestQ[i]) return;
    if (leg.target) {
      leg.foot.position.copy(leg.foot.parent.worldToLocal(leg.target.clone()));
      leg.foot.updateMatrixWorld(true);
    }
    const parentQ = new THREE.Quaternion();
    leg.foot.parent.getWorldQuaternion(parentQ);
    leg.foot.quaternion.copy(parentQ.invert().multiply(footRestQ[i]));
    leg.foot.updateMatrixWorld(true);
  });

  model.riderFit = { rootPos, seatTop, seatZ, hipWorld, gripY, gripZ, armReach };
  return model;
}

// 把骑手模型挂到电瓶车（scooters.js 的 riderGroup 位于 bodyGroup 原点，前向 -Z）
export function attachRiderToScooter(rider, scooterModel) {
  if (!rider || !scooterModel?.riderGroup) return;
  const pos = rider.riderFit?.rootPos || new THREE.Vector3(0, 0.40, 0.13);
  rider.root.position.copy(pos);
  rider.root.rotation.y = Math.PI;
  scooterModel.riderGroup.add(rider.root);
  scooterModel.riderGroup.visible = true;
}

// 季节联动：同一种子只换当季服装配色；肤色、发色与是否带双肩包保持稳定
export function applyPeopleSeason(model, seasonKey, weatherKey = null) {
  if (!model?.peopleTemplate) return;
  const wk = weatherKey ?? model.peopleWeather ?? 'clear';
  model.peopleSeason = normalizeSeason(seasonKey);
  model.peopleWeather = wk;
  const look = buildPeopleLook(model.peopleTemplate, model.peopleSeed, wearSeasonFor(model.peopleSeason, wk));
  setSlotPalette(model, look.palette);
  syncAccessories(model, look);
}

// 天气联动：统一环境状态下降雪按冬季着装（保留接口；围巾与雨伞已因低模穿模风险取消）
export function setPeopleUmbrella(model, weatherKey) {
  if (!model?.peopleTemplate) return;
  applyPeopleSeason(model, model.peopleSeason || 'summer', weatherKey);
}

// 切换/驱动低模人物动作（'idle' | 'walk'），走路播放速率随实际位移速度缩放（避免滑步）
export function setPeoplePedMode(model, mode, timeScale = 1) {
  const want = model.glbActions[mode];
  if (!want) return;
  if (model.glbMode !== mode) {
    const prev = model.glbCurrent;
    want.reset().setEffectiveWeight(1).play();
    if (prev && prev !== want) prev.crossFadeTo(want, 0.16, false);
    model.glbCurrent = want;
    model.glbMode = mode;
  }
  want.setEffectiveTimeScale(mode === 'walk' ? Math.max(0.65, Math.min(2.3, timeScale)) : 1);
}
