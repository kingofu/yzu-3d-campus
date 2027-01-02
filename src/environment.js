// 校园环境与人文景观模块：对照 参考资料/实景参考/ 照片精细还原：
// - 实景南门（浅灰花岗岩微弧门楼 + 金色“扬州大学”大字 + 两侧竖条窗与行人洞口，01/02号图）
// - 实景东门（江南白墙黛瓦古门 + 圆形漏窗 + 黑底金字校匾，03号图）
// - 实景敬文图书馆湖（满池荷叶荷花 + 深木色重檐飞檐水榭亭 + 汉白玉石栏杆桥，07号图）
// - 实景双头球形校园路灯（10号图）、园林石桌石凳（20号图）、水杉/法桐/银杏/垂柳树种（16/18/21号图）
// 严格遵守规矩：允许扬州特色校园两轮电瓶车（骑行与停放），严禁四轮汽车及地图装饰人物插画。
import * as THREE from 'three';
import { addExtraSegment, addExtraRect } from './extra-solids.js';
import {
  getBasketballTexture,
  getBluePoolWarningTexture,
  getCityBlockTexture,
  getChainLinkFenceTexture,
  getGraniteTexture,
  getHehuachiBasketballTexture,
  getHehuachiTennisTexture,
  getJiangyangbeiBasketballTexture,
  getJiangyangnanBasketballTexture,
  getJiangyangnanTennisTexture,
  getJiangyangnanTrackTexture,
  getWenhuiluBasketballTexture,
  getWenhuiluVolleyballTexture,
  getYangzijinBasketballTexture,
  getYangzijinTennisTexture,
  getYangzijinTrackTexture,
  getCoarseGraniteTexture,
  getCurbShadowTexture,
  getGroundBumpMap,
  getGroundTexture,
  getJybMosaicSailTexture,
  getJybSatelliteMosaicTexture,
  getLawnTexture,
  getNoticeBoardSmallTexture,
  getPebblePlazaTexture,
  getPlazaPBRMaps,
  getPlazaTexture,
  getRoadBumpMap,
  getCrispTileRoofTexture,
  getGateTrafficSignTexture,
  getGoldBrassPlaqueTexture,
  getReflectiveWindowTexture,
  getRoadTexture,
  getRoofPBRMaps,
  getRoofTexture,
  getSignTexture,
  getShouxiSingleBasketballTexture,
  getSingleBasketballTexture,
  getSmoothPanelTexture,
  getSoccerTexture,
  getSoftGlowTexture,
  getStoneBumpMap,
  getStoneTexture,
  getTennisTexture,
  getTrackTexture,
  getHehuachiBlueTrackTexture,
  getWetPuddleMaps,
  getWoodSlatBoxTexture,
  loadStaticPbrTexture,
} from './textures.js';
import { ringBounds, ringCenter } from './data.js';
import { SCENIC_WALK_VIEWS, getSnowTier, isPeacefulLitPreset, isPeacefulNightPreset, resolveWeatherPref } from './config.js';
import { GLOBAL_SNOW_UNIFORM, GLOBAL_GROUND_SNOW_UNIFORM, GLOBAL_LAWN_COLOR_UNIFORM, applyRoofSnow, applySignNightGlow } from './hero-helpers.js';
import { createSnowfallSystem } from './snowfall.js';
import { createCampusAtmosphere } from './atmosphere.js';
import RBush from '../vendor/rbush.js';
import { Water } from '../vendor/objects/Water.js';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';
import { yieldFrame } from './frame-yield.js';
import {
  buildBranchTrunkGeometry,
  buildBroadleafCanopyCardsGeo,
  buildMetasequoiaCanopyCardsGeo,
  buildCedarCanopyCardsGeo,
  buildWillowCanopyCardsGeo,
  buildShrubCardsGeo,
  buildGrassTuftCardsGeo,
  buildAncientTreeCardsGeo,
  createRealisticFoliageMaterial,
  getBarkMaterial,
  getHeroFoliageMaterial,
  getBlenderTreePartsSync,
  getBlenderTreeFullTrunkSync,
  getWisteriaCardMaterial,
  getWisteriaFoliageGeos,
  syncWisteriaCardSeason,
} from './foliage-cards.js';
import { getCachedBlenderModelSync, getCachedBlenderSubmeshGeometrySync } from './blender-models.js';


// ---------- Batch 7 园林水景 Blender 挂载辅助（noMerge + 阴影 + InstancedMesh 模块化复用） ----------
function markBlenderNoMerge(rootObj) {
  if (!rootObj) return;
  rootObj.userData.noMerge = true;
  rootObj.traverse((o) => {
    o.userData.noMerge = true;
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
}

function mountBlenderGroup(parent, group, pos = null, scale = null, rotY = null) {
  if (!group) return null;
  if (pos) group.position.set(pos[0], pos[1], pos[2]);
  if (scale) group.scale.set(scale[0], scale[1], scale[2]);
  if (rotY !== null) group.rotation.y = rotY;
  markBlenderNoMerge(group);
  parent.add(group);
  return group;
}

// 提取模板内各子网格相对根组原点的几何/材质/局部矩阵（用于跨模块 InstancedMesh 复用，继承共享 PBR 与烘焙 aoMap）
function getBlenderPartEntries(group) {
  if (!group) return [];
  group.updateMatrixWorld(true);
  const invRoot = group.matrixWorld.clone().invert();
  const entries = [];
  group.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.material) return;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, o.matrixWorld);
    entries.push({ geometry: o.geometry, material: o.material, rel });
  });
  return entries;
}

function buildPartInstancedMeshes(entries, bayMatrices) {
  const list = [];
  if (!entries?.length || !bayMatrices?.length) return list;
  for (const e of entries) {
    const im = new THREE.InstancedMesh(e.geometry, e.material, bayMatrices.length);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < bayMatrices.length; i += 1) {
      m4.multiplyMatrices(bayMatrices[i], e.rel);
      im.setMatrixAt(i, m4);
    }
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = true;
    im.receiveShadow = true;
    im.userData.noMerge = true;
    im.computeBoundingSphere();
    list.push(im);
  }
  return list;
}

function buildWisteriaFoliageInstanced(bayMatrices, parent) {
  if (!bayMatrices?.length) return;
  const { leafGeo, bloomGeo } = getWisteriaFoliageGeos();
  const leafIM = new THREE.InstancedMesh(leafGeo, getWisteriaCardMaterial('leaf'), bayMatrices.length);
  const bloomIM = new THREE.InstancedMesh(bloomGeo, getWisteriaCardMaterial('bloom'), bayMatrices.length);
  bayMatrices.forEach((m4, i) => {
    leafIM.setMatrixAt(i, m4);
    bloomIM.setMatrixAt(i, m4);
  });
  leafIM.instanceMatrix.needsUpdate = true;
  bloomIM.instanceMatrix.needsUpdate = true;
  leafIM.castShadow = true;
  leafIM.receiveShadow = true;
  bloomIM.castShadow = false;
  bloomIM.receiveShadow = true;
  leafIM.userData.noMerge = true;
  bloomIM.userData.noMerge = true;
  leafIM.computeBoundingSphere();
  bloomIM.computeBoundingSphere();
  parent.add(leafIM, bloomIM);
}

let cachedNeutralRoughnessMap = null;
function getNeutralRoughnessMap() {
  if (!cachedNeutralRoughnessMap) {
    const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    tex.needsUpdate = true;
    tex.userData.shared = true;
    cachedNeutralRoughnessMap = tex;
  }
  return cachedNeutralRoughnessMap;
}
import {
  buildAbstractSculptureMesh,
  buildAvenueMarker,
  buildCauldronMesh,
  buildEternalSongMesh,
  buildJynMarxEngelsStatueMesh,
  buildMottoStoneMesh,
  buildStatueMesh,
  buildYzjCalligraphySculptureMesh,
} from './statues.js';
import { addCampusMicroLandscape } from './micro-landscape.js';
import { hasB9Subs, queueB9Unit, flushB9 } from './arch-lego.js';

function shapeFromRing(ring) {
  const shape = new THREE.Shape();
  ring.forEach(([x, z], idx) => {
    if (idx === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

function smoothRingFromRing(ring) {
  const pts = ring.map(([x, z]) => new THREE.Vector2(x, -z));
  const curve = new THREE.SplineCurve([...pts, pts[0]]);
  const sampled = curve.getPoints(Math.max(36, ring.length * 5));
  return sampled.map((p) => [p.x, -p.y]);
}

function smoothShapeFromRing(ring) {
  const pts = ring.map(([x, z]) => new THREE.Vector2(x, -z));
  const curve = new THREE.SplineCurve([...pts, pts[0]]);
  const sampled = curve.getPoints(Math.max(36, ring.length * 5));
  const shape = new THREE.Shape(sampled);
  shape.closePath();
  return shape;
}

function pointNearBridges(x, z, bridges, extraLat = 2.4, extraLen = 1.6) {
  if (!bridges || bridges.length === 0) return false;
  for (const br of bridges) {
    if (br.kind === 'circle') {
      if (Math.hypot(x - br.cx, z - br.cz) <= (br.radius || 4) + extraLat) return true;
      continue;
    }
    const vx = x - br.x0;
    const vz = z - br.z0;
    const proj = vx * br.dx + vz * br.dz;
    if (proj < -extraLen || proj > br.len + extraLen) continue;
    const lat = Math.abs(vx * br.rx + vz * br.rz);
    if (lat <= br.fullHalfWidth + extraLat) return true;
  }
  return false;
}

// 保护全 6 校区“人视漫步”默认出生点与开屏主视线走廊（彻底杜绝随机树木/路灯长在镜头正前方挡画面）
function pointInWalkSightline(x, z, walkView, spawnRadius = 9.5, corridorHalfW = 6.2) {
  if (!walkView || !walkView.spawn || !walkView.lookAt) return false;
  const [sx, sz] = walkView.spawn;
  if (Math.hypot(x - sx, z - sz) < spawnRadius) return true;
  const tx = walkView.lookAt[0];
  const tz = walkView.lookAt[2];
  const dx = tx - sx;
  const dz = tz - sz;
  const totalLen = Math.hypot(dx, dz);
  if (totalLen < 4) return false;
  const clearLen = Math.min(38, Math.max(12, totalLen - 6));
  const ex = sx + (dx / totalLen) * clearLen;
  const ez = sz + (dz / totalLen) * clearLen;
  return distToSegment(x, z, sx, sz, ex, ez) < corridorHalfW;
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

function distToRingEdge(px, pz, ring) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const d = distToSegment(px, pz, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}

// 零外部依赖几何体合并工具：保留 position / normal / color，供风格化多球簇树冠与多层荷花复用
function mergeSimpleGeometries(rawGeos) {
  const geos = rawGeos.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of geos) totalVerts += g.attributes.position.count;
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (const g of geos) {
    const pos = g.attributes.position;
    if (!g.attributes.normal) g.computeVertexNormals();
    const norm = g.attributes.normal;
    const col = g.attributes.color;
    for (let i = 0; i < pos.count; i += 1) {
      const dst = (offset + i) * 3;
      positions[dst] = pos.getX(i);
      positions[dst + 1] = pos.getY(i);
      positions[dst + 2] = pos.getZ(i);
      normals[dst] = norm.getX(i);
      normals[dst + 1] = norm.getY(i);
      normals[dst + 2] = norm.getZ(i);
      if (col) {
        colors[dst] = col.getX(i);
        colors[dst + 1] = col.getY(i);
        colors[dst + 2] = col.getZ(i);
      } else {
        colors[dst] = 1;
        colors[dst + 1] = 1;
        colors[dst + 2] = 1;
      }
    }
    offset += pos.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return merged;
}

// 跨校区共享的环境 uniform 与材质缓存：
// 切校区时旧场景材质会被 dispose，共享材质（userData.shared）不被释放，其贴图与已编译着色器程序可跨校区复用。
const SHARED_ENV_UNIFORMS = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(290, 295, 210).normalize() },
  uBacklightColor: { value: new THREE.Color('#24300d') },
  uCloudShadow: { value: 0.11 },
  uHorizonBlend: { value: new THREE.Color('#dce9ee') },
  uSnowBlend: { value: 0.0 },
  uRoofSnow: { value: 0.0 },
  uRain: { value: 0.0 },
  uWindBoost: { value: 1.0 },
  uSkyFillColor: { value: new THREE.Color().setRGB(0.24, 0.32, 0.25) },
  uSeasonShift: { value: 0.0 },
  uWinterFactor: { value: 0.0 },
  uQuakeShake: { value: 0.0 },
  uTornadoPos: { value: new THREE.Vector4(0, 0, 120, 0) },
  uMudFlow: { value: new THREE.Vector4(1, 0, 0, 0) },
};
const SHARED_WATER_UNIFORMS = {
  uTime: SHARED_ENV_UNIFORMS.uTime,
  uShallowColor: { value: new THREE.Color('#58866c') },
  uDeepColor: { value: new THREE.Color('#244b48') },
  uSkyTop: { value: new THREE.Color('#2e72bd') },
  uSkyMid: { value: new THREE.Color('#86bee6') },
  uSkyHorizon: { value: new THREE.Color('#eef2ea') },
  uSunDir: SHARED_ENV_UNIFORMS.uSunDir,
  uSunColor: { value: new THREE.Color('#fff0d0') },
  uRain: { value: 0.0 },
  uLakeSeiche: { value: 0.0 },
  uLakeMud: { value: 0.0 },
};
const sharedEnvMatCache = new Map();
function getSharedEnvMat(key, factory) {
  if (sharedEnvMatCache.has(key)) return sharedEnvMatCache.get(key);
  const mat = factory();
  if (!mat.userData) mat.userData = {};
  mat.userData.shared = true;
  sharedEnvMatCache.set(key, mat);
  return mat;
}
function resetSharedEnvUniforms() {
  const e = SHARED_ENV_UNIFORMS;
  e.uTime.value = 0;
  e.uSunDir.value.set(290, 295, 210).normalize();
  e.uBacklightColor.value.set('#24300d');
  e.uCloudShadow.value = 0.11;
  e.uHorizonBlend.value.set('#dce9ee');
  e.uSnowBlend.value = 0.0;
  e.uRoofSnow.value = 0.0;
  e.uRain.value = 0.0;
  e.uWindBoost.value = 1.0;
  e.uSkyFillColor.value.setRGB(0.24, 0.32, 0.25);
  e.uSeasonShift.value = 0.0;
  e.uWinterFactor.value = 0.0;
  e.uQuakeShake.value = 0.0;
  e.uTornadoPos.value.set(0, 0, 120, 0);
  e.uMudFlow.value.set(1, 0, 0, 0);
  const w = SHARED_WATER_UNIFORMS;
  w.uShallowColor.value.set('#58866c');
  w.uDeepColor.value.set('#244b48');
  w.uSkyTop.value.set('#2e72bd');
  w.uSkyMid.value.set('#86bee6');
  w.uSkyHorizon.value.set('#eef2ea');
  w.uSunColor.value.set('#fff0d0');
  w.uRain.value = 0.0;
  w.uLakeSeiche.value = 0.0;
  w.uLakeMud.value = 0.0;
}

// 为大地/草坪注入飘动云影、大尺度有机草斑与远景无摩尔纹雾化过渡
function updateGroundFadeUniforms(material, cx, cz, fadeStart, fadeEnd) {
  if (!material.userData.groundFade) {
    material.userData.groundFade = {
      center: { value: new THREE.Vector2(cx, cz) },
      start: { value: fadeStart },
      end: { value: fadeEnd },
    };
  } else {
    material.userData.groundFade.center.value.set(cx, cz);
    material.userData.groundFade.start.value = fadeStart;
    material.userData.groundFade.end.value = fadeEnd;
  }
}
function applyGroundAtmosphere(material, envUniforms, { isOuter = false, cx = 0, cz = 0, fadeStart = 420, fadeEnd = 1050 } = {}) {
  if (isOuter) updateGroundFadeUniforms(material, cx, cz, fadeStart, fadeEnd);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uEnvTime = envUniforms.uTime;
    shader.uniforms.uCloudShadow = envUniforms.uCloudShadow;
    shader.uniforms.uHorizonBlend = envUniforms.uHorizonBlend;
    shader.uniforms.uSnowBlend = envUniforms.uSnowBlend;
    if (isOuter && material.userData.groundFade) {
      shader.uniforms.uOuterFadeCenter = material.userData.groundFade.center;
      shader.uniforms.uOuterFadeStart = material.userData.groundFade.start;
      shader.uniforms.uOuterFadeEnd = material.userData.groundFade.end;
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGroundWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    const outerFadeDecl = isOuter
      ? `
        uniform vec2 uOuterFadeCenter;
        uniform float uOuterFadeStart;
        uniform float uOuterFadeEnd;`
      : '';
    const outerFadeGlsl = isOuter
      ? `
        float distOut = length(vGroundWorld.xz - uOuterFadeCenter);
        float outFade = smoothstep(uOuterFadeStart, uOuterFadeEnd, distOut);
        diffuseColor.rgb = mix(diffuseColor.rgb, uHorizonBlend, outFade * 0.78);
      `
      : '';
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uEnvTime;
        uniform float uCloudShadow;
        uniform vec3 uHorizonBlend;
        uniform float uSnowBlend;
        varying vec3 vGroundWorld;${outerFadeDecl}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 gwp = vGroundWorld.xz;
        // 多尺度柔和草地生态色斑与冷暖色相偏移（消除大面积纯平绿板与摩尔纹）
        float macroA = sin(gwp.x * 0.017 + cos(gwp.y * 0.014) * 1.4) * cos(gwp.y * 0.019 - sin(gwp.x * 0.012) * 1.1);
        float macroB = sin(gwp.x * 0.048 - gwp.y * 0.039) * 0.5;
        float macroC = cos(gwp.x * 0.115 + gwp.y * 0.097) * sin(gwp.x * 0.072 - gwp.y * 0.128);
        float patchMix = clamp(0.5 + macroA * 0.34 + macroB * 0.22 + macroC * 0.14, 0.0, 1.0);
        vec3 grassTint = mix(vec3(0.90, 0.99, 0.93), vec3(1.06, 1.03, 0.92), patchMix);
        diffuseColor.rgb *= grassTint * (0.95 + macroA * 0.055 + macroC * 0.032);
        // 冬季积雪覆地（零贴图切换、零重编译，保留微起伏雪面层次）
        if (uSnowBlend > 0.001) {
          vec3 snowCol = mix(vec3(0.84, 0.89, 0.94), vec3(0.96, 0.98, 1.00), patchMix);
          diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, uSnowBlend);
        }
        // 缓慢漂移的大片柔和云影
        vec2 cpos = gwp * 0.0052 + vec2(uEnvTime * 0.032, uEnvTime * 0.013);
        float cWave = sin(cpos.x) * cos(cpos.y * 1.15) * 0.55 + sin(cpos.x * 1.73 - cpos.y * 1.37 + 1.2) * 0.45;
        float cMask = smoothstep(0.18, 0.78, cWave);
        diffuseColor.rgb *= (1.0 - cMask * uCloudShadow);
        ${outerFadeGlsl}`
      );
  };
  material.customProgramCacheKey = () => (isOuter ? 'ground_atmo_outer_v2' : 'ground_atmo_campus_v2');
  return material;
}

// 1. 远景大地、校园绿地底盘、远景扬州城市天际线剪影与边界围墙
function addTerrainAndBoundary(group, data, bounds, envUniforms) {
  // 估算：外围大地覆盖校园四周各 1100 米，远端自然溶入地平线雾色
  const outerSpan = Math.max(bounds.width, bounds.depth);
  const outerGeo = new THREE.PlaneGeometry(bounds.width + 2200, bounds.depth + 2200);
  outerGeo.rotateX(-Math.PI / 2);
  const outerMat = getSharedEnvMat('terrain_outer', () => applyGroundAtmosphere(
    new THREE.MeshStandardMaterial({
      map: getGroundTexture(),
      color: '#9ca898',
      roughness: 0.96,
      metalness: 0.0,
    }),
    envUniforms,
    { isOuter: true }
  ));
  updateGroundFadeUniforms(outerMat, bounds.cx, bounds.cz, outerSpan * 0.52, outerSpan * 1.35 + 480);
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  const oPos = outerGeo.attributes.position;
  const oUv = outerGeo.attributes.uv;
  for (let i = 0; i < oPos.count; i += 1) {
    oUv.setXY(i, oPos.getX(i) / (36 * 28), oPos.getZ(i) / (36 * 28));
  }
  oUv.needsUpdate = true;
  outerMesh.position.set(bounds.cx, -0.14, bounds.cz);
  outerMesh.receiveShadow = true;
  group.add(outerMesh);

  const campusMats = [];
  const hedgeMats = [];
  let outerGroveInst = null;
  let outerGroveCount = 0;
  let hillMat = null;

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
    const campusMat = getSharedEnvMat('terrain_campus', () => applyGroundAtmosphere(
      new THREE.MeshStandardMaterial({
        map: getGroundTexture(),
        bumpMap: getGroundBumpMap(),
        bumpScale: 0.048,
        color: '#94aa66',
        roughness: 0.94,
      }),
      envUniforms,
      { isOuter: false }
    ));
    const campusMesh = new THREE.Mesh(campusGeo, campusMat);
    campusMesh.position.y = 0.0;
    campusMesh.receiveShadow = true;
    campusMats.push(campusMat);
    group.add(campusMesh);

    // 校外远景扬州城市体块剪影 + 远山轮廓环（消除“浮在无限绿纸板上”的空旷感）
    const boundaryRing = item.轮廓;
    let hSeed = 7788991;
    const hRand = () => {
      hSeed = (hSeed * 1664525 + 1013904223) >>> 0;
      return hSeed / 4294967296;
    };
    const cityBlocks = [];
    const outerGroves = [];
    const waterRings = (data.水系 || []).map((w) => w.轮廓).filter((r) => r && r.length >= 3);
    const nearAnyWater = (px, pz, margin) => waterRings.some(
      (wr) => pointInPoly(px, pz, wr) || distToPolyEdges(px, pz, wr) < margin
    );
    const baseR = Math.max(bounds.width, bounds.depth) * 0.54 + 42;
    const maxR = baseR + 460;
    for (let k = 0; k < 560 && cityBlocks.length < 280; k += 1) {
      const ang = (k / 560) * Math.PI * 2 + (hRand() - 0.5) * 0.14;
      const dist = baseR + Math.pow(hRand(), 0.78) * (maxR - baseR);
      const bx = bounds.cx + Math.cos(ang) * dist;
      const bz = bounds.cz + Math.sin(ang) * dist;
      if (pointInPoly(bx, bz, boundaryRing)) continue;
      if (distToRingEdge(bx, bz, boundaryRing) < 34) continue;
      if (nearAnyWater(bx, bz, 14)) continue;
      if (data.元信息?.校区id === 'shouxi' && bx > 330 && bx < 760 && bz > -145 && bz < 135) continue;
      if (data.元信息?.校区id === 'hehuachi' && bx > 400 && bx < 680 && bz > -20 && bz < 235) continue;
      const bw = 16 + hRand() * 30;
      const bd = 14 + hRand() * 24;
      const bh = 10 + Math.pow(hRand(), 1.3) * 34;
      cityBlocks.push({ x: bx, z: bz, w: bw, h: bh, d: bd, rot: (Math.floor(hRand() * 4) * Math.PI) / 4 + (hRand() - 0.5) * 0.18 });
    }
    for (let k = 0; k < 220 && outerGroves.length < 110; k += 1) {
      const ang = hRand() * Math.PI * 2;
      // 紧贴外围林带与城市体块边缘成林，避免远处空地漂浮孤立绿点
      const dist = baseR - 6 + hRand() * 145;
      const gx = bounds.cx + Math.cos(ang) * dist;
      const gz = bounds.cz + Math.sin(ang) * dist;
      if (pointInPoly(gx, gz, boundaryRing)) continue;
      if (distToRingEdge(gx, gz, boundaryRing) < 22) continue;
      if (nearAnyWater(gx, gz, 10)) continue;
      if (data.元信息?.校区id === 'hehuachi' && gx > 410 && gx < 565 && gz > -5 && gz < 210) continue;
      outerGroves.push({ x: gx, z: gz, s: 6.2 + hRand() * 6.8 });
    }

    const dummy = new THREE.Object3D();
    const cCol = new THREE.Color();
    if (cityBlocks.length > 0) {
      const blockGeo = new THREE.BoxGeometry(1, 1, 1);
      const blockMat = getSharedEnvMat('terrain_city_block', () => new THREE.MeshStandardMaterial({
        map: getCityBlockTexture(),
        roughness: 0.94,
        metalness: 0.02,
      }));
      const blockInst = new THREE.InstancedMesh(blockGeo, blockMat, cityBlocks.length);
      const blockPalette = ['#c2c8ce', '#c7cbc6', '#bcc3ca', '#ccc9c2', '#b8c0c8'];
      cityBlocks.forEach((b, idx) => {
        dummy.position.set(b.x, b.h * 0.5 - 0.2, b.z);
        dummy.rotation.set(0, b.rot, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        blockInst.setMatrixAt(idx, dummy.matrix);
        cCol.set(blockPalette[idx % blockPalette.length]);
        blockInst.setColorAt(idx, cCol);
      });
      blockInst.instanceMatrix.needsUpdate = true;
      blockInst.instanceColor.needsUpdate = true;
      group.add(blockInst);
    }

    // 取消校外无干孤立悬浮树团，改由远景带窗格建筑体量与平滑雾化天际线衔接（彻底根除悬浮绿球穿帮）

    // 远景蜀冈与瘦西湖淡雾远山剪影环（估算半径 1350m）
    const hillR = Math.max(1250, outerSpan * 1.32);
    const hillSegs = 96;
    const hillGeo = new THREE.CylinderGeometry(hillR, hillR, 1, hillSegs, 1, true);
    const hPos = hillGeo.attributes.position;
    for (let i = 0; i < hPos.count; i += 1) {
      const y = hPos.getY(i);
      const x = hPos.getX(i);
      const z = hPos.getZ(i);
      const ang = Math.atan2(z, x);
      if (y > 0) {
        const ridge = 24 + Math.sin(ang * 5.0 + 0.7) * 14 + Math.sin(ang * 11.0 - 1.4) * 8 + Math.cos(ang * 19.0) * 4;
        hPos.setY(i, Math.max(10, ridge));
      } else {
        hPos.setY(i, -4);
      }
    }
    hillGeo.computeVertexNormals();
    hillMat = getSharedEnvMat('terrain_hill', () => new THREE.MeshBasicMaterial({
      color: '#9db4bd',
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.42,
      fog: true,
      depthWrite: false,
    }));
    const hillMesh = new THREE.Mesh(hillGeo, hillMat);
    hillMesh.position.set(bounds.cx, 0, bounds.cz);
    group.add(hillMesh);

    // 校园边界绿篱与东侧白墙黛瓦景墙：使用 InstancedMesh 合批渲染并避让校门豁口
    const hedgeMat = getSharedEnvMat('terrain_hedge', () => new THREE.MeshStandardMaterial({ color: '#4d7c58', roughness: 0.92 }));
    hedgeMats.push(hedgeMat);
    const eastWallMat = getSharedEnvMat('terrain_east_wall', () => new THREE.MeshStandardMaterial({ color: '#f0eee8', roughness: 0.84 }));
    const tileCapMat = getSharedEnvMat('terrain_east_wall_tile', () => new THREE.MeshStandardMaterial({ color: '#333b42', roughness: 0.78 }));
    const hedgeSegs = [];
    const eastSegs = [];
    const hhcEastFenceSegs = [];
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
        const isHhcEastWall = data.元信息?.校区id === 'hehuachi' && mx > 358 && mz > -265 && mz < 5;
        const isWhlStreetWall = data.元信息?.校区id === 'wenhuilu' && ((mx > 305 && mz > -396 && mz < 438) || (mz > 434 && mx > -305 && mx < 396));
        const isYzjStreetWall = data.元信息?.校区id === 'yangzijin' && (mz > 360 || mx < -500 || mx > 520);
        const inHhcEastGate = isHhcEastWall && mz > -123.5 && mz < -104.0 && mx > 370;
        const inWhl005Gate = isWhlStreetWall && mx > 302 && mx < 318 && mz > 436;
        const nearGate = isHhcEastWall
          ? inHhcEastGate
          : inWhl005Gate || (data.校门 || []).some(
            (g) => Math.hypot(mx - g.位置[0], mz - g.位置[1]) < g.宽度米 * (isWhlStreetWall ? 0.58 : (isYzjStreetWall ? 0.62 : 0.68)) + (isWhlStreetWall ? 2.8 : 3.2)
          );
        const inWater = (data.水系 || []).some((w) => pointInPoly(mx, mz, w.轮廓));
        if (nearGate || inWater) continue;

        const isEastWall = data.元信息?.校区id === 'shouxi' && mx > 250 && mz > -120 && mz < 170;
        if (isHhcEastWall || isWhlStreetWall || isYzjStreetWall) hhcEastFenceSegs.push({ mx, mz, segLen, rotY, x1, z1, x2, z2, t, totalLen });
        else (isEastWall ? eastSegs : hedgeSegs).push({ mx, mz, segLen, rotY });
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
    if (hhcEastFenceSegs.length > 0) {
      // 荷花池东侧沿大学南路连续浅米砖基 + 黑铁镂空栅栏（严格对齐 CAMPUS_BOUNDARY）
      const ironFenceMat = getSharedEnvMat('gate_iron', () => new THREE.MeshStandardMaterial({ color: '#2b3238', roughness: 0.45, metalness: 0.65 }));
      const baseInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.44, 0.72, 1), eastWallMat, hhcEastFenceSegs.length);
      baseInst.castShadow = true;
      baseInst.receiveShadow = true;
      const railInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.08, 1), ironFenceMat, hhcEastFenceSegs.length * 2);
      const picketList = [];
      hhcEastFenceSegs.forEach((seg, idx) => {
        wallDummy.position.set(seg.mx, 0.36, seg.mz);
        wallDummy.rotation.set(0, seg.rotY, 0);
        wallDummy.scale.set(1, 1, seg.segLen + 0.14);
        wallDummy.updateMatrix();
        baseInst.setMatrixAt(idx, wallDummy.matrix);

        [0.84, 1.96].forEach((ry, ri) => {
          wallDummy.position.set(seg.mx, ry, seg.mz);
          wallDummy.scale.set(1, 1, seg.segLen + 0.10);
          wallDummy.updateMatrix();
          railInst.setMatrixAt(idx * 2 + ri, wallDummy.matrix);
        });

        const dx = Math.sin(seg.rotY);
        const dz = Math.cos(seg.rotY);
        const nP = Math.max(2, Math.round(seg.segLen / 0.42));
        for (let pi = 0; pi < nP; pi += 1) {
          const off = -seg.segLen * 0.5 + ((pi + 0.5) / nP) * seg.segLen;
          picketList.push({ x: seg.mx + dx * off, z: seg.mz + dz * off, rotY: seg.rotY });
        }
      });
      baseInst.instanceMatrix.needsUpdate = true;
      railInst.instanceMatrix.needsUpdate = true;
      const picketInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1.24, 0.05), ironFenceMat, picketList.length);
      picketList.forEach((p, idx) => {
        wallDummy.position.set(p.x, 1.40, p.z);
        wallDummy.rotation.set(0, p.rotY, 0);
        wallDummy.scale.set(1, 1, 1);
        wallDummy.updateMatrix();
        picketInst.setMatrixAt(idx, wallDummy.matrix);
      });
      picketInst.instanceMatrix.needsUpdate = true;
      group.add(baseInst, railInst, picketInst);
    }
  }
  return { outerMat, campusMats, hedgeMats, outerGroveInst, outerGroveCount, hillMat };
}

// 2. 校园广场与绿地草坪
function scalePlaneUV(geo, repeatX, repeatY) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * repeatX, uv.getY(i) * repeatY);
  }
  uv.needsUpdate = true;
}

function addPlazasAndGreens(group, data, wettableList = null, envUniforms = null) {
  const plazaTex = getPlazaTexture();
  const plazaPbr = getPlazaPBRMaps();
  const lawnTex = getLawnTexture();
  const lotTex = getRoadTexture('secondary');
  const lotBump = getRoadBumpMap('secondary');
  const axisCedarInsts = [];
  const sharedPlazaMat = getSharedEnvMat('plaza_shared', () => new THREE.MeshStandardMaterial({
    map: getPlazaTexture(),
    bumpMap: getPlazaPBRMaps().bumpMap,
    bumpScale: 0.045,
    roughnessMap: getPlazaPBRMaps().roughnessMap,
    roughness: 0.9,
    envMapIntensity: 0.6,
  }));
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
    // 瘦西湖 敬文图书馆广场 清晰深灰花岗岩格纹分隔条与边框（抬升至主干道 0.15m 之上、人行道 0.178m 之下避免被压盖）
    if (data.元信息?.校区id === 'shouxi' && plaza.名称 === '敬文图书馆广场') {
      mesh.position.y = 0.156;
      const stripMat = getSharedEnvMat('sx_lib_plaza_grid', () => new THREE.MeshStandardMaterial({ color: '#9ca2a8', roughness: 0.84 }));
      const gridGeos = [];
      for (let gx = 40; gx <= 104; gx += 8) {
        const g = new THREE.BoxGeometry(0.22, 0.03, 14.0);
        g.translate(gx, 0.170, 17);
        gridGeos.push(g);
      }
      for (let gz = 10; gz <= 24; gz += 7) {
        const g = new THREE.BoxGeometry(64.2, 0.03, 0.22);
        g.translate(72, 0.170, gz);
        gridGeos.push(g);
      }
      group.add(new THREE.Mesh(mergeSimpleGeometries(gridGeos), stripMat));
    }
  }

  const lawnMats = [];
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
    const gMat = getSharedEnvMat(isForest ? 'plaza_lawn_forest' : 'plaza_lawn', () => {
      const m = new THREE.MeshStandardMaterial({
        map: getLawnTexture(),
        bumpMap: getGroundBumpMap(),
        bumpScale: 0.028,
        color: isForest ? '#94b885' : '#a9ca97',
        roughness: 0.95,
      });
      if (envUniforms) applyGroundAtmosphere(m, envUniforms, { isOuter: false });
      return m;
    });
    lawnMats.push({ mat: gMat, isForest });
    const mesh = new THREE.Mesh(geo, gMat);
    mesh.position.y = 0.048;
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
    const neutralRough = getNeutralRoughnessMap();
    const padMat = getSharedEnvMat('parking_pad', () => new THREE.MeshStandardMaterial({
      map: getRoadTexture('secondary'),
      bumpMap: getRoadBumpMap('secondary'),
      roughnessMap: getNeutralRoughnessMap(),
      bumpScale: 0.04,
      color: '#dfe2e4',
      roughness: 0.88,
      envMapIntensity: 0.55,
    }));
    const padMesh = new THREE.Mesh(padGeo, padMat);
    if (wettableList) {
      wettableList.push({
        mat: padMat,
        kind: 'road',
        dryColor: '#dfe2e4',
        dryBump: lotBump,
        dryRough: neutralRough,
        dryBumpScale: 0.04,
        dryRoughness: 0.88,
      });
    }
    padMesh.receiveShadow = true;
    padGroup.add(padMesh);
    if (lotItem.划线) {
      const lineMat = getSharedEnvMat('parking_line', () => new THREE.MeshBasicMaterial({ color: '#f4f6f7', transparent: true, opacity: 0.85 }));
      const bayStep = pd < 8.5 ? 2.6 : 5.0;
      const tickLen = pd < 8.5 ? pd * 0.72 : Math.min(4.2, pd * 0.35);
      const tickZ = pd < 8.5 ? 0 : -pd * 0.28;
      for (let sx = -pw * 0.44; sx <= pw * 0.44 + 0.01; sx += bayStep) {
        const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.16, tickLen), lineMat);
        tick.rotation.x = -Math.PI / 2;
        tick.position.set(sx, 0.022, tickZ);
        padGroup.add(tick);
      }
    }
    // 瘦西湖 008 教学楼南侧停车场（2027-01-01 移围墙外，z≈265~283）4 连跨白色弧形张拉膜钢架充电车棚（对照 Esri z19 卫星屋面与抖音 v3_beautiful 实景）
    if (data.元信息?.校区id === 'shouxi' && Math.hypot(lotItem.位置[0] + 49, lotItem.位置[1] - 274) < 10) {
      const shedPostMat = getSharedEnvMat('sx_shed_post', () => new THREE.MeshStandardMaterial({ color: '#3b4248', roughness: 0.48, metalness: 0.58 }));
      const shedMembraneMat = getSharedEnvMat('sx_shed_mem', () => new THREE.MeshStandardMaterial({ color: '#f2f4f6', roughness: 0.62, side: THREE.DoubleSide }));
      const shedChargerMat = getSharedEnvMat('sx_shed_chg', () => new THREE.MeshStandardMaterial({ color: '#2b6cb0', roughness: 0.42 }));
      const postGeos = [];
      const chgGeos = [];
      const canopyGeo = new THREE.CylinderGeometry(2.6, 2.6, 11.4, 16, 1, true, -Math.PI * 0.34, Math.PI * 0.68);
      canopyGeo.rotateZ(Math.PI / 2);
      for (const sx of [-21.9, -7.3, 7.3, 21.9]) {
        const mem = new THREE.Mesh(canopyGeo, shedMembraneMat);
        mem.position.set(sx, 0.85, -6.0);
        mem.scale.set(1, 0.92, 0.92);
        mem.castShadow = true; mem.receiveShadow = true;
        padGroup.add(mem);
        for (const ox of [-4.2, 0, 4.2]) {
          const p = new THREE.BoxGeometry(0.16, 2.75, 0.16);
          p.translate(sx + ox, 1.38, -8.2);
          postGeos.push(p);
          const arm = new THREE.BoxGeometry(0.12, 0.14, 3.8);
          arm.rotateX(-0.18);
          arm.translate(sx + ox, 2.95, -4.9);
          postGeos.push(arm);
          const chg = new THREE.BoxGeometry(0.28, 1.15, 0.22);
          chg.translate(sx + ox, 0.58, -7.0);
          chgGeos.push(chg);
        }
      }
      padGroup.add(
        new THREE.Mesh(mergeSimpleGeometries(postGeos), shedPostMat),
        new THREE.Mesh(mergeSimpleGeometries(chgGeos), shedChargerMat)
      );
    }
    group.add(padGroup);
  }

  // 数据驱动对称中轴迎宾广场
  const kerbMat = getSharedEnvMat('axis_kerb', () => new THREE.MeshStandardMaterial({ color: '#e8e5dc', roughness: 0.75 }));
  const lawnMat = getSharedEnvMat('axis_lawn', () => {
    const m = new THREE.MeshStandardMaterial({ map: getLawnTexture(), color: '#cfe4bf', roughness: 0.92 });
    if (envUniforms) applyGroundAtmosphere(m, envUniforms, { isOuter: false });
    return m;
  });
  const lawnSideMat = getSharedEnvMat('axis_lawn_side', () => new THREE.MeshStandardMaterial({ color: '#5b944c', roughness: 0.92 }));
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
      const isShouxiAxis = data.元信息?.校区id === 'shouxi' && ax.名称 === '南门中轴广场';
      for (const side of [-1, 1]) {
        const lx = side * 间距;
        if (isShouxiAxis) {
          // 瘦西湖南门中轴对称草坪：圆角花岗岩缘石 + 绿茵 + 弯曲红叶石楠/黄杨彩叶灌木带 + 对称锥形深绿雪松
          const makeRoundShape = (w, l, r) => {
            const hw = w * 0.5; const hl = l * 0.5;
            const sh = new THREE.Shape();
            sh.moveTo(-hw + r, -hl); sh.lineTo(hw - r, -hl);
            sh.quadraticCurveTo(hw, -hl, hw, -hl + r);
            sh.lineTo(hw, hl - r);
            sh.quadraticCurveTo(hw, hl, hw - r, hl);
            sh.lineTo(-hw + r, hl);
            sh.quadraticCurveTo(-hw, hl, -hw, hl - r);
            sh.lineTo(-hw, -hl + r);
            sh.quadraticCurveTo(-hw, -hl, -hw + r, -hl);
            return sh;
          };
          const curbGeo = new THREE.ExtrudeGeometry(makeRoundShape(宽 + 0.8, 长 + 0.8, 4.8), { depth: 0.24, bevelEnabled: false });
          curbGeo.rotateX(-Math.PI / 2);
          const curb = new THREE.Mesh(curbGeo, kerbMat);
          curb.position.set(lx, 0.06, 中心z);
          curb.receiveShadow = true;
          const turfGeo = new THREE.ExtrudeGeometry(makeRoundShape(宽, 长, 4.4), { depth: 0.26, bevelEnabled: false });
          turfGeo.rotateX(-Math.PI / 2);
          const turfTop = new THREE.Mesh(turfGeo, lawnMat);
          turfTop.position.set(lx, 0.08, 中心z);
          turfTop.receiveShadow = true;
          axisGroup.add(curb, turfTop);

          // 瘦西湖南门中轴对称草坪：真实层叠松针雪松（替换旧版纯色锥体）
          const axisCedarMat = envUniforms
            ? createRealisticFoliageMaterial(envUniforms, { species: 'cedar', windAmp: 0.11, windMinY: 2.2, alphaTest: 0.42, roughness: 0.78, deciduous: false })
            : getSharedEnvMat('sx_axis_cedar', () => new THREE.MeshStandardMaterial({ color: '#395a38', roughness: 0.86 }));
          const blAxisCedar = getBlenderTreePartsSync('tree_cedar');
          const useBlAxisCedar = Boolean(blAxisCedar?.trunkGeo && blAxisCedar?.crownGeo);
          const axisBarkMat = getBarkMaterial('cedar', envUniforms, useBlAxisCedar ? { vertexColors: true } : undefined);
          const axisCedarGeo = useBlAxisCedar ? blAxisCedar.crownGeo : buildCedarCanopyCardsGeo(913);
          const axisTrunkGeo = useBlAxisCedar ? blAxisCedar.trunkGeo : buildBranchTrunkGeometry({ trunkH: 9.35, trunkR: 0.26, topRadiusRatio: 0.08, baseY: 0.0, branches: 12, branchStartY: 2.6, branchSpanY: 5.8, branchLen: 1.65, taperBranches: true, seed: 917, barkRepeatY: 3.5 });
          const czList = [-28, -14, 0, 14, 28];
          const axisTrkInst = new THREE.InstancedMesh(axisTrunkGeo, axisBarkMat, czList.length);
          const axisCdrInst = new THREE.InstancedMesh(axisCedarGeo, axisCedarMat, czList.length);
          const axDummy = new THREE.Object3D();
          const axCol = new THREE.Color();
          const axPal = ['#3f633b', '#496e42', '#355834', '#4e7346', '#3d603a'];
          czList.forEach((czOff, ci) => {
            axDummy.position.set(lx + side * 0.5, 0.22, 中心z + czOff);
            axDummy.rotation.set(0, (ci * 1.37) + (side > 0 ? 0.5 : 0), 0);
            axDummy.scale.set(0.88, 0.96, 0.88);
            axDummy.updateMatrix();
            axisTrkInst.setMatrixAt(ci, axDummy.matrix);
            axisCdrInst.setMatrixAt(ci, axDummy.matrix);
            axisCdrInst.setColorAt(ci, axCol.set(axPal[ci % axPal.length]));
          });
          axisTrkInst.instanceMatrix.needsUpdate = true;
          axisCdrInst.instanceMatrix.needsUpdate = true;
          axisCdrInst.instanceColor.needsUpdate = true;
          axisTrkInst.castShadow = true;
          axisCdrInst.castShadow = true;
          axisCdrInst.receiveShadow = true;
          axisGroup.add(axisTrkInst, axisCdrInst);
          axisCedarInsts.push({ inst: axisCdrInst, count: czList.length });
          // 两侧行道林带改由数据驱动 TREE_GROVES 高耸水杉大道统一生成，避免旧版法桐球冠探入车道
        } else {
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
      if (isShouxiAxis) {
        // 中轴 z≈214（局部 z≈111）13m 圆形花岗岩拼花圆盘 + z=204.2（局部 z=101.2）6 颗花岗岩石球
        const medOuter = new THREE.Mesh(new THREE.RingGeometry(4.2, 6.5, 36).rotateX(-Math.PI / 2), getSharedEnvMat('sx_med_out', () => new THREE.MeshStandardMaterial({ color: '#9ca0a4', roughness: 0.84, side: THREE.DoubleSide })));
        medOuter.position.set(0, 0.195, 111);
        const medInner = new THREE.Mesh(new THREE.CircleGeometry(4.15, 36).rotateX(-Math.PI / 2), getSharedEnvMat('sx_med_in', () => new THREE.MeshStandardMaterial({ color: '#d4cab8', roughness: 0.82 })));
        medInner.position.set(0, 0.198, 111);
        const bolMat = getSharedEnvMat('sx_axis_bol', () => new THREE.MeshStandardMaterial({ color: '#c8c5bc', roughness: 0.72 }));
        const bolGeos = [];
        for (let bi = 0; bi < 6; bi += 1) {
          const sp = new THREE.SphereGeometry(0.26, 10, 8);
          sp.translate(-6.25 + bi * 2.5, 0.42, 101.2);
          bolGeos.push(sp);
        }
        axisGroup.add(medOuter, medInner, new THREE.Mesh(mergeSimpleGeometries(bolGeos), bolMat));
      }
    }
    group.add(axisGroup);
  }

  // 数据驱动紫藤/木质花架长廊（石柱墩+交叉木椽格栅+双色垂坠紫藤花穗+石板步径与木条凳）
  const timberMat = getSharedEnvMat('pergola_timber', () => new THREE.MeshStandardMaterial({ color: '#5d4030', roughness: 0.82 }));
  const pergBaseMat = getSharedEnvMat('pergola_stone_base', () => new THREE.MeshStandardMaterial({ color: '#c8c4b8', roughness: 0.84 }));
  const wisteriaMat = getSharedEnvMat('pergola_wisteria', () => new THREE.MeshStandardMaterial({ color: '#8c68b8', roughness: 0.84 }));
  const wisteriaLightMat = getSharedEnvMat('pergola_wisteria_lt', () => new THREE.MeshStandardMaterial({ color: '#ab8ad2', roughness: 0.86 }));
  const vineLeafMat = getSharedEnvMat('pergola_vine', () => new THREE.MeshStandardMaterial({ color: '#467c44', roughness: 0.88 }));
  const pergPlinthGeo = new THREE.BoxGeometry(0.40, 0.36, 0.40);
  const pergPostGeo = new THREE.BoxGeometry(0.24, 3.0, 0.24);
  const pergCrossGeo = new THREE.BoxGeometry(4.8, 0.20, 0.22);
  const pergRafterGeo = new THREE.BoxGeometry(4.5, 0.10, 0.10);
  const pergLeafGeo = new THREE.DodecahedronGeometry(0.95, 0);
  pergLeafGeo.scale(1.4, 0.38, 1.35);
  const pergBloomGeo = new THREE.ConeGeometry(0.24, 0.92, 6);
  pergBloomGeo.rotateX(Math.PI);
  const blPergL = getCachedBlenderModelSync('lego', 'pergola_wisteria_bay');
  const pergPartsL = blPergL ? getBlenderPartEntries(blPergL.group) : null;
  for (const lm of data.地标 || []) {
    if (lm.类型 !== 'pergola' || !lm.位置) continue;
    const pergola = new THREE.Group();
    pergola.position.set(lm.位置[0], 0, lm.位置[1]);
    pergola.rotation.y = lm.旋转 ?? -0.58;
    const pLen = lm.长度 || 28;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, pLen + 1.4), pergBaseMat);
    slab.position.set(0, 0.04, 0);
    slab.receiveShadow = true;
    pergola.add(slab);
    const halfSegs = Math.max(2, Math.round(pLen / 8.0));
    if (blPergL && pergPartsL?.length) {
      // Batch 7：榫卯花架 GLB 模块（Z 向 4m 步距对缝）+ 摄影级透明叶卡与紫藤花穗（随季节调色），石板步道与木条凳留 JS
      const bayMatrices = [];
      for (let i = -(halfSegs - 1); i <= halfSegs - 1; i += 1) {
        bayMatrices.push(new THREE.Matrix4().makeTranslation(0, 0.04, i * 4.0));
      }
      for (const im of buildPartInstancedMeshes(pergPartsL, bayMatrices)) pergola.add(im);
      buildWisteriaFoliageInstanced(bayMatrices, pergola);
      for (const bi of [-1, 1]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 2.2), timberMat);
        bench.position.set(bi * 1.15, 0.29, bi * 4.0);
        bench.castShadow = true;
        bench.receiveShadow = true;
        pergola.add(bench);
      }
      group.add(pergola);
      continue;
    }
    const tGeos = [];
    const bGeos = [];
    for (let i = -halfSegs; i <= halfSegs; i += 1) {
      const pz = i * 4.0;
      for (const px of [-1.8, 1.8]) {
        const pl = pergPlinthGeo.clone(); pl.translate(px, 0.18, pz); bGeos.push(pl);
        const po = pergPostGeo.clone(); po.translate(px, 1.82, pz); tGeos.push(po);
      }
      const cb = pergCrossGeo.clone(); cb.translate(0, 3.36, pz); tGeos.push(cb);
      for (const rz of [-1.35, 0, 1.35]) {
        if (i === halfSegs && rz > 0) continue;
        const ra = pergRafterGeo.clone(); ra.translate(0, 3.50, pz + rz); tGeos.push(ra);
      }
      for (const lx of [-1.15, 0.1, 1.2]) {
        const lf = pergLeafGeo.clone(); lf.translate(lx, 3.68 + ((i + lx) % 2) * 0.1, pz + (lx * 0.3));
        const lmMesh = new THREE.Mesh(lf, vineLeafMat);
        lmMesh.castShadow = true;
        pergola.add(lmMesh);
      }
      for (const fx of [-1.3, -0.45, 0.45, 1.3]) {
        const bloom = new THREE.Mesh(pergBloomGeo, (Math.abs(i) + (fx > 0 ? 1 : 0)) % 2 === 0 ? wisteriaMat : wisteriaLightMat);
        const sc = 0.72 + (Math.abs(Math.sin(i * 1.7 + fx * 2.3)) * 0.55);
        bloom.scale.set(0.95, sc, 0.95);
        bloom.position.set(fx, 3.38 - sc * 0.42, pz + fx * 0.36);
        pergola.add(bloom);
      }
      if (i === -1 || i === 1) {
        const bench = new THREE.BoxGeometry(0.55, 0.42, 2.2);
        bench.translate(1.15 * (i < 0 ? -1 : 1), 0.25, pz);
        tGeos.push(bench);
      }
    }
    for (const px of [-1.8, 1.8]) {
      const lb = new THREE.BoxGeometry(0.22, 0.24, pLen + 0.8);
      lb.translate(px, 3.22, 0);
      tGeos.push(lb);
    }
    const timberMesh = new THREE.Mesh(mergeSimpleGeometries(tGeos), timberMat);
    timberMesh.castShadow = true;
    pergola.add(timberMesh, new THREE.Mesh(mergeSimpleGeometries(bGeos), pergBaseMat));
    group.add(pergola);
  }
  return { lawnMats, sharedPlazaMat, axisLawnMat: lawnMat, axisLawnSideMat: lawnSideMat, vineLeafMat, wisteriaMat, axisCedarInsts };
}

// 2.5 地下停车场出入口（严格按官方 GIS 轮廓在 008教学楼东侧与西北侧还原浅蓝弧形玻璃雨棚与下沉通道，绝不放车辆）
function addUndergroundGarages(group, data, pickables) {
  const concreteMat = getSharedEnvMat('garage_concrete', () => new THREE.MeshStandardMaterial({ color: '#c6c9cb', roughness: 0.85 }));
  const rampMat = getSharedEnvMat('garage_ramp', () => new THREE.MeshStandardMaterial({ color: '#4c5258', roughness: 0.92 }));
  const darkTunnelMat = getSharedEnvMat('garage_tunnel', () => new THREE.MeshStandardMaterial({ color: '#1b2024', roughness: 0.95 }));
  const steelMat = getSharedEnvMat('garage_steel', () => new THREE.MeshStandardMaterial({ color: '#e8eef2', roughness: 0.35, metalness: 0.55 }));
  const glassCanopyMat = getSharedEnvMat('garage_glass', () => new THREE.MeshPhysicalMaterial({
    color: '#60727e',
    roughness: 0.08,
    metalness: 0.28,
    envMapIntensity: 2.1,
    transparent: true,
    opacity: 0.64,
    side: THREE.DoubleSide,
  }));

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
    const rampTilt = 0.075;
    ramp.position.set(-len * 0.04, 0.06 - (len * 0.46) * Math.sin(rampTilt), 0);
    ramp.rotation.z = rampTilt;
    ramp.receiveShadow = true;
    const portal = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.9, wid * 0.78), darkTunnelMat);
    portal.position.set(-len * 0.44, 0.95, 0);
    const portalLintel = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, wid * 0.94), concreteMat);
    portalLintel.position.set(-len * 0.44, 2.15, 0);
    gObj.add(ramp, portal, portalLintel);

    // 标志性浅蓝半透明弧形玻璃雨棚 + 白色钢拱肋（满幅对称覆盖全部拱肋，对照官方 2.5D 地图）
    const canopyGeo = new THREE.CylinderGeometry(wid * 0.50, wid * 0.50, len * 0.88, 20, 1, true, 0, Math.PI);
    canopyGeo.rotateZ(Math.PI / 2);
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

function segmentIntersectionOrTouch(a1, a2, b1, b2, touchTol = 1.2) {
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
    if (distToSegment(pt[0], pt[1], b1[0], b1[1], b2[0], b2[1]) < touchTol) return pt;
  }
  for (const pt of [b1, b2]) {
    if (distToSegment(pt[0], pt[1], a1[0], a1[1], a2[0], a2[1]) < touchTol) return pt;
  }
  return null;
}

function addRoads(group, data, wettableList = null) {
  const roadGroup = new THREE.Group();
  roadGroup.name = '校园路网';
  group.add(roadGroup);

  const asphaltBump = getRoadBumpMap('main');
  const footBump = getRoadBumpMap('footway');
  const neutralRough = getNeutralRoughnessMap();
  const makeRoadMat = (kind, bump) => getSharedEnvMat(`road_${kind}`, () => new THREE.MeshStandardMaterial({
    map: getRoadTexture(kind),
    bumpMap: bump,
    roughnessMap: getNeutralRoughnessMap(),
    bumpScale: kind === 'footway' ? 0.04 : 0.045,
    roughness: 0.9,
    envMapIntensity: 0.55,
  }));
  const roadMats = {
    city: makeRoadMat('city', asphaltBump),
    main: makeRoadMat('main', asphaltBump),
    secondary: makeRoadMat('secondary', asphaltBump),
    footway: makeRoadMat('footway', footBump),
  };
  if (wettableList) {
    for (const [k, mat] of Object.entries(roadMats)) {
      wettableList.push({
        mat,
        kind: k === 'footway' ? 'plaza' : 'road',
        dryBump: k === 'footway' ? footBump : asphaltBump,
        dryRough: neutralRough,
        dryBumpScale: k === 'footway' ? 0.04 : 0.045,
        dryRoughness: 0.9,
      });
    }
  }

  // 按等级严格分档并限制每档递增上限，杜绝跨级压盖雨滴涟漪、广场徽章与夜间光斑
  const gradeBaseY = { secondary: 0.056, main: 0.120, city: 0.152, footway: 0.178 };
  const gradeCapY = { secondary: 0.024, main: 0.030, city: 0.010, footway: 0.034 };
  const gradeStepY = { city: 0.0014, secondary: 0.0012, main: 0.0012, footway: 0.0010 };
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
    const y = gradeBaseY[kind] + Math.min(idxInGrade * gradeStepY[kind], gradeCapY[kind]);

    const geo = buildRoadRibbonGeo(pts, width);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, roadMats[kind]);
    mesh.position.y = y;
    mesh.renderOrder = Math.round(y * 1000);
    mesh.receiveShadow = true;
    roadGroup.add(mesh);

    builtRoads.push({ pts, kind, width, y });
  }

  // 收集主/次/市政道路交叉口元信息（供路缘石断开、路灯/导视牌避让及夜间氛围灯池使用；不绘制圆形沥青垫片）
  const junctions = [];
  for (let i = 0; i < builtRoads.length; i += 1) {
    const rA = builtRoads[i];
    if (rA.kind === 'footway') continue;
    for (let j = i + 1; j < builtRoads.length; j += 1) {
      const rB = builtRoads[j];
      if (rB.kind === 'footway') continue;
      for (let sa = 0; sa < rA.pts.length - 1; sa += 1) {
        for (let sb = 0; sb < rB.pts.length - 1; sb += 1) {
          const touchTol = Math.max(2.4, (rA.width + rB.width) * 0.42);
          const hit = segmentIntersectionOrTouch(rA.pts[sa], rA.pts[sa + 1], rB.pts[sb], rB.pts[sb + 1], touchTol);
          if (!hit) continue;
          const padR = Math.max(rA.width, rB.width) * 0.52;
          const padY = Math.max(rA.y, rB.y) + 0.009;
          const isCityJunc = rA.kind === 'city' && rB.kind === 'city';
          const touchesCity = rA.kind === 'city' || rB.kind === 'city';
          const existing = junctions.find((jp) => Math.hypot(jp.x - hit[0], jp.z - hit[1]) < 5.8);
          if (existing) {
            existing.r = Math.max(existing.r, padR);
            existing.y = Math.max(existing.y, padY);
            if (!isCityJunc) existing.isCity = false;
            if (touchesCity) existing.touchesCity = true;
          } else {
            junctions.push({ x: hit[0], z: hit[1], r: padR, y: padY, isCity: isCityJunc, touchesCity });
          }
        }
      }
    }
  }

  // 自动识别校内道路跨越水系的区段，构建连续微拱跨河景观桥（含花岗岩人行道、石质拱梁、桥墩、汉白玉护栏与桥头暖光灯）
  const { bridges, bridgeLampMats } = addRoadWaterBridges(roadGroup, data, builtRoads, roadMats, wettableList);

  // 为校内主/次干道两侧构建立体浅灰花岗岩路缘石（自动在交叉口、桥梁、广场、水体、校门与建筑处断开，杜绝横穿沥青）
  const boundaryRing = data.校园边界?.[0]?.轮廓 || [];
  const waterRings = (data.水系 || []).map((w) => w.轮廓 || []);
  const plazaRings = (data.广场 || []).map((p) => p.轮廓 || []);
  const bBoxes = (data.建筑 || []).map((b) => ringBounds(b.轮廓 || []));
  const gates = data.校门 || [];

  const isCurbPointClear = (x, z, selfIdx, selfSegIdx) => {
    if (boundaryRing.length >= 3 && !pointInPoly(x, z, boundaryRing)) return false;
    for (const jp of junctions) {
      if (Math.hypot(x - jp.x, z - jp.z) < jp.r + 0.85) return false;
    }
    if (pointNearBridges(x, z, bridges, 2.2, 1.8)) return false;
    for (const g of gates) {
      if (g.位置 && Math.hypot(x - g.位置[0], z - g.位置[1]) < Math.max(8.5, (g.宽度米 || 18) * 0.5)) return false;
    }
    for (const w of waterRings) {
      if (w.length >= 3 && pointInPoly(x, z, w)) return false;
    }
    for (const pl of plazaRings) {
      if (pl.length >= 3 && pointInPoly(x, z, pl)) return false;
    }
    for (const bb of bBoxes) {
      if (x >= bb.minX - 0.35 && x <= bb.maxX + 0.35 && z >= bb.minZ - 0.35 && z <= bb.maxZ + 0.35) return false;
    }
    for (let oi = 0; oi < builtRoads.length; oi += 1) {
      const other = builtRoads[oi];
      const opts = other.pts;
      if (oi === selfIdx) {
        // 同路转角内侧校验：严禁路缘石在折弯处穿入同路相邻路段沥青路面
        for (let k = 0; k < opts.length - 1; k += 1) {
          if (k === selfSegIdx) continue;
          const tol = Math.abs(k - selfSegIdx) === 1 ? (other.width * 0.5 - 0.04) : (other.width * 0.5 + 0.55);
          if (distToSegment(x, z, opts[k][0], opts[k][1], opts[k + 1][0], opts[k + 1][1]) < tol) return false;
        }
        continue;
      }
      const ohw = other.width * 0.5 + 0.85;
      for (let k = 0; k < opts.length - 1; k += 1) {
        if (distToSegment(x, z, opts[k][0], opts[k][1], opts[k + 1][0], opts[k + 1][1]) < ohw) return false;
      }
      // 端点前探：防止 T 字支路中心线略停于主路边线前时主路路缘石封死路口
      if (opts.length >= 2) {
        const ext = other.width * 0.65;
        for (const [ep, np] of [[opts[0], opts[1]], [opts[opts.length - 1], opts[opts.length - 2]]]) {
          const ex = ep[0] - np[0];
          const ez = ep[1] - np[1];
          const el = Math.hypot(ex, ez) || 1;
          if (distToSegment(x, z, ep[0], ep[1], ep[0] + (ex / el) * ext, ep[1] + (ez / el) * ext) < ohw) return false;
        }
      }
    }
    return true;
  };

  const curbBlocks = [];
  for (let ri = 0; ri < builtRoads.length; ri += 1) {
    const r = builtRoads[ri];
    if (r.kind !== 'main' && r.kind !== 'secondary') continue;
    const hw = r.width * 0.5 + 0.12;
    for (let si = 0; si < r.pts.length - 1; si += 1) {
      const [ax, az] = r.pts[si];
      const [bx, bz] = r.pts[si + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 2.2) continue;
      const nx = -dz / segLen;
      const nz = dx / segLen;
      const yaw = Math.atan2(dx, dz);
      const trimT = segLen > 4.5 ? Math.min(0.12, 0.38 / segLen) : 0;
      const effLen = segLen * (1 - 2 * trimT);
      const count = Math.max(1, Math.round(effLen / 3.2));
      const subLen = effLen / count;
      for (let k = 0; k < count; k += 1) {
        const t0 = trimT + ((k + 0.04) / count) * (1 - 2 * trimT);
        const tm = trimT + ((k + 0.5) / count) * (1 - 2 * trimT);
        const t1 = trimT + ((k + 0.96) / count) * (1 - 2 * trimT);
        for (const side of [-1, 1]) {
          const ox = nx * hw * side;
          const oz = nz * hw * side;
          const mx = ax + dx * tm + ox;
          const mz = az + dz * tm + oz;
          const s0x = ax + dx * t0 + ox;
          const s0z = az + dz * t0 + oz;
          const s1x = ax + dx * t1 + ox;
          const s1z = az + dz * t1 + oz;
          if (!isCurbPointClear(mx, mz, ri, si) || !isCurbPointClear(s0x, s0z, ri, si) || !isCurbPointClear(s1x, s1z, ri, si)) continue;
          curbBlocks.push({ x: mx, y: r.y - 0.015, z: mz, len: Math.max(0.4, subLen - 0.04), yaw });
        }
      }
    }
  }
  if (curbBlocks.length > 0) {
    // 估算：0.22m 宽 × 0.22m 总高花岗岩路缘石，下端自然嵌地、上端高出沥青路面约 9.5cm
    const curbGeo = new THREE.BoxGeometry(0.22, 0.22, 1.0);
    const curbMat = getSharedEnvMat('road_curb', () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.78, metalness: 0.04 }));
    const curbInst = new THREE.InstancedMesh(curbGeo, curbMat, curbBlocks.length);
    curbInst.castShadow = true;
    curbInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const tones = ['#dedad0', '#d4d0c6', '#e4e0d7'];
    curbBlocks.forEach((cb, idx) => {
      dummy.position.set(cb.x, cb.y, cb.z);
      dummy.rotation.set(0, cb.yaw, 0);
      dummy.scale.set(1, 1, cb.len);
      dummy.updateMatrix();
      curbInst.setMatrixAt(idx, dummy.matrix);
      col.set(tones[idx % tones.length]);
      curbInst.setColorAt(idx, col);
    });
    curbInst.instanceMatrix.needsUpdate = true;
    if (curbInst.instanceColor) curbInst.instanceColor.needsUpdate = true;
    roadGroup.add(curbInst);

    // 路缘石柔化接触阴影（伪 AO）：对称渐隐贴地带，1 次实例化绘制；估算宽 0.95m、最暗端不透明度 0.42
    const stripGeo = new THREE.PlaneGeometry(0.95, 1.0);
    stripGeo.rotateX(-Math.PI / 2);
    const stripMat = new THREE.MeshBasicMaterial({
      color: '#15171a',
      map: getCurbShadowTexture(),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const stripInst = new THREE.InstancedMesh(stripGeo, stripMat, curbBlocks.length);
    stripInst.renderOrder = 1;
    curbBlocks.forEach((cb, idx) => {
      dummy.position.set(cb.x, cb.y + 0.015, cb.z);
      dummy.rotation.set(0, cb.yaw, 0);
      dummy.scale.set(1, 1, cb.len + 0.3);
      dummy.updateMatrix();
      stripInst.setMatrixAt(idx, dummy.matrix);
    });
    stripInst.instanceMatrix.needsUpdate = true;
    roadGroup.add(stripInst);
  }

  return { junctions, bridges, bridgeLampMats };
}

function smoothstep01(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

// 构造沿桥轴线弯曲的四面闭合梁体（top / bottom / left / right / ends，右手法线全部朝外）
function buildCurvedBridgeBeamGeo(br, uStart, uEnd, segs, latLeft, latRight, yBotFn, yTopFn) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const span = uEnd - uStart;
  const pushQuad = (a, b, c, d, uvLenA, uvLenB) => {
    const base = positions.length / 3;
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    uvs.push(0, uvLenA, 1, uvLenA, 1, uvLenB, 0, uvLenB);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const ptAt = (u, lat, y) => {
    const s = u * br.len;
    return [br.x0 + br.dx * s + br.rx * lat, y, br.z0 + br.dz * s + br.rz * lat];
  };

  for (let i = 0; i < segs; i += 1) {
    const u0 = uStart + (span * i) / segs;
    const u1 = uStart + (span * (i + 1)) / segs;
    const yb0 = yBotFn(u0);
    const yt0 = yTopFn(u0);
    const yb1 = yBotFn(u1);
    const yt1 = yTopFn(u1);
    const v0 = (u0 * br.len) / 6;
    const v1 = (u1 * br.len) / 6;

    const tl0 = ptAt(u0, latLeft, yt0);
    const tr0 = ptAt(u0, latRight, yt0);
    const tl1 = ptAt(u1, latLeft, yt1);
    const tr1 = ptAt(u1, latRight, yt1);
    const bl0 = ptAt(u0, latLeft, yb0);
    const br0 = ptAt(u0, latRight, yb0);
    const bl1 = ptAt(u1, latLeft, yb1);
    const br1 = ptAt(u1, latRight, yb1);

    // 顶面 (+Y)：(tl0, tl1, tr1, tr0)
    pushQuad(tl0, tl1, tr1, tr0, v0, v1);
    // 底面 (-Y)：(bl0, br0, br1, bl1)
    pushQuad(bl0, br0, br1, bl1, v0, v1);
    // 右侧面 (+R)：(tr0, tr1, br1, br0)
    pushQuad(tr0, tr1, br1, br0, v0, v1);
    // 左侧面 (-R)：(tl0, bl0, bl1, tl1)
    pushQuad(tl0, bl0, bl1, tl1, v0, v1);

    if (i === 0) {
      // 起点端面 (-T)：(tl0, tr0, br0, bl0)
      pushQuad(tl0, tr0, br0, bl0, 0, 1);
    }
    if (i === segs - 1) {
      // 终点端面 (+T)：(tr1, tl1, bl1, br1)
      pushQuad(tr1, tl1, bl1, br1, 0, 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// 构造沿桥轴线弯曲的沥青桥面带（保留标准道路虚线 UV，无缝衔接两端平路）
function buildCurvedBridgeDeckGeo(br, segs, roadHW) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segs; i += 1) {
    const u = i / segs;
    const s = u * br.len;
    const y = br.getDeckY(u);
    const cx = br.x0 + br.dx * s;
    const cz = br.z0 + br.dz * s;
    const lx = cx - br.rx * roadHW;
    const lz = cz - br.rz * roadHW;
    const rx = cx + br.rx * roadHW;
    const rz = cz + br.rz * roadHW;
    const vCoord = (br.segStartOffset + s) / 14;
    positions.push(lx, y, lz, rx, y, rz);
    uvs.push(0, vCoord, 1, vCoord);
    if (i > 0) {
      const b = (i - 1) * 2;
      // 顶面朝上 (+Y)：(L0, L1, R1) 与 (L0, R1, R0)
      indices.push(b, b + 2, b + 3, b, b + 3, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function addRoadWaterBridges(roadGroup, data, builtRoads, roadMats, wettableList = null) {
  const bridges = [];
  const bridgeLampMats = [];
  const smoothWaters = (data.水系 || [])
    .filter((w) => w.类型 !== 'outer_river' && w.轮廓 && w.轮廓.length >= 3)
    .map((w) => ({ raw: w.轮廓, smooth: smoothRingFromRing(w.轮廓) }));
  if (smoothWaters.length === 0) return { bridges, bridgeLampMats };

  const inAnyWater = (x, z, sw) => pointInPoly(x, z, sw.smooth) || pointInPoly(x, z, sw.raw);

  // 1) 自动扫描每一条校内道路与内河水系的跨水交段
  for (const r of builtRoads) {
    if (r.kind === 'city') continue;
    let accumRoadS = 0;
    for (let i = 0; i < r.pts.length - 1; i += 1) {
      const p1 = r.pts[i];
      const p2 = r.pts[i + 1];
      const segDx = p2[0] - p1[0];
      const segDz = p2[1] - p1[1];
      const segLen = Math.hypot(segDx, segDz);
      if (segLen < 6) {
        accumRoadS += segLen;
        continue;
      }
      const dx = segDx / segLen;
      const dz = segDz / segLen;
      // 右手基向量：Forward T=(dx,0,dz), Up U=(0,1,0), Right R=U×T=(dz,0,-dx)
      const rx = dz;
      const rz = -dx;
      const roadHW = r.width * 0.5;
      const steps = Math.max(24, Math.ceil(segLen / 0.35));

      for (const sw of smoothWaters) {
        let inSeg = false;
        let wStart = 0;
        const intervals = [];
        for (let k = 0; k <= steps; k += 1) {
          const s = (segLen * k) / steps;
          const x = p1[0] + dx * s;
          const z = p1[1] + dz * s;
          const hitCenter = inAnyWater(x, z, sw);
          if (hitCenter && !inSeg) {
            inSeg = true;
            wStart = s;
          } else if (!hitCenter && inSeg) {
            inSeg = false;
            intervals.push([wStart, s]);
          }
        }
        if (inSeg) intervals.push([wStart, segLen]);

        for (const [rawStart, rawEnd] of intervals) {
          if (rawEnd - rawStart < 3.5) continue;
          // 考虑桥面斜交河岸时的左右缘投影偏移，确保桥面四角全段高于水面与石驳岸
          let extStart = rawStart;
          let extEnd = rawEnd;
          const checkLat = roadHW + 1.25;
          for (const side of [-1, 1]) {
            for (let s = Math.max(0, rawStart - 3.2); s < rawStart; s += 0.35) {
              if (inAnyWater(p1[0] + dx * s + rx * checkLat * side, p1[1] + dz * s + rz * checkLat * side, sw)) {
                extStart = Math.min(extStart, s);
                break;
              }
            }
            for (let s = Math.min(segLen, rawEnd + 3.2); s > rawEnd; s -= 0.35) {
              if (inAnyWater(p1[0] + dx * s + rx * checkLat * side, p1[1] + dz * s + rz * checkLat * side, sw)) {
                extEnd = Math.max(extEnd, s);
                break;
              }
            }
          }

          // 估算：石驳岸外延约 1.4m + 两岸平滑缓坡引桥各约 6.0m，跨中桥面标高约 1.42m（高出 0.40m 水面约 1.02m）
          const rimAndApproach = 7.4;
          const s0 = Math.max(1.2, extStart - rimAndApproach);
          const s1 = Math.min(segLen - 1.2, extEnd + rimAndApproach);
          const len = s1 - s0;
          if (len < 10) continue;

          const baseY = r.y + 0.012;
          const crownY = 1.42;
          const sidewalkW = 1.15; // 估算：双侧各 1.15m 抬高花岗岩人行道与护栏基座
          const fullHalfWidth = roadHW + sidewalkW + 0.14;
          const halfWidth = roadHW + 0.85; // 护栏内侧可步行半宽（车行道 + 两侧人行道）
          const uWaterStart = Math.max(0.14, Math.min(0.4, (extStart - s0) / len));
          const uWaterEnd = Math.min(0.86, Math.max(0.6, (extEnd - s0) / len));
          const getDeckY = (u) => {
            const uc = Math.max(0, Math.min(1, u));
            return baseY + (crownY - baseY) * Math.pow(Math.sin(Math.PI * uc), 1.4);
          };

          bridges.push({
            x0: p1[0] + dx * s0,
            z0: p1[1] + dz * s0,
            x1: p1[0] + dx * s1,
            z1: p1[1] + dz * s1,
            dx,
            dz,
            rx,
            rz,
            nx: -dz,
            nz: dx,
            len,
            roadHW,
            sidewalkW,
            halfWidth,
            fullHalfWidth,
            baseY,
            crownY,
            uWaterStart,
            uWaterEnd,
            kind: r.kind,
            segStartOffset: accumRoadS + s0,
            getDeckY,
          });
        }
      }
      accumRoadS += segLen;
    }
  }

  if (bridges.length === 0) return { bridges, bridgeLampMats };

  // 2) 构造跨河桥共享建筑石材与桥灯材质
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = '校园跨河桥梁';
  roadGroup.add(bridgeGroup);

  const stoneTex = getStoneTexture();
  const stoneBump = getStoneBumpMap();
  const bridgeNeutralRough = getNeutralRoughnessMap();
  const sidewalkMat = getSharedEnvMat('bridge_sidewalk', () => new THREE.MeshStandardMaterial({
    color: '#e2dcd0',
    map: getStoneTexture('#b4aea4'),
    bumpMap: getStoneBumpMap(),
    roughnessMap: getNeutralRoughnessMap(),
    bumpScale: 0.025,
    roughness: 0.82,
    envMapIntensity: 0.55,
  }));
  const archBodyMat = getSharedEnvMat('bridge_arch_body', () => new THREE.MeshStandardMaterial({
    color: '#cbc4b6',
    map: getStoneTexture('#b4aea4'),
    bumpMap: getStoneBumpMap(),
    bumpScale: 0.03,
    roughness: 0.86,
  }));
  const abutmentMat = getSharedEnvMat('bridge_abutment', () => new THREE.MeshStandardMaterial({
    color: '#9c968a',
    map: getStoneTexture('#b4aea4'),
    bumpMap: getStoneBumpMap(),
    bumpScale: 0.035,
    roughness: 0.9,
  }));
  const railStoneMat = getSharedEnvMat('bridge_rail_stone', () => new THREE.MeshStandardMaterial({
    color: '#ece7dc',
    roughness: 0.76,
    metalness: 0.02,
  }));
  const railCapMat = getSharedEnvMat('bridge_rail_cap', () => new THREE.MeshStandardMaterial({
    color: '#f5f1e7',
    roughness: 0.68,
    metalness: 0.03,
  }));
  const bronzeMat = getSharedEnvMat('bridge_bronze', () => new THREE.MeshStandardMaterial({
    color: '#2d3338',
    roughness: 0.44,
    metalness: 0.55,
  }));
  const lampGlowMat = getSharedEnvMat('bridge_lamp_glow', () => new THREE.MeshStandardMaterial({
    color: '#fff7e6',
    emissive: '#ffbd66',
    emissiveIntensity: 0.06,
    roughness: 0.25,
  }));
  bridgeLampMats.push(lampGlowMat);
  if (wettableList) {
    wettableList.push({
      mat: sidewalkMat,
      kind: 'plaza',
      dryBump: stoneBump,
      dryRough: bridgeNeutralRough,
      dryBumpScale: 0.025,
      dryRoughness: 0.82,
      dryColor: '#e2dcd0',
    });
  }

  for (const br of bridges) {
    const yaw = Math.atan2(br.dx, br.dz);
    const segs = 36;
    const sw = br.sidewalkW;
    const rhw = br.roadHW;

    // 2a) 连续微拱沥青车行桥面（与两端校内干道无缝衔接）
    const deckMesh = new THREE.Mesh(buildCurvedBridgeDeckGeo(br, segs, rhw), roadMats[br.kind] || roadMats.main);
    deckMesh.renderOrder = 230;
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    bridgeGroup.add(deckMesh);

    // 2b) 桥身实体拱梁与桥腹净空（两岸实心嵌入驳岸，水面跨中优雅起拱）
    const uArchA = Math.max(0.18, br.uWaterStart - 0.04);
    const uArchB = Math.min(0.82, br.uWaterEnd + 0.04);
    const soffitY = (u) => {
      const vault = smoothstep01(uArchA, uArchA + 0.12, u) * smoothstep01(uArchB, uArchB - 0.12, u);
      const landFloor = -0.14;
      const archCeiling = br.getDeckY(u) - 0.30;
      return landFloor + (archCeiling - landFloor) * vault;
    };
    const bodyGeo = buildCurvedBridgeBeamGeo(
      br,
      0.015,
      0.985,
      segs,
      -(rhw + sw + 0.14),
      rhw + sw + 0.14,
      soffitY,
      (u) => br.getDeckY(u) - 0.026
    );
    const bodyMesh = new THREE.Mesh(bodyGeo, archBodyMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bridgeGroup.add(bodyMesh);

    // 2c) 双侧抬高花岗岩人行道与饰边线脚（两端平滑收坡入地）
    const sidewalkTopY = (u) => {
      const blend = smoothstep01(0.0, 0.10, u) * smoothstep01(1.0, 0.90, u);
      return br.getDeckY(u) + 0.12 * blend;
    };
    for (const side of [-1, 1]) {
      const latA = side < 0 ? -(rhw + sw) : rhw;
      const latB = side < 0 ? -rhw : rhw + sw;
      const walkGeo = buildCurvedBridgeBeamGeo(br, 0.01, 0.99, segs, latA, latB, (u) => br.getDeckY(u) - 0.04, sidewalkTopY);
      const walkMesh = new THREE.Mesh(walkGeo, sidewalkMat);
      walkMesh.castShadow = true;
      walkMesh.receiveShadow = true;
      bridgeGroup.add(walkMesh);

      // 桥侧外挑雕石装饰线脚（增强精致立体轮廓）
      const trimA = side < 0 ? -(rhw + sw + 0.22) : rhw + sw + 0.08;
      const trimB = side < 0 ? -(rhw + sw + 0.08) : rhw + sw + 0.22;
      const trimGeo = buildCurvedBridgeBeamGeo(
        br,
        0.05,
        0.95,
        28,
        trimA,
        trimB,
        (u) => br.getDeckY(u) - 0.22,
        (u) => br.getDeckY(u) - 0.02
      );
      const trimMesh = new THREE.Mesh(trimGeo, railCapMat);
      trimMesh.castShadow = true;
      bridgeGroup.add(trimMesh);

      // 2d) 江南汉白玉/浅花岗岩桥栏杆（连续下栏座 + 顶部弧形扶手）
      const railLat = side * (rhw + sw - 0.17);
      const plinthGeo = buildCurvedBridgeBeamGeo(
        br,
        0.065,
        0.935,
        28,
        railLat - 0.12,
        railLat + 0.12,
        (u) => sidewalkTopY(u) - 0.02,
        (u) => sidewalkTopY(u) + 0.20
      );
      const plinthMesh = new THREE.Mesh(plinthGeo, railStoneMat);
      plinthMesh.castShadow = true;
      plinthMesh.receiveShadow = true;
      bridgeGroup.add(plinthMesh);

      const handrailGeo = buildCurvedBridgeBeamGeo(
        br,
        0.065,
        0.935,
        28,
        railLat - 0.145,
        railLat + 0.145,
        (u) => sidewalkTopY(u) + 0.86,
        (u) => sidewalkTopY(u) + 0.98
      );
      const handrailMesh = new THREE.Mesh(handrailGeo, railCapMat);
      handrailMesh.castShadow = true;
      bridgeGroup.add(handrailMesh);

      // 栏杆竖向石栏柱、中段望柱与桥头石柱
      const balusterCount = Math.max(12, Math.round((br.len * 0.84) / 1.35));
      for (let bi = 1; bi < balusterCount; bi += 1) {
        const u = 0.07 + (0.86 * bi) / balusterCount;
        const s = u * br.len;
        const py = sidewalkTopY(u);
        const isPierPost = bi % 4 === 0;
        const bw = isPierPost ? 0.22 : 0.10;
        const bh = isPierPost ? 0.96 : 0.68;
        const post = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw), isPierPost ? railCapMat : railStoneMat);
        post.position.set(
          br.x0 + br.dx * s + br.rx * railLat,
          py + (isPierPost ? 0.50 : 0.52),
          br.z0 + br.dz * s + br.rz * railLat
        );
        post.rotation.y = yaw;
        post.castShadow = true;
        bridgeGroup.add(post);
      }

      // 桥头方石望柱 + 叠级柱帽（每侧首尾各 1 座）
      for (const uEndPost of [0.065, 0.935]) {
        const s = uEndPost * br.len;
        const py = sidewalkTopY(uEndPost);
        const px = br.x0 + br.dx * s + br.rx * railLat;
        const pz = br.z0 + br.dz * s + br.rz * railLat;
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.24, 0.46), railStoneMat);
        pillar.position.set(px, py + 0.60, pz);
        pillar.rotation.y = yaw;
        pillar.castShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.56), railCapMat);
        cap.position.set(px, py + 1.26, pz);
        cap.rotation.y = yaw;
        cap.castShadow = true;
        bridgeGroup.add(pillar, cap);
      }

      // 桥柱暖光景观灯（两侧跨河段各 2 盏，傍晚与雨夜自动亮起）
      for (const uLamp of [0.30, 0.70]) {
        const s = uLamp * br.len;
        const py = sidewalkTopY(uLamp);
        const lx = br.x0 + br.dx * s + br.rx * railLat;
        const lz = br.z0 + br.dz * s + br.rz * railLat;
        const lampBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.06, 0.32), railStoneMat);
        lampBase.position.set(lx, py + 0.52, lz);
        lampBase.rotation.y = yaw;
        lampBase.castShadow = true;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 1.35, 8), bronzeMat);
        stem.position.set(lx, py + 1.72, lz);
        stem.castShadow = true;
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), lampGlowMat);
        globe.position.set(lx, py + 2.48, lz);
        const finial = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 8), bronzeMat);
        finial.position.set(lx, py + 2.70, lz);
        bridgeGroup.add(lampBase, stem, globe, finial);
      }
    }

    // 2e) 两岸块石桥台与河中双排流线桥墩（稳固落入河床；桥台顶标高按坡下端低点下沉 0.10m，绝不穿透坡面沥青）
    for (const uAb of [Math.max(0.18, br.uWaterStart - 0.03), Math.min(0.82, br.uWaterEnd + 0.03)]) {
      const s = uAb * br.len;
      const uLow = uAb < 0.5 ? Math.max(0, uAb - 1.05 / br.len) : Math.min(1, uAb + 1.05 / br.len);
      const topY = br.getDeckY(uLow) - 0.10;
      const h = Math.max(0.45, topY + 0.35);
      const abut = new THREE.Mesh(new THREE.BoxGeometry(br.fullHalfWidth * 2 + 0.45, h, 1.85), abutmentMat);
      abut.position.set(br.x0 + br.dx * s, -0.35 + h * 0.5, br.z0 + br.dz * s);
      abut.rotation.y = yaw;
      abut.castShadow = true;
      abut.receiveShadow = true;
      bridgeGroup.add(abut);
    }

    for (const uPier of [0.37, 0.63]) {
      const s = uPier * br.len;
      const capTop = soffitY(uPier) + 0.06;
      const pierH = Math.max(0.6, capTop + 0.32);
      const cx = br.x0 + br.dx * s;
      const cz = br.z0 + br.dz * s;
      // 横向盖梁
      const capBeam = new THREE.Mesh(new THREE.BoxGeometry(br.fullHalfWidth * 2 - 0.4, 0.24, 0.82), archBodyMat);
      capBeam.position.set(cx, capTop - 0.12, cz);
      capBeam.rotation.y = yaw;
      capBeam.castShadow = true;
      bridgeGroup.add(capBeam);
      // 3 根圆角石桥墩柱
      for (const latFrac of [-0.72, 0, 0.72]) {
        const lat = latFrac * rhw;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, pierH, 10), abutmentMat);
        col.position.set(cx + br.rx * lat, -0.32 + pierH * 0.5, cz + br.rz * lat);
        col.castShadow = true;
        bridgeGroup.add(col);
      }
    }
  }

  return { bridges, bridgeLampMats };
}

// 为每处水体生成高辨识度 160×160 江南浅翠到湛蓝深水渐变纹理（直接进入原生 PBR 管线，完整承接 PMREM 天空倒影、太阳高光与建筑真阴影）
function buildWaterColorTexture(ring, bounds) {
  const S = 160;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(S, S);
  const dArr = img.data;
  const w = Math.max(1, bounds.width);
  const d = Math.max(1, bounds.depth);
  const maxDist = Math.min(28.0, Math.max(8.0, Math.min(w, d) * 0.30));

  for (let iy = 0; iy < S; iy += 1) {
    const pz = bounds.minZ + ((iy + 0.5) / S) * d;
    for (let ix = 0; ix < S; ix += 1) {
      const px = bounds.minX + ((ix + 0.5) / S) * w;
      const dist = distToRingEdge(px, pz, ring);
      const t = Math.max(0, Math.min(1, dist / maxDist));
      const smooth = t * t * (3 - 2 * t);
      // 细微水波明暗起伏（参考官方 2.5D 底图朗月湖清透天蓝碧水色阶）
      const wave = 0.5 + 0.5 * Math.sin(px * 0.28 + pz * 0.19) * Math.cos(px * 0.17 - pz * 0.31);
      // 写实江南深邃水体色阶：近岸暗橄榄青 (#2b4844) -> 中层深青灰 (#1b3338) -> 湖心深潭 (#102128)
      let r;
      let g;
      let b;
      if (smooth < 0.45) {
        const k = smooth / 0.45;
        r = 43 + (27 - 43) * k;
        g = 72 + (51 - 72) * k;
        b = 68 + (56 - 68) * k;
      } else {
        const k = (smooth - 0.45) / 0.55;
        r = 27 + (16 - 27) * k;
        g = 51 + (33 - 51) * k;
        b = 56 + (40 - 56) * k;
      }
      // 柔和日光微浪与岸际微暗湿边（消除亮青塑料感）
      const sheen = (wave - 0.5) * 10;
      const shoreDark = t < 0.10 ? (1 - t / 0.10) * 0.34 : 0;
      r = Math.max(0, Math.min(255, Math.round((r + sheen) * (1 - shoreDark))));
      g = Math.max(0, Math.min(255, Math.round((g + sheen) * (1 - shoreDark))));
      b = Math.max(0, Math.min(255, Math.round((b + sheen) * (1 - shoreDark))));
      const idx = (iy * S + ix) * 4;
      dArr[idx] = r;
      dArr[idx + 1] = g;
      dArr[idx + 2] = b;
      dArr[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// 共享可平铺动态水面波纹凹凸贴图（通过 uv1 世界米制平铺 + update 中持续漂移）
function createWaterRippleBumpMap() {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(S, S);
  const d = img.data;
  for (let y = 0; y < S; y += 1) {
    const ty = (y / S) * Math.PI * 2;
    for (let x = 0; x < S; x += 1) {
      const tx = (x / S) * Math.PI * 2;
      const h =
        Math.sin(tx * 2 + ty * 1) * 0.35
        + Math.cos(tx * 3 - ty * 2) * 0.25
        + Math.sin(tx * 5 + ty * 4) * 0.22
        + Math.cos(tx * 1 - ty * 6) * 0.18;
      const v = Math.max(0, Math.min(255, Math.round(128 + h * 92)));
      const idx = (y * S + x) * 4;
      d[idx] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.channel = 1;
  tex.needsUpdate = true;
  return tex;
}

// 4. 水系 + 原生 PBR 镜面清澈碧水（承接 PMREM 天空倒影、动态微浪与建筑真阴影）+ 荷花荷叶与滨水芦苇 + 江南飞檐亭
function addWatersAndPavilion(group, data, pickables, waterUniforms, foliageWindUniform, bridges = []) {
  const rimMat = getSharedEnvMat('water_rim', () => new THREE.MeshStandardMaterial({ color: '#979082', bumpMap: getStoneBumpMap(), bumpScale: 0.05, roughness: 0.90 }));
  const outerBrickMat = getSharedEnvMat('water_outer_brick', () => new THREE.MeshStandardMaterial({ color: '#42484c', bumpMap: getStoneBumpMap(), bumpScale: 0.06, roughness: 0.92 }));
  const outerCopingMat = getSharedEnvMat('water_outer_coping', () => new THREE.MeshStandardMaterial({ color: '#a59a87', bumpMap: getStoneBumpMap(), bumpScale: 0.04, roughness: 0.86 }));
  const bedMat = getSharedEnvMat('water_bed', () => new THREE.MeshStandardMaterial({ color: '#0d1b20', roughness: 0.98 }));
  const rippleBump = createWaterRippleBumpMap();
  const lakeMaterials = [];
  const lakeSurfaces = [];

  const campusName = data.元信息?.校区名称 || '';
  const campusId = data.元信息?.校区id || '';
  const lotusTargets = [];
  const reedSpots = [];
  let reedInst = null;
  const lotusPadInsts = [];
  const lotusFlowerInsts = [];
  const parkNightMats = [];
  // 高画质平面倒影：仅内湖、荷塘、连通水系合并为单一 Water.js 实时倒影网格；
  // 外护校河（outer_river）不参与平面倒影，单独使用普通水面材质（省填充率且避免大范围平面倒影失真）
  const allWaters = (data.水系 || []).filter((w) => w.轮廓 && w.轮廓.length >= 3);
  const hasInnerWater = allWaters.some((w) => w.类型 !== 'outer_river');
  const planarBaseY = hasInnerWater ? 0.425 : 0.295;
  const planarGeos = [];
  // 核心水景豁免名单：虽标记为 outer_river（位于校园边界外），但仍是核心河湖，按名称并入独立平面倒影网格
  const PLANAR_EXEMPT_OUTER_WATERS = new Set(['荷花池公园湖', '瘦西湖护城河', '湖心花园池水', '黛黉苑荷花池']);
  const exemptPlanarGeos = [];
  const fallbackMeshes = [];
  let heroWaterCtrl = null;

  for (const water of data.水系 || []) {
    const smoothShape = smoothShapeFromRing(water.轮廓);
    const wBounds = ringBounds(water.轮廓);
    if (water.类型 === 'lotus_lake' || water.类型 === 'mirror_lake' || water.名称 === '半塘' || water.名称 === '荷花池' || water.名称 === '荷花池公园湖') {
      lotusTargets.push(water);
    }

    const isOuter = water.类型 === 'outer_river';
    if (!isOuter) {
      // 严格控制驳岸顶高（0.18 + 0.05 - 0.02 = 0.21）低于深色湖底（0.30），绝不透出浅米色底板
      const rimGeo = new THREE.ExtrudeGeometry(smoothShape, {
        depth: 0.18,
        bevelEnabled: true,
        bevelSize: water.类型 === 'pool' ? 0.75 : 1.35,
        bevelThickness: 0.05,
        bevelSegments: 2,
      });
      rimGeo.rotateX(-Math.PI / 2);
      const rimMesh = new THREE.Mesh(rimGeo, rimMat);
      rimMesh.position.y = -0.02;
      rimMesh.receiveShadow = true;
      group.add(rimMesh);
    } else {
      const bankGeo = new THREE.ExtrudeGeometry(smoothShape, {
        depth: 0.16,
        bevelEnabled: true,
        bevelSize: 1.05,
        bevelThickness: 0.05,
        bevelSegments: 1,
      });
      bankGeo.rotateX(-Math.PI / 2);
      const bankMesh = new THREE.Mesh(bankGeo, outerBrickMat);
      bankMesh.position.y = -0.04;
      bankMesh.receiveShadow = true;
      group.add(bankMesh);

      const copeGeo = new THREE.ExtrudeGeometry(smoothShape, {
        depth: 0.05,
        bevelEnabled: true,
        bevelSize: 0.55,
        bevelThickness: 0.02,
        bevelSegments: 1,
      });
      copeGeo.rotateX(-Math.PI / 2);
      const copeMesh = new THREE.Mesh(copeGeo, outerCopingMat);
      copeMesh.position.y = 0.14;
      copeMesh.receiveShadow = true;
      group.add(copeMesh);
    }

    const bedGeo = new THREE.ShapeGeometry(smoothShape);
    bedGeo.rotateX(-Math.PI / 2);
    const bedMesh = new THREE.Mesh(bedGeo, bedMat);
    bedMesh.position.y = isOuter ? 0.22 : 0.28;
    group.add(bedMesh);

    const surfaceGeo = new THREE.ShapeGeometry(smoothShape);
    surfaceGeo.rotateX(-Math.PI / 2);
    const pos = surfaceGeo.attributes.position;
    const uv = surfaceGeo.attributes.uv;
    const uv1Arr = new Float32Array(pos.count * 2);
    const bw = Math.max(1, wBounds.width);
    const bd = Math.max(1, wBounds.depth);
    for (let i = 0; i < pos.count; i += 1) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i);
      uv.setXY(i, (wx - wBounds.minX) / bw, (wz - wBounds.minZ) / bd);
      uv1Arr[i * 2] = wx / 16.0;
      uv1Arr[i * 2 + 1] = wz / 16.0;
    }
    uv.needsUpdate = true;
    surfaceGeo.setAttribute('uv1', new THREE.BufferAttribute(uv1Arr, 2));
    const waterColorTex = buildWaterColorTexture(water.轮廓, wBounds);
    const lakeMat = new THREE.MeshStandardMaterial({
      map: waterColorTex,
      bumpMap: rippleBump,
      bumpScale: 0.14,
      color: new THREE.Color('#ffffff'),
      roughness: 0.09,
      metalness: 0.20,
      envMapIntensity: 2.1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    // 细雨/凌晨雨夜：湖面程序化同心扩散雨滴涟漪 + 冬季降雪冷钢蓝降饱和度过渡（零额外网格与 DrawCall）
    lakeMat.customProgramCacheKey = () => 'yzu_lake_rain_v3';
    // 高画质晴天默认由平面倒影水面接管，此回退湖面材质在雨天/极端演练（如泥石流）才显形，需随极端面板预编译
    lakeMat.userData.prewarmExtreme = true;
    lakeMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaterTime = waterUniforms.uTime;
      shader.uniforms.uWaterRain = waterUniforms.uRain;
      shader.uniforms.uLakeWinter = GLOBAL_SNOW_UNIFORM;
      shader.uniforms.uLakeSeiche = waterUniforms.uLakeSeiche;
      shader.uniforms.uLakeMud = waterUniforms.uLakeMud;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vLakeWorldPos;`
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vLakeWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uWaterTime;
          uniform float uWaterRain;
          uniform float uLakeWinter;
          uniform float uLakeSeiche;
          uniform float uLakeMud;
          varying vec3 vLakeWorldPos;
          float lakeHash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
          }
          float lakeRippleLayer(vec2 wp, float t, float scale) {
            vec2 g = wp * scale;
            vec2 id = floor(g);
            vec2 gv = fract(g) - 0.5;
            float h = lakeHash(id);
            float h2 = lakeHash(id + 17.3);
            vec2 center = (vec2(h, h2) - 0.5) * 0.45;
            float life = fract(t * (0.95 + h * 0.45) + h2 * 6.28);
            float r = length(gv - center);
            float rad = 0.05 + life * 0.42;
            float ring = smoothstep(rad - 0.06, rad - 0.01, r) * (1.0 - smoothstep(rad - 0.01, rad + 0.05, r));
            return ring * (1.0 - life) * (1.0 - life);
          }`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          if (uLakeWinter > 0.01) {
            float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            vec3 steelIce = mix(vec3(lum * 0.86), vec3(0.32, 0.46, 0.58), 0.62);
            diffuseColor.rgb = mix(diffuseColor.rgb, steelIce, clamp(uLakeWinter * 0.92, 0.0, 0.92));
          }
          if (uWaterRain > 0.01) {
            float camD = length(vLakeWorldPos.xz - cameraPosition.xz);
            float dFade = 1.0 - smoothstep(38.0, 145.0, camD);
            float rip = lakeRippleLayer(vLakeWorldPos.xz, uWaterTime, 0.56)
              + lakeRippleLayer(vLakeWorldPos.xz + vec2(3.7, 1.9), uWaterTime + 0.41, 0.92);
            diffuseColor.rgb += vec3(0.46, 0.56, 0.64) * rip * dFade * uWaterRain;
          }
          if (uLakeMud > 0.01) {
            float mudMask = clamp(uLakeMud * 0.88, 0.0, 0.88);
            float mudFlowA = sin(vLakeWorldPos.x * 0.42 + vLakeWorldPos.z * 0.31 + uWaterTime * 1.35);
            float mudFlowB = sin(vLakeWorldPos.x * -0.27 + vLakeWorldPos.z * 0.55 - uWaterTime * 0.92);
            float mudStreak = 0.5 + 0.5 * (mudFlowA * 0.6 + mudFlowB * 0.4);
            vec3 mudColor = vec3(0.36, 0.25, 0.15) * (0.78 + mudStreak * 0.34);
            diffuseColor.rgb = mix(diffuseColor.rgb, mudColor, mudMask);
            diffuseColor.rgb += vec3(0.09, 0.06, 0.035) * smoothstep(0.62, 1.0, mudStreak) * mudMask;
          }
          if (uLakeSeiche > 0.01) {
            float chop1 = sin(vLakeWorldPos.x * 0.92 + vLakeWorldPos.z * 0.58 + uWaterTime * 5.2);
            float chop2 = sin(vLakeWorldPos.x * -1.38 + vLakeWorldPos.z * 1.12 - uWaterTime * 6.4 + 1.9);
            float chop3 = cos(vLakeWorldPos.x * 1.95 - vLakeWorldPos.z * 1.64 + uWaterTime * 7.8 + 0.7);
            float chop = (chop1 * 0.45 + chop2 * 0.35 + chop3 * 0.20) * 0.5 + 0.5;
            float crest = smoothstep(0.76, 0.98, chop) * clamp(uLakeSeiche, 0.0, 1.0);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.52, 0.56), chop * 0.16 * uLakeSeiche);
            diffuseColor.rgb += vec3(0.24, 0.29, 0.32) * crest;
          }`
        );
    };
    lakeMaterials.push(lakeMat);
    const surfaceMesh = new THREE.Mesh(surfaceGeo, lakeMat);
    surfaceMesh.position.y = isOuter ? 0.29 : 0.42;
    surfaceMesh.receiveShadow = true;
    lakeSurfaces.push({ mesh: surfaceMesh, baseY: surfaceMesh.position.y });

    const c = ringCenter(water.轮廓);
    surfaceMesh.userData.pickMeta = {
      kind: 'water',
      id: `water/${water.名称}`,
      name: water.名称,
      category: '校门水景',
      major: Boolean(water.核心地标),
      source: water.数据来源 || '平面图补全（估算）',
      description: water.简介 || '校园景观水体。',
      center: { x: c.x, y: 1, z: c.z },
      topY: 4,
      span: 50,
    };
    pickables.push(surfaceMesh);
    group.add(surfaceMesh);

    const planarExempt = isOuter && PLANAR_EXEMPT_OUTER_WATERS.has(water.名称);
    surfaceMesh.userData.isOuterRiver = isOuter && !planarExempt;
    if (water.轮廓 && water.轮廓.length >= 3) {
      fallbackMeshes.push(surfaceMesh);
      // 外护校河不并入平面倒影网格；只有内湖水系（无 outer_river）时才创建 Water 反射对象
      if (!isOuter) {
        const planarPart = new THREE.ShapeGeometry(smoothShape, 18);
        planarGeos.push(planarPart);
      } else if (planarExempt) {
        // 豁免水景：保持外河自身水面高度（y≈0.29），单独建平面倒影网格，不动驳岸/荷叶/鱼群逻辑
        const planarPart = new THREE.ShapeGeometry(smoothShape, 18);
        exemptPlanarGeos.push(planarPart);
      }
    }

    // 沿水岸按每 ~14m 细分采集滨水芦苇与菖蒲点位（大湖长边同样呈现丰盈岸畔水草层次）
    const ring = water.轮廓;
    const step = isOuter ? 2 : 1;
    for (let i = 0; i < ring.length; i += step) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (segLen < 2.2) continue;
      const subs = isOuter ? 1 : Math.min(5, Math.max(1, Math.floor(segLen / 15)));
      for (let si = 0; si < subs; si += 1) {
        const frac = (si + 0.5) / subs;
        const mx = a[0] + (b[0] - a[0]) * frac;
        const mz = a[1] + (b[1] - a[1]) * frac;
        const toCx = c.x - mx;
        const toCz = c.z - mz;
        const clen = Math.hypot(toCx, toCz) || 1;
        const rx = mx + (toCx / clen) * 0.75;
        const rz = mz + (toCz / clen) * 0.75;
        // 避开扬子津昭文馆东岸亲水石台、九曲栈桥东西两端落岸区与商学院东跨湖桥桥墩水域
        if (campusId === 'yangzijin' && ((rx > 322 && rx < 342 && rz > 120 && rz < 174) || (rx > 426 && rx < 454 && rz > 126 && rz < 158) || (rx > -176 && rx < -110 && rz > 362 && rz < 374))) continue;
        if (pointInPoly(rx, rz, ring) && !pointNearBridges(rx, rz, bridges, 2.6, 1.8)) {
          reedSpots.push({ x: rx, z: rz, y: isOuter ? 0.22 : 0.36, scale: 0.78 + (((i * 7 + si) * 37) % 10) * 0.045 });
        }
      }
    }
  }

  if (planarGeos.length > 0) {
    const mergedPlanarGeo = planarGeos.length === 1 ? planarGeos[0] : mergeGeometries(planarGeos, false);
    if (planarGeos.length > 1) {
      for (const g of planarGeos) g.dispose();
    }
    if (mergedPlanarGeo) {
      const waterNormals = loadStaticPbrTexture('./assets/textures/waternormals.webp', { repeatX: 1, repeatY: 1, srgb: false });
      const heroWater = new Water(mergedPlanarGeo, {
        textureWidth: 768,
        textureHeight: 768,
        waterNormals,
        sunDirection: waterUniforms.uSunDir.value.clone(),
        sunColor: 0xffe8c2,
        waterColor: 0x445e60,
        distortionScale: 0.30,
        fog: true,
      });
      if (heroWater.material?.uniforms?.size) heroWater.material.uniforms.size.value = 2.8;
      heroWater.rotation.x = -Math.PI / 2;
      heroWater.position.y = planarBaseY;
      // 高画质 768 HDR 镜面反射：Layer 1 仅反射天空/建筑/桥梁/乔木；移动/转向逐帧零延迟更新，静止 12 帧复用
      heroWater.userData.reflectionInterval = 1;
      heroWater.userData.stationaryReflectionInterval = 12;
      heroWater.userData._reflectionPhase = 0;
      heroWater.userData.reflectionLayer = 1;
      heroWater.userData.skipWaterReflection = true;
      group.add(heroWater);
      heroWaterCtrl = { heroWater, fallbackMeshes, extraWater: null };
      for (const fm of fallbackMeshes) fm.visible = false;
    }
  }

  // 豁免核心水景的独立平面倒影网格（保持外河自身水面高度，不与内湖合并网格混高）
  if (exemptPlanarGeos.length > 0) {
    const mergedExemptGeo = exemptPlanarGeos.length === 1 ? exemptPlanarGeos[0] : mergeGeometries(exemptPlanarGeos, false);
    if (exemptPlanarGeos.length > 1) {
      for (const g of exemptPlanarGeos) g.dispose();
    }
    if (mergedExemptGeo) {
      const exemptNormals = loadStaticPbrTexture('./assets/textures/waternormals.webp', { repeatX: 1, repeatY: 1, srgb: false });
      const extraWater = new Water(mergedExemptGeo, {
        textureWidth: 768,
        textureHeight: 768,
        waterNormals: exemptNormals,
        sunDirection: waterUniforms.uSunDir.value.clone(),
        sunColor: 0xffe8c2,
        waterColor: 0x445e60,
        distortionScale: 0.30,
        fog: true,
      });
      if (extraWater.material?.uniforms?.size) extraWater.material.uniforms.size.value = 2.8;
      extraWater.rotation.x = -Math.PI / 2;
      extraWater.position.y = 0.295;
      extraWater.userData.reflectionInterval = 1;
      extraWater.userData.stationaryReflectionInterval = 12;
      extraWater.userData._reflectionPhase = 2;
      extraWater.userData.reflectionLayer = 1;
      extraWater.userData.skipWaterReflection = true;
      extraWater.visible = false;
      group.add(extraWater);
      if (!heroWaterCtrl) heroWaterCtrl = { heroWater: null, fallbackMeshes, extraWater: null };
      heroWaterCtrl.extraWater = extraWater;
    }
  }

  // 滨水芦苇与菖蒲丛（InstancedMesh + 微风摇曳）
  if (reedSpots.length > 0) {
    const bladeGeos = [];
    for (let k = 0; k < 7; k += 1) {
      const a = (k / 7) * Math.PI * 2;
      const h = 0.85 + (k % 3) * 0.28;
      const g = new THREE.ConeGeometry(0.075, h, 4);
      g.translate(Math.cos(a) * 0.24, h * 0.5, Math.sin(a) * 0.24);
      g.rotateZ(Math.cos(a) * 0.16);
      g.rotateX(Math.sin(a) * 0.16);
      bladeGeos.push(g);
    }
    const reedGeo = mergeSimpleGeometries(bladeGeos);
    const reedMat = getSharedEnvMat('water_reed', () => {
      const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 });
      if (foliageWindUniform) {
        m.onBeforeCompile = (shader) => {
          shader.uniforms.uWindTime = foliageWindUniform;
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
              vec4 instPosR = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
              float rSway = sin(uWindTime * 1.9 + instPosR.x * 0.21 + instPosR.z * 0.17) * max(0.0, position.y) * 0.11;
              transformed.x += rSway;
              transformed.z += rSway * 0.55;`
            );
        };
        m.customProgramCacheKey = () => 'reed_wind_v1';
      }
      return m;
    });
    reedInst = new THREE.InstancedMesh(reedGeo, reedMat, reedSpots.length);
    const rDummy = new THREE.Object3D();
    const rCol = new THREE.Color();
    const reedPal = ['#55843b', '#669445', '#4b7834', '#729c4c'];
    reedSpots.forEach((p, idx) => {
      rDummy.position.set(p.x, p.y, p.z);
      rDummy.rotation.set(0, idx * 1.37, 0);
      rDummy.scale.set(p.scale, p.scale, p.scale);
      rDummy.updateMatrix();
      reedInst.setMatrixAt(idx, rDummy.matrix);
      rCol.set(reedPal[idx % reedPal.length]);
      reedInst.setColorAt(idx, rCol);
    });
    reedInst.instanceMatrix.needsUpdate = true;
    reedInst.instanceColor.needsUpdate = true;
    group.add(reedInst);
  }

  // 精细切口荷叶 + 多瓣盛开荷花
  const lotusPadShape = new THREE.Shape();
  lotusPadShape.moveTo(0, 0);
  lotusPadShape.absarc(0, 0, 1.0, 0.16, Math.PI * 2 - 0.16, false);
  lotusPadShape.lineTo(0, 0);
  const sharedPadGeo = new THREE.ExtrudeGeometry(lotusPadShape, { depth: 0.035, bevelEnabled: false, curveSegments: 12 });
  sharedPadGeo.rotateX(-Math.PI / 2);

  const petalGeos = [];
  for (let p = 0; p < 6; p += 1) {
    const a = (p / 6) * Math.PI * 2;
    const pg = new THREE.SphereGeometry(0.16, 6, 5);
    pg.scale(0.65, 1.25, 0.45);
    pg.rotateX(-0.55);
    pg.rotateY(a);
    pg.translate(Math.sin(a) * 0.14, 0.14, Math.cos(a) * 0.14);
    petalGeos.push(pg);
  }
  const coreGeo = new THREE.SphereGeometry(0.11, 6, 5);
  coreGeo.translate(0, 0.16, 0);
  petalGeos.push(coreGeo);
  const sharedFlowerGeo = mergeSimpleGeometries(petalGeos);

  for (const targetLake of lotusTargets) {
    const b = ringBounds(targetLake.轮廓);
    const pads = [];
    const isParkLake = targetLake.名称 === '荷花池公园湖';
    let s = targetLake.名称 === '半塘' ? 24680 : isParkLake ? 31415 : 13579;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const attempts = targetLake.名称 === '半塘' ? 260 : isParkLake ? 280 : 160;
    for (let i = 0; i < attempts; i += 1) {
      const px = b.minX + 2.0 + rnd() * Math.max(1, b.width - 4);
      const pz = b.minZ + 2.0 + rnd() * Math.max(1, b.depth - 4);
      const bayOk = isParkLake ? (px < 482 || pz > 128) : (targetLake.名称 === '半塘' || px < b.cx + 5);
      if (pointInPoly(px, pz, targetLake.轮廓) && bayOk) {
        pads.push({ x: px, z: pz, r: 0.44 + rnd() * 0.56, flower: rnd() > 0.78 });
      }
    }
    if (pads.length > 0) {
      const padY = targetLake.类型 === 'outer_river' ? 0.31 : 0.44;
      const flowerY = targetLake.类型 === 'outer_river' ? 0.35 : 0.48;
      const padMat = getSharedEnvMat('lotus_pad', () => new THREE.MeshStandardMaterial({ roughness: 0.72 }));
      const padInst = new THREE.InstancedMesh(sharedPadGeo, padMat, pads.length);
      const flowerPositions = pads.filter((p) => p.flower);
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      const padPal = ['#324f27', '#3d5c30', '#2a4421', '#466335'];
      pads.forEach((p, idx) => {
        dummy.position.set(p.x, padY, p.z);
        dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
        dummy.scale.set(p.r, 1, p.r * 0.94);
        dummy.updateMatrix();
        padInst.setMatrixAt(idx, dummy.matrix);
        col.set(padPal[idx % padPal.length]);
        padInst.setColorAt(idx, col);
      });
      padInst.instanceMatrix.needsUpdate = true;
      padInst.instanceColor.needsUpdate = true;
      lotusPadInsts.push({ inst: padInst, count: pads.length });
      group.add(padInst);
      if (flowerPositions.length > 0) {
        const flowerMat = getSharedEnvMat('lotus_flower', () => new THREE.MeshStandardMaterial({ color: '#f7b2c6', roughness: 0.52 }));
        const flowerInst = new THREE.InstancedMesh(sharedFlowerGeo, flowerMat, flowerPositions.length);
        flowerPositions.forEach((p, idx) => {
          dummy.position.set(p.x, flowerY, p.z);
          dummy.rotation.set(0, idx * 1.1, 0);
          const fs = 0.85 + (idx % 4) * 0.14;
          dummy.scale.set(fs, fs, fs);
          dummy.updateMatrix();
          flowerInst.setMatrixAt(idx, dummy.matrix);
        });
        flowerInst.instanceMatrix.needsUpdate = true;
        lotusFlowerInsts.push(flowerInst);
        group.add(flowerInst);
      }
    }
  }

  const roofPbr = getRoofPBRMaps();
  const marbleMat = getSharedEnvMat('pavilion_marble', () => applyRoofSnow(new THREE.MeshStandardMaterial({
    color: '#cfc8bc',
    bumpMap: getStoneBumpMap(),
    bumpScale: 0.045,
    roughness: 0.80,
  }), { minUp: 0.50, maxUp: 0.86, strength: 0.86 }));
  const darkWoodMat = getSharedEnvMat('pavilion_dark_wood', () => new THREE.MeshStandardMaterial({ color: '#422c24', roughness: 0.72 }));
  const mahoganyWoodMat = getSharedEnvMat('pavilion_mahogany', () => new THREE.MeshStandardMaterial({ color: '#4d261e', roughness: 0.70 }));
  const gableWhiteMat = getSharedEnvMat('pavilion_gable', () => new THREE.MeshStandardMaterial({ color: '#eceae3', roughness: 0.84 }));
  const taihuStoneMat = getSharedEnvMat('pavilion_taihu_stone', () => applyRoofSnow(new THREE.MeshStandardMaterial({
    color: '#7a7d78',
    bumpMap: getStoneBumpMap(),
    bumpScale: 0.08,
    roughness: 0.92,
  }), { minUp: 0.42, maxUp: 0.82, strength: 0.88 }));
  const greyBrickBaseMat = getSharedEnvMat('pavilion_grey_brick', () => new THREE.MeshStandardMaterial({ color: '#7e8487', roughness: 0.88 }));
  const darkLacquerWoodMat = getSharedEnvMat('pavilion_lacquer_wood', () => new THREE.MeshStandardMaterial({ color: '#2b201b', roughness: 0.72 }));
  const ridgeGrayMat = getSharedEnvMat('pavilion_ridge', () => new THREE.MeshStandardMaterial({ color: '#a5aaa8', roughness: 0.78 }));
  const squareTileDarkMat = getSharedEnvMat('pavilion_tile_dark', () => applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getRoofTexture('#2f353b'),
    bumpMap: getRoofPBRMaps().bumpMap,
    bumpScale: 0.08,
    roughnessMap: getRoofPBRMaps().roughnessMap,
    roughness: 0.82,
  }), { minUp: 0.40, maxUp: 0.78, strength: 0.92 }));
  const squareTileWarmMat = getSharedEnvMat('pavilion_tile_warm', () => applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getRoofTexture('#5c534c'),
    bumpMap: getRoofPBRMaps().bumpMap,
    bumpScale: 0.08,
    roughnessMap: getRoofPBRMaps().roughnessMap,
    roughness: 0.84,
  }), { minUp: 0.40, maxUp: 0.78, strength: 0.92 }));
  const addPart = (list, geo, x, y, z, rx = 0, ry = 0, rz = 0) => {
    if (rx) geo.rotateX(rx);
    if (ry) geo.rotateY(ry);
    if (rz) geo.rotateZ(rz);
    geo.translate(x, y, z);
    list.push(geo);
  };
  const slateRoofMat = getSharedEnvMat('pavilion_tile_slate', () => applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getRoofTexture('#2f373f'),
    bumpMap: getRoofPBRMaps().bumpMap,
    bumpScale: 0.08,
    roughnessMap: getRoofPBRMaps().roughnessMap,
    roughness: 0.84,
  }), { minUp: 0.40, maxUp: 0.78, strength: 0.92 }));
  const goldMat = getSharedEnvMat('pavilion_gold', () => new THREE.MeshStandardMaterial({ color: '#e2ba58', roughness: 0.3, metalness: 0.72, envMapIntensity: 1.25 }));

  function createRectPyramidRoof(radius, height, sx, sz, material) {
    const geo = new THREE.ConeGeometry(radius, height, 4);
    geo.rotateY(Math.PI / 4);
    const mesh = new THREE.Mesh(geo, material);
    mesh.scale.set(sx, 1, sz);
    mesh.castShadow = true;
    return mesh;
  }

  // 按给定顶点三角形构建非索引坡面网格（独立硬边法线 + 坡向平面 UV）
  function buildFlatSlopeMesh(positionsArray, material, uvScale = 6) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positionsArray, 3));
    geo.computeVertexNormals();
    const norm = geo.attributes.normal;
    const uvs = new Float32Array((positionsArray.length / 3) * 2);
    for (let i = 0; i < positionsArray.length; i += 9) {
      const vi = i / 3;
      const nx = norm.getX(vi);
      const ny = norm.getY(vi);
      const nz = norm.getZ(vi);
      const hLen = Math.hypot(nx, nz);
      if (Math.abs(ny) > 0.99 || hLen < 1e-4) {
        for (let k = 0; k < 3; k += 1) {
          uvs[(vi + k) * 2] = positionsArray[i + k * 3] / uvScale;
          uvs[(vi + k) * 2 + 1] = positionsArray[i + k * 3 + 2] / uvScale;
        }
      } else {
        const tx = -nz / hLen;
        const tz = nx / hLen;
        const bx = -ny * nx / hLen;
        const by = hLen;
        const bz = -ny * nz / hLen;
        for (let k = 0; k < 3; k += 1) {
          const px = positionsArray[i + k * 3];
          const py = positionsArray[i + k * 3 + 1];
          const pz = positionsArray[i + k * 3 + 2];
          uvs[(vi + k) * 2] = (px * tx + pz * tz) / uvScale;
          uvs[(vi + k) * 2 + 1] = (px * bx + py * by + pz * bz) / uvScale;
        }
      }
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    const m = new THREE.Mesh(geo, material);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  // 江南亭阁三段渐收起翘飞檐尖（翘角，对照 仰师亭_01.jpg / 透红亭_01.jpg 细长弯月针尖飞角）
  function addFlyingEaveHorn(ridgeTarget, tileTarget, cx, cy, cz, phi, scale = 1.0) {
    const dirX = Math.sin(phi);
    const dirZ = Math.cos(phi);
    // 段1：根部微抬
    const d1 = 0.16 * scale;
    const h1 = 0.04 * scale;
    addPart(ridgeTarget, new THREE.BoxGeometry(0.135 * scale, 0.105 * scale, 0.38 * scale), cx + dirX * d1, cy + h1, cz + dirZ * d1, -0.26, phi);
    if (tileTarget) {
      addPart(tileTarget, new THREE.BoxGeometry(0.28 * scale, 0.055 * scale, 0.42 * scale), cx + dirX * (0.14 * scale), cy - 0.01 * scale, cz + dirZ * (0.14 * scale), -0.24, phi);
    }
    // 段2：中段扬起渐收
    const d2 = 0.44 * scale;
    const h2 = 0.18 * scale;
    addPart(ridgeTarget, new THREE.BoxGeometry(0.095 * scale, 0.08 * scale, 0.34 * scale), cx + dirX * d2, cy + h2, cz + dirZ * d2, -0.54, phi);
    // 段3：纤细尖锐飞角针尖（ConeGeometry 尖端默认指向 +Y，rotateX(Math.PI/2 - 0.82) 指向 (+Z外, +Y上) 约 47°）
    const d3 = 0.70 * scale;
    const h3 = 0.41 * scale;
    const tipGeo = new THREE.ConeGeometry(0.048 * scale, 0.34 * scale, 5);
    tipGeo.rotateX(Math.PI * 0.5 - 0.82);
    tipGeo.rotateY(phi);
    tipGeo.translate(cx + dirX * d3, cy + h3, cz + dirZ * d3);
    ridgeTarget.push(tipGeo);
  }

  // 1) 官方实测坐标：透红亭（严格对照 透红亭_01.jpg：单檐小青瓦歇山顶 + 白粉山花与花脊翘角 + 紫红木挂落美人靠 + 白粉墙裙 + 汉白玉石栏杆引桥）
  const touhong = (data.地标 || []).find((l) => l.类型 === 'pavilion_touhong');
  if (touhong) {
    const [px, pz] = touhong.位置;
    const pavX = px - 8.2;
    const pavZ = pz + 6.5;
    const pav = new THREE.Group();
    pav.position.set(pavX, 0.2, pavZ);

    const eaveY = 4.38;
    let pickTarget;
    const blTouhong = getCachedBlenderModelSync('buildings', 'pavilion_touhong');
    if (blTouhong?.group) {
      blTouhong.group.userData.noMerge = true;
      blTouhong.group.traverse((o) => {
        if (o.isMesh) o.userData.noMerge = true;
      });
      pav.add(blTouhong.group);
      pickTarget = new THREE.Mesh(new THREE.BoxGeometry(10.5, 6.8, 6.5), new THREE.MeshBasicMaterial({ visible: false }));
      pickTarget.position.set(1.0, 3.4, 0);
      pickTarget.userData.noMerge = true;
      pav.add(pickTarget);
    } else {
    // 1.1) 合并石砌临水平台、水中桩墩、压顶石线脚与雕花汉白玉石栏杆引桥（1 DrawCall）
    const stoneGeos = [];
    addPart(stoneGeos, new THREE.BoxGeometry(8.8, 0.55, 6.0), 0, 0.75, 0);
    addPart(stoneGeos, new THREE.BoxGeometry(9.08, 0.14, 6.28), 0, 0.99, 0);
    for (const sx of [-3.5, 0, 3.5]) {
      for (const sz of [-2.2, 2.2]) {
        addPart(stoneGeos, new THREE.BoxGeometry(0.62, 1.0, 0.62), sx, 0.2, sz);
      }
    }
    // 东侧引桥（连接半塘东岸步道，不越出围墙）
    addPart(stoneGeos, new THREE.BoxGeometry(3.6, 0.42, 2.6), 5.4, 0.72, 0);
    for (const bz of [-1.18, 1.18]) {
      // 桥栏底座 + 扶手 + 镂空竖栏棂 + 方形望柱与莲花柱头
      addPart(stoneGeos, new THREE.BoxGeometry(3.55, 0.14, 0.18), 5.4, 1.00, bz);
      addPart(stoneGeos, new THREE.BoxGeometry(3.55, 0.12, 0.22), 5.4, 1.72, bz);
      for (let rx = 4.25; rx <= 6.55; rx += 0.38) {
        addPart(stoneGeos, new THREE.BoxGeometry(0.10, 0.62, 0.10), rx, 1.36, bz);
      }
      for (const bx of [3.9, 5.4, 6.9]) {
        addPart(stoneGeos, new THREE.BoxGeometry(0.26, 1.04, 0.26), bx, 1.44, bz);
        addPart(stoneGeos, new THREE.SphereGeometry(0.11, 8, 6), bx, 2.04, bz);
      }
    }
    const deck = new THREE.Mesh(mergeSimpleGeometries(stoneGeos), marbleMat);
    deck.castShadow = true;
    deck.receiveShadow = true;
    pav.add(deck);

    // 1.2) 三面（北/南/西）白粉墙裙与浅灰压顶石条（东侧敞开连接引桥，对照 透红亭_01.jpg）
    const skirtGeos = [];
    addPart(skirtGeos, new THREE.BoxGeometry(7.25, 0.56, 0.22), 0, 1.31, -2.2);
    addPart(skirtGeos, new THREE.BoxGeometry(7.25, 0.56, 0.22), 0, 1.31, 2.2);
    addPart(skirtGeos, new THREE.BoxGeometry(0.22, 0.56, 4.45), -3.6, 1.31, 0);
    const skirtMesh = new THREE.Mesh(mergeSimpleGeometries(skirtGeos), gableWhiteMat);
    skirtMesh.castShadow = true;
    skirtMesh.receiveShadow = true;
    pav.add(skirtMesh);

    const trimGeos = [];
    addPart(trimGeos, new THREE.BoxGeometry(7.38, 0.09, 0.34), 0, 1.61, -2.2);
    addPart(trimGeos, new THREE.BoxGeometry(7.38, 0.09, 0.34), 0, 1.61, 2.2);
    addPart(trimGeos, new THREE.BoxGeometry(0.34, 0.09, 4.58), -3.6, 1.61, 0);
    pav.add(new THREE.Mesh(mergeSimpleGeometries(trimGeos), ridgeGrayMat));

    // 1.3) 合并全部深紫红木构（8 根圆柱、美人靠坐凳靠背竖棂、额枋、镂空挂落与雀替）为 1 DrawCall
    const woodGeos = [];
    for (const cx of [-3.6, -1.2, 1.2, 3.6]) {
      for (const cz of [-2.2, 2.2]) {
        addPart(woodGeos, new THREE.CylinderGeometry(0.14, 0.165, 3.36, 10), cx, 1.02 + 1.68, cz);
      }
    }
    // 南北各 3 跨 + 东西各 1 跨的顶额枋、挂落下枋、竖向挂落棂与雀替
    const bayDefs = [
      { cx: -2.4, cz: 2.2, len: 2.4, ry: 0 },
      { cx: 0.0, cz: 2.2, len: 2.4, ry: 0 },
      { cx: 2.4, cz: 2.2, len: 2.4, ry: 0 },
      { cx: -2.4, cz: -2.2, len: 2.4, ry: Math.PI },
      { cx: 0.0, cz: -2.2, len: 2.4, ry: Math.PI },
      { cx: 2.4, cz: -2.2, len: 2.4, ry: Math.PI },
      { cx: 3.6, cz: 0.0, len: 4.4, ry: Math.PI * 0.5 },
      { cx: -3.6, cz: 0.0, len: 4.4, ry: -Math.PI * 0.5 },
    ];
    for (const b of bayDefs) {
      addPart(woodGeos, new THREE.BoxGeometry(b.len + 0.18, 0.22, 0.18), b.cx, eaveY - 0.08, b.cz, 0, b.ry);
      addPart(woodGeos, new THREE.BoxGeometry(b.len - 0.22, 0.08, 0.09), b.cx, eaveY - 0.62, b.cz, 0, b.ry);
      const count = b.len > 3.2 ? 7 : 4;
      const step = (b.len - 0.56) / Math.max(1, count - 1);
      for (let gi = 0; gi < count; gi += 1) {
        const off = -(b.len - 0.56) * 0.5 + gi * step;
        const lx = b.cx + Math.cos(b.ry) * off;
        const lz = b.cz - Math.sin(b.ry) * off;
        addPart(woodGeos, new THREE.BoxGeometry(0.055, 0.46, 0.055), lx, eaveY - 0.36, lz, 0, b.ry);
      }
      for (const qs of [-1, 1]) {
        const qOff = qs * (b.len * 0.5 - 0.30);
        const qx = b.cx + Math.cos(b.ry) * qOff;
        const qz = b.cz - Math.sin(b.ry) * qOff;
        addPart(woodGeos, new THREE.BoxGeometry(0.38, 0.22, 0.08), qx, eaveY - 0.72, qz, 0, b.ry);
      }
    }
    // 三面美人靠木坐凳与带竖棂靠背（位于白粉墙裙上方）
    for (const rSide of [
      { x: 0, z: -2.2, len: 7.1, ry: 0, inwardZ: 0.24, inwardX: 0 },
      { x: 0, z: 2.2, len: 7.1, ry: Math.PI, inwardZ: -0.24, inwardX: 0 },
      { x: -3.6, z: 0, len: 4.3, ry: -Math.PI * 0.5, inwardZ: 0, inwardX: 0.24 },
    ]) {
      addPart(woodGeos, new THREE.BoxGeometry(rSide.len, 0.08, 0.46), rSide.x + rSide.inwardX, 1.56, rSide.z + rSide.inwardZ, 0, rSide.ry);
      addPart(woodGeos, new THREE.BoxGeometry(rSide.len, 0.09, 0.12), rSide.x, 2.16, rSide.z, 0, rSide.ry);
      const bCount = Math.floor(rSide.len / 0.48);
      for (let bi = 0; bi <= bCount; bi += 1) {
        const off = -rSide.len * 0.5 + 0.18 + (bi / bCount) * (rSide.len - 0.36);
        const bx = rSide.x + Math.cos(rSide.ry) * off;
        const bz = rSide.z - Math.sin(rSide.ry) * off;
        addPart(woodGeos, new THREE.BoxGeometry(0.05, 0.56, 0.05), bx, 1.86, bz, 0, rSide.ry);
      }
    }
    const woodMesh = new THREE.Mesh(mergeSimpleGeometries(woodGeos), mahoganyWoodMat);
    woodMesh.castShadow = true;
    woodMesh.receiveShadow = true;
    pav.add(woodMesh);

    // 1.4) 单檐小青瓦歇山顶（下层四面出檐截棱坡 + 上层悬山双坡 + 东西白粉山花）
    const bx = 4.9, bz = 3.4, tx = 3.25, tz = 1.92, y0 = 4.22, y1 = 5.10;
    const skirtSlopePos = [
      // 北坡 (-Z)
      -bx, y0, -bz, -tx, y1, -tz, tx, y1, -tz,
      -bx, y0, -bz, tx, y1, -tz, bx, y0, -bz,
      // 南坡 (+Z)
      bx, y0, bz, tx, y1, tz, -tx, y1, tz,
      bx, y0, bz, -tx, y1, tz, -bx, y0, bz,
      // 东坡 (+X)
      bx, y0, -bz, tx, y1, -tz, tx, y1, tz,
      bx, y0, -bz, tx, y1, tz, bx, y0, bz,
      // 西坡 (-X)
      -bx, y0, bz, -tx, y1, tz, -tx, y1, -tz,
      -bx, y0, bz, -tx, y1, -tz, -bx, y0, -bz,
      // 底面檐口封底 (-Y)
      -bx, y0, -bz, bx, y0, -bz, bx, y0, bz,
      -bx, y0, -bz, bx, y0, bz, -bx, y0, bz,
    ];
    pav.add(buildFlatSlopeMesh(skirtSlopePos, squareTileDarkMat, 5.5));

    const ux = 3.35, uz = 2.08, rx = 2.96, yB = 5.06, yR = 6.38;
    const upperSlopePos = [
      // 北坡 (-Z)
      -ux, yB, -uz, -rx, yR, 0, rx, yR, 0,
      -ux, yB, -uz, rx, yR, 0, ux, yB, -uz,
      // 南坡 (+Z)
      ux, yB, uz, rx, yR, 0, -rx, yR, 0,
      ux, yB, uz, -rx, yR, 0, -ux, yB, uz,
    ];
    pav.add(buildFlatSlopeMesh(upperSlopePos, squareTileDarkMat, 5.5));

    // 东西两端浅灰白三角形山花
    const gableFieldPos = [
      2.80, 5.08, -1.92, 2.80, 6.28, 0, 2.80, 5.08, 1.92,
      -2.80, 5.08, 1.92, -2.80, 6.28, 0, -2.80, 5.08, -1.92,
    ];
    pav.add(buildFlatSlopeMesh(gableFieldPos, gableWhiteMat, 4));

    // 1.5) 合并正脊镂空花脊、四条斜垂脊与四只三段渐收陡翘飞角（1 DrawCall）
    const ridgeGeos = [];
    const thTileFlareGeos = [];
    addPart(ridgeGeos, new THREE.BoxGeometry(5.96, 0.22, 0.24), 0, yR + 0.08, 0);
    addPart(ridgeGeos, new THREE.BoxGeometry(5.60, 0.09, 0.14), 0, yR + 0.34, 0);
    for (let xi = -2.4; xi <= 2.4; xi += 0.48) {
      addPart(ridgeGeos, new THREE.BoxGeometry(0.11, 0.18, 0.10), xi, yR + 0.23, 0);
    }
    for (const sx of [-1, 1]) {
      addPart(ridgeGeos, new THREE.BoxGeometry(0.28, 0.36, 0.24), sx * 2.98, yR + 0.24, 0, 0, 0, -sx * 0.28);
      for (const sz of [-1, 1]) {
        const p1 = new THREE.Vector3(sx * 2.90, 5.14, sz * 1.92);
        const p2 = new THREE.Vector3(sx * 4.88, 4.26, sz * 3.38);
        const dir = new THREE.Vector3().subVectors(p2, p1);
        const hip = new THREE.BoxGeometry(0.15, 0.15, dir.length());
        hip.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize()));
        const mid = p1.add(p2).multiplyScalar(0.5);
        hip.translate(mid.x, mid.y, mid.z);
        ridgeGeos.push(hip);
        const ang = Math.atan2(sx * 4.88, sz * 3.38);
        addFlyingEaveHorn(ridgeGeos, thTileFlareGeos, sx * 4.82, 4.26, sz * 3.33, ang, 1.08);
      }
    }
    pav.add(new THREE.Mesh(mergeSimpleGeometries(ridgeGeos), ridgeGrayMat));
    if (thTileFlareGeos.length > 0) {
      pav.add(new THREE.Mesh(mergeSimpleGeometries(thTileFlareGeos), squareTileDarkMat));
    }
      pickTarget = deck;
    }

    // 1.6) 黑底金字“透红亭”横匾（面向东侧引桥与南侧荷塘）
    const thPlaqueTex = getSignTexture('透红亭', 'black_gold');
    const thPlaqueMat = new THREE.MeshStandardMaterial({ map: thPlaqueTex, roughness: 0.38 });
    const eastPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.50, 0.08), thPlaqueMat);
    eastPlaque.position.set(3.78, eaveY - 0.58, 0);
    eastPlaque.rotation.y = Math.PI * 0.5;
    const southPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.50, 0.08), thPlaqueMat);
    southPlaque.position.set(0, eaveY - 0.58, 2.38);
    eastPlaque.userData.noMerge = true;
    southPlaque.userData.noMerge = true;
    pav.add(eastPlaque, southPlaque);

    pickTarget.userData.pickMeta = {
      kind: 'landmark',
      id: 'landmark/touhong',
      name: touhong.名称,
      category: '校门水景',
      major: Boolean(touhong.核心地标),
      journal: Boolean(touhong.手账收录),
      source: '扬州大学官方电子地图坐标 + 实景还原（估算）',
      description: touhong.简介,
      center: { x: pavX, y: 3, z: pavZ },
      topY: 8.8,
      span: 24,
    };
    pickables.push(pickTarget);
    group.add(pav);
  }

  // 2) 官方实测坐标：仰师亭（严格对照 仰师亭_01.jpg：单檐六角小青瓦攒尖顶 + 浅灰垂脊起翘飞檐 + 细颈宝瓶石宝顶 + 挂落美人靠 + 匾额楹联）
  const yangshi = (data.地标 || []).find((l) => l.类型 === 'pavilion_yangshi');
  if (yangshi) {
    const [yx, yz] = yangshi.位置;
    const yPav = new THREE.Group();
    yPav.position.set(yx, 0.15, yz);

    const colR = 2.65;
    const baseH = 0.52;
    const colH = 3.25;
    const eaveY = baseH + colH;
    const rMid = colR * Math.cos(Math.PI / 6); // 2.295m
    const baySpan = colR; // 2 * R * sin(PI/6) = R

    let pickTarget;
    const blYangshi = getCachedBlenderModelSync('buildings', 'pavilion_yangshi');
    if (blYangshi?.group) {
      blYangshi.group.userData.noMerge = true;
      blYangshi.group.traverse((o) => {
        if (o.isMesh) o.userData.noMerge = true;
      });
      yPav.add(blYangshi.group);
      pickTarget = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 7.6, 8), new THREE.MeshBasicMaterial({ visible: false }));
      pickTarget.position.set(0, 3.8, 0);
      pickTarget.userData.noMerge = true;
      yPav.add(pickTarget);
    } else {
    // 2.1) 深化接地六角浅灰石台基（下探至 y=-0.26 彻底消除塘岸斜坡悬空缝隙）+ 下底座线脚 + 深灰嵌板 + 压顶石板 + 正南低石阶
    const yStoneGeos = [];
    const yInsetGeos = [];
    addPart(yStoneGeos, new THREE.CylinderGeometry(3.85, 4.02, baseH + 0.26, 6), 0, (baseH - 0.26) * 0.5, 0, 0, Math.PI / 6);
    addPart(yStoneGeos, new THREE.CylinderGeometry(4.04, 4.08, 0.14, 6), 0, -0.04, 0, 0, Math.PI / 6);
    addPart(yStoneGeos, new THREE.CylinderGeometry(4.02, 4.02, 0.12, 6), 0, baseH + 0.04, 0, 0, Math.PI / 6);
    addPart(yStoneGeos, new THREE.BoxGeometry(2.2, 0.44, 0.76), 0, 0.02, 3.55);
    const rFaceMid = 3.92 * Math.cos(Math.PI / 6);
    for (let k = 0; k < 6; k += 1) {
      const midPhi = (k + 0.5) * (Math.PI / 3) + Math.PI / 6;
      const fx = Math.sin(midPhi) * (rFaceMid + 0.01);
      const fz = Math.cos(midPhi) * (rFaceMid + 0.01);
      if (k !== 5) {
        addPart(yInsetGeos, new THREE.BoxGeometry(2.75, 0.28, 0.08), fx, 0.26, fz, 0, midPhi);
      } else {
        for (const sx of [-1.48, 1.48]) {
          addPart(yInsetGeos, new THREE.BoxGeometry(0.62, 0.28, 0.08), fx + Math.cos(midPhi) * sx, 0.26, fz - Math.sin(midPhi) * sx, 0, midPhi);
        }
      }
    }
    const base = new THREE.Mesh(mergeSimpleGeometries(yStoneGeos), greyBrickBaseMat);
    base.castShadow = true;
    base.receiveShadow = true;
    yPav.add(base);
    const yangshiInsetMat = new THREE.MeshStandardMaterial({ color: '#585e64', roughness: 0.88 });
    const yInsetMesh = new THREE.Mesh(mergeSimpleGeometries(yInsetGeos), yangshiInsetMat);
    yInsetMesh.receiveShadow = true;
    yPav.add(yInsetMesh);

    // 2.2) 合并 6 根深褐木柱、柱脚石磉、六面额枋/镂空挂落/雀替及五面美人靠（正南 k=5 入口敞开！）
    const yWoodGeos = [];
    for (let k = 0; k < 6; k += 1) {
      const phi = k * (Math.PI / 3) + Math.PI / 6;
      const cx = Math.sin(phi) * colR;
      const cz = Math.cos(phi) * colR;
      addPart(yWoodGeos, new THREE.CylinderGeometry(0.145, 0.165, colH, 10), cx, baseH + colH * 0.5, cz);
      addPart(yWoodGeos, new THREE.CylinderGeometry(0.22, 0.24, 0.16, 10), cx, baseH + 0.08, cz);

      const midPhi = (k + 0.5) * (Math.PI / 3) + Math.PI / 6;
      const mx = Math.sin(midPhi) * rMid;
      const mz = Math.cos(midPhi) * rMid;
      // 额枋 + 挂落下横枋 + 5 根挂落竖棂 + 雀替
      addPart(yWoodGeos, new THREE.BoxGeometry(baySpan + 0.24, 0.21, 0.18), mx, eaveY - 0.06, mz, 0, midPhi);
      addPart(yWoodGeos, new THREE.BoxGeometry(baySpan - 0.26, 0.09, 0.09), mx, eaveY - 0.60, mz, 0, midPhi);
      for (let gi = -2; gi <= 2; gi += 1) {
        const off = gi * 0.42;
        const gx = mx + Math.cos(midPhi) * off;
        const gz = mz - Math.sin(midPhi) * off;
        addPart(yWoodGeos, new THREE.BoxGeometry(0.055, 0.44, 0.055), gx, eaveY - 0.34, gz, 0, midPhi);
      }
      for (const qs of [-1, 1]) {
        const qOff = qs * (baySpan * 0.5 - 0.32);
        const qx = mx + Math.cos(midPhi) * qOff;
        const qz = mz - Math.sin(midPhi) * qOff;
        addPart(yWoodGeos, new THREE.BoxGeometry(0.36, 0.22, 0.08), qx, eaveY - 0.68, qz, 0, midPhi);
      }

      // k = 5 面向正南 (+Z)，留作入口通道；其余 5 面设置美人靠坐凳与竖棂靠背
      if (k !== 5) {
        const seatX = Math.sin(midPhi) * (rMid - 0.18);
        const seatZ = Math.cos(midPhi) * (rMid - 0.18);
        addPart(yWoodGeos, new THREE.BoxGeometry(baySpan - 0.28, 0.08, 0.44), seatX, baseH + 0.48, seatZ, 0, midPhi);
        addPart(yWoodGeos, new THREE.BoxGeometry(baySpan - 0.26, 0.09, 0.12), mx, baseH + 1.02, mz, 0, midPhi);
        for (let ri = -2; ri <= 2; ri += 1) {
          const rOff = ri * 0.44;
          const rx = mx + Math.cos(midPhi) * rOff;
          const rz = mz - Math.sin(midPhi) * rOff;
          addPart(yWoodGeos, new THREE.BoxGeometry(0.05, 0.50, 0.05), rx, baseH + 0.75, rz, 0, midPhi);
        }
      }
    }
    const yWoodMesh = new THREE.Mesh(mergeSimpleGeometries(yWoodGeos), darkLacquerWoodMat);
    yWoodMesh.castShadow = true;
    yWoodMesh.receiveShadow = true;
    yPav.add(yWoodMesh);

    // 2.3) 单檐六角小青瓦攒尖顶（rotateY(PI/6) 对齐六柱）
    const yRoofGeo = new THREE.ConeGeometry(4.45, 2.55, 6);
    yRoofGeo.rotateY(Math.PI / 6);
    const yRoofMesh = new THREE.Mesh(yRoofGeo, squareTileDarkMat);
    yRoofMesh.position.y = eaveY + 1.32;
    yRoofMesh.castShadow = true;
    yRoofMesh.receiveShadow = true;
    yPav.add(yRoofMesh);

    // 2.4) 6 条浅灰垂脊 + 6 只三段渐收尖翘飞檐角 + 细长宝瓶形浅灰石宝顶（1 DrawCall）
    const yRidgeGeos = [];
    const yTileFlareGeos = [];
    const rEave = 4.45;
    const dy = 2.50;
    const slopeLen = Math.hypot(rEave, dy);
    const pitch = Math.atan2(dy, rEave);
    for (let k = 0; k < 6; k += 1) {
      const phi = k * (Math.PI / 3) + Math.PI / 6;
      addPart(
        yRidgeGeos,
        new THREE.BoxGeometry(0.15, 0.15, slopeLen),
        0.5 * rEave * Math.sin(phi),
        eaveY + 0.08 + 0.5 * dy,
        0.5 * rEave * Math.cos(phi),
        pitch,
        phi
      );
      addFlyingEaveHorn(yRidgeGeos, yTileFlareGeos, 4.38 * Math.sin(phi), eaveY + 0.08, 4.38 * Math.cos(phi), phi, 1.02);
    }
    // 细长宝瓶形石质宝顶（总高约 1.05m，对照 仰师亭_01.jpg）
    addPart(yRidgeGeos, new THREE.CylinderGeometry(0.28, 0.36, 0.22, 12), 0, eaveY + 2.66, 0);
    addPart(yRidgeGeos, new THREE.CylinderGeometry(0.13, 0.21, 0.62, 12), 0, eaveY + 3.06, 0);
    addPart(yRidgeGeos, new THREE.SphereGeometry(0.20, 12, 10), 0, eaveY + 3.48, 0);
    addPart(yRidgeGeos, new THREE.ConeGeometry(0.09, 0.24, 10), 0, eaveY + 3.70, 0);
    yPav.add(new THREE.Mesh(mergeSimpleGeometries(yRidgeGeos), ridgeGrayMat));
    if (yTileFlareGeos.length > 0) {
      yPav.add(new THREE.Mesh(mergeSimpleGeometries(yTileFlareGeos), squareTileDarkMat));
    }
      pickTarget = base;
    }

    // 2.5) 正南入口黑底金字“仰师亭”横匾与双柱楹联（根固木茂 / 源浚流长）
    const ysPlaqueTex = getSignTexture('仰师亭', 'black_gold');
    const ysPlaque = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.48, 0.08),
      new THREE.MeshStandardMaterial({ map: ysPlaqueTex, roughness: 0.38 })
    );
    ysPlaque.position.set(0, eaveY - 0.34, rMid + 0.16);
    ysPlaque.userData.noMerge = true;
    yPav.add(ysPlaque);

    for (const [cx, txt] of [[-1.325, '根固木茂'], [1.325, '源浚流长']]) {
      const cTex = getSignTexture(txt, 'vertical_black_gold');
      const cMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.24, 1.45),
        new THREE.MeshStandardMaterial({ map: cTex, roughness: 0.40 })
      );
      cMesh.position.set(cx, baseH + 1.92, rMid + 0.175);
      yPav.add(cMesh);
    }

    // 《仰师亭记》深青石摊开书本碑（亭西侧草坪干地 local x=-4.8, z=-2.2）+ 东侧卵石小坪与仿木石圆桌三凳（local x=+5.8, z=-2.6）
    const bookGroup = new THREE.Group();
    bookGroup.position.set(-4.8, 0, -2.2);
    bookGroup.rotation.y = 0.25;
    const bookPed = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.44, 0.92), getSharedEnvMat('sx_book_ped', () => new THREE.MeshStandardMaterial({ color: '#c8c4b8', roughness: 0.82 })));
    bookPed.position.y = 0.22;
    bookPed.castShadow = true;
    const bookSlab = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.18, 0.80), getSharedEnvMat('sx_book_slate', () => new THREE.MeshStandardMaterial({ color: '#2b3138', roughness: 0.62 })));
    bookSlab.position.set(0, 0.58, 0.02);
    bookSlab.rotation.x = 0.52;
    const bookFace = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.72), new THREE.MeshStandardMaterial({ map: getSignTexture('仰师亭记', 'book_monument'), roughness: 0.42 }));
    bookFace.position.set(0, 0.66, 0.07);
    bookFace.rotation.x = -Math.PI / 2 + 0.52;
    bookGroup.add(bookPed, bookSlab, bookFace);
    yPav.add(bookGroup);

    const restGrp = new THREE.Group();
    restGrp.position.set(5.8, 0, -2.6);
    const pebblePad = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.15, 0.08, 16), getSharedEnvMat('sx_pebble_pad', () => new THREE.MeshStandardMaterial({ color: '#c4bfb2', roughness: 0.92 })));
    pebblePad.position.y = 0.04;
    pebblePad.receiveShadow = true;
    const stoneWoodMat = getSharedEnvMat('sx_stone_wood', () => new THREE.MeshStandardMaterial({ color: '#7d6854', roughness: 0.86 }));
    const tblLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.70, 10), stoneWoodMat);
    tblLeg.position.y = 0.35;
    const tblTop = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.66, 0.10, 16), stoneWoodMat);
    tblTop.position.y = 0.72;
    tblTop.castShadow = true;
    restGrp.add(pebblePad, tblLeg, tblTop);
    for (let si = 0; si < 3; si += 1) {
      const ang = si * (Math.PI * 2 / 3) + 0.3;
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.42, 10), stoneWoodMat);
      stool.position.set(Math.cos(ang) * 1.15, 0.21, Math.sin(ang) * 1.15);
      stool.castShadow = true;
      restGrp.add(stool);
    }
    yPav.add(restGrp);

    pickTarget.userData.pickMeta = {
      kind: 'landmark',
      id: 'landmark/yangshi',
      name: yangshi.名称,
      category: '校门水景',
      major: Boolean(yangshi.核心地标),
      journal: Boolean(yangshi.手账收录),
      source: '扬州大学官方电子地图坐标 + 实景还原（估算）',
      description: yangshi.简介,
      center: { x: yx, y: 3, z: yz },
      topY: 8.6,
      span: 20,
    };
    pickables.push(pickTarget);
    group.add(yPav);
  }

  // 3) 湖心亭与思源亭/春晖亭分型精修（对照 思源亭.jpg、春晖亭.jpg、11_湖心花园_360.jpg；合并静态子件严控 DrawCall）
  const lakePavilions = (data.地标 || []).filter((l) => l.类型 === 'pavilion_lake' && l.位置);
  for (const lp of lakePavilions) {
    const [lx, lz] = lp.位置;
    const lpName = lp.名称 || '';
    const isSiyuan = lpName.includes('思源亭');
    const isChunhui = lpName.includes('春晖亭');
    const isHuxin = !isSiyuan && !isChunhui && (campusId === 'jiangyangnan' || lpName.includes('湖心亭'));
    const blPavKey = isSiyuan ? 'pavilion_siyuan' : (isChunhui ? 'pavilion_chunhui' : (isHuxin ? 'pavilion_huxin' : ''));
    const blPav = blPavKey ? getCachedBlenderModelSync('buildings', blPavKey) : null;
    const lpGroup = new THREE.Group();
    lpGroup.position.set(lx, 0, lz);
    let pickDeck = null;

    if (isSiyuan || isChunhui) {
      // === 实景四角单檐攒尖亭（严格对照 思源亭.jpg & 春晖亭.jpg；估算台基 5.6m×5.6m、檐高 3.9m、总高 6.9m） ===
      const halfSpan = 2.05; // 估算：四柱轴距 4.1m
      const baseH = isSiyuan ? 0.85 : 0.56;
      const colH = 3.28;
      // 1) 合并台基、正面双级石阶、斜坡垂带与（思源亭）石圆桌四鼓凳为单个石作网格
      const stoneGeos = [];
      addPart(stoneGeos, new THREE.BoxGeometry(5.6, baseH, 5.6), 0, baseH * 0.5, 0);
      addPart(stoneGeos, new THREE.BoxGeometry(5.82, 0.14, 5.82), 0, baseH + 0.05, 0);
      // 正面两级石阶 + 两侧垂带（朝 +Z 面向步道/湖岸）
      addPart(stoneGeos, new THREE.BoxGeometry(2.1, 0.34, 0.55), 0, 0.17, 3.05);
      addPart(stoneGeos, new THREE.BoxGeometry(2.1, 0.18, 0.48), 0, 0.09, 3.54);
      for (const sx of [-1.18, 1.18]) {
        addPart(stoneGeos, new THREE.BoxGeometry(0.24, 0.42, 1.02), sx, 0.21, 3.24);
      }
      if (isSiyuan && !blPav) {
        // 思源亭居中浅灰石圆桌 + 四只鼓形石凳（GLB 已含时由 GLB 呈现）
        addPart(stoneGeos, new THREE.CylinderGeometry(0.68, 0.64, 0.12, 14), 0, baseH + 0.78, 0);
        addPart(stoneGeos, new THREE.CylinderGeometry(0.26, 0.34, 0.72, 10), 0, baseH + 0.36, 0);
        for (let si = 0; si < 4; si += 1) {
          const sa = (si / 4) * Math.PI * 2 + Math.PI * 0.25;
          addPart(stoneGeos, new THREE.CylinderGeometry(0.22, 0.24, 0.46, 10), Math.cos(sa) * 1.15, baseH + 0.23, Math.sin(sa) * 1.15);
        }
      }
      const stoneMesh = new THREE.Mesh(mergeSimpleGeometries(stoneGeos), greyBrickBaseMat);
      stoneMesh.castShadow = true;
      stoneMesh.receiveShadow = true;
      lpGroup.add(stoneMesh);
      pickDeck = stoneMesh;

      const eaveY = baseH + colH;
      // 2) 合并全部深褐近黑木构（GLB 接管时跳过）
      if (!blPav) {
      const woodGeos = [];
      for (const cx of [-halfSpan, halfSpan]) {
        for (const cz of [-halfSpan, halfSpan]) {
          addPart(woodGeos, new THREE.CylinderGeometry(0.145, 0.165, colH, 10), cx, baseH + colH * 0.5, cz);
          // 柱脚石磉微垫（木构内简化）
          addPart(woodGeos, new THREE.CylinderGeometry(0.22, 0.24, 0.16, 10), cx, baseH + 0.08, cz);
        }
      }
      // 四面顶额枋 + 镂空花格挂落（上/下横枋 + 节奏短竖棂 + 雀替斜撑）
      const spanLen = halfSpan * 2;
      for (const side of [
        { x: 0, z: halfSpan, ry: 0 },
        { x: 0, z: -halfSpan, ry: Math.PI },
        { x: halfSpan, z: 0, ry: Math.PI * 0.5 },
        { x: -halfSpan, z: 0, ry: -Math.PI * 0.5 },
      ]) {
        addPart(woodGeos, new THREE.BoxGeometry(spanLen + 0.35, 0.22, 0.2), side.x, eaveY - 0.06, side.z, 0, side.ry);
        addPart(woodGeos, new THREE.BoxGeometry(spanLen - 0.28, 0.1, 0.1), side.x, eaveY - 0.62, side.z, 0, side.ry);
        // 挂落花格短竖棂（每面 6 根）
        for (let gi = -2.5; gi <= 2.5; gi += 1) {
          const lxOff = gi * 0.56;
          const gx = side.x + Math.cos(side.ry) * lxOff;
          const gz = side.z - Math.sin(side.ry) * lxOff;
          addPart(woodGeos, new THREE.BoxGeometry(0.06, 0.48, 0.06), gx, eaveY - 0.36, gz, 0, side.ry);
        }
        // 转角雀替
        for (const qSide of [-1, 1]) {
          const qOff = qSide * (halfSpan - 0.42);
          const qx = side.x + Math.cos(side.ry) * qOff;
          const qz = side.z - Math.sin(side.ry) * qOff;
          addPart(woodGeos, new THREE.BoxGeometry(0.46, 0.26, 0.08), qx, eaveY - 0.72, qz, 0, side.ry);
        }
      }
      // 三面（北/东/西）木靠背栏杆（美人靠/长椅，正面 +Z 敞开通行）
      const railTilt = isSiyuan ? -0.18 : 0.0;
      for (const rSide of [
        { x: 0, z: -halfSpan, ry: 0 },
        { x: halfSpan, z: 0, ry: -Math.PI * 0.5 },
        { x: -halfSpan, z: 0, ry: Math.PI * 0.5 },
      ]) {
        // 坐凳面
        addPart(woodGeos, new THREE.BoxGeometry(spanLen - 0.32, 0.08, 0.46), rSide.x, baseH + 0.5, rSide.z, 0, rSide.ry);
        // 上扶手
        const backOff = isSiyuan ? -0.22 : -0.18;
        const bx = rSide.x + Math.sin(rSide.ry) * backOff;
        const bz = rSide.z + Math.cos(rSide.ry) * backOff;
        addPart(woodGeos, new THREE.BoxGeometry(spanLen - 0.32, 0.09, 0.12), bx, baseH + 1.04, bz, railTilt, rSide.ry);
        // 靠背竖格栅
        for (let ri = -3; ri <= 3; ri += 1) {
          const rOff = ri * 0.48;
          const rx = bx + Math.cos(rSide.ry) * rOff;
          const rz = bz - Math.sin(rSide.ry) * rOff;
          addPart(woodGeos, new THREE.BoxGeometry(0.055, 0.54, 0.055), rx, baseH + 0.76, rz, railTilt, rSide.ry);
        }
      }
      const pavWoodMat = isChunhui
        ? getSharedEnvMat('pav_chunhui_chestnut', () => new THREE.MeshStandardMaterial({ color: '#48332c', roughness: 0.72 }))
        : darkLacquerWoodMat;
      const woodMesh = new THREE.Mesh(mergeSimpleGeometries(woodGeos), pavWoodMat);
      woodMesh.castShadow = true;
      woodMesh.receiveShadow = true;
      lpGroup.add(woodMesh);

      // 3) 四角单檐攒尖筒瓦顶（遵守四棱锥先 rotateY(PI/4) 规范！）
      const roofGeo = new THREE.ConeGeometry(4.35, 2.35, 4);
      roofGeo.rotateY(Math.PI / 4);
      const roofMesh = new THREE.Mesh(roofGeo, isSiyuan ? squareTileDarkMat : squareTileWarmMat);
      roofMesh.position.y = eaveY + 1.24;
      roofMesh.castShadow = true;
      roofMesh.receiveShadow = true;
      lpGroup.add(roofMesh);

      // 4) 合并四条浅灰垂脊、起翘飞檐尖与圆柱形石宝顶为 1 个 DrawCall
      const ridgeGeos = [];
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        const rx = Math.cos(a) * 2.15;
        const rz = Math.sin(a) * 2.15;
        const ridge = new THREE.BoxGeometry(0.16, 0.16, 4.45);
        ridge.rotateX(0.49);
        ridge.rotateY(-a + Math.PI * 0.5);
        ridge.translate(rx, eaveY + 1.26, rz);
        ridgeGeos.push(ridge);
        // 起翘飞角翘尖
        const tip = new THREE.BoxGeometry(0.2, 0.14, 0.72);
        tip.rotateX(-0.28);
        tip.rotateY(-a + Math.PI * 0.5);
        tip.translate(Math.cos(a) * 4.22, eaveY + 0.24, Math.sin(a) * 4.22);
        ridgeGeos.push(tip);
      }
      // 圆柱形石质宝顶（春晖亭带多节环纹）
      addPart(ridgeGeos, new THREE.CylinderGeometry(0.28, 0.36, 0.22, 10), 0, eaveY + 2.46, 0);
      addPart(ridgeGeos, new THREE.CylinderGeometry(0.18, 0.21, 0.62, 10), 0, eaveY + 2.84, 0);
      addPart(ridgeGeos, new THREE.SphereGeometry(0.2, 10, 8), 0, eaveY + 3.22, 0);
      const ridgeMesh = new THREE.Mesh(mergeSimpleGeometries(ridgeGeos), ridgeGrayMat);
      lpGroup.add(ridgeMesh);
      }

      if (blPav) {
        // Batch 7：GLB 亭子原点为石台基顶面（lpGroup 内 y = baseH + 0.12），含美人靠/石桌鼓凳/凹曲飞檐灰瓦顶
        mountBlenderGroup(lpGroup, blPav.group, [0, baseH + 0.12, 0]);
      }

      // 5) 前檐正中黑底金字横匾 + 前两柱竖向楹联匾（保留 JS 动态贴图）
      const plaqueTex = getSignTexture(isSiyuan ? '思源亭' : '春晖亭', 'black_gold');
      const plaqueMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.48, 0.5, 0.08),
        new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.38 })
      );
      plaqueMesh.position.set(0, eaveY - 0.34, halfSpan + 0.16);
      lpGroup.add(plaqueMesh);

      const coupletTexts = isSiyuan ? ['问渠哪得清如许', '为有源头活水来'] : ['睦州一去吟明月', '东野重来报三春'];
      for (const [ci, cx] of [[-halfSpan, coupletTexts[0]], [halfSpan, coupletTexts[1]]].map((v, i) => [i, v])) {
        const cTex = getSignTexture(cx[1], 'vertical_black_gold');
        const cMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(0.26, 1.48),
          new THREE.MeshStandardMaterial({ map: cTex, roughness: 0.4 })
        );
        cMesh.position.set(cx[0], baseH + 1.95, halfSpan + 0.175);
        lpGroup.add(cMesh);
        void ci;
      }

      // 春晖亭前左侧草坪刻红字天然景观石碑（对照 春晖亭.jpg）
      if (isChunhui) {
        const rockGeo = new THREE.DodecahedronGeometry(0.75, 1);
        rockGeo.scale(0.85, 1.38, 0.58);
        const rock = new THREE.Mesh(rockGeo, taihuStoneMat);
        rock.position.set(-3.9, 0.85, 3.6);
        rock.rotation.y = 0.25;
        rock.castShadow = true;
        const steleTex = getSignTexture('春晖园', 'transparent_red');
        const steleFace = new THREE.Mesh(
          new THREE.PlaneGeometry(0.72, 0.38),
          new THREE.MeshStandardMaterial({
            map: steleTex,
            alphaTest: 0.35,
            roughness: 0.52,
            emissive: '#2a0806',
            emissiveIntensity: 0.14,
          })
        );
        steleFace.position.set(-3.77, 0.96, 4.08);
        steleFace.rotation.y = 0.25;
        lpGroup.add(rock, steleFace);
      }

      if (isSiyuan) {
        // 思源亭旁草坪小型白石翻书碑（对照 思源亭 实拍，尺寸估算）
        const bookBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.75), greyBrickBaseMat);
        bookBase.position.set(3.8, 0.21, 3.1);
        bookBase.rotation.y = -0.35;
        const pageL = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.92), new THREE.MeshStandardMaterial({ color: '#ebeae4', roughness: 0.72 }));
        pageL.position.set(3.52, 0.52, 3.1);
        pageL.rotation.set(0.24, -0.35, -0.20);
        const pageR = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.92), new THREE.MeshStandardMaterial({ color: '#ebeae4', roughness: 0.72 }));
        pageR.position.set(4.08, 0.52, 3.1);
        pageR.rotation.set(0.24, -0.35, 0.20);
        lpGroup.add(bookBase, pageL, pageR);
        // 面向昭文东湖与北岸步道（+Z 转向西北偏西）
        lpGroup.rotation.y = -0.35;
      }
    } else {
      if (isHuxin) {
        // 湖心岛太湖石假山绿丘基底（对照 11_湖心花园_360.jpg，接入冬季屋顶/坡面积雪）
        const islandMat = applyRoofSnow(new THREE.MeshStandardMaterial({ map: getLawnTexture(), color: '#d8e2ce', roughness: 0.94 }), { minUp: 0.35, maxUp: 0.78, strength: 0.92 });
        const island = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 9.6, 1.35, 16), islandMat);
        island.position.y = 0.65;
        island.receiveShadow = true;
        lpGroup.add(island);
        const rockGeos = [];
        // 太湖石假山布置于岛西/东/北三侧草坡，完整让开南向双桥登岛与东南/西南登亭石阶廊道
        const rockOffsets = [[-5.6, 0.82, 0.4, 1.32], [5.5, 0.88, 0.3, 1.28], [-3.8, 0.96, -4.3, 1.48], [3.9, 0.88, -3.8, 1.32], [0.0, 0.86, -5.2, 1.22]];
        rockOffsets.forEach(([rx, ry, rz, rr], rIdx) => {
          // 叠石嶙峋太湖假山峰（主峰 + 斜倚副石，低细分棱角微扰动，告别光滑圆丘）
          for (let sub = 0; sub < 2; sub += 1) {
            const sr = sub === 0 ? rr : rr * 0.64;
            const rg = new THREE.DodecahedronGeometry(sr, 0);
            const rp = rg.attributes.position;
            for (let vi = 0; vi < rp.count; vi += 1) {
              const vx = rp.getX(vi);
              const vy = rp.getY(vi);
              const vz = rp.getZ(vi);
              const jit = 1.0 + 0.22 * Math.sin(vx * 3.1 + rIdx * 2.3 + sub * 1.7) * Math.cos(vz * 2.9 - vy * 2.4);
              rp.setXYZ(vi, vx * jit * (sub === 0 ? 1.18 : 0.92), vy * jit * (sub === 0 ? 1.08 : 0.82), vz * jit * 0.96);
            }
            rg.computeVertexNormals();
            rg.rotateY(rIdx * 1.15 + sub * 1.8);
            rg.rotateZ((sub === 0 ? 0.14 : -0.24) * (rIdx % 2 === 0 ? 1 : -1));
            rg.translate(rx + (sub === 0 ? 0 : Math.cos(rIdx * 1.9) * rr * 0.72), ry + (sub === 0 ? 0.18 : -0.10), rz + (sub === 0 ? 0 : Math.sin(rIdx * 1.9) * rr * 0.68));
            rockGeos.push(rg);
          }
        });
        const rockMesh = new THREE.Mesh(mergeSimpleGeometries(rockGeos), taihuStoneMat);
        rockMesh.castShadow = true;
        rockMesh.receiveShadow = true;
        lpGroup.add(rockMesh);
      }

      const baseY = isHuxin ? 1.35 : 0.45;
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.1, 0.72, 6), marbleMat);
      deck.position.y = baseY + 0.36;
      deck.castShadow = true;
      deck.receiveShadow = true;
      lpGroup.add(deck);
      pickDeck = deck;

      if (isHuxin) {
        // 江阳路南实景湖心亭（GLB 为重檐六角朱红柱灰瓦飞檐亭，岛/太湖石/石台/九曲桥保留 JS）
        if (!blPav) {
        const vermilionMat = getSharedEnvMat('jyn_pav_vermilion', () => new THREE.MeshStandardMaterial({ color: '#8e2f28', roughness: 0.56 }));
        const gourdMat = getSharedEnvMat('jyn_pav_gourd', () => new THREE.MeshStandardMaterial({ color: '#8a8d90', roughness: 0.72 }));
        const colGeos = [];
        const benchGeos = [];
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const cg = new THREE.CylinderGeometry(0.16, 0.18, 3.6, 10);
          cg.translate(Math.cos(a) * 2.85, baseY + 2.5, Math.sin(a) * 2.85);
          colGeos.push(cg);
          if (i !== 1 && i !== 2) {
            const ba = a + Math.PI / 6;
            const bg = new THREE.BoxGeometry(2.1, 0.42, 0.46);
            bg.rotateY(-ba + Math.PI * 0.5);
            bg.translate(Math.cos(ba) * 2.45, baseY + 0.92, Math.sin(ba) * 2.45);
            benchGeos.push(bg);
          }
        }
        const colsMesh = new THREE.Mesh(mergeSimpleGeometries(colGeos), vermilionMat);
        colsMesh.castShadow = true;
        lpGroup.add(colsMesh, new THREE.Mesh(mergeSimpleGeometries(benchGeos), marbleMat));
        const eave = new THREE.Mesh(new THREE.ConeGeometry(5.1, 2.25, 6), slateRoofMat);
        eave.position.y = baseY + 5.15;
        eave.castShadow = true;
        const ridgeGeos = [];
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const tip = new THREE.BoxGeometry(0.18, 0.14, 0.85);
          tip.rotateX(-0.32);
          tip.rotateY(-a + Math.PI * 0.5);
          tip.translate(Math.cos(a) * 4.85, baseY + 4.18, Math.sin(a) * 4.85);
          ridgeGeos.push(tip);
        }
        // 灰色石葫芦宝顶
        const g1 = new THREE.SphereGeometry(0.32, 10, 8); g1.translate(0, baseY + 6.42, 0); ridgeGeos.push(g1);
        const g2 = new THREE.SphereGeometry(0.20, 10, 8); g2.translate(0, baseY + 6.82, 0); ridgeGeos.push(g2);
        const g3 = new THREE.ConeGeometry(0.12, 0.36, 8); g3.translate(0, baseY + 7.12, 0); ridgeGeos.push(g3);
        lpGroup.add(eave, new THREE.Mesh(mergeSimpleGeometries(ridgeGeos), gourdMat));
        }
        if (blPav) {
          // GLB 亭原点为六角石平台 deck 顶面（baseY + 0.72 = 2.07）
          mountBlenderGroup(lpGroup, blPav.group, [0, baseY + 0.72, 0]);
        }

        // 5 段 90° 直角折转汉白玉九曲桥（镂空栏板 + 莲花望柱 + 桥墩，连通湖心岛与东南 6×5m 亲水方形石台并直落东南干岸）
        const bridgePts = [
          [lx, lz + 7],
          [lx, lz + 12],
          [lx + 9, lz + 12],
          [lx + 9, lz + 7],
          [lx + 18, lz + 7],
          [lx + 18, lz + 19.2],
        ];
        const bGeos = [];
        for (let bi = 0; bi < bridgePts.length - 1; bi += 1) {
          const [x1, z1] = bridgePts[bi];
          const [x2, z2] = bridgePts[bi + 1];
          const dx = x2 - x1;
          const dz = z2 - z1;
          const segLen = Math.hypot(dx, dz);
          const rotY = Math.atan2(dx, dz);
          const ux = dx / (segLen || 1);
          const uz = dz / (segLen || 1);
          const mx = (x1 + x2) * 0.5;
          const mz = (z1 + z2) * 0.5;
          const spanG = new THREE.BoxGeometry(2.2, 0.28, segLen + 2.2);
          spanG.rotateY(rotY);
          spanG.translate(mx, 0.72, mz);
          bGeos.push(spanG);
          const nx = uz;
          const nz = -ux;
          // 精准拐角内外侧判定：外侧延长 +1.02m 对接转角望柱，内侧缩短 -1.02m 停于内角柱，彻底消除栏杆横穿 90° 拐角桥面
          const prevSeg = bi > 0 ? [x1 - bridgePts[bi - 1][0], z1 - bridgePts[bi - 1][1]] : null;
          const nextSeg = bi < bridgePts.length - 2 ? [bridgePts[bi + 2][0] - x2, bridgePts[bi + 2][1] - z2] : null;
          for (const side of [-1, 1]) {
            let extStart = 0.0;
            let extEnd = 0.0;
            if (prevSeg) {
              const pLen = Math.hypot(prevSeg[0], prevSeg[1]) || 1;
              const pDotN = (prevSeg[0] / pLen) * (nx * side) + (prevSeg[1] / pLen) * (nz * side);
              extStart = pDotN < -0.2 ? -1.02 : (pDotN > 0.2 ? 1.02 : 0.0);
            }
            if (nextSeg) {
              const nLen = Math.hypot(nextSeg[0], nextSeg[1]) || 1;
              const nDotN = (nextSeg[0] / nLen) * (nx * side) + (nextSeg[1] / nLen) * (nz * side);
              extEnd = nDotN > 0.2 ? -1.02 : (nDotN < -0.2 ? 1.02 : 0.0);
            }
            const rLen = Math.max(0.8, segLen + extStart + extEnd);
            const midShift = (extEnd - extStart) * 0.5;
            const rcx = mx + ux * midShift + nx * side * 0.98;
            const rcz = mz + uz * midShift + nz * side * 0.98;
            const topR = new THREE.BoxGeometry(0.12, 0.12, rLen);
            topR.rotateY(rotY);
            topR.translate(rcx, 1.48, rcz);
            bGeos.push(topR);
            const botR = new THREE.BoxGeometry(0.12, 0.12, rLen);
            botR.rotateY(rotY);
            botR.translate(rcx, 1.00, rcz);
            bGeos.push(botR);
            const nBal = Math.max(2, Math.floor(rLen / 1.1));
            for (let ki = 0; ki <= nBal; ki += 1) {
              const f = ki / nBal - 0.5;
              const bal = new THREE.BoxGeometry(0.08, 0.44, 0.08);
              bal.translate(rcx + ux * (f * rLen), 1.24, rcz + uz * (f * rLen));
              bGeos.push(bal);
            }
            // 望柱置于栏杆拐角/端点外侧（绝不挡在桥面中央）
            const startPost = new THREE.BoxGeometry(0.24, 1.04, 0.24);
            startPost.translate(rcx - ux * (rLen * 0.5), 1.22, rcz - uz * (rLen * 0.5));
            bGeos.push(startPost);
            if (bi === bridgePts.length - 2) {
              const endPost = new THREE.BoxGeometry(0.24, 1.04, 0.24);
              endPost.translate(rcx + ux * (rLen * 0.5), 1.22, rcz + uz * (rLen * 0.5));
              bGeos.push(endPost);
            }
          }
          const pier = new THREE.BoxGeometry(0.55, 0.9, 0.55);
          pier.translate(x1, 0.32, z1);
          bGeos.push(pier);
        }
        // 终节点柱墩 + 东南岸 6×5m 亲水方形石台（北侧留出 2.2m 桥口畅通不横封）+ 南侧 4 级下岸汉白玉石阶（顺落至东南干岸步道 z≈+4.65）
        const [ex, ez] = bridgePts[bridgePts.length - 1];
        const endPier = new THREE.BoxGeometry(0.55, 0.9, 0.55); endPier.translate(ex, 0.32, ez); bGeos.push(endPier);
        const terraceG = new THREE.BoxGeometry(6.0, 0.86, 5.0);
        terraceG.translate(lx + 18, 0.43, lz + 20.7);
        bGeos.push(terraceG);
        for (const [rx, rz, rw, rd] of [
          [lx + 15.05, lz + 20.7, 0.14, 5.0],
          [lx + 20.95, lz + 20.7, 0.14, 5.0],
          [lx + 15.65, lz + 18.25, 1.30, 0.14],
          [lx + 20.35, lz + 18.25, 1.30, 0.14],
        ]) {
          const rTop = new THREE.BoxGeometry(rw, 0.12, rd); rTop.translate(rx, 1.48, rz); bGeos.push(rTop);
          const rBot = new THREE.BoxGeometry(rw, 0.42, rd); rBot.translate(rx, 1.08, rz); bGeos.push(rBot);
        }
        // 亲水方形石台南侧下岸 4 级石阶（z = lz+23.2 = +3.2 向下稳落东南干岸步道 z = +4.85）
        for (const [stepZ, stepTop] of [
          [lz + 23.45, 0.70],
          [lz + 23.85, 0.52],
          [lz + 24.25, 0.34],
          [lz + 24.65, 0.18],
        ]) {
          const sh = stepTop + 0.12;
          const sg = new THREE.BoxGeometry(3.2, sh, 0.42);
          sg.translate(lx + 18, (stepTop - 0.12) * 0.5, stepZ);
          bGeos.push(sg);
        }
        // 九曲桥北端（P0）接湖心岛 2 级抬升石阶（y=0.86 → 岛顶 y=1.325）
        for (const [stepZ, stepTop] of [
          [lz + 6.45, 1.02],
          [lz + 5.95, 1.20],
        ]) {
          const sh = stepTop + 0.10;
          const sg = new THREE.BoxGeometry(2.3, sh, 0.52);
          sg.translate(lx, (stepTop - 0.10) * 0.5, stepZ);
          bGeos.push(sg);
        }
        // 湖心亭东南/西南两处无坐凳敞开拱门（±30° 方向，正好分别对准九曲桥与南侧拱桥）各设 3 级汉白玉登亭石阶（岛顶 y=1.325 → 亭台面 y=2.07）
        for (const stairAng of [-Math.PI / 6, Math.PI / 6]) {
          const sxDir = Math.sin(stairAng);
          const szDir = Math.cos(stairAng);
          for (const [rDist, stepTop] of [
            [4.55, 1.54],
            [4.10, 1.76],
            [3.66, 1.96],
          ]) {
            const sh = stepTop - 1.10;
            const sg = new THREE.BoxGeometry(2.3, sh, 0.48);
            sg.rotateY(stairAng);
            sg.translate(lx + sxDir * rDist, 1.10 + sh * 0.5, lz + szDir * rDist);
            bGeos.push(sg);
          }
        }
        const bridgeMesh = new THREE.Mesh(mergeSimpleGeometries(bGeos), marbleMat);
        bridgeMesh.castShadow = true;
        bridgeMesh.receiveShadow = true;
        group.add(bridgeMesh);

        // Batch 7 湖心花园景观拱桥：跨于湖心岛南岸与南横道北侧干岸路缘之间（实测 x=-131.8 处岛草坡 z≈-13.9 高 1.06m、水面 0.43 延至 z≈4.2、
        // 驳岸块石 z≈4.4–5.8、干岸路缘石 z≈7.0–8.0 高 0.18、沥青北缘 z≈8.2）。scaleX=1.92（GLB 含踏步总长 21.43m），中心 z=lz+16.8=-3.2：
        // 北端桥面 y=1.06 与岛坡齐平、北踏步尾 z≈-13.91 嵌入岛草坡；南主体止于 z≈6.4、GLB 踏步至 z≈7.51，再接 3 级实体石阶落到 z≈8.04 干岸路缘（不压沥青）。
        const blHuxinBr = getCachedBlenderModelSync('buildings', 'bridge_jiangnan_arch');
        if (blHuxinBr) {
          const hBrHolder = new THREE.Group();
          hBrHolder.position.set(lx - 3.8, 1.06, lz + 16.8);
          hBrHolder.rotation.y = Math.PI * 0.5;
          hBrHolder.userData.noMerge = true;
          group.add(hBrHolder);
          mountBlenderGroup(hBrHolder, blHuxinBr.group, [0, 0, 0], [1.92, 0.90, 0.92]);
          const hApronGeos = [];
          const southStepDefs = [
            { zWorld: 7.62, top: 0.76 },
            { zWorld: 7.83, top: 0.56 },
            { zWorld: 8.04, top: 0.36 },
          ];
          for (const sd of southStepDefs) {
            const hBox = sd.top + 0.10;
            const g = new THREE.BoxGeometry(2.40, hBox, 0.22);
            g.translate(lx - 3.8, (sd.top - 0.10) * 0.5, sd.zWorld);
            hApronGeos.push(g);
          }
          const archStepMat = getSharedEnvMat('jyn_arch_step_granite', () => applyRoofSnow(new THREE.MeshStandardMaterial({
            color: '#c8bfb0',
            bumpMap: getStoneBumpMap(),
            bumpScale: 0.04,
            roughness: 0.84,
          }), { minUp: 0.45, maxUp: 0.84, strength: 0.85 }));
          const hApronMesh = new THREE.Mesh(mergeSimpleGeometries(hApronGeos), archStepMat);
          hApronMesh.castShadow = true;
          hApronMesh.receiveShadow = true;
          hApronMesh.userData.noMerge = true;
          group.add(hApronMesh);
        }

        // 将九曲桥（5 段 + 东南方石台与下岸石阶 + 岛端上阶）、南侧江南拱桥、湖心岛与湖心亭台面全部写入 bridges，
        // 让玩家可从东南九曲桥或南侧拱桥顺畅步行登岛并直接步入湖心亭内部。
        const pushWalkSeg = (x0, z0, x1, z1, halfWidth, fullHalfWidth, getDeckY) => {
          const ddx = x1 - x0;
          const ddz = z1 - z0;
          const segL = Math.hypot(ddx, ddz);
          if (segL < 0.05) return;
          const ux = ddx / segL;
          const uz = ddz / segL;
          bridges.push({
            x0, z0, x1, z1,
            dx: ux, dz: uz,
            rx: -uz, rz: ux,
            nx: -uz, nz: ux,
            len: segL,
            halfWidth,
            fullHalfWidth,
            kind: 'footbridge',
            getDeckY,
          });
        };
        // 1) 九曲桥 5 段（deck y = 0.86）
        for (let bi = 0; bi < bridgePts.length - 1; bi += 1) {
          const [bx0, bz0] = bridgePts[bi];
          const [bx1, bz1] = bridgePts[bi + 1];
          pushWalkSeg(bx0, bz0, bx1, bz1, 1.28, 1.35, () => 0.86);
        }
        // 2) 九曲桥东南亲水方形石台（z ∈ [-1.0, +3.2], x ∈ [-113, -107]）+ 南侧下岸石阶（z ∈ [+3.2, +5.2] 接干岸步道）
        pushWalkSeg(lx + 18, lz + 19.0, lx + 18, lz + 23.2, 2.95, 3.15, () => 0.86);
        pushWalkSeg(lx + 18, lz + 23.2, lx + 18, lz + 25.2, 1.85, 2.0, (u) => 0.86 - (0.86 - 0.14) * u);
        // 3) 九曲桥北端登岛石阶（z = -13.0 → -14.4）
        pushWalkSeg(lx, lz + 7.0, lx, lz + 5.6, 1.28, 1.4, (u) => 0.86 + (1.325 - 0.86) * u);
        // 4) 南侧江南景观拱桥（中心 z = lz+16.8 = -3.2，北接岛坡 z = -14.2，南落干岸 z = +8.4）
        if (blHuxinBr) {
          const archCenterZ = lz + 16.8;
          pushWalkSeg(lx - 3.8, archCenterZ - 11.0, lx - 3.8, archCenterZ + 11.6, 1.30, 1.55, (u) => {
            const zCur = (archCenterZ - 11.0) + u * 22.6;
            const localX = (zCur - archCenterZ) / 1.92;
            if (localX >= -5.0 && localX <= 5.0) {
              return 1.06 + 0.90 * 1.30 * Math.pow(Math.max(0, Math.cos((localX / 5.0) * Math.PI * 0.5)), 1.15);
            }
            if (localX < -5.0) {
              // 北端嵌入岛坡（z = -12.8 → -14.2，y = 1.06 → 1.325）
              const tN = Math.max(0, Math.min(1, (-12.8 - zCur) / 1.4));
              return 1.06 + (1.325 - 1.06) * tN;
            }
            // 南端 GLB 踏步 + 3 级落岸石阶（z = +6.4 → +8.4，y = 1.06 → 0.16）
            const tS = Math.max(0, Math.min(1, (zCur - 6.4) / 2.0));
            return 1.06 - (1.06 - 0.16) * tS;
          });
        }
        // 5) 湖心亭东南/西南两处登亭石阶（±30° 对齐敞开拱门，岛顶 y=1.325 → 六角亭台面 y=2.07）
        for (const stairAng of [-Math.PI / 6, Math.PI / 6]) {
          const sxDir = Math.sin(stairAng);
          const szDir = Math.cos(stairAng);
          pushWalkSeg(
            lx + sxDir * 4.95, lz + szDir * 4.95,
            lx + sxDir * 3.15, lz + szDir * 3.15,
            1.35, 1.45,
            (u) => 1.325 + (2.07 - 1.325) * u
          );
        }
        // 6) 湖心岛圆形可行走草坪（r = 7.5m）+ 湖心亭六角石台内圈（r = 3.45m, y = 2.07）
        bridges.push({
          kind: 'circle',
          cx: lx,
          cz: lz,
          radius: 7.5,
          fullHalfWidth: 8.2,
          getDeckY: (dist) => (dist <= 6.6 ? 1.325 : Math.max(1.04, 1.325 - ((dist - 6.6) / 1.1) * 0.28)),
        });
        bridges.push({
          kind: 'circle',
          cx: lx,
          cz: lz,
          radius: 3.45,
          fullHalfWidth: 3.8,
          getDeckY: () => 2.07,
        });

        // 0.65m 天然灰岩块石驳岸（密排棱角景石，替代白色圆扁球）
        const lakeObj = (data.水系 || []).find((w) => (w.名称 || '').includes('湖心'));
        if (lakeObj?.轮廓?.length >= 3) {
          const riprapMat = getSharedEnvMat('jyn_riprap_stone', () => applyRoofSnow(new THREE.MeshStandardMaterial({
            color: '#6b6e6c',
            bumpMap: getStoneBumpMap(),
            bumpScale: 0.07,
            roughness: 0.92,
          }), { minUp: 0.45, maxUp: 0.84, strength: 0.85 }));
          const bankGeos = [];
          const lr = lakeObj.轮廓;
          for (let li = 0; li < lr.length; li += 1) {
            const [x1, z1] = lr[li];
            const [x2, z2] = lr[(li + 1) % lr.length];
            const seg = Math.hypot(x2 - x1, z2 - z1);
            const nRock = Math.max(4, Math.floor(seg / 2.4));
            for (let ri = 0; ri < nRock; ri += 1) {
              const f = ri / nRock;
              const rx = x1 + (x2 - x1) * f;
              const rz = z1 + (z2 - z1) * f;
              // 景观拱桥与九曲桥东南方石台下岸石阶廊道内不铺方驳岸石，保持登桥口完全畅通
              if (Math.abs(rx - (lx - 3.8)) < 2.3 && rz > -14.2 && rz < 8.5) continue;
              if (Math.abs(rx - (lx + 18)) < 3.4 && rz > lz + 20.5 && rz < lz + 26.5) continue;
              const szR = 0.72 + ((li * 7 + ri * 13) % 5) * 0.12;
              const rg = new THREE.BoxGeometry(szR * 1.45, 0.62 + ((ri * 3) % 3) * 0.16, szR * 1.05);
              rg.rotateY(Math.atan2(x2 - x1, z2 - z1) + ((ri % 3) - 1) * 0.25);
              rg.translate(rx, 0.30, rz);
              bankGeos.push(rg);
            }
          }
          group.add(new THREE.Mesh(mergeSimpleGeometries(bankGeos), riprapMat));
        }

        // 西南岸草坪小型红顶白柱休闲方亭（[-157.5, 2.2]，避开水域与道路，估算 3.4×3.4×3.8m）
        const swPav = new THREE.Group();
        swPav.position.set(-157.5, 0, 2.2);
        const swBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.35, 3.8), marbleMat);
        swBase.position.y = 0.175;
        const swColGeos = [];
        for (const sx of [-1.45, 1.45]) {
          for (const sz of [-1.45, 1.45]) {
            const cg = new THREE.BoxGeometry(0.24, 2.8, 0.24);
            cg.translate(sx, 1.65, sz);
            swColGeos.push(cg);
          }
        }
        const swRoofGeo = new THREE.ConeGeometry(3.2, 1.45, 4);
        swRoofGeo.rotateY(Math.PI / 4);
        const swRoof = new THREE.Mesh(swRoofGeo, getSharedEnvMat('jyn_sw_pav_red', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#b43e32', roughness: 0.72 }), { minUp: 0.40, maxUp: 0.78, strength: 0.92 })));
        swRoof.position.y = 3.75;
        swRoof.castShadow = true;
        swPav.add(swBase, new THREE.Mesh(mergeSimpleGeometries(swColGeos), marbleMat), swRoof);
        group.add(swPav);
      } else {
        const colGeos = [];
        const postGeos = [];
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const cg = new THREE.CylinderGeometry(0.15, 0.17, 3.5, 8);
          cg.translate(Math.cos(a) * 2.75, baseY + 2.45, Math.sin(a) * 2.75);
          colGeos.push(cg);
          const pg = new THREE.BoxGeometry(0.24, 0.92, 0.24);
          pg.translate(Math.cos(a) * 3.35, baseY + 1.15, Math.sin(a) * 3.35);
          postGeos.push(pg);
        }
        const colsMesh = new THREE.Mesh(mergeSimpleGeometries(colGeos), darkWoodMat);
        colsMesh.castShadow = true;
        lpGroup.add(colsMesh, new THREE.Mesh(mergeSimpleGeometries(postGeos), marbleMat));
        const eave1 = new THREE.Mesh(new THREE.ConeGeometry(4.9, 1.65, 6), slateRoofMat);
        eave1.position.y = baseY + 4.9;
        eave1.castShadow = true;
        const eave2 = new THREE.Mesh(new THREE.ConeGeometry(3.1, 1.75, 6), slateRoofMat);
        eave2.position.y = baseY + 6.3;
        eave2.castShadow = true;
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), goldMat);
        finial.position.y = baseY + 7.35;
        lpGroup.add(eave1, eave2, finial);
      }
    }

    const pBaseY = isHuxin ? 1.35 : 0.55;
    pickDeck.userData.pickMeta = {
      kind: 'landmark',
      id: `landmark/${lpName}`,
      name: lpName,
      category: '校门水景',
      major: Boolean(lp.核心地标),
      journal: Boolean(lp.手账收录),
      source: '扬州大学官方电子地图坐标 + 实景还原（估算）',
      description: lp.简介 || '滨水古典亭台。',
      center: { x: lx, y: pBaseY + 3, z: lz },
      topY: pBaseY + 7.2,
      span: 22,
    };
    pickables.push(pickDeck);
    group.add(lpGroup);
  }

  // 3b) 扬子津 014昭文图书馆东湖亲水石平台 + 风化灰褐木构九曲栈桥 + 滨水木长椅（对照 思源亭.jpg & BV1g_0340 & BV19_0050）
  if (campusId === 'yangzijin') {
    const zBridgeGroup = new THREE.Group();
    const stoneDeckMat = new THREE.MeshStandardMaterial({ color: '#dcd9d0', roughness: 0.80 });
    const woodDeckMat = new THREE.MeshStandardMaterial({ color: '#736c63', roughness: 0.88 });
    const metalGrateMat = new THREE.MeshStandardMaterial({ color: '#8e969d', roughness: 0.62, metalness: 0.24 });
    const woodPostMat = new THREE.MeshStandardMaterial({ color: '#5d5b56', roughness: 0.84 });
    const woodRailMat = new THREE.MeshStandardMaterial({ color: '#65615b', roughness: 0.82 });
    const benchWoodMat = new THREE.MeshStandardMaterial({ color: '#9fa3a2', roughness: 0.80 });
    const benchLegMat = new THREE.MeshStandardMaterial({ color: '#383d42', roughness: 0.55, metalness: 0.48 });
    const stonePierMat = new THREE.MeshStandardMaterial({ color: '#8f8d87', roughness: 0.88 });

    // 紧贴 014昭文图书馆东湖岸的宽阔亲水石板观景平台（对齐昭文馆 -7.78° 倾角）+ 滨水木栈道与条木长椅
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.45, 42.0), stoneDeckMat);
    terrace.position.set(329.8, 0.18, 149.0);
    terrace.rotation.y = (7.78 * Math.PI) / 180;
    terrace.receiveShadow = true;
    const woodWalk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.24, 38.0), woodDeckMat);
    woodWalk.position.set(335.0, 0.44, 148.2);
    woodWalk.rotation.y = (7.78 * Math.PI) / 180;
    woodWalk.receiveShadow = true;
    zBridgeGroup.add(terrace, woodWalk);

    const benchGeos = [];
    const legGeos = [];
    for (let bi = -2; bi <= 2; bi += 1) {
      const bz = 148.2 + bi * 6.8;
      // 严控在 woodWalk 内侧居中（334.0），加大尺寸消除贴缝感
      const bx = 334.0 - bi * 0.92;
      addPart(benchGeos, new THREE.BoxGeometry(0.68, 0.12, 2.4), bx, 0.98, bz, 0, (7.78 * Math.PI) / 180);
      addPart(legGeos, new THREE.BoxGeometry(0.54, 0.44, 0.16), bx, 0.74, bz - 0.88, 0, (7.78 * Math.PI) / 180);
      addPart(legGeos, new THREE.BoxGeometry(0.54, 0.44, 0.16), bx, 0.74, bz + 0.88, 0, (7.78 * Math.PI) / 180);
    }
    zBridgeGroup.add(new THREE.Mesh(mergeSimpleGeometries(benchGeos), benchWoodMat));
    zBridgeGroup.add(new THREE.Mesh(mergeSimpleGeometries(legGeos), benchLegMat));

    // 5 段风化灰褐木构九曲亲水栈桥：两侧灰金属防滑格栅条带 + 粗壮锥顶仿木纹立柱 + 上下双粗横杆
    const zigPts = [
      [336.2, 147.5],
      [357.0, 136.5],
      [374.5, 152.5],
      [395.5, 139.0],
      [416.0, 152.0],
      [448.2, 140.5],
    ];
    const deckY = 0.56; // 估算：高出水面约 0.85m 轻盈亲水栈桥
    const deckW = 2.95;
    const postGeos = [];
    const railGeos = [];
    const grateGeos = [];
    for (let bi = 0; bi < zigPts.length; bi += 1) {
      const [vx, vz] = zigPts[bi];
      const pad = new THREE.Mesh(new THREE.BoxGeometry(deckW + 0.55, 0.30, deckW + 0.55), woodDeckMat);
      pad.position.set(vx, deckY, vz);
      pad.castShadow = true;
      pad.receiveShadow = true;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.85, 0.75), stonePierMat);
      pier.position.set(vx, deckY - 0.95, vz);
      zBridgeGroup.add(pad, pier);
    }
    const eastAbut = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.56, 5.2), stoneDeckMat);
    eastAbut.position.set(448.8, 0.28, 140.5);
    eastAbut.receiveShadow = true;
    zBridgeGroup.add(eastAbut);
    for (let bi = 0; bi < zigPts.length - 1; bi += 1) {
      const [x1, z1] = zigPts[bi];
      const [x2, z2] = zigPts[bi + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const segLen = Math.hypot(dx, dz);
      const rotY = Math.atan2(dx, dz);
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      const nx = dz / (segLen || 1);
      const nz = -dx / (segLen || 1);

      const span = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.28, segLen + 0.4), woodDeckMat);
      span.position.set(mx, deckY, mz);
      span.rotation.y = rotY;
      span.castShadow = true;
      span.receiveShadow = true;
      zBridgeGroup.add(span);

      const postCount = Math.max(2, Math.floor(segLen / 4.2));
      for (const side of [-1, 1]) {
        const grateOff = side * (deckW * 0.5 - 0.44);
        addPart(grateGeos, new THREE.BoxGeometry(0.44, 0.04, segLen + 0.24), mx + nx * grateOff, deckY + 0.155, mz + nz * grateOff, 0, rotY);
        const off = side * (deckW * 0.5 - 0.14);
        for (const ry of [deckY + 0.48, deckY + 0.92]) {
          addPart(railGeos, new THREE.BoxGeometry(0.14, 0.13, segLen + 0.36), mx + nx * off, ry, mz + nz * off, 0, rotY);
        }
        for (let pi = 0; pi <= postCount; pi += 1) {
          const frac = pi / postCount;
          const isCorner = pi === 0 || pi === postCount;
          const pw = isCorner ? 0.34 : 0.26;
          const px = x1 + dx * frac + nx * off;
          const pz = z1 + dz * frac + nz * off;
          addPart(postGeos, new THREE.BoxGeometry(pw, 1.04, pw), px, deckY + 0.52, pz);
          const cap = new THREE.ConeGeometry(pw * 0.92, 0.22, 4);
          cap.rotateY(Math.PI * 0.25);
          cap.translate(px, deckY + 1.15, pz);
          postGeos.push(cap);
        }
      }
    }
    const grateMesh = new THREE.Mesh(mergeSimpleGeometries(grateGeos), metalGrateMat);
    const railMesh = new THREE.Mesh(mergeSimpleGeometries(railGeos), woodRailMat);
    railMesh.castShadow = true;
    const postMesh = new THREE.Mesh(mergeSimpleGeometries(postGeos), woodPostMat);
    postMesh.castShadow = true;
    zBridgeGroup.add(grateMesh, railMesh, postMesh);
    group.add(zBridgeGroup);

    // 3c) 西南朗月湖大型石材圆形半岛亲水广场（[-314, 434]，r=16.5m 抬升至 y=0.85 高出水面 planarBaseY=0.425 约 42cm）
    const p008 = new THREE.Group();
    p008.position.set(-314.0, 0, 434.0);
    const penMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#bcb9b0', roughness: 0.84 }), { minUp: 0.55, maxUp: 0.88, strength: 0.82 });
    const penDarkMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#787b7d', roughness: 0.84 }), { minUp: 0.55, maxUp: 0.88, strength: 0.82 });
    const penRailMat = new THREE.MeshStandardMaterial({ color: '#383d42', roughness: 0.48, metalness: 0.55 });
    // 深入湖底的圆形石砌驳岸基座（y=-0.48..0.76）+ 清晰露出水面的浅灰同心圆/放射铺装广场（顶面 y=0.86）
    const pBulkhead = new THREE.Mesh(new THREE.CylinderGeometry(16.8, 17.3, 1.24, 48), penDarkMat);
    pBulkhead.position.y = 0.14;
    pBulkhead.receiveShadow = true;
    const pDisk = new THREE.Mesh(new THREE.CylinderGeometry(16.45, 16.45, 0.16, 48), penMat);
    pDisk.position.y = 0.78;
    pDisk.receiveShadow = true;
    const pCenter = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.3, 0.04, 32), new THREE.MeshStandardMaterial({ color: '#a3a199', roughness: 0.88 }));
    pCenter.position.y = 0.87;
    p008.add(pBulkhead, pDisk, pCenter);
    const pRingGeos = [];
    for (const dr of [4.5, 9.8, 15.6]) {
      const rg = new THREE.RingGeometry(dr - 0.18, dr + 0.18, 48);
      rg.rotateX(-Math.PI * 0.5);
      rg.translate(0, 0.875, 0);
      pRingGeos.push(rg);
    }
    for (let ri = 0; ri < 8; ri += 1) {
      const a = (ri / 8) * Math.PI * 2;
      addPart(pRingGeos, new THREE.BoxGeometry(0.20, 0.02, 11.2), Math.sin(a) * 10.0, 0.875, Math.cos(a) * 10.0, 0, a);
    }
    p008.add(new THREE.Mesh(mergeSimpleGeometries(pRingGeos), penDarkMat));
    // 西南衔接岸边环路的抬升石材引道（高出水面 y=0.80）与岸边缓坡衔接
    const pCauseway = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.12, 23.0), penMat);
    pCauseway.position.set(-8.5, 0.24, 17.2);
    pCauseway.rotation.y = -0.45;
    pCauseway.receiveShadow = true;
    const pCauseCurb = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.96, 23.2), penDarkMat);
    pCauseCurb.position.set(-8.5, 0.12, 17.2);
    pCauseCurb.rotation.y = -0.45;
    p008.add(pCauseCurb, pCauseway);
    // 临水半圆细金属栏杆（锚定在 y=0.86 顶面）+ 陆侧低矮绿篱灌木簇（写实叶片卡）
    const pRailGeos = [];
    for (let ai = 0; ai < 24; ai += 1) {
      const a = -Math.PI * 0.85 + (ai / 23) * Math.PI * 1.45;
      const rx = Math.cos(a) * 15.95;
      const rz = Math.sin(a) * 15.95;
      addPart(pRailGeos, new THREE.BoxGeometry(0.08, 0.92, 0.08), rx, 1.32, rz);
      if (ai < 23) {
        const a2 = -Math.PI * 0.85 + ((ai + 1) / 23) * Math.PI * 1.45;
        const mx = (rx + Math.cos(a2) * 15.95) * 0.5;
        const mz = (rz + Math.sin(a2) * 15.95) * 0.5;
        const sl = Math.hypot(Math.cos(a2) * 15.95 - rx, Math.sin(a2) * 15.95 - rz);
        const sry = Math.atan2(Math.cos(a2) * 15.95 - rx, Math.sin(a2) * 15.95 - rz);
        addPart(pRailGeos, new THREE.BoxGeometry(0.08, 0.07, sl + 0.04), mx, 1.76, mz, 0, sry);
        addPart(pRailGeos, new THREE.BoxGeometry(0.05, 0.05, sl + 0.04), mx, 1.30, mz, 0, sry);
      }
    }
    const pShrubDegs = [125, 145, 165, 185, 205];
    const pShrubInst = new THREE.InstancedMesh(
      buildShrubCardsGeo(371),
      getHeroFoliageMaterial('shrub', { color: '#3b6236', deciduous: false }),
      pShrubDegs.length
    );
    pShrubInst.castShadow = true;
    pShrubInst.receiveShadow = true;
    pShrubInst.frustumCulled = false;
    const pShrubDummy = new THREE.Object3D();
    pShrubDegs.forEach((aDeg, idx) => {
      const a = (aDeg * Math.PI) / 180;
      pShrubDummy.position.set(Math.cos(a) * 13.8, 0.86, Math.sin(a) * 13.8);
      pShrubDummy.rotation.set(0, a + idx * 0.7, 0);
      pShrubDummy.scale.set(1.55, 1.35, 1.55);
      pShrubDummy.updateMatrix();
      pShrubInst.setMatrixAt(idx, pShrubDummy.matrix);
    });
    pShrubInst.instanceMatrix.needsUpdate = true;
    p008.add(new THREE.Mesh(mergeSimpleGeometries(pRailGeos), penRailMat));
    p008.add(pShrubInst);
    group.add(p008);

    // 3d) 西南大门大型圆形交通环岛中心深绿乔灌木花坛绿岛（[-180, 428]，r=10.8m，对照卫星图与街景 yzj08_02/09_01）
    const rbGrp = new THREE.Group();
    rbGrp.position.set(-180.0, 0, 428.0);
    const rbCurbMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#9ea09b', roughness: 0.84 }), { minUp: 0.50, maxUp: 0.86, strength: 0.84 });
    const rbLawnMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#457234', roughness: 0.92 }), { minUp: 0.35, maxUp: 0.78, strength: 0.90 });
    const rbHedgeGreen = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#2c4c2b', roughness: 0.90 }), { minUp: 0.08, maxUp: 0.50, strength: 0.95 });
    const rbHedgeInner = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#355834', roughness: 0.90 }), { minUp: 0.08, maxUp: 0.50, strength: 0.95 });
    const rbIronMat = new THREE.MeshStandardMaterial({ color: '#2a2d30', roughness: 0.45, metalness: 0.65 });
    const rbGlobeMat = new THREE.MeshStandardMaterial({ color: '#f6f2df', emissive: '#ffe9b0', emissiveIntensity: 0.28, roughness: 0.35 });

    const rbCurb = new THREE.Mesh(new THREE.CylinderGeometry(10.8, 11.0, 0.34, 36), rbCurbMat);
    rbCurb.position.y = 0.17;
    rbCurb.receiveShadow = true;
    const rbLawn = new THREE.Mesh(new THREE.CylinderGeometry(10.35, 10.35, 0.38, 36), rbLawnMat);
    rbLawn.position.y = 0.20;
    rbLawn.receiveShadow = true;
    const rbRingOuter = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.56, 8, 32), rbHedgeGreen);
    rbRingOuter.rotation.x = Math.PI * 0.5;
    rbRingOuter.position.y = 0.58;
    const rbRingInner = new THREE.Mesh(new THREE.TorusGeometry(5.0, 0.48, 8, 28), rbHedgeInner);
    rbRingInner.rotation.x = Math.PI * 0.5;
    rbRingInner.position.y = 0.56;
    const rbBlTrunkGeo = getBlenderTreeFullTrunkSync('tree_broadleaf_b');
    const rbBlCrownGeo = getBlenderTreePartsSync('tree_broadleaf_b')?.crownGeo;
    const useBlRb = Boolean(rbBlTrunkGeo && rbBlCrownGeo);
    const rbTrunkGeo = useBlRb ? rbBlTrunkGeo : buildBranchTrunkGeometry({ trunkH: 2.8, trunkR: 0.20, baseY: 0, branches: 5, branchStartY: 2.0, branchLen: 1.3, seed: 381 });
    const rbCrownGeo = useBlRb ? rbBlCrownGeo : buildBroadleafCanopyCardsGeo(382);
    const rbTrunkInst = new THREE.InstancedMesh(rbTrunkGeo, getBarkMaterial('platanus', null, useBlRb ? { vertexColors: true } : undefined), 7);
    const rbCrownInst = new THREE.InstancedMesh(rbCrownGeo, getHeroFoliageMaterial('broadleaf', { color: '#4c723e', deciduous: false }), 7);
    rbTrunkInst.castShadow = true;
    rbTrunkInst.frustumCulled = false;
    rbCrownInst.castShadow = true;
    rbCrownInst.receiveShadow = true;
    rbCrownInst.frustumCulled = false;
    const rbDummy = new THREE.Object3D();
    for (let ti = 0; ti < 7; ti += 1) {
      const a = (ti / 6) * Math.PI * 2;
      const tr = ti === 0 ? 0 : 3.2;
      const sc = ti === 0 ? 0.92 : 0.68;
      rbDummy.position.set(Math.cos(a) * tr, 0.36, Math.sin(a) * tr);
      rbDummy.rotation.set(0, a + ti * 0.9, 0);
      rbDummy.scale.setScalar(sc);
      rbDummy.updateMatrix();
      rbTrunkInst.setMatrixAt(ti, rbDummy.matrix);
      rbCrownInst.setMatrixAt(ti, rbDummy.matrix);
    }
    rbTrunkInst.instanceMatrix.needsUpdate = true;
    rbCrownInst.instanceMatrix.needsUpdate = true;
    const rbLampGeos = [];
    const rbShadeGeos = [];
    for (let li = 0; li < 4; li += 1) {
      const a = (li / 4) * Math.PI * 2 + Math.PI * 0.25;
      const lx = Math.cos(a) * 9.5;
      const lz = Math.sin(a) * 9.5;
      addPart(rbLampGeos, new THREE.CylinderGeometry(0.08, 0.13, 4.6, 8), lx, 2.45, lz);
      addPart(rbLampGeos, new THREE.BoxGeometry(1.1, 0.08, 0.08), lx, 4.55, lz, 0, -a);
      for (const s of [-0.5, 0.5]) {
        const sg = new THREE.SphereGeometry(0.20, 8, 6);
        sg.translate(lx + Math.cos(a) * s, 4.72, lz + Math.sin(a) * s);
        rbShadeGeos.push(sg);
      }
    }
    rbGrp.add(rbCurb, rbLawn, rbRingOuter, rbRingInner, rbTrunkInst, rbCrownInst);
    rbGrp.add(new THREE.Mesh(mergeSimpleGeometries(rbLampGeos), rbIronMat));
    rbGrp.add(new THREE.Mesh(mergeSimpleGeometries(rbShadeGeos), rbGlobeMat));
    group.add(rbGrp);

    // 3e) 大台阶南侧中轴圆角草坪升旗台岛与 17m 银白旗杆（[-187.9, 385.0]，朝向 +12.3° 严格平行双幅主道）
    const flagIsland = new THREE.Group();
    flagIsland.position.set(-187.9, 0, 385.0);
    flagIsland.rotation.y = 0.215;
    const fiShape = new THREE.Shape();
    const hw = 2.6;
    const hh = 7.0;
    fiShape.absarc(0, hh, hw, 0, Math.PI, false);
    fiShape.absarc(0, -hh, hw, Math.PI, Math.PI * 2, false);
    fiShape.closePath();
    const fiCurbGeo = new THREE.ExtrudeGeometry(fiShape, { depth: 0.28, bevelEnabled: false, curveSegments: 16 });
    fiCurbGeo.rotateX(-Math.PI * 0.5);
    const fiCurb = new THREE.Mesh(fiCurbGeo, rbCurbMat);
    fiCurb.position.y = 0.08;
    const fiLawn = new THREE.Mesh(fiCurbGeo, rbLawnMat);
    fiLawn.scale.set(0.92, 1.0, 0.94);
    fiLawn.position.y = 0.14;
    const fiShrubZs = [-5.2, -3.4, 3.4, 5.2];
    const fiShrubInst = new THREE.InstancedMesh(
      buildShrubCardsGeo(386),
      getHeroFoliageMaterial('shrub', { color: '#3b6236', deciduous: false }),
      fiShrubZs.length
    );
    fiShrubInst.castShadow = true;
    fiShrubInst.receiveShadow = true;
    fiShrubInst.frustumCulled = false;
    fiShrubZs.forEach((sz, idx) => {
      rbDummy.position.set(0, 0.34, sz);
      rbDummy.rotation.set(0, idx * 1.15, 0);
      rbDummy.scale.set(1.35, 0.95, 1.15);
      rbDummy.updateMatrix();
      fiShrubInst.setMatrixAt(idx, rbDummy.matrix);
    });
    fiShrubInst.instanceMatrix.needsUpdate = true;
    const fiPlinth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.72, 2.4), rbCurbMat);
    fiPlinth.position.y = 0.56;
    const fiPoleMat = new THREE.MeshStandardMaterial({ color: '#dde2e8', roughness: 0.24, metalness: 0.78 });
    const fiPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 17.0, 12), fiPoleMat);
    fiPole.position.y = 9.0;
    fiPole.castShadow = true;
    const fiFlag = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.85), new THREE.MeshStandardMaterial({ color: '#c82420', roughness: 0.72, side: THREE.DoubleSide }));
    fiFlag.position.set(1.45, 16.3, 0);
    flagIsland.add(fiCurb, fiLawn, fiPlinth, fiPole, fiFlag, fiShrubInst);
    group.add(flagIsland);

    // 3f) 008 西北方格树阵铺装广场 + 007 东侧条纹规整草坪训练场（对照 Google 高清卫星图）
    const sqPlaza = new THREE.Group();
    sqPlaza.position.set(-356.0, 0, 336.0);
    sqPlaza.rotation.y = -0.44;
    const sqBase = new THREE.Mesh(new THREE.BoxGeometry(36.0, 0.08, 34.0), penMat);
    sqBase.position.y = 0.05;
    sqBase.receiveShadow = true;
    sqPlaza.add(sqBase);
    const pitGeos = [];
    const sqTreeCoords = [];
    for (let gx = -14.0; gx <= 14.1; gx += 7.0) {
      for (let gz = -10.5; gz <= 10.6; gz += 7.0) {
        addPart(pitGeos, new THREE.BoxGeometry(2.1, 0.16, 2.1), gx, 0.10, gz);
        sqTreeCoords.push([gx, gz]);
      }
    }
    const sqBlTrunkGeo = getBlenderTreeFullTrunkSync('tree_broadleaf_b');
    const sqBlCrownGeo = getBlenderTreePartsSync('tree_broadleaf_b')?.crownGeo;
    const useBlSq = Boolean(sqBlTrunkGeo && sqBlCrownGeo);
    const sqTrunkGeo = useBlSq ? sqBlTrunkGeo : buildBranchTrunkGeometry({ trunkH: 2.9, trunkR: 0.18, baseY: 0, branches: 4, branchStartY: 2.0, branchLen: 1.2, seed: 389 });
    const sqCrownGeo = useBlSq ? sqBlCrownGeo : buildBroadleafCanopyCardsGeo(390);
    const sqTrunkInst = new THREE.InstancedMesh(sqTrunkGeo, getBarkMaterial('platanus', null, useBlSq ? { vertexColors: true } : undefined), sqTreeCoords.length);
    const sqCrownInst = new THREE.InstancedMesh(sqCrownGeo, getHeroFoliageMaterial('broadleaf', { color: '#527640', deciduous: true }), sqTreeCoords.length);
    sqTrunkInst.castShadow = true;
    sqTrunkInst.frustumCulled = false;
    sqCrownInst.castShadow = true;
    sqCrownInst.receiveShadow = true;
    sqCrownInst.frustumCulled = false;
    sqTreeCoords.forEach(([gx, gz], idx) => {
      const sc = 0.64 + (idx % 3) * 0.04;
      rbDummy.position.set(gx, 0.12, gz);
      rbDummy.rotation.set(0, idx * 1.37, 0);
      rbDummy.scale.setScalar(sc);
      rbDummy.updateMatrix();
      sqTrunkInst.setMatrixAt(idx, rbDummy.matrix);
      sqCrownInst.setMatrixAt(idx, rbDummy.matrix);
    });
    sqTrunkInst.instanceMatrix.needsUpdate = true;
    sqCrownInst.instanceMatrix.needsUpdate = true;
    sqPlaza.add(new THREE.Mesh(mergeSimpleGeometries(pitGeos), penDarkMat), sqTrunkInst, sqCrownInst);
    group.add(sqPlaza);

    // 007 东侧大型条纹矩形训练草坪（x∈[-74,48], z∈[224,364]）
    const stripeField = new THREE.Group();
    stripeField.position.set(-14.0, 0, 294.0);
    stripeField.rotation.y = -0.14;
    const stDarkMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#6b8650', roughness: 0.94 }), { minUp: 0.45, maxUp: 0.85, strength: 0.88 });
    const stLightMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#78925a', roughness: 0.94 }), { minUp: 0.45, maxUp: 0.85, strength: 0.88 });
    const stDarkGeos = [];
    const stLightGeos = [];
    for (let si = 0; si < 10; si += 1) {
      const sx = -54.0 + (si + 0.5) * 12.0;
      const g = new THREE.PlaneGeometry(11.9, 134.0);
      g.rotateX(-Math.PI * 0.5);
      g.translate(sx, 0.04, 0);
      if (si % 2 === 0) stDarkGeos.push(g);
      else stLightGeos.push(g);
    }
    const sfDark = new THREE.Mesh(mergeSimpleGeometries(stDarkGeos), stDarkMat);
    const sfLight = new THREE.Mesh(mergeSimpleGeometries(stLightGeos), stLightMat);
    sfDark.receiveShadow = true;
    sfLight.receiveShadow = true;
    stripeField.add(sfDark, sfLight);
    group.add(stripeField);
  }

  // 4) 文汇路 黛黉苑实景补全：红瓦飞檐滨水水榭亭 + 汉白玉拱桥（对照 黛黉苑.jpg & 35_张謇先生雕像_360.jpg）
  if (campusId === 'wenhuilu') {
    const blWhlRedPav = getCachedBlenderModelSync('buildings', 'pavilion_waterside_red');
    const blWhlBr = getCachedBlenderModelSync('buildings', 'bridge_jiangnan_arch');
    const redTilePavMat = applyRoofSnow(new THREE.MeshStandardMaterial({
      map: getRoofTexture('#c85a3a'),
      bumpMap: roofPbr.bumpMap,
      bumpScale: 0.08,
      roughnessMap: roofPbr.roughnessMap,
      roughness: 0.84,
    }), { minUp: 0.40, maxUp: 0.78, strength: 0.92 });
    // 池北岸红瓦飞檐水榭亭（坐落于张謇雕塑东侧岸畔 [62, 130]）
    const dPav = new THREE.Group();
    dPav.position.set(62.5, 0.32, 129.5);
    const dDeck = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.55, 5.2), marbleMat);
    dDeck.position.y = 0.45;
    dDeck.castShadow = true;
    dDeck.receiveShadow = true;
    dPav.add(dDeck);
    if (blWhlRedPav) {
      // Batch 7：GLB 红瓦重檐飞檐水榭亭置于石台 dDeck 顶面（局部 y=0.725），与东侧四跨长廊屋顶留净距
      mountBlenderGroup(dPav, blWhlRedPav.group, [0, 0.725, 0], [1.04, 0.98, 0.86]);
    } else {
      for (const cx of [-3.1, 0, 3.1]) {
        for (const cz of [-2.0, 2.0]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.2, 8), darkWoodMat);
          col.position.set(cx, 2.25, cz);
          col.castShadow = true;
          dPav.add(col);
        }
      }
      const dRail = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.72, 0.16), marbleMat);
      dRail.position.set(0, 1.05, 2.3);
      const dEave1 = createRectPyramidRoof(5.6, 1.35, 1.24, 0.92, redTilePavMat);
      dEave1.position.y = 4.35;
      const dNeck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.85, 2.8), new THREE.MeshStandardMaterial({ color: '#eceae4', roughness: 0.82 }));
      dNeck.position.y = 5.45;
      const dEave2 = createRectPyramidRoof(3.6, 1.25, 1.20, 0.88, redTilePavMat);
      dEave2.position.y = 6.28;
      dPav.add(dRail, dEave1, dNeck, dEave2);
    }
    group.add(dPav);

    // 黛黉苑池北岸红瓦四跨长廊（自亭东侧延伸，对照 张謇雕塑.jpg）+ 北岸太湖石景石
    const corr = new THREE.Group();
    corr.position.set(73.0, 0.32, 129.5);
    const cDeck = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.45, 3.0), marbleMat);
    cDeck.position.y = 0.225;
    cDeck.receiveShadow = true;
    corr.add(cDeck);
    for (let cx = -5.6; cx <= 5.61; cx += 2.8) {
      for (const cz of [-1.15, 1.15]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.7, 7), darkWoodMat);
        col.position.set(cx, 1.75, cz);
        col.castShadow = true;
        corr.add(col);
      }
    }
    const dwarfWall = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.72, 0.22), new THREE.MeshStandardMaterial({ color: '#eceae4', roughness: 0.86 }));
    dwarfWall.position.set(0, 0.82, -1.15);
    const cRoof = createRectPyramidRoof(6.6, 1.05, 1.95, 0.48, redTilePavMat);
    cRoof.scale.set(1.0, 1.0, 1.0);
    cRoof.position.set(0, 3.45, 0);
    corr.add(dwarfWall, cRoof);
    group.add(corr);

    // 太湖石双叠石景（柔和石色，避开纯灰椭球感）
    const rockMatWhl = getSharedEnvMat('whl_taihu_stone', () => new THREE.MeshStandardMaterial({ color: '#9ca2a6', roughness: 0.88 }));
    const taihuGrp = new THREE.Group();
    taihuGrp.position.set(56.5, 0.22, 130.8);
    const rockA = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 1), rockMatWhl);
    rockA.scale.set(0.95, 1.55, 0.62);
    rockA.position.set(0, 1.15, 0);
    rockA.rotation.set(0.15, 0.4, -0.12);
    rockA.castShadow = true;
    const rockB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 1), rockMatWhl);
    rockB.scale.set(1.2, 0.9, 0.72);
    rockB.position.set(0.85, 0.58, 0.28);
    rockB.castShadow = true;
    taihuGrp.add(rockA, rockB);
    group.add(taihuGrp);

    // 黛黉苑荷花池黛黉桥（Batch 7 GLB 单孔圆弧拱桥；「黛黉」桥名牌保留 JS 贴附券脸墙）
    const greyBrickArchMat = getSharedEnvMat('whl_daihong_brick', () => new THREE.MeshStandardMaterial({ color: '#8c9094', roughness: 0.86 }));
    const bridgePlaqueMat = getSharedEnvMat('whl_daihong_plaque', () => new THREE.MeshStandardMaterial({ map: getSignTexture('黛黉', 'whl_daihong_bridge'), roughness: 0.48 }));
    const archBridge = new THREE.Group();
    archBridge.position.set(63.5, 0.38, 147.0);
    if (blWhlBr) {
      // 桥中心对齐黛黉苑池水面中心偏南（世界 z=147.8，即 archBridge 局部 z=+0.8），主跨 28m（z 133.8..161.8），
      // 北端缓步止于 z≈132.18（恰在水榭石台南缘 132.1 之外不重叠），南端落于南岸 z≈163.42（湖岸 162.0 之外岸上）；
      // 拱券净洞约 19.6m（z 138.0..157.6）全部落在开阔水面（132.81..162.0）内，券顶内缘距水面净空约 1.4m。
      const whlBrHolder = new THREE.Group();
      whlBrHolder.position.set(0, 0.67, 0.8);
      whlBrHolder.rotation.y = Math.PI * 0.5;
      whlBrHolder.userData.noMerge = true;
      archBridge.add(whlBrHolder);
      mountBlenderGroup(whlBrHolder, blWhlBr.group, [0, 0, 0], [2.8, 1.05, 0.914]);
    } else {
    // 桥面弧顶在 y≈2.78；半圆拱孔中心 (0, -1.8) 半径 3.85 → 拱顶 y=2.05，留出 0.73m 完整券环！
    const archWallShape = new THREE.Shape();
    archWallShape.moveTo(-18.0, -0.4);
    archWallShape.lineTo(-18.0, 0.65);
    archWallShape.quadraticCurveTo(0, 4.95, 18.0, 0.65);
    archWallShape.lineTo(18.0, -0.4);
    archWallShape.lineTo(3.85, -0.4);
    archWallShape.absarc(0, -1.8, 3.85, Math.asin(1.4 / 3.85), Math.PI - Math.asin(1.4 / 3.85), false);
    archWallShape.lineTo(-18.0, -0.4);
    const archWallGeo = new THREE.ExtrudeGeometry(archWallShape, { depth: 2.35, bevelEnabled: false });
    archWallGeo.rotateY(Math.PI * 0.5);
    archWallGeo.translate(-1.175, 0, 0);
    const archVault = new THREE.Mesh(archWallGeo, greyBrickArchMat);
    archVault.castShadow = true;
    archVault.receiveShadow = true;
    archBridge.add(archVault);

    const railStepGeos = [];
    for (let s = -12; s <= 12; s += 1) {
      const t = s / 12;
      const archY = (1 - t * t) * 2.15 + 0.58;
      const step = new THREE.BoxGeometry(2.55, 0.22, 1.56);
      step.translate(0, archY, s * 1.52);
      railStepGeos.push(step);
      for (const side of [-1, 1]) {
        const bal = new THREE.BoxGeometry(0.14, 0.72, 1.52);
        bal.translate(side * 1.18, archY + 0.44, s * 1.52);
        railStepGeos.push(bal);
      }
    }
    for (let pi = 0; pi < 8; pi += 1) {
      const s = -10.5 + pi * 3.0;
      const t = s / 12;
      const archY = (1 - t * t) * 2.15 + 0.58;
      for (const side of [-1, 1]) {
        const p = new THREE.BoxGeometry(0.24, 0.98, 0.24);
        p.translate(side * 1.18, archY + 0.56, s * 1.52);
        railStepGeos.push(p);
        const bud = new THREE.SphereGeometry(0.12, 8, 6);
        bud.scale(0.9, 1.25, 0.9);
        bud.translate(side * 1.18, archY + 1.14, s * 1.52);
        railStepGeos.push(bud);
      }
    }
    const bridgeStone = new THREE.Mesh(mergeSimpleGeometries(railStepGeos), marbleMat);
    bridgeStone.castShadow = true;
    bridgeStone.receiveShadow = true;
    archBridge.add(bridgeStone);
    }
    for (const side of [-1, 1]) {
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(blWhlBr ? 1.7 : 3.6, blWhlBr ? 0.38 : 1.05), bridgePlaqueMat);
      pl.position.set(side * (blWhlBr ? 1.34 : 1.32), blWhlBr ? 1.63 : 2.38, blWhlBr ? 0.8 : 0);
      pl.rotation.y = side * Math.PI * 0.5;
      archBridge.add(pl);
    }
    group.add(archBridge);

    // 北区宿舍中心绿地（x=48..88, z=-218..-178，对照 BV1e_0030 & BV18_0142：圆广场 + 圆形石喷泉 + 白色平顶圆花廊 + 双座红顶月洞门方亭 + 公寓标牌）
    const dormGarden = new THREE.Group();
    dormGarden.position.set(68.0, 0, -198.0);
    const whiteTileMat = getSharedEnvMat('whl_dorm_pav_white', () => new THREE.MeshStandardMaterial({ color: '#eef0ee', roughness: 0.68 }));
    const pavRedRoofMat = getSharedEnvMat('whl_dorm_pav_red', () => new THREE.MeshStandardMaterial({ map: getRoofTexture('#b04234'), roughness: 0.80 }));
    const ftnStoneMat = getSharedEnvMat('whl_dorm_ftn_stone', () => new THREE.MeshStandardMaterial({ color: '#bfc3c6', roughness: 0.84 }));
    const ftnWaterMat = getSharedEnvMat('whl_dorm_ftn_water', () => new THREE.MeshStandardMaterial({ color: '#4c92b8', roughness: 0.14, metalness: 0.16, transparent: true, opacity: 0.82 }));
    const plazaDisc = new THREE.Mesh(new THREE.CylinderGeometry(14.0, 14.3, 0.16, 32), ftnStoneMat);
    plazaDisc.position.y = 0.08;
    plazaDisc.receiveShadow = true;
    const ftnRim = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.28, 10, 28), marbleMat);
    ftnRim.rotation.x = Math.PI / 2;
    ftnRim.position.y = 0.42;
    const ftnWater = new THREE.Mesh(new THREE.CylinderGeometry(3.45, 3.45, 0.30, 28), ftnWaterMat);
    ftnWater.position.y = 0.30;
    const ftnPed = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 1.35, 16), marbleMat);
    ftnPed.position.y = 0.82;
    const ftnBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 0.55, 0.36, 20), marbleMat);
    ftnBowl.position.y = 1.55;
    dormGarden.add(plazaDisc, ftnRim, ftnWater, ftnPed, ftnBowl);
    // 环绕白色平顶圆花廊（r=8.8..10.4m, 10 根白柱 + 双环梁 + 20 根径向木格栅）
    const pColGeos = [];
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      const cx = Math.cos(a) * 9.6;
      const cz = Math.sin(a) * 9.6;
      const col = new THREE.BoxGeometry(0.30, 3.1, 0.30);
      col.translate(cx, 1.71, cz);
      pColGeos.push(col);
    }
    for (let i = 0; i < 20; i += 1) {
      const a = (i / 20) * Math.PI * 2;
      const cx = Math.cos(a) * 9.6;
      const cz = Math.sin(a) * 9.6;
      const slat = new THREE.BoxGeometry(2.3, 0.16, 0.16);
      slat.rotateY(-a);
      slat.translate(cx, 3.42, cz);
      pColGeos.push(slat);
    }
    const ringOuter = new THREE.TorusGeometry(10.4, 0.18, 6, 36);
    ringOuter.rotateX(Math.PI / 2);
    ringOuter.translate(0, 3.28, 0);
    const ringInner = new THREE.TorusGeometry(8.8, 0.18, 6, 36);
    ringInner.rotateX(Math.PI / 2);
    ringInner.translate(0, 3.28, 0);
    pColGeos.push(ringOuter, ringInner);
    dormGarden.add(new THREE.Mesh(mergeSimpleGeometries(pColGeos), whiteTileMat));
    // 双座白瓷砖方亭（外拉至 ±14.6, ∓9.8 零碰花廊；月洞门朝外迎宾）
    const moonWallShape = new THREE.Shape();
    moonWallShape.moveTo(-2.3, 0); moonWallShape.lineTo(2.3, 0); moonWallShape.lineTo(2.3, 3.2); moonWallShape.lineTo(-2.3, 3.2); moonWallShape.closePath();
    const moonHole = new THREE.Path();
    moonHole.absarc(0, 1.45, 1.05, 0, Math.PI * 2, true);
    moonWallShape.holes.push(moonHole);
    const moonWallGeo = new THREE.ExtrudeGeometry(moonWallShape, { depth: 0.32, bevelEnabled: false });
    moonWallGeo.translate(0, 0, -0.16);
    for (const [px, pz, pyaw] of [[-14.6, -9.8, -Math.PI * 0.75], [14.6, 9.8, Math.PI * 0.25]]) {
      const pav = new THREE.Group();
      pav.position.set(px, 0.12, pz);
      pav.rotation.y = pyaw;
      const base = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.26, 5.0), ftnStoneMat);
      base.position.y = 0.13;
      base.receiveShadow = true;
      const mw = new THREE.Mesh(moonWallGeo, whiteTileMat);
      mw.position.set(0, 0.26, 2.2);
      mw.castShadow = true;
      const pGeos = [];
      for (const sx of [-2.15, 2.15]) {
        const c = new THREE.BoxGeometry(0.28, 3.2, 0.28);
        c.translate(sx, 1.86, -2.15);
        pGeos.push(c);
      }
      const b1 = new THREE.BoxGeometry(3.4, 0.44, 0.55);
      b1.translate(0, 0.48, -1.65);
      pGeos.push(b1);
      pav.add(base, mw, new THREE.Mesh(mergeSimpleGeometries(pGeos), whiteTileMat));
      const pRoof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 1.85, 4), pavRedRoofMat);
      pRoof.rotation.y = Math.PI * 0.25;
      pRoof.position.y = 4.38;
      pRoof.castShadow = true;
      pav.add(pRoof);
      dormGarden.add(pav);
    }
    // “文汇路校区学生公寓”白字标牌（旋转 45° 朝向东南步道正面可读）
    const gSignGrp = new THREE.Group();
    gSignGrp.position.set(6.5, 0, 15.8);
    gSignGrp.rotation.y = Math.PI * 0.22;
    const gSignBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.36, 0.46), ftnStoneMat);
    gSignBase.position.y = 0.18;
    const gSignBoard = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 1.05, 0.16),
      getSharedEnvMat('whl_dorm_sign_mat', () => new THREE.MeshStandardMaterial({ map: getSignTexture('文汇路校区学生公寓', 'whl_dorm_garden_sign'), roughness: 0.52 }))
    );
    gSignBoard.position.y = 0.88;
    gSignGrp.add(gSignBase, gSignBoard);
    dormGarden.add(gSignGrp);
    group.add(dormGarden);
  }

  // 5) 荷花池：校内运河南岸红白护栏+架空绿粗管（007–009 门前）与大学南路东侧《荷花池公园湖》离线实景（对照 BV1ws/BV1q 4K）
  if (campusId === 'hehuachi') {
    // 5a. 校内运河南岸（007–009 北侧 z≈-26.5）红白横杆护栏 + 架空绿色粗管（尺寸估算）
    const bankPts = [[-174, -26.2], [-148, -26.8], [-52, -26.8], [-40, -23.0]];
    const railRedGeos = [];
    const railWhiteGeos = [];
    const greenPipeGeos = [];
    for (let i = 0; i < bankPts.length - 1; i += 1) {
      const [x1, z1] = bankPts[i];
      const [x2, z2] = bankPts[i + 1];
      const dx = x2 - x1; const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      // 行走碰撞：红白护栏圆串（估算 r 0.22m）
      addExtraSegment(x1, z1, x2, z2, 0.22, 1.2);
      const yaw = Math.atan2(dx, dz);
      const mx = (x1 + x2) * 0.5; const mz = (z1 + z2) * 0.5;
      // 绿粗管（架空约 0.55m，略偏北侧靠岸）
      const pipe = new THREE.CylinderGeometry(0.18, 0.18, len, 8);
      pipe.rotateX(Math.PI / 2);
      pipe.rotateY(yaw);
      pipe.translate(mx, 0.62, mz - 0.55);
      greenPipeGeos.push(pipe);
      // 红白分节护栏（每 2.4m 交替红/白）
      const segs = Math.max(2, Math.floor(len / 2.4));
      for (let s = 0; s < segs; s += 1) {
        const f0 = s / segs;
        const f1 = (s + 1) / segs;
        const sx = x1 + dx * ((f0 + f1) * 0.5);
        const sz = z1 + dz * ((f0 + f1) * 0.5);
        const segLen = len / segs;
        const targetArr = s % 2 === 0 ? railRedGeos : railWhiteGeos;
        const barTop = new THREE.BoxGeometry(0.08, 0.08, segLen);
        barTop.rotateY(yaw); barTop.translate(sx, 1.02, sz);
        targetArr.push(barTop);
        const barMid = new THREE.BoxGeometry(0.07, 0.07, segLen);
        barMid.rotateY(yaw); barMid.translate(sx, 0.60, sz);
        targetArr.push(barMid);
      }
      const posts = Math.max(2, Math.floor(len / 3.2));
      for (let p = 0; p <= posts; p += 1) {
        const f = p / posts;
        const px = x1 + dx * f; const pz = z1 + dz * f;
        const post = new THREE.BoxGeometry(0.09, 1.08, 0.09);
        post.translate(px, 0.54, pz);
        (p % 2 === 0 ? railRedGeos : railWhiteGeos).push(post);
      }
    }
    const bankRedMat = getSharedEnvMat('hhc_canal_rail_red', () => new THREE.MeshStandardMaterial({ color: '#c43b30', roughness: 0.62 }));
    const bankWhiteMat = getSharedEnvMat('hhc_canal_rail_white', () => new THREE.MeshStandardMaterial({ color: '#eff1ee', roughness: 0.66 }));
    const bankPipeMat = getSharedEnvMat('hhc_canal_pipe_green', () => new THREE.MeshStandardMaterial({ color: '#2f7a4e', roughness: 0.58, metalness: 0.14 }));
    group.add(new THREE.Mesh(mergeSimpleGeometries(railRedGeos), bankRedMat));
    group.add(new THREE.Mesh(mergeSimpleGeometries(railWhiteGeos), bankWhiteMat));
    group.add(new THREE.Mesh(mergeSimpleGeometries(greenPipeGeos), bankPipeMat));

  }

  return {
    lakeMaterials,
    lakeSurfaces,
    rippleBump,
    heroWaterCtrl,
    parkNightMats,
    lotusControls: { padInsts: lotusPadInsts, flowerInsts: lotusFlowerInsts, reedInst, reedCount: reedSpots.length },
  };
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

// 5. 运动场设施（田径场跑道、足球场草坪与球门网、阶梯看台挑棚、四隅高杆灯塔、自适应朝向篮球/网球场与墨绿围网）
function addSportsFacilities(group, data, pickables) {
  const campusName = data.元信息?.校区名称 || '';
  const campusId = data.元信息?.校区id || '';
  const sportsSnowOpts = { minUp: 0.50, maxUp: 0.85, strength: 0.84 };
  const trackMat = getSharedEnvMat(
    campusId === 'hehuachi' ? 'sports_track_hhc_blue' : 'sports_track',
    () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: campusId === 'hehuachi' ? getHehuachiBlueTrackTexture() : getTrackTexture(), roughness: 0.86 }), sportsSnowOpts)
  );
  const trackInnerMat = getSharedEnvMat('sports_track_inner', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#c4725e', roughness: 0.9 }), sportsSnowOpts));
  const tennisBaseMat = getSharedEnvMat('sports_tennis_base', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#46745e', roughness: 0.88 }), sportsSnowOpts));
  const poleMat = getSharedEnvMat('sports_pole', () => new THREE.MeshStandardMaterial({ color: '#f2f5f7', roughness: 0.4, metalness: 0.3 }));
  const goalNetMat = getSharedEnvMat('sports_goal_net', () => new THREE.MeshStandardMaterial({
    color: '#f2f6f8',
    transparent: true,
    opacity: 0.44,
    roughness: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  const towerSteelMat = getSharedEnvMat('sports_tower_steel', () => new THREE.MeshStandardMaterial({ color: '#bcc5ce', roughness: 0.38, metalness: 0.65 }));
  const towerHeadMat = getSharedEnvMat('sports_tower_head', () => new THREE.MeshStandardMaterial({ color: '#2b333c', roughness: 0.52, metalness: 0.48 }));
  const fencePostMat = getSharedEnvMat('sports_fence_post', () => new THREE.MeshStandardMaterial({ color: '#1f5e42', roughness: 0.55, metalness: 0.42 }));
  const fenceTexBase = getChainLinkFenceTexture();
  const standConcreteMat = getSharedEnvMat('sports_stand_concrete', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#e2e4e6', roughness: 0.80 }), sportsSnowOpts));
  const standStepMat = getSharedEnvMat('sports_stand_step', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#c8cdd2', roughness: 0.84 }), sportsSnowOpts));
  const standCanopyMat = getSharedEnvMat(`sports_stand_canopy|${campusId === 'yangzijin' ? 'blue' : 'slate'}`, () => applyRoofSnow(new THREE.MeshStandardMaterial({
    color: campusId === 'yangzijin' ? '#2f6fd2' : '#436c96',
    roughness: 0.38,
    metalness: 0.35,
  }), { minUp: 0.45, maxUp: 0.84, strength: 0.90 }));
  const floodlightMats = [];

  // 严格几何净空校验：确保田径场看台绝不压入任何建筑、道路、水体或其他运动场
  function isGrandstandFootprintClear(cx, cz, minorX, minorZ, majorX, majorZ, halfW, halfL, selfItem) {
    const samplePts = [];
    for (const s of [-0.95, -0.45, 0, 0.45, 0.95]) {
      for (const t of [-0.85, 0, 0.85]) {
        samplePts.push([
          cx + minorX * (t * halfW) + majorX * (s * halfL),
          cz + minorZ * (t * halfW) + majorZ * (s * halfL),
        ]);
      }
    }
    for (const [px, pz] of samplePts) {
      for (const b of data.建筑 || []) {
        const ring = b.轮廓 || [];
        if (ring.length < 3) continue;
        const bnd = ringBounds(ring);
        if (px >= bnd.minX - 2.4 && px <= bnd.maxX + 2.4 && pz >= bnd.minZ - 2.4 && pz <= bnd.maxZ + 2.4) {
          return false;
        }
      }
      for (const w of data.水系 || []) {
        const ring = w.轮廓 || [];
        if (ring.length < 3) continue;
        const bnd = ringBounds(ring);
        if (px >= bnd.minX - 2.0 && px <= bnd.maxX + 2.0 && pz >= bnd.minZ - 2.0 && pz <= bnd.maxZ + 2.0) {
          return false;
        }
      }
      for (const sp of data.运动场 || []) {
        if (sp === selfItem) continue;
        const ring = sp.轮廓 || [];
        if (ring.length < 3) continue;
        const bnd = ringBounds(ring);
        if (px >= bnd.minX - 2.0 && px <= bnd.maxX + 2.0 && pz >= bnd.minZ - 2.0 && pz <= bnd.maxZ + 2.0) {
          return false;
        }
      }
      for (const r of data.道路 || []) {
        const pts = r.轮廓 || [];
        const req = (r.宽度米 || 6.5) * 0.5 + 2.4;
        for (let i = 0; i < pts.length - 1; i += 1) {
          const [ax, az] = pts[i];
          const [bx, bz] = pts[i + 1];
          const dx = bx - ax;
          const dz = bz - az;
          const l2 = dx * dx + dz * dz;
          const u = l2 > 1e-4 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
          if (Math.hypot(px - (ax + u * dx), pz - (az + u * dz)) < req) return false;
        }
      }
    }
    return true;
  }

  // 为篮球场/网球场沿真实多边形边界加装墨绿半透明铁丝围网与钢管立柱（长边留 4.4m 行人入口缺口）
  function addCourtPerimeterFence(ring) {
    if (!ring || ring.length < 3) return;
    const fenceH = campusId === 'shouxi' ? 3.6 : 3.25;
    let longestIdx = 0;
    let longestLen = -1;
    for (let i = 0; i < ring.length; i += 1) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const L = Math.hypot(x2 - x1, z2 - z1);
      if (L > longestLen) {
        longestLen = L;
        longestIdx = i;
      }
    }
    const postGeo = new THREE.CylinderGeometry(0.065, 0.075, fenceH + 0.15, 6);
    for (let i = 0; i < ring.length; i += 1) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 4.0) continue;
      const rotY = Math.atan2(dx, dz);

      // 若为最长边且大于 18m，中段留 4.4m 敞开入口供师生进出
      const subSpans = (i === longestIdx && segLen > 18)
        ? [[0, (segLen - 4.4) * 0.5], [(segLen + 4.4) * 0.5, segLen]]
        : [[0, segLen]];

      for (const [s0, s1] of subSpans) {
        const spanL = s1 - s0;
        if (spanL < 1.5) continue;
        // 行走碰撞：球场围网圆串（估算 r 0.14m）；仅在该场地已有 4.4m 入口缺口时登记，避免封死场地
        if (longestLen > 18) {
          const fa = s0 / segLen;
          const fb = s1 / segLen;
          addExtraSegment(x1 + dx * fa, z1 + dz * fa, x1 + dx * fb, z1 + dz * fb, 0.14, 1.4);
        }
        const fracMid = (s0 + s1) * 0.5 / segLen;
        const mx = x1 + dx * fracMid;
        const mz = z1 + dz * fracMid;

        const tex = fenceTexBase.clone();
        tex.userData.shared = false;
        tex.needsUpdate = true;
        tex.repeat.set(Math.max(1, Math.round(spanL / 4.2)), 1);
        const fMat = new THREE.MeshStandardMaterial({
          map: tex,
          transparent: true,
          alphaTest: 0.08,
          roughness: 0.58,
          metalness: 0.35,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(spanL, fenceH), fMat);
        panel.position.set(mx, 0.12 + fenceH * 0.5, mz);
        panel.rotation.y = rotY + Math.PI / 2;
        group.add(panel);

        const nPosts = Math.max(2, Math.round(spanL / 8.0) + 1);
        for (let pi = 0; pi < nPosts; pi += 1) {
          const dist = s0 + (pi / (nPosts - 1)) * spanL;
          const f = dist / segLen;
          const post = new THREE.Mesh(postGeo, fencePostMat);
          post.position.set(x1 + dx * f, 0.12 + fenceH * 0.5, z1 + dz * f);
          group.add(post);
        }
      }
    }
  }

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
      const isYzjTrack = campusId === 'yangzijin';
      const isWestTrack = isYzjTrack && item.名称.includes('西区');
      if (isYzjTrack) {
        // 扬子津两座开敞式圆角椭圆田径场（严格对照卫星实拍：无蓝顶大看台与 19.5m 高杆灯塔，保留低矮墨绿围网）
        const apronMat = getSharedEnvMat(
          isWestTrack ? 'yzj_track_apron_west' : 'yzj_track_apron_east',
          () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: isWestTrack ? '#3b6660' : '#5c877e', roughness: 0.90 }), sportsSnowOpts)
        );
        mesh = new THREE.Mesh(geo, apronMat);
        mesh.position.y = 0.08;
        const fenceTex = fenceTexBase.clone();
        fenceTex.needsUpdate = true;
        fenceTex.repeat.set(6, 1);
        const yzjFenceMat = getSharedEnvMat('yzj_track_wire_fence', () => new THREE.MeshStandardMaterial({
          map: fenceTex,
          color: '#245840',
          transparent: true,
          opacity: 0.52,
          roughness: 0.7,
          side: THREE.DoubleSide,
          depthWrite: false,
        }));
        const trRing = item.轮廓;
        const postGeos = [];
        // 入口门洞（估算）：东区田径场在东面长边（边 1：P1→P2）中点留 4.4m；
        // 西区田径场在东南角（顶点 1）两邻边各退 3.1m 切角，斜口净宽约 4.4m
        const yzjGate = isWestTrack ? { cornerV: 1, trim: 3.1 } : { edge: 1, width: 4.4 };
        for (let fi = 0; fi < trRing.length; fi += 1) {
          const [x1, z1] = trRing[fi];
          const [x2, z2] = trRing[(fi + 1) % trRing.length];
          const fLen = Math.hypot(x2 - x1, z2 - z1);
          if (fLen < 2) continue;
          let spans = [[0, fLen]];
          if (yzjGate.edge === fi) {
            spans = [[0, (fLen - yzjGate.width) * 0.5], [(fLen + yzjGate.width) * 0.5, fLen]];
          } else if (yzjGate.cornerV === (fi + 1) % trRing.length) {
            spans = [[0, fLen - yzjGate.trim]];
          } else if (yzjGate.cornerV === fi) {
            spans = [[yzjGate.trim, fLen]];
          }
          const ux = (x2 - x1) / fLen;
          const uz = (z2 - z1) / fLen;
          for (const [s0, s1] of spans) {
            const spanL = s1 - s0;
            if (spanL < 1.5) continue;
            const ax = x1 + ux * s0;
            const az = z1 + uz * s0;
            const bx = x1 + ux * s1;
            const bz = z1 + uz * s1;
            const panel = new THREE.Mesh(new THREE.PlaneGeometry(spanL, 2.4), yzjFenceMat);
            panel.position.set((ax + bx) * 0.5, 1.25, (az + bz) * 0.5);
            panel.rotation.y = Math.atan2(bx - ax, bz - az) + Math.PI * 0.5;
            group.add(panel);
            // 行走碰撞：围网圆串（估算 r 0.20m、步距 0.9m，保证相邻圆与查询盒重叠不漏缝），门洞处自然断开
            addExtraSegment(ax, az, bx, bz, 0.2, 0.9);
            const nPosts = Math.max(1, Math.floor(spanL / 12));
            for (let pi = 0; pi <= nPosts; pi += 1) {
              const frac = pi / nPosts;
              const pg = new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6);
              pg.translate(ax + (bx - ax) * frac, 1.25, az + (bz - az) * frac);
              postGeos.push(pg);
            }
          }
        }
        if (postGeos.length > 0) group.add(new THREE.Mesh(mergeSimpleGeometries(postGeos), fencePostMat));
      } else {
        // 田径场塑胶跑道 + 严格沿 OBB 主轴对齐的绿茵足球场与球门（江阳南改用规整椭圆贴图消除 NW/SE 方耳，白矮墙沿外廓退开）
        const isJynTrack = campusId === 'jiangyangnan';
        const jynTrackMat = isJynTrack
          ? getSharedEnvMat('jyn_track_apron_green', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#5c7c58', roughness: 0.90 }), sportsSnowOpts))
          : trackMat;
        mesh = new THREE.Mesh(geo, jynTrackMat);
        mesh.position.y = isJynTrack ? 0.08 : 0.11;
        if (!isJynTrack) {
          const pts = item.轮廓.map(([x, z]) => new THREE.Vector3(x, 0.16, z));
          const line = new THREE.LineLoop(
            new THREE.BufferGeometry().setFromPoints(pts),
            new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.72 })
          );
          group.add(line);
        } else {
          const wallMat = getSharedEnvMat('jyn_canal_wall', () => new THREE.MeshStandardMaterial({ color: '#ecece8', roughness: 0.86 }));
          const wGeos = [];
          const trRing = item.轮廓;
          for (let fi = 0; fi < trRing.length; fi += 1) {
            const [x1, z1] = trRing[fi];
            const [x2, z2] = trRing[(fi + 1) % trRing.length];
            const mz = (z1 + z2) * 0.5;
            const mx = (x1 + x2) * 0.5;
            if (mz > 234 || mx > -165) {
              const seg = Math.hypot(x2 - x1, z2 - z1);
              if (seg < 2) continue;
              // 向外退开 2.2m 避免切穿椭圆弯道
              const outDx = mx - obb.cx;
              const outDz = mz - obb.cz;
              const outL = Math.hypot(outDx, outDz) || 1;
              const wg = new THREE.BoxGeometry(0.32, 1.85, seg + 0.35);
              wg.rotateY(Math.atan2(x2 - x1, z2 - z1));
              wg.translate(mx + (outDx / outL) * 2.2, 0.92, mz + (outDz / outL) * 2.2);
              wGeos.push(wg);
            }
          }
          if (wGeos.length) group.add(new THREE.Mesh(mergeSimpleGeometries(wGeos), wallMat));
          addCourtPerimeterFence(item.轮廓);
        }
      }

      const isJynTrack = campusId === 'jiangyangnan';
      const pitchMinor = (isYzjTrack || isJynTrack) ? obb.minorLen * 0.55 : Math.min(58, obb.minorLen * 0.56);
      const pitchMajor = (isYzjTrack || isJynTrack) ? obb.majorLen * 0.52 : Math.min(112, obb.majorLen * 0.67);
      const pitchGroup = new THREE.Group();
      pitchGroup.position.set(obb.cx, 0.15, obb.cz);
      pitchGroup.rotation.y = obb.rotY;

      if (isYzjTrack || isJynTrack) {
        const ovalMat = isJynTrack
          ? getSharedEnvMat('jyn_track_oval_mat', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getJiangyangnanTrackTexture(), roughness: 0.86 }), sportsSnowOpts))
          : getSharedEnvMat(
            isWestTrack ? 'yzj_track_oval_west' : 'yzj_track_oval_east',
            () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getYangzijinTrackTexture(isWestTrack ? 'west' : 'east'), roughness: 0.86 }), sportsSnowOpts)
          );
        const ovalPlane = new THREE.Mesh(new THREE.PlaneGeometry(obb.minorLen, obb.majorLen).rotateX(-Math.PI / 2), ovalMat);
        ovalPlane.position.y = -0.025;
        if (isWestTrack) ovalPlane.rotation.y = Math.PI;
        ovalPlane.receiveShadow = true;
        pitchGroup.add(ovalPlane);
      }

      const pitchGeo = new THREE.PlaneGeometry(pitchMinor, pitchMajor).rotateX(-Math.PI / 2);
      const pitch = new THREE.Mesh(pitchGeo, getSharedEnvMat('sports_soccer', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getSoccerTexture(), roughness: 0.9 }), sportsSnowOpts)));
      pitch.position.y = (isYzjTrack || isJynTrack) ? 0.01 : 0;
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
          const backPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.35, 6), poleMat);
          backPost.position.set(px, 1.18, gz + side * 1.75);
          const topStrut = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.78), poleMat);
          topStrut.position.set(px, 2.36, gz + side * 0.88);
          pitchGroup.add(post, backPost, topStrut);
        }
        // 足球门白色半透明球网（后网 + 顶网 + 两侧网）
        const netBack = new THREE.Mesh(new THREE.PlaneGeometry(7.3, 2.35), goalNetMat);
        netBack.position.set(0, 1.18, gz + side * 1.75);
        const netTop = new THREE.Mesh(new THREE.PlaneGeometry(7.3, 1.75).rotateX(-Math.PI / 2), goalNetMat);
        netTop.position.set(0, 2.35, gz + side * 0.88);
        pitchGroup.add(netBack, netTop);
        for (const px of [-3.65, 3.65]) {
          const netSide = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 2.35), goalNetMat);
          netSide.rotation.y = Math.PI / 2;
          netSide.position.set(px, 1.18, gz + side * 0.88);
          pitchGroup.add(netSide);
        }
      }

      // 四隅 19.5m 高杆球场夜间照明灯塔（瘦西湖西区田径场实景开阔无高杆灯塔与看台）
      const floodLampMat = getSharedEnvMat('sports_flood_lamp', () => new THREE.MeshStandardMaterial({
        color: '#f5f8fc',
        emissive: '#fff1cc',
        emissiveIntensity: 0.14,
        roughness: 0.22,
      }));
      floodlightMats.push(floodLampMat);
      if (campusId !== 'shouxi' && campusId !== 'yangzijin' && campusId !== 'jiangyangnan') {
        const flOffX = obb.minorLen * 0.455;
        const flOffZ = obb.majorLen * 0.435;
        // 荷花池田径场实景仅东侧围网外设 2 座高杆灯塔（西侧由 018 体育馆看台占满，消除冲突）
        const localPlusX = Math.cos(obb.rotY);
        const sxList = campusId === 'hehuachi' ? [localPlusX >= 0 ? 1 : -1] : [-1, 1];
        for (const sx of sxList) {
          for (const sz of [-1, 1]) {
            const tower = new THREE.Group();
            tower.position.set(sx * flOffX, 0, sz * flOffZ);
            tower.rotation.y = Math.atan2(-sx * flOffX, -sz * flOffZ);
            const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.38, 19.5, 8), towerSteelMat);
            mast.position.y = 9.75;
            mast.castShadow = true;
            const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 1.2), standConcreteMat);
            base.position.y = 0.45;
            const headBack = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.65, 0.35), towerHeadMat);
            headBack.position.set(0, 19.6, 0.18);
            headBack.rotation.x = 0.38;
            const lampFace = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.32), floodLampMat);
            lampFace.position.set(0, 19.48, 0.42);
            lampFace.rotation.x = 0.38;
            tower.add(mast, base, headBack, lampFace);
            pitchGroup.add(tower);
          }
        }
      }
      // 荷花池田径场 2024 现况：鲜红外围四角缓冲坪（抬高+polygonOffset 消 z-fighting）+ 南端蓝色半圆区双对称绿色三角草岛
      if (campusId === 'hehuachi') {
        const redApronMat = getSharedEnvMat('hhc_track_red_apron', () => applyRoofSnow(new THREE.MeshStandardMaterial({
          color: '#b4483a', roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -2,
        }), sportsSnowOpts));
        const triGrassMat = getSharedEnvMat('hhc_track_tri_grass', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#4d8246', roughness: 0.90 }), sportsSnowOpts));
        const cornerA = new THREE.BoxGeometry(12.5, 0.03, 10.5);
        for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const ap = new THREE.Mesh(cornerA, redApronMat);
          ap.position.set(cx * (obb.minorLen * 0.41), 0.008, cz * (obb.majorLen * 0.42));
          ap.receiveShadow = true;
          pitchGroup.add(ap);
        }
        const triShape = new THREE.Shape();
        triShape.moveTo(0, 0); triShape.lineTo(10.5, 0); triShape.lineTo(0, 12.0); triShape.closePath();
        const triGeo = new THREE.ShapeGeometry(triShape);
        triGeo.rotateX(-Math.PI / 2);
        for (const sx of [-1, 1]) {
          const tri = new THREE.Mesh(triGeo, triGrassMat);
          tri.scale.set(sx, 1, 1);
          tri.position.set(sx * 2.5, 0.02, pitchMajor * 0.45 + 14.0);
          tri.receiveShadow = true;
          pitchGroup.add(tri);
        }
      }

      // 田径场阶梯看台与主席台挑棚（跳过已有 018体育馆大看台的荷花池与实景无看台的瘦西湖；精确局部 +X 轴校验净空）
      if (campusId !== 'hehuachi' && campusId !== 'shouxi' && campusId !== 'yangzijin' && campusId !== 'jiangyangnan') {
        const standLen = Math.min(68, obb.majorLen * 0.46);
        const standD = 9.2;
        const standOffset = obb.minorLen * 0.5 + standD * 0.5 + 2.4;
        const localPlusX = Math.cos(obb.rotY);
        const localPlusZ = -Math.sin(obb.rotY);
        // 扬子津东区田径场实景看台在西侧（localPlusX*side < 0），优先探测西侧再备选另一侧
        const sidesOrder = localPlusX >= 0 ? [-1, 1] : [1, -1];
        for (const side of sidesOrder) {
          const scx = obb.cx + localPlusX * (side * standOffset);
          const scz = obb.cz + localPlusZ * (side * standOffset);
          if (!isGrandstandFootprintClear(scx, scz, localPlusX, localPlusZ, obb.majorX, obb.majorZ, standD * 0.55, standLen * 0.52, item)) {
            continue;
          }
          const sGrp = new THREE.Group();
          sGrp.position.set(side * standOffset, 0, 0);
          // 旋转使看台正面 (+X) 始终朝向足球场中央（side=-1 时朝 +X，side=+1 时绕 Y 转 180°）
          if (side > 0) sGrp.rotation.y = Math.PI;

          // 7 级混凝土阶梯观众席
          const tiers = 7;
          for (let ti = 0; ti < tiers; ti += 1) {
            const th = 0.68 * (ti + 1);
            const tw = standD / tiers;
            const tx = standD * 0.5 - (ti + 0.5) * tw;
            const tier = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.08, th, standLen), ti % 2 === 0 ? standConcreteMat : standStepMat);
            tier.position.set(tx, th * 0.5, 0);
            tier.castShadow = true;
            tier.receiveShadow = true;
            sGrp.add(tier);
          }
          // 后挡墙 + 中央主席台 + 悬挑蓝色/深灰钢结构挑棚（扬子津东区田径场还原 2.5D 蓝顶看台！）
          const backW = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.8, standLen), standConcreteMat);
          backW.position.set(-standD * 0.5 + 0.3, 2.9, 0);
          backW.castShadow = true;
          const rostrum = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 11.5), standConcreteMat);
          rostrum.position.set(standD * 0.16, 2.9, 0);
          rostrum.castShadow = true;
          const canopy = new THREE.Mesh(new THREE.BoxGeometry(standD + 1.8, 0.38, standLen * 0.72), standCanopyMat);
          canopy.position.set(0.2, 7.6, 0);
          canopy.rotation.z = 0.08;
          canopy.castShadow = true;
          sGrp.add(backW, rostrum, canopy);
          for (let pi = 0; pi < 6; pi += 1) {
            const pz = (-0.5 + pi / 5) * (standLen * 0.66);
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.8, 8), poleMat);
            col.position.set(-standD * 0.42, 6.2, pz);
            sGrp.add(col);
          }
          pitchGroup.add(sGrp);
          // 行走碰撞：阶梯看台实体块（standD × standLen，估算矩形，防止穿入看台）
          addExtraRect(scx, scz, standD, standLen, obb.rotY);
          break;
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
      mesh = new THREE.Mesh(planeGeo, getSharedEnvMat('sports_soccer', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getSoccerTexture(), roughness: 0.9 }), sportsSnowOpts)));
      mesh.position.set(obb.cx, 0.16, obb.cz);
      mesh.rotation.y = obb.rotY;
    } else if (item.类型 === 'basketball') {
      const isShouxi = data.元信息?.校区id === 'shouxi';
      const isHehuachi = data.元信息?.校区id === 'hehuachi';
      const isWenhuilu = data.元信息?.校区id === 'wenhuilu';
      const isYangzijin = data.元信息?.校区id === 'yangzijin';
      const isJiangyangbei = data.元信息?.校区id === 'jiangyangbei';
      const isJiangyangnan = data.元信息?.校区id === 'jiangyangnan';
      mesh = new THREE.Mesh(geo, getSharedEnvMat(
        isShouxi ? 'sports_basketball_base_sx' : isHehuachi ? 'sports_basketball_base_hhc' : isWenhuilu ? 'sports_basketball_base_whl' : isYangzijin ? 'sports_basketball_base_yzj' : isJiangyangbei ? 'sports_basketball_base_jyb' : isJiangyangnan ? 'sports_basketball_base_jyn' : 'sports_basketball_base',
        () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: isShouxi ? '#a8554a' : isHehuachi ? '#a0a5a9' : isWenhuilu ? '#9e5858' : isYangzijin ? '#824b58' : isJiangyangbei ? '#9fa3a6' : isJiangyangnan ? '#4a7d68' : '#538260', roughness: 0.88 }), sportsSnowOpts)
      ));
      mesh.position.y = 0.12;
      const isShouxiL = isShouxi && item.轮廓.length === 6;
      if (isShouxiL) {
        // 瘦西湖实拍 L 形大球场：8 块青绿+珊瑚砖红全场（北 3×2 + 东南 2×1）+ 16 副球架 + 8 根 9.5m 细白照明灯柱
        const sxCourtMat = getSharedEnvMat('sports_basketball_single_shouxi', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getShouxiSingleBasketballTexture(), roughness: 0.85 }), sportsSnowOpts));
        const whiteLampPoleMat = getSharedEnvMat('sports_court_pole_white', () => new THREE.MeshStandardMaterial({ color: '#eceff2', roughness: 0.38, metalness: 0.42 }));
        const courtLampMat = getSharedEnvMat('sports_flood_lamp', () => new THREE.MeshStandardMaterial({
          color: '#f5f8fc', emissive: '#fff1cc', emissiveIntensity: 0.14, roughness: 0.22,
        }));
        if (!floodlightMats.includes(courtLampMat)) floodlightMats.push(courtLampMat);

        const addShouxiCourt = (parentGrp, cx, cz, cw, cd) => {
          const tile = new THREE.Mesh(new THREE.PlaneGeometry(cw, cd).rotateX(-Math.PI / 2), sxCourtMat);
          tile.position.set(cx, 0, cz);
          tile.receiveShadow = true;
          parentGrp.add(tile);
          for (const side of [-1, 1]) {
            const hz = cz + side * (cd * 0.455);
            const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 3.25, 6), poleMat);
            stand.position.set(cx, 1.625, hz);
            stand.castShadow = true;
            const board = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.05, 0.12), whiteLampPoleMat);
            board.position.set(cx, 3.10, hz - side * 0.52);
            parentGrp.add(stand, board);
          }
        };

        const northGrp = new THREE.Group();
        northGrp.position.set(-94, 0.16, 31);
        northGrp.rotation.y = 0.086;
        for (const cx of [-20.5, 0, 20.5]) {
          for (const cz of [-15.2, 15.2]) {
            addShouxiCourt(northGrp, cx, cz, 17.4, 27.6);
          }
        }
        // 6 根北区 9.5m 细白场边照明灯柱
        for (const [lx, lz] of [[-31.2, -26], [-31.2, 26], [31.2, -26], [31.2, 26], [0, -30.5], [0, 30.5]]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 9.5, 6), whiteLampPoleMat);
          p.position.set(lx, 4.75, lz);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.10, 0.28), whiteLampPoleMat);
          arm.position.set(lx, 9.55, lz);
          const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.36), courtLampMat);
          head.position.set(lx, 9.48, lz);
          northGrp.add(p, arm, head);
        }
        group.add(northGrp);

        const tailGrp = new THREE.Group();
        tailGrp.position.set(-73, 0.16, 81.2);
        tailGrp.rotation.y = 0.086;
        for (const cx of [-8.4, 8.4]) {
          addShouxiCourt(tailGrp, cx, 0, 15.0, 27.2);
        }
        for (const [lx, lz] of [[-17.2, 14.5], [17.2, 14.5]]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 9.5, 6), whiteLampPoleMat);
          p.position.set(lx, 4.75, lz);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.10, 0.28), whiteLampPoleMat);
          arm.position.set(lx, 9.55, lz);
          const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.36), courtLampMat);
          head.position.set(lx, 9.48, lz);
          tailGrp.add(p, arm, head);
        }
        group.add(tailGrp);
      } else if (isWenhuilu) {
        // 文汇路实拍 4×2 场地矩阵（对照 BV18_0106 & BV1e_0220）：东 2 列上下 4 片 + 西 2 列南排 2 片篮球（豆绿内场/砖红边/绿钢架球篮）+ 西北 2 片排球（砖红内场/豆绿边/蓝柱网）
        const whlBballMat = getSharedEnvMat('sports_bball_whl', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getWenhuiluBasketballTexture(), roughness: 0.86 }), sportsSnowOpts));
        const whlVballMat = getSharedEnvMat('sports_vball_whl', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getWenhuiluVolleyballTexture(), roughness: 0.86 }), sportsSnowOpts));
        const greenHoopMat = getSharedEnvMat('sports_hoop_green_whl', () => new THREE.MeshStandardMaterial({ color: '#2f7a4a', roughness: 0.44, metalness: 0.35 }));
        const bluePostMat = getSharedEnvMat('sports_vball_blue_whl', () => new THREE.MeshStandardMaterial({ color: '#2b6cb0', roughness: 0.42, metalness: 0.36 }));
        const whiteBoardMat = getSharedEnvMat('sports_board_whl', () => new THREE.MeshStandardMaterial({ color: '#f2f6f8', roughness: 0.24, metalness: 0.14 }));
        const netMatWhl = getSharedEnvMat('sports_vball_net_whl', () => new THREE.MeshStandardMaterial({ color: '#eef4f5', roughness: 0.8, transparent: true, opacity: 0.56, side: THREE.DoubleSide }));

        const whlGrp = new THREE.Group();
        whlGrp.position.set(-31.28, 0.16, 63.56);
        whlGrp.rotation.y = Math.atan2(-(21.9 - 25.84), 12.05 - (-78.12));
        const colXs = [-31.5, -10.5, 10.5, 31.5];
        const rowZs = [-18.0, 18.0];
        const greenPoleGeos = [];
        const boardGeos = [];
        const rimGeos = [];
        const bluePostGeos = [];
        const orangeRimMat = getSharedEnvMat('sports_rim_orange_whl', () => new THREE.MeshStandardMaterial({ color: '#e05a20', roughness: 0.45, metalness: 0.3 }));
        for (let ci = 0; ci < 4; ci += 1) {
          for (let ri = 0; ri < 2; ri += 1) {
            const cx = colXs[ci];
            const cz = rowZs[ri];
            const isVolley = ci < 2 && ri === 0;
            const tile = new THREE.Mesh(new THREE.PlaneGeometry(18.6, 32.0).rotateX(-Math.PI / 2), isVolley ? whlVballMat : whlBballMat);
            tile.position.set(cx, 0, cz);
            tile.receiveShadow = true;
            whlGrp.add(tile);
            if (isVolley) {
              for (const sx of [-6.4, 6.4]) {
                const p = new THREE.CylinderGeometry(0.13, 0.14, 2.55, 8);
                p.translate(cx + sx, 1.275, cz);
                bluePostGeos.push(p);
              }
              const net = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 0.95), netMatWhl);
              net.position.set(cx, 1.98, cz);
              whlGrp.add(net);
            } else {
              for (const side of [-1, 1]) {
                const hz = cz + side * 14.6;
                const st = new THREE.CylinderGeometry(0.14, 0.16, 3.35, 8);
                st.translate(cx, 1.675, hz);
                greenPoleGeos.push(st);
                const arm = new THREE.BoxGeometry(0.16, 0.16, 0.72);
                arm.translate(cx, 3.08, hz - side * 0.34);
                greenPoleGeos.push(arm);
                const bd = new THREE.BoxGeometry(1.75, 1.05, 0.12);
                bd.translate(cx, 3.08, hz - side * 0.68);
                boardGeos.push(bd);
                const rim = new THREE.TorusGeometry(0.26, 0.04, 6, 12);
                rim.rotateX(Math.PI * 0.5);
                rim.translate(cx, 2.86, hz - side * 0.96);
                rimGeos.push(rim);
              }
            }
          }
        }
        whlGrp.add(new THREE.Mesh(mergeSimpleGeometries(greenPoleGeos), greenHoopMat));
        whlGrp.add(new THREE.Mesh(mergeSimpleGeometries(boardGeos), whiteBoardMat));
        whlGrp.add(new THREE.Mesh(mergeSimpleGeometries(rimGeos), orangeRimMat));
        whlGrp.add(new THREE.Mesh(mergeSimpleGeometries(bluePostGeos), bluePostMat));
        group.add(whlGrp);
      } else {
        const isHehuachi = data.元信息?.校区id === 'hehuachi';
        const isYangzijin = data.元信息?.校区id === 'yangzijin';
        const isJiangyangbei = data.元信息?.校区id === 'jiangyangbei';
        const isJiangyangnan = data.元信息?.校区id === 'jiangyangnan';
        const courtMat = isShouxi
          ? getSharedEnvMat('sports_basketball_single_shouxi', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getShouxiSingleBasketballTexture(), roughness: 0.85 }), sportsSnowOpts))
          : isHehuachi
            ? getSharedEnvMat('sports_basketball_single_hhc', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getHehuachiBasketballTexture(), roughness: 0.88 }), sportsSnowOpts))
            : isYangzijin
              ? getSharedEnvMat('sports_basketball_single_yzj', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getYangzijinBasketballTexture(), roughness: 0.86 }), sportsSnowOpts))
              : isJiangyangbei
                ? getSharedEnvMat('sports_basketball_single_jyb', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getJiangyangbeiBasketballTexture(), roughness: 0.89 }), sportsSnowOpts))
                : isJiangyangnan
                  ? getSharedEnvMat('sports_basketball_single_jyn', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getJiangyangnanBasketballTexture(), roughness: 0.86 }), sportsSnowOpts))
                  : getSharedEnvMat('sports_basketball_single', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getSingleBasketballTexture(), roughness: 0.85 }), sportsSnowOpts));
        const hoopPoleMat = (isHehuachi || isJiangyangbei)
          ? getSharedEnvMat(isJiangyangbei ? 'sports_hoop_blue_jyb' : 'sports_hoop_blue_hhc', () => new THREE.MeshStandardMaterial({ color: isJiangyangbei ? '#286bc0' : '#2a6ec4', roughness: 0.42, metalness: 0.35 }))
          : isYangzijin
            ? getSharedEnvMat('sports_hoop_teal_yzj', () => new THREE.MeshStandardMaterial({ color: '#569ea8', roughness: 0.42, metalness: 0.36 }))
            : poleMat;
        const boardMat = (isHehuachi || isJiangyangbei)
          ? getSharedEnvMat('sports_board_hhc', () => new THREE.MeshStandardMaterial({ color: '#eef3f7', roughness: 0.25, metalness: 0.15 }))
          : isYangzijin
            ? getSharedEnvMat('sports_board_yzj', () => new THREE.MeshStandardMaterial({ color: '#eaf3f7', roughness: 0.24, metalness: 0.16 }))
            : poleMat;
        const yzjRimMat = isYangzijin
          ? getSharedEnvMat('sports_rim_orange_yzj', () => new THREE.MeshStandardMaterial({ color: '#e05a20', roughness: 0.44, metalness: 0.3 }))
          : null;
        if (isJiangyangbei) {
          // 专属 3 片东西并排南北向水泥全场（x∈[-9.0, 17.6]，预留东侧 x∈[18.4, 23.6] 停放 2 座白色移动箱房，彻底零压线）
          const jybCourtGrp = new THREE.Group();
          for (const cxW of [-4.4, 4.4, 13.2]) {
            const tile = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 27.6).rotateX(-Math.PI / 2), courtMat);
            tile.position.set(cxW, 0.16, 23.0);
            tile.receiveShadow = true;
            jybCourtGrp.add(tile);
            for (const side of [-1, 1]) {
              const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.2, 6), hoopPoleMat);
              stand.position.set(cxW, 1.76, 23.0 + side * 12.6);
              const board = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 0.12), boardMat);
              board.position.set(cxW, 3.21, 23.0 + side * 12.1);
              jybCourtGrp.add(stand, board);
            }
          }
          group.add(jybCourtGrp);
          const cabinMat = getSharedEnvMat('jyb_court_cabin', () => new THREE.MeshStandardMaterial({ color: '#eef0ec', roughness: 0.72 }));
          const cabinTrimMat = getSharedEnvMat('jyb_court_cabin_trim', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#566474', roughness: 0.62 }), { minUp: 0.45, maxUp: 0.85, strength: 0.92 }));
          const cBodyGeos = [];
          const cWinGeos = [];
          for (const czW of [18.4, 25.4]) {
            const cb = new THREE.BoxGeometry(3.0, 2.8, 6.0);
            cb.translate(21.2, 1.4, czW);
            cBodyGeos.push(cb);
            const roofTrim = new THREE.BoxGeometry(3.16, 0.18, 6.16);
            roofTrim.translate(21.2, 2.86, czW);
            cWinGeos.push(roofTrim);
            const cw = new THREE.BoxGeometry(0.08, 0.95, 1.35);
            cw.translate(19.68, 1.55, czW + 1.1);
            cWinGeos.push(cw);
            const cd = new THREE.BoxGeometry(0.08, 1.95, 0.92);
            cd.translate(19.68, 1.0, czW - 1.2);
            cWinGeos.push(cd);
          }
          const cabMesh = new THREE.Mesh(mergeSimpleGeometries(cBodyGeos), cabinMat);
          cabMesh.castShadow = true;
          cabMesh.receiveShadow = true;
          group.add(cabMesh, new THREE.Mesh(mergeSimpleGeometries(cWinGeos), cabinTrimMat));
        } else {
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
                const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.2, 6), hoopPoleMat);
                const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.05, 0.12), boardMat);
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
                if (yzjRimMat) {
                  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 6, 12), yzjRimMat);
                  rim.rotation.x = Math.PI * 0.5;
                  if (grid.rotQuarter) rim.position.set(cx + offset - side * 0.82, 2.86, cz);
                  else rim.position.set(cx, 2.86, cz + offset - side * 0.82);
                  courtGroup.add(rim);
                }
              }
            }
          }
          group.add(courtGroup);
        }
      }
      addCourtPerimeterFence(item.轮廓);
    } else {
      const isHehuachi = data.元信息?.校区id === 'hehuachi';
      const isYangzijin = data.元信息?.校区id === 'yangzijin';
      const isJiangyangnan = data.元信息?.校区id === 'jiangyangnan';
      mesh = new THREE.Mesh(geo, isHehuachi
        ? getSharedEnvMat('sports_tennis_base_hhc', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#a6aaae', roughness: 0.88 }), sportsSnowOpts))
        : isYangzijin
          ? getSharedEnvMat('sports_tennis_base_yzj', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#588a72', roughness: 0.88 }), sportsSnowOpts))
          : isJiangyangnan
            ? getSharedEnvMat('sports_tennis_base_jyn', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#8f484a', roughness: 0.88 }), sportsSnowOpts))
            : tennisBaseMat);
      mesh.position.y = 0.13;
      const courtMat = isHehuachi
        ? getSharedEnvMat('sports_tennis_court_hhc', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getHehuachiTennisTexture(), roughness: 0.88 }), sportsSnowOpts))
        : isYangzijin
          ? getSharedEnvMat('sports_tennis_court_yzj', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getYangzijinTennisTexture(), roughness: 0.86 }), sportsSnowOpts))
          : isJiangyangnan
            ? getSharedEnvMat('sports_tennis_court_jyn', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getJiangyangnanTennisTexture(), roughness: 0.86 }), sportsSnowOpts))
            : getSharedEnvMat('sports_tennis_court', () => applyRoofSnow(new THREE.MeshStandardMaterial({ map: getTennisTexture(), roughness: 0.85 }), sportsSnowOpts));
      const netMat = isHehuachi
        ? getSharedEnvMat('sports_net_dark_hhc', () => new THREE.MeshStandardMaterial({ color: '#262d32', roughness: 0.85 }))
        : isYangzijin
          ? getSharedEnvMat('sports_net_dark_yzj', () => new THREE.MeshStandardMaterial({ color: '#22282a', roughness: 0.85 }))
          : getSharedEnvMat('sports_net_tape', () => new THREE.MeshStandardMaterial({ color: '#eef4f5', roughness: 0.8 }));
      const postMatHhc = isYangzijin
        ? getSharedEnvMat('sports_tennis_post_yzj', () => new THREE.MeshStandardMaterial({ color: '#1e2324', roughness: 0.45 }))
        : getSharedEnvMat('sports_tennis_post_hhc', () => new THREE.MeshStandardMaterial({ color: '#2d6e4e', roughness: 0.45 }));
      const minorSpan = obb.minorLen * 0.90;
      const majorSpan = obb.majorLen * 0.90;
      const grid = solveCourtGrid(minorSpan, majorSpan, 2.05);
      const tennisGroup = new THREE.Group();
      tennisGroup.position.set(obb.cx, 0.16, obb.cz);
      tennisGroup.rotation.y = obb.rotY;

      const cosR = Math.cos(obb.rotY);
      const sinR = Math.sin(obb.rotY);
      const isConcaveTennis = item.轮廓 && item.轮廓.length > 4;
      const isTileInside = (cx, cz, hw, hd) => {
        if (!isConcaveTennis) return true;
        const pts = [
          [cx, cz],
          [cx - hw, cz - hd],
          [cx + hw, cz - hd],
          [cx - hw, cz + hd],
          [cx + hw, cz + hd],
        ];
        for (const [lx, lz] of pts) {
          const wx = obb.cx + lx * cosR + lz * sinR;
          const wz = obb.cz - lx * sinR + lz * cosR;
          if (!pointInPoly(wx, wz, item.轮廓)) return false;
        }
        return true;
      };

      for (let ix = 0; ix < grid.nx; ix += 1) {
        for (let iz = 0; iz < grid.nz; iz += 1) {
          const cx = -minorSpan * 0.5 + (ix + 0.5) * grid.cellW;
          const cz = -majorSpan * 0.5 + (iz + 0.5) * grid.cellD;
          const pW = grid.rotQuarter ? grid.cellD * 0.94 : grid.cellW * 0.94;
          const pD = grid.rotQuarter ? grid.cellW * 0.94 : grid.cellD * 0.94;
          const hw = grid.rotQuarter ? pD * 0.44 : pW * 0.44;
          const hd = grid.rotQuarter ? pW * 0.44 : pD * 0.44;
          if (!isTileInside(cx, cz, hw, hd)) continue;
          const tile = new THREE.Mesh(new THREE.PlaneGeometry(pW, pD).rotateX(-Math.PI / 2), courtMat);
          tile.position.set(cx, 0, cz);
          if (grid.rotQuarter) tile.rotation.y = Math.PI / 2;
          tile.receiveShadow = true;
          tennisGroup.add(tile);

          const net = new THREE.Mesh(new THREE.BoxGeometry(pW * 0.78, 1.0, 0.14), netMat);
          net.position.set(cx, 0.55, cz);
          if (grid.rotQuarter) net.rotation.y = Math.PI / 2;
          tennisGroup.add(net);
          if (isHehuachi || isYangzijin) {
            for (const ps of [-1, 1]) {
              const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.14), postMatHhc);
              const off = ps * pW * 0.41;
              if (grid.rotQuarter) post.position.set(cx, 0.58, cz + off);
              else post.position.set(cx + off, 0.58, cz);
              tennisGroup.add(post);
            }
          }
        }
      }
      group.add(tennisGroup);
      addCourtPerimeterFence(item.轮廓);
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
        description: `${item.名称}，师生日常锻炼与赛事场地。`,
        center: { x: b.cx, y: 1, z: b.cz },
        topY: 4,
        span: Math.max(b.width, b.depth),
      };
      pickables.push(mesh);
    }
    group.add(mesh);
  }
  return { floodlightMats };
}

// 6. 四座校门：按实景照片分别精细建造南门（花岗岩微弧门楼）、东门（白墙黛瓦漏窗古门）与西门/西二门（绝无车辆）
// Batch 5/6 精修校门映射：下列 15 个 key 覆盖 17 座特定校区校门启用 GLB 主体（其余校门仍走原程序化分支）
const BATCH5_GATE_MODELS = {
  'wenhuilu|南门': 'wenhuilu_south_gate',
  'hehuachi|东门': 'hehuachi_east_gate',
  'hehuachi|南门': 'hehuachi_south_gate',
  'yangzijin|东南大门': 'yangzijin_se_gate',
  'yangzijin|西南大门': 'yangzijin_sw_gate',
  'jiangyangbei|南门': 'jyb_south_gate',
  'jiangyangnan|北门': 'jyn_north_gate',
  'shouxi|西一门': 'shouxi_west1_gate',
  'shouxi|西二门': 'shouxi_west2_gate',
  'shouxi|念泗公寓东大门': 'shouxi_niansi_gate',
  'yangzijin|东门': 'yangzijin_east_gate',
  'yangzijin|西门': 'yangzijin_west_gate',
  'jiangyangbei|北门': 'jyb_north_gate',
  'wenhuilu|东门': 'wenhuilu_side_gate',
  'wenhuilu|文昌北门': 'wenhuilu_side_gate',
};

function addGates(group, data, pickables, envUniforms = null) {
  const gateCamphorInsts = [];
  const stoneBump = getStoneBumpMap();
  const roofPbr = getRoofPBRMaps();
  const graniteMat = getSharedEnvMat('gate_granite', () => new THREE.MeshStandardMaterial({ map: getStoneTexture('#d5d6d2'), bumpMap: getStoneBumpMap(), bumpScale: 0.055, roughness: 0.78 }));
  const graniteTrimMat = getSharedEnvMat('gate_granite_trim', () => new THREE.MeshStandardMaterial({ color: '#adb1b0', roughness: 0.76 }));
  const darkGlassMat = getSharedEnvMat('gate_dark_glass', () => new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#4c6e82'), color: '#cfe0eb', roughness: 0.16, metalness: 0.28, emissive: '#182834', emissiveIntensity: 0.14,
  }));
  const whiteWallMat = getSharedEnvMat('gate_white_wall', () => new THREE.MeshStandardMaterial({ color: '#f2f0ea', roughness: 0.82 }));
  const blackTileMat = getSharedEnvMat('gate_black_tile', () => applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getRoofTexture('#2c333a'),
    bumpMap: getRoofPBRMaps().bumpMap,
    bumpScale: 0.08,
    roughnessMap: getRoofPBRMaps().roughnessMap,
    roughness: 0.82,
  }), { minUp: 0.40, maxUp: 0.78, strength: 0.92 }));
  const darkWoodMat = getSharedEnvMat('gate_dark_wood', () => new THREE.MeshStandardMaterial({ color: '#3b2b25', roughness: 0.75 }));

  for (const gate of data.校门 || []) {
    const [gx, gz] = gate.位置;
    const gGroup = new THREE.Group();
    gGroup.position.set(gx, 0, gz);
    gGroup.rotation.y = (-(gate.朝向度 || 0) * Math.PI) / 180;

    let pickMesh = null;
    const h = gate.高度米 || 7.5;
    const w = gate.宽度米 || 18;
    const blGateKey = BATCH5_GATE_MODELS[`${data.元信息?.校区id || ''}|${gate.名称}`] || '';
    const blGate = blGateKey ? getCachedBlenderModelSync('gates', blGateKey) : null;

    if (gate.类型 === 'main_gate') {
      // === 实景南门（严格对照 南大门.png、01_南门_正立面全景.jpg 与 001南大门传达室.jpg） ===
      const isShouxi = data.元信息?.校区id === 'shouxi';
      const span = 18.0;
      const pierW = 4.3;
      const pierD = 5.4;
      const pierH = 9.7;
      const beamStoneMat = isShouxi
        ? getSharedEnvMat('sx_gate_beam_stone', () => new THREE.MeshStandardMaterial({
          map: getSmoothPanelTexture('#d9d2c3', '#b8b0a0', { cols: 4, rows: 3 }), roughness: 0.78,
        }))
        : getSharedEnvMat('gate_beam_stone_v2', () => new THREE.MeshStandardMaterial({
          map: getSmoothPanelTexture('#d4d7da', '#b0b5bc', { cols: 4, rows: 3 }), roughness: 0.78,
        }));
      const beamGrooveMat = isShouxi
        ? getSharedEnvMat('sx_gate_beam_groove', () => new THREE.MeshStandardMaterial({ color: '#c4bcac', roughness: 0.82 }))
        : getSharedEnvMat('gate_beam_groove', () => new THREE.MeshStandardMaterial({ color: '#b8bcc0', roughness: 0.82 }));
      const pierStoneMat = isShouxi
        ? getSharedEnvMat('sx_gate_pier_stone', () => new THREE.MeshStandardMaterial({
          map: getSmoothPanelTexture('#9fa29e', '#767a76', { cols: 4, rows: 4 }), roughness: 0.78,
        }))
        : getSharedEnvMat('gate_pier_stone_v5', () => new THREE.MeshStandardMaterial({
          map: getSmoothPanelTexture('#b4b8bd', '#7c8187', { cols: 4, rows: 4 }), roughness: 0.78,
        }));
      const darkFlatDeckMat = getSharedEnvMat('sx_gate_flat_deck', () => new THREE.MeshStandardMaterial({ color: '#424548', roughness: 0.90 }));
      const sleekBoothRoofMat = getSharedEnvMat('sx_gate_booth_roof', () => new THREE.MeshStandardMaterial({ color: '#34383d', roughness: 0.72, metalness: 0.22 }));
      const forecourtWarmMat = getSharedEnvMat('sx_gate_forecourt', () => new THREE.MeshStandardMaterial({ color: '#dfd7c8', roughness: 0.86 }));
      const turnstileBlueMat = getSharedEnvMat('sx_gate_turnstile', () => new THREE.MeshStandardMaterial({ color: '#1b5da8', roughness: 0.42, metalness: 0.35 }));
      const pierPlinthMat = getSharedEnvMat('gate_pier_plinth', () => new THREE.MeshStandardMaterial({ color: '#46484a', roughness: 0.36, metalness: 0.08 }));
      const pierJointMat = getSharedEnvMat('gate_pier_joint', () => new THREE.MeshStandardMaterial({ color: '#787d82', roughness: 0.84 }));
      const terracottaTileMat = getSharedEnvMat('gate_terracotta_tile_v5', () => applyRoofSnow(new THREE.MeshStandardMaterial({
        map: getCrispTileRoofTexture('#9c4d42', { repeatX: 2, repeatY: 1 }), bumpMap: roofPbr.bumpMap, bumpScale: 0.08, roughnessMap: roofPbr.roughnessMap, roughness: 0.74,
      }), { minUp: 0.40, maxUp: 0.80, strength: 0.94 }));
      const kioskRedRoofMat = getSharedEnvMat('gate_kiosk_red_roof_v3', () => applyRoofSnow(new THREE.MeshStandardMaterial({
        map: getCrispTileRoofTexture('#a63a33'), bumpMap: roofPbr.bumpMap, bumpScale: 0.07, roughnessMap: roofPbr.roughnessMap, roughness: 0.72,
      }), { minUp: 0.40, maxUp: 0.80, strength: 0.94 }));
      const oliveGlassMat = getSharedEnvMat('gate_olive_glass_v4', () => new THREE.MeshStandardMaterial({
        map: getReflectiveWindowTexture('#90a668'), color: '#e2eec6', emissive: '#425228', emissiveIntensity: 0.36, roughness: 0.14, metalness: 0.30, envMapIntensity: 1.9,
      }));
      const nicheGlassMat = getSharedEnvMat('gate_niche_glass_v5', () => new THREE.MeshStandardMaterial({
        map: getReflectiveWindowTexture('#7699b0'), color: '#d4e8f2', emissive: '#38464c', emissiveIntensity: 0.22, roughness: 0.12, metalness: 0.36, envMapIntensity: 1.9,
      }));
      const ironMat = getSharedEnvMat('gate_iron', () => new THREE.MeshStandardMaterial({ color: '#2b3238', roughness: 0.45, metalness: 0.65 }));
      const bronzeFrameMat = getSharedEnvMat('gate_bronze_frame_v2', () => new THREE.MeshStandardMaterial({ color: '#6b7075', roughness: 0.44, metalness: 0.32 }));
      const whiteRailMat = getSharedEnvMat('gate_white_rail', () => new THREE.MeshStandardMaterial({ color: '#eaecef', roughness: 0.50, metalness: 0.12 }));
      const cofferBackMat = getSharedEnvMat('gate_coffer_back_v2', () => new THREE.MeshStandardMaterial({ color: '#d8dce0', emissive: '#586068', emissiveIntensity: 0.16, roughness: 0.84 }));
      const downlightMat = getSharedEnvMat('gate_downlight', () => new THREE.MeshStandardMaterial({
        color: '#fff4d6', emissive: '#ffdf9e', emissiveIntensity: 0.42, roughness: 0.25,
      }));
      const redBoardMat = getSharedEnvMat('gate_red_board', () => new THREE.MeshStandardMaterial({ color: '#c4322b', roughness: 0.64 }));
      const yellowWarnMat = getSharedEnvMat('gate_yellow_warn', () => new THREE.MeshStandardMaterial({ color: '#e6b822', roughness: 0.62 }));
      const blueSignMat = getSharedEnvMat('gate_blue_sign', () => new THREE.MeshStandardMaterial({ color: '#174c96', roughness: 0.42 }));
      const barrierWhiteMat = getSharedEnvMat('gate_barrier_white', () => new THREE.MeshStandardMaterial({ color: '#f2f2ef', roughness: 0.42 }));

      const pushGatePart = (list, geo, x, y, z, rx = 0, ry = 0, rz = 0) => {
        if (rx) geo.rotateX(rx);
        if (ry) geo.rotateY(ry);
        if (rz) geo.rotateZ(rz);
        geo.translate(x, y, z);
        list.push(geo);
      };

      const beamTrimGeos = [];
      const pierSolidGeos = [];
      const pierPlinthGeos = [];
      const pierJointGeos = [];
      const redEaveGeos = [];
      const kioskRoofGeos = [];
      const frameGeos = [];
      const glassGeos = [];
      const nicheGlassGeos = [];
      const ironGeos = [];
      const yellowGeos = [];
      const railGeos = [];

      const blMainCore = isShouxi ? getCachedBlenderModelSync('gates', 'shouxi_south_gate_core') : null;
      if (blMainCore) {
        blMainCore.group.userData.noMerge = true;
        gGroup.add(blMainCore.group);
        pickMesh = new THREE.Mesh(new THREE.BoxGeometry(18.8, 4.8, 5.0), new THREE.MeshBasicMaterial({ visible: false }));
        pickMesh.position.set(0, 8.0, 0);
        gGroup.add(pickMesh);
      }

      for (const side of [-1, 1]) {
        const px = side * (span / 2 + pierW / 2);
        if (!blMainCore) {
        const pierMesh = new THREE.Mesh(new THREE.BoxGeometry(pierW, pierH, pierD), pierStoneMat);
        pierMesh.position.set(px, pierH * 0.5, 0);
        pierMesh.castShadow = true;
        pierMesh.receiveShadow = true;
        gGroup.add(pierMesh);

        pushGatePart(pierPlinthGeos, new THREE.BoxGeometry(pierW + 0.10, 0.28, pierD + 0.10), px, 0.14, 0);
        for (let jy = 0.95; jy <= 9.25; jy += 0.75) {
          pushGatePart(pierJointGeos, new THREE.BoxGeometry(pierW + 0.08, 0.032, pierD + 0.08), px, jy, 0);
        }
        // 规则横竖网格石材拼缝（前后及外侧面）
        for (let vx = -1.5; vx <= 1.5; vx += 0.75) {
          pushGatePart(pierJointGeos, new THREE.BoxGeometry(0.032, pierH - 0.3, pierD + 0.08), px + vx, pierH * 0.5 + 0.15, 0);
        }
        for (let vz = -2.25; vz <= 2.25; vz += 0.75) {
          pushGatePart(pierJointGeos, new THREE.BoxGeometry(pierW + 0.08, pierH - 0.3, 0.032), px, pierH * 0.5 + 0.15, vz);
        }
        // 四角独立方形耳壁柱（高出横梁至 12.1m）+ 四向顶横梁圈连（形成真正四面通透立体框架冠顶！）
        for (const cxOff of [-(pierW * 0.5 - 0.30), pierW * 0.5 - 0.30]) {
          for (const czOff of [-(pierD * 0.5 - 0.28), pierD * 0.5 - 0.28]) {
            pushGatePart(pierSolidGeos, new THREE.BoxGeometry(0.68, 12.10, 0.78), px + cxOff, 6.05, czOff);
          }
        }
        for (const fz of [-1, 1]) {
          pushGatePart(pierSolidGeos, new THREE.BoxGeometry(pierW + 0.25, 0.46, 0.56), px, 11.45, fz * (pierD * 0.5 - 0.10));
        }
        for (const fx of [-1, 1]) {
          pushGatePart(pierSolidGeos, new THREE.BoxGeometry(0.56, 0.46, pierD + 0.25), px + fx * (pierW * 0.5 - 0.10), 11.45, 0);
        }
        pushGatePart(beamTrimGeos, new THREE.BoxGeometry(pierW + 0.28, 0.20, pierD + 0.28), px, pierH - 0.08, 0);

        for (const fz of [-1, 1]) {
          const zFace = fz * (pierD * 0.5);
          // 夹于两竖向壁柱之间的陡坡暗砖陶红筒瓦披檐
          const eaveZ = zFace + fz * 0.20;
          pushGatePart(redEaveGeos, new THREE.BoxGeometry(pierW - 1.18, 1.12, 0.34), px, 9.02, eaveZ, fz * 0.44, 0, 0);
          for (let ti = -5; ti <= 5; ti += 1) {
            pushGatePart(redEaveGeos, new THREE.BoxGeometry(0.06, 1.14, 0.42), px + ti * 0.28, 9.02, eaveZ, fz * 0.44, 0, 0);
          }

          // 中上部小巧橄榄绿方窗（南北保留）
          pushGatePart(frameGeos, new THREE.BoxGeometry(1.48, 1.62, 0.14), px, 7.45, zFace + fz * 0.05);
          pushGatePart(glassGeos, new THREE.BoxGeometry(1.30, 1.44, 0.08), px, 7.45, zFace + fz * 0.09);
          pushGatePart(frameGeos, new THREE.BoxGeometry(1.34, 0.07, 0.12), px, 7.55, zFace + fz * 0.12);

          if (fz === 1) {
            // 南正立面：深色反光玻璃竖龛 + 4 块拉丝黄铜铭牌
            pushGatePart(frameGeos, new THREE.BoxGeometry(1.78, 3.38, 0.14), px, 3.475, zFace + 0.04);
            pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(1.58, 3.18, 0.08), px, 3.475, zFace + 0.08);
            for (const ty of [4.22, 3.48, 2.74]) {
              pushGatePart(frameGeos, new THREE.BoxGeometry(1.62, 0.05, 0.11), px, ty, zFace + 0.11);
            }
          } else {
            // 北校内背面（对照 15_广场_360 第 3 屏）：无假铭牌玻璃龛！仅 1F 实用传达室窗与小型服务门
            pushGatePart(frameGeos, new THREE.BoxGeometry(1.75, 1.35, 0.14), px - side * 0.55, 1.85, zFace - 0.05);
            pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(1.56, 1.18, 0.08), px - side * 0.55, 1.85, zFace - 0.09);
            pushGatePart(frameGeos, new THREE.BoxGeometry(0.07, 1.20, 0.12), px - side * 0.55, 1.85, zFace - 0.12);
            pushGatePart(frameGeos, new THREE.BoxGeometry(0.95, 2.15, 0.14), px + side * 0.95, 1.15, zFace - 0.05);
            pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(0.76, 1.20, 0.08), px + side * 0.95, 1.55, zFace - 0.09);
          }
        }
        }

        // 南正立面 4 块拉丝黄铜铭牌（GLB 与程序化门墩均保留）
        [4.58, 3.84, 3.10, 2.36].forEach((by, bi) => {
          const pMat = new THREE.MeshStandardMaterial({
            map: getGoldBrassPlaqueTexture(bi), roughness: 0.32, metalness: 0.48, emissive: '#382708', emissiveIntensity: 0.03,
          });
          const pMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.52), pMat);
          pMesh.position.set(px, by, pierD * 0.5 + 0.15);
          gGroup.add(pMesh);
        });

        // 右门墩南正立面左下角壁柱“四望亭路 180”蓝色门牌
        if (side === 1) {
          const plateTex = getSignTexture('四望亭路|180', 'street_plate_blue');
          const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.36, metalness: 0.12 });
          const plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.36), plateMat);
          plateMesh.position.set(px - (pierW * 0.5 - 0.34), 2.52, pierD * 0.5 + 0.13);
          gGroup.add(plateMesh);
        }

        if (!blMainCore) {
        // 门墩内侧面（面向车道）：南角门卫出入玻璃/木框门 + 中部值班窗 + 北角内凹门洞 + 降低监控支架
        const innerX = px - side * (pierW * 0.5);
        pushGatePart(frameGeos, new THREE.BoxGeometry(0.14, 2.25, 1.0), innerX - side * 0.05, 1.15, 1.4);
        pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(0.08, 1.25, 0.78), innerX - side * 0.08, 1.55, 1.4);
        pushGatePart(frameGeos, new THREE.BoxGeometry(0.14, 1.45, 2.1), innerX - side * 0.05, 1.92, -0.35);
        pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(0.08, 1.26, 1.90), innerX - side * 0.08, 1.92, -0.35);
        pushGatePart(frameGeos, new THREE.BoxGeometry(0.14, 2.25, 1.0), innerX - side * 0.05, 1.15, -2.0);
        pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(0.08, 1.25, 0.78), innerX - side * 0.08, 1.55, -2.0);
        pushGatePart(ironGeos, new THREE.CylinderGeometry(0.05, 0.05, 0.38, 6), innerX - side * 0.22, 2.75, 1.75, 0, 0, Math.PI * 0.5);
        }
      }

      // === 非对称实景传达室（对照 001南大门传达室.jpg & 15_广场_360 第 3 屏，全向无空白背面） ===
      // 东侧传达室（瘦西湖分高低两段：西低内凹 ICBC ATM 间 3.0m + 东高主楼 4.3m + 深炭灰内凹平顶，去假红瓦附房）
      if (isShouxi) {
        const atmBay = new THREE.Mesh(new THREE.BoxGeometry(5.1, 3.0, 4.6), pierStoneMat);
        atmBay.position.set(15.85, 1.5, -0.2); atmBay.castShadow = true; atmBay.receiveShadow = true;
        const atmDeck = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.14, 4.2), darkFlatDeckMat);
        atmDeck.position.set(15.85, 3.22, -0.2);
        const eastMain = new THREE.Mesh(new THREE.BoxGeometry(5.4, 4.3, 5.0), pierStoneMat);
        eastMain.position.set(21.1, 2.15, -0.2); eastMain.castShadow = true; eastMain.receiveShadow = true;
        const eastMainDeck = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.14, 4.6), darkFlatDeckMat);
        eastMainDeck.position.set(21.1, 4.59, -0.2);
        gGroup.add(atmBay, atmDeck, eastMain, eastMainDeck);
        pushGatePart(pierPlinthGeos, new THREE.BoxGeometry(5.26, 0.34, 4.76), 15.85, 0.17, -0.2);
        pushGatePart(beamTrimGeos, new THREE.BoxGeometry(5.3, 0.24, 4.9), 15.85, 3.08, -0.2);
        pushGatePart(pierPlinthGeos, new THREE.BoxGeometry(5.56, 0.36, 5.16), 21.1, 0.18, -0.2);
        pushGatePart(beamTrimGeos, new THREE.BoxGeometry(5.7, 0.30, 5.3), 21.1, 4.42, -0.2);
        const atmSignMat = new THREE.MeshStandardMaterial({ map: getSignTexture('中国工商银行', 'gate_icbc_atm'), roughness: 0.36 });
        const atmSignMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 0.64), atmSignMat);
        atmSignMesh.position.set(15.85, 2.55, 2.16);
        gGroup.add(atmSignMesh);
        pushGatePart(railGeos, new THREE.BoxGeometry(2.8, 2.15, 0.16), 15.85, 1.25, 2.12);
        pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(2.5, 1.9, 0.10), 15.85, 1.22, 2.16);
        pushGatePart(beamTrimGeos, new THREE.BoxGeometry(3.4, 1.85, 0.22), 21.1, 2.15, 2.32);
        pushGatePart(frameGeos, new THREE.BoxGeometry(3.1, 1.60, 0.16), 21.1, 2.15, 2.38);
        pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(2.85, 1.38, 0.10), 21.1, 2.15, 2.42);
        for (const nx of [15.85, 20.0, 22.2]) {
          pushGatePart(frameGeos, new THREE.BoxGeometry(1.72, 1.32, 0.14), nx, 1.85, -2.62);
          pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(1.52, 1.12, 0.08), nx, 1.85, -2.66);
        }
        // 左右门墩冠框顶嵌深炭灰防水平屋顶板（显式抬高至 9.92m，完全高出 pierH 与 beamTrimGeos）
        if (!blMainCore) {
          for (const side of [-1, 1]) {
            const px = side * (span / 2 + pierW / 2);
            const pDeck = new THREE.Mesh(new THREE.BoxGeometry(pierW - 0.36, 0.18, pierD - 0.36), darkFlatDeckMat);
            pDeck.position.set(px, pierH + 0.22, 0);
            gGroup.add(pDeck);
          }
        }
        // 西侧去独立门卫亭：改简洁低矮铁艺围栏 + 绿茵前庭 + 4 株常绿香樟（避开南门正立面视廊）
        const westFenceBase = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.72, 0.48), pierPlinthMat);
        westFenceBase.position.set(-20.0, 0.36, -0.4);
        gGroup.add(westFenceBase);
        pushGatePart(ironGeos, new THREE.BoxGeometry(13.2, 0.09, 0.09), -20.0, 1.98, -0.4);
        for (let b = -6.4; b <= 6.4; b += 0.64) pushGatePart(ironGeos, new THREE.BoxGeometry(0.06, 1.26, 0.06), -20.0 + b, 1.35, -0.4);
        const wLawn = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.10, 5.8), getSharedEnvMat('sx_gate_wlawn', () => {
          const m = new THREE.MeshStandardMaterial({ color: '#4c7e3e', roughness: 0.94 });
          applyRoofSnow(m, 0.86);
          return m;
        }));
        wLawn.position.set(-20.2, 0.05, 1.6); wLawn.receiveShadow = true; gGroup.add(wLawn);
        const cBlTrunkGeo = getBlenderTreeFullTrunkSync('tree_broadleaf_b');
        const cBlCrownGeo = getBlenderTreePartsSync('tree_broadleaf_b')?.crownGeo;
        const useBlCam = Boolean(cBlTrunkGeo && cBlCrownGeo);
        const cTrkMat = getBarkMaterial('platanus', envUniforms, useBlCam ? { vertexColors: true } : undefined);
        const cLeafMat = envUniforms
          ? createRealisticFoliageMaterial(envUniforms, { species: 'broadleaf', windAmp: 0.14, windMinY: 2.0, alphaTest: 0.42, roughness: 0.74, deciduous: false })
          : getSharedEnvMat('sx_gate_camphor', () => new THREE.MeshStandardMaterial({ color: '#4c6d3e', roughness: 0.86 }));
        const cTrkGeo = useBlCam ? cBlTrunkGeo : buildBranchTrunkGeometry({ trunkH: 3.1, trunkR: 0.22, baseY: 0.0, branches: 5, branchStartY: 2.3, branchLen: 1.4, seed: 544 });
        const cCrnGeo = useBlCam ? cBlCrownGeo : buildBroadleafCanopyCardsGeo(545);
        const camList = [[-25.2, 0.4, 0.86], [-21.4, 2.2, 0.78], [-17.8, -1.6, 0.84], [-14.8, 2.4, 0.72]];
        const cTrkInst = new THREE.InstancedMesh(cTrkGeo, cTrkMat, camList.length);
        const cCrnInst = new THREE.InstancedMesh(cCrnGeo, cLeafMat, camList.length);
        const cDummy = new THREE.Object3D();
        const cCol = new THREE.Color();
        const cPal = ['#527440', '#5f8248', '#486a3a', '#688a4f'];
        camList.forEach(([tx, tz, sc], ci) => {
          cDummy.position.set(tx, 0, tz);
          cDummy.rotation.set(0, ci * 1.45, 0);
          cDummy.scale.set(sc, sc, sc);
          cDummy.updateMatrix();
          cTrkInst.setMatrixAt(ci, cDummy.matrix);
          cCrnInst.setMatrixAt(ci, cDummy.matrix);
          cCrnInst.setColorAt(ci, cCol.set(cPal[ci % cPal.length]));
        });
        cTrkInst.instanceMatrix.needsUpdate = true;
        cCrnInst.instanceMatrix.needsUpdate = true;
        cCrnInst.instanceColor.needsUpdate = true;
        cTrkInst.castShadow = true;
        cCrnInst.castShadow = true;
        cCrnInst.receiveShadow = true;
        gGroup.add(cTrkInst, cCrnInst);
        gateCamphorInsts.push({ inst: cCrnInst, count: camList.length });
        // 南门外侧暖米灰梯形外扩前广场（法线朝 +Y 上方避免背面剔除）+ 车道白色箭头 + 4 座最东缘蓝白人行闸机 + 西侧 6 个黑白警示锥桶
        const plazaShape = new THREE.Shape();
        plazaShape.moveTo(-11.0, -2.4); plazaShape.lineTo(11.0, -2.4); plazaShape.lineTo(19.0, -17.5); plazaShape.lineTo(-18.0, -17.5); plazaShape.closePath();
        const fpGeo = new THREE.ShapeGeometry(plazaShape); fpGeo.rotateX(-Math.PI / 2);
        const fpMesh = new THREE.Mesh(fpGeo, forecourtWarmMat); fpMesh.position.y = 0.08; fpMesh.receiveShadow = true; gGroup.add(fpMesh);
        for (const ax of [-4.6, 4.4]) {
          pushGatePart(railGeos, new THREE.BoxGeometry(0.42, 0.04, 3.0), ax, 0.17, 6.2);
          const tri = new THREE.ConeGeometry(0.85, 1.35, 3); tri.rotateX(-Math.PI / 2); tri.scale(1, 0.06, 1); tri.translate(ax, 0.17, 4.45); railGeos.push(tri);
        }
        // 4 座蓝白人行闸机（x=+6.95..+8.60，完全避开 world x=87 即 local x=+4.5 车道中心！）
        for (const tx of [6.95, 7.50, 8.05, 8.60]) {
          const pod = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.95, 1.35), barrierWhiteMat);
          pod.position.set(tx, 0.475, -0.8);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 1.38), turnstileBlueMat);
          cap.position.set(tx, 0.98, -0.8);
          gGroup.add(pod, cap);
        }
        // 西侧 6 个黑白警示锥桶 + 东侧带落地支腿的白色移动护栏
        for (let ci = 0; ci < 6; ci += 1) {
          const cx = -9.6 + ci * 0.65; const cz = 5.4 + ci * 0.85;
          const cone = new THREE.ConeGeometry(0.18, 0.56, 8); cone.translate(cx, 0.36, cz); ironGeos.push(cone);
          const band = new THREE.CylinderGeometry(0.08, 0.12, 0.14, 8); band.translate(cx, 0.40, cz); railGeos.push(band);
        }
        const barGrp = new THREE.Group();
        barGrp.position.set(11.4, 0.08, 6.2);
        barGrp.rotation.y = -0.45;
        const barTop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.10, 0.10), barrierWhiteMat); barTop.position.y = 0.88;
        const barMid = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.10, 0.10), barrierWhiteMat); barMid.position.y = 0.46;
        barGrp.add(barTop, barMid);
        for (const lx of [-1.55, 1.55]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), barrierWhiteMat); leg.position.set(lx, 0.46, 0);
          const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.56), barrierWhiteMat); foot.position.set(lx, 0.03, 0);
          barGrp.add(leg, foot);
        }
        gGroup.add(barGrp);
      } else {
      // 东侧 001南大门传达室 + 工行 ATM 自助亭 (x = +13.3..+23.5, 高 4.3m, 深 5.0m) + 二级红瓦附房 (x = +23.5..+26.5)
      const eastGuard = new THREE.Mesh(new THREE.BoxGeometry(10.2, 4.3, 5.0), pierStoneMat);
      eastGuard.position.set(18.4, 2.15, -0.2);
      eastGuard.castShadow = true;
      eastGuard.receiveShadow = true;
      gGroup.add(eastGuard);
      pushGatePart(pierPlinthGeos, new THREE.BoxGeometry(10.36, 0.36, 5.16), 18.4, 0.18, -0.2);
      pushGatePart(beamTrimGeos, new THREE.BoxGeometry(10.6, 0.32, 5.4), 18.4, 4.46, -0.2);
      for (let gx = 14.0; gx <= 23.0; gx += 1.0) {
        pushGatePart(pierJointGeos, new THREE.BoxGeometry(0.03, 4.0, 5.06), gx, 2.28, -0.2);
      }
      for (let gy = 1.05; gy <= 4.05; gy += 0.75) {
        pushGatePart(pierJointGeos, new THREE.BoxGeometry(10.26, 0.03, 5.06), 18.4, gy, -0.2);
      }
      const atmSignMat = new THREE.MeshStandardMaterial({ map: getSignTexture('中国工商银行', 'gate_icbc_atm'), roughness: 0.36 });
      const atmSignMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 0.68), atmSignMat);
      atmSignMesh.position.set(16.0, 3.48, 2.36);
      gGroup.add(atmSignMesh);
      pushGatePart(railGeos, new THREE.BoxGeometry(2.5, 2.5, 0.18), 15.6, 1.38, 2.31);
      pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(2.2, 2.25, 0.10), 15.6, 1.35, 2.36);
      pushGatePart(railGeos, new THREE.BoxGeometry(0.06, 2.28, 0.14), 15.6, 1.35, 2.39);
      pushGatePart(railGeos, new THREE.BoxGeometry(2.24, 0.06, 0.14), 15.6, 2.02, 2.39);
      pushGatePart(frameGeos, new THREE.BoxGeometry(1.15, 2.45, 0.18), 17.7, 1.35, 2.28);
      pushGatePart(frameGeos, new THREE.BoxGeometry(0.95, 2.25, 0.22), 17.7, 1.30, 2.32);
      pushGatePart(beamTrimGeos, new THREE.BoxGeometry(3.4, 1.85, 0.24), 20.8, 2.15, 2.32);
      pushGatePart(frameGeos, new THREE.BoxGeometry(3.1, 1.60, 0.16), 20.8, 2.15, 2.38);
      pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(2.85, 1.38, 0.10), 20.8, 2.15, 2.42);
      for (const mx of [-0.95, 0.95]) pushGatePart(frameGeos, new THREE.BoxGeometry(0.08, 1.42, 0.12), 20.8 + mx, 2.15, 2.45);
      // 东传达室北背面（校内视角 3 扇窗 + 1 扇服务门）
      for (const nx of [15.4, 18.6, 21.8]) {
        pushGatePart(frameGeos, new THREE.BoxGeometry(1.88, 1.38, 0.14), nx, 2.15, -2.72);
        pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(1.66, 1.18, 0.08), nx, 2.15, -2.76);
      }
      // 东二级红瓦单坡附房 (x = +23.5..+26.5，墙高压至 3.0m，坡瓦抬至 3.85m 避免白墙穿瓦)
      const eastAnnex = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.0, 4.2), pierStoneMat);
      eastAnnex.position.set(25.0, 1.5, -0.3);
      eastAnnex.castShadow = true;
      eastAnnex.receiveShadow = true;
      gGroup.add(eastAnnex);
      pushGatePart(pierPlinthGeos, new THREE.BoxGeometry(3.16, 0.36, 4.36), 25.0, 0.18, -0.3);
      pushGatePart(redEaveGeos, new THREE.BoxGeometry(3.3, 0.30, 4.6), 25.0, 3.85, -0.2, 0.28, 0, 0);
      pushGatePart(frameGeos, new THREE.BoxGeometry(1.0, 2.15, 0.14), 24.8, 1.15, -2.42);
      pushGatePart(frameGeos, new THREE.BoxGeometry(0.14, 0.95, 1.4), 26.52, 2.35, -0.3);
      pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(0.08, 0.78, 1.2), 26.56, 2.35, -0.3);
      const eastFenceBase = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.85, 0.55), pierPlinthMat);
      eastFenceBase.position.set(30.1, 0.42, 0);
      gGroup.add(eastFenceBase);
      pushGatePart(ironGeos, new THREE.BoxGeometry(7.2, 0.1, 0.1), 30.1, 2.15, 0);
      for (let b = -3.2; b <= 3.2; b += 0.64) pushGatePart(ironGeos, new THREE.BoxGeometry(0.06, 1.35, 0.06), 30.1 + b, 1.5, 0);

      // 西侧紧凑门卫亭 (x = -13.3..-17.8, 高 3.6m, 深 4.2m) + 长段铁艺围栏 (x = -17.8..-28.0)
      const westGuard = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.6, 4.2), pierStoneMat);
      westGuard.position.set(-15.55, 1.8, -0.3);
      westGuard.castShadow = true;
      westGuard.receiveShadow = true;
      gGroup.add(westGuard);
      pushGatePart(pierPlinthGeos, new THREE.BoxGeometry(4.66, 0.36, 4.36), -15.55, 0.18, -0.3);
      pushGatePart(beamTrimGeos, new THREE.BoxGeometry(4.9, 0.26, 4.6), -15.55, 3.72, -0.3);
      pushGatePart(railGeos, new THREE.BoxGeometry(1.95, 1.48, 0.14), -14.8, 2.05, 1.82);
      pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(1.72, 1.28, 0.08), -14.8, 2.05, 1.86);
      pushGatePart(railGeos, new THREE.BoxGeometry(1.08, 2.22, 0.14), -16.7, 1.15, 1.82);
      pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(0.86, 1.55, 0.08), -16.7, 1.42, 1.86);
      pushGatePart(frameGeos, new THREE.BoxGeometry(1.85, 1.35, 0.14), -14.8, 2.05, -2.42);
      pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(1.64, 1.15, 0.08), -14.8, 2.05, -2.46);
      pushGatePart(frameGeos, new THREE.BoxGeometry(1.0, 2.15, 0.14), -16.7, 1.15, -2.42);
      pushGatePart(frameGeos, new THREE.BoxGeometry(0.14, 0.95, 1.35), -17.82, 2.35, -0.3);
      pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(0.08, 0.78, 1.15), -17.86, 2.35, -0.3);
      const westFenceBase = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.85, 0.55), pierPlinthMat);
      westFenceBase.position.set(-22.9, 0.42, 0);
      gGroup.add(westFenceBase);
      pushGatePart(ironGeos, new THREE.BoxGeometry(10.2, 0.1, 0.1), -22.9, 2.15, 0);
      for (let b = -4.8; b <= 4.8; b += 0.64) pushGatePart(ironGeos, new THREE.BoxGeometry(0.06, 1.35, 0.06), -22.9 + b, 1.5, 0);
      }

      // 中央硬朗 45° 倒角浅暖灰花岗岩门额横梁（深度 5.0m，对照 南大门.png）
      if (!blMainCore) {
      const archShape = new THREE.Shape();
      archShape.moveTo(-9.4, 5.55);
      archShape.lineTo(-7.2, 5.55);
      archShape.lineTo(-6.4, 6.35);
      archShape.lineTo(6.4, 6.35);
      archShape.lineTo(7.2, 5.55);
      archShape.lineTo(9.4, 5.55);
      archShape.lineTo(9.4, 9.55);
      archShape.lineTo(7.0, 9.55);
      archShape.lineTo(6.2, 10.35);
      archShape.lineTo(-6.2, 10.35);
      archShape.lineTo(-7.0, 9.55);
      archShape.lineTo(-9.4, 9.55);
      archShape.closePath();

      const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 5.0, bevelEnabled: false });
      archGeo.translate(0, 0, -2.5);
      const aUv = archGeo.attributes.uv;
      for (let vi = 0; vi < aUv.count; vi += 1) {
        aUv.setXY(vi, aUv.getX(vi) / 4.2, aUv.getY(vi) / 4.2);
      }
      aUv.needsUpdate = true;
      const archBeam = new THREE.Mesh(archGeo, beamStoneMat);
      archBeam.castShadow = true;
      archBeam.receiveShadow = true;
      gGroup.add(archBeam);
      pickMesh = archBeam;

      // 门额前后底缘檐口（顶压顶已由 45° 斜坡段衔接，移除中段横贯误线）
      for (const fz of [-1, 1]) {
        const zM = fz * 2.52;
        pushGatePart(pierJointGeos, new THREE.BoxGeometry(12.9, 0.18, 0.22), 0, 6.32, zM);
        pushGatePart(pierJointGeos, new THREE.BoxGeometry(2.3, 0.18, 0.22), -8.25, 5.52, zM);
        pushGatePart(pierJointGeos, new THREE.BoxGeometry(2.3, 0.18, 0.22), 8.25, 5.52, zM);
      }
      // 门额顶压顶（含 45° 斜坡段严密衔接 + 居中微挑盖帽）+ 瘦西湖深炭灰内凹防水平屋顶
      pushGatePart(beamTrimGeos, new THREE.BoxGeometry(12.6, 0.18, 5.42), 0, 10.46, 0);
      if (isShouxi) {
        const beamDeck = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.12, 4.6), darkFlatDeckMat);
        beamDeck.position.set(0, 10.52, 0);
        gGroup.add(beamDeck);
      }
      for (const side of [-1, 1]) {
        pushGatePart(beamTrimGeos, new THREE.BoxGeometry(2.5, 0.16, 5.20), side * 8.2, 9.60, 0);
        pushGatePart(beamTrimGeos, new THREE.BoxGeometry(1.18, 0.16, 5.22), side * 6.6, 10.02, 0, 0, 0, -side * Math.PI * 0.25);
      }

      // 门额底部 6×3 = 18 格深凹藻井天花 + 成对嵌入式筒灯
      const cofferBack = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.06, 4.70), cofferBackMat);
      cofferBack.position.set(0, 6.36, 0);
      gGroup.add(cofferBack);
      for (let ix = 0; ix <= 6; ix += 1) {
        pushGatePart(beamTrimGeos, new THREE.BoxGeometry(0.18, 0.24, 4.74), -6.3 + ix * 2.1, 6.26, 0);
      }
      for (let iz = 0; iz <= 3; iz += 1) {
        pushGatePart(beamTrimGeos, new THREE.BoxGeometry(12.68, 0.24, 0.18), 0, 6.26, -2.35 + iz * (4.70 / 3));
      }
      const lightGeos = [];
      for (let ix = 0; ix < 6; ix += 1) {
        const lx = -5.25 + ix * 2.1;
        for (let iz = 0; iz < 3; iz += 1) {
          const lz = -1.56 + iz * 1.56;
          for (const dxOff of [-0.42, 0.42]) {
            const disc = new THREE.CircleGeometry(0.13, 10);
            disc.rotateX(Math.PI * 0.5);
            disc.translate(lx + dxOff, 6.32, lz);
            lightGeos.push(disc);
          }
        }
      }
      gGroup.add(new THREE.Mesh(mergeSimpleGeometries(lightGeos), downlightMat));
      }

      // === 门洞中央安全岛与交通设施（严禁任何车辆，左右各 6.8m 双向主车道畅通无阻） ===
      // 1) 黄黑斑马警示安全岛 (x=0, z=-1.1) + 深古铜金属框玻璃保安岗亭 + 暗砖红重檐四坡小亭顶 + 红字 LED 屏
      pushGatePart(yellowGeos, new THREE.BoxGeometry(1.85, 0.18, 4.2), 0, 0.09, -1.1);
      for (let yi = -2; yi <= 2; yi += 2) {
        pushGatePart(pierPlinthGeos, new THREE.BoxGeometry(1.92, 0.19, 0.56), 0, 0.095, -1.1 + yi * 0.68);
      }
      pushGatePart(pierPlinthGeos, new THREE.BoxGeometry(1.52, 0.88, 2.02), 0, 0.62, -1.2);
      pushGatePart(frameGeos, new THREE.BoxGeometry(1.66, 0.24, 2.18), 0, 2.66, -1.2);
      for (const kx of [-0.72, 0.72]) {
        for (const kz of [-2.16, -0.24]) {
          pushGatePart(frameGeos, new THREE.BoxGeometry(0.11, 1.56, 0.11), kx, 1.82, kz);
        }
      }
      pushGatePart(nicheGlassGeos, new THREE.BoxGeometry(1.40, 1.48, 1.86), 0, 1.82, -1.2);
      if (isShouxi) {
        const boothRoof1 = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.22, 2.38), sleekBoothRoofMat);
        boothRoof1.position.set(0, 2.86, -1.2);
        const boothRoof2 = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.14, 1.96), sleekBoothRoofMat);
        boothRoof2.position.set(0, 3.04, -1.2);
        gGroup.add(boothRoof1, boothRoof2);
      } else {
        const kRoofLow = new THREE.ConeGeometry(1.56, 0.36, 4);
        kRoofLow.rotateY(Math.PI / 4);
        kRoofLow.scale(0.98, 1, 1.18);
        kRoofLow.translate(0, 2.94, -1.2);
        const kRoofTop = new THREE.ConeGeometry(1.06, 0.42, 4);
        kRoofTop.rotateY(Math.PI / 4);
        kRoofTop.scale(0.95, 1, 1.14);
        kRoofTop.translate(0, 3.24, -1.2);
        kioskRoofGeos.push(kRoofLow, kRoofTop);
      }
      const ledTex = getSignTexture('扬州大学', 'gate_led_scroll');
      const ledSignMat = new THREE.MeshStandardMaterial({ map: ledTex, roughness: 0.35, emissive: '#ff382e', emissiveMap: ledTex, emissiveIntensity: 0.85 });
      const boothSign = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 0.28), ledSignMat);
      boothSign.position.set(0, 2.66, -0.06);
      gGroup.add(boothSign);
      pushGatePart(ironGeos, new THREE.BoxGeometry(0.16, 1.35, 0.16), 0, 0.86, 0.56);

      // 2) 左右两侧紧贴安全岛的红白道闸机箱与高抬起闸杆 (x = ±1.18, z = -1.2)
      for (const side of [-1, 1]) {
        pushGatePart(frameGeos, new THREE.BoxGeometry(0.32, 1.02, 0.32), side * 1.18, 0.51, -1.2);
        const boomPivot = new THREE.Group();
        boomPivot.position.set(side * 1.18, 0.94, -1.2);
        boomPivot.rotation.z = side > 0 ? 0.62 : -0.62;
        for (let bi = 0; bi < 6; bi += 1) {
          const seg = new THREE.Mesh(
            new THREE.BoxGeometry(0.55, 0.10, 0.08),
            bi % 2 === 0 ? barrierWhiteMat : redBoardMat
          );
          seg.position.set(side * (0.28 + bi * 0.55), 0, 0);
          boomPivot.add(seg);
        }
        gGroup.add(boomPivot);
        for (let si = 0; si < 7; si += 1) {
          const sx = side * (2.6 + si * 0.78);
          pushGatePart(si % 2 === 0 ? yellowGeos : pierPlinthGeos, new THREE.BoxGeometry(0.72, 0.05, 0.42), sx, 0.025, 1.35);
        }
        pushGatePart(railGeos, new THREE.BoxGeometry(0.08, 0.08, 4.4), side * 8.2, 0.88, 3.8);
        pushGatePart(railGeos, new THREE.BoxGeometry(0.08, 0.08, 4.4), side * 8.2, 0.24, 3.8);
        for (let rz = 1.6; rz <= 6.01; rz += 0.55) {
          pushGatePart(railGeos, new THREE.BoxGeometry(0.06, 0.88, 0.06), side * 8.2, 0.44, rz);
        }
      }

      // 右侧门墩外侧带图文蓝黄禁停提示牌（立柱位于牌背 z=3.11，严禁贯穿牌面！）
      pushGatePart(ironGeos, new THREE.CylinderGeometry(0.045, 0.045, 2.5, 6), 13.6, 1.25, 3.11);
      const tSignMat = new THREE.MeshStandardMaterial({ map: getGateTrafficSignTexture(), roughness: 0.42 });
      const trafficSign = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.18, 0.06), [blueSignMat, blueSignMat, blueSignMat, blueSignMat, tSignMat, tSignMat]);
      trafficSign.position.set(13.6, 2.18, 3.19);
      gGroup.add(trafficSign);

      if (beamTrimGeos.length > 0) {
        const trimsMesh = new THREE.Mesh(mergeSimpleGeometries(beamTrimGeos), beamGrooveMat);
        trimsMesh.castShadow = true;
        trimsMesh.receiveShadow = true;
        gGroup.add(trimsMesh);
      }
      if (pierSolidGeos.length > 0) {
        const pierSolidsMesh = new THREE.Mesh(mergeSimpleGeometries(pierSolidGeos), pierStoneMat);
        pierSolidsMesh.castShadow = true;
        pierSolidsMesh.receiveShadow = true;
        gGroup.add(pierSolidsMesh);
      }
      if (pierPlinthGeos.length > 0) {
        const plinthsMesh = new THREE.Mesh(mergeSimpleGeometries(pierPlinthGeos), pierPlinthMat);
        plinthsMesh.receiveShadow = true;
        gGroup.add(plinthsMesh);
      }
      if (pierJointGeos.length > 0) {
        const jointsMesh = new THREE.Mesh(mergeSimpleGeometries(pierJointGeos), pierJointMat);
        gGroup.add(jointsMesh);
      }
      if (redEaveGeos.length > 0) {
        const redEavesMesh = new THREE.Mesh(mergeSimpleGeometries(redEaveGeos), terracottaTileMat);
        redEavesMesh.castShadow = true;
        gGroup.add(redEavesMesh);
      }
      if (kioskRoofGeos.length > 0) {
        const kioskRoofMesh = new THREE.Mesh(mergeSimpleGeometries(kioskRoofGeos), kioskRedRoofMat);
        kioskRoofMesh.castShadow = true;
        gGroup.add(kioskRoofMesh);
      }
      if (frameGeos.length > 0) {
        const framesMesh = new THREE.Mesh(mergeSimpleGeometries(frameGeos), bronzeFrameMat);
        framesMesh.castShadow = true;
        gGroup.add(framesMesh);
      }
      if (glassGeos.length > 0) {
        const glassMesh = new THREE.Mesh(mergeSimpleGeometries(glassGeos), oliveGlassMat);
        gGroup.add(glassMesh);
      }
      if (nicheGlassGeos.length > 0) {
        const nicheGlassMesh = new THREE.Mesh(mergeSimpleGeometries(nicheGlassGeos), nicheGlassMat);
        gGroup.add(nicheGlassMesh);
      }
      if (ironGeos.length > 0) {
        const ironsMesh = new THREE.Mesh(mergeSimpleGeometries(ironGeos), ironMat);
        gGroup.add(ironsMesh);
      }
      if (yellowGeos.length > 0) {
        const yellowsMesh = new THREE.Mesh(mergeSimpleGeometries(yellowGeos), yellowWarnMat);
        gGroup.add(yellowsMesh);
      }
      if (railGeos.length > 0) {
        const railsMesh = new THREE.Mesh(mergeSimpleGeometries(railGeos), whiteRailMat);
        gGroup.add(railsMesh);
      }

      // 双面立体鎏金书法“揚 州 大 學”大字镶嵌于浅暖灰门额中央（厚 0.12m，对照 南大门.png）
      const rawGateTitle = (gate.题字 || '扬州大学').trim();
      const gateTitle = rawGateTitle === '扬州大学' ? '揚州大學' : rawGateTitle;
      const goldFrontTex = getSignTexture(gateTitle, 'gate_gold_relief');
      const goldSideTex = getSignTexture(gateTitle, 'gate_gold_extrude');
      const goldFrontMat = new THREE.MeshStandardMaterial({
        map: goldFrontTex, alphaTest: 0.45, roughness: 0.28, metalness: 0.28, emissive: '#3d2906', emissiveIntensity: 0.20,
      });
      const goldSideMat = new THREE.MeshStandardMaterial({
        map: goldSideTex, alphaTest: 0.45, roughness: 0.46, metalness: 0.24, emissive: '#221503', emissiveIntensity: 0.12,
      });
      const goldShadowMat = new THREE.MeshBasicMaterial({
        map: goldSideTex, color: '#2c251c', alphaTest: 0.45, transparent: true, opacity: 0.34, depthWrite: false,
      });
      const reliefGeo = new THREE.PlaneGeometry(11.6, 2.5);
      const extrudeOffsets = [2.56, 2.59, 2.62, 2.65];
      // 仅南正立面（朝四望亭路）镶嵌立体鎏金“揚州大學”，校内北背面保持整洁浅暖灰石材（对照 15_广场_360 第 3 屏）
      const side = 1;
      {
        const shadowMesh = new THREE.Mesh(reliefGeo, goldShadowMat);
        shadowMesh.position.set(side * 0.08, 8.34, side * 2.54);
        gGroup.add(shadowMesh);

        for (const zOff of extrudeOffsets) {
          const sideMesh = new THREE.Mesh(reliefGeo, goldSideMat);
          sideMesh.position.set(0, 8.42, side * zOff);
          gGroup.add(sideMesh);
        }

        const frontMesh = new THREE.Mesh(reliefGeo, goldFrontMat);
        frontMesh.position.set(0, 8.42, side * 2.68);
        gGroup.add(frontMesh);
      }
    } else if (gate.类型 === 'east_gate') {
      // === 实景东门（白墙黛瓦歇山飞檐 + 海棠形漏窗 + 一体 019 东大门传达室 + 黑铁双开镂空门 + 红顶岗亭与抬起道闸）===
      const doorW = 5.0;
      const wallH = 4.2;
      const greyPlinthMat = getSharedEnvMat('sx_eg_plinth', () => new THREE.MeshStandardMaterial({ color: '#565c60', roughness: 0.86 }));
      const ironMat = getSharedEnvMat('gate_iron', () => new THREE.MeshStandardMaterial({ color: '#24282d', roughness: 0.42, metalness: 0.68 }));
      const redBoothMat = getSharedEnvMat('sx_eg_red', () => new THREE.MeshStandardMaterial({ color: '#a82e2c', roughness: 0.58 }));
      const barWhiteMat = getSharedEnvMat('gate_barrier_white', () => new THREE.MeshStandardMaterial({ color: '#f2f2ef', roughness: 0.42 }));

      const blEastGate = getCachedBlenderModelSync('gates', 'shouxi_east_gate');
      if (blEastGate) {
        blEastGate.group.userData.noMerge = true;
        gGroup.add(blEastGate.group);
        pickMesh = new THREE.Mesh(new THREE.BoxGeometry(7.0, 1.66, 1.38), new THREE.MeshBasicMaterial({ visible: false }));
        pickMesh.position.set(0, 5.05, 0);
        gGroup.add(pickMesh);

        const rwX = doorW / 2 + 3.4;
        const plate019 = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.56), new THREE.MeshStandardMaterial({ map: getSignTexture('019|东大门', 'street_plate_blue'), roughness: 0.45 }));
        plate019.position.set(rwX + 2.35, 2.45, 1.24);
        const plateRoad = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.62), new THREE.MeshStandardMaterial({ map: getSignTexture('瘦西湖路|8号', 'street_plate_blue'), roughness: 0.45 }));
        plateRoad.position.set(doorW / 2 + 0.45, 1.85, 0.72);
        gGroup.add(plate019, plateRoad);

        // 门内左侧红顶独立小岗亭 + 高抬起红白道闸杆（不挡车行道）
        const bBody = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.25, 1.45), whiteWallMat);
        bBody.position.set(-2.7, 1.12, -2.55);
        bBody.castShadow = true;
        const bRoof = new THREE.Mesh(new THREE.ConeGeometry(1.38, 0.72, 4), redBoothMat);
        bRoof.rotation.y = Math.PI / 4;
        bRoof.position.set(-2.7, 2.60, -2.55);
        const bWin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.92, 1.1), darkGlassMat);
        bWin.position.set(-2.7, 1.52, -2.55);
        gGroup.add(bBody, bRoof, bWin);
        const egCab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.98, 0.32), barWhiteMat);
        egCab.position.set(-2.1, 0.49, -1.55);
        const egPivot = new THREE.Group();
        egPivot.position.set(-2.1, 0.92, -1.42);
        egPivot.rotation.z = 0.85;
        for (let bi = 0; bi < 6; bi += 1) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.07), bi % 2 === 0 ? redBoothMat : barWhiteMat);
          seg.position.set(0.28 + bi * 0.54, 0, 0);
          egPivot.add(seg);
        }
        gGroup.add(egCab, egPivot);

        // 黑底金字“扬州大学”牌匾
        const plaqueTex = getSignTexture(gate.题字 || '扬州大学', 'black_gold');
        const plaqueMat = new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.38 });
        for (const side of [-1, 1]) {
          const plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.2), plaqueMat);
          plaque.position.set(0, 5.05, side * 0.74);
          if (side < 0) plaque.rotation.y = Math.PI;
          gGroup.add(plaque);
        }
      } else {
      // 左侧（南 -X，邻半塘/透红亭）白墙 + 灰砖勒脚 + 海棠形（四瓣葵花）空心漏窗 + 镂空青砖矮墙
      const lwX = -(doorW / 2 + 3.2);
      const lWall = new THREE.Mesh(new THREE.BoxGeometry(6.4, wallH, 0.7), whiteWallMat);
      lWall.position.set(lwX, wallH / 2, 0);
      lWall.castShadow = true; lWall.receiveShadow = true;
      const lPlinth = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.62, 0.78), greyPlinthMat);
      lPlinth.position.set(lwX, 0.31, 0);
      const lRoof = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.36, 1.45), blackTileMat);
      lRoof.position.set(lwX, wallH + 0.18, 0);
      lRoof.castShadow = true;
      gGroup.add(lWall, lPlinth, lRoof);
      // 四瓣海棠形空心漏窗轮廓
      const begonia = new THREE.Shape();
      for (let k = 0; k < 4; k += 1) {
        const a = k * Math.PI * 0.5;
        const cx = Math.cos(a) * 0.42;
        const cy = Math.sin(a) * 0.42;
        if (k === 0) begonia.moveTo(cx + 0.52, cy);
        begonia.absarc(cx, cy, 0.52, a - Math.PI * 0.28, a + Math.PI * 0.28, false);
      }
      begonia.closePath();
      const begHoleGeo = new THREE.ShapeGeometry(begonia, 16);
      for (const fz of [-1, 1]) {
        const bRim = new THREE.Mesh(begHoleGeo, blackTileMat);
        bRim.scale.set(1.16, 1.16, 1);
        bRim.position.set(lwX + 0.9, 2.38, fz * 0.37);
        if (fz < 0) bRim.rotation.y = Math.PI;
        const bIn = new THREE.Mesh(begHoleGeo, darkGlassMat);
        bIn.position.set(lwX + 0.9, 2.38, fz * 0.39);
        if (fz < 0) bIn.rotation.y = Math.PI;
        gGroup.add(bRim, bIn);
      }
      // 左侧外延镂空青砖矮围墙
      const extBrick = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.35, 0.42), greyPlinthMat);
      extBrick.position.set(lwX - 5.9, 0.68, 0);
      const extCap = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 0.56), blackTileMat);
      extCap.position.set(lwX - 5.9, 1.42, 0);
      gGroup.add(extBrick, extCap);

      // 右侧（北 +X）一体化 019 东大门传达室（白墙黛瓦坡顶 + 横向格栅窗 + 蓝底 019 & 瘦西湖路8号门牌）
      const rwX = doorW / 2 + 3.4;
      const rRoom = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.85, 3.1), whiteWallMat);
      rRoom.position.set(rwX, 1.925, -0.35);
      rRoom.castShadow = true; rRoom.receiveShadow = true;
      const rPlinth = new THREE.Mesh(new THREE.BoxGeometry(6.32, 0.62, 3.22), greyPlinthMat);
      rPlinth.position.set(rwX, 0.31, -0.35);
      const rRoofGeo = new THREE.ConeGeometry(4.8, 1.55, 4);
      rRoofGeo.rotateY(Math.PI / 4);
      const rRoof = new THREE.Mesh(rRoofGeo, blackTileMat);
      rRoof.scale.set(1.12, 1, 0.68);
      rRoof.position.set(rwX, 4.55, -0.35);
      rRoof.castShadow = true;
      const rWin = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.2, 0.16), darkGlassMat);
      rWin.position.set(rwX + 0.4, 2.05, 1.22);
      const rWinBars = [];
      for (let gx = -1.1; gx <= 1.1; gx += 0.44) {
        const gb = new THREE.BoxGeometry(0.04, 1.18, 0.06); gb.translate(rwX + 0.4 + gx, 2.05, 1.32); rWinBars.push(gb);
      }
      const plate019 = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.56), new THREE.MeshStandardMaterial({ map: getSignTexture('019|东大门', 'street_plate_blue'), roughness: 0.45 }));
      plate019.position.set(rwX + 2.35, 2.45, 1.24);
      const plateRoad = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.62), new THREE.MeshStandardMaterial({ map: getSignTexture('瘦西湖路|8号', 'street_plate_blue'), roughness: 0.45 }));
      plateRoad.position.set(doorW / 2 + 0.45, 1.85, 0.72);
      gGroup.add(rRoom, rPlinth, rRoof, rWin, new THREE.Mesh(mergeSimpleGeometries(rWinBars), ironMat), plate019, plateRoad);

      // 门楼立柱、木梁挂落与分层歇山飞檐黛瓦屋顶
      for (const px of [-doorW / 2 - 0.35, doorW / 2 + 0.35]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.86, 5.8, 1.32), whiteWallMat);
        col.position.set(px, 2.9, 0);
        col.castShadow = true;
        const cBase = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.68, 1.44), greyPlinthMat);
        cBase.position.set(px, 0.34, 0);
        gGroup.add(col, cBase);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW + 2.0, 1.65, 1.38), whiteWallMat);
      lintel.position.set(0, 5.05, 0);
      lintel.castShadow = true;
      gGroup.add(lintel);
      pickMesh = lintel;

      const fretBeam = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.2, 0.34, 0.22), darkWoodMat);
      fretBeam.position.set(0, 4.10, 0.52);
      gGroup.add(fretBeam);

      // 歇山飞檐主顶 + 屋脊 + 4 只上翘飞角
      const eaveLower = new THREE.Mesh(new THREE.BoxGeometry(doorW + 3.4, 0.32, 3.2), blackTileMat);
      eaveLower.position.set(0, 5.95, 0);
      eaveLower.castShadow = true;
      const eaveSlope = new THREE.Mesh(new THREE.ConeGeometry(4.9, 1.85, 4), blackTileMat);
      eaveSlope.rotation.y = Math.PI / 4;
      eaveSlope.scale.set(1.26, 1, 0.62);
      eaveSlope.position.set(0, 6.92, 0);
      eaveSlope.castShadow = true;
      const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.26, 0.28), greyPlinthMat);
      ridgeBeam.position.set(0, 7.82, 0);
      gGroup.add(eaveLower, eaveSlope, ridgeBeam);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const horn = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.22), blackTileMat);
          horn.position.set(sx * (doorW * 0.5 + 1.85), 6.18, sz * 1.65);
          horn.rotation.y = -sx * sz * 0.62;
          horn.rotation.z = sx * 0.42;
          gGroup.add(horn);
        }
      }

      // 半开式黑铁艺双开镂空大门（顶带矛头饰，保持中央车道畅通）
      const gateLeafGeos = [];
      for (const side of [-1, 1]) {
        const leaf = new THREE.Group();
        leaf.position.set(side * (doorW / 2 - 0.12), 0, -0.35);
        leaf.rotation.y = side * 1.15;
        const lg = [];
        const frameT = new THREE.BoxGeometry(1.65, 0.08, 0.08); frameT.translate(-side * 0.825, 2.75, 0); lg.push(frameT);
        const frameB = new THREE.BoxGeometry(1.65, 0.12, 0.08); frameB.translate(-side * 0.825, 0.35, 0); lg.push(frameB);
        for (let k = 0; k < 6; k += 1) {
          const bar = new THREE.BoxGeometry(0.05, 2.55, 0.05); bar.translate(-side * (0.14 + k * 0.27), 1.56, 0); lg.push(bar);
          const tip = new THREE.ConeGeometry(0.05, 0.18, 4); tip.translate(-side * (0.14 + k * 0.27), 2.92, 0); lg.push(tip);
        }
        leaf.add(new THREE.Mesh(mergeSimpleGeometries(lg), ironMat));
        gGroup.add(leaf);
      }

      // 门内左侧红顶独立小岗亭 + 高抬起红白道闸杆（不挡车行道）
      const bBody = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.25, 1.45), whiteWallMat);
      bBody.position.set(-2.7, 1.12, -2.55);
      bBody.castShadow = true;
      const bRoof = new THREE.Mesh(new THREE.ConeGeometry(1.38, 0.72, 4), redBoothMat);
      bRoof.rotation.y = Math.PI / 4;
      bRoof.position.set(-2.7, 2.60, -2.55);
      const bWin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.92, 1.1), darkGlassMat);
      bWin.position.set(-2.7, 1.52, -2.55);
      gGroup.add(bBody, bRoof, bWin);
      const egCab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.98, 0.32), barWhiteMat);
      egCab.position.set(-2.1, 0.49, -1.55);
      const egPivot = new THREE.Group();
      egPivot.position.set(-2.1, 0.92, -1.42);
      egPivot.rotation.z = 0.85;
      for (let bi = 0; bi < 6; bi += 1) {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.07), bi % 2 === 0 ? redBoothMat : barWhiteMat);
        seg.position.set(0.28 + bi * 0.54, 0, 0);
        egPivot.add(seg);
      }
      gGroup.add(egCab, egPivot);

      // 黑底金字“扬州大学”牌匾
      const plaqueTex = getSignTexture(gate.题字 || '扬州大学', 'black_gold');
      const plaqueMat = new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.38 });
      for (const side of [-1, 1]) {
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.2), plaqueMat);
        plaque.position.set(0, 5.05, side * 0.74);
        if (side < 0) plaque.rotation.y = Math.PI;
        gGroup.add(plaque);
      }
      }
    } else if (gate.类型 === 'plaza_sign_gate' && gate.北门精修) {
      // === 荷花池北门五段式精修（朝向 180°：local +X=西、-X=东、+Z=北校外文汇东路、-Z=南校内中心广场；对照 BV1q_0002_4K & BV1ws_0048/0055 & BV1tq_0125） ===
      const warmWallMat = getSharedEnvMat('hhc_ng_wall', () => new THREE.MeshStandardMaterial({ color: '#c8b29b', roughness: 0.78 }));
      const redRoofMat = getSharedEnvMat('hhc_ng_red', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#9c362f', roughness: 0.70 }), { minUp: 0.40, maxUp: 0.80, strength: 0.92 }));
      const darkRoofMat = getSharedEnvMat('hhc_ng_darkroof', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#3b4046', roughness: 0.88 }), { minUp: 0.45, maxUp: 0.84, strength: 0.92 }));
      const maroonMat = getSharedEnvMat('hhc_ng_maroon', () => new THREE.MeshStandardMaterial({
        map: getGraniteTexture('red'), color: '#78322b', emissive: '#30100c', emissiveIntensity: 0.24, roughness: 0.46, metalness: 0.08,
      }));
      const curbMat = graniteTrimMat;
      const ironMat = getSharedEnvMat('gate_iron', () => new THREE.MeshStandardMaterial({ color: '#2b3238', roughness: 0.45, metalness: 0.65 }));
      const bWhiteMat = getSharedEnvMat('gate_boom_white', () => new THREE.MeshStandardMaterial({ color: '#f2f4f6', roughness: 0.42 }));
      const bRedMat = getSharedEnvMat('gate_boom_red', () => new THREE.MeshStandardMaterial({ color: '#d02c28', roughness: 0.42 }));
      const yellowFlowerMat = getSharedEnvMat('hhc_ng_yflower', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#e2b838', roughness: 0.88 }), { minUp: 0.35, maxUp: 0.78, strength: 0.90 }));
      const purpleHedgeMat = getSharedEnvMat('hhc_ng_phedge', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#5f2b32', roughness: 0.90 }), { minUp: 0.35, maxUp: 0.78, strength: 0.90 }));
      const greenBallMat = getSharedEnvMat('hhc_ng_gball', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#2f6332', roughness: 0.90 }), { minUp: 0.35, maxUp: 0.78, strength: 0.90 }));
      const globeMat = getSharedEnvMat('hhc_ng_globe', () => new THREE.MeshStandardMaterial({ color: '#f7f3e4', emissive: '#ffe6aa', emissiveIntensity: 0.45, roughness: 0.28 }));
      const acMat = getSharedEnvMat('hhc_ng_ac', () => new THREE.MeshStandardMaterial({ color: '#e8eaec', roughness: 0.58 }));
      const blueGateMat = getSharedEnvMat('hhc_ng_turnstile', () => new THREE.MeshStandardMaterial({ color: '#2c68b2', roughness: 0.36, metalness: 0.22 }));
      const islandMat = getSharedEnvMat('hhc_ng_island', () => new THREE.MeshStandardMaterial({ color: '#3b3c36', roughness: 0.85 }));

      const blHhcNorth = getCachedBlenderModelSync('gates', 'hehuachi_north_gate');
      if (blHhcNorth) {
        blHhcNorth.group.userData.noMerge = true;
        gGroup.add(blHhcNorth.group);
        pickMesh = new THREE.Mesh(new THREE.BoxGeometry(8.8, 2.65, 0.8), new THREE.MeshBasicMaterial({ visible: false }));
        pickMesh.position.set(0, 1.65, 0.25);
        gGroup.add(pickMesh);
      } else {
      // 1) 西传达室（local x ∈ [+11.5, +25.5]，14m 长 + 东端朝车道半圆弧红瓦挑檐单柱门廊）
      const wBody = new THREE.Mesh(new THREE.BoxGeometry(11.8, 3.6, 5.2), warmWallMat);
      wBody.position.set(19.6, 1.8, -0.6); wBody.castShadow = true; wBody.receiveShadow = true;
      const wDarkRoof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.25, 5.6), darkRoofMat);
      wDarkRoof.position.set(19.6, 3.72, -0.6);
      const wEave = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.42, 6.8), redRoofMat);
      wEave.position.set(19.6, 3.55, -0.6); wEave.castShadow = true;
      const wArc = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.44, 16, 1, false, Math.PI, Math.PI), redRoofMat);
      wArc.position.set(13.7, 3.56, -0.6); wArc.castShadow = true;
      const wArcWin = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 2.2, 14, 1, false, Math.PI, Math.PI), darkGlassMat);
      wArcWin.position.set(13.7, 1.9, -0.6);
      const wCol = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 3.4, 12), warmWallMat);
      wCol.position.set(11.6, 1.7, 0.6); wCol.castShadow = true;
      const wWinF = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.55), darkGlassMat);
      wWinF.position.set(19.6, 1.95, 2.02);
      gGroup.add(wBody, wDarkRoof, wEave, wArc, wArcWin, wCol, wWinF);
      }

      // 2) 西车道（local x ∈ [+4.8, +10.5]：黑色电动伸缩门 + 灰石柱 + 蓝竖牌「校内车辆专用」+ 黄黑安全岛）
      const westPier = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.6, 0.95), curbMat);
      westPier.position.set(10.3, 1.3, 0.4);
      const wSignPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.1, 8), curbMat);
      wSignPole.position.set(10.1, 1.55, 1.6);
      const wVehSign = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 1.55), new THREE.MeshStandardMaterial({ map: getSignTexture('校内车辆专用', 'hhc_sign_detour_vert'), roughness: 0.40 }));
      wVehSign.position.set(10.1, 2.38, 1.67);
      const wIsl = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.22, 4.2), islandMat);
      wIsl.position.set(5.2, 0.11, 0.0);
      const fenceGeos = [];
      const topB = new THREE.BoxGeometry(4.0, 0.08, 0.08); topB.translate(7.9, 1.15, 0.0); fenceGeos.push(topB);
      const botB = new THREE.BoxGeometry(4.0, 0.08, 0.08); botB.translate(7.9, 0.25, 0.0); fenceGeos.push(botB);
      for (let i = 0; i <= 10; i += 1) {
        const bg = new THREE.BoxGeometry(0.05, 1.0, 0.05); bg.translate(5.9 + i * 0.40, 0.68, 0.0); fenceGeos.push(bg);
      }
      gGroup.add(westPier, wSignPole, wVehSign, wIsl, new THREE.Mesh(mergeSimpleGeometries(fenceGeos), ironMat));

      // 3) 正中校名景墙与花坛岛（local x ∈ [-4.6, +4.6]：上收下宽倾斜梯形红褐花岗岩 + 仅金字繁体「揚 州 大 學」+ 北黄花 + 南紫叶绿篱与4白球灯）
      if (!blHhcNorth) {
        const islandBase = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.34, 4.6), curbMat);
        islandBase.position.set(0, 0.17, 0.0); islandBase.receiveShadow = true;
        const trapShape = new THREE.Shape();
        trapShape.moveTo(-4.4, 0); trapShape.lineTo(4.4, 0); trapShape.lineTo(3.8, 2.65); trapShape.lineTo(-3.8, 2.65); trapShape.closePath();
        const trapGeo = new THREE.ExtrudeGeometry(trapShape, { depth: 0.72, bevelEnabled: false });
        trapGeo.translate(0, 0, -0.36);
        const signWall = new THREE.Mesh(trapGeo, maroonMat);
        signWall.position.set(0, 0.34, 0.25);
        signWall.rotation.x = -0.10; // 微后倾（顶向南校内 -Z）
        signWall.castShadow = true; signWall.receiveShadow = true;
        pickMesh = signWall;
        gGroup.add(islandBase, signWall);
      }
      const goldTex = getSignTexture('揚 州 大 學', 'gate_gold_relief');
      const goldMat = new THREE.MeshStandardMaterial({ map: goldTex, alphaTest: 0.42, roughness: 0.28, metalness: 0.26, emissive: '#3a2606', emissiveIntensity: 0.18 });
      const frontPlaque = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.68), goldMat);
      frontPlaque.position.set(0, 1.68, 0.50);
      frontPlaque.rotation.x = -0.10;
      // 北侧黄花团簇（替代平板方块条）
      const nFlowerBase = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.22, 1.35), greenBallMat);
      nFlowerBase.position.set(0, 0.32, 1.45);
      const sHedge = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.52, 1.85), purpleHedgeMat);
      sHedge.position.set(0, 0.48, -1.25);
      gGroup.add(frontPlaque, nFlowerBase, sHedge);
      for (let fi = -4; fi <= 4; fi += 1) {
        const fm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 7, 6), yellowFlowerMat);
        fm.scale.set(1.2, 0.65, 1.0);
        fm.position.set(fi * 0.92, 0.50, 1.45 + (fi % 2) * 0.14);
        gGroup.add(fm);
      }
      for (const sx of [-3.0, -1.0, 1.0, 3.0]) {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), greenBallMat);
        ball.scale.set(1.0, 0.85, 1.0);
        ball.position.set(sx, 0.86, -1.25);
        gGroup.add(ball);
      }
      if (!blHhcNorth) {
        for (const [lx, lz] of [[-4.2, -1.9], [4.2, -1.9], [-4.2, 1.9], [4.2, 1.9]]) {
          const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.3, 6), ironMat);
          lp.position.set(lx, 1.15, lz);
          const lg = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), globeMat);
          lg.position.set(lx, 2.38, lz);
          gGroup.add(lp, lg);
        }
        // 北侧 2 盏地埋投光灯
        for (const ux of [-2.4, 2.4]) {
          const ul = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.24), ironMat);
          ul.position.set(ux, 0.42, 2.15);
          gGroup.add(ul);
        }
      }

      // 4) 东主车道（local x ∈ [-11.5, -4.8]：黄黑岛 + 独立红四坡顶保安道闸亭 + LED 欢迎屏 + 抬起红白道闸 + 3 枚交通圆牌）
      const eIsl = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 5.2), islandMat);
      eIsl.position.set(-8.0, 0.11, -0.4);
      if (!blHhcNorth) {
        const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.65, 2.1), warmWallMat);
        kiosk.position.set(-8.0, 1.38, -0.4); kiosk.castShadow = true;
        const kRoofGeo = new THREE.ConeGeometry(2.0, 0.92, 4); kRoofGeo.rotateY(Math.PI / 4);
        const kRoof = new THREE.Mesh(kRoofGeo, redRoofMat);
        kRoof.position.set(-8.0, 3.16, -0.4);
        gGroup.add(kiosk, kRoof);
      }
      const ledMat = new THREE.MeshStandardMaterial({ map: getSignTexture('扬州大学 欢迎您', 'gate_led_scroll'), roughness: 0.35, emissive: '#e03a24', emissiveIntensity: 0.65 });
      for (const ls of [-1, 1]) {
        const ledP = new THREE.Mesh(new THREE.PlaneGeometry(1.96, 0.46), ledMat);
        ledP.position.set(-8.0, 2.46, -0.4 + ls * 1.08);
        if (ls < 0) ledP.rotation.y = Math.PI;
        gGroup.add(ledP);
      }
      gGroup.add(eIsl);
      for (const bSide of [-1, 1]) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.95, 0.30), bRedMat);
        box.position.set(-8.0 + bSide * 1.48, 0.48, 1.3);
        const armGrp = new THREE.Group();
        armGrp.position.set(-8.0 + bSide * 1.48, 0.94, 1.3);
        armGrp.rotation.z = bSide * 1.08;
        for (let si = 0; si < 5; si += 1) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.08, 0.06), si % 2 === 0 ? bRedMat : bWhiteMat);
          seg.position.set(bSide * (0.32 + si * 0.64), 0, 0);
          armGrp.add(seg);
        }
        gGroup.add(box, armGrp);
      }
      // 3 枚叠排交通禁令牌（东移避让岗亭挑檐）
      const tPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 6), curbMat);
      tPole.position.set(-5.2, 1.6, 2.2);
      gGroup.add(tPole);
      for (let ti = 0; ti < 3; ti += 1) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 12), ti === 1 ? bWhiteMat : bRedMat);
        disc.rotation.x = Math.PI * 0.5;
        disc.position.set(-5.2, 2.15 + ti * 0.56, 2.24);
        gGroup.add(disc);
      }

      // 5) 东传达室（local x ∈ [-33.5, -11.5]，两段 22m 长体量 + 西端圆弧红瓦挑檐柱廊 + 蓝色人脸闸机 + 屋顶空调机组）
      if (!blHhcNorth) {
        const eBody = new THREE.Mesh(new THREE.BoxGeometry(19.6, 3.7, 5.4), warmWallMat);
        eBody.position.set(-23.6, 1.85, -0.6); eBody.castShadow = true; eBody.receiveShadow = true;
        const eDarkRoof = new THREE.Mesh(new THREE.BoxGeometry(20.0, 0.26, 5.8), darkRoofMat);
        eDarkRoof.position.set(-23.6, 3.82, -0.6);
        const eEave = new THREE.Mesh(new THREE.BoxGeometry(20.8, 0.44, 7.0), redRoofMat);
        eEave.position.set(-23.6, 3.65, -0.6); eEave.castShadow = true;
        const eArc = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 0.44, 16, 1, false, 0, Math.PI), redRoofMat);
        eArc.position.set(-13.8, 3.66, -0.6); eArc.castShadow = true;
        const eArcWin = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 2.3, 14, 1, false, 0, Math.PI), darkGlassMat);
        eArcWin.position.set(-13.8, 1.95, -0.6);
        const eCol = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 3.5, 12), warmWallMat);
        eCol.position.set(-11.8, 1.75, 0.6); eCol.castShadow = true;
        gGroup.add(eBody, eDarkRoof, eEave, eArc, eArcWin, eCol);
      }
      for (let wi = 0; wi < 4; wi += 1) {
        if (!blHhcNorth) {
          const ew = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.5), darkGlassMat);
          ew.position.set(-17.6 - wi * 4.2, 2.0, 2.12);
          gGroup.add(ew);
        }
        const ac = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.6), acMat);
        ac.position.set(-24.0 - wi * 2.2, 4.25, -0.8);
        gGroup.add(ac);
      }
      // 蓝色人脸识别闸机通道（东传达室西端门廊下）
      for (const tx of [-12.8, -11.9, -11.0]) {
        const ts = new THREE.Mesh(new THREE.BoxGeometry(0.20, 1.02, 1.1), blueGateMat);
        ts.position.set(tx, 0.51, -2.2);
        gGroup.add(ts);
      }
    } else if (gate.类型 === 'plaza_sign_gate') {
      // === 敞开式现代景墙/石碑/门廊传达室校门（严格对照 6 校区 360° 全景图一门一策精修，合批小件严控 DrawCall） ===
      const styleMode = gate.门房样式 || 'sloped_canopy';
      const dir = gate.镜像 ? -1 : 1;
      const driveW = Math.max(12, Math.min(20, w * 0.54));
      const boothMat = new THREE.MeshStandardMaterial({ color: gate.门房材质色 || '#dcd6ca', roughness: 0.78 });
      const metalMat = new THREE.MeshStandardMaterial({ color: '#b4bcc2', roughness: 0.35, metalness: 0.55 });
      const isBlackWall = gate.景墙材质 === 'black';
      const signWallMat = new THREE.MeshStandardMaterial({
        map: getGraniteTexture(isBlackWall ? 'black' : 'red'),
        color: gate.景墙色 || (isBlackWall ? '#24282e' : '#6c3a32'),
        roughness: isBlackWall ? 0.28 : 0.58,
        metalness: isBlackWall ? 0.14 : 0.06,
      });
      const redTrimMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#9c4b40', roughness: 0.72 }), { minUp: 0.40, maxUp: 0.80, strength: 0.92 });
      const darkTrimMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#384048', roughness: 0.55, metalness: 0.22 }), { minUp: 0.45, maxUp: 0.84, strength: 0.92 });
      const ironMat = new THREE.MeshStandardMaterial({ color: '#39434b', roughness: 0.5, metalness: 0.5 });
      const hedgeMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#3f7240', roughness: 0.92 }), { minUp: 0.35, maxUp: 0.78, strength: 0.90 });
      const flowerMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#c43b3b', roughness: 0.86 }), { minUp: 0.35, maxUp: 0.78, strength: 0.90 });

      const bx = -dir * (driveW * 0.5 + 3.8);
      const bW = 7.2;
      const bD = 4.4;
      const bH = 3.6;

      if (styleMode === 'twin_stone_boulder') {
        // 扬子津东南大门/西南大门（严格对照 47_扬子津校区南门_360.jpg）：
        // 双侧浅灰干挂石材平顶门卫室 + 水平外挑雨棚 + 侧墙竖向窄条镂空窗洞 + 天然灰褐巨石校名碑 + 石球路障
        // Batch 5：GLB 升级为纪念性石构柱廊门架+镂空石格屏+精细门房与景石石体；绿篱、金字校名、石球留 JS
        if (!blGate) {
          const stoneBoothGeos = [];
          const canopyGeos = [];
          for (const side of [-1, 1]) {
            const sxPos = side * (driveW * 0.5 + 4.2);
            const bodyG = new THREE.BoxGeometry(6.8, 3.6, 4.4);
            bodyG.translate(sxPos, 1.8, -0.8);
            stoneBoothGeos.push(bodyG);
            const canG = new THREE.BoxGeometry(8.2, 0.44, 6.0);
            canG.translate(sxPos - side * 0.4, 3.82, -0.4);
            canopyGeos.push(canG);
            const colG = new THREE.BoxGeometry(0.55, 3.6, 0.55);
            colG.translate(sxPos - side * 3.6, 1.8, 1.8);
            stoneBoothGeos.push(colG);
            const frontWin = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.65), darkGlassMat);
            frontWin.position.set(sxPos, 1.95, 1.43);
            gGroup.add(frontWin);
            for (const slz of [-1.8, -0.8, 0.2]) {
              const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 2.2), darkGlassMat);
              slit.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
              slit.position.set(sxPos - side * 3.43, 1.9, slz);
              gGroup.add(slit);
            }
          }
          const boothsMesh = new THREE.Mesh(mergeSimpleGeometries(stoneBoothGeos), graniteMat);
          boothsMesh.castShadow = true;
          boothsMesh.receiveShadow = true;
          const canMesh = new THREE.Mesh(mergeSimpleGeometries(canopyGeos), graniteTrimMat);
          canMesh.castShadow = true;
          gGroup.add(boothsMesh, canMesh);
        }

        const rockX = blGate ? 12.6 : dir * (driveW * 0.5 + 3.2);
        if (!blGate) {
          const rockGeo = new THREE.DodecahedronGeometry(2.35, 1);
          const rp = rockGeo.attributes.position;
          for (let vi = 0; vi < rp.count; vi += 1) {
            const vx = rp.getX(vi);
            const vy = rp.getY(vi);
            const vz = rp.getZ(vi);
            const wave = 1 + 0.08 * Math.sin(vx * 2.1 + vy * 1.7) + 0.06 * Math.cos(vz * 2.5);
            rp.setXYZ(vi, vx * 1.68 * wave, Math.max(-0.85, vy * 0.88 * wave), vz * 0.72 * wave);
          }
          rockGeo.computeVertexNormals();
          const boulderMat = new THREE.MeshStandardMaterial({
            map: getGraniteTexture('taupe'),
            color: '#b9b09e',
            bumpMap: stoneBump,
            bumpScale: 0.08,
            roughness: 0.86,
          });
          const boulder = new THREE.Mesh(rockGeo, boulderMat);
          boulder.position.set(rockX, 1.32, 3.2);
          boulder.castShadow = true;
          boulder.receiveShadow = true;
          gGroup.add(boulder);
          pickMesh = boulder;
        }
        const hedgeBed = new THREE.Mesh(new THREE.BoxGeometry(blGate ? 9.6 : 8.8, 0.52, blGate ? 3.6 : 2.4), hedgeMat);
        hedgeBed.position.set(rockX, 0.26, blGate ? 7.3 : 3.2);
        gGroup.add(hedgeBed);

        const rawRockTitle = (gate.题字 || '扬州大学').trim();
        const rockTitle = rawRockTitle === '扬州大学' ? '揚州大學' : rawRockTitle;
        const goldRockTex = getSignTexture(rockTitle, 'gate_gold_relief');
        const goldRockMat = new THREE.MeshStandardMaterial({
          map: goldRockTex,
          alphaTest: 0.42,
          roughness: 0.30,
          metalness: 0.28,
          emissive: '#3d2906',
          emissiveIntensity: 0.22,
        });
        const rockSign = new THREE.Mesh(new THREE.PlaneGeometry(5.6, blGate ? 1.35 : 1.45), goldRockMat);
        rockSign.position.set(rockX, blGate ? 1.16 : 1.52, blGate ? 9.06 : 5.02);
        gGroup.add(rockSign);

        // 广场边缘石球路障（合批为 1 个 DrawCall）
        const ballGeos = [];
        for (let bi = -3; bi <= 3; bi += 1) {
          if (Math.abs(bi) <= 1) continue;
          const bg = new THREE.SphereGeometry(0.32, 8, 6);
          bg.translate(bi * 2.6, 0.32, 4.6);
          ballGeos.push(bg);
        }
        gGroup.add(new THREE.Mesh(mergeSimpleGeometries(ballGeos), graniteTrimMat));
      } else if (styleMode === 'yzj_sw_brick') {
        // 扬子津 002西南大门（严格对照 002西南大门传达室.jpg：对称双侧暖红砖传达室+白色平顶外挑雨棚+居中深酒红褐独立校名景墙+双侧电动伸缩门）
        const brickBoothMat = new THREE.MeshStandardMaterial({ color: '#944e42', roughness: 0.82 });
        const whiteCanMat = new THREE.MeshStandardMaterial({ color: '#e2e4df', roughness: 0.72 });
        const maroonWallMat = new THREE.MeshStandardMaterial({ color: '#80413a', roughness: 0.66 });
        const yellowLineMat = new THREE.MeshStandardMaterial({ color: '#d4aa32', roughness: 0.82 });
        const colGeos = [];
        const slideGeos = [];

        // 正中央深酒红褐独立校名景墙（JS 保留题字 outerPlaque；景墙石体与门房/柱廊在 GLB）
        if (!blGate) {
          const wallPlinth = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.36, 1.05), graniteTrimMat);
          wallPlinth.position.set(0, 0.18, 0.2);
          const swSignWall = new THREE.Mesh(new THREE.BoxGeometry(10.4, 2.5, 0.72), maroonWallMat);
          swSignWall.position.set(0, 1.61, 0.2);
          swSignWall.castShadow = true;
          swSignWall.receiveShadow = true;
          gGroup.add(wallPlinth, swSignWall);
          pickMesh = swSignWall;
        }
        const swSignTex = getSignTexture(`${gate.题字 || '扬州大学'}|${gate.副标题 || '扬子津校区'}`, 'sign_wall_maroon');
        const swSignMat = new THREE.MeshStandardMaterial({ map: swSignTex, roughness: 0.38 });
        const outerPlaque = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 1.95), swSignMat);
        outerPlaque.position.set(0, 1.62, 0.59);
        gGroup.add(outerPlaque);

        for (const side of [-1, 1]) {
          if (!blGate) {
            const bxSide = side * 17.6;
            const swBooth = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.4, 4.4), brickBoothMat);
            swBooth.position.set(bxSide, 1.7, -0.4);
            swBooth.castShadow = true;
            swBooth.receiveShadow = true;
            gGroup.add(swBooth);
            for (const faceDir of [-1, 1]) {
              const winFrame = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.7, 0.26), whiteCanMat);
              winFrame.position.set(bxSide, 1.9, -0.4 + faceDir * 2.16);
              const swWin = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 1.35), darkGlassMat);
              swWin.position.set(bxSide, 1.9, -0.4 + faceDir * 2.31);
              if (faceDir < 0) swWin.rotation.y = Math.PI;
              gGroup.add(winFrame, swWin);
            }
            const swCanopy = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.34, 6.8), whiteCanMat);
            swCanopy.position.set(bxSide - side * 1.3, 3.57, -0.3);
            swCanopy.castShadow = true;
            const swLip = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.14, 7.0), whiteCanMat);
            swLip.position.set(bxSide - side * 1.3, 3.81, -0.3);
            gGroup.add(swCanopy, swLip);
            for (const pz of [-1.7, 1.3]) {
              const cg = new THREE.CylinderGeometry(0.19, 0.21, 3.4, 10);
              cg.translate(bxSide - side * 4.8, 1.7, pz);
              colGeos.push(cg);
            }
          }

          // 紧靠中央景墙两侧收敛停靠的黑色菱格电动伸缩门（保留在 JS，维护进出车道秩序）
          const gCenter = side * 7.0;
          const gW = 3.2;
          const topG = new THREE.BoxGeometry(gW, 0.08, 0.10);
          topG.translate(gCenter, 1.32, 0.2);
          const botG = new THREE.BoxGeometry(gW, 0.10, 0.12);
          botG.translate(gCenter, 0.18, 0.2);
          slideGeos.push(topG, botG);
          for (let si = 0; si <= 6; si += 1) {
            const px = gCenter - gW * 0.5 + (si / 6) * gW;
            const postG = new THREE.BoxGeometry(0.06, 1.18, 0.06);
            postG.translate(px, 0.74, 0.2);
            slideGeos.push(postG);
            if (si < 6) {
              const cxMid = px + (gW / 12);
              const d1 = new THREE.BoxGeometry(0.04, 1.15, 0.04);
              d1.rotateZ(0.45);
              d1.translate(cxMid, 0.75, 0.2);
              const d2 = new THREE.BoxGeometry(0.04, 1.15, 0.04);
              d2.rotateZ(-0.45);
              d2.translate(cxMid, 0.75, 0.2);
              slideGeos.push(d1, d2);
            }
          }

          const laneLine = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 17.5).rotateX(-Math.PI * 0.5), yellowLineMat);
          laneLine.position.set(side * 9.1, 0.150, 2.2);
          gGroup.add(laneLine);

          if (!blGate) {
            for (let wi = 0; wi < 5; wi += 1) {
              const wx = side * (21.2 + wi * 3.4);
              const wz = -1.0 - wi * wi * 0.58;
              const wp = new THREE.BoxGeometry(0.56, 3.8, 0.56);
              wp.translate(wx, 1.9, wz);
              colGeos.push(wp);
              if (wi < 4) {
                const nx = side * (21.2 + (wi + 1) * 3.4);
                const nz = -1.0 - (wi + 1) * (wi + 1) * 0.58;
                const segL = Math.hypot(nx - wx, nz - wz);
                const segR = Math.atan2(nx - wx, nz - wz);
                const beam = new THREE.BoxGeometry(1.35, 0.58, segL + 0.35);
                beam.rotateY(segR);
                beam.translate((wx + nx) * 0.5, 3.82, (wz + nz) * 0.5);
                colGeos.push(beam);
              }
            }
          }
        }
        if (!blGate) gGroup.add(new THREE.Mesh(mergeSimpleGeometries(colGeos), whiteCanMat));
        gGroup.add(new THREE.Mesh(mergeSimpleGeometries(slideGeos), ironMat));

        // 统一连续深色沥青入口广场（y=0.145 高于 primary_campus 0.124 覆盖穿墙中心虚线，低于华扬西路 0.152 无缝接驳）
        const gateApron = new THREE.Mesh(
          new THREE.PlaneGeometry(46.0, 34.0).rotateX(-Math.PI * 0.5),
          new THREE.MeshStandardMaterial({ color: '#474d54', roughness: 0.90 })
        );
        gateApron.position.set(0, 0.145, 3.0);
        gateApron.receiveShadow = true;
        gGroup.add(gateApron);
      } else {
        // 标准门卫主体（Batch 5 GLB 接管门房石体与窗体时跳过）
        if (!blGate) {
          const booth = new THREE.Mesh(new THREE.BoxGeometry(bW, bH, bD), boothMat);
          booth.position.set(bx, bH / 2, -0.8);
          booth.castShadow = true;
          booth.receiveShadow = true;
          gGroup.add(booth);

          const boothWin = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.55), darkGlassMat);
          boothWin.position.set(bx, 1.95, bD * 0.5 - 0.77);
          gGroup.add(boothWin);
        }

        if (styleMode === 'west_black_wall') {
          // 扬子津西门（严格对照 48_扬子津校区西门_360.jpg）：粉红褐石材平顶传达室 + 蓝底白字门头标牌 + 沿路石球路障
          // Batch 6：GLB 接管门房体、宽大挑檐与黑石校名墙；动态蓝牌 headSign（距挑檐前表面 2.15 净距 3cm）与门前石球留 JS
          if (!blGate) {
            const flatTop = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.9, 0.38, bD + 1.1), graniteTrimMat);
            flatTop.position.set(bx, bH + 0.19, -0.6);
            flatTop.castShadow = true;
            gGroup.add(flatTop);
          }
          const headSignTex = getSignTexture(gate.门头标牌 || '扬子津校区西门', 'dorm_blue_plaque');
          const headSign = new THREE.Mesh(
            new THREE.PlaneGeometry(5.4, 0.68),
            new THREE.MeshStandardMaterial({ map: headSignTex, roughness: 0.36 })
          );
          headSign.position.set(bx, bH + 0.22, bD * 0.5 - 0.02);
          headSign.userData.noMerge = true; // 动态蓝底门头标牌独立绘制且防止验收探针当标签摘离
          gGroup.add(headSign);
          const ballGeos = [];
          if (blGate) {
            // Batch 6 GLB 模式：车道（x∈[-3,4]）外侧两边路缘各 4 颗圆形石球路障，不占道不挡伸缩门
            for (const bxBall of [-14.0, -11.5, -9.0, -6.5, 8.0, 10.5, 13.0, 15.5]) {
              const bg = new THREE.SphereGeometry(0.28, 10, 8);
              bg.translate(bxBall, 0.28, 4.2);
              ballGeos.push(bg);
            }
            // 门洞银灰伸缩格栅门（对照 48_西门_360.jpg / 028西门传达室.jpg / 街景：位于黑石校名墙内端 -6.5 与门廊左柱内缘 5.99 之间）
            const retGeos = [];
            const rTop = new THREE.BoxGeometry(12.2, 0.07, 0.08); rTop.translate(-0.25, 1.48, -0.2); retGeos.push(rTop);
            const rBot = new THREE.BoxGeometry(12.2, 0.06, 0.08); rBot.translate(-0.25, 0.12, -0.2); retGeos.push(rBot);
            for (let ri = 0; ri <= 27; ri += 1) {
              const rp = new THREE.BoxGeometry(0.04, 1.42, 0.05);
              rp.translate(-6.35 + (ri / 27) * 12.2, 0.78, -0.2);
              retGeos.push(rp);
            }
            const mBox = new THREE.BoxGeometry(0.36, 1.52, 0.34); mBox.translate(-5.95, 0.76, -0.2); retGeos.push(mBox);
            const retMesh = new THREE.Mesh(mergeSimpleGeometries(retGeos), metalMat);
            retMesh.castShadow = true;
            gGroup.add(retMesh);
          } else {
            for (let bi = -2; bi <= 2; bi += 1) {
              const bg = new THREE.SphereGeometry(0.3, 8, 6);
              bg.translate(bx + bi * 1.65, 0.3, 2.35);
              ballGeos.push(bg);
            }
          }
          gGroup.add(new THREE.Mesh(mergeSimpleGeometries(ballGeos), graniteTrimMat));
        } else if (styleMode === 'sloped_canopy') {
          // 向前上方倾斜挑檐金属雨棚 + 两根银灰圆柱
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
          // 荷花池北门（严格对照 0_荷花池校区北门_360.jpg）：米灰传达室覆连续红瓦挑檐坡顶 + 粗壮米色圆柱拐角门廊 + 中央红顶亭式岗亭
          const hipGeo = new THREE.ConeGeometry(5.8, 1.75, 4);
          hipGeo.rotateY(Math.PI / 4);
          const hipRoof = new THREE.Mesh(hipGeo, redTrimMat);
          hipRoof.scale.set(1.25, 1, 0.82);
          hipRoof.position.set(bx + dir * 0.6, bH + 0.92, -0.5);
          hipRoof.castShadow = true;
          const colGeos = [];
          for (const pz of [-1.6, 1.4]) {
            const cg = new THREE.CylinderGeometry(0.32, 0.34, bH, 10);
            cg.translate(bx + dir * (bW * 0.5 + 0.75), bH * 0.5, pz);
            colGeos.push(cg);
          }
          const porchCols = new THREE.Mesh(mergeSimpleGeometries(colGeos), boothMat);
          porchCols.castShadow = true;
          const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.75, 2.2), whiteWallMat);
          kiosk.position.set(dir * 0.3, 1.38, -0.5);
          const kRoofGeo = new THREE.ConeGeometry(2.1, 0.95, 4);
          kRoofGeo.rotateY(Math.PI / 4);
          const kioskTop = new THREE.Mesh(kRoofGeo, redTrimMat);
          kioskTop.position.set(dir * 0.3, 3.22, -0.5);
          gGroup.add(hipRoof, porchCols, kiosk, kioskTop);
          // 荷花池北门：LED 欢迎屏 + 黑黄安全岛 + 双侧微抬起红白道闸（保留车道畅通）
          const ledMat = new THREE.MeshStandardMaterial({ map: getSignTexture('扬州大学 欢迎您', 'gate_led_scroll'), roughness: 0.35, emissive: '#e03a24', emissiveIntensity: 0.72 });
          for (const ls of [-1, 1]) {
            const ledP = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 0.48), ledMat);
            ledP.position.set(dir * 0.3, 2.52, -0.5 + ls * 1.13);
            if (ls < 0) ledP.rotation.y = Math.PI;
            gGroup.add(ledP);
          }
          const isl = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 5.2), new THREE.MeshStandardMaterial({ color: '#3b3c36', roughness: 0.85 }));
          isl.position.set(dir * 0.3, 0.11, -0.5);
          gGroup.add(isl);
          const bWhiteMat = getSharedEnvMat('gate_boom_white', () => new THREE.MeshStandardMaterial({ color: '#f2f4f6', roughness: 0.42 }));
          const bRedMat = getSharedEnvMat('gate_boom_red', () => new THREE.MeshStandardMaterial({ color: '#d02c28', roughness: 0.42 }));
          for (const bSide of [-1, 1]) {
            const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.98, 0.32), bRedMat);
            box.position.set(dir * 0.3 + bSide * 1.48, 0.49, 1.4);
            const armGrp = new THREE.Group();
            armGrp.position.set(dir * 0.3 + bSide * 1.48, 0.96, 1.4);
            armGrp.rotation.z = bSide * 1.05; // 抬起放行（+X 逆时针上抬，-X 顺时针上抬）
            for (let si = 0; si < 6; si += 1) {
              const seg = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.06), si % 2 === 0 ? bRedMat : bWhiteMat);
              seg.position.set(bSide * (0.34 + si * 0.68), 0, 0);
              armGrp.add(seg);
            }
            gGroup.add(box, armGrp);
          }
        } else if (styleMode === 'jyn_north_gate') {
          // 江阳路南校区北门（2019–2022 现况）：东侧(-X)斜坡顶浅灰石材门房 + 黄边岛深炭灰平顶岗亭/道闸 + 西侧(+X)校名墙与雪松林
          // Batch 5：斜坡屋顶/石材门房/方柱/深灰岗亭/红褐校名墙石体进 GLB；黄色岛体、红白道闸、题字牌与雪松林留 JS
          const island = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 6.0), getSharedEnvMat('jyn_ng_yellow', () => new THREE.MeshStandardMaterial({ color: '#d8a62a', roughness: 0.78 })));
          island.position.set(0, 0.11, -0.4);
          if (!blGate) {
            const slopeRoof = new THREE.Mesh(new THREE.BoxGeometry(bW + 1.8, 0.46, bD + 2.6), darkTrimMat);
            slopeRoof.position.set(bx + 0.1, bH + 0.55, -0.3);
            slopeRoof.rotation.x = -0.22;
            slopeRoof.castShadow = true;
            const stoneClad = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.14, bH, bD + 0.14), getSharedEnvMat('jyn_ng_stone', () => new THREE.MeshStandardMaterial({ color: '#c6c8ca', roughness: 0.72 })));
            stoneClad.position.set(bx, bH * 0.5, -0.8);
            const sideCol = new THREE.Mesh(new THREE.BoxGeometry(0.55, bH + 0.1, 0.55), graniteMat);
            sideCol.position.set(bx + bW * 0.5 + 1.0, (bH + 0.1) * 0.5, 1.3);
            const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.55, 2.0), darkTrimMat);
            kiosk.position.set(0, 1.32, -0.4);
            const kFlat = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.22, 2.5), darkTrimMat);
            kFlat.position.set(0, 2.7, -0.4);
            gGroup.add(slopeRoof, sideCol, kiosk, kFlat);
          }
          const bRedMat = getSharedEnvMat('gate_boom_red', () => new THREE.MeshStandardMaterial({ color: '#d02c28', roughness: 0.42 }));
          const bWhiteMat = getSharedEnvMat('gate_boom_white', () => new THREE.MeshStandardMaterial({ color: '#f2f4f6', roughness: 0.42 }));
          for (const side of [-1, 1]) {
            const cab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.94, 0.32), bRedMat);
            cab.position.set(side * 1.4, 0.47, 1.2);
            const armGrp = new THREE.Group();
            armGrp.position.set(side * 1.4, 0.92, 1.2);
            armGrp.rotation.z = side * 0.96;
            for (let si = 0; si < 5; si += 1) {
              const seg = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.06), si % 2 === 0 ? bRedMat : bWhiteMat);
              seg.position.set(side * (0.34 + si * 0.68), 0, 0);
              armGrp.add(seg);
            }
            gGroup.add(cab, armGrp);
          }
          // 西侧 (+X) 低矮深棕石材横向“揚州大學”校名墙（石体进 GLB） + 墙后 4 株常绿雪松林
          const wx = dir * (driveW * 0.5 + 4.4);
          let wallBody = null;
          if (!blGate) {
            wallBody = new THREE.Mesh(new THREE.BoxGeometry(8.8, 2.1, 0.68), signWallMat);
            wallBody.position.set(wx, 1.25, 0.4);
            wallBody.castShadow = true;
          }
          const signTex = getSignTexture(`${gate.题字 || '揚州大學'}|${gate.副标题 || ''}`, 'sign_wall_maroon');
          const signMat = applySignNightGlow(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 }), 0.68);
          for (const side of [-1, 1]) {
            const pl = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 1.65), signMat);
            pl.position.set(wx, 1.25, 0.4 + side * 0.37);
            if (side < 0) pl.rotation.y = Math.PI;
            gGroup.add(pl);
          }
          const ngBlCedar = getBlenderTreePartsSync('tree_cedar');
          const useBlNgCedar = Boolean(ngBlCedar?.trunkGeo && ngBlCedar?.crownGeo);
          const ngCedarTrunkGeo = useBlNgCedar ? ngBlCedar.trunkGeo : buildBranchTrunkGeometry({
            trunkH: 7.4, trunkR: 0.22, baseY: 0, branches: 8,
            branchStartY: 2.2, branchSpanY: 4.8, branchLen: 1.5,
            topRadiusRatio: 0.14, taperBranches: true, seed: 655,
          });
          const ngCedarCrownGeo = useBlNgCedar ? ngBlCedar.crownGeo : buildCedarCanopyCardsGeo(656);
          const ngCedarTrunkInst = new THREE.InstancedMesh(ngCedarTrunkGeo, getBarkMaterial('cedar', null, useBlNgCedar ? { vertexColors: true } : undefined), 4);
          const ngCedarCrownInst = new THREE.InstancedMesh(ngCedarCrownGeo, getHeroFoliageMaterial('cedar', { color: '#3b583a', deciduous: false }), 4);
          ngCedarTrunkInst.castShadow = true;
          ngCedarTrunkInst.frustumCulled = false;
          ngCedarCrownInst.castShadow = true;
          ngCedarCrownInst.receiveShadow = true;
          ngCedarCrownInst.frustumCulled = false;
          const ngCedarDummy = new THREE.Object3D();
          for (let ci = 0; ci < 4; ci += 1) {
            const cx = wx - 3.2 + ci * 2.15;
            const sc = 0.68 + (ci % 2) * 0.14;
            ngCedarDummy.position.set(cx, 0, -2.5);
            ngCedarDummy.rotation.set(0, ci * 1.3, 0);
            ngCedarDummy.scale.setScalar(sc);
            ngCedarDummy.updateMatrix();
            ngCedarTrunkInst.setMatrixAt(ci, ngCedarDummy.matrix);
            ngCedarCrownInst.setMatrixAt(ci, ngCedarDummy.matrix);
          }
          ngCedarTrunkInst.instanceMatrix.needsUpdate = true;
          ngCedarCrownInst.instanceMatrix.needsUpdate = true;
          gGroup.add(ngCedarTrunkInst, ngCedarCrownInst);
          if (wallBody) {
            pickMesh = wallBody;
            gGroup.add(wallBody);
          }
          gGroup.add(island);
        } else if (styleMode === 'jyb_north_2020') {
          // 江阳路北校区北门 2020s 现况（对照 BV1i_0000/0006）：西侧浅灰现代平顶门卫室 + 东侧古铜色校名墙 + 黄色隔离岛与抬起道闸 + 西延黑铁围栏与公交候车亭
          const greyBoothMat = getSharedEnvMat('jyb_ng_grey', () => new THREE.MeshStandardMaterial({ color: '#c4c8cc', roughness: 0.72 }));
          const bronzeWallMat = getSharedEnvMat('jyb_ng_bronze', () => new THREE.MeshStandardMaterial({ color: '#3b2d22', roughness: 0.45, metalness: 0.25 }));
          const yellowCurbMat = getSharedEnvMat('jyb_ng_yellow', () => new THREE.MeshStandardMaterial({ color: '#d8a62a', roughness: 0.78 }));
          const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(bW + 1.4, 0.46, bD + 1.8), greyBoothMat);
          roofSlab.position.set(bx, bH + 0.22, -0.3);
          roofSlab.castShadow = true;
          const glassRim = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.6, 0.28, bD + 0.8), darkGlassMat);
          glassRim.position.set(bx, bH + 0.52, -0.3);
          // 黄色窄安全岛与抬起红白道闸
          const island = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 6.2), yellowCurbMat);
          island.position.set(0, 0.11, -0.2);
          const bRedMat = getSharedEnvMat('gate_boom_red', () => new THREE.MeshStandardMaterial({ color: '#d02c28', roughness: 0.42 }));
          const bWhiteMat = getSharedEnvMat('gate_boom_white', () => new THREE.MeshStandardMaterial({ color: '#f2f4f6', roughness: 0.42 }));
          for (const side of [-1, 1]) {
            const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.94, 0.32), bRedMat);
            box.position.set(side * 0.85, 0.47, 1.2);
            const armGrp = new THREE.Group();
            armGrp.position.set(side * 0.85, 0.92, 1.2);
            armGrp.rotation.z = side * 0.98;
            for (let si = 0; si < 5; si += 1) {
              const seg = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.06), si % 2 === 0 ? bRedMat : bWhiteMat);
              seg.position.set(side * (0.34 + si * 0.68), 0, 0);
              armGrp.add(seg);
            }
            gGroup.add(box, armGrp);
          }
          // 西延黑色铁艺围栏与深灰坡顶公交候车亭（局部 +X 方向即世界西侧）
          const fenceGeos = [];
          const fX0 = bx + 5.8;
          const ft = new THREE.BoxGeometry(12.0, 0.08, 0.08); ft.translate(fX0, 1.85, 0.4); fenceGeos.push(ft);
          const fb = new THREE.BoxGeometry(12.0, 0.08, 0.08); fb.translate(fX0, 0.35, 0.4); fenceGeos.push(fb);
          for (let fi = -6; fi <= 6; fi += 1) {
            const fg = new THREE.BoxGeometry(0.06, 1.65, 0.06);
            fg.translate(fX0 + fi * 0.95, 1.1, 0.4);
            fenceGeos.push(fg);
          }
          // 候车亭（估算尺寸）
          const bsX = bx + 9.2;
          const bsRoof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 1.9), darkTrimMat);
          bsRoof.position.set(bsX, 2.55, 2.9);
          bsRoof.rotation.x = 0.14;
          const bsBack = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.8, 0.14), darkGlassMat);
          bsBack.position.set(bsX, 1.25, 2.15);
          for (const px of [-1.9, 1.9]) {
            const pg = new THREE.BoxGeometry(0.12, 2.5, 0.12);
            pg.translate(bsX + px, 1.25, 2.15);
            fenceGeos.push(pg);
          }
          if (!blGate) gGroup.add(roofSlab, glassRim);
          gGroup.add(island, bsRoof, bsBack, new THREE.Mesh(mergeSimpleGeometries(fenceGeos), ironMat));
          // 东侧深咖古铜色校名墙（局部 -X = dir * ...）
          const wx = dir * (driveW * 0.5 + 4.4);
          const wallBody = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.25, 0.65), bronzeWallMat);
          wallBody.position.set(wx, 1.35, 0.4);
          wallBody.castShadow = true;
          const signTex = getSignTexture(`${gate.题字 || '扬州大学'}|${gate.副标题 || '江阳路北校区'}`, 'jyb_north_bronze');
          const signMat = applySignNightGlow(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.36 }), 0.68);
          if (blGateKey === 'jyb_north_gate') {
            signMat.emissiveMap = signTex;
            signMat.emissive.set('#ffffff');
            signMat.emissiveIntensity = 0.40;
          }
          const spX = blGateKey === 'jyb_north_gate' ? 5.6 : wx;
          const spZ = blGateKey === 'jyb_north_gate' ? 3.2 : 0.4;
          for (const side of [-1, 1]) {
            const sp = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.82), signMat);
            sp.position.set(spX, 1.35, spZ + side * 0.35);
            if (side < 0) sp.rotation.y = Math.PI;
            gGroup.add(sp);
          }
          if (!blGate) {
            pickMesh = wallBody;
            gGroup.add(wallBody);
          }
        } else if (styleMode === 'colonnade_booth') {
          // 江阳北南门 / 扬子津东门：浅中灰干挂石材平顶门廊 + 厚实水平挑檐带深色凹槽饰条 + 方柱
          // Batch 5：江阳北南门 GLB 接管圆角柱廊/延伸门房/深灰岗亭/景墙石体；导视牌与题字牌留 JS
          const colGraniteMat = gate.南门精修2020
            ? getSharedEnvMat('jyb_sg_granite', () => new THREE.MeshStandardMaterial({ color: '#8c9298', roughness: 0.68 }))
            : graniteMat;
          if (!blGate) {
            const colParts = [];
            const fascia = new THREE.BoxGeometry(bW + 3.2, 0.72, bD + 2.2);
            fascia.translate(bx + dir * 0.9, bH + 0.36, -0.3);
            colParts.push(fascia);
            for (const pz of [-1.6, 1.3]) {
              const cp = new THREE.BoxGeometry(0.68, bH, 0.68);
              cp.translate(bx + dir * (bW * 0.5 + 1.55), bH * 0.5, pz);
              colParts.push(cp);
            }
            if (gate.南门精修2020) {
              const extX = bx - dir * 5.8;
              const extRoom = new THREE.BoxGeometry(6.8, 3.3, 4.0);
              extRoom.translate(extX, 1.65, -0.9);
              const extFascia = new THREE.BoxGeometry(7.6, 0.56, 4.8);
              extFascia.translate(extX, 3.55, -0.7);
              const bikeTop = new THREE.BoxGeometry(4.4, 0.52, 2.2);
              bikeTop.translate(bx - dir * 2.2, 3.85, 1.9);
              const bikePillar = new THREE.BoxGeometry(0.55, 3.8, 0.55);
              bikePillar.translate(bx - dir * 4.2, 1.9, 2.6);
              colParts.push(extRoom, extFascia, bikeTop, bikePillar);
            }
            if (gate.双侧门房) {
              const auxX = dir * (driveW * 0.5 + 3.6);
              const auxB = new THREE.BoxGeometry(5.6, 3.4, 3.8);
              auxB.translate(auxX, 1.7, -1.0);
              const auxR = new THREE.BoxGeometry(6.4, 0.52, 4.6);
              auxR.translate(auxX, 3.65, -1.0);
              colParts.push(auxB, auxR);
            }
            const colonnadeMesh = new THREE.Mesh(mergeSimpleGeometries(colParts), colGraniteMat);
            colonnadeMesh.castShadow = true;
            colonnadeMesh.receiveShadow = true;
            const grooveStrip = new THREE.Mesh(new THREE.BoxGeometry(bW + 3.26, 0.14, bD + 2.26), darkTrimMat);
            grooveStrip.position.set(bx + dir * 0.9, bH + 0.36, -0.3);
            gGroup.add(colonnadeMesh, grooveStrip);
          }
          if (gate.南门精修2020) {
            const extX = bx - dir * 5.8;
            const guideTex = getSignTexture('扬州大学江阳路北校区', 'dorm_blue_plaque');
            const guideSign = new THREE.Mesh(
              new THREE.PlaneGeometry(4.0, 0.54),
              applySignNightGlow(new THREE.MeshStandardMaterial({ map: guideTex, roughness: 0.38 }), 0.68)
            );
            if (blGate) guideSign.position.set(-18.0, 3.48, 2.96);
            else guideSign.position.set(extX - dir * 0.5, 3.55, 1.78);
            gGroup.add(guideSign);
          }
          if (gate.带深灰岗亭 && !blGate) {
            const kMat = gate.南门精修2020 ? getSharedEnvMat('jyb_sg_kiosk', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#34383d', roughness: 0.62 }), { minUp: 0.45, maxUp: 0.85, strength: 0.92 })) : darkTrimMat;
            const kx = gate.南门精修2020 ? dir * (driveW * 0.5 - 1.1) : 0;
            const kz = gate.南门精修2020 ? -2.2 : -1.2;
            const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.6, 2.0), kMat);
            kiosk.position.set(kx, 1.3, kz);
            if (gate.南门精修2020) {
              const kFlat = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.24, 2.55), kMat);
              kFlat.position.set(kx, 2.72, kz);
              gGroup.add(kiosk, kFlat);
            } else {
              const kCapGeo = new THREE.ConeGeometry(1.9, 0.65, 4);
              kCapGeo.rotateY(Math.PI / 4);
              const kCap = new THREE.Mesh(kCapGeo, darkTrimMat);
              kCap.position.set(kx, 2.92, kz);
              gGroup.add(kiosk, kCap);
            }
          }
          if (blGateKey === 'yangzijin_east_gate') {
            // Batch 6 扬子津东门车道两侧白色京式护栏 + 双车道黄箱红白横杆道闸（对照 030东门传达室.jpg / 46_东门_360.jpg）
            // 局部坐标严格避开 GLB 方柱（x=5.13, z=-1.6/1.3）与景墙（x∈[-17.23,-8.53]）
            const wRailMat = getSharedEnvMat('gate_white_rail', () => new THREE.MeshStandardMaterial({ color: '#eef2f5', roughness: 0.46, metalness: 0.20 }));
            const yCabMat = getSharedEnvMat('yzj_eg_yellow_cab', () => new THREE.MeshStandardMaterial({ color: '#d8a62a', roughness: 0.55 }));
            const wGeos = [];
            for (const rx of [-7.6, 3.9]) {
              for (const ry of [0.24, 0.84]) {
                const bar = new THREE.BoxGeometry(0.06, 0.06, 11.0);
                bar.translate(rx, ry, -0.5);
                wGeos.push(bar);
              }
              for (let pi = 0; pi <= 11; pi += 1) {
                const post = new THREE.BoxGeometry(0.06, 0.96, 0.06);
                post.translate(rx, 0.48, -6.0 + pi * 1.0);
                wGeos.push(post);
              }
            }
            gGroup.add(new THREE.Mesh(mergeSimpleGeometries(wGeos), wRailMat));
            const cabGeos = [];
            for (const bxC of [-6.9, 2.4]) {
              const cab = new THREE.BoxGeometry(0.34, 0.98, 0.34);
              cab.translate(bxC, 0.49, 3.0);
              cabGeos.push(cab);
            }
            gGroup.add(new THREE.Mesh(mergeSimpleGeometries(cabGeos), yCabMat));
            const capGeos = [];
            for (const bxC of [-6.9, 2.4]) {
              const cap = new THREE.BoxGeometry(0.36, 0.07, 0.36);
              cap.translate(bxC, 1.01, 3.0);
              capGeos.push(cap);
            }
            gGroup.add(new THREE.Mesh(mergeSimpleGeometries(capGeos), darkTrimMat));
            const bRedGeos = [];
            const bWhtGeos = [];
            for (const a of [{ x0: -6.9, dir: 1, len: 4.3 }, { x0: 2.4, dir: -1, len: 4.1 }]) {
              const sl = a.len / 8;
              for (let si = 0; si < 8; si += 1) {
                const sg = new THREE.BoxGeometry(sl, 0.10, 0.06);
                sg.translate(a.x0 + a.dir * (si + 0.5) * sl, 0.92, 3.0);
                (si % 2 === 0 ? bRedGeos : bWhtGeos).push(sg);
              }
            }
            gGroup.add(
              new THREE.Mesh(mergeSimpleGeometries(bRedGeos), getSharedEnvMat('gate_boom_red', () => new THREE.MeshStandardMaterial({ color: '#d02c28', roughness: 0.42 }))),
              new THREE.Mesh(mergeSimpleGeometries(bWhtGeos), getSharedEnvMat('gate_boom_white', () => new THREE.MeshStandardMaterial({ color: '#f2f4f6', roughness: 0.42 })))
            );
            const midY = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.86, 0.16), yCabMat);
            midY.position.set(-2.15, 0.43, 3.0);
            const midB1 = new THREE.Mesh(new THREE.BoxGeometry(0.172, 0.10, 0.172), darkTrimMat);
            midB1.position.set(-2.15, 0.26, 3.0);
            const midB2 = midB1.clone();
            midB2.position.y = 0.56;
            gGroup.add(midY, midB1, midB2);
          }
        } else {
          // 经典平顶厚实门房 + 方形花岗岩门墩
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

        // 独立校名石碑景墙（jyb_north_2020 与 jyn_north_gate 已自带专属校名墙，跳过默认景墙）
        if (styleMode !== 'jyb_north_2020' && styleMode !== 'jyn_north_gate') {
        const sx = dir * (driveW * 0.5 + (styleMode === 'pier_booth' || styleMode === 'colonnade_booth' ? 6.4 : 4.6));
        const wallLen = styleMode === 'curved_booth' ? 9.4 : 8.2;
        if (!blGate) {
          const wallBase = new THREE.Mesh(new THREE.BoxGeometry(wallLen + 0.5, 0.44, 1.15), graniteTrimMat);
          wallBase.position.set(sx, 0.22, 0.6);
          const signWall = new THREE.Mesh(new THREE.BoxGeometry(wallLen, 2.45, 0.72), signWallMat);
          signWall.position.set(sx, 1.65, 0.6);
          signWall.castShadow = true;
          signWall.receiveShadow = true;
          gGroup.add(wallBase, signWall);
          pickMesh = signWall;
        }

        if (isBlackWall) {
          // 扬子津西门黑石校名墙顶部银灰金属饰条 + 墙前低矮绿篱（对照 48_扬子津校区西门_360.jpg）
          const topTrim = new THREE.Mesh(new THREE.BoxGeometry(wallLen + 0.08, 0.14, 0.78), metalMat);
          topTrim.position.set(sx, 2.94, 0.6);
          const hedge = new THREE.Mesh(new THREE.BoxGeometry(wallLen + 0.8, 0.45, 0.9), hedgeMat);
          hedge.position.set(sx, 0.22, 1.55);
          gGroup.add(topTrim, hedge);
        } else if (styleMode === 'curved_booth') {
          // 荷花池北门校名墙基环绕鲜红花坛（对照 0_荷花池校区北门_360.jpg）
          const bed = new THREE.Mesh(new THREE.BoxGeometry(wallLen + 1.4, 0.36, 2.1), flowerMat);
          bed.position.set(sx, 0.18, 0.6);
          gGroup.add(bed);
        } else if (blGate && styleMode === 'colonnade_booth') {
          // Batch 6 扬子津东门：红褐花岗岩景墙前低矮修剪绿篱（顶 0.42m 低于题字牌底 0.77m，前缘不遮牌）
          const hedge = new THREE.Mesh(new THREE.BoxGeometry(wallLen + 0.6, 0.42, 0.72), hedgeMat);
          hedge.position.set(sx, 0.21, 1.52);
          gGroup.add(hedge);
        }

        const labelStr = gate.副标题 ? `${gate.题字 || '扬州大学'}|${gate.副标题}` : (gate.题字 || '扬州大学');
        const wallSignTex = getSignTexture(labelStr, isBlackWall ? 'sign_wall_black' : 'sign_wall_maroon');
        const wallSignMat = applySignNightGlow(new THREE.MeshStandardMaterial({ map: wallSignTex, roughness: 0.38 }), 0.72);
        if (blGateKey === 'yangzijin_east_gate' || blGateKey === 'yangzijin_west_gate') {
          wallSignMat.emissiveMap = wallSignTex;
          wallSignMat.emissive.set('#ffffff');
          wallSignMat.emissiveIntensity = 0.42; // 朝北背阴面补偿日间字牌自发光，防止金字发暗
        }
        for (const side of [-1, 1]) {
          const plaque = new THREE.Mesh(new THREE.PlaneGeometry(wallLen - 0.7, 1.82), wallSignMat);
          plaque.position.set(sx, 1.68, 0.6 + side * 0.39);
          if (side < 0) plaque.rotation.y = Math.PI;
          gGroup.add(plaque);
        }
        }
      }

      // 敞开道路一侧收敛的黑色铁艺镂空伸缩门小段（透空竖杆，不阻挡中线通行；yzj_sw_brick 已内置双侧对称伸缩门）
      // Batch 6：扬子津东门/江阳北北门由专属白护栏/黄岛道闸与 GLB 门体接管，跳过车道中央通用黑栏避免与道闸交叉
      if (styleMode !== 'yzj_sw_brick' && !(blGate && (blGateKey === 'yangzijin_east_gate' || blGateKey === 'jyb_north_gate' || blGateKey === 'yangzijin_west_gate'))) {
        const gateFenceGeos = [];
        const fLen = driveW * 0.36;
        const fStart = dir * (driveW * 0.12);
        const topBar = new THREE.BoxGeometry(fLen, 0.08, 0.10);
        topBar.translate(fStart + dir * fLen * 0.5, 1.12, 0);
        const botBar = new THREE.BoxGeometry(fLen, 0.08, 0.10);
        botBar.translate(fStart + dir * fLen * 0.5, 0.22, 0);
        gateFenceGeos.push(topBar, botBar);
        const fCount = Math.max(4, Math.floor(fLen / 0.36));
        for (let fi = 0; fi <= fCount; fi += 1) {
          const bg = new THREE.BoxGeometry(0.05, 1.05, 0.05);
          bg.translate(fStart + dir * (fi / fCount) * fLen, 0.62, 0);
          gateFenceGeos.push(bg);
        }
        gGroup.add(new THREE.Mesh(mergeSimpleGeometries(gateFenceGeos), ironMat));
      }
    } else if (gate.类型 === 'twin_booth_gate') {
      // === 敞开式单/双侧门卫平房校门（对照 1_荷花池东门_360 / 31_文汇路南门_360 / 2_荷花池南门_360） ===
      const dir = gate.镜像 ? -1 : 1;
      const driveW = Math.max(10, Math.min(18, w * 0.58));
      const isRed = gate.屋顶色 === 'red';
      const roofMat = applyRoofSnow(new THREE.MeshStandardMaterial({ color: isRed ? '#a8473c' : '#cbd2d6', roughness: 0.72 }), { minUp: 0.40, maxUp: 0.80, strength: 0.92 });
      const greenEaveMat = new THREE.MeshStandardMaterial({ color: '#275c4a', roughness: 0.76 });
      const boothSides = gate.单侧 ? [-dir] : [-1, 1];

      for (const side of boothSides) {
        const bx = side * (driveW * 0.5 + (gate.东门精修 ? 4.4 : 3.4));
        const frieze = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.42, 4.4), (isRed && !gate.东门精修) ? greenEaveMat : graniteTrimMat);
        frieze.position.set(bx, 3.25, -0.4);
        if (!blGate) {
          const body = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.2, 4.2), whiteWallMat);
          body.position.set(bx, 1.6, -0.4);
          body.castShadow = true;
          body.receiveShadow = true;
          const win = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.35), darkGlassMat);
          win.position.set(bx, 1.75, 1.73);
          gGroup.add(body, win, frieze);
          if (side === boothSides[0]) pickMesh = body;
        } else if (isRed && !gate.东门精修) {
          // 文汇路南门：门房上深绿「中国邮政」式檐带保留 JS 原生材质
          gGroup.add(frieze);
        }
        if (gate.东门精修) {
          // 东门门房：GLB 含方柱与门廊梁；不锈钢栅栏 pRail 与北翼灰色卷帘门 shutter 留 JS
          const railMat = getSharedEnvMat('hhc_eg_rail', () => new THREE.MeshStandardMaterial({ color: '#c8d0d6', roughness: 0.35, metalness: 0.28 }));
          if (!blGate) {
            for (const px of [bx - 2.4, bx + 2.4]) {
              const pCol = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.1, 0.42), whiteWallMat);
              pCol.position.set(px, 1.55, 2.35);
              gGroup.add(pCol);
            }
          }
          const pRail = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.92, 0.08), railMat);
          pRail.position.set(bx, 0.56, 2.35);
          const shutter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 0.14), getSharedEnvMat('hhc_eg_shutter', () => new THREE.MeshStandardMaterial({ color: '#7a838c', roughness: 0.52, metalness: 0.26 })));
          shutter.position.set(bx + side * 2.94, 1.35, -0.6);
          shutter.rotation.y = Math.PI * 0.5;
          if (!blGate) {
            const pBeam = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.32, 1.55), graniteTrimMat);
            pBeam.position.set(bx, 3.18, 2.05);
            gGroup.add(pBeam);
          }
          gGroup.add(pRail, shutter);
        }

        if (!blGate) {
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
      }

      if (gate.带中亭) {
        if (!blGate) {
          const kiosk = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.7, 2.2), whiteWallMat);
          kiosk.position.set(0, 1.35, -0.5);
          const kRoofGeo = new THREE.ConeGeometry(1.9, 0.85, 4);
          kRoofGeo.rotateY(Math.PI / 4);
          const kRoof = new THREE.Mesh(kRoofGeo, roofMat);
          kRoof.position.set(0, 3.12, -0.5);
          gGroup.add(kiosk, kRoof);
        }
        if (!gate.文汇南门精修) {
          const barGeos = [];
          for (const side of [-1, 1]) {
            const boxG = new THREE.BoxGeometry(0.32, 0.95, 0.32);
            boxG.translate(side * 1.45, 0.48, 0.4);
            barGeos.push(boxG);
            const armG = new THREE.BoxGeometry(3.4, 0.1, 0.08);
            armG.rotateZ(side * 0.42);
            armG.translate(side * 3.0, 1.52, 0.4);
            barGeos.push(armG);
          }
          gGroup.add(new THREE.Mesh(mergeSimpleGeometries(barGeos), roofMat));
        }
      }

      if (gate.文汇南门精修) {
        // 文汇路南门精修（对照 31_文汇路校区南门_360.jpg & 003南门邮局.jpg）
        const wBarWhite = getSharedEnvMat('gate_boom_white', () => new THREE.MeshStandardMaterial({ color: '#f2f4f6', roughness: 0.42 }));
        const wBarRed = getSharedEnvMat('gate_boom_red', () => new THREE.MeshStandardMaterial({ color: '#d02c28', roughness: 0.42 }));
        // 中亭南向红色 LED 欢迎牌
        const led = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 0.62), new THREE.MeshStandardMaterial({ map: getSignTexture('扬州大学 欢迎您！来宾登记', 'whl_led_red'), roughness: 0.32 }));
        led.position.set(0, 2.38, 0.64);
        gGroup.add(led);
        // 双侧抬起红白条纹道闸（放行畅通）+ 中亭侧白铁艺护栏
        for (const side of [-1, 1]) {
          const cab = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.96, 0.34), wBarRed);
          cab.position.set(side * 1.55, 0.48, 0.35);
          const armGrp = new THREE.Group();
          armGrp.position.set(side * 1.55, 0.94, 0.35);
          armGrp.rotation.z = side * 0.95; // 向外斜上抬起
          for (let si = 0; si < 6; si += 1) {
            const seg = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.06), si % 2 === 0 ? wBarRed : wBarWhite);
            seg.position.set(side * (0.36 + si * 0.72), 0, 0);
            armGrp.add(seg);
          }
          gGroup.add(cab, armGrp);
          const rGeos = [];
          const rx0 = side * (driveW * 0.5 + 0.5);
          const rTop = new THREE.BoxGeometry(1.1, 0.07, 0.07);
          rTop.translate(rx0, 0.96, 1.35);
          rGeos.push(rTop);
          for (let ri = -1; ri <= 1; ri += 1) {
            const p = new THREE.BoxGeometry(0.06, 0.96, 0.06);
            p.translate(rx0 + ri * 0.48, 0.48, 1.35);
            rGeos.push(p);
          }
          gGroup.add(new THREE.Mesh(mergeSimpleGeometries(rGeos), wBarWhite));
        }
        // 东门房南檐“大学生邮路”绿底黄字条 + 东侧红圆筒邮筒
        const postBanner = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.56), new THREE.MeshStandardMaterial({ map: getSignTexture('大学生邮路', 'whl_post_green'), roughness: 0.42 }));
        postBanner.position.set(driveW * 0.5 + 3.4, 3.24, 1.84);
        const pb = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 1.35, 12), wBarRed);
        pb.position.set(driveW * 0.5 + 0.65, 0.68, 2.05);
        pb.castShadow = true;
        gGroup.add(postBanner, pb);
      }

      if (gate.球灯门柱) {
        // 荷花池东门白砖方墩（GLB 已含时跳过石墩）+ 柱顶暖黄球形灯具（发光球留 JS）
        const pierGeos = [];
        const lampGeos = [];
        for (const side of [-1, 1]) {
          const px = side * (driveW * 0.5 + 0.55);
          if (!blGate) {
            const pg = new THREE.BoxGeometry(1.3, 3.1, 1.3);
            pg.translate(px, 1.55, 0.8);
            pierGeos.push(pg);
          }
          const lg = new THREE.SphereGeometry(0.34, 10, 8);
          lg.translate(px, 3.42, 0.8);
          lampGeos.push(lg);
        }
        const lampMat = new THREE.MeshStandardMaterial({
          color: '#ffe29a',
          emissive: '#f5b841',
          emissiveIntensity: 0.45,
          roughness: 0.3,
        });
        if (!blGate) gGroup.add(new THREE.Mesh(mergeSimpleGeometries(pierGeos), whiteWallMat));
        gGroup.add(new THREE.Mesh(mergeSimpleGeometries(lampGeos), lampMat));
      }

      if (gate.东门精修) {
        // 荷花池东门（朝向度 -96 -> 垂直大学南路；东侧连续砖基黑铁围栏由 CAMPUS_BOUNDARY 统一生成，路口由“东门入口通道”直连大学南路）
        const sPierX = -(driveW * 0.5 + 0.55);
        const nPierX = (driveW * 0.5 + 0.55);
        const hBrass = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.72), new THREE.MeshStandardMaterial({ map: getSignTexture('揚州大學|荷花池校区', 'hhc_gate_brass_h'), roughness: 0.35, metalness: 0.28 }));
        hBrass.position.set(sPierX, 2.08, 1.48);
        const addrPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.56), new THREE.MeshStandardMaterial({ map: getSignTexture('大学南路 88', 'street_plate_blue'), roughness: 0.42 }));
        addrPlate.position.set(sPierX, 1.24, 1.48);
        const vBrass = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.98), new THREE.MeshStandardMaterial({ map: getSignTexture('揚州大學', 'vertical_gold'), roughness: 0.35, metalness: 0.28 }));
        vBrass.position.set(nPierX, 1.72, 1.48);
        gGroup.add(hBrass, addrPlate, vBrass);
      } else if (gate.南门精修) {
        // 荷花池南门（朝向度 0 -> local +X=东, -X=西, +Z=南外兴城东路, -Z=北校内；对照 020_南门.jpg & BV1ws_0330）：
        // 东侧传达室向北（-Z）延伸工行/建行自助银行（朝西 -X 面向车道开门），西侧素面红褐景墙（无字）+ 黑色伸缩门 + U形白护栏
        const boothX = driveW * 0.5 + 3.4; // +8.62
        let strip = null;
        let stripRoof = null;
        if (!blGate) {
          strip = new THREE.Mesh(new THREE.BoxGeometry(4.0, 3.2, 9.6), whiteWallMat);
          strip.position.set(boothX + 0.9, 1.6, -7.3); // 北延 z: -2.5..-12.1
          strip.castShadow = true; strip.receiveShadow = true;
          stripRoof = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.36, 10.0), roofMat);
          stripRoof.position.set(boothX + 0.9, 3.38, -7.3);
        }
        const atmWallX = boothX + 0.9 - 2.04; // 西立面 -X 朝车道（GLB 墙面精确位于 x=7.52）
        const icbcSign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.96), new THREE.MeshStandardMaterial({ map: getSignTexture('ICBC', 'gate_icbc_atm'), roughness: 0.38 }));
        icbcSign.rotation.y = -Math.PI * 0.5;
        icbcSign.position.set(blGate ? 7.46 : atmWallX, blGate ? 2.62 : 2.75, -5.0);
        const ccbSign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.96), new THREE.MeshStandardMaterial({ map: getSignTexture('CCB', 'gate_ccb_atm'), roughness: 0.38 }));
        ccbSign.rotation.y = -Math.PI * 0.5;
        ccbSign.position.set(blGate ? 7.46 : atmWallX, blGate ? 2.62 : 2.75, -9.7);
        const atmGlassL = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.8), darkGlassMat);
        atmGlassL.rotation.y = -Math.PI * 0.5;
        atmGlassL.position.set(blGate ? 7.49 : atmWallX + 0.01, blGate ? 1.15 : 1.25, -5.0);
        const atmGlassR = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.8), darkGlassMat);
        atmGlassR.rotation.y = -Math.PI * 0.5;
        atmGlassR.position.set(blGate ? 7.49 : atmWallX + 0.01, blGate ? 1.15 : 1.25, -9.7);
        // 东侧白砖传达室东南角挂校名铜牌与「兴城东路 22」蓝门牌
        const sBrass = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.72), new THREE.MeshStandardMaterial({ map: getSignTexture('揚州大學|荷花池校区', 'hhc_gate_brass_h'), roughness: 0.35, metalness: 0.26 }));
        sBrass.position.set(boothX + 1.5, 2.08, 1.74);
        const sAddr = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.56), new THREE.MeshStandardMaterial({ map: getSignTexture('兴城东路 22', 'street_plate_blue'), roughness: 0.42 }));
        sAddr.position.set(boothX + 1.5, 1.24, 1.74);

        // 西侧素面无字红褐色景墙（GLB 已含石体时跳过）+ 镂空白栅栏
        let westWall = null;
        let recessSlot = null;
        if (!blGate) {
          westWall = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.8, 0.72), new THREE.MeshStandardMaterial({ color: '#782c26', roughness: 0.65 }));
          westWall.position.set(-(driveW * 0.5 + 3.4), 1.4, 0.2);
          westWall.castShadow = true;
          recessSlot = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.4, 0.76), new THREE.MeshStandardMaterial({ color: '#2b2220', roughness: 0.85 }));
          recessSlot.position.set(-(driveW * 0.5 + 0.85), 1.4, 0.2);
        }
        const westCurb = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.75, 0.48), whiteWallMat);
        westCurb.position.set(-(driveW * 0.5 + 10.4), 0.375, 0.2);
        const wWhiteMat = getSharedEnvMat('gate_white_rail', () => new THREE.MeshStandardMaterial({ color: '#eceff2', roughness: 0.48, metalness: 0.25 }));
        const wRailGeos = [];
        for (const ry of [0.85, 1.95]) {
          const r = new THREE.BoxGeometry(8.5, 0.06, 0.06);
          r.translate(-(driveW * 0.5 + 10.4), ry, 0.2);
          wRailGeos.push(r);
        }
        for (let fi = 0; fi <= 20; fi += 1) {
          const bar = new THREE.BoxGeometry(0.05, 1.18, 0.05);
          bar.translate(-(driveW * 0.5 + 6.4 + fi * 0.40), 1.40, 0.2);
          wRailGeos.push(bar);
        }
        // 西侧人行口两列白色 U 形护栏（收紧贴靠西缘，远离车道中线）
        for (const ux of [-(driveW * 0.5 - 0.55), -(driveW * 0.5 - 1.45)]) {
          const uTop = new THREE.BoxGeometry(0.08, 0.08, 1.5); uTop.translate(ux, 0.92, 0.4); wRailGeos.push(uTop);
          for (const uz of [-0.30, 1.10]) {
            const uLeg = new THREE.BoxGeometry(0.08, 0.92, 0.08); uLeg.translate(ux, 0.46, uz); wRailGeos.push(uLeg);
          }
        }
        const westRail = new THREE.Mesh(mergeSimpleGeometries(wRailGeos), wWhiteMat);
        // 宽幅黑色铁艺伸缩门（紧贴东侧传达室墙边，带地轨）
        const sIronMat = getSharedEnvMat('gate_iron', () => new THREE.MeshStandardMaterial({ color: '#2b3238', roughness: 0.45, metalness: 0.65 }));
        const retractGeos = [];
        for (const ry of [0.22, 1.18]) {
          const rb = new THREE.BoxGeometry(4.2, 0.08, 0.14); rb.translate(driveW * 0.5 + 0.1, ry, 0.2); retractGeos.push(rb);
        }
        for (let i = 0; i <= 10; i += 1) {
          const bar = new THREE.BoxGeometry(0.05, 1.05, 0.08); bar.translate(driveW * 0.5 - 2.0 + i * 0.42, 0.70, 0.2); retractGeos.push(bar);
        }
        const retractGate = new THREE.Mesh(mergeSimpleGeometries(retractGeos), sIronMat);

        // 门内中央安全岛 + 抬起红白道闸 + 3 枚叠排圆形禁令牌 + 蓝竖绕行牌
        const sIsl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 3.6), new THREE.MeshStandardMaterial({ color: '#3b3c36', roughness: 0.85 }));
        sIsl.position.set(0, 0.11, -3.6);
        const bWhiteMat = getSharedEnvMat('gate_boom_white', () => new THREE.MeshStandardMaterial({ color: '#f2f4f6', roughness: 0.42 }));
        const bRedMat = getSharedEnvMat('gate_boom_red', () => new THREE.MeshStandardMaterial({ color: '#d02c28', roughness: 0.42 }));
        const sBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.96, 0.32), bRedMat);
        sBox.position.set(0, 0.48, -2.5);
        const sArmGrp = new THREE.Group();
        sArmGrp.position.set(0, 0.94, -2.5);
        sArmGrp.rotation.z = 1.12;
        for (let si = 0; si < 6; si += 1) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.06), si % 2 === 0 ? bRedMat : bWhiteMat);
          seg.position.set(0.34 + si * 0.68, 0, 0);
          sArmGrp.add(seg);
        }
        const detourPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.8, 8), new THREE.MeshStandardMaterial({ color: '#b8c0c8', metalness: 0.28, roughness: 0.35 }));
        detourPole.position.set(0, 1.9, -4.6);
        const detourSign = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 1.68), new THREE.MeshStandardMaterial({ map: getSignTexture('绕行北门', 'hhc_sign_detour_vert'), roughness: 0.42 }));
        detourSign.position.set(0, 2.08, -4.53);
        for (let ti = 0; ti < 3; ti += 1) {
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 12), ti === 1 ? bWhiteMat : bRedMat);
          disc.rotation.x = Math.PI * 0.5;
          disc.position.set(0, 3.16 + ti * 0.52, -4.53);
          gGroup.add(disc);
        }
        if (!blGate) gGroup.add(strip, stripRoof, westWall, recessSlot);
        gGroup.add(icbcSign, ccbSign, atmGlassL, atmGlassR, sBrass, sAddr, westCurb, westRail, retractGate, sIsl, sBox, sArmGrp, detourPole, detourSign);
        if (blGate) {
          // GLB 西墙端部白砖门柱（位于 -(driveW*0.5+1.4), z=0.2，前面 z=0.75 / 背面 z=-0.35）配竖向校名金牌
          const pPierX = -(driveW * 0.5 + 1.4);
          const pPierTex = getSignTexture(gate.题字 || '扬州大学', 'vertical_gold');
          const pPierMat = new THREE.MeshStandardMaterial({ map: pPierTex, roughness: 0.38 });
          for (const pSide of [-1, 1]) {
            const pPlq = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 2.45), pPierMat);
            pPlq.position.set(pPierX, 1.75, 0.2 + pSide * 0.58);
            if (pSide < 0) pPlq.rotation.y = Math.PI;
            gGroup.add(pPlq);
          }
        }
      } else if (gate.带碑柱 || gate.单侧) {
        const px = dir * (driveW * 0.5 + 1.4);
        if (!blGate) {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.4, 1.1), whiteWallMat);
          pillar.position.set(px, 1.7, 0.2);
          pillar.castShadow = true;
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), graniteTrimMat);
          cap.position.set(px, 3.7, 0.2);
          gGroup.add(pillar, cap);
          if (!pickMesh) pickMesh = pillar;
        }

        const signTex = getSignTexture(gate.题字 || '扬州大学', 'vertical_gold');
        const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 });
        if (blGateKey === 'wenhuilu_side_gate') {
          signMat.emissiveMap = signTex;
          signMat.emissive.set('#ffffff');
          signMat.emissiveIntensity = 0.34; // 文昌北门朝北向竖金牌背阴补偿
        }
        for (const side of [-1, 1]) {
          const plq = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 2.45), signMat);
          plq.position.set(px, 1.75, 0.2 + side * 0.58);
          if (side < 0) plq.rotation.y = Math.PI;
          gGroup.add(plq);
        }
      }
    } else if (gate.类型 === 'shouxi_west1_gate') {
      // === 瘦西湖 西一门（无横梁敞开现代广场门：左浅冷灰花岗岩平顶传达室+斜玻璃雨篷，右浅灰石材鎏金“揚州大學”景墙+绿篱，弧形石球与银色伸缩门）===
      const coldStoneMat = getSharedEnvMat('sx_w1_stone', () => new THREE.MeshStandardMaterial({
        map: getSmoothPanelTexture('#cfd3d7', '#9ca2a8', { cols: 4, rows: 3 }), roughness: 0.74,
      }));
      const darkRevealMat = getSharedEnvMat('sx_w1_reveal', () => new THREE.MeshStandardMaterial({ color: '#3b4046', roughness: 0.80 }));
      const ironMat = getSharedEnvMat('gate_iron', () => new THREE.MeshStandardMaterial({ color: '#2b3238', roughness: 0.45, metalness: 0.65 }));
      const silverGateMat = getSharedEnvMat('sx_w1_silver', () => new THREE.MeshStandardMaterial({ color: '#c4cad0', roughness: 0.34, metalness: 0.72 }));
      const glassCanopyMat = getSharedEnvMat('sx_w1_canopy', () => new THREE.MeshPhysicalMaterial({
        color: '#a8ccd8', roughness: 0.12, metalness: 0.16, transparent: true, opacity: 0.62, side: THREE.DoubleSide,
      }));
      const hedgeMat = getSharedEnvMat('sx_w1_hedge', () => new THREE.MeshStandardMaterial({ color: '#325a32', roughness: 0.90 }));

      // 左侧（西北 -X）干挂浅灰花岗岩平顶传达室 + 外挑方框檐口 + 斜玻璃人行雨篷
      const gh = new THREE.Mesh(new THREE.BoxGeometry(5.0, 4.2, 4.4), coldStoneMat);
      gh.position.set(-8.0, 2.1, -0.4);
      gh.castShadow = true; gh.receiveShadow = true;
      const ghEave = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.36, 5.2), coldStoneMat);
      ghEave.position.set(-7.1, 4.28, -0.2);
      const ghReveal = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.14, 5.3), darkRevealMat);
      ghReveal.position.set(-7.1, 4.08, -0.2);
      const ghWinMat = getSharedEnvMat('sx_w1_glass', () => new THREE.MeshStandardMaterial({
        map: getReflectiveWindowTexture('#4f6d82'), color: '#cfe4f0', roughness: 0.14, metalness: 0.36,
      }));
      const ghWin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 0.18), ghWinMat);
      ghWin.position.set(-7.8, 2.0, 1.82);
      const ghWinE = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 2.2), ghWinMat);
      ghWinE.position.set(-5.48, 2.0, -0.2);
      const pedCanopy = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 3.8), glassCanopyMat);
      pedCanopy.position.set(-4.3, 3.2, 0.4);
      pedCanopy.rotation.z = -0.08;
      // 雨篷外挑端细不锈钢支柱（消除外端悬空：柱顶抵雨篷下沿约 3.08m，位置避开闸机与车牌立柱）
      for (const czPost of [-1.1, 1.9]) {
        const canopyPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.08, 10), silverGateMat);
        canopyPost.position.set(-3.32, 1.54, czPost);
        canopyPost.castShadow = true;
        gGroup.add(canopyPost);
      }
      if (!blGate) {
        gGroup.add(gh, ghEave, ghReveal, ghWin, ghWinE);
        pickMesh = gh;
      }
      gGroup.add(pedCanopy);

      // 右侧（东南 +X）独立中浅灰花岗岩校名景墙（9.0m×2.1m）+ 高对比繁体鎏金“揚州大學” + 修剪绿篱
      const signWallMat = getSharedEnvMat('sx_w1_signstone', () => new THREE.MeshStandardMaterial({
        map: getSmoothPanelTexture('#9aa0a6', '#72787f', { cols: 4, rows: 2 }), roughness: 0.72,
      }));
      const swBase = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.36, 1.05), graniteTrimMat);
      swBase.position.set(10.0, 0.18, 0.2);
      const swWall = new THREE.Mesh(new THREE.BoxGeometry(9.0, 2.1, 0.65), signWallMat);
      swWall.position.set(10.0, 1.38, 0.2);
      swWall.castShadow = true; swWall.receiveShadow = true;
      const goldTex = getSignTexture('揚州大學', 'gate_gold_relief');
      const goldMat = new THREE.MeshStandardMaterial({ map: goldTex, alphaTest: blGate ? 0.24 : 0.45, roughness: 0.24, metalness: 0.32, emissive: '#4d3206', emissiveIntensity: 0.16 });
      const swSign = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.56), goldMat);
      swSign.position.set(10.0, 1.48, 0.56);
      const hedge = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.56, 0.78), hedgeMat);
      hedge.position.set(10.0, 0.28, 1.05);
      if (!blGate) gGroup.add(swBase, swWall);
      gGroup.add(swSign, hedge);

      // 左侧雨篷下行人闸机（2 座立柱式门禁，净宽 1.36m 通行）+ 双车道红白汽车起落杆道闸（7.9m 宽）+ 右后侧收拢银色伸缩门
      const w1BarWhiteMat = getSharedEnvMat('gate_barrier_white', () => new THREE.MeshStandardMaterial({ color: '#f2f2ef', roughness: 0.42 }));
      const w1BarRedMat = getSharedEnvMat('sx_w1_bar_red', () => new THREE.MeshStandardMaterial({ color: '#d62822', roughness: 0.42 }));
      const w1CabinetMat = getSharedEnvMat('sx_w1_cab', () => new THREE.MeshStandardMaterial({ color: '#dfe3e6', roughness: 0.48, metalness: 0.25 }));
      const w1LedBlueMat = getSharedEnvMat('sx_w1_led_blue', () => new THREE.MeshStandardMaterial({
        color: '#2b78c6', roughness: 0.32, emissive: '#174880', emissiveIntensity: 0.45,
      }));
      const w1CabGeos = [];
      const w1DarkGeos = [];
      const w1RedGeos = [];
      const w1WhiteGeos = [];
      const w1LedGeos = [];
      // 1) 行人闸机（置于左侧斜玻璃雨篷下方 x = -5.25, -3.95，与左侧车牌立柱/道闸机箱拉开净距确保清晰成对）
      for (const tx of [-5.25, -3.95]) {
        const pod = new THREE.BoxGeometry(0.24, 0.96, 1.10);
        pod.translate(tx, 0.48, 0.15);
        w1CabGeos.push(pod);
        const cap = new THREE.BoxGeometry(0.26, 0.10, 1.12);
        cap.translate(tx, 0.98, 0.15);
        w1LedGeos.push(cap);
      }
      // 2) 双车道红白汽车道闸机箱与水平挡杆（x = -3.05 与 +4.85，z = -0.25；每杆长 3.72m，中间留 0.46m 分隔）
      for (const cab of [
        { cx: -3.05, dir: 1 },
        { cx: 4.85, dir: -1 },
      ]) {
        const box = new THREE.BoxGeometry(0.36, 1.08, 0.34);
        box.translate(cab.cx, 0.54, -0.25);
        w1CabGeos.push(box);
        const plinth = new THREE.BoxGeometry(0.42, 0.08, 0.40);
        plinth.translate(cab.cx, 0.04, -0.25);
        w1DarkGeos.push(plinth);
        const topCap = new THREE.BoxGeometry(0.38, 0.09, 0.36);
        topCap.translate(cab.cx, 1.125, -0.25);
        w1RedGeos.push(topCap);
        const hub = new THREE.CylinderGeometry(0.11, 0.11, 0.09, 12);
        hub.rotateX(Math.PI / 2);
        hub.translate(cab.cx, 0.94, -0.05);
        w1DarkGeos.push(hub);
        const segLen = 3.72 / 8;
        for (let i = 0; i < 8; i += 1) {
          const sx = cab.cx + cab.dir * ((i + 0.5) * segLen);
          const seg = new THREE.BoxGeometry(segLen, 0.11, 0.06);
          seg.translate(sx, 0.94, -0.05);
          (i % 2 === 0 ? w1RedGeos : w1WhiteGeos).push(seg);
        }
        const bumper = new THREE.BoxGeometry(3.72, 0.025, 0.04);
        bumper.translate(cab.cx + cab.dir * 1.86, 0.875, -0.05);
        w1DarkGeos.push(bumper);
      }
      // 3) 车道中央防撞分隔柱（x = 0.90, z = -0.25）
      const midPost = new THREE.CylinderGeometry(0.06, 0.07, 0.64, 8);
      midPost.translate(0.90, 0.32, -0.25);
      w1RedGeos.push(midPost);
      for (const ry of [0.24, 0.46]) {
        const ring = new THREE.CylinderGeometry(0.068, 0.068, 0.08, 8);
        ring.translate(0.90, ry, -0.25);
        w1WhiteGeos.push(ring);
      }
      // 4) 两侧车牌识别一体立柱（x = -3.15 与 +4.95, z = 0.85）
      for (const px of [-3.15, 4.95]) {
        const col = new THREE.BoxGeometry(0.18, 1.40, 0.16);
        col.translate(px, 0.70, 0.85);
        w1DarkGeos.push(col);
        const led = new THREE.BoxGeometry(0.15, 0.34, 0.03);
        led.translate(px, 1.12, 0.94);
        w1LedGeos.push(led);
        const visor = new THREE.BoxGeometry(0.16, 0.10, 0.22);
        visor.translate(px, 1.44, 0.89);
        w1CabGeos.push(visor);
      }
      const w1CabMesh = new THREE.Mesh(mergeSimpleGeometries(w1CabGeos), w1CabinetMat);
      w1CabMesh.castShadow = true; w1CabMesh.receiveShadow = true;
      const w1RedMesh = new THREE.Mesh(mergeSimpleGeometries(w1RedGeos), w1BarRedMat);
      w1RedMesh.castShadow = true;
      const w1WhiteMesh = new THREE.Mesh(mergeSimpleGeometries(w1WhiteGeos), w1BarWhiteMat);
      w1WhiteMesh.castShadow = true;
      gGroup.add(
        w1CabMesh,
        new THREE.Mesh(mergeSimpleGeometries(w1DarkGeos), darkRevealMat),
        w1RedMesh,
        w1WhiteMesh,
        new THREE.Mesh(mergeSimpleGeometries(w1LedGeos), w1LedBlueMat)
      );

      // 银色交叉菱形格栅电动伸缩门（全收拢完全藏于东南景墙 x=+5.5..+14.5 后方 z=-1.05，彻底避开右车道）
      const retractGeos = [];
      const motorBox = new THREE.BoxGeometry(0.60, 1.52, 0.56);
      motorBox.translate(7.95, 0.76, -1.05);
      retractGeos.push(motorBox);
      const railTop = new THREE.BoxGeometry(2.20, 0.08, 0.16);
      railTop.translate(6.60, 1.40, -1.05);
      const railBot = new THREE.BoxGeometry(2.20, 0.06, 0.22);
      railBot.translate(6.60, 0.05, -1.05);
      retractGeos.push(railTop, railBot);
      for (let i = 0; i < 6; i += 1) {
        const bx = 7.65 - i * 0.42;
        const post = new THREE.BoxGeometry(0.06, 1.35, 0.40);
        post.translate(bx, 0.72, -1.05);
        retractGeos.push(post);
        if (i < 5) {
          const d1 = new THREE.BoxGeometry(0.04, 1.36, 0.04);
          d1.rotateZ(0.32); d1.translate(bx - 0.21, 0.72, -0.92);
          const d2 = new THREE.BoxGeometry(0.04, 1.36, 0.04);
          d2.rotateZ(-0.32); d2.translate(bx - 0.21, 0.72, -1.18);
          retractGeos.push(d1, d2);
        }
      }
      gGroup.add(new THREE.Mesh(mergeSimpleGeometries(retractGeos), silverGateMat));

      // 前广场弧形石球路障（退至念四桥路红线内侧）与严格贴合 CAMPUS_BOUNDARY 围界方向的铁艺矮围栏
      const bollardGeos = [];
      const w1GateDeg = gate.朝向度 || 53.0;
      const w1FenceCfg = [
        { side: -1, pivX: -10.5, pivZ: -0.4, segAlpha: 64.77, fenceLen: 8.2 },
        { side: 1, pivX: 14.5, pivZ: 0.2, segAlpha: 49.69, fenceLen: 4.2 },
      ];
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i += 1) {
          const bx = side * (5.2 + i * 0.95);
          const bz = 2.35 - Math.pow(i / 4, 1.3) * 0.35;
          const sp = new THREE.SphereGeometry(0.24, 10, 8);
          sp.translate(bx, 0.24, bz);
          bollardGeos.push(sp);
        }
      }
      for (const fc of w1FenceCfg) {
        const fenceGroup = new THREE.Group();
        fenceGroup.position.set(fc.pivX, 0, fc.pivZ);
        fenceGroup.rotation.y = ((w1GateDeg - fc.segAlpha) * Math.PI) / 180;
        const cx = fc.side * (fc.fenceLen / 2);
        const fBase = new THREE.Mesh(new THREE.BoxGeometry(fc.fenceLen, 0.55, 0.40), graniteTrimMat);
        fBase.position.set(cx, 0.275, 0);
        fBase.castShadow = true;
        fBase.receiveShadow = true;
        fenceGroup.add(fBase);
        const fBarGeos = [];
        const fTopRail = new THREE.BoxGeometry(fc.fenceLen - 0.2, 0.06, 0.06);
        fTopRail.translate(cx, 1.80, 0);
        fBarGeos.push(fTopRail);
        const barSpan = fc.fenceLen - 0.6;
        const barSteps = Math.max(2, Math.round(barSpan / 0.6));
        for (let j = 0; j <= barSteps; j += 1) {
          const b = new THREE.BoxGeometry(0.06, 1.25, 0.06);
          b.translate(fc.side * (0.3 + (j / barSteps) * barSpan), 1.18, 0);
          fBarGeos.push(b);
        }
        fenceGroup.add(new THREE.Mesh(mergeSimpleGeometries(fBarGeos), ironMat));
        gGroup.add(fenceGroup);
      }
      const bollardsMesh = new THREE.Mesh(mergeSimpleGeometries(bollardGeos), graniteMat);
      bollardsMesh.castShadow = true;
      gGroup.add(bollardsMesh);
    } else if (gate.类型 === 'shouxi_west2_gate') {
      // === 瘦西湖 西二门（极简双细长米黄砖墩 7.8m 净宽×2.65m 高 + 常闭全宽深灰铁艺栅栏门 + 黄黑防撞柱，无顶梁/无大牌匾）===
      const beigeBrickMat = getSharedEnvMat('sx_w2_brick_v5', () => new THREE.MeshStandardMaterial({
        map: getStoneTexture('#f4d298'), color: '#ffe4b8', roughness: 0.80,
      }));
      const gateApronMat = getSharedEnvMat('sx_w2_apron', () => new THREE.MeshStandardMaterial({
        color: '#b8bab8', roughness: 0.88,
      }));
      const ironMat = getSharedEnvMat('gate_iron', () => new THREE.MeshStandardMaterial({ color: '#2b3238', roughness: 0.45, metalness: 0.65 }));
      const yellowWarnMat = getSharedEnvMat('gate_yellow_warn', () => new THREE.MeshStandardMaterial({ color: '#e6b822', roughness: 0.62 }));
      const apron = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.16, 1.6), gateApronMat);
      apron.position.set(0, 0.08, -0.2);
      apron.receiveShadow = true;
      gGroup.add(apron);
      const pierGeos = [];
      const capGeos = [];
      const ironGeos = [];
      const yellowGeos = [];
      // 贯穿门洞的钢质地轨（抬高于市政/校内路口沥青圆垫 y≈0.134–0.159，确保清晰可见无遮挡）
      const groundTrack = new THREE.BoxGeometry(7.5, 0.04, 0.14);
      groundTrack.translate(0, 0.175, -0.35);
      ironGeos.push(groundTrack);
      for (const side of [-1, 1]) {
        const px = side * 4.1;
        const p = new THREE.BoxGeometry(0.72, 2.65, 0.72);
        p.translate(px, 1.325, 0);
        pierGeos.push(p);
        const c = new THREE.BoxGeometry(0.92, 0.16, 0.92);
        c.translate(px, 2.72, 0);
        capGeos.push(c);
        // 黄黑相间警示防撞柱（贴齐门墩外沿避开车道）
        for (const dx of [3.8, 5.0]) {
          const yp = new THREE.CylinderGeometry(0.075, 0.075, 0.72, 8);
          yp.translate(side * dx, 0.36, 1.4);
          yellowGeos.push(yp);
          for (const sy of [0.22, 0.52]) {
            const band = new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8);
            band.translate(side * dx, sy, 1.4);
            ironGeos.push(band);
          }
        }
      }
      // 两侧米黄砖基 + 铁艺围栏分别以门墩为轴旋转至严格贴合 CAMPUS_BOUNDARY 围界线段
      const w2GateDeg = gate.朝向度 || 52.7;
      for (const fc of [
        { side: -1, segAlpha: 52.70, fenceLen: 5.4 },
        { side: 1, segAlpha: 68.93, fenceLen: 6.4 },
      ]) {
        const fenceGroup = new THREE.Group();
        fenceGroup.position.set(fc.side * 4.1, 0, 0);
        fenceGroup.rotation.y = ((w2GateDeg - fc.segAlpha) * Math.PI) / 180;
        const fCenterX = fc.side * (0.36 + fc.fenceLen / 2);
        const fb = new THREE.BoxGeometry(fc.fenceLen, 0.65, 0.36);
        fb.translate(fCenterX, 0.325, 0);
        const fbMesh = new THREE.Mesh(fb, beigeBrickMat);
        fbMesh.castShadow = true;
        fbMesh.receiveShadow = true;
        fenceGroup.add(fbMesh);
        const fIronGeos = [];
        const topRail = new THREE.BoxGeometry(fc.fenceLen - 0.2, 0.08, 0.08);
        topRail.translate(fCenterX, 2.05, 0);
        fIronGeos.push(topRail);
        const barStart = 0.46;
        const barEnd = 0.36 + fc.fenceLen - 0.10;
        const barSteps = Math.max(2, Math.round((barEnd - barStart) / 0.54));
        for (let j = 0; j <= barSteps; j += 1) {
          const bar = new THREE.BoxGeometry(0.05, 1.4, 0.05);
          bar.translate(fc.side * (barStart + (j / barSteps) * (barEnd - barStart)), 1.35, 0);
          fIronGeos.push(bar);
        }
        fenceGroup.add(new THREE.Mesh(mergeSimpleGeometries(fIronGeos), ironMat));
        gGroup.add(fenceGroup);
      }
      // 常闭全宽深灰铁艺双扇栅栏门（严格封闭 x = -3.75..+3.75 全部 7.50m 门洞，底框贴合地轨，竖杆顶出横梁 0.19m）
      const gateRailT = new THREE.BoxGeometry(7.50, 0.09, 0.09);
      gateRailT.translate(0, 1.92, -0.35);
      const gateRailM = new THREE.BoxGeometry(7.50, 0.06, 0.06);
      gateRailM.translate(0, 1.08, -0.35);
      const gateRailB = new THREE.BoxGeometry(7.50, 0.10, 0.10);
      gateRailB.translate(0, 0.23, -0.35);
      ironGeos.push(gateRailT, gateRailM, gateRailB);
      for (const side of [-1, 1]) {
        const endStile = new THREE.BoxGeometry(0.08, 1.88, 0.08);
        endStile.translate(side * 3.71, 1.17, -0.35);
        const midStile = new THREE.BoxGeometry(0.06, 1.88, 0.08);
        midStile.translate(side * 0.05, 1.17, -0.35);
        ironGeos.push(endStile, midStile);
        for (let i = 0; i < 11; i += 1) {
          const b = new THREE.BoxGeometry(0.045, 1.88, 0.045);
          b.translate(side * (0.34 + i * 0.308), 1.17, -0.35);
          ironGeos.push(b);
        }
      }
      if (!blGate) {
        const pMesh = new THREE.Mesh(mergeSimpleGeometries(pierGeos), beigeBrickMat);
        pMesh.castShadow = true;
        pickMesh = pMesh;
        gGroup.add(pMesh, new THREE.Mesh(mergeSimpleGeometries(capGeos), graniteTrimMat));
      }
      gGroup.add(
        new THREE.Mesh(mergeSimpleGeometries(ironGeos), ironMat),
        new THREE.Mesh(mergeSimpleGeometries(yellowGeos), yellowWarnMat)
      );
    } else if (gate.类型 === 'niansi_gate') {
      // === 念泗公寓东大门（南侧米黄 1F 门廊传达室，北侧 4.2m 砖红拱龛“9-8”门柱，黑雕花双开铁门 + 枣红石“揚州大學 念泗公寓”校名墙与竹林）===
      const beigeMat = getSharedEnvMat('ns_beige', () => new THREE.MeshStandardMaterial({ color: '#e8d5b3', roughness: 0.84 }));
      const brickRedMat = getSharedEnvMat('ns_red_v2', () => new THREE.MeshStandardMaterial({ color: '#86483c', roughness: 0.82 }));
      const doorRecessMat = getSharedEnvMat('ns_door_recess', () => new THREE.MeshStandardMaterial({ color: '#282c32', roughness: 0.72 }));
      const ironMat = getSharedEnvMat('gate_iron', () => new THREE.MeshStandardMaterial({ color: '#24282d', roughness: 0.42, metalness: 0.68 }));
      const bambooMat = getSharedEnvMat('ns_bamboo', () => new THREE.MeshStandardMaterial({ color: '#3b6b34', roughness: 0.88 }));
      const noticeBoardMat = getSharedEnvMat('ns_notice_v2', () => new THREE.MeshStandardMaterial({
        map: getSignTexture('念泗公寓公告|文明住宿 安全出行', 'street_plate_blue'), roughness: 0.46,
      }));

      // 左侧（南 -X）1F 米黄平顶内凹门廊传达室（玻璃窗 + 白框公告栏 + 深灰内凹门洞）
      const nsWinMat = getSharedEnvMat('ns_glass', () => new THREE.MeshStandardMaterial({
        map: getReflectiveWindowTexture('#4f6a7d'), color: '#cce0ec', roughness: 0.14, metalness: 0.36,
      }));
      const sGuard = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.8, 3.6), beigeMat);
      sGuard.position.set(-6.9, 1.9, -0.4);
      sGuard.castShadow = true;
      const sCornice = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.34, 4.1), whiteWallMat);
      sCornice.position.set(-6.9, 3.92, -0.4);
      const sWinFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.35, 0.16), whiteWallMat);
      sWinFrame.position.set(-7.6, 2.05, 1.40);
      const sWinGlass = new THREE.Mesh(new THREE.BoxGeometry(1.86, 1.12, 0.20), nsWinMat);
      sWinGlass.position.set(-7.6, 2.05, 1.42);
      const sBoardFrame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 0.12), whiteWallMat);
      sBoardFrame.position.set(-7.6, 0.85, 1.40);
      const sNotice = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.86, 0.15), noticeBoardMat);
      sNotice.position.set(-7.6, 0.85, 1.41);
      const sArchFrame = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.35, 0.16), whiteWallMat);
      sArchFrame.position.set(-5.6, 1.45, 1.38);
      const sArchRecess = new THREE.Mesh(new THREE.BoxGeometry(1.16, 2.1, 0.20), doorRecessMat);
      sArchRecess.position.set(-5.6, 1.35, 1.40);
      if (!blGate) {
        gGroup.add(sGuard, sCornice, sWinFrame, sWinGlass, sArchFrame, sArchRecess);
      }
      gGroup.add(sBoardFrame, sNotice);

      // 右侧（北 +X）4.2m 高米黄欧式平顶门柱 + 白框内凹砖红拱形壁龛 + “9-8”门牌
      const nPier = new THREE.Mesh(new THREE.BoxGeometry(2.4, 4.2, 2.4), beigeMat);
      nPier.position.set(5.4, 2.1, 0);
      nPier.castShadow = true;
      const nCap1 = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.28, 2.75), whiteWallMat);
      nCap1.position.set(5.4, 4.30, 0);
      const nCap2 = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.18, 2.95), whiteWallMat);
      nCap2.position.set(5.4, 4.52, 0);
      const nNicheBorder = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.48, 0.16), whiteWallMat);
      nNicheBorder.position.set(5.4, 1.55, 1.18);
      const nNiche = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.18, 0.20), brickRedMat);
      nNiche.position.set(5.4, 1.48, 1.20);
      const nArchShape = new THREE.Shape();
      nArchShape.absarc(0, 0, 0.53, 0, Math.PI, false);
      nArchShape.closePath();
      const nNicheTop = new THREE.Mesh(new THREE.ExtrudeGeometry(nArchShape, { depth: 0.20, bevelEnabled: false, curveSegments: 12 }), brickRedMat);
      nNicheTop.position.set(5.4, 2.57, 1.10);
      const plateMat = new THREE.MeshStandardMaterial({ map: getSignTexture('念四桥路|9-8', 'street_plate_blue'), roughness: 0.36 });
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.48), plateMat);
      plate.position.set(5.4, 3.68, 1.24);
      if (!blGate) {
        gGroup.add(nPier, nCap1, nCap2, nNicheBorder, nNiche, nNicheTop);
        pickMesh = nPier;
      }
      gGroup.add(plate);

      // 黑色雕花双开铁艺大门（含圆环饰件，敞开向内保证连接道畅通）
      for (const side of [-1, 1]) {
        const leafGrp = new THREE.Group();
        leafGrp.position.set(side * 4.0, 0, 0);
        leafGrp.rotation.y = side * -1.15;
        const barGeos = [];
        const frameT = new THREE.BoxGeometry(3.6, 0.10, 0.08);
        frameT.translate(-side * 1.8, 2.45, 0);
        const frameM = new THREE.BoxGeometry(3.6, 0.08, 0.08);
        frameM.translate(-side * 1.8, 2.05, 0);
        const frameB = new THREE.BoxGeometry(3.6, 0.10, 0.08);
        frameB.translate(-side * 1.8, 0.30, 0);
        barGeos.push(frameT, frameM, frameB);
        for (let i = 0; i <= 10; i += 1) {
          const b = new THREE.BoxGeometry(0.055, 2.2, 0.055);
          b.translate(-side * (0.2 + i * 0.32), 1.38, 0);
          barGeos.push(b);
          if (i < 10 && i % 2 === 0) {
            const ringG = new THREE.TorusGeometry(0.11, 0.022, 6, 10);
            ringG.translate(-side * (0.36 + i * 0.32), 2.25, 0);
            barGeos.push(ringG);
          }
        }
        leafGrp.add(new THREE.Mesh(mergeSimpleGeometries(barGeos), ironMat));
        gGroup.add(leafGrp);
      }

      // 北侧白色围墙 + 深枣红石“揚州大學|念泗公寓”校名碑 + 分层纤细竹林（替代多面体球棍）
      const nWall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.6, 0.55), whiteWallMat);
      nWall.position.set(10.8, 1.3, -0.35);
      nWall.castShadow = true;
      const plaqueTex = getSignTexture('揚州大學|念泗公寓', 'sign_wall_maroon');
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.38), new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.44 }));
      plaque.position.set(10.8, 1.45, -0.05);
      if (!blGate) gGroup.add(nWall);
      gGroup.add(plaque);
      const bambooCulmGeos = [];
      const bambooLeafGeos = [];
      for (let i = 0; i < 12; i += 1) {
        const bx = 7.4 + i * 0.62;
        const bz = -1.4 - (i % 3) * 0.45;
        const hCulm = 4.6 + (i % 4) * 0.55;
        const culm = new THREE.CylinderGeometry(0.032, 0.05, hCulm, 6);
        culm.rotateZ(((i % 3) - 1) * 0.08);
        culm.translate(bx, hCulm * 0.5, bz);
        bambooCulmGeos.push(culm);
        for (let lv = 0; lv < 3; lv += 1) {
          const ly = hCulm - 0.15 - lv * 0.72;
          for (let bi = 0; bi < 5; bi += 1) {
            const ang = (bi / 5) * Math.PI * 2 + lv * 0.7 + i * 0.4;
            const blade = new THREE.BoxGeometry(0.11, 0.02, 0.76);
            blade.rotateX(0.32 + (bi % 2) * 0.22);
            blade.rotateY(ang);
            blade.translate(bx + Math.sin(ang) * 0.34, ly + (bi % 2) * 0.12, bz + Math.cos(ang) * 0.34);
            bambooLeafGeos.push(blade);
          }
        }
      }
      gGroup.add(
        new THREE.Mesh(mergeSimpleGeometries(bambooCulmGeos), getSharedEnvMat('ns_culm', () => new THREE.MeshStandardMaterial({ color: '#647d42', roughness: 0.82 }))),
        new THREE.Mesh(mergeSimpleGeometries(bambooLeafGeos), bambooMat)
      );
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

    // Batch 5/6：挂载 GLB 主体（noMerge 防静态合批丢失 Cycles 双 UV 烘焙材质），统一采用隐形包围盒拾取代理
    if (blGate) {
      blGate.group.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(blGate.group);
      blGate.group.userData.noMerge = true;
      // Batch 6 校门按实例校色表：克隆并保留 onBeforeCompile/customProgramCacheKey（烘焙与接触 AO 钩子），不污染共享材质缓存
      const b6Tints = {
        shouxi_west1_gate: {
          shared_granite_trim: { srgb: '#f4f8fc' },          // 冷浅灰干挂石材传达室（校正 granite_trim 偏暖米）
          shared_granite: { srgb: '#b8bfc8' },               // 中灰冷调校名景墙衬托鎏金揚州大學字牌
        },
        shouxi_west2_gate: {
          shared_granite_warm: { rgb: [2.00, 1.34, 0.62] },  // 暖米黄门墩与两侧 JS 米黄砖围栏基座衔接（补偿背光环境偏灰）
        },
        shouxi_niansi_gate: {
          shared_plaster_warm: { rgb: [2.05, 1.88, 1.32] },  // 米黄传达室与门柱（补偿 plaster_diff 均值约 0.4 线性）
        },
        yangzijin_east_gate: {
          shared_granite_red: { srgb: '#6c3a32' },           // 枣红校名墙与原 JS signWallMat 同色（同 red granite 贴图）
        },
        yangzijin_west_gate: {
          shared_plaster_warm: { rgb: [1.25, 0.70, 0.58] },  // 粉红褐门房还原 #b8877a
          shared_granite_dark: { srgb: '#2e3238' },          // 抛光黑石校名墙贴合黑底金字 plaque
        },
        jyb_north_gate: {
          shared_granite_dark: { srgb: '#8a715c' },          // 古铜深咖校名墙（避免 charcoal 乘色过黑）
        },
      }[blGateKey] || null;
      const b6ClonedMats = new Map();
      blGate.group.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = o.material?.name !== 'shared_glass';
          o.receiveShadow = true;
          o.userData.noMerge = true;
          const mname = o.material?.name;
          const tint = b6Tints && mname ? b6Tints[mname] : null;
          if (tint) {
            let cm = b6ClonedMats.get(mname);
            if (!cm) {
              cm = o.material.clone();
              cm.onBeforeCompile = o.material.onBeforeCompile;
              cm.customProgramCacheKey = o.material.customProgramCacheKey;
              if (tint.rgb) cm.color.setRGB(tint.rgb[0], tint.rgb[1], tint.rgb[2]);
              else if (tint.srgb) cm.color.set(tint.srgb);
              cm.name = `${mname}_b6_${blGateKey}`;
              b6ClonedMats.set(mname, cm);
            }
            o.material = cm;
          }
        }
      });
      gGroup.add(blGate.group);
      const sz = bb.getSize(new THREE.Vector3());
      const ct = bb.getCenter(new THREE.Vector3());
      pickMesh = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(2, sz.x), Math.max(2, sz.y), Math.max(2, sz.z)),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      pickMesh.position.copy(ct);
      gGroup.add(pickMesh);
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
        description: gate.简介,
        center: { x: gx, y: h * 0.5, z: gz },
        topY: h + 3,
        span: w + 10,
      };
      pickables.push(pickMesh);
    }
    group.add(gGroup);
  }
  return { gateCamphorInsts };
}

// 7. 特色打卡点、长明灯教室与教超·菜鸟驿站立体标识
function addSpecialLandmarks(group, data, pickables, envUniforms = null) {
  const animatedMarkers = [];
  const ancientTreeMats = [];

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
    if (item.类型 === 'eternal_song') {
      const [sx, sz] = item.位置;
      const { group: esGroup, pickMesh, topY, frontYaw } = buildEternalSongMesh(item);
      pickMesh.userData.pickMeta = {
        kind: 'landmark',
        id: `statue/${item.名称}`,
        name: item.名称,
        category: '图书馆与地标',
        major: Boolean(item.核心地标),
        journal: Boolean(item.手账收录),
        source: '扬州大学荷花池校区 2024 实景视频',
        description: item.简介,
        center: { x: sx, y: 2.6, z: sz },
        topY,
        span: 14,
        focusDist: 11.5,
        focusHeight: 4.5,
        frontYaw,
      };
      pickables.push(pickMesh);
      group.add(esGroup);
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
        description: item.简介,
        center: { x: mx, y: 1.4, z: mz },
        topY,
        span: 14,
        focusDist: 11.0,
        focusHeight: 3.8,
        ringScale: 2.38,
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
    if (item.类型 === 'yzj_calligraphy_sculpture') {
      const [sx, sz] = item.位置;
      const { group: csGroup, pickMesh, topY, frontYaw } = buildYzjCalligraphySculptureMesh(item);
      pickMesh.userData.pickMeta = {
        kind: 'landmark',
        id: `statue/${item.名称}`,
        name: item.名称,
        category: '图书馆与地标',
        major: Boolean(item.核心地标),
        journal: Boolean(item.手账收录),
        source: '扬州大学扬子津校区朗月湖畔补充实拍',
        description: item.简介,
        center: { x: sx, y: 1.5, z: sz },
        topY,
        span: 10,
        focusDist: 9.0,
        focusHeight: 3.6,
        ringScale: 1.25,
        frontYaw,
      };
      pickables.push(pickMesh);
      group.add(csGroup);
      continue;
    }
    if (item.类型 === 'jyn_marx_engels') {
      const [sx, sz] = item.位置;
      const { group: meGroup, pickMesh, topY, frontYaw } = buildJynMarxEngelsStatueMesh(item);
      pickMesh.userData.pickMeta = {
        kind: 'landmark',
        id: `statue/${item.名称}`,
        name: item.名称,
        category: '图书馆与地标',
        major: Boolean(item.核心地标),
        journal: Boolean(item.手账收录),
        source: '扬州大学江阳路南校区马院北庭院实拍（尺寸估算）',
        description: item.简介,
        center: { x: sx, y: 2.0, z: sz },
        topY,
        span: 12,
        focusDist: 10.5,
        focusHeight: 3.8,
        frontYaw,
      };
      pickables.push(pickMesh);
      group.add(meGroup);
      continue;
    }
    if (item.类型 === 'farmland') {
      // 农科科研试验田（对照文汇路/扬子津 2.5D 底图田块与科研温室大棚；同类构件合批仅 5 DrawCall，估算尺寸）
      const [fx, fz] = item.位置;
      const fGroup = new THREE.Group();
      fGroup.position.set(fx, 0.06, fz);
      const soilMat = new THREE.MeshStandardMaterial({ color: '#6b513b', roughness: 0.95 });
      const bundMat = new THREE.MeshStandardMaterial({ color: '#b5afa2', roughness: 0.88 });
      const cropGreenMat = new THREE.MeshStandardMaterial({ color: '#5c9e47', roughness: 0.88 });
      const cropGoldMat = new THREE.MeshStandardMaterial({ color: '#b8a54c', roughness: 0.88 });
      const canalMat = new THREE.MeshStandardMaterial({ color: '#3b889c', roughness: 0.22, metalness: 0.12 });
      const glassArchMat = new THREE.MeshStandardMaterial({
        color: '#d8ebf2',
        roughness: 0.22,
        metalness: 0.1,
        transparent: true,
        opacity: 0.68,
      });

      const plot = new THREE.Mesh(new THREE.BoxGeometry(24, 0.18, 16), soilMat);
      plot.position.y = 0.09;
      plot.receiveShadow = true;
      fGroup.add(plot);

      const bundGeos = [];
      const addB = (geo, x, y, z) => { geo.translate(x, y, z); bundGeos.push(geo); };
      addB(new THREE.BoxGeometry(24.4, 0.28, 0.45), 0, 0.14, -8.0);
      addB(new THREE.BoxGeometry(24.4, 0.28, 0.45), 0, 0.14, 8.0);
      addB(new THREE.BoxGeometry(0.45, 0.28, 16.2), -12.0, 0.14, 0);
      addB(new THREE.BoxGeometry(0.45, 0.28, 16.2), 12.0, 0.14, 0);
      addB(new THREE.BoxGeometry(0.95, 0.24, 15.6), 0, 0.12, 0);
      addB(new THREE.BoxGeometry(23.6, 0.24, 0.85), 0, 0.12, 0);
      addB(new THREE.BoxGeometry(0.14, 1.8, 0.14), -9.6, 0.9, 8.2);
      addB(new THREE.BoxGeometry(0.14, 1.8, 0.14), -7.4, 0.9, 8.2);
      const bundMesh = new THREE.Mesh(mergeSimpleGeometries(bundGeos), bundMat);
      bundMesh.receiveShadow = true;
      fGroup.add(bundMesh);

      const canal = new THREE.Mesh(new THREE.PlaneGeometry(23.2, 0.56), canalMat);
      canal.rotation.x = -Math.PI * 0.5;
      canal.position.set(0, 0.245, 0);
      fGroup.add(canal);

      const greenGeos = [];
      const goldGeos = [];
      for (const rz of [-6.0, -4.4, -2.8, -1.4]) {
        const g1 = new THREE.BoxGeometry(10.2, 0.42, 0.88);
        g1.translate(-6.0, 0.34, rz);
        greenGeos.push(g1);
      }
      for (const rz of [1.4, 2.8, 4.4, 6.0]) {
        const g2 = new THREE.BoxGeometry(10.2, 0.46, 0.88);
        g2.translate(-6.0, 0.36, rz);
        goldGeos.push(g2);
        const g3 = new THREE.BoxGeometry(10.2, 0.4, 0.88);
        g3.translate(6.0, 0.33, rz);
        greenGeos.push(g3);
      }
      const greenMesh = new THREE.Mesh(mergeSimpleGeometries(greenGeos), cropGreenMat);
      const goldMesh = new THREE.Mesh(mergeSimpleGeometries(goldGeos), cropGoldMat);
      greenMesh.receiveShadow = true;
      goldMesh.receiveShadow = true;
      fGroup.add(greenMesh, goldMesh);

      // 东北象限轻型拱形科研塑料/玻璃温室大棚（估算长 10m×宽 5.2m×高 2.7m）
      const archGeo = new THREE.CylinderGeometry(2.55, 2.55, 9.8, 12, 1, false, 0, Math.PI);
      archGeo.rotateZ(Math.PI * 0.5);
      archGeo.rotateX(Math.PI * 0.5);
      const greenhouse = new THREE.Mesh(archGeo, glassArchMat);
      greenhouse.position.set(6.0, 0.22, -4.1);
      greenhouse.scale.set(1, 0.96, 1);
      fGroup.add(greenhouse);

      const signTex = getSignTexture(item.名称.slice(0, 8), 'dorm_blue_plaque');
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 0.72, 0.08),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.36 })
      );
      signBoard.position.set(-8.5, 1.55, 8.2);
      fGroup.add(signBoard);

      plot.userData.pickMeta = {
        kind: 'landmark',
        id: `farmland/${item.名称}`,
        name: item.名称,
        category: '风物彩蛋',
        major: Boolean(item.核心地标),
        journal: Boolean(item.手账收录),
        source: '农牧科教试验田景观（估算）',
        description: item.简介,
        center: { x: fx, y: 0.8, z: fz },
        topY: 3.8,
        span: 26,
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
        description: item.简介,
        center: { x: item.位置[0], y: 2.5, z: item.位置[1] },
        topY: 6.0,
        span: 24,
        // 估算：镜头拉近到 24m / 高 9m，避免默认 48m 远景里长廊棚架挡住东侧奶蛙
        focusDist: 24,
        focusHeight: 9,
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

    // 亭顶/建筑上方悬浮菱形已移除；仅灯位保留发光球标（当前无 lamp 数据）
    let gem = null;
    if (item.类型 === 'lamp') {
      const gemGeo = new THREE.SphereGeometry(1.15, 16, 16);
      const gemMat = new THREE.MeshStandardMaterial({
        color: accent,
        emissive: accent,
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.3,
      });
      gem = new THREE.Mesh(gemGeo, gemMat);
      gem.position.y = 4.6;
      gem.castShadow = true;
      markerGroup.add(gem);
    }

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.16, 3.2, 8),
      new THREE.MeshStandardMaterial({ color: '#ebe6dc', roughness: 0.5 })
    );
    pole.position.y = 1.6;
    markerGroup.add(pole);

    const pickTarget = gem || pole;
    pickTarget.userData.pickMeta = {
      kind: 'landmark',
      id: `landmark/${item.名称}`,
      name: item.名称,
      category,
      source: '平面图补全（估算）',
      description: item.简介,
      center: { x: lx, y: 4, z: lz },
      topY: 7.5,
      span: 24,
    };
    pickables.push(pickTarget);
    if (gem) animatedMarkers.push({ mesh: gem, baseY: 4.6, phase: lx * 0.05 + lz * 0.03 });
    group.add(markerGroup);
  }

  // 官方实测坐标名木古树（八角石树池 + 真树皮分枝树干 + 摄影级透明叶片古树冠 + 铭牌）
  const treeWellMat = new THREE.MeshStandardMaterial({ color: '#b4ad9f', bumpMap: getStoneBumpMap(), bumpScale: 0.04, roughness: 0.88 });
  const ancientTrunkMat = getBarkMaterial('platanus', envUniforms);
  const ancientCrownGeo = buildAncientTreeCardsGeo(707);
  const ancientCedarGeo = buildCedarCanopyCardsGeo(709);
  const ancientBroadMatBase = createRealisticFoliageMaterial(envUniforms, { species: 'broadleaf', windAmp: 0.14, windMinY: 3.0, deciduous: true });
  const ancientCedarMatBase = createRealisticFoliageMaterial(envUniforms, { species: 'cedar', windAmp: 0.11, windMinY: 2.8, deciduous: false });
  const ancientEvergreenBroadMatBase = createRealisticFoliageMaterial(envUniforms, { species: 'broadleaf', windAmp: 0.14, windMinY: 2.2, deciduous: false });
  const trunkGeosShared = [];
  const mainT = new THREE.CylinderGeometry(0.36, 0.62, 4.6, 8);
  mainT.translate(0, 2.4, 0);
  trunkGeosShared.push(mainT);
  for (const [bx, by, bz, rx, rz] of [
    [-0.75, 4.7, 0.45, 0.38, 0.48],
    [0.82, 4.8, -0.4, -0.32, -0.46],
    [0.25, 5.1, 0.65, 0.42, -0.18],
  ]) {
    const br = new THREE.CylinderGeometry(0.14, 0.26, 2.3, 6);
    br.rotateX(rx);
    br.rotateZ(rz);
    br.translate(bx, by, bz);
    trunkGeosShared.push(br);
  }
  const ancientTrunkGeo = mergeSimpleGeometries(trunkGeosShared);
  const ancientConiferTrunkGeo = buildBranchTrunkGeometry({ trunkH: 9.3, trunkR: 0.44, topRadiusRatio: 0.09, baseY: 0.0, branches: 10, branchStartY: 2.8, branchSpanY: 5.5, branchLen: 1.9, taperBranches: true, seed: 711, barkRepeatY: 3.5 });
  const wellGeosShared = [];
  const wellBase = new THREE.CylinderGeometry(2.15, 2.35, 0.48, 8);
  wellBase.translate(0, 0.24, 0);
  const wellRim = new THREE.CylinderGeometry(2.3, 2.32, 0.14, 8);
  wellRim.translate(0, 0.52, 0);
  const lectern = new THREE.BoxGeometry(0.75, 0.85, 0.36);
  lectern.translate(0, 0.42, 2.55);
  wellGeosShared.push(wellBase, wellRim, lectern);
  const ancientWellGeo = mergeSimpleGeometries(wellGeosShared);

  const isShouxiTreeMode = data.元信息?.校区id === 'shouxi';
  const moundMat = getSharedEnvMat('sx_ancient_mound', () => {
    const m = new THREE.MeshStandardMaterial({ color: '#335834', roughness: 0.94 });
    applyRoofSnow(m, 0.88);
    return m;
  });
  const resolveAncientSpecies = (species) => {
    if (species.includes('银杏')) return { key: 'ancient_ginkgo', bark: 'platanus', leaf: 'broadleaf', decid: true, color: isShouxiTreeMode ? '#dfb844' : '#c69e38', plaqueY: 1.55, plaqueZ: 0.56 };
    if (species.includes('国槐')) return { key: 'ancient_huai', bark: 'platanus', leaf: 'broadleaf', decid: true, color: '#428448', plaqueY: 1.55, plaqueZ: 0.52 };
    if (species.includes('罗汉松')) return { key: 'ancient_podocarpus', bark: 'cedar', leaf: 'cedar', decid: false, color: '#295e47', plaqueY: 1.35, plaqueZ: 0.48 };
    if (species.includes('圆柏')) return { key: 'ancient_juniper', bark: 'cedar', leaf: 'cedar', decid: false, color: '#2a5c3c', plaqueY: 1.55, plaqueZ: 0.50 };
    if (species.includes('紫薇')) return { key: 'ancient_crape', bark: 'crape', leaf: 'broadleaf', decid: true, color: isShouxiTreeMode ? '#cf7aa0' : '#b66a8b', plaqueY: 1.35, plaqueZ: 0.42 };
    if (species.includes('黄杨')) return { key: 'ancient_boxwood', bark: 'platanus', leaf: 'broadleaf', decid: false, color: '#2d6a3c', plaqueY: 1.05, plaqueZ: 0.30 };
    if (species.includes('香樟')) return { key: 'ancient_camphor', bark: 'platanus', leaf: 'broadleaf', decid: false, color: '#3f693c', plaqueY: 1.55, plaqueZ: 0.62 };
    if (species.includes('丝棉木')) return { key: 'ancient_euonymus', bark: 'platanus', leaf: 'broadleaf', decid: true, color: '#487642', plaqueY: 1.45, plaqueZ: 0.46 };
    if (species.includes('毛白杨')) return { key: 'ancient_poplar', bark: 'poplar', leaf: 'broadleaf', decid: true, color: '#467a44', plaqueY: 1.55, plaqueZ: 0.52 };
    return { key: 'ancient_huai', bark: 'platanus', leaf: 'broadleaf', decid: true, color: '#3f693c', plaqueY: 1.50, plaqueZ: 0.50 };
  };
  for (const tree of data.名木古树 || []) {
    const [tx, tz] = tree.位置;
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0, tz);
    const species = `${tree.树种 || ''}${tree.名称 || ''}`;
    let mainCrown = null;
    const atSpec = resolveAncientSpecies(species);
    const blAt = getBlenderTreePartsSync(atSpec.key);

    if (blAt?.trunkGeo && blAt?.crownGeo) {
      if (isShouxiTreeMode) {
        const mound = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.0, 0.24, 12), moundMat);
        mound.position.y = 0.12;
        mound.receiveShadow = true;
        tGroup.add(mound);

        const pText = `${tree.名称.replace(/^古树·/, '')}|树龄约120年|二级保护`;
        const brassPlaque = new THREE.Mesh(
          new THREE.PlaneGeometry(0.56, 0.35),
          new THREE.MeshStandardMaterial({ map: getSignTexture(pText, 'tree_brass_plaque'), roughness: 0.34, metalness: 0.42 })
        );
        brassPlaque.position.set(0, atSpec.plaqueY, atSpec.plaqueZ);
        tGroup.add(brassPlaque);
      } else {
        const well = new THREE.Mesh(ancientWellGeo, treeWellMat);
        well.receiveShadow = true;
        tGroup.add(well);

        const plaqueTex = getSignTexture(tree.名称.replace(/^古树·/, '古树 ') || '名木古树', 'black_gold');
        const plaque = new THREE.Mesh(
          new THREE.PlaneGeometry(0.68, 0.36),
          new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.38 })
        );
        plaque.position.set(0, 0.88, 2.66);
        plaque.rotation.x = -0.55;
        tGroup.add(plaque);
      }

      const atBarkMat = getBarkMaterial(atSpec.bark, envUniforms, blAt.bakeTex ? { vertexColors: false, bakeTex: blAt.bakeTex } : { vertexColors: true });
      const atTrunk = new THREE.Mesh(blAt.trunkGeo, atBarkMat);
      atTrunk.castShadow = true;
      atTrunk.receiveShadow = true;
      tGroup.add(atTrunk);

      const baseMat = atSpec.leaf === 'cedar' ? ancientCedarMatBase : (atSpec.decid ? ancientBroadMatBase : ancientEvergreenBroadMatBase);
      const crownMat = baseMat.clone();
      // Three.js Material.clone() 不拷贝 onBeforeCompile / customProgramCacheKey，显式继承以恢复四季解耦/积雪/风摆着色器
      crownMat.onBeforeCompile = baseMat.onBeforeCompile;
      crownMat.customProgramCacheKey = baseMat.customProgramCacheKey;
      crownMat.color.set(atSpec.color);
      crownMat.userData.shared = false;
      ancientTreeMats.push({ mat: crownMat, species });
      mainCrown = new THREE.Mesh(blAt.crownGeo, crownMat);
      mainCrown.castShadow = true;
      mainCrown.receiveShadow = true;
      tGroup.add(mainCrown);
    } else if (isShouxiTreeMode) {
      // 瘦西湖 6 种古树按实拍一树一形：自然麦冬绿丘 + 物种分枝树干 + 挂干黄铜“古树名木”铭牌
      const mound = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.0, 0.24, 12), moundMat);
      mound.position.y = 0.12;
      mound.receiveShadow = true;
      tGroup.add(mound);

      const isGinkgo = species.includes('银杏');
      const isCrape = species.includes('紫薇');
      const isJuniper = species.includes('圆柏');
      const isPodocarp = species.includes('罗汉松');
      const isBoxwood = species.includes('黄杨');

      const trunkColor = isCrape ? '#bfa98e' : isBoxwood ? '#827a6c' : isJuniper ? '#6b4432' : '#58412f';
      const trunkMat = new THREE.MeshStandardMaterial({ color: trunkColor, roughness: isCrape ? 0.68 : 0.94 });
      const spTrunks = [];
      let crownSpecs = [];
      let crownColor = '#428448';
      let plaqueY = 1.55; let plaqueZ = 0.42;

      if (isGinkgo) {
        const m = new THREE.CylinderGeometry(0.28, 0.56, 8.8, 8); m.translate(0, 4.4, 0); spTrunks.push(m);
        crownColor = '#dfb844';
        crownSpecs = [
          { x: 0, y: 10.5, z: 0, r: 3.4, sx: 1.0, sy: 1.15, sz: 1.0, seed: 1.1 },
          { x: 0, y: 13.6, z: 0, r: 2.3, sx: 0.92, sy: 1.2, sz: 0.92, seed: 2.4 },
          { x: -2.0, y: 8.8, z: 1.2, r: 2.4, sx: 1.1, sy: 0.85, sz: 1.05, seed: 3.1 },
          { x: 2.1, y: 9.0, z: -1.1, r: 2.3, sx: 1.08, sy: 0.88, sz: 1.0, seed: 4.2 },
        ];
        plaqueZ = 0.54;
      } else if (isJuniper) {
        const m = new THREE.CylinderGeometry(0.05, 0.52, 11.0, 8); m.translate(0, 5.5, 0); spTrunks.push(m);
        crownColor = '#2a5c3c';
        crownSpecs = [
          { x: 0, y: 5.8, z: 0, r: 2.3, sx: 0.9, sy: 1.35, sz: 0.9, seed: 1.3 },
          { x: 0, y: 8.8, z: 0, r: 1.85, sx: 0.82, sy: 1.45, sz: 0.82, seed: 2.6 },
          { x: 0, y: 11.2, z: 0, r: 1.1, sx: 0.72, sy: 1.4, sz: 0.72, seed: 3.9 },
        ];
        plaqueZ = 0.48;
      } else if (isBoxwood) {
        for (const [bx, rz] of [[-0.28, 0.24], [0.28, -0.22]]) {
          const st = new THREE.CylinderGeometry(0.11, 0.16, 2.8, 7); st.rotateZ(rz); st.translate(bx, 1.4, 0); spTrunks.push(st);
        }
        crownColor = '#2d6a3c';
        crownSpecs = [
          { x: -1.1, y: 3.2, z: 0.4, r: 1.55, sx: 1.2, sy: 0.72, sz: 1.1, seed: 1.5 },
          { x: 1.15, y: 3.6, z: -0.3, r: 1.6, sx: 1.18, sy: 0.75, sz: 1.12, seed: 2.9 },
          { x: 0, y: 4.3, z: 0.2, r: 1.4, sx: 1.15, sy: 0.70, sz: 1.15, seed: 4.3 },
        ];
        plaqueY = 1.25; plaqueZ = 0.34;
      } else if (isCrape) {
        for (const [bx, rz] of [[-0.24, 0.28], [0.26, -0.26]]) {
          const st = new THREE.CylinderGeometry(0.15, 0.24, 3.6, 8); st.rotateZ(rz); st.translate(bx, 1.8, 0); spTrunks.push(st);
        }
        crownColor = '#cf7aa0';
        crownSpecs = [
          { x: -1.4, y: 4.8, z: 0.5, r: 2.1, sx: 1.15, sy: 0.78, sz: 1.1, seed: 1.2 },
          { x: 1.5, y: 5.0, z: -0.4, r: 2.2, sx: 1.12, sy: 0.80, sz: 1.1, seed: 2.7 },
          { x: 0, y: 6.2, z: 0.2, r: 1.95, sx: 1.18, sy: 0.76, sz: 1.12, seed: 3.8 },
        ];
        plaqueY = 1.42; plaqueZ = 0.36;
      } else if (isPodocarp) {
        for (const [bx, bz, rx, rz] of [[-0.26, 0.14, 0.16, 0.22], [0.28, -0.1, -0.14, -0.22], [0.05, 0.28, 0.20, -0.06]]) {
          const st = new THREE.CylinderGeometry(0.16, 0.24, 4.4, 7); st.rotateX(rx); st.rotateZ(rz); st.translate(bx, 2.2, bz); spTrunks.push(st);
        }
        // 中心锥形主干补充，承接高层树冠避免分枝粗干与顶冠脱节
        const stCenter = new THREE.CylinderGeometry(0.06, 0.24, 9.2, 8); stCenter.translate(0, 4.6, 0); spTrunks.push(stCenter);
        crownColor = '#295e47';
        crownSpecs = [
          { x: 0, y: 5.2, z: 0, r: 2.9, sx: 1.22, sy: 0.65, sz: 1.18, seed: 1.4 },
          { x: -1.4, y: 6.8, z: 0.8, r: 2.1, sx: 1.18, sy: 0.68, sz: 1.12, seed: 2.8 },
          { x: 1.2, y: 7.4, z: -0.6, r: 2.0, sx: 1.15, sy: 0.72, sz: 1.1, seed: 4.1 },
          { x: 0, y: 9.0, z: 0, r: 1.5, sx: 1.05, sy: 0.82, sz: 1.05, seed: 5.3 },
        ];
        plaqueZ = 0.42;
      } else {
        // 国槐：直干高 Y 形分叉 + 阔杯状稀疏羽冠
        const m = new THREE.CylinderGeometry(0.32, 0.50, 3.2, 8); m.translate(0, 1.6, 0); spTrunks.push(m);
        for (const [bx, rz] of [[-0.85, 0.42], [0.85, -0.40]]) {
          const br = new THREE.CylinderGeometry(0.16, 0.28, 3.8, 7); br.rotateZ(rz); br.translate(bx, 4.6, 0); spTrunks.push(br);
        }
        crownSpecs = [
          { x: -2.4, y: 7.8, z: 0.8, r: 2.7, sx: 1.18, sy: 0.78, sz: 1.12, seed: 1.1 },
          { x: 2.4, y: 8.2, z: -0.7, r: 2.7, sx: 1.15, sy: 0.80, sz: 1.1, seed: 2.5 },
          { x: 0, y: 10.6, z: 0.2, r: 3.1, sx: 1.22, sy: 0.78, sz: 1.16, seed: 3.9 },
          { x: 0.6, y: 7.6, z: 2.2, r: 2.2, sx: 1.08, sy: 0.76, sz: 1.05, seed: 5.1 },
        ];
        plaqueZ = 0.50;
      }

      const spTrunkMesh = new THREE.Mesh(mergeSimpleGeometries(spTrunks), trunkMat);
      spTrunkMesh.castShadow = true;
      tGroup.add(spTrunkMesh);

      const isConiferAncient = isJuniper || isPodocarp;
      const baseMat = isConiferAncient ? ancientCedarMatBase : ancientBroadMatBase;
      const crownMat = baseMat.clone();
      // Three.js Material.clone() 不拷贝 onBeforeCompile / customProgramCacheKey，显式继承以恢复四季解耦/积雪/风摆着色器
      crownMat.onBeforeCompile = baseMat.onBeforeCompile;
      crownMat.customProgramCacheKey = baseMat.customProgramCacheKey;
      crownMat.color.set(crownColor);
      crownMat.userData.shared = false;
      ancientTreeMats.push({ mat: crownMat, species });
      const spCrownGeo = isConiferAncient ? ancientCedarGeo : ancientCrownGeo;
      mainCrown = new THREE.Mesh(spCrownGeo, crownMat);
      if (isGinkgo) mainCrown.position.y = 2.6;
      else if (isBoxwood) { mainCrown.scale.set(0.52, 0.48, 0.52); mainCrown.position.y = 0.6; }
      else if (isCrape) { mainCrown.scale.set(0.68, 0.66, 0.68); mainCrown.position.y = 0.8; }
      else if (isJuniper) { mainCrown.scale.set(0.85, 1.18, 0.85); }
      mainCrown.castShadow = true;
      mainCrown.receiveShadow = true;
      tGroup.add(mainCrown);

      const pText = `${tree.名称.replace(/^古树·/, '')}|树龄约120年|二级保护`;
      const brassPlaque = new THREE.Mesh(
        new THREE.PlaneGeometry(0.56, 0.35),
        new THREE.MeshStandardMaterial({ map: getSignTexture(pText, 'tree_brass_plaque'), roughness: 0.34, metalness: 0.42 })
      );
      brassPlaque.position.set(0, plaqueY, plaqueZ);
      tGroup.add(brassPlaque);
    } else {
      const well = new THREE.Mesh(ancientWellGeo, treeWellMat);
      well.receiveShadow = true;
      tGroup.add(well);

      const isConiferAncient = species.includes('罗汉松') || species.includes('圆柏');
      const trunk = new THREE.Mesh(isConiferAncient ? ancientConiferTrunkGeo : ancientTrunkGeo, ancientTrunkMat);
      trunk.castShadow = true;
      tGroup.add(trunk);

      const crownColor = species.includes('银杏') ? '#c69e38'
        : species.includes('紫薇') ? '#b66a8b'
        : species.includes('罗汉松') || species.includes('圆柏') ? '#2c5439'
        : '#3f693c';
      const baseMat = isConiferAncient ? ancientCedarMatBase : ancientBroadMatBase;
      const crownMat = baseMat.clone();
      // Three.js Material.clone() 不拷贝 onBeforeCompile / customProgramCacheKey，显式继承以恢复四季解耦/积雪/风摆着色器
      crownMat.onBeforeCompile = baseMat.onBeforeCompile;
      crownMat.customProgramCacheKey = baseMat.customProgramCacheKey;
      crownMat.color.set(crownColor);
      crownMat.userData.shared = false;
      ancientTreeMats.push({ mat: crownMat, species });
      mainCrown = new THREE.Mesh(isConiferAncient ? ancientCedarGeo : ancientCrownGeo, crownMat);
      mainCrown.castShadow = true;
      mainCrown.receiveShadow = true;
      tGroup.add(mainCrown);

      const plaqueTex = getSignTexture(tree.名称.replace(/^古树·/, '古树 ') || '名木古树', 'black_gold');
      const plaque = new THREE.Mesh(
        new THREE.PlaneGeometry(0.68, 0.36),
        new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.38 })
      );
      plaque.position.set(0, 0.88, 2.66);
      plaque.rotation.x = -0.55;
      tGroup.add(plaque);
    }

    mainCrown.userData.pickMeta = {
      kind: 'ancient_tree',
      id: `tree/${tree.名称}`,
      name: tree.名称,
      category: '名木古树',
      major: Boolean(tree.核心地标),
      journal: tree.手账收录 !== false,
      source: '扬州大学官方电子地图名木古树库',
      description: tree.简介,
      center: { x: tx, y: 5, z: tz },
      topY: 11,
      span: 22,
    };
    pickables.push(mainCrown);
    group.add(tGroup);
  }

  // 快速传送路标（零车辆大校园步行友好；自动校验并移出沥青车道中线至路侧人行区，牌面附真实双面中文字牌！）
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#d7d3ca', roughness: 0.78 });
  const signPostMat = new THREE.MeshStandardMaterial({ color: '#1f5e48', roughness: 0.45, metalness: 0.28 });
  const signFrameMat = new THREE.MeshStandardMaterial({ color: '#2b3438', roughness: 0.48, metalness: 0.42 });
  const allBldgBoxes = (data.建筑 || []).map((b) => ringBounds(b.轮廓));
  const allWaterRings = (data.水系 || []).map((w) => w.轮廓);

  function nudgeSignpostOffRoad(ox, oz) {
    let bestHit = null;
    for (const r of data.道路 || []) {
      const hw = (r.宽度米 || 7.0) * 0.5;
      const pts = r.轮廓 || [];
      for (let i = 0; i < pts.length - 1; i += 1) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        const dx = bx - ax;
        const dz = bz - az;
        const l2 = dx * dx + dz * dz;
        if (l2 < 1e-4) continue;
        const u = Math.max(0, Math.min(1, ((ox - ax) * dx + (oz - az) * dz) / l2));
        const cx = ax + u * dx;
        const cz = az + u * dz;
        const dist = Math.hypot(ox - cx, oz - cz);
        if (dist < hw + 1.15 && (!bestHit || dist < bestHit.dist)) {
          const L = Math.sqrt(l2);
          bestHit = { dist, cx, cz, hw, nx: -dz / L, nz: dx / L, yaw: Math.atan2(dx, dz) };
        }
      }
    }
    if (!bestHit) return { x: ox, z: oz, yaw: 0 };
    const off = bestHit.hw + 2.05;
    for (const side of [1, -1]) {
      const tx = bestHit.cx + bestHit.nx * side * off;
      const tz = bestHit.cz + bestHit.nz * side * off;
      const hitB = allBldgBoxes.some((b) => tx >= b.minX - 1.2 && tx <= b.maxX + 1.2 && tz >= b.minZ - 1.2 && tz <= b.maxZ + 1.2);
      const hitW = allWaterRings.some((w) => pointInPoly(tx, tz, w));
      if (!hitB && !hitW) {
        return { x: tx, z: tz, yaw: Math.atan2(-bestHit.nx * side, -bestHit.nz * side) };
      }
    }
    return { x: bestHit.cx + bestHit.nx * off, z: bestHit.cz + bestHit.nz * off, yaw: Math.atan2(-bestHit.nx, -bestHit.nz) };
  }

  for (const sp of data.玩法特色?.快速路标 || []) {
    if (!sp.位置) continue;
    const nudged = nudgeSignpostOffRoad(sp.位置[0], sp.位置[1]);
    const px = nudged.x;
    const pz = nudged.z;
    const sGroup = new THREE.Group();
    sGroup.position.set(px, 0.08, pz);
    sGroup.rotation.y = nudged.yaw;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.58, 0.24, 10), plinthMat);
    base.position.y = 0.12;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 2.75, 8), signPostMat);
    pole.position.y = 1.48;
    pole.castShadow = true;
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.66, 0.12), signFrameMat);
    board.position.y = 2.58;
    board.castShadow = true;
    const rawShort = String(sp.名称 || '路标').replace(/[（(][^）)]*[）)]/g, '').replace(/^\d+/, '').trim() || sp.名称;
    const spacedTitle = rawShort.length <= 4 ? rawShort.split('').join(' ') : rawShort;
    const labelTex = getSignTexture(spacedTitle, 'dorm_blue_plaque');
    const faceMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.34 });
    const frontLbl = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 0.56), faceMat);
    frontLbl.position.set(0, 2.58, 0.068);
    const backLbl = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 0.56), faceMat);
    backLbl.rotation.y = Math.PI;
    backLbl.position.set(0, 2.58, -0.068);
    sGroup.add(base, pole, board, frontLbl, backLbl);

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
  return { animatedMarkers, ancientTreeMats };
}

// 8. 实景树种（水杉 + 法桐/银杏 + 滨湖垂柳）与双头球形校园路灯（对照 10/16/18/21号实景图）
// 构建球面柔化法线的多球簇蓬松树冠几何体（吉卜力/精致微缩沙盘核心技法，无硬棱角折面）
function buildFluffyClusterGeo(lobes, centerY, { detail = 2, swayBottom = 1.6, aoStrength = 0.34 } = {}) {
  const parts = [];
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const center = new THREE.Vector3(0, centerY, 0);

  for (const lobe of lobes) {
    const g = new THREE.IcosahedronGeometry(lobe.r, detail);
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i += 1) {
      v.fromBufferAttribute(pos, i);
      // 叶团起伏：大团 + 中团 + 碎叶尖三层叠加，打破机械圆球/光滑球感（均为坐标的确定函数，无接缝）
      const px = v.x;
      const py = v.y;
      const pz = v.z;
      const sd = lobe.seed;
      const lump = 1.0
        + 0.16 * Math.sin(px * 2.4 + sd) * Math.cos(pz * 2.8 - sd)
        + 0.085 * Math.sin(py * 5.2 + px * 4.6 + sd * 1.7) * Math.cos(pz * 4.9 - py * 3.1 + sd * 0.6)
        + 0.035 * Math.sin(px * 9.7 + pz * 8.3 + sd * 2.3) * Math.cos(py * 10.4 - pz * 7.1 + sd);
      v.multiplyScalar(lump);
      v.x = v.x * (lobe.sx ?? 1) + lobe.x;
      v.y = v.y * (lobe.sy ?? 1) + lobe.y;
      v.z = v.z * (lobe.sz ?? 1) + lobe.z;
      pos.setXYZ(i, v.x, v.y, v.z);

      // 球面法线融合：66% 朝向树冠中心外射 + 34% 局部球簇法线，兼顾绒软蓬松受光与叶团凹凸明暗
      n.fromBufferAttribute(norm, i);
      radial.copy(v).sub(center).normalize();
      n.multiplyScalar(0.34).addScaledVector(radial, 0.66).normalize();
      norm.setXYZ(i, n.x, n.y, n.z);

      // 顶点色承载垂直明暗梯度与冠心柔暗遮蔽 + 叶团凹凸明暗（凸起亮、凹缝暗），顶部微暖亮、底部偏冷深
      const heightRatio = Math.max(0, Math.min(1, (v.y - swayBottom) / Math.max(1.5, (centerY - swayBottom) * 2.15)));
      const shellDist = Math.min(1, v.distanceTo(center) / Math.max(1.2, lobe.r * 1.55));
      const clump = 1.0 + (lump - 1.0) * 1.4;
      const shade = ((1.0 - aoStrength) + aoStrength * (heightRatio * 0.68 + shellDist * 0.32)) * clump;
      colors[i * 3] = Math.min(1.26, shade * (0.95 + heightRatio * 0.14));
      colors[i * 3 + 1] = Math.min(1.26, shade * (0.98 + heightRatio * 0.08));
      colors[i * 3 + 2] = Math.min(1.2, shade * (1.03 - heightRatio * 0.10));
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  }
  return mergeSimpleGeometries(parts);
}

// 风格化微风树冠材质（保留原生 Three.js 阴影/IBL/雾效，叠加微风摇曳、日照顶亮与柔和冷蓝背阴）
function createFluffyFoliageMaterial(envUniforms, { windAmp = 0.16, windMinY = 2.0, roughness = 0.86 } = {}) {
  const cacheKey = `fluffy_foliage|${windAmp}|${windMinY}|${roughness}`;
  return getSharedEnvMat(cacheKey, () => {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness,
    metalness: 0.0,
    envMapIntensity: 0.55,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = envUniforms.uTime;
    shader.uniforms.uSunDir = envUniforms.uSunDir;
    shader.uniforms.uBacklightColor = envUniforms.uBacklightColor;
    shader.uniforms.uQuakeShake = envUniforms.uQuakeShake;
    shader.uniforms.uTornadoPos = envUniforms.uTornadoPos;
    shader.uniforms.uMudFlow = envUniforms.uMudFlow;
    shader.uniforms.uWindAmp = { value: windAmp };
    shader.uniforms.uWindMinY = { value: windMinY };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindAmp;
        uniform float uWindMinY;
        uniform float uQuakeShake;
        uniform vec4 uTornadoPos;
        uniform vec4 uMudFlow;
        varying vec3 vFoliageWorld;
        varying float vCanopyLocalY;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCanopyLocalY = position.y;
        vec4 fAnchor = vec4(0.0, 0.0, 0.0, 1.0);
        #ifdef USE_INSTANCING
          fAnchor = instanceMatrix * fAnchor;
        #endif
        vec3 fWorldAnchor = (modelMatrix * fAnchor).xyz;
        float swayFactor = smoothstep(uWindMinY, uWindMinY + 5.5, position.y);
        float phase = fWorldAnchor.x * 0.09 + fWorldAnchor.z * 0.075 + position.x * 0.25;
        float w1 = sin(uWindTime * 1.45 + phase);
        float w2 = cos(uWindTime * 2.35 + phase * 1.6 + position.y * 0.4) * 0.35;
        transformed.x += (w1 + w2) * uWindAmp * swayFactor;
        transformed.z += (w1 * 0.65 - w2 * 0.5) * uWindAmp * swayFactor;
        if (uQuakeShake > 0.001) {
          float qA = sin(uWindTime * 28.0 + phase * 3.1);
          float qB = cos(uWindTime * 33.0 + phase * 2.7);
          transformed.x += qA * uQuakeShake * swayFactor * 0.75;
          transformed.z += qB * uQuakeShake * swayFactor * 0.75;
        }
        if (uTornadoPos.w > 0.001) {
          vec2 toFunnel = uTornadoPos.xy - fWorldAnchor.xz;
          float td = length(toFunnel);
          float tMask = (1.0 - smoothstep(6.0, max(24.0, uTornadoPos.z), td)) * uTornadoPos.w;
          vec2 inwardDir = td > 0.001 ? toFunnel / td : vec2(0.0, 1.0);
          vec2 tangentDir = vec2(-inwardDir.y, inwardDir.x);
          vec2 bendDir = normalize(tangentDir * 0.72 + inwardDir * 0.55);
          float bendAmt = swayFactor * 3.6 * tMask;
          transformed.x += bendDir.x * bendAmt;
          transformed.z += bendDir.y * bendAmt;
          transformed.x += sin(uWindTime * 19.0 + phase * 4.7) * bendAmt * 0.32;
          transformed.z += cos(uWindTime * 23.0 + phase * 3.9) * bendAmt * 0.32;
        }
        if (uMudFlow.w > 0.001) {
          transformed.x += uMudFlow.x * swayFactor * 2.2 * uMudFlow.w;
          transformed.z += uMudFlow.y * swayFactor * 2.2 * uMudFlow.w;
        }`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 fInstPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fInstPos = instanceMatrix * fInstPos;
        #endif
        vFoliageWorld = (modelMatrix * fInstPos).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDir;
        uniform vec3 uBacklightColor;
        varying vec3 vFoliageWorld;
        varying float vCanopyLocalY;`
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        // 叶丛法线扰动：受光面出现细碎斑驳明暗，避免整团球面塑料高光
        vec3 leafNormalNoise = vec3(
          sin(vFoliageWorld.y * 4.1 + vFoliageWorld.z * 3.3),
          sin(vFoliageWorld.z * 4.4 + vFoliageWorld.x * 3.6),
          sin(vFoliageWorld.x * 4.8 + vFoliageWorld.y * 3.9)
        );
        normal = normalize(normal + (viewMatrix * vec4(leafNormalNoise, 0.0)).xyz * 0.34);`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // 叶丛斑驳（世界空间，米为单位）：大叶团 + 小叶簇两层叠加，打破光滑球面感
        float leafDapple1 = sin(vFoliageWorld.x * 3.2 + vFoliageWorld.z * 2.5) * cos(vFoliageWorld.y * 3.7 - vFoliageWorld.x * 1.9);
        float leafDapple2 = sin(vFoliageWorld.x * 7.6 + vFoliageWorld.y * 6.8) * cos(vFoliageWorld.z * 8.4 - vFoliageWorld.y * 5.6);
        float leafDapple = leafDapple1 * 0.68 + leafDapple2 * 0.32;
        diffuseColor.rgb *= (0.86 + leafDapple * 0.26);
        // 亮部偏暖黄绿、暗缝偏冷深绿
        diffuseColor.r *= (1.0 + leafDapple * 0.06);
        diffuseColor.b *= (1.0 - leafDapple * 0.09);`
      )
      .replace(
        '#include <dithering_fragment>',
        `// 逆光柔和叶片透射感（温暖通透）
        vec3 fView = normalize(cameraPosition - vFoliageWorld);
        float backLit = pow(max(dot(-fView, normalize(uSunDir)), 0.0), 3.5) * smoothstep(2.0, 7.5, vCanopyLocalY);
        gl_FragColor.rgb += uBacklightColor * backLit * 0.24;
        #include <dithering_fragment>`
      );
  };
  // 风幅/起摇高度已经是 uniform，key 不再带参数，全部树冠灌木共用同一程序
  mat.customProgramCacheKey = () => 'fluffy_foliage_v3';
  return mat;
  });
}

function distToPolyEdges(px, pz, ring) {
  let minD = Infinity;
  for (let i = 0, n = ring.length; i < n; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const d = distToSegment(px, pz, a[0], a[1], b[0], b[1]);
    if (d < minD) minD = d;
  }
  return minD;
}

function parkingLotToRing(lot) {
  const [cx, cz] = lot.位置 || [0, 0];
  const [w, d] = lot.尺寸 || [10, 6];
  const rot = lot.旋转 || 0;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const hw = w * 0.5;
  const hd = d * 0.5;
  return [
    [cx + (-hw) * c - (-hd) * s, cz + (-hw) * s + (-hd) * c],
    [cx + (hw) * c - (-hd) * s, cz + (hw) * s + (-hd) * c],
    [cx + (hw) * c - (hd) * s, cz + (hw) * s + (hd) * c],
    [cx + (-hw) * c - (hd) * s, cz + (-hw) * s + (hd) * c],
  ];
}

// 四层扬大特色植被系统：1.2m 涂白法桐/香樟、高耸水杉、层状雪松、滨水垂柳 + 三色修剪灌木群 + 墙根麦冬草带
function addInstancedFoliageAndLamps(group, data, bounds, envUniforms, bridges = []) {
  const boundary = data.校园边界?.[0]?.轮廓 || [];
  const bRings = data.建筑.filter((b) => b.轮廓 && b.轮廓.length >= 3).map((b) => b.轮廓);
  const sRings = (data.运动场 || []).filter((s) => s.轮廓 && s.轮廓.length >= 3).map((s) => s.轮廓);
  const wRings = (data.水系 || []).map((w) => w.轮廓);
  const pBoxes = (data.广场 || []).map((p) => ringBounds(p.轮廓));
  const parkingRings = (data.停车场 || []).map(parkingLotToRing);
  const exclPolys = (data.元信息?.禁树多边形 || []).filter((r) => Array.isArray(r) && r.length >= 3);
  for (const lm of data.地标 || []) {
    if (lm.类型 !== 'pergola' || !lm.位置) continue;
    const rot = lm.旋转 ?? -0.58;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const hw = 5.2;
    const hd = (lm.长度 || 28) * 0.5 + 4.5;
    const [cx, cz] = lm.位置;
    exclPolys.push([
      [cx + (-hw) * c + (-hd) * s, cz - (-hw) * s + (-hd) * c],
      [cx + hw * c + (-hd) * s, cz - hw * s + (-hd) * c],
      [cx + hw * c + hd * s, cz - hw * s + hd * c],
      [cx + (-hw) * c + hd * s, cz - (-hw) * s + hd * c],
    ]);
  }
  const treeGroves = data.元信息?.树林区块 || [];
  const roadSegments = [];
  for (const r of data.道路 || []) {
    const isCity = r.等级 && r.等级.startsWith('city_');
    const isFoot = r.等级 === 'footway' || r.等级 === 'path' || r.等级 === 'pedestrian';
    const hw = (r.宽度米 || 7) * 0.5 + (isCity ? 1.4 : isFoot ? 2.75 : 2.65);
    for (let i = 0; i < r.轮廓.length - 1; i += 1) {
      roadSegments.push([r.轮廓[i][0], r.轮廓[i][1], r.轮廓[i + 1][0], r.轮廓[i + 1][1], hw]);
    }
  }

  // 按“以画面精美优先”共识放宽旧版 165 棵上限；有卫星图精细树林区块时允许大型校区最高 2600 株（InstancedMesh 零额外 DrawCall，中/低画质自动缩减）
  const baseLimit = data.元信息?.树上限 || 165;
  const maxCap = treeGroves.length > 0 ? 2600 : 540;
  const treeLimit = Math.max(420, Math.min(maxCap, Math.round(baseLimit * 3.1)));
  const baseExclZones = data.元信息?.树避让区 || (
    data.元信息?.校区id === 'shouxi' ? [[64, 106, 114, 238]] : []
  );
  // 瘦西湖 078/079 临街底商前人行道与两楼巷道净空（防乔灌木穿入大门与巷内鸡排/蜜雪招牌）
  const exclZones = data.元信息?.校区id === 'shouxi'
    ? [...baseExclZones, [-152, -59.5, -32.5, -15.0]]
    : baseExclZones;
  const gPos = (data.校门 || []).map((g) => g.位置);
  const walkView = SCENIC_WALK_VIEWS[data.元信息?.校区id || ''] || null;
  const garageBoxes = (data.地下车库出入口 || []).map((g) => ringBounds(g.轮廓));
  const landmarkSpots = [];
  for (const lm of data.地标 || []) {
    if (!lm.位置 || lm.类型 === 'avenue') continue;
    const rad = lm.类型 === 'farmland'
      ? 13.0
      : lm.类型 === 'abstract_sculpture'
        ? 9.0
        : lm.类型 === 'yzj_calligraphy_sculpture'
          ? 8.5
          : (lm.类型 && lm.类型.startsWith('pavilion')) || lm.类型 === 'pergola'
            ? 9.0
            : 6.8;
    landmarkSpots.push([lm.位置[0], lm.位置[1], rad]);
  }
  for (const t of data.名木古树 || []) {
    if (t.位置) landmarkSpots.push([t.位置[0], t.位置[1], 5.6]);
  }

  const toBoxItem = (b, extra = {}) => ({ minX: b.minX, minY: b.minZ, maxX: b.maxX, maxY: b.maxZ, ...extra });
  const bBoxTree = new RBush();
  bBoxTree.load(bRings.map((ring) => toBoxItem(ringBounds(ring), { ring })));
  const sBoxTree = new RBush();
  sBoxTree.load(sRings.map((ring) => toBoxItem(ringBounds(ring), { ring })));
  const pBoxTree = new RBush();
  pBoxTree.load(pBoxes.map((b) => toBoxItem(b)));
  const parkingTree = new RBush();
  parkingTree.load(parkingRings.map((ring) => toBoxItem(ringBounds(ring), { ring })));
  const exclPolyTree = new RBush();
  exclPolyTree.load(exclPolys.map((ring) => toBoxItem(ringBounds(ring), { ring })));
  const garageBoxTree = new RBush();
  garageBoxTree.load(garageBoxes.map((b) => toBoxItem(b)));
  const wRingTree = new RBush();
  wRingTree.load(wRings.filter((r) => r && r.length >= 3).map((ring) => toBoxItem(ringBounds(ring), { ring })));
  const roadSegTree = new RBush();
  roadSegTree.load(roadSegments.map(([x1, z1, x2, z2, hw]) => ({
    minX: Math.min(x1, x2) - hw,
    minY: Math.min(z1, z2) - hw,
    maxX: Math.max(x1, x2) + hw,
    maxY: Math.max(z1, z2) + hw,
    x1, z1, x2, z2, hw,
  })));
  const landmarkTree = new RBush();
  landmarkTree.load(landmarkSpots.map(([lx, lz, lr]) => ({
    minX: lx - lr, minY: lz - lr, maxX: lx + lr, maxY: lz + lr, lx, lz, lr,
  })));

  function isSpotClear(x, z, pad = 2.6, allowNearPlaza = false, ignoreBoundary = false, waterPadOverride = null) {
    if (!ignoreBoundary && !pointInPoly(x, z, boundary)) return false;
    for (const [x1, x2, z1, z2] of exclZones) {
      if (x > x1 && x < x2 && z > z1 && z < z2) return false;
    }
    if (exclPolys.length > 0) {
      const epHits = exclPolyTree.search({ minX: x, minY: z, maxX: x, maxY: z });
      for (let i = 0; i < epHits.length; i += 1) {
        if (pointInPoly(x, z, epHits[i].ring)) return false;
      }
    }
    if (parkingRings.length > 0) {
      const pkPad = Math.min(1.4, pad);
      const pkHits = parkingTree.search({ minX: x - pkPad, minY: z - pkPad, maxX: x + pkPad, maxY: z + pkPad });
      for (let i = 0; i < pkHits.length; i += 1) {
        if (pointInPoly(x, z, pkHits[i].ring) || distToPolyEdges(x, z, pkHits[i].ring) < pkPad) return false;
      }
    }
    for (const [gx, gz] of gPos) {
      if (Math.hypot(x - gx, z - gz) < 19) return false;
    }
    const lHits = landmarkTree.search({ minX: x, minY: z, maxX: x, maxY: z });
    for (let i = 0; i < lHits.length; i += 1) {
      if (Math.hypot(x - lHits[i].lx, z - lHits[i].lz) < lHits[i].lr) return false;
    }
    if (garageBoxTree.collides({ minX: x - 3.5, minY: z - 3.5, maxX: x + 3.5, maxY: z + 3.5 })) return false;
    // 精确建筑多边形避让（先 R-Tree AABB 粗筛，再精确点内/边距判定，避免倾斜建筑外接盒误杀楼间真实绿带）
    const bHits = bBoxTree.search({ minX: x - pad, minY: z - pad, maxX: x + pad, maxY: z + pad });
    for (let i = 0; i < bHits.length; i += 1) {
      const bRing = bHits[i].ring;
      if (pointInPoly(x, z, bRing) || distToPolyEdges(x, z, bRing) < pad) return false;
    }
    // 精确运动场多边形避让（释放倾斜球场外侧的真实绿化带与林荫道）
    const sPad = Math.max(2.6, Math.min(3.8, pad * 0.78));
    const sHits = sBoxTree.search({ minX: x - sPad, minY: z - sPad, maxX: x + sPad, maxY: z + sPad });
    for (let i = 0; i < sHits.length; i += 1) {
      const sRing = sHits[i].ring;
      if (pointInPoly(x, z, sRing) || distToPolyEdges(x, z, sRing) < sPad) return false;
    }
    if (!allowNearPlaza && pBoxTree.collides({ minX: x - 0.8, minY: z - 0.8, maxX: x + 0.8, maxY: z + 0.8 })) return false;
    const wPad = Math.max(3.6, waterPadOverride ?? Math.max(3.6, Math.min(4.6, pad)));
    const wHits = wRingTree.search({ minX: x - wPad, minY: z - wPad, maxX: x + wPad, maxY: z + wPad });
    for (let i = 0; i < wHits.length; i += 1) {
      const wRing = wHits[i].ring;
      if (pointInPoly(x, z, wRing) || distToPolyEdges(x, z, wRing) < wPad) return false;
    }
    const rHits = roadSegTree.search({ minX: x, minY: z, maxX: x, maxY: z });
    for (let i = 0; i < rHits.length; i += 1) {
      const seg = rHits[i];
      if (distToSegment(x, z, seg.x1, seg.z1, seg.x2, seg.z2) < seg.hw) return false;
    }
    if (pointNearBridges(x, z, bridges, 3.0, 2.2)) return false;
    if (pointInWalkSightline(x, z, walkView, 9.5, 6.2)) return false;
    return true;
  }

  let seed = 20261125;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const broadleaf = []; // 法桐 / 香樟（行道树带 1.2m 石灰刷白）
  const willows = [];   // 滨水垂柳
  const conifers = [];  // 高耸尖塔水杉
  const cedars = [];    // 层状宽冠雪松
  const shrubs = [];    // 三色修剪灌木（深绿黄杨 / 红叶石楠 / 金叶女贞）
  const grassClumps = []; // 建筑墙脚、路缘、湖岸麦冬草带

  const allTreePos = [];
  const placedTreeTree = new RBush();
  const pushTreePos = (tx, tz) => {
    allTreePos.push([tx, tz]);
    placedTreeTree.insert({ minX: tx, minY: tz, maxX: tx, maxY: tz, tx, tz });
  };
  function tooCloseToTree(tx, tz, minD) {
    const hits = placedTreeTree.search({ minX: tx - minD, minY: tz - minD, maxX: tx + minD, maxY: tz + minD });
    for (let i = 0; i < hits.length; i += 1) {
      if (Math.hypot(hits[i].tx - tx, hits[i].tz - tz) < minD) return true;
    }
    return false;
  }

  // (B) 沿湖岸与河岸点缀垂柳与滨水麦冬草
  for (const water of data.水系 || []) {
    const c = ringCenter(water.轮廓);
    const step = water.类型 === 'outer_river' ? 2 : 1;
    for (let i = 0; i < water.轮廓.length; i += step) {
      const [wx, wz] = water.轮廓[i];
      const vx = wx - c.x;
      const vz = wz - c.z;
      const len = Math.hypot(vx, vz) || 1;
      const ox = vx / len;
      const oz = vz / len;
      const tx = wx + ox * 3.4;
      const tz = wz + oz * 3.4;
      if (isSpotClear(tx, tz, 2.8) && !tooCloseToTree(tx, tz, 8.2)) {
        willows.push({ x: tx, z: tz, scale: 0.92 + rand() * 0.36, yaw: Math.atan2(-ox, -oz) });
        pushTreePos(tx, tz);
      }
      // 岸边麦冬草簇
      const gx = wx + ox * 1.9;
      const gz = wz + oz * 1.9;
      if (pointInPoly(gx, gz, boundary) && !pointInPoly(gx, gz, water.轮廓) && grassClumps.length < 620) {
        grassClumps.push({ x: gx, z: gz, scale: 0.85 + rand() * 0.55 });
      }
    }
  }

  const pushSpeciesTree = (tx, tz, species = 'mixed', scaleBias = 1.0) => {
    const rPick = rand();
    if (species === 'avenue') {
      const isAutumn = rand() > 0.86;
      broadleaf.push({ x: tx, z: tz, scale: (0.94 + rand() * 0.36) * scaleBias, type: isAutumn ? 'autumn' : 'avenue', whitewash: true });
    } else if (species === 'conifer') {
      conifers.push({ x: tx, z: tz, scale: (0.88 + rand() * 0.48) * scaleBias });
    } else if (species === 'cedar') {
      cedars.push({ x: tx, z: tz, scale: (0.88 + rand() * 0.38) * scaleBias });
    } else if (species === 'broadleaf') {
      const isAutumn = rand() > 0.88;
      broadleaf.push({ x: tx, z: tz, scale: (0.88 + rand() * 0.44) * scaleBias, type: isAutumn ? 'autumn' : 'camphor', whitewash: rand() > 0.5 });
    } else {
      if (rPick < 0.22) {
        conifers.push({ x: tx, z: tz, scale: (0.88 + rand() * 0.50) * scaleBias });
      } else if (rPick < 0.36) {
        cedars.push({ x: tx, z: tz, scale: (0.88 + rand() * 0.40) * scaleBias });
      } else {
        const isAutumn = rand() > 0.87;
        broadleaf.push({ x: tx, z: tz, scale: (0.86 + rand() * 0.48) * scaleBias, type: isAutumn ? 'autumn' : 'camphor', whitewash: rand() > 0.52 });
      }
    }
    pushTreePos(tx, tz);
  };

  // (B2) 卫星图校准的精细林带与密林区块（最高优先级，确保核心林带、特色树种与密林方阵不被干道行道树抢占配额）
  for (const grove of treeGroves) {
    if (allTreePos.length >= treeLimit) break;
    const pts = grove.轮廓;
    if (!Array.isArray(pts) || pts.length < 2) continue;
    const kind = grove.类型 || 'grove';
    const species = grove.树种 || 'mixed';
    const scaleBias = grove.缩放 || 1.0;
    const ignoreBoundary = Boolean(grove.含校外飞地);
    const waterPad = grove.水净距 ?? null;
    if (kind === 'line') {
      const step = grove.间距 || 9.5;
      const offset = grove.双侧偏移 || 0;
      const minD = grove.最小树距 ?? Math.max(4.4, step * 0.62);
      const sides = offset > 0.1 ? [-1, 1] : [0];
      for (let i = 0; i < pts.length - 1 && allTreePos.length < treeLimit; i += 1) {
        const [x1, z1] = pts[i];
        const [x2, z2] = pts[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        if (len < 3) continue;
        const nx = -dz / len;
        const nz = dx / len;
        for (let d = Math.min(3.5, step * 0.4); d < len - 1.5 && allTreePos.length < treeLimit; d += step) {
          const bx = x1 + (dx * d) / len;
          const bz = z1 + (dz * d) / len;
          for (const side of sides) {
            const tx = bx + nx * offset * side + (rand() - 0.5) * 0.8;
            const tz = bz + nz * offset * side + (rand() - 0.5) * 0.8;
            const linePad = grove.建筑净距 ?? 4.4;
            if (isSpotClear(tx, tz, linePad, false, ignoreBoundary, waterPad) && !tooCloseToTree(tx, tz, minD)) {
              pushSpeciesTree(tx, tz, species, scaleBias);
            }
          }
        }
      }
    } else if (pts.length >= 3) {
      const step = grove.间距 || 6.4;
      const density = grove.密度 ?? 0.92;
      const minD = grove.最小树距 ?? Math.max(4.2, step * 0.72);
      const pad = grove.建筑净距 ?? 4.4;
      const gb = ringBounds(pts);
      for (let gx = gb.minX + step * 0.35; gx <= gb.maxX && allTreePos.length < treeLimit; gx += step) {
        for (let gz = gb.minZ + step * 0.35; gz <= gb.maxZ && allTreePos.length < treeLimit; gz += step) {
          if (rand() > density) continue;
          const tx = gx + (rand() - 0.5) * step * 0.62;
          const tz = gz + (rand() - 0.5) * step * 0.62;
          if (!pointInPoly(tx, tz, pts)) continue;
          if (isSpotClear(tx, tz, pad, false, ignoreBoundary, waterPad) && !tooCloseToTree(tx, tz, minD)) {
            pushSpeciesTree(tx, tz, species, scaleBias);
          }
        }
      }
    }
  }

  const coniferTree = new RBush();
  coniferTree.load(conifers.map((c) => ({ minX: c.x, minY: c.z, maxX: c.x, maxY: c.z, x: c.x, z: c.z })));
  const nearConiferAvenue = (tx, tz, rad = 14.5) => {
    const hits = coniferTree.search({ minX: tx - rad, minY: tz - rad, maxX: tx + rad, maxY: tz + rad });
    for (let i = 0; i < hits.length; i += 1) {
      if (Math.hypot(hits[i].x - tx, hits[i].z - tz) < rad) return true;
    }
    return false;
  };

  // (A) 干道两侧浓密法桐林荫大道（贴近实景；有卫星图树林区块时跳过窄步道与水杉林荫大道范围，防阔叶树遮挡白砖步径与水杉列阵）
  for (const r of data.道路 || []) {
    if (allTreePos.length >= treeLimit) break;
    if (r.等级 && r.等级.startsWith('city_')) continue;
    const isFoot = r.等级 === 'footway' || r.等级 === 'path' || r.等级 === 'pedestrian';
    if (treeGroves.length > 0 && isFoot) continue;
    const offset = (r.宽度米 || 8) * 0.5 + 3.05;
    const isMain = r.等级 === 'primary_campus' || r.等级 === 'secondary_campus';
    const treeStep = isMain ? 16.5 : 22.5;

    for (let i = 0; i < r.轮廓.length - 1 && allTreePos.length < treeLimit; i += 1) {
      const [x1, z1] = r.轮廓[i];
      const [x2, z2] = r.轮廓[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 10) continue;
      const nx = -dz / len;
      const nz = dx / len;

      for (let d = 7; d < len - 5 && allTreePos.length < treeLimit; d += treeStep) {
        const bx = x1 + (dx * d) / len;
        const bz = z1 + (dz * d) / len;
        for (const side of [-1, 1]) {
          if (allTreePos.length >= treeLimit) break;
          const tx = bx + nx * offset * side;
          const tz = bz + nz * offset * side;
          if (treeGroves.length > 0 && nearConiferAvenue(tx, tz, 14.5)) continue;
          if (isSpotClear(tx, tz, 4.8) && !tooCloseToTree(tx, tz, 7.2)) {
            const isAutumnAccent = rand() > 0.84;
            broadleaf.push({ x: tx, z: tz, scale: 0.92 + rand() * 0.36, type: isAutumnAccent ? 'autumn' : 'avenue', whitewash: true });
            pushTreePos(tx, tz);
          }
        }
      }
    }
  }

  // (C) 校园绿地与院落林冠填充（成簇混植法桐/香樟、高耸水杉、层状雪松）
  const fallbackCap = treeGroves.length > 0 ? Math.min(treeLimit, allTreePos.length + 110) : treeLimit;
  for (let attempt = 0; attempt < 1600 && allTreePos.length < fallbackCap; attempt += 1) {
    const tx = bounds.minX + 8 + rand() * (bounds.width - 16);
    const tz = bounds.minZ + 8 + rand() * (bounds.depth - 16);
    if (isSpotClear(tx, tz, 4.2) && !tooCloseToTree(tx, tz, 8.8)) {
      pushSpeciesTree(tx, tz, 'mixed', 1.0);
    }
  }

  // (D) 扬大实景三色修剪灌木带（深绿黄杨 + 酒红红叶石楠 + 金黄金叶女贞）与建筑墙脚麦冬草
  for (const g of data.绿地 || []) {
    const gb = ringBounds(g.轮廓);
    const targetClusters = Math.min(28, Math.max(6, Math.round((gb.width * gb.depth) / 190)));
    for (let k = 0; k < targetClusters && shrubs.length < 440; k += 1) {
      const sx = gb.minX + 1.5 + rand() * Math.max(1, gb.width - 3);
      const sz = gb.minZ + 1.5 + rand() * Math.max(1, gb.depth - 3);
      if (!pointInPoly(sx, sz, g.轮廓) || !isSpotClear(sx, sz, 1.4, true)) continue;
      const colorGroup = k % 5 === 0 ? 'photinia' : k % 5 === 1 ? 'golden' : 'boxwood';
      // 以 2–3 株紧邻成簇构成园林色块
      const subCount = 2 + (rand() > 0.55 ? 1 : 0);
      for (let m = 0; m < subCount && shrubs.length < 440; m += 1) {
        const ox = (rand() - 0.5) * 2.2;
        const oz = (rand() - 0.5) * 2.2;
        const shx = sx + ox;
        const shz = sz + oz;
        if (isSpotClear(shx, shz, 0.85, true)) {
          shrubs.push({ x: shx, z: shz, scale: 0.72 + rand() * 0.52, kind: colorGroup });
        }
      }
    }
  }
  // 建筑墙根柔化灌木与麦冬草带（消除建筑与地面生硬直角接缝；跳过瘦西湖 078/079 临街底商硬质铺装）
  for (const b of data.建筑 || []) {
    if (data.元信息?.校区id === 'shouxi' && /^(078|079)/.test(b.名称 || '')) continue;
    const ring = b.轮廓;
    if (!ring || ring.length < 3) continue;
    const c = ringCenter(ring);
    for (let i = 0; i < ring.length && grassClumps.length < 620; i += 2) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      if (Math.hypot(x2 - x1, z2 - z1) < 5.5) continue;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      const vx = mx - c.x;
      const vz = mz - c.z;
      const vl = Math.hypot(vx, vz) || 1;
      const gx = mx + (vx / vl) * 1.15;
      const gz = mz + (vz / vl) * 1.15;
      if (isSpotClear(gx, gz, 0.3, false)) {
        grassClumps.push({ x: gx, z: gz, scale: 0.8 + rand() * 0.48 });
        if (rand() > 0.62 && shrubs.length < 480) {
          const shx = mx + (vx / vl) * 1.85;
          const shz = mz + (vz / vl) * 1.85;
          if (isSpotClear(shx, shz, 0.85, false)) {
            shrubs.push({
              x: shx,
              z: shz,
              scale: 0.68 + rand() * 0.36,
              kind: rand() > 0.66 ? 'photinia' : rand() > 0.45 ? 'golden' : 'boxwood',
            });
          }
        }
      }
    }
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const trunkMat = getBarkMaterial('platanus', envUniforms);
  const coniferTrunkMat = getBarkMaterial('cedar', envUniforms);
  const limeTrunkMat = getBarkMaterial('whitewash', envUniforms);
  const trunkMatVC = getBarkMaterial('platanus', envUniforms, { vertexColors: true });
  const coniferTrunkMatVC = getBarkMaterial('cedar', envUniforms, { vertexColors: true });
  const limeTrunkMatVC = getBarkMaterial('whitewash', envUniforms, { vertexColors: true });
  const broadleafMat = createRealisticFoliageMaterial(envUniforms, { species: 'broadleaf', windAmp: 0.18, windMinY: 2.2, alphaTest: 0.42, roughness: 0.74, deciduous: true });
  const metasequoiaMat = createRealisticFoliageMaterial(envUniforms, { species: 'metasequoia', windAmp: 0.16, windMinY: 2.8, alphaTest: 0.40, roughness: 0.76, deciduous: true });
  const cedarMat = createRealisticFoliageMaterial(envUniforms, { species: 'cedar', windAmp: 0.12, windMinY: 2.4, alphaTest: 0.42, roughness: 0.78, deciduous: false });
  const willowMat = createRealisticFoliageMaterial(envUniforms, { species: 'willow', windAmp: 0.24, windMinY: 1.4, alphaTest: 0.38, roughness: 0.72, deciduous: true });
  const shrubMat = createRealisticFoliageMaterial(envUniforms, { species: 'shrub', windAmp: 0.055, windMinY: 0.15, alphaTest: 0.44, roughness: 0.80, deciduous: false });
  const qualityScalableMeshes = [];
  let crownInstRef = null;
  let broadleafLod = null;
  let willowLod = null;
  let coniferLod = null;
  let cedarLod = null;
  let shrubLodRef = null;
  let tuftLodRef = null;
  const treeLods = [];
  // 摄影级透明枝叶卡面植被管理器（统一负责 setSeason 换色与 setQuality 密度裁剪）
  const makeTreeLod = (list, crownInst, kind = 'tree') => {
    const cols = [];
    const state = { limit: list.length };
    const apply = () => {
      const n = Math.max(1, Math.min(state.limit, cols.length));
      for (let i = 0; i < n; i += 1) crownInst.setColorAt(i, cols[i]);
      crownInst.count = n;
      if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    };
    const lod = { list, cols, state, apply, crownInst, kind };
    treeLods.push(lod);
    return lod;
  };
  let willowInstRef = null;
  let cCrownRef = null;
  let ceCrownRef = null;
  let shrubInstRef = null;
  let tuftInstRef = null;

  const broadleafVariants = [];
  // 1) 阔叶乔木（法桐 / 香樟 / 银杏秋叶）：真树皮分枝树干 + 摄影级 38 卡曲面叶簇 + 做旧石灰刷白基部
  if (broadleaf.length > 0) {
    const blBroadA = getBlenderTreePartsSync('tree_broadleaf_a');
    const blBroadB = getBlenderTreePartsSync('tree_broadleaf_b');
    const palette = {
      avenue: ['#648647', '#749650', '#54763e', '#82a256'],
      camphor: ['#527440', '#608448', '#6f9250', '#486839'],
      autumn: ['#a88c44', '#9e7c3a', '#b6984c', '#8e7438'],
    };

    if (
      blBroadA?.trunkBaseGeo && blBroadA?.trunkUpperGeo && blBroadA?.crownGeo &&
      blBroadB?.trunkBaseGeo && blBroadB?.trunkUpperGeo && blBroadB?.crownGeo
    ) {
      const avenueList = [];
      const groveList = [];
      broadleaf.forEach((t, origIdx) => {
        const item = { ...t, origIdx };
        if (t.type === 'avenue') avenueList.push(item);
        else groveList.push(item);
      });
      for (const { items, bl } of [
        { items: avenueList, bl: blBroadA },
        { items: groveList, bl: blBroadB },
      ]) {
        if (items.length === 0) continue;
        const variantCount = items.length;
        const trunkInst = new THREE.InstancedMesh(bl.trunkUpperGeo, trunkMatVC, variantCount);
        const limeInst = new THREE.InstancedMesh(bl.trunkBaseGeo, limeTrunkMatVC, variantCount);
        const barkBaseInst = new THREE.InstancedMesh(bl.trunkBaseGeo, trunkMatVC, variantCount);
        const crownInst = new THREE.InstancedMesh(bl.crownGeo, broadleafMat, variantCount);
        crownInst.frustumCulled = false;
        const lod = makeTreeLod(items, crownInst, 'broadleaf');
        if (!broadleafLod) broadleafLod = lod;
        if (!crownInstRef) crownInstRef = crownInst;
        trunkInst.castShadow = true;
        crownInst.castShadow = true;
        crownInst.receiveShadow = true;

        let lIdx = 0;
        let bIdx = 0;
        const limeParentIndices = [];
        const barkParentIndices = [];
        items.forEach((t, idx) => {
          const s = t.scale;
          const yaw = rand() * Math.PI * 2;
          dummy.position.set(t.x, 0, t.z);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.set(s, s, s);
          dummy.updateMatrix();
          trunkInst.setMatrixAt(idx, dummy.matrix);
          crownInst.setMatrixAt(idx, dummy.matrix);

          if (t.whitewash) {
            limeInst.setMatrixAt(lIdx, dummy.matrix);
            limeParentIndices.push(idx);
            lIdx += 1;
          } else {
            barkBaseInst.setMatrixAt(bIdx, dummy.matrix);
            barkParentIndices.push(idx);
            bIdx += 1;
          }

          const origIdx = t.origIdx ?? idx;
          const tones = palette[t.type] || palette.camphor;
          color.set(tones[origIdx % tones.length]);
          color.offsetHSL((rand() - 0.5) * 0.025, (rand() - 0.5) * 0.04, (rand() - 0.5) * 0.04);
          lod.cols.push(color.clone());
          crownInst.setColorAt(idx, color);
        });

        trunkInst.instanceMatrix.needsUpdate = true;
        trunkInst.castShadow = true;
        group.add(trunkInst, crownInst);
        lod.apply();
        qualityScalableMeshes.push({ mesh: trunkInst, full: variantCount });
        if (lIdx > 0) {
          limeInst.count = lIdx;
          limeInst.instanceMatrix.needsUpdate = true;
          limeInst.castShadow = true;
          group.add(limeInst);
          qualityScalableMeshes.push({ mesh: limeInst, full: lIdx, parentMesh: trunkInst, parentIndices: limeParentIndices });
        } else {
          limeInst.count = 0;
        }
        if (bIdx > 0) {
          barkBaseInst.count = bIdx;
          barkBaseInst.instanceMatrix.needsUpdate = true;
          group.add(barkBaseInst);
          qualityScalableMeshes.push({ mesh: barkBaseInst, full: bIdx, parentMesh: trunkInst, parentIndices: barkParentIndices });
        } else {
          barkBaseInst.count = 0;
        }
        broadleafVariants.push({ items, lod, crownInst });
      }
    } else {
      const count = broadleaf.length;
      const upperTrunkGeo = buildBranchTrunkGeometry({ trunkH: 3.5, trunkR: 0.28, baseY: 1.22, branches: 6, branchStartY: 3.4, branchLen: 1.85, seed: 11 });
      const trunkInst = new THREE.InstancedMesh(upperTrunkGeo, trunkMat, count);

      const whitewashed = broadleaf.filter((t) => t.whitewash);
      const baseBark = broadleaf.filter((t) => !t.whitewash);
      const lowerGeo = new THREE.CylinderGeometry(0.27, 0.36, 1.32, 8);
      lowerGeo.translate(0, 0.66, 0);
      const limeInst = whitewashed.length > 0 ? new THREE.InstancedMesh(lowerGeo, limeTrunkMat, whitewashed.length) : null;
      const barkBaseInst = baseBark.length > 0 ? new THREE.InstancedMesh(lowerGeo, trunkMat, baseBark.length) : null;

      const crownGeo = buildBroadleafCanopyCardsGeo(101);
      const crownInst = new THREE.InstancedMesh(crownGeo, broadleafMat, count);
      crownInst.frustumCulled = false;
      const lod = makeTreeLod(broadleaf, crownInst, 'broadleaf');
      broadleafLod = lod;
      trunkInst.castShadow = true;
      crownInst.castShadow = true;
      crownInst.receiveShadow = true;

      let lIdx = 0;
      let bIdx = 0;
      const limeParentIndices = [];
      const barkParentIndices = [];
      broadleaf.forEach((t, idx) => {
        const s = t.scale;
        const yaw = rand() * Math.PI * 2;
        dummy.position.set(t.x, 0, t.z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);
        crownInst.setMatrixAt(idx, dummy.matrix);

        if (t.whitewash && limeInst) {
          limeInst.setMatrixAt(lIdx, dummy.matrix);
          limeParentIndices.push(idx);
          lIdx += 1;
        } else if (barkBaseInst) {
          barkBaseInst.setMatrixAt(bIdx, dummy.matrix);
          barkParentIndices.push(idx);
          bIdx += 1;
        }

        const tones = palette[t.type] || palette.camphor;
        color.set(tones[idx % tones.length]);
        color.offsetHSL((rand() - 0.5) * 0.025, (rand() - 0.5) * 0.04, (rand() - 0.5) * 0.04);
        lod.cols.push(color.clone());
        crownInst.setColorAt(idx, color);
      });

      trunkInst.instanceMatrix.needsUpdate = true;
      crownInstRef = crownInst;
      group.add(trunkInst, crownInst);
      lod.apply();
      qualityScalableMeshes.push({ mesh: trunkInst, full: count });
      if (limeInst) {
        limeInst.instanceMatrix.needsUpdate = true;
        limeInst.castShadow = true;
        group.add(limeInst);
        qualityScalableMeshes.push({ mesh: limeInst, full: whitewashed.length, parentMesh: trunkInst, parentIndices: limeParentIndices });
      }
      if (barkBaseInst) {
        barkBaseInst.instanceMatrix.needsUpdate = true;
        group.add(barkBaseInst);
        qualityScalableMeshes.push({ mesh: barkBaseInst, full: baseBark.length, parentMesh: trunkInst, parentIndices: barkParentIndices });
      }
      broadleafVariants.push({ items: broadleaf.map((t, origIdx) => ({ ...t, origIdx })), lod, crownInst });
    }
  }

  // 2) 滨水垂柳（柔和斜干 + 自然垂坠羽状柳帘）
  if (willows.length > 0) {
    const count = willows.length;
    const blW = getBlenderTreePartsSync('tree_willow');
    const useBlW = Boolean(blW?.trunkGeo && blW?.crownGeo);
    const wTrunkGeo = useBlW ? blW.trunkGeo : buildBranchTrunkGeometry({ trunkH: 3.8, trunkR: 0.25, baseY: 0.0, branches: 5, branchStartY: 2.9, branchLen: 1.65, seed: 23 });
    if (!useBlW) wTrunkGeo.rotateX(0.14);
    const wTrunkInst = new THREE.InstancedMesh(wTrunkGeo, useBlW ? trunkMatVC : trunkMat, count);

    const willowGeo = useBlW ? blW.crownGeo : buildWillowCanopyCardsGeo(404);
    const willowInst = new THREE.InstancedMesh(willowGeo, willowMat, count);
    willowInst.frustumCulled = false;
    const wLod = makeTreeLod(willows, willowInst, 'willow');
    willowLod = wLod;
    wTrunkInst.castShadow = true;
    willowInst.castShadow = true;
    willowInst.receiveShadow = true;

    const wPal = ['#6d8a4b', '#7a9855', '#5f7d41'];
    willows.forEach((t, idx) => {
      const s = t.scale;
      dummy.position.set(t.x, 0, t.z);
      dummy.rotation.set(0, t.yaw, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      wTrunkInst.setMatrixAt(idx, dummy.matrix);
      willowInst.setMatrixAt(idx, dummy.matrix);
      color.set(wPal[idx % wPal.length]);
      willowInst.setColorAt(idx, color);
      wLod.cols.push(color.clone());
    });
    wTrunkInst.instanceMatrix.needsUpdate = true;
    willowInstRef = willowInst;
    group.add(wTrunkInst, willowInst);
    wLod.apply();
    qualityScalableMeshes.push({ mesh: wTrunkInst, full: count });
  }

  // 3) 挺拔多阶羽状水杉林（高 12–18m，真树皮纵裂树干 + 38 片层叠羽叶卡）
  if (conifers.length > 0) {
    const count = conifers.length;
    const blM = getBlenderTreePartsSync('tree_metasequoia');
    const useBlM = Boolean(blM?.trunkGeo && blM?.crownGeo);
    const cTrunkGeo = useBlM ? blM.trunkGeo : buildBranchTrunkGeometry({ trunkH: 12.65, trunkR: 0.30, topRadiusRatio: 0.08, baseY: 0.0, branches: 14, branchStartY: 3.4, branchSpanY: 8.2, branchLen: 1.55, taperBranches: true, seed: 37, barkRepeatY: 4.5 });
    const cTrunk = new THREE.InstancedMesh(cTrunkGeo, useBlM ? coniferTrunkMatVC : coniferTrunkMat, count);

    const metasequoiaGeo = useBlM ? blM.crownGeo : buildMetasequoiaCanopyCardsGeo(202);
    const cCrown = new THREE.InstancedMesh(metasequoiaGeo, metasequoiaMat, count);
    cCrown.frustumCulled = false;
    const cLod = makeTreeLod(conifers, cCrown, 'conifer');
    coniferLod = cLod;
    cTrunk.castShadow = true;
    cCrown.castShadow = true;
    cCrown.receiveShadow = true;

    const mPal = ['#587c42', '#668c4c', '#4c6f3a', '#729652'];
    conifers.forEach((t, idx) => {
      const s = t.scale;
      dummy.position.set(t.x, 0, t.z);
      dummy.rotation.set(0, idx * 0.85, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      cTrunk.setMatrixAt(idx, dummy.matrix);
      cCrown.setMatrixAt(idx, dummy.matrix);
      color.set(mPal[idx % mPal.length]);
      cCrown.setColorAt(idx, color);
      cLod.cols.push(color.clone());
    });
    cTrunk.instanceMatrix.needsUpdate = true;
    cCrownRef = cCrown;
    group.add(cTrunk, cCrown);
    cLod.apply();
    qualityScalableMeshes.push({ mesh: cTrunk, full: count });
  }

  // 4) 宽展层状雪松（深墨松绿，真松针枝盘）
  if (cedars.length > 0) {
    const count = cedars.length;
    const blCe = getBlenderTreePartsSync('tree_cedar');
    const useBlCe = Boolean(blCe?.trunkGeo && blCe?.crownGeo);
    const ceTrunkGeo = useBlCe ? blCe.trunkGeo : buildBranchTrunkGeometry({ trunkH: 9.45, trunkR: 0.34, topRadiusRatio: 0.08, baseY: 0.0, branches: 12, branchStartY: 2.7, branchSpanY: 5.8, branchLen: 1.85, taperBranches: true, seed: 53, barkRepeatY: 3.5 });
    const ceTrunk = new THREE.InstancedMesh(ceTrunkGeo, useBlCe ? coniferTrunkMatVC : coniferTrunkMat, count);

    const cedarGeo = useBlCe ? blCe.crownGeo : buildCedarCanopyCardsGeo(303);
    const ceCrown = new THREE.InstancedMesh(cedarGeo, cedarMat, count);
    ceCrown.frustumCulled = false;
    const ceLod = makeTreeLod(cedars, ceCrown, 'cedar');
    cedarLod = ceLod;
    ceTrunk.castShadow = true;
    ceCrown.castShadow = true;
    ceCrown.receiveShadow = true;

    const cePal = ['#3e633b', '#497044', '#355834'];
    cedars.forEach((t, idx) => {
      const s = t.scale;
      dummy.position.set(t.x, 0, t.z);
      dummy.rotation.set(0, idx * 1.13, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      ceTrunk.setMatrixAt(idx, dummy.matrix);
      ceCrown.setMatrixAt(idx, dummy.matrix);
      color.set(cePal[idx % cePal.length]);
      ceCrown.setColorAt(idx, color);
      ceLod.cols.push(color.clone());
    });
    ceTrunk.instanceMatrix.needsUpdate = true;
    ceCrownRef = ceCrown;
    group.add(ceTrunk, ceCrown);
    ceLod.apply();
    qualityScalableMeshes.push({ mesh: ceTrunk, full: count });
  }

  // 5) 三色修剪灌木叶簇（深绿海桐/黄杨 + 沉稳酒红红叶石楠 + 柔和金叶女贞）
  if (shrubs.length > 0) {
    const count = shrubs.length;
    const shrubGeo = buildShrubCardsGeo(505);
    const shrubInst = new THREE.InstancedMesh(shrubGeo, shrubMat, count);
    shrubInst.frustumCulled = false;
    shrubInst.userData.skipWaterReflection = true;
    const shrubLod = makeTreeLod(shrubs, shrubInst, 'shrub');
    shrubLodRef = shrubLod;
    shrubInst.castShadow = true;
    shrubInst.receiveShadow = true;

    const shrubPal = {
      boxwood: ['#39592e', '#436636', '#304e28'],
      photinia: ['#68343b', '#753d44', '#5b2c33'],
      golden: ['#8c9a3d', '#99a646', '#7e8c36'],
    };
    shrubs.forEach((sh, idx) => {
      const s = sh.scale;
      dummy.position.set(sh.x, 0.04, sh.z);
      dummy.rotation.set(0, idx * 1.61, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      shrubInst.setMatrixAt(idx, dummy.matrix);
      const pal = shrubPal[sh.kind] || shrubPal.boxwood;
      color.set(pal[idx % pal.length]);
      shrubInst.setColorAt(idx, color);
      shrubLod.cols.push(color.clone());
    });
    shrubInst.instanceMatrix.needsUpdate = true;
    shrubInstRef = shrubInst;
    group.add(shrubInst);
    shrubLod.apply();
  }

  // 6) 墙根与水岸柔化麦冬草簇
  if (grassClumps.length > 0) {
    const count = grassClumps.length;
    const tuftGeo = buildGrassTuftCardsGeo(606);
    const tuftInst = new THREE.InstancedMesh(tuftGeo, shrubMat, count);
    tuftInst.frustumCulled = false;
    tuftInst.userData.skipWaterReflection = true;
    const tuftLod = makeTreeLod(grassClumps, tuftInst, 'tuft');
    tuftLodRef = tuftLod;
    tuftInst.receiveShadow = true;
    const tPal = ['#3d6131', '#486e39', '#34552a'];
    grassClumps.forEach((gc, idx) => {
      const s = gc.scale;
      dummy.position.set(gc.x, 0.02, gc.z);
      dummy.rotation.set(0, idx * 2.1, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      tuftInst.setMatrixAt(idx, dummy.matrix);
      color.set(tPal[idx % tPal.length]);
      tuftInst.setColorAt(idx, color);
      tuftLod.cols.push(color.clone());
    });
    tuftInst.instanceMatrix.needsUpdate = true;
    tuftInstRef = tuftInst;
    group.add(tuftInst);
    tuftLod.apply();
  }

  const hash01 = (n) => (((n * 2654435761) >>> 0) / 4294967296);

  // 7) 季节限定地面落叶/落花地毯（程序化散落叶片/花瓣羽化贴图 + 单 InstancedMesh 合批，无生硬圆盘边界）
  function createScatteredCarpetTexture(kind) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    let s = kind === 'petal' ? 7731 : 4419;
    const r = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const tones = kind === 'petal'
      ? ['#fde6ee', '#f8bfd2', '#fff3f7', '#f2a4bc']
      : ['#f2cc48', '#e5b232', '#d47c2a', '#fae07a', '#bf5b28'];
    // 柔雾底色斑驳，帮助边缘与草坪自然过渡
    const bg = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
    bg.addColorStop(0.0, kind === 'petal' ? 'rgba(248, 200, 218, 0.28)' : 'rgba(224, 174, 54, 0.34)');
    bg.addColorStop(0.55, kind === 'petal' ? 'rgba(248, 200, 218, 0.12)' : 'rgba(210, 148, 42, 0.14)');
    bg.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 128);

    const count = kind === 'petal' ? 140 : 165;
    for (let i = 0; i < count; i += 1) {
      const ang = r() * Math.PI * 2;
      const dist = Math.sqrt(r()) * 54;
      const x = 64 + Math.cos(ang) * dist;
      const y = 64 + Math.sin(ang) * dist;
      const edgeFade = Math.max(0.25, 1 - dist / 60);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(r() * Math.PI * 2);
      ctx.globalAlpha = (0.58 + r() * 0.42) * edgeFade;
      ctx.fillStyle = tones[Math.floor(r() * tones.length)];
      if (kind === 'petal') {
        ctx.beginPath();
        ctx.ellipse(0, 0, 2.2 + r() * 1.8, 1.3 + r() * 1.1, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 银杏扇形小叶
        const sz = 2.6 + r() * 2.2;
        ctx.beginPath();
        ctx.moveTo(0, sz * 0.6);
        ctx.lineTo(-sz, -sz * 0.4);
        ctx.quadraticCurveTo(0, -sz * 1.05, sz, -sz * 0.4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  let autumnLeafInst = null;
  let springPetalInst = null;
  if (broadleaf.length > 0) {
    const patchGeo = new THREE.PlaneGeometry(3.6, 3.6);
    patchGeo.rotateX(-Math.PI / 2);
    const leafPositions = [];
    const petalPositions = [];
    broadleaf.forEach((t, idx) => {
      const nLeaf = 4;
      for (let k = 0; k < nLeaf; k += 1) {
        const ang = hash01(idx * 13 + k * 7 + 3) * Math.PI * 2;
        const rad = 0.8 + hash01(idx * 17 + k * 11 + 5) * 2.9;
        const px = t.x + Math.cos(ang) * rad;
        const pz = t.z + Math.sin(ang) * rad;
        const sc = (0.85 + hash01(idx * 19 + k * 3 + 9) * 0.88) * (t.scale || 1.0);
        leafPositions.push({ x: px, z: pz, sc, rot: ang, idx: idx + k });
        if (hash01(idx + 17) < 0.28) {
          petalPositions.push({ x: px, z: pz, sc: sc * 0.94, rot: ang, idx: idx + k });
        }
      }
    });
    if (leafPositions.length > 0) {
      const autumnCarpetMat = new THREE.MeshStandardMaterial({
        map: createScatteredCarpetTexture('leaf'),
        color: '#ffffff',
        transparent: true,
        depthWrite: false,
        roughness: 0.94,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      autumnLeafInst = new THREE.InstancedMesh(patchGeo, autumnCarpetMat, leafPositions.length);
      autumnLeafInst.receiveShadow = true;
      autumnLeafInst.castShadow = false;
      const aPal = ['#ffffff', '#ffe6b8', '#f5d29a', '#ffdca4'];
      leafPositions.forEach((lp, i) => {
        dummy.position.set(lp.x, 0.06, lp.z);
        dummy.rotation.set(0, lp.rot, 0);
        dummy.scale.set(lp.sc * 1.15, 1, lp.sc * 0.92);
        dummy.updateMatrix();
        autumnLeafInst.setMatrixAt(i, dummy.matrix);
        autumnLeafInst.setColorAt(i, color.set(aPal[lp.idx % aPal.length]));
      });
      autumnLeafInst.instanceMatrix.needsUpdate = true;
      autumnLeafInst.instanceColor.needsUpdate = true;
      autumnLeafInst.visible = false;
      group.add(autumnLeafInst);
      qualityScalableMeshes.push({ mesh: autumnLeafInst, full: leafPositions.length });
    }
    if (petalPositions.length > 0) {
      const springCarpetMat = new THREE.MeshStandardMaterial({
        map: createScatteredCarpetTexture('petal'),
        color: '#ffffff',
        transparent: true,
        depthWrite: false,
        roughness: 0.92,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      springPetalInst = new THREE.InstancedMesh(patchGeo, springCarpetMat, petalPositions.length);
      springPetalInst.receiveShadow = true;
      springPetalInst.castShadow = false;
      const sPal = ['#ffffff', '#ffe8f0', '#fbd8e6', '#fff5f8'];
      petalPositions.forEach((lp, i) => {
        dummy.position.set(lp.x, 0.06, lp.z);
        dummy.rotation.set(0, lp.rot, 0);
        dummy.scale.set(lp.sc * 1.12, 1, lp.sc * 0.9);
        dummy.updateMatrix();
        springPetalInst.setMatrixAt(i, dummy.matrix);
        springPetalInst.setColorAt(i, color.set(sPal[lp.idx % sPal.length]));
      });
      springPetalInst.instanceMatrix.needsUpdate = true;
      springPetalInst.instanceColor.needsUpdate = true;
      springPetalInst.visible = false;
      group.add(springPetalInst);
      qualityScalableMeshes.push({ mesh: springPetalInst, full: petalPositions.length });
    }
  }

  function setSeason(seasonKey = 'summer') {
    const sk = seasonKey === 'spring' || seasonKey === 'autumn' || seasonKey === 'winter' ? seasonKey : 'summer';
    if (autumnLeafInst) autumnLeafInst.visible = sk === 'autumn';
    if (springPetalInst) springPetalInst.visible = sk === 'spring';
    const tmpCol = new THREE.Color();
    if (broadleafVariants.length > 0) {
      const bPal = sk === 'spring'
        ? {
            avenue: ['#58a048', '#6cb254', '#4a9040', '#78bc5c'],
            camphor: ['#488e42', '#5aa04c', '#3d803c', '#6ab056'],
            blossom: ['#f6bfd0', '#fae0e8', '#f2a8be', '#fff2f5'],
          }
        : sk === 'autumn'
          ? {
              ginkgo: ['#e2b438', '#ecc44c', '#d8a22e', '#f0cf5c'],
              amber: ['#cf842e', '#c46d28', '#d89238', '#b8422c'],
              camphor: ['#486c3b', '#567440', '#3f6236', '#5e7e46'],
            }
          : sk === 'winter'
            ? {
                camphor: ['#2e4b3c', '#375646', '#274234', '#3f604e'],
                deciduous: ['#68594c', '#76675a', '#5d5044', '#807266'],
              }
            : {
                avenue: ['#648647', '#749650', '#54763e', '#82a256'],
                camphor: ['#527440', '#608448', '#6f9250', '#486839'],
                autumn: ['#a88c44', '#9e7c3a', '#b6984c', '#8e7438'],
              };
      for (const bv of broadleafVariants) {
        bv.items.forEach((t, idx) => {
          const origIdx = t.origIdx ?? idx;
          const h = hash01(origIdx + 17);
          let tones;
          if (sk === 'spring') tones = h < 0.28 ? bPal.blossom : (t.type === 'camphor' ? bPal.camphor : bPal.avenue);
          else if (sk === 'autumn') tones = h < 0.44 ? bPal.ginkgo : h < 0.74 ? bPal.amber : bPal.camphor;
          else if (sk === 'winter') tones = h >= 0.74 ? bPal.camphor : bPal.deciduous;
          else tones = bPal[t.type] || bPal.camphor;
          tmpCol.set(tones[origIdx % tones.length]);
          tmpCol.offsetHSL((h - 0.5) * 0.025, (hash01(origIdx + 53) - 0.5) * 0.04, (hash01(origIdx + 97) - 0.5) * 0.04);
          if (bv.lod) bv.lod.cols[idx].copy(tmpCol);
          else bv.crownInst.setColorAt(idx, tmpCol);
        });
        if (bv.lod) bv.lod.apply();
        else if (bv.crownInst.instanceColor) bv.crownInst.instanceColor.needsUpdate = true;
      }
    }
    if (willowInstRef) {
      const wPal = sk === 'spring'
        ? ['#86c452', '#98d060', '#76b848']
        : sk === 'autumn'
          ? ['#b4a846', '#c4b452', '#969442']
          : sk === 'winter'
            ? ['#867e72', '#787268', '#928a7e']
            : ['#6d8a4b', '#7a9855', '#5f7d41'];
      willows.forEach((_, idx) => {
        tmpCol.set(wPal[idx % wPal.length]);
        if (willowLod) willowLod.cols[idx].copy(tmpCol);
        else willowInstRef.setColorAt(idx, tmpCol);
      });
      if (willowLod) willowLod.apply();
      else willowInstRef.instanceColor.needsUpdate = true;
    }
    if (cCrownRef) {
      const mPal = sk === 'spring'
        ? ['#569844', '#66a850', '#4c8c3e', '#72b458']
        : sk === 'autumn'
          ? ['#c65624', '#d4682c', '#b04620', '#dd7832']
          : sk === 'winter'
            ? ['#6e5648', '#7b6456', '#624d42', '#857062']
            : ['#587c42', '#668c4c', '#4c6f3a', '#729652'];
      conifers.forEach((_, idx) => {
        tmpCol.set(mPal[idx % mPal.length]);
        if (coniferLod) coniferLod.cols[idx].copy(tmpCol);
        else cCrownRef.setColorAt(idx, tmpCol);
      });
      if (coniferLod) coniferLod.apply();
      else cCrownRef.instanceColor.needsUpdate = true;
    }
    if (ceCrownRef) {
      const cePal = sk === 'spring'
        ? ['#2e5d34', '#386b3c', '#28522e']
        : sk === 'autumn'
          ? ['#2e5232', '#365c38', '#28492c']
          : sk === 'winter'
            ? ['#2c493b', '#355544', '#264134']
            : ['#3e633b', '#497044', '#355834'];
      cedars.forEach((_, idx) => {
        tmpCol.set(cePal[idx % cePal.length]);
        if (cedarLod) cedarLod.cols[idx].copy(tmpCol);
        else ceCrownRef.setColorAt(idx, tmpCol);
      });
      if (cedarLod) cedarLod.apply();
      else ceCrownRef.instanceColor.needsUpdate = true;
    }
    if (shrubInstRef) {
      const shPal = sk === 'spring'
        ? { boxwood: ['#3b7832', '#48883c', '#346c2c'], photinia: ['#9c3442', '#ad3c4b', '#882b38'], golden: ['#c4d644', '#d2e250', '#b4c63a'], azalea: ['#e87ca0', '#f094b4', '#dc6a92'] }
        : sk === 'autumn'
          ? { boxwood: ['#4e6830', '#5c7238', '#445c2a'], photinia: ['#8e3a28', '#9e442c', '#7c3222'], golden: ['#c49e34', '#d2ac3c', '#b48e2c'] }
          : sk === 'winter'
            ? { boxwood: ['#365040', '#3f5a48', '#2e4638'], photinia: ['#5c383d', '#684046', '#523237'], golden: ['#6c6848', '#787452', '#605c40'] }
            : { boxwood: ['#39592e', '#436636', '#304e28'], photinia: ['#68343b', '#753d44', '#5b2c33'], golden: ['#8c9a3d', '#99a646', '#7e8c36'] };
      shrubs.forEach((sh, idx) => {
        const pal = (sk === 'spring' && hash01(idx + 31) < 0.15) ? shPal.azalea : (shPal[sh.kind] || shPal.boxwood);
        tmpCol.set(pal[idx % pal.length]);
        if (shrubLodRef) shrubLodRef.cols[idx].copy(tmpCol);
        else shrubInstRef.setColorAt(idx, tmpCol);
      });
      if (shrubLodRef) shrubLodRef.apply();
      else shrubInstRef.instanceColor.needsUpdate = true;
    }
    if (tuftInstRef) {
      const tPal = sk === 'spring'
        ? ['#488438', '#569442', '#3e7830']
        : sk === 'autumn'
          ? ['#8a8040', '#9c8e48', '#786e38']
          : sk === 'winter'
            ? ['#5e6656', '#6a7260', '#525a4c']
            : ['#325e29', '#3d6d31', '#2b5324'];
      grassClumps.forEach((_, idx) => {
        tmpCol.set(tPal[idx % tPal.length]);
        if (tuftLodRef) tuftLodRef.cols[idx].copy(tmpCol);
        else tuftInstRef.setColorAt(idx, tmpCol);
      });
      if (tuftLodRef) tuftLodRef.apply();
      else tuftInstRef.instanceColor.needsUpdate = true;
    }
  }

  return {
    treePositions: allTreePos,
    // 当前实际可见的乔木 + 修剪灌木（按画质截断的 LOD 前 n 棵，不含草簇）→ 行走碰撞圆
    // 估算：乔木树干半径 0.42m；灌木叶簇半径 0.55m × 缩放（卡片簇直径约 1.3–1.6m）
    getSolidCircles() {
      const circles = [];
      for (const lod of treeLods) {
        if (lod.kind === 'tuft') continue;
        const n = Math.max(0, Math.min(lod.state.limit, lod.list.length));
        if (lod.kind === 'shrub') {
          for (let i = 0; i < n; i += 1) {
            const s = lod.list[i];
            circles.push([s.x, s.z, 0.55 * (s.scale || 1)]);
          }
          continue;
        }
        for (let i = 0; i < n; i += 1) {
          const t = lod.list[i];
          circles.push([t.x, t.z, 0.42]);
        }
      }
      return circles;
    },
    setSeason,
    // 近景卡面树 / 远景蓬松球簇双 LOD 更新（建议节流调用）
    updateLod(x, z) {
      for (const lod of treeLods) lod.apply(x, z);
    },
    setQuality(tier) {
      const ratio = tier === 'low' ? 0.38 : tier === 'medium' ? 0.68 : 1.0;
      for (const item of qualityScalableMeshes) {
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
      for (const lod of treeLods) {
        lod.state.limit = Math.max(1, Math.round(lod.cols.length * ratio));
        lod.apply();
      }
    },
  };
}

// 扬大实景标志性街道小品与分区路灯（五头玉兰球灯 / 东门黑铁仿古宫灯 / 现代庭院灯 + 45cm 花岗岩石球 + 条石长凳 + 斑马线 + 导视微景观）
function addStreetFurniture(group, data, bounds, junctions = [], bridges = [], treePositions = [], treeSolidFn = null) {
  const streetGroup = new THREE.Group();
  streetGroup.name = '扬大街道小品与路灯';
  group.add(streetGroup);

  const campusId = data.元信息?.校区id || 'shouxi';
  const walkView = SCENIC_WALK_VIEWS[campusId] || null;
  const boundary = data.校园边界?.[0]?.轮廓 || [];
  const bBoxes = (data.建筑 || []).map((b) => ringBounds(b.轮廓));
  const wRings = (data.水系 || []).map((w) => w.轮廓);
  const sBoxes = (data.运动场 || []).map((s) => ringBounds(s.轮廓));

  const plazaCenter = (campusId === 'hehuachi' || campusId === 'yangzijin') && data.广场?.[0]?.轮廓
    ? ringCenter(data.广场[0].轮廓)
    : null;

  // Batch 7：街旁小品/花箱/路灯避让本批新增景观拱桥廊道（仅局部用于街道与微景观清空判定，不改动全局 bridges 行走寻路面）
  const streetAvoidBridges = bridges.concat([
    ...(campusId === 'jiangyangnan' ? [{ x0: -131.8, z0: -14.0, dx: 0, dz: 1, rx: 1, rz: 0, len: 22.2, fullHalfWidth: 1.55 }] : []),
    ...(campusId === 'wenhuilu' ? [{ x0: 63.5, z0: 131.8, dx: 0, dz: 1, rx: 1, rz: 0, len: 31.8, fullHalfWidth: 1.55 }] : []),
    ...(campusId === 'shouxi' ? [{ x0: 327.5, z0: 66.0, dx: 1, dz: 0, rx: 0, rz: 1, len: 42.0, fullHalfWidth: 2.8 }] : []),
  ]);

  function isStreetPropClear(x, z, padB = 1.4) {
    if (boundary.length >= 3 && !pointInPoly(x, z, boundary)) return false;
    if (plazaCenter && Math.hypot(x - plazaCenter.x, z - plazaCenter.z) < 16.5) return false;
    if (campusId === 'jiangyangbei' && Math.hypot(x - 92, z + 49) < 19.5) return false;
    if (campusId === 'shouxi' && x >= -135 && x <= -10 && z >= 184 && z <= 222) return false;
    if (campusId === 'shouxi' && Math.hypot(x - 233.5, z - 66.0) < 9.2) return false;
    for (const b of bBoxes) {
      if (x >= b.minX - padB && x <= b.maxX + padB && z >= b.minZ - padB && z <= b.maxZ + padB) return false;
    }
    for (const w of wRings) {
      if (pointInPoly(x, z, w)) return false;
    }
    for (const s of sBoxes) {
      if (x >= s.minX - 1.5 && x <= s.maxX + 1.5 && z >= s.minZ - 1.5 && z <= s.maxZ + 1.5) return false;
    }
    for (const g of data.校门 || []) {
      const gClear = Math.max(12.0, (g.宽度米 || 20) * 0.5 + 3.5);
      if (g.位置 && Math.hypot(x - g.位置[0], z - g.位置[1]) < gClear) return false;
    }
    if (pointNearBridges(x, z, streetAvoidBridges, 2.4, 1.8)) return false;
    if (pointInWalkSightline(x, z, walkView, 8.5, 5.0)) return false;
    return true;
  }

  function pointOnAnyRoad(x, z, extraPad = 0.65) {
    for (const r of data.道路 || []) {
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

  const magnoliaLamps = []; // 瘦西湖核心区 / 荷花池中轴五头玉兰球灯
  const palaceLamps = [];   // 瘦西湖东门与半塘滨水仿古黑铁宫灯
  const modernLamps = [];   // 其余校园干道现代纤细庭院灯
  const benches = [];       // 花岗岩条石长凳
  const bollards = [];      // 45–55cm 花岗岩石球阵列
  const crosswalks = [];    // 路口人行横道斑马线
  const signposts = [];     // 绿底白字校园导视立牌

  const allLampPos = [];
  const nearLamp = (x, z, d = 15) => allLampPos.some((p) => Math.hypot(p[0] - x, p[1] - z) < d);

  for (const r of data.道路 || []) {
    if (r.等级 && r.等级.startsWith('city_')) continue;
    const isMain = r.等级 === 'primary_campus' || r.等级 === 'secondary_campus';
    const isFoot = r.等级 === 'footway' || r.等级 === 'path' || r.等级 === 'pedestrian';
    const hw = (r.宽度米 || 7) * 0.5;
    const step = isMain ? 24 : 32;

    for (let i = 0; i < r.轮廓.length - 1; i += 1) {
      const [x1, z1] = r.轮廓[i];
      const [x2, z2] = r.轮廓[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 12) continue;
      const nx = -dz / len;
      const nz = dx / len;
      const dirYaw = Math.atan2(dx, dz);

      for (let d = 9; d < len - 7; d += step) {
        const bx = x1 + (dx * d) / len;
        const bz = z1 + (dz * d) / len;
        const side = (Math.floor(d / step) + i) % 2 === 0 ? 1 : -1;
        const lx = bx + nx * (hw + 1.25) * side;
        const lz = bz + nz * (hw + 1.25) * side;
        if (!isStreetPropClear(lx, lz, 3.2) || pointOnAnyRoad(lx, lz, 0.45) || nearLamp(lx, lz, 16)) continue;
        if (campusId === 'yangzijin' && lx > -266 && lx < -202 && lz > 210 && lz < 262) continue;
        if (junctions.some((jp) => Math.hypot(jp.x - lx, jp.z - lz) < jp.r + 2.2)) continue;

        const nearEastLake = campusId === 'shouxi' && lx > 140 && lz > -95 && lz < 135;
        const isHistoricAxis = (campusId === 'shouxi' && Math.abs(lx) < 125) || (campusId === 'hehuachi' && Math.abs(lx) < 140);
        const item = { x: lx, z: lz, yaw: dirYaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2) };
        if (nearEastLake) palaceLamps.push(item);
        else if (isHistoricAxis && isMain) magnoliaLamps.push(item);
        else modernLamps.push(item);
        allLampPos.push([lx, lz]);

        // 沿步行道与主干道每隔一段布置石条凳（严格避开交叉沥青路面）
        if ((isFoot || isMain) && benches.length < 72 && Math.floor(d / step) % 2 === 0) {
          const sx = bx - nx * (hw + 1.65) * side;
          const sz = bz - nz * (hw + 1.65) * side;
          if (isStreetPropClear(sx, sz, 1.5) && !pointOnAnyRoad(sx, sz, 0.85)) {
            if (campusId === 'yangzijin' && ((sx > -188 && sx < -100 && sz > 348 && sz < 385) || (sx > -230 && sx < -186 && sz > 352 && sz < 380) || (sx > -266 && sx < -202 && sz > 210 && sz < 262))) continue;
            benches.push({ x: sx, z: sz, yaw: dirYaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2) });
          }
        }
      }
    }
  }

  // 在广场边界与主要校门两侧成排布置扬大实景标志性花岗岩石球（Ø 0.50m）
  for (const plaza of data.广场 || []) {
    const ring = plaza.轮廓 || [];
    for (let i = 0; i < ring.length && bollards.length < 180; i += 1) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const segLen = Math.hypot(x2 - x1, z2 - z1);
      if (segLen < 8) continue;
      const countOnEdge = Math.min(7, Math.floor(segLen / 3.2));
      for (let k = 1; k < countOnEdge && bollards.length < 180; k += 1) {
        const t = k / countOnEdge;
        const px = x1 + (x2 - x1) * t;
        const pz = z1 + (z2 - z1) * t;
        if (isStreetPropClear(px, pz, 1.8) && !nearLamp(px, pz, 3.2)) bollards.push({ x: px, z: pz });
      }
    }
  }

  // 沿主要湖岸步道补充面朝湖水的休憩条石长凳
  for (const water of data.水系 || []) {
    if (water.类型 === 'outer_river') continue;
    const c = ringCenter(water.轮廓);
    for (let i = 0; i < water.轮廓.length && benches.length < 92; i += 3) {
      const [wx, wz] = water.轮廓[i];
      const vx = wx - c.x;
      const vz = wz - c.z;
      const vl = Math.hypot(vx, vz) || 1;
      const bx = wx + (vx / vl) * 2.4;
      const bz = wz + (vz / vl) * 2.4;
      if (isStreetPropClear(bx, bz, 1.3) && !pointOnAnyRoad(bx, bz, 0.85)) {
        if (campusId === 'yangzijin' && ((bx > -182 && bx < -104 && bz > 352 && bz < 382) || (bx > -230 && bx < -186 && bz > 352 && bz < 380))) continue;
        benches.push({ x: bx, z: bz, yaw: Math.atan2(-vx, -vz) });
      }
    }
  }

  // 在主干道交叉口外缘添加洁白斑马线（与路口沥青圆垫错开，绝不闪烁；多向实景导视牌由 micro-landscape.js 按真实地标动态生成）
  for (let ji = 0; ji < junctions.length; ji += 1) {
    const jp = junctions[ji];
    if (jp.isCity || jp.touchesCity) continue;
    if (crosswalks.length < 28) {
      // 沿南北或东西方向在校内路口外侧补两条斑马线（仅落在真实校内道路表面）
      for (const ang of [0, Math.PI / 2]) {
        const cx = jp.x + Math.cos(ang) * (Math.min(jp.r, 5.2) + 0.85);
        const cz = jp.z + Math.sin(ang) * (Math.min(jp.r, 5.2) + 0.85);
        if (!pointOnAnyRoad(cx, cz, -0.6)) continue;
        if (campusId === 'shouxi' && (Math.hypot(cx + 200.17, cz - 122.15) < 12.0 || Math.hypot(cx + 299.8, cz + 3.4) < 12.0)) continue;
        if (campusId === 'yangzijin' && (Math.hypot(cx + 177, cz - 493) < 28.0 || Math.hypot(cx + 180, cz - 428) < 24.0 || Math.hypot(cx + 186, cz - 368) < 16.0)) continue;
        crosswalks.push({ x: cx, y: jp.y + 0.008, z: cz, yaw: ang });
      }
    }
  }

  // 分校区特色广场拼花圆坪（荷花池暖砖放射圆坪 / 扬子津同心灰石湖滨圆环，叠于步道之上避免斜条穿切）
  if (plazaCenter) {
    const pc = plazaCenter;
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(8.4, 14.6, 40),
      new THREE.MeshStandardMaterial({
        color: campusId === 'hehuachi' ? '#9ba3a8' : '#8b9094',
        roughness: 0.86,
        side: THREE.DoubleSide,
      })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.set(pc.x, 0.216, pc.z);
    outerRing.renderOrder = 216;
    outerRing.receiveShadow = true;
    const innerMedallion = new THREE.Mesh(
      new THREE.CircleGeometry(8.3, 36),
      new THREE.MeshStandardMaterial({
        color: campusId === 'hehuachi' ? '#cbb89d' : '#b7a094',
        roughness: 0.84,
      })
    );
    innerMedallion.rotation.x = -Math.PI / 2;
    innerMedallion.position.set(pc.x, 0.219, pc.z);
    innerMedallion.renderOrder = 218;
    innerMedallion.receiveShadow = true;
    streetGroup.add(outerRing, innerMedallion);
    if (campusId === 'hehuachi') {
      // 荷花池中央广场 2024 实景（对照 DY1080_0057 & BV1q_0014_4K）：圆形浅蓝瓷砖喷水池 + 对称云纹黄杨/红叶石楠模纹绿篱 + 双头倒锥庭院灯
      const darkDiscMat = getSharedEnvMat('hhc_plaza_dark_disc', () => new THREE.MeshStandardMaterial({ color: '#3b3f44', roughness: 0.78 }));
      const benchStoneMat = getSharedEnvMat('hhc_plaza_bench', () => new THREE.MeshStandardMaterial({ color: '#cfd3d5', roughness: 0.82 }));
      const shrubRedMat = getSharedEnvMat('hhc_plaza_red_shrub', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#7c2e2d', roughness: 0.90 }), { minUp: 0.35, maxUp: 0.78, strength: 0.90 }));
      const shrubGreenMat = getSharedEnvMat('hhc_plaza_green_shrub', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#356c36', roughness: 0.90 }), { minUp: 0.35, maxUp: 0.78, strength: 0.90 }));
      const fountainTileMat = getSharedEnvMat('hhc_plaza_blue_tile', () => new THREE.MeshStandardMaterial({ color: '#4c9ec4', roughness: 0.22, metalness: 0.14 }));
      const sprayMat = getSharedEnvMat('hhc_plaza_spray', () => new THREE.MeshStandardMaterial({ color: '#eaf7ff', emissive: '#b8e0f6', emissiveIntensity: 0.28, roughness: 0.15, transparent: true, opacity: 0.72 }));
      const lampPoleMat = getSharedEnvMat('hhc_plaza_lamppole', () => new THREE.MeshStandardMaterial({ color: '#d8dee4', roughness: 0.32, metalness: 0.28 }));
      const lampShadeMat = getSharedEnvMat('hhc_plaza_lampshade', () => new THREE.MeshStandardMaterial({ color: '#f4f6f4', emissive: '#fff0c8', emissiveIntensity: 0.32, roughness: 0.36 }));

      // 圆形浅蓝瓷砖喷水池（居中，浅石池沿 + 中心喷头水柱）
      const poolRim = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.36, 10, 36), benchStoneMat);
      poolRim.rotation.x = Math.PI / 2;
      poolRim.position.set(pc.x, 0.42, pc.z);
      const poolWater = new THREE.Mesh(new THREE.CylinderGeometry(6.55, 6.55, 0.32, 32), fountainTileMat);
      poolWater.position.set(pc.x, 0.29, pc.z);
      poolWater.receiveShadow = true;
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.55, 10), benchStoneMat);
      nozzle.position.set(pc.x, 0.58, pc.z);
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.2, 10), sprayMat);
      jet.rotation.x = Math.PI;
      jet.position.set(pc.x, 1.85, pc.z);
      streetGroup.add(poolRim, poolWater, nozzle, jet);

      for (let i = 0; i < 4; i += 1) {
        const ang = Math.PI * 0.25 + (i / 4) * Math.PI * 2;
        // 对称云纹黄杨 + 红叶石楠模纹绿篱 + 条石长凳
        const bx = pc.x + Math.cos(ang) * 16.2;
        const bz = pc.z + Math.sin(ang) * 16.2;
        const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 0.62), benchStoneMat);
        bench.position.set(bx, 0.48, bz);
        bench.rotation.y = -ang + Math.PI * 0.5;
        bench.castShadow = true;
        for (const ls of [-0.95, 0.95]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.40, 0.52), darkDiscMat);
          leg.position.set(bx + Math.sin(ang) * ls, 0.20, bz - Math.cos(ang) * ls);
          leg.rotation.y = -ang + Math.PI * 0.5;
          streetGroup.add(leg);
        }
        const hedgeA = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.46, 1.45), shrubGreenMat);
        hedgeA.position.set(pc.x + Math.cos(ang) * 20.6, 0.28, pc.z + Math.sin(ang) * 20.6);
        hedgeA.rotation.y = -ang + Math.PI * 0.5;
        const hedgeB = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.36, 1.15), shrubRedMat);
        hedgeB.position.set(pc.x + Math.cos(ang) * 22.8, 0.24, pc.z + Math.sin(ang) * 22.8);
        hedgeB.rotation.y = -ang + Math.PI * 0.5;
        // 双头白色倒锥灯罩庭院灯
        const lpX = pc.x + Math.cos(ang) * 12.2;
        const lpZ = pc.z + Math.sin(ang) * 12.2;
        const lPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.2, 8), lampPoleMat);
        lPole.position.set(lpX, 2.2, lpZ);
        const lArm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.08), lampPoleMat);
        lArm.position.set(lpX, 4.18, lpZ);
        lArm.rotation.y = -ang;
        streetGroup.add(bench, hedgeA, hedgeB, lPole, lArm);
        for (const s of [-0.52, 0.52]) {
          const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.38, 10), lampShadeMat);
          shade.rotation.x = Math.PI;
          shade.position.set(lpX + Math.cos(ang) * s, 4.02, lpZ + Math.sin(ang) * s);
          streetGroup.add(shade);
        }
      }
      // 旗杆：位于圆盘广场正南缘中轴（pc.x, pc.z + 15.0，远离铜鼎 [213, -172]）
      const flagPoleMat = getSharedEnvMat('hhc_flagpole_steel', () => new THREE.MeshStandardMaterial({ color: '#d8dee4', roughness: 0.25, metalness: 0.72 }));
      const poleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.42, 16), benchStoneMat);
      poleBase.position.set(pc.x, 0.28, pc.z + 15.0);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 13.0, 12), flagPoleMat);
      pole.position.set(pc.x, 6.9, pc.z + 15.0);
      pole.castShadow = true;
      const flagMat = getSharedEnvMat('hhc_flag_red', () => new THREE.MeshStandardMaterial({ color: '#c82420', roughness: 0.72, side: THREE.DoubleSide }));
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), flagMat);
      flag.position.set(pc.x + 1.24, 12.2, pc.z + 15.0);
      streetGroup.add(poleBase, pole, flag);
    }
  }

  // 荷花池 010教育超市前休闲双红瓦亭/紫藤廊架广场 & 014/015南侧蓝透拱顶非机动车棚（对照 2024 BV1q 4K 航拍 & BV1tq）
  const hhcPlazaSolidCircles = [];
  if (campusId === 'hehuachi') {
    const hhcPaveA = getSharedEnvMat('hhc_pave_pink', () => new THREE.MeshStandardMaterial({ color: '#cab2aa', roughness: 0.86 }));
    const hhcPaveB = getSharedEnvMat('hhc_pave_gray', () => new THREE.MeshStandardMaterial({ color: '#bfc3c6', roughness: 0.86 }));
    const hhcWhiteCol = getSharedEnvMat('hhc_pav_white', () => new THREE.MeshStandardMaterial({ color: '#f0f1ed', roughness: 0.78 }));
    const hhcRedTile = getSharedEnvMat('hhc_pav_red_tile', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#c23f35', roughness: 0.72 }), { minUp: 0.45, maxUp: 0.85, strength: 0.92 }));
    const hhcVineMat = getSharedEnvMat('hhc_pergola_vine', () => applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#467c3c', roughness: 0.90 }), { minUp: 0.35, maxUp: 0.78, strength: 0.88 }));
    const hhcShedArchMat = getSharedEnvMat('hhc_bike_shed_blue', () => applyRoofSnow(new THREE.MeshPhysicalMaterial({ color: '#58b4e6', roughness: 0.24, metalness: 0.08, transparent: true, opacity: 0.68, side: THREE.DoubleSide }), { minUp: 0.45, maxUp: 0.85, strength: 0.86 }));
    const hhcShedPostMat = getSharedEnvMat('hhc_bike_shed_post', () => new THREE.MeshStandardMaterial({ color: '#d2d7dc', roughness: 0.40, metalness: 0.24 }));

    const sqGroup = new THREE.Group();
    sqGroup.name = '荷花池010前双红瓦亭紫藤廊架广场';
    // 粉灰棋盘格石材铺装（x ∈ [-223, -184], z ∈ [40, 65]，避开宿舍中横道 z<39.6 与宿舍南横道 z>67.6）
    const pAGeos = []; const pBGeos = [];
    for (let ix = 0; ix < 10; ix += 1) {
      for (let iz = 0; iz < 6; iz += 1) {
        const g = new THREE.BoxGeometry(3.8, 0.14, 3.8);
        g.translate(-221.0 + ix * 3.9, 0.12, 42.2 + iz * 3.9);
        ((ix + iz) % 2 === 0 ? pAGeos : pBGeos).push(g);
      }
    }
    sqGroup.add(new THREE.Mesh(mergeSimpleGeometries(pAGeos), hhcPaveA));
    sqGroup.add(new THREE.Mesh(mergeSimpleGeometries(pBGeos), hhcPaveB));

    const blHhcRedPav = getCachedBlenderModelSync('buildings', 'pavilion_waterside_red');
    const blHhcPerg = getCachedBlenderModelSync('lego', 'pergola_wisteria_bay');
    // 两座对称红瓦攒尖飞檐方亭（[-215, 48] 与 [-191, 48]，二级白色台阶留 JS，亭体与顶窗为 GLB）
    const colGeos = [];
    const redRoofGeos = [];
    const benchGeos = [];
    for (const px of [-215, -191]) {
      const pz = 48.0;
      const step1 = new THREE.BoxGeometry(6.8, 0.22, 6.8); step1.translate(px, 0.26, pz); colGeos.push(step1);
      const step2 = new THREE.BoxGeometry(6.0, 0.22, 6.0); step2.translate(px, 0.46, pz); colGeos.push(step2);
      const colOff = blHhcRedPav ? 2.12 * 1.10 : 2.35;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          hhcPlazaSolidCircles.push([px + sx * colOff, pz + sz * colOff, 0.36]);
        }
      }
      if (!blHhcRedPav) {
        for (const sx of [-2.35, 2.35]) {
          for (const sz of [-2.35, 2.35]) {
            const col = new THREE.BoxGeometry(0.42, 3.3, 0.42);
            col.translate(px + sx, 2.22, pz + sz);
            colGeos.push(col);
          }
        }
        const beam = new THREE.BoxGeometry(5.6, 0.38, 5.6); beam.translate(px, 3.86, pz); colGeos.push(beam);
        const rGeo = new THREE.ConeGeometry(4.65, 1.85, 4);
        rGeo.rotateY(Math.PI / 4);
        rGeo.translate(px, 4.90, pz);
        redRoofGeos.push(rGeo);
        const cupolaTrim = new THREE.BoxGeometry(1.36, 0.14, 1.36); cupolaTrim.translate(px, 5.56, pz); colGeos.push(cupolaTrim);
        const capGeo = new THREE.ConeGeometry(1.22, 0.54, 4);
        capGeo.rotateY(Math.PI / 4);
        capGeo.translate(px, 6.08, pz);
        redRoofGeos.push(capGeo);
        const b1 = new THREE.BoxGeometry(2.4, 0.42, 0.55); b1.translate(px, 0.78, pz - 1.65); benchGeos.push(b1);
        const b2 = new THREE.BoxGeometry(2.4, 0.42, 0.55); b2.translate(px, 0.78, pz + 1.65); benchGeos.push(b2);
      }
    }

    if (blHhcPerg) {
      // 中央紫藤廊架（沿 X 自 -209.5 至 -196.5 共 5 榀柱架 4 跨模块，柱位精确对齐 48±1.65 碰撞圆）+ 摄影级紫藤叶卡与花穗
      const hhcPergParts = getBlenderPartEntries(blHhcPerg.group);
      const hBayMats = [];
      for (let k = 0; k <= 4; k += 1) {
        const wx = -209.5 + k * 3.25;
        for (const sz of [-1.65, 1.65]) hhcPlazaSolidCircles.push([wx, 48.0 + sz, 0.28]);
        const mT = new THREE.Matrix4().makeTranslation(wx, 0.0, 48.0);
        const mR = new THREE.Matrix4().makeRotationY(Math.PI * 0.5);
        const mS = new THREE.Matrix4().makeScale(1.65 / 1.75, 1.0, 3.25 / 4.0);
        hBayMats.push(mT.multiply(mR).multiply(mS));
      }
      for (const im of buildPartInstancedMeshes(hhcPergParts, hBayMats)) sqGroup.add(im);
      buildWisteriaFoliageInstanced(hBayMats, sqGroup);
    } else {
      // 中央白柱绿藤紫藤廊架（程序化回退）
      const vineGeos = [];
      for (let x = -209.5; x <= -196.4; x += 2.6) {
        for (const sz of [-1.65, 1.65]) {
          const col = new THREE.BoxGeometry(0.26, 3.1, 0.26);
          col.translate(x, 1.72, 48.0 + sz);
          colGeos.push(col);
          hhcPlazaSolidCircles.push([x, 48.0 + sz, 0.28]);
        }
      }
      for (let x = -209.8; x <= -196.2; x += 1.0) {
        const cross = new THREE.BoxGeometry(0.14, 0.18, 4.1);
        cross.translate(x, 3.38, 48.0);
        colGeos.push(cross);
      }
      for (const vz of [-1.15, 0, 1.15]) {
        const vineStrip = new THREE.BoxGeometry(13.6, 0.30, 1.25);
        vineStrip.translate(-203.0, 3.56, 48.0 + vz);
        vineGeos.push(vineStrip);
      }
      for (let vx = -209.0; vx <= -197.0; vx += 2.0) {
        const drape = new THREE.SphereGeometry(0.85, 8, 6);
        drape.scale(1.35, 0.48, 1.1);
        drape.translate(vx, 3.58, 48.0 + (Math.round(vx) % 2 === 0 ? 1.55 : -1.55));
        vineGeos.push(drape);
      }
      for (const sz of [-1.65, 1.65]) {
        const topBeam = new THREE.BoxGeometry(14.0, 0.26, 0.26);
        topBeam.translate(-203.0, 3.24, 48.0 + sz);
        colGeos.push(topBeam);
      }
      sqGroup.add(new THREE.Mesh(mergeSimpleGeometries(vineGeos), hhcVineMat));
    }
    sqGroup.add(new THREE.Mesh(mergeSimpleGeometries(colGeos), hhcWhiteCol));
    if (redRoofGeos.length) sqGroup.add(new THREE.Mesh(mergeSimpleGeometries(redRoofGeos), hhcRedTile));
    if (benchGeos.length) sqGroup.add(new THREE.Mesh(mergeSimpleGeometries(benchGeos), hhcPaveB));
    if (blHhcRedPav) {
      // 两座对称亭各取独立 GLB 实例，置于二级石阶顶面（y=0.57）
      for (const px of [-215, -191]) {
        const inst = getCachedBlenderModelSync('buildings', 'pavilion_waterside_red');
        if (inst) mountBlenderGroup(sqGroup, inst.group, [px, 0.57, 48.0], [1.10, 0.95, 1.10]);
      }
    }
    streetGroup.add(sqGroup);

    // 014/015 宿舍南侧（宿舍南横道 z≥91.0 以北）蓝透拱顶长条非机动车棚（尺寸估算）
    const shedDefs = [
      { cx: -62.0, cz: 87.6, len: 38.0, depth: 2.5, rotY: 0.062 },
      { cx: -111.0, cz: 89.2, len: 24.0, depth: 2.3, rotY: 0.053 },
    ];
    const sPostGeos = [];
    const sArchGeos = [];
    for (const sd of shedDefs) {
      const cosR = Math.cos(sd.rotY); const sinR = Math.sin(sd.rotY);
      const aGeo = new THREE.CylinderGeometry(sd.depth * 0.56, sd.depth * 0.56, sd.len, 12, 1, true, 0, Math.PI);
      aGeo.rotateZ(Math.PI / 2);
      aGeo.scale(1, 0.42, 1);
      aGeo.rotateY(sd.rotY);
      aGeo.translate(sd.cx, 2.32, sd.cz);
      sArchGeos.push(aGeo);
      const cnt = Math.max(3, Math.floor(sd.len / 6.0));
      for (let i = 0; i <= cnt; i += 1) {
        const lx = -sd.len * 0.48 + (i / cnt) * (sd.len * 0.96);
        for (const lz of [-sd.depth * 0.44, sd.depth * 0.44]) {
          const wx = sd.cx + lx * cosR + lz * sinR;
          const wz = sd.cz - lx * sinR + lz * cosR;
          const pGeo = new THREE.CylinderGeometry(0.06, 0.07, 2.28, 6);
          pGeo.translate(wx, 1.14, wz);
          sPostGeos.push(pGeo);
          hhcPlazaSolidCircles.push([wx, wz, 0.20]);
        }
      }
    }
    streetGroup.add(new THREE.Mesh(mergeSimpleGeometries(sPostGeos), hhcShedPostMat));
    streetGroup.add(new THREE.Mesh(mergeSimpleGeometries(sArchGeos), hhcShedArchMat));
  }

  // 江阳路北校区中心雕塑水池小广场（对照桌面 7 张实景照片 + 8_江阳路北校区广场_360.jpg 360° 全角还原）
  const jybPlazaSolidCircles = [];
  if (campusId === 'jiangyangbei') {
    const CX = 92;
    const CZ = -49;
    const ROT_Y = 0.20;
    const cosR = Math.cos(ROT_Y);
    const sinR = Math.sin(ROT_Y);
    const toWorldXZ = (lx, lz) => [CX + lx * cosR + lz * sinR, CZ - lx * sinR + lz * cosR];
    const pushPlazaSolid = (lx, lz, r) => {
      const [wx, wz] = toWorldXZ(lx, lz);
      jybPlazaSolidCircles.push([wx, wz, r]);
    };

    const plazaGrp = new THREE.Group();
    plazaGrp.name = '江阳路北中心雕塑水池广场';
    plazaGrp.position.set(CX, 0, CZ);
    plazaGrp.rotation.y = ROT_Y;
    streetGroup.add(plazaGrp);

    // 确定性伪随机（避免刷新位移）
    let pSeed = 20261223;
    const pRand = () => {
      pSeed = (pSeed * 1664525 + 1013904223) >>> 0;
      return pSeed / 4294967296;
    };

    // 变径光滑管体（用于双人抽象不锈钢雕塑流线型肢体）
    const createTaperedTube = (pts, radiusFn, tubularSegs = 28, radialSegs = 12) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const frames = curve.computeFrenetFrames(tubularSegs, false);
      const positions = [];
      const normals = [];
      const indices = [];
      const p = new THREE.Vector3();
      const v = new THREE.Vector3();
      for (let i = 0; i <= tubularSegs; i += 1) {
        const u = i / tubularSegs;
        curve.getPointAt(u, p);
        const r = Math.max(0.015, radiusFn(u));
        const N = frames.normals[i];
        const B = frames.binormals[i];
        for (let j = 0; j <= radialSegs; j += 1) {
          const theta = (j / radialSegs) * Math.PI * 2;
          const ct = Math.cos(theta);
          const st = Math.sin(theta);
          v.set(
            ct * N.x + st * B.x,
            ct * N.y + st * B.y,
            ct * N.z + st * B.z
          ).normalize();
          normals.push(v.x, v.y, v.z);
          positions.push(p.x + r * v.x, p.y + r * v.y, p.z + r * v.z);
        }
      }
      const stride = radialSegs + 1;
      for (let i = 0; i < tubularSegs; i += 1) {
        for (let j = 0; j < radialSegs; j += 1) {
          const a = i * stride + j;
          const b = (i + 1) * stride + j;
          const c = (i + 1) * stride + (j + 1);
          const d = i * stride + (j + 1);
          indices.push(a, b, d, b, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setIndex(indices);
      return geo;
    };

    // 1) 有机弧形水洗杂色卵石地坪 + 出口步道（估算轮廓）
    const pebbleMat = applyRoofSnow(new THREE.MeshStandardMaterial({
      map: getPebblePlazaTexture(),
      roughness: 0.90,
      metalness: 0.02,
      envMapIntensity: 0.55,
    }), { minUp: 0.45, maxUp: 0.85, strength: 0.78 });
    const pebbleOutline = [
      [-14.2, -1.8], [-12.8, -6.2], [-8.0, -9.2], [0.0, -9.9],
      [8.5, -9.4], [13.8, -7.2], [14.8, -2.5], [14.2, 4.8],
      [11.4, 8.8], [5.0, 9.8], [-2.5, 9.8], [-9.2, 9.0],
      [-13.0, 5.2],
    ];
    const pVecs = pebbleOutline.map(([x, z]) => new THREE.Vector2(x, -z));
    const pCurve = new THREE.SplineCurve([...pVecs, pVecs[0]]);
    const pShape = new THREE.Shape(pCurve.getPoints(64));
    pShape.closePath();
    const pebbleGeo = new THREE.ShapeGeometry(pShape);
    pebbleGeo.rotateX(-Math.PI / 2);
    const pebbleMesh = new THREE.Mesh(pebbleGeo, pebbleMat);
    {
      const pos = pebbleGeo.attributes.position;
      const uv = pebbleGeo.attributes.uv;
      for (let i = 0; i < pos.count; i += 1) {
        uv.setXY(i, pos.getX(i) / 2.2, pos.getZ(i) / 2.2);
      }
      uv.needsUpdate = true;
    }
    pebbleMesh.position.y = 0.088;
    pebbleMesh.receiveShadow = true;
    plazaGrp.add(pebbleMesh);

    const curbMat = new THREE.MeshStandardMaterial({ color: '#c4c2ba', roughness: 0.84 });
    // 西向带混凝土直道牙鹅卵石小径（收口弧形石端坪，自然衔接西侧绿园）
    const westPathGeo = new THREE.PlaneGeometry(8.8, 1.38).rotateX(-Math.PI / 2);
    {
      const uv = westPathGeo.attributes.uv;
      for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * (8.8 / 2.2), uv.getY(i) * (1.38 / 2.2));
      uv.needsUpdate = true;
    }
    const westPath = new THREE.Mesh(westPathGeo, pebbleMat);
    westPath.position.set(-17.4, 0.090, -4.2);
    westPath.receiveShadow = true;
    const westCapGeo = new THREE.CircleGeometry(0.95, 20).rotateX(-Math.PI / 2);
    const westCap = new THREE.Mesh(westCapGeo, curbMat);
    westCap.position.set(-21.8, 0.089, -4.2);
    westCap.receiveShadow = true;
    const curbGeos = [];
    for (const czOff of [-0.74, 0.74]) {
      const cg = new THREE.BoxGeometry(8.8, 0.14, 0.14);
      cg.translate(-17.4, 0.13, -4.2 + czOff);
      curbGeos.push(cg);
    }
    plazaGrp.add(westPath, westCap, new THREE.Mesh(mergeSimpleGeometries(curbGeos), curbMat));

    // 东北入口连接坪（精确齐平药学办公西干道西沿，不侵入沥青车道）与西南直行步道（直抵新教学楼前坪广场北沿）
    const neApronGeo = new THREE.PlaneGeometry(10.6, 2.8).rotateX(-Math.PI / 2);
    {
      const uv = neApronGeo.attributes.uv;
      for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * (10.6 / 2.2), uv.getY(i) * (2.8 / 2.2));
      uv.needsUpdate = true;
    }
    const neApron = new THREE.Mesh(neApronGeo, pebbleMat);
    neApron.position.set(18.2, 0.086, -6.5);
    neApron.rotation.y = 0.203;
    neApron.receiveShadow = true;
    const swPathGeo = new THREE.PlaneGeometry(13.4, 1.75).rotateX(-Math.PI / 2);
    {
      const uv = swPathGeo.attributes.uv;
      for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * (13.4 / 2.2), uv.getY(i) * (1.75 / 2.2));
      uv.needsUpdate = true;
    }
    const swPath = new THREE.Mesh(swPathGeo, pebbleMat);
    swPath.position.set(-10.0, 0.086, 14.0);
    swPath.rotation.y = Math.PI * 0.5;
    swPath.receiveShadow = true;
    plazaGrp.add(neApron, swPath);

    // 2) 标志性绕池双圈奶白/浅青圆片项链 + 散点气泡圆石片（合批为 5 个 DrawCall）
    const discCream = [];
    const discPaleBlue = [];
    const discBlueGray = [];
    const discCharcoal = [];
    const pushDisc = (arr, x, z, r, h = 0.015) => {
      const g = new THREE.CylinderGeometry(r, r, h, 16);
      g.translate(x, 0.095 + h * 0.5, z);
      arr.push(g);
    };
    const innerN = 64;
    for (let i = 0; i < innerN; i += 1) {
      const a = (i / innerN) * Math.PI * 2;
      pushDisc(i % 2 === 0 ? discCream : discPaleBlue, Math.cos(a) * 9.05, Math.sin(a) * 5.65, 0.24);
    }
    const outerN = 36;
    for (let i = 0; i < outerN; i += 1) {
      const a = Math.PI * 0.85 + (i / (outerN - 1)) * Math.PI * 1.15;
      pushDisc(i % 2 === 0 ? discPaleBlue : discCream, Math.cos(a) * 9.75, Math.sin(a) * 6.35, 0.23);
    }
    const placedScatter = [];
    for (let i = 0; i < 62; i += 1) {
      const a = pRand() * Math.PI * 2;
      const radScale = 1.18 + pRand() * 0.42;
      const dx = Math.cos(a) * 8.6 * radScale;
      const dz = Math.sin(a) * 5.4 * radScale;
      if (Math.abs(dx) > 13.4 || Math.abs(dz) > 9.1) continue;
      if ((dx / 10.45) ** 2 + (dz / 6.95) ** 2 < 1.0) continue;
      const dr = 0.19 + pRand() * 0.09;
      if (placedScatter.some(([px, pz, pr]) => Math.hypot(dx - px, dz - pz) < dr + pr + 0.08)) continue;
      placedScatter.push([dx, dz, dr]);
      const pick = i % 3;
      pushDisc(pick === 0 ? discCream : pick === 1 ? discBlueGray : discCharcoal, dx, dz, dr, 0.013);
    }
    for (const [list, col, rough] of [
      [discCream, '#e4dfd3', 0.72],
      [discPaleBlue, '#a8cbd0', 0.62],
      [discBlueGray, '#8da4ab', 0.70],
      [discCharcoal, '#505457', 0.76],
    ]) {
      if (!list.length) continue;
      const dm = new THREE.Mesh(
        mergeSimpleGeometries(list),
        new THREE.MeshStandardMaterial({ color: col, roughness: rough })
      );
      dm.receiveShadow = true;
      plazaGrp.add(dm);
    }

    // 3) 椭圆花岗岩压顶实时平面镜面水池（rx=8.4m, rz=5.0m，使用 Water 反射雕塑与背景楼）
    const speckledGraniteMat = new THREE.MeshStandardMaterial({
      map: getGraniteTexture('gray'),
      roughness: 0.80,
      metalness: 0.04,
    });
    const rimShape = new THREE.Shape();
    rimShape.absellipse(0, 0, 8.4, 5.0, 0, Math.PI * 2, false, 0);
    const rimHole = new THREE.Path();
    rimHole.absellipse(0, 0, 8.02, 4.62, 0, Math.PI * 2, true, 0);
    rimShape.holes.push(rimHole);
    const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
      depth: 0.30,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
      curveSegments: 56,
    });
    rimGeo.rotateX(-Math.PI / 2);
    {
      const pos = rimGeo.attributes.position;
      const uv = rimGeo.attributes.uv;
      for (let i = 0; i < pos.count; i += 1) uv.setXY(i, pos.getX(i) / 2.4, pos.getZ(i) / 2.4);
      uv.needsUpdate = true;
    }
    const rimMesh = new THREE.Mesh(rimGeo, speckledGraniteMat);
    rimMesh.position.y = 0.05;
    rimMesh.castShadow = true;
    rimMesh.receiveShadow = true;
    plazaGrp.add(rimMesh);

    const floorShape = new THREE.Shape();
    floorShape.absellipse(0, 0, 8.05, 4.65, 0, Math.PI * 2, false, 0);
    const unrotatedWaterGeo = new THREE.ShapeGeometry(floorShape, 56);
    const waterNormals = loadStaticPbrTexture('./assets/textures/waternormals.webp', { repeatX: 1, repeatY: 1, srgb: false });
    const mirrorPool = new Water(unrotatedWaterGeo, {
      textureWidth: 512,
      textureHeight: 512,
      waterNormals,
      sunDirection: new THREE.Vector3(-0.35, 0.72, 0.60).normalize(),
      sunColor: 0xc8d2dc,
      waterColor: 0x16221e,
      distortionScale: 0.14,
      clipBias: 0.002,
      fog: true,
    });
    if (mirrorPool.material?.uniforms?.size) mirrorPool.material.uniforms.size.value = 0.28;
    mirrorPool.rotation.x = -Math.PI / 2;
    mirrorPool.position.y = 0.21;
    mirrorPool.userData.reflectionInterval = 2;
    mirrorPool.userData.noMerge = true;
    // 水面镜面反射通道临时隐藏悬浮 3D 中文铭牌，避免“005新教学楼”等气泡倒映在水面中
    {
      const origPoolBeforeRender = mirrorPool.onBeforeRender;
      let cachedLabelGrp = null;
      mirrorPool.onBeforeRender = function patchedPoolBeforeRender(renderer, scene, camera, geometry, material, group) {
        if (!cachedLabelGrp && scene) cachedLabelGrp = scene.getObjectByName('中文铭牌') || null;
        const prevVis = cachedLabelGrp ? cachedLabelGrp.visible : false;
        if (cachedLabelGrp) cachedLabelGrp.visible = false;
        try {
          return origPoolBeforeRender.call(this, renderer, scene, camera, geometry, material, group);
        } finally {
          if (cachedLabelGrp) cachedLabelGrp.visible = prevVis;
        }
      };
    }
    plazaGrp.add(mirrorPool);

    // 低调半透明水下环形检修口（统一置于东侧水面以下，不突兀悬浮）
    const ringMat = new THREE.MeshStandardMaterial({ color: '#5c6b66', roughness: 0.6, transparent: true, opacity: 0.48 });
    for (const [rx, rz] of [[5.4, -2.6]]) {
      const dr = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.30, 24), ringMat);
      dr.rotation.x = -Math.PI / 2;
      dr.position.set(rx, 0.214, rz);
      plazaGrp.add(dr);
    }

    // 4 块紧贴花岗岩池沿的圆角胶囊形深宝蓝警示牌（高清晰度，面向外侧）
    const postMat = new THREE.MeshStandardMaterial({ color: '#393e42', roughness: 0.48, metalness: 0.55 });
    const warnMatWater = new THREE.MeshStandardMaterial({
      map: getBluePoolWarningTexture('water'),
      transparent: true,
      alphaTest: 0.22,
      roughness: 0.36,
      metalness: 0.10,
      side: THREE.DoubleSide,
    });
    const warnMatPipe = new THREE.MeshStandardMaterial({
      map: getBluePoolWarningTexture('pipe'),
      transparent: true,
      alphaTest: 0.22,
      roughness: 0.36,
      metalness: 0.10,
      side: THREE.DoubleSide,
    });
    for (const [sx, sz, rotY, sw, sh, kind] of [
      [-0.4, -4.82, Math.PI, 0.64, 0.32, 'water'],
      [4.9, -4.05, Math.PI * 0.80, 0.58, 0.29, 'pipe'],
      [-6.0, -3.55, -Math.PI * 0.78, 0.56, 0.28, 'water'],
      [1.2, 4.78, 0, 0.58, 0.29, 'water'],
    ]) {
      const wg = new THREE.Group();
      wg.position.set(sx, 0.35, sz);
      wg.rotation.y = rotY;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.24, 8), postMat);
      pole.position.y = 0.08;
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), kind === 'pipe' ? warnMatPipe : warnMatWater);
      plaque.position.set(0, 0.28, 0.01);
      wg.add(pole, plaque);
      plazaGrp.add(wg);
    }

    // 4) 东半池（+3.5, 0）：双人抽象拉丝不锈钢雕塑 + 三层粗粝水洗石圆鼓座（对照 IMG_085340 精雕）
    const figGrp = new THREE.Group();
    figGrp.position.set(3.5, 0, 0);
    const pedDarkGranite = new THREE.MeshStandardMaterial({
      map: getCoarseGraniteTexture(),
      color: '#96938b',
      roughness: 0.90,
    });
    const pedMidGranite = new THREE.MeshStandardMaterial({
      map: getCoarseGraniteTexture(),
      color: '#bab7af',
      roughness: 0.86,
    });
    const ped1 = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.35, 0.38, 36), pedDarkGranite);
    ped1.position.y = 0.27;
    const ped2 = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.18, 0.28, 36), pedDarkGranite);
    ped2.position.y = 0.60;
    const ped3 = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.82, 0.14, 36), pedMidGranite);
    ped3.position.y = 0.81;
    const pedCap = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.07, 36), pedMidGranite);
    pedCap.position.y = 0.90;
    for (const pm of [ped1, ped2, ped3, pedCap]) {
      pm.castShadow = true;
      pm.receiveShadow = true;
      figGrp.add(pm);
    }

    const steelMat = new THREE.MeshStandardMaterial({
      color: '#d2d6da',
      roughness: 0.22,
      metalness: 0.85,
      envMapIntensity: 2.05,
    });

    for (const side of [-1, 1]) {
      // 双人 X 形收窄优雅交叉腿 -> 修长腰背弧线 -> 细颈
      const bodyGeo = createTaperedTube(
        [
          [side * -0.10, 0.92, side * 0.040],
          [side * 0.04, 1.32, side * 0.045],
          [side * 0.44, 1.72, side * 0.015],
          [side * 1.16, 1.80, 0.0],
          [side * 1.32, 2.26, 0.0],
          [side * 1.18, 2.74, 0.0],
          [side * 1.07, 2.98, 0.0],
        ],
        (u) => {
          if (u < 0.16) return 0.072 + u * 0.26;
          if (u < 0.36) return 0.114 + (u - 0.16) * 0.22;
          if (u < 0.58) return 0.158 - (u - 0.36) * 0.16;
          if (u < 0.78) return 0.122 + Math.sin(((u - 0.58) / 0.20) * Math.PI) * 0.032;
          return 0.112 - (u - 0.78) * 0.24;
        },
        36,
        16
      );
      // 上位双臂：自肩平滑上拱精确交汇于 (0, 3.00, 0)
      const upperArm = createTaperedTube(
        [
          [side * 1.14, 2.74, side * 0.03],
          [side * 0.72, 2.89, side * 0.015],
          [side * 0.34, 2.98, 0.0],
          [0, 3.00, 0],
        ],
        (u) => 0.084 - u * 0.018,
        22,
        12
      );
      // 下位双臂：自肩平滑下垂精确交汇于 (0, 2.50, 0)，围合舒展橄榄眼孔
      const lowerArm = createTaperedTube(
        [
          [side * 1.10, 2.66, -side * 0.03],
          [side * 0.68, 2.53, -side * 0.015],
          [side * 0.30, 2.50, 0.0],
          [0, 2.50, 0],
        ],
        (u) => 0.080 - u * 0.016,
        22,
        12
      );
      // 椭卵形流线头颅 + 尖尾水滴飘发丝带（替代生硬扁平楔块）
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 22, 16), steelMat);
      head.scale.set(1.32, 0.92, 0.82);
      head.rotation.z = side * 0.16;
      head.position.set(side * 1.05, 3.08, 0);
      head.castShadow = true;

      const hairGeo = createTaperedTube(
        [
          [0, 0, 0],
          [side * 0.18, 0.05, 0],
          [side * 0.40, 0.12, 0],
          [side * 0.62, 0.20, 0],
        ],
        (u) => 0.115 * Math.pow(1 - u, 0.82) + 0.012,
        18,
        12
      );
      hairGeo.scale(1, 0.62, 0.78);
      const hair = new THREE.Mesh(hairGeo, steelMat);
      hair.position.set(side * 1.06, 3.09, 0);
      hair.castShadow = true;

      for (const geo of [bodyGeo, upperArm, lowerArm]) {
        const m = new THREE.Mesh(geo, steelMat);
        m.castShadow = true;
        m.receiveShadow = true;
        figGrp.add(m);
      }
      figGrp.add(head, hair);
    }
    plazaGrp.add(figGrp);

    // 5) 西半池（-3.5, 0）：巨型彩色马赛克直角三角风帆碑（东侧 90° 竖直边 x=-1.25，西侧斜落至 x=-5.75，高 8.3m）
    const sailBase = new THREE.Mesh(
      new THREE.BoxGeometry(4.80, 0.62, 0.78),
      pedDarkGranite
    );
    sailBase.position.set(-3.50, 0.31, 0);
    sailBase.castShadow = true;
    sailBase.receiveShadow = true;
    plazaGrp.add(sailBase);

    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0);
    sailShape.lineTo(-4.50, 0);
    sailShape.lineTo(0, 8.30);
    sailShape.closePath();
    const sailGeo = new THREE.ExtrudeGeometry(sailShape, { depth: 0.46, bevelEnabled: false });
    sailGeo.translate(-1.25, 0.62, -0.23);
    {
      const pos = sailGeo.attributes.position;
      const norm = sailGeo.attributes.normal;
      const uv = sailGeo.attributes.uv;
      for (let i = 0; i < pos.count; i += 1) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const nz = Math.abs(norm.getZ(i));
        const uFace = Math.max(0, Math.min(1, (-1.25 - vx) / 4.50));
        const vFace = Math.max(0, Math.min(1, (vy - 0.62) / 8.30));
        // 窄竖边沿厚度方向按真实比例采样，避免砖格横向拉长 3 倍
        const uEdge = Math.max(0, Math.min(0.14, (vz + 0.23) / 4.50));
        uv.setXY(i, nz > 0.5 ? uFace : uEdge, vFace);
      }
      uv.needsUpdate = true;
    }
    const sailMesh = new THREE.Mesh(
      sailGeo,
      new THREE.MeshStandardMaterial({
        map: getJybMosaicSailTexture(),
        roughness: 0.42,
        metalness: 0.08,
        envMapIntensity: 0.9,
      })
    );
    sailMesh.castShadow = true;
    sailMesh.receiveShadow = true;
    plazaGrp.add(sailMesh);

    // 6) 外围 5 座小型彩色马赛克卫星雕塑（带灰石底座与精确 UV）
    const satPlinthMat = new THREE.MeshStandardMaterial({ color: '#787a76', roughness: 0.86 });
    const makeMosaicSlab = (shapePts, depth, wNorm, hNorm, variant, curvedBack = false) => {
      const sh = new THREE.Shape();
      if (curvedBack) {
        sh.moveTo(0, 0);
        sh.lineTo(wNorm, 0);
        sh.lineTo(wNorm, hNorm * 0.96);
        sh.quadraticCurveTo(wNorm * 0.25, hNorm * 1.05, 0, 0.08);
        sh.closePath();
      } else {
        shapePts.forEach(([x, y], i) => {
          if (i === 0) sh.moveTo(x, y);
          else sh.lineTo(x, y);
        });
        sh.closePath();
      }
      const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
      g.translate(0, 0, -depth * 0.5);
      g.computeBoundingBox();
      const bb = g.boundingBox;
      const sx = bb.max.x - bb.min.x || 1;
      const sy = bb.max.y - bb.min.y || 1;
      const pos = g.attributes.position;
      const uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i += 1) {
        uv.setXY(
          i,
          Math.max(0, Math.min(1, (pos.getX(i) - bb.min.x) / sx)),
          Math.max(0, Math.min(1, (pos.getY(i) - bb.min.y) / sy))
        );
      }
      uv.needsUpdate = true;
      const m = new THREE.Mesh(
        g,
        new THREE.MeshStandardMaterial({
          map: getJybSatelliteMosaicTexture(variant),
          roughness: 0.44,
          metalness: 0.06,
          envMapIntensity: 0.85,
        })
      );
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };
    const addSatellite = (lx, lz, rotY, plinthW, plinthD, plinthH, mesh, solidR) => {
      const sg = new THREE.Group();
      sg.position.set(lx, 0.08, lz);
      sg.rotation.y = rotY;
      const base = new THREE.Mesh(new THREE.BoxGeometry(plinthW, plinthH, plinthD), satPlinthMat);
      base.position.y = plinthH * 0.5;
      base.castShadow = true;
      base.receiveShadow = true;
      mesh.position.y = plinthH;
      sg.add(base, mesh);
      plazaGrp.add(sg);
      pushPlazaSolid(lx, lz, solidR);
    };

    // #1 东北高竖棱锥（绿/黄/红，加宽体量并与 #2 适当拉开）
    addSatellite(
      10.6, -4.6, -0.52, 1.90, 0.72, 0.16,
      makeMosaicSlab([[-0.92, 0], [0.92, 0], [-0.16, 1.95]], 0.38, 1.84, 1.95, 'ne_tall'),
      1.12
    );
    // #2 东北低矮直角三角楔体（钴蓝主面，配可见灰石基座）
    addSatellite(
      12.3, -1.6, -0.78, 2.38, 0.74, 0.18,
      makeMosaicSlab([[-1.12, 0], [1.12, 0], [-1.12, 0.90]], 0.42, 2.24, 0.90, 'ne_low'),
      1.18
    );
    // #3 东南小棱锥（黄/钴蓝/红橙）
    addSatellite(
      11.4, 5.6, 0.62, 1.58, 0.70, 0.14,
      makeMosaicSlab([[-0.76, 0], [0.76, 0], [0.05, 1.32]], 0.38, 1.52, 1.32, 'se_pyr'),
      0.95
    );
    // #4 南侧黑白彩点直角三角板（北移避开奶油色圆盘，竖直直角边朝西）
    addSatellite(
      -0.8, 6.20, 0.0, 2.75, 0.64, 0.16,
      makeMosaicSlab([[-1.35, 0], [1.35, 0], [-1.35, 1.65]], 0.38, 2.70, 1.65, 'south_bw'),
      1.25
    );
    // #5 西侧弧背鲨鱼鳍马赛克雕塑（前移至西卵石前坪清晰展示，避免被树池遮挡）
    const westFinMesh = makeMosaicSlab(null, 0.42, 1.75, 1.18, 'west_fin', true);
    westFinMesh.position.x = -0.87;
    addSatellite(-11.8, 0.45, 0.28, 1.84, 0.68, 0.16, westFinMesh, 1.05);

    // 7) 6 张无靠背木板石墩长椅（合批为 2 个 DrawCall）
    const benchTopGeos = [];
    const benchLegGeos = [];
    const benchDefs = [
      [12.2, -5.8, 0.65],
      [10.5, 7.2, -0.75],
      [4.2, 8.8, 0.0],
      [-1.2, 9.2, 0.0],
      [-6.2, 8.8, 0.15],
      [-9.5, -6.2, -0.45],
    ];
    for (const [bx, bz, byaw] of benchDefs) {
      const top = new THREE.BoxGeometry(1.60, 0.10, 0.42);
      top.rotateY(byaw);
      top.translate(bx, 0.44, bz);
      benchTopGeos.push(top);
      for (const lxOff of [-0.54, 0.54]) {
        const leg = new THREE.BoxGeometry(0.18, 0.38, 0.32);
        leg.translate(lxOff, 0.19, 0);
        leg.rotateY(byaw);
        leg.translate(bx, 0.04, bz);
        benchLegGeos.push(leg);
      }
      const dx = Math.cos(byaw) * 0.45;
      const dz = -Math.sin(byaw) * 0.45;
      pushPlazaSolid(bx + dx, bz + dz, 0.32);
      pushPlazaSolid(bx - dx, bz - dz, 0.32);
    }
    const benchTopMesh = new THREE.Mesh(
      mergeSimpleGeometries(benchTopGeos),
      new THREE.MeshStandardMaterial({ color: '#5a5248', roughness: 0.78 })
    );
    const benchLegMesh = new THREE.Mesh(
      mergeSimpleGeometries(benchLegGeos),
      new THREE.MeshStandardMaterial({ color: '#6d6f6d', roughness: 0.88 })
    );
    benchTopMesh.castShadow = true;
    benchTopMesh.receiveShadow = true;
    benchLegMesh.castShadow = true;
    plazaGrp.add(benchTopMesh, benchLegMesh);

    // 8) 2 处深棕双腿草坪提示牌（带印刷文案面板）+ 1 处木栅栏条纹水泵设备箱
    const brownBoardMat = new THREE.MeshStandardMaterial({ color: '#47362b', roughness: 0.76 });
    const noticeFrontMat = new THREE.MeshStandardMaterial({ map: getNoticeBoardSmallTexture(), roughness: 0.62 });
    const slatWoodMat = new THREE.MeshStandardMaterial({ map: getWoodSlatBoxTexture(), roughness: 0.84 });
    const lidWoodMat = new THREE.MeshStandardMaterial({ color: '#5c4b39', roughness: 0.82 });
    for (const [nx, nz, nRot] of [[-9.8, 4.8, 0.25], [12.6, 8.2, -0.35]]) {
      const ng = new THREE.Group();
      ng.position.set(nx, 0.08, nz);
      ng.rotation.y = nRot;
      const bPanel = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.64, 0.05), brownBoardMat);
      bPanel.position.y = 0.72;
      bPanel.castShadow = true;
      const frontA = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.60), noticeFrontMat);
      frontA.position.set(0, 0.72, 0.028);
      const frontB = frontA.clone();
      frontB.position.z = -0.028;
      frontB.rotation.y = Math.PI;
      ng.add(bPanel, frontA, frontB);
      for (const lxOff of [-0.18, 0.18]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.96, 0.05), brownBoardMat);
        leg.position.set(lxOff, 0.48, 0);
        ng.add(leg);
      }
      plazaGrp.add(ng);
    }
    const pumpGrp = new THREE.Group();
    pumpGrp.position.set(-6.8, 0.08, 4.2);
    const pumpBase = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.10, 0.98), pedDarkGranite);
    pumpBase.position.y = 0.05;
    const pumpBox = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.76, 0.88), slatWoodMat);
    pumpBox.position.y = 0.48;
    pumpBox.castShadow = true;
    pumpBox.receiveShadow = true;
    const pumpLid = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.96), lidWoodMat);
    pumpLid.position.y = 0.90;
    pumpLid.castShadow = true;
    pumpGrp.add(pumpBase, pumpBox, pumpLid);
    plazaGrp.add(pumpGrp);
    pushPlazaSolid(-6.8, 4.2, 0.65);

    // 9) 实景植物：西中圆树池涂白曲干树 + 西北层状平展雪松 + 柔和写实灌木簇与避让中央视线的外围乔木
    const limeMat = getBarkMaterial('whitewash');
    const barkMat = getBarkMaterial('platanus');

    // 西中圆形矮石树池 + 涂白曲干多枝小乔木
    const pitShape = new THREE.Shape();
    pitShape.absarc(0, 0, 0.88, 0, Math.PI * 2, false);
    const pitHole = new THREE.Path();
    pitHole.absarc(0, 0, 0.72, 0, Math.PI * 2, true);
    pitShape.holes.push(pitHole);
    const pitGeo = new THREE.ExtrudeGeometry(pitShape, { depth: 0.22, bevelEnabled: false, curveSegments: 20 }).rotateX(-Math.PI / 2);
    const pitMesh = new THREE.Mesh(pitGeo, new THREE.MeshStandardMaterial({ color: '#61635f', roughness: 0.88 }));
    pitMesh.position.set(-11.0, 0.08, -2.0);
    const pitSoil = new THREE.Mesh(
      new THREE.CircleGeometry(0.73, 18).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#463b2f', roughness: 0.96 })
    );
    pitSoil.position.set(-11.0, 0.14, -2.0);
    plazaGrp.add(pitMesh, pitSoil);
    for (const [bPts, isWhite] of [
      [[[-11.0, 0.12, -2.0], [-10.7, 0.58, -1.85], [-10.35, 1.04, -1.7]], true],
      [[[-10.35, 1.04, -1.7], [-9.2, 1.62, -1.3], [-8.3, 2.25, -1.05]], false],
      [[[-11.0, 0.12, -2.0], [-11.18, 0.62, -2.1], [-11.24, 1.08, -2.15]], true],
      [[[-11.24, 1.08, -2.15], [-11.55, 2.30, -2.2], [-11.1, 3.30, -1.8]], false],
      [[[-11.0, 0.12, -2.0], [-11.02, 0.68, -1.85], [-10.90, 1.06, -1.65]], true],
      [[[-10.90, 1.06, -1.65], [-10.35, 2.45, -1.4], [-10.0, 3.35, -1.2]], false],
    ]) {
      const m = new THREE.Mesh(
        createTaperedTube(bPts, (u) => (isWhite ? 0.115 - u * 0.025 : 0.08 - u * 0.042), 12, 8),
        isWhite ? limeMat : barkMat
      );
      m.castShadow = true;
      plazaGrp.add(m);
    }
    // 枝梢疏朗叶簇（写实叶片卡，随四季雪天自然变化）
    const pitLeafSpecs = [
      [-8.3, 2.32, -1.05, 0.62], [-8.85, 2.15, -1.22, 0.48],
      [-11.1, 3.38, -1.8, 0.72], [-11.52, 3.12, -2.05, 0.56], [-10.62, 3.45, -1.52, 0.52],
      [-10.0, 3.42, -1.2, 0.66], [-9.55, 3.15, -1.05, 0.46],
    ];
    const pitLeafInst = new THREE.InstancedMesh(
      buildShrubCardsGeo(1043),
      getHeroFoliageMaterial('broadleaf', { color: '#6b7844', deciduous: true }),
      pitLeafSpecs.length
    );
    pitLeafInst.castShadow = true;
    pitLeafInst.receiveShadow = true;
    pitLeafInst.frustumCulled = false;
    const jybDummy = new THREE.Object3D();
    pitLeafSpecs.forEach(([lx, ly, lz, lr], idx) => {
      jybDummy.position.set(lx, ly - lr * 0.48, lz);
      jybDummy.rotation.set(0, idx * 1.4, 0);
      jybDummy.scale.set(lr * 1.55, lr * 1.25, lr * 1.55);
      jybDummy.updateMatrix();
      pitLeafInst.setMatrixAt(idx, jybDummy.matrix);
    });
    pitLeafInst.instanceMatrix.needsUpdate = true;
    plazaGrp.add(pitLeafInst);
    pushPlazaSolid(-11.0, -2.0, 0.95);

    // 西北地标高大雪松（h=17.2m，Blender 写实分枝雪松原型 + 刷白基部）
    const cedarGrp = new THREE.Group();
    cedarGrp.position.set(-15.5, 0, -6.5);
    const blJybCedar = getBlenderTreePartsSync('tree_cedar');
    const useBlJybCedar = Boolean(blJybCedar?.trunkGeo && blJybCedar?.crownGeo);
    const cLime = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.35, 12), limeMat);
    cLime.position.y = 0.68;
    const cTrunkGeo = useBlJybCedar
      ? blJybCedar.trunkGeo
      : buildBranchTrunkGeometry({
        trunkH: 15.8, trunkR: 0.42, baseY: 1.25, branches: 12,
        branchStartY: 3.4, branchSpanY: 11.4, branchLen: 2.6,
        topRadiusRatio: 0.10, taperBranches: true, seed: 1045,
      });
    const cTrunk = new THREE.Mesh(cTrunkGeo, getBarkMaterial('cedar', null, useBlJybCedar ? { vertexColors: true } : undefined));
    if (useBlJybCedar) cTrunk.scale.set(1.55, 1.72, 1.55);
    cTrunk.castShadow = true;
    const cCrown = new THREE.Mesh(
      useBlJybCedar ? blJybCedar.crownGeo : buildCedarCanopyCardsGeo(1046),
      getHeroFoliageMaterial('cedar', { color: '#385438', deciduous: false })
    );
    cCrown.scale.set(1.55, 1.72, 1.55);
    cCrown.castShadow = true;
    cCrown.receiveShadow = true;
    cedarGrp.add(cLime, cTrunk, cCrown);
    plazaGrp.add(cedarGrp);
    pushPlazaSolid(-15.5, -6.5, 0.55);

    // 外围东侧与南侧涂白乔木（避开正南 360 拍摄视线中轴，Blender 写实分枝树干 + 阔叶叶簇卡冠）
    const treePts = [
      [15.4, -10.2, 8.8], [15.6, -3.5, 9.2], [15.4, 3.0, 8.6], [15.2, 8.6, 8.0],
      [-12.2, 13.5, 6.4], [10.6, 13.5, 6.2],
    ];
    const blJybBroad = getBlenderTreePartsSync('tree_broadleaf_a');
    const useBlJybBroad = Boolean(blJybBroad?.trunkBaseGeo && blJybBroad?.trunkUpperGeo && blJybBroad?.crownGeo);
    const jybLimeInst = new THREE.InstancedMesh(
      useBlJybBroad ? blJybBroad.trunkBaseGeo : new THREE.CylinderGeometry(0.15, 0.18, 1.05, 8),
      useBlJybBroad ? getBarkMaterial('whitewash', null, { vertexColors: true }) : limeMat,
      treePts.length
    );
    const jybTrunkGeo = useBlJybBroad
      ? blJybBroad.trunkUpperGeo
      : buildBranchTrunkGeometry({ trunkH: 3.2, trunkR: 0.18, baseY: 1.0, branches: 5, branchStartY: 2.6, branchLen: 1.4, seed: 1049 });
    const jybCrownGeo = useBlJybBroad ? blJybBroad.crownGeo : buildBroadleafCanopyCardsGeo(1050);
    const jybTrunkInst = new THREE.InstancedMesh(
      jybTrunkGeo,
      useBlJybBroad ? getBarkMaterial('platanus', null, { vertexColors: true }) : barkMat,
      treePts.length
    );
    const jybCrownInst = new THREE.InstancedMesh(jybCrownGeo, getHeroFoliageMaterial('broadleaf', { color: '#567442', deciduous: true }), treePts.length);
    jybTrunkInst.castShadow = true;
    jybTrunkInst.frustumCulled = false;
    jybCrownInst.castShadow = true;
    jybCrownInst.receiveShadow = true;
    jybCrownInst.frustumCulled = false;
    treePts.forEach(([tx, tz, th], idx) => {
      const sc = th / 7.8;
      jybDummy.position.set(tx, useBlJybBroad ? 0 : 0.52 * sc, tz);
      jybDummy.rotation.set(0, idx * 1.1, 0);
      jybDummy.scale.setScalar(sc);
      jybDummy.updateMatrix();
      jybLimeInst.setMatrixAt(idx, jybDummy.matrix);
      jybDummy.position.set(tx, 0, tz);
      jybDummy.updateMatrix();
      jybTrunkInst.setMatrixAt(idx, jybDummy.matrix);
      jybCrownInst.setMatrixAt(idx, jybDummy.matrix);
    });
    jybLimeInst.instanceMatrix.needsUpdate = true;
    jybTrunkInst.instanceMatrix.needsUpdate = true;
    jybCrownInst.instanceMatrix.needsUpdate = true;
    plazaGrp.add(jybLimeInst, jybTrunkInst, jybCrownInst);

    // 错落有机修剪灌木簇（写实灌木叶片卡）
    const jybShrubSpecs = [
      [-17.4, -1.6, 1.28], [-16.2, 1.5, 1.38],
      [11.4, -7.8, 0.72], [9.8, -8.5, 0.65],
      [5.5, 10.6, 0.76], [0.6, 10.8, 0.70],
      [-4.8, 10.5, 0.78], [-12.6, 9.8, 0.72],
    ];
    const jybShrubInst = new THREE.InstancedMesh(
      buildShrubCardsGeo(1052),
      getHeroFoliageMaterial('shrub', { color: '#3f5c34', deciduous: false }),
      jybShrubSpecs.length
    );
    jybShrubInst.castShadow = true;
    jybShrubInst.receiveShadow = true;
    jybShrubInst.frustumCulled = false;
    jybShrubSpecs.forEach(([sx, sz, sr], idx) => {
      jybDummy.position.set(sx, 0.05, sz);
      jybDummy.rotation.set(0, idx * 1.25, 0);
      jybDummy.scale.set(sr * 1.55, sr * 1.25, sr * 1.55);
      jybDummy.updateMatrix();
      jybShrubInst.setMatrixAt(idx, jybDummy.matrix);
    });
    jybShrubInst.instanceMatrix.needsUpdate = true;
    plazaGrp.add(jybShrubInst);

    // 10) 005 新教学楼南侧国旗杆（世界坐标 [92, 62]，低矮圆形花坛基座 + 14m 银白旗杆 + 红旗，估算尺寸）
    const flagGrp = new THREE.Group();
    flagGrp.position.set(92, 0, 62);
    const fBase = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 0.42, 20), applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#c4c2ba', roughness: 0.82 }), { minUp: 0.45, maxUp: 0.85, strength: 0.88 }));
    fBase.position.y = 0.21;
    const fSoil = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 0.45, 20), applyRoofSnow(new THREE.MeshStandardMaterial({ color: '#c43b3b', roughness: 0.86 }), { minUp: 0.40, maxUp: 0.80, strength: 0.88 }));
    fSoil.position.y = 0.24;
    const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.11, 14.0, 10), new THREE.MeshStandardMaterial({ color: '#d8dde2', roughness: 0.28, metalness: 0.72 }));
    fPole.position.y = 7.2;
    fPole.castShadow = true;
    const fFinial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: '#e5c158', roughness: 0.3, metalness: 0.8 }));
    fFinial.position.y = 14.28;
    const fCloth = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), new THREE.MeshStandardMaterial({ color: '#d62822', roughness: 0.72, side: THREE.DoubleSide }));
    fCloth.position.set(1.26, 13.0, 0);
    flagGrp.add(fBase, fSoil, fPole, fFinial, fCloth);
    streetGroup.add(flagGrp);
    jybPlazaSolidCircles.push([92, 62, 2.0]);

    // 11) 030 与 031 之间 2F 浅灰干挂石材连廊门洞（精准对齐两楼东/西端实测边 [45.54, -194.82]，倾角 +0.22 rad，宽 8.4m）
    const linkGrp = new THREE.Group();
    linkGrp.position.set(45.54, 0, -194.82);
    linkGrp.rotation.y = 0.22;
    const linkStoneMat = new THREE.MeshStandardMaterial({ color: '#c9ccc9', roughness: 0.78 });
    const linkRailMat = new THREE.MeshStandardMaterial({ color: '#cbd2d6', roughness: 0.34, metalness: 0.52 });
    const linkGeos = [];
    for (const lx of [-2.8, 2.8]) {
      for (const lz of [-2.4, 2.4]) {
        const pg = new THREE.BoxGeometry(0.68, 6.8, 0.68);
        pg.translate(lx, 3.4, lz);
        linkGeos.push(pg);
        const base = new THREE.BoxGeometry(0.92, 0.36, 0.92);
        base.translate(lx, 0.18, lz);
        linkGeos.push(base);
      }
    }
    const deckG = new THREE.BoxGeometry(8.6, 0.45, 6.0);
    deckG.translate(0, 3.65, 0);
    linkGeos.push(deckG);
    const roofG = new THREE.BoxGeometry(8.8, 0.48, 6.2);
    roofG.translate(0, 6.95, 0);
    linkGeos.push(roofG);
    const linkMesh = new THREE.Mesh(mergeSimpleGeometries(linkGeos), linkStoneMat);
    linkMesh.castShadow = true;
    linkMesh.receiveShadow = true;
    const rGeos = [];
    for (const lz of [-2.75, 2.75]) {
      const bar = new THREE.BoxGeometry(7.8, 0.96, 0.10);
      bar.translate(0, 4.35, lz);
      rGeos.push(bar);
    }
    linkGrp.add(linkMesh, new THREE.Mesh(mergeSimpleGeometries(rGeos), linkRailMat));
    for (const [bx, txt] of [[-3.2, '30'], [3.2, '31']]) {
      const pTex = getSignTexture(txt, 'dorm_blue_plaque');
      const pMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.4 }));
      pMesh.position.set(bx, 2.55, 2.74);
      linkGrp.add(pMesh);
    }
    streetGroup.add(linkGrp);
  }

  const dummy = new THREE.Object3D();
  const whitePoleMat = new THREE.MeshStandardMaterial({ color: '#dde0e2', roughness: 0.45, metalness: 0.35 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.42, metalness: 0.58 });
  const lampGlobeMat = new THREE.MeshStandardMaterial({
    color: '#fff8ec',
    emissive: '#ffbd66',
    emissiveIntensity: 0.08,
    roughness: 0.25,
    metalness: 0.05,
  });
  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: '#ffecd0',
    emissive: '#ffaa48',
    emissiveIntensity: 0.08,
    roughness: 0.32,
  });
  const unlitLampGlassMat = new THREE.MeshStandardMaterial({
    color: '#8f9aa6',
    roughness: 0.36,
    metalness: 0.08,
  });
  const graniteMat = new THREE.MeshStandardMaterial({ color: '#c4c1b8', roughness: 0.72, metalness: 0.05 });
  const benchLegMat = new THREE.MeshStandardMaterial({ color: '#7a7d80', roughness: 0.85 });
  const signPostMat = new THREE.MeshStandardMaterial({ color: '#39464d', roughness: 0.55, metalness: 0.4 });
  const signBoardMat = new THREE.MeshStandardMaterial({ color: '#1f644c', roughness: 0.45 });
  const zebraMat = new THREE.MeshBasicMaterial({ color: '#eef0ec', transparent: true, opacity: 0.72, depthWrite: false });
  const scalable = [];
  // 深夜自动熄灯仅切换灯头亮灭（灯杆始终按画质全量保留立于原地，不凭空消失）
  const lampHeadPairs = [];
  const lampDisasterGroups = [];
  const _offMatTmp = new THREE.Matrix4();
  let lampDisasterDirty = false;
  let lampQualityTier = 'high';
  let lampPresetKey = 'afternoon';
  let lampNightRatio = 1;
  let lampNightAuto = false;
  function applyStreetCounts() {
    const qRatio = lampQualityTier === 'low' ? 0.35 : lampQualityTier === 'medium' ? 0.70 : 1.0;
    const timeRatio = (lampNightAuto && isPeacefulLitPreset(lampPresetKey)) ? lampNightRatio : 1;
    for (const item of scalable) {
      item.mesh.count = Math.max(1, Math.round(item.full * qRatio));
    }
    for (const pair of lampHeadPairs) {
      const totalVis = Math.max(1, Math.round(pair.full * qRatio));
      const litCount = Math.max(1, Math.min(totalVis, Math.round(totalVis * timeRatio)));
      pair.litInst.count = litCount;
      const offCount = Math.max(0, totalVis - litCount);
      for (let k = 0; k < offCount; k += 1) {
        pair.litInst.getMatrixAt(litCount + k, _offMatTmp);
        pair.offInst.setMatrixAt(k, _offMatTmp);
      }
      pair.offInst.count = offCount;
      if (offCount > 0) pair.offInst.instanceMatrix.needsUpdate = true;
    }
    syncStreetCollisions();
  }

  // 1) 五头玉兰球形灯（瘦西湖 & 荷花池中轴经典造型）
  if (magnoliaLamps.length > 0) {
    const n = magnoliaLamps.length;
    const poleParts = [
      (() => { const g = new THREE.CylinderGeometry(0.08, 0.14, 5.4, 8); g.translate(0, 2.7, 0); return g; })(),
      (() => { const g = new THREE.CylinderGeometry(0.24, 0.30, 0.55, 8); g.translate(0, 0.28, 0); return g; })(),
      (() => { const g = new THREE.BoxGeometry(1.18, 0.07, 0.07); g.translate(0, 4.75, 0); return g; })(),
      (() => { const g = new THREE.BoxGeometry(0.07, 0.07, 1.18); g.translate(0, 4.75, 0); return g; })(),
    ];
    const globeParts = [
      (() => { const g = new THREE.SphereGeometry(0.26, 8, 7); g.translate(0, 5.58, 0); return g; })(),
      (() => { const g = new THREE.SphereGeometry(0.20, 7, 6); g.translate(0.58, 4.98, 0); return g; })(),
      (() => { const g = new THREE.SphereGeometry(0.20, 7, 6); g.translate(-0.58, 4.98, 0); return g; })(),
      (() => { const g = new THREE.SphereGeometry(0.20, 7, 6); g.translate(0, 4.98, 0.58); return g; })(),
      (() => { const g = new THREE.SphereGeometry(0.20, 7, 6); g.translate(0, 4.98, -0.58); return g; })(),
    ];
    const blMagPole = getCachedBlenderSubmeshGeometrySync('lego', 'lamp_magnolia', 'pole');
    const blMagGlobe = getCachedBlenderSubmeshGeometrySync('lego', 'lamp_magnolia', 'globes');
    const globeGeoFinal = blMagPole && blMagGlobe ? blMagGlobe : mergeSimpleGeometries(globeParts);
    const poleInst = new THREE.InstancedMesh(blMagPole && blMagGlobe ? blMagPole : mergeSimpleGeometries(poleParts), whitePoleMat, n);
    const globeInst = new THREE.InstancedMesh(globeGeoFinal, lampGlobeMat, n);
    const offGlobeInst = new THREE.InstancedMesh(globeGeoFinal, unlitLampGlassMat, n);
    offGlobeInst.count = 0;
    poleInst.castShadow = true;
    magnoliaLamps.forEach((l, idx) => {
      dummy.position.set(l.x, 0, l.z);
      dummy.rotation.set(0, l.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(idx, dummy.matrix);
      globeInst.setMatrixAt(idx, dummy.matrix);
      offGlobeInst.setMatrixAt(idx, dummy.matrix);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    globeInst.instanceMatrix.needsUpdate = true;
    offGlobeInst.instanceMatrix.needsUpdate = true;
    streetGroup.add(poleInst, globeInst, offGlobeInst);
    scalable.push({ mesh: poleInst, full: n });
    lampHeadPairs.push({ litInst: globeInst, offInst: offGlobeInst, full: n });
    lampDisasterGroups.push({ list: magnoliaLamps, poleInst, headInst: globeInst });
  }

  // 2) 江南黑铁仿古方形宫灯（瘦西湖东门与半塘沿湖带）
  if (palaceLamps.length > 0) {
    const n = palaceLamps.length;
    const frameParts = [
      (() => { const g = new THREE.CylinderGeometry(0.07, 0.11, 3.6, 6); g.translate(0, 1.8, 0); return g; })(),
      (() => { const g = new THREE.ConeGeometry(0.46, 0.34, 4); g.rotateY(Math.PI / 4); g.translate(0, 4.25, 0); return g; })(),
    ];
    const lanternGeo = new THREE.BoxGeometry(0.38, 0.52, 0.38);
    lanternGeo.translate(0, 3.84, 0);
    const blPalFrame = getCachedBlenderSubmeshGeometrySync('lego', 'lamp_palace', 'frame');
    const blPalGlass = getCachedBlenderSubmeshGeometrySync('lego', 'lamp_palace', 'glass');
    const glassGeoFinal = blPalFrame && blPalGlass ? blPalGlass : lanternGeo;
    const frameInst = new THREE.InstancedMesh(blPalFrame && blPalGlass ? blPalFrame : mergeSimpleGeometries(frameParts), darkIronMat, n);
    const glassInst = new THREE.InstancedMesh(glassGeoFinal, lanternGlassMat, n);
    const offGlassInst = new THREE.InstancedMesh(glassGeoFinal, unlitLampGlassMat, n);
    offGlassInst.count = 0;
    frameInst.castShadow = true;
    palaceLamps.forEach((l, idx) => {
      dummy.position.set(l.x, 0, l.z);
      dummy.rotation.set(0, l.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      frameInst.setMatrixAt(idx, dummy.matrix);
      glassInst.setMatrixAt(idx, dummy.matrix);
      offGlassInst.setMatrixAt(idx, dummy.matrix);
    });
    frameInst.instanceMatrix.needsUpdate = true;
    glassInst.instanceMatrix.needsUpdate = true;
    offGlassInst.instanceMatrix.needsUpdate = true;
    streetGroup.add(frameInst, glassInst, offGlassInst);
    scalable.push({ mesh: frameInst, full: n });
    lampHeadPairs.push({ litInst: glassInst, offInst: offGlassInst, full: n });
    lampDisasterGroups.push({ list: palaceLamps, poleInst: frameInst, headInst: glassInst });
  }

  // 3) 现代校园纤细路灯
  if (modernLamps.length > 0) {
    const n = modernLamps.length;
    const mPoleParts = [
      (() => { const g = new THREE.CylinderGeometry(0.06, 0.11, 5.0, 6); g.translate(0, 2.5, 0); return g; })(),
      (() => { const g = new THREE.BoxGeometry(0.09, 0.08, 0.95); g.translate(0, 4.92, 0.42); return g; })(),
    ];
    const headGeo = new THREE.BoxGeometry(0.24, 0.12, 0.44);
    headGeo.translate(0, 4.86, 0.78);
    const blModPole = getCachedBlenderSubmeshGeometrySync('lego', 'lamp_modern', 'pole');
    const blModHead = getCachedBlenderSubmeshGeometrySync('lego', 'lamp_modern', 'head');
    const headGeoFinal = blModPole && blModHead ? blModHead : headGeo;
    const mPoleInst = new THREE.InstancedMesh(blModPole && blModHead ? blModPole : mergeSimpleGeometries(mPoleParts), darkIronMat, n);
    const mHeadInst = new THREE.InstancedMesh(headGeoFinal, lampGlobeMat, n);
    const offHeadInst = new THREE.InstancedMesh(headGeoFinal, unlitLampGlassMat, n);
    offHeadInst.count = 0;
    mPoleInst.castShadow = true;
    modernLamps.forEach((l, idx) => {
      dummy.position.set(l.x, 0, l.z);
      dummy.rotation.set(0, l.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mPoleInst.setMatrixAt(idx, dummy.matrix);
      mHeadInst.setMatrixAt(idx, dummy.matrix);
      offHeadInst.setMatrixAt(idx, dummy.matrix);
    });
    mPoleInst.instanceMatrix.needsUpdate = true;
    mHeadInst.instanceMatrix.needsUpdate = true;
    offHeadInst.instanceMatrix.needsUpdate = true;
    streetGroup.add(mPoleInst, mHeadInst, offHeadInst);
    scalable.push({ mesh: mPoleInst, full: n });
    lampHeadPairs.push({ litInst: mHeadInst, offInst: offHeadInst, full: n });
    lampDisasterGroups.push({ list: modernLamps, poleInst: mPoleInst, headInst: mHeadInst });
  }

  // 4) 扬大实景标志性花岗岩石球阵列（直径 0.50m）
  if (bollards.length > 0) {
    const n = bollards.length;
    const ballGeo = new THREE.SphereGeometry(0.26, 10, 8);
    ballGeo.translate(0, 0.28, 0);
    const blBollard = getCachedBlenderSubmeshGeometrySync('lego', 'stone_bollard');
    const ballInst = new THREE.InstancedMesh(blBollard || ballGeo, graniteMat, n);
    ballInst.castShadow = true;
    ballInst.receiveShadow = true;
    bollards.forEach((b, idx) => {
      dummy.position.set(b.x, 0.06, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ballInst.setMatrixAt(idx, dummy.matrix);
    });
    ballInst.instanceMatrix.needsUpdate = true;
    streetGroup.add(ballInst);
    scalable.push({ mesh: ballInst, full: n });
  }

  // 5) 花岗岩条石长凳
  if (benches.length > 0) {
    const n = benches.length;
    const seatGeo = new THREE.BoxGeometry(1.75, 0.12, 0.52);
    seatGeo.translate(0, 0.46, 0);
    const legParts = [
      (() => { const g = new THREE.BoxGeometry(0.18, 0.42, 0.44); g.translate(-0.62, 0.21, 0); return g; })(),
      (() => { const g = new THREE.BoxGeometry(0.18, 0.42, 0.44); g.translate(0.62, 0.21, 0); return g; })(),
    ];
    const blBenchSeat = getCachedBlenderSubmeshGeometrySync('lego', 'stone_bench', 'seat');
    const blBenchLegs = getCachedBlenderSubmeshGeometrySync('lego', 'stone_bench', 'legs');
    const seatInst = new THREE.InstancedMesh(blBenchSeat && blBenchLegs ? blBenchSeat : seatGeo, graniteMat, n);
    const legInst = new THREE.InstancedMesh(blBenchSeat && blBenchLegs ? blBenchLegs : mergeSimpleGeometries(legParts), benchLegMat, n);
    seatInst.castShadow = true;
    seatInst.receiveShadow = true;
    benches.forEach((b, idx) => {
      dummy.position.set(b.x, 0.05, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      seatInst.setMatrixAt(idx, dummy.matrix);
      legInst.setMatrixAt(idx, dummy.matrix);
    });
    seatInst.instanceMatrix.needsUpdate = true;
    legInst.instanceMatrix.needsUpdate = true;
    streetGroup.add(seatInst, legInst);
    scalable.push({ mesh: seatInst, full: n }, { mesh: legInst, full: n });
  }

  // 6) 绿底立柱校园导视牌
  if (signposts.length > 0) {
    const n = signposts.length;
    const spPole = new THREE.CylinderGeometry(0.055, 0.065, 2.35, 6);
    spPole.translate(0, 1.18, 0);
    const spBoards = [
      (() => { const g = new THREE.BoxGeometry(0.95, 0.22, 0.05); g.translate(0.32, 2.15, 0); return g; })(),
      (() => { const g = new THREE.BoxGeometry(0.85, 0.20, 0.05); g.translate(-0.28, 1.86, 0); return g; })(),
    ];
    const spPoleInst = new THREE.InstancedMesh(spPole, signPostMat, n);
    const spBoardInst = new THREE.InstancedMesh(mergeSimpleGeometries(spBoards), signBoardMat, n);
    spPoleInst.castShadow = true;
    signposts.forEach((sp, idx) => {
      dummy.position.set(sp.x, 0.05, sp.z);
      dummy.rotation.set(0, sp.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      spPoleInst.setMatrixAt(idx, dummy.matrix);
      spBoardInst.setMatrixAt(idx, dummy.matrix);
    });
    spPoleInst.instanceMatrix.needsUpdate = true;
    spBoardInst.instanceMatrix.needsUpdate = true;
    streetGroup.add(spPoleInst, spBoardInst);
    scalable.push({ mesh: spPoleInst, full: n }, { mesh: spBoardInst, full: n });
  }

  // 7) 路口斑马线
  if (crosswalks.length > 0) {
    const stripeParts = [];
    for (let s = -2; s <= 2; s += 1) {
      const g = new THREE.PlaneGeometry(0.42, 2.2);
      g.rotateX(-Math.PI / 2);
      g.translate(s * 0.92, 0, 0);
      stripeParts.push(g);
    }
    const cwInst = new THREE.InstancedMesh(mergeSimpleGeometries(stripeParts), zebraMat, crosswalks.length);
    cwInst.renderOrder = 225;
    crosswalks.forEach((cw, idx) => {
      dummy.position.set(cw.x, cw.y, cw.z);
      dummy.rotation.set(0, cw.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cwInst.setMatrixAt(idx, dummy.matrix);
    });
    cwInst.instanceMatrix.needsUpdate = true;
    streetGroup.add(cwInst);
  }

  // 7.5) Batch 9：瘦西湖东侧园林曲尺古建景墙转角（与校园东侧白墙黛瓦景墙同高同材：2.2m 白墙 + 0.85m 黛瓦压顶）
  // 每个 L 形景墙外转角压顶精确挂 1 件 eave_corner_jiangnan 嫩戗翘角（局部参数按 0.85m 平顶压顶截面拟合：底面嵌压顶石内不外露、外挑 1.15m 起翘）
  if (campusId === 'shouxi' && hasB9Subs('eave_corner_jiangnan', ['tiles', 'ridge'])) {
    const wallMat = getSharedEnvMat('terrain_east_wall', () => new THREE.MeshStandardMaterial({ color: '#f0eee8', roughness: 0.84 }));
    const capMat = getSharedEnvMat('terrain_east_wall_tile', () => new THREE.MeshStandardMaterial({ color: '#333b42', roughness: 0.78 }));
    const yCapTop = 2.425;
    // 在东门内侧路东侧绿地（避开道路/建筑/水系/校门/树干/路灯）确定性扫描可落位点，选取 2 处间距 >=14m 的同向曲尺景墙转角
    const wallPtsCheck = (spec) => {
      const c = Math.cos(spec.ry), s = Math.sin(spec.ry);
      const toWX = (lx, lz) => spec.x + lx * c + lz * s;
      const toWZ = (lx, lz) => spec.z - lx * s + lz * c;
      const pts = [];
      for (let t = 0.15; t <= spec.L1 + 0.15; t += 0.4) pts.push([toWX(t, 0.425), toWZ(t, 0.425)]);
      for (let t = 0.15; t <= spec.L2 + 0.15; t += 0.4) pts.push([toWX(0.425, t), toWZ(0.425, t)]);
      return pts;
    };
    const evalWallSpec = (sp) => {
      const pts = wallPtsCheck(sp);
      let minTree = 1e9, minLamp = 1e9;
      for (const [wx, wz] of pts) {
        if (!isStreetPropClear(wx, wz, 1.1)) return { ok: false, reason: 'prop' };
        if (pointOnAnyRoad(wx, wz, 1.4)) return { ok: false, reason: 'road' };
        for (const tp of treePositions) {
          const d = Math.hypot((tp.x ?? tp[0]) - wx, (tp.z ?? tp[1]) - wz);
          if (d < minTree) minTree = d;
        }
        for (const lp of allLampPos) {
          const d = Math.hypot(lp[0] - wx, lp[1] - wz);
          if (d < minLamp) minLamp = d;
        }
      }
      const c = Math.cos(sp.ry), s = Math.sin(sp.ry);
      // 外挑翘角尖位于局部 (-1.15, -1.15)
      const tipWX = sp.x - 1.15 * c - 1.15 * s, tipWZ = sp.z + 1.15 * s - 1.15 * c;
      for (const tp of treePositions) {
        const dTip = Math.hypot((tp.x ?? tp[0]) - tipWX, (tp.z ?? tp[1]) - tipWZ);
        if (dTip < 1.5) return { ok: false, reason: 'tipTree' };
      }
      if (minTree < 1.2) return { ok: false, reason: 'tree', minTree };
      if (minLamp < 1.5) return { ok: false, reason: 'lamp', minLamp };
      return { ok: true, pts, minTree, minLamp };
    };
    const validSpecs = [];
    for (const ry of [Math.PI / 4]) {
      for (let x = 294.5; x <= 302.6; x += 1.0) {
        for (let z = -36; z <= 56; z += 2.0) {
          const sp = { x, z, ry, L1: 4.4, L2: 4.4 };
          const r = evalWallSpec(sp);
          if (r.ok) validSpecs.push({ ...sp, pts: r.pts });
        }
      }
    }
    // 按离 z=26 园林中心距离排序，挑选 2 个间距 >=14m 且互不穿插的落位（两樘同款同向曲尺景墙自成对称序列）
    validSpecs.sort((a, b) => Math.hypot(a.x - 298, a.z - 26) - Math.hypot(b.x - 298, b.z - 26));
    const chosen = [];
    for (const cand of validSpecs) {
      if (chosen.length >= 2) break;
      if (chosen.some((c0) => {
        if (Math.hypot(c0.x - cand.x, c0.z - cand.z) < 14.0) return true;
        return cand.pts.some((p) => c0.pts.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 3.2));
      })) continue;
      chosen.push(cand);
    }
    const wallDiagRows = [{ validCount: validSpecs.length, chosen: chosen.map((c) => [c.x, c.z]) }];
    for (const sp of chosen) {
      const wg = new THREE.Group();
      wg.position.set(sp.x, 0, sp.z);
      wg.rotation.y = sp.ry;
      // 行走碰撞：曲尺景墙 A/B 两段墙身登记为实体矩形（与下方 BoxGeometry 尺寸一致）
      {
        const wc = Math.cos(sp.ry);
        const ws = Math.sin(sp.ry);
        const toW2X = (lx, lz) => sp.x + lx * wc + lz * ws;
        const toW2Z = (lx, lz) => sp.z - lx * ws + lz * wc;
        const ax = 0.15 + sp.L1 * 0.5;
        addExtraRect(toW2X(ax, 0.425), toW2Z(ax, 0.425), sp.L1, 0.55, sp.ry);
        const bD = sp.L2 - 0.55;
        if (bD > 0.2) {
          const bz = 0.70 + bD * 0.5;
          addExtraRect(toW2X(0.425, bz), toW2Z(0.425, bz), 0.55, bD, sp.ry);
        }
      }
      wg.name = 'b9_jiangnan_wall_corner';
      wg.userData.b9JiangnanWallCorner = true;
      // 压顶两段 L 形无共面重叠拼接（A 段含转角方，B 段自 A 段内缘接续）
      const capA = new THREE.Mesh(new THREE.BoxGeometry(sp.L1 + 0.15, 0.25, 0.85), capMat);
      capA.position.set((sp.L1 + 0.15) * 0.5, 2.30, 0.425);
      const capBLen = sp.L2 + 0.15 - 0.85;
      const capB = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.25, capBLen), capMat);
      capB.position.set(0.425, 2.30, 0.85 + capBLen * 0.5);
      // 墙身嵌入地面 7.5cm、上端嵌入压顶内 10cm（y ∈ [-0.075, 2.275]）
      const wallA = new THREE.Mesh(new THREE.BoxGeometry(sp.L1, 2.35, 0.55), wallMat);
      wallA.position.set(0.15 + sp.L1 * 0.5, 1.10, 0.425);
      const wallB = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.35, sp.L2 - 0.55), wallMat);
      wallB.position.set(0.425, 1.10, 0.70 + (sp.L2 - 0.55) * 0.5);
      for (const m of [capA, capB, wallA, wallB]) {
        m.castShadow = true;
        m.receiveShadow = true;
        wg.add(m);
      }
      // 局部坐标：外角平分线为 (-X,-Z) 对角方向，模型局部 (+X,+Z) 经 rotY=PI 映射至 (-X,-Z)
      // 墙帽尺度适配（sx=sz=0.72, sy=0.80）：根翼嵌坐压顶面下 0.6~6cm（瓦顶始终高出压顶面 >=2cm 零悬露），外挑尖伸出角外约 1.24m、翘起约 0.92m
      const wD0 = 0.06;
      queueB9Unit(wg, 'eave_corner_jiangnan', [{
        x: wD0 * Math.SQRT1_2, y: yCapTop + 0.12, z: wD0 * Math.SQRT1_2, rotY: Math.PI, sx: 0.72, sy: 0.8, sz: 0.72,
      }]);
      streetGroup.add(wg);
    }
    streetGroup.userData.b9WallDiag = wallDiagRows;
    flushB9();
  }

  // 8) 真实地标多向校园导视牌、发光玻璃宣传橱窗、校门/广场立体花箱与滨水休闲木廊架
  const microCtrl = addCampusMicroLandscape(streetGroup, data, junctions, isStreetPropClear, treePositions);

  // 行人碰撞：只登记当前实际渲染出来的路灯/石球/条石凳（实例数量随画质与自动夜间亮灯递减），
  // 加上微景观（宣传栏、廊架自 6.17 起；导视牌、花箱、绿篱自 2027-01-01 起按可见实例）与当前画质可见的乔木（每棵 1 圆，r=0.42m）。
  // 估算：五头玉兰灯/宫灯/庭院灯基座半径 0.22/0.14/0.15m，石球 0.26m，条石凳用 2 个 r=0.32 圆近似
  let solidCircleSink = null;
  function collectVisibleStreetCircles() {
    const qRatio = lampQualityTier === 'low' ? 0.35 : lampQualityTier === 'medium' ? 0.70 : 1.0;
    const circles = [];
    const addLamps = (list, radius) => {
      if (list.length === 0) return;
      const n = Math.max(1, Math.min(list.length, Math.round(list.length * qRatio)));
      for (let i = 0; i < n; i += 1) circles.push([list[i].x, list[i].z, radius]);
    };
    addLamps(magnoliaLamps, 0.22);
    addLamps(palaceLamps, 0.14);
    addLamps(modernLamps, 0.15);
    if (bollards.length > 0) {
      const n = Math.max(1, Math.min(bollards.length, Math.round(bollards.length * qRatio)));
      for (let i = 0; i < n; i += 1) circles.push([bollards[i].x, bollards[i].z, 0.26]);
    }
    if (benches.length > 0) {
      const n = Math.max(1, Math.min(benches.length, Math.round(benches.length * qRatio)));
      for (let i = 0; i < n; i += 1) {
        const b = benches[i];
        const dx = Math.cos(b.yaw) * 0.45;
        const dz = -Math.sin(b.yaw) * 0.45;
        circles.push([b.x + dx, b.z + dz, 0.32], [b.x - dx, b.z - dz, 0.32]);
      }
    }
    const microCircles = microCtrl.getSolidCircles?.() || [];
    for (const c of microCircles) circles.push(c);
    for (const c of jybPlazaSolidCircles) circles.push(c);
    for (const c of hhcPlazaSolidCircles) circles.push(c);
    // 乔木（当前画质可见的 LOD 实例）碰撞圆：每棵 1 圆
    if (treeSolidFn) {
      const treeCircles = treeSolidFn() || [];
      for (let i = 0; i < treeCircles.length; i += 1) circles.push(treeCircles[i]);
    }
    return circles;
  }
  function syncStreetCollisions() {
    if (solidCircleSink) solidCircleSink(collectVisibleStreetCircles());
  }

  return {
    getSolidCircles() {
      return collectVisibleStreetCircles();
    },
    setSolidCircleSink(sink) {
      solidCircleSink = typeof sink === 'function' ? sink : null;
      if (solidCircleSink) solidCircleSink(collectVisibleStreetCircles());
    },
    setLightingPreset(presetKey) {
      lampPresetKey = presetKey || 'afternoon';
      const nightGlow = presetKey === 'dawn'
        ? 2.9
        : isPeacefulNightPreset(presetKey)
          ? 2.75
          : presetKey === 'dusk'
            ? 2.4
            : presetKey === 'apocalypse'
              ? 2.2
              : 0.06;
      lampGlobeMat.emissiveIntensity = nightGlow;
      lanternGlassMat.emissiveIntensity = nightGlow * 1.15;
      applyStreetCounts();
      microCtrl.setLightingPreset?.(presetKey);
    },
    setNightLightRatio(ratio = 1, auto = false) {
      lampNightRatio = Math.max(0.05, Math.min(1, Number(ratio) || 1));
      lampNightAuto = Boolean(auto);
      applyStreetCounts();
      microCtrl.setNightLightRatio?.(lampNightRatio, lampNightAuto);
    },
    setSeason(seasonKey) {
      microCtrl.setSeason?.(seasonKey);
    },
    setQuality(tier) {
      lampQualityTier = tier;
      applyStreetCounts();
      microCtrl.setQuality?.(tier);
      // 微景观（花箱/绿篱）缩放后按可见实例重新同步一次碰撞圆
      syncStreetCollisions();
    },
    getLampCounts() {
      return lampHeadPairs.map((pair) => ({ count: pair.litInst.count, offCount: pair.offInst.count, full: pair.full }));
    },
    setLampDisaster(opts = null) {
      if (!opts) {
        if (!lampDisasterDirty) return;
        for (const grp of lampDisasterGroups) {
          grp.list.forEach((l, idx) => {
            dummy.position.set(l.x, 0, l.z);
            dummy.rotation.set(0, l.yaw, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            grp.poleInst.setMatrixAt(idx, dummy.matrix);
            grp.headInst.setMatrixAt(idx, dummy.matrix);
          });
          grp.poleInst.instanceMatrix.needsUpdate = true;
          grp.headInst.instanceMatrix.needsUpdate = true;
        }
        lampDisasterDirty = false;
        return;
      }
      const {
        mode,
        intensity = 0,
        hazardX = 0,
        hazardZ = 0,
        radius = 140,
        dirX = 1,
        dirZ = 0,
        elapsed = 0,
      } = opts;
      lampDisasterDirty = true;
      const dirLen = Math.hypot(dirX, dirZ) || 1;
      const ux = dirX / dirLen;
      const uz = dirZ / dirLen;
      for (const grp of lampDisasterGroups) {
        grp.list.forEach((l, idx) => {
          const h = Math.abs(Math.sin((idx + 1) * 12.9898 + l.x * 0.17 + l.z * 0.13) * 43758.5453) % 1;
          dummy.position.set(l.x, 0, l.z);
          dummy.rotation.set(0, l.yaw, 0);
          dummy.scale.set(1, 1, 1);
          if (mode === 'earthquake') {
            if (h < 0.42) {
              const tilt = (0.35 + h * 1.45) * intensity + Math.sin(elapsed * 24 + idx) * 0.05 * intensity;
              dummy.rotation.set(tilt * Math.cos(h * 12), l.yaw, tilt * Math.sin(h * 12));
            }
          } else if (mode === 'tornado') {
            const d = Math.hypot(l.x - hazardX, l.z - hazardZ);
            if (d < radius) {
              const w = (1 - d / radius) * intensity;
              const tilt = Math.min(1.15, w * 1.35);
              const ang = Math.atan2(l.x - hazardX, l.z - hazardZ) + Math.PI * 0.25;
              dummy.rotation.set(tilt * Math.cos(ang), l.yaw, tilt * Math.sin(ang));
            }
          } else if (mode === 'mudslide') {
            if (h < 0.50) {
              const tilt = (0.45 + h * 0.9) * intensity;
              dummy.rotation.set(tilt * uz, l.yaw, -tilt * ux);
            }
          }
          dummy.updateMatrix();
          grp.poleInst.setMatrixAt(idx, dummy.matrix);
          grp.headInst.setMatrixAt(idx, dummy.matrix);
        });
        grp.poleInst.instanceMatrix.needsUpdate = true;
        grp.headInst.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

function createAmbientParticles(group, data, bounds) {
  const MAX_PARTICLES = 480;
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);
  const meta = [];
  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    const ox = (Math.random() - 0.5) * 200;
    const oz = (Math.random() - 0.5) * 200;
    const y = 0.6 + Math.random() * 28.0;
    positions[i * 3] = bounds.cx + ox;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = bounds.cz + oz;
    colors[i * 3] = 1;
    colors[i * 3 + 1] = 1;
    colors[i * 3 + 2] = 1;
    meta.push({ ox, oz, speed: 0.45 + Math.random() * 0.55, phase: Math.random() * Math.PI * 2 });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setDrawRange(0, 150);

  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.78)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  const dotTex = new THREE.CanvasTexture(canvas);

  const campusId = data.元信息?.校区id || 'shouxi';
  const mat = new THREE.PointsMaterial({
    size: 0.42,
    map: dotTex,
    vertexColors: true,
    color: '#ffffff',
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  group.add(points);

  let modeKey = 'afternoon';
  let seasonKey = 'summer';
  let quality = 'high';
  let fallOffset = 0;
  let lastElapsed = 0;
  const _pc = new THREE.Color();

  function getActiveCount() {
    if (isPeacefulNightPreset(modeKey)) return 0;
    // 冬季晴/阴不生成飘雪粒子；降雪统一由 snowSystem 按小雪/中雪/大雪三档天气驱动
    if (seasonKey === 'winter') return 0;
    if (seasonKey === 'autumn') return quality === 'low' ? 0 : quality === 'medium' ? 130 : 260;
    if (seasonKey === 'spring') return quality === 'low' ? 0 : quality === 'medium' ? 120 : 240;
    return quality === 'low' ? 0 : quality === 'medium' ? 75 : 150;
  }

  function applyParticleStyle() {
    const activeCount = getActiveCount();
    geo.setDrawRange(0, activeCount);
    points.visible = activeCount > 0 && modeKey !== 'dawn';

    const colAttr = geo.attributes.color;
    let pal;
    if (modeKey === 'dawn') {
      pal = ['#9ec5eb'];
      mat.opacity = 0.0;
      mat.size = 0.34;
    } else if (modeKey === 'apocalypse') {
      pal = ['#ff7245', '#ff985c'];
      mat.opacity = 0.72;
      mat.size = 0.44;
    } else if (seasonKey === 'spring') {
      pal = ['#ffd0e0', '#ffe8f0', '#f8b4cc', '#fff6f8'];
      mat.opacity = modeKey === 'dusk' ? 0.62 : 0.80;
      mat.size = 0.48;
    } else if (seasonKey === 'autumn') {
      pal = ['#eab640', '#d88432', '#c85432', '#f2cc58'];
      mat.opacity = modeKey === 'dusk' ? 0.68 : 0.82;
      mat.size = 0.58;
    } else if (modeKey === 'morning' || modeKey === 'sunrise') {
      pal = ['#ffeef2'];
      mat.opacity = 0.56;
      mat.size = 0.38;
    } else if (modeKey === 'dusk') {
      pal = ['#ffcf78'];
      mat.opacity = 0.68;
      mat.size = 0.42;
    } else {
      pal = campusId === 'wenhuilu' || campusId === 'shouxi' ? ['#e6be62'] : ['#eef5e6'];
      mat.opacity = 0.48;
      mat.size = 0.36;
    }
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      _pc.set(pal[i % pal.length]);
      colAttr.setXYZ(i, _pc.r, _pc.g, _pc.b);
    }
    colAttr.needsUpdate = true;
  }
  applyParticleStyle();

  return {
    setLightingPreset(presetKey) {
      modeKey = presetKey || 'afternoon';
      applyParticleStyle();
    },
    setSeason(nextSeason) {
      seasonKey = nextSeason || 'summer';
      applyParticleStyle();
    },
    setQuality(tier) {
      quality = tier;
      applyParticleStyle();
    },
    update(elapsed, focusPos) {
      if (!points.visible) return;
      const dt = Math.min(0.1, Math.max(0, elapsed - lastElapsed));
      lastElapsed = elapsed;
      fallOffset += dt;
      const cx = focusPos?.x ?? bounds.cx;
      const cz = focusPos?.z ?? bounds.cz;
      const activeCount = getActiveCount();
      const attr = geo.attributes.position;
      const driftSign = modeKey === 'apocalypse' ? -1 : 1;
      const spanY = seasonKey === 'winter' ? 30.0 : seasonKey === 'autumn' || seasonKey === 'spring' ? 20.0 : 14.5;
      const fallMul = seasonKey === 'winter' ? 3.2 : seasonKey === 'autumn' ? 2.15 : seasonKey === 'spring' ? 1.55 : 1.15;
      const swayAmp = seasonKey === 'autumn' ? 4.4 : seasonKey === 'winter' ? 3.6 : seasonKey === 'spring' ? 3.2 : 2.4;
      const windX = seasonKey === 'autumn' ? Math.sin(elapsed * 0.25) * 3.5 : seasonKey === 'winter' ? Math.cos(elapsed * 0.2) * 2.5 : 0;
      for (let i = 0; i < activeCount; i += 1) {
        const m = meta[i];
        const yRaw = 0.5 + ((spanY - (m.phase * 3.1 + fallOffset * m.speed * fallMul * driftSign)) % spanY + spanY) % spanY;
        attr.setXYZ(
          i,
          cx + m.ox + windX + Math.sin(elapsed * (seasonKey === 'winter' ? 0.95 : 0.65) + m.phase) * swayAmp,
          yRaw,
          cz + m.oz + Math.cos(elapsed * 0.55 + m.phase) * swayAmp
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
  poolGroup.userData.noMerge = true;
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
    groundPool.position.set(a.x, 0.232, a.z);
    groundPool.scale.set(a.radius * 2, 1, a.radius * 2);
    groundPool.renderOrder = 165;
    poolGroup.add(groundPool);

    const haze = new THREE.Sprite(isCool ? coolHaloMat : warmHaloMat);
    haze.position.set(a.x, a.height, a.z);
    haze.scale.set(a.radius * 1.15, a.radius * 0.9, 1);
    poolGroup.add(haze);
  }

  // 估算：动态复用 5 盏近场 PointLight 追踪玩家/镜头周边最近路口，独立挂载于外层 group 且常驻 visible=true，
  // 白天仅置 intensity=0 以固定 Three.js 的 NUM_POINT_LIGHTS，避免切换时段触发全场景着色器同步重编译
  const MAX_POOL_LIGHTS = 5;
  const pointLights = [];
  for (let i = 0; i < MAX_POOL_LIGHTS; i += 1) {
    const pl = new THREE.PointLight('#ffad5c', 0, 48, 1.55);
    pl.visible = true;
    group.add(pl);
    pointLights.push(pl);
  }

  let modeKey = 'afternoon';
  let quality = 'high';
  let baseLightIntensity = 0;
  let lastFocusX = Infinity;
  let lastFocusZ = Infinity;
  let poolNightRatio = 1;
  let poolNightAuto = false;

  function syncVisibility() {
    const isPeaceLit = isPeacefulLitPreset(modeKey);
    const activeNight = modeKey === 'dawn' || modeKey === 'apocalypse' || isPeaceLit;
    poolGroup.visible = activeNight;
    if (!activeNight) {
      for (const pl of pointLights) {
        pl.intensity = 0;
      }
      return;
    }

    if (modeKey === 'dawn') {
      warmDecalMat.color.set('#ffaa52');
      coolDecalMat.color.set('#4ac6f0');
      warmHaloMat.color.set('#ffb464');
      coolHaloMat.color.set('#5ed2f5');
      warmDecalMat.opacity = 0.28;
      coolDecalMat.opacity = 0.26;
      warmHaloMat.opacity = 0.24;
      coolHaloMat.opacity = 0.22;
      baseLightIntensity = 22;
    } else if (modeKey === 'apocalypse') {
      warmDecalMat.color.set('#ff763e');
      coolDecalMat.color.set('#d95b38');
      warmHaloMat.color.set('#ff7d47');
      coolHaloMat.color.set('#e06440');
      warmDecalMat.opacity = 0.26;
      coolDecalMat.opacity = 0.18;
      warmHaloMat.opacity = 0.24;
      coolHaloMat.opacity = 0.18;
      baseLightIntensity = 20;
    } else if (isPeacefulNightPreset(modeKey)) {
      warmDecalMat.color.set('#ffc172');
      coolDecalMat.color.set('#f5b870');
      warmHaloMat.color.set('#ffca82');
      coolHaloMat.color.set('#f6c07d');
      warmDecalMat.opacity = 0.25;
      coolDecalMat.opacity = 0.20;
      warmHaloMat.opacity = 0.22;
      coolHaloMat.opacity = 0.18;
      baseLightIntensity = 18;
    } else {
      warmDecalMat.color.set('#ffbc70');
      coolDecalMat.color.set('#f5b46e');
      warmHaloMat.color.set('#ffc47e');
      coolHaloMat.color.set('#f5bc7a');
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
    const isPeaceLit = isPeacefulLitPreset(modeKey);
    const baseCount = quality === 'low' ? 0 : quality === 'medium' ? 2 : MAX_POOL_LIGHTS;
    const nightRatio = (poolNightAuto && isPeaceLit) ? poolNightRatio : 1;
    const activeCount = baseCount === 0 ? 0 : Math.max(1, Math.min(baseCount, Math.round(baseCount * nightRatio)));
    if (activeCount === 0 || anchors.length === 0) {
      for (const pl of pointLights) {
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
          : isPeaceLit
            ? '#ffb662'
            : (pick.tone === 'cool' ? '#56cef5' : '#ffad58');
        pl.color.set(colHex);
        pl.intensity = baseLightIntensity * (isPeaceLit ? (0.55 + 0.45 * nightRatio) : 1);
      } else {
        pl.intensity = 0;
      }
    }
  }

  return {
    setLightingPreset(nextKey) {
      modeKey = nextKey || 'afternoon';
      lastFocusX = Infinity;
      syncVisibility();
    },
    setNightLightRatio(ratio = 1, auto = false) {
      poolNightRatio = Math.max(0.05, Math.min(1, Number(ratio) || 1));
      poolNightAuto = Boolean(auto);
      lastFocusX = Infinity;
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
  rainGroup.userData.noMerge = true;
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
        vec3 col = mix(vec3(0.46, 0.60, 0.74), vec3(0.88, 0.94, 1.0), across);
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
        vec3 worldPos = vec3(centerXZ.x + aQuad.x * radius, 0.225, centerXZ.y + aQuad.y * radius);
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
  let weatherKey = 'clear';
  let quality = 'high';
  let extremeRain = null;

  function refreshState() {
    const active = Boolean(extremeRain) || ((modeKey === 'dawn' || weatherKey === 'rain') && quality !== 'low');
    rainGroup.visible = active;
    if (active) {
      if (extremeRain) {
        rainMat.uniforms.uOpacity.value = extremeRain.opacity ?? 0.75;
        const w = extremeRain.wind || [7.2, -27.0, 3.8];
        rainMat.uniforms.uWind.value.set(w[0], w[1], w[2]);
        const tierRatio = quality === 'low' ? 0.32 : quality === 'medium' ? 0.80 : 1.0;
        const count = Math.max(120, Math.floor(MAX_DROPS * tierRatio * (extremeRain.density ?? 1.0)));
        rainGeo.setDrawRange(0, Math.min(MAX_DROPS, count) * 6);
        ripMesh.visible = quality !== 'low';
        return;
      }
      const isDawn = modeKey === 'dawn';
      const isNightDark = isPeacefulNightPreset(modeKey);
      const isDusk = modeKey === 'dusk';
      rainMat.uniforms.uOpacity.value = isDawn ? 0.44 : isNightDark ? 0.36 : isDusk ? 0.42 : 0.50;
      if (isDawn) rainMat.uniforms.uWind.value.set(2.8, -21.0, 1.6);
      else rainMat.uniforms.uWind.value.set(1.4, -17.5, 0.8);
      const count = quality === 'medium' ? Math.floor(MAX_DROPS * 0.5) : MAX_DROPS;
      rainGeo.setDrawRange(0, count * 6);
      ripMesh.visible = quality === 'high';
    }
  }

  return {
    setExtremeRain(opts = null) {
      extremeRain = opts ? { ...opts } : null;
      refreshState();
    },
    setLightingPreset(nextKey) {
      modeKey = nextKey || 'afternoon';
      refreshState();
    },
    setWeather(nextWeather) {
      weatherKey = nextWeather || 'clear';
      refreshState();
    },
    setQuality(tier) {
      quality = tier;
      refreshState();
    },
    setWarmUpVisibility(flag) {
      if (flag) {
        rainGroup.visible = true;
        ripMesh.visible = true;
      } else {
        refreshState();
      }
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

export async function buildEnvironment(parentGroup, data, bounds, pickables) {
  const envGroup = new THREE.Group();
  envGroup.name = '校园环境与景观';
  parentGroup.add(envGroup);

  const wettableSurfaces = [];
  const wetPuddles = getWetPuddleMaps();

  // 跨校区共享的大气/微风/水体 Shader Uniforms（模块级单例，复用共享材质的着色器 uniform 绑定）
  const envUniforms = SHARED_ENV_UNIFORMS;
  const waterUniforms = SHARED_WATER_UNIFORMS;
  resetSharedEnvUniforms();

  // 各景观子系统之间让出一帧：把原先 700ms 级的一次性同步搭建摊成多帧，加载小猫动画保持推进
  const terrainCtrl = addTerrainAndBoundary(envGroup, data, bounds, envUniforms);
  await yieldFrame();
  const plazaCtrl = addPlazasAndGreens(envGroup, data, wettableSurfaces, envUniforms);
  await yieldFrame();
  addUndergroundGarages(envGroup, data, pickables);
  await yieldFrame();
  const { junctions, bridges, bridgeLampMats } = addRoads(envGroup, data, wettableSurfaces);
  // 广场/道路铺装积雪 uniform（仅在中雪轻覆 / 大雪厚覆时平滑浮现，零额外 DrawCall）
  const pavingSnowUniform = { value: 0.0 };
  const boundPavingMats = new Set();
  for (const item of wettableSurfaces) {
    const m = item.mat;
    if (!m || boundPavingMats.has(m)) continue;
    boundPavingMats.add(m);
    if (m.userData?.pavingSnowUniform) {
      m.userData.pavingSnowUniform.value = 0.0;
      continue;
    }
    m.userData = m.userData || {};
    m.userData.pavingSnowUniform = pavingSnowUniform;
    m.customProgramCacheKey = () => 'yzu_paving_snow_v1';
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uPavingSnow = m.userData.pavingSnowUniform;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPaveWorld;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPaveWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uPavingSnow;\nvarying vec3 vPaveWorld;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          if (uPavingSnow > 0.005) {
            vec2 pwp = vPaveWorld.xz;
            float pPatch = 0.5 + 0.34 * sin(pwp.x * 0.08 + cos(pwp.y * 0.07) * 1.4) * cos(pwp.y * 0.09)
              + 0.16 * sin(pwp.x * 0.27 - pwp.y * 0.23);
            float snowAmt = clamp((uPavingSnow * 1.18 - 0.12) + (pPatch - 0.5) * 0.38, 0.0, 0.94) * smoothstep(0.0, 0.18, uPavingSnow);
            vec3 pSnow = mix(vec3(0.84, 0.89, 0.94), vec3(0.96, 0.98, 1.00), clamp(pPatch, 0.0, 1.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, pSnow, snowAmt);
          }`
        );
    };
  }
  await yieldFrame();
  const { lakeMaterials, lakeSurfaces, rippleBump, heroWaterCtrl, lotusControls, parkNightMats } = addWatersAndPavilion(envGroup, data, pickables, waterUniforms, envUniforms.uTime, bridges);
  await yieldFrame();
  const { floodlightMats } = addSportsFacilities(envGroup, data, pickables);
  await yieldFrame();
  const gatesCtrl = addGates(envGroup, data, pickables, envUniforms);
  await yieldFrame();
  const { animatedMarkers, ancientTreeMats } = addSpecialLandmarks(envGroup, data, pickables, envUniforms);
  await yieldFrame();
  const foliageCtrl = addInstancedFoliageAndLamps(envGroup, data, bounds, envUniforms, bridges);
  await yieldFrame();
  const streetCtrl = addStreetFurniture(envGroup, data, bounds, junctions, bridges, foliageCtrl.treePositions, foliageCtrl.getSolidCircles);
  await yieldFrame();
  const particles = createAmbientParticles(envGroup, data, bounds);
  await yieldFrame();
  const lightPools = createNightLightPools(envGroup, data, junctions);
  await yieldFrame();
  const rainSystem = createNightRainSystem(envGroup);
  const snowSystem = createSnowfallSystem(envGroup);
  await yieldFrame();
  const atmosphere = createCampusAtmosphere(envGroup, data, bounds, envUniforms);
  await yieldFrame();
  let lastPresetKey = 'afternoon';
  let lastPreset = null;
  // 深夜自动熄灯配置（仅自动光照的 dusk 生效；null 表示全亮）
  let nightSchedule = null;
  let currentSeasonKey = 'summer';
  let currentWeatherKey = 'clear';
  let currentQualityTier = 'high';
  let lastTreeLodAt = -1;
  let lastSeasonHillColor = '#aebdc6';

  function refreshHeroWater() {
    // 仅外护校河校区（如江阳路北）不创建 Water，普通水面材质保持默认可见，无反射 Pass
    if (!heroWaterCtrl) return;
    const usePlanar = currentQualityTier === 'high' && currentWeatherKey !== 'rain' && lastPresetKey !== 'dawn';
    if (heroWaterCtrl.heroWater) heroWaterCtrl.heroWater.visible = usePlanar;
    if (heroWaterCtrl.extraWater) heroWaterCtrl.extraWater.visible = usePlanar;
    for (const fm of heroWaterCtrl.fallbackMeshes) {
      // 高画质下只有外护校河继续使用普通水面材质，其余内湖水面由平面倒影 Water 接管
      fm.visible = !usePlanar || Boolean(fm.userData.isOuterRiver);
    }
    if (!usePlanar) return;
    // 重新进入高画质倒影时下一帧立即刷新，避免首帧沿用旧纹理
    for (const w of [heroWaterCtrl.heroWater, heroWaterCtrl.extraWater]) {
      if (!w || !w.material?.uniforms) continue;
      w.userData._reflectionCounter = 0;
      w.userData._reflectionEverDone = false;
      const u = w.material.uniforms;
      const isNightPeace = isPeacefulNightPreset(lastPresetKey, lastPreset);
      u.sunDirection.value.copy(envUniforms.uSunDir.value).normalize();
      u.sunColor.value.set(isNightPeace ? '#89a8ce' : lastPresetKey === 'dusk' ? '#ffb46e' : lastPresetKey === 'apocalypse' ? '#c86a42' : '#ffe8c2');
      u.waterColor.value.set(
        isNightPeace ? '#122234' : lastPresetKey === 'dusk' ? '#2c4252' : lastPresetKey === 'apocalypse' ? '#1c2024' : currentSeasonKey === 'winter' ? '#465e6b' : '#445e60'
      );
    }
  }

  function applySurfaceWetness(presetKey, preset = null) {
    const isRainNight = presetKey === 'dawn';
    const isDayRain = !isRainNight && currentWeatherKey === 'rain';
    const isRainNow = isRainNight || isDayRain;
    const isDampNight = presetKey === 'apocalypse';
    const isPeaceNight = isPeacefulNightPreset(presetKey, preset);
    const isDusk = presetKey === 'dusk';
    const isOvercast = !isRainNow && currentWeatherKey === 'overcast';
    const isSnowing = !isRainNow && climateState.snowing;
    const isDryMuted = isOvercast || isSnowing;

    for (const item of wettableSurfaces) {
      const m = item.mat;
      const prevRoughMap = m.roughnessMap;
      if (isRainNight) {
        // 凌晨雨面收敛镜面金属度与环境反射，避免主干道出现过曝橙黄反光晕斑
        m.roughnessMap = wetPuddles.roughnessMap;
        m.bumpMap = wetPuddles.bumpMap;
        m.bumpScale = 0.024;
        m.roughness = 0.98;
        m.metalness = item.kind === 'road' ? 0.06 : 0.05;
        m.envMapIntensity = item.kind === 'road' ? 1.05 : 0.95;
        m.color.set(item.kind === 'road' ? '#96a4b2' : '#b2bcc6');
      } else if (isDayRain) {
        m.roughnessMap = wetPuddles.roughnessMap;
        m.bumpMap = wetPuddles.bumpMap;
        m.bumpScale = 0.024;
        m.roughness = 0.94;
        m.metalness = item.kind === 'road' ? 0.08 : 0.06;
        m.envMapIntensity = item.kind === 'road' ? 1.25 : 1.08;
        m.color.set(item.kind === 'road' ? '#aebbc7' : '#c4ced8');
      } else if (isDampNight) {
        m.roughnessMap = wetPuddles.roughnessMap;
        m.bumpMap = item.dryBump;
        m.bumpScale = item.dryBumpScale;
        m.roughness = 1.0;
        m.metalness = 0.07;
        m.envMapIntensity = 1.25;
        m.color.set('#c4beb8');
      } else if (isPeaceNight) {
        m.roughnessMap = item.dryRough;
        m.bumpMap = item.dryBump;
        m.bumpScale = item.dryBumpScale;
        m.roughness = 0.88;
        m.metalness = 0.03;
        m.envMapIntensity = 0.72;
        m.color.set(item.dryColor || '#dfe6ee');
      } else if (isDusk) {
        m.roughnessMap = item.dryRough;
        m.bumpMap = item.dryBump;
        m.bumpScale = item.dryBumpScale;
        m.roughness = 0.84;
        m.metalness = 0.04;
        m.envMapIntensity = 0.92;
        m.color.set(item.dryColor || '#f5ede6');
      } else {
        // 晴朗冬季保持干燥清爽路面，雪天随雪量阶梯提亮；阴天柔和哑光
        m.roughnessMap = item.dryRough;
        m.bumpMap = item.dryBump;
        m.bumpScale = item.dryBumpScale;
        m.roughness = isDryMuted ? Math.min(1, (item.dryRoughness ?? 0.9) * 1.04) : item.dryRoughness;
        m.metalness = 0.0;
        m.envMapIntensity = isDryMuted ? 0.42 : 0.55;
        if (isSnowing) {
          m.color.set(item.kind === 'road' ? '#e6ecf1' : '#f3f6f8');
        } else if (isOvercast) {
          m.color.set(item.kind === 'road' ? '#e4e9ed' : '#f0f2f3');
        } else {
          m.color.set(item.dryColor || '#ffffff');
        }
      }
      if (Boolean(prevRoughMap) !== Boolean(m.roughnessMap)) {
        m.needsUpdate = true;
      }
    }

    if (preset) {
      if (preset.sunOffset) envUniforms.uSunDir.value.set(...preset.sunOffset).normalize();
      if (preset.fogColor) envUniforms.uHorizonBlend.value.set(preset.fogColor);
      if (terrainCtrl?.hillMat) {
        if ((preset.darkTheme || isPeaceNight || isDusk || isRainNight || isDampNight) && preset.fogColor) {
          terrainCtrl.hillMat.color.set(preset.fogColor).multiplyScalar(0.75);
        } else {
          terrainCtrl.hillMat.color.set(lastSeasonHillColor);
        }
      }
      envUniforms.uCloudShadow.value = (isRainNight || isDampNight || isPeaceNight) ? 0.03 : isDusk ? 0.08 : 0.12;
      const winterWater = climateState.visualSeason === 'winter';
      if (preset.waterShallow) waterUniforms.uShallowColor.value.set(winterWater && !isPeaceNight && !isDusk && !isRainNight && !isDampNight ? '#5c8296' : preset.waterShallow);
      if (preset.waterDeep) waterUniforms.uDeepColor.value.set(winterWater && !isPeaceNight && !isDusk && !isRainNight && !isDampNight ? '#2a4a62' : preset.waterDeep);
      if (preset.skyTop) waterUniforms.uSkyTop.value.set(preset.skyTop);
      if (preset.skyMid) waterUniforms.uSkyMid.value.set(preset.skyMid);
      if (preset.skyHorizon) waterUniforms.uSkyHorizon.value.set(preset.skyHorizon);
      if (preset.sunColor) waterUniforms.uSunColor.value.set(preset.sunColor);
      waterUniforms.uRain.value = extremeEnv?.waterRain != null ? extremeEnv.waterRain : (isRainNow ? 1.0 : 0.0);
    }

    // 叶片/树皮天气与四季联动 Uniform（uSkyFillColor 采用线性空间 RGB，与原天光包裹漫射量级一致）
    envUniforms.uRain.value = isRainNow ? 1.0 : 0.0;
    const baseWindBoost = isRainNow ? 1.85 : isSnowing ? (1.15 + climateState.snowTier * 0.25) : isOvercast ? 1.25 : 1.0;
    envUniforms.uWindBoost.value = extremeEnv?.windBoost != null ? extremeEnv.windBoost : baseWindBoost;
    const isWinterVis = climateState.visualSeason === 'winter';
    const skyFillRgb = (isRainNight || isDampNight)
      ? [0.03, 0.045, 0.065]
      : isPeaceNight
        ? [0.055, 0.082, 0.12]
        : isDusk
          ? (isWinterVis ? [0.15, 0.20, 0.26] : [0.22, 0.16, 0.13])
          : isDayRain
            ? [0.15, 0.20, 0.23]
            : isSnowing || (isOvercast && isWinterVis)
              ? [0.25, 0.31, 0.37]
              : isOvercast
                ? [0.20, 0.24, 0.25]
                : climateState.visualSeason === 'spring'
                  ? [0.26, 0.34, 0.26]
                  : climateState.visualSeason === 'autumn'
                    ? [0.32, 0.25, 0.16]
                    : climateState.visualSeason === 'winter'
                      ? [0.24, 0.29, 0.34]
                      : [0.24, 0.32, 0.25];
    envUniforms.uSkyFillColor.value.setRGB(skyFillRgb[0], skyFillRgb[1], skyFillRgb[2]);

    // 随昼夜连续时段与四季联动更新 PBR 湖面色温与天空倒影强度
    const lakeTint = isRainNight
      ? '#44687d'
      : isDampNight
        ? '#584e4c'
        : isPeaceNight
          ? '#3b5670'
          : isDayRain
            ? '#9cb0bc'
            : isDusk
              ? (currentSeasonKey === 'winter' ? '#8ea6bc' : '#8ba2bd')
              : isSnowing
                ? '#9bb2c4'
                : isOvercast
                  ? (currentSeasonKey === 'winter' ? '#9cb2c2' : '#bccad4')
                  : (currentSeasonKey === 'winter' ? '#a6bccb' : '#ffffff');
    const lakeEnv = isDusk ? 2.65 : (isRainNight || isDampNight || isPeaceNight) ? 2.15 : (isDryMuted ? 1.75 : (currentSeasonKey === 'winter' ? 2.15 : 2.05));
    const finalLakeTint = preset?.lakeTint || lakeTint;
    for (const lm of lakeMaterials || []) {
      lm.color.set(finalLakeTint);
      lm.envMapIntensity = lakeEnv;
    }
    refreshHeroWater();
  }

  let extremeEnv = null;
  let powerFlickerMul = 1.0;

  // ===== 统一环境状态：季节(物候) × 天气(降水/积雪量级) 彻底解耦 =====
  // 规则：
  // 1) 季节（春/夏/秋/冬）仅控制物候色彩、落叶枯草、荷花、行人着装与生物活跃度；冬季本身无积雪、无飘雪；
  // 2) 天气独立控制降雪与积雪深度：小雪(ground 0.18 / roof 0.28 / paving 0)、中雪(0.44 / 0.50 / 0.22)、大雪(0.94 / 0.98 / 0.78)；
  // 3) 晴/阴/雾/雨天气均无积雪（极端灾害演练可按需覆写）。
  const SNOW_GROUND_BY_TIER = [0, 0.18, 0.44, 0.94];
  const SNOW_ROOF_BY_TIER = [0, 0.28, 0.50, 0.98];
  const SNOW_PAVING_BY_TIER = [0, 0.0, 0.22, 0.78];
  let climateState = { season: 'summer', weather: 'clear', snowTier: 0, snowing: false, raining: false, groundSnow: 0, roofSnow: 0, pavingSnow: 0, visualSeason: 'summer' };

  function deriveClimate(seasonKey = 'summer', weatherKey = 'clear') {
    const season = (seasonKey === 'spring' || seasonKey === 'summer' || seasonKey === 'autumn' || seasonKey === 'winter') ? seasonKey : 'summer';
    const weather = resolveWeatherPref(weatherKey);
    const snowTier = getSnowTier(weather);
    const snowing = snowTier > 0;
    const raining = weather === 'rain';
    return {
      season,
      weather,
      snowTier,
      snowing,
      raining,
      groundSnow: SNOW_GROUND_BY_TIER[snowTier] || 0,
      roofSnow: SNOW_ROOF_BY_TIER[snowTier] || 0,
      pavingSnow: SNOW_PAVING_BY_TIER[snowTier] || 0,
      visualSeason: season,
    };
  }

  function applyClimate() {
    climateState = deriveClimate(currentSeasonKey, currentWeatherKey);
    const gSnow = extremeEnv?.groundSnow != null ? extremeEnv.groundSnow : climateState.groundSnow;
    const rSnow = extremeEnv?.roofSnow != null ? extremeEnv.roofSnow : climateState.roofSnow;
    const pSnow = extremeEnv?.groundSnow != null ? Math.max(0, (extremeEnv.groundSnow - 0.25) * 1.15) : climateState.pavingSnow;
    envUniforms.uSnowBlend.value = gSnow;
    envUniforms.uRoofSnow.value = rSnow;
    GLOBAL_SNOW_UNIFORM.value = rSnow;
    GLOBAL_GROUND_SNOW_UNIFORM.value = gSnow;
    pavingSnowUniform.value = pSnow;
    for (const m of boundPavingMats) {
      if (m.userData?.pavingSnowUniform) m.userData.pavingSnowUniform.value = pSnow;
    }
    return climateState;
  }

  function applySeason(seasonKey = 'summer') {
    const actualSeason = seasonKey === 'spring' || seasonKey === 'autumn' || seasonKey === 'winter' ? seasonKey : 'summer';
    currentSeasonKey = actualSeason;
    applyClimate();
    const sk = climateState.visualSeason;
    // 冬季采用真实枯黄冬草、深黛常绿与枯枝基底（无雪时清爽干燥；降雪时由 uSnowBlend 按小/中/大雪覆白）
    const tPal = sk === 'spring'
      ? { outer: '#a2b09e', campus: '#9cb66e', lawn: '#94b262', forest: '#749254', axisLawn: '#a2bc72', axisSide: '#5b7a44', vine: '#588a4c', wisteria: '#8d66b0', hedge: '#527c4a', hill: '#aebec4', groves: ['#6c8862', '#78946c', '#627e58', '#ba8c9b'], back: '#2d3b14' }
      : sk === 'autumn'
        ? { outer: '#a8a496', campus: '#a29a6c', lawn: '#9c925e', forest: '#7e764a', axisLawn: '#a69c68', axisSide: '#6e643a', vine: '#8c6a34', wisteria: '#8a6c48', hedge: '#666038', hill: '#b4b0a8', groves: ['#9e7630', '#8f562a', '#a8863c', '#6c7848'], back: '#382608' }
        : sk === 'winter'
          ? { outer: '#9c9888', campus: '#9e977a', lawn: '#948d6d', forest: '#74745a', axisLawn: '#a09978', axisSide: '#6d6c55', vine: '#6e6956', wisteria: '#8c8374', hedge: '#465c4a', hill: '#a6b3be', groves: ['#6d6856', '#5e5d4e', '#7c735d', '#3a5244'], back: '#263038' }
          : { outer: '#9ca898', campus: '#94aa66', lawn: '#89a35c', forest: '#6c884c', axisLawn: '#96ae66', axisSide: '#577242', vine: '#4d7a4a', wisteria: '#7c5d9e', hedge: '#4a704c', hill: '#aebdc6', groves: ['#6a8064', '#748a6c', '#5e745a', '#7c9072'], back: '#2e3e12' };

    if (terrainCtrl?.outerMat) terrainCtrl.outerMat.color.set(tPal.outer);
    for (const cm of terrainCtrl?.campusMats || []) cm.color.set(tPal.campus);
    for (const hm of terrainCtrl?.hedgeMats || []) hm.color.set(tPal.hedge);
    lastSeasonHillColor = tPal.hill;
    if (terrainCtrl?.hillMat) {
      if (lastPreset && (lastPreset.darkTheme || isPeacefulNightPreset(lastPresetKey, lastPreset) || lastPresetKey === 'dusk' || lastPresetKey === 'dawn' || lastPresetKey === 'apocalypse') && lastPreset.fogColor) {
        terrainCtrl.hillMat.color.set(lastPreset.fogColor).multiplyScalar(0.75);
      } else {
        terrainCtrl.hillMat.color.set(tPal.hill);
      }
    }
    if (terrainCtrl?.outerGroveInst && terrainCtrl.outerGroveCount > 0) {
      const gc = new THREE.Color();
      for (let i = 0; i < terrainCtrl.outerGroveCount; i += 1) {
        terrainCtrl.outerGroveInst.setColorAt(i, gc.set(tPal.groves[i % tPal.groves.length]));
      }
      terrainCtrl.outerGroveInst.instanceColor.needsUpdate = true;
    }
    for (const lm of plazaCtrl?.lawnMats || []) lm.mat.color.set(lm.isForest ? tPal.forest : tPal.lawn);
    if (plazaCtrl?.axisLawnMat) plazaCtrl.axisLawnMat.color.set(tPal.axisLawn);
    if (plazaCtrl?.axisLawnSideMat) plazaCtrl.axisLawnSideMat.color.set(tPal.axisSide);
    if (plazaCtrl?.vineLeafMat) plazaCtrl.vineLeafMat.color.set(tPal.vine);
    if (plazaCtrl?.wisteriaMat) plazaCtrl.wisteriaMat.color.set(tPal.wisteria);
    syncWisteriaCardSeason(tPal.vine, tPal.wisteria);
    // heroes 庭院草坪季节色（冬季为枯黄草坪基底，降雪时由积雪 uniform 覆白）
    GLOBAL_LAWN_COLOR_UNIFORM.value.set(sk === 'spring' ? '#5f9148' : sk === 'autumn' ? '#8a7a44' : sk === 'winter' ? '#8c8668' : '#4f7c42');
    envUniforms.uBacklightColor.value.set(tPal.back);
    envUniforms.uSeasonShift.value = sk === 'summer' ? 0.0 : sk === 'spring' ? 0.82 : sk === 'autumn' ? 0.92 : 0.96;
    envUniforms.uWinterFactor.value = sk === 'winter' ? 1.0 : 0.0;

    if (lotusControls) {
      const pCol = new THREE.Color();
      const padPal = sk === 'spring'
        ? ['#4a7436', '#56803e', '#3e662e']
        : sk === 'autumn'
          ? ['#766834', '#685a2c', '#82723a', '#5a4e26']
          : ['#324f27', '#3d5c30', '#2a4421', '#466335'];
      for (const p of lotusControls.padInsts || []) {
        p.inst.visible = sk !== 'winter';
        if (sk !== 'winter') {
          for (let i = 0; i < p.count; i += 1) p.inst.setColorAt(i, pCol.set(padPal[i % padPal.length]));
          p.inst.instanceColor.needsUpdate = true;
        }
      }
      for (const f of lotusControls.flowerInsts || []) {
        f.visible = sk === 'summer';
      }
      if (lotusControls.reedInst && lotusControls.reedCount > 0) {
        const rPal = sk === 'spring'
          ? ['#6ca848', '#7cb854', '#5c9640']
          : sk === 'autumn'
            ? ['#b29852', '#c2a65c', '#9a8244']
            : sk === 'winter'
              ? ['#c8c6ba', '#d4d8dc', '#b4b4a8']
              : ['#55843b', '#669445', '#4b7834', '#729c4c'];
        for (let i = 0; i < lotusControls.reedCount; i += 1) {
          lotusControls.reedInst.setColorAt(i, pCol.set(rPal[i % rPal.length]));
        }
        lotusControls.reedInst.instanceColor.needsUpdate = true;
      }
    }

    for (const at of ancientTreeMats || []) {
      const sp = at.species || '';
      if (sp.includes('银杏')) {
        at.mat.color.set(sk === 'spring' ? '#7cb44c' : sk === 'autumn' ? '#efc238' : sk === 'winter' ? '#7a6c5e' : '#4e8c44');
      } else if (sp.includes('紫薇')) {
        at.mat.color.set(sk === 'spring' ? '#6ea650' : sk === 'autumn' ? '#c47a38' : sk === 'winter' ? '#7a6c5e' : '#d672a0');
      } else if (sp.includes('罗汉松') || sp.includes('圆柏') || sp.includes('黄杨') || sp.includes('香樟')) {
        at.mat.color.set(sk === 'winter' ? '#2e4c3d' : '#2f6b47');
      } else {
        at.mat.color.set(sk === 'spring' ? '#62a84c' : sk === 'autumn' ? '#d8a63c' : sk === 'winter' ? '#7a6c5e' : '#42874c');
      }
    }

    // 南轴雪松与南门香樟接入四季换色
    const seasonCol = new THREE.Color();
    for (const g of plazaCtrl?.axisCedarInsts || []) {
      const pal = sk === 'spring'
        ? ['#2e5d34', '#386b3c', '#28522e']
        : sk === 'autumn'
          ? ['#2e5232', '#365c38', '#28492c']
          : sk === 'winter'
            ? ['#2c493b', '#355544', '#264134']
            : ['#3f633b', '#496e42', '#355834', '#4e7346', '#3d603a'];
      for (let i = 0; i < g.count; i += 1) g.inst.setColorAt(i, seasonCol.set(pal[i % pal.length]));
      if (g.inst.instanceColor) g.inst.instanceColor.needsUpdate = true;
    }
    for (const g of gatesCtrl?.gateCamphorInsts || []) {
      const pal = sk === 'spring'
        ? ['#4c8444', '#5a944e', '#42783c', '#66a056']
        : sk === 'autumn'
          ? ['#46683a', '#527442', '#3d5e34', '#5b7e48']
          : sk === 'winter'
            ? ['#385546', '#42604f', '#304b3e', '#486855']
            : ['#527440', '#5f8248', '#486a3a', '#688a4f'];
      for (let i = 0; i < g.count; i += 1) g.inst.setColorAt(i, seasonCol.set(pal[i % pal.length]));
      if (g.inst.instanceColor) g.inst.instanceColor.needsUpdate = true;
    }

    foliageCtrl.setSeason?.(sk);
    streetCtrl.setSeason?.(sk);
    particles.setSeason?.(sk);
    atmosphere.setSeason?.(sk);
    applySurfaceWetness(lastPresetKey, lastPreset);
  }

  function applyLampIntensity() {
    const presetKey = lastPresetKey;
    const lampBoost = lastPreset?.lampGlow != null ? Math.max(0, lastPreset.lampGlow) : 0;
    const isPeaceLit = isPeacefulLitPreset(presetKey, lastPreset);
    const isPeaceNight = isPeacefulNightPreset(presetKey, lastPreset);
    const nightActive = Boolean(nightSchedule) && isPeaceLit;
    const lampRatio = nightActive ? nightSchedule.ratio : 1;
    streetCtrl.setNightLightRatio?.(lampRatio, nightActive);
    streetCtrl.setLightingPreset?.(isPeaceNight ? 'night' : (lampBoost >= 0.35 && presetKey !== 'dawn' && presetKey !== 'apocalypse' ? 'dusk' : presetKey));
    atmosphere.setNightSchedule?.(nightActive ? nightSchedule : null);
    const lampFactor = (nightActive ? (0.35 + 0.65 * lampRatio) : 1) * powerFlickerMul;
    const baseBridge = isPeaceNight ? 3.2 : presetKey === 'dusk' ? 3.0 : (presetKey === 'dawn' || presetKey === 'apocalypse') ? 2.6 : (lampBoost > 0.15 ? 2.8 * lampBoost : 0.06);
    for (const m of bridgeLampMats) m.emissiveIntensity = baseBridge * lampFactor;
    const baseFlood = isPeaceNight ? 3.6 : presetKey === 'dusk' ? 3.4 : (presetKey === 'dawn' || presetKey === 'apocalypse') ? 3.2 : (lampBoost > 0.15 ? 2.6 * lampBoost : 0.14);
    for (const m of floodlightMats) m.emissiveIntensity = baseFlood * (nightActive ? (0.45 + 0.55 * lampRatio) : 1) * powerFlickerMul;
    for (const entry of parkNightMats || []) {
      const base = isPeaceNight ? entry.dusk * 1.08 : presetKey === 'dusk' ? entry.dusk : (presetKey === 'dawn' || presetKey === 'apocalypse') ? entry.dusk * 0.78 : (lampBoost > 0.15 ? entry.dusk * Math.min(1, lampBoost) : entry.day);
      entry.mat.emissiveIntensity = base * lampFactor;
    }
  }

  return {
    envGroup,
    bridges,
    // 树位查询（常规树 + 名木古树，第三项为估算树冠半径）：供镜头选位避让树冠遮挡
    getTreePositions: () => {
      const list = [];
      for (const tp of foliageCtrl.treePositions || []) list.push([tp[0], tp[1], 3.0]);
      for (const t of data.名木古树 || []) if (Array.isArray(t.位置)) list.push([t.位置[0], t.位置[1], 4.2]);
      return list;
    },
    setDisasterEnv(opts = null) {
      if (!opts) {
        envUniforms.uQuakeShake.value = 0;
        envUniforms.uTornadoPos.value.set(0, 0, 120, 0);
        envUniforms.uMudFlow.value.set(1, 0, 0, 0);
        waterUniforms.uLakeSeiche.value = 0;
        waterUniforms.uLakeMud.value = 0;
        for (const s of lakeSurfaces) s.mesh.position.y = s.baseY;
        streetCtrl.setLampDisaster?.(null);
        return;
      }
      envUniforms.uQuakeShake.value = Math.max(0, Math.min(2, Number(opts.quakeShake) || 0));
      if (opts.tornado) {
        envUniforms.uTornadoPos.value.set(
          opts.tornado.x || 0,
          opts.tornado.z || 0,
          opts.tornado.radius || 120,
          Math.max(0, Math.min(1.5, Number(opts.tornado.power) || 0))
        );
      } else {
        envUniforms.uTornadoPos.value.w = 0;
      }
      if (opts.mudFlow) {
        envUniforms.uMudFlow.value.set(
          opts.mudFlow.dx || 1,
          opts.mudFlow.dz || 0,
          0,
          Math.max(0, Math.min(1.5, Number(opts.mudFlow.power) || 0))
        );
      } else {
        envUniforms.uMudFlow.value.w = 0;
      }
      waterUniforms.uLakeSeiche.value = Math.max(0, Math.min(1.5, Number(opts.lakeSeiche) || 0));
      waterUniforms.uLakeMud.value = Math.max(0, Math.min(1.5, Number(opts.lakeMud) || 0));
      const rise = Math.max(0, Math.min(0.45, Number(opts.lakeRise) || 0));
      for (const s of lakeSurfaces) s.mesh.position.y = s.baseY + rise;
      streetCtrl.setLampDisaster?.(opts.lamps || null);
    },
    setExtremeOverrides(ov = null) {
      extremeEnv = ov ? { ...ov } : null;
      applyClimate();
      if (extremeEnv?.rainWind) {
        rainSystem.setExtremeRain?.({ wind: extremeEnv.rainWind, opacity: extremeEnv.rainOpacity, density: extremeEnv.rainDensity });
      } else {
        rainSystem.setExtremeRain?.(null);
      }
      if (extremeEnv?.snowWind) {
        snowSystem.setExtremeSnow?.({ wind: extremeEnv.snowWind, fallSpeed: extremeEnv.snowFallSpeed, opacity: extremeEnv.snowOpacity });
      } else {
        snowSystem.setExtremeSnow?.(null);
      }
      atmosphere.setWindBoost?.(extremeEnv?.windBoost ?? 1.0);
      applySurfaceWetness(lastPresetKey, lastPreset);
    },
    setPowerFlicker(mult = 1.0) {
      powerFlickerMul = Math.max(0, Math.min(1.5, Number(mult) ?? 1.0));
      applyLampIntensity();
    },
    getSolidCircles: () => streetCtrl.getSolidCircles?.() || [],
    setSolidCircleSink: (sink) => streetCtrl.setSolidCircleSink?.(sink),
    setSeason: applySeason,
    setWeather(weatherKey = 'clear') {
      currentWeatherKey = resolveWeatherPref(weatherKey);
      applyClimate();
      rainSystem.setWeather?.(currentWeatherKey);
      snowSystem.setWeather?.(currentWeatherKey);
      atmosphere.setWeather?.(currentWeatherKey);
      applySurfaceWetness(lastPresetKey, lastPreset);
    },
    setNightSchedule(schedule = null) {
      nightSchedule = schedule && Number(schedule.ratio) > 0 ? schedule : null;
    },
    getNightStats() {
      return {
        nightActive: Boolean(nightSchedule) && isPeacefulLitPreset(lastPresetKey, lastPreset),
        bridgeLampEm: bridgeLampMats[0]?.emissiveIntensity ?? null,
        floodEm: floodlightMats[0]?.emissiveIntensity ?? null,
        lamps: streetCtrl.getLampCounts?.() || [],
      };
    },
    setLightingPreset(presetKey, preset = null) {
      lastPresetKey = presetKey;
      lastPreset = preset;
      const isPeaceLit = isPeacefulLitPreset(presetKey, preset);
      const isPeaceNight = isPeacefulNightPreset(presetKey, preset);
      const nightActive = Boolean(nightSchedule) && isPeaceLit;
      applyLampIntensity();
      particles.setLightingPreset(presetKey);
      lightPools.setNightLightRatio?.(nightActive ? nightSchedule.pointRatio : 1, nightActive);
      lightPools.setLightingPreset(isPeaceNight ? 'night' : (isPeaceLit ? 'dusk' : presetKey));
      rainSystem.setLightingPreset(presetKey);
      snowSystem.setLightingPreset(presetKey);
      atmosphere.setLightingPreset?.(presetKey);
      applySurfaceWetness(presetKey, preset);
    },
    setQuality(tier) {
      currentQualityTier = tier || 'high';
      foliageCtrl.setQuality?.(tier);
      streetCtrl.setQuality?.(tier);
      particles.setQuality(tier);
      lightPools.setQuality(tier);
      rainSystem.setQuality(tier);
      snowSystem.setQuality(tier);
      atmosphere.setQuality?.(tier);
      refreshHeroWater();
    },
    setWarmUpVisibility(active) {
      if (active) {
        if (heroWaterCtrl?.heroWater) heroWaterCtrl.heroWater.visible = true;
        if (heroWaterCtrl?.extraWater) heroWaterCtrl.extraWater.visible = true;
        rainSystem.setWarmUpVisibility?.(true);
        snowSystem.setWarmUpVisibility?.(true);
      } else {
        refreshHeroWater();
        rainSystem.setWarmUpVisibility?.(false);
        snowSystem.setWarmUpVisibility?.(false);
      }
    },
    update(elapsed, focusPos = null, dt = 0.016) {
      envUniforms.uTime.value = elapsed;
      // 近景卡面树 / 远景蓬松球簇双 LOD：按焦点位置每 0.25s 重排一次实例分桶
      if (focusPos && elapsed - lastTreeLodAt > 0.25) {
        lastTreeLodAt = elapsed;
        foliageCtrl.updateLod?.(focusPos.x, focusPos.z);
      }
      if (rippleBump) {
        rippleBump.offset.set(elapsed * 0.032, elapsed * 0.019);
      }
      if (heroWaterCtrl?.heroWater?.visible && heroWaterCtrl.heroWater.material?.uniforms?.time) {
        heroWaterCtrl.heroWater.material.uniforms.time.value = elapsed * 0.45;
      }
      if (heroWaterCtrl?.extraWater?.visible && heroWaterCtrl.extraWater.material?.uniforms?.time) {
        heroWaterCtrl.extraWater.material.uniforms.time.value = elapsed * 0.45;
      }
      for (const m of animatedMarkers) {
        m.mesh.position.y = m.baseY + Math.sin(elapsed * 2.2 + m.phase) * 0.45;
        m.mesh.rotation.y = elapsed * 1.1 + m.phase;
      }
      particles.update(elapsed, focusPos);
      lightPools.update(focusPos);
      rainSystem.update(elapsed, focusPos);
      snowSystem.update(elapsed, focusPos);
      atmosphere.update(elapsed, dt, focusPos);
    },
  };
}
