// 六校区人视漫步沿线“10 米校园微景观”模块（严格遵守无车辆、无装饰人物红线）：
// 1. 真实地标多向校园指路导视牌（根据各路口周边真实地标自动计算 ← / → 方向与名称）
// 2. 带夜间柔和暖光背光的玻璃校园公告宣传栏（布置于食堂广场、宿舍组团入口与主干道节点）
// 3. 校门与食堂/滨湖广场立体木石花箱（含鲜花灌木）与花岗岩石球阻车墩阵列
// 4. 林荫滨水木廊架与休闲条石长凳（严格净空避让建筑、道路、水体与人视漫步出生视廊）
import * as THREE from 'three';
import { getBulletinBoardTexture, getWayfindingPanelTexture } from './textures.js';
import { ringCenter } from './data.js';
import { applyRoofSnow } from './hero-helpers.js';

function cleanLandmarkLabel(rawName) {
  const s = String(rawName || '').trim();
  const noParen = s.replace(/[（(][^）)]*[）)]/g, '').trim();
  const stripped = noParen.replace(/^\d+/, '').trim();
  return (stripped || noParen || s).slice(0, 7);
}

// 收集当前校区用于导视牌指向的核心地标（图书馆、食堂、主楼、体育馆、校门）
function collectWayfindingTargets(data) {
  const targets = [];
  for (const b of data.建筑 || []) {
    const nm = b.名称 || '';
    if (!b.核心地标 && !/图书馆|食堂|餐厅|体育|文体|主楼|润园|津园|校史|礼堂|笃行|文津|文萃/.test(nm)) continue;
    const c = ringCenter(b.轮廓 || []);
    if (!Number.isFinite(c.x)) continue;
    targets.push({ x: c.x, z: c.z, label: cleanLandmarkLabel(nm) });
  }
  for (const g of data.校门 || []) {
    if (!g.位置) continue;
    targets.push({ x: g.位置[0], z: g.位置[1], label: cleanLandmarkLabel(g.名称) });
  }
  return targets;
}

// 根据导视牌朝向 (yaw) 计算最近 3 处地标位于左侧 (←) 还是右侧 (→)
function buildWayfindingLines(sx, sz, yaw, targets) {
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const scored = targets
    .map((t) => {
      const dx = t.x - sx;
      const dz = t.z - sz;
      const dist = Math.hypot(dx, dz);
      return { ...t, dx, dz, dist };
    })
    .filter((t) => t.dist >= 18 && t.dist <= 380)
    .sort((a, b) => a.dist - b.dist);

  const seen = new Set();
  const lines = [];
  for (const t of scored) {
    if (seen.has(t.label)) continue;
    seen.add(t.label);
    const sideDot = t.dx * rightX + t.dz * rightZ;
    const distM = Math.round(t.dist / 10) * 10;
    const line = sideDot >= 0 ? `${t.label} ${distM}m →` : `← ${t.label} ${distM}m`;
    lines.push(line);
    if (lines.length >= 3) break;
  }
  if (lines.length === 0) return ['← 教学区', '图书馆 →', '学生食堂 →'];
  return lines;
}

function pointNearAnyRoad(x, z, roads, extraPad = 1.6) {
  for (const r of roads || []) {
    const hw = (r.宽度米 || 7) * 0.5 + extraPad;
    const pts = r.轮廓 || [];
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz;
      const u = l2 > 1e-4 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
      if (Math.hypot(x - (ax + u * dx), z - (az + u * dz)) < hw) return true;
    }
  }
  return false;
}

export function addCampusMicroLandscape(parentGroup, data, junctions, isStreetPropClear, treePositions = []) {
  const microGroup = new THREE.Group();
  microGroup.name = '校园人视微景观小品';
  parentGroup.add(microGroup);

  const campusName = data.元信息?.校区名称 || '扬州大学';
  const roads = data.道路 || [];
  const targets = collectWayfindingTargets(data);
  const placed = [];
  // 较大的微景观（宣传栏、廊架）登记行人碰撞；导视牌、花箱、石球阻车墩与绿篱不登记
  const largeSolidCircles = [];
  const nearPlaced = (x, z, d = 14) => placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < d);
  const nearTree = (x, z, d = 4.5) => treePositions.some((p) => Math.hypot(p[0] - x, p[1] - z) < d);

  // 共享材质
  const bronzeMat = new THREE.MeshStandardMaterial({ color: '#3b3733', roughness: 0.46, metalness: 0.56 });
  const stonePlinthMat = new THREE.MeshStandardMaterial({ color: '#aba8a0', roughness: 0.84 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#6b452d', roughness: 0.78 });
  const woodDarkMat = new THREE.MeshStandardMaterial({ color: '#4d3020', roughness: 0.80 });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: '#346b3c', roughness: 0.86 });
  const photiniaMat = new THREE.MeshStandardMaterial({ color: '#8f3136', roughness: 0.82 });
  const goldLeafMat = new THREE.MeshStandardMaterial({ color: '#c49b3a', roughness: 0.84 });
  const flowerPinkMat = new THREE.MeshStandardMaterial({ color: '#dc5b7d', roughness: 0.72 });
  const flowerGoldMat = new THREE.MeshStandardMaterial({ color: '#ecc048', roughness: 0.72 });
  applyRoofSnow(hedgeMat, { minUp: 0.20, maxUp: 0.62, strength: 0.96 });
  applyRoofSnow(photiniaMat, { minUp: 0.20, maxUp: 0.62, strength: 0.96 });
  applyRoofSnow(goldLeafMat, { minUp: 0.20, maxUp: 0.62, strength: 0.96 });
  const flowerInsts = [];
  const bollardMat = new THREE.MeshStandardMaterial({ color: '#c4c1b8', roughness: 0.74, metalness: 0.05 });

  const bulletinTex = getBulletinBoardTexture(campusName);
  const bulletinMat = new THREE.MeshStandardMaterial({
    map: bulletinTex,
    emissive: '#fff0cc',
    emissiveMap: bulletinTex,
    emissiveIntensity: 0.06,
    roughness: 0.24,
    metalness: 0.10,
  });

  // =========================================================================
  // 1) 真实地标多向校园指路导视牌（每个主要路口一座，文字标明真实相邻建筑与方向）
  // =========================================================================
  let wayfindCount = 0;
  for (let ji = 0; ji < junctions.length && wayfindCount < 14; ji += 1) {
    const jp = junctions[ji];
    if (jp.isCity) continue;
    const ang = (ji * 1.37) % (Math.PI * 2);
    const rad = (jp.r || 4.5) + 2.1;
    const sx = jp.x + Math.cos(ang) * rad;
    const sz = jp.z + Math.sin(ang) * rad;
    if (
      !isStreetPropClear(sx, sz, 1.8)
      || pointNearAnyRoad(sx, sz, roads, 0.7)
      || nearTree(sx, sz, 2.8)
      || nearPlaced(sx, sz, 22)
      || (data.校门 || []).some((g) => g.位置 && Math.hypot(sx - g.位置[0], sz - g.位置[1]) < 24)
    ) continue;

    // 牌面朝向路口中心，行人走到路口抬头即见
    const yaw = Math.atan2(jp.x - sx, jp.z - sz);
    const lines = buildWayfindingLines(sx, sz, yaw, targets);
    const backLines = buildWayfindingLines(sx, sz, yaw + Math.PI, targets);
    const boardTex = getWayfindingPanelTexture(lines);
    const backBoardTex = getWayfindingPanelTexture(backLines);
    const boardMat = new THREE.MeshStandardMaterial({
      map: boardTex,
      roughness: 0.34,
      metalness: 0.14,
      side: THREE.DoubleSide,
    });
    const backMat = new THREE.MeshStandardMaterial({
      map: backBoardTex,
      roughness: 0.34,
      metalness: 0.14,
      side: THREE.DoubleSide,
    });

    const wf = new THREE.Group();
    wf.position.set(sx, 0.04, sz);
    wf.rotation.y = yaw;

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.28, 0.48), stonePlinthMat);
    base.position.y = 0.14;
    for (const px of [-0.72, 0.72]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.55, 8), bronzeMat);
      post.position.set(px, 1.38, 0);
      post.castShadow = true;
      wf.add(post);
    }
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.88, 0.10), bronzeMat);
    frame.position.set(0, 2.12, 0);
    frame.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.10, 0.28), bronzeMat);
    cap.position.set(0, 2.62, 0);
    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.78), boardMat);
    frontFace.position.set(0, 2.12, 0.056);
    const backFace = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.78), backMat);
    backFace.rotation.y = Math.PI;
    backFace.position.set(0, 2.12, -0.056);

    wf.add(base, frame, cap, frontFace, backFace);
    microGroup.add(wf);
    placed.push([sx, sz]);
    wayfindCount += 1;
  }

  // =========================================================================
  // 2) 带顶棚与柔和夜景背光的玻璃校园公告宣传栏（布置于食堂/宿舍/教学主道沿线）
  // =========================================================================
  let bulletinCount = 0;
  for (const r of roads) {
    if (bulletinCount >= 12) break;
    if ((r.等级 || '').startsWith('city_')) continue;
    const isMain = r.等级 === 'primary_campus' || r.等级 === 'secondary_campus';
    if (!isMain) continue;
    const hw = (r.宽度米 || 7) * 0.5;
    const pts = r.轮廓 || [];
    for (let i = 0; i < pts.length - 1 && bulletinCount < 12; i += 1) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 36) continue;
      const nx = -dz / len;
      const nz = dx / len;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      const side = (bulletinCount % 2 === 0) ? 1 : -1;
      const bx = mx + nx * (hw + 2.6) * side;
      const bz = mz + nz * (hw + 2.6) * side;
      if (!isStreetPropClear(bx, bz, 2.4) || pointNearAnyRoad(bx, bz, roads, 1.2) || nearTree(bx, bz, 3.2) || nearPlaced(bx, bz, 55)) continue;

      const yaw = Math.atan2(-nx * side, -nz * side);
      const bb = new THREE.Group();
      bb.position.set(bx, 0.04, bz);
      bb.rotation.y = yaw;

      // 石材底座 + 双深青铜立柱 + 弧檐防雨顶棚 + 玻璃公告展柜
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.34, 0.62), stonePlinthMat);
      plinth.position.y = 0.17;
      plinth.receiveShadow = true;
      for (const px of [-1.52, 1.52]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.35, 0.14), bronzeMat);
        leg.position.set(px, 1.32, 0);
        leg.castShadow = true;
        bb.add(leg);
      }
      const boxBody = new THREE.Mesh(new THREE.BoxGeometry(3.12, 1.48, 0.18), bronzeMat);
      boxBody.position.set(0, 1.54, 0);
      boxBody.castShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.62, 0.14, 0.86), bronzeMat);
      roof.position.set(0, 2.46, 0.06);
      roof.rotation.x = 0.08;
      roof.castShadow = true;
      const posterF = new THREE.Mesh(new THREE.PlaneGeometry(2.94, 1.34), bulletinMat);
      posterF.position.set(0, 1.54, 0.098);
      const posterB = new THREE.Mesh(new THREE.PlaneGeometry(2.94, 1.34), bulletinMat);
      posterB.rotation.y = Math.PI;
      posterB.position.set(0, 1.54, -0.098);

      bb.add(plinth, boxBody, roof, posterF, posterB);
      microGroup.add(bb);
      // 宣传栏 3.45m 宽 × 0.62m 深：沿牌面宽度布 3 个估算圆（r=0.35）
      const bbCos = Math.cos(yaw);
      const bbSin = Math.sin(yaw);
      for (const ox of [-1.1, 0, 1.1]) largeSolidCircles.push([bx + bbCos * ox, bz - bbSin * ox, 0.35]);
      placed.push([bx, bz]);
      bulletinCount += 1;
    }
  }

  // =========================================================================
  // 3) 校门与广场/食堂沿线木石立体花箱 + 花岗岩石球阵列（合批 InstancedMesh）
  // =========================================================================
  const planters = [];
  const extraBollards = [];

  // 校门左右两侧对称迎宾花箱与石球（避让正中车行与人行通道 >= 5.8m）
  for (const gate of data.校门 || []) {
    if (!gate.位置 || gate.门房样式 === 'yzj_sw_brick') continue;
    const [gx, gz] = gate.位置;
    const rad = (-(gate.朝向度 || 0) * Math.PI) / 180;
    const rightX = Math.cos(rad);
    const rightZ = -Math.sin(rad);
    const fwdX = Math.sin(rad);
    const fwdZ = Math.cos(rad);
    for (const side of [-1, 1]) {
      for (const dist of [6.8, 9.6]) {
        const px = gx + rightX * (side * dist) + fwdX * 2.2;
        const pz = gz + rightZ * (side * dist) + fwdZ * 2.2;
        if (!pointNearAnyRoad(px, pz, roads, 0.6)) {
          planters.push({ x: px, z: pz, yaw: rad, pink: dist < 8 });
        }
      }
      for (const bOff of [4.8, 6.2, 7.6]) {
        if (gate.类型 === 'shouxi_west1_gate' || gate.类型 === 'shouxi_west2_gate' || gate.类型 === 'niansi_gate') break;
        const bx = gx + rightX * (side * bOff) - fwdX * 1.4;
        const bz = gz + rightZ * (side * bOff) - fwdZ * 1.4;
        if (!pointNearAnyRoad(bx, bz, roads, 0.3)) {
          extraBollards.push({ x: bx, z: bz });
        }
      }
    }
  }

  // 广场边缘及食堂周边人视步行道补充木石花箱（对照 019润园.jpg 与 校园景观_昭文馆_02.jpg！）
  for (const plaza of data.广场 || []) {
    const ring = plaza.轮廓 || [];
    for (let i = 0; i < ring.length && planters.length < 76; i += 1) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 12) continue;
      // 花箱局部 X 轴为长边（1.42m），rotation.y = yaw 时局部 +X 为 (cos yaw, -sin yaw)
      const yaw = Math.atan2(-dz, dx);
      const count = Math.min(4, Math.floor(segLen / 11));
      for (let k = 1; k <= count && planters.length < 76; k += 1) {
        const t = k / (count + 1);
        const px = x1 + dx * t;
        const pz = z1 + dz * t;
        if (isStreetPropClear(px, pz, 2.0) && !pointNearAnyRoad(px, pz, roads, 1.0)) {
          planters.push({ x: px, z: pz, yaw, pink: (i + k) % 2 === 0 });
        }
      }
    }
  }

  const dummy = new THREE.Object3D();
  const scalable = [];
  if (planters.length > 0) {
    const n = planters.length;
    const boxInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.42, 0.66, 0.74), woodMat, n);
    const rimInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.52, 0.10, 0.84), stonePlinthMat, n);
    const bushInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.26, 0.34, 0.58), hedgeMat, n);
    const pinkList = [];
    const goldList = [];
    boxInst.castShadow = true;
    boxInst.receiveShadow = true;
    planters.forEach((p, idx) => {
      if (p.pink) pinkList.push({ ...p, parentIdx: idx });
      else goldList.push({ ...p, parentIdx: idx });
      dummy.position.set(p.x, 0.35, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      boxInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(p.x, 0.70, p.z);
      dummy.updateMatrix();
      rimInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(p.x, 0.86, p.z);
      dummy.updateMatrix();
      bushInst.setMatrixAt(idx, dummy.matrix);
    });
    boxInst.instanceMatrix.needsUpdate = true;
    rimInst.instanceMatrix.needsUpdate = true;
    bushInst.instanceMatrix.needsUpdate = true;
    microGroup.add(boxInst, rimInst, bushInst);
    scalable.push({ mesh: boxInst, full: n }, { mesh: rimInst, full: n }, { mesh: bushInst, full: n });

    const buildFlowers = (list, mat, parentMesh) => {
      if (list.length === 0) return;
      const flGeo = new THREE.DodecahedronGeometry(0.18, 0);
      const flInst = new THREE.InstancedMesh(flGeo, mat, list.length * 3);
      const parentIndices = [];
      let fi = 0;
      for (const p of list) {
        const cx = Math.cos(p.yaw);
        const cz = -Math.sin(p.yaw);
        for (const off of [-0.40, 0, 0.40]) {
          dummy.position.set(p.x + cx * off, 1.04, p.z + cz * off);
          dummy.rotation.set(0, p.yaw + off * 2, 0);
          dummy.scale.set(1.15, 0.78, 1.0);
          dummy.updateMatrix();
          flInst.setMatrixAt(fi, dummy.matrix);
          parentIndices.push(p.parentIdx);
          fi += 1;
        }
      }
      flInst.instanceMatrix.needsUpdate = true;
      microGroup.add(flInst);
      flowerInsts.push(flInst);
      scalable.push({ mesh: flInst, full: list.length * 3, parentMesh, parentIndices });
    };
    buildFlowers(pinkList, flowerPinkMat, boxInst);
    buildFlowers(goldList, flowerGoldMat, boxInst);
  }

  if (extraBollards.length > 0) {
    const bGeo = new THREE.SphereGeometry(0.27, 10, 8);
    bGeo.translate(0, 0.29, 0);
    const bInst = new THREE.InstancedMesh(bGeo, bollardMat, extraBollards.length);
    bInst.castShadow = true;
    bInst.receiveShadow = true;
    extraBollards.forEach((b, idx) => {
      dummy.position.set(b.x, 0.05, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bInst.setMatrixAt(idx, dummy.matrix);
    });
    bInst.instanceMatrix.needsUpdate = true;
    microGroup.add(bInst);
    scalable.push({ mesh: bInst, full: extraBollards.length });
  }

  // =========================================================================
  // 4) 滨水/林荫休闲木廊架与树下条石坐凳（严格净空校验，每校区精选 3–4 座）
  // =========================================================================
  let pergolaCount = 0;
  for (const water of data.水系 || []) {
    if (pergolaCount >= 4) break;
    if (water.类型 === 'outer_river') continue;
    const ring = water.轮廓 || [];
    if (ring.length < 3) continue;
    const wc = ringCenter(ring);
    for (let i = 0; i < ring.length && pergolaCount < 4; i += Math.max(1, Math.floor(ring.length / 3))) {
      const [wx, wz] = ring[i];
      const vx = wx - wc.x;
      const vz = wz - wc.z;
      const vl = Math.hypot(vx, vz) || 1;
      const px = wx + (vx / vl) * 7.8;
      const pz = wz + (vz / vl) * 7.8;
      if (
        (data.元信息?.校区id === 'yangzijin' && px > -360 && px < -80 && pz > 345 && pz < 475)
        || !isStreetPropClear(px, pz, 5.2)
        || pointNearAnyRoad(px, pz, roads, 4.4)
        || nearTree(px, pz, 6.4)
        || nearPlaced(px, pz, 50)
        || (data.地标 || []).some((lm) => lm.位置 && Math.hypot(px - lm.位置[0], pz - lm.位置[1]) < 20)
      ) continue;

      const yaw = Math.atan2(-vx, -vz);
      const pGrp = new THREE.Group();
      pGrp.position.set(px, 0.05, pz);
      pGrp.rotation.y = yaw;

      // 估算：8.2m × 3.2m × 2.95m 休闲木廊架（对照 37_湖边广场_360.jpg 滨水廊架）
      const pad = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.16, 3.6), stonePlinthMat);
      pad.position.y = 0.08;
      pad.receiveShadow = true;
      pGrp.add(pad);

      for (const cx of [-3.6, -1.2, 1.2, 3.6]) {
        for (const cz of [-1.25, 1.25]) {
          const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), stonePlinthMat);
          base.position.set(cx, 0.32, cz);
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.65, 0.22), woodDarkMat);
          col.position.set(cx, 1.72, cz);
          col.castShadow = true;
          pGrp.add(base, col);
        }
      }
      // 顶部两根主纵梁 + 11 根横向格栅遮阳木檩条 + 零星藤蔓绿植
      for (const cz of [-1.25, 1.25]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.22, 0.22), woodDarkMat);
        beam.position.set(0, 2.98, cz);
        beam.castShadow = true;
        pGrp.add(beam);
      }
      for (let ri = -5; ri <= 5; ri += 1) {
        const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 3.45), woodMat);
        rafter.position.set(ri * 0.74, 3.16, 0);
        rafter.castShadow = true;
        pGrp.add(rafter);
      }
      for (const vxPos of [-2.4, 1.8]) {
        const vine = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.24, 1.4), hedgeMat);
        vine.position.set(vxPos, 3.28, 0.2);
        pGrp.add(vine);
      }
      // 廊架下双张休闲石凳
      for (const bx of [-2.2, 2.2]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.56), bollardMat);
        seat.position.set(bx, 0.52, -0.45);
        seat.castShadow = true;
        pGrp.add(seat);
      }

      microGroup.add(pGrp);
      // 廊架 8.6m × 3.6m：按 3×2 网格布 6 个估算圆（r=0.95）覆盖整个休憩廊架占地
      const pCos = Math.cos(yaw);
      const pSin = Math.sin(yaw);
      for (const lx of [-2.8, 0, 2.8]) {
        for (const lz of [-0.85, 0.85]) {
          largeSolidCircles.push([px + pCos * lx + pSin * lz, pz - pSin * lx + pCos * lz, 0.95]);
        }
      }
      placed.push([px, pz]);
      pergolaCount += 1;
    }
  }

  // =========================================================================
  // 5) 广场与校园主干道沿线修剪几何绿篱花境（黄杨底绿 + 红叶石楠/金叶女贞冠层 + 花岗岩路缘花坛框）
  // =========================================================================
  const hedgeBeds = [];
  const nearJunction = (x, z, pad = 4.6) => junctions.some((jp) => Math.hypot(x - jp.x, z - jp.z) < (jp.r || 4.5) + pad);
  const canPlaceHedgeBed = (cx, cz, yaw, halfLen = 2.15) => {
    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);
    for (const s of [-halfLen, 0, halfLen]) {
      const tx = cx + dirX * s;
      const tz = cz + dirZ * s;
      if (!isStreetPropClear(tx, tz, 1.7) || pointNearAnyRoad(tx, tz, roads, 1.05) || nearTree(tx, tz, 2.9) || nearJunction(tx, tz, 4.4)) {
        return false;
      }
    }
    if (nearPlaced(cx, cz, 7.5)) return false;
    if (hedgeBeds.some((hb) => Math.hypot(hb.x - cx, hb.z - cz) < 8.2)) return false;
    return true;
  };

  // 沿校园主/次干道两侧直段绿带布置成组对称修剪花境（单组约 4.2m × 0.96m，严格避开路口/树冠/路面）
  for (const r of roads) {
    if (hedgeBeds.length >= 52) break;
    if ((r.等级 || '').startsWith('city_')) continue;
    const isPrimary = r.等级 === 'primary_campus' || r.等级 === 'secondary_campus';
    if (!isPrimary) continue;
    const hw = (r.宽度米 || 7) * 0.5;
    const pts = r.轮廓 || [];
    for (let i = 0; i < pts.length - 1 && hedgeBeds.length < 52; i += 1) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 22) continue;
      const nx = -dz / segLen;
      const nz = dx / segLen;
      const yaw = Math.atan2(dx, dz);
      for (let d = 11; d < segLen - 11 && hedgeBeds.length < 52; d += 19) {
        const bx = x1 + (dx * d) / segLen;
        const bz = z1 + (dz * d) / segLen;
        const side = (Math.floor(d / 19) + i) % 2 === 0 ? 1 : -1;
        const hx = bx + nx * (hw + 2.05) * side;
        const hz = bz + nz * (hw + 2.05) * side;
        if (!canPlaceHedgeBed(hx, hz, yaw, 2.15)) continue;
        hedgeBeds.push({ x: hx, z: hz, yaw, redTip: hedgeBeds.length % 2 === 0 });
      }
    }
  }

  // 广场外围直边补充修剪绿篱花境
  for (const plaza of data.广场 || []) {
    const ring = plaza.轮廓 || [];
    for (let i = 0; i < ring.length && hedgeBeds.length < 60; i += 1) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 16) continue;
      const yaw = Math.atan2(dx, dz);
      const hx = (x1 + x2) * 0.5;
      const hz = (z1 + z2) * 0.5;
      if (!canPlaceHedgeBed(hx, hz, yaw, 2.15)) continue;
      hedgeBeds.push({ x: hx, z: hz, yaw, redTip: hedgeBeds.length % 2 === 1 });
    }
  }

  if (hedgeBeds.length > 0) {
    const n = hedgeBeds.length;
    const hCurbGeo = new THREE.BoxGeometry(1.14, 0.20, 4.46);
    const hBaseGeo = new THREE.BoxGeometry(0.92, 0.46, 4.18);
    const hTopGeo = new THREE.BoxGeometry(0.74, 0.20, 3.92);
    const hCurbInst = new THREE.InstancedMesh(hCurbGeo, stonePlinthMat, n);
    const hBaseInst = new THREE.InstancedMesh(hBaseGeo, hedgeMat, n);
    hCurbInst.receiveShadow = true;
    hBaseInst.castShadow = true;
    hBaseInst.receiveShadow = true;

    const redList = hedgeBeds.filter((hb) => hb.redTip);
    const goldList = hedgeBeds.filter((hb) => !hb.redTip);
    const redInst = redList.length > 0 ? new THREE.InstancedMesh(hTopGeo, photiniaMat, redList.length) : null;
    const goldInst = goldList.length > 0 ? new THREE.InstancedMesh(hTopGeo, goldLeafMat, goldList.length) : null;
    if (redInst) { redInst.castShadow = true; redInst.receiveShadow = true; }
    if (goldInst) { goldInst.castShadow = true; goldInst.receiveShadow = true; }

    let ri = 0;
    let gi = 0;
    const redParentIndices = [];
    const goldParentIndices = [];
    hedgeBeds.forEach((hb, idx) => {
      dummy.rotation.set(0, hb.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(hb.x, 0.12, hb.z);
      dummy.updateMatrix();
      hCurbInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(hb.x, 0.42, hb.z);
      dummy.updateMatrix();
      hBaseInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(hb.x, 0.72, hb.z);
      dummy.updateMatrix();
      if (hb.redTip && redInst) {
        redInst.setMatrixAt(ri, dummy.matrix);
        redParentIndices.push(idx);
        ri += 1;
      } else if (!hb.redTip && goldInst) {
        goldInst.setMatrixAt(gi, dummy.matrix);
        goldParentIndices.push(idx);
        gi += 1;
      }
    });
    hCurbInst.instanceMatrix.needsUpdate = true;
    hBaseInst.instanceMatrix.needsUpdate = true;
    microGroup.add(hCurbInst, hBaseInst);
    scalable.push({ mesh: hCurbInst, full: n }, { mesh: hBaseInst, full: n });
    if (redInst) {
      redInst.instanceMatrix.needsUpdate = true;
      microGroup.add(redInst);
      scalable.push({ mesh: redInst, full: redList.length, parentMesh: hCurbInst, parentIndices: redParentIndices });
    }
    if (goldInst) {
      goldInst.instanceMatrix.needsUpdate = true;
      microGroup.add(goldInst);
      scalable.push({ mesh: goldInst, full: goldList.length, parentMesh: hCurbInst, parentIndices: goldParentIndices });
    }
  }

  let nightRatio = 1;
  let nightAuto = false;
  let presetNow = 'afternoon';
  function applyBulletinEmissive() {
    const base = (presetNow === 'dusk' || presetNow === 'dawn' || presetNow === 'apocalypse') ? 0.62 : 0.06;
    const factor = presetNow === 'dusk' && nightAuto ? (0.35 + 0.65 * nightRatio) : 1;
    bulletinMat.emissiveIntensity = base * factor;
  }

  return {
    getSolidCircles() {
      return largeSolidCircles.slice();
    },
    setLightingPreset(presetKey) {
      presetNow = presetKey;
      applyBulletinEmissive();
    },
    setNightLightRatio(ratio = 1, auto = false) {
      nightRatio = Math.max(0.05, Math.min(1, Number(ratio) || 1));
      nightAuto = Boolean(auto);
      applyBulletinEmissive();
    },
    setSeason(seasonKey = 'summer') {
      const sk = seasonKey === 'spring' || seasonKey === 'autumn' || seasonKey === 'winter' ? seasonKey : 'summer';
      if (sk === 'winter') {
        hedgeMat.color.set('#6e827b');
        photiniaMat.color.set('#735f64');
        goldLeafMat.color.set('#8c8d86');
      } else if (sk === 'autumn') {
        hedgeMat.color.set('#446036');
        photiniaMat.color.set('#843828');
        goldLeafMat.color.set('#bd9634');
        flowerPinkMat.color.set('#c46450');
        flowerGoldMat.color.set('#d8a638');
      } else if (sk === 'spring') {
        hedgeMat.color.set('#38743c');
        photiniaMat.color.set('#9c3442');
        goldLeafMat.color.set('#c8d244');
        flowerPinkMat.color.set('#e86c92');
        flowerGoldMat.color.set('#f2c84c');
      } else {
        hedgeMat.color.set('#346b3c');
        photiniaMat.color.set('#8f3136');
        goldLeafMat.color.set('#c49b3a');
        flowerPinkMat.color.set('#dc5b7d');
        flowerGoldMat.color.set('#ecc048');
      }
      for (const fl of flowerInsts) fl.visible = sk !== 'winter';
    },
    setQuality(tier) {
      const ratio = tier === 'low' ? 0.40 : tier === 'medium' ? 0.72 : 1.0;
      for (const item of scalable) {
        if (item.parentMesh && item.parentIndices) {
          const limit = item.parentMesh.count;
          let kept = 0;
          for (let i = 0; i < item.parentIndices.length; i += 1) {
            if (item.parentIndices[i] < limit) kept += 1;
            else break;
          }
          item.mesh.count = kept;
        } else {
          item.mesh.count = Math.max(1, Math.round(item.full * ratio));
        }
      }
    },
  };
}
