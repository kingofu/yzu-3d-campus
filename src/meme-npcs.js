// 梗人物固定 NPC 适配层（咕咕嘎嘎 / 奶龙 / 奶蛙 / 男大 / 大肥鱼 / 豆姐）：
// - 妙脆角猫、刀盾狗已于 2027-01-01 退役（不再加载，代码与模型移出发布目录，备份见 _diag/meme3d/removed_backup/）；
// - 6 个现役角色均为 Blender 骨骼绑定 GLB（13.9k–50k 三角面，骨架 ≤18 根骨骼，含 Idle + Walk 动画片段，
//   Meshopt 压缩 + 512–2048px WebP 贴图），模型文件在 assets/models/meme/；
// - 模型已在 Blender 内归一化：正面朝 +Z、脚底站在 y=0，因此 yaw 统一为 0；
// - loadMemeTemplates() 一次性加载并归一化：按声明身高缩放、脚底落到 y=0、水平居中，并提取动画片段；
// - createMemePedModel() 使用 SkeletonUtils.clone 克隆骨骼实例，由 AnimationMixer 驱动 Idle / Walk，
//   并补齐 life.js 固定 NPC / 步行行人 / 午夜丧尸 / 灾难演练所需的全部接口
//   （hitMesh、zombieBodyHit/HeadHit、zombieEyes、skinMat/shirtMat 染色、四肢占位、bruteArmor/bomberSacs、shadowMeshes）；
// - updateMeme(t, moving)：已绑定骨骼的模型由 glbMixer 播放骨骼动画（此函数为空操作），
//   仅在模型缺失动画时回退为整体待机浮动 / 移动弹跳。
import * as THREE from 'three';
import { createCampusGltfLoader } from './gltf-loader.js';
import { clone as cloneSkinned } from '../vendor/utils/SkeletonUtils.js';

const MEME_BASE = './assets/models/meme';

// 估算：身高与预览页一致（m）；已按 +Z 朝向制作，yaw 统一为 0
export const MEME_NPC_DEFS = {
  gugugaga: { id: 'gugugaga', file: 'gugugaga.glb', height: 1.44, yaw: 0 },
  nailong: { id: 'nailong', file: 'nailong.glb', height: 1.39, yaw: 0 },
  naiwa: { id: 'naiwa', file: 'naiwa.glb', height: 1.46, yaw: 0 },
  nanda: { id: 'nanda', file: 'nanda.glb', height: 1.72, yaw: 0 },
  dafeiyu: { id: 'dafeiyu', file: 'dafeiyu.glb', height: 1.34, yaw: 0 },
  doujie: { id: 'doujie', file: 'doujie.glb', height: 1.64, yaw: 0 },
};

export const MEME_IDS = Object.keys(MEME_NPC_DEFS);

// 从已加载的模板子集中确定性地均衡选取角色（与长度互质的步长，保证同屏分布均匀）
export function pickMemeTemplateId(templates, index) {
  const keys = templates ? Object.keys(templates) : [];
  if (keys.length === 0) return null;
  const n = keys.length;
  let stride = 1;
  for (const s of [2, 3, 5, 1]) {
    if (s === 1 || n % s !== 0) { stride = s; break; }
  }
  const i = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0;
  return keys[(i * stride + 1) % n];
}

const memeInvisibleMat = new THREE.MeshBasicMaterial({ visible: false });

function normalizeTemplate(gltf, def) {
  const model = gltf.scene;
  let hasSkinned = false;
  model.traverse((o) => {
    if (o.isMesh) {
      if (o.geometry) o.geometry.userData.shared = true;
      if (o.isSkinnedMesh) hasSkinned = true;
      o.castShadow = true;
      o.receiveShadow = false;
      o.frustumCulled = false;
    }
  });
  const anims = gltf.animations || [];
  const findClip = (name, idx) =>
    anims.find((c) => c.name === name) ||
    anims.find((c) => c.name.toLowerCase().includes(name.toLowerCase())) ||
    anims[idx] || null;
  const clips = { idle: findClip('Idle', 0), walk: findClip('Walk', 1) };
  const isRigged = hasSkinned && Boolean(clips.idle && clips.walk);

  const holder = new THREE.Group();
  holder.add(model);
  holder.rotation.y = def.yaw;
  holder.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(holder);
  const size = box.getSize(new THREE.Vector3());
  // 已在 Blender 归一化的绑定模型容差收紧到 1cm，避免额外非单位缩放扰动骨架 rest pose
  const scaleTol = isRigged ? 0.01 : 0.02;
  if (Math.abs(size.y - def.height) > scaleTol) {
    const scale = def.height / Math.max(size.y, 1e-4);
    holder.scale.setScalar(scale);
    holder.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(holder);
  }
  const c = box.getCenter(new THREE.Vector3());
  const posTol = isRigged ? 0.01 : 0.002;
  const dx = -c.x;
  const dy = -box.min.y;
  const dz = -c.z;
  if (Math.abs(dx) > posTol || Math.abs(dy) > posTol || Math.abs(dz) > posTol) {
    holder.position.set(dx, dy, dz);
  }

  const norm = new THREE.Group();
  norm.name = `梗人物模板_${def.id}`;
  norm.add(holder);
  norm.updateMatrixWorld(true);
  const bbox = new THREE.Box3().setFromObject(norm);
  const bsize = bbox.getSize(new THREE.Vector3());
  return {
    id: def.id,
    height: def.height,
    model: norm,
    width: Math.max(bsize.x, 0.4),
    depth: Math.max(bsize.z, 0.4),
    clips,
    isRigged,
  };
}

let templatesPromise = null;

// 加载全部梗人物模板（单文件失败不阻断其它角色；整体失败时调用方回退低模/程序化人物）
// 模块级缓存：首页预热与多校区切换复用，避免重复下载/解析 GLB
export function loadMemeTemplates() {
  if (!templatesPromise) {
    templatesPromise = (async () => {
      const loader = createCampusGltfLoader();
      const ids = Object.keys(MEME_NPC_DEFS);
      const out = {};
      await Promise.all(ids.map(async (id) => {
        const def = MEME_NPC_DEFS[id];
        try {
          const gltf = await loader.loadAsync(`${MEME_BASE}/${def.file}`);
          out[id] = normalizeTemplate(gltf, def);
        } catch (err) {
          console.warn(`[meme-npcs] 梗人物模型加载失败：${id}`, err);
        }
      }));
      if (Object.keys(out).length === 0) {
        templatesPromise = null;
        return null;
      }
      return out;
    })();
  }
  return templatesPromise;
}

// 创建一个梗人物固定 NPC 模型实例（接口对齐 campus-people.js 的 createPeoplePedModel）
export function createMemePedModel(tpl, opts = {}) {
  const scaleH = Number.isFinite(opts.scaleH) ? opts.scaleH : 1.0;
  const phase = Number.isFinite(opts.phase) ? opts.phase : 0;

  const root = new THREE.Group();
  root.name = `梗人物_${tpl.id}`;
  const body = new THREE.Group();
  body.scale.setScalar(scaleH);
  root.add(body);

  const holder = tpl.isRigged ? cloneSkinned(tpl.model) : tpl.model.clone(true);
  const meshes = [];
  const mats = [];
  const skinnedMeshes = [];
  holder.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    o.castShadow = true;
    o.receiveShadow = false;
    o.frustumCulled = false;
    meshes.push(o);
    mats.push(o.material);
    if (o.isSkinnedMesh) skinnedMeshes.push(o);
  });
  body.add(holder);

  const h = tpl.height;
  const hRoot = tpl.height * scaleH;
  const w = Math.max(tpl.width, tpl.depth, 0.5);

  // 拾取盒（与低模人物一致：不可见材质，不产生 draw call，Raycaster 仍可命中）
  // 位于 root 空间，随 scaleH 缩放；body 子节点仍使用未缩放的 tpl.height 局部空间
  const hitR = Math.max(0.45, w * 0.62) * scaleH;
  const hitH = hRoot + 0.4;
  const hitMesh = new THREE.Mesh(new THREE.CylinderGeometry(hitR, hitR, hitH, 8), memeInvisibleMat);
  hitMesh.position.y = hitH / 2 - 0.05;
  hitMesh.visible = false;
  root.add(hitMesh);

  // 午夜 FPS 射击判定体
  const bodyR = Math.max(0.26, w * 0.42);
  const zombieBodyHit = new THREE.Mesh(new THREE.CylinderGeometry(bodyR, bodyR, h * 0.72, 8), memeInvisibleMat);
  zombieBodyHit.position.y = h * 0.38;
  zombieBodyHit.visible = false;
  const zombieHeadHit = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.2, h * 0.19), 8, 8), memeInvisibleMat);
  zombieHeadHit.position.y = h * 0.84;
  zombieHeadHit.visible = false;
  body.add(zombieBodyHit, zombieHeadHit);

  // 四肢占位：life.js 会写这些节点 rotation（绑定模型由骨骼动画驱动，这里仅提供空占位）
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  leftLeg.position.set(-0.1, h * 0.42, 0);
  rightLeg.position.set(0.1, h * 0.42, 0);
  leftArm.position.set(-w * 0.3, h * 0.72, 0);
  rightArm.position.set(w * 0.3, h * 0.72, 0);
  body.add(leftLeg, rightLeg, leftArm, rightArm);

  // 末日模式丧尸红眼（平时隐藏）
  const zEyeMat = new THREE.MeshBasicMaterial({ color: '#ff3428' });
  const zombieEyes = [];
  const eyeR = Math.max(0.02, 0.03 * (h / 1.4));
  for (const ex of [-w * 0.16, w * 0.16]) {
    const ze = new THREE.Mesh(new THREE.SphereGeometry(eyeR, 6, 6), zEyeMat);
    ze.position.set(ex, h * 0.82, tpl.depth * 0.42);
    ze.visible = false;
    body.add(ze);
    zombieEyes.push(ze);
  }

  // 重装巨汉肩甲 / 毒爆体囊泡占位（保持隐藏，沿用变体尺寸缩放）
  const bruteArmor = new THREE.Group();
  bruteArmor.visible = false;
  const bomberSacs = new THREE.Group();
  bomberSacs.visible = false;
  body.add(bruteArmor, bomberSacs);

  const applyTint = (hex) => {
    const color = hex || '#ffffff';
    for (const m of mats) if (m.color) m.color.set(color);
  };

  const model = {
    root,
    body,
    isRider: false,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    hitMesh,
    // 兼容 life.js 改色接口：skinMat 整体染色（#ffffff 还原），shirtMat 占位
    skinMat: { color: { set: (hex) => applyTint(hex) } },
    shirtMat: { color: { set: () => {} } },
    zEyeMat,
    origSkin: '#ffffff',
    origShirt: '#ffffff',
    origScale: scaleH,
    zombieEyes,
    bruteArmor,
    bomberSacs,
    zombieBodyHit,
    zombieHeadHit,
    shadowMeshes: meshes,
    skinnedMeshes,
    isGlbPed: false,
    glbMixer: null,
    glbActions: {},
    glbCurrent: null,
    glbMode: 'idle',
    isMeme: true,
    isRiggedMeme: false,
    memeId: tpl.id,
    updateMeme(t, moving = false) {
      if (tpl.isRigged) return;
      // 无骨骼动画时的兜底：整体待机浮动 / 移动弹跳
      const ph = tpl.id.length * 1.7;
      if (moving) {
        holder.position.y = Math.abs(Math.sin(t * 5.0 + ph)) * 0.045;
        holder.rotation.z = Math.sin(t * 5.0 + ph) * 0.05;
        holder.rotation.x = 0.05;
      } else {
        holder.position.y = Math.sin(t * 1.9 + ph) * 0.012;
        holder.rotation.z = Math.sin(t * 0.9 + ph) * 0.014;
        holder.rotation.x = 0;
      }
    },
  };

  if (tpl.isRigged) {
    const mixer = new THREE.AnimationMixer(holder);
    const idleAction = mixer.clipAction(tpl.clips.idle);
    const walkAction = mixer.clipAction(tpl.clips.walk);
    idleAction.setLoop(THREE.LoopRepeat, Infinity);
    walkAction.setLoop(THREE.LoopRepeat, Infinity);
    idleAction.reset().setEffectiveWeight(1).play();
    idleAction.time = (phase % 1) * idleAction.getClip().duration;
    walkAction.reset().setEffectiveWeight(0);
    walkAction.time = (phase % 1) * walkAction.getClip().duration;
    model.glbMixer = mixer;
    model.glbActions = { idle: idleAction, walk: walkAction };
    model.glbCurrent = idleAction;
    model.glbMode = 'idle';
    model.isGlbPed = true;
    model.isRiggedMeme = true;
  }

  return model;
}
