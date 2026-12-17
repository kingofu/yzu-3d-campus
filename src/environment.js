// 校园环境与人文景观模块：对照 参考资料/实景参考/ 照片精细还原：
// - 实景南门（浅灰花岗岩微弧门楼 + 金色“扬州大学”大字 + 两侧竖条窗与行人洞口，01/02号图）
// - 实景东门（江南白墙黛瓦古门 + 圆形漏窗 + 黑底金字校匾，03号图）
// - 实景敬文图书馆湖（满池荷叶荷花 + 深木色重檐飞檐水榭亭 + 汉白玉石栏杆桥，07号图）
// - 实景双头球形校园路灯（10号图）、园林石桌石凳（20号图）、水杉/法桐/银杏/垂柳树种（16/18/21号图）
// 严格遵守规矩：场景中绝不放置汽车或任何车辆，不放置地图装饰人物插画。
import * as THREE from 'three';
import {
  getBasketballTexture,
  getGroundTexture,
  getLawnTexture,
  getPlazaPBRMaps,
  getPlazaTexture,
  getRoadBumpMap,
  getRoadTexture,
  getRoofPBRMaps,
  getRoofTexture,
  getSignTexture,
  getSingleBasketballTexture,
  getSoccerTexture,
  getSoftGlowTexture,
  getStoneBumpMap,
  getStoneTexture,
  getTennisTexture,
  getTrackTexture,
  getWaterBumpTexture,
  getWetPuddleMaps,
} from './textures.js';
import { ringBounds, ringCenter } from './data.js';
import {
  buildAbstractSculptureMesh,
  buildAvenueMarker,
  buildCauldronMesh,
  buildMottoStoneMesh,
  buildStatueMesh,
} from './statues.js';

function shapeFromRing(ring) {
  const shape = new THREE.Shape();
  ring.forEach(([x, z], idx) => {
    if (idx === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

function smoothShapeFromRing(ring) {
  const pts = ring.map(([x, z]) => new THREE.Vector2(x, -z));
  const curve = new THREE.SplineCurve([...pts, pts[0]]);
  const sampled = curve.getPoints(Math.max(36, ring.length * 5));
  const shape = new THREE.Shape(sampled);
  shape.closePath();
  return shape;
}

function pointInPoly(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z)) {
      if (x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
  }
  return inside;
}

function distToSegment(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-4) return Math.hypot(px - x1, pz - z1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
}

// 1. 远景大地、校园绿地底盘与边界围墙
function addTerrainAndBoundary(group, data, bounds) {
  // 估算：外围大地覆盖校园四周各 900 米
  const outerGeo = new THREE.PlaneGeometry(bounds.width + 1800, bounds.depth + 1800);
  outerGeo.rotateX(-Math.PI / 2);
  const outerMat = new THREE.MeshStandardMaterial({
    map: getGroundTexture(),
    color: '#c9d7bd',
    roughness: 0.96,
  });
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  outerMesh.position.set(bounds.cx, -0.12, bounds.cz);
  outerMesh.receiveShadow = true;
  group.add(outerMesh);

  for (const item of data.校园边界) {
    const shape = shapeFromRing(item.轮廓);
    const campusGeo = new THREE.ShapeGeometry(shape);
    campusGeo.rotateX(-Math.PI / 2);
    const cPos = campusGeo.attributes.position;
    const cUv = campusGeo.attributes.uv;
    for (let i = 0; i < cPos.count; i += 1) {
      cUv.setXY(i, cPos.getX(i) / (36 * 28), cPos.getZ(i) / (36 * 28));
    }
    cUv.needsUpdate = true;
    const campusMat = new THREE.MeshStandardMaterial({ map: getGroundTexture(), color: '#dce8ce', roughness: 0.94 });
    const campusMesh = new THREE.Mesh(campusGeo, campusMat);
    campusMesh.position.y = 0.0;
    campusMesh.receiveShadow = true;
    group.add(campusMesh);

    // 校园边界绿篱与东侧白墙黛瓦景墙：使用 InstancedMesh 合批渲染并避让校门豁口
    const hedgeMat = new THREE.MeshStandardMaterial({ color: '#4d7c58', roughness: 0.92 });
    const eastWallMat = new THREE.MeshStandardMaterial({ color: '#f0eee8', roughness: 0.84 });
    const tileCapMat = new THREE.MeshStandardMaterial({ color: '#333b42', roughness: 0.78 });
    const hedgeSegs = [];
    const eastSegs = [];
    const ring = item.轮廓;
    for (let i = 0; i < ring.length; i += 1) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const totalLen = Math.hypot(x2 - x1, z2 - z1);
      if (totalLen < 1) continue;
      const steps = Math.max(1, Math.ceil(totalLen / 3.0));
      const segLen = totalLen / steps;
      const rotY = Math.atan2(x2 - x1, z2 - z1);

      for (let s = 0; s < steps; s += 1) {
        const t = (s + 0.5) / steps;
        const mx = x1 + (x2 - x1) * t;
        const mz = z1 + (z2 - z1) * t;
        const nearGate = (data.校门 || []).some(
          (g) => Math.hypot(mx - g.位置[0], mz - g.位置[1]) < g.宽度米 * 0.68 + 3.2
        );
        const inWater = (data.水系 || []).some((w) => pointInPoly(mx, mz, w.轮廓));
        if (nearGate || inWater) continue;

        const isEastWall = data.元信息?.校区id === 'shouxi' && mx > 250 && mz > -120 && mz < 170;
        (isEastWall ? eastSegs : hedgeSegs).push({ mx, mz, segLen, rotY });
      }
    }
    const wallDummy = new THREE.Object3D();
    if (hedgeSegs.length > 0) {
      const hedgeInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.85, 1.05, 1), hedgeMat, hedgeSegs.length);
      hedgeInst.castShadow = true;
      hedgeInst.receiveShadow = true;
      hedgeSegs.forEach((seg, idx) => {
        wallDummy.position.set(seg.mx, 0.5, seg.mz);
        wallDummy.rotation.set(0, seg.rotY, 0);
        wallDummy.scale.set(1, 1, seg.segLen + 0.1);
        wallDummy.updateMatrix();
        hedgeInst.setMatrixAt(idx, wallDummy.matrix);
      });
      hedgeInst.instanceMatrix.needsUpdate = true;
      group.add(hedgeInst);
    }
    if (eastSegs.length > 0) {
      const eastInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 2.2, 1), eastWallMat, eastSegs.length);
      eastInst.castShadow = true;
      eastInst.receiveShadow = true;
      const capInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.85, 0.25, 1), tileCapMat, eastSegs.length);
      eastSegs.forEach((seg, idx) => {
        wallDummy.position.set(seg.mx, 1.1, seg.mz);
        wallDummy.rotation.set(0, seg.rotY, 0);
        wallDummy.scale.set(1, 1, seg.segLen + 0.1);
        wallDummy.updateMatrix();
        eastInst.setMatrixAt(idx, wallDummy.matrix);

        wallDummy.position.set(seg.mx, 2.3, seg.mz);
        wallDummy.scale.set(1, 1, seg.segLen + 0.12);
        wallDummy.updateMatrix();
        capInst.setMatrixAt(idx, wallDummy.matrix);
      });
      eastInst.instanceMatrix.needsUpdate = true;
      capInst.instanceMatrix.needsUpdate = true;
      group.add(eastInst, capInst);
    }
  }
}

// 2. 校园广场与绿地草坪
function scalePlaneUV(geo, repeatX, repeatY) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * repeatX, uv.getY(i) * repeatY);
  }
  uv.needsUpdate = true;
}

function addPlazasAndGreens(group, data, wettableList = null) {
  const plazaTex = getPlazaTexture();
  const plazaPbr = getPlazaPBRMaps();
  const lawnTex = getLawnTexture();
  const lotTex = getRoadTexture('secondary');
  const lotBump = getRoadBumpMap('secondary');
  const sharedPlazaMat = new THREE.MeshStandardMaterial({
    map: plazaTex,
    bumpMap: plazaPbr.bumpMap,
    bumpScale: 0.045,
    roughnessMap: plazaPbr.roughnessMap,
    roughness: 0.9,
    envMapIntensity: 0.6,
  });
  if (wettableList) {
    wettableList.push({
      mat: sharedPlazaMat,
      kind: 'plaza',
      dryBump: plazaPbr.bumpMap,
      dryRough: plazaPbr.roughnessMap,
      dryBumpScale: 0.045,
      dryRoughness: 0.9,
    });
  }

  for (const plaza of data.广场 || []) {
    const geo = new THREE.ShapeGeometry(shapeFromRing(plaza.轮廓));
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i += 1) {
      uv.setXY(i, pos.getX(i) / 6, pos.getZ(i) / 6);
    }
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(geo, sharedPlazaMat);
    mesh.position.y = 0.095;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  for (const green of data.绿地 || []) {
    const isForest = green.类型 === 'forest' || green.类型 === 'garden';
    const geo = new THREE.ShapeGeometry(shapeFromRing(green.轮廓));
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i += 1) {
      uv.setXY(i, pos.getX(i) / 14, pos.getZ(i) / 14);
    }
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        map: lawnTex,
        color: isForest ? '#b8d6ae' : '#cbe4bf',
        roughness: 0.95,
      })
    );
    mesh.position.y = 0.05;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // 数据驱动地面停车场（严格零车辆）
  for (const lotItem of data.停车场 || []) {
    const [px, pz] = lotItem.位置;
    const [pw, pd] = lotItem.尺寸 || [24, 12];
    const rot = lotItem.旋转 || 0;
    const padGroup = new THREE.Group();
    padGroup.position.set(px, 0.11, pz);
    padGroup.rotation.y = rot;
    const padGeo = new THREE.PlaneGeometry(pw, pd);
    padGeo.rotateX(-Math.PI / 2);
    scalePlaneUV(padGeo, pw / 8, pd / 12);
    const padMat = new THREE.MeshStandardMaterial({
      map: lotTex,
      bumpMap: lotBump,
      bumpScale: 0.04,
      color: '#dfe2e4',
      roughness: 0.88,
      envMapIntensity: 0.55,
    });
    const padMesh = new THREE.Mesh(padGeo, padMat);
    if (wettableList) {
      wettableList.push({
        mat: padMat,
        kind: 'road',
        dryColor: '#dfe2e4',
        dryBump: lotBump,
        dryRough: null,
        dryBumpScale: 0.04,
        dryRoughness: 0.88,
      });
    }
    padMesh.receiveShadow = true;
    padGroup.add(padMesh);
    if (lotItem.划线) {
      const lineMat = new THREE.MeshBasicMaterial({ color: '#f4f6f7', transparent: true, opacity: 0.8 });
      for (let sx = -pw * 0.4; sx <= pw * 0.4; sx += 5.0) {
        const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.16, Math.min(4.2, pd * 0.35)), lineMat);
        tick.rotation.x = -Math.PI / 2;
        tick.position.set(sx, 0.02, -pd * 0.28);
        padGroup.add(tick);
      }
    }
    group.add(padGroup);
  }

  // 数据驱动对称中轴迎宾广场
  const kerbMat = new THREE.MeshStandardMaterial({ color: '#e8e5dc', roughness: 0.75 });
  const lawnMat = new THREE.MeshStandardMaterial({ map: lawnTex, color: '#cfe4bf', roughness: 0.92 });
  const lawnSideMat = new THREE.MeshStandardMaterial({ color: '#5b944c', roughness: 0.92 });
  const plazaMat = sharedPlazaMat;

  for (const ax of data.中轴广场 || []) {
    const axisGroup = new THREE.Group();
    axisGroup.name = ax.名称 || '中轴广场';
    axisGroup.position.set(ax.中心[0], 0, ax.中心[1]);
    axisGroup.rotation.y = ax.旋转弧度 || 0;

    if (ax.基底) {
      const [bw, bd, bz] = ax.基底;
      const axisBaseGeo = new THREE.PlaneGeometry(bw, bd).rotateX(-Math.PI / 2);
      scalePlaneUV(axisBaseGeo, bw / 6, bd / 6);
      const axisBase = new THREE.Mesh(axisBaseGeo, plazaMat);
      axisBase.position.set(0, 0.09, bz);
      axisBase.receiveShadow = true;
      axisGroup.add(axisBase);
    }
    if (ax.大道) {
      const [pw, pLen, pz] = ax.大道;
      const promGeo = new THREE.PlaneGeometry(pw, pLen).rotateX(-Math.PI / 2);
      scalePlaneUV(promGeo, pw / 6, pLen / 6);
      const promenade = new THREE.Mesh(promGeo, plazaMat);
      promenade.position.set(0, 0.17, pz);
      promenade.receiveShadow = true;
      axisGroup.add(promenade);
    }
    if (ax.对称草坪) {
      const { 间距, 宽, 长, 中心z } = ax.对称草坪;
      for (const side of [-1, 1]) {
        const lx = side * 间距;
        const curb = new THREE.Mesh(new THREE.BoxGeometry(宽 + 0.65, 0.24, 长 + 0.65), kerbMat);
        curb.position.set(lx, 0.14, 中心z);
        curb.receiveShadow = true;
        const turfGeo = new THREE.PlaneGeometry(宽, 长).rotateX(-Math.PI / 2);
        scalePlaneUV(turfGeo, 宽 / 10, 长 / 10);
        const turfTop = new THREE.Mesh(turfGeo, lawnMat);
        turfTop.position.set(lx, 0.285, 中心z);
        turfTop.receiveShadow = true;
        const turfEdge = new THREE.Mesh(new THREE.BoxGeometry(宽, 0.18, 长), lawnSideMat);
        turfEdge.position.set(lx, 0.19, 中心z);
        axisGroup.add(curb, turfEdge, turfTop);
      }
    }
    group.add(axisGroup);
  }

  // 数据驱动紫藤/木质花架长廊（共享模板几何体降低 GPU 开销）
  const timberMat = new THREE.MeshStandardMaterial({ color: '#6b4c3b', roughness: 0.82 });
  const wisteriaMat = new THREE.MeshStandardMaterial({ color: '#8e6bb5', roughness: 0.85 });
  const vineLeafMat = new THREE.MeshStandardMaterial({ color: '#4c864e', roughness: 0.88 });
  const pergPostGeo = new THREE.BoxGeometry(0.24, 3.2, 0.24);
  const pergCrossGeo = new THREE.BoxGeometry(4.4, 0.2, 0.22);
  const pergCanopyGeo = new THREE.BoxGeometry(4.2, 0.45, 3.8);
  const pergBloomGeo = new THREE.ConeGeometry(0.32, 0.85, 6);
  pergBloomGeo.rotateX(Math.PI);
  for (const lm of data.地标 || []) {
    if (lm.类型 !== 'pergola' || !lm.位置) continue;
    const pergola = new THREE.Group();
    pergola.position.set(lm.位置[0], 0, lm.位置[1]);
    pergola.rotation.y = lm.旋转 ?? -0.58;
    const pLen = lm.长度 || 28;
    const halfSegs = Math.max(2, Math.round(pLen / 8.4));
    for (let i = -halfSegs; i <= halfSegs; i += 1) {
      const pz = i * 4.2;
      for (const px of [-1.8, 1.8]) {
        const post = new THREE.Mesh(pergPostGeo, timberMat);
        post.position.set(px, 1.6, pz);
        post.castShadow = true;
        pergola.add(post);
      }
      const crossBeam = new THREE.Mesh(pergCrossGeo, timberMat);
      crossBeam.position.set(0, 3.25, pz);
      pergola.add(crossBeam);

      const canopy = new THREE.Mesh(pergCanopyGeo, vineLeafMat);
      canopy.position.set(0, 3.55, pz);
      canopy.castShadow = true;
      pergola.add(canopy);
      for (const fx of [-1.2, 0, 1.2]) {
        const bloom = new THREE.Mesh(pergBloomGeo, wisteriaMat);
        bloom.position.set(fx, 2.95, pz + (fx * 0.4));
        pergola.add(bloom);
      }
    }
    for (const px of [-1.8, 1.8]) {
      const longBeam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, pLen), timberMat);
      longBeam.position.set(px, 3.15, 0);
      pergola.add(longBeam);
    }
    group.add(pergola);
  }
}

// 2.5 地下停车场出入口（严格按官方 GIS 轮廓在 008教学楼东侧与西北侧还原浅蓝弧形玻璃雨棚与下沉通道，绝不放车辆）
function addUndergroundGarages(group, data, pickables) {
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#c6c9cb', roughness: 0.85 });
  const rampMat = new THREE.MeshStandardMaterial({ color: '#4c5258', roughness: 0.92 });
  const darkTunnelMat = new THREE.MeshStandardMaterial({ color: '#1b2024', roughness: 0.95 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#e8eef2', roughness: 0.35, metalness: 0.55 });
  const glassCanopyMat = new THREE.MeshPhysicalMaterial({
    color: '#7cd0e8',
    emissive: '#22657a',
    emissiveIntensity: 0.16,
    roughness: 0.14,
    metalness: 0.1,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });

  for (const garage of data.地下车库出入口 || []) {
    const ring = garage.轮廓;
    const b = ringBounds(ring);
    // 计算主方向（沿最长边布置坡道与弧形雨棚）
    let longest = 0;
    let angle = 0;
    for (let i = 0; i < ring.length; i += 1) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const d = Math.hypot(x2 - x1, z2 - z1);
      if (d > longest) {
        longest = d;
        angle = Math.atan2(z2 - z1, x2 - x1);
      }
    }
    const len = Math.max(16, Math.min(34, Math.max(b.width, b.depth)));
    const wid = Math.max(7.5, Math.min(12, Math.min(b.width, b.depth)));

    const gObj = new THREE.Group();
    gObj.position.set(b.cx, 0, b.cz);
    gObj.rotation.y = -angle;

    // 地面混凝土外框与两侧挡土矮墙
    const apron = new THREE.Mesh(new THREE.BoxGeometry(len + 1.5, 0.16, wid + 1.5), concreteMat);
    apron.position.y = 0.08;
    apron.receiveShadow = true;
    gObj.add(apron);

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(len, 1.15, 0.55), concreteMat);
      wall.position.set(0, 0.62, side * (wid * 0.46));
      wall.castShadow = true;
      wall.receiveShadow = true;
      gObj.add(wall);
    }

    // 倾斜下沉通道与带混凝土门楣的地下入口洞口
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(len * 0.92, 0.18, wid * 0.82), rampMat);
    ramp.position.set(-len * 0.04, 0.06, 0);
    ramp.rotation.z = 0.075;
    ramp.receiveShadow = true;
    const portal = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.9, wid * 0.78), darkTunnelMat);
    portal.position.set(-len * 0.44, 0.95, 0);
    const portalLintel = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, wid * 0.94), concreteMat);
    portalLintel.position.set(-len * 0.44, 2.15, 0);
    gObj.add(ramp, portal, portalLintel);

    // 标志性浅蓝半透明弧形玻璃雨棚 + 白色钢拱肋（满幅对称覆盖全部拱肋，对照官方 2.5D 地图）
    const canopyGeo = new THREE.CylinderGeometry(wid * 0.50, wid * 0.50, len * 0.88, 20, 1, true, 0, Math.PI);
    canopyGeo.rotateZ(Math.PI / 2);
    canopyGeo.rotateX(-Math.PI / 2);
    canopyGeo.scale(1, 0.44, 1);
    const canopy = new THREE.Mesh(canopyGeo, glassCanopyMat);
    canopy.position.set(0, 2.35, 0);
    canopy.castShadow = true;
    gObj.add(canopy);

    for (let r = -2; r <= 2; r += 1) {
      const rx = (r / 2) * (len * 0.4);
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.3, 8), steelMat);
        post.position.set(rx, 1.35, side * (wid * 0.46));
        gObj.add(post);
      }
      const rib = new THREE.Mesh(new THREE.TorusGeometry(wid * 0.5, 0.1, 6, 16, Math.PI), steelMat);
      rib.scale.set(1, 0.44, 1);
      rib.rotation.y = Math.PI / 2;
      rib.position.set(rx, 2.35, 0);
      gObj.add(rib);
    }

    canopy.userData.pickMeta = {
      kind: 'garage',
      id: garage.OSMid,
      name: garage.名称,
      category: '教学办公',
      source: garage.数据来源,
      description: garage.简介,
      center: { x: b.cx, y: 2.5, z: b.cz },
      topY: 5.5,
      span: len + 8,
    };
    pickables.push(canopy);
    group.add(gObj);
  }
}

// 3. 连续无重叠带状道路系统 + 错层高度与路口平滑沥青垫片（消除交叉路口共面 Z-fighting 闪烁，绝无车辆）
function buildRoadRibbonGeo(rawPts, width) {
  const pts = [];
  for (const p of rawPts) {
    if (!pts.length || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) >= 0.4) {
      pts.push(p);
    }
  }
  if (pts.length < 2) return null;

  const segDirs = [];
  const segLens = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const dx = pts[i + 1][0] - pts[i][0];
    const dz = pts[i + 1][1] - pts[i][1];
    const len = Math.hypot(dx, dz) || 1;
    segDirs.push([dx / len, dz / len]);
    segLens.push(len);
  }

  const hw = width * 0.5;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let accumLen = 0;

  for (let i = 0; i < pts.length; i += 1) {
    if (i > 0) accumLen += segLens[i - 1];
    let nx;
    let nz;
    let scale = 1;
    if (i === 0) {
      nx = -segDirs[0][1];
      nz = segDirs[0][0];
    } else if (i === pts.length - 1) {
      const last = segDirs[segDirs.length - 1];
      nx = -last[1];
      nz = last[0];
    } else {
      const n0x = -segDirs[i - 1][1];
      const n0z = segDirs[i - 1][0];
      const n1x = -segDirs[i][1];
      const n1z = segDirs[i][0];
      const avgX = n0x + n1x;
      const avgZ = n0z + n1z;
      const avgLen = Math.hypot(avgX, avgZ);
      if (avgLen > 1e-4) {
        nx = avgX / avgLen;
        nz = avgZ / avgLen;
        const dot = nx * n1x + nz * n1z;
        scale = 1 / Math.max(0.45, dot);
      } else {
        nx = n1x;
        nz = n1z;
      }
    }

    const offset = hw * scale;
    const lx = pts[i][0] - nx * offset;
    const lz = pts[i][1] - nz * offset;
    const rx = pts[i][0] + nx * offset;
    const rz = pts[i][1] + nz * offset;
    const vCoord = accumLen / 14;

    positions.push(lx, 0, lz, rx, 0, rz);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, vCoord, 1, vCoord);

    if (i > 0) {
      const base = (i - 1) * 2;
      indices.push(base, base + 1, base + 3, base, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function segmentIntersectionOrTouch(a1, a2, b1, b2) {
  const dax = a2[0] - a1[0];
  const daz = a2[1] - a1[1];
  const dbx = b2[0] - b1[0];
  const dbz = b2[1] - b1[1];
  const denom = dax * dbz - daz * dbx;
  if (Math.abs(denom) > 1e-4) {
    const s = ((b1[0] - a1[0]) * dbz - (b1[1] - a1[1]) * dbx) / denom;
    const u = ((b1[0] - a1[0]) * daz - (b1[1] - a1[1]) * dax) / denom;
    if (s >= -0.02 && s <= 1.02 && u >= -0.02 && u <= 1.02) {
      return [a1[0] + s * dax, a1[1] + s * daz];
    }
  }
  for (const pt of [a1, a2]) {
    if (distToSegment(pt[0], pt[1], b1[0], b1[1], b2[0], b2[1]) < 1.2) return pt;
  }
  for (const pt of [b1, b2]) {
    if (distToSegment(pt[0], pt[1], a1[0], a1[1], a2[0], a2[1]) < 1.2) return pt;
  }
  return null;
}

function addRoads(group, data, wettableList = null) {
  const roadGroup = new THREE.Group();
  roadGroup.name = '校园路网';
  group.add(roadGroup);

  const asphaltBump = getRoadBumpMap('main');
  const footBump = getRoadBumpMap('footway');
  const roadMats = {
    city: new THREE.MeshStandardMaterial({ map: getRoadTexture('city'), bumpMap: asphaltBump, bumpScale: 0.045, roughness: 0.9, envMapIntensity: 0.55 }),
    main: new THREE.MeshStandardMaterial({ map: getRoadTexture('main'), bumpMap: asphaltBump, bumpScale: 0.045, roughness: 0.9, envMapIntensity: 0.55 }),
    secondary: new THREE.MeshStandardMaterial({ map: getRoadTexture('secondary'), bumpMap: asphaltBump, bumpScale: 0.045, roughness: 0.9, envMapIntensity: 0.55 }),
    footway: new THREE.MeshStandardMaterial({ map: getRoadTexture('footway'), bumpMap: footBump, bumpScale: 0.04, roughness: 0.9, envMapIntensity: 0.55 }),
    junction: new THREE.MeshStandardMaterial({ map: getRoadTexture('junction'), bumpMap: asphaltBump, bumpScale: 0.045, roughness: 0.9, envMapIntensity: 0.55 }),
    city_junction: new THREE.MeshStandardMaterial({ map: getRoadTexture('city_junction'), bumpMap: asphaltBump, bumpScale: 0.045, roughness: 0.9, envMapIntensity: 0.55 }),
  };
  if (wettableList) {
    for (const [k, mat] of Object.entries(roadMats)) {
      wettableList.push({
        mat,
        kind: k === 'footway' ? 'plaza' : 'road',
        dryBump: k === 'footway' ? footBump : asphaltBump,
        dryRough: null,
        dryBumpScale: k === 'footway' ? 0.04 : 0.045,
        dryRoughness: 0.9,
      });
    }
  }

  // 按等级分档并在同级内部微阶递增 y 高度（2.8mm 级差），彻底消灭交叉口共面 Z-fighting
  const gradeBaseY = { city: 0.034, secondary: 0.102, main: 0.128, footway: 0.154 };
  const gradeCounts = { city: 0, secondary: 0, main: 0, footway: 0 };
  const builtRoads = [];

  for (const road of data.道路 || []) {
    const pts = road.轮廓;
    if (!pts || pts.length < 2) continue;
    const grade = road.等级 || 'service';
    const isCity = grade.startsWith('city_');
    const isFoot = grade === 'footway' || grade === 'path' || grade === 'pedestrian';
    const isMain = grade === 'primary_campus';
    const kind = isCity ? 'city' : isFoot ? 'footway' : isMain ? 'main' : 'secondary';
    const width = road.宽度米 || 7;

    const idxInGrade = gradeCounts[kind];
    gradeCounts[kind] += 1;
    const y = gradeBaseY[kind] + idxInGrade * 0.0028;

    const geo = buildRoadRibbonGeo(pts, width);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, roadMats[kind]);
    mesh.position.y = y;
    mesh.renderOrder = Math.round(y * 1000);
    mesh.receiveShadow = true;
    roadGroup.add(mesh);

    builtRoads.push({ pts, kind, width, y });
  }

  // 在主/次/市政道路交叉口与 T 字交汇处收集去重并铺设无虚线沥青过渡圆垫，消除标线交叠
  const junctions = [];
  for (let i = 0; i < builtRoads.length; i += 1) {
    const rA = builtRoads[i];
    if (rA.kind === 'footway') continue;
    for (let j = i + 1; j < builtRoads.length; j += 1) {
      const rB = builtRoads[j];
      if (rB.kind === 'footway') continue;
      for (let sa = 0; sa < rA.pts.length - 1; sa += 1) {
        for (let sb = 0; sb < rB.pts.length - 1; sb += 1) {
          const hit = segmentIntersectionOrTouch(rA.pts[sa], rA.pts[sa + 1], rB.pts[sb], rB.pts[sb + 1]);
          if (!hit) continue;
          const padR = Math.max(rA.width, rB.width) * 0.48;
          const padY = Math.max(rA.y, rB.y) + 0.0035;
          const isCityJunc = rA.kind === 'city' && rB.kind === 'city';
          const existing = junctions.find((jp) => Math.hypot(jp.x - hit[0], jp.z - hit[1]) < 5.0);
          if (existing) {
            existing.r = Math.max(existing.r, padR);
            existing.y = Math.max(existing.y, padY);
            if (!isCityJunc) existing.isCity = false;
          } else {
            junctions.push({ x: hit[0], z: hit[1], r: padR, y: padY, isCity: isCityJunc });
          }
        }
      }
    }
  }

  for (const jp of junctions) {
    const padGeo = new THREE.CircleGeometry(jp.r, 20);
    padGeo.rotateX(-Math.PI / 2);
    const posAttr = padGeo.attributes.position;
    const uvAttr = padGeo.attributes.uv;
    for (let k = 0; k < posAttr.count; k += 1) {
      uvAttr.setXY(k, posAttr.getX(k) / 8 + 0.5, posAttr.getZ(k) / 8 + 0.5);
    }
    const padMesh = new THREE.Mesh(padGeo, roadMats[jp.isCity ? 'city_junction' : 'junction']);
    padMesh.position.set(jp.x, jp.y, jp.z);
    padMesh.renderOrder = Math.round(jp.y * 1000);
    padMesh.receiveShadow = true;
    roadGroup.add(padMesh);
  }
  return { junctions };
}

// 4. 三大水系 + 实景荷花池 + 江南重檐飞角水榭亭与汉白玉石栏杆桥（对照 07/18号实景图）
function addWatersAndPavilion(group, data, pickables) {
  const waterBump = getWaterBumpTexture();
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#2c8fa8',
    emissive: '#0e3642',
    emissiveIntensity: 0.12,
    roughness: 0.11,
    metalness: 0.14,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.9,
    bumpMap: waterBump,
    bumpScale: 0.22,
    transparent: true,
    opacity: 0.92,
  });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#c4bca9', roughness: 0.88 });
  const bedMat = new THREE.MeshStandardMaterial({ color: '#1b4e5e', roughness: 0.95 });

  const campusName = data.元信息?.校区名称 || '';
  const lotusTargets = [];

  for (const water of data.水系 || []) {
    const smoothShape = smoothShapeFromRing(water.轮廓);
    if (water.类型 === 'lotus_lake' || water.名称 === '半塘' || water.名称 === '荷花池') {
      lotusTargets.push(water);
    }

    // 校外护城河与小景观池使用更干净的浅石边，三大校内湖加宽柔石驳岸
    const isOuter = water.类型 === 'outer_river';
    if (!isOuter) {
      const rimGeo = new THREE.ExtrudeGeometry(smoothShape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelSize: water.类型 === 'pool' ? 0.8 : 1.5,
        bevelThickness: 0.08,
        bevelSegments: 2,
      });
      rimGeo.rotateX(-Math.PI / 2);
      const rimMesh = new THREE.Mesh(rimGeo, rimMat);
      rimMesh.position.y = -0.02;
      rimMesh.receiveShadow = true;
      group.add(rimMesh);
    }

    const bedGeo = new THREE.ShapeGeometry(smoothShape);
    bedGeo.rotateX(-Math.PI / 2);
    const bedMesh = new THREE.Mesh(bedGeo, bedMat);
    bedMesh.position.y = isOuter ? 0.12 : 0.30;
    group.add(bedMesh);

    const surfaceGeo = new THREE.ShapeGeometry(smoothShape);
    surfaceGeo.rotateX(-Math.PI / 2);
    const pos = surfaceGeo.attributes.position;
    const uv = surfaceGeo.attributes.uv;
    for (let i = 0; i < pos.count; i += 1) {
      uv.setXY(i, pos.getX(i) / 24, pos.getZ(i) / 24);
    }
    const surfaceMesh = new THREE.Mesh(surfaceGeo, waterMat);
    surfaceMesh.position.y = isOuter ? 0.22 : 0.38;
    surfaceMesh.receiveShadow = true;

    const c = ringCenter(water.轮廓);
    surfaceMesh.userData.pickMeta = {
      kind: 'water',
      id: `water/${water.名称}`,
      name: water.名称,
      category: '校门水景',
      major: Boolean(water.核心地标),
      source: water.数据来源 || '平面图补全（估算）',
      photo: water.实景图 || '',
      description: water.简介 || `扬州大学${campusName}景观水体。`,
      center: { x: c.x, y: 1, z: c.z },
      topY: 4,
      span: 50,
    };
    pickables.push(surfaceMesh);
    group.add(surfaceMesh);
  }

  for (const targetLake of lotusTargets) {
    const b = ringBounds(targetLake.轮廓);
    const pads = [];
    let s = targetLake.名称 === '半塘' ? 24680 : 13579;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const attempts = targetLake.名称 === '半塘' ? 220 : 120;
    for (let i = 0; i < attempts; i += 1) {
      const px = b.minX + 2.5 + rnd() * Math.max(1, b.width - 5);
      const pz = b.minZ + 2.5 + rnd() * Math.max(1, b.depth - 5);
      if (pointInPoly(px, pz, targetLake.轮廓) && (targetLake.名称 === '半塘' || px < b.cx + 4)) {
        pads.push({ x: px, z: pz, r: 0.42 + rnd() * 0.52, flower: rnd() > 0.82 });
      }
    }
    if (pads.length > 0) {
      const padGeo = new THREE.CylinderGeometry(1, 1, 0.05, 10);
      const padMat = new THREE.MeshStandardMaterial({ roughness: 0.78 });
      const padInst = new THREE.InstancedMesh(padGeo, padMat, pads.length);
      const flowerPositions = pads.filter((p) => p.flower);
      const flowerGeo = new THREE.ConeGeometry(0.28, 0.36, 6);
      flowerGeo.rotateX(Math.PI);
      const flowerMat = new THREE.MeshStandardMaterial({ color: '#f3a4b8', roughness: 0.6 });
      const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, Math.max(1, flowerPositions.length));

      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      pads.forEach((p, idx) => {
        dummy.position.set(p.x, 0.42, p.z);
        dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
        dummy.scale.set(p.r, 1, p.r * 0.92);
        dummy.updateMatrix();
        padInst.setMatrixAt(idx, dummy.matrix);
        col.set(idx % 2 === 0 ? '#4d8a4b' : '#5e9c56');
        padInst.setColorAt(idx, col);
      });
      flowerPositions.forEach((p, idx) => {
        dummy.position.set(p.x, 0.62, p.z);
        dummy.rotation.set(0, idx, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        flowerInst.setMatrixAt(idx, dummy.matrix);
      });
      padInst.instanceMatrix.needsUpdate = true;
      padInst.instanceColor.needsUpdate = true;
      flowerInst.instanceMatrix.needsUpdate = true;
      group.add(padInst, flowerInst);
    }
  }

  const roofPbr = getRoofPBRMaps();
  const marbleMat = new THREE.MeshStandardMaterial({ color: '#ecebe6', roughness: 0.65 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#422c24', roughness: 0.72 });
  const slateRoofMat = new THREE.MeshStandardMaterial({
    map: getRoofTexture('#2f373f'),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.08,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.84,
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#e2ba58', roughness: 0.3, metalness: 0.72, envMapIntensity: 1.25 });

  function createRectPyramidRoof(radius, height, sx, sz, material) {
    const geo = new THREE.ConeGeometry(radius, height, 4);
    geo.rotateY(Math.PI / 4);
    const mesh = new THREE.Mesh(geo, material);
    mesh.scale.set(sx, 1, sz);
    mesh.castShadow = true;
    return mesh;
  }

  // 1) 官方实测坐标：透红亭（东门半塘荷花池畔深木色重檐水榭亭 + 汉白玉石栏杆桥，对照 透红亭_01.jpg）
  const touhong = (data.地标 || []).find((l) => l.类型 === 'pavilion_touhong');
  if (touhong) {
    const [px, pz] = touhong.位置;
    const pavX = px - 8.2;
    const pavZ = pz + 6.5;
    const pav = new THREE.Group();
    pav.position.set(pavX, 0.2, pavZ);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.55, 6.0), marbleMat);
    deck.position.y = 0.75;
    deck.castShadow = true;
    deck.receiveShadow = true;
    pav.add(deck);

    for (const sx of [-3.5, 0, 3.5]) {
      for (const sz of [-2.2, 2.2]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.0, 0.6), marbleMat);
        pier.position.set(sx, 0.2, sz);
        pav.add(pier);
      }
    }
    for (const cx of [-3.6, -1.2, 1.2, 3.6]) {
      for (const cz of [-2.2, 2.2]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 3.5, 10), darkWoodMat);
        col.position.set(cx, 2.75, cz);
        col.castShadow = true;
        pav.add(col);
      }
    }
    for (const [rw, rd, rx, rz] of [
      [7.4, 0.18, 0, -2.2],
      [7.4, 0.18, 0, 2.2],
      [0.18, 4.4, -3.6, 0],
    ]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.82, rd), darkWoodMat);
      rail.position.set(rx, 1.42, rz);
      pav.add(rail);
    }

    // 汉白玉石栏杆引桥连接半塘内侧东岸（不越出校园景墙）
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.42, 2.6), marbleMat);
    bridgeDeck.position.set(5.4, 0.72, 0);
    bridgeDeck.receiveShadow = true;
    pav.add(bridgeDeck);
    for (const bz of [-1.18, 1.18]) {
      const railBar = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.85, 0.18), marbleMat);
      railBar.position.set(5.4, 1.35, bz);
      railBar.castShadow = true;
      pav.add(railBar);
      for (const bx of [4.0, 5.4, 6.8]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.05, 0.24), marbleMat);
        post.position.set(bx, 1.44, bz);
        pav.add(post);
      }
    }

    const lowerRoof = createRectPyramidRoof(6.4, 1.6, 1.22, 0.88, slateRoofMat);
    lowerRoof.position.y = 5.05;
    pav.add(lowerRoof);

    const upperRoof = createRectPyramidRoof(4.1, 1.65, 1.18, 0.86, slateRoofMat);
    upperRoof.position.y = 6.45;
    pav.add(upperRoof);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const tip = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.16, 0.42), slateRoofMat);
        tip.position.set(sx * 5.2, 4.55, sz * 3.7);
        tip.rotation.z = sx * 0.28;
        tip.rotation.x = -sz * 0.22;
        pav.add(tip);
      }
    }

    deck.userData.pickMeta = {
      kind: 'landmark',
      id: 'landmark/touhong',
      name: touhong.名称,
      category: '校门水景',
      major: Boolean(touhong.核心地标),
      journal: Boolean(touhong.手账收录),
      source: '扬州大学官方电子地图坐标 + 实景还原（估算）',
      photo: touhong.实景图 || '',
      description: touhong.简介,
      center: { x: pavX, y: 3, z: pavZ },
      topY: 8.8,
      span: 24,
    };
    pickables.push(deck);
    group.add(pav);
  }

  // 2) 官方实测坐标：仰师亭（敬文图书馆湖北岸传统六角飞檐亭，对照 仰师亭_01.jpg，估算高 7.2 米）
  const yangshi = (data.地标 || []).find((l) => l.类型 === 'pavilion_yangshi');
  if (yangshi) {
    const [yx, yz] = yangshi.位置;
    const yPav = new THREE.Group();
    yPav.position.set(yx, 0.15, yz);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.0, 0.75, 6), marbleMat);
    base.position.y = 0.38;
    base.castShadow = true;
    base.receiveShadow = true;
    yPav.add(base);

    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.2, 8), darkWoodMat);
      col.position.set(Math.cos(a) * 2.55, 2.35, Math.sin(a) * 2.55);
      col.castShadow = true;
      yPav.add(col);
    }

    const eave1 = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.55, 6), slateRoofMat);
    eave1.position.y = 4.65;
    eave1.castShadow = true;
    yPav.add(eave1);

    const eave2 = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.65, 6), slateRoofMat);
    eave2.position.y = 6.0;
    eave2.castShadow = true;
    yPav.add(eave2);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), goldMat);
    finial.position.y = 7.0;
    yPav.add(finial);

    base.userData.pickMeta = {
      kind: 'landmark',
      id: 'landmark/yangshi',
      name: yangshi.名称,
      category: '校门水景',
      major: Boolean(yangshi.核心地标),
      journal: Boolean(yangshi.手账收录),
      source: '扬州大学官方电子地图坐标 + 实景还原（估算）',
      photo: yangshi.实景图 || '',
      description: yangshi.简介,
      center: { x: yx, y: 3, z: yz },
      topY: 8.2,
      span: 20,
    };
    pickables.push(base);
    group.add(yPav);
  }

  return { waterBump, waterMat };
}

// 计算任意多边形的最小外接旋转矩形（返回中心 cx/cz、长轴单位向量 majorX/majorZ、旋转角 rotY 与长宽）
function computePolyOBB(ring) {
  let best = null;
  const n = ring.length;
  for (let i = 0; i < n; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % n];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const L = Math.hypot(dx, dz);
    if (L < 1e-4) continue;
    const ux = dx / L;
    const uz = dz / L;
    const vx = -uz;
    const vz = ux;
    let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
    for (const [px, pz] of ring) {
      const u = px * ux + pz * uz;
      const v = px * vx + pz * vz;
      if (u < uMin) uMin = u;
      if (u > uMax) uMax = u;
      if (v < vMin) vMin = v;
      if (v > vMax) vMax = v;
    }
    const area = (uMax - uMin) * (vMax - vMin);
    if (!best || area < best.area) {
      best = { area, ux, uz, vx, vz, uMin, uMax, vMin, vMax };
    }
  }
  if (!best) return { cx: 0, cz: 0, majorLen: 20, minorLen: 20, majorX: 0, majorZ: 1, minorX: 1, minorZ: 0, rotY: 0 };
  let { ux: majorX, uz: majorZ, vx: minorX, vz: minorZ, uMin, uMax, vMin, vMax } = best;
  let majorLen = uMax - uMin;
  let minorLen = vMax - vMin;
  const uMid = (uMin + uMax) * 0.5;
  const vMid = (vMin + vMax) * 0.5;
  const cx = uMid * majorX + vMid * minorX;
  const cz = uMid * majorZ + vMid * minorZ;
  if (majorLen < minorLen) {
    [majorX, majorZ, minorX, minorZ] = [minorX, minorZ, -majorX, -majorZ];
    [majorLen, minorLen] = [minorLen, majorLen];
  }
  // 使 local +Z 轴对齐 (majorX, majorZ)：rotatedZ = (sin(rotY), 0, cos(rotY))
  const rotY = Math.atan2(majorX, majorZ);
  return { cx, cz, majorLen, minorLen, majorX, majorZ, minorX, minorZ, rotY };
}

function solveCourtGrid(minorSpan, majorSpan, targetAspect) {
  let best = { nx: 1, nz: 1, rotQuarter: false, cellW: minorSpan, cellD: majorSpan, score: Infinity };
  for (const rotQuarter of [false, true]) {
    for (let nx = 1; nx <= 4; nx += 1) {
      for (let nz = 1; nz <= 4; nz += 1) {
        const cw = minorSpan / nx;
        const cd = majorSpan / nz;
        const courtLen = rotQuarter ? cw : cd;
        const courtWid = rotQuarter ? cd : cw;
        if (courtLen < 19 || courtWid < 10) continue;
        const aspect = courtLen / courtWid;
        const score = Math.abs(aspect - targetAspect) + (courtLen > 42 ? (courtLen - 42) * 0.04 : 0);
        if (score < best.score) best = { nx, nz, rotQuarter, cellW: cw, cellD: cd, score };
      }
    }
  }
  return best;
}

// 5. 运动场设施（田径场跑道、足球场草坪与球门、自适应朝向篮球场群与网球场群）
function addSportsFacilities(group, data, pickables) {
  const campusName = data.元信息?.校区名称 || '';
  const trackMat = new THREE.MeshStandardMaterial({ map: getTrackTexture(), roughness: 0.88 });
  const trackInnerMat = new THREE.MeshStandardMaterial({ color: '#d4745d', roughness: 0.9 });
  const tennisBaseMat = new THREE.MeshStandardMaterial({ color: '#3b7b5e', roughness: 0.88 });
  const poleMat = new THREE.MeshStandardMaterial({ color: '#f2f5f7', roughness: 0.4, metalness: 0.3 });

  for (const item of data.运动场 || []) {
    const b = ringBounds(item.轮廓);
    const obb = computePolyOBB(item.轮廓);
    const shape = shapeFromRing(item.轮廓);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const sPos = geo.attributes.position;
    const sUv = geo.attributes.uv;
    for (let i = 0; i < sPos.count; i += 1) {
      const dx = sPos.getX(i) - obb.cx;
      const dz = sPos.getZ(i) - obb.cz;
      const u = dx * obb.minorX + dz * obb.minorZ;
      const v = dx * obb.majorX + dz * obb.majorZ;
      sUv.setXY(i, u / 14, v / 14);
    }
    sUv.needsUpdate = true;

    let mesh;
    if (item.类型 === 'track_official') {
      // 田径场塑胶跑道 + 严格沿 OBB 主轴对齐的绿茵足球场与球门
      mesh = new THREE.Mesh(geo, trackMat);
      mesh.position.y = 0.11;
      const pts = item.轮廓.map(([x, z]) => new THREE.Vector3(x, 0.16, z));
      const line = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.72 })
      );
      group.add(line);

      const pitchMinor = Math.min(58, obb.minorLen * 0.56);
      const pitchMajor = Math.min(112, obb.majorLen * 0.67);
      const pitchGroup = new THREE.Group();
      pitchGroup.position.set(obb.cx, 0.15, obb.cz);
      pitchGroup.rotation.y = obb.rotY;

      const pitchGeo = new THREE.PlaneGeometry(pitchMinor, pitchMajor).rotateX(-Math.PI / 2);
      const pitch = new THREE.Mesh(pitchGeo, new THREE.MeshStandardMaterial({ map: getSoccerTexture(), roughness: 0.9 }));
      pitch.receiveShadow = true;
      pitchGroup.add(pitch);

      for (const side of [-1, 1]) {
        const gz = side * (pitchMajor * 0.44);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.16, 0.16), poleMat);
        bar.position.set(0, 2.4, gz);
        pitchGroup.add(bar);
        for (const px of [-3.65, 3.65]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8), poleMat);
          post.position.set(px, 1.2, gz);
          pitchGroup.add(post);
        }
      }
      group.add(pitchGroup);
    } else if (item.类型 === 'track') {
      mesh = new THREE.Mesh(geo, trackMat);
      mesh.position.y = 0.11;
      const pts = item.轮廓.map(([x, z]) => new THREE.Vector3(x, 0.16, z));
      const line = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.72 })
      );
      group.add(line);
    } else if (item.类型 === 'track_inner') {
      mesh = new THREE.Mesh(geo, trackInnerMat);
      mesh.position.y = 0.125;
    } else if (item.类型 === 'soccer_field') {
      const planeGeo = new THREE.PlaneGeometry(obb.minorLen * 0.88, obb.majorLen * 0.88).rotateX(-Math.PI / 2);
      mesh = new THREE.Mesh(planeGeo, new THREE.MeshStandardMaterial({ map: getSoccerTexture(), roughness: 0.9 }));
      mesh.position.set(obb.cx, 0.16, obb.cz);
      mesh.rotation.y = obb.rotY;
    } else if (item.类型 === 'basketball') {
      mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#538a62', roughness: 0.88 }));
      mesh.position.y = 0.12;
      const isShouxiL = data.元信息?.校区id === 'shouxi' && item.轮廓.length === 6;
      if (isShouxiL) {
        const courtTex = getBasketballTexture();
        const mainOverlay = new THREE.Mesh(
          new THREE.PlaneGeometry(68, 56).rotateX(-Math.PI / 2),
          new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.85 })
        );
        mainOverlay.position.set(-94, 0.16, 26);
        mainOverlay.rotation.y = 0.09;
        mainOverlay.receiveShadow = true;
        group.add(mainOverlay);

        const southOverlay = new THREE.Mesh(
          new THREE.PlaneGeometry(38, 34).rotateX(-Math.PI / 2),
          new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.85 })
        );
        southOverlay.position.set(-74, 0.16, 76);
        southOverlay.rotation.y = 0.09;
        southOverlay.receiveShadow = true;
        group.add(southOverlay);

        const hoopGroup = new THREE.Group();
        hoopGroup.position.set(-94, 0.16, 26);
        hoopGroup.rotation.y = 0.09;
        for (const ox of [-17, 17]) {
          for (const side of [-1, 1]) {
            const hx = ox + side * 14.5;
            const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.4, 8), poleMat);
            stand.position.set(hx, 1.7, 0);
            stand.castShadow = true;
            const board = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 1.9), poleMat);
            board.position.set(hx - side * 0.7, 3.2, 0);
            hoopGroup.add(stand, board);
          }
        }
        group.add(hoopGroup);
      } else {
        const singleTex = getSingleBasketballTexture();
        const courtMat = new THREE.MeshStandardMaterial({ map: singleTex, roughness: 0.85 });
        const minorSpan = obb.minorLen * 0.90;
        const majorSpan = obb.majorLen * 0.90;
        const grid = solveCourtGrid(minorSpan, majorSpan, 1.85);
        const courtGroup = new THREE.Group();
        courtGroup.position.set(obb.cx, 0.16, obb.cz);
        courtGroup.rotation.y = obb.rotY;

        for (let ix = 0; ix < grid.nx; ix += 1) {
          for (let iz = 0; iz < grid.nz; iz += 1) {
            const cx = -minorSpan * 0.5 + (ix + 0.5) * grid.cellW;
            const cz = -majorSpan * 0.5 + (iz + 0.5) * grid.cellD;
            const pW = grid.rotQuarter ? grid.cellD * 0.94 : grid.cellW * 0.94;
            const pD = grid.rotQuarter ? grid.cellW * 0.94 : grid.cellD * 0.94;
            const tile = new THREE.Mesh(new THREE.PlaneGeometry(pW, pD).rotateX(-Math.PI / 2), courtMat);
            tile.position.set(cx, 0, cz);
            if (grid.rotQuarter) tile.rotation.y = Math.PI / 2;
            tile.receiveShadow = true;
            courtGroup.add(tile);

            for (const side of [-1, 1]) {
              const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.2, 6), poleMat);
              const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.05, 0.12), poleMat);
              const offset = side * (pD * 0.45);
              if (grid.rotQuarter) {
                stand.position.set(cx + offset, 1.6, cz);
                board.rotation.y = Math.PI / 2;
                board.position.set(cx + offset - side * 0.5, 3.05, cz);
              } else {
                stand.position.set(cx, 1.6, cz + offset);
                board.position.set(cx, 3.05, cz + offset - side * 0.5);
              }
              courtGroup.add(stand, board);
            }
          }
        }
        group.add(courtGroup);
      }
    } else {
      mesh = new THREE.Mesh(geo, tennisBaseMat);
      mesh.position.y = 0.13;
      const tennisTex = getTennisTexture();
      const courtMat = new THREE.MeshStandardMaterial({ map: tennisTex, roughness: 0.85 });
      const minorSpan = obb.minorLen * 0.90;
      const majorSpan = obb.majorLen * 0.90;
      const grid = solveCourtGrid(minorSpan, majorSpan, 2.05);
      const tennisGroup = new THREE.Group();
      tennisGroup.position.set(obb.cx, 0.16, obb.cz);
      tennisGroup.rotation.y = obb.rotY;

      for (let ix = 0; ix < grid.nx; ix += 1) {
        for (let iz = 0; iz < grid.nz; iz += 1) {
          const cx = -minorSpan * 0.5 + (ix + 0.5) * grid.cellW;
          const cz = -majorSpan * 0.5 + (iz + 0.5) * grid.cellD;
          const pW = grid.rotQuarter ? grid.cellD * 0.94 : grid.cellW * 0.94;
          const pD = grid.rotQuarter ? grid.cellW * 0.94 : grid.cellD * 0.94;
          const tile = new THREE.Mesh(new THREE.PlaneGeometry(pW, pD).rotateX(-Math.PI / 2), courtMat);
          tile.position.set(cx, 0, cz);
          if (grid.rotQuarter) tile.rotation.y = Math.PI / 2;
          tile.receiveShadow = true;
          tennisGroup.add(tile);

          const net = new THREE.Mesh(
            new THREE.BoxGeometry(pW * 0.78, 1.0, 0.14),
            new THREE.MeshStandardMaterial({ color: '#eef4f5', roughness: 0.8 })
          );
          net.position.set(cx, 0.55, cz);
          if (grid.rotQuarter) net.rotation.y = Math.PI / 2;
          tennisGroup.add(net);
        }
      }
      group.add(tennisGroup);
    }

    mesh.receiveShadow = true;
    if (item.名称) {
      mesh.userData.pickMeta = {
        kind: 'sport',
        id: item.OSMid,
        name: item.名称,
        category: '运动休闲',
        major: Boolean(item.核心地标),
        source: item.数据来源 || '官方轮廓',
        description: `扬州大学${campusName}${item.名称}，师生日常体育锻炼与赛事活动场地。`,
        center: { x: b.cx, y: 1, z: b.cz },
        topY: 4,
        span: Math.max(b.width, b.depth),
      };
      pickables.push(mesh);
    }
    group.add(mesh);
  }
}

// 6. 四座校门：按实景照片分别精细建造南门（花岗岩微弧门楼）、东门（白墙黛瓦漏窗古门）与西门/西二门（绝无车辆）
function addGates(group, data, pickables) {
  const stoneBump = getStoneBumpMap();
  const roofPbr = getRoofPBRMaps();
  const graniteMat = new THREE.MeshStandardMaterial({ map: getStoneTexture('#d5d6d2'), bumpMap: stoneBump, bumpScale: 0.055, roughness: 0.78 });
  const graniteTrimMat = new THREE.MeshStandardMaterial({ color: '#adb1b0', roughness: 0.76 });
  const darkGlassMat = new THREE.MeshStandardMaterial({ color: '#22303c', roughness: 0.14, metalness: 0.35, envMapIntensity: 1.65 });
  const whiteWallMat = new THREE.MeshStandardMaterial({ color: '#f2f0ea', roughness: 0.82 });
  const blackTileMat = new THREE.MeshStandardMaterial({
    map: getRoofTexture('#2c333a'),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.08,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.82,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#3b2b25', roughness: 0.75 });

  for (const gate of data.校门 || []) {
    const [gx, gz] = gate.位置;
    const gGroup = new THREE.Group();
    gGroup.position.set(gx, 0, gz);
    gGroup.rotation.y = (-(gate.朝向度 || 0) * Math.PI) / 180;

    let pickMesh = null;
    const h = gate.高度米 || 7.5;
    const w = gate.宽度米 || 18;

    if (gate.类型 === 'main_gate') {
      // === 实景南门（严格对照 01_南门_正立面全景.jpg、02_南门_轴线透视.jpg 与 001南大门传达室.jpg） ===
      // 估算：中跨净宽 17 米畅通无阻，左右浅灰花岗岩门楼各宽 5.4 米、高 9.6 米，外侧附对称低矮传达室翼墙与黑铁栅栏
      const span = 17.0;
      const pierW = 5.4;
      const pierD = 3.2;
      const pierH = 9.6;
      const ironMat = new THREE.MeshStandardMaterial({ color: '#2b3238', roughness: 0.45, metalness: 0.65 });
      const boothRoofMat = new THREE.MeshStandardMaterial({ color: '#7e3a32', roughness: 0.72 });

      for (const side of [-1, 1]) {
        const px = side * (span / 2 + pierW / 2);
        // 门楼基座线脚
        const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(pierW + 0.45, 0.7, pierD + 0.45), graniteTrimMat);
        baseTrim.position.set(px, 0.35, 0);
        gGroup.add(baseTrim);

        // 左右门柱（中间留出宽 2.2m×高 3.6m 畅通行人通道）
        const innerLeg = new THREE.Mesh(new THREE.BoxGeometry(1.7, pierH, pierD), graniteMat);
        innerLeg.position.set(px - side * 1.85, pierH / 2, 0);
        innerLeg.castShadow = true;
        innerLeg.receiveShadow = true;

        const outerLeg = new THREE.Mesh(new THREE.BoxGeometry(1.5, pierH, pierD), graniteMat);
        outerLeg.position.set(px + side * 1.95, pierH / 2, 0);
        outerLeg.castShadow = true;
        outerLeg.receiveShadow = true;

        const upperBlock = new THREE.Mesh(new THREE.BoxGeometry(2.3, pierH - 3.6, pierD), graniteMat);
        upperBlock.position.set(px + side * 0.05, 3.6 + (pierH - 3.6) / 2, 0);
        upperBlock.castShadow = true;

        // 竖条黑玻璃窗（对照 01/02号图门墩立面）
        for (const fz of [-1, 1]) {
          const stripWin = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 3.8), darkGlassMat);
          stripWin.position.set(px + side * 0.05, 6.2, fz * (pierD / 2 + 0.03));
          if (fz < 0) stripWin.rotation.y = Math.PI;
          gGroup.add(stripWin);
        }

        // 顶部阶梯压顶
        const cap = new THREE.Mesh(new THREE.BoxGeometry(pierW + 0.55, 0.55, pierD + 0.55), graniteTrimMat);
        cap.position.set(px, pierH + 0.25, 0);
        cap.castShadow = true;
        gGroup.add(innerLeg, outerLeg, upperBlock, cap);

        // 外侧对称低矮门卫传达室与花岗岩基座铁艺围栏（位于主门墩外侧，绝不侵占门洞！）
        const wingX = side * (span / 2 + pierW + 4.8);
        const wingWall = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.6, 3.0), graniteMat);
        wingWall.position.set(wingX, 1.8, -0.2);
        wingWall.castShadow = true;
        wingWall.receiveShadow = true;
        const wingRoof = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.35, 3.4), graniteTrimMat);
        wingRoof.position.set(wingX, 3.72, -0.2);
        const wingWin = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.45), darkGlassMat);
        wingWin.position.set(wingX, 2.05, 1.33);
        gGroup.add(wingWall, wingRoof, wingWin);

        // 最外侧铁艺栅栏衔接校园围界
        const fenceX = side * (span / 2 + pierW + 13.0);
        const fenceBase = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.85, 0.55), graniteMat);
        fenceBase.position.set(fenceX, 0.42, 0);
        const fenceTop = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.1, 0.1), ironMat);
        fenceTop.position.set(fenceX, 2.15, 0);
        gGroup.add(fenceBase, fenceTop);
        for (let b = -3.2; b <= 3.2; b += 0.64) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, 0.06), ironMat);
          bar.position.set(fenceX + b, 1.5, 0);
          gGroup.add(bar);
        }
      }

      // 中央微弧形花岗岩门额主梁（使用 Shape 精确挤出底部优雅浅弧）
      const archShape = new THREE.Shape();
      const halfSpan = span / 2 + 1.2;
      archShape.moveTo(-halfSpan, 6.1);
      archShape.quadraticCurveTo(0, 7.5, halfSpan, 6.1);
      archShape.lineTo(halfSpan, 9.8);
      archShape.lineTo(halfSpan * 0.72, 9.8);
      archShape.lineTo(halfSpan * 0.65, 10.6);
      archShape.lineTo(-halfSpan * 0.65, 10.6);
      archShape.lineTo(-halfSpan * 0.72, 9.8);
      archShape.lineTo(-halfSpan, 9.8);
      archShape.closePath();

      const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 2.3, bevelEnabled: false });
      archGeo.translate(0, 0, -1.15);
      const archBeam = new THREE.Mesh(archGeo, graniteMat);
      archBeam.castShadow = true;
      archBeam.receiveShadow = true;
      gGroup.add(archBeam);
      pickMesh = archBeam;

      // 门额顶部水平线脚
      const crownTrim = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 1.38, 0.36, 2.75), graniteTrimMat);
      crownTrim.position.set(0, 10.75, 0);
      crownTrim.castShadow = true;
      gGroup.add(crownTrim);

      // 双面金色书法“扬州大学”大字直接镶嵌于浅灰花岗岩门额中央（对照 01/02号图）
      const goldTextTex = getSignTexture(gate.题字 || '扬州大学', 'granite_gold');
      const goldTextMat = new THREE.MeshStandardMaterial({
        map: goldTextTex,
        transparent: true,
        roughness: 0.32,
        metalness: 0.45,
      });
      for (const side of [-1, 1]) {
        const textMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 2.5), goldTextMat);
        textMesh.position.set(0, 8.75, side * 1.19);
        if (side < 0) textMesh.rotation.y = Math.PI;
        gGroup.add(textMesh);
      }
    } else if (gate.类型 === 'east_gate') {
      // === 实景东门（严格对照 03_东门_白墙黛瓦古门近景.jpg） ===
      // 江南白墙黛瓦传统门楼 + 圆形漏窗 + 黑木双开门 + 黑底金字“扬州大学”牌匾
      const doorW = 4.6;
      const wallH = 4.2;

      // 左右白墙与圆形月亮漏窗
      for (const side of [-1, 1]) {
        const wx = side * (doorW / 2 + 3.2);
        const wall = new THREE.Mesh(new THREE.BoxGeometry(6.4, wallH, 0.7), whiteWallMat);
        wall.position.set(wx, wallH / 2, 0);
        wall.castShadow = true;
        wall.receiveShadow = true;
        const wallRoof = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.35, 1.35), blackTileMat);
        wallRoof.position.set(wx, wallH + 0.18, 0);
        wallRoof.castShadow = true;
        gGroup.add(wall, wallRoof);

        // 圆形漏窗装饰（白墙上的深色圆洞环，对照 03号图）
        for (const fz of [-1, 1]) {
          const moonHole = new THREE.Mesh(new THREE.CircleGeometry(0.85, 20), darkGlassMat);
          moonHole.position.set(wx - side * 1.1, 2.35, fz * 0.37);
          if (fz < 0) moonHole.rotation.y = Math.PI;
          const moonRim = new THREE.Mesh(new THREE.RingGeometry(0.82, 0.96, 20), blackTileMat);
          moonRim.position.set(wx - side * 1.1, 2.35, fz * 0.38);
          if (fz < 0) moonRim.rotation.y = Math.PI;
          gGroup.add(moonHole, moonRim);
        }
      }

      // 门楼立柱、黑木门槛与双坡黛瓦翘角屋顶
      for (const px of [-doorW / 2 - 0.3, doorW / 2 + 0.3]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5.6, 1.25), whiteWallMat);
        col.position.set(px, 2.8, 0);
        col.castShadow = true;
        gGroup.add(col);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW + 1.8, 1.65, 1.3), whiteWallMat);
      lintel.position.set(0, 4.9, 0);
      lintel.castShadow = true;
      gGroup.add(lintel);
      pickMesh = lintel;

      const gateEaveGeo = new THREE.ConeGeometry(4.6, 1.8, 4);
      gateEaveGeo.rotateY(Math.PI / 4);
      const gateEave = new THREE.Mesh(gateEaveGeo, blackTileMat);
      gateEave.scale.set(1.25, 1, 0.65);
      gateEave.position.set(0, 6.55, 0);
      gateEave.castShadow = true;
      gGroup.add(gateEave);

      // 黑木门扇半开造型（对照 03号图深色木门）
      for (const side of [-1, 1]) {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.15, 3.6, 0.14), darkWoodMat);
        leaf.position.set(side * (doorW / 2 - 0.35), 1.8, -0.45);
        leaf.rotation.y = side * 0.9;
        gGroup.add(leaf);
      }

      // 黑底金字“扬州大学”牌匾（对照 03号图，清晰悬挂于门额内外两侧且不被飞檐遮挡）
      const plaqueTex = getSignTexture(gate.题字 || '扬州大学', 'black_gold');
      const plaqueMat = new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.38 });
      for (const side of [-1, 1]) {
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.2), plaqueMat);
        plaque.position.set(0, 4.88, side * 0.72);
        if (side < 0) plaque.rotation.y = Math.PI;
        gGroup.add(plaque);
      }
    } else if (gate.类型 === 'plaza_sign_gate') {
      // === 敞开式现代景墙/挑檐传达室校门（无跨路高大拱梁，支持 gate.镜像 左右互换） ===
      const styleMode = gate.门房样式 || 'sloped_canopy';
      const dir = gate.镜像 ? -1 : 1;
      const driveW = Math.max(12, Math.min(20, w * 0.54));
      const boothMat = new THREE.MeshStandardMaterial({ color: '#dcd6ca', roughness: 0.78 });
      const metalMat = new THREE.MeshStandardMaterial({ color: '#b4bcc2', roughness: 0.35, metalness: 0.55 });
      const signWallMat = new THREE.MeshStandardMaterial({ color: gate.景墙色 || '#5c332e', roughness: 0.72 });
      const redTrimMat = new THREE.MeshStandardMaterial({ color: '#9c4b40', roughness: 0.7 });
      const ironMat = new THREE.MeshStandardMaterial({ color: '#39434b', roughness: 0.5, metalness: 0.5 });

      // 门房传达室（默认在左侧 -X，镜像时在右侧 +X）
      const bx = -dir * (driveW * 0.5 + 3.6);
      const bW = 6.8;
      const bD = 4.2;
      const bH = 3.5;
      const booth = new THREE.Mesh(new THREE.BoxGeometry(bW, bH, bD), boothMat);
      booth.position.set(bx, bH / 2, -0.8);
      booth.castShadow = true;
      booth.receiveShadow = true;
      gGroup.add(booth);

      const boothWin = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.5), darkGlassMat);
      boothWin.position.set(bx, 1.9, bD * 0.5 - 0.77);
      gGroup.add(boothWin);

      if (styleMode === 'sloped_canopy') {
        // 向前上方倾斜的挑檐金属雨棚 + 两根银灰圆柱（严格对照 001北门传达室_01.jpg / 02.jpg）
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(bW + 1.4, 0.38, bD + 2.8), metalMat);
        canopy.position.set(bx + dir * 0.5, bH + 0.55, 0.15);
        canopy.rotation.x = -0.11;
        canopy.castShadow = true;
        gGroup.add(canopy);
        for (const pz of [-0.6, 1.8]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, bH + 0.85, 12), metalMat);
          col.position.set(bx + dir * (bW * 0.5 + 0.5), (bH + 0.85) / 2, pz);
          col.castShadow = true;
          gGroup.add(col);
        }
      } else if (styleMode === 'curved_booth') {
        // 弧形门房挑檐 + 红棕边线 + 道路中央小岗亭（对照 006北门传达室（左右）_01.jpg）
        const bay = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, bH - 0.2, 16, 1, false, 0, Math.PI), darkGlassMat);
        bay.rotation.y = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        bay.position.set(bx + dir * (bW * 0.5 - 0.2), (bH - 0.2) / 2, -0.4);
        const roofRim = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.9, 0.55, 18), redTrimMat);
        roofRim.position.set(bx + dir * (bW * 0.45), bH + 0.28, -0.4);
        const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 2.2), whiteWallMat);
        kiosk.position.set(dir * 0.4, 1.4, -0.5);
        const kioskTop = new THREE.Mesh(new THREE.ConeGeometry(2.0, 0.8, 4), redTrimMat);
        kioskTop.rotation.y = Math.PI / 4;
        kioskTop.position.set(dir * 0.4, 3.15, -0.5);
        gGroup.add(bay, roofRim, kiosk, kioskTop);
      } else {
        // 平顶厚实门房 + 门侧分段方形花岗岩门墩（对照江阳北 001南门传达室_01.jpg / 扬子津 46_东门_360.jpg）
        const flatRoof = new THREE.Mesh(new THREE.BoxGeometry(bW + 1.2, 0.45, bD + 1.2), graniteTrimMat);
        flatRoof.position.set(bx, bH + 0.22, -0.6);
        flatRoof.castShadow = true;
        const pier = new THREE.Mesh(new THREE.BoxGeometry(2.4, 4.9, 2.4), graniteMat);
        pier.position.set(dir * (driveW * 0.5 + 1.5), 2.45, 0);
        pier.castShadow = true;
        const pierCap = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.38, 2.8), graniteTrimMat);
        pierCap.position.set(dir * (driveW * 0.5 + 1.5), 5.05, 0);
        gGroup.add(flatRoof, pier, pierCap);
      }

      // 独立校名石碑景墙（默认在右侧 +X，镜像时在左侧 -X）
      const sx = dir * (driveW * 0.5 + (styleMode === 'pier_booth' ? 6.8 : 4.5));
      const wallBase = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.42, 1.1), graniteTrimMat);
      wallBase.position.set(sx, 0.21, 0.2);
      const signWall = new THREE.Mesh(new THREE.BoxGeometry(8.0, 2.45, 0.72), signWallMat);
      signWall.position.set(sx, 1.62, 0.2);
      signWall.castShadow = true;
      signWall.receiveShadow = true;
      gGroup.add(wallBase, signWall);
      pickMesh = signWall;

      const labelStr = gate.副标题 ? `${gate.题字 || '扬州大学'}|${gate.副标题}` : (gate.题字 || '扬州大学');
      const wallSignTex = getSignTexture(labelStr, 'sign_wall_maroon');
      const wallSignMat = new THREE.MeshStandardMaterial({ map: wallSignTex, roughness: 0.4 });
      for (const side of [-1, 1]) {
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), wallSignMat);
        plaque.position.set(sx, 1.68, 0.2 + side * 0.39);
        if (side < 0) plaque.rotation.y = Math.PI;
        gGroup.add(plaque);
      }

      // 敞开道路一侧收敛的伸缩围栏小段
      const gateFence = new THREE.Mesh(new THREE.BoxGeometry(driveW * 0.42, 1.15, 0.22), ironMat);
      gateFence.position.set(dir * driveW * 0.26, 0.58, 0);
      gGroup.add(gateFence);
    } else if (gate.类型 === 'twin_booth_gate') {
      // === 敞开式单/双侧门卫平房校门（支持 gate.镜像 左右互换） ===
      const dir = gate.镜像 ? -1 : 1;
      const driveW = Math.max(10, Math.min(18, w * 0.58));
      const isRed = gate.屋顶色 === 'red';
      const roofMat = new THREE.MeshStandardMaterial({ color: isRed ? '#a8473c' : '#cbd2d6', roughness: 0.72 });
      const greenEaveMat = new THREE.MeshStandardMaterial({ color: '#275c4a', roughness: 0.76 });
      const boothSides = gate.单侧 ? [-dir] : [-1, 1];

      for (const side of boothSides) {
        const bx = side * (driveW * 0.5 + 3.4);
        const body = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.2, 4.2), whiteWallMat);
        body.position.set(bx, 1.6, -0.4);
        body.castShadow = true;
        body.receiveShadow = true;
        const win = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.35), darkGlassMat);
        win.position.set(bx, 1.75, 1.73);
        const frieze = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.42, 4.4), isRed ? greenEaveMat : graniteTrimMat);
        frieze.position.set(bx, 3.25, -0.4);
        gGroup.add(body, win, frieze);
        if (side === boothSides[0]) pickMesh = body;

        if (isRed) {
          const hipGeo = new THREE.ConeGeometry(4.5, 1.35, 4);
          hipGeo.rotateY(Math.PI / 4);
          const roof = new THREE.Mesh(hipGeo, roofMat);
          roof.scale.set(1.05, 1, 0.78);
          roof.position.set(bx, 4.1, -0.4);
          roof.castShadow = true;
          gGroup.add(roof);
        } else {
          const flat = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.35, 4.8), roofMat);
          flat.position.set(bx, 3.55, -0.4);
          flat.castShadow = true;
          gGroup.add(flat);
        }
      }

      if (gate.带中亭) {
        const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.7, 2.2), whiteWallMat);
        kiosk.position.set(0, 1.35, -0.5);
        const kRoof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 0.85, 4), roofMat);
        kRoof.rotation.y = Math.PI / 4;
        kRoof.position.set(0, 3.12, -0.5);
        gGroup.add(kiosk, kRoof);
      }

      if (gate.带碑柱 || gate.单侧) {
        const px = dir * (driveW * 0.5 + 1.4);
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.4, 1.1), whiteWallMat);
        pillar.position.set(px, 1.7, 0.2);
        pillar.castShadow = true;
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), graniteTrimMat);
        cap.position.set(px, 3.7, 0.2);
        gGroup.add(pillar, cap);
        if (!pickMesh) pickMesh = pillar;

        const signTex = getSignTexture(gate.题字 || '扬州大学', 'vertical_gold');
        const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 });
        for (const side of [-1, 1]) {
          const plq = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 2.45), signMat);
          plq.position.set(px, 1.75, 0.2 + side * 0.58);
          if (side < 0) plq.rotation.y = Math.PI;
          gGroup.add(plq);
        }
      }
    } else {
      // 西门 / 西二门（带横梁门架）
      for (const px of [-w * 0.44, w * 0.44]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(1.5, h, 1.6), graniteMat);
        col.position.set(px, h / 2, 0);
        col.castShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 2.2), graniteTrimMat);
        cap.position.set(px, h + 0.2, 0);
        gGroup.add(col, cap);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 1.5, 1.4), graniteMat);
      beam.position.set(0, h * 0.76, 0);
      beam.castShadow = true;
      gGroup.add(beam);
      pickMesh = beam;

      const plaqueTex = getSignTexture(gate.题字 || gate.名称, 'side_gate');
      const plaqueMat = new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.45 });
      for (const side of [-1, 1]) {
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 1.35), plaqueMat);
        plaque.position.set(0, h * 0.76, side * 0.74);
        if (side < 0) plaque.rotation.y = Math.PI;
        gGroup.add(plaque);
      }
    }

    if (pickMesh) {
      pickMesh.userData.pickMeta = {
        kind: 'gate',
        id: `gate/${gate.名称}`,
        name: gate.名称,
        category: '校门水景',
        major: Boolean(gate.核心地标),
        journal: Boolean(gate.手账收录),
        source: '官方定位 + 实景照片还原（估算）',
        photo: gate.实景图 || '',
        description: gate.简介,
        center: { x: gx, y: h * 0.5, z: gz },
        topY: h + 3,
        span: w + 10,
      };
      pickables.push(pickMesh);
    }
    group.add(gGroup);
  }
}

// 7. 特色打卡点、长明灯教室与教超·菜鸟驿站立体标识
function addSpecialLandmarks(group, data, pickables) {
  const animatedMarkers = [];

  for (const item of data.地标 || []) {
    if (item.类型 && item.类型.startsWith('pavilion')) continue;
    if (item.类型 === 'statue') {
      const [sx, sz] = item.位置;
      const { group: stGroup, pickMesh, topY, frontYaw } = buildStatueMesh(item);
      pickMesh.userData.pickMeta = {
        kind: 'landmark',
        id: `statue/${item.名称}`,
        name: item.名称,
        category: '图书馆与地标',
        major: Boolean(item.核心地标),
        journal: Boolean(item.手账收录),
        source: '扬州大学官方电子地图雕塑点位',
        photo: item.实景图 || '',
        description: item.简介,
        center: { x: sx, y: topY * 0.45, z: sz },
        topY,
        span: 14,
        focusDist: 9.5,
        focusHeight: Math.max(3.6, topY * 0.62 + 1.4),
        frontYaw,
      };
      pickables.push(pickMesh);
      group.add(stGroup);
      continue;
    }
    if (item.类型 === 'cauldron') {
      const [cx, cz] = item.位置;
      const { group: cGroup, pickMesh, topY, frontYaw } = buildCauldronMesh(item);
      pickMesh.userData.pickMeta = {
        kind: 'landmark',
        id: `cauldron/${item.名称}`,
        name: item.名称,
        category: '图书馆与地标',
        eggAction: 'cauldron',
        major: Boolean(item.核心地标),
        journal: Boolean(item.手账收录),
        source: '扬州大学官方地标铜鼎',
        photo: item.实景图 || '',
        description: item.简介,
        center: { x: cx, y: 2.0, z: cz },
        topY,
        span: 14,
        focusDist: 10.5,
        focusHeight: 4.8,
        frontYaw,
      };
      pickables.push(pickMesh);
      group.add(cGroup);
      continue;
    }
    if (item.类型 === 'motto_stone') {
      const [mx, mz] = item.位置;
      const { group: mGroup, pickMesh, topY, frontYaw } = buildMottoStoneMesh(item);
      pickMesh.userData.pickMeta = {
        kind: 'landmark',
        id: `landmark/${item.名称}`,
        name: item.名称,
        category: '图书馆与地标',
        major: Boolean(item.核心地标),
        journal: Boolean(item.手账收录),
        source: '扬州大学官方电子地图校训石',
        photo: item.实景图 || '',
        description: item.简介,
        center: { x: mx, y: 1.4, z: mz },
        topY,
        span: 14,
        focusDist: 11.0,
        focusHeight: 3.8,
        frontYaw,
      };
      pickables.push(pickMesh);
      group.add(mGroup);
      continue;
    }
    if (item.类型 === 'avenue') {
      const [ax, az] = item.位置;
      const { group: aGroup, pickMesh, topY } = buildAvenueMarker(item);
      pickMesh.userData.pickMeta = {
        kind: 'landmark',
        id: `landmark/${item.名称}`,
        name: item.名称,
        category: '图书馆与地标',
        major: Boolean(item.核心地标),
        journal: Boolean(item.手账收录),
        source: '扬州大学官方景观轴线',
        photo: item.实景图 || '',
        description: item.简介,
        center: { x: ax, y: 1.2, z: az },
        topY,
        span: 24,
      };
      pickables.push(pickMesh);
      group.add(aGroup);
      continue;
    }
    if (item.类型 === 'abstract_sculpture') {
      const [sx, sz] = item.位置;
      const { group: abGroup, pickMesh, topY, frontYaw } = buildAbstractSculptureMesh(item);
      pickMesh.userData.pickMeta = {
        kind: 'landmark',
        id: `statue/${item.名称}`,
        name: item.名称,
        category: '图书馆与地标',
        major: Boolean(item.核心地标),
        journal: Boolean(item.手账收录),
        source: '扬州大学官方360全景雕塑参考',
        photo: item.实景图 || '',
        description: item.简介,
        center: { x: sx, y: 3.2, z: sz },
        topY,
        span: 18,
        focusDist: 14.5,
        focusHeight: 6.2,
        frontYaw,
      };
      pickables.push(pickMesh);
      group.add(abGroup);
      continue;
    }
    if (item.类型 === 'farmland') {
      const [fx, fz] = item.位置;
      const fGroup = new THREE.Group();
      fGroup.position.set(fx, 0.08, fz);
      const soilMat = new THREE.MeshStandardMaterial({ color: '#6b4f38', roughness: 0.96 });
      const cropMat = new THREE.MeshStandardMaterial({ color: '#66a84f', roughness: 0.86 });
      const plot = new THREE.Mesh(new THREE.BoxGeometry(22, 0.2, 14), soilMat);
      plot.receiveShadow = true;
      fGroup.add(plot);
      for (let r = -5; r <= 5; r += 2.5) {
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(20, 0.45, 0.9), cropMat);
        ridge.position.set(0, 0.25, r);
        fGroup.add(ridge);
      }
      plot.userData.pickMeta = {
        kind: 'landmark',
        id: `farmland/${item.名称}`,
        name: item.名称,
        category: '风物彩蛋',
        major: Boolean(item.核心地标),
        journal: Boolean(item.手账收录),
        source: '农牧科教试验田景观（估算）',
        photo: item.实景图 || '',
        description: item.简介,
        center: { x: fx, y: 0.8, z: fz },
        topY: 3.5,
        span: 24,
      };
      pickables.push(plot);
      group.add(fGroup);
      continue;
    }
    if (item.类型 === 'pergola') {
      // 紫藤长廊已在 addPlazasAndGreens 立体建出，仅注册拾取锚点
      const anchor = new THREE.Mesh(
        new THREE.BoxGeometry(14, 4, 6),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      anchor.position.set(item.位置[0], 2, item.位置[1]);
      anchor.userData.pickMeta = {
        kind: 'landmark',
        id: `landmark/${item.名称}`,
        name: item.名称,
        category: '校门水景',
        major: Boolean(item.核心地标),
        journal: Boolean(item.手账收录),
        source: '官方2.5D底图还原（估算）',
        photo: item.实景图 || '',
        description: item.简介,
        center: { x: item.位置[0], y: 2.5, z: item.位置[1] },
        topY: 6.0,
        span: 24,
      };
      pickables.push(anchor);
      group.add(anchor);
      continue;
    }
    const [lx, lz] = item.位置;
    const markerGroup = new THREE.Group();
    markerGroup.position.set(lx, 0, lz);

    let accent = '#f2b838';
    let category = '打卡点';
    if (item.类型 === 'lamp') accent = '#ffcb4d';
    else if (item.类型 === 'service') {
      accent = '#de7aa6';
      category = '宿舍生活';
    }

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.2, 1.9, 24),
      new THREE.MeshBasicMaterial({ color: accent, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.22;
    markerGroup.add(ring);

    const gemGeo = item.类型 === 'lamp'
      ? new THREE.SphereGeometry(1.15, 16, 16)
      : new THREE.OctahedronGeometry(1.35, 0);
    const gemMat = new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: item.类型 === 'lamp' ? 0.65 : 0.35,
      roughness: 0.25,
      metalness: 0.3,
    });
    const gem = new THREE.Mesh(gemGeo, gemMat);
    gem.position.y = 4.6;
    gem.castShadow = true;
    markerGroup.add(gem);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.16, 3.2, 8),
      new THREE.MeshStandardMaterial({ color: '#ebe6dc', roughness: 0.5 })
    );
    pole.position.y = 1.6;
    markerGroup.add(pole);

    gem.userData.pickMeta = {
      kind: 'landmark',
      id: `landmark/${item.名称}`,
      name: item.名称,
      category,
      source: '平面图补全（估算）',
      photo: item.实景图 || '',
      description: item.简介,
      center: { x: lx, y: 4, z: lz },
      topY: 7.5,
      span: 24,
    };
    pickables.push(gem);
    animatedMarkers.push({ mesh: gem, baseY: 4.6, phase: lx * 0.05 + lz * 0.03 });
    group.add(markerGroup);
  }

  // 6 株官方实测坐标名木古树（带石质树池与特色树冠，可点击查看官方图文简介）
  const treeWellMat = new THREE.MeshStandardMaterial({ color: '#cfc8ba', roughness: 0.85 });
  const ancientTrunkMat = new THREE.MeshStandardMaterial({ color: '#5c4330', roughness: 0.95 });
  for (const tree of data.名木古树 || []) {
    const [tx, tz] = tree.位置;
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0, tz);

    const well = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 0.5, 12), treeWellMat);
    well.position.y = 0.25;
    well.receiveShadow = true;
    tGroup.add(well);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.58, 4.6, 8), ancientTrunkMat);
    trunk.position.y = 2.5;
    trunk.castShadow = true;
    tGroup.add(trunk);

    const species = tree.树种 || '';
    const crownColor = species.includes('银杏') ? '#d8b243'
      : species.includes('紫薇') ? '#c97698'
      : species.includes('罗汉松') || species.includes('圆柏') ? '#2d6342'
      : '#3e7f48';
    const crownMat = new THREE.MeshStandardMaterial({ color: crownColor, roughness: 0.85, flatShading: true });
    const mainCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(3.9, 1), crownMat);
    mainCrown.position.y = 6.4;
    mainCrown.scale.set(1.1, 0.88, 1.1);
    mainCrown.castShadow = true;
    const topCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.8, 1), crownMat);
    topCrown.position.set(0.6, 8.6, -0.4);
    topCrown.castShadow = true;
    tGroup.add(mainCrown, topCrown);

    mainCrown.userData.pickMeta = {
      kind: 'ancient_tree',
      id: `tree/${tree.名称}`,
      name: tree.名称,
      category: '名木古树',
      major: Boolean(tree.核心地标),
      journal: tree.手账收录 !== false,
      source: '扬州大学官方电子地图名木古树库',
      photo: tree.实景图 || '',
      description: tree.简介,
      center: { x: tx, y: 5, z: tz },
      topY: 11,
      span: 22,
    };
    pickables.push(mainCrown);
    group.add(tGroup);
  }

  // 快速传送路标（零车辆大校园步行友好）
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#d7d3ca', roughness: 0.78 });
  const signPostMat = new THREE.MeshStandardMaterial({ color: '#2c7a6d', roughness: 0.45, metalness: 0.25 });
  const signBoardMat = new THREE.MeshStandardMaterial({ color: '#f3efe4', roughness: 0.55 });
  for (const sp of data.玩法特色?.快速路标 || []) {
    if (!sp.位置) continue;
    const [px, pz] = sp.位置;
    const sGroup = new THREE.Group();
    sGroup.position.set(px, 0.1, pz);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.25, 10), plinthMat);
    base.position.y = 0.12;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.9, 8), signPostMat);
    pole.position.y = 1.55;
    pole.castShadow = true;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.68, 0.16), signBoardMat);
    board.position.y = 2.65;
    board.castShadow = true;
    sGroup.add(base, pole, board);

    board.userData.pickMeta = {
      kind: 'signpost',
      id: `signpost/${sp.名称}`,
      name: `路标·${sp.名称}`,
      category: '快速路标',
      targetPos: sp.位置,
      major: Boolean(sp.核心地标),
      source: '校区定向步行路标（估算）',
      photo: '',
      description: sp.说明 || `校园快速传送路标，点击可传送至${sp.名称}附近步行漫游。`,
      center: { x: px, y: 2.0, z: pz },
      topY: 4.0,
      span: 14,
    };
    pickables.push(board);
    group.add(sGroup);
  }
  return animatedMarkers;
}

// 8. 实景树种（水杉 + 法桐/银杏 + 滨湖垂柳）与双头球形校园路灯（对照 10/16/18/21号实景图）
function addInstancedFoliageAndLamps(group, data, bounds) {
  const boundary = data.校园边界[0].轮廓;
  const bBoxes = data.建筑.map((b) => ringBounds(b.轮廓));
  const sBoxes = (data.运动场 || []).map((s) => ringBounds(s.轮廓));
  const wRings = (data.水系 || []).map((w) => w.轮廓);
  const pBoxes = (data.广场 || []).map((p) => ringBounds(p.轮廓));
  const roadSegments = [];
  for (const r of data.道路 || []) {
    const hw = (r.宽度米 || 7) * 0.5 + 1.8;
    for (let i = 0; i < r.轮廓.length - 1; i += 1) {
      roadSegments.push([r.轮廓[i][0], r.轮廓[i][1], r.轮廓[i + 1][0], r.轮廓[i + 1][1], hw]);
    }
  }

  const treeLimit = data.元信息?.树上限 || 165;
  const exclZones = data.元信息?.树避让区 || (
    data.元信息?.校区id === 'shouxi' ? [[64, 106, 114, 238]] : []
  );
  const gPos = (data.校门 || []).map((g) => g.位置);
  const garageBoxes = (data.地下车库出入口 || []).map((g) => ringBounds(g.轮廓));
  const landmarkSpots = [];
  for (const lm of data.地标 || []) {
    if (!lm.位置 || lm.类型 === 'avenue') continue;
    const rad = lm.类型 === 'farmland'
      ? 13.0
      : lm.类型 === 'abstract_sculpture'
        ? 9.0
        : (lm.类型 && lm.类型.startsWith('pavilion')) || lm.类型 === 'pergola'
          ? 9.5
          : 7.2;
    landmarkSpots.push([lm.位置[0], lm.位置[1], rad]);
  }
  for (const t of data.名木古树 || []) {
    if (t.位置) landmarkSpots.push([t.位置[0], t.位置[1], 6.0]);
  }
  function isSpotClear(x, z, pad = 3.2) {
    if (!pointInPoly(x, z, boundary)) return false;
    for (const [x1, x2, z1, z2] of exclZones) {
      if (x > x1 && x < x2 && z > z1 && z < z2) return false;
    }
    for (const [gx, gz] of gPos) {
      if (Math.hypot(x - gx, z - gz) < 22) return false;
    }
    for (const [lx, lz, lr] of landmarkSpots) {
      if (Math.hypot(x - lx, z - lz) < lr) return false;
    }
    for (const gb of garageBoxes) {
      if (x >= gb.minX - 4 && x <= gb.maxX + 4 && z >= gb.minZ - 4 && z <= gb.maxZ + 4) return false;
    }
    for (const b of bBoxes) {
      if (x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad) return false;
    }
    for (const s of sBoxes) {
      if (x >= s.minX - 2 && x <= s.maxX + 2 && z >= s.minZ - 2 && z <= s.maxZ + 2) return false;
    }
    for (const p of pBoxes) {
      if (x >= p.minX - 1 && x <= p.maxX + 1 && z >= p.minZ - 1 && z <= p.maxZ + 1) return false;
    }
    for (const wr of wRings) {
      if (pointInPoly(x, z, wr)) return false;
    }
    for (const [x1, z1, x2, z2, hw] of roadSegments) {
      if (distToSegment(x, z, x1, z1, x2, z2) < hw) return false;
    }
    return true;
  }

  let seed = 20261125;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const broadleaf = [];
  const conifers = []; // 水杉/雪松（精简点缀，避免树木过密遮挡建筑）

  // (A) 干道两侧行道法桐树（适度疏朗排布，不铺设底图未绘的路灯）
  for (const r of data.道路 || []) {
    if (r.等级 && r.等级.startsWith('city_')) continue;
    const offset = (r.宽度米 || 8) * 0.5 + 2.8;
    const isMain = r.等级 === 'primary_campus' || r.等级 === 'secondary_campus';
    const treeStep = isMain ? 28 : 40;

    for (let i = 0; i < r.轮廓.length - 1; i += 1) {
      const [x1, z1] = r.轮廓[i];
      const [x2, z2] = r.轮廓[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 12) continue;
      const nx = -dz / len;
      const nz = dx / len;

      for (let d = 10; d < len - 6; d += treeStep) {
        const bx = x1 + (dx * d) / len;
        const bz = z1 + (dz * d) / len;
        for (const side of [-1, 1]) {
          const tx = bx + nx * offset * side;
          const tz = bz + nz * offset * side;
          if (isSpotClear(tx, tz, 2.8)) {
            const isAutumnAccent = Math.abs(tx - 75) < 70 && rand() > 0.7;
            broadleaf.push({ x: tx, z: tz, scale: 0.9 + rand() * 0.4, type: isAutumnAccent ? 'autumn' : 'avenue' });
          }
        }
      }
    }
  }

  // (B) 沿三大湖岸适当点缀垂柳（步距跳点，保持湖岸透景）
  for (const water of data.水系 || []) {
    const c = ringCenter(water.轮廓);
    for (let i = 0; i < water.轮廓.length; i += 2) {
      const [wx, wz] = water.轮廓[i];
      const vx = wx - c.x;
      const vz = wz - c.z;
      const len = Math.hypot(vx, vz) || 1;
      const tx = wx + (vx / len) * 3.8;
      const tz = wz + (vz / len) * 3.8;
      if (isSpotClear(tx, tz, 2.0)) {
        broadleaf.push({ x: tx, z: tz, scale: 0.92 + rand() * 0.3, type: 'willow' });
      }
    }
  }

  // (C) 校园绿地适度点缀水杉与乔木（总量控制 <= treeLimit，清爽通透）
  for (let attempt = 0; attempt < 360 && broadleaf.length + conifers.length < treeLimit; attempt += 1) {
    const tx = bounds.minX + 12 + rand() * (bounds.width - 24);
    const tz = bounds.minZ + 12 + rand() * (bounds.depth - 24);
    if (isSpotClear(tx, tz, 4.0)) {
      const tooClose =
        broadleaf.some((t) => Math.hypot(t.x - tx, t.z - tz) < 13.5) ||
        conifers.some((t) => Math.hypot(t.x - tx, t.z - tz) < 12.5);
      if (!tooClose) {
        if (rand() > 0.65) {
          conifers.push({ x: tx, z: tz, scale: 0.85 + rand() * 0.5 });
        } else {
          broadleaf.push({ x: tx, z: tz, scale: 0.82 + rand() * 0.5, type: rand() > 0.78 ? 'autumn' : 'camphor' });
        }
      }
    }
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#70553d', roughness: 0.95 });

  // 渲染阔叶树（法桐/香樟/垂柳/金秋点缀）
  if (broadleaf.length > 0) {
    const count = broadleaf.length;
    const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.36, 3.6, 7), trunkMat, count);
    const crownMat = new THREE.MeshStandardMaterial({ roughness: 0.88, flatShading: true });
    const lowerInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(2.9, 1), crownMat, count);
    const upperInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(2.15, 1), crownMat, count);
    trunkInst.castShadow = true;
    lowerInst.castShadow = true;
    lowerInst.receiveShadow = true;
    upperInst.castShadow = true;

    const palette = {
      avenue: ['#4b8651', '#56935a', '#42794b'],
      willow: ['#72aa61', '#81b66c'],
      autumn: ['#c89b44', '#bc7b3c', '#d1aa52'],
      camphor: ['#3d7649', '#4a8553', '#5c935b'],
    };

    broadleaf.forEach((t, idx) => {
      const s = t.scale;
      dummy.position.set(t.x, 1.8 * s, t.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      const lowerY = (t.type === 'willow' ? 4.0 : 4.8) * s;
      dummy.position.set(t.x, lowerY, t.z);
      dummy.scale.set(s * (t.type === 'willow' ? 1.18 : 1.04), s * (t.type === 'willow' ? 1.06 : 0.84), s * (t.type === 'willow' ? 1.18 : 1.04));
      dummy.updateMatrix();
      lowerInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(t.x + 0.35 * s, lowerY + 1.55 * s, t.z - 0.25 * s);
      dummy.scale.set(s * 0.9, s * 0.86, s * 0.9);
      dummy.updateMatrix();
      upperInst.setMatrixAt(idx, dummy.matrix);

      const tones = palette[t.type] || palette.camphor;
      color.set(tones[idx % tones.length]);
      lowerInst.setColorAt(idx, color);
      color.offsetHSL(0, 0, 0.05);
      upperInst.setColorAt(idx, color);
    });

    trunkInst.instanceMatrix.needsUpdate = true;
    lowerInst.instanceMatrix.needsUpdate = true;
    upperInst.instanceMatrix.needsUpdate = true;
    lowerInst.instanceColor.needsUpdate = true;
    upperInst.instanceColor.needsUpdate = true;
    group.add(trunkInst, lowerInst, upperInst);
  }

  // 渲染挺拔锥形水杉林（对照 21号航拍实景图，估算高 11–16 米）
  if (conifers.length > 0) {
    const count = conifers.length;
    const cTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.32, 4.0, 6), trunkMat, count);
    const coneMat = new THREE.MeshStandardMaterial({ roughness: 0.88, flatShading: true });
    const cLower = new THREE.InstancedMesh(new THREE.ConeGeometry(2.5, 6.2, 7), coneMat, count);
    const cUpper = new THREE.InstancedMesh(new THREE.ConeGeometry(1.7, 5.2, 7), coneMat, count);
    cTrunk.castShadow = true;
    cLower.castShadow = true;
    cUpper.castShadow = true;

    conifers.forEach((t, idx) => {
      const s = t.scale;
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.position.set(t.x, 2.0 * s, t.z);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      cTrunk.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(t.x, 6.2 * s, t.z);
      dummy.updateMatrix();
      cLower.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(t.x, 9.6 * s, t.z);
      dummy.updateMatrix();
      cUpper.setMatrixAt(idx, dummy.matrix);

      color.set(idx % 2 === 0 ? '#36683f' : '#447949');
      cLower.setColorAt(idx, color);
      color.offsetHSL(0, 0, 0.05);
      cUpper.setColorAt(idx, color);
    });
    cTrunk.instanceMatrix.needsUpdate = true;
    cLower.instanceMatrix.needsUpdate = true;
    cUpper.instanceMatrix.needsUpdate = true;
    cLower.instanceColor.needsUpdate = true;
    cUpper.instanceColor.needsUpdate = true;
    group.add(cTrunk, cLower, cUpper);
  }
}

function createAmbientParticles(group, data, bounds) {
  const MAX_PARTICLES = 150;
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const meta = [];
  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    const ox = (Math.random() - 0.5) * 180;
    const oz = (Math.random() - 0.5) * 180;
    const y = 0.6 + Math.random() * 14.5;
    positions[i * 3] = bounds.cx + ox;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = bounds.cz + oz;
    meta.push({ ox, oz, speed: 0.45 + Math.random() * 0.55, phase: Math.random() * Math.PI * 2 });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setDrawRange(0, MAX_PARTICLES);

  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.72)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  const dotTex = new THREE.CanvasTexture(canvas);

  const campusId = data.元信息?.校区id || 'shouxi';
  const mat = new THREE.PointsMaterial({
    size: 0.42,
    map: dotTex,
    color: campusId === 'wenhuilu' || campusId === 'shouxi' ? '#e8c468' : '#eef5e8',
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  group.add(points);

  let modeKey = 'afternoon';
  let quality = 'high';
  let fallOffset = 0;
  let lastElapsed = 0;

  return {
    setLightingPreset(presetKey) {
      modeKey = presetKey || 'afternoon';
      if (modeKey === 'morning') {
        mat.color.set('#ffeef2');
        mat.opacity = 0.56;
        mat.size = 0.38;
      } else if (modeKey === 'dusk') {
        mat.color.set('#ffcf78');
        mat.opacity = 0.68;
        mat.size = 0.42;
      } else if (modeKey === 'dawn') {
        mat.color.set('#9ec5eb');
        mat.opacity = 0.45;
        mat.size = 0.34;
      } else if (modeKey === 'apocalypse') {
        mat.color.set('#ff7245');
        mat.opacity = 0.72;
        mat.size = 0.44;
      } else {
        mat.color.set(campusId === 'wenhuilu' || campusId === 'shouxi' ? '#e6be62' : '#eef5e6');
        mat.opacity = 0.48;
        mat.size = 0.36;
      }
    },
    setQuality(tier) {
      quality = tier;
      if (tier === 'low') {
        points.visible = false;
      } else {
        points.visible = true;
        geo.setDrawRange(0, tier === 'medium' ? 75 : MAX_PARTICLES);
      }
    },
    update(elapsed, focusPos) {
      if (!points.visible || quality === 'low') return;
      const dt = Math.min(0.1, Math.max(0, elapsed - lastElapsed));
      lastElapsed = elapsed;
      fallOffset += dt;
      const cx = focusPos?.x ?? bounds.cx;
      const cz = focusPos?.z ?? bounds.cz;
      const activeCount = quality === 'medium' ? 75 : MAX_PARTICLES;
      const attr = geo.attributes.position;
      const driftSign = modeKey === 'apocalypse' ? -1 : 1;
      for (let i = 0; i < activeCount; i += 1) {
        const m = meta[i];
        const yRaw = 0.5 + ((14.5 - (m.phase * 2.2 + fallOffset * m.speed * 1.15 * driftSign)) % 14.5 + 14.5) % 14.5;
        attr.setXYZ(
          i,
          cx + m.ox + Math.sin(elapsed * 0.65 + m.phase) * 2.4,
          yRaw,
          cz + m.oz + Math.cos(elapsed * 0.55 + m.phase) * 2.4
        );
      }
      attr.needsUpdate = true;
    },
  };
}

// 夜间局部氛围灯池（严守底图红线：不虚构任何路灯杆模型，仅在真实校门/路口/撤离点生成柔和光晕与动态近场 PointLight 池）
function createNightLightPools(group, data, junctions = []) {
  const poolGroup = new THREE.Group();
  poolGroup.name = '夜间氛围灯池';
  poolGroup.visible = false;
  group.add(poolGroup);

  const anchors = [];
  function pushAnchor(x, z, tone, radius = 14, height = 5.4) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    if (anchors.some((a) => Math.hypot(a.x - x, a.z - z) < 26)) return;
    anchors.push({ x, z, tone, radius, height });
  }

  for (const g of data.校门 || []) {
    if (g.位置) pushAnchor(g.位置[0], g.位置[1], 'warm', 18, 6.2);
  }
  for (const ext of data.凌晨配置?.撤离点 || []) {
    if (ext.pos) pushAnchor(ext.pos[0], ext.pos[1], ext.type === 'keycard' ? 'cool' : 'warm', 16, 5.8);
  }
  for (const lm of data.地标 || []) {
    if (lm.位置 && lm.核心地标) pushAnchor(lm.位置[0], lm.位置[1], 'warm', 15, 5.2);
  }
  let jIdx = 0;
  for (const jp of junctions || []) {
    if (anchors.length >= 22) break;
    pushAnchor(jp.x, jp.z, jIdx % 3 === 0 ? 'cool' : 'warm', 15, 5.4);
    jIdx += 1;
  }

  const softGlow = getSoftGlowTexture();
  const warmDecalMat = new THREE.MeshBasicMaterial({
    map: softGlow,
    color: '#ffaa52',
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coolDecalMat = new THREE.MeshBasicMaterial({
    map: softGlow,
    color: '#4fc8f0',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const warmHaloMat = new THREE.SpriteMaterial({
    map: softGlow,
    color: '#ffb464',
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coolHaloMat = new THREE.SpriteMaterial({
    map: softGlow,
    color: '#5ed2f5',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const decalGeo = new THREE.PlaneGeometry(1, 1);
  decalGeo.rotateX(-Math.PI / 2);

  for (const a of anchors) {
    const isCool = a.tone === 'cool';
    const groundPool = new THREE.Mesh(decalGeo, isCool ? coolDecalMat : warmDecalMat);
    groundPool.position.set(a.x, 0.23, a.z);
    groundPool.scale.set(a.radius * 2, 1, a.radius * 2);
    groundPool.renderOrder = 165;
    poolGroup.add(groundPool);

    const haze = new THREE.Sprite(isCool ? coolHaloMat : warmHaloMat);
    haze.position.set(a.x, a.height, a.z);
    haze.scale.set(a.radius * 1.15, a.radius * 0.9, 1);
    poolGroup.add(haze);
  }

  // 估算：动态复用 5 盏近场 PointLight 追踪玩家/镜头周边最近路口，兼顾真实湿面受光与帧率
  const MAX_POOL_LIGHTS = 5;
  const pointLights = [];
  for (let i = 0; i < MAX_POOL_LIGHTS; i += 1) {
    const pl = new THREE.PointLight('#ffad5c', 0, 48, 1.55);
    pl.visible = false;
    poolGroup.add(pl);
    pointLights.push(pl);
  }

  let modeKey = 'afternoon';
  let quality = 'high';
  let baseLightIntensity = 0;
  let lastFocusX = Infinity;
  let lastFocusZ = Infinity;

  function syncVisibility() {
    const activeNight = modeKey === 'dawn' || modeKey === 'apocalypse' || modeKey === 'dusk';
    poolGroup.visible = activeNight;
    if (!activeNight) {
      for (const pl of pointLights) {
        pl.visible = false;
        pl.intensity = 0;
      }
      return;
    }

    if (modeKey === 'dawn') {
      warmDecalMat.color.set('#ffaa52');
      coolDecalMat.color.set('#4ac6f0');
      warmDecalMat.opacity = 0.28;
      coolDecalMat.opacity = 0.26;
      warmHaloMat.opacity = 0.24;
      coolHaloMat.opacity = 0.22;
      baseLightIntensity = 22;
    } else if (modeKey === 'apocalypse') {
      warmDecalMat.color.set('#ff763e');
      coolDecalMat.color.set('#d95b38');
      warmDecalMat.opacity = 0.26;
      coolDecalMat.opacity = 0.18;
      warmHaloMat.opacity = 0.24;
      coolHaloMat.opacity = 0.18;
      baseLightIntensity = 20;
    } else {
      warmDecalMat.color.set('#ffbc70');
      coolDecalMat.color.set('#f5b46e');
      warmDecalMat.opacity = 0.18;
      coolDecalMat.opacity = 0.14;
      warmHaloMat.opacity = 0.15;
      coolHaloMat.opacity = 0.12;
      baseLightIntensity = 14;
    }
    lastFocusX = Infinity;
    lastFocusZ = Infinity;
  }

  function updateLights(focusPos) {
    if (!poolGroup.visible) return;
    const activeCount = quality === 'low' ? 0 : quality === 'medium' ? 2 : MAX_POOL_LIGHTS;
    if (activeCount === 0 || anchors.length === 0) {
      for (const pl of pointLights) {
        pl.visible = false;
        pl.intensity = 0;
      }
      return;
    }
    const fx = focusPos?.x ?? 0;
    const fz = focusPos?.z ?? 0;
    if (Math.hypot(fx - lastFocusX, fz - lastFocusZ) < 4.5) return;
    lastFocusX = fx;
    lastFocusZ = fz;

    const ranked = anchors
      .map((a) => ({ a, d2: (a.x - fx) * (a.x - fx) + (a.z - fz) * (a.z - fz) }))
      .sort((p, q) => p.d2 - q.d2);

    for (let i = 0; i < MAX_POOL_LIGHTS; i += 1) {
      const pl = pointLights[i];
      if (i < activeCount && i < ranked.length) {
        const pick = ranked[i].a;
        pl.position.set(pick.x, pick.height, pick.z);
        const colHex = modeKey === 'apocalypse'
          ? (pick.tone === 'cool' ? '#e8683a' : '#ff8c4a')
          : (pick.tone === 'cool' ? '#56cef5' : '#ffad58');
        pl.color.set(colHex);
        pl.intensity = baseLightIntensity;
        pl.visible = true;
      } else {
        pl.visible = false;
        pl.intensity = 0;
      }
    }
  }

  return {
    setLightingPreset(nextKey) {
      modeKey = nextKey || 'afternoon';
      syncVisibility();
    },
    setQuality(tier) {
      quality = tier;
      lastFocusX = Infinity;
    },
    update(focusPos) {
      updateLights(focusPos);
    },
  };
}

// GPU 驱动 GLSL 凌晨斜雨丝与湿面微涟漪（零 CPU 每帧顶点循环，完全跟随镜头/玩家环绕）
function createNightRainSystem(group) {
  const rainGroup = new THREE.Group();
  rainGroup.name = '凌晨雨丝与地面涟漪';
  rainGroup.visible = false;
  group.add(rainGroup);

  const MAX_DROPS = 960;
  // 估算：雨幕包围盒 66m × 26m × 66m 随镜头无缝取模环绕
  const BOX_W = 66;
  const BOX_H = 26;
  const BOX_D = 66;

  const positions = new Float32Array(MAX_DROPS * 4 * 3);
  const offsets = new Float32Array(MAX_DROPS * 4 * 3);
  const corners = new Float32Array(MAX_DROPS * 4 * 2);
  const speeds = new Float32Array(MAX_DROPS * 4);
  const lengths = new Float32Array(MAX_DROPS * 4);
  const indices = new Uint16Array(MAX_DROPS * 6);

  let s = 918273;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const quadCorners = [[-1, 0], [1, 0], [1, 1], [-1, 1]];
  for (let i = 0; i < MAX_DROPS; i += 1) {
    const ox = (rnd() - 0.5) * BOX_W;
    const oy = rnd() * BOX_H;
    const oz = (rnd() - 0.5) * BOX_D;
    const spd = 0.85 + rnd() * 0.45;
    const len = 0.85 + rnd() * 0.65;
    for (let c = 0; c < 4; c += 1) {
      const vi = i * 4 + c;
      offsets[vi * 3] = ox;
      offsets[vi * 3 + 1] = oy;
      offsets[vi * 3 + 2] = oz;
      corners[vi * 2] = quadCorners[c][0];
      corners[vi * 2 + 1] = quadCorners[c][1];
      speeds[vi] = spd;
      lengths[vi] = len;
    }
    const base = i * 4;
    indices[i * 6] = base;
    indices[i * 6 + 1] = base + 1;
    indices[i * 6 + 2] = base + 2;
    indices[i * 6 + 3] = base;
    indices[i * 6 + 4] = base + 2;
    indices[i * 6 + 5] = base + 3;
  }

  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  rainGeo.setAttribute('aOffset', new THREE.BufferAttribute(offsets, 3));
  rainGeo.setAttribute('aCorner', new THREE.BufferAttribute(corners, 2));
  rainGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  rainGeo.setAttribute('aLength', new THREE.BufferAttribute(lengths, 1));
  rainGeo.setIndex(new THREE.BufferAttribute(indices, 1));
  rainGeo.setDrawRange(0, MAX_DROPS * 6);

  const rainMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uFocusPos: { value: new THREE.Vector3() },
      uBoxSize: { value: new THREE.Vector3(BOX_W, BOX_H, BOX_D) },
      uWind: { value: new THREE.Vector3(2.8, -21.0, 1.6) },
      uOpacity: { value: 0.42 },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 aOffset;
      attribute vec2 aCorner;
      attribute float aSpeed;
      attribute float aLength;
      uniform float uTime;
      uniform vec3 uFocusPos;
      uniform vec3 uBoxSize;
      uniform vec3 uWind;
      varying vec2 vCorner;
      varying float vFade;

      void main() {
        vec3 moved = aOffset + uWind * (uTime * aSpeed);
        vec2 relXZ = mod(moved.xz - uFocusPos.xz + uBoxSize.xz * 0.5, uBoxSize.xz) - uBoxSize.xz * 0.5;
        float relY = mod(moved.y, uBoxSize.y) + 0.35;
        vec3 headPos = vec3(uFocusPos.x + relXZ.x, relY, uFocusPos.z + relXZ.y);

        vec3 streakDir = normalize(uWind);
        vec3 worldPos = headPos - streakDir * (aCorner.y * aLength);

        vec3 toCam = normalize(cameraPosition - worldPos);
        vec3 rawRight = cross(streakDir, toCam);
        vec3 rightVec = length(rawRight) > 0.001 ? normalize(rawRight) : vec3(1.0, 0.0, 0.0);
        worldPos += rightVec * (aCorner.x * 0.017);

        float distToCam = length(cameraPosition - worldPos);
        vFade = smoothstep(1.3, 4.2, distToCam) * (1.0 - smoothstep(22.0, 34.0, distToCam));
        vCorner = aCorner;
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uOpacity;
      varying vec2 vCorner;
      varying float vFade;

      void main() {
        float across = 1.0 - abs(vCorner.x);
        float along = smoothstep(0.0, 0.25, vCorner.y) * (1.0 - smoothstep(0.65, 1.0, vCorner.y));
        float alpha = across * across * along * vFade * uOpacity;
        if (alpha < 0.004) discard;
        vec3 col = mix(vec3(0.58, 0.78, 0.96), vec3(0.92, 0.97, 1.0), across);
        gl_FragColor = vec4(col, alpha);
        #include <logdepthbuf_fragment>
      }
    `,
  });

  const rainMesh = new THREE.Mesh(rainGeo, rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.renderOrder = 220;
  rainGroup.add(rainMesh);

  // 地面湿面雨滴涟漪圈（48 组 GPU 扩散环，围绕玩家 32m 范围）
  const MAX_RIPPLES = 48;
  const RIP_SPAN = 32;
  const rPos = new Float32Array(MAX_RIPPLES * 4 * 3);
  const rOff = new Float32Array(MAX_RIPPLES * 4 * 2);
  const rUv = new Float32Array(MAX_RIPPLES * 4 * 2);
  const rSeed = new Float32Array(MAX_RIPPLES * 4);
  const rIdx = new Uint16Array(MAX_RIPPLES * 6);
  const rCorners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

  for (let i = 0; i < MAX_RIPPLES; i += 1) {
    const ox = (rnd() - 0.5) * RIP_SPAN;
    const oz = (rnd() - 0.5) * RIP_SPAN;
    const sd = rnd();
    for (let c = 0; c < 4; c += 1) {
      const vi = i * 4 + c;
      rOff[vi * 2] = ox;
      rOff[vi * 2 + 1] = oz;
      rUv[vi * 2] = rCorners[c][0];
      rUv[vi * 2 + 1] = rCorners[c][1];
      rSeed[vi] = sd;
    }
    const base = i * 4;
    rIdx[i * 6] = base;
    rIdx[i * 6 + 1] = base + 1;
    rIdx[i * 6 + 2] = base + 2;
    rIdx[i * 6 + 3] = base;
    rIdx[i * 6 + 4] = base + 2;
    rIdx[i * 6 + 5] = base + 3;
  }

  const ripGeo = new THREE.BufferGeometry();
  ripGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  ripGeo.setAttribute('aOffset', new THREE.BufferAttribute(rOff, 2));
  ripGeo.setAttribute('aQuad', new THREE.BufferAttribute(rUv, 2));
  ripGeo.setAttribute('aSeed', new THREE.BufferAttribute(rSeed, 1));
  ripGeo.setIndex(new THREE.BufferAttribute(rIdx, 1));

  const ripMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uFocusPos: { value: new THREE.Vector3() },
      uSpan: { value: RIP_SPAN },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec2 aOffset;
      attribute vec2 aQuad;
      attribute float aSeed;
      uniform float uTime;
      uniform vec3 uFocusPos;
      uniform float uSpan;
      varying vec2 vQuad;
      varying float vLife;
      varying float vDistFade;

      void main() {
        float cycle = fract(uTime * (1.25 + aSeed * 0.55) + aSeed * 7.31);
        vec2 rel = mod(aOffset - uFocusPos.xz + uSpan * 0.5, uSpan) - uSpan * 0.5;
        vec2 centerXZ = uFocusPos.xz + rel;
        float radius = 0.08 + cycle * 0.42;
        vec3 worldPos = vec3(centerXZ.x + aQuad.x * radius, 0.215, centerXZ.y + aQuad.y * radius);
        vQuad = aQuad;
        vLife = cycle;
        vDistFade = 1.0 - smoothstep(10.0, 16.5, length(rel));
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec2 vQuad;
      varying float vLife;
      varying float vDistFade;

      void main() {
        float r = length(vQuad);
        float ring = smoothstep(0.68, 0.86, r) * (1.0 - smoothstep(0.86, 1.0, r));
        float fade = (1.0 - vLife) * (1.0 - vLife) * vDistFade;
        float alpha = ring * fade * 0.38;
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(vec3(0.68, 0.84, 0.98), alpha);
        #include <logdepthbuf_fragment>
      }
    `,
  });

  const ripMesh = new THREE.Mesh(ripGeo, ripMat);
  ripMesh.frustumCulled = false;
  ripMesh.renderOrder = 190;
  rainGroup.add(ripMesh);

  let modeKey = 'afternoon';
  let quality = 'high';

  function refreshState() {
    const active = modeKey === 'dawn' && quality !== 'low';
    rainGroup.visible = active;
    if (active) {
      const count = quality === 'medium' ? Math.floor(MAX_DROPS * 0.5) : MAX_DROPS;
      rainGeo.setDrawRange(0, count * 6);
      ripMesh.visible = quality === 'high';
    }
  }

  return {
    setLightingPreset(nextKey) {
      modeKey = nextKey || 'afternoon';
      refreshState();
    },
    setQuality(tier) {
      quality = tier;
      refreshState();
    },
    update(elapsed, focusPos) {
      if (!rainGroup.visible) return;
      rainMat.uniforms.uTime.value = elapsed;
      ripMat.uniforms.uTime.value = elapsed;
      if (focusPos) {
        rainMat.uniforms.uFocusPos.value.set(focusPos.x, focusPos.y || 1.6, focusPos.z);
        ripMat.uniforms.uFocusPos.value.set(focusPos.x, 0, focusPos.z);
      }
    },
  };
}

export function buildEnvironment(parentGroup, data, bounds, pickables) {
  const envGroup = new THREE.Group();
  envGroup.name = '校园环境与景观';
  parentGroup.add(envGroup);

  const wettableSurfaces = [];
  const wetPuddles = getWetPuddleMaps();

  addTerrainAndBoundary(envGroup, data, bounds);
  addPlazasAndGreens(envGroup, data, wettableSurfaces);
  addUndergroundGarages(envGroup, data, pickables);
  const { junctions } = addRoads(envGroup, data, wettableSurfaces);
  const { waterBump, waterMat } = addWatersAndPavilion(envGroup, data, pickables);
  addSportsFacilities(envGroup, data, pickables);
  addGates(envGroup, data, pickables);
  const animatedMarkers = addSpecialLandmarks(envGroup, data, pickables);
  addInstancedFoliageAndLamps(envGroup, data, bounds);
  const particles = createAmbientParticles(envGroup, data, bounds);
  const lightPools = createNightLightPools(envGroup, data, junctions);
  const rainSystem = createNightRainSystem(envGroup);

  function applySurfaceWetness(presetKey) {
    const isRainNight = presetKey === 'dawn';
    const isDampNight = presetKey === 'apocalypse';
    const isDusk = presetKey === 'dusk';

    for (const item of wettableSurfaces) {
      const m = item.mat;
      const prevRoughMap = m.roughnessMap;
      if (isRainNight) {
        m.roughnessMap = wetPuddles.roughnessMap;
        m.bumpMap = wetPuddles.bumpMap;
        m.bumpScale = 0.032;
        m.roughness = 0.94;
        m.metalness = item.kind === 'road' ? 0.16 : 0.10;
        m.envMapIntensity = item.kind === 'road' ? 2.2 : 1.75;
        m.color.set(item.kind === 'road' ? '#aebbc8' : '#c0cad4');
      } else if (isDampNight) {
        m.roughnessMap = wetPuddles.roughnessMap;
        m.bumpMap = item.dryBump;
        m.bumpScale = item.dryBumpScale;
        m.roughness = 1.0;
        m.metalness = 0.07;
        m.envMapIntensity = 1.25;
        m.color.set('#c4beb8');
      } else if (isDusk) {
        m.roughnessMap = item.dryRough;
        m.bumpMap = item.dryBump;
        m.bumpScale = item.dryBumpScale;
        m.roughness = 0.84;
        m.metalness = 0.04;
        m.envMapIntensity = 0.92;
        m.color.set(item.dryColor || '#f5ede6');
      } else {
        m.roughnessMap = item.dryRough;
        m.bumpMap = item.dryBump;
        m.bumpScale = item.dryBumpScale;
        m.roughness = item.dryRoughness;
        m.metalness = 0.0;
        m.envMapIntensity = 0.55;
        m.color.set(item.dryColor || '#ffffff');
      }
      if (Boolean(prevRoughMap) !== Boolean(m.roughnessMap)) {
        m.needsUpdate = true;
      }
    }

    if (waterMat) {
      waterMat.envMapIntensity = isRainNight ? 2.35 : isDusk ? 2.15 : isDampNight ? 1.75 : 1.85;
      waterMat.roughness = isRainNight ? 0.08 : 0.11;
    }
  }

  return {
    envGroup,
    setLightingPreset(presetKey) {
      particles.setLightingPreset(presetKey);
      lightPools.setLightingPreset(presetKey);
      rainSystem.setLightingPreset(presetKey);
      applySurfaceWetness(presetKey);
    },
    setQuality(tier) {
      particles.setQuality(tier);
      lightPools.setQuality(tier);
      rainSystem.setQuality(tier);
    },
    update(elapsed, focusPos = null) {
      waterBump.offset.x = (elapsed * 0.012) % 1;
      waterBump.offset.y = (elapsed * 0.008) % 1;
      for (const m of animatedMarkers) {
        m.mesh.position.y = m.baseY + Math.sin(elapsed * 2.2 + m.phase) * 0.45;
        m.mesh.rotation.y = elapsed * 1.1 + m.phase;
      }
      particles.update(elapsed, focusPos);
      lightPools.update(focusPos);
      rainSystem.update(elapsed, focusPos);
    },
  };
}
