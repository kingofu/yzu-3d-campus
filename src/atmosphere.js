// 校园动态生命力、地标实景微光与瘦西湖远景天际线模块：
// 1. 湖塘锦鲤群（InstancedMesh 沿椭圆/8字路径优雅游动，冬季自动放缓）
// 2. 广场白鸽群（闲庭啄食；步行或骑车靠近 9.5m 惊起盘旋升空再滑翔落回）
// 3. 飘扬校旗与科研楼楼顶旋转三杯风速仪（严格贴合建筑顶面与广场空地）
// 4. 暮色/夜色地标实景暖金洗墙光晕（零额外光源开销，纯 Additive 柔和贴片）
// 5. 瘦西湖校区东侧远景剪影（五亭桥 + 白塔，雾效自然融合呈现“推窗见瘦西湖”）
import * as THREE from 'three';
import { ringBounds, ringCenter } from './data.js';
import { computeOrientedBox, findWallEdgeFacing } from './hero-helpers.js';
import { getSoftGlowTexture } from './textures.js';
import { createRiggedPigeonModel } from './animal-models.js';

function polygonArea(ring) {
  let a = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    a += x1 * z2 - x2 * z1;
  }
  return Math.abs(a) * 0.5;
}

function pointInPolygon(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-9) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function createCampusFlagTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  // 扬大暖红旗面与淡金边徽记
  const grad = ctx.createLinearGradient(0, 0, 256, 160);
  grad.addColorStop(0, '#a82628');
  grad.addColorStop(1, '#c73532');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 160);

  ctx.strokeStyle = 'rgba(244, 212, 128, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 236, 140);

  ctx.save();
  ctx.translate(78, 80);
  ctx.strokeStyle = '#f6d67a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f6d67a';
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(18, -3);
  ctx.lineTo(18, 12);
  ctx.lineTo(-18, 12);
  ctx.lineTo(-18, -3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b42b2b';
  ctx.fillRect(-5, -1, 10, 13);
  ctx.restore();

  ctx.fillStyle = '#f9e3a0';
  ctx.font = '700 28px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('扬州大学', 120, 74);
  ctx.font = '500 11px "Arial", sans-serif';
  ctx.fillStyle = 'rgba(249, 227, 160, 0.85)';
  ctx.fillText('YANGZHOU UNIV.', 122, 102);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createUplightConeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 192);
  const grad = ctx.createLinearGradient(0, 192, 0, 12);
  grad.addColorStop(0.0, 'rgba(255, 206, 122, 0.92)');
  grad.addColorStop(0.28, 'rgba(255, 194, 104, 0.45)');
  grad.addColorStop(0.68, 'rgba(255, 184, 96, 0.14)');
  grad.addColorStop(1.0, 'rgba(255, 184, 96, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 192);

  // 横向柔化羽化，形成扇形洗墙光束
  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createRadialGradient(64, 168, 8, 64, 128, 72);
  hGrad.addColorStop(0.0, 'rgba(255,255,255,1)');
  hGrad.addColorStop(0.65, 'rgba(255,255,255,0.65)');
  hGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, 128, 192);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildKoiGeometry() {
  // 估算：单条锦鲤体长约 0.95m（水景俯瞰清晰可见，含流线体躯与分叉尾鳍）
  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const nose = [0, 0.01, 0.48];
  const midT = [0, 0.11, 0.10];
  const midB = [0, -0.05, 0.10];
  const midL = [-0.15, 0.02, 0.08];
  const midR = [0.15, 0.02, 0.08];
  const tailBase = [0, 0.02, -0.26];
  const tailTop = [0, 0.12, -0.50];
  const tailBot = [0, -0.06, -0.49];
  const finL = [-0.28, -0.01, -0.02];
  const finR = [0.28, -0.01, -0.02];
  const finBase = [0, -0.01, 0.22];

  // 前躯
  pushTri(nose, midT, midL);
  pushTri(nose, midR, midT);
  pushTri(nose, midL, midB);
  pushTri(nose, midB, midR);
  // 后躯
  pushTri(tailBase, midL, midT);
  pushTri(tailBase, midT, midR);
  pushTri(tailBase, midB, midL);
  pushTri(tailBase, midR, midB);
  // 尾鳍
  pushTri(tailBase, tailTop, tailBot);
  // 胸鳍
  pushTri(finBase, midL, finL);
  pushTri(finBase, finR, midR);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createCampusAtmosphere(parentGroup, data, bounds, envUniforms) {
  const root = new THREE.Group();
  root.name = '动态氛围与远景';
  parentGroup.add(root);

  const campusId = data.元信息?.校区id || '';
  const bBoxes = (data.建筑 || []).map((b) => ringBounds(b.轮廓));
  let seasonKey = 'summer';
  let weatherKey = 'clear';
  let lightingKey = 'afternoon';
  let qualityTier = 'high';

  let seed = 40921;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // --- 1. 湖塘锦鲤群（单 InstancedMesh 合批，零额外光源开销） ---
  const eligiblePonds = (data.水系 || [])
    .filter((w) => w.类型 !== 'outer_river' && w.轮廓?.length >= 4)
    .map((w) => ({ w, area: polygonArea(w.轮廓), bnd: ringBounds(w.轮廓), c: ringCenter(w.轮廓) }))
    .filter((p) => p.area > 120)
    .sort((a, b) => b.area - a.area)
    .slice(0, 3);

  const koiTracks = [];
  let koiInst = null;
  if (eligiblePonds.length > 0) {
    const koiPal = ['#f25a29', '#f79c26', '#fbf6ea', '#e83d2c', '#ffcf48', '#f4783c'];
    const targetPerPond = eligiblePonds.length === 1 ? 18 : eligiblePonds.length === 2 ? 12 : 9;
    for (const pond of eligiblePonds) {
      const rxBase = Math.max(2.6, Math.min(pond.bnd.width * 0.28, 12));
      const rzBase = Math.max(2.6, Math.min(pond.bnd.depth * 0.28, 10));
      // 从多边形内部寻找安全游动中心
      let safeCx = pond.c.x;
      let safeCz = pond.c.z;
      if (!pointInPolygon(safeCx, safeCz, pond.w.轮廓)) {
        safeCx = (pond.bnd.minX + pond.bnd.maxX) * 0.5;
        safeCz = (pond.bnd.minZ + pond.bnd.maxZ) * 0.5;
      }
      for (let i = 0; i < targetPerPond; i += 1) {
        const ang = (i / targetPerPond) * Math.PI * 2 + rnd() * 0.6;
        const radScale = 0.28 + rnd() * 0.65;
        const ax = Math.max(1.8, rxBase * radScale);
        const az = Math.max(1.8, rzBase * radScale);
        if (!pointInPolygon(safeCx + Math.cos(ang) * ax * 0.6, safeCz + Math.sin(ang) * az * 0.6, pond.w.轮廓)) {
          continue;
        }
        koiTracks.push({
          cx: safeCx + (rnd() - 0.5) * Math.min(4, pond.bnd.width * 0.14),
          cz: safeCz + (rnd() - 0.5) * Math.min(4, pond.bnd.depth * 0.14),
          ax: ax * 0.72,
          az: az * 0.72,
          speed: (0.28 + rnd() * 0.22) * (rnd() > 0.5 ? 1 : -1),
          phase: rnd() * Math.PI * 2,
          fig8: rnd() > 0.55 ? 2 : 1,
          scale: 0.72 + rnd() * 0.45,
          y: 0.435 + rnd() * 0.015,
          color: koiPal[Math.floor(rnd() * koiPal.length)],
        });
      }
    }
    if (koiTracks.length > 0) {
      const koiGeo = buildKoiGeometry();
      const koiMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.28,
        metalness: 0.05,
        side: THREE.DoubleSide,
      });
      koiInst = new THREE.InstancedMesh(koiGeo, koiMat, koiTracks.length);
      koiInst.receiveShadow = false;
      koiInst.castShadow = false;
      koiInst.renderOrder = 10;
      const col = new THREE.Color();
      koiTracks.forEach((k, idx) => koiInst.setColorAt(idx, col.set(k.color)));
      koiInst.instanceColor.needsUpdate = true;
      root.add(koiInst);
    }
  }

  // --- 2. 广场白鸽群（靠近 9.5m 惊起盘旋升空，6s 后滑翔落回） ---
  const candidatePlazas = (data.广场 || [])
    .filter((p) => p.轮廓?.length >= 3)
    .map((p) => ({ p, bnd: ringBounds(p.轮廓), c: ringCenter(p.轮廓), area: polygonArea(p.轮廓) }))
    .filter((item) => item.bnd.width >= 12 && item.bnd.depth >= 12)
    .sort((a, b) => b.area - a.area)
    .slice(0, 2);

  const pigeonGroup = new THREE.Group();
  pigeonGroup.name = '校园白鸽群';
  root.add(pigeonGroup);

  const pBodyMat = new THREE.MeshStandardMaterial({ color: '#f7f8f6', roughness: 0.68 });
  const pWingMat = new THREE.MeshStandardMaterial({ color: '#e9ecef', roughness: 0.72, side: THREE.DoubleSide });
  const pBeakMat = new THREE.MeshStandardMaterial({ color: '#e09a44', roughness: 0.6 });
  const pEyeMat = new THREE.MeshBasicMaterial({ color: '#1b2022' });
  const pBodyGeo = new THREE.SphereGeometry(0.16, 8, 6);
  pBodyGeo.scale(0.85, 0.82, 1.38);
  const pHeadGeo = new THREE.SphereGeometry(0.095, 7, 5);
  const pBeakGeo = new THREE.ConeGeometry(0.026, 0.08, 5);
  pBeakGeo.rotateX(Math.PI / 2);
  const pEyeGeo = new THREE.SphereGeometry(0.015, 4, 4);
  const pTailGeo = new THREE.BoxGeometry(0.14, 0.02, 0.20);
  const pWingGeo = new THREE.BoxGeometry(0.32, 0.022, 0.16);
  pWingGeo.translate(0.16, 0, 0);

  const flocks = [];
  for (const plaza of candidatePlazas) {
    // 避开建筑包围盒
    const fx = plaza.c.x;
    const fz = plaza.c.z;
    const blocked = bBoxes.some((b) => fx > b.minX - 2 && fx < b.maxX + 2 && fz > b.minZ - 2 && fz < b.maxZ + 2);
    if (blocked) continue;
    const birds = [];
    for (let i = 0; i < 7; i += 1) {
      const rigged = createRiggedPigeonModel(i);
      let bird;
      let head;
      let wingL;
      let wingR;
      if (rigged) {
        bird = rigged.mesh;
        head = rigged.head;
        wingL = rigged.wingL;
        wingR = rigged.wingR;
      } else {
        bird = new THREE.Group();
        const body = new THREE.Mesh(pBodyGeo, pBodyMat);
        body.position.y = 0.18;
        body.castShadow = true;
        head = new THREE.Mesh(pHeadGeo, pBodyMat);
        head.position.set(0, 0.29, 0.16);
        const beak = new THREE.Mesh(pBeakGeo, pBeakMat);
        beak.position.set(0, 0.28, 0.27);
        const eyeL = new THREE.Mesh(pEyeGeo, pEyeMat);
        eyeL.position.set(-0.06, 0.31, 0.22);
        const eyeR = new THREE.Mesh(pEyeGeo, pEyeMat);
        eyeR.position.set(0.06, 0.31, 0.22);
        const tail = new THREE.Mesh(pTailGeo, pWingMat);
        tail.position.set(0, 0.17, -0.24);
        tail.rotation.x = 0.18;

        wingL = new THREE.Mesh(pWingGeo, pWingMat);
        wingL.scale.x = -1;
        wingL.position.set(-0.09, 0.22, 0.01);
        wingR = new THREE.Mesh(pWingGeo, pWingMat);
        wingR.position.set(0.09, 0.22, 0.01);
        bird.add(body, head, beak, eyeL, eyeR, tail, wingL, wingR);
      }

      const ox = (rnd() - 0.5) * Math.min(7.5, plaza.bnd.width * 0.42);
      const oz = (rnd() - 0.5) * Math.min(7.5, plaza.bnd.depth * 0.42);
      const groundBaseY = rigged ? 0.12 : 0.08;
      bird.position.set(fx + ox, groundBaseY, fz + oz);
      bird.rotation.y = rnd() * Math.PI * 2;
      pigeonGroup.add(bird);

      birds.push({
        mesh: bird,
        head,
        wingL,
        wingR,
        rigged,
        groundBaseY,
        homeX: fx + ox,
        homeZ: fz + oz,
        walkAngle: rnd() * Math.PI * 2,
        walkPhase: rnd() * Math.PI * 2,
        peckPhase: rnd() * 6,
        delay: rnd() * 0.35,
        orbitR: 8.5 + rnd() * 8.0,
        orbitH: 9.0 + rnd() * 5.5,
        orbitAng: rnd() * Math.PI * 2,
        orbitSpeed: (0.85 + rnd() * 0.35) * (i % 2 === 0 ? 1 : -1),
      });
    }
    flocks.push({
      cx: fx,
      cz: fz,
      state: 'idle', // idle | flight | returning
      stateTime: 0,
      cooldown: 0,
      birds,
    });
  }

  // --- 3. 迎风飘扬校旗 + 楼顶旋转三杯风速仪 ---
  let flagUniformTime = { value: 0 };
  let flagUniformAmp = { value: 0.26 };
  const flagGroup = new THREE.Group();
  flagGroup.name = '广场校旗';
  if (candidatePlazas.length > 0) {
    const mp = candidatePlazas[0];
    // 估算：校旗位于主广场北侧/偏侧空地，避免遮挡中央雕塑与建筑
    const poleCandidates = [
      [mp.c.x, mp.bnd.minZ + 3.2],
      [mp.bnd.minX + 3.6, mp.c.z],
      [mp.bnd.maxX - 3.6, mp.c.z],
      [mp.c.x, mp.c.z + 5.5],
    ];
    let polePos = null;
    for (const [px, pz] of poleCandidates) {
      const hit = bBoxes.some((b) => px > b.minX - 2.6 && px < b.maxX + 2.6 && pz > b.minZ - 2.6 && pz < b.maxZ + 2.6);
      if (!hit) { polePos = [px, pz]; break; }
    }
    if (polePos) {
      const [px, pz] = polePos;
      flagGroup.position.set(px, 0, pz);
      const baseMat = new THREE.MeshStandardMaterial({ color: '#d8dad6', roughness: 0.78 });
      const metalMat = new THREE.MeshStandardMaterial({ color: '#cfd6dc', roughness: 0.25, metalness: 0.85, envMapIntensity: 1.4 });
      const step1 = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 0.28, 12), baseMat);
      step1.position.y = 0.14;
      step1.receiveShadow = true;
      // 估算：旗杆总高 13.2 米
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.14, 13.2, 10), metalMat);
      pole.position.y = 6.6;
      pole.castShadow = true;
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: '#e5bc55', roughness: 0.26, metalness: 0.82 }));
      finial.position.y = 13.25;

      const flagGeo = new THREE.PlaneGeometry(3.2, 2.0, 14, 6);
      flagGeo.translate(1.6, 0, 0);
      const flagMat = new THREE.MeshStandardMaterial({
        map: createCampusFlagTexture(),
        roughness: 0.72,
        side: THREE.DoubleSide,
      });
      flagMat.customProgramCacheKey = () => 'yzu_flag_wave_v1';
      flagMat.onBeforeCompile = (shader) => {
        shader.uniforms.uFlagTime = flagUniformTime;
        shader.uniforms.uFlagAmp = flagUniformAmp;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uFlagTime;
            uniform float uFlagAmp;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            float pinFactor = clamp(position.x / 3.2, 0.0, 1.0);
            float wave = sin(position.x * 2.15 - uFlagTime * 4.8 + position.y * 0.75) * uFlagAmp * pinFactor;
            float flutter = sin(position.x * 4.8 - uFlagTime * 7.6) * (uFlagAmp * 0.22) * pinFactor * pinFactor;
            transformed.z += wave + flutter;
            transformed.y += sin(position.x * 1.9 - uFlagTime * 4.2) * (uFlagAmp * 0.14) * pinFactor;`
          );
      };
      const flagMesh = new THREE.Mesh(flagGeo, flagMat);
      flagMesh.position.set(0.07, 11.95, 0);
      flagMesh.castShadow = true;
      flagGroup.add(step1, pole, finial, flagMesh);
      root.add(flagGroup);
    }
  }

  // 楼顶旋转三杯风速仪（严格选取教学/科研楼顶面中心）
  const anemometers = [];
  const anemoBuildings = (data.建筑 || [])
    .filter((b) => (b.高度米 || 0) >= 10 && /(教学|实验|化学|物理|信息|工|农|科研|学院)/.test(b.名称 || '') && b.屋顶 !== 'hip' && b.屋顶 !== 'gable')
    .slice(0, 3);
  if (anemoBuildings.length > 0) {
    const mastMat = new THREE.MeshStandardMaterial({ color: '#c4ccd2', roughness: 0.35, metalness: 0.72 });
    const cupMat = new THREE.MeshStandardMaterial({ color: '#df563c', roughness: 0.52, metalness: 0.2 });
    const mastGeo = new THREE.CylinderGeometry(0.04, 0.055, 1.8, 6);
    const armGeo = new THREE.BoxGeometry(0.82, 0.04, 0.04);
    const cupGeo = new THREE.SphereGeometry(0.11, 7, 5);
    for (const b of anemoBuildings) {
      if (!b.轮廓 || b.轮廓.length < 3) continue;
      const obb = computeOrientedBox(b.轮廓);
      const topY = b.高度米 || 14;
      const aGroup = new THREE.Group();
      // 估算：置于屋顶内部偏侧位置，距边缘安全距离
      const ax = obb.cx + Math.cos(obb.angle) * Math.min(4.0, obb.length * 0.16);
      const az = obb.cz + Math.sin(obb.angle) * Math.min(4.0, obb.width * 0.16);
      aGroup.position.set(ax, topY, az);
      const mast = new THREE.Mesh(mastGeo, mastMat);
      mast.position.y = 0.9;
      const rotor = new THREE.Group();
      rotor.position.y = 1.82;
      for (let k = 0; k < 3; k += 1) {
        const spoke = new THREE.Group();
        spoke.rotation.y = (k * Math.PI * 2) / 3;
        const arm = new THREE.Mesh(armGeo, mastMat);
        arm.position.x = 0.41;
        const cup = new THREE.Mesh(cupGeo, cupMat);
        cup.position.x = 0.82;
        spoke.add(arm, cup);
        rotor.add(spoke);
      }
      aGroup.add(mast, rotor);
      root.add(aGroup);
      anemometers.push({ rotor, speed: 3.2 + rnd() * 1.8 });
    }
  }

  // --- 4. 暮色/夜色地标实景暖金洗墙光晕（Additive 贴片，零额外 PointLight） ---
  const uplightGroup = new THREE.Group();
  uplightGroup.name = '地标暖金洗墙光';
  uplightGroup.visible = false;
  root.add(uplightGroup);

  const uplightTex = createUplightConeTexture();
  const uplightMat = new THREE.MeshBasicMaterial({
    map: uplightTex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const heroTargets = (data.建筑 || [])
    .filter((b) => /(老化学馆|敬文图书馆|逸夫图书馆|昭文图书馆|校史馆|新教学楼|老教学楼|图书馆)/.test(b.名称 || '') || b.核心地标)
    .slice(0, 6);
  for (const b of heroTargets) {
    if (!b.轮廓 || b.轮廓.length < 3) continue;
    const obb = computeOrientedBox(b.轮廓);
    const edge = findWallEdgeFacing(b.轮廓, obb.cx, obb.cz, 0, 1, 8)
      || findWallEdgeFacing(b.轮廓, obb.cx, obb.cz, 1, 0, 8)
      || findWallEdgeFacing(b.轮廓, obb.cx, obb.cz, 0, -1, 8);
    if (!edge) continue;
    const count = Math.max(3, Math.min(5, Math.round(edge.len / 10)));
    const h = Math.min(15.0, Math.max(8.5, (b.高度米 || 12) * 0.88));
    const tx = Math.cos(edge.rotY);
    const tz = -Math.sin(edge.rotY);
    for (let i = 0; i < count; i += 1) {
      const frac = count === 1 ? 0 : (i / (count - 1) - 0.5) * Math.min(edge.len * 0.78, 36);
      const gx = edge.mx + tx * frac + edge.nx * 1.15;
      const gz = edge.mz + tz * frac + edge.nz * 1.15;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(6.8, h), uplightMat);
      plane.position.set(gx, h * 0.5 + 0.15, gz);
      plane.rotation.y = edge.rotY;
      uplightGroup.add(plane);
    }
  }

  // 主广场仪式树/旗杆脚下微光光池
  const haloTex = getSoftGlowTexture();
  const baseGlowMat = new THREE.MeshBasicMaterial({
    map: haloTex,
    color: '#ffcf80',
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  if (flagGroup.children.length > 0) {
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 8.5), baseGlowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(flagGroup.position.x, 0.12, flagGroup.position.z);
    uplightGroup.add(glow);
  }

  // --- 5. 瘦西湖校区东侧远景：五亭桥 + 白塔剪影（雾效融合，东门东眺可见） ---
  let shouxiHorizon = null;
  const horizonMats = {};
  if (campusId === 'shouxi') {
    shouxiHorizon = new THREE.Group();
    shouxiHorizon.name = '瘦西湖远景天际线';

    const distWaterMat = new THREE.MeshStandardMaterial({
      color: '#7fa8be',
      roughness: 0.22,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
    });
    const bridgeStoneMat = new THREE.MeshStandardMaterial({ color: '#d4d0c6', roughness: 0.9 });
    const pavGoldMat = new THREE.MeshStandardMaterial({ color: '#d6ae58', roughness: 0.58, metalness: 0.22 });
    const pavWallMat = new THREE.MeshStandardMaterial({ color: '#9c4e40', roughness: 0.84 });
    const knollMat = new THREE.MeshStandardMaterial({ color: '#7a9874', roughness: 0.94 });
    const stupaMat = new THREE.MeshStandardMaterial({ color: '#eef0ec', roughness: 0.78 });
    Object.assign(horizonMats, { distWaterMat, bridgeStoneMat, pavGoldMat, pavWallMat, knollMat, stupaMat });

    // 远景瘦西湖水面带（估算：位于东门外 240m 处）
    const dLake = new THREE.Mesh(new THREE.PlaneGeometry(115, 360), distWaterMat);
    dLake.rotation.x = -Math.PI / 2;
    dLake.position.set(545, 0.08, -12);
    shouxiHorizon.add(dLake);

    // 五亭桥剪影（估算：桥长 58m，五座重檐/歇山攒尖金瓦小亭）
    const bridge = new THREE.Group();
    bridge.position.set(545, 0, 26);
    bridge.rotation.y = 0.12;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(58, 2.2, 8.5), bridgeStoneMat);
    deck.position.y = 5.2;
    bridge.add(deck);
    for (let i = -2; i <= 2; i += 1) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.2, 7.6), bridgeStoneMat);
      pier.position.set(i * 12.2, 2.6, 0);
      bridge.add(pier);
      const isCenter = i === 0;
      const py = isCenter ? 6.3 : 6.2;
      const pw = isCenter ? 8.8 : 5.8;
      const ph = isCenter ? 4.4 : 3.2;
      const body = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pw * 0.85), pavWallMat);
      body.position.set(i * 12.2, py + ph * 0.5, 0);
      bridge.add(body);
      const roof1 = new THREE.Mesh(new THREE.ConeGeometry(pw * 0.86, isCenter ? 3.8 : 3.0, 4), pavGoldMat);
      roof1.rotation.y = Math.PI / 4;
      roof1.position.set(i * 12.2, py + ph + (isCenter ? 1.8 : 1.4), 0);
      bridge.add(roof1);
      if (isCenter) {
        const roof2 = new THREE.Mesh(new THREE.ConeGeometry(pw * 0.56, 3.2, 4), pavGoldMat);
        roof2.rotation.y = Math.PI / 4;
        roof2.position.set(0, py + ph + 4.4, 0);
        bridge.add(roof2);
      }
    }
    shouxiHorizon.add(bridge);

    // 瘦西湖白塔剪影（估算：高约 38m，坐落翠绿土山之上）
    const pagoda = new THREE.Group();
    pagoda.position.set(610, 0, -68);
    const knoll = new THREE.Mesh(new THREE.SphereGeometry(28, 16, 10), knollMat);
    knoll.scale.set(1.3, 0.34, 1.15);
    knoll.position.y = 1.0;
    pagoda.add(knoll);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.8, 5.2, 8), bridgeStoneMat);
    plinth.position.y = 11.4;
    pagoda.add(plinth);
    const stupaPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(5.4, 0.0),
      new THREE.Vector2(4.2, 3.0),
      new THREE.Vector2(6.2, 7.6),
      new THREE.Vector2(6.6, 11.5),
      new THREE.Vector2(4.8, 15.2),
      new THREE.Vector2(2.6, 16.8),
      new THREE.Vector2(3.2, 18.2),
      new THREE.Vector2(2.1, 21.8),
      new THREE.Vector2(1.1, 26.8),
      new THREE.Vector2(0.0, 29.5),
    ];
    const stupa = new THREE.Mesh(new THREE.LatheGeometry(stupaPts, 18), stupaMat);
    stupa.position.y = 13.8;
    pagoda.add(stupa);
    const spireBall = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), pavGoldMat);
    spireBall.position.y = 43.2;
    pagoda.add(spireBall);
    shouxiHorizon.add(pagoda);
    root.add(shouxiHorizon);
  }

  const dummy = new THREE.Object3D();

  function refreshFlagAndHorizon() {
    const isNight = lightingKey === 'dawn' || lightingKey === 'apocalypse';
    const isDusk = lightingKey === 'dusk';
    uplightGroup.visible = isDusk || isNight;
    uplightMat.opacity = isDusk ? 0.62 : 0.42;
    baseGlowMat.opacity = isDusk ? 0.36 : 0.25;

    flagUniformAmp.value = (weatherKey === 'rain' || seasonKey === 'winter') ? 0.38 : 0.24;

    if (shouxiHorizon) {
      horizonMats.knollMat.color.set(seasonKey === 'winter' ? '#b8c8d4' : seasonKey === 'autumn' ? '#9e8f64' : '#7a9874');
      horizonMats.stupaMat.color.set(isNight ? '#8294a8' : isDusk ? '#f5dfc8' : '#eef0ec');
      horizonMats.distWaterMat.color.set(isNight ? '#314c60' : isDusk ? '#8ba2bd' : '#7fa8be');
    }
  }

  function update(elapsed, dt = 0.016, focusPos = null) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    flagUniformTime.value = elapsed * (weatherKey === 'rain' || seasonKey === 'winter' ? 1.45 : 1.0);

    // 锦鲤游动
    if (koiInst && koiInst.visible) {
      const speedMul = seasonKey === 'winter' ? 0.42 : 1.0;
      for (let i = 0; i < koiTracks.length; i += 1) {
        const k = koiTracks[i];
        const t = elapsed * k.speed * speedMul + k.phase;
        const x = k.cx + Math.cos(t) * k.ax;
        const z = k.cz + Math.sin(t * k.fig8) * k.az;
        const dx = -Math.sin(t) * k.ax * k.speed * speedMul;
        const dz = Math.cos(t * k.fig8) * k.az * k.fig8 * k.speed * speedMul;
        const wiggle = Math.sin(elapsed * 6.5 * speedMul + k.phase) * 0.14;
        dummy.position.set(x, k.y, z);
        dummy.rotation.set(0, Math.atan2(dx, dz) + wiggle, 0);
        dummy.scale.setScalar(k.scale);
        dummy.updateMatrix();
        koiInst.setMatrixAt(i, dummy.matrix);
      }
      koiInst.instanceMatrix.needsUpdate = true;
    }

    // 白鸽群状态机
    if (pigeonGroup.visible) {
      for (const flock of flocks) {
        if (flock.cooldown > 0) flock.cooldown -= safeDt;
        const dist = focusPos ? Math.hypot(focusPos.x - flock.cx, focusPos.z - flock.cz) : 999;
        if (flock.state === 'idle' && flock.cooldown <= 0 && dist < 9.5) {
          flock.state = 'flight';
          flock.stateTime = 0;
        }
        flock.stateTime += safeDt;

        if (flock.state === 'flight' && flock.stateTime > 6.5) {
          flock.state = 'returning';
          flock.stateTime = 0;
        } else if (flock.state === 'returning' && flock.stateTime > 3.2) {
          flock.state = 'idle';
          flock.stateTime = 0;
          flock.cooldown = 4.5;
        }

        for (const b of flock.birds) {
          const baseY = b.groundBaseY ?? 0.08;
          if (flock.state === 'idle') {
            b.peckPhase += safeDt * 2.2;
            const peck = Math.max(0, Math.sin(b.peckPhase)) ** 6;
            const strollCos = Math.cos(elapsed * 0.45 + b.walkPhase);
            const stroll = Math.sin(elapsed * 0.45 + b.walkPhase) * 0.65;
            if (b.rigged) {
              b.rigged.setAnim(Math.abs(strollCos) > 0.25 && peck < 0.15 ? 'walk' : 'idle', 1.15);
              b.rigged.mixer.update(safeDt);
              b.head.rotation.x += peck * 0.52;
              b.wingL.rotation.z += 0.04;
              b.wingR.rotation.z -= 0.04;
            } else {
              b.head.rotation.x = peck * 0.65;
              b.wingL.rotation.z = 0.08;
              b.wingR.rotation.z = -0.08;
            }
            b.mesh.position.set(
              b.homeX + Math.cos(b.walkAngle) * stroll,
              baseY,
              b.homeZ + Math.sin(b.walkAngle) * stroll
            );
            b.mesh.rotation.y = b.walkAngle + (strollCos >= 0 ? 0 : Math.PI);
          } else {
            const ft = Math.max(0, flock.stateTime - b.delay);
            const isReturn = flock.state === 'returning';
            const u = isReturn ? Math.min(1, flock.stateTime / 3.2) : Math.min(1, ft / 2.2);
            const h = isReturn
              ? THREE.MathUtils.lerp(b.orbitH, baseY, u * u)
              : baseY + b.orbitH * Math.sin(u * Math.PI * 0.5);
            const ang = b.orbitAng + elapsed * b.orbitSpeed;
            const r = isReturn ? THREE.MathUtils.lerp(b.orbitR, 0.4, u) : b.orbitR * (0.35 + 0.65 * u);
            const tx = isReturn ? THREE.MathUtils.lerp(flock.cx + Math.cos(ang) * r, b.homeX, u) : flock.cx + Math.cos(ang) * r;
            const tz = isReturn ? THREE.MathUtils.lerp(flock.cz + Math.sin(ang) * r, b.homeZ, u) : flock.cz + Math.sin(ang) * r;
            const dx = tx - b.mesh.position.x;
            const dz = tz - b.mesh.position.z;
            b.mesh.position.set(tx, h, tz);
            if (Math.hypot(dx, dz) > 0.005) b.mesh.rotation.y = Math.atan2(dx, dz);
            const flap = Math.sin(elapsed * 21 + b.walkPhase) * (isReturn && u > 0.8 ? 0.15 : 0.78);
            if (b.rigged) {
              b.rigged.setAnim('idle', 0.4);
              b.rigged.mixer.update(safeDt);
              b.wingL.rotation.z = -flap * 0.92;
              b.wingR.rotation.z = flap * 0.92;
              if (b.rigged.wingTipL) b.rigged.wingTipL.rotation.z = -flap * 0.45;
              if (b.rigged.wingTipR) b.rigged.wingTipR.rotation.z = flap * 0.45;
            } else {
              b.wingL.rotation.z = -flap;
              b.wingR.rotation.z = flap;
              b.head.rotation.x = 0;
            }
          }
        }
      }
    }

    // 楼顶风速仪旋转
    const windMul = (weatherKey === 'rain' || seasonKey === 'winter') ? 1.85 : 1.0;
    for (const a of anemometers) {
      a.rotor.rotation.y += a.speed * windMul * safeDt;
    }
  }

  refreshFlagAndHorizon();

  return {
    setSeason(sk) {
      seasonKey = sk || 'summer';
      refreshFlagAndHorizon();
    },
    setWeather(wk) {
      weatherKey = wk || 'clear';
      refreshFlagAndHorizon();
    },
    setLightingPreset(pk) {
      lightingKey = pk || 'afternoon';
      refreshFlagAndHorizon();
    },
    setQuality(tier) {
      qualityTier = tier || 'high';
      if (koiInst) koiInst.visible = qualityTier !== 'low';
      pigeonGroup.visible = qualityTier !== 'low';
      if (shouxiHorizon) shouxiHorizon.visible = true;
    },
    update,
  };
}
