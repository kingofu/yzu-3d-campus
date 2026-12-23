// 梗人物模型（2026 网络热梗四角色：妙脆角猫 / 咕咕嘎嘎 / 刀盾狗 / 奶龙）— 第二版：按参考图重新校准比例
// 仅用于模型预览与评审，尚未接入 NPC 系统；确认后再挂到 life.js 固定委托 NPC 槽位。
// 约定：纯程序化几何 + Canvas 贴图（零外部模型/贴图文件、零外网依赖）；root 原点在脚底 y=0，正面朝 +Z；
// 所有尺寸均为估算（成品高度约 0.9–1.45 m，便于日后与 1.72 m 低模路人同场）。
//
// 比例依据（参考图见 _diag/meme_refs/）：
//   妙脆角猫：圆团脸 宽:高≈1.15:1，眼距≈0.46 脸宽、眼径≈0.17 脸宽，妙脆角耳 底径≈0.3 脸宽、长≈0.27 脸高、外倾≈50°；
//   咕咕嘎嘎：头宽≈身宽（头高≈46% 总高），梨形身，鳍肢上举≈40°，银色大挂环 + 浅灰项圈，齐刘海圆发梢；
//   刀盾狗：扁宽毛团身（宽:高≈1.7:1），独立小头（头宽≈0.5 身宽）坐在身顶前方，大张嘴≈0.6 头宽，短臂上举刀盾，后腿摊开；
//   奶龙：头宽≈身宽、头高≈0.45 总高，短粗四肢，手臂斜下≈35°，尾巴短粗向后下，绿眼嵌在头面（白眼球仅细边）。
import * as THREE from 'three';

const TAU = Math.PI * 2;

export const MEME_CHARACTERS = {
  miaocuijiao: { id: 'miaocuijiao', name: '妙脆角猫', subtitle: '圆团猫 + 妙脆角三角耳', height: 1.08 },
  gugugaga: { id: 'gugugaga', name: '咕咕嘎嘎', subtitle: '企鹅服小企鹅', height: 1.44 },
  daodungou: { id: 'daodungou', name: '刀盾狗', subtitle: '柴犬头 + 蛤蟆身 + 刀盾', height: 0.92 },
  nailong: { id: 'nailong', name: '奶龙', subtitle: '黄色小恐龙', height: 1.39 },
  naiwa: { id: 'naiwa', name: '奶蛙', subtitle: '黄色大眼青蛙', height: 1.46 },
};

// ---------- 通用工具 ----------

function makeTexture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function mat(color, opts = {}) {
  const { roughness = 0.78, metalness = 0, ...rest } = opts;
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...rest });
}

function ellipsoid(rx, ry, rz, material, seg = 32) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.max(16, Math.round(seg * 0.7))), material);
  mesh.scale.set(rx, ry, rz);
  mesh.castShadow = true;
  return mesh;
}

function place(mesh, x, y, z, rx = 0, ry = 0, rz = 0) {
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  return mesh;
}

// 球面正前方（+Z）一块带独立 UV 的球冠：贴图 0..1 直接铺满整块面片，避免整球等距投影的拉伸
function sphereCapGeometry(radius, phiHalf, thetaStart, thetaLen, widthSeg = 40, heightSeg = 30) {
  return new THREE.SphereGeometry(radius, widthSeg, heightSeg, Math.PI / 2 - phiHalf, phiHalf * 2, thetaStart, thetaLen);
}

// 让贴片（默认朝 +Z）贴合球面法线
function aimAlong(obj, nx, ny, nz) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(nx, ny, nz).normalize());
  obj.quaternion.copy(q);
}

// 大眼：白眼球 + 虹膜渐变 + 瞳孔 + 高光 + 上睫毛
function drawBigEye(ctx, cx, cy, rx, ry, opt = {}) {
  const iris = opt.iris || '#2c221b';
  const irisDark = opt.irisDark || '#16100c';
  const irisLight = opt.irisLight || '#5b4433';
  const pupil = opt.pupil || '#0d0a08';
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  ctx.fillStyle = opt.sclera || '#fbfaf6';
  ctx.fill();
  ctx.clip();
  const g = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
  g.addColorStop(0, irisDark);
  g.addColorStop(0.5, iris);
  g.addColorStop(1, irisLight);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.04, rx * 0.72, ry * 0.8, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = pupil;
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.03, rx * 0.36, ry * 0.46, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.27, cy - ry * 0.32, rx * 0.21, ry * 0.22, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + rx * 0.26, cy + ry * 0.3, rx * 0.1, 0, TAU);
  ctx.fill();
  ctx.restore();
  if (opt.lashW) {
    ctx.strokeStyle = opt.lash || '#1c1a1a';
    ctx.lineWidth = opt.lashW;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();
  }
  if (opt.rim) {
    ctx.strokeStyle = opt.rim;
    ctx.lineWidth = opt.rimW || 6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
    ctx.stroke();
  }
}

// 在给定水平线上画柔和波浪边（用于毛发边界）
function wavyLine(ctx, w, y0, amp, freq, phase = 0, step = 8) {
  for (let x = 0; x <= w; x += step) {
    const y = y0 + Math.sin((x / w) * TAU * freq + phase) * amp + Math.sin((x / w) * TAU * (freq * 2.3) + phase * 1.7) * amp * 0.45;
    ctx.lineTo(x, y);
  }
}

// ---------- 1. 妙脆角猫 ----------
// 参考：圆团白灰虎斑猫（瓜皮）+ 两只金色妙脆角耳；脸宽于高、眼距宽、眼睛中等偏小、白额纹、白口鼻、两只小短脚。
function buildMiaocuijiao() {
  const root = new THREE.Group();
  root.name = '梗人物_妙脆角猫';
  const body = new THREE.Group();
  root.add(body);

  // 估算：圆团身 宽 1.02m × 高 0.88m × 厚 0.90m（宽:高≈1.16:1），底离地 0.06m
  const R = 0.50;
  const C = 0.50;
  const BLOB = { sx: 0.51, sy: 0.44, sz: 0.45 };
  // 灰斑/白毛分界：球面极角 theta(phi)，整球与球冠共用同一函数保证无缝
  const thetaB = (phi) => 1.50 + 0.08 * Math.sin(2 * phi + 0.6);

  // 整球毛色（等距投影，正面 u=0.25 即 canvas x=256）
  const furTex = makeTexture(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f8f5ef';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    for (let x = w; x >= 0; x -= 6) {
      const phi = (x / w) * TAU;
      ctx.lineTo(x, (thetaB(phi) / Math.PI) * 512);
    }
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = '#8d847b';
    ctx.fillRect(0, 0, w, h);
    // 虎斑纹（绕头一圈，仅顶部）
    ctx.strokeStyle = '#80776e';
    ctx.lineCap = 'round';
    for (let k = 0; k < 22; k += 1) {
      const x = 12 + k * 46;
      ctx.lineWidth = 8 + (k % 3) * 4;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.quadraticCurveTo(x + (k % 2 ? 14 : -14), 80, x + (k % 2 ? -5 : 5), 180);
      ctx.stroke();
    }
    ctx.restore();
  });
  const blob = ellipsoid(BLOB.sx, BLOB.sy, BLOB.sz, new THREE.MeshStandardMaterial({ map: furTex, roughness: 0.88 }), 64);
  blob.position.set(0, C, 0);
  body.add(blob);

  // 面部球冠（1024×1024）：灰褐顶盖 + 虎斑 + 白额纹 + 白口鼻 + 宽距黑眼 + 小鼻 + ω 嘴
  const faceTex = makeTexture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#f8f5ef';
    ctx.fillRect(0, 0, w, h);
    // 灰褐顶盖（边界与整球同一 thetaB）
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    for (let x = w; x >= 0; x -= 4) {
      const phi = (Math.PI / 2 - 0.95) + (x / w) * 1.9;
      ctx.lineTo(x, ((thetaB(phi) - 0.70) / 1.42) * 1024);
    }
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = '#8d847b';
    ctx.fillRect(0, 0, w, h);
    // 额头与眼侧虎斑（短促外撇，只留在头顶附近，避免像刘海）
    ctx.strokeStyle = '#877e75';
    ctx.lineCap = 'round';
    for (const [x0, x1, wd] of [
      [410, 392, 20], [614, 632, 20],
      [318, 286, 18], [706, 738, 18],
      [220, 186, 16], [804, 838, 16],
      [124, 92, 14], [900, 932, 14],
    ]) {
      ctx.lineWidth = wd;
      ctx.beginPath();
      ctx.moveTo(x0, 40);
      ctx.quadraticCurveTo((x0 + x1) / 2 + 6, 140, x1, 250);
      ctx.stroke();
    }
    // 中缝额纹（两眼之间浅色区两侧的暗纹）
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(482, 50);
    ctx.quadraticCurveTo(476, 160, 486, 270);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(542, 50);
    ctx.quadraticCurveTo(548, 160, 538, 270);
    ctx.stroke();
    ctx.restore();
    // 白色额纹（窄条，自额顶贯到口鼻）
    ctx.fillStyle = '#f8f5ef';
    ctx.beginPath();
    ctx.ellipse(512, 540, 34, 230, 0, 0, TAU);
    ctx.fill();
    // 白色口鼻区
    ctx.beginPath();
    ctx.ellipse(512, 668, 190, 150, 0, 0, TAU);
    ctx.fill();
    // 眼睛：宽距、中等偏小、深棕黑
    drawBigEye(ctx, 247, 476, 100, 94, {
      iris: '#3a2a1f', irisDark: '#171009', irisLight: '#6a4a30', pupil: '#0c0907', rim: '#4d3a2b', rimW: 7,
    });
    drawBigEye(ctx, 777, 476, 100, 94, {
      iris: '#3a2a1f', irisDark: '#171009', irisLight: '#6a4a30', pupil: '#0c0907', rim: '#4d3a2b', rimW: 7,
    });
    // 小鼻
    ctx.fillStyle = '#b2948f';
    ctx.beginPath();
    ctx.moveTo(485, 630);
    ctx.quadraticCurveTo(512, 615, 539, 630);
    ctx.quadraticCurveTo(533, 652, 512, 660);
    ctx.quadraticCurveTo(491, 652, 485, 630);
    ctx.fill();
    // ω 嘴
    ctx.strokeStyle = '#6f5b55';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(487, 672, 28, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(537, 672, 28, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.stroke();
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex, roughness: 0.86, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  // 估算：面部球冠覆盖前方约 109°，纵向自额顶 0.83m 到下巴 0.27m；与整球同形变保证贴合
  const faceWrap = new THREE.Group();
  faceWrap.position.set(0, C, 0);
  faceWrap.scale.set(BLOB.sx / R, BLOB.sy / R, BLOB.sz / R);
  const face = new THREE.Mesh(sphereCapGeometry(R + 0.0004, 0.95, 0.70, 1.42, 52, 40), faceMat);
  face.castShadow = true;
  faceWrap.add(face);
  body.add(faceWrap);

  // 妙脆角耳：短胖锥形（底径 0.32m、长 0.34m，底径≈0.31 脸宽），外倾约 49°，坐在头顶两角
  const bugleTex = makeTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e9b648';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(176,120,36,0.55)';
    ctx.lineWidth = 3;
    for (let x = 0; x <= w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,232,160,0.55)';
    ctx.lineWidth = 4;
    for (let y = 22; y < h; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  });
  const bugleMat = new THREE.MeshStandardMaterial({ map: bugleTex, roughness: 0.62, metalness: 0.08 });
  const bugleProfile = [
    new THREE.Vector2(0.140, 0.0),
    new THREE.Vector2(0.160, 0.024),
    new THREE.Vector2(0.150, 0.068),
    new THREE.Vector2(0.122, 0.135),
    new THREE.Vector2(0.088, 0.205),
    new THREE.Vector2(0.052, 0.270),
    new THREE.Vector2(0.017, 0.326),
    new THREE.Vector2(0.002, 0.340),
  ];
  const bugleGeo = new THREE.LatheGeometry(bugleProfile, 26);
  const earPivots = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    // 估算：耳根落在头顶两角 (±0.245, 0.855) 并略嵌入球面
    pivot.position.set(side * 0.245, 0.855, 0.0);
    const cone = new THREE.Mesh(bugleGeo, bugleMat);
    cone.castShadow = true;
    const capDisc = new THREE.Mesh(new THREE.CircleGeometry(0.14, 22), mat('#c8922f', { roughness: 0.8 }));
    capDisc.rotation.x = Math.PI / 2;
    capDisc.position.y = 0.004;
    pivot.add(cone, capDisc);
    const baseZ = side * -0.86;
    pivot.rotation.set(0.12, 0, baseZ);
    pivot.userData.baseZ = baseZ;
    body.add(pivot);
    earPivots.push({ pivot, side });
  }

  // 两只小短脚（白）
  const footMat = mat('#f4f1ea', { roughness: 0.9 });
  for (const side of [-1, 1]) {
    const foot = ellipsoid(0.078, 0.056, 0.095, footMat, 20);
    foot.position.set(side * 0.13, 0.058, 0.3);
    body.add(foot);
  }

  return {
    ...MEME_CHARACTERS.miaocuijiao,
    root,
    body,
    update(t, mode = 'idle') {
      const bob = Math.sin(t * 1.8) * 0.015;
      body.position.y = bob;
      const sq = Math.sin(t * 1.8) * 0.012;
      body.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6);
      for (const { pivot, side } of earPivots) {
        pivot.rotation.z = pivot.userData.baseZ + Math.sin(t * 2.4 + side) * 0.05;
        pivot.rotation.x = 0.12 + Math.sin(t * 1.9 + side * 0.6) * 0.02;
      }
      if (mode === 'walk') {
        body.position.y = Math.abs(Math.sin(t * 5.2)) * 0.045;
        body.rotation.z = Math.sin(t * 5.2) * 0.07;
        body.rotation.x = 0.05;
      } else {
        body.rotation.z = Math.sin(t * 0.9) * 0.02;
        body.rotation.x = 0;
      }
    },
  };
}

// ---------- 2. 咕咕嘎嘎 ----------
// 参考：企鹅服小企鹅（“企鹅管理员”）：头宽≈身宽（头高≈46% 总高）、梨形身、深灰蓝连体装、
// 兜帽企鹅白眼 + 宽扁黄喙、黑直刘海 + 两侧垂发、蓝灰大眼、浅灰项圈 + 银色大挂环、上举大鳍肢、黄脚蹼、后尾鳍。
function buildGugugaga() {
  const root = new THREE.Group();
  root.name = '梗人物_咕咕嘎嘎';
  const body = new THREE.Group();
  root.add(body);

  const suitMat = mat('#2e3644', { roughness: 0.82 });
  const suitDark = mat('#27303d', { roughness: 0.84 });
  const bellyMat = mat('#f5f2ec', { roughness: 0.86 });
  const bellyShade = mat('#e2e4e8', { roughness: 0.88 });
  const hairMat = mat('#232120', { roughness: 0.86 });
  const yellowMat = mat('#f2b32c', { roughness: 0.58 });
  const collarMat = mat('#cfd3d9', { roughness: 0.82 });
  const silverMat = mat('#dde2e9', { roughness: 0.32, metalness: 0.55 });

  // 梨形身体 估算：肩宽 0.68m、臀宽 0.74m、身高 0.80m（底离地 0.04m）
  const torso = ellipsoid(0.34, 0.40, 0.32, suitMat, 40);
  torso.position.set(0, 0.46, 0);
  body.add(torso);
  const hips = ellipsoid(0.37, 0.27, 0.34, suitMat, 36);
  hips.position.set(0, 0.30, 0);
  body.add(hips);

  // 白肚皮（下缘浅灰带，参考图）
  const belly = ellipsoid(0.25, 0.30, 0.13, bellyMat, 32);
  belly.position.set(0, 0.42, 0.25);
  body.add(belly);
  const bellyBand = ellipsoid(0.19, 0.06, 0.10, bellyShade, 24);
  bellyBand.position.set(0, 0.245, 0.272);
  body.add(bellyBand);

  // 头（兜帽）估算：半径 0.37m（头宽 0.74m ≈ 臀宽），中心离地 1.06m
  const head = new THREE.Group();
  head.position.set(0, 1.06, 0);
  body.add(head);
  const hood = ellipsoid(0.37, 0.37, 0.37, suitMat, 46);
  head.add(hood);

  // 面部球冠（1024×768）：黑发打底 → 肤色脸 → 腮红 → 蓝灰大眼 + 睫毛 + 眉 → 张嘴 → 直刘海（圆发梢）+ 两侧垂发
  const faceTex = makeTexture(1024, 768, (ctx, w, h) => {
    // 兜帽底色（与兜帽同色，球冠边缘融入兜帽）
    ctx.fillStyle = '#2e3644';
    ctx.fillRect(0, 0, w, h);
    // 黑色波波头轮廓（圆弧发顶低于球冠上沿，露出兜帽；两侧外鼓、发尾圆收）
    ctx.fillStyle = '#232120';
    ctx.beginPath();
    ctx.moveTo(140, 200);
    ctx.bezierCurveTo(170, 60, 340, 20, 512, 20);
    ctx.bezierCurveTo(684, 20, 854, 60, 884, 200);
    ctx.bezierCurveTo(922, 330, 932, 500, 910, 610);
    ctx.quadraticCurveTo(900, 686, 840, 696);
    ctx.lineTo(184, 696);
    ctx.quadraticCurveTo(124, 686, 114, 610);
    ctx.bezierCurveTo(92, 500, 102, 330, 140, 200);
    ctx.closePath();
    ctx.fill();
    // 脸（肤色）：鹅蛋脸
    ctx.fillStyle = '#f8dcc7';
    ctx.beginPath();
    ctx.ellipse(512, 478, 292, 236, 0, 0, TAU);
    ctx.fill();
    // 直刘海：平齐发梢 + 圆润小波浪（盖到眉上），限定在发顶圆弧内
    ctx.fillStyle = '#232120';
    ctx.beginPath();
    ctx.moveTo(132, 320);
    ctx.lineTo(132, 200);
    ctx.bezierCurveTo(170, 60, 340, 20, 512, 20);
    ctx.bezierCurveTo(684, 20, 854, 60, 892, 200);
    ctx.lineTo(892, 320);
    for (let x = 892; x >= 132; x -= 16) {
      const y = 330 + Math.sin((x / w) * TAU * 8) * 9 + Math.sin((x / w) * TAU * 3 + 1.1) * 5;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    // 两侧垂发（贴脸侧向内收的弧线，压住脸颊边缘）
    ctx.beginPath();
    ctx.moveTo(104, 250);
    ctx.lineTo(252, 250);
    ctx.bezierCurveTo(214, 400, 222, 580, 262, 690);
    ctx.lineTo(104, 690);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w - 104, 250);
    ctx.lineTo(w - 252, 250);
    ctx.bezierCurveTo(w - 214, 400, w - 222, 580, w - 262, 690);
    ctx.lineTo(w - 104, 690);
    ctx.closePath();
    ctx.fill();
    // 腮红
    for (const cx of [272, 752]) {
      const rg = ctx.createRadialGradient(cx, 540, 8, cx, 540, 96);
      rg.addColorStop(0, 'rgba(244,150,140,0.5)');
      rg.addColorStop(1, 'rgba(244,150,140,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(cx, 540, 92, 54, 0, 0, TAU);
      ctx.fill();
    }
    // 眼睛（眼距 0.46 脸宽）
    drawBigEye(ctx, 276, 440, 102, 100, {
      iris: '#5d82ab', irisDark: '#33507a', irisLight: '#9bbbd8', pupil: '#121419',
      lashW: 15, lash: '#1c1a1a',
    });
    drawBigEye(ctx, 748, 440, 102, 100, {
      iris: '#5d82ab', irisDark: '#33507a', irisLight: '#9bbbd8', pupil: '#121419',
      lashW: 15, lash: '#1c1a1a',
    });
    // 眉毛（粗、略平，压在刘海下沿）
    ctx.strokeStyle = '#2b2422';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(236, 356);
    ctx.quadraticCurveTo(296, 336, 362, 350);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(788, 356);
    ctx.quadraticCurveTo(728, 336, 662, 350);
    ctx.stroke();
    // 张嘴（小、粉舌）
    ctx.fillStyle = '#7c3a3d';
    ctx.beginPath();
    ctx.ellipse(512, 596, 62, 44, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f09095';
    ctx.beginPath();
    ctx.ellipse(512, 614, 42, 25, 0, 0, TAU);
    ctx.fill();
    // 发丝高光（淡）
    ctx.strokeStyle = 'rgba(78,72,70,0.5)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const x of [220, 340, 450, 574, 684, 804]) {
      ctx.beginPath();
      ctx.moveTo(x, 24);
      ctx.quadraticCurveTo(x + 10, 150, x - 6, 290);
      ctx.stroke();
    }
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex, roughness: 0.82, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  // 估算：面部球冠覆盖前方约 99°（横向 ±0.26m），纵向 0.87–1.25m
  const face = new THREE.Mesh(sphereCapGeometry(0.3704, 0.86, 1.02, 1.10, 46, 36), faceMat);
  head.add(face);

  // 兜帽上的企鹅眼（白圈 + 黑瞳）与宽扁黄色喙
  const whiteMat = mat('#fbfaf6', { roughness: 0.7 });
  const darkMat = mat('#15171b', { roughness: 0.6 });
  for (const side of [-1, 1]) {
    const ex = side * 0.155;
    const ey = 0.275;
    const ez = 0.185;
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(ex, ey, ez);
    aimAlong(eyeGroup, ex, ey, ez);
    const white = ellipsoid(0.046, 0.046, 0.014, whiteMat, 20);
    const pupil = ellipsoid(0.022, 0.024, 0.014, darkMat, 16);
    pupil.position.z = 0.008;
    eyeGroup.add(white, pupil);
    head.add(eyeGroup);
  }
  const beakShape = new THREE.Shape();
  beakShape.moveTo(-0.10, 0.05);
  beakShape.quadraticCurveTo(0, 0.075, 0.10, 0.05);
  beakShape.quadraticCurveTo(0.07, -0.02, 0.0, -0.07);
  beakShape.quadraticCurveTo(-0.07, -0.02, -0.10, 0.05);
  beakShape.closePath();
  const beakGeo = new THREE.ExtrudeGeometry(beakShape, {
    depth: 0.12, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 12,
  });
  beakGeo.translate(0, 0, -0.06);
  const beak = new THREE.Mesh(beakGeo, yellowMat);
  beak.position.set(0, 0.235, 0.25);
  beak.rotation.x = 0.30;
  beak.castShadow = true;
  head.add(beak);

  // 两侧黑发垂发（细胶囊 + 发梢卷球，头部局部坐标）
  const lockGeo = new THREE.CapsuleGeometry(0.05, 0.19, 6, 14);
  for (const side of [-1, 1]) {
    const lock = new THREE.Mesh(lockGeo, hairMat);
    lock.position.set(side * 0.255, -0.06, 0.115);
    lock.rotation.set(0.08, 0, side * 0.08);
    lock.castShadow = true;
    head.add(lock);
    const curl = ellipsoid(0.052, 0.052, 0.052, hairMat, 18);
    curl.position.set(side * 0.235, -0.175, 0.13);
    head.add(curl);
    const lock2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.08, 6, 12), hairMat);
    lock2.position.set(side * 0.205, -0.12, 0.195);
    lock2.rotation.set(0.1, 0, side * 0.22);
    head.add(lock2);
  }

  // 银色双发夹（画面左侧刘海）
  for (const [dx, dy, dz, rot] of [[-0.2, 0.095, 0.268, 0.55], [-0.222, 0.078, 0.254, 0.55]]) {
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.082, 0.012), silverMat);
    clip.position.set(dx, dy, dz);
    clip.rotation.set(0.1, -0.35, rot);
    head.add(clip);
  }

  // 浅灰项圈 + 胸前银色大挂环 + 卡扣
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.045, 12, 40), collarMat);
  collar.position.set(0, 0.76, 0.01);
  collar.rotation.x = Math.PI / 2;
  collar.castShadow = true;
  body.add(collar);
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.024), silverMat);
  clasp.position.set(0, 0.745, 0.3);
  clasp.castShadow = true;
  body.add(clasp);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 8, 32), silverMat);
  ring.position.set(0.012, 0.652, 0.388);
  ring.rotation.set(0.14, 0.1, 0.2);
  ring.castShadow = true;
  body.add(ring);

  // 大鳍肢（左右各一，肩部枢轴，上举约 40°）
  const flippers = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.34, 0.70, 0.02);
    const flipper = ellipsoid(0.075, 0.22, 0.13, suitMat, 24);
    flipper.position.set(0, 0.16, 0);
    pivot.add(flipper);
    const baseZ = side * -0.75;
    pivot.rotation.z = baseZ;
    pivot.userData.baseZ = baseZ;
    body.add(pivot);
    flippers.push({ pivot, side });
  }

  // 尾鳍（向后外侧伸出）
  const tail = ellipsoid(0.15, 0.05, 0.24, suitDark, 22);
  tail.position.set(0, 0.16, -0.36);
  tail.rotation.set(0.35, 0.3, 0);
  body.add(tail);

  // 黄色脚蹼（三趾）
  for (const side of [-1, 1]) {
    const foot = ellipsoid(0.13, 0.05, 0.17, yellowMat, 20);
    foot.position.set(side * 0.15, 0.05, 0.12);
    body.add(foot);
    for (const k of [-1, 0, 1]) {
      const toe = ellipsoid(0.036, 0.032, 0.055, yellowMat, 12);
      toe.position.set(side * 0.15 + k * 0.062, 0.04, 0.265 - Math.abs(k) * 0.02);
      body.add(toe);
    }
  }

  return {
    ...MEME_CHARACTERS.gugugaga,
    root,
    body,
    update(t, mode = 'idle') {
      const bob = Math.sin(t * 2.0) * 0.013;
      body.position.y = bob;
      const sq = Math.sin(t * 2.0) * 0.011;
      body.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
      head.rotation.z = Math.sin(t * 1.2) * 0.045;
      head.rotation.x = Math.sin(t * 1.7) * 0.02;
      for (const { pivot, side } of flippers) {
        pivot.rotation.z = pivot.userData.baseZ + Math.sin(t * 2.3 + side * 0.8) * 0.12;
      }
      ring.rotation.z = 0.2 + Math.sin(t * 1.5) * 0.1;
      if (mode === 'walk') {
        body.position.y = Math.abs(Math.sin(t * 5.0)) * 0.04;
        body.rotation.z = Math.sin(t * 5.0) * 0.06;
        body.rotation.x = 0.06;
      } else {
        body.rotation.z = Math.sin(t * 0.9) * 0.015;
        body.rotation.x = 0;
      }
    },
  };
}

// ---------- 3. 刀盾狗 ----------
// 参考：“我的刀盾”刀盾狗：扁宽毛团身（宽:高≈1.7:1）+ 独立小头（头宽≈0.5 身宽）坐在身顶前方，
// 大张嘴露上下獠牙与粉舌、怒眉黑豆眼、小圆耳；短臂上举短刀与圆盾，后腿摊开。
function buildDaodungou() {
  const root = new THREE.Group();
  root.name = '梗人物_刀盾狗';
  const body = new THREE.Group();
  root.add(body);

  const tanMat = mat('#d9b184', { roughness: 0.88 });
  const redMat = mat('#c07a4a', { roughness: 0.88 });
  const creamMat = mat('#f6ead4', { roughness: 0.88 });

  // 扁宽毛团身 估算：宽 1.00m × 高 0.60m × 厚 0.84m，底离地 0.04m
  const furTex = makeTexture(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#d9b184';
    ctx.fillRect(0, 0, w, h);
    // 背部红棕（顶部 theta≈0.55 → y≈90）
    ctx.fillStyle = '#c07a4a';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, 88);
    wavyLineBack(ctx, w, 86, 8, 4, 0.4);
    ctx.closePath();
    ctx.fill();
    // 腹部奶白（theta≈1.78 → y≈290）
    ctx.fillStyle = '#f6ead4';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, 288);
    for (let x = 0; x <= w; x += 8) {
      ctx.lineTo(x, 286 + Math.sin((x / w) * TAU * 3 + 0.8) * 9 + Math.cos((x / w) * TAU * 7) * 5);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  });
  const torso = ellipsoid(0.50, 0.30, 0.42, new THREE.MeshStandardMaterial({ map: furTex, roughness: 0.88 }), 56);
  torso.position.set(0, 0.34, 0);
  body.add(torso);

  // 独立小头 估算：半径 0.25m（宽 0.54m ≈ 0.54 身宽），中心 (0, 0.62, 0.14)
  const head = new THREE.Group();
  head.position.set(0, 0.62, 0.14);
  body.add(head);
  const skull = ellipsoid(0.27, 0.25, 0.25, redMat, 44);
  head.add(skull);

  // 面部球冠（1024×768）：红棕头顶 + 奶白脸颊/口鼻 + 怒眉黑豆眼 + 黑鼻 + 大张嘴（上排牙 + 上下獠牙 + 粉舌）
  const faceTex = makeTexture(1024, 768, (ctx, w, h) => {
    ctx.fillStyle = '#d9b184';
    ctx.fillRect(0, 0, w, h);
    // 头顶红棕
    ctx.fillStyle = '#c07a4a';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, 150);
    wavyLineBack(ctx, w, 140, 14, 4, 1.2);
    ctx.closePath();
    ctx.fill();
    // 奶白脸颊（左右大团）
    ctx.fillStyle = '#f6ead4';
    ctx.beginPath();
    ctx.ellipse(90, 470, 175, 205, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(934, 470, 175, 205, 0, 0, TAU);
    ctx.fill();
    // 奶白口鼻/下巴
    ctx.beginPath();
    ctx.ellipse(512, 560, 310, 235, 0, 0, TAU);
    ctx.fill();
    // 眼睛（黑豆眼 + 高光 + 斜眼）
    for (const [cx, cy, rot] of [[232, 154, -0.22], [792, 154, 0.22]]) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.fillStyle = '#1b1410';
      ctx.beginPath();
      ctx.ellipse(0, 0, 66, 42, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.arc(-20, -12, 12, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    // 愤怒斜眉
    ctx.strokeStyle = '#7a4a2a';
    ctx.lineWidth = 26;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(140, 92);
    ctx.lineTo(310, 132);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(884, 92);
    ctx.lineTo(714, 132);
    ctx.stroke();
    // 黑鼻
    ctx.fillStyle = '#1a1412';
    ctx.beginPath();
    ctx.moveTo(470, 228);
    ctx.quadraticCurveTo(512, 206, 554, 228);
    ctx.quadraticCurveTo(542, 264, 512, 276);
    ctx.quadraticCurveTo(482, 264, 470, 228);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.ellipse(496, 234, 18, 9, -0.3, 0, TAU);
    ctx.fill();
    // 大张嘴（宽≈0.6 头宽）
    ctx.fillStyle = '#471717';
    ctx.beginPath();
    ctx.ellipse(512, 552, 360, 250, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#33100f';
    ctx.beginPath();
    ctx.ellipse(512, 600, 250, 150, 0, 0, TAU);
    ctx.fill();
    // 舌头
    ctx.fillStyle = '#d47a7c';
    ctx.beginPath();
    ctx.ellipse(512, 612, 175, 92, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#b05f62';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(512, 540);
    ctx.lineTo(512, 690);
    ctx.stroke();
    // 上排小牙
    ctx.fillStyle = '#fbf7ee';
    for (let x = 400; x <= 624; x += 56) {
      ctx.beginPath();
      ctx.roundRect(x - 24, 306, 48, 44, 10);
      ctx.fill();
    }
    // 上獠牙（嘴角两侧，长）
    ctx.beginPath();
    ctx.moveTo(276, 320);
    ctx.lineTo(366, 330);
    ctx.lineTo(310, 480);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(748, 320);
    ctx.lineTo(658, 330);
    ctx.lineTo(714, 480);
    ctx.closePath();
    ctx.fill();
    // 下獠牙
    ctx.beginPath();
    ctx.moveTo(346, 756);
    ctx.lineTo(436, 756);
    ctx.lineTo(384, 618);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(678, 756);
    ctx.lineTo(588, 756);
    ctx.lineTo(640, 618);
    ctx.closePath();
    ctx.fill();
    // 顶部毛流
    ctx.strokeStyle = 'rgba(150,88,44,0.55)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const x of [150, 320, 480, 650, 820]) {
      ctx.beginPath();
      ctx.moveTo(x, 24);
      ctx.quadraticCurveTo(x + 16, 70, x - 6, 116);
      ctx.stroke();
    }
    // 球冠左右边缘渐隐到棕毛，与整球毛色贴图衔接
    const fadeL = ctx.createLinearGradient(0, 0, 110, 0);
    fadeL.addColorStop(0, '#d9b184');
    fadeL.addColorStop(1, 'rgba(217,177,132,0)');
    ctx.fillStyle = fadeL;
    ctx.fillRect(0, 0, 110, h);
    const fadeR = ctx.createLinearGradient(w, 0, w - 110, 0);
    fadeR.addColorStop(0, '#d9b184');
    fadeR.addColorStop(1, 'rgba(217,177,132,0)');
    ctx.fillStyle = fadeR;
    ctx.fillRect(w - 110, 0, 110, h);
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex, roughness: 0.86,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  // 估算：面部球冠覆盖前方约 109°，纵向自头顶 0.82m 到下颌 0.42m；与头部椭球同形变
  const faceWrap = new THREE.Group();
  faceWrap.scale.set(0.27 / 0.25, 1, 1);
  const face = new THREE.Mesh(sphereCapGeometry(0.2504, 0.95, 0.55, 2.0, 48, 40), faceMat);
  face.castShadow = true;
  faceWrap.add(face);
  head.add(faceWrap);

  // 小圆耳（头顶两侧，头部局部坐标）
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.1, 4), redMat);
    ear.position.set(side * 0.135, 0.195, 0.055);
    ear.rotation.set(-0.1, Math.PI / 4, side * -0.35);
    ear.scale.set(1, 1, 0.62);
    ear.castShadow = true;
    head.add(ear);
  }

  // 左臂（画面左）举短刀
  const armMat = mat('#d9b184', { roughness: 0.86 });
  const pawMat = mat('#f6ead4', { roughness: 0.86 });
  const knifeArm = new THREE.Group();
  knifeArm.position.set(-0.38, 0.50, 0.16);
  {
    const upper = ellipsoid(0.075, 0.16, 0.075, armMat, 22);
    upper.position.set(0, 0.09, 0.02);
    knifeArm.add(upper);
    const paw = ellipsoid(0.075, 0.07, 0.075, pawMat, 20);
    paw.position.set(0, 0.2, 0.04);
    knifeArm.add(paw);
    const knife = new THREE.Group();
    knife.position.set(0, 0.24, 0.05);
    knife.rotation.z = -0.22;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.16, 10), mat('#4b3627', { roughness: 0.8 }));
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.026, 0.042), mat('#3c3431', { roughness: 0.6, metalness: 0.4 }));
    guard.position.y = 0.09;
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.034, 0);
    bladeShape.lineTo(0.034, 0);
    bladeShape.lineTo(0.038, 0.24);
    bladeShape.quadraticCurveTo(0.034, 0.31, 0.0, 0.345);
    bladeShape.quadraticCurveTo(-0.026, 0.29, -0.034, 0.22);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.014, bevelEnabled: false });
    bladeGeo.translate(0, 0.105, -0.007);
    const blade = new THREE.Mesh(bladeGeo, mat('#b9bec4', { roughness: 0.3, metalness: 0.72 }));
    blade.castShadow = true;
    knife.add(handle, guard, blade);
    knifeArm.add(knife);
  }
  knifeArm.rotation.z = 0.95;
  knifeArm.userData.baseZ = 0.95;
  body.add(knifeArm);

  // 右臂（画面右）持圆盾
  const shieldArm = new THREE.Group();
  shieldArm.position.set(0.38, 0.50, 0.16);
  {
    const upper = ellipsoid(0.075, 0.15, 0.075, armMat, 22);
    upper.position.set(0, 0.09, 0.03);
    shieldArm.add(upper);
    const paw = ellipsoid(0.073, 0.068, 0.073, pawMat, 20);
    paw.position.set(0, 0.18, 0.055);
    shieldArm.add(paw);
    const shield = new THREE.Group();
    shield.position.set(0.03, 0.22, 0.10);
    shield.rotation.set(0.06, -0.55, 0.05);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.035, 36), mat('#6d5939', { roughness: 0.62, metalness: 0.28 }));
    disc.rotation.x = Math.PI / 2;
    disc.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.212, 0.02, 10, 40), mat('#9c8454', { roughness: 0.45, metalness: 0.5 }));
    const boss = ellipsoid(0.05, 0.05, 0.032, mat('#c4a45f', { roughness: 0.4, metalness: 0.62 }), 20);
    boss.position.z = 0.028;
    const bossRing = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 8, 26), mat('#b08f4e', { roughness: 0.45, metalness: 0.55 }));
    bossRing.position.z = 0.026;
    shield.add(disc, rim, boss, bossRing);
    shieldArm.add(shield);
  }
  shieldArm.rotation.z = -0.95;
  shieldArm.userData.baseZ = -0.95;
  body.add(shieldArm);

  // 摊开的后腿（蛤蟆腿）+ 脚趾
  for (const side of [-1, 1]) {
    const thigh = ellipsoid(0.17, 0.08, 0.20, armMat, 24);
    thigh.position.set(side * 0.34, 0.08, -0.02);
    thigh.rotation.y = side * -0.5;
    body.add(thigh);
    const foot = ellipsoid(0.10, 0.055, 0.16, armMat, 22);
    foot.position.set(side * 0.45, 0.055, 0.13);
    foot.rotation.y = side * -0.35;
    body.add(foot);
    for (const k of [-1, 0, 1]) {
      const toe = ellipsoid(0.036, 0.032, 0.056, pawMat, 12);
      toe.position.set(side * 0.45 + k * 0.055, 0.04, 0.275 - Math.abs(k) * 0.03);
      body.add(toe);
    }
  }

  return {
    ...MEME_CHARACTERS.daodungou,
    root,
    body,
    update(t, mode = 'idle') {
      const bob = Math.sin(t * 2.1) * 0.01;
      body.position.y = bob;
      const sq = Math.sin(t * 2.1) * 0.014;
      body.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
      head.rotation.z = Math.sin(t * 1.3) * 0.03;
      knifeArm.rotation.z = knifeArm.userData.baseZ + Math.sin(t * 2.5) * 0.09;
      shieldArm.rotation.z = shieldArm.userData.baseZ + Math.sin(t * 2.5 + 1.1) * 0.06;
      if (mode === 'walk') {
        body.position.y = Math.abs(Math.sin(t * 5.4)) * 0.035;
        body.rotation.z = Math.sin(t * 5.4) * 0.06;
        body.rotation.x = 0.04;
      } else {
        body.rotation.z = Math.sin(t * 0.9) * 0.02;
        body.rotation.x = 0;
      }
    },
  };
}

// 供刀盾狗毛色贴图使用的波浪边（不闭合路径，仅画线）
function wavyLineBack(ctx, w, y0, amp, freq, phase = 0) {
  for (let x = w; x >= 0; x -= 8) {
    const y = y0 + Math.sin((x / w) * TAU * freq + phase) * amp + Math.cos((x / w) * TAU * (freq * 2)) * amp * 0.4;
    ctx.lineTo(x, y);
  }
}

// ---------- 4. 奶龙 ----------
// 参考：官方 3D 渲染——头宽≈身宽、头高≈0.45 总高，梨形身 + 奶油肚皮，短粗四肢，手臂斜下≈35°，
// 短粗尾巴向后下，绿眼嵌在头面（白眼球仅细边），白牙笑口，粉肉垫 + 棕爪尖。
function buildNailong() {
  const root = new THREE.Group();
  root.name = '梗人物_奶龙';
  const body = new THREE.Group();
  root.add(body);

  const yellowMat = mat('#ffc231', { roughness: 0.62 });
  const yellowDeep = mat('#ffb02a', { roughness: 0.66 });
  const bellyMat = mat('#fdecc6', { roughness: 0.72 });
  const clawMat = mat('#6f4b30', { roughness: 0.6 });
  const padMat = mat('#f6a9b6', { roughness: 0.7 });
  const whiteMat = mat('#fffdf6', { roughness: 0.42 });
  const irisMat = mat('#3f8b4f', { roughness: 0.4 });
  const pupilMat = mat('#141312', { roughness: 0.35 });
  const mouthMat = mat('#6b2b2b', { roughness: 0.85 });

  // 短腿 + 脚掌（三爪） 估算：腿高 0.2m
  for (const side of [-1, 1]) {
    const leg = ellipsoid(0.125, 0.14, 0.135, yellowDeep, 24);
    leg.position.set(side * 0.16, 0.19, 0.0);
    body.add(leg);
    const foot = ellipsoid(0.135, 0.06, 0.175, yellowMat, 24);
    foot.position.set(side * 0.16, 0.06, 0.07);
    body.add(foot);
    for (const k of [-1, 0, 1]) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.06, 8), clawMat);
      claw.position.set(side * 0.16 + k * 0.06, 0.052, 0.245 - Math.abs(k) * 0.022);
      claw.rotation.x = Math.PI / 2 - 0.15;
      body.add(claw);
    }
  }

  // 梨形身体 估算：肩宽 0.72m、身高 0.72m，中心离地 0.52m
  const torso = ellipsoid(0.36, 0.36, 0.33, yellowDeep, 40);
  torso.position.set(0, 0.52, 0);
  body.add(torso);
  // 颈部过渡（不鼓出两侧轮廓）
  const neck = ellipsoid(0.27, 0.20, 0.26, yellowMat, 32);
  neck.position.set(0, 0.86, 0);
  body.add(neck);
  // 奶油肚皮
  const belly = ellipsoid(0.25, 0.29, 0.13, bellyMat, 32);
  belly.position.set(0, 0.48, 0.25);
  body.add(belly);

  // 头 估算：宽 0.77m × 高 0.70m，中心离地 1.04m（总高约 1.39m）
  const head = new THREE.Group();
  head.position.set(0, 1.04, 0);
  body.add(head);
  const skull = ellipsoid(0.385, 0.35, 0.36, yellowMat, 46);
  head.add(skull);

  // 眼睛：绿虹膜为主、白眼球仅细边，嵌在头面并略向外偏
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.15, 0.05, 0.305);
    eye.rotation.y = side * 0.36;
    const sclera = ellipsoid(0.068, 0.078, 0.026, whiteMat, 22);
    const iris = ellipsoid(0.06, 0.067, 0.024, irisMat, 20);
    iris.position.z = 0.010;
    const pupil = ellipsoid(0.034, 0.038, 0.018, pupilMat, 16);
    pupil.position.z = 0.022;
    const hl = ellipsoid(0.012, 0.012, 0.008, whiteMat, 10);
    hl.position.set(-0.018, 0.02, 0.032);
    eye.add(sclera, iris, pupil, hl);
    head.add(eye);
  }

  // 腮红（淡）
  for (const side of [-1, 1]) {
    const blush = ellipsoid(0.05, 0.03, 0.015, padMat, 16);
    blush.position.set(side * 0.245, -0.045, 0.225);
    blush.rotation.y = side * 0.7;
    head.add(blush);
  }

  // 笑口：暗红口腔 + 上排白牙 + 粉舌
  const mouth = new THREE.Group();
  mouth.position.set(0, -0.10, 0.315);
  const cavity = ellipsoid(0.095, 0.055, 0.045, mouthMat, 24);
  const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.016, 0.016), whiteMat);
  teeth.position.set(0, 0.032, 0.042);
  const tongue = ellipsoid(0.055, 0.026, 0.03, mat('#ef8f95', { roughness: 0.7 }), 18);
  tongue.position.set(0, -0.028, 0.028);
  mouth.add(cavity, teeth, tongue);
  head.add(mouth);

  // 短粗手臂（肩部枢轴，斜下 ≈35°，带粉肉垫与棕爪尖）
  const arms = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.32, 0.68, 0.05);
    const arm = ellipsoid(0.08, 0.15, 0.08, yellowDeep, 22);
    arm.position.set(0, 0.09, 0);
    const paw = ellipsoid(0.078, 0.078, 0.078, yellowDeep, 20);
    paw.position.set(0, 0.19, 0.01);
    const pad = ellipsoid(0.04, 0.045, 0.016, padMat, 16);
    pad.position.set(0, 0.19, 0.072);
    pivot.add(arm, paw, pad);
    for (const k of [-1, 0, 1]) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.05, 8), clawMat);
      claw.position.set(k * 0.04, 0.255 - Math.abs(k) * 0.012, 0.022);
      claw.rotation.x = 0.35;
      claw.rotation.z = k * -0.25;
      pivot.add(claw);
    }
    const baseZ = side * -1.95;
    pivot.rotation.z = baseZ;
    pivot.userData.baseZ = baseZ;
    body.add(pivot);
    arms.push({ pivot, side });
  }

  // 尾巴：旋转体锥形 + 顶点向下弯曲（短粗、向后下）
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.30, -0.26);
  {
    const len = 0.52;
    const pts = [];
    for (let i = 0; i <= 14; i += 1) {
      const s = i / 14;
      const r = 0.15 * Math.pow(1 - s, 0.8) + 0.015;
      pts.push(new THREE.Vector2(Math.max(0.004, r), s * len));
    }
    const tailGeo = new THREE.LatheGeometry(pts, 24);
    const tPos = tailGeo.attributes.position;
    for (let i = 0; i < tPos.count; i += 1) {
      const y = tPos.getY(i);
      const z = tPos.getZ(i);
      const s = y / len;
      tPos.setY(i, -0.18 * Math.pow(s, 1.25));
      tPos.setZ(i, z - 0.44 * s);
    }
    tPos.needsUpdate = true;
    tailGeo.computeVertexNormals();
    const tailMesh = new THREE.Mesh(tailGeo, yellowDeep);
    tailMesh.castShadow = true;
    tailPivot.add(tailMesh);
  }
  body.add(tailPivot);

  return {
    ...MEME_CHARACTERS.nailong,
    root,
    body,
    update(t, mode = 'idle') {
      const bob = Math.sin(t * 1.9) * 0.014;
      body.position.y = bob;
      const sq = Math.sin(t * 1.9) * 0.011;
      body.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
      head.rotation.z = Math.sin(t * 1.1) * 0.04;
      head.rotation.x = Math.sin(t * 1.6) * 0.02;
      for (const { pivot, side } of arms) {
        pivot.rotation.z = pivot.userData.baseZ + Math.sin(t * 2.0 + side * 0.9) * 0.1;
      }
      tailPivot.rotation.x = Math.sin(t * 1.7) * 0.07;
      tailPivot.rotation.y = Math.sin(t * 1.3) * 0.1;
      if (mode === 'walk') {
        body.position.y = Math.abs(Math.sin(t * 5.0)) * 0.04;
        body.rotation.z = Math.sin(t * 5.0) * 0.05;
        body.rotation.x = 0.05;
      } else {
        body.rotation.z = Math.sin(t * 0.85) * 0.016;
        body.rotation.x = 0;
      }
    },
  };
}

// ---------- 5. 奶蛙 ----------
// 参考：黄色梨形直立体态（头身连成一体）、头顶两侧外鼓的绿虹膜大眼、奶油肚皮、双手搭在肚子上、深橄榄色手脚。
// 仅作 GLB 加载失败时的程序化回退，造型从简；比例按参考图估算：头高约 0.3 总高、眼径约 0.1 总高、肚皮约 0.5 身宽。
function buildNaiwa() {
  const root = new THREE.Group();
  root.name = '梗人物_奶蛙';
  const body = new THREE.Group();
  root.add(body);

  const yellowMat = mat('#f7c22e', { roughness: 0.62 });
  const yellowDeep = mat('#eeb224', { roughness: 0.66 });
  const bellyMat = mat('#f4dfb6', { roughness: 0.72 });
  const limbMat = mat('#6e6a3b', { roughness: 0.66 });
  const whiteMat = mat('#fffdf6', { roughness: 0.42 });
  const irisMat = mat('#4f9e6a', { roughness: 0.4 });
  const pupilMat = mat('#141312', { roughness: 0.35 });

  // 短粗腿 + 深橄榄色三趾脚 估算：腿高 0.32m
  for (const side of [-1, 1]) {
    const leg = ellipsoid(0.125, 0.21, 0.135, yellowDeep, 22);
    leg.position.set(side * 0.155, 0.3, 0);
    body.add(leg);
    const foot = ellipsoid(0.128, 0.06, 0.18, limbMat, 22);
    foot.position.set(side * 0.155, 0.06, 0.075);
    body.add(foot);
    for (const k of [-1, 0, 1]) {
      const toe = ellipsoid(0.042, 0.036, 0.06, limbMat, 14);
      toe.position.set(side * 0.155 + k * 0.078, 0.05, 0.235 - Math.abs(k) * 0.03);
      body.add(toe);
    }
  }

  // 梨形躯干 + 头（上下大幅重叠，融成一体，无“雪人”接缝） 估算：身高 1.1m
  const torso = ellipsoid(0.33, 0.46, 0.30, yellowDeep, 36);
  torso.position.set(0, 0.64, 0);
  body.add(torso);
  const chest = ellipsoid(0.25, 0.31, 0.245, yellowMat, 32);
  chest.position.set(0, 1.06, 0.01);
  body.add(chest);
  // 奶油肚皮
  const belly = ellipsoid(0.245, 0.33, 0.115, bellyMat, 28);
  belly.position.set(0, 0.72, 0.225);
  body.add(belly);

  // 双眼：头顶两侧外鼓的绿虹膜大眼（参考图眼径约 0.1 总高）
  const head = new THREE.Group();
  head.position.set(0, 1.18, 0.02);
  body.add(head);
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.148, 0.1, 0.14);
    eye.rotation.y = side * 0.7;
    const sclera = ellipsoid(0.07, 0.074, 0.05, whiteMat, 20);
    const iris = ellipsoid(0.058, 0.062, 0.036, irisMat, 18);
    iris.position.z = 0.022;
    const pupil = ellipsoid(0.034, 0.038, 0.022, pupilMat, 16);
    pupil.position.z = 0.044;
    eye.add(sclera, iris, pupil);
    head.add(eye);
  }
  // 小嘴（横缝）
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.012, 0.02), mat('#6b3b22', { roughness: 0.8 }));
  mouth.position.set(0, -0.06, 0.244);
  head.add(mouth);

  // 手臂：肩 → 肘弯向前 → 双手搭在肚皮两侧
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.29, 0.94, 0.05);
    const upper = ellipsoid(0.085, 0.17, 0.09, yellowMat, 18);
    upper.position.set(side * 0.01, -0.1, 0.02);
    upper.rotation.z = side * -0.12;
    arm.add(upper);
    const forearm = ellipsoid(0.078, 0.085, 0.17, yellowDeep, 18);
    forearm.position.set(side * -0.07, -0.24, 0.15);
    forearm.rotation.set(0.25, side * 0.55, 0);
    arm.add(forearm);
    const hand = ellipsoid(0.078, 0.055, 0.085, limbMat, 16);
    hand.position.set(side * -0.14, -0.245, 0.27);
    hand.rotation.y = side * 0.5;
    arm.add(hand);
    body.add(arm);
  }

  return {
    ...MEME_CHARACTERS.naiwa,
    root,
    body,
    update(t, mode = 'idle') {
      const bob = Math.sin(t * 1.9) * 0.012;
      body.position.y = bob;
      head.rotation.z = Math.sin(t * 1.2) * 0.035;
      if (mode === 'walk') {
        body.position.y = Math.abs(Math.sin(t * 5.0)) * 0.04;
        body.rotation.z = Math.sin(t * 5.0) * 0.05;
        body.rotation.x = 0.05;
      } else {
        body.rotation.z = Math.sin(t * 0.85) * 0.016;
        body.rotation.x = 0;
      }
    },
  };
}

const BUILDERS = {
  miaocuijiao: buildMiaocuijiao,
  gugugaga: buildGugugaga,
  daodungou: buildDaodungou,
  nailong: buildNailong,
  naiwa: buildNaiwa,
};

// 构建一个梗人物：返回 { ...meta, root, body, update(t, mode) }
export function buildMemeCharacter(id) {
  const builder = BUILDERS[id];
  if (!builder) throw new Error(`未知梗人物：${id}`);
  return builder();
}

// 一次性构建全部（预览页 / 后续 NPC 接入共用）
export function buildAllMemeCharacters() {
  return Object.keys(MEME_CHARACTERS).map((id) => buildMemeCharacter(id));
}
