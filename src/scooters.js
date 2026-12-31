// 校园两轮电瓶车统一造型库（玩家骑行、NPC 骑行、停放与远景共用同一套精细度与配色）：
// - 3 种校园/扬州最常见造型：turtle（小龟王）/ classic（圆润踏板车）/ ebike（轻便电动自行车）；
// - 12 套随机车漆（薄荷绿/奶白/天蓝/鹅黄/珊瑚橙/樱粉/深空灰/银灰/森绿/藏蓝/朱红/香芋紫），
//   保卫处巡逻车固定藏蓝白涂装；骑手衬衫/头盔颜色随车随机；
// - 返回对象与旧 ebikes.js buildEBikeModel 完全兼容（root/bodyGroup/steerPivot/前后轮/脚撑/骑手/大灯/光锥/尾灯/提示灯/拾取盒/label）。
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';
import { getCachedBlenderModelSync } from './blender-models.js';

export const SCOOTER_PALETTES = {
  mint: { body: '#7cc9b3', trim: '#eef5f2', seat: '#3f3a36', helmet: '#eef7f4', shirt: '#4f869c', label: '薄荷绿' },
  cream: { body: '#eee8da', trim: '#d6c3a5', seat: '#5e4334', helmet: '#f5efe4', shirt: '#c87d55', label: '奶白' },
  sky: { body: '#86b9dd', trim: '#e9f4fb', seat: '#33383e', helmet: '#d9ecf8', shirt: '#d98a5f', label: '天蓝' },
  lemon: { body: '#e5c95b', trim: '#f8f2d4', seat: '#44372f', helmet: '#f5e287', shirt: '#5b8f68', label: '鹅黄' },
  coral: { body: '#de8670', trim: '#f9e6e2', seat: '#42312c', helmet: '#f7dad4', shirt: '#3e5c76', label: '珊瑚橙' },
  rose: { body: '#d98aa0', trim: '#fbeef1', seat: '#3e3339', helmet: '#f8e3ea', shirt: '#4f6d8f', label: '樱粉' },
  graphite: { body: '#3e464e', trim: '#aeb6bd', seat: '#262a2e', helmet: '#c6ccd2', shirt: '#b5654a', label: '深空灰' },
  silver: { body: '#b9c0c6', trim: '#e8ecef', seat: '#33363a', helmet: '#eef1f3', shirt: '#446a86', label: '银灰' },
  forest: { body: '#4f7a63', trim: '#dfe9e1', seat: '#2f332f', helmet: '#d9e8dd', shirt: '#b8784f', label: '森绿' },
  navy: { body: '#31506e', trim: '#d5e0ea', seat: '#252b33', helmet: '#d7e3f0', shirt: '#b5654a', label: '藏蓝' },
  red: { body: '#b6453f', trim: '#f0dfdc', seat: '#332a28', helmet: '#f2d7d3', shirt: '#425f7a', label: '朱红' },
  violet: { body: '#7f6aa8', trim: '#ece5f5', seat: '#322d38', helmet: '#e6def4', shirt: '#c07a55', label: '香芋紫' },
  security: { body: '#1e3a5f', trim: '#f0f3f7', seat: '#23282d', helmet: '#1e3a5f', shirt: '#2b507e', label: '保卫处巡逻车' },
};
export const SCOOTER_PALETTE_IDS = ['mint', 'cream', 'sky', 'lemon', 'coral', 'rose', 'graphite', 'silver', 'forest', 'navy', 'red', 'violet'];
export const SCOOTER_STYLE_IDS = ['turtle', 'classic', 'ebike'];
export const SCOOTER_STYLE_LABELS = { turtle: '小龟王', classic: '踏板车', ebike: '电动自行车' };
const RIDER_PANTS = ['#313942', '#3a4048', '#2d3440', '#4a4f57', '#3d4854'];

// 随机抽取一种车造型与配色（确定性由传入 rand 决定）
export function pickScooterLook(rand, { allowSecurity = false } = {}) {
  const style = SCOOTER_STYLE_IDS[Math.min(SCOOTER_STYLE_IDS.length - 1, Math.floor(rand() * SCOOTER_STYLE_IDS.length))];
  const paletteId = allowSecurity && rand() < 0.15
    ? 'security'
    : SCOOTER_PALETTE_IDS[Math.min(SCOOTER_PALETTE_IDS.length - 1, Math.floor(rand() * SCOOTER_PALETTE_IDS.length))];
  return { style, paletteId, label: `${SCOOTER_PALETTES[paletteId].label}${SCOOTER_STYLE_LABELS[style]}` };
}

function normalizeLook(look) {
  if (typeof look === 'string') {
    const paletteId = SCOOTER_PALETTES[look] ? look : 'mint';
    return { style: 'turtle', paletteId, label: `${SCOOTER_PALETTES[paletteId].label}小龟王` };
  }
  const style = SCOOTER_STYLE_IDS.includes(look?.style) ? look.style : 'turtle';
  let paletteId = ScooterPaletteSafe(look?.paletteId);
  if (look?.palette === 'security') paletteId = 'security';
  const isSecurity = paletteId === 'security';
  return {
    style: isSecurity ? 'turtle' : style,
    paletteId,
    label: isSecurity ? SCOOTER_PALETTES.security.label : `${SCOOTER_PALETTES[paletteId].label}${SCOOTER_STYLE_LABELS[style]}`,
  };
}

function ScooterPaletteSafe(id) {
  return SCOOTER_PALETTES[id] ? id : 'mint';
}

function addTube(parent, ax, ay, az, bx, by, bz, radius, mat, radial = 6) {
  const dx = bx - ax; const dy = by - ay; const dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return null;
  const g = new THREE.CylinderGeometry(radius, radius, len, radial);
  const m = new THREE.Mesh(g, mat);
  m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
  m.castShadow = true;
  parent.add(m);
  return m;
}

const sharedScooterBakedMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.44,
  metalness: 0.20,
});
sharedScooterBakedMat.userData.shared = true;

function toNormalizedBakedGeo(srcGeo, matrix, color, start = 0, count = Infinity) {
  const posAttr = srcGeo.attributes.position;
  if (!posAttr) return null;
  const nrmAttr = srcGeo.attributes.normal;
  const idxAttr = srcGeo.index;
  const total = idxAttr ? idxAttr.count : posAttr.count;
  const s = Math.max(0, start | 0);
  const e = count === Infinity ? total : Math.min(total, s + (count | 0));
  const vCount = Math.floor((e - s) / 3) * 3;
  if (vCount <= 0) return null;

  const positions = new Float32Array(vCount * 3);
  const normals = new Float32Array(vCount * 3);
  const colors = new Float32Array(vCount * 4);
  const indices = new Uint32Array(vCount);
  const normalMat = new THREE.Matrix3().getNormalMatrix(matrix);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < vCount; i += 1) {
    const si = idxAttr ? idxAttr.getX(s + i) : s + i;
    v.fromBufferAttribute(posAttr, si).applyMatrix4(matrix);
    positions[i * 3] = v.x;
    positions[i * 3 + 1] = v.y;
    positions[i * 3 + 2] = v.z;
    if (nrmAttr) n.fromBufferAttribute(nrmAttr, si).applyMatrix3(normalMat).normalize();
    else n.set(0, 1, 0);
    normals[i * 3] = n.x;
    normals[i * 3 + 1] = n.y;
    normals[i * 3 + 2] = n.z;
    colors[i * 4] = color.r;
    colors[i * 4 + 1] = color.g;
    colors[i * 4 + 2] = color.b;
    colors[i * 4 + 3] = 1;
    indices[i] = i;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  if (!nrmAttr) out.computeVertexNormals();
  return out;
}

function mergeScooterStaticChildren(container, excludeObjs, keepMats) {
  container.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(container.matrixWorld).invert();
  const rel = new THREE.Matrix4();
  const parts = [];
  const toRemove = [];
  const col = new THREE.Color();
  const walk = (obj) => {
    if (excludeObjs.has(obj)) return;
    if (obj.isMesh && Array.isArray(obj.material)) {
      // 多材质 Blender 壳体不烘焙，保留各槽位材质与大灯自发光
      for (const ch of obj.children) walk(ch);
      return;
    }
    if (obj.isMesh && !obj.userData.noBake && !keepMats.has(obj.material)) {
      rel.multiplyMatrices(invRoot, obj.matrixWorld);
      if (obj.material?.color) col.copy(obj.material.color);
      else col.set('#888888');
      const g = toNormalizedBakedGeo(obj.geometry, rel, col);
      if (g) {
        parts.push(g);
        toRemove.push(obj);
      }
      return;
    }
    for (const ch of obj.children) walk(ch);
  };
  for (const ch of container.children) walk(ch);
  if (parts.length < 2) {
    for (const g of parts) g.dispose();
    return;
  }
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  if (!merged) return;
  merged.computeBoundingSphere();
  for (const m of toRemove) {
    if (m.parent) m.parent.remove(m);
    if (!m.geometry?.userData?.shared) m.geometry?.dispose?.();
  }
  const baked = new THREE.Mesh(merged, sharedScooterBakedMat);
  baked.castShadow = true;
  baked.receiveShadow = true;
  container.add(baked);
}

// 将 Blender 壳体网格上的槽位材质名重绑到当前车辆配色材质，并统一投影标记
function rebindScooterSlotMaterials(root, matMap) {
  root?.traverse?.((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const isArray = Array.isArray(obj.material);
    const mats = isArray ? obj.material : [obj.material];
    const mapped = mats.map((mat) => {
      if (!mat) return mat;
      const key = (mat.name || '').toLowerCase().replace(/\.\d+$/, '');
      return matMap[key] || mat;
    });
    obj.material = isArray ? mapped : mapped[0];
  });
}

function findBlenderPart(root, name) {
  if (!root) return null;
  const direct = root.getObjectByName(name);
  if (direct) return direct;
  const target = name.toLowerCase();
  let found = null;
  root.traverse((obj) => {
    if (found || !obj.name) return;
    if (obj.name.toLowerCase().replace(/\.\d+$/, '') === target) found = obj;
  });
  return found;
}

// 构建一辆电瓶车（估算：车长约 1.72–1.78m、车宽含后视镜约 0.62m、车把高约 1.06m，前向 -Z）
export function buildScooterModel(lookOrVariant = 'mint', withRider = false, { bake = true } = {}) {
  const look = normalizeLook(lookOrVariant);
  const pal = SCOOTER_PALETTES[look.paletteId] || SCOOTER_PALETTES.mint;
  const style = look.style;
  const isSec = look.paletteId === 'security';
  const seedNum = (look.paletteId.charCodeAt(0) || 7) * 131 + style.length * 17;
  const riderShirt = isSec ? pal.shirt : pal.shirt;

  const root = new THREE.Group();
  root.name = `电瓶车_${look.label}`;
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshStandardMaterial({ color: pal.body, roughness: 0.32, metalness: 0.18 });
  const trimMat = new THREE.MeshStandardMaterial({ color: pal.trim, roughness: 0.5, metalness: 0.12 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#c9d0d6', roughness: 0.26, metalness: 0.78 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1f2328', roughness: 0.88, metalness: 0.04 });
  const seatMat = new THREE.MeshStandardMaterial({ color: pal.seat, roughness: 0.78 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#2b323a', roughness: 0.45, metalness: 0.55 });
  const basketMat = new THREE.MeshStandardMaterial({ color: '#5c6670', roughness: 0.5, metalness: 0.45 });
  const plateMat = new THREE.MeshStandardMaterial({ color: '#eef1ec', roughness: 0.55, metalness: 0.05 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fff9e6', emissive: '#ffeaa8', emissiveIntensity: 0.2, roughness: 0.18,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#cc2929', emissive: '#ff2b2b', emissiveIntensity: 0.25, roughness: 0.25,
  });

  const wheelR = style === 'ebike' ? 0.17 : 0.18;
  const tireT = style === 'ebike' ? 0.045 : 0.052;
  const createWheel = (withSpokes = true) => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(wheelR, tireT, 8, 16), tireMat);
    tire.rotation.y = Math.PI * 0.5;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.68, wheelR * 0.68, 0.062, 12), style === 'ebike' ? chromeMat : chromeMat);
    rim.rotation.z = Math.PI * 0.5;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.09, 8), darkMetalMat);
    hub.rotation.z = Math.PI * 0.5;
    wg.add(tire, rim, hub);
    if (withSpokes) {
      for (let k = 0; k < 3; k += 1) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.012, wheelR * 1.25, 0.012), chromeMat);
        sp.rotation.x = (k / 3) * Math.PI;
        wg.add(sp);
      }
    }
    return wg;
  };
  const rearWheel = createWheel(true);
  rearWheel.position.set(0, style === 'ebike' ? 0.215 : 0.235, 0.54);
  bodyGroup.add(rearWheel);

  const steerPivot = new THREE.Group();
  steerPivot.position.set(0, 0.24, -0.46);
  bodyGroup.add(steerPivot);
  const frontWheel = createWheel(true);
  frontWheel.position.set(0, style === 'ebike' ? -0.025 : -0.005, -0.08);
  steerPivot.add(frontWheel);

  // 脚撑（停放放下、骑行收起）
  const kickstand = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 6), darkMetalMat);
  kickstand.position.set(-0.18, 0.14, 0.08);
  kickstand.rotation.z = 0.32;
  bodyGroup.add(kickstand);

  // 尾灯与号牌
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(style === 'ebike' ? 0.16 : 0.20, 0.065, 0.04), taillightMat);
  tailLight.position.set(0, style === 'ebike' ? 0.5 : 0.52, style === 'ebike' ? 0.72 : 0.76);
  bodyGroup.add(tailLight);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.018), plateMat);
  plate.position.set(0, 0.4, style === 'ebike' ? 0.63 : 0.7);
  plate.rotation.x = 0.12;
  bodyGroup.add(plate);

  let beaconRedMat = null;
  let beaconBlueMat = null;

  let usedBlenderShell = false;
  const blenderTpl = getCachedBlenderModelSync('scooters', style);
  if (blenderTpl && blenderTpl.group) {
    const matMap = {
      slot_paint: paintMat,
      slot_trim: trimMat,
      slot_seat: seatMat,
      slot_dark_metal: darkMetalMat,
      slot_chrome: chromeMat,
      slot_basket: basketMat,
      slot_headlight: headlightMat,
    };
    const tplRoot = blenderTpl.group;
    rebindScooterSlotMaterials(tplRoot, matMap);
    const bodyShell = findBlenderPart(tplRoot, 'body_shell');
    const steerShell = findBlenderPart(tplRoot, 'steer_shell');
    const basketOpt = findBlenderPart(tplRoot, 'basket_opt');
    if (bodyShell && steerShell) {
      bodyGroup.add(bodyShell);
      steerPivot.add(steerShell);
      if (basketOpt) {
        if (!isSec) steerPivot.add(basketOpt);
        else basketOpt.visible = false;
      }
      if (isSec) {
        const tailBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.26), trimMat);
        tailBox.position.set(0, 0.72, 0.70);
        tailBox.castShadow = true;
        addTube(bodyGroup, 0, 0.84, 0.76, 0, 1.13, 0.76, 0.02, darkMetalMat);
        const beaconBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.026), chromeMat);
        beaconBar.position.set(0, 1.13, 0.76);
        beaconRedMat = new THREE.MeshStandardMaterial({ color: '#ff3030', emissive: '#ff1f1f', emissiveIntensity: 0.4, roughness: 0.2 });
        beaconBlueMat = new THREE.MeshStandardMaterial({ color: '#2b7fff', emissive: '#1f70ff', emissiveIntensity: 0.4, roughness: 0.2 });
        const bRed = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), beaconRedMat);
        bRed.position.set(-0.075, 1.175, 0.76);
        const bBlue = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), beaconBlueMat);
        bBlue.position.set(0.075, 1.175, 0.76);
        bodyGroup.add(tailBox, beaconBar, bRed, bBlue);
      }
      usedBlenderShell = true;
    }
  }

  if (!usedBlenderShell) {
  if (style === 'turtle') {
    // ---------- 小龟王：圆润踏板 + 斜前护板 + 前车筐 ----------
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.62), darkMetalMat);
    deck.position.set(0, 0.24, 0.02);
    deck.castShadow = true;
    const deckTrim = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.06, 0.58), trimMat);
    deckTrim.position.set(0, 0.22, 0.02);
    bodyGroup.add(deck, deckTrim);
    const rearBody = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.30, 0.56), paintMat);
    rearBody.position.set(0, 0.44, 0.46);
    rearBody.castShadow = true;
    const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.06, 0.32), trimMat);
    rearFender.position.set(0, 0.46, 0.72);
    rearFender.rotation.x = 0.42;
    bodyGroup.add(rearBody, rearFender);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.11, 0.44), seatMat);
    seat.position.set(0, 0.64, 0.34);
    seat.castShadow = true;
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), seatMat);
    backrest.position.set(0, 0.76, 0.60);
    bodyGroup.add(seat, backrest);

    for (const fx of [-0.085, 0.085]) {
      addTube(steerPivot, fx, 0.02, -0.08, fx, 0.47, 0.04, 0.022, darkMetalMat);
    }
    addTube(steerPivot, 0, 0.42, 0.02, 0, 0.78, 0.06, 0.034, darkMetalMat, 8);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.16), paintMat);
    shield.position.set(0, 0.34, 0.02);
    shield.rotation.x = 0.22;
    shield.castShadow = true;
    const shieldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.04), trimMat);
    shieldTrim.position.set(0, 0.36, -0.07);
    shieldTrim.rotation.x = 0.22;
    steerPivot.add(shield, shieldTrim);
    const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), paintMat);
    cowl.scale.set(1.25, 0.82, 0.88);
    cowl.position.set(0, 0.64, -0.02);
    const headlight = new THREE.Mesh(new THREE.CircleGeometry(0.072, 12), headlightMat);
    headlight.position.set(0, 0.64, -0.125);
    headlight.rotation.y = Math.PI;
    steerPivot.add(cowl, headlight);
    if (!isSec) {
      const basket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.17, 0.20), basketMat);
      basket.position.set(0, 0.50, -0.22);
      basket.castShadow = true;
      const basketInner = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.16), new THREE.MeshStandardMaterial({ color: '#39424a', roughness: 0.8 }));
      basketInner.position.set(0, 0.515, -0.22);
      steerPivot.add(basket, basketInner);
    } else {
      const tailBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.26), trimMat);
      tailBox.position.set(0, 0.72, 0.70);
      tailBox.castShadow = true;
      addTube(bodyGroup, 0, 0.84, 0.76, 0, 1.12, 0.76, 0.02, darkMetalMat);
      beaconRedMat = new THREE.MeshStandardMaterial({ color: '#ff3030', emissive: '#ff1f1f', emissiveIntensity: 0.4, roughness: 0.2 });
      beaconBlueMat = new THREE.MeshStandardMaterial({ color: '#2b7fff', emissive: '#1f70ff', emissiveIntensity: 0.4, roughness: 0.2 });
      const bRed = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), beaconRedMat);
      bRed.position.set(-0.075, 1.15, 0.76);
      const bBlue = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), beaconBlueMat);
      bBlue.position.set(0.075, 1.15, 0.76);
      bodyGroup.add(tailBox, bRed, bBlue);
    }
  } else if (style === 'classic') {
    // ---------- 圆润踏板车：弧形前护板 + 圆臀后壳 + 镀铬扶手 ----------
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.60), darkMetalMat);
    deck.position.set(0, 0.24, 0.02);
    deck.castShadow = true;
    const deckTrim = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.05, 0.56), chromeMat);
    deckTrim.position.set(0, 0.19, 0.02);
    bodyGroup.add(deck, deckTrim);

    const rearBody = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), paintMat);
    rearBody.scale.set(0.78, 0.72, 1.28);
    rearBody.position.set(0, 0.46, 0.44);
    rearBody.castShadow = true;
    bodyGroup.add(rearBody);
    const rearBelt = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.5), trimMat);
    rearBelt.position.set(0, 0.34, 0.46);
    bodyGroup.add(rearBelt);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.48), seatMat);
    seat.position.set(0, 0.67, 0.36);
    seat.castShadow = true;
    bodyGroup.add(seat);
    // 后镀铬扶手（环形折弯）
    for (const sx of [-1, 1]) {
      addTube(bodyGroup, sx * 0.18, 0.62, 0.58, sx * 0.18, 0.78, 0.72, 0.016, chromeMat);
      addTube(bodyGroup, sx * 0.18, 0.78, 0.72, sx * 0.08, 0.8, 0.74, 0.016, chromeMat);
    }
    addTube(bodyGroup, -0.08, 0.8, 0.74, 0.08, 0.8, 0.74, 0.016, chromeMat);

    for (const fx of [-0.085, 0.085]) {
      addTube(steerPivot, fx, 0.02, -0.08, fx, 0.5, 0.06, 0.022, darkMetalMat);
    }
    addTube(steerPivot, 0, 0.45, 0.04, 0, 0.78, 0.06, 0.036, darkMetalMat, 8);
    const shield = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), paintMat);
    shield.scale.set(0.78, 1.5, 0.42);
    shield.position.set(0, 0.5, -0.02);
    shield.rotation.x = 0.14;
    shield.castShadow = true;
    steerPivot.add(shield);
    const shieldTrim = new THREE.Mesh(new THREE.SphereGeometry(0.262, 14, 10), trimMat);
    shieldTrim.scale.set(0.62, 1.16, 0.2);
    shieldTrim.position.set(0, 0.5, -0.1);
    shieldTrim.rotation.x = 0.14;
    steerPivot.add(shieldTrim);
    const frontFender = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.032, 6, 12, Math.PI * 0.95), paintMat);
    frontFender.rotation.y = Math.PI * 0.5;
    frontFender.rotation.z = 0.06;
    frontFender.position.set(0, 0.01, -0.08);
    steerPivot.add(frontFender);
    const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), paintMat);
    cowl.scale.set(1.3, 0.86, 0.92);
    cowl.position.set(0, 0.68, -0.02);
    const cowlRing = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.018, 6, 14), chromeMat);
    cowlRing.position.set(0, 0.68, -0.128);
    cowlRing.rotation.x = Math.PI * 0.5;
    const headlight = new THREE.Mesh(new THREE.CircleGeometry(0.075, 14), headlightMat);
    headlight.position.set(0, 0.68, -0.134);
    headlight.rotation.y = Math.PI;
    steerPivot.add(cowl, cowlRing, headlight);
    // 前小货架 + 挂钩
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.16), chromeMat);
    rack.position.set(0, 0.5, -0.24);
    steerPivot.add(rack);
  } else {
    // ---------- 轻便电动自行车：管式车架 + 电池包 + 脚踏 + 后货架 ----------
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.16), darkMetalMat);
    deck.position.set(0, 0.27, 0.02);
    bodyGroup.add(deck);
    // 主车架三角管
    addTube(bodyGroup, 0, 0.30, -0.24, 0, 0.28, 0.14, 0.032, darkMetalMat);
    addTube(bodyGroup, 0, 0.72, -0.36, 0, 0.34, -0.14, 0.030, darkMetalMat);
    addTube(bodyGroup, 0, 0.72, -0.36, 0, 0.58, 0.22, 0.026, darkMetalMat);
    addTube(bodyGroup, 0, 0.58, 0.22, 0, 0.30, 0.16, 0.026, darkMetalMat);
    addTube(bodyGroup, 0, 0.30, 0.14, 0.11, 0.235, 0.54, 0.018, darkMetalMat);
    addTube(bodyGroup, 0, 0.30, 0.14, -0.11, 0.235, 0.54, 0.018, darkMetalMat);
    addTube(bodyGroup, 0, 0.58, 0.22, 0.11, 0.235, 0.54, 0.018, darkMetalMat);
    addTube(bodyGroup, 0, 0.58, 0.22, -0.11, 0.235, 0.54, 0.018, darkMetalMat);
    // 电池包（下管外侧）与护板
    const battery = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.44, 0.13), paintMat);
    battery.position.set(0, 0.5, -0.15);
    battery.rotation.x = 0.62;
    battery.castShadow = true;
    const batteryTrim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.135), trimMat);
    batteryTrim.position.set(0, 0.33, -0.08);
    batteryTrim.rotation.x = 0.62;
    bodyGroup.add(battery, batteryTrim);
    // 后摇臂/链罩 + 曲柄脚踏
    const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.022, 12), chromeMat);
    chainring.rotation.z = Math.PI * 0.5;
    chainring.position.set(0.075, 0.28, 0.03);
    const chainGuard = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.11, 0.46), trimMat);
    chainGuard.position.set(0.09, 0.27, 0.28);
    chainGuard.rotation.x = 0.12;
    const crankAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 6), darkMetalMat);
    crankAxle.rotation.z = Math.PI * 0.5;
    crankAxle.position.set(0, 0.28, 0.03);
    const pedalMat = darkMetalMat;
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.2, 0.03), chromeMat);
      arm.position.set(sx * 0.16, 0.28 + sx * 0.07, 0.03 + sx * 0.03);
      arm.rotation.x = sx * 0.34;
      const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.07), pedalMat);
      pedal.position.set(sx * 0.19, 0.28 + sx * 0.1, 0.03 + sx * 0.06);
      bodyGroup.add(arm, pedal);
    }
    bodyGroup.add(chainring, chainGuard, crankAxle);
    // 坐垫与后货架
    addTube(bodyGroup, 0, 0.56, 0.24, 0, 0.70, 0.32, 0.022, darkMetalMat);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.065, 0.30), seatMat);
    saddle.position.set(0, 0.735, 0.33);
    saddle.castShadow = true;
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.028, 0.34), chromeMat);
    rack.position.set(0, 0.62, 0.6);
    bodyGroup.add(saddle, rack);
    for (const sx of [-1, 1]) {
      addTube(bodyGroup, sx * 0.1, 0.62, 0.62, sx * 0.1, 0.24, 0.58, 0.012, chromeMat);
    }
    // 前后挡泥板（贴轮弧）
    const rearFender = new THREE.Mesh(new THREE.TorusGeometry(wheelR + 0.03, 0.026, 5, 12, Math.PI * 0.92), paintMat);
    rearFender.rotation.y = Math.PI * 0.5;
    rearFender.rotation.z = 0.04;
    rearFender.position.set(0, 0.235, 0.54);
    bodyGroup.add(rearFender);
    const frontFender = new THREE.Mesh(new THREE.TorusGeometry(wheelR + 0.03, 0.022, 5, 12, Math.PI * 0.86), paintMat);
    frontFender.rotation.y = Math.PI * 0.5;
    frontFender.rotation.z = 0.07;
    frontFender.position.set(0, 0.01, -0.08);
    steerPivot.add(frontFender);
    // 前叉 + 立管 + 小车筐 + 圆灯
    for (const fx of [-0.065, 0.065]) {
      addTube(steerPivot, fx, -0.02, -0.08, fx, 0.66, 0.05, 0.019, darkMetalMat);
    }
    addTube(steerPivot, 0, 0.62, 0.05, 0, 0.78, 0.06, 0.028, darkMetalMat, 8);
    const frontLamp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), chromeMat);
    frontLamp.scale.set(1.0, 0.95, 0.7);
    frontLamp.position.set(0, 0.64, -0.02);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.055, 12), headlightMat);
    lens.position.set(0, 0.64, -0.075);
    lens.rotation.y = Math.PI;
    steerPivot.add(frontLamp, lens);
    if (!isSec) {
      const basket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.18), basketMat);
      basket.position.set(0, 0.52, -0.2);
      const basketFrame = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.20), chromeMat);
      basketFrame.position.set(0, 0.595, -0.2);
      steerPivot.add(basket, basketFrame);
    }
  }
  }

  // 公共把手/后视镜 + 前大灯光锥（三造型共用，保证精细度一致）
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.60, 8), darkMetalMat);
  bar.rotation.z = Math.PI * 0.5;
  bar.position.set(0, 0.78, 0.06);
  steerPivot.add(bar);
  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.11, 8), tireMat);
    grip.rotation.z = Math.PI * 0.5;
    grip.position.set(sx * 0.26, 0.78, 0.06);
    addTube(steerPivot, sx * 0.24, 0.78, 0.06, sx * 0.27, 0.95, 0.04, 0.008, chromeMat);
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), chromeMat);
    mirror.scale.set(1.2, 0.85, 0.35);
    mirror.position.set(sx * 0.28, 0.98, 0.04);
    steerPivot.add(grip, mirror);
  }

  const beamGeo = new THREE.ConeGeometry(0.52, 3.4, 16, 1, true);
  beamGeo.rotateX(Math.PI * 0.5);
  beamGeo.translate(0, 0, -1.7);
  const headlightBeam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({ color: '#fff4cf', transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
  );
  headlightBeam.position.set(0, 0.56, -0.15);
  headlightBeam.rotation.x = 0.14;
  headlightBeam.visible = false;
  steerPivot.add(headlightBeam);

  // 骑手挂点：默认由 ebikes.js 挂载低模 GLB 坐姿人物；仅当人物模板加载失败（withRider=true 回退）时构建旧拼装骑手
  const riderGroup = new THREE.Group();
  if (withRider) {
    const shirtMat = new THREE.MeshStandardMaterial({ color: riderShirt, roughness: 0.82 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: RIDER_PANTS[(seedNum + 1) % RIDER_PANTS.length], roughness: 0.86 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#f0cdb4', roughness: 0.78 });
    const helmetMat = new THREE.MeshStandardMaterial({ color: pal.helmet, roughness: 0.30, metalness: 0.10 });
    const visorMat = new THREE.MeshStandardMaterial({ color: '#24303a', roughness: 0.14, metalness: 0.45 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.26, 5, 10), shirtMat);
    torso.position.set(0, 1.0, 0.27);
    torso.rotation.x = -0.18;
    torso.castShadow = true;
    const rHead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), skinMat);
    rHead.position.set(0, 1.34, 0.18);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.138, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.68), helmetMat);
    helmet.position.set(0, 1.36, 0.18);
    helmet.castShadow = true;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.06), visorMat);
    visor.position.set(0, 1.34, 0.06);
    riderGroup.add(torso, rHead, helmet, visor);
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.44, 6), shirtMat);
      arm.position.set(sx * 0.22, 1.07, -0.02);
      arm.rotation.x = -1.25;
      arm.rotation.z = sx * 0.18;
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.050, 0.38, 6), pantsMat);
      thigh.position.set(sx * 0.15, 0.64, 0.06);
      thigh.rotation.x = 1.48;
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.36, 6), pantsMat);
      shin.position.set(sx * 0.15, 0.46, -0.10);
      riderGroup.add(arm, thigh, shin);
    }
  }
  riderGroup.visible = withRider;
  bodyGroup.add(riderGroup);

  // 柔和接地椭圆影与隐形拾取盒
  const groundShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 1.85),
    new THREE.MeshBasicMaterial({ color: '#1b2420', transparent: true, opacity: 0.22, depthWrite: false })
  );
  groundShadow.rotation.x = -Math.PI * 0.5;
  groundShadow.position.y = 0.02;
  groundShadow.userData.noBake = true;
  root.add(groundShadow);
  const pickMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.88, 1.45, 1.85),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  pickMesh.position.y = 0.72;
  pickMesh.visible = false;
  pickMesh.userData.noBake = true;
  root.add(pickMesh);

  // 估算：三种造型的座垫顶面高度/前后中心与脚踝踏板目标（车体坐标；供骑手坐姿 IK 与挂载对齐）
  const riderSeat = style === 'turtle'
    ? { seatTop: 0.695, seatZ: 0.34, footX: 0.115, footY: 0.305, footZ: 0.05 }
    : style === 'classic'
      ? { seatTop: 0.73, seatZ: 0.36, footX: 0.115, footY: 0.315, footZ: 0.0 }
      : { seatTop: 0.7675, seatZ: 0.33, footX: 0.22, footY: 0.325, footZ: 0.04 };

  // 将每辆电瓶车内部数十个静态零配件按活动部件合并为 4 个顶点色网格（单车 DrawCall 从 ~60 降至 ~6，完整保留转向/轮转/脚撑/夜灯与警灯）
  if (bake) {
    const dynamicMats = new Set([headlightMat, taillightMat, beaconRedMat, beaconBlueMat].filter(Boolean));
    mergeScooterStaticChildren(frontWheel, new Set(), dynamicMats);
    mergeScooterStaticChildren(rearWheel, new Set(), dynamicMats);
    mergeScooterStaticChildren(steerPivot, new Set([frontWheel, headlightBeam]), dynamicMats);
    mergeScooterStaticChildren(bodyGroup, new Set([rearWheel, steerPivot, kickstand, riderGroup]), dynamicMats);
  }

  return {
    root, bodyGroup, steerPivot, frontWheel, rearWheel, kickstand, riderGroup, riderSeat,
    headlightMat, headlightBeam, taillightMat, beaconRedMat, beaconBlueMat, pickMesh,
    label: look.label,
    look,
  };
}

// 按 geometry.groups 区间截取子几何（兼容索引与非索引网格），供多材质停放车烘焙
function sliceScooterGeometryGroup(srcGeo, start, count) {
  const g = srcGeo.clone();
  if (g.index) {
    const src = g.index.array;
    const s = Math.max(0, start | 0);
    const e = Math.min(src.length, s + count);
    const out = new src.constructor(Math.max(0, e - s));
    for (let i = 0; i < out.length; i += 1) out[i] = src[s + i];
    g.setIndex(new THREE.BufferAttribute(out, 1));
  } else {
    const pos = g.attributes.position;
    const nrm = g.attributes.normal;
    const s = Math.max(0, start | 0);
    const e = Math.min(pos.count, s + count);
    const sub = new THREE.BufferGeometry();
    const subPos = new Float32Array(Math.max(0, e - s) * 3);
    for (let i = s; i < e; i += 1) {
      subPos[(i - s) * 3] = pos.getX(i);
      subPos[(i - s) * 3 + 1] = pos.getY(i);
      subPos[(i - s) * 3 + 2] = pos.getZ(i);
    }
    sub.setAttribute('position', new THREE.BufferAttribute(subPos, 3));
    if (nrm) {
      const subNrm = new Float32Array(Math.max(0, e - s) * 3);
      for (let i = s; i < e; i += 1) {
        subNrm[(i - s) * 3] = nrm.getX(i);
        subNrm[(i - s) * 3 + 1] = nrm.getY(i);
        subNrm[(i - s) * 3 + 2] = nrm.getZ(i);
      }
      sub.setAttribute('normal', new THREE.BufferAttribute(subNrm, 3));
    }
    g.dispose();
    return sub;
  }
  g.clearGroups();
  return g;
}

// 把一辆停放态电瓶车烘焙为单几何顶点色网格（供 campus-assets 静态合批，零额外 draw call）
const parkedCache = new Map();
export function getParkedScooterGeometry(style, paletteId = 'mint') {
  const key = `${style}|${paletteId}`;
  if (parkedCache.has(key)) return parkedCache.get(key);
  const look = normalizeLook({ style, paletteId });
  const model = buildScooterModel(look, false, { bake: false });
  model.bodyGroup.rotation.z = 0.11;
  model.kickstand.rotation.z = 0.32;
  model.root.updateMatrixWorld(true);
  const parts = [];
  const col = new THREE.Color();
  model.root.traverse((o) => {
    if (!o.isMesh || o.userData.noBake) return;
    let hidden = false;
    let x = o;
    while (x) { if (!x.visible) { hidden = true; break; } x = x.parent; }
    if (hidden) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const groups = Array.isArray(o.geometry.groups) && o.geometry.groups.length > 0
      ? o.geometry.groups
      : [null];
    for (const grp of groups) {
      const mat = grp ? (mats[grp.materialIndex] || mats[0]) : mats[0];
      if (mat?.color) col.copy(mat.color); else col.set('#888888');
      const g = grp
        ? toNormalizedBakedGeo(o.geometry, o.matrixWorld, col, grp.start, grp.count)
        : toNormalizedBakedGeo(o.geometry, o.matrixWorld, col);
      if (g) parts.push(g);
    }
  });
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
  if (parts.length > 1) for (const g of parts) g.dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  parkedCache.set(key, merged);
  return merged;
}

// 预生成全部造型×常用配色停放网格（模块加载后按需惰性缓存即可，无需预热）
