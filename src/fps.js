// 校园末日 FPS 战斗模块：多武器切换、打击反馈与飘字、地标补给箱与三选一强化、据点防守与南门撤离闭环。
import * as THREE from 'three';
import { disposeObject3D } from './scene.js';
import { capForTier, computeRating, getTier } from './fps-progress.js';
import { getCampusPerks } from './campus-progress.js';
import {
  WEAPON_DEFS,
  buildRifleViewmodel,
  buildShotgunViewmodel,
  buildCrowbarViewmodel,
  createCrateSharedAssets,
  buildCrateMesh,
  buildObjectiveBeaconMesh,
  createWeaponAudio,
} from './weapons.js';

const UPGRADE_POOL = [
  {
    id: 'fast_mag',
    badge: '扩容',
    title: '战术扩容弹匣',
    desc: '换弹提速 30%，步枪弹匣 +10 发、霰弹 +2 发并立即满弹',
    apply(ctx) {
      ctx.mods.reloadMult *= 0.7;
      ctx.mods.magBonusRifle += 10;
      ctx.mods.magBonusShotgun += 2;
      ctx.refillAllWeapons();
    },
  },
  {
    id: 'ap_rounds',
    badge: '穿甲',
    title: '钨芯穿甲弹',
    desc: '步枪、霰弹与近战撬棍全部造成 +25% 伤害',
    apply(ctx) {
      ctx.mods.dmgMult *= 1.25;
    },
  },
  {
    id: 'rapid_fire',
    badge: '极速',
    title: '高能枪机组件',
    desc: '射击频率与近战挥击速度提升 22%',
    apply(ctx) {
      ctx.mods.fireRateMult *= 1.22;
    },
  },
  {
    id: 'sprint_boots',
    badge: '疾行',
    title: '轻量化跑鞋',
    desc: '行走与 Shift 冲刺移速提升 18%',
    apply(ctx) {
      ctx.mods.speedMult = +(ctx.mods.speedMult * 1.18).toFixed(2);
      ctx.syncSpeed();
    },
  },
  {
    id: 'vitality_pack',
    badge: '生命',
    title: '校园急救箱',
    desc: '生命上限 +35，并立即恢复 55 点生命值',
    apply(ctx) {
      ctx.state.maxHp += 35;
      ctx.state.hp = Math.min(ctx.state.maxHp, ctx.state.hp + 55);
    },
  },
  {
    id: 'blood_leech',
    badge: '汲取',
    title: '肾上腺汲取',
    desc: '每消灭 1 只丧尸回复 6 点生命（爆头回复 10 点）',
    apply(ctx) {
      ctx.mods.lifesteal += 6;
    },
  },
  {
    id: 'buckshot_plus',
    badge: '重弹',
    title: '鹿弹扩束改造',
    desc: '霰弹枪每次额外射出 +3 颗弹丸并强化击退距离',
    apply(ctx) {
      ctx.mods.extraPellets += 3;
      ctx.mods.knockBonus += 0.35;
    },
  },
  {
    id: 'shock_head',
    badge: '电弧',
    title: '电弧暴击弹头',
    desc: '爆头额外造成 +30% 伤害，并附加 2.5 秒减速麻痹',
    apply(ctx) {
      ctx.mods.headshotBonus += 0.3;
      ctx.mods.shockSec = Math.max(ctx.mods.shockSec, 2.5);
    },
  },
  {
    id: 'chain_arc',
    badge: '连锁',
    title: '特斯拉连锁线圈',
    desc: '命中目标 42% 概率跳出连锁电弧打击 10 米内邻近感染者并减速',
    apply(ctx) {
      ctx.mods.chainChance = Math.min(0.85, ctx.mods.chainChance + 0.42);
      ctx.mods.chainDmg += 32;
    },
  },
  {
    id: 'pierce_rounds',
    badge: '贯穿',
    title: '高能贯穿弹芯',
    desc: '步枪与霰弹弹道穿透最多 2 名目标，直线清剿密集尸群',
    apply(ctx) {
      ctx.mods.pierceCount += 2;
    },
  },
  {
    id: 'kill_shield',
    badge: '护盾',
    title: '生物护盾矩阵',
    desc: '立即获 30 点能量护盾，且每次击杀回复 6 点护盾（上限 50）',
    apply(ctx) {
      ctx.state.maxShield = 50;
      ctx.state.shield = Math.min(ctx.state.maxShield, ctx.state.shield + 30);
      ctx.mods.shieldOnKill += 6;
    },
  },
  {
    id: 'pet_frenzy',
    badge: '校宠',
    title: '满级校宠协同狂热',
    desc: 'Lv.5 随行校猫攻击提速 35%、撕咬伤害 +80% 并附带击退',
    apply(ctx) {
      ctx.mods.petBoost += 1;
      ctx.syncPetBoost?.();
    },
  },
];

// 默认兜底补给箱（实际优先由 campus.json 中 fps配置.补给箱 驱动）
const DEFAULT_CRATE_LANDMARKS = [
  { name: '中心广场补给点', pos: [0, 0] },
];

export function createFPSMode({ scene, camera, campus, controls, data = {}, onRunEnd = null }) {
  const fpsCfg = data?.fps配置 || {};
  const specialMechs = new Set(fpsCfg.特殊机制 || []);
  const healFactor = specialMechs.has('med_double_heal') ? 1.55 : 1.0;
  const cratePoolSpec = (fpsCfg.补给箱 && fpsCfg.补给箱.length > 0) ? fpsCfg.补给箱 : DEFAULT_CRATE_LANDMARKS;
  const stageList = (fpsCfg.阶段 && fpsCfg.阶段.length > 0) ? fpsCfg.阶段 : [
    { key: 'eliminate', type: 'eliminate', title: '阶段 1/2 · 清理校内感染者', hint: '消灭 10 只校园丧尸', target: 10, wave: 1 },
    { key: 'extract', type: 'extract', title: '阶段 2/2 · 校门撤离突围', hint: '前往绿色撤离光柱并守住 5 秒', target: 5, pos: [0, 0], radius: 9.0, color: '#22c55e', wave: 2 },
  ];
  const deviceSpecs = fpsCfg.互动装置 || [];

  const rifleVm = buildRifleViewmodel();
  const shotgunVm = buildShotgunViewmodel();
  const meleeVm = buildCrowbarViewmodel();
  const viewmodels = { rifle: rifleVm, shotgun: shotgunVm, melee: meleeVm };

  const gunPivot = new THREE.Group();
  gunPivot.position.set(0.21, -0.175, -0.37);
  gunPivot.rotation.y = 0.055;
  gunPivot.add(rifleVm.group, shotgunVm.group, meleeVm.group);
  gunPivot.visible = false;
  camera.add(gunPivot);
  // 枪口爆闪点光源独立常驻于 camera（始终 visible=true，仅切换 intensity），避免首次开枪或切武器改变 NUM_POINT_LIGHTS
  const muzzleLight = new THREE.PointLight('#ffd26b', 0, 12, 2);
  muzzleLight.position.set(0.21, -0.15, -1.02);
  camera.add(muzzleLight);
  if (!camera.parent) scene.add(camera);

  const fxGroup = new THREE.Group();
  fxGroup.name = '末日战斗特效与据点';
  scene.add(fxGroup);

  const beacon = buildObjectiveBeaconMesh();
  fxGroup.add(beacon.group);

  const obstacleMeshes = [];
  campus.buildingsGroup.traverse((obj) => {
    if (obj.isMesh) obstacleMeshes.push(obj);
  });

  // 预校验地标补给箱坐标
  const safeCrateSpots = cratePoolSpec.map((spot) => {
    const [sx, sz] = campus.life.findSafeSpot(spot.pos[0], spot.pos[1], 1.4);
    return { name: spot.name, x: sx, z: sz };
  });

  // 预创建校区特色战术互动装置（如广播诱敌、水压冲击阀、抗毒血清箱、食堂补给站）
  const devices = deviceSpecs.map((d) => {
    const [dx, dz] = campus.life.findSafeSpot(d.pos[0], d.pos[1], 1.4);
    const pad = buildObjectiveBeaconMesh('#38bdf8');
    pad.group.scale.set(0.45, 0.72, 0.45);
    pad.group.position.set(dx, campus.life.getGroundY(dx, dz), dz);
    pad.group.visible = false;
    fxGroup.add(pad.group);
    return { ...d, x: dx, z: dz, pad, cooldown: 0 };
  });

  // 程序化 Web Audio 音效合成（零外部音频依赖）
  const audio = createWeaponAudio();
  const { ensureAudio, playWeaponSound, playHitSound, playReloadSound, playHurtSound, playBlastSound, playChimeSound } = audio;

  const crateAssets = createCrateSharedAssets();
  const tracers = [];
  const sparks = [];
  const projectiles = [];
  const sparkGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
  sparkGeo.userData.shared = true;
  const projGeo = new THREE.SphereGeometry(0.18, 10, 10);
  projGeo.userData.shared = true;
  const projMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  projMat.userData.shared = true;
  const activeCrates = [];
  let crateRespawnQueue = [];
  let bossSpawnedInStage = false;

  function spawnTracer(startPos, endPos, color = '#ffe599') {
    const geo = new THREE.BufferGeometry().setFromPoints([startPos, endPos]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.88 });
    const line = new THREE.Line(geo, mat);
    fxGroup.add(line);
    tracers.push({ line, age: 0, life: 0.085 });
  }

  function spawnSparks(pos, color, count = 6) {
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const m = new THREE.Mesh(sparkGeo, mat);
      m.position.copy(pos);
      fxGroup.add(m);
      sparks.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 5.2,
        vy: 1.5 + Math.random() * 3.5,
        vz: (Math.random() - 0.5) * 5.2,
        age: 0,
        life: 0.32,
      });
    }
  }

  function clearTransientFx() {
    for (const t of tracers) {
      fxGroup.remove(t.line);
      if (!t.line.geometry.userData?.shared) t.line.geometry.dispose();
      if (!t.line.material.userData?.shared) t.line.material.dispose();
    }
    tracers.length = 0;
    for (const s of sparks) {
      fxGroup.remove(s.mesh);
      if (!s.mesh.geometry.userData?.shared) s.mesh.geometry.dispose();
      if (!s.mesh.material.userData?.shared) s.mesh.material.dispose();
    }
    sparks.length = 0;
    for (const p of projectiles) fxGroup.remove(p.mesh);
    projectiles.length = 0;
  }

  function clearCrates() {
    for (const c of activeCrates) fxGroup.remove(c.mesh.group);
    activeCrates.length = 0;
    crateRespawnQueue = [];
  }

  function spawnCrateAtUnusedSpot() {
    const usedNames = new Set(activeCrates.map((c) => c.name));
    const pool = safeCrateSpots.filter((s) => !usedNames.has(s.name));
    if (pool.length === 0) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const mesh = buildCrateMesh(crateAssets);
    mesh.group.position.set(pick.x, campus.life.getGroundY(pick.x, pick.z), pick.z);
    fxGroup.add(mesh.group);
    activeCrates.push({ name: pick.name, x: pick.x, z: pick.z, mesh });
  }

  const raycaster = new THREE.Raycaster();
  const mods = {
    dmgMult: 1.2,
    fireRateMult: 1.0,
    reloadMult: 1.0,
    magBonusRifle: 0,
    magBonusShotgun: 0,
    extraPellets: 0,
    knockBonus: 0,
    lifesteal: 0,
    speedMult: 1.0,
    boostSpeedTimer: 0,
    headshotBonus: 0,
    shockSec: 0,
    poisonResistTimer: 0,
    chainChance: 0,
    chainDmg: 0,
    pierceCount: 0,
    shieldOnKill: 0,
    petBoost: 0,
  };

  const weapons = {
    rifle: { ammo: 30, reserve: 210 },
    shotgun: { ammo: 6, reserve: 42 },
    melee: { ammo: 0, reserve: 0 },
  };

  const state = {
    active: false,
    paused: false,
    hp: 140,
    maxHp: 140,
    shield: 40,
    maxShield: 80,
    tacticalCharges: 3,
    tacticalMax: 3,
    tacticalRecharge: 0,
    lastGrade: 'B',
    weaponId: 'rifle',
    reloading: false,
    reloadTimer: 0,
    kills: 0,
    headshots: 0,
    killStreak: 0,
    maxStreak: 0,
    streakTimer: 0,
    tier: 1,
    score: 0,
    scoreCap: 150,
    lastEndlessBossKill: 0,
    settled: false,
    elapsedRunSec: 0,
    gameOver: false,
    victory: false,
    fireCooldown: 0,
    meleeSwingTimer: 0,
    flashTimer: 0,
    recoil: 0,
    hitmarkerTimer: 0,
    hitmarkerCritical: false,
    damageFlash: 0,
    sinceDamage: 0,
    spawnProtectTimer: 0,
    invulnTimer: 0,
    triggerHeld: false,
    pendingChoices: null,
    upgradeOpenedAt: 0,
    activeUpgrades: [],
    floatingDamages: [],
    bannerText: '',
    bannerTimer: 0,
    mission: {
      stageIdx: 0,
      stage: 'eliminate',
      stageType: 'eliminate',
      title: '阶段 1/4 · 建立外围防线',
      hint: '消灭 10 只校园丧尸，留意蓝色补给光柱',
      progress: 0,
      target: 10,
      collectQueue: [],
      collectIndex: 0,
      collectDwell: 0,
      collectRadius: 9.5,
      collectColor: '#38bdf8',
      zoneX: null,
      zoneZ: null,
      zoneRadius: 0,
      insideZone: false,
      contested: false,
      contestedCount: 0,
      awaitingBoss: false,
      color: '#fbbf24',
    },
  };

  function getMagSize(wId) {
    const def = WEAPON_DEFS[wId];
    if (!def || def.magBase === 0) return 0;
    if (wId === 'rifle') return def.magBase + mods.magBonusRifle;
    if (wId === 'shotgun') return def.magBase + mods.magBonusShotgun;
    return def.magBase;
  }

  function getReserveCap(wId) {
    const def = WEAPON_DEFS[wId];
    if (!def || !def.reserveBase) return 0;
    if (wId === 'rifle') return def.reserveBase + mods.magBonusRifle * 3;
    if (wId === 'shotgun') return def.reserveBase + mods.magBonusShotgun * 3;
    return def.reserveBase;
  }

  function addAmmo(rifleAdd = 0, shotgunAdd = 0) {
    if (rifleAdd > 0) weapons.rifle.reserve = Math.min(getReserveCap('rifle'), weapons.rifle.reserve + rifleAdd);
    if (shotgunAdd > 0) weapons.shotgun.reserve = Math.min(getReserveCap('shotgun'), weapons.shotgun.reserve + shotgunAdd);
  }

  function refillAllWeapons() {
    weapons.rifle.ammo = getMagSize('rifle');
    weapons.rifle.reserve = getReserveCap('rifle');
    weapons.shotgun.ammo = getMagSize('shotgun');
    weapons.shotgun.reserve = getReserveCap('shotgun');
    state.reloading = false;
    state.reloadTimer = 0;
  }

  function pushFloatingDamage(x, y, z, text, kind = 'body') {
    state.floatingDamages.push({ x, y, z, text, kind, age: 0, life: 0.72 });
    if (state.floatingDamages.length > 26) state.floatingDamages.shift();
  }

  function setBanner(text, sec = 2.8) {
    state.bannerText = text;
    state.bannerTimer = sec;
  }

  function syncSpeed() {
    const boost = mods.boostSpeedTimer > 0 ? 1.35 : 1.0;
    controls?.setFpsSpeedMultiplier(mods.speedMult * boost);
  }

  function syncPetBoost() {
    const mult = 1 + mods.petBoost * 0.8;
    const cd = Math.max(0.45, Math.pow(0.65, mods.petBoost));
    campus.life.setCatCombatBoost?.(mult, cd);
  }

  function finalizeRun(isWin) {
    if (state.settled) return;
    state.settled = true;
    const rawScore = state.score;
    const rating = computeRating({ rawScore, victory: isWin, elapsedSec: state.elapsedRunSec });
    state.lastGrade = rating.grade;
    onRunEnd?.({
      victory: isWin,
      campusId: data.元信息?.校区id || 'shouxi',
      elapsedRunSec: Math.round(state.elapsedRunSec),
      kills: state.kills,
      headshots: state.headshots,
      maxStreak: state.maxStreak,
      tier: state.tier,
      rawScore,
      settledScore: rating.settled,
      grade: rating.grade,
    });
  }

  function syncPauseState() {
    const paused = Boolean(state.paused || state.gameOver || state.victory || state.pendingChoices);
    campus.life.setApocalypsePaused(paused);
    controls?.setWalkPaused(paused);
    if (paused) {
      if (document.pointerLockElement) document.exitPointerLock?.();
    } else if (state.active) {
      // 进入午夜/凌晨、重试、选完强化或关背包后立即重新锁定鼠标，鼠标移动即刻接管枪口朝向
      controls?.requestPointerLock?.();
    }
  }

  function syncViewmodelVisibility() {
    for (const [id, vm] of Object.entries(viewmodels)) {
      vm.group.visible = state.active && id === state.weaponId;
      if (vm.flash && id !== state.weaponId) vm.flash.visible = false;
    }
  }

  function switchWeapon(nextId) {
    if (!state.active || state.gameOver || state.victory || state.paused || state.pendingChoices || !WEAPON_DEFS[nextId]) return;
    if (state.weaponId === nextId) return;
    state.weaponId = nextId;
    state.reloading = false;
    state.reloadTimer = 0;
    state.fireCooldown = 0.16;
    state.meleeSwingTimer = 0;
    state.triggerHeld = false;
    syncViewmodelVisibility();
  }

  function cycleWeapon(dir = 1) {
    const order = ['rifle', 'shotgun', 'melee'];
    const idx = order.indexOf(state.weaponId);
    const nextIdx = (idx + dir + order.length) % order.length;
    switchWeapon(order[nextIdx]);
  }

  function presentUpgradeChoices() {
    const pool = [...UPGRADE_POOL];
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    state.pendingChoices = pool.slice(0, 3);
    state.upgradeOpenedAt = performance.now();
    state.triggerHeld = false;
    syncPauseState();
  }

  function applyUpgrade(upgradeId) {
    if (!state.active || state.gameOver || state.victory || !state.pendingChoices) return false;
    const picked = state.pendingChoices.find((u) => u.id === upgradeId);
    if (!picked) return false;
    picked.apply({ state, mods, refillAllWeapons, syncSpeed, syncPetBoost });
    state.activeUpgrades.push(picked);
    state.pendingChoices = null;
    playChimeSound(false);
    setBanner(`已装载强化：${picked.title}`);
    syncPauseState();
    return true;
  }

  function setBeaconSpot(x, z, radius, colorHex) {
    const m = state.mission;
    m.zoneX = x;
    m.zoneZ = z;
    m.zoneRadius = radius;
    m.color = colorHex;
    beacon.group.position.set(x, campus.life.getGroundY(x, z), z);
    beacon.group.scale.set(radius / 11.5, 1, radius / 11.5);
    beacon.ringMat.color.set(colorHex);
    beacon.innerMat.color.set(colorHex);
    beacon.pillarMat.color.set(colorHex);
    beacon.group.visible = true;
    campus.life.setObjectiveFocus({ x, z });
  }

  function setMissionStage(stageOrIdx) {
    const m = state.mission;
    m.progress = 0;
    m.insideZone = false;
    m.contested = false;
    m.contestedCount = 0;
    m.awaitingBoss = false;
    m.collectQueue = [];
    m.collectIndex = 0;
    m.collectDwell = 0;
    m.collectRadius = 9.5;
    m.collectColor = '#38bdf8';

    if (stageOrIdx === 'endless') {
      m.stageIdx = stageList.length;
      m.stage = 'endless';
      m.stageType = 'endless';
      m.title = '无尽尸潮 · 全校自由生存';
      m.hint = '搜刮补给强化武器，尽可能生存并刷新最高连杀';
      m.target = 0;
      m.zoneX = null;
      m.zoneZ = null;
      m.zoneRadius = 0;
      beacon.group.visible = false;
      campus.life.setObjectiveFocus(null);
      setBanner('已进入无尽尸潮挑战模式！');
      return;
    }

    const idx = typeof stageOrIdx === 'number'
      ? stageOrIdx
      : stageList.findIndex((s) => s.key === stageOrIdx);
    const st = stageList[idx >= 0 ? idx : 0];
    m.stageIdx = idx >= 0 ? idx : 0;
    m.stage = st.key;
    m.stageType = st.type || 'eliminate';
    m.title = st.title;
    m.hint = st.hint;
    m.target = st.target || 10;

    if (m.stageType === 'collect' && Array.isArray(st.points) && st.points.length > 0) {
      m.collectQueue = st.points.map((pt) => {
        const [sx, sz] = campus.life.findSafeSpot(pt.pos[0], pt.pos[1], 1.4);
        return { name: pt.name, x: sx, z: sz };
      });
      m.target = m.collectQueue.length;
      m.collectRadius = st.radius || 9.5;
      m.collectColor = st.color || '#38bdf8';
      const cur = m.collectQueue[0];
      m.hint = `前往 ${cur.name} 采集样本 (1/${m.target})`;
      setBeaconSpot(cur.x, cur.z, m.collectRadius, m.collectColor);
    } else if (m.stageType !== 'eliminate' && st.pos) {
      const [sx, sz] = campus.life.findSafeSpot(st.pos[0], st.pos[1], 1.4);
      setBeaconSpot(sx, sz, st.radius || (m.stageType === 'extract' ? 9.0 : 11.5), st.color || (m.stageType === 'extract' ? '#22c55e' : '#fbbf24'));
    } else {
      m.zoneX = null;
      m.zoneZ = null;
      m.zoneRadius = 0;
      beacon.group.visible = false;
      campus.life.setObjectiveFocus(null);
    }
    if (m.stageType === 'extract' && !bossSpawnedInStage) {
      bossSpawnedInStage = true;
      const spawned = campus.life.spawnBoss?.(camera.position, state.tier);
      if (spawned) {
        setBanner('高危警报：「变异重装督察」拦截撤离通道！', 3.6);
      }
    } else if (st.banner) {
      setBanner(st.banner);
    }
  }

  function advanceNextStage() {
    const nextIdx = state.mission.stageIdx + 1;
    if (nextIdx >= stageList.length) {
      state.victory = true;
      state.pendingChoices = null;
      state.triggerHeld = false;
      playChimeSound(true);
      finalizeRun(true);
      syncPauseState();
      return;
    }
    state.hp = Math.min(state.maxHp, state.hp + Math.round(20 * healFactor));
    playChimeSound(false);
    setMissionStage(nextIdx);
    presentUpgradeChoices();
  }

  function resetStats() {
    const perks = getCampusPerks();
    Object.assign(mods, {
      dmgMult: +(1.2 * (perks.combatDmgMult || 1.0)).toFixed(2),
      fireRateMult: 1.0,
      reloadMult: 1.0,
      magBonusRifle: 0,
      magBonusShotgun: 0,
      extraPellets: 0,
      knockBonus: 0,
      lifesteal: 0,
      speedMult: perks.moveSpeedMult || 1.0,
      boostSpeedTimer: 0,
      headshotBonus: 0,
      shockSec: 0,
      poisonResistTimer: 0,
      chainChance: 0,
      chainDmg: 0,
      pierceCount: 0,
      shieldOnKill: 0,
      petBoost: 0,
    });
    campus.life.setApocalypseModifiers?.({ bomberBias: specialMechs.has('bomber_swarm') ? 0.14 : 0 });
    // 开局按历史最高分取档，并把 setApocalypseMode 已生成的初始丧尸按新档重算变种与数值
    state.tier = getTier();
    state.score = 0;
    state.scoreCap = capForTier(state.tier);
    state.lastEndlessBossKill = 0;
    state.settled = false;
    campus.life.refreshApocalypseForTier?.(state.tier);
    campus.life.setCatCombatBoost?.(perks.catCombatBoostMult || 1.0, 1.0);
    syncSpeed();
    clearTransientFx();
    bossSpawnedInStage = false;
    state.lastGrade = 'B';
    state.maxHp = 140 + (perks.combatMaxHpBonus || 0);
    state.hp = state.maxHp;
    state.shield = 40;
    state.maxShield = 80;
    state.tacticalCharges = 3 + (perks.combatExtraTactical || 0);
    state.tacticalMax = 3 + (perks.combatExtraTactical || 0);
    state.tacticalRecharge = 0;
    state.weaponId = 'rifle';
    refillAllWeapons();
    state.kills = 0;
    state.headshots = 0;
    state.killStreak = 0;
    state.maxStreak = 0;
    state.streakTimer = 0;
    state.elapsedRunSec = 0;
    state.gameOver = false;
    state.victory = false;
    state.paused = false;
    state.fireCooldown = 0;
    state.meleeSwingTimer = 0;
    state.flashTimer = 0;
    state.recoil = 0;
    state.hitmarkerTimer = 0;
    state.hitmarkerCritical = false;
    state.damageFlash = 0;
    state.sinceDamage = 0;
    state.spawnProtectTimer = 4.0;
    state.invulnTimer = 0;
    state.triggerHeld = false;
    state.pendingChoices = null;
    state.upgradeOpenedAt = 0;
    state.activeUpgrades = [];
    state.floatingDamages = [];
    for (const vm of Object.values(viewmodels)) if (vm.flash) vm.flash.visible = false;
    muzzleLight.intensity = 0;
    setBanner('末日模式已激活（4 秒出生保护）：消灭丧尸，沿地标光柱搜寻强化！', 3.4);

    clearCrates();
    for (let i = 0; i < 3; i += 1) spawnCrateAtUnusedSpot();
    for (const d of devices) {
      d.cooldown = 0;
      d.pad.group.visible = true;
    }
    setMissionStage(0);
    syncViewmodelVisibility();
    syncPauseState();
    bindLifeCallbacks();
  }

  function enterEndlessMode() {
    if (!state.active) return;
    state.victory = false;
    state.paused = false;
    state.hp = Math.min(state.maxHp, state.hp + 40);
    // 视为新的一局：保留强化/武器/生命，重置本局统计并按最新历史最高分取档
    state.score = 0;
    state.kills = 0;
    state.headshots = 0;
    state.killStreak = 0;
    state.maxStreak = 0;
    state.streakTimer = 0;
    state.elapsedRunSec = 0;
    state.lastEndlessBossKill = 0;
    state.settled = false;
    state.tier = getTier();
    state.scoreCap = capForTier(state.tier);
    campus.life.refreshApocalypseForTier?.(state.tier);
    setMissionStage('endless');
    syncPauseState();
  }

  function setActive(nextActive) {
    state.active = Boolean(nextActive);
    gunPivot.visible = state.active;
    state.triggerHeld = false;
    if (state.active) {
      resetStats();
      ensureAudio();
    } else {
      campus.life.setOnPlayerAttack?.(null);
      campus.life.setOnZombieBlast?.(null);
      campus.life.setOnCatAttackZombie?.(null);
      clearCrates();
      clearTransientFx();
      beacon.group.visible = false;
      for (const d of devices) d.pad.group.visible = false;
      state.pendingChoices = null;
      state.upgradeOpenedAt = 0;
      state.lastGrade = 'B';
      state.paused = false;
      state.recoil = 0;
      state.flashTimer = 0;
      state.hitmarkerTimer = 0;
      state.hitmarkerCritical = false;
      state.damageFlash = 0;
      state.fireCooldown = 0;
      state.meleeSwingTimer = 0;
      state.floatingDamages = [];
      for (const vm of Object.values(viewmodels)) {
        vm.group.visible = false;
        if (vm.flash) vm.flash.visible = false;
      }
      muzzleLight.intensity = 0;
      controls?.setWalkPaused(false);
      controls?.setFpsSpeedMultiplier(1.0);
    }
  }

  function reload() {
    if (!state.active || state.gameOver || state.victory || state.pendingChoices || state.reloading) return;
    const def = WEAPON_DEFS[state.weaponId];
    if (!def || def.magBase === 0) return;
    const w = weapons[state.weaponId];
    const maxMag = getMagSize(state.weaponId);
    if (w.ammo >= maxMag) return;
    if (w.reserve <= 0) {
      if (w.ammo <= 0) setBanner('备弹耗尽！按 [3] 切换撬棍或拾取补给补充弹药', 2.2);
      return;
    }
    state.reloading = true;
    state.reloadTimer = def.reloadTime * mods.reloadMult;
    playReloadSound();
  }

  function takeDamage(amount) {
    if (!state.active || state.gameOver || state.victory || state.paused || state.pendingChoices) return;
    if (state.spawnProtectTimer > 0 || state.invulnTimer > 0) return;
    let finalAmt = mods.poisonResistTimer > 0
      ? Math.max(2, Math.round(amount * 0.45))
      : Math.max(2, Math.round(amount * 0.72));
    if (state.shield > 0) {
      const absorbed = Math.min(state.shield, finalAmt);
      state.shield -= absorbed;
      finalAmt -= absorbed;
    }
    state.hp = Math.max(0, state.hp - finalAmt);
    state.damageFlash = 0.48;
    state.sinceDamage = 0;
    state.invulnTimer = 0.55;
    playHurtSound();
    if (state.hp <= 0) {
      state.gameOver = true;
      state.triggerHeld = false;
      finalizeRun(false);
      syncPauseState();
    }
  }

  function recordKill(isHead, variantLabel, variantId = null, fromMelee = false) {
    if (!state.active || state.gameOver || state.victory) return;
    state.kills += 1;
    if (isHead) state.headshots += 1;
    state.killStreak += 1;
    state.maxStreak = Math.max(state.maxStreak, state.killStreak);
    state.streakTimer = 4.6;
    state.score = Math.min(state.scoreCap, state.score + 10 + (isHead ? 10 : 0));
    const heavyScavenge = fromMelee || variantId === 'brute' || variantId === 'boss' || variantLabel === '重装巨汉' || variantLabel === '变异重装督察';
    addAmmo(heavyScavenge ? 6 : 3, heavyScavenge ? 2 : 1);
    if (mods.lifesteal > 0) {
      const heal = Math.round((isHead ? mods.lifesteal + 4 : mods.lifesteal) * healFactor);
      state.hp = Math.min(state.maxHp, state.hp + heal);
    }
    if (mods.shieldOnKill > 0) {
      state.shield = Math.min(state.maxShield, state.shield + mods.shieldOnKill);
    }
    if (variantId === 'boss' || variantLabel === '变异重装督察') {
      state.hp = Math.min(state.maxHp, state.hp + 35);
      state.shield = Math.min(state.maxShield, state.shield + 25);
      state.tacticalCharges = Math.min(state.tacticalMax, state.tacticalCharges + 1);
      playChimeSound(true);
      setBanner('已讨伐「变异重装督察」！全状态回复并掉落强力强化！', 3.4);
      if (!state.pendingChoices) presentUpgradeChoices();
    } else if (variantLabel === '重装巨汉' || variantLabel === '毒爆体') {
      setBanner(`${isHead ? '爆头' : ''}击杀「${variantLabel}」！连杀 x${state.killStreak}`, 2.0);
    } else if (state.killStreak >= 5 && state.killStreak % 5 === 0) {
      setBanner(`狂暴连杀 x${state.killStreak}！`, 1.8);
    }
    if (state.mission.stageType === 'eliminate') {
      state.mission.progress += 1;
      if (state.mission.progress >= state.mission.target) {
        state.hp = Math.min(state.maxHp, state.hp + Math.round(20 * healFactor));
        setMissionStage(state.mission.stageIdx + 1);
      }
    } else if (state.mission.stageType === 'endless') {
      // 本局锁档：无尽不再按波次升档，改为每累计 40 杀召唤一次首领
      if (state.kills - state.lastEndlessBossKill >= 40) {
        state.lastEndlessBossKill = state.kills;
        campus.life.spawnBoss?.(camera.position, state.tier);
        setBanner('无尽尸潮首领「变异重装督察」降临！', 3.2);
      }
    }
  }

  function bindLifeCallbacks() {
    campus.life.setOnPlayerAttack(takeDamage);
    campus.life.setOnZombieBlast(({ x, y, z, blastHits }) => {
      playBlastSound();
      pushFloatingDamage(x, y + 0.6, z, '毒爆冲击!', 'crit');
      for (const h of blastHits) {
        pushFloatingDamage(h.x, h.y + 0.3, h.z, `-${h.dmg}`, h.killed ? 'crit' : 'body');
        if (h.killed) recordKill(false, h.variantLabel, h.variant);
      }
    });
    campus.life.setOnCatAttackZombie?.(({ catName, x, y, z, dmg, killed, variantLabel }) => {
      if (!state.active || state.gameOver || state.victory) return;
      spawnSparks(new THREE.Vector3(x, y, z), '#ffcf6b', 5);
      pushFloatingDamage(x, y + 0.35, z, `${catName} -${dmg}`, killed ? 'crit' : 'body');
      if (killed) recordKill(false, variantLabel);
    });
  }

  function fireSingleRay(spreadRad, dmgBody, dmgHead, knockDist, range, tracerColor) {
    const sx = (Math.random() - 0.5) * 2 * spreadRad;
    const sy = (Math.random() - 0.5) * 2 * spreadRad;
    raycaster.setFromCamera(new THREE.Vector2(sx, sy), camera);
    raycaster.far = range;

    const wallHits = raycaster.intersectObjects(obstacleMeshes, false);
    const wallDist = wallHits.length > 0 ? wallHits[0].distance : Infinity;
    const zombieHits = raycaster.intersectObjects(campus.life.zombieHitMeshes, false);

    const vm = viewmodels[state.weaponId];
    vm.group.updateWorldMatrix(true, false);
    const muzzleWorld = vm.muzzleTipLocal.clone().applyMatrix4(vm.group.matrixWorld);

    const maxTargets = 1 + mods.pierceCount;
    const hitPeds = new Set();
    const matchedHits = [];
    for (const zh of zombieHits) {
      if (zh.distance >= wallDist) break;
      const info = zh.object.userData.zombieInfo;
      if (!info || hitPeds.has(info.pedId)) continue;
      hitPeds.add(info.pedId);
      matchedHits.push(zh);
      if (matchedHits.length >= maxTargets) break;
    }

    if (matchedHits.length > 0) {
      let anyCrit = false;
      let lastPt = matchedHits[0].point;
      for (const hitZombie of matchedHits) {
        if (state.gameOver || state.victory) break;
        const { pedId, isHead } = hitZombie.object.userData.zombieInfo;
        const headMult = isHead ? 1 + mods.headshotBonus : 1;
        const dmg = Math.round((isHead ? dmgHead : dmgBody) * mods.dmgMult * headMult);
        const knockDir = raycaster.ray.direction.clone().setY(0).normalize();
        const res = campus.life.damageZombie(pedId, dmg, knockDir, {
          knockDist,
          slowSec: isHead && mods.shockSec > 0 ? mods.shockSec : 0,
          playerPos: { x: camera.position.x, z: camera.position.z },
        });
        if (!res.hit) continue;
        lastPt = hitZombie.point;
        if (isHead || res.killed) anyCrit = true;
        spawnSparks(hitZombie.point, isHead ? '#ff3c32' : '#7ac24c', 5);
        pushFloatingDamage(
          hitZombie.point.x,
          hitZombie.point.y + 0.25,
          hitZombie.point.z,
          isHead ? `爆头 -${dmg}` : `-${dmg}`,
          isHead || res.killed ? 'crit' : 'body'
        );
        if (res.killed) recordKill(isHead, res.variantLabel, res.variant);
        if (state.gameOver || state.victory) break;

        if (mods.chainChance > 0 && Math.random() < mods.chainChance) {
          const chainTarget = campus.life.getNearestZombie?.(hitZombie.point.x, hitZombie.point.z, pedId, 10.5);
          if (chainTarget && chainTarget.alive) {
            const cPos = chainTarget.model.root.position;
            const cDmg = Math.round((mods.chainDmg || 30) * mods.dmgMult);
            const cRes = campus.life.damageZombie(chainTarget.id, cDmg, null, {
              slowSec: 1.8,
              playerPos: { x: camera.position.x, z: camera.position.z },
            });
            if (cRes.hit) {
              const arcPt = new THREE.Vector3(cPos.x, cPos.y + 1.25, cPos.z);
              spawnTracer(hitZombie.point, arcPt, '#38bdf8');
              spawnSparks(arcPt, '#38bdf8', 4);
              pushFloatingDamage(cPos.x, cPos.y + 1.55, cPos.z, `电弧 -${cDmg}`, 'crit');
              if (cRes.killed) recordKill(false, cRes.variantLabel, cRes.variant);
            }
          }
        }
      }
      spawnTracer(muzzleWorld, lastPt, anyCrit ? '#ff8b6b' : tracerColor);
      return { hit: true, crit: anyCrit };
    } else if (wallHits.length > 0) {
      spawnTracer(muzzleWorld, wallHits[0].point, tracerColor);
      spawnSparks(wallHits[0].point, '#e6d4a3', 3);
    } else {
      const farPt = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, Math.min(110, range));
      spawnTracer(muzzleWorld, farPt, tracerColor);
    }
    return { hit: false, crit: false };
  }

  function throwTactical() {
    if (!state.active || state.gameOver || state.victory || state.paused || state.pendingChoices) return false;
    if (state.tacticalCharges <= 0) {
      setBanner('酸奶震爆弹充能中…', 1.6);
      return false;
    }
    state.tacticalCharges -= 1;
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const mesh = new THREE.Mesh(projGeo, projMat);
    mesh.position.copy(camera.position).addScaledVector(dir, 0.85);
    mesh.position.y -= 0.15;
    fxGroup.add(mesh);
    projectiles.push({
      mesh,
      vx: dir.x * 23,
      vy: dir.y * 23 + 4.8,
      vz: dir.z * 23,
      life: 0.95,
    });
    playWeaponSound('melee');
    return true;
  }

  function performMeleeStrike(def) {
    state.meleeSwingTimer = 0.26;
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() > 0.001) forward.normalize();

    const hits = [];
    for (const ped of campus.life.pedestrians.values()) {
      if (state.gameOver || state.victory) break;
      if (!ped.alive) continue;
      const pz = ped.model.root.position;
      const dx = pz.x - camera.position.x;
      const dz = pz.z - camera.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > def.range) continue;
      const dot = dist < 0.8 ? 1 : (dx / dist) * forward.x + (dz / dist) * forward.z;
      if (dot < 0.42) continue;

      // 检查墙体遮挡，防止隔墙挥击命中
      const toZombie = new THREE.Vector3(dx, -0.5, dz).normalize();
      raycaster.set(camera.position, toZombie);
      raycaster.far = dist;
      const wallHits = raycaster.intersectObjects(obstacleMeshes, false);
      if (wallHits.length > 0 && wallHits[0].distance < dist - 0.3) continue;

      const isHead = Math.abs(camera.rotation.x) < 0.16 && Math.random() < 0.35;
      const headMult = isHead ? 1 + mods.headshotBonus : 1;
      const dmg = Math.round((isHead ? def.dmgHead : def.dmgBody) * mods.dmgMult * headMult);
      const knockDir = new THREE.Vector3(dx, 0, dz).normalize();
      const res = campus.life.damageZombie(ped.id, dmg, knockDir, {
        knockDist: def.knock + mods.knockBonus,
        slowSec: isHead && mods.shockSec > 0 ? mods.shockSec : 0,
        playerPos: { x: camera.position.x, z: camera.position.z },
      });
      if (res.hit) {
        hits.push({ isHead, killed: res.killed });
        spawnSparks(new THREE.Vector3(pz.x, pz.y + 1.25, pz.z), isHead ? '#ff4a3d' : '#f2c15a', 6);
        pushFloatingDamage(pz.x, pz.y + 1.65, pz.z, isHead ? `重击 -${dmg}` : `-${dmg}`, isHead || res.killed ? 'crit' : 'body');
        if (res.killed) recordKill(isHead, res.variantLabel, res.variant, true);
      }
    }
    if (hits.length > 0) {
      const hasCrit = hits.some((h) => h.isHead || h.killed);
      state.hitmarkerTimer = 0.18;
      state.hitmarkerCritical = hasCrit;
      playHitSound(hasCrit);
    }
  }

  function fireOnce() {
    if (!state.active || state.gameOver || state.victory || state.paused || state.pendingChoices || state.reloading || state.fireCooldown > 0) {
      return false;
    }
    const def = WEAPON_DEFS[state.weaponId];
    if (def.magBase > 0) {
      const w = weapons[state.weaponId];
      if (w.ammo <= 0) {
        if (w.reserve > 0) {
          reload();
        } else {
          state.triggerHeld = false;
          setBanner('备弹耗尽！按 [3] 切换撬棍或拾取补给恢复弹药', 2.2);
        }
        return false;
      }
      w.ammo -= 1;
    }

    state.fireCooldown = def.fireInterval / mods.fireRateMult;
    state.recoil = state.weaponId === 'shotgun' ? 1.55 : state.weaponId === 'melee' ? 0.6 : 1.0;
    playWeaponSound(state.weaponId);

    if (state.weaponId === 'melee') {
      performMeleeStrike(def);
      return true;
    }

    const vm = viewmodels[state.weaponId];
    if (vm.flash) {
      vm.flash.visible = true;
      vm.flash.rotation.z = Math.random() * Math.PI * 2;
      muzzleLight.color.set(state.weaponId === 'shotgun' ? '#ffae52' : '#ffd26b');
      muzzleLight.intensity = state.weaponId === 'shotgun' ? 8.0 : 5.5;
      state.flashTimer = 0.05;
    }

    const pelletCount = state.weaponId === 'shotgun' ? def.pellets + mods.extraPellets : def.pellets;
    const tracerColor = state.weaponId === 'shotgun' ? '#ffbb66' : '#ffe599';
    let anyHit = false;
    let anyCrit = false;
    for (let i = 0; i < pelletCount; i += 1) {
      if (state.gameOver || state.victory) break;
      const r = fireSingleRay(def.spread, def.dmgBody, def.dmgHead, def.knock + mods.knockBonus, def.range, tracerColor);
      if (r.hit) anyHit = true;
      if (r.crit) anyCrit = true;
    }
    if (anyHit) {
      state.hitmarkerTimer = 0.16;
      state.hitmarkerCritical = anyCrit;
      playHitSound(anyCrit);
    }

    if (def.magBase > 0 && weapons[state.weaponId].ammo === 0) reload();
    return true;
  }

  function update(dt, elapsed, isMoving = false) {
    const stepDt = Math.max(0, Math.min(Number.isFinite(dt) ? dt : 0.016, 0.06));

    // 清理弹道、火花与飘字生命周期
    for (let i = tracers.length - 1; i >= 0; i -= 1) {
      const t = tracers[i];
      t.age += stepDt;
      t.line.material.opacity = Math.max(0, 1 - t.age / t.life);
      if (t.age >= t.life) {
        fxGroup.remove(t.line);
        t.line.geometry.dispose();
        t.line.material.dispose();
        tracers.splice(i, 1);
      }
    }
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.age += stepDt;
      s.vy -= 12 * stepDt;
      s.mesh.position.x += s.vx * stepDt;
      s.mesh.position.y = Math.max(0.05, s.mesh.position.y + s.vy * stepDt);
      s.mesh.position.z += s.vz * stepDt;
      s.mesh.material.opacity = Math.max(0, 1 - s.age / s.life);
      if (s.age >= s.life) {
        fxGroup.remove(s.mesh);
        s.mesh.material.dispose();
        sparks.splice(i, 1);
      }
    }
    for (let i = state.floatingDamages.length - 1; i >= 0; i -= 1) {
      const fd = state.floatingDamages[i];
      fd.age += stepDt;
      fd.y += stepDt * 1.45;
      if (fd.age >= fd.life) state.floatingDamages.splice(i, 1);
    }

    if (!state.active) return;
    if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - stepDt);
    if (state.damageFlash > 0) state.damageFlash = Math.max(0, state.damageFlash - stepDt * 1.3);
    if (state.hitmarkerTimer > 0) state.hitmarkerTimer -= stepDt;
    if (state.flashTimer > 0) {
      state.flashTimer -= stepDt;
      if (state.flashTimer <= 0) {
        for (const vm of Object.values(viewmodels)) if (vm.flash) vm.flash.visible = false;
        muzzleLight.intensity = 0;
      }
    }

    if (state.paused || state.gameOver || state.victory || state.pendingChoices) return;

    state.elapsedRunSec += stepDt;
    if (state.spawnProtectTimer > 0) state.spawnProtectTimer = Math.max(0, state.spawnProtectTimer - stepDt);
    if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - stepDt);
    if (state.fireCooldown > 0) state.fireCooldown -= stepDt;
    if (state.meleeSwingTimer > 0) state.meleeSwingTimer = Math.max(0, state.meleeSwingTimer - stepDt);
    if (state.streakTimer > 0) {
      state.streakTimer -= stepDt;
      if (state.streakTimer <= 0) state.killStreak = 0;
    }

    state.sinceDamage += stepDt;
    if (state.sinceDamage > 6.0 && state.hp < state.maxHp) {
      state.hp = Math.min(state.maxHp, state.hp + 2.5 * stepDt);
    }

    if (state.reloading) {
      state.reloadTimer -= stepDt;
      if (state.reloadTimer <= 0) {
        state.reloading = false;
        const w = weapons[state.weaponId];
        const need = Math.max(0, getMagSize(state.weaponId) - w.ammo);
        const load = Math.min(need, w.reserve);
        w.ammo += load;
        w.reserve -= load;
      }
    }

    if (state.triggerHeld && WEAPON_DEFS[state.weaponId].auto && !state.reloading) {
      fireOnce();
      if (state.paused || state.pendingChoices || state.gameOver || state.victory) return;
    }

    // 补给箱旋转与自动拾取判定
    for (let i = activeCrates.length - 1; i >= 0; i -= 1) {
      const crate = activeCrates[i];
      crate.mesh.cross.rotation.y += stepDt * 2.2;
      crate.mesh.cross.position.y = 1.38 + Math.sin(elapsed * 3.5 + crate.x) * 0.1;
      const dist = Math.hypot(camera.position.x - crate.x, camera.position.z - crate.z);
      if (dist <= 2.65) {
        fxGroup.remove(crate.mesh.group);
        activeCrates.splice(i, 1);
        crateRespawnQueue.push(15.0);
        state.hp = Math.min(state.maxHp, state.hp + Math.round(35 * healFactor));
        state.tacticalCharges = Math.min(state.tacticalMax, state.tacticalCharges + 1);
        refillAllWeapons();
        playChimeSound(false);
        presentUpgradeChoices();
        if (state.paused || state.pendingChoices || state.gameOver || state.victory) return;
        break;
      }
    }
    for (let i = crateRespawnQueue.length - 1; i >= 0; i -= 1) {
      crateRespawnQueue[i] -= stepDt;
      if (crateRespawnQueue[i] <= 0) {
        crateRespawnQueue.splice(i, 1);
        spawnCrateAtUnusedSpot();
      }
    }

    if (mods.poisonResistTimer > 0) mods.poisonResistTimer = Math.max(0, mods.poisonResistTimer - stepDt);
    if (mods.boostSpeedTimer > 0) {
      mods.boostSpeedTimer = Math.max(0, mods.boostSpeedTimer - stepDt);
      if (mods.boostSpeedTimer <= 0) syncSpeed();
    }
    if (state.tacticalCharges < state.tacticalMax) {
      state.tacticalRecharge += stepDt;
      if (state.tacticalRecharge >= 22) {
        state.tacticalRecharge = 0;
        state.tacticalCharges += 1;
      }
    }

    // 4 号位战术投掷物飞行与落地引爆
    for (let i = projectiles.length - 1; i >= 0; i -= 1) {
      const p = projectiles[i];
      p.life -= stepDt;
      const prevPos = p.mesh.position.clone();
      p.vy -= 18 * stepDt;
      const nextPos = prevPos.clone();
      nextPos.x += p.vx * stepDt;
      nextPos.y += p.vy * stepDt;
      nextPos.z += p.vz * stepDt;
      const seg = nextPos.clone().sub(prevPos);
      const segLen = seg.length();
      let hitWall = false;
      if (segLen > 1e-4) {
        raycaster.set(prevPos, seg.divideScalar(segLen));
        raycaster.far = segLen;
        const wallHits = raycaster.intersectObjects(obstacleMeshes, false);
        if (wallHits.length > 0) {
          p.mesh.position.copy(prevPos).addScaledVector(seg, Math.max(0, wallHits[0].distance - 0.05));
          hitWall = true;
        } else {
          p.mesh.position.copy(nextPos);
        }
      } else {
        p.mesh.position.copy(nextPos);
      }
      p.mesh.rotation.x += stepDt * 8;
      const gy = campus.life.getGroundY(p.mesh.position.x, p.mesh.position.z);
      if (hitWall || p.life <= 0 || p.mesh.position.y <= gy + 0.16) {
        const bx = p.mesh.position.x;
        const by = Math.max(gy + 0.1, p.mesh.position.y);
        const bz = p.mesh.position.z;
        fxGroup.remove(p.mesh);
        projectiles.splice(i, 1);
        playBlastSound();
        spawnSparks(new THREE.Vector3(bx, by, bz), '#38bdf8', 10);
        const hits = campus.life.stunBlastAt?.(bx, bz, 9.5, Math.round(70 * mods.dmgMult), 7.5, 3.6) || [];
        for (const h of hits) {
          pushFloatingDamage(h.x, h.y + 0.3, h.z, `震爆 -${h.dmg}`, 'crit');
          if (h.killed) recordKill(false, h.variantLabel, h.variant);
        }
        if (state.paused || state.pendingChoices || state.gameOver || state.victory) return;
      }
    }

    // 校园特色战术装置触发与冷却视觉同步（广播诱敌 / 水压冲击阀 / 抗毒血清箱 / 食堂能量站）
    for (const d of devices) {
      if (d.cooldown > 0) d.cooldown = Math.max(0, d.cooldown - stepDt);
      if (!d.pad.group.visible) continue;
      const ready = d.cooldown <= 0;
      d.pad.ringMat.opacity = ready ? 0.88 : 0.25;
      d.pad.innerMat.opacity = ready ? 0.14 : 0.04;
      d.pad.pillarMat.opacity = ready ? 0.28 : 0.06;
      const distD = Math.hypot(camera.position.x - d.x, camera.position.z - d.z);
      if (distD <= 3.0 && ready) {
        const isHydroSurge = specialMechs.has('hydro_surge') && d.type === 'water_valve';
        d.cooldown = isHydroSurge ? Math.max(10, (d.cdSec || 18) - 5) : (d.cdSec || 22);
        playChimeSound(false);
        if (d.type === 'broadcast_lure') {
          const lureSec = specialMechs.has('lure_amplify') ? 14 : 10;
          campus.life.lureZombiesTo(d.x, d.z, lureSec);
          if (specialMechs.has('lure_amplify')) {
            campus.life.repelZombiesFrom(d.x, d.z, 22, 0, 2.5);
          }
          setBanner(d.msg || `${d.name}广播诱敌启动！尸潮正向声源聚拢！`, 3.2);
        } else if (d.type === 'water_valve') {
          const hits = isHydroSurge
            ? (campus.life.stunBlastAt?.(d.x, d.z, 28, Math.round(38 * mods.dmgMult), 16, 5.2) || [])
            : [];
          const hitCnt = isHydroSurge ? hits.length : campus.life.repelZombiesFrom(d.x, d.z, 24, 14, 4.5);
          for (const h of hits) {
            pushFloatingDamage(h.x, h.y + 0.3, h.z, `水压 -${h.dmg}`, 'crit');
            if (h.killed) recordKill(false, h.variantLabel, h.variant);
          }
          setBanner(d.msg || `${d.name}高压水柱冲击！击退并减速 ${hitCnt} 只丧尸！`, 3.2);
        } else if (d.type === 'antidote_crate') {
          state.hp = Math.min(state.maxHp, state.hp + Math.round(38 * healFactor));
          mods.poisonResistTimer = 15;
          if (specialMechs.has('bomber_swarm')) {
            state.shield = Math.min(state.maxShield, state.shield + 16);
            mods.boostSpeedTimer = Math.max(mods.boostSpeedTimer, 8);
            syncSpeed();
          }
          setBanner(d.msg || `${d.name}：已注射抗毒血清，恢复生命并减伤 15 秒！`, 3.2);
        } else if (d.type === 'canteen_boost') {
          state.hp = Math.min(state.maxHp, state.hp + Math.round(45 * healFactor));
          if (specialMechs.has('canteen_boost')) {
            state.shield = Math.min(state.maxShield, state.shield + 20);
          }
          state.tacticalCharges = Math.min(state.tacticalMax, state.tacticalCharges + 1);
          mods.boostSpeedTimer = specialMechs.has('canteen_boost') ? 14 : 10;
          syncSpeed();
          refillAllWeapons();
          setBanner(d.msg || `${d.name}能量补给：满弹回血并激活移速增幅！`, 3.2);
        }
      }
    }

    // 任务阶段进度判定（collect / holdout / extract）
    const m = state.mission;
    m.contested = false;
    m.contestedCount = 0;
    m.awaitingBoss = false;
    if (m.zoneX !== null && m.zoneZ !== null) {
      const distObj = Math.hypot(camera.position.x - m.zoneX, camera.position.z - m.zoneZ);
      m.insideZone = distObj <= m.zoneRadius;
      if (m.stageType === 'collect') {
        if (m.insideZone) {
          m.collectDwell += stepDt;
          if (m.collectDwell >= 1.6) {
            m.collectDwell = 0;
            m.progress += 1;
            m.collectIndex += 1;
            state.hp = Math.min(state.maxHp, state.hp + 18);
            playChimeSound(false);
            if (m.collectIndex >= m.collectQueue.length) {
              advanceNextStage();
            } else {
              const nxt = m.collectQueue[m.collectIndex];
              m.hint = `前往 ${nxt.name} 采集样本 (${m.collectIndex + 1}/${m.target})`;
              setBeaconSpot(nxt.x, nxt.z, m.collectRadius || 9.5, m.collectColor || '#38bdf8');
              setBanner(`已获取样本！下一采样点：${nxt.name}`);
            }
          }
        }
      } else if (m.insideZone) {
        if (m.stageType === 'extract') {
          const bossState = campus.life.getBossState?.();
          if (bossState && bossState.alive && m.progress >= m.target - 0.15) {
            m.progress = m.target - 0.15;
            m.awaitingBoss = true;
          } else {
            m.progress += stepDt;
            if (m.progress >= m.target) advanceNextStage();
          }
        } else {
          const inZoneZombies = campus.life.countAliveZombiesInRadius?.(m.zoneX, m.zoneZ, m.zoneRadius + 0.5) || 0;
          if (inZoneZombies >= 2) {
            m.contested = true;
            m.contestedCount = inZoneZombies;
          } else {
            m.progress += inZoneZombies === 1 ? stepDt * 0.5 : stepDt;
            if (m.progress >= m.target) advanceNextStage();
          }
        }
      }
    }

    // 当前武器第一人称动画
    state.recoil = Math.max(0, state.recoil - stepDt * 7.5);
    const vm = viewmodels[state.weaponId];
    const g = vm.group;
    const bobAmp = isMoving ? 0.014 : 0.003;
    const bobFreq = isMoving ? 11.0 : 2.2;
    if (state.weaponId === 'melee') {
      const swingP = state.meleeSwingTimer > 0 ? Math.sin((1 - state.meleeSwingTimer / 0.26) * Math.PI) : 0;
      g.position.set(
        Math.cos(elapsed * bobFreq * 0.5) * bobAmp - swingP * 0.14,
        Math.sin(elapsed * bobFreq) * bobAmp - swingP * 0.08,
        -swingP * 0.22
      );
      g.rotation.set(-swingP * 1.15, swingP * 0.45, swingP * 0.65);
    } else {
      g.position.set(
        Math.cos(elapsed * bobFreq * 0.5) * bobAmp,
        Math.sin(elapsed * bobFreq) * bobAmp - (state.reloading ? 0.08 : 0),
        state.recoil * 0.055
      );
      g.rotation.set(state.recoil * 0.14 - (state.reloading ? 0.45 : 0), 0, state.reloading ? 0.35 : 0);
    }
  }

  function getWeaponInfo() {
    const def = WEAPON_DEFS[state.weaponId];
    const maxMag = getMagSize(state.weaponId);
    const w = weapons[state.weaponId];
    return {
      id: state.weaponId,
      name: def.name,
      ammo: def.magBase > 0 ? w.ammo : 0,
      reserve: def.magBase > 0 ? w.reserve : 0,
      maxMag,
      unlimited: def.magBase === 0,
      crossSpread: def.crossSpread,
    };
  }

  function getRadarSnapshot() {
    return {
      crates: activeCrates.map((c) => ({ x: c.x, z: c.z, name: c.name })),
      devices: devices.map((d) => ({ x: d.x, z: d.z, name: d.name, ready: d.cooldown <= 0, cooldown: Math.ceil(d.cooldown) })),
      boss: campus.life.getBossState?.() || null,
      objective: state.mission.zoneX !== null
        ? { x: state.mission.zoneX, z: state.mission.zoneZ, radius: state.mission.zoneRadius, color: state.mission.color }
        : null,
      zombies: campus.life.getZombieRadarPoints(),
    };
  }

  function drinkYogurt(yogurtName = '扬大酸奶') {
    if (!state.active || state.gameOver || state.victory || state.paused || state.pendingChoices) return false;
    const heal = Math.round(28 * healFactor);
    state.hp = Math.min(state.maxHp, state.hp + heal);
    state.shield = Math.min(state.maxShield, state.shield + 12);
    weapons.rifle.ammo = getMagSize('rifle');
    weapons.shotgun.ammo = getMagSize('shotgun');
    state.reloading = false;
    state.reloadTimer = 0;
    addAmmo(60, 12);
    setBanner(`饮用「${yogurtName}」：生命 +${heal}、护盾 +12 并补充大量弹药！`, 2.8);
    playChimeSound(false);
    return true;
  }

  return {
    state,
    WEAPON_DEFS,
    setActive,
    switchWeapon,
    cycleWeapon,
    fireOnce,
    throwTactical,
    reload,
    applyUpgrade,
    enterEndlessMode,
    resetStats,
    drinkYogurt,
    setPaused(val) {
      state.paused = Boolean(val);
      syncPauseState();
    },
    dispose() {
      clearCrates();
      clearTransientFx();
      scene.remove(fxGroup);
      disposeObject3D(fxGroup);
      camera.remove(muzzleLight);
      camera.remove(gunPivot);
      disposeObject3D(gunPivot);
      sparkGeo.dispose();
      projGeo.dispose();
      projMat.dispose();
      for (const asset of Object.values(crateAssets)) {
        if (asset && typeof asset.dispose === 'function') asset.dispose();
      }
      audio.dispose();
    },
    getWeaponInfo,
    getMagSize,
    getRadarSnapshot,
    update,
  };
}
