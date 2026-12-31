/**
 * Unified GLTFLoader factory and shared Blender PBR material slot binding.
 *
 * Blender-exported GLBs reference named shared material slots (e.g. `shared_red_brick`,
 * `shared_glass`). At runtime those slots resolve to cached campus PBR materials
 * (Diffuse + Normal + ARM roughness/AO) so exported models embed zero duplicate
 * textures and automatically inherit the existing snow / ground-contact AO shader
 * enhancements. Optional Cycles dual-UV bakes (`TEXCOORD_1`) are layered on top as
 * a dedicated AO/weathering shader pass.
 */

import * as THREE from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/libs/meshopt_decoder.module.js';
import { loadStaticPbrTexture, getRoofPBRMaps, getBronzeTexture, getBronzeBumpMap, getBronzeRoughnessMap, getGraniteTexture, getReflectiveWindowTexture } from './textures.js';
import { applyRoofSnow, applyGroundContactAO, getCachedSolidMat, getCachedTileRoofMat } from './hero-helpers.js';

/** Canonical shared material slot names used by Blender exports. */
export const SHARED_BLENDER_SLOTS = Object.freeze([
  'shared_red_brick',
  'shared_grey_brick',
  'shared_plaster',
  'shared_plaster_warm',
  'shared_granite',
  'shared_granite_warm',
  'shared_granite_trim',
  'shared_granite_dark',
  'shared_granite_red',
  'shared_paving',
  'shared_asphalt',
  'shared_roof_clay',
  'shared_roof_grey',
  'shared_bronze',
  'shared_glass',
  'shared_white_trim',
  'shared_dark_wood',
  'shared_dark_metal',
]);

const slotCache = new Map();
const bakeTexCache = new Map();

/** Creates a GLTFLoader wired with the local Meshopt decoder. */
export function createCampusGltfLoader() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

/**
 * Loads (and caches by URL) a Cycles dual-UV bake texture bound to `TEXCOORD_1`.
 * Resolves to `null` on failure.
 */
export async function loadCyclesBakeTexture(url) {
  if (!url) return null;
  if (bakeTexCache.has(url)) return bakeTexCache.get(url);

  const promise = (async () => {
    try {
      const tex = await new THREE.TextureLoader().loadAsync(url);
      tex.flipY = false;
      tex.channel = 1;
      tex.colorSpace = THREE.NoColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.anisotropy = 4;
      tex.userData = { shared: true };
      return tex;
    } catch (err) {
      bakeTexCache.delete(url);
      console.warn(`[gltf-loader] Failed to load Cycles bake texture "${url}"`, err);
      return null;
    }
  })();

  bakeTexCache.set(url, promise);
  return promise;
}

/**
 * Clones `baseMat` and layers a Cycles dual-UV bake shader patch on top.
 * The bake texture packs directional AO (R), weathering (G) and edge lift (B).
 */
export function applyCyclesBakeShader(baseMat, bakeTex) {
  if (!baseMat || !bakeTex) return baseMat;

  const mat = baseMat.clone();
  mat.userData = { ...(baseMat.userData || {}), shared: true };

  mat.aoMap = bakeTex;
  mat.aoMapIntensity = 0.72;

  const prevCompile = baseMat.onBeforeCompile;
  const prevKeyFn = baseMat.customProgramCacheKey;

  mat.customProgramCacheKey = () =>
    `${typeof prevKeyFn === 'function' ? prevKeyFn.call(mat) : 'std'}|yzu_cycles_bake_v1`;

  mat.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') prevCompile.call(mat, shader, renderer);

    // Prevent double-darkening at the ground contact foot.
    if (shader.uniforms?.uAoMinFactor) {
      shader.uniforms.uAoMinFactor.value = Math.max(shader.uniforms.uAoMinFactor.value, 0.92);
    }

    if (shader.fragmentShader) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
#ifdef USE_AOMAP
  vec3 yzuBake = texture2D( aoMap, vAoMapUv ).rgb;
  float yzuDirAo = mix( 0.70, 1.04, smoothstep( 0.16, 0.92, yzuBake.r ) );
  float yzuWeath = mix( 0.72, 1.06, smoothstep( 0.36, 0.96, yzuBake.g ) );
  vec3 yzuWeathTint = mix( vec3( 0.91, 0.90, 0.87 ), vec3( 1.01, 1.00, 0.99 ), yzuBake.g );
  float yzuEdgeLift = 1.0 + max( 0.0, yzuBake.b - 0.56 ) * 0.24;
  diffuseColor.rgb *= yzuDirAo * yzuWeath * yzuWeathTint * yzuEdgeLift;
#endif`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
#ifdef USE_AOMAP
  float yzuBakeB = texture2D( aoMap, vAoMapUv ).b;
  roughnessFactor = clamp( roughnessFactor + ( 0.50 - yzuBakeB ) * 0.32, 0.08, 0.98 );
#endif`
      );
    }
  };

  return mat;
}

function normalizeSlotName(slotName) {
  if (typeof slotName !== 'string') return '';
  return slotName.trim().toLowerCase().replace(/\.\d+$/, '');
}

function markShared(mat) {
  if (!mat) return null;
  if (!mat.userData) mat.userData = {};
  mat.userData.shared = true;
  return mat;
}

/** Builds a full CC0 Poly Haven PBR material (Diffuse + Normal + ARM roughness/AO). */
function createPbrMat(
  key,
  baseName,
  {
    roughness = 1.0,
    metalness = 0.04,
    color = '#ffffff',
    repeatX = 2,
    repeatY = 2,
    normalScale = 0.72,
    aoIntensity = 0.60,
    envMapIntensity = null,
  } = {}
) {
  const map = loadStaticPbrTexture(`./assets/textures/pbr/${baseName}_diff.webp`, {
    repeatX,
    repeatY,
    srgb: true,
  });
  const normalMap = loadStaticPbrTexture(`./assets/textures/pbr/${baseName}_nor.webp`, {
    repeatX,
    repeatY,
    srgb: false,
  });
  const armTex = loadStaticPbrTexture(`./assets/textures/pbr/${baseName}_arm.webp`, {
    repeatX,
    repeatY,
    srgb: false,
  });
  if (armTex) armTex.channel = 0;

  const params = {
    name: key,
    color,
    map,
    normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: armTex,
    aoMap: armTex,
    aoMapIntensity: aoIntensity,
    roughness,
    metalness,
  };
  if (envMapIntensity != null) params.envMapIntensity = envMapIntensity;

  return new THREE.MeshStandardMaterial(params);
}

function buildSharedMaterial(key) {
  switch (key) {
    case 'shared_red_brick': {
      const mat = createPbrMat(key, 'red_brick', {
        roughness: 1.25,
        metalness: 0.04,
        normalScale: 0.85,
        aoIntensity: 0.65,
      });
      return markShared(applyGroundContactAO(mat, 2.6, 0.68) || mat);
    }
    case 'shared_grey_brick': {
      const mat = createPbrMat(key, 'grey_brick', {
        roughness: 1.0,
        metalness: 0.04,
        normalScale: 0.85,
        aoIntensity: 0.65,
      });
      return markShared(applyGroundContactAO(mat, 2.6, 0.68) || mat);
    }
    case 'shared_plaster': {
      const mat = createPbrMat(key, 'plaster', {
        roughness: 0.98,
        metalness: 0.03,
        normalScale: 0.65,
        aoIntensity: 0.55,
      });
      return markShared(applyGroundContactAO(mat, 2.6, 0.68) || mat);
    }
    case 'shared_plaster_warm': {
      const mat = createPbrMat(key, 'plaster', {
        color: '#dcc7b0',
        roughness: 0.98,
        metalness: 0.03,
        normalScale: 0.65,
        aoIntensity: 0.55,
      });
      return markShared(applyGroundContactAO(mat, 2.6, 0.68) || mat);
    }
    case 'shared_granite':
      return markShared(
        createPbrMat(key, 'granite', {
          repeatX: 1,
          repeatY: 1,
          roughness: 0.88,
          metalness: 0.05,
          normalScale: 0.52,
          aoIntensity: 0.55,
        })
      );
    case 'shared_granite_warm':
      return markShared(
        createPbrMat(key, 'granite', {
          color: '#e2d7c5',
          repeatX: 1,
          repeatY: 1,
          roughness: 0.86,
          metalness: 0.05,
          normalScale: 0.48,
          aoIntensity: 0.52,
        })
      );
    case 'shared_granite_trim':
      return markShared(
        createPbrMat(key, 'granite', {
          color: '#d8d0c4',
          repeatX: 1,
          repeatY: 1,
          roughness: 0.90,
          metalness: 0.04,
          normalScale: 0.52,
          aoIntensity: 0.55,
        })
      );
    case 'shared_granite_dark':
      return markShared(
        createPbrMat(key, 'granite', {
          color: '#484d54',
          repeatX: 1,
          repeatY: 1,
          roughness: 0.24,
          metalness: 0.14,
          normalScale: 0.26,
          aoIntensity: 0.45,
          envMapIntensity: 1.60,
        })
      );
    case 'shared_granite_red': {
      const normalMap = loadStaticPbrTexture('./assets/textures/pbr/granite_nor.webp', {
        repeatX: 1,
        repeatY: 1,
        srgb: false,
      });
      const mat = new THREE.MeshStandardMaterial({
        name: key,
        color: '#a8645a',
        map: getGraniteTexture('red'),
        normalMap,
        normalScale: new THREE.Vector2(0.24, 0.24),
        roughness: 0.22,
        metalness: 0.12,
        envMapIntensity: 1.65,
      });
      return markShared(mat);
    }
    case 'shared_paving':
      return markShared(
        createPbrMat(key, 'paving', {
          roughness: 1.0,
          metalness: 0.02,
          normalScale: 0.75,
          aoIntensity: 0.65,
        })
      );
    case 'shared_asphalt':
      return markShared(
        createPbrMat(key, 'asphalt', {
          roughness: 1.0,
          metalness: 0.02,
          normalScale: 0.72,
          aoIntensity: 0.55,
        })
      );
    case 'shared_roof_clay': {
      const mat = createPbrMat(key, 'roof_clay', {
        repeatX: 2,
        repeatY: 2,
        roughness: 0.95,
        metalness: 0.04,
        normalScale: 0.88,
        aoIntensity: 0.62,
      });
      return markShared(applyRoofSnow(mat, { minUp: 0.44, maxUp: 0.82, strength: 0.95 }) || mat);
    }
    case 'shared_roof_grey': {
      const mat = createPbrMat(key, 'roof_grey', {
        repeatX: 2,
        repeatY: 2,
        roughness: 0.94,
        metalness: 0.04,
        normalScale: 0.86,
        aoIntensity: 0.62,
      });
      return markShared(applyRoofSnow(mat, { minUp: 0.44, maxUp: 0.82, strength: 0.95 }) || mat);
    }
    case 'shared_bronze': {
      const mat = new THREE.MeshStandardMaterial({
        name: key,
        map: getBronzeTexture('weathered'),
        bumpMap: getBronzeBumpMap(),
        bumpScale: 0.04,
        roughnessMap: getBronzeRoughnessMap(),
        roughness: 0.52,
        metalness: 0.26, // must stay <= 0.28 per project rule
        emissive: '#2c2218',
        emissiveIntensity: 0.14,
      });
      return markShared(applyRoofSnow(mat, { minUp: 0.52, maxUp: 0.85, strength: 0.72 }) || mat);
    }
    case 'shared_glass': {
      const mat = new THREE.MeshStandardMaterial({
        name: key,
        map: getReflectiveWindowTexture(),
        roughness: 0.16,
        metalness: 0.22,
        envMapIntensity: 1.45,
      });
      return markShared(mat);
    }
    case 'shared_white_trim':
      return markShared(
        createPbrMat(key, 'white_trim', {
          roughness: 0.95,
          metalness: 0.03,
          normalScale: 0.58,
          aoIntensity: 0.55,
        })
      );
    case 'shared_dark_wood':
      return markShared(
        createPbrMat(key, 'dark_wood', {
          roughness: 1.22,
          metalness: 0.04,
          normalScale: 0.82,
          aoIntensity: 0.62,
        })
      );
    case 'shared_dark_metal':
      return markShared(
        createPbrMat(key, 'dark_metal', {
          roughness: 0.62,
          metalness: 0.56,
          normalScale: 0.36,
          aoIntensity: 0.50,
          envMapIntensity: 1.25,
        })
      );
    default:
      return null;
  }
}

/**
 * Lazily resolves a shared Blender material slot to a cached MeshStandardMaterial.
 * Returns null for unknown slot names.
 */
export function getSharedBlenderMaterial(slotName) {
  const key = normalizeSlotName(slotName);
  if (!key) return null;
  if (slotCache.has(key)) return slotCache.get(key);
  if (!SHARED_BLENDER_SLOTS.includes(key)) return null;
  const mat = buildSharedMaterial(key);
  if (mat) {
    markShared(mat);
    slotCache.set(key, mat);
  }
  return mat || null;
}

function resolveSharedMaterial(mat, overrideMap) {
  if (!mat || typeof mat.name !== 'string') return null;
  const override = overrideMap ? overrideMap[mat.name] : undefined;
  if (override != null) {
    if (typeof override === 'string') {
      const key = normalizeSlotName(override);
      const shared = getSharedBlenderMaterial(key);
      return shared ? { material: shared, slotKey: key } : null;
    }
    if (override.isMaterial) {
      return { material: override, slotKey: normalizeSlotName(override.name || mat.name) };
    }
    return null;
  }
  const key = normalizeSlotName(mat.name);
  const shared = getSharedBlenderMaterial(key);
  return shared ? { material: shared, slotKey: key } : null;
}

function isBakeExcludedMaterial(mat) {
  const name = normalizeSlotName(mat?.name);
  return name.includes('glass') || name.includes('light') || name.includes('globe');
}

/**
 * Traverses `root` and swaps Blender placeholder materials for shared campus materials.
 * Handles both single and multi-material meshes, disposes replaced temporary materials,
 * and returns the replacement count plus unique normalized slot names. When `bakeTex`
 * is supplied, meshes carrying a UV1 channel receive a deduplicated Cycles bake shader
 * material variant (except glass/light/globe materials).
 */
export function bindSharedBlenderMaterials(root, { overrideMap = null, bakeTex = null } = {}) {
  let replacedCount = 0;
  const slotNames = new Set();

  if (!root || typeof root.traverse !== 'function') {
    return { replacedCount, slotNames: [] };
  }

  const bindOne = (mesh, index) => {
    const oldMat = index === -1 ? mesh.material : mesh.material[index];
    if (!oldMat) return;
    const resolved = resolveSharedMaterial(oldMat, overrideMap);
    if (!resolved || resolved.material === oldMat) return;

    if (index === -1) mesh.material = resolved.material;
    else mesh.material[index] = resolved.material;

    const wasShared = Boolean(oldMat.userData && oldMat.userData.shared);
    if (!wasShared && typeof oldMat.dispose === 'function') oldMat.dispose();

    replacedCount += 1;
    if (resolved.slotKey) slotNames.add(resolved.slotKey);
  };

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    if (Array.isArray(obj.material)) {
      for (let i = 0; i < obj.material.length; i += 1) bindOne(obj, i);
    } else {
      bindOne(obj, -1);
    }
  });

  if (bakeTex) {
    const bakedMatMap = new Map();

    const bakeOne = (mesh, index) => {
      const curMat = index === -1 ? mesh.material : mesh.material[index];
      if (!curMat || isBakeExcludedMaterial(curMat)) return;

      let baked = bakedMatMap.get(curMat);
      if (!baked) {
        baked = applyCyclesBakeShader(curMat, bakeTex);
        bakedMatMap.set(curMat, baked);
      }

      if (index === -1) mesh.material = baked;
      else mesh.material[index] = baked;
    };

    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      if (!obj.geometry?.attributes?.uv1) return;
      if (Array.isArray(obj.material)) {
        for (let i = 0; i < obj.material.length; i += 1) bakeOne(obj, i);
      } else {
        bakeOne(obj, -1);
      }
    });
  }

  return { replacedCount, slotNames: [...slotNames] };
}
