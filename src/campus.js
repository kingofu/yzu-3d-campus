// 校园装配模块：组合建筑、环境与精巧不遮挡的中文地标悬浮铭牌。
import * as THREE from 'three';
import { CATEGORY_META, isPeacefulLitPreset, isPeacefulNightPreset } from './config.js';
import { bindCollapsibleAttachments, buildBuildings, loadCampusHeroBuilders } from './buildings.js';
import { pruneB9RooftopEnvClashes } from './arch-lego-place.js';
import { preloadCampusBlenderPack } from './blender-models.js';
import { buildEnvironment } from './environment.js';
import { createCampusLife } from './life.js';
import { mergeStaticMeshes } from './static-merge.js';
import { createCampusAssets } from './campus-assets.js';
import { yieldFrame } from './frame-yield.js';
import { GLOBAL_SIGN_NIGHT_UNIFORM } from './hero-helpers.js';
import { clearExtraSolids, takeExtraSolids } from './extra-solids.js';

function drawPill(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// 创建清爽精致的胶囊铭牌（自适应长建筑名留白，避免首尾汉字贴边裁切）
// 选中态：深色胶囊底上将文字重绘为高对比高亮色（#ffd56b），不再叠加 3D 描边/蒙版
function createPillLabel(text, accentColor, position, priority = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const fontSize = text.length >= 10 ? 29 : text.length >= 8 ? 31 : 34;
  const font = `600 ${fontSize}px "Microsoft YaHei", "PingFang SC", sans-serif`;

  function paint(active) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(12, 22, 30, 0.92)';
    drawPill(ctx, 10, 12, 492, 72, 36);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // 左侧分类小圆点
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(48, 48, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = font;
    ctx.fillStyle = active ? '#ffd56b' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 270, 49, 396);
  }
  paint(false);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  // 估算：标签牌宽度约 17.5–28 米，依字数平滑扩展。
  const baseWidth = Math.max(17.5, Math.min(28, text.length * 2.4 + 10.2));
  const baseHeight = baseWidth * (96 / 512);
  sprite.scale.set(baseWidth, baseHeight, 1);
  sprite.position.copy(position);
  sprite.renderOrder = 220;
  sprite.userData.priority = priority;
  sprite.userData.baseWidth = baseWidth;
  sprite.userData.baseHeight = baseHeight;
  sprite.userData.labelActive = false;
  sprite.userData.setLabelActive = (active) => {
    if (sprite.userData.labelActive === active) return;
    sprite.userData.labelActive = active;
    paint(active);
    texture.needsUpdate = true;
  };
  return sprite;
}

export async function createCampus(scene, data, bounds, onProgress = null, options = {}) {
  const campus = new THREE.Group();
  campus.name = `扬州大学${data.元信息?.校区名称 || ''}`;
  scene.add(campus);

  const nextFrame = yieldFrame;
  const campusId = data.元信息?.校区id || '';
  const [heroBuilders] = await Promise.all([
    loadCampusHeroBuilders(campusId),
    preloadCampusBlenderPack(campusId).catch(() => 0),
  ]);
  onProgress?.('正在搭建校园建筑…');
  await nextFrame();
  // 清空上一个校区建模期登记的补充碰撞（门廊台阶 / 围墙 / 护栏 / 看台 / 围网 / 景墙）
  clearExtraSolids();
  const {
    buildingsGroup,
    pickables,
    facadeMaterials,
    nightLightMats,
    nightLightHalos,
    nightPointLights,
    dormLitMeshes,
    buildingRecords,
    collapsibleBuildings,
    setHover,
  } = await buildBuildings(campus, data, heroBuilders);
  onProgress?.('正在布置园林与水景…');
  await nextFrame();
  const env = await buildEnvironment(campus, data, bounds, pickables);
  // Batch 9：环境组屋顶天线/航空障碍灯/高杆灯生成后，对天窗与水箱做后置精确 SAT 净空清扫再合批
  pruneB9RooftopEnvClashes(buildingsGroup, env.envGroup);
  onProgress?.('正在整理静态景观…');
  await nextFrame();
  // 静态装饰件空间分块合批（全画质生效）：建筑群与环境景观各按材质+120m 分块合并，压低主画面/阴影/倒影三遍场景的 Draw Call
  const mergeStats = await mergeStaticMeshes(buildingsGroup);
  bindCollapsibleAttachments(buildingsGroup, collapsibleBuildings);
  const envMergeStats = await mergeStaticMeshes(env.envGroup);
  // 为平面水面反射开启 Layer 1：仅反射建筑、桥梁、乔木、围墙与地形，自动跳过路人/街景道具/小灌木/草簇
  const enableReflectLayer = (root) => {
    if (!root) return;
    root.traverse((obj) => {
      if (obj.userData?.skipWaterReflection) return;
      if (obj.isMesh || obj.isInstancedMesh) obj.layers.enable(1);
    });
  };
  enableReflectLayer(buildingsGroup);
  enableReflectLayer(env.envGroup);
  await nextFrame();
  onProgress?.('正在唤醒萌猫与路人…');
  await nextFrame();
  const life = await createCampusLife(campus, data, pickables, bounds, env.bridges, { ...options, extraSolids: takeExtraSolids() });
  await nextFrame();
  // 第一批低模资产：近景电瓶车 + 街景道具（CC0，顶点色合批）+ 远景电瓶车 + 程序化淡水鱼（贴水面）
  onProgress?.('正在摆放低模街景与游鱼…');
  await nextFrame();
  const assets = await createCampusAssets({ campus, data, bounds, life, pickables, onProgress });
  // 街景道具落位完成后再登记显眼物体碰撞，保持既有道具/电瓶车布局不被重排；
  // 路灯/石球/条石凳随画质与深夜熄灯数量同步，宣传栏/廊架始终登记
  life.setSolidCircles?.('street', env.getSolidCircles?.() || []);
  env.setSolidCircleSink?.((circles) => life.setSolidCircles?.('street', circles));
  await nextFrame();

  // 分层中文标签组：严格由 JSON 的 核心地标: true 驱动
  const labelGroup = new THREE.Group();
  labelGroup.name = '中文铭牌';
  campus.add(labelGroup);

  const labels = [];
  const labelByName = new Map();
  const addedNames = new Set();
  for (const mesh of pickables) {
    const meta = mesh.userData.pickMeta;
    if (!meta || !meta.name || addedNames.has(meta.name) || !meta.major) continue;
    addedNames.add(meta.name);
    const catInfo = CATEGORY_META[meta.category] || { color: '#4c8f83' };
    const isWater = meta.kind === 'water' || /水系|池水|湖区/.test(meta.name);
    const label = createPillLabel(
      meta.name,
      catInfo.color,
      new THREE.Vector3(meta.center.x, meta.topY + 2.5, meta.center.z),
      isWater ? 2 : 1
    );
    labelGroup.add(label);
    labels.push(label);
    labelByName.set(meta.name, label);
  }

  // 选中联动：仅将选中对象的铭牌文字切换为高亮色
  let highlightedLabelName = null;
  function setLabelHighlight(name) {
    const next = name || null;
    if (highlightedLabelName === next) return;
    if (highlightedLabelName) labelByName.get(highlightedLabelName)?.userData.setLabelActive?.(false);
    highlightedLabelName = next;
    if (highlightedLabelName) labelByName.get(highlightedLabelName)?.userData.setLabelActive?.(true);
  }

  let labelsEnabled = true;

  function setLabelsVisible(visible) {
    labelsEnabled = visible;
    labelGroup.visible = visible;
  }

  let lastLightPreset = null;
  let lastLightPresetKey = 'afternoon';
  let nightLightState = { auto: false, schedule: null, key: 'init' };
  let powerFlickerMul = 1.0;

  function applyLightingPreset(preset, presetKey = 'afternoon') {
    lastLightPreset = preset;
    lastLightPresetKey = presetKey;
    const isPeaceLit = isPeacefulLitPreset(presetKey, preset);
    const isPeaceNight = isPeacefulNightPreset(presetKey, preset);
    const active = Boolean(nightLightState.auto && nightLightState.schedule && isPeaceLit);
    const factor = active
      ? nightLightState.schedule
      : { ratio: 1, dormRatio: 1, facadeRatio: 1, windowRatio: 1, pointRatio: 1 };
    const lampBoost = preset?.lampGlow != null ? Math.max(0, preset.lampGlow) : 0;
    const isLitMode = isPeaceLit || presetKey === 'apocalypse' || presetKey === 'dawn' || lampBoost > 0.35;
    for (const mat of facadeMaterials) {
      const litFactor = mat.userData?.isDormLit ? factor.dormRatio : factor.facadeRatio;
      mat.emissiveIntensity = preset.windowEmissive * (isPeaceLit ? litFactor : 1) * powerFlickerMul;
    }
    const baseNightEm = isPeaceNight ? 3.2 : presetKey === 'dusk' ? 3.0 : (presetKey === 'apocalypse' || presetKey === 'dawn') ? 2.4 : (lampBoost > 0.15 ? 2.6 * lampBoost : 0.02);
    const nightEmissive = baseNightEm * (active ? factor.windowRatio : 1) * powerFlickerMul;
    const baseHalo = isPeaceNight ? 0.30 : presetKey === 'dusk' ? 0.26 : (presetKey === 'apocalypse' || presetKey === 'dawn') ? 0.30 : (lampBoost > 0.15 ? 0.28 * Math.min(1.4, lampBoost) : 0);
    const haloOpacity = baseHalo * (active ? factor.windowRatio : 1) * powerFlickerMul;
    const basePoint = isPeaceNight ? 1.65 : presetKey === 'dusk' ? 1.45 : (presetKey === 'apocalypse' || presetKey === 'dawn') ? 1.25 : (lampBoost > 0.15 ? 1.25 * Math.min(1.3, lampBoost) : 0);
    const pointIntensity = basePoint * (active ? factor.pointRatio : 1) * powerFlickerMul;
    GLOBAL_SIGN_NIGHT_UNIFORM.value = (isLitMode ? (isPeaceNight ? 0.68 : presetKey === 'dusk' ? 0.56 : 0.62) : 0.0) * powerFlickerMul;
    for (const mat of nightLightMats || []) mat.emissiveIntensity = nightEmissive;
    for (const mat of nightLightHalos || []) mat.opacity = haloOpacity;
    for (const pl of nightPointLights || []) pl.intensity = pointIntensity;
    // 宿舍“万家灯火”：深夜按比例关闭靠后的亮灯寝室实例，实现真实亮灯数量递减
    if (Array.isArray(dormLitMeshes)) {
      for (const item of dormLitMeshes) {
        const ratio = active ? factor.dormRatio : 1;
        item.mesh.count = Math.max(0, Math.min(item.full, Math.round(item.full * ratio)));
      }
    }
    env.setNightSchedule?.(active ? nightLightState.schedule : null);
    env.setLightingPreset?.(presetKey, preset);
    life.setTimeOfDay?.(presetKey);
  }

  // 深夜自动熄灯：在自动/24小时夜间时钟下按时段递减亮灯比例；战斗模式保持全亮
  function setNightLighting(auto = false, schedule = null) {
    const nextAuto = Boolean(auto);
    const nextKey = nextAuto && schedule ? schedule.key : 'off';
    if (nightLightState.key === nextKey && nightLightState.auto === nextAuto) return;
    nightLightState = { auto: nextAuto, schedule: schedule || null, key: nextKey };
    if (lastLightPreset) applyLightingPreset(lastLightPreset, lastLightPresetKey);
  }

  function getNightLightingDebug() {
    const active = Boolean(nightLightState.auto && nightLightState.schedule && isPeacefulLitPreset(lastLightPresetKey, lastLightPreset));
    const envStats = env.getNightStats?.() || null;
    return {
      auto: nightLightState.auto,
      active,
      phase: active ? nightLightState.schedule.key : 'off',
      label: active ? nightLightState.schedule.label : '全亮',
      presetKey: lastLightPresetKey,
      schedule: nightLightState.schedule ? {
        key: nightLightState.schedule.key,
        ratio: nightLightState.schedule.ratio,
        dormRatio: nightLightState.schedule.dormRatio,
        facadeRatio: nightLightState.schedule.facadeRatio,
        windowRatio: nightLightState.schedule.windowRatio,
        pointRatio: nightLightState.schedule.pointRatio,
      } : null,
      facadeEmissive: (facadeMaterials || []).filter((m) => !m.userData?.isDormLit).slice(0, 1).map((m) => m.emissiveIntensity),
      dormEmissive: (facadeMaterials || []).filter((m) => m.userData?.isDormLit).slice(0, 2).map((m) => m.emissiveIntensity),
      dormLit: (dormLitMeshes || []).map((x) => ({ count: x.mesh.count, full: x.full })),
      longLightEmissive: (nightLightMats || []).slice(0, 1).map((m) => m.emissiveIntensity),
      longLightPoint: (nightPointLights || []).map((l) => l.intensity),
      env: envStats,
    };
  }

  function update(elapsed, camera, dt = 0.016, playerPos = null, isFirstPerson = false) {
    env.update(elapsed, playerPos || camera?.position || null, dt);
    life.update(dt, elapsed, playerPos, camera?.position || null);
    assets.update(elapsed, camera, dt);
    // 人视漫步与战斗模式下自动隐藏空中 3D 悬浮铭牌，保持画面纯净不遮挡雕像与建筑；鸟瞰模式启用屏幕空间防重叠与边距裁剪
    labelGroup.visible = labelsEnabled && !isFirstPerson;
    if (labelGroup.visible && camera) {
      const tanHalfFov = Math.tan(((camera.fov || 45) * Math.PI) / 360);
      const aspect = camera.aspect || 1.6;
      const proj = new THREE.Vector3();
      const candidates = [];
      for (const sp of labels) {
        sp.visible = false;
        const dist = camera.position.distanceTo(sp.position);
        const maxDist = sp.userData.priority === 1 ? 1280 : 380;
        const minDist = 24;
        if (dist >= maxDist || dist <= minDist) continue;
        // 近景防过大 + 远景高空鸟瞰温和放大，保证全景与近景均清晰可读
        const distScale = dist < 115
          ? Math.max(0.42, dist / 115)
          : (dist > 340 ? Math.min(2.2, dist / 340) : 1.0);
        const w = (sp.userData.baseWidth || 20) * distScale;
        const h = (sp.userData.baseHeight || 3.8) * distScale;
        sp.scale.set(w, h, 1);
        proj.copy(sp.position).project(camera);
        if (proj.z < -1 || proj.z > 1) continue;
        const halfH = (h * 0.5) / (dist * tanHalfFov);
        const halfW = (w * 0.5) / (dist * tanHalfFov * aspect);
        // 避让屏幕左右边缘与顶部/底部 HUD 工具栏，防止胶囊被截断
        if (proj.x - halfW < -0.92 || proj.x + halfW > 0.92 || proj.y - halfH < -0.76 || proj.y + halfH > 0.86) continue;
        candidates.push({ sp, dist, maxDist, minDist, prio: sp.userData.priority || 1, x0: proj.x - halfW - 0.018, x1: proj.x + halfW + 0.018, y0: proj.y - halfH - 0.016, y1: proj.y + halfH + 0.016 });
      }
      candidates.sort((a, b) => (a.prio - b.prio) || (a.dist - b.dist));
      const accepted = [];
      const camH = camera.position.y || 0;
      const MAX_LABELS = camH > 260 ? 10 : 12;
      for (const c of candidates) {
        if (accepted.length >= MAX_LABELS) break;
        let hit = false;
        for (const a of accepted) {
          if (c.x0 < a.x1 && c.x1 > a.x0 && c.y0 < a.y1 && c.y1 > a.y0) { hit = true; break; }
        }
        if (hit) continue;
        accepted.push(c);
        c.sp.visible = true;
        const fadeStart = c.maxDist * 0.72;
        const farAlpha = c.dist > fadeStart
          ? Math.max(0, 1 - (c.dist - fadeStart) / (c.maxDist - fadeStart))
          : 0.96;
        const nearAlpha = c.dist < 42 ? Math.max(0, (c.dist - c.minDist) / (42 - c.minDist)) : 1.0;
        c.sp.material.opacity = farAlpha * nearAlpha;
      }
    }
  }

  // 雕像/校门/方鼎/景石等非建筑地物的地面高亮与悬停光圈
  const selectRing = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.75, 32),
    new THREE.MeshBasicMaterial({
      color: '#e6b84c',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.renderOrder = 225;
  selectRing.visible = false;
  campus.add(selectRing);

  const hoverRing = new THREE.Mesh(
    new THREE.RingGeometry(2.0, 2.55, 32),
    new THREE.MeshBasicMaterial({
      color: '#58b89d',
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.renderOrder = 226;
  hoverRing.visible = false;
  campus.add(hoverRing);

  function updateLandmarkRing(ringMesh, meta) {
    if (!meta || meta.kind === 'building' || meta.kind === 'cat' || meta.kind === 'pedestrian' || !meta.center) {
      ringMesh.visible = false;
      return;
    }
    const sc = meta.ringScale ?? (meta.focusDist ? 1.45 : Math.min(2.6, Math.max(1.0, (meta.span || 14) / 14)));
    const y = ringMesh === hoverRing ? 0.315 : 0.30;
    ringMesh.position.set(meta.center.x, y, meta.center.z);
    ringMesh.scale.setScalar(sc);
    ringMesh.visible = true;
  }

  // 构建导航索引（供左侧检索面板使用，含 10 只校园萌猫，不含随机漫步路人）
  const directory = pickables
    .map((m) => m.userData.pickMeta)
    .filter((m, idx, arr) => m && m.name && m.kind !== 'pedestrian' && m.inDirectory !== false && arr.findIndex((x) => x.id === m.id) === idx);

  return {
    campus,
    buildingsGroup,
    pickables,
    directory,
    buildingRecords,
    collapsibleBuildings,
    setDisasterEnv: (opts) => env.setDisasterEnv?.(opts),
    getTreePositions: () => env.getTreePositions?.() || [],
    life,
    setHover,
    setLandmarkHighlight: (meta) => {
      updateLandmarkRing(selectRing, meta);
      setLabelHighlight(meta?.name || null);
    },
    setLandmarkHover: (meta) => updateLandmarkRing(hoverRing, meta),
    setLabelsVisible,
    setQuality: (tier) => {
      env.setQuality?.(tier);
      life.setQuality?.(tier);
    },
    setWarmUpVisibility: (flag) => env.setWarmUpVisibility?.(flag),
    setSeason: (seasonKey) => {
      env.setSeason?.(seasonKey);
      life.setSeason?.(seasonKey);
    },
    setWeather: (weatherKey) => {
      env.setWeather?.(weatherKey);
      life.setWeather?.(weatherKey);
    },
    setExtremeOverrides: (ov) => {
      env.setExtremeOverrides?.(ov);
    },
    setPowerFlicker: (mult = 1.0) => {
      const next = Math.max(0, Math.min(1.5, Number(mult) ?? 1.0));
      if (Math.abs(next - powerFlickerMul) < 0.02) return;
      powerFlickerMul = next;
      env.setPowerFlicker?.(next);
      if (lastLightPreset) applyLightingPreset(lastLightPreset, lastLightPresetKey);
    },
    applyLightingPreset,
    setNightLighting,
    getNightLightingDebug,
    mergeStats: { buildings: mergeStats, environment: envMergeStats },
    assets,
    dispose: () => {
      life.stopAmbientStream?.();
    },
    update,
  };
}
