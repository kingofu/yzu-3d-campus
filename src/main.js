// 多校区统一入口：首页纯矢量图志零 Three.js 秒开；点击校区或直链时再按需加载 3D 引擎与日间/战斗模块。
import { getCampusView, loadCampusData, loadCampusIndex } from './data.js';
import {
  SEASON_PRESETS,
  WEATHER_PRESETS,
  isValidLightPref,
  resolveLightHour,
  resolveLightPref,
  resolveSeasonPref,
  resolveWeatherPref,
} from './config.js';
import { getNightSchedule } from './night-schedule.js';
import { readLiveWeatherCache, refreshLiveWeather, describeLiveWeather, LIVE_WEATHER_TTL_MS } from './live-weather.js';
import { yieldFrame } from './frame-yield.js';
import { CAMPUS_ATLAS_META } from './picker-atlas.js';
import { getCollegeGamesForCampus } from './college_games_data.js';
import { getCampusPerks, getCampusRankInfo, loadCampusCard } from './campus-progress.js';

// 核心 3D 引擎与日间玩法按需加载：首页零下载/零解析 Three.js 与 40+ 场景模块，实现毫秒级开屏；
// 战斗模式（fps.js / raid.js）更推迟到玩家真正点开「午夜」或「凌晨」时再按需加载。
let engine3DPromise = null;
function load3DEngine() {
  if (!engine3DPromise) {
    engine3DPromise = Promise.all([
      import('three'),
      import('./scene.js'),
      import('./campus.js'),
      import('./controls.js'),
      import('./ui.js'),
      import('./soundscape.js'),
      import('./animal-models.js'),
    ]).then(([THREE, sceneMod, campusMod, controlsMod, uiMod, soundMod, animalMod]) => ({
      THREE,
      createScene: sceneMod.createScene,
      disposeObject3D: sceneMod.disposeObject3D,
      createCampus: campusMod.createCampus,
      createControls: controlsMod.createControls,
      setupUI: uiMod.setupUI,
      createCampusSoundscape: soundMod.createCampusSoundscape,
      preloadAnimalModels: animalMod.preloadAnimalModels,
    }));
  }
  return engine3DPromise;
}

let daytimeModulesPromise = null;
function loadDaytimeGameplayModules() {
  if (!daytimeModulesPromise) {
    daytimeModulesPromise = Promise.all([
      import('./ebikes.js'),
      import('./college_fx.js'),
      import('./campus-delivery.js'),
      import('./disaster-rescue.js'),
    ]);
  }
  return daytimeModulesPromise;
}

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
  '人视漫步：WASD 移动，按住左键拖拽环视校园',
  '漫步靠近校园小猫按 E 喂粮，靠近路边小龟王按 F 骑行',
  '点击底部「天时」可调节 24 小时时刻、四季与晴雨雪雾',
  '按 H 或在右上「设置 ▾」中可切换纯粹全屏观景',
  '按 P 或点右上「玩法」可直达急送、救援、学院挑战与午夜/凌晨模式',
  '点击右上「拍照」可生成当前校区风光明信片并盖章留念',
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
  const MIN_LOADER_MS = 220;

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
  let pickerRendered = false;
  let pickerLoading = false;
  let pickerLoadingId = null;
  let activeCampusId = null;
  let activeCollegeFx = null;
  const pickerCards = new Map();
  const campusDataCache = new Map();
  // 首页全幅实景预览状态：须在 renderPickerCards 调用前初始化，避免 TDZ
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
  function dateForSolarHour(hourFloat) {
    const hNorm = ((Number(hourFloat) % 24) + 24) % 24;
    const h = Math.floor(hNorm);
    const m = Math.min(59, Math.round((hNorm - h) * 60));
    const base = nowForSchedule();
    return new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m, 0);
  }
  const isValidSeasonPref = (v) => v === 'auto' || Boolean(v && SEASON_PRESETS[v]);
  const urlLight = initParams.get('light');
  let savedLightPref = isValidLightPref(urlLight) ? urlLight : 'auto';
  const urlSeason = initParams.get('season');
  let savedSeasonPref = isValidSeasonPref(urlSeason) ? urlSeason : 'auto';
  const isValidWeatherPref = (v) => v === 'snow' || Boolean(v && WEATHER_PRESETS[v]);
  const urlWeather = initParams.get('weather');
  const urlDemo = initParams.get('demo');
  const urlView = initParams.get('view');
  const urlWeatherManual = Boolean(urlWeather && isValidWeatherPref(urlWeather));
  let savedWeatherPref = isValidWeatherPref(urlWeather) ? resolveWeatherPref(urlWeather) : 'clear';
  // 实时天气默认开启：URL 显式 ?weather=xxx 强制手动（验收/复现用）；?live=0/1 或 localStorage 可关闭/开启
  const urlLive = initParams.get('live');
  const urlLiveFlag = (urlLive === '0' || urlLive === 'off' || urlLive === 'false') ? false
    : (urlLive === '1' || urlLive === 'on' || urlLive === 'true') ? true : null;
  let savedLiveWeather = !urlWeatherManual && (urlLiveFlag === null ? true : urlLiveFlag);
  try {
    savedQuality = window.localStorage.getItem(QUALITY_STORAGE) || detectDefaultQuality();
    if (!isValidLightPref(urlLight) && forcedHour === null) {
      const storedLight = window.localStorage.getItem(LIGHT_PREF_STORAGE);
      if (isValidLightPref(storedLight)) savedLightPref = storedLight;
    }
    if (!isValidSeasonPref(urlSeason)) {
      const storedSeason = window.localStorage.getItem(SEASON_PREF_STORAGE);
      if (isValidSeasonPref(storedSeason)) savedSeasonPref = storedSeason;
    }
    if (!isValidWeatherPref(urlWeather)) {
      const storedWeather = window.localStorage.getItem(WEATHER_PREF_STORAGE);
      if (isValidWeatherPref(storedWeather)) savedWeatherPref = resolveWeatherPref(storedWeather);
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
  // 首页纯矢量图志秒开：绝不在首页初始化 WebGL、不解析 Three.js，点选校区后再按需建场景
  let engine3D = null;
  let sceneApi = null;
  let soundscape = null;
  function ensureScene(eng) {
    if (!sceneApi) {
      sceneApi = eng.createScene(container, undefined, undefined, resolveLightPref(savedLightPref, nowForSchedule()));
      sceneApi.setQuality(savedQuality);
    }
    if (!soundscape) {
      soundscape = eng.createCampusSoundscape();
      soundscape.setEnabled(true);
    }
    return sceneApi;
  }
  if (pickerMode) renderPickerCards();

  let activeControls = null;
  let activeCampus = null;
  let activeEBikes = null;
  let activeDelivery = null;
  let activeRescue = null;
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
    if (opt) {
      if (liveWeatherEnabled && liveWeatherState?.mapped) {
        opt.textContent = `自动·实时（${describeLiveWeather(liveWeatherState)}${liveWeatherState.stale ? '·缓存' : ''}）`;
        opt.title = `${liveWeatherState.place || '扬州'}实时天气（Open-Meteo）· WMO ${liveWeatherState.mapped.code ?? '—'}${liveWeatherState.mapped.note ? ' · ' + liveWeatherState.mapped.note : ''}`;
      } else {
        opt.textContent = '自动·实时';
        opt.title = '跟随扬州实时天气（Open-Meteo）';
      }
    }
    activeUi?.syncAtmosphereChip?.();
  }

  async function refreshLiveWeatherNow(showToast = true) {
    if (liveWeatherLoading) return;
    liveWeatherLoading = true;
    lastLiveWeatherAttempt = Date.now();
    try {
      const res = await refreshLiveWeather({ timeoutMs: 6000 });
      if (res?.entry?.mapped) {
        const prevKey = sceneApi?.getWeather?.();
        const hadState = Boolean(liveWeatherState);
        liveWeatherState = res.entry;
        updateLiveWeatherOptionLabel();
        if (liveWeatherEnabled && sceneApi) {
          const nextKey = resolveWeatherPref(res.entry.mapped.weatherKey);
          if (nextKey !== prevKey) {
            sceneApi.setWeather?.(nextKey);
            activeUi?.syncAtmosphereChip?.();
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
    const daytimeModsTask = loadDaytimeGameplayModules();
    try {
      const [eng, dataRes] = await Promise.all([
        load3DEngine(),
        fetchCampusData(requestedId),
      ]);
      engine3D = eng;
      loaded = dataRes;
      await eng.preloadAnimalModels();
    } catch (err) {
      hideCampusLoader(loadSeq);
      if (toast && loadSeq === pendingLoadSeq) {
        toast.textContent = prevToastHidden ? `加载${previewName}失败，请重试` : prevToastText;
        toast.hidden = false;
      }
      throw err;
    }
    if (loadSeq !== pendingLoadSeq) return;
    const scene = ensureScene(engine3D);
    const { createCampus, createControls, setupUI, disposeObject3D } = engine3D;
    const { entry, data } = loaded;
    const view = getCampusView(data);
    await yieldFrame();
    if (loadSeq !== pendingLoadSeq) return;

    activeController?.abort();
    activeCleanup?.();
    scene.clearLightingListeners();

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

    const nowDate = nowForSchedule();
    const resolvedSolarHour = resolveLightHour(currentLightPref, nowDate);
    const resolvedLight = resolveLightPref(currentLightPref, nowDate);
    const resolvedSeason = resolveSeasonPref(currentSeasonPref, nowDate);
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
    // 深夜熄灯随当前 24 小时时刻生效（22/23/00/02 递减路灯与宿舍亮窗；18:00/20:30 为全亮）
    campus.setNightLighting?.(true, getNightSchedule(dateForSolarHour(resolvedSolarHour)));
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
      const isDark = Boolean(preset?.darkTheme) || presetKey === 'dusk' || presetKey === 'night' || presetKey === 'midnight' || presetKey === 'predawn' || presetKey === 'dawn' || presetKey === 'apocalypse';
      document.body.classList.toggle('暗夜主题', isDark);
    });
    sceneApi.setAtmosphere({
      solarHour: resolvedSolarHour,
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
    const [{ createCampusEBikes }, { createCollegeWorldFx }, { createCampusDelivery }, { createDisasterRescue }] = await daytimeModsTask;
    if (loadSeq !== pendingLoadSeq) return;
    const collegeFx = createCollegeWorldFx(sceneApi.scene);
    const ebikes = await createCampusEBikes({
      parentGroup: campus.campus,
      data,
      bounds: view.bounds,
      life: campus.life,
      pickables: campus.pickables,
      onToast: (msg, ms) => activeUi?.showToast?.(msg, ms),
    });
    if (loadSeq !== pendingLoadSeq) {
      ebikes?.dispose?.();
      collegeFx?.dispose?.();
      return;
    }
    ebikes.setQuality?.(sceneApi.getQuality());
    ebikes.setSeason?.(resolvedSeason);
    ebikes.setWeather?.(resolvedWeather);
    ebikes.setLightingPreset?.(resolvedLight);
    ebikes.setUpgradePerks?.(getCampusPerks());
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

    // 午夜 FPS 与 凌晨搜打撤 按需懒加载：日间进校零构建、零隐藏武器着色器编译
    let fpsInstance = null;
    let fpsLoading = null;
    function ensureFps() {
      if (fpsInstance) return Promise.resolve(fpsInstance);
      if (!fpsLoading) {
        fpsLoading = import('./fps.js')
          .then(({ createFPSMode }) => {
            if (loadSeq !== pendingLoadSeq) return null;
            fpsInstance = createFPSMode({
              scene: sceneApi.scene,
              camera: sceneApi.camera,
              campus,
              controls,
              data,
              onRunEnd: (rec) => activeUi?.recordFpsResult?.(rec),
            });
            activeFps = fpsInstance;
            return fpsInstance;
          })
          .catch((err) => {
            fpsLoading = null;
            console.warn('[fps] 午夜防守引擎加载失败', err);
            return null;
          });
      }
      return fpsLoading;
    }

    let raidInstance = null;
    let raidLoading = null;
    function ensureRaid() {
      if (raidInstance) return Promise.resolve(raidInstance);
      if (!raidLoading) {
        raidLoading = import('./raid.js')
          .then(({ createDawnRaidMode }) => {
            if (loadSeq !== pendingLoadSeq) return null;
            raidInstance = createDawnRaidMode({
              scene: sceneApi.scene,
              camera: sceneApi.camera,
              campus,
              controls,
              data,
            });
            activeRaid = raidInstance;
            return raidInstance;
          })
          .catch((err) => {
            raidLoading = null;
            console.warn('[raid] 凌晨搜打撤引擎加载失败', err);
            return null;
          });
      }
      return raidLoading;
    }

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

    const delivery = createCampusDelivery({
      parentGroup: campus.campus,
      data,
      campus,
      controls,
      ebikes,
      onStateChange: (st) => activeUi?.renderDeliveryHud?.(st),
      onToast: (msg, ms) => activeUi?.showToast?.(msg, ms),
    });
    const rescue = createDisasterRescue({
      parentGroup: campus.campus,
      data,
      bounds: view.bounds,
      campus,
      controls,
      ebikes,
      startExtremeScenario: (id, scOpts) => activeUi?.startExtremeDemoById?.(id, scOpts),
      stopExtremeScenario: (stOpts) => extremeDemoInstance?.stop?.(stOpts),
      onStateChange: (st) => activeUi?.renderRescueHud?.(st),
      onToast: (msg, ms) => activeUi?.showToast?.(msg, ms),
    });

    const ui = setupUI({
      sceneApi,
      campus,
      controls,
      ebikes,
      collegeFx,
      delivery,
      rescue,
      ensureExtremeDemo,
      getExtremeDemo: () => extremeDemoInstance,
      ensureFps,
      ensureRaid,
      fps: null,
      raid: null,
      data,
      indexData,
      campusEntry: entry,
      switchCampus: mountCampus,
      onReturnHome: reopenCampusPicker,
      soundscape,
      autoOpenDawnPrep: Boolean(opts.autoDawnPrep),
      getNow: nowForSchedule,
      initialLightPref: currentLightPref,
      onLightPrefChange: (nextPref, nextSolarHour = null) => {
        currentLightPref = nextPref;
        const h = Number.isFinite(Number(nextSolarHour)) ? Number(nextSolarHour) : resolveLightHour(nextPref, nowForSchedule());
        activeCampus?.setNightLighting?.(true, getNightSchedule(dateForSolarHour(h)));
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
    // 遮罩撤除后再空闲预热学院小游戏弹窗模块（college_games.js 已移出首屏静态依赖）
    window.setTimeout(() => ui.preloadDeferred?.(), 1400);

    activeCampus = campus;
    activeEBikes = ebikes;
    activeDelivery = delivery;
    activeRescue = rescue;
    activeCollegeFx = collegeFx;
    activeExtremeDemo = extremeDemoInstance;
    activeControls = controls;
    activeFps = fpsInstance;
    activeRaid = raidInstance;
    activeUi = ui;
    activeCampusId = entry.id;
    try {
      window.localStorage.setItem(LAST_CAMPUS_STORAGE, entry.id);
    } catch {
      // 忽略无痕模式写入限制
    }

    // 进场运镜与直达模式调度：默认低空俯冲落到该校区黄金广场（告别空旷鸟瞰）；?view=orbit / ?demo= 保持鸟瞰
    const launchMode = opts.launchMode || null;
    if (urlDemo && loadSeq === pendingLoadSeq) {
      controls.playIntroGlide?.();
      window.setTimeout(() => {
        if (loadSeq === pendingLoadSeq) ui.startExtremeDemoById?.(urlDemo, { flyCamera: true });
      }, 220);
    } else if (launchMode === 'fps') {
      controls.setMode('walk');
      ui.syncModeUi?.('walk');
      window.setTimeout(() => {
        if (loadSeq === pendingLoadSeq) ui.startFps?.({ returnMode: 'walk', briefing: true });
      }, 160);
    } else if (launchMode === 'raid') {
      controls.playScenicDropIn?.();
      window.setTimeout(() => {
        if (loadSeq === pendingLoadSeq) ui.openDawnPrepModal?.();
      }, 260);
    } else if (launchMode === 'delivery') {
      controls.setMode('walk');
      ui.syncModeUi?.('walk');
      window.setTimeout(() => {
        if (loadSeq === pendingLoadSeq) ui.startDelivery?.({ briefing: true });
      }, 180);
    } else if (launchMode === 'rescue') {
      controls.setMode('walk');
      ui.syncModeUi?.('walk');
      window.setTimeout(() => {
        if (loadSeq === pendingLoadSeq) ui.startRescue?.('typhoon', { briefing: true });
      }, 180);
    } else if (urlView === 'orbit') {
      controls.playIntroGlide?.();
    } else {
      controls.playScenicDropIn?.(() => {
        if (loadSeq === pendingLoadSeq) ui.onPlazaLanded?.();
      });
    }

    activeCleanup = () => {
      // 释放旧校区前先锚定已编译程序（含游玩过程中首次编译的武器/道具/特效材质），切校区后无需重编译
      sceneApi?.retainShaderPrograms?.();
      campus?.dispose?.();
      delivery?.dispose?.();
      rescue?.dispose?.();
      ebikes?.dispose?.();
      collegeFx?.dispose?.();
      extremeDemoInstance?.dispose?.();
      extremeDemoInstance = null;
      fpsInstance?.setActive(false);
      fpsInstance?.dispose?.();
      fpsInstance = null;
      raidInstance?.setActive(false);
      raidInstance?.dispose?.();
      raidInstance = null;
      controls?.dispose?.();
      if (campus?.campus && sceneApi) {
        sceneApi.scene.remove(campus.campus);
        disposeObject3D(campus.campus);
      }
      activeCampus = null;
      activeEBikes = null;
      activeDelivery = null;
      activeRescue = null;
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

  // 首页全幅 3D 预渲染背景六图层直切（每校区独立 img 图层，彻底消除快速来回悬停时的双槽竞态与漏切）
  function ensurePickerHeroSrc(img) {
    if (!img) return;
    const cid = img.dataset.heroId;
    if (cid && !img.getAttribute('src')) {
      img.src = `./assets/hero/${cid}.webp`;
    }
  }
  function crossfadePickerHero(id) {
    const stage = document.getElementById('校选舞台');
    if (!stage) return;
    const imgs = stage.querySelectorAll('.校选背景图[data-hero-id]');
    imgs.forEach((img) => {
      const isTarget = img.dataset.heroId === id;
      if (isTarget) ensurePickerHeroSrc(img);
      img.classList.toggle('显现', isTarget);
    });
  }

  // 左下焦点区指标（按需轻量拉取当前聚焦校区的 campus.json 统计，不阻塞首屏）
  function paintPickerMetrics(id) {
    const metricEl = document.getElementById('校选焦点指标');
    if (!metricEl) return;
    const gamesCount = getCollegeGamesForCampus(id).length;
    if (!pickerPlanCache.has(id)) {
      metricEl.textContent = `学院挑战 ${gamesCount} 门`;
      fetchCampusData(id).then((res) => {
        const d = res.data || {};
        pickerPlanCache.set(id, d);
        if (previewCampusId === id) paintPickerMetrics(id);
      }).catch(() => {});
      return;
    }
    const d = pickerPlanCache.get(id) || {};
    const buildings = (d.建筑 || []).length;
    const cats = (d.萌猫配置 || []).length;
    const quests = (d.委托配置 || []).length;
    metricEl.textContent = `${buildings} 栋建筑 · ${gamesCount} 门学院挑战 · ${cats} 只萌猫 · ${quests} 项委托`;
  }

  const QUICK_MODE_LABELS = {
    delivery: '扬大急送',
    rescue: '灾害救援',
    fps: '午夜防守',
    raid: '凌晨搜打撤',
  };
  let hoverDwellTimer = null;
  let lastGridPointer = null;
  let lastGridDelta = { dx: 0, dy: 0 };
  let lastCardDownPointerType = 'mouse';

  function clearHoverDwell() {
    if (hoverDwellTimer) {
      window.clearTimeout(hoverDwellTimer);
      hoverDwellTimer = null;
    }
  }

  function setPickerButtonsLoading(loading, id = null, launchMode = null) {
    const enterBtn = document.getElementById('校选进入主钮');
    const actionRow = pickerEl?.querySelector('.校选操作行');
    const quickHintEl = document.getElementById('校选速玩提示');
    const quickBtns = pickerEl ? [...pickerEl.querySelectorAll('[data-quick-mode]')] : [];
    const entry = id ? pickerCampusEntry(id) : null;
    actionRow?.classList.toggle('载入中', Boolean(loading));
    if (loading && quickHintEl) {
      quickHintEl.classList.remove('显现');
      quickHintEl.textContent = '';
    }
    if (enterBtn) {
      enterBtn.disabled = Boolean(loading);
      enterBtn.classList.toggle('载入中', Boolean(loading && !launchMode));
      if (loading && entry) {
        const modeTag = launchMode && QUICK_MODE_LABELS[launchMode] ? ` · ${QUICK_MODE_LABELS[launchMode]}` : '';
        enterBtn.textContent = `正在进入${entry.name}${modeTag}…`;
      } else {
        syncPickerEnterLabel(previewCampusId || id);
      }
    }
    for (const btn of quickBtns) {
      btn.disabled = Boolean(loading);
      btn.classList.toggle('载入中', Boolean(loading && launchMode && btn.dataset.quickMode === launchMode));
    }
  }

  // 左下焦点区主钮文案
  function syncPickerEnterLabel(id) {
    const btnEl = document.getElementById('校选进入主钮');
    const entry = pickerCampusEntry(id);
    if (!btnEl || !entry) return;
    if (pickerLoading) return;
    btnEl.textContent = `进入${entry.name} →`;
  }

  function updateGridPointer(ev) {
    if (!ev || ev.pointerType === 'touch') return;
    if (!Number.isFinite(ev.clientX) || !Number.isFinite(ev.clientY)) return;
    if (lastGridPointer) {
      const dx = ev.clientX - lastGridPointer.x;
      const dy = ev.clientY - lastGridPointer.y;
      if (Math.hypot(dx, dy) >= 2) {
        lastGridDelta = { dx, dy };
        lastGridPointer = { x: ev.clientX, y: ev.clientY };
      }
    } else {
      lastGridPointer = { x: ev.clientX, y: ev.clientY };
    }
  }

  function scheduleCardPreview(id, ev = null) {
    const pointerType = ev?.pointerType || 'mouse';
    if (pickerLoading || !id || id === previewCampusId || pointerType === 'touch') return;
    updateGridPointer(ev);
    clearHoverDwell();
    // 光标向左上/上方离开底部校区条奔向主操作按钮（宽屏斜率约 0.10–0.25）时增加 230ms 停留防抖，
    // 防止斜移掠过邻卡误切校区；左右水平浏览或下移进入卡片立即切换。
    const exitingUpward = lastGridDelta.dy < -1.5 && Math.abs(lastGridDelta.dy) >= Math.abs(lastGridDelta.dx) * 0.08;
    if (exitingUpward) {
      hoverDwellTimer = window.setTimeout(() => {
        hoverDwellTimer = null;
        if (!pickerLoading && pickerVisible) syncPickerPreview(id);
      }, 230);
    } else {
      syncPickerPreview(id);
    }
  }

  function syncPickerPreview(id) {
    if (!id || id === previewCampusId) return;
    previewCampusId = id;
    const meta = CAMPUS_ATLAS_META[id] || {};
    const entry = pickerCampusEntry(id) || {};
    pickerGridEl.querySelectorAll('.校选卡').forEach((el) => {
      el.classList.toggle('当前聚焦', el.dataset.campus === id);
    });
    const subEl = document.getElementById('校选焦点副题');
    const nameEl = document.getElementById('校选焦点名');
    const noteEl = document.getElementById('校选焦点注记');
    if (subEl) subEl.textContent = entry.subtitle || '';
    if (nameEl) nameEl.textContent = entry.name || '';
    if (noteEl) noteEl.textContent = meta.note || entry.themeTag || '';
    const quickHintEl = document.getElementById('校选速玩提示');
    if (quickHintEl) quickHintEl.classList.remove('显现');
    crossfadePickerHero(id);
    paintPickerMetrics(id);
    syncPickerEnterLabel(id);
  }

  function renderPickerCards() {
    pickerVisible = true;
    const list = (indexData.campuses || []).filter((c) => c.status === 'ready');
    const lastId = readLastCampusId();
    const warmId = lastId || indexData.defaultCampus || (list[0] && list[0].id);
    const cardState = loadCampusCard();
    const rank = getCampusRankInfo(cardState.lifetimePoints);
    const cardBadgeEl = document.getElementById('校选校园卡标');
    if (cardBadgeEl) cardBadgeEl.textContent = `校园卡 Lv.${rank.level} ${rank.title} · ${cardState.points} 积分`;
    if (!pickerRendered) {
      pickerRendered = true;
      pickerGridEl.innerHTML = list.map((c) => {
        const meta = CAMPUS_ATLAS_META[c.id] || {};
        return `
          <button class="校选卡" type="button" data-campus="${c.id}">
            <div class="校选卡顶行">
              <span class="校选序号">${meta.num || ''}</span>
              <h2 class="校选名">${c.name}</h2>
              ${c.id === lastId ? '<span class="校选上次标" title="上次到访">上次</span>' : ''}
            </div>
            <div class="校选副题">${c.themeTag || c.subtitle || ''}</div>
            <div class="校选触控提示" aria-hidden="true">再点进入 →</div>
            <div class="校选卡状态"></div>
            <div class="校选卡进度"></div>
          </button>`;
      }).join('');
      pickerCards.clear();
      pickerGridEl.querySelectorAll('.校选卡').forEach((el) => {
        pickerCards.set(el.dataset.campus, el);
        el.addEventListener('pointerenter', (e) => {
          scheduleCardPreview(el.dataset.campus, e);
        });
        el.addEventListener('focusin', () => {
          if (!pickerLoading) syncPickerPreview(el.dataset.campus);
        });
      });
      pickerGridEl.addEventListener('pointermove', (e) => {
        updateGridPointer(e);
      }, { passive: true });
      pickerGridEl.addEventListener('pointerleave', () => {
        clearHoverDwell();
        lastGridPointer = null;
        lastGridDelta = { dx: 0, dy: 0 };
      });
      pickerGridEl.addEventListener('pointerdown', (e) => {
        lastCardDownPointerType = e.pointerType || 'mouse';
      }, { passive: true });
      pickerGridEl.addEventListener('click', (e) => {
        const card = e.target.closest('.校选卡');
        if (!card || pickerLoading) return;
        const isTouchTap = lastCardDownPointerType === 'touch'
          || Boolean(window.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches);
        if (isTouchTap && card.dataset.campus !== previewCampusId) {
          clearHoverDwell();
          syncPickerPreview(card.dataset.campus);
          return;
        }
        pickCampus(card.dataset.campus);
      });
      // 左下焦点区主钮与四大速玩直达钮（含一句话悬停说明）
      const enterBtn = document.getElementById('校选进入主钮');
      const quickHintEl = document.getElementById('校选速玩提示');
      if (enterBtn) {
        enterBtn.addEventListener('click', () => pickCampus(previewCampusId || warmId));
      }
      pickerEl.querySelectorAll('[data-quick-mode]').forEach((btn) => {
        const showQuickDesc = () => {
          if (!quickHintEl || pickerLoading) return;
          quickHintEl.textContent = btn.dataset.quickDesc || btn.title || '';
          quickHintEl.classList.add('显现');
        };
        const hideQuickDesc = () => {
          if (!quickHintEl) return;
          quickHintEl.classList.remove('显现');
        };
        btn.addEventListener('pointerenter', showQuickDesc);
        btn.addEventListener('focus', showQuickDesc);
        btn.addEventListener('pointerleave', hideQuickDesc);
        btn.addEventListener('blur', hideQuickDesc);
        btn.addEventListener('click', () => {
          pickCampus(previewCampusId || warmId, { launchMode: btn.dataset.quickMode });
        });
      });
      // 键盘左右切校区、回车直入、已载入场景时按 Esc 返回当前校区
      const campusIds = list.map((c) => c.id);
      window.addEventListener('keydown', (e) => {
        if (!pickerVisible || pickerLoading || !campusIds.length) return;
        if (e.key === 'Escape' && activeCampusId && activeCampus) {
          e.preventDefault();
          enterCampusFromPicker(activeCampusId);
          return;
        }
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const curIdx = Math.max(0, campusIds.indexOf(previewCampusId || warmId));
          const nextIdx = (curIdx + (e.key === 'ArrowRight' ? 1 : -1) + campusIds.length) % campusIds.length;
          syncPickerPreview(campusIds[nextIdx]);
        } else if (e.key === 'Enter' && document.activeElement === document.body) {
          pickCampus(previewCampusId || warmId);
        }
      });
      // 空闲时低优先级预热其余 5 张 WebP 实景图层，确保左右连续悬停零闪烁
      window.setTimeout(() => {
        const stage = document.getElementById('校选舞台');
        if (!stage) return;
        stage.querySelectorAll('.校选背景图[data-hero-id]').forEach((img) => ensurePickerHeroSrc(img));
      }, 350);
    }
    syncPickerPreview(activeCampusId || warmId);
  }

  function resetPickerCardStates() {
    clearHoverDwell();
    setPickerButtonsLoading(false);
    const quickHintEl = document.getElementById('校选速玩提示');
    quickHintEl?.classList.remove('显现');
    pickerGridEl?.querySelectorAll('.校选卡').forEach((el) => {
      el.classList.remove('淡化', '选中', '载入中');
      const stateEl = el.querySelector('.校选卡状态');
      const barEl = el.querySelector('.校选卡进度');
      if (stateEl) stateEl.textContent = '';
      if (barEl) barEl.style.width = '0%';
    });
  }

  function reopenCampusPicker() {
    if (!pickerEl || !pickerGridEl || pickerLoading || switchingCampus) return;
    document.documentElement.classList.remove('直链模式');
    if (activeControls?.orbit) activeControls.orbit.autoRotate = false;
    resetPickerCardStates();
    previewCampusId = null;
    renderPickerCards();
    pickerVisible = true;
    document.body.classList.add('首页模式');
    pickerEl.hidden = false;
    requestAnimationFrame(() => pickerEl.classList.remove('已隐藏'));
  }

  async function pickCampus(id, opts = {}) {
    if (pickerLoading || !pickerVisible) return;
    const card = pickerCards.get(id);
    if (!card) return;
    // 已加载同一校区：保留常驻 3D 场景直接瞬时切回，避免重复重建与卡顿
    if (id === activeCampusId && activeCampus && activeUi) {
      resetPickerCardStates();
      enterCampusFromPicker(id);
      const lm = opts.launchMode || null;
      if (lm === 'fps') activeUi.startFps?.({ returnMode: 'walk', briefing: true });
      else if (lm === 'raid') activeUi.openDawnPrepModal?.();
      else if (lm === 'delivery') activeUi.startDelivery?.({ briefing: true });
      else if (lm === 'rescue') activeUi.startRescue?.('typhoon', { briefing: true });
      return;
    }
    clearHoverDwell();
    pickerLoading = true;
    pickerLoadingId = id;
    setPickerButtonsLoading(true, id, opts.launchMode || null);
    pickerGridEl.querySelectorAll('.校选卡').forEach((el) => el.classList.toggle('淡化', el !== card));
    card.classList.add('选中', '载入中');
    updatePickerCardStatus(id, '载入数据…');
    let ok = false;
    try {
      await mountCampus(id, opts);
      ok = true;
    } catch (err) {
      console.warn('[picker] 进入校区失败', err);
    }
    if (!ok) {
      pickerLoading = false;
      pickerLoadingId = null;
      resetPickerCardStates();
      const stateEl = card.querySelector('.校选卡状态');
      if (stateEl) stateEl.textContent = '加载失败，请重试';
      return;
    }
    enterCampusFromPicker(id);
  }

  function enterCampusFromPicker(id) {
    pickerLoading = false;
    pickerLoadingId = null;
    pickerVisible = false;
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
    window.setTimeout(() => {
      if (!pickerVisible) {
        pickerEl.hidden = true;
        resetPickerCardStates();
      }
    }, 340);
    updateLiveWeatherOptionLabel();
    sceneApi?.renderFrame?.();
  }

  const initialCampus = new URLSearchParams(window.location.search).get('campus');
  if (!pickerMode) {
    await mountCampus(initialCampus);
  }
  updateLiveWeatherOptionLabel();
  // 实时天气：不占首屏关键路径，首屏就绪后再异步拉取扬州实时
  if (liveWeatherEnabled && !pickerMode) {
    window.setTimeout(() => { refreshLiveWeatherNow(true); }, 800);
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

  let lastFrameMs = performance.now();
  let elapsedSec = 0;
  let hudAccumulator = 0;

  function animate(nowMs = performance.now()) {
    requestAnimationFrame(animate);
    const dtRaw = (nowMs - lastFrameMs) * 0.001;
    lastFrameMs = nowMs;
    if (!sceneApi || switchingCampus || pickerVisible) {
      return;
    }
    const dt = Math.max(0, Math.min(Number.isFinite(dtRaw) ? dtRaw : 0.016, 0.1));
    elapsedSec += dt;
    const elapsed = elapsedSec;
    if (activeControls && activeCampus) {
      activeControls.update(dt);
      activeEBikes?.update?.(dt, elapsed, activeControls, sceneApi.camera);
      activeDelivery?.update?.(dt, elapsed);
      activeRescue?.update?.(dt, elapsed);
      const isFp = activeControls.getMode() !== 'orbit';
      sceneApi.updateShadowFocus(activeControls.getPlayerPos(), isFp, activeControls.orbit?.target);
      sceneApi.updateAtmosphere?.(elapsed, isFp);
      activeCampus.update(elapsed, sceneApi.camera, dt, activeControls.getPlayerPos(), isFp);
      activeUi?.updateActivityBeacons?.(elapsed, sceneApi.camera);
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
