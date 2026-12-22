// 多校区统一入口：读取 ?campus=<id> 与 campuses/index.json，支持无刷新切换校区与完整资源释放。
import * as THREE from 'three';
import { createScene, disposeObject3D } from './scene.js';
import { createCampus } from './campus.js';
import { createControls } from './controls.js';
import { createFPSMode } from './fps.js';
import { createDawnRaidMode } from './raid.js';
import { setupUI } from './ui.js';
import { createCampusSoundscape } from './soundscape.js';
import { createCampusEBikes } from './ebikes.js';
import { getCampusView, loadCampusData, loadCampusIndex } from './data.js';
import { preloadAnimalModels } from './animal-models.js';
import { SEASON_PRESETS, WEATHER_PRESETS, resolveLightPref, resolveSeasonPref, resolveWeatherPref } from './config.js';

const QUALITY_STORAGE = 'yzu_quality_v1';
const LIGHT_PREF_STORAGE = 'yzu_light_pref_v1';
const SEASON_PREF_STORAGE = 'yzu_season_pref_v1';
const WEATHER_PREF_STORAGE = 'yzu_weather_pref_v1';
const LOADING_TIPS = [
  '漫步靠近校园小猫按 E 可撸猫喂粮',
  '靠近路边小龟王按 F 即可骑行兜风',
  '底部下拉框可自由切换光照、四季与晴雨薄雾天气',
  '按 H 可隐藏界面，享受纯净全屏观景',
  '底部「午夜」与「凌晨」支持防守与搜打撤玩法',
  '点击右上「明信片」可为校园风景盖章留念',
];

async function start() {
  const container = document.getElementById('场景容器');
  const toast = document.getElementById('全局提示');
  const loaderEl = document.getElementById('加载遮罩');
  const loaderTitleEl = document.getElementById('加载主文案');
  const loaderTipEl = document.getElementById('加载提示文');
  let loaderTipTimer = null;
  let loaderHideTimer = null;
  let loaderShownAt = performance.now();
  let loaderTipIdx = Math.floor(Math.random() * LOADING_TIPS.length);
  const MIN_LOADER_MS = 850;

  function stopLoaderTipTimer() {
    if (loaderTipTimer) {
      window.clearInterval(loaderTipTimer);
      loaderTipTimer = null;
    }
  }

  function updateLoaderStatus(text) {
    if (loaderTitleEl && text) loaderTitleEl.textContent = text;
  }

  function showCampusLoader(campusName) {
    if (!loaderEl) return;
    if (loaderHideTimer) {
      window.clearTimeout(loaderHideTimer);
      loaderHideTimer = null;
    }
    loaderShownAt = performance.now();
    loaderEl.hidden = false;
    loaderEl.classList.remove('已隐藏');
    updateLoaderStatus(`正在加载${campusName}三维场景…`);
    if (loaderTipEl) loaderTipEl.textContent = LOADING_TIPS[loaderTipIdx % LOADING_TIPS.length];
    stopLoaderTipTimer();
    loaderTipTimer = window.setInterval(() => {
      loaderTipIdx = (loaderTipIdx + 1) % LOADING_TIPS.length;
      if (loaderTipEl) loaderTipEl.textContent = LOADING_TIPS[loaderTipIdx];
    }, 2400);
  }

  function hideCampusLoader(loadSeq) {
    if (loadSeq !== pendingLoadSeq || !loaderEl) return;
    stopLoaderTipTimer();
    const waitMs = Math.max(0, MIN_LOADER_MS - (performance.now() - loaderShownAt));
    if (loaderHideTimer) window.clearTimeout(loaderHideTimer);
    loaderHideTimer = window.setTimeout(() => {
      if (loadSeq !== pendingLoadSeq) return;
      requestAnimationFrame(() => {
        if (loadSeq !== pendingLoadSeq) return;
        loaderEl.classList.add('已隐藏');
        loaderHideTimer = window.setTimeout(() => {
          if (loadSeq === pendingLoadSeq) loaderEl.hidden = true;
        }, 280);
      });
    }, waitMs);
  }

  let savedQuality = 'high';
  const initParams = new URLSearchParams(window.location.search);
  const isValidLightPref = (v) => v === 'auto' || v === 'morning' || v === 'afternoon' || v === 'dusk';
  const isValidSeasonPref = (v) => v === 'auto' || Boolean(v && SEASON_PRESETS[v]);
  const urlLight = initParams.get('light');
  let savedLightPref = isValidLightPref(urlLight) ? urlLight : 'auto';
  const urlSeason = initParams.get('season');
  let savedSeasonPref = isValidSeasonPref(urlSeason) ? urlSeason : 'auto';
  const isValidWeatherPref = (v) => Boolean(v && WEATHER_PRESETS[v]);
  const urlWeather = initParams.get('weather');
  let savedWeatherPref = isValidWeatherPref(urlWeather) ? urlWeather : 'clear';
  try {
    savedQuality = window.localStorage.getItem(QUALITY_STORAGE) || 'high';
    if (!isValidLightPref(urlLight)) {
      const storedLight = window.localStorage.getItem(LIGHT_PREF_STORAGE);
      if (isValidLightPref(storedLight)) savedLightPref = storedLight;
    }
    if (!isValidSeasonPref(urlSeason)) {
      const storedSeason = window.localStorage.getItem(SEASON_PREF_STORAGE);
      if (isValidSeasonPref(storedSeason)) savedSeasonPref = storedSeason;
    }
    if (!isValidWeatherPref(urlWeather)) {
      const storedWeather = window.localStorage.getItem(WEATHER_PREF_STORAGE);
      if (isValidWeatherPref(storedWeather)) savedWeatherPref = storedWeather;
    }
  } catch {
    // 忽略无痕模式读取限制
  }

  const indexData = await loadCampusIndex();
  const sceneApi = createScene(container, undefined, undefined, resolveLightPref(savedLightPref));
  const soundscape = createCampusSoundscape();
  sceneApi.setQuality(savedQuality);

  let activeControls = null;
  let activeCampus = null;
  let activeEBikes = null;
  let activeFps = null;
  let activeRaid = null;
  let activeUi = null;
  let activeController = null;
  let activeCleanup = null;
  let pendingLoadSeq = 0;
  let currentLightPref = savedLightPref;
  let currentSeasonPref = savedSeasonPref;
  let currentWeatherPref = savedWeatherPref;

  async function mountCampus(requestedId = null, opts = {}) {
    const loadSeq = ++pendingLoadSeq;

    const previewName = (indexData.campuses || []).find((c) => c.id === requestedId)?.name || '校园';
    const prevToastText = toast?.textContent || '';
    const prevToastHidden = toast ? toast.hidden : true;
    showCampusLoader(previewName);

    let loaded;
    try {
      [loaded] = await Promise.all([
        loadCampusData(requestedId, indexData),
        preloadAnimalModels(),
      ]);
    } catch (err) {
      hideCampusLoader(loadSeq);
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

    const campus = await createCampus(sceneApi.scene, data, view.bounds, (stage) => {
      if (loadSeq === pendingLoadSeq) updateLoaderStatus(`${entry.name} · ${stage}`);
    });
    if (loadSeq !== pendingLoadSeq) {
      sceneApi.scene.remove(campus.campus);
      disposeObject3D(campus.campus);
      return;
    }
    const resolvedLight = resolveLightPref(currentLightPref);
    const resolvedSeason = resolveSeasonPref(currentSeasonPref);
    const resolvedWeather = resolveWeatherPref(currentWeatherPref);
    soundscape.setCampusData?.(data);
    soundscape.setSeason?.(resolvedSeason);
    soundscape.setWeather?.(resolvedWeather);
    campus.setQuality?.(sceneApi.getQuality());
    campus.setSeason?.(resolvedSeason);
    campus.setWeather?.(resolvedWeather);
    sceneApi.onQualityChange?.((tier) => campus.setQuality?.(tier));
    sceneApi.onSeasonChange?.((sk) => {
      campus.setSeason?.(sk);
      soundscape.setSeason?.(sk);
    });
    sceneApi.onWeatherChange?.((wk) => {
      campus.setWeather?.(wk);
      soundscape.setWeather?.(wk);
    });
    sceneApi.onLightingChange((preset, presetKey) => {
      campus.applyLightingPreset(preset, presetKey);
      soundscape.setPreset(presetKey);
      const isDark = presetKey === 'dusk' || presetKey === 'dawn' || presetKey === 'apocalypse';
      document.body.classList.toggle('暗夜主题', isDark);
    });
    sceneApi.setAtmosphere({
      presetKey: resolvedLight,
      seasonKey: resolvedSeason,
      weatherKey: resolvedWeather,
    });

    const controls = createControls(sceneApi.camera, sceneApi.renderer, view, view.bounds, signal);
    controls.setWalkValidator(campus.life.isWalkable);
    controls.setGroundHeightProvider(campus.life.getGroundY);
    controls.playIntroGlide?.();
    const ebikes = createCampusEBikes({
      parentGroup: campus.campus,
      data,
      bounds: view.bounds,
      life: campus.life,
      pickables: campus.pickables,
      onToast: (msg, ms) => activeUi?.showToast?.(msg, ms),
    });
    ebikes.setQuality?.(sceneApi.getQuality());
    ebikes.setLightingPreset?.(resolvedLight);
    sceneApi.onQualityChange?.((tier) => ebikes.setQuality?.(tier));
    sceneApi.onLightingChange((_, presetKey) => ebikes.setLightingPreset?.(presetKey));
    controls.onModeChange?.((nextMode) => {
      const combatNow = nextMode === 'fps' || nextMode === 'raid';
      ebikes.setCombatHidden?.(combatNow);
      if (nextMode !== 'walk' && ebikes.isRiding?.()) {
        ebikes.dismount(true);
        controls.setExternalRide?.(false, null);
      }
    });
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
      ebikes,
      fps,
      raid,
      data,
      indexData,
      campusEntry: entry,
      switchCampus: mountCampus,
      soundscape,
      autoOpenDawnPrep: Boolean(opts.autoDawnPrep),
      initialLightPref: currentLightPref,
      onLightPrefChange: (nextPref) => {
        currentLightPref = nextPref;
        try {
          window.localStorage.setItem(LIGHT_PREF_STORAGE, nextPref);
        } catch {
          // 忽略无痕模式写入限制
        }
      },
      initialSeasonPref: currentSeasonPref,
      onSeasonPrefChange: (nextPref) => {
        currentSeasonPref = nextPref;
        try {
          window.localStorage.setItem(SEASON_PREF_STORAGE, nextPref);
        } catch {
          // 忽略无痕模式写入限制
        }
      },
      initialWeatherPref: currentWeatherPref,
      onWeatherPrefChange: (nextPref) => {
        currentWeatherPref = nextPref;
        try {
          window.localStorage.setItem(WEATHER_PREF_STORAGE, nextPref);
        } catch {
          // 忽略无痕模式写入限制
        }
      },
      signal,
    });
    // 在加载遮罩之下提前完成首帧离屏缓冲初始化与着色器编译（含水面反射与雨丝），避免撤除遮罩及首次切换画质卡顿
    await new Promise((r) => requestAnimationFrame(r));
    if (loadSeq === pendingLoadSeq) {
      campus.setWarmUpVisibility?.(true);
      sceneApi.warmUp?.();
      campus.setWarmUpVisibility?.(false);
      sceneApi.renderFrame();
    }
    hideCampusLoader(loadSeq);

    activeCampus = campus;
    activeEBikes = ebikes;
    activeControls = controls;
    activeFps = fps;
    activeRaid = raid;
    activeUi = ui;

    activeCleanup = () => {
      ebikes?.dispose?.();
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
      activeEBikes = null;
      activeControls = null;
      activeFps = null;
      activeRaid = null;
      activeUi = null;
    };
  }

  const initialCampus = new URLSearchParams(window.location.search).get('campus');
  await mountCampus(initialCampus);

  // 每分钟检测一次系统时间：处于「自动」时跨越时段或月份边界即平滑更新
  window.setInterval(() => {
    if (currentLightPref === 'auto' || currentSeasonPref === 'auto') {
      activeUi?.syncSystemTime?.();
    }
  }, 60000);

  const clock = new THREE.Clock();
  let hudAccumulator = 0;

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.max(0, Math.min(clock.getDelta(), 0.1));
    const elapsed = clock.elapsedTime;
    if (activeControls && activeCampus) {
      activeControls.update(dt);
      activeEBikes?.update?.(dt, elapsed, activeControls, sceneApi.camera);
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
          sceneApi.camera.position.y,
          activeEBikes?.getState?.() || null
        );
      }
    }
  }

  animate();
}

start().catch((error) => {
  console.error(error);
  const loaderEl = document.getElementById('加载遮罩');
  if (loaderEl) {
    loaderEl.classList.add('已隐藏');
    loaderEl.hidden = true;
  }
  const toast = document.getElementById('全局提示');
  if (toast) {
    toast.textContent = '三维场景加载失败，请打开浏览器控制台查看详情。';
    toast.hidden = false;
  }
});
