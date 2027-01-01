// 建筑几何与立面精雕共享工具模块（供 buildings.js 与各校区 hero-*.js 复用）
import * as THREE from 'three';
import { getRoofTexture, getSignTexture } from './textures.js';
import { ringBounds } from './data.js';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';
import { addExtraCircle, addExtraRect } from './extra-solids.js';

const sharedSolidMatCache = new Map();
const sharedSnowRoofMatCache = new Map();
const sharedTileRoofMatCache = new Map();

// 全局屋顶积雪进度 uniform（冬季设为 0.92，其余季节 0.0；共享引用实现 0ms 无重编译切换）
export const GLOBAL_SNOW_UNIFORM = { value: 0.0 };
// 全局建筑/校门招牌夜间自发光强度 uniform（白天 0.0，暮色/凌晨自动点亮，避免暗夜招牌死黑）
export const GLOBAL_SIGN_NIGHT_UNIFORM = { value: 0.0 };
// 全局地面积雪进度与季节草坪色 uniform（由 environment.js 的统一气候入口写入，供英雄建筑庭院草坪随季节/天气联动）
export const GLOBAL_GROUND_SNOW_UNIFORM = { value: 0.0 };
export const GLOBAL_LAWN_COLOR_UNIFORM = { value: new THREE.Color('#4f7c42') };

// 英雄建筑庭院/花坛草坪材质：季节换色 + 降雪/冬季积雪覆地（与校园底盘草坪同一气候状态，共享 uniform 零重编译）
export function applySeasonalLawn(material, opts = {}) {
  const { variation = 0.14 } = opts;
  material.customProgramCacheKey = () => 'yzu_seasonal_lawn_v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLawnSeasonColor = GLOBAL_LAWN_COLOR_UNIFORM;
    shader.uniforms.uGroundSnowBlend = GLOBAL_GROUND_SNOW_UNIFORM;
    shader.uniforms.uLawnVariation = { value: variation };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vLawnWorld;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vLawnWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uLawnSeasonColor;
        uniform float uGroundSnowBlend;
        uniform float uLawnVariation;
        varying vec3 vLawnWorld;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 lwp = vLawnWorld.xz;
        float lA = sin(lwp.x * 0.9 + cos(lwp.y * 0.8) * 1.3) * cos(lwp.y * 1.1 - sin(lwp.x * 0.7) * 1.1);
        float lB = sin(lwp.x * 2.1 - lwp.y * 1.7) * 0.5;
        float lawnPatch = clamp(0.5 + lA * 0.32 + lB * 0.18, 0.0, 1.0);
        diffuseColor.rgb = uLawnSeasonColor * (1.0 - uLawnVariation * 0.5 + lawnPatch * uLawnVariation);
        if (uGroundSnowBlend > 0.001) {
          vec3 lawnSnowCol = mix(vec3(0.84, 0.89, 0.94), vec3(0.96, 0.98, 1.00), lawnPatch);
          diffuseColor.rgb = mix(diffuseColor.rgb, lawnSnowCol, uGroundSnowBlend);
        }`
      );
  };
  return material;
}

export function applySignNightGlow(material, boost = 0.58) {
  material.customProgramCacheKey = () => 'yzu_sign_night_v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSignNightGlow = GLOBAL_SIGN_NIGHT_UNIFORM;
    shader.uniforms.uSignBoost = { value: boost };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uSignNightGlow;
        uniform float uSignBoost;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uSignNightGlow > 0.01) {
          totalEmissiveRadiance += diffuseColor.rgb * (uSignNightGlow * uSignBoost);
        }`
      );
  };
  return material;
}

// 为屋顶、檐口、女儿墙等朝上表面注入基于法线的自然积雪（dot(worldNormal, up)）
// 注意：仅用于未挂载 applyGroundContactAO 的材质，避免覆盖 onBeforeCompile 钩子
export function applyRoofSnow(material, opts = {}) {
  const { minUp = 0.50, maxUp = 0.84, strength = 1.0 } = typeof opts === 'number' ? { strength: opts } : (opts || {});
  // 阈值与强度改走 uniform（每个材质各自持有，仅结构相同即共用同一着色器程序），避免每组参数裂变一个程序
  material.customProgramCacheKey = () => 'yzu_roof_snow_v4';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGlobalSnow = GLOBAL_SNOW_UNIFORM;
    shader.uniforms.uSnowMinUp = { value: minUp };
    shader.uniforms.uSnowMaxUp = { value: maxUp };
    shader.uniforms.uSnowStrength = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSnowWorldPos;
        varying vec3 vSnowWorldNorm;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 snowLocal = vec4(transformed, 1.0);
        vec3 snowNLocal = objectNormal;
        #ifdef USE_INSTANCING
          snowLocal = instanceMatrix * snowLocal;
          snowNLocal = mat3(instanceMatrix) * snowNLocal;
        #endif
        vec4 snowWp = modelMatrix * snowLocal;
        vSnowWorldPos = snowWp.xyz;
        vSnowWorldNorm = normalize(mat3(modelMatrix) * snowNLocal);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGlobalSnow;
        uniform float uSnowMinUp;
        uniform float uSnowMaxUp;
        uniform float uSnowStrength;
        varying vec3 vSnowWorldPos;
        varying vec3 vSnowWorldNorm;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        if (uGlobalSnow > 0.01) {
          vec3 sN = normalize(vSnowWorldNorm);
          float upMask = smoothstep(uSnowMinUp, uSnowMaxUp, sN.y);
          float driftA = sin(vSnowWorldPos.x * 0.17 + vSnowWorldPos.z * 0.13) * 0.5 + 0.5;
          float driftB = sin(vSnowWorldPos.x * 0.43 - vSnowWorldPos.z * 0.37) * 0.5 + 0.5;
          float drift = 0.74 + (driftA * 0.65 + driftB * 0.35) * 0.34;
          float snowAmt = clamp(upMask * uGlobalSnow * uSnowStrength * drift, 0.0, 0.92);
          // 强化坡面方向光影与屋脊对比，防止低坡/四坡积雪屋顶扁平化像纯白纸片
          float slopeShade = clamp(0.72 + dot(sN, normalize(vec3(0.48, 0.68, 0.38))) * 0.31, 0.70, 1.04);
          vec3 snowCol = (vec3(0.87, 0.91, 0.97) + (driftA - 0.5) * 0.06) * slopeShade;
          diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, snowAmt);
        }`
      );
  };
  return material;
}

// 共享纯色材质池（标记 userData.shared = true，切校区 disposeObject3D 时自动保留）
export function getCachedSolidMat(color, roughness = 0.78, metalness = 0.04, envMapIntensity = null) {
  const key = `${color}|${roughness}|${metalness}|${envMapIntensity ?? ''}`;
  if (!sharedSolidMatCache.has(key)) {
    const params = { color, roughness, metalness };
    if (envMapIntensity !== null) params.envMapIntensity = envMapIntensity;
    const mat = new THREE.MeshStandardMaterial(params);
    mat.userData.shared = true;
    sharedSolidMatCache.set(key, mat);
  }
  return sharedSolidMatCache.get(key);
}

// 共享覆雪屋顶纯色材质池（与墙体 getCachedSolidMat 隔离，避免墙面误挂积雪）
export function getCachedSnowRoofMat(color, roughness = 0.88, metalness = 0.04, { minUp = 0.48, maxUp = 0.84, strength = 0.98 } = {}) {
  const key = `${color}|${roughness}|${metalness}|${minUp}|${maxUp}|${strength}`;
  if (!sharedSnowRoofMatCache.has(key)) {
    const mat = applyRoofSnow(new THREE.MeshStandardMaterial({ color, roughness, metalness }), { minUp, maxUp, strength });
    mat.userData.shared = true;
    sharedSnowRoofMatCache.set(key, mat);
  }
  return sharedSnowRoofMatCache.get(key);
}

export function getCachedTileRoofMat(colorHex, roofPbr) {
  const key = `${colorHex}|${roofPbr ? 1 : 0}`;
  if (!sharedTileRoofMatCache.has(key)) {
    const mat = applyRoofSnow(new THREE.MeshStandardMaterial({
      map: getRoofTexture(colorHex),
      ...(roofPbr?.normalMap
        ? { normalMap: roofPbr.normalMap, normalScale: new THREE.Vector2(0.82, 0.82) }
        : { bumpMap: roofPbr?.bumpMap || null, bumpScale: 0.08 }),
      roughnessMap: roofPbr?.roughnessMap || null,
      roughness: 0.84,
    }), { minUp: 0.44, maxUp: 0.82, strength: 0.95 });
    mat.userData.shared = true;
    sharedTileRoofMatCache.set(key, mat);
  }
  return sharedTileRoofMatCache.get(key);
}

export function pushBox(arr, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  arr.push(g);
}

export function buildMerged(geos, mat, { castShadow = true, receiveShadow = true } = {}) {
  if (!geos || geos.length === 0) return null;
  const m = new THREE.Mesh(mergeTexturedGeometries(geos), mat);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  return m;
}

export function addMerged(parent, geos, mat, opts) {
  const m = buildMerged(geos, mat, opts);
  if (m && parent) parent.add(m);
  return m;
}

// 统一合批入口门厅（挑檐 + 可选支柱/拱券 + 阶梯 + 暗色门洞 + 可选门楣匾额）
export function addCompactPortico(bGroup, wall, {
  width = 7.4,
  depth = 2.6,
  canopyY = 3.6,
  canopyH = 0.42,
  steps = 3,
  canopyMat,
  pierMat,
  stepMat,
  darkPortalMat,
  arched = false,
  noColumns = false,
  bannerText = '',
  bannerStyle = 'red_gold',
  signText = '',
  signStyle = 'teaching_plaque',
  signW = 5.4,
  signH = 0.96,
  signY = null,
} = {}) {
  if (!wall) return;
  const pGroup = new THREE.Group();
  pGroup.position.set(wall.mx, 0, wall.mz);
  pGroup.rotation.y = wall.rotY;

  const canGeo = new THREE.BoxGeometry(width, canopyH, depth);
  canGeo.translate(0, canopyY, depth * 0.5);
  const canMesh = new THREE.Mesh(canGeo, canopyMat);
  canMesh.castShadow = true;
  canMesh.receiveShadow = true;
  pGroup.add(canMesh);

  if (!noColumns) {
    const pierGeos = [];
    const pierX = width * 0.43;
    for (const sx of [-pierX, pierX]) {
      pushBox(pierGeos, 0.56, canopyY - canopyH * 0.5, 0.56, sx, (canopyY - canopyH * 0.5) * 0.5, depth - 0.35);
    }
    if (arched) {
      for (const sx of [-pierX * 0.62, pierX * 0.62]) {
        pushBox(pierGeos, width * 0.2, 0.95, 0.45, sx, canopyY - 0.65, depth - 0.35);
      }
      pushBox(pierGeos, width * 0.9, 0.42, 0.45, 0, canopyY - 0.36, depth - 0.35);
    }
    addMerged(pGroup, pierGeos, pierMat);
  }

  if (steps > 0) {
    const stepGeos = [];
    for (let i = 0; i < steps; i += 1) {
      const sh = 0.17;
      const sd = 0.42;
      pushBox(stepGeos, width * 0.82, sh * (steps - i), sd, 0, sh * (steps - i) * 0.5, depth * 0.3 + i * sd);
    }
    addMerged(pGroup, stepGeos, stepMat || pierMat || canopyMat, { castShadow: false });
  }
  // 行走碰撞补充（src/extra-solids.js）：门廊台阶实体矩形 + 两根门廊立柱圆（估算）
  // 台阶区：宽 width*0.82、深 steps*0.42，起始 z=depth*0.3（与上方 pushBox 排布一致）
  {
    const pRot = wall.rotY || 0;
    const pCos = Math.cos(pRot);
    const pSin = Math.sin(pRot);
    const toWX = (lx, lz) => wall.mx + lx * pCos + lz * pSin;
    const toWZ = (lx, lz) => wall.mz - lx * pSin + lz * pCos;
    if (steps > 0) {
      const stepD = steps * 0.42;
      const stepLz = depth * 0.3 + (steps - 1) * 0.21;
      addExtraRect(toWX(0, stepLz), toWZ(0, stepLz), width * 0.82, stepD, pRot);
    }
    if (!noColumns) {
      const pierX = width * 0.43;
      for (const sx of [-pierX, pierX]) addExtraCircle(toWX(sx, depth - 0.35), toWZ(sx, depth - 0.35), 0.34);
    }
  }

  const doorH = Math.min(2.95, canopyY - 0.6);
  const door = new THREE.Mesh(new THREE.BoxGeometry(width * 0.54, doorH, 0.22), darkPortalMat);
  door.position.set(0, doorH * 0.5 + 0.24, 0.13);
  pGroup.add(door);

  if (bannerText) {
    const sign = createSignMesh(bannerText, bannerStyle, width * 0.72, 0.56, { transparent: false });
    sign.position.set(0, canopyY - canopyH * 0.5 - 0.34, depth - 0.08);
    pGroup.add(sign);
  } else if (signText) {
    const sy = signY !== null ? signY : canopyY + canopyH * 0.5 + signH * 0.52;
    const sign = createSignMesh(signText, signStyle, signW, signH, { transparent: false });
    sign.position.set(0, sy, signY !== null ? 0.25 : depth * 0.94);
    pGroup.add(sign);
  }
  bGroup.add(pGroup);
}

// 为建筑立面注入：接地环境光遮蔽 AO + 窗户室内视差映射（Interior Mapping）+ 逐室随机冷暖夜灯 + 宏尺度墙面自然层次
export function applyGroundContactAO(material, heightSpan = 2.8, minFactor = 0.66, { interiorMapping = false, cellWidth = 2.4, coolRatio = 0.28 } = {}) {
  // 数值参数全部走 uniform（各材质独立取值），key 只保留 interiorMapping 结构开关（该分支会整段增减 GLSL）
  const key = `yzu_bldg_v4_${interiorMapping ? 1 : 0}`;
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uAoHeightSpan = { value: heightSpan };
    shader.uniforms.uAoMinFactor = { value: minFactor };
    shader.uniforms.uInteriorCellWidth = { value: cellWidth };
    shader.uniforms.uInteriorCoolRatio = { value: coolRatio };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBldgWorldPos;
        varying vec3 vBldgWorldNormal;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 bldgWp = modelMatrix * vec4(transformed, 1.0);
        vBldgWorldPos = bldgWp.xyz;
        vBldgWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    const interiorChunk = interiorMapping
      ? `
        float isGlass = 1.0 - smoothstep(0.16, 0.34, roughnessFactor);
        vec3 bN = normalize(vBldgWorldNormal);
        float wallFace = 1.0 - smoothstep(0.65, 0.85, abs(bN.y));
        float glassMask = isGlass * wallFace;

        float horizCoord = abs(bN.x) > abs(bN.z) ? vBldgWorldPos.z : vBldgWorldPos.x;
        float roomX = floor(horizCoord / uInteriorCellWidth);
        float floorY = floor(max(0.0, vBldgWorldPos.y - 0.72) / 3.6);
        float faceBucket = floor((bN.x * 2.0 + bN.z * 3.0) + 0.5);
        vec2 roomId = vec2(roomX + faceBucket * 31.7, floorY + floor((vBldgWorldPos.x + vBldgWorldPos.z) * 0.04) * 19.3);
        float rHashA = fract(sin(dot(roomId, vec2(127.1, 311.7))) * 43758.5453);
        float rHashB = fract(sin(dot(roomId, vec2(269.5, 183.3))) * 43758.5453);
        float rHashC = fract(sin(dot(roomId, vec2(419.2, 371.9))) * 43758.5453);

        float wallMacro = sin(vBldgWorldPos.x * 0.14 + vBldgWorldPos.z * 0.11) * cos(vBldgWorldPos.y * 0.26) * 0.042;
        float storyFrac = fract(max(0.0, vBldgWorldPos.y - 0.72) / 3.6);
        float ledgeAo = mix(0.84, 1.0, smoothstep(0.0, 0.14, 1.0 - storyFrac));
        diffuseColor.rgb *= mix(1.0 + wallMacro, 1.0, glassMask) * mix(ledgeAo, 1.0, glassMask);

        float yzuStripGlow = 0.0;
        vec3 yzuInteriorEmit = vec3(0.42);
        if (glassMask > 0.02) {
          vec3 V = normalize(vBldgWorldPos - cameraPosition);
          vec3 T = normalize(abs(bN.x) > abs(bN.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0));
          vec3 B = vec3(0.0, 1.0, 0.0);
          float nDotV = clamp(abs(dot(V, bN)), 0.05, 1.0);
          vec3 rd = vec3(dot(V, T), dot(V, B), -nDotV - 0.06);
          vec2 localUv = vec2(fract(horizCoord / uInteriorCellWidth), storyFrac);
          float roomDepth = 0.85;
          float tBack = -roomDepth / rd.z;
          float tWallX = abs(rd.x) < 1e-4 ? 1e6 : ((rd.x > 0.0 ? 1.0 : 0.0) - localUv.x) / rd.x;
          float tWallY = abs(rd.y) < 1e-4 ? 1e6 : ((rd.y > 0.0 ? 1.0 : 0.0) - localUv.y) / rd.y;
          float tHit = min(tBack, min(tWallX, tWallY));
          vec3 hitP = vec3(localUv, 0.0) + rd * tHit;
          float depthFade = exp(hitP.z * 0.92);

          float isBack = step(abs(tHit - tBack), 1e-3);
          float isWallY = step(abs(tHit - tWallY), 1e-3) * (1.0 - isBack);
          float isCeil = isWallY * step(0.0, rd.y);
          float isFloor = isWallY * step(rd.y, 0.0);
          float isSide = (1.0 - isBack) * (1.0 - isWallY);

          vec3 wallCol = mix(vec3(0.76, 0.72, 0.65), vec3(0.64, 0.70, 0.74), step(0.5, rHashB)) * (0.80 + 0.22 * rHashB);
          vec3 floorCol = mix(vec3(0.32, 0.24, 0.17), vec3(0.38, 0.38, 0.36), step(0.55, rHashA));
          vec3 ceilCol = vec3(0.72, 0.75, 0.76) * (0.94 - 0.12 * step(0.90, fract(hitP.x * 4.0)) - 0.12 * step(0.90, fract(hitP.z * 4.0)));

          float ceilStrip = smoothstep(0.08, 0.02, abs(abs(hitP.x - 0.5) - 0.24)) * step(-0.72, hitP.z) * step(hitP.z, -0.14);

          vec3 roomRaw = wallCol;
          roomRaw = mix(roomRaw, floorCol, isFloor);
          roomRaw = mix(roomRaw, ceilCol, isCeil);

          // 后墙细化黑板（带木框粉笔槽）或分层书架横格
          float boardBand = isBack * step(0.28, hitP.y) * step(hitP.y, 0.68) * step(0.12, hitP.x) * step(hitP.x, 0.88);
          float boardFrame = isBack * step(0.25, hitP.y) * step(hitP.y, 0.71) * step(0.09, hitP.x) * step(hitP.x, 0.91) * (1.0 - boardBand);
          float shelfLines = 0.78 + 0.22 * step(0.20, fract(hitP.y * 14.0));
          vec3 boardCol = mix(vec3(0.10, 0.22, 0.20), vec3(0.34, 0.23, 0.14) * shelfLines, step(0.54, rHashC));
          roomRaw = mix(roomRaw, vec3(0.42, 0.32, 0.22), boardFrame * 0.80);
          roomRaw = mix(roomRaw, boardCol, boardBand * 0.90);

          float rib = 0.82 + 0.18 * sin(hitP.z * 18.0);
          roomRaw = mix(roomRaw, roomRaw * rib, isSide);

          float deskBand = step(0.45, fract(hitP.z * 3.5));
          roomRaw = mix(roomRaw, roomRaw * (0.76 + 0.24 * deskBand), isFloor);

          roomRaw = mix(roomRaw, vec3(0.96, 0.98, 1.00), ceilStrip * isCeil * 0.90);

          // 百叶窗落位在真实可见窗洞高度区间 (storyFrac ∈ [0.42..0.78])，展现高低错落横条纹理
          float curtainGate = step(0.44, rHashC);
          float curtainLine = 0.44 + rHashB * 0.22;
          float blindZone = curtainGate * smoothstep(curtainLine, curtainLine + 0.035, localUv.y);
          float blindSlat = 0.54 + 0.46 * sin(localUv.y * 88.0);
          vec3 blindCol = vec3(0.58, 0.56, 0.52) * blindSlat;

          // 日间物理低反照率（在 3.65 强阳光下保持深邃玻璃层次 + 强菲涅尔天空反射）
          vec3 dayRoom = roomRaw * mix(0.11, 0.26, depthFade);
          dayRoom += vec3(0.14, 0.17, 0.20) * ceilStrip * isCeil * (1.0 - blindZone * 0.85);
          dayRoom = mix(dayRoom, blindCol * 0.36, blindZone * 0.82);

          float glassFresnel = pow(1.0 - nDotV, 2.6);
          dayRoom = mix(dayRoom, vec3(0.10, 0.18, 0.28), glassFresnel * 0.62);
          diffuseColor.rgb = mix(diffuseColor.rgb, dayRoom, glassMask * 0.90);
          roughnessFactor = mix(roughnessFactor, 0.055 + rHashA * 0.045, glassMask);

          // 夜景/黄昏自发光保留真实 3D 侧墙/吊顶灯带/黑板/百叶窗明暗纵深（杜绝平涂奶黄色块）
          yzuStripGlow = ceilStrip * isCeil;
          vec3 nightRoom = roomRaw * mix(0.28, 0.72, depthFade) + vec3(0.65, 0.68, 0.72) * yzuStripGlow;
          nightRoom = mix(nightRoom, vec3(0.20, 0.18, 0.16) * blindSlat, blindZone * 0.82);
          yzuInteriorEmit = nightRoom;
        }
      `
      : '';

    const emissiveChunk = interiorMapping
      ? `
        float roomLitProb = smoothstep(0.44, 0.56, rHashA);
        float roomBright = 0.45 + rHashB * 0.75;
        vec3 warmLamp = vec3(1.00, 0.76, 0.42);
        vec3 neutralLamp = vec3(1.00, 0.88, 0.66);
        vec3 coolLamp = vec3(0.76, 0.90, 1.00);
        vec3 lampTint = rHashC < uInteriorCoolRatio
          ? coolLamp
          : (rHashC < 0.68 ? warmLamp : neutralLamp);
        totalEmissiveRadiance *= lampTint * roomLitProb * roomBright * yzuInteriorEmit * (1.25 + yzuStripGlow * 1.15);
      `
      : '';

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uAoHeightSpan;
        uniform float uAoMinFactor;
        ${interiorMapping ? 'uniform float uInteriorCellWidth;\n        uniform float uInteriorCoolRatio;' : ''}
        varying vec3 vBldgWorldPos;
        varying vec3 vBldgWorldNormal;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float yzuContactAo = mix(uAoMinFactor, 1.0, smoothstep(0.0, uAoHeightSpan, vBldgWorldPos.y));
        diffuseColor.rgb *= yzuContactAo;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        ${interiorChunk}`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        ${interiorMapping ? 'metalnessFactor = mix(metalnessFactor, 0.38, glassMask);' : ''}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        ${emissiveChunk}`
      );
  };
  return material;
}

export function shapeFromRing(ring) {
  const shape = new THREE.Shape();
  ring.forEach(([x, z], index) => {
    if (index === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

export function ringArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    a += x1 * z2 - x2 * z1;
  }
  return Math.abs(a) * 0.5;
}

export function computeOrientedBox(ring) {
  let longestLen = 0;
  let bestAngle = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len > longestLen) {
      longestLen = len;
      bestAngle = Math.atan2(dz, dx);
    }
  }
  while (bestAngle >= Math.PI / 2) bestAngle -= Math.PI;
  while (bestAngle < -Math.PI / 2) bestAngle += Math.PI;
  const cosA = Math.cos(-bestAngle);
  const sinA = Math.sin(-bestAngle);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const [x, z] of ring) {
    const u = x * cosA - z * sinA;
    const v = x * sinA + z * cosA;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const cu = (minU + maxU) / 2;
  const cv = (minV + maxV) / 2;
  const cosB = Math.cos(bestAngle);
  const sinB = Math.sin(bestAngle);
  return {
    cx: cu * cosB - cv * sinB,
    cz: cu * sinB + cv * cosB,
    length: maxU - minU,
    width: maxV - minV,
    angle: bestAngle,
  };
}

// 合并多个含 position/normal/uv 的简单几何体（复用 Three.js 官方 BufferGeometryUtils.mergeGeometries）
export function mergeTexturedGeometries(rawGeos) {
  const geos = rawGeos.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key);
    }
    return g;
  });
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  for (const raw of rawGeos) {
    if (!geos.includes(raw)) raw.dispose();
  }
  return merged || new THREE.BufferGeometry();
}

export function createPerimeterBand(ring, yBottom, bandH, thickness, material) {
  const geos = [];
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.35) continue;
    const g = new THREE.BoxGeometry(thickness, bandH, len + thickness * 0.7);
    g.rotateY(Math.atan2(dx, dz));
    g.translate((x1 + x2) / 2, yBottom + bandH / 2, (z1 + z2) / 2);
    geos.push(g);
  }
  if (geos.length === 0) return new THREE.Group();
  const mesh = new THREE.Mesh(mergeTexturedGeometries(geos), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// 常规建筑立面真 3D 凹凸构件（楼层窗台线脚 + 竖向结构壁柱）：按建筑真实轮廓合并为单一几何体，
// 零额外 Draw Call（自动并入静态合批），让低角度阳光与 SSAO 产生真实建筑立面阴影纵深。
export function createFacade3DRelief(ring, plinthH, height, floors, material) {
  const geos = [];
  const storyH = 3.6;
  const numFloors = Math.max(1, Math.min(12, floors || Math.round(height / storyH)));
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 4.5) continue;
    const yaw = Math.atan2(dx, dz);
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;

    // 1) 逐层外挑窗台/层间水平线脚（外凸约 0.18m，投射细碎楼层投影）
    for (let f = 1; f < numFloors; f += 1) {
      const ly = plinthH + f * storyH - 0.12;
      if (ly >= plinthH + height - 0.45) break;
      const sill = new THREE.BoxGeometry(0.36, 0.18, len - 0.12);
      sill.rotateY(yaw);
      sill.translate(mx, ly, mz);
      geos.push(sill);
    }

    // 2) 长立面竖向建筑结构壁柱（间距约 7.2m，外凸约 0.21m，打破平面纸盒立面）
    if (len >= 9.0 && numFloors >= 2) {
      const bays = Math.max(2, Math.round(len / 7.2));
      for (let b = 1; b < bays; b += 1) {
        const t = b / bays;
        const px = x1 + dx * t;
        const pz = z1 + dz * t;
        const pier = new THREE.BoxGeometry(0.42, height - 0.1, 0.36);
        pier.rotateY(yaw);
        pier.translate(px, plinthH + height * 0.5, pz);
        geos.push(pier);
      }
    }
  }
  if (geos.length === 0) return null;
  const mesh = new THREE.Mesh(mergeTexturedGeometries(geos), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function normalizeFacadeUVs(geometry) {
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    const ny = Math.abs(norm.getY(i));
    if (ny > 0.7) {
      uv.setXY(i, pos.getX(i) / 12, pos.getZ(i) / 12);
    } else {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const nx = Math.abs(norm.getX(i));
      const nz = Math.abs(norm.getZ(i));
      const horiz = nx > nz ? z : x;
      uv.setXY(i, horiz / 7.2, y / 3.6);
    }
  }
  uv.needsUpdate = true;
}

function buildHipRoofGeo(length, width, roofH) {
  const hl = length / 2 + 0.55;
  const hw = width / 2 + 0.55;
  const alongX = hl >= hw;
  const ridgeHalf = alongX ? Math.max(0.45, hl - hw * 0.82) : Math.max(0.45, hw - hl * 0.82);
  const vertices = alongX
    ? [
      -hl, 0, -hw,
      hl, 0, -hw,
      hl, 0, hw,
      -hl, 0, hw,
      -ridgeHalf, roofH, 0,
      ridgeHalf, roofH, 0,
    ]
    : [
      -hl, 0, -hw,
      hl, 0, -hw,
      hl, 0, hw,
      -hl, 0, hw,
      0, roofH, -ridgeHalf,
      0, roofH, ridgeHalf,
    ];
  const indices = alongX
    ? [
      0, 4, 5, 0, 5, 1,
      2, 5, 4, 2, 4, 3,
      1, 5, 2,
      3, 4, 0,
      0, 1, 2, 0, 2, 3,
    ]
    : [
      0, 4, 1,
      1, 4, 5, 1, 5, 2,
      2, 5, 3,
      3, 5, 4, 3, 4, 0,
      0, 1, 2, 0, 2, 3,
    ];
  // 按三角面展开为非索引几何，确保各坡面独立硬边法线与无拉伸坡向平面 UV
  const posArr = new Float32Array(indices.length * 3);
  for (let i = 0; i < indices.length; i += 1) {
    const vi = indices[i] * 3;
    posArr[i * 3] = vertices[vi];
    posArr[i * 3 + 1] = vertices[vi + 1];
    posArr[i * 3 + 2] = vertices[vi + 2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.computeVertexNormals();
  const norm = geo.attributes.normal;
  const uvs = new Float32Array(indices.length * 2);
  for (let i = 0; i < indices.length; i += 3) {
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    const horizLen = Math.hypot(nx, nz);
    const isFlat = Math.abs(ny) > 0.99 || horizLen < 1e-4;
    if (isFlat) {
      for (let k = 0; k < 3; k += 1) {
        const idx = i + k;
        uvs[idx * 2] = posArr[idx * 3] / 8;
        uvs[idx * 2 + 1] = posArr[idx * 3 + 2] / 8;
      }
    } else {
      // t 沿檐口水平切向，b = t × n 严格指向上坡方向（by = horizLen > 0）
      const tx = -nz / horizLen;
      const tz = nx / horizLen;
      const bx = -ny * nx / horizLen;
      const by = horizLen;
      const bz = -ny * nz / horizLen;
      for (let k = 0; k < 3; k += 1) {
        const idx = i + k;
        const px = posArr[idx * 3];
        const py = posArr[idx * 3 + 1];
        const pz = posArr[idx * 3 + 2];
        uvs[idx * 2] = (px * tx + pz * tz) / 8;
        uvs[idx * 2 + 1] = (px * bx + py * by + pz * bz) / 8;
      }
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

export function createHipRoof(length, width, roofH, material) {
  const geo = buildHipRoofGeo(length, width, roofH);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// 异形（L/U/T/H 型）多边形建筑贴合式分区四坡顶：在 OBB 局部坐标系下自动拆分为若干实心翼段并合批为单 DrawCall，消除凹院悬挑穿帮
export function createPolygonHipRoof(ring, obb, roofH, material) {
  const cosA = Math.cos(-obb.angle);
  const sinA = Math.sin(-obb.angle);
  const uvRing = ring.map(([x, z]) => [x * cosA - z * sinA, x * sinA + z * cosA]);

  const ptInUv = (u, v) => {
    let inside = false;
    for (let i = 0, j = uvRing.length - 1; i < uvRing.length; j = i, i += 1) {
      const [ui, vi] = uvRing[i];
      const [uj, vj] = uvRing[j];
      if ((vi > v) !== (vj > v) && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) {
        inside = !inside;
      }
    }
    return inside;
  };

  const clusterCoords = (vals, tol = 2.2) => {
    const sorted = [...vals].sort((a, b) => a - b);
    const out = [];
    for (const val of sorted) {
      if (out.length === 0 || val - out[out.length - 1] > tol) out.push(val);
      else out[out.length - 1] = (out[out.length - 1] + val) * 0.5;
    }
    return out;
  };

  const us = clusterCoords(uvRing.map((p) => p[0]));
  const vs = clusterCoords(uvRing.map((p) => p[1]));
  if (us.length < 2 || vs.length < 2 || us.length > 14 || vs.length > 14) {
    const fallback = createHipRoof(obb.length * 0.94, obb.width * 0.94, roofH, material);
    fallback.position.set(obb.cx, 0, obb.cz);
    fallback.rotation.y = -obb.angle;
    return fallback;
  }

  const cols = us.length - 1;
  const rows = vs.length - 1;
  const grid = Array.from({ length: cols }, (_, ci) =>
    Array.from({ length: rows }, (__, ri) => {
      const cu = (us[ci] + us[ci + 1]) * 0.5;
      const cv = (vs[ri] + vs[ri + 1]) * 0.5;
      return ptInUv(cu, cv);
    })
  );

  const colRects = [];
  for (let ci = 0; ci < cols; ci += 1) {
    let ri = 0;
    while (ri < rows) {
      if (!grid[ci][ri]) { ri += 1; continue; }
      let rEnd = ri + 1;
      while (rEnd < rows && grid[ci][rEnd]) rEnd += 1;
      colRects.push({ u0: us[ci], u1: us[ci + 1], v0: vs[ri], v1: vs[rEnd], ci0: ci, ci1: ci + 1, ri0: ri, ri1: rEnd });
      ri = rEnd;
    }
  }
  const mergedRects = [];
  for (const r of colRects) {
    const prev = mergedRects.find((m) => m.ci1 === r.ci0 && m.ri0 === r.ri0 && m.ri1 === r.ri1);
    if (prev) {
      prev.u1 = r.u1;
      prev.ci1 = r.ci1;
    } else {
      mergedRects.push({ ...r });
    }
  }

  const validRects = mergedRects.filter((r) => (r.u1 - r.u0) >= 3.2 && (r.v1 - r.v0) >= 3.2);
  if (validRects.length === 0 || validRects.length > 7) {
    const fallback = createHipRoof(obb.length * 0.94, obb.width * 0.94, roofH, material);
    fallback.position.set(obb.cx, 0, obb.cz);
    fallback.rotation.y = -obb.angle;
    return fallback;
  }

  const cosB = Math.cos(obb.angle);
  const sinB = Math.sin(obb.angle);
  const wingGeos = [];
  for (const rect of validRects) {
    const wLen = rect.u1 - rect.u0;
    const wWid = rect.v1 - rect.v0;
    const cu = (rect.u0 + rect.u1) * 0.5;
    const cv = (rect.v0 + rect.v1) * 0.5;
    const wx = cu * cosB - cv * sinB;
    const wz = cu * sinB + cv * cosB;
    const localH = Math.min(roofH, Math.max(1.6, Math.min(wLen, wWid) * 0.24));
    const g = buildHipRoofGeo(wLen, wWid, localH);
    g.rotateY(-obb.angle);
    g.translate(wx, 0, wz);
    wingGeos.push(g);
  }
  const mesh = new THREE.Mesh(mergeTexturedGeometries(wingGeos), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createGableRoof(length, width, roofH, material, gableMat) {
  const group = new THREE.Group();
  const hl = length / 2 + 0.7;
  const hw = width / 2 + 0.7;
  const vertices = new Float32Array([
    -hl, 0, -hw,
    hl, 0, -hw,
    hl, 0, hw,
    -hl, 0, hw,
    -hl, roofH, 0,
    hl, roofH, 0,
  ]);
  const slopeIdxGeo = new THREE.BufferGeometry();
  slopeIdxGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  slopeIdxGeo.setIndex([0, 4, 5, 0, 5, 1, 2, 5, 4, 2, 4, 3]);
  const slopeGeo = slopeIdxGeo.toNonIndexed();
  slopeIdxGeo.dispose();
  slopeGeo.computeVertexNormals();
  const sPos = slopeGeo.attributes.position;
  const sNorm = slopeGeo.attributes.normal;
  const uvs = new Float32Array(sPos.count * 2);
  for (let i = 0; i < sPos.count; i += 3) {
    const nx = sNorm.getX(i);
    const ny = sNorm.getY(i);
    const nz = sNorm.getZ(i);
    const horizLen = Math.hypot(nx, nz) || 1;
    const tx = -nz / horizLen;
    const tz = nx / horizLen;
    const bx = -ny * nx / horizLen;
    const by = horizLen;
    const bz = -ny * nz / horizLen;
    for (let k = 0; k < 3; k += 1) {
      const idx = i + k;
      const px = sPos.getX(idx);
      const py = sPos.getY(idx);
      const pz = sPos.getZ(idx);
      uvs[idx * 2] = (px * tx + pz * tz) / 8;
      uvs[idx * 2 + 1] = (px * bx + py * by + pz * bz) / 6;
    }
  }
  slopeGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  const slopeMesh = new THREE.Mesh(slopeGeo, material);
  slopeMesh.castShadow = true;
  slopeMesh.receiveShadow = true;
  group.add(slopeMesh);

  const gableIdxGeo = new THREE.BufferGeometry();
  gableIdxGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  gableIdxGeo.setIndex([1, 5, 2, 3, 4, 0]);
  const gableGeo = gableIdxGeo.toNonIndexed();
  gableIdxGeo.dispose();
  gableGeo.computeVertexNormals();
  const gPos = gableGeo.attributes.position;
  const gableUvs = new Float32Array(gPos.count * 2);
  for (let i = 0; i < gPos.count; i += 1) {
    gableUvs[i * 2] = gPos.getZ(i) / 6;
    gableUvs[i * 2 + 1] = gPos.getY(i) / 4;
  }
  gableGeo.setAttribute('uv', new THREE.BufferAttribute(gableUvs, 2));
  const gableMesh = new THREE.Mesh(gableGeo, gableMat);
  gableMesh.castShadow = true;
  group.add(gableMesh);
  return group;
}

export function createPediment(width, height, depth, material) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createCurvedGymRoof(length, width, material) {
  const radius = width * 0.54;
  const geo = new THREE.CylinderGeometry(radius, radius, length + 0.8, 24, 1, false, -Math.PI / 2, Math.PI);
  geo.rotateZ(Math.PI / 2);
  geo.scale(1, 0.25, 0.90);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createExtrudedPart(ring, holes, plinthH, height, mats) {
  const shape = shapeFromRing(ring);
  for (const inner of holes || []) {
    const path = new THREE.Path();
    inner.forEach(([x, z], idx) => {
      if (idx === 0) path.moveTo(x, -z);
      else path.lineTo(x, -z);
    });
    path.closePath();
    shape.holes.push(path);
  }

  const plinthGeo = new THREE.ExtrudeGeometry(shape, { depth: plinthH, bevelEnabled: false, curveSegments: 1 });
  plinthGeo.rotateX(-Math.PI / 2);
  const plinthMesh = new THREE.Mesh(plinthGeo, mats.plinthMat);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;

  const bodyH = Math.max(3.2, height - plinthH);
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: bodyH, bevelEnabled: false, curveSegments: 1 });
  bodyGeo.rotateX(-Math.PI / 2);
  normalizeFacadeUVs(bodyGeo);
  const bodyMesh = new THREE.Mesh(bodyGeo, [mats.roofCapMat, mats.wallMat]);
  bodyMesh.position.y = plinthH;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;

  return {
    plinthMesh,
    bodyMesh,
    obb: computeOrientedBox(ring),
    bnd: ringBounds(ring),
  };
}

// UV 归一化立面方盒（7.2m × 3.6m 精准窗格平铺）
export function addUvBox(parent, cx, cz, w, d, y0, h, wallMat, roofMat, plinthMat, highlightList = null) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    const ny = Math.abs(norm.getY(i));
    if (ny > 0.7) {
      uv.setXY(i, (pos.getX(i) + cx) / 10, (pos.getZ(i) + cz) / 10);
    } else {
      const horiz = Math.abs(norm.getX(i)) > Math.abs(norm.getZ(i)) ? pos.getZ(i) : pos.getX(i);
      uv.setXY(i, horiz / 7.2, (pos.getY(i) + h * 0.5) / 3.6);
    }
  }
  uv.needsUpdate = true;
  const mesh = new THREE.Mesh(geo, [wallMat, wallMat, roofMat, plinthMat, wallMat, wallMat]);
  mesh.position.set(cx, y0 + h * 0.5, cz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (highlightList) highlightList.push(mesh);
  return mesh;
}

// 透明或实底建筑题字/校徽牌匾平面
export function createSignMesh(text, style, width, height, { transparent = true, doubleSide = false } = {}) {
  const tex = getSignTexture(text, style);
  const isBrightGold = style === 'yzj_gold_header' || style === 'transparent_gold_vert';
  const isBrightRedRoof = style === 'jyb_roof_red';
  const mat = applySignNightGlow(new THREE.MeshStandardMaterial({
    map: tex,
    transparent,
    alphaTest: transparent ? 0.08 : 0,
    roughness: isBrightGold ? 0.30 : 0.28,
    metalness: isBrightGold ? 0.12 : (style.includes('gold') ? 0.42 : 0.12),
    emissive: isBrightGold ? '#9a7420' : (isBrightRedRoof ? '#a81814' : '#000000'),
    emissiveIntensity: isBrightGold ? 0.72 : (isBrightRedRoof ? 0.32 : 0),
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  }), isBrightGold ? 0.45 : (isBrightRedRoof ? 0.58 : 0.62));
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
}

// 沿真实多边形边界查询指定 X 坐标处的精确南墙 Z（消除缩进/斜置建筑贴片悬空）
export function findSouthWallZAtX(ring, targetX, fallbackZ) {
  let bestZ = -Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    if ((x1 <= targetX && x2 >= targetX) || (x2 <= targetX && x1 >= targetX)) {
      const span = x2 - x1;
      const t = Math.abs(span) > 1e-4 ? (targetX - x1) / span : 0.5;
      const z = z1 + (z2 - z1) * t;
      if (z > bestZ) bestZ = z;
    }
  }
  return Number.isFinite(bestZ) ? bestZ : fallbackZ;
}

// 查询真实多边形最贴合目标方向（如最近广场/道路）的外墙边中点与外法线（避免未旋转雨棚脱体）
export function findWallEdgeFacing(ring, cx, cz, dirX = 0, dirZ = 1, minEdgeLen = 10) {
  let best = null;
  let bestScore = -Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < minEdgeLen) continue;
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    let nx = dz / len;
    let nz = -dx / len;
    if ((mx - cx) * nx + (mz - cz) * nz < 0) {
      nx = -nx;
      nz = -nz;
    }
    const align = nx * dirX + nz * dirZ;
    if (align < 0.45) continue;
    const reach = (mx - cx) * dirX + (mz - cz) * dirZ;
    const score = align * 40 + reach + Math.min(len, 40) * 0.3;
    if (score > bestScore) {
      bestScore = score;
      best = { mx, mz, nx, nz, len, rotY: Math.atan2(nx, nz) };
    }
  }
  return best;
}

// 克隆可自发光立面材质（修改底色同时保留 Interior Mapping 与夜灯着色器）
export function cloneFacadeMat(baseWallMat, tintHex, { cellWidth = 2.4, coolRatio = 0.28 } = {}) {
  const m = applyGroundContactAO(
    new THREE.MeshStandardMaterial({
      map: baseWallMat.map,
      emissive: baseWallMat.emissive.clone(),
      emissiveMap: baseWallMat.emissiveMap,
      emissiveIntensity: baseWallMat.emissiveIntensity,
      roughnessMap: baseWallMat.roughnessMap,
      roughness: 1.0,
      bumpMap: baseWallMat.bumpMap,
      bumpScale: 0.08,
      color: tintHex,
      metalness: 0.06,
      envMapIntensity: 1.2,
    }),
    2.6,
    0.66,
    { interiorMapping: true, cellWidth, coolRatio }
  );
  return m;
}
