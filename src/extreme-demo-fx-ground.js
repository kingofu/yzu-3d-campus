// 地面次生灾害特效模块（懒加载）：陆地严格避水沙土液化喷砂圈、连续高压爆管水柱与水雾、倒塌建筑旁次生火光黑烟柱、变压器电弧闪爆。
import * as THREE from 'three';

function makeCanvasTex(size, drawFn) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  drawFn(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function ptInPoly(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = ring[i][0];
    const zi = ring[i][1];
    const xj = ring[j][0];
    const zj = ring[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function distToPolyEdge(x, z, ring) {
  let minD = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const ax = ring[j][0];
    const az = ring[j][1];
    const bx = ring[i][0];
    const bz = ring[i][1];
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 1e-12 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < minD) minD = d;
  }
  return minD;
}

export function createGroundDisasterFx({ demoRoot, drill, targets = [], buildingRings = [], rng }) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  const fxGroup = new THREE.Group();
  fxGroup.name = '地面次生灾害特效';
  fxGroup.visible = false;
  demoRoot.add(fxGroup);

  const cx = drill?.cx ?? 0;
  const cz = drill?.cz ?? 0;
  const roads = Array.isArray(drill?.roadPoints) ? drill.roadPoints : [];
  const waterRings = (Array.isArray(drill?.waterRings) ? drill.waterRings : []).filter((r) => Array.isArray(r) && r.length >= 3);
  const bldRings = (Array.isArray(buildingRings) ? buildingRings : []).filter((r) => Array.isArray(r) && r.length >= 3);
  const focusBld = targets[0] || null;
  const anchorX = focusBld ? focusBld.cx : cx;
  const anchorZ = focusBld ? focusBld.cz : cz;

  function isDryLand(x, z, pad = 9.5, bldPad = 3.5) {
    for (const ring of waterRings) {
      if (ptInPoly(x, z, ring) || distToPolyEdge(x, z, ring) < pad) return false;
    }
    if (bldPad > 0) {
      for (const ring of bldRings) {
        if (ptInPoly(x, z, ring) || distToPolyEdge(x, z, ring) < bldPad) return false;
      }
    }
    return true;
  }

  function pickDryRoadSpots(count, minSep = 16) {
    const dryRoads = roads
      .filter((p) => isDryLand(p[0], p[1], 10.5))
      .sort((a, b) => Math.hypot(a[0] - anchorX, a[1] - anchorZ) - Math.hypot(b[0] - anchorX, b[1] - anchorZ));
    const out = [];
    for (const p of dryRoads) {
      if (out.length >= count) break;
      if (out.every((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) >= minSep)) {
        out.push([p[0], p[1]]);
      }
    }
    for (let k = 0; k < 24 && out.length < count; k += 1) {
      const ang = (k / 12) * Math.PI * 2 + 0.4;
      const r = 18 + (k % 4) * 14;
      const tx = anchorX + Math.cos(ang) * r;
      const tz = anchorZ + Math.sin(ang) * r;
      if (isDryLand(tx, tz, 9.0) && out.every((o) => Math.hypot(o[0] - tx, o[1] - tz) >= minSep * 0.7)) {
        out.push([tx, tz]);
      }
    }
    while (out.length < count) out.push([anchorX + out.length * 10, anchorZ - out.length * 8]);
    return out;
  }

  const dryPool = pickDryRoadSpots(7, 15);
  const sandSpots = dryPool.slice(0, 4);
  const pipeSpots = [dryPool[0] || [anchorX + 12, anchorZ + 8], dryPool[2] || [anchorX - 16, anchorZ + 12]]
    .map(([x, z], i) => {
      const nx = x + (i === 0 ? 4.5 : -4.5);
      const nz = z + (i === 0 ? -3.5 : 4.5);
      return isDryLand(nx, nz, 9.0) ? [nx, nz] : [x, z];
    });

  const fireSpots = [];
  for (let i = 0; i < 2; i += 1) {
    const b = targets[i] || targets[0];
    if (b) {
      const off = Math.max(3.5, Math.min(8.5, (b.span || 14) * 0.28));
      const ang = i === 0 ? 0.65 : -2.25;
      fireSpots.push([b.cx + Math.cos(ang) * off, b.cz + Math.sin(ang) * off]);
    } else {
      fireSpots.push(dryPool[3 + i] || [anchorX + (i === 0 ? 18 : -20), anchorZ]);
    }
  }
  const arcSpots = dryPool.slice(0, 3);

  const sandBoilTex = makeCanvasTex(128, (g, s) => {
    const half = s / 2;
    const gr = g.createRadialGradient(half, half, 3, half, half, half);
    gr.addColorStop(0.0, 'rgba(56, 48, 40, 0.90)');
    gr.addColorStop(0.32, 'rgba(112, 100, 84, 0.72)');
    gr.addColorStop(0.68, 'rgba(94, 84, 70, 0.32)');
    gr.addColorStop(1.0, 'rgba(84, 76, 64, 0.0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });

  const puddleTex = makeCanvasTex(128, (g, s) => {
    const half = s / 2;
    const gr = g.createRadialGradient(half, half, 4, half, half, half);
    gr.addColorStop(0.0, 'rgba(72, 104, 124, 0.62)');
    gr.addColorStop(0.55, 'rgba(80, 114, 134, 0.38)');
    gr.addColorStop(0.84, 'rgba(88, 120, 138, 0.14)');
    gr.addColorStop(1.0, 'rgba(88, 120, 138, 0.0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });

  const jetTex = makeCanvasTex(128, (g, s) => {
    g.clearRect(0, 0, s, s);
    for (let i = 0; i < 18; i += 1) {
      const x = 14 + (i / 17) * 100;
      const w = 3 + (i % 3) * 2.5;
      const gr = g.createLinearGradient(0, 0, 0, s);
      gr.addColorStop(0.0, 'rgba(235, 248, 255, 0.0)');
      gr.addColorStop(0.22, 'rgba(230, 246, 255, 0.75)');
      gr.addColorStop(0.75, 'rgba(210, 238, 255, 0.88)');
      gr.addColorStop(1.0, 'rgba(240, 252, 255, 0.96)');
      g.fillStyle = gr;
      g.fillRect(x - w * 0.5, 0, w, s);
    }
  });
  jetTex.wrapS = THREE.RepeatWrapping;
  jetTex.wrapT = THREE.RepeatWrapping;

  const mistTex = makeCanvasTex(128, (g, s) => {
    const half = s / 2;
    const gr = g.createRadialGradient(half, half, 2, half, half, half);
    gr.addColorStop(0.0, 'rgba(240, 250, 255, 0.85)');
    gr.addColorStop(0.55, 'rgba(214, 238, 252, 0.42)');
    gr.addColorStop(1.0, 'rgba(200, 230, 248, 0.0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });

  const smokeTex = makeCanvasTex(128, (g, s) => {
    const half = s / 2;
    const gr = g.createRadialGradient(half, half, 4, half, half, half);
    gr.addColorStop(0.0, 'rgba(20, 18, 17, 0.94)');
    gr.addColorStop(0.52, 'rgba(38, 35, 33, 0.62)');
    gr.addColorStop(1.0, 'rgba(52, 48, 46, 0.0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });

  const flameTex = makeCanvasTex(128, (g, s) => {
    const half = s / 2;
    const gr = g.createRadialGradient(half, half * 1.08, 2, half, half, half);
    gr.addColorStop(0.0, 'rgba(255, 250, 205, 1.0)');
    gr.addColorStop(0.32, 'rgba(255, 138, 28, 0.94)');
    gr.addColorStop(0.72, 'rgba(214, 48, 16, 0.46)');
    gr.addColorStop(1.0, 'rgba(150, 18, 0, 0.0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });

  const arcTex = makeCanvasTex(128, (g, s) => {
    const half = s / 2;
    const gr = g.createRadialGradient(half, half, 1, half, half, half);
    gr.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    gr.addColorStop(0.24, 'rgba(175, 255, 232, 0.94)');
    gr.addColorStop(0.58, 'rgba(72, 220, 255, 0.38)');
    gr.addColorStop(1.0, 'rgba(40, 160, 255, 0.0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    g.lineWidth = 3.5;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.moveTo(half, half);
      g.lineTo(half + Math.cos(a) * half * 0.92, half + Math.sin(a) * half * 0.92);
      g.stroke();
    }
  });

  const sandGroup = new THREE.Group();
  sandGroup.visible = false;
  const sandGeo = new THREE.PlaneGeometry(1, 1);
  const sandMat = new THREE.MeshBasicMaterial({
    map: sandBoilTex,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const spoutGeo = new THREE.ConeGeometry(0.45, 1.2, 8);
  const spoutMat = new THREE.MeshStandardMaterial({ color: '#7a6f5e', roughness: 0.72, transparent: true, opacity: 0.82 });
  const sandItems = sandSpots.map(([x, z], idx) => {
    const ring = new THREE.Mesh(sandGeo, sandMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.27, z);
    const spout = new THREE.Mesh(spoutGeo, spoutMat);
    spout.position.set(x, 0.55, z);
    sandGroup.add(ring, spout);
    return { ring, spout, x, z, phase: idx * 1.4 };
  });
  fxGroup.add(sandGroup);

  const pipeGroup = new THREE.Group();
  pipeGroup.visible = false;
  const jetColGeo = new THREE.CylinderGeometry(1.05, 0.26, 9.6, 12, 1, true);
  jetColGeo.translate(0, 4.8, 0);
  const jetColMat = new THREE.MeshBasicMaterial({
    map: jetTex,
    color: '#e8f6ff',
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const puddleGeo = new THREE.PlaneGeometry(1, 1);
  const puddleMat = new THREE.MeshBasicMaterial({
    map: puddleTex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  const pipeUnits = pipeSpots.map(([x, z], idx) => {
    const col = new THREE.Mesh(jetColGeo, jetColMat);
    col.position.set(x, 0.22, z);
    const puddle = new THREE.Mesh(puddleGeo, puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(x, 0.25, z);
    const crownMist = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mistTex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }));
    crownMist.position.set(x, 9.4, z);
    const baseSplash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mistTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }));
    baseSplash.position.set(x, 1.3, z);
    pipeGroup.add(col, puddle, crownMist, baseSplash);
    return { col, puddle, crownMist, baseSplash, x, z, phase: idx * 2.1 };
  });

  const MAX_PIPE_DROPS = 64;
  const dropGeo = new THREE.BoxGeometry(0.14, 0.55, 0.14);
  const dropMat = new THREE.MeshBasicMaterial({ color: '#e2f4ff', transparent: true, opacity: 0.72, depthWrite: false });
  const pipeInst = new THREE.InstancedMesh(dropGeo, dropMat, MAX_PIPE_DROPS);
  pipeInst.frustumCulled = false;
  pipeInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const pipeDrops = Array.from({ length: MAX_PIPE_DROPS }, (_, i) => ({
    srcIdx: i % pipeSpots.length,
    phase: rand(),
    ang: rand() * Math.PI * 2,
    spread: 1.4 + rand() * 3.8,
    peakH: 7.5 + rand() * 3.5,
    speed: 1.05 + rand() * 0.5,
  }));
  pipeGroup.add(pipeInst);
  fxGroup.add(pipeGroup);

  const fireGroup = new THREE.Group();
  fireGroup.visible = false;
  const fireColumns = fireSpots.map(([x, z], idx) => {
    const flames = [];
    for (let f = 0; f < 2; f += 1) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: flameTex,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      sp.position.set(x + (f - 0.5) * 1.4, 2.8 + f * 1.0, z);
      fireGroup.add(sp);
      flames.push(sp);
    }
    const smokes = [];
    for (let s = 0; s < 7; s += 1) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: smokeTex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      }));
      fireGroup.add(sp);
      smokes.push({ sp, offset: s / 7 + idx * 0.19, driftX: 0.65 + rand() * 0.45, driftZ: -0.35 + rand() * 0.6 });
    }
    return { x, z, flames, smokes };
  });
  fxGroup.add(fireGroup);

  const arcGroup = new THREE.Group();
  arcGroup.visible = false;
  const arcSprites = [];
  for (let i = 0; i < 3; i += 1) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: arcTex,
      color: '#88dcff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    sp.visible = false;
    arcGroup.add(sp);
    arcSprites.push(sp);
  }
  // 电弧泛光改用加色发光精灵：不再使用实时 PointLight，避免首次电弧时动态增加灯光数量触发全场景着色器重编译
  const arcGlowMat = new THREE.SpriteMaterial({
    map: arcTex,
    color: '#88dcff',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const arcGlow = new THREE.Sprite(arcGlowMat);
  arcGlow.visible = false;
  arcGroup.add(arcGlow);

  const SPARK_MAX = 20;
  const sparkGeo = new THREE.BoxGeometry(0.22, 0.22, 1.1);
  const sparkMat = new THREE.MeshBasicMaterial({ color: '#d8f6ff', transparent: true, opacity: 0.95 });
  const sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_MAX);
  sparkInst.frustumCulled = false;
  sparkInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const sparks = Array.from({ length: SPARK_MAX }, () => ({ vx: 0, vy: 0, vz: 0 }));
  arcGroup.add(sparkInst);
  fxGroup.add(arcGroup);

  const dummy = new THREE.Object3D();
  let arcAge = 99;
  let arcDur = 0.72;
  let arcOrigin = [cx, 5.5, cz];
  let pipeTriggered = false;
  let arcStage = 0;
  let eqCycle = -1;

  function triggerArc(x, y, z, colorHex = '#88dcff', duration = 0.78) {
    arcAge = 0;
    arcDur = Math.max(0.4, duration);
    arcOrigin = [x, Math.max(4.0, y || 6.0), z];
    fxGroup.visible = true;
    arcGroup.visible = true;
    arcGlowMat.color.set(colorHex);
    arcGlow.position.set(arcOrigin[0], arcOrigin[1] + 1.2, arcOrigin[2]);
    arcGlow.scale.set(34, 34, 1);
    arcGlowMat.opacity = 0.58;
    arcGlow.visible = true;
    sparkMat.color.set(colorHex);
    for (let i = 0; i < arcSprites.length; i += 1) {
      const sp = arcSprites[i];
      sp.material.color.set(colorHex);
      sp.position.set(
        arcOrigin[0] + (i - 1) * 1.8,
        arcOrigin[1] + (i === 1 ? 1.0 : -0.4),
        arcOrigin[2] + (i % 2 ? 1.0 : -1.0)
      );
      sp.visible = true;
    }
    for (let i = 0; i < SPARK_MAX; i += 1) {
      const ang = rand() * Math.PI * 2;
      const spd = 7 + rand() * 15;
      sparks[i].vx = Math.cos(ang) * spd;
      sparks[i].vy = 4 + rand() * 10;
      sparks[i].vz = Math.sin(ang) * spd;
    }
  }

  function updateArcOnly(dt) {
    if (arcAge > arcDur + 0.08) {
      arcGroup.visible = false;
      arcGlow.visible = false;
      arcGlowMat.opacity = 0;
      return;
    }
    arcAge += Math.max(0.001, dt);
    const k = Math.max(0, 1 - arcAge / arcDur);
    const flicker = 0.62 + 0.38 * Math.abs(Math.sin(arcAge * 68));
    const glowSize = 34 + 30 * k;
    arcGlow.scale.set(glowSize, glowSize, 1);
    arcGlowMat.opacity = Math.min(0.75, 0.58 * k * k * flicker + 0.05 * k);
    for (let i = 0; i < arcSprites.length; i += 1) {
      const sp = arcSprites[i];
      const sc = (10.5 + i * 4.2) * (0.5 + 0.85 * k);
      sp.scale.set(sc, sc, 1);
      sp.material.opacity = Math.min(1, k * 1.25 * flicker);
    }
    for (let i = 0; i < SPARK_MAX; i += 1) {
      const s = sparks[i];
      const t = arcAge;
      dummy.position.set(
        arcOrigin[0] + s.vx * t,
        Math.max(0.25, arcOrigin[1] + s.vy * t - 11.0 * t * t),
        arcOrigin[2] + s.vz * t
      );
      dummy.rotation.set(t * 9, Math.atan2(s.vx, s.vz), 0);
      dummy.scale.setScalar(Math.max(0.01, k * 1.2));
      dummy.updateMatrix();
      sparkInst.setMatrixAt(i, dummy.matrix);
    }
    sparkInst.instanceMatrix.needsUpdate = true;
  }

  function updateEarthquake(dt, elapsed, phaseT, { onArcFlash, onPipeBurst, cycleIdx = 0 } = {}) {
    if (cycleIdx !== eqCycle) {
      eqCycle = cycleIdx;
      pipeTriggered = false;
      arcStage = 0;
    }
    fxGroup.visible = true;

    const arcTimes = [4.2, 10.6, 15.8];
    if (arcStage < arcTimes.length && phaseT >= arcTimes[arcStage]) {
      const [ax, az] = arcSpots[arcStage % arcSpots.length];
      triggerArc(ax, 6.0, az, '#90e2ff', 0.72);
      onArcFlash?.(arcStage === 0 ? 1.15 : 0.85);
      arcStage += 1;
    }
    updateArcOnly(dt);

    if (phaseT >= 8.2) {
      if (!pipeTriggered) {
        pipeTriggered = true;
        onPipeBurst?.(1.0);
      }
      const grow = Math.min(1, (phaseT - 8.2) / 4.2);
      sandGroup.visible = true;
      for (const it of sandItems) {
        const rad = 3.0 + grow * 6.8 + Math.sin(elapsed * 3.4 + it.phase) * 0.35;
        it.ring.scale.set(rad, rad, 1);
        const h = (0.55 + 0.45 * Math.abs(Math.sin(elapsed * 8.5 + it.phase))) * grow;
        it.spout.scale.set(0.75 + grow * 0.35, Math.max(0.1, h), 0.75 + grow * 0.35);
        it.spout.position.y = 0.25 + h * 0.5;
      }

      pipeGroup.visible = true;
      jetTex.offset.y = -(elapsed * 2.6) % 1;
      for (const u of pipeUnits) {
        const pulse = 0.90 + 0.14 * Math.sin(elapsed * 12 + u.phase);
        const hScale = Math.max(0.18, grow * pulse);
        u.col.scale.set(0.85 + 0.2 * pulse, hScale, 0.85 + 0.2 * pulse);
        u.col.rotation.y = elapsed * 2.2 + u.phase;
        const pr = 5.5 + grow * 11.0;
        u.puddle.scale.set(pr, pr, 1);
        u.crownMist.position.y = 0.4 + 9.2 * hScale;
        const ms = (3.8 + 2.8 * grow) * pulse;
        u.crownMist.scale.set(ms, ms * 0.85, 1);
        u.baseSplash.scale.set(3.2 * grow, 2.2 * grow, 1);
      }
      const cnt = pipeInst.count;
      for (let i = 0; i < cnt; i += 1) {
        const d = pipeDrops[i];
        const [sx, sz] = pipeSpots[d.srcIdx];
        const u = (elapsed * d.speed + d.phase) % 1;
        const h = 4 * d.peakH * u * (1 - u) * Math.max(0.35, grow);
        const r = d.spread * u * (0.45 + 0.8 * grow);
        dummy.position.set(sx + Math.cos(d.ang) * r, 0.35 + h, sz + Math.sin(d.ang) * r);
        dummy.rotation.set((u - 0.5) * 1.4, d.ang, 0);
        dummy.scale.set(1.0, 1.0 + u * 0.8, 1.0);
        dummy.updateMatrix();
        pipeInst.setMatrixAt(i, dummy.matrix);
      }
      pipeInst.instanceMatrix.needsUpdate = true;
    } else {
      sandGroup.visible = false;
      pipeGroup.visible = false;
    }

    if (phaseT >= 10.2) {
      const fGrow = Math.min(1, (phaseT - 10.2) / 2.6);
      fireGroup.visible = true;
      for (let c = 0; c < fireColumns.length; c += 1) {
        const col = fireColumns[c];
        for (let f = 0; f < col.flames.length; f += 1) {
          const sp = col.flames[f];
          const flick = 0.84 + 0.26 * Math.sin(elapsed * 16 + c * 3 + f * 2);
          const sc = (5.4 + f * 2.2) * fGrow * flick;
          sp.scale.set(sc * 0.85, sc * 1.35, 1);
          sp.position.y = 2.6 + sc * 0.26;
        }
        for (let s = 0; s < col.smokes.length; s += 1) {
          const item = col.smokes[s];
          const u = (elapsed * 0.14 + item.offset) % 1;
          const sc = (5.6 + u * 18.5) * fGrow;
          item.sp.position.set(
            col.x + u * 9.0 * item.driftX + Math.sin(elapsed * 1.4 + s) * 1.2,
            4.0 + u * 44.0,
            col.z + u * 7.0 * item.driftZ
          );
          item.sp.scale.set(sc, sc * 0.94, 1);
          item.sp.material.opacity = Math.sin(u * Math.PI) * 0.86 * fGrow;
        }
      }
    } else {
      fireGroup.visible = false;
    }
  }

  function setQuality(tier) {
    pipeInst.count = tier === 'low' ? 28 : tier === 'medium' ? 48 : MAX_PIPE_DROPS;
  }

  function reset() {
    fxGroup.visible = false;
    sandGroup.visible = false;
    pipeGroup.visible = false;
    fireGroup.visible = false;
    arcGroup.visible = false;
    arcGlow.visible = false;
    arcGlowMat.opacity = 0;
    arcAge = 99;
    pipeTriggered = false;
    arcStage = 0;
    eqCycle = -1;
  }

  function dispose() {
    reset();
    sandBoilTex.dispose();
    puddleTex.dispose();
    jetTex.dispose();
    mistTex.dispose();
    smokeTex.dispose();
    flameTex.dispose();
    arcTex.dispose();
    arcGlowMat.dispose();
    sandGeo.dispose();
    sandMat.dispose();
    spoutGeo.dispose();
    spoutMat.dispose();
    jetColGeo.dispose();
    jetColMat.dispose();
    puddleGeo.dispose();
    puddleMat.dispose();
    dropGeo.dispose();
    dropMat.dispose();
    sparkGeo.dispose();
    sparkMat.dispose();
    for (const u of pipeUnits) {
      u.crownMist.material.dispose();
      u.baseSplash.material.dispose();
    }
    for (const col of fireColumns) {
      for (const sp of col.flames) sp.material.dispose();
      for (const item of col.smokes) item.sp.material.dispose();
    }
    for (const sp of arcSprites) sp.material.dispose();
    demoRoot.remove(fxGroup);
  }

  return {
    getArcSpots: () => arcSpots,
    setQuality,
    reset,
    triggerArc,
    updateEarthquake,
    updateArcOnly,
    dispose,
  };
}
