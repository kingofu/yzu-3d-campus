// 多校区统一入口：读取 ?campus=<id> 与 campuses/index.json，支持无刷新切换校区与完整资源释放。
import * as THREE from 'three';
import { createScene, disposeObject3D } from './scene.js';
import { createCampus } from './campus.js';
import { createControls } from './controls.js';
import { setupUI } from './ui.js';
import { createCampusSoundscape } from './soundscape.js';
import { getCampusView, loadCampusData, loadCampusIndex } from './data.js';
import { preloadAnimalModels } from './animal-models.js';
import { SEASON_PRESETS, WEATHER_PRESETS, resolveLightPref, resolveSeasonPref, resolveWeatherPref } from './config.js';
import { getNightSchedule } from './night-schedule.js';
import { readLiveWeatherCache, refreshLiveWeather, describeLiveWeather, LIVE_WEATHER_TTL_MS } from './live-weather.js';
import { yieldFrame } from './frame-yield.js';
import { MEME_IDS } from './meme-npcs.js';
import { CAMPUS_ATLAS_META, renderCampusPlanSvg } from './picker-atlas.js';

// 玩法模块延后加载：入口求值时不阻塞（加载遮罩更早出现），在拉取校区数据与搭建校园期间并行下载解析，
// 真正创建对象前再 await；对 setupUI 及后续接线零侵入。
const deferredGameplayModules = Promise.all([
  import('./fps.js'),
  import('./raid.js'),
  import('./ebikes.js'),
  import('./college_fx.js'),
]);

const QUALITY_STORAGE = 'yzu_quality_v1';
const LAST_CAMPUS_STORAGE = 'yzu_last_campus_v1';
// 卡片进度条阶段映射（匹配 createCampus / warmUp 的阶段文案）
const PICKER_STAGE_PCT = [
  ['正在搭建校园建筑', 28],
  ['正在布置园林与水景', 42],
  ['正在整理静态景观', 52],
  ['正在唤醒萌猫与路人', 64],
  ['正在摆放低模街景与游鱼', 76],
  ['正在完成画面渲染', 98],
];
const LIGHT_PREF_STORAGE = 'yzu_light_pref_v1';
const SEASON_PREF_STORAGE = 'yzu_season_pref_v1';
const WEATHER_PREF_STORAGE = 'yzu_weather_pref_v1';
const LIVE_WEATHER_PREF_STORAGE = 'yzu_weather_live_v1';
const LOADING_TIPS = [
  '漫步靠近校园小猫按 E 可撸猫喂粮',
  '靠近路边小龟王按 F 即可骑行兜风',
  '底部下拉框可自由切换光照、四季与晴雨薄雾天气',
  '按 H 可隐藏界面，享受纯净全屏观景',
  '底部「午夜」与「凌晨」支持防守与搜打撤玩法',
  '点击右上「明信片」可为校园风景盖章留念',
];

// 首次进入（未手动点过「切换画质」）时按 GPU / 硬件规格推断默认画质：
// 软件渲染 → 低；NVIDIA / Radeon RX·Pro 独显 / Apple 芯片 → 高；其余已知 GPU（Intel 核显、AMD 集显、移动端）→ 中；
// 取不到 GPU 型号时退回核心数 / 内存 / 屏幕像素判断。用户手动选过画质后以 localStorage 里的选择为准，不再自动推断。
function detectDefaultQuality() {
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  let gpuName = '';
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpuName = String((ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext?.();
    }
  } catch {
    // 忽略 WebGL 探测失败，走静态兜底
  }
  const gpu = gpuName.toLowerCase();
  if (/swiftshader|llvmpipe|softpipe|swangle|microsoft basic render|software/.test(gpu)) return 'low';
  if (/nvidia|geforce|quadro|radeon\s*(?:\(tm\)|\(r\))?\s*(?:rx|pro|vii)|apple\s*m\d|apple\s*gpu/.test(gpu)) return 'high';
  if (gpu) return 'medium';
  const cores = navigator.hardwareConcurrency || 0;
  const mem = navigator.deviceMemory || 0;
  const dpr = window.devicePixelRatio || 1;
  const pixels = (window.screen?.width || 0) * dpr * (window.screen?.height || 0) * dpr;
  if (isMobile || (cores > 0 && cores <= 4) || (mem > 0 && mem <= 4) || pixels >= 3840 * 2160) return 'medium';
  return 'high';
}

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
    if (pickerLoading && pickerLoadingId && text) updatePickerCardStatus(pickerLoadingId, text);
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
  // 校区总目录首页：无 ?campus= 直链时显示；后台静默预热上次/默认校区
  const pickerEl = document.getElementById('校区首页');
  const pickerGridEl = document.getElementById('校区首页网格');
  const pickerMode = !initParams.has('campus') && Boolean(pickerEl && pickerGridEl);
  if (pickerMode && loaderEl) loaderEl.hidden = true;
  if (pickerMode) document.body.classList.add('首页模式');
  let pickerVisible = false;
  let pickerLoading = false;
  let pickerLoadingId = null;
  let pickerWarm = null;
  let activeCampusId = null;
  let activeCollegeFx = null;
  const pickerCards = new Map();
  const campusDataCache = new Map();
  // 首页「图志」预览：须在 renderPickerCards 调用前初始化，避免 TDZ
  let previewCampusId = null;
  const pickerPlanCache = new Map();
  // 开发/验收可用 ?hour=23.5 固定本地时刻（驱动自动光照、季节与深夜熄灯时钟）；正常访问为真实系统时间
  const forcedHourRaw = initParams.has('hour') ? Number(initParams.get('hour')) : NaN;
  const forcedHour = Number.isFinite(forcedHourRaw) ? ((forcedHourRaw % 24) + 24) % 24 : null;
  function nowForSchedule() {
    if (forcedHour === null) return new Date();
    const h = Math.floor(forcedHour);
    const m = Math.round((forcedHour - h) * 60);
    return new Date(2026, 11, 23, h, m, 0);
  }
  const isValidLightPref = (v) => v === 'auto' || v === 'morning' || v === 'afternoon' || v === 'dusk';
  const isValidSeasonPref = (v) => v === 'auto' || Boolean(v && SEASON_PRESETS[v]);
  const urlLight = initParams.get('light');
  let savedLightPref = isValidLightPref(urlLight) ? urlLight : 'auto';
  const urlSeason = initParams.get('season');
  let savedSeasonPref = isValidSeasonPref(urlSeason) ? urlSeason : 'auto';
  const isValidWeatherPref = (v) => Boolean(v && WEATHER_PRESETS[v]);
  const urlWeather = initParams.get('weather');
  const urlDemo = initParams.get('demo');
  const urlWeatherManual = Boolean(urlWeather && isValidWeatherPref(urlWeather));
  let savedWeatherPref = isValidWeatherPref(urlWeather) ? urlWeather : 'clear';
  // 实时天气默认开启：URL 显式 ?weather=xxx 强制手动（验收/复现用）；?live=0/1 或 localStorage 可关闭/开启
  const urlLive = initParams.get('live');
  const urlLiveFlag = (urlLive === '0' || urlLive === 'off' || urlLive === 'false') ? false
    : (urlLive === '1' || urlLive === 'on' || urlLive === 'true') ? true : null;
  let savedLiveWeather = !urlWeatherManual && (urlLiveFlag === null ? true : urlLiveFlag);
  try {
    savedQuality = window.localStorage.getItem(QUALITY_STORAGE) || detectDefaultQuality();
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
    if (!urlWeatherManual && urlLiveFlag === null) {
      const storedLive = window.localStorage.getItem(LIVE_WEATHER_PREF_STORAGE);
      if (storedLive === 'off') savedLiveWeather = false;
      else if (storedLive === 'on') savedLiveWeather = true;
    }
  } catch {
    // 忽略无痕模式读取限制
  }

  const indexData = await loadCampusIndex();
  // 目录卡片早于 3D 场景初始化渲染（首页立即可见），六校区数据并行预取
  if (pickerMode) renderPickerCards();
  const sceneApi = createScene(container, undefined, undefined, resolveLightPref(savedLightPref, nowForSchedule()));
  const soundscape = createCampusSoundscape();
  soundscape.setEnabled(true);
  sceneApi.setQuality(savedQuality);

  let activeControls = null;
  let activeCampus = null;
  let activeEBikes = null;
  let activeExtremeDemo = null;
  let activeFps = null;
  let activeRaid = null;
  let activeUi = null;
  let activeController = null;
  let activeCleanup = null;
  let pendingLoadSeq = 0;
  let switchingCampus = false;
  let currentLightPref = savedLightPref;
  let currentSeasonPref = savedSeasonPref;
  let currentWeatherPref = savedWeatherPref;
  let liveWeatherEnabled = savedLiveWeather;
  let liveWeatherState = liveWeatherEnabled ? readLiveWeatherCache(LIVE_WEATHER_TTL_MS) : null;
  let liveWeatherLoading = false;
  let lastLiveWeatherAttempt = 0;

  function resolveWeatherNow() {
    if (liveWeatherEnabled && liveWeatherState?.mapped?.weatherKey) {
      return resolveWeatherPref(liveWeatherState.mapped.weatherKey);
    }
    return resolveWeatherPref(currentWeatherPref);
  }

  function updateLiveWeatherOptionLabel() {
    const opt = document.querySelector('#天气选择 option[value="live"]');
    if (!opt) return;
    if (liveWeatherEnabled && liveWeatherState?.mapped) {
      opt.textContent = `自动·实时（${describeLiveWeather(liveWeatherState)}${liveWeatherState.stale ? '·缓存' : ''}）`;
      opt.title = `${liveWeatherState.place || '扬州'}实时天气（Open-Meteo）· WMO ${liveWeatherState.mapped.code ?? '—'}${liveWeatherState.mapped.note ? ' · ' + liveWeatherState.mapped.note : ''}`;
    } else {
      opt.textContent = '自动·实时';
      opt.title = '跟随扬州实时天气（Open-Meteo）';
    }
  }

  async function refreshLiveWeatherNow(showToast = true) {
    if (liveWeatherLoading) return;
    liveWeatherLoading = true;
    lastLiveWeatherAttempt = Date.now();
    try {
      const res = await refreshLiveWeather({ timeoutMs: 6000 });
      if (res?.entry?.mapped) {
        const prevKey = sceneApi.getWeather?.();
        const hadState = Boolean(liveWeatherState);
        liveWeatherState = res.entry;
        updateLiveWeatherOptionLabel();
        if (liveWeatherEnabled) {
          const nextKey = resolveWeatherPref(res.entry.mapped.weatherKey);
          if (nextKey !== prevKey) {
            sceneApi.setWeather?.(nextKey);
            if (showToast && hadState) {
              activeUi?.showToast?.(`扬州实时天气：${describeLiveWeather(res.entry)}（已同步 3D 天气）`, 3200);
            }
          }
        }
      }
    } finally {
      liveWeatherLoading = false;
    }
  }

  // 遮罩撤除后的空闲帧预编译隐藏的相机武器材质（不改变玩法状态、不显示隐藏对象），
  // 消除首次进入 FPS/搜打撤时同步编译武器着色器造成的单帧卡顿。
  let hiddenPrewarmToken = 0;
  let hiddenPrewarmTimer = null;
  function scheduleHiddenCameraPrewarm(loadSeq) {
    const token = ++hiddenPrewarmToken;
    if (hiddenPrewarmTimer) {
      window.clearTimeout(hiddenPrewarmTimer);
      hiddenPrewarmTimer = null;
    }
    const jobs = sceneApi.getHiddenCameraPrewarmJobs?.() || [];
    const active = () => token === hiddenPrewarmToken && loadSeq === pendingLoadSeq;
    // 空闲帧调度：每帧绘制后只执行一个小任务，避免遮罩刚撤除时集中阻塞
    const queueIdle = (fn) => {
      window.requestAnimationFrame(() => {
        hiddenPrewarmTimer = window.setTimeout(() => {
          if (active()) fn();
        }, 0);
      });
    };
    hiddenPrewarmTimer = window.setTimeout(() => {
      if (!active()) return;
      const heavy = [];
      for (const job of jobs) {
        if (sceneApi.isMaterialProgramReady?.(job.mat)) continue;
        const b0 = sceneApi.renderer?.info?.programs?.length || 0;
        sceneApi.warmUpCompileRoot?.(job.root);
        const delta = (sceneApi.renderer?.info?.programs?.length || 0) - b0;
        if (delta > 0) heavy.push(job);
      }
      let hi = 0;
      const next = () => {
        if (!active()) return;
        if (hi >= heavy.length) return;
        const job = heavy[hi++];
        sceneApi.warmUpRenderHiddenCameraJob?.(job);
        queueIdle(next);
      };
      next();
    }, 300);
  }

  async function mountCampus(requestedId = null, opts = {}) {
    const loadSeq = ++pendingLoadSeq;
    switchingCampus = true;
    try {
    return await mountCampusInner(loadSeq, requestedId, opts);
    } finally {
      if (loadSeq === pendingLoadSeq) switchingCampus = false;
    }
  }

  async function mountCampusInner(loadSeq, requestedId = null, opts = {}) {

    const previewName = (indexData.campuses || []).find((c) => c.id === requestedId)?.name || '校园';
    const prevToastText = toast?.textContent || '';
    const prevToastHidden = toast ? toast.hidden : true;
    showCampusLoader(previewName);

    let loaded;
    try {
      [loaded] = await Promise.all([
        fetchCampusData(requestedId),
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
    await yieldFrame();
    if (loadSeq !== pendingLoadSeq) return;

    activeController?.abort();
    activeCleanup?.();
    sceneApi.clearLightingListeners();

    const nextController = new AbortController();
    activeController = nextController;
    const { signal } = nextController;

    // 更新浏览器标题与 URL ?campus=<id>（左上角主标题不重复显示具体校区）；首页后台预热（silent）时跳过
    if (!opts.silent) {
      const title = data.元信息?.标题 || `扬州大学${entry.name}三维漫游`;
      document.title = title;
      const h1 = document.getElementById('主标题');
      if (h1) h1.textContent = '扬州大学';
      const url = new URL(window.location.href);
      url.searchParams.set('campus', entry.id);
      window.history.replaceState(null, '', url.toString());
    }

    sceneApi.configureCampusBounds(view.center, view.span);
    sceneApi.camera.near = 0.5;
    sceneApi.camera.updateProjectionMatrix();
    sceneApi.camera.position.set(view.position.x, view.position.y, view.position.z);
    sceneApi.camera.lookAt(view.target.x, view.target.y, view.target.z);

    const resolvedLight = resolveLightPref(currentLightPref, nowForSchedule());
    const resolvedSeason = resolveSeasonPref(currentSeasonPref, nowForSchedule());
    const resolvedWeather = resolveWeatherNow();
    const campus = await createCampus(sceneApi.scene, data, view.bounds, (stage) => {
      if (loadSeq === pendingLoadSeq) updateLoaderStatus(`${entry.name} · ${stage}`);
    }, {
      seasonKey: resolvedSeason,
      weatherKey: resolvedWeather,
      presetKey: resolvedLight,
    });
    if (loadSeq !== pendingLoadSeq) {
      sceneApi.scene.remove(campus.campus);
      disposeObject3D(campus.campus);
      return;
    }
    // 深夜熄灯只在「自动·光照」时钟下生效；写入初始状态，随后的 setAtmosphere → applyLightingPreset 即按阶段生效
    campus.setNightLighting?.(currentLightPref === 'auto', getNightSchedule(nowForSchedule()));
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
      activeEBikes?.setSeason?.(sk);
    });
    sceneApi.onWeatherChange?.((wk) => {
      campus.setWeather?.(wk);
      soundscape.setWeather?.(wk);
      activeEBikes?.setWeather?.(wk);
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
    controls.setWalkValidator((x, z, pad, enforceBoundary) =>
      campus.life.isWalkable(x, z, pad, enforceBoundary) && !campus.life.isBlockedByActor(x, z));
    controls.setGroundHeightProvider(campus.life.getGroundY);
    controls.setSightContext?.({
      getTrees: campus.getTreePositions,
      isLineClear: campus.life.isViewLineClear,
    });
    controls.playIntroGlide?.();
    const [{ createFPSMode }, { createDawnRaidMode }, { createCampusEBikes }, { createCollegeWorldFx }] = await deferredGameplayModules;
    const collegeFx = createCollegeWorldFx(sceneApi.scene);
    const ebikes = await createCampusEBikes({
      parentGroup: campus.campus,
      data,
      bounds: view.bounds,
      life: campus.life,
      pickables: campus.pickables,
      onToast: (msg, ms) => activeUi?.showToast?.(msg, ms),
    });
    ebikes.setQuality?.(sceneApi.getQuality());
    ebikes.setSeason?.(resolvedSeason);
    ebikes.setWeather?.(resolvedWeather);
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
    let extremeDemoInstance = null;
    let extremeDemoLoading = null;
    function ensureExtremeDemo(onStateChange) {
      if (extremeDemoInstance) return Promise.resolve(extremeDemoInstance);
      if (!extremeDemoLoading) {
        extremeDemoLoading = import('./extreme-demo.js')
          .then(({ createExtremeDemo }) => {
            if (loadSeq !== pendingLoadSeq) return null;
            extremeDemoInstance = createExtremeDemo({
              sceneApi,
              campus,
              controls,
              ebikes,
              soundscape,
              data,
              bounds: view.bounds,
              onStateChange: (st) => onStateChange?.(st),
              onToast: (msg, ms) => activeUi?.showToast?.(msg, ms),
            });
            extremeDemoInstance.setQuality?.(sceneApi.getQuality());
            sceneApi.onQualityChange?.((tier) => extremeDemoInstance?.setQuality?.(tier));
            activeExtremeDemo = extremeDemoInstance;
            return extremeDemoInstance;
          })
          .catch((err) => {
            extremeDemoLoading = null;
            console.warn('[extreme-demo] 演练引擎加载失败', err);
            return null;
          });
      }
      return extremeDemoLoading;
    }

    const ui = setupUI({
      sceneApi,
      campus,
      controls,
      ebikes,
      collegeFx,
      ensureExtremeDemo,
      getExtremeDemo: () => extremeDemoInstance,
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
        activeCampus?.setNightLighting?.(nextPref === 'auto', getNightSchedule(nowForSchedule()));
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
      initialWeatherPref: liveWeatherEnabled ? 'live' : currentWeatherPref,
      onWeatherPrefChange: (nextPref) => {
        if (nextPref === 'live') {
          liveWeatherEnabled = true;
          try {
            window.localStorage.setItem(LIVE_WEATHER_PREF_STORAGE, 'on');
          } catch {
            // 忽略无痕模式写入限制
          }
          updateLiveWeatherOptionLabel();
          if (liveWeatherState?.mapped?.weatherKey) {
            sceneApi.setWeather?.(resolveWeatherPref(liveWeatherState.mapped.weatherKey));
          }
          refreshLiveWeatherNow(true);
          return;
        }
        liveWeatherEnabled = false;
        currentWeatherPref = nextPref;
        try {
          window.localStorage.setItem(WEATHER_PREF_STORAGE, nextPref);
          window.localStorage.setItem(LIVE_WEATHER_PREF_STORAGE, 'off');
        } catch {
          // 忽略无痕模式写入限制
        }
        updateLiveWeatherOptionLabel();
      },
      signal,
    });
    // 在加载遮罩之下提前完成首帧离屏缓冲初始化与着色器编译（含水面反射与雨丝）：
    // 先按材质逐帧分批预热场景程序（每帧最多编译 2 个新程序），避免单帧同步编译全部程序导致加载小猫定格数秒；
    // 全部可见材质就绪后再做一次完整预热与后期管线（不再全量同步 compile），最后撤除遮罩。
    await yieldFrame();
    if (loadSeq === pendingLoadSeq) {
      campus.setWarmUpVisibility?.(true);
      const batcher = sceneApi.createWarmUpBatcher?.();
      if (batcher) {
        try {
          let guard = 0;
          while (loadSeq === pendingLoadSeq && guard < 600) {
            const progress = batcher.getProgress?.();
            if (progress && progress.total > 0) {
              const pct = Math.min(99, Math.round((progress.done / progress.total) * 100));
              updateLoaderStatus(`${entry.name} · 正在准备画面材质… ${pct}%`);
            }
            if (batcher.step()) break;
            guard += 1;
            await yieldFrame();
          }
        } finally {
          batcher.abort?.();
          campus.setWarmUpVisibility?.(false);
        }
      }
      if (loadSeq === pendingLoadSeq) {
        if (batcher) {
          updateLoaderStatus(`${entry.name} · 正在完成画面渲染…`);
          // 逐帧预热后期管线（高光提取 → 模糊 → 合成），避免后期程序挤在最后一次预热里同步编译
          let postGuard = 0;
          while (loadSeq === pendingLoadSeq && postGuard < 8) {
            if (sceneApi.warmUpPostStep?.() ?? true) break;
            postGuard += 1;
            await yieldFrame();
          }
          if (loadSeq === pendingLoadSeq) sceneApi.warmUp?.({ compile: false });
        } else {
          campus.setWarmUpVisibility?.(true);
          sceneApi.warmUp?.();
          campus.setWarmUpVisibility?.(false);
        }
        if (loadSeq === pendingLoadSeq) {
          sceneApi.renderFrame();
          // 锚定当前校区已编译的着色器程序，供切校区复用
          sceneApi.retainShaderPrograms?.();
        }
      }
    }
    hideCampusLoader(loadSeq);
    if (loadSeq === pendingLoadSeq) scheduleHiddenCameraPrewarm(loadSeq);
    // 遮罩撤除后再空闲预热学院小游戏弹窗模块（college_games.js 已移出首屏静态依赖）
    window.setTimeout(() => ui.preloadDeferred?.(), 1200);
    if (urlDemo && loadSeq === pendingLoadSeq) {
      window.setTimeout(() => {
        if (loadSeq === pendingLoadSeq) ui.startExtremeDemoById?.(urlDemo, { flyCamera: true });
      }, 220);
    }

    activeCampus = campus;
    activeEBikes = ebikes;
    activeCollegeFx = collegeFx;
    activeExtremeDemo = extremeDemoInstance;
    activeControls = controls;
    activeFps = fps;
    activeRaid = raid;
    activeUi = ui;
    activeCampusId = entry.id;
    try {
      window.localStorage.setItem(LAST_CAMPUS_STORAGE, entry.id);
    } catch {
      // 忽略无痕模式写入限制
    }

    activeCleanup = () => {
      // 释放旧校区前先锚定已编译程序（含游玩过程中首次编译的武器/道具/特效材质），切校区后无需重编译
      sceneApi.retainShaderPrograms?.();
      ebikes?.dispose?.();
      collegeFx?.dispose?.();
      extremeDemoInstance?.dispose?.();
      extremeDemoInstance = null;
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
      activeCollegeFx = null;
      activeExtremeDemo = null;
      activeControls = null;
      activeFps = null;
      activeRaid = null;
      activeUi = null;
      activeCampusId = null;
    };
  }

  // 校区数据缓存：首页并行预取六份 campus.json，点击/预热直接命中
  function fetchCampusData(requestedId) {
    const key = requestedId || '__default__';
    if (!campusDataCache.has(key)) {
      const p = loadCampusData(requestedId, indexData).catch((err) => {
        campusDataCache.delete(key);
        throw err;
      });
      campusDataCache.set(key, p);
    }
    return campusDataCache.get(key);
  }

  function readLastCampusId() {
    try {
      const saved = window.localStorage.getItem(LAST_CAMPUS_STORAGE);
      if (saved && (indexData.campuses || []).some((c) => c.id === saved && c.status === 'ready')) return saved;
    } catch {
      // 忽略无痕模式读取限制
    }
    return null;
  }

  function updatePickerCardStatus(id, text) {
    const card = pickerCards.get(id);
    if (!card) return;
    const stateEl = card.querySelector('.校选卡状态');
    const barEl = card.querySelector('.校选卡进度');
    const clean = String(text).replace(/^.*? · /, '');
    if (stateEl) stateEl.textContent = clean;
    let pct = 10;
    const pctMatch = clean.match(/(\d+)%/);
    if (/正在准备画面材质/.test(clean) && pctMatch) {
      pct = 78 + Math.round(Number(pctMatch[1]) * 0.2);
    } else {
      for (const [key, val] of PICKER_STAGE_PCT) {
        if (clean.includes(key)) { pct = val; break; }
      }
    }
    if (barEl) barEl.style.width = `${pct}%`;
  }

  function pickerCampusEntry(id) {
    return (indexData.campuses || []).find((c) => c.id === id) || null;
  }

  // 左下焦点区指标：数据未就绪时给出读取提示，就绪后回填建筑/委托/萌猫计数
  function paintPickerPreviewCanvas(id) {
    const metricEl = document.getElementById('校选焦点指标');
    if (!metricEl) return;
    if (!pickerPlanCache.has(id)) {
      metricEl.textContent = '正在读取校区数据…';
      return;
    }
    const d = pickerPlanCache.get(id) || {};
    const buildings = (d.建筑 || []).length;
    const quests = (d.委托配置 || []).length;
    const cats = (d.萌猫配置 || []).length;
    metricEl.textContent = `建筑 ${buildings} · 委托 ${quests} · 萌猫 ${cats}`;
  }

  // 左下焦点区主钮文案：预热完成的校区提示「即刻漫游」
  function syncPickerEnterLabel(id, warmId) {
    const btnEl = document.getElementById('校选进入主钮');
    const entry = pickerCampusEntry(id);
    if (!btnEl || !entry) return;
    const instant = id === warmId && pickerEl.classList.contains('实景就绪');
    btnEl.textContent = `进入${entry.name}${instant ? '（即刻漫游）' : ''} →`;
  }

  function syncPickerPreview(id) {
    if (!id || id === previewCampusId) return;
    previewCampusId = id;
    const meta = CAMPUS_ATLAS_META[id] || {};
    const entry = pickerCampusEntry(id) || {};
    pickerGridEl.querySelectorAll('.校选卡').forEach((el) => {
      el.classList.toggle('当前聚焦', el.dataset.campus === id);
    });
    const numEl = document.getElementById('校选焦点序号');
    const codeEl = document.getElementById('校选焦点图号');
    const subEl = document.getElementById('校选焦点副题');
    const nameEl = document.getElementById('校选焦点名');
    const noteEl = document.getElementById('校选焦点注记');
    if (numEl) numEl.textContent = meta.num || '';
    if (codeEl) codeEl.textContent = meta.code || '';
    if (subEl) subEl.textContent = entry.subtitle || '';
    if (nameEl) nameEl.textContent = entry.name || '';
    if (noteEl) noteEl.textContent = meta.note || entry.themeTag || '';
    paintPickerPreviewCanvas(id);
    const ready = (indexData.campuses || []).filter((c) => c.status === 'ready');
    syncPickerEnterLabel(id, readLastCampusId() || indexData.defaultCampus || (ready[0] && ready[0].id));
  }

  function renderPickerCards() {
    pickerVisible = true;
    const list = (indexData.campuses || []).filter((c) => c.status === 'ready');
    const lastId = readLastCampusId();
    const warmId = lastId || indexData.defaultCampus || (list[0] && list[0].id);
    pickerGridEl.innerHTML = list.map((c) => {
      const meta = CAMPUS_ATLAS_META[c.id] || {};
      return `
        <button class="校选卡" type="button" data-campus="${c.id}">
          <div class="校选卡顶行">
            <span class="校选序号">${meta.num || ''}</span>
            <h2 class="校选名">${c.name}</h2>
            ${c.id === lastId ? '<span class="校选上次标" title="上次到访">上次</span>' : ''}
          </div>
          <div class="校选总平框" data-plan="${c.id}"><span class="校选总平占位">·</span></div>
          <div class="校选底行">
            <div class="校选副题">${c.themeTag || c.subtitle || ''}</div>
            <div class="校选标签行" data-tags="${c.id}">
              <span class="校选小签">委托 5</span>
            </div>
          </div>
          <div class="校选卡状态"></div>
          <div class="校选卡进度"></div>
        </button>`;
    }).join('');
    pickerCards.clear();
    pickerGridEl.querySelectorAll('.校选卡').forEach((el) => {
      pickerCards.set(el.dataset.campus, el);
      el.addEventListener('mouseenter', () => syncPickerPreview(el.dataset.campus));
      el.addEventListener('focusin', () => syncPickerPreview(el.dataset.campus));
    });
    pickerGridEl.addEventListener('click', (e) => {
      const card = e.target.closest('.校选卡');
      if (card) pickCampus(card.dataset.campus);
    });
    // 左下焦点区主钮：进入当前聚焦校区（无聚焦时回落到预热校区）
    const enterBtn = document.getElementById('校选进入主钮');
    if (enterBtn) {
      enterBtn.addEventListener('click', () => pickCampus(previewCampusId || warmId));
    }
    syncPickerPreview(warmId);
    // 后台并行预取六校区数据：补总平缩略图与指标，同时供点击/预热直接命中缓存
    for (const c of list) {
      fetchCampusData(c.id).then((res) => {
        const d = res.data || {};
        pickerPlanCache.set(c.id, d);
        const planEl = pickerGridEl.querySelector(`[data-plan="${c.id}"]`);
        if (planEl) planEl.innerHTML = renderCampusPlanSvg(d, { width: 180, height: 64, compact: true });
        const tagEl = pickerGridEl.querySelector(`[data-tags="${c.id}"]`);
        if (tagEl) {
          const buildings = (d.建筑 || []).length;
          const cats = (d.萌猫配置 || []).length;
          tagEl.innerHTML = `<span class="校选小签">建筑 ${buildings}</span><span class="校选小签">萌猫 ${cats}</span>`;
        }
        if (c.id === previewCampusId) paintPickerPreviewCanvas(c.id);
      }).catch(() => {});
    }
  }

  // 后台静默预热上次/默认校区：共享模型与材质提前就绪，点击它几乎无感知
  function startPickerWarmup() {
    const list = (indexData.campuses || []).filter((c) => c.status === 'ready');
    const warmId = readLastCampusId() || indexData.defaultCampus || (list[0] && list[0].id);
    const warmEntry = list.find((c) => c.id === warmId) || null;
    if (warmId) {
      pickerWarm = {
        id: warmId,
        promise: mountCampus(warmId, { silent: true }).then(() => {
          // 预热完成且首页仍在前台：开启全屏实时 3D 缓慢环拍，底部校区条之上直接看到实景
          if (pickerVisible && pickerEl) {
            if (activeControls?.orbit) {
              activeControls.orbit.autoRotate = true;
              activeControls.orbit.autoRotateSpeed = 0.36;
            }
            pickerEl.classList.add('实景就绪');
            const liveEl = document.getElementById('校选实景标');
            if (liveEl && warmEntry) liveEl.textContent = `实时三维航拍 · ${warmEntry.name}`;
            if (previewCampusId === warmId) syncPickerEnterLabel(warmId, warmId);
            sceneApi.renderFrame?.();
          }
        }).catch((err) => {
          console.warn('[picker] 预热校区失败', err);
        }),
      };
    }
  }

  async function pickCampus(id) {
    if (pickerLoading || !pickerVisible) return;
    const card = pickerCards.get(id);
    if (!card) return;
    pickerLoading = true;
    pickerLoadingId = id;
    pickerGridEl.querySelectorAll('.校选卡').forEach((el) => el.classList.toggle('淡化', el !== card));
    card.classList.add('选中', '载入中');
    updatePickerCardStatus(id, '载入数据…');
    let ok = false;
    try {
      if (pickerWarm && pickerWarm.id === id) {
        await pickerWarm.promise;
        if (activeCampusId === id) ok = true;
      }
      if (!ok) {
        await mountCampus(id);
        ok = true;
      }
    } catch (err) {
      console.warn('[picker] 进入校区失败', err);
    }
    if (!ok) {
      pickerLoading = false;
      pickerLoadingId = null;
      pickerGridEl.querySelectorAll('.校选卡').forEach((el) => el.classList.remove('淡化', '选中', '载入中'));
      const stateEl = card.querySelector('.校选卡状态');
      const barEl = card.querySelector('.校选卡进度');
      if (stateEl) stateEl.textContent = '加载失败，请重试';
      if (barEl) barEl.style.width = '0%';
      return;
    }
    enterCampusFromPicker(id);
  }

  function enterCampusFromPicker(id) {
    pickerLoading = false;
    pickerLoadingId = null;
    pickerVisible = false;
    // 退出首页：关闭缓慢环拍并恢复局内 HUD
    if (activeControls?.orbit) activeControls.orbit.autoRotate = false;
    document.body.classList.remove('首页模式');
    const entry = (indexData.campuses || []).find((c) => c.id === id);
    if (entry) {
      const title = `扬州大学${entry.name}三维漫游`;
      if (!document.title.includes(entry.name)) document.title = title;
      const url = new URL(window.location.href);
      url.searchParams.set('campus', id);
      window.history.replaceState(null, '', url.toString());
    }
    if (loaderEl) {
      loaderEl.classList.add('已隐藏');
      loaderEl.hidden = true;
    }
    pickerEl.classList.add('已隐藏');
    window.setTimeout(() => { pickerEl.hidden = true; }, 340);
    updateLiveWeatherOptionLabel();
    sceneApi.renderFrame?.();
  }

  const initialCampus = new URLSearchParams(window.location.search).get('campus');
  if (pickerMode) {
    startPickerWarmup();
  } else {
    await mountCampus(initialCampus);
  }
  updateLiveWeatherOptionLabel();
  // 实时天气：不占首屏关键路径，首屏就绪后再异步拉取扬州实时（失败自动回退缓存/手动天气）；首页模式下立即发起
  if (liveWeatherEnabled) {
    if (pickerMode) refreshLiveWeatherNow(false);
    else window.setTimeout(() => { refreshLiveWeatherNow(true); }, 800);
  }

  // 每分钟检测一次系统时间：处于「自动」时跨越时段或月份边界即平滑更新
  window.setInterval(() => {
    if (currentLightPref === 'auto' || currentSeasonPref === 'auto') {
      activeUi?.syncSystemTime?.();
    }
    // 深夜熄灯时钟：每分钟按本地时刻刷新阶段（22/23/0/2 点边界递减路灯/亮窗/宿舍灯，手动光照不生效）
    if (activeCampus && currentLightPref === 'auto') {
      activeCampus.setNightLighting?.(true, getNightSchedule(nowForSchedule()));
    }
    // 实时天气每 10 分钟刷新一次（默认开启，手动天气时停止轮询）
    if (liveWeatherEnabled && !liveWeatherLoading && Date.now() - lastLiveWeatherAttempt > LIVE_WEATHER_TTL_MS) {
      refreshLiveWeatherNow(true);
    }
  }, 60000);

  const clock = new THREE.Clock();
  let hudAccumulator = 0;

  function animate() {
    requestAnimationFrame(animate);
    // 切换校区加载期间暂停场景更新与绘制：加载遮罩为纯 DOM/CSS 动画不受影响，
    // 同时避免旧校区被销毁后仍被更新、以及半成品新校区每让出一帧就提前编译一批材质（灯光数量未定型会导致程序 key 漂移并重复编译）
    if (switchingCampus || pickerVisible) {
      clock.getDelta();
      return;
    }
    const dt = Math.max(0, Math.min(clock.getDelta(), 0.1));
    const elapsed = clock.elapsedTime;
    if (activeControls && activeCampus) {
      activeControls.update(dt);
      activeEBikes?.update?.(dt, elapsed, activeControls, sceneApi.camera);
      const isFp = activeControls.getMode() !== 'orbit';
      sceneApi.updateShadowFocus(activeControls.getPlayerPos(), isFp, activeControls.orbit?.target);
      sceneApi.updateAtmosphere?.(elapsed, isFp);
      activeCampus.update(elapsed, sceneApi.camera, dt, activeControls.getPlayerPos(), isFp);
      activeExtremeDemo?.update?.(dt, elapsed, isFp ? activeControls.getPlayerPos() : activeControls.orbit?.target, sceneApi.camera.position);
      activeCollegeFx?.update?.(dt, elapsed, isFp ? activeControls.getPlayerPos() : null);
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
