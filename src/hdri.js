// 可选 HDRI 环境反射来源（Poly Haven CC0，qwantani_afternoon_puresky_1k.hdr，1024×512 1K .hdr，约 1.04 MiB）
// 接入层级 A（最低冲突）：仅替换「午后暖阳」时段的 IBL 环境反射来源（scene.environment），
// 可见天空仍由 scene.js 程序化 skyDome 绘制；时段/季节/天气/雾/阴影/画质分档逻辑全部沿用原实现。
// - 未就绪或加载失败时自动回退原程序化 PMREM；
// - 仅烘焙 1 次 PMREM（切时段/季节/天气/画质/校区均复用缓存），烘焙后释放 1K HDR 源纹理，只保留 PMREM 贴图；
// - 独立回退：URL 加 ?hdri=0 可关闭；或删除本文件、vendor/loaders/HDRLoader.js、assets/hdri/ 与 scene.js 中 3 处引用即可完全还原。
import * as THREE from 'three';
import { HDRLoader } from '../vendor/loaders/HDRLoader.js';

const HDRI_URL = './assets/hdri/qwantani_afternoon_puresky_1k.hdr';
const HDRI_PRESET = 'afternoon';
// 估算校准：该 1K 天空 HDRI 的平均/峰值辐照约为原程序化午后 PMREM 的 3.5 倍，
// 以 0.28 环境强度缩放后，午后画面整体亮度与改前基本一致（实测截图平均亮度 171.6 vs 172.1，视觉无显著差异）。
export const HDRI_ENV_SCALE = 0.28;

let hdriDisabled = false;
try {
  hdriDisabled = new URLSearchParams(window.location.search).get('hdri') === '0';
} catch {
  hdriDisabled = false;
}

let hdriPromise = null;
let hdriTarget = null;
const hdriInfo = {
  enabled: !hdriDisabled,
  status: 'idle',
  url: HDRI_URL,
  preset: HDRI_PRESET,
  loadMs: 0,
  bakeMs: 0,
  generations: 0,
  error: null,
};

export function isHdriEnabled() {
  return !hdriDisabled;
}

export function isHdriPreset(presetKey) {
  return presetKey === HDRI_PRESET;
}

export function getHdriEnvTarget() {
  return hdriTarget;
}

export function getHdriInfo() {
  return { ...hdriInfo };
}

// 加载 1K HDR 并烘焙为 PMREM（幂等：多次调用复用同一 Promise 与结果，只烘焙一次）
export function preloadHdriEnv(pmremGenerator) {
  if (hdriDisabled || !pmremGenerator) return Promise.resolve(null);
  if (!hdriPromise) {
    hdriInfo.status = 'loading';
    const t0 = performance.now();
    hdriPromise = (async () => {
      const loader = new HDRLoader();
      const tex = await loader.loadAsync(HDRI_URL);
      hdriInfo.loadMs = Math.round((performance.now() - t0) * 10) / 10;
      tex.mapping = THREE.EquirectangularReflectionMapping;
      const t1 = performance.now();
      const rt = pmremGenerator.fromEquirectangular(tex);
      hdriInfo.bakeMs = Math.round((performance.now() - t1) * 10) / 10;
      hdriInfo.generations += 1;
      // 仅作 IBL 来源：烘焙后释放 1K HDR 源纹理，GPU 仅保留 PMREM 立方体贴图
      tex.dispose();
      hdriTarget = rt;
      hdriInfo.status = 'ready';
      return rt;
    })().catch((err) => {
      hdriInfo.status = 'error';
      hdriInfo.error = String(err?.message || err);
      hdriPromise = null;
      return null;
    });
  }
  return hdriPromise;
}
