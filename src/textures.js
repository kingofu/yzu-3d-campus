// 程序化材质与纹理模块：对照 参考资料/实景参考/ 照片生成本地 Canvas PBR 贴图，零外部图片依赖。
import * as THREE from 'three';
import { BUILDING_PALETTES } from './config.js';

const textureCache = new Map();
const staticTexLoader = new THREE.TextureLoader();
const photoImageCache = new Map();

// 轻量本地摄影贴图加载器（Poly Haven CC0 WebP）：加载完成后回调重绘 CanvasTexture 并置脏上传 GPU
function loadPhotoImage(url, onReady) {
  let entry = photoImageCache.get(url);
  if (entry) {
    if (entry.img) onReady(entry.img);
    else if (!entry.failed) entry.waiters.push(onReady);
    return;
  }
  entry = { img: null, failed: false, waiters: [onReady] };
  photoImageCache.set(url, entry);
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    entry.img = img;
    const cbs = entry.waiters.splice(0);
    for (const cb of cbs) {
      try { cb(img); } catch {}
    }
  };
  img.onerror = () => {
    entry.failed = true;
    entry.waiters.length = 0;
  };
  img.src = url;
}

function drawPhotoTintedBase(ctx, img, w, h, tintHex, { photoAlpha = 0.72, tileX = 1, tileY = 1, overlayBoost = 0.25 } = {}) {
  ctx.save();
  ctx.fillStyle = tintHex;
  ctx.fillRect(0, 0, w, h);
  const tw = w / tileX;
  const th = h / tileY;
  // 先以正片叠底融入真实摄影砖石/灰泥明暗肌理，再用柔和透明度叠合原摄影微色差
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = photoAlpha;
  for (let ty = 0; ty < tileY; ty += 1) {
    for (let tx = 0; tx < tileX; tx += 1) {
      ctx.drawImage(img, tx * tw, ty * th, tw, th);
    }
  }
  if (overlayBoost > 0.01) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = overlayBoost;
    for (let ty = 0; ty < tileY; ty += 1) {
      for (let tx = 0; tx < tileX; tx += 1) {
        ctx.drawImage(img, tx * tw, ty * th, tw, th);
      }
    }
  }
  ctx.restore();
}

// 加载离线预压的 Poly Haven CC0 .webp PBR 贴图（零启动 Canvas 阻塞，共享标记避免切校区释放）
export function loadStaticPbrTexture(url, { repeatX = 1, repeatY = 1, srgb = false } = {}) {
  const key = `static:${url}:${repeatX}:${repeatY}:${srgb ? 1 : 0}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const tex = staticTexLoader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.userData.shared = true;
  textureCache.set(key, tex);
  return tex;
}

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

// 建筑底边接触阴影（伪 AO）渐隐贴图：v=0 贴墙端最暗，v=1 外缘全透明（flipY=false，画布第 0 行即 v=0）
export function getContactShadowTexture() {
  const key = 'contact_shadow_v1';
  if (textureCache.has(key)) return textureCache.get(key);
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.64)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.userData.shared = true;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

// 路缘石接触阴影（伪 AO）对称渐隐贴图：u=0.5 处最暗，两侧全透明
export function getCurbShadowTexture() {
  const key = 'curb_shadow_v1';
  if (textureCache.has(key)) return textureCache.get(key);
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 4;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 64, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.34, 'rgba(255,255,255,0.5)');
  grad.addColorStop(0.5, 'rgba(255,255,255,1)');
  grad.addColorStop(0.66, 'rgba(255,255,255,0.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 4);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.userData.shared = true;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

// 由高度图（灰度 canvas）经 Sobel 生成切线空间法线贴图（OpenGL 约定；CanvasTexture flipY=true 时 +G 朝上）
function buildNormalCanvasFromHeight(heightCanvas, strength = 2.2) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, h);
  const d = img.data;
  const hAt = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const tl = hAt(x - 1, y - 1);
      const tc = hAt(x, y - 1);
      const tr = hAt(x + 1, y - 1);
      const ml = hAt(x - 1, y);
      const mr = hAt(x + 1, y);
      const bl = hAt(x - 1, y + 1);
      const bc = hAt(x, y + 1);
      const br = hAt(x + 1, y + 1);
      const dx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
      const dy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
      let nx = -dx * strength;
      let ny = dy * strength;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const i = (y * w + x) * 4;
      d[i] = Math.round((nx * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

// 生成建筑立面（512×256 漫反射 + 夜间窗灯自发光 + 粗糙度 + 凹凸/法线贴图），单张贴图代表 1 层高（3.6m）× 约 7.2m 宽。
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
      : 'rgba(218, 224, 232, 0.34)';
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
    // 抹灰/涂料墙面：随机均匀微颗粒肌理（替代线性同余斜纹，杜绝近景斜向锯齿法线伪影）
    const plasterRand = makeSeededRand(20261230 + styleKey.length * 131);
    for (let i = 0; i < 680; i += 1) {
      const x = Math.floor(plasterRand() * W);
      const y = Math.floor(plasterRand() * H);
      const w = 4 + Math.floor(plasterRand() * 14);
      const h = 3 + Math.floor(plasterRand() * 8);
      ctx.fillStyle = plasterRand() > 0.5 ? 'rgba(255,255,255,0.032)' : 'rgba(54,48,40,0.028)';
      ctx.fillRect(x, y, w, h);
      const bv = 144 + Math.floor(plasterRand() * 8);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, w * 0.5, h * 0.5);
      const rv = 216 + Math.floor(plasterRand() * 24);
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

  // 雨水做旧与墙面污渍（画在窗格之前，保证玻璃与窗框不被污迹覆盖）
  {
    // 1) 檐口/腰线下方雨水冲刷暗带
    const runoff = ctx.createLinearGradient(0, 20, 0, 150);
    runoff.addColorStop(0, 'rgba(38, 34, 28, 0.16)');
    runoff.addColorStop(0.35, 'rgba(38, 34, 28, 0.07)');
    runoff.addColorStop(1, 'rgba(38, 34, 28, 0)');
    ctx.fillStyle = runoff;
    ctx.fillRect(0, 20, W, 130);
  }
  // 2) 竖向雨痕（自腰线下沿垂流，宽窄与长度伪随机）
  for (let i = 0; i < 46; i += 1) {
    const sx = (i * 137 + (i % 7) * 29) % W;
    const sw = 2 + (i % 5);
    const sh = 40 + ((i * 53) % 120);
    const a = 0.035 + ((i * 17) % 10) * 0.006;
    const sg = ctx.createLinearGradient(0, 22, 0, 22 + sh);
    sg.addColorStop(0, `rgba(34, 30, 24, ${a.toFixed(3)})`);
    sg.addColorStop(1, 'rgba(34, 30, 24, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx, 22, sw, sh);
  }
  // 3) 墙脚返潮与溅泥暗带
  {
    const damp = ctx.createLinearGradient(0, H - 18, 0, H - 86);
    damp.addColorStop(0, 'rgba(30, 27, 22, 0.20)');
    damp.addColorStop(1, 'rgba(30, 27, 22, 0)');
    ctx.fillStyle = damp;
    ctx.fillRect(0, H - 86, W, 68);
  }
  // 4) 混凝土/砖石细噪点（打散纯色塑料感）
  for (let i = 0; i < 2600; i += 1) {
    const nx = (i * 73 + (i % 11) * 31) % W;
    const ny = (i * 41 + (i % 17) * 13) % H;
    const na = 0.02 + (i % 4) * 0.008;
    ctx.fillStyle = i % 2 === 0 ? `rgba(255, 252, 246, ${na.toFixed(3)})` : `rgba(28, 24, 20, ${na.toFixed(3)})`;
    ctx.fillRect(nx, ny, 2, 2);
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

    // 窗洞深度凹槽阴影（上过梁阴影深于侧边，强化真实建筑 3D 进深）
    ctx.fillStyle = 'rgba(12, 16, 22, 0.56)';
    ctx.fillRect(wx - 6, wy - 7, ww + 12, wh + 12);
    ctx.fillStyle = 'rgba(8, 12, 18, 0.74)';
    ctx.fillRect(wx - 4, wy - 6, ww + 8, 16);

    // 凹凸图：窗洞内凹
    bctx.fillStyle = 'rgb(34,34,34)';
    bctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

    // 玻璃基底（深邃写实玻璃底色，将镜面反射权交给 HDRI + 室内视差着色器，避免亮灰假反光块）
    const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
    grad.addColorStop(0, '#1e3040');
    grad.addColorStop(0.28, '#283d50');
    grad.addColorStop(0.62, pal.windowTint);
    grad.addColorStop(1, '#101922');
    ctx.fillStyle = grad;
    ctx.fillRect(wx, wy, ww, wh);

    // 室内微弱百叶/窗帘层次与顶灯深邃过渡
    ctx.fillStyle = 'rgba(8, 13, 20, 0.36)';
    ctx.fillRect(wx, wy, ww, wh * 0.24);
    ctx.fillStyle = 'rgba(180, 212, 236, 0.10)';
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.08, wy);
    ctx.lineTo(wx + ww * 0.30, wy);
    ctx.lineTo(wx + ww * 0.10, wy + wh);
    ctx.lineTo(wx, wy + wh);
    ctx.closePath();
    ctx.fill();

    // 关键 PBR 区分：玻璃区域粗糙度压至 ~0.06（rgb 15），在 1K HDRI 环境光下呈现锐利天空云层镜面反射
    rctx.fillStyle = 'rgb(15,15,15)';
    rctx.fillRect(wx, wy, ww, wh);
    bctx.fillStyle = 'rgb(52,52,52)';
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
  const normalMap = configureTexture(buildNormalCanvasFromHeight(bumpCanvas, 2.5), { repeatX: 1, repeatY: 1, srgb: false });

  // 叠加真实 Poly Haven CC0 摄影级砖石/干挂花岗岩/风化抹灰基底（仅作用于非玻璃墙面，保留精准色相与锐利窗框）
  const photoWallUrl = (styleKey === 'crimson_historic' || styleKey === 'brick_modern')
    ? './assets/textures/pbr/red_brick_diff.webp'
    : (styleKey === 'grey_brick' || styleKey === 'grey_red_roof')
      ? './assets/textures/pbr/grey_brick_diff.webp'
      : (styleKey === 'library' || styleKey === 'modern' || styleKey === 'modern_cream' || styleKey === 'taupe_modern' || styleKey === 'slate_modern')
        ? './assets/textures/pbr/granite_diff.webp'
        : './assets/textures/pbr/plaster_diff.webp';
  loadPhotoImage(photoWallUrl, (photoImg) => {
    // 仅在墙面区（依据 roughnessMap 区分：玻璃处 r<40 保持纯净深玻璃）混合真实摄影墙体肌理
    const tmp = document.createElement('canvas');
    tmp.width = W;
    tmp.height = H;
    const tctx = tmp.getContext('2d');
    tctx.drawImage(albedoCanvas, 0, 0);
    // 将真实摄影纹理以 2×1 平铺乘算并柔光融入当前立面底板
    const pCanvas = document.createElement('canvas');
    pCanvas.width = W;
    pCanvas.height = H;
    const pctx = pCanvas.getContext('2d');
    pctx.drawImage(photoImg, 0, 0, W / 2, H);
    pctx.drawImage(photoImg, W / 2, 0, W / 2, H);

    const aData = tctx.getImageData(0, 0, W, H);
    const pData = pctx.getImageData(0, 0, W, H).data;
    const rData = rctx.getImageData(0, 0, W, H).data;
    const ad = aData.data;
    const isBrick = photoWallUrl.includes('brick');
    const strength = isBrick ? 0.62 : 0.48;
    for (let i = 0; i < ad.length; i += 4) {
      // 跳过低粗糙度玻璃像素（rData[i] < 60）
      if (rData[i] < 60) continue;
      // 归一化摄影细节围绕均值 1.0（保留建筑准确配色同时注入真实颗粒/砖缝/污渍起伏）
      const pr = pData[i] / 168.0;
      const pg = pData[i + 1] / 168.0;
      const pb = pData[i + 2] / 168.0;
      const mr = 1.0 + (pr - 1.0) * strength;
      const mg = 1.0 + (pg - 1.0) * strength;
      const mb = 1.0 + (pb - 1.0) * strength;
      ad[i] = Math.max(0, Math.min(255, Math.round(ad[i] * mr)));
      ad[i + 1] = Math.max(0, Math.min(255, Math.round(ad[i + 1] * mg)));
      ad[i + 2] = Math.max(0, Math.min(255, Math.round(ad[i + 2] * mb)));
    }
    ctx.putImageData(aData, 0, 0);
    map.needsUpdate = true;
  });

  const result = { map, emissiveMap, roughnessMap, bumpMap, normalMap };
  textureCache.set(key, result);
  return result;
}

// 瓦面屋顶纹理（结合 Poly Haven CC0 实拍陶瓦/青瓦摄影肌理，支持红瓦与江南黛瓦）
export function getRoofTexture(baseColor = '#8f4635') {
  const key = `roof:${baseColor}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, S, S);

  for (let x = 0; x < S; x += 24) {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, 0, 5, S);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x + 18, 0, 6, S);
  }
  for (let y = 0; y < S; y += 48) {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, y, S, 4);
  }

  const tex = configureTexture(canvas, { repeatX: 4, repeatY: 4, srgb: true });
  const c = new THREE.Color(baseColor);
  const isWarmClay = c.r > c.b + 0.08;
  const photoUrl = isWarmClay ? './assets/textures/pbr/roof_clay_diff.webp' : './assets/textures/pbr/roof_grey_diff.webp';
  loadPhotoImage(photoUrl, (img) => {
    drawPhotoTintedBase(ctx, img, S, S, baseColor, { photoAlpha: 0.78, tileX: 2, tileY: 2, overlayBoost: 0.28 });
    tex.needsUpdate = true;
  });
  textureCache.set(key, tex);
  return tex;
}

// 校园草坪与大地摄影级青草肌理（Poly Haven CC0 leafy_grass.webp，丰盈青绿不偏泥褐）
export function getGroundTexture() {
  return loadStaticPbrTexture('./assets/textures/grass_diff.webp', { repeatX: 28, repeatY: 28, srgb: true });
}

// 校园大地与绿地细密草绒微凹凸贴图
export function getGroundBumpMap() {
  return loadStaticPbrTexture('./assets/textures/grass_bump.webp', { repeatX: 28, repeatY: 28, srgb: false });
}

// 绿地与中轴草坪摄影纹理
export function getLawnTexture() {
  return loadStaticPbrTexture('./assets/textures/grass_diff.webp', { repeatX: 4, repeatY: 4, srgb: true });
}

// 石材广场与中轴步行道暖灰石砖铺装纹理（Poly Haven CC0 concrete_pavement_02.webp，洁净暖石灰）
export function getPlazaTexture() {
  return loadStaticPbrTexture('./assets/textures/plaza_diff.webp', { repeatX: 1, repeatY: 1, srgb: true });
}

// 远景城市背景建筑低对比立面纹理（消除校外纯白无纹理盒子，柔和融入雾化天际线）
export function getCityBlockTexture() {
  if (textureCache.has('city_block_facade')) return textureCache.get('city_block_facade');
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c8ccd0';
  ctx.fillRect(0, 0, 128, 256);
  for (let y = 10; y < 252; y += 22) {
    ctx.fillStyle = 'rgba(118, 128, 138, 0.28)';
    for (let x = 8; x < 120; x += 22) {
      ctx.fillRect(x, y, 14, 12);
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(0, y - 3, 128, 2);
  }
  const tex = configureTexture(canvas, { repeatX: 2, repeatY: 2, srgb: true });
  textureCache.set('city_block_facade', tex);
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
  // 收敛水泥防水屋面至真实中灰亮度区间（杜绝过曝粉白平屋顶）
  const c = new THREE.Color(baseColor);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(hsl.s, 0.14), Math.max(0.36, Math.min(0.54, hsl.l)));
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

// 花岗岩/石砌墙面摄影纹理（南门花岗岩、015老化学馆连廊拱洞石墙）
export function getStoneTexture(baseColor = '#a6a096') {
  const key = `stone:${baseColor}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = 'rgba(55, 50, 44, 0.24)';
  ctx.lineWidth = 3;
  for (let y = 0; y < S; y += 128) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke();
    const off = (y / 128) % 2 === 0 ? 0 : 128;
    for (let x = off; x < S; x += 256) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 128); ctx.stroke();
    }
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  loadPhotoImage('./assets/textures/pbr/granite_diff.webp', (img) => {
    drawPhotoTintedBase(ctx, img, S, S, baseColor, { photoAlpha: 0.72, tileX: 2, tileY: 2, overlayBoost: 0.24 });
    tex.needsUpdate = true;
  });
  textureCache.set(key, tex);
  return tex;
}

// 田径场塑胶跑道纹理（沉稳写实砖红塑胶颗粒，避免高亮粉红塑料感）
export function getTrackTexture() {
  if (textureCache.has('track')) return textureCache.get('track');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#924436';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i += 1) {
    const x = (i * 53 + (i % 13) * 19) % 256;
    const y = (i * 71 + (i % 7) * 23) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(235,195,180,0.065)' : 'rgba(52,18,14,0.09)';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(238, 236, 228, 0.42)';
  ctx.lineWidth = 3;
  for (let x = 32; x < 256; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  textureCache.set('track', tex);
  return tex;
}

// 摄影级道路沥青/步道石材纹理（基于 Poly Haven CC0 asphalt_04 / precast_stone_paving，叠合自然磨损标线）
export function getRoadTexture(kind = 'main') {
  const key = `road:${kind}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');

  const drawMarkings = () => {
    if (kind === 'footway') return;
    const isJunction = kind === 'junction' || kind === 'city_junction';
    if (!isJunction) {
      // 柔和自然风化的双侧微暗路缘与路面轮迹磨损带
      const wearL = ctx.createLinearGradient(S * 0.14, 0, S * 0.40, 0);
      wearL.addColorStop(0, 'rgba(20,22,24,0)');
      wearL.addColorStop(0.5, 'rgba(20,22,24,0.14)');
      wearL.addColorStop(1, 'rgba(20,22,24,0)');
      ctx.fillStyle = wearL;
      ctx.fillRect(S * 0.14, 0, S * 0.26, S);
      const wearR = ctx.createLinearGradient(S * 0.60, 0, S * 0.86, 0);
      wearR.addColorStop(0, 'rgba(20,22,24,0)');
      wearR.addColorStop(0.5, 'rgba(20,22,24,0.14)');
      wearR.addColorStop(1, 'rgba(20,22,24,0)');
      ctx.fillStyle = wearR;
      ctx.fillRect(S * 0.60, 0, S * 0.26, S);

      // 自然做旧路肩线（避免刺眼亮白条）
      ctx.fillStyle = 'rgba(186, 182, 172, 0.42)';
      ctx.fillRect(0, 0, 18, S);
      ctx.fillRect(S - 18, 0, 18, S);
      if (kind === 'main' || kind === 'city') {
        ctx.fillStyle = 'rgba(218, 212, 196, 0.54)';
        ctx.fillRect(S / 2 - 5, 56, 10, 152);
        ctx.fillRect(S / 2 - 5, 304, 10, 152);
      }
    }
  };

  if (kind === 'footway') {
    ctx.fillStyle = '#aba496';
    ctx.fillRect(0, 0, S, S);
  } else {
    const isCity = kind === 'city' || kind === 'city_junction';
    ctx.fillStyle = isCity ? '#4b5056' : '#585d63';
    ctx.fillRect(0, 0, S, S);
    drawMarkings();
  }

  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  const photoUrl = kind === 'footway' ? './assets/textures/pbr/paving_diff.webp' : './assets/textures/pbr/asphalt_diff.webp';
  const tintHex = kind === 'footway' ? '#b8b0a0' : (kind === 'city' || kind === 'city_junction' ? '#62666c' : '#73787e');
  loadPhotoImage(photoUrl, (img) => {
    drawPhotoTintedBase(ctx, img, S, S, tintHex, { photoAlpha: 0.85, tileX: 1, tileY: 1, overlayBoost: 0.30 });
    drawMarkings();
    tex.needsUpdate = true;
  });
  textureCache.set(key, tex);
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
    ctx.fillStyle = i % 2 === 0 ? '#3f6d3b' : '#497942';
    ctx.fillRect(0, i * 32, 256, 32);
  }
  ctx.strokeStyle = 'rgba(235,235,228,0.78)';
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

// 单片标准篮球场纹理（256x512 纵向：沉稳低饱和青绿主场 + 哑光陶土红三秒区与细颗粒磨损）
export function getShouxiSingleBasketballTexture() {
  if (textureCache.has('basketball_single_shouxi')) return textureCache.get('basketball_single_shouxi');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#7e4840';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#3c665a';
  ctx.fillRect(20, 24, 216, 464);
  for (let i = 0; i < 1400; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(20,24,22,0.05)';
    ctx.fillRect((i * 53) % 256, (i * 71) % 512, 2, 2);
  }
  ctx.strokeStyle = 'rgba(226,226,220,0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 24, 216, 464);
  ctx.beginPath(); ctx.moveTo(20, 256); ctx.lineTo(236, 256); ctx.stroke();
  ctx.beginPath(); ctx.arc(128, 256, 28, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#7e4840';
  ctx.fillRect(92, 24, 72, 68);
  ctx.fillRect(92, 420, 72, 68);
  ctx.strokeRect(92, 24, 72, 68);
  ctx.strokeRect(92, 420, 72, 68);
  ctx.beginPath(); ctx.arc(128, 92, 26, 0, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(128, 420, 26, Math.PI, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(128, 44, 74, 0.14 * Math.PI, 0.86 * Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(128, 468, 74, 1.14 * Math.PI, 1.86 * Math.PI); ctx.stroke();
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set('basketball_single_shouxi', tex);
  return tex;
}

// 标准网球场纹理（256x512 纵向：低饱和红褐围边 + 沉稳青绿场地 + 颗粒做旧）
export function getTennisTexture() {
  if (textureCache.has('tennis_court')) return textureCache.get('tennis_court');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#74483f';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#416353';
  ctx.fillRect(28, 36, 200, 440);
  for (let i = 0; i < 1200; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(18,22,20,0.045)';
    ctx.fillRect((i * 47) % 256, (i * 67) % 512, 2, 2);
  }
  ctx.strokeStyle = 'rgba(226,226,220,0.72)';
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

// 敬文图书馆屋顶采光中庭玻璃格栅纹理（无缝平铺，对照官方 2.5D 地图屋顶标志性超大采光玻璃顶）
export function getSkylightGridTexture() {
  if (textureCache.has('skylight')) return textureCache.get('skylight');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#88c0d6');
  grad.addColorStop(0.5, '#68a6c0');
  grad.addColorStop(1, '#88c0d6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  // 细微玻璃斜向天光反光带（无缝循环）
  ctx.fillStyle = 'rgba(225, 244, 250, 0.14)';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#e8f1f5';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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
  const isVert = style === 'vertical_gold' || style === 'vertical_black_gold' || style === 'vertical_stone_black' || style === 'transparent_gold_vert' || style === 'transparent_dark_vert' || style === 'vertical_yzu_canteen' || style === 'sfa_motto_vert' || style === 'hhc_hotwater_vert' || style === 'hhc_sign_detour_vert' || style === 'whl_vertical_white' || style === 'jyb_canteen_vert';
  const isSquare = style === 'yzu_emblem' || style === 'square_green_gold' || style === 'sfa_emblem' || style === 'sfa_donor_arch' || style === 'sfa_intro_plaque' || style === 'taihu_seal_red' || style === 'scholar_portrait' || style === 'admin005_globe_relief' || style === 'yzj_qinyuan_badge';
  const isGateRelief = style === 'gate_gold_relief' || style === 'gate_gold_extrude';
  const isTallCanteen = style === 'vertical_yzu_canteen';
  const isRedAwning = style === 'red_canteen_awning';
  const isStreetPlate = style === 'street_plate_blue' || style === 'tree_brass_plaque' || style === 'yzu_plate_005' || style === 'admin005_brass_plaque' || style === 'yzu_plate_hhc' || style === 'hhc_gate_brass_h' || style === 'yzu_plate_whl';
  const isBookMonument = style === 'book_monument';
  const isAtmSign = style === 'gate_icbc_atm' || style === 'gate_ccb_atm';
  const isLedScroll = style === 'gate_led_scroll';
  canvas.width = isSquare ? 256 : isTallCanteen ? 256 : isStreetPlate ? 256 : isLedScroll ? 256 : isVert ? 128 : isGateRelief ? 1024 : 512;
  canvas.height = isSquare ? 256 : isTallCanteen ? 1024 : isStreetPlate ? 160 : isBookMonument ? 256 : isLedScroll ? 64 : isAtmSign ? 112 : isVert ? 384 : isGateRelief ? 256 : isRedAwning ? 160 : 128;
  const ctx = canvas.getContext('2d');

  if (style === 'gate_gold_relief' || style === 'gate_gold_extrude') {
    // 瘦西湖校区南门门额立体鎏金书法大字（高分 1024×256 透明底，严格对照 01_南门_正立面全景.jpg 宽字距繁体“揚 州 大 學”）
    const chars = [...String(text || '揚州大學').replace(/\s+/g, '')];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = 'bold 172px "KaiTi", "STKaiti", "BiauKai", "FangSong", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;

    const marginX = chars.length <= 4 ? 122 : 96;
    const stepX = chars.length > 1 ? (canvas.width - marginX * 2) / (chars.length - 1) : 0;
    const isFront = style === 'gate_gold_relief';

    if (isFront) {
      const goldGrad = ctx.createLinearGradient(0, 38, 0, 222);
      goldGrad.addColorStop(0.0, '#ffe896');
      goldGrad.addColorStop(0.36, '#f2ca52');
      goldGrad.addColorStop(0.76, '#d9a42e');
      goldGrad.addColorStop(1.0, '#b9831a');
      ctx.fillStyle = goldGrad;
      ctx.strokeStyle = '#9a7122';
      ctx.lineWidth = 2.5;
    } else {
      ctx.fillStyle = '#9c7120';
      ctx.strokeStyle = '#6d4b12';
      ctx.lineWidth = 4;
    }

    chars.forEach((ch, idx) => {
      const cx = chars.length > 1 ? marginX + stepX * idx : canvas.width / 2;
      const cy = 132;
      ctx.strokeText(ch, cx, cy);
      ctx.fillText(ch, cx, cy);
      if (isFront) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 246, 205, 0.48)';
        ctx.lineWidth = 2.5;
        ctx.strokeText(ch, cx, cy - 1.5);
        ctx.restore();
      }
    });
  } else if (style === 'granite_gold') {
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
  } else if (style === 'jyb_roof_red') {
    // 江阳路北 005 新教学楼屋顶分列红字（鲜亮正红 + 细白描边，确保晴空高对比度）
    ctx.clearRect(0, 0, 512, 128);
    ctx.font = 'bold 78px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255, 244, 238, 0.92)';
    ctx.lineWidth = 6;
    ctx.strokeText(text, 256, 66, 468);
    ctx.fillStyle = '#e82820';
    ctx.fillText(text, 256, 66, 468);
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
  } else if (style === 'yifu_terracotta_gold') {
    // 荷花池 002逸夫图书馆西立面暖陶红石板金字牌匾（对照 逸夫图书馆.webp 与 校园景观_铜鼎@图书馆_02.jpg）
    ctx.fillStyle = '#b84a3b';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#e6be8c';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.font = 'bold 74px "KaiTi", "STKaiti", serif';
    ctx.shadowColor = 'rgba(42, 12, 8, 0.45)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#ffe588';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66, 468);
  } else if (style === 'street_plate_blue') {
    // 市政蓝底白字门牌（如瘦西湖校区南门右墩“四望亭路|180”，对照 南大门.png）
    const parts = String(text || '四望亭路|180').split('|');
    const topLine = parts[0] || '';
    const numLine = parts[1] || '';
    ctx.fillStyle = '#174c96';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#eef4fb';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, 240, 144);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 42px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.fillText(topLine, 128, 56, 214);
    ctx.font = 'bold 64px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.fillText(numLine, 128, 114, 214);
  } else if (style === 'gate_icbc_atm') {
    // 瘦西湖校区南门东传达室工行 ATM 银白门楣招牌（对照 001南大门传达室.jpg）
    ctx.fillStyle = '#edf0f2';
    ctx.fillRect(0, 0, 512, 112);
    ctx.fillStyle = '#c91f25';
    ctx.fillRect(0, 0, 126, 112);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 46px "Arial", "Microsoft YaHei", sans-serif';
    ctx.fillText('ATM', 63, 58, 108);
    // 工商银行红色圆标简图
    ctx.beginPath();
    ctx.arc(174, 56, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#c91f25';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(160, 42, 28, 28);
    ctx.fillStyle = '#24282d';
    ctx.textAlign = 'left';
    ctx.font = 'bold 34px "Arial", "Microsoft YaHei", sans-serif';
    ctx.fillText('ICBC', 214, 42, 130);
    ctx.font = 'bold 30px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.fillText(text || '中国工商银行', 214, 78, 276);
  } else if (style === 'gate_led_scroll') {
    // 南门中央保安岗亭红字 LED 滚动条屏（对照 01_南门_正立面全景.jpg）
    ctx.fillStyle = '#181b1e';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#33383e';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 60);
    ctx.fillStyle = 'rgba(255, 48, 38, 0.14)';
    for (let dx = 10; dx < 248; dx += 6) {
      for (let dy = 10; dy < 56; dy += 6) {
        ctx.fillRect(dx, dy, 2, 2);
      }
    }
    ctx.fillStyle = '#ff3c2e';
    ctx.shadowColor = 'rgba(255, 60, 46, 0.65)';
    ctx.shadowBlur = 4;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 34px "SimHei", "Microsoft YaHei", sans-serif';
    ctx.fillText(text || '扬州大学', 128, 33, 224);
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
      ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#f2da8e';
      ctx.fillText(subTxt, 256, 96, 456);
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
  } else if (style === 'vertical_stone_black') {
    // 浅白石纹竖牌配深炭黑楷体字（如 056商经楼 1F 门柱“数学科学学院”）
    ctx.fillStyle = '#ebe8e0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 42; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(148,142,130,0.16)' : 'rgba(255,255,255,0.28)';
      ctx.fillRect((i * 29) % canvas.width, (i * 53) % canvas.height, 26, 2);
    }
    ctx.strokeStyle = '#9b968a';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
    const chars = [...String(text || '数学科学学院').replace(/\s+/g, '')];
    ctx.font = `bold ${chars.length >= 6 ? 42 : 52}px "KaiTi", "STKaiti", "Microsoft YaHei", serif`;
    ctx.fillStyle = '#202428';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const step = (canvas.height - 32) / Math.max(1, chars.length);
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, canvas.width / 2, 16 + step * (idx + 0.5));
    });
  } else if (style === 'square_green_gold') {
    // 深墨绿金边方匾单字（如 056商经楼 2F 阳台栏板“数”“科”“院”）
    ctx.fillStyle = '#1d362c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#d4ae56';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
    ctx.strokeStyle = 'rgba(212,174,86,0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
    ctx.font = 'bold 148px "KaiTi", "STKaiti", serif';
    ctx.fillStyle = '#ecc86a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text || '数').slice(0, 2), canvas.width / 2, canvas.height / 2 + 6);
  } else if (style === 'stone_black_horiz') {
    // 米黄石底深墨书法横牌（如 057物理楼 1F 门厅“物理科学与技术学院”）
    ctx.fillStyle = '#d9c59d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#8b7752';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
    ctx.font = 'bold 48px "KaiTi", "STKaiti", "FangSong", serif';
    ctx.fillStyle = '#1d1c1a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66, 472);
  } else if (style === 'campus_blue_white') {
    // 扬州大学标准蓝白拼色楼栋号牌（如“实验动物楼|007”）
    const parts = String(text || '教学楼|001').split('|');
    const nameTxt = parts[0].trim();
    const numTxt = (parts[1] || '').trim();
    const splitX = Math.round(canvas.width * 0.62);
    ctx.fillStyle = '#1c4f94';
    ctx.fillRect(0, 0, splitX, canvas.height);
    ctx.fillStyle = '#f4f3ee';
    ctx.fillRect(splitX, 0, canvas.width - splitX, canvas.height);
    ctx.strokeStyle = '#1c4f94';
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, canvas.width - 5, canvas.height - 5);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f6f8fb';
    ctx.font = 'bold 26px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.fillText('扬州大学', splitX * 0.5, 38, splitX - 24);
    ctx.font = 'bold 34px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.fillText(nameTxt, splitX * 0.5, 84, splitX - 22);
    ctx.fillStyle = '#a82824';
    ctx.font = 'bold 64px "Microsoft YaHei", "Arial", sans-serif';
    ctx.fillText(numTxt || '001', splitX + (canvas.width - splitX) * 0.5, 66, canvas.width - splitX - 20);
  } else if (style === 'vertical_yzu_canteen') {
    // 瘦西湖 025食堂东北转角竖挂招牌：浅薄荷白底 + 右侧翠绿竖条 + 扬大校徽与“瘦西湖校区学生餐厅”
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = '#dcece3';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#0e7a52';
    ctx.fillRect(W - 32, 0, 32, H);
    ctx.strokeStyle = '#739485';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, W - 4, H - 4);
    const cx = (W - 32) * 0.5;
    // 顶部圆形简化校徽
    ctx.save();
    ctx.strokeStyle = '#0c6b48';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, 74, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, 74, 21, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.fillStyle = '#0c6b48';
    ctx.beginPath();
    ctx.arc(cx, 66, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0c6244';
    ctx.font = 'bold 28px "KaiTi", "STKaiti", "Microsoft YaHei", sans-serif';
    ctx.fillText('扬州大学', cx, 134, W - 48);
    ctx.font = '11px "Arial", sans-serif';
    ctx.fillStyle = '#2d6e55';
    ctx.fillText('YANGZHOU UNIVERSITY', cx, 158, W - 48);
    const chars = [...String(text || '瘦西湖校区学生餐厅').replace(/\s+/g, '')];
    const topY = 196;
    const availH = H - topY - 40;
    const step = availH / Math.max(1, chars.length);
    ctx.font = `bold ${Math.min(78, Math.floor(step * 0.78))}px "Microsoft YaHei", "SimHei", sans-serif`;
    ctx.fillStyle = '#0b5c3f';
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, cx, topY + step * (idx + 0.5));
    });
  } else if (style === 'red_canteen_awning') {
    // 瘦西湖 025食堂东立面北室外梯红棚招牌（如“皇歌餐饮|瘦西湖餐厅”）
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = '#a42026';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.52)';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    const lines = String(text || '皇歌餐饮|瘦西湖餐厅').split('|');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8f5ef';
    if (lines.length >= 2) {
      ctx.font = 'bold 62px "Microsoft YaHei", "SimHei", sans-serif';
      ctx.fillText(lines[0].trim(), W * 0.5, H * 0.34, W - 40);
      ctx.font = 'bold 50px "Microsoft YaHei", "SimHei", sans-serif';
      ctx.fillText(lines[1].trim(), W * 0.5, H * 0.72, W - 40);
    } else {
      ctx.font = 'bold 64px "Microsoft YaHei", "SimHei", sans-serif';
      ctx.fillText(lines[0].trim(), W * 0.5, H * 0.52, W - 40);
    }
  } else if (style === 'sfa_emblem') {
    // 瘦西湖 044原历史楼（社会发展学院）圆形白底暗红院徽
    ctx.clearRect(0, 0, 256, 256);
    ctx.beginPath();
    ctx.arc(128, 128, 114, 0, Math.PI * 2);
    ctx.fillStyle = '#f6f3ee';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#8b2422';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(128, 128, 84, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#8b2422';
    ctx.stroke();
    ctx.fillStyle = '#8b2422';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 42px "KaiTi", "STKaiti", serif';
    ctx.fillText('社发', 128, 112);
    ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
    ctx.fillText('扬州大学', 128, 152);
    ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
    ctx.fillText('社会发展学院', 128, 66);
  } else if (style === 'sfa_motto_vert') {
    // 瘦西湖 044原历史楼青砖文化墙竖排立体题字（忠實不欺 / 積健為雄）
    const chars = [...String(text || '忠實不欺').replace(/\s+/g, '')];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = 'bold 74px "KaiTi", "STKaiti", "BiauKai", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(20, 22, 26, 0.72)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 3;
    const step = (canvas.height - 32) / Math.max(1, chars.length);
    chars.forEach((ch, idx) => {
      const cy = 16 + step * (idx + 0.5);
      ctx.strokeStyle = '#24272c';
      ctx.lineWidth = 6;
      ctx.strokeText(ch, canvas.width / 2, cy);
      ctx.fillStyle = '#f2efe8';
      ctx.fillText(ch, canvas.width / 2, cy);
    });
  } else if (style === 'sfa_donor_arch') {
    // 瘦西湖 044原历史楼左下角暗红拱形捐建铭牌
    ctx.clearRect(0, 0, 256, 256);
    ctx.beginPath();
    ctx.moveTo(24, 240);
    ctx.lineTo(24, 116);
    ctx.arc(128, 116, 104, Math.PI, 0, false);
    ctx.lineTo(232, 240);
    ctx.closePath();
    ctx.fillStyle = '#732220';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#d9b566';
    ctx.stroke();
    ctx.fillStyle = '#fff3cf';
    ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
    ctx.fillText('原历史楼', 128, 152);
    ctx.fillText('捐建铭牌', 128, 186);
  } else if (style === 'sfa_intro_plaque') {
    // 瘦西湖 044原历史楼右下角暗红金字多行院史简介牌
    ctx.fillStyle = '#6c201e';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#d9b566';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 240, 240);
    ctx.fillStyle = '#f2dca0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 28px "KaiTi", "STKaiti", serif';
    ctx.fillText('社会发展学院', 128, 48);
    ctx.fillStyle = '#fff3cf';
    ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
    ctx.fillText('原历史楼青砖黛瓦合院', 128, 92);
    ctx.fillText('承载百年人文史脉传承', 128, 126);
    ctx.fillText('忠实不欺 · 积健为雄', 128, 162);
    ctx.fillText('瘦西湖校区重点历史建筑', 128, 198);
  } else if (style === 'brick_plaque_crisp') {
    // 022文科楼 / 023理科楼 浅石白底深炭墨字高对比匾额
    ctx.fillStyle = '#f2f0ea';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#5c6268';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.font = 'bold 68px "KaiTi", "STKaiti", "BiauKai", serif';
    ctx.fillStyle = '#202428';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66, 468);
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
  } else if (style === 'taihu_seal_red') {
    // 瘦西湖 056商经楼前草坪太湖石朱红篆印单字（透明底）
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = '#b82c24';
    ctx.font = 'bold 148px "KaiTi", "STKaiti", "FangSong", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(255, 224, 210, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeText(text || '數', 128, 134);
    ctx.fillText(text || '數', 128, 134);
  } else if (style === 'transparent_dark_horiz') {
    // 瘦西湖 057物理楼 1F 奶油黄左墙直接挂装透明底深炭黑书法横排（无外框底板）
    ctx.clearRect(0, 0, 512, 128);
    ctx.font = 'bold 50px "KaiTi", "STKaiti", "BiauKai", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(40, 32, 20, 0.25)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#22262a';
    ctx.fillText(text, 256, 66, 488);
  } else if (style === 'bath_sign') {
    // 瘦西湖 094浴室（瘦西湖校区湖海浴室）：米白底 + 底部墨绿条 + 右上校名 + 居中黑字大标题
    ctx.fillStyle = '#e6e8e4';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#1e5c3a';
    ctx.fillRect(0, 102, 512, 26);
    ctx.strokeStyle = '#9aa49e';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 124);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1e5c3a';
    ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
    ctx.fillText('扬州大学 YANGZHOU UNIVERSITY', 494, 22);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1c201e';
    ctx.font = 'bold 46px "Microsoft YaHei", sans-serif';
    ctx.fillText(text || '瘦西湖校区湖海浴室', 256, 68, 480);
  } else if (style === 'green_3d_horiz') {
    // 瘦西湖 065教育科学院（透明底墨绿立体大字“教 科 楼”）
    ctx.clearRect(0, 0, 512, 128);
    ctx.font = 'bold 74px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(10, 32, 18, 0.42)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#1b6e3f';
    ctx.fillText(text || '教  科  楼', 256, 66, 480);
  } else if (style === 'sfa_gold_banner') {
    // 瘦西湖 044社会发展学院：橙金底横匾 + 红棕边框 + 深朱红粗体字
    ctx.fillStyle = '#d49a35';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#7c1f1a';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7c1f1a';
    ctx.font = 'bold 40px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
    ctx.fillText(text || '揚州大學 社會發展學院', 256, 66, 468);
  } else if (style === 'tree_brass_plaque') {
    // 古树名木黄铜挂牌（256×160，红头“古树名木”+树名/树龄/保护级别）
    const parts = String(text || '古树|100年|二级').split('|');
    ctx.fillStyle = '#cfa856';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#6c4814';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 152);
    ctx.strokeStyle = '#8b241c';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, 232, 136);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#a6261d';
    ctx.font = 'bold 28px "KaiTi", "STKaiti", serif';
    ctx.fillText('古 树 名 木', 128, 36);
    ctx.fillStyle = '#241a10';
    ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
    ctx.fillText(parts[0] || '古树', 128, 76, 210);
    ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
    ctx.fillText(`${parts[1] || '树龄约120年'}  ·  ${parts[2] || '二级保护'}`, 128, 114, 216);
    ctx.font = '14px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#4a3820';
    ctx.fillText('扬州市园林管理局', 128, 138);
  } else if (style === 'book_monument') {
    // 《仰师亭记》摊开深青石书本碑（512×256）
    ctx.fillStyle = '#2a3036';
    ctx.fillRect(0, 0, 512, 256);
    const spineGrad = ctx.createLinearGradient(236, 0, 276, 0);
    spineGrad.addColorStop(0, 'rgba(0,0,0,0)');
    spineGrad.addColorStop(0.5, 'rgba(0,0,0,0.58)');
    spineGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spineGrad;
    ctx.fillRect(236, 0, 40, 256);
    ctx.strokeStyle = '#c8a65a';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, 224, 228);
    ctx.strokeRect(274, 14, 224, 228);
    ctx.fillStyle = '#e2c278';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 34px "KaiTi", "STKaiti", serif';
    const titleChars = [...'仰师亭记'];
    titleChars.forEach((ch, idx) => ctx.fillText(ch, 462, 54 + idx * 46));
    ctx.font = '17px "KaiTi", "STKaiti", serif';
    const cols = ['根固木茂', '源浚流长', '师恩如海', '薪火相传', '敬文启慧', '泽被后学'];
    cols.forEach((line, ci) => {
      const lx = ci < 3 ? 412 - ci * 40 : 196 - (ci - 3) * 44;
      [...line].forEach((ch, ri) => ctx.fillText(ch, lx, 62 + ri * 38));
    });
  } else if (style === 'scholar_portrait') {
    // 040文学院门廊先贤黑白肖像纪念牌（256×256）
    ctx.fillStyle = '#2a2d30';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#3a3d40';
    ctx.fillRect(14, 14, 228, 178);
    ctx.fillStyle = '#c8c8c4';
    ctx.beginPath();
    ctx.arc(128, 86, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(128, 176, 68, 48, 0, Math.PI, 0, false);
    ctx.fill();
    ctx.strokeStyle = '#9aa0a4';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 240, 240);
    ctx.fillStyle = '#e8e8e2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 26px "KaiTi", "STKaiti", serif';
    ctx.fillText(text || '先贤纪念', 128, 222, 220);
  } else if (style === 'admin005_globe_relief') {
    // 005原总务楼西立面水泥灰地球与托举双翼浮雕（256×256 透明底）
    ctx.clearRect(0, 0, 256, 256);
    const drawRelief = (ox, oy, color, lw) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // 地球外圈与经纬线
      ctx.beginPath();
      ctx.arc(128, 102, 52, 0, Math.PI * 2);
      ctx.stroke();
      for (const rx of [16, 34]) {
        ctx.beginPath();
        ctx.ellipse(128, 102, rx, 52, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(76, 102);
      ctx.lineTo(180, 102);
      ctx.stroke();
      for (const dy of [-24, 24]) {
        ctx.beginPath();
        ctx.ellipse(128, 102 + dy, 46, 10, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 下方对称托举弧翼与立柱
      ctx.beginPath();
      ctx.moveTo(128, 158);
      ctx.lineTo(128, 208);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(118, 206);
      ctx.quadraticCurveTo(106, 172, 62, 148);
      ctx.quadraticCurveTo(96, 156, 120, 178);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(138, 206);
      ctx.quadraticCurveTo(150, 172, 194, 148);
      ctx.quadraticCurveTo(160, 156, 136, 178);
      ctx.stroke();
      ctx.restore();
    };
    drawRelief(2, 2, 'rgba(232, 229, 222, 0.45)', 7);
    drawRelief(-2, -2, 'rgba(72, 68, 62, 0.52)', 7);
    drawRelief(0, 0, 'rgba(138, 133, 126, 0.40)', 5);
  } else if (style === 'yzu_plate_005') {
    // 扬州大学瘦西湖校区 005 蓝白楼牌（256×160）
    ctx.fillStyle = '#e8edf5';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#1a458e';
    ctx.fillRect(6, 6, 160, 148);
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(166, 6, 84, 148);
    ctx.strokeStyle = '#1a458e';
    ctx.lineWidth = 3;
    ctx.strokeRect(166, 6, 84, 148);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 31px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('扬州大学', 86, 56, 144);
    ctx.font = 'bold 21px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('瘦西湖校区', 86, 108, 144);
    ctx.fillStyle = '#1a458e';
    ctx.font = 'bold 38px "Arial", sans-serif';
    ctx.fillText('005', 208, 68, 76);
    ctx.font = 'bold 17px "Microsoft YaHei", sans-serif';
    ctx.fillText('总务楼', 208, 118, 74);
  } else if (style === 'admin005_brass_plaque') {
    // 005 原总务楼门厅西南柱金色铜牌（256×160）
    const grad = ctx.createLinearGradient(0, 0, 256, 160);
    grad.addColorStop(0, '#d4b668');
    grad.addColorStop(0.5, '#c6a24e');
    grad.addColorStop(1, '#b28d3d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#5e4618';
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, 236, 140);
    ctx.fillStyle = '#5e4618';
    for (const [sx, sy] of [[22, 22], [234, 22], [22, 138], [234, 138]]) {
      ctx.beginPath();
      ctx.arc(sx, sy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#47330f';
    ctx.font = 'bold 30px "KaiTi", "STKaiti", serif';
    ctx.fillText('扬州大学', 128, 60, 212);
    ctx.font = 'bold 24px "KaiTi", "STKaiti", serif';
    ctx.fillText('瘦西湖校区后勤保障', 128, 108, 214);
  } else if (style === 'yzu_plate_hhc') {
    // 扬州大学荷花池校区蓝白楼号牌（text 格式："008|教师公寓"）
    const [code = '008', sub = ''] = String(text || '').split('|');
    ctx.fillStyle = '#e8edf5';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#18448c';
    ctx.fillRect(6, 6, 158, 148);
    ctx.fillStyle = '#f4f6f9';
    ctx.fillRect(164, 6, 86, 148);
    ctx.strokeStyle = '#18448c';
    ctx.lineWidth = 3;
    ctx.strokeRect(164, 6, 86, 148);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 31px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('扬州大学', 85, 56, 144);
    ctx.font = 'bold 21px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('荷花池校区', 85, 108, 144);
    ctx.fillStyle = '#18448c';
    ctx.font = 'bold 38px "Arial", sans-serif';
    ctx.fillText(code, 207, sub ? 66 : 82, 78);
    if (sub) {
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif';
      ctx.fillText(sub, 207, 118, 76);
    }
  } else if (style === 'hhc_gate_brass_h') {
    // 荷花池东门南柱横式拉丝黄铜校牌
    const grad = ctx.createLinearGradient(0, 0, 256, 160);
    grad.addColorStop(0, '#dfc06e');
    grad.addColorStop(0.5, '#caa044');
    grad.addColorStop(1, '#ae8330');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#5a3a14';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 240, 144);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#781d18';
    ctx.font = 'bold 46px "KaiTi", "STKaiti", serif';
    ctx.fillText('揚州大學', 128, 62, 214);
    ctx.fillStyle = '#3b2410';
    ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
    ctx.fillText('荷花池校区', 128, 116, 200);
  } else if (style === 'hhc_supermarket_yellow') {
    // 010教育超市 江苏省教育超市 NO.72 亮黄百叶门头（512×128）
    ctx.fillStyle = '#f0c419';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(130, 88, 0, 0.24)';
    for (let y = 10; y < 128; y += 12) ctx.fillRect(0, y, 512, 2);
    ctx.fillStyle = '#d93226';
    ctx.fillRect(0, 108, 512, 20);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#c81e1a';
    ctx.font = 'bold 44px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('江苏省 教育超市 扬州大学', 236, 48, 410);
    ctx.fillStyle = '#1b1d20';
    ctx.font = 'bold 28px "Arial", sans-serif';
    ctx.fillText('NO.72', 458, 52, 84);
    ctx.fillStyle = '#1f2328';
    ctx.font = 'bold 17px "Arial", sans-serif';
    ctx.fillText('JIANGSU SCHOOL SUPPLY SUPERMARKET', 256, 89, 460);
  } else if (style === 'hhc_shop_unicom') {
    // 010西端 中国联通 + 全网通手机卖场（512×128）
    ctx.fillStyle = '#f4f6f8';
    ctx.fillRect(0, 0, 240, 128);
    ctx.fillStyle = '#e85a1b';
    ctx.fillRect(240, 0, 272, 128);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1d3c78';
    ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
    ctx.fillText('全网通 手机卖场', 120, 50, 212);
    ctx.fillStyle = '#4c5664';
    ctx.font = 'bold 19px "Microsoft YaHei", sans-serif';
    ctx.fillText('扬大荷花池校区体验店', 120, 92, 212);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px "Microsoft YaHei", sans-serif';
    ctx.fillText('中国联通', 376, 52, 236);
    ctx.font = 'bold 24px "Arial", sans-serif';
    ctx.fillText('China Unicom', 376, 95, 228);
  } else if (style === 'hhc_shop_mobile') {
    // 010西中段 中国移动（512×128）
    ctx.fillStyle = '#0085d0';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#8cc63f';
    ctx.fillRect(0, 0, 118, 128);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px "Arial", sans-serif';
    ctx.fillText('and', 59, 64, 96);
    ctx.font = 'bold 52px "Microsoft YaHei", sans-serif';
    ctx.fillText('中国移动', 314, 52, 340);
    ctx.font = 'bold 24px "Arial", sans-serif';
    ctx.fillText('China Mobile', 314, 96, 320);
  } else if (style === 'hhc_shop_bq') {
    // 010东端 BQ Juice Bar 深棕百叶门头（512×128，保留兼容）
    ctx.fillStyle = '#3b2f2a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(18, 12, 10, 0.42)';
    for (let y = 10; y < 128; y += 12) ctx.fillRect(0, y, 512, 3);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2dca6';
    ctx.font = 'bold 48px "Arial", "Microsoft YaHei", sans-serif';
    ctx.fillText('BQ Juice Bar', 256, 48, 460);
    ctx.fillStyle = '#e8dfd0';
    ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
    ctx.fillText('鲜榨果汁 · 奶茶 · 咖啡 扬大店', 256, 94, 460);
  } else if (style === 'hhc_shop_telecom') {
    // 010西端 中国电信 5G（512×128，对照 2024 4K 航拍）
    ctx.fillStyle = '#1554a6';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#0d3f82';
    ctx.fillRect(0, 98, 512, 30);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 50px "Microsoft YaHei", sans-serif';
    ctx.fillText('中国电信', 200, 52, 260);
    ctx.fillStyle = '#e53935';
    ctx.font = 'bold 48px "Arial", sans-serif';
    ctx.fillText('5G', 392, 52, 120);
    ctx.fillStyle = '#dce8f8';
    ctx.font = 'bold 20px "Arial", sans-serif';
    ctx.fillText('CHINA TELECOM · 扬大荷花池', 256, 112, 460);
  } else if (style === 'hhc_shop_luckin') {
    // 010东端 瑞幸咖啡 luckin coffee（512×128，2024 现况黑蓝底白字小鹿标）
    ctx.fillStyle = '#101c3a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#1b2b52';
    ctx.fillRect(0, 96, 512, 32);
    ctx.fillStyle = '#eef2f7';
    ctx.beginPath();
    ctx.arc(82, 56, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#101c3a';
    ctx.font = 'bold 24px "Arial", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LK', 82, 58);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px "Arial", "Microsoft YaHei", sans-serif';
    ctx.fillText('luckin coffee', 292, 52, 340);
    ctx.fillStyle = '#c8d4e8';
    ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
    ctx.fillText('瑞幸咖啡 · 扬大荷花池校区店', 272, 111, 400);
  } else if (style === 'hhc_equip_navy') {
    // 019体育器材室 深藏蓝底白字长条门头（512×128，对照 BV1q 4K 52s）
    ctx.fillStyle = '#162f5a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#d4e0f0';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = '#e8eef7';
    ctx.beginPath();
    ctx.arc(68, 64, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#162f5a';
    ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('扬大', 68, 64);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px "Microsoft YaHei", sans-serif';
    ctx.fillText(text || '体育器材室', 302, 66, 360);
  } else if (style === 'hhc_canteen_jishi') {
    // 016中心食堂东南斜切墙 枣红底金白字「集食行乐」（512×128，对照 BV1q 4K 31s）
    ctx.fillStyle = '#7e1f26';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#e4be70';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe59c';
    ctx.font = 'bold 62px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
    ctx.fillText(text || '集 食 行 乐', 256, 54, 440);
    ctx.fillStyle = '#f5ebe0';
    ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
    ctx.fillText('扬大食堂欢迎您', 256, 102, 300);
  } else if (style === 'hhc_park_yechun') {
    // 荷花池公园 冶春茶社 黑底金字匾额（512×128）
    ctx.fillStyle = '#1a1c1e';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#d4a848';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 108);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f0ca68';
    ctx.font = 'bold 66px "KaiTi", "STKaiti", serif';
    ctx.fillText(text || '冶春茶社', 256, 66, 440);
  } else if (style === 'hhc_hotwater_vert') {
    // 011东栋 开水房 绿白竖向灯箱（128×384）
    ctx.fillStyle = '#f4f7f5';
    ctx.fillRect(0, 0, 128, 384);
    ctx.fillStyle = '#1d8a4e';
    ctx.fillRect(8, 8, 112, 368);
    ctx.fillStyle = '#f4f7f5';
    ctx.fillRect(16, 16, 96, 268);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#18723f';
    ctx.font = 'bold 64px "Microsoft YaHei", sans-serif';
    ['开', '水', '房'].forEach((ch, idx) => ctx.fillText(ch, 64, 68 + idx * 82, 86));
    ctx.fillStyle = '#e8f5ec';
    ctx.beginPath();
    ctx.arc(64, 332, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#18723f';
    ctx.fillRect(50, 322, 28, 22);
  } else if (style === 'hhc_ticket_blue') {
    // 运输中心办公楼 SE 二层 扬州大学票务中心 蓝白招牌（512×128）
    ctx.fillStyle = '#f3f6fb';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#1652a0';
    ctx.fillRect(0, 0, 512, 74);
    ctx.strokeStyle = '#1652a0';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 506, 122);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px "Microsoft YaHei", sans-serif';
    ctx.fillText('扬州大学票务中心', 256, 39, 468);
    ctx.fillStyle = '#164682';
    ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
    ctx.fillText('代办：火车票 汽车票 飞机票 旅游 · 大学南路84号', 256, 100, 480);
  } else if (style === 'gate_ccb_atm') {
    // 荷花池南门 建行自助银行门楣（512×112）
    ctx.fillStyle = '#244c8c';
    ctx.fillRect(0, 0, 512, 112);
    ctx.fillStyle = '#d4d9e2';
    ctx.fillRect(0, 92, 512, 20);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px "Microsoft YaHei", sans-serif';
    ctx.fillText('中国建设银行', 256, 36, 420);
    ctx.font = 'bold 21px "Arial", sans-serif';
    ctx.fillText('China Construction Bank  24h ATM', 256, 72, 460);
  } else if (style === 'hhc_sign_detour_vert') {
    // 荷花池南门 校外车辆绕行北门进出通道 蓝色竖牌（128×384）
    ctx.fillStyle = '#154c96';
    ctx.fillRect(0, 0, 128, 384);
    ctx.strokeStyle = '#eef4fc';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 112, 368);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
    const chars = ['校', '外', '车', '辆', '绕', '行', '北', '门', '通', '道'];
    chars.forEach((ch, idx) => ctx.fillText(ch, 64, 34 + idx * 35, 92));
  } else if (style === 'yzu_plate_whl') {
    // 扬州大学文汇路校区蓝白楼号牌（text 格式："007|国际实验楼" 或 "026"）
    const [code = '026', sub = ''] = String(text || '').split('|');
    ctx.fillStyle = '#e8edf5';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#18448c';
    ctx.fillRect(6, 6, 158, 148);
    ctx.fillStyle = '#f4f6f9';
    ctx.fillRect(164, 6, 86, 148);
    ctx.strokeStyle = '#18448c';
    ctx.lineWidth = 3;
    ctx.strokeRect(164, 6, 86, 148);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 31px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('扬州大学', 85, 56, 144);
    ctx.font = 'bold 21px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('文汇路校区', 85, 108, 144);
    ctx.fillStyle = '#18448c';
    ctx.font = 'bold 38px "Arial", sans-serif';
    ctx.fillText(code, 207, sub ? 66 : 82, 78);
    if (sub) {
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
      ctx.fillText(sub, 207, 118, 78);
    }
  } else if (style === 'whl_post_green') {
    // 003南门邮局 中国邮政 / 大学生邮路 深绿门头（512×128）
    ctx.fillStyle = '#18663a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#e8c448';
    ctx.fillRect(0, 112, 512, 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8f8f0';
    ctx.font = 'bold 46px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(text || '中国邮政 · 大学邮政局', 256, 56, 476);
  } else if (style === 'whl_kg_castle') {
    // 005幼儿园 翻新浅薄荷绿城堡门头（512×128）
    ctx.fillStyle = '#9cc9ac';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#eef7f0';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 120);
    const petals = ['#f26457', '#f7b731', '#45aaf2', '#a55eea', '#ff9f43'];
    petals.forEach((c, idx) => {
      const a = (idx / petals.length) * Math.PI * 2;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(68 + Math.cos(a) * 18, 64 + Math.sin(a) * 18, 12, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(68, 64, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(text || '扬州大学 第二幼儿园', 300, 56, 370);
    ctx.font = 'bold 16px "Arial", sans-serif';
    ctx.fillStyle = '#eef7f0';
    ctx.fillText('YANG DA YOU ER YUAN', 300, 96, 340);
  } else if (style === 'whl_lab_banner') {
    // 007国际联合实验楼 / 报告厅 / 文化交流中心 暖米石底深灰双语横额（512×128）
    const [zh = '农业与农产品安全国际合作联合实验室', en = 'Joint International Research Laboratory'] = String(text || '').split('|');
    ctx.fillStyle = '#d6c4ac';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#9c8a72';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 124);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2a2c30';
    ctx.font = 'bold 30px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(zh, 256, 50, 480);
    ctx.fillStyle = '#3f4247';
    ctx.font = 'bold 15px "Arial", sans-serif';
    ctx.fillText(en, 256, 94, 484);
  } else if (style === 'whl_supermarket_blue') {
    // 052底层 江苏省教育超市 扬州大学 NO:071 蓝白门头（512×128）
    ctx.fillStyle = '#1a5cb0';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#f5f8fc';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(106, 0);
    ctx.lineTo(74, 128);
    ctx.lineTo(0, 128);
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1a5cb0';
    ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
    ctx.fillText('教育超市', 46, 62, 74);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 38px "Microsoft YaHei", sans-serif';
    ctx.fillText('江苏省教育超市 · NO:071', 298, 52, 376);
    ctx.font = 'bold 17px "Arial", sans-serif';
    ctx.fillStyle = '#d8e8ff';
    ctx.fillText('JIANGSU SCHOOL SUPPLY SUPERMARKET', 298, 94, 372);
  } else if (style === 'whl_shop_telecom') {
    // 053底层 中国电信 天翼 surfing 白底绿条门头（512×128）
    ctx.fillStyle = '#f6f8f6';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#2a9d5c';
    ctx.fillRect(0, 98, 512, 30);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1854a8';
    ctx.font = 'bold 52px "Microsoft YaHei", sans-serif';
    ctx.fillText('天翼', 150, 52, 160);
    ctx.fillStyle = '#2a9d5c';
    ctx.font = 'bold 34px "Arial", sans-serif';
    ctx.fillText('surfing', 330, 52, 220);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px "Microsoft YaHei", sans-serif';
    ctx.fillText('中国电信 · 扬州大学文汇路营业厅', 256, 113, 468);
  } else if (style === 'whl_dairy_bar') {
    // 071牛奶加工厂东侧 扬大康行乳业鲜奶吧 墨绿黄框门头（512×128）
    ctx.fillStyle = '#1b5e36';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#f2c938';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.fillStyle = '#f2c938';
    ctx.fillRect(4, 86, 504, 38);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px "Microsoft YaHei", sans-serif';
    ctx.fillText('扬大康行乳业 鲜奶吧', 256, 48, 468);
    ctx.fillStyle = '#1b3d24';
    ctx.font = 'bold 21px "Microsoft YaHei", sans-serif';
    ctx.fillText('大学北路店 · 订奶热线 88787878', 256, 105, 468);
  } else if (style === 'whl_dairy_rooftop') {
    // 071牛奶加工厂屋顶桁架广告牌 扬农·扬大乳业（512×128）
    ctx.fillStyle = '#e6eaec';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#2c6896';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1b5e36';
    ctx.font = 'bold 54px "Microsoft YaHei", sans-serif';
    ctx.fillText('扬农 · 扬大乳业', 256, 66, 468);
  } else if (style === 'whl_shop_youyou') {
    // 071西缘 悠优 奶茶鸡排汉堡 暖棕金底（512×128）
    ctx.fillStyle = '#8c6239';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#e6c57a';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#c42e24';
    ctx.lineWidth = 5;
    ctx.font = 'bold 54px "Microsoft YaHei", sans-serif';
    ctx.strokeText('悠优', 148, 64, 160);
    ctx.fillStyle = '#fff5dc';
    ctx.fillText('悠优', 148, 64, 160);
    ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#f8e6b8';
    ctx.fillText('奶茶 · 鸡排汉堡', 352, 66, 260);
  } else if (style === 'whl_shop_meite') {
    // 071西缘 美特茶饮 深灰百叶底+天蓝发光字+橙圆徽（512×128）
    ctx.fillStyle = '#464b52';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(20, 22, 26, 0.36)';
    for (let y = 10; y < 128; y += 12) ctx.fillRect(0, y, 512, 3);
    ctx.fillStyle = '#f08228';
    ctx.beginPath();
    ctx.arc(96, 64, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(82, 52, 28, 28);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#5ac8fa';
    ctx.font = 'bold 56px "Microsoft YaHei", sans-serif';
    ctx.fillText('美特茶饮', 306, 64, 330);
  } else if (style === 'whl_led_red') {
    // 文汇路南门岗亭红字LED欢迎牌（512×128）
    ctx.fillStyle = '#141416';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#383c42';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 506, 122);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ff3830';
    ctx.font = 'bold 38px "Microsoft YaHei", sans-serif';
    ctx.fillText(text || '扬州大学 欢迎您！来宾登记', 256, 64, 476);
  } else if (style === 'whl_vertical_white') {
    // 025测试中心楼 门柱白底黑边竖牌（128×384）
    const chars = [...String(text || '扬州大学测试中心')];
    ctx.fillStyle = '#f6f7f8';
    ctx.fillRect(0, 0, 128, 384);
    ctx.strokeStyle = '#1e2836';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 116, 372);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1b222c';
    const step = (384 - 44) / Math.max(1, chars.length);
    const fs = Math.min(44, Math.max(18, Math.floor(step * 0.84)));
    ctx.font = `bold ${fs}px "Microsoft YaHei", "SimHei", sans-serif`;
    chars.forEach((ch, idx) => ctx.fillText(ch, 64, 22 + step * (idx + 0.5), 96));
  } else if (style === 'whl_hort_banner') {
    // 010植保楼（园艺与植物保护学院）暖米石额枋深绿大字双语门额（512×128）
    const [zh = '园艺与植物保护学院', en = 'College of Horticulture & Plant Protection'] = String(text || '').split('|');
    ctx.fillStyle = '#e8e0cc';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#b2a68c';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 124);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1c5434';
    ctx.font = 'bold 44px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(zh, 256, 52, 476);
    ctx.fillStyle = '#3d4240';
    ctx.font = 'bold 16px "Arial", sans-serif';
    ctx.fillText(en, 256, 98, 480);
  } else if (style === 'whl_daihong_bridge') {
    // 黛黉桥额（高对比暖象牙底 + 深褐金双框 + 浓墨楷书，左=黉 右=黛，512×160）
    ctx.fillStyle = '#f6f2e4';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#3a342c';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.strokeStyle = '#9c783c';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, 484, 100);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#181410';
    ctx.font = 'bold 88px "KaiTi", "STKaiti", "Songti SC", serif';
    ctx.fillText('黉  黛', 256, 66, 430);
  } else if (style === 'whl_i_love_dk') {
    // 028动科楼门前「I ♥ 动科」落地标牌（512×128）
    ctx.fillStyle = '#f4f5f4';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#c8ccce';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, 506, 122);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#242c34';
    ctx.font = 'bold 84px "Arial", sans-serif';
    ctx.fillText('I', 110, 68);
    ctx.fillStyle = '#d63030';
    ctx.font = 'bold 84px "Microsoft YaHei", sans-serif';
    ctx.fillText('♥', 214, 66);
    ctx.fillStyle = '#242c34';
    ctx.font = 'bold 74px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('动 科', 368, 66);
  } else if (style === 'whl_dorm_garden_sign') {
    // 北区宿舍中心绿地白字立牌（512×128）
    ctx.fillStyle = '#2f3a36';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#dfe6e2';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5f7f5';
    ctx.font = 'bold 46px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(text || '文汇路校区学生公寓', 256, 64, 468);
  } else if (style === 'yzj_gold_header') {
    // 扬子津 010/020/013/015 透明底立体暖金字门楣（512×128，提升暗影区可读性）
    ctx.clearRect(0, 0, 512, 128);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = String(text || '扬州大学');
    const fs = label.length >= 10 ? 38 : label.length >= 6 ? 56 : 74;
    ctx.font = `bold ${fs}px "KaiTi", "STKaiti", "Microsoft YaHei", serif`;
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(58, 36, 8, 0.85)';
    ctx.strokeText(label, 256, 68, 488);
    ctx.fillStyle = '#e8c458';
    ctx.fillText(label, 256, 66, 488);
    ctx.fillStyle = 'rgba(255, 240, 176, 0.55)';
    ctx.fillText(label, 255, 64, 488);
  } else if (style === 'yzj_charcoal_header') {
    // 扬子津 010博学楼屋顶灰白女儿墙深灰金属立体大字（512×128，透明底）
    ctx.clearRect(0, 0, 512, 128);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = String(text || '信息工程学院');
    ctx.font = 'bold 58px "KaiTi", "STKaiti", "FangSong", "Microsoft YaHei", serif';
    ctx.fillStyle = 'rgba(30, 34, 38, 0.25)';
    ctx.fillText(label, 258, 69, 488);
    ctx.fillStyle = '#363b40';
    ctx.fillText(label, 256, 66, 488);
  } else if (style === 'yzj_emerald_header') {
    // 扬子津 006学行楼 透明底翠绿立体字（512×128）
    ctx.clearRect(0, 0, 512, 128);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 44px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(245, 248, 244, 0.90)';
    ctx.strokeText(text || '环境科学与工程学院', 256, 66, 488);
    ctx.fillStyle = '#1d8a56';
    ctx.fillText(text || '环境科学与工程学院', 256, 66, 488);
  } else if (style === 'yzj_qinyuan_badge') {
    // 扬子津 031-034沁苑 山墙浅蓝灰圆楼号徽章（256×256 透明底）
    ctx.clearRect(0, 0, 256, 256);
    ctx.beginPath();
    ctx.arc(128, 128, 112, 0, Math.PI * 2);
    ctx.fillStyle = '#96a5b0';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#eceef0';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(128, 128, 96, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8faf8';
    ctx.font = 'bold 84px "Arial", "Microsoft YaHei", sans-serif';
    ctx.fillText(text || '1', 128, 132, 180);
  } else if (style === 'yzj_green_nursery') {
    // 扬子津 033/040 深翠绿底白字创业苗圃门头（512×128）
    ctx.fillStyle = '#26684a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#eef4f0';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, 502, 118);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f6faf7';
    ctx.font = 'bold 34px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(text || '扬州大学大学生创业苗圃', 256, 66, 474);
  } else if (style === 'yzj_express_blue') {
    // 扬子津 029 快递服务中心深蓝底白字牌（512×128）
    ctx.fillStyle = '#2a5ca8';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#e8f0fc';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, 502, 118);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 38px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(text || '扬子津校区 快递服务中心', 256, 66, 472);
  } else if (style === 'transparent_gold_horiz') {
    // 透明底横向鎏金立体字（用于 敦行楼 / 招生就业办公室 / 乒乓馆 等）
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(42, 24, 4, 0.72)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.font = 'bold 74px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
    ctx.strokeStyle = '#6b470c';
    ctx.lineWidth = 4;
    ctx.strokeText(text || '', 256, 66, 480);
    ctx.fillStyle = '#e5bd4a';
    ctx.fillText(text || '', 256, 66, 480);
  } else if (style === 'jyb_canteen_grad') {
    // 江阳路北 038食堂：橙红至淡紫渐变底白字招牌（512×128）
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, '#d95838');
    grad.addColorStop(0.55, '#c45a68');
    grad.addColorStop(1, '#9872a8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, 502, 118);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fffdf8';
    ctx.font = 'bold 54px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(text || '路北校区学生餐厅', 256, 66, 468);
  } else if (style === 'jyb_canteen_vert') {
    // 竖向红底黄字“学生餐厅”灯箱（128×384）
    ctx.fillStyle = '#b82824';
    ctx.fillRect(0, 0, 128, 384);
    ctx.strokeStyle = '#f2d06b';
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, 116, 372);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe378';
    ctx.font = 'bold 62px "Microsoft YaHei", "PingFang SC", sans-serif';
    const chars = [...String(text || '学生餐厅')];
    const step = 300 / Math.max(1, chars.length);
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, 64, 42 + step * (idx + 0.5));
    });
  } else if (style === 'jyb_north_bronze') {
    // 江阳路北校区北门：深咖古铜色校名墙 + 烫金字（512×128，支持 "|" 分行）
    const parts = String(text || '扬州大学|江阳路北校区').split('|');
    ctx.fillStyle = '#3b2d22';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#b89452';
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e5c46a';
    ctx.font = 'bold 58px "KaiTi", "STKaiti", "Songti SC", serif';
    ctx.fillText(parts[0] || '扬州大学', 256, parts[1] ? 46 : 64, 460);
    if (parts[1]) {
      ctx.font = 'bold 26px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillStyle = '#d4b36a';
      ctx.fillText(parts[1], 256, 94, 440);
    }
  } else if (style === 'yzj_calligraphy_plaque') {
    // 朗月湖书法雕塑黑石基座淡金铭文（512×128，高清晰副标）
    ctx.fillStyle = '#1f2221';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = 'rgba(214, 190, 120, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 500, 116);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#dfc474';
    ctx.font = 'bold 48px "KaiTi", "STKaiti", serif';
    ctx.fillText(text || '善  水', 256, 36, 360);
    ctx.fillStyle = '#cbb36d';
    ctx.font = 'bold 22px "KaiTi", "STKaiti", "Songti SC", serif';
    ctx.fillText('上善若水 · 扬州大学校友会敬赠', 256, 88, 476);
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

// 粗颗粒水洗花岗岩（用于江阳路北雕塑鼓座与风帆基座，强化近景椒盐骨料颗粒感）
export function getCoarseGraniteTexture() {
  const key = 'jyb:coarse_granite_v1';
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#99968e';
  ctx.fillRect(0, 0, 256, 256);
  const rand = makeSeededRand(20261224);
  for (let i = 0; i < 2400; i += 1) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 1.1 + rand() * 2.4;
    const pick = rand();
    ctx.fillStyle = pick < 0.36 ? '#414446' : pick < 0.68 ? '#6d6b64' : pick < 0.90 ? '#d8d4ca' : '#aba69a';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.68 + rand() * 0.45), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = configureTexture(canvas, { repeatX: 2.5, repeatY: 1.0, srgb: true });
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
    ctx.shadowColor = 'rgba(54, 38, 12, 0.65)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 3;
    // 浅色景石上用深色刻槽描边托住暖金填色，避免金字在白亮石面上发飘看不清
    ctx.strokeStyle = '#3d2910';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.strokeText(title || '立 自 苦 堅', canvas.width / 2, canvas.height * 0.5, 450);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#e2ab36';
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

// 瓦面屋顶共享凹凸 + 粗糙度贴图（Poly Haven CC0 clay_roof_tiles_02.webp）
export function getRoofPBRMaps() {
  if (textureCache.has('roofPbr')) return textureCache.get('roofPbr');
  const res = {
    bumpMap: loadStaticPbrTexture('./assets/textures/roof_bump.webp', { repeatX: 4, repeatY: 4, srgb: false }),
    normalMap: loadStaticPbrTexture('./assets/textures/pbr/roof_clay_nor.webp', { repeatX: 4, repeatY: 4, srgb: false }),
    roughnessMap: loadStaticPbrTexture('./assets/textures/roof_rough.webp', { repeatX: 4, repeatY: 4, srgb: false }),
  };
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

// 石材广场地砖凹凸与粗糙度贴图（Poly Haven CC0 concrete_pavement_02.webp）
export function getPlazaPBRMaps() {
  if (textureCache.has('plazaPbr')) return textureCache.get('plazaPbr');
  const res = {
    bumpMap: loadStaticPbrTexture('./assets/textures/plaza_bump.webp', { repeatX: 1, repeatY: 1, srgb: false }),
    normalMap: loadStaticPbrTexture('./assets/textures/pbr/paving_nor.webp', { repeatX: 1, repeatY: 1, srgb: false }),
    roughnessMap: loadStaticPbrTexture('./assets/textures/plaza_rough.webp', { repeatX: 1, repeatY: 1, srgb: false }),
  };
  textureCache.set('plazaPbr', res);
  return res;
}

// 花岗岩/石砌墙面凹凸贴图（Poly Haven CC0 concrete_wall_005.webp）
export function getStoneBumpMap() {
  return loadStaticPbrTexture('./assets/textures/stone_bump.webp', { repeatX: 1, repeatY: 1, srgb: false });
}

// 沥青路面颗粒凹凸贴图（Poly Haven CC0 asphalt_02.webp / concrete_pavement_02.webp）
export function getRoadBumpMap(kind = 'main') {
  return loadStaticPbrTexture(
    kind === 'footway' ? './assets/textures/plaza_bump.webp' : './assets/textures/asphalt_bump.webp',
    { repeatX: 1, repeatY: 1, srgb: false }
  );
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

// 确定性伪随机（用于江阳路北雕塑马赛克拼片与鹅卵石铺装贴图）
function makeSeededRand(seedInit = 20261223) {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 碎瓷片马赛克填缝叠加（trencadís 釉面陶瓷块明暗微扰与浅灰填缝）
function drawMosaicOverlay(ctx, size, cellStep, rand, groutAlpha = 0.46) {
  ctx.save();
  for (let y = 0; y < size; y += cellStep) {
    for (let x = 0; x < size; x += cellStep) {
      const jx = (rand() - 0.5) * cellStep * 0.28;
      const jy = (rand() - 0.5) * cellStep * 0.28;
      const w = cellStep * (0.86 + rand() * 0.22);
      const h = cellStep * (0.86 + rand() * 0.22);
      const bright = rand() > 0.5;
      ctx.fillStyle = bright
        ? `rgba(255,255,255,${(0.03 + rand() * 0.08).toFixed(3)})`
        : `rgba(18,22,26,${(0.03 + rand() * 0.09).toFixed(3)})`;
      ctx.fillRect(x + jx, y + jy, w, h);
    }
  }
  ctx.strokeStyle = `rgba(218,220,214,${groutAlpha})`;
  ctx.lineWidth = Math.max(1.0, cellStep * 0.09);
  for (let g = 0; g <= size; g += cellStep) {
    ctx.beginPath();
    for (let t = 0; t <= size; t += cellStep * 2) {
      const off = (rand() - 0.5) * cellStep * 0.22;
      if (t === 0) ctx.moveTo(g + off, t);
      else ctx.lineTo(g + off, t);
    }
    ctx.stroke();
    ctx.beginPath();
    for (let t = 0; t <= size; t += cellStep * 2) {
      const off = (rand() - 0.5) * cellStep * 0.22;
      if (t === 0) ctx.moveTo(t, g + off);
      else ctx.lineTo(t, g + off);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// 江阳路北小广场：巨型彩色马赛克直角三角风帆碑纹理（对照 PANO_20261223_085237.jpg & IMG_20261223_085340.jpg）
// 画布按真实宽高比 4.50 : 8.30（640 × 1180）绘制，保证 5 枚分裂圆 1:1 正圆、碎瓷片正方不拉长。
// UV 约定：u=0 东侧 90° 竖直直角边，u=1 西侧底角尖端；v=0 底边，v=1 顶角尖端（Canvas y 向下翻转）。
export function getJybMosaicSailTexture() {
  const key = 'jyb:mosaic_sail_v2';
  if (textureCache.has(key)) return textureCache.get(key);
  const W = 640;
  const H = 1180;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const px = (u) => u * W;
  const py = (v) => (1 - v) * H;
  const poly = (pts, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    pts.forEach(([u, v], i) => {
      if (i === 0) ctx.moveTo(px(u), py(v));
      else ctx.lineTo(px(u), py(v));
    });
    ctx.closePath();
    ctx.fill();
  };
  // 按像素等径画正圆（rPx 以画布宽度 W 归一化，xy 均按同一像素半径绘制）
  const splitCircle = (u, v, rU, cA, cB, mode = 'lr') => {
    const cx = px(u);
    const cy = py(v);
    const r = rU * W;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    if (mode === 'lr') {
      ctx.fillStyle = cA;
      ctx.fillRect(cx - r, cy - r, r, r * 2);
      ctx.fillStyle = cB;
      ctx.fillRect(cx, cy - r, r, r * 2);
    } else if (mode === 'quad') {
      ctx.fillStyle = cA;
      ctx.fillRect(cx - r, cy - r, r, r);
      ctx.fillRect(cx, cy, r, r);
      ctx.fillStyle = cB;
      ctx.fillRect(cx, cy - r, r, r);
      ctx.fillRect(cx - r, cy, r, r);
    } else if (mode === 'diag') {
      ctx.fillStyle = cA;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.fillStyle = cB;
      ctx.beginPath();
      ctx.moveTo(cx - r, cy + r);
      ctx.lineTo(cx + r, cy + r);
      ctx.lineTo(cx + r, cy - r);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  const RED = '#a8342c';
  const BLUE = '#244a96';
  const GOLD = '#d6aa2e';
  const ORANGE = '#d97c2b';
  const PALE = '#c6d1cc';
  const SAGE = '#98aba2';
  const CHAR = '#252729';
  const GREEN = '#2a573a';

  ctx.fillStyle = PALE;
  ctx.fillRect(0, 0, W, H);

  // 底层大区块 v = 0.00..0.19
  poly([[0, 0], [0.34, 0], [0.34, 0.19], [0, 0.19]], RED);
  poly([[0.34, 0], [0.66, 0], [0.63, 0.19], [0.34, 0.19]], BLUE);
  poly([[0.66, 0], [1.05, 0], [1.05, 0.22], [0.63, 0.19]], GOLD);
  poly([[0.62, 0], [0.66, 0], [0.64, 0.19], [0.61, 0.19]], PALE);

  // 中下细横带 v = 0.19..0.265
  poly([[0, 0.19], [0.14, 0.19], [0.14, 0.265], [0, 0.265]], CHAR);
  poly([[0.14, 0.19], [0.34, 0.19], [0.34, 0.232], [0.14, 0.232]], '#c89a40');
  poly([[0.14, 0.232], [0.34, 0.232], [0.34, 0.265], [0.14, 0.265]], '#b6c0ba');
  poly([[0.34, 0.19], [0.62, 0.19], [0.62, 0.232], [0.34, 0.232]], ORANGE);
  poly([[0.34, 0.232], [0.62, 0.232], [0.62, 0.265], [0.34, 0.265]], SAGE);
  poly([[0.62, 0.19], [0.95, 0.19], [0.95, 0.232], [0.62, 0.232]], CHAR);
  poly([[0.62, 0.232], [0.95, 0.232], [0.95, 0.265], [0.62, 0.265]], GREEN);

  // 中部斜线强切割视觉主区 v = 0.265..0.61（对照 085340 动态斜三角蓝/红/黄构成）
  poly([[0, 0.265], [0.18, 0.265], [0.02, 0.42], [0, 0.36]], GOLD);
  poly([[0, 0.36], [0.09, 0.38], [0.17, 0.61], [0, 0.61]], RED);
  poly([[0.12, 0.265], [0.34, 0.265], [0.34, 0.61], [0.08, 0.61]], BLUE);
  poly([[0.34, 0.265], [0.62, 0.265], [0.46, 0.61], [0.34, 0.61]], RED);
  poly([[0.58, 0.265], [0.95, 0.265], [0.95, 0.38], [0.54, 0.38]], '#b5c5c0');
  poly([[0.52, 0.38], [0.95, 0.38], [0.95, 0.58], [0.42, 0.58]], GOLD);
  poly([[0.39, 0.57], [0.95, 0.57], [0.95, 0.625], [0.35, 0.625]], '#2d5e48');

  // 上部衔接区 v = 0.61..0.70
  poly([[0, 0.61], [0.25, 0.61], [0.10, 0.70], [0, 0.70]], GOLD);
  poly([[0.09, 0.61], [0.29, 0.61], [0.22, 0.70], [0.02, 0.70]], RED);
  poly([[0.22, 0.61], [0.95, 0.61], [0.95, 0.70], [0.15, 0.70]], '#b8c6c2');

  // 上部蓝红斜分 v = 0.70..0.84
  poly([[0, 0.70], [0.34, 0.70], [0.04, 0.84], [0, 0.84]], BLUE);
  poly([[0.12, 0.70], [0.55, 0.70], [0.55, 0.84], [0.01, 0.84]], RED);

  // 尖顶条带 v = 0.84..1.00
  poly([[0, 0.84], [0.45, 0.84], [0.45, 0.89], [0, 0.89]], GOLD);
  poly([[0, 0.89], [0.45, 0.89], [0.45, 0.95], [0, 0.95]], RED);
  poly([[0, 0.95], [0.45, 0.95], [0.45, 1.0], [0, 1.0]], '#b3bfc0');

  // 5 枚 1:1 正圆分裂圆
  splitCircle(0.34, 0.095, 0.088, '#cfd6d4', RED, 'lr');
  splitCircle(0.34, 0.232, 0.068, RED, '#cfd6d4', 'quad');
  splitCircle(0.34, 0.370, 0.086, RED, PALE, 'lr');
  splitCircle(0.34, 0.490, 0.086, RED, PALE, 'lr');
  splitCircle(0.11, 0.768, 0.062, RED, PALE, 'diag');

  // 细腻碎瓷片马赛克叠加与浅灰柔和填缝（方砖比例，避免粗黑卫浴砖感）
  const rand = makeSeededRand(20261223);
  const cell = 10;
  ctx.save();
  for (let y = 0; y < H; y += cell) {
    for (let x = 0; x < W; x += cell) {
      const bright = rand() > 0.5;
      ctx.fillStyle = bright
        ? `rgba(255,255,255,${(0.03 + rand() * 0.09).toFixed(3)})`
        : `rgba(18,22,26,${(0.03 + rand() * 0.09).toFixed(3)})`;
      ctx.fillRect(x, y, cell, cell);
    }
  }
  ctx.strokeStyle = 'rgba(222,224,218,0.34)';
  ctx.lineWidth = 0.9;
  for (let gx = 0; gx <= W; gx += cell) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 0; gy <= H; gy += cell) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }
  ctx.restore();

  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 江阳路北小广场：5 座外围小型马赛克雕塑专用贴图（按真实几何宽高比建画布，杜绝圆点压扁）
export function getJybSatelliteMosaicTexture(variant = 'ne_tall') {
  const key = `jyb:sat_mosaic_v2:${variant}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const dims = {
    ne_tall: [512, 576],
    ne_low: [768, 320],
    se_pyr: [512, 460],
    south_bw: [768, 480],
    west_fin: [600, 420],
  };
  const [W, H] = dims[variant] || [512, 512];
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const px = (u) => u * W;
  const py = (v) => (1 - v) * H;
  const poly = (pts, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    pts.forEach(([u, v], i) => {
      if (i === 0) ctx.moveTo(px(u), py(v));
      else ctx.lineTo(px(u), py(v));
    });
    ctx.closePath();
    ctx.fill();
  };
  const splitDot = (u, v, rU, cA, cB) => {
    const cx = px(u);
    const cy = py(v);
    const r = rU * Math.min(W, H);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = cA;
    ctx.fillRect(cx - r, cy - r, r, r * 2);
    ctx.fillStyle = cB;
    ctx.fillRect(cx, cy - r, r, r * 2);
    ctx.restore();
  };

  if (variant === 'ne_tall') {
    ctx.fillStyle = '#2d7d4a';
    ctx.fillRect(0, 0, W, H);
    poly([[0, 0], [0.36, 0], [0.22, 0.34], [0, 0.34]], '#d9b42c');
    poly([[0, 0.34], [1, 0.34], [1, 0.42], [0, 0.42]], '#244a96');
    poly([[0.12, 0.42], [0.92, 0.42], [0.5, 0.80]], '#e0b730');
    poly([[0, 0.42], [0.46, 0.82], [0, 1]], '#244a96');
    poly([[0.46, 0.72], [1, 0.42], [1, 1], [0.46, 1]], '#b6392e');
    splitDot(0.32, 0.56, 0.11, '#b6392e', '#ebe9e1');
  } else if (variant === 'ne_low') {
    ctx.fillStyle = '#234c9a';
    ctx.fillRect(0, 0, W, H);
    poly([[0, 0], [0.45, 0], [0.22, 0.42], [0, 0.42]], '#a62f2a');
    poly([[0.45, 0], [1, 0], [1, 0.32], [0.22, 0.42]], '#234c9a');
    poly([[0, 0.42], [0.95, 0.28], [0.75, 0.62], [0, 0.62]], '#e0b730');
    poly([[0, 0.62], [0.72, 0.62], [0.35, 0.88], [0, 0.88]], '#b6392e');
    poly([[0, 0.88], [1, 0.30], [1, 1], [0, 1]], '#e4e2d8');
    splitDot(0.28, 0.50, 0.15, '#222428', '#efede7');
  } else if (variant === 'se_pyr') {
    ctx.fillStyle = '#244a96';
    ctx.fillRect(0, 0, W, H);
    poly([[0, 0], [0.35, 0], [0.22, 0.42], [0, 0.38]], '#d8ad2e');
    poly([[0.65, 0], [1, 0], [1, 0.40], [0.75, 0.36]], '#d8ad2e');
    poly([[0.22, 0.38], [0.78, 0.36], [0.5, 0.88]], '#c4452d');
    poly([[0, 0.68], [0.45, 0.62], [0.5, 1], [0, 1]], '#e4e2d8');
    splitDot(0.5, 0.50, 0.11, '#d8ad2e', '#244a96');
  } else if (variant === 'south_bw') {
    const stripes = [
      [0.0, 0.18, '#2b2d30'],
      [0.18, 0.34, '#e6e4dc'],
      [0.34, 0.52, '#2b2d30'],
      [0.52, 0.68, '#e6e4dc'],
      [0.68, 0.84, '#2b2d30'],
      [0.84, 1.0, '#e6e4dc'],
    ];
    for (const [v0, v1, col] of stripes) {
      poly([[0, v0], [1, v0 + 0.03], [1, v1 + 0.03], [0, v1]], col);
    }
    const dots = [
      [0.14, 0.16, 0.095, '#e2b932'],
      [0.42, 0.25, 0.088, '#b83a30'],
      [0.66, 0.18, 0.078, '#2a54a0'],
      [0.20, 0.44, 0.092, '#e2b932'],
      [0.48, 0.48, 0.082, '#a2a7a4'],
      [0.14, 0.68, 0.088, '#e2b932'],
      [0.28, 0.80, 0.070, '#2a54a0'],
    ];
    for (const [u, v, rF, col] of dots) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px(u), py(v), rF * H, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // west_fin：浅薄荷白宽边 + 风化灰绿/浅白/赭黄几何拼片
    ctx.fillStyle = '#c7d5cc';
    ctx.fillRect(0, 0, W, H);
    poly([[0.10, 0.10], [0.88, 0.10], [0.82, 0.86], [0.10, 0.86]], '#6f8779');
    poly([[0.10, 0.10], [0.55, 0.10], [0.35, 0.56], [0.10, 0.44]], '#d2d6d0');
    poly([[0.36, 0.22], [0.82, 0.14], [0.68, 0.58]], '#bda76a');
    poly([[0.16, 0.52], [0.68, 0.58], [0.50, 0.84], [0.16, 0.78]], '#8ea396');
  }

  const rand = makeSeededRand(variant.length * 997 + 131);
  const cell = 10;
  ctx.save();
  for (let y = 0; y < H; y += cell) {
    for (let x = 0; x < W; x += cell) {
      ctx.fillStyle = rand() > 0.5
        ? `rgba(255,255,255,${(0.02 + rand() * 0.07).toFixed(3)})`
        : `rgba(18,22,26,${(0.02 + rand() * 0.07).toFixed(3)})`;
      ctx.fillRect(x, y, cell, cell);
    }
  }
  ctx.strokeStyle = 'rgba(220,222,216,0.28)';
  ctx.lineWidth = 0.8;
  for (let gx = 0; gx <= W; gx += cell) {
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
  }
  for (let gy = 0; gy <= H; gy += cell) {
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
  }
  ctx.restore();
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 江阳路北小广场：细腻水洗杂色卵石地坪贴图（可平铺）
export function getPebblePlazaTexture() {
  const key = 'jyb:pebble_plaza_v2';
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8b8a83';
  ctx.fillRect(0, 0, S, S);

  const rand = makeSeededRand(77213);
  const palette = ['#d4cfc2', '#b9ae98', '#a3a5a1', '#828582', '#656869', '#45484a', '#a1927a'];
  for (let i = 0; i < 2400; i += 1) {
    const cx = rand() * S;
    const cy = rand() * S;
    const rx = 2.2 + rand() * 3.0;
    const ry = 1.9 + rand() * 2.5;
    const ang = rand() * Math.PI;
    const col = palette[Math.floor(rand() * palette.length)];
    for (const ox of [-S, 0, S]) {
      if (cx + ox + rx < 0 || cx + ox - rx > S) continue;
      for (const oy of [-S, 0, S]) {
        if (cy + oy + ry < 0 || cy + oy - ry > S) continue;
        ctx.save();
        ctx.translate(cx + ox, cy + oy);
        ctx.rotate(ang);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.ellipse(-rx * 0.28, -ry * 0.28, rx * 0.36, ry * 0.30, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  textureCache.set(key, tex);
  return tex;
}

// 江阳路北小广场：高分辨率圆角胶囊形深宝蓝池沿警示牌（透明圆角）
export function getBluePoolWarningTexture(variant = 'water') {
  const key = `jyb:pool_warn_v2:${variant}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const drawRoundRect = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
  drawRoundRect(6, 6, W - 12, H - 12, 84);
  ctx.fillStyle = '#154292';
  ctx.fill();
  ctx.strokeStyle = '#f5f8fc';
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.save();
  ctx.translate(108, 128);
  ctx.fillStyle = '#f6f8fc';
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c82a2a';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-30, -30);
  ctx.lineTo(30, 30);
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
  ctx.fillText('温馨提示', 318, 62);
  ctx.font = 'bold 54px "Microsoft YaHei", "SimHei", sans-serif';
  if (variant === 'pipe') {
    ctx.fillText('水管易堵', 318, 128);
    ctx.fillText('勿抛杂物', 318, 192);
  } else {
    ctx.fillText('景观水域', 318, 128);
    ctx.fillText('请勿嬉水', 318, 192);
  }

  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 江阳路北小广场：深棕双腿草坪提示牌面板纹理
export function getNoticeBoardSmallTexture() {
  const key = 'jyb:notice_small_v1';
  if (textureCache.has(key)) return textureCache.get(key);
  const W = 256;
  const H = 320;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#47362b';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#c8bca6';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.fillStyle = '#ebe4d6';
  ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('温馨提示', W * 0.5, 62);
  ctx.strokeStyle = '#a8967d';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(32, 82); ctx.lineTo(W - 32, 82); ctx.stroke();
  ctx.font = '20px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#dfd7c6';
  ['爱护校园绿化', '请勿踩踏草坪', '勿向水池抛物', '文明游园休憩'].forEach((line, i) => {
    ctx.fillText(line, W * 0.5, 130 + i * 44);
  });
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 江阳路北小广场：木栅栏水泵设备箱竖条木板纹理
export function getWoodSlatBoxTexture() {
  const key = 'jyb:wood_slat_box_v1';
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#524231';
  ctx.fillRect(0, 0, S, S);
  const slats = 8;
  const step = S / slats;
  const rand = makeSeededRand(99104);
  for (let i = 0; i < slats; i += 1) {
    const shade = Math.round(145 + rand() * 32);
    ctx.fillStyle = `rgb(${shade}, ${Math.round(shade * 0.80)}, ${Math.round(shade * 0.56)})`;
    ctx.fillRect(i * step + 3, 0, step - 6, S);
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  textureCache.set(key, tex);
  return tex;
}

// 瘦西湖 025食堂：平滑淡青绿/灰蓝建筑玻璃贴图（带柔和天空斜反光与极细银框，杜绝粗黑泳池砖感）
export function getSmoothCanteenGlassTexture(tintHex = '#6d9b8b') {
  const key = `sx:smooth_glass:${tintHex}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0.0, tintHex);
  g.addColorStop(0.32, '#8fb4aa');
  g.addColorStop(0.62, tintHex);
  g.addColorStop(1.0, '#44635c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  // 柔和天空反光斜带
  ctx.fillStyle = 'rgba(232,244,242,0.16)';
  ctx.beginPath();
  ctx.moveTo(S * 0.15, 0);
  ctx.lineTo(S * 0.42, 0);
  ctx.lineTo(0, S * 0.55);
  ctx.lineTo(0, S * 0.25);
  ctx.closePath();
  ctx.fill();
  // 极细银灰分割线
  ctx.strokeStyle = 'rgba(220,226,224,0.38)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, S - 2, S - 2);
  ctx.beginPath();
  ctx.moveTo(S * 0.5, 0); ctx.lineTo(S * 0.5, S);
  ctx.moveTo(0, S * 0.5); ctx.lineTo(S, S * 0.5);
  ctx.stroke();
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 平滑干挂石材/清水混凝土分格板贴图（零波点噪声，微弱板面色差 + 纤细板缝）
export function getSmoothPanelTexture(baseHex = '#cfd4da', seamHex = '#a6acb4', { cols = 4, rows = 4, repeatX = 1, repeatY = 1 } = {}) {
  const key = `panel:${baseHex}:${seamHex}:${cols}x${rows}:${repeatX}x${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);
  const cw = S / cols;
  const ch = S / rows;
  const rand = makeSeededRand(baseHex.length * 919 + cols * 37 + rows * 13);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const a = 0.015 + rand() * 0.025;
      ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${a.toFixed(3)})` : `rgba(25,28,34,${a.toFixed(3)})`;
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  ctx.strokeStyle = seamHex;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 1.5;
  for (let c = 0; c <= cols; c += 1) {
    ctx.beginPath(); ctx.moveTo(c * cw, 0); ctx.lineTo(c * cw, S); ctx.stroke();
  }
  for (let r = 0; r <= rows; r += 1) {
    ctx.beginPath(); ctx.moveTo(0, r * ch); ctx.lineTo(S, r * ch); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = configureTexture(canvas, { repeatX, repeatY, srgb: true });
  textureCache.set(key, tex);
  return tex;
}

// 清晰立体中式小青瓦/陶土筒瓦贴图（256×256，强瓦楞明暗 + 搭接横缝）
export function getCrispTileRoofTexture(baseColor = '#4e535b', { repeatX = 1, repeatY = 1 } = {}) {
  const key = `crisptile:${baseColor}:${repeatX}x${repeatY}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, S, S);
  const cols = 12;
  const cw = S / cols;
  for (let i = 0; i < cols; i += 1) {
    const x = i * cw;
    const g = ctx.createLinearGradient(x, 0, x + cw, 0);
    g.addColorStop(0.0, 'rgba(0,0,0,0.28)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.16)');
    g.addColorStop(0.62, 'rgba(255,255,255,0.03)');
    g.addColorStop(1.0, 'rgba(0,0,0,0.32)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, cw, S);
  }
  for (let y = 0; y < S; y += 32) {
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    ctx.fillRect(0, y, S, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, y + 3, S, 2);
  }
  const tex = configureTexture(canvas, { repeatX, repeatY, srgb: true });
  textureCache.set(key, tex);
  return tex;
}

// 建筑窗户反光玻璃贴图（带天光斜反光、浅色室内窗帘影及“上横亮子 + 下双扇竖分”铝框）
export function getReflectiveWindowTexture(tintHex = '#5d8299', frameHex = '#363c42') {
  const key = `refwin:${tintHex}:${frameHex}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0.0, '#9db9c9');
  g.addColorStop(0.35, tintHex);
  g.addColorStop(0.75, '#4c6d82');
  g.addColorStop(1.0, '#7a9fb4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = 'rgba(240, 236, 224, 0.22)';
  ctx.fillRect(4, 34, 24, 88);
  ctx.fillRect(S - 28, 34, 24, 88);
  ctx.fillStyle = 'rgba(235, 246, 255, 0.26)';
  ctx.beginPath();
  ctx.moveTo(S * 0.12, 0); ctx.lineTo(S * 0.42, 0);
  ctx.lineTo(0, S * 0.56); ctx.lineTo(0, S * 0.24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = frameHex;
  ctx.lineWidth = frameHex === '#363c42' ? 4 : 6;
  ctx.strokeRect(2, 2, S - 4, S - 4);
  ctx.beginPath();
  ctx.moveTo(0, 32); ctx.lineTo(S, 32);
  ctx.moveTo(S * 0.5, 32); ctx.lineTo(S * 0.5, S);
  ctx.stroke();
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 008教学楼黄昏/夜晚亮灯窗 emissiveMap
export function getWindowNightEmissiveTexture() {
  const key = 'refwin:night_emissive';
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, S, S);
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0.0, '#ffe8b8');
  g.addColorStop(1.0, '#cfa05e');
  ctx.fillStyle = g;
  ctx.fillRect(8, 36, S * 0.5 - 12, S - 42);
  ctx.fillRect(S * 0.5 + 4, 36, S * 0.5 - 12, S - 42);
  ctx.fillRect(8, 8, S - 16, 20);
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 明亮青绿/翡翠蓝绿反光玻璃幕墙贴图（荷花池 005/002 专用，无中间暗死带）
export function getReflectiveTealCurtainTexture(tintHex = '#2cbdb8') {
  const key = `bright_teal:${tintHex}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0.0, '#6ed8d2');
  g.addColorStop(0.35, tintHex);
  g.addColorStop(0.68, '#1e8f92');
  g.addColorStop(1.0, tintHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = 'rgba(225, 252, 250, 0.24)';
  ctx.beginPath();
  ctx.moveTo(S * 0.14, 0); ctx.lineTo(S * 0.44, 0);
  ctx.lineTo(0, S * 0.62); ctx.lineTo(0, S * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(232, 240, 240, 0.62)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 4; i += 1) {
    const p = i * (S / 4);
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(S, p); ctx.stroke();
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  textureCache.set(key, tex);
  return tex;
}

// 瘦西湖校区南门四联拉丝黄铜铭牌纹理
export function getGoldBrassPlaqueTexture(idx = 0) {
  const key = `brass_plaque:${idx}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 144);
  g.addColorStop(0.0, '#f2d982');
  g.addColorStop(0.45, '#d5af4c');
  g.addColorStop(1.0, '#b0862b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 144);
  ctx.strokeStyle = '#6c4f14';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 128);
  const titles = ['扬州大学', '教育部共建', '文明校园', '重点高校'];
  ctx.fillStyle = '#4e3408';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px "KaiTi", "STKaiti", serif';
  ctx.fillText(titles[idx % titles.length], 128, 56);
  ctx.fillStyle = '#6a4810';
  ctx.fillRect(46, 94, 164, 5);
  ctx.fillRect(68, 108, 120, 4);
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 008教学楼东广场蓝框校园宣传展板贴图（含蓝色标题头与三栏排版图文）
export function getCampusBoardTexture(idx = 0) {
  const key = `campus_board:${idx}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f2f5f8';
  ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = '#2c6296';
  ctx.fillRect(0, 0, 256, 30);
  ctx.strokeStyle = '#d5dbe2';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 186);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const heads = ['校园文化橱窗', '教学通知公告', '安全文明提示'];
  ctx.fillText(heads[idx % heads.length], 128, 16);
  const colors = ['#9bb0c4', '#8fb2a4', '#c9b38c'];
  for (let c = 0; c < 3; c += 1) {
    const bx = 18 + c * 76;
    ctx.fillStyle = colors[(c + idx) % 3];
    ctx.fillRect(bx, 50, 68, 48);
    ctx.fillStyle = '#8b95a0';
    for (let r = 0; r < 5; r += 1) {
      ctx.fillRect(bx, 110 + r * 12, r === 4 ? 42 : 68, 5);
    }
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 校门外侧蓝黄禁停提示牌贴图
export function getGateTrafficSignTexture() {
  const key = 'gate_traffic_sign';
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#174c96';
  ctx.fillRect(0, 0, 192, 240);
  ctx.strokeStyle = '#f2f5f8';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 176, 224);
  ctx.fillStyle = '#f2c829';
  ctx.fillRect(14, 14, 164, 52);
  ctx.fillStyle = '#1a2c4a';
  ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('严禁停车', 96, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
  ctx.fillText('校门两侧', 96, 118);
  ctx.fillText('50米以内', 96, 158);
  ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#ffd966';
  ctx.fillText('违者拖移', 96, 200);
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 荷花池 002逸夫图书馆西翼中式白花格菱形镂空窗贴图（对照 校园景观_铜鼎@图书馆_02.jpg）
export function getChineseLatticeTexture() {
  const key = 'hhc:yifu_lattice';
  if (textureCache.has(key)) return textureCache.get(key);
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  // 内部深青蓝反射底窗
  const bg = ctx.createLinearGradient(0, 0, S, S);
  bg.addColorStop(0, '#2a565c');
  bg.addColorStop(0.5, '#1d3c42');
  bg.addColorStop(1, '#316268');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);
  // 细腻米白中式几何菱格+十字+回纹花窗棂
  ctx.strokeStyle = '#f2efe9';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, S - 14, S - 14);
  ctx.lineWidth = 9;
  // 外菱形 + 内菱形
  const drawDia = (r) => {
    ctx.beginPath();
    ctx.moveTo(S / 2, S / 2 - r);
    ctx.lineTo(S / 2 + r, S / 2);
    ctx.lineTo(S / 2, S / 2 + r);
    ctx.lineTo(S / 2 - r, S / 2);
    ctx.closePath();
    ctx.stroke();
  };
  drawDia(112);
  drawDia(68);
  // 十字与对角交棂
  ctx.beginPath();
  ctx.moveTo(S / 2, 12); ctx.lineTo(S / 2, S - 12);
  ctx.moveTo(12, S / 2); ctx.lineTo(S - 12, S / 2);
  ctx.moveTo(16, 16); ctx.lineTo(S - 16, S - 16);
  ctx.moveTo(S - 16, 16); ctx.lineTo(16, S - 16);
  ctx.stroke();
  // 四角回字方框
  ctx.lineWidth = 7;
  for (const [x, y] of [[24, 24], [190, 24], [24, 190], [190, 190]]) {
    ctx.strokeRect(x, y, 42, 42);
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 荷花池室外篮球场（对照 生活设施_篮球场.jpg：风化水泥灰地面 + 砖红三秒区 + 白线）
export function getHehuachiBasketballTexture() {
  const key = 'hhc:basketball_concrete';
  if (textureCache.has(key)) return textureCache.get(key);
  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#a4a9ad';
  ctx.fillRect(0, 0, W, H);
  let seed = 4219;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 420; i += 1) {
    const shade = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(50,55,60,0.04)';
    ctx.fillStyle = shade;
    ctx.fillRect(rand() * W, rand() * H, 10 + rand() * 34, 4 + rand() * 16);
  }
  const mx = 16;
  const my = 18;
  const cw = W - mx * 2;
  const ch = H - my * 2;
  const keyW = cw * 0.34;
  const keyH = ch * 0.20;
  ctx.fillStyle = '#a44a3d';
  ctx.fillRect((W - keyW) * 0.5, my, keyW, keyH);
  ctx.fillRect((W - keyW) * 0.5, H - my - keyH, keyW, keyH);
  ctx.strokeStyle = '#f2f4f5';
  ctx.lineWidth = 4;
  ctx.strokeRect(mx, my, cw, ch);
  ctx.beginPath();
  ctx.moveTo(mx, H * 0.5);
  ctx.lineTo(W - mx, H * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.5, cw * 0.16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect((W - keyW) * 0.5, my, keyW, keyH);
  ctx.strokeRect((W - keyW) * 0.5, H - my - keyH, keyW, keyH);
  ctx.beginPath();
  ctx.arc(W * 0.5, my + keyH, keyW * 0.5, 0, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, H - my - keyH, keyW * 0.5, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, my + 24, cw * 0.43, 0.12 * Math.PI, 0.88 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, H - my - 24, cw * 0.43, 1.12 * Math.PI, 1.88 * Math.PI);
  ctx.stroke();
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 荷花池室外网球场（对照 生活设施_网球场.jpg：灰水泥地坪 + 清晰白线 + 球网中缝）
export function getHehuachiTennisTexture() {
  const key = 'hhc:tennis_concrete';
  if (textureCache.has(key)) return textureCache.get(key);
  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#aeb2b6';
  ctx.fillRect(0, 0, W, H);
  let seed = 8831;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 380; i += 1) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(55,60,65,0.04)';
    ctx.fillRect(rand() * W, rand() * H, 10 + rand() * 32, 4 + rand() * 14);
  }
  const mx = 22;
  const my = 32;
  const cw = W - mx * 2;
  const ch = H - my * 2;
  const singleOff = cw * 0.13;
  const svcOff = ch * 0.23;
  ctx.strokeStyle = '#f3f5f6';
  ctx.lineWidth = 4;
  ctx.strokeRect(mx, my, cw, ch);
  ctx.beginPath();
  ctx.moveTo(mx + singleOff, my); ctx.lineTo(mx + singleOff, H - my);
  ctx.moveTo(W - mx - singleOff, my); ctx.lineTo(W - mx - singleOff, H - my);
  ctx.moveTo(mx + singleOff, my + svcOff); ctx.lineTo(W - mx - singleOff, my + svcOff);
  ctx.moveTo(mx + singleOff, H - my - svcOff); ctx.lineTo(W - mx - singleOff, H - my - svcOff);
  ctx.moveTo(W * 0.5, my + svcOff); ctx.lineTo(W * 0.5, H - my - svcOff);
  ctx.stroke();
  ctx.fillStyle = 'rgba(55, 62, 68, 0.35)';
  ctx.fillRect(mx - 6, H * 0.5 - 3, cw + 12, 6);
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 荷花池田径场 2024 现况宝蓝色塑胶跑道纹理（对照 BV1q 4K 航拍）
export function getHehuachiBlueTrackTexture() {
  const key = 'hhc:blue_track';
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1f6ec2';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 420; i += 1) {
    const x = (i * 37) % 128;
    const y = (i * 53) % 128;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(180,220,255,0.09)' : 'rgba(12,38,84,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.lineWidth = 2;
  for (let x = 16; x < 128; x += 32) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  textureCache.set(key, tex);
  return tex;
}

// 荷花池 007/008 教师公寓白底黑灰斑点干粘石/水刷石预制墙板纹理（对照 BV1tq 01:55）
export function getHehuachiPebbledashTexture() {
  const key = 'hhc:pebbledash_007';
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d8d6d0';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 7081;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 6500; i += 1) {
    const x = Math.floor(rand() * 256);
    const y = Math.floor(rand() * 256);
    const r = rand();
    ctx.fillStyle = r < 0.32 ? '#606366' : r < 0.62 ? '#989a9b' : r < 0.85 ? '#edece8' : '#3a3d40';
    ctx.fillRect(x, y, r < 0.15 ? 2 : 1, r < 0.15 ? 2 : 1);
  }
  ctx.strokeStyle = 'rgba(92, 92, 88, 0.36)';
  ctx.lineWidth = 2;
  for (let p = 0; p < 256; p += 64) {
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.stroke();
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  textureCache.set(key, tex);
  return tex;
}

// 文汇路室外篮球场（对照 BV18_0106 & BV1e_0220：砖红边区 #c05e60 + 豆绿内场 #699d77 + 砖红三秒区与中圈 + 白线）
export function getWenhuiluBasketballTexture() {
  const key = 'whl:basketball_red_green';
  if (textureCache.has(key)) return textureCache.get(key);
  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c05e60';
  ctx.fillRect(0, 0, W, H);
  const mx = 16;
  const my = 18;
  const cw = W - mx * 2;
  const ch = H - my * 2;
  ctx.fillStyle = '#699d77';
  ctx.fillRect(mx, my, cw, ch);
  const keyW = cw * 0.34;
  const keyH = ch * 0.20;
  ctx.fillStyle = '#c05e60';
  ctx.fillRect((W - keyW) * 0.5, my, keyW, keyH);
  ctx.fillRect((W - keyW) * 0.5, H - my - keyH, keyW, keyH);
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.5, cw * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f4f6f5';
  ctx.lineWidth = 4;
  ctx.strokeRect(mx, my, cw, ch);
  ctx.beginPath();
  ctx.moveTo(mx, H * 0.5);
  ctx.lineTo(W - mx, H * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.5, cw * 0.16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect((W - keyW) * 0.5, my, keyW, keyH);
  ctx.strokeRect((W - keyW) * 0.5, H - my - keyH, keyW, keyH);
  ctx.beginPath();
  ctx.arc(W * 0.5, my + keyH, keyW * 0.5, 0, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, H - my - keyH, keyW * 0.5, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, my + 24, cw * 0.43, 0.12 * Math.PI, 0.88 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, H - my - 24, cw * 0.43, 1.12 * Math.PI, 1.88 * Math.PI);
  ctx.stroke();
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 文汇路室外排球场（对照 BV18_0106 & BV1e_0220：豆绿边区 #699d77 + 砖红内场 #c05e60 + 白线中线与 3m 进攻线）
export function getWenhuiluVolleyballTexture() {
  const key = 'whl:volleyball_red_green';
  if (textureCache.has(key)) return textureCache.get(key);
  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#699d77';
  ctx.fillRect(0, 0, W, H);
  const mx = 26;
  const my = 48;
  const cw = W - mx * 2;
  const ch = H - my * 2;
  ctx.fillStyle = '#c05e60';
  ctx.fillRect(mx, my, cw, ch);
  ctx.strokeStyle = '#f4f6f5';
  ctx.lineWidth = 4;
  ctx.strokeRect(mx, my, cw, ch);
  ctx.beginPath();
  ctx.moveTo(mx, H * 0.5);
  ctx.lineTo(W - mx, H * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(mx, H * 0.5 - ch / 6);
  ctx.lineTo(W - mx, H * 0.5 - ch / 6);
  ctx.moveTo(mx, H * 0.5 + ch / 6);
  ctx.lineTo(W - mx, H * 0.5 + ch / 6);
  ctx.stroke();
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 扬子津室外篮球场（对照航拍与文体馆柱廊外望实拍：暗酒红边区/三秒区/中圈 #8f4a5c + 青松蓝绿内场 #4c8a8a + 白线）
export function getYangzijinBasketballTexture() {
  const key = 'yzj:basketball_teal_burgundy';
  if (textureCache.has(key)) return textureCache.get(key);
  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8f4a5c';
  ctx.fillRect(0, 0, W, H);
  const mx = 16;
  const my = 18;
  const cw = W - mx * 2;
  const ch = H - my * 2;
  ctx.fillStyle = '#4c8a8a';
  ctx.fillRect(mx, my, cw, ch);
  const keyW = cw * 0.34;
  const keyH = ch * 0.20;
  ctx.fillStyle = '#8f4a5c';
  ctx.fillRect((W - keyW) * 0.5, my, keyW, keyH);
  ctx.fillRect((W - keyW) * 0.5, H - my - keyH, keyW, keyH);
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.5, cw * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f0f2f2';
  ctx.lineWidth = 4;
  ctx.strokeRect(mx, my, cw, ch);
  ctx.beginPath();
  ctx.moveTo(mx, H * 0.5);
  ctx.lineTo(W - mx, H * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.5, cw * 0.16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect((W - keyW) * 0.5, my, keyW, keyH);
  ctx.strokeRect((W - keyW) * 0.5, H - my - keyH, keyW, keyH);
  ctx.beginPath();
  ctx.arc(W * 0.5, my + keyH, keyW * 0.5, 0, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, H - my - keyH, keyW * 0.5, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, my + 24, cw * 0.43, 0.12 * Math.PI, 0.88 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, H - my - 24, cw * 0.43, 1.12 * Math.PI, 1.88 * Math.PI);
  ctx.stroke();
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 扬子津室外网球场（对照 BV1q_3610 实拍：豆绿/薄荷绿边区 #62a182 + 砖玫瑰红内场 #be6268 + 清晰白线）
export function getYangzijinTennisTexture() {
  const key = 'yzj:tennis_rose_mint';
  if (textureCache.has(key)) return textureCache.get(key);
  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#62a182';
  ctx.fillRect(0, 0, W, H);
  const mx = 26;
  const my = 42;
  const cw = W - mx * 2;
  const ch = H - my * 2;
  ctx.fillStyle = '#be6268';
  ctx.fillRect(mx, my, cw, ch);
  const singleOff = cw * 0.13;
  const svcOff = ch * 0.23;
  ctx.strokeStyle = '#f2f2f0';
  ctx.lineWidth = 4;
  ctx.strokeRect(mx, my, cw, ch);
  ctx.beginPath();
  ctx.moveTo(mx + singleOff, my); ctx.lineTo(mx + singleOff, H - my);
  ctx.moveTo(W - mx - singleOff, my); ctx.lineTo(W - mx - singleOff, H - my);
  ctx.moveTo(mx + singleOff, my + svcOff); ctx.lineTo(W - mx - singleOff, my + svcOff);
  ctx.moveTo(mx + singleOff, H - my - svcOff); ctx.lineTo(W - mx - singleOff, H - my - svcOff);
  ctx.moveTo(W * 0.5, my + svcOff); ctx.lineTo(W * 0.5, H - my - svcOff);
  ctx.stroke();
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 扬子津东西区开敞式圆角椭圆田径场纹理（严格对照卫星实拍：东浅薄荷青+暖橙陶红跑道，西深青绿+深棕红跑道）
export function getYangzijinTrackTexture(variant = 'east') {
  const isWest = variant === 'west';
  const key = `yzj_track:${isWest ? 'west' : 'east'}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const W = 512;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 四周外坪（东：写实降饱和风化青灰；西：深青绿）
  ctx.fillStyle = isWest ? '#3b6660' : '#5a7f76';
  ctx.fillRect(0, 0, W, H);

  const cx = W * 0.5;
  const cy = H * 0.5;
  const outerR = W * 0.425;
  const innerR = W * 0.285;
  const straightHalf = H * 0.24;

  const drawStadium = (r, fill, stroke, lw = 0) => {
    ctx.beginPath();
    ctx.arc(cx, cy - straightHalf, r, Math.PI, 0, false);
    ctx.lineTo(cx + r, cy + straightHalf);
    ctx.arc(cx, cy + straightHalf, r, 0, Math.PI, false);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke && lw > 0) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  };

  // 主塑胶跑道外环 + 8 道清晰白色分道线 + 内外白路缘
  drawStadium(outerR, isWest ? '#9a4d3a' : '#cc724a', 'rgba(248,248,244,0.92)', 5);
  for (let lane = 1; lane < 8; lane += 1) {
    const r = innerR + (outerR - innerR) * (lane / 8);
    drawStadium(r, null, 'rgba(248,248,244,0.58)', 2.2);
  }
  drawStadium(innerR, isWest ? '#2e4e3a' : '#355c42', 'rgba(248,248,244,0.92)', 5);

  // 两端半圆 D 区（西区南端双扇形浅沙陶色块，东区两端暖陶半圆）
  if (isWest) {
    ctx.fillStyle = '#b88c6c';
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy + straightHalf + 8);
    ctx.lineTo(cx - innerR + 18, cy + straightHalf + 18);
    ctx.arc(cx, cy + straightHalf, innerR - 14, Math.PI * 0.96, Math.PI * 0.56, true);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 12, cy + straightHalf + 8);
    ctx.lineTo(cx + innerR - 18, cy + straightHalf + 18);
    ctx.arc(cx, cy + straightHalf, innerR - 14, Math.PI * 0.04, Math.PI * 0.44, false);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(248,248,244,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy + straightHalf, innerR - 14, 0, Math.PI, false);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#c28668';
    ctx.beginPath();
    ctx.arc(cx, cy - straightHalf, innerR - 8, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy + straightHalf, innerR - 8, 0, Math.PI, false);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(248,248,244,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy - straightHalf, innerR - 8, Math.PI, 0, false);
    ctx.moveTo(cx + innerR - 8, cy + straightHalf);
    ctx.arc(cx, cy + straightHalf, innerR - 8, 0, Math.PI, false);
    ctx.stroke();
  }

  for (let i = 0; i < 2400; i += 1) {
    const px = (i * 97) % W;
    const py = (i * 193) % H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(px, py, 2, 2);
  }

  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 江阳路北校区实拍篮球场纹理（原色浅灰水泥混凝土 + 纯白标准标线）
export function getJiangyangbeiBasketballTexture() {
  const key = 'jyb_basketball_cement';
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#9fa3a6';
  ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 900; i += 1) {
    const px = (i * 73) % 256;
    const py = (i * 157) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(px, py, 3, 3);
  }
  ctx.strokeStyle = 'rgba(250,250,248,0.92)';
  ctx.lineWidth = 5;
  ctx.strokeRect(18, 18, 220, 476);
  ctx.beginPath();
  ctx.moveTo(18, 256);
  ctx.lineTo(238, 256);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 256, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(86, 18, 84, 88);
  ctx.strokeRect(86, 406, 84, 88);
  ctx.beginPath();
  ctx.arc(128, 106, 34, 0, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 406, 34, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 36, 94, Math.PI * 0.12, Math.PI * 0.88);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 476, 94, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 江阳路南校区实拍篮球场纹理（翠绿场芯 #2f9c70 + 砖红三秒区与中圈 #9e3434 + 白线）
export function getJiangyangnanBasketballTexture() {
  const key = 'jyn_basketball_emerald';
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#42735e';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#864240';
  ctx.fillRect(86, 18, 84, 88);
  ctx.fillRect(86, 406, 84, 88);
  ctx.beginPath();
  ctx.arc(128, 256, 36, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 1200; i += 1) {
    const px = (i * 73) % 256;
    const py = (i * 157) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(px, py, 2, 2);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 5;
  ctx.strokeRect(18, 18, 220, 476);
  ctx.beginPath();
  ctx.moveTo(18, 256);
  ctx.lineTo(238, 256);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 256, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(86, 18, 84, 88);
  ctx.strokeRect(86, 406, 84, 88);
  ctx.beginPath();
  ctx.arc(128, 106, 34, 0, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 406, 34, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 36, 94, Math.PI * 0.12, Math.PI * 0.88);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 476, 94, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 江阳路南校区实拍网球场纹理（砖红外围缓冲区 #9e4648 + 灰豆绿场芯 #6c9a6a + 白线）
export function getJiangyangnanTennisTexture() {
  const key = 'jyn_tennis_red_sage';
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#844a4b';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#547858';
  ctx.fillRect(34, 46, 188, 420);
  for (let i = 0; i < 1200; i += 1) {
    const px = (i * 79) % 256;
    const py = (i * 163) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(px, py, 2, 2);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 4;
  ctx.strokeRect(34, 46, 188, 420);
  ctx.strokeRect(58, 46, 140, 420);
  ctx.beginPath();
  ctx.moveTo(34, 256);
  ctx.lineTo(222, 256);
  ctx.moveTo(58, 142);
  ctx.lineTo(198, 142);
  ctx.moveTo(58, 370);
  ctx.lineTo(198, 370);
  ctx.moveTo(128, 142);
  ctx.lineTo(128, 370);
  ctx.stroke();
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

// 江阳路南校区开敞式圆角椭圆田径场纹理（深红棕 #8a3c38 8 道塑胶跑道 + 灰绿运动外坪 + 绿茵内场）
export function getJiangyangnanTrackTexture() {
  const key = 'jyn_track_oval';
  if (textureCache.has(key)) return textureCache.get(key);
  const W = 512;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#5c7c58';
  ctx.fillRect(0, 0, W, H);
  const cx = W * 0.5;
  const cy = H * 0.5;
  const outerR = W * 0.43;
  const innerR = W * 0.285;
  const straightHalf = H * 0.24;
  const drawStadium = (r, fill, stroke, lw = 0) => {
    ctx.beginPath();
    ctx.arc(cx, cy - straightHalf, r, Math.PI, 0, false);
    ctx.lineTo(cx + r, cy + straightHalf);
    ctx.arc(cx, cy + straightHalf, r, 0, Math.PI, false);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke && lw > 0) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  };
  drawStadium(outerR, '#8a3c38', 'rgba(248,248,244,0.92)', 5);
  for (let lane = 1; lane < 8; lane += 1) {
    const r = innerR + (outerR - innerR) * (lane / 8);
    drawStadium(r, null, 'rgba(248,248,244,0.58)', 2.2);
  }
  drawStadium(innerR, '#35603e', 'rgba(248,248,244,0.92)', 5);
  for (let i = 0; i < 600; i += 1) {
    const px = (i * 97) % W;
    const py = (i * 193) % H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(px, py, 2, 2);
  }
  const tex = configureTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}
