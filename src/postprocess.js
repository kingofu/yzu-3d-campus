// 轻量零依赖 HDR 后处理管线：双级通透 Bloom 辉光 + 鸟瞰移轴景深（Tilt-Shift）+ 电影色彩映射 + ACES Filmic。
// 仅依赖本地 vendor/three.module.js，支持 WebGL2 MSAA 离屏缓冲并在低画质或不支持半浮点时无缝回退直出。
import * as THREE from 'three';

const FULLSCREEN_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BRIGHT_PASS_FRAG = `
  uniform sampler2D tDiffuse;
  uniform float uThreshold;
  uniform float uKnee;
  varying vec2 vUv;

  void main() {
    vec3 raw = texture2D(tDiffuse, vUv).rgb;
    vec3 safeRaw = vec3(
      raw.r >= 0.0 ? raw.r : 0.0,
      raw.g >= 0.0 ? raw.g : 0.0,
      raw.b >= 0.0 ? raw.b : 0.0
    );
    vec3 col = clamp(safeRaw, vec3(0.0), vec3(9.0));
    float luma = max(dot(col, vec3(0.2126, 0.7152, 0.0722)), 0.0);
    float soft = clamp((luma - uThreshold + uKnee) / max(2.0 * uKnee, 0.0001), 0.0, 1.0);
    float contrib = max(max(luma - uThreshold, 0.0), soft * soft * uKnee);
    float scale = contrib / max(luma, 0.0001);
    gl_FragColor = vec4(col * clamp(scale, 0.0, 1.6), 1.0);
  }
`;

const BLUR_FRAG = `
  uniform sampler2D tDiffuse;
  uniform vec2 uTexelSize;
  uniform vec2 uDirection;
  varying vec2 vUv;

  void main() {
    vec2 stepUv = uTexelSize * uDirection;
    vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
    sum += texture2D(tDiffuse, vUv + stepUv * 1.384615).rgb * 0.316216;
    sum += texture2D(tDiffuse, vUv - stepUv * 1.384615).rgb * 0.316216;
    sum += texture2D(tDiffuse, vUv + stepUv * 3.230769).rgb * 0.070270;
    sum += texture2D(tDiffuse, vUv - stepUv * 3.230769).rgb * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const COMPOSITE_FRAG = `
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform sampler2D tBloomWide;
  uniform vec2 uInvRes;
  uniform float uBloomStrength;
  uniform float uExposure;
  uniform float uVignette;
  uniform float uTiltShift;
  uniform vec3 uGradeTint;
  varying vec2 vUv;

  vec3 acesFilmic(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  vec3 linearToSrgb(vec3 c) {
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }

  vec3 sampleSceneWithTiltShift(vec2 uv) {
    vec3 center = texture2D(tScene, uv).rgb;
    if (uTiltShift <= 0.004) return center;

    // 柔和微缩移轴景深：保持上方云层与远景天际线清晰可读，仅对底部近景与极上缘做轻度柔焦
    float topMask = smoothstep(0.32, 0.50, uv.y - 0.50) * 0.42;
    float botMask = smoothstep(0.24, 0.50, 0.50 - uv.y) * 0.88;
    float blurMask = max(topMask, botMask) * uTiltShift;
    if (blurMask <= 0.004) return center;

    vec2 rad = uInvRes * (blurMask * 2.8);
    vec3 acc = center * 0.22;
    acc += texture2D(tScene, uv + vec2( 1.00,  0.00) * rad).rgb * 0.105;
    acc += texture2D(tScene, uv + vec2(-1.00,  0.00) * rad).rgb * 0.105;
    acc += texture2D(tScene, uv + vec2( 0.00,  1.00) * rad).rgb * 0.105;
    acc += texture2D(tScene, uv + vec2( 0.00, -1.00) * rad).rgb * 0.105;
    acc += texture2D(tScene, uv + vec2( 0.71,  0.71) * rad * 1.35).rgb * 0.09;
    acc += texture2D(tScene, uv + vec2(-0.71,  0.71) * rad * 1.35).rgb * 0.09;
    acc += texture2D(tScene, uv + vec2( 0.71, -0.71) * rad * 1.35).rgb * 0.09;
    acc += texture2D(tScene, uv + vec2(-0.71, -0.71) * rad * 1.35).rgb * 0.09;
    return acc;
  }

  void main() {
    vec3 sceneCol = sampleSceneWithTiltShift(vUv);
    vec3 bloomTight = texture2D(tBloom, vUv).rgb;
    vec3 bloomWide = texture2D(tBloomWide, vUv).rgb;
    vec3 bloomCol = bloomTight * 0.56 + bloomWide * 0.62;
    vec3 col = (sceneCol + bloomCol * uBloomStrength) * uGradeTint;

    // 柔和电影暗角
    vec2 centered = vUv * 2.0 - 1.0;
    float distSq = dot(centered, centered);
    float vig = 1.0 - smoothstep(0.42, 1.72, distSq) * uVignette;
    col *= vig;

    col = acesFilmic(max(col * uExposure, vec3(0.0)));

    // 建筑模型微润色：轻度拉升自然通透度，暗部略带青蓝空气感，高光微暖
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(luma), col, 1.07);
    col = clamp(col, 0.0, 1.0);

    gl_FragColor = vec4(linearToSrgb(col), 1.0);
  }
`;

function createFullscreenTriangle() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)
  );
  geo.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)
  );
  return geo;
}

export function createPostProcessor(renderer) {
  const gl = renderer.getContext?.();
  const hasColorBufferFloat = Boolean(gl?.getExtension?.('EXT_color_buffer_float'));
  const hasColorBufferHalfFloat = Boolean(gl?.getExtension?.('EXT_color_buffer_half_float'));
  const canHalfFloat = hasColorBufferFloat || hasColorBufferHalfFloat;
  const supported = Boolean(canHalfFloat);

  if (!supported) {
    return {
      supported: false,
      setEnabled() {},
      setParams() {},
      setTiltShift() {},
      setQuality() {},
      resize() {},
      render(scene, camera) {
        renderer.render(scene, camera);
      },
      dispose() {},
    };
  }

  const maxSamples = hasColorBufferFloat ? Math.min(4, renderer.capabilities?.maxSamples || 0) : 0;
  const targetType = THREE.HalfFloatType;

  const sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
    type: targetType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
    samples: maxSamples,
  });

  const bloomOpts = {
    type: targetType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  };
  const blurTargetA = new THREE.WebGLRenderTarget(1, 1, bloomOpts);
  const blurTargetB = new THREE.WebGLRenderTarget(1, 1, bloomOpts);
  const blurWideA = new THREE.WebGLRenderTarget(1, 1, bloomOpts);
  const blurWideB = new THREE.WebGLRenderTarget(1, 1, bloomOpts);

  const fsGeo = createFullscreenTriangle();
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const brightMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uThreshold: { value: 1.0 },
      uKnee: { value: 0.35 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BRIGHT_PASS_FRAG,
    depthTest: false,
    depthWrite: false,
  });

  const blurMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / 256, 1 / 256) },
      uDirection: { value: new THREE.Vector2(1, 0) },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BLUR_FRAG,
    depthTest: false,
    depthWrite: false,
  });

  const compositeMat = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null },
      tBloom: { value: null },
      tBloomWide: { value: null },
      uInvRes: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
      uBloomStrength: { value: 0.22 },
      uExposure: { value: 1.04 },
      uVignette: { value: 0.16 },
      uTiltShift: { value: 0.0 },
      uGradeTint: { value: new THREE.Color('#ffffff') },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: COMPOSITE_FRAG,
    depthTest: false,
    depthWrite: false,
  });

  const quad = new THREE.Mesh(fsGeo, brightMat);
  quad.frustumCulled = false;
  const fsScene = new THREE.Scene();
  fsScene.add(quad);

  let enabled = true;
  let blurPasses = 2;
  let useWideBloom = true;
  let lastW = 0;
  let lastH = 0;
  let bw = 2;
  let bh = 2;
  let ww = 2;
  let wh = 2;
  let exposureVal = 1.04;

  function resize(cssWidth, cssHeight, dpr = 1) {
    const pw = Math.max(2, Math.floor(cssWidth * dpr));
    const ph = Math.max(2, Math.floor(cssHeight * dpr));
    if (pw === lastW && ph === lastH) return;
    lastW = pw;
    lastH = ph;
    sceneTarget.setSize(pw, ph);
    compositeMat.uniforms.uInvRes.value.set(1 / pw, 1 / ph);
    bw = Math.max(2, Math.floor(pw / 4));
    bh = Math.max(2, Math.floor(ph / 4));
    blurTargetA.setSize(bw, bh);
    blurTargetB.setSize(bw, bh);
    ww = Math.max(2, Math.floor(pw / 8));
    wh = Math.max(2, Math.floor(ph / 8));
    blurWideA.setSize(ww, wh);
    blurWideB.setSize(ww, wh);
  }

  function setQuality(tier = 'high') {
    if (tier === 'low') {
      enabled = false;
      blurPasses = 1;
      useWideBloom = false;
    } else if (tier === 'medium') {
      enabled = true;
      blurPasses = 1;
      useWideBloom = false;
    } else {
      enabled = true;
      blurPasses = 2;
      useWideBloom = true;
    }
  }

  function setTiltShift(strength = 0) {
    compositeMat.uniforms.uTiltShift.value = Math.max(0, Math.min(1, Number(strength) || 0));
  }

  function setParams({
    bloomStrength = 0.22,
    bloomThreshold = 1.0,
    exposure = 1.04,
    vignette = 0.16,
    tiltShift = undefined,
    gradeTint = '#ffffff',
  } = {}) {
    exposureVal = exposure;
    brightMat.uniforms.uThreshold.value = bloomThreshold;
    compositeMat.uniforms.uBloomStrength.value = bloomStrength;
    compositeMat.uniforms.uExposure.value = exposure;
    compositeMat.uniforms.uVignette.value = vignette;
    if (tiltShift !== undefined) setTiltShift(tiltShift);
    compositeMat.uniforms.uGradeTint.value.set(gradeTint);
  }

  function render(scene, camera) {
    if (!enabled || lastW < 2 || lastH < 2) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = exposureVal;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }

    const prevToneMapping = renderer.toneMapping;
    const prevAutoClear = renderer.autoClear;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = true;

    // 1. 场景线性 HDR 渲染至 MSAA 缓冲
    renderer.setRenderTarget(sceneTarget);
    renderer.render(scene, camera);

    // 2. 高光阈值提取（1/4 分辨率）
    quad.material = brightMat;
    brightMat.uniforms.tDiffuse.value = sceneTarget.texture;
    renderer.setRenderTarget(blurTargetA);
    renderer.render(fsScene, fsCam);

    // 3. 近场可分离高斯模糊（1/4 分辨率）
    quad.material = blurMat;
    blurMat.uniforms.uTexelSize.value.set(1 / bw, 1 / bh);
    for (let i = 0; i < blurPasses; i += 1) {
      const spread = i === 0 ? 1.0 : 1.65;
      blurMat.uniforms.tDiffuse.value = blurTargetA.texture;
      blurMat.uniforms.uDirection.value.set(spread, 0);
      renderer.setRenderTarget(blurTargetB);
      renderer.render(fsScene, fsCam);

      blurMat.uniforms.tDiffuse.value = blurTargetB.texture;
      blurMat.uniforms.uDirection.value.set(0, spread);
      renderer.setRenderTarget(blurTargetA);
      renderer.render(fsScene, fsCam);
    }

    // 4. 宽域柔光金字塔（1/8 分辨率，高画质启用）
    let wideTex = blurTargetA.texture;
    if (useWideBloom) {
      blurMat.uniforms.uTexelSize.value.set(1 / ww, 1 / wh);
      blurMat.uniforms.tDiffuse.value = blurTargetA.texture;
      blurMat.uniforms.uDirection.value.set(1.35, 0);
      renderer.setRenderTarget(blurWideB);
      renderer.render(fsScene, fsCam);

      blurMat.uniforms.tDiffuse.value = blurWideB.texture;
      blurMat.uniforms.uDirection.value.set(0, 1.35);
      renderer.setRenderTarget(blurWideA);
      renderer.render(fsScene, fsCam);

      blurMat.uniforms.tDiffuse.value = blurWideA.texture;
      blurMat.uniforms.uDirection.value.set(2.1, 0);
      renderer.setRenderTarget(blurWideB);
      renderer.render(fsScene, fsCam);

      blurMat.uniforms.tDiffuse.value = blurWideB.texture;
      blurMat.uniforms.uDirection.value.set(0, 2.1);
      renderer.setRenderTarget(blurWideA);
      renderer.render(fsScene, fsCam);
      wideTex = blurWideA.texture;
    }

    // 5. 合并双级 Bloom + 移轴景深 + 暗角 + ACES + sRGB 输出至主画布
    quad.material = compositeMat;
    compositeMat.uniforms.tScene.value = sceneTarget.texture;
    compositeMat.uniforms.tBloom.value = blurTargetA.texture;
    compositeMat.uniforms.tBloomWide.value = wideTex;
    renderer.setRenderTarget(null);
    renderer.render(fsScene, fsCam);

    renderer.toneMapping = prevToneMapping;
    renderer.autoClear = prevAutoClear;
  }

  function dispose() {
    sceneTarget.dispose();
    blurTargetA.dispose();
    blurTargetB.dispose();
    blurWideA.dispose();
    blurWideB.dispose();
    fsGeo.dispose();
    brightMat.dispose();
    blurMat.dispose();
    compositeMat.dispose();
  }

  return {
    supported: true,
    setEnabled(flag) {
      enabled = Boolean(flag);
    },
    setQuality,
    setTiltShift,
    setParams,
    resize,
    render,
    dispose,
  };
}
