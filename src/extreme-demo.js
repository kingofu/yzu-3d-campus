// 极端气候与罕见灾害演练 3D 演示引擎（按需懒加载，不占用首屏构建与着色器编译耗时）
// 覆盖 4 项极端天气（台风雷暴 / 特大暴雪 / 沙尘暴 / 冰雹雷暴）
// 与 4 项罕见灾害与天象演练（强震演练 / 泥石流演练 / 龙卷风过境 / 地磁暴极光）。
import * as THREE from 'three';
import { EXTREME_SCENARIOS, getExtremeScenario, getScenarioPhase } from './extreme-demo-data.js';
import { yieldFrame } from './frame-yield.js';
import { createExtremeDemoAudio } from './extreme-demo-audio.js';
import { createBuildingDisasterController } from './extreme-demo-buildings.js';
import { createGroundDisasterFx } from './extreme-demo-fx-ground.js';
import { createStormDisasterFx } from './extreme-demo-fx-storm.js';

function makeRng(seed = 20261231) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function ringCentroid(ring) {
  if (!Array.isArray(ring) || ring.length === 0) return [0, 0];
  let sx = 0; let sz = 0;
  for (const p of ring) { sx += p[0]; sz += p[1]; }
  return [sx / ring.length, sz / ring.length];
}

function ringArea(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return 0;
  let a = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a) * 0.5;
}

// 从校区数据提取通用演练锚点：开阔避难区、最大湖泊中心、水系轮廓、道路采样点、楼檐坠落点
function extractCampusDrillData(data, bounds) {
  const cx = (bounds.minX + bounds.maxX) * 0.5;
  const cz = (bounds.minZ + bounds.maxZ) * 0.5;
  const spanX = Math.max(220, bounds.width || (bounds.maxX - bounds.minX));
  const spanZ = Math.max(220, bounds.depth || (bounds.maxZ - bounds.minZ));
  const span = Math.max(spanX, spanZ);

  const refuges = [];
  for (const sp of data?.运动场 || []) {
    if (sp.轮廓?.length >= 3) refuges.push(ringCentroid(sp.轮廓));
  }
  for (const pl of data?.广场 || []) {
    if (pl.轮廓?.length >= 3) refuges.push(ringCentroid(pl.轮廓));
  }
  if (refuges.length === 0) refuges.push([cx, cz]);

  const waterRings = (data?.水系 || [])
    .filter((w) => Array.isArray(w.轮廓) && w.轮廓.length >= 3)
    .map((w) => w.轮廓);

  // 优先选取位于校内核心区（距中心 <= 0.38*span）的最大景观湖，避免偏出校外运河
  let mainLakeCenter = [cx, cz];
  let bestLakeScore = -1;
  for (const ring of waterRings) {
    const ar = ringArea(ring);
    const ctr = ringCentroid(ring);
    const dist = Math.hypot(ctr[0] - cx, ctr[1] - cz);
    const insideBonus = dist <= span * 0.36 ? 8.0 : 1.0;
    const score = ar * insideBonus / (1 + dist * 0.005);
    if (score > bestLakeScore) {
      bestLakeScore = score;
      mainLakeCenter = ctr;
    }
  }

  const roadSamples = [];
  for (const r of data?.道路 || []) {
    const pts = r.轮廓 || [];
    for (let i = 0; i + 1 < pts.length; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 6) continue;
      const mx = (a[0] + b[0]) * 0.5;
      const mz = (a[1] + b[1]) * 0.5;
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      roadSamples.push({ x: mx, z: mz, ang, len });
    }
  }

  const buildingEaves = [];
  for (const b of data?.建筑 || []) {
    const ring = b.轮廓 || [];
    if (ring.length < 3) continue;
    const h = Math.max(6, Math.min(28, Number(b.高度米) || ((Number(b.层数) || 3) * 3.6)));
    for (let i = 0; i < ring.length; i += Math.max(1, Math.floor(ring.length / 4))) {
      buildingEaves.push({ x: ring[i][0], y: h, z: ring[i][1] });
    }
  }

  return { cx, cz, spanX, spanZ, span, refuges, waterRings, mainLakeCenter, roadSamples, buildingEaves };
}

// ---------- 程序化纹理生成（零外部图片依赖） ----------

function createIceCrackTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const rng = makeRng(7711);

  const g = ctx.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, '#c6deee');
  g.addColorStop(0.5, '#dfeef8');
  g.addColorStop(1, '#b8d4e8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 64; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 18 + rng() * 64;
    const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
    rg.addColorStop(0, `rgba(255,255,255,${(0.16 + rng() * 0.24).toFixed(2)})`);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(92, 138, 176, 0.62)';
  for (let i = 0; i < 42; i += 1) {
    let x = rng() * 512;
    let y = rng() * 512;
    let ang = rng() * Math.PI * 2;
    ctx.lineWidth = 1.0 + rng() * 1.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const steps = 4 + Math.floor(rng() * 5);
    for (let k = 0; k < steps; k += 1) {
      ang += (rng() - 0.5) * 1.1;
      const d = 16 + rng() * 34;
      x += Math.cos(ang) * d;
      y += Math.sin(ang) * d;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 1.0;
  for (let i = 0; i < 28; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const a = rng() * Math.PI * 2;
    const l = 18 + rng() * 52;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 超柔和边缘羽化雾团（零圆盘边界痕迹）
function createSoftPuffTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const rng = makeRng(3319);
  for (let i = 0; i < 10; i += 1) {
    const ox = 64 + (rng() - 0.5) * 34;
    const oy = 64 + (rng() - 0.5) * 26;
    const r = 24 + rng() * 26;
    const rg = ctx.createRadialGradient(ox, oy, 1, ox, oy, r);
    rg.addColorStop(0, 'rgba(255,255,255,0.22)');
    rg.addColorStop(0.45, 'rgba(255,255,255,0.09)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // 边缘再做一层径向渐隐，杜绝方形边界
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  mask.addColorStop(0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.65, 'rgba(255,255,255,0.45)');
  mask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFissureTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  const rng = makeRng(9081);

  const pts = [];
  let x = 18;
  let y = 80;
  pts.push([x, y]);
  while (x < 494) {
    x += 20 + rng() * 24;
    y = 80 + (rng() - 0.5) * 44;
    pts.push([Math.min(496, x), y]);
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 外缘暗灰破碎沥青碎渣边（真实凹陷撕裂质感，杜绝刺眼粉笔白边）
  ctx.strokeStyle = 'rgba(72, 66, 60, 0.62)';
  ctx.lineWidth = 24;
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.stroke();

  // 中层破碎暗土边
  ctx.strokeStyle = 'rgba(46, 36, 28, 0.78)';
  ctx.lineWidth = 18;
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.stroke();

  // 核心深黑裂隙沟槽
  ctx.strokeStyle = 'rgba(8, 7, 6, 0.98)';
  ctx.lineWidth = 8.5;
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.stroke();

  // 多条分叉锯齿次裂纹
  ctx.strokeStyle = 'rgba(14, 12, 10, 0.92)';
  ctx.lineWidth = 3.6;
  for (let i = 1; i < pts.length - 1; i += 1) {
    if (rng() < 0.35) continue;
    const [bx, by] = pts[i];
    const dir = (i % 2 === 0 ? 1 : -1) * (0.55 + rng() * 0.65);
    const len = 24 + rng() * 38;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(dir) * len * 0.5, by + Math.sin(dir) * len * 0.55);
    ctx.lineTo(bx + Math.cos(dir + 0.35) * len, by + Math.sin(dir + 0.35) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- 分叉闪电带几何（交叉双面宽带，避开 1px 线宽限制） ----------
function buildLightningBoltGeometry(rng) {
  const positions = [];
  const addSegment = (a, b, halfW) => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx1 = (-dz / len) * halfW;
    const nz1 = (dx / len) * halfW;
    for (const [ox, oz] of [[nx1, nz1], [halfW, 0]]) {
      positions.push(
        a.x - ox, a.y, a.z - oz,
        a.x + ox, a.y, a.z + oz,
        b.x + ox, b.y, b.z + oz,
        a.x - ox, a.y, a.z - oz,
        b.x + ox, b.y, b.z + oz,
        b.x - ox, b.y, b.z - oz
      );
    }
  };

  let cur = new THREE.Vector3(0, 175, 0);
  const steps = 16;
  const trunk = [cur.clone()];
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const next = new THREE.Vector3(
      cur.x + (rng() - 0.5) * 18 * (1 - t * 0.35),
      175 * (1 - t),
      cur.z + (rng() - 0.5) * 18 * (1 - t * 0.35)
    );
    addSegment(cur, next, 0.85 * (1 - t * 0.35));
    trunk.push(next);
    cur = next;
  }

  for (let b = 0; b < 3; b += 1) {
    const startIdx = 3 + b * 3;
    let bc = trunk[Math.min(trunk.length - 2, startIdx)].clone();
    const sideDir = b % 2 === 0 ? 1 : -1;
    for (let j = 0; j < 5; j += 1) {
      const bn = new THREE.Vector3(
        bc.x + sideDir * (6 + rng() * 10),
        bc.y - (10 + rng() * 11),
        bc.z + (rng() - 0.5) * 12
      );
      addSegment(bc, bn, 0.42 * (1 - j * 0.14));
      bc = bn;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

// ---------- 相机环绕 GPU 强风暴条带（鸟瞰与人视双视角清晰呈现斜雨丝 / 白冰雹 / 横吹暴雪 / 飞沙带） ----------
function createCameraStormStreaks(rng) {
  const MAX_STREAKS = 1100;
  const BOX_W = 92;
  const BOX_H = 56;
  const BOX_D = 92;
  const positions = new Float32Array(MAX_STREAKS * 4 * 3);
  const offsets = new Float32Array(MAX_STREAKS * 4 * 3);
  const corners = new Float32Array(MAX_STREAKS * 4 * 2);
  const speeds = new Float32Array(MAX_STREAKS * 4);
  const lengths = new Float32Array(MAX_STREAKS * 4);
  const indices = new Uint16Array(MAX_STREAKS * 6);
  const quadCorners = [[-1, 0], [1, 0], [1, 1], [-1, 1]];

  for (let i = 0; i < MAX_STREAKS; i += 1) {
    const ox = (rng() - 0.5) * BOX_W;
    const oy = (rng() - 0.5) * BOX_H;
    const oz = (rng() - 0.5) * BOX_D;
    const spd = 0.78 + rng() * 0.52;
    const len = 0.75 + rng() * 0.85;
    for (let c = 0; c < 4; c += 1) {
      const vi = i * 4 + c;
      offsets[vi * 3] = ox;
      offsets[vi * 3 + 1] = oy;
      offsets[vi * 3 + 2] = oz;
      corners[vi * 2] = quadCorners[c][0];
      corners[vi * 2 + 1] = quadCorners[c][1];
      speeds[vi] = spd;
      lengths[vi] = len;
    }
    const base = i * 4;
    indices[i * 6] = base;
    indices[i * 6 + 1] = base + 1;
    indices[i * 6 + 2] = base + 2;
    indices[i * 6 + 3] = base;
    indices[i * 6 + 4] = base + 2;
    indices[i * 6 + 5] = base + 3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aOffset', new THREE.BufferAttribute(offsets, 3));
  geo.setAttribute('aCorner', new THREE.BufferAttribute(corners, 2));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geo.setAttribute('aLength', new THREE.BufferAttribute(lengths, 1));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uAnchor: { value: new THREE.Vector3() },
      uBoxSize: { value: new THREE.Vector3(BOX_W, BOX_H, BOX_D) },
      uWind: { value: new THREE.Vector3(14, -26, 7) },
      uColor: { value: new THREE.Color('#dcebf7') },
      uWidth: { value: 0.055 },
      uLengthMul: { value: 2.8 },
      uOpacity: { value: 0.65 },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 aOffset;
      attribute vec2 aCorner;
      attribute float aSpeed;
      attribute float aLength;
      uniform float uTime;
      uniform vec3 uAnchor;
      uniform vec3 uBoxSize;
      uniform vec3 uWind;
      uniform float uWidth;
      uniform float uLengthMul;
      varying vec2 vCorner;
      varying float vFade;
      void main() {
        vec3 moved = aOffset + uWind * (uTime * aSpeed);
        vec3 rel = mod(moved - uAnchor + uBoxSize * 0.5, uBoxSize) - uBoxSize * 0.5;
        vec3 headPos = uAnchor + rel;
        headPos.y = max(0.35, headPos.y);
        vec3 streakDir = normalize(uWind);
        vec3 worldPos = headPos - streakDir * (aCorner.y * aLength * uLengthMul);
        vec3 toCam = normalize(cameraPosition - worldPos);
        vec3 rawRight = cross(streakDir, toCam);
        vec3 rightVec = length(rawRight) > 0.001 ? normalize(rawRight) : vec3(1.0, 0.0, 0.0);
        float distToCam = length(cameraPosition - worldPos);
        // 距离自适应微补偿，保证鸟瞰与近景视角均可清晰辨认
        float widthScale = uWidth * (1.0 + distToCam * 0.016);
        worldPos += rightVec * (aCorner.x * widthScale);
        vFade = smoothstep(2.5, 8.0, distToCam) * (1.0 - smoothstep(38.0, 56.0, distToCam));
        vCorner = aCorner;
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vCorner;
      varying float vFade;
      void main() {
        float across = 1.0 - abs(vCorner.x);
        float along = smoothstep(0.0, 0.22, vCorner.y) * (1.0 - smoothstep(0.72, 1.0, vCorner.y));
        float alpha = across * along * vFade * uOpacity;
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(uColor, alpha);
        #include <logdepthbuf_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 224;
  return { mesh, geo, mat, max: MAX_STREAKS };
}

// ---------- 主演练引擎工厂 ----------
export function createExtremeDemo({
  sceneApi,
  campus,
  ebikes = null,
  controls,
  soundscape,
  data,
  bounds,
  onStateChange = null,
  onToast = null,
}) {
  const drill = extractCampusDrillData(data, bounds);
  const rng = makeRng(20261231 ^ Math.round(drill.cx * 13 + drill.cz * 31));
  const audio = createExtremeDemoAudio();

  const demoRoot = new THREE.Group();
  demoRoot.name = '极端气候与灾害演练';
  demoRoot.visible = false;
  demoRoot.userData.noMerge = true;
  sceneApi.scene.add(demoRoot);

  const bldFx = createBuildingDisasterController({ demoRoot, campus, drill, rng });
  const buildingRings = (data?.建筑 || []).map((b) => b.轮廓).filter((r) => Array.isArray(r) && r.length >= 3);
  const groundFx = createGroundDisasterFx({ demoRoot, drill, targets: bldFx.getTargets(), buildingRings, rng });
  const stormFx = createStormDisasterFx({ demoRoot, drill, rng });
  // 龙卷风坚固建筑避难点：优先取楼檐点前 4 点，不足退回开阔避难区
  const eavesPts = Array.isArray(drill.eavesPoints) ? drill.eavesPoints : [];
  const tornadoShelters = eavesPts.length >= 4
    ? eavesPts.slice(0, 4).map((p) => [p[0], p[2]])
    : drill.refuges;

  let qualityTier = sceneApi.getQuality?.() || 'high';
  let active = false;
  let scenario = null;
  let scenarioElapsed = 0;
  let autoPlay = false;
  let savedSnapshot = null;
  let lastPhaseIdx = -1;
  let soundscapeWasOn = false;
  let flashStrength = 0;
  let nextLightningAt = 1.0;
  let nextHailSoundAt = 0.25;
  let nextDebrisSoundAt = 0.8;
  let alarmPlayedCycle = -1;
  let eqCrouchActive = false;
  let eqAlarmBikeCycle = -1;
  let nextTorArcAt = 5.2;
  let nextMudArcAt = 6.2;
  const dummy = new THREE.Object3D();

  // ===== 0. 相机环绕 GPU 风暴条带（台风斜雨 / 冰雹白丝 / 暴风雪 / 飞沙流） =====
  const camStreaks = createCameraStormStreaks(makeRng(5151));
  demoRoot.add(camStreaks.mesh);

  // ===== 1. 分叉闪电柱 =====
  const boltMat = new THREE.MeshBasicMaterial({
    color: '#eef8ff',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const boltMeshes = [
    new THREE.Mesh(buildLightningBoltGeometry(makeRng(101)), boltMat),
    new THREE.Mesh(buildLightningBoltGeometry(makeRng(202)), boltMat),
  ];
  for (const bm of boltMeshes) {
    bm.visible = false;
    bm.frustumCulled = false;
    bm.renderOrder = 235;
    demoRoot.add(bm);
  }
  let activeBoltIdx = 0;

  // ===== 2. 台风内涝浅层积水薄面（严格约束在校区内，深暗水色 + 有机斑块，杜绝远景瓦楞反光伪影） =====
  const floodGeo = new THREE.PlaneGeometry(drill.spanX * 0.88, drill.spanZ * 0.88, 1, 1);
  floodGeo.rotateX(-Math.PI / 2);
  const floodMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uCenter: { value: new THREE.Vector2(drill.cx, drill.cz) },
      uRadius: { value: drill.span * 0.36 },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uTime;
      uniform float uOpacity;
      uniform vec2 uCenter;
      uniform float uRadius;
      varying vec3 vWorld;
      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float rippleRing(vec2 xz, float t) {
        vec2 cell = floor(xz * 0.36);
        vec2 f = fract(xz * 0.36) - 0.5;
        float h = hash21(cell);
        float life = fract(t * (1.1 + h * 0.6) + h * 6.0);
        float r = length(f);
        float ring = smoothstep(life * 0.44 - 0.05, life * 0.44, r) * (1.0 - smoothstep(life * 0.44, life * 0.44 + 0.06, r));
        return ring * (1.0 - life);
      }
      void main() {
        float dist = length(vWorld.xz - uCenter);
        float edgeFade = 1.0 - smoothstep(uRadius * 0.55, uRadius, dist);
        if (edgeFade < 0.01) discard;
        float camDist = length(cameraPosition - vWorld);
        float nearFade = 1.0 - smoothstep(55.0, 165.0, camDist);
        float puddle = vnoise(vWorld.xz * 0.025 + vec2(uTime * 0.04, 0.0)) * 0.65
          + vnoise(vWorld.xz * 0.065 - vec2(0.0, uTime * 0.05)) * 0.35;
        float rip = (rippleRing(vWorld.xz, uTime) + rippleRing(vWorld.xz + vec2(4.3, 2.7), uTime + 0.42)) * nearFade;
        vec3 baseCol = mix(vec3(0.09, 0.14, 0.19), vec3(0.18, 0.25, 0.31), puddle);
        baseCol += vec3(0.28, 0.38, 0.46) * rip * 0.55;
        float alpha = uOpacity * edgeFade * smoothstep(0.28, 0.72, puddle) * 0.54;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(baseCol, alpha);
        #include <logdepthbuf_fragment>
      }
    `,
  });
  const floodMesh = new THREE.Mesh(floodGeo, floodMat);
  floodMesh.position.set(drill.cx, 0.16, drill.cz);
  floodMesh.visible = false;
  floodMesh.renderOrder = 32;
  demoRoot.add(floodMesh);

  // ===== 3. 暴雪湖面冰封层（按本校区水系多边形精确生成） =====
  const iceGroup = new THREE.Group();
  iceGroup.visible = false;
  const iceTex = createIceCrackTexture();
  const iceMat = new THREE.MeshStandardMaterial({
    map: iceTex,
    color: '#e8f5fd',
    roughness: 0.34,
    metalness: 0.04,
    transparent: true,
    opacity: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  for (const ring of drill.waterRings) {
    const shape = new THREE.Shape();
    shape.moveTo(ring[0][0], -ring[0][1]);
    for (let i = 1; i < ring.length; i += 1) shape.lineTo(ring[i][0], -ring[i][1]);
    shape.closePath();
    const sGeo = new THREE.ShapeGeometry(shape);
    sGeo.rotateX(-Math.PI / 2);
    const posAttr = sGeo.attributes.position;
    const uvs = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i += 1) {
      uvs[i * 2] = posAttr.getX(i) * 0.022;
      uvs[i * 2 + 1] = posAttr.getZ(i) * 0.022;
    }
    sGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    const mesh = new THREE.Mesh(sGeo, iceMat);
    // 抬高至 y=0.38（高于 extraWater 0.295 与 heroWater 0.30），彻底封冻液态波纹水面
    mesh.position.y = 0.38;
    mesh.renderOrder = 36;
    iceGroup.add(mesh);
  }
  demoRoot.add(iceGroup);

  // ===== 4. 泥石流深褐浑浊泥浆洪流面（FBM 涡旋噪声破除平行条带 + 1.3m 立体浪头 + 大尺度滚石/浮木） =====
  const mudGeo = new THREE.PlaneGeometry(drill.spanX * 0.96, drill.spanZ * 0.96, 72, 72);
  mudGeo.rotateX(-Math.PI / 2);
  const mudMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uFront: { value: -0.40 },
      uDepth: { value: 0.72 },
      uCenter: { value: new THREE.Vector2(drill.cx, drill.cz) },
      uSpan: { value: drill.span },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float uTime;
      uniform float uFront;
      uniform float uDepth;
      uniform vec2 uCenter;
      uniform float uSpan;
      varying vec3 vWorld;
      varying float vFrontDist;
      varying float vWave;
      float h21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
          mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec2 rel = (wp.xz - uCenter) / max(uSpan, 1.0);
        // 弯曲不规则泥流前锋线（叠加低频空间噪声打破笔直前沿）
        float meander = (vnoise(wp.xz * 0.015) - 0.5) * 0.14;
        float flowCoord = (rel.x * 0.72 + rel.y * 0.69) + meander;
        float frontDist = uFront - flowCoord;
        float surge = exp(-pow((frontDist - 0.035) * 14.0, 2.0)) * 1.25;
        vec2 flowUv = wp.xz * 0.045 - vec2(uTime * 0.42, uTime * 0.39);
        float n1 = vnoise(flowUv);
        float n2 = vnoise(flowUv * 2.15 + vec2(n1 * 1.4, -uTime * 0.25));
        float wave = (n1 * 0.6 + n2 * 0.4 - 0.5) * 0.68;
        float mask = smoothstep(-0.02, 0.06, frontDist);
        wp.y += max(0.0, (uDepth + surge + wave) * mask);
        vWorld = wp.xyz;
        vFrontDist = frontDist;
        vWave = wave + surge;
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uTime;
      uniform vec2 uCenter;
      uniform float uSpan;
      varying vec3 vWorld;
      varying float vFrontDist;
      varying float vWave;
      float h21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
          mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.04 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }
      void main() {
        float edgeMask = smoothstep(-0.012, 0.045, vFrontDist);
        float campusFade = 1.0 - smoothstep(uSpan * 0.48, uSpan * 0.60, length(vWorld.xz - uCenter));
        float alpha = edgeMask * campusFade * 0.99;
        if (alpha < 0.02) discard;
        // 域扭曲多层 FBM 泥浆流动纹理，彻底消除规则条带
        vec2 fuv = vWorld.xz * 0.055 - vec2(uTime * 0.36, uTime * 0.33);
        float warp = fbm(fuv * 0.85);
        float turb = fbm(fuv * 1.45 + vec2(warp * 2.2, -warp * 1.6));
        float detail = fbm(fuv * 3.8 + vec2(turb * 1.5, uTime * 0.2));
        // 深褐泥炭 -> 赭褐浑泥 -> 湿泥微弱反光 -> 浪头污浊泡沫
        vec3 darkMud = vec3(0.075, 0.046, 0.022);
        vec3 midMud = vec3(0.165, 0.105, 0.048);
        vec3 clayStreak = vec3(0.24, 0.16, 0.082);
        vec3 dirtyFoam = vec3(0.42, 0.34, 0.24);
        vec3 col = mix(darkMud, midMud, smoothstep(0.22, 0.78, turb));
        col = mix(col, clayStreak, smoothstep(0.48, 0.88, detail) * 0.58);
        // 湿润黏稠泥浆微光泽
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float sheen = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 2.8) * (0.25 + 0.55 * detail);
        col += vec3(0.09, 0.08, 0.065) * sheen;
        // 浪头翻滚浑浊泥沫滚边
        float frontFoam = smoothstep(0.095, 0.0, abs(vFrontDist - 0.028)) * (0.45 + 0.55 * detail);
        float crestFoam = smoothstep(0.55, 1.25, vWave) * 0.42;
        col = mix(col, dirtyFoam, clamp(frontFoam * 0.72 + crestFoam, 0.0, 0.78));
        gl_FragColor = vec4(col, alpha);
        #include <logdepthbuf_fragment>
      }
    `,
  });
  const mudMesh = new THREE.Mesh(mudGeo, mudMat);
  mudMesh.position.set(drill.cx, 0.05, drill.cz);
  mudMesh.visible = false;
  mudMesh.renderOrder = 34;
  demoRoot.add(mudMesh);

  // 泥石流大尺度暗色滚石 + 断木浮枝
  const MUD_ROCK_MAX = 180;
  const mudRockGeo = new THREE.DodecahedronGeometry(1.15, 0);
  const mudRockMat = new THREE.MeshStandardMaterial({ color: '#3b3026', roughness: 0.94, metalness: 0.04 });
  const mudRockInst = new THREE.InstancedMesh(mudRockGeo, mudRockMat, MUD_ROCK_MAX);
  mudRockInst.visible = false;
  mudRockInst.frustumCulled = false;
  demoRoot.add(mudRockInst);
  const mudRocks = [];
  for (let i = 0; i < MUD_ROCK_MAX; i += 1) {
    const isLog = i % 4 === 0;
    mudRocks.push({
      lateral: (rng() - 0.5) * drill.span * 0.72,
      lag: rng() * 0.42,
      scale: isLog
        ? [0.35 + rng() * 0.25, 0.35 + rng() * 0.25, 2.2 + rng() * 2.4]
        : [0.75 + rng() * 1.45, 0.55 + rng() * 0.95, 0.8 + rng() * 1.45],
      spin: [1.1 + rng() * 2.6, 0.7 + rng() * 2.0, 0.9 + rng() * 2.2],
      phase: rng() * Math.PI * 2,
    });
  }

  // ===== 6. 通用 GPU 狂风粒子（沙尘 / 台风飞叶水雾 / 暴雪碎雪） =====
  const MAX_STORM_PTS = 2000;
  const stormBox = new THREE.Vector3(82, 34, 82);
  const stPos = new Float32Array(MAX_STORM_PTS * 3);
  const stOff = new Float32Array(MAX_STORM_PTS * 3);
  const stMeta = new Float32Array(MAX_STORM_PTS * 4);
  for (let i = 0; i < MAX_STORM_PTS; i += 1) {
    stOff[i * 3] = (rng() - 0.5) * stormBox.x;
    stOff[i * 3 + 1] = rng() * stormBox.y;
    stOff[i * 3 + 2] = (rng() - 0.5) * stormBox.z;
    stMeta[i * 4] = 0.07 + rng() * 0.13;
    stMeta[i * 4 + 1] = 0.75 + rng() * 0.9;
    stMeta[i * 4 + 2] = 0.3 + rng() * 1.1;
    stMeta[i * 4 + 3] = rng() * Math.PI * 2;
  }
  const stormGeo = new THREE.BufferGeometry();
  stormGeo.setAttribute('position', new THREE.BufferAttribute(stPos, 3));
  stormGeo.setAttribute('aOffset', new THREE.BufferAttribute(stOff, 3));
  stormGeo.setAttribute('aMeta', new THREE.BufferAttribute(stMeta, 4));
  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const stormMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    uniforms: {
      uTime: { value: 0 },
      uFocusPos: { value: new THREE.Vector3(drill.cx, 12, drill.cz) },
      uBoxSize: { value: stormBox },
      uWind: { value: new THREE.Vector3(16, -1.5, 5) },
      uColor: { value: new THREE.Color('#d8a662') },
      uOpacity: { value: 0.72 },
      uSizeMul: { value: 1.0 },
      uDpr: { value: dpr },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 aOffset;
      attribute vec4 aMeta;
      uniform float uTime;
      uniform vec3 uFocusPos;
      uniform vec3 uBoxSize;
      uniform vec3 uWind;
      uniform float uSizeMul;
      uniform float uDpr;
      varying float vSoft;
      void main() {
        float spd = aMeta.y;
        vec3 swirl = vec3(
          sin(uTime * 2.1 * spd + aMeta.w) * aMeta.z,
          cos(uTime * 1.7 * spd + aMeta.w * 1.3) * aMeta.z * 0.45,
          cos(uTime * 1.9 * spd + aMeta.w * 0.8) * aMeta.z
        );
        vec3 moved = aOffset + uWind * (uTime * spd) + swirl;
        vec2 relXZ = mod(moved.xz - uFocusPos.xz + uBoxSize.xz * 0.5, uBoxSize.xz) - uBoxSize.xz * 0.5;
        float relY = mod(moved.y, uBoxSize.y) + 0.25;
        vec3 worldPos = vec3(uFocusPos.x + relXZ.x, relY, uFocusPos.z + relXZ.y);
        vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float dist = max(1.5, -mvPosition.z);
        gl_PointSize = clamp(aMeta.x * 960.0 * uSizeMul * uDpr / dist, 2.0, 32.0);
        vSoft = (1.0 - smoothstep(32.0, 56.0, dist)) * smoothstep(1.5, 4.0, dist);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vSoft;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c) * 2.0;
        float alpha = (1.0 - smoothstep(0.25, 1.0, d)) * uOpacity * vSoft;
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(uColor, alpha);
        #include <logdepthbuf_fragment>
      }
    `,
  });
  const stormPoints = new THREE.Points(stormGeo, stormMat);
  stormPoints.visible = false;
  stormPoints.frustumCulled = false;
  stormPoints.renderOrder = 218;
  demoRoot.add(stormPoints);

  // ===== 7. 冰雹落地弹跳 InstancedMesh（加大粒径以便鸟瞰/人视皆可看到白色弹跳星点） =====
  const HAIL_MAX = 240;
  const hailGeo = new THREE.IcosahedronGeometry(0.18, 0);
  const hailMat = new THREE.MeshBasicMaterial({ color: '#f6fbff' });
  const hailInst = new THREE.InstancedMesh(hailGeo, hailMat, HAIL_MAX);
  hailInst.visible = false;
  hailInst.frustumCulled = false;
  demoRoot.add(hailInst);
  const hailSeeds = [];
  for (let i = 0; i < HAIL_MAX; i += 1) {
    hailSeeds.push({
      ox: (rng() - 0.5) * 95,
      oz: (rng() - 0.5) * 95,
      phase: rng() * 10,
      speed: 1.05 + rng() * 0.55,
      bx: (rng() - 0.5) * 3.8,
      bz: (rng() - 0.5) * 3.8,
      sc: 0.75 + rng() * 1.15,
    });
  }

  // ===== 8. 低空超羽化团雾 / 地震建筑底部升腾扬尘 / 沙尘滚尘（无硬边圆盘） =====
  const PUFF_MAX = 60;
  const puffTex = createSoftPuffTexture();
  const puffMat = new THREE.SpriteMaterial({
    map: puffTex,
    color: '#e8f0f4',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const puffGroup = new THREE.Group();
  puffGroup.visible = false;
  const puffs = [];
  for (let i = 0; i < PUFF_MAX; i += 1) {
    const sp = new THREE.Sprite(puffMat);
    sp.renderOrder = 210;
    const ox = (rng() - 0.5) * 165;
    const oz = (rng() - 0.5) * 165;
    const oy = 3.5 + rng() * 14;
    const baseSc = 32 + rng() * 34;
    sp.scale.set(baseSc * 1.65, baseSc * 0.65, 1);
    puffGroup.add(sp);
    puffs.push({ sp, ox, oy, oz, baseSc, phase: rng() * Math.PI * 2, spd: 0.6 + rng() * 0.8 });
  }
  demoRoot.add(puffGroup);

  // ===== 9. 地震高对比度地表震裂贴花 + 大尺度坠落砖瓦碎块 =====
  const eqGroup = new THREE.Group();
  eqGroup.visible = false;
  const fissureTex = createFissureTexture();
  const fissureMat = new THREE.MeshBasicMaterial({
    map: fissureTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const fissureGeo = new THREE.PlaneGeometry(28, 6.8);
  fissureGeo.rotateX(-Math.PI / 2);
  // 优先在校园中心道路与广场布置 10 条高对比震裂主缝，再覆盖其余主路
  const sortedRoads = drill.roadSamples
    .slice()
    .sort((a, b) => Math.hypot(a.x - drill.cx, a.z - drill.cz) - Math.hypot(b.x - drill.cx, b.z - drill.cz));
  const fissureCount = Math.min(28, Math.max(14, sortedRoads.length));
  for (let i = 0; i < fissureCount; i += 1) {
    const m = new THREE.Mesh(fissureGeo, fissureMat);
    if (sortedRoads.length > 0) {
      const idx = i < 10 ? Math.min(sortedRoads.length - 1, i * 2) : Math.floor((i / fissureCount) * sortedRoads.length);
      const sample = sortedRoads[idx];
      m.position.set(sample.x, 0.42, sample.z);
      m.rotation.y = -sample.ang + (rng() - 0.5) * 0.45;
    } else {
      const ang = (i / fissureCount) * Math.PI * 2;
      const rad = 14 + (i % 4) * 22;
      m.position.set(drill.cx + Math.cos(ang) * rad, 0.42, drill.cz + Math.sin(ang) * rad);
      m.rotation.y = ang + 0.5;
    }
    const sc = 0.95 + rng() * 0.85;
    m.scale.set(sc, 1, 0.9 + rng() * 0.65);
    m.renderOrder = 46;
    eqGroup.add(m);
  }

  const RUBBLE_MAX = 180;
  const rubbleGeo = new THREE.BoxGeometry(0.85, 0.42, 0.68);
  const rubbleMat = new THREE.MeshStandardMaterial({ color: '#c4b49c', roughness: 0.88, metalness: 0.04 });
  const rubbleInst = new THREE.InstancedMesh(rubbleGeo, rubbleMat, RUBBLE_MAX);
  rubbleInst.frustumCulled = false;
  eqGroup.add(rubbleInst);
  const sortedEaves = drill.buildingEaves
    .slice()
    .sort((a, b) => Math.hypot(a.x - drill.cx, a.z - drill.cz) - Math.hypot(b.x - drill.cx, b.z - drill.cz));
  const rubbles = [];
  for (let i = 0; i < RUBBLE_MAX; i += 1) {
    const src = sortedEaves.length > 0
      ? sortedEaves[i % Math.min(sortedEaves.length, 85)]
      : { x: drill.cx + (rng() - 0.5) * 120, y: 12 + rng() * 10, z: drill.cz + (rng() - 0.5) * 120 };
    rubbles.push({
      x: src.x + (rng() - 0.5) * 5,
      y0: src.y,
      z: src.z + (rng() - 0.5) * 5,
      vx: (rng() - 0.5) * 5.2,
      vz: (rng() - 0.5) * 5.2,
      phase: rng() * 4.5,
      period: 2.0 + rng() * 1.6,
      sc: 0.8 + rng() * 1.2,
    });
  }
  demoRoot.add(eqGroup);

  // ===== 10. 112m 真实翻涌云雾龙卷风（双层 FBM 凹凸云鞘 + 可入画中气旋壁云 + 3D 翻腾尘柱 + 多尺度碎片） =====
  const tornadoGroup = new THREE.Group();
  tornadoGroup.visible = false;

  const funnelShader = (outer) => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uOpacity: { value: outer ? 0.68 : 0.92 },
      uOuter: { value: outer ? 1.0 : 0.0 },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float uTime;
      uniform float uIntensity;
      uniform float uOuter;
      varying vec2 vUv;
      varying float vHeight;
      varying vec3 vNorm;
      varying vec3 vViewDir;
      varying float vBump;
      void main() {
        vUv = uv;
        vHeight = uv.y;
        vec3 p = position;
        float flare = mix(0.24, 1.0, pow(uv.y, 1.48));
        // 凹凸云团翻涌顶点扰动，彻底打破光滑塑料圆锥轮廓
        float ang = uv.x * 6.2831853;
        float lump = sin(ang * 3.0 - uv.y * 14.0 - uTime * (uOuter > 0.5 ? 4.4 : -6.2)) * 0.5
          + cos(ang * 5.0 + uv.y * 22.0 - uTime * 3.6) * 0.35
          + sin(uv.y * 30.0 - uTime * 5.0) * 0.25;
        vBump = lump;
        p.xz *= flare * (0.94 + lump * (uOuter > 0.5 ? 0.16 : 0.09));
        float bend = sin(uv.y * 4.4 - uTime * 2.1) * (3.2 + uv.y * 7.5) * uIntensity;
        float bendZ = cos(uv.y * 3.6 - uTime * 1.7) * (2.6 + uv.y * 5.8) * uIntensity;
        p.x += bend;
        p.z += bendZ;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vNorm = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uTime;
      uniform float uOpacity;
      uniform float uOuter;
      varying vec2 vUv;
      varying float vHeight;
      varying vec3 vNorm;
      varying vec3 vViewDir;
      varying float vBump;
      float h21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
          mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0; float a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * vnoise(p); p *= 2.03; a *= 0.5; }
        return v;
      }
      void main() {
        float dirSign = uOuter > 0.5 ? 1.0 : -1.0;
        vec2 nuv = vec2(vUv.x * 6.0 - uTime * 1.15 * dirSign - vHeight * 2.6, vHeight * 5.2 - uTime * 0.7);
        float cloud = fbm(nuv + vec2(fbm(nuv * 1.8), 0.0));
        float fine = fbm(nuv * 3.4 - vec2(uTime * 0.9, 0.0));
        float ndv = abs(dot(normalize(vNorm), normalize(vViewDir)));
        float edgeSoft = smoothstep(0.08, 0.52, ndv);
        vec3 darkCore = vec3(0.11, 0.14, 0.15);
        vec3 stormCloud = vec3(0.32, 0.36, 0.36);
        vec3 dustyBase = vec3(0.38, 0.32, 0.24);
        vec3 col = mix(darkCore, stormCloud, smoothstep(0.25, 0.82, cloud * 0.72 + fine * 0.28 + vBump * 0.18));
        col = mix(dustyBase, col, smoothstep(0.0, 0.35, vHeight));
        float endFade = smoothstep(0.0, 0.05, vHeight) * (1.0 - smoothstep(0.88, 1.0, vHeight));
        float alpha = uOpacity * endFade * edgeSoft * (0.55 + 0.45 * cloud);
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(col, alpha);
        #include <logdepthbuf_fragment>
      }
    `,
  });

  const outerFunnelGeo = new THREE.CylinderGeometry(34, 9.5, 108, 40, 40, true);
  outerFunnelGeo.translate(0, 54, 0);
  const outerFunnelMat = funnelShader(true);
  const outerFunnel = new THREE.Mesh(outerFunnelGeo, outerFunnelMat);
  outerFunnel.renderOrder = 195;

  const innerFunnelGeo = new THREE.CylinderGeometry(20, 5.2, 106, 32, 32, true);
  innerFunnelGeo.translate(0, 53, 0);
  const innerFunnelMat = funnelShader(false);
  const innerFunnel = new THREE.Mesh(innerFunnelGeo, innerFunnelMat);
  innerFunnel.renderOrder = 194;

  // 高空中气旋旋转壁云（压低至 y=104m，从演练视角完整入画上沿）
  const wallCloudGeo = new THREE.CylinderGeometry(118, 68, 26, 36, 1, false);
  const wallCloudMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uTime;
      varying vec3 vLocal;
      void main() {
        float r = length(vLocal.xz) / 118.0;
        float ang = atan(vLocal.z, vLocal.x) - uTime * 0.65 + r * 5.0;
        float swirl = sin(ang * 4.0) * 0.5 + 0.5;
        float vSoft = smoothstep(-13.0, -2.0, vLocal.y) * smoothstep(13.0, 2.0, vLocal.y);
        vec3 col = mix(vec3(0.11, 0.16, 0.15), vec3(0.24, 0.29, 0.28), swirl * (1.0 - r * 0.4));
        float alpha = smoothstep(0.94, 0.14, r) * (0.42 + 0.58 * vSoft) * 0.74;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
        #include <logdepthbuf_fragment>
      }
    `,
  });
  const wallCloud = new THREE.Mesh(wallCloudGeo, wallCloudMat);
  wallCloud.position.y = 108;
  wallCloud.renderOrder = 193;

  // 底部 3D 翻腾卷尘柱（立体锥形翻滚尘雾替代扁圆片）
  const dustCollarGeo = new THREE.CylinderGeometry(32, 14, 28, 32, 14, true);
  dustCollarGeo.translate(0, 14, 0);
  const dustCollarMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float billow = sin(uv.x * 18.85 - uTime * 6.5 + uv.y * 8.0) * 2.4;
        p.xz *= 0.82 + sin(uv.y * 3.14159) * 0.35 + billow * 0.04;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float y = clamp(vUv.y, 0.0, 1.0);
        float swirl = sin(vUv.x * 25.13 - uTime * 7.2 - y * 10.0) * 0.5 + 0.5;
        float band = cos(vUv.x * 12.56 + uTime * 4.5 + y * 14.0) * 0.5 + 0.5;
        vec3 col = mix(vec3(0.18, 0.14, 0.10), vec3(0.36, 0.29, 0.21), swirl * 0.65 + band * 0.35);
        // clamp 防 vUv.y > 1.0 时 pow(负数) 产生 NaN 黑边，并保持接地深厚尘裙质感
        float vFade = smoothstep(0.0, 0.10, y) * smoothstep(0.94, 0.52, y) * pow(max(0.0, 1.0 - y), 1.35);
        float alpha = vFade * (0.62 + 0.34 * swirl);
        if (alpha < 0.012) discard;
        gl_FragColor = vec4(col, alpha);
        #include <logdepthbuf_fragment>
      }
    `,
  });
  const dustCollar = new THREE.Mesh(dustCollarGeo, dustCollarMat);
  dustCollar.renderOrder = 196;

  // 多尺度螺旋升空杂物（含近地密集尘块与高空碎片）
  const TORNADO_DEB_MAX = 240;
  const torDebGeo = new THREE.BoxGeometry(0.62, 0.14, 0.38);
  const torDebMat = new THREE.MeshStandardMaterial({ color: '#4c463b', roughness: 0.88 });
  const torDebInst = new THREE.InstancedMesh(torDebGeo, torDebMat, TORNADO_DEB_MAX);
  torDebInst.frustumCulled = false;
  const torDebData = [];
  for (let i = 0; i < TORNADO_DEB_MAX; i += 1) {
    const lowBias = i < TORNADO_DEB_MAX * 0.45;
    torDebData.push({
      hFrac: lowBias ? rng() * 0.35 : rng(),
      ang: rng() * Math.PI * 2,
      angSpd: (lowBias ? 4.8 : 3.2) + rng() * 4.2,
      radPad: (lowBias ? 3.5 : 2.0) + rng() * 15,
      sc: [0.35 + rng() * 1.3, 0.4 + rng() * 1.1, 0.35 + rng() * 1.4],
      riseSpd: 0.07 + rng() * 0.14,
    });
  }

  tornadoGroup.add(wallCloud, innerFunnel, outerFunnel, dustCollar, torDebInst);
  demoRoot.add(tornadoGroup);

  // ===== 11. 地磁暴三层高频磁力线极光幕 + 深空星幕 =====
  const auroraGroup = new THREE.Group();
  auroraGroup.visible = false;

  const auroraCurtains = [];
  const curtainConfigs = [
    { w: 740, h: 165, y: 150, zOff: -drill.span * 0.34, arc: 0.95, rotY: 0.08, seed: 1.0, colA: '#14e88e', colB: '#18b4dc', colC: '#c438f2' },
    { w: 660, h: 155, y: 170, zOff: -drill.span * 0.20, arc: 1.15, rotY: -0.22, seed: 2.4, colA: '#22ec9e', colB: '#26a0e0', colC: '#f23c98' },
    { w: 620, h: 145, y: 140, zOff: -drill.span * 0.48, arc: 0.85, rotY: 0.34, seed: 4.1, colA: '#2ef086', colB: '#3498ec', colC: '#b038ff' },
  ];

  for (const cfg of curtainConfigs) {
    const cGeo = new THREE.PlaneGeometry(cfg.w, cfg.h, 76, 18);
    const pos = cGeo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const u = pos.getX(i) / (cfg.w * 0.5);
      const theta = u * cfg.arc;
      const rad = cfg.w * 0.52;
      pos.setX(i, Math.sin(theta) * rad);
      pos.setZ(i, (Math.cos(theta) - 1.0) * rad * 0.65);
    }
    cGeo.computeVertexNormals();
    const cMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uSeed: { value: cfg.seed },
        uColLow: { value: new THREE.Color(cfg.colA) },
        uColMid: { value: new THREE.Color(cfg.colB) },
        uColHigh: { value: new THREE.Color(cfg.colC) },
        uOpacity: { value: 0.78 },
      },
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float uTime;
        uniform float uSeed;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float wave = sin(uv.x * 11.0 + uTime * 0.52 + uSeed) * 24.0
            + cos(uv.x * 21.0 - uTime * 0.36 + uSeed * 1.7) * 12.0;
          p.z += wave * (0.45 + uv.y * 0.65);
          p.y += sin(uv.x * 7.0 - uTime * 0.42 + uSeed) * 9.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform float uTime;
        uniform float uSeed;
        uniform vec3 uColLow;
        uniform vec3 uColMid;
        uniform vec3 uColHigh;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float vy = clamp(vUv.y, 0.0, 1.0);
          float edgeX = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
          // 锐利极光底部发光缘 + 向上柔和拉丝消散
          float sharpBottom = smoothstep(0.0, 0.06, vy) * (1.0 + 0.55 * exp(-pow((vy - 0.08) * 12.0, 2.0)));
          float edgeY = sharpBottom * pow(max(0.0, 1.0 - vy), 1.02);
          // 细密高频竖向磁力线射线
          float r1 = sin(vUv.x * 96.0 + uTime * 1.3 + uSeed * 3.0) * 0.5 + 0.5;
          float r2 = sin(vUv.x * 210.0 - uTime * 2.2 + uSeed * 5.2) * 0.5 + 0.5;
          float r3 = cos(vUv.x * 46.0 + uTime * 0.68 + vUv.y * 1.8) * 0.5 + 0.5;
          float rays = pow(r1 * 0.45 + r2 * 0.35 + r3 * 0.32, 2.05);
          float shimmer = 0.72 + 0.28 * sin(vUv.x * 32.0 - uTime * 1.7 + uSeed);
          vec3 col = mix(uColLow, uColMid, smoothstep(0.14, 0.42, vUv.y));
          col = mix(col, uColHigh, smoothstep(0.32, 0.72, vUv.y));
          float intensity = edgeX * edgeY * (0.16 + 1.25 * rays) * shimmer * uOpacity;
          if (intensity < 0.008) discard;
          gl_FragColor = vec4(col * 0.96, clamp(intensity, 0.0, 0.88));
          #include <logdepthbuf_fragment>
        }
      `,
    });
    const mesh = new THREE.Mesh(cGeo, cMat);
    mesh.position.set(drill.cx, cfg.y, drill.cz + cfg.zOff);
    mesh.rotation.y = cfg.rotY;
    mesh.frustumCulled = false;
    mesh.renderOrder = 180;
    mesh.layers.enable(1);
    auroraGroup.add(mesh);
    auroraCurtains.push(cMat);
  }

  const STAR_COUNT = 720;
  const starPos = new Float32Array(STAR_COUNT * 3);
  const starPhase = new Float32Array(STAR_COUNT);
  for (let i = 0; i < STAR_COUNT; i += 1) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(0.10 + rng() * 0.90);
    const rad = 1100;
    starPos[i * 3] = drill.cx + Math.sin(phi) * Math.cos(theta) * rad;
    starPos[i * 3 + 1] = Math.cos(phi) * rad;
    starPos[i * 3 + 2] = drill.cz + Math.sin(phi) * Math.sin(theta) * rad;
    starPhase[i] = rng() * Math.PI * 2;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uDpr: { value: dpr } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float aPhase;
      uniform float uTime;
      uniform float uDpr;
      varying float vTwinkle;
      void main() {
        vTwinkle = 0.55 + 0.45 * sin(uTime * 2.4 + aPhase * 6.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (1.6 + 1.9 * fract(aPhase)) * uDpr;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = (1.0 - smoothstep(0.2, 1.0, d)) * vTwinkle;
        if (a < 0.02) discard;
        gl_FragColor = vec4(0.86, 0.94, 1.0, a);
        #include <logdepthbuf_fragment>
      }
    `,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  starPoints.renderOrder = 175;
  auroraGroup.add(starPoints);
  demoRoot.add(auroraGroup);

  // ---------- 辅助清理与状态派发 ----------
  function hideAllVisuals() {
    camStreaks.mesh.visible = false;
    for (const bm of boltMeshes) bm.visible = false;
    boltMat.opacity = 0;
    floodMesh.visible = false;
    iceGroup.visible = false;
    mudMesh.visible = false;
    mudRockInst.visible = false;
    stormPoints.visible = false;
    hailInst.visible = false;
    puffGroup.visible = false;
    eqGroup.visible = false;
    tornadoGroup.visible = false;
    auroraGroup.visible = false;
    flashStrength = 0;
    sceneApi.setFlashBoost?.(0);
    sceneApi.setCameraShake?.(0, 0, 0, 0);
    bldFx.reset();
    groundFx.reset();
    stormFx.reset();
    campus.setDisasterEnv?.(null);
    ebikes?.setDisasterState?.(null);
    eqCrouchActive = false;
    campus.setPowerFlicker?.(1.0);
    campus.life?.setDrillHazard?.(null);
    if (campus.buildingsGroup) campus.buildingsGroup.position.set(0, 0, 0);
  }

  function applyQualityCounts() {
    const q = qualityTier;
    const streakCount = q === 'low' ? 320 : q === 'medium' ? 760 : camStreaks.max;
    camStreaks.geo.setDrawRange(0, streakCount * 6);
    stormGeo.setDrawRange(0, q === 'low' ? 520 : q === 'medium' ? 1250 : MAX_STORM_PTS);
    mudRockInst.count = q === 'low' ? 60 : q === 'medium' ? 120 : MUD_ROCK_MAX;
    hailInst.count = q === 'low' ? 80 : q === 'medium' ? 160 : HAIL_MAX;
    rubbleInst.count = q === 'low' ? 55 : q === 'medium' ? 110 : RUBBLE_MAX;
    torDebInst.count = q === 'low' ? 80 : q === 'medium' ? 165 : TORNADO_DEB_MAX;
    const puffCap = q === 'low' ? 18 : q === 'medium' ? 38 : PUFF_MAX;
    for (let i = 0; i < puffs.length; i += 1) puffs[i].sp.visible = i < puffCap;
    bldFx.setQuality(q);
    groundFx.setQuality(q);
    stormFx.setQuality(q);
  }
  applyQualityCounts();

  function getState() {
    const phase = scenario ? getScenarioPhase(scenario, scenarioElapsed) : null;
    const durationSec = scenario?.durationSec || 24;
    return {
      active,
      scenarioId: scenario?.id || null,
      scenario,
      phase,
      elapsedSec: scenarioElapsed,
      durationSec,
      progress: scenario ? Math.min(1, (scenarioElapsed % durationSec) / durationSec) : 0,
      autoPlay,
      audioEnabled: audio.isEnabled(),
    };
  }

  function emitState() {
    onStateChange?.(getState());
  }

  function flyToScenicView() {
    if (!controls?.flyTo || !scenario) return;
    if (controls.getMode?.() !== 'orbit') controls.setMode?.('orbit');
    const id = scenario.id;
    const r = Math.max(115, Math.min(255, drill.span * 0.34));
    const focusBld = bldFx.getTargets()[0] || null;
    if (id === 'aurora') {
      controls.flyTo([drill.cx + 12, 32, drill.cz + r * 0.85], [drill.cx, 56, drill.cz - r * 0.35], 1050, false);
    } else if (id === 'tornado') {
      // 低仰角拉开距离，完整容纳地面卷尘柱、108m 漏斗与顶部旋转中气旋壁云
      const ref0 = drill.refuges[0] || [drill.cx, drill.cz];
      const base = focusBld
        ? [(focusBld.cx + ref0[0]) * 0.5, (focusBld.cz + ref0[1]) * 0.5]
        : ref0;
      controls.flyTo([base[0] + r * 0.92, 48, base[1] + r * 0.86], [base[0], 46, base[1]], 1050, false);
    } else if (id === 'blizzard') {
      // 聚焦校内景观冰封湖与四周雪顶教学楼，平衡湖面与建筑构图
      const [lx, lz] = drill.mainLakeCenter;
      controls.flyTo([lx + 68, 46, lz + 72], [lx - 8, 8, lz - 6], 950, false);
    } else if (id === 'earthquake' || id === 'mudslide') {
      // 高广角机位兼顾校园中心核心地标（主楼/图书馆）与周边崩塌楼宇、主干道及水系
      const campusId = data?.元信息?.校区id || '';
      const tx = focusBld ? drill.cx * 0.68 + focusBld.cx * 0.32 : drill.cx;
      const tz = focusBld ? drill.cz * 0.68 + focusBld.cz * 0.32 : drill.cz;
      if (campusId === 'hehuachi') {
        // 荷花池主楼/图书馆位于运河东南侧，自西南高位回望可同时容纳临河塌陷宿舍、运河与完好主楼/图书馆群
        controls.flyTo([drill.cx - 122, 82, drill.cz + 148], [drill.cx + 16, 12, drill.cz - 8], 950, false);
      } else {
        controls.flyTo([tx + 118, 72, tz + 120], [tx, 8, tz], 950, false);
      }
    } else {
      controls.flyTo([drill.cx + r * 0.64, 62, drill.cz + r * 0.64], [drill.cx, 10, drill.cz], 950, false);
    }
  }

  function configureScenarioVisuals(spec) {
    hideAllVisuals();
    demoRoot.visible = true;
    const id = spec.id;

    if (id === 'typhoon') {
      floodMesh.visible = true;
      camStreaks.mesh.visible = true;
      camStreaks.mat.uniforms.uWind.value.set(16.0, -32.0, 8.0);
      camStreaks.mat.uniforms.uColor.value.set('#d4e8f7');
      camStreaks.mat.uniforms.uWidth.value = 0.028;
      camStreaks.mat.uniforms.uLengthMul.value = 3.8;
      camStreaks.mat.uniforms.uOpacity.value = 0.56;
      stormPoints.visible = true;
      stormMat.uniforms.uWind.value.set(18.0, -4.5, 9.0);
      stormMat.uniforms.uColor.value.set('#c4d8e6');
      stormMat.uniforms.uOpacity.value = 0.52;
      stormMat.uniforms.uSizeMul.value = 0.9;
      nextLightningAt = 1.1;
    } else if (id === 'blizzard') {
      iceGroup.visible = drill.waterRings.length > 0;
      camStreaks.mesh.visible = true;
      camStreaks.mat.uniforms.uWind.value.set(18.0, -8.5, -7.0);
      camStreaks.mat.uniforms.uColor.value.set('#ffffff');
      camStreaks.mat.uniforms.uWidth.value = 0.095;
      camStreaks.mat.uniforms.uLengthMul.value = 1.9;
      camStreaks.mat.uniforms.uOpacity.value = 0.72;
      stormPoints.visible = true;
      stormMat.uniforms.uWind.value.set(16.5, -3.5, -6.5);
      stormMat.uniforms.uColor.value.set('#ffffff');
      stormMat.uniforms.uOpacity.value = 0.88;
      stormMat.uniforms.uSizeMul.value = 1.35;
    } else if (id === 'sandstorm') {
      camStreaks.mesh.visible = true;
      camStreaks.mat.uniforms.uWind.value.set(28.0, -2.5, 7.5);
      camStreaks.mat.uniforms.uColor.value.set('#e8b870');
      camStreaks.mat.uniforms.uWidth.value = 0.11;
      camStreaks.mat.uniforms.uLengthMul.value = 4.6;
      camStreaks.mat.uniforms.uOpacity.value = 0.44;
      stormPoints.visible = true;
      stormMat.uniforms.uWind.value.set(22.0, -1.6, 6.0);
      stormMat.uniforms.uColor.value.set('#e5b064');
      stormMat.uniforms.uOpacity.value = 0.84;
      stormMat.uniforms.uSizeMul.value = 1.25;
      puffGroup.visible = true;
      puffMat.color.set('#d29e54');
      puffMat.opacity = 0.22;
    } else if (id === 'hailstorm') {
      camStreaks.mesh.visible = true;
      camStreaks.mat.uniforms.uWind.value.set(7.5, -36.0, 3.8);
      camStreaks.mat.uniforms.uColor.value.set('#ffffff');
      camStreaks.mat.uniforms.uWidth.value = 0.052;
      camStreaks.mat.uniforms.uLengthMul.value = 2.0;
      camStreaks.mat.uniforms.uOpacity.value = 0.82;
      stormPoints.visible = true;
      stormMat.uniforms.uWind.value.set(7.0, -28.0, 3.5);
      stormMat.uniforms.uColor.value.set('#f4fbff');
      stormMat.uniforms.uOpacity.value = 0.94;
      stormMat.uniforms.uSizeMul.value = 1.15;
      hailInst.visible = true;
      nextLightningAt = 1.3;
      nextHailSoundAt = 0.2;
    } else if (id === 'earthquake') {
      eqGroup.visible = true;
      fissureMat.opacity = 0.35;
      puffGroup.visible = true;
      puffMat.color.set('#a89c8a');
      puffMat.opacity = 0.14;
      alarmPlayedCycle = -1;
      nextDebrisSoundAt = 5.6;
    } else if (id === 'mudslide') {
      mudMesh.visible = true;
      mudRockInst.visible = true;
      mudMat.uniforms.uFront.value = -0.40;
      camStreaks.mesh.visible = true;
      camStreaks.mat.uniforms.uWind.value.set(9.0, -28.0, 5.0);
      camStreaks.mat.uniforms.uColor.value.set('#cfc5b4');
      camStreaks.mat.uniforms.uWidth.value = 0.044;
      camStreaks.mat.uniforms.uLengthMul.value = 3.4;
      camStreaks.mat.uniforms.uOpacity.value = 0.48;
      puffGroup.visible = true;
      puffMat.color.set('#7a664c');
      puffMat.opacity = 0.18;
      nextLightningAt = 3.5;
      nextDebrisSoundAt = 2.2;
    } else if (id === 'tornado') {
      tornadoGroup.visible = true;
      camStreaks.mesh.visible = true;
      camStreaks.mat.uniforms.uWind.value.set(22.0, 2.5, -14.0);
      camStreaks.mat.uniforms.uColor.value.set('#96988e');
      camStreaks.mat.uniforms.uWidth.value = 0.032;
      camStreaks.mat.uniforms.uLengthMul.value = 2.8;
      camStreaks.mat.uniforms.uOpacity.value = 0.24;
      stormPoints.visible = true;
      stormMat.uniforms.uWind.value.set(17.0, 2.4, -10.0);
      stormMat.uniforms.uColor.value.set('#807e72');
      stormMat.uniforms.uOpacity.value = 0.65;
      stormMat.uniforms.uSizeMul.value = 1.05;
      nextLightningAt = 2.8;
    } else if (id === 'aurora') {
      auroraGroup.visible = true;
    }
  }

  function startScenario(id, opts = {}) {
    const spec = getExtremeScenario(id);
    if (!spec) return false;

    if (!active) {
      savedSnapshot = {
        lightKey: sceneApi.getCurrentPresetKey?.() || 'afternoon',
        seasonKey: sceneApi.getSeason?.() || 'summer',
        weatherKey: sceneApi.getWeather?.() || 'clear',
      };
      soundscapeWasOn = Boolean(soundscape?.isEnabled?.());
      if (soundscapeWasOn) soundscape.setEnabled?.(false);
      audio.setEnabled(true);
    } else if (opts.audio !== undefined) {
      audio.setEnabled(Boolean(opts.audio));
    }

    active = true;
    scenario = spec;
    scenarioElapsed = 0;
    lastPhaseIdx = -1;
    eqCrouchActive = false;
    eqAlarmBikeCycle = -1;
    nextTorArcAt = 5.2;
    nextMudArcAt = 6.2;
    if (opts.autoPlay !== undefined) autoPlay = Boolean(opts.autoPlay);

    sceneApi.setAtmosphere({
      presetKey: spec.baseLight,
      seasonKey: spec.baseSeason,
      weatherKey: spec.baseWeather,
    });
    sceneApi.setAtmosphereOverride?.(spec.atmosphere);
    document.body.classList.toggle('暗夜主题', Boolean(spec.atmosphere.darkTheme));

    campus.setExtremeOverrides?.(spec.env || null);
    if (spec.id === 'tornado') {
      campus.life?.setDrillMode?.('tornado_shelter', tornadoShelters, null);
    } else if (spec.id === 'mudslide') {
      campus.life?.setDrillMode?.('mud_flee', drill.refuges, { x: drill.cx, z: drill.cz, dirX: 0.72, dirZ: 0.69 });
    } else {
      campus.life?.setDrillMode?.(spec.crowdMode || null, drill.refuges, null);
    }

    configureScenarioVisuals(spec);
    audio.setScenario(spec.id);
    if (opts.flyCamera) flyToScenicView();

    emitState();
    return true;
  }

  function stop({ silent = false } = {}) {
    if (!active) return;
    active = false;
    autoPlay = false;
    scenario = null;
    scenarioElapsed = 0;
    lastPhaseIdx = -1;

    hideAllVisuals();
    demoRoot.visible = false;
    audio.stop();
    campus.setExtremeOverrides?.(null);
    campus.life?.setDrillMode?.(null);
    sceneApi.setAtmosphereOverride?.(null);

    if (savedSnapshot) {
      sceneApi.setAtmosphere({
        presetKey: savedSnapshot.lightKey,
        seasonKey: savedSnapshot.seasonKey,
        weatherKey: savedSnapshot.weatherKey,
      });
      savedSnapshot = null;
    }
    if (soundscapeWasOn) {
      soundscape?.setEnabled?.(true);
      soundscapeWasOn = false;
    }
    if (!silent) onToast?.('已退出极端气候与灾害演练，恢复校园常规环境', 2200);
    emitState();
  }

  function stepScenario(delta) {
    const idx = scenario ? EXTREME_SCENARIOS.findIndex((s) => s.id === scenario.id) : -1;
    const nextIdx = (idx + delta + EXTREME_SCENARIOS.length) % EXTREME_SCENARIOS.length;
    startScenario(EXTREME_SCENARIOS[nextIdx].id, { autoPlay, flyCamera: true });
  }

  function triggerLightningAt(focusX, focusZ) {
    activeBoltIdx = (activeBoltIdx + 1) % boltMeshes.length;
    for (let i = 0; i < boltMeshes.length; i += 1) {
      const bm = boltMeshes[i];
      bm.visible = i === activeBoltIdx;
      if (bm.visible) {
        const ang = rng() * Math.PI * 2;
        const dist = 42 + rng() * Math.min(160, drill.span * 0.34);
        bm.position.set(focusX + Math.cos(ang) * dist, 0, focusZ + Math.sin(ang) * dist);
        bm.rotation.y = rng() * Math.PI * 2;
      }
    }
    flashStrength = 1.15 + rng() * 0.35;
    boltMat.opacity = 0.98;
    audio.triggerThunder(0.85 + rng() * 0.4, 140 + Math.round(rng() * 380));
  }

  function update(dt, elapsed, focusPos = null, camPos = null) {
    if (!active || !scenario) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    scenarioElapsed += safeDt;
    if (scenarioElapsed > 1.2) markScenarioWarmed(scenario.id);

    const dur = scenario.durationSec || 24;
    if (autoPlay && scenarioElapsed >= dur) {
      stepScenario(1);
      return;
    }

    const phase = getScenarioPhase(scenario, scenarioElapsed);
    if (phase.index !== lastPhaseIdx) {
      lastPhaseIdx = phase.index;
      emitState();
    }

    const fx = focusPos?.x ?? drill.cx;
    const fy = focusPos?.y ?? 12;
    const fz = focusPos?.z ?? drill.cz;
    const cx = camPos?.x ?? fx;
    const cy = camPos?.y ?? Math.max(12, fy);
    const cz = camPos?.z ?? fz;
    const id = scenario.id;

    // 相机环绕 GPU 风暴条带
    if (camStreaks.mesh.visible) {
      camStreaks.mat.uniforms.uTime.value = elapsed;
      camStreaks.mat.uniforms.uAnchor.value.set(cx, Math.max(16, cy * 0.65), cz);
    }

    // 闪电更新（台风 / 冰雹 / 泥石流 / 龙卷风）
    if (id === 'typhoon' || id === 'hailstorm' || id === 'mudslide' || id === 'tornado') {
      if (scenarioElapsed >= nextLightningAt) {
        triggerLightningAt(fx, fz);
        const minGap = id === 'typhoon' ? 2.6 : id === 'hailstorm' ? 2.8 : 4.6;
        nextLightningAt = scenarioElapsed + minGap + rng() * 3.4;
      }
    }
    // 闪电/电弧闪爆强度自然衰减（含地震分支电弧触发的 flashStrength）
    if (flashStrength > 0.005) {
      flashStrength = Math.max(0, flashStrength - safeDt * 3.4);
      const flicker = flashStrength > 0.45 && flashStrength < 0.72 ? 0.35 : 1.0;
      sceneApi.setFlashBoost?.(flashStrength * flicker);
      boltMat.opacity = Math.min(1, flashStrength * 1.45 * flicker);
      if (flashStrength <= 0.01) {
        for (const bm of boltMeshes) bm.visible = false;
        sceneApi.setFlashBoost?.(0);
      }
    }

    if (stormPoints.visible) {
      stormMat.uniforms.uTime.value = elapsed;
      stormMat.uniforms.uFocusPos.value.set(cx, Math.max(10, cy * 0.55), cz);
    }

    if (puffGroup.visible) {
      const driftX = id === 'sandstorm' ? 18.0 : id === 'earthquake' ? 1.4 : 4.2;
      const driftZ = id === 'sandstorm' ? 5.0 : 1.0;
      const spanW = 165;
      for (const p of puffs) {
        if (!p.sp.visible) continue;
        const rx = ((((p.ox + elapsed * driftX * p.spd) - fx + spanW * 0.5) % spanW) + spanW) % spanW - spanW * 0.5;
        const rz = ((((p.oz + elapsed * driftZ * p.spd) - fz + spanW * 0.5) % spanW) + spanW) % spanW - spanW * 0.5;
        const rise = id === 'earthquake' ? Math.sin(elapsed * 0.9 + p.phase) * 3.2 : Math.sin(elapsed * 0.45 + p.phase) * 1.2;
        p.sp.position.set(fx + rx, p.oy + rise, fz + rz);
      }
    }

    if (id === 'typhoon') {
      floodMat.uniforms.uTime.value = elapsed;
      const riseT = Math.min(1, scenarioElapsed / 9.0);
      floodMesh.position.y = 0.06 + riseT * 0.16;
      floodMat.uniforms.uOpacity.value = 0.35 + riseT * 0.62;
      const gust = 0.5 + 0.5 * Math.sin(elapsed * 0.85) * Math.sin(elapsed * 2.1);
      sceneApi.setCameraShake?.(
        Math.sin(elapsed * 9.5) * 0.06 * gust,
        Math.cos(elapsed * 7.8) * 0.04 * gust,
        0,
        Math.sin(elapsed * 3.1) * 0.004 * gust
      );
      audio.setIntensity(0.85 + 0.45 * gust);
    } else if (id === 'hailstorm') {
      const n = hailInst.count;
      for (let i = 0; i < n; i += 1) {
        const h = hailSeeds[i];
        const cycle = (elapsed * h.speed + h.phase) % 1.45;
        let y;
        let bx = 0;
        let bz = 0;
        if (cycle < 0.72) {
          y = 26.0 * (1 - cycle / 0.72) + 0.12;
        } else {
          const bt = cycle - 0.72;
          const b1 = bt < 0.44 ? Math.sin((bt / 0.44) * Math.PI) * 1.65 : Math.sin(((bt - 0.44) / 0.29) * Math.PI) * 0.62;
          y = 0.12 + Math.max(0, b1);
          bx = h.bx * bt;
          bz = h.bz * bt;
        }
        dummy.position.set(fx + h.ox + bx, y, fz + h.oz + bz);
        dummy.rotation.set(elapsed * 6 + i, elapsed * 4, 0);
        dummy.scale.setScalar(h.sc);
        dummy.updateMatrix();
        hailInst.setMatrixAt(i, dummy.matrix);
      }
      hailInst.instanceMatrix.needsUpdate = true;
      if (scenarioElapsed >= nextHailSoundAt) {
        audio.triggerHailPelt(0.85 + rng() * 0.35);
        nextHailSoundAt = scenarioElapsed + 0.16 + rng() * 0.24;
      }
    } else if (id === 'earthquake') {
      const cycleIdx = Math.floor(scenarioElapsed / dur);
      const t = scenarioElapsed % dur;
      if (t < 1.2 && cycleIdx !== alarmPlayedCycle) {
        alarmPlayedCycle = cycleIdx;
        audio.triggerEarthquakeAlarm();
      }
      let shakeAmp = 0.04;
      let vertMul = 1.0;
      if (t >= 4 && t < 9) {
        const k = (t - 4) / 5;
        shakeAmp = 0.16 + k * 0.28;
        vertMul = 1.85;
      } else if (t >= 9 && t < 22) {
        const env = Math.sin(((t - 9) / 13) * Math.PI);
        shakeAmp = 0.46 + env * 0.54;
        vertMul = 0.85;
      } else if (t >= 22) {
        const decay = Math.exp(-(t - 22) * 0.35);
        const aftershock = Math.exp(-Math.pow((t - 26.2) * 1.4, 2)) * 0.34;
        shakeAmp = 0.32 * decay + aftershock;
      }

      const sx = (Math.sin(elapsed * 21.3) * 0.55 + Math.cos(elapsed * 34.7) * 0.45) * shakeAmp;
      const sy = (Math.sin(elapsed * 27.1) * 0.6 + Math.cos(elapsed * 16.4) * 0.4) * shakeAmp * 0.48 * vertMul;
      const sz = (Math.cos(elapsed * 19.8) * 0.55 + Math.sin(elapsed * 31.2) * 0.45) * shakeAmp;
      const roll = Math.sin(elapsed * 13.4) * 0.026 * shakeAmp;
      sceneApi.setCameraShake?.(sx, sy, sz, roll);
      audio.setIntensity(0.28 + shakeAmp * 1.45);

      if (campus.buildingsGroup) {
        const bAmp = Math.min(0.18, shakeAmp * 0.19);
        campus.buildingsGroup.position.set(Math.sin(elapsed * 17.6) * bAmp, 0, Math.cos(elapsed * 15.2) * bAmp);
      }

      const shouldCrouch = t >= 9.0 && t < 20.5;
      if (shouldCrouch !== eqCrouchActive) {
        eqCrouchActive = shouldCrouch;
        campus.life?.setDrillMode?.(shouldCrouch ? 'crouch' : 'evacuate', drill.refuges, null);
      }

      let power = 1.0;
      if (t < 4.2) {
        power = 1.0;
      } else if (t < 9.0) {
        power = Math.sin(elapsed * 37.0) * Math.cos(elapsed * 19.0) > 0.35 ? 0.18 : 1.0;
      } else if (t < 20.5) {
        const rare = Math.sin(elapsed * 43.0) * Math.cos(elapsed * 23.0) > 0.78;
        power = rare ? 0.04 + 0.12 * Math.abs(Math.sin(elapsed * 61.0)) : 0.04;
      } else {
        power = 0.38 + 0.14 * (0.5 + 0.5 * Math.sin(elapsed * 3.1));
      }
      campus.setPowerFlicker?.(power);

      const damageVis = t < 2.5 ? 0.65 : Math.min(1, 0.65 + (t - 2.5) / 4.0 * 0.35);
      fissureMat.opacity = damageVis * 0.98;
      puffMat.opacity = t < 2.0 ? 0.16 : Math.min(0.36, 0.16 + (t - 2.0) / 7.0 * 0.20);

      const nR = rubbleInst.count;
      const showRubble = t >= 2.8;
      rubbleInst.visible = showRubble;
      if (showRubble) {
        for (let i = 0; i < nR; i += 1) {
          const rb = rubbles[i];
          const lt = (elapsed + rb.phase) % rb.period;
          const fallY = rb.y0 - 0.5 * 14.0 * lt * lt;
          let y = fallY;
          if (y < 0.18) {
            const impactT = Math.sqrt(Math.max(0.01, (rb.y0 - 0.18) / 7.0));
            const bt = Math.max(0, lt - impactT);
            y = 0.18 + Math.max(0, Math.sin(Math.min(1, bt * 3.8) * Math.PI) * 0.72);
          }
          dummy.position.set(rb.x + rb.vx * Math.min(lt, 1.5), y, rb.z + rb.vz * Math.min(lt, 1.5));
          dummy.rotation.set(lt * 5.2 + i, lt * 3.8, lt * 4.1);
          dummy.scale.setScalar(rb.sc);
          dummy.updateMatrix();
          rubbleInst.setMatrixAt(i, dummy.matrix);
        }
        rubbleInst.instanceMatrix.needsUpdate = true;
        if (t < 23 && scenarioElapsed >= nextDebrisSoundAt) {
          audio.triggerDebrisImpact(0.75 + rng() * 0.45);
          nextDebrisSoundAt = scenarioElapsed + 0.55 + rng() * 0.9;
        }
      }

      bldFx.updateEarthquake(safeDt, elapsed, t, {
        cycleIdx,
        onCollapseBoom: (s) => audio.triggerCollapseBoom?.(s),
      });
      groundFx.updateEarthquake(safeDt, elapsed, t, {
        cycleIdx,
        onArcFlash: (s) => {
          audio.triggerArcFlash?.(s);
          flashStrength = Math.max(flashStrength, 0.95);
          sceneApi.setFlashBoost?.(0.95);
        },
        onPipeBurst: (s) => audio.triggerPipeBurst?.(s),
      });
      stormFx.updateEarthquakeLake(elapsed, t >= 4.0 ? Math.min(1, shakeAmp * 1.4) : 0);
      campus.setDisasterEnv?.({
        quakeShake: t >= 4.0 ? Math.min(1.4, shakeAmp * 1.6) : 0,
        lakeSeiche: t >= 4.0 ? Math.min(1.0, shakeAmp * 1.35) : 0,
        lamps: t >= 4.5 ? { mode: 'earthquake', intensity: Math.min(1, (t - 4.5) / 6.5), elapsed } : null,
      });
      ebikes?.setDisasterState?.(t >= 5.2
        ? { mode: 'earthquake', intensity: Math.min(1, (t - 5.2) / 4.0), elapsed }
        : null);
      if (t >= 6.0 && eqAlarmBikeCycle !== cycleIdx) {
        eqAlarmBikeCycle = cycleIdx;
        audio.triggerCarAlarm?.(0.85);
      }
    } else if (id === 'mudslide') {
      const t = scenarioElapsed % dur;
      const prog = Math.min(1, t / (dur * 0.65));
      const front = -0.38 + prog * 1.24;
      const depth = 0.78 + Math.min(1, prog * 1.35) * 0.72;
      mudMat.uniforms.uTime.value = elapsed;
      mudMat.uniforms.uFront.value = front;
      mudMat.uniforms.uDepth.value = depth;

      const dirX = 0.72;
      const dirZ = 0.69;
      const perpX = -dirZ;
      const perpZ = dirX;
      const nM = mudRockInst.count;
      for (let i = 0; i < nM; i += 1) {
        const rk = mudRocks[i];
        const fPos = front - rk.lag - ((elapsed * 0.045 + rk.phase) % 0.16) * 0.3;
        const visible = fPos > -0.52 && fPos < 0.56;
        if (!visible) {
          dummy.position.set(drill.cx, -20, drill.cz);
          dummy.scale.setScalar(0.001);
        } else {
          const wx = drill.cx + dirX * (fPos * drill.span) + perpX * rk.lateral;
          const wz = drill.cz + dirZ * (fPos * drill.span) + perpZ * rk.lateral;
          const bob = Math.abs(Math.sin(elapsed * 4.5 + rk.phase)) * 0.42;
          dummy.position.set(wx, depth + bob + 0.52, wz);
          dummy.rotation.set(elapsed * rk.spin[0], elapsed * rk.spin[1], elapsed * rk.spin[2]);
          dummy.scale.set(rk.scale[0], rk.scale[1], rk.scale[2]);
        }
        dummy.updateMatrix();
        mudRockInst.setMatrixAt(i, dummy.matrix);
      }
      mudRockInst.instanceMatrix.needsUpdate = true;

      const rum = 0.09 * Math.min(1, prog * 1.6);
      sceneApi.setCameraShake?.(
        Math.sin(elapsed * 14.2) * rum,
        Math.cos(elapsed * 11.7) * rum * 0.7,
        0,
        Math.sin(elapsed * 6.3) * 0.005 * prog
      );
      audio.setIntensity(0.75 + 0.55 * prog);
      if (prog > 0.10 && scenarioElapsed >= nextDebrisSoundAt) {
        audio.triggerDebrisImpact(0.65 + rng() * 0.45);
        nextDebrisSoundAt = scenarioElapsed + 0.9 + rng() * 1.4;
      }

      const cycleIdx = Math.floor(scenarioElapsed / dur);
      bldFx.updateMudslide(safeDt, elapsed, t, {
        flowDirX: 0.72,
        flowDirZ: 0.69,
        frontProgress: prog,
        cycleIdx,
        onCollapseBoom: (s) => audio.triggerCollapseBoom?.(s),
      });
      stormFx.updateMudslide(elapsed, { frontProgress: prog, flowDirX: 0.72, flowDirZ: 0.69 });
      if (scenarioElapsed >= nextMudArcAt && prog > 0.25) {
        const spots = groundFx.getArcSpots();
        if (spots.length > 0) {
          const [ax, az] = spots[Math.floor(rng() * spots.length) % spots.length];
          groundFx.triggerArc(ax, 4.8, az, '#ffd080');
          audio.triggerArcFlash?.(0.75);
          flashStrength = Math.max(flashStrength, 0.55);
        }
        nextMudArcAt = scenarioElapsed + 5.5 + rng() * 4.0;
      }
      groundFx.updateArcOnly(safeDt);
      campus.setDisasterEnv?.({
        mudFlow: { dx: 0.72, dz: 0.69, power: Math.min(1.15, prog * 1.35) },
        lakeMud: Math.min(1, prog * 1.5),
        lakeRise: Math.min(0.32, prog * 0.36),
        lamps: prog > 0.18
          ? { mode: 'mudslide', intensity: Math.min(1, prog * 1.25), dirX: 0.72, dirZ: 0.69, elapsed }
          : null,
      });
      ebikes?.setDisasterState?.(prog > 0.20
        ? { mode: 'mudslide', intensity: Math.min(1, (prog - 0.15) * 1.4), dirX: 0.72, dirZ: 0.69, elapsed }
        : null);
      campus.setPowerFlicker?.(prog > 0.35 ? (0.30 + 0.16 * Math.sin(elapsed * 19)) : 0.92);
    } else if (id === 'tornado') {
      const t = scenarioElapsed % dur;
      const u = t / dur;
      // 以可损毁焦点楼与开阔避难区中点为中心做紧凑 S 形扫掠，在楼宇与开阔区之间穿梭
      const focusBld = bldFx.getTargets()[0] || null;
      const ref0 = drill.refuges[0] || [drill.cx, drill.cz];
      const base = focusBld
        ? [(focusBld.cx + ref0[0]) * 0.5, (focusBld.cz + ref0[1]) * 0.5]
        : ref0;
      const pathAng = u * Math.PI * 2;
      const radX = Math.min(58, drill.spanX * 0.12);
      const radZ = Math.min(48, drill.spanZ * 0.10);
      const tx = base[0] + Math.sin(pathAng) * radX;
      const tz = base[1] + Math.sin(pathAng * 2.0) * radZ * 0.6;
      tornadoGroup.position.set(tx, 0, tz);
      campus.life?.setDrillHazard?.({ x: tx, z: tz });

      const intensity = u < 0.12 ? (0.55 + (u / 0.12) * 0.45) : u > 0.86 ? Math.max(0.40, 1.0 - (u - 0.86) / 0.14 * 0.60) : 1.0;
      outerFunnelMat.uniforms.uTime.value = elapsed;
      outerFunnelMat.uniforms.uIntensity.value = intensity;
      innerFunnelMat.uniforms.uTime.value = elapsed;
      innerFunnelMat.uniforms.uIntensity.value = intensity;
      wallCloudMat.uniforms.uTime.value = elapsed;
      dustCollarMat.uniforms.uTime.value = elapsed;
      const scXZ = 0.72 + 0.28 * intensity;
      outerFunnel.scale.set(scXZ, 1, scXZ);
      innerFunnel.scale.set(scXZ, 1, scXZ);
      dustCollar.scale.set(scXZ, intensity, scXZ);

      const funnelRadius = 28 * scXZ;
      const cycleIdx = Math.floor(scenarioElapsed / dur);
      bldFx.updateTornado(safeDt, elapsed, t, {
        tx,
        tz,
        funnelRadius,
        power: intensity,
        cycleIdx,
        onCollapseBoom: (s) => audio.triggerCollapseBoom?.(s),
      });
      stormFx.updateTornado(elapsed, { tx, tz, funnelRadius, power: intensity });
      if (scenarioElapsed >= nextTorArcAt && t >= 4.0) {
        const ax = tx + (rng() - 0.5) * 30;
        const az = tz + (rng() - 0.5) * 30;
        groundFx.triggerArc(ax, 7.2, az, '#52ffb2', 0.92);
        audio.triggerArcFlash?.(1.05);
        flashStrength = Math.max(flashStrength, 0.88);
        nextTorArcAt = scenarioElapsed + 2.8 + rng() * 2.0;
      }
      groundFx.updateArcOnly(safeDt);
      campus.setDisasterEnv?.({
        tornado: { x: tx, z: tz, radius: 138, power: intensity * 1.15 },
        lamps: { mode: 'tornado', intensity, hazardX: tx, hazardZ: tz, radius: 132, elapsed },
      });
      ebikes?.setDisasterState?.({ mode: 'tornado', intensity, hazardX: tx, hazardZ: tz, elapsed });
      campus.setPowerFlicker?.(t >= 4.5 ? (Math.sin(elapsed * 29) > 0.35 ? 0.12 : 0.62) : 1.0);

      const nT = torDebInst.count;
      for (let i = 0; i < nT; i += 1) {
        const d = torDebData[i];
        const hFrac = (d.hFrac + elapsed * d.riseSpd) % 1.0;
        const y = 1.5 + hFrac * 96;
        const funnelR = (6.0 + Math.pow(hFrac, 1.4) * 24) * scXZ + d.radPad * (0.45 + hFrac * 0.7);
        const a = d.ang + elapsed * d.angSpd;
        dummy.position.set(Math.cos(a) * funnelR, y, Math.sin(a) * funnelR);
        dummy.rotation.set(elapsed * 5.2 + i, a, elapsed * 4.1);
        dummy.scale.set(d.sc[0], d.sc[1], d.sc[2]);
        dummy.updateMatrix();
        torDebInst.setMatrixAt(i, dummy.matrix);
      }
      torDebInst.instanceMatrix.needsUpdate = true;

      const dist = Math.hypot(fx - tx, fz - tz);
      const prox = Math.max(0.20, Math.min(1.0, 1.25 - dist / Math.max(120, drill.span * 0.55)));
      const amp = 0.16 * prox * intensity;
      sceneApi.setCameraShake?.(
        Math.sin(elapsed * 16.5) * amp,
        Math.cos(elapsed * 13.1) * amp * 0.65,
        0,
        Math.sin(elapsed * 7.2) * 0.008 * prox
      );
      audio.setIntensity(0.75 + prox * 0.75);
    } else if (id === 'aurora') {
      for (const mat of auroraCurtains) mat.uniforms.uTime.value = elapsed;
      starMat.uniforms.uTime.value = elapsed;
      const t = scenarioElapsed % dur;
      let gic = 1.0;
      if (t >= 9 && t < 19) gic = 0.78 + 0.52 * Math.sin(elapsed * 1.35);
      else if (t >= 19 && t < 24) gic = Math.sin(elapsed * 22) > 0.82 ? 0.45 : 0.08;
      else if (t >= 24) gic = 0.08 + 0.92 * Math.min(1, (t - 24) / 3.5);
      campus.setPowerFlicker?.(gic);
    }
  }

  let prewarmPromise = null;
  let prewarmQueue = null;
  let prewarmIndex = 0;
  let prewarmTimer = 0;
  const DISASTER_SCENARIO_IDS = ['earthquake', 'mudslide', 'tornado', 'aurora'];
  const preparedScenarios = new Set(); // 着色器程序已编译
  const warmedScenarios = new Set(); // 已完成首次实景渲染（uniform/VAO/贴图首次上传）

  function collectMaterialPrewarmJobs(root, shadowEnabled, seenMats = null) {
    const groups = new Map();
    root.traverse((obj) => {
      if (!(obj.isMesh || obj.isPoints || obj.isLine || obj.isSprite)) return;
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (const mat of mats) {
        if (!mat) continue;
        if (seenMats) {
          if (seenMats.has(mat)) continue;
          seenMats.add(mat);
        }
        let batch = groups.get(mat);
        if (!batch) {
          batch = { objects: [] };
          groups.set(mat, batch);
        }
        batch.objects.push(obj);
      }
    });
    return [...groups.values()].map((batch) => ({
      shadowEnabled,
      root: {
        traverse(fn) {
          for (const obj of batch.objects) fn(obj);
        },
        traverseVisible() {},
      },
    }));
  }

  function compilePrewarmJob(job) {
    const renderer = sceneApi.renderer;
    if (!renderer || typeof sceneApi.warmUpCompileRoot !== 'function') return false;
    const programs = renderer.info?.programs;
    const before = programs ? programs.length : 0;
    const prevShadow = Boolean(renderer.shadowMap?.enabled);
    if (job.shadowEnabled === false && prevShadow) renderer.shadowMap.enabled = false;
    try {
      sceneApi.warmUpCompileRoot(job.root);
    } finally {
      if (renderer.shadowMap) renderer.shadowMap.enabled = prevShadow;
    }
    return (programs ? programs.length : 0) > before;
  }

  function cancelPrewarmTimers() {
    if (prewarmTimer) {
      window.clearTimeout(prewarmTimer);
      prewarmTimer = 0;
    }
  }

  function schedulePrewarmTick(delay = 0) {
    cancelPrewarmTimers();
    if (!prewarmQueue) return;
    prewarmTimer = window.setTimeout(() => {
      prewarmTimer = 0;
      runPrewarmSlice();
    }, Math.max(0, delay));
  }

  function runPrewarmSlice() {
    if (!prewarmQueue) return;
    if (active) {
      schedulePrewarmTick(260);
      return;
    }
    if (prewarmIndex >= prewarmQueue.length) {
      prewarmQueue = null;
      for (const disasterId of DISASTER_SCENARIO_IDS) preparedScenarios.add(disasterId);
      return;
    }
    const job = prewarmQueue[prewarmIndex];
    prewarmIndex += 1;
    let createdProgram = false;
    try {
      createdProgram = compilePrewarmJob(job);
    } catch {
      createdProgram = false;
    }
    // 每个新程序之间留出间隔，让 GPU 驱动异步完成链接，避免一次性排队导致主线程/合成帧长时间阻塞
    schedulePrewarmTick(createdProgram ? 80 : 0);
  }

  function collectFlaggedRoot() {
    const flaggedObjects = [];
    sceneApi.scene?.traverse((obj) => {
      if (!(obj.isMesh || obj.isPoints || obj.isLine || obj.isSprite)) return;
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      if (mats.some((mat) => mat?.userData?.prewarmExtreme)) flaggedObjects.push(obj);
    });
    if (flaggedObjects.length === 0) return null;
    return {
      traverse(fn) {
        for (const obj of flaggedObjects) fn(obj);
      },
      traverseVisible() {},
    };
  }

  function compileSubtree(root, shadowEnabled = true) {
    if (!root) return;
    const renderer = sceneApi.renderer;
    if (!renderer || typeof sceneApi.warmUpCompileRoot !== 'function') return;
    const prevShadow = Boolean(renderer.shadowMap?.enabled);
    if (shadowEnabled === false && prevShadow) renderer.shadowMap.enabled = false;
    try {
      sceneApi.warmUpCompileRoot(root);
    } finally {
      if (renderer.shadowMap && prevShadow) renderer.shadowMap.enabled = true;
    }
  }

  // 分片编译：按 demoRoot 的直接子分组逐个编译，超过预算就让出一帧，避免一次同步编译把加载小猫动画卡死
  async function compileSubtreeSliced(root, shadowEnabled = true, sliceBudgetMs = 90) {
    if (!root) return;
    const renderer = sceneApi.renderer;
    if (!renderer || typeof sceneApi.warmUpCompileRoot !== 'function') return;
    const prevShadow = Boolean(renderer.shadowMap?.enabled);
    if (shadowEnabled === false && prevShadow) renderer.shadowMap.enabled = false;
    try {
      const children = Array.isArray(root.children) ? root.children.slice() : [];
      if (children.length === 0) {
        sceneApi.warmUpCompileRoot(root);
      } else {
        let sliceStart = performance.now();
        for (const child of children) {
          sceneApi.warmUpCompileRoot(child);
          if (performance.now() - sliceStart >= sliceBudgetMs) {
            await yieldFrame(80);
            sliceStart = performance.now();
          }
        }
      }
    } finally {
      if (renderer.shadowMap && prevShadow) renderer.shadowMap.enabled = true;
    }
  }

  function isScenarioPrepared(id) {
    const spec = getExtremeScenario(id);
    if (!spec) return true;
    // 仅编译着色器还不够：首次实景渲染仍会初始化材质 uniform/VAO/几何缓冲，需在加载遮罩下渲染稳定后才算就绪
    return spec.group !== 'disaster' || warmedScenarios.has(id);
  }

  function markScenarioWarmed(id) {
    const spec = getExtremeScenario(id);
    if (spec?.group === 'disaster') warmedScenarios.add(id);
  }

  function areDisastersPrepared() {
    return DISASTER_SCENARIO_IDS.every((id) => preparedScenarios.has(id));
  }

  // 四个灾害模式共用的加载期素材准备：加载遮罩可见时一次性编译演练引擎全部灾害材质与隐藏变体，
  // 完成后四类灾害共用结果，避免点击强震等重型场景时在主线程同步编译约 1 秒造成卡顿。
  async function prepareDisasterAssets() {
    if (areDisastersPrepared()) return true;
    // 常规空闲预编译队列与本轮准备内容重复，先停掉避免与本次编译抢占主线程
    cancelPrewarmTimers();
    prewarmQueue = null;
    await compileSubtreeSliced(demoRoot, true);
    await yieldFrame(80);
    if (auroraGroup) await compileSubtreeSliced(auroraGroup, false);
    await yieldFrame(80);
    compileSubtree(collectFlaggedRoot(), true);
    for (const disasterId of DISASTER_SCENARIO_IDS) preparedScenarios.add(disasterId);
    return true;
  }

  function prepareScenario(id) {
    const spec = getExtremeScenario(id);
    if (!spec || spec.group !== 'disaster') return Promise.resolve(true);
    return prepareDisasterAssets();
  }

  function prewarm() {
    if (prewarmPromise) return prewarmPromise;
    const jobs = [];
    // 优先队列：暴雨回退湖面材质、极光无阴影幕帘、强震/龙卷风专属材质，保证打开面板后最快可点击
    const flaggedRoot = collectFlaggedRoot();
    if (flaggedRoot) {
      jobs.push({
        shadowEnabled: true,
        root: flaggedRoot,
      });
    }
    jobs.push(...collectMaterialPrewarmJobs(auroraGroup, false));
    const seenMats = new Set();
    if (eqGroup) jobs.push(...collectMaterialPrewarmJobs(eqGroup, true, seenMats));
    if (tornadoGroup) jobs.push(...collectMaterialPrewarmJobs(tornadoGroup, true, seenMats));
    // 其余演练引擎自身各场景材质（含隐藏分组；traverse 不依赖 visible），已入队材质自动跳过
    jobs.push(...collectMaterialPrewarmJobs(demoRoot, true, seenMats));
    prewarmQueue = jobs;
    prewarmIndex = 0;
    if (jobs.length > 0) schedulePrewarmTick(0);
    prewarmPromise = Promise.resolve(true);
    return prewarmPromise;
  }

  function dispose() {
    cancelPrewarmTimers();
    prewarmQueue = null;
    stop({ silent: true });
    audio.dispose();
    bldFx.dispose();
    groundFx.dispose();
    stormFx.dispose();
    sceneApi.scene.remove(demoRoot);
    demoRoot.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (const m of mats) {
        if (m.map && typeof m.map.dispose === 'function') m.map.dispose();
        if (typeof m.dispose === 'function') m.dispose();
      }
    });
  }

  return {
    startScenario,
    stop,
    nextScenario: () => stepScenario(1),
    prevScenario: () => stepScenario(-1),
    replayScenario: () => { if (scenario) startScenario(scenario.id, { autoPlay, flyCamera: false }); },
    setAutoPlay(flag) {
      autoPlay = Boolean(flag);
      emitState();
    },
    isAutoPlay: () => autoPlay,
    setAudioEnabled(flag) {
      const ok = audio.setEnabled(Boolean(flag));
      emitState();
      return ok;
    },
    isAudioEnabled: () => audio.isEnabled(),
    flyToScenicView,
    setQuality(tier) {
      qualityTier = tier || 'high';
      applyQualityCounts();
    },
    isActive: () => active,
    getState,
    prewarm,
    isScenarioPrepared,
    markScenarioWarmed,
    areDisastersPrepared,
    prepareScenario,
    prepareDisasterAssets,
    update,
    dispose,
  };
}
