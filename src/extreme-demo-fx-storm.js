// 风水风暴次生特效模块（懒加载）：泥石流龙头涌浪与漂流断木、湖泊地震涌浪白沫、龙卷风掠湖吸水龙与螺旋卷升校园实景物件（彩钢板/断树/路牌/电瓶车）。
import * as THREE from 'three';

function makeRingFoamTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const h = 64;
  const gr = g.createRadialGradient(h, h, h * 0.55, h, h, h);
  gr.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  gr.addColorStop(0.68, 'rgba(232,244,250,0.68)');
  gr.addColorStop(0.86, 'rgba(255,255,255,0.88)');
  gr.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createMiniScooterSilhouette(colorHex) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1f2328', roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 1.55), bodyMat);
  body.position.y = 0.48;
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.92, 0.24), bodyMat);
  front.position.set(0, 0.72, -0.62);
  front.rotation.x = 0.2;
  const wF = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 8), darkMat);
  wF.rotation.z = Math.PI / 2;
  wF.position.set(0, 0.26, -0.58);
  const wB = wF.clone();
  wB.position.z = 0.56;
  g.add(body, front, wF, wB);
  return { group: g, mats: [bodyMat, darkMat] };
}

export function createStormDisasterFx({ demoRoot, drill, rng }) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  const stormFxGroup = new THREE.Group();
  stormFxGroup.name = '风暴水文次生特效';
  stormFxGroup.visible = false;
  demoRoot.add(stormFxGroup);

  const cx = drill?.cx ?? 0;
  const cz = drill?.cz ?? 0;
  const span = drill?.span ?? 320;
  const [lakeX, lakeZ] = drill?.mainLakeCenter || [cx, cz];
  const foamTex = makeRingFoamTex();

  // ---------- 1) 湖泊地震涌浪白沫环 / 泥石流浑浪环 ----------
  const seicheGroup = new THREE.Group();
  seicheGroup.visible = false;
  const ringGeo = new THREE.PlaneGeometry(1, 1);
  const seicheMat = new THREE.MeshBasicMaterial({
    map: foamTex,
    color: '#eef8ff',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const seicheRings = [];
  for (let i = 0; i < 4; i += 1) {
    const m = new THREE.Mesh(ringGeo, seicheMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(lakeX + (i - 1.5) * 9, 0.46 + i * 0.01, lakeZ + (i % 2 ? 7 : -7));
    seicheGroup.add(m);
    seicheRings.push({ mesh: m, phase: i * 1.55 });
  }
  stormFxGroup.add(seicheGroup);

  // ---------- 2) 泥石流龙头涌浪滚丘 + 漂流断树干 ----------
  const mudExtraGroup = new THREE.Group();
  mudExtraGroup.visible = false;
  const SURGE_MAX = 24;
  const surgeGeo = new THREE.DodecahedronGeometry(1.15, 0);
  const surgeMat = new THREE.MeshStandardMaterial({ color: '#58422c', roughness: 0.70, metalness: 0.06, flatShading: true });
  const surgeInst = new THREE.InstancedMesh(surgeGeo, surgeMat, SURGE_MAX);
  surgeInst.frustumCulled = false;
  surgeInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const surgeOffsets = Array.from({ length: SURGE_MAX }, (_, i) => ({
    lat: ((i / (SURGE_MAX - 1)) - 0.5) * Math.min(180, span * 0.44),
    jitter: (rand() - 0.5) * 9,
    phase: rand() * Math.PI * 2,
    sc: 1.05 + rand() * 0.75,
  }));

  const LOG_MAX = 24;
  const logGeo = new THREE.CylinderGeometry(0.32, 0.44, 6.4, 6);
  const logMat = new THREE.MeshStandardMaterial({ color: '#7c5b38', roughness: 0.86 });
  const logInst = new THREE.InstancedMesh(logGeo, logMat, LOG_MAX);
  logInst.frustumCulled = false;
  logInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const logSeeds = Array.from({ length: LOG_MAX }, () => ({
    lat: (rand() - 0.5) * Math.min(165, span * 0.40),
    progOff: rand(),
    speed: 0.14 + rand() * 0.10,
    phase: rand() * Math.PI * 2,
  }));
  mudExtraGroup.add(surgeInst, logInst);
  stormFxGroup.add(mudExtraGroup);

  // ---------- 3) 龙卷风可辨识螺旋卷升物件（断树干、路牌、彩钢瓦、4 辆电瓶车） ----------
  const liftedGroup = new THREE.Group();
  liftedGroup.visible = false;

  const TREE_LIFT_MAX = 14;
  const liftTreeGeo = new THREE.CylinderGeometry(0.28, 0.42, 7.2, 6);
  const liftTreeMat = new THREE.MeshStandardMaterial({ color: '#4a3822', roughness: 0.9 });
  const liftTreeInst = new THREE.InstancedMesh(liftTreeGeo, liftTreeMat, TREE_LIFT_MAX);
  liftTreeInst.frustumCulled = false;
  liftTreeInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const SIGN_LIFT_MAX = 12;
  const liftSignGeo = new THREE.BoxGeometry(2.1, 2.4, 0.28);
  const liftSignMat = new THREE.MeshStandardMaterial({ color: '#2b68ab', roughness: 0.42, metalness: 0.35 });
  const liftSignInst = new THREE.InstancedMesh(liftSignGeo, liftSignMat, SIGN_LIFT_MAX);
  liftSignInst.frustumCulled = false;
  liftSignInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const liftedScooters = ['#f2c94c', '#3c8ce7', '#e85d5d', '#6cc79a'].map((hex, idx) => {
    const sc = createMiniScooterSilhouette(hex);
    sc.group.scale.setScalar(2.2);
    liftedGroup.add(sc.group);
    return { ...sc, phase: idx * 1.57, hOff: idx * 0.24 };
  });

  liftedGroup.add(liftTreeInst, liftSignInst);
  stormFxGroup.add(liftedGroup);

  // ---------- 4) 龙卷风掠湖吸水龙水雾柱 ----------
  const spoutGroup = new THREE.Group();
  spoutGroup.visible = false;
  const spoutColGeo = new THREE.CylinderGeometry(5.5, 13.5, 44, 18, 1, true);
  const spoutColMat = new THREE.MeshBasicMaterial({
    color: '#d8eef8',
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const spoutCol = new THREE.Mesh(spoutColGeo, spoutColMat);
  spoutCol.position.set(lakeX, 22, lakeZ);
  const spoutRing = new THREE.Mesh(ringGeo, seicheMat);
  spoutRing.rotation.x = -Math.PI / 2;
  spoutRing.position.set(lakeX, 0.50, lakeZ);
  spoutGroup.add(spoutCol, spoutRing);
  stormFxGroup.add(spoutGroup);

  const dummy = new THREE.Object3D();

  function updateEarthquakeLake() {
    // 湖泊涌浪白沫完全由 environment.js 的 uLakeSeiche 水面着色器在真实水体轮廓内渲染，避免悬浮圆盘穿帮
    seicheGroup.visible = false;
  }

  function updateMudslide(elapsed, { frontProgress = 0, flowDirX = 0.85, flowDirZ = 0.52 } = {}) {
    stormFxGroup.visible = true;
    mudExtraGroup.visible = true;
    liftedGroup.visible = false;
    spoutGroup.visible = false;
    seicheGroup.visible = false;

    const len = Math.hypot(flowDirX, flowDirZ) || 1;
    const dx = flowDirX / len;
    const dz = flowDirZ / len;
    const lx = -dz;
    const lz = dx;
    const travel = Math.min(320, span * 0.78);
    const frontDist = (frontProgress - 0.5) * travel;

    // 龙头陡坎涌浪滚丘
    for (let i = 0; i < surgeInst.count; i += 1) {
      const o = surgeOffsets[i];
      const fx = cx + dx * (frontDist + o.jitter) + lx * o.lat;
      const fz = cz + dz * (frontDist + o.jitter) + lz * o.lat;
      const bob = Math.abs(Math.sin(elapsed * 5.2 + o.phase)) * 0.75;
      dummy.position.set(fx, 0.95 + bob, fz);
      dummy.rotation.set(elapsed * 2.4 + o.phase, Math.atan2(dx, dz), o.phase);
      dummy.scale.set(o.sc * 1.35, o.sc * 0.85, o.sc * 1.1);
      dummy.updateMatrix();
      surgeInst.setMatrixAt(i, dummy.matrix);
    }
    surgeInst.instanceMatrix.needsUpdate = true;

    // 顺流翻滚漂流断木
    for (let i = 0; i < logInst.count; i += 1) {
      const s = logSeeds[i];
      const p = ((elapsed * s.speed + s.progOff) % 1) * Math.max(0.15, frontProgress);
      const along = (p - 0.5) * travel;
      dummy.position.set(cx + dx * along + lx * s.lat, 0.72 + Math.sin(elapsed * 4 + s.phase) * 0.16, cz + dz * along + lz * s.lat);
      dummy.rotation.set(Math.PI / 2 + Math.sin(elapsed * 3 + s.phase) * 0.18, Math.atan2(dx, dz) + Math.sin(elapsed * 1.8 + s.phase) * 0.55, elapsed * 1.9);
      dummy.scale.set(1.1, 1.1, 1.1);
      dummy.updateMatrix();
      logInst.setMatrixAt(i, dummy.matrix);
    }
    logInst.instanceMatrix.needsUpdate = true;

    // 湖岸浑浊漫溢统一交由 uLakeMud 水面着色器与湖面微抬呈现，保持水体轮廓贴合
  }

  function updateTornado(elapsed, { tx = 0, tz = 0, funnelRadius = 26, power = 1 } = {}) {
    stormFxGroup.visible = true;
    mudExtraGroup.visible = false;
    seicheGroup.visible = false;
    liftedGroup.visible = true;

    // 断树干螺旋升空
    for (let i = 0; i < liftTreeInst.count; i += 1) {
      const hFrac = (elapsed * (0.16 + (i % 4) * 0.035) + i * 0.19) % 1;
      const y = 4 + hFrac * 68;
      const rad = funnelRadius * (0.65 + hFrac * 1.35);
      const ang = elapsed * (2.6 + (i % 3) * 0.6) + i * 1.25;
      dummy.position.set(tx + Math.cos(ang) * rad, y, tz + Math.sin(ang) * rad);
      dummy.rotation.set(elapsed * 2.8 + i, ang, elapsed * 2.1);
      dummy.scale.setScalar(Math.sin(hFrac * Math.PI) * 1.15 * Math.max(0.4, power));
      dummy.updateMatrix();
      liftTreeInst.setMatrixAt(i, dummy.matrix);
    }
    liftTreeInst.instanceMatrix.needsUpdate = true;

    // 校园路牌/设施剪影螺旋升空
    for (let i = 0; i < liftSignInst.count; i += 1) {
      const hFrac = (elapsed * (0.21 + (i % 3) * 0.04) + i * 0.27) % 1;
      const y = 6 + hFrac * 76;
      const rad = funnelRadius * (0.75 + hFrac * 1.45);
      const ang = elapsed * 3.4 + i * 1.7;
      dummy.position.set(tx + Math.cos(ang) * rad, y, tz + Math.sin(ang) * rad);
      dummy.rotation.set(elapsed * 4.1 + i, ang, elapsed * 3.2);
      dummy.scale.setScalar(Math.sin(hFrac * Math.PI) * 1.25 * Math.max(0.4, power));
      dummy.updateMatrix();
      liftSignInst.setMatrixAt(i, dummy.matrix);
    }
    liftSignInst.instanceMatrix.needsUpdate = true;

    // 4 辆校园电瓶车被卷入风柱外圈螺旋升空翻滚
    for (let i = 0; i < liftedScooters.length; i += 1) {
      const sc = liftedScooters[i];
      const hFrac = (elapsed * 0.14 + sc.hOff) % 1;
      const y = 6 + hFrac * 56;
      const rad = funnelRadius * (0.85 + hFrac * 1.25);
      const ang = elapsed * 2.2 + sc.phase;
      sc.group.position.set(tx + Math.cos(ang) * rad, y, tz + Math.sin(ang) * rad);
      sc.group.rotation.set(elapsed * 2.4 + i, ang + Math.PI / 2, elapsed * 3.1);
      const visScale = Math.sin(hFrac * Math.PI) * 2.25 * Math.max(0.45, power);
      sc.group.scale.setScalar(Math.max(0.01, visScale));
    }

    // 掠湖吸水龙水雾柱：强龙卷期间在校内主湖面拉起旋转白色水雾柱与扩散环浪
    const dLake = Math.hypot(tx - lakeX, tz - lakeZ);
    const spoutStr = Math.max(0.35 * power, (1 - dLake / 260) * power);
    if (spoutStr > 0.12) {
      spoutGroup.visible = true;
      spoutCol.rotation.y = elapsed * 4.8;
      spoutCol.scale.set(0.85 + spoutStr * 0.75, 0.75 + spoutStr * 0.95, 0.85 + spoutStr * 0.75);
      spoutColMat.opacity = Math.min(0.55, 0.48 * spoutStr);
      const rWave = 16 + ((elapsed * 20) % 32);
      spoutRing.scale.set(rWave, rWave, 1);
      seicheMat.color.set('#eaf7ff');
      seicheMat.opacity = Math.min(0.82, 0.72 * spoutStr);
    } else {
      spoutGroup.visible = false;
    }
  }

  function setQuality(tier) {
    surgeInst.count = tier === 'low' ? 12 : tier === 'medium' ? 18 : SURGE_MAX;
    logInst.count = tier === 'low' ? 8 : tier === 'medium' ? 12 : LOG_MAX;
    liftTreeInst.count = tier === 'low' ? 6 : tier === 'medium' ? 9 : TREE_LIFT_MAX;
    liftSignInst.count = tier === 'low' ? 5 : tier === 'medium' ? 8 : SIGN_LIFT_MAX;
  }

  function reset() {
    stormFxGroup.visible = false;
    seicheGroup.visible = false;
    mudExtraGroup.visible = false;
    liftedGroup.visible = false;
    spoutGroup.visible = false;
  }

  function dispose() {
    reset();
    foamTex.dispose();
    ringGeo.dispose();
    seicheMat.dispose();
    surgeGeo.dispose();
    surgeMat.dispose();
    logGeo.dispose();
    logMat.dispose();
    liftTreeGeo.dispose();
    liftTreeMat.dispose();
    liftSignGeo.dispose();
    liftSignMat.dispose();
    spoutColGeo.dispose();
    spoutColMat.dispose();
    for (const sc of liftedScooters) {
      for (const m of sc.mats) m.dispose();
      sc.group.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    }
    demoRoot.remove(stormFxGroup);
  }

  return {
    setQuality,
    reset,
    updateEarthquakeLake,
    updateMudslide,
    updateTornado,
    dispose,
  };
}
