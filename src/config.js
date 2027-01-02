// 全局配置：坐标原点、1:1 对照官方 2.5D 地图校准的配色、光照时段、经典视角与分类。
// 坐标系：+X 向东，+Z 向南，+Y 向上，单位为米。
// 场景中允许扬州特色校园两轮电瓶车（骑行与停放），禁止四轮汽车及地图装饰人物插画。

// 严格对照官方 2.5D 仿真三维底图与 101 张官方实景照片校准的建筑色彩方案
export const BUILDING_PALETTES = {
  historic_grand: {
    wall: '#cbc3b5',
    accent: '#a39887',
    trim: '#dcd7cd',
    roof: '#914635',
    plinth: '#78726a',
    windowTint: '#23313d',
    windowLit: '#ffdfa0',
  },
  grey_red_roof: {
    wall: '#525860',
    accent: '#3e444b',
    trim: '#cacfd4',
    roof: '#8f4433',
    plinth: '#40464c',
    windowTint: '#1c2834',
    windowLit: '#ffde9e',
  },
  historic: {
    wall: '#c5bfb4',
    accent: '#8d877d',
    trim: '#dad6cd',
    roof: '#914635',
    plinth: '#757068',
    windowTint: '#263442',
    windowLit: '#ffe2a8',
  },
  grey_brick: {
    wall: '#4e545b',
    accent: '#3a4046',
    trim: '#d0d4d8',
    roof: '#353c44',
    plinth: '#3d4349',
    windowTint: '#1c2834',
    windowLit: '#ffde9e',
  },
  crimson_historic: {
    wall: '#963e37',
    accent: '#7d312b',
    trim: '#dcd8d0',
    roof: '#424950',
    plinth: '#746e68',
    windowTint: '#1e2c38',
    windowLit: '#ffe2a6',
  },
  jiangnan_white: {
    wall: '#d8d5ce',
    accent: '#c2beb5',
    trim: '#e4e2dc',
    roof: '#343b43',
    plinth: '#78746d',
    windowTint: '#223240',
    windowLit: '#ffe6b0',
  },
  library: {
    wall: '#cfd3d6',
    accent: '#b8bec3',
    trim: '#dfe2e5',
    roof: '#59636c',
    plinth: '#7c8186',
    windowTint: '#25384a',
    windowLit: '#fff0bd',
  },
  taupe_modern: {
    wall: '#a8a096',
    accent: '#8f877d',
    trim: '#d5d1c8',
    roof: '#6c6862',
    plinth: '#68635e',
    windowTint: '#22303c',
    windowLit: '#ffe2a8',
  },
  modern_cream: {
    wall: '#d5cfc2',
    accent: '#bfb7a6',
    trim: '#e2dfd7',
    roof: '#5a626b',
    plinth: '#7c7870',
    windowTint: '#243646',
    windowLit: '#ffebb8',
  },
  academic: {
    wall: '#d2d3cf',
    accent: '#985540',
    trim: '#dfe0dd',
    roof: '#8b4a38',
    plinth: '#7c7b76',
    windowTint: '#263848',
    windowLit: '#ffe6ae',
  },
  dorm: {
    wall: '#d4cdc1',
    accent: '#b3a592',
    trim: '#e1ddd6',
    roof: '#4b535c',
    plinth: '#7a756d',
    windowTint: '#273848',
    windowLit: '#ffde99',
  },
  dorm_gold: {
    wall: '#cfc08e',
    accent: '#b8a26a',
    trim: '#dfd9c7',
    roof: '#495059',
    plinth: '#7c7564',
    windowTint: '#273644',
    windowLit: '#ffe2a0',
  },
  dorm_warm: {
    wall: '#c8a58b',
    accent: '#af8466',
    trim: '#ded4cb',
    roof: '#4a5159',
    plinth: '#7a6c63',
    windowTint: '#263542',
    windowLit: '#ffde99',
  },
  dorm_shouxi: {
    wall: '#d2c9b8',
    accent: '#b4b0a8',
    trim: '#dedad2',
    roof: '#786251',
    plinth: '#78736c',
    windowTint: '#273848',
    windowLit: '#ffe0a2',
  },
  dorm_faculty_flat: {
    wall: '#d3cfc6',
    accent: '#b8b4ab',
    trim: '#dfddd7',
    roof: '#828588',
    plinth: '#76746e',
    windowTint: '#283846',
    windowLit: '#ffe0a2',
  },
  cream_euro: {
    wall: '#d4c8a4',
    accent: '#b9a879',
    trim: '#e2dccb',
    roof: '#3f464f',
    plinth: '#7a7363',
    windowTint: '#243442',
    windowLit: '#ffe2a4',
  },
  canteen: {
    wall: '#d4cfc5',
    accent: '#a96c4d',
    trim: '#e0ddd7',
    roof: '#525f6d',
    plinth: '#7a756d',
    windowTint: '#2c4252',
    windowLit: '#ffe7b3',
  },
  sports: {
    wall: '#cfd4d8',
    accent: '#8a3f36',
    trim: '#dfe3e6',
    roof: '#4a5c6e',
    plinth: '#6f777f',
    windowTint: '#243a4c',
    windowLit: '#e3f4ff',
  },
  modern: {
    wall: '#d6dade',
    accent: '#4a6274',
    trim: '#e3e6e8',
    roof: '#525f6b',
    plinth: '#747a80',
    windowTint: '#233c50',
    windowLit: '#ffebb8',
  },
  brick_modern: {
    wall: '#c76450',
    accent: '#a24a39',
    trim: '#f6f3ec',
    roof: '#4b5563',
    plinth: '#7f7870',
    windowTint: '#2b3e50',
    windowLit: '#ffe3a6',
  },
  slate_modern: {
    wall: '#d8e0e6',
    accent: '#3e5c76',
    trim: '#eef3f6',
    roof: '#3a4a58',
    plinth: '#6e7680',
    windowTint: '#243c52',
    windowLit: '#dff4ff',
  },
  warm_campus: {
    wall: '#f0dec4',
    accent: '#c98856',
    trim: '#faf6ee',
    roof: '#6d5044',
    plinth: '#8a8278',
    windowTint: '#384c5e',
    windowLit: '#ffe7b3',
  },
};

// 五个时段的大气、天空云层、水体、IBL 环境光与后处理配置（风格 C：融合精致模型风）
export const SEASON_PRESETS = {
  spring: {
    label: '春季',
    toast: '春季 · 烟花三月（樱花垂柳与花瓣飘落）',
    skyTopTint: '#488ed4',
    skyMidTint: '#a6d6ee',
    horizonTint: '#f7eee8',
    fogTint: '#e6f0ea',
    sunTint: '#fff5e2',
    hemiSkyTint: '#cce4ff',
    hemiGroundTint: '#5c7c4e',
    gradeTint: '#fffcf8',
    mixStrength: 0.24,
    fogMul: 1.0,
  },
  summer: {
    label: '夏季',
    toast: '夏季 · 绿荫荷风（碧水盛荷与浓荫光影）',
    mixStrength: 0.0,
    fogMul: 1.0,
  },
  autumn: {
    label: '秋季',
    toast: '秋季 · 银杏金风（金杏丹枫与秋叶飘零）',
    skyTopTint: '#2b6cb5',
    skyMidTint: '#8cb8de',
    horizonTint: '#f5e4c8',
    fogTint: '#e6decb',
    sunTint: '#ffdfa6',
    hemiSkyTint: '#bfd8f2',
    hemiGroundTint: '#786c42',
    gradeTint: '#fff7e8',
    mixStrength: 0.30,
    fogMul: 0.96,
  },
  winter: {
    label: '冬季',
    toast: '冬季 · 素净冬韵（落叶枯枝与清冷天光，降雪由天气独立控制）',
    skyTopTint: '#5680ad',
    skyMidTint: '#b0c6dc',
    horizonTint: '#e2eaf1',
    fogTint: '#d8e3ec',
    sunTint: '#f2f7ff',
    hemiSkyTint: '#cfe1f4',
    hemiGroundTint: '#7a7868',
    gradeTint: '#f5f8fc',
    mixStrength: 0.28,
    fogMul: 0.94,
  },
};

// 和平漫游 24 小时连续太阳/月光关键帧（0.0–24.0 循环平滑插值；战斗模式 dawn/apocalypse 独立维持）
export const SOLAR_PRESET_HOURS = {
  predawn: 4.75,
  sunrise: 6.25,
  morning: 9.0,
  noon: 12.5,
  afternoon: 15.5,
  dusk: 18.0,
  night: 20.5,
  midnight: 0.5,
};

export const PEACEFUL_LIGHT_KEYS = Object.keys(SOLAR_PRESET_HOURS);

const SOLAR_KEYFRAMES = [
  {
    hour: 0.0,
    skyTop: '#050a14', skyMid: '#0b1628', skyHorizon: '#162438', fogColor: '#101d30',
    sunColor: '#9ab8dc', sunIntensity: 0.68, hemiSky: '#2b4466', hemiGround: '#111820', hemiIntensity: 0.30,
    fillColor: '#243c5c', fillIntensity: 0.12, envIntensity: 0.62, exposure: 0.98,
    windowEmissive: 1.28, lampGlow: 1.0, wetness: 0.08,
    bloomStrength: 0.34, bloomThreshold: 0.82, vignette: 0.30, gradeTint: '#ddeaff', saturation: 0.88,
    fogScale: [0.72, 2.05], cloudDensity: 0.32, cloudSpeed: 0.72, cloudColor: '#1c2d45', cloudShadowColor: '#08111e',
    waterShallow: '#142838', waterDeep: '#081320',
    starIntensity: 1.0, moonIntensity: 0.92, sunBoost: 0.14, photoMix: 0.0,
  },
  {
    hour: 4.5,
    skyTop: '#0c172c', skyMid: '#1e3150', skyHorizon: '#4e5472', fogColor: '#26334a',
    sunColor: '#b4cae8', sunIntensity: 0.82, hemiSky: '#435c84', hemiGround: '#171f28', hemiIntensity: 0.34,
    fillColor: '#38527a', fillIntensity: 0.13, envIntensity: 0.68, exposure: 1.00,
    windowEmissive: 0.96, lampGlow: 0.86, wetness: 0.14,
    bloomStrength: 0.30, bloomThreshold: 0.86, vignette: 0.26, gradeTint: '#e4edff', saturation: 0.90,
    fogScale: [0.76, 2.15], cloudDensity: 0.38, cloudSpeed: 0.78, cloudColor: '#4e5b78', cloudShadowColor: '#182338',
    waterShallow: '#1d3648', waterDeep: '#0d1c2b',
    starIntensity: 0.42, moonIntensity: 0.45, sunBoost: 0.24, photoMix: 0.0,
  },
  {
    hour: 6.1,
    skyTop: '#2d5894', skyMid: '#8e89a8', skyHorizon: '#efb07e', fogColor: '#c9a89a',
    sunColor: '#ffbc82', sunIntensity: 2.55, hemiSky: '#b4a6c8', hemiGround: '#404238', hemiIntensity: 0.40,
    fillColor: '#8e98be', fillIntensity: 0.14, envIntensity: 0.76, exposure: 1.02,
    windowEmissive: 0.22, lampGlow: 0.16, wetness: 0.14,
    bloomStrength: 0.22, bloomThreshold: 1.00, vignette: 0.18, gradeTint: '#fff4e8', saturation: 0.95,
    fogScale: [0.88, 2.40], cloudDensity: 0.44, cloudSpeed: 0.82, cloudColor: '#ffd7b0', cloudShadowColor: '#7e7c9e',
    waterShallow: '#4d6970', waterDeep: '#2a434d',
    starIntensity: 0.0, moonIntensity: 0.0, sunBoost: 1.08, photoMix: 0.48,
  },
  {
    hour: 9.0,
    skyTop: '#4e84b8', skyMid: '#a2c6de', skyHorizon: '#e4e8e4', fogColor: '#d6e6f2',
    sunColor: '#ffeed6', sunIntensity: 3.35, hemiSky: '#b8d6f0', hemiGround: '#506044', hemiIntensity: 0.46,
    fillColor: '#8eb4d8', fillIntensity: 0.16, envIntensity: 0.74, exposure: 1.03,
    windowEmissive: 0.02, lampGlow: 0.0, wetness: 0.10,
    bloomStrength: 0.15, bloomThreshold: 1.12, vignette: 0.14, gradeTint: '#fbfdff', saturation: 0.97,
    fogScale: [1.02, 2.75], cloudDensity: 0.42, cloudSpeed: 0.85, cloudColor: '#fffbf2', cloudShadowColor: '#9ab4cf',
    waterShallow: '#5e7a7a', waterDeep: '#3a555b',
    starIntensity: 0.0, moonIntensity: 0.0, sunBoost: 1.0, photoMix: 0.94,
  },
  {
    hour: 12.5,
    skyTop: '#346cb3', skyMid: '#8ab8dc', skyHorizon: '#dce6ec', fogColor: '#d2e4f2',
    sunColor: '#fff5e6', sunIntensity: 3.85, hemiSky: '#b6d8f6', hemiGround: '#4d5e42', hemiIntensity: 0.48,
    fillColor: '#8cb2da', fillIntensity: 0.18, envIntensity: 0.82, exposure: 1.05,
    windowEmissive: 0.02, lampGlow: 0.0, wetness: 0.0,
    bloomStrength: 0.14, bloomThreshold: 1.14, vignette: 0.12, gradeTint: '#ffffff', saturation: 0.99,
    fogScale: [1.12, 3.00], cloudDensity: 0.44, cloudSpeed: 0.95, cloudColor: '#ffffff', cloudShadowColor: '#92b0d2',
    waterShallow: '#5a7a7c', waterDeep: '#345259',
    starIntensity: 0.0, moonIntensity: 0.0, sunBoost: 1.0, photoMix: 0.94,
  },
  {
    hour: 15.5,
    skyTop: '#4a7cb4', skyMid: '#96bad8', skyHorizon: '#dce3e8', fogColor: '#cfe2f4',
    sunColor: '#ffe7c4', sunIntensity: 3.65, hemiSky: '#a8cef2', hemiGround: '#4a5a3e', hemiIntensity: 0.44,
    fillColor: '#84a8d2', fillIntensity: 0.16, envIntensity: 0.80, exposure: 1.04,
    windowEmissive: 0.04, lampGlow: 0.0, wetness: 0.0,
    bloomStrength: 0.15, bloomThreshold: 1.12, vignette: 0.14, gradeTint: '#fffcf7', saturation: 0.98,
    fogScale: [1.05, 2.85], cloudDensity: 0.48, cloudSpeed: 1.0, cloudColor: '#ffffff', cloudShadowColor: '#8ba9cc',
    waterShallow: '#587474', waterDeep: '#354f54',
    starIntensity: 0.0, moonIntensity: 0.0, sunBoost: 1.0, photoMix: 0.94,
  },
  {
    hour: 18.0,
    skyTop: '#162140', skyMid: '#5d4468', skyHorizon: '#e48c58', fogColor: '#665464',
    sunColor: '#ff9650', sunIntensity: 2.80, hemiSky: '#707eb4', hemiGround: '#1e242c', hemiIntensity: 0.29,
    fillColor: '#546fa2', fillIntensity: 0.09, envIntensity: 0.82, exposure: 1.02,
    windowEmissive: 1.18, lampGlow: 0.95, wetness: 0.16,
    bloomStrength: 0.28, bloomThreshold: 0.90, vignette: 0.24, gradeTint: '#ffeedc', saturation: 0.90,
    fogScale: [0.74, 2.05], cloudDensity: 0.54, cloudSpeed: 0.75, cloudColor: '#ffc88e', cloudShadowColor: '#524468',
    waterShallow: '#284554', waterDeep: '#122232',
    starIntensity: 0.08, moonIntensity: 0.0, sunBoost: 1.12, photoMix: 0.84,
  },
  {
    hour: 19.3,
    skyTop: '#0b1630', skyMid: '#223152', skyHorizon: '#4f4864', fogColor: '#242f46',
    sunColor: '#9eb4d8', sunIntensity: 0.92, hemiSky: '#425880', hemiGround: '#161e26', hemiIntensity: 0.32,
    fillColor: '#344d76', fillIntensity: 0.12, envIntensity: 0.70, exposure: 1.00,
    windowEmissive: 1.34, lampGlow: 1.0, wetness: 0.12,
    bloomStrength: 0.32, bloomThreshold: 0.84, vignette: 0.26, gradeTint: '#e6eeff', saturation: 0.90,
    fogScale: [0.74, 2.05], cloudDensity: 0.40, cloudSpeed: 0.72, cloudColor: '#4a5a7e', cloudShadowColor: '#162036',
    waterShallow: '#1b3144', waterDeep: '#0c1a2a',
    starIntensity: 0.62, moonIntensity: 0.58, sunBoost: 0.22, photoMix: 0.0,
  },
  {
    hour: 21.0,
    skyTop: '#071020', skyMid: '#102038', skyHorizon: '#1e3148', fogColor: '#152438',
    sunColor: '#a2bfe0', sunIntensity: 0.80, hemiSky: '#324b6e', hemiGround: '#131b24', hemiIntensity: 0.31,
    fillColor: '#294262', fillIntensity: 0.12, envIntensity: 0.66, exposure: 0.99,
    windowEmissive: 1.32, lampGlow: 1.0, wetness: 0.08,
    bloomStrength: 0.34, bloomThreshold: 0.82, vignette: 0.28, gradeTint: '#e0ecff', saturation: 0.89,
    fogScale: [0.72, 2.05], cloudDensity: 0.34, cloudSpeed: 0.70, cloudColor: '#223652', cloudShadowColor: '#0b1524',
    waterShallow: '#162b3c', waterDeep: '#091522',
    starIntensity: 0.92, moonIntensity: 0.88, sunBoost: 0.16, photoMix: 0.0,
  },
];

function hexToRgb(hex) {
  const n = parseInt(String(hex || '#ffffff').replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function lerpHex(a, b, t) {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}
function lerpNum(a, b, t) {
  return a + (b - a) * t;
}

export function normalizeHour(hourFloat) {
  const v = Number(hourFloat);
  if (!Number.isFinite(v)) return 15.5;
  return ((v % 24) + 24) % 24;
}

export function getSolarHour(date = new Date()) {
  const d = date instanceof Date && Number.isFinite(date.getTime()) ? date : new Date();
  return d.getHours() + d.getMinutes() / 60;
}

export function formatHourClock(hourFloat) {
  const h = normalizeHour(hourFloat);
  let totalMin = Math.round(h * 60);
  if (totalMin >= 24 * 60) totalMin = 0;
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function getSolarPhaseMeta(hourFloat) {
  const h = normalizeHour(hourFloat);
  if (h < 4.2) return { key: 'midnight', label: '子夜静谧', shortLabel: '深夜', isNight: true, isLit: true, darkTheme: true };
  if (h < 5.5) return { key: 'predawn', label: '拂晓微明', shortLabel: '拂晓', isNight: true, isLit: true, darkTheme: true };
  if (h < 7.2) return { key: 'sunrise', label: '日出朝霞', shortLabel: '日出', isNight: false, isLit: false, darkTheme: false };
  if (h < 11.0) return { key: 'morning', label: '清朗晨光', shortLabel: '晨光', isNight: false, isLit: false, darkTheme: false };
  if (h < 13.5) return { key: 'noon', label: '正午晴空', shortLabel: '正午', isNight: false, isLit: false, darkTheme: false };
  if (h < 17.0) return { key: 'afternoon', label: '午后暖阳', shortLabel: '暖阳', isNight: false, isLit: false, darkTheme: false };
  if (h < 19.0) return { key: 'dusk', label: '暮色霞光', shortLabel: '霞光', isNight: false, isLit: true, darkTheme: true };
  return { key: 'night', label: '校园夜色', shortLabel: '夜色', isNight: true, isLit: true, darkTheme: true };
}

// 计算扬州纬度（32.4°N）24 小时太阳/月亮方向向量：白天东升南高西落，夜间银月缓行
export function computeSolarOffset(hourFloat) {
  const h = normalizeHour(hourFloat);
  if (h >= 5.5 && h <= 18.5) {
    const t = (h - 5.5) / 13.0; // 0=东出, 0.5=正午偏南, 1=西落
    const x = Math.cos(t * Math.PI) * 430;
    const y = 78 + Math.sin(t * Math.PI) * 332;
    const z = -145 + Math.sin(t * Math.PI * 0.82) * 335;
    return [Math.round(x), Math.round(y), Math.round(z)];
  }
  const nightSpan = 11.0;
  const elapsed = h > 18.5 ? (h - 18.5) : (h + 5.5);
  const nt = Math.max(0, Math.min(1, elapsed / nightSpan));
  const x = Math.cos(nt * Math.PI) * 310;
  const y = 148 + Math.sin(nt * Math.PI) * 185;
  const z = 170 - nt * 290;
  return [Math.round(x), Math.round(y), Math.round(z)];
}

export function evaluateSolarPreset(hourFloat) {
  const h = normalizeHour(hourFloat);
  let a = SOLAR_KEYFRAMES[SOLAR_KEYFRAMES.length - 1];
  let b = SOLAR_KEYFRAMES[0];
  let span = 24 - a.hour + b.hour;
  let dist = h >= a.hour ? (h - a.hour) : (24 - a.hour + h);
  for (let i = 0; i < SOLAR_KEYFRAMES.length - 1; i += 1) {
    if (h >= SOLAR_KEYFRAMES[i].hour && h < SOLAR_KEYFRAMES[i + 1].hour) {
      a = SOLAR_KEYFRAMES[i];
      b = SOLAR_KEYFRAMES[i + 1];
      span = b.hour - a.hour;
      dist = h - a.hour;
      break;
    }
  }
  const rawT = span > 0 ? Math.max(0, Math.min(1, dist / span)) : 0;
  const t = rawT * rawT * (3 - 2 * rawT); // smoothstep 柔和过渡
  const phase = getSolarPhaseMeta(h);
  const envBucket = (h >= 5.8 && h < 11.2)
    ? 'morning'
    : (h >= 11.2 && h < 17.0)
      ? 'afternoon'
      : (h >= 17.0 && h < 19.0)
        ? 'dusk'
        : 'night';
  return {
    label: phase.label,
    shortLabel: phase.shortLabel,
    phaseKey: phase.key,
    hour: h,
    envBucket,
    isNight: phase.isNight,
    isLit: phase.isLit,
    darkTheme: phase.darkTheme,
    skyTop: lerpHex(a.skyTop, b.skyTop, t),
    skyMid: lerpHex(a.skyMid, b.skyMid, t),
    skyHorizon: lerpHex(a.skyHorizon, b.skyHorizon, t),
    fogColor: lerpHex(a.fogColor, b.fogColor, t),
    sunColor: lerpHex(a.sunColor, b.sunColor, t),
    sunIntensity: lerpNum(a.sunIntensity, b.sunIntensity, t),
    sunOffset: computeSolarOffset(h),
    hemiSky: lerpHex(a.hemiSky, b.hemiSky, t),
    hemiGround: lerpHex(a.hemiGround, b.hemiGround, t),
    hemiIntensity: lerpNum(a.hemiIntensity, b.hemiIntensity, t),
    fillColor: lerpHex(a.fillColor, b.fillColor, t),
    fillIntensity: lerpNum(a.fillIntensity, b.fillIntensity, t),
    envIntensity: lerpNum(a.envIntensity, b.envIntensity, t),
    exposure: lerpNum(a.exposure, b.exposure, t),
    windowEmissive: lerpNum(a.windowEmissive, b.windowEmissive, t),
    lampGlow: lerpNum(a.lampGlow, b.lampGlow, t),
    wetness: lerpNum(a.wetness, b.wetness, t),
    rain: false,
    bloomStrength: lerpNum(a.bloomStrength, b.bloomStrength, t),
    bloomThreshold: lerpNum(a.bloomThreshold, b.bloomThreshold, t),
    vignette: lerpNum(a.vignette, b.vignette, t),
    gradeTint: lerpHex(a.gradeTint, b.gradeTint, t),
    saturation: lerpNum(a.saturation, b.saturation, t),
    fogScale: [lerpNum(a.fogScale[0], b.fogScale[0], t), lerpNum(a.fogScale[1], b.fogScale[1], t)],
    cloudDensity: lerpNum(a.cloudDensity, b.cloudDensity, t),
    cloudSpeed: lerpNum(a.cloudSpeed, b.cloudSpeed, t),
    cloudColor: lerpHex(a.cloudColor, b.cloudColor, t),
    cloudShadowColor: lerpHex(a.cloudShadowColor, b.cloudShadowColor, t),
    waterShallow: lerpHex(a.waterShallow, b.waterShallow, t),
    waterDeep: lerpHex(a.waterDeep, b.waterDeep, t),
    starIntensity: lerpNum(a.starIntensity, b.starIntensity, t),
    moonIntensity: lerpNum(a.moonIntensity, b.moonIntensity, t),
    sunBoost: lerpNum(a.sunBoost, b.sunBoost, t),
    photoMix: lerpNum(a.photoMix, b.photoMix, t),
  };
}

export function isValidLightPref(pref) {
  if (pref === 'auto') return true;
  if (Object.prototype.hasOwnProperty.call(SOLAR_PRESET_HOURS, pref)) return true;
  if (typeof pref === 'string' && pref.startsWith('hour:')) {
    const h = Number(pref.slice(5));
    return Number.isFinite(h) && h >= 0 && h < 24;
  }
  return false;
}

export function resolveLightHour(pref, date = new Date()) {
  if (typeof pref === 'string' && pref.startsWith('hour:')) {
    const h = Number(pref.slice(5));
    if (Number.isFinite(h)) return normalizeHour(h);
  }
  if (pref && Object.prototype.hasOwnProperty.call(SOLAR_PRESET_HOURS, pref)) {
    return SOLAR_PRESET_HOURS[pref];
  }
  return getSolarHour(date);
}

export function isPeacefulLitPreset(presetKey, preset = null) {
  if (presetKey === 'dawn' || presetKey === 'apocalypse') return false;
  if (presetKey === 'dusk' || presetKey === 'night' || presetKey === 'midnight' || presetKey === 'predawn') return true;
  return Boolean(preset && (preset.lampGlow ?? 0) >= 0.35);
}

export function isPeacefulNightPreset(presetKey, preset = null) {
  if (presetKey === 'night' || presetKey === 'midnight' || presetKey === 'predawn') return true;
  return Boolean(preset?.isNight);
}

export function getSystemLightKey(date = new Date()) {
  return getSolarPhaseMeta(getSolarHour(date)).key;
}

export function getSystemSeasonKey(date = new Date()) {
  const m = date.getMonth() + 1;
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}

export function resolveLightPref(pref, date = new Date()) {
  return getSolarPhaseMeta(resolveLightHour(pref, date)).key;
}

export function resolveSeasonPref(pref, date = new Date()) {
  if (pref && SEASON_PRESETS[pref]) return pref;
  return getSystemSeasonKey(date);
}

export const WEATHER_PRESETS = {
  clear: {
    label: '晴朗',
    shortLabel: '晴',
    snowTier: 0,
    toast: '天气 · 晴朗微风',
  },
  overcast: {
    label: '阴天',
    shortLabel: '阴',
    snowTier: 0,
    toast: '天气 · 阴云低垂（柔和漫射天光）',
  },
  fog: {
    label: '薄雾',
    shortLabel: '雾',
    snowTier: 0,
    toast: '天气 · 江南薄雾（远景轻烟朦胧）',
  },
  rain: {
    label: '细雨',
    shortLabel: '雨',
    snowTier: 0,
    toast: '天气 · 江南烟雨（湿润路面与湖面涟漪）',
  },
  snow_light: {
    label: '小雪',
    shortLabel: '小雪',
    snowTier: 1,
    toast: '天气 · 轻雪初飘（屋檐薄霜与零星飘雪）',
  },
  snow_moderate: {
    label: '中雪',
    shortLabel: '中雪',
    snowTier: 2,
    toast: '天气 · 中雪纷飞（屋顶与草坪渐披素雪）',
  },
  snow_heavy: {
    label: '大雪',
    shortLabel: '大雪',
    snowTier: 3,
    toast: '天气 · 鹅毛大雪（厚雪覆园与漫天飞雪）',
  },
};

export function resolveWeatherPref(pref) {
  if (pref === 'snow') return 'snow_moderate';
  return pref && WEATHER_PRESETS[pref] ? pref : 'clear';
}

export function isSnowWeather(pref) {
  return (WEATHER_PRESETS[resolveWeatherPref(pref)]?.snowTier || 0) > 0;
}

export function getSnowTier(pref) {
  return WEATHER_PRESETS[resolveWeatherPref(pref)]?.snowTier || 0;
}

export const LIGHTING_PRESETS = {
  predawn: evaluateSolarPreset(SOLAR_PRESET_HOURS.predawn),
  sunrise: evaluateSolarPreset(SOLAR_PRESET_HOURS.sunrise),
  morning: evaluateSolarPreset(SOLAR_PRESET_HOURS.morning),
  noon: evaluateSolarPreset(SOLAR_PRESET_HOURS.noon),
  afternoon: evaluateSolarPreset(SOLAR_PRESET_HOURS.afternoon),
  dusk: evaluateSolarPreset(SOLAR_PRESET_HOURS.dusk),
  night: evaluateSolarPreset(SOLAR_PRESET_HOURS.night),
  midnight: evaluateSolarPreset(SOLAR_PRESET_HOURS.midnight),
  dawn: {
    label: '凌晨潜行',
    skyTop: '#060c16',
    skyMid: '#101f32',
    skyHorizon: '#233b52',
    fogColor: '#122030',
    sunColor: '#9bc4ee',
    sunIntensity: 1.15,
    sunOffset: [215, 148, -190],
    hemiSky: '#3b5878',
    hemiGround: '#131a21',
    hemiIntensity: 0.32,
    fillColor: '#2c4c6b',
    fillIntensity: 0.16,
    envIntensity: 0.92,
    exposure: 1.04,
    windowEmissive: 1.12,
    lampGlow: 1.0,
    wetness: 1.0,
    rain: true,
    bloomStrength: 0.46,
    bloomThreshold: 0.74,
    vignette: 0.36,
    gradeTint: '#e6f2ff',
    saturation: 0.97,
    fogScale: [0.52, 1.78],
    fpFog: [24, 240],
    cloudDensity: 0.72,
    cloudSpeed: 1.45,
    cloudColor: '#253c54',
    cloudShadowColor: '#0b1420',
    waterShallow: '#132d3b',
    waterDeep: '#07131e',
  },
  apocalypse: {
    label: '末日废土',
    skyTop: '#0c0c10',
    skyMid: '#261c1d',
    skyHorizon: '#632e22',
    fogColor: '#261e1d',
    sunColor: '#eb8854',
    sunIntensity: 1.38,
    sunOffset: [-310, 155, 185],
    hemiSky: '#4e4652',
    hemiGround: '#1a1816',
    hemiIntensity: 0.30,
    fillColor: '#483a3c',
    fillIntensity: 0.14,
    envIntensity: 0.76,
    exposure: 1.0,
    windowEmissive: 1.18,
    lampGlow: 0.92,
    wetness: 0.45,
    rain: false,
    bloomStrength: 0.42,
    bloomThreshold: 0.78,
    vignette: 0.40,
    gradeTint: '#ffece0',
    saturation: 0.95,
    fogScale: [0.48, 1.70],
    fpFog: [22, 220],
    cloudDensity: 0.68,
    cloudSpeed: 1.25,
    cloudColor: '#7a4534',
    cloudShadowColor: '#1d1414',
    waterShallow: '#2a2624',
    waterDeep: '#121010',
  },
};

export const CATEGORY_META = {
  图书馆与地标: { color: '#2e7d6f', badge: '地标' },
  教学办公: { color: '#3b6ea5', badge: '教学' },
  宿舍生活: { color: '#b96d49', badge: '生活' },
  运动休闲: { color: '#4c945c', badge: '运动' },
  校门水景: { color: '#368899', badge: '景致' },
  名木古树: { color: '#2b8a4e', badge: '古树' },
  校园萌猫: { color: '#e07b42', badge: '萌猫' },
  校园校宠: { color: '#2e88a6', badge: '校宠' },
  风物彩蛋: { color: '#d4822a', badge: '彩蛋' },
  快速路标: { color: '#2b82a8', badge: '路标' },
};

// 全六校区“人视漫步”默认黄金构图机位（均经真实轮廓避让校验，确保进入即见代表性广场/地标/水景与天空云层）
export const SCENIC_WALK_VIEWS = {
  shouxi: {
    label: '老化学馆前广场望红瓦主楼',
    spawn: [74.5, 145],
    lookAt: [74, 11, 88],
  },
  hehuachi: {
    label: '中心广场望教学主楼与逸夫图书馆',
    spawn: [176, -228],
    lookAt: [194, 18, -118],
  },
  wenhuilu: {
    label: '黛黉苑湖畔望荷池、拱桥与张謇雕塑',
    spawn: [104, 174],
    lookAt: [64, 5.2, 142],
  },
  yangzijin: {
    label: '昭文广场正望昭文图书馆全貌与蓝坡',
    spawn: [294, 246],
    lookAt: [276, 12.5, 160],
  },
  jiangyangbei: {
    label: '南门主轴正望 005新教学楼正立面',
    spawn: [110, 96],
    lookAt: [86, 13, 28],
  },
  jiangyangnan: {
    label: '湖心花园南岸望九曲桥与湖心亭',
    spawn: [-146, 8],
    lookAt: [-126, 5.5, -20],
  },
};

// 默认兜底精选机位（各校区具体机位优先读取 campus.json 中 元信息.预设机位）
export const VIEWPOINTS = [
  {
    id: 'overview',
    name: '全景鸟瞰',
    target: [0, 0, 0],
    position: [240, 360, 420],
  },
];
