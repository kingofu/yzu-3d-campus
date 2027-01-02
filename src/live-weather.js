// 扬州实时天气接入（Open-Meteo，免费无 Key、支持浏览器跨域；数据许可 CC BY 4.0，需署名/注明来源）。
// - 默认开启、可关闭；关闭或 URL 显式指定 ?weather=clear|overcast|rain|fog 时仅走本地手动天气；
// - 10 分钟本地缓存（localStorage），6 秒超时；网络失败自动回退旧缓存或手动天气，不阻断 3D 场景；
// - WMO 天气码映射到现有 3D 天气状态：clear（晴）/ overcast（阴/多云）/ fog（雾）/ rain（雨/毛毛雨/雷雨）/ snow_light（小雪）/ snow_moderate（中雪）/ snow_heavy（大雪）；
//   按真实降雪量级分别映射小雪/中雪/大雪粒子与积雪深度，晴朗或阴天冬季不强制降雪。
export const LIVE_WEATHER_STORAGE_KEY = 'yzu_live_weather_v1';
export const LIVE_WEATHER_TTL_MS = 10 * 60 * 1000;
export const YANGZHOU_COORDS = { lat: 32.393, lon: 119.413, name: '扬州' };
export const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';

const CURRENT_FIELDS = 'temperature_2m,weather_code,cloud_cover,precipitation,visibility,is_day,wind_speed_10m';

const WMO_TEXT = {
  0: '晴', 1: '大致晴朗', 2: '多云', 3: '阴',
  45: '雾', 48: '雾凇',
  51: '毛毛雨', 53: '毛毛雨', 55: '浓毛毛雨', 56: '冻毛毛雨', 57: '冻毛毛雨',
  61: '小雨', 63: '中雨', 65: '大雨', 66: '冻雨', 67: '冻雨',
  71: '小雪', 73: '中雪', 75: '大雪', 77: '米雪',
  80: '阵雨', 81: '阵雨', 82: '强阵雨',
  85: '阵雪', 86: '强阵雪',
  95: '雷阵雨', 96: '雷阵雨伴冰雹', 99: '强雷雨伴冰雹',
};

// WMO 天气码 → 3D 天气预设键与中文文案
export function mapWmoWeather({ weatherCode, cloudCover = 0, visibility = 10000, precipitation = 0 } = {}) {
  const code = Number(weatherCode);
  const cloud = Number.isFinite(Number(cloudCover)) ? Number(cloudCover) : 0;
  const vis = Number.isFinite(Number(visibility)) ? Number(visibility) : 10000;
  const precip = Number.isFinite(Number(precipitation)) ? Number(precipitation) : 0;
  let key = 'clear';
  let label = '晴';
  let snow = false;
  let source = 'wmo';
  if (Number.isFinite(code)) {
    label = WMO_TEXT[Math.round(code)] || `天气码${Math.round(code)}`;
    if (code === 0 || code === 1) key = 'clear';
    else if (code === 2) key = cloud >= 60 ? 'overcast' : 'clear';
    else if (code === 3) key = 'overcast';
    else if (code === 45 || code === 48) key = 'fog';
    else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || (code >= 95 && code <= 99)) key = 'rain';
    else if (code === 71 || code === 77) { key = 'snow_light'; snow = true; }
    else if (code === 73 || code === 85) { key = 'snow_moderate'; snow = true; }
    else if (code === 75 || code === 86) { key = 'snow_heavy'; snow = true; }
    else if (code === 72 || code === 74) {
      key = precip >= 2.5 ? 'snow_heavy' : precip >= 0.8 ? 'snow_moderate' : 'snow_light';
      snow = true;
    }
    else {
      key = precip > 0.1 ? 'rain' : (vis < 2000 ? 'fog' : (cloud >= 75 ? 'overcast' : 'clear'));
      snow = false;
    }
    // 低能见度雾霾（无降水）优先落为薄雾，但不覆盖雨/雪
    if (key === 'overcast' && vis > 0 && vis < 1500 && precip < 0.05 && !snow) {
      key = 'fog';
    }
  } else {
    source = 'fallback';
    if (precip > 0.1) { key = 'rain'; label = '雨'; }
    else if (vis < 2000) { key = 'fog'; label = '雾'; }
    else if (cloud >= 75) { key = 'overcast'; label = '阴'; }
    else { key = 'clear'; label = '晴'; }
  }
  const note = '';
  return { weatherKey: key, label, code: Number.isFinite(code) ? Math.round(code) : null, snow, note, source };
}

function getStorage() {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

export function readLiveWeatherCache(maxAgeMs = LIVE_WEATHER_TTL_MS, now = Date.now()) {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(LIVE_WEATHER_STORAGE_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || !obj.mapped || !obj.data || !Number.isFinite(Number(obj.fetchedAt))) return null;
    const ageMs = Math.max(0, now - Number(obj.fetchedAt));
    return { ...obj, cached: true, stale: ageMs > maxAgeMs, ageMs };
  } catch {
    return null;
  }
}

function writeLiveWeatherCache(entry) {
  const storage = getStorage();
  if (!storage) return;
  try { storage.setItem(LIVE_WEATHER_STORAGE_KEY, JSON.stringify(entry)); } catch { /* 忽略无痕模式写入限制 */ }
}

export function buildOpenMeteoUrl() {
  const params = new URLSearchParams({
    latitude: String(YANGZHOU_COORDS.lat),
    longitude: String(YANGZHOU_COORDS.lon),
    current: CURRENT_FIELDS,
    timezone: 'Asia/Shanghai',
  });
  return `${OPEN_METEO_URL}?${params.toString()}`;
}

// 拉取扬州实时天气；失败抛出异常，由刷新入口回退缓存
export async function fetchLiveWeather({ timeoutMs = 6000, fetchImpl = null } = {}) {
  const doFetch = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!doFetch) throw new Error('fetch unavailable');
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await doFetch(buildOpenMeteoUrl(), { signal: controller?.signal, cache: 'no-store' });
    if (!res || !res.ok) throw new Error(`HTTP ${res ? res.status : 'ERR'}`);
    const json = await res.json();
    const cur = json?.current || {};
    const data = {
      time: cur.time || '',
      temperature_2m: Number(cur.temperature_2m),
      weather_code: Number(cur.weather_code),
      cloud_cover: Number(cur.cloud_cover),
      precipitation: Number(cur.precipitation),
      visibility: Number(cur.visibility),
      is_day: Number(cur.is_day),
      wind_speed_10m: Number(cur.wind_speed_10m),
    };
    if (!Number.isFinite(data.weather_code)) throw new Error('missing weather_code');
    const mapped = mapWmoWeather({
      weatherCode: data.weather_code,
      cloudCover: data.cloud_cover,
      visibility: data.visibility,
      precipitation: data.precipitation,
    });
    const entry = {
      fetchedAt: Date.now(),
      source: 'open-meteo',
      place: YANGZHOU_COORDS.name,
      data,
      mapped,
    };
    writeLiveWeatherCache(entry);
    return { ...entry, cached: false, stale: false, ageMs: 0 };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// 刷新入口：优先网络，失败回退旧缓存/旧状态（不抛异常）；调用方据返回 null 保持现有手动天气
export async function refreshLiveWeather({ timeoutMs = 6000, fetchImpl = null } = {}) {
  try {
    const fresh = await fetchLiveWeather({ timeoutMs, fetchImpl });
    return { entry: fresh, fromCache: false, error: null };
  } catch (err) {
    const cached = readLiveWeatherCache(Number.MAX_SAFE_INTEGER);
    return { entry: cached, fromCache: Boolean(cached), error: String(err?.message || err) };
  }
}

export function describeLiveWeather(entry) {
  if (!entry?.mapped) return '';
  const t = entry.data?.temperature_2m;
  const tempText = Number.isFinite(t) ? ` ${t.toFixed(1)}℃` : '';
  return `${entry.mapped.label}${tempText}`;
}
