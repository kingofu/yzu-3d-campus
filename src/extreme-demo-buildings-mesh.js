// 灾害建筑崩塌程序化网格与贴图工厂（真实米制比例，杜绝非均匀拉伸穿帮）
import * as THREE from 'three';

const R = (rng, a = 0, b = 1) => a + (typeof rng === 'function' ? rng() : Math.random()) * (b - a);
const mat = (mats, key, color, extra = {}) =>
  (mats && mats[key]) || new THREE.MeshStandardMaterial({ color, roughness: 0.94, metalness: 0.04, ...extra });

const canvasTex = (draw, size = 128) => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

export function createBuildingFxTextures() {
  // 深褐暗黑结构剪力裂纹与破损暗窗（去除刺眼白描边，杜绝贴片发白穿帮）
  const crackTex = canvasTex((g, s) => {
    g.clearRect(0, 0, s, s);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(72, 66, 58, 0.56)';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(14, 16); g.lineTo(54, 54); g.lineTo(94, 62); g.lineTo(116, 114);
    g.moveTo(54, 54); g.lineTo(42, 92); g.lineTo(20, 112);
    g.moveTo(94, 62); g.lineTo(112, 34);
    g.stroke();
    g.strokeStyle = 'rgba(20, 16, 13, 0.94)';
    g.lineWidth = 4.2;
    g.beginPath();
    g.moveTo(14, 16); g.lineTo(54, 54); g.lineTo(94, 62); g.lineTo(116, 114);
    g.moveTo(54, 54); g.lineTo(42, 92); g.lineTo(20, 112);
    g.moveTo(94, 62); g.lineTo(112, 34);
    g.stroke();
    g.fillStyle = 'rgba(14, 14, 16, 0.92)';
    [[22, 24, 14, 18], [72, 20, 16, 14], [86, 82, 16, 16], [30, 84, 14, 14]].forEach(([x, y, w, h]) => {
      g.fillRect(x, y, w, h);
    });
  }, 128);

  const dustTex = canvasTex((g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
    gr.addColorStop(0.0, 'rgba(196, 188, 174, 0.84)');
    gr.addColorStop(0.52, 'rgba(176, 168, 154, 0.40)');
    gr.addColorStop(1.0, 'rgba(165, 157, 144, 0.0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  }, 128);

  const scarTex = canvasTex((g, s) => {
    g.clearRect(0, 0, s, s);
    const gr = g.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
    gr.addColorStop(0.0, 'rgba(54, 46, 38, 0.56)');
    gr.addColorStop(0.65, 'rgba(62, 54, 44, 0.28)');
    gr.addColorStop(1.0, 'rgba(62, 54, 44, 0.0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 42; i += 1) {
      g.fillStyle = `rgba(42, 36, 30, ${0.35 + (i % 4) * 0.12})`;
      g.beginPath();
      g.arc(18 + ((i * 29) % 92), 18 + ((i * 47) % 92), 1.2 + (i % 3) * 1.1, 0, Math.PI * 2);
      g.fill();
    }
  }, 128);

  const texs = [crackTex, dustTex, scarTex];
  return { crackTex, dustTex, scarTex, dispose: () => texs.forEach((t) => t.dispose()) };
}

// 真实米制碎混凝土废墟堆（禁止整组非均匀拉伸，杜绝斜切巨面与尖刺穿帮）
export function createRubbleMound(span, rng, mats) {
  const g = new THREE.Group();
  const rad = Math.max(4.8, Math.min(11.5, (span || 14) * 0.30));
  const moundMat = mat(mats, 'rubble', 0x625a50, { flatShading: true });
  const slabMat = mat(mats, 'slab', 0x7d756b, { flatShading: true });
  const barMat = mat(mats, 'rebar', 0x2f353b, { metalness: 0.55, roughness: 0.62 });

  for (let i = 0; i < 3; i += 1) {
    const r = rad * (i === 0 ? 0.85 : R(rng, 0.48, 0.68));
    const h = R(rng, 1.8, 3.2);
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k += 1) {
      const jitter = 0.82 + ((k * 37 + i * 13) % 19) * 0.018;
      pos.setXYZ(k, pos.getX(k) * r * jitter, Math.max(0, pos.getY(k)) * h * jitter, pos.getZ(k) * r * jitter);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, moundMat);
    const ox = i === 0 ? 0 : R(rng, -rad * 0.45, rad * 0.45);
    const oz = i === 0 ? 0 : R(rng, -rad * 0.45, rad * 0.45);
    m.position.set(ox, 0.05, oz);
    m.rotation.y = R(rng, 0, Math.PI * 2);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }

  for (let i = 0; i < 14; i += 1) {
    const a = R(rng, 0, Math.PI * 2);
    const d = R(rng, 0.2, rad * 0.92);
    const sx = R(rng, 1.1, 2.5);
    const sy = R(rng, 0.24, 0.55);
    const sz = R(rng, 0.9, 2.0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), i % 3 === 0 ? moundMat : slabMat);
    m.position.set(Math.cos(a) * d, R(rng, 0.3, 2.1), Math.sin(a) * d);
    m.rotation.set(R(rng, -0.75, 0.75), R(rng, 0, Math.PI), R(rng, -0.75, 0.75));
    m.castShadow = true;
    g.add(m);
  }

  for (let i = 0; i < 5; i += 1) {
    const a = R(rng, 0, Math.PI * 2);
    const d = R(rng, 0.4, rad * 0.65);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, R(rng, 1.6, 2.6), 5), barMat);
    m.position.set(Math.cos(a) * d, R(rng, 1.4, 2.6), Math.sin(a) * d);
    m.rotation.set(R(rng, -0.6, 0.6), R(rng, 0, Math.PI), R(rng, -0.6, 0.6));
    g.add(m);
  }
  return g;
}

export function createFacadeCrackWrap(rec, crackMat) {
  const g = new THREE.Group();
  const obb = rec.obb || {};
  const w = Math.max(4, (obb.length ?? rec.span ?? 14) * 0.92);
  const d = Math.max(4, (obb.width ?? 10) * 0.92);
  const h = Math.max(2.5, rec.height * 0.76);
  const ex = 0.16;
  const add = (pw, x, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, h), crackMat);
    m.position.set(x, 0, z);
    m.rotation.y = ry;
    g.add(m);
  };
  add(w, 0, d * 0.5 + ex, 0);
  add(w, 0, -d * 0.5 - ex, Math.PI);
  add(d, w * 0.5 + ex, 0, Math.PI / 2);
  add(d, -w * 0.5 - ex, 0, -Math.PI / 2);
  g.position.set(rec.cx, rec.height * 0.48, rec.cz);
  g.rotation.y = -(obb.angle ?? 0);
  g.userData.baseRotY = -(obb.angle ?? 0);
  g.visible = false;
  return g;
}

export function createCollapseDustSprites(rec, dustTex, rng) {
  const group = new THREE.Group();
  const sprites = [];
  for (let i = 0; i < 4; i += 1) {
    const material = new THREE.SpriteMaterial({
      map: dustTex,
      color: 0xd0c6b4,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(material);
    const ox = R(rng, -1, 1) * Math.min(10, (rec.span || 12) * 0.32);
    const oz = R(rng, -1, 1) * Math.min(10, (rec.span || 12) * 0.32);
    const baseScale = R(rng, 5.0, 9.0);
    const targetY = Math.max(6, rec.height * R(rng, 0.45, 0.85));
    const phase = R(rng, 0, Math.PI * 2);
    sp.position.set(rec.cx + ox, 1.0, rec.cz + oz);
    sp.scale.setScalar(baseScale);
    sp.userData = { ox, oz, baseScale, targetY, phase };
    group.add(sp);
    sprites.push(sp);
  }
  return { group, sprites };
}

export function createMudDebrisDam(rec, rng, mats) {
  const g = new THREE.Group();
  const rockMat = mat(mats, 'mudRock', 0x453526, { roughness: 0.76, flatShading: true });
  const woodMat = mat(mats, 'wood', 0x5c432a, { roughness: 0.90 });
  const mudMat = mat(mats, 'mud', 0x3b2a1c, { roughness: 0.68 });
  const spread = Math.max(5.5, Math.min(12, (rec.span || 14) * 0.38));

  for (let i = 0; i < 9; i += 1) {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(R(rng, 1.0, 2.2), 0), rockMat);
    m.position.set(R(rng, -spread, spread), R(rng, 0.55, 1.65), R(rng, -3.2, 3.2));
    m.scale.set(R(rng, 0.9, 1.45), R(rng, 0.65, 1.05), R(rng, 0.85, 1.35));
    m.rotation.set(R(rng, 0, 3), R(rng, 0, 3), R(rng, 0, 3));
    m.castShadow = true;
    g.add(m);
  }
  for (let i = 0; i < 6; i += 1) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, R(rng, 3.8, 6.4), 6), woodMat);
    m.position.set(R(rng, -spread * 0.85, spread * 0.85), R(rng, 1.0, 2.1), R(rng, -2.5, 2.5));
    m.rotation.set(R(rng, -0.8, 0.8), R(rng, 0, 3), R(rng, -1.25, 1.25));
    m.castShadow = true;
    g.add(m);
  }
  const mud = new THREE.Mesh(new THREE.BoxGeometry(spread * 1.9, 2.2, 5.4), mudMat);
  mud.position.set(0, 0.75, 0);
  mud.rotation.set(0.20, 0, 0);
  g.add(mud);
  g.position.set(rec.cx, 0, rec.cz);
  return g;
}

export function createTornadoShardsAndScars(scarTex, rng, maxShards = 84, maxScars = 16) {
  const shardGeo = new THREE.BoxGeometry(1, 1, 1);
  const shardMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.64, metalness: 0.28 });
  const shardInst = new THREE.InstancedMesh(shardGeo, shardMat, maxShards);
  shardInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shardInst.frustumCulled = false;
  const palette = [0x3d7fb5, 0xb64a3c, 0x8d99a3, 0x9ec9de];
  const dummy = new THREE.Object3D();
  const shardData = [];
  for (let i = 0; i < maxShards; i += 1) {
    const a = R(rng, 0, Math.PI * 2);
    const rad = R(rng, 4, 16);
    const y = R(rng, 1, 14);
    dummy.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
    dummy.scale.set(0.01, 0.01, 0.01);
    dummy.updateMatrix();
    shardInst.setMatrixAt(i, dummy.matrix);
    shardInst.setColorAt(i, new THREE.Color(palette[i % palette.length]));
    shardData.push({ radius: rad, phase: R(rng, 0, Math.PI * 2), speed: R(rng, 2.4, 5.8), spin: R(rng, -4.5, 4.5) });
  }
  shardInst.instanceMatrix.needsUpdate = true;
  if (shardInst.instanceColor) shardInst.instanceColor.needsUpdate = true;

  const scarGeo = new THREE.PlaneGeometry(1, 1);
  const scarMat = new THREE.MeshBasicMaterial({
    map: scarTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const scarGroup = new THREE.Group();
  const scarMeshes = [];
  for (let i = 0; i < maxScars; i += 1) {
    const m = new THREE.Mesh(scarGeo, scarMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, 0.24, 0);
    m.visible = false;
    scarGroup.add(m);
    scarMeshes.push(m);
  }
  const sharedMats = { shardMat, scarMat };
  const dispose = () => {
    shardGeo.dispose();
    scarGeo.dispose();
    shardMat.dispose();
    scarMat.dispose();
    if (typeof shardInst.dispose === 'function') shardInst.dispose();
  };
  return { shardInst, shardData, scarGroup, scarMeshes, sharedMats, dispose };
}
