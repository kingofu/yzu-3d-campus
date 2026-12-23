// 扬子津校区 & 瘦西湖校区旗舰建筑真朝向实景精雕模块
// 扬子津：014昭文图书馆（修正东翼 42° 钴蓝斜屋面朝南 +Z 下斜 + 回字中庭 + 东灰石三角山墙竖金字 + 西 9×6 凹格窗）、016文津楼（东向 4 斜柱架空门桥）、036文体馆（平顶大悬挑镂空格栅 + 南/东通高圆柱）、005/006/013 学院合院楼
// 瘦西湖：039敬文图书馆（对齐 -4.6° + 四角通高圆柱 + 4F 拱窗 + 单层金字门楣 + 起坡玻璃中庭）、017体育馆（平顶 + 正东红砖門楼）、025食堂（正北主入口 + 室外斜跑 2F 大台阶）、007化院（正东 U 院 6 柱古典门廊与山花）、022/023 文理科楼（补全双红瓦顶与外廊穿堂门楼）、065教科院（3F 暖灰古典拱窗）
import * as THREE from 'three';
import {
  getCurtainWallTexture,
  getFacadeTextures,
  getRoofTexture,
  getSkylightGridTexture,
  getSmoothCanteenGlassTexture,
  getStoneTexture,
} from './textures.js';
import {
  addUvBox,
  applyGroundContactAO,
  applyRoofSnow,
  cloneFacadeMat,
  createExtrudedPart,
  createGableRoof,
  createHipRoof,
  createPediment,
  createPerimeterBand,
  createSignMesh,
  findSouthWallZAtX,
  mergeTexturedGeometries,
  shapeFromRing,
  getCachedSolidMat,
} from './hero-helpers.js';

// =========================================================================
// 一、扬子津校区旗舰建筑
// =========================================================================

// 1) 扬子津 014昭文图书馆（严格对照 014_01/02.jpg、49_360.jpg、思源亭.jpg、校园景观_昭文馆_01.jpg 与官方 2.5D 底图精雕）
// - 西南 L 形灰花岗岩平顶主翼：正南 58m 全幅无遮挡 6 层通透幕墙 + 顶层 6F 深凹阴影暖柱廊 + 东南 3 层双向完全通透悬挑门洞 + 独立方柱 + 东侧 4–6F 幕墙；
// - 中央宽阔露天石板中庭 + 东翼间 7.5m 退凹玻璃连廊空隙；
// - 标志性 ┐ 字形钴蓝斜屋面（东翼北高南低坡向南广场 + 双侧白色天窗条 + 东湖灰石三角山墙竖排金字与临水红褐切口）+ 北后侧斜三角翼与斜向采光缝
export function buildZhaowenLibraryComplex(bGroup, obb, darkPortalMat, stoneBump) {
  const graniteMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#b5bac0'),
    bumpMap: stoneBump,
    bumpScale: 0.055,
    roughness: 0.72,
    metalness: 0.05,
  }), 3.2, 0.70);
  const darkRecessMat = getCachedSolidMat('#1b242c', 0.85, 0.04);
  const curtainMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#4a7288'),
    emissive: '#1b3140',
    emissiveIntensity: 0.14,
    roughness: 0.13,
    metalness: 0.48,
    envMapIntensity: 2.0,
  });
  const cobaltRoofMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getRoofTexture('#3c78c2'),
    roughness: 0.32,
    metalness: 0.42,
    envMapIntensity: 1.55,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.88 });
  const skylightStripMat = new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(),
    roughness: 0.12,
    metalness: 0.36,
    envMapIntensity: 1.85,
  });
  const roofDeckMat = new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(),
    color: '#c2cbd4',
    roughness: 0.62,
    metalness: 0.18,
  });
  const whiteTrimMat = getCachedSolidMat('#e6e8ea', 0.68, 0.04);
  const warmColMat = getCachedSolidMat('#c8b298', 0.74, 0.04);
  const ochreWallMat = getCachedSolidMat('#8f6b46', 0.84, 0.04);
  const waterArchBrickMat = getCachedSolidMat('#8c4b3c', 0.82, 0.04);
  const mullionMat = getCachedSolidMat('#2b343d', 0.42, 0.62);

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  const highlightMeshes = [];
  const reg = (m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    wrap.add(m);
    highlightMeshes.push(m);
    return m;
  };

  // =========================================================================
  // (A) 西南 L 形灰花岗岩主楼（西翼 z∈[-12.0, +23.5]，北端无缝接北翼斜屋面，南端严格止于 z=+23.5）
  // =========================================================================
  const westWing = reg(new THREE.Mesh(new THREE.BoxGeometry(21.0, 23.2, 35.5), graniteMat));
  westWing.position.set(-35.5, 11.6, 5.75); // x∈[-46, -25], z∈[-12.0, +23.5]

  // 西翼南半连接体与正南主翼左半（x∈[-46, -7.5], z∈[+23.5, +38.2]：内退至 z=+38.2，完整露出全幅 6F 玻璃幕墙！）
  const southLeftCore = reg(new THREE.Mesh(new THREE.BoxGeometry(38.0, 22.8, 14.4), graniteMat));
  southLeftCore.position.set(-26.8, 11.4, 30.8); // 前缘 z=+38.0，退于 z=+38.9 幕墙之后

  // 东南角 4–6F 悬挑翼内部核心（x∈[-7.5, +9.8], z∈[+23.5, +38.2], y=11.4..23.0；底层 y=0..11.4 南/东双向 100% 透空！）
  const seUpperCore = reg(new THREE.Mesh(new THREE.BoxGeometry(17.2, 11.2, 14.2), graniteMat));
  seUpperCore.position.set(1.1, 17.2, 30.8);
  // 悬挑门洞平整灰石底板（soffit，y=11.2..12.1）
  const portalCeiling = reg(new THREE.Mesh(new THREE.BoxGeometry(20.0, 0.9, 18.2), graniteMat));
  portalCeiling.position.set(2.0, 11.65, 32.4);

  // 支撑 3 层双向透空门洞的唯一独立花岗岩角柱（x=+10.6, z=+40.1，2.6×2.6m，南东两面完全开放通透！）
  const megaPier = reg(new THREE.Mesh(new THREE.BoxGeometry(2.6, 11.4, 2.6), graniteMat));
  megaPier.position.set(10.7, 5.7, 40.2);

  // 正南外立面（z=+40.3）标志性纤细挺拔干挂花岗岩“巨型画框”（左柱、顶梁、右上柱、东侧上框；底层全透无厚实阻挡墙！）
  const frameLeft = reg(new THREE.Mesh(new THREE.BoxGeometry(2.6, 23.2, 2.8), graniteMat));
  frameLeft.position.set(-44.7, 11.6, 40.1);
  const frameTop = reg(new THREE.Mesh(new THREE.BoxGeometry(58.0, 2.1, 3.0), graniteMat));
  frameTop.position.set(-17.0, 22.15, 40.0);
  const frameRightUpper = reg(new THREE.Mesh(new THREE.BoxGeometry(2.6, 11.8, 2.8), graniteMat));
  frameRightUpper.position.set(10.7, 17.3, 40.1);
  // 东侧 4–6F 挑空门洞画框（对着东翼与蓝坡，对照 014昭文图书馆_02.jpg！）
  const eastFrameTop = reg(new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 18.2), graniteMat));
  eastFrameTop.position.set(10.7, 22.15, 32.4);
  const eastBackPier = reg(new THREE.Mesh(new THREE.BoxGeometry(2.6, 23.2, 2.6), graniteMat));
  eastBackPier.position.set(10.7, 11.6, 24.4);
  // 门洞左内侧通高花岗岩立柱（x=-8.2, z=+39.6）
  const portalInnerPier = reg(new THREE.Mesh(new THREE.BoxGeometry(2.0, 11.4, 2.4), graniteMat));
  portalInnerPier.position.set(-8.2, 5.7, 39.6);

  // 正南全幅无遮挡蓝灰反光玻璃幕墙（左 6F 通落地 y=0.3..19.0 + 右 4–6F 悬挑段 y=12.1..19.0，完整清晰呈现！）
  const curtainLeft = new THREE.Mesh(new THREE.BoxGeometry(36.4, 18.8, 0.36), curtainMat);
  curtainLeft.position.set(-25.4, 9.7, 38.85);
  const curtainRight = new THREE.Mesh(new THREE.BoxGeometry(17.8, 7.0, 0.36), curtainMat);
  curtainRight.position.set(0.6, 15.6, 38.85);
  // 东侧 4–6F 悬挑面玻璃幕墙（对照 014昭文图书馆_02.jpg 右立面！）
  const curtainEastUpper = new THREE.Mesh(new THREE.BoxGeometry(0.36, 7.0, 14.0), curtainMat);
  curtainEastUpper.position.set(10.2, 15.6, 32.4);
  wrap.add(curtainLeft, curtainRight, curtainEastUpper);

  // 细密深灰铝合金幕墙竖向与楼层横杆（南面 + 东悬挑面）
  for (let mx = -42.4; mx <= 8.8; mx += 2.8) {
    const isPortal = mx > -7.8;
    const mh = isPortal ? 7.0 : 18.8;
    const my = isPortal ? 15.6 : 9.7;
    const mul = new THREE.Mesh(new THREE.BoxGeometry(0.14, mh, 0.28), mullionMat);
    mul.position.set(mx, my, 39.02);
    wrap.add(mul);
  }
  for (const fy of [3.6, 7.2, 10.8, 14.4, 18.0]) {
    const isUpper = fy > 11.5;
    const spW = isUpper ? 53.0 : 35.8;
    const spX = isUpper ? -17.0 : -25.4;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(spW, 0.22, 0.28), mullionMat);
    sp.position.set(spX, fy, 39.02);
    wrap.add(sp);
  }
  for (let ez = 26.2; ez <= 38.0; ez += 2.8) {
    const eMul = new THREE.Mesh(new THREE.BoxGeometry(0.28, 7.0, 0.14), mullionMat);
    eMul.position.set(10.35, 15.6, ez);
    wrap.add(eMul);
  }

  // 顶层 6F 深邃阴影内凹柱廊（y=19.0..21.1，背墙退暗 + 7 根暖米棕方柱，还原 014_01.jpg 顶层阴影层次！）
  const loggiaBack = new THREE.Mesh(new THREE.BoxGeometry(53.4, 2.3, 0.4), darkRecessMat);
  loggiaBack.position.set(-17.0, 20.1, 37.6);
  wrap.add(loggiaBack);
  for (let i = 0; i < 7; i += 1) {
    const cx = -39.0 + i * 7.5;
    const topCol = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.3, 0.85), warmColMat);
    topCol.position.set(cx, 20.1, 39.4);
    wrap.add(topCol);
  }

  // 南立面标志性金色书法“昭 文 馆”（无底板透明金字，悬贴于东南 4–5 层悬挑玻璃幕墙正中）
  const southSign = createSignMesh('昭 文 馆', 'granite_gold', 12.2, 3.0, { transparent: true });
  southSign.position.set(0.8, 15.8, 39.32);
  wrap.add(southSign);

  // SW L 形平屋顶白色女儿墙框 + 银灰格栅屋面（严格对照 2.5D 底图，北端 z=-12.0 齐平衔接北翼钴蓝斜屋面）
  const roofWestDeck = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.35, 52.5), roofDeckMat);
  roofWestDeck.position.set(-35.5, 23.25, 14.25);
  const roofSouthDeck = new THREE.Mesh(new THREE.BoxGeometry(37.5, 0.35, 16.5), roofDeckMat);
  roofSouthDeck.position.set(-6.8, 23.25, 32.0);
  const parW = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 53.6), whiteTrimMat);
  parW.position.set(-45.4, 23.5, 14.6);
  const parS = new THREE.Mesh(new THREE.BoxGeometry(58.0, 0.7, 1.2), whiteTrimMat);
  parS.position.set(-17.0, 23.5, 40.9);
  wrap.add(roofWestDeck, roofSouthDeck, parW, parS);

  // =========================================================================
  // (B) 中央露天石板中庭（四周幕墙严格齐平内庭四壁，不向庭内悬插挡墙；东南 3 层门洞完全通透！）
  // =========================================================================
  const courtFloor = new THREE.Mesh(new THREE.BoxGeometry(44.5, 0.25, 36.0), graniteMat);
  courtFloor.position.set(-2.6, 0.12, 5.8);
  courtFloor.receiveShadow = true;
  // 内庭北/西/南（仅左半 6F 主体 + 右半 4–6F 悬挑上段）玻璃幕墙，严格对齐建筑实墙边界
  const innerNorthGlass = new THREE.Mesh(new THREE.BoxGeometry(44.4, 22.4, 0.5), curtainMat);
  innerNorthGlass.position.set(-2.6, 11.2, -11.9);
  const innerWestGlass = new THREE.Mesh(new THREE.BoxGeometry(0.5, 22.4, 35.4), curtainMat);
  innerWestGlass.position.set(-24.8, 11.2, 5.8);
  const innerSouthGlass = new THREE.Mesh(new THREE.BoxGeometry(17.2, 22.4, 0.5), curtainMat);
  innerSouthGlass.position.set(-16.4, 11.2, 23.5); // x∈[-25.0, -7.8]，止于东南通透门洞左柱
  const innerSeUpperGlass = new THREE.Mesh(new THREE.BoxGeometry(17.8, 10.6, 0.5), curtainMat);
  innerSeUpperGlass.position.set(1.1, 17.3, 23.6); // 4–6F 悬挑内侧幕墙，下留 3 层通透门洞
  // 东翼临中庭内侧斜切玻璃幕墙（紧贴东翼西壁 x=+19.45，随 20.1° 蓝坡高程平滑收顶，零悬空穿插）
  const innerEastGlassShape = new THREE.Shape();
  innerEastGlassShape.moveTo(-12.0, 0);
  innerEastGlassShape.lineTo(23.5, 0);
  innerEastGlassShape.lineTo(23.5, 9.8);
  innerEastGlassShape.lineTo(-12.0, 22.8);
  innerEastGlassShape.closePath();
  const innerEastGlassGeo = new THREE.ExtrudeGeometry(innerEastGlassShape, { depth: 0.32, bevelEnabled: false });
  innerEastGlassGeo.rotateY(-Math.PI / 2);
  innerEastGlassGeo.translate(19.55, 0, 0);
  const innerEastGlass = new THREE.Mesh(innerEastGlassGeo, curtainMat);
  const lobbyDoor = new THREE.Mesh(new THREE.BoxGeometry(10.5, 3.8, 0.45), darkPortalMat);
  lobbyDoor.position.set(1.2, 2.0, -11.6);
  wrap.add(courtFloor, innerNorthGlass, innerWestGlass, innerSouthGlass, innerSeUpperGlass, innerEastGlass, lobbyDoor);

  // =========================================================================
  // (C) 标志性共面 ┐ 字形钴蓝斜屋面 + 北后侧人字形灰花岗岩三角翼 + 倒三角 (∇) 玻璃采光中庭缝
  // 严格对照 校园景观_昭文馆_01.jpg、02.jpg 与 2.5D 底图：
  //   - 主楼北翼与东翼共用同一 20.1° 朝南下斜坡面（高脊 z=-24.0, y=27.6 -> 北翼檐 z=-12.0, y=23.2 -> 东翼南裙 z=+41.0, y=3.77），无缝汇成 ┐ 字蓝顶；
  //   - 北后翼严格按 GIS 北侧内收轮廓建为 x∈[-42.5, +42.5] 的对称人字灰石棱柱：北外坡为 72° 陡倾浅灰花岗岩立面（带水平石材分缝与基座），
  //     南内坡覆盖第二道平行朝南 20.1° 钴蓝斜屋面，两翼之间嵌入 6 层倒三角 (∇) 蓝灰玻璃幕墙与横纵铝合金杆件（估算层高与倾角）。
  // =========================================================================
  const eastX0 = 19.5;
  const eastW = 26.0; // x = +19.5 .. +45.5
  const zNorth = -24.0;
  const zNorthEave = -12.0;
  const zSouth = 41.0;
  const topH = 27.6; // 估算：对照 校园景观_昭文馆_01.jpg 顶脊高出西平屋顶 23.2m 约 4.4m
  const westRoofH = 23.2;
  const slopeRate = (topH - westRoofH) / (zNorthEave - zNorth); // 0.36667 (20.14°)
  const skirtH = topH - slopeRate * (zSouth - zNorth); // ~3.77m
  const slopeTiltX = Math.atan(slopeRate);

  // 1) 东翼主体与朝南钴蓝斜坡（x∈[+19.5, +45.5], z∈[-24.0, +41.0]）
  const eastGableShape = new THREE.Shape();
  eastGableShape.moveTo(zNorth, 0);
  eastGableShape.lineTo(zSouth, 0);
  eastGableShape.lineTo(zSouth, skirtH);
  eastGableShape.lineTo(zNorth, topH);
  eastGableShape.closePath();
  const eastWedgeGeo = new THREE.ExtrudeGeometry(eastGableShape, { depth: eastW, bevelEnabled: false });
  eastWedgeGeo.rotateY(-Math.PI / 2);
  eastWedgeGeo.translate(eastX0 + eastW, 0, 0);
  const eastWedgeMesh = reg(new THREE.Mesh(eastWedgeGeo, [graniteMat, graniteMat]));
  eastWedgeMesh.castShadow = true;

  const eastSpanZ = zSouth - zNorth;
  const eastRiseY = topH - skirtH;
  const eastSlopeLen = Math.hypot(eastSpanZ, eastRiseY);
  const eastMidY = (topH + skirtH) * 0.5;
  const eastMidZ = (zNorth + zSouth) * 0.5;

  const blueDeck = new THREE.Mesh(new THREE.BoxGeometry(eastW - 0.65, 0.42, eastSlopeLen + 0.25), cobaltRoofMat);
  blueDeck.position.set(eastX0 + eastW * 0.5 - 0.25, eastMidY + 0.22, eastMidZ);
  blueDeck.rotation.x = slopeTiltX;
  blueDeck.castShadow = true;
  blueDeck.receiveShadow = true;
  wrap.add(blueDeck);

  // 东翼外侧东斜脊全程压顶 + 东翼内侧临中庭段（z∈[-12.0, +41.0]）压顶（不切断北东 ┐ 字转角！）+ 双侧白色天窗条
  const eastOuterCoping = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.92, eastSlopeLen + 0.5), whiteTrimMat);
  eastOuterCoping.position.set(eastX0 + eastW - 0.52, eastMidY + 0.46, eastMidZ);
  eastOuterCoping.rotation.x = slopeTiltX;
  eastOuterCoping.castShadow = true;
  const innerEdgeSpanZ = zSouth - zNorthEave;
  const innerEdgeLen = Math.hypot(innerEdgeSpanZ, westRoofH - skirtH);
  const eastInnerCoping = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.92, innerEdgeLen + 0.3), whiteTrimMat);
  eastInnerCoping.position.set(eastX0 + 0.52, (westRoofH + skirtH) * 0.5 + 0.46, (zNorthEave + zSouth) * 0.5);
  eastInnerCoping.rotation.x = slopeTiltX;
  eastInnerCoping.castShadow = true;
  wrap.add(eastOuterCoping, eastInnerCoping);

  for (const skyX of [eastX0 + 2.4, eastX0 + eastW - 2.4]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.24, eastSlopeLen * 0.68), skylightStripMat);
    strip.position.set(skyX, eastMidY + 0.48, eastMidZ + 3.2);
    strip.rotation.x = slopeTiltX;
    wrap.add(strip);
  }
  const southSkirtCap = new THREE.Mesh(new THREE.BoxGeometry(eastW + 0.4, 0.35, 0.8), whiteTrimMat);
  southSkirtCap.position.set(eastX0 + eastW * 0.5, skirtH + 0.14, zSouth + 0.1);
  wrap.add(southSkirtCap);

  // 东立面垂直灰石山墙（x=+45.5，面向朗月湖东湖与思源亭）：北偏上部醒目竖排金字“昭文馆” + 南底临水红褐砖三角切口
  const eastVertSign = createSignMesh('昭文馆', 'transparent_gold_vert', 3.8, 11.4, { transparent: true });
  eastVertSign.rotation.y = Math.PI / 2;
  eastVertSign.position.set(eastX0 + eastW + 0.25, 17.6, -13.0);
  const waterCutBack = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 16.0), darkPortalMat);
  waterCutBack.position.set(eastX0 + eastW + 0.05, 2.6, 15.0);
  const waterCutBrick = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.4, 4.6), waterArchBrickMat);
  waterCutBrick.position.set(eastX0 + eastW + 0.1, 2.2, 11.0);
  wrap.add(eastVertSign, waterCutBack, waterCutBrick);

  // 2) 主楼北翼全幅共面斜屋体（x∈[-46.0, +19.5], z∈[-24.0, -12.0]），西端自然形成 校园景观_昭文馆_01.jpg 灰石尖脊山墙！
  const northMainW = eastX0 - (-46.0); // 65.5m
  const northMainShape = new THREE.Shape();
  northMainShape.moveTo(zNorth, 0);
  northMainShape.lineTo(zNorthEave, 0);
  northMainShape.lineTo(zNorthEave, westRoofH);
  northMainShape.lineTo(zNorth, topH);
  northMainShape.closePath();
  const northMainGeo = new THREE.ExtrudeGeometry(northMainShape, { depth: northMainW, bevelEnabled: false });
  northMainGeo.rotateY(-Math.PI / 2);
  northMainGeo.translate(eastX0, 0, 0); // x = -46.0 .. +19.5
  const northMainMesh = reg(new THREE.Mesh(northMainGeo, [graniteMat, graniteMat]));
  northMainMesh.castShadow = true;

  const northSpanZ = zNorthEave - zNorth; // 12.0m
  const northSlopeLen = Math.hypot(northSpanZ, topH - westRoofH);
  const northMidY = (topH + westRoofH) * 0.5;
  const northMidZ = (zNorth + zNorthEave) * 0.5;
  const northMainBlue = new THREE.Mesh(new THREE.BoxGeometry(northMainW - 0.55, 0.42, northSlopeLen + 0.25), cobaltRoofMat);
  northMainBlue.position.set(-46.0 + (northMainW + 0.55) * 0.5, northMidY + 0.22, northMidZ);
  northMainBlue.rotation.x = slopeTiltX;
  northMainBlue.castShadow = true;
  northMainBlue.receiveShadow = true;
  // 主楼北翼全幅白色脊梁 + 西侧斜山墙收边 + 中庭北檐收边
  const mainRidgeCoping = new THREE.Mesh(new THREE.BoxGeometry(91.8, 0.72, 1.05), whiteTrimMat);
  mainRidgeCoping.position.set(-0.25, topH + 0.34, zNorth + 0.45);
  mainRidgeCoping.castShadow = true;
  const northWestCoping = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.85, northSlopeLen + 0.4), whiteTrimMat);
  northWestCoping.position.set(-45.48, northMidY + 0.44, northMidZ);
  northWestCoping.rotation.x = slopeTiltX;
  const courtNorthRim = new THREE.Mesh(new THREE.BoxGeometry(45.5, 0.65, 1.0), whiteTrimMat);
  courtNorthRim.position.set(-2.5, westRoofH + 0.32, zNorthEave + 0.15);
  wrap.add(northMainBlue, mainRidgeCoping, northWestCoping, courtNorthRim);

  // 3) 北后侧独立人字形灰花岗岩三角翼（严格匹配 GIS 北侧内收轮廓 x∈[-42.5, +42.5], z∈[-42.7, -24.5]）
  // 北外坡 (-42.7,0)->(-33.6,27.8) 为 72° 陡倾干挂浅灰花岗岩立面；南内坡与主楼间为 6 层倒三角 (∇) 玻璃采光中庭 + 第二道平行钴蓝斜屋面！
  const rearHalfW = 42.5;
  const rearW = rearHalfW * 2; // 85.0m (x = -42.5 .. +42.5)
  const rearNorthZ = -42.7;
  const rearApexZ = -33.6;
  const rearSouthFootZ = -24.5;
  const rearApexH = 27.8;

  const rearAFrameShape = new THREE.Shape();
  rearAFrameShape.moveTo(rearNorthZ, 0);
  rearAFrameShape.lineTo(rearSouthFootZ, 0);
  rearAFrameShape.lineTo(rearApexZ, rearApexH);
  rearAFrameShape.closePath();
  const rearAFrameGeo = new THREE.ExtrudeGeometry(rearAFrameShape, { depth: rearW, bevelEnabled: false });
  rearAFrameGeo.rotateY(-Math.PI / 2);
  rearAFrameGeo.translate(rearHalfW, 0, 0); // x = -42.5 .. +42.5
  const rearAFrameMesh = reg(new THREE.Mesh(rearAFrameGeo, [graniteMat, graniteMat]));
  rearAFrameMesh.castShadow = true;

  // 北外立面精细收边：顶部白色脊梁 + 东西斜边石材压顶 + 5 道水平干挂石材暗缝线 + 底部灰石勒脚与居中北侧入口门洞
  const rearNorthRunZ = rearApexZ - rearNorthZ; // 9.1m
  const rearNorthLen = Math.hypot(rearNorthRunZ, rearApexH);
  const rearNorthTiltX = -Math.atan2(rearApexH, rearNorthRunZ); // 面向北 -Z 上仰 71.9°
  const rearRidgeCoping = new THREE.Mesh(new THREE.BoxGeometry(rearW + 0.4, 0.72, 1.05), whiteTrimMat);
  rearRidgeCoping.position.set(0, rearApexH + 0.28, rearApexZ);
  rearRidgeCoping.castShadow = true;
  wrap.add(rearRidgeCoping);

  for (const sx of [-rearHalfW + 0.48, rearHalfW - 0.48]) {
    const northSlopeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.42, rearNorthLen + 0.3), whiteTrimMat);
    northSlopeTrim.position.set(sx, rearApexH * 0.5, (rearNorthZ + rearApexZ) * 0.5 - 0.12);
    northSlopeTrim.rotation.x = rearNorthTiltX;
    wrap.add(northSlopeTrim);
  }
  const stoneSeamMat = getCachedSolidMat('#6b737c', 0.78, 0.04);
  for (const ry of [4.6, 9.2, 13.8, 18.4, 23.0]) {
    const rz = rearNorthZ + (ry / rearApexH) * rearNorthRunZ - 0.08;
    const seam = new THREE.Mesh(new THREE.BoxGeometry(rearW - 1.8, 0.16, 0.16), stoneSeamMat);
    seam.position.set(0, ry, rz);
    wrap.add(seam);
  }
  const northPlinth = new THREE.Mesh(new THREE.BoxGeometry(rearW + 0.2, 1.35, 0.9), stoneSeamMat);
  northPlinth.position.set(0, 0.68, rearNorthZ + 0.25);
  const northDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(11.6, 4.1, 0.85), graniteMat);
  northDoorFrame.position.set(0, 2.05, rearNorthZ + 0.65);
  const northDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(9.8, 3.4, 0.35), darkPortalMat);
  northDoorGlass.position.set(0, 1.72, rearNorthZ + 0.22);
  wrap.add(northPlinth, northDoorFrame, northDoorGlass);

  // 北后翼第二道平行朝南钴蓝斜屋面（z=-33.6, y=27.8 -> z=-24.0, y=24.28，与主楼蓝顶完全平行！）
  const rearRoofSpanZ = zNorth - rearApexZ; // 9.6m
  const rearRoofDropY = slopeRate * rearRoofSpanZ; // ~3.52m
  const rearRoofEndY = rearApexH - rearRoofDropY; // ~24.28m
  const rearRoofLen = Math.hypot(rearRoofSpanZ, rearRoofDropY);
  const rearRoofMidY = (rearApexH + rearRoofEndY) * 0.5;
  const rearRoofMidZ = (rearApexZ + zNorth) * 0.5;
  const rearBlueSlope = new THREE.Mesh(new THREE.BoxGeometry(rearW - 0.8, 0.42, rearRoofLen + 0.2), cobaltRoofMat);
  rearBlueSlope.position.set(0, rearRoofMidY + 0.18, rearRoofMidZ);
  rearBlueSlope.rotation.x = slopeTiltX;
  rearBlueSlope.castShadow = true;
  rearBlueSlope.receiveShadow = true;
  wrap.add(rearBlueSlope);

  for (const sx of [-rearHalfW + 0.45, rearHalfW - 0.45]) {
    const rearBlueTrim = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.72, rearRoofLen + 0.3), whiteTrimMat);
    rearBlueTrim.position.set(sx, rearRoofMidY + 0.36, rearRoofMidZ);
    rearBlueTrim.rotation.x = slopeTiltX;
    wrap.add(rearBlueTrim);
  }

  // 倒三角 (∇) 6 层玻璃采光中庭缝（东西两端严格内切于斜边 (-33.6,27.8)->(-24.5,0) 与主楼北墙 z=-24.0 之间！）
  const cleftHalfW = rearHalfW - 0.45; // 42.05m，微退于东西花岗岩山墙内侧 0.45m 形成真实阴影
  const cleftShape = new THREE.Shape();
  cleftShape.moveTo(rearApexZ + 0.15, rearApexH - 0.25);
  cleftShape.lineTo(rearSouthFootZ, 0);
  cleftShape.lineTo(zNorth + 0.1, 0);
  cleftShape.lineTo(zNorth + 0.1, rearRoofEndY - 0.05);
  cleftShape.closePath();
  const cleftGeo = new THREE.ExtrudeGeometry(cleftShape, { depth: cleftHalfW * 2, bevelEnabled: false });
  cleftGeo.rotateY(-Math.PI / 2);
  cleftGeo.translate(cleftHalfW, 0, 0);
  const cleftMesh = new THREE.Mesh(cleftGeo, curtainMat);
  cleftMesh.receiveShadow = true;
  wrap.add(cleftMesh);

  // 东西两端倒三角玻璃幕墙内嵌水平楼层横档（5 层）与竖向铝合金立梃（精确裁切零穿出！）
  const cleftSpandrelMat = getCachedSolidMat('#395256', 0.45, 0.48);
  const cleftMullionMat = getCachedSolidMat('#cad3d8', 0.38, 0.55);
  const diagRunZ = rearSouthFootZ - rearApexZ; // 9.1m
  for (const sideSign of [-1, 1]) {
    const ex = sideSign * (cleftHalfW + 0.06);
    for (const fy of [4.4, 8.8, 13.2, 17.6, 22.0]) {
      const zDiag = rearSouthFootZ - (fy / rearApexH) * diagRunZ;
      const zEnd = zNorth - 0.05;
      const zSpan = zEnd - zDiag;
      if (zSpan > 0.6) {
        const spBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, zSpan), cleftSpandrelMat);
        spBar.position.set(ex, fy, (zDiag + zEnd) * 0.5);
        wrap.add(spBar);
      }
    }
    for (const mz of [-31.6, -29.6, -27.6, -25.6]) {
      const yBot = Math.max(0.25, ((rearSouthFootZ - mz) / diagRunZ) * rearApexH);
      const yTop = rearApexH - slopeRate * (mz - rearApexZ) - 0.2;
      if (yTop - yBot > 0.8) {
        const vMul = new THREE.Mesh(new THREE.BoxGeometry(0.16, yTop - yBot, 0.14), cleftMullionMat);
        vMul.position.set(ex, (yBot + yTop) * 0.5, mz);
        wrap.add(vMul);
      }
    }
  }

  // =========================================================================
  // (D) 西立面（x=-46.0，面向 016文津楼与田径场）：暖赭背墙 + 9×6 白色立体方格网（对照 校园景观_昭文馆_01.jpg！）
  // =========================================================================
  const westCourtBg = new THREE.Mesh(new THREE.BoxGeometry(0.35, 18.6, 35.5), ochreWallMat);
  westCourtBg.position.set(-46.06, 10.6, 7.5);
  wrap.add(westCourtBg);
  for (let row = 0; row <= 6; row += 1) {
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.42, 35.8), whiteTrimMat);
    hBar.position.set(-46.12, 1.3 + row * 3.1, 7.5);
    wrap.add(hBar);
  }
  for (let col = 0; col <= 9; col += 1) {
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.52, 18.8, 0.42), whiteTrimMat);
    vBar.position.set(-46.12, 10.6, -10.2 + col * 3.94);
    wrap.add(vBar);
  }

  return { bodyMesh: southLeftCore, highlightMeshes };
}

// 2) 扬子津 016文津楼（正东 +X 朝向孔子像与昭文纵轴：3 列 6F 竖肋板翼 + 东侧 4 根 15° 巨型斜柱架空 2F 白色石材门桥 + 金字“文 津 楼”）
export function buildYangzijinWenjinBuilding(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const creamWall = cloneFacadeMat(mats.wallMat, '#eae6dc', { cellWidth: 2.2, coolRatio: 0.42 });
  const whiteStoneMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#e6e3db'),
    bumpMap: stoneBump,
    bumpScale: 0.04,
    roughness: 0.72,
  }), 2.6, 0.70);
  const darkBandMat = getCachedSolidMat('#4c545c', 0.72, 0.04);
  const glassMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#486e82'),
    emissive: '#1b313e',
    emissiveIntensity: 0.14,
    roughness: 0.14,
    metalness: 0.48,
    envMapIntensity: 1.9,
  });

  // 裁剪 GIS 轮廓东挑段（x > 156），使 6F 实心主体不包含东侧架空门桥脚印
  const cosA = Math.cos(-obb.angle);
  const sinA = Math.sin(-obb.angle);
  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  const highlightMeshes = [];
  const addBox = (u, v, w, d, y0, h, mat = creamWall) =>
    addUvBox(wrap, u, v, w, d, y0, h, mat, mats.roofCapMat, mats.plinthMat, highlightMeshes);

  // ① 三列东西向并行 6F 教学板翼（u∈[-62, +36]，总高 21.6m，中间留双采光内院）+ 西侧竖向连廊
  const mainBody = addBox(-13.0, -44.0, 96.0, 26.0, 0.72, 20.9); // 北翼
  addBox(-13.0, 0.0, 96.0, 24.0, 0.72, 20.9);                    // 中翼
  addBox(-13.0, 44.0, 96.0, 26.0, 0.72, 20.9);                   // 南翼
  addBox(-46.0, 0.0, 24.0, 110.0, 0.72, 20.9);                   // 西连廊
  addBox(24.0, 0.0, 18.0, 110.0, 0.72, 20.9);                    // 东连廊主体
  // 东面三翼端对比深灰带与玻璃楼梯间
  for (const vz of [-44.0, 44.0]) {
    const cornerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.55, 20.4, 8.6), glassMat);
    cornerGlass.position.set(35.15, 11.2, vz);
    const band = new THREE.Mesh(new THREE.BoxGeometry(20.0, 3.8, 26.8), darkBandMat);
    band.position.set(25.2, 19.6, vz);
    wrap.add(cornerGlass, band);
    // 翼楼正面密集竖向白肋条
    for (let ri = -3; ri <= 3; ri += 1) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.45, 20.6, 0.45), whiteStoneMat);
      rib.position.set(35.15, 11.2, vz + ri * 3.4);
      wrap.add(rib);
    }
  }

  // ② 东侧标志性架空 2F 白色石材阶梯门桥（u∈[+35, +62.5], v∈[-17, +17], y=6.8..14.0m）
  const bridgeBox = new THREE.Mesh(new THREE.BoxGeometry(26.5, 7.0, 33.0), whiteStoneMat);
  bridgeBox.position.set(49.2, 10.5, 0);
  bridgeBox.castShadow = true;
  bridgeBox.receiveShadow = true;
  wrap.add(bridgeBox);
  highlightMeshes.push(bridgeBox);
  // 门桥上下水平窗带 + 背面斜切蓝灰玻璃连廊
  const bridgeRibbon = new THREE.Mesh(new THREE.BoxGeometry(26.8, 2.8, 33.3), glassMat);
  bridgeRibbon.position.set(49.2, 10.5, 0);
  const backSlope = new THREE.Mesh(new THREE.BoxGeometry(10.0, 6.2, 28.0), glassMat);
  backSlope.position.set(37.2, 16.4, 0);
  backSlope.rotation.z = -0.42;
  wrap.add(bridgeRibbon, backSlope);

  // 4 根外倾 ~15° 巨型斜方柱架空支撑门桥（底层完全通透！）
  for (const pz of [-12.5, -4.4, 4.4, 12.5]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.5, 7.6, 1.5), whiteStoneMat);
    col.position.set(57.5, 3.5, pz);
    col.rotation.z = -0.26; // 向东外倾约 15°
    col.castShadow = true;
    wrap.add(col);
  }
  // 门桥正东立面透明金色大字“文 津 楼”
  const wjSign = createSignMesh('文 津 楼', 'granite_gold', 12.5, 3.2, { transparent: true });
  wjSign.rotation.y = Math.PI / 2;
  wjSign.position.set(62.65, 12.4, 0);
  const entrySteps = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.55, 22.0), whiteStoneMat);
  entrySteps.position.set(36.5, 0.28, 0);
  const lobbyDoor = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 14.0), darkPortalMat);
  lobbyDoor.position.set(33.2, 2.5, 0);
  wrap.add(wjSign, entrySteps, lobbyDoor);

  return { bodyMesh: mainBody, highlightMeshes, extraWallMat: creamWall };
}

// 3) 扬子津 036文体馆（体育）（平屋顶大悬挑镂空格栅檐 + 正南 +Z / 正东 +X 4 层通高圆柱柱廊 + 西面水平钢百叶，彻底移除假拱顶与脱体 14.6m 红砖棚）
export function buildYangzijinSportsCenter(bGroup, obb, darkPortalMat, stoneBump) {
  const stoneMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#d2d5d8'),
    bumpMap: stoneBump,
    bumpScale: 0.05,
    roughness: 0.74,
  }), 3.0, 0.68);
  const darkSteelMat = getCachedSolidMat('#454d56', 0.45, 0.52);
  const roofDarkMat = getCachedSolidMat('#58626c', 0.72, 0.25);
  const glassMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#3a5568'),
    emissive: '#14222c',
    emissiveIntensity: 0.14,
    roughness: 0.14,
    metalness: 0.46,
    envMapIntensity: 1.85,
  });

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  const highlightMeshes = [];
  const reg = (m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    wrap.add(m);
    highlightMeshes.push(m);
    return m;
  };

  const L = Math.max(180, obb.length - 4);
  const W = Math.max(96, obb.width - 4);
  const H = 15.6;

  // 主体退进内墙（留出南/东 5.5m 宽 4 层通高大柱廊进深）
  const core = reg(new THREE.Mesh(new THREE.BoxGeometry(L - 10, H, W - 10), stoneMat));
  core.position.set(-2.5, H * 0.5, -2.5);
  // 顶层通长深色高窗带
  const clerestory = new THREE.Mesh(new THREE.BoxGeometry(L - 9.2, 3.2, W - 9.2), glassMat);
  clerestory.position.set(-2.5, H - 2.6, -2.5);
  wrap.add(clerestory);

  // 四周夸张大悬挑镂空钢梁平屋檐（平屋顶，绝无弧形拱壳！）
  const eaveRimN = reg(new THREE.Mesh(new THREE.BoxGeometry(L + 8, 1.35, 7.5), stoneMat));
  eaveRimN.position.set(0, H + 0.65, -W * 0.5);
  const eaveRimS = reg(new THREE.Mesh(new THREE.BoxGeometry(L + 8, 1.35, 8.5), stoneMat));
  eaveRimS.position.set(0, H + 0.65, W * 0.5);
  const eaveRimW = reg(new THREE.Mesh(new THREE.BoxGeometry(7.5, 1.35, W + 8), stoneMat));
  eaveRimW.position.set(-L * 0.5, H + 0.65, 0);
  const eaveRimE = reg(new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.35, W + 8), stoneMat));
  eaveRimE.position.set(L * 0.5, H + 0.65, 0);
  const roofFlat = new THREE.Mesh(new THREE.BoxGeometry(L - 4, 0.8, W - 4), roofDarkMat);
  roofFlat.position.set(0, H + 0.45, 0);
  roofFlat.receiveShadow = true;
  wrap.add(roofFlat);
  // 南挑檐镂空钢梁格栅条
  for (let gx = -L * 0.46; gx <= L * 0.46; gx += 7.5) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.9, 8.6), darkSteelMat);
    beam.position.set(gx, H + 0.3, W * 0.5);
    wrap.add(beam);
  }

  // 正南 (+Z) 与正东 (+X) 4 层通高浅灰圆柱柱廊阵列
  for (let cx = -L * 0.44; cx <= L * 0.44; cx += 11.5) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, H, 12), stoneMat);
    col.position.set(cx, H * 0.5, W * 0.5 + 1.2);
    col.castShadow = true;
    wrap.add(col);
  }
  for (let cz = -W * 0.40; cz <= W * 0.40; cz += 12.0) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, H, 12), stoneMat);
    col.position.set(L * 0.5 + 1.2, H * 0.5, cz);
    col.castShadow = true;
    wrap.add(col);
  }

  // 正南中轴深凹通高玻璃门厅 + 宽大入口石台阶 + 透明金字“文 体 馆”
  const southSteps = new THREE.Mesh(new THREE.BoxGeometry(44.0, 0.9, 9.0), stoneMat);
  southSteps.position.set(0, 0.45, W * 0.5 + 3.8);
  southSteps.receiveShadow = true;
  const southEntryGlass = new THREE.Mesh(new THREE.BoxGeometry(36.0, 9.6, 0.6), darkPortalMat);
  southEntryGlass.position.set(0, 5.2, W * 0.5 - 7.3);
  const gymSign = createSignMesh('文 体 馆', 'granite_gold', 12.5, 3.0, { transparent: true });
  gymSign.position.set(0, H + 0.65, W * 0.5 + 4.35);
  wrap.add(southSteps, southEntryGlass, gymSign);

  // 西立面 (-X)：大面积横向深灰钢百叶格栅 + 两侧内倾梯形剪力墙
  const westLouver = new THREE.Mesh(new THREE.BoxGeometry(0.8, 10.5, W * 0.52), darkSteelMat);
  westLouver.position.set(-L * 0.5 + 2.2, 7.6, 0);
  wrap.add(westLouver);
  for (const side of [-1, 1]) {
    const shear = new THREE.Mesh(new THREE.BoxGeometry(3.2, H, 16.0), stoneMat);
    shear.position.set(-L * 0.5 + 2.0, H * 0.5, side * (W * 0.36));
    shear.rotation.x = -side * 0.08;
    wrap.add(shear);
  }

  // 东立面 (+X)：深灰巨幅装饰板 + 3 跨高挑门洞
  const eastPanel = new THREE.Mesh(new THREE.BoxGeometry(0.75, 11.2, 34.0), darkSteelMat);
  eastPanel.position.set(L * 0.5 - 2.2, 8.2, 0);
  const eastDoor = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.2, 22.0), darkPortalMat);
  eastDoor.position.set(L * 0.5 - 2.0, 3.6, 0);
  wrap.add(eastPanel, eastDoor);

  return { bodyMesh: core, highlightMeshes };
}

// 4) 扬子津三座核心学院合院楼（005知行楼朝 -X、006学行楼朝 +X、013力行楼朝 -X）：暖米白框架 + 1F 砖红内退基座 + 顶层镂空花架 + 入口侧 3–4F 灰石方柱大门框与金字楼名
export function buildYangzijinCollegeHall(bGroup, ring, obb, mats, darkPortalMat, stoneBump, { frontDir = -1, label = '力行楼' }) {
  const terracottaBaseMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#8e483c'),
    bumpMap: stoneBump,
    bumpScale: 0.06,
    roughness: 0.84,
  }), 3.8, 0.72);
  const creamWall = cloneFacadeMat(mats.wallMat, '#e5e0d4', { cellWidth: 2.3, coolRatio: 0.36 });
  const graniteMat = getCachedSolidMat('#b8b7b2', 0.74, 0.04);
  const trimWhiteMat = getCachedSolidMat('#ece8de', 0.72, 0.04);
  const stairGlassMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#4a7286'),
    roughness: 0.16,
    metalness: 0.44,
    envMapIntensity: 1.8,
  });

  // 1F 砖红基座（高 3.8m）+ 2–6F 暖米白主体（至 21.6m）
  const part = createExtrudedPart(ring, null, 3.8, 21.6, {
    ...mats,
    plinthMat: terracottaBaseMat,
    wallMat: creamWall,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 3.72, 0.36, 0.45, trimWhiteMat));
  bGroup.add(createPerimeterBand(ring, 21.45, 0.85, 0.46, trimWhiteMat));
  const highlightMeshes = [part.bodyMesh];

  // 局部对齐入口侧（frontDir = +1 正东，-1 正西）
  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  const wingFrontX = frontDir * (obb.length * 0.5 + 0.6);
  // 从真实多边形中线（v = 0）处查询内凹庭院墙面 u 坐标，确保门廊/立柱/台阶紧贴墙体
  const cosC = Math.cos(-obb.angle);
  const sinC = Math.sin(-obb.angle);
  const localRing = ring.map(([x, z]) => {
    const dx = x - obb.cx;
    const dz = z - obb.cz;
    return [dx * cosC - dz * sinC, dx * sinC + dz * cosC];
  });
  let frontX = wingFrontX;
  let bestU = frontDir > 0 ? -Infinity : Infinity;
  for (let i = 0; i < localRing.length; i += 1) {
    const [u1, v1] = localRing[i];
    const [u2, v2] = localRing[(i + 1) % localRing.length];
    if ((v1 <= 0 && v2 >= 0) || (v2 <= 0 && v1 >= 0)) {
      const span = v2 - v1;
      const t = Math.abs(span) > 1e-4 ? -v1 / span : 0.5;
      const u = u1 + (u2 - u1) * t;
      if (frontDir > 0 ? u > bestU : u < bestU) bestU = u;
    }
  }
  if (Number.isFinite(bestU)) frontX = bestU;
  // 3–4F 高大灰石方柱门框 + 宽台阶 + 竖排金字楼名
  const portHeader = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.2, 22.0), graniteMat);
  portHeader.position.set(frontX + frontDir * 1.8, 12.6, 0);
  portHeader.castShadow = true;
  wrap.add(portHeader);
  for (const pz of [-9.2, -3.2, 3.2, 9.2]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.15, 11.8, 1.15), graniteMat);
    col.position.set(frontX + frontDir * 3.8, 5.9, pz);
    col.castShadow = true;
    wrap.add(col);
  }
  const steps = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.65, 23.0), graniteMat);
  steps.position.set(frontX + frontDir * 2.6, 0.32, 0);
  steps.receiveShadow = true;
  const entryDoor = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 12.0), darkPortalMat);
  entryDoor.position.set(frontX + frontDir * 0.22, 2.4, 0);
  const vSign = createSignMesh(label, 'transparent_gold_vert', 3.0, 9.4, { transparent: true });
  vSign.rotation.y = frontDir > 0 ? Math.PI / 2 : -Math.PI / 2;
  vSign.position.set(wingFrontX + frontDir * 0.4, 15.2, obb.width * 0.34);
  wrap.add(steps, entryDoor, vSign);

  // 转角通高蓝灰玻璃楼梯间 + 屋顶白色混凝土镂空花架（pergola）
  const stairGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, 18.8, 4.6), stairGlassMat);
  stairGlass.position.set(wingFrontX + frontDir * 0.2, 11.4, -obb.width * 0.34);
  wrap.add(stairGlass);
  const pergLen = obb.length * 0.56;
  for (let i = -3; i <= 3; i += 1) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, obb.width * 0.72), trimWhiteMat);
    bar.position.set((i / 3) * pergLen * 0.45, 23.8, 0);
    wrap.add(bar);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: creamWall };
}

// =========================================================================
// 二、瘦西湖校区旗舰建筑
// =========================================================================

// 5) 瘦西湖 039敬文图书馆（对齐 -4.6° + 消除双门廊叠加 + 4 角独立通高灰圆柱 + 1F 深灰槽面 + 2–3F 银灰格网 + 4F 圆拱窗 + 单层金字门楣 + 起坡玻璃中庭天窗）
export function buildShouxiJingwenLibrary(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const darkPlinthMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#7a8086'),
    bumpMap: stoneBump,
    bumpScale: 0.06,
    roughness: 0.86,
  }), 3.8, 0.72);
  const silverGridMat = cloneFacadeMat(mats.wallMat, '#b8bec4', { cellWidth: 2.0, coolRatio: 0.45 });
  const creamArchWall = cloneFacadeMat(mats.wallMat, '#eef0ec', { cellWidth: 2.2, coolRatio: 0.35 });
  const whiteTrimMat = getCachedSolidMat('#f0f1ed', 0.68, 0.04);
  const colGrayMat = getCachedSolidMat('#9ca2a8', 0.72, 0.04);
  const skylightMat = new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(),
    roughness: 0.12,
    metalness: 0.38,
    envMapIntensity: 1.85,
  });

  // 对齐真实倾角 -4.6°（rotation.y = -obb.angle = +4.6°）
  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz - 2.4); // 扣除南凸 5.2m 门厅脚印后主体中心偏北约 2.4m
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  const highlightMeshes = [];
  const W = 45.6;
  const D = 51.4;

  // 1F 深灰横槽基座（0 -> 3.8m）+ 2–3F 乳白主体（3.8 -> 10.9m）+ 4F 连续乳白光面带（10.9 -> 14.4m，消除拱窗后背方窗冲突）
  const smooth4fMat = getCachedSolidMat('#eff1ed', 0.72, 0.04);
  const archFrameMat = getCachedSolidMat('#3c444c', 0.42, 0.38);
  const archGlassMat = new THREE.MeshStandardMaterial({
    color: '#546e80',
    roughness: 0.14,
    metalness: 0.24,
    envMapIntensity: 1.75,
  });
  const ribSilverMat = getCachedSolidMat('#dce2e6', 0.35, 0.40);

  const baseFloor = addUvBox(wrap, 0, 0, W, D, 0, 3.8, darkPlinthMat, mats.roofCapMat, darkPlinthMat, highlightMeshes);
  const upperBody = addUvBox(wrap, 0, 0, W, D, 3.8, 7.1, creamArchWall, mats.roofCapMat, darkPlinthMat, highlightMeshes);
  const fourthFloor = addUvBox(wrap, 0, 0, W, D, 10.9, 3.5, smooth4fMat, mats.roofCapMat, darkPlinthMat, highlightMeshes);
  const belt34 = new THREE.Mesh(new THREE.BoxGeometry(W + 0.45, 0.28, D + 0.45), whiteTrimMat);
  belt34.position.set(0, 10.92, 0);
  belt34.castShadow = true;
  wrap.add(belt34);

  // 2–3F 中段 5 跨银灰瓷砖网格立面镶板（正南 +Z，严格收于 2–3F 区间）
  const silverPanelS = new THREE.Mesh(new THREE.BoxGeometry(28.0, 6.9, 0.35), silverGridMat);
  silverPanelS.position.set(0, 7.35, D * 0.5 + 0.08);
  wrap.add(silverPanelS);

  // 屋顶檐口白框线
  const parapetTop = new THREE.Mesh(new THREE.BoxGeometry(W + 0.8, 0.95, D + 0.8), whiteTrimMat);
  parapetTop.position.set(0, 14.7, 0);
  parapetTop.castShadow = true;
  wrap.add(parapetTop);

  // 4F 标志性四分格半圆拱窗阵列（对照 039敬文图书馆.jpg：深灰外框凹槽 + 横向起拱枋 + 中竖梃 + 浅灰反光玻璃，四面共 28 扇合批为 3 DrawCall）
  const frameGeos = [];
  const glassGeos = [];
  const sillGeos = [];

  const pushArchPart = (list, geo, lx, ly, lz, ry, tx, tz) => {
    geo.translate(lx, ly, lz);
    if (ry) geo.rotateY(ry);
    geo.translate(tx, 0, tz);
    list.push(geo);
  };

  const buildArchWindowAt = (ry, tx, tz) => {
    // 上半圆深灰外框（外半径 1.24m / 内半径 1.05m，凸出墙面 0.15m 形成凹框阴影）
    const archRingShape = new THREE.Shape();
    archRingShape.absarc(0, 0, 1.24, 0, Math.PI, false);
    archRingShape.lineTo(-1.05, 0);
    archRingShape.absarc(0, 0, 1.05, Math.PI, 0, true);
    archRingShape.closePath();
    pushArchPart(
      frameGeos,
      new THREE.ExtrudeGeometry(archRingShape, { depth: 0.16, bevelEnabled: false, curveSegments: 14 }),
      0, 12.60, -0.01, ry, tx, tz
    );
    // 左/右竖框、底框
    pushArchPart(frameGeos, new THREE.BoxGeometry(0.18, 1.18, 0.16), -1.15, 12.01, 0.07, ry, tx, tz);
    pushArchPart(frameGeos, new THREE.BoxGeometry(0.18, 1.18, 0.16), 1.15, 12.01, 0.07, ry, tx, tz);
    pushArchPart(frameGeos, new THREE.BoxGeometry(2.48, 0.14, 0.16), 0, 11.46, 0.07, ry, tx, tz);
    // 横向起拱枋 + 通高竖中梃（划分下 2 方格 + 上 2 四分之一圆格）
    pushArchPart(frameGeos, new THREE.BoxGeometry(2.26, 0.10, 0.12), 0, 12.60, 0.07, ry, tx, tz);
    pushArchPart(frameGeos, new THREE.BoxGeometry(0.09, 2.28, 0.12), 0, 12.58, 0.07, ry, tx, tz);

    // 内凹灰蓝反光玻璃（凸出墙面 0.06m，退入深灰外框 0.09m）
    const archGlassShape = new THREE.Shape();
    archGlassShape.absarc(0, 0, 1.07, 0, Math.PI, false);
    archGlassShape.closePath();
    pushArchPart(
      glassGeos,
      new THREE.ExtrudeGeometry(archGlassShape, { depth: 0.06, bevelEnabled: false, curveSegments: 14 }),
      0, 12.60, 0.0, ry, tx, tz
    );
    pushArchPart(glassGeos, new THREE.BoxGeometry(2.14, 1.14, 0.06), 0, 12.03, 0.03, ry, tx, tz);

    // 乳白挑出窗台线脚
    pushArchPart(sillGeos, new THREE.BoxGeometry(2.64, 0.14, 0.28), 0, 11.35, 0.11, ry, tx, tz);
  };

  for (let i = -3; i <= 3; i += 1) {
    buildArchWindowAt(0, i * 5.2, D * 0.5);
    buildArchWindowAt(Math.PI, i * 5.2, -D * 0.5);
    buildArchWindowAt(Math.PI / 2, W * 0.5, i * 6.0);
    buildArchWindowAt(-Math.PI / 2, -W * 0.5, i * 6.0);
  }
  const archFramesMesh = new THREE.Mesh(mergeTexturedGeometries(frameGeos), archFrameMat);
  archFramesMesh.castShadow = true;
  const archGlassMesh = new THREE.Mesh(mergeTexturedGeometries(glassGeos), archGlassMat);
  const archSillsMesh = new THREE.Mesh(mergeTexturedGeometries(sillGeos), whiteTrimMat);
  wrap.add(archFramesMesh, archGlassMesh, archSillsMesh);

  // 四角通高独立 4 层灰色大圆柱（逐层配白色薄环板拉结）
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * (W * 0.5 + 0.25);
      const cz = sz * (D * 0.5 + 0.25);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 14.4, 16), colGrayMat);
      col.position.set(cx, 7.2, cz);
      col.castShadow = true;
      wrap.add(col);
      for (const ry of [3.8, 7.4, 11.0, 14.4]) {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.34, 2.6), whiteTrimMat);
        tie.position.set(cx - sx * 0.3, ry, cz - sz * 0.3);
        wrap.add(tie);
      }
    }
  }

  // 正南 (+Z) 单层浅凸礼仪门楣（精准居中于 lx=+1.8，高 4.7m，浅凸 3.0m，彻底消除旧版 6.8m 叠床架屋双门廊）
  const portX = 1.8;
  const portZ = D * 0.5 + 1.5;
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(19.6, 1.6, 3.2), colGrayMat);
  fascia.position.set(portX, 4.1, portZ);
  fascia.castShadow = true;
  wrap.add(fascia);
  for (const px of [-8.2, -3.2, 3.2, 8.2]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.6, 0.85), colGrayMat);
    pier.position.set(portX + px, 1.8, portZ + 1.0);
    pier.castShadow = true;
    wrap.add(pier);
  }
  const glassEntry = new THREE.Mesh(new THREE.BoxGeometry(12.2, 3.2, 0.4), darkPortalMat);
  glassEntry.position.set(portX, 1.9, D * 0.5 + 0.14);
  const steps = new THREE.Mesh(new THREE.BoxGeometry(21.0, 0.45, 4.6), darkPlinthMat);
  steps.position.set(portX, 0.22, portZ + 0.8);
  steps.receiveShadow = true;
  const sign = createSignMesh('敬 文 圖 書 館', 'granite_gold', 11.8, 2.1, { transparent: true });
  sign.position.set(portX, 4.15, portZ + 1.66);
  wrap.add(glassEntry, steps, sign);

  // 屋顶中央起坡蓝绿采光玻璃中庭天窗（平行楼身 + 银白脊肋与四条斜嵴铝骨）
  const atriumCurb = new THREE.Mesh(new THREE.BoxGeometry(25.0, 1.1, 27.0), whiteTrimMat);
  atriumCurb.position.set(0, 15.0, 0);
  const atriumRoof = createHipRoof(24.0, 26.0, 3.2, skylightMat);
  atriumRoof.position.set(0, 15.55, 0);
  const skyRibGeos = [];
  const aHL = 12.0 + 0.55;
  const aHW = 13.0 + 0.55;
  const aH = 3.2;
  const aRidgeHalf = Math.max(0.45, aHW - aHL * 0.82); // 沿 Z 向屋脊（aHW > aHL）
  const mainRidgeRib = new THREE.BoxGeometry(0.28, 0.24, aRidgeHalf * 2 + 0.28);
  mainRidgeRib.translate(0, 15.55 + aH + 0.04, 0);
  skyRibGeos.push(mainRidgeRib);
  const addBeamBetween = (p1, p2, thick = 0.22) => {
    const v1 = new THREE.Vector3(...p1);
    const v2 = new THREE.Vector3(...p2);
    const dir = new THREE.Vector3().subVectors(v2, v1);
    const len = dir.length();
    const bg = new THREE.BoxGeometry(thick, thick, len);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
    bg.applyQuaternion(quat);
    const mid = v1.add(v2).multiplyScalar(0.5);
    bg.translate(mid.x, mid.y, mid.z);
    skyRibGeos.push(bg);
  };
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBeamBetween([0, 15.55 + aH + 0.04, sz * aRidgeHalf], [sx * aHL, 15.55 + 0.05, sz * aHW], 0.24);
    }
  }
  const atriumRibs = new THREE.Mesh(mergeTexturedGeometries(skyRibGeos), ribSilverMat);
  wrap.add(atriumCurb, atriumRoof, atriumRibs);

  return { bodyMesh: upperBody, highlightMeshes, extraWallMat: creamArchWall, extraWallMats: [silverGridMat] };
}

// 6) 瘦西湖 017体育馆（平屋顶白墙框架 + 顶层深灰高窗带 + 正东 +X 红褐色面砖“體 育 館”门楼，修正 90° 朝向与假拱顶）
export function buildShouxiGym(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const whiteWall = cloneFacadeMat(mats.wallMat, '#e8eae6', { cellWidth: 2.4, coolRatio: 0.38 });
  const trimMat = getCachedSolidMat('#eff0ec', 0.70, 0.04);
  const redBrickMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#8d3e34'),
    bumpMap: stoneBump,
    bumpScale: 0.06,
    roughness: 0.82,
  }), 2.0, 0.72);
  const orangeTrimMat = getCachedSolidMat('#c4583c', 0.78, 0.04);
  const glassBandMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#364954'),
    roughness: 0.16,
    metalness: 0.42,
  });

  // 平屋顶主体（严格沿 8 顶点轮廓挤出，高 11.2m，绝不扣拱形穹顶！）
  const part = createExtrudedPart(ring, null, 0.72, 11.2, { ...mats, wallMat: whiteWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 11.0, 0.9, 0.48, trimMat));
  const highlightMeshes = [part.bodyMesh];

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 顶层连续深灰水平高窗带（西高主馆上部）
  const topBand = new THREE.Mesh(new THREE.BoxGeometry(43.2, 2.2, 42.4), glassBandMat);
  topBand.position.set(-4.8, 9.2, 0);
  wrap.add(topBand);

  // 正东 (+X) 面向入口广场与篮球场的 1 层平顶红褐砖门楼 + 橘红砖檐口 + 穿廊门洞 + 立体金字“體 育 館”
  const gateX = obb.length * 0.5 + 1.6;
  const gateWall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.6, 17.6), redBrickMat);
  gateWall.position.set(gateX, 2.3, 4.0);
  gateWall.castShadow = true;
  const orangeCornice = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.65, 18.2), orangeTrimMat);
  orangeCornice.position.set(gateX, 4.85, 4.0);
  const gateOpening = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.4, 7.6), darkPortalMat);
  gateOpening.position.set(gateX, 1.75, 4.0);
  const sign = createSignMesh('體 育 館', 'granite_gold', 9.2, 2.2, { transparent: true });
  sign.rotation.y = Math.PI / 2;
  // 门楼檐口 orangeCornice 顶面位于 4.85 + 0.325 = 5.175，招牌底边紧贴檐口顶面消除悬空
  sign.position.set(gateX + 1.98, 5.175 + 1.1, 4.0);
  wrap.add(gateWall, orangeCornice, gateOpening, sign);
  highlightMeshes.push(gateWall);

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: whiteWall };
}

// 7) 瘦西湖 025食堂（对照桌面 3 张东北/北立面实拍、官网 025食堂.jpg 东南角实拍及 2.5D 底图全角度精雕）
export function buildShouxiCanteen(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  // 纯米白真石漆抹灰主墙（提升 PBR 漫反射明度，无不透明外墙自发光以保持黄昏/夜间自然明暗）
  const creamWall = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#f2ede1'),
    bumpMap: stoneBump,
    bumpScale: 0.032,
    roughness: 0.84,
    metalness: 0.02,
  }), 2.4, 0.72);
  const plinthStoneMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#9ca0a4'),
    bumpMap: stoneBump,
    bumpScale: 0.055,
    roughness: 0.86,
    metalness: 0.04,
  }), 2.0, 0.72);
  const creamSolidMat = getCachedSolidMat('#f0ebe0', 0.78, 0.02);
  const bandGrayMat = getCachedSolidMat('#b4b8bc', 0.80, 0.03);
  const darkGrayFrameMat = getCachedSolidMat('#8e949a', 0.78, 0.04);
  const blueAwningMat = getCachedSolidMat('#2464a8', 0.38, 0.24);
  const blueRibMat = getCachedSolidMat('#1b4f86', 0.42, 0.28);
  const whiteMullionMat = getCachedSolidMat('#eef0ea', 0.50, 0.14);
  const darkMullionMat = getCachedSolidMat('#464c52', 0.48, 0.32);
  const stepRedMat = getCachedSolidMat('#7c342b', 0.84, 0.04);
  const concreteWallMat = getCachedSolidMat('#b0afa9', 0.88, 0.03);
  const railSteelMat = getCachedSolidMat('#d2d9df', 0.26, 0.78);
  const acUnitMat = getCachedSolidMat('#dadad3', 0.60, 0.16);
  const redDoorFrameMat = getCachedSolidMat('#9c2a24', 0.48, 0.16);
  const lobbyWallMat = new THREE.MeshStandardMaterial({
    color: '#c6bfb0',
    emissive: '#ffe6be',
    emissiveIntensity: 0.18,
    roughness: 0.86,
  });
  // 平顶灰蓝屋面接入全局降雪 uniform，冬季与其他屋顶保持一致积雪
  const roofDeckMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    color: '#889aa8',
    roughness: 0.84,
    metalness: 0.06,
  }), { blend: 0.92 });
  const canopyGlassMat = new THREE.MeshStandardMaterial({
    color: '#a8dcd4',
    emissive: '#1e3c3c',
    emissiveIntensity: 0.14,
    transparent: true,
    opacity: 0.68,
    roughness: 0.08,
    metalness: 0.28,
    side: THREE.DoubleSide,
  });
  const northEntryGlassMat = new THREE.MeshStandardMaterial({
    map: getSmoothCanteenGlassTexture('#6ca0a4'),
    emissive: '#223a3e',
    emissiveIntensity: 0.14,
    roughness: 0.10,
    metalness: 0.36,
    envMapIntensity: 1.9,
  });
  const whiteGridGlassMat = new THREE.MeshStandardMaterial({
    map: getSmoothCanteenGlassTexture('#6e979c'),
    emissive: '#263c42',
    emissiveIntensity: 0.12,
    roughness: 0.10,
    metalness: 0.36,
    envMapIntensity: 1.85,
  });
  const greenGlassMat = new THREE.MeshStandardMaterial({
    map: getSmoothCanteenGlassTexture('#689987'),
    emissive: '#1e3a30',
    emissiveIntensity: 0.12,
    roughness: 0.10,
    metalness: 0.38,
    envMapIntensity: 1.85,
  });

  const H = 11.4; // 估算：3 层主体含屋面女儿墙起算高度 11.4m
  const part = createExtrudedPart(ring, null, 0.92, H, {
    ...mats,
    wallMat: creamWall,
    plinthMat: plinthStoneMat,
    roofCapMat: roofDeckMat,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  const highlightMeshes = [part.bodyMesh];

  // 计算多边形外墙局部坐标系：原点在边中点，+Z 严格朝外，+X 为从外侧观察时的右向
  let cxSum = 0;
  let czSum = 0;
  for (const [rx, rz] of ring) {
    cxSum += rx;
    czSum += rz;
  }
  const polyCx = cxSum / Math.max(1, ring.length);
  const polyCz = czSum / Math.max(1, ring.length);
  const edgeFrame = (i) => {
    const [x1, z1] = ring[i % ring.length];
    const [x2, z2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz) || 1;
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    let nx = dz / len;
    let nz = -dx / len;
    if ((mx - polyCx) * nx + (mz - polyCz) * nz < 0) {
      nx = -nx;
      nz = -nz;
    }
    return { len, mx, mz, nx, nz, rotY: Math.atan2(nx, nz) };
  };
  const makeWallGrp = (frame) => {
    const g = new THREE.Group();
    g.position.set(frame.mx, 0, frame.mz);
    g.rotation.y = frame.rotY;
    bGroup.add(g);
    return g;
  };
  const pushBox = (list, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    if (rx) geo.rotateX(rx);
    if (ry) geo.rotateY(ry);
    if (rz) geo.rotateZ(rz);
    geo.translate(x, y, z);
    list.push(geo);
  };
  const flushGeo = (parent, list, mat, cast = false, recv = true) => {
    if (!list.length) return null;
    const m = new THREE.Mesh(mergeTexturedGeometries(list), mat);
    m.castShadow = cast;
    m.receiveShadow = recv;
    parent.add(m);
    return m;
  };
  const addWindowGrid = (parent, x, y, w, h, z, cols, rows, glassMat, mullionList, frameThick = 0.11) => {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.10), glassMat);
    pane.position.set(x, y, z);
    parent.add(pane);
    pushBox(mullionList, w + frameThick, frameThick, 0.18, x, y + h * 0.5, z + 0.03);
    pushBox(mullionList, w + frameThick, frameThick, 0.18, x, y - h * 0.5, z + 0.03);
    for (let c = 0; c <= cols; c += 1) {
      pushBox(mullionList, frameThick * 0.65, h, 0.16, x - w * 0.5 + (w * c) / cols, y, z + 0.03);
    }
    for (let r = 1; r < rows; r += 1) {
      pushBox(mullionList, w, frameThick * 0.58, 0.15, x, y - h * 0.5 + (h * r) / rows, z + 0.03);
    }
  };
  // 陡倾深蓝波纹雨棚（对照 7347...png & 791a...webp，~56° 倾角 + 竖向瓦楞筋）
  const addBlueAwning = (parent, x, yTop, w, drop = 1.48, zBase = 0.10) => {
    const aGrp = new THREE.Group();
    aGrp.position.set(x, yTop, zBase);
    const pitch = 1.00;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, drop), blueAwningMat);
    panel.position.set(0, -drop * 0.42, drop * 0.28);
    panel.rotation.x = pitch;
    panel.castShadow = true;
    aGrp.add(panel);
    const ribGeos = [];
    const ribs = Math.max(5, Math.floor(w / 0.55));
    for (let ri = 1; ri < ribs; ri += 1) {
      const rx = -w * 0.5 + (w * ri) / ribs;
      pushBox(ribGeos, 0.055, 0.18, drop * 0.98, rx, -drop * 0.42, drop * 0.30, pitch);
    }
    flushGeo(aGrp, ribGeos, blueRibMat);
    const capGeo = new THREE.BoxGeometry(0.08, 0.14, drop);
    const capL = new THREE.Mesh(capGeo, creamSolidMat);
    capL.position.set(-w * 0.5, -drop * 0.42, drop * 0.28);
    capL.rotation.x = pitch;
    const capR = new THREE.Mesh(capGeo, creamSolidMat);
    capR.position.set(w * 0.5, -drop * 0.42, drop * 0.28);
    capR.rotation.x = pitch;
    aGrp.add(capL, capR);
    parent.add(aGrp);
  };

  // 全楼统一米白女儿墙压顶与顶沿深灰装饰细带
  bGroup.add(createPerimeterBand(ring, H - 0.05, 0.65, 0.48, creamSolidMat));
  bGroup.add(createPerimeterBand(ring, 10.86, 0.34, 0.22, darkGrayFrameMat));

  const fNorthMain = edgeFrame(0);
  const fNeStep = edgeFrame(1);
  const fNeNorth = edgeFrame(2);
  const fEast = edgeFrame(3);
  const fSouth = edgeFrame(4);
  const fSwEast = edgeFrame(5);
  const fSwSouth = edgeFrame(6);
  const fSwWest = edgeFrame(7);

  // =========================================================================
  // 1) 东北凸出翼北面（Edge 2，11.66m：竖挂校徽餐厅牌 + 陡倾蓝波纹雨棚 + 5列白格大窗）
  // =========================================================================
  {
    const g = makeWallGrp(fNeNorth);
    const L = fNeNorth.len;
    const hw = L * 0.5;
    const mWhite = [];
    const mGray = [];
    const mDark = [];
    const mCream = [];
    const mAc = [];

    // 东北翼略高女儿墙冠状（匹配 7347...png，同样覆雪）
    const crownWall = new THREE.Mesh(new THREE.BoxGeometry(L + 0.36, 0.86, 12.2), creamSolidMat);
    crownWall.position.set(0, H + 0.38, -6.05);
    crownWall.castShadow = true;
    crownWall.receiveShadow = true;
    const crownTop = new THREE.Mesh(new THREE.BoxGeometry(L + 0.42, 0.08, 12.26), roofDeckMat);
    crownTop.position.set(0, H + 0.85, -6.05);
    crownTop.receiveShadow = true;
    g.add(crownWall, crownTop);
    highlightMeshes.push(crownWall);
    pushBox(mDark, L + 0.44, 0.32, 0.24, 0, 10.95, 0.14);

    // 1F 浅灰大框柱 + 门楣横梁 + 米白凹进底墙
    pushBox(mDark, 1.10, 4.10, 0.44, -hw + 0.55, 2.05, 0.12);
    pushBox(mDark, 1.10, 4.10, 0.44, hw - 0.55, 2.05, 0.12);
    pushBox(mDark, L + 0.2, 0.68, 0.46, 0, 3.82, 0.14);
    addWindowGrid(g, 0.1, 2.25, 1.75, 2.10, 0.06, 2, 3, whiteGridGlassMat, mWhite, 0.09);
    addWindowGrid(g, 2.55, 2.25, 1.75, 2.10, 0.06, 2, 3, whiteGridGlassMat, mWhite, 0.09);
    // 1F 贴墙浅绿金属门（平齐不外凸厚盒）
    const sideDoor = new THREE.Mesh(new THREE.BoxGeometry(1.38, 2.30, 0.08), greenGlassMat);
    sideDoor.position.set(-2.5, 1.50, 0.04);
    const doorStep = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.30, 0.72), plinthStoneMat);
    doorStep.position.set(-2.5, 0.15, 0.36);
    g.add(sideDoor, doorStep);
    pushBox(mAc, 0.78, 0.54, 0.34, 4.15, 1.85, 0.22);

    // 2F 左右对称两扇窄窗；3F 5列白框大幕墙 + 陡倾深蓝波纹雨棚
    pushBox(mCream, L + 0.1, 6.75, 0.14, 0, 7.55, 0.04);
    addWindowGrid(g, -1.75, 5.45, 1.55, 1.85, 0.12, 2, 2, whiteGridGlassMat, mWhite, 0.09);
    addWindowGrid(g, 2.15, 5.45, 1.55, 1.85, 0.12, 2, 2, whiteGridGlassMat, mWhite, 0.09);
    addWindowGrid(g, 0.45, 8.60, 5.55, 3.40, 0.14, 5, 3, whiteGridGlassMat, mWhite, 0.10);
    addBlueAwning(g, 0.45, 10.65, 4.65, 1.48, 0.14);

    // 东北转角竖挂招牌（从外侧北向观察在左侧 -X 贴近东北角，延伸至顶沿深灰带下方）
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(1.66, 6.45, 0.14), darkGrayFrameMat);
    signBack.position.set(-hw + 1.15, 7.52, 0.22);
    signBack.castShadow = true;
    const vSign = createSignMesh('瘦西湖校区学生餐厅', 'vertical_yzu_canteen', 1.56, 6.35, { transparent: false });
    vSign.position.set(-hw + 1.15, 7.52, 0.31);
    g.add(signBack, vSign);

    flushGeo(g, mWhite, whiteMullionMat);
    flushGeo(g, mGray, bandGrayMat);
    flushGeo(g, mDark, darkGrayFrameMat, true);
    flushGeo(g, mCream, creamSolidMat);
    flushGeo(g, mAc, acUnitMat, true);
  }

  // =========================================================================
  // 2) 主北立面（Edge 0，45.70m：宽阔通高白格玻璃中庭 + 透明钢化玻璃雨棚主入口 + 西北灰带长翼）
  // =========================================================================
  {
    const g = makeWallGrp(fNorthMain);
    const L = fNorthMain.len;
    const hw = L * 0.5;
    const mWhite = [];
    const mGray = [];
    const mDark = [];
    const mSteel = [];

    // 右端紧邻东北折墙：宽幅 1F–3F 明亮白框玻璃中庭（9.2m）
    addWindowGrid(g, -hw + 4.9, 6.00, 9.0, 9.85, 0.10, 7, 7, whiteGridGlassMat, mWhite, 0.11);

    // 主北入口（浅色明亮门厅 + 红框双门 + 透明钢化玻璃拉杆雨棚）
    const entX = -hw + 12.6;
    const lobbyBack = new THREE.Mesh(new THREE.BoxGeometry(6.0, 3.55, 0.12), lobbyWallMat);
    lobbyBack.position.set(entX, 2.05, 0.03);
    const rFrame = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.85, 0.16), redDoorFrameMat);
    rFrame.position.set(entX, 1.72, 0.10);
    const rGlass = new THREE.Mesh(new THREE.BoxGeometry(3.55, 2.25, 0.19), northEntryGlassMat);
    rGlass.position.set(entX, 1.72, 0.11);
    const rMull = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.28, 0.22), redDoorFrameMat);
    rMull.position.set(entX, 1.72, 0.12);
    const entStep = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.34, 1.9), plinthStoneMat);
    entStep.position.set(entX, 0.17, 0.95);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.10, 2.65), canopyGlassMat);
    canopy.position.set(entX, 4.02, 1.32);
    g.add(lobbyBack, rFrame, rGlass, rMull, entStep, canopy);
    pushBox(mSteel, 6.5, 0.14, 0.14, entX, 4.02, 2.62);
    pushBox(mSteel, 0.14, 0.14, 2.65, entX - 3.2, 4.02, 1.32);
    pushBox(mSteel, 0.14, 0.14, 2.65, entX + 3.2, 4.02, 1.32);
    for (const sx of [-2.4, -0.8, 0.8, 2.4]) {
      pushBox(mSteel, 0.06, 0.06, 2.72, entX + sx, 4.70, 1.20, 0.52);
    }
    addWindowGrid(g, entX, 7.65, 5.6, 6.0, 0.10, 5, 4, whiteGridGlassMat, mWhite, 0.11);

    // 西北长翼（x = -hw + 16.0 .. hw - 0.6）：米白主墙 + 2F 连续中灰水平带 + 整齐白框窗
    const wingStart = -hw + 16.2;
    const wingEnd = hw - 0.6;
    const wingW = wingEnd - wingStart;
    const wingCx = (wingStart + wingEnd) * 0.5;
    pushBox(mGray, wingW, 3.15, 0.14, wingCx, 5.55, 0.06);
    pushBox(mDark, wingW, 0.34, 0.22, wingCx, 10.95, 0.12);
    for (let x = wingStart + 1.8; x < wingEnd - 1.2; x += 3.9) {
      addWindowGrid(g, x, 2.30, 2.9, 2.45, 0.08, 3, 2, whiteGridGlassMat, mWhite, 0.09);
      pushBox(mGray, 0.55, 3.05, 0.22, x - 1.9, 2.25, 0.10);
      addWindowGrid(g, x, 5.55, 2.85, 2.05, 0.15, 3, 2, whiteGridGlassMat, mWhite, 0.09);
      addWindowGrid(g, x, 8.95, 2.90, 2.40, 0.10, 3, 2, whiteGridGlassMat, mWhite, 0.09);
    }

    flushGeo(g, mWhite, whiteMullionMat);
    flushGeo(g, mGray, bandGrayMat);
    flushGeo(g, mDark, darkGrayFrameMat);
    flushGeo(g, mSteel, railSteelMat);
  }

  // 东北翼西折过渡短墙（Edge 1）
  {
    const g = makeWallGrp(fNeStep);
    const mDark = [];
    pushBox(mDark, fNeStep.len + 0.1, 0.68, 0.32, 0, 3.82, 0.10);
    pushBox(mDark, fNeStep.len + 0.1, 0.34, 0.22, 0, 10.95, 0.10);
    flushGeo(g, mDark, darkGrayFrameMat);
  }

  // =========================================================================
  // 3) 东主立面（Edge 3，45.97m：东北蓝棚 + 北红棚室外梯 + 中段五柱红阶门廊 + 东南红阶大梯）
  //    外侧观察：+X = 北 (v3)，-X = 南 (v4)
  // =========================================================================
  {
    const g = makeWallGrp(fEast);
    const L = fEast.len;
    const hw = L * 0.5;
    const mWhite = [];
    const mGray = [];
    const mDark = [];
    const mCream = [];
    const mRed = [];
    const mConc = [];
    const mSteel = [];
    const mAc = [];

    // 段 A（+10.5 .. +23.0）：东北凸出翼东立面（避开窗户玻璃侧挂空调 + 2–3F 玻璃幕墙 + 陡倾蓝波纹雨棚）
    pushBox(mDark, 12.6, 0.68, 0.40, hw - 6.3, 3.82, 0.14);
    pushBox(mDark, 1.05, 4.10, 0.40, hw - 0.52, 2.05, 0.14);
    pushBox(mDark, 0.90, 4.10, 0.40, hw - 12.15, 2.05, 0.14);
    pushBox(mDark, 12.4, 0.32, 0.24, hw - 6.3, 10.95, 0.14);
    // 2 台紧凑空调外机挂在实体柱壁旁（不压挡玻璃窗）
    pushBox(mAc, 0.72, 0.50, 0.34, hw - 10.9, 2.15, 0.26);
    pushBox(mAc, 0.72, 0.50, 0.34, hw - 10.9, 3.00, 0.26);
    addWindowGrid(g, hw - 6.2, 7.35, 6.45, 5.85, 0.12, 5, 4, whiteGridGlassMat, mWhite, 0.10);
    addBlueAwning(g, hw - 6.2, 10.65, 5.45, 1.44, 0.14);

    // 段 B（+4.5 .. +10.5）：北室外混凝土楼梯（由北向南升至 2F）+ 带立柱支撑的“皇歌餐饮|瘦西湖餐厅”红棚
    const nStairX = hw - 15.5;
    for (let si = 0; si < 11; si += 1) {
      const sh = 0.32 + si * 0.32;
      const sx = hw - 13.0 - si * 0.46;
      pushBox(mConc, 0.48, sh, 2.02, sx, sh * 0.5, 1.04);
      pushBox(mRed, 0.49, 0.06, 2.06, sx, sh + 0.01, 1.04);
    }
    // 扶手顺踏步方向升高（x 减小高度升，rotZ = -0.608），配双横杆、顶平台横杆与 6 根接地立柱
    pushBox(mSteel, 5.62, 0.068, 0.068, hw - 15.3, 2.92, 2.02, 0, 0, -0.608);
    pushBox(mSteel, 5.58, 0.042, 0.042, hw - 15.3, 2.46, 2.02, 0, 0, -0.608);
    pushBox(mSteel, 1.35, 0.068, 0.068, hw - 18.25, 4.52, 2.02);
    pushBox(mSteel, 1.32, 0.042, 0.042, hw - 18.25, 4.06, 2.02);
    for (const [px, y0, y1] of [
      [hw - 13.0, 0.32, 1.32],
      [hw - 14.15, 1.12, 2.12],
      [hw - 15.3, 1.92, 2.92],
      [hw - 16.45, 2.72, 3.72],
      [hw - 17.6, 3.52, 4.52],
      [hw - 18.85, 3.52, 4.52],
    ]) {
      pushBox(mSteel, 0.052, y1 - y0, 0.052, px, (y0 + y1) * 0.5, 2.02);
    }
    // 红棚抬高至 y=4.78m 并改用斜撑壁挂托架，彻底避让楼梯与扶手
    const redAwning = new THREE.Mesh(new THREE.BoxGeometry(3.15, 1.06, 1.55), redDoorFrameMat);
    redAwning.position.set(hw - 13.8, 4.78, 0.86);
    redAwning.castShadow = true;
    const redSign = createSignMesh('皇歌餐饮|瘦西湖餐厅', 'red_canteen_awning', 3.05, 0.96, { transparent: false });
    redSign.position.set(hw - 13.8, 4.78, 1.65);
    g.add(redAwning, redSign);
    pushBox(mDark, 0.08, 0.08, 1.55, hw - 15.1, 4.02, 0.80, -0.44);
    pushBox(mDark, 0.08, 0.08, 1.55, hw - 12.5, 4.02, 0.80, -0.44);
    // 退台处对齐清晰的 2F/3F 灰带与淡绿窗（消除错位重叠）
    pushBox(mGray, 6.0, 2.35, 0.14, nStairX, 6.20, 0.04);
    pushBox(mGray, 6.0, 2.25, 0.14, nStairX, 9.65, 0.04);
    addWindowGrid(g, nStairX, 6.20, 3.4, 1.65, 0.14, 3, 2, greenGlassMat, mWhite, 0.08);
    addWindowGrid(g, nStairX, 9.65, 3.4, 1.65, 0.14, 3, 2, greenGlassMat, mWhite, 0.08);

    // 段 C（-14.5 .. +4.5）：中段凸出主入口柱廊体量（proud +1.45m，5 方柱 + 红砖阶 + 居中红框玻璃双门 + 2F 绿玻连窗）
    const midX = -5.0;
    const midW = 19.0;
    const midProj = 1.45;
    pushBox(mCream, midW, 7.65, midProj, midX, 7.82, midProj * 0.5);
    pushBox(mCream, midW + 0.2, 0.95, midProj + 0.2, midX, 11.82, midProj * 0.5);
    // 南北侧返回墙 2–3F 竖叠宽绿窗
    for (const side of [-1, 1]) {
      const rPane = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.25, 1.05), greenGlassMat);
      rPane.position.set(midX + side * (midW * 0.5 + 0.03), 5.65, midProj * 0.55);
      const rPane3 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.85, 1.05), greenGlassMat);
      rPane3.position.set(midX + side * (midW * 0.5 + 0.03), 9.15, midProj * 0.55);
      g.add(rPane, rPane3);
    }
    // 1F 深砖红三级踏步平台 + 明亮内厅 + 居中于开间的深酒红玻璃双门（绝不挤撞柱子）
    pushBox(mRed, midW + 1.0, 0.20, 2.85, midX, 0.10, 1.35);
    pushBox(mRed, midW + 0.6, 0.20, 2.35, midX, 0.30, 1.10);
    pushBox(mRed, midW + 0.2, 0.20, 1.95, midX, 0.50, 0.90);
    const eastLobby = new THREE.Mesh(new THREE.BoxGeometry(midW - 2.2, 3.35, 0.14), lobbyWallMat);
    eastLobby.position.set(midX, 2.25, 0.06);
    g.add(eastLobby);
    // 5 根中灰底方柱（带柱脚基座）
    const colXs = [];
    for (let pi = 0; pi < 5; pi += 1) {
      const px = midX - midW * 0.44 + (midW * 0.88 * pi) / 4;
      colXs.push(px);
      pushBox(mGray, 0.86, 0.24, 0.86, px, 0.72, midProj - 0.18);
      pushBox(mGray, 0.70, 2.20, 0.70, px, 1.92, midProj - 0.18);
      pushBox(mCream, 0.68, 1.25, 0.68, px, 3.60, midProj - 0.18);
    }
    // 3 扇居中对齐于中/次开间的深红框玻璃双门 + 第 4 跨落地绿玻窗（补齐北跨立面避免留白）
    for (const bi of [0, 1, 2]) {
      const dx = (colXs[bi] + colXs[bi + 1]) * 0.5;
      const df = new THREE.Mesh(new THREE.BoxGeometry(2.65, 2.55, 0.12), redDoorFrameMat);
      df.position.set(dx, 1.88, 0.14);
      const dg = new THREE.Mesh(new THREE.BoxGeometry(2.25, 2.20, 0.14), greenGlassMat);
      dg.position.set(dx, 1.88, 0.16);
      const mull = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.25, 0.16), redDoorFrameMat);
      mull.position.set(dx, 1.88, 0.18);
      g.add(df, dg, mull);
    }
    addWindowGrid(g, (colXs[3] + colXs[4]) * 0.5, 2.02, 2.95, 2.35, 0.14, 3, 2, greenGlassMat, mDark, 0.08);
    // 2F 4 跨宽幅淡青绿玻连窗 + 3F 窄竖对窗
    for (let bi = 0; bi < 4; bi += 1) {
      const bx = midX - 6.6 + bi * 4.4;
      addWindowGrid(g, bx, 5.75, 3.7, 2.75, midProj + 0.04, 3, 2, greenGlassMat, mDark, 0.08);
      addWindowGrid(g, bx - 0.9, 9.10, 1.05, 2.15, midProj + 0.04, 1, 2, greenGlassMat, mDark, 0.07);
      addWindowGrid(g, bx + 0.9, 9.10, 1.05, 2.15, midProj + 0.04, 1, 2, greenGlassMat, mDark, 0.07);
    }

    // 段 D（-23.0 .. -14.5）：东南转角宽横带 + 标志性红砖踏步双跑室外楼梯（南低北高直达 2F）
    const seX = -hw + 4.25;
    pushBox(mGray, 8.6, 3.50, 0.12, seX, 1.75, 0.04);
    pushBox(mGray, 8.6, 2.35, 0.12, seX, 6.10, 0.04);
    pushBox(mGray, 8.6, 2.05, 0.12, seX, 9.55, 0.04);
    addWindowGrid(g, -hw + 5.6, 2.45, 1.00, 1.05, 0.12, 2, 2, greenGlassMat, mDark, 0.07);
    addWindowGrid(g, -hw + 5.6, 6.15, 1.00, 1.25, 0.12, 2, 2, greenGlassMat, mDark, 0.07);
    addWindowGrid(g, -hw + 5.6, 9.55, 1.00, 1.25, 0.12, 2, 2, greenGlassMat, mDark, 0.07);
    pushBox(mWhite, 0.14, 11.2, 0.14, -hw + 8.35, 5.6, 0.15);

    const stairZ = 1.18;
    const stairW = 2.05;
    for (let si = 0; si < 7; si += 1) {
      const sh = 0.24 + si * 0.23;
      const sx = -hw + 0.85 + si * 0.36;
      pushBox(mConc, 0.38, Math.max(0.08, sh - 0.06), stairW, sx, (sh - 0.06) * 0.5, stairZ);
      pushBox(mRed, 0.40, 0.07, stairW + 0.04, sx, sh - 0.03, stairZ);
    }
    pushBox(mConc, 1.55, 1.62, stairW, -hw + 4.08, 0.81, stairZ);
    pushBox(mRed, 1.58, 0.07, stairW + 0.04, -hw + 4.08, 1.65, stairZ);
    for (let si = 0; si < 7; si += 1) {
      const sh = 1.92 + si * 0.24;
      const sx = -hw + 5.02 + si * 0.36;
      pushBox(mConc, 0.38, sh - 0.06, stairW, sx, (sh - 0.06) * 0.5, stairZ);
      pushBox(mRed, 0.40, 0.07, stairW + 0.04, sx, sh - 0.03, stairZ);
    }
    pushBox(mConc, 1.5, 3.55, stairW, -hw + 8.05, 1.77, stairZ);
    // 2F 楼梯平台平齐内凹深红框绿玻双门（替代突兀厚红平板）
    const seDf = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.32, 0.08), redDoorFrameMat);
    seDf.position.set(-hw + 8.35, 4.71, 0.04);
    const seDg = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.02, 0.09), greenGlassMat);
    seDg.position.set(-hw + 8.35, 4.71, 0.055);
    const seMull = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.05, 0.10), redDoorFrameMat);
    seMull.position.set(-hw + 8.35, 4.71, 0.065);
    g.add(seDf, seDg, seMull);
    // 平滑混凝土斜梁托底（消除阶梯锯齿缝隙）
    pushBox(mConc, 2.95, 0.28, stairW + 0.06, -hw + 2.05, 0.88, stairZ, 0, 0, 0.534);
    pushBox(mConc, 3.12, 0.28, stairW + 0.06, -hw + 6.08, 2.58, stairZ, 0, 0, 0.651);
    const outerRailZ = stairZ + stairW * 0.5 - 0.06;
    // 上下扶手与中平台水平双横杆精确接通（扶手面统一离踏步 +1.00m）
    pushBox(mSteel, 2.86, 0.068, 0.068, -hw + 2.075, 1.965, outerRailZ, 0, 0, 0.534);
    pushBox(mSteel, 2.84, 0.042, 0.042, -hw + 2.075, 1.50, outerRailZ, 0, 0, 0.534);
    pushBox(mSteel, 1.62, 0.068, 0.068, -hw + 4.08, 2.69, outerRailZ);
    pushBox(mSteel, 1.56, 0.042, 0.042, -hw + 4.08, 2.22, outerRailZ);
    pushBox(mSteel, 3.08, 0.068, 0.068, -hw + 6.08, 3.62, outerRailZ, 0, 0, 0.651);
    pushBox(mSteel, 3.06, 0.042, 0.042, -hw + 6.08, 3.15, outerRailZ, 0, 0, 0.651);
    pushBox(mSteel, 1.48, 0.068, 0.068, -hw + 8.03, 4.55, outerRailZ);
    for (const [px, y0, y1] of [
      [-hw + 0.85, 0.24, 1.24],
      [-hw + 2.075, 0.96, 1.965],
      [-hw + 3.30, 1.69, 2.69],
      [-hw + 3.82, 1.69, 2.69],
      [-hw + 4.34, 1.69, 2.69],
      [-hw + 4.86, 1.69, 2.69],
      [-hw + 6.08, 2.62, 3.62],
      [-hw + 7.30, 3.55, 4.55],
      [-hw + 8.75, 3.55, 4.55],
    ]) {
      pushBox(mSteel, 0.052, y1 - y0, 0.052, px, (y0 + y1) * 0.5, outerRailZ);
    }
    // 东南女儿墙顶标志性白色通信天线与避雷针（紧贴 fEast 南端，匹配 025食堂.jpg）
    for (const [mx, mh] of [[-hw + 1.2, 4.6], [-hw + 3.4, 3.8], [-hw + 5.6, 3.2]]) {
      pushBox(mSteel, 0.13, mh, 0.13, mx, H + 0.6 + mh * 0.5, -0.35);
      pushBox(mWhite, 0.24, 1.25, 0.12, mx, H + 0.6 + mh * 0.68, -0.22);
    }

    flushGeo(g, mWhite, whiteMullionMat);
    flushGeo(g, mGray, bandGrayMat);
    flushGeo(g, mDark, darkGrayFrameMat, true);
    flushGeo(g, mCream, creamSolidMat, true);
    flushGeo(g, mRed, stepRedMat, true);
    flushGeo(g, mConc, concreteWallMat, true);
    flushGeo(g, mSteel, railSteelMat);
    flushGeo(g, mAc, acUnitMat, true);
  }

  // =========================================================================
  // 4) 南主立面（Edge 4，41.92m：灰白横带 + 东南窄条竖向绿玻楼梯窗 + 中段 2–3F 绿玻幕墙）
  // =========================================================================
  {
    const g = makeWallGrp(fSouth);
    const L = fSouth.len;
    const hw = L * 0.5;
    const mWhite = [];
    const mGray = [];
    const mDark = [];
    const mSteel = [];

    pushBox(mGray, L, 3.50, 0.12, 0, 1.75, 0.03);
    pushBox(mGray, L, 2.35, 0.12, 0, 6.10, 0.03);
    pushBox(mGray, L, 2.05, 0.12, 0, 9.55, 0.03);

    // 紧邻东南转角：窄条 1 列通高淡青绿玻璃楼梯间条窗（实景比例约 1.1m 宽）
    addWindowGrid(g, hw - 2.6, 6.10, 1.12, 10.3, 0.13, 1, 8, greenGlassMat, mWhite, 0.07);
    // 1F 高位方格铁窗（东南转角）
    addWindowGrid(g, hw - 6.2, 2.55, 1.25, 1.05, 0.12, 2, 2, greenGlassMat, mDark, 0.07);

    // 中段 2–3F 大面积白框淡青绿玻璃幕墙（7 列）+ 1F 入口深灰雨棚
    addWindowGrid(g, 0.8, 7.35, 18.0, 6.05, 0.12, 7, 4, greenGlassMat, mWhite, 0.09);
    const sCanopy = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.34, 2.55), darkGrayFrameMat);
    sCanopy.position.set(0.8, 3.72, 1.28);
    sCanopy.castShadow = true;
    const sDoor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.90, 0.24), redDoorFrameMat);
    sDoor.position.set(0.8, 1.75, 0.08);
    g.add(sCanopy, sDoor);

    addWindowGrid(g, -hw + 5.8, 6.10, 4.4, 1.95, 0.12, 3, 2, greenGlassMat, mWhite, 0.08);
    addWindowGrid(g, -hw + 5.8, 9.55, 4.4, 1.85, 0.12, 3, 2, greenGlassMat, mWhite, 0.08);
    // 南女儿墙顶天线杆
    pushBox(mSteel, 0.12, 4.0, 0.12, hw - 4.5, H + 2.6, -0.35);

    flushGeo(g, mWhite, whiteMullionMat);
    flushGeo(g, mGray, bandGrayMat);
    flushGeo(g, mDark, darkGrayFrameMat);
    flushGeo(g, mSteel, railSteelMat);
  }

  // =========================================================================
  // 5) 西南 3F 过街翼（Edges 5–7）+ 浅米白 4F 屋顶机房（贴近西南角）
  // =========================================================================
  for (const [fWing, hasPortal] of [[fSwEast, true], [fSwSouth, false], [fSwWest, true]]) {
    const g = makeWallGrp(fWing);
    const mWhite = [];
    const mGray = [];
    pushBox(mGray, fWing.len, 2.35, 0.12, 0, 6.10, 0.03);
    pushBox(mGray, fWing.len, 2.05, 0.12, 0, 9.55, 0.03);
    if (hasPortal && fWing.len >= 6.8) {
      const pw = Math.min(5.4, fWing.len * 0.56);
      const portal = new THREE.Mesh(new THREE.BoxGeometry(pw, 3.55, 0.36), darkPortalMat);
      portal.position.set(0, 1.78, 0.04);
      g.add(portal);
    }
    addWindowGrid(g, 0, 6.10, Math.min(4.2, fWing.len * 0.55), 1.90, 0.12, 3, 2, greenGlassMat, mWhite, 0.08);
    addWindowGrid(g, 0, 9.55, Math.min(4.2, fWing.len * 0.55), 1.80, 0.12, 3, 2, greenGlassMat, mWhite, 0.08);
    flushGeo(g, mWhite, whiteMullionMat);
    flushGeo(g, mGray, bandGrayMat);
  }

  // 4F 屋顶机房（浅米白真石漆，紧靠西南翼顶角，离散白框方格窗）
  {
    const phGrp = new THREE.Group();
    phGrp.position.set(ring[5][0] - 4.4, H, ring[5][1] - 0.6);
    phGrp.rotation.y = fSouth.rotY;
    const mWhite = [];
    const phBody = new THREE.Mesh(new THREE.BoxGeometry(9.8, 3.2, 7.8), creamSolidMat);
    phBody.position.y = 1.6;
    phBody.castShadow = true;
    phBody.receiveShadow = true;
    const phRoof = new THREE.Mesh(new THREE.BoxGeometry(10.1, 0.18, 8.1), roofDeckMat);
    phRoof.position.y = 3.28;
    phRoof.receiveShadow = true;
    phGrp.add(phBody, phRoof);
    for (const wx of [-2.8, 0, 2.8]) {
      addWindowGrid(phGrp, wx, 2.15, 2.0, 1.15, 3.92, 2, 1, greenGlassMat, mWhite, 0.07);
      addWindowGrid(phGrp, wx, 2.15, 2.0, 1.15, -3.92, 2, 1, greenGlassMat, mWhite, 0.07);
    }
    flushGeo(phGrp, mWhite, whiteMullionMat);
    bGroup.add(phGrp);
    highlightMeshes.push(phBody);
  }

  // =========================================================================
  // 6) 西侧背立面（Edges 8–10，临念四桥路，米白底墙 + 灰带 + 整齐白框窗与后勤门）
  // =========================================================================
  for (let ei = 8; ei < ring.length; ei += 1) {
    const fW = edgeFrame(ei);
    if (fW.len < 5) continue;
    const g = makeWallGrp(fW);
    const mWhite = [];
    const mGray = [];
    pushBox(mGray, fW.len, 2.35, 0.12, 0, 6.10, 0.03);
    pushBox(mGray, fW.len, 2.05, 0.12, 0, 9.55, 0.03);
    const bays = Math.max(1, Math.floor(fW.len / 5.5));
    for (let bi = 0; bi < bays; bi += 1) {
      const bx = -fW.len * 0.5 + (fW.len * (bi + 0.5)) / bays;
      addWindowGrid(g, bx, 6.10, 2.7, 1.85, 0.12, 2, 2, whiteGridGlassMat, mWhite, 0.08);
      addWindowGrid(g, bx, 9.55, 2.7, 1.85, 0.12, 2, 2, whiteGridGlassMat, mWhite, 0.08);
    }
    if (ei === 10) {
      const rearDoor = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 0.22), darkGrayFrameMat);
      rearDoor.position.set(0, 1.55, 0.08);
      g.add(rearDoor);
    }
    flushGeo(g, mWhite, whiteMullionMat);
    flushGeo(g, mGray, bandGrayMat);
  }

  // =========================================================================
  // 7) 屋顶采光天窗条、厨房排烟管道与 HVAC 机组（估算）
  // =========================================================================
  {
    const roofGrp = new THREE.Group();
    roofGrp.position.set(obb.cx, H, obb.cz);
    roofGrp.rotation.y = -obb.angle;
    const mEquip = [];
    const mDuct = [];
    for (const tz of [-5.5, 4.5]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.55, 2.2), whiteGridGlassMat);
      strip.position.set(2.5, 0.28, tz);
      roofGrp.add(strip);
    }
    for (const [ex, ez] of [[-5.0, -9.0], [9.5, -8.5], [10.5, 8.0], [-1.0, 9.0]]) {
      pushBox(mEquip, 3.6, 1.45, 2.4, ex, 0.72, ez);
    }
    pushBox(mDuct, 12.0, 0.65, 0.75, 2.0, 0.45, -10.5);
    pushBox(mDuct, 10.0, 0.65, 0.75, 1.0, 0.45, 10.5);
    flushGeo(roofGrp, mEquip, bandGrayMat, true);
    flushGeo(roofGrp, mDuct, railSteelMat);
    bGroup.add(roofGrp);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: creamWall };
}

// 8) 瘦西湖 007化学化工学院（正东 +X U 形前庭：6 根白色凹槽方柱 2F 门廊 + 通高玻璃厅 + 4–5F 4 柱古典凉廊与三角山花 + 翼端青绿玻璃楼梯间）
export function buildShouxiChemistryHall(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const darkBaseMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#6d7176'),
    bumpMap: stoneBump,
    bumpScale: 0.06,
    roughness: 0.88,
  }), 3.6, 0.72);
  const creamClassicWall = cloneFacadeMat(mats.wallMat, '#e5dfcf', { cellWidth: 2.3, coolRatio: 0.25 });
  const whiteClassicMat = getCachedSolidMat('#f0ede3', 0.72, 0.04);
  const tealStairMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#4a8e88'),
    roughness: 0.14,
    metalness: 0.44,
    envMapIntensity: 1.9,
  });

  const part = createExtrudedPart(ring, null, 3.6, 18.0, {
    ...mats,
    plinthMat: darkBaseMat,
    wallMat: creamClassicWall,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 3.55, 0.35, 0.46, whiteClassicMat));
  bGroup.add(createPerimeterBand(ring, 17.85, 0.82, 0.56, whiteClassicMat));
  const highlightMeshes = [part.bodyMesh];

  // 正东 (+X) U 形凹院背墙（x≈20.0, z≈159.5），对齐倾角 -4.3°
  const wrap = new THREE.Group();
  wrap.position.set(20.0, 0, 159.5);
  wrap.rotation.y = (4.3 * Math.PI) / 180;
  bGroup.add(wrap);

  // 1–2F 6 根白色古典方柱宏伟门廊 + 内退通高 2F 玻璃大厅
  const portSlab = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.0, 22.8), whiteClassicMat);
  portSlab.position.set(2.8, 7.6, 0);
  portSlab.castShadow = true;
  const portSteps = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.65, 24.0), darkBaseMat);
  portSteps.position.set(3.4, 0.32, 0);
  portSteps.receiveShadow = true;
  const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6.8, 17.6), darkPortalMat);
  lobbyGlass.position.set(0.2, 3.8, 0);
  wrap.add(portSlab, portSteps, lobbyGlass);
  for (const cz of [-9.8, -5.8, -2.0, 2.0, 5.8, 9.8]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.88, 7.2, 0.88), whiteClassicMat);
    col.position.set(4.8, 3.8, cz);
    col.castShadow = true;
    wrap.add(col);
  }

  // 4–5F 4 柱古典挑空凉廊 + 齿饰三角山花
  const entab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.95, 17.6), whiteClassicMat);
  entab.position.set(2.0, 18.0, 0);
  const ped = createPediment(18.2, 3.4, 3.6, whiteClassicMat);
  ped.rotation.y = Math.PI / 2;
  ped.position.set(2.2, 18.45, 0);
  wrap.add(entab, ped);
  for (const cz of [-6.8, -2.3, 2.3, 6.8]) {
    const uCol = new THREE.Mesh(new THREE.BoxGeometry(0.75, 6.6, 0.75), whiteClassicMat);
    uCol.position.set(3.2, 14.3, cz);
    uCol.castShadow = true;
    wrap.add(uCol);
  }

  // 南北双东翼端头青绿玻璃转角楼梯间
  for (const [tx, tz] of [[10.2, -26.0], [16.8, 26.0]]) {
    const sg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 16.8, 4.4), tealStairMat);
    sg.position.set(tx, 9.2, tz);
    wrap.add(sg);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: creamClassicWall };
}

// 9) 瘦西湖 022文科楼 & 023理科楼（姊妹青砖红瓦外廊教学楼：恢复双红瓦四坡屋顶 + 南向 2–3F 花瓶栏杆外廊 + 居中 3F 穿堂门楼）
export function buildShouxiTwinBrickHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { label = '文 科 楼', railColor = '#f0eee8' }) {
  const redTileMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getRoofTexture('#b54b38'),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.09,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.86,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.96 });
  const brickWall = cloneFacadeMat(mats.wallMat, '#7c848c', { cellWidth: 2.2, coolRatio: 0.2 });
  const railMat = new THREE.MeshStandardMaterial({ color: railColor, roughness: 0.76 });
  const trimWhite = getCachedSolidMat('#ecebe4', 0.74, 0.04);

  const part = createExtrudedPart(ring, null, 0.72, 10.8, { ...mats, wallMat: brickWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 10.65, 0.42, 0.55, trimWhite));
  const highlightMeshes = [part.bodyMesh];

  // 严格恢复完整红瓦四坡屋顶（豁免 fillRatio < 0.74 降级）
  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  const mainW = obb.width * 0.82;
  const mainRoof = createHipRoof(obb.length * 0.96, mainW, 3.4, redTileMat);
  mainRoof.position.set(0, 10.95, 0);
  wrap.add(mainRoof);

  // 正南 (+Z) 2–3F 通长外敞走廊与特色花瓶栏杆 + 居中 3F 穿堂门楼（严格贴合中段真实南墙，绝不脱墙）
  const southZ = Math.max(3.8, findSouthWallZAtX(ring, obb.cx, obb.cz + mainW * 0.5) - obb.cz);
  for (const fy of [4.2, 7.6]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(obb.length * 0.72, 0.24, 1.6), trimWhite);
    slab.position.set(0, fy, southZ + 0.6);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(obb.length * 0.70, 0.92, 0.22), railMat);
    rail.position.set(0, fy + 0.55, southZ + 1.25);
    wrap.add(slab, rail);
  }
  // 居中 3 层穿堂式方柱门楼 + “文科楼 / 理科楼”牌匾
  const gateBox = new THREE.Mesh(new THREE.BoxGeometry(11.4, 7.2, 3.2), trimWhite);
  gateBox.position.set(0, 7.4, southZ + 1.1);
  gateBox.castShadow = true;
  const gateRoof = createHipRoof(12.2, 4.2, 1.8, redTileMat);
  gateRoof.position.set(0, 11.05, southZ + 1.1);
  wrap.add(gateBox, gateRoof);
  for (const px of [-4.4, -1.6, 1.6, 4.4]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.0, 0.75), trimWhite);
    pier.position.set(px, 2.0, southZ + 2.2);
    pier.castShadow = true;
    wrap.add(pier);
  }
  const gateDoor = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.2, 0.35), darkPortalMat);
  gateDoor.position.set(0, 1.8, southZ + 0.15);
  // 横排三字匾额置于门廊挑檐上方白墙面
  const hSign = createSignMesh(label, 'library_sign', 7.4, 1.45, { transparent: false });
  hSign.position.set(0, 5.05, southZ + 2.76);
  wrap.add(gateDoor, hSign);

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: brickWall };
}

// 10) 瘦西湖 065教育科学院（修正为实景 3 层 11.8m 暖水泥灰古典立面 + 3F 半圆拱顶窗阵列 + 正南居中 3 跨方柱入口门厅与红石台阶）
export function buildShouxiEduScienceHall(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const warmGrayWall = cloneFacadeMat(mats.wallMat, '#bbb9b2', { cellWidth: 2.3, coolRatio: 0.24 });
  const stuccoTrim = getCachedSolidMat('#cdcbc4', 0.78, 0.04);
  const redStepMat = getCachedSolidMat('#9c5244', 0.84, 0.04);

  const H = 11.8;
  const part = createExtrudedPart(ring, null, 0.8, H, { ...mats, wallMat: warmGrayWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H - 0.15, 0.65, 0.62, stuccoTrim));
  bGroup.add(createPerimeterBand(ring, H + 0.45, 0.72, 0.38, stuccoTrim));
  const highlightMeshes = [part.bodyMesh];

  // 正南 (+Z) 中央入口（精准对齐 [49.6..65.4, -147.4]）+ 3F 经典半圆拱窗阵列
  const wrap = new THREE.Group();
  wrap.position.set(57.4, 0, -147.5);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 底层 4 根扁方石柱 3 跨平檐内凹门厅 + 3 级红石台阶
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.95, 2.8), stuccoTrim);
  lintel.position.set(0, 4.1, 1.0);
  lintel.castShadow = true;
  const steps = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.55, 3.4), redStepMat);
  steps.position.set(0, 0.28, 1.6);
  steps.receiveShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(10.8, 3.2, 0.35), darkPortalMat);
  door.position.set(0, 1.9, -0.1);
  wrap.add(lintel, steps, door);
  for (const px of [-7.2, -2.5, 2.5, 7.2]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.72, 3.9, 0.72), stuccoTrim);
    col.position.set(px, 2.0, 2.0);
    col.castShadow = true;
    wrap.add(col);
  }

  // 3F 半圆拱顶窗与竖向古典壁柱（沿中轴入口段及左右延伸）
  for (let i = -8; i <= 8; i += 1) {
    const wx = i * 4.6;
    const zOff = Math.abs(i) <= 1 ? 0.35 : -2.6;
    const wBox = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.5, 0.28), darkPortalMat);
    wBox.position.set(wx, 9.2, zOff);
    const wArch = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.3, 12, 1, false, 0, Math.PI), darkPortalMat);
    wArch.rotation.z = Math.PI / 2;
    wArch.rotation.y = Math.PI / 2;
    wArch.position.set(wx, 9.95, zOff);
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.45, H - 0.8, 0.36), stuccoTrim);
    pil.position.set(wx + 2.3, H * 0.5, zOff - 0.06);
    wrap.add(wBox, wArch, pil);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: warmGrayWall };
}

// =========================================================================
// 三、扬子津校区两大核心学生食堂实景精雕（019润园西食堂 & 035津园东食堂）
// =========================================================================

// 1) 扬子津 019润园（西食堂）（严格对照 019润园（西食堂）.jpg、42_食堂广场_360.jpg 与 2.5D 底图精雕）
// - 严格沿真实 26 顶点扇形轮廓建主体，东至东南 14 折线大半径弧形立面铺设深红棕宽砖柱廊 + 弧形灰白顶带 + 二层玻璃长窗与金属栏杆；
// - 东北端高起三层玻璃红砖翼楼，西南端退台三层深红砖阁楼配高窗，屋顶标志性红框压顶与蓝色格栅采光天窗；
// - 面向东侧食堂广场设“润 园”醒目金字招牌。
export function buildYangzijinRunyuanCanteen(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const plasterWall = cloneFacadeMat(mats.wallMat, '#e9e7e2', { cellWidth: 2.4, coolRatio: 0.36 });
  const redBrickMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#8d3d35'),
    bumpMap: stoneBump,
    bumpScale: 0.06,
    roughness: 0.82,
    metalness: 0.04,
  }), 2.2, 0.72);
  const whiteConcreteMat = getCachedSolidMat('#ecebe6', 0.70, 0.04);
  const stepStoneMat = getCachedSolidMat('#9c9992', 0.86, 0.04);
  const diningGlassMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#486b7e'),
    emissive: '#283d4a',
    emissiveIntensity: 0.16,
    roughness: 0.15,
    metalness: 0.44,
    envMapIntensity: 1.85,
  });
  const roofDeckMat = new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(),
    color: '#9db0c4',
    roughness: 0.42,
    metalness: 0.28,
  });
  const skylightMat = new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(),
    roughness: 0.12,
    metalness: 0.38,
    envMapIntensity: 1.9,
  });
  const railMat = getCachedSolidMat('#d5dde4', 0.34, 0.68);
  const bannerRedMat = getCachedSolidMat('#c02d28', 0.74, 0.04);

  const H2 = 8.2; // 估算：二层弧形柱廊主体高 8.2m，三层退台高至 11.4m
  const part = createExtrudedPart(ring, null, 0.72, H2, { ...mats, wallMat: plasterWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 2.5D 底图标志性整圈深红砖屋顶压顶框
  bGroup.add(createPerimeterBand(ring, H2 + 0.12, 0.62, 0.58, redBrickMat));
  const highlightMeshes = [part.bodyMesh];

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // 将真实 26 顶点投影至建筑局部坐标 (u, v)，精准沿东南弧形立面铺设深红棕砖柱廊
  const cosA = Math.cos(obb.angle);
  const sinA = Math.sin(obb.angle);
  const localPts = ring.map(([wx, wz]) => {
    const rx = wx - obb.cx;
    const rz = wz - obb.cz;
    return [rx * cosA + rz * sinA, -rx * sinA + rz * cosA];
  });

  // 逐段遍历东南大弧线（局部 u > -14 且 v > -12），严格贴合弧面生成砖柱、白混凝土梁、玻璃窗、护栏与石台阶
  let arcIdx = 0;
  for (let i = 0; i < localPts.length; i += 1) {
    const [u1, v1] = localPts[i];
    const [u2, v2] = localPts[(i + 1) % localPts.length];
    const mu = (u1 + u2) * 0.5;
    const mv = (v1 + v2) * 0.5;
    const du = u2 - u1;
    const dv = v2 - v1;
    const segLen = Math.hypot(du, dv);
    if (segLen < 3.5 || mu < -12 || mv < -12) continue;

    // 指向外部的弧面法线（东南扇弧外法线必有 nu + nv > 0）
    let nu = dv / segLen;
    let nv = -du / segLen;
    if (nu * mu + nv * mv < 0) {
      nu = -nu;
      nv = -nv;
    }
    const rotY = Math.atan2(nu, nv);

    const chord = new THREE.Group();
    chord.position.set(mu, 0, mv);
    chord.rotation.y = rotY;

    // 底层宽大弧形石材踏步 + 通透深蓝灰餐厅落地玻璃入口（杜绝死黑空洞）
    const step = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.6, 0.52, 2.3), stepStoneMat);
    step.position.set(0, 0.26, 0.85);
    step.receiveShadow = true;
    const entryBack = new THREE.Mesh(new THREE.BoxGeometry(segLen - 0.5, 3.5, 0.35), diningGlassMat);
    entryBack.position.set(0, 2.15, 0.16);

    // 2F 连续餐厅玻璃大窗 + 银灰外廊栏杆
    const win2 = new THREE.Mesh(new THREE.BoxGeometry(segLen - 0.5, 3.1, 0.32), diningGlassMat);
    win2.position.set(0, 5.95, 0.22);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen - 0.8, 0.92, 0.12), railMat);
    rail.position.set(0, 4.78, 0.95);

    // 标志性 2F/3F 弧形白色水平混凝土楼板挑梁
    const beam2 = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.7, 0.46, 1.35), whiteConcreteMat);
    beam2.position.set(0, 4.15, 0.56);
    beam2.castShadow = true;
    const beam3 = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.7, 0.52, 1.45), whiteConcreteMat);
    beam3.position.set(0, H2 - 0.2, 0.62);
    beam3.castShadow = true;

    // 深红棕宽砖柱（立于每段折线节点外沿，严格还原 019润园.jpg 与 42_360.jpg 弧形红砖柱廊！）
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.55, H2, 1.35), redBrickMat);
    pier.position.set(-segLen * 0.5, H2 * 0.5, 0.55);
    pier.castShadow = true;
    pier.receiveShadow = true;

    chord.add(step, entryBack, win2, rail, beam2, beam3, pier);
    if (arcIdx >= 2 && arcIdx <= 6) {
      const banner = new THREE.Mesh(new THREE.BoxGeometry(segLen * 0.82, 0.68, 0.12), bannerRedMat);
      banner.position.set(0, 4.76, 1.12);
      chord.add(banner);
    }
    wrap.add(chord);
    arcIdx += 1;
  }

  // ① 东北三层高起玻璃红砖翼楼（对照 42_食堂广场_360.jpg 格1 右侧）+ 西南退台三层深红砖高窗阁楼（019.jpg 左上）
  const neUpper = new THREE.Mesh(new THREE.BoxGeometry(48.0, 3.3, 24.0), redBrickMat);
  neUpper.position.set(16.0, H2 + 1.65, -24.0);
  neUpper.castShadow = true;
  neUpper.receiveShadow = true;
  const neGlassE = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.2, 20.5), diningGlassMat);
  neGlassE.position.set(40.15, H2 + 1.65, -24.0);
  const swAttic = new THREE.Mesh(new THREE.BoxGeometry(52.0, 2.8, 32.0), redBrickMat);
  swAttic.position.set(-14.0, H2 + 1.4, 2.0);
  swAttic.castShadow = true;
  swAttic.receiveShadow = true;
  const swClerestory = new THREE.Mesh(new THREE.BoxGeometry(44.0, 1.35, 0.3), diningGlassMat);
  swClerestory.position.set(-14.0, H2 + 1.55, 18.12);

  // ② 屋顶蓝灰格栅屋面 + 中央凸起采光天窗（严格对照 2.5D 底图）
  const roofGrid = new THREE.Mesh(new THREE.BoxGeometry(48.0, 0.25, 28.0), roofDeckMat);
  roofGrid.position.set(-14.0, H2 + 2.88, 2.0);
  const roofMonitor = new THREE.Mesh(new THREE.BoxGeometry(20.0, 1.35, 10.5), skylightMat);
  roofMonitor.position.set(-6.0, H2 + 3.45, -2.0);
  wrap.add(neUpper, neGlassE, swAttic, swClerestory, roofGrid, roofMonitor);
  highlightMeshes.push(neUpper, swAttic);

  // ③ 面向东偏南食堂主广场的高对比度红棕金框“润 园”牌匾（居中立于弧形顶沿醒目高度）
  const sign = createSignMesh('润  园', 'gold_brown_plaque', 11.4, 2.75, { transparent: false });
  sign.position.set(34.0, H2 + 1.45, 19.2);
  sign.rotation.y = Math.atan2(34.0, 19.2);
  wrap.add(sign);

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: plasterWall };
}

// 2) 扬子津 035津园（东食堂）（严格对照 035津园（东食堂）_01.jpg、02.jpg 与 2.5D 底图精雕）
// - 正东（+X，面向沁苑学生公寓广场）：3 层通高全幅蓝灰反光玻璃幕墙 + 细密铝杆件 + 东南/东北双侧炭灰花岗岩竖墙配竖排金字“津园”+ 东北内凹门厅；
// - 正南（+Z，面向津中路与南广场）：1–2F 米白框架开敞柱廊 + 双跑宽大室外石台阶直达 2F 餐厅 + 3F 悬挑通透玻璃幕墙盒转角包绕；
// - 西南突出米白石材附翼 + 屋顶阶梯女儿墙与格栅屋面。
export function buildYangzijinJinyuanCanteen(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const creamWall = cloneFacadeMat(mats.wallMat, '#ece8de', { cellWidth: 2.4, coolRatio: 0.40 });
  const creamStoneMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#ebe7dd'),
    bumpMap: stoneBump,
    bumpScale: 0.04,
    roughness: 0.70,
    metalness: 0.04,
  }), 2.4, 0.72);
  const charcoalMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#63686d'),
    bumpMap: stoneBump,
    bumpScale: 0.05,
    roughness: 0.76,
    metalness: 0.06,
  }), 2.4, 0.70);
  const curtainMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#4a7084'),
    emissive: '#223846',
    emissiveIntensity: 0.18,
    roughness: 0.12,
    metalness: 0.50,
    envMapIntensity: 2.0,
  });
  const mullionMat = getCachedSolidMat('#333d46', 0.42, 0.60);
  const steelMat = getCachedSolidMat('#dce2e8', 0.34, 0.72);
  const stepMat = getCachedSolidMat('#8f9397', 0.86, 0.04);
  const roofDeckMat = new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(),
    color: '#c2c8ce',
    roughness: 0.60,
    metalness: 0.18,
  });
  const bannerRedMat = getCachedSolidMat('#be2d28', 0.75, 0.04);

  const H = 11.4; // 估算：3 层高挑空现代食堂高 11.4m
  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: creamWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H + 0.25, 0.95, 0.52, creamStoneMat));
  const highlightMeshes = [part.bodyMesh];

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  // ① 正东宏伟主立面（u=+42.7, v∈[-28.1, +25.1]，严格对照 035津园_02.jpg！）
  // 3 层通高蓝灰玻璃幕墙（v∈[-16.5, +17.5]）+ 细密竖向/层间深灰铝合金杆件
  const eastCurtain = new THREE.Mesh(new THREE.BoxGeometry(0.45, 9.5, 34.2), curtainMat);
  eastCurtain.position.set(42.75, 5.45, 0.5);
  wrap.add(eastCurtain);
  for (let mv = -15.5; mv <= 16.5; mv += 2.65) {
    const vMul = new THREE.Mesh(new THREE.BoxGeometry(0.24, 9.5, 0.14), mullionMat);
    vMul.position.set(42.96, 5.45, mv);
    wrap.add(vMul);
  }
  for (const fy of [3.85, 7.15]) {
    const hMul = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 34.4), mullionMat);
    hMul.position.set(42.96, fy, 0.5);
    wrap.add(hMul);
  }
  // 东立面顶部通长米白石材檐口大梁
  const eastTopBeam = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.45, 54.0), creamStoneMat);
  eastTopBeam.position.set(42.55, H - 0.55, -1.5);
  wrap.add(eastTopBeam);

  // 东南（v∈[+17.5, +25.4]）与东北（v∈[-28.2, -21.2]）标志性通高炭灰花岗岩竖墙 + 双处竖排金字“津园”！
  for (const [vz, vw, signZ] of [[21.45, 7.9, 21.45], [-24.7, 7.0, -24.7]]) {
    const charPier = new THREE.Mesh(new THREE.BoxGeometry(1.15, H - 1.1, vw), charcoalMat);
    charPier.position.set(42.58, (H - 1.1) * 0.5 + 0.1, vz);
    charPier.castShadow = true;
    const vSign = createSignMesh('津园', 'transparent_gold_vert', 2.2, 5.2, { transparent: true });
    vSign.rotation.y = Math.PI / 2;
    vSign.position.set(43.24, 7.3, signZ);
    wrap.add(charPier, vSign);
  }
  // 东北凹入三层高挑门厅与石阶（v∈[-21.2, -16.5]）
  const nePortal = new THREE.Mesh(new THREE.BoxGeometry(0.8, 9.4, 4.8), darkPortalMat);
  nePortal.position.set(42.42, 5.1, -18.85);
  const neSteps = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.65, 8.2), stepMat);
  neSteps.position.set(43.9, 0.32, -18.85);
  neSteps.receiveShadow = true;
  wrap.add(nePortal, neSteps);

  // ② 正南广场主立面（v≈+31.4，对照 035津园_01.jpg 左侧）：
  // 3F 悬挑通高蓝灰玻璃幕墙盒（u∈[-13.8, +42.6], y=7.2..11.2m）外挑至 v=+33.4，清晰形成下方 1–2F 立体柱廊进深！
  const southUpperGlass = new THREE.Mesh(new THREE.BoxGeometry(53.0, 3.9, 2.2), curtainMat);
  southUpperGlass.position.set(12.2, 9.25, 32.35);
  const southCornerBox = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.9, 8.2), curtainMat);
  southCornerBox.position.set(38.6, 9.25, 29.2);
  wrap.add(southUpperGlass, southCornerBox);
  for (let mu = -12.5; mu <= 37.5; mu += 2.6) {
    const sMul = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.9, 0.24), mullionMat);
    sMul.position.set(mu, 9.25, 33.48);
    wrap.add(sMul);
  }

  // 1–2F 米白框架开敞柱廊（外挑 2.1m 深柱廊，玻璃内退厅位于 v=+31.55 清晰外露 + 6 根独立米白方柱位于 v=+33.25！）
  const arcadeBack = new THREE.Mesh(new THREE.BoxGeometry(39.4, 6.8, 0.36), curtainMat);
  arcadeBack.position.set(6.2, 3.7, 31.55);
  const arcadeSoffit = new THREE.Mesh(new THREE.BoxGeometry(41.5, 0.45, 2.4), creamStoneMat);
  arcadeSoffit.position.set(6.2, 7.22, 32.45);
  const arcadeMidBeam = new THREE.Mesh(new THREE.BoxGeometry(40.8, 0.55, 2.15), creamStoneMat);
  arcadeMidBeam.position.set(6.2, 3.95, 32.45);
  const southBanner = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.72, 0.14), bannerRedMat);
  southBanner.position.set(6.2, 4.55, 33.58);
  wrap.add(arcadeBack, arcadeSoffit, arcadeMidBeam, southBanner);

  for (let pi = 0; pi < 6; pi += 1) {
    const px = -12.6 + pi * 7.55;
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, 7.2, 0.95), creamStoneMat);
    col.position.set(px, 3.6, 33.25);
    col.castShadow = true;
    col.receiveShadow = true;
    wrap.add(col);
  }

  // 双跑宽大室外石台阶直达 2F 餐厅露台（对照 035津园_01.jpg 广场大台阶！）
  for (const stX of [-1.2, 13.8]) {
    const sGrp = new THREE.Group();
    sGrp.position.set(stX, 0, 33.2);
    const stepsN = 8;
    const sRun = 4.4;
    const sRise = 3.85;
    for (let si = 0; si < stepsN; si += 1) {
      const sh = sRise * (1 - si / stepsN);
      const sz = (si + 0.5) * (sRun / stepsN);
      const tread = new THREE.Mesh(new THREE.BoxGeometry(5.2, sh, sRun / stepsN + 0.08), stepMat);
      tread.position.set(0, sh * 0.5, sz);
      tread.castShadow = true;
      tread.receiveShadow = true;
      sGrp.add(tread);
    }
    const rLen = Math.hypot(sRun, sRise);
    const rTilt = Math.atan2(sRise, sRun);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, rLen), steelMat);
      rail.position.set(side * 2.55, sRise * 0.5 + 0.88, sRun * 0.5);
      rail.rotation.x = -rTilt;
      sGrp.add(rail);
    }
    wrap.add(sGrp);
  }

  // ③ 屋顶退台哑光浅灰混凝土平屋面与简洁空调机房（严格对照 jinyuan_25d.png，无多余蓝色格栅天窗）
  const rDeck = new THREE.Mesh(new THREE.BoxGeometry(68.0, 0.24, 54.0), mats.roofCapMat);
  rDeck.position.set(0, H + 0.12, -4.0);
  const rPent = new THREE.Mesh(new THREE.BoxGeometry(16.0, 1.9, 10.0), creamStoneMat);
  rPent.position.set(-12.0, H + 0.95, -14.0);
  rPent.castShadow = true;
  wrap.add(rDeck, rPent);

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: creamWall };
}

// =========================================================================
// 四、扬子津高频特色教学楼精雕（012文萃楼圆柱报告厅 & 015笃行南/北楼东方米其林）
// =========================================================================

// 1) 扬子津 012文萃楼（严格对照 012文萃楼_01.jpg、02.jpg 与官方 2.5D 底图精雕）
// - 5F 深栗红砖+米白双色平顶长板教学主翼 + 6F 中东方形红砖高塔（中央白色竖带悬挑 4 层阳台 + 顶层米白挑檐带）；
// - 底层三跨半圆拱连廊 + 东端独立标志性 3.5F 圆柱形大报告厅（深红砖底层鼓身 + 白色腰梁 + 米白高窗挑檐环 + 双层退台圆顶）。
export function buildYangzijinWencuiBuilding(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const offWhiteWall = cloneFacadeMat(mats.wallMat, '#e2e0da', { cellWidth: 2.3, coolRatio: 0.36 });
  const maroonBrickMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#7a3b36'),
    bumpMap: stoneBump,
    bumpScale: 0.06,
    roughness: 0.84,
    metalness: 0.04,
  }), 2.4, 0.72);
  const offWhiteTrimMat = getCachedSolidMat('#e5e3dc', 0.70, 0.04);
  const stepStoneMat = getCachedSolidMat('#96928c', 0.86, 0.04);
  const glassMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#4a6e82'),
    emissive: '#223846',
    emissiveIntensity: 0.14,
    roughness: 0.14,
    metalness: 0.46,
    envMapIntensity: 1.85,
  });
  const roofGrayMat = getCachedSolidMat('#788088', 0.82, 0.04);
  const railMat = getCachedSolidMat('#d5dde4', 0.36, 0.65);

  const plinthShape = shapeFromRing(ring);
  const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, { depth: 0.68, bevelEnabled: false, curveSegments: 1 });
  plinthGeo.rotateX(-Math.PI / 2);
  const plinthMesh = new THREE.Mesh(plinthGeo, stepStoneMat);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  bGroup.add(plinthMesh);

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  const highlightMeshes = [];
  const addBox = (u, v, w, d, y0, h, mat = offWhiteWall) =>
    addUvBox(wrap, u, v, w, d, y0, h, mat, mats.roofCapMat, stepStoneMat, highlightMeshes);

  // ① 西侧 5F 教学主翼（u∈[-61.5, -0.2], v∈[-8.8, +8.5], h=18.0m 平屋顶）
  const mainWing = addBox(-30.8, -0.15, 61.3, 17.3, 0.68, 17.32, offWhiteWall);
  // 两端深栗红砖段（西山墙与东接段）+ 屋顶米白女儿墙压顶
  const westBrickEnd = new THREE.Mesh(new THREE.BoxGeometry(11.5, 17.4, 17.65), maroonBrickMat);
  westBrickEnd.position.set(-55.8, 9.38, -0.15);
  westBrickEnd.castShadow = true;
  const wingParapet = new THREE.Mesh(new THREE.BoxGeometry(61.8, 0.78, 17.9), offWhiteTrimMat);
  wingParapet.position.set(-30.8, 18.25, -0.15);
  wrap.add(westBrickEnd, wingParapet);
  // 南北立面白色竖向壁柱与水平窗眉（还原 012文萃楼_01.jpg 6 开间米白网格节奏）
  for (let pi = 0; pi <= 6; pi += 1) {
    const px = -49.5 + pi * 7.8;
    for (const sz of [-8.88, 8.58]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.55, 17.2, 0.36), offWhiteTrimMat);
      pil.position.set(px, 9.3, sz);
      wrap.add(pil);
    }
  }
  // 主翼西/北侧入口室外宽石阶直通 2F 入口平台（对照 012文萃楼_01.jpg）
  const entryStair = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.8, 4.2), stepStoneMat);
  entryStair.position.set(-14.5, 0.9, -10.5);
  entryStair.receiveShadow = true;
  const entryCanopy = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.42, 3.2), offWhiteTrimMat);
  entryCanopy.position.set(-14.5, 5.2, -10.1);
  entryCanopy.castShadow = true;
  const wencuiSign = createSignMesh('文 萃 楼', 'teaching_plaque', 6.8, 1.35, { transparent: false });
  wencuiSign.rotation.y = Math.PI;
  wencuiSign.position.set(-14.5, 5.95, -11.65);
  wrap.add(entryStair, entryCanopy, wencuiSign);

  // ② 中东 6F 深栗红砖方形高塔（u∈[-0.3, +20.3], v∈[-11.1, +11.6], h=21.8m 平顶！）
  const towerBody = addBox(10.0, 0.25, 20.6, 22.7, 0.68, 21.12, maroonBrickMat);
  // 顶层 1.5 层米白宽挑檐带 + 四角白框
  const towerAttic = new THREE.Mesh(new THREE.BoxGeometry(21.1, 3.6, 23.2), offWhiteTrimMat);
  towerAttic.position.set(10.0, 20.1, 0.25);
  towerAttic.castShadow = true;
  // 南北两侧中央白色竖带 + 4 层叠加悬挑混凝土阳台（012文萃楼_01.jpg 标志）
  for (const sz of [-1, 1]) {
    const vz = sz > 0 ? 11.75 : -11.25;
    const vStrip = new THREE.Mesh(new THREE.BoxGeometry(5.6, 21.0, 0.35), offWhiteTrimMat);
    vStrip.position.set(10.0, 11.2, vz);
    wrap.add(vStrip);
    for (let bi = 0; bi < 4; bi += 1) {
      const by = 4.5 + bi * 3.5;
      const bal = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.26, 1.35), offWhiteTrimMat);
      bal.position.set(10.0, by, vz + sz * 0.65);
      bal.castShadow = true;
      const bRail = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.85, 0.12), railMat);
      bRail.position.set(10.0, by + 0.52, vz + sz * 1.24);
      const bWin = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.2, 0.26), glassMat);
      bWin.position.set(10.0, by + 1.35, vz + sz * 0.14);
      wrap.add(bal, bRail, bWin);
    }
  }
  wrap.add(towerAttic);
  highlightMeshes.push(towerBody);

  // ③ 连廊（u∈[+20.2, +32.0], v∈[-3.6, +3.6], h=11.0m：底层米白半圆拱连廊 + 2–3F 玻璃通廊）
  const linkUpper = addBox(26.1, 0.0, 12.2, 7.2, 4.1, 6.9, offWhiteWall);
  for (const sz of [-3.55, 3.55]) {
    const linkGlass = new THREE.Mesh(new THREE.BoxGeometry(10.6, 5.4, 0.28), glassMat);
    linkGlass.position.set(26.1, 7.5, sz);
    const linkDeck = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.45, 0.65), offWhiteTrimMat);
    linkDeck.position.set(26.1, 4.1, sz);
    wrap.add(linkGlass, linkDeck);
    for (let ai = 0; ai < 4; ai += 1) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.1, 0.65), offWhiteTrimMat);
      col.position.set(21.4 + ai * 3.15, 2.05, sz);
      col.castShadow = true;
      wrap.add(col);
    }
  }
  highlightMeshes.push(linkUpper);

  // ④ 东端标志性 3.5F 圆柱形大报告厅（u=+46.4, v=0.0, R=14.6m, 矮于主楼，总高 12.8m，严格对照 012文萃楼_02.jpg！）
  const rotX = 46.4;
  const rotZ = 0.0;
  // 底层 1–2F 深栗红砖鼓身（y=0.68..7.8m）+ 环向深凹两层玻璃窗与中腰白色环梁
  const drumBase = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.7, 7.2, 32), maroonBrickMat);
  drumBase.position.set(rotX, 4.28, rotZ);
  drumBase.castShadow = true;
  drumBase.receiveShadow = true;
  const drumMidRing = new THREE.Mesh(new THREE.CylinderGeometry(15.05, 15.05, 0.55, 32), offWhiteTrimMat);
  drumMidRing.position.set(rotX, 4.25, rotZ);
  // 环向 16 根深红砖壁柱 + 内退蓝灰玻璃窗带形成 012_02.jpg 节奏感
  const drumGlassBand = new THREE.Mesh(new THREE.CylinderGeometry(14.76, 14.76, 6.2, 32), glassMat);
  drumGlassBand.position.set(rotX, 4.28, rotZ);
  for (let di = 0; di < 16; di += 1) {
    const a = (di / 16) * Math.PI * 2;
    const pil = new THREE.Mesh(new THREE.BoxGeometry(1.35, 7.3, 1.35), maroonBrickMat);
    pil.position.set(rotX + Math.cos(a) * 14.55, 4.28, rotZ + Math.sin(a) * 14.55);
    pil.rotation.y = -a;
    pil.castShadow = true;
    wrap.add(pil);
  }
  // 3F 米白弧形高窗腰带（y=7.8..10.6m）+ 显著外挑白色圆环大挑檐（R=15.6m）
  const drumUpperBand = new THREE.Mesh(new THREE.CylinderGeometry(14.6, 14.6, 2.8, 32), offWhiteTrimMat);
  drumUpperBand.position.set(rotX, 9.25, rotZ);
  drumUpperBand.castShadow = true;
  const drumClerestory = new THREE.Mesh(new THREE.CylinderGeometry(14.74, 14.74, 1.2, 32), glassMat);
  drumClerestory.position.set(rotX, 9.25, rotZ);
  const drumEave = new THREE.Mesh(new THREE.CylinderGeometry(15.65, 15.5, 0.65, 36), offWhiteTrimMat);
  drumEave.position.set(rotX, 10.72, rotZ);
  drumEave.castShadow = true;
  // 双层内收同心圆白色退台屋冠 + 平缓浅灰圆顶（完全贴合 2.5D 底图与实景！）
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 12.6, 0.95, 32), offWhiteTrimMat);
  tier1.position.set(rotX, 11.45, rotZ);
  tier1.castShadow = true;
  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.6, 0.72, 32), roofGrayMat);
  tier2.position.set(rotX, 12.25, rotZ);
  wrap.add(drumBase, drumGlassBand, drumMidRing, drumUpperBand, drumClerestory, drumEave, tier1, tier2);
  highlightMeshes.push(drumBase, drumUpperBand);

  return { bodyMesh: mainWing, highlightMeshes, extraWallMat: offWhiteWall };
}

// 2) 扬子津 015笃行北楼 / 015笃行南楼（严格对照 030东门传达室.jpg、46_东门_360.jpg、孔子铜像.jpg 与 2.5D 底图精雕）
// - 纠正旧版红砖误配，还原真实 5F 浅暖灰白石材幕墙 + 深灰竖向立梃 + 蓝灰反光条窗 + 平顶白女儿墙；
// - 北楼东北端（临东门）还原标志性 5F 弧形蓝灰玻璃幕墙圆鼓 + 弧形灰石大挑眉 + 金字“笃 行 楼”；
// - 南楼面向西湖中庭与东门增设通高玻璃楼梯间幕墙、现代门厅与金字“笃行南楼”。
export function buildYangzijinDuxingBuilding(bGroup, ring, obb, mats, darkPortalMat, stoneBump, { isNorth = true } = {}) {
  // 独立采样 modern_cream 浅暖灰白现代石材窗格贴图（彻底纠偏旧版 brick_modern 红砖底色）
  const cleanFac = getFacadeTextures('modern_cream');
  const stoneGridWall = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: cleanFac.map,
    emissive: new THREE.Color('#fff0d2'),
    emissiveMap: cleanFac.emissiveMap,
    emissiveIntensity: mats.wallMat.emissiveIntensity,
    roughnessMap: cleanFac.roughnessMap,
    roughness: 1.0,
    bumpMap: cleanFac.bumpMap,
    bumpScale: 0.08,
    color: '#dad6cd',
    metalness: 0.06,
    envMapIntensity: 1.25,
  }), 2.6, 0.68, { interiorMapping: true, cellWidth: 2.3, coolRatio: 0.42 });

  const warmStoneMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#d8d4ca'),
    bumpMap: stoneBump,
    bumpScale: 0.045,
    roughness: 0.72,
    metalness: 0.04,
  }), 2.4, 0.72);
  const darkMullionMat = getCachedSolidMat('#39414a', 0.48, 0.55);
  const curtainGlassMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#466c7e'),
    emissive: '#1e3542',
    emissiveIntensity: 0.16,
    roughness: 0.13,
    metalness: 0.50,
    envMapIntensity: 2.0,
  });
  const plinthMat = getCachedSolidMat('#7e8286', 0.86, 0.04);

  const H = 18.0; // 5F 现代学院合院大楼
  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: stoneGridWall, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H + 0.28, 0.92, 0.52, warmStoneMat));
  bGroup.add(createPerimeterBand(ring, 4.15, 0.34, 0.38, warmStoneMat));
  const highlightMeshes = [part.bodyMesh];

  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  if (isNorth) {
    // 北楼东北角（临扬子津东门）：严格沿真实 GIS 6 折线圆弧外法线外偏构建 5F 弧形玻璃幕墙鼓、水平铝条与外挑灰石大挑眉（零穿插、零 Z-fighting！）
    const neArcPts = [
      [33.8, -9.8],
      [40.7, -8.0],
      [47.8, -2.7],
      [51.2, 1.9],
      [53.8, 8.4],
      [54.6, 14.6],
    ];
    for (let ai = 0; ai < neArcPts.length - 1; ai += 1) {
      const [u1, v1] = neArcPts[ai];
      const [u2, v2] = neArcPts[ai + 1];
      const du = u2 - u1;
      const dv = v2 - v1;
      const segLen = Math.hypot(du, dv);
      const mu = (u1 + u2) * 0.5;
      const mv = (v1 + v2) * 0.5;
      // 东北弧外法线指向 (+u, -v) 方向
      let nu = dv / segLen;
      let nv = -du / segLen;
      if (nu - nv < 0) {
        nu = -nu;
        nv = -nv;
      }
      const rotY = Math.atan2(nu, nv);

      const segGrp = new THREE.Group();
      segGrp.position.set(mu, 0, mv);
      segGrp.rotation.y = rotY;

      // 外偏 +0.42m 的 5F 连续蓝灰反光玻璃幕墙（无缝覆盖底层石墙，彻底消除穿模）
      const gPanel = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.85, H - 1.0, 0.42), curtainGlassMat);
      gPanel.position.set(0, H * 0.5 + 0.1, 0.42);
      segGrp.add(gPanel);

      // 水平深灰铝合金层间压条 + 竖向分隔立梃
      for (const fy of [4.2, 7.8, 11.4, 15.0]) {
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.92, 0.28, 0.18), darkMullionMat);
        hBar.position.set(0, fy, 0.68);
        segGrp.add(hBar);
      }
      const vPost = new THREE.Mesh(new THREE.BoxGeometry(0.24, H - 1.0, 0.24), darkMullionMat);
      vPost.position.set(-segLen * 0.5, H * 0.5 + 0.1, 0.66);
      segGrp.add(vPost);

      // 显著外挑 1.85m 的弧形浅灰石材大挑眉顶檐（46_360.jpg & 030东门.jpg 标志轮廓）
      const brow = new THREE.Mesh(new THREE.BoxGeometry(segLen + 1.45, 1.35, 2.35), warmStoneMat);
      brow.position.set(0, H + 0.35, 0.88);
      brow.castShadow = true;
      brow.receiveShadow = true;
      segGrp.add(brow);
      highlightMeshes.push(brow);

      wrap.add(segGrp);
    }

    // 东北东门方向醒目金色“笃 行 楼”题字（外法线 (+0.71, -0.71) 严格朝向东北方扬子津东门！）
    const neSign = createSignMesh('笃 行 楼', 'gold_brown_plaque', 9.6, 2.25, { transparent: false });
    neSign.position.set(48.8, H + 2.05, -1.2);
    neSign.rotation.y = Math.PI * 0.75;
    // 西端临东湖玻璃楼梯间竖带（孔子铜像.jpg 背景）+ 屋顶简洁白楼梯间
    const westGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, H - 1.6, 9.6), curtainGlassMat);
    westGlass.position.set(-54.75, H * 0.5, 1.8);
    const pent = new THREE.Mesh(new THREE.BoxGeometry(14.0, 2.2, 8.2), warmStoneMat);
    pent.position.set(-14.0, H + 1.1, 1.2);
    pent.castShadow = true;
    wrap.add(neSign, westGlass, pent);
  } else {
    // 笃行南楼（旅游烹饪学院）：面向西侧广场与东侧合院入口的通高玻璃幕墙竖带 + 现代白石门厅 + “笃行南楼”金字
    const westEntryGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, H - 1.8, 11.4), curtainGlassMat);
    westEntryGlass.position.set(-60.75, H * 0.5, 24.6);
    const westCanopy = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.55, 12.6), warmStoneMat);
    westCanopy.position.set(-62.2, 4.3, 24.6);
    westCanopy.castShadow = true;
    const westSign = createSignMesh('笃行南楼', 'teaching_plaque', 6.8, 1.35, { transparent: false });
    westSign.rotation.y = -Math.PI / 2;
    westSign.position.set(-64.05, 5.1, 24.6);

    const eastEntryGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, H - 1.8, 11.4), curtainGlassMat);
    eastEntryGlass.position.set(60.75, H * 0.5, 24.6);
    const southCurtain = new THREE.Mesh(new THREE.BoxGeometry(20.5, H - 2.2, 0.45), curtainGlassMat);
    southCurtain.position.set(23.0, H * 0.5, 43.35);
    const pent1 = new THREE.Mesh(new THREE.BoxGeometry(14.0, 2.2, 8.5), warmStoneMat);
    pent1.position.set(-12.0, H + 1.1, 24.8);
    pent1.castShadow = true;
    const pent2 = new THREE.Mesh(new THREE.BoxGeometry(9.0, 2.2, 14.0), warmStoneMat);
    pent2.position.set(43.5, H + 1.1, -14.0);
    pent2.castShadow = true;
    wrap.add(westEntryGlass, westCanopy, westSign, eastEntryGlass, southCurtain, pent1, pent2);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: stoneGridWall };
}

// 14) 瘦西湖 043东苑餐厅（严格对照 043东苑餐厅_01.jpg、043东苑餐厅_02.jpg 与官方 2.5D 底图精雕）
// - 现代 2 层错层平顶园林餐厅（浅灰白横条砖主墙 + 深炭灰平屋顶 + 中灰女儿墙 + 东南小采光天窗，修正原通用 gable 瓦顶误差）；
// - 西立面（-X 朝东区东环道）：35m 通长现浇平挑檐 + 浓密爬藤花架 + 11 盏传统大红圆灯笼 + 深木双开门 + 三级青石宽台阶与迎宾红毯 + 盆栽苏铁；
// - 东南角 1F（x=290.2..301.3, z=-95.3..-83.7）：无框落地玻璃转角阳光厅 + 挑出浅灰混凝土平挑檐 + 檐顶橘红立体切字“东苑餐厅” + 毛石矮花坛；
// - 南侧紧邻玻璃厅西侧：双跑深炭灰花岗岩露天大台阶爬升至上台地 + 阶梯石护墙 + 红底黄字导向牌“← 东苑餐厅”。
export function buildShouxiDongyuanCanteen(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const tileWallMat = cloneFacadeMat(mats.wallMat, '#cfd4d6', { cellWidth: 2.2, coolRatio: 0.45 });
  const roofCharcoalMat = getCachedSolidMat('#565658', 0.88, 0.05);
  const parapetGrayMat = getCachedSolidMat('#8a8785', 0.80, 0.04);
  const concreteEaveMat = getCachedSolidMat('#cac8c3', 0.76, 0.04);
  const blueBrickBaseMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#585f66'),
    bumpMap: stoneBump,
    bumpScale: 0.07,
    roughness: 0.88,
  }), 1.6, 0.72);
  const darkGraniteMat = getCachedSolidMat('#4c5156', 0.84, 0.04);
  const creamStoneMat = getCachedSolidMat('#dfdcd3', 0.74, 0.04);
  const frameDarkMat = getCachedSolidMat('#34383d', 0.46, 0.45);
  const woodDoorMat = getCachedSolidMat('#5c3422', 0.72, 0.04);
  const carpetRedMat = getCachedSolidMat('#b42b24', 0.88, 0.04);
  const vineGreenMat = getCachedSolidMat('#3b733e', 0.86, 0.04);
  const lanternRedMat = new THREE.MeshStandardMaterial({
    color: '#d93025',
    emissive: '#ef4424',
    emissiveIntensity: 0.48,
    roughness: 0.36,
  });
  const lanternGoldMat = getCachedSolidMat('#d9a844', 0.42, 0.45);
  const clearGlassMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#88b2c4'),
    roughness: 0.10,
    metalness: 0.38,
    envMapIntensity: 1.9,
    transparent: true,
    opacity: 0.86,
  });
  const warmInteriorMat = new THREE.MeshStandardMaterial({
    color: '#efe7d8',
    emissive: '#f5d49c',
    emissiveIntensity: 0.24,
    roughness: 0.85,
  });
  const skylightMat = new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(),
    roughness: 0.14,
    metalness: 0.32,
    envMapIntensity: 1.7,
  });

  // 估算：2 层错层高度 7.6m（轮廓 274.1..301.3 × -119.8..-83.7）
  const H = 7.6;
  const part = createExtrudedPart(ring, null, 0.65, H, { ...mats, wallMat: tileWallMat, roofCapMat: roofCharcoalMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H + 0.16, 0.72, 0.42, parapetGrayMat));
  bGroup.add(createPerimeterBand(ring, 0.92, 0.92, 0.28, blueBrickBaseMat));
  const highlightMeshes = [part.bodyMesh];

  // 屋顶偏东南小采光天窗（对照瘦西湖官方 2.5D 底图，尺寸估算）
  const skyFrame = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.45, 5.2), parapetGrayMat);
  skyFrame.position.set(285.6, H + 0.24, -93.0);
  const skyPane = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.18, 4.6), skylightMat);
  skyPane.position.set(285.6, H + 0.52, -93.0);
  bGroup.add(skyFrame, skyPane);

  // =========================================================================
  // 1) 西立面主入口（沿真实西墙 x≈274.2, z=-119.8..-84.3，严格控制挑出 <= 1.75m，距东区东环道东侧路缘石 270.98m 留足 1.5m+ 步行净空）
  // =========================================================================
  const westX = 274.2;
  const westEave = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.34, 33.4), concreteEaveMat);
  westEave.position.set(westX - 0.85, 4.35, -101.9);
  westEave.castShadow = true;
  westEave.receiveShadow = true;
  bGroup.add(westEave);

  // 挑檐上方及外缘浓密爬藤花架与绿植（对照 043东苑餐厅_01.jpg）
  const vineBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 33.2), frameDarkMat);
  vineBar.position.set(westX - 1.66, 4.54, -101.9);
  bGroup.add(vineBar);
  for (let zi = -117.2; zi <= -86.6; zi += 3.4) {
    const vineCluster = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 2.7), vineGreenMat);
    vineCluster.position.set(westX - 1.28, 4.62 + ((Math.abs(Math.round(zi)) % 3) * 0.08), zi);
    vineCluster.castShadow = true;
    bGroup.add(vineCluster);
  }

  // 檐下通长悬挂 11 盏标志性传统大红圆灯笼
  const lanGeo = new THREE.SphereGeometry(0.26, 10, 8);
  const lanCapGeo = new THREE.CylinderGeometry(0.10, 0.10, 0.08, 8);
  for (let i = 0; i < 11; i += 1) {
    const lz = -116.4 + i * 2.9;
    const lan = new THREE.Mesh(lanGeo, lanternRedMat);
    lan.scale.set(1.0, 0.84, 1.0);
    lan.position.set(westX - 1.26, 3.68, lz);
    const capT = new THREE.Mesh(lanCapGeo, lanternGoldMat);
    capT.position.set(westX - 1.26, 3.92, lz);
    const capB = new THREE.Mesh(lanCapGeo, lanternGoldMat);
    capB.position.set(westX - 1.26, 3.44, lz);
    bGroup.add(lan, capT, capB);
  }

  // 西立面居中石材门套 + 内凹深木双开大门 + 三级花岗岩台阶 + 红色迎宾地毯 + 双侧盆栽苏铁
  const portalZ = -101.8;
  const portalFrame = new THREE.Mesh(new THREE.BoxGeometry(0.48, 3.9, 6.2), creamStoneMat);
  portalFrame.position.set(westX - 0.16, 2.25, portalZ);
  const woodDoor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.05, 4.2), woodDoorMat);
  woodDoor.position.set(westX - 0.30, 1.85, portalZ);
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.35, 3.1), darkPortalMat);
  doorGlass.position.set(westX - 0.42, 1.95, portalZ);
  bGroup.add(portalFrame, woodDoor, doorGlass);

  for (let si = 0; si < 3; si += 1) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18 * (3 - si), 6.4 + si * 0.36), darkGraniteMat);
    step.position.set(westX - 0.56 - si * 0.44, 0.09 * (3 - si), portalZ);
    step.receiveShadow = true;
    bGroup.add(step);
  }
  const carpet = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.04, 2.4), carpetRedMat);
  carpet.position.set(westX - 0.96, 0.56, portalZ);
  bGroup.add(carpet);

  for (const dz of [-3.9, 3.9]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.56, 8), darkGraniteMat);
    pot.position.set(westX - 1.08, 0.32, portalZ + dz);
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.85, 7), vineGreenMat);
    frond.position.set(westX - 1.08, 0.96, portalZ + dz);
    bGroup.add(pot, frond);
  }

  // =========================================================================
  // 2) 东南角 1F 外挑无框落地玻璃转角阳光厅 + 清水混凝土平挑檐 + 檐顶橘红立体切字“东苑餐厅”（对照 _02.jpg）
  // =========================================================================
  const seCx = 296.0;
  const seCz = -89.3;
  // 真实外挑 0.42m 的 1F 阳光厅（不透明暖光内墙包覆原二层底层墙体，外覆无框高透玻璃与深炭灰极窄收边）
  const seBack = new THREE.Mesh(new THREE.BoxGeometry(11.0, 3.35, 11.4), warmInteriorMat);
  seBack.position.set(seCx - 0.06, 2.35, seCz - 0.06);
  const seGlassSouth = new THREE.Mesh(new THREE.BoxGeometry(11.35, 3.38, 0.14), clearGlassMat);
  seGlassSouth.position.set(seCx, 2.36, -83.34);
  const seGlassEast = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.38, 11.75), clearGlassMat);
  seGlassEast.position.set(301.62, 2.36, seCz);
  const seMullionTopS = new THREE.Mesh(new THREE.BoxGeometry(11.55, 0.16, 0.24), frameDarkMat);
  seMullionTopS.position.set(seCx, 4.04, -83.32);
  const seMullionBotS = new THREE.Mesh(new THREE.BoxGeometry(11.55, 0.14, 0.24), frameDarkMat);
  seMullionBotS.position.set(seCx, 0.72, -83.32);
  const seMullionTopE = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 11.95), frameDarkMat);
  seMullionTopE.position.set(301.62, 4.04, seCz);
  const seMullionBotE = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 11.95), frameDarkMat);
  seMullionBotE.position.set(301.62, 0.72, seCz);
  // 细长竖向无框玻璃拼缝筋与厅内悬挂红灯笼
  for (const mx of [292.2, 296.0, 299.8]) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.32, 0.18), frameDarkMat);
    seam.position.set(mx, 2.36, -83.30);
    bGroup.add(seam);
  }
  for (const lx of [294.2, 298.2]) {
    const inLan = new THREE.Mesh(lanGeo, lanternRedMat);
    inLan.scale.set(0.95, 0.82, 0.95);
    inLan.position.set(lx, 3.28, -83.48);
    bGroup.add(inLan);
  }
  bGroup.add(seBack, seGlassSouth, seGlassEast, seMullionTopS, seMullionBotS, seMullionTopE, seMullionBotE);

  // 东南角玻璃厅上方厚实挑出浅灰清水混凝土平挑檐板
  const seOverhang = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.44, 13.0), concreteEaveMat);
  seOverhang.position.set(296.1, 4.28, -89.2);
  seOverhang.castShadow = true;
  seOverhang.receiveShadow = true;
  bGroup.add(seOverhang);

  // 东南角外围毛石矮花坛与绿植
  const sePlanterS = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.62, 0.90), blueBrickBaseMat);
  sePlanterS.position.set(seCx, 0.31, -82.82);
  const seShrubS = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.34, 0.64), vineGreenMat);
  seShrubS.position.set(seCx, 0.72, -82.82);
  bGroup.add(sePlanterS, seShrubS);

  // 东南挑檐顶面立装橘红色立体切字招牌“东苑餐厅”（底部极短底座支架严格位于文字下方与后方，绝不遮挡笔画）
  const roofSign = createSignMesh('东 苑 餐 厅', 'transparent_red', 6.8, 1.45, { transparent: true, doubleSide: true });
  roofSign.position.set(296.2, 5.44, -83.12);
  const signBaseRail = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.08, 0.12), frameDarkMat);
  signBaseRail.position.set(296.2, 4.74, -83.32);
  for (const bx of [293.8, 296.2, 298.6]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.08), frameDarkMat);
    strut.position.set(bx, 4.62, -83.34);
    bGroup.add(strut);
  }
  bGroup.add(signBaseRail, roofSign);

  // =========================================================================
  // 3) 南立面户外双跑深灰花岗岩大台阶与红底黄字导向牌（对照 _02.jpg）
  // =========================================================================
  for (let si = 0; si < 7; si += 1) {
    const sh = 0.28 + si * 0.28;
    const st = new THREE.Mesh(new THREE.BoxGeometry(1.25, sh, 2.55), darkGraniteMat);
    st.position.set(289.2 - si * 1.22, sh * 0.5, -82.45);
    st.castShadow = true;
    st.receiveShadow = true;
    bGroup.add(st);
  }
  // 台阶南侧阶梯式深炭灰石材护栏矮墙
  for (let pi = 0; pi < 4; pi += 1) {
    const ph = 0.95 + pi * 0.42;
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(2.35, ph, 0.44), darkGraniteMat);
    parapet.position.set(288.6 - pi * 2.2, ph * 0.5, -81.02);
    parapet.castShadow = true;
    parapet.receiveShadow = true;
    bGroup.add(parapet);
  }
  // 护栏石墙正面贴红底黄字导向牌“← 东苑餐厅”
  const dirPlaque = createSignMesh('← 东苑餐厅', 'teaching_plaque', 3.1, 0.78, { transparent: false });
  dirPlaque.position.set(285.8, 1.15, -80.76);
  bGroup.add(dirPlaque);

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: tileWallMat };
}
