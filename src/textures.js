// 程序化材质与纹理模块：对照 参考资料/实景参考/ 照片生成本地 Canvas PBR 贴图，零外部图片依赖。
import * as THREE from 'three';
import { BUILDING_PALETTES } from './config.js';

const textureCache = new Map();

function configureTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  tex.needsUpdate = true;
  return tex;
}

// 生成建筑立面（512×256 漫反射 + 夜间窗灯自发光 + 粗糙度 + 凹凸贴图），单张贴图代表 1 层高（3.6m）× 约 7.2m 宽。
export function getFacadeTextures(styleKey = 'academic') {
  const key = `facade:${styleKey}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const pal = BUILDING_PALETTES[styleKey] || BUILDING_PALETTES.academic;
  const W = 512;
  const H = 256;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = W;
  albedoCanvas.height = H;
  const ctx = albedoCanvas.getContext('2d');

  const emitCanvas = document.createElement('canvas');
  emitCanvas.width = W;
  emitCanvas.height = H;
  const ectx = emitCanvas.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, W, H);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rctx = roughCanvas.getContext('2d');
  // 墙面默认高粗糙度（约 0.88），窗户玻璃后续覆写为低粗糙度以获得真实天空反射
  rctx.fillStyle = 'rgb(224,224,224)';
  rctx.fillRect(0, 0, W, H);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bctx = bumpCanvas.getContext('2d');
  bctx.fillStyle = 'rgb(148,148,148)';
  bctx.fillRect(0, 0, W, H);

  // 基础墙面底色 + 轻微垂直受光/檐下渐变层次
  ctx.fillStyle = pal.wall;
  ctx.fillRect(0, 0, W, H);
  const wallGrad = ctx.createLinearGradient(0, 0, 0, H);
  wallGrad.addColorStop(0, 'rgba(32, 30, 28, 0.10)');
  wallGrad.addColorStop(0.18, 'rgba(255, 255, 255, 0.03)');
  wallGrad.addColorStop(0.84, 'rgba(0, 0, 0, 0.0)');
  wallGrad.addColorStop(1, 'rgba(24, 22, 20, 0.09)');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, W, H);

  // 依真实照片与 2.5D 地图绘制墙面肌理、粗糙度微变化与凹凸缝隙
  if (
    styleKey === 'library'
    || styleKey === 'modern'
    || styleKey === 'modern_cream'
    || styleKey === 'taupe_modern'
    || styleKey === 'slate_modern'
  ) {
    // 现代石材/瓷砖分格幕墙：每块板材带微弱色差与凹缝
    for (let gy = 0; gy < H; gy += 32) {
      for (let gx = 0; gx < W; gx += 32) {
        const hash = ((gx * 13 + gy * 29) % 17) - 8;
        ctx.fillStyle = hash > 0 ? `rgba(255,255,255,${(hash * 0.004).toFixed(3)})` : `rgba(30,36,44,${(-hash * 0.004).toFixed(3)})`;
        ctx.fillRect(gx + 1, gy + 1, 30, 30);
        const rv = 204 + hash * 2;
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(gx + 1, gy + 1, 30, 30);
      }
    }
    ctx.strokeStyle = 'rgba(80, 90, 100, 0.22)';
    ctx.lineWidth = 2;
    bctx.strokeStyle = 'rgb(96,96,96)';
    bctx.lineWidth = 2;
    for (let x = 0; x <= W; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      bctx.beginPath(); bctx.moveTo(x, 0); bctx.lineTo(x, H); bctx.stroke();
    }
    for (let y = 0; y <= H; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(W, y); bctx.stroke();
    }
  } else if (
    styleKey === 'grey_brick'
    || styleKey === 'grey_red_roof'
    || styleKey === 'crimson_historic'
    || styleKey === 'brick_modern'
  ) {
    // 青砖/红砖错缝砌体：逐块微明暗变化 + 凹陷灰缝
    const brickH = 16;
    const brickW = 40;
    for (let row = 0; row < H / brickH; row += 1) {
      const y = row * brickH;
      const offset = row % 2 === 0 ? 0 : brickW * 0.5;
      for (let x = -brickW; x < W + brickW; x += brickW) {
        const bx = x + offset;
        const hVal = ((row * 31 + Math.abs(x) * 7) % 19) - 9;
        ctx.fillStyle = hVal > 0 ? `rgba(255,248,238,${(hVal * 0.005).toFixed(3)})` : `rgba(20,18,16,${(-hVal * 0.006).toFixed(3)})`;
        ctx.fillRect(bx + 2, y + 2, brickW - 4, brickH - 3);
        const bv = 156 + hVal * 2;
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(bx + 2, y + 2, brickW - 4, brickH - 3);
        const rv = 218 + hVal * 2;
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(bx + 2, y + 2, brickW - 4, brickH - 3);
      }
    }
    ctx.strokeStyle = styleKey === 'crimson_historic' || styleKey === 'brick_modern'
      ? 'rgba(235, 224, 212, 0.24)'
      : 'rgba(200, 208, 216, 0.18)';
    ctx.lineWidth = 2;
    bctx.strokeStyle = 'rgb(88,88,88)';
    bctx.lineWidth = 2.5;
    rctx.strokeStyle = 'rgb(245,245,245)';
    rctx.lineWidth = 2.5;
    for (let y = 0; y < H; y += brickH) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(W, y); bctx.stroke();
      rctx.beginPath(); rctx.moveTo(0, y); rctx.lineTo(W, y); rctx.stroke();
      const offset = (y / brickH) % 2 === 0 ? 0 : brickW * 0.5;
      for (let x = offset; x < W; x += brickW) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + brickH); ctx.stroke();
        bctx.beginPath(); bctx.moveTo(x, y); bctx.lineTo(x, y + brickH); bctx.stroke();
      }
    }
  } else {
    // 抹灰/涂料墙面：细腻颗粒质感与微弱粗糙度斑驳
    for (let i = 0; i < 620; i += 1) {
      const x = (i * 97 + (i % 13) * 17) % W;
      const y = (i * 53 + (i % 7) * 11) % H;
      const w = 10 + (i % 18);
      const h = 4 + (i % 7);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(54,48,40,0.045)';
      ctx.fillRect(x, y, w, h);
      const bv = i % 2 === 0 ? 156 : 138;
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, w * 0.6, h * 0.6);
      const rv = i % 3 === 0 ? 236 : 216;
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(x, y, w, h);
    }
  }

  // 楼层水平腰线 / 石材线脚（带底阴影与凸起高度）
  ctx.fillStyle = pal.trim;
  ctx.fillRect(0, 0, W, 20);
  ctx.fillStyle = 'rgba(32, 28, 24, 0.22)';
  ctx.fillRect(0, 20, W, 6);
  ctx.fillStyle = pal.trim;
  ctx.fillRect(0, H - 18, W, 18);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(0, H - 18, W, 3);

  bctx.fillStyle = 'rgb(220,220,220)';
  bctx.fillRect(0, 0, W, 20);
  bctx.fillRect(0, H - 18, W, 18);
  bctx.fillStyle = 'rgb(104,104,104)';
  bctx.fillRect(0, 20, W, 5);
  rctx.fillStyle = 'rgb(186,186,186)';
  rctx.fillRect(0, 0, W, 20);
  rctx.fillRect(0, H - 18, W, 18);

  // 苏式古典立面竖向壁柱
  if (styleKey === 'historic_grand' || styleKey === 'historic') {
    const pilasterXs = [0, W / 2 - 12, W - 24];
    for (const px of pilasterXs) {
      ctx.fillStyle = pal.trim;
      ctx.globalAlpha = 0.48;
      ctx.fillRect(px, 26, 24, H - 44);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(35,30,24,0.16)';
      ctx.fillRect(px + 24, 26, 4, H - 44);
      bctx.fillStyle = 'rgb(206,206,206)';
      bctx.fillRect(px, 26, 24, H - 44);
      rctx.fillStyle = 'rgb(192,192,192)';
      rctx.fillRect(px, 26, 24, H - 44);
    }
  }

  // 窗格排布（按实景照片区分：敬文图书馆 4 列方格窗，苏式老楼竖长多格木窗，现代楼宇宽窗）
  const cols = styleKey === 'library' ? 4 : 3;
  const colW = W / cols;
  const isModernCool = styleKey === 'library' || styleKey === 'modern' || styleKey === 'slate_modern' || styleKey === 'sports';

  for (let c = 0; c < cols; c += 1) {
    const marginX = styleKey === 'library' ? 14 : 26;
    const wx = c * colW + marginX;
    const ww = colW - marginX * 2;
    const wy = styleKey === 'library' ? 38 : 46;
    const wh = styleKey === 'library' ? 156 : styleKey === 'historic_grand' ? 142 : 132;

    // 窗洞深度凹槽阴影（上过梁阴影深于侧边，强化立体进深）
    ctx.fillStyle = 'rgba(20, 26, 34, 0.42)';
    ctx.fillRect(wx - 5, wy - 6, ww + 10, wh + 10);
    ctx.fillStyle = 'rgba(12, 16, 22, 0.56)';
    ctx.fillRect(wx - 3, wy - 5, ww + 6, 12);

    // 凹凸图：窗洞内凹
    bctx.fillStyle = 'rgb(44,44,44)';
    bctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

    // 玻璃基底（室内深景渐变 + 顶部窗帘/百叶暗带 + 玻璃斜向天光反射条纹）
    const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
    grad.addColorStop(0, '#4f718d');
    grad.addColorStop(0.24, '#6286a3');
    grad.addColorStop(0.55, pal.windowTint);
    grad.addColorStop(1, '#1c2936');
    ctx.fillStyle = grad;
    ctx.fillRect(wx, wy, ww, wh);

    // 室内微弱百叶/窗帘层次
    ctx.fillStyle = 'rgba(14, 22, 32, 0.24)';
    ctx.fillRect(wx, wy, ww, wh * 0.22);
    ctx.fillStyle = 'rgba(200, 228, 248, 0.14)';
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.08, wy);
    ctx.lineTo(wx + ww * 0.34, wy);
    ctx.lineTo(wx + ww * 0.12, wy + wh);
    ctx.lineTo(wx, wy + wh);
    ctx.closePath();
    ctx.fill();

    // 关键 PBR 区分：玻璃区域粗糙度压至 ~0.10（rgb 26），在 PMREM 环境光下呈现真实镜面天空/暮光/夜灯反射
    rctx.fillStyle = 'rgb(26,26,26)';
    rctx.fillRect(wx, wy, ww, wh);
    bctx.fillStyle = 'rgb(64,64,64)';
    bctx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);

    // 实景风格多格窗棂与外框
    const frameCol = styleKey === 'historic_grand' || styleKey === 'historic' ? '#eae4d8' : pal.trim;
    ctx.strokeStyle = frameCol;
    ctx.lineWidth = 4;
    ctx.strokeRect(wx + 1, wy + 1, ww - 2, wh - 2);
    ctx.fillStyle = frameCol;
    ctx.fillRect(wx + ww / 2 - 3, wy, 6, wh);
    ctx.fillRect(wx, wy + wh * 0.34, ww, 5);
    ctx.fillRect(wx, wy + wh * 0.68, ww, 5);

    rctx.strokeStyle = 'rgb(138,138,138)';
    rctx.lineWidth = 5;
    rctx.strokeRect(wx + 1, wy + 1, ww - 2, wh - 2);
    rctx.fillStyle = 'rgb(138,138,138)';
    rctx.fillRect(wx + ww / 2 - 3, wy, 6, wh);
    rctx.fillRect(wx, wy + wh * 0.34, ww, 5);
    rctx.fillRect(wx, wy + wh * 0.68, ww, 5);

    bctx.strokeStyle = 'rgb(186,186,186)';
    bctx.lineWidth = 5;
    bctx.strokeRect(wx + 1, wy + 1, ww - 2, wh - 2);
    bctx.fillStyle = 'rgb(184,184,184)';
    bctx.fillRect(wx + ww / 2 - 3, wy, 6, wh);
    bctx.fillRect(wx, wy + wh * 0.34, ww, 5);
    bctx.fillRect(wx, wy + wh * 0.68, ww, 5);

    // 突出窗台石线脚与下沿微阴影
    ctx.fillStyle = pal.trim;
    ctx.fillRect(wx - 8, wy + wh, ww + 16, 10);
    ctx.fillStyle = 'rgba(28, 24, 20, 0.28)';
    ctx.fillRect(wx - 8, wy + wh + 10, ww + 16, 5);
    bctx.fillStyle = 'rgb(236,236,236)';
    bctx.fillRect(wx - 8, wy + wh, ww + 16, 10);
    rctx.fillStyle = 'rgb(176,176,176)';
    rctx.fillRect(wx - 8, wy + wh, ww + 16, 10);

    // 宿舍楼阳台栏杆（对照 2.5D 地图与 17号商经楼）
    if (styleKey.startsWith('dorm') && c === 1) {
      ctx.fillStyle = pal.accent;
      ctx.fillRect(wx - 8, wy + wh - 36, ww + 16, 42);
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      bctx.fillStyle = 'rgb(210,210,210)';
      rctx.fillStyle = 'rgb(168,168,168)';
      rctx.fillRect(wx - 8, wy + wh - 36, ww + 16, 42);
      for (let bx = wx; bx < wx + ww; bx += 14) {
        ctx.fillRect(bx, wy + wh - 32, 4, 34);
        bctx.fillRect(bx, wy + wh - 32, 4, 34);
      }
    }

    // 夜间窗灯自发光蒙版（全部窗格写入纯净灰度与柔和渐变，由 buildings.js 着色器按世界坐标逐室随机亮灭与分配冷暖色温）
    const egrad = ectx.createLinearGradient(wx, wy, wx, wy + wh);
    egrad.addColorStop(0, '#fff7e4');
    egrad.addColorStop(0.45, '#e8d8b8');
    egrad.addColorStop(1, '#847460');
    ectx.fillStyle = egrad;
    ectx.fillRect(wx + 4, wy + 4, ww - 8, wh - 8);

    // 保留百叶顶带与窗棂暗剪影，保证夜景窗格细腻
    ectx.fillStyle = 'rgba(18, 16, 14, 0.30)';
    ectx.fillRect(wx + 4, wy + 4, ww - 8, wh * 0.14);
    ectx.fillStyle = '#0e0e0e';
    ectx.fillRect(wx + ww / 2 - 3, wy, 6, wh);
    ectx.fillRect(wx, wy + wh * 0.34, ww, 5);
    ectx.fillRect(wx, wy + wh * 0.68, ww, 5);
  }

  const map = configureTexture(albedoCanvas, { repeatX: 1, repeatY: 1, srgb: true });
  const emissiveMap = configureTexture(emitCanvas, { repeatX: 1, repeatY: 1, srgb: true });
  const roughnessMap = configureTexture(roughCanvas, { repeatX: 1, repeatY: 1, srgb: false });
  const bumpMap = configureTexture(bumpCanvas, { repeatX: 1, repeatY: 1, srgb: false });
  const result = { map, emissiveMap, roughnessMap, bumpMap };
  textureCache.set(key, result);
  return result;
}

// 瓦面屋顶纹理（支持航拍实景的红瓦 #b35338 与东区/凉亭的黛瓦 #3a424a）
export function getRoofTexture(baseColor = '#b35338') {
  const key = `roof:${baseColor}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 128, 128);

  for (let x = 0; x < 128; x += 8) {
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x, 0, 2, 128);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x + 6, 0, 2, 128);
  }
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, y, 128, 2);
  }

  const tex = configureTexture(canvas, { repeatX: 4, repeatY: 4, srgb: true });
  textureCache.set(key, tex);
  return tex;
}

// 校园草坪与大地肌理纹理
export function getGroundTexture() {
  if (textureCache.has('ground')) return textureCache.get('ground');
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#b4cc99';
  ctx.fillRect(0, 0, 512, 512);

  // 无缝多尺度草地生态色斑（环绕绘制避免拼接缝）
  const drawWrapCircle = (x, y, r, fill) => {
    ctx.fillStyle = fill;
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        if (x + ox + r < 0 || x + ox - r > 512 || y + oy + r < 0 || y + oy - r > 512) continue;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };
  for (let i = 0; i < 180; i += 1) {
    const x = (i * 131 + (i % 13) * 37) % 512;
    const y = (i * 89 + (i % 17) * 29) % 512;
    const r = 16 + (i % 24);
    const fill = i % 3 === 0
      ? 'rgba(92, 138, 72, 0.14)'
      : i % 3 === 1
        ? 'rgba(204, 222, 168, 0.15)'
        : 'rgba(128, 166, 94, 0.12)';
    drawWrapCircle(x, y, r, fill);
  }
  // 细密草叶短簇笔触与微量暖色落叶点缀
  for (let i = 0; i < 4200; i += 1) {
    const x = (i * 73 + (i % 19) * 23) % 512;
    const y = (i * 47 + (i % 23) * 17) % 512;
    const len = 3 + (i % 5);
    ctx.fillStyle = i % 19 === 0
      ? 'rgba(182, 168, 114, 0.22)'
      : i % 3 === 0
        ? 'rgba(72, 118, 58, 0.22)'
        : 'rgba(218, 234, 186, 0.19)';
    ctx.fillRect(x, y, 2, len);
  }
  const tex = configureTexture(canvas, { repeatX: 28, repeatY: 28, srgb: true });
  textureCache.set('ground', tex);
  return tex;
}

// 校园大地与绿地细密草绒微凹凸法线贴图（人视漫步低视角增强草坪颗粒质感）
export function getGroundBumpMap() {
  if (textureCache.has('groundBump')) return textureCache.get('groundBump');
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5600; i += 1) {
    const x = (i * 61 + (i % 17) * 29) % 512;
    const y = (i * 43 + (i % 19) * 31) % 512;
    const v = i % 2 === 0 ? 158 + (i % 48) : 96 - (i % 38);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 3 + (i % 4));
  }
  const tex = configureTexture(canvas, { repeatX: 28, repeatY: 28, srgb: false });
  textureCache.set('groundBump', tex);
  return tex;
}

// 绿地与中轴草坪纹理（含柔和正弦修剪条纹与细密草簇层次）
export function getLawnTexture() {
  if (textureCache.has('lawn')) return textureCache.get('lawn');
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#6da65a';
  ctx.fillRect(0, 0, 512, 512);

  // 柔和修剪草坪条带（无生硬硬边）
  for (let y = 0; y < 512; y += 4) {
    const wave = Math.sin((y / 512) * Math.PI * 8);
    ctx.fillStyle = wave >= 0
      ? `rgba(148, 202, 114, ${(wave * 0.16).toFixed(3)})`
      : `rgba(54, 108, 48, ${(-wave * 0.14).toFixed(3)})`;
    ctx.fillRect(0, y, 512, 4);
  }
  for (let i = 0; i < 120; i += 1) {
    const x = (i * 137 + (i % 11) * 41) % 512;
    const y = (i * 97 + (i % 13) * 31) % 512;
    const r = 10 + (i % 18);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(168, 212, 132, 0.10)' : 'rgba(48, 96, 46, 0.10)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 4200; i += 1) {
    const x = (i * 67 + (i % 13) * 23) % 512;
    const y = (i * 43 + (i % 17) * 19) % 512;
    ctx.fillStyle = i % 3 === 0
      ? 'rgba(176, 220, 140, 0.24)'
      : i % 3 === 1
        ? 'rgba(52, 98, 48, 0.22)'
        : 'rgba(124, 174, 92, 0.18)';
    ctx.fillRect(x, y, 2, 4);
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  textureCache.set('lawn', tex);
  return tex;
}

// 石材广场与中轴步行道铺装纹理（清晰花岗岩地砖拼缝，远近视角均不糊成纯色）
export function getPlazaTexture() {
  if (textureCache.has('plaza')) return textureCache.get('plaza');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d8d2c6';
  ctx.fillRect(0, 0, 256, 256);

  const step = 64;
  const tones = ['#e2ddd2', '#d7d1c4', '#ded8cc', '#cec7b9'];
  for (let gy = 0; gy < 4; gy += 1) {
    for (let gx = 0; gx < 4; gx += 1) {
      const x = gx * step;
      const y = gy * step;
      ctx.fillStyle = tones[(gx * 3 + gy * 5) % tones.length];
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(x + 2, y + 2, step - 4, 2);
      ctx.fillRect(x + 2, y + 2, 2, step - 4);
    }
  }
  for (let i = 0; i < 900; i += 1) {
    const x = (i * 53) % 256;
    const y = (i * 37) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(90, 84, 76, 0.08)' : 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(88, 82, 74, 0.45)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  textureCache.set('plaza', tex);
  return tex;
}

// 平屋顶浅灰建筑保护层与伸缩分格纹理（避免现代大楼呈现纯黑平板）
export function getFlatRoofTexture(baseColor = '#7d858e') {
  const key = `flatroof:${baseColor}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  // 提亮过暗的屋顶基色至真实水泥/防水砾石屋面亮度区间
  const c = new THREE.Color(baseColor);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  if (hsl.l < 0.44) c.setHSL(hsl.h, Math.min(hsl.s, 0.18), 0.46 + hsl.l * 0.22);
  ctx.fillStyle = `#${c.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 620; i += 1) {
    const x = (i * 47 + (i % 11) * 9) % 256;
    const y = (i * 31 + (i % 7) * 13) % 256;
    const w = 6 + (i % 10);
    const h = 4 + (i % 8);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.065)' : 'rgba(25,30,36,0.055)';
    ctx.fillRect(x, y, w, h);
  }
  ctx.strokeStyle = 'rgba(38, 44, 52, 0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  for (let i = 32; i < 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  textureCache.set(key, tex);
  return tex;
}

// 花岗岩/石砌墙面纹理（南门花岗岩、015老化学馆连廊拱洞石墙）
export function getStoneTexture(baseColor = '#b4aea4') {
  const key = `stone:${baseColor}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 128, 128);

  for (let i = 0; i < 520; i += 1) {
    const x = (i * 47) % 128;
    const y = (i * 31) % 128;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(40,36,32,0.10)';
    ctx.fillRect(x, y, 3, 2);
  }
  ctx.strokeStyle = 'rgba(65, 60, 54, 0.22)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < 128; y += 32) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
    const off = (y / 32) % 2 === 0 ? 0 : 32;
    for (let x = off; x < 128; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 32); ctx.stroke();
    }
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  textureCache.set(key, tex);
  return tex;
}

// 田径场塑胶跑道纹理
export function getTrackTexture() {
  if (textureCache.has('track')) return textureCache.get('track');
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c45b46';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 420; i += 1) {
    const x = (i * 37) % 128;
    const y = (i * 53) % 128;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,220,200,0.08)' : 'rgba(80,24,18,0.10)';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 2;
  for (let x = 16; x < 128; x += 32) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  textureCache.set('track', tex);
  return tex;
}

// 道路沥青/步道石材纹理
export function getRoadTexture(kind = 'main') {
  const key = `road:${kind}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  if (kind === 'footway') {
    ctx.fillStyle = '#cfc7b8';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(120, 112, 98, 0.24)';
    for (let y = 0; y < 128; y += 16) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
    }
  } else {
    const isCity = kind === 'city' || kind === 'city_junction';
    const isJunction = kind === 'junction' || kind === 'city_junction';
    ctx.fillStyle = isCity ? '#6d7278' : '#7f8488';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 420; i += 1) {
      const x = (i * 37) % 128;
      const y = (i * 59) % 128;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, y, 2, 2);
    }
    if (!isJunction) {
      ctx.fillStyle = '#d8d3c8';
      ctx.fillRect(0, 0, 8, 128);
      ctx.fillRect(120, 0, 8, 128);
      if (kind === 'main' || kind === 'city') {
        ctx.fillStyle = 'rgba(246, 240, 222, 0.72)';
        ctx.fillRect(62, 16, 4, 42);
        ctx.fillRect(62, 80, 4, 42);
      }
    }
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  textureCache.set(key, tex);
  return tex;
}

// 水面波纹起伏纹理
export function getWaterBumpTexture() {
  if (textureCache.has('waterBump')) return textureCache.get('waterBump');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 256; x += 8) {
      const v = Math.sin(x * 0.098 + Math.cos(y * 0.073) * 1.4) * 0.5 + Math.cos(y * 0.147) * 0.5;
      const c = Math.round(128 + v * 52);
      ctx.fillStyle = `rgb(${c},${c},${c})`;
      ctx.fillRect(x, y, 8, 8);
    }
  }
  const tex = configureTexture(canvas, { repeatX: 5, repeatY: 5, srgb: false });
  textureCache.set('waterBump', tex);
  return tex;
}

// 足球场草坪标线纹理
export function getSoccerTexture() {
  if (textureCache.has('soccer')) return textureCache.get('soccer');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 16; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#579c52' : '#63ab5d';
    ctx.fillRect(0, i * 32, 256, 32);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.88)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 22, 220, 468);
  ctx.beginPath(); ctx.moveTo(18, 256); ctx.lineTo(238, 256); ctx.stroke();
  ctx.beginPath(); ctx.arc(128, 256, 36, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeRect(64, 22, 128, 66);
  ctx.strokeRect(64, 424, 128, 66);
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set('soccer', tex);
  return tex;
}

// 双联室外篮球场纹理（严格对照官方 2.5D 地图：深砖红色塑胶球场配清晰白线）
export function getBasketballTexture() {
  if (textureCache.has('basketball')) return textureCache.get('basketball');
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#9c3c36';
  ctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 2; i += 1) {
    const ox = 16 + i * 246;
    const cw = 234;
    const ch = 216;
    const oy = 20;
    ctx.fillStyle = '#b94840';
    ctx.fillRect(ox, oy, cw, ch);
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(ox, oy, cw, ch);
    ctx.beginPath(); ctx.moveTo(ox + cw / 2, oy); ctx.lineTo(ox + cw / 2, oy + ch); ctx.stroke();
    ctx.beginPath(); ctx.arc(ox + cw / 2, oy + ch / 2, 24, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#3f6e78';
    ctx.fillRect(ox, oy + ch / 2 - 28, 46, 56);
    ctx.fillRect(ox + cw - 46, oy + ch / 2 - 28, 46, 56);
    ctx.strokeRect(ox, oy + ch / 2 - 28, 46, 56);
    ctx.strokeRect(ox + cw - 46, oy + ch / 2 - 28, 46, 56);
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set('basketball', tex);
  return tex;
}

// 单片标准篮球场纹理（256x512 纵向：长边沿 V 轴，适配任意朝向与多片网格拼铺）
export function getSingleBasketballTexture() {
  if (textureCache.has('basketball_single')) return textureCache.get('basketball_single');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#538a62';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#c45446';
  ctx.fillRect(18, 22, 220, 468);
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 22, 220, 468);
  ctx.beginPath(); ctx.moveTo(18, 256); ctx.lineTo(238, 256); ctx.stroke();
  ctx.beginPath(); ctx.arc(128, 256, 28, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#3f6e78';
  ctx.fillRect(92, 22, 72, 68);
  ctx.fillRect(92, 422, 72, 68);
  ctx.strokeRect(92, 22, 72, 68);
  ctx.strokeRect(92, 422, 72, 68);
  ctx.beginPath(); ctx.arc(128, 42, 76, 0.14 * Math.PI, 0.86 * Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(128, 470, 76, 1.14 * Math.PI, 1.86 * Math.PI); ctx.stroke();
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set('basketball_single', tex);
  return tex;
}

// 标准网球场纹理（256x512 纵向：外红褐围边 + 内草绿场地 + 白线发球区）
export function getTennisTexture() {
  if (textureCache.has('tennis_court')) return textureCache.get('tennis_court');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#a45344';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#3b7b5e';
  ctx.fillRect(28, 36, 200, 440);
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 36, 200, 440);
  ctx.strokeRect(50, 36, 156, 440);
  ctx.strokeRect(50, 146, 156, 220);
  ctx.beginPath(); ctx.moveTo(128, 146); ctx.lineTo(128, 366); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(24, 256); ctx.lineTo(232, 256); ctx.stroke();
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set('tennis_court', tex);
  return tex;
}

// 现代玻璃幕墙网格纹理（带暗色金属竖横杆件、天空反光斜带与室深明暗，供荷花池主楼/昭文馆/江阳北新教学楼复用）
export function getCurtainWallTexture(tintHex = '#46848c') {
  const key = `curtain_wall:${tintHex}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, tintHex);
  grad.addColorStop(0.5, '#2b535e');
  grad.addColorStop(1, tintHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const cols = 4;
  const rows = 4;
  const cw = 256 / cols;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = c * cw;
      const y = r * rh;
      ctx.fillStyle = 'rgba(14, 24, 32, 0.48)';
      ctx.fillRect(x + 2, y + 2, cw - 4, rh * 0.28);
      const g2 = ctx.createLinearGradient(x, y + rh * 0.28, x + cw, y + rh);
      g2.addColorStop(0, ((r + c) % 2 === 0) ? 'rgba(185, 230, 245, 0.24)' : 'rgba(140, 200, 222, 0.14)');
      g2.addColorStop(0.55, 'rgba(30, 62, 74, 0.10)');
      g2.addColorStop(1, 'rgba(10, 22, 30, 0.34)');
      ctx.fillStyle = g2;
      ctx.fillRect(x + 2, y + rh * 0.28, cw - 4, rh * 0.70);
    }
  }

  ctx.strokeStyle = 'rgba(22, 30, 38, 0.85)';
  ctx.lineWidth = 4;
  for (let x = 0; x <= 256; x += cw) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
  }
  for (let y = 0; y <= 256; y += rh) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(220, 238, 248, 0.22)';
  ctx.lineWidth = 1.5;
  for (let x = 2; x < 256; x += cw) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
  }

  const tex = configureTexture(canvas, { repeatX: 2, repeatY: 3, srgb: true });
  textureCache.set(key, tex);
  return tex;
}

// 敬文图书馆屋顶采光中庭玻璃格栅纹理（对照官方 2.5D 地图屋顶标志性超大采光玻璃顶）
export function getSkylightGridTexture() {
  if (textureCache.has('skylight')) return textureCache.get('skylight');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#8cc4d8');
  grad.addColorStop(0.5, '#6aa9c2');
  grad.addColorStop(1, '#9cd0e0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#eef4f6';
  ctx.lineWidth = 5;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set('skylight', tex);
  return tex;
}

// 宿舍阳台银灰金属横杆护栏透明贴图（合批 InstancedMesh 渲染 6 校区宿舍阳台栏杆）
export function getBalconyRailingTexture() {
  if (textureCache.has('balcony_rail')) return textureCache.get('balcony_rail');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);

  // 底部 24% 实心混凝土反坎防渗踢脚线
  ctx.fillStyle = '#dfe3e6';
  ctx.fillRect(0, 96, 256, 32);
  ctx.fillStyle = '#c4cbd1';
  ctx.fillRect(0, 94, 256, 4);

  // 顶部不锈钢扶手横杆与中段 3 道细金属横杆
  ctx.fillStyle = '#eef2f5';
  ctx.fillRect(0, 4, 256, 10);
  ctx.fillStyle = '#b9c3cc';
  ctx.fillRect(0, 14, 256, 3);
  for (const ry of [36, 58, 78]) {
    ctx.fillStyle = '#d3dbe2';
    ctx.fillRect(0, ry, 256, 5);
  }
  // 细密竖向立杆（每 32px 一根，兼顾通透与结构感）
  for (let rx = 6; rx < 256; rx += 32) {
    ctx.fillStyle = '#cfd7de';
    ctx.fillRect(rx, 8, 5, 88);
  }
  // 半透明防风安全玻璃衬底
  ctx.fillStyle = 'rgba(182, 206, 222, 0.24)';
  ctx.fillRect(0, 16, 256, 78);

  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set('balcony_rail', tex);
  return tex;
}

// 宿舍内凹阳台玻璃推拉门与挑檐阴影贴图（消除纯黑死块，呈现真实蓝灰玻璃反光与室内柔光层次）
export function getBalconyDoorTexture() {
  if (textureCache.has('balcony_door')) return textureCache.get('balcony_door');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // 内凹米灰壁龛墙面底色（左右与顶部混凝土内壁）
  ctx.fillStyle = '#c4c1b8';
  ctx.fillRect(0, 0, 256, 256);

  // 顶部阳台板投射自然阴影渐变
  const topGrad = ctx.createLinearGradient(0, 0, 0, 56);
  topGrad.addColorStop(0, 'rgba(32, 38, 46, 0.52)');
  topGrad.addColorStop(1, 'rgba(32, 38, 46, 0.0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, 256, 56);

  // 三扇铝框玻璃推拉门主体（天空蓝灰反光渐变，明亮通透）
  const glassGrad = ctx.createLinearGradient(0, 22, 0, 244);
  glassGrad.addColorStop(0, '#5a788d');
  glassGrad.addColorStop(0.45, '#466175');
  glassGrad.addColorStop(1, '#34495a');
  ctx.fillStyle = glassGrad;
  ctx.fillRect(20, 22, 216, 222);

  // 柔和浅色纱帘与斜向天光高光带
  ctx.fillStyle = 'rgba(232, 226, 214, 0.18)';
  ctx.fillRect(26, 28, 38, 206);
  ctx.fillRect(192, 28, 38, 206);
  ctx.fillStyle = 'rgba(210, 232, 248, 0.16)';
  ctx.beginPath();
  ctx.moveTo(45, 22);
  ctx.lineTo(130, 22);
  ctx.lineTo(80, 244);
  ctx.lineTo(20, 244);
  ctx.closePath();
  ctx.fill();

  // 银白铝合金门框、两道竖向推拉框与一道横向亮窗棂
  ctx.strokeStyle = '#d4dbe1';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 22, 216, 222);
  ctx.fillStyle = '#cfd7de';
  ctx.fillRect(90, 22, 5, 222);
  ctx.fillRect(162, 22, 5, 222);
  ctx.fillRect(20, 74, 216, 5);

  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set('balcony_door', tex);
  return tex;
}

// 宿舍阳台推拉门“万家灯火”夜景自发光蒙版贴图（仅门窗玻璃内发光，窗框与墙沿保持暗影）
export function getBalconyDoorEmissiveTexture(tone = 'warm') {
  const key = `balcony_door_emissive:${tone}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 256);

  // 门窗内部温暖书桌灯（warm）或日光灯管（cool）柔和垂直渐变光晕
  const g = ctx.createLinearGradient(0, 24, 0, 242);
  if (tone === 'cool') {
    g.addColorStop(0, '#eef7ff');
    g.addColorStop(0.55, '#c6dff2');
    g.addColorStop(1, '#7a9ab2');
  } else {
    g.addColorStop(0, '#ffe6a8');
    g.addColorStop(0.55, '#f2bb62');
    g.addColorStop(1, '#9a682e');
  }
  ctx.fillStyle = g;
  ctx.fillRect(24, 26, 208, 214);

  // 两侧柔和窗帘微暗遮光，增强真实寝室层次
  ctx.fillStyle = 'rgba(20, 14, 8, 0.36)';
  ctx.fillRect(24, 26, 30, 214);
  ctx.fillRect(202, 26, 30, 214);

  // 深色门框立梃剪影（不自发光）
  ctx.fillStyle = '#000000';
  ctx.fillRect(89, 24, 7, 218);
  ctx.fillRect(161, 24, 7, 218);
  ctx.fillRect(22, 73, 212, 7);

  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 室外篮球/网球场墨绿色半透明铁丝网围栏贴图（支持水平平铺）
export function getChainLinkFenceTexture() {
  if (textureCache.has('court_fence')) return textureCache.get('court_fence');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // 极淡墨绿底纱增强远距存在感
  ctx.fillStyle = 'rgba(26, 78, 56, 0.14)';
  ctx.fillRect(0, 8, 256, 240);

  // 细密菱形防锈绿铁丝网纹
  ctx.strokeStyle = 'rgba(34, 102, 72, 0.62)';
  ctx.lineWidth = 2;
  const step = 16;
  for (let i = -256; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 8);
    ctx.lineTo(i + 240, 248);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 248);
    ctx.lineTo(i + 240, 8);
    ctx.stroke();
  }

  // 上/中/下三道深绿钢管横梁
  ctx.fillStyle = '#1f5e42';
  ctx.fillRect(0, 0, 256, 10);
  ctx.fillRect(0, 124, 256, 7);
  ctx.fillRect(0, 246, 256, 10);

  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set('court_fence', tex);
  return tex;
}

// 扬州大学校园公告栏/玻璃宣传橱窗贴图（红底金字楣头 + 三栏校园海报与导览图）
export function getBulletinBoardTexture(campusName = '扬州大学') {
  const key = `bulletin:${campusName}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // 象牙白展板底色
  ctx.fillStyle = '#f3f1eb';
  ctx.fillRect(0, 0, 512, 256);

  // 顶部扬大枣红标题眉栏
  ctx.fillStyle = '#8b2626';
  ctx.fillRect(0, 0, 512, 46);
  ctx.fillStyle = '#f5dc9d';
  ctx.font = 'bold 24px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`扬州大学 · ${campusName}校园公告栏`, 256, 24, 480);

  // 三栏整齐海报卡片（学术讲座 / 社团文化 / 图书馆服务）
  const cards = [
    { x: 18, w: 148, head: '#245c8f', title: '学术讲坛', accent: '#d8e6f2' },
    { x: 182, w: 148, head: '#9c342e', title: '校园文化节', accent: '#f5e1dc' },
    { x: 346, w: 148, head: '#2d7252', title: '阅读与生活', accent: '#dceee5' },
  ];
  for (const c of cards) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(c.x, 60, c.w, 178);
    ctx.strokeStyle = '#d4d0c6';
    ctx.lineWidth = 2;
    ctx.strokeRect(c.x, 60, c.w, 178);
    ctx.fillStyle = c.head;
    ctx.fillRect(c.x, 60, c.w, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
    ctx.fillText(c.title, c.x + c.w * 0.5, 78, c.w - 12);
    // 配图色块与模拟正文排版线条
    ctx.fillStyle = c.accent;
    ctx.fillRect(c.x + 12, 106, c.w - 24, 48);
    ctx.fillStyle = '#9aa0a6';
    for (let li = 0; li < 4; li += 1) {
      ctx.fillRect(c.x + 12, 166 + li * 15, (c.w - 24) * (li === 3 ? 0.65 : 1.0), 6);
    }
  }

  // 玻璃橱窗微弱斜向反光高光
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(40, 0);
  ctx.lineTo(140, 0);
  ctx.lineTo(70, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 校园多向实景导视指路牌牌面贴图（支持真实地标文字与左右箭头）
export function getWayfindingPanelTexture(lines = ['← 图书馆', '教学楼 →', '食堂 →']) {
  const key = `wayfind:${lines.join('|')}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // 沉稳扬大校园深墨绿导视牌底色 + 金色眉条
  ctx.fillStyle = '#1b5340';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#8b2626';
  ctx.fillRect(0, 0, 512, 42);
  ctx.strokeStyle = '#d9be78';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 248);

  ctx.fillStyle = '#f8e5b0';
  ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('扬 州 大 学  校 园 导 视', 256, 22, 460);

  const count = Math.min(3, Math.max(1, lines.length));
  const rowH = (256 - 52) / count;
  ctx.font = 'bold 34px "Microsoft YaHei", "SimHei", sans-serif';
  for (let i = 0; i < count; i += 1) {
    const cy = 48 + rowH * (i + 0.5);
    if (i > 0) {
      ctx.fillStyle = 'rgba(232, 224, 198, 0.25)';
      ctx.fillRect(22, 48 + rowH * i, 468, 2);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(lines[i], 256, cy, 460);
  }

  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 实景校准牌匾/建筑题字纹理：
// - granite_gold：南门浅灰花岗岩底嵌金色“扬州大学”大字（对照 01/02号图）
// - black_gold：东门黑底金字江南传统门匾（对照 03号图）
// - library_sign：敬文图书馆白石门额红金色“敬文图书馆”题字（对照 05/06号图）
export function getSignTexture(text = '扬州大学', style = 'granite_gold') {
  const key = `sign:${text}:${style}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  const isVert = style === 'vertical_gold' || style === 'vertical_black_gold' || style === 'transparent_gold_vert' || style === 'transparent_dark_vert';
  const isSquare = style === 'yzu_emblem';
  canvas.width = isSquare ? 256 : isVert ? 128 : 512;
  canvas.height = isSquare ? 256 : isVert ? 384 : 128;
  const ctx = canvas.getContext('2d');

  if (style === 'granite_gold') {
    // 透明底金字，直接贴合南门浅灰花岗岩微弧横梁或幕墙玻璃
    ctx.clearRect(0, 0, 512, 128);
    ctx.font = 'bold 74px "KaiTi", "STKaiti", "FangSong", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(42, 34, 20, 0.45)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#d9a536';
    ctx.fillText(text, 256, 66, 460);
  } else if (style === 'transparent_red') {
    ctx.clearRect(0, 0, 512, 128);
    ctx.font = 'bold 72px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(40, 10, 10, 0.35)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#c4322b';
    ctx.fillText(text, 256, 66, 468);
  } else if (style === 'transparent_gold_vert' || style === 'transparent_dark_vert') {
    const chars = [...String(text || '扬州大学').replace(/\s+/g, '')];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = 'bold 64px "KaiTi", "STKaiti", "FangSong", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = style === 'transparent_gold_vert' ? 'rgba(38, 22, 4, 0.72)' : 'rgba(255,255,255,0.22)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = style === 'transparent_gold_vert' ? '#d49a1a' : '#2e353b';
    const step = (canvas.height - 28) / Math.max(1, chars.length);
    chars.forEach((ch, idx) => {
      const cy = 14 + step * (idx + 0.5);
      if (style === 'transparent_gold_vert') {
        ctx.strokeStyle = 'rgba(78, 48, 8, 0.78)';
        ctx.lineWidth = 4;
        ctx.strokeText(ch, canvas.width / 2, cy);
      }
      ctx.fillText(ch, canvas.width / 2, cy);
    });
  } else if (style === 'dorm_blue_plaque') {
    // 扬州大学各校区实景蓝底白字宿舍楼栋牌（对照 078/026/012 等宿舍实景照）
    ctx.fillStyle = '#184b8c';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#edf3fa';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 58px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(8, 22, 48, 0.45)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 2;
    ctx.fillText(text, 256, 65, 456);
  } else if (style === 'teaching_plaque') {
    // 扬大各校区教学/学院楼沉稳枣红底金字入口门牌（与宿舍蓝底牌自然区分，人视漫步一眼辨楼）
    ctx.fillStyle = '#6c2422';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#e6c478';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#f8e6b4';
    ctx.font = 'bold 56px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(24, 6, 4, 0.55)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 2;
    ctx.fillText(text, 256, 65, 456);
  } else if (style === 'canteen_green_banner') {
    // 荷花池 016中心食堂东立面米白底绿字横幅牌（严格对照 016中心食堂_02.jpg）
    ctx.fillStyle = '#eef1ea';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#2d7a53';
    ctx.fillRect(0, 108, 512, 20);
    ctx.strokeStyle = 'rgba(45, 122, 83, 0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 124);
    ctx.fillStyle = '#2d7a53';
    ctx.font = 'bold 52px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 58, 470);
  } else if (style === 'gold_brown_plaque') {
    ctx.fillStyle = '#472a22';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#d9ae54';
    ctx.lineWidth = 6;
    ctx.strokeRect(7, 7, 498, 114);
    ctx.font = 'bold 66px "KaiTi", "STKaiti", serif';
    ctx.shadowColor = 'rgba(18, 8, 4, 0.5)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#ecc662';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66, 464);
  } else if (style === 'yzu_emblem') {
    // 荷花池 004行政楼标志性酒红正方+45°菱形立体校徽框（透明底）
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = '#992c2a';
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, 220, 220);
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(Math.PI / 4);
    ctx.lineWidth = 11;
    ctx.strokeRect(-78, -78, 156, 156);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(128, 128, 52, 0, Math.PI * 2);
    ctx.fillStyle = '#8b2422';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#e6bd56';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(128, 128, 36, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.font = 'bold 34px "KaiTi", "STKaiti", serif';
    ctx.fillStyle = '#f2d06b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('扬大', 128, 130);
  } else if (style === 'black_gold') {
    ctx.fillStyle = '#23272b';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#d6b05c';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.font = 'bold 64px "KaiTi", "STKaiti", serif';
    ctx.fillStyle = '#e8c46a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66, 460);
  } else if (style === 'library_sign') {
    ctx.fillStyle = '#eef0f2';
    ctx.fillRect(0, 0, 512, 128);
    ctx.font = 'bold 62px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
    ctx.fillStyle = '#b86828';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66, 460);
  } else if (style === 'sign_wall_maroon' || style === 'sign_wall_black') {
    const isBlack = style === 'sign_wall_black';
    ctx.fillStyle = isBlack ? '#1d2025' : '#5c332e';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = isBlack ? 'rgba(210, 214, 220, 0.34)' : 'rgba(218, 175, 86, 0.36)';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, 492, 108);
    ctx.font = 'bold 64px "KaiTi", "STKaiti", "FangSong", serif';
    ctx.shadowColor = 'rgba(22, 10, 8, 0.55)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#e5b84b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const [mainTxt, subTxt] = String(text).split('|');
    ctx.fillText(mainTxt || '扬州大学', 256, subTxt ? 48 : 66, 460);
    if (subTxt) {
      ctx.shadowBlur = 0;
      ctx.font = '600 20px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#e8cf8a';
      ctx.fillText(subTxt, 256, 95, 456);
    }
  } else if (style === 'vertical_black_gold') {
    const chars = [...String(text || '饮水思源')];
    ctx.fillStyle = '#1e2124';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#d4af58';
    ctx.lineWidth = 5;
    ctx.strokeRect(7, 7, canvas.width - 14, canvas.height - 14);
    ctx.font = 'bold 46px "KaiTi", "STKaiti", serif';
    ctx.fillStyle = '#e8c468';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const step = (canvas.height - 40) / Math.max(1, chars.length);
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, canvas.width / 2, 20 + step * (idx + 0.5));
    });
  } else if (style === 'vertical_gold') {
    const chars = [...String(text || '扬州大学')];
    ctx.fillStyle = '#b48a3e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#6d4b18';
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);
    ctx.font = 'bold 58px "KaiTi", "STKaiti", serif';
    ctx.fillStyle = '#6e281d';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const step = (canvas.height - 44) / Math.max(1, chars.length);
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, canvas.width / 2, 22 + step * (idx + 0.5));
    });
  } else {
    ctx.fillStyle = '#314954';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#e0c482';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.font = 'bold 58px "KaiTi", "Microsoft YaHei", serif';
    ctx.fillStyle = '#f2dca0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66, 460);
  }

  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 雕像基座抛光花岗岩 / 自然景石肌理（red=红褐花岗岩，black=黑金石，gray=浅灰麻石，beige=黄石巨岩）
export function getGraniteTexture(tone = 'red') {
  const key = `granite:${tone}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const palettes = {
    red: { base: '#7d4438', dark: '#542820', light: '#a36252', vein: 'rgba(218, 178, 162, 0.08)' },
    black: { base: '#212428', dark: '#131518', light: '#3b4048', vein: 'rgba(220, 224, 232, 0.08)' },
    gray: { base: '#b9b6ae', dark: '#8d8980', light: '#dad7cf', vein: 'rgba(255, 255, 255, 0.14)' },
    taupe: { base: '#7c7166', dark: '#5c5249', light: '#998d81', vein: 'rgba(224, 212, 198, 0.10)' },
    beige: { base: '#bfa378', dark: '#8e734c', light: '#dcc49b', vein: 'rgba(92, 66, 36, 0.14)' },
  };
  const pal = palettes[tone] || palettes.red;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i += 1) {
    const x = (i * 73 + (i % 19) * 11) % 256;
    const y = (i * 137 + (i % 13) * 17) % 256;
    const sz = i % 7 === 0 ? 3 : 2;
    ctx.fillStyle = i % 3 === 0 ? pal.dark : i % 3 === 1 ? pal.light : pal.vein;
    ctx.fillRect(x, y, sz, sz);
  }
  if (tone === 'beige') {
    ctx.strokeStyle = 'rgba(78, 58, 34, 0.18)';
    ctx.lineWidth = 2;
    for (let y = 24; y < 256; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(85, y - 10, 170, y + 12, 256, y - 4);
      ctx.stroke();
    }
  }

  const tex = configureTexture(canvas, { repeatX: 2, repeatY: 2, srgb: true });
  textureCache.set(key, tex);
  return tex;
}

// 暖米黄方砖铺地纹理（对照《孔子铜像》底座前庭铺装）
export function getStoneTilePadTexture() {
  if (textureCache.has('granite_tile_pad')) return textureCache.get('granite_tile_pad');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d3c2ab';
  ctx.fillRect(0, 0, 256, 256);

  const cell = 32;
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const shade = ((r * 7 + c * 13) % 5) - 2;
      ctx.fillStyle = `rgb(${212 + shade * 4}, ${195 + shade * 4}, ${172 + shade * 3})`;
      ctx.fillRect(c * cell + 1, r * cell + 1, cell - 2, cell - 2);
    }
  }
  ctx.strokeStyle = 'rgba(130, 114, 96, 0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += cell) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set('granite_tile_pad', tex);
  return tex;
}

// 雕塑专用户外环境反射贴图（暖阳主高光 + 天空柔光 + 暖石地反光，避免暗铜死黑塑料感）
export function getBronzeEnvMap() {
  if (textureCache.has('bronze_env_v2')) return textureCache.get('bronze_env_v2');
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#7aa4d4');
  grad.addColorStop(0.28, '#bcd8ee');
  grad.addColorStop(0.47, '#fbf5e8');
  grad.addColorStop(0.52, '#e6dac4');
  grad.addColorStop(0.66, '#8c8a6c');
  grad.addColorStop(0.84, '#5a5846');
  grad.addColorStop(1.0, '#3b3a30');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  const sunGlow = ctx.createRadialGradient(132, 72, 6, 132, 72, 110);
  sunGlow.addColorStop(0.0, 'rgba(255, 248, 224, 1.0)');
  sunGlow.addColorStop(0.28, 'rgba(255, 232, 186, 0.78)');
  sunGlow.addColorStop(0.65, 'rgba(255, 218, 162, 0.24)');
  sunGlow.addColorStop(1.0, 'rgba(255, 218, 162, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, 512, 256);

  const rimGlow = ctx.createRadialGradient(388, 96, 8, 388, 96, 102);
  rimGlow.addColorStop(0.0, 'rgba(232, 244, 255, 0.68)');
  rimGlow.addColorStop(0.58, 'rgba(196, 222, 244, 0.22)');
  rimGlow.addColorStop(1.0, 'rgba(196, 222, 244, 0)');
  ctx.fillStyle = rimGlow;
  ctx.fillRect(0, 0, 512, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  textureCache.set('bronze_env_v2', tex);
  return tex;
}

// 铸铜微颗粒与泥塑刀痕法线凹凸贴图
export function getBronzeBumpMap() {
  if (textureCache.has('bronze_bump_v1')) return textureCache.get('bronze_bump_v1');
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 650; i += 1) {
    const x = (i * 97 + (i % 29) * 13) % 512;
    const y = (i * 151 + (i % 23) * 19) % 512;
    const r = 4 + (i % 14);
    const bright = i % 2 === 0;
    const rg = ctx.createRadialGradient(x, y, 0.5, x, y, r);
    rg.addColorStop(0, bright ? 'rgba(220,220,220,0.12)' : 'rgba(40,40,40,0.12)');
    rg.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 4200; i += 1) {
    const x = (i * 173 + (i % 41) * 7) % 512;
    const y = (i * 227 + (i % 37) * 11) % 512;
    const v = 112 + ((i * 31) % 33);
    ctx.fillStyle = `rgba(${v},${v},${v},0.32)`;
    ctx.fillRect(x, y, 1 + (i % 2), 2 + (i % 3));
  }

  const tex = configureTexture(canvas, { repeatX: 3, repeatY: 3, srgb: false });
  textureCache.set('bronze_bump_v1', tex);
  return tex;
}

// 铸铜氧化包浆粗糙度贴图（凸面微润、包浆略哑）
export function getBronzeRoughnessMap() {
  if (textureCache.has('bronze_rough_v1')) return textureCache.get('bronze_rough_v1');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 120; i += 1) {
    const x = (i * 67 + (i % 17) * 9) % 256;
    const y = (i * 113 + (i % 13) * 15) % 256;
    const r = 10 + (i % 26);
    const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
    rg.addColorStop(0, i % 3 === 0 ? 'rgba(248,248,248,0.28)' : 'rgba(145,145,145,0.26)');
    rg.addColorStop(1, 'rgba(200,200,200,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const tex = configureTexture(canvas, { repeatX: 2, repeatY: 2, srgb: false });
  textureCache.set('bronze_rough_v1', tex);
  return tex;
}

// 做旧青铜纹理（温润古铜色阶 + 细微铜绿包浆，ACES 色彩映射下明暗层次丰富不发死黑）
export function getBronzeTexture(tone = 'dark') {
  const key = `bronze_v4:${tone}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const palettes = {
    dark: { top: '#7a6550', mid: '#594838', bot: '#3b2f24', patina: 'rgba(92, 134, 114, 0.14)', glint: 'rgba(244, 214, 174, 0.11)' },
    charcoal: { top: '#685b4e', mid: '#4b4138', bot: '#312a24', patina: 'rgba(104, 128, 116, 0.11)', glint: 'rgba(234, 212, 182, 0.10)' },
    gunmetal: { top: '#746c62', mid: '#524d46', bot: '#35322d', patina: 'rgba(154, 168, 158, 0.18)', glint: 'rgba(238, 226, 206, 0.12)' },
    slate: { top: '#7c705e', mid: '#5a5144', bot: '#3a342c', patina: 'rgba(108, 142, 126, 0.14)', glint: 'rgba(242, 222, 186, 0.12)' },
    warm: { top: '#947454', mid: '#72563c', bot: '#4c3826', patina: 'rgba(102, 140, 116, 0.12)', glint: 'rgba(255, 224, 178, 0.12)' },
    warm_dark: { top: '#7a5f46', mid: '#5c4532', bot: '#3d2d20', patina: 'rgba(96, 126, 108, 0.11)', glint: 'rgba(244, 214, 172, 0.10)' },
    olive: { top: '#83806a', mid: '#636250', bot: '#414135', patina: 'rgba(96, 146, 122, 0.16)', glint: 'rgba(234, 224, 192, 0.11)' },
    weathered: { top: '#9e927f', mid: '#807564', bot: '#5c5346', patina: 'rgba(84, 154, 134, 0.20)', glint: 'rgba(244, 232, 208, 0.12)' },
  };
  const pal = palettes[tone] || palettes.dark;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, pal.top);
  grad.addColorStop(0.52, pal.mid);
  grad.addColorStop(1, pal.bot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 56; i += 1) {
    const cx = (i * 83 + (i % 11) * 17) % 512;
    const cy = (i * 139 + (i % 13) * 19) % 512;
    const rad = 28 + (i % 48);
    const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    rg.addColorStop(0, i % 2 === 0 ? pal.patina : pal.glint);
    rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 512, 512);
  }

  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  textureCache.set(key, tex);
  return tex;
}

// 荷花池四足方鼎外壁饕餮回纹浮雕纹理
export function getBronzeReliefTexture() {
  if (textureCache.has('bronze_relief')) return textureCache.get('bronze_relief');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#363329';
  ctx.fillRect(0, 0, 256, 192);

  // 回纹外框
  ctx.strokeStyle = '#6c624b';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 236, 172);
  ctx.strokeStyle = 'rgba(130, 118, 86, 0.55)';
  ctx.lineWidth = 2;
  for (let x = 18; x < 238; x += 22) {
    ctx.strokeRect(x, 18, 16, 16);
    ctx.strokeRect(x, 158, 16, 16);
  }
  // 简化对称饕餮兽面纹线刻
  ctx.strokeStyle = '#7e7153';
  ctx.lineWidth = 3;
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.translate(128, 96);
    ctx.scale(dir, 1);
    ctx.beginPath();
    ctx.arc(28, -8, 13, 0, Math.PI * 2);
    ctx.moveTo(10, -28);
    ctx.bezierCurveTo(44, -46, 86, -34, 92, -6);
    ctx.bezierCurveTo(96, 16, 68, 34, 34, 24);
    ctx.moveTo(14, 14);
    ctx.bezierCurveTo(36, 38, 76, 46, 88, 22);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#6f644a';
  ctx.fillRect(123, 24, 10, 144);

  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set('bronze_relief', tex);
  return tex;
}

// 雕像底座铭文 / 校训石刻字 / 半塘石碑纹理
export function getStatuePlaqueTexture({
  title = '',
  subtitle = '',
  bioLines = [],
  vertical = false,
  style = 'granite_red',
} = {}) {
  const key = `stplaque:${style}:${vertical}:${title}:${subtitle}:${bioLines.join('|')}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const canvas = document.createElement('canvas');
  if (style === 'bronze_sub') {
    canvas.width = 512;
    canvas.height = 128;
  } else {
    canvas.width = vertical ? 256 : 512;
    canvas.height = vertical ? 512 : 384;
  }
  const ctx = canvas.getContext('2d');

  if (style === 'granite_black' || style === 'granite_black_back') {
    ctx.fillStyle = '#1d2024';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 600; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.18)';
      ctx.fillRect((i * 47) % canvas.width, (i * 83) % canvas.height, 2, 2);
    }
  } else if (style === 'stele_gray') {
    ctx.fillStyle = '#8b8a84';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 500; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(40,40,36,0.12)';
      ctx.fillRect((i * 53) % canvas.width, (i * 71) % canvas.height, 3, 2);
    }
  } else if (style === 'motto_stone') {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  } else if (style === 'bronze_sub') {
    ctx.fillStyle = '#383028';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } else {
    // 抛光红褐花岗岩
    ctx.fillStyle = '#7b4236';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 700; i += 1) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(48, 22, 18, 0.22)' : 'rgba(196, 130, 112, 0.14)';
      ctx.fillRect((i * 59) % canvas.width, (i * 97) % canvas.height, 3, 2);
    }
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (style === 'bronze_sub') {
    // 孔子铜像脚下连体铜座正面：萬世師表
    ctx.font = 'bold 62px "KaiTi", "STKaiti", "FangSong", serif';
    ctx.fillStyle = '#e7c162';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 3;
    ctx.fillText(title || '萬 世 師 表', canvas.width / 2, canvas.height * 0.54, 460);
  } else if (style === 'motto_stone') {
    // 校训石横刻金字：立 自 苦 堅（右起传统横排）
    ctx.font = 'bold 92px "KaiTi", "STKaiti", "FangSong", serif';
    ctx.shadowColor = 'rgba(54, 38, 12, 0.55)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#f3cf6b';
    ctx.fillText(title || '立 自 苦 堅', canvas.width / 2, canvas.height * 0.5, 450);
  } else if (style === 'stele_gray') {
    // 半塘竖刻红字石碑
    const chars = [...(title || '半塘')];
    ctx.font = 'bold 104px "KaiTi", "STKaiti", "FangSong", serif';
    ctx.fillStyle = '#c8342b';
    ctx.shadowColor = 'rgba(30, 10, 8, 0.4)';
    ctx.shadowBlur = 4;
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, canvas.width / 2, 170 + idx * 135);
    });
  } else if (style === 'granite_black_back') {
    // 孔子铜像背面碑文：《孔圣颂》汤恩佳撰
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 2;
    ctx.fillStyle = '#e7c162';
    ctx.font = 'bold 34px "KaiTi", "STKaiti", serif';
    ctx.fillText(title || '孔聖頌', canvas.width / 2, 46);
    ctx.font = '20px "FangSong", "KaiTi", serif';
    ctx.fillStyle = '#dec075';
    bioLines.slice(0, 8).forEach((ln, idx) => {
      ctx.fillText(ln, canvas.width / 2, 92 + idx * 32, 450);
    });
  } else if (vertical && style === 'granite_black') {
    // 孔子铜像黑色碑面竖刻：正中孔子聖像、右列揚州大學惠存、左两列汤恩佳敬赠题款
    ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
    ctx.shadowBlur = 3;
    ctx.fillStyle = '#f3cf6b';
    ctx.font = 'bold 54px "KaiTi", "STKaiti", serif';
    [...(title || '孔子聖像')].forEach((ch, idx) => {
      ctx.fillText(ch, canvas.width * 0.52, 104 + idx * 80);
    });
    if (subtitle) {
      ctx.font = 'bold 24px "KaiTi", "STKaiti", serif';
      [...subtitle].forEach((ch, idx) => {
        ctx.fillText(ch, canvas.width * 0.80, 114 + idx * 36);
      });
    }
    if (bioLines.length) {
      ctx.font = '16px "KaiTi", "STKaiti", serif';
      ctx.fillStyle = '#e6c36c';
      bioLines.forEach((line, colIdx) => {
        const cx = canvas.width * (0.26 - colIdx * 0.11);
        [...line].forEach((ch, rIdx) => {
          ctx.fillText(ch, cx, 108 + rIdx * 24);
        });
      });
    }
  } else {
    // 常规花岗岩基座正前方金字铭文
    ctx.shadowColor = 'rgba(20, 10, 6, 0.55)';
    ctx.shadowBlur = 3;
    ctx.fillStyle = '#f3cf6b';
    const hasBio = bioLines.length > 0;
    const titleY = hasBio ? 74 : subtitle ? 132 : 192;
    ctx.font = 'bold 50px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
    ctx.fillText(title, canvas.width / 2, titleY, 440);
    if (subtitle) {
      ctx.font = '600 28px "KaiTi", "STKaiti", serif';
      ctx.fillText(subtitle, canvas.width / 2, titleY + 52, 420);
    }
    if (hasBio) {
      ctx.shadowBlur = 0;
      ctx.font = '20px "FangSong", "KaiTi", serif';
      ctx.fillStyle = '#ecd384';
      const startY = subtitle ? 182 : 142;
      bioLines.slice(0, 6).forEach((ln, idx) => {
        ctx.fillText(ln, canvas.width / 2, startY + idx * 30, 440);
      });
    }
  }

  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 瓦面屋顶共享凹凸 + 粗糙度贴图（瓦垄起伏与檐口瓦片叠压微立体感）
export function getRoofPBRMaps() {
  if (textureCache.has('roofPbr')) return textureCache.get('roofPbr');
  const S = 256;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = S;
  bCanvas.height = S;
  const bctx = bCanvas.getContext('2d');

  const rCanvas = document.createElement('canvas');
  rCanvas.width = S;
  rCanvas.height = S;
  const rctx = rCanvas.getContext('2d');

  bctx.fillStyle = 'rgb(120,120,120)';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = 'rgb(198,198,198)';
  rctx.fillRect(0, 0, S, S);

  for (let x = 0; x < S; x += 16) {
    const g = bctx.createLinearGradient(x, 0, x + 16, 0);
    g.addColorStop(0, 'rgb(64,64,64)');
    g.addColorStop(0.45, 'rgb(228,228,228)');
    g.addColorStop(1, 'rgb(70,70,70)');
    bctx.fillStyle = g;
    bctx.fillRect(x, 0, 16, S);

    const rg = rctx.createLinearGradient(x, 0, x + 16, 0);
    rg.addColorStop(0, 'rgb(232,232,232)');
    rg.addColorStop(0.45, 'rgb(156,156,156)');
    rg.addColorStop(1, 'rgb(236,236,236)');
    rctx.fillStyle = rg;
    rctx.fillRect(x, 0, 16, S);
  }
  for (let y = 0; y < S; y += 32) {
    bctx.fillStyle = 'rgb(52,52,52)';
    bctx.fillRect(0, y, S, 4);
    bctx.fillStyle = 'rgb(218,218,218)';
    bctx.fillRect(0, y + 4, S, 3);
  }

  const bumpMap = configureTexture(bCanvas, { repeatX: 4, repeatY: 4, srgb: false });
  const roughnessMap = configureTexture(rCanvas, { repeatX: 4, repeatY: 4, srgb: false });
  const res = { bumpMap, roughnessMap };
  textureCache.set('roofPbr', res);
  return res;
}

// 平屋顶防水卷材接缝与砂砾微凹凸贴图
export function getFlatRoofBumpMap() {
  if (textureCache.has('flatRoofBump')) return textureCache.get('flatRoofBump');
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(138,138,138)';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 1400; i += 1) {
    const x = (i * 73 + (i % 11) * 19) % S;
    const y = (i * 41 + (i % 7) * 13) % S;
    const v = 116 + (i % 5) * 12;
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 3, 3);
  }
  ctx.strokeStyle = 'rgb(84,84,84)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= S; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(S, i); ctx.stroke();
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: false });
  textureCache.set('flatRoofBump', tex);
  return tex;
}

// 石材广场地砖凹凸与粗糙度贴图（砖缝哑光凹陷 + 石板微抛光感）
export function getPlazaPBRMaps() {
  if (textureCache.has('plazaPbr')) return textureCache.get('plazaPbr');
  const S = 256;
  const step = 64;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = S;
  bCanvas.height = S;
  const bctx = bCanvas.getContext('2d');

  const rCanvas = document.createElement('canvas');
  rCanvas.width = S;
  rCanvas.height = S;
  const rctx = rCanvas.getContext('2d');

  bctx.fillStyle = 'rgb(168,168,168)';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = 'rgb(198,198,198)';
  rctx.fillRect(0, 0, S, S);

  for (let gy = 0; gy < 4; gy += 1) {
    for (let gx = 0; gx < 4; gx += 1) {
      const rv = 182 + ((gx * 7 + gy * 13) % 5) * 9;
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(gx * step + 3, gy * step + 3, step - 6, step - 6);
    }
  }
  for (let i = 0; i < 1200; i += 1) {
    const x = (i * 59) % S;
    const y = (i * 37) % S;
    const bv = i % 2 === 0 ? 182 : 146;
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }
  bctx.strokeStyle = 'rgb(64,64,64)';
  bctx.lineWidth = 4;
  rctx.strokeStyle = 'rgb(245,245,245)';
  rctx.lineWidth = 4;
  for (let i = 0; i <= S; i += step) {
    bctx.beginPath(); bctx.moveTo(i, 0); bctx.lineTo(i, S); bctx.stroke();
    bctx.beginPath(); bctx.moveTo(0, i); bctx.lineTo(S, i); bctx.stroke();
    rctx.beginPath(); rctx.moveTo(i, 0); rctx.lineTo(i, S); rctx.stroke();
    rctx.beginPath(); rctx.moveTo(0, i); rctx.lineTo(S, i); rctx.stroke();
  }
  const bumpMap = configureTexture(bCanvas, { repeatX: 1, repeatY: 1, srgb: false });
  const roughnessMap = configureTexture(rCanvas, { repeatX: 1, repeatY: 1, srgb: false });
  const res = { bumpMap, roughnessMap };
  textureCache.set('plazaPbr', res);
  return res;
}

// 花岗岩/石砌墙面凹凸贴图
export function getStoneBumpMap() {
  if (textureCache.has('stoneBump')) return textureCache.get('stoneBump');
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(160,160,160)';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 1500; i += 1) {
    const x = (i * 53 + (i % 9) * 11) % S;
    const y = (i * 37 + (i % 7) * 13) % S;
    const v = i % 2 === 0 ? 180 : 134;
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 3, 2);
  }
  ctx.strokeStyle = 'rgb(74,74,74)';
  ctx.lineWidth = 3;
  for (let y = 0; y < S; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke();
    const off = (y / 64) % 2 === 0 ? 0 : 64;
    for (let x = off; x < S; x += 128) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 64); ctx.stroke();
    }
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: false });
  textureCache.set('stoneBump', tex);
  return tex;
}

// 沥青路面颗粒凹凸贴图（干态）
export function getRoadBumpMap(kind = 'main') {
  const key = `roadBump:${kind === 'footway' ? 'footway' : 'asphalt'}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(140,140,140)';
  ctx.fillRect(0, 0, S, S);
  if (kind === 'footway') {
    ctx.strokeStyle = 'rgb(84,84,84)';
    ctx.lineWidth = 3;
    for (let y = 0; y < S; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke();
    }
  } else {
    for (let i = 0; i < 2400; i += 1) {
      const x = (i * 67 + (i % 13) * 17) % S;
      const y = (i * 43 + (i % 11) * 19) % S;
      const v = 104 + (i % 7) * 14;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: false });
  textureCache.set(key, tex);
  return tex;
}

// 无缝雨夜水洼粗糙度与平整凹凸贴图（基于周期谐波合成，水洼内 roughness 低至 0.08 映出夜空与灯光）
export function getWetPuddleMaps() {
  if (textureCache.has('wetPuddleMaps')) return textureCache.get('wetPuddleMaps');
  const S = 256;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = S;
  rCanvas.height = S;
  const rctx = rCanvas.getContext('2d');
  const rImg = rctx.createImageData(S, S);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = S;
  bCanvas.height = S;
  const bctx = bCanvas.getContext('2d');
  const bImg = bctx.createImageData(S, S);

  const TAU = Math.PI * 2;
  for (let py = 0; py < S; py += 1) {
    const v = (py / S) * TAU;
    for (let px = 0; px < S; px += 1) {
      const u = (px / S) * TAU;
      // 周期性多频有机水洼场（严格无缝拼接）
      const n1 = Math.sin(u + Math.cos(v) * 0.9) * Math.cos(v - Math.sin(u) * 0.8);
      const n2 = Math.sin(u * 2.0 - v * 2.0 + 1.1) * 0.5 + Math.cos(u * 3.0 + v * 2.0) * 0.35;
      const n3 = Math.sin(u * 5.0 + v * 4.0) * 0.18;
      const field = n1 * 0.56 + n2 * 0.34 + n3 * 0.10;

      // field > 0.02 渐变为平滑积水洼（低粗糙度镜面反射），其余为潮湿沥青微颗粒
      const puddleMask = Math.max(0, Math.min(1, (field - 0.02) / 0.32));
      const grain = (((px * 73 + py * 37) ^ (px * 19)) & 31) / 31;
      const roughFloat = (1 - puddleMask) * (0.48 + grain * 0.24) + puddleMask * (0.06 + (1 - puddleMask) * 0.08);
      const rByte = Math.max(14, Math.min(242, Math.round(roughFloat * 255)));

      // 积水区完全平整（128），非积水区保留沥青颗粒凹凸
      const bumpFloat = 0.5 + (grain - 0.5) * 0.42 * (1 - puddleMask * 0.92);
      const bByte = Math.max(32, Math.min(224, Math.round(bumpFloat * 255)));

      const idx = (py * S + px) * 4;
      rImg.data[idx] = rByte;
      rImg.data[idx + 1] = rByte;
      rImg.data[idx + 2] = rByte;
      rImg.data[idx + 3] = 255;

      bImg.data[idx] = bByte;
      bImg.data[idx + 1] = bByte;
      bImg.data[idx + 2] = bByte;
      bImg.data[idx + 3] = 255;
    }
  }
  rctx.putImageData(rImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  const roughnessMap = configureTexture(rCanvas, { repeatX: 1, repeatY: 1, srgb: false });
  const bumpMap = configureTexture(bCanvas, { repeatX: 1, repeatY: 1, srgb: false });
  const res = { roughnessMap, bumpMap };
  textureCache.set('wetPuddleMaps', res);
  return res;
}

// 柔和径向光晕贴图（用于夜间灯池、窗灯光晕、撤离信标与枪口辉光）
export function getSoftGlowTexture() {
  if (textureCache.has('softGlow')) return textureCache.get('softGlow');
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.22, 'rgba(255, 255, 255, 0.58)');
  g.addColorStop(0.55, 'rgba(255, 255, 255, 0.16)');
  g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set('softGlow', tex);
  return tex;
}
