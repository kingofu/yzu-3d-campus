// 降雪粒子：GPU 点精灵雪幕，围绕镜头在包围盒内取模环绕（零 CPU 每帧顶点循环）。
// 支持小雪 / 中雪 / 大雪三档独立粒子密度、雪花尺寸、飘落速度与风偏；极端暴雪演练可按需覆写。
import * as THREE from 'three';
import { getSnowTier, isPeacefulNightPreset } from './config.js';

export function createSnowfallSystem(group) {
  const snowGroup = new THREE.Group();
  snowGroup.name = '降雪粒子';
  snowGroup.visible = false;
  snowGroup.userData.noMerge = true;
  group.add(snowGroup);

  const MAX_FLAKES = 2800;
  // 估算：雪幕包围盒 46m × 24m × 46m，随镜头无缝取模环绕
  const BOX_W = 46;
  const BOX_H = 24;
  const BOX_D = 46;

  const positions = new Float32Array(MAX_FLAKES * 3);
  const offsets = new Float32Array(MAX_FLAKES * 3);
  // aMeta: x 视觉直径(m) / y 下落倍速 / z 横向飘摆(m) / w 相位
  const meta = new Float32Array(MAX_FLAKES * 4);
  let s = 48271;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < MAX_FLAKES; i += 1) {
    offsets[i * 3] = (rnd() - 0.5) * BOX_W;
    offsets[i * 3 + 1] = rnd() * BOX_H;
    offsets[i * 3 + 2] = (rnd() - 0.5) * BOX_D;
    meta[i * 4] = 0.045 + rnd() * 0.055; // 估算：雪花视觉直径 4.5-10cm
    meta[i * 4 + 1] = 0.95 + rnd() * 0.7;
    meta[i * 4 + 2] = 0.25 + rnd() * 0.5;
    meta[i * 4 + 3] = rnd() * 6.283;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aOffset', new THREE.BufferAttribute(offsets, 3));
  geo.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
  geo.setDrawRange(0, MAX_FLAKES);

  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uFocusPos: { value: new THREE.Vector3() },
      uBoxSize: { value: new THREE.Vector3(BOX_W, BOX_H, BOX_D) },
      uWind: { value: new THREE.Vector3(1.1, 0, -0.45) },
      uOpacity: { value: 0.82 },
      uDpr: { value: dpr },
      uFallSpeed: { value: 2.6 },
      uSizeScale: { value: 1.0 },
    },
    vertexShader: [
      '#include <common>',
      '#include <logdepthbuf_pars_vertex>',
      'attribute vec3 aOffset;',
      'attribute vec4 aMeta;',
      'uniform float uTime;',
      'uniform vec3 uFocusPos;',
      'uniform vec3 uBoxSize;',
      'uniform vec3 uWind;',
      'uniform float uDpr;',
      'uniform float uFallSpeed;',
      'uniform float uSizeScale;',
      'varying float vSoft;',
      'void main() {',
      '  float speed = aMeta.y;',
      '  float fall = uFallSpeed * speed * uTime;',
      '  vec3 drift = vec3(',
      '    sin(uTime * 0.9 * speed + aMeta.w) * aMeta.z,',
      '    0.0,',
      '    cos(uTime * 0.7 * speed + aMeta.w * 1.37) * aMeta.z',
      '  );',
      '  vec3 moved = aOffset + uWind * (uTime * speed) + drift;',
      '  vec2 relXZ = mod(moved.xz - uFocusPos.xz + uBoxSize.xz * 0.5, uBoxSize.xz) - uBoxSize.xz * 0.5;',
      '  float relY = mod(aOffset.y - fall, uBoxSize.y) + 0.3;',
      '  vec3 worldPos = vec3(uFocusPos.x + relXZ.x, relY, uFocusPos.z + relXZ.y);',
      '  vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);',
      '  gl_Position = projectionMatrix * mvPosition;',
      '  float dist = max(1.0, -mvPosition.z);',
      '  gl_PointSize = clamp(aMeta.x * uSizeScale * 780.0 * uDpr / dist, 1.2, 28.0);',
      '  vSoft = (1.0 - smoothstep(20.0, 30.0, dist)) * smoothstep(1.0, 2.4, dist);',
      '  #include <logdepthbuf_vertex>',
      '}',
    ].join('\n'),
    fragmentShader: [
      '#include <common>',
      '#include <logdepthbuf_pars_fragment>',
      'uniform float uOpacity;',
      'varying float vSoft;',
      'void main() {',
      '  vec2 c = gl_PointCoord - 0.5;',
      '  float d = length(c) * 2.0;',
      '  float alpha = (1.0 - smoothstep(0.32, 1.0, d)) * uOpacity * vSoft;',
      '  if (alpha < 0.008) discard;',
      '  gl_FragColor = vec4(0.97, 0.985, 1.0, alpha);',
      '  #include <logdepthbuf_fragment>',
      '}',
    ].join('\n'),
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 215;
  snowGroup.add(points);

  let modeKey = 'afternoon';
  let weatherKey = 'clear';
  let quality = 'high';
  let extremeSnow = null;

  const SNOW_TIER_SPECS = {
    1: { low: 100, medium: 220, high: 380, opacity: 0.60, fallSpeed: 1.55, sizeScale: 0.72, wind: [0.55, 0, -0.22] },
    2: { low: 280, medium: 660, high: 1100, opacity: 0.78, fallSpeed: 2.55, sizeScale: 1.05, wind: [1.45, 0, -0.55] },
    3: { low: 620, medium: 1650, high: MAX_FLAKES, opacity: 0.94, fallSpeed: 3.85, sizeScale: 1.62, wind: [3.20, 0, -1.40] },
  };

  function refreshState() {
    const tier = getSnowTier(weatherKey);
    const active = tier > 0 || Boolean(extremeSnow);
    snowGroup.visible = active;
    if (!active) return;
    if (extremeSnow) {
      const count = quality === 'low' ? 520 : quality === 'medium' ? 1120 : MAX_FLAKES;
      geo.setDrawRange(0, count);
      mat.uniforms.uOpacity.value = extremeSnow.opacity ?? 0.94;
      const w = extremeSnow.wind || [6.2, 0, -2.6];
      mat.uniforms.uWind.value.set(w[0], w[1], w[2]);
      mat.uniforms.uFallSpeed.value = extremeSnow.fallSpeed ?? 4.8;
      mat.uniforms.uSizeScale.value = extremeSnow.sizeScale ?? 1.32;
      return;
    }
    const spec = SNOW_TIER_SPECS[tier] || SNOW_TIER_SPECS[2];
    const count = quality === 'low' ? spec.low : quality === 'medium' ? spec.medium : spec.high;
    geo.setDrawRange(0, count);
    const isDusk = modeKey === 'dusk';
    const isNight = modeKey === 'apocalypse' || modeKey === 'dawn' || isPeacefulNightPreset(modeKey);
    const visMul = isNight ? 0.66 : isDusk ? 0.86 : 1.0;
    mat.uniforms.uOpacity.value = spec.opacity * visMul;
    mat.uniforms.uWind.value.set(spec.wind[0] * (isDusk ? 1.15 : 1.0), spec.wind[1], spec.wind[2]);
    mat.uniforms.uFallSpeed.value = spec.fallSpeed;
    mat.uniforms.uSizeScale.value = spec.sizeScale;
  }

  return {
    setExtremeSnow(opts = null) {
      extremeSnow = opts ? { ...opts } : null;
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
      quality = tier || 'high';
      refreshState();
    },
    setWarmUpVisibility(flag) {
      snowGroup.visible = Boolean(flag);
      if (!flag) refreshState();
    },
    update(elapsed, focusPos) {
      if (!snowGroup.visible) return;
      mat.uniforms.uTime.value = elapsed;
      if (focusPos) {
        mat.uniforms.uFocusPos.value.set(focusPos.x, focusPos.y || 1.6, focusPos.z);
      }
    },
  };
}
