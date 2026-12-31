// 六校区学生宿舍与教工公寓通用立体精雕模块（高性能合批 InstancedMesh，零额外帧率负担）
// 对照 6 校区宿舍实景照（驿苑/沁苑/荷花池1#-4#/瘦西湖078/文汇路047/江阳北030/江阳南026）：
// - 逐层外挑混凝土阳台板 + 暗色内凹阳台门窗影腔 + 半透明银灰金属横杆护栏 + 分户竖向隔板与空调机位搁板；
// - 严格沿真实多边形外法线朝向最近校内道路设置平挑混凝土雨篷门厅、石台阶与扬大统一蓝底白字楼栋号牌；
// - 北侧公共走廊外墙配简洁层间混凝土腰线挑板，保持体量利落无穿模。
import * as THREE from 'three';
import {
  getBalconyDoorEmissiveTexture,
  getBalconyDoorTexture,
  getBalconyRailingTexture,
} from './textures.js';
import { createSignMesh } from './hero-helpers.js';
import { getMergedBlenderColorGeometrySync } from './blender-models.js';
import { hasB9Subs, getB9Material, queueB9Sub, queueB9Unit, queueBalustradeRun } from './arch-lego.js';

const NON_DORM_RE = /幼儿园|招待所|食堂|餐厅|锅炉|水泵|配电|浴室|仓库|值班|车棚|传达室|医院|社团|活动中心/;

export function isDormBuilding(building) {
  const st = building.风格 || '';
  const nm = building.名称 || '';
  return st.startsWith('dorm') && !NON_DORM_RE.test(nm) && (building.层数 || 0) >= 3;
}

// 带符号多边形面积：确保凹形（L/U/折线）宿舍每一条边的外法线绝对朝外，永不向内院翻转
function signedRingArea(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    s += x1 * z2 - x2 * z1;
  }
  return s * 0.5;
}

// 为楼栋编号牌提取简洁易读的实景名称（如 "025驿苑2号楼" -> "驿苑2号楼"，"047学生公寓" -> "47# 学生公寓"）
function formatDormPlaqueLabel(rawName) {
  const s = String(rawName || '').trim();
  const stripped = s.replace(/^\d+/, '').trim();
  if (!stripped || /^(学生公寓|留学生公寓|教工宿舍|青年教师公寓|水院宿舍|号楼)$/.test(stripped)) {
    const m = s.match(/^0*(\d+)(.*)$/);
    if (m) return `${m[1]}# ${m[2]}`.trim();
    return s;
  }
  return stripped;
}

// 寻找距离宿舍最近校内道路的方向向量，使宿舍入口雨篷与楼号牌正对学生步行道路
export function findNearestRoadDir(cx, cz, roads) {
  let bestDist2 = Infinity;
  let bestDx = 0;
  let bestDz = 1;
  for (const r of roads || []) {
    if ((r.等级 || '').startsWith('city_')) continue;
    const pts = r.轮廓 || [];
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const abx = bx - ax;
      const abz = bz - az;
      const len2 = abx * abx + abz * abz;
      const t = len2 > 1e-4 ? Math.max(0, Math.min(1, ((cx - ax) * abx + (cz - az) * abz) / len2)) : 0;
      const px = ax + t * abx;
      const pz = az + t * abz;
      const dx = px - cx;
      const dz = pz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDist2) {
        bestDist2 = d2;
        bestDx = dx;
        bestDz = dz;
      }
    }
  }
  const dist = Math.sqrt(bestDist2);
  if (dist > 72 || dist < 1e-3) return { dirX: 0, dirZ: 1 };
  return { dirX: bestDx / dist, dirZ: bestDz / dist };
}

export function createDormDetailCollector() {
  return {
    slabs: [],           // 混凝土外挑阳台底板
    backsLitWarm: [],    // 夜景暖黄书桌灯亮灯寝室（约 46%）
    backsLitCool: [],    // 夜景日光灯亮灯寝室（约 18%）
    backsDark: [],       // 夜景熄灯寝室（约 36%）
    rails: [],           // 银灰金属横杆护栏
    fins: [],            // 阳台分户竖向混凝土隔板
    acShelves: [],       // 空调外机混凝土搁板
    acUnits: [],         // 整齐落于搁板之上的白色空调外机（避开阳台门零穿模）
    ledges: [],          // 北侧公共走廊层间水平腰线挑板
  };
}

export function collectDormDetails(collector, bGroup, building, ring, obb, height, plinthH, mats, darkPortalMat, roads) {
  if (!ring || ring.length < 3) return;
  const floors = Math.max(3, Math.round(building.层数 || (height - plinthH) / 3.5));
  const floorH = (height - plinthH) / floors;
  if (floorH < 2.4 || floorH > 4.6) return;

  // 在 XZ 平面（+X 东，+Z 南）：signedArea > 0（顺时针）时外法线为 (dz/len, -dx/len)；逆时针反向
  const areaSign = signedRingArea(ring) >= 0 ? 1 : -1;
  const edges = [];
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 6.0) continue;
    const nx = (dz / len) * areaSign;
    const nz = (-dx / len) * areaSign;
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    edges.push({ x1, z1, x2, z2, dx, dz, len, nx, nz, mx, mz, rotY: Math.atan2(nx, nz) });
  }
  if (edges.length === 0) return;

  // 1) 选出面向最近校园道路的主入口外墙边，加装白灰平挑混凝土雨篷门厅 + 扬大蓝底白字楼栋号牌
  const { dirX, dirZ } = findNearestRoadDir(obb.cx, obb.cz, roads);
  let entryEdge = null;
  let bestEntryScore = -Infinity;
  for (const e of edges) {
    if (e.len < 9.5) continue;
    const alignRoad = e.nx * dirX + e.nz * dirZ;
    const alignSouth = e.nz;
    const score = alignRoad * 32 + alignSouth * 10 + Math.min(e.len, 45) * 0.25;
    if (score > bestEntryScore) {
      bestEntryScore = score;
      entryEdge = e;
    }
  }

  if (entryEdge) {
    const pWrap = new THREE.Group();
    pWrap.position.set(entryEdge.mx, 0, entryEdge.mz);
    pWrap.rotation.y = entryEdge.rotY; // 局部 +Z 严格垂直于外墙朝外

    const porchW = Math.min(7.8, Math.max(5.4, entryEdge.len * 0.22));
    const porchD = 2.25;
    const canopyY = Math.min(3.85, plinthH + floorH * 0.92);

    // 简洁白灰平挑混凝土雨篷板（对照 047/012/030 等扬大宿舍实景照）
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(porchW, 0.36, porchD), mats.trimMat);
    canopy.position.set(0, canopyY, porchD * 0.48);
    canopy.castShadow = true;
    canopy.receiveShadow = true;

    const fasciaBand = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.08, 0.12, porchD + 0.06), mats.accentMat);
    fasciaBand.position.set(0, canopyY + 0.14, porchD * 0.48);

    const colH = Math.max(2.4, canopyY - 0.18);
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.28, colH, 0.28), mats.trimMat);
      col.position.set(side * (porchW * 0.42), colH * 0.5, porchD * 0.84);
      col.castShadow = true;
      col.receiveShadow = true;
      pWrap.add(col);
    }

    const step = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.7, 0.36, porchD + 0.45), mats.plinthMat);
    step.position.set(0, 0.18, porchD * 0.48);
    step.receiveShadow = true;

    const doorW = Math.min(4.6, porchW * 0.62);
    const doorH = Math.min(2.85, colH - 0.25);
    const door = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.26), darkPortalMat);
    door.position.set(0, 0.36 + doorH * 0.5, 0.14);

    // 扬州大学统一蓝底白字矩形楼栋号牌（紧贴雨篷前檐正上方，人视漫步清晰可读）
    const plaqueText = formatDormPlaqueLabel(building.名称);
    const plaqueW = Math.min(porchW * 0.78, Math.max(3.6, plaqueText.length * 0.72));
    const plaque = createSignMesh(plaqueText, 'dorm_blue_plaque', plaqueW, 1.05, { transparent: false });
    plaque.position.set(0, canopyY + 0.58, porchD * 0.96);

    pWrap.add(canopy, fasciaBand, step, door, plaque);
    bGroup.add(pWrap);
  }

  // 2) 沿所有较长外墙采集逐层 3D 阳台、栏杆、分户隔板、空调搁板与北侧层间线脚（合批绘制）
  const baySpacing = 4.6; // 估算：标准宿舍单开间约 4.6m
  const bayW = 3.55;
  const balconyDepth = 0.68;

  for (const e of edges) {
    if (e.len < 13.0) continue;

    // 向阳/主生活阳台面（朝南/东南/西南，或东西向较长翼板面）
    const isBalconyFace = e.nz > -0.28 || (e.len >= 26.0 && Math.abs(e.nx) > 0.65);

    if (isBalconyFace) {
      const usableLen = e.len - 3.6;
      const bays = Math.min(18, Math.max(2, Math.floor(usableLen / baySpacing)));
      const actualStep = usableLen / bays;

      for (let bi = 0; bi < bays; bi += 1) {
        const distAlong = 1.8 + (bi + 0.5) * actualStep;
        const frac = distAlong / e.len;
        const bx = e.x1 + e.dx * frac;
        const bz = e.z1 + e.dz * frac;

        // 入口雨篷正上方 2F 留空一跨以突出蓝底楼栋号牌，3F 及以上照常出挑阳台
        const isOverEntry = e === entryEdge && Math.abs(distAlong - e.len * 0.5) < 4.2;

        for (let fl = 1; fl < floors; fl += 1) {
          if (isOverEntry && fl === 1) continue;
          const yBase = plinthH + fl * floorH;

          // 外挑混凝土阳台底板
          collector.slabs.push({
            x: bx + e.nx * (balconyDepth * 0.45),
            y: yBase + 0.08,
            z: bz + e.nz * (balconyDepth * 0.45),
            rotY: e.rotY,
            sx: bayW,
            sy: 0.22,
            sz: balconyDepth,
          });

          // 内凹多格玻璃推拉门阳台壁龛：按确定性哈希分入暖黄亮灯/日光灯/熄灯三组，实现霞光/午夜自然错落的“万家灯火”
          const backEntry = {
            x: bx + e.nx * 0.10,
            y: yBase + floorH * 0.49,
            z: bz + e.nz * 0.10,
            rotY: e.rotY,
            sx: bayW - 0.24,
            sy: floorH * 0.80,
            sz: 1,
          };
          const roomHash = Math.abs((Math.round(bx * 3.1) * 73 + Math.round(bz * 2.7) * 37 + fl * 19 + bi * 11) % 100);
          if (roomHash < 46) collector.backsLitWarm.push(backEntry);
          else if (roomHash < 64) collector.backsLitCool.push(backEntry);
          else collector.backsDark.push(backEntry);

          // 银灰金属横杆阳台护栏（位于阳台外沿，略微加高增强采光层次）
          collector.rails.push({
            x: bx + e.nx * (balconyDepth * 0.90),
            y: yBase + 0.70,
            z: bz + e.nz * (balconyDepth * 0.90),
            rotY: e.rotY,
            sx: bayW - 0.06,
            sy: 1.06,
            sz: 1,
          });

          // 分户竖向混凝土隔板
          if (bi === 0 || (bi % 2 === 1)) {
            const tx = e.dx / e.len;
            const tz = e.dz / e.len;
            const finOff = bayW * 0.5 + 0.14;
            collector.fins.push({
              x: bx + tx * finOff + e.nx * (balconyDepth * 0.42),
              y: yBase + floorH * 0.5,
              z: bz + tz * finOff + e.nz * (balconyDepth * 0.42),
              rotY: e.rotY,
              sx: 0.24,
              sy: floorH - 0.08,
              sz: balconyDepth * 0.84,
            });
          }

          // 每隔一间在阳台旁实墙位布置空调外机搁板 + 白色外机（严格错开阳台推拉门零 Z-fighting）
          if ((bi + fl) % 2 === 0 && actualStep >= 4.2) {
            const tx = e.dx / e.len;
            const tz = e.dz / e.len;
            const shOff = -(bayW * 0.5 + 0.44);
            const sxPos = bx + tx * shOff + e.nx * 0.28;
            const szPos = bz + tz * shOff + e.nz * 0.28;
            collector.acShelves.push({
              x: sxPos,
              y: yBase + 0.85,
              z: szPos,
              rotY: e.rotY,
              sx: 0.90,
              sy: 0.12,
              sz: 0.54,
            });
            collector.acUnits.push({
              x: bx + tx * shOff + e.nx * 0.25,
              y: yBase + 1.18,
              z: bz + tz * shOff + e.nz * 0.25,
              rotY: e.rotY,
              sx: 0.78,
              sy: 0.54,
              sz: 0.34,
            });
          }
        }
      }
    } else {
      // 北侧公共走廊外墙：仅加简洁水平混凝土层间挑板线脚
      for (let fl = 1; fl < floors; fl += 1) {
        const yBase = plinthH + fl * floorH;
        collector.ledges.push({
          x: e.mx + e.nx * 0.16,
          y: yBase + 0.06,
          z: e.mz + e.nz * 0.16,
          rotY: e.rotY,
          sx: Math.max(4, e.len - 1.2),
          sy: 0.18,
          sz: 0.34,
        });
      }
    }
  }
}

export function finalizeDormInstancedMeshes(parentGroup, collector) {
  const dummy = new THREE.Object3D();

  const buildInst = (list, geo, mat, castShadow = true, receiveShadow = true) => {
    if (!list || list.length === 0) return null;
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    inst.castShadow = castShadow;
    inst.receiveShadow = receiveShadow;
    for (let i = 0; i < list.length; i += 1) {
      const u = list[i];
      dummy.position.set(u.x, u.y, u.z);
      dummy.rotation.set(0, u.rotY, 0);
      dummy.scale.set(u.sx, u.sy, u.sz);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    parentGroup.add(inst);
    return inst;
  };

  const slabMat = new THREE.MeshStandardMaterial({ color: '#edeae3', roughness: 0.78, metalness: 0.04 });
  const finMat = new THREE.MeshStandardMaterial({ color: '#e2ddd3', roughness: 0.80, metalness: 0.04 });
  const doorColorTex = getBalconyDoorTexture();
  const backDarkMat = new THREE.MeshStandardMaterial({
    map: doorColorTex,
    roughness: 0.26,
    metalness: 0.28,
    envMapIntensity: 1.4,
  });
  const backLitWarmMat = new THREE.MeshStandardMaterial({
    map: doorColorTex,
    emissive: new THREE.Color('#ffd37a'),
    emissiveMap: getBalconyDoorEmissiveTexture('warm'),
    emissiveIntensity: 0.04,
    roughness: 0.26,
    metalness: 0.26,
    envMapIntensity: 1.4,
  });
  const backLitCoolMat = new THREE.MeshStandardMaterial({
    map: doorColorTex,
    emissive: new THREE.Color('#d8eeff'),
    emissiveMap: getBalconyDoorEmissiveTexture('cool'),
    emissiveIntensity: 0.04,
    roughness: 0.26,
    metalness: 0.26,
    envMapIntensity: 1.4,
  });
  const railMat = new THREE.MeshStandardMaterial({
    map: getBalconyRailingTexture(),
    transparent: true,
    alphaTest: 0.12,
    roughness: 0.36,
    metalness: 0.48,
    side: THREE.DoubleSide,
  });
  const shelfMat = new THREE.MeshStandardMaterial({ color: '#cfd4d8', roughness: 0.72, metalness: 0.10 });
  const acUnitMat = new THREE.MeshStandardMaterial({ color: '#eceee9', roughness: 0.60, metalness: 0.12 });

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const railPlane = new THREE.PlaneGeometry(1, 1);

  buildInst(collector.slabs, unitBox, slabMat, true, true);
  buildInst(collector.backsDark, railPlane, backDarkMat, false, true);
  const warmInst = buildInst(collector.backsLitWarm, railPlane, backLitWarmMat, false, true);
  const coolInst = buildInst(collector.backsLitCool, railPlane, backLitCoolMat, false, true);
  buildInst(collector.rails, railPlane, railMat, false, true);
  buildInst(collector.fins, unitBox, finMat, true, true);
  buildInst(collector.acShelves, unitBox, shelfMat, false, true);
  const blenderAcGeo = getMergedBlenderColorGeometrySync('lego', 'ac_unit');
  if (blenderAcGeo && collector.acUnits.length > 0) {
    const acVertexMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.54,
      metalness: 0.16,
    });
    const acInst = new THREE.InstancedMesh(blenderAcGeo, acVertexMat, collector.acUnits.length);
    acInst.castShadow = true;
    acInst.receiveShadow = true;
    for (let i = 0; i < collector.acUnits.length; i += 1) {
      const u = collector.acUnits[i];
      dummy.position.set(u.x, u.y, u.z);
      dummy.rotation.set(0, u.rotY, 0);
      dummy.scale.set(u.sx / 0.82, u.sy / 0.56, u.sz / 0.34);
      dummy.updateMatrix();
      acInst.setMatrixAt(i, dummy.matrix);
    }
    acInst.instanceMatrix.needsUpdate = true;
    parentGroup.add(acInst);
  } else {
    buildInst(collector.acUnits, unitBox, acUnitMat, true, true);
  }
  buildInst(collector.ledges, unitBox, finMat, false, true);

  // 标记宿舍亮窗材质与实例网格，供 campus.js 按深夜时钟减少亮灯寝室数量（缩 count 即关闭靠后的亮灯寝室）
  backLitWarmMat.userData.isDormLit = true;
  backLitCoolMat.userData.isDormLit = true;
  return {
    mats: [backLitWarmMat, backLitCoolMat],
    litMeshes: [
      warmInst ? { mesh: warmInst, full: warmInst.count } : null,
      coolInst ? { mesh: coolInst, full: coolInst.count } : null,
    ].filter(Boolean),
  };
}

// =========================================================================
// 六校区高频公共教学/学院楼通用入口雨篷与醒目枣红金字楼名牌（人视漫步辨楼）
// =========================================================================
const NON_TEACH_RE = /锅炉|水泵|配电|污水|浴室|仓库|值班|传达室|车棚|配房|垃圾|泵房|变电/;

export function isTeachingEntranceEligible(building) {
  const cat = building.分类 || '';
  const nm = building.名称 || '';
  return cat === '教学办公' && !NON_TEACH_RE.test(nm) && (building.层数 || 0) >= 3;
}

function formatTeachingPlaqueLabel(rawName) {
  const s = String(rawName || '').trim();
  // 去掉括注中的冗余学院全称以保持门匾大字清晰（如 "008立学楼（信息）" -> "立学楼"）
  const noParen = s.replace(/[（(][^）)]*[）)]/g, '').trim();
  const stripped = noParen.replace(/^\d+/, '').trim();
  if (!stripped || /^(教学楼|实验楼|办公楼|综合楼|科研楼|学院楼)$/.test(stripped)) {
    const m = noParen.match(/^0*(\d+)(.*)$/);
    if (m) return `${m[1]}# ${m[2]}`.trim();
    return noParen || s;
  }
  return stripped;
}

export function addTeachingBuildingEntrance(bGroup, building, ring, obb, height, plinthH, mats, darkPortalMat, roads) {
  if (!ring || ring.length < 3) return;
  const areaSign = signedRingArea(ring) >= 0 ? 1 : -1;
  const { dirX, dirZ } = findNearestRoadDir(obb.cx, obb.cz, roads);

  let bestEdge = null;
  let bestScore = -Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 10.5) continue;
    const nx = (dz / len) * areaSign;
    const nz = (-dx / len) * areaSign;
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    const alignRoad = nx * dirX + nz * dirZ;
    const score = alignRoad * 34 + nz * 10 + Math.min(len, 50) * 0.22;
    if (score > bestScore) {
      bestScore = score;
      bestEdge = { mx, mz, nx, nz, len, rotY: Math.atan2(nx, nz) };
    }
  }
  if (!bestEdge) return;

  const pWrap = new THREE.Group();
  pWrap.position.set(bestEdge.mx, 0, bestEdge.mz);
  pWrap.rotation.y = bestEdge.rotY;

  const porchW = Math.min(10.5, Math.max(6.4, bestEdge.len * 0.24));
  const porchD = 2.6;
  const canopyY = Math.min(4.2, Math.max(3.6, plinthH + 3.35));
  // Batch 9：教学楼入口升级为 GLB 钢拉杆玻璃雨棚 + 古典柱础柱头 + 平台侧石栏杆（原子检查缺失时保留原程序化回退）
  const blCan = hasB9Subs('entry_canopy_modern', ['frame', 'glass']);
  const blCap = hasB9Subs('column_capital_classic', ['capital', 'base']);
  const blBal = hasB9Subs('balustrade_stone_seg', ['rail', 'post']);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(porchW, 0.44, porchD), mats.trimMat);
  canopy.position.set(0, canopyY, porchD * 0.48);
  canopy.castShadow = true;
  canopy.receiveShadow = true;

  const szC = porchD / 3.0;
  const zcLocal = -0.03 + 1.50 * szC;
  const zFrontBeam = zcLocal + 1.46 * szC; // GLB 前封口钢梁中心（z_local=1.46）在 pWrap 下的精确位置
  const colTopY = blCan ? canopyY : canopyY - 0.22; // GLB 原点 y=canopyY-1.14 → 钢梁底恰为 canopyY
  const scB = 0.66, scC = 0.76;
  const platTopY = 0.42; // step 顶面（0.21 + 0.42/2）
  const yBase0 = platTopY - 0.002;
  const yCapBot = colTopY - 0.40 * scC;
  const colOffX = blCan ? Math.min(porchW * 0.42, 3.2 * (porchW / 8.0)) : porchW * 0.42;
  const colZ = blCan ? zFrontBeam : porchD * 0.82;

  let shaftYBot = 0, shaftYTop = colTopY;
  if (blCan && blCap) {
    shaftYBot = (yBase0 + 0.34 * scB) - 0.012;
    shaftYTop = yCapBot + 0.03;
  } else {
    shaftYBot = 0;
    shaftYTop = blCap ? colTopY - 0.06 : colTopY;
  }
  if (shaftYTop - shaftYBot < 1.8) { shaftYBot = 0.42; shaftYTop = colTopY; }
  const shaftH = shaftYTop - shaftYBot;

  for (const side of [-1, 1]) {
    const col = blCan
      ? new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, shaftH, 16), mats.trimMat)
      : new THREE.Mesh(new THREE.BoxGeometry(0.42, shaftH, 0.42), mats.trimMat);
    col.position.set(side * colOffX, (shaftYBot + shaftYTop) * 0.5, colZ);
    col.castShadow = true;
    col.receiveShadow = true;
    pWrap.add(col);
  }

  const stepMat = blCan ? (getB9Material('planter_granite_box', 'stone') || mats.plinthMat) : mats.plinthMat;
  const step = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.9, 0.42, porchD + 0.65), stepMat);
  step.position.set(0, 0.21, porchD * 0.5);
  step.receiveShadow = true;
  step.castShadow = true;
  if (blCan) {
    // 两级浅灰花岗岩台阶：下阶踏步台从地面托起上阶，替代原深灰厚黑箱观感（上阶顶面仍严格为 0.42，柱础栏杆基准不变）
    const lowerStep = new THREE.Mesh(new THREE.BoxGeometry(porchW + 2.2, 0.22, porchD + 1.85), stepMat);
    lowerStep.position.set(0, 0.08, porchD * 0.5 + 0.18);
    lowerStep.receiveShadow = true;
    lowerStep.castShadow = true;
    pWrap.add(lowerStep);
  }

  const doorW = Math.min(5.8, porchW * (blCan ? 0.54 : 0.62));
  const doorH = Math.min(3.15, blCan ? canopyY - 0.95 : colTopY - 0.25);
  const door = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.28), darkPortalMat);
  door.position.set(0, 0.42 + doorH * 0.5, 0.14);
  if (blCan) {
    // 浅灰石材门框包边（左右门梃与门楣），使入口呈真实门框造型而非黑蓝薄板
    const frameW = 0.24;
    for (const sxS of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(frameW, doorH + 0.24, 0.44), stepMat);
      jamb.position.set(sxS * (doorW * 0.5 + frameW * 0.5 - 0.01), 0.42 + (doorH + 0.24) * 0.5 - 0.04, 0.15);
      jamb.castShadow = true; jamb.receiveShadow = true;
      pWrap.add(jamb);
    }
    const lintelBar = new THREE.Mesh(new THREE.BoxGeometry(doorW + frameW * 2 + 0.12, 0.24, 0.46), stepMat);
    lintelBar.position.set(0, 0.42 + doorH + 0.12, 0.15);
    lintelBar.castShadow = true; lintelBar.receiveShadow = true;
    pWrap.add(lintelBar);
  }

  const label = formatTeachingPlaqueLabel(building.名称);
  const plaqueW = Math.min(porchW * 0.84, Math.max(4.0, label.length * 0.92));
  const plaque = createSignMesh(label, 'teaching_plaque', blCan ? Math.min(porchW * 0.78, Math.max(3.2, label.length * 0.66)) : plaqueW, blCan ? 0.62 : 1.18, { transparent: false });
  // GLB 模式下楼名牌贴墙嵌装于雨棚上方实墙面（底 canopyY+0.10 高于玻璃顶 canopyY+0.06 4cm，背面嵌墙不悬空不飘）
  // GLB 模式下楼名牌作雨棚前沿楣板招牌立于前封口钢梁顶（底嵌梁顶 1.5cm，距墙 2.5m 与墙面窗框/竖梃永不重叠）
  plaque.position.set(0, blCan ? (canopyY + 0.385) : (canopyY + 0.68), blCan ? (zFrontBeam + 0.01) : porchD * 0.96);
  plaque.userData.noMerge = true;

  if (!blCan) pWrap.add(canopy);
  pWrap.add(step, door, plaque);
  if (blCan) pWrap.userData.b9PreciseCanopy = true;
  bGroup.add(pWrap);

  const cosY = Math.cos(bestEdge.rotY), sinY = Math.sin(bestEdge.rotY);
  const toW = (lx, lz) => [bestEdge.mx + lx * cosY + lz * sinY, bestEdge.mz - lx * sinY + lz * cosY];
  if (blCan) {
    const [wx, wz] = toW(0, zcLocal);
    queueB9Unit(bGroup, 'entry_canopy_modern', [{
      x: wx, y: canopyY - 1.14, z: wz, rotY: bestEdge.rotY, sx: porchW / 8.0, sy: 1, sz: szC,
    }]);
  }
  if (blCap) {
    for (const side of [-1, 1]) {
      const [wx, wz] = toW(side * colOffX, colZ);
      queueB9Sub(bGroup, 'column_capital_classic', 'base', [{ x: wx, y: yBase0, z: wz, rotY: bestEdge.rotY, sx: scB, sy: scB, sz: scB }]);
      queueB9Sub(bGroup, 'column_capital_classic', 'capital', [{
        x: wx, y: yCapBot, z: wz, rotY: bestEdge.rotY, sx: scC, sy: scC, sz: scC,
      }]);
    }
  }
  if (blBal) {
    const halfX = (porchW + 0.9) * 0.5 - 0.16;
    const zEnd = Math.min(porchD + 0.05, colZ - 0.5 * scB - 0.12);
    if (zEnd - 0.45 >= 0.75) {
      for (const side of [-1, 1]) {
        const [x0, z0] = toW(side * halfX, 0.45);
        const [x1, z1] = toW(side * halfX, zEnd);
        queueBalustradeRun(bGroup, x0, z0, x1, z1, platTopY);
      }
    }
  }
}
