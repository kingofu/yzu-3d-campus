import * as THREE from 'three';
import { getSharedSfxAudioContext } from './audio.js';
import { awardCampusPoints, markDailyChallenge, recordDeliveryRun } from './campus-progress.js';

const BEACON_COLOR = '#22c5b0';
const URGENT_COLOR = '#f97316';
const ORDER_ITEMS = [
  '热腾腾的扬州炒饭',
  '冰镇扬大茉莉酸奶',
  '早八救命高数笔记',
  '图书馆预约借书袋',
  '校猫特供冻干罐头',
  '动物医院体检报告',
  '四望亭诗会手稿',
  '化院无菌实验耗材',
  '运动会急救冰袋',
  '文津楼快递急件',
  '扬大限定爆珠酸奶',
  '吉他社排练谱架',
];

export function createCampusDelivery({
  parentGroup,
  data = {},
  campus,
  controls,
  ebikes,
  onStateChange = null,
  onToast = null,
}) {
  const campusId = data?.元信息?.校区id || 'shouxi';
  const campusName = data?.元信息?.校区名称 || '扬州大学';
  const directory = Array.isArray(campus?.directory) ? campus.directory : [];
  const candidates = directory.filter((entry) => (
    entry
    && (entry.kind === 'building' || entry.kind === 'landmark' || entry.kind === 'gate')
    && entry.center
    && Number.isFinite(entry.center.x)
    && Number.isFinite(entry.center.z)
  ));

  // 3D 指引物（尺寸与高度均为估算）
  const beaconGroup = new THREE.Group();
  const arrowGroup = new THREE.Group();

  const beamGeo = new THREE.CylinderGeometry(2.2, 2.7, 32, 24, 1, true); // 估算：光柱半径与高度
  const beamMat = new THREE.MeshBasicMaterial({
    color: BEACON_COLOR,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.y = 16; // 估算：光柱中心高度
  beaconGroup.add(beamMesh);

  const ringGeo = new THREE.RingGeometry(2.8, 3.7, 48); // 估算：地面呼吸光环
  const ringMat = new THREE.MeshBasicMaterial({
    color: BEACON_COLOR,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.14; // 估算：贴近地面的抬升
  beaconGroup.add(ringMesh);

  const parcelGeo = new THREE.OctahedronGeometry(0.95, 0); // 估算：悬浮包裹标记
  const parcelMat = new THREE.MeshStandardMaterial({
    color: BEACON_COLOR,
    emissive: BEACON_COLOR,
    emissiveIntensity: 1.0,
    roughness: 0.25,
    metalness: 0.15,
    transparent: true,
    opacity: 0.95,
  });
  const parcelMesh = new THREE.Mesh(parcelGeo, parcelMat);
  parcelMesh.position.y = 5.5; // 估算：包裹悬浮高度
  beaconGroup.add(parcelMesh);

  const arrowGeo = new THREE.ConeGeometry(0.24, 0.72, 4); // 估算：前方低干扰导向箭标
  arrowGeo.rotateX(-Math.PI / 2); // 尖端由 +Y 转为 -Z
  const arrowMat = new THREE.MeshBasicMaterial({
    color: BEACON_COLOR,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const arrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
  arrowGroup.add(arrowMesh);
  arrowGroup.visible = false;
  beaconGroup.visible = false;

  parentGroup?.add?.(beaconGroup);
  parentGroup?.add?.(arrowGroup);

  let active = false;
  let finished = false;
  let timeLeft = 90;
  let ordersDone = 0;
  let combo = 0;
  let maxCombo = 0;
  let score = 0;
  let evadeBonusTotal = 0;
  let lastResult = null;
  let currentOrder = null;
  let lastTargetId = null;
  let arrowYaw = null;
  let frameElapsed = 0;
  let hudNotifyAcc = 0;

  function getPlayerPosition() {
    const bikePos = ebikes?.getActiveBikePos?.();
    if (bikePos && Number.isFinite(bikePos.x) && Number.isFinite(bikePos.z)) {
      return { x: bikePos.x, z: bikePos.z, y: Number.isFinite(bikePos.y) ? bikePos.y : null };
    }
    const playerPos = controls?.getPlayerPos?.();
    if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
      return { x: playerPos.x, z: playerPos.z, y: null };
    }
    return null;
  }

  function hideMarkers() {
    beaconGroup.visible = false;
    arrowGroup.visible = false;
  }

  function refreshMarkers(dt = 0.016, elapsed = frameElapsed) {
    if (!currentOrder) {
      hideMarkers();
      return;
    }
    const color = currentOrder.urgent ? URGENT_COLOR : BEACON_COLOR;
    beamMat.color.set(color);
    ringMat.color.set(color);
    parcelMat.color.set(color);
    parcelMat.emissive.set(color);
    arrowMat.color.set(color);

    beaconGroup.visible = true;
    beaconGroup.position.set(currentOrder.x, currentOrder.groundY, currentOrder.z);
    parcelMesh.rotation.y = elapsed * 1.6;
    parcelMesh.rotation.x = Math.sin(elapsed * 1.2) * 0.18;
    const pulse = 1 + Math.sin(elapsed * 3.2) * 0.06;
    ringMesh.scale.setScalar(pulse);
    ringMat.opacity = 0.56 + Math.sin(elapsed * 3.2) * 0.16;
    beamMat.opacity = currentOrder.urgent ? 0.27 + Math.sin(elapsed * 5) * 0.05 : 0.22;

    const playerPos = getPlayerPosition();
    if (!playerPos) {
      arrowGroup.visible = false;
      return;
    }
    const px = playerPos.x;
    const pz = playerPos.z;
    const tx = currentOrder.x;
    const tz = currentOrder.z;
    const groundY = Number.isFinite(playerPos.y)
      ? playerPos.y
      : (Number.isFinite(campus?.life?.getGroundY?.(px, pz)) ? campus.life.getGroundY(px, pz) : 0);
    const dx = tx - px;
    const dz = tz - pz;
    const dist = Math.hypot(dx, dz) || 1;
    const lead = Math.min(3.6, dist * 0.45);
    arrowGroup.visible = true;
    arrowGroup.position.set(px + (dx / dist) * lead, groundY + 2.15, pz + (dz / dist) * lead); // 估算：骑手前方悬浮导向，避开跟拍镜头遮挡
    const desiredYaw = Math.atan2(-(tx - px), -(tz - pz));
    if (arrowYaw === null || dt <= 0) {
      arrowYaw = desiredYaw;
    } else {
      let delta = desiredYaw - arrowYaw;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      arrowYaw += delta * (1 - Math.exp(-12 * dt));
    }
    arrowGroup.rotation.y = arrowYaw;
  }

  function playTones(freqs, step = 0.085, duration = 0.16, type = 'sine', volume = 0.06) {
    try {
      const audioCtx = getSharedSfxAudioContext?.();
      if (!audioCtx) return;
      if (audioCtx.state === 'suspended') audioCtx.resume?.();
      const startAt = audioCtx.currentTime + 0.01;
      freqs.forEach((freq, index) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const at = startAt + index * step;
        osc.type = type;
        osc.frequency.setValueAtTime(freq, at);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(volume, at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(at);
        osc.stop(at + duration + 0.02);
      });
    } catch {
      // 音频上下文不可用时静默降级
    }
  }

  function pickOrder() {
    if (!candidates.length) return null;
    const origin = getPlayerPosition() || { x: 0, z: 0 };
    const different = candidates.filter((entry) => entry.id !== lastTargetId);
    const basePool = different.length ? different : candidates;
    const inRange = (minDist, maxDist) => basePool.filter((entry) => {
      const dist = Math.hypot(entry.center.x - origin.x, entry.center.z - origin.z);
      return dist >= minDist && dist <= maxDist;
    });
    let pool = inRange(75, 290);
    if (!pool.length) pool = inRange(45, 420);
    if (!pool.length) pool = basePool;
    const target = pool[Math.floor(Math.random() * pool.length)];
    if (!target) return null;

    const safe = campus?.life?.findSafeSpot?.(target.center.x, target.center.z, 2.0, false);
    const tx = Array.isArray(safe) && Number.isFinite(safe[0]) ? safe[0] : target.center.x;
    const tz = Array.isArray(safe) && Number.isFinite(safe[1]) ? safe[1] : target.center.z;
    const rawGroundY = campus?.life?.getGroundY?.(tx, tz);
    const groundY = Number.isFinite(rawGroundY) ? rawGroundY : 0;
    const urgent = ordersDone > 0 && (ordersDone + 1) % 3 === 0;
    const dist = Math.hypot(tx - origin.x, tz - origin.z);
    const parSec = Math.round(Math.max(12, Math.min(34, dist / (urgent ? 13 : 10) + 6)));

    lastTargetId = target.id;
    currentOrder = {
      index: ordersDone + 1,
      targetId: target.id,
      name: target.name || '校园地标',
      targetName: target.name || '校园地标',
      kind: target.kind,
      item: ORDER_ITEMS[Math.floor(Math.random() * ORDER_ITEMS.length)],
      x: tx,
      z: tz,
      groundY,
      distM: Math.round(dist),
      urgent,
      parSec,
      elapsed: 0,
    };
    return currentOrder;
  }

  function start() {
    if (active) return getState();
    if (controls?.getMode?.() === 'orbit' || !ebikes?.isRiding?.()) {
      controls?.setMode?.('walk');
      const mounted = ebikes?.mountNearest?.(controls?.getPlayerPos?.(), controls?.getYaw?.() ?? 0, true);
      if (mounted) {
        controls?.setExternalRide?.(true, { x: mounted.x, z: mounted.z, yaw: mounted.yaw });
      }
    }
    active = true;
    finished = false;
    timeLeft = 90;
    ordersDone = 0;
    combo = 0;
    maxCombo = 0;
    score = 0;
    evadeBonusTotal = 0;
    lastResult = null;
    currentOrder = null;
    lastTargetId = null;
    arrowYaw = null;
    frameElapsed = 0;
    pickOrder();
    refreshMarkers(0, 0);
    playTones([523.25, 659.25, 783.99], 0.09, 0.18, 'triangle', 0.07);
    onStateChange?.(getState());
    return getState();
  }

  function finishRun(reason) {
    if (finished && !active) return lastResult;
    active = false;
    finished = true;
    hideMarkers();
    const ptsBase = ordersDone > 0 ? Math.max(25, Math.round(score * 0.65)) : 10;
    const award = awardCampusPoints(ptsBase, '扬大急送结算');
    const rec = recordDeliveryRun(campusId, { orders: ordersDone, maxCombo, score });
    const daily = ordersDone >= 2 ? markDailyChallenge('delivery_2') : { newlyCompleted: false, reward: 0 };
    lastResult = {
      reason,
      orders: ordersDone,
      ordersDone,
      maxCombo,
      score,
      evadeBonusTotal,
      points: award.gained,
      pointsGained: award.gained,
      isNewBest: rec.isNewBest,
      dailyBonus: daily.newlyCompleted ? daily.reward : 0,
      campusId,
      campusName,
    };
    currentOrder = null;
    timeLeft = Math.max(0, timeLeft);
    playTones(ordersDone > 0 ? [659.25, 523.25, 392] : [329.63, 261.63], 0.11, 0.22, 'sine', 0.06);
    onToast?.(`${reason}：完成 ${ordersDone} 单，得分 ${score}，获得校园积分 +${award.gained}`);
    onStateChange?.(getState());
    return lastResult;
  }

  function update(dt = 0.016, elapsed = frameElapsed) {
    if (!active) return;
    const mode = controls?.getMode?.();
    if (mode === 'fps' || mode === 'raid' || mode === 'orbit') {
      stop({ silent: true });
      return;
    }
    const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.25)) : 0.016;
    frameElapsed = Number.isFinite(elapsed) ? elapsed : frameElapsed + safeDt;
    timeLeft = Math.max(0, timeLeft - safeDt);
    if (currentOrder) currentOrder.elapsed += safeDt;
    refreshMarkers(safeDt, frameElapsed);

    const playerPos = getPlayerPosition();
    if (currentOrder && playerPos) {
      const distM = Math.hypot(playerPos.x - currentOrder.x, playerPos.z - currentOrder.z);
      currentOrder.distM = Math.round(distM);
      if (distM <= 10.5) {
        const doneOrder = currentOrder;
        ordersDone += 1;
        if (doneOrder.elapsed <= doneOrder.parSec) combo += 1;
        else combo = 1;
        maxCombo = Math.max(maxCombo, combo);
        const base = doneOrder.urgent ? 75 : 45;
        const mult = 1 + Math.min(1.5, (combo - 1) * 0.25);
        const wanted = Number(ebikes?.getState?.()?.wantedStars) || 0;
        const evadeBonus = wanted * 30;
        const gain = Math.round(base * mult) + evadeBonus;
        score += gain;
        evadeBonusTotal += evadeBonus;
        const bonusSec = doneOrder.urgent ? 16 : 13;
        timeLeft = Math.min(99, timeLeft + bonusSec);
        onToast?.(`送达${doneOrder.name}·${doneOrder.item}！连击 x${mult.toFixed(2)}（${combo} 连），得分 +${gain}，甩尾赏金 +${evadeBonus}，加时 +${bonusSec} 秒`);
        playTones(doneOrder.urgent ? [783.99, 987.77, 1174.66, 1567.98] : [659.25, 783.99, 987.77, 1318.51], 0.075, 0.16, 'triangle', 0.07);
        currentOrder = null;
        pickOrder();
        refreshMarkers(safeDt, frameElapsed);
        onStateChange?.(getState());
      }
    }
    if (timeLeft <= 0) {
      finishRun('班次时间到');
      return;
    }
    hudNotifyAcc += safeDt;
    if (hudNotifyAcc >= 0.18) {
      hudNotifyAcc = 0;
      onStateChange?.(getState());
    }
  }

  function stop({ silent = false } = {}) {
    if (active && !silent && ordersDone > 0) return finishRun('提前收车结算');
    active = false;
    currentOrder = null;
    hideMarkers();
    if (!silent) onToast?.('已收车');
    onStateChange?.(getState());
    return null;
  }

  function clearResult() {
    finished = false;
    lastResult = null;
    onStateChange?.(getState());
  }

  function getState() {
    const ebikeState = ebikes?.getState?.() || null;
    return {
      active,
      finished,
      timeLeft: Number(Math.max(0, timeLeft).toFixed(1)),
      ordersDone,
      combo,
      maxCombo,
      score,
      evadeBonusTotal,
      campusId,
      campusName,
      currentOrder: currentOrder ? { ...currentOrder, distM: currentOrder.distM } : null,
      riding: Boolean(ebikes?.isRiding?.()),
      mode: controls?.getMode?.() || 'walk',
      ebikeState,
      lastResult,
    };
  }

  function isActive() {
    return active;
  }

  function dispose() {
    active = false;
    hideMarkers();
    parentGroup?.remove?.(beaconGroup);
    parentGroup?.remove?.(arrowGroup);
    [beamGeo, ringGeo, parcelGeo, arrowGeo].forEach((geo) => geo.dispose());
    [beamMat, ringMat, parcelMat, arrowMat].forEach((mat) => mat.dispose());
  }

  return { start, update, stop, clearResult, isActive, getState, dispose };
}
