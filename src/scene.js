// 场景模块：渲染器、渐变天空穹顶、24小时太阳/月光星空系统、动态 PMREM 环境反射、阴影与轻量后处理。
import * as THREE from 'three';
import {
  LIGHTING_PRESETS,
  SEASON_PRESETS,
  SOLAR_PRESET_HOURS,
  WEATHER_PRESETS,
  evaluateSolarPreset,
  getSnowTier,
  isPeacefulNightPreset,
  resolveWeatherPref,
} from './config.js';
import { createPostProcessor } from './postprocess.js';
import {
  isHdriEnabled,
  isHdriPreset,
  getHdriEnvTarget,
  getHdriEnvScale,
  preloadHdriEnv,
  getSkyTexture,
  preloadSkyTexture,
} from './hdri.js';

function createFallbackSkyPixel() {
  const tex = new THREE.DataTexture(new Uint8Array([128, 160, 200, 255]), 1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  return tex;
}

function createSkyDome(radius = 2800, enableClouds = true) {
  const geometry = new THREE.SphereGeometry(radius, 40, 24);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#2e72bd') },
      midColor: { value: new THREE.Color('#86bee6') },
      horizonColor: { value: new THREE.Color('#eef2ea') },
      sunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() },
      sunColor: { value: new THREE.Color('#fff0d0') },
      sunBoost: { value: 1.0 },
      uStarIntensity: { value: 0.0 },
      uMoonIntensity: { value: 0.0 },
      uTime: { value: 0.0 },
      uCloudDensity: { value: enableClouds ? 0.48 : 0.0 },
      uCloudSpeed: { value: 1.0 },
      uCloudLow: { value: 0.0 },
      uCloudColor: { value: new THREE.Color('#ffffff') },
      uCloudShadowColor: { value: new THREE.Color('#8ba9cc') },
      uSkyTex: { value: createFallbackSkyPixel() },
      uSkyTexMix: { value: 0.0 },
      uSkyRotY: { value: 0.0 },
      uSkyExposure: { value: 1.0 },
      uSkyTint: { value: new THREE.Color('#ffffff') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform float sunBoost;
      uniform float uStarIntensity;
      uniform float uMoonIntensity;
      uniform float uTime;
      uniform float uCloudDensity;
      uniform float uCloudSpeed;
      uniform float uCloudLow;
      uniform vec3 uCloudColor;
      uniform vec3 uCloudShadowColor;
      uniform sampler2D uSkyTex;
      uniform float uSkyTexMix;
      uniform float uSkyRotY;
      uniform float uSkyExposure;
      uniform vec3 uSkyTint;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += amp * vnoise(p);
          p = rot * p * 2.06 + vec2(13.7, 9.2);
          amp *= 0.5;
        }
        return v;
      }

      // 中/低画质云层：2 个八度并归一化到与原 4 八度相近的幅值，减少天空像素噪声采样
      float fbmLow(vec2 p) {
        float v = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 2; i++) {
          v += amp * vnoise(p);
          p = rot * p * 2.06 + vec2(13.7, 9.2);
          amp *= 0.5;
        }
        return v * 1.25;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
        col = mix(col, topColor, smoothstep(0.18, 0.82, h));

        // 柔和瑞利/米氏散射太阳晕光（夜间由银月盘与月晕接管）
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += sunColor * pow(sunAmt, 6.0) * 0.14 * sunBoost * (1.0 - smoothstep(0.35, 0.95, h));
        col += sunColor * pow(sunAmt, 24.0) * 0.28 * sunBoost;
        col += sunColor * pow(sunAmt, 360.0) * 1.05 * sunBoost;
        if (uMoonIntensity > 0.02) {
          float moonDisc = smoothstep(0.9986, 0.9994, sunAmt);
          float moonHalo = pow(sunAmt, 42.0) * 0.18 + pow(sunAmt, 10.0) * 0.06;
          col += vec3(0.84, 0.91, 1.0) * (moonDisc * 1.15 + moonHalo) * uMoonIntensity;
        }

        // 程序化缓慢飘动的蓬松立体感云层
        float cloudVis = 0.0;
        if (uCloudDensity > 0.01 && dir.y > 0.015) {
          vec2 wind = vec2(uTime * 0.0085 * uCloudSpeed, uTime * 0.0032 * uCloudSpeed);
          vec2 cuv = dir.xz / (dir.y + 0.24) * 1.15 + wind;
          float shape;
          if (uCloudLow < 0.5) {
            float baseN = fbm(cuv);
            float detailN = fbm(cuv * 2.35 - wind * 1.4);
            shape = baseN * 0.72 + detailN * 0.28;
          } else {
            shape = fbmLow(cuv);
          }
          float thresh = mix(0.68, 0.40, clamp(uCloudDensity, 0.0, 1.0));
          float cloudMask = smoothstep(thresh, thresh + 0.22, shape);

          // 朝向太阳方向偏移采样，营造云顶亮银边与云底冷柔阴影
          vec2 sunStep = normalize(sunDir.xz + vec2(0.0001)) * 0.14;
          float litN = uCloudLow < 0.5 ? fbm(cuv + sunStep) : fbmLow(cuv + sunStep);
          float shade = clamp(0.42 + (shape - litN) * 2.1 + pow(sunAmt, 5.0) * 0.45, 0.0, 1.0);
          vec3 cloudCol = mix(uCloudShadowColor, uCloudColor, shade);
          cloudCol += sunColor * pow(sunAmt, 10.0) * 0.35 * sunBoost * (1.0 - cloudMask * 0.55);

          float horizonFade = smoothstep(0.015, 0.24, dir.y) * (1.0 - smoothstep(0.88, 1.0, dir.y) * 0.15);
          cloudVis = cloudMask * horizonFade * 0.86;
          col = mix(col, cloudCol, cloudVis);
        }

        // 晴夜程序化星穹（双层闪烁星点，自动避开低空雾层并受云量遮蔽）
        if (uStarIntensity > 0.01 && dir.y > 0.04) {
          vec2 suv1 = dir.xz / (dir.y + 0.32) * 58.0;
          vec2 cell1 = floor(suv1);
          vec2 f1 = fract(suv1) - 0.5;
          float r1 = hash21(cell1);
          float star1 = 0.0;
          if (r1 > 0.945) {
            vec2 off1 = vec2(hash21(cell1 + 17.3) - 0.5, hash21(cell1 + 31.7) - 0.5) * 0.58;
            float d1 = length(f1 - off1);
            float tw = 0.68 + 0.32 * sin(uTime * (1.4 + fract(r1 * 47.0) * 2.2) + r1 * 90.0);
            star1 = smoothstep(0.14, 0.02, d1) * tw;
          }
          vec2 suv2 = dir.xz / (dir.y + 0.44) * 116.0;
          vec2 cell2 = floor(suv2);
          vec2 f2 = fract(suv2) - 0.5;
          float r2 = hash21(cell2 + 91.1);
          float star2 = 0.0;
          if (r2 > 0.968) {
            vec2 off2 = vec2(hash21(cell2 + 43.1) - 0.5, hash21(cell2 + 12.9) - 0.5) * 0.56;
            float d2 = length(f2 - off2);
            star2 = smoothstep(0.13, 0.02, d2) * 0.65;
          }
          float starAltFade = smoothstep(0.05, 0.30, dir.y);
          float skyClear = 1.0 - clamp(cloudVis * 1.12, 0.0, 0.96);
          vec3 starCol = mix(vec3(0.84, 0.90, 1.0), vec3(1.0, 0.95, 0.85), fract(r1 * 23.0));
          col += starCol * (star1 + star2) * starAltFade * skyClear * uStarIntensity * 0.95;
        }

        // 实拍 2K 全景云层天空混合（地平线自然溶入大气雾色，水面倒影同步呈现真实云层）
        if (uSkyTexMix > 0.005) {
          float cs = cos(uSkyRotY);
          float sn = sin(uSkyRotY);
          vec3 rdir = vec3(dir.x * cs - dir.z * sn, dir.y, dir.x * sn + dir.z * cs);
          float eu = atan(rdir.z, rdir.x) / 6.28318530718 + 0.5;
          float ev = asin(clamp(rdir.y, -1.0, 1.0)) / 3.14159265359 + 0.5;
          vec3 photoSrgb = texture2D(uSkyTex, vec2(eu, ev)).rgb;
          vec3 photoLin = pow(max(photoSrgb, vec3(0.0)), vec3(2.2)) * uSkyTint * uSkyExposure;
          // 柔和提亮暗云底并微降天顶宝蓝饱和度，呈现通透暖润的建筑漫游天空质感
          float pLuma = dot(photoLin, vec3(0.2126, 0.7152, 0.0722));
          photoLin = mix(vec3(pLuma), photoLin, 0.74);
          photoLin = mix(photoLin, photoLin * 0.82 + vec3(0.18, 0.19, 0.20), 0.26);
          // 叠加柔和太阳方向晕光以匹配主光方位
          photoLin += sunColor * pow(sunAmt, 14.0) * 0.18 * sunBoost;
          // 地平线大气雾过渡，避免生硬切线
          float horBlend = smoothstep(0.0, 0.22, max(dir.y, 0.0));
          photoLin = mix(horizonColor, photoLin, horBlend);
          col = mix(col, photoLin, uSkyTexMix);
        }

        // 地平线以下与雾色平滑融合，消除生硬天际切缝
        float below = smoothstep(-0.02, 0.05, dir.y);
        col = mix(horizonColor, col, below);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = -100;
  mesh.layers.enable(1);
  return mesh;
}

// 基于当前时段天空与地面色调程序化生成动态 PMREM 环境贴图（零外网资源，供玻璃/水面/湿路面/金属枪械反射）
function createSkyEnvMap(pmremGenerator, renderer, preset, presetKey) {
  const envScene = new THREE.Scene();
  const dome = createSkyDome(30, true);
  dome.material.depthTest = true;
  dome.material.depthWrite = false;
  const u = dome.material.uniforms;
  u.topColor.value.set(preset.skyTop);
  u.midColor.value.set(preset.skyMid);
  u.horizonColor.value.set(preset.skyHorizon);
  u.sunColor.value.set(preset.sunColor);
  u.sunDir.value.set(...preset.sunOffset).normalize();
  u.sunBoost.value = (presetKey === 'dawn' || presetKey === 'apocalypse') ? 1.45 : 1.15;
  u.uCloudDensity.value = preset.cloudDensity ?? 0.45;
  u.uCloudColor.value.set(preset.cloudColor || '#ffffff');
  u.uCloudShadowColor.value.set(preset.cloudShadowColor || '#8ba9cc');
  envScene.add(dome);

  // 估算：下半球地面漫反射反弹面，使向上反射与侧向漫反射过渡自然
  const groundGeo = new THREE.SphereGeometry(29.2, 24, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  const groundMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(preset.hemiGround).multiplyScalar(0.85),
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(groundGeo, groundMat));

  // 主高光柔光板（在金属/玻璃/湿路面上拉出清晰的天光高光带）
  const sunDir = new THREE.Vector3(...preset.sunOffset).normalize();
  const sunCardGeo = new THREE.PlaneGeometry(14, 14);
  const sunCardMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(preset.sunColor).multiplyScalar(presetKey === 'dawn' ? 2.4 : presetKey === 'apocalypse' ? 2.6 : 2.2),
    side: THREE.DoubleSide,
  });
  const sunCard = new THREE.Mesh(sunCardGeo, sunCardMat);
  sunCard.position.copy(sunDir).multiplyScalar(22);
  sunCard.lookAt(0, 0, 0);
  envScene.add(sunCard);

  const extraDisposables = [groundGeo, groundMat, sunCardGeo, sunCardMat];

  // 夜间/暮色在低仰角补入冷暖点状反射卡，令湿润沥青、玻璃幕墙与水面呈现出柔和夜景高光
  if (presetKey === 'dawn' || presetKey === 'apocalypse' || presetKey === 'dusk' || presetKey === 'night') {
    const accentCards = presetKey === 'dawn'
      ? [
          { dir: [1, 0.28, 0.8], col: '#ffad5c', mul: 2.2, size: 7.5 },
          { dir: [-1, 0.34, 0.6], col: '#4ec9e8', mul: 2.0, size: 8.5 },
          { dir: [-0.4, 0.24, -1], col: '#ffb96b', mul: 1.7, size: 7.0 },
          { dir: [0.5, 0.45, -0.9], col: '#7db7e8', mul: 1.5, size: 9.0 },
        ]
      : presetKey === 'apocalypse'
        ? [
            { dir: [0.9, 0.25, 0.7], col: '#ff7a42', mul: 2.4, size: 8.0 },
            { dir: [-1, 0.3, -0.5], col: '#d45a3a', mul: 1.8, size: 8.5 },
            { dir: [0.2, 0.4, -1], col: '#8fa3b8', mul: 1.1, size: 8.0 },
          ]
        : presetKey === 'night'
          ? [
              { dir: [0.9, 0.20, 0.7], col: '#ffbc6b', mul: 1.8, size: 7.5 },
              { dir: [-0.9, 0.22, -0.6], col: '#ffca7a', mul: 1.4, size: 7.5 },
              { dir: [-0.3, 0.55, 0.8], col: '#6d94c8', mul: 1.3, size: 9.5 },
            ]
          : [
              { dir: [-1, 0.22, 0.4], col: '#ffae66', mul: 2.0, size: 9.0 },
              { dir: [0.8, 0.32, -0.7], col: '#8faee0', mul: 1.2, size: 8.5 },
            ];
    for (const c of accentCards) {
      const g = new THREE.PlaneGeometry(c.size, c.size * 0.55);
      const m = new THREE.MeshBasicMaterial({
        color: new THREE.Color(c.col).multiplyScalar(c.mul),
        side: THREE.DoubleSide,
      });
      const card = new THREE.Mesh(g, m);
      card.position.set(c.dir[0], c.dir[1], c.dir[2]).normalize().multiplyScalar(23);
      card.lookAt(0, 0, 0);
      envScene.add(card);
      extraDisposables.push(g, m);
    }
  }

  const prevTone = renderer?.toneMapping;
  const rt = pmremGenerator.fromScene(envScene, 0.035);
  if (renderer && prevTone !== undefined) {
    renderer.toneMapping = prevTone;
  }

  dome.geometry.dispose();
  dome.material.dispose();
  for (const item of extraDisposables) item.dispose();
  return rt;
}

export function createScene(container, campusCenter = { x: -48, z: 15 }, span = 750, initialPresetKey = 'afternoon') {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#dceae8');
  // 估算：按校区跨度自适应雾效距离，兼顾瘦西湖与 1km 级扬子津校区视野
  const fogNear = Math.max(850, Math.round(span * 1.15));
  const fogFar = Math.max(2600, Math.round(span * 3.1));
  scene.fog = new THREE.Fog('#dceae8', fogNear, fogFar);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.5, 5200);
  camera.position.set(240, 360, 420);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    logarithmicDepthBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // 阴影更新降频（全档生效）：关闭逐帧自动重绘，改由 updateShadowFocus / applyLightingAndSeason / setQuality
  // 按「视锥变化、时段/季节/画质切换」即时触发，鸟瞰低频、人视隔帧刷新动态投影，省去每帧整场景阴影通道
  renderer.shadowMap.autoUpdate = false;
  // three 默认 debug.checkShaderErrors=true：每个程序链接后都会同步调 getProgramInfoLog 等编译完成，
  // 实测本机 97 个程序串行阻塞约 20 秒，KHR_parallel_shader_compile 并行编译被废掉；默认关闭以保证加载流畅，
  // 需要排查着色器编译错误时给页面加 ?shaderdebug=1 重新开启。
  renderer.debug.checkShaderErrors = new URLSearchParams(window.location.search).has('shaderdebug');
  container.replaceChildren(renderer.domElement);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envCache = new Map();
  // 首屏稳定后按空闲帧分批预热常用时段 PMREM，消除首次切夜色/霞光/午夜/凌晨的同步烘培卡顿
  const prewarmQueue = ['dusk', 'night', 'apocalypse', 'dawn', 'morning'];
  const scheduleIdle = typeof window.requestIdleCallback === 'function'
    ? (fn) => window.requestIdleCallback(fn, { timeout: 2500 })
    : (fn) => window.setTimeout(fn, 240);
  function runNextEnvPrewarm() {
    while (prewarmQueue.length > 0) {
      const k = prewarmQueue.shift();
      if (!envCache.has(k) && LIGHTING_PRESETS[k]) {
        envCache.set(k, createSkyEnvMap(pmremGenerator, renderer, LIGHTING_PRESETS[k], k));
        break;
      }
    }
    if (prewarmQueue.length > 0) scheduleIdle(runNextEnvPrewarm);
  }
  window.setTimeout(() => scheduleIdle(runNextEnvPrewarm), 3500);
  const postProcessor = createPostProcessor(renderer);
  if (postProcessor.supported) {
    renderer.toneMapping = THREE.NoToneMapping;
  }

  const skyDome = createSkyDome();
  scene.add(skyDome);

  const hemisphere = new THREE.HemisphereLight('#d9eeff', '#6f8562', 1.05);
  scene.add(hemisphere);

  // 主阳光：阴影相机严格以当前校区几何中心为瞄准点，视锥按校区跨度自适应
  const sun = new THREE.DirectionalLight('#fff2d8', 2.35);
  sun.castShadow = true;
  sun.target.position.set(campusCenter.x, 0, campusCenter.z);
  scene.add(sun.target);
  const shadowHalf = Math.max(480, Math.round(span * 0.65));
  sun.shadow.camera.left = -shadowHalf;
  sun.shadow.camera.right = shadowHalf;
  sun.shadow.camera.top = shadowHalf;
  sun.shadow.camera.bottom = -shadowHalf;
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = Math.max(1400, shadowHalf * 3);
  // 高画质 4096 阴影贴图（独显可显著锐化窗框/屋檐/树叶镂空投影，且按需更新不耗逐帧算力）
  const maxShadowTex = Math.min(4096, renderer.capabilities?.maxTextureSize || 2048);
  sun.shadow.mapSize.set(maxShadowTex, maxShadowTex);
  sun.shadow.bias = -0.00028;
  sun.shadow.normalBias = 0.038;
  scene.add(sun);

  // 柔和补光，提升建筑背阴面层次感
  const fillLight = new THREE.DirectionalLight('#a6c9e8', 0.45);
  fillLight.position.set(campusCenter.x - 240, 180, campusCenter.z - 260);
  scene.add(fillLight);

  // 坐标轴置于当前校区本地原点 (0, 0.5, 0)，估算臂长 90 米。
  const axes = new THREE.AxesHelper(90);
  axes.position.set(0, 0.5, 0);
  axes.visible = false;
  scene.add(axes);

  const listeners = new Set();
  const qualityListeners = new Set();
  const seasonListeners = new Set();
  const weatherListeners = new Set();
  let center = { ...campusCenter };
  let campusSpan = span;
  let campusShadowHalf = shadowHalf;
  let currentLightOffset = [260, 340, 220];
  let currentPresetKey = 'afternoon';
  let currentPreset = LIGHTING_PRESETS.afternoon;
  let currentSolarHour = SOLAR_PRESET_HOURS.afternoon;
  let currentSeasonKey = 'summer';
  let currentWeatherKey = 'clear';
  let atmosphereOverride = null;
  let baseSunIntensity = 3.65;
  let baseHemiIntensity = 0.44;
  let baseExposure = 1.04;
  let basePostParams = { bloomStrength: 0.18, bloomThreshold: 1.0, exposure: 1.04, vignette: 0.16, gradeTint: '#ffffff', saturation: 0.92 };
  const cameraShake = { x: 0, y: 0, z: 0, roll: 0 };
  const _blendBase = new THREE.Color();
  const _blendTint = new THREE.Color();
  function blendHex(baseHex, tintHex, amt) {
    if (!amt || !tintHex) return baseHex;
    _blendBase.set(baseHex).lerp(_blendTint.set(tintHex), amt);
    return `#${_blendBase.getHexString()}`;
  }
  function getEffectivePreset() {
    let p = currentPreset || LIGHTING_PRESETS.afternoon;
    const s = SEASON_PRESETS[currentSeasonKey];
    const isCombatTime = currentPresetKey === 'apocalypse' || currentPresetKey === 'dawn';
    const isNightDark = !isCombatTime && isPeacefulNightPreset(currentPresetKey, p);
    const isDusk = !isCombatTime && currentPresetKey === 'dusk';
    if (s && s.mixStrength && !isCombatTime) {
      const amt = s.mixStrength * (isNightDark ? 0.22 : isDusk ? 0.55 : 1.0);
      p = {
        ...p,
        skyTop: blendHex(p.skyTop, s.skyTopTint, amt),
        skyMid: blendHex(p.skyMid, s.skyMidTint, amt),
        skyHorizon: blendHex(p.skyHorizon, s.horizonTint, amt),
        fogColor: blendHex(p.fogColor, s.fogTint, amt),
        sunColor: blendHex(p.sunColor, s.sunTint, amt * 0.85),
        hemiSky: blendHex(p.hemiSky, s.hemiSkyTint, amt),
        hemiGround: blendHex(p.hemiGround, s.hemiGroundTint, amt),
        gradeTint: blendHex(p.gradeTint, s.gradeTint, amt * 0.8),
        fogScale: p.fogScale ? [p.fogScale[0] * (s.fogMul || 1), p.fogScale[1] * (s.fogMul || 1)] : p.fogScale,
      };
    }
    const snowTier = getSnowTier(currentWeatherKey);
    if (!isCombatTime && currentWeatherKey === 'rain') {
      const rainAmt = isNightDark ? 0.78 : isDusk ? 0.52 : 1.0;
      p = {
        ...p,
        skyTop: blendHex(p.skyTop, isNightDark ? '#070d16' : '#526578', 0.72 * rainAmt),
        skyMid: blendHex(p.skyMid, isNightDark ? '#0f1b2a' : '#788b9c', 0.76 * rainAmt),
        skyHorizon: blendHex(p.skyHorizon, isNightDark ? '#1c2b3c' : '#a4b4bf', 0.80 * rainAmt),
        fogColor: blendHex(p.fogColor, isNightDark ? '#142232' : '#9baab5', 0.82 * rainAmt),
        sunColor: blendHex(p.sunColor, isNightDark ? '#6f89a6' : '#c4d2de', 0.78 * rainAmt),
        sunIntensity: p.sunIntensity * (isNightDark ? 0.55 : isDusk ? 0.48 : 0.28),
        hemiSky: blendHex(p.hemiSky, isNightDark ? '#2c4158' : '#94a8b8', 0.68 * rainAmt),
        hemiGround: blendHex(p.hemiGround, isNightDark ? '#101820' : '#4a5856', 0.55 * rainAmt),
        hemiIntensity: (p.hemiIntensity ?? 0.5) * (isNightDark ? 1.05 : isDusk ? 1.10 : 1.28),
        gradeTint: blendHex(p.gradeTint || '#ffffff', isNightDark ? '#cadcf0' : '#d2dee8', 0.64 * rainAmt),
        exposure: (p.exposure ?? 1.04) * (isNightDark ? 0.96 : isDusk ? 0.96 : 0.88),
        cloudDensity: Math.max(0.90, p.cloudDensity || 0.5),
        cloudColor: isNightDark ? '#1b2c40' : isDusk ? '#848da0' : '#b4c2cc',
        cloudShadowColor: isNightDark ? '#070f1a' : p.cloudShadowColor,
        fogScale: p.fogScale ? [p.fogScale[0] * 0.42, p.fogScale[1] * 0.38] : [0.64, 1.52],
        starIntensity: 0.0,
        moonIntensity: (p.moonIntensity ?? 0) * 0.15,
        rain: true,
      };
    } else if (!isCombatTime && currentWeatherKey === 'fog') {
      const fogTint = isNightDark ? '#1b2a3c' : isDusk ? '#b8a9ae' : '#dce6ea';
      const horTint = isNightDark ? '#26374b' : isDusk ? '#ccb4aa' : '#e3ecee';
      p = {
        ...p,
        skyMid: blendHex(p.skyMid, isNightDark ? '#192738' : isDusk ? '#9b8d9c' : '#cad9e0', 0.42),
        skyHorizon: blendHex(p.skyHorizon, horTint, 0.66),
        fogColor: blendHex(p.fogColor, fogTint, 0.72),
        sunIntensity: p.sunIntensity * 0.84,
        starIntensity: (p.starIntensity ?? 0) * 0.18,
        moonIntensity: (p.moonIntensity ?? 0) * 0.35,
        // 薄雾：仅放宽鸟瞰雾距，人视沿用近景雾感
        fogScale: [0.82, 2.15],
        fpFog: [16, 170],
      };
    } else if (!isCombatTime && (currentWeatherKey === 'overcast' || snowTier > 0)) {
      // 阴天与小雪/中雪/大雪分级大气：夜间保持深蓝灰夜云，白昼按雪量阶梯压缩能见度与天光
      const isSnow = snowTier > 0;
      const tierAmt = isSnow ? (snowTier === 1 ? 0.42 : snowTier === 2 ? 0.68 : 0.96) : 0.82;
      const amt = isNightDark ? tierAmt * 0.86 : isDusk ? tierAmt * 0.62 : tierAmt;
      const fogMulNear = isSnow ? (snowTier === 1 ? 0.88 : snowTier === 2 ? 0.68 : 0.34) : 0.68;
      const fogMulFar = isSnow ? (snowTier === 1 ? 0.86 : snowTier === 2 ? 0.64 : 0.32) : 0.64;
      const cloudMin = isSnow ? (snowTier === 1 ? 0.68 : snowTier === 2 ? 0.84 : 0.98) : 0.88;
      const sunMul = isNightDark
        ? (isSnow && snowTier === 3 ? 0.65 : 0.82)
        : isDusk
          ? (isSnow ? (snowTier === 3 ? 0.54 : 0.76) : 0.76)
          : (isSnow ? (snowTier === 1 ? 0.84 : snowTier === 2 ? 0.66 : 0.40) : 0.58);
      const starMul = isSnow ? (snowTier === 1 ? 0.22 : snowTier === 2 ? 0.05 : 0.0) : 0.06;
      p = {
        ...p,
        skyTop: blendHex(p.skyTop, isNightDark ? '#0b1424' : isDusk ? '#5a6478' : (snowTier === 3 ? '#9eafbe' : '#7f8e9d'), amt * 0.86),
        skyMid: blendHex(p.skyMid, isNightDark ? '#162438' : isDusk ? '#7d8494' : (snowTier === 3 ? '#c6d2dc' : '#a8b5c0'), amt * 0.9),
        skyHorizon: blendHex(p.skyHorizon, isNightDark ? '#28394f' : isDusk ? '#a79da4' : (snowTier === 3 ? '#e2e9ef' : '#c8d2d8'), amt * 0.92),
        fogColor: blendHex(p.fogColor, isNightDark ? '#1c2b3e' : isDusk ? '#9a949b' : (snowTier === 3 ? '#dde5ec' : '#c2ccd2'), amt * (isSnow ? 0.88 : 0.84)),
        sunColor: blendHex(p.sunColor, isNightDark ? '#9bb2cc' : (isSnow ? '#eef3f8' : '#d8e0e6'), isSnow ? (snowTier * 0.22) : 0.55),
        sunIntensity: p.sunIntensity * sunMul,
        hemiSky: blendHex(p.hemiSky, isNightDark ? '#3a4f69' : (isSnow ? '#d8e2eb' : '#b9c5cf'), 0.50 * Math.min(1, tierAmt + 0.15)),
        hemiIntensity: (p.hemiIntensity ?? 0.5) * (isNightDark ? 1.08 : (isSnow ? (1.06 + snowTier * 0.10) : 1.12)),
        cloudDensity: Math.max(cloudMin, p.cloudDensity || 0.5),
        cloudColor: isNightDark ? '#24364e' : isDusk ? '#8d93a2' : (snowTier === 3 ? '#e8eef3' : isSnow ? '#d9e1e7' : '#c5ced5'),
        cloudShadowColor: isNightDark ? '#0d1828' : isDusk ? '#3e4150' : (snowTier === 3 ? '#aebbc7' : '#8f9ca8'),
        bloomStrength: (p.bloomStrength ?? 0.22) * (snowTier === 3 ? 0.94 : 0.85),
        fogScale: p.fogScale ? [p.fogScale[0] * fogMulNear, p.fogScale[1] * fogMulFar] : p.fogScale,
        ...(snowTier === 3 ? { fpFog: [16, 145] } : {}),
        starIntensity: (p.starIntensity ?? 0) * starMul,
        moonIntensity: (p.moonIntensity ?? 0) * (snowTier === 1 ? 0.45 : 0.14),
      };
    }
    if (atmosphereOverride && !isCombatTime) {
      p = { ...p, ...atmosphereOverride };
    }
    return p;
  }
  const shadowFocus = { active: false, x: 0, z: 0, half: shadowHalf };
  let shadowTick = 0;
  let lastShadowRequestAt = 0;
  let qualityTier = 'high';
  let qualityDprCap = 2.0;
  let qualityRenderScale = 1.0;
  let qualityEnvScale = 1.0;

  function applyFogRange(isFirstPerson = shadowFocus.active) {
    const p = getEffectivePreset();
    if (isFirstPerson && Array.isArray(p.fpFog)) {
      scene.fog.near = p.fpFog[0];
      scene.fog.far = p.fpFog[1];
      return;
    }
    const [nearMul, farMul] = p.fogScale || [1.15, 3.1];
    const isExtremeFog = Boolean(atmosphereOverride && Array.isArray(atmosphereOverride.fogScale));
    const isFogWeather = currentWeatherKey === 'fog' && currentPresetKey !== 'apocalypse' && currentPresetKey !== 'dawn';
    const minNear = isExtremeFog ? 6 : (isFogWeather ? 60 : 240);
    const minFar = isExtremeFog ? 48 : (isFogWeather ? 360 : 920);
    scene.fog.near = Math.max(minNear, Math.round(campusSpan * nearMul));
    scene.fog.far = Math.max(minFar, Math.round(campusSpan * farMul));
  }

  function requestShadowUpdate() {
    if (qualityTier === 'low') return;
    renderer.shadowMap.needsUpdate = true;
    lastShadowRequestAt = performance.now();
  }

  function applySunFrustum(tx, tz, half, oy) {
    sun.target.position.set(tx, 0, tz);
    sun.target.updateMatrixWorld();
    sun.position.set(tx + currentLightOffset[0], oy, tz + currentLightOffset[2]);
    sun.shadow.camera.left = -half;
    sun.shadow.camera.right = half;
    sun.shadow.camera.top = half;
    sun.shadow.camera.bottom = -half;
    sun.shadow.camera.far = Math.max(950, half * 3, oy + 450);
    sun.shadow.camera.updateProjectionMatrix();
    requestShadowUpdate();
  }

  function setQuality(tier = 'high') {
    qualityTier = tier === 'low' || tier === 'medium' ? tier : 'high';
    if (qualityTier === 'low') {
      qualityDprCap = 1.0;
      qualityRenderScale = 0.72;
      qualityEnvScale = 0.48;
      sun.shadow.intensity = 0.0;
      renderer.shadowMap.needsUpdate = false;
    } else if (qualityTier === 'medium') {
      qualityDprCap = 1.35;
      qualityRenderScale = 0.88;
      qualityEnvScale = 0.78;
      sun.shadow.intensity = 0.85;
      requestShadowUpdate();
    } else {
      qualityDprCap = 2.0;
      qualityRenderScale = 1.0;
      qualityEnvScale = 1.0;
      sun.shadow.intensity = 1.0;
      requestShadowUpdate();
    }
    // 永久保持 shadowMap.enabled、sun.castShadow 与后处理管线开启，避免触发 WebGL 全场景着色器重编译与交换链重建卡顿
    scene.environmentIntensity = envIntensityFor(currentPreset || LIGHTING_PRESETS.afternoon);
    if (skyDome?.material?.uniforms?.uCloudLow) {
      skyDome.material.uniforms.uCloudLow.value = qualityTier === 'high' ? 0 : 1;
    }
    postProcessor.setQuality(qualityTier);
    if (!postProcessor.supported) {
      resize();
    }
    for (const cb of qualityListeners) cb(qualityTier);
    return qualityTier;
  }

  function updateShadowFocus(playerPos, isFirstPerson = false, orbitTarget = null) {
    // 阴影刷新节拍：人视隔帧刷新（人物与近景动态投影跟手）；鸟瞰低频刷新（阴影视锥与机位无关，
    // 仅需跟随萌猫/路人等动态投影），视锥变化时由 applySunFrustum 即时置脏
    shadowTick += 1;
    if (isFirstPerson && playerPos) {
      if ((shadowTick & 1) === 0) requestShadowUpdate();
    } else if (performance.now() - lastShadowRequestAt > 650) {
      requestShadowUpdate();
    }
    const oy = currentLightOffset[1];
    if (isFirstPerson && playerPos) {
      const enteredFp = !shadowFocus.active;
      if (enteredFp) applyFogRange(true);
      if (qualityTier === 'low') return;
      const targetHalf = qualityTier === 'medium' ? 105 : 85;
      const moved = Math.hypot(playerPos.x - shadowFocus.x, playerPos.z - shadowFocus.z);
      if (enteredFp || moved > 10 || Math.abs(shadowFocus.half - targetHalf) > 8) {
        const sx = Math.round(playerPos.x / 4) * 4;
        const sz = Math.round(playerPos.z / 4) * 4;
        shadowFocus.active = true;
        shadowFocus.x = sx;
        shadowFocus.z = sz;
        shadowFocus.half = targetHalf;
        applySunFrustum(sx, sz, targetHalf, oy);
      }
    } else {
      if (shadowFocus.active) {
        shadowFocus.active = false;
        applyFogRange(false);
      }
      if (qualityTier === 'low') return;
      const distMul = qualityTier === 'medium' ? 1.15 : 0.76;
      // 鸟瞰缩放自适应阴影视锥：拉近至建筑/雕像时自动收紧阴影覆盖半径，提高中近景阴影锐度
      if (orbitTarget) {
        const camDist = camera.position.distanceTo(orbitTarget);
        const desiredHalf = camDist < 360
          ? Math.max(72, Math.min(campusShadowHalf, Math.round((camDist * distMul) / 16) * 16))
          : campusShadowHalf;
        const tx = desiredHalf < campusShadowHalf ? Math.round(orbitTarget.x / 8) * 8 : center.x;
        const tz = desiredHalf < campusShadowHalf ? Math.round(orbitTarget.z / 8) * 8 : center.z;
        const moved = Math.hypot(tx - shadowFocus.x, tz - shadowFocus.z);
        if (moved > 12 || Math.abs(desiredHalf - shadowFocus.half) >= 24) {
          shadowFocus.x = tx;
          shadowFocus.z = tz;
          shadowFocus.half = desiredHalf;
          applySunFrustum(tx, tz, desiredHalf, oy);
        }
      } else if (shadowFocus.half !== campusShadowHalf) {
        shadowFocus.x = center.x;
        shadowFocus.z = center.z;
        shadowFocus.half = campusShadowHalf;
        applySunFrustum(center.x, center.z, campusShadowHalf, oy);
      }
    }
  }

  function configureCampusBounds(nextCenter, nextSpan = 750) {
    center = { x: nextCenter.x, z: nextCenter.z };
    campusSpan = nextSpan;
    campusShadowHalf = Math.max(480, Math.round(nextSpan * 0.65));
    shadowFocus.active = false;
    shadowFocus.x = center.x;
    shadowFocus.z = center.z;
    shadowFocus.half = campusShadowHalf;
    applySunFrustum(center.x, center.z, campusShadowHalf, currentLightOffset[1]);
    applyFogRange(false);
    fillLight.position.set(center.x - 240, 180, center.z - 260);
  }

  // 统一环境反射强度：按当前时段实拍 HDRI 系数校准，提供清晰天空云层反射
  function envIntensityFor(preset) {
    const envKey = preset?.envBucket || currentPresetKey;
    const hdriActive = isHdriEnabled() && isHdriPreset(envKey) && Boolean(getHdriEnvTarget(envKey));
    return (preset.envIntensity ?? 0.7) * qualityEnvScale * (hdriActive ? getHdriEnvScale(envKey) : 1);
  }

  function resolvePhotoSkyKey(effectivePreset = null) {
    if (!isHdriEnabled()) return null;
    if (currentPresetKey === 'dawn' || currentPresetKey === 'apocalypse') return null;
    if (atmosphereOverride?.forceProceduralSky) return null;
    const p = effectivePreset || getEffectivePreset();
    if (isPeacefulNightPreset(currentPresetKey, p) || (p.photoMix ?? 0.94) <= 0.04) return null;
    const snowTier = getSnowTier(currentWeatherKey);
    if (currentWeatherKey === 'overcast' || currentWeatherKey === 'rain' || snowTier >= 2) {
      return 'overcast';
    }
    if (p.envBucket === 'morning' || p.envBucket === 'dusk') return p.envBucket;
    return currentPresetKey === 'morning' || currentPresetKey === 'dusk' ? currentPresetKey : 'afternoon';
  }

  function syncSkyDomePhoto(effectivePreset = null) {
    const u = skyDome.material.uniforms;
    const p = effectivePreset || getEffectivePreset();
    const skyKey = resolvePhotoSkyKey(p);
    if (!skyKey) {
      u.uSkyTexMix.value = 0.0;
      return;
    }
    const tex = getSkyTexture(skyKey);
    const rotByKey = { afternoon: 1.05, morning: -0.65, dusk: 2.35, overcast: 0.4 };
    const expByKey = { afternoon: 1.32, morning: 1.18, dusk: 1.04, overcast: 0.96 };
    const snowTier = getSnowTier(currentWeatherKey);
    const tintByKey = {
      afternoon: currentWeatherKey === 'fog' ? '#e2e8ee' : snowTier === 1 ? '#e8eef3' : '#fff7ec',
      morning: snowTier === 1 ? '#eaf0f6' : '#fafcff',
      dusk: '#ffead8',
      overcast: currentWeatherKey === 'rain' ? '#a6b4c2' : snowTier === 3 ? '#dde6ee' : '#d2dce4',
    };
    const basePhotoMix = p.photoMix ?? 0.94;
    const weatherMix = currentWeatherKey === 'fog' ? 0.55 : snowTier === 1 ? 0.78 : 1.0;
    if (tex) {
      u.uSkyTex.value = tex;
      u.uSkyTexMix.value = basePhotoMix * weatherMix;
      u.uSkyRotY.value = rotByKey[skyKey] ?? 0.0;
      u.uSkyExposure.value = expByKey[skyKey] ?? 1.0;
      u.uSkyTint.value.set(tintByKey[skyKey] || '#ffffff');
    } else {
      u.uSkyTexMix.value = 0.0;
      preloadSkyTexture(skyKey).then((loaded) => {
        if (loaded && resolvePhotoSkyKey() === skyKey) syncSkyDomePhoto();
      });
    }
  }

  function applyLightingAndSeason() {
    const key = currentPresetKey;
    const rawPreset = currentPreset || LIGHTING_PRESETS.afternoon;
    const p = getEffectivePreset();
    const envKey = p.envBucket || key;

    scene.background.set(p.fogColor);
    scene.fog.color.set(p.fogColor);
    applyFogRange(shadowFocus.active);
    renderer.toneMappingExposure = p.exposure;

    const [ox, oy, oz] = p.sunOffset;
    currentLightOffset = [ox, oy, oz];
    const tx = shadowFocus.active ? shadowFocus.x : center.x;
    const tz = shadowFocus.active ? shadowFocus.z : center.z;
    sun.position.set(tx + ox, oy, tz + oz);
    sun.color.set(p.sunColor);
    sun.intensity = p.sunIntensity;
    baseSunIntensity = p.sunIntensity;

    hemisphere.color.set(p.hemiSky);
    hemisphere.groundColor.set(p.hemiGround);
    hemisphere.intensity = p.hemiIntensity;
    baseHemiIntensity = p.hemiIntensity;
    baseExposure = p.exposure ?? 1.04;

    fillLight.color.set(p.fillColor);
    fillLight.intensity = p.fillIntensity;

    const u = skyDome.material.uniforms;
    u.topColor.value.set(p.skyTop);
    u.midColor.value.set(p.skyMid);
    u.horizonColor.value.set(p.skyHorizon);
    u.sunColor.value.set(p.sunColor);
    u.sunDir.value.set(ox, oy, oz).normalize();
    u.sunBoost.value = p.sunBoost ?? 1.0;
    u.uStarIntensity.value = p.starIntensity ?? 0.0;
    u.uMoonIntensity.value = p.moonIntensity ?? 0.0;
    u.uCloudDensity.value = p.cloudDensity ?? 0.45;
    u.uCloudSpeed.value = p.cloudSpeed ?? 1.0;
    u.uCloudColor.value.set(p.cloudColor || '#ffffff');
    u.uCloudShadowColor.value.set(p.cloudShadowColor || '#8ba9cc');
    syncSkyDomePhoto(p);

    // PMREM 按代表性时段桶缓存复用，连续拖动 24 小时或切换四季零重烘培、零卡顿
    let envRt = null;
    if (isHdriEnabled() && isHdriPreset(envKey)) {
      envRt = getHdriEnvTarget(envKey);
      if (!envRt) {
        preloadHdriEnv(pmremGenerator, envKey).then((rt) => {
          const curEnvKey = (currentPreset?.envBucket) || currentPresetKey;
          if (rt && curEnvKey === envKey) {
            scene.environment = rt.texture;
            scene.environmentIntensity = envIntensityFor(getEffectivePreset());
          }
        });
      }
    }
    if (!envRt) {
      envRt = envCache.get(envKey);
      if (!envRt) {
        const bakePreset = LIGHTING_PRESETS[envKey] || rawPreset;
        envRt = createSkyEnvMap(pmremGenerator, renderer, bakePreset, envKey);
        envCache.set(envKey, envRt);
      }
    }
    scene.environment = envRt.texture;
    scene.environmentIntensity = envIntensityFor(p);

    basePostParams = {
      bloomStrength: p.bloomStrength ?? 0.18,
      bloomThreshold: p.bloomThreshold ?? 1.0,
      exposure: p.exposure ?? 1.04,
      vignette: p.vignette ?? 0.16,
      gradeTint: p.gradeTint ?? '#ffffff',
      saturation: p.saturation ?? 0.92,
    };
    postProcessor.setParams(basePostParams);

    for (const cb of listeners) cb(p, key, currentSeasonKey);
    requestShadowUpdate();
  }

  function setAtmosphereOverride(overrideObj = null) {
    atmosphereOverride = overrideObj ? { ...overrideObj } : null;
    applyLightingAndSeason();
  }

  function setFlashBoost(amount = 0) {
    const a = Math.max(0, Math.min(2.0, Number(amount) || 0));
    sun.intensity = baseSunIntensity + a * 3.8;
    hemisphere.intensity = baseHemiIntensity + a * 1.45;
    const exp = baseExposure + a * 0.42;
    renderer.toneMappingExposure = exp;
    postProcessor.setParams({
      ...basePostParams,
      exposure: exp,
      bloomStrength: (basePostParams.bloomStrength ?? 0.18) + a * 0.25,
    });
  }

  function setCameraShake(x = 0, y = 0, z = 0, roll = 0) {
    cameraShake.x = x || 0;
    cameraShake.y = y || 0;
    cameraShake.z = z || 0;
    cameraShake.roll = roll || 0;
  }

  function setTimeOfDay(presetKey) {
    if (Object.prototype.hasOwnProperty.call(SOLAR_PRESET_HOURS, presetKey)) {
      const h = SOLAR_PRESET_HOURS[presetKey];
      currentSolarHour = h;
      currentPreset = evaluateSolarPreset(h);
      currentPresetKey = presetKey;
      applyLightingAndSeason();
      return;
    }
    const key = LIGHTING_PRESETS[presetKey] ? presetKey : 'afternoon';
    currentSolarHour = null;
    currentPresetKey = key;
    currentPreset = LIGHTING_PRESETS[key];
    applyLightingAndSeason();
  }

  function setSolarTime(hourFloat) {
    const preset = evaluateSolarPreset(hourFloat);
    currentSolarHour = preset.hour;
    currentPresetKey = preset.phaseKey;
    currentPreset = preset;
    applyLightingAndSeason();
    return preset;
  }

  function setSeason(seasonKey) {
    const key = SEASON_PRESETS[seasonKey] ? seasonKey : 'summer';
    currentSeasonKey = key;
    applyLightingAndSeason();
    for (const cb of seasonListeners) cb(key);
    return key;
  }

  function setWeather(weatherKey) {
    const key = resolveWeatherPref(weatherKey);
    currentWeatherKey = key;
    applyLightingAndSeason();
    for (const cb of weatherListeners) cb(key);
    return key;
  }

  function setAtmosphere({ presetKey, solarHour, seasonKey, weatherKey } = {}) {
    if (Number.isFinite(Number(solarHour))) {
      const preset = evaluateSolarPreset(Number(solarHour));
      currentSolarHour = preset.hour;
      currentPresetKey = preset.phaseKey;
      currentPreset = preset;
    } else if (presetKey && Object.prototype.hasOwnProperty.call(SOLAR_PRESET_HOURS, presetKey)) {
      const h = SOLAR_PRESET_HOURS[presetKey];
      currentSolarHour = h;
      currentPresetKey = presetKey;
      currentPreset = evaluateSolarPreset(h);
    } else if (presetKey && LIGHTING_PRESETS[presetKey]) {
      currentSolarHour = null;
      currentPresetKey = presetKey;
      currentPreset = LIGHTING_PRESETS[presetKey];
    }
    if (seasonKey && SEASON_PRESETS[seasonKey]) {
      currentSeasonKey = seasonKey;
    }
    if (weatherKey) {
      currentWeatherKey = resolveWeatherPref(weatherKey);
    }
    applyLightingAndSeason();
    if (seasonKey && SEASON_PRESETS[seasonKey]) {
      for (const cb of seasonListeners) cb(currentSeasonKey);
    }
    if (weatherKey) {
      for (const cb of weatherListeners) cb(currentWeatherKey);
    }
  }

  function updateAtmosphere(elapsed) {
    skyDome.material.uniforms.uTime.value = elapsed;
  }

  setTimeOfDay(LIGHTING_PRESETS[initialPresetKey] ? initialPresetKey : 'afternoon');

  // 2K 实拍天空与 1K HDRI 预热：天空 WebP 极小（~70KB）立即加载，HDRI 在加载遮罩隐藏后异步烘焙
  if (isHdriEnabled()) {
    preloadSkyTexture(resolvePhotoSkyKey() || 'afternoon').then(() => syncSkyDomePhoto());
    const startHdri = () => {
      const k = isHdriPreset(currentPresetKey) ? currentPresetKey : 'afternoon';
      preloadHdriEnv(pmremGenerator, k).then((rt) => {
        if (rt && currentPresetKey === k) {
          scene.environment = rt.texture;
          scene.environmentIntensity = envIntensityFor(getEffectivePreset());
        }
      });
    };
    const loaderMask = document.getElementById('加载遮罩');
    if (loaderMask && !loaderMask.hidden) {
      const observer = new MutationObserver(() => {
        if (loaderMask.hidden) {
          observer.disconnect();
          window.setTimeout(startHdri, 250);
        }
      });
      observer.observe(loaderMask, { attributes: true, attributeFilter: ['hidden'] });
    } else {
      window.setTimeout(startHdri, 250);
    }
  }

  function resize() {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const effDpr = postProcessor.supported
      ? Math.min(window.devicePixelRatio || 1, 2.0)
      : Math.max(0.65, Math.min(window.devicePixelRatio || 1, qualityDprCap) * qualityRenderScale);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(effDpr);
    renderer.setSize(width, height, false);
    postProcessor.resize(width, height, effDpr);
  }

  resize();
  window.addEventListener('resize', resize);

  function renderFrame() {
    const hasShake = cameraShake.x !== 0 || cameraShake.y !== 0 || cameraShake.z !== 0 || cameraShake.roll !== 0;
    if (!hasShake) {
      postProcessor.render(scene, camera);
      return;
    }
    const px = camera.position.x;
    const py = camera.position.y;
    const pz = camera.position.z;
    const rz = camera.rotation.z;
    camera.position.set(px + cameraShake.x, py + cameraShake.y, pz + cameraShake.z);
    camera.rotation.z = rz + cameraShake.roll;
    camera.updateMatrixWorld();
    try {
      postProcessor.render(scene, camera);
    } finally {
      camera.position.set(px, py, pz);
      camera.rotation.z = rz;
      camera.updateMatrixWorld();
    }
  }

  // 着色器程序保活锚点：为每个已编译程序保留一个材质引用（标记 shared 不被 dispose），
  // 切校区时旧材质释放也不会让程序 usedTimes 归零被删除，新校区同 cacheKey 材质可直接复用、无需重编译。
  const programAnchors = new Map();
  function retainShaderPrograms(root = scene) {
    if (!root || !renderer.properties) return 0;
    root.traverse((obj) => {
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (const mat of mats) {
        if (!mat) continue;
        const props = renderer.properties.get(mat);
        const prog = props && props.currentProgram;
        if (!prog || !prog.cacheKey) continue;
        if (programAnchors.has(prog.cacheKey)) continue;
        if (!mat.userData) mat.userData = {};
        mat.userData.shared = true;
        programAnchors.set(prog.cacheKey, mat);
      }
    });
    return programAnchors.size;
  }

  // 分批预热：按材质分块执行 renderer.compile 预编译着色器，仅在发现全新阴影深度签名时重绘一次阴影，
  // 跳过逐批冗余整场渲染，把原本数十秒的冷启动材质预热压缩至数秒内且保持加载动画流畅出帧。
  function createWarmUpBatcher({ maxNewPrograms = 8, maxFrameMs = 85 } = {}) {
    const batches = [];
    const byMaterial = new Map();
    const tracked = [];
    // 阴影深度材质按「材质特征 + 对象特征」分少量程序变体；记录每批的深度签名，
    // 只在某签名首次出现时才重绘阴影（编译对应深度程序），其余批次跳过阴影重绘
    const depthSignature = (obj, mat) => {
      if (!obj.castShadow) return null;
      const geo = obj.geometry;
      const custom = obj.customDepthMaterial || mat.customDepthMaterial;
      if (custom) return `custom|${custom.uuid}`;
      return [
        mat.type,
        mat.map ? 1 : 0,
        mat.alphaMap ? 1 : 0,
        mat.alphaTest > 0 ? 1 : 0,
        mat.alphaToCoverage ? 1 : 0,
        mat.displacementMap ? 1 : 0,
        mat.clippingPlanes && mat.clippingPlanes.length ? 1 : 0,
        mat.shadowSide != null ? mat.shadowSide : mat.side,
        obj.isInstancedMesh ? 1 : 0,
        obj.isSkinnedMesh ? 1 : 0,
        geo && geo.morphAttributes && (geo.morphAttributes.position || geo.morphAttributes.normal || geo.morphAttributes.color) ? 1 : 0,
      ].join('|');
    };
    const visit = (obj, visibleChain) => {
      const visible = visibleChain && obj.visible;
      if (visible && obj.material && (obj.isMesh || obj.isPoints || obj.isLine || obj.isSprite)) {
        tracked.push(obj);
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat) continue;
          let batch = byMaterial.get(mat);
          if (!batch) {
            batch = { objects: new Set(), shadowSigs: new Set() };
            byMaterial.set(mat, batch);
            batches.push(batch);
          }
          batch.objects.add(obj);
          const sig = depthSignature(obj, mat);
          if (sig) batch.shadowSigs.add(sig);
        }
      }
      for (const child of obj.children) visit(child, visible);
    };
    visit(scene, true);
    for (const batch of batches) {
      // renderer.compile 会同时调用 root.traverse 与 root.traverseVisible，用最小代理对象只暴露该批对象
      batch.root = {
        traverse(fn) {
          for (const obj of batch.objects) fn(obj);
        },
        traverseVisible() {},
      };
    }
    for (const obj of tracked) obj.visible = false;
    let cursor = 0;
    let done = false;
    const shadowWarmed = new Set();
    const restore = () => {
      for (const obj of tracked) obj.visible = true;
      done = true;
    };
    if (batches.length === 0) restore();
    return {
      step() {
        if (done) return true;
        const t0 = performance.now();
        let newPrograms = 0;
        while (cursor < batches.length) {
          const batch = batches[cursor];
          const before = renderer.info.programs ? renderer.info.programs.length : 0;
          postProcessor.warmUpCompile(scene, camera, batch.root);
          const after = renderer.info.programs ? renderer.info.programs.length : 0;
          cursor += 1;
          // 仅在首次遇到新的阴影深度签名时做单批阴影预热（全校通常仅 3–5 种签名，大幅消除重复渲染耗时）
          let hasNewShadowSig = false;
          for (const sig of batch.shadowSigs) {
            if (!shadowWarmed.has(sig)) {
              hasNewShadowSig = true;
              shadowWarmed.add(sig);
            }
          }
          if (hasNewShadowSig) {
            for (const obj of batch.objects) obj.visible = true;
            postProcessor.warmUpSceneOnly(scene, camera, { shadow: true });
            for (const obj of batch.objects) obj.visible = false;
          }
          if (after > before) {
            newPrograms += after - before;
            if (newPrograms >= maxNewPrograms) break;
          }
          if (performance.now() - t0 >= maxFrameMs) break;
        }
        if (cursor >= batches.length) restore();
        return done;
      },
      abort() {
        if (!done) restore();
      },
      getProgress() {
        return { done: cursor, total: batches.length };
      },
    };
  }

  // 遮罩撤除后的空闲预编译：收集当前隐藏（如相机下的 FPS 武器视图模型）的材质，
  // 仅调用 renderer.compile 预编译程序，不改变 visible、不切换玩法状态、不绘制隐藏对象。
  function getHiddenCameraPrewarmJobs() {
    const groups = new Map();
    camera.traverse((obj) => {
      if (!obj.material || !(obj.isMesh || obj.isPoints || obj.isLine || obj.isSprite)) return;
      let hidden = false;
      let node = obj;
      while (node) {
        if (!node.visible) {
          hidden = true;
          break;
        }
        node = node.parent;
      }
      if (!hidden) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        let job = groups.get(mat);
        if (!job) {
          job = { mat, objects: [] };
          groups.set(mat, job);
        }
        job.objects.push(obj);
      }
    });
    return [...groups.values()].map((job) => ({
      mat: job.mat,
      objects: job.objects,
      root: {
        traverse(fn) {
          for (const obj of job.objects) fn(obj);
        },
        traverseVisible() {},
      },
    }));
  }

  function isMaterialProgramReady(mat) {
    const props = renderer.properties ? renderer.properties.get(mat) : null;
    return !!(props && props.currentProgram);
  }

  function warmUpCompileRoot(root) {
    postProcessor.warmUpCompile?.(scene, camera, root);
  }

  // 隐藏相机装备的离屏首绘预热：仅临时让该材质对象可见并在隐藏祖链下渲染到场景离屏缓冲
  // （不上屏、不改动玩法状态），完成后恢复所有 visible；若其已处于可见状态（已进入战斗模式）则跳过。
  function warmUpRenderHiddenCameraJob(job) {
    if (!job || !job.objects || job.objects.length === 0) return;
    const target = new Set(job.objects);
    const ancestors = new Set();
    for (const obj of job.objects) {
      let node = obj;
      let chainVisible = true;
      while (node) {
        if (!node.visible) chainVisible = false;
        node = node.parent;
      }
      if (chainVisible) return;
      let p = obj.parent;
      while (p && p !== camera) {
        if (!p.visible) ancestors.add(p);
        p = p.parent;
      }
    }
    const savedObj = [];
    camera.traverse((obj) => {
      if (!(obj.isMesh || obj.isPoints || obj.isLine || obj.isSprite)) return;
      const want = target.has(obj);
      if (obj.visible !== want) {
        savedObj.push([obj, obj.visible]);
        obj.visible = want;
      }
    });
    const savedAnc = [...ancestors].map((p) => [p, p.visible]);
    for (const p of ancestors) p.visible = true;
    try {
      postProcessor.warmUpSceneOnly(scene, camera, { shadow: false });
    } finally {
      for (const [p, v] of savedAnc) p.visible = v;
      for (const [obj, v] of savedObj) obj.visible = v;
    }
  }

  return {
    scene,
    camera,
    renderer,
    axes,
    skyDome,
    configureCampusBounds,
    setQuality,
    getQuality: () => qualityTier,
    getCurrentPresetKey: () => currentPresetKey,
    getCurrentPreset: () => currentPreset,
    updateAtmosphere,
    updateShadowFocus,
    retainShaderPrograms,
    getRetainedProgramCount: () => programAnchors.size,
    getHiddenCameraPrewarmJobs,
    isMaterialProgramReady,
    warmUpCompileRoot,
    warmUpRenderHiddenCameraJob,
    createWarmUpBatcher,
    warmUpPostStep() {
      return postProcessor.warmUpPostStep ? postProcessor.warmUpPostStep() : true;
    },
    warmUp(options) {
      postProcessor.warmUp?.(scene, camera, options);
    },
    renderFrame,
    captureSnapshot() {
      renderFrame();
      return renderer.domElement.toDataURL('image/png');
    },
    clearLightingListeners() {
      listeners.clear();
      qualityListeners.clear();
      seasonListeners.clear();
      weatherListeners.clear();
    },
    setTimeOfDay,
    setSolarTime,
    getSolarHour: () => currentSolarHour,
    setSeason,
    setWeather,
    setAtmosphere,
    setAtmosphereOverride,
    setFlashBoost,
    setCameraShake,
    getSeason: () => currentSeasonKey,
    getWeather: () => currentWeatherKey,
    onLightingChange(cb) {
      listeners.add(cb);
    },
    onSeasonChange(cb) {
      seasonListeners.add(cb);
    },
    onWeatherChange(cb) {
      weatherListeners.add(cb);
    },
    onQualityChange(cb) {
      qualityListeners.add(cb);
    },
  };
}

export function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry && !obj.geometry.userData?.shared && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      for (const val of Object.values(mat)) {
        if (val && val.isTexture && !val.userData?.shared && typeof val.dispose === 'function') {
          val.dispose();
        }
      }
      if (mat.uniforms && typeof mat.uniforms === 'object') {
        for (const uniform of Object.values(mat.uniforms)) {
          const tex = uniform?.value;
          if (tex && tex.isTexture && !tex.userData?.shared && typeof tex.dispose === 'function') {
            tex.dispose();
          }
        }
      }
      if (!mat.userData?.shared && typeof mat.dispose === 'function') mat.dispose();
    }
  });
}
