// 写实摄影级天空盒与全动态 HDRI 环境反射（Poly Haven CC0 1.0）
// - 可见天空：2K 实拍全景 WebP（晴朗多云 / 清朗晨光 / 暮色霞光 / 阴雨覆云），零解码卡顿；
// - 物理 IBL 反射：1K 32-bit Radiance HDR（午后/晨光/霞光按时段烘焙 PMREM 一次并复用），提供真实云层与高光反射；
// - 兼容回退：URL 加 ?hdri=0 可关闭实拍天空与 HDRI，自动回退程序化天空穹顶与程序化 PMREM。
import * as THREE from 'three';
import { HDRLoader } from '../vendor/loaders/HDRLoader.js';

const HDRI_URLS = {
  afternoon: './assets/hdri/env_afternoon_1k.hdr',
  morning: './assets/hdri/qwantani_afternoon_puresky_1k.hdr',
  dusk: './assets/hdri/env_dusk_1k.hdr',
};

const SKY_URLS = {
  afternoon: './assets/hdri/sky_afternoon_2k.webp',
  morning: './assets/hdri/sky_morning_2k.webp',
  dusk: './assets/hdri/sky_dusk_2k.webp',
  overcast: './assets/hdri/sky_overcast_2k.webp',
};

// 校准后的实拍 HDRI 环境光系数（保留云层与天光高反差反射，供玻璃幕墙/水面/屋瓦自然映出实景天空）
export const HDRI_ENV_SCALE = 0.54;
export const HDRI_ENV_SCALES = {
  afternoon: 0.52,
  morning: 0.44,
  dusk: 0.64,
};

let hdriDisabled = false;
try {
  hdriDisabled = new URLSearchParams(window.location.search).get('hdri') === '0';
} catch {
  hdriDisabled = false;
}

const hdriPromises = new Map();
const hdriTargets = new Map();
const skyTexPromises = new Map();
const skyTextures = new Map();
const skyLoader = new THREE.TextureLoader();

const hdriInfo = {
  enabled: !hdriDisabled,
  status: 'idle',
  presetsReady: [],
  skiesReady: [],
  generations: 0,
  error: null,
};

export function isHdriEnabled() {
  return !hdriDisabled;
}

export function isHdriPreset(presetKey) {
  return Boolean(HDRI_URLS[presetKey]);
}

export function getHdriEnvScale(presetKey) {
  return HDRI_ENV_SCALES[presetKey] ?? HDRI_ENV_SCALE;
}

export function getHdriEnvTarget(presetKey = 'afternoon') {
  return hdriTargets.get(presetKey) || null;
}

export function getSkyTexture(skyKey = 'afternoon') {
  return skyTextures.get(skyKey) || null;
}

export function getHdriInfo() {
  return { ...hdriInfo };
}

// 加载 2K 实拍全景天空 WebP（非阻塞，带缓存）
export function preloadSkyTexture(skyKey = 'afternoon') {
  const url = SKY_URLS[skyKey];
  if (hdriDisabled || !url) return Promise.resolve(null);
  if (skyTextures.has(skyKey)) return Promise.resolve(skyTextures.get(skyKey));
  if (!skyTexPromises.has(skyKey)) {
    const p = new Promise((resolve) => {
      skyLoader.load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.userData.shared = true;
          skyTextures.set(skyKey, tex);
          if (!hdriInfo.skiesReady.includes(skyKey)) hdriInfo.skiesReady.push(skyKey);
          resolve(tex);
        },
        undefined,
        () => {
          skyTexPromises.delete(skyKey);
          resolve(null);
        }
      );
    });
    skyTexPromises.set(skyKey, p);
  }
  return skyTexPromises.get(skyKey);
}

// 加载 1K HDR 并烘焙为 PMREM（幂等按时段缓存，烘焙后立即释放源浮点纹理）
export function preloadHdriEnv(pmremGenerator, presetKey = 'afternoon') {
  const url = HDRI_URLS[presetKey];
  if (hdriDisabled || !pmremGenerator || !url) return Promise.resolve(null);
  if (hdriTargets.has(presetKey)) return Promise.resolve(hdriTargets.get(presetKey));
  if (!hdriPromises.has(presetKey)) {
    hdriInfo.status = 'loading';
    const p = (async () => {
      const loader = new HDRLoader();
      const tex = await loader.loadAsync(url);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      const rt = pmremGenerator.fromEquirectangular(tex);
      hdriInfo.generations += 1;
      tex.dispose();
      hdriTargets.set(presetKey, rt);
      if (!hdriInfo.presetsReady.includes(presetKey)) hdriInfo.presetsReady.push(presetKey);
      hdriInfo.status = 'ready';
      return rt;
    })().catch((err) => {
      hdriInfo.status = 'error';
      hdriInfo.error = String(err?.message || err);
      hdriPromises.delete(presetKey);
      return null;
    });
    hdriPromises.set(presetKey, p);
  }
  return hdriPromises.get(presetKey);
}
