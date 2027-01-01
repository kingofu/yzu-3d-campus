// 极端灾害建筑崩塌控制器（懒加载）：强震坐沉塌陷与余震、泥石流迎流冲毁与堆积坝、龙卷风整片掀顶与爆窗残骸带。
import * as THREE from 'three';
import {
  createBuildingFxTextures,
  createRubbleMound,
  createFacadeCrackWrap,
  createCollapseDustSprites,
  createMudDebrisDam,
  createTornadoShardsAndScars,
} from './extreme-demo-buildings-mesh.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);

export function createBuildingDisasterController({ demoRoot, campus, drill, rng }) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  const bldFxGroup = new THREE.Group();
  bldFxGroup.name = '灾害建筑崩塌特效';
  bldFxGroup.visible = false;
  demoRoot.add(bldFxGroup);

  const textures = createBuildingFxTextures();
  const sharedMats = {
    rubble: new THREE.MeshStandardMaterial({ color: '#6b6054', roughness: 0.94, metalness: 0.04 }),
    slab: new THREE.MeshStandardMaterial({ color: '#948b7e', roughness: 0.88, metalness: 0.05 }),
    rebar: new THREE.MeshStandardMaterial({ color: '#383e45', roughness: 0.55, metalness: 0.65 }),
    mudRock: new THREE.MeshStandardMaterial({ color: '#463628', roughness: 0.80, metalness: 0.05 }),
    wood: new THREE.MeshStandardMaterial({ color: '#5c452f', roughness: 0.92, metalness: 0.02 }),
    mud: new THREE.MeshStandardMaterial({ color: '#3b2b1e', roughness: 0.72, metalness: 0.04 }),
  };

  // 挑选最多 6 栋可损毁建筑：优先低矮楼 + 靠近演练焦点中心
  const rawList = Array.isArray(campus?.collapsibleBuildings) ? campus.collapsibleBuildings : [];
  const cx0 = drill?.cx ?? 0;
  const cz0 = drill?.cz ?? 0;
  const sorted = [...rawList].sort((a, b) => {
    const da = Math.hypot(a.cx - cx0, a.cz - cz0);
    const db = Math.hypot(b.cx - cx0, b.cz - cz0);
    const scoreA = da - (a.isLowRise ? 38 : 0);
    const scoreB = db - (b.isLowRise ? 38 : 0);
    return scoreA - scoreB;
  }).slice(0, 6);

  const targets = sorted.map((rec, idx) => {
    const rubble = createRubbleMound(rec.span || 16, rand, sharedMats);
    rubble.position.set(rec.cx, 0, rec.cz);
    rubble.visible = false;
    const baseRubbleSX = rubble.scale.x;
    const baseRubbleSZ = rubble.scale.z;
    bldFxGroup.add(rubble);

    const crackMat = new THREE.MeshBasicMaterial({
      map: textures.crackTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const cracks = createFacadeCrackWrap(rec, crackMat);
    bldFxGroup.add(cracks);

    const dust = createCollapseDustSprites(rec, textures.dustTex, rand);
    dust.group.visible = false;
    bldFxGroup.add(dust.group);

    const dam = createMudDebrisDam(rec, rand, sharedMats);
    dam.visible = false;
    bldFxGroup.add(dam);

    return {
      idx,
      rec,
      rubble,
      baseRubbleSX,
      baseRubbleSZ,
      cracks,
      crackMat,
      dust,
      dam,
      tiltSign: idx % 2 === 0 ? 1 : -1,
      tiltAxis: (idx % 3) * 0.45 - 0.35,
      collapsed: false,
      aftershocked: false,
      collapseAt: -1,
      mudHit: false,
      mudHitAt: -1,
      ripped: false,
      ripAt: -1,
      dustPulseAt: -1,
    };
  });

  const MAX_SHARDS = 84;
  const MAX_SCARS = 16;
  const { shardInst, shardData, scarGroup, scarMeshes, dispose: disposeTornadoFx } =
    createTornadoShardsAndScars(textures.scarTex, rand, MAX_SHARDS, MAX_SCARS);
  shardInst.visible = false;
  scarGroup.visible = false;
  bldFxGroup.add(shardInst, scarGroup);

  const touchedInsts = new Set();
  const tmpDelta = new THREE.Matrix4();
  const tmpWorld = new THREE.Matrix4();
  const tmpLocal = new THREE.Matrix4();
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const shardDummy = new THREE.Object3D();

  let scarCursor = 0;
  let lastScarX = 1e9;
  let lastScarZ = 1e9;
  let eqCycleIdx = -1;
  let mudCycleIdx = -1;
  let torCycleIdx = -1;

  function syncAttachments(rec, hideRoofAtt = false) {
    const atts = rec.attachments;
    if (!atts || atts.length === 0) return;
    rec.pivotGroup.updateMatrixWorld(true);
    tmpDelta.multiplyMatrices(rec.pivotGroup.matrixWorld, rec.basePivotInv);
    const dirty = new Set();
    for (let i = 0; i < atts.length; i += 1) {
      const att = atts[i];
      if (att.isRoof && hideRoofAtt) {
        att.inst.setMatrixAt(att.idx, zeroMat);
      } else {
        tmpWorld.multiplyMatrices(tmpDelta, att.baseWorldMatrix);
        tmpLocal.multiplyMatrices(att.instWorldInv, tmpWorld);
        att.inst.setMatrixAt(att.idx, tmpLocal);
      }
      dirty.add(att.inst);
      touchedInsts.add(att.inst);
    }
    for (const inst of dirty) inst.instanceMatrix.needsUpdate = true;
  }

  function updateDustPlume(st, age, strength = 1.0) {
    if (age < 0 || age > 10.5) {
      st.dust.group.visible = false;
      return;
    }
    st.dust.group.visible = true;
    const rise = easeOutCubic(age / 4.2);
    const fade = age < 0.7 ? age / 0.7 : Math.max(0, 1 - (age - 0.7) / 9.5);
    const spanMul = Math.max(1.0, (st.rec.span || 16) / 16);
    for (let i = 0; i < st.dust.sprites.length; i += 1) {
      const sp = st.dust.sprites[i];
      const u = sp.userData;
      const spread = 1 + rise * 1.45;
      sp.position.set(
        st.rec.cx + u.ox * spread + Math.sin(age * 0.8 + u.phase) * 2.2,
        2.5 + rise * (22 + u.targetY * 0.9) * strength + i * 2.4,
        st.rec.cz + u.oz * spread + Math.cos(age * 0.7 + u.phase) * 2.0
      );
      const sz = (10 + rise * 28) * spanMul * (0.78 + (i % 2) * 0.28) * strength;
      sp.scale.set(sz, sz * 0.86, 1);
      sp.material.opacity = fade * 0.68 * strength;
    }
  }

  function resetTargetsState() {
    for (const st of targets) {
      const r = st.rec;
      r.pivotGroup.position.set(r.cx, 0, r.cz);
      r.pivotGroup.rotation.set(0, 0, 0);
      r.pivotGroup.scale.set(1, 1, 1);
      r.roofPivot.position.set(0, r.height, 0);
      r.roofPivot.rotation.set(0, 0, 0);
      r.roofPivot.scale.set(1, 1, 1);
      r.roofPivot.visible = true;
      r.pivotGroup.updateMatrixWorld(true);

      st.rubble.visible = false;
      st.rubble.scale.set(1, 0.15, 1);
      st.cracks.visible = false;
      st.cracks.position.set(r.cx, r.height * 0.48, r.cz);
      st.cracks.rotation.set(0, st.cracks.userData.baseRotY || 0, 0);
      st.cracks.scale.set(1, 1, 1);
      st.crackMat.opacity = 0;
      st.dust.group.visible = false;
      st.dam.visible = false;
      st.collapsed = false;
      st.aftershocked = false;
      st.collapseAt = -1;
      st.mudHit = false;
      st.mudHitAt = -1;
      st.ripped = false;
      st.ripAt = -1;
      st.dustPulseAt = -1;
    }
    if (touchedInsts.size > 0) {
      for (const st of targets) {
        for (const att of st.rec.attachments || []) {
          att.inst.setMatrixAt(att.idx, att.baseLocalMatrix);
        }
      }
      for (const inst of touchedInsts) inst.instanceMatrix.needsUpdate = true;
      touchedInsts.clear();
    }
    for (const m of scarMeshes) m.visible = false;
    scarCursor = 0;
    lastScarX = 1e9;
    lastScarZ = 1e9;
  }

  function reset() {
    resetTargetsState();
    shardInst.visible = false;
    scarGroup.visible = false;
    bldFxGroup.visible = false;
    eqCycleIdx = -1;
    mudCycleIdx = -1;
    torCycleIdx = -1;
  }

  function setQuality(tier) {
    shardInst.count = tier === 'low' ? 36 : tier === 'medium' ? 60 : MAX_SHARDS;
  }

  // ---------- 1) 强震：P波微震 -> S波重度坐沉塌陷/中度倾斜裂纹 -> 余震二次下沉 ----------
  function updateEarthquake(dt, elapsed, phaseT, { onCollapseBoom, cycleIdx = 0 } = {}) {
    if (cycleIdx !== eqCycleIdx) {
      resetTargetsState();
      eqCycleIdx = cycleIdx;
    }
    bldFxGroup.visible = true;
    shardInst.visible = false;
    scarGroup.visible = false;

    for (let i = 0; i < targets.length; i += 1) {
      const st = targets[i];
      const r = st.rec;
      const severe = i < 2;

      if (phaseT < 4.0) {
        r.pivotGroup.position.set(r.cx, 0, r.cz);
        r.pivotGroup.rotation.set(0, 0, 0);
        r.pivotGroup.scale.set(1, 1, 1);
        continue;
      }

      if (phaseT < 9.0) {
        const pRamp = clamp01((phaseT - 4.0) / 5.0);
        const jx = Math.sin(elapsed * 32 + i * 2.1) * 0.24 * pRamp;
        const jz = Math.cos(elapsed * 29 + i * 1.7) * 0.24 * pRamp;
        r.pivotGroup.position.set(r.cx + jx, 0, r.cz + jz);
        r.pivotGroup.rotation.set(jz * 0.025, 0, -jx * 0.025);
        st.cracks.visible = true;
        st.crackMat.opacity = pRamp * 0.45;
        syncAttachments(r, false);
        continue;
      }

      const triggerT = severe ? (9.2 + i * 1.6) : (9.8 + (i - 2) * 0.9);
      if (!st.collapsed && phaseT >= triggerT) {
        st.collapsed = true;
        st.collapseAt = phaseT;
        st.dustPulseAt = phaseT;
        onCollapseBoom?.(severe ? 1.18 : 0.72);
      }

      let afterDrop = 0;
      if (phaseT >= 23.0) {
        if (!st.aftershocked) {
          st.aftershocked = true;
          st.dustPulseAt = phaseT;
          if (i === 0 || i === 2) onCollapseBoom?.(0.78);
        }
        afterDrop = easeOutCubic((phaseT - 23.0) / 1.8) * (severe ? 1.1 : 1.35);
      }

      const p = st.collapsed ? easeOutCubic((phaseT - st.collapseAt) / (severe ? 2.1 : 2.6)) : 0;
      const shakeEnv = phaseT < 21.5
        ? Math.max(0.12, 1 - (phaseT - 9.0) / 13.5)
        : (phaseT >= 22.8 && phaseT < 26.8 ? 0.42 : 0.0);
      const vibX = Math.sin(elapsed * 26 + i * 2.7) * 0.34 * shakeEnv;
      const vibZ = Math.cos(elapsed * 23 + i * 1.9) * 0.34 * shakeEnv;

      if (severe) {
        const drop = r.height * 0.62 * p + afterDrop * 0.5;
        const tilt = 0.30 * p * st.tiltSign;
        r.pivotGroup.position.set(r.cx + vibX, -drop, r.cz + vibZ);
        r.pivotGroup.rotation.set(tilt * 0.55 + st.tiltAxis * 0.14 * p, 0.05 * p * st.tiltSign, tilt);
        r.pivotGroup.scale.set(1 + 0.04 * p, Math.max(0.56, 1 - 0.38 * p), 1 + 0.04 * p);

        st.rubble.visible = p > 0.05;
        st.rubble.scale.set(1, 0.18 + 0.92 * p, 1);
        const crackFade = Math.max(0, 1 - Math.max(0, p - 0.25) / 0.55);
        st.cracks.visible = crackFade > 0.02;
        st.cracks.position.set(r.pivotGroup.position.x, r.pivotGroup.position.y + r.height * 0.46 * r.pivotGroup.scale.y, r.pivotGroup.position.z);
        st.cracks.rotation.set(r.pivotGroup.rotation.x, (st.cracks.userData.baseRotY || 0) + r.pivotGroup.rotation.y, r.pivotGroup.rotation.z);
        st.cracks.scale.set(1, r.pivotGroup.scale.y, 1);
        st.crackMat.opacity = Math.min(0.88, (0.45 + p * 0.45) * crackFade);
      } else {
        const drop = (1.6 + (i % 2) * 0.85) * p + afterDrop;
        const tilt = (0.095 + (i % 2) * 0.035) * p * st.tiltSign;
        r.pivotGroup.position.set(r.cx + vibX * 0.7, -drop, r.cz + vibZ * 0.7);
        r.pivotGroup.rotation.set(tilt * 0.5, 0, tilt);
        r.pivotGroup.scale.set(1, 1 - 0.05 * p, 1);

        st.rubble.visible = p > 0.35;
        st.rubble.scale.set(0.72, 0.12 + 0.48 * p, 0.72);
        st.cracks.visible = true;
        st.cracks.position.set(r.pivotGroup.position.x, r.pivotGroup.position.y + r.height * 0.46 * r.pivotGroup.scale.y, r.pivotGroup.position.z);
        st.cracks.rotation.set(r.pivotGroup.rotation.x, (st.cracks.userData.baseRotY || 0) + r.pivotGroup.rotation.y, r.pivotGroup.rotation.z);
        st.cracks.scale.set(1, r.pivotGroup.scale.y, 1);
        st.crackMat.opacity = Math.min(0.86, 0.42 + p * 0.44);
      }

      if (st.dustPulseAt >= 0) {
        updateDustPlume(st, phaseT - st.dustPulseAt, severe ? 1.05 : 0.62);
      }
      syncAttachments(r, false);
    }
  }

  // ---------- 2) 泥石流：龙头涌浪撞击 -> 顺流倾斜滑移 + 迎流滚石断木堆积坝 ----------
  function updateMudslide(dt, elapsed, phaseT, { flowDirX = 0.85, flowDirZ = 0.52, frontProgress = 0, onCollapseBoom, cycleIdx = 0 } = {}) {
    if (cycleIdx !== mudCycleIdx) {
      resetTargetsState();
      mudCycleIdx = cycleIdx;
    }
    bldFxGroup.visible = true;
    shardInst.visible = false;
    scarGroup.visible = false;

    const len = Math.hypot(flowDirX, flowDirZ) || 1;
    const dx = flowDirX / len;
    const dz = flowDirZ / len;
    const yawFlow = Math.atan2(dx, dz);

    for (let i = 0; i < targets.length; i += 1) {
      const st = targets[i];
      const r = st.rec;
      const hitTarget = i < 4;
      const threshold = 0.22 + i * 0.13;
      if (hitTarget && !st.mudHit && frontProgress >= threshold) {
        st.mudHit = true;
        st.mudHitAt = phaseT;
        st.dustPulseAt = phaseT;
        onCollapseBoom?.(i < 2 ? 1.02 : 0.72);
      }
      if (!st.mudHit) continue;

      const p = easeOutCubic((phaseT - st.mudHitAt) / 2.6);
      const severe = i < 2;
      const slide = (severe ? 3.4 : 1.7) * p;
      const sink = (severe ? Math.min(3.4, r.height * 0.28) : 1.5) * p;
      const tiltMag = (severe ? 0.34 : 0.16) * p;
      const shudder = Math.sin(elapsed * 16 + i * 2.3) * 0.015 * (1 - p * 0.6);

      r.pivotGroup.position.set(r.cx + dx * slide, -sink, r.cz + dz * slide);
      r.pivotGroup.rotation.set(dz * tiltMag + shudder, 0.08 * p * st.tiltSign, -dx * tiltMag);
      r.pivotGroup.scale.set(1, 1 - (severe ? 0.14 : 0.05) * p, 1);

      st.dam.visible = true;
      const offDist = Math.max(4.5, (r.span || 14) * 0.34);
      st.dam.position.set(r.cx - dx * offDist, 0, r.cz - dz * offDist);
      st.dam.rotation.y = yawFlow;
      st.dam.scale.set(1.1, 0.25 + (severe ? 1.35 : 0.95) * p, 1.1);

      st.cracks.visible = true;
      st.cracks.position.set(r.pivotGroup.position.x, r.pivotGroup.position.y + r.height * 0.46 * r.pivotGroup.scale.y, r.pivotGroup.position.z);
      st.cracks.rotation.set(r.pivotGroup.rotation.x, (st.cracks.userData.baseRotY || 0) + r.pivotGroup.rotation.y, r.pivotGroup.rotation.z);
      st.cracks.scale.set(1, r.pivotGroup.scale.y, 1);
      st.crackMat.opacity = 0.68 * p;
      if (st.dustPulseAt >= 0) updateDustPlume(st, phaseT - st.dustPulseAt, 0.55);
      syncAttachments(r, false);
    }
  }

  // ---------- 3) 龙卷风：整片掀顶飞旋 + 瓦片玻璃爆散 + 地面创伤带 ----------
  function updateTornado(dt, elapsed, phaseT, { tx = 0, tz = 0, funnelRadius = 26, power = 1, onCollapseBoom, cycleIdx = 0 } = {}) {
    if (cycleIdx !== torCycleIdx) {
      resetTargetsState();
      torCycleIdx = cycleIdx;
    }
    bldFxGroup.visible = true;
    shardInst.visible = true;
    scarGroup.visible = true;

    let rippedCount = 0;
    for (let i = 0; i < targets.length; i += 1) {
      const st = targets[i];
      const r = st.rec;
      const dist = Math.hypot(r.cx - tx, r.cz - tz);
      const forcedNear = i < 3 && phaseT >= (5.4 + i * 2.4);
      if (!st.ripped && phaseT >= 4.2 && (dist < 95 || forcedNear)) {
        st.ripped = true;
        st.ripAt = phaseT;
        st.dustPulseAt = phaseT;
        onCollapseBoom?.(1.08);
      }
      if (!st.ripped) continue;
      rippedCount += 1;

      const rp = clamp01((phaseT - st.ripAt) / 3.4);
      const liftE = easeOutCubic(rp);

      // 屋顶整片掀飞、高速翻滚并向风柱拉扯，尾段缩小消散
      if (rp < 0.96) {
        r.roofPivot.visible = true;
        const pullX = (tx - r.cx) * liftE * 0.42 + Math.cos(elapsed * 4.2 + i) * 5.5 * liftE;
        const pullZ = (tz - r.cz) * liftE * 0.42 + Math.sin(elapsed * 4.2 + i) * 5.5 * liftE;
        r.roofPivot.position.set(pullX, r.height + liftE * 30, pullZ);
        r.roofPivot.rotation.set(rp * 3.8 * st.tiltSign, rp * 6.5, rp * 2.9 * -st.tiltSign);
        const sc = rp > 0.7 ? Math.max(0.05, 1 - (rp - 0.7) / 0.28) : 1.0;
        r.roofPivot.scale.setScalar(sc);
      } else {
        r.roofPivot.visible = false;
      }

      if (r.isLowRise || i === 0) {
        const drop = r.height * 0.44 * liftE;
        r.pivotGroup.position.set(r.cx, -drop, r.cz);
        r.pivotGroup.rotation.set(0.18 * liftE * st.tiltSign, 0, 0.22 * liftE);
        st.rubble.visible = true;
        st.rubble.scale.set(0.95, 0.2 + 0.85 * liftE, 0.95);
      } else {
        const sway = Math.sin(elapsed * 18 + i) * 0.025 * Math.max(0, 1 - dist / 140);
        r.pivotGroup.rotation.set(sway, 0, -sway);
      }

      st.cracks.visible = true;
      st.cracks.position.set(r.pivotGroup.position.x, r.pivotGroup.position.y + r.height * 0.46, r.pivotGroup.position.z);
      st.cracks.rotation.set(r.pivotGroup.rotation.x, (st.cracks.userData.baseRotY || 0) + r.pivotGroup.rotation.y, r.pivotGroup.rotation.z);
      st.crackMat.opacity = Math.min(0.84, 0.32 + liftE * 0.50);
      if (st.dustPulseAt >= 0) updateDustPlume(st, phaseT - st.dustPulseAt, 0.72);
      syncAttachments(r, true);
    }

    // 铺设龙卷风过境地面残骸创伤带
    if (phaseT >= 4.0 && Math.hypot(tx - lastScarX, tz - lastScarZ) >= 15.0) {
      const sm = scarMeshes[scarCursor % MAX_SCARS];
      scarCursor += 1;
      sm.position.set(tx, 0.24, tz);
      sm.scale.set(18 + rand() * 8, 15 + rand() * 7, 1);
      sm.rotation.z = rand() * Math.PI * 2;
      sm.visible = true;
      lastScarX = tx;
      lastScarZ = tz;
    }

    // 彩钢瓦/红瓦/爆窗玻璃碴绕风柱螺旋升空翻滚（大尺度清晰可辨）
    const activeBurst = rippedCount > 0 || phaseT >= 4.8;
    const count = shardInst.count;
    for (let i = 0; i < count; i += 1) {
      const d = shardData[i];
      if (!activeBurst) {
        shardDummy.scale.set(0, 0, 0);
        shardDummy.updateMatrix();
        shardInst.setMatrixAt(i, shardDummy.matrix);
        continue;
      }
      const hFrac = ((elapsed * (0.20 + (i % 5) * 0.04) + d.phase * 0.16) % 1);
      const y = 3.5 + hFrac * 76.0;
      const rad = (funnelRadius * 0.58 + hFrac * funnelRadius * 1.65) * (0.72 + (i % 4) * 0.22);
      const ang = d.phase + elapsed * d.speed * 0.85 + hFrac * 7.5;
      shardDummy.position.set(tx + Math.cos(ang) * rad, y, tz + Math.sin(ang) * rad);
      shardDummy.rotation.set(elapsed * d.spin, ang, elapsed * d.spin * 0.7);
      const fadeSc = Math.sin(hFrac * Math.PI) * Math.max(0.45, power);
      shardDummy.scale.set((2.6 + (i % 3) * 0.9) * fadeSc, 0.16 * fadeSc, (1.6 + (i % 2) * 0.65) * fadeSc);
      shardDummy.updateMatrix();
      shardInst.setMatrixAt(i, shardDummy.matrix);
    }
    shardInst.instanceMatrix.needsUpdate = true;
  }

  function dispose() {
    reset();
    disposeTornadoFx();
    textures.dispose();
    for (const m of Object.values(sharedMats)) m.dispose();
    for (const st of targets) {
      st.crackMat.dispose();
      for (const sp of st.dust.sprites) sp.material.dispose();
    }
    bldFxGroup.traverse((obj) => {
      if (obj.isMesh && obj.geometry) obj.geometry.dispose();
    });
    demoRoot.remove(bldFxGroup);
  }

  return {
    getTargets: () => targets.map((t) => t.rec),
    setQuality,
    reset,
    updateEarthquake,
    updateMudslide,
    updateTornado,
    dispose,
  };
}
