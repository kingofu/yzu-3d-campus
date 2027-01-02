// 漫游控制模块：支持“鸟瞰自由漫游（Orbit）”与“人视校园漫步（WASD + 拖拽环视）”双模式及平滑飞行过渡。
import * as THREE from 'three';
import { OrbitControls } from '../vendor/controls/OrbitControls.js';

export function createControls(camera, renderer, initialView, bounds, signal = null) {
  const dom = renderer.domElement;
  const orbit = new OrbitControls(camera, dom);
  orbit.target.set(initialView.target.x, initialView.target.y, initialView.target.z);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.075;
  orbit.enablePan = true;
  orbit.screenSpacePanning = false;
  orbit.panSpeed = 1.05;
  orbit.rotateSpeed = 0.85;
  // 地图式操作：左键水平平行拖动、右键（或 Ctrl/Shift+左键）绕中心旋转、滚轮缩放
  orbit.mouseButtons = {
    LEFT: THREE.MOUSE.PAN,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: THREE.MOUSE.ROTATE,
  };
  orbit.touches = {
    ONE: THREE.TOUCH.PAN,
    TWO: THREE.TOUCH.DOLLY_ROTATE,
  };
  // 估算：最近 1.4 米、最远按校区跨度自适应，兼顾近景雕像/萌猫端详与全校鸟瞰。
  orbit.minDistance = 1.4;
  orbit.maxDistance = Math.max(1450, Math.round((initialView.span || 750) * 2.2));
  orbit.minPolarAngle = 0.08;
  orbit.maxPolarAngle = Math.PI * 0.486;
  orbit.autoRotate = false;
  orbit.autoRotateSpeed = 0.46;
  orbit.zoomToCursor = true;
  orbit.update();

  const defaultSpawn = initialView.defaultSpawn || [bounds.cx, bounds.cz];
  const walkArea = initialView.walkBounds || bounds;
  let mode = 'orbit'; // 'orbit' | 'walk' | 'fps' | 'raid'
  const isCombatMode = (m = mode) => m === 'fps' || m === 'raid';
  const isFirstPersonMode = (m = mode) => m === 'walk' || isCombatMode(m);
  let flyState = null;
  let walkValidator = null;
  let groundHeightFn = null;
  let movingNow = false;
  let walkPaused = false;
  let fpsSpeedMult = 1.0;
  let walkSpeedMult = 1.0;
  const touchMove = { x: 0, z: 0, sprint: false };
  const modeListeners = new Set();
  const externalRide = {
    active: false,
    x: 0,
    z: 0,
    yaw: 0,
    lookYawOffset: 0,
    lookPitchOffset: 0.16,
  };

  function setExternalRide(active, pos = null) {
    const next = Boolean(active);
    externalRide.active = next;
    externalRide.lookYawOffset = 0;
    externalRide.lookPitchOffset = 0.16;
    if (pos) {
      externalRide.x = pos.x;
      externalRide.z = pos.z;
      if (Number.isFinite(pos.yaw)) {
        externalRide.yaw = pos.yaw;
        walkState.yaw = pos.yaw;
      }
      camera.position.x = pos.x;
      camera.position.z = pos.z;
      camera.position.y = getEyeY(pos.x, pos.z);
      walkState.pitch = -0.04;
      applyWalkOrientation();
    }
    if (!next && Math.abs(camera.fov - 46) > 0.1) {
      camera.fov = 46;
      camera.updateProjectionMatrix();
    }
  }

  function updateExternalRidePos(x, z, yaw) {
    externalRide.x = x;
    externalRide.z = z;
    externalRide.yaw = yaw;
    walkState.yaw = yaw;
  }

  function getRideInput() {
    return {
      keys: walkState.keys,
      touchMove,
      lookYawOffset: externalRide.lookYawOffset,
      lookPitchOffset: externalRide.lookPitchOffset,
      dragging: walkState.dragging,
    };
  }

  function dampRideLookOffset(amount) {
    externalRide.lookYawOffset *= Math.max(0, 1 - amount);
    if (Math.abs(externalRide.lookYawOffset) < 0.005) externalRide.lookYawOffset = 0;
  }

  function onModeChange(cb) {
    modeListeners.add(cb);
  }

  // 人视漫步 / FPS 状态（估算：眼高在地面之上约 2.08 米，漫步 16 米/秒，FPS 9.5 米/秒，冲刺 14.5 米/秒）
  const WALK_EYE_OFFSET = 2.08;
  const walkState = {
    yaw: 0,
    pitch: -0.04,
    dragging: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
    keys: new Set(),
  };

  function getEyeY(x, z) {
    const gy = groundHeightFn ? groundHeightFn(x, z) : 0.125;
    return gy + WALK_EYE_OFFSET;
  }

  function clampWalkPos(px, pz) {
    return [
      Math.max(walkArea.minX - 60, Math.min(walkArea.maxX + 60, px)),
      Math.max(walkArea.minZ - 60, Math.min(walkArea.maxZ + 60, pz)),
    ];
  }

  function setWalkValidator(fn) {
    walkValidator = fn;
  }

  function setGroundHeightProvider(fn) {
    groundHeightFn = fn;
  }

  // 手账/目录定位 NPC 时的镜头遮挡规避：树位提供者（[x,z,树冠半径]）与视线净空检测（建筑/围墙）
  let treeProvider = null;
  let viewLineClear = null;
  function setSightContext(ctx = {}) {
    if (typeof ctx.getTrees === 'function') treeProvider = ctx.getTrees;
    if (typeof ctx.isLineClear === 'function') viewLineClear = ctx.isLineClear;
  }

  function isFocusLineClear(tx, tz, cx, cz) {
    if (viewLineClear && !viewLineClear(tx, tz, cx, cz, 0.35)) return false;
    if (!treeProvider) return true;
    const trees = treeProvider() || [];
    if (trees.length === 0) return true;
    const dx = cx - tx;
    const dz = cz - tz;
    const len2 = dx * dx + dz * dz || 1;
    for (let i = 0; i < trees.length; i += 1) {
      const tr = trees[i];
      const px = tr[0];
      const pz = tr[1];
      const r = tr[2] || 3.0;
      // 镜头落点避开树冠（估算：树冠半径 + 1.7m 余量）
      if (Math.hypot(cx - px, cz - pz) < r + 1.7) return false;
      // 人物到镜头的视线中段避开树冠（忽略紧贴人物端的 1.2m）
      const t = ((px - tx) * dx + (pz - tz) * dz) / len2;
      if (t <= 0.11 || t >= 1.0) continue;
      const qx = tx + dx * t;
      const qz = tz + dz * t;
      if (Math.hypot(px - qx, pz - qz) < r * 0.92) return false;
    }
    return true;
  }

  function setTouchMove(x = 0, z = 0, sprint = false) {
    touchMove.x = Number(x) || 0;
    touchMove.z = Number(z) || 0;
    touchMove.sprint = Boolean(sprint);
  }

  function setWalkPaused(paused) {
    walkPaused = Boolean(paused);
    if (walkPaused) {
      walkState.dragging = false;
      walkState.pointerId = null;
      walkState.keys.clear();
      touchMove.x = 0;
      touchMove.z = 0;
    }
  }

  function setFpsSpeedMultiplier(mult) {
    fpsSpeedMult = Math.max(0.5, Number(mult) || 1.0);
  }

  function setWalkSpeedMultiplier(mult) {
    walkSpeedMult = Math.max(0.5, Number(mult) || 1.0);
  }

  let dropInJustSkippedAt = 0;

  function cancelFly() {
    const hadDropIn = Boolean(flyState?.finishWalk);
    flyState = null;
    if (hadDropIn && mode === 'orbit') orbit.enabled = true;
  }

  function completeDropInNow(isManualSkip = false) {
    const land = flyState?.finishWalk;
    if (!land) return false;
    flyState = null;
    if (isManualSkip) dropInJustSkippedAt = performance.now();
    const prevMode = mode;
    mode = 'walk';
    orbit.enabled = false;
    camera.position.set(land.x, getEyeY(land.x, land.z), land.z);
    lookAtPoint(land.lookAt[0], land.lookAt[1], land.lookAt[2]);
    for (const cb of modeListeners) cb(mode, prevMode);
    land.onLanded?.();
    return true;
  }

  orbit.addEventListener('start', () => {
    if (flyState?.finishWalk) return;
    cancelFly();
  });

  const internalAbort = signal ? null : new AbortController();
  const listenOpts = { signal: signal || internalAbort.signal };

  const DROPIN_SKIP_KEYS = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'Space', 'KeyE', 'KeyF',
  ]);

  // 键盘事件（漫步模式 WASD/方向键，鸟瞰模式亦支持 WASD 轻平移）
  window.addEventListener('keydown', (e) => {
    if (walkPaused) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    if (flyState?.finishWalk && DROPIN_SKIP_KEYS.has(e.code)) {
      if (performance.now() - flyState.startTime > 180) completeDropInNow(true);
    }
    walkState.keys.add(e.code);
  }, listenOpts);
  window.addEventListener('keyup', (e) => {
    walkState.keys.delete(e.code);
  }, listenOpts);
  window.addEventListener('blur', () => {
    walkState.keys.clear();
    walkState.dragging = false;
    walkState.pointerId = null;
  }, listenOpts);
  document.addEventListener('pointerlockchange', () => {
    walkState.dragging = false;
    walkState.pointerId = null;
  }, listenOpts);

  // 漫步 / FPS / 凌晨 模式鼠标拖拽环视 + PointerLock 自由瞄准（兼容多指触控）
  dom.addEventListener('pointerdown', (e) => {
    if (flyState?.finishWalk) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (performance.now() - flyState.startTime > 180) completeDropInNow(true);
      return;
    }
    if (!isFirstPersonMode() || walkPaused) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cancelFly();
    if (isCombatMode() && e.pointerType === 'mouse' && document.pointerLockElement !== dom) {
      dom.requestPointerLock?.().catch?.(() => {});
    }
    if (walkState.pointerId === null) {
      walkState.dragging = true;
      walkState.pointerId = e.pointerId;
      walkState.lastX = e.clientX;
      walkState.lastY = e.clientY;
    }
  }, listenOpts);
  window.addEventListener('pointermove', (e) => {
    if (!isFirstPersonMode() || walkPaused) return;
    if (isCombatMode() && document.pointerLockElement === dom) {
      walkState.yaw -= (e.movementX || 0) * 0.0024;
      walkState.pitch = Math.max(-0.75, Math.min(0.75, walkState.pitch - (e.movementY || 0) * 0.0022));
      applyWalkOrientation();
      return;
    }
    if (!walkState.dragging || e.pointerId !== walkState.pointerId) return;
    const dx = e.clientX - walkState.lastX;
    const dy = e.clientY - walkState.lastY;
    walkState.lastX = e.clientX;
    walkState.lastY = e.clientY;
    if (externalRide.active) {
      externalRide.lookYawOffset -= dx * 0.0052;
      externalRide.lookPitchOffset = Math.max(-0.08, Math.min(0.65, externalRide.lookPitchOffset + dy * 0.0036));
      return;
    }
    walkState.yaw -= dx * 0.0042;
    walkState.pitch = Math.max(-0.75, Math.min(0.75, walkState.pitch - dy * 0.0036));
    applyWalkOrientation();
  }, listenOpts);
  const endLookDrag = (e) => {
    if (e.pointerId === walkState.pointerId) {
      walkState.dragging = false;
      walkState.pointerId = null;
    }
  };
  window.addEventListener('pointerup', endLookDrag, listenOpts);
  window.addEventListener('pointercancel', endLookDrag, listenOpts);

  function applyWalkOrientation() {
    const euler = new THREE.Euler(walkState.pitch, walkState.yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(euler);
  }

  function setFocusLocked(locked) {
    orbit.zoomToCursor = !locked;
  }

  function lookAtPoint(x, y, z) {
    const dx = x - camera.position.x;
    const dy = y - camera.position.y;
    const dz = z - camera.position.z;
    const horiz = Math.hypot(dx, dz) || 1;
    walkState.yaw = Math.atan2(-dx, -dz);
    walkState.pitch = Math.max(-0.72, Math.min(0.65, Math.atan2(dy, horiz)));
    applyWalkOrientation();
  }

  function flyTo(positionArr, targetArr, durationMs = 950, focusLocked = false) {
    if (mode !== 'orbit') setMode('orbit');
    else if (flyState?.finishWalk) {
      cancelFly();
      orbit.enabled = true;
    }
    setFocusLocked(focusLocked);
    if (durationMs <= 0) {
      flyState = null;
      camera.position.set(positionArr[0], positionArr[1], positionArr[2]);
      orbit.target.set(targetArr[0], targetArr[1], targetArr[2]);
      orbit.update();
      return;
    }
    flyState = {
      startTime: performance.now(),
      duration: durationMs,
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(positionArr[0], positionArr[1], positionArr[2]),
      fromTarget: orbit.target.clone(),
      toTarget: new THREE.Vector3(targetArr[0], targetArr[1], targetArr[2]),
    };
  }

  function focusOnMeta(meta, keepWalkMode = false) {
    if (mode === 'walk' && keepWalkMode) {
      lookAtPoint(meta.center.x, meta.center.y, meta.center.z);
      return;
    }
    if (meta.kind === 'cat' || meta.kind === 'pedestrian') {
      if (meta.kind === 'cat') {
        const dist = 3.8;
        const height = 1.85;
        const target = [meta.center.x, meta.center.y ?? 0.28, meta.center.z];
        const yaw = (meta.frontYaw ?? 0.55) + 0.35;
        const pos = [meta.center.x + Math.sin(yaw) * dist, height, meta.center.z + Math.cos(yaw) * dist];
        flyTo(pos, target, 800, true);
        return;
      }
      // 人物特写：从原东南侧机位起按偏航角依次试探，选第一个不被建筑/围墙与树冠遮挡的机位
      const target = [meta.center.x, 1.1, meta.center.z];
      const dist = 10.5;
      const yawBase = 0.65;
      const yawOffsets = [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5, 2.05, -2.05, 2.55, -2.55, 3.1, -3.1];
      const distScales = [1, 1.18, 0.9];
      let spot = null;
      for (const ds of distScales) {
        for (const off of yawOffsets) {
          const yaw = yawBase + off;
          const d = dist * ds;
          const cx = meta.center.x + Math.sin(yaw) * d;
          const cz = meta.center.z + Math.cos(yaw) * d;
          if (isFocusLineClear(meta.center.x, meta.center.z, cx, cz)) {
            spot = [cx, cz, d];
            break;
          }
        }
        if (spot) break;
      }
      if (spot) {
        const [cx, cz, d] = spot;
        flyTo([cx, 1.1 + (5.2 - 1.1) * (d / dist), cz], target, 800, true);
      } else {
        // 四周都被遮挡（极罕见）：抬高镜头越过障碍俯视人物
        flyTo([meta.center.x + dist * 0.62, 8.6, meta.center.z + dist * 0.78], target, 800, true);
      }
      return;
    }
    if (meta.focusDist) {
      const yaw = (meta.frontYaw ?? 0) + 0.24;
      const dist = meta.focusDist;
      const target = [meta.center.x, meta.center.y, meta.center.z];
      const pos = [
        meta.center.x + Math.sin(yaw) * dist,
        meta.focusHeight ?? (meta.topY ? meta.topY * 0.6 + 1.6 : 4.2),
        meta.center.z + Math.cos(yaw) * dist,
      ];
      flyTo(pos, target, 800, true);
      return;
    }
    const dist = Math.max(48, Math.min(145, (meta.span || 50) * 1.65));
    const target = [meta.center.x, Math.min(meta.center.y, 12), meta.center.z];
    const pos = [
      meta.center.x + dist * 0.62,
      Math.max(24, (meta.topY || 14) + dist * 0.52),
      meta.center.z + dist * 0.78,
    ];
    flyTo(pos, target, 900, true);
  }

  function findSafeWalkSpotAround(cx, cz, baseDist, preferredYaw = 0, enforceBoundary = false) {
    const yawOffsets = [0, 0.45, -0.45, 0.9, -0.9, 1.45, -1.45, 2.2, -2.2, Math.PI];
    const distScales = baseDist < 5
      ? [baseDist, baseDist + 1.2, Math.max(1.6, baseDist - 0.7), baseDist + 2.8]
      : [baseDist, baseDist + 2.5, Math.max(4.5, baseDist - 1.5), baseDist + 6.0];
    for (const r of distScales) {
      for (const aOff of yawOffsets) {
        const yaw = preferredYaw + aOff;
        const sx = cx + Math.sin(yaw) * r;
        const sz = cz + Math.cos(yaw) * r;
        if (!walkValidator || walkValidator(sx, sz, 1.1, enforceBoundary)) {
          return [sx, sz];
        }
      }
    }
    return findSafeGroundSpot(cx, cz + baseDist, enforceBoundary);
  }

  function walkNear(meta) {
    setMode('walk');
    const baseDist = meta.kind === 'cat'
      ? 2.6
      : meta.kind === 'animal'
        ? 3.4
        : meta.kind === 'pedestrian'
          ? 5.2
          : meta.focusDist
            ? 6.2
            : Math.max(26, (meta.span || 40) * 0.65);
    const [sx, sz] = findSafeWalkSpotAround(
      meta.center.x,
      meta.center.z,
      baseDist,
      meta.frontYaw ?? 0,
      false
    );
    const eyeY = getEyeY(sx, sz);
    camera.position.set(sx, eyeY, sz);
    const dx = meta.center.x - sx;
    const dz = meta.center.z - sz;
    walkState.yaw = Math.atan2(-dx, -dz);
    const targetY = meta.kind === 'cat'
      ? (meta.center.y ?? 0.26)
      : meta.kind === 'animal'
        ? (meta.center.y ?? 0.45)
        : meta.kind === 'pedestrian'
          ? (meta.center.y ?? 1.25)
          : null;
    if (targetY !== null) {
      const horiz = Math.hypot(dx, dz) || 1;
      walkState.pitch = Math.max(-0.75, Math.min(0.65, Math.atan2(targetY - eyeY, horiz)));
    } else {
      walkState.pitch = meta.focusDist ? 0.10 : 0.06;
    }
    applyWalkOrientation();
  }

  function findSafeGroundSpot(tx, tz, enforceBoundary = true) {
    if (!walkValidator || walkValidator(tx, tz, 1.0, enforceBoundary)) return [tx, tz];
    for (const rad of [4, 8, 14, 22]) {
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        const cx = tx + Math.cos(a) * rad;
        const cz = tz + Math.sin(a) * rad;
        if (walkValidator(cx, cz, 1.0, enforceBoundary)) return [cx, cz];
      }
    }
    return [...defaultSpawn];
  }

  function teleportTo(x, z) {
    setMode('walk');
    const [sx, sz] = findSafeGroundSpot(x, z, false);
    camera.position.set(sx, getEyeY(sx, sz), sz);
    applyWalkOrientation();
  }

  function requestPointerLock() {
    if (!isCombatMode(mode)) return false;
    if (document.pointerLockElement === dom) return true;
    try {
      const ret = dom.requestPointerLock?.();
      if (ret && typeof ret.catch === 'function') ret.catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  function setMode(nextMode) {
    if (nextMode === mode) {
      if (nextMode === 'orbit' && flyState?.finishWalk) {
        cancelFly();
        orbit.enabled = true;
        orbit.update();
      }
      return mode;
    }
    cancelFly();
    const prevMode = mode;
    mode = nextMode;
    walkPaused = false;
    walkState.dragging = false;
    walkState.pointerId = null;
    fpsSpeedMult = 1.0;
    // 战斗模式（午夜 / 凌晨）缩小近裁剪面防止枪托裁切，退出时恢复
    const targetNear = isCombatMode(mode) ? 0.14 : 0.5;
    if (camera.near !== targetNear) {
      camera.near = targetNear;
      camera.updateProjectionMatrix();
    }
    if (!isCombatMode(mode) && document.pointerLockElement === dom) {
      document.exitPointerLock?.();
    }
    if (isFirstPersonMode(mode)) {
      orbit.enabled = false;
      const enforceBnd = isCombatMode(mode);
      if (prevMode === 'orbit') {
        const tx = orbit.target.x;
        const tz = orbit.target.z;
        const camDist = camera.position.distanceTo(orbit.target);
        const nearOverview = Math.hypot(tx - initialView.target.x, tz - initialView.target.z) < 55;
        const scenic = !enforceBnd ? initialView.scenicWalk : null;

        // 从全景或远距鸟瞰切入人视漫步时，优先落到各校区专属黄金构图机位，避免落入空地或楼背
        if (scenic && (camDist > 165 || nearOverview)) {
          const [startX, startZ] = findSafeGroundSpot(scenic.spawn[0], scenic.spawn[1], false);
          camera.position.set(startX, getEyeY(startX, startZ), startZ);
          const dx = scenic.lookAt[0] - startX;
          const dy = scenic.lookAt[1] - camera.position.y;
          const dz = scenic.lookAt[2] - startZ;
          const horiz = Math.hypot(dx, dz) || 1;
          walkState.yaw = Math.atan2(-dx, -dz);
          walkState.pitch = Math.max(0.03, Math.min(0.22, Math.atan2(dy, horiz)));
          applyWalkOrientation();
        } else {
          const inBounds =
            tx >= walkArea.minX - 20 && tx <= walkArea.maxX + 20 &&
            tz >= walkArea.minZ - 20 && tz <= walkArea.maxZ + 20;
          // 已拉近盯住某地标时，沿当前鸟瞰观察方向退至前方开阔地面，保持所看建筑居中入画
          const vx = camera.position.x - tx;
          const vz = camera.position.z - tz;
          const vLen = Math.hypot(vx, vz) || 1;
          const backDist = Math.min(34, Math.max(18, camDist * 0.32));
          const rawX = inBounds ? tx + (vx / vLen) * backDist : defaultSpawn[0];
          const rawZ = inBounds ? tz + (vz / vLen) * backDist : defaultSpawn[1];
          const [startX, startZ] = findSafeGroundSpot(rawX, rawZ, enforceBnd);
          camera.position.set(startX, getEyeY(startX, startZ), startZ);
          const lookX = inBounds ? tx : bounds.cx;
          const lookZ = inBounds ? tz : bounds.cz;
          const dx = lookX - startX;
          const dz = lookZ - startZ;
          walkState.yaw = Math.atan2(-dx, -dz);
          walkState.pitch = isCombatMode(mode) ? 0.0 : 0.075;
          applyWalkOrientation();
        }
      } else if (enforceBnd && walkValidator && !walkValidator(camera.position.x, camera.position.z, 0.85, true)) {
        const [sx, sz] = findSafeGroundSpot(camera.position.x, camera.position.z, true);
        camera.position.set(sx, getEyeY(sx, sz), sz);
      }
    } else {
      orbit.enabled = true;
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      orbit.target.set(
        camera.position.x + forward.x * 45,
        0,
        camera.position.z + forward.z * 45
      );
      camera.position.set(
        camera.position.x - forward.x * 38,
        Math.max(42, camera.position.y + 40),
        camera.position.z - forward.z * 38
      );
      orbit.update();
    }
    for (const cb of modeListeners) cb(mode, prevMode);
    return mode;
  }

  function zoomBy(factor) {
    if (isFirstPersonMode(mode)) {
      if (walkPaused) return;
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      forward.y = 0;
      if (forward.lengthSq() > 1e-4) forward.normalize();
      const step = factor < 1 ? 18 : -18;
      const nx = camera.position.x + forward.x * step;
      const nz = camera.position.z + forward.z * step;
      const enforceBnd = isCombatMode(mode);
      if (walkValidator) {
        if (walkValidator(nx, nz, 0.85, enforceBnd)) {
          const [cx, cz] = clampWalkPos(nx, nz);
          camera.position.x = cx;
          camera.position.z = cz;
        } else if (walkValidator(nx, camera.position.z, 0.85, enforceBnd)) {
          const [cx] = clampWalkPos(nx, camera.position.z);
          camera.position.x = cx;
        } else if (walkValidator(camera.position.x, nz, 0.85, enforceBnd)) {
          const [, cz] = clampWalkPos(camera.position.x, nz);
          camera.position.z = cz;
        }
      } else {
        const [cx, cz] = clampWalkPos(nx, nz);
        camera.position.x = cx;
        camera.position.z = cz;
      }
      camera.position.y = getEyeY(camera.position.x, camera.position.z);
      return;
    }
    cancelFly();
    const offset = camera.position.clone().sub(orbit.target);
    const nextDist = Math.max(orbit.minDistance, Math.min(orbit.maxDistance, offset.length() * factor));
    offset.setLength(nextDist);
    camera.position.copy(orbit.target).add(offset);
    orbit.update();
  }

  function resetView() {
    orbit.autoRotate = false;
    flyTo(
      [initialView.position.x, initialView.position.y, initialView.position.z],
      [initialView.target.x, initialView.target.y, initialView.target.z],
      850
    );
  }

  // 进场平滑航拍滑翔运镜：从略高略外侧轻弧推入主鸟瞰机位，触碰任意键鼠立即让权
  function playIntroGlide() {
    if (mode !== 'orbit') return;
    const tx = initialView.target.x;
    const ty = initialView.target.y;
    const tz = initialView.target.z;
    const dx = initialView.position.x - tx;
    const dy = initialView.position.y - ty;
    const dz = initialView.position.z - tz;
    const cosA = Math.cos(0.22);
    const sinA = Math.sin(0.22);
    const startPos = new THREE.Vector3(
      tx + (dx * cosA - dz * sinA) * 1.18,
      ty + dy * 1.16 + 22,
      tz + (dx * sinA + dz * cosA) * 1.18
    );
    camera.position.copy(startPos);
    orbit.target.set(tx, ty, tz);
    orbit.update();
    flyState = {
      startTime: performance.now(),
      duration: 1650,
      fromPos: startPos,
      toPos: new THREE.Vector3(initialView.position.x, initialView.position.y, initialView.position.z),
      fromTarget: new THREE.Vector3(tx, ty, tz),
      toTarget: new THREE.Vector3(tx, ty, tz),
    };
  }

  // 进校默认黄金广场俯冲落地：从低空 26m 柔和滑降到人视广场机位，触碰键鼠立刻让权
  function playScenicDropIn(onLanded = null) {
    const scenic = initialView.scenicWalk;
    if (!scenic || !Array.isArray(scenic.spawn) || !Array.isArray(scenic.lookAt)) {
      playIntroGlide();
      return false;
    }
    const [sx, sz] = findSafeGroundSpot(scenic.spawn[0], scenic.spawn[1], false);
    const eyeY = getEyeY(sx, sz);
    const lx = scenic.lookAt[0];
    const ly = scenic.lookAt[1];
    const lz = scenic.lookAt[2];
    const fdx = lx - sx;
    const fdz = lz - sz;
    const fLen = Math.hypot(fdx, fdz) || 1;
    const fx = fdx / fLen;
    const fz = fdz / fLen;
    // 估算：从落地机位后上方约 24m、高出约 24m 处低空俯冲进场
    const startPos = new THREE.Vector3(sx - fx * 24, eyeY + 24, sz - fz * 24);
    const startTarget = new THREE.Vector3(sx + fx * 18, Math.max(4, ly * 0.7), sz + fz * 18);
    const endPos = new THREE.Vector3(sx, eyeY, sz);
    const endTarget = new THREE.Vector3(lx, ly, lz);
    mode = 'orbit';
    orbit.enabled = false;
    camera.position.copy(startPos);
    orbit.target.copy(startTarget);
    camera.lookAt(startTarget);
    flyState = {
      startTime: performance.now(),
      duration: 1120,
      fromPos: startPos,
      toPos: endPos,
      fromTarget: startTarget,
      toTarget: endTarget,
      finishWalk: { x: sx, z: sz, lookAt: [lx, ly, lz], onLanded },
    };
    return true;
  }

  function setAutoOrbit(flag) {
    const next = Boolean(flag);
    if (next && mode !== 'orbit') setMode('orbit');
    cancelFly();
    orbit.autoRotate = next;
    return orbit.autoRotate;
  }

  function isAutoOrbit() {
    return Boolean(orbit.autoRotate && mode === 'orbit');
  }

  function getCompassHeadingDeg() {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    // -Z 为正北，+X 为正东；返回顺时针偏离正北的角度
    return (Math.atan2(dir.x, -dir.z) * 180) / Math.PI;
  }

  function update(dt) {
    const clampedDt = Math.max(0, Math.min(Number.isFinite(dt) ? dt : 0.016, 0.08));
    if (flyState) {
      const t = Math.min(1, (performance.now() - flyState.startTime) / flyState.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(flyState.fromPos, flyState.toPos, ease);
      orbit.target.lerpVectors(flyState.fromTarget, flyState.toTarget, ease);
      if (t >= 1) {
        if (flyState.finishWalk) {
          completeDropInNow(false);
          return;
        }
        flyState = null;
      }
      if (flyState?.finishWalk) camera.lookAt(orbit.target);
      else orbit.update();
      return;
    }

    movingNow = false;
    if (isFirstPersonMode(mode)) {
      if (walkPaused) return;
      if (externalRide.active) {
        movingNow = true;
        return;
      }
      const hasTouch = Math.hypot(touchMove.x, touchMove.z) > 0.05;
      const sprint = walkState.keys.has('ShiftLeft') || walkState.keys.has('ShiftRight') || (hasTouch && touchMove.sprint);
      const baseSpeed = isCombatMode(mode)
        ? (sprint ? 9.8 : 6.4) * fpsSpeedMult * walkSpeedMult
        : (sprint ? 36 : 16) * walkSpeedMult;
      const speed = baseSpeed;
      const forward = new THREE.Vector3(-Math.sin(walkState.yaw), 0, -Math.cos(walkState.yaw));
      const right = new THREE.Vector3(Math.cos(walkState.yaw), 0, -Math.sin(walkState.yaw));
      const move = new THREE.Vector3();
      if (walkState.keys.has('KeyW') || walkState.keys.has('ArrowUp')) move.add(forward);
      if (walkState.keys.has('KeyS') || walkState.keys.has('ArrowDown')) move.sub(forward);
      if (walkState.keys.has('KeyD') || walkState.keys.has('ArrowRight')) move.add(right);
      if (walkState.keys.has('KeyA') || walkState.keys.has('ArrowLeft')) move.sub(right);
      let mag = 1.0;
      if (hasTouch) {
        const keyActive = move.lengthSq() > 0;
        move.addScaledVector(right, touchMove.x);
        move.addScaledVector(forward, -touchMove.z);
        if (!keyActive) mag = Math.min(1, Math.hypot(touchMove.x, touchMove.z));
      }
      if (move.lengthSq() > 0) {
        movingNow = true;
        move.normalize().multiplyScalar(speed * mag * clampedDt);
        const nx = camera.position.x + move.x;
        const nz = camera.position.z + move.z;
        const enforceBnd = isCombatMode(mode);
        if (walkValidator) {
          const curOk = walkValidator(camera.position.x, camera.position.z, 0.85, enforceBnd);
          if (!curOk) {
            const [cx, cz] = clampWalkPos(nx, nz);
            camera.position.x = cx;
            camera.position.z = cz;
          } else if (walkValidator(nx, nz, 0.85, enforceBnd)) {
            const [cx, cz] = clampWalkPos(nx, nz);
            camera.position.x = cx;
            camera.position.z = cz;
          } else if (walkValidator(nx, camera.position.z, 0.85, enforceBnd)) {
            const [cx] = clampWalkPos(nx, camera.position.z);
            camera.position.x = cx;
          } else if (walkValidator(camera.position.x, nz, 0.85, enforceBnd)) {
            const [, cz] = clampWalkPos(camera.position.x, nz);
            camera.position.z = cz;
          }
        } else {
          const [cx, cz] = clampWalkPos(nx, nz);
          camera.position.x = cx;
          camera.position.z = cz;
        }
      }
      const targetEyeY = getEyeY(camera.position.x, camera.position.z);
      camera.position.y += (targetEyeY - camera.position.y) * Math.min(1, clampedDt * 12);
    } else {
      // 鸟瞰模式下也支持 WASD 顺滑平移
      if (!walkPaused && walkState.keys.size > 0) {
        const dir = new THREE.Vector3();
        camera.getWorldDirection(dir);
        dir.y = 0;
        if (dir.lengthSq() > 1e-4) dir.normalize();
        const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
        const panSpeed = Math.max(30, camera.position.y * 0.45) * clampedDt;
        const delta = new THREE.Vector3();
        if (walkState.keys.has('KeyW') || walkState.keys.has('ArrowUp')) delta.add(dir);
        if (walkState.keys.has('KeyS') || walkState.keys.has('ArrowDown')) delta.sub(dir);
        if (walkState.keys.has('KeyD') || walkState.keys.has('ArrowRight')) delta.add(right);
        if (walkState.keys.has('KeyA') || walkState.keys.has('ArrowLeft')) delta.sub(right);
        if (delta.lengthSq() > 0) {
          delta.normalize().multiplyScalar(panSpeed);
          camera.position.add(delta);
          orbit.target.add(delta);
        }
      }
      orbit.update();
      // 约束地图平移范围，防止拖离校园区域
      const minX = bounds.minX - 240;
      const maxX = bounds.maxX + 240;
      const minZ = bounds.minZ - 200;
      const maxZ = bounds.maxZ + 200;
      const clampedX = Math.max(minX, Math.min(maxX, orbit.target.x));
      const clampedZ = Math.max(minZ, Math.min(maxZ, orbit.target.z));
      if (clampedX !== orbit.target.x || clampedZ !== orbit.target.z) {
        camera.position.x += clampedX - orbit.target.x;
        camera.position.z += clampedZ - orbit.target.z;
        orbit.target.x = clampedX;
        orbit.target.z = clampedZ;
      }
    }
  }

  return {
    orbit,
    getMode: () => mode,
    getYaw: () => walkState.yaw,
    isMoving: () => movingNow,
    getPlayerPos: () => (isFirstPersonMode(mode) ? (externalRide.active ? { x: externalRide.x, z: externalRide.z } : { x: camera.position.x, z: camera.position.z }) : null),
    setExternalRide,
    updateExternalRidePos,
    getRideInput,
    dampRideLookOffset,
    onModeChange,
    setWalkValidator,
    setGroundHeightProvider,
    setSightContext,
    setTouchMove,
    setWalkPaused,
    requestPointerLock,
    setFpsSpeedMultiplier,
    setWalkSpeedMultiplier,
    teleportTo,
    dispose() {
      if (document.pointerLockElement === dom) document.exitPointerLock?.();
      internalAbort?.abort();
      orbit.dispose();
    },
    setMode,
    setFocusLocked,
    lookAtPoint,
    flyTo,
    focusOnMeta,
    walkNear,
    zoomBy,
    resetView,
    playIntroGlide,
    playScenicDropIn,
    isDropInActive: () => Boolean(flyState?.finishWalk),
    wasDropInRecentlySkipped: () => (performance.now() - dropInJustSkippedAt) < 260,
    setAutoOrbit,
    isAutoOrbit,
    getCompassHeadingDeg,
    update,
  };
}
