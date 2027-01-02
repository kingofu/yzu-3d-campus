/**
 * 扬州大学三维图志 · 首页「校选图志」矢量绘制
 *
 * 提供纯前端 SVG 生成能力：
 *   renderCampusPlanSvg —— 依 campus.json 几何字段绘制校区总平剪影。
 *
 * 约定：原生 ES Module、零外部依赖、不含任何内联事件属性。
 * 配色一律走 CSS 变量（--墨色 / --淡墨 / --细线 / --青瓷主色 / --朱砂印色），
 * 以自动适配亮色宣纸与首页实景烟熏态；因 SVG 表现属性不支持 var()，
 * 颜色统一写入 style 属性，并尽量挂在图层组上由子元素继承，减少重复。
 */

/** 六座校区的图志元信息：中文大写序号、图号、方印缩名、风物短注 */
export const CAMPUS_ATLAS_META = {
  shouxi: {
    num: '壹',
    code: 'YZU-01',
    seal: '瘦西湖',
    note: '红瓦主楼与瘦西湖水系相映，敬文图书馆临池而立，最宜漫步晨读。'
  },
  wenhuilu: {
    num: '贰',
    code: 'YZU-02',
    seal: '文汇路',
    note: '农牧古树参天，乳业源头所在，试验田四季常青。'
  },
  hehuachi: {
    num: '叁',
    code: 'YZU-03',
    seal: '荷花池',
    note: '行政中枢所在，荷风拂过鼎韵广场，四时花开不辍。'
  },
  jiangyangbei: {
    num: '肆',
    code: 'YZU-04',
    seal: '江阳北',
    note: '医学实验楼群次第排布，谨严楼宇间自有杏林气象。'
  },
  jiangyangnan: {
    num: '伍',
    code: 'YZU-05',
    seal: '江阳南',
    note: '水工百年薪火相传，大禹文脉在此绵延不息。'
  },
  yangzijin: {
    num: '陆',
    code: 'YZU-06',
    seal: '扬子津',
    note: '现代规整组团沿路铺展，文津湖静卧校园中心。'
  }
};

/** 配色兜底：仅在页面未定义对应变量时生效，绝不写死纯黑/纯白 */
const 墨色 = 'var(--墨色, #2b2622)';
const 淡墨 = 'var(--淡墨, #8d867b)';
const 细线 = 'var(--细线, #b9b2a6)';
const 青瓷 = 'var(--青瓷主色, #5f9399)';
const 朱砂 = 'var(--朱砂印色, #b23a2b)';

/** 坐标保留 1 位小数，并去掉多余的 .0 以减小 DOM 体积 */
function 记数(值) {
  return String(Math.round(值 * 10) / 10);
}

/** 转义文本，避免 campus.json 中的名称破坏标记结构 */
function 转义(文本) {
  const 表 = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(文本 == null ? '' : 文本).replace(/[&<>"']/g, (字符) => 表[字符]);
}

/** 取出环内合法二维点（过滤缺项与非数值），返回 [x, y][] */
function 取有效点(环) {
  if (!Array.isArray(环)) return [];
  const 点集 = [];
  for (const 点 of 环) {
    if (!Array.isArray(点) || 点.length < 2) continue;
    if (点[0] == null || 点[1] == null) continue;
    const x = Number(点[0]);
    const y = Number(点[1]);
    if (Number.isFinite(x) && Number.isFinite(y)) 点集.push([x, y]);
  }
  return 点集;
}

/** 点集质心（算术平均，估算足够） */
function 质心(点集) {
  let 和X = 0;
  let 和Y = 0;
  for (const [x, y] of 点集) {
    和X += x;
    和Y += y;
  }
  const 总数 = 点集.length || 1;
  return [和X / 总数, 和Y / 总数];
}

/** 读取某类要素，统一成 { 名称, 点集 }[]；字段缺失或非数组时返回空数组 */
function 取要素(数据, 字段) {
  const 列表 = Array.isArray(数据[字段]) ? 数据[字段] : [];
  const 结果 = [];
  for (const 要素 of 列表) {
    if (!要素 || typeof 要素 !== 'object') continue;
    const 点集 = 取有效点(要素.轮廓);
    if (点集.length) 结果.push({ 名称: typeof 要素.名称 === 'string' ? 要素.名称 : '', 点集 });
  }
  return 结果;
}

/** 地标优先取 位置，缺失或非法时退回 轮廓 质心 */
function 取地标(数据) {
  const 列表 = Array.isArray(数据['地标']) ? 数据['地标'] : [];
  const 结果 = [];
  for (const 项 of 列表) {
    if (!项 || typeof 项 !== 'object') continue;
    const 位置点 = 取有效点(Array.isArray(项.位置) ? [项.位置] : []);
    const 轮廓点 = 取有效点(项.轮廓);
    const 位置 = 位置点.length ? 位置点[0] : 轮廓点.length ? 质心(轮廓点) : null;
    if (位置) 结果.push({ 名称: typeof 项.名称 === 'string' ? 项.名称 : '', 位置 });
  }
  return 结果;
}

/** 点集映射为路径数据；闭合多边形追加 Z */
function 路径(点集, 映射, 闭合) {
  if (点集.length < 2) return '';
  let 数据 = '';
  for (let i = 0; i < 点集.length; i++) {
    const [x, y] = 映射(点集[i]);
    数据 += (i ? 'L' : 'M') + 记数(x) + ',' + 记数(y);
  }
  return 闭合 ? 数据 + 'Z' : 数据;
}

/** 把若干路径包进一个带样式的图层组；空图层直接省略 */
function 图层(类名, 样式, 路径集) {
  const 有效 = 路径集.filter((项) => 项);
  if (!有效.length) return '';
  return `<g class="${类名}" style="${样式}">${有效.map((项) => `<path d="${项}"/>`).join('')}</g>`;
}

/** 包围盒为空时的简洁占位图 */
function 占位图(画宽, 画高, 名称) {
  return (
    `<svg class="校选总平图" viewBox="0 0 ${画宽} ${画高}" role="img"`
    + ` aria-label="${转义(名称)}总平面示意图（暂无数据）">`
    + `<rect x="6" y="6" width="${记数(画宽 - 12)}" height="${记数(画高 - 12)}" rx="4"`
    + ` style="fill:none;stroke:${淡墨};stroke-width:.6;stroke-dasharray:3 3"/>`
    + `<text x="${记数(画宽 / 2)}" y="${记数(画高 / 2 + 3)}" text-anchor="middle"`
    + ` style="font-size:9px;fill:${淡墨}">暂无总平数据</text>`
    + '</svg>'
  );
}

/**
 * 绘制单座校区的总平剪影。
 * @param {object} campusData campus.json 解析后的对象（几何字段坐标为二维 [x, z]）
 * @param {{width?: number, height?: number, showLabels?: boolean, detailed?: boolean}} opts
 * @returns {string} SVG 字符串
 */
export function renderCampusPlanSvg(campusData, opts = {}) {
  const { width = 280, height = 168, showLabels = false, detailed = false } = opts || {};
  const 画宽 = Number(width) > 0 ? Number(width) : 280;
  const 画高 = Number(height) > 0 ? Number(height) : 168;
  const 数据 = campusData && typeof campusData === 'object' ? campusData : {};
  const 名称 = String(数据.名称 || 数据.校区名称 || '校区');

  const 边界 = 取要素(数据, '校园边界');
  const 绿地 = 取要素(数据, '绿地');
  const 水系面 = 取要素(数据, '水系');
  const 水系线 = 取要素(数据, '水系线');
  const 道路 = 取要素(数据, '道路');
  const 建筑 = 取要素(数据, '建筑');
  const 地标 = 取地标(数据);

  // 全局包围盒：由 校园边界 / 建筑 / 水系 / 道路 共同决定
  let 最小X = Infinity;
  let 最小Y = Infinity;
  let 最大X = -Infinity;
  let 最大Y = -Infinity;
  for (const 层 of [边界, 建筑, 水系面, 道路]) {
    for (const 要素 of 层) {
      for (const [x, y] of 要素.点集) {
        if (x < 最小X) 最小X = x;
        if (x > 最大X) 最大X = x;
        if (y < 最小Y) 最小Y = y;
        if (y > 最大Y) 最大Y = y;
      }
    }
  }
  if (!Number.isFinite(最小X) || !Number.isFinite(最小Y)) return 占位图(画宽, 画高, 名称);

  // 等比缩放 + 居中留白（坐标单位按米估算，用于比例尺）
  const padding = detailed ? 10 : 6;
  const 跨度X = Math.max(最大X - 最小X, 1e-6);
  const 跨度Y = Math.max(最大Y - 最小Y, 1e-6);
  const 可用宽 = Math.max(画宽 - padding * 2, 1);
  const 可用高 = Math.max(画高 - padding * 2, 1);
  const 缩放 = Math.min(可用宽 / 跨度X, 可用高 / 跨度Y);
  const 偏移X = padding + (可用宽 - 跨度X * 缩放) / 2;
  const 偏移Y = padding + (可用高 - 跨度Y * 缩放) / 2;
  const 映射 = ([x, y]) => [偏移X + (x - 最小X) * 缩放, 偏移Y + (y - 最小Y) * 缩放];
  const 闭合 = (项) => 路径(项.点集, 映射, true);
  const 折线 = (项) => 路径(项.点集, 映射, false);

  const 片段 = [];
  片段.push(图层('总平绿地', `fill:${青瓷};fill-opacity:.12;stroke:none`, 绿地.map(闭合)));
  片段.push(图层('总平水系', `fill:${青瓷};fill-opacity:.28;stroke:${青瓷};stroke-width:.6`, 水系面.map(闭合)));
  片段.push(图层(
    '总平水系线',
    `fill:none;stroke:${青瓷};stroke-width:.7;stroke-linecap:round;stroke-linejoin:round`,
    水系线.map(折线)
  ));
  片段.push(图层('总平道路', `fill:none;stroke:${淡墨};stroke-width:.5;stroke-opacity:.8`, 道路.map(折线)));
  片段.push(图层(
    '总平边界',
    `fill:none;stroke:${淡墨};stroke-width:.7;stroke-dasharray:3 2;stroke-linejoin:round`,
    边界.map(闭合)
  ));
  片段.push(图层('总平建筑', `fill:${墨色};fill-opacity:.62;stroke:none`, 建筑.map(闭合)));

  // 地标：朱砂小圆点；detailed 时外加一圈极细朱砂光环
  const 地标点 = 地标.map((项) => 映射(项.位置));
  if (地标点.length) {
    片段.push(
      `<g class="总平地标" style="fill:${朱砂};stroke:none">`
      + 地标点.map(([x, y]) => `<circle cx="${记数(x)}" cy="${记数(y)}" r="2.2"/>`).join('')
      + '</g>'
    );
    if (detailed) {
      片段.push(
        `<g class="总平地标环" style="fill:none;stroke:${朱砂};stroke-width:.5;stroke-opacity:.75">`
        + 地标点.map(([x, y]) => `<circle cx="${记数(x)}" cy="${记数(y)}" r="4.8"/>`).join('')
        + '</g>'
      );
    }
  }

  // 标注：建筑与地标名称（默认关闭，避免小图拥挤）
  if (showLabels) {
    const 标注 = [];
    for (const 项 of 建筑) {
      if (!项.名称) continue;
      const [x, y] = 映射(质心(项.点集));
      标注.push(`<text x="${记数(x)}" y="${记数(y)}">${转义(项.名称)}</text>`);
    }
    for (const 项 of 地标) {
      if (!项.名称) continue;
      const [x, y] = 映射(项.位置);
      标注.push(`<text x="${记数(x)}" y="${记数(y - 4)}">${转义(项.名称)}</text>`);
    }
    if (标注.length) {
      片段.push(
        `<g class="总平标注" text-anchor="middle"`
        + ` style="font-size:6px;fill:${墨色};fill-opacity:.88">${标注.join('')}</g>`
      );
    }
  }

  // 指北针与比例尺（按真实米制跨度取整百米，估算）
  if (detailed) {
    const 基线 = 画高 - 8;
    let 比例米 = 100;
    for (const 米 of [100, 200, 500, 1000]) {
      if (米 * 缩放 <= 72) 比例米 = 米;
    }
    const 右 = 画宽 - padding;
    const 左 = 右 - 比例米 * 缩放;
    const 针X = 左 - 9;
    片段.push(
      `<g class="总平比例尺" style="fill:none;stroke:${细线};stroke-width:.8">`
      + `<path d="M${记数(左)},${记数(基线 - 2.5)}L${记数(左)},${基线}`
      + `L${记数(右)},${基线}L${记数(右)},${记数(基线 - 2.5)}"/></g>`
      + `<text class="总平比例注" x="${记数((左 + 右) / 2)}" y="${记数(基线 - 4)}"`
      + ` text-anchor="middle" style="font-size:6px;fill:${淡墨}">${比例米}m</text>`
      + `<path class="总平指北针" d="M${记数(针X)},${基线}L${记数(针X)},${记数(基线 - 11)}"`
      + ` style="fill:none;stroke:${细线};stroke-width:.8"/>`
      + `<path class="总平指北针头" d="M${记数(针X)},${记数(基线 - 14)}`
      + `L${记数(针X - 2.2)},${记数(基线 - 9)}L${记数(针X + 2.2)},${记数(基线 - 9)}Z"`
      + ` style="fill:${细线}"/>`
      + `<text class="总平指北注" x="${记数(针X)}" y="${记数(基线 - 16)}"`
      + ` text-anchor="middle" style="font-size:6px;fill:${淡墨}">N</text>`
    );
  }

  return (
    `<svg class="校选总平图" viewBox="0 0 ${画宽} ${画高}" role="img"`
    + ` aria-label="${转义(名称)}总平面示意图">${片段.filter(Boolean).join('')}</svg>`
  );
}

/** 六校区方位拓扑坐标（估算，非测绘值；体现瘦西湖—古运河—长江的南北次序） */
const 方位坐标 = {
  shouxi: [168, 48], // 北中偏东，紧邻瘦西湖
  hehuachi: [178, 108], // 城中，瘦西湖南、古运河西
  wenhuilu: [96, 122], // 城中偏西，文汇路沿线
  jiangyangbei: [156, 166], // 城南偏中，江阳路北侧
  jiangyangnan: [172, 196], // 城南偏中，江阳路南侧
  yangzijin: [104, 224] // 西南新城，扬子津组团
};

/** 归一 campuses 参数为 { id: 名称 }，兼容数组与对象两种写法 */
function 取校名表(campuses) {
  const 表 = {};
  if (Array.isArray(campuses)) {
    for (const 项 of campuses) {
      if (!项 || typeof 项 !== 'object') continue;
      const id = 项.id ?? 项.标识 ?? 项.campusId;
      if (id) 表[id] = String(项.名称 ?? 项.name ?? 项.标题 ?? '');
    }
  } else if (campuses && typeof campuses === 'object') {
    for (const [id, 项] of Object.entries(campuses)) {
      表[id] = 项 && typeof 项 === 'object' ? String(项.名称 ?? 项.name ?? '') : String(项 ?? '');
    }
  }
  return 表;
}

/**
 * 绘制「扬州六校区方位示意」矢量图。
 * @param {Array|object} campuses 校区列表或映射，用于取全称
 * @param {string} activeId 当前校区 id
 * @param {string} lastId 上次到访校区 id
 * @returns {string} SVG 字符串
 */
export function renderYangzhouTopologySvg(campuses, activeId = '', lastId = '') {
  const 校名表 = 取校名表(campuses);
  const 水脉带 = `fill:none;stroke:${青瓷};stroke-opacity:.26;stroke-linecap:round`;
  const 水脉线 = `fill:none;stroke:${青瓷};stroke-width:.7;stroke-linecap:round`;

  // 背景水脉：北侧瘦西湖、纵贯南北的古运河、南侧长江与运河交汇（皆为估算意象）
  const 水脉 = [
    `<path class="水脉面" d="M134,30C142,14 170,8 192,14C208,18 216,26 210,34C204,42 182,40 166,42C152,44 138,42 134,30Z"`
    + ` style="fill:${青瓷};fill-opacity:.2;stroke:${青瓷};stroke-width:.6"/>`,
    `<path class="水脉线" d="M210,34C222,38 232,36 244,28" style="${水脉线}"/>`,
    `<path class="水脉带" d="M232,8C224,38 214,72 210,104C206,136 202,168 198,200C196,220 194,238 190,252"`
    + ` style="${水脉带};stroke-width:7"/>`,
    `<path class="水脉线" d="M232,8C224,38 214,72 210,104C206,136 202,168 198,200C196,220 194,238 190,252"`
    + ` style="${水脉线}"/>`,
    `<path class="水脉带" d="M4,252C60,244 118,256 178,250C230,246 278,254 316,248"`
    + ` style="${水脉带};stroke-width:8"/>`,
    `<path class="水脉线" d="M4,252C60,244 118,256 178,250C230,246 278,254 316,248" style="${水脉线}"/>`
  ];

  const 注记 = [
    `<text class="水系注记" x="172" y="29" text-anchor="middle"`
    + ` style="font-size:9px;fill:${青瓷}">瘦西湖</text>`,
    `<text class="水系注记" x="220" y="92"`
    + ` style="font-size:9px;fill:${青瓷}">古运河</text>`
  ];

  const 节点 = [];
  for (const [id, [cx, cy]] of Object.entries(方位坐标)) {
    const 元 = CAMPUS_ATLAS_META[id];
    const 简称 = 元 ? 元.seal : id;
    const 全名 = 校名表[id] || 简称;
    const 当前 = id === activeId;
    const 类名 = ['方位节点', 当前 ? '当前' : '', id === lastId ? '曾访' : ''].filter(Boolean).join(' ');
    // 江阳路南北两校区紧邻：江阳北左置，江阳南下置，均避开东侧古运河水带
    const 文本坐标 = id === 'jiangyangbei'
      ? `x="${cx - 10}" y="${cy + 3.5}" text-anchor="end"`
      : `x="${cx}" y="${cy + 17}" text-anchor="middle"`;
    节点.push(
      `<g class="${类名}" data-topo-campus="${id}" tabindex="0" role="button"`
      + ` aria-label="${转义(全名)}">`
      + `<circle class="节点热区" cx="${cx}" cy="${cy}" r="15" style="fill:transparent;stroke:none"/>`
      + `<circle class="节点外环" cx="${cx}" cy="${cy}" r="9"/>`
      + `<circle class="节点芯" cx="${cx}" cy="${cy}" r="4.2"/>`
      + `<text class="节点名" ${文本坐标} style="font-size:10.5px;fill:${墨色}">${转义(简称)}</text>`
      + (id === lastId
        ? `<circle class="上次到访" cx="${cx - 8}" cy="${cy - 8}" r="2.2" style="fill:${朱砂}"/>`
        : '')
      + '</g>'
    );
  }

  const 指北针 = [
    `<path class="指北针" d="M298,34L298,19" style="fill:none;stroke:${墨色};stroke-width:.8"/>`,
    `<path class="指北针头" d="M295,23L298,17L301,23Z" style="fill:${墨色}"/>`,
    `<text class="指北注" x="298" y="13" text-anchor="middle"`
    + ` style="font-size:9px;fill:${墨色}">N</text>`
  ];

  return (
    '<svg class="方位示意图" viewBox="0 0 320 260" role="img" aria-label="扬州六校区方位示意">'
    + 水脉.join('')
    + 注记.join('')
    + 节点.join('')
    + 指北针.join('')
    + '</svg>'
  );
}
