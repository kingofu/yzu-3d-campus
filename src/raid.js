// 「凌晨」搜打撤模式引擎：四章关卡、声噪警戒、容器开箱、负重与安全格背包、多撤离点与局外仓库。
import * as THREE from 'three';
import { disposeObject3D } from './scene.js';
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

export const DAWN_STASH_STORAGE_KEY = 'yzu_dawn_stash_v1';

export const DAWN_CHAPTERS = [
  {
    chapter: 1,
    key: 'ch1',
    name: '第一章 · 凌晨摸金',
    recommendedCampus: 'hehuachi',
    altCampus: 'jiangyangnan',
    summary: '低压潜行教学：搜刮试剂与铜鼎珍品，熟悉负重与安全格取舍。',
  },
  {
    chapter: 2,
    key: 'ch2',
    name: '第二章 · 宵禁行动',
    recommendedCampus: 'shouxi',
    altCampus: 'jiangyangbei',
    summary: '避开主干道宵禁警戒圈，善用消音器与广播站引怪反制巡逻尸潮。',
  },
  {
    chapter: 3,
    key: 'ch3',
    name: '第三章 · 闭馆奇袭',
    recommendedCampus: 'wenhuilu',
    altCampus: null,
    summary: '强攻双红机密保险箱触发闭馆警报，夺取门禁卡抢门突围。',
  },
  {
    chapter: 4,
    key: 'ch4',
    name: '第四章 · 死线撤离',
    recommendedCampus: 'yangzijin',
    altCampus: null,
    summary: '270秒早八倒计时大考！最后60秒全图铃声狂暴并刷新首领追猎。',
  },
];

export const DAWN_ARMORY_ITEMS = [
  { id: 'suppressor', name: '消音枪口组件', badge: '潜行', cost: 400, desc: '开火惊动半径降至 15m，显着减少引怪围攻' },
  { id: 'bigPack', name: '军用扩容背囊', badge: '扩容', cost: 650, desc: '主背包扩展为 12 格，安全格扩容至 3 格' },
  { id: 'vest', name: '校园防刺护甲', badge: '防护', cost: 550, desc: '入场携带 45 点能量护盾并减免 12% 伤害' },
  { id: 'medKit', name: '随身应急药箱', badge: '续航', cost: 500, desc: '生命上限提升至 125，额外配备 1 枚震爆弹' },
];

const LOOT_TABLE = {
  green: [
    { id: 'loot_draft', name: '过期高数演算草稿', tier: 'green', value: 90, weight: 0.5, desc: '背面写满期末重点，学长愿意高价收购' },
    { id: 'loot_gloves', name: '实验室无尘丁腈手套', tier: 'green', value: 140, weight: 0.6, desc: '基础科研耗材，轻便好带' },
    { id: 'loot_mag', name: '备用不锈钢弹匣', tier: 'green', value: 170, weight: 0.9, desc: '实用战术配件，稳健变现' },
    { id: 'loot_bag', name: '扬大纪念帆布袋', tier: 'green', value: 220, weight: 0.7, desc: '印有校徽线稿的帆布手提袋' },
    { id: 'loot_yogurt', name: '深夜加浓扬大酸奶', tier: 'yogurt', value: 260, weight: 0.4, desc: '既可按 [Q] 立即恢复并免负重加速，也可带出高价变现' },
  ],
  blue: [
    { id: 'loot_caliper', name: '精密水文游标卡尺', tier: 'blue', value: 460, weight: 1.3, desc: '实验室精测仪表，分量不轻' },
    { id: 'loot_tubes', name: '低温冷藏血清试管组', tier: 'blue', value: 690, weight: 1.5, desc: '保存完好的生科低温采样管' },
    { id: 'loot_emblem', name: '校史馆青铜纪念徽章', tier: 'blue', value: 840, weight: 1.4, desc: '极具收藏价值的纪念青铜牌' },
    { id: 'loot_probiotic', name: '康源益生菌原浆盒', tier: 'blue', value: 960, weight: 1.8, desc: '被学术耽误的乳业巨头限定原浆礼盒' },
    { id: 'loot_keycard', name: '校园通用门禁卡', tier: 'key', value: 620, weight: 0.2, desc: '携带可刷开「门禁卡专属」近点秘密撤离闸口' },
  ],
  redSub: [
    { id: 'loot_gold_seal', name: '金箔校园印章礼盒', tier: 'red', value: 2150, weight: 2.3, desc: '高净值藏品，推荐优先收入裤袋安全格' },
    { id: 'loot_microfilm', name: '百年古籍微缩胶片盒', tier: 'red', value: 2650, weight: 2.1, desc: '轻量化珍稀学术资料藏品' },
  ],
};

export function loadDawnStash() {
  try {
    const raw = window.localStorage.getItem(DAWN_STASH_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const safeParsed = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    const safeRecords = safeParsed.records && typeof safeParsed.records === 'object' && !Array.isArray(safeParsed.records)
      ? safeParsed.records
      : {};
    return {
      credits: typeof safeParsed.credits === 'number' && Number.isFinite(safeParsed.credits) && safeParsed.credits >= 0
        ? safeParsed.credits
        : 650,
      purchased: Array.isArray(safeParsed.purchased) ? safeParsed.purchased : [],
      equipped: Array.isArray(safeParsed.equipped) ? safeParsed.equipped : [],
      completedChapters: Array.isArray(safeParsed.completedChapters) ? safeParsed.completedChapters : [],
      records: safeRecords,
    };
  } catch {
    return { credits: 650, purchased: [], equipped: [], completedChapters: [], records: {} };
  }
}

export function saveDawnStash(stash) {
  try {
    window.localStorage.setItem(DAWN_STASH_STORAGE_KEY, JSON.stringify(stash));
  } catch {
    // 忽略无痕模式异常
  }
}

export function createDawnRaidMode({ scene, camera, campus, controls, data = {}, onRunEnd = null }) {
  const cfg = data?.凌晨配置 || {};
  const chapterNum = Number(cfg.章节编号) || 1;
  const chapterLabel = cfg.章节短名 || '第一章 · 凌晨摸金';
  const timeLimitSec = typeof cfg.限时秒数 === 'number' ? cfg.限时秒数 : null;
  const alertMult = Number(cfg.警戒系数) || 1.0;
  const activeZombieLimit = Number(cfg.刷怪上限) || 22;
  const bigRedSpec = cfg.大红物品 || { id: 'red_campus_relic', name: '扬大秘藏金匣', value: 3200, weight: 2.8, tier: 'red', desc: '校区高价值传世藏品' };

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
  fxGroup.name = '凌晨搜打撤特效与容器';
  scene.add(fxGroup);

  const audio = createWeaponAudio();
  const { ensureAudio, playWeaponSound, playHitSound, playReloadSound, playHurtSound, playBlastSound, playChimeSound } = audio;

  const obstacleMeshes = [];
  campus.buildingsGroup.traverse((obj) => {
    if (obj.isMesh) obstacleMeshes.push(obj);
  });

  // 三档物资箱视觉资产（绿=生活、蓝=实验、红=机密大红）
  const crateThemes = {
    green: createCrateSharedAssets('#22c55e', '#264438'),
    blue: createCrateSharedAssets('#38bdf8', '#233b4d'),
    red: createCrateSharedAssets('#ef4444', '#4d2326'),
  };

  const containers = (cfg.容器 || []).map((c, idx) => {
    const [cx, cz] = campus.life.findSafeSpot(c.pos[0], c.pos[1], 1.3);
    const tier = c.tier === 'red' || c.tier === 'blue' ? c.tier : 'green';
    const mesh = buildCrateMesh(crateThemes[tier]);
    mesh.group.position.set(cx, campus.life.getGroundY(cx, cz), cz);
    mesh.group.visible = false;
    fxGroup.add(mesh.group);
    return {
      ...c,
      tier,
      x: cx,
      z: cz,
      isBigRedHolder: tier === 'red' && idx === 0,
      opened: false,
      alarmTriggered: false,
      mesh,
    };
  });
  // 保底确保首个红箱（无红箱则最高档箱）携带校区核心大红
  if (containers.length > 0 && !containers.some((c) => c.isBigRedHolder)) {
    const pick = containers.find((c) => c.tier === 'red') || containers.find((c) => c.tier === 'blue') || containers[0];
    pick.isBigRedHolder = true;
  }

  const curfewZones = (cfg.警戒区 || []).map((z) => {
    const [zx, zz] = campus.life.findSafeSpot(z.pos[0], z.pos[1], 1.2);
    const radius = z.radius || 18;
    const beacon = buildObjectiveBeaconMesh('#f59e0b');
    beacon.group.scale.set(radius / 11.5, 0.35, radius / 11.5);
    beacon.group.position.set(zx, campus.life.getGroundY(zx, zz), zz);
    beacon.pillarMat.opacity = 0.08;
    beacon.innerMat.opacity = 0.08;
    beacon.group.visible = false;
    fxGroup.add(beacon.group);
    return { ...z, x: zx, z: zz, radius, beacon, dwell: 0, cooldown: 0 };
  });

  const extracts = (cfg.撤离点 || []).map((ext) => {
    const [ex, ez] = campus.life.findSafeSpot(ext.pos[0], ext.pos[1], 1.4);
    const radius = ext.radius || 9.5;
    const initColor = ext.type === 'always' ? '#22c55e' : ext.type === 'keycard' ? '#a855f7' : '#f59e0b';
    const beacon = buildObjectiveBeaconMesh(initColor);
    beacon.group.scale.set(radius / 11.5, 0.88, radius / 11.5);
    beacon.group.position.set(ex, campus.life.getGroundY(ex, ez), ez);
    beacon.group.visible = false;
    fxGroup.add(beacon.group);
    return { ...ext, x: ex, z: ez, radius, beacon, alarmTriggered: false };
  });

  const tracers = [];
  const sparks = [];
  const projectiles = [];
  const sparkGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
  sparkGeo.userData.shared = true;
  const projGeo = new THREE.SphereGeometry(0.18, 10, 10);
  projGeo.userData.shared = true;
  const projMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.9, roughness: 0.25 });
  projMat.userData.shared = true;
  const raycaster = new THREE.Raycaster();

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

  let uidCounter = 1;
  const makeLoot = (tpl) => ({ ...tpl, uid: `loot_${uidCounter++}` });

  const weapons = { rifle: { ammo: 30, reserve: 180 }, shotgun: { ammo: 6, reserve: 36 }, melee: { ammo: 0, reserve: 0 } };
  function addAmmo(rifleAdd = 0, shotgunAdd = 0) {
    if (rifleAdd > 0) weapons.rifle.reserve = Math.min(210, weapons.rifle.reserve + rifleAdd);
    if (shotgunAdd > 0) weapons.shotgun.reserve = Math.min(42, weapons.shotgun.reserve + shotgunAdd);
  }
  const state = {
    active: false,
    paused: false,
    chapterNum,
    chapterLabel,
    timeLimitSec,
    hp: 100,
    maxHp: 100,
    shield: 0,
    maxShield: 60,
    weaponId: 'rifle',
    reloading: false,
    reloadTimer: 0,
    tacticalCharges: 2,
    tacticalMax: 3,
    tacticalRecharge: 0,
    kills: 0,
    headshots: 0,
    elapsedRunSec: 0,
    finished: false,
    victory: false,
    endReason: '',
    lastResult: null,
    fireCooldown: 0,
    meleeSwingTimer: 0,
    flashTimer: 0,
    recoil: 0,
    hitmarkerTimer: 0,
    hitmarkerCritical: false,
    damageFlash: 0,
    spawnProtectTimer: 0,
    invulnTimer: 0,
    triggerHeld: false,
    bannerText: '',
    bannerTimer: 0,
    floatingDamages: [],
    hasSuppressor: false,
    dmgTakenMult: 1.0,
    yogurtSurgeTimer: 0,
    stormTriggered: false,
    stormBossTimer: 0,
    maxBagSlots: 8,
    maxSafeSlots: 2,
    backpack: [],
    securePocket: [],
    pendingLoot: [],
    activeBox: null, // { id, name, tier, progress, duration }
    activeExtract: null, // { id, name, progress, target, lockedMsg }
  };

  function setBanner(text, sec = 2.8) {
    state.bannerText = text;
    state.bannerTimer = sec;
  }

  function pushFloatingDamage(x, y, z, text, kind = 'body') {
    state.floatingDamages.push({ x, y, z, text, kind, age: 0, life: 0.72 });
    if (state.floatingDamages.length > 26) state.floatingDamages.shift();
  }

  function allOwnedItems() {
    return [...state.backpack, ...state.securePocket];
  }

  function hasKeycard() {
    return allOwnedItems().some((it) => it.tier === 'key');
  }

  function getTotalWeight() {
    const bagW = state.backpack.reduce((a, b) => a + (b.weight || 0), 0);
    const safeW = state.securePocket.reduce((a, b) => a + (b.weight || 0) * 0.4, 0);
    return +(bagW + safeW).toFixed(1);
  }

  function getSpeedMultiplier() {
    if (state.yogurtSurgeTimer > 0) return 1.24;
    const excess = Math.max(0, getTotalWeight() - 4.5);
    return Math.max(0.72, +(1.0 - excess * 0.036).toFixed(2));
  }

  function syncSpeed() {
    controls?.setFpsSpeedMultiplier(getSpeedMultiplier());
  }

  function syncPauseState() {
    const paused = Boolean(state.paused || state.finished);
    campus.life.setApocalypsePaused(paused);
    controls?.setWalkPaused(paused);
    if (paused && document.pointerLockElement) document.exitPointerLock?.();
  }

  function syncViewmodelVisibility() {
    for (const [id, vm] of Object.entries(viewmodels)) {
      vm.group.visible = state.active && id === state.weaponId;
      if (vm.flash && id !== state.weaponId) vm.flash.visible = false;
    }
  }

  function switchWeapon(nextId) {
    if (!state.active || state.finished || state.paused || !WEAPON_DEFS[nextId]) return;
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
    switchWeapon(order[(idx + dir + order.length) % order.length]);
  }

  function reload() {
    if (!state.active || state.finished || state.paused || state.reloading) return;
    const def = WEAPON_DEFS[state.weaponId];
    if (!def || def.magBase === 0) return;
    const w = weapons[state.weaponId];
    if (w.ammo >= def.magBase) return;
    if (w.reserve <= 0) {
      if (w.ammo <= 0) setBanner('备弹耗尽！按 [3] 切换撬棍或搜刮物资箱补充弹药', 2.2);
      return;
    }
    state.reloading = true;
    state.reloadTimer = def.reloadTime;
    playReloadSound();
  }

  function packLootItem(item) {
    if (item.tier === 'red' || item.tier === 'key') {
      if (state.securePocket.length < state.maxSafeSlots) {
        state.securePocket.push(item);
        return 'secure';
      }
    }
    if (state.backpack.length < state.maxBagSlots) {
      state.backpack.push(item);
      syncSpeed();
      return 'backpack';
    }
    if (state.securePocket.length < state.maxSafeSlots) {
      state.securePocket.push(item);
      syncSpeed();
      return 'secure';
    }
    state.pendingLoot.push(item);
    return 'overflow';
  }

  function rollContainerLoot(box) {
    const rolled = [];
    if (box.isBigRedHolder) {
      rolled.push(makeLoot(bigRedSpec));
    } else if (box.tier === 'red') {
      const pick = LOOT_TABLE.redSub[Math.floor(Math.random() * LOOT_TABLE.redSub.length)];
      rolled.push(makeLoot(pick));
      rolled.push(makeLoot(LOOT_TABLE.blue[Math.floor(Math.random() * LOOT_TABLE.blue.length)]));
    } else if (box.tier === 'blue') {
      const pool = LOOT_TABLE.blue;
      rolled.push(makeLoot(pool[Math.floor(Math.random() * pool.length)]));
      if (Math.random() < 0.45) {
        rolled.push(makeLoot(LOOT_TABLE.green[Math.floor(Math.random() * LOOT_TABLE.green.length)]));
      }
    } else {
      const cnt = Math.random() < 0.45 ? 2 : 1;
      for (let i = 0; i < cnt; i += 1) {
        rolled.push(makeLoot(LOOT_TABLE.green[Math.floor(Math.random() * LOOT_TABLE.green.length)]));
      }
    }
    if (chapterNum >= 2 && box.tier === 'blue' && !hasKeycard() && Math.random() < 0.45) {
      const keyTpl = LOOT_TABLE.blue.find((x) => x.tier === 'key');
      if (keyTpl) rolled.push(makeLoot(keyTpl));
    }
    return rolled;
  }

  function finalizeRaid(isVictory, reason) {
    if (state.finished) return;
    state.finished = true;
    state.victory = isVictory;
    state.endReason = reason;
    state.triggerHeld = false;
    playChimeSound(isVictory);

    const safeValue = state.securePocket.reduce((a, b) => a + b.value, 0);
    const bagValue = state.backpack.reduce((a, b) => a + b.value, 0);
    const earnedCredits = isVictory ? safeValue + bagValue : safeValue;
    const lostCredits = isVictory ? 0 : bagValue;
    const keptItems = isVictory ? allOwnedItems() : [...state.securePocket];

    const stash = loadDawnStash();
    stash.credits += earnedCredits;
    if (isVictory && !stash.completedChapters.includes(chapterNum)) {
      stash.completedChapters.push(chapterNum);
    }
    const prevRec = stash.records[chapterNum] || { clears: 0, bestValue: 0, bestSec: null };
    prevRec.bestValue = Math.max(prevRec.bestValue, earnedCredits);
    if (isVictory) {
      prevRec.clears += 1;
      if (prevRec.bestSec === null || Math.round(state.elapsedRunSec) < prevRec.bestSec) {
        prevRec.bestSec = Math.round(state.elapsedRunSec);
      }
    }
    stash.records[chapterNum] = prevRec;
    saveDawnStash(stash);

    state.lastResult = {
      victory: isVictory,
      chapterNum,
      chapterLabel,
      reason,
      earnedCredits,
      lostCredits,
      keptCount: keptItems.length,
      totalCredits: stash.credits,
      elapsedSec: Math.round(state.elapsedRunSec),
      kills: state.kills,
    };
    onRunEnd?.(state.lastResult);
    syncPauseState();
  }

  function takeDamage(amount) {
    if (!state.active || state.finished || state.paused) return;
    if (state.spawnProtectTimer > 0 || state.invulnTimer > 0) return;
    let finalAmt = Math.max(1, Math.round(amount * state.dmgTakenMult));
    if (state.shield > 0) {
      const absorbed = Math.min(state.shield, finalAmt);
      state.shield -= absorbed;
      finalAmt -= absorbed;
    }
    state.hp = Math.max(0, state.hp - finalAmt);
    state.damageFlash = 0.45;
    state.invulnTimer = 0.45;
    playHurtSound();
    if (state.hp <= 0) {
      finalizeRaid(false, '生命归零撤离失败！仅保留裤袋安全格内物资。');
    }
  }

  function recordKill(isHead, variantLabel, fromMelee = false) {
    if (!state.active || state.finished) return;
    state.kills += 1;
    if (isHead) state.headshots += 1;
    const heavyScavenge = fromMelee || variantLabel === '重装巨汉' || variantLabel === '变异重装督察';
    addAmmo(heavyScavenge ? 5 : 2, heavyScavenge ? 2 : 1);
    if (variantLabel === '变异重装督察' || (variantLabel === '重装巨汉' && Math.random() < 0.5)) {
      const keyTpl = LOOT_TABLE.blue.find((x) => x.tier === 'key');
      if (keyTpl && !hasKeycard()) {
        const res = packLootItem(makeLoot(keyTpl));
        setBanner(`击败「${variantLabel}」缴获「校园通用门禁卡」（已放入${res === 'secure' ? '安全格' : res === 'backpack' ? '背包' : '暂存栏'}）！`, 3.2);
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
        if (h.killed) recordKill(false, h.variantLabel);
      }
    });
    campus.life.setOnCatAttackZombie?.(({ catName, x, y, z, dmg, killed, variantLabel }) => {
      if (!state.active || state.finished) return;
      pushFloatingDamage(x, y + 0.35, z, `${catName} -${dmg}`, killed ? 'crit' : 'body');
      if (killed) recordKill(false, variantLabel);
    });
  }

  function spawnTracer(startPos, endPos, color = '#ffe599') {
    const geo = new THREE.BufferGeometry().setFromPoints([startPos, endPos]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.88 });
    const line = new THREE.Line(geo, mat);
    fxGroup.add(line);
    tracers.push({ line, age: 0, life: 0.085 });
  }

  function spawnSparks(pos, color, count = 5) {
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const m = new THREE.Mesh(sparkGeo, mat);
      m.position.copy(pos);
      fxGroup.add(m);
      sparks.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 4.8,
        vy: 1.4 + Math.random() * 3.0,
        vz: (Math.random() - 0.5) * 4.8,
        age: 0,
        life: 0.3,
      });
    }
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

    const hitZombie = zombieHits.find((zh) => zh.distance < wallDist && zh.object.userData.zombieInfo);
    if (hitZombie) {
      const { pedId, isHead } = hitZombie.object.userData.zombieInfo;
      const dmg = isHead ? dmgHead : dmgBody;
      const knockDir = raycaster.ray.direction.clone().setY(0).normalize();
      const res = campus.life.damageZombie(pedId, dmg, knockDir, {
        knockDist,
        playerPos: { x: camera.position.x, z: camera.position.z },
      });
      if (res.hit) {
        spawnTracer(muzzleWorld, hitZombie.point, isHead ? '#ff8b6b' : tracerColor);
        spawnSparks(hitZombie.point, isHead ? '#ff3c32' : '#7ac24c', 5);
        pushFloatingDamage(hitZombie.point.x, hitZombie.point.y + 0.25, hitZombie.point.z, isHead ? `爆头 -${dmg}` : `-${dmg}`, isHead || res.killed ? 'crit' : 'body');
        if (res.killed) recordKill(isHead, res.variantLabel);
        return { hit: true, crit: isHead || res.killed };
      }
    } else if (wallHits.length > 0) {
      spawnTracer(muzzleWorld, wallHits[0].point, tracerColor);
      spawnSparks(wallHits[0].point, '#e6d4a3', 3);
    } else {
      spawnTracer(muzzleWorld, raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, Math.min(110, range)), tracerColor);
    }
    return { hit: false, crit: false };
  }

  function fireOnce() {
    if (!state.active || state.finished || state.paused || state.reloading || state.fireCooldown > 0) return false;
    const def = WEAPON_DEFS[state.weaponId];
    if (def.magBase > 0) {
      const w = weapons[state.weaponId];
      if (w.ammo <= 0) {
        if (w.reserve > 0) {
          reload();
        } else {
          state.triggerHeld = false;
          setBanner('备弹耗尽！按 [3] 切换撬棍或搜刮物资箱补充弹药', 2.2);
        }
        return false;
      }
      w.ammo -= 1;
    }
    state.fireCooldown = def.fireInterval;
    state.recoil = state.weaponId === 'shotgun' ? 1.55 : state.weaponId === 'melee' ? 0.6 : 1.0;
    playWeaponSound(state.weaponId, state.hasSuppressor);

    if (state.weaponId !== 'melee') {
      const noiseR = (state.hasSuppressor ? 15 : 42) * alertMult;
      campus.life.emitNoise?.(camera.position.x, camera.position.z, noiseR, 11);
    } else {
      const forward = new THREE.Vector3();
      camera.getWorldDirection(forward);
      forward.y = 0;
      if (forward.lengthSq() > 0.001) forward.normalize();
      let hitAny = false;
      let hitCrit = false;
      for (const ped of campus.life.pedestrians.values()) {
        if (state.finished) break;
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
        const dmg = isHead ? def.dmgHead : def.dmgBody;
        const res = campus.life.damageZombie(ped.id, dmg, new THREE.Vector3(dx, 0, dz).normalize(), { knockDist: def.knock, playerPos: { x: camera.position.x, z: camera.position.z } });
        if (res.hit) {
          hitAny = true;
          if (isHead || res.killed) hitCrit = true;
          pushFloatingDamage(pz.x, pz.y + 1.65, pz.z, isHead ? `重击 -${dmg}` : `-${dmg}`, isHead || res.killed ? 'crit' : 'body');
          if (res.killed) recordKill(isHead, res.variantLabel, true);
        }
      }
      if (hitAny) {
        state.hitmarkerTimer = 0.16;
        state.hitmarkerCritical = hitCrit;
        playHitSound(hitCrit);
      }
      state.meleeSwingTimer = 0.26;
      return true;
    }

    const vm = viewmodels[state.weaponId];
    if (vm.flash && !state.hasSuppressor) {
      vm.flash.visible = true;
      vm.flash.rotation.z = Math.random() * Math.PI * 2;
      muzzleLight.color.set(state.weaponId === 'shotgun' ? '#ffae52' : '#ffd26b');
      muzzleLight.intensity = state.weaponId === 'shotgun' ? 8.0 : 5.5;
      state.flashTimer = 0.05;
    }
    let anyHit = false;
    let anyCrit = false;
    const tracerColor = state.weaponId === 'shotgun' ? '#ffbb66' : '#ffe599';
    for (let i = 0; i < def.pellets; i += 1) {
      if (state.finished) break;
      const r = fireSingleRay(def.spread, def.dmgBody, def.dmgHead, def.knock, def.range, tracerColor);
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

  function throwTactical() {
    if (!state.active || state.finished || state.paused) return false;
    if (state.tacticalCharges <= 0) {
      setBanner('震爆弹充能中…', 1.5);
      return false;
    }
    state.tacticalCharges -= 1;
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const mesh = new THREE.Mesh(projGeo, projMat);
    mesh.position.copy(camera.position).addScaledVector(dir, 0.85);
    mesh.position.y -= 0.15;
    fxGroup.add(mesh);
    projectiles.push({ mesh, vx: dir.x * 23, vy: dir.y * 23 + 4.8, vz: dir.z * 23, life: 0.95 });
    playWeaponSound('melee', false);
    return true;
  }

  function drinkYogurt(yogurtName = '深夜扬大酸奶', { fromBag = false } = {}) {
    if (!state.active || state.finished || (state.paused && !fromBag)) return false;
    state.hp = Math.min(state.maxHp, state.hp + 34);
    state.shield = Math.min(state.maxShield, state.shield + 20);
    state.yogurtSurgeTimer = 10;
    weapons.rifle.ammo = WEAPON_DEFS.rifle.magBase;
    weapons.shotgun.ammo = WEAPON_DEFS.shotgun.magBase;
    state.reloading = false;
    state.reloadTimer = 0;
    addAmmo(45, 8);
    syncSpeed();
    setBanner(`饮用「${yogurtName}」：回血 +34、护盾 +20、补充弹药并 10 秒无视负重！`, 3.0);
    playChimeSound(false);
    return true;
  }

  function resetStats() {
    const stash = loadDawnStash();
    const eq = new Set(stash.equipped || []);
    state.hasSuppressor = eq.has('suppressor');
    if (rifleVm.suppressor) rifleVm.suppressor.visible = state.hasSuppressor;
    state.maxBagSlots = eq.has('bigPack') ? 12 : 8;
    state.maxSafeSlots = eq.has('bigPack') ? 3 : 2;
    state.dmgTakenMult = eq.has('vest') ? 0.88 : 1.0;
    state.maxHp = eq.has('medKit') ? 125 : 100;
    state.hp = state.maxHp;
    state.shield = eq.has('vest') ? 45 : 0;
    state.tacticalCharges = eq.has('medKit') ? 3 : 2;
    state.tacticalRecharge = 0;

    weapons.rifle.ammo = WEAPON_DEFS.rifle.magBase;
    weapons.rifle.reserve = 180;
    weapons.shotgun.ammo = WEAPON_DEFS.shotgun.magBase;
    weapons.shotgun.reserve = 36;
    state.weaponId = 'rifle';
    state.reloading = false;
    state.reloadTimer = 0;
    state.kills = 0;
    state.headshots = 0;
    state.elapsedRunSec = 0;
    state.finished = false;
    state.victory = false;
    state.paused = false;
    state.spawnProtectTimer = 2.8;
    state.invulnTimer = 0;
    state.endReason = '';
    state.lastResult = null;
    state.yogurtSurgeTimer = 0;
    state.stormTriggered = false;
    state.stormBossTimer = 0;
    state.backpack = [];
    state.securePocket = [];
    state.pendingLoot = [];
    state.activeBox = null;
    state.activeExtract = null;
    state.floatingDamages = [];
    state.triggerHeld = false;
    state.fireCooldown = 0;
    state.meleeSwingTimer = 0;
    state.flashTimer = 0;
    state.recoil = 0;
    state.hitmarkerTimer = 0;
    state.hitmarkerCritical = false;
    state.damageFlash = 0;
    for (const vm of Object.values(viewmodels)) if (vm.flash) vm.flash.visible = false;
    muzzleLight.intensity = 0;

    clearTransientFx();

    for (const c of containers) {
      c.opened = false;
      c.alarmTriggered = false;
      c.mesh.group.visible = true;
    }
    for (const z of curfewZones) {
      z.dwell = 0;
      z.cooldown = 0;
      z.beacon.group.visible = true;
    }
    for (const ext of extracts) {
      ext.alarmTriggered = false;
      ext.beacon.group.visible = true;
    }

    syncSpeed();
    syncViewmodelVisibility();
    syncPauseState();
    bindLifeCallbacks();
    setBanner(`${chapterLabel} 已部署（2.8 秒保护）：贵重物优先放入安全格，按 Q 饮用酸奶回血续航！`, 4.2);
  }

  function setActive(nextActive) {
    state.active = Boolean(nextActive);
    gunPivot.visible = state.active;
    state.triggerHeld = false;
    if (state.active) {
      resetStats();
      ensureAudio();
      campus.life.setRaidMode?.(true, controls.getPlayerPos(), {
        stealth: true,
        detectRange: 23 * alertMult,
        speedScale: 0.95,
        activeLimit: activeZombieLimit,
      });
    } else {
      campus.life.setOnPlayerAttack?.(null);
      campus.life.setOnZombieBlast?.(null);
      campus.life.setOnCatAttackZombie?.(null);
      for (const c of containers) c.mesh.group.visible = false;
      for (const z of curfewZones) z.beacon.group.visible = false;
      for (const ext of extracts) ext.beacon.group.visible = false;
      clearTransientFx();
      state.paused = false;
      state.fireCooldown = 0;
      state.meleeSwingTimer = 0;
      state.flashTimer = 0;
      state.recoil = 0;
      state.hitmarkerTimer = 0;
      state.hitmarkerCritical = false;
      state.damageFlash = 0;
      state.floatingDamages = [];
      for (const vm of Object.values(viewmodels)) {
        vm.group.visible = false;
        if (vm.flash) vm.flash.visible = false;
      }
      muzzleLight.intensity = 0;
      campus.life.setRaidMode?.(false);
      controls?.setWalkPaused(false);
      controls?.setFpsSpeedMultiplier(1.0);
    }
  }

  function update(dt, elapsed, isMoving = false) {
    const stepDt = Math.max(0, Math.min(Number.isFinite(dt) ? dt : 0.016, 0.06));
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
    if (state.paused || state.finished) return;

    state.elapsedRunSec += stepDt;
    if (state.spawnProtectTimer > 0) state.spawnProtectTimer = Math.max(0, state.spawnProtectTimer - stepDt);
    if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - stepDt);
    if (state.fireCooldown > 0) state.fireCooldown -= stepDt;
    if (state.meleeSwingTimer > 0) state.meleeSwingTimer = Math.max(0, state.meleeSwingTimer - stepDt);
    if (state.yogurtSurgeTimer > 0) {
      state.yogurtSurgeTimer = Math.max(0, state.yogurtSurgeTimer - stepDt);
      if (state.yogurtSurgeTimer <= 0) syncSpeed();
    }
    if (state.tacticalCharges < state.tacticalMax) {
      state.tacticalRecharge += stepDt;
      if (state.tacticalRecharge >= 24) {
        state.tacticalRecharge = 0;
        state.tacticalCharges += 1;
      }
    }
    if (state.reloading) {
      state.reloadTimer -= stepDt;
      if (state.reloadTimer <= 0) {
        state.reloading = false;
        const w = weapons[state.weaponId];
        const need = Math.max(0, WEAPON_DEFS[state.weaponId].magBase - w.ammo);
        const load = Math.min(need, w.reserve);
        w.ammo += load;
        w.reserve -= load;
      }
    }
    if (state.triggerHeld && WEAPON_DEFS[state.weaponId].auto && !state.reloading) {
      fireOnce();
      if (state.finished) return;
    }

    // 第四章早八死线倒计时与末期铃声狂暴
    if (timeLimitSec !== null) {
      const remain = timeLimitSec - state.elapsedRunSec;
      if (remain <= 60 && !state.stormTriggered) {
        state.stormTriggered = true;
        state.stormBossTimer = 45;
        campus.life.setRaidAggroBoost?.(40, 1.32);
        campus.life.spawnBoss?.(camera.position, 5);
        playBlastSound();
        setBanner('早八预备铃响起！全校尸群进入狂暴追猎模式，立即撤离！', 4.0);
      } else if (state.stormTriggered) {
        state.stormBossTimer -= stepDt;
        if (state.stormBossTimer <= 0 && !campus.life.getBossState?.()) {
          state.stormBossTimer = 45;
          campus.life.spawnBoss?.(camera.position, 5);
        }
      }
      if (remain <= 0) {
        finalizeRaid(false, '早八死线已过未能撤离！仅保留裤袋安全格内物资。');
        return;
      }
    }

    // 战术震爆弹物理轨迹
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
      const gy = campus.life.getGroundY(p.mesh.position.x, p.mesh.position.z);
      if (hitWall || p.life <= 0 || p.mesh.position.y <= gy + 0.16) {
        const bx = p.mesh.position.x;
        const by = Math.max(gy + 0.1, p.mesh.position.y);
        const bz = p.mesh.position.z;
        fxGroup.remove(p.mesh);
        projectiles.splice(i, 1);
        playBlastSound();
        spawnSparks(new THREE.Vector3(bx, by, bz), '#38bdf8', 10);
        const hits = campus.life.stunBlastAt?.(bx, bz, 9.5, 70, 7.5, 3.6) || [];
        for (const h of hits) {
          pushFloatingDamage(h.x, h.y + 0.3, h.z, `震爆 -${h.dmg}`, 'crit');
          if (h.killed) recordKill(false, h.variantLabel);
        }
        if (state.finished) return;
      }
    }

    // 物资容器动画与近身开箱搜刮
    let activeContainer = null;
    for (const c of containers) {
      if (c.opened) continue;
      c.mesh.cross.rotation.y += stepDt * 2.2;
      c.mesh.cross.position.y = 1.38 + Math.sin(elapsed * 3.2 + c.x) * 0.1;
      const dist = Math.hypot(camera.position.x - c.x, camera.position.z - c.z);
      if (dist <= 3.1 && !activeContainer) activeContainer = c;
    }
    if (activeContainer) {
      const dur = activeContainer.tier === 'red' ? 2.8 : activeContainer.tier === 'blue' ? 1.8 : 1.0;
      if (!state.activeBox || state.activeBox.id !== activeContainer.id) {
        state.activeBox = { id: activeContainer.id, name: activeContainer.name, tier: activeContainer.tier, progress: 0, duration: dur };
        if (activeContainer.tier === 'red' && !activeContainer.alarmTriggered) {
          activeContainer.alarmTriggered = true;
          campus.life.emitNoise?.(activeContainer.x, activeContainer.z, 46 * alertMult, 16);
          const ambushCnt = chapterNum >= 3 ? 4 : 3;
          const ambushVar = chapterNum >= 3 ? 'brute' : 'runner';
          campus.life.spawnRaidAmbush?.(activeContainer.x, activeContainer.z, ambushCnt, ambushVar);
          setBanner(chapterNum >= 3 ? '机密保险箱警报触发！重装守卫正在围拢！' : '保险箱破译声响惊动附近感染者！', 3.2);
        } else if (activeContainer.tier === 'blue' && !activeContainer.alarmTriggered) {
          activeContainer.alarmTriggered = true;
          campus.life.emitNoise?.(activeContainer.x, activeContainer.z, 26 * alertMult, 10);
        }
      }
      state.activeBox.progress += stepDt;
      if (state.activeBox.progress >= state.activeBox.duration) {
        activeContainer.opened = true;
        activeContainer.mesh.group.visible = false;
        state.activeBox = null;
        playChimeSound(false);
        if (activeContainer.tier === 'red') addAmmo(60, 12);
        else if (activeContainer.tier === 'blue') addAmmo(45, 8);
        else addAmmo(30, 6);
        const items = rollContainerLoot(activeContainer);
        const packedNotes = [];
        for (const it of items) {
          const dest = packLootItem(it);
          const tag = dest === 'secure' ? '安全格' : dest === 'backpack' ? '背包' : '溢满暂存';
          packedNotes.push(`「${it.name}」(${it.value}学分→${tag})`);
        }
        setBanner(`搜刮完成：${packedNotes.join(' · ')} · 已补充备弹`, 3.6);
      }
    } else {
      state.activeBox = null;
    }

    // 宵禁警戒区检测
    for (const z of curfewZones) {
      if (z.cooldown > 0) z.cooldown = Math.max(0, z.cooldown - stepDt);
      const d = Math.hypot(camera.position.x - z.x, camera.position.z - z.z);
      if (d <= z.radius && z.cooldown <= 0) {
        z.dwell += stepDt;
        if (z.dwell >= 2.0) {
          z.dwell = 0;
          z.cooldown = 30;
          campus.life.emitNoise?.(z.x, z.z, 40 * alertMult, 14);
          const spawned = campus.life.spawnRaidAmbush?.(z.x, z.z, 4, 'runner') || 0;
          setBanner(`惊动「${z.name}」宵禁巡逻！${spawned} 只疾行感染者迅速扑来！`, 3.4);
        }
      } else {
        z.dwell = Math.max(0, z.dwell - stepDt);
      }
    }

    // 撤离点解锁状态同步与读条撤离
    const hasCard = hasKeycard();
    let nearExtract = null;
    for (const ext of extracts) {
      let unlocked = true;
      let lockedMsg = '';
      const unlockSec = ext.unlockSec || 60;
      if (ext.type === 'timed' && state.elapsedRunSec < unlockSec) {
        unlocked = false;
        lockedMsg = `${ext.name} 将在 ${Math.ceil(unlockSec - state.elapsedRunSec)} 秒后开启`;
      } else if (ext.type === 'keycard' && !hasCard) {
        unlocked = false;
        lockedMsg = `${ext.name} 需要「校园通用门禁卡」`;
      }
      const color = unlocked ? '#22c55e' : ext.type === 'keycard' ? '#a855f7' : '#f59e0b';
      ext.beacon.ringMat.color.set(color);
      ext.beacon.innerMat.color.set(color);
      ext.beacon.pillarMat.color.set(color);
      const d = Math.hypot(camera.position.x - ext.x, camera.position.z - ext.z);
      if (d <= ext.radius && !nearExtract) nearExtract = { ext, unlocked, lockedMsg };
    }
    if (nearExtract) {
      if (!nearExtract.unlocked) {
        state.activeExtract = { id: nearExtract.ext.id, name: nearExtract.ext.name, progress: 0, target: 8.0, lockedMsg: nearExtract.lockedMsg };
      } else {
        if (!nearExtract.ext.alarmTriggered) {
          nearExtract.ext.alarmTriggered = true;
          campus.life.emitNoise?.(nearExtract.ext.x, nearExtract.ext.z, 46 * alertMult, 15);
          const spawned = campus.life.spawnRaidAmbush?.(nearExtract.ext.x, nearExtract.ext.z, 4, 'runner') || 0;
          setBanner(`撤离信标已激活！${spawned} 只疾行感染者循声拦截，守住 8 秒！`, 3.4);
        }
        if (!state.activeExtract || state.activeExtract.id !== nearExtract.ext.id) {
          state.activeExtract = { id: nearExtract.ext.id, name: nearExtract.ext.name, progress: 0, target: 8.0, lockedMsg: '' };
        }
        state.activeExtract.progress += stepDt;
        if (state.activeExtract.progress >= 8.0) {
          finalizeRaid(true, `通过「${nearExtract.ext.name}」安全携带物资撤离！`);
          return;
        }
      }
    } else {
      state.activeExtract = null;
    }

    // 第一人称武器动画
    state.recoil = Math.max(0, state.recoil - stepDt * 7.5);
    const vm = viewmodels[state.weaponId];
    const g = vm.group;
    const bobAmp = isMoving ? 0.014 : 0.003;
    const bobFreq = isMoving ? 11.0 : 2.2;
    if (state.weaponId === 'melee') {
      const swingP = state.meleeSwingTimer > 0 ? Math.sin((1 - state.meleeSwingTimer / 0.26) * Math.PI) : 0;
      g.position.set(Math.cos(elapsed * bobFreq * 0.5) * bobAmp - swingP * 0.14, Math.sin(elapsed * bobFreq) * bobAmp - swingP * 0.08, -swingP * 0.22);
      g.rotation.set(-swingP * 1.15, swingP * 0.45, swingP * 0.65);
    } else {
      g.position.set(Math.cos(elapsed * bobFreq * 0.5) * bobAmp, Math.sin(elapsed * bobFreq) * bobAmp - (state.reloading ? 0.08 : 0), state.recoil * 0.055);
      g.rotation.set(state.recoil * 0.14 - (state.reloading ? 0.45 : 0), 0, state.reloading ? 0.35 : 0);
    }
  }

  function findListAndRemove(zoneName, uid) {
    const list = state[zoneName];
    if (!Array.isArray(list)) return null;
    const idx = list.findIndex((it) => it.uid === uid);
    if (idx < 0) return null;
    return list.splice(idx, 1)[0];
  }

  function moveItem(fromZone, uid, toZone) {
    if (!state.active || state.finished) return false;
    if (fromZone !== 'backpack' && fromZone !== 'securePocket' && fromZone !== 'pendingLoot') return false;
    if (toZone !== 'backpack' && toZone !== 'securePocket') return false;
    if (fromZone === toZone) return false;
    const cap = toZone === 'securePocket' ? state.maxSafeSlots : state.maxBagSlots;
    if (state[toZone].length >= cap) return false;
    const item = findListAndRemove(fromZone, uid);
    if (!item) return false;
    state[toZone].push(item);
    syncSpeed();
    return true;
  }

  function discardItem(zoneName, uid) {
    const removed = findListAndRemove(zoneName, uid);
    if (removed) syncSpeed();
    return Boolean(removed);
  }

  function consumeYogurtFromBag(uid) {
    // 背包弹窗打开时 raid 处于暂停态，从背包饮用需允许暂停
    if (!state.active || state.finished) return false;
    const zone = state.backpack.some((it) => it.uid === uid)
      ? 'backpack'
      : state.securePocket.some((it) => it.uid === uid)
        ? 'securePocket'
        : null;
    if (!zone) return false;
    const item = state[zone].find((it) => it.uid === uid);
    if (!item || item.tier !== 'yogurt') return false;
    if (!drinkYogurt(item.name, { fromBag: true })) return false;
    findListAndRemove(zone, uid);
    syncSpeed();
    return true;
  }

  function getWeaponInfo() {
    const def = WEAPON_DEFS[state.weaponId];
    const w = weapons[state.weaponId];
    return {
      id: state.weaponId,
      name: def.name,
      ammo: def.magBase > 0 ? w.ammo : 0,
      reserve: def.magBase > 0 ? w.reserve : 0,
      maxMag: def.magBase,
      unlimited: def.magBase === 0,
      crossSpread: def.crossSpread,
    };
  }

  function getRadarSnapshot() {
    const hasCard = hasKeycard();
    return {
      containers: containers.filter((c) => !c.opened).map((c) => ({ x: c.x, z: c.z, tier: c.tier, name: c.name })),
      extracts: extracts.map((e) => ({
        x: e.x,
        z: e.z,
        name: e.name,
        unlocked: e.type === 'always' || (e.type === 'timed' && state.elapsedRunSec >= (e.unlockSec || 60)) || (e.type === 'keycard' && hasCard),
        type: e.type,
      })),
      curfewZones: curfewZones.map((z) => ({ x: z.x, z: z.z, radius: z.radius })),
      boss: campus.life.getBossState?.() || null,
      zombies: campus.life.getZombieRadarPoints(),
    };
  }

  function getInventorySummary() {
    return {
      backpack: state.backpack,
      securePocket: state.securePocket,
      pendingLoot: state.pendingLoot,
      maxBagSlots: state.maxBagSlots,
      maxSafeSlots: state.maxSafeSlots,
      totalWeight: getTotalWeight(),
      speedMult: getSpeedMultiplier(),
      bagValue: state.backpack.reduce((a, b) => a + b.value, 0),
      safeValue: state.securePocket.reduce((a, b) => a + b.value, 0),
      hasKeycard: hasKeycard(),
    };
  }

  return {
    state,
    setActive,
    switchWeapon,
    cycleWeapon,
    fireOnce,
    throwTactical,
    reload,
    drinkYogurt,
    setPaused(val) {
      state.paused = Boolean(val);
      syncPauseState();
    },
    resetStats,
    moveItem,
    discardItem,
    consumeYogurtFromBag,
    getWeaponInfo,
    getRadarSnapshot,
    getInventorySummary,
    update,
    dispose() {
      clearTransientFx();
      for (const c of containers) fxGroup.remove(c.mesh.group);
      scene.remove(fxGroup);
      disposeObject3D(fxGroup);
      camera.remove(muzzleLight);
      camera.remove(gunPivot);
      disposeObject3D(gunPivot);
      sparkGeo.dispose();
      projGeo.dispose();
      projMat.dispose();
      for (const theme of Object.values(crateThemes)) {
        for (const asset of Object.values(theme)) {
          if (asset && typeof asset.dispose === 'function') asset.dispose();
        }
      }
      audio.dispose();
    },
  };
}
