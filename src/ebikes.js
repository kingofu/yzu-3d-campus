// 扬州特色校园两轮电瓶车 & 轻沙盒（GTA 式）互动模块
// - 允许两轮电瓶车（严禁四轮汽车）：薄荷绿/奶白/鹅黄/天蓝/珊瑚橙小龟王 + 保卫处巡逻电瓶车
// - NPC 沿校内道路骑行、随机停放可借骑（F 上下车、Shift 加速、Space 漂移、E 滴滴喇叭、L 车灯、R 校园电台、G 环校竞速）
// - 可撞飞物理雪糕筒、保卫处 1–3 星巡查追停、环湖/环校光柱检查点计时竞速
import * as THREE from 'three';
import { SCENIC_WALK_VIEWS } from './config.js';
import { getSharedSfxAudioContext } from './audio.js';

const RACE_BEST_STORAGE_KEY = 'yzu_ebike_race_best_v1';

const SCOOTER_PALETTES = {
  mint: { body: '#6bc4ad', trim: '#e8f5f1', seat: '#4f3a32', helmet: '#eef7f4', shirt: '#4f869c', label: '薄荷绿电驴' },
  cream: { body: '#f0eadb', trim: '#d6c3a5', seat: '#6b4938', helmet: '#f5efe4', shirt: '#c87d55', label: '奶白小龟王' },
  lemon: { body: '#ebd05e', trim: '#f8f2d4', seat: '#4d3d35', helmet: '#f5e287', shirt: '#5b8f68', label: '鹅黄小电驴' },
  sky: { body: '#7ab5e0', trim: '#eaf4fc', seat: '#363b42', helmet: '#d9ecf8', shirt: '#d98a5f', label: '天蓝电驴' },
  coral: { body: '#e08270', trim: '#f9e6e2', seat: '#46332e', helmet: '#f7dad4', shirt: '#3e5c76', label: '珊瑚橙电驴' },
  security: { body: '#1e3a5f', trim: '#f0f3f7', seat: '#24292e', helmet: '#1e3a5f', shirt: '#2b507e', label: '保卫处巡逻车' },
};

const PARKED_VARIANTS = ['mint', 'cream', 'lemon', 'sky', 'coral'];

const RADIO_STATIONS = [
  { id: 'off', name: '电台 关', bpm: 0 },
  { id: 'lofi', name: 'Lo-Fi 慢摇台', bpm: 84 },
  { id: 'guofeng', name: '瘦西湖古风台', bpm: 78 },
  { id: 'synth', name: '扬城夜骑 Synth', bpm: 112 },
];

const CURATED_RACE_LOOPS = {
  shouxi: [
    [82.5, 224],
    [76, 132],
    [68, 36],
    [108, -76],
    [235, 32],
    [178, 128],
    [82.5, 224],
  ],
  yangzijin: [
    [286, 240],
    [348, 150],
    [282, 42],
    [118, 108],
    [148, 226],
    [286, 240],
  ],
};

function makeSeededRng(seedStart = 20261221) {
  let s = seedStart >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function loadRaceBests() {
  try {
    const raw = window.localStorage.getItem(RACE_BEST_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveRaceBests(map) {
  try {
    window.localStorage.setItem(RACE_BEST_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // 忽略无痕模式存储限制
  }
}

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// 精雕两轮扬州校园电瓶车（估算：车长 1.72m、车宽 0.62m、车把高 1.06m，前向 -Z）
function buildEBikeModel(variant = 'mint', withRider = false) {
  const pal = SCOOTER_PALETTES[variant] || SCOOTER_PALETTES.mint;
  const isSec = variant === 'security';

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshStandardMaterial({ color: pal.body, roughness: 0.34, metalness: 0.16 });
  const trimMat = new THREE.MeshStandardMaterial({ color: pal.trim, roughness: 0.56, metalness: 0.06 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1f2328', roughness: 0.88, metalness: 0.04 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#b4bcc4', roughness: 0.32, metalness: 0.68 });
  const seatMat = new THREE.MeshStandardMaterial({ color: pal.seat, roughness: 0.78 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#2b323a', roughness: 0.45, metalness: 0.55 });
  const basketMat = new THREE.MeshStandardMaterial({ color: '#5c6670', roughness: 0.5, metalness: 0.45, wireframe: false });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fff9e6',
    emissive: '#ffeaa8',
    emissiveIntensity: 0.2,
    roughness: 0.18,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#cc2929',
    emissive: '#ff2b2b',
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });

  // 车轮（后轮 +Z，前轮置于 steerPivot -Z）
  const createWheel = () => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.055, 8, 16), tireMat);
    tire.rotation.y = Math.PI * 0.5;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.065, 10), rimMat);
    rim.rotation.z = Math.PI * 0.5;
    wg.add(tire, rim);
    return wg;
  };
  const rearWheel = createWheel();
  rearWheel.position.set(0, 0.235, 0.54);
  bodyGroup.add(rearWheel);

  // 平踏板底盘（估算宽 0.34m）+ 后电池舱与流线壳体
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.62), darkMetalMat);
  deck.position.set(0, 0.24, 0.02);
  deck.castShadow = true;
  const deckTrim = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.06, 0.58), trimMat);
  deckTrim.position.set(0, 0.22, 0.02);
  bodyGroup.add(deck, deckTrim);

  const rearBody = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.30, 0.56), paintMat);
  rearBody.position.set(0, 0.44, 0.46);
  rearBody.castShadow = true;
  const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.06, 0.32), trimMat);
  rearFender.position.set(0, 0.46, 0.72);
  rearFender.rotation.x = 0.42;
  bodyGroup.add(rearBody, rearFender);

  // 坐垫 + 后扶手 / 保卫处尾箱
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.11, 0.44), seatMat);
  seat.position.set(0, 0.64, 0.34);
  seat.castShadow = true;
  bodyGroup.add(seat);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), seatMat);
  backrest.position.set(0, 0.76, 0.60);
  bodyGroup.add(backrest);

  let beaconRedMat = null;
  let beaconBlueMat = null;
  if (isSec) {
    const tailBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.26), trimMat);
    tailBox.position.set(0, 0.72, 0.70);
    tailBox.castShadow = true;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.58, 6), darkMetalMat);
    pole.position.set(0, 1.12, 0.76);
    beaconRedMat = new THREE.MeshStandardMaterial({ color: '#ff3030', emissive: '#ff1f1f', emissiveIntensity: 0.4, roughness: 0.2 });
    beaconBlueMat = new THREE.MeshStandardMaterial({ color: '#2b7fff', emissive: '#1f70ff', emissiveIntensity: 0.4, roughness: 0.2 });
    const bRed = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), beaconRedMat);
    bRed.position.set(-0.075, 1.42, 0.76);
    const bBlue = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), beaconBlueMat);
    bBlue.position.set(0.075, 1.42, 0.76);
    bodyGroup.add(tailBox, pole, bRed, bBlue);
  }

  // 红色尾灯
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.065, 0.04), taillightMat);
  tailLight.position.set(0, 0.52, 0.76);
  bodyGroup.add(tailLight);

  // 脚撑（停放放下、骑行收起）
  const kickstand = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 6), darkMetalMat);
  kickstand.position.set(-0.18, 0.14, 0.08);
  kickstand.rotation.z = 0.32;
  bodyGroup.add(kickstand);

  // 转向龙头总成（前叉 + 前轮 + 前挡泥板/护板 + 圆灯 + 车筐 + 车把 + 后视镜）
  const steerPivot = new THREE.Group();
  steerPivot.position.set(0, 0.24, -0.46);
  bodyGroup.add(steerPivot);

  const frontWheel = createWheel();
  frontWheel.position.set(0, -0.005, -0.08);
  steerPivot.add(frontWheel);

  for (const fx of [-0.085, 0.085]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.50, 6), darkMetalMat);
    fork.position.set(fx, 0.23, -0.04);
    fork.rotation.x = 0.18;
    steerPivot.add(fork);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.62, 8), darkMetalMat);
  stem.position.set(0, 0.44, 0.02);
  stem.rotation.x = 0.20;
  steerPivot.add(stem);

  // 经典小龟王弧面斜前护板
  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.16), paintMat);
  shield.position.set(0, 0.34, 0.02);
  shield.rotation.x = 0.22;
  shield.castShadow = true;
  const shieldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.04), trimMat);
  shieldTrim.position.set(0, 0.36, -0.07);
  shieldTrim.rotation.x = 0.22;
  steerPivot.add(shield, shieldTrim);

  // 圆润车头灯罩与 LED 大灯
  const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), paintMat);
  cowl.scale.set(1.25, 0.82, 0.88);
  cowl.position.set(0, 0.64, -0.02);
  const headlight = new THREE.Mesh(new THREE.CircleGeometry(0.072, 12), headlightMat);
  headlight.position.set(0, 0.64, -0.125);
  headlight.rotation.y = Math.PI;
  steerPivot.add(cowl, headlight);

  // 夜间地面扇形光锥（默认隐藏，开灯时显示）
  const beamGeo = new THREE.ConeGeometry(1.5, 6.2, 12, 1, true);
  beamGeo.rotateX(Math.PI * 0.5);
  beamGeo.translate(0, 0, -3.1);
  const headlightBeam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: '#fff4cf',
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  headlightBeam.position.set(0, 0.56, -0.15);
  headlightBeam.rotation.x = 0.14;
  headlightBeam.visible = false;
  steerPivot.add(headlightBeam);

  // 经典扬州通勤前金属车筐（保卫处车辆无筐）
  if (!isSec) {
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.17, 0.20), basketMat);
    basket.position.set(0, 0.50, -0.22);
    basket.castShadow = true;
    const basketInner = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.16), new THREE.MeshStandardMaterial({ color: '#39424a', roughness: 0.8 }));
    basketInner.position.set(0, 0.515, -0.22);
    steerPivot.add(basket, basketInner);
  }

  // 车把、防滑把套与双后视镜
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.60, 8), darkMetalMat);
  bar.rotation.z = Math.PI * 0.5;
  bar.position.set(0, 0.78, 0.06);
  steerPivot.add(bar);
  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.11, 8), tireMat);
    grip.rotation.z = Math.PI * 0.5;
    grip.position.set(sx * 0.26, 0.78, 0.06);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), rimMat);
    stalk.position.set(sx * 0.22, 0.88, 0.06);
    stalk.rotation.z = -sx * 0.22;
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), rimMat);
    mirror.scale.set(1.2, 0.85, 0.35);
    mirror.position.set(sx * 0.25, 0.96, 0.06);
    steerPivot.add(grip, stalk, mirror);
  }

  // 可显隐的戴头盔骑手模型
  const riderGroup = new THREE.Group();
  const shirtMat = new THREE.MeshStandardMaterial({ color: pal.shirt, roughness: 0.82 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#313942', roughness: 0.86 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f0cdb4', roughness: 0.78 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: pal.helmet, roughness: 0.30, metalness: 0.10 });
  const visorMat = new THREE.MeshStandardMaterial({ color: '#24303a', roughness: 0.14, metalness: 0.45 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.50, 0.22), shirtMat);
  torso.position.set(0, 0.98, 0.26);
  torso.rotation.x = -0.18;
  torso.castShadow = true;
  const rHead = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), skinMat);
  rHead.position.set(0, 1.34, 0.18);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.138, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.68), helmetMat);
  helmet.position.set(0, 1.36, 0.18);
  helmet.castShadow = true;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.06), visorMat);
  visor.position.set(0, 1.34, 0.06);
  riderGroup.add(torso, rHead, helmet, visor);

  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.44, 6), shirtMat);
    arm.position.set(sx * 0.22, 1.07, -0.02);
    arm.rotation.x = -1.25;
    arm.rotation.z = sx * 0.18;
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.050, 0.38, 6), pantsMat);
    thigh.position.set(sx * 0.15, 0.64, 0.06);
    thigh.rotation.x = 1.48;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.36, 6), pantsMat);
    shin.position.set(sx * 0.15, 0.46, -0.10);
    riderGroup.add(arm, thigh, shin);
  }
  riderGroup.visible = withRider;
  bodyGroup.add(riderGroup);

  // 柔和接地椭圆影（提升白天立体贴地感）
  const groundShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 1.85),
    new THREE.MeshBasicMaterial({
      color: '#1b2420',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  groundShadow.rotation.x = -Math.PI * 0.5;
  groundShadow.position.y = 0.02;
  root.add(groundShadow);

  // 隐形拾取盒（方便鸟瞰/漫步点选识别）
  const pickMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.88, 1.45, 1.85),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  pickMesh.position.y = 0.72;
  root.add(pickMesh);

  return {
    root,
    bodyGroup,
    steerPivot,
    frontWheel,
    rearWheel,
    kickstand,
    riderGroup,
    headlightMat,
    headlightBeam,
    taillightMat,
    beaconRedMat,
    beaconBlueMat,
    pickMesh,
    label: pal.label,
  };
}

// 从 data.道路 提取可用于 NPC 骑行与自动竞速的校内路段
function extractRoadPaths(data) {
  const roads = data.道路 || [];
  let chosen = roads.filter((r) => (r.等级 === 'primary_campus' || r.等级 === 'secondary_campus') && Array.isArray(r.轮廓) && r.轮廓.length >= 2);
  if (chosen.length === 0) {
    chosen = roads.filter((r) => Array.isArray(r.轮廓) && r.轮廓.length >= 2);
  }
  const paths = [];
  for (const r of chosen) {
    const pts = r.轮廓.filter((p) => Array.isArray(p) && p.length >= 2);
    const segs = [];
    let totalLen = 0;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[i + 1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 6) continue;
      segs.push({ x0, z0, x1, z1, len, dx: (x1 - x0) / len, dz: (z1 - z0) / len, startS: totalLen });
      totalLen += len;
    }
    if (totalLen >= 18) paths.push({ name: r.名称 || '校内道路', segs, totalLen });
  }
  return paths;
}

function samplePath(path, dist, laneOffset = 0) {
  const clamped = Math.max(0, Math.min(path.totalLen, dist));
  let seg = path.segs[path.segs.length - 1];
  for (const s of path.segs) {
    if (clamped >= s.startS && clamped <= s.startS + s.len) {
      seg = s;
      break;
    }
  }
  const local = Math.max(0, Math.min(seg.len, clamped - seg.startS));
  const rx = -seg.dz;
  const rz = seg.dx;
  return {
    x: seg.x0 + seg.dx * local + rx * laneOffset,
    z: seg.z0 + seg.dz * local + rz * laneOffset,
    dx: seg.dx,
    dz: seg.dz,
  };
}

export function createCampusEBikes({ parentGroup, data, bounds, life, pickables, onToast }) {
  const campusId = data.元信息?.校区id || 'shouxi';
  const rand = makeSeededRng(20261221 + campusId.length * 97);
  const group = new THREE.Group();
  group.name = '扬州电瓶车与沙盒玩法';
  parentGroup.add(group);

  const isWalkable = life?.isWalkable || (() => true);
  const getGroundY = life?.getGroundY || (() => 0.125);
  const findSafeSpot = life?.findSafeSpot || ((x, z) => [x, z]);

  const roadPaths = extractRoadPaths(data);
  const bikes = [];
  const cones = [];
  const smokePuffs = [];
  const securityPatrols = [];

  let activeRidingBike = null;
  let ridingSpeed = 0;
  let steerAngle = 0;
  let driftFactor = 0;
  let headlightOn = false;
  let isNightPreset = false;
  let overspeedTimer = 0;
  let qualityTier = 'high';
  let combatHidden = false;
  let lastHornAt = -10;
  let hornSpamCount = 0;
  let hornSpamDecay = 0;
  let lastCollisionAt = -10;
  let smokeTimer = 0;
  let radioIdx = 0;
  let radioTimerId = null;
  let radioStep = 0;
  let motorOsc = null;
  let motorGain = null;

  // 保卫处星级巡查状态
  let wantedHeat = 0;
  let wantedStars = 0;
  let evading = false;
  let evadeTimer = 0;
  let caughtTimer = 0;
  let sirenTimer = 0;
  let lastBeaconFlip = 0;

  // 环湖/环校计时竞速状态
  const raceBests = loadRaceBests();
  let raceActive = false;
  let raceCountdown = 0;
  let lastCountdownNum = 4;
  let raceElapsed = 0;
  let raceCheckpoints = [];
  let raceCpIndex = 0;
  let tempRaceBike = null;

  const raceBeamGroup = new THREE.Group();
  raceBeamGroup.visible = false;
  const racePillarMat = new THREE.MeshBasicMaterial({
    color: '#2dd4bf',
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const racePillar = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 26, 20, 1, true), racePillarMat);
  racePillar.position.y = 13;
  const raceRing = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 5.4, 32),
    new THREE.MeshBasicMaterial({ color: '#f5b83d', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide })
  );
  raceRing.rotation.x = -Math.PI * 0.5;
  raceRing.position.y = 0.14;
  const raceGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.95, 0),
    new THREE.MeshStandardMaterial({ color: '#f8d268', emissive: '#e5a428', emissiveIntensity: 0.9, roughness: 0.25 })
  );
  raceGem.position.y = 5.4;
  raceBeamGroup.add(racePillar, raceRing, raceGem);
  group.add(raceBeamGroup);

  // 骑行头顶漂浮方向箭头（指引下一个竞速光柱）
  const guideArrowGroup = new THREE.Group();
  const arrowCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.82, 6),
    new THREE.MeshStandardMaterial({ color: '#f5c242', emissive: '#e29818', emissiveIntensity: 0.72, roughness: 0.3 })
  );
  arrowCone.rotation.x = -Math.PI * 0.5;
  guideArrowGroup.add(arrowCone);
  guideArrowGroup.visible = false;
  group.add(guideArrowGroup);

  // --- 音频工具 ---
  function playTone(freq, endFreq, dur, gainVal = 0.08, type = 'triangle', startDelay = 0) {
    try {
      const ctx = getSharedSfxAudioContext?.();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume?.().catch?.(() => {});
      const t0 = ctx.currentTime + startDelay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(gainVal, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // 忽略音频不可用
    }
  }

  function honkHorn() {
    const now = performance.now() / 1000;
    if (now - lastHornAt < 0.25) return;
    lastHornAt = now;
    // 扬州电瓶车标志性双音“滴滴”电子喇叭
    playTone(620, 620, 0.095, 0.09, 'square', 0);
    playTone(790, 790, 0.095, 0.07, 'sawtooth', 0);
    playTone(620, 620, 0.11, 0.09, 'square', 0.14);
    playTone(790, 790, 0.11, 0.07, 'sawtooth', 0.14);

    if (activeRidingBike && life?.pedestrians) {
      let nearPed = false;
      for (const ped of life.pedestrians.values()) {
        if (ped.isBoss) continue;
        const p = ped.model.root.position;
        if (Math.hypot(p.x - activeRidingBike.x, p.z - activeRidingBike.z) < 9) {
          nearPed = true;
          break;
        }
      }
      if (nearPed) {
        hornSpamCount += 1;
        hornSpamDecay = 5.0;
        if (hornSpamCount >= 3) {
          hornSpamCount = 0;
          addWantedHeat(0.65, '在人行道狂按喇叭吵到同学啦');
        }
      }
    }
  }

  function startMotorHum() {
    stopMotorHum();
    try {
      const ctx = getSharedSfxAudioContext?.();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume?.().catch?.(() => {});
      motorOsc = ctx.createOscillator();
      motorGain = ctx.createGain();
      motorOsc.type = 'triangle';
      motorOsc.frequency.value = 68;
      motorGain.gain.value = 0.0001;
      motorOsc.connect(motorGain);
      motorGain.connect(ctx.destination);
      motorOsc.start();
    } catch {
      motorOsc = null;
      motorGain = null;
    }
  }

  function stopMotorHum() {
    try {
      motorOsc?.stop();
      motorOsc?.disconnect();
      motorGain?.disconnect();
    } catch {
      // 忽略清理异常
    }
    motorOsc = null;
    motorGain = null;
  }

  function stopRadio() {
    if (radioTimerId !== null) {
      window.clearInterval(radioTimerId);
      radioTimerId = null;
    }
  }

  function playRadioBeat() {
    const st = RADIO_STATIONS[radioIdx];
    if (!st || st.id === 'off' || !activeRidingBike || combatHidden) return;
    if (st.id === 'lofi') {
      const chords = [[261.6, 329.6, 392.0, 493.9], [220.0, 261.6, 329.6, 392.0], [174.6, 220.0, 261.6, 349.2], [196.0, 246.9, 293.7, 392.0]];
      if (radioStep % 4 === 0) {
        const ch = chords[Math.floor(radioStep / 4) % chords.length];
        for (const f of ch) playTone(f, f, 0.55, 0.018, 'sine');
      }
      if (radioStep % 2 === 0) playTone(110, 52, 0.14, 0.032, 'sine');
    } else if (st.id === 'guofeng') {
      const penta = [293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3, 784.0];
      const seq = [0, 2, 3, 5, 4, 3, 2, 1, 2, 3, 5, 6, 5, 3, 2, 0];
      const f = penta[seq[radioStep % seq.length]];
      playTone(f, f * 0.996, 0.42, 0.028, 'triangle');
      if (radioStep % 4 === 0) playTone(146.8, 146.8, 0.65, 0.022, 'sine');
    } else if (st.id === 'synth') {
      const bass = [110, 110, 130.8, 146.8];
      const arp = [220, 261.6, 329.6, 392.0, 329.6, 261.6, 440, 392.0];
      playTone(bass[Math.floor(radioStep / 4) % bass.length], bass[Math.floor(radioStep / 4) % bass.length], 0.18, 0.026, 'sawtooth');
      playTone(arp[radioStep % arp.length], arp[radioStep % arp.length], 0.14, 0.020, 'square');
    }
    radioStep += 1;
  }

  function startRadioTimer() {
    stopRadio();
    const st = RADIO_STATIONS[radioIdx];
    if (!st || st.id === 'off') return;
    radioStep = 0;
    const ms = Math.round((60 / Math.max(60, st.bpm)) * 500);
    playRadioBeat();
    radioTimerId = window.setInterval(playRadioBeat, ms);
  }

  function cycleRadio() {
    radioIdx = (radioIdx + 1) % RADIO_STATIONS.length;
    const st = RADIO_STATIONS[radioIdx];
    if (st.id === 'off') {
      stopRadio();
      onToast?.('校园电台已静音', 1400);
    } else {
      startRadioTimer();
      onToast?.(`已切至：${st.name}`, 1800);
    }
    return st;
  }

  function toggleHeadlight() {
    headlightOn = !headlightOn;
    onToast?.(headlightOn ? '车灯已开启 [L]' : '车灯已关闭 [L]', 1400);
    return headlightOn;
  }

  // --- 生成停放与 NPC 骑行电瓶车 ---
  const parkedSpots = [];
  const tryAddParked = (tx, tz, variant, yaw = 0) => {
    const [sx, sz] = findSafeSpot(tx, tz, 1.0, false);
    if (parkedSpots.some((p) => Math.hypot(p.x - sx, p.z - sz) < 3.6)) return null;
    const gy = getGroundY(sx, sz);
    const model = buildEBikeModel(variant, false);
    model.root.position.set(sx, gy, sz);
    model.root.rotation.y = yaw;
    model.bodyGroup.rotation.z = 0.11;
    model.kickstand.rotation.z = 0.32;
    group.add(model.root);
    const entry = {
      id: `ebike_park_${bikes.length}`,
      model,
      variant,
      x: sx,
      y: gy,
      z: sz,
      yaw,
      isNpc: false,
      isPlayerOwned: false,
      pathIdx: 0,
      pathDist: 0,
      pathDir: 1,
      cruiseSpeed: 0,
      laneOffset: 1.15,
      wheelSpin: 0,
      honkCooldown: 0,
    };
    model.pickMesh.userData.pickMeta = {
      kind: 'ebike',
      id: entry.id,
      name: model.label,
      category: '扬州电瓶车',
      source: '扬州特色校园通勤工具（估算比例）',
      photo: '',
      description: '校园两轮电瓶车，靠近按 [F] 骑行，支持加速、漂移与环校竞速。',
      center: { x: sx, y: gy + 0.72, z: sz },
      topY: gy + 1.5,
      span: 4.5,
    };
    pickables?.push(model.pickMesh);
    bikes.push(entry);
    parkedSpots.push({ x: sx, z: sz });
    return entry;
  };

  // 1) 在默认黄金漫步出生点附近保底停放 2 辆显眼电瓶车，在南门/正门附近再停 2 辆
  const scenicSpawn = SCENIC_WALK_VIEWS[campusId]?.spawn;
  if (scenicSpawn) {
    tryAddParked(scenicSpawn[0] + 4.8, scenicSpawn[1] - 4.2, 'mint', 0.45);
    tryAddParked(scenicSpawn[0] - 4.6, scenicSpawn[1] - 5.8, 'cream', -0.35);
  }
  const mainGate = (data.校门 || [])[0];
  if (mainGate?.位置) {
    tryAddParked(mainGate.位置[0] + 5.8, mainGate.位置[1] - 10.5, 'lemon', 0.12);
    tryAddParked(mainGate.位置[0] - 6.0, mainGate.位置[1] - 11.2, 'sky', -0.18);
  }

  // 2) 沿校内道路随机停放 10 辆电瓶车
  if (roadPaths.length > 0) {
    for (let i = 0; i < 10; i += 1) {
      const pIdx = Math.floor(rand() * roadPaths.length);
      const path = roadPaths[pIdx];
      const pt = samplePath(path, rand() * path.totalLen, (rand() < 0.5 ? 1 : -1) * 2.5);
      if (parkedSpots.some((s) => Math.hypot(s.x - pt.x, s.z - pt.z) < 22)) continue;
      const yaw = Math.atan2(-pt.dx, -pt.dz);
      tryAddParked(pt.x, pt.z, PARKED_VARIANTS[(i + campusId.length) % PARKED_VARIANTS.length], yaw);
    }
  }

  // 3) 最多 8 辆 NPC 骑行电瓶车沿校内道路均匀穿梭
  const npcBikes = [];
  if (roadPaths.length > 0) {
    for (let i = 0; i < 8; i += 1) {
      const pathIdx = i % roadPaths.length;
      const path = roadPaths[pathIdx];
      const pathDist = (0.12 + 0.76 * rand()) * path.totalLen;
      const dir = i % 2 === 0 ? 1 : -1;
      const pt = samplePath(path, pathDist, dir * 1.18);
      const [sx, sz] = isWalkable(pt.x, pt.z, 0.75, false) ? [pt.x, pt.z] : findSafeSpot(pt.x, pt.z, 0.8, false);
      const gy = getGroundY(sx, sz);
      const variant = PARKED_VARIANTS[(i * 2 + 1) % PARKED_VARIANTS.length];
      const model = buildEBikeModel(variant, true);
      const yaw = Math.atan2(-(pt.dx * dir), -(pt.dz * dir));
      model.root.position.set(sx, gy, sz);
      model.root.rotation.y = yaw;
      model.kickstand.rotation.z = 1.48;
      group.add(model.root);
      const entry = {
        id: `ebike_npc_${i}`,
        model,
        variant,
        x: sx,
        y: gy,
        z: sz,
        yaw,
        isNpc: true,
        isPlayerOwned: false,
        pathIdx,
        pathDist,
        pathDir: dir,
        cruiseSpeed: 5.0 + rand() * 2.2,
        laneOffset: 1.18,
        wheelSpin: 0,
        honkCooldown: 0,
      };
      model.pickMesh.userData.pickMeta = {
        kind: 'ebike',
        id: entry.id,
        name: `同学骑行的${model.label}`,
        category: '扬州电瓶车',
        source: '扬州特色校园动态交通（估算比例）',
        photo: '',
        description: '校内骑行同学，靠近按 [F] 可借骑（会惊动保卫处巡查）。',
        center: { x: sx, y: gy + 0.72, z: sz },
        topY: gy + 1.5,
        span: 4.5,
      };
      pickables?.push(model.pickMesh);
      bikes.push(entry);
      npcBikes.push(entry);
    }
  }

  // --- 生成 3 辆预制保卫处巡逻电瓶车（★1–★3 显现追停） ---
  for (let i = 0; i < 3; i += 1) {
    const model = buildEBikeModel('security', true);
    model.root.visible = false;
    model.kickstand.rotation.z = 1.48;
    group.add(model.root);
    securityPatrols.push({
      model,
      active: false,
      x: 0,
      y: 0.125,
      z: 0,
      yaw: 0,
      speed: 0,
      wheelSpin: 0,
    });
  }

  // --- 生成 28 个可撞飞物理雪糕筒 ---
  const coneGeo = new THREE.ConeGeometry(0.18, 0.56, 8);
  const coneBandGeo = new THREE.CylinderGeometry(0.085, 0.115, 0.11, 8);
  const coneBaseGeo = new THREE.BoxGeometry(0.38, 0.05, 0.38);
  const coneMat = new THREE.MeshStandardMaterial({ color: '#f06824', roughness: 0.58 });
  const coneBandMat = new THREE.MeshStandardMaterial({ color: '#f5f6f7', roughness: 0.36 });
  const coneBaseMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.88 });

  const spawnCone = (cx, cz) => {
    if (cones.length >= 28) return;
    if (scenicSpawn && Math.hypot(cx - scenicSpawn[0], cz - scenicSpawn[1]) < 4.5) return;
    if (!isWalkable(cx, cz, 0.65, false)) return;
    if (cones.some((c) => Math.hypot(c.homeX - cx, c.homeZ - cz) < 4.2)) return;
    const g = new THREE.Group();
    const base = new THREE.Mesh(coneBaseGeo, coneBaseMat);
    base.position.y = 0.025;
    const body = new THREE.Mesh(coneGeo, coneMat);
    body.position.y = 0.305;
    body.castShadow = true;
    const band = new THREE.Mesh(coneBandGeo, coneBandMat);
    band.position.y = 0.34;
    g.add(base, body, band);
    const gy = getGroundY(cx, cz);
    g.position.set(cx, gy, cz);
    group.add(g);
    cones.push({
      mesh: g,
      homeX: cx,
      homeZ: cz,
      homeY: gy,
      knocked: false,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      rz: 0,
      resetTimer: 0,
    });
  };
  for (const path of roadPaths) {
    if (cones.length >= 28) break;
    for (let k = 0; k < 3; k += 1) {
      const pt = samplePath(path, (0.2 + k * 0.3) * path.totalLen, (k % 2 === 0 ? 1 : -1) * 2.4);
      spawnCone(pt.x, pt.z);
    }
  }

  // --- 漂移烟雾粒子池（复用几何，零 runtime 分配） ---
  const smokeGeo = new THREE.SphereGeometry(0.18, 6, 5);
  for (let i = 0; i < 24; i += 1) {
    const m = new THREE.Mesh(
      smokeGeo,
      new THREE.MeshBasicMaterial({ color: '#e6eaec', transparent: true, opacity: 0, depthWrite: false })
    );
    m.visible = false;
    group.add(m);
    smokePuffs.push({ mesh: m, life: 0, maxLife: 0.55, vx: 0, vy: 0, vz: 0 });
  }
  let smokeIdx = 0;
  function emitSmoke(x, y, z, vx, vz) {
    const puff = smokePuffs[smokeIdx];
    smokeIdx = (smokeIdx + 1) % smokePuffs.length;
    puff.life = puff.maxLife;
    puff.mesh.position.set(x, y + 0.14, z);
    puff.mesh.scale.setScalar(0.65);
    puff.mesh.material.opacity = 0.42;
    puff.mesh.visible = true;
    puff.vx = vx * 0.25 + (rand() - 0.5) * 0.8;
    puff.vy = 0.7 + rand() * 0.5;
    puff.vz = vz * 0.25 + (rand() - 0.5) * 0.8;
  }

  // --- 构建当前校区竞速检查点闭环 ---
  function buildRaceCheckpoints() {
    const curated = CURATED_RACE_LOOPS[campusId];
    const rawPts = curated
      ? curated.slice()
      : (() => {
        const samples = [];
        for (const p of roadPaths) {
          samples.push(samplePath(p, p.totalLen * 0.5, 0));
        }
        if (samples.length < 4) {
          const cx = bounds?.cx || 0;
          const cz = bounds?.cz || 0;
          return [[cx - 55, cz - 40], [cx + 55, cz - 40], [cx + 65, cz + 45], [cx - 55, cz + 45], [cx - 55, cz - 40]];
        }
        const mx = samples.reduce((s, a) => s + a.x, 0) / samples.length;
        const mz = samples.reduce((s, a) => s + a.z, 0) / samples.length;
        samples.sort((a, b) => Math.atan2(a.z - mz, a.x - mx) - Math.atan2(b.z - mz, b.x - mx));
        const picked = [];
        const targetCount = Math.min(6, samples.length);
        for (let i = 0; i < targetCount; i += 1) {
          const p = samples[Math.floor((i * samples.length) / targetCount)];
          picked.push([p.x, p.z]);
        }
        picked.push(picked[0]);
        return picked;
      })();
    return rawPts.map(([x, z]) => findSafeSpot(x, z, 1.4, false));
  }

  // --- 通缉与巡查控制 ---
  function addWantedHeat(amount, reason = '') {
    if (combatHidden) return;
    wantedHeat = Math.min(4.2, wantedHeat + amount);
    const nextStars = wantedHeat >= 3.6 ? 3 : wantedHeat >= 2.2 ? 2 : wantedHeat >= 1.0 ? 1 : 0;
    if (nextStars > wantedStars) {
      wantedStars = nextStars;
      evading = false;
      evadeTimer = 0;
      caughtTimer = 0;
      onToast?.(reason ? `保卫处巡查 ★${wantedStars}：${reason}！` : `保卫处巡查升级至 ★${wantedStars}！`, 2800);
      playTone(880, 1180, 0.14, 0.08, 'triangle', 0);
      playTone(1180, 880, 0.14, 0.08, 'triangle', 0.16);
      activatePatrolsForStars(wantedStars);
    }
  }

  function clearWanted(toastMsg = '') {
    wantedHeat = 0;
    wantedStars = 0;
    evading = false;
    evadeTimer = 0;
    caughtTimer = 0;
    for (const sp of securityPatrols) {
      sp.active = false;
      sp.model.root.visible = false;
    }
    if (toastMsg) onToast?.(toastMsg, 3200);
  }

  function activatePatrolsForStars(stars) {
    const anchorX = activeRidingBike?.x ?? 0;
    const anchorZ = activeRidingBike?.z ?? 0;
    for (let i = 0; i < securityPatrols.length; i += 1) {
      const sp = securityPatrols[i];
      if (i < stars && !sp.active) {
        const ang = (i / Math.max(1, stars)) * Math.PI * 2 + rand() * 0.9;
        const dist = 38 + rand() * 16;
        const [sx, sz] = findSafeSpot(anchorX + Math.sin(ang) * dist, anchorZ + Math.cos(ang) * dist, 1.0, false);
        sp.x = sx;
        sp.z = sz;
        sp.y = getGroundY(sx, sz);
        sp.yaw = Math.atan2(-(anchorX - sx), -(anchorZ - sz));
        sp.speed = 6;
        sp.active = true;
        sp.model.root.position.set(sx, sp.y, sz);
        sp.model.root.rotation.y = sp.yaw;
        sp.model.root.visible = !combatHidden;
      } else if (i >= stars && sp.active) {
        sp.active = false;
        sp.model.root.visible = false;
      }
    }
  }

  // --- 上下车 ---
  function getNearestEBike(pos, maxDist = 4.6) {
    if (!pos || combatHidden) return null;
    let best = null;
    let bestD = maxDist;
    for (const b of bikes) {
      if (b === activeRidingBike) continue;
      const d = Math.hypot(b.x - pos.x, b.z - pos.z);
      if (d < bestD) {
        bestD = d;
        best = { bike: b, dist: d, isNpc: b.isNpc };
      }
    }
    return best;
  }

  function mountBike(bike) {
    if (!bike || combatHidden) return false;
    if (bike.isNpc) {
      bike.isNpc = false;
      addWantedHeat(1.15, '顺手借走了同学的电瓶车');
      onToast?.('借骑同学电瓶车：“别超速哈，记得还！”', 2600);
    } else {
      onToast?.(`已骑上${bike.model.label} · Shift加速 / Space漂移 / E喇叭 / R电台 / G竞速`, 3000);
    }
    activeRidingBike = bike;
    bike.isPlayerOwned = true;
    bike.model.riderGroup.visible = true;
    bike.model.bodyGroup.rotation.z = 0;
    bike.model.kickstand.rotation.z = 1.48;
    ridingSpeed = 0;
    steerAngle = 0;
    driftFactor = 0;
    overspeedTimer = 0;
    startMotorHum();
    if (radioIdx > 0) startRadioTimer();
    return true;
  }

  function mountNearest(playerPos, fallbackYaw = 0, forceSpawnIfNone = false) {
    if (combatHidden) return null;
    if (activeRidingBike) return activeRidingBike;
    const hit = getNearestEBike(playerPos, forceSpawnIfNone ? 24 : 4.6);
    if (hit) {
      mountBike(hit.bike);
      return hit.bike;
    }
    if (forceSpawnIfNone && playerPos) {
      const [sx, sz] = findSafeSpot(playerPos.x + 1.8, playerPos.z, 0.9, false);
      const created = tryAddParked(sx, sz, 'mint', fallbackYaw);
      if (created) {
        tempRaceBike = created;
        mountBike(created);
        return created;
      }
    }
    return null;
  }

  function dismount(silent = false) {
    if (!activeRidingBike) return null;
    const b = activeRidingBike;
    activeRidingBike = null;
    b.model.riderGroup.visible = false;
    b.model.bodyGroup.rotation.z = 0.11;
    b.model.kickstand.rotation.z = 0.32;
    b.model.steerPivot.rotation.y = 0;
    b.model.headlightBeam.visible = false;
    b.model.taillightMat.emissiveIntensity = 0.25;
    ridingSpeed = 0;
    steerAngle = 0;
    driftFactor = 0;
    stopMotorHum();
    stopRadio();
    guideArrowGroup.visible = false;

    const rightX = Math.cos(b.yaw);
    const rightZ = -Math.sin(b.yaw);
    let exitX = b.x - rightX * 1.45;
    let exitZ = b.z - rightZ * 1.45;
    if (!isWalkable(exitX, exitZ, 0.85, false)) {
      exitX = b.x + rightX * 1.45;
      exitZ = b.z + rightZ * 1.45;
    }
    if (!isWalkable(exitX, exitZ, 0.85, false)) {
      [exitX, exitZ] = findSafeSpot(b.x, b.z, 0.95, false);
    }
    if (raceActive) {
      raceActive = false;
      raceBeamGroup.visible = false;
      if (!silent) onToast?.('已下车，环校竞速中断', 1800);
    } else if (!silent) {
      onToast?.(`已停放${b.model.label}（靠近按 F 可再次骑行）`, 1800);
    }
    void tempRaceBike;
    return { x: exitX, z: exitZ, yaw: b.yaw };
  }

  // --- 环湖/环校光柱计时竞速 ---
  function toggleRace(playerPos, playerYaw = 0, controlsApi = null) {
    if (combatHidden) return false;
    if (raceActive) {
      raceActive = false;
      raceBeamGroup.visible = false;
      guideArrowGroup.visible = false;
      onToast?.('已退出环校竞速', 1600);
      return false;
    }
    if (!activeRidingBike && playerPos) {
      const mounted = mountNearest(playerPos, playerYaw, true);
      if (mounted && controlsApi?.setExternalRide) {
        controlsApi.setExternalRide(true, { x: mounted.x, z: mounted.z, yaw: mounted.yaw });
      }
    }
    raceCheckpoints = buildRaceCheckpoints();
    if (raceCheckpoints.length < 2) {
      onToast?.('当前校区道路点不足，暂无法开启竞速', 2000);
      return false;
    }
    raceActive = true;
    raceCountdown = 3.0;
    lastCountdownNum = 4;
    raceElapsed = 0;
    raceCpIndex = 0;
    const [cx, cz] = raceCheckpoints[0];
    raceBeamGroup.position.set(cx, getGroundY(cx, cz), cz);
    raceBeamGroup.visible = true;
    onToast?.('环校计时竞速准备！跟随金色光柱冲刺', 2400);
    return true;
  }

  function applyQuality(tier) {
    qualityTier = tier;
    const npcLimit = tier === 'low' ? 3 : tier === 'medium' ? 5 : npcBikes.length;
    npcBikes.forEach((b, idx) => {
      if (b === activeRidingBike) return;
      b.model.root.visible = !combatHidden && idx < npcLimit;
    });
    const coneLimit = tier === 'low' ? 10 : tier === 'medium' ? 18 : cones.length;
    cones.forEach((c, idx) => {
      c.mesh.visible = !combatHidden && idx < coneLimit;
    });
  }

  function setLightingPreset(presetKey) {
    isNightPreset = presetKey === 'dusk' || presetKey === 'dawn' || presetKey === 'apocalypse';
    if (isNightPreset) headlightOn = true;
  }

  function setCombatHidden(hidden) {
    combatHidden = Boolean(hidden);
    group.visible = !combatHidden;
    if (combatHidden) {
      clearWanted('');
      stopRadio();
      stopMotorHum();
      raceActive = false;
      raceBeamGroup.visible = false;
      guideArrowGroup.visible = false;
    } else {
      applyQuality(qualityTier);
    }
  }

  // --- 主帧更新 ---
  function update(dt, elapsed, controlsApi, camera) {
    if (combatHidden) return;
    const stepDt = Math.max(0, Math.min(Number.isFinite(dt) ? dt : 0.016, 0.06));
    const safeElapsed = Number.isFinite(elapsed) ? elapsed : 0;

    if (hornSpamDecay > 0) {
      hornSpamDecay -= stepDt;
      if (hornSpamDecay <= 0) hornSpamCount = 0;
    }

    // 1) 更新 NPC 电瓶车沿校道穿梭
    const pPos = controlsApi?.getPlayerPos?.() || null;
    const lightsActive = headlightOn || isNightPreset;
    for (const b of npcBikes) {
      if (b === activeRidingBike || !b.model.root.visible) continue;
      b.model.headlightMat.emissiveIntensity = isNightPreset ? 2.6 : 0.25;
      b.model.headlightBeam.visible = isNightPreset && qualityTier !== 'low';
      b.model.taillightMat.emissiveIntensity = isNightPreset ? 1.4 : 0.22;

      const path = roadPaths[b.pathIdx];
      if (!path) continue;
      let slowMult = 1.0;
      if (pPos && Math.hypot(pPos.x - b.x, pPos.z - b.z) < 5.5) {
        slowMult = 0.25;
      }
      b.pathDist += b.pathDir * b.cruiseSpeed * slowMult * stepDt;
      if (b.pathDist >= path.totalLen) {
        b.pathDist = path.totalLen;
        b.pathDir = -1;
      } else if (b.pathDist <= 0) {
        b.pathDist = 0;
        b.pathDir = 1;
      }
      const pt = samplePath(path, b.pathDist, b.pathDir * b.laneOffset);
      if (isWalkable(pt.x, pt.z, 0.65, false)) {
        b.x = pt.x;
        b.z = pt.z;
        b.y = getGroundY(pt.x, pt.z);
        b.yaw = Math.atan2(-(pt.dx * b.pathDir), -(pt.dz * b.pathDir));
        b.model.root.position.set(b.x, b.y, b.z);
        b.model.root.rotation.y = b.yaw;
        b.wheelSpin -= b.cruiseSpeed * slowMult * stepDt * 4.5;
        b.model.frontWheel.rotation.x = b.wheelSpin;
        b.model.rearWheel.rotation.x = b.wheelSpin;
        if (b.model.pickMesh.userData.pickMeta) {
          b.model.pickMesh.userData.pickMeta.center.x = b.x;
          b.model.pickMesh.userData.pickMeta.center.y = b.y + 0.72;
          b.model.pickMesh.userData.pickMeta.center.z = b.z;
        }
      }
    }

    // 2) 更新玩家骑行物理与 GTA 追尾视角
    if (activeRidingBike && controlsApi) {
      const b = activeRidingBike;
      const inp = controlsApi.getRideInput?.() || { keys: new Set(), touchMove: { x: 0, z: 0, sprint: false }, lookYawOffset: 0, lookPitchOffset: 0.14, dragging: false };
      const keys = inp.keys;
      const tm = inp.touchMove || { x: 0, z: 0, sprint: false };

      const throttle = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (tm.z > 0.15 ? tm.z : tm.z < -0.15 ? tm.z : 0);
      const steerIn = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (Math.abs(tm.x) > 0.15 ? tm.x : 0);
      const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || Boolean(tm.sprint);
      const drift = keys.has('Space');

      const maxFwd = boost ? 20.5 : 13.5; // 估算：常态约 48 km/h，Shift 冲刺约 74 km/h
      const maxRev = -4.5;
      const accel = boost ? 20.0 : 13.5;

      if (raceActive && raceCountdown > 0) {
        ridingSpeed = 0;
      } else if (throttle > 0.05) {
        ridingSpeed += accel * Math.min(1, throttle) * stepDt;
        if (ridingSpeed > maxFwd) ridingSpeed += (maxFwd - ridingSpeed) * Math.min(1, stepDt * 5);
      } else if (throttle < -0.05) {
        ridingSpeed -= (ridingSpeed > 0.5 ? 24.0 : 9.0) * Math.min(1, -throttle) * stepDt;
        if (ridingSpeed < maxRev) ridingSpeed = maxRev;
      } else {
        ridingSpeed *= Math.pow(0.24, stepDt);
        if (Math.abs(ridingSpeed) < 0.08) ridingSpeed = 0;
      }

      if (drift && Math.abs(ridingSpeed) > 3.5) {
        ridingSpeed *= Math.pow(0.55, stepDt);
        driftFactor += (1 - driftFactor) * Math.min(1, stepDt * 10);
      } else {
        driftFactor *= Math.pow(0.06, stepDt);
      }

      const speedRatio = Math.min(1, Math.abs(ridingSpeed) / 7.5);
      const turnMult = drift ? 1.55 : 1.0;
      const turnDir = ridingSpeed >= -0.1 ? 1 : -1;
      const targetSteer = Math.max(-1, Math.min(1, steerIn)) * 0.42;
      steerAngle += (targetSteer - steerAngle) * Math.min(1, stepDt * 10);
      if (Math.abs(ridingSpeed) > 0.25) {
        b.yaw += Math.max(-1, Math.min(1, steerIn)) * 1.95 * turnMult * speedRatio * turnDir * stepDt;
      }

      // 侧滑漂移速度向量
      const fwdX = -Math.sin(b.yaw);
      const fwdZ = -Math.cos(b.yaw);
      const rightX = Math.cos(b.yaw);
      const rightZ = -Math.sin(b.yaw);
      const slipX = rightX * steerIn * driftFactor * ridingSpeed * 0.22;
      const slipZ = rightZ * steerIn * driftFactor * ridingSpeed * 0.22;

      const stepX = (fwdX * ridingSpeed + slipX) * stepDt;
      const stepZ = (fwdZ * ridingSpeed + slipZ) * stepDt;
      const nx = b.x + stepX;
      const nz = b.z + stepZ;

      const clampX = (vx) => Math.max((bounds?.minX ?? -500) - 55, Math.min((bounds?.maxX ?? 500) + 55, vx));
      const clampZ = (vz) => Math.max((bounds?.minZ ?? -500) - 55, Math.min((bounds?.maxZ ?? 500) + 55, vz));

      if (isWalkable(nx, nz, 0.78, false)) {
        b.x = clampX(nx);
        b.z = clampZ(nz);
      } else if (isWalkable(nx, b.z, 0.78, false)) {
        b.x = clampX(nx);
        ridingSpeed *= 0.86;
      } else if (isWalkable(b.x, nz, 0.78, false)) {
        b.z = clampZ(nz);
        ridingSpeed *= 0.86;
      } else {
        if (Math.abs(ridingSpeed) > 4.5 && safeElapsed - lastCollisionAt > 0.6) {
          lastCollisionAt = safeElapsed;
          playTone(135, 62, 0.14, 0.08, 'triangle');
        }
        ridingSpeed *= -0.18;
      }
      b.y = getGroundY(b.x, b.z);

      // 模型姿态与车轮/灯光/漂移烟雾更新
      b.model.root.position.set(b.x, b.y, b.z);
      b.model.root.rotation.y = b.yaw;
      b.model.steerPivot.rotation.y = steerAngle;
      const targetLean = Math.max(-0.36, Math.min(0.36, steerIn * (0.14 + driftFactor * 0.16) * speedRatio));
      b.model.bodyGroup.rotation.z += (targetLean - b.model.bodyGroup.rotation.z) * Math.min(1, stepDt * 9);
      b.wheelSpin -= ridingSpeed * stepDt * 4.5;
      b.model.frontWheel.rotation.x = b.wheelSpin;
      b.model.rearWheel.rotation.x = b.wheelSpin;

      b.model.headlightMat.emissiveIntensity = lightsActive ? 3.2 : 0.22;
      b.model.headlightBeam.visible = lightsActive;
      b.model.taillightMat.emissiveIntensity = (throttle < -0.05 || drift) ? 3.6 : (lightsActive ? 1.5 : 0.25);

      if (b.model.pickMesh.userData.pickMeta) {
        b.model.pickMesh.userData.pickMeta.center.x = b.x;
        b.model.pickMesh.userData.pickMeta.center.y = b.y + 0.72;
        b.model.pickMesh.userData.pickMeta.center.z = b.z;
      }

      if (drift && Math.abs(ridingSpeed) > 5.0) {
        smokeTimer -= stepDt;
        if (smokeTimer <= 0) {
          smokeTimer = 0.045;
          emitSmoke(b.x - fwdX * 0.55, b.y, b.z - fwdZ * 0.55, -fwdX * ridingSpeed, -fwdZ * ridingSpeed);
        }
      }

      if (motorOsc && motorGain) {
        const spAbs = Math.abs(ridingSpeed);
        motorOsc.frequency.value = 62 + spAbs * 11.5;
        motorGain.gain.value = 0.008 + Math.min(0.022, spAbs * 0.0012);
      }

      // 持续超速触发保卫处巡查星级
      if (Math.abs(ridingSpeed) > 14.5 && !raceActive) {
        overspeedTimer += stepDt;
        if (overspeedTimer > 2.8) {
          overspeedTimer = 0;
          addWantedHeat(0.65, '校内超速飙车超过 50km/h');
        }
      } else {
        overspeedTimer = Math.max(0, overspeedTimer - stepDt * 0.5);
      }

      // 碰撞物理雪糕筒
      for (const c of cones) {
        if (!c.mesh.visible || c.knocked) continue;
        if (Math.hypot(c.mesh.position.x - b.x, c.mesh.position.z - b.z) < 0.96 && Math.abs(ridingSpeed) > 2.5) {
          c.knocked = true;
          c.resetTimer = 18.0;
          const speedAbs = Math.max(4.5, Math.abs(ridingSpeed));
          c.vx = fwdX * speedAbs * 0.85 + (rand() - 0.5) * 3.5;
          c.vz = fwdZ * speedAbs * 0.85 + (rand() - 0.5) * 3.5;
          c.vy = 3.2 + rand() * 2.8;
          c.rx = (rand() - 0.5) * 14;
          c.rz = (rand() - 0.5) * 14;
          playTone(320, 140, 0.12, 0.09, 'triangle');
          addWantedHeat(0.55, '撞飞校园雪糕筒');
        }
      }

      // 同步控制模块玩家位置与 GTA 追尾视角
      controlsApi.updateExternalRidePos?.(b.x, b.z, b.yaw);
      if (camera) {
        if (!inp.dragging && Math.abs(ridingSpeed) > 1.8) {
          controlsApi.dampRideLookOffset?.(stepDt * 2.4);
        }
        const camYaw = b.yaw + (inp.lookYawOffset || 0);
        const pitch = Math.max(-0.08, Math.min(0.65, inp.lookPitchOffset ?? 0.16));
        const camDist = 5.2 + (boost && ridingSpeed > 11 ? 0.55 : 0);
        const targetCamX = b.x + Math.sin(camYaw) * Math.cos(pitch) * camDist;
        const targetCamZ = b.z + Math.cos(camYaw) * Math.cos(pitch) * camDist;
        const targetCamY = Math.max(getGroundY(targetCamX, targetCamZ) + 1.15, b.y + 1.42 + Math.sin(pitch) * camDist);
        const lerpK = Math.min(1, stepDt * 9.5);
        camera.position.x += (targetCamX - camera.position.x) * lerpK;
        camera.position.y += (targetCamY - camera.position.y) * lerpK;
        camera.position.z += (targetCamZ - camera.position.z) * lerpK;
        camera.lookAt(b.x + fwdX * 2.2, b.y + 1.25, b.z + fwdZ * 2.2);

        const desiredFov = boost && ridingSpeed > 11 ? 54 : 46;
        if (Math.abs(camera.fov - desiredFov) > 0.1) {
          camera.fov += (desiredFov - camera.fov) * Math.min(1, stepDt * 6);
          camera.updateProjectionMatrix();
        }
      }
    }

    // 3) 更新被撞飞的雪糕筒物理轨迹与自动复位
    for (const c of cones) {
      if (!c.knocked) continue;
      c.resetTimer -= stepDt;
      c.vy -= 14.5 * stepDt;
      c.mesh.position.x += c.vx * stepDt;
      c.mesh.position.y += c.vy * stepDt;
      c.mesh.position.z += c.vz * stepDt;
      c.mesh.rotation.x += c.rx * stepDt;
      c.mesh.rotation.z += c.rz * stepDt;
      const gy = getGroundY(c.mesh.position.x, c.mesh.position.z);
      if (c.mesh.position.y < gy) {
        c.mesh.position.y = gy;
        c.vy = -c.vy * 0.36;
        c.vx *= 0.62;
        c.vz *= 0.62;
        c.rx *= 0.55;
        c.rz *= 0.55;
      }
      if (c.resetTimer <= 0) {
        c.knocked = false;
        c.mesh.position.set(c.homeX, c.homeY, c.homeZ);
        c.mesh.rotation.set(0, 0, 0);
      }
    }

    // 4) 更新漂移烟雾
    for (const puff of smokePuffs) {
      if (puff.life <= 0) continue;
      puff.life -= stepDt;
      if (puff.life <= 0) {
        puff.mesh.visible = false;
        continue;
      }
      const p = puff.life / puff.maxLife;
      puff.mesh.position.x += puff.vx * stepDt;
      puff.mesh.position.y += puff.vy * stepDt;
      puff.mesh.position.z += puff.vz * stepDt;
      puff.mesh.scale.setScalar(0.65 + (1 - p) * 1.45);
      puff.mesh.material.opacity = p * 0.36;
    }

    // 5) 更新保卫处巡查追击与甩脱消星
    if (wantedStars > 0 && activeRidingBike) {
      const targetX = activeRidingBike.x;
      const targetZ = activeRidingBike.z;
      const beaconFlip = Math.floor(safeElapsed / 0.22) % 2;
      if (beaconFlip !== lastBeaconFlip) lastBeaconFlip = beaconFlip;

      let closestPatrol = Infinity;
      for (let i = 0; i < securityPatrols.length; i += 1) {
        const sp = securityPatrols[i];
        if (!sp.active) continue;
        sp.model.beaconRedMat.emissiveIntensity = beaconFlip === 0 ? 4.2 : 0.3;
        sp.model.beaconBlueMat.emissiveIntensity = beaconFlip === 1 ? 4.2 : 0.3;
        sp.model.headlightBeam.visible = isNightPreset;

        const dx = targetX - sp.x;
        const dz = targetZ - sp.z;
        const dist = Math.hypot(dx, dz);
        if (dist < closestPatrol) closestPatrol = dist;

        const desiredYaw = Math.atan2(-dx, -dz);
        let bestYaw = desiredYaw;
        const chaseSpeed = 10.5 + wantedStars * 1.65;
        const checkOffsets = [0, 0.55, -0.55, 1.15, -1.15];
        for (const off of checkOffsets) {
          const testYaw = desiredYaw + off;
          const tx = sp.x - Math.sin(testYaw) * 2.4;
          const tz = sp.z - Math.cos(testYaw) * 2.4;
          if (isWalkable(tx, tz, 0.78, false)) {
            bestYaw = testYaw;
            break;
          }
        }
        const diff = normAngle(bestYaw - sp.yaw);
        sp.yaw += Math.max(-2.8 * stepDt, Math.min(2.8 * stepDt, diff));
        const nx = sp.x - Math.sin(sp.yaw) * chaseSpeed * stepDt;
        const nz = sp.z - Math.cos(sp.yaw) * chaseSpeed * stepDt;
        if (isWalkable(nx, nz, 0.78, false)) {
          sp.x = nx;
          sp.z = nz;
          sp.y = getGroundY(nx, nz);
        }
        sp.model.root.position.set(sp.x, sp.y, sp.z);
        sp.model.root.rotation.y = sp.yaw;
        sp.wheelSpin -= chaseSpeed * stepDt * 4.5;
        sp.model.frontWheel.rotation.x = sp.wheelSpin;
        sp.model.rearWheel.rotation.x = sp.wheelSpin;
      }

      if (closestPatrol < 35) {
        sirenTimer -= stepDt;
        if (sirenTimer <= 0) {
          sirenTimer = 1.6;
          playTone(760, 1020, 0.16, 0.032, 'triangle', 0);
          playTone(1020, 760, 0.16, 0.032, 'triangle', 0.18);
        }
      }

      if (closestPatrol > 32) {
        evading = true;
        evadeTimer += stepDt;
        const needed = wantedStars === 1 ? 10 : wantedStars === 2 ? 14 : 18;
        if (evadeTimer >= needed) {
          clearWanted('成功甩开保卫处巡查！校园恢复平静');
        }
      } else {
        evading = false;
        evadeTimer = Math.max(0, evadeTimer - stepDt * 0.6);
      }

      if (closestPatrol < 2.9 && Math.abs(ridingSpeed) < 5.5) {
        caughtTimer += stepDt;
        if (caughtTimer >= 1.2) {
          ridingSpeed = 0;
          playTone(1240, 1240, 0.18, 0.07, 'sine', 0);
          playTone(1020, 1020, 0.22, 0.07, 'sine', 0.20);
          clearWanted('保卫处大叔提醒：同学校园限速 20km/h，安全第一哦！');
        }
      } else {
        caughtTimer = 0;
      }
    } else if (wantedStars > 0 && !activeRidingBike) {
      evading = true;
      evadeTimer += stepDt;
      if (evadeTimer > 6) clearWanted('保卫处巡查已解除');
    }

    // 6) 更新环校计时竞速光柱与方向箭头
    if (raceActive && activeRidingBike && raceCheckpoints.length >= 2) {
      if (raceCountdown > 0) {
        raceCountdown = Math.max(0, raceCountdown - stepDt);
        const ceilNum = Math.ceil(raceCountdown);
        if (ceilNum < lastCountdownNum && ceilNum >= 1) {
          lastCountdownNum = ceilNum;
          playTone(520, 520, 0.14, 0.08, 'sine');
          onToast?.(`竞速倒计时 ${ceilNum}…`, 900);
        } else if (raceCountdown <= 0 && lastCountdownNum !== 0) {
          lastCountdownNum = 0;
          playTone(880, 1040, 0.24, 0.10, 'triangle');
          onToast?.('出发！冲向金色检查点', 1200);
        }
      } else {
        raceElapsed += stepDt;
        const [cx, cz] = raceCheckpoints[raceCpIndex];
        const distCp = Math.hypot(activeRidingBike.x - cx, activeRidingBike.z - cz);
        if (distCp < 6.8) {
          raceCpIndex += 1;
          if (raceCpIndex >= raceCheckpoints.length) {
            const finishSec = Number(raceElapsed.toFixed(1));
            const prevBest = raceBests[campusId];
            const isNew = prevBest === undefined || finishSec < prevBest;
            if (isNew) {
              raceBests[campusId] = finishSec;
              saveRaceBests(raceBests);
            }
            playTone(523.3, 523.3, 0.14, 0.08, 'triangle', 0);
            playTone(659.3, 659.3, 0.14, 0.08, 'triangle', 0.12);
            playTone(784.0, 1046.5, 0.32, 0.10, 'triangle', 0.24);
            onToast?.(
              isNew
                ? `完赛！新纪录 ${finishSec}s（环校竞速完成）`
                : `完赛！用时 ${finishSec}s（个人最佳 ${prevBest}s）`,
              4200
            );
            raceActive = false;
            raceBeamGroup.visible = false;
            guideArrowGroup.visible = false;
          } else {
            playTone(660, 880, 0.14, 0.08, 'triangle');
            const [nx, nz] = raceCheckpoints[raceCpIndex];
            raceBeamGroup.position.set(nx, getGroundY(nx, nz), nz);
          }
        }
      }
      if (raceBeamGroup.visible) {
        raceGem.rotation.y = safeElapsed * 2.2;
        raceGem.position.y = 5.4 + Math.sin(safeElapsed * 3.0) * 0.45;
        const pulse = 1 + Math.sin(safeElapsed * 4.2) * 0.08;
        raceRing.scale.set(pulse, 1, pulse);
        const [tx, tz] = raceCheckpoints[raceCpIndex];
        guideArrowGroup.visible = true;
        guideArrowGroup.position.set(activeRidingBike.x, activeRidingBike.y + 2.35, activeRidingBike.z);
        guideArrowGroup.rotation.y = Math.atan2(-(tx - activeRidingBike.x), -(tz - activeRidingBike.z));
      }
    } else {
      guideArrowGroup.visible = false;
    }
  }

  function getState() {
    const st = RADIO_STATIONS[radioIdx] || RADIO_STATIONS[0];
    return {
      riding: Boolean(activeRidingBike),
      bikeLabel: activeRidingBike?.model?.label || '',
      speedKmh: Math.round(Math.abs(ridingSpeed) * 3.6),
      boosting: Boolean(activeRidingBike && Math.abs(ridingSpeed) > 14.0),
      wantedStars,
      evading,
      headlightOn: headlightOn || isNightPreset,
      radioName: st.name,
      radioActive: st.id !== 'off',
      raceActive,
      raceCountdown: Math.ceil(raceCountdown),
      raceElapsed,
      raceCpIndex,
      raceCpTotal: raceCheckpoints.length,
      bestRaceSec: raceBests[campusId] ?? null,
    };
  }

  function dispose() {
    stopRadio();
    stopMotorHum();
  }

  return {
    group,
    bikes,
    isRiding: () => Boolean(activeRidingBike),
    getState,
    getNearestEBike,
    mountNearest,
    dismount,
    honkHorn,
    toggleHeadlight,
    cycleRadio,
    toggleRace,
    setLightingPreset,
    setQuality: applyQuality,
    setCombatHidden,
    update,
    dispose,
  };
}
