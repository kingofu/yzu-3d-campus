// 校园装配模块：组合建筑、环境与精巧不遮挡的中文地标悬浮铭牌。
import * as THREE from 'three';
import { CATEGORY_META } from './config.js';
import { buildBuildings, loadCampusHeroBuilders } from './buildings.js';
import { buildEnvironment } from './environment.js';
import { createCampusLife } from './life.js';
import { mergeStaticMeshes } from './static-merge.js';
import { createCampusAssets } from './campus-assets.js';
import { yieldFrame } from './frame-yield.js';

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
function createPillLabel(text, accentColor, position, priority = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = 448;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(20, 31, 38, 0.78)';
  drawPill(ctx, 10, 12, 428, 60, 30);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // 左侧分类小圆点
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(44, 42, 9.5, 0, Math.PI * 2);
  ctx.fill();

  const fontSize = text.length >= 10 ? 25 : text.length >= 8 ? 27 : 29;
  ctx.font = `600 ${fontSize}px "Microsoft YaHei", "PingFang SC", sans-serif`;
  ctx.fillStyle = '#f6faf8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 236, 43, 340);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  // 估算：标签牌宽度约 17–28 米，依字数平滑扩展。
  const baseWidth = Math.max(17.5, Math.min(29, text.length * 2.5 + 10.5));
  sprite.scale.set(baseWidth, baseWidth * (84 / 448), 1);
  sprite.position.copy(position);
  sprite.renderOrder = 15;
  sprite.userData.priority = priority;
  return sprite;
}

export async function createCampus(scene, data, bounds, onProgress = null, options = {}) {
  const campus = new THREE.Group();
  campus.name = `扬州大学${data.元信息?.校区名称 || ''}`;
  scene.add(campus);

  const nextFrame = yieldFrame;
  const heroBuilders = await loadCampusHeroBuilders(data.元信息?.校区id || '');
  onProgress?.('正在搭建校园建筑…');
  await nextFrame();
  const {
    buildingsGroup,
    pickables,
    facadeMaterials,
    nightLightMats,
    nightLightHalos,
    nightPointLights,
    dormLitMeshes,
    buildingRecords,
    setHighlight,
    setHover,
  } = await buildBuildings(campus, data, heroBuilders);
  onProgress?.('正在布置园林与水景…');
  await nextFrame();
  const env = await buildEnvironment(campus, data, bounds, pickables);
  onProgress?.('正在整理静态景观…');
  await nextFrame();
  // 静态装饰件空间分块合批（全画质生效）：建筑群与环境景观各按材质+120m 分块合并，压低主画面/阴影/倒影三遍场景的 Draw Call
  const mergeStats = await mergeStaticMeshes(buildingsGroup);
  const envMergeStats = await mergeStaticMeshes(env.envGroup);
  await nextFrame();
  onProgress?.('正在唤醒萌猫与路人…');
  await nextFrame();
  const life = await createCampusLife(campus, data, pickables, bounds, env.bridges, options);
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
  const addedNames = new Set();
  for (const mesh of pickables) {
    const meta = mesh.userData.pickMeta;
    if (!meta || !meta.name || addedNames.has(meta.name) || !meta.major) continue;
    addedNames.add(meta.name);
    const catInfo = CATEGORY_META[meta.category] || { color: '#4c8f83' };
    const label = createPillLabel(
      meta.name,
      catInfo.color,
      new THREE.Vector3(meta.center.x, meta.topY + 2.5, meta.center.z),
      1
    );
    labelGroup.add(label);
    labels.push(label);
  }

  let labelsEnabled = true;

  function setLabelsVisible(visible) {
    labelsEnabled = visible;
    labelGroup.visible = visible;
  }

  let lastLightPreset = null;
  let lastLightPresetKey = 'afternoon';
  let nightLightState = { auto: false, schedule: null, key: 'init' };

  function applyLightingPreset(preset, presetKey = 'afternoon') {
    lastLightPreset = preset;
    lastLightPresetKey = presetKey;
    const active = Boolean(nightLightState.auto && nightLightState.schedule && presetKey === 'dusk');
    const factor = active
      ? nightLightState.schedule
      : { ratio: 1, dormRatio: 1, facadeRatio: 1, windowRatio: 1, pointRatio: 1 };
    for (const mat of facadeMaterials) {
      const litFactor = mat.userData?.isDormLit ? factor.dormRatio : factor.facadeRatio;
      mat.emissiveIntensity = preset.windowEmissive * (presetKey === 'dusk' ? litFactor : 1);
    }
    const nightEmissive = (presetKey === 'dusk' ? 3.2 : (presetKey === 'apocalypse' || presetKey === 'dawn') ? 2.5 : 0.02) * (active ? factor.windowRatio : 1);
    const haloOpacity = (presetKey === 'dusk' ? 0.42 : (presetKey === 'apocalypse' || presetKey === 'dawn') ? 0.48 : 0) * (active ? factor.windowRatio : 1);
    const pointIntensity = (presetKey === 'dusk' ? 3.2 : (presetKey === 'apocalypse' || presetKey === 'dawn') ? 2.8 : 0) * (active ? factor.pointRatio : 1);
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

  // 深夜自动熄灯：仅在「自动·光照」且当前为暮色/夜间时启用；手动暮色/凌晨/末日保持全亮
  function setNightLighting(auto = false, schedule = null) {
    const nextAuto = Boolean(auto);
    const nextKey = nextAuto && schedule ? schedule.key : 'off';
    if (nightLightState.key === nextKey && nightLightState.auto === nextAuto) return;
    nightLightState = { auto: nextAuto, schedule: schedule || null, key: nextKey };
    if (lastLightPreset) applyLightingPreset(lastLightPreset, lastLightPresetKey);
  }

  function getNightLightingDebug() {
    const active = Boolean(nightLightState.auto && nightLightState.schedule && lastLightPresetKey === 'dusk');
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
    // 人视漫步与战斗模式下自动隐藏空中 3D 悬浮铭牌，保持画面纯净不遮挡雕像与建筑；鸟瞰模式正常显示
    labelGroup.visible = labelsEnabled && !isFirstPerson;
    if (labelGroup.visible && camera) {
      for (const sp of labels) {
        const dist = camera.position.distanceTo(sp.position);
        const maxDist = sp.userData.priority === 1 ? 1150 : 340;
        const minDist = 20;
        const visible = dist < maxDist && dist > minDist;
        sp.visible = visible;
        if (visible) {
          const fadeStart = maxDist * 0.72;
          const farAlpha = dist > fadeStart
            ? Math.max(0, 1 - (dist - fadeStart) / (maxDist - fadeStart))
            : 0.94;
          const nearAlpha = dist < 38 ? Math.max(0, (dist - minDist) / (38 - minDist)) : 1.0;
          sp.material.opacity = farAlpha * nearAlpha;
        }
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
    life,
    setHighlight,
    setHover,
    setLandmarkHighlight: (meta) => updateLandmarkRing(selectRing, meta),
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
    applyLightingPreset,
    setNightLighting,
    getNightLightingDebug,
    mergeStats: { buildings: mergeStats, environment: envMergeStats },
    assets,
    update,
  };
}
