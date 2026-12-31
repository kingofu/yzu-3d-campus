// 梗人物固定 NPC 适配层（妙脆角猫 / 咕咕嘎嘎 / 刀盾狗 / 奶龙 / 奶蛙）：
// - 5 个角色均为静态 GLB（单网格单材质，无骨骼、无动画、无表情形变），模型文件在 assets/models/meme/；
// - loadMemeTemplates() 一次性加载并归一化：按声明身高缩放、脚底落到 y=0、水平居中、正面朝 +Z；
// - createMemePedModel() 克隆出实例，并补齐 life.js 固定 NPC / 午夜模式所需的全部接口
//   （hitMesh、zombieBodyHit/HeadHit、zombieEyes、skinMat/shirtMat 染色、四肢占位、bruteArmor/bomberSacs、shadowMeshes）；
// - updateMeme(t, moving)：静态模型没有骨骼动画，仅做整体待机浮动 / 移动弹跳（与预览页一致）。
import * as THREE from 'three';
import { createCampusGltfLoader } from './gltf-loader.js';

const MEME_BASE = './assets/models/meme';

// 估算：身高与预览页一致（m），yaw 把各模型转成正面朝 +Z
export const MEME_NPC_DEFS = {
  miaocuijiao: { id: 'miaocuijiao', file: 'miaocuijiao.glb', height: 1.08, yaw: 0 },
  gugugaga: { id: 'gugugaga', file: 'gugugaga.glb', height: 1.44, yaw: 0 },
  daodungou: { id: 'daodungou', file: 'daodungou.glb', height: 0.92, yaw: 0 },
  nailong: { id: 'nailong', file: 'nailong.glb', height: 1.39, yaw: -Math.PI / 2 },
  naiwa: { id: 'naiwa', file: 'naiwa.glb', height: 1.46, yaw: Math.PI / 2 },
};

const memeInvisibleMat = new THREE.MeshBasicMaterial({ visible: false });

function normalizeTemplate(gltf, def) {
  const model = gltf.scene;
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = false;
      o.frustumCulled = false;
    }
  });
  const holder = new THREE.Group();
  holder.add(model);
  holder.rotation.y = def.yaw;
  holder.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(holder);
  const size = box.getSize(new THREE.Vector3());
  holder.scale.setScalar(def.height / Math.max(size.y, 1e-4));
  holder.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(holder);
  const c = box.getCenter(new THREE.Vector3());
  holder.position.set(-c.x, -box.min.y, -c.z);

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
export function createMemePedModel(tpl) {
  const root = new THREE.Group();
  root.name = `梗人物_${tpl.id}`;
  const body = new THREE.Group();
  root.add(body);

  const holder = tpl.model.clone(true);
  const meshes = [];
  const mats = [];
  holder.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    o.castShadow = true;
    o.receiveShadow = false;
    o.frustumCulled = false;
    meshes.push(o);
    mats.push(o.material);
  });
  body.add(holder);

  const h = tpl.height;
  const w = Math.max(tpl.width, tpl.depth, 0.5);

  // 拾取盒（与低模人物一致：不可见材质，不产生 draw call，Raycaster 仍可命中）
  const hitR = Math.max(0.45, w * 0.62);
  const hitMesh = new THREE.Mesh(new THREE.CylinderGeometry(hitR, hitR, h + 0.4, 8), memeInvisibleMat);
  hitMesh.position.y = (h + 0.4) / 2 - 0.05;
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

  // 四肢占位：life.js 会写这些节点的 rotation（静态模型不参与骨骼动画）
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
    origScale: 1,
    zombieEyes,
    bruteArmor,
    bomberSacs,
    zombieBodyHit,
    zombieHeadHit,
    shadowMeshes: meshes,
    isGlbPed: false,
    glbMixer: null,
    isMeme: true,
    // 待机浮动 / 移动弹跳（整体变换，无肢体动作）
    updateMeme(t, moving = false) {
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
  return model;
}
