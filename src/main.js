// 多校区统一入口：读取 ?campus=<id> 与 campuses/index.json，支持无刷新切换校区与完整资源释放。
import * as THREE from 'three';
import { createScene, disposeObject3D } from './scene.js';
import { createCampus } from './campus.js';
import { createControls } from './controls.js';
import { createFPSMode } from './fps.js';
import { createDawnRaidMode } from './raid.js';
import { setupUI } from './ui.js';
import { getCampusView, loadCampusData, loadCampusIndex } from './data.js';

const LIGHT_KEY_STORAGE = 'yzu_light_key_v1';
const QUALITY_STORAGE = 'yzu_quality_v1';

async function start() {
  const container = document.getElementById('场景容器');
  const toast = document.getElementById('全局提示');
  const indexData = await loadCampusIndex();
  const sceneApi = createScene(container);

  let savedQuality = 'high';
  let savedLightKey = 'afternoon';
  try {
    savedQuality = window.localStorage.getItem(QUALITY_STORAGE) || 'high';
    savedLightKey = window.localStorage.getItem(LIGHT_KEY_STORAGE) || 'afternoon';
  } catch {
    // 忽略无痕模式读取限制
  }
  sceneApi.setQuality(savedQuality);

  let activeControls = null;
  let activeCampus = null;
  let activeFps = null;
  let activeRaid = null;
  let activeUi = null;
  let activeController = null;
  let activeCleanup = null;
  let currentLightKey = savedLightKey;

  async function mountCampus(requestedId = null, opts = {}) {
    activeController?.abort();
    activeCleanup?.();
    sceneApi.clearLightingListeners();

    activeController = new AbortController();
    const { signal } = activeController;

    const previewName = (indexData.campuses || []).find((c) => c.id === requestedId)?.name || '校园';
    if (toast) {
      toast.textContent = `正在加载${previewName}三维场景…`;
      toast.hidden = false;
    }

    const { entry, data } = await loadCampusData(requestedId, indexData);
    const view = getCampusView(data);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    if (signal.aborted) return;

    // 更新浏览器标题与 URL ?campus=<id>（左上角主标题不重复显示具体校区）
    const title = data.元信息?.标题 || `扬州大学${entry.name}三维漫游`;
    document.title = title;
    const h1 = document.getElementById('主标题');
    if (h1) h1.textContent = '扬州大学';
    const url = new URL(window.location.href);
    url.searchParams.set('campus', entry.id);
    window.history.replaceState(null, '', url.toString());

    sceneApi.configureCampusBounds(view.center, view.span);
    sceneApi.camera.near = 0.5;
    sceneApi.camera.updateProjectionMatrix();
    sceneApi.camera.position.set(view.position.x, view.position.y, view.position.z);
    sceneApi.camera.lookAt(view.target.x, view.target.y, view.target.z);

    const campus = createCampus(sceneApi.scene, data, view.bounds);
    campus.setQuality?.(sceneApi.getQuality());
    sceneApi.onQualityChange?.((tier) => campus.setQuality?.(tier));
    sceneApi.onLightingChange((preset, presetKey) => campus.applyLightingPreset(preset, presetKey));
    sceneApi.setTimeOfDay(currentLightKey);

    const controls = createControls(sceneApi.camera, sceneApi.renderer, view, view.bounds, signal);
    controls.setWalkValidator(campus.life.isWalkable);
    controls.setGroundHeightProvider(campus.life.getGroundY);
    const fps = createFPSMode({
      scene: sceneApi.scene,
      camera: sceneApi.camera,
      campus,
      controls,
      data,
      onRunEnd: (rec) => activeUi?.recordFpsResult?.(rec),
    });
    const raid = createDawnRaidMode({
      scene: sceneApi.scene,
      camera: sceneApi.camera,
      campus,
      controls,
      data,
    });
    const ui = setupUI({
      sceneApi,
      campus,
      controls,
      fps,
      raid,
      data,
      indexData,
      campusEntry: entry,
      switchCampus: mountCampus,
      autoOpenDawnPrep: Boolean(opts.autoDawnPrep),
      initialLightKey: currentLightKey,
      onLightKeyChange: (nextKey) => {
        currentLightKey = nextKey;
        try {
          window.localStorage.setItem(LIGHT_KEY_STORAGE, nextKey);
        } catch {
          // 忽略写入异常
        }
      },
      signal,
    });
    if (toast && toast.textContent.startsWith('正在加载')) {
      toast.hidden = true;
    }

    activeCampus = campus;
    activeControls = controls;
    activeFps = fps;
    activeRaid = raid;
    activeUi = ui;

    activeCleanup = () => {
      fps?.setActive(false);
      fps?.dispose?.();
      raid?.setActive(false);
      raid?.dispose?.();
      controls?.dispose?.();
      if (campus?.campus) {
        sceneApi.scene.remove(campus.campus);
        disposeObject3D(campus.campus);
      }
      activeCampus = null;
      activeControls = null;
      activeFps = null;
      activeRaid = null;
      activeUi = null;
    };
  }

  const initialCampus = new URLSearchParams(window.location.search).get('campus');
  await mountCampus(initialCampus);

  const clock = new THREE.Clock();
  let hudAccumulator = 0;

  function animate() {
    requestAnimationFrame(animate);
    const dt = clock.getDelta();
    const elapsed = clock.elapsedTime;
    if (activeControls && activeCampus) {
      activeControls.update(dt);
      sceneApi.updateShadowFocus(activeControls.getPlayerPos(), activeControls.getMode() !== 'orbit');
      activeCampus.update(elapsed, sceneApi.camera, dt, activeControls.getPlayerPos());
      activeFps?.update(dt, elapsed, activeControls.isMoving());
      activeRaid?.update(dt, elapsed, activeControls.isMoving());
      activeUi?.updateFPSFrame?.();
    }
    sceneApi.renderFrame();

    hudAccumulator += dt;
    if (hudAccumulator > 0.08) {
      hudAccumulator = 0;
      activeUi?.updateHUD?.();
    }
  }

  animate();
}

start().catch((error) => {
  console.error(error);
  const toast = document.getElementById('全局提示');
  if (toast) {
    toast.textContent = '三维场景加载失败，请打开浏览器控制台查看详情。';
    toast.hidden = false;
  }
});
