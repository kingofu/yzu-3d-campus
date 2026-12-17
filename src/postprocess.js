// 轻量零依赖 HDR 后处理管线：选择性 Bloom 辉光 + 电影暗角 + 色彩倾向 + ACES Filmic 色调映射。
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
    vec3 col = min(texture2D(tDiffuse, vUv).rgb, vec3(8.0));
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float soft = clamp((luma - uThreshold + uKnee) / max(2.0 * uKnee, 0.0001), 0.0, 1.0);
    float contrib = max(luma - uThreshold, 0.0) + soft * soft * uKnee;
    float scale = contrib / max(luma, 0.0001);
    gl_FragColor = vec4(col * clamp(scale, 0.0, 1.5), 1.0);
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
  uniform float uBloomStrength;
  uniform float uExposure;
  uniform float uVignette;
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

  void main() {
    vec3 sceneCol = texture2D(tScene, vUv).rgb;
    vec3 bloomCol = texture2D(tBloom, vUv).rgb;
    vec3 col = (sceneCol + bloomCol * uBloomStrength) * uGradeTint;

    // 柔和电影暗角（夜间潜行与末日压迫感增强，日间极轻微）
    vec2 centered = vUv * 2.0 - 1.0;
    float distSq = dot(centered, centered);
    float vig = 1.0 - smoothstep(0.38, 1.68, distSq) * uVignette;
    col *= vig;

    col = acesFilmic(max(col * uExposure, vec3(0.0)));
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
  const isWebGL2 = Boolean(renderer.capabilities?.isWebGL2);
  const canHalfFloat = isWebGL2
    || renderer.extensions?.has?.('EXT_color_buffer_half_float')
    || renderer.extensions?.has?.('EXT_color_buffer_float');
  const supported = Boolean(canHalfFloat);

  if (!supported) {
    return {
      supported: false,
      setEnabled() {},
      setParams() {},
      setQuality() {},
      resize() {},
      render(scene, camera) {
        renderer.render(scene, camera);
      },
      dispose() {},
    };
  }

  const maxSamples = isWebGL2 ? Math.min(4, renderer.capabilities?.maxSamples || 0) : 0;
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
      uBloomStrength: { value: 0.22 },
      uExposure: { value: 1.04 },
      uVignette: { value: 0.16 },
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
  let lastW = 0;
  let lastH = 0;
  let exposureVal = 1.04;

  function resize(cssWidth, cssHeight, dpr = 1) {
    const pw = Math.max(2, Math.floor(cssWidth * dpr));
    const ph = Math.max(2, Math.floor(cssHeight * dpr));
    if (pw === lastW && ph === lastH) return;
    lastW = pw;
    lastH = ph;
    sceneTarget.setSize(pw, ph);
    const bw = Math.max(2, Math.floor(pw / 4));
    const bh = Math.max(2, Math.floor(ph / 4));
    blurTargetA.setSize(bw, bh);
    blurTargetB.setSize(bw, bh);
    blurMat.uniforms.uTexelSize.value.set(1 / bw, 1 / bh);
  }

  function setQuality(tier = 'high') {
    if (tier === 'low') {
      enabled = false;
      blurPasses = 1;
    } else if (tier === 'medium') {
      enabled = true;
      blurPasses = 1;
    } else {
      enabled = true;
      blurPasses = 2;
    }
  }

  function setParams({
    bloomStrength = 0.22,
    bloomThreshold = 1.0,
    exposure = 1.04,
    vignette = 0.16,
    gradeTint = '#ffffff',
  } = {}) {
    exposureVal = exposure;
    brightMat.uniforms.uThreshold.value = bloomThreshold;
    compositeMat.uniforms.uBloomStrength.value = bloomStrength;
    compositeMat.uniforms.uExposure.value = exposure;
    compositeMat.uniforms.uVignette.value = vignette;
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

    // 3. 可分离高斯模糊（1~2 轮）
    quad.material = blurMat;
    for (let i = 0; i < blurPasses; i += 1) {
      const spread = i === 0 ? 1.0 : 1.75;
      blurMat.uniforms.tDiffuse.value = blurTargetA.texture;
      blurMat.uniforms.uDirection.value.set(spread, 0);
      renderer.setRenderTarget(blurTargetB);
      renderer.render(fsScene, fsCam);

      blurMat.uniforms.tDiffuse.value = blurTargetB.texture;
      blurMat.uniforms.uDirection.value.set(0, spread);
      renderer.setRenderTarget(blurTargetA);
      renderer.render(fsScene, fsCam);
    }

    // 4. 合并 Bloom + 暗角 + ACES + sRGB 输出至主画布
    quad.material = compositeMat;
    compositeMat.uniforms.tScene.value = sceneTarget.texture;
    compositeMat.uniforms.tBloom.value = blurTargetA.texture;
    renderer.setRenderTarget(null);
    renderer.render(fsScene, fsCam);

    renderer.toneMapping = prevToneMapping;
    renderer.autoClear = prevAutoClear;
  }

  function dispose() {
    sceneTarget.dispose();
    blurTargetA.dispose();
    blurTargetB.dispose();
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
    setParams,
    resize,
    render,
    dispose,
  };
}
