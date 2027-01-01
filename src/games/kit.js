// 学院旗舰玩法通用画布工具：圆角面板、文本换行、进度条、按钮命中与结算遮罩。
// 仅依赖 Canvas 2D，不引入任何外部库；配色沿用纸质手账（米白纸面 + 青瓷绿 + 鎏金）。

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function roundRect(ctx, x, y, w, h, r = 10) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, {
  fill = 'rgba(255, 251, 240, 0.95)',
  stroke = 'rgba(31, 94, 83, 0.28)',
  lineWidth = 1.5,
  r = 12,
  shadow = false,
  dash = null,
} = {}) {
  ctx.save();
  if (shadow) {
    ctx.shadowColor = 'rgba(8, 20, 18, 0.28)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
  }
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  if (stroke) {
    if (dash) ctx.setLineDash(dash);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

export function wrapLines(ctx, text, maxWidth) {
  const lines = [];
  let cur = '';
  for (const ch of String(text ?? '')) {
    if (ch === '\n') {
      lines.push(cur);
      cur = '';
      continue;
    }
    const test = cur + ch;
    if (cur && ctx.measureText(test).width > maxWidth) {
      lines.push(cur);
      cur = ch;
    } else {
      cur = test;
    }
  }
  if (cur || lines.length === 0) lines.push(cur);
  return lines;
}

// 在画布上绘制自动换行文本，返回占用高度；align: left | center | right
export function drawWrapped(ctx, text, x, y, maxWidth, lineHeight, {
  align = 'left',
  color = '#20302c',
  font = '600 12px "Noto Sans SC", "Microsoft YaHei", sans-serif',
  maxLines = 4,
  baseline = 'top',
} = {}) {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  const lines = wrapLines(ctx, text, maxWidth).slice(0, maxLines);
  lines.forEach((ln, i) => ctx.fillText(ln, x, y + i * lineHeight));
  ctx.restore();
  return lines.length * lineHeight;
}

export function inRect(px, py, x, y, w, h) {
  return px >= x && px <= x + w && py >= y && py <= y + h;
}

export function drawBar(ctx, x, y, w, h, pct, {
  bg = 'rgba(20, 40, 36, 0.25)',
  fill = '#f4b942',
  r = 4,
  stroke = null,
} = {}) {
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = bg;
  ctx.fill();
  const p = clamp(pct, 0, 1);
  if (p > 0.001) {
    ctx.save();
    roundRect(ctx, x, y, w, h, r);
    ctx.clip();
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w * p, h);
    ctx.restore();
  }
  if (stroke) {
    roundRect(ctx, x, y, w, h, r);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

// 通用按钮/卡片绘制：返回是否绘制，不负责事件
export function drawChip(ctx, x, y, w, h, text, {
  fill = '#fbf5e6',
  stroke = 'rgba(31, 94, 83, 0.35)',
  color = '#20302c',
  font = '700 12px "Noto Sans SC", "Microsoft YaHei", sans-serif',
  r = 9,
  lineWidth = 1.4,
  shadow = true,
  align = 'center',
  padX = 10,
  active = false,
  dim = false,
} = {}) {
  ctx.save();
  if (dim) ctx.globalAlpha = 0.45;
  panel(ctx, x, y, w, h, {
    fill,
    stroke: active ? '#d99a2b' : stroke,
    lineWidth: active ? 2.2 : lineWidth,
    r,
    shadow,
  });
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  if (align === 'center') {
    ctx.textAlign = 'center';
    ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
  } else {
    ctx.textAlign = 'left';
    ctx.fillText(text, x + padX, y + h / 2 + 0.5);
  }
  ctx.restore();
}

// 结算遮罩：与既有旗舰游戏保持一致的深色半透明卡片
export function drawResultOverlay(ctx, W, H, rating, lines = [], accent = '#f4b942') {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 16, 18, 0.78)';
  ctx.fillRect(0, 0, W, H);
  const col = accent || '#f4b942';
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(W / 2, 66, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 32px "Noto Sans SC", sans-serif';
  ctx.fillStyle = '#0e171d';
  ctx.fillText(rating.grade, W / 2, 68);
  ctx.font = '700 18px "Noto Sans SC", sans-serif';
  ctx.fillStyle = '#f5f0e2';
  ctx.fillText(`${rating.label} · ${rating.score} 分`, W / 2, 120);
  ctx.font = '600 12.5px "Noto Sans SC", sans-serif';
  ctx.fillStyle = '#b4d6cb';
  lines.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, W / 2, 148 + i * 22));
  ctx.font = '700 12px "Noto Sans SC", sans-serif';
  ctx.fillStyle = '#f6d57a';
  ctx.fillText('点击右上角「再来一局」继续刷分', W / 2, H - 36);
  ctx.restore();
}

// 安全捕获指针（合成事件/某些浏览器下 setPointerCapture 可能抛错）
export function capturePointer(el, e) {
  try {
    el?.setPointerCapture?.(e.pointerId);
  } catch {
    // 忽略指针捕获失败（不影响画布内拖拽）
  }
}

// 画布内二次点击命中（用于 560×3xx 逻辑坐标与 pointer 坐标转换）
export function hitCanvas(view, e, x, y, w, h) {
  const [lx, ly] = view.toLocal(e.clientX, e.clientY);
  return inRect(lx, ly, x, y, w, h) ? [lx, ly] : null;
}
