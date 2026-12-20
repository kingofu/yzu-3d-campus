// 多校区统一入口：读取 ?campus=<id> 与 campuses/index.json，支持无刷新切换校区与完整资源释放。
import * as THREE from 'three';
import { createScene, disposeObject3D } from './scene.js';
import { createCampus } from './campus.js';
import { createControls } from './controls.js';
import { createFPSMode } from './fps.js';
import { createDawnRaidMode } from './raid.js';
import { setupUI } from './ui.js';
import { createCampusSoundscape } from './soundscape.js';
import { getCampusView, loadCampusData, loadCampusIndex } from './data.js';

const QUALITY_STORAGE = 'yzu_quality_v1';

async function start() {
  const container = document.getElementById('场景容器');
  const toast = document.getElementById('全局提示');
  const indexData = await loadCampusIndex();
  const sceneApi = createScene(container);
  const soundscape = createCampusSoundscape();

  let savedQuality = matchMedia('(pointer: coarse)').matches ? 'medium' : 'high';
  const urlLight = new URLSearchParams(window.location.search).get('light');
  let savedLightKey = urlLight === 'morning' || urlLight === 'dusk' ? urlLight : 'afternoon';
  try {
    savedQuality = window.localStorage.getItem(QUALITY_STORAGE) || savedQuality;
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
  let pendingLoadSeq = 0;
  let currentLightKey = savedLightKey;

  async function mountCampus(requestedId = null, opts = {}) {
    const loadSeq = ++pendingLoadSeq;

    const previewName = (indexData.campuses || []).find((c) => c.id === requestedId)?.name || '校园';
    const prevToastText = toast?.textContent || '';
    const prevToastHidden = toast ? toast.hidden : true;
    if (toast) {
      toast.textContent = `正在加载${previewName}三维场景…`;
      toast.hidden = false;
    }

    let loaded;
    try {
      loaded = await loadCampusData(requestedId, indexData);
    } catch (err) {
      if (toast && loadSeq === pendingLoadSeq) {
        toast.textContent = prevToastHidden ? `加载${previewName}失败，请重试` : prevToastText;
        toast.hidden = false;
      }
      throw err;
    }
    if (loadSeq !== pendingLoadSeq) return;
    const { entry, data } = loaded;
    const view = getCampusView(data);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    if (loadSeq !== pendingLoadSeq) return;

    activeController?.abort();
    activeCleanup?.();
    sceneApi.clearLightingListeners();

    const nextController = new AbortController();
    activeController = nextController;
    const { signal } = nextController;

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

    const campus = createCampus(sceneApi.scene, data, view.bounds, sceneApi.renderer);
    soundscape.setCampusData?.(data);
    campus.setQuality?.(sceneApi.getQuality());
    sceneApi.onQualityChange?.((tier) => campus.setQuality?.(tier));
    sceneApi.onLightingChange((preset, presetKey) => {
      campus.applyLightingPreset(preset, presetKey);
      soundscape.setPreset(presetKey);
      const isDark = presetKey === 'dusk' || presetKey === 'dawn' || presetKey === 'apocalypse';
      document.body.classList.toggle('暗夜主题', isDark);
    });
    sceneApi.setTimeOfDay(currentLightKey);

    const controls = createControls(sceneApi.camera, sceneApi.renderer, view, view.bounds, signal);
    controls.setWalkValidator(campus.life.isWalkable);
    controls.setGroundHeightProvider(campus.life.getGroundY);
    controls.playIntroGlide?.();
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
      soundscape,
      autoOpenDawnPrep: Boolean(opts.autoDawnPrep),
      initialLightKey: currentLightKey,
      onLightKeyChange: (nextKey) => {
        currentLightKey = nextKey;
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
    const dt = Math.max(0, Math.min(clock.getDelta(), 0.1));
    const elapsed = clock.elapsedTime;
    if (activeControls && activeCampus) {
      activeControls.update(dt);
      const isFp = activeControls.getMode() !== 'orbit';
      sceneApi.updateShadowFocus(activeControls.getPlayerPos(), isFp, activeControls.orbit?.target);
      sceneApi.updateAtmosphere?.(elapsed, isFp);
      activeCampus.update(elapsed, sceneApi.camera, dt, activeControls.getPlayerPos(), isFp);
      activeFps?.update(dt, elapsed, activeControls.isMoving());
      activeRaid?.update(dt, elapsed, activeControls.isMoving());
      activeUi?.updateFPSFrame?.();
    }
    sceneApi.renderFrame();

    hudAccumulator += dt;
    if (hudAccumulator > 0.08) {
      hudAccumulator = 0;
      activeUi?.updateHUD?.();
      if (activeControls) {
        const isFpNow = activeControls.getMode() !== 'orbit';
        soundscape.updateListener?.(
          activeControls.getPlayerPos() || activeControls.orbit?.target || null,
          isFpNow,
          sceneApi.camera.position.y
        );
      }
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
