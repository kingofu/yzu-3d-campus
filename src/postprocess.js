// 轻量零依赖 HDR 后处理管线：双级通透 Bloom 辉光 + 电影色彩映射 + ACES Filmic。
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
  uniform vec2 uUvScale;
  uniform vec2 uUvMax;
  varying vec2 vUv;

  void main() {
    vec2 sampleUv = min(vUv * uUvScale, uUvMax);
    vec3 raw = texture2D(tDiffuse, sampleUv).rgb;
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
  uniform float uBloomStrength;
  uniform float uExposure;
  uniform float uVignette;
  uniform vec3 uGradeTint;
  uniform float uSaturation;
  uniform vec2 uUvScale;
  uniform vec2 uUvMax;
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
    vec2 sceneUv = min(vUv * uUvScale, uUvMax);
    vec3 sceneCol = texture2D(tScene, sceneUv).rgb;
    vec3 col = sceneCol;
    if (uBloomStrength > 0.001) {
      vec3 bloomTight = texture2D(tBloom, vUv).rgb;
      vec3 bloomWide = texture2D(tBloomWide, vUv).rgb;
      vec3 bloomCol = bloomTight * 0.56 + bloomWide * 0.62;
      col += bloomCol * uBloomStrength;
    }
    col *= uGradeTint;

    // 柔和电影暗角
    vec2 centered = vUv * 2.0 - 1.0;
    float distSq = dot(centered, centered);
    float vig = 1.0 - smoothstep(0.42, 1.72, distSq) * uVignette;
    col *= vig;

    col = acesFilmic(max(col * uExposure, vec3(0.0)));

    // 建筑模型微润色：饱和度由预设驱动（默认 <1 压低塑料感），暗部略带青蓝空气感，高光微暖
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(luma), col, uSaturation);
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
      setQuality() {},
      resize() {},
      warmUp() {},
      warmUpSceneOnly(scene, camera) {
        if (!scene || !camera) return;
        renderer.setRenderTarget(null);
        renderer.shadowMap.needsUpdate = true;
        renderer.render(scene, camera);
      },
      warmUpCompile(scene, camera, root) {
        if (!scene || !camera || !root) return;
        renderer.setRenderTarget(null);
        renderer.compile(root, camera, scene);
      },
      warmUpPostStep() {
        return true;
      },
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
    // 高画质从 4x 降为 2x MSAA：集显填充率瓶颈（解析/Resolve 与多重采样深度）明显缓解，观感与 4x 差异很小
    samples: Math.min(2, maxSamples),
  });

  // 中画质专用 2x MSAA 离屏缓冲（高画质同 2x，低画质无 MSAA）：降低集显 MSAA 填充开销，同时保持同一套 Linear + NoToneMapping 管线
  const midSceneTarget = new THREE.WebGLRenderTarget(1, 1, {
    type: targetType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
    samples: Math.min(2, maxSamples),
  });

  // 低画质专用无 MSAA 离屏缓冲：保持与高/中画质一致的 Linear + NoToneMapping 管线，杜绝全场景着色器重编译
  const lowSceneTarget = new THREE.WebGLRenderTarget(1, 1, {
    type: targetType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
    samples: 0,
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
      uUvScale: { value: new THREE.Vector2(1, 1) },
      uUvMax: { value: new THREE.Vector2(1, 1) },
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
      uBloomStrength: { value: 0.22 },
      uExposure: { value: 1.04 },
      uVignette: { value: 0.16 },
      uGradeTint: { value: new THREE.Color('#ffffff') },
      uSaturation: { value: 0.92 },
      uUvScale: { value: new THREE.Vector2(1, 1) },
      uUvMax: { value: new THREE.Vector2(1, 1) },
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
  let qualityTier = 'high';
  let useBloom = true;
  let blurPasses = 2;
  let useWideBloom = true;
  let baseBloomStrength = 0.22;
  let bloomQualityMul = 1.0;
  let lastW = 0;
  let lastH = 0;
  let lw = 2;
  let lh = 2;
  let bw = 2;
  let bh = 2;
  let ww = 2;
  let wh = 2;
  let exposureVal = 1.04;

  const pickSceneTarget = () => (qualityTier === 'low' ? lowSceneTarget : qualityTier === 'medium' ? midSceneTarget : sceneTarget);

  function syncTierState() {
    compositeMat.uniforms.uBloomStrength.value = useBloom ? baseBloomStrength * bloomQualityMul : 0.0;
    if (lastW < 2 || lastH < 2) return;
    if (qualityTier === 'high') {
      sceneTarget.viewport.set(0, 0, lastW, lastH);
      sceneTarget.scissor.set(0, 0, lastW, lastH);
      sceneTarget.scissorTest = false;
      brightMat.uniforms.uUvScale.value.set(1, 1);
      brightMat.uniforms.uUvMax.value.set(1, 1);
      compositeMat.uniforms.uUvScale.value.set(1, 1);
      compositeMat.uniforms.uUvMax.value.set(1, 1);
    } else if (qualityTier === 'medium') {
      const mw = Math.max(2, Math.floor(lastW * 0.80));
      const mh = Math.max(2, Math.floor(lastH * 0.80));
      midSceneTarget.viewport.set(0, 0, mw, mh);
      midSceneTarget.scissor.set(0, 0, mw, mh);
      midSceneTarget.scissorTest = mw < lastW || mh < lastH;
      const sx = mw / lastW;
      const sy = mh / lastH;
      const mx = Math.max(0, (mw - 0.5) / lastW);
      const my = Math.max(0, (mh - 0.5) / lastH);
      brightMat.uniforms.uUvScale.value.set(sx, sy);
      brightMat.uniforms.uUvMax.value.set(mx, my);
      compositeMat.uniforms.uUvScale.value.set(sx, sy);
      compositeMat.uniforms.uUvMax.value.set(mx, my);
    } else {
      sceneTarget.viewport.set(0, 0, lastW, lastH);
      sceneTarget.scissor.set(0, 0, lastW, lastH);
      sceneTarget.scissorTest = false;
      lowSceneTarget.viewport.set(0, 0, lw, lh);
      lowSceneTarget.scissor.set(0, 0, lw, lh);
      lowSceneTarget.scissorTest = false;
      brightMat.uniforms.uUvScale.value.set(1, 1);
      brightMat.uniforms.uUvMax.value.set(1, 1);
      compositeMat.uniforms.uUvScale.value.set(1, 1);
      compositeMat.uniforms.uUvMax.value.set(1, 1);
    }
  }

  function resize(cssWidth, cssHeight, dpr = 1) {
    const pw = Math.max(2, Math.floor(cssWidth * dpr));
    const ph = Math.max(2, Math.floor(cssHeight * dpr));
    if (pw === lastW && ph === lastH) return;
    lastW = pw;
    lastH = ph;
    sceneTarget.setSize(pw, ph);
    midSceneTarget.setSize(pw, ph);
    lw = Math.max(2, Math.floor(pw * 0.66));
    lh = Math.max(2, Math.floor(ph * 0.66));
    lowSceneTarget.setSize(lw, lh);
    bw = Math.max(2, Math.floor(pw / 4));
    bh = Math.max(2, Math.floor(ph / 4));
    blurTargetA.setSize(bw, bh);
    blurTargetB.setSize(bw, bh);
    ww = Math.max(2, Math.floor(pw / 8));
    wh = Math.max(2, Math.floor(ph / 8));
    blurWideA.setSize(ww, wh);
    blurWideB.setSize(ww, wh);
    syncTierState();
  }

  function setQuality(tier = 'high') {
    enabled = true;
    if (tier === 'low') {
      qualityTier = 'low';
      useBloom = false;
      blurPasses = 0;
      useWideBloom = false;
      bloomQualityMul = 0.0;
    } else if (tier === 'medium') {
      qualityTier = 'medium';
      useBloom = true;
      blurPasses = 1;
      useWideBloom = false;
      bloomQualityMul = 0.85;
    } else {
      qualityTier = 'high';
      useBloom = true;
      blurPasses = 2;
      useWideBloom = true;
      bloomQualityMul = 1.0;
    }
    syncTierState();
  }

  function setParams({
    bloomStrength = 0.22,
    bloomThreshold = 1.0,
    exposure = 1.04,
    vignette = 0.16,
    gradeTint = '#ffffff',
    saturation = 0.92,
  } = {}) {
    exposureVal = exposure;
    baseBloomStrength = bloomStrength;
    brightMat.uniforms.uThreshold.value = bloomThreshold;
    compositeMat.uniforms.uBloomStrength.value = useBloom ? baseBloomStrength * bloomQualityMul : 0.0;
    compositeMat.uniforms.uExposure.value = exposure;
    compositeMat.uniforms.uVignette.value = vignette;
    compositeMat.uniforms.uGradeTint.value.set(gradeTint);
    compositeMat.uniforms.uSaturation.value = saturation;
  }

  // 分批预热单帧：只把当前可见子集渲染进真实场景离屏缓冲（与 render() 同目标、同线性输出空间、同无色调映射状态），
  // 不执行 Bloom/合成，供 scene.js 逐帧分批触发着色器编译。
  function warmUpSceneOnly(scene, camera, { shadow = true } = {}) {
    if (lastW < 2 || lastH < 2 || !scene || !camera) return;
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevTone = renderer.toneMapping;
    const prevShadowNeeds = renderer.shadowMap.needsUpdate;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = true;
    renderer.setRenderTarget(pickSceneTarget());
    // 阴影已改为手动触发：仅在需要编译新深度程序时重绘当前可见子集的阴影贴图，
    // 避免逐批重复整套阴影渲染与撤罩前集中同步编译深度程序
    if (shadow) {
      renderer.shadowMap.needsUpdate = true;
    } else if (renderer.shadowMap.needsUpdate) {
      renderer.shadowMap.needsUpdate = false;
    }
    renderer.render(scene, camera);
    if (!shadow) renderer.shadowMap.needsUpdate = prevShadowNeeds;
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    renderer.toneMapping = prevTone;
  }

  // 仅编译材质程序、不做整场景绘制：按与 warmUpSceneOnly 相同的输出状态调用 renderer.compile，
  // 用于分批预热时快速判断一批材质是否命中已有程序缓存（命中则无需整套渲染）
  function warmUpCompile(scene, camera, root) {
    if (lastW < 2 || lastH < 2 || !scene || !camera || !root) return;
    const prevTarget = renderer.getRenderTarget();
    const prevTone = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(pickSceneTarget());
    renderer.compile(root, camera, scene);
    renderer.setRenderTarget(prevTarget);
    renderer.toneMapping = prevTone;
  }

  // 分批预热后期管线：每次只让一个后期材质（高光提取 → 模糊 → 合成）首次渲染，逐帧编译其着色器程序，
  // 避免全部后期程序挤在撤罩前的最后一次预热里同步编译；返回 true 表示后期已全部预热完毕。
  let warmPostStep = 0;
  function warmUpPostStep() {
    if (lastW < 2 || lastH < 2) return true;
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevTone = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = true;
    if (warmPostStep === 0) {
      if (useBloom) {
        quad.material = brightMat;
        brightMat.uniforms.tDiffuse.value = pickSceneTarget().texture;
        renderer.setRenderTarget(blurTargetA);
        renderer.render(fsScene, fsCam);
      }
      warmPostStep = 1;
    } else if (warmPostStep === 1) {
      if (useBloom) {
        quad.material = blurMat;
        blurMat.uniforms.tDiffuse.value = blurTargetA.texture;
        blurMat.uniforms.uDirection.value.set(1, 0);
        renderer.setRenderTarget(blurTargetB);
        renderer.render(fsScene, fsCam);
      }
      warmPostStep = 2;
    } else if (warmPostStep === 2) {
      quad.material = compositeMat;
      compositeMat.uniforms.tScene.value = pickSceneTarget().texture;
      compositeMat.uniforms.tBloom.value = blurTargetA.texture;
      compositeMat.uniforms.tBloomWide.value = blurWideA.texture;
      renderer.setRenderTarget(null);
      renderer.render(fsScene, fsCam);
      warmPostStep = 3;
    }
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    renderer.toneMapping = prevTone;
    return warmPostStep >= 3;
  }

  function warmUp(scene, camera, { compile = true } = {}) {
    if (lastW < 2 || lastH < 2) return;
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevShadowNeeds = renderer.shadowMap.needsUpdate;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = true;

    for (const rt of [sceneTarget, midSceneTarget, lowSceneTarget, blurTargetA, blurTargetB, blurWideA, blurWideB]) {
      renderer.setRenderTarget(rt);
      renderer.clear();
    }

    if (scene && camera) {
      renderer.setRenderTarget(pickSceneTarget());
      // 强制在加载遮罩下预渲染一次阴影贴图与场景（初始化 DepthTexture 供 sampler2DShadow 绑定、预编译全部深度着色器与 Water.js 反射缓冲），
      // 彻底消除低画质冷启动报错与首次切回高画质卡顿；分批预热已覆盖可见材质时可传 compile:false 跳过全量同步编译
      renderer.shadowMap.needsUpdate = true;
      if (compile) renderer.compile(scene, camera);
      renderer.render(scene, camera);
    }

    quad.material = brightMat;
    brightMat.uniforms.tDiffuse.value = pickSceneTarget().texture;
    renderer.setRenderTarget(blurTargetA);
    renderer.render(fsScene, fsCam);

    quad.material = blurMat;
    blurMat.uniforms.uTexelSize.value.set(1 / bw, 1 / bh);
    blurMat.uniforms.tDiffuse.value = blurTargetA.texture;
    blurMat.uniforms.uDirection.value.set(1.0, 0.0);
    renderer.setRenderTarget(blurTargetB);
    renderer.render(fsScene, fsCam);

    quad.material = compositeMat;
    compositeMat.uniforms.tScene.value = pickSceneTarget().texture;
    compositeMat.uniforms.tBloom.value = blurTargetA.texture;
    compositeMat.uniforms.tBloomWide.value = blurWideA.texture;
    renderer.setRenderTarget(null);
    renderer.render(fsScene, fsCam);

    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.shadowMap.needsUpdate = prevShadowNeeds;
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    syncTierState();
  }

  function render(scene, camera) {
    if (!enabled || lastW < 2 || lastH < 2) {
      renderer.toneMappingExposure = exposureVal;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }

    const prevAutoClear = renderer.autoClear;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = true;

    const activeSceneTarget = pickSceneTarget();

    // 1. 场景线性 HDR 渲染至离屏缓冲（高/中画质复用 MSAA，低画质切至 0.66x 无 MSAA）
    renderer.setRenderTarget(activeSceneTarget);
    renderer.render(scene, camera);

    let wideTex = blurTargetA.texture;
    if (useBloom) {
      // 2. 高光阈值提取（1/4 分辨率）
      quad.material = brightMat;
      brightMat.uniforms.tDiffuse.value = activeSceneTarget.texture;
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
    }

    // 5. 合并双级 Bloom（低画质跳过采样）+ 暗角 + ACES + sRGB 输出至主画布
    quad.material = compositeMat;
    compositeMat.uniforms.tScene.value = activeSceneTarget.texture;
    compositeMat.uniforms.tBloom.value = blurTargetA.texture;
    compositeMat.uniforms.tBloomWide.value = wideTex;
    renderer.setRenderTarget(null);
    renderer.render(fsScene, fsCam);

    renderer.autoClear = prevAutoClear;
  }

  function dispose() {
    sceneTarget.dispose();
    midSceneTarget.dispose();
    lowSceneTarget.dispose();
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
    setParams,
    resize,
    warmUp,
    warmUpSceneOnly,
    warmUpCompile,
    warmUpPostStep,
    render,
    dispose,
  };
}
