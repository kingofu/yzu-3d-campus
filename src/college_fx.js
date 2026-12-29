// 扬州大学 3D 学院玩法实景特效与探索增益光环：轻量级对象池（零帧卡顿、支持跨校区安全释放）。
import * as THREE from 'three';

const FX_PALETTES = {
  culinary: [0xfbbf24, 0xf97316, 0xfff3b0],
  music: [0x5eead4, 0xfcd34d, 0x93c5fd],
  science: [0x34d399, 0xf472b6, 0x67e8f9],
  water: [0x38bdf8, 0x7dd3fc, 0xe0f2fe],
  medical: [0x4ade80, 0xa7f3d0, 0xfef08a],
  civic: [0xf0c052, 0x2dd4bf, 0xfef3c7],
};

function createSoftGlowSprite() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.38, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCollegeWorldFx(scene) {
  const root = new THREE.Group();
  root.name = 'CollegeWorldFxRoot';
  scene.add(root);

  const glowTex = createSoftGlowSprite();

  // ---------- 1) 学院通关 3D 实景庆祝粒子与光柱池 ----------
  const burstGroup = new THREE.Group();
  burstGroup.visible = false;
  root.add(burstGroup);

  const PARTICLE_COUNT = 110;
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const colors = new Float32Array(PARTICLE_COUNT * 3);
  const velocities = new Float32Array(PARTICLE_COUNT * 3);
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  burstGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const burstMat = new THREE.PointsMaterial({
    size: 1.9,
    map: glowTex,
    transparent: true,
    opacity: 0,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.frustumCulled = false;
  burstGroup.add(burstPoints);

  const ringGeo = new THREE.RingGeometry(0.85, 1.35, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf0c052,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const groundRing = new THREE.Mesh(ringGeo, ringMat);
  groundRing.position.y = 0.25;
  burstGroup.add(groundRing);

  const pillarGeo = new THREE.CylinderGeometry(0.9, 3.2, 34, 24, 1, true);
  pillarGeo.translate(0, 17, 0);
  const pillarMat = new THREE.MeshBasicMaterial({
    color: 0x5eead4,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const skyBeacon = new THREE.Mesh(pillarGeo, pillarMat);
  burstGroup.add(skyBeacon);

  // ---------- 2) 持续探索增益 3D 环身光环 ----------
  const auraGroup = new THREE.Group();
  auraGroup.visible = false;
  root.add(auraGroup);

  const auraRingGeo = new THREE.RingGeometry(1.15, 1.45, 40);
  auraRingGeo.rotateX(-Math.PI / 2);
  const auraRingMat = new THREE.MeshBasicMaterial({
    color: 0x5eead4,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const auraRing = new THREE.Mesh(auraRingGeo, auraRingMat);
  auraRing.position.y = 0.18;
  auraGroup.add(auraRing);

  const MOTE_COUNT = 14;
  const motePos = new Float32Array(MOTE_COUNT * 3);
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.65,
    map: glowTex,
    color: 0x5eead4,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const auraMotes = new THREE.Points(moteGeo, moteMat);
  auraMotes.frustumCulled = false;
  auraGroup.add(auraMotes);

  // ---------- 运行态 ----------
  let burstAge = 0;
  let burstDuration = 0;
  let burstMode = 'civic';
  let auraActive = false;
  let auraFallbackPos = new THREE.Vector3(0, 0, 0);
  const tmpColor = new THREE.Color();

  function triggerCelebration(fxKind = 'civic', worldPos = null, grade = 'A') {
    const pal = FX_PALETTES[fxKind] || FX_PALETTES.civic;
    burstMode = fxKind;
    burstAge = 0;
    const isGrand = grade === 'S' || grade === 'A';
    burstDuration = isGrand ? 4.8 : 3.6;

    const cx = Number(worldPos?.x) || 0;
    const cy = Math.max(0.1, Number(worldPos?.y) || 0.2);
    const cz = Number(worldPos?.z) || 0;
    burstGroup.position.set(cx, cy, cz);
    burstGroup.visible = true;

    ringMat.color.setHex(pal[0]);
    pillarMat.color.setHex(pal[1] || pal[0]);
    groundRing.scale.setScalar(1);
    skyBeacon.scale.set(1, 1, 1);

    const spreadMul = isGrand ? 1.25 : 0.92;
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const a = (i / PARTICLE_COUNT) * Math.PI * 2 + Math.random() * 0.4;
      const r0 = 0.8 + Math.random() * 3.4;
      positions[i * 3] = Math.cos(a) * r0;
      positions[i * 3 + 1] = 0.8 + Math.random() * 3.2;
      positions[i * 3 + 2] = Math.sin(a) * r0;

      const outSpd = (fxKind === 'water' ? 3.8 : 5.4) * (0.4 + Math.random() * 0.9) * spreadMul;
      const upSpd = (fxKind === 'water' ? 12.5 : 9.2) * (0.55 + Math.random() * 0.75) * spreadMul;
      velocities[i * 3] = Math.cos(a) * outSpd;
      velocities[i * 3 + 1] = upSpd;
      velocities[i * 3 + 2] = Math.sin(a) * outSpd;

      tmpColor.setHex(pal[i % pal.length]);
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }
    burstGeo.attributes.position.needsUpdate = true;
    burstGeo.attributes.color.needsUpdate = true;
    burstMat.size = isGrand ? 2.8 : 2.2;
    burstMat.opacity = 0.98;
    ringMat.opacity = 0.88;
    pillarMat.opacity = isGrand ? 0.48 : 0.34;
  }

  function setBuffAura(active, colorHex = 0x5eead4, anchorPos = null) {
    auraActive = Boolean(active);
    auraGroup.visible = auraActive;
    if (!auraActive) return;
    auraRingMat.color.setHex(colorHex);
    moteMat.color.setHex(colorHex);
    if (anchorPos) {
      auraFallbackPos.set(Number(anchorPos.x) || 0, Math.max(0.05, Number(anchorPos.y) || 0.05), Number(anchorPos.z) || 0);
    }
  }

  function update(dt, elapsed, playerPos = null) {
    const step = Math.min(0.06, Math.max(0, dt));

    if (burstGroup.visible) {
      burstAge += step;
      if (burstAge >= burstDuration) {
        burstGroup.visible = false;
      } else {
        const u = burstAge / burstDuration;
        const grav = burstMode === 'water' ? 9.5 : burstMode === 'music' ? 2.2 : 4.2;
        for (let i = 0; i < PARTICLE_COUNT; i += 1) {
          const idx = i * 3;
          velocities[idx + 1] -= grav * step;
          velocities[idx] *= Math.pow(0.72, step);
          velocities[idx + 2] *= Math.pow(0.72, step);
          if (burstMode === 'music') {
            const swirl = 1.6 * step;
            const px = positions[idx];
            const pz = positions[idx + 2];
            positions[idx] = px * Math.cos(swirl) - pz * Math.sin(swirl);
            positions[idx + 2] = px * Math.sin(swirl) + pz * Math.cos(swirl);
          }
          positions[idx] += velocities[idx] * step;
          positions[idx + 1] = Math.max(0.15, positions[idx + 1] + velocities[idx + 1] * step);
          positions[idx + 2] += velocities[idx + 2] * step;
        }
        burstGeo.attributes.position.needsUpdate = true;

        const fade = u < 0.12 ? u / 0.12 : Math.pow(1 - (u - 0.12) / 0.88, 1.35);
        burstMat.opacity = Math.max(0, fade * 0.95);
        const ringScale = 1 + u * 16;
        groundRing.scale.set(ringScale, ringScale, 1);
        ringMat.opacity = Math.max(0, (1 - u) * 0.72);
        pillarMat.opacity = Math.max(0, Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.28);
        skyBeacon.rotation.y += step * 0.8;
      }
    }

    if (auraActive) {
      const tx = playerPos ? playerPos.x : auraFallbackPos.x;
      const ty = playerPos ? Math.max(0.05, (playerPos.y || 1.6) - 1.55) : auraFallbackPos.y;
      const tz = playerPos ? playerPos.z : auraFallbackPos.z;
      auraGroup.position.set(tx, ty, tz);
      auraRing.rotation.z = elapsed * 1.1;
      const pulse = 1 + Math.sin(elapsed * 3.4) * 0.08;
      auraRing.scale.set(pulse, pulse, 1);
      auraRingMat.opacity = 0.32 + Math.sin(elapsed * 3.4) * 0.12;
      for (let i = 0; i < MOTE_COUNT; i += 1) {
        const a = elapsed * 1.6 + (i / MOTE_COUNT) * Math.PI * 2;
        const r = 1.25 + Math.sin(elapsed * 2 + i) * 0.18;
        motePos[i * 3] = Math.cos(a) * r;
        motePos[i * 3 + 1] = 0.35 + ((elapsed * 0.85 + i * 0.23) % 1.9);
        motePos[i * 3 + 2] = Math.sin(a) * r;
      }
      moteGeo.attributes.position.needsUpdate = true;
    }
  }

  function dispose() {
    scene.remove(root);
    burstGeo.dispose();
    burstMat.dispose();
    ringGeo.dispose();
    ringMat.dispose();
    pillarGeo.dispose();
    pillarMat.dispose();
    auraRingGeo.dispose();
    auraRingMat.dispose();
    moteGeo.dispose();
    moteMat.dispose();
    glowTex.dispose();
  }

  return {
    triggerCelebration,
    setBuffAura,
    update,
    dispose,
    getState: () => ({ celebrating: burstGroup.visible, auraActive }),
  };
}
