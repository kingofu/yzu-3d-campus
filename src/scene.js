// 场景模块：渲染器、渐变天空穹顶、动态 PMREM 环境反射、五时段光照系统、阴影与轻量后处理。
import * as THREE from 'three';
import { LIGHTING_PRESETS } from './config.js';
import { createPostProcessor } from './postprocess.js';

function createSkyDome(radius = 2800) {
  const geometry = new THREE.SphereGeometry(radius, 32, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#4c88c4') },
      midColor: { value: new THREE.Color('#9fcce6') },
      horizonColor: { value: new THREE.Color('#e9f2ec') },
      sunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() },
      sunColor: { value: new THREE.Color('#fff2d8') },
      sunBoost: { value: 1.0 },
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
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
        col = mix(col, topColor, smoothstep(0.22, 0.85, h));
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += sunColor * pow(sunAmt, 24.0) * 0.28 * sunBoost;
        col += sunColor * pow(sunAmt, 320.0) * 0.95 * sunBoost;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = -100;
  return mesh;
}

// 基于当前时段天空与地面色调程序化生成动态 PMREM 环境贴图（零外网资源，供玻璃/水面/湿路面/金属枪械反射）
function createSkyEnvMap(pmremGenerator, preset, presetKey) {
  const envScene = new THREE.Scene();
  const dome = createSkyDome(30);
  dome.material.depthTest = true;
  dome.material.depthWrite = false;
  const u = dome.material.uniforms;
  u.topColor.value.set(preset.skyTop);
  u.midColor.value.set(preset.skyMid);
  u.horizonColor.value.set(preset.skyHorizon);
  u.sunColor.value.set(preset.sunColor);
  u.sunDir.value.set(...preset.sunOffset).normalize();
  u.sunBoost.value = (presetKey === 'dawn' || presetKey === 'apocalypse') ? 1.45 : 1.15;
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

  // 夜间/暮色在低仰角补入冷暖点状反射卡，令湿润沥青与枪械边缘呈现出丰富双色高光
  if (presetKey === 'dawn' || presetKey === 'apocalypse' || presetKey === 'dusk') {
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

  const prevTone = pmremGenerator._renderer?.toneMapping;
  const rt = pmremGenerator.fromScene(envScene, 0.035);
  if (pmremGenerator._renderer && prevTone !== undefined) {
    pmremGenerator._renderer.toneMapping = prevTone;
  }

  dome.geometry.dispose();
  dome.material.dispose();
  for (const item of extraDisposables) item.dispose();
  return rt;
}

export function createScene(container, campusCenter = { x: -48, z: 15 }, span = 750) {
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
  container.replaceChildren(renderer.domElement);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envCache = new Map();
  const postProcessor = createPostProcessor(renderer);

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
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00045;
  sun.shadow.normalBias = 0.04;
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
  let center = { ...campusCenter };
  let campusSpan = span;
  let campusShadowHalf = shadowHalf;
  let currentLightOffset = [260, 340, 220];
  let currentPresetKey = 'afternoon';
  let currentPreset = LIGHTING_PRESETS.afternoon;
  const shadowFocus = { active: false, x: 0, z: 0 };
  let qualityTier = 'high';

  function applyFogRange(isFirstPerson = shadowFocus.active) {
    const p = currentPreset || LIGHTING_PRESETS.afternoon;
    if (isFirstPerson && Array.isArray(p.fpFog)) {
      scene.fog.near = p.fpFog[0];
      scene.fog.far = p.fpFog[1];
      return;
    }
    const [nearMul, farMul] = p.fogScale || [1.15, 3.1];
    scene.fog.near = Math.max(240, Math.round(campusSpan * nearMul));
    scene.fog.far = Math.max(920, Math.round(campusSpan * farMul));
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
  }

  function setQuality(tier = 'high') {
    qualityTier = tier === 'low' || tier === 'medium' ? tier : 'high';
    const dprCap = qualityTier === 'low' ? 1 : qualityTier === 'medium' ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    const shadowsOn = qualityTier !== 'low';
    renderer.shadowMap.enabled = shadowsOn;
    sun.castShadow = shadowsOn;
    const nextSize = qualityTier === 'medium' ? 1024 : 2048;
    if (sun.shadow.mapSize.x !== nextSize) {
      sun.shadow.mapSize.set(nextSize, nextSize);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
    postProcessor.setQuality(qualityTier);
    renderer.shadowMap.needsUpdate = true;
    resize();
    for (const cb of qualityListeners) cb(qualityTier);
    return qualityTier;
  }

  function updateShadowFocus(playerPos, isFirstPerson = false) {
    const oy = currentLightOffset[1];
    if (isFirstPerson && playerPos) {
      const enteredFp = !shadowFocus.active;
      const moved = Math.hypot(playerPos.x - shadowFocus.x, playerPos.z - shadowFocus.z);
      if (enteredFp || moved > 10) {
        const sx = Math.round(playerPos.x / 4) * 4;
        const sz = Math.round(playerPos.z / 4) * 4;
        shadowFocus.active = true;
        shadowFocus.x = sx;
        shadowFocus.z = sz;
        if (sun.castShadow) applySunFrustum(sx, sz, 85, oy);
      }
      if (enteredFp) applyFogRange(true);
    } else if (shadowFocus.active) {
      shadowFocus.active = false;
      if (sun.castShadow) applySunFrustum(center.x, center.z, campusShadowHalf, oy);
      applyFogRange(false);
    }
  }

  function configureCampusBounds(nextCenter, nextSpan = 750) {
    center = { x: nextCenter.x, z: nextCenter.z };
    campusSpan = nextSpan;
    campusShadowHalf = Math.max(480, Math.round(nextSpan * 0.65));
    shadowFocus.active = false;
    applySunFrustum(center.x, center.z, campusShadowHalf, currentLightOffset[1]);
    applyFogRange(false);
    fillLight.position.set(center.x - 240, 180, center.z - 260);
  }

  function setTimeOfDay(presetKey) {
    const key = LIGHTING_PRESETS[presetKey] ? presetKey : 'afternoon';
    const p = LIGHTING_PRESETS[key];
    currentPresetKey = key;
    currentPreset = p;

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

    hemisphere.color.set(p.hemiSky);
    hemisphere.groundColor.set(p.hemiGround);
    hemisphere.intensity = p.hemiIntensity;

    fillLight.color.set(p.fillColor);
    fillLight.intensity = p.fillIntensity;

    const u = skyDome.material.uniforms;
    u.topColor.value.set(p.skyTop);
    u.midColor.value.set(p.skyMid);
    u.horizonColor.value.set(p.skyHorizon);
    u.sunColor.value.set(p.sunColor);
    u.sunDir.value.set(ox, oy, oz).normalize();

    // 生成并缓存当前时段的动态天空 PMREM 环境反射贴图
    let envRt = envCache.get(key);
    if (!envRt) {
      envRt = createSkyEnvMap(pmremGenerator, p, key);
      envCache.set(key, envRt);
    }
    scene.environment = envRt.texture;
    scene.environmentIntensity = p.envIntensity ?? 0.7;

    postProcessor.setParams({
      bloomStrength: p.bloomStrength ?? 0.18,
      bloomThreshold: p.bloomThreshold ?? 1.0,
      exposure: p.exposure ?? 1.04,
      vignette: p.vignette ?? 0.16,
      gradeTint: p.gradeTint ?? '#ffffff',
    });

    for (const cb of listeners) cb(p, key);
  }

  setTimeOfDay('afternoon');

  function resize() {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    postProcessor.resize(width, height, renderer.getPixelRatio());
  }

  resize();
  window.addEventListener('resize', resize);

  function renderFrame() {
    postProcessor.render(scene, camera);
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
    updateShadowFocus,
    renderFrame,
    captureSnapshot() {
      renderFrame();
      return renderer.domElement.toDataURL('image/png');
    },
    clearLightingListeners() {
      listeners.clear();
      qualityListeners.clear();
    },
    setTimeOfDay,
    onLightingChange(cb) {
      listeners.add(cb);
    },
    onQualityChange(cb) {
      qualityListeners.add(cb);
    },
  };
}

export function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      for (const val of Object.values(mat)) {
        if (val && val.isTexture && !val.userData?.shared && typeof val.dispose === 'function') {
          val.dispose();
        }
      }
      if (typeof mat.dispose === 'function') mat.dispose();
    }
  });
}
