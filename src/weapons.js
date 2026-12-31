// 共享第一人称武器视图模型、战术信标/物资箱网格与噪声滤波 Web Audio 枪声音效合成。
import * as THREE from 'three';
import { getSoftGlowTexture } from './textures.js';
import { getSharedSfxAudioContext } from './audio.js';
import { getCachedBlenderModelSync, instantiateBlenderModel } from './blender-models.js';

export const WEAPON_DEFS = {
  rifle: {
    id: 'rifle',
    slot: '1',
    name: '突击步枪',
    magBase: 30,
    reserveBase: 150,
    fireInterval: 0.135,
    reloadTime: 1.35,
    dmgBody: 26,
    dmgHead: 48,
    pellets: 1,
    spread: 0.009,
    knock: 0.65,
    range: 240,
    auto: true,
    crossSpread: 11,
  },
  shotgun: {
    id: 'shotgun',
    slot: '2',
    name: '战术霰弹',
    magBase: 6,
    reserveBase: 30,
    fireInterval: 0.78,
    reloadTime: 1.55,
    dmgBody: 18,
    dmgHead: 30,
    pellets: 7,
    spread: 0.065,
    knock: 2.25,
    range: 72,
    auto: false,
    crossSpread: 22,
  },
  melee: {
    id: 'melee',
    slot: '3',
    name: '消防撬棍',
    magBase: 0,
    reserveBase: 0,
    fireInterval: 0.44,
    reloadTime: 0,
    dmgBody: 58,
    dmgHead: 86,
    pellets: 1,
    spread: 0,
    knock: 2.9,
    range: 3.3,
    auto: false,
    crossSpread: 6,
  },
};

const weaponTexCache = new Map();

function makeSharedTex(canvas, srgb = true, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  tex.needsUpdate = true;
  return tex;
}

// 程序化拉丝枪钢 PBR 贴图（细拉丝、铆钉、战术警示贴花与边缘磨损粗糙度）
function getGunmetalTextures() {
  if (weaponTexCache.has('gunmetal')) return weaponTexCache.get('gunmetal');
  const W = 256;
  const H = 256;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = W;
  aCanvas.height = H;
  const ctx = aCanvas.getContext('2d');

  const rCanvas = document.createElement('canvas');
  rCanvas.width = W;
  rCanvas.height = H;
  const rctx = rCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = W;
  bCanvas.height = H;
  const bctx = bCanvas.getContext('2d');

  ctx.fillStyle = '#252b32';
  ctx.fillRect(0, 0, W, H);
  rctx.fillStyle = 'rgb(112,112,112)';
  rctx.fillRect(0, 0, W, H);
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, W, H);

  // 水平拉丝钢纹
  for (let y = 0; y < H; y += 2) {
    const shade = ((y * 29) % 19) - 9;
    ctx.fillStyle = shade > 0 ? 'rgba(220,234,248,0.045)' : 'rgba(6,8,12,0.06)';
    ctx.fillRect(0, y, W, 1);
    const rv = 104 + shade * 3;
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(0, y, W, 2);
    const bv = 128 + shade * 2;
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(0, y, W, 1);
  }

  // 机匣接缝、磨砂面板与边缘抛光亮边
  ctx.strokeStyle = 'rgba(10,12,16,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 14, W - 20, H - 28);
  bctx.strokeStyle = 'rgb(76,76,76)';
  bctx.lineWidth = 4;
  bctx.strokeRect(10, 14, W - 20, H - 28);

  // 轻微金属边缘磨损（低粗糙度高光边）
  ctx.strokeStyle = 'rgba(165, 182, 198, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(13, 17, W - 26, H - 34);
  rctx.strokeStyle = 'rgb(52,52,52)';
  rctx.lineWidth = 3;
  rctx.strokeRect(13, 17, W - 26, H - 34);

  // 战术编号与警示三角贴花
  ctx.fillStyle = '#e5a93c';
  ctx.beginPath();
  ctx.moveTo(34, 58);
  ctx.lineTo(48, 34);
  ctx.lineTo(62, 58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#181c20';
  ctx.fillRect(46.5, 42, 3, 8);
  ctx.fillRect(46.5, 52, 3, 3);

  ctx.fillStyle = 'rgba(218, 232, 242, 0.62)';
  ctx.font = 'bold 16px Consolas, monospace';
  ctx.fillText('AR-07 // YZU', 72, 53);
  ctx.fillStyle = 'rgba(180, 198, 212, 0.35)';
  ctx.fillRect(34, 72, 170, 2);

  // 铆钉细节
  for (const [px, py] of [[28, 216], [96, 216], [164, 216], [224, 216]]) {
    ctx.fillStyle = '#14181c';
    ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
    bctx.fillStyle = 'rgb(196,196,196)';
    bctx.beginPath(); bctx.arc(px, py, 5, 0, Math.PI * 2); bctx.fill();
  }

  const res = {
    map: makeSharedTex(aCanvas, true, 1, 1),
    roughnessMap: makeSharedTex(rCanvas, false, 1, 1),
    bumpMap: makeSharedTex(bCanvas, false, 1, 1),
  };
  weaponTexCache.set('gunmetal', res);
  return res;
}

// 聚合物握把防滑点阵凹凸贴图
function getPolymerGripTextures() {
  if (weaponTexCache.has('grip')) return weaponTexCache.get('grip');
  const S = 128;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = S;
  aCanvas.height = S;
  const ctx = aCanvas.getContext('2d');
  const bCanvas = document.createElement('canvas');
  bCanvas.width = S;
  bCanvas.height = S;
  const bctx = bCanvas.getContext('2d');

  ctx.fillStyle = '#181c21';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = 'rgb(112,112,112)';
  bctx.fillRect(0, 0, S, S);

  for (let y = 4; y < S; y += 8) {
    for (let x = 4; x < S; x += 8) {
      const off = (y / 8) % 2 === 0 ? 0 : 4;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect((x + off) % S, y, 3, 3);
      bctx.fillStyle = 'rgb(196,196,196)';
      bctx.fillRect((x + off) % S, y, 3, 3);
    }
  }
  const res = {
    map: makeSharedTex(aCanvas, true, 2, 2),
    bumpMap: makeSharedTex(bCanvas, false, 2, 2),
  };
  weaponTexCache.set('grip', res);
  return res;
}

// 战术霰弹枪胡桃木纹贴图
function getWalnutTextures() {
  if (weaponTexCache.has('walnut')) return weaponTexCache.get('walnut');
  const S = 256;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = S;
  aCanvas.height = S;
  const ctx = aCanvas.getContext('2d');
  const bCanvas = document.createElement('canvas');
  bCanvas.width = S;
  bCanvas.height = S;
  const bctx = bCanvas.getContext('2d');

  ctx.fillStyle = '#683b24';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = 'rgb(130,130,130)';
  bctx.fillRect(0, 0, S, S);

  for (let y = 0; y < S; y += 3) {
    const wave = Math.sin(y * 0.14) * 14 + Math.cos(y * 0.05) * 9;
    ctx.strokeStyle = y % 6 === 0 ? 'rgba(42, 20, 10, 0.36)' : 'rgba(138, 86, 48, 0.24)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(S * 0.33, y + wave, S * 0.66, y - wave, S, y);
    ctx.stroke();

    bctx.strokeStyle = y % 6 === 0 ? 'rgb(96,96,96)' : 'rgb(156,156,156)';
    bctx.lineWidth = 2;
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.bezierCurveTo(S * 0.33, y + wave, S * 0.66, y - wave, S, y);
    bctx.stroke();
  }
  const res = {
    map: makeSharedTex(aCanvas, true, 1, 1),
    bumpMap: makeSharedTex(bCanvas, false, 1, 1),
  };
  weaponTexCache.set('walnut', res);
  return res;
}

// 全息红点瞄准镜中心准星贴图（透明底 + HDR 发光准星环点）
function getReticleTexture() {
  if (weaponTexCache.has('reticle')) return weaponTexCache.get('reticle');
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  const cx = S / 2;
  const cy = S / 2;

  ctx.strokeStyle = 'rgba(72, 245, 205, 0.92)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.stroke();

  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * 20, cy + dy * 20);
    ctx.lineTo(cx + dx * 32, cy + dy * 32);
    ctx.stroke();
  }

  ctx.fillStyle = '#9effe8';
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = makeSharedTex(canvas, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  weaponTexCache.set('reticle', tex);
  return tex;
}

// 物资箱战术贴花贴图（加强筋 + 警示条纹 + 条形码 + 等级色条）
function getTacticalCrateTexture(accentHex, boxHex) {
  const key = `crate:${accentHex}:${boxHex}`;
  if (weaponTexCache.has(key)) return weaponTexCache.get(key);
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = boxHex;
  ctx.fillRect(0, 0, S, S);

  // 模压加强筋
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(0, 0, S, 18);
  ctx.fillRect(0, S - 18, S, 18);
  ctx.fillRect(14, 34, S - 28, 12);
  ctx.fillRect(14, S - 46, S - 28, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(14, 46, S - 28, 3);
  ctx.fillRect(14, S - 34, S - 28, 3);

  // 金属锁扣与包角
  ctx.fillStyle = '#20262c';
  for (const [x, y] of [[0, 0], [S - 28, 0], [0, S - 28], [S - 28, S - 28]]) {
    ctx.fillRect(x, y, 28, 28);
  }
  ctx.fillStyle = '#6f7c88';
  ctx.fillRect(58, 12, 22, 28);
  ctx.fillRect(S - 80, 12, 22, 28);

  // 战术等级色带与斜纹警示块
  ctx.fillStyle = accentHex;
  ctx.fillRect(18, 86, S - 36, 14);
  ctx.fillStyle = 'rgba(14, 18, 22, 0.72)';
  for (let x = 22; x < S - 26; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, 86);
    ctx.lineTo(x + 10, 86);
    ctx.lineTo(x + 2, 100);
    ctx.lineTo(x - 8, 100);
    ctx.closePath();
    ctx.fill();
  }

  // 白色条码标签
  ctx.fillStyle = 'rgba(235, 240, 244, 0.85)';
  ctx.fillRect(156, 124, 72, 46);
  ctx.fillStyle = '#181c20';
  for (let bx = 162; bx < 222; bx += 5) {
    ctx.fillRect(bx, 130, bx % 10 === 0 ? 3 : 1.5, 24);
  }
  ctx.font = 'bold 10px Consolas, monospace';
  ctx.fillText('YZU-SEC07', 161, 165);

  const tex = makeSharedTex(canvas, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  weaponTexCache.set(key, tex);
  return tex;
}

// 垂直渐变光柱贴图（让撤离点/补给光柱顶部柔和消散，配合 Bloom 更通透）
function getVerticalBeamTexture() {
  if (weaponTexCache.has('vbeam')) return weaponTexCache.get('vbeam');
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 256, 0, 0);
  g.addColorStop(0.0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.22, 'rgba(255,255,255,0.52)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.14)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = makeSharedTex(canvas, true, 1, 1);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  weaponTexCache.set('vbeam', tex);
  return tex;
}

// 多瓣交叉星形枪口火焰 + 瞬态点光源（开火瞬间照亮枪身与近景墙面）
function buildStarMuzzleFlash(colorHex = '#ffd26b', scale = 1.0) {
  const grp = new THREE.Group();
  const glowTex = getSoftGlowTexture();

  const coreMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // 交叉星翼
  for (let i = 0; i < 3; i += 1) {
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.18 * scale, 0.28 * scale), coreMat);
    fin.rotation.x = Math.PI / 2;
    fin.rotation.y = (i * Math.PI) / 3;
    fin.position.z = -0.09 * scale;
    grp.add(fin);
  }
  // 中心爆闪核心辉光
  const haloMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: '#fff2cc',
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.32 * scale, 0.32 * scale), haloMat);
  grp.add(halo);

  grp.visible = false;
  return grp;
}

// 优先挂载已预载的 Blender 武器模型并隐藏程序化主体；未命中时先保留程序化模型并异步替换
function attachBlenderWeaponOrKeepProcedural(gunGroup, procGroup, weaponKey) {
  const cached = getCachedBlenderModelSync('weapons', weaponKey);
  if (cached) {
    cached.group.traverse((o) => {
      if (o.isMesh) o.frustumCulled = false;
    });
    procGroup.visible = false;
    gunGroup.add(cached.group);
    return;
  }
  gunGroup.add(procGroup);
  instantiateBlenderModel('weapons', weaponKey)
    .then((res) => {
      if (!res) return;
      res.group.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = false;
          o.receiveShadow = false;
          o.frustumCulled = false;
        }
      });
      procGroup.visible = false;
      gunGroup.add(res.group);
    })
    .catch(() => {});
}

export function buildRifleViewmodel() {
  const gun = new THREE.Group();
  const procGroup = new THREE.Group();
  const metal = getGunmetalTextures();
  const gripTex = getPolymerGripTextures();
  const reticleTex = getReticleTexture();

  const bodyMat = new THREE.MeshStandardMaterial({
    map: metal.map,
    roughnessMap: metal.roughnessMap,
    bumpMap: metal.bumpMap,
    bumpScale: 0.004,
    roughness: 0.85,
    metalness: 0.72,
    envMapIntensity: 1.55,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#171b20',
    roughnessMap: metal.roughnessMap,
    roughness: 0.72,
    metalness: 0.82,
    envMapIntensity: 1.45,
  });
  const polymerMat = new THREE.MeshStandardMaterial({
    map: gripTex.map,
    bumpMap: gripTex.bumpMap,
    bumpScale: 0.006,
    roughness: 0.82,
    metalness: 0.08,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: '#3e4852',
    roughnessMap: metal.roughnessMap,
    roughness: 0.65,
    metalness: 0.78,
    envMapIntensity: 1.5,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#b89650',
    roughness: 0.28,
    metalness: 0.86,
    envMapIntensity: 1.4,
  });
  const ledCyanMat = new THREE.MeshStandardMaterial({
    color: '#5cf2d6',
    emissive: '#3ef0ce',
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });
  const opticGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#6ec8d8',
    roughness: 0.04,
    metalness: 0.1,
    transparent: true,
    opacity: 0.34,
    envMapIntensity: 2.4,
    clearcoat: 1.0,
    side: THREE.DoubleSide,
  });
  const reticleMat = new THREE.MeshBasicMaterial({
    map: reticleTex,
    color: '#7cffdf',
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // 上下机匣分层结构
  const upperReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.052, 0.34), bodyMat);
  upperReceiver.position.set(0, 0.018, 0);
  const lowerReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.042, 0.28), darkMat);
  lowerReceiver.position.set(0, -0.024, 0.02);

  // 抛壳窗与铜色枪机微露细节
  const ejectPort = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.02, 0.072), brassMat);
  ejectPort.position.set(0.031, 0.022, -0.02);

  // 皮卡汀尼顶部导轨齿槽
  const railBase = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.44), darkMat);
  railBase.position.set(0, 0.048, -0.08);
  for (let i = 0; i < 11; i += 1) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.007, 0.018), accentMat);
    tooth.position.set(0, 0.055, 0.11 - i * 0.038);
    procGroup.add(tooth);
  }

  // M-LOK 镂空护木 + 侧面微光状态灯条
  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.062, 0.26), accentMat);
  handguard.position.set(0, 0.012, -0.30);
  for (let i = 0; i < 4; i += 1) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.060, 0.014, 0.032), darkMat);
    vent.position.set(0, 0.016, -0.21 - i * 0.055);
    procGroup.add(vent);
  }
  const statusLed = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.007, 0.046), ledCyanMat);
  statusLed.position.set(-0.029, 0.028, -0.22);

  // 枪管、导气管与消焰器
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.24, 12), darkMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.016, -0.49);
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.017, 0.06, 10), accentMat);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, 0.016, -0.61);

  // 可装配战术消音器（凌晨搜打撤装备消音组件时自动显形）
  const suppressor = new THREE.Group();
  const supTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.20, 14), darkMat);
  supTube.rotation.x = Math.PI / 2;
  supTube.position.set(0, 0.016, -0.71);
  const supCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.026, 14), accentMat);
  supCollar.rotation.x = Math.PI / 2;
  supCollar.position.set(0, 0.016, -0.62);
  suppressor.add(supTube, supCollar);
  suppressor.visible = false;

  // 全息反射红点瞄准镜（双侧护框 + 镀膜玻璃镜片 + 中心发光全息准星）
  const opticMount = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.018, 0.095), darkMat);
  opticMount.position.set(0, 0.064, -0.02);
  const opticHoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.050, 0.007, 0.088), accentMat);
  opticHoodTop.position.set(0, 0.114, -0.02);
  const opticWallL = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.046, 0.088), accentMat);
  opticWallL.position.set(-0.023, 0.092, -0.02);
  const opticWallR = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.046, 0.088), accentMat);
  opticWallR.position.set(0.023, 0.092, -0.02);
  const opticGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.040, 0.038), opticGlassMat);
  opticGlass.position.set(0, 0.092, -0.035);
  opticGlass.rotation.x = -0.08;
  const reticlePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.024, 0.024), reticleMat);
  reticlePlane.position.set(0, 0.092, -0.018);

  // 拉机柄、弹匣、防滑握把、前握把与枪托
  const chargeHandle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.011, 0.028), accentMat);
  chargeHandle.position.set(-0.016, 0.036, 0.15);

  const magUpper = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.085, 0.068), polymerMat);
  magUpper.position.set(0, -0.072, -0.09);
  magUpper.rotation.x = 0.12;
  const magLower = new THREE.Mesh(new THREE.BoxGeometry(0.039, 0.082, 0.066), polymerMat);
  magLower.position.set(0, -0.145, -0.112);
  magLower.rotation.x = 0.30;

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.115, 0.052), polymerMat);
  grip.position.set(0, -0.086, 0.088);
  grip.rotation.x = -0.28;

  const foregrip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.09, 10), polymerMat);
  foregrip.position.set(0, -0.056, -0.30);
  foregrip.rotation.x = 0.12;

  const stockTube = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.22, 10), darkMat);
  stockTube.rotation.x = Math.PI / 2;
  stockTube.position.set(0, 0.008, 0.25);
  const stockBody = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.092, 0.16), polymerMat);
  stockBody.position.set(0, -0.016, 0.29);

  const flash = buildStarMuzzleFlash('#ffd26b', 1.0);
  flash.position.set(0, 0.016, -0.66);

  procGroup.add(
    upperReceiver, lowerReceiver, ejectPort, railBase, handguard, statusLed,
    barrel, muzzle,
    opticMount, opticHoodTop, opticWallL, opticWallR,
    chargeHandle, magUpper, magLower, grip, foregrip, stockTube, stockBody
  );
  gun.add(suppressor, opticGlass, reticlePlane, flash);
  attachBlenderWeaponOrKeepProcedural(gun, procGroup, 'rifle');
  return { group: gun, flash, suppressor, muzzleTipLocal: new THREE.Vector3(0, 0.016, -0.64) };
}

export function buildShotgunViewmodel() {
  const gun = new THREE.Group();
  const procGroup = new THREE.Group();
  const metal = getGunmetalTextures();
  const walnut = getWalnutTextures();
  const gripTex = getPolymerGripTextures();

  const bodyMat = new THREE.MeshStandardMaterial({
    map: metal.map,
    roughnessMap: metal.roughnessMap,
    bumpMap: metal.bumpMap,
    bumpScale: 0.004,
    roughness: 0.82,
    metalness: 0.74,
    envMapIntensity: 1.5,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: walnut.map,
    bumpMap: walnut.bumpMap,
    bumpScale: 0.005,
    roughness: 0.56,
    metalness: 0.06,
    envMapIntensity: 0.85,
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: '#1a1f25',
    roughnessMap: metal.roughnessMap,
    roughness: 0.62,
    metalness: 0.84,
    envMapIntensity: 1.55,
  });
  const shellRedMat = new THREE.MeshStandardMaterial({ color: '#b83228', roughness: 0.42, metalness: 0.1 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d4ac54', roughness: 0.25, metalness: 0.88, envMapIntensity: 1.4 });
  const rubberMat = new THREE.MeshStandardMaterial({ map: gripTex.map, roughness: 0.9, metalness: 0.05 });
  const fiberSightMat = new THREE.MeshStandardMaterial({ color: '#4cff88', emissive: '#38f274', emissiveIntensity: 2.2 });

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.092, 0.29), bodyMat);
  const ejectPort = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.026, 0.088), brassMat);
  ejectPort.position.set(0.035, 0.016, -0.02);

  // 左侧机匣 4 发 12 号霰弹快拔弹排
  const saddleBase = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.048, 0.14), rubberMat);
  saddleBase.position.set(-0.040, -0.004, -0.02);
  for (let i = 0; i < 4; i += 1) {
    const sz = 0.032 - i * 0.034;
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.048, 8), shellRedMat);
    shell.position.set(-0.046, -0.008, sz);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.014, 8), brassMat);
    cap.position.set(-0.046, 0.020, sz);
    procGroup.add(shell, cap);
  }

  const topBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.020, 0.46, 12), barrelMat);
  topBarrel.rotation.x = Math.PI / 2;
  topBarrel.position.set(0, 0.026, -0.35);

  // 枪管散热护罩与荧光绿光纤准星
  const heatShield = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.30, 10, 1, true, -Math.PI * 0.45, Math.PI * 0.9), bodyMat);
  heatShield.rotation.x = Math.PI / 2;
  heatShield.position.set(0, 0.029, -0.29);
  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.014, 0.014), fiberSightMat);
  frontSight.position.set(0, 0.048, -0.56);

  const tubeMag = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.41, 10), barrelMat);
  tubeMag.rotation.x = Math.PI / 2;
  tubeMag.position.set(0, -0.012, -0.33);
  const barrelClamp = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.068, 0.026), barrelMat);
  barrelClamp.position.set(0, 0.008, -0.49);

  const pump = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.058, 0.19), woodMat);
  pump.position.set(0, -0.018, -0.28);
  for (let i = 0; i < 4; i += 1) {
    const groove = new THREE.Mesh(new THREE.BoxGeometry(0.070, 0.006, 0.016), rubberMat);
    groove.position.set(0, -0.018, -0.21 - i * 0.042);
    procGroup.add(groove);
  }

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.108, 0.28), woodMat);
  stock.position.set(0, -0.024, 0.22);
  stock.rotation.x = 0.10;
  const buttpad = new THREE.Mesh(new THREE.BoxGeometry(0.060, 0.114, 0.026), rubberMat);
  buttpad.position.set(0, -0.038, 0.36);

  const flash = buildStarMuzzleFlash('#ffae52', 1.45);
  flash.position.set(0, 0.026, -0.62);

  procGroup.add(receiver, ejectPort, saddleBase, topBarrel, heatShield, frontSight, tubeMag, barrelClamp, pump, stock, buttpad);
  gun.add(flash);
  attachBlenderWeaponOrKeepProcedural(gun, procGroup, 'shotgun');
  return { group: gun, flash, muzzleTipLocal: new THREE.Vector3(0, 0.026, -0.58) };
}

export function buildCrowbarViewmodel() {
  const bar = new THREE.Group();
  const procGroup = new THREE.Group();
  const metal = getGunmetalTextures();
  const gripTex = getPolymerGripTextures();

  const shaftMat = new THREE.MeshStandardMaterial({
    color: '#b8322a',
    roughnessMap: metal.roughnessMap,
    bumpMap: metal.bumpMap,
    bumpScale: 0.004,
    roughness: 0.52,
    metalness: 0.68,
    envMapIntensity: 1.35,
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: '#d4dce2',
    roughnessMap: metal.roughnessMap,
    roughness: 0.34,
    metalness: 0.90,
    envMapIntensity: 1.75,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    map: gripTex.map,
    bumpMap: gripTex.bumpMap,
    bumpScale: 0.006,
    roughness: 0.88,
  });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.56, 8), shaftMat);
  shaft.rotation.x = -0.35;
  shaft.position.set(0.02, -0.04, -0.14);

  const hook = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.042, 0.14), tipMat);
  hook.position.set(0.02, 0.20, -0.29);
  hook.rotation.x = 0.55;

  const clawL = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.018, 0.095), tipMat);
  clawL.position.set(0.009, 0.24, -0.35);
  clawL.rotation.x = 1.05;
  const clawR = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.018, 0.095), tipMat);
  clawR.position.set(0.031, 0.24, -0.35);
  clawR.rotation.x = 1.05;

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.17, 10), gripMat);
  grip.rotation.x = -0.35;
  grip.position.set(0.02, -0.22, -0.07);

  procGroup.add(shaft, hook, clawL, clawR, grip);
  attachBlenderWeaponOrKeepProcedural(bar, procGroup, 'crowbar');
  return { group: bar, flash: null, muzzleTipLocal: new THREE.Vector3(0, 0.2, -0.35) };
}

export function createCrateSharedAssets(accentHex = '#38bdf8', boxHex = '#2b4744') {
  const crateTex = getTacticalCrateTexture(accentHex, boxHex);
  const beamTex = getVerticalBeamTexture();
  return {
    boxGeo: new THREE.BoxGeometry(1.22, 0.78, 0.90),
    boxMat: new THREE.MeshStandardMaterial({
      map: crateTex,
      roughness: 0.48,
      metalness: 0.32,
      envMapIntensity: 1.2,
    }),
    trimGeo: new THREE.BoxGeometry(1.28, 0.11, 0.96),
    trimMat: new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.55,
      roughness: 0.28,
    }),
    crossHGeo: new THREE.BoxGeometry(0.46, 0.12, 0.12),
    crossVGeo: new THREE.BoxGeometry(0.12, 0.46, 0.12),
    crossMat: new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.95 }),
    beamGeo: new THREE.CylinderGeometry(0.24, 0.65, 22, 16, 1, true),
    beamMat: new THREE.MeshBasicMaterial({
      map: beamTex,
      color: accentHex,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    haloGeo: new THREE.PlaneGeometry(4.8, 4.8).rotateX(-Math.PI / 2),
    haloMat: new THREE.MeshBasicMaterial({
      map: getSoftGlowTexture(),
      color: accentHex,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  };
}

export function buildCrateMesh(shared) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(shared.boxGeo, shared.boxMat);
  box.position.y = 0.39;
  box.castShadow = true;
  box.receiveShadow = true;

  const trim = new THREE.Mesh(shared.trimGeo, shared.trimMat);
  trim.position.y = 0.76;

  const cross = new THREE.Group();
  cross.position.y = 1.42;
  const c1 = new THREE.Mesh(shared.crossHGeo, shared.crossMat);
  const c2 = new THREE.Mesh(shared.crossVGeo, shared.crossMat);
  cross.add(c1, c2);

  const beam = new THREE.Mesh(shared.beamGeo, shared.beamMat);
  beam.position.y = 11.2;

  const halo = new THREE.Mesh(shared.haloGeo, shared.haloMat);
  halo.position.y = 0.08;

  g.add(box, trim, cross, beam, halo);
  return { group: g, cross, beam };
}

export function buildObjectiveBeaconMesh(color = '#fbbf24') {
  const group = new THREE.Group();
  const softGlow = getSoftGlowTexture();
  const beamTex = getVerticalBeamTexture();

  const ringMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(10.6, 11.6, 48), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.16;

  const innerMat = new THREE.MeshBasicMaterial({
    map: softGlow,
    color,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), innerMat);
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.14;

  const pillarMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    color,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 3.1, 38, 20, 1, true), pillarMat);
  pillar.position.y = 19.2;

  group.add(ring, inner, pillar);
  group.visible = false;
  return { group, ringMat, innerMat, pillarMat };
}

export function createWeaponAudio() {
  let audioCtx = null;
  let noiseBuffer = null;

  function ensureAudio() {
    const ctx = getSharedSfxAudioContext();
    if (!ctx) return null;
    if (audioCtx !== ctx || !noiseBuffer) {
      audioCtx = ctx;
      // 预生成 1.5 秒白噪声缓冲供枪声/爆炸/上膛滤波复用
      const length = Math.floor(audioCtx.sampleRate * 1.5);
      noiseBuffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return audioCtx;
  }

  function playNoiseBurst({
    filterType = 'bandpass',
    startFreq = 1200,
    endFreq = 260,
    q = 1.0,
    peakGain = 0.25,
    duration = 0.12,
    delay = 0,
    attack = 0.003,
  }) {
    const ctx = ensureAudio();
    if (!ctx || !noiseBuffer) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const offset = Math.random() * Math.max(0.1, noiseBuffer.duration - duration - 0.1);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, now);
    filter.frequency.setValueAtTime(Math.max(40, startFreq), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, offset, duration + 0.04);
  }

  function playTone(type, startFreq, endFreq, peakGain, duration, delay = 0) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(18, endFreq), now + duration);
    gain.gain.setValueAtTime(peakGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.02);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  return {
    ensureAudio,
    playWeaponSound(weaponId, silenced = false) {
      if (weaponId === 'shotgun') {
        // 霰弹双层爆轰 + 低频胸口冲击 + 延迟推拉护木金属声
        playNoiseBurst({ filterType: 'lowpass', startFreq: 1650, endFreq: 170, q: 0.7, peakGain: 0.42, duration: 0.28, attack: 0.002 });
        playNoiseBurst({ filterType: 'highpass', startFreq: 2200, endFreq: 900, q: 0.6, peakGain: 0.20, duration: 0.06, attack: 0.001 });
        playTone('sine', 118, 28, 0.34, 0.16);
        // 拉栓泵动声
        playNoiseBurst({ filterType: 'bandpass', startFreq: 1850, endFreq: 2600, q: 3.5, peakGain: 0.08, duration: 0.07, delay: 0.25 });
        playNoiseBurst({ filterType: 'bandpass', startFreq: 2400, endFreq: 1450, q: 3.2, peakGain: 0.09, duration: 0.08, delay: 0.37 });
        return;
      }
      if (weaponId === 'melee') {
        // 撬棍挥击风声 + 轻微金属鸣音
        playNoiseBurst({ filterType: 'bandpass', startFreq: 560, endFreq: 180, q: 1.8, peakGain: 0.19, duration: 0.14, attack: 0.015 });
        playTone('triangle', 310, 115, 0.08, 0.10);
        return;
      }
      if (silenced) {
        // 消音步枪：闷促气爆 + 清脆金属枪机复进咔哒声
        playNoiseBurst({ filterType: 'bandpass', startFreq: 1180, endFreq: 310, q: 1.4, peakGain: 0.15, duration: 0.065, attack: 0.002 });
        playTone('sine', 165, 58, 0.12, 0.055);
        playNoiseBurst({ filterType: 'bandpass', startFreq: 4200, endFreq: 2600, q: 5.0, peakGain: 0.065, duration: 0.025, delay: 0.02 });
      } else {
        // 常规步枪：高频裂爆 + 中频火药推送 + 低频膛压冲击 + 室外余音 + 枪机机械音
        playNoiseBurst({ filterType: 'highpass', startFreq: 2600, endFreq: 1200, q: 0.7, peakGain: 0.20, duration: 0.028, attack: 0.001 });
        playNoiseBurst({ filterType: 'bandpass', startFreq: 920, endFreq: 185, q: 0.85, peakGain: 0.30, duration: 0.125, attack: 0.002 });
        playNoiseBurst({ filterType: 'lowpass', startFreq: 520, endFreq: 130, q: 0.6, peakGain: 0.11, duration: 0.21, delay: 0.02 });
        playTone('sine', 155, 40, 0.22, 0.085);
        playNoiseBurst({ filterType: 'bandpass', startFreq: 3600, endFreq: 2200, q: 4.5, peakGain: 0.06, duration: 0.028, delay: 0.026 });
      }
    },
    playHitSound(isCrit) {
      playNoiseBurst({ filterType: 'bandpass', startFreq: isCrit ? 3400 : 1800, endFreq: isCrit ? 2200 : 900, q: 3.0, peakGain: 0.11, duration: 0.04 });
      playTone('triangle', isCrit ? 1480 : 680, isCrit ? 1960 : 410, isCrit ? 0.15 : 0.11, isCrit ? 0.09 : 0.055);
    },
    playReloadSound() {
      // 弹匣释放咔哒 -> 弹匣装入闷响 -> 枪机拉栓归位
      playNoiseBurst({ filterType: 'bandpass', startFreq: 2900, endFreq: 1900, q: 4.0, peakGain: 0.08, duration: 0.04, delay: 0.02 });
      playNoiseBurst({ filterType: 'lowpass', startFreq: 680, endFreq: 210, q: 1.5, peakGain: 0.15, duration: 0.08, delay: 0.42 });
      playTone('sine', 210, 88, 0.11, 0.07, 0.42);
      playNoiseBurst({ filterType: 'bandpass', startFreq: 2300, endFreq: 3400, q: 3.5, peakGain: 0.10, duration: 0.06, delay: 0.78 });
      playNoiseBurst({ filterType: 'bandpass', startFreq: 3600, endFreq: 1800, q: 4.0, peakGain: 0.11, duration: 0.05, delay: 0.88 });
    },
    playHurtSound() {
      playTone('sine', 135, 58, 0.22, 0.16);
      playNoiseBurst({ filterType: 'lowpass', startFreq: 420, endFreq: 110, q: 1.0, peakGain: 0.14, duration: 0.14 });
    },
    playBlastSound() {
      // 震爆弹：超低频冲击波 + 宽频轰鸣 + 短促耳鸣高频尾音
      playTone('sine', 120, 24, 0.34, 0.34);
      playNoiseBurst({ filterType: 'lowpass', startFreq: 1400, endFreq: 110, q: 0.75, peakGain: 0.38, duration: 0.42, attack: 0.003 });
      playTone('sine', 2850, 2450, 0.045, 0.45, 0.03);
    },
    playChimeSound(isVictory = false) {
      const notes = isVictory ? [523, 659, 784, 1046] : [587, 880];
      notes.forEach((freq, idx) => playTone('triangle', freq, freq, 0.11, 0.22, idx * 0.09));
    },
    dispose() {
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
      audioCtx = null;
      noiseBuffer = null;
    },
  };
}
