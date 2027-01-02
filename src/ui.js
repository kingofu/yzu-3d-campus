// 中文界面与交互模块：全校区切换、建筑检索导航、探索手账与漫游护照、扬大酸奶补给与末日 FPS HUD。
import * as THREE from 'three';
import {
  CATEGORY_META,
  LIGHTING_PRESETS,
  SEASON_PRESETS,
  SOLAR_PRESET_HOURS,
  WEATHER_PRESETS,
  formatHourClock,
  getSolarHour,
  getSolarPhaseMeta,
  getSystemSeasonKey,
  isValidLightPref,
  normalizeHour,
  resolveLightHour,
  resolveLightPref,
  resolveSeasonPref,
  resolveWeatherPref,
} from './config.js';
import { DAWN_ARMORY_ITEMS, DAWN_CHAPTERS, loadDawnStash, saveDawnStash } from './dawn-data.js';
import { getSharedSfxAudioContext } from './audio.js';
import { getPetDiaryEntries } from './pet_companionship.js';
import {
  COLLEGE_GAMES,
  DEFAULT_POSTCARD_STICKERS,
  findCollegeGameForBuilding,
  getCollegeGamesForCampus,
  getCollegeWorldRewardSpec,
} from './college_games_data.js';
import { exploreScore, getBoard, isRankAvailable, submitIfHigher } from './rank.js';
import { EXTREME_GROUPS, EXTREME_SCENARIOS } from './extreme-demo-data.js';
import { commitBestScore, getBestScore, getTier, settleScore, tierFromScore } from './fps-progress.js';
import { awardCampusPoints, getCampusPerks, loadCampusCard, markDailyChallenge, onCampusCardChange } from './campus-progress.js';
import { createActivityHub } from './activity-hub.js';

const PASSPORT_STORAGE_KEY = 'yzu_roam_passport_v1';
const QUALITY_STORAGE_KEY = 'yzu_quality_v1';
const PLAZA_HINT_SEEN_KEY = 'yzu_plaza_hint_seen_v1';
const BRIEFING_AUTO_MS = 2500;
const SESSION_BRIEFED_MODES = new Set();
const QUALITY_LABELS = { high: '画质 高', medium: '画质 中', low: '画质 低' };
const ALL_YOGURT_FLAVORS = ['扬大原味酸奶', '扬大茉莉花酸奶', '扬大黄桃酸奶', '扬大研发限定酸奶', '扬大爆珠酸奶'];
let pianoMelodyCursor = 0;

const FORTUNE_QUOTES = [
  '【上上签】鼎运亨通：期末高数/线代选择题全蒙对，实验一次过！',
  '【上吉签】荷风护体：抢课秒中理想时段，早八永远不堵电梯！',
  '【祥瑞签】学术之星：图书馆永远给你留好靠窗带插座的位置！',
  '【好运签】干饭之神：下课冲进食堂刚好赶上刚出锅的狮子头和爆珠酸奶！',
  '【满贯签】御猫垂青：走哪条校园林荫道都能偶遇亲人小橘晒肚皮！',
];

const PIANO_MELODIES = [
  {
    name: '《扬州茉莉风》变奏',
    notes: [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25],
  },
  {
    name: '《文汇琴房练习曲》',
    notes: [523.25, 659.25, 783.99, 1046.5, 987.77, 783.99],
  },
  {
    name: '《暮色钟声小夜曲》',
    notes: [440.0, 523.25, 659.25, 587.33, 523.25, 659.25, 880.0],
  },
];

function loadPassport() {
  try {
    const raw = window.localStorage.getItem(PASSPORT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      campuses: parsed.campuses || {},
      eggs: parsed.eggs || [],
      yogurtDrinks: parsed.yogurtDrinks || 0,
      yogurtFlavors: parsed.yogurtFlavors || {},
      fortunes: parsed.fortunes || [],
      dishes: parsed.dishes || [],
      catAffinity: parsed.catAffinity || {},
      animalAffinity: parsed.animalAffinity || {},
      petPhotos: parsed.petPhotos || 0,
      crossMail: parsed.crossMail || false,
      canteenCampuses: parsed.canteenCampuses || [],
      catFood: typeof parsed.catFood === 'number' ? parsed.catFood : 3,
      yogurt: typeof parsed.yogurt === 'number' ? parsed.yogurt : 2,
      collegeGames: parsed.collegeGames || {},
      stickers: Array.isArray(parsed.stickers) ? parsed.stickers : [],
      customStickers: Array.isArray(parsed.customStickers) ? parsed.customStickers : [],
    };
  } catch {
    return {
      campuses: {},
      eggs: [],
      yogurtDrinks: 0,
      yogurtFlavors: {},
      fortunes: [],
      dishes: [],
      catAffinity: {},
      animalAffinity: {},
      petPhotos: 0,
      crossMail: false,
      canteenCampuses: [],
      catFood: 3,
      yogurt: 2,
      collegeGames: {},
      stickers: [],
      customStickers: [],
    };
  }
}

function savePassport(p) {
  try {
    window.localStorage.setItem(PASSPORT_STORAGE_KEY, JSON.stringify(p));
  } catch {
    // 忽略无痕模式写入异常
  }
}

function playPianoEggMelody() {
  const melody = PIANO_MELODIES[pianoMelodyCursor % PIANO_MELODIES.length];
  pianoMelodyCursor += 1;
  const ctx = getSharedSfxAudioContext();
  if (!ctx) return melody.name;
  try {
    const now = ctx.currentTime;
    melody.notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.19);
      gain.gain.setValueAtTime(0.09, now + i * 0.19);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.19 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.19);
      osc.stop(now + i * 0.19 + 0.45);
    });
  } catch {
    // 忽略音频上下文异常
  }
  return melody.name;
}

export function setupUI({
  sceneApi,
  campus,
  controls,
  ebikes = null,
  collegeFx = null,
  delivery = null,
  rescue = null,
  ensureExtremeDemo = null,
  getExtremeDemo = null,
  ensureFps = null,
  ensureRaid = null,
  fps: initialFps = null,
  raid: initialRaid = null,
  soundscape = null,
  data,
  indexData = null,
  campusEntry = null,
  switchCampus = null,
  onReturnHome = null,
  autoOpenDawnPrep = false,
  getNow = () => new Date(),
  initialLightPref = 'auto',
  onLightPrefChange = null,
  initialSeasonPref = 'auto',
  onSeasonPrefChange = null,
  initialWeatherPref = 'clear',
  onWeatherPrefChange = null,
  initialLightKey = null,
  onLightKeyChange = null,
  initialSeasonKey = null,
  onSeasonKeyChange = null,
  signal = null,
}) {
  let fps = initialFps;
  let raid = initialRaid;
  let combatSwitchBusy = false;
  const on = (el, ev, fn, extra = {}) => {
    if (!el) return;
    el.addEventListener(ev, fn, { ...(signal ? { signal } : {}), ...extra });
  };
  const isCombat = (m = controls.getMode()) => m === 'fps' || m === 'raid';
  const getActiveCombat = () => (controls.getMode() === 'raid' ? raid : controls.getMode() === 'fps' ? fps : null);
  const campusId = data.元信息?.校区id || campusEntry?.id || 'shouxi';
  const campusName = data.元信息?.校区名称 || campusEntry?.name || '瘦西湖校区';
  const compassNeedle = document.getElementById('罗盘指针');
  const campusSelect = document.getElementById('校区切换');
  const floatingCampusSelect = document.getElementById('悬浮校区切换');
  const floatingOpenNavBtn = document.getElementById('悬浮展开导览');
  const floatingHomeBtn = document.getElementById('悬浮回首页');
  const drawerHomeBtn = document.getElementById('抽屉回首页');
  const soundBtn = document.getElementById('切换音效');
  const cinemaBtn = document.getElementById('纯粹观景');
  const exitCinemaBtn = document.getElementById('退出观景');
  const cruiseBtn = document.getElementById('巡航模式');
  const helpOpenBtn = document.getElementById('打开操作指南');
  const helpModalEl = document.getElementById('操作指南遮罩');
  const helpCloseBtn = document.getElementById('关闭操作指南');
  const modeBriefingModal = document.getElementById('玩法简报遮罩');
  const modeBriefingBox = document.getElementById('玩法简报盒');
  const modeBriefingBadge = document.getElementById('玩法简报徽标');
  const modeBriefingTitle = document.getElementById('玩法简报标题');
  const modeBriefingList = document.getElementById('玩法简报清单');
  const modeBriefingBar = document.getElementById('玩法简报进度条');
  const modeBriefingStartBtn = document.getElementById('玩法简报开始');
  const modeBriefingCancelBtn = document.getElementById('玩法简报取消');
  const modeBriefingCloseBtn = document.getElementById('玩法简报关闭');
  const moreMenuBtn = document.getElementById('更多菜单钮');
  const moreMenuEl = document.getElementById('更多菜单');
  const extremeBtn = document.getElementById('打开极端演示');
  const extremePanel = document.getElementById('极端演示面板');
  const extremeCloseBtn = document.getElementById('关闭极端演示');
  const extremeContentEl = document.getElementById('极端演示内容');
  const extremeAutoBtn = document.getElementById('极端自动轮播钮');
  const extremeCamBtn = document.getElementById('极端视角钮');
  const extremeAudioBtn = document.getElementById('极端音效钮');
  const extremeExitBtn = document.getElementById('极端退出钮');
  const extremeHudBar = document.getElementById('极端演练状态条');
  const extremeHudBadge = document.getElementById('极端演练徽标');
  const extremeHudTitle = document.getElementById('极端演练标题');
  const extremeHudPhase = document.getElementById('极端演练阶段');
  const extremeHudMetrics = document.getElementById('极端演练指标');
  const extremeHudProg = document.getElementById('极端演练进度条');
  const extremePrevBtn = document.getElementById('演练上一项');
  const extremeNextBtn = document.getElementById('演练下一项');
  const extremeHudAutoBtn = document.getElementById('演练状态轮播');
  const extremeHudAudioBtn = document.getElementById('演练状态音效');
  const extremeHudExitBtn = document.getElementById('演练状态退出');

  // 左侧导航抽屉
  const navDrawer = document.getElementById('导航抽屉');
  const toggleNavBtn = document.getElementById('切换导航');
  const searchInput = document.getElementById('搜索框');
  const catBar = document.getElementById('分类筛选');
  const dirList = document.getElementById('地物列表');
  const dirSubtitleEl = document.getElementById('导览副题');
  const dirCountEl = document.getElementById('导览计数');

  // 详情卡片
  const detailCard = document.getElementById('详情卡片');
  const detailTitle = document.getElementById('详情标题');
  const detailBadge = document.getElementById('详情分类');
  const detailDesc = document.getElementById('详情简介');
  const detailMeta = document.getElementById('详情参数');
  const interactFeedback = document.getElementById('互动反馈');
  const interactActions = document.getElementById('互动动作区');
  const detailWalkBtn = document.getElementById('详情漫步');
  const closeDetailBtn = document.getElementById('关闭详情');
  const hoverTip = document.getElementById('悬停提示');
  const catFoodEl = document.getElementById('猫粮计数');
  const yogurtBtn = document.getElementById('使用酸奶');
  const collegeBuffEl = document.getElementById('学院增益栏');
  const toastEl = document.getElementById('全局提示');
  const questGuideBtn = document.getElementById('委托导引条');
  const nearInteractBtn = document.getElementById('近身互动提示');
  const wantedBarEl = document.getElementById('巡查星级栏');
  const wantedStarsEl = document.getElementById('巡查星级');
  const ebikeHudEl = document.getElementById('电瓶车仪表');
  const ebikeSpeedEl = document.getElementById('电瓶车时速');
  const ebikeBoostFillEl = document.getElementById('电瓶车加速条');
  const ebikeRaceInfoEl = document.getElementById('电瓶车竞速信息');
  const ebikeRadioBtn = document.getElementById('电瓶车电台钮');
  const ebikeRaceBtn = document.getElementById('电瓶车竞速钮');
  const ebikeDismountBtn = document.getElementById('电瓶车下车钮');

  // 底部漫游模式与天时弹层
  const modeOrbitBtn = document.getElementById('鸟瞰模式');
  const modeWalkBtn = document.getElementById('漫步模式');
  const lightGroup = document.getElementById('光照切换');
  const atmosphereToggleBtn = document.getElementById('天时切换钮');
  const atmosphereSummaryEl = document.getElementById('天时摘要');
  const atmospherePopoverEl = document.getElementById('天时弹层');
  const atmosphereCloseBtn = document.getElementById('关闭天时弹层');
  const lightSelect = document.getElementById('光照时段选择');
  const hourSlider = document.getElementById('时刻滑条');
  const hourReadoutEl = document.getElementById('时刻读数');
  const seasonSelect = document.getElementById('季节选择');
  const weatherSelect = document.getElementById('天气选择');

  function dismountActiveBike(silent = false) {
    if (!ebikes?.isRiding?.()) return;
    const exitPose = ebikes.dismount(false);
    controls.setExternalRide?.(false, exitPose);
    if (!silent && ebikeHudEl) ebikeHudEl.hidden = true;
    if (!silent) showToast('已下车，切换为步行漫游', 1600);
  }

  // 末日 FPS HUD
  const fpsHud = document.getElementById('FPS界面');
  const fpsRedCurtain = document.getElementById('受击红幕');
  const fpsFloatLayer = document.getElementById('FPS飘字层');
  const fpsWaveEl = document.getElementById('FPS波次');
  const fpsScoreEl = document.getElementById('FPS战功');
  const fpsScoreCellEl = document.getElementById('FPS战功格');
  const fpsKillsEl = document.getElementById('FPS击杀');
  const fpsHeadshotsEl = document.getElementById('FPS爆头');
  const fpsStreakEl = document.getElementById('FPS连杀');
  const fpsAliveEl = document.getElementById('FPS存活');
  const syncStatusBarLabels = (isRaid) => {
    if (fpsWaveEl?.previousSibling) fpsWaveEl.previousSibling.textContent = isRaid ? '行动 ' : '档位 ';
    if (fpsHeadshotsEl?.previousSibling) fpsHeadshotsEl.previousSibling.textContent = isRaid ? '估值 ' : '爆头 ';
    if (fpsStreakEl?.previousSibling) fpsStreakEl.previousSibling.textContent = isRaid ? '背包 ' : '连杀 ';
    if (fpsScoreCellEl) fpsScoreCellEl.hidden = isRaid;
  };
  const fpsMissionTitleEl = document.getElementById('FPS任务标题');
  const fpsMissionValEl = document.getElementById('FPS任务数值');
  const fpsMissionFillEl = document.getElementById('FPS任务进度填');
  const fpsMissionHintEl = document.getElementById('FPS任务说明');
  const fpsBannerEl = document.getElementById('FPS战报横幅');
  const fpsBossBarEl = document.getElementById('FPS首领栏');
  const fpsBossNameEl = document.getElementById('FPS首领名');
  const fpsBossHpTextEl = document.getElementById('FPS首领血字');
  const fpsBossHpFillEl = document.getElementById('FPS首领血填');
  const fpsRadarCanvas = document.getElementById('FPS雷达');
  const fpsRadarCtx = fpsRadarCanvas ? fpsRadarCanvas.getContext('2d') : null;
  const fpsCrosshairEl = document.getElementById('FPS准星');
  const fpsHitmarker = document.getElementById('命中准星');
  const fpsShieldBoxEl = document.getElementById('FPS护盾盒');
  const fpsShieldTextEl = document.getElementById('FPS护盾文字');
  const fpsShieldFillEl = document.getElementById('FPS护盾条填');
  const fpsHpText = document.getElementById('FPS生命文字');
  const fpsHpFill = document.getElementById('FPS血条填');
  const fpsBuffsEl = document.getElementById('FPS增益栏');
  const fpsWeaponBar = document.getElementById('FPS武器栏');
  const fpsTacticalEl = document.getElementById('FPS投掷数');
  const openBagBtn = document.getElementById('打开战备背包');
  const bagSummaryEl = document.getElementById('凌晨背包摘要');
  const fpsWeaponNameEl = document.getElementById('FPS武器名');
  const fpsAmmoEl = document.getElementById('FPS弹药');
  const fpsReloadHintEl = document.getElementById('FPS换弹提示');
  const fpsHintEl = document.getElementById('FPS操作提示');
  const raidCastBoxEl = document.getElementById('凌晨读条盒');
  const raidCastTitleEl = document.getElementById('凌晨读条标题');
  const raidCastValEl = document.getElementById('凌晨读条数值');
  const raidCastFillEl = document.getElementById('凌晨读条填');
  const raidBagModal = document.getElementById('凌晨背包弹窗');
  const raidWeightInfoEl = document.getElementById('凌晨负重信息');
  const raidBagContentEl = document.getElementById('凌晨背包内容');
  const closeRaidBagBtn = document.getElementById('关闭战备背包');
  const dawnPrepModal = document.getElementById('凌晨整备弹窗');
  const dawnCreditsEl = document.getElementById('凌晨科研学分');
  const dawnChaptersEl = document.getElementById('凌晨章节表');
  const dawnArmoryEl = document.getElementById('凌晨军械库');
  const deployDawnBtn = document.getElementById('部署凌晨行动');
  const cancelDawnBtn = document.getElementById('取消凌晨整备');
  const fpsUpgradeModal = document.getElementById('FPS强化弹窗');
  const fpsUpgradeList = document.getElementById('FPS强化选项');
  const fpsPauseTriggerBtn = document.getElementById('FPS暂停触发钮');
  const fpsPauseModal = document.getElementById('FPS暂停遮罩');
  const fpsPauseSubEl = document.getElementById('FPS暂停副题');
  const fpsResumeBtn = document.getElementById('FPS继续战斗');
  const fpsPauseExitBtn = document.getElementById('FPS暂停退出');
  const fpsGameOverEl = document.getElementById('末日阵亡遮罩');
  const fpsOverStats = document.getElementById('阵亡战绩');
  const fpsRetryBtn = document.getElementById('末日重开');
  const fpsExitBtn = document.getElementById('退出末日');
  const fpsVictoryEl = document.getElementById('末日胜利遮罩');
  const fpsVictoryTitle = document.getElementById('胜利标题');
  const fpsVictoryStats = document.getElementById('胜利战绩');
  const fpsEndlessBtn = document.getElementById('开启无尽');
  const fpsVictoryExitBtn = document.getElementById('胜利退出');

  // 工具按钮与弹窗面板
  const journalBtn = document.getElementById('打开手账');
  const journalPanel = document.getElementById('手账面板');
  const journalTitleEl = document.getElementById('手账标题');
  const closeJournalBtn = document.getElementById('收起手账');
  const journalTabsEl = document.getElementById('手账页签');
  const journalContentEl = document.getElementById('手账内容');
  const labelsBtn = document.getElementById('切换铭牌');
  const mapBtn = document.getElementById('打开底图');
  const mapPanel = document.getElementById('底图弹窗');
  const mapTitleEl = document.getElementById('底图标题');
  const closeMapBtn = document.getElementById('关闭底图');
  const mapPreviewImg = document.getElementById('底图预览图');
  const photoBtn = document.getElementById('拍摄明信片');
  const postcardPanel = document.getElementById('明信片弹窗');
  const postcardTitleEl = document.getElementById('明信片标题');
  const closePostcardBtn = document.getElementById('关闭明信片');
  const postcardPreviewImg = document.getElementById('明信片预览图');
  const postcardStickersEl = document.getElementById('明信片贴纸栏');
  const postcardCaptionEl = document.getElementById('明信片说明');
  const postcardDownloadEl = document.getElementById('下载明信片');
  const qualityBtn = document.getElementById('切换画质');

  // 学院主题轻互动弹窗 DOM
  const collegeGameBackdropEl = document.getElementById('学院小游戏遮罩');
  const collegeGameCloseBtn = document.getElementById('关闭学院游戏');
  const collegeGameBadgeEl = document.getElementById('学院游戏徽标');
  const collegeGameTitleEl = document.getElementById('学院游戏标题');
  const collegeGameSubEl = document.getElementById('学院游戏副题');
  const collegeGameStageEl = document.getElementById('学院游戏舞台');
  const collegeGameResultEl = document.getElementById('学院游戏结算');

  // 触屏控制层
  const touchLayer = document.getElementById('触控操作层');
  const touchStick = document.getElementById('虚拟摇杆');
  const touchKnob = document.getElementById('摇杆旋钮');
  const touchInteractBtn = document.getElementById('触控互动');
  const touchSprintBtn = document.getElementById('触控冲刺');
  const touchFpsBox = document.getElementById('FPS触控动作');
  const touchTacticalBtn = document.getElementById('触控投掷');
  const touchBagBtn = document.getElementById('触控背包');
  const touchSwitchBtn = document.getElementById('触控切枪');
  const touchReloadBtn = document.getElementById('触控换弹');
  const touchFireBtn = document.getElementById('触控开火');

  // 右下罗盘与回全景面板
  const compassPanel = document.getElementById('右下控制区');
  const homeBtn = document.getElementById('回到全景');

  // 预构建飘字 DOM 对象池与雷达建筑轮廓索引
  const floaterPool = [];
  if (fpsFloatLayer) {
    fpsFloatLayer.replaceChildren();
    for (let i = 0; i < 26; i += 1) {
      const span = document.createElement('span');
      span.className = 'FPS飘字';
      span.hidden = true;
      fpsFloatLayer.appendChild(span);
      floaterPool.push(span);
    }
  }
  const radarBuildings = (data.建筑 || []).map((b) => {
    const ring = b.轮廓 || [];
    if (ring.length < 3) return null;
    let sx = 0;
    let sz = 0;
    for (const [x, z] of ring) {
      sx += x;
      sz += z;
    }
    return { cx: sx / ring.length, cz: sz / ring.length, ring };
  }).filter(Boolean);
  const projVec = new THREE.Vector3();
  let renderedUpgradeSig = '';
  let renderedChoicesRef = null;
  let lastRadarDrawMs = 0;

  if (compassPanel) compassPanel.hidden = false;
  if (fpsHud) fpsHud.hidden = true;
  if (fpsUpgradeModal) fpsUpgradeModal.hidden = true;
  if (fpsGameOverEl) fpsGameOverEl.hidden = true;
  if (fpsVictoryEl) fpsVictoryEl.hidden = true;
  if (hoverTip) hoverTip.hidden = true;
  if (labelsBtn) {
    labelsBtn.textContent = '地标铭牌';
    labelsBtn.classList.add('激活');
  }
  // 首屏默认收起左侧导览抽屉，展示极简悬浮品牌胶囊，释放 90%+ 3D 校园沉浸视野
  const compactInit = true;
  if (navDrawer) navDrawer.classList.toggle('已收起', compactInit);
  document.body.classList.toggle('导览已收起', compactInit);
  document.body.classList.remove('纯粹观景模式');
  if (exitCinemaBtn) exitCinemaBtn.hidden = true;
  if (moreMenuEl) moreMenuEl.hidden = true;
  if (moreMenuBtn) {
    moreMenuBtn.classList.remove('激活');
    moreMenuBtn.setAttribute('aria-expanded', 'false');
  }
  if (dirSubtitleEl) dirSubtitleEl.textContent = `${campusName}建筑名录`;

  function populateCampusSelect(sel) {
    if (!sel || !indexData?.campuses) return;
    sel.replaceChildren();
    for (const entry of indexData.campuses) {
      const opt = document.createElement('option');
      opt.value = entry.id;
      opt.textContent = entry.status === 'ready' ? entry.name : `${entry.name}（待建设）`;
      opt.disabled = entry.status !== 'ready';
      if (entry.id === campusId) opt.selected = true;
      sel.appendChild(opt);
    }
    on(sel, 'change', () => {
      if (switchCampus && sel.value && sel.value !== campusId) {
        Promise.resolve(switchCampus(sel.value)).catch(() => {
          sel.value = campusId;
        });
      }
    });
  }
  populateCampusSelect(campusSelect);
  populateCampusSelect(floatingCampusSelect);

  if (journalTitleEl && journalTitleEl.firstChild) {
    journalTitleEl.firstChild.textContent = `${campusName}探索手账 `;
  }
  if (fpsVictoryTitle) {
    fpsVictoryTitle.textContent = data.fps配置?.胜利标题 || `成功撤离${campusName}！`;
  }

  // --- 猫粮 / 扬大酸奶补给、六校区漫游护照、图鉴手账与彩蛋联动 ---
  const passport = loadPassport();
  if (!passport.campuses[campusId]) {
    passport.campuses[campusId] = { visited: [], fed: [], quests: [] };
    savePassport(passport);
  }
  const cPassport = passport.campuses[campusId];
  const unlockedLandmarks = new Set(cPassport.visited || []);
  const unlockedCats = new Set(cPassport.fed || []);
  const triggeredEggs = new Set(passport.eggs || []);

  campus.life?.setPersistedAffinity?.({
    cats: passport.catAffinity?.[campusId] || {},
    animals: passport.animalAffinity?.[campusId] || {},
  });

  function persistLifeAffinity() {
    if (!campus.life?.getAffinitySnapshot) return;
    const snap = campus.life.getAffinitySnapshot();
    passport.catAffinity[campusId] = snap.cats;
    passport.animalAffinity[campusId] = snap.animals;
    savePassport(passport);
  }

  function recordFpsResult(rec) {
    if (!rec) return;
    const before = getBestScore();
    const settledScore = Math.max(0, Math.floor(Number(rec.settledScore) || 0));
    if (settledScore > before) commitBestScore(settledScore);
    const after = getBestScore();
    const promoted = tierFromScore(after) > tierFromScore(before);
    // 本地最高分始终入账（离线也能累积档位/晋级）；仅排行榜提交要求在线且 toy 可用
    const rankReady = isRankAvailable() && (typeof navigator === 'undefined' || navigator.onLine !== false);
    if (rankReady) {
      submitIfHigher(3, after);
      if (promoted) showToast(`晋级：下一局进入第 ${tierFromScore(after)} 档`, 3600);
    } else if (promoted) {
      showToast(`离线状态，本局成绩仅记录本地 · 晋级：下一局进入第 ${tierFromScore(after)} 档`, 3800);
    } else {
      showToast('离线状态，本局成绩仅记录本地，未提交排行榜', 3200);
    }
  }

  let catFoodCount = passport.catFood;
  const yogurtSpec = data.玩法特色?.专属补给品 || {};
  const yogurtName = yogurtSpec.名称 || campusEntry?.yogurt?.name || '扬大酸奶';
  const yogurtSpeed = yogurtSpec.移速倍率 || campusEntry?.yogurt?.speedMult || 1.35;
  const yogurtDuration = yogurtSpec.持续秒数 || campusEntry?.yogurt?.duration || 10;
  let yogurtCount = passport.yogurt;
  let yogurtBuffRemain = 0;
  let activeCollegeBuff = null;

  function syncEffectiveWalkSpeed() {
    const perks = getCampusPerks();
    const yMult = yogurtBuffRemain > 0 ? yogurtSpeed : 1.0;
    const cMult = activeCollegeBuff && activeCollegeBuff.remain > 0 ? (activeCollegeBuff.walkMult || 1.0) : 1.0;
    controls.setWalkSpeedMultiplier?.(+(Math.max(yMult, cMult) * (perks.moveSpeedMult || 1.0)).toFixed(2));
  }

  function renderCollegeBuffPill() {
    if (!collegeBuffEl) return;
    const show = Boolean(activeCollegeBuff && activeCollegeBuff.remain > 0 && !isCombat());
    collegeBuffEl.hidden = !show;
    if (!show) return;
    const sec = Math.ceil(activeCollegeBuff.remain);
    const shieldTxt = activeCollegeBuff.kind === 'shield' && (ebikes?.getState?.()?.fineShields || 0) > 0
      ? ` · 出校免罚盾 ×${ebikes.getState().fineShields}`
      : '';
    collegeBuffEl.innerHTML = `<span class="增益光点" style="background:${activeCollegeBuff.cssColor}"></span><strong>${activeCollegeBuff.label}</strong><span>${activeCollegeBuff.desc}${shieldTxt}</span><em>${sec}s</em>`;
  }
  let toastTimer = null;
  let postcardComposeSeq = 0;
  let postcardDraft = null;
  let collegeGameModal = null;
  let rankRenderSeq = 0;
  signal?.addEventListener('abort', () => {
    if (toastTimer) clearTimeout(toastTimer);
    postcardComposeSeq += 1;
    rankRenderSeq += 1;
    collegeGameModal?.close();
    document.body.classList.remove('战斗模式', '纯粹观景模式');
    if (raidBagModal) raidBagModal.hidden = true;
    if (raidCastBoxEl) raidCastBoxEl.hidden = true;
    if (dawnPrepModal) dawnPrepModal.hidden = true;
    cinemaBtn?.classList.remove('激活');
    if (exitCinemaBtn) exitCinemaBtn.hidden = true;
    persistLifeAffinity();
  });
  on(window, 'pagehide', persistLifeAffinity);

  function syncInventory() {
    passport.catFood = catFoodCount;
    passport.yogurt = yogurtCount;
    savePassport(passport);
  }

  function showToast(msg, durationMs = 3400) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, durationMs);
  }

  function updateCatFoodUI() {
    if (catFoodEl) catFoodEl.innerHTML = `猫粮 <strong>${catFoodCount}</strong> 份`;
    if (yogurtBtn) {
      const shortLabel = yogurtName.replace('扬大', '');
      yogurtBtn.innerHTML = yogurtBuffRemain > 0
        ? `${shortLabel}加速 ${yogurtBuffRemain.toFixed(0)}s`
        : `${shortLabel} <strong>${yogurtCount}</strong> 瓶`;
      yogurtBtn.classList.toggle('加速中', yogurtBuffRemain > 0);
    }
  }
  function addCatFood(delta) {
    catFoodCount += delta;
    if (delta >= 2) yogurtCount += 1;
    syncInventory();
    updateCatFoodUI();
  }
  function consumeCatFood(delta) {
    if (catFoodCount < delta) return false;
    catFoodCount -= delta;
    syncInventory();
    updateCatFoodUI();
    return true;
  }
  function consumeSnackOrYogurt() {
    if (catFoodCount > 0) {
      catFoodCount -= 1;
      syncInventory();
      updateCatFoodUI();
      return true;
    }
    if (yogurtCount > 0) {
      yogurtCount -= 1;
      syncInventory();
      updateCatFoodUI();
      return true;
    }
    return false;
  }
  function drinkYogurt() {
    if (yogurtCount <= 0) {
      showToast(`背包里没有「${yogurtName}」啦，多和路人打招呼领补给吧！`);
      return;
    }
    const curM = controls.getMode();
    if (curM === 'raid') {
      if (!raid?.drinkYogurt?.(yogurtName)) return;
    } else if (curM === 'fps') {
      if (!fps?.drinkYogurt?.(yogurtName)) return;
    } else {
      const dur = yogurtDuration + (getCampusPerks().yogurtDurationBonus || 0);
      showToast(`饮用「${yogurtName}」：步行/漫步移速提升至 ${yogurtSpeed}x（持续 ${dur} 秒）！`, 3600);
    }
    yogurtCount -= 1;
    yogurtBuffRemain = yogurtDuration + (getCampusPerks().yogurtDurationBonus || 0);
    passport.yogurtDrinks = (passport.yogurtDrinks || 0) + 1;
    passport.yogurtFlavors[yogurtName] = (passport.yogurtFlavors[yogurtName] || 0) + 1;
    syncInventory();
    syncEffectiveWalkSpeed();
    updateCatFoodUI();
  }
  on(yogurtBtn, 'click', drinkYogurt);
  updateCatFoodUI();

  const journalLandmarks = campus.directory.filter(
    (item) => item.kind === 'ancient_tree' || item.journal
  );
  const campusCollegeGames = getCollegeGamesForCampus(campusId);
  const eggDefs = data.玩法特色?.彩蛋点 || [];
  let activeJournalTab = 'quests';

  function syncPassportProgress() {
    cPassport.visited = [...unlockedLandmarks];
    cPassport.fed = [...unlockedCats];
    cPassport.quests = (campus.life ? campus.life.getQuests() : []).filter((q) => q.status === 'completed').map((q) => q.id);
    passport.eggs = [...triggeredEggs];
    savePassport(passport);
    submitIfHigher(2, exploreScore(passport));
  }

  function getAvailablePostcardStickers() {
    const out = [];
    const seen = new Set();
    for (const st of [...(passport.customStickers || []), ...(passport.stickers || []), ...DEFAULT_POSTCARD_STICKERS]) {
      if (!st?.id || seen.has(st.id)) continue;
      seen.add(st.id);
      out.push(st);
    }
    return out;
  }

  const activePostcardStickers = [];
  const postcardStickerImgCache = new Map();

  function findMetaByName(name) {
    for (const m of campus.pickables) {
      const pm = m.userData?.pickMeta;
      if (pm && (pm.name === name || pm.id === name)) return pm;
    }
    return null;
  }

  // 统一拾取元数据：静态代理读取 pickMeta；动态 InstancedMesh（如湖塘淡水鱼）按命中实例现取
  function resolvePickMeta(hit) {
    const ud = hit?.object?.userData;
    if (!ud) return null;
    if (ud.pickMeta) return ud.pickMeta;
    if (typeof ud.getPickMeta === 'function') return ud.getPickMeta(hit);
    return null;
  }

  function canonicalDishName(rawName) {
    if (rawName === '东方米其林摇篮' || rawName === '金裹银扬州炒饭（烹饪秘方）') return '东方米其林';
    return rawName;
  }

  function checkEggTrigger(name, pos = null) {
    for (const egg of eggDefs) {
      if (triggeredEggs.has(egg.id)) continue;
      if (egg.触发时段 === 'dusk' && currentLightKey !== 'dusk') continue;
      const matchName = egg.绑定地物 && name && (name.includes(egg.绑定地物) || egg.绑定地物.includes(name));
      const matchDist = pos && egg.位置 && Math.hypot(pos.x - egg.位置[0], pos.z - egg.位置[1]) <= 26;
      if (matchName || matchDist) {
        triggeredEggs.add(egg.id);
        if (egg.id?.startsWith('egg_yzj_dish_') || egg.id === 'egg_yzj_michelin') {
          const dSet = new Set((passport.dishes || []).map(canonicalDishName));
          dSet.add(canonicalDishName(egg.徽章 || egg.名称));
          passport.dishes = [...dSet];
        }
        syncPassportProgress();
        const melodyName = egg.类型 === 'sound' ? playPianoEggMelody() : null;
        const line = Array.isArray(egg.文案) ? egg.文案[0] : (egg.文案 || egg.名称);
        showToast(`彩蛋解锁「${egg.徽章 || egg.名称}」${melodyName ? `（${melodyName}）` : ''}：${line}`, 5200);
      }
    }
    // 跨校区联动：江阳路北 -> 江阳路南信使自动结算
    if (campusId === 'jiangyangnan' && passport.crossMail === 'sent' && name && name.includes('水利')) {
      passport.crossMail = 'done';
      savePassport(passport);
      addCatFood(4);
      showToast('跨校区联动「南北守望者」达成！江阳北校友托付书已送达水利南院 (+4 补给)', 5200);
    }
  }

  function unlockJournalTarget(meta) {
    if (!meta) return;
    if (meta.name && /食堂|餐厅|润园|津园/.test(meta.name) && !/锅炉/.test(meta.name)) {
      const set = new Set(passport.canteenCampuses || []);
      if (!set.has(campusId)) {
        set.add(campusId);
        passport.canteenCampuses = [...set];
        savePassport(passport);
      }
    }
    if (meta.kind === 'cat' || meta.kind === 'animal') {
      if (!unlockedCats.has(meta.id)) {
        unlockedCats.add(meta.id);
        syncPassportProgress();
        showToast(`解锁校园萌宠图鉴：${meta.name}`);
      }
      return;
    }
    if (meta.kind === 'ancient_tree' || meta.journal) {
      if (!unlockedLandmarks.has(meta.id)) {
        unlockedLandmarks.add(meta.id);
        syncPassportProgress();
        showToast(`收录校园风物：${meta.name}`);
      }
    }
  }

  function triggerQuestEvent(evt) {
    if (!campus.life) return false;
    const completed = campus.life.recordQuestProgress(evt, addCatFood);
    if (completed.length > 0) {
      for (const q of completed) {
        if (q.type === 'cross_campus_send') {
          passport.crossMail = 'sent';
        }
      }
      syncPassportProgress();
      const award = awardCampusPoints(45 * completed.length, '校园微委托达成');
      const names = completed.map((q) => `「${q.title}」(+${q.rewardFood}猫粮)`).join('、');
      showToast(`委托达成：${names} · 校园积分 +${award.gained}`, 4200);
      return true;
    }
    return false;
  }

  async function renderRankBoards(container) {
    const seq = ++rankRenderSeq;
    for (const board of [3, 2]) {
      const result = await getBoard(board);
      if (seq !== rankRenderSeq || signal?.aborted || activeJournalTab !== 'rank' || journalPanel?.hidden) return;
      const header = document.createElement('div');
      header.className = '手账分组头';
      header.textContent = board === 3 ? '末日生存榜' : '探索完成榜';
      container.appendChild(header);
      if (!result) {
        const empty = document.createElement('div');
        empty.className = '手账条目';
        empty.textContent = '榜单暂不可用';
        container.appendChild(empty);
        continue;
      }
      for (const item of result.list || []) {
        const row = document.createElement('div');
        row.className = '手账条目 榜单行';
        const rankEl = document.createElement('span');
        rankEl.className = '榜单名次';
        rankEl.textContent = String(item.rank ?? '');
        const nickEl = document.createElement('span');
        nickEl.className = '榜单昵称';
        nickEl.textContent = String(item.nickname ?? '');
        const scoreEl = document.createElement('span');
        scoreEl.className = '榜单分数';
        scoreEl.textContent = String(item.score ?? '');
        row.append(rankEl, nickEl, scoreEl);
        container.appendChild(row);
      }
      const mine = document.createElement('div');
      mine.className = '手账条目 榜单我的名次';
      mine.textContent = result.mine?.ranked
        ? `我的名次：第 ${result.mine.rank} 名 · ${result.mine.score} 分`
        : '我未上榜';
      container.appendChild(mine);
    }
  }

  function renderJournal() {
    const quests = campus.life ? campus.life.getQuests() : [];
    if (!journalContentEl || journalPanel?.hidden) return;

    journalContentEl.replaceChildren();
    if (activeJournalTab === 'quests') {
      if (quests.length === 0) {
        const empty = document.createElement('div');
        empty.className = '手账条目';
        empty.innerHTML = '<div class="手账条目描述">当前校区暂无委托。</div>';
        journalContentEl.appendChild(empty);
      }
      for (const q of quests) {
        const card = document.createElement('div');
        card.className = `手账条目${q.status === 'completed' ? ' 已解锁' : ''}`;
        const statusCls = q.status === 'completed' ? '完成' : q.status === 'active' ? '进行' : '';
        const statusText = q.status === 'completed' ? '已完成' : q.status === 'active' ? '进行中' : '可接取';
        const prog = q.type === 'feed_cats' && q.status === 'active' ? `（${q.progressCount}/${q.totalCount}）` : '';
        card.innerHTML = `
          <div class="手账条目标题行">
            <strong>${q.title}</strong>
            <span class="手账状态标签 ${statusCls}">${statusText}${prog}</span>
          </div>
          <div class="手账条目描述">${q.npcName} ｜ 奖励 猫粮+${q.rewardFood}<br>${q.desc}</div>
        `;
        const locBtn = document.createElement('button');
        locBtn.type = 'button';
        locBtn.className = '手账定位钮';
        locBtn.textContent = q.status === 'active' ? `前往 ${q.targetAnchor}` : `前往 ${q.npcName.split(' ')[0]}`;
        locBtn.addEventListener('click', () => {
          const target = q.status === 'active' ? findMetaByName(q.targetAnchor) : findMetaByName(q.npcId);
          if (!target) return;
          const toastMsg = controls.getMode() === 'walk'
            ? (target.kind === 'pedestrian'
              ? `已漫步传送至 ${target.name} 身旁，按 E 对话`
              : `已漫步传送至 ${target.name} 附近`)
            : '';
          navigateToMeta(target, { walkToast: toastMsg });
        });
        card.appendChild(locBtn);
        journalContentEl.appendChild(card);
      }
    } else if (activeJournalTab === 'rank') {
      if (!isRankAvailable()) {
        const tip = document.createElement('div');
        tip.className = '手账条目';
        tip.textContent = '当前环境不支持排行榜';
        journalContentEl.appendChild(tip);
      } else {
        renderRankBoards(journalContentEl);
      }
    }
  }

  // --- 选中地物与详情卡 ---
  let selectedMeta = null;

  function renderMetaSpecs(meta) {
    const specs = [];
    if (meta.kind === 'cat') {
      const hearts = '♥'.repeat(meta.affinityLevel || 0) + '♡'.repeat(5 - (meta.affinityLevel || 0));
      const scoreStr = typeof meta.affinityScore === 'number' ? meta.affinityScore.toFixed(1) : String(meta.affinityLevel || 0);
      specs.push(`<span>性格：${meta.personalityLabel || '自在派'} · ${meta.coatName}</span>`);
      specs.push(`<span>出没：${meta.spotName}</span>`);
      specs.push(`<span>亲密：${hearts}（Lv.${meta.affinityLevel || 0} · ${scoreStr}/5.0 ${meta.affinityLabel || '初识'}）</span>`);
      specs.push(`<span>陪伴：${meta.moodText}${meta.followPaused ? '（暂停随行）' : ''} · 喂${meta.affinity} / 摸${meta.petCount || 0} / 拍${meta.poseCount || 0}</span>`);
    } else if (meta.kind === 'animal') {
      specs.push(`<span>性格：${meta.personalityLabel || '霸总派'} · 常驻 ${meta.spotName}</span>`);
      specs.push(`<span>羁绊：Lv.${meta.affinityLevel || 0} · ${meta.affinityLabel || '巡游中'}</span>`);
      specs.push(`<span>陪伴：${meta.moodText || '巡游中'} · 喂${meta.affinity || 0} / 摸${meta.petCount || 0} / 拍${meta.poseCount || 0}</span>`);
    } else if (meta.kind === 'pedestrian') {
      specs.push(`<span>身份：${meta.roleSpec?.role || meta.name}</span>`);
      if (meta.isQuestNpc && campus.life) {
        const q = campus.life.getQuests().find((item) => item.id === meta.questId);
        if (q) {
          const st = q.status === 'completed' ? '已完成' : q.status === 'active' ? `进行中（${q.targetHint}）` : `可接取（奖励 +${q.rewardFood} 份猫粮）`;
          specs.push(`<span>委托：${q.title} · ${st}</span>`);
        }
      } else {
        specs.push('<span>互动：每次可获赠 1–2 份猫粮</span>');
      }
    } else {
      if (meta.levels) specs.push(`<span>约 ${meta.levels} 层</span>`);
      if (meta.height) specs.push(`<span>约 ${meta.height} 米</span>`);
    }
    detailMeta.innerHTML = specs.join('');
    detailMeta.hidden = specs.length === 0;
  }

  function appendPetDiaryBox(container, meta) {
    const entries = getPetDiaryEntries(meta);
    const unlockedCount = entries.filter((e) => e.unlocked).length;
    const box = document.createElement('div');
    box.className = '校宠手记盒';
    box.innerHTML = `<div class="校宠手记头"><span>校宠心情手记</span><strong>${unlockedCount}/${entries.length}</strong></div>`
      + entries.map((e) => (
        e.unlocked
          ? `<div class="宠物手记条 已解锁"><strong>[${e.title}]</strong> ${e.text}</div>`
          : `<div class="宠物手记条"><strong>[${e.title}]</strong> ${e.hint}</div>`
      )).join('');
    container.appendChild(box);
  }

  function renderDetailInteractActions(meta) {
    interactActions.replaceChildren();
    if (meta.kind === 'cat' && campus.life) {
      const feedBtn = document.createElement('button');
      feedBtn.type = 'button';
      feedBtn.className = '互动主钮';
      feedBtn.textContent = '投喂猫粮（1份）';
      feedBtn.addEventListener('click', () => {
        const res = campus.life.feedCat(meta.id, consumeCatFood);
        interactFeedback.textContent = res.message;
        interactFeedback.hidden = false;
        if (res.ok) {
          unlockJournalTarget(meta);
          awardCampusPoints(12, '投喂校园小猫');
          triggerQuestEvent({ type: 'feed_cat', catId: meta.id });
          persistLifeAffinity();
          renderJournal();
        }
        renderMetaSpecs(meta);
        renderDetailInteractActions(meta);
      });

      const petBtn = document.createElement('button');
      petBtn.type = 'button';
      petBtn.textContent = '轻抚摸头';
      petBtn.addEventListener('click', () => {
        const res = campus.life.petCat(meta.id);
        interactFeedback.textContent = res.message;
        interactFeedback.hidden = false;
        if (res.ok) {
          unlockJournalTarget(meta);
          persistLifeAffinity();
          renderJournal();
        }
        renderMetaSpecs(meta);
        renderDetailInteractActions(meta);
      });

      const poseBtn = document.createElement('button');
      poseBtn.type = 'button';
      poseBtn.textContent = '摆拍营业';
      poseBtn.addEventListener('click', () => {
        const lookPos = controls.getPlayerPos() || sceneApi.camera.position;
        const res = campus.life.posePet('cat', meta.id, lookPos);
        interactFeedback.textContent = res.message;
        interactFeedback.hidden = false;
        if (res.ok) {
          unlockJournalTarget(meta);
          persistLifeAffinity();
          renderJournal();
        }
        renderMetaSpecs(meta);
        renderDetailInteractActions(meta);
      });

      const beckonBtn = document.createElement('button');
      beckonBtn.type = 'button';
      beckonBtn.textContent = controls.getMode() === 'walk' ? '呼唤过来' : '招手互动';
      beckonBtn.addEventListener('click', () => {
        const res = campus.life.beckonPet('cat', meta.id, controls.getPlayerPos(), sceneApi.camera.position);
        interactFeedback.textContent = res.message;
        interactFeedback.hidden = false;
        if (res.ok) {
          persistLifeAffinity();
          renderJournal();
        }
        renderMetaSpecs(meta);
        renderDetailInteractActions(meta);
      });

      interactActions.append(feedBtn, petBtn, poseBtn, beckonBtn);
      if ((meta.affinityLevel || 0) >= 3) {
        const followBtn = document.createElement('button');
        followBtn.type = 'button';
        followBtn.textContent = meta.followPaused ? '恢复随行' : '暂停随行';
        followBtn.addEventListener('click', () => {
          const res = campus.life.toggleCatFollow(meta.id);
          interactFeedback.textContent = res.message;
          interactFeedback.hidden = false;
          persistLifeAffinity();
          renderMetaSpecs(meta);
          renderDetailInteractActions(meta);
        });
        interactActions.appendChild(followBtn);
      }
      appendPetDiaryBox(interactActions, meta);
      interactActions.hidden = false;
    } else if (meta.kind === 'animal' && campus.life) {
      const feedBtn = document.createElement('button');
      feedBtn.type = 'button';
      feedBtn.className = '互动主钮';
      feedBtn.textContent = '投喂零食/酸奶';
      feedBtn.addEventListener('click', () => {
        const res = campus.life.feedAnimal(meta.id, consumeSnackOrYogurt);
        interactFeedback.textContent = res.message;
        interactFeedback.hidden = false;
        if (res.ok) {
          unlockJournalTarget(meta);
          persistLifeAffinity();
          renderJournal();
        }
        renderMetaSpecs(meta);
        renderDetailInteractActions(meta);
      });

      const petBtn = document.createElement('button');
      petBtn.type = 'button';
      petBtn.textContent = '轻抚摸头';
      petBtn.addEventListener('click', () => {
        const res = campus.life.petAnimal(meta.id);
        interactFeedback.textContent = res.message;
        interactFeedback.hidden = false;
        if (res.ok) {
          unlockJournalTarget(meta);
          persistLifeAffinity();
          renderJournal();
        }
        renderMetaSpecs(meta);
        renderDetailInteractActions(meta);
      });

      const poseBtn = document.createElement('button');
      poseBtn.type = 'button';
      poseBtn.textContent = '摆拍营业';
      poseBtn.addEventListener('click', () => {
        const lookPos = controls.getPlayerPos() || sceneApi.camera.position;
        const res = campus.life.posePet('animal', meta.id, lookPos);
        interactFeedback.textContent = res.message;
        interactFeedback.hidden = false;
        if (res.ok) {
          unlockJournalTarget(meta);
          persistLifeAffinity();
          renderJournal();
        }
        renderMetaSpecs(meta);
        renderDetailInteractActions(meta);
      });

      const beckonBtn = document.createElement('button');
      beckonBtn.type = 'button';
      beckonBtn.textContent = controls.getMode() === 'walk' ? '招手呼唤' : '隔空互动';
      beckonBtn.addEventListener('click', () => {
        const res = campus.life.beckonPet('animal', meta.id, controls.getPlayerPos(), sceneApi.camera.position);
        interactFeedback.textContent = res.message;
        interactFeedback.hidden = false;
        renderMetaSpecs(meta);
        renderDetailInteractActions(meta);
      });

      interactActions.append(feedBtn, petBtn, poseBtn, beckonBtn);
      appendPetDiaryBox(interactActions, meta);
      interactActions.hidden = false;
    } else if (meta.kind === 'signpost' && meta.targetPos) {
      const tpBtn = document.createElement('button');
      tpBtn.type = 'button';
      tpBtn.className = '互动主钮';
      tpBtn.textContent = `快速传送至：${meta.name.replace('路标·', '')}`;
      tpBtn.addEventListener('click', () => {
        dismountActiveBike(true);
        if (isCombat()) applyAppMode('walk');
        controls.teleportTo?.(meta.targetPos[0], meta.targetPos[1]);
        syncModeButtons('walk');
        syncTouchVisibility('walk');
        selectMeta(null);
        showToast(`已通过校园路标传送至「${meta.name.replace('路标·', '')}」附近！`);
      });
      interactActions.appendChild(tpBtn);
      for (const sp of data.玩法特色?.快速路标 || []) {
        if (!sp.位置 || `路标·${sp.名称}` === meta.name) continue;
        const distM = Math.round(Math.hypot(sp.位置[0] - meta.center.x, sp.位置[1] - meta.center.z));
        const otherBtn = document.createElement('button');
        otherBtn.type = 'button';
        otherBtn.textContent = `传送·${sp.名称} (${distM}m)`;
        otherBtn.addEventListener('click', () => {
          dismountActiveBike(true);
          if (isCombat()) applyAppMode('walk');
          controls.teleportTo?.(sp.位置[0], sp.位置[1]);
          syncModeButtons('walk');
          syncTouchVisibility('walk');
          selectMeta(null);
          showToast(`已传送至路标「${sp.名称}」！`);
        });
        interactActions.appendChild(otherBtn);
      }
      interactActions.hidden = false;
    } else if (meta.eggAction === 'cauldron') {
      const prayBtn = document.createElement('button');
      prayBtn.type = 'button';
      prayBtn.className = '互动主钮';
      prayBtn.textContent = '铜鼎祈福抽签';
      prayBtn.addEventListener('click', () => {
        const quote = FORTUNE_QUOTES[Math.floor(Math.random() * FORTUNE_QUOTES.length)];
        const fSet = new Set(passport.fortunes || []);
        const isNewFortune = !fSet.has(quote);
        if (isNewFortune) {
          fSet.add(quote);
          passport.fortunes = [...fSet];
          addCatFood(1);
        }
        triggeredEggs.add('egg_hhc_ding');
        syncPassportProgress();
        renderJournal();
        interactFeedback.textContent = isNewFortune ? `${quote}（首抽收录 +1 猫粮）` : quote;
        interactFeedback.hidden = false;
        showToast(isNewFortune ? `${quote}（签文已收录 +1 猫粮）` : quote, 4600);
      });
      interactActions.appendChild(prayBtn);
      interactActions.hidden = false;
    } else if (meta.kind === 'building') {
      const collegeGame = findCollegeGameForBuilding(campusId, meta.name);
      if (collegeGame) {
        const clears = passport.collegeGames?.[collegeGame.id]?.clears || 0;
        const gameBtn = document.createElement('button');
        gameBtn.type = 'button';
        gameBtn.className = '互动主钮';
        gameBtn.textContent = collegeGame.id === 'whl_music'
          ? `打开琴房交互钢琴${clears > 0 ? '（已通关）' : ''}`
          : `${collegeGame.collegeName} · ${collegeGame.title}${clears > 0 ? ' ✓' : ''}`;
        gameBtn.addEventListener('click', () => {
          openCollegeGame(collegeGame, meta);
        });
        interactActions.appendChild(gameBtn);
      }
      if (meta.name && meta.name.includes('音乐学院')) {
        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.textContent = '一键点播琴房钢琴曲';
        playBtn.addEventListener('click', () => {
          const song = playPianoEggMelody();
          triggeredEggs.add('egg_whl_music');
          syncPassportProgress();
          renderJournal();
          const msg = `音乐学院琴房奏响程序化钢琴旋律：${song}`;
          interactFeedback.textContent = msg;
          interactFeedback.hidden = false;
          showToast(msg, 3600);
        });
        interactActions.appendChild(playBtn);
      }
      interactActions.hidden = interactActions.children.length === 0;
    } else if (meta.kind === 'pedestrian' && meta.roleSpec && campus.life) {
      if (meta.isQuestNpc) {
        const q = campus.life.getQuests().find((item) => item.id === meta.questId);
        if (q && q.status === 'available') {
          const qBtn = document.createElement('button');
          qBtn.type = 'button';
          qBtn.className = '互动主钮';
          qBtn.textContent = `接取委托 +${q.rewardFood}猫粮`;
          qBtn.addEventListener('click', () => {
            const res = campus.life.acceptQuest(q.id);
            interactFeedback.textContent = res.message;
            interactFeedback.hidden = false;
            renderMetaSpecs(meta);
            renderDetailInteractActions(meta);
            renderJournal();
          });
          interactActions.appendChild(qBtn);
        } else if (q && q.status === 'active') {
          const goBtn = document.createElement('button');
          goBtn.type = 'button';
          goBtn.className = '互动主钮';
          goBtn.textContent = `定位目标：${q.targetAnchor}`;
          goBtn.addEventListener('click', () => {
            const target = findMetaByName(q.targetAnchor);
            if (!target) return;
            const toastMsg = controls.getMode() === 'walk'
              ? `已漫步传送至 ${target.name} 附近`
              : '';
            navigateToMeta(target, { walkToast: toastMsg });
          });
          interactActions.appendChild(goBtn);
        }
      }
      meta.roleSpec.actions.forEach((act, idx) => {
        const actBtn = document.createElement('button');
        actBtn.type = 'button';
        actBtn.className = !meta.isQuestNpc && idx === 0 ? '互动主钮' : '';
        actBtn.textContent = act.label;
        actBtn.addEventListener('click', () => {
          const res = campus.life.interactPedestrian(meta.id, idx, addCatFood);
          interactFeedback.textContent = res.message;
          interactFeedback.hidden = false;
        });
        interactActions.appendChild(actBtn);
      });
      interactActions.hidden = false;
    } else if (meta.kind === 'ebike' && ebikes) {
      const rideBtn = document.createElement('button');
      rideBtn.type = 'button';
      rideBtn.className = '互动主钮';
      rideBtn.textContent = '立即骑上这辆车';
      rideBtn.addEventListener('click', () => {
        if (isCombat()) applyAppMode('walk');
        if (controls.getMode() !== 'walk') {
          controls.setMode('walk');
          syncModeButtons('walk');
          syncTouchVisibility('walk');
        }
        const mounted = ebikes.mountBikeById?.(meta.id)
          || ebikes.mountNearest?.(meta.center || controls.getPlayerPos(), controls.getYaw(), true);
        if (mounted) {
          controls.setExternalRide?.(true, { x: mounted.x, z: mounted.z, yaw: mounted.yaw });
          selectMeta(null);
        }
      });
      interactActions.appendChild(rideBtn);
      interactActions.hidden = false;
    } else if (meta.kind === 'facility' && meta.facilityAction) {
      const actBtn = document.createElement('button');
      actBtn.type = 'button';
      actBtn.className = '互动主钮';
      actBtn.textContent = meta.facilityAction.label;
      actBtn.addEventListener('click', () => {
        interactFeedback.textContent = meta.facilityAction.feedback;
        interactFeedback.hidden = false;
        showToast(meta.facilityAction.feedback, 2600);
      });
      interactActions.appendChild(actBtn);
      interactActions.hidden = false;
    } else {
      interactActions.hidden = true;
    }
  }

  function formatConciseDesc(raw, maxLen = 42) {
    const text = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!text) return '';
    if (text.length <= maxLen) return text;
    for (let i = maxLen; i >= 22; i -= 1) {
      const ch = text[i];
      if (ch === '。' || ch === '！') return text.slice(0, i + 1);
    }
    for (let i = maxLen; i >= 22; i -= 1) {
      const ch = text[i];
      if (ch === '；' || ch === '，') return `${text.slice(0, i)}。`;
    }
    return `${text.slice(0, maxLen - 1)}…`;
  }

  function selectMeta(meta, shouldFly = false, keepWalkMode = false) {
    selectedMeta = meta;
    if (!meta) {
      detailCard.hidden = true;
      interactFeedback.hidden = true;
      interactActions.hidden = true;
      campus.setLandmarkHighlight?.(null);
      campus.life?.setFocusedEntity(null);
      controls.setFocusLocked(false);
      return;
    }
    campus.setLandmarkHighlight?.(meta);
    campus.life?.setFocusedEntity((meta.kind === 'cat' || meta.kind === 'pedestrian' || meta.kind === 'animal') ? meta.id : null);
    closeAllPanels();
    detailTitle.textContent = meta.name;
    const catInfo = meta.kind === 'pedestrian'
      ? { color: meta.isQuestNpc ? '#a84232' : '#4d605b', badge: '路人' }
      : (CATEGORY_META[meta.category] || { color: '#1f5e53', badge: meta.category });
    detailBadge.textContent = `${meta.isQuestNpc ? '微委托' : meta.category} · ${campusName}`;
    detailBadge.style.color = catInfo.color;
    detailBadge.style.background = 'transparent';
    detailDesc.textContent = formatConciseDesc(meta.description || `${campusName}地物。`);

    if (meta.kind !== 'cat' && meta.kind !== 'pedestrian') {
      unlockJournalTarget(meta);
      triggerQuestEvent({ type: 'visit', name: meta.name, kind: meta.kind });
      // 街景设施/游鱼仅为装饰与简介交互，不参与彩蛋触发，避免点击长椅/垃圾桶误解锁附近彩蛋
      if (meta.kind !== 'facility') checkEggTrigger(meta.name, meta.center);
      renderJournal();
    }

    renderMetaSpecs(meta);
    interactFeedback.hidden = true;
    interactFeedback.textContent = '';
    renderDetailInteractActions(meta);
    if (detailWalkBtn) {
      if (controls.getMode() === 'walk' && meta.center) {
        const pPos = controls.getPlayerPos();
        const dist = pPos ? Math.hypot(pPos.x - meta.center.x, pPos.z - meta.center.z) : Infinity;
        const nearLim = meta.kind === 'building' ? Math.max(24, (meta.span || 28) * 0.72) : 8.5;
        detailWalkBtn.textContent = dist <= nearLim ? '调整近景视角' : '漫步传送至此';
      } else {
        detailWalkBtn.textContent = '人视漫步至此';
      }
    }
    detailCard.hidden = false;
    syncDirActiveItem(meta.id);

    if (shouldFly) {
      controls.focusOnMeta(meta, keepWalkMode);
    }
  }

  function syncDirActiveItem(activeId) {
    if (!dirList) return;
    for (const btn of dirList.querySelectorAll('.地物项')) {
      btn.classList.toggle('已选', btn.dataset.itemId === activeId);
    }
  }

  function focusMetaInOrbit(meta) {
    if (!meta) return;
    if (isCombat()) applyAppMode('orbit');
    else {
      syncModeButtons('orbit');
      syncTouchVisibility('orbit');
    }
    selectMeta(meta, true, false);
  }

  function navigateToMeta(meta, { walkToast = '' } = {}) {
    if (!meta) return;
    if (controls.getMode() === 'walk') {
      dismountActiveBike(true);
      controls.walkNear(meta);
      syncModeButtons('walk');
      syncTouchVisibility('walk');
      selectMeta(meta, false, true);
      if (walkToast) showToast(walkToast, 2800);
      return;
    }
    focusMetaInOrbit(meta);
  }

  on(closeDetailBtn, 'click', () => {
    selectMeta(null);
    syncDirActiveItem(null);
  });
  on(detailWalkBtn, 'click', () => {
    if (!selectedMeta) return;
    dismountActiveBike(true);
    if (isCombat()) applyAppMode('walk');
    controls.walkNear(selectedMeta);
    syncModeButtons('walk');
    syncTouchVisibility('walk');
    if (selectedMeta.kind === 'cat' || selectedMeta.kind === 'animal') {
      renderDetailInteractActions(selectedMeta);
    }
  });

  // --- 左侧导航列表渲染与筛选 ---
  catBar.replaceChildren();
  // 名录不收录古树（3D 古树与手账风物收录照常保留）
  const DIRECTORY_HIDDEN_CATEGORIES = new Set(['名木古树']);
  const directoryItems = campus.directory.filter(
    (item) => item.kind !== 'ancient_tree' && !DIRECTORY_HIDDEN_CATEGORIES.has(item.category)
  );
  // 预匹配具备学院互动的建筑，供「学院」筛选与行内互动标签使用
  const directoryGameMap = new Map();
  for (const item of directoryItems) {
    if (item.kind !== 'building') continue;
    const g = findCollegeGameForBuilding(campusId, item.name);
    if (g) directoryGameMap.set(item.id, g);
  }
  // 只显示本校区计数 > 0 的分类标签（空分类自动隐藏），「全部」始终保留
  const directoryCategoryCounts = new Map();
  for (const item of directoryItems) {
    directoryCategoryCounts.set(item.category, (directoryCategoryCounts.get(item.category) || 0) + 1);
  }
  const categories = [
    '全部',
    ...(directoryGameMap.size > 0 ? ['学院互动'] : []),
    ...Object.keys(CATEGORY_META).filter(
      (cat) => !DIRECTORY_HIDDEN_CATEGORIES.has(cat) && (directoryCategoryCounts.get(cat) || 0) > 0
    ),
  ];
  let activeCategory = '全部';

  for (const cat of categories) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `分类标签${cat === activeCategory ? ' 激活' : ''}`;
    btn.textContent = cat === '全部' ? '全部' : cat === '学院互动' ? '学院' : CATEGORY_META[cat].badge;
    btn.title = cat;
    btn.addEventListener('click', () => {
      activeCategory = cat;
      for (const el of catBar.children) el.classList.remove('激活');
      btn.classList.add('激活');
      renderDirectory();
    });
    catBar.appendChild(btn);
  }

  function navigateToDirectoryMeta(item) {
    navigateToMeta(item);
  }

  function renderDirectory() {
    const kw = (searchInput.value || '').trim().toLowerCase();
    const filtered = directoryItems.filter((item) => {
      if (activeCategory === '学院互动') {
        if (!directoryGameMap.has(item.id)) return false;
      } else if (activeCategory !== '全部' && item.category !== activeCategory) {
        return false;
      }
      if (kw && !item.name.toLowerCase().includes(kw) && !(item.description || '').toLowerCase().includes(kw)) {
        return false;
      }
      return true;
    });
    if (dirCountEl) dirCountEl.textContent = `${filtered.length} / ${directoryItems.length}`;
    dirList.replaceChildren();
    for (const item of filtered) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `地物项${selectedMeta?.id === item.id ? ' 已选' : ''}`;
      btn.dataset.itemId = item.id;
      const catInfo = CATEGORY_META[item.category] || { color: '#4c8f83', badge: '' };
      const game = directoryGameMap.get(item.id);
      const gameTag = game ? `<em class="地物互动标" title="${game.collegeName} · ${game.title}">互动</em>` : '';
      btn.innerHTML = `<i style="background:${catInfo.color}"></i><span>${item.name}</span>${gameTag}<small>${catInfo.badge}</small>`;
      btn.addEventListener('click', () => navigateToDirectoryMeta(item));
      li.appendChild(btn);
      dirList.appendChild(li);
    }
  }

  on(searchInput, 'input', renderDirectory);
  renderDirectory();

  function setNavCollapsed(collapsed) {
    if (navDrawer) navDrawer.classList.toggle('已收起', collapsed);
    document.body.classList.toggle('导览已收起', collapsed);
  }

  on(toggleNavBtn, 'click', () => {
    setNavCollapsed(!navDrawer.classList.contains('已收起'));
  });
  on(floatingOpenNavBtn, 'click', () => setNavCollapsed(false));
  const triggerReturnHome = () => {
    if (!onReturnHome || isCombat()) return;
    closeAllPanels();
    selectMeta(null);
    setCinemaMode(false);
    onReturnHome();
  };
  on(floatingHomeBtn, 'click', triggerReturnHome);
  on(drawerHomeBtn, 'click', triggerReturnHome);

  // --- 鸟瞰 / 漫步 / 午夜(FPS) / 凌晨(搜打撤) 模式与 24 小时连续光照/四季/天气切换 ---
  const rawLightPref = initialLightPref ?? initialLightKey ?? 'auto';
  let currentLightPref = isValidLightPref(rawLightPref) ? rawLightPref : 'auto';
  let currentSolarHour = resolveLightHour(currentLightPref, getNow());
  let currentLightKey = resolveLightPref(currentLightPref, getNow());
  const rawSeasonPref = initialSeasonPref ?? initialSeasonKey ?? 'auto';
  let currentSeasonPref = (rawSeasonPref && SEASON_PRESETS[rawSeasonPref]) ? rawSeasonPref : 'auto';
  let currentSeasonKey = resolveSeasonPref(currentSeasonPref, getNow());
  let currentWeatherPref = initialWeatherPref === 'live' ? 'live' : resolveWeatherPref(initialWeatherPref);
  let currentWeatherKey = resolveWeatherPref(initialWeatherPref === 'live' ? 'clear' : initialWeatherPref);
  let modeBeforeFps = 'walk';
  let navCollapsedBeforeFps = false;
  let combatPointerLocked = false;
  let combatPauseMenuOpen = false;

  function updateAutoOptionLabels() {
    const nowD = getNow();
    const autoLightOpt = lightSelect?.querySelector('option[value="auto"]');
    if (autoLightOpt) {
      const sysHour = getSolarHour(nowD);
      const phase = getSolarPhaseMeta(sysHour);
      autoLightOpt.textContent = `自动 · ${formatHourClock(sysHour)} ${phase.shortLabel}`;
    }
    const customLightOpt = lightSelect?.querySelector('option[value="custom"]');
    if (customLightOpt) {
      const isCustom = typeof currentLightPref === 'string' && currentLightPref.startsWith('hour:');
      customLightOpt.hidden = !isCustom;
      if (isCustom) {
        const phase = getSolarPhaseMeta(currentSolarHour);
        customLightOpt.textContent = `自选 · ${formatHourClock(currentSolarHour)} ${phase.shortLabel}`;
      }
    }
    const autoSeasonOpt = seasonSelect?.querySelector('option[value="auto"]');
    if (autoSeasonOpt) {
      const sysSeason = getSystemSeasonKey(nowD);
      autoSeasonOpt.textContent = `自动·${SEASON_PRESETS[sysSeason].label}`;
    }
  }

  let touchModeEnabled = Boolean(
    window.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches && window.innerWidth <= 900
  );
  let touchSprint = false;
  let stickPointerId = null;
  let stickNx = 0;
  let stickNz = 0;
  function resetStick() {
    stickPointerId = null;
    stickNx = 0;
    stickNz = 0;
    if (touchKnob) touchKnob.style.transform = '';
    controls.setTouchMove?.(0, 0, touchSprint);
  }
  function syncTouchVisibility(mode) {
    if (!touchLayer) return;
    const combat = isCombat(mode);
    const locked = document.pointerLockElement === sceneApi.renderer.domElement;
    const show = touchModeEnabled && !locked && (mode === 'walk' || combat);
    touchLayer.hidden = !show;
    if (touchFpsBox) touchFpsBox.hidden = !combat;
    if (touchBagBtn) touchBagBtn.hidden = mode !== 'raid';
    document.body.classList.toggle('触控启用', show);
    if (!show) {
      touchSprint = false;
      touchSprintBtn?.classList.remove('激活');
      resetStick();
    }
  }

  const SEASON_SHORT = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };

  function syncHourSliderUi() {
    if (hourSlider) {
      const snapped = Math.round(normalizeHour(currentSolarHour) * 4) / 4;
      hourSlider.value = String(snapped >= 24 ? 23.75 : snapped);
    }
    if (hourReadoutEl) {
      hourReadoutEl.textContent = formatHourClock(currentSolarHour);
    }
  }

  function syncAtmosphereChip() {
    if (!atmosphereSummaryEl) return;
    const modeNow = controls.getMode();
    if (modeNow === 'fps') {
      atmosphereSummaryEl.textContent = '午夜 · 防守';
      return;
    }
    if (modeNow === 'raid') {
      atmosphereSummaryEl.textContent = '凌晨 · 撤离';
      return;
    }
    const ext = getExtremeDemo?.()?.getState?.();
    if (ext?.active && ext.scenario) {
      atmosphereSummaryEl.textContent = `演练 · ${ext.scenario.shortName}`;
      return;
    }
    const sLabel = SEASON_SHORT[currentSeasonKey] || '春';
    const tLabel = formatHourClock(currentSolarHour);
    const wKey = resolveWeatherPref(
      currentWeatherPref === 'live'
        ? (sceneApi.getWeather?.() || currentWeatherKey || 'clear')
        : currentWeatherKey
    );
    const wLabel = WEATHER_PRESETS[wKey]?.shortLabel || '晴';
    atmosphereSummaryEl.textContent = `${sLabel} · ${tLabel} · ${wLabel}`;
  }

  function setAtmospherePopoverOpen(open) {
    if (!atmospherePopoverEl) return;
    const next = Boolean(open);
    atmospherePopoverEl.hidden = !next;
    atmosphereToggleBtn?.classList.toggle('激活', next);
    atmosphereToggleBtn?.setAttribute('aria-expanded', next ? 'true' : 'false');
  }

  function syncLightButtons(activeKey = currentLightKey) {
    if (lightSelect && activeKey !== 'apocalypse' && activeKey !== 'dawn') {
      lightSelect.value = (typeof currentLightPref === 'string' && currentLightPref.startsWith('hour:'))
        ? 'custom'
        : currentLightPref;
    }
    syncHourSliderUi();
    syncAtmosphereChip();
  }

  function syncModeButtons(mode) {
    modeOrbitBtn.classList.toggle('激活', mode === 'orbit');
    modeWalkBtn.classList.toggle('激活', mode === 'walk');
    if (homeBtn) homeBtn.hidden = mode !== 'orbit';
    compassPanel?.classList.toggle('仅罗盘', mode !== 'orbit');
    syncLightButtons(mode === 'fps' ? 'apocalypse' : mode === 'raid' ? 'dawn' : currentLightKey);
  }

  function renderDawnPrepModal() {
    if (!dawnPrepModal) return;
    const stash = loadDawnStash();
    if (dawnCreditsEl) dawnCreditsEl.textContent = `科研学分 ${stash.credits}`;
    const curChapter = Number(data.凌晨配置?.章节编号) || 1;
    if (dawnChaptersEl) {
      dawnChaptersEl.replaceChildren();
      for (const ch of DAWN_CHAPTERS) {
        const isCurrent = ch.chapter === curChapter;
        const cleared = stash.completedChapters.includes(ch.chapter);
        const rec = stash.records[ch.chapter];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `凌晨章节卡${isCurrent ? ' 激活' : ''}`;
        const recTxt = rec ? `最高带出 ${rec.bestValue}学分${rec.bestSec ? ` · ${rec.bestSec}s` : ''}` : '尚未涉足';
        btn.innerHTML = `<strong>${ch.name}${isCurrent ? '（当前校区）' : ''}${cleared ? ' · 已通关' : ''}</strong><span>${ch.summary}</span><span>${recTxt}</span>`;
        btn.addEventListener('click', () => {
          if (!isCurrent && switchCampus && ch.recommendedCampus) {
            setDawnPrepOpen(false);
            Promise.resolve(switchCampus(ch.recommendedCampus, { autoDawnPrep: true })).catch(() => {});
          } else {
            setDawnPrepOpen(false);
            applyAppMode('raid');
          }
        });
        dawnChaptersEl.appendChild(btn);
      }
    }
    if (dawnArmoryEl) {
      dawnArmoryEl.replaceChildren();
      for (const eq of DAWN_ARMORY_ITEMS) {
        const owned = stash.purchased.includes(eq.id);
        const equipped = stash.equipped.includes(eq.id);
        const card = document.createElement('div');
        card.className = '军械卡';
        card.innerHTML = `<div class="军械卡信息"><strong>[${eq.badge}] ${eq.name}</strong><span>${eq.desc}</span></div>`;
        const actBtn = document.createElement('button');
        actBtn.type = 'button';
        actBtn.className = `军械卡钮${equipped ? ' 已装' : ''}`;
        actBtn.textContent = owned ? (equipped ? '已装备' : '装备') : `购买 ${eq.cost}`;
        actBtn.addEventListener('click', () => {
          const s = loadDawnStash();
          if (!s.purchased.includes(eq.id)) {
            if (s.credits < eq.cost) {
              showToast(`科研学分不足（需要 ${eq.cost}）！先去摸金撤离赚取学分吧。`, 2600);
              return;
            }
            s.credits -= eq.cost;
            s.purchased.push(eq.id);
            s.equipped.push(eq.id);
          } else if (s.equipped.includes(eq.id)) {
            s.equipped = s.equipped.filter((x) => x !== eq.id);
          } else {
            s.equipped.push(eq.id);
          }
          saveDawnStash(s);
          renderDawnPrepModal();
        });
        card.appendChild(actBtn);
        dawnArmoryEl.appendChild(card);
      }
    }
    if (deployDawnBtn) {
      deployDawnBtn.textContent = `部署进入「${data.凌晨配置?.章节短名 || '凌晨摸金'}」（${campusName}）`;
    }
  }

  function renderRaidBackpack() {
    if (!raidBagContentEl || !raid) return;
    const inv = raid.getInventorySummary();
    if (raidWeightInfoEl) {
      raidWeightInfoEl.textContent = `负重 ${inv.totalWeight}kg · 移速 ${Math.round(inv.speedMult * 100)}% · 总价值 ${inv.bagValue + inv.safeValue} 学分`;
    }
    const renderZone = (title, zoneKey, items, capLabel) => {
      const box = document.createElement('div');
      box.innerHTML = `<div class="背包分区头">${title}（${items.length}${capLabel}）</div>`;
      const grid = document.createElement('div');
      grid.className = '背包物品表';
      if (items.length === 0) {
        const empty = document.createElement('div');
        empty.className = '手账条目描述';
        empty.textContent = '暂无物品';
        box.appendChild(empty);
        return box;
      }
      for (const it of items) {
        const card = document.createElement('div');
        card.className = `背包物品卡 ${it.tier}`;
        card.innerHTML = `<div><strong>${it.name}</strong><div style="opacity:0.72;font-size:10.5px;">${it.value}学分 · ${it.weight}kg</div></div>`;
        const ops = document.createElement('div');
        ops.className = '背包物品操作';
        if (it.tier === 'yogurt' && zoneKey !== 'pendingLoot') {
          const drinkBtn = document.createElement('button');
          drinkBtn.type = 'button';
          drinkBtn.textContent = '饮用';
          drinkBtn.addEventListener('click', () => {
            raid.consumeYogurtFromBag(it.uid);
            renderRaidBackpack();
          });
          ops.appendChild(drinkBtn);
        }
        if (zoneKey === 'backpack' && inv.securePocket.length < inv.maxSafeSlots) {
          const toSafe = document.createElement('button');
          toSafe.type = 'button';
          toSafe.textContent = '入安全格';
          toSafe.addEventListener('click', () => {
            raid.moveItem('backpack', it.uid, 'securePocket');
            renderRaidBackpack();
          });
          ops.appendChild(toSafe);
        } else if (zoneKey === 'securePocket' && inv.backpack.length < inv.maxBagSlots) {
          const toBag = document.createElement('button');
          toBag.type = 'button';
          toBag.textContent = '回背包';
          toBag.addEventListener('click', () => {
            raid.moveItem('securePocket', it.uid, 'backpack');
            renderRaidBackpack();
          });
          ops.appendChild(toBag);
        } else if (zoneKey === 'pendingLoot' && inv.backpack.length < inv.maxBagSlots) {
          const pickBtn = document.createElement('button');
          pickBtn.type = 'button';
          pickBtn.textContent = '装包';
          pickBtn.addEventListener('click', () => {
            raid.moveItem('pendingLoot', it.uid, 'backpack');
            renderRaidBackpack();
          });
          ops.appendChild(pickBtn);
        }
        const dropBtn = document.createElement('button');
        dropBtn.type = 'button';
        dropBtn.textContent = '丢弃';
        dropBtn.addEventListener('click', () => {
          raid.discardItem(zoneKey, it.uid);
          renderRaidBackpack();
        });
        ops.appendChild(dropBtn);
        card.appendChild(ops);
        grid.appendChild(card);
      }
      box.appendChild(grid);
      return box;
    };
    raidBagContentEl.replaceChildren(
      renderZone('裤袋安全格（阵亡仍带出）', 'securePocket', inv.securePocket, `/${inv.maxSafeSlots}`),
      renderZone('战术主背包（需撤离带出）', 'backpack', inv.backpack, `/${inv.maxBagSlots}`),
      ...(inv.pendingLoot.length > 0 ? [renderZone('地上暂存溢出物', 'pendingLoot', inv.pendingLoot, '')] : [])
    );
  }

  function setDawnPrepOpen(open) {
    if (!dawnPrepModal) return;
    const next = Boolean(open);
    if (next) {
      closeAllPanels();
      renderDawnPrepModal();
    }
    dawnPrepModal.hidden = !next;
    if (!isCombat()) controls.setWalkPaused?.(next);
  }

  function canOpenCombatPauseMenu() {
    const combat = getActiveCombat();
    if (!isCombat() || !combat) return false;
    if (combat.state.gameOver || combat.state.victory || combat.state.finished) return false;
    if (combat.state.pendingChoices) return false;
    if (controls.getMode() === 'raid' && raidBagModal && !raidBagModal.hidden) return false;
    return true;
  }

  function setCombatPauseMenuOpen(open) {
    const next = Boolean(open) && canOpenCombatPauseMenu();
    combatPauseMenuOpen = next;
    if (fpsPauseModal) fpsPauseModal.hidden = !next;
    const combat = getActiveCombat();
    if (combat?.setPaused) {
      const modalHoldingPause = Boolean(
        combat.state.pendingChoices
        || combat.state.gameOver
        || combat.state.victory
        || combat.state.finished
        || (controls.getMode() === 'raid' && raidBagModal && !raidBagModal.hidden)
      );
      if (!modalHoldingPause) combat.setPaused(next);
    }
    if (next && fpsPauseSubEl) {
      fpsPauseSubEl.textContent = controls.getMode() === 'raid'
        ? '鼠标已解锁 · 按 B 整备背包，或点击继续/退出'
        : '鼠标已解锁 · 点击继续锁定准星，或返回校园漫步';
    }
  }

  function toggleRaidBagModal(forceState = null) {
    if (!raidBagModal || controls.getMode() !== 'raid' || !raid || raid.state.finished) return;
    const nextOpen = forceState !== null ? forceState : raidBagModal.hidden;
    if (nextOpen && combatPauseMenuOpen) {
      combatPauseMenuOpen = false;
      if (fpsPauseModal) fpsPauseModal.hidden = true;
    }
    raidBagModal.hidden = !nextOpen;
    raid.setPaused(nextOpen);
    if (nextOpen) renderRaidBackpack();
  }

  async function applyAppMode(nextMode, opts = {}) {
    if (combatSwitchBusy) return;
    const prevMode = controls.getMode();
    combatPauseMenuOpen = false;
    if (fpsPauseModal) fpsPauseModal.hidden = true;
    if (nextMode === 'fps' || nextMode === 'raid') {
      if (nextMode === 'fps' && !fps && ensureFps) {
        combatSwitchBusy = true;
        showToast('正在加载午夜防守引擎…', 2000);
        try {
          fps = await ensureFps();
        } finally {
          combatSwitchBusy = false;
        }
        if (!fps) {
          showToast('午夜防守引擎加载失败，请重试', 2400);
          return;
        }
      }
      if (nextMode === 'raid' && !raid && ensureRaid) {
        combatSwitchBusy = true;
        showToast('正在加载凌晨搜打撤引擎…', 2000);
        try {
          raid = await ensureRaid();
        } finally {
          combatSwitchBusy = false;
        }
        if (!raid) {
          showToast('凌晨搜打撤引擎加载失败，请重试', 2400);
          return;
        }
      }
      delivery?.stop?.({ silent: true });
      rescue?.stop?.({ silent: true });
      getExtremeDemo?.()?.stop?.({ silent: true });
      document.body.classList.add('战斗模式');
      if (!isCombat(prevMode)) {
        modeBeforeFps = opts.returnMode || (prevMode === 'orbit' ? 'orbit' : 'walk');
        navCollapsedBeforeFps = navDrawer.classList.contains('已收起');
      }
      syncStatusBarLabels(nextMode === 'raid');
      closeAllPanels();
      setDawnPrepOpen(false);
      selectMeta(null);
      clearHover();
      if (!navDrawer.classList.contains('已收起')) {
        setNavCollapsed(true);
      }
      // 战斗模式下隐藏 3D 悬浮铭牌与巡航，避免铭牌穿透雷达小地图
      campus.setLabelsVisible(false);
      controls.setAutoOrbit?.(false);
      cruiseBtn?.classList.remove('激活');
      document.body.classList.remove('纯粹观景模式');
      cinemaBtn?.classList.remove('激活');
      if (exitCinemaBtn) exitCinemaBtn.hidden = true;
      if (nextMode === 'raid') {
        fps?.setActive(false);
        controls.setMode('raid');
        sceneApi.setTimeOfDay('dawn');
        raid?.setActive(true);
      } else {
        raid?.setActive(false);
        controls.setMode('fps');
        sceneApi.setTimeOfDay('apocalypse');
        campus.life?.setApocalypseMode(true, controls.getPlayerPos());
        fps?.setActive(true);
      }
      renderedUpgradeSig = '';
      renderedChoicesRef = null;
      lastRadarDrawMs = 0;
      if (compassPanel) compassPanel.hidden = true;
      if (questGuideBtn) questGuideBtn.hidden = true;
      if (nearInteractBtn) nearInteractBtn.hidden = true;
      campus.life?.setQuestTargetPos?.(null);
      if (fpsHud) fpsHud.hidden = false;
      if (openBagBtn) openBagBtn.hidden = nextMode !== 'raid';
      if (fpsBuffsEl) {
        fpsBuffsEl.replaceChildren();
        fpsBuffsEl.hidden = true;
      }
      if (raidCastBoxEl) raidCastBoxEl.hidden = true;
      if (raidBagModal) raidBagModal.hidden = true;
      if (fpsHintEl) {
        fpsHintEl.textContent = nextMode === 'raid'
          ? '点击锁定准星 · 左键开火 · G/右键 震爆 · B 背包 · Q 酸奶 · ESC 暂停/解锁'
          : '点击锁定准星 · 左键开火 · 1/2/3 切枪 · G/右键 震爆 · R 换弹 · ESC 暂停/解锁';
      }
      if (fpsBossBarEl) fpsBossBarEl.hidden = true;
      if (fpsUpgradeModal) fpsUpgradeModal.hidden = true;
      if (fpsGameOverEl) fpsGameOverEl.hidden = true;
      if (fpsVictoryEl) fpsVictoryEl.hidden = true;
    } else {
      document.body.classList.remove('战斗模式');
      if (isCombat(prevMode)) {
        fps?.setActive(false);
        raid?.setActive(false);
        campus.life?.setApocalypseMode(false);
        currentSolarHour = resolveLightHour(currentLightPref, getNow());
        currentLightKey = getSolarPhaseMeta(currentSolarHour).key;
        updateAutoOptionLabels();
        if (sceneApi.setSolarTime) sceneApi.setSolarTime(currentSolarHour);
        else sceneApi.setTimeOfDay(currentLightKey);
        if (compassPanel) compassPanel.hidden = false;
        if (fpsHud) fpsHud.hidden = true;
        renderedUpgradeSig = '';
        if (fpsBuffsEl) {
          fpsBuffsEl.replaceChildren();
          fpsBuffsEl.hidden = true;
        }
        if (openBagBtn) openBagBtn.hidden = true;
        if (raidCastBoxEl) raidCastBoxEl.hidden = true;
        if (raidBagModal) raidBagModal.hidden = true;
        if (fpsBossBarEl) fpsBossBarEl.hidden = true;
        if (fpsUpgradeModal) fpsUpgradeModal.hidden = true;
        if (fpsGameOverEl) fpsGameOverEl.hidden = true;
        if (fpsVictoryEl) fpsVictoryEl.hidden = true;
        for (const sp of floaterPool) sp.hidden = true;
        if (!navCollapsedBeforeFps) {
          setNavCollapsed(false);
        }
        campus.setLabelsVisible(labelsVisible);
      }
      controls.setMode(nextMode);
      if (nextMode !== 'orbit') {
        controls.setAutoOrbit?.(false);
        cruiseBtn?.classList.remove('激活');
      }
    }
    syncModeButtons(nextMode);
    syncTouchVisibility(nextMode);
    if (selectedMeta && (selectedMeta.kind === 'cat' || selectedMeta.kind === 'animal')) {
      renderDetailInteractActions(selectedMeta);
    }
  }

  on(modeOrbitBtn, 'click', () => applyAppMode('orbit'));
  on(modeWalkBtn, 'click', () => applyAppMode('walk'));
  on(atmosphereToggleBtn, 'click', () => {
    if (isCombat()) return;
    const willOpen = atmospherePopoverEl ? atmospherePopoverEl.hidden : false;
    closeAllPanels();
    if (willOpen) setAtmospherePopoverOpen(true);
  });
  on(atmosphereCloseBtn, 'click', () => setAtmospherePopoverOpen(false));
  on(deployDawnBtn, 'click', () => {
    setDawnPrepOpen(false);
    applyAppMode('raid');
  });
  on(cancelDawnBtn, 'click', () => {
    setDawnPrepOpen(false);
  });
  on(openBagBtn, 'click', () => toggleRaidBagModal());
  on(closeRaidBagBtn, 'click', () => toggleRaidBagModal(false));
  on(fpsPauseTriggerBtn, 'click', () => setCombatPauseMenuOpen(!combatPauseMenuOpen));
  on(fpsResumeBtn, 'click', () => setCombatPauseMenuOpen(false));
  on(fpsPauseExitBtn, 'click', () => {
    setCombatPauseMenuOpen(false);
    applyAppMode('walk');
  });
  if (autoOpenDawnPrep) {
    setDawnPrepOpen(true);
  }
  syncModeButtons('orbit');
  syncTouchVisibility('orbit');

  // 触屏虚拟摇杆与动作按钮绑定
  function updateStickFromPointer(e) {
    if (!touchStick || !touchKnob) return;
    const rect = touchStick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clampR = Math.min(dist, maxR);
    const ang = Math.atan2(dy, dx);
    const ox = dist > 0.5 ? Math.cos(ang) * clampR : 0;
    const oy = dist > 0.5 ? Math.sin(ang) * clampR : 0;
    touchKnob.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
    stickNx = ox / maxR;
    stickNz = oy / maxR;
    controls.setTouchMove?.(stickNx, stickNz, touchSprint);
  }
  on(touchStick, 'pointerdown', (e) => {
    e.stopPropagation();
    touchModeEnabled = true;
    stickPointerId = e.pointerId;
    touchStick.setPointerCapture?.(e.pointerId);
    updateStickFromPointer(e);
  });
  on(touchStick, 'pointermove', (e) => {
    if (e.pointerId !== stickPointerId) return;
    e.stopPropagation();
    updateStickFromPointer(e);
  });
  on(touchStick, 'pointerup', (e) => {
    if (e.pointerId === stickPointerId) resetStick();
  });
  on(touchStick, 'pointercancel', (e) => {
    if (e.pointerId === stickPointerId) resetStick();
  });
  on(touchSprintBtn, 'click', () => {
    touchSprint = !touchSprint;
    touchSprintBtn.classList.toggle('激活', touchSprint);
    controls.setTouchMove?.(stickNx, stickNz, touchSprint);
  });
  on(touchInteractBtn, 'click', () => triggerNearbyInteract());
  on(touchTacticalBtn, 'click', () => getActiveCombat()?.throwTactical());
  on(touchBagBtn, 'click', () => toggleRaidBagModal());
  on(touchSwitchBtn, 'click', () => getActiveCombat()?.cycleWeapon(1));
  on(touchReloadBtn, 'click', () => getActiveCombat()?.reload());
  on(touchFireBtn, 'pointerdown', (e) => {
    e.stopPropagation();
    const combat = getActiveCombat();
    if (combat) {
      combat.state.triggerHeld = true;
      combat.fireOnce();
    }
  });
  on(touchFireBtn, 'pointerup', () => {
    const combat = getActiveCombat();
    if (combat) combat.state.triggerHeld = false;
  });
  on(touchFireBtn, 'pointercancel', () => {
    const combat = getActiveCombat();
    if (combat) combat.state.triggerHeld = false;
  });

  on(fpsWeaponBar, 'click', (e) => {
    const btn = e.target.closest('button[data-weapon]');
    const combat = getActiveCombat();
    if (!btn || !combat) return;
    if (btn.dataset.weapon === 'tactical') {
      combat.throwTactical();
      return;
    }
    combat.switchWeapon(btn.dataset.weapon);
  });
  on(fpsRetryBtn, 'click', () => {
    if (controls.getMode() === 'raid' && raid) {
      applyAppMode('raid');
      return;
    }
    campus.life?.setApocalypseMode(true, controls.getPlayerPos());
    fps?.resetStats();
    renderedUpgradeSig = '';
    renderedChoicesRef = null;
    lastRadarDrawMs = 0;
    if (fpsBuffsEl) {
      fpsBuffsEl.replaceChildren();
      fpsBuffsEl.hidden = true;
    }
    if (fpsGameOverEl) fpsGameOverEl.hidden = true;
    if (fpsVictoryEl) fpsVictoryEl.hidden = true;
  });
  on(fpsExitBtn, 'click', () => applyAppMode(modeBeforeFps === 'orbit' ? 'orbit' : 'walk'));
  on(fpsEndlessBtn, 'click', () => {
    fps?.enterEndlessMode();
    if (fpsVictoryEl) fpsVictoryEl.hidden = true;
  });
  on(fpsVictoryExitBtn, 'click', () => applyAppMode(modeBeforeFps === 'orbit' ? 'orbit' : 'walk'));

  // --- 24 小时连续光照（自动实时 + 8 时段预设 + 连续时刻滑条）+ 四季 + 细化降雪天气 ---
  function applySolarPref(nextPref, { silent = false } = {}) {
    getExtremeDemo?.()?.stop?.({ silent: true });
    currentLightPref = nextPref;
    currentSolarHour = resolveLightHour(nextPref, getNow());
    currentLightKey = getSolarPhaseMeta(currentSolarHour).key;
    onLightPrefChange?.(nextPref, currentSolarHour);
    onLightKeyChange?.(currentLightKey);
    updateAutoOptionLabels();
    if (isCombat()) {
      applyAppMode(modeBeforeFps === 'walk' ? 'walk' : 'orbit');
    } else {
      if (sceneApi.setSolarTime) sceneApi.setSolarTime(currentSolarHour);
      else sceneApi.setTimeOfDay(currentLightKey);
      syncLightButtons(currentLightKey);
    }
    if (!silent && nextPref === 'auto') {
      const phase = getSolarPhaseMeta(currentSolarHour);
      showToast(`时段已跟随系统时间（当前 ${formatHourClock(currentSolarHour)} · ${phase.label}）`, 2200);
    }
  }

  updateAutoOptionLabels();
  if (lightSelect) {
    lightSelect.value = (typeof currentLightPref === 'string' && currentLightPref.startsWith('hour:'))
      ? 'custom'
      : currentLightPref;
    on(lightSelect, 'change', () => {
      const val = lightSelect.value;
      if (val === 'custom') return;
      if (val !== 'auto' && !Object.prototype.hasOwnProperty.call(SOLAR_PRESET_HOURS, val)) return;
      applySolarPref(val);
    });
  }
  if (hourSlider) {
    syncHourSliderUi();
    on(hourSlider, 'input', () => {
      const h = normalizeHour(Number(hourSlider.value));
      applySolarPref(`hour:${h.toFixed(2)}`, { silent: true });
    });
  }
  if (seasonSelect) {
    seasonSelect.value = currentSeasonPref;
    on(seasonSelect, 'change', () => {
      const val = seasonSelect.value;
      if (val !== 'auto' && !SEASON_PRESETS[val]) return;
      getExtremeDemo?.()?.stop?.({ silent: true });
      currentSeasonPref = val;
      currentSeasonKey = resolveSeasonPref(val, getNow());
      onSeasonPrefChange?.(val);
      onSeasonKeyChange?.(currentSeasonKey);
      updateAutoOptionLabels();
      sceneApi.setSeason?.(currentSeasonKey);
      syncAtmosphereChip();
      if (val === 'auto') {
        showToast(`季节已设为跟随系统时间（当前：${SEASON_PRESETS[currentSeasonKey].label}）`, 2200);
      } else {
        showToast(SEASON_PRESETS[currentSeasonKey].toast || `已切换至${SEASON_PRESETS[currentSeasonKey].label}`, 2200);
      }
    });
  }
  if (weatherSelect) {
    weatherSelect.value = currentWeatherPref;
    on(weatherSelect, 'change', () => {
      const val = weatherSelect.value;
      if (val === 'live') {
        getExtremeDemo?.()?.stop?.({ silent: true });
        currentWeatherPref = 'live';
        onWeatherPrefChange?.('live');
        syncAtmosphereChip();
        const liveLabel = weatherSelect.querySelector('option[value="live"]')?.textContent || '自动·实时';
        showToast(`天气已设为跟随扬州实时天气（${liveLabel.replace(/^自动·实时\s*/, '') || '正在同步'}）`, 2400);
        return;
      }
      const nextW = resolveWeatherPref(val);
      if (!WEATHER_PRESETS[nextW]) return;
      getExtremeDemo?.()?.stop?.({ silent: true });
      currentWeatherPref = nextW;
      currentWeatherKey = nextW;
      onWeatherPrefChange?.(nextW);
      sceneApi.setWeather?.(nextW);
      syncAtmosphereChip();
      showToast(WEATHER_PRESETS[nextW].toast || `已切换至${WEATHER_PRESETS[nextW].label}`, 2200);
    });
  }
  syncLightButtons(currentLightKey);

  function syncSystemTime() {
    const nowD = getNow();
    updateAutoOptionLabels();
    if (currentLightPref === 'auto') {
      const nextHour = getSolarHour(nowD);
      const nextKey = getSolarPhaseMeta(nextHour).key;
      if (Math.abs(nextHour - currentSolarHour) >= 0.015 || nextKey !== currentLightKey) {
        currentSolarHour = nextHour;
        currentLightKey = nextKey;
        if (!isCombat()) {
          if (sceneApi.setSolarTime) sceneApi.setSolarTime(nextHour);
          else sceneApi.setTimeOfDay(nextKey);
          syncLightButtons(nextKey);
        }
      }
    }
    if (currentSeasonPref === 'auto') {
      const nextS = getSystemSeasonKey(nowD);
      if (nextS !== currentSeasonKey) {
        currentSeasonKey = nextS;
        sceneApi.setSeason?.(nextS);
      }
    }
    syncAtmosphereChip();
  }

  // --- 顶部工具栏与互斥浮层面板 ---
  function setMoreMenuOpen(open) {
    if (!moreMenuEl) return;
    const next = Boolean(open);
    moreMenuEl.hidden = !next;
    moreMenuBtn?.classList.toggle('激活', next);
    moreMenuBtn?.setAttribute('aria-expanded', next ? 'true' : 'false');
  }

  let activityHub = null;
  let activeBriefing = null;
  function closeAllPanels() {
    setMoreMenuOpen(false);
    setAtmospherePopoverOpen(false);
    activityHub?.closeHub?.();
    if (journalPanel) journalPanel.hidden = true;
    journalBtn?.classList.remove('激活');
    if (mapPanel) mapPanel.hidden = true;
    mapBtn?.classList.remove('激活');
    if (postcardPanel) postcardPanel.hidden = true;
    photoBtn?.classList.remove('激活');
    if (extremePanel) extremePanel.hidden = true;
    extremeBtn?.classList.remove('激活');
    postcardComposeSeq += 1;
    if (helpModalEl && !helpModalEl.hidden) {
      helpModalEl.hidden = true;
      if (!isCombat()) controls.setWalkPaused?.(false);
    }
    cancelModeBriefing();
    collegeGameModal?.close();
  }

  // --- 极端气候与罕见灾害统一面板（观演 + 应急救援） + 实时遥测状态条 ---
  function renderExtremeDemoState(st = null) {
    const active = Boolean(st?.active && st?.scenario);
    const activeId = active ? st.scenarioId : null;
    extremeBtn?.classList.toggle('演练中', active);
    lightGroup?.classList.toggle('演练覆写中', active);
    syncAtmosphereChip();
    if (extremeContentEl) {
      extremeContentEl.querySelectorAll('.灾害条目').forEach((row) => {
        const onThis = row.dataset.demoId === activeId;
        row.classList.toggle('激活', onThis);
        const viewBtn = row.querySelector('[data-extreme-view]');
        if (viewBtn) viewBtn.textContent = onThis ? '演练中' : '观演';
      });
    }
    extremeAutoBtn?.classList.toggle('激活', Boolean(st?.autoPlay));
    extremeHudAutoBtn?.classList.toggle('激活', Boolean(st?.autoPlay));
    extremeAudioBtn?.classList.toggle('激活', Boolean(st?.audioEnabled));
    extremeHudAudioBtn?.classList.toggle('激活', Boolean(st?.audioEnabled));
    if (extremeAudioBtn) extremeAudioBtn.textContent = st?.audioEnabled ? '音效 开' : '灾害音效';
    if (extremeHudAudioBtn) extremeHudAudioBtn.textContent = st?.audioEnabled ? '音效开' : '音效';
    if (extremeHudBar) {
      extremeHudBar.hidden = !active;
      if (active) {
        const sc = st.scenario;
        if (extremeHudBadge) {
          extremeHudBadge.textContent = sc.badge;
          extremeHudBadge.className = `极端徽标 徽标-${sc.badgeTone || 'red'}`;
        }
        if (extremeHudTitle) extremeHudTitle.textContent = sc.name;
        if (extremeHudPhase) extremeHudPhase.textContent = st.phase?.label ? `${st.phase.label} · ${st.phase.detail}` : sc.campusImpact;
        if (extremeHudMetrics) {
          extremeHudMetrics.innerHTML = (sc.metrics || [])
            .map((m) => `<span class="演练指标签">${m.label}<b>${m.value}</b></span>`)
            .join('');
        }
        if (extremeHudProg) extremeHudProg.style.width = `${Math.round((st.progress || 0) * 100)}%`;
      }
    }
  }

  function buildExtremePanelList() {
    if (!extremeContentEl) return;
    const card = loadCampusCard();
    const activeId = getExtremeDemo?.()?.getState?.()?.active ? getExtremeDemo?.()?.getState?.()?.scenarioId : null;
    extremeContentEl.innerHTML = EXTREME_GROUPS.map((grp) => {
      const items = EXTREME_SCENARIOS.filter((s) => s.group === grp.id);
      return `
        <section class="极端分组">
          <div class="玩法分节头"><span>${grp.label}</span><em>${items.length} 项</em></div>
          <div class="玩法条目表">
            ${items.map((sc) => {
              const best = card.rescue.scenarioBest[sc.id];
              const isOn = sc.id === activeId;
              return `
                <div class="玩法条目 灾害条目${isOn ? ' 激活' : ''}" data-demo-id="${sc.id}" title="${sc.campusImpact}">
                  <div class="玩法条目主">
                    <div class="玩法条目顶">
                      <span class="灾害名组">
                        <strong>${sc.shortName}</strong>
                        <span class="极端徽标 徽标-${sc.badgeTone}">${sc.badge}</span>
                      </span>
                      ${best ? `<span class="玩法状态签 好">${best.rating}级 · ${best.score}</span>` : ''}
                    </div>
                    <div class="玩法条目副">${sc.subtitle}</div>
                  </div>
                  <div class="玩法双钮组">
                    <button type="button" class="玩法行钮" data-extreme-view="${sc.id}">${isOn ? '演练中' : '观演'}</button>
                    <button type="button" class="玩法行钮 主" data-extreme-rescue="${sc.id}">救援</button>
                  </div>
                </div>`;
            }).join('')}
          </div>
        </section>`;
    }).join('');
  }
  buildExtremePanelList();
  const unsubDisasterCard = onCampusCardChange(() => {
    if (extremePanel && !extremePanel.hidden) buildExtremePanelList();
  });
  signal?.addEventListener('abort', () => unsubDisasterCard(), { once: true });

  // --- 极端演练加载遮罩：复用首屏小猫奔跑加载动画，遮罩可见期间准备灾害材质 ---
  const extremeLoaderEl = document.getElementById('加载遮罩');
  const extremeLoaderTitleEl = document.getElementById('加载主文案');
  const extremeLoaderTipEl = document.getElementById('加载提示文');
  let extremeLoaderHideTimer = 0;
  let extremeLoaderShowSeq = 0;
  const EXTREME_LOADER_MIN_MS = 420;

  function showExtremeLoader(label) {
    if (!extremeLoaderEl) return;
    extremeLoaderShowSeq += 1;
    if (extremeLoaderHideTimer) {
      window.clearTimeout(extremeLoaderHideTimer);
      extremeLoaderHideTimer = 0;
    }
    if (extremeLoaderTitleEl) extremeLoaderTitleEl.textContent = `正在准备${label}…`;
    if (extremeLoaderTipEl) extremeLoaderTipEl.textContent = '正在预编译灾害特效与场景素材，请稍候';
    extremeLoaderEl.hidden = false;
    extremeLoaderEl.classList.remove('已隐藏');
  }

  function hideExtremeLoader(shownAt = performance.now()) {
    if (!extremeLoaderEl) return;
    const seq = extremeLoaderShowSeq;
    const wait = Math.max(0, EXTREME_LOADER_MIN_MS - (performance.now() - shownAt));
    if (extremeLoaderHideTimer) window.clearTimeout(extremeLoaderHideTimer);
    extremeLoaderHideTimer = window.setTimeout(() => {
      extremeLoaderHideTimer = 0;
      if (seq !== extremeLoaderShowSeq) return;
      extremeLoaderEl.classList.add('已隐藏');
      extremeLoaderHideTimer = window.setTimeout(() => {
        extremeLoaderHideTimer = 0;
        if (seq === extremeLoaderShowSeq) extremeLoaderEl.hidden = true;
      }, 300);
    }, wait);
  }

  // 等遮罩先画出两帧（小猫动画起步），再开始同步编译材质
  function waitExtremeLoaderPaint() {
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      requestAnimationFrame(() => requestAnimationFrame(done));
      window.setTimeout(done, 140);
    });
  }

  // 场景首帧在遮罩下渲染后，材质的 uniform/VAO/几何缓冲首次初始化会让前几帧偏慢；
  // 至少停留 minHoldMs，再等连续 3 帧恢复流畅（最长 maxHoldMs）才揭开遮罩
  function waitExtremeSceneSettled({ minHoldMs = 520, maxHoldMs = 900, calmFrameMs = 95 } = {}) {
    return new Promise((resolve) => {
      const startedAt = performance.now();
      let last = startedAt;
      let calm = 0;
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const tick = (now) => {
        if (settled) return;
        const dt = now - last;
        last = now;
        const elapsed = performance.now() - startedAt;
        if (elapsed >= maxHoldMs) {
          done();
          return;
        }
        if (elapsed >= minHoldMs && dt <= calmFrameMs) calm += 1;
        else calm = 0;
        if (calm >= 3) {
          done();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      window.setTimeout(done, maxHoldMs + 120);
    });
  }

  async function prepareExtremeDisastersWithLoader() {
    if (!ensureExtremeDemo) return false;
    const demo = await ensureExtremeDemo(renderExtremeDemoState);
    if (!demo) return false;
    if (demo.areDisastersPrepared?.()) return true;
    const shownAt = performance.now();
    showExtremeLoader('极端灾害演练素材');
    try {
      await waitExtremeLoaderPaint();
      await demo.prepareDisasterAssets?.();
      return true;
    } finally {
      hideExtremeLoader(shownAt);
    }
  }

  let extremeStarting = false;
  async function startExtremeDemoById(id, opts = {}) {
    if (!ensureExtremeDemo || extremeStarting) return null;
    const spec = EXTREME_SCENARIOS.find((s) => s.id === id);
    const isDisaster = spec?.group === 'disaster';
    const wantsPrep = isDisaster || Boolean(opts.prepareDisasters);
    const existing = getExtremeDemo?.();
    const needsPrep = wantsPrep && (isDisaster
      ? !(existing?.isScenarioPrepared?.(id) ?? false)
      : !(existing?.areDisastersPrepared?.() ?? false));
    const loaderLabel = isDisaster ? `${spec?.shortName || '演练'}场景` : '极端灾害演练素材';
    extremeStarting = true;
    let loaderShownAt = 0;
    let loaderPaintReady = false;
    const beginLoader = async () => {
      if (!loaderShownAt) {
        loaderShownAt = performance.now();
        showExtremeLoader(loaderLabel);
      }
      if (!loaderPaintReady) {
        loaderPaintReady = true;
        await waitExtremeLoaderPaint();
      }
    };
    try {
      if (needsPrep) await beginLoader();
      if (isCombat()) applyAppMode('orbit');
      const demo = await ensureExtremeDemo(renderExtremeDemoState);
      if (!demo) {
        showToast('演练引擎加载失败，请重试', 2200);
        return null;
      }
      const stillNeedsPrep = wantsPrep && (isDisaster
        ? !demo.isScenarioPrepared?.(id)
        : !demo.areDisastersPrepared?.());
      if (stillNeedsPrep) {
        await beginLoader();
        if (isDisaster) await demo.prepareScenario?.(id);
        else await demo.prepareDisasterAssets?.();
      }
      const deferFly = Boolean(loaderShownAt && opts.flyCamera);
      const started = demo.startScenario(id, deferFly ? { ...opts, flyCamera: false } : opts);
      renderExtremeDemoState(demo.getState());
      if (loaderShownAt) {
        // 场景在遮罩下继续跑完首次渲染初始化，再开始飞往演练视角并淡出遮罩
        await waitExtremeSceneSettled();
        if (started) demo.markScenarioWarmed?.(id);
        if (deferFly) demo.flyToScenicView?.();
        await waitExtremeLoaderPaint();
      }
      return demo;
    } finally {
      extremeStarting = false;
      if (loaderShownAt) hideExtremeLoader(loaderShownAt);
    }
  }

  let extremePrewarmStarted = false;
  function scheduleExtremePrewarm() {
    if (extremePrewarmStarted || !ensureExtremeDemo) return;
    extremePrewarmStarted = true;
    const run = () => {
      if (!extremePanel || extremePanel.hidden) {
        extremePrewarmStarted = false;
        return;
      }
      Promise.resolve(ensureExtremeDemo(renderExtremeDemoState))
        .then((demo) => demo?.prewarm?.())
        .catch(() => {
          extremePrewarmStarted = false;
        });
    };
    // 面板展开后尽快利用空闲帧加载演练模块并并行预编译全部模式材质
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(run, { timeout: 250 });
    } else {
      window.setTimeout(run, 120);
    }
  }

  function openDisasterPanel() {
    closeAllPanels();
    if (!extremePanel) return;
    selectMeta(null);
    buildExtremePanelList();
    extremePanel.hidden = false;
    extremeBtn?.classList.add('激活');
    renderExtremeDemoState(getExtremeDemo?.()?.getState?.() || null);
    scheduleExtremePrewarm();
  }

  on(extremeBtn, 'click', () => {
    const willOpen = extremePanel ? extremePanel.hidden : false;
    if (willOpen) openDisasterPanel();
    else closeAllPanels();
  });
  on(extremeCloseBtn, 'click', () => {
    if (extremePanel) extremePanel.hidden = true;
    extremeBtn?.classList.remove('激活');
  });
  on(extremeContentEl, 'click', (e) => {
    const rescueBtn = e.target.closest('[data-extreme-rescue]');
    if (rescueBtn) {
      startRescueMode(rescueBtn.dataset.extremeRescue);
      return;
    }
    const viewBtn = e.target.closest('[data-extreme-view]');
    if (viewBtn) {
      startExtremeDemoById(viewBtn.dataset.extremeView, { flyCamera: true, audio: true });
    }
  });
  on(extremeAutoBtn, 'click', async () => {
    const cur = getExtremeDemo?.();
    if (cur?.isActive?.()) {
      cur.setAutoPlay(!cur.isAutoPlay());
      return;
    }
    await startExtremeDemoById(EXTREME_SCENARIOS[0].id, { autoPlay: true, flyCamera: true, prepareDisasters: true });
  });
  on(extremeHudAutoBtn, 'click', async () => {
    const cur = getExtremeDemo?.();
    if (!cur?.isActive?.()) return;
    if (cur.isAutoPlay()) {
      cur.setAutoPlay(false);
      return;
    }
    await prepareExtremeDisastersWithLoader();
    cur.setAutoPlay(true);
  });
  on(extremeCamBtn, 'click', () => {
    const cur = getExtremeDemo?.();
    if (cur?.isActive?.()) cur.flyToScenicView();
    else showToast('请先选择一项极端天气或灾害演练场景', 2000);
  });
  const toggleExtremeAudio = async () => {
    const cur = getExtremeDemo?.() || await ensureExtremeDemo?.(renderExtremeDemoState);
    if (!cur) return;
    const onNow = cur.setAudioEnabled(!cur.isAudioEnabled());
    showToast(onNow ? '灾害演练合成音效已开启' : '灾害演练合成音效已静音', 1600);
  };
  on(extremeAudioBtn, 'click', toggleExtremeAudio);
  on(extremeHudAudioBtn, 'click', toggleExtremeAudio);
  const stepExtremeScenario = (delta) => {
    const st = getExtremeDemo?.()?.getState?.();
    if (!st?.active || !st.scenarioId) return;
    const idx = EXTREME_SCENARIOS.findIndex((s) => s.id === st.scenarioId);
    if (idx < 0) return;
    const next = EXTREME_SCENARIOS[(idx + delta + EXTREME_SCENARIOS.length) % EXTREME_SCENARIOS.length];
    startExtremeDemoById(next.id, { flyCamera: true, autoPlay: Boolean(st.autoPlay) });
  };
  on(extremePrevBtn, 'click', () => stepExtremeScenario(-1));
  on(extremeNextBtn, 'click', () => stepExtremeScenario(1));
  const exitExtremeDemo = () => {
    getExtremeDemo?.()?.stop?.();
    renderExtremeDemoState(null);
  };
  on(extremeExitBtn, 'click', exitExtremeDemo);
  on(extremeHudExitBtn, 'click', exitExtremeDemo);

  function setHelpModalOpen(open) {
    if (!helpModalEl) return;
    const next = Boolean(open);
    if (next) closeAllPanels();
    helpModalEl.hidden = !next;
    if (!isCombat()) controls.setWalkPaused?.(next);
  }
  on(helpOpenBtn, 'click', () => setHelpModalOpen(true));
  on(helpCloseBtn, 'click', () => setHelpModalOpen(false));
  on(helpModalEl, 'click', (e) => {
    if (e.target === helpModalEl) setHelpModalOpen(false);
  });

  on(moreMenuBtn, 'click', () => {
    const willOpen = moreMenuEl ? moreMenuEl.hidden : false;
    closeAllPanels();
    if (willOpen) setMoreMenuOpen(true);
  });
  let collegeGameModalLoading = null;
  // 学院小游戏弹窗按需加载：college_games.js 不再静态进入首屏，首次打开时才动态 import
  function ensureCollegeGameModal() {
    if (collegeGameModal) return Promise.resolve(collegeGameModal);
    if (!collegeGameModalLoading) {
      collegeGameModalLoading = import('./college_games.js')
        .then(({ createCollegeGameModal }) => {
          collegeGameModal = createCollegeGameModal({
        modalEl: collegeGameBackdropEl,
        closeBtn: collegeGameCloseBtn,
        badgeEl: collegeGameBadgeEl,
        titleEl: collegeGameTitleEl,
        subtitleEl: collegeGameSubEl,
        stageEl: collegeGameStageEl,
        resultEl: collegeGameResultEl,
        signal,
        onOpenChange: (isOpen) => {
          if (isOpen || !isCombat()) {
            controls.setWalkPaused?.(isOpen);
          }
        },
        onCustomSticker: (game, stk) => {
          const entry = {
            id: `cst_${Date.now().toString(36)}`,
            title: stk.title || `${game.collegeName}画作`,
            dataUrl: stk.dataUrl,
          };
          passport.customStickers = [entry, ...(passport.customStickers || [])].slice(0, 8);
          if (!activePostcardStickers.includes(entry.id)) {
            activePostcardStickers.unshift(entry.id);
            if (activePostcardStickers.length > 3) activePostcardStickers.length = 3;
          }
          savePassport(passport);
          showToast(`贴纸「${entry.title}」已保存到明信片贴纸库！`, 3600);
        },
        onComplete: (game, outcome, buildingMeta = null) => {
          const prev = passport.collegeGames?.[game.id] || { clears: 0, bestScore: 0 };
          const firstClear = prev.clears === 0;
          const nextScore = Math.max(0, Number(outcome.score) || 100);
          const gradeRank = { C: 0, B: 1, A: 2, S: 3 };
          const prevBest = prev.bestScore || 0;
          const isNewBest = !firstClear && nextScore > prevBest;
          const nextGrade = outcome.grade || prev.bestGrade || '';
          const bestGrade = (prev.bestGrade && (gradeRank[prev.bestGrade] ?? -1) > (gradeRank[nextGrade] ?? -1))
            ? prev.bestGrade
            : (nextGrade || prev.bestGrade);
          passport.collegeGames[game.id] = {
            clears: prev.clears + 1,
            bestScore: Math.max(prevBest, nextScore),
            ...(bestGrade ? { bestGrade } : {}),
          };
          const parts = [];
          const rw = game.reward || {};
          if (firstClear) {
            if (rw.catFood) {
              catFoodCount += rw.catFood;
              parts.push(`猫粮 +${rw.catFood}`);
            }
            if (rw.yogurt) {
              yogurtCount += rw.yogurt;
              parts.push(`扬大酸奶 +${rw.yogurt}`);
            }
            if (rw.boostPets && campus.life?.boostCatsHealthCheckup) {
              const boosted = campus.life.boostCatsHealthCheckup(0.45);
              if (boosted > 0) {
                persistLifeAffinity();
                parts.push(`全校 ${boosted} 只猫咪亲密度上升`);
              }
            }
          }
          if (outcome.extraFlavor) {
            const hadFlavor = Boolean(passport.yogurtFlavors?.[outcome.extraFlavor]);
            passport.yogurtFlavors[outcome.extraFlavor] = (passport.yogurtFlavors[outcome.extraFlavor] || 0) + 1;
            yogurtCount += 1;
            parts.push(hadFlavor ? `${outcome.extraFlavor} +1` : `解锁「${outcome.extraFlavor}」+1`);
          }
          if (rw.dishName) {
            const dSet = new Set((passport.dishes || []).map(canonicalDishName));
            const dishKey = canonicalDishName(rw.dishName);
            if (!dSet.has(dishKey)) {
              dSet.add(dishKey);
              parts.push(`美食图鉴「${dishKey}」`);
            }
            passport.dishes = [...dSet];
          }
          if (rw.unlockEgg && !triggeredEggs.has(rw.unlockEgg)) {
            triggeredEggs.add(rw.unlockEgg);
            if (rw.unlockEgg === 'egg_yzj_michelin') {
              const michelinEgg = eggDefs.find((e) => e.id === 'egg_yzj_michelin');
              const dSet = new Set((passport.dishes || []).map(canonicalDishName));
              dSet.add(canonicalDishName(michelinEgg?.徽章 || '东方米其林'));
              passport.dishes = [...dSet];
            }
            parts.push('点亮校区专属彩蛋');
          }
          if (rw.sticker) {
            const existed = (passport.stickers || []).some((s) => s.id === rw.sticker.id);
            if (!existed) {
              passport.stickers = [...(passport.stickers || []), rw.sticker];
              parts.push(`解锁贴纸「${rw.sticker.title}」`);
            }
          }
          // Phase 3：触发 3D 实景庆祝特效与限时校园探索 Buff
          const worldSpec = getCollegeWorldRewardSpec(game.id);
          const anchorBuilding = buildingMeta || game.matchBuildings.map((m) => findMetaByName(m)).find(Boolean) || null;
          const fxPos = anchorBuilding?.center || controls.getPlayerPos() || sceneApi.camera?.position || { x: 0, y: 0.2, z: 0 };
          collegeFx?.triggerCelebration?.(worldSpec.fxKind, fxPos, outcome.grade || 'A');
          const buffDur = (outcome.grade === 'S') ? 60 : 45;
          activeCollegeBuff = {
            ...worldSpec,
            remain: buffDur,
            cssColor: `#${worldSpec.colorHex.toString(16).padStart(6, '0')}`,
          };
          syncEffectiveWalkSpeed();
          ebikes?.setSpeedBoostMult?.(worldSpec.ebikeMult || 1.0);
          if (worldSpec.kind === 'shield') {
            ebikes?.grantFineShield?.(1);
          } else if (worldSpec.kind === 'pets' && worldSpec.petAffinity && campus.life?.boostCatsHealthCheckup) {
            const boostedNow = campus.life.boostCatsHealthCheckup(worldSpec.petAffinity);
            if (boostedNow > 0) persistLifeAffinity();
          }
          collegeFx?.setBuffAura?.(true, worldSpec.colorHex, fxPos);
          renderCollegeBuffPill();
          const ptAward = awardCampusPoints(firstClear ? 80 : 35, `学院挑战·${game.title}`);
          const dailyCol = markDailyChallenge('college_1');
          activityHub?.syncCollegeBeaconStates?.();
          parts.push(`校园积分 +${ptAward.gained}${dailyCol.newlyCompleted ? `（今日挑战 +${dailyCol.reward}）` : ''}`);
          parts.push(`3D实景庆贺 + 增益「${worldSpec.label}」${buffDur}s`);
          syncInventory();
          updateCatFoodUI();
          syncPassportProgress();
          renderJournal();
          if (selectedMeta) {
            renderMetaSpecs(selectedMeta);
            renderDetailInteractActions(selectedMeta);
          }
          const rewardText = parts.length > 0 ? parts.join(' · ') : '学院打卡次数 +1';
          showToast(`${game.collegeName}「${game.title}」完成：${rewardText}`, 4200);
          return { rewardText, isNewBest };
        },
          });
          return collegeGameModal;
        })
        .catch(() => {
          collegeGameModalLoading = null;
          showToast('学院小游戏加载失败，请重试', 2400);
          return null;
        });
    }
    return collegeGameModalLoading;
  }
  function openCollegeGame(game, anchor) {
    if (!game) return;
    const bestRecord = passport.collegeGames?.[game.id] || null;
    if (collegeGameModal) {
      collegeGameModal.open(game, anchor, bestRecord);
      return;
    }
    ensureCollegeGameModal().then((modal) => {
      modal?.open(game, anchor, bestRecord);
    });
  }
  closeAllPanels();
  selectMeta(null);

  function clearBriefingTimers() {
    if (!activeBriefing) return;
    if (activeBriefing.timerId) window.clearTimeout(activeBriefing.timerId);
    if (activeBriefing.rafId) window.cancelAnimationFrame(activeBriefing.rafId);
  }

  function cancelModeBriefing() {
    if (!activeBriefing && (!modeBriefingModal || modeBriefingModal.hidden)) return;
    clearBriefingTimers();
    activeBriefing = null;
    if (modeBriefingModal) modeBriefingModal.hidden = true;
    if (!isCombat()) controls.setWalkPaused?.(false);
  }

  function confirmModeBriefing() {
    if (!activeBriefing) return;
    const { onLaunch } = activeBriefing;
    clearBriefingTimers();
    activeBriefing = null;
    if (modeBriefingModal) modeBriefingModal.hidden = true;
    if (!isCombat()) controls.setWalkPaused?.(false);
    if (!signal?.aborted) onLaunch?.();
  }

  function getModeBriefingSpec(kind, extra = {}) {
    if (kind === 'delivery') {
      return {
        tone: 'delivery',
        badge: '扬大急送 · 90 秒连单',
        title: '跨校电瓶车极速派单',
        ctaBase: '立即开表',
        rows: [
          { label: '核心目标', html: '骑电瓶车 90 秒跨校派送，驶入光柱送达并延时叠倍率。' },
          {
            label: '光柱颜色',
            html: '<span class="简报光柱标"><i class="简报光柱点" style="--dot:#22c5b0"></i>青绿光柱</span> 普通订单 · <span class="简报光柱标"><i class="简报光柱点" style="--dot:#f97316"></i>橙红光柱</span> 加急高分单',
          },
          { label: '退出方式', html: '点击顶部 <b>收车结算</b> 或按 <kbd>J</kbd> 键随时结算退出。' },
        ],
      };
    }
    if (kind === 'rescue') {
      const spec = EXTREME_SCENARIOS.find((s) => s.id === extra.scenarioId) || EXTREME_SCENARIOS[0];
      const shortName = spec?.shortName || '极端灾害';
      return {
        tone: 'rescue',
        badge: `灾害救援 · ${shortName}`,
        title: `${shortName}应急救援行动`,
        ctaBase: '立即出动',
        rows: [
          { label: '核心目标', html: '在持续灾害掉血中营救至少 3 名受困者（按 <kbd>F</kbd> 随时召车），再前往避难广场撤离。' },
          {
            label: '光柱颜色',
            html: '<span class="简报光柱标"><i class="简报光柱点" style="--dot:#f97316"></i>橙黄光柱</span> 受困师生与校猫 · <span class="简报光柱标"><i class="简报光柱点" style="--dot:#22c55e"></i>绿色光柱</span> 应急避难广场',
          },
          { label: '退出方式', html: '点击顶部状态条 <b>退出</b> 按钮，随时中止救援返回漫步。' },
        ],
      };
    }
    return {
      tone: 'fps',
      badge: '午夜防守 · 第一人称',
      title: '午夜校园尸潮防线',
      ctaBase: '立即开战',
      rows: [
        { label: '核心目标', html: '左键开火、<kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> 切枪、<kbd>G</kbd>/右键震爆弹，清理尸潮并拾取空投强化闯关。' },
        {
          label: '光柱颜色',
          html: '<span class="简报光柱标"><i class="简报光柱点" style="--dot:#38bdf8"></i>蓝色光柱</span> 补给回血与三选一强化 · <span class="简报光柱标"><i class="简报光柱点" style="--dot:#22c55e"></i>绿色光柱</span> 撤离突围区',
        },
        { label: '退出方式', html: '按 <kbd>ESC</kbd> 暂停并解锁鼠标，点击 <b>退出返回漫步</b> 回到日常校园。' },
      ],
    };
  }

  function openModeBriefing(kind, onLaunch, extra = {}) {
    if (!modeBriefingModal || !modeBriefingBox) {
      onLaunch?.();
      return;
    }
    closeAllPanels();
    selectMeta(null);
    const spec = getModeBriefingSpec(kind, extra);
    modeBriefingBox.dataset.tone = spec.tone;
    if (modeBriefingBadge) modeBriefingBadge.textContent = spec.badge;
    if (modeBriefingTitle) modeBriefingTitle.textContent = spec.title;
    if (modeBriefingList) {
      modeBriefingList.innerHTML = spec.rows.map((r) => `
        <div class="玩法简报行">
          <span class="玩法简报标">${r.label}</span>
          <span class="玩法简报文">${r.html}</span>
        </div>`).join('');
    }
    if (modeBriefingBar) modeBriefingBar.style.transform = 'scaleX(1)';
    const durationMs = BRIEFING_AUTO_MS;
    const startedAt = performance.now();
    activeBriefing = {
      kind,
      onLaunch,
      startedAt,
      durationMs,
      ctaBase: spec.ctaBase,
      timerId: 0,
      rafId: 0,
    };
    if (modeBriefingStartBtn) {
      modeBriefingStartBtn.textContent = `${spec.ctaBase}（${Math.ceil(durationMs / 1000)}s）`;
    }
    modeBriefingModal.hidden = false;
    if (!isCombat()) controls.setWalkPaused?.(true);

    // 简报首帧绘制后再后台预热 FPS 引擎，避免阻塞弹出动画；点击或倒计时结束即开战
    if (kind === 'fps' && !fps && ensureFps) {
      window.setTimeout(() => {
        if (signal?.aborted || fps) return;
        ensureFps().then((inst) => {
          if (inst && !fps) fps = inst;
        }).catch(() => {});
      }, 150);
    }

    const tick = () => {
      if (!activeBriefing) return;
      const elapsed = performance.now() - activeBriefing.startedAt;
      const remainMs = Math.max(0, activeBriefing.durationMs - elapsed);
      const ratio = remainMs / activeBriefing.durationMs;
      if (modeBriefingBar) modeBriefingBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
      if (modeBriefingStartBtn) {
        const sec = Math.max(1, Math.ceil(remainMs / 1000));
        modeBriefingStartBtn.textContent = `${activeBriefing.ctaBase}（${sec}s）`;
      }
      if (remainMs > 0) {
        activeBriefing.rafId = window.requestAnimationFrame(tick);
      }
    };
    activeBriefing.rafId = window.requestAnimationFrame(tick);
    activeBriefing.timerId = window.setTimeout(() => {
      confirmModeBriefing();
    }, durationMs);
  }

  on(modeBriefingStartBtn, 'click', confirmModeBriefing);
  on(modeBriefingCancelBtn, 'click', cancelModeBriefing);
  on(modeBriefingCloseBtn, 'click', cancelModeBriefing);
  on(modeBriefingModal, 'click', (e) => {
    if (e.target === modeBriefingModal) cancelModeBriefing();
  });
  if (signal) {
    signal.addEventListener('abort', () => cancelModeBriefing(), { once: true });
  }

  function startDeliveryMode(opts = {}) {
    if (!delivery) return;
    const launch = () => {
      closeAllPanels();
      selectMeta(null);
      rescue?.stop?.({ silent: true });
      if (isCombat()) applyAppMode('walk');
      delivery.start();
      syncModeButtons('walk');
      syncTouchVisibility('walk');
    };
    const needBriefing = opts.briefing === true || (opts.briefing !== false && !SESSION_BRIEFED_MODES.has('delivery'));
    SESSION_BRIEFED_MODES.add('delivery');
    if (needBriefing) openModeBriefing('delivery', launch);
    else launch();
  }

  function startRescueMode(scenarioId = 'typhoon', opts = {}) {
    if (!rescue) return;
    const launch = () => {
      closeAllPanels();
      selectMeta(null);
      delivery?.stop?.({ silent: true });
      if (isCombat()) applyAppMode('walk');
      rescue.start(scenarioId);
      syncModeButtons('walk');
      syncTouchVisibility('walk');
    };
    const needBriefing = opts.briefing === true || (opts.briefing !== false && !SESSION_BRIEFED_MODES.has('rescue'));
    SESSION_BRIEFED_MODES.add('rescue');
    if (needBriefing) openModeBriefing('rescue', launch, { scenarioId });
    else launch();
  }

  function startFpsMode(opts = {}) {
    const launch = () => {
      applyAppMode('fps', opts.returnMode ? { returnMode: opts.returnMode } : {});
    };
    const needBriefing = opts.briefing === true || (opts.briefing !== false && !SESSION_BRIEFED_MODES.has('fps'));
    SESSION_BRIEFED_MODES.add('fps');
    if (needBriefing) openModeBriefing('fps', launch);
    else launch();
  }

  function quickRideNearestScooter() {
    closeAllPanels();
    selectMeta(null);
    if (isCombat()) applyAppMode('walk');
    if (controls.getMode() !== 'walk') {
      controls.setMode('walk');
      syncModeButtons('walk');
      syncTouchVisibility('walk');
    }
    const mounted = ebikes?.mountNearest?.(controls.getPlayerPos(), controls.getYaw(), true);
    if (mounted) {
      controls.setExternalRide?.(true, { x: mounted.x, z: mounted.z, yaw: mounted.yaw });
      showToast('已骑上小龟王！W/S 加速刹车 · Space 漂移 · G 竞速 · J 急送', 3200);
    }
  }

  ebikes?.setOnRaceComplete?.(({ finishSec, isNew }) => {
    const award = awardCampusPoints(isNew ? 90 : 55, '环校电瓶车竞速完赛');
    showToast(`环校竞速 ${finishSec}s${isNew ? ' 新纪录' : ''} · 校园积分 +${award.gained}`, 4200);
  });

  activityHub = createActivityHub({
    parentGroup: campus.campus,
    campusId,
    campusName,
    campus,
    controls,
    ebikes,
    passport,
    getDelivery: () => delivery,
    getRescue: () => rescue,
    onStartDelivery: (opts) => startDeliveryMode(opts),
    onStartRescue: (scenarioId, opts) => startRescueMode(scenarioId, opts),
    onOpenDisasterPanel: openDisasterPanel,
    onOpenCollegeGame: (game, meta) => openCollegeGame(game, meta),
    onStartFps: (opts) => startFpsMode(opts),
    onOpenDawnPrep: () => {
      setDawnPrepOpen(true);
    },
    onStartRace: () => {
      closeAllPanels();
      if (isCombat()) applyAppMode('walk');
      if (controls.getMode() !== 'walk') {
        controls.setMode('walk');
        syncModeButtons('walk');
        syncTouchVisibility('walk');
      }
      const pPos = controls.getPlayerPos();
      if (ebikes && !ebikes.isRiding() && pPos) {
        const mounted = ebikes.mountNearest(pPos, controls.getYaw(), true);
        if (mounted) controls.setExternalRide?.(true, { x: mounted.x, z: mounted.z, yaw: mounted.yaw });
      }
      ebikes?.toggleRace?.(controls.getPlayerPos(), controls.getYaw(), controls);
    },
    onQuickRide: quickRideNearestScooter,
    onWalkToMeta: (meta) => {
      if (!meta) return;
      if (isCombat()) applyAppMode('walk');
      controls.walkNear(meta);
      syncModeButtons('walk');
      syncTouchVisibility('walk');
      selectMeta(meta, false, true);
    },
    onPerksChanged: (perks) => {
      ebikes?.setUpgradePerks?.(perks);
      syncEffectiveWalkSpeed();
    },
    onToast: showToast,
    onBeforeOpenHub: () => {
      closeAllPanels();
      selectMeta(null);
    },
    signal,
  });
  signal?.addEventListener('abort', () => activityHub?.dispose?.(), { once: true });
  syncEffectiveWalkSpeed();

  if (journalBtn && journalPanel) {
    on(journalBtn, 'click', () => {
      const nextHidden = !journalPanel.hidden;
      closeAllPanels();
      if (!nextHidden) selectMeta(null);
      journalPanel.hidden = nextHidden;
      journalBtn.classList.toggle('激活', !nextHidden);
      if (!nextHidden) renderJournal();
    });
  }
  on(closeJournalBtn, 'click', () => {
    if (journalPanel) journalPanel.hidden = true;
    journalBtn?.classList.remove('激活');
  });

  // 参考底图对照面板（仅保留官方 2.5D 仿真底图）
  const map25dSrc = data.元信息?.参考底图25D || campusEntry?.map25dUrl || '';
  function renderReferenceMap() {
    if (!mapPreviewImg) return;
    if (mapTitleEl) mapTitleEl.textContent = `${campusName}官方 2.5D 底图`;
    if (map25dSrc) {
      mapPreviewImg.src = map25dSrc;
      mapPreviewImg.hidden = false;
    } else {
      mapPreviewImg.hidden = true;
      mapPreviewImg.removeAttribute('src');
    }
  }
  if (mapBtn && mapPanel) {
    mapBtn.hidden = !map25dSrc;
    on(mapBtn, 'click', () => {
      const nextHidden = !mapPanel.hidden;
      closeAllPanels();
      if (!nextHidden) selectMeta(null);
      mapPanel.hidden = nextHidden;
      mapBtn.classList.toggle('激活', !nextHidden);
      if (!nextHidden) renderReferenceMap();
    });
  }
  on(closeMapBtn, 'click', () => {
    if (mapPanel) mapPanel.hidden = true;
    mapBtn?.classList.remove('激活');
  });

  function drawPostcardBadgeSeal(ctx, sticker, slot) {
    ctx.save();
    ctx.translate(slot.cx, slot.cy);
    ctx.rotate(slot.tilt);
    ctx.shadowColor = 'rgba(24, 34, 32, 0.2)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#fcfaf2';
    ctx.beginPath();
    ctx.arc(0, 0, slot.size * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#1f5e53';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(168, 66, 50, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, slot.size * 0.43, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const parts = (sticker.badge || '★').trim().split(/\s+/);
    const shortLabel = (parts[1] || sticker.title || '').slice(0, 6);
    ctx.fillStyle = '#182220';
    ctx.font = `${Math.round(slot.size * 0.32)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(parts[0] || '★', 0, -slot.size * 0.11);
    ctx.fillStyle = '#15453c';
    ctx.font = `700 ${Math.max(10, Math.round(slot.size * 0.14))}px "Noto Serif SC", serif`;
    ctx.fillText(shortLabel, 0, slot.size * 0.2);
    ctx.restore();
  }

  function loadStickerImage(dataUrl) {
    if (postcardStickerImgCache.has(dataUrl)) {
      return Promise.resolve(postcardStickerImgCache.get(dataUrl));
    }
    return new Promise((resolve) => {
      const im = new Image();
      im.onload = () => {
        postcardStickerImgCache.set(dataUrl, im);
        resolve(im);
      };
      im.onerror = () => resolve(null);
      im.src = dataUrl;
    });
  }

  async function renderComposedPostcard() {
    if (!postcardDraft || !postcardPreviewImg) return;
    const seq = ++postcardComposeSeq;
    const { img, focusName, coStarText, lightLabel } = postcardDraft;
    const w = 1280;
    const h = 800;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f7f4ec';
    ctx.fillRect(0, 0, w, h);

    const pad = 28;
    const photoH = 656;
    const srcRatio = img.width / Math.max(1, img.height);
    const dstW = w - pad * 2;
    const dstRatio = dstW / photoH;
    let sx = 0;
    let sy = 0;
    let sw = img.width;
    let sh = img.height;
    if (srcRatio > dstRatio) {
      sw = img.height * dstRatio;
      sx = (img.width - sw) / 2;
    } else {
      sh = img.width / dstRatio;
      sy = (img.height - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, pad, pad, dstW, photoH);
    ctx.strokeStyle = 'rgba(24, 34, 32, 0.24)';
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, dstW, photoH);
    // 典雅书卷细线外框，强化明信片装帧质感
    ctx.strokeStyle = 'rgba(31, 94, 83, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad - 8, pad - 8, dstW + 16, h - (pad - 8) * 2);

    const availMap = new Map(getAvailablePostcardStickers().map((s) => [s.id, s]));
    const selectedStickers = activePostcardStickers.map((id) => availMap.get(id)).filter(Boolean).slice(0, 3);
    const slots = [
      { cx: w - pad - 92, cy: pad + 92, size: 120, tilt: 0.08 },
      { cx: pad + 92, cy: pad + photoH - 92, size: 120, tilt: -0.07 },
      { cx: w - pad - 236, cy: h - 58, size: 70, tilt: -0.05 },
    ];
    for (let i = 0; i < selectedStickers.length; i += 1) {
      const stk = selectedStickers[i];
      const slot = slots[i];
      if (stk.dataUrl) {
        const stImg = await loadStickerImage(stk.dataUrl);
        if (seq !== postcardComposeSeq || signal?.aborted) return;
        if (stImg) {
          ctx.save();
          ctx.translate(slot.cx, slot.cy);
          ctx.rotate(slot.tilt);
          ctx.shadowColor = 'rgba(24, 34, 32, 0.24)';
          ctx.shadowBlur = 12;
          ctx.shadowOffsetY = 4;
          const r = slot.size * 0.5;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
          ctx.beginPath();
          ctx.roundRect(-r - 5, -r - 5, slot.size + 10, slot.size + 10, 12);
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.drawImage(stImg, -r, -r, slot.size, slot.size);
          ctx.restore();
          continue;
        }
      }
      drawPostcardBadgeSeal(ctx, stk, slot);
    }

    if (seq !== postcardComposeSeq || signal?.aborted) return;

    // 底部书卷题记栏（纯字体排版与校徽线框印章）
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#182220';
    ctx.font = '700 28px "Noto Serif SC", "Songti SC", serif';
    ctx.fillText(`扬州大学 · ${campusName}`, pad + 8, h - 62);
    ctx.fillStyle = '#4e5b57';
    ctx.font = '500 18px "Microsoft YaHei", "PingFang SC", sans-serif';
    const dateStr = new Date().toLocaleDateString('zh-CN');
    ctx.fillText(`${focusName}${coStarText} ｜ ${lightLabel} ｜ ${dateStr}`, pad + 8, h - 30);

    // 右侧朱砂双线印章边框
    ctx.strokeStyle = '#a84232';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(w - pad - 160, h - 88, 152, 54);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(168, 66, 50, 0.55)';
    ctx.strokeRect(w - pad - 155, h - 83, 142, 44);
    ctx.fillStyle = '#a84232';
    ctx.font = '700 18px "Noto Serif SC", "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('3D 漫游留念', w - pad - 84, h - 55);

    const finalUrl = c.toDataURL('image/png');
    postcardPreviewImg.src = finalUrl;
    if (postcardDownloadEl) {
      postcardDownloadEl.href = finalUrl;
      postcardDownloadEl.download = `扬州大学_${campusId}_明信片.png`;
    }
    if (postcardTitleEl) postcardTitleEl.textContent = `${campusName}明信片`;
    if (postcardCaptionEl) postcardCaptionEl.textContent = `${focusName}${coStarText} · ${lightLabel}`;
  }

  function renderPostcardStickerBar() {
    if (!postcardStickersEl) return;
    const all = getAvailablePostcardStickers();
    postcardStickersEl.replaceChildren();
    const label = document.createElement('span');
    label.className = '贴纸栏题标';
    label.textContent = `贴纸 (${activePostcardStickers.length}/3)：`;
    postcardStickersEl.appendChild(label);
    for (const st of all) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const active = activePostcardStickers.includes(st.id);
      btn.className = `贴纸选钮${active ? ' 激活' : ''}`;
      if (st.dataUrl) {
        const thumb = document.createElement('img');
        thumb.src = st.dataUrl;
        thumb.alt = st.title;
        thumb.className = '贴纸微图';
        const txt = document.createElement('span');
        txt.textContent = st.title;
        btn.append(thumb, txt);
      } else {
        btn.textContent = st.badge || st.title;
      }
      btn.addEventListener('click', () => {
        const pos = activePostcardStickers.indexOf(st.id);
        if (pos >= 0) {
          activePostcardStickers.splice(pos, 1);
        } else {
          if (activePostcardStickers.length >= 3) activePostcardStickers.shift();
          activePostcardStickers.push(st.id);
        }
        renderPostcardStickerBar();
        renderComposedPostcard();
      });
      postcardStickersEl.appendChild(btn);
    }
    postcardStickersEl.hidden = all.length === 0;
  }

  function resolvePostcardFocusName(modeNow) {
    const cleanName = (raw) => String(raw || '').replace(/^\d+/, '').trim();
    if (selectedMeta?.name) return cleanName(selectedMeta.name) || selectedMeta.name;
    const isFp = modeNow !== 'orbit';
    const refPos = isFp ? controls.getPlayerPos() : (controls.orbit?.target || null);
    if (refPos && Array.isArray(campus.directory)) {
      let fwdX = 0;
      let fwdZ = 0;
      if (isFp && sceneApi.camera) {
        const dir = new THREE.Vector3();
        sceneApi.camera.getWorldDirection(dir);
        const hLen = Math.hypot(dir.x, dir.z) || 1;
        fwdX = dir.x / hLen;
        fwdZ = dir.z / hLen;
      }
      let best = null;
      let bestScore = Infinity;
      const maxDist = isFp ? 125 : 95;
      for (const item of campus.directory) {
        if (!item?.name || !item.center || item.kind === 'cat' || item.kind === 'pedestrian') continue;
        const dx = item.center.x - refPos.x;
        const dz = item.center.z - refPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > maxDist) continue;
        let score = dist;
        if (isFp && dist > 2) {
          const dot = (dx / dist) * fwdX + (dz / dist) * fwdZ;
          score = dist / (0.62 + Math.max(0, dot) * 0.95);
        }
        if (item.major) score *= 0.82;
        if (score < bestScore) {
          bestScore = score;
          best = item;
        }
      }
      if (best) {
        return `${cleanName(best.name) || best.name} · ${isFp ? '人视漫步' : '鸟瞰视角'}`;
      }
    }
    return isFp ? `${campusName} · 人视漫步` : `${campusName}全景`;
  }

  function openPostcardModal() {
    if (!sceneApi.captureSnapshot || !postcardPanel || !postcardPreviewImg) return;
    closeAllPanels();
    const modeNow = controls.getMode();
    const activeLightKey = modeNow === 'fps' ? 'apocalypse' : modeNow === 'raid' ? 'dawn' : currentLightKey;
    const lightLabel = LIGHTING_PRESETS[activeLightKey]?.label || '午后暖阳';
    const refPos = controls.getPlayerPos() || selectedMeta?.center || null;
    const petStar = campus.life?.getNearbyPosedPet?.(refPos, 12);
    const focusName = resolvePostcardFocusName(modeNow);
    let coStarText = '';
    if (petStar?.meta) {
      passport.petPhotos = (passport.petPhotos || 0) + 1;
      savePassport(passport);
      coStarText = selectedMeta?.id === petStar.meta.id
        ? ' · 萌宠合拍'
        : ` · 与${petStar.meta.name}合拍`;
    }
    if (activePostcardStickers.length === 0 && (passport.customStickers?.length || 0) > 0) {
      activePostcardStickers.push(passport.customStickers[0].id);
    }
    const seq = ++postcardComposeSeq;
    const snapUrl = sceneApi.captureSnapshot();
    const img = new Image();
    img.onload = () => {
      if (seq !== postcardComposeSeq || signal?.aborted) return;
      postcardDraft = { img, focusName, coStarText, lightLabel };
      renderPostcardStickerBar();
      renderComposedPostcard();
      postcardPanel.hidden = false;
      photoBtn?.classList.add('激活');
    };
    img.src = snapUrl;
  }

  on(photoBtn, 'click', openPostcardModal);
  on(closePostcardBtn, 'click', () => {
    postcardComposeSeq += 1;
    if (postcardPanel) postcardPanel.hidden = true;
    photoBtn?.classList.remove('激活');
  });

  const QUALITY_TOASTS = {
    high: '画质 高 · 全分辨率抗锯齿、双级辉光、实时湖面倒影与锐利软影',
    medium: '画质 中 · 0.8× 动态分辨率、单级辉光与 70% 植被',
    low: '画质 低 · 0.66× 免抗锯齿免辉光、关闭阴影与粒子，优先流畅',
  };
  if (qualityBtn && sceneApi.setQuality) {
    const curQ = sceneApi.getQuality?.() || 'high';
    qualityBtn.textContent = QUALITY_LABELS[curQ] || '画质 高';
    on(qualityBtn, 'click', () => {
      const order = ['high', 'medium', 'low'];
      const cur = sceneApi.getQuality?.() || 'high';
      const next = order[(order.indexOf(cur) + 1) % order.length];
      sceneApi.setQuality(next);
      qualityBtn.textContent = QUALITY_LABELS[next] || '画质 高';
      try {
        window.localStorage.setItem(QUALITY_STORAGE_KEY, next);
      } catch {
        // 忽略存储限制
      }
      showToast(QUALITY_TOASTS[next] || `已切换为${QUALITY_LABELS[next]}模式`, 2400);
    });
  }

  on(ebikeRadioBtn, 'click', () => ebikes?.cycleRadio?.());
  on(ebikeRaceBtn, 'click', () => ebikes?.toggleRace?.(controls.getPlayerPos(), controls.getYaw(), controls));
  on(ebikeDismountBtn, 'click', () => dismountActiveBike(false));
  if (!isRankAvailable()) {
    const rankTab = journalTabsEl.querySelector('button[data-tab="rank"]');
    if (rankTab) {
      rankTab.hidden = true;
      // toy-sdk 为异步加载，可能晚于场景装配完成：若稍后加载成功则恢复排行榜页签
      let rankProbe = 0;
      const rankWaitTimer = window.setInterval(() => {
        rankProbe += 1;
        if (isRankAvailable()) {
          rankTab.hidden = false;
          window.clearInterval(rankWaitTimer);
        } else if (rankProbe >= 20) {
          window.clearInterval(rankWaitTimer);
        }
      }, 500);
    }
  }
  on(journalTabsEl, 'click', (e) => {
    const btn = e.target.closest('button[data-tab]');
    if (!btn) return;
    activeJournalTab = btn.dataset.tab;
    for (const b of journalTabsEl.children) b.classList.remove('激活');
    btn.classList.add('激活');
    renderJournal();
  });
  renderJournal();

  let labelsVisible = true;
  on(labelsBtn, 'click', () => {
    labelsVisible = !labelsVisible;
    campus.setLabelsVisible(labelsVisible);
    labelsBtn.classList.toggle('激活', labelsVisible);
    labelsBtn.textContent = labelsVisible ? '地标铭牌' : '铭牌已关';
  });

  // --- 程序化校园环境音开关 ---
  if (soundBtn && soundscape) {
    soundBtn.classList.toggle('激活', Boolean(soundscape.isEnabled()));
    on(soundBtn, 'click', () => {
      const onNow = soundscape.toggle();
      soundBtn.classList.toggle('激活', onNow);
      showToast(onNow ? '已开启校园环境音效（随昼夜天气变化）' : '已关闭校园环境音效', 1700);
    });
  }

  // --- 纯粹观景模式（快捷键 H） ---
  function setCinemaMode(flag) {
    const active = Boolean(flag) && !isCombat();
    document.body.classList.toggle('纯粹观景模式', active);
    if (exitCinemaBtn) exitCinemaBtn.hidden = !active;
    cinemaBtn?.classList.toggle('激活', active);
    if (active) {
      closeAllPanels();
      clearHover();
      showToast('已进入纯粹观景模式，按 H 或点击右上角退出', 1800);
    }
  }
  on(cinemaBtn, 'click', () => setCinemaMode(!document.body.classList.contains('纯粹观景模式')));
  on(exitCinemaBtn, 'click', () => setCinemaMode(false));
  on(window, 'keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    if (activityHub?.isResultModalOpen?.() || (dawnPrepModal && !dawnPrepModal.hidden) || (helpModalEl && !helpModalEl.hidden) || (modeBriefingModal && !modeBriefingModal.hidden) || collegeGameModal?.isOpen()) return;
    if (e.code === 'KeyH' && !isCombat()) {
      setCinemaMode(!document.body.classList.contains('纯粹观景模式'));
    }
  });

  // --- 航拍自动环绕巡航开关 ---
  if (cruiseBtn && controls.setAutoOrbit) {
    on(cruiseBtn, 'click', () => {
      if (isCombat()) applyAppMode('orbit');
      const next = controls.setAutoOrbit(!controls.isAutoOrbit());
      cruiseBtn.classList.toggle('激活', next);
      showToast(next ? '已开启自动环绕航拍巡航（拖动画面随时暂停）' : '已暂停自动巡航', 1600);
    });
  }

  // --- 回全景 ---
  on(homeBtn, 'click', () => {
    controls.setAutoOrbit?.(false);
    cruiseBtn?.classList.remove('激活');
    if (isCombat()) applyAppMode('orbit');
    else {
      syncModeButtons('orbit');
      syncTouchVisibility('orbit');
    }
    controls.resetView();
  });

  // --- 3D 场景悬停高亮与点击拉近（区分点击与拖拽） ---
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const dom = sceneApi.renderer.domElement;
  let downPos = null;

  on(dom, 'pointerdown', () => {
    if (moreMenuEl && !moreMenuEl.hidden) setMoreMenuOpen(false);
    if (atmospherePopoverEl && !atmospherePopoverEl.hidden) setAtmospherePopoverOpen(false);
    if (controls.isAutoOrbit?.()) {
      controls.setAutoOrbit(false);
      cruiseBtn?.classList.remove('激活');
    }
  });

  function clearHover() {
    campus.setHover(null);
    campus.setLandmarkHover?.(null);
    dom.style.cursor = '';
    hoverTip.hidden = true;
  }

  on(dom, 'pointermove', (e) => {
    if (isCombat() || e.buttons !== 0) {
      clearHover();
      return;
    }
    const rect = dom.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, sceneApi.camera);
    const hits = raycaster.intersectObjects(campus.pickables, false);
    const hoverMeta = hits.length > 0 ? resolvePickMeta(hits[0]) : null;
    if (hoverMeta) {
      campus.setHover(null);
      campus.setLandmarkHover?.(hoverMeta);
      dom.style.cursor = 'pointer';
      hoverTip.textContent = hoverMeta.name;
      hoverTip.style.left = `${e.clientX}px`;
      hoverTip.style.top = `${e.clientY}px`;
      hoverTip.hidden = false;
    } else {
      clearHover();
    }
  });
  on(dom, 'pointerleave', clearHover);

  on(dom, 'contextmenu', (e) => {
    if (isCombat()) e.preventDefault();
  });

  on(window, 'pointerdown', (e) => {
    if (e.pointerType === 'mouse' && touchModeEnabled) {
      touchModeEnabled = false;
      syncTouchVisibility(controls.getMode());
    } else if (e.pointerType === 'touch' && !touchModeEnabled) {
      touchModeEnabled = true;
      syncTouchVisibility(controls.getMode());
    }
  }, { passive: true });
  on(dom, 'pointerdown', (e) => {
    if (e.pointerType === 'touch' && !touchModeEnabled) {
      touchModeEnabled = true;
      syncTouchVisibility(controls.getMode());
    }
    hoverTip.hidden = true;
    if (isCombat()) {
      if (combatPauseMenuOpen) return;
      const combat = getActiveCombat();
      if (e.pointerType !== 'touch' && e.button === 0 && combat) {
        combat.state.triggerHeld = true;
        combat.fireOnce();
      } else if (e.pointerType !== 'touch' && e.button === 2 && combat) {
        combat.throwTactical();
      }
      return;
    }
    if (e.button === 0) {
      if (controls.isDropInActive?.() || controls.wasDropInRecentlySkipped?.()) {
        downPos = null;
        return;
      }
      downPos = { x: e.clientX, y: e.clientY };
    }
  });
  on(window, 'pointerup', () => {
    if (fps) fps.state.triggerHeld = false;
    if (raid) raid.state.triggerHeld = false;
  });
  on(window, 'blur', () => {
    if (fps) fps.state.triggerHeld = false;
    if (raid) raid.state.triggerHeld = false;
  });
  on(document, 'pointerlockchange', () => {
    const nowLocked = document.pointerLockElement === dom;
    const unlockedFromLock = combatPointerLocked && !nowLocked;
    combatPointerLocked = nowLocked;
    syncTouchVisibility(controls.getMode());
    if (!nowLocked) {
      if (fps) fps.state.triggerHeld = false;
      if (raid) raid.state.triggerHeld = false;
      if (unlockedFromLock && canOpenCombatPauseMenu() && !combatPauseMenuOpen) {
        setCombatPauseMenuOpen(true);
      }
    } else if (combatPauseMenuOpen) {
      setCombatPauseMenuOpen(false);
    }
  });
  on(window, 'keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    if (e.code === 'Escape') {
      if (collegeGameModal?.isOpen()) {
        collegeGameModal.close();
        return;
      }
      if (helpModalEl && !helpModalEl.hidden) {
        setHelpModalOpen(false);
        return;
      }
      if (modeBriefingModal && !modeBriefingModal.hidden) {
        cancelModeBriefing();
        return;
      }
      if (activityHub?.isResultModalOpen?.()) {
        activityHub.closeResultModal();
        return;
      }
      if (controls.getMode() === 'raid' && raidBagModal && !raidBagModal.hidden) {
        toggleRaidBagModal(false);
        return;
      }
      if (isCombat()) {
        if (combatPauseMenuOpen) {
          setCombatPauseMenuOpen(false);
          return;
        }
        if (canOpenCombatPauseMenu()) {
          setCombatPauseMenuOpen(true);
          return;
        }
      }
      if (dawnPrepModal && !dawnPrepModal.hidden) {
        setDawnPrepOpen(false);
        return;
      }
      if (document.body.classList.contains('纯粹观景模式')) {
        setCinemaMode(false);
        return;
      }
      if (moreMenuEl && !moreMenuEl.hidden) {
        setMoreMenuOpen(false);
        return;
      }
      if (atmospherePopoverEl && !atmospherePopoverEl.hidden) {
        setAtmospherePopoverOpen(false);
        return;
      }
      if (!isCombat()) {
        closeAllPanels();
        selectMeta(null);
        syncDirActiveItem(null);
        return;
      }
    }
    if (modeBriefingModal && !modeBriefingModal.hidden) {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        confirmModeBriefing();
      }
      return;
    }
    if (collegeGameModal?.isOpen() || (helpModalEl && !helpModalEl.hidden) || activityHub?.isResultModalOpen?.() || (dawnPrepModal && !dawnPrepModal.hidden)) return;
    if (combatPauseMenuOpen) {
      if (controls.getMode() === 'raid' && (e.code === 'KeyB' || e.code === 'Tab')) {
        e.preventDefault();
        toggleRaidBagModal();
      }
      return;
    }
    if (ebikes?.isRiding() && !isCombat()) {
      if (e.code === 'Space') {
        e.preventDefault();
        return;
      }
      if (e.code === 'KeyF') {
        dismountActiveBike();
        return;
      }
      if (e.code === 'KeyE') {
        ebikes.honkHorn();
        return;
      }
      if (e.code === 'KeyL') {
        ebikes.toggleHeadlight();
        return;
      }
      if (e.code === 'KeyR') {
        ebikes.cycleRadio();
        return;
      }
      if (e.code === 'KeyG') {
        ebikes.toggleRace(controls.getPlayerPos(), controls.getYaw(), controls);
        return;
      }
    }
    if (e.code === 'KeyQ') {
      drinkYogurt();
      return;
    }
    if (e.code === 'KeyP' && !isCombat()) {
      if (activityHub?.isHubOpen?.()) activityHub.closeHub();
      else activityHub?.openHub?.('today');
      return;
    }
    if (e.code === 'KeyJ' && !isCombat()) {
      if (delivery?.isActive?.()) delivery.stop({ silent: false });
      else startDeliveryMode();
      return;
    }
    if (e.code === 'KeyE' && !isCombat()) {
      triggerNearbyInteract();
      return;
    }
    if (e.code === 'KeyF' && !isCombat()) {
      if (controls.getMode() === 'walk' && ebikes) {
        const pPos = controls.getPlayerPos();
        if (rescue?.isActive?.()) {
          const mounted = ebikes.mountNearest(pPos, controls.getYaw(), true);
          if (mounted) {
            controls.setExternalRide?.(true, { x: mounted.x, z: mounted.z, yaw: mounted.yaw });
            return;
          }
        }
        const nearBike = ebikes.getNearestEBike(pPos, 9.4);
        const nearPetClose = activeNearTarget && (activeNearTarget.kind === 'cat' || activeNearTarget.kind === 'animal') && (activeNearTarget.dist ?? 99) < 2.8;
        if (nearBike && !nearPetClose) {
          const mounted = ebikes.mountBikeById?.(nearBike.bike.id)
            || ebikes.mountNearest(pPos, controls.getYaw(), false);
          if (mounted) {
            controls.setExternalRide?.(true, { x: mounted.x, z: mounted.z, yaw: mounted.yaw });
            return;
          }
        }
        const nearPet = activeNearTarget && (activeNearTarget.kind === 'cat' || activeNearTarget.kind === 'animal');
        if (!nearPet) {
          const farBike = ebikes.getNearestEBike(pPos, 18);
          if (farBike) {
            showToast(`前方 ${Math.round(farBike.dist)}m 处停有${farBike.bike.model.label}，走近后按 F 即可骑行`, 2400);
            return;
          }
        }
      }
      if (!triggerNearbyPet() && controls.getMode() === 'walk') {
        showToast('附近暂无电瓶车，可在「玩法 → 骑车」随时一键上车', 2400);
      }
      return;
    }
    const combat = getActiveCombat();
    if (!isCombat() || !combat) return;
    if (controls.getMode() === 'raid' && (e.code === 'KeyB' || e.code === 'Tab')) {
      e.preventDefault();
      toggleRaidBagModal();
      return;
    }
    if (e.code === 'KeyR') {
      combat.reload();
      return;
    }
    if (e.code === 'KeyG' || e.code === 'Digit4') {
      combat.throwTactical();
      return;
    }
    const choices = combat === fps ? fps.state.pendingChoices : null;
    if (choices && (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3')) {
      if (performance.now() - fps.state.upgradeOpenedAt > 350) {
        const idx = e.code === 'Digit1' ? 0 : e.code === 'Digit2' ? 1 : 2;
        if (choices[idx]) fps.applyUpgrade(choices[idx].id);
      }
      return;
    }
    if (e.code === 'Digit1') combat.switchWeapon('rifle');
    else if (e.code === 'Digit2') combat.switchWeapon('shotgun');
    else if (e.code === 'Digit3') combat.switchWeapon('melee');
  });
  on(dom, 'wheel', (e) => {
    const combat = getActiveCombat();
    if (!isCombat() || !combat || combat.state.paused || (dawnPrepModal && !dawnPrepModal.hidden) || combat.state.pendingChoices || combat.state.gameOver || combat.state.victory || combat.state.finished) return;
    combat.cycleWeapon(e.deltaY > 0 ? 1 : -1);
  }, { passive: true });
  on(dom, 'pointerup', (e) => {
    if (isCombat()) return;
    if (!downPos || e.button !== 0) return;
    const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (moved > 6) return;

    const rect = dom.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, sceneApi.camera);
    const hits = raycaster.intersectObjects(campus.pickables, false);
    const clickMeta = hits.length > 0 ? resolvePickMeta(hits[0]) : null;
    if (clickMeta) {
      const keepWalk = controls.getMode() === 'walk';
      const ridingNow = Boolean(ebikes?.isRiding?.());
      selectMeta(clickMeta, !ridingNow, keepWalk);
    }
  });

  function drawFpsRadar() {
    const combat = getActiveCombat();
    if (!fpsRadarCtx || !combat || !campus.life) return;
    const pPos = controls.getPlayerPos();
    if (!pPos) return;
    const w = fpsRadarCanvas.width;
    const h = fpsRadarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const radarR = cx - 4;
    const rangeMeters = 84;
    const scale = radarR / rangeMeters;
    const yaw = controls.getYaw();
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    const toRadar = (tx, tz) => {
      const dx = tx - pPos.x;
      const dz = tz - pPos.z;
      return [
        cx + (dx * rightX + dz * rightZ) * scale,
        cy - (dx * fwdX + dz * fwdZ) * scale,
      ];
    };

    const ctx = fpsRadarCtx;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radarR, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = 'rgba(13, 20, 22, 0.92)';
    ctx.fillRect(0, 0, w, h);

    // 绘制近处校园建筑轮廓
    ctx.fillStyle = 'rgba(104, 134, 146, 0.36)';
    for (const b of radarBuildings) {
      if (Math.hypot(b.cx - pPos.x, b.cz - pPos.z) > rangeMeters + 38) continue;
      ctx.beginPath();
      b.ring.forEach(([vx, vz], idx) => {
        const [rx, ry] = toRadar(vx, vz);
        if (idx === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      });
      ctx.closePath();
      ctx.fill();
    }

    // 距离圈与视野扇形
    ctx.strokeStyle = 'rgba(110, 210, 190, 0.22)';
    ctx.lineWidth = 1;
    for (const frac of [0.45, 0.85]) {
      ctx.beginPath();
      ctx.arc(cx, cy, radarR * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(120, 255, 210, 0.09)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radarR, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42);
    ctx.closePath();
    ctx.fill();

    const snap = combat.getRadarSnapshot();
    const dotColors = { normal: '#ff574a', runner: '#ffaa2e', brute: '#d946ef', bomber: '#9eff3b' };
    for (const z of snap.zombies) {
      const [rx, ry] = toRadar(z.x, z.z);
      if (Math.hypot(rx - cx, ry - cy) > radarR - 3) continue;
      ctx.fillStyle = dotColors[z.variant] || '#ff574a';
      ctx.beginPath();
      ctx.arc(rx, ry, z.variant === 'brute' ? 3.8 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 凌晨模式：宵禁警戒区（橙色虚线圆）、三色容器、多条件撤离门
    for (const cz of snap.curfewZones || []) {
      const [rx, ry] = toRadar(cz.x, cz.z);
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(rx, ry, Math.max(4, cz.radius * scale), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const tierColors = { green: '#22c55e', blue: '#38bdf8', red: '#ef4444' };
    for (const box of snap.containers || []) {
      let [rx, ry] = toRadar(box.x, box.z);
      const d = Math.hypot(rx - cx, ry - cy);
      if (d > radarR - 5) {
        const s = (radarR - 5) / d;
        rx = cx + (rx - cx) * s;
        ry = cy + (ry - cy) * s;
      }
      ctx.fillStyle = tierColors[box.tier] || '#38bdf8';
      ctx.fillRect(rx - 3, ry - 3, 6, 6);
    }
    for (const ext of snap.extracts || []) {
      let [rx, ry] = toRadar(ext.x, ext.z);
      const d = Math.hypot(rx - cx, ry - cy);
      if (d > radarR - 7) {
        const s = (radarR - 7) / d;
        rx = cx + (rx - cx) * s;
        ry = cy + (ry - cy) * s;
      }
      const ec = ext.unlocked ? '#22c55e' : ext.type === 'keycard' ? '#a855f7' : '#f59e0b';
      ctx.strokeStyle = ec;
      ctx.fillStyle = ec;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, ry, 5.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 战术互动装置（青色六边形，就绪高亮、冷却暗淡）
    for (const d of snap.devices || []) {
      let [rx, ry] = toRadar(d.x, d.z);
      const dd = Math.hypot(rx - cx, ry - cy);
      if (dd > radarR - 6) {
        const s = (radarR - 6) / dd;
        rx = cx + (rx - cx) * s;
        ry = cy + (ry - cy) * s;
      }
      ctx.fillStyle = d.ready ? '#2dd4bf' : '#64748b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let k = 0; k < 6; k += 1) {
        const a = (k / 6) * Math.PI * 2;
        const hx = rx + Math.cos(a) * 4.2;
        const hy = ry + Math.sin(a) * 4.2;
        if (k === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 补给箱（蓝色菱形，超距时贴边指路）
    for (const c of snap.crates || []) {
      let [rx, ry] = toRadar(c.x, c.z);
      const d = Math.hypot(rx - cx, ry - cy);
      if (d > radarR - 6) {
        const s = (radarR - 6) / d;
        rx = cx + (rx - cx) * s;
        ry = cy + (ry - cy) * s;
      }
      ctx.fillStyle = '#38bdf8';
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.restore();
    }

    // 当前据点 / 南门撤离目标（金/绿色高亮光环）
    if (snap.objective) {
      let [rx, ry] = toRadar(snap.objective.x, snap.objective.z);
      const d = Math.hypot(rx - cx, ry - cy);
      if (d > radarR - 7) {
        const s = (radarR - 7) / d;
        rx = cx + (rx - cx) * s;
        ry = cy + (ry - cy) * s;
      }
      ctx.strokeStyle = snap.objective.color;
      ctx.fillStyle = snap.objective.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 精英首领雷达标识（鲜红大菱形 + 光环）
    if (snap.boss) {
      let [rx, ry] = toRadar(snap.boss.x, snap.boss.z);
      const d = Math.hypot(rx - cx, ry - cy);
      if (d > radarR - 7) {
        const s = (radarR - 7) / d;
        rx = cx + (rx - cx) * s;
        ry = cy + (ry - cy) * s;
      }
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(rx, ry, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 中心玩家方向箭头
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx - 4.5, cy + 4.5);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx + 4.5, cy + 4.5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
    ctx.strokeStyle = 'rgba(110, 210, 190, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radarR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 每帧更新伤害飘字 3D->2D 投影与战术雷达
  function updateFPSFrame() {
    const combat = getActiveCombat();
    if (!isCombat() || !combat || !combat.state.active) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const list = combat.state.floatingDamages;
    for (let i = 0; i < floaterPool.length; i += 1) {
      const el = floaterPool[i];
      const fd = list[i];
      if (!fd) {
        el.hidden = true;
        continue;
      }
      projVec.set(fd.x, fd.y, fd.z).project(sceneApi.camera);
      if (projVec.z < -1 || projVec.z > 1) {
        el.hidden = true;
        continue;
      }
      const sx = (projVec.x * 0.5 + 0.5) * width;
      const sy = (-projVec.y * 0.5 + 0.5) * height;
      const opacity = Math.max(0, 1 - Math.max(0, fd.age - 0.22) / (fd.life - 0.22));
      el.textContent = fd.text;
      el.className = fd.kind === 'crit' ? 'FPS飘字 暴击' : 'FPS飘字';
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = opacity.toFixed(2);
      el.hidden = false;
    }
    const nowMs = performance.now();
    if (nowMs - lastRadarDrawMs >= 66) {
      lastRadarDrawMs = nowMs;
      drawFpsRadar();
    }
  }

  // 近身交互扫描与活动委托指引
  let activeNearTarget = null;
  let activeQuestAnchor = null;

  function findNearestInteractable(pPos) {
    if (!pPos || !campus.life) return null;
    let best = null;
    let bestD = Infinity;
    for (const c of campus.life.cats.values()) {
      const pos = c.model.root.position;
      const d = Math.hypot(pos.x - pPos.x, pos.z - pPos.z);
      if (d <= 4.6 && d < bestD) {
        bestD = d;
        best = { kind: 'cat', id: c.spec.id, meta: c.meta, dist: d, label: `[E] 投喂 · [F] 抚摸 ${c.spec.name}` };
      }
    }
    for (const a of campus.life.animals.values()) {
      const pos = a.model.root.position;
      const d = Math.hypot(pos.x - pPos.x, pos.z - pPos.z);
      if (d <= 5.5 && d < bestD) {
        bestD = d;
        best = { kind: 'animal', id: a.spec.id, meta: a.meta, dist: d, label: `[E] 投喂 · [F] 抚摸 ${a.spec.name}` };
      }
    }
    if (ebikes && !ebikes.isRiding()) {
      const nearBike = ebikes.getNearestEBike(pPos, 9.4);
      if (nearBike && nearBike.dist < bestD) {
        bestD = nearBike.dist;
        best = {
          kind: 'ebike',
          id: nearBike.bike.id,
          dist: nearBike.dist,
          label: nearBike.isNpc ? `[F] 借骑${nearBike.bike.model.label}` : `[F] 骑走${nearBike.bike.model.label}`,
        };
      }
    }
    for (const ped of campus.life.pedestrians.values()) {
      if (ped.isBoss || !ped.alive || !ped.model.root.visible) continue;
      const pos = ped.model.root.position;
      const d = Math.hypot(pos.x - pPos.x, pos.z - pPos.z);
      if (d <= 5.0 && d < bestD) {
        bestD = d;
        best = {
          kind: 'pedestrian',
          id: ped.id,
          meta: ped.meta,
          label: ped.isQuestNpc ? `[E] 对话 ${ped.roleSpec.role} [委托]` : `[E] 向 ${ped.roleSpec.role} 领猫粮`,
        };
      }
    }
    for (const sp of data.玩法特色?.快速路标 || []) {
      if (!sp.位置) continue;
      const d = Math.hypot(sp.位置[0] - pPos.x, sp.位置[1] - pPos.z);
      if (d <= 6.2 && d < bestD) {
        bestD = d;
        const sm = findMetaByName(`路标·${sp.名称}`);
        if (sm) best = { kind: 'signpost', meta: sm, label: `[E] 开启路标传送 · ${sp.名称}` };
      }
    }
    const cauldron = findMetaByName('铜鼎@图书馆');
    if (cauldron) {
      const d = Math.hypot(cauldron.center.x - pPos.x, cauldron.center.z - pPos.z);
      if (d <= 10.5 && d < bestD) {
        bestD = d;
        best = { kind: 'cauldron', meta: cauldron, label: '[E] 铜鼎祈福抽签' };
      }
    }
    const musicMeta = campus.directory.find((m) => m.name && m.name.includes('音乐学院'));
    if (musicMeta) {
      const d = Math.hypot(musicMeta.center.x - pPos.x, musicMeta.center.z - pPos.z);
      if (d <= 18 && d < bestD) {
        bestD = d;
        best = { kind: 'music', meta: musicMeta, label: '[E] 打开音乐学院交互钢琴' };
      }
    }
    if (!best) {
      for (const cg of campusCollegeGames) {
        for (const mName of cg.matchBuildings) {
          const bm = findMetaByName(mName);
          if (!bm?.center) continue;
          const d = Math.hypot(bm.center.x - pPos.x, bm.center.z - pPos.z);
          const triggerR = Math.max(14, Math.min(26, (bm.span || 26) * 0.45));
          if (d <= triggerR && d < bestD) {
            bestD = d;
            best = { kind: 'college_game', game: cg, meta: bm, label: `[E] ${cg.collegeName} · ${cg.title}` };
          }
        }
      }
    }
    return best;
  }

  function refreshOpenPetCard(petMeta) {
    if (selectedMeta && petMeta && selectedMeta.id === petMeta.id) {
      renderMetaSpecs(selectedMeta);
      renderDetailInteractActions(selectedMeta);
    }
  }

  function triggerNearbyPet() {
    if (!campus.life) return false;
    const tgt = activeNearTarget;
    if (controls.getMode() === 'walk' && tgt) {
      if (tgt.kind === 'cat') {
        const res = campus.life.petCat(tgt.id);
        showToast(res.message, 3200);
        if (res.ok) {
          unlockJournalTarget(tgt.meta);
          persistLifeAffinity();
          renderJournal();
        }
        refreshOpenPetCard(tgt.meta);
        return true;
      }
      if (tgt.kind === 'animal') {
        const res = campus.life.petAnimal(tgt.id);
        showToast(res.message, 3200);
        if (res.ok) {
          unlockJournalTarget(tgt.meta);
          persistLifeAffinity();
          renderJournal();
        }
        refreshOpenPetCard(tgt.meta);
        return true;
      }
    }
    // 未贴近萌宠时按 [F]：在漫步模式下呼唤当前选中的或 35 米内最近的萌宠过来
    if (controls.getMode() === 'walk') {
      const pPos = controls.getPlayerPos();
      if (!pPos) return false;
      if (selectedMeta && (selectedMeta.kind === 'cat' || selectedMeta.kind === 'animal')) {
        const res = campus.life.beckonPet(selectedMeta.kind, selectedMeta.id, pPos, sceneApi.camera.position);
        showToast(res.message, 3200);
        refreshOpenPetCard(selectedMeta);
        return true;
      }
      let nearest = null;
      let bestD = 35;
      for (const c of campus.life.cats.values()) {
        const p = c.model.root.position;
        const d = Math.hypot(p.x - pPos.x, p.z - pPos.z);
        if (d < bestD) {
          bestD = d;
          nearest = { kind: 'cat', id: c.spec.id, meta: c.meta };
        }
      }
      for (const a of campus.life.animals.values()) {
        const p = a.model.root.position;
        const d = Math.hypot(p.x - pPos.x, p.z - pPos.z);
        if (d < bestD) {
          bestD = d;
          nearest = { kind: 'animal', id: a.spec.id, meta: a.meta };
        }
      }
      if (nearest) {
        const res = campus.life.beckonPet(nearest.kind, nearest.id, pPos, sceneApi.camera.position);
        showToast(res.message, 3200);
        refreshOpenPetCard(nearest.meta);
        return true;
      }
    }
    return false;
  }

  function triggerNearbyInteract() {
    const tgt = activeNearTarget;
    if (!tgt || controls.getMode() !== 'walk') return false;
    if (tgt.kind === 'ebike' && ebikes) {
      const mounted = ebikes.mountNearest(controls.getPlayerPos(), controls.getYaw(), false);
      if (mounted) controls.setExternalRide?.(true, { x: mounted.x, z: mounted.z, yaw: mounted.yaw });
      return Boolean(mounted);
    }
    if (tgt.kind === 'cat' && campus.life) {
      const res = catFoodCount > 0 ? campus.life.feedCat(tgt.id, consumeCatFood) : campus.life.petCat(tgt.id);
      showToast(res.message, 3200);
      if (res.ok) {
        unlockJournalTarget(tgt.meta);
        awardCampusPoints(12, '投喂校园小猫');
        if (res.catId) triggerQuestEvent({ type: 'feed_cat', catId: res.catId });
        persistLifeAffinity();
        renderJournal();
      }
      refreshOpenPetCard(tgt.meta);
      return true;
    }
    if (tgt.kind === 'animal' && campus.life) {
      const res = (catFoodCount > 0 || yogurtCount > 0)
        ? campus.life.feedAnimal(tgt.id, consumeSnackOrYogurt)
        : campus.life.petAnimal(tgt.id);
      showToast(res.message, 3200);
      if (res.ok) {
        unlockJournalTarget(tgt.meta);
        persistLifeAffinity();
        renderJournal();
      }
      refreshOpenPetCard(tgt.meta);
      return true;
    }
    if (tgt.kind === 'pedestrian' && campus.life) {
      if (tgt.meta.isQuestNpc) {
        const q = campus.life.getQuests().find((item) => item.id === tgt.meta.questId);
        if (q && q.status === 'available') {
          const res = campus.life.acceptQuest(q.id);
          showToast(res.message, 3800);
          renderJournal();
          return true;
        }
      }
      const res = campus.life.interactPedestrian(tgt.id, 0, addCatFood);
      showToast(res.message, 3200);
      return true;
    }
    if (tgt.kind === 'cauldron') {
      const quote = FORTUNE_QUOTES[Math.floor(Math.random() * FORTUNE_QUOTES.length)];
      const fSet = new Set(passport.fortunes || []);
      const isNew = !fSet.has(quote);
      if (isNew) {
        fSet.add(quote);
        passport.fortunes = [...fSet];
        addCatFood(1);
      }
      triggeredEggs.add('egg_hhc_ding');
      syncPassportProgress();
      renderJournal();
      showToast(isNew ? `${quote}（首抽收录 +1 猫粮）` : quote, 4600);
      return true;
    }
    if (tgt.kind === 'music') {
      const musicGame = findCollegeGameForBuilding(campusId, tgt.meta?.name || '音乐学院');
      if (musicGame) {
        openCollegeGame(musicGame, tgt.meta);
        return true;
      }
      const song = playPianoEggMelody();
      triggeredEggs.add('egg_whl_music');
      syncPassportProgress();
      renderJournal();
      showToast(`音乐学院琴房奏响：${song}`, 3400);
      return true;
    }
    if (tgt.kind === 'college_game' && tgt.game) {
      openCollegeGame(tgt.game, tgt.meta);
      return true;
    }
    if (tgt.meta) {
      selectMeta(tgt.meta, false, true);
      return true;
    }
    return false;
  }

  on(nearInteractBtn, 'click', triggerNearbyInteract);
  on(questGuideBtn, 'click', () => {
    if (!activeQuestAnchor) return;
    const toastMsg = controls.getMode() === 'walk'
      ? `已漫步传送至 ${activeQuestAnchor.name} 附近`
      : '';
    navigateToMeta(activeQuestAnchor, { walkToast: toastMsg });
  });

  function relativeDirectionText(dx, dz, yaw) {
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const fDot = dx * fwdX + dz * fwdZ;
    const rDot = dx * rightX + dz * rightZ;
    const ang = Math.atan2(rDot, fDot);
    if (Math.abs(ang) < 0.45) return '正前方';
    if (ang >= 0.45 && ang < 1.2) return '右前方';
    if (ang <= -0.45 && ang > -1.2) return '左前方';
    if (ang >= 1.2 && ang < 2.2) return '右方';
    if (ang <= -1.2 && ang > -2.2) return '左方';
    return '后方';
  }

  // 实时更新罗盘、酸奶疾跑倒计时、人视漫步自动收录及末日 FPS 战斗 HUD
  let lastHudMs = performance.now();
  let catSpecRefreshAcc = 0;
  function updateHUD() {
    const nowHudMs = performance.now();
    const dtHud = Math.min(0.3, (nowHudMs - lastHudMs) / 1000);
    lastHudMs = nowHudMs;
    if (selectedMeta && selectedMeta.kind === 'cat' && !detailCard.hidden) {
      catSpecRefreshAcc += dtHud;
      if (catSpecRefreshAcc >= 0.4) {
        catSpecRefreshAcc = 0;
        renderMetaSpecs(selectedMeta);
      }
    }
    if (yogurtBuffRemain > 0) {
      yogurtBuffRemain = Math.max(0, yogurtBuffRemain - dtHud);
      if (yogurtBuffRemain <= 0) {
        syncEffectiveWalkSpeed();
        showToast(`「${yogurtName}」疾跑加速结束`, 2000);
      }
      updateCatFoodUI();
    }
    if (activeCollegeBuff && activeCollegeBuff.remain > 0) {
      activeCollegeBuff.remain = Math.max(0, activeCollegeBuff.remain - dtHud);
      if (activeCollegeBuff.remain <= 0) {
        const endedLabel = activeCollegeBuff.label;
        activeCollegeBuff = null;
        syncEffectiveWalkSpeed();
        ebikes?.setSpeedBoostMult?.(1.0);
        collegeFx?.setBuffAura?.(false);
        showToast(`学院增益「${endedLabel}」光环已消散`, 1800);
      }
      renderCollegeBuffPill();
    } else if (collegeBuffEl && !collegeBuffEl.hidden) {
      collegeBuffEl.hidden = true;
    }

    const deg = controls.getCompassHeadingDeg();
    compassNeedle.style.transform = `rotate(${-deg.toFixed(1)}deg)`;

    if (controls.getMode() === 'raid' && raid) {
      if (questGuideBtn) questGuideBtn.hidden = true;
      if (nearInteractBtn) nearInteractBtn.hidden = true;
      if (touchInteractBtn) touchInteractBtn.hidden = true;
      const st = raid.state;
      const wInfo = raid.getWeaponInfo();
      const inv = raid.getInventorySummary();
      const totalVal = inv.bagValue + inv.safeValue;

      if (fpsWaveEl) fpsWaveEl.textContent = st.chapterLabel.split(' ')[0];
      if (fpsScoreEl) fpsScoreEl.textContent = '—';
      if (fpsKillsEl) fpsKillsEl.textContent = String(st.kills);
      if (fpsHeadshotsEl) fpsHeadshotsEl.textContent = `${totalVal}`;
      if (fpsStreakEl) fpsStreakEl.textContent = `${inv.backpack.length}/${inv.maxBagSlots}`;
      if (fpsAliveEl && campus.life) fpsAliveEl.textContent = String(campus.life.getAliveZombieCount());
      if (fpsHpText) fpsHpText.textContent = `${Math.ceil(st.hp)} / ${st.maxHp}`;
      if (fpsHpFill) fpsHpFill.style.width = `${Math.max(0, (st.hp / st.maxHp) * 100).toFixed(1)}%`;
      if (fpsShieldBoxEl) {
        const showShield = st.shield > 0;
        fpsShieldBoxEl.hidden = !showShield;
        if (showShield && fpsShieldTextEl && fpsShieldFillEl) {
          fpsShieldTextEl.textContent = `${Math.ceil(st.shield)} / ${st.maxShield}`;
          fpsShieldFillEl.style.width = `${Math.min(100, (st.shield / Math.max(1, st.maxShield)) * 100).toFixed(1)}%`;
        }
      }
      if (fpsTacticalEl) fpsTacticalEl.textContent = `震爆 ×${st.tacticalCharges}`;
      if (touchTacticalBtn) touchTacticalBtn.textContent = `震爆 ×${st.tacticalCharges}`;
      if (bagSummaryEl) bagSummaryEl.textContent = `背包 ${inv.backpack.length}/${inv.maxBagSlots}`;

      const bossState = campus.life?.getBossState?.();
      if (fpsBossBarEl) {
        fpsBossBarEl.hidden = !bossState;
        if (bossState) {
          if (fpsBossNameEl) fpsBossNameEl.textContent = bossState.name;
          if (fpsBossHpTextEl) fpsBossHpTextEl.textContent = `${Math.ceil(bossState.hp)} / ${bossState.maxHp}`;
          if (fpsBossHpFillEl) fpsBossHpFillEl.style.width = `${Math.max(0, (bossState.hp / bossState.maxHp) * 100).toFixed(1)}%`;
        }
      }

      if (fpsWeaponNameEl) fpsWeaponNameEl.textContent = wInfo.name;
      if (fpsAmmoEl) fpsAmmoEl.textContent = wInfo.unlimited ? '无限耐力' : st.reloading ? '换弹中…' : `${wInfo.ammo} / ${wInfo.reserve}`;
      if (fpsReloadHintEl) fpsReloadHintEl.hidden = wInfo.unlimited;
      if (fpsCrosshairEl) fpsCrosshairEl.style.setProperty('--spread', `${wInfo.crossSpread}px`);
      if (fpsWeaponBar) {
        for (const btn of fpsWeaponBar.children) {
          btn.classList.toggle('激活', btn.dataset.weapon === wInfo.id);
        }
      }

      if (fpsMissionTitleEl) fpsMissionTitleEl.textContent = `${st.chapterLabel} · ${inv.hasKeycard ? '已持门禁卡' : '搜刮物资中'}`;
      if (fpsMissionValEl) {
        if (st.timeLimitSec !== null) {
          const rem = Math.max(0, Math.ceil(st.timeLimitSec - st.elapsedRunSec));
          fpsMissionValEl.textContent = `剩余 ${Math.floor(rem / 60)}:${String(rem % 60).padStart(2, '0')}`;
        } else {
          fpsMissionValEl.textContent = `已用 ${Math.round(st.elapsedRunSec)}s`;
        }
      }
      if (fpsMissionFillEl) {
        const pct = st.timeLimitSec !== null ? Math.max(0, ((st.timeLimitSec - st.elapsedRunSec) / st.timeLimitSec) * 100) : 100;
        fpsMissionFillEl.style.width = `${pct.toFixed(1)}%`;
        fpsMissionFillEl.style.background = st.stormTriggered ? '#ef4444' : '#38bdf8';
      }
      if (fpsMissionHintEl) {
        fpsMissionHintEl.textContent = `负重 ${inv.totalWeight}kg (${Math.round(inv.speedMult * 100)}%速) · 背包 ${inv.bagValue} / 安全格 ${inv.safeValue} 学分`;
      }

      if (raidCastBoxEl) {
        if (st.activeExtract) {
          raidCastBoxEl.hidden = false;
          if (raidCastTitleEl) raidCastTitleEl.textContent = st.activeExtract.lockedMsg || `正在撤离：${st.activeExtract.name}`;
          const pct = st.activeExtract.lockedMsg ? 0 : Math.min(100, (st.activeExtract.progress / st.activeExtract.target) * 100);
          if (raidCastValEl) raidCastValEl.textContent = st.activeExtract.lockedMsg ? '条件未满足' : `${st.activeExtract.progress.toFixed(1)}s / ${st.activeExtract.target}s`;
          if (raidCastFillEl) raidCastFillEl.style.width = `${pct.toFixed(1)}%`;
        } else if (st.activeBox) {
          raidCastBoxEl.hidden = false;
          if (raidCastTitleEl) raidCastTitleEl.textContent = `正在搜刮：${st.activeBox.name}`;
          const pct = Math.min(100, (st.activeBox.progress / st.activeBox.duration) * 100);
          if (raidCastValEl) raidCastValEl.textContent = `${Math.round(pct)}%`;
          if (raidCastFillEl) raidCastFillEl.style.width = `${pct.toFixed(1)}%`;
        } else {
          raidCastBoxEl.hidden = true;
        }
      }

      if (fpsBannerEl) {
        fpsBannerEl.hidden = st.bannerTimer <= 0 || !st.bannerText;
        if (!fpsBannerEl.hidden) fpsBannerEl.textContent = st.bannerText;
      }
      if (fpsRedCurtain) fpsRedCurtain.style.opacity = st.damageFlash.toFixed(2);
      if (fpsHitmarker) {
        fpsHitmarker.hidden = st.hitmarkerTimer <= 0;
        fpsHitmarker.classList.toggle('暴击', st.hitmarkerCritical);
      }
      if (fpsEndlessBtn) fpsEndlessBtn.hidden = true;
      if (fpsGameOverEl) {
        const lost = st.finished && !st.victory;
        fpsGameOverEl.hidden = !lost;
        if (lost && fpsOverStats && st.lastResult) {
          const r = st.lastResult;
          fpsOverStats.textContent = `${r.reason} 带出安全格 ${r.earnedCredits} 学分 · 损失背包 ${r.lostCredits} 学分（当前总额 ${r.totalCredits}）`;
        }
      }
      if (fpsVictoryEl) {
        const won = st.finished && st.victory;
        fpsVictoryEl.hidden = !won;
        if (won && fpsVictoryTitle && fpsVictoryStats && st.lastResult) {
          const r = st.lastResult;
          fpsVictoryTitle.textContent = `${r.chapterLabel} · 撤离成功！`;
          fpsVictoryStats.textContent = `${r.reason} 携带 ${r.keptCount} 件物资，本局入账 +${r.earnedCredits} 学分（累计 ${r.totalCredits} 学分 · 耗时 ${r.elapsedSec}s）`;
        }
      }
      return;
    }
    if (fpsEndlessBtn) fpsEndlessBtn.hidden = false;
    if (controls.getMode() === 'fps' && fps) {
      if (questGuideBtn) questGuideBtn.hidden = true;
      if (nearInteractBtn) nearInteractBtn.hidden = true;
      if (touchInteractBtn) touchInteractBtn.hidden = true;
      const st = fps.state;
      const wInfo = fps.getWeaponInfo();
      const m = st.mission;

      if (fpsWaveEl) fpsWaveEl.textContent = `第 ${st.tier} 档`;
      if (fpsScoreEl) fpsScoreEl.textContent = Number.isFinite(st.scoreCap) ? `${st.score} / ${st.scoreCap}` : String(st.score);
      if (fpsKillsEl) fpsKillsEl.textContent = String(st.kills);
      if (fpsHeadshotsEl) fpsHeadshotsEl.textContent = String(st.headshots);
      if (fpsStreakEl) fpsStreakEl.textContent = st.killStreak > 1 ? `x${st.killStreak}` : String(st.killStreak);
      if (fpsAliveEl && campus.life) fpsAliveEl.textContent = String(campus.life.getAliveZombieCount());
      if (fpsHpText) fpsHpText.textContent = `${Math.ceil(st.hp)} / ${st.maxHp}`;
      if (fpsHpFill) fpsHpFill.style.width = `${Math.max(0, (st.hp / st.maxHp) * 100).toFixed(1)}%`;
      if (fpsShieldBoxEl) {
        const showShield = st.shield > 0;
        fpsShieldBoxEl.hidden = !showShield;
        if (showShield && fpsShieldTextEl && fpsShieldFillEl) {
          fpsShieldTextEl.textContent = `${Math.ceil(st.shield)} / ${st.maxShield}`;
          fpsShieldFillEl.style.width = `${Math.min(100, (st.shield / Math.max(1, st.maxShield)) * 100).toFixed(1)}%`;
        }
      }
      if (fpsTacticalEl) fpsTacticalEl.textContent = `震爆 ×${st.tacticalCharges}`;
      if (touchTacticalBtn) touchTacticalBtn.textContent = `震爆 ×${st.tacticalCharges}`;

      const bossState = campus.life?.getBossState?.();
      if (fpsBossBarEl) {
        fpsBossBarEl.hidden = !bossState;
        if (bossState) {
          if (fpsBossNameEl) fpsBossNameEl.textContent = bossState.name;
          if (fpsBossHpTextEl) fpsBossHpTextEl.textContent = `${Math.ceil(bossState.hp)} / ${bossState.maxHp}`;
          if (fpsBossHpFillEl) fpsBossHpFillEl.style.width = `${Math.max(0, (bossState.hp / bossState.maxHp) * 100).toFixed(1)}%`;
        }
      }

      if (fpsWeaponNameEl) fpsWeaponNameEl.textContent = wInfo.name;
      if (fpsAmmoEl) {
        if (wInfo.unlimited) fpsAmmoEl.textContent = '无限耐力';
        else fpsAmmoEl.textContent = st.reloading ? '换弹中…' : `${wInfo.ammo} / ${wInfo.reserve}`;
      }
      if (fpsReloadHintEl) fpsReloadHintEl.hidden = wInfo.unlimited;
      if (fpsCrosshairEl) fpsCrosshairEl.style.setProperty('--spread', `${wInfo.crossSpread}px`);
      if (fpsWeaponBar) {
        for (const btn of fpsWeaponBar.children) {
          btn.classList.toggle('激活', btn.dataset.weapon === wInfo.id);
        }
      }

      if (fpsMissionTitleEl) fpsMissionTitleEl.textContent = m.title;
      if (fpsMissionHintEl) {
        if (m.awaitingBoss) {
          fpsMissionHintEl.textContent = '首领拦截：请先讨伐「变异重装督察」再完成撤离！';
        } else if (m.contested) {
          fpsMissionHintEl.textContent = `据点受阻（圈内 ${m.contestedCount} 只感染者），清理后继续推进！`;
        } else {
          fpsMissionHintEl.textContent = m.zoneX !== null && !m.insideZone
            ? `未进入目标圈：${m.hint}`
            : m.hint;
        }
      }
      if (fpsMissionValEl) {
        if (m.stageType === 'endless') fpsMissionValEl.textContent = `最高连杀 x${st.maxStreak}`;
        else if (m.stageType === 'eliminate') fpsMissionValEl.textContent = `${Math.min(m.target, m.progress)} / ${m.target}`;
        else if (m.stageType === 'collect') fpsMissionValEl.textContent = `${m.progress} / ${m.target} 份`;
        else fpsMissionValEl.textContent = `${m.progress.toFixed(1)}s / ${m.target}s`;
      }
      if (fpsMissionFillEl) {
        const pct = m.target > 0 ? Math.min(100, (m.progress / m.target) * 100) : 100;
        fpsMissionFillEl.style.width = `${pct.toFixed(1)}%`;
        fpsMissionFillEl.style.background = m.color === '#22c55e' ? '#5ca37d' : '#d9823b';
      }

      if (fpsBannerEl) {
        fpsBannerEl.hidden = st.bannerTimer <= 0 || !st.bannerText;
        if (!fpsBannerEl.hidden) fpsBannerEl.textContent = st.bannerText;
      }

      if (fpsBuffsEl) {
        const sig = st.activeUpgrades.map((u) => u.id).join(',');
        if (sig !== renderedUpgradeSig) {
          renderedUpgradeSig = sig;
          const counts = new Map();
          for (const u of st.activeUpgrades) {
            counts.set(u.badge, (counts.get(u.badge) || 0) + 1);
          }
          fpsBuffsEl.replaceChildren();
          for (const [badge, cnt] of counts.entries()) {
            const chip = document.createElement('span');
            chip.className = 'FPS增益徽章';
            chip.textContent = cnt > 1 ? `${badge}×${cnt}` : badge;
            fpsBuffsEl.appendChild(chip);
          }
          fpsBuffsEl.hidden = counts.size === 0;
        }
      }

      if (fpsUpgradeModal && fpsUpgradeList) {
        if (st.pendingChoices) {
          if (renderedChoicesRef !== st.pendingChoices) {
            renderedChoicesRef = st.pendingChoices;
            fpsUpgradeList.replaceChildren();
            st.pendingChoices.forEach((choice, idx) => {
              const btn = document.createElement('button');
              btn.type = 'button';
              btn.className = '强化卡片';
              btn.innerHTML = `<div class="强化卡顶"><span class="强化卡徽章">${choice.badge}</span><span>按 ${idx + 1} 或点击</span></div><strong>${choice.title}</strong><span class="强化描述">${choice.desc}</span>`;
              btn.addEventListener('click', () => fps.applyUpgrade(choice.id));
              fpsUpgradeList.appendChild(btn);
            });
          }
          fpsUpgradeModal.hidden = false;
        } else {
          renderedChoicesRef = null;
          fpsUpgradeModal.hidden = true;
        }
      }

      if (fpsRedCurtain) fpsRedCurtain.style.opacity = st.damageFlash.toFixed(2);
      if (fpsHitmarker) {
        fpsHitmarker.hidden = st.hitmarkerTimer <= 0;
        fpsHitmarker.classList.toggle('暴击', st.hitmarkerCritical);
      }
      if (fpsGameOverEl) {
        fpsGameOverEl.hidden = !st.gameOver;
        if (st.gameOver && fpsOverStats) {
          const settled = settleScore(st.score, false);
          fpsOverStats.textContent = `评级 ${st.lastGrade}｜第 ${st.tier} 档 · 本局战功 ${st.score}（阵亡结算 ${settled}）· 消灭 ${st.kills} 只（爆头 ${st.headshots}，最高连杀 x${st.maxStreak}）· 历史最高 ${getBestScore()}`;
        }
      }
      if (fpsVictoryEl) {
        fpsVictoryEl.hidden = !st.victory;
        if (st.victory && fpsVictoryStats) {
          fpsVictoryStats.textContent = `评级 ${st.lastGrade} 级｜第 ${st.tier} 档 · 本局战功 ${st.score} · 用时 ${Math.round(st.elapsedRunSec)} 秒撤离！消灭 ${st.kills} 只丧尸 · 爆头 ${st.headshots} · 连杀 x${st.maxStreak} · 历史最高 ${getBestScore()}`;
        }
      }
      return;
    }

    const pPos = controls.getPlayerPos();
    if (pPos) {
      checkEggTrigger(null, pPos);
      let changed = false;
      for (const item of journalLandmarks) {
        const dist = Math.hypot(pPos.x - item.center.x, pPos.z - item.center.z);
        const triggerDist = item.kind === 'building' ? Math.max(18, (item.span || 30) * 0.45) : 14;
        if (dist <= triggerDist) {
          if (triggerQuestEvent({ type: 'visit', name: item.name, kind: item.kind })) changed = true;
          if (unlockedLandmarks.has(item.id)) continue;
          unlockJournalTarget(item);
          changed = true;
        }
      }
      if (changed) renderJournal();
    }

    // 活动委托实时导引条 + 3D 地面光柱更新
    const activeQ = campus.life?.getQuests?.().find((q) => q.status === 'active');
    activeQuestAnchor = activeQ ? findMetaByName(activeQ.targetAnchor) : null;
    if (activeQ && activeQuestAnchor?.center) {
      campus.life.setQuestTargetPos?.(activeQuestAnchor.center);
      const refPos = pPos || sceneApi.camera.position;
      const dx = activeQuestAnchor.center.x - refPos.x;
      const dz = activeQuestAnchor.center.z - refPos.z;
      const distM = Math.round(Math.hypot(dx, dz));
      const dirTxt = controls.getMode() === 'walk'
        ? ` · ${relativeDirectionText(dx, dz, controls.getYaw())}`
        : '';
      if (questGuideBtn) {
        questGuideBtn.textContent = `委托导引：${activeQ.targetHint}（${distM}m${dirTxt}）`;
        questGuideBtn.hidden = Boolean(toastEl && !toastEl.hidden);
      }
    } else {
      campus.life?.setQuestTargetPos?.(null);
      if (questGuideBtn) questGuideBtn.hidden = true;
    }

    // 扬州特色电瓶车仪表与保卫处巡查星级 HUD 更新
    const ebState = ebikes?.getState?.();
    if (wantedBarEl && wantedStarsEl) {
      const showWanted = Boolean(ebState && ebState.wantedStars > 0 && !isCombat());
      wantedBarEl.hidden = !showWanted;
      if (showWanted) {
        wantedStarsEl.textContent = '★'.repeat(ebState.wantedStars) + '☆'.repeat(3 - ebState.wantedStars);
        wantedBarEl.classList.toggle('避险闪烁', Boolean(ebState.evading));
      }
    }
    if (ebikeHudEl) {
      const showDash = Boolean(ebState?.riding && controls.getMode() === 'walk');
      ebikeHudEl.hidden = !showDash;
      if (showDash) {
        if (ebikeSpeedEl) ebikeSpeedEl.textContent = String(ebState.speedKmh);
        if (ebikeBoostFillEl) {
          const pct = Math.min(100, Math.round((ebState.speedKmh / 74) * 100));
          ebikeBoostFillEl.style.width = `${pct}%`;
        }
        if (ebikeRadioBtn) ebikeRadioBtn.textContent = ebState.radioName;
        if (ebikeRaceBtn) ebikeRaceBtn.textContent = ebState.raceActive ? '退出竞速' : '竞速 [G]';
        if (ebikeRaceInfoEl) {
          ebikeRaceInfoEl.hidden = !ebState.raceActive;
          if (ebState.raceActive) {
            ebikeRaceInfoEl.textContent = ebState.raceCountdown > 0
              ? `倒计时 ${ebState.raceCountdown}s`
              : `点 ${ebState.raceCpIndex + 1}/${ebState.raceCpTotal} · ${ebState.raceElapsed.toFixed(1)}s`;
          }
        }
      }
    }

    // 极端气候演练实时进度条刷新
    const extDemo = getExtremeDemo?.();
    if (extDemo?.isActive?.() && extremeHudProg) {
      const st = extDemo.getState();
      extremeHudProg.style.width = `${Math.round((st.progress || 0) * 100)}%`;
    }

    // 人视漫步近身 [E] / [F] 交互检测
    if (controls.getMode() === 'walk' && pPos && !ebState?.riding) {
      activeNearTarget = findNearestInteractable(pPos);
      if (nearInteractBtn) {
        nearInteractBtn.hidden = !activeNearTarget;
        if (activeNearTarget) nearInteractBtn.textContent = activeNearTarget.label;
      }
      if (touchInteractBtn) {
        touchInteractBtn.hidden = !activeNearTarget;
        if (activeNearTarget) touchInteractBtn.textContent = '互动';
      }
    } else {
      activeNearTarget = null;
      if (nearInteractBtn) nearInteractBtn.hidden = true;
      if (touchInteractBtn) touchInteractBtn.hidden = true;
    }
  }

  return {
    updateHUD,
    updateFPSFrame,
    selectMeta,
    recordFpsResult,
    showToast,
    syncSystemTime,
    syncAtmosphereChip,
    startExtremeDemoById,
    applyAppMode,
    openDawnPrepModal: () => {
      setDawnPrepOpen(true);
    },
    startDelivery: startDeliveryMode,
    startRescue: startRescueMode,
    startFps: startFpsMode,
    openHub: (tab = 'today') => activityHub?.openHub?.(tab),
    renderDeliveryHud: (st) => activityHub?.renderDeliveryHud?.(st),
    renderRescueHud: (st) => activityHub?.renderRescueHud?.(st),
    updateActivityBeacons: (elapsed, cam) => activityHub?.updateBeacons?.(elapsed, cam),
    syncModeUi: (mode) => {
      syncModeButtons(mode);
      syncTouchVisibility(mode);
    },
    onPlazaLanded: () => {
      syncModeButtons('walk');
      syncTouchVisibility('walk');
      try {
        if (!window.localStorage.getItem(PLAZA_HINT_SEEN_KEY)) {
          window.localStorage.setItem(PLAZA_HINT_SEEN_KEY, '1');
          showToast('WASD 漫步 · 左键拖拽转视角 · 按 F 骑电瓶车 · 按 P 打开玩法总览', 4500);
        }
      } catch {
        showToast('WASD 漫步 · 左键拖拽转视角 · 按 F 骑电瓶车 · 按 P 打开玩法总览', 4500);
      }
    },
    preloadDeferred: () => {
      ensureCollegeGameModal();
    },
  };
}
