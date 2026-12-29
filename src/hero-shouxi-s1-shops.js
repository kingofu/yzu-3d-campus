// 瘦西湖校区西区学生公寓 S1（078/079）全实景临街底商与山墙精修模块
// 严格对照 2026-12-29 自东向西 11 张实拍照片（IMG_20261229_161747 ~ 162110）与 campus.json 真实轮廓
import * as THREE from 'three';
import {
  addMerged,
  applyRoofSnow,
  applySignNightGlow,
  createSignMesh,
  findWallEdgeFacing,
  getCachedSolidMat,
  pushBox,
} from './hero-helpers.js';
import { getReflectiveWindowTexture } from './textures.js';

const signMatCache = new Map();

function makeCanvasSignMat(cacheKey, wPx, hPx, drawFn, { glow = 0.56, roughness = 0.34, metalness = 0.08 } = {}) {
  if (signMatCache.has(cacheKey)) return signMatCache.get(cacheKey);
  const canvas = document.createElement('canvas');
  canvas.width = wPx;
  canvas.height = hPx;
  const g = canvas.getContext('2d');
  drawFn(g, wPx, hPx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  const mat = applySignNightGlow(
    new THREE.MeshStandardMaterial({ map: tex, roughness, metalness }),
    glow
  );
  signMatCache.set(cacheKey, mat);
  return mat;
}

function addSignPlane(parent, cacheKey, wPx, hPx, drawFn, w, h, x, y, z, rotY = 0, opts = {}) {
  const mat = makeCanvasSignMat(cacheKey, wPx, hPx, drawFn, opts);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  parent.add(mesh);
  return mesh;
}

// 统一计算建筑主朝向基准框（确保 078 锯齿南墙也能生成完整贯通、零穿模的 1F 临街底商）
function computeBuildingFrame(ring) {
  let bestNorth = null;
  let maxLen = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len > maxLen) {
      maxLen = len;
      bestNorth = { x1, z1, x2, z2, len };
    }
  }
  // 统一令主轴 +u 朝东 (+X)，外法线 +v 朝南 (+Z)
  let ux = (bestNorth.x2 - bestNorth.x1) / bestNorth.len;
  let uz = (bestNorth.z2 - bestNorth.z1) / bestNorth.len;
  if (ux < 0) { ux = -ux; uz = -uz; }
  let vx = -uz;
  let vz = ux;
  if (vz < 0) { vx = -vx; vz = -vz; }

  let minU = Infinity; let maxU = -Infinity;
  let minV = Infinity; let maxV = -Infinity;
  for (const [x, z] of ring) {
    const u = x * ux + z * uz;
    const v = x * vx + z * vz;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const midU = (minU + maxU) * 0.5;
  const rotY = Math.atan2(vx, vz); // 局部 +Z = (vx, vz) 朝南，局部 +X = (vz, -vx) = (ux, uz) 朝东
  return {
    ux, uz, vx, vz,
    minU, maxU, minV, maxV,
    midU,
    lenU: maxU - minU,
    depthV: maxV - minV,
    rotY,
    worldPos(u, v) {
      return [u * ux + v * vx, u * uz + v * vz];
    },
    // 按真实多边形南墙轮廓查询任意局部 X（相对于 midU）处的精确南墙 Z（相对于 maxV，负值表示向北内收）
    southLocalZAt(localX) {
      const targetU = midU + localX;
      let bestV = -Infinity;
      for (let i = 0; i < ring.length; i += 1) {
        const [x1, z1] = ring[i];
        const [x2, z2] = ring[(i + 1) % ring.length];
        const u1 = x1 * ux + z1 * uz;
        const u2 = x2 * ux + z2 * uz;
        if ((u1 <= targetU && u2 >= targetU) || (u2 <= targetU && u1 >= targetU)) {
          const span = u2 - u1;
          const t = Math.abs(span) > 1e-4 ? (targetU - u1) / span : 0.5;
          const v1 = x1 * vx + z1 * vz;
          const v2 = x2 * vx + z2 * vz;
          const v = v1 + (v2 - v1) * t;
          if (v > bestV) bestV = v;
        }
      }
      return Number.isFinite(bestV) ? bestV - maxV : 0;
    },
    southOrigin() {
      const [wx, wz] = [midU * ux + maxV * vx, midU * uz + maxV * vz];
      return { x: wx, z: wz, rotY, len: maxU - minU };
    },
  };
}

function makeGableWrap(ring, obb, dirX, dirZ) {
  const edge = findWallEdgeFacing(ring, obb.cx, obb.cz, dirX, dirZ, 5);
  if (!edge) return null;
  const wrap = new THREE.Group();
  wrap.position.set(edge.mx, 0, edge.mz);
  wrap.rotation.y = edge.rotY;
  return { wrap, len: edge.len, edge };
}

// ---------- 共用建筑细节：上层空调外机、落水管与首层基础材质 ----------
function addUpperAcAndPipes(wrap, len, floors, plinthH, { wallZFn = null, wallZ = 0.04, seed = 0 } = {}) {
  const acGeos = [];
  const bracketGeos = [];
  const fanGeos = [];
  const pipeGeos = [];
  const zAt = (x) => (wallZFn ? wallZFn(x) : wallZ);

  const nBays = Math.max(6, Math.round(len / 4.2));
  const step = (len * 0.92) / nBays;
  for (let f = 1; f < floors; f += 1) {
    const wy = plinthH + f * 3.1 + 0.65;
    for (let i = 0; i < nBays; i += 1) {
      const bx = -len * 0.46 + (i + 0.5) * step;
      // 每开间挂 1~2 台空调外机（严格贴合 2F–4F 真实退进外墙，零悬空）
      const offsets = ((i + f + seed) % 3 === 0) ? [-0.52] : [-0.65, 0.55];
      for (const ox of offsets) {
        const ax = bx + ox;
        const wz = zAt(ax);
        pushBox(acGeos, 0.78, 0.54, 0.30, ax, wy, wz + 0.16);
        pushBox(fanGeos, 0.36, 0.36, 0.04, ax - 0.12, wy, wz + 0.32);
        pushBox(bracketGeos, 0.05, 0.32, 0.34, ax - 0.28, wy - 0.26, wz + 0.15);
        pushBox(bracketGeos, 0.05, 0.32, 0.34, ax + 0.28, wy - 0.26, wz + 0.15);
      }
    }
  }
  // 东西转角白色 PVC 落水管（贴合各自端墙）
  for (const px of [-len * 0.488, len * 0.488]) {
    const wz = zAt(px);
    pushBox(pipeGeos, 0.11, plinthH + floors * 3.1, 0.11, px, (plinthH + floors * 3.1) * 0.5, wz + 0.06);
  }

  addMerged(wrap, acGeos, getCachedSolidMat('#e8e4da', 0.74));
  addMerged(wrap, fanGeos, getCachedSolidMat('#5b6166', 0.62, 0.25), { castShadow: false });
  addMerged(wrap, bracketGeos, getCachedSolidMat('#3d4248', 0.56, 0.48), { castShadow: false });
  addMerged(wrap, pipeGeos, getCachedSolidMat('#edeae2', 0.72), { castShadow: false });
}

function drawPoliceLogo(g, cx, cy, r) {
  g.save();
  g.fillStyle = '#e8c456';
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(cx, cy - r);
  g.lineTo(cx + r * 0.82, cy - r * 0.58);
  g.lineTo(cx + r * 0.66, cy + r * 0.48);
  g.lineTo(cx, cy + r);
  g.lineTo(cx - r * 0.66, cy + r * 0.48);
  g.lineTo(cx - r * 0.82, cy - r * 0.58);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#1b3f7c';
  g.beginPath();
  g.arc(cx, cy - r * 0.06, r * 0.42, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawOfficialBuildingPlate(parent, code, x, y, z, rotY = 0) {
  addSignPlane(
    parent,
    `s1_bldg_plate_${code}`,
    512,
    256,
    (g, W, H) => {
      g.fillStyle = '#f5f6f8';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#1e498a';
      g.fillRect(0, 0, W * 0.48, H);
      g.strokeStyle = '#1e498a';
      g.lineWidth = 8;
      g.strokeRect(4, 4, W - 8, H - 8);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 44px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      g.fillText('扬州大学', W * 0.24, H * 0.36);
      g.font = '600 32px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      g.fillText('瘦西湖校区', W * 0.24, H * 0.68);
      g.fillStyle = '#1e498a';
      g.font = '800 96px "Consolas", "Noto Sans SC", sans-serif';
      g.fillText(code, W * 0.74, H * 0.42);
      g.font = '700 38px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      g.fillText('号 楼', W * 0.74, H * 0.78);
    },
    1.12,
    0.58,
    x,
    y,
    z,
    rotY,
    { glow: 0.35 }
  );
}

// ============================================================================
// 078 学生公寓底商精修（东栋，南立面 42.3m + 东山墙警务室/微型消防站 + 西山墙楼牌/宣传栏）
// ============================================================================
function build078Storefronts(bGroup, ring, obb, frame, { plinthH, floors }) {
  const so = frame.southOrigin();
  const L = so.len; // ~42.3m; +X = 东, -X = 西, +Z = 南
  const half = L * 0.5;
  const wrap = new THREE.Group();
  wrap.position.set(so.x, 0, so.z);
  wrap.rotation.y = so.rotY;
  bGroup.add(wrap);

  const canopyMat = getCachedSolidMat('#c8c6be', 0.88);
  const canopySnowTop = applyRoofSnow(getCachedSolidMat('#c2c0b8', 0.88));
  const tileWallMat = getCachedSolidMat('#cbc7bc', 0.84);
  const darkPlinthMat = getCachedSolidMat('#74777a', 0.86);
  const policeBlueMat = getCachedSolidMat('#234272', 0.76);
  const wineRedMat = getCachedSolidMat('#6b1d24', 0.74);
  const yellowPillarMat = getCachedSolidMat('#d9ca29', 0.68);
  const silverFrameMat = getCachedSolidMat('#c4c9cd', 0.36, 0.58);
  const darkFrameMat = getCachedSolidMat('#24272a', 0.45, 0.42);
  const whiteMat = getCachedSolidMat('#ecebe5', 0.78);
  const sidewalkMat = getCachedSolidMat('#a8aaa9', 0.90);
  const shopGlassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#2c4352'),
    color: '#b6ccd8',
    roughness: 0.14,
    metalness: 0.38,
  });

  // 1) 首层连续临街底商退台实墙底座（严密填补 078 锯齿南墙，零穿模）+ 连续挑檐 + 人行道方砖
  const baseGeos = [];
  const plinthGeos = [];
  const canopyGeos = [];
  const canopyTopGeos = [];
  const frameGeos = [];
  const glassGeos = [];
  const darkGeos = [];
  const whiteGeos = [];

  // 1F 底商外墙基体（z ∈ [-2.70, +0.06]，顶高 4.16m 齐平挑檐顶，严密填补 078 锯齿南墙至东端 -2.23m 退台）
  pushBox(baseGeos, L + 0.1, 4.16, 2.76, 0, 2.08, -1.32);
  pushBox(plinthGeos, L + 0.14, 0.58, 0.10, 0, 0.29, 0.08);
  // 人行道方砖（含 10cm 路缘）
  const swMesh = new THREE.Mesh(new THREE.BoxGeometry(L + 1.8, 0.12, 2.6), sidewalkMat);
  swMesh.position.set(0, 0.06, 1.38);
  swMesh.receiveShadow = true;
  wrap.add(swMesh);

  // 首层连续混凝土挑檐（挑出 1.55m，高 y=3.58..4.22，东南角延伸 1.48m 与东山墙挑檐严丝合缝包角，顶面覆平退台区）
  pushBox(canopyGeos, L + 1.52, 0.58, 1.65, 0.74, 3.88, 0.85);
  pushBox(canopyTopGeos, L + 1.54, 0.06, 4.08, 0.74, 4.20, -0.35);

  // ---------- 078 南立面 6 段（严格东 +X → 西 -X 映射） ----------
  // [Bay 1] 最东：高校警务工作室（招牌东延至 +half+1.48 与东山墙 90° 碰角；墙裙与墙体严守 +half 止线零伸空）
  const b1SignW = (half + 1.48) - 15.85;
  const b1SignCx = 15.85 + b1SignW * 0.5;
  const b1WallW = half - 15.85;
  const b1WallCx = 15.85 + b1WallW * 0.5;
  pushBox(darkGeos, b1SignW + 0.06, 1.02, 0.14, b1SignCx, 3.90, 1.64); // 招牌箱体
  addSignPlane(
    wrap,
    's1_078_police_south',
    1024,
    256,
    (g, W, H) => {
      g.fillStyle = '#234785';
      g.fillRect(0, 0, W, H);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 6;
      g.strokeRect(10, 10, W - 20, H - 20);
      g.fillStyle = '#ffffff';
      g.fillRect(22, H - 30, W - 44, 4);
      drawPoliceLogo(g, 118, H * 0.46, 62);
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '800 84px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      g.fillText('高校警务工作室', 214, H * 0.42);
      g.font = '700 32px "Arial", sans-serif';
      g.fillText('COLLEGE POLICE OFFICE', 218, H * 0.74);
      g.textAlign = 'right';
      g.font = '700 30px "Noto Sans SC", sans-serif';
      g.fillText('— 扬州大学 —', W - 36, H * 0.76);
    },
    b1SignW + 0.04,
    0.98,
    b1SignCx,
    3.90,
    1.72
  );
  // 警务室白框双开清玻璃门 + 深蓝墙裙 + 右侧竖牌 + 左侧警务公示栏 + 邗盾护校 A 字牌
  const polSkirt = new THREE.Mesh(new THREE.BoxGeometry(b1WallW, 1.0, 0.12), policeBlueMat);
  polSkirt.position.set(b1WallCx, 0.52, 0.08);
  wrap.add(polSkirt);
  pushBox(whiteGeos, 2.35, 2.85, 0.14, b1WallCx - 0.15, 1.54, 0.09);
  pushBox(glassGeos, 2.05, 2.55, 0.06, b1WallCx - 0.15, 1.50, 0.15);
  pushBox(whiteGeos, 0.07, 2.55, 0.08, b1WallCx - 0.15, 1.50, 0.17);
  pushBox(whiteGeos, 2.05, 0.07, 0.08, b1WallCx - 0.15, 2.28, 0.17);
  // 右柱警务竖牌
  addSignPlane(
    wrap,
    's1_078_police_vert',
    192,
    512,
    (g, W, H) => {
      g.fillStyle = '#21427a';
      g.fillRect(0, 0, W, H);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 5;
      g.strokeRect(6, 6, W - 12, H - 12);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.font = '700 22px "Noto Sans SC", sans-serif';
      ['扬州市公安局', '邗江分局', '驻扬州大学', '警 务 室'].forEach((t, idx) => {
        g.fillText(t, W * 0.5, 92 + idx * 78);
      });
      g.font = '800 32px "Arial", sans-serif';
      g.fillStyle = '#e8c456';
      g.fillText('POLICE', W * 0.5, H - 56);
    },
    0.48,
    1.55,
    half - 0.52,
    1.85,
    0.16
  );
  // 警务公示栏 + 门前「邗盾护校」立牌 + 东南角石球/石墩
  addSignPlane(
    wrap,
    's1_078_police_board',
    384,
    256,
    (g, W, H) => {
      g.fillStyle = '#f4f6f8';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#1e4a8c';
      g.fillRect(0, 0, W, 62);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.font = '700 34px "Noto Sans SC", sans-serif';
      g.fillText('警 务 公 示 栏', W * 0.5, 42);
      g.fillStyle = '#3c4a5a';
      for (let r = 0; r < 4; r += 1) g.fillRect(28, 92 + r * 34, W - 56, 12);
    },
    0.86,
    0.68,
    16.28,
    1.78,
    0.14
  );
  // 东南角花岗岩圆石球 + 鼓形石墩
  const stoneMat = getCachedSolidMat('#b5b3ac', 0.80);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), stoneMat);
  ball.position.set(half + 0.55, 0.36, 1.85);
  ball.castShadow = true;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.52, 12), stoneMat);
  drum.position.set(half + 0.15, 0.36, 1.92);
  wrap.add(ball, drum);

  // [Bay 2] 东中段 3.5 开间素灰裸挑檐办公区（x: +3.25 .. +15.85, 宽 12.6m）
  // 4 扇白色竖条防盗窗 + 3 扇白色平开单门 + 香槟金牌「信息中心」+ 竖牌「益创空间」+ 2 台叠挂美的空调外机
  for (const wx of [13.98, 10.6, 8.2, 5.8]) {
    pushBox(whiteGeos, 1.24, 1.92, 0.12, wx, 1.92, 0.09);
    pushBox(glassGeos, 1.02, 1.72, 0.06, wx, 1.92, 0.14);
    for (let k = -2; k <= 2; k += 1) {
      pushBox(whiteGeos, 0.035, 1.72, 0.04, wx + k * 0.20, 1.92, 0.17);
    }
  }
  for (const dx of [12.05, 9.4, 4.1]) {
    pushBox(whiteGeos, 1.04, 2.55, 0.12, dx, 1.38, 0.09);
    pushBox(glassGeos, 0.76, 0.52, 0.06, dx, 2.28, 0.15);
  }
  // 香槟金「信息中心 / 校园一卡通服务点」牌（严密避开左右门框与防盗窗，零共面闪面）
  addSignPlane(
    wrap,
    's1_078_info_plaque',
    384,
    220,
    (g, W, H) => {
      g.fillStyle = '#cbb686';
      g.fillRect(0, 0, W, H);
      g.strokeStyle = '#7c6b45';
      g.lineWidth = 8;
      g.strokeRect(8, 8, W - 16, H - 16);
      g.fillStyle = '#1b1d20';
      g.textAlign = 'center';
      g.font = '800 48px "Noto Sans SC", sans-serif';
      g.fillText('信息中心', W * 0.5, 86);
      g.font = '700 32px "Noto Sans SC", sans-serif';
      g.fillText('校园一卡通服务点', W * 0.5, 152);
    },
    0.58,
    0.38,
    13.02,
    1.88,
    0.15,
    0,
    { glow: 0.2 }
  );
  // 「益创空间」竖牌
  addSignPlane(
    wrap,
    's1_078_yichuang',
    160,
    420,
    (g, W, H) => {
      g.fillStyle = '#e5e0d4';
      g.fillRect(0, 0, W, H);
      g.strokeStyle = '#7d5b42';
      g.lineWidth = 8;
      g.strokeRect(6, 6, W - 12, H - 12);
      g.fillStyle = '#5e231c';
      g.textAlign = 'center';
      g.font = '800 66px "Noto Serif SC", "KaiTi", serif';
      ['益', '创', '空', '间'].forEach((ch, idx) => g.fillText(ch, W * 0.5, 92 + idx * 82));
    },
    0.38,
    1.05,
    4.92,
    1.82,
    0.15,
    0,
    { glow: 0.2 }
  );
  // 东端上下叠挂 2 台美的空调外机（x=15.08 严密避开防盗窗与公示栏）+ 挑檐顶 1 台外机（紧靠电信 5G 东边）
  pushBox(whiteGeos, 0.80, 0.56, 0.34, 15.08, 1.55, 0.24);
  pushBox(whiteGeos, 0.80, 0.56, 0.34, 15.08, 2.35, 0.24);
  pushBox(whiteGeos, 0.84, 0.58, 0.36, 3.65, 4.50, 0.95);

  // [Bay 3] 中东段：中国电信 CHINA TELECOM · 校园一卡通充值点 · 5G hello（x: -4.15 .. +3.25, 宽 7.4m）
  const b3W = 7.4;
  const b3Cx = -4.15 + b3W * 0.5;
  pushBox(darkGeos, b3W, 1.06, 0.14, b3Cx, 3.92, 1.64);
  addSignPlane(
    wrap,
    's1_078_telecom',
    1280,
    256,
    (g, W, H) => {
      // 弧线分色：左 68% 宝蓝渐变 + 右 32% 纯白
      const blueGrad = g.createLinearGradient(0, 0, W * 0.72, 0);
      blueGrad.addColorStop(0, '#2252a3');
      blueGrad.addColorStop(1, '#3b79c9');
      g.fillStyle = blueGrad;
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#f4f6f8';
      g.beginPath();
      g.moveTo(W * 0.68, 0);
      g.lineTo(W, 0);
      g.lineTo(W, H);
      g.lineTo(W * 0.64, H);
      g.quadraticCurveTo(W * 0.70, H * 0.5, W * 0.68, 0);
      g.closePath();
      g.fill();

      // 电信图标简绘
      g.strokeStyle = '#ffffff';
      g.lineWidth = 10;
      g.beginPath();
      g.arc(98, H * 0.42, 42, 0.25, Math.PI * 1.85);
      g.stroke();
      g.beginPath();
      g.arc(112, H * 0.48, 28, Math.PI * 0.9, Math.PI * 2.5);
      g.stroke();

      g.fillStyle = '#ffffff';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '800 84px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      g.fillText('中国电信', 175, H * 0.36);
      g.font = '700 28px "Arial", sans-serif';
      g.fillText('CHINA TELECOM', 178, H * 0.64);
      g.fillStyle = '#e8f1ff';
      g.font = '700 32px "Noto Sans SC", sans-serif';
      g.fillText('校园一卡通充值点', 540, H * 0.52);

      // 右侧白底 5G hello
      g.font = '900 132px "Arial", sans-serif';
      g.fillStyle = '#2456a4';
      g.fillText('5', W * 0.72, H * 0.50);
      g.fillStyle = '#c93b52';
      g.fillText('G', W * 0.81, H * 0.50);
      g.fillStyle = '#2456a4';
      g.font = '700 28px "Arial", sans-serif';
      g.fillText('hello', W * 0.855, H * 0.76);
    },
    b3W - 0.04,
    1.02,
    b3Cx,
    3.92,
    1.72
  );
  // 电信檐下红条横幅（顶缘 y=3.38 紧贴招牌箱体底沿 y=3.39，零悬空零裁字 + 实体背板）
  pushBox(darkGeos, b3W - 0.26, 0.32, 0.06, b3Cx, 3.22, 1.62);
  addSignPlane(
    wrap,
    's1_078_telecom_banner',
    1024,
    96,
    (g, W, H) => {
      g.fillStyle = '#961e22';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#fef08a';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 36px "Noto Sans SC", sans-serif';
      g.fillText('电信学子卡 · 超大流量 · 高速宽带不限时 · 开学礼包大优惠', W * 0.5, H * 0.52);
    },
    b3W - 0.3,
    0.32,
    b3Cx,
    3.22,
    1.66
  );
  // 电信无框双开玻璃门 + 东墙「校园新风尚 AI我主场」海报
  pushBox(silverFrameMat ? frameGeos : whiteGeos, 3.0, 2.9, 0.12, b3Cx - 1.35, 1.56, 0.09);
  pushBox(glassGeos, 2.8, 2.7, 0.06, b3Cx - 1.35, 1.54, 0.15);
  addSignPlane(
    wrap,
    's1_078_telecom_poster',
    512,
    512,
    (g, W, H) => {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#2a75d0');
      gr.addColorStop(1, '#123e84');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.font = '800 58px "Noto Sans SC", sans-serif';
      g.fillText('校园新风尚', W * 0.5, 150);
      g.fillStyle = '#ffe066';
      g.font = '900 72px "Noto Sans SC", sans-serif';
      g.fillText('AI 我主场', W * 0.5, 255);
      g.fillStyle = '#d8ebff';
      g.font = '600 32px "Noto Sans SC", sans-serif';
      g.fillText('新起点 · 向未来 · 从电信开始', W * 0.5, 365);
    },
    2.7,
    2.55,
    b3Cx + 1.85,
    1.62,
    0.16,
    0,
    { glow: 0.28 }
  );

  // [Bay 4] 中西段：印仓 打字/复印 + 酒红柱「丹阳眼镜直销」（x: -8.35 .. -4.15, 宽 4.2m）
  const b4W = 4.2;
  const b4Cx = -8.35 + b4W * 0.5;
  pushBox(darkGeos, b4W, 1.06, 0.14, b4Cx, 3.92, 1.64);
  addSignPlane(
    wrap,
    's1_078_yincang',
    768,
    256,
    (g, W, H) => {
      g.fillStyle = '#c93734';
      g.fillRect(0, 0, W, H);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 8;
      g.strokeRect(10, 10, W - 20, H - 20);
      g.fillStyle = '#ffffff';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '900 128px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      g.fillText('印 仓', 76, H * 0.52);
      g.font = '700 54px "Noto Sans SC", sans-serif';
      g.fillText('打 字', 495, H * 0.34);
      g.fillText('复 印', 495, H * 0.70);
    },
    b4W - 0.04,
    1.02,
    b4Cx,
    3.92,
    1.72
  );
  // 东柱酒红「丹阳眼镜直销」+ 眼镜橱窗 + 西侧白框玻璃门
  const winePillar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 3.55, 0.24), wineRedMat);
  winePillar.position.set(-4.38, 1.82, 0.14);
  wrap.add(winePillar);
  addSignPlane(
    wrap,
    's1_078_glasses_vert',
    160,
    512,
    (g, W, H) => {
      g.fillStyle = '#6b1d24';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.font = '800 52px "Noto Sans SC", sans-serif';
      ['丹', '阳', '眼', '镜', '直', '销'].forEach((ch, idx) => g.fillText(ch, W * 0.5, 72 + idx * 72));
    },
    0.50,
    2.45,
    -4.38,
    1.88,
    0.27
  );
  pushBox(whiteGeos, 3.25, 2.85, 0.12, b4Cx - 0.26, 1.54, 0.09);
  pushBox(glassGeos, 1.42, 2.42, 0.06, b4Cx + 0.55, 1.48, 0.15);
  pushBox(glassGeos, 1.42, 2.55, 0.06, b4Cx - 1.05, 1.50, 0.15);
  addSignPlane(
    wrap,
    's1_078_glasses_strip',
    384,
    80,
    (g, W, H) => {
      g.fillStyle = '#b91c1c';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 34px "Noto Sans SC", sans-serif';
      g.fillText('眼镜定配 · 专业验光', W * 0.5, H * 0.52);
    },
    1.62,
    0.28,
    b4Cx + 0.55,
    2.82,
    0.17
  );

  // [Bay 5] 窄间断素灰裸挑檐（x: -11.35 .. -8.35, 宽 3.0m）— 檐顶搁 2 台空调外机
  pushBox(whiteGeos, 0.84, 0.58, 0.36, -9.25, 4.50, 0.95);
  pushBox(whiteGeos, 0.84, 0.58, 0.36, -10.35, 4.50, 0.95);
  pushBox(whiteGeos, 1.15, 2.55, 0.12, -9.85, 1.38, 0.09);

  // [Bay 6] 西南角：中国移动 China Mobile 5G+ · M-ZONE 动感地带（x: -half .. -11.35, 宽 ~9.8m）
  const b6W = half - 11.35;
  const b6Cx = -half + b6W * 0.5;
  pushBox(darkGeos, b6W, 1.08, 0.16, b6Cx, 3.92, 1.64);
  addSignPlane(
    wrap,
    's1_078_cmcc',
    1536,
    256,
    (g, W, H) => {
      g.fillStyle = '#d8542c';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffffff';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      // 西侧（左）：M-ZONE 动感地带
      g.font = '900 58px "Arial", sans-serif';
      g.fillText('M-ZONE', 48, H * 0.36);
      g.fillStyle = '#18181b';
      g.fillRect(46, H * 0.54, 248, 66);
      g.fillStyle = '#ffffff';
      g.font = '900 48px "Noto Sans SC", sans-serif';
      g.fillText('动感地带', 62, H * 0.68);
      // 中间丝带圆环徽标
      g.strokeStyle = '#ffffff';
      g.lineWidth = 10;
      g.beginPath();
      g.ellipse(475, H * 0.50, 62, 46, -0.25, 0, Math.PI * 2);
      g.stroke();
      // 东侧（右）：中国移动 China Mobile 5G+
      g.font = '900 98px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      g.fillText('中国移动', 585, H * 0.40);
      g.font = '700 38px "Arial", sans-serif';
      g.fillText('China Mobile', 592, H * 0.76);
      g.font = '900 108px "Arial", sans-serif';
      g.fillText('5G+', 1145, H * 0.48);
    },
    b6W - 0.04,
    1.04,
    b6Cx,
    3.92,
    1.73
  );
  // 移动檐下深枣红横幅（顶缘 y=3.38 紧贴招牌箱体底沿 y=3.38，零悬空零裁字 + 实体背板）
  pushBox(darkGeos, b6W - 0.26, 0.32, 0.06, b6Cx, 3.22, 1.62);
  addSignPlane(
    wrap,
    's1_078_cmcc_banner',
    1280,
    96,
    (g, W, H) => {
      g.fillStyle = '#6e171c';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#fce7e8';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 38px "Noto Sans SC", sans-serif';
      g.fillText('上大学就用移动AI校园卡 · 凭扬大中国移动手机号码月月领券享好礼！', W * 0.5, H * 0.52);
    },
    b6W - 0.3,
    0.32,
    b6Cx,
    3.22,
    1.66
  );
  // 移动东半玻璃大门 + 门头「瘦西湖校区优质服务厅」
  pushBox(frameGeos, 3.6, 2.9, 0.12, -13.6, 1.56, 0.09);
  pushBox(glassGeos, 3.35, 2.7, 0.06, -13.6, 1.54, 0.15);
  addSignPlane(
    wrap,
    's1_078_cmcc_door_head',
    512,
    96,
    (g, W, H) => {
      g.fillStyle = '#1b2024';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#bef264';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 40px "Noto Sans SC", sans-serif';
      g.fillText('瘦西湖校区优质服务厅', W * 0.5, H * 0.52);
    },
    3.4,
    0.34,
    -13.6,
    3.12,
    0.18
  );
  // 中间明黄竖柱「宿舍宽带办理点」
  const yPillar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 3.55, 0.24), yellowPillarMat);
  yPillar.position.set(-15.95, 1.82, 0.14);
  wrap.add(yPillar);
  addSignPlane(
    wrap,
    's1_078_cmcc_broadband',
    160,
    512,
    (g, W, H) => {
      g.fillStyle = '#d9ca29';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#111827';
      g.textAlign = 'center';
      g.font = '900 48px "Noto Sans SC", sans-serif';
      ['宿', '舍', '宽', '带', '办', '理', '点'].forEach((ch, idx) => g.fillText(ch, W * 0.5, 64 + idx * 62));
    },
    0.54,
    2.50,
    -15.95,
    1.86,
    0.27
  );
  // 西半「Token畅享来移动 · WorkBuddy联名版」橙蓝大海报
  addSignPlane(
    wrap,
    's1_078_cmcc_token_poster',
    768,
    512,
    (g, W, H) => {
      const gr = g.createLinearGradient(0, 0, W, H);
      gr.addColorStop(0, '#e05a2b');
      gr.addColorStop(1, '#b8321b');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#bbf7d0';
      g.textAlign = 'center';
      g.font = '900 66px "Noto Sans SC", sans-serif';
      g.fillText('Token 畅享来移动', W * 0.5, 108);
      g.fillStyle = '#b91c1c';
      g.fillRect(108, 152, W - 216, 68);
      g.fillStyle = '#ffffff';
      g.font = '800 40px "Noto Sans SC", sans-serif';
      g.fillText('8200万 Tokens 免费体验', W * 0.5, 198);
      g.fillStyle = '#fef3c7';
      g.font = '700 32px "Noto Sans SC", sans-serif';
      g.fillText('中国移动 算力豆 & WorkBuddy 联名版', W * 0.5, 278);
      g.fillStyle = '#ffffff';
      g.font = '700 28px "Noto Sans SC", sans-serif';
      g.fillText('课程学习  ｜  论文科研  ｜  实习求职', W * 0.5, 420);
    },
    4.1,
    2.55,
    -18.6,
    1.62,
    0.16,
    0,
    { glow: 0.30 }
  );

  addMerged(wrap, baseGeos, tileWallMat);
  addMerged(wrap, plinthGeos, darkPlinthMat);
  addMerged(wrap, canopyGeos, canopyMat);
  addMerged(wrap, canopyTopGeos, canopySnowTop, { castShadow: false });
  addMerged(wrap, frameGeos, silverFrameMat);
  addMerged(wrap, darkGeos, darkFrameMat);
  addMerged(wrap, whiteGeos, whiteMat);
  addMerged(wrap, glassGeos, shopGlassMat, { castShadow: false });
  addUpperAcAndPipes(wrap, L, floors, plinthH, { wallZFn: (x) => frame.southLocalZAt(x), seed: 1 });

  // ---------- 078 东山墙（高校警务工作室包角 + 警务蓝墙裙 + 4 联橱窗 + 红色微型消防站） ----------
  const eastG = makeGableWrap(ring, obb, 1, 0);
  if (eastG) {
    // 局部 -X = 南（临街东南角，需向南延展 2.25m 覆盖 1F 底商退台侧面 + 1.65m 挑檐包角），+X = 北
    const el = eastG.len; // ~9.8m
    const southExt = 2.30; // 与 078 1F 底商前沿对齐
    const canopySouthExt = southExt + 1.65;
    const totalCanopyLen = el + canopySouthExt;
    const canopyCx = (el * 0.5 - (el * 0.5 + canopySouthExt)) * 0.5;
    const eg = [];
    const egTop = [];
    pushBox(eg, totalCanopyLen, 0.58, 1.50, canopyCx, 3.88, 0.75);
    pushBox(egTop, totalCanopyLen + 0.02, 0.06, 1.52, canopyCx, 4.20, 0.75);
    addMerged(eastG.wrap, eg, canopyMat);
    addMerged(eastG.wrap, egTop, canopySnowTop, { castShadow: false });

    // 东山墙南端 1F 退台侧墙警务蓝墙裙延续（严丝合缝包裹东南角）
    const blueLen = totalCanopyLen - 2.1; // 北端留约 2.1m 素灰裸挑檐
    const blueCx = (-el * 0.5 - canopySouthExt) + blueLen * 0.5;
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(blueLen, 1.02, 0.14), darkFrameMat);
    signBox.position.set(blueCx, 3.90, 1.44);
    eastG.wrap.add(signBox);
    addSignPlane(
      eastG.wrap,
      's1_078_police_east',
      1280,
      256,
      (g, W, H) => {
        g.fillStyle = '#234785';
        g.fillRect(0, 0, W, H);
        g.strokeStyle = '#ffffff';
        g.lineWidth = 6;
        g.strokeRect(10, 10, W - 20, H - 20);
        drawPoliceLogo(g, 118, H * 0.48, 60);
        g.fillStyle = '#ffffff';
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.font = '800 84px "Noto Sans SC", "Microsoft YaHei", sans-serif';
        g.fillText('高校警务工作室', 216, H * 0.42);
        g.font = '700 32px "Arial", sans-serif';
        g.fillText('COLLEGE POLICE OFFICE  ·  扬州大学', 218, H * 0.76);
      },
      blueLen - 0.04,
      0.98,
      blueCx,
      3.90,
      1.52
    );

    // 警务深蓝墙裙（1.0m 高，贯通全山墙及南延退台）+ 4 联公安橱窗 + 红色「微型消防站」双门铁柜 + 标语牌
    const skirtLen = el + southExt;
    const eSkirt = new THREE.Mesh(new THREE.BoxGeometry(skirtLen, 1.0, 0.12), policeBlueMat);
    eSkirt.position.set(-southExt * 0.5, 0.50, 0.06);
    eastG.wrap.add(eSkirt);
    addSignPlane(
      eastG.wrap,
      's1_078_police_showcase',
      1024,
      320,
      (g, W, H) => {
        g.fillStyle = '#dbe4ef';
        g.fillRect(0, 0, W, H);
        g.fillStyle = '#1f427d';
        g.fillRect(0, 0, W, 62);
        g.fillStyle = '#ffffff';
        g.font = '700 32px "Noto Sans SC", sans-serif';
        g.fillText('公安  POLICE  ·  平安校园法治宣传橱窗', 28, 42);
        for (let i = 0; i < 4; i += 1) {
          g.fillStyle = '#f8fafc';
          g.fillRect(18 + i * 250, 80, 232, 222);
          g.strokeStyle = '#94a3b8';
          g.lineWidth = 4;
          g.strokeRect(18 + i * 250, 80, 232, 222);
          g.fillStyle = '#334155';
          g.fillRect(36 + i * 250, 108, 196, 18);
          g.fillStyle = '#cbd5e1';
          g.fillRect(36 + i * 250, 144, 196, 128);
        }
      },
      3.8,
      1.35,
      -el * 0.24,
      1.85,
      0.13,
      0,
      { glow: 0.22 }
    );
    // 红色「微型消防站」立式双门铁柜
    const fireCab = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.85, 0.44), getCachedSolidMat('#a8282d', 0.56, 0.22));
    fireCab.position.set(0.45, 0.94, 0.24);
    fireCab.castShadow = true;
    eastG.wrap.add(fireCab);
    addSignPlane(
      eastG.wrap,
      's1_078_fire_station',
      256,
      420,
      (g, W, H) => {
        g.fillStyle = '#a8282d';
        g.fillRect(0, 0, W, H);
        g.strokeStyle = '#fecaca';
        g.lineWidth = 6;
        g.strokeRect(10, 10, W - 20, H - 20);
        g.fillStyle = '#ffffff';
        g.textAlign = 'center';
        g.font = '800 44px "Noto Sans SC", sans-serif';
        ['微', '型', '消', '防', '站'].forEach((ch, idx) => g.fillText(ch, W * 0.5, 76 + idx * 70));
      },
      0.92,
      1.62,
      0.45,
      0.96,
      0.47,
      0,
      { glow: 0.24 }
    );
    // 标语牌「学思想 强党性 / 重实践 建新功」
    addSignPlane(
      eastG.wrap,
      's1_078_east_slogan',
      512,
      256,
      (g, W, H) => {
        g.fillStyle = '#faf6f0';
        g.fillRect(0, 0, W, H);
        g.strokeStyle = '#c8232c';
        g.lineWidth = 12;
        g.strokeRect(8, 8, W - 16, H - 16);
        g.fillStyle = '#b91c1c';
        g.textAlign = 'center';
        g.font = '800 48px "Noto Sans SC", sans-serif';
        g.fillText('学思想  强党性', W * 0.5, 98);
        g.fillText('重实践  建新功', W * 0.5, 178);
      },
      1.75,
      0.92,
      el * 0.34,
      1.85,
      0.13,
      0,
      { glow: 0.20 }
    );
    bGroup.add(eastG.wrap);
  }

  // ---------- 078 西山墙（平直无挑檐 + 官方 078 蓝白楼牌 + 免费领口罩机 + 3 块文明校园宣传栏） ----------
  const westG = makeGableWrap(ring, obb, -1, 0);
  if (westG) {
    // 局部 +X = 南（西南角），-X = 北（避开南延底商退台遮挡，楼牌与口罩机置于巷口开阔可见段）
    const wl = westG.len; // ~10.3m
    drawOfficialBuildingPlate(westG.wrap, '078', wl * 0.28, 2.75, 0.14);
    // 深绿「免费领口罩」立式机箱
    const maskBox = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.38, 0.28), getCachedSolidMat('#1d6a4e', 0.62));
    maskBox.position.set(wl * 0.24, 1.15, 0.18);
    westG.wrap.add(maskBox);
    // 3 块并排校园文化宣传栏（自北向南 = -X 到 +X）
    const boards = [
      { key: 's1_078_wb1', bg: '#dcebf7', accent: '#1e4e8c', title: '人民有信仰', sub: '国家有力量 · 民族有希望' },
      { key: 's1_078_wb2', bg: '#d4eee3', accent: '#1b6d54', title: '共创全国文明城市', sub: '共建和谐美丽校园' },
      { key: 's1_078_wb3', bg: '#f6efe4', accent: '#b91c1c', title: '文明校园“六好”标准', sub: '思想道德 · 领导班子 · 教师队伍 · 校园文化' },
    ];
    boards.forEach((bd, idx) => {
      const bx = -wl * 0.32 + idx * 2.35;
      addSignPlane(
        westG.wrap,
        bd.key,
        512,
        320,
        (g, W, H) => {
          g.fillStyle = bd.bg;
          g.fillRect(0, 0, W, H);
          g.fillStyle = bd.accent;
          g.fillRect(0, 0, W, 68);
          g.strokeStyle = '#475569';
          g.lineWidth = 8;
          g.strokeRect(4, 4, W - 8, H - 8);
          g.fillStyle = '#ffffff';
          g.textAlign = 'center';
          g.font = '800 36px "Noto Sans SC", sans-serif';
          g.fillText(bd.title, W * 0.5, 45);
          g.fillStyle = '#1e293b';
          g.font = '700 28px "Noto Sans SC", sans-serif';
          g.fillText(bd.sub, W * 0.5, 175);
        },
        2.05,
        1.25,
        bx,
        1.78,
        0.12,
        0,
        { glow: 0.18 }
      );
    });
    bGroup.add(westG.wrap);
  }
}

// ============================================================================
// 079 学生公寓底商精修（西栋，南立面 40.55m 5大单元 + 蓝灰台基护栏 + 东山墙润之赞/战斗鸡排/蜜雪冰城 + 西山墙）
// ============================================================================
function build079Storefronts(bGroup, ring, obb, frame, { plinthH, floors }) {
  const south = makeGableWrap(ring, obb, 0, 1);
  if (!south) return;
  const wrap = south.wrap;
  const L = south.len; // ~40.55m; +X = 东, -X = 西, +Z = 南
  const half = L * 0.5;
  bGroup.add(wrap);

  const canopyMat = getCachedSolidMat('#d6d3c8', 0.86);
  const canopySnowTop = applyRoofSnow(getCachedSolidMat('#cfccc0', 0.86));
  const beigeWallMat = getCachedSolidMat('#ddd4be', 0.84);
  const charcoalMat = getCachedSolidMat('#343739', 0.80);
  const wineRedMat = getCachedSolidMat('#6d1922', 0.72);
  const railMat = getCachedSolidMat('#5e7080', 0.44, 0.54);
  const silverFrameMat = getCachedSolidMat('#c2c6c9', 0.36, 0.58);
  const darkFrameMat = getCachedSolidMat('#1e2022', 0.46, 0.44);
  const whiteMat = getCachedSolidMat('#eff0f2', 0.76);
  const milkBlueMat = getCachedSolidMat('#2693d5', 0.52);
  const vendGreenMat = getCachedSolidMat('#4fa63b', 0.54);
  const vendRedMat = getCachedSolidMat('#c82026', 0.52);
  const sidewalkMat = getCachedSolidMat('#9ea2a4', 0.90);
  const shopGlassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#243844'),
    color: '#a8c2d0',
    roughness: 0.14,
    metalness: 0.40,
  });

  const canopyGeos = [];
  const canopyTopGeos = [];
  const frameGeos = [];
  const darkGeos = [];
  const glassGeos = [];
  const railGeos = [];
  const plinthGeos = [];
  const beigeGeos = [];

  // 1) 首层连续混凝土悬挑雨棚（全长 40.55m，东端延出 1.48m 与东山墙挑檐严丝合缝碰角）
  pushBox(canopyGeos, L + 1.50, 0.42, 1.62, 0.72, 3.68, 0.82);
  pushBox(canopyTopGeos, L + 1.52, 0.06, 1.64, 0.72, 3.92, 0.82);

  // 阶梯式人行道台基（自东向西缓升：东段 1 级 0.18m → 中段 2 级 0.32m → 西段教育超市高台 0.50m）
  pushBox(plinthGeos, 14.8, 0.18, 2.2, half - 7.4, 0.09, 1.15);
  pushBox(plinthGeos, 5.2, 0.32, 2.2, 2.9, 0.16, 1.15);
  pushBox(plinthGeos, 20.6, 0.50, 2.25, -half + 10.3, 0.25, 1.16);
  // 出口 3 级台阶 + 入口 3 级台阶
  for (const sx of [-4.6, -15.1]) {
    for (let s = 0; s < 3; s += 1) {
      pushBox(plinthGeos, 2.6, 0.16 * (3 - s), 0.32, sx, 0.08 * (3 - s), 2.38 + s * 0.30);
    }
  }
  // 蓝灰方管竖栅护栏（沿西段 0.50m 高台边缘，在出口 x=-4.6 与入口 x=-15.1 处断开）
  const addGuardrailSpan = (x0, x1) => {
    const span = x1 - x0;
    if (span < 0.6) return;
    const cx = (x0 + x1) * 0.5;
    pushBox(railGeos, span, 0.055, 0.055, cx, 1.38, 2.22);
    pushBox(railGeos, span, 0.045, 0.045, cx, 0.62, 2.22);
    const nPosts = Math.max(2, Math.round(span / 0.42));
    for (let i = 0; i <= nPosts; i += 1) {
      const px = x0 + (i / nPosts) * span;
      pushBox(railGeos, 0.035, 0.88, 0.035, px, 0.94, 2.22);
    }
  };
  addGuardrailSpan(-3.2, 0.4);
  addGuardrailSpan(-13.7, -6.0);
  addGuardrailSpan(-half + 0.1, -16.5);
  // 西南端端头短护栏折返
  pushBox(railGeos, 0.055, 0.055, 2.1, -half + 0.12, 1.38, 1.18);
  pushBox(railGeos, 0.045, 0.045, 2.1, -half + 0.12, 0.62, 1.18);

  // ---------- 079 南立面 5 大商铺功能单元（自东 +X → 西 -X） ----------
  // [Unit 1] 最东：润之赞 扬师院水果店（x: +14.8 .. +half+1.46，东南角与东山墙绿招 90° 严密包角）
  const u1W = (half + 1.46) - 14.8;
  const u1Cx = 14.8 + u1W * 0.5;
  pushBox(darkGeos, u1W + 0.06, 1.12, 0.16, u1Cx, 4.02, 1.62);
  addSignPlane(
    wrap,
    's1_079_fruit_south',
    1024,
    256,
    (g, W, H) => {
      g.fillStyle = '#56a74a';
      g.fillRect(0, 0, W, H);
      g.strokeStyle = '#eef5ed';
      g.lineWidth = 8;
      g.strokeRect(8, 8, W - 16, H - 16);
      // 柠檬黄水平分隔线
      g.fillStyle = '#e7dc3b';
      g.fillRect(36, H * 0.56, W * 0.70, 7);
      // 右侧东角水果条
      g.fillStyle = '#3f8f3b';
      g.fillRect(W * 0.76, 14, W * 0.24 - 14, H - 28);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '900 96px "Noto Serif SC", "KaiTi", serif';
      g.fillText('润 之 赞', W * 0.39, H * 0.32);
      g.font = '800 54px "Noto Sans SC", sans-serif';
      g.fillText('扬师院水果店', W * 0.39, H * 0.78);
      g.font = '700 34px "Noto Sans SC", sans-serif';
      g.fillText('水果捞', W * 0.875, H * 0.26);
      g.fillText('果  切', W * 0.875, H * 0.52);
      g.fillText('鲜榨果汁', W * 0.875, H * 0.78);
    },
    u1W + 0.04,
    1.08,
    u1Cx,
    4.02,
    1.71
  );
  // 水果店卷帘盒 + 双开玻璃门 + 门前果盒架 + 蓝白冷藏柜
  pushBox(frameGeos, u1W - 0.3, 0.34, 0.32, u1Cx, 3.22, 0.22);
  pushBox(frameGeos, 2.4, 2.8, 0.10, u1Cx, 1.58, 0.08);
  pushBox(glassGeos, 2.2, 2.6, 0.05, u1Cx, 1.56, 0.14);
  const fRack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.72, 0.55), getCachedSolidMat('#d97706', 0.78));
  fRack.position.set(u1Cx + 0.4, 0.54, 0.95);
  wrap.add(fRack);

  // [Unit 2] 东数第 2 间：Cotti Coffee 库迪咖啡（x: +11.2 .. +14.8, 宽 3.6m）
  const u2W = 3.6;
  const u2Cx = 11.2 + u2W * 0.5;
  pushBox(darkGeos, u2W, 1.12, 0.16, u2Cx, 4.02, 1.62);
  addSignPlane(
    wrap,
    's1_079_cotti',
    768,
    256,
    (g, W, H) => {
      g.fillStyle = '#2c2623';
      g.fillRect(0, 0, W, H);
      // 竖向咖啡棕木纹格栅
      for (let x = 0; x < W; x += 22) {
        g.fillStyle = x % 44 === 0 ? '#362e2a' : '#231e1b';
        g.fillRect(x, 0, 12, H);
      }
      g.strokeStyle = '#141414';
      g.lineWidth = 12;
      g.strokeRect(6, 6, W - 12, H - 12);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 84px "Arial", sans-serif';
      g.fillText('Cotti Coffee', W * 0.5, H * 0.36);
      g.font = '700 60px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      g.fillText('库 迪 咖 啡', W * 0.5, H * 0.74);
    },
    u2W - 0.04,
    1.08,
    u2Cx,
    4.02,
    1.71
  );
  // 深炭灰门框 + 3 枚暖白筒灯 + 仿真常春藤条 + 天蓝「家家养的牛」立式冷柜
  pushBox(darkGeos, u2W, 3.45, 0.18, u2Cx, 1.90, 0.10);
  pushBox(glassGeos, 2.35, 2.65, 0.06, u2Cx + 0.15, 1.62, 0.20);
  const ivyBar = new THREE.Mesh(new THREE.BoxGeometry(u2W - 0.2, 0.22, 0.24), getCachedSolidMat('#2a4e29', 0.90));
  ivyBar.position.set(u2Cx, 3.42, 0.65);
  const milkCooler = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.88, 0.62), milkBlueMat);
  milkCooler.position.set(11.65, 1.12, 0.52);
  milkCooler.castShadow = true;
  wrap.add(ivyBar, milkCooler);

  // [Unit 3] 东数第 3 间：中国联通 China unicom 5Gⁿ 智慧生活馆（x: +5.4 .. +11.2, 宽 5.8m）
  const u3W = 5.8;
  const u3Cx = 5.4 + u3W * 0.5;
  pushBox(darkGeos, u3W, 1.12, 0.16, u3Cx, 4.02, 1.62);
  addSignPlane(
    wrap,
    's1_079_unicom',
    1280,
    256,
    (g, W, H) => {
      // 三段红白撞色：左 32% 白底联通 + 中 36% 正红 5Gⁿ + 右 32% 白底智慧生活馆
      g.fillStyle = '#f2f3f5';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#c9282d';
      g.fillRect(0, H - 16, W * 0.34, 16);
      g.fillRect(W * 0.32, 0, W * 0.36, H);
      g.fillRect(W * 0.66, 0, W * 0.34, 14);
      // 左侧立体中国结标 + 中国联通
      g.strokeStyle = '#e51e32';
      g.lineWidth = 10;
      g.strokeRect(44, H * 0.28, 56, 56);
      g.fillStyle = '#22262a';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '800 54px "Noto Sans SC", sans-serif';
      g.fillText('中国联通', 124, H * 0.38);
      g.font = '700 26px "Arial", sans-serif';
      g.fillStyle = '#525860';
      g.fillText('China unicom', 128, H * 0.68);
      // 中间超大白字 5Gⁿ
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.font = '900 132px "Arial", sans-serif';
      g.fillText('5Gⁿ', W * 0.50, H * 0.54);
      // 右侧智慧生活馆
      g.fillStyle = '#262b30';
      g.font = '800 62px "Noto Sans SC", sans-serif';
      g.fillText('智慧生活馆', W * 0.83, H * 0.52);
    },
    u3W - 0.04,
    1.08,
    u3Cx,
    4.02,
    1.71
  );
  // 联通檐下蓝青渐变横幅「烟花三月下扬州，锦绣前程在扬大！」（紧贴挑檐底面 y=3.47 + 实体背板）
  pushBox(darkGeos, u3W - 0.26, 0.34, 0.06, u3Cx, 3.30, 1.52);
  addSignPlane(
    wrap,
    's1_079_unicom_banner',
    1024,
    96,
    (g, W, H) => {
      const gr = g.createLinearGradient(0, 0, W, 0);
      gr.addColorStop(0, '#1f4b99');
      gr.addColorStop(1, '#2979b9');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#fef08a';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 40px "Noto Serif SC", "KaiTi", serif';
      g.fillText('烟花三月下扬州，锦绣前程在扬大！', W * 0.5, H * 0.52);
    },
    u3W - 0.3,
    0.34,
    u3Cx,
    3.30,
    1.56
  );
  pushBox(frameGeos, u3W - 0.4, 2.95, 0.12, u3Cx, 1.66, 0.08);
  pushBox(glassGeos, u3W - 0.7, 2.75, 0.06, u3Cx, 1.64, 0.14);
  // 西侧立柱天蓝竖幅「AI随卡 酷炫升级」
  addSignPlane(
    wrap,
    's1_079_unicom_pillar',
    160,
    512,
    (g, W, H) => {
      g.fillStyle = '#2693d5';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.font = '900 46px "Noto Sans SC", sans-serif';
      g.fillText('AI', W * 0.5, 86);
      ['随', '卡', '酷', '炫', '升', '级'].forEach((ch, idx) => g.fillText(ch, W * 0.5, 148 + idx * 58));
    },
    0.56,
    2.75,
    5.68,
    1.76,
    0.22
  );

  // [Unit 4 + Unit 5 上方联合冷灰门头] 覆盖 揚大文創 + 教育超市 + 中国移动 5G⁺⁺（x: -13.6 .. +5.4, 长 19.0m）
  // 注意：最西端 x: -half .. -13.6（约 6.68m）保持原建筑裸白混凝土悬挑雨棚，不装商业门头！
  const supHeadW = 19.0;
  const supHeadCx = -13.6 + supHeadW * 0.5; // -4.1
  pushBox(darkGeos, supHeadW, 1.18, 0.16, supHeadCx, 4.06, 1.62);
  addSignPlane(
    wrap,
    's1_079_supermarket_cmcc_fascia',
    2048,
    256,
    (g, W, H) => {
      g.fillStyle = '#d8dedb';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#3a3e40';
      g.fillRect(0, 0, W, 18);
      g.fillStyle = '#a3afa9';
      g.fillRect(0, H - 10, W, 10);

      // 左侧（西段 0..42%）：中国移动 China Mobile 5G⁺⁺
      g.strokeStyle = '#1a5bb5';
      g.lineWidth = 10;
      g.beginPath();
      g.ellipse(112, H * 0.52, 48, 36, -0.25, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = '#7ac143';
      g.lineWidth = 7;
      g.beginPath();
      g.arc(118, H * 0.54, 24, 0.2, Math.PI * 1.4);
      g.stroke();

      g.fillStyle = '#1e4ea1';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '900 74px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      g.fillText('中国移动', 184, H * 0.42);
      g.font = '700 32px "Arial", sans-serif';
      g.fillText('China Mobile', 188, H * 0.74);
      g.fillStyle = '#2158b8';
      g.font = '900 108px "Arial", sans-serif';
      g.fillText('5G⁺⁺', 525, H * 0.52);

      // 中央蓝色竖向分隔符 |
      g.fillStyle = '#1e5ab8';
      g.fillRect(W * 0.42, 44, 12, H - 88);

      // 右侧（中东段 44..100%）：教育超市 扬州大学瘦西湖店
      g.fillStyle = '#23489b';
      g.font = 'italic 900 102px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      g.fillText('教育超市', W * 0.455, H * 0.44);
      g.font = '800 62px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      g.fillText('扬州大学瘦西湖店', W * 0.695, H * 0.45);
      g.fillStyle = '#3b64b8';
      g.font = '700 28px "Arial", sans-serif';
      g.fillText('SCHOOL SUPPLY SUPERMARKET   YANGZHOU UNIVERSITY STORE', W * 0.46, H * 0.80);
    },
    supHeadW - 0.04,
    1.14,
    supHeadCx,
    4.06,
    1.71
  );

  // [Unit 4 底层] 揚大文創（x: +0.4 .. +5.4, 宽 5.0m）— 深酒红饰面板 + 竖排白书法「揚大文創」+ 黑框双门/橱窗
  const u4W = 5.0;
  const u4Cx = 0.4 + u4W * 0.5;
  const wineBack = new THREE.Mesh(new THREE.BoxGeometry(u4W, 3.25, 0.24), wineRedMat);
  wineBack.position.set(u4Cx, 1.94, 0.14);
  wrap.add(wineBack);
  pushBox(darkGeos, 1.9, 2.7, 0.10, u4Cx + 0.55, 1.68, 0.24);
  pushBox(glassGeos, 1.7, 2.5, 0.06, u4Cx + 0.55, 1.66, 0.29);
  pushBox(darkGeos, 1.75, 2.25, 0.10, u4Cx - 1.32, 1.88, 0.24);
  pushBox(glassGeos, 1.55, 2.05, 0.06, u4Cx - 1.32, 1.88, 0.29);
  addSignPlane(
    wrap,
    's1_079_yzu_creative',
    180,
    512,
    (g, W, H) => {
      g.fillStyle = '#6d1922';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#f5f3ee';
      g.textAlign = 'center';
      g.font = '800 66px "Noto Serif SC", "KaiTi", serif';
      ['揚', '大', '文', '創'].forEach((ch, idx) => g.fillText(ch, W * 0.5, 96 + idx * 96));
    },
    0.66,
    2.45,
    4.98,
    2.02,
    0.28
  );

  // [Unit 5 底层] 教育超市西半段（x: -half .. +0.4）
  // 5-1) 售货机与公示墙（x: -3.2 .. +0.4）
  pushBox(beigeGeos, 3.6, 3.1, 0.14, -1.4, 2.04, 0.08);
  const vMilk = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.88, 0.72), vendGreenMat);
  vMilk.position.set(-0.35, 1.44, 0.48);
  vMilk.castShadow = true;
  const vRed1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.88, 0.72), vendRedMat);
  vRed1.position.set(-1.45, 1.44, 0.48);
  vRed1.castShadow = true;
  const vRed2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.88, 0.72), vendRedMat);
  vRed2.position.set(-2.55, 1.44, 0.48);
  vRed2.castShadow = true;
  const aedBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.16), whiteMat);
  aedBox.position.set(-0.25, 2.75, 0.20);
  wrap.add(vMilk, vRed1, vRed2, aedBox);

  // 5-2) 出口玻璃双门（x: -6.0 .. -3.2）
  pushBox(frameGeos, 2.65, 2.85, 0.14, -4.6, 1.92, 0.10);
  pushBox(glassGeos, 2.42, 2.65, 0.06, -4.6, 1.90, 0.16);
  addSignPlane(
    wrap,
    's1_079_exit_tag',
    256,
    96,
    (g, W, H) => {
      g.fillStyle = '#1e5ab8';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 48px "Noto Sans SC", sans-serif';
      g.fillText('出  口', W * 0.5, H * 0.52);
    },
    1.05,
    0.34,
    -4.6,
    2.45,
    0.20
  );

  // 5-3) 两幅深色标语大窗（x: -13.8 .. -6.0，中间米黄+深灰踢脚方柱分隔）
  pushBox(beigeGeos, 0.65, 3.05, 0.22, -9.9, 2.02, 0.12);
  pushBox(darkGeos, 0.68, 0.72, 0.24, -9.9, 0.86, 0.13);
  const sloganWins = [
    { cx: -7.95, key: 's1_079_win_e', l1: '懂你所需 · 予你所求', l2: '品 质 服 务' },
    { cx: -11.85, key: 's1_079_win_w', l1: '师生为本 · 服务至上', l2: '校园之家 · 便利相伴' },
  ];
  for (const sw of sloganWins) {
    pushBox(frameGeos, 3.45, 2.85, 0.12, sw.cx, 1.92, 0.09);
    addSignPlane(
      wrap,
      sw.key,
      640,
      440,
      (g, W, H) => {
        g.fillStyle = '#1c2b36';
        g.fillRect(0, 0, W, H);
        // 透出室内白色条形灯管
        g.fillStyle = 'rgba(240, 248, 255, 0.22)';
        for (let r = 0; r < 3; r += 1) g.fillRect(42, 42 + r * 36, W - 84, 12);
        // 蓝底白边大字标语
        g.save();
        g.translate(W * 0.5, H * 0.56);
        g.rotate(-0.08);
        g.fillStyle = '#1d66c1';
        g.strokeStyle = '#ffffff';
        g.lineWidth = 6;
        g.fillRect(-260, -76, 520, 62);
        g.strokeRect(-260, -76, 520, 62);
        g.fillRect(-210, 8, 420, 62);
        g.strokeRect(-210, 8, 420, 62);
        g.fillStyle = '#ffffff';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '800 38px "Noto Sans SC", sans-serif';
        g.fillText(sw.l1, 0, -44);
        g.fillText(sw.l2, 0, 40);
        g.restore();
      },
      3.25,
      2.65,
      sw.cx,
      1.92,
      0.16,
      0,
      { glow: 0.34 }
    );
  }

  // 5-4) 入口玻璃双门（x: -16.4 .. -13.8，位于裸白雨棚下方）
  pushBox(frameGeos, 2.55, 2.85, 0.14, -15.1, 1.92, 0.10);
  pushBox(glassGeos, 2.32, 2.65, 0.06, -15.1, 1.90, 0.16);
  addSignPlane(
    wrap,
    's1_079_entry_tag',
    256,
    96,
    (g, W, H) => {
      g.fillStyle = '#1e5ab8';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 48px "Noto Sans SC", sans-serif';
      g.fillText('入  口', W * 0.5, H * 0.52);
    },
    1.05,
    0.34,
    -15.1,
    2.45,
    0.20
  );

  // 5-5) 最西端：党建之窗展板 + ICBC 工商银行工银e生活红白自助机（x: -half .. -16.4）
  pushBox(beigeGeos, 3.8, 3.1, 0.14, -18.3, 2.04, 0.08);
  addSignPlane(
    wrap,
    's1_079_party_window',
    640,
    280,
    (g, W, H) => {
      g.fillStyle = '#faf3e8';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#c41e25';
      g.fillRect(0, 0, W, 76);
      g.strokeStyle = '#c41e25';
      g.lineWidth = 8;
      g.strokeRect(4, 4, W - 8, H - 8);
      g.fillStyle = '#fef08a';
      g.textAlign = 'center';
      g.font = '800 44px "Noto Sans SC", sans-serif';
      g.fillText('党 建 之 窗', W * 0.5, 52);
      g.fillStyle = '#991b1b';
      g.font = '700 30px "Noto Sans SC", sans-serif';
      g.fillText('增强“四个意识” · 坚定“四个自信”', W * 0.5, 154);
      g.fillText('做到“两个维护”', W * 0.5, 214);
    },
    2.55,
    1.10,
    -18.3,
    2.78,
    0.18,
    0,
    { glow: 0.22 }
  );
  // ICBC 工银e生活红白自助机柜 + 邻侧暗红小终端
  const icbcCab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.0, 0.72), vendRedMat);
  icbcCab.position.set(-18.7, 1.50, 0.65);
  icbcCab.castShadow = true;
  wrap.add(icbcCab);
  addSignPlane(
    wrap,
    's1_079_icbc',
    256,
    420,
    (g, W, H) => {
      g.fillStyle = '#c8222b';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#f2f2f2';
      g.fillRect(16, 130, W - 32, 165);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.font = '900 44px "Arial", sans-serif';
      g.fillText('ICBC', W * 0.5, 62);
      g.font = '700 28px "Noto Sans SC", sans-serif';
      g.fillText('中国工商银行', W * 0.5, 108);
      g.fillStyle = '#b91c1c';
      g.font = '800 34px "Noto Sans SC", sans-serif';
      g.fillText('工银e生活', W * 0.5, 215);
      g.fillStyle = '#ffffff';
      g.font = '700 24px "Noto Sans SC", sans-serif';
      g.fillText('焕新来袭！', W * 0.5, 360);
    },
    1.04,
    1.86,
    -18.7,
    1.52,
    1.02
  );
  const subTerm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.72, 0.55), getCachedSolidMat('#9d174d', 0.54));
  subTerm.position.set(-17.2, 1.36, 0.55);
  wrap.add(subTerm);

  addMerged(wrap, canopyGeos, canopyMat);
  addMerged(wrap, canopyTopGeos, canopySnowTop, { castShadow: false });
  addMerged(wrap, plinthGeos, sidewalkMat);
  addMerged(wrap, beigeGeos, beigeWallMat);
  addMerged(wrap, frameGeos, silverFrameMat);
  addMerged(wrap, darkGeos, darkFrameMat);
  addMerged(wrap, railGeos, railMat, { castShadow: false });
  addMerged(wrap, glassGeos, shopGlassMat, { castShadow: false });
  addUpperAcAndPipes(wrap, L, floors, plinthH, { wallZ: 0.08, seed: 2 });

  // ---------- 079 东山墙（巷口朝东：南段润之赞 L 形包角 + 中段学生守则/外机 + 北段战斗鸡排 & 蜜雪冰城） ----------
  const eastG = makeGableWrap(ring, obb, 1, 0);
  if (eastG) {
    // 局部 -X = 南（临街东南角，向南延出 1.66m 与南挑檐严密 90° 碰角），+X = 北（巷内）
    const el = eastG.len; // ~11.0m
    const eg = [];
    const egTop = [];
    const egBack = [];
    pushBox(eg, el + 1.66, 0.42, 1.48, -0.82, 3.68, 0.74);
    pushBox(egTop, el + 1.68, 0.06, 1.50, -0.82, 3.92, 0.74);
    addMerged(eastG.wrap, eg, canopyMat);
    addMerged(eastG.wrap, egTop, canopySnowTop, { castShadow: false });

    // 南段折返（自东南角 -el/2-1.64 向北延伸 5.8m）：润之赞 深翠绿招牌 + 实体背板箱体
    const fW = 5.8;
    const fCx = (-el * 0.5 - 1.64) + fW * 0.5;
    pushBox(egBack, fW + 0.04, 1.12, 0.16, fCx, 4.02, 1.40);
    addSignPlane(
      eastG.wrap,
      's1_079_fruit_east',
      1024,
      256,
      (g, W, H) => {
        g.fillStyle = '#25642b';
        g.fillRect(0, 0, W, H);
        g.strokeStyle = '#a3e635';
        g.lineWidth = 6;
        g.strokeRect(10, 10, W - 20, H - 20);
        g.fillStyle = '#ffffff';
        g.textAlign = 'center';
        g.font = '900 84px "Noto Serif SC", "KaiTi", serif';
        g.fillText('润 之 赞', W * 0.36, H * 0.40);
        g.font = '700 46px "Noto Sans SC", sans-serif';
        g.fillText('扬师院水果店', W * 0.36, H * 0.78);
        g.fillStyle = '#a3e635';
        g.fillRect(W * 0.70, 22, 5, H - 44);
        g.fillStyle = '#ffffff';
        g.textBaseline = 'middle';
        g.font = '700 34px "Noto Sans SC", sans-serif';
        g.fillText('水果捞', W * 0.85, H * 0.26);
        g.fillText('果  切', W * 0.85, H * 0.52);
        g.fillText('鲜榨果汁', W * 0.85, H * 0.78);
      },
      fW,
      1.08,
      fCx,
      4.02,
      1.49
    );
    // 中段：深炭灰勒脚 + 扬州大学学生守则 + 2 台外机 + 蜜雪小侧挂红灯箱
    const ePlinth = new THREE.Mesh(new THREE.BoxGeometry(el, 0.95, 0.10), charcoalMat);
    ePlinth.position.set(0, 0.48, 0.06);
    eastG.wrap.add(ePlinth);
    addSignPlane(
      eastG.wrap,
      's1_079_student_rules',
      384,
      256,
      (g, W, H) => {
        g.fillStyle = '#f8f6f0';
        g.fillRect(0, 0, W, H);
        g.strokeStyle = '#b91c1c';
        g.lineWidth = 10;
        g.strokeRect(8, 8, W - 16, H - 16);
        g.fillStyle = '#b91c1c';
        g.textAlign = 'center';
        g.font = '800 36px "Noto Sans SC", sans-serif';
        g.fillText('扬州大学学生守则', W * 0.5, 62);
        g.fillStyle = '#475569';
        for (let r = 0; r < 4; r += 1) g.fillRect(36, 102 + r * 32, W - 72, 10);
      },
      1.35,
      0.92,
      -0.35,
      1.85,
      0.13,
      0,
      { glow: 0.16 }
    );
    // 北段 2 家巷口人气档口：战斗鸡排（亮草绿）+ 蜜雪冰城（正红 + 红伸缩雨棚），均配实体背板箱体
    pushBox(egBack, 2.38, 0.90, 0.16, 1.65, 3.92, 1.40);
    addSignPlane(
      eastG.wrap,
      's1_079_chicken',
      640,
      220,
      (g, W, H) => {
        g.fillStyle = '#4db838';
        g.fillRect(0, 0, W, H);
        g.strokeStyle = '#fef08a';
        g.lineWidth = 8;
        g.strokeRect(8, 8, W - 16, H - 16);
        g.fillStyle = '#fef08a';
        g.beginPath();
        g.arc(W * 0.5, H * 0.5, 58, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#ffffff';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '900 84px "Noto Sans SC", sans-serif';
        g.fillText('战斗', W * 0.22, H * 0.54);
        g.fillText('鸡排', W * 0.78, H * 0.54);
      },
      2.35,
      0.86,
      1.65,
      3.92,
      1.49
    );
    pushBox(egBack, 2.38, 0.90, 0.16, 4.15, 3.92, 1.40);
    addSignPlane(
      eastG.wrap,
      's1_079_mixue',
      640,
      220,
      (g, W, H) => {
        g.fillStyle = '#d62027';
        g.fillRect(0, 0, W, H);
        g.strokeStyle = '#ffffff';
        g.lineWidth = 8;
        g.strokeRect(8, 8, W - 16, H - 16);
        g.fillStyle = '#ffffff';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '900 86px "Noto Sans SC", "Microsoft YaHei", sans-serif';
        g.fillText('蜜雪冰城', W * 0.5, H * 0.54);
      },
      2.35,
      0.86,
      4.15,
      3.92,
      1.49
    );
    addMerged(eastG.wrap, egBack, darkFrameMat);
    const mixueAwning = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 0.95), getCachedSolidMat('#c81d25', 0.76));
    mixueAwning.position.set(4.15, 2.75, 0.52);
    mixueAwning.rotation.x = 0.26;
    eastG.wrap.add(mixueAwning);
    // 巷口花岗岩圆石球 + 蓝铁围挡
    const alleyBall = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), getCachedSolidMat('#b5b3ac', 0.80));
    alleyBall.position.set(-el * 0.5 - 0.1, 0.30, 1.95);
    eastG.wrap.add(alleyBall);
    bGroup.add(eastG.wrap);
  }

  // ---------- 079 西山墙（1.1m 中灰勒脚 + 官方 079 蓝白楼牌 + 一字排开 4 台空调外机 + 绿边宣传牌） ----------
  const westG = makeGableWrap(ring, obb, -1, 0);
  if (westG) {
    // 局部 +X = 南（西南角），-X = 北
    const wl = westG.len; // ~10.6m
    const wPlinth = new THREE.Mesh(new THREE.BoxGeometry(wl, 1.12, 0.10), getCachedSolidMat('#8f9496', 0.86));
    wPlinth.position.set(0, 0.56, 0.06);
    westG.wrap.add(wPlinth);
    drawOfficialBuildingPlate(westG.wrap, '079', wl * 0.38, 2.55, 0.13);
    // 一字排开 4 台米白色空调外机
    const wAc = [];
    for (let i = 0; i < 4; i += 1) {
      pushBox(wAc, 0.82, 0.56, 0.34, -wl * 0.26 + i * 1.45, 1.52, 0.22);
    }
    addMerged(westG.wrap, wAc, getCachedSolidMat('#e6e2d8', 0.76));
    // 绿白边校内服务宣传牌
    addSignPlane(
      westG.wrap,
      's1_079_west_notice',
      320,
      256,
      (g, W, H) => {
        g.fillStyle = '#f3f8f4';
        g.fillRect(0, 0, W, H);
        g.strokeStyle = '#2e7d4f';
        g.lineWidth = 12;
        g.strokeRect(8, 8, W - 16, H - 16);
        g.fillStyle = '#1f5e3b';
        g.textAlign = 'center';
        g.font = '800 34px "Noto Sans SC", sans-serif';
        g.fillText('瘦西湖校区服务指引', W * 0.5, 68);
        g.fillStyle = '#475569';
        for (let r = 0; r < 3; r += 1) g.fillRect(36, 114 + r * 36, W - 72, 12);
      },
      1.25,
      1.0,
      -wl * 0.38,
      1.95,
      0.13,
      0,
      { glow: 0.16 }
    );
    bGroup.add(westG.wrap);
  }
}

export function buildShouxiS1Storefronts(bGroup, ring, obb, code, ctx) {
  const frame = computeBuildingFrame(ring);
  if (code === '078') {
    build078Storefronts(bGroup, ring, obb, frame, ctx);
  } else if (code === '079') {
    build079Storefronts(bGroup, ring, obb, frame, ctx);
  }
}
