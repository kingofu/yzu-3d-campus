// 校园装配模块：组合建筑、环境与精巧不遮挡的中文地标悬浮铭牌。
import * as THREE from 'three';
import { CATEGORY_META } from './config.js';
import { buildBuildings } from './buildings.js';
import { buildEnvironment } from './environment.js';
import { createCampusLife } from './life.js';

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

// 创建清爽精致的胶囊铭牌（比旧版更紧凑、带分类色点，不挡建筑）
function createPillLabel(text, accentColor, position, priority = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(20, 31, 38, 0.78)';
  drawPill(ctx, 10, 12, 364, 60, 30);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // 左侧分类小圆点
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(42, 42, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '600 30px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillStyle = '#f6faf8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 204, 43, 290);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  // 估算：标签牌宽度约 16–26 米，依层级缩放。
  const baseWidth = Math.max(17, Math.min(28, text.length * 3.8 + 8));
  sprite.scale.set(baseWidth, baseWidth * (84 / 384), 1);
  sprite.position.copy(position);
  sprite.renderOrder = 15;
  sprite.userData.priority = priority;
  return sprite;
}

export function createCampus(scene, data, bounds) {
  const campus = new THREE.Group();
  campus.name = `扬州大学${data.元信息?.校区名称 || ''}`;
  scene.add(campus);

  const {
    buildingsGroup,
    pickables,
    facadeMaterials,
    nightLightMats,
    nightLightHalos,
    nightPointLights,
    buildingRecords,
    setHighlight,
    setHover,
  } = buildBuildings(campus, data);
  const env = buildEnvironment(campus, data, bounds, pickables);
  const life = createCampusLife(campus, data, pickables, bounds);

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

  function applyLightingPreset(preset, presetKey = 'afternoon') {
    for (const mat of facadeMaterials) {
      mat.emissiveIntensity = preset.windowEmissive;
    }
    const nightEmissive = presetKey === 'dusk' ? 3.2 : (presetKey === 'apocalypse' || presetKey === 'dawn') ? 2.5 : 0.02;
    const haloOpacity = presetKey === 'dusk' ? 0.42 : (presetKey === 'apocalypse' || presetKey === 'dawn') ? 0.48 : 0;
    const pointIntensity = presetKey === 'dusk' ? 3.2 : (presetKey === 'apocalypse' || presetKey === 'dawn') ? 2.8 : 0;
    for (const mat of nightLightMats || []) mat.emissiveIntensity = nightEmissive;
    for (const mat of nightLightHalos || []) mat.opacity = haloOpacity;
    for (const pl of nightPointLights || []) pl.intensity = pointIntensity;
    env.setLightingPreset?.(presetKey);
    life.setTimeOfDay?.(presetKey);
  }

  function update(elapsed, camera, dt = 0.016, playerPos = null) {
    env.update(elapsed, playerPos || camera?.position || null);
    life.update(dt, elapsed, playerPos);
    // 根据相机距离自动调节次要标签显隐与不透明度，保持远景清爽
    if (labelsEnabled && camera) {
      for (const sp of labels) {
        const dist = camera.position.distanceTo(sp.position);
        const maxDist = sp.userData.priority === 1 ? 1150 : 340;
        const visible = dist < maxDist;
        sp.visible = visible;
        if (visible) {
          const fadeStart = maxDist * 0.72;
          sp.material.opacity = dist > fadeStart
            ? Math.max(0, 1 - (dist - fadeStart) / (maxDist - fadeStart))
            : 0.94;
        }
      }
    }
  }

  // 雕像/校门/方鼎/景石等非建筑地物的地面高亮与悬停光圈
  const selectRing = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.75, 32),
    new THREE.MeshBasicMaterial({ color: '#e6b84c', transparent: true, opacity: 0.88, side: THREE.DoubleSide })
  );
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.visible = false;
  campus.add(selectRing);

  const hoverRing = new THREE.Mesh(
    new THREE.RingGeometry(2.0, 2.55, 32),
    new THREE.MeshBasicMaterial({ color: '#58b89d', transparent: true, opacity: 0.62, side: THREE.DoubleSide })
  );
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.visible = false;
  campus.add(hoverRing);

  function updateLandmarkRing(ringMesh, meta) {
    if (!meta || meta.kind === 'building' || meta.kind === 'cat' || meta.kind === 'pedestrian' || !meta.center) {
      ringMesh.visible = false;
      return;
    }
    const sc = meta.focusDist ? 1.45 : Math.min(2.6, Math.max(1.0, (meta.span || 14) / 14));
    ringMesh.position.set(meta.center.x, 0.26, meta.center.z);
    ringMesh.scale.setScalar(sc);
    ringMesh.visible = true;
  }

  // 构建导航索引（供左侧检索面板使用，含 10 只校园萌猫，不含随机漫步路人）
  const directory = pickables
    .map((m) => m.userData.pickMeta)
    .filter((m, idx, arr) => m && m.name && m.kind !== 'pedestrian' && arr.findIndex((x) => x.id === m.id) === idx);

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
    setQuality: (tier) => env.setQuality?.(tier),
    applyLightingPreset,
    update,
  };
}
