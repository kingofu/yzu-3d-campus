// 极端灾害应急救援模式：把全部 8 项极端气候与罕见灾害升级为限时救人 / 护猫 / 避险撤离玩法。
import * as THREE from 'three';
import { getSharedSfxAudioContext } from './audio.js';
import { EXTREME_SCENARIOS } from './extreme-demo-data.js';
import {
  awardCampusPoints,
  getCampusPerks,
  markDailyChallenge,
  recordRescueRun,
} from './campus-progress.js';

const RESCUE_PROFILES = {
  typhoon: { duration: 85, targets: 5, hazardDps: 4.2, joltEvery: 6.5, joltDmg: 7, tip: '狂风暴雨来袭，尽快护送受困师生与校猫前往避难广场！' },
  blizzard: { duration: 88, targets: 5, hazardDps: 3.8, joltEvery: 7.5, joltDmg: 6, tip: '寒潮暴雪低温侵袭，持续暴露将损耗体温，速救目标撤离！' },
  sandstorm: { duration: 82, targets: 5, hazardDps: 3.6, joltEvery: 7.0, joltDmg: 6, tip: '强沙尘能见度骤降，沿亮橙色光柱定位受困者！' },
  hailstorm: { duration: 80, targets: 5, hazardDps: 4.8, joltEvery: 5.5, joltDmg: 9, tip: '冰雹砸落高危！骑电瓶车加速穿梭救人直奔绿色避难所！' },
  earthquake: { duration: 85, targets: 6, hazardDps: 4.6, joltEvery: 6.0, joltDmg: 10, tip: '强震余震不断，远离震颤建筑外墙，迅速转移受困师生！' },
  mudslide: { duration: 82, targets: 6, hazardDps: 5.0, joltEvery: 5.5, joltDmg: 10, tip: '山洪泥流漫灌校园，抢在洪峰吞没前完成全员转移！' },
  tornado: { duration: 84, targets: 6, hazardDps: 5.2, joltEvery: 5.2, joltDmg: 11, tip: 'EF4 龙卷风过境！避开风柱核心，救齐目标冲进避难区！' },
  aurora: { duration: 78, targets: 5, hazardDps: 2.8, joltEvery: 8.5, joltDmg: 5, tip: 'G5 地磁暴引发全校通信中断，赶往各处回收科研数据与受困同学！' },
};

const TARGET_ROLES = [
  { kind: 'student', label: '受困大一同学', icon: '同学', color: '#f97316' },
  { kind: 'cat', label: '受惊校园猫', icon: '校猫', color: '#f59e0b' },
  { kind: 'student', label: '迷路访客', icon: '访客', color: '#fb7185' },
  { kind: 'sample', label: '紧急科研样本箱', icon: '样本', color: '#38bdf8' },
  { kind: 'cat', label: '躲雨橘猫', icon: '校猫', color: '#f59e0b' },
  { kind: 'student', label: '携卷毕业生', icon: '同学', color: '#f97316' },
];

function playRescueTone(freq, endFreq, dur, gainVal = 0.08, type = 'triangle', delay = 0) {
  const ctx = getSharedSfxAudioContext?.();
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(gainVal, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  } catch {
    // 忽略未解锁音频
  }
}

function ringCentroid(ring) {
  if (!Array.isArray(ring) || ring.length === 0) return [0, 0];
  let sx = 0;
  let sz = 0;
  for (const pt of ring) {
    sx += pt[0];
    sz += pt[1];
  }
  return [sx / ring.length, sz / ring.length];
}

export function createDisasterRescue({
  parentGroup,
  data = {},
  bounds = null,
  campus,
  controls,
  ebikes = null,
  startExtremeScenario = null,
  stopExtremeScenario = null,
  onStateChange = null,
  onToast = null,
}) {
  const campusId = data.元信息?.校区id || 'shouxi';
  const campusName = data.元信息?.校区名称 || '扬州大学';
  const isWalkable = campus?.life?.isWalkable || (() => true);
  const findSafeSpot = campus?.life?.findSafeSpot || ((x, z) => [x, z]);
  const getGroundY = campus?.life?.getGroundY || (() => 0.125);

  const root = new THREE.Group();
  root.name = '灾害应急救援玩法组';
  parentGroup.add(root);

  // 绿色应急避难所光柱与安全圈（估算：半径 9.5m 广场避险区，光柱高 36m）
  const shelterGroup = new THREE.Group();
  const shelterPillarMat = new THREE.MeshBasicMaterial({
    color: '#22c55e',
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shelterPillar = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.2, 36, 24, 1, true), shelterPillarMat);
  shelterPillar.position.y = 18;
  const shelterRingMat = new THREE.MeshBasicMaterial({
    color: '#4ade80',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shelterRing = new THREE.Mesh(new THREE.RingGeometry(8.2, 9.5, 36), shelterRingMat);
  shelterRing.rotation.x = -Math.PI / 2;
  shelterRing.position.y = 0.12;
  const shelterGemMat = new THREE.MeshStandardMaterial({
    color: '#4ade80',
    emissive: '#16a34a',
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const shelterGem = new THREE.Mesh(new THREE.OctahedronGeometry(1.3, 0), shelterGemMat);
  shelterGem.position.y = 7.2;
  shelterGroup.add(shelterPillar, shelterRing, shelterGem);
  shelterGroup.visible = false;
  root.add(shelterGroup);

  // 玩家上方 3D 指引箭头（指向最近未救援目标，或达标后指向绿色避难所；估算高 y+2.75m）
  const guideGroup = new THREE.Group();
  const guideMat = new THREE.MeshStandardMaterial({
    color: '#fb923c',
    emissive: '#ea580c',
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });
  const guideConeGeo = new THREE.ConeGeometry(0.22, 0.68, 8);
  guideConeGeo.rotateX(-Math.PI / 2);
  const guideCone = new THREE.Mesh(guideConeGeo, guideMat);
  guideGroup.add(guideCone);
  guideGroup.visible = false;
  root.add(guideGroup);

  const sosPillarGeo = new THREE.CylinderGeometry(1.4, 1.85, 26, 16, 1, true);
  const sosRingGeo = new THREE.RingGeometry(2.4, 3.2, 24);
  sosRingGeo.rotateX(-Math.PI / 2);
  const sosGemGeo = new THREE.OctahedronGeometry(0.82, 0);

  let active = false;
  let finished = false;
  let scenarioId = null;
  let scenarioSpec = null;
  let profile = RESCUE_PROFILES.typhoon;
  let timeLeft = 80;
  let maxTime = 80;
  let hp = 100;
  let maxHp = 100;
  let rescuedCount = 0;
  let requiredMin = 3;
  let shelterPos = { x: 0, z: 0 };
  let targets = [];
  let joltTimer = 6;
  let damageFlash = 0;
  let lastResult = null;
  let hudNotifyAcc = 0;

  function clearTargetMeshes() {
    for (const t of targets) {
      if (t.group) {
        root.remove(t.group);
        t.group.traverse((o) => {
          if (o.isMesh && o.material && !o.material.userData?.shared) o.material.dispose?.();
        });
      }
    }
    targets = [];
  }

  function pickShelterSpot(playerPos) {
    const candidates = [];
    for (const pl of data.广场 || []) {
      if (pl.轮廓?.length >= 3) candidates.push(ringCentroid(pl.轮廓));
    }
    for (const g of data.校门 || []) {
      if (Array.isArray(g.位置) && g.位置.length >= 2) candidates.push([g.位置[0], g.位置[1]]);
    }
    if (bounds) candidates.push([bounds.cx, bounds.cz]);
    let best = candidates[0] || [0, 0];
    let bestScore = -Infinity;
    for (const [cx, cz] of candidates) {
      const [sx, sz] = findSafeSpot(cx, cz, 2.2, true);
      const d = playerPos ? Math.hypot(sx - playerPos.x, sz - playerPos.z) : 120;
      const score = (d >= 75 && d <= 210) ? 100 - Math.abs(d - 135) : -Math.abs(d - 135) * 0.4;
      if (score > bestScore) {
        bestScore = score;
        best = [sx, sz];
      }
    }
    return { x: best[0], z: best[1] };
  }

  function buildTargetSpots(count, playerPos, refuge) {
    const pool = [];
    for (const item of campus?.directory || []) {
      if (!item?.center || !Number.isFinite(item.center.x)) continue;
      if (item.kind !== 'building' && item.kind !== 'landmark' && item.kind !== 'gate') continue;
      pool.push({ x: item.center.x, z: item.center.z, name: item.name });
    }
    // 打乱候选池并按距离合理分散在校园各处
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const chosen = [];
    for (const cand of pool) {
      if (chosen.length >= count) break;
      const [sx, sz] = findSafeSpot(cand.x, cand.z, 1.8, true);
      if (!isWalkable(sx, sz, 1.2, false)) continue;
      const dPlayer = playerPos ? Math.hypot(sx - playerPos.x, sz - playerPos.z) : 80;
      const dRefuge = Math.hypot(sx - refuge.x, sz - refuge.z);
      if (dPlayer < 26 || dRefuge < 28) continue;
      if (chosen.some((p) => Math.hypot(p.x - sx, p.z - sz) < 38)) continue;
      chosen.push({ x: sx, z: sz, spotName: cand.name });
    }
    // 兜底：若候选不足，在玩家周边扇形采样安全点
    let guard = 0;
    while (chosen.length < count && guard < 48) {
      guard += 1;
      const ang = (guard / 12) * Math.PI * 2 + Math.random() * 0.4;
      const r = 45 + (guard % 4) * 32;
      const px = (playerPos?.x || 0) + Math.cos(ang) * r;
      const pz = (playerPos?.z || 0) + Math.sin(ang) * r;
      const [sx, sz] = findSafeSpot(px, pz, 1.6, true);
      if (chosen.some((p) => Math.hypot(p.x - sx, p.z - sz) < 28)) continue;
      chosen.push({ x: sx, z: sz, spotName: `${campusName}校道` });
    }
    return chosen;
  }

  function emitState() {
    onStateChange?.(getState());
  }

  async function start(id = 'typhoon') {
    const spec = EXTREME_SCENARIOS.find((s) => s.id === id) || EXTREME_SCENARIOS[0];
    scenarioId = spec.id;
    scenarioSpec = spec;
    profile = RESCUE_PROFILES[spec.id] || RESCUE_PROFILES.typhoon;
    const perks = getCampusPerks();

    if (controls.getMode() !== 'walk') {
      controls.setMode('walk');
    }
    // 启动对应 3D 极端灾害视觉与音效（不切高空镜头，让玩家在人视现场直面风暴/强震）
    if (startExtremeScenario) {
      await startExtremeScenario(spec.id, { flyCamera: false, audio: true });
    }
    if (controls.getMode() !== 'walk') controls.setMode('walk');

    clearTargetMeshes();
    const pPos = ebikes?.getActiveBikePos?.() || controls.getPlayerPos() || { x: 0, z: 0 };
    shelterPos = pickShelterSpot(pPos);
    const sy = getGroundY(shelterPos.x, shelterPos.z);
    shelterGroup.position.set(shelterPos.x, sy, shelterPos.z);
    shelterGroup.visible = true;

    const spots = buildTargetSpots(profile.targets, pPos, shelterPos);
    spots.forEach((sp, idx) => {
      const role = TARGET_ROLES[idx % TARGET_ROLES.length];
      const g = new THREE.Group();
      const pillarMat = new THREE.MeshBasicMaterial({
        color: role.color,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const pillar = new THREE.Mesh(sosPillarGeo, pillarMat);
      pillar.position.y = 13;
      const ringMat = new THREE.MeshBasicMaterial({
        color: role.color,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(sosRingGeo, ringMat);
      ring.position.y = 0.12;
      const gemMat = new THREE.MeshStandardMaterial({
        color: role.color,
        emissive: role.color,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      });
      const gem = new THREE.Mesh(sosGemGeo, gemMat);
      gem.position.y = 4.2;
      g.add(pillar, ring, gem);
      g.position.set(sp.x, getGroundY(sp.x, sp.z), sp.z);
      root.add(g);
      targets.push({
        id: `sos_${idx + 1}`,
        x: sp.x,
        z: sp.z,
        spotName: sp.spotName,
        role,
        rescued: false,
        group: g,
        ring,
        gem,
      });
    });

    maxHp = 100 + (perks.rescueHpBonus || 0);
    hp = maxHp;
    maxTime = profile.duration;
    timeLeft = maxTime;
    rescuedCount = 0;
    requiredMin = Math.min(3, targets.length);
    joltTimer = profile.joltEvery;
    damageFlash = 0;
    finished = false;
    lastResult = null;
    active = true;
    guideGroup.visible = true;

    playRescueTone(520, 780, 0.18, 0.09, 'sawtooth', 0);
    playRescueTone(520, 780, 0.18, 0.09, 'sawtooth', 0.22);
    onToast?.(`灾害救援启动 · ${spec.shortName}：${profile.tip}（按 F 可骑车）`, 4200);
    emitState();
    return true;
  }

  function finishRun(victory, reason) {
    if (!active) return;
    active = false;
    finished = true;
    shelterGroup.visible = false;
    guideGroup.visible = false;
    clearTargetMeshes();
    stopExtremeScenario?.({ silent: true });

    const total = Math.max(1, profile.targets);
    const ratio = rescuedCount / total;
    const hpRatio = hp / Math.max(1, maxHp);
    const timeRatio = timeLeft / Math.max(1, maxTime);
    let grade = 'C';
    if (victory) {
      if (rescuedCount >= total && hpRatio >= 0.45) grade = 'S';
      else if (ratio >= 0.8 || (ratio >= 0.6 && timeRatio >= 0.3)) grade = 'A';
      else grade = 'B';
    }
    const baseScore = victory
      ? Math.round(rescuedCount * 70 + timeLeft * 3 + hp * 1.2 + (grade === 'S' ? 120 : grade === 'A' ? 60 : 0))
      : Math.round(rescuedCount * 35);
    const basePts = victory
      ? (grade === 'S' ? 240 : grade === 'A' ? 170 : grade === 'B' ? 115 : 75)
      : Math.max(20, rescuedCount * 20);

    const award = awardCampusPoints(basePts, `灾害应急救援（${scenarioSpec?.shortName || ''} ${grade}级）`);
    const rec = recordRescueRun(campusId, scenarioId || 'typhoon', {
      rescued: rescuedCount,
      total,
      grade,
      score: baseScore,
      timeLeft: Math.round(timeLeft),
    });
    const daily = victory ? markDailyChallenge('rescue_1') : { newlyCompleted: false };

    if (victory) {
      playRescueTone(523.3, 523.3, 0.14, 0.09, 'triangle', 0);
      playRescueTone(659.3, 659.3, 0.14, 0.09, 'triangle', 0.13);
      playRescueTone(784.0, 1046.5, 0.34, 0.10, 'triangle', 0.26);
    } else {
      playRescueTone(260, 140, 0.36, 0.09, 'sawtooth', 0);
    }

    lastResult = {
      victory,
      reason,
      grade,
      scenarioId,
      scenarioName: scenarioSpec?.name || '灾害演练',
      rescuedCount,
      totalTargets: total,
      timeLeft: Math.max(0, Math.round(timeLeft)),
      hpLeft: Math.max(0, Math.round(hp)),
      score: baseScore,
      pointsGained: award.gained,
      rankUp: award.rankUp,
      rankTitle: award.rankInfo?.title || '',
      isNewBest: rec.isNewBest,
      dailyBonus: daily.newlyCompleted ? daily.reward : 0,
    };
    emitState();
  }

  function stop({ silent = false } = {}) {
    if (!active && !finished) return;
    const wasActive = active;
    active = false;
    finished = false;
    lastResult = null;
    shelterGroup.visible = false;
    guideGroup.visible = false;
    clearTargetMeshes();
    if (wasActive) stopExtremeScenario?.({ silent: true });
    if (!silent) onToast?.('已退出灾害应急救援模式', 1800);
    emitState();
  }

  function clearResult() {
    finished = false;
    lastResult = null;
    emitState();
  }

  function getNearestPendingTarget(pos) {
    let best = null;
    let bestD = Infinity;
    for (const t of targets) {
      if (t.rescued) continue;
      const d = Math.hypot(t.x - pos.x, t.z - pos.z);
      if (d < bestD) {
        bestD = d;
        best = { target: t, dist: d };
      }
    }
    return best;
  }

  function update(dt, elapsed) {
    if (!active) return;
    const mode = controls.getMode();
    if (mode === 'fps' || mode === 'raid') {
      stop({ silent: true });
      return;
    }
    const stepDt = Math.max(0, Math.min(Number.isFinite(dt) ? dt : 0.016, 0.08));
    const safeElapsed = Number.isFinite(elapsed) ? elapsed : 0;
    const perks = getCampusPerks();
    const dmgMult = perks.rescueDmgMult || 1.0;
    const pickupRadius = 7.8 + (perks.rescuePickupBonus || 0);

    timeLeft = Math.max(0, timeLeft - stepDt);
    if (damageFlash > 0) damageFlash = Math.max(0, damageFlash - stepDt * 1.6);

    const bikePos = ebikes?.getActiveBikePos?.();
    const pPos = bikePos || controls.getPlayerPos();
    if (pPos) {
      // 持续环境消耗 + 周期性灾害冲击（骑行在暴风中仍会吃环境伤，但移速更快能迅速脱险）
      const distShelter = Math.hypot(pPos.x - shelterPos.x, pPos.z - shelterPos.z);
      const inShelter = distShelter <= 9.8;
      if (!inShelter) {
        hp = Math.max(0, hp - profile.hazardDps * 0.42 * dmgMult * stepDt);
        joltTimer -= stepDt;
        if (joltTimer <= 0) {
          joltTimer = profile.joltEvery * (0.85 + Math.random() * 0.35);
          const jolt = Math.round(profile.joltDmg * dmgMult);
          hp = Math.max(0, hp - jolt);
          damageFlash = 0.55;
          playRescueTone(150, 75, 0.2, 0.08, 'sawtooth');
        }
      } else {
        hp = Math.min(maxHp, hp + 12 * stepDt);
      }

      // 检测救援目标触碰
      for (const t of targets) {
        if (t.rescued) continue;
        t.gem.rotation.y = safeElapsed * 2.6;
        t.gem.position.y = 4.2 + Math.sin(safeElapsed * 3.8 + t.x) * 0.45;
        const pulse = 1 + Math.sin(safeElapsed * 4.5) * 0.12;
        t.ring.scale.set(pulse, 1, pulse);
        const d = Math.hypot(pPos.x - t.x, pPos.z - t.z);
        if (d <= pickupRadius) {
          t.rescued = true;
          t.group.visible = false;
          rescuedCount += 1;
          hp = Math.min(maxHp, hp + 14);
          timeLeft = Math.min(maxTime + 15, timeLeft + 8);
          playRescueTone(587, 880, 0.16, 0.09, 'triangle', 0);
          playRescueTone(880, 1175, 0.18, 0.08, 'triangle', 0.1);
          const remain = targets.length - rescuedCount;
          if (remain === 0) {
            onToast?.(`✅ 已救出全部 ${targets.length} 处目标！火速冲进绿色避难广场拿 S 级！`, 3400);
          } else if (rescuedCount === requiredMin) {
            onToast?.(`${t.role.icon} 救出${t.role.label}（${rescuedCount}/${targets.length}）！避难广场已开放撤离，也可继续搜救冲 S 级！`, 3200);
          } else {
            onToast?.(`${t.role.icon} 救出${t.role.label}（${rescuedCount}/${targets.length}）· 体力+14 · 延时+8s`, 2400);
          }
          emitState();
        }
      }

      // 到达绿色避难广场判定撤离成功（至少救出 3 名或全部）
      if (inShelter && rescuedCount >= requiredMin) {
        finishRun(true, rescuedCount >= targets.length ? '全员零遗漏安全转移至避难广场！' : `成功护送 ${rescuedCount}/${targets.length} 处目标进入避难广场！`);
        return;
      }

      // 更新 3D 绿色避难所呼吸与头顶指向箭头
      shelterGem.rotation.y = safeElapsed * 1.9;
      shelterGem.position.y = 7.2 + Math.sin(safeElapsed * 2.8) * 0.5;
      const readyExtract = rescuedCount >= requiredMin;
      shelterPillarMat.opacity = readyExtract ? 0.34 : 0.14;

      const nearest = getNearestPendingTarget(pPos);
      const aimX = nearest ? nearest.target.x : shelterPos.x;
      const aimZ = nearest ? nearest.target.z : shelterPos.z;
      guideMat.color.set(nearest ? '#fb923c' : '#22c55e');
      guideMat.emissive.set(nearest ? '#ea580c' : '#16a34a');
      const gy = bikePos ? bikePos.y : getGroundY(pPos.x, pPos.z);
      const dx = aimX - pPos.x;
      const dz = aimZ - pPos.z;
      const dist = Math.hypot(dx, dz) || 1;
      const lead = Math.min(3.4, dist * 0.45);
      guideGroup.visible = mode === 'walk';
      guideGroup.position.set(pPos.x + (dx / dist) * lead, gy + 2.15, pPos.z + (dz / dist) * lead);
      guideGroup.rotation.y = Math.atan2(-dx, -dz);
    }

    if (hp <= 0) {
      finishRun(false, '极端灾害体力耗尽，救援行动中止！');
      return;
    }
    if (timeLeft <= 0) {
      if (rescuedCount >= requiredMin) {
        finishRun(true, `应急窗口结束，已提前转移 ${rescuedCount}/${targets.length} 处目标！`);
      } else {
        finishRun(false, `倒计时结束，未能救够 ${requiredMin} 处目标进入避难所。`);
      }
      return;
    }

    hudNotifyAcc += stepDt;
    if (hudNotifyAcc >= 0.12) {
      hudNotifyAcc = 0;
      emitState();
    }
  }

  function getState() {
    const bikePos = ebikes?.getActiveBikePos?.();
    const pPos = bikePos || controls?.getPlayerPos?.() || null;
    const nearest = active && pPos ? getNearestPendingTarget(pPos) : null;
    const shelterDistM = active && pPos ? Math.round(Math.hypot(pPos.x - shelterPos.x, pPos.z - shelterPos.z)) : 0;
    return {
      active,
      finished,
      scenarioId,
      scenarioName: scenarioSpec?.name || '',
      shortName: scenarioSpec?.shortName || '',
      timeLeft,
      maxTime,
      hp: Math.ceil(hp),
      maxHp,
      rescuedCount,
      totalTargets: targets.length || profile.targets,
      requiredMin,
      canExtract: rescuedCount >= requiredMin,
      shelterDistM,
      nearestTarget: nearest
        ? {
            label: nearest.target.role.label,
            icon: nearest.target.role.icon,
            spotName: nearest.target.spotName,
            distM: Math.round(nearest.dist),
          }
        : null,
      damageFlash,
      lastResult,
    };
  }

  function dispose() {
    stop({ silent: true });
    parentGroup.remove(root);
    shelterPillar.geometry.dispose();
    shelterPillarMat.dispose();
    shelterRing.geometry.dispose();
    shelterRingMat.dispose();
    shelterGem.geometry.dispose();
    shelterGemMat.dispose();
    guideConeGeo.dispose();
    guideMat.dispose();
    sosPillarGeo.dispose();
    sosRingGeo.dispose();
    sosGemGeo.dispose();
  }

  return {
    start,
    stop,
    clearResult,
    isActive: () => active,
    getState,
    update,
    dispose,
  };
}
