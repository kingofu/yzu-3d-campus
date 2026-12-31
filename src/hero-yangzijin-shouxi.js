// 扬子津校区 & 瘦西湖校区旗舰建筑真朝向实景精雕模块
// 扬子津：014昭文图书馆（修正东翼 42° 钴蓝斜屋面朝南 +Z 下斜 + 回字中庭 + 东灰石三角山墙竖金字 + 西 9×6 凹格窗）、016文津楼（东向 4 斜柱架空门桥）、036文体馆（平顶大悬挑镂空格栅 + 南/东通高圆柱）、005/006/013 学院合院楼
// 瘦西湖：039敬文图书馆（对齐 -4.6° + 四角通高圆柱 + 4F 拱窗 + 单层金字门楣 + 起坡玻璃中庭）、017体育馆（平顶 + 正东红砖門楼）、025食堂（正北主入口 + 室外斜跑 2F 大台阶）、007化院（正东 U 院 6 柱古典门廊与山花）、022/023 文理科楼（补全双红瓦顶与外廊穿堂门楼）、065教科院（3F 暖灰古典拱窗）
import * as THREE from 'three';
import { getCachedBlenderModelSync, getCachedBlenderBakeTextureSync } from './blender-models.js';
import { applyCyclesBakeShader } from './gltf-loader.js';
import {
  getCrispTileRoofTexture,
  getCurtainWallTexture,
  getFacadeTextures,
  getReflectiveWindowTexture,
  getRoofTexture,
  getSkylightGridTexture,
  getSmoothCanteenGlassTexture,
  getStoneTexture,
  getWindowNightEmissiveTexture,
} from './textures.js';
import {
  addMerged,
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
  getCachedSnowRoofMat,
  getCachedSolidMat,
  getCachedTileRoofMat,
  mergeTexturedGeometries,
  pushBox,
  shapeFromRing,
} from './hero-helpers.js';

// =========================================================================
// 一、扬子津校区旗舰建筑
// =========================================================================

// 1) 扬子津 014昭文图书馆（严格对照 014_01/02.jpg、49_360.jpg、思源亭.jpg、校园景观_昭文馆_01.jpg 与官方 2.5D 底图精雕）
// - 西南 L 形灰花岗岩平顶主翼：正南 58m 全幅无遮挡 6 层通透幕墙 + 顶层 6F 深凹阴影暖柱廊 + 东南 3 层双向完全通透悬挑门洞 + 独立方柱 + 东侧 4–6F 幕墙；
// - 中央宽阔露天石板中庭 + 东翼间 7.5m 退凹玻璃连廊空隙；
// - 标志性 ┐ 字形钴蓝斜屋面（东翼北高南低坡向南广场 + 双侧白色天窗条 + 东湖灰石三角山墙竖排金字与临水红褐切口）+ 北后侧斜三角翼与斜向采光缝
export function buildZhaowenLibraryComplex(bGroup, obb, darkPortalMat, stoneBump) {
  const bl = getCachedBlenderModelSync('buildings', 'yangzijin_zhaowen_library');
  if (bl?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);
    bl.group.userData.noMerge = true;
    // 钴蓝金属斜屋面使用 GLB 内独立 shared_asphalt 槽承载，挂载时替换为钴蓝金属材质并叠 Cycles AO 与冬季覆雪
    const bakeTex = getCachedBlenderBakeTextureSync('buildings', 'yangzijin_zhaowen_library');
    const cobaltRoof = new THREE.MeshStandardMaterial({
      color: '#3c7bd4',
      roughness: 0.30,
      metalness: 0.20,
      envMapIntensity: 1.55,
    });
    applyRoofSnow(cobaltRoof, { minUp: 0.44, maxUp: 0.82, strength: 0.88 });
    const cobaltBaked = applyCyclesBakeShader(cobaltRoof, bakeTex);
    cobaltBaked.name = 'zhaowen_cobalt_roof';
    cobaltBaked.aoMapIntensity = 0.42;
    let graniteCool = null;
    bl.group.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      o.userData.noMerge = true;
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.material?.name === 'shared_asphalt') {
        o.material = cobaltBaked;
      } else if (o.material?.name === 'shared_granite') {
        if (!graniteCool) {
          graniteCool = o.material.clone();
          graniteCool.onBeforeCompile = o.material.onBeforeCompile;
          graniteCool.customProgramCacheKey = o.material.customProgramCacheKey;
          graniteCool.color.set('#b4b5b6'); // 估算冷中灰花岗岩乘色：拉开与亮白线脚层次并显出石块灰缝
          graniteCool.aoMapIntensity = 0.88;
          graniteCool.name = 'zhaowen_granite_cool';
        }
        o.material = graniteCool;
      }
    });
    wrap.add(bl.group);
    const southSign = createSignMesh('昭 文 馆', 'granite_gold', 12.2, 3.0, { transparent: true });
    southSign.position.set(0.8, 15.8, 39.32);
    southSign.userData.noMerge = true;
    const eastVertSign = createSignMesh('昭文馆', 'transparent_gold_vert', 3.8, 11.4, { transparent: true });
    eastVertSign.rotation.y = Math.PI / 2;
    eastVertSign.position.set(45.75, 17.6, -13.0);
    eastVertSign.userData.noMerge = true;
    wrap.add(southSign, eastVertSign);
    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(92.0, 28.5, 85.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(0, 14.25, -1.0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const graniteMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#b5bac0'),
    bumpMap: stoneBump,
    bumpScale: 0.055,
    roughness: 0.72,
    metalness: 0.05,
  }), 3.2, 0.70);
  const darkRecessMat = getCachedSolidMat('#1b242c', 0.85, 0.04);
  const curtainMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#6b9eb2'),
    emissive: '#2f5a6e',
    emissiveIntensity: 0.46,
    roughness: 0.26,
    metalness: 0.22,
    envMapIntensity: 1.75,
  });
  const cobaltRoofMat = applyRoofSnow(new THREE.MeshPhysicalMaterial({
    map: getRoofTexture('#4682cc'),
    roughness: 0.16,
    metalness: 0.18,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.75,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.88 });
  const skylightStripMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(),
    roughness: 0.12,
    metalness: 0.36,
    envMapIntensity: 1.85,
  }));
  const roofDeckMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(),
    color: '#c2cbd4',
    roughness: 0.62,
    metalness: 0.18,
  }));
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

  // 东立面垂直灰石山墙（x=+45.5，面向朗月湖东湖与思源亭）：北偏上部醒目竖排金字“昭文馆” + 底部 5 小方窗阵列 + 南底临水红褐砖三角切口
  const eastVertSign = createSignMesh('昭文馆', 'transparent_gold_vert', 3.8, 11.4, { transparent: true });
  eastVertSign.rotation.y = Math.PI / 2;
  eastVertSign.position.set(eastX0 + eastW + 0.25, 17.6, -13.0);
  const waterCutBack = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 16.0), curtainMat);
  waterCutBack.position.set(eastX0 + eastW + 0.08, 2.6, 15.0);
  const waterCutBrick = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.4, 4.6), waterArchBrickMat);
  waterCutBrick.position.set(eastX0 + eastW + 0.12, 2.2, 11.0);
  const eastSmallWinGeos = [];
  for (let wi = 0; wi < 5; wi += 1) {
    pushBox(eastSmallWinGeos, 0.35, 1.35, 1.35, eastX0 + eastW + 0.12, 2.8, -19.0 + wi * 3.4);
  }
  addMerged(wrap, eastSmallWinGeos, curtainMat, { castShadow: false });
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
  const northDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(9.8, 3.4, 0.35), curtainMat);
  northDoorGlass.position.set(0, 1.72, rearNorthZ + 0.22);
  // 北斜墙西北角外侧 2F 白色石材框架连廊（对照 BV1g_0430：两片高耸暖灰石材片墙 + 镂空白色格栅顶棚 + 亮蓝绿玻璃连廊 + 铺装地基）
  const nCorStoneMat = getCachedSolidMat('#d8d4ca', 0.72, 0.04);
  const nCorGeos = [];
  pushBox(nCorGeos, 0.92, 8.6, 7.8, -24.8, 4.3, -46.6);
  pushBox(nCorGeos, 0.92, 8.6, 7.8, -11.2, 4.3, -46.6);
  // 顶棚改镂空外框梁 + 9 根间距格栅条（取消实心封顶板）
  pushBox(nCorGeos, 14.6, 0.48, 0.65, -18.0, 8.45, -50.1);
  pushBox(nCorGeos, 14.6, 0.48, 0.65, -18.0, 8.45, -43.1);
  for (let gi = -4; gi <= 4; gi += 1) {
    pushBox(nCorGeos, 0.28, 0.42, 7.0, -18.0 + gi * 1.45, 8.42, -46.6);
  }
  pushBox(nCorGeos, 15.8, 0.16, 9.0, -18.0, 0.08, -46.8);
  addMerged(wrap, nCorGeos, nCorStoneMat);
  const nCorGlass = new THREE.Mesh(new THREE.BoxGeometry(12.8, 7.4, 3.6), curtainMat);
  nCorGlass.position.set(-18.0, 3.8, -44.6);
  const nCorMulGeos = [];
  for (let mx = -23.0; mx <= -13.0; mx += 2.5) {
    pushBox(nCorMulGeos, 0.16, 7.4, 3.72, mx, 3.8, -44.6);
  }
  addMerged(wrap, nCorMulGeos, nCorStoneMat, { castShadow: false });
  wrap.add(northPlinth, northDoorFrame, northDoorGlass, nCorGlass);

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
  const bl = getCachedBlenderModelSync('buildings', 'yangzijin_wenjin_hall');
  if (bl?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);
    bl.group.userData.noMerge = true;
    bl.group.traverse((o) => {
      if (o.isMesh) {
        o.userData.noMerge = true;
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    wrap.add(bl.group);
    const wjSign = createSignMesh('文 津 楼', 'granite_gold', 12.5, 3.2, { transparent: true });
    wjSign.rotation.y = Math.PI / 2;
    wjSign.position.set(62.65, 12.4, 0);
    wjSign.userData.noMerge = true;
    wrap.add(wjSign);
    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(126.0, 22.0, 136.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(0.3, 11.0, -1.5);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const creamWall = cloneFacadeMat(mats.wallMat, '#eae6dc', { cellWidth: 2.2, coolRatio: 0.42 });
  const whiteStoneMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#e6e3db'),
    bumpMap: stoneBump,
    bumpScale: 0.04,
    roughness: 0.72,
  }), 2.6, 0.70);
  const darkBandMat = getCachedSolidMat('#4c545c', 0.72, 0.04);
  const glassMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#6b9eb2'),
    emissive: '#2f5a6e',
    emissiveIntensity: 0.48,
    roughness: 0.26,
    metalness: 0.22,
    envMapIntensity: 1.75,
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

  // ① 三列东西向并行 5F 教学板翼（实拍核验：5 层，1–4F 米白框架 + 5F 深炭灰内收嵌褐红竖墙，总高 18.2m）+ 西侧竖向连廊
  const mainBody = addBox(-13.0, -44.0, 96.0, 26.0, 0.72, 17.5); // 北翼
  addBox(-13.0, 0.0, 96.0, 24.0, 0.72, 17.5);                    // 中翼
  addBox(-13.0, 44.0, 96.0, 26.0, 0.72, 17.5);                   // 南翼
  addBox(-46.0, 0.0, 24.0, 110.0, 0.72, 17.5);                   // 西连廊
  addBox(24.0, 0.0, 18.0, 110.0, 0.72, 17.5);                    // 东连廊主体
  const charcoalBandMat = getCachedSolidMat('#5c5e61', 0.74, 0.08);
  const terraMullionMat = getCachedSolidMat('#75544e', 0.78, 0.04);
  const stairTealMat = glassMat;
  const warmEaveMat = getCachedSolidMat('#cbb2a3', 0.74, 0.04);
  // 东面三翼端对比深灰带与玻璃楼梯间
  for (const vz of [-44.0, 44.0]) {
    const cornerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.55, 17.2, 8.6), glassMat);
    cornerGlass.position.set(35.15, 9.6, vz);
    const band = new THREE.Mesh(new THREE.BoxGeometry(20.0, 3.4, 26.8), charcoalBandMat);
    band.position.set(25.2, 16.5, vz);
    wrap.add(cornerGlass, band);
    // 翼楼正面密集竖向白肋条
    for (let ri = -3; ri <= 3; ri += 1) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.45, 17.4, 0.45), whiteStoneMat);
      rib.position.set(35.15, 9.6, vz + ri * 3.4);
      wrap.add(rib);
    }
  }
  // 5F 内收深炭灰层带 + 褐红竖向窗间墙 + 北翼 5F 蓝绿全玻璃楼梯间
  for (const vz of [-44.0, 0.0, 44.0]) {
    const topBand = new THREE.Mesh(new THREE.BoxGeometry(96.4, 3.1, 24.6), charcoalBandMat);
    topBand.position.set(-13.0, 16.6, vz);
    wrap.add(topBand);
  }
  const terraGeos = [];
  for (let tx = -54; tx <= 26; tx += 10) {
    pushBox(terraGeos, 1.1, 3.2, 26.3, tx, 16.6, -44.0);
  }
  addMerged(wrap, terraGeos, terraMullionMat, { castShadow: false });
  const northStairGlass = new THREE.Mesh(new THREE.BoxGeometry(7.2, 17.2, 0.48), stairTealMat);
  northStairGlass.position.set(22.0, 9.5, -57.12);
  wrap.add(northStairGlass);

  // 北侧 2–3F 斜柱封闭廊桥（对照 BV1g_0540：米白石材框 + 暗蓝灰横带窗 + 暖米檐口 + 4 根 68° 粗斜柱支撑）
  const nBridge = new THREE.Mesh(new THREE.BoxGeometry(34.0, 6.0, 10.6), whiteStoneMat);
  nBridge.position.set(5.0, 9.6, -62.2);
  nBridge.castShadow = true;
  const nBridgeWin = new THREE.Mesh(new THREE.BoxGeometry(34.4, 2.4, 10.8), stairTealMat);
  nBridgeWin.position.set(5.0, 9.6, -62.2);
  const nBridgeEave = new THREE.Mesh(new THREE.BoxGeometry(35.0, 0.56, 11.4), warmEaveMat);
  nBridgeEave.position.set(5.0, 12.8, -62.2);
  const nStrutGeos = [];
  for (const sx of [-9.0, -0.5, 8.5, 17.0]) {
    pushBox(nStrutGeos, 1.15, 7.6, 1.15, sx, 3.5, -66.0, 0.36, 0, 0);
    // 斜柱脚混凝土垫墩，消除直插草地
    pushBox(nStrutGeos, 2.0, 0.56, 2.0, sx, 0.28, -67.35);
  }
  const nBridgeMulGeos = [];
  for (let mx = -11.0; mx <= 21.0; mx += 3.2) {
    pushBox(nBridgeMulGeos, 0.20, 2.55, 11.1, mx, 9.6, -62.2);
  }
  for (let mx = 19.2; mx <= 24.8; mx += 1.85) {
    pushBox(nBridgeMulGeos, 0.16, 17.2, 0.62, mx, 9.5, -57.16);
  }
  addMerged(wrap, nStrutGeos, whiteStoneMat);
  addMerged(wrap, nBridgeMulGeos, whiteStoneMat, { castShadow: false });
  wrap.add(nBridge, nBridgeWin, nBridgeEave);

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
  const bl = getCachedBlenderModelSync('buildings', 'yangzijin_sports_center');
  if (bl?.group) {
    const L = Math.max(180, obb.length - 4);
    const W = Math.max(96, obb.width - 4);
    const H = 15.6;
    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);
    bl.group.userData.noMerge = true;
    bl.group.traverse((o) => {
      if (o.isMesh) {
        o.userData.noMerge = true;
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    wrap.add(bl.group);
    const gymSign = createSignMesh('文 体 馆', 'granite_gold', 12.5, 3.0, { transparent: true });
    gymSign.position.set(0, H + 0.65, W * 0.5 + 4.35);
    gymSign.userData.noMerge = true;
    wrap.add(gymSign);
    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(L + 8, 20.5, W + 10), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(0.2, 10.25, 0.2);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const stoneMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#d2d5d8'),
    bumpMap: stoneBump,
    bumpScale: 0.05,
    roughness: 0.74,
  }), 3.0, 0.68);
  const darkSteelMat = getCachedSolidMat('#454d56', 0.45, 0.52);
  const roofDarkMat = getCachedSnowRoofMat('#58626c', 0.72, 0.25);
  const glassMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#4d788e'),
    emissive: '#224152',
    emissiveIntensity: 0.36,
    roughness: 0.20,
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

  // 四周夸张大悬挑镂空钢梁平屋檐（平屋顶 + 中冷灰开敞格栅挑檐，对照 BV1q_3740 & BV1g_0550/0620）
  // 全周混凝土铺装围台（消除两端圆柱直接落草地）
  const gymApron = new THREE.Mesh(new THREE.BoxGeometry(L + 12, 0.14, W + 12), getCachedSolidMat('#bdbdb6', 0.90));
  gymApron.position.set(0, 0.07, 0);
  gymApron.receiveShadow = true;
  wrap.add(gymApron);

  const corniceMat = getCachedSolidMat('#a8afb6', 0.52, 0.22);
  const louverDarkMat = getCachedSolidMat('#7c8690', 0.46, 0.28);
  const beamSteelMat = getCachedSolidMat('#8c949c', 0.50, 0.28);
  const cornerStoneMat = getCachedSolidMat('#b9bec1', 0.74, 0.06);
  const giantColMat = getCachedSolidMat('#9ea4a8', 0.70, 0.08);
  // 外圈双轨通透镂空格栅挑檐外框（上下细梁 + 竖向小柱，保留 0.60m 透光空腔）
  const corniceFrameGeos = [];
  for (const ry of [H + 0.16, H + 1.04]) {
    const rh = ry > H + 0.5 ? 0.28 : 0.26;
    pushBox(corniceFrameGeos, L + 8, rh, 1.8, 0, ry, -W * 0.5 - 3.0);
    pushBox(corniceFrameGeos, L + 8, rh, 1.8, 0, ry, W * 0.5 + 3.4);
    pushBox(corniceFrameGeos, 1.8, rh, W + 8, -L * 0.5 - 3.0, ry, 0);
    pushBox(corniceFrameGeos, 1.8, rh, W + 8, L * 0.5 + 3.4, ry, 0);
  }
  for (let px = -L * 0.5 - 3.0; px <= L * 0.5 + 3.4; px += 7.5) {
    pushBox(corniceFrameGeos, 0.36, 0.88, 0.36, px, H + 0.60, -W * 0.5 - 3.0);
    pushBox(corniceFrameGeos, 0.36, 0.88, 0.36, px, H + 0.60, W * 0.5 + 3.4);
  }
  for (let pz = -W * 0.5 - 3.0; pz <= W * 0.5 + 3.4; pz += 7.5) {
    pushBox(corniceFrameGeos, 0.36, 0.88, 0.36, -L * 0.5 - 3.0, H + 0.60, pz);
    pushBox(corniceFrameGeos, 0.36, 0.88, 0.36, L * 0.5 + 3.4, H + 0.60, pz);
  }
  const corniceFrameMesh = addMerged(wrap, corniceFrameGeos, corniceMat);
  if (corniceFrameMesh) highlightMeshes.push(corniceFrameMesh);
  const roofFlat = new THREE.Mesh(new THREE.BoxGeometry(L - 4, 0.8, W - 4), roofDarkMat);
  roofFlat.position.set(0, H + 0.45, 0);
  roofFlat.receiveShadow = true;
  wrap.add(roofFlat);
  // 四周挑檐镂空钢梁格栅条 + 长侧多层中灰金属遮阳百叶格栅（合批）
  const beamGeos = [];
  for (let gx = -L * 0.46; gx <= L * 0.46; gx += 7.5) {
    pushBox(beamGeos, 0.42, 0.9, 8.6, gx, H + 0.3, W * 0.5);
    pushBox(beamGeos, 0.42, 0.9, 7.8, gx, H + 0.3, -W * 0.5);
  }
  for (let gz = -W * 0.44; gz <= W * 0.44; gz += 7.5) {
    pushBox(beamGeos, 7.8, 0.9, 0.42, -L * 0.5, H + 0.3, gz);
    pushBox(beamGeos, 8.6, 0.9, 0.42, L * 0.5, H + 0.3, gz);
  }
  addMerged(wrap, beamGeos, beamSteelMat, { castShadow: false });

  const louverGeos = [];
  for (const fy of [5.4, 7.2, 9.0, 10.8, 12.6]) {
    pushBox(louverGeos, L - 36, 0.28, 0.65, 0, fy, -W * 0.5 + 4.8);
    pushBox(louverGeos, L - 48, 0.28, 0.65, 0, fy, W * 0.5 - 5.2);
  }
  addMerged(wrap, louverGeos, louverDarkMat, { castShadow: false });

  // 四角微内倾 (~80°) 浅灰花岗岩实墙体量 + 每面 3列×4行 内凹小方窗阵列
  const cornerWinGeos = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const shear = new THREE.Mesh(new THREE.BoxGeometry(16.0, H, 14.0), cornerStoneMat);
      shear.position.set(sx * (L * 0.5 - 9.0), H * 0.5, sz * (W * 0.5 - 8.0));
      shear.rotation.x = -sz * 0.08;
      shear.castShadow = true;
      wrap.add(shear);
      for (let c = -1; c <= 1; c += 1) {
        for (let r = 0; r < 4; r += 1) {
          const wy = 4.2 + r * 2.8;
          const wz = sz * (W * 0.5 - 0.94 - (wy - H * 0.5) * Math.tan(0.08));
          pushBox(cornerWinGeos, 1.5, 1.35, 0.32, sx * (L * 0.5 - 9.0) + c * 3.8, wy, wz, -sz * 0.08);
        }
      }
    }
  }
  addMerged(wrap, cornerWinGeos, darkPortalMat, { castShadow: false });

  // 正南 (+Z) 与正东 (+X) 4 层通高浅灰巨型圆柱柱廊阵列（转角增设双柱）
  const colGeos = [];
  for (let cx = -L * 0.44; cx <= L * 0.44; cx += 11.5) {
    const cg = new THREE.CylinderGeometry(0.70, 0.76, H, 12);
    cg.translate(cx, H * 0.5, W * 0.5 + 1.2);
    colGeos.push(cg);
    if (Math.abs(Math.abs(cx) - L * 0.44) < 12) {
      const cg2 = new THREE.CylinderGeometry(0.68, 0.74, H, 12);
      cg2.translate(cx, H * 0.5, W * 0.5 + 3.2);
      colGeos.push(cg2);
    }
  }
  for (let cz = -W * 0.40; cz <= W * 0.40; cz += 12.0) {
    const cg = new THREE.CylinderGeometry(0.70, 0.76, H, 12);
    cg.translate(L * 0.5 + 1.2, H * 0.5, cz);
    colGeos.push(cg);
  }
  addMerged(wrap, colGeos, giantColMat);

  // 正南中轴深凹通高玻璃门厅 + 宽大入口石台阶 + 透明金字“文 体 馆”
  const southSteps = new THREE.Mesh(new THREE.BoxGeometry(44.0, 0.9, 9.0), stoneMat);
  southSteps.position.set(0, 0.45, W * 0.5 + 3.8);
  southSteps.receiveShadow = true;
  const southEntryGlass = new THREE.Mesh(new THREE.BoxGeometry(36.0, 9.6, 0.6), darkPortalMat);
  southEntryGlass.position.set(0, 5.2, W * 0.5 - 7.3);
  const gymSign = createSignMesh('文 体 馆', 'granite_gold', 12.5, 3.0, { transparent: true });
  gymSign.position.set(0, H + 0.65, W * 0.5 + 4.35);
  wrap.add(southSteps, southEntryGlass, gymSign);

  // 西立面 (-X)：内退玻璃幕墙底板 + 12 道疏朗水平金属百叶叶片与 7 根竖向钢肋 + 两侧内倾梯形剪力墙
  const westGlassBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 10.2, W * 0.52), glassMat);
  westGlassBack.position.set(-L * 0.5 + 2.6, 7.6, 0);
  wrap.add(westGlassBack);
  const westBladeGeos = [];
  for (let i = 0; i < 12; i += 1) {
    const y = 2.9 + i * 0.86;
    pushBox(westBladeGeos, 0.56, 0.22, W * 0.52, -L * 0.5 + 1.92, y, 0);
  }
  for (let m = -3; m <= 3; m += 1) {
    const z = m * (W * 0.52 / 6.4);
    pushBox(westBladeGeos, 0.34, 10.4, 0.26, -L * 0.5 + 2.24, 7.6, z);
  }
  addMerged(wrap, westBladeGeos, getCachedSolidMat('#8a949e', 0.44, 0.30), { castShadow: false });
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

  // 1F 砖红基座（高 3.8m）+ 2–5F 暖米白主体（实拍核验：5F 高 18.2m，角部楼梯间抬升至 6F 21.4m）
  const H = 18.2;
  const part = createExtrudedPart(ring, null, 3.8, H, {
    ...mats,
    plinthMat: terracottaBaseMat,
    wallMat: creamWall,
  });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 3.72, 0.36, 0.45, trimWhiteMat));
  bGroup.add(createPerimeterBand(ring, H - 0.1, 0.85, 0.46, trimWhiteMat));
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
  // 3–4F 高大灰石方柱门框 + 宽台阶 + 差异化门楣/立面标识（005 电能双列金字 / 006 磨砂蓝灰玻璃采光顶与翠绿字 / 013 天空构架与冷灰四柱门厅）
  const portMat = label === '力行楼' ? getCachedSolidMat('#8d8d8b', 0.74, 0.04) : graniteMat;
  const portHeader = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.2, 22.0), portMat);
  portHeader.position.set(frontX + frontDir * 1.8, label === '力行楼' ? 11.4 : 11.8, 0);
  portHeader.castShadow = true;
  wrap.add(portHeader);
  for (const pz of [-9.2, -3.2, 3.2, 9.2]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.15, 11.2, 1.15), portMat);
    col.position.set(frontX + frontDir * 3.8, 5.6, pz);
    col.castShadow = true;
    wrap.add(col);
  }
  const steps = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.42, 26.0), getCachedSolidMat('#c2c1ba', 0.86));
  steps.position.set(frontX + frontDir * 4.2, 0.21, 0);
  steps.receiveShadow = true;
  const entryDoor = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.6, 12.0), stairGlassMat);
  entryDoor.position.set(frontX + frontDir * 0.22, 1.9, 0);
  const vSign = createSignMesh(label, 'transparent_gold_vert', 3.0, 9.2, { transparent: true });
  vSign.rotation.y = frontDir > 0 ? Math.PI / 2 : -Math.PI / 2;
  vSign.position.set(wingFrontX + frontDir * 0.4, 13.0, obb.width * 0.34);
  wrap.add(steps, entryDoor, vSign);

  if (label === '知行楼') {
    const vCol1 = createSignMesh('电气与能源', 'transparent_gold_vert', 2.0, 7.6, { transparent: true });
    vCol1.rotation.y = frontDir > 0 ? Math.PI / 2 : -Math.PI / 2;
    vCol1.position.set(wingFrontX + frontDir * 0.44, 12.6, -obb.width * 0.28);
    const vCol2 = createSignMesh('动力工程学院', 'transparent_gold_vert', 2.0, 8.2, { transparent: true });
    vCol2.rotation.y = frontDir > 0 ? Math.PI / 2 : -Math.PI / 2;
    vCol2.position.set(wingFrontX + frontDir * 0.44, 12.6, -obb.width * 0.35);
    wrap.add(vCol1, vCol2);
  } else if (label === '学行楼') {
    // 陡坡梯形半透明磨砂蓝灰玻璃钢构采光顶 + 翠绿立体字门头（对照 BV1g_0450）
    const glassCanopyMat = new THREE.MeshStandardMaterial({
      color: '#93b4ba',
      roughness: 0.18,
      metalness: 0.28,
      transparent: true,
      opacity: 0.64,
    });
    const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.22, 16.5), glassCanopyMat);
    canopyRoof.position.set(frontX + frontDir * 3.8, 13.4, 0);
    canopyRoof.rotation.z = frontDir * -0.22;
    const cRibGeos = [];
    for (let rz = -7.2; rz <= 7.2; rz += 3.6) {
      pushBox(cRibGeos, 7.0, 0.28, 0.16, frontX + frontDir * 3.8, 13.4, rz, 0, 0, frontDir * -0.22);
    }
    addMerged(wrap, cRibGeos, getCachedSolidMat('#4c575c', 0.45, 0.5));
    const emSign = createSignMesh('环境科学与工程学院', 'yzj_emerald_header', 11.4, 1.85, { transparent: true });
    emSign.rotation.y = frontDir > 0 ? Math.PI / 2 : -Math.PI / 2;
    emSign.position.set(frontX + frontDir * 4.78, 11.4, 0);
    wrap.add(canopyRoof, emSign);
  } else if (label === '力行楼') {
    // 东侧临湖门厅金色横牌 + 屋顶整圈 1F 高米白镂空天空构架女儿墙
    const lxSign = createSignMesh('力 行 楼', 'yzj_gold_header', 7.4, 1.6, { transparent: true });
    lxSign.rotation.y = frontDir > 0 ? Math.PI / 2 : -Math.PI / 2;
    lxSign.position.set(frontX + frontDir * 4.82, 11.4, 0);
    const skyGeos = [];
    for (const sz of [-obb.width * 0.46, obb.width * 0.46]) {
      pushBox(skyGeos, obb.length * 0.88, 0.42, 0.55, 0, H + 3.0, sz);
      for (let rx = -obb.length * 0.4; rx <= obb.length * 0.4; rx += 9.5) {
        pushBox(skyGeos, 0.55, 3.0, 0.55, rx, H + 1.5, sz);
      }
    }
    addMerged(wrap, skyGeos, trimWhiteMat, { castShadow: false });
    wrap.add(lxSign);
  }

  // 转角 6F 抬升楼梯间蓝灰玻璃幕墙 + 开敞角露台栏杆 + 屋顶白色混凝土镂空花架（pergola）
  const stairTower = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 6.8), trimWhiteMat);
  stairTower.position.set(wingFrontX - frontDir * 3.8, H + 1.6, -obb.width * 0.34);
  const stairGlass = new THREE.Mesh(new THREE.BoxGeometry(0.45, 19.2, 4.6), stairGlassMat);
  stairGlass.position.set(wingFrontX + frontDir * 0.2, 10.6, -obb.width * 0.34);
  wrap.add(stairTower, stairGlass);
  const pergLen = obb.length * 0.56;
  for (let i = -3; i <= 3; i += 1) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, obb.width * 0.72), trimWhiteMat);
    bar.position.set((i / 3) * pergLen * 0.45, H + 2.2, 0);
    wrap.add(bar);
  }

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: creamWall };
}

// =========================================================================
// 二、瘦西湖校区旗舰建筑
// =========================================================================

// 5) 瘦西湖 039敬文图书馆（对齐 -4.6° + 消除双门廊叠加 + 4 角独立通高灰圆柱 + 1F 深灰槽面 + 2–3F 银灰格网 + 4F 圆拱窗 + 单层金字门楣 + 起坡玻璃中庭天窗）
export function buildShouxiJingwenLibrary(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const bl = getCachedBlenderModelSync('buildings', 'shouxi_jingwen_library');
  if (bl?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz - 2.4);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);
    bl.group.userData.noMerge = true;
    bl.group.traverse((o) => {
      if (o.isMesh) o.userData.noMerge = true;
    });
    wrap.add(bl.group);
    const portZ = 51.4 * 0.5 + 1.5;
    const sign = createSignMesh('敬 文 圖 書 館', 'granite_gold', 11.8, 2.1, { transparent: true });
    sign.position.set(0, 4.12, portZ + 1.66);
    sign.userData.noMerge = true;
    wrap.add(sign);
    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(47.0, 18.2, 55.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(0, 9.1, 1.0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const darkPlinthMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#7a8086'),
    bumpMap: stoneBump,
    bumpScale: 0.06,
    roughness: 0.86,
  }), 3.8, 0.72);
  const silverGridMat = cloneFacadeMat(mats.wallMat, '#aeb6be', { cellWidth: 2.0, coolRatio: 0.45 });
  const creamArchWall = cloneFacadeMat(mats.wallMat, '#cfcbc2', { cellWidth: 2.2, coolRatio: 0.35 });
  const whiteTrimMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#cbc7be'),
    bumpMap: stoneBump,
    bumpScale: 0.036,
    roughness: 0.84,
    metalness: 0.02,
  }), 3.0, 0.66);
  const colGrayMat = getCachedSolidMat('#8e959c', 0.78, 0.04);
  const skylightMat = new THREE.MeshPhysicalMaterial({
    map: getSkylightGridTexture(),
    color: '#9ec0d8',
    roughness: 0.06,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    envMapIntensity: 2.6,
  });

  // 对齐真实倾角 -4.6°（rotation.y = -obb.angle = +4.6°）
  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz - 2.4); // 扣除南凸 5.2m 门厅脚印后主体中心偏北约 2.4m
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  const highlightMeshes = [];
  const W = 45.6;
  const D = 51.4;

  // 1F 深灰横槽基座（0 -> 3.8m）+ 2–3F 暖石灰主体（3.8 -> 10.9m）+ 4F 连续石纹饰面带（10.9 -> 14.4m）
  const smooth4fMat = new THREE.MeshStandardMaterial({
    map: getStoneTexture('#ccc8bf'),
    bumpMap: stoneBump,
    bumpScale: 0.034,
    roughness: 0.84,
    metalness: 0.02,
  });
  const archFrameMat = getCachedSolidMat('#343c44', 0.40, 0.42);
  const archGlassMat = new THREE.MeshPhysicalMaterial({
    map: getReflectiveWindowTexture('#4f7999'),
    color: '#8ab2ce',
    roughness: 0.05,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    envMapIntensity: 2.8,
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

  // 屋顶空心白色女儿墙围框（绝不铺满屋面，露出现场深炭黑防水卷材顶面！）
  const pThick = 0.48;
  const pH = 0.92;
  const pGeos = [];
  pushBox(pGeos, W + 0.8, pH, pThick, 0, 14.72, D * 0.5 + 0.16);
  pushBox(pGeos, W + 0.8, pH, pThick, 0, 14.72, -D * 0.5 - 0.16);
  pushBox(pGeos, pThick, pH, D + 0.8, W * 0.5 + 0.16, 14.72, 0);
  pushBox(pGeos, pThick, pH, D + 0.8, -W * 0.5 - 0.16, 14.72, 0);
  addMerged(wrap, pGeos, whiteTrimMat);

  // 1F 外跨深框玻璃窗（正南门厅两侧 ±13.0/±18.2，及东西北面 1F 窗节奏）
  const baseWinGeos = [];
  const baseFrameGeos = [];
  for (const wx of [-18.2, -13.0, 13.0, 18.2]) {
    pushBox(baseFrameGeos, 2.35, 1.95, 0.18, wx, 2.05, D * 0.5 + 0.05);
    pushBox(baseWinGeos, 2.05, 1.65, 0.10, wx, 2.05, D * 0.5 + 0.11);
  }
  for (let i = -3; i <= 3; i += 1) {
    if (i !== 0) {
      pushBox(baseFrameGeos, 2.35, 1.95, 0.18, i * 5.2, 2.05, -D * 0.5 - 0.05);
      pushBox(baseWinGeos, 2.05, 1.65, 0.10, i * 5.2, 2.05, -D * 0.5 - 0.11);
    }
  }
  for (let i = -4; i <= 4; i += 1) {
    for (const sx of [-1, 1]) {
      pushBox(baseFrameGeos, 0.18, 1.95, 2.35, sx * (W * 0.5 + 0.05), 2.05, i * 5.0);
      pushBox(baseWinGeos, 0.10, 1.65, 2.05, sx * (W * 0.5 + 0.11), 2.05, i * 5.0);
    }
  }
  addMerged(wrap, baseFrameGeos, archFrameMat, { castShadow: false });
  addMerged(wrap, baseWinGeos, archGlassMat, { castShadow: false });

  // 4F 标志性四分格半圆拱窗阵列（南/北 7 跨，东西 51.4m 长面按实拍加密为 9 跨，合批为 3 DrawCall）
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
    const archRingShape = new THREE.Shape();
    archRingShape.absarc(0, 0, 1.24, 0, Math.PI, false);
    archRingShape.lineTo(-1.05, 0);
    archRingShape.absarc(0, 0, 1.05, Math.PI, 0, true);
    archRingShape.closePath();
    pushArchPart(frameGeos, new THREE.ExtrudeGeometry(archRingShape, { depth: 0.16, bevelEnabled: false, curveSegments: 14 }), 0, 12.60, -0.01, ry, tx, tz);
    pushArchPart(frameGeos, new THREE.BoxGeometry(0.18, 1.18, 0.16), -1.15, 12.01, 0.07, ry, tx, tz);
    pushArchPart(frameGeos, new THREE.BoxGeometry(0.18, 1.18, 0.16), 1.15, 12.01, 0.07, ry, tx, tz);
    pushArchPart(frameGeos, new THREE.BoxGeometry(2.48, 0.14, 0.16), 0, 11.46, 0.07, ry, tx, tz);
    pushArchPart(frameGeos, new THREE.BoxGeometry(2.26, 0.10, 0.12), 0, 12.60, 0.07, ry, tx, tz);
    pushArchPart(frameGeos, new THREE.BoxGeometry(0.09, 2.28, 0.12), 0, 12.58, 0.07, ry, tx, tz);
    const archGlassShape = new THREE.Shape();
    archGlassShape.absarc(0, 0, 1.07, 0, Math.PI, false);
    archGlassShape.closePath();
    pushArchPart(glassGeos, new THREE.ExtrudeGeometry(archGlassShape, { depth: 0.06, bevelEnabled: false, curveSegments: 14 }), 0, 12.60, 0.0, ry, tx, tz);
    pushArchPart(glassGeos, new THREE.BoxGeometry(2.14, 1.14, 0.06), 0, 12.03, 0.03, ry, tx, tz);
    pushArchPart(sillGeos, new THREE.BoxGeometry(2.64, 0.14, 0.28), 0, 11.35, 0.11, ry, tx, tz);
  };
  for (let i = -3; i <= 3; i += 1) {
    buildArchWindowAt(0, i * 5.2, D * 0.5);
    buildArchWindowAt(Math.PI, i * 5.2, -D * 0.5);
  }
  for (let i = -4; i <= 4; i += 1) {
    buildArchWindowAt(Math.PI / 2, W * 0.5, i * 5.0);
    buildArchWindowAt(-Math.PI / 2, -W * 0.5, i * 5.0);
  }
  const archFramesMesh = new THREE.Mesh(mergeTexturedGeometries(frameGeos), archFrameMat);
  archFramesMesh.castShadow = true;
  const archGlassMesh = new THREE.Mesh(mergeTexturedGeometries(glassGeos), archGlassMat);
  const archSillsMesh = new THREE.Mesh(mergeTexturedGeometries(sillGeos), whiteTrimMat);
  wrap.add(archFramesMesh, archGlassMesh, archSillsMesh);

  // 四角白色方形角墩 + 2–3F 东西两侧内凹角廊 + 屋顶四角高位方形角楼女儿墙（对照航拍实拍，替换旧版独立灰圆柱）
  const cornerWhiteGeos = [];
  const cornerRecessGeos = [];
  const darkRoofDeckMat = getCachedSnowRoofMat('#2d3136', 0.90, 0.04);
  const cornerWellGeos = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * (W * 0.5 - 0.35);
      const cz = sz * (D * 0.5 - 0.35);
      // 白色方形转角主墩（1F–4F 贯通一体）
      pushBox(cornerWhiteGeos, 2.35, 14.55, 2.35, cx, 7.275, cz);
      // 2–3F 东西侧角部凹廊深阴影腔体（微凸墙面确保不被白主体吞没）与横向楼板带
      pushBox(cornerRecessGeos, 0.42, 6.7, 2.8, sx * (W * 0.5 + 0.08), 7.35, sz * (D * 0.5 - 3.1));
      pushBox(cornerWhiteGeos, 1.55, 0.34, 3.2, sx * (W * 0.5 + 0.02), 3.95, sz * (D * 0.5 - 3.1));
      pushBox(cornerWhiteGeos, 1.55, 0.34, 3.2, sx * (W * 0.5 + 0.02), 7.35, sz * (D * 0.5 - 3.1));
      pushBox(cornerWhiteGeos, 1.55, 0.34, 3.2, sx * (W * 0.5 + 0.02), 10.92, sz * (D * 0.5 - 3.1));
      // 屋顶四角抬高 1.6m 方形角楼女儿墙围框 + 内凹深炭黑设备井
      const tx = sx * (W * 0.5 - 2.3);
      const tz = sz * (D * 0.5 - 2.3);
      const boxS = 5.4;
      const boxH = 1.65;
      const wallT = 0.42;
      pushBox(cornerWhiteGeos, boxS, boxH, wallT, tx, 14.9 + boxH * 0.5, tz + boxS * 0.5 - wallT * 0.5);
      pushBox(cornerWhiteGeos, boxS, boxH, wallT, tx, 14.9 + boxH * 0.5, tz - boxS * 0.5 + wallT * 0.5);
      pushBox(cornerWhiteGeos, wallT, boxH, boxS, tx + boxS * 0.5 - wallT * 0.5, 14.9 + boxH * 0.5, tz);
      pushBox(cornerWhiteGeos, wallT, boxH, boxS, tx - boxS * 0.5 + wallT * 0.5, 14.9 + boxH * 0.5, tz);
      pushBox(cornerWellGeos, boxS - wallT * 2, 0.16, boxS - wallT * 2, tx, 15.25, tz);
    }
  }
  addMerged(wrap, cornerWhiteGeos, whiteTrimMat);
  addMerged(wrap, cornerRecessGeos, darkPortalMat, { castShadow: false });
  addMerged(wrap, cornerWellGeos, darkRoofDeckMat, { castShadow: false });

  // 正南 (+Z) 单层浅凸礼仪门楣（严格居中 portX = 0，浅银灰金属花岗岩饰面配暗金“敬文圖書館”）
  const portX = 0;
  const portZ = D * 0.5 + 1.5;
  const lightGraniteFasciaMat = getCachedSolidMat('#9ea6ae', 0.44, 0.36);
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(19.6, 1.65, 3.2), lightGraniteFasciaMat);
  fascia.position.set(portX, 4.1, portZ);
  fascia.castShadow = true;
  const fasciaCoping = new THREE.Mesh(new THREE.BoxGeometry(20.1, 0.24, 3.55), whiteTrimMat);
  fasciaCoping.position.set(portX, 5.02, portZ);
  wrap.add(fascia, fasciaCoping);
  for (const px of [-8.2, -3.2, 3.2, 8.2]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.6, 0.85), lightGraniteFasciaMat);
    pier.position.set(portX + px, 1.8, portZ + 1.0);
    pier.castShadow = true;
    wrap.add(pier);
  }
  const glassEntryFrame = new THREE.Mesh(new THREE.BoxGeometry(12.6, 3.35, 0.22), archFrameMat);
  glassEntryFrame.position.set(portX, 1.9, D * 0.5 + 0.12);
  const glassEntry = new THREE.Mesh(new THREE.BoxGeometry(12.0, 3.05, 0.24), archGlassMat);
  glassEntry.position.set(portX, 1.88, D * 0.5 + 0.16);
  wrap.add(glassEntryFrame);
  for (const mx of [-4.0, -1.35, 1.35, 4.0]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.10, 3.10, 0.28), ribSilverMat);
    mullion.position.set(portX + mx, 1.88, D * 0.5 + 0.20);
    wrap.add(mullion);
  }
  const entryTransom = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.10, 0.28), ribSilverMat);
  entryTransom.position.set(portX, 2.58, D * 0.5 + 0.20);
  wrap.add(entryTransom);
  const steps = new THREE.Mesh(new THREE.BoxGeometry(21.0, 0.45, 4.6), darkPlinthMat);
  steps.position.set(portX, 0.22, portZ + 0.8);
  steps.receiveShadow = true;
  const sign = createSignMesh('敬 文 圖 書 館', 'granite_gold', 11.8, 2.1, { transparent: true });
  sign.position.set(portX, 4.12, portZ + 1.66);
  wrap.add(glassEntry, steps, sign);

  // 深炭黑防水卷材平屋面 + 中央 5 跨高窗采光大厅（4 宽压型金属板带 + 3 条南北向玻璃采光带）+ 北端设备墙水箱 + 南侧双列空调外机
  const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.22, D - 0.2), darkRoofDeckMat);
  mainDeck.position.set(0, 14.56, 0);
  mainDeck.receiveShadow = true;
  wrap.add(mainDeck);

  const monitorW = 25.6;
  const monitorD = 27.6;
  const monitorH = 3.0;
  const monitorWhiteGeos = [];
  const monitorGlassGeos = [];
  const monitorFrameGeos = [];
  const monitorMetalGeos = [];
  const tankWhiteGeos = [];
  const weatheredMetalMat = getCachedSnowRoofMat('#7b8086', 0.48, 0.42);
  const equipWhiteMat = getCachedSolidMat('#b8b5ae', 0.78, 0.08);

  // 高窗厅底座主体（y = 14.5..17.5m）
  pushBox(monitorWhiteGeos, monitorW, monitorH, monitorD, 0, 14.5 + monitorH * 0.5, 0);
  // 南立面 5 跨：白柱分跨，中间 3 跨为横向深色长条高窗，两端 2 跨保持实墙
  const bayW = monitorW / 5;
  for (let i = 0; i <= 5; i += 1) {
    pushBox(monitorWhiteGeos, 0.42, monitorH + 0.1, 0.34, -monitorW * 0.5 + i * bayW, 14.5 + monitorH * 0.5, monitorD * 0.5 + 0.08);
  }
  for (const bi of [-1, 0, 1]) {
    const bx = bi * bayW;
    pushBox(monitorFrameGeos, bayW - 0.56, 1.38, 0.18, bx, 16.05, monitorD * 0.5 + 0.06);
    pushBox(monitorGlassGeos, bayW - 0.74, 1.18, 0.10, bx, 16.05, monitorD * 0.5 + 0.12);
    pushBox(monitorFrameGeos, 0.08, 1.22, 0.14, bx, 16.05, monitorD * 0.5 + 0.16);
  }
  // 高窗厅平微坡顶：4 条宽幅浅灰/风化暗灰压型金属板带 + 3 条南北向贯穿采光玻璃条
  const roofTopY = 17.58;
  const roofW = monitorW + 1.2; // 26.8m
  const roofD = monitorD + 1.2; // 28.8m
  pushBox(monitorWhiteGeos, roofW + 0.25, 0.32, roofD + 0.25, 0, roofTopY - 0.12, 0);
  const metalW = 4.35;
  const stripW = (roofW - 4 * metalW) / 3; // ~3.13m
  let curX = -roofW * 0.5;
  for (let k = 0; k < 4; k += 1) {
    pushBox(monitorMetalGeos, metalW, 0.22, roofD, curX + metalW * 0.5, roofTopY + 0.12, 0);
    curX += metalW;
    if (k < 3) {
      pushBox(monitorGlassGeos, stripW, 0.26, roofD - 0.6, curX + stripW * 0.5, roofTopY + 0.14, 0);
      pushBox(monitorFrameGeos, 0.12, 0.30, roofD - 0.4, curX + 0.06, roofTopY + 0.15, 0);
      pushBox(monitorFrameGeos, 0.12, 0.30, roofD - 0.4, curX + stripW - 0.06, roofTopY + 0.15, 0);
      curX += stripW;
    }
  }
  // 北缘通宽凸起设备/楼梯间墙体 + 西北角 9 台白色竖向水箱/机组（估算尺寸）
  pushBox(monitorWhiteGeos, W - 9.6, 2.05, 3.2, 0, 14.5 + 1.025, -D * 0.5 + 2.0);
  pushBox(monitorMetalGeos, W - 9.8, 0.14, 3.0, 0, 16.6, -D * 0.5 + 2.0);
  for (let ti = 0; ti < 9; ti += 1) {
    const tx = -18.2 + ti * 1.45;
    if (ti % 2 === 0) {
      const cyl = new THREE.CylinderGeometry(0.46, 0.46, 1.85, 10);
      cyl.translate(tx, 14.5 + 0.925, -D * 0.5 + 5.2);
      tankWhiteGeos.push(cyl);
    } else {
      pushBox(tankWhiteGeos, 0.95, 1.55, 0.95, tx, 14.5 + 0.775, -D * 0.5 + 5.2);
    }
  }
  // 南侧屋面平台东西双列白色空调外机/百叶罩（每列 5 台，加高至 1.55m 紧贴角楼女儿墙）
  for (const sx of [-1, 1]) {
    for (let ai = 0; ai < 5; ai += 1) {
      pushBox(tankWhiteGeos, 1.45, 1.55, 1.35, sx * 16.5, 14.66 + 0.775, 13.8 + ai * 1.9);
    }
  }

  addMerged(wrap, monitorWhiteGeos, whiteTrimMat);
  addMerged(wrap, monitorMetalGeos, weatheredMetalMat);
  addMerged(wrap, monitorFrameGeos, archFrameMat);
  addMerged(wrap, monitorGlassGeos, skylightMat, { castShadow: false });
  addMerged(wrap, tankWhiteGeos, equipWhiteMat);

  return { bodyMesh: upperBody, highlightMeshes, extraWallMat: creamArchWall, extraWallMats: [silverGridMat] };
}

// 6) 瘦西湖 017体育馆（三段错高平顶：西高主馆 14.5m + 东低训练馆 9.0m + 南 2F 附楼 + 深炭黑平屋顶白女儿墙 + 外露白梁柱框架窗网 + 东南内凹红褐 1F 门厅 + 北侧红薄雨棚）
export function buildShouxiGym(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const whiteWall = cloneFacadeMat(mats.wallMat, '#eceee9', { cellWidth: 2.4, coolRatio: 0.38 });
  const frameWhiteMat = getCachedSolidMat('#f1f2ee', 0.68, 0.04);
  const darkRoofMat = getCachedSnowRoofMat('#2d3136', 0.90, 0.04);
  const plinthMat = getCachedSolidMat('#5c6166', 0.86, 0.04);
  const redVestibuleMat = getCachedSolidMat('#7a352c', 0.84, 0.04);
  const northRedCanopyMat = getCachedSnowRoofMat('#a83c32', 0.66, 0.08);
  const mullionMat = getCachedSolidMat('#2b3238', 0.42, 0.45);
  const gridGlassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#6389a3'),
    color: '#d8eaf4',
    emissive: '#385870',
    emissiveIntensity: 0.0,
    roughness: 0.14,
    metalness: 0.42,
    envMapIntensity: 1.85,
  });

  // 对齐北边真实方位角（(-151.45, 79.56) -> (-108.89, 77.08)），rotation.y = +0.058 rad
  const yaw = Math.atan2(2.48, 42.56);
  const wrap = new THREE.Group();
  wrap.position.set(-124.0, 0, 99.2);
  wrap.rotation.y = yaw;
  bGroup.add(wrap);

  // 三段错高实体体量（估算高度：西主馆 14.5m / 东训练馆 9.0m / 南附楼 7.2m）
  const westHall = addUvBox(wrap, -5.6, 0.0, 43.2, 42.6, 0, 14.5, frameWhiteMat, darkRoofMat, plinthMat);
  const eastHall = addUvBox(wrap, 21.8, -3.5, 12.2, 35.6, 0, 9.0, frameWhiteMat, darkRoofMat, plinthMat);
  const southAnnex = addUvBox(wrap, -4.8, 20.6, 38.0, 3.0, 0, 7.2, frameWhiteMat, darkRoofMat, plinthMat);
  const highlightMeshes = [westHall, eastHall, southAnnex];

  const colGeos = [];
  const beamGeos = [];
  const glassGeos = [];
  const frameGeos = [];
  const parapetGeos = [];

  const addParapetBox = (cx, cz, w, d, roofY, h = 0.78, t = 0.42) => {
    pushBox(parapetGeos, w, h, t, cx, roofY + h * 0.5, cz - d * 0.5 + t * 0.5);
    pushBox(parapetGeos, w, h, t, cx, roofY + h * 0.5, cz + d * 0.5 - t * 0.5);
    pushBox(parapetGeos, t, h, d, cx - w * 0.5 + t * 0.5, roofY + h * 0.5, cz);
    pushBox(parapetGeos, t, h, d, cx + w * 0.5 - t * 0.5, roofY + h * 0.5, cz);
  };
  addParapetBox(-5.6, 0.0, 43.2, 42.6, 14.5);
  addParapetBox(21.8, -3.5, 12.2, 35.6, 9.0);
  addParapetBox(-4.8, 20.6, 38.0, 3.0, 7.2, 0.55, 0.34);

  // 辅助：外露白色混凝土梁柱网格 + 独立分格暗框玻璃窗（避免拉伸单块 UV）
  const addWindowGrid = (axis, fixedCoord, outward, spanStart, spanEnd, yLevels, bays, skipDoorBay = null) => {
    const span = spanEnd - spanStart;
    const step = span / bays;
    const yMin = yLevels[0][0];
    const yMax = yLevels[yLevels.length - 1][1];
    const hAll = yMax - yMin;
    for (let i = 0; i <= bays; i += 1) {
      const p = spanStart + i * step;
      if (axis === 'x') pushBox(colGeos, 0.44, hAll, 0.36, p, yMin + hAll * 0.5, fixedCoord + outward * 0.16);
      else pushBox(colGeos, 0.36, hAll, 0.44, fixedCoord + outward * 0.16, yMin + hAll * 0.5, p);
    }
    for (let fi = 0; fi < yLevels.length; fi += 1) {
      const [fy0, fy1] = yLevels[fi];
      const fh = fy1 - fy0;
      const mid = (spanStart + spanEnd) * 0.5;
      const skipBi = (skipDoorBay && skipDoorBay.floorIdx === fi) ? skipDoorBay.bayIdx : -1;
      if (axis === 'x') {
        pushBox(beamGeos, span + 0.4, 0.38, 0.40, mid, fy1, fixedCoord + outward * 0.18);
        if (skipBi >= 0) {
          const leftW = skipBi * step;
          const rightStart = spanStart + (skipBi + 1) * step;
          const rightW = spanEnd - rightStart;
          if (leftW > 0.2) pushBox(beamGeos, leftW, 0.28, 0.34, spanStart + leftW * 0.5, fy0, fixedCoord + outward * 0.16);
          if (rightW > 0.2) pushBox(beamGeos, rightW, 0.28, 0.34, rightStart + rightW * 0.5, fy0, fixedCoord + outward * 0.16);
        } else {
          pushBox(beamGeos, span + 0.4, 0.28, 0.34, mid, fy0, fixedCoord + outward * 0.16);
        }
      } else {
        pushBox(beamGeos, 0.40, 0.38, span + 0.4, fixedCoord + outward * 0.18, fy1, mid);
        pushBox(beamGeos, 0.34, 0.28, span + 0.4, fixedCoord + outward * 0.16, fy0, mid);
      }
      for (let bi = 0; bi < bays; bi += 1) {
        if (bi === skipBi) continue;
        const c = spanStart + (bi + 0.5) * step;
        const wPane = Math.max(0.8, step - 0.56);
        const hPane = Math.max(0.9, fh - 0.52);
        const cy = (fy0 + fy1) * 0.5;
        if (axis === 'x') {
          pushBox(frameGeos, wPane + 0.1, hPane + 0.1, 0.12, c, cy, fixedCoord + outward * 0.10);
          pushBox(glassGeos, wPane, hPane, 0.08, c, cy, fixedCoord + outward * 0.15);
          pushBox(frameGeos, 0.07, hPane, 0.10, c, cy, fixedCoord + outward * 0.18);
        } else {
          pushBox(frameGeos, 0.12, hPane + 0.1, wPane + 0.1, fixedCoord + outward * 0.10, cy, c);
          pushBox(glassGeos, 0.08, hPane, wPane, fixedCoord + outward * 0.15, cy, c);
          pushBox(frameGeos, 0.10, hPane, 0.07, fixedCoord + outward * 0.18, cy, c);
        }
      }
    }
  };

  // 东低馆：东 (+X) 8 跨双层大窗，北 (-Z) 4 跨双层大窗
  addWindowGrid('z', 27.9, 1, -20.6, 13.6, [[0.9, 4.7], [4.7, 8.6]], 8);
  addWindowGrid('x', -21.3, -1, 15.8, 27.6, [[0.9, 4.7], [4.7, 8.6]], 4);

  // 西高主馆：北 (-Z) / 西 (-X) 3 层外露框架长窗带 + 东 (+X) 暴露上部高窗带（y = 9.8..13.8）
  addWindowGrid('x', -21.3, -1, -26.8, 15.6, [[1.0, 4.8], [4.8, 9.2], [9.8, 13.8]], 9, { floorIdx: 0, bayIdx: 6 });
  addWindowGrid('z', -27.2, -1, -20.6, 20.6, [[1.0, 4.8], [4.8, 9.2], [9.8, 13.8]], 8);
  addWindowGrid('x', 21.3, 1, -26.2, 15.2, [[9.8, 13.8]], 8);
  addWindowGrid('z', 16.0, 1, -20.4, 13.6, [[9.8, 13.8]], 7);

  // 南 2F 附楼南立面窗带
  addWindowGrid('x', 22.1, 1, -23.0, 13.4, [[0.9, 3.8], [3.8, 6.7]], 8);

  // 东南内凹转角 1F 暗红褐入口门厅（避开东低馆南壁 z=14.3 防 Z-fighting）+ 门前混凝土地台
  const vestW = 9.6;
  const vestD = 5.9;
  const vestH = 4.2;
  const vestX = 20.9;
  const vestZ = 17.5;
  const vestApron = new THREE.Mesh(new THREE.BoxGeometry(vestW + 1.8, 0.16, vestD + 3.2), plinthMat);
  vestApron.position.set(vestX, 0.08, vestZ + 0.6);
  const vestBox = new THREE.Mesh(new THREE.BoxGeometry(vestW, vestH, vestD), redVestibuleMat);
  vestBox.position.set(vestX, vestH * 0.5, vestZ);
  vestBox.castShadow = true;
  const vestCap = new THREE.Mesh(new THREE.BoxGeometry(vestW + 0.5, 0.34, vestD + 0.5), frameWhiteMat);
  vestCap.position.set(vestX, vestH + 0.17, vestZ);
  const vestDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(5.5, 3.15, 0.22), mullionMat);
  vestDoorFrame.position.set(vestX, 1.68, vestZ + vestD * 0.5 + 0.04);
  const vestDoor = new THREE.Mesh(new THREE.BoxGeometry(5.1, 2.85, 0.24), gridGlassMat);
  vestDoor.position.set(vestX, 1.66, vestZ + vestD * 0.5 + 0.08);
  wrap.add(vestDoorFrame);
  for (const mx of [-1.7, 0, 1.7]) {
    const vm = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.88, 0.28), frameWhiteMat);
    vm.position.set(vestX + mx, 1.66, vestZ + vestD * 0.5 + 0.11);
    wrap.add(vm);
  }
  const vestSteps = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.28, 1.4), plinthMat);
  vestSteps.position.set(vestX, 0.14, vestZ + vestD * 0.5 + 0.65);
  const vestSign = createSignMesh('體 育 館', 'granite_gold', 6.4, 1.25, { transparent: true });
  vestSign.position.set(vestX, 3.62, vestZ + vestD * 0.5 + 0.12);
  wrap.add(vestApron, vestBox, vestCap, vestDoor, vestSteps, vestSign);
  highlightMeshes.push(vestBox);

  // 北立面小型薄红色入口雨棚（对齐 bi=6 跨中心 x=3.82，避免梁柱穿门）
  const nDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(3.7, 3.0, 0.22), mullionMat);
  nDoorFrame.position.set(3.82, 1.5, -21.38);
  const nDoor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.75, 0.24), gridGlassMat);
  nDoor.position.set(3.82, 1.45, -21.42);
  const nCanopy = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 1.8), northRedCanopyMat);
  nCanopy.position.set(3.82, 3.25, -22.2);
  nCanopy.castShadow = true;
  const tieRodMat = getCachedSolidMat('#dce0e4', 0.32, 0.60);
  for (const rx of [2.12, 5.52]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.05, 8), tieRodMat);
    rod.rotation.x = 0.72;
    rod.position.set(rx, 3.92, -21.95);
    wrap.add(rod);
  }
  wrap.add(nDoorFrame, nDoor, nCanopy);

  addMerged(wrap, colGeos, frameWhiteMat);
  addMerged(wrap, beamGeos, frameWhiteMat);
  addMerged(wrap, parapetGeos, frameWhiteMat);
  addMerged(wrap, frameGeos, mullionMat, { castShadow: false });
  addMerged(wrap, glassGeos, gridGlassMat, { castShadow: false });

  return { bodyMesh: westHall, highlightMeshes, extraWallMat: whiteWall };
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

// 8) 瘦西湖 007化学化工学院（4F/5F 错落多翼 + 纯乳白外墙低勒脚 + 1F 平雨棚上 2F–5F 四通高巨柱古典门廊与 5F 凉廊 + 灰褐坡顶组 + 西北炭黑顶化学排风管阵 + 4F 青绿玻璃楼梯井）
export function buildShouxiChemistryHall(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const blChem = getCachedBlenderModelSync('buildings', 'shouxi_chemistry_hall');
  if (blChem?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(1.5, 0, 159.5);
    wrap.rotation.y = Math.atan2(4.21, 55.40);
    bGroup.add(wrap);
    blChem.group.userData.noMerge = true;
    blChem.group.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      o.userData.noMerge = true;
      o.castShadow = o.material?.name !== 'shared_glass';
      o.receiveShadow = true;
    });
    wrap.add(blChem.group);
    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(62.0, 23.0, 72.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(4.5, 11.5, 1.5);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
  const lowPlinthMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
    map: getStoneTexture('#4f5459'),
    bumpMap: stoneBump,
    bumpScale: 0.04,
    roughness: 0.88,
  }), 0.65, 0.72);
  const whiteClassicWall = cloneFacadeMat(mats.wallMat, '#ecece8', { cellWidth: 2.3, coolRatio: 0.25 });
  const whiteClassicMat = getCachedSolidMat('#f2f2ee', 0.72, 0.04);
  const darkRoofMat = getCachedSnowRoofMat('#2e3236', 0.90, 0.04);
  const greyBrownRoofMat = getCachedTileRoofMat('#6b635a', null);
  const ductSilverMat = getCachedSolidMat('#b8c0c6', 0.38, 0.56);
  const tealStairMat = new THREE.MeshStandardMaterial({
    map: getCurtainWallTexture('#3f827c'),
    roughness: 0.14,
    metalness: 0.44,
    envMapIntensity: 1.9,
  });

  // 对齐北边真实方位角（[-25.26, 127.63] -> [30.14, 123.42]），rotation.y = +0.0758 rad
  const yaw = Math.atan2(4.21, 55.40);
  const wrap = new THREE.Group();
  wrap.position.set(1.5, 0, 159.5);
  wrap.rotation.y = yaw;
  bGroup.add(wrap);

  // 多翼错落实体（估算：NW 实验翼 & 中央主厅 5F=18.5m；NE 东伸翼 & 南东伸翼 4F=14.5m）
  const nwWing = addUvBox(wrap, -10.0, -13.6, 28.0, 40.2, 0, 18.5, whiteClassicWall, darkRoofMat, lowPlinthMat);
  const centerHall = addUvBox(wrap, 11.75, 0.0, 15.5, 32.0, 0, 18.5, whiteClassicWall, greyBrownRoofMat, lowPlinthMat);
  const neWing = addUvBox(wrap, 17.4, -24.9, 26.8, 17.8, 0, 14.5, whiteClassicWall, darkRoofMat, lowPlinthMat);
  const southWing = addUvBox(wrap, 17.35, 26.4, 31.7, 20.8, 0, 14.5, whiteClassicWall, darkRoofMat, lowPlinthMat);
  const highlightMeshes = [nwWing, centerHall, neWing, southWing];

  const trimGeos = [];
  const parapetGeos = [];
  const ductGeos = [];
  const addParapet = (cx, cz, w, d, ry, h = 0.72, t = 0.40) => {
    pushBox(parapetGeos, w, h, t, cx, ry + h * 0.5, cz - d * 0.5 + t * 0.5);
    pushBox(parapetGeos, w, h, t, cx, ry + h * 0.5, cz + d * 0.5 - t * 0.5);
    pushBox(parapetGeos, t, h, d, cx - w * 0.5 + t * 0.5, ry + h * 0.5, cz);
    pushBox(parapetGeos, t, h, d, cx + w * 0.5 - t * 0.5, ry + h * 0.5, cz);
  };
  addParapet(-10.0, -13.6, 28.0, 40.2, 18.5);
  addParapet(17.4, -24.9, 26.8, 17.8, 14.5);
  addParapet(17.35, 26.4, 31.7, 20.8, 14.5);
  // 极低 0.55m 深色防潮勒脚线
  pushBox(parapetGeos, 28.2, 0.55, 40.4, -10.0, 0.275, -13.6);

  // 西北 5F 屋面：成排银灰色化学通风橱排风管、汇流静压箱与立式风帽阵列（估算尺寸）
  for (let row = 0; row < 3; row += 1) {
    const rx = -19.2 + row * 7.8;
    pushBox(ductGeos, 1.05, 0.95, 26.5, rx, 19.25, -14.2);
    for (let k = 0; k < 6; k += 1) {
      const kz = -25.5 + k * 4.5;
      const stack = new THREE.CylinderGeometry(0.28, 0.34, 2.35, 8);
      stack.translate(rx, 20.05, kz);
      ductGeos.push(stack);
      const cowl = new THREE.ConeGeometry(0.50, 0.36, 8);
      cowl.translate(rx, 21.35, kz);
      ductGeos.push(cowl);
    }
  }

  // 中央 5F 屋顶：深进深灰褐双坡顶 + 南北两肩略矮灰褐四坡亭顶（均含 applyRoofSnow）
  const mainGable = createGableRoof(17.2, 16.4, 3.3, greyBrownRoofMat, whiteClassicMat);
  mainGable.position.set(12.2, 18.55, 0);
  wrap.add(mainGable);
  for (const sz of [-1, 1]) {
    const shoulderHip = createHipRoof(14.8, 8.6, 2.35, greyBrownRoofMat);
    shoulderHip.position.set(11.6, 18.55, sz * 11.4);
    wrap.add(shoulderHip);
  }

  // 东向 U 形内院古典门廊（1F 贯通平雨棚 + 2F–5F 四通高白巨柱 + 三角山花 + 5F 宝瓶栏杆凹凉廊）
  const portX = 19.5;
  pushBox(trimGeos, 3.6, 0.55, 32.0, portX + 1.8, 3.85, 0); // 1F 贯通平雨棚顶
  const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 31.6), darkRoofMat);
  canopyRoof.position.set(portX + 1.8, 4.16, 0);
  const lobbyGlassFrame = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.45, 17.2), getCachedSolidMat('#2e363c', 0.44, 0.42));
  lobbyGlassFrame.position.set(portX + 0.12, 1.9, 0);
  const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.2, 16.6), tealStairMat);
  lobbyGlass.position.set(portX + 0.18, 1.9, 0);
  wrap.add(lobbyGlassFrame);
  for (const mz of [-5.6, -2.8, 0, 2.8, 5.6]) {
    const lm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.25, 0.10), whiteClassicMat);
    lm.position.set(portX + 0.20, 1.9, mz);
    wrap.add(lm);
  }
  const portSteps = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.45, 29.0), lowPlinthMat);
  portSteps.position.set(portX + 2.4, 0.22, 0);
  portSteps.receiveShadow = true;
  wrap.add(canopyRoof, lobbyGlass, portSteps);
  for (const cz of [-12.2, -7.2, -2.4, 2.4, 7.2, 12.2]) {
    pushBox(trimGeos, 0.52, 3.6, 0.52, portX + 3.15, 1.8, cz); // 1F 雨棚纤细方柱（对称落于石台）
  }

  // 4 根通高白色巨柱直接立于 1F 雨棚顶（y = 4.1..18.0m），一口气贯通 2F–5F 承托檐部与三角山花
  for (const cz of [-6.9, -2.3, 2.3, 6.9]) {
    pushBox(trimGeos, 0.84, 13.9, 0.84, portX + 3.0, 4.1 + 6.95, cz);
    pushBox(trimGeos, 1.12, 0.36, 1.12, portX + 3.0, 4.28, cz); // 柱础
    pushBox(trimGeos, 1.16, 0.42, 1.16, portX + 3.0, 17.85, cz); // 柱头
  }
  pushBox(trimGeos, 4.4, 0.92, 17.6, portX + 1.8, 18.42, 0);
  const ped = createPediment(18.2, 3.2, 3.6, whiteClassicMat);
  ped.rotation.y = Math.PI / 2;
  ped.position.set(portX + 2.1, 18.88, 0);
  // 山花外框立体线脚三角 + 内凹阴影三角心
  const pedInner = createPediment(14.8, 2.25, 0.26, getCachedSolidMat('#c6c4bc', 0.82));
  pedInner.rotation.y = Math.PI / 2;
  pedInner.position.set(portX + 3.88, 19.16, 0);
  const pedTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.34, 9.85), whiteClassicMat);
  pedTrimL.position.set(portX + 3.96, 20.52, -4.45);
  pedTrimL.rotation.x = -0.34;
  const pedTrimR = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.34, 9.85), whiteClassicMat);
  pedTrimR.position.set(portX + 3.96, 20.52, 4.45);
  pedTrimR.rotation.x = 0.34;
  const pedTrimB = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 18.6), whiteClassicMat);
  pedTrimB.position.set(portX + 3.96, 18.92, 0);
  wrap.add(ped, pedInner, pedTrimL, pedTrimR, pedTrimB);

  // 5F 凹入凉廊浅灰阴影背墙 + 玻璃窗门（加白色十字窗格）+ 清晰白色镂空宝瓶栏杆（中央 4 柱间与两侧肩跨全覆盖）
  const loggiaBackMat = getCachedSolidMat('#aeb4ba', 0.84);
  const loggiaBack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.35, 30.8), loggiaBackMat);
  loggiaBack.position.set(portX + 0.10, 16.32, 0);
  wrap.add(loggiaBack);
  for (const wz of [-12.0, -9.2, -4.6, 0, 4.6, 9.2, 12.0]) {
    const ld = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.35, 1.85), tealStairMat);
    ld.position.set(portX + 0.20, 16.05, wz);
    wrap.add(ld);
    pushBox(trimGeos, 0.42, 2.38, 0.08, portX + 0.24, 16.05, wz);
    pushBox(trimGeos, 0.42, 0.08, 1.88, portX + 0.24, 16.35, wz);
  }
  for (const [rz, rw] of [[0, 14.8], [-11.5, 7.2], [11.5, 7.2]]) {
    pushBox(trimGeos, 0.22, 0.16, rw, portX + 2.55, 14.70, rz);
    pushBox(trimGeos, 0.30, 0.14, rw, portX + 2.55, 15.66, rz);
    for (let bz = rz - rw * 0.46; bz <= rz + rw * 0.46 + 0.01; bz += 0.58) {
      pushBox(trimGeos, 0.14, 0.86, 0.14, portX + 2.55, 15.18, bz);
    }
    pushBox(trimGeos, 2.6, 3.35, 0.35, portX + 0.75, 16.3, rz - rw * 0.5);
  }
  pushBox(trimGeos, 2.6, 3.35, 0.35, portX + 0.75, 16.3, 15.1);

  // 南北 4F 东伸翼端头：纯白实墙侧板 + 居中青绿玻璃楼梯幕墙（压低至 4F 檐下 y=0.6..14.2m）
  pushBox(trimGeos, 0.26, 13.8, 17.5, 30.78, 7.5, -24.9);
  pushBox(trimGeos, 0.26, 13.8, 20.5, 33.18, 7.5, 26.4);
  const neStair = new THREE.Mesh(new THREE.BoxGeometry(0.42, 13.6, 4.2), tealStairMat);
  neStair.position.set(30.98, 7.4, -24.9);
  const sStair = new THREE.Mesh(new THREE.BoxGeometry(0.42, 13.6, 4.6), tealStairMat);
  sStair.position.set(33.38, 7.4, 26.4);
  wrap.add(neStair, sStair);

  addMerged(wrap, trimGeos, whiteClassicMat);
  addMerged(wrap, parapetGeos, whiteClassicMat);
  addMerged(wrap, ductGeos, ductSilverMat);

  return { bodyMesh: nwWing, highlightMeshes, extraWallMat: whiteClassicWall };
}

// 9) 瘦西湖 022文科楼 & 023理科楼（错落多翼丁字红瓦坡顶+白灰脊线 + 青砖深灰框 3F 门楼开窗 + 1–2F 窄白匾带 + 南外廊通高青砖方柱列）
export function buildShouxiTwinBrickHall(bGroup, ring, obb, mats, darkPortalMat, roofPbr, { label = '文 科 楼', railColor = '#f0eee8' }) {
  const blTwin = getCachedBlenderModelSync('buildings', 'shouxi_twin_brick_hall');
  if (blTwin?.group) {
    const isWenke = label.includes('文');
    const brickWall = cloneFacadeMat(mats.wallMat, isWenke ? '#e6ecf2' : '#f4f7fa', { cellWidth: 2.2, coolRatio: 0.22 });
    const redTileMat = applyRoofSnow(new THREE.MeshStandardMaterial({
      map: getRoofTexture('#b54b38'),
      bumpMap: roofPbr.bumpMap,
      bumpScale: 0.09,
      roughnessMap: roofPbr.roughnessMap,
      roughness: 0.86,
    }), { minUp: 0.44, maxUp: 0.82, strength: 0.96 });
    const trimWhite = getCachedSolidMat('#ecebe4', 0.74, 0.04);
    const ridgeWhiteMat = getCachedSolidMat('#e5e3dc', 0.72, 0.04);
    const railMat = new THREE.MeshStandardMaterial({ color: railColor, roughness: 0.76 });

    // 1) 精确 ring 青砖基座、墙身与外檐带（022/023 多边形轮廓不一致，由 JS 按真实多边形生成）
    const part = createExtrudedPart(ring, null, 0.72, 10.8, { ...mats, wallMat: brickWall });
    bGroup.add(part.plinthMesh, part.bodyMesh);
    bGroup.add(createPerimeterBand(ring, 10.52, 0.32, 0.34, trimWhite));
    const highlightMeshes = [part.bodyMesh];

    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);

    const cosR = Math.cos(obb.angle);
    const sinR = Math.sin(obb.angle);
    const toLocal = (wx, wz) => {
      const dx = wx - obb.cx;
      const dz = wz - obb.cz;
      return [dx * cosR + dz * sinR, -dx * sinR + dz * cosR];
    };

    // 2) 各楼精确多翼红瓦四坡屋顶与白灰屋脊（沿用原 JS 世界矩形与标高）
    const ridgeGeos = [];
    const addWingHipLocal = (wx0, wx1, wz0, wz1, h = 3.1, over = 0.85, addRidge = true) => {
      const [lx, lz] = toLocal((wx0 + wx1) * 0.5, (wz0 + wz1) * 0.5);
      const wX = (wx1 - wx0) + over * 2;
      const wZ = (wz1 - wz0) + over * 2;
      const r = createHipRoof(wX, wZ, h, redTileMat);
      r.position.set(lx, 10.82, lz);
      r.userData.noMerge = true;
      wrap.add(r);
      if (addRidge) {
        if (wX >= wZ) {
          const rLen = Math.max(0.8, wX - wZ * 0.86);
          pushBox(ridgeGeos, rLen, 0.22, 0.22, lx, 10.82 + h + 0.08, lz);
        } else {
          const rLen = Math.max(0.8, wZ - wX * 0.86);
          pushBox(ridgeGeos, 0.22, 0.22, rLen, lx, 10.82 + h + 0.08, lz);
        }
      }
    };
    if (isWenke) {
      addWingHipLocal(124.0, 173.2, 30.8, 45.2, 3.3, 0.85, true);
      addWingHipLocal(109.7, 125.0, 35.2, 45.4, 2.7, 0.80, true);
      addWingHipLocal(172.0, 189.2, 33.0, 42.5, 2.6, 0.80, true);
      addWingHipLocal(124.6, 135.4, 44.0, 49.9, 2.2, 0.72, false);
      addWingHipLocal(160.8, 173.2, 43.2, 48.5, 2.2, 0.72, false);
    } else {
      addWingHipLocal(-33.4, 18.6, 41.2, 60.4, 3.4, 0.88, true);
      addWingHipLocal(-47.2, -17.5, 40.8, 63.2, 3.1, 0.90, true);
      addWingHipLocal(17.2, 37.8, 36.4, 54.4, 3.2, 0.88, true);
    }
    addMerged(wrap, ridgeGeos, ridgeWhiteMat, { castShadow: false });

    // 3) 共享 GLB 原型（南墙基准 pz=0 对齐 wrap 内 z=southZ，自然尺度 1:1）
    const southZ = Math.max(3.8, findSouthWallZAtX(ring, obb.cx, obb.cz + obb.width * 0.42) - obb.cz);
    blTwin.group.userData.noMerge = true;
    let twinClayRoof = null;
    blTwin.group.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      o.userData.noMerge = true;
      o.castShadow = o.material?.name !== 'shared_glass';
      o.receiveShadow = true;
      if (o.material?.name === 'shared_grey_brick') {
        const gb = o.material.clone();
        gb.onBeforeCompile = o.material.onBeforeCompile;
        gb.customProgramCacheKey = o.material.customProgramCacheKey;
        // shared_grey_brick 原贴图偏浅麻灰，乘色压至深青灰砖（022 更深、023 略浅），与 JS 青砖墙身统一
        gb.color.set(isWenke ? '#aeb8c2' : '#bcc6d0');
        gb.name = isWenke ? 'twin_gb_wenke' : 'twin_gb_like';
        o.material = gb;
      } else if (o.material?.name === 'shared_roof_clay') {
        if (!twinClayRoof) {
          twinClayRoof = o.material.clone();
          twinClayRoof.onBeforeCompile = o.material.onBeforeCompile;
          twinClayRoof.customProgramCacheKey = o.material.customProgramCacheKey;
          twinClayRoof.color.set('#d29486'); // 校橙红为深砖红，匹配各楼多翼红瓦坡顶
          twinClayRoof.name = 'twin_roof_clay_red';
        }
        o.material = twinClayRoof;
      }
    });
    blTwin.group.position.set(0, 0, southZ);
    wrap.add(blTwin.group);

    // 4) 动态中文门牌（置于白匾带前 0.30m 净距处，牌匾面 pz=1.46 -> wrap z = southZ + 1.46）
    const hSign = createSignMesh(label, 'brick_plaque_crisp', 6.8, 1.05, { transparent: false });
    hSign.position.set(0, 4.625, southZ + 1.46 + 0.30);
    hSign.userData.noMerge = true;
    wrap.add(hSign);

    // 5) railColor 逐楼外廊栏杆（022 白 / 023 红），精确落于 GLB 楼板顶 4.18 / 7.58 上
    const railGeos = [];
    for (const sy of [4.18, 7.58]) {
      for (const [xa, xb] of [[-13.5, -6.0], [6.0, 13.5]]) {
        const ln = xb - xa;
        const xm = (xa + xb) * 0.5;
        const rz = southZ + 1.63;
        pushBox(railGeos, ln, 0.12, 0.15, xm, sy + 0.04, rz);
        pushBox(railGeos, ln, 0.11, 0.17, xm, sy + 0.88, rz);
        const nb = Math.max(4, Math.round(ln / 0.44));
        for (let i = 0; i <= nb; i += 1) {
          pushBox(railGeos, 0.075, 0.80, 0.08, xa + (ln * i) / nb, sy + 0.45, rz);
        }
      }
    }
    addMerged(wrap, railGeos, railMat);

    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(obb.length, 15.0, obb.width + 5.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(obb.cx, 7.5, obb.cz);
    pickProxy.rotation.y = -obb.angle;
    pickProxy.userData.noMerge = true;
    bGroup.add(pickProxy);
    highlightMeshes.push(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy], extraWallMat: brickWall };
  }
  const redTileMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getRoofTexture('#b54b38'),
    bumpMap: roofPbr.bumpMap,
    bumpScale: 0.09,
    roughnessMap: roofPbr.roughnessMap,
    roughness: 0.86,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.96 });
  const isWenke = label.includes('文');
  // mats.wallMat 已含深青灰砖色，使用明亮乘色避免相乘发黑；理科楼更浅
  const brickWall = cloneFacadeMat(mats.wallMat, isWenke ? '#e6ecf2' : '#f4f7fa', { cellWidth: 2.2, coolRatio: 0.22 });
  const darkBrickMat = getCachedSolidMat(isWenke ? '#666f78' : '#7b838b', 0.84, 0.04);
  const pilasterPlasterMat = getCachedSolidMat(isWenke ? '#9ea4aa' : '#bfc4c8', 0.78, 0.04);
  const woodFrameMat = getCachedSolidMat('#4a3226', 0.72, 0.06);
  const railMat = new THREE.MeshStandardMaterial({ color: railColor, roughness: 0.76 });
  const trimWhite = getCachedSolidMat('#ecebe4', 0.74, 0.04);
  const ridgeWhiteMat = getCachedSolidMat('#e5e3dc', 0.72, 0.04);
  const winGlassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#4a6070'),
    color: '#c8dce6',
    emissive: '#ffdca0',
    emissiveMap: getWindowNightEmissiveTexture(),
    emissiveIntensity: 0.0,
    roughness: 0.16,
    metalness: 0.36,
  });

  const part = createExtrudedPart(ring, null, 0.72, 10.8, { ...mats, wallMat: brickWall });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, 10.52, 0.32, 0.34, trimWhite));
  const highlightMeshes = [part.bodyMesh];

  // 在 wrap（对齐 -obb.angle）内构建正交多翼丁字红瓦坡屋顶 + 白灰屋脊线（零转角穿模）
  const wrap = new THREE.Group();
  wrap.position.set(obb.cx, 0, obb.cz);
  wrap.rotation.y = -obb.angle;
  bGroup.add(wrap);

  const cosR = Math.cos(obb.angle);
  const sinR = Math.sin(obb.angle);
  const toLocal = (wx, wz) => {
    const dx = wx - obb.cx;
    const dz = wz - obb.cz;
    return [dx * cosR + dz * sinR, -dx * sinR + dz * cosR];
  };
  const ridgeGeos = [];
  const addWingHipLocal = (wx0, wx1, wz0, wz1, h = 3.1, over = 0.85, addRidge = true) => {
    const [lx, lz] = toLocal((wx0 + wx1) * 0.5, (wz0 + wz1) * 0.5);
    const wX = (wx1 - wx0) + over * 2;
    const wZ = (wz1 - wz0) + over * 2;
    const r = createHipRoof(wX, wZ, h, redTileMat);
    r.position.set(lx, 10.82, lz);
    wrap.add(r);
    if (addRidge) {
      if (wX >= wZ) {
        const rLen = Math.max(0.8, wX - wZ * 0.86);
        pushBox(ridgeGeos, rLen, 0.22, 0.22, lx, 10.82 + h + 0.08, lz);
      } else {
        const rLen = Math.max(0.8, wZ - wX * 0.86);
        pushBox(ridgeGeos, 0.22, 0.22, rLen, lx, 10.82 + h + 0.08, lz);
      }
    }
  };
  if (isWenke) {
    addWingHipLocal(124.0, 173.2, 30.8, 45.2, 3.3, 0.85, true);
    addWingHipLocal(109.7, 125.0, 35.2, 45.4, 2.7, 0.80, true);
    addWingHipLocal(172.0, 189.2, 33.0, 42.5, 2.6, 0.80, true);
    addWingHipLocal(124.6, 135.4, 44.0, 49.9, 2.2, 0.72, false);
    addWingHipLocal(160.8, 173.2, 43.2, 48.5, 2.2, 0.72, false);
  } else {
    addWingHipLocal(-33.4, 18.6, 41.2, 60.4, 3.4, 0.88, true);
    addWingHipLocal(-47.2, -17.5, 40.8, 63.2, 3.1, 0.90, true);
    addWingHipLocal(17.2, 37.8, 36.4, 54.4, 3.2, 0.88, true);
  }
  addMerged(wrap, ridgeGeos, ridgeWhiteMat, { castShadow: false });

  const southZ = Math.max(3.8, findSouthWallZAtX(ring, obb.cx, obb.cz + obb.width * 0.42) - obb.cz);
  const verW = isWenke ? 25.0 : 27.0; // 严格收敛于中段凹廊，避开两端错位翼楼
  const colGeos = [];
  const woodGeos = [];
  const paneGeos = [];
  const pilGeos = [];

  for (const fy of [4.2, 7.6]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(verW, 0.24, 1.55), trimWhite);
    slab.position.set(0, fy, southZ + 0.62);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(verW - 0.2, 0.90, 0.20), railMat);
    rail.position.set(0, fy + 0.55, southZ + 1.24);
    wrap.add(slab, rail);
  }
  // 通高青灰砖竖向方柱均匀分跨（避开中心门楼 11.2m）
  const colPositions = isWenke ? [-12.2, -8.8, -5.8, 5.8, 8.8, 12.2] : [-13.2, -9.6, -5.8, 5.8, 9.6, 13.2];
  for (const cx of colPositions) {
    pushBox(colGeos, 0.48, 10.6, 0.48, cx, 5.3, southZ + 1.24);
  }

  // 居中 3F 青砖穿堂门楼（直抵主檐口，无白盒子、无独立小帽顶）
  const gateW = 11.2;
  const gateBox = new THREE.Mesh(new THREE.BoxGeometry(gateW, 10.75, 1.25), darkBrickMat);
  gateBox.position.set(0, 5.375, southZ + 0.72);
  gateBox.castShadow = true;
  wrap.add(gateBox);
  for (const px of [-gateW * 0.5 + 0.35, gateW * 0.5 - 0.35]) {
    pushBox(pilGeos, 0.78, 10.8, 1.42, px, 5.4, southZ + 0.78);
  }
  // 1F 三跨青砖柱廊、双开深框玻璃门与两级石阶
  for (const px of [-4.2, -1.65, 1.65, 4.2]) {
    pushBox(colGeos, 0.66, 4.0, 0.66, px, 2.0, southZ + 1.38);
  }
  const gateDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.05, 0.24), woodFrameMat);
  gateDoorFrame.position.set(0, 1.65, southZ + 1.32);
  const gateDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.75, 0.14), winGlassMat);
  gateDoorGlass.position.set(0, 1.62, southZ + 1.38);
  const gateStep = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.36, 1.4), trimWhite);
  gateStep.position.set(0, 0.18, southZ + 1.95);
  // 仅在 1F–2F 之间设一道 1.2m 高窄白匾额带（“文 科 楼” / “理 科 楼”）
  const band = new THREE.Mesh(new THREE.BoxGeometry(gateW + 0.25, 1.18, 1.48), trimWhite);
  band.position.set(0, 4.55, southZ + 0.80);
  const hSign = createSignMesh(label, 'brick_plaque_crisp', 6.8, 1.05, { transparent: false });
  hSign.position.set(0, 4.55, southZ + 1.56);
  wrap.add(gateDoorFrame, gateDoorGlass, gateStep, band, hSign);

  // 2F 与 3F 各 3 扇大型棕色木格窗
  for (const fy of [6.55, 9.25]) {
    for (const wx of [-3.1, 0, 3.1]) {
      pushBox(woodGeos, 2.25, 1.95, 0.16, wx, fy, southZ + 1.36);
      pushBox(paneGeos, 1.95, 1.68, 0.10, wx, fy, southZ + 1.40);
      pushBox(woodGeos, 0.08, 1.72, 0.12, wx, fy, southZ + 1.44);
      pushBox(woodGeos, 2.0, 0.08, 0.12, wx, fy + 0.22, southZ + 1.44);
    }
  }
  addMerged(wrap, colGeos, darkBrickMat);
  addMerged(wrap, pilGeos, pilasterPlasterMat);
  addMerged(wrap, woodGeos, woodFrameMat);
  addMerged(wrap, paneGeos, winGlassMat, { castShadow: false });

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: brickWall, extraWallMats: [winGlassMat] };
}

// 10) 瘦西湖 065教育科学院（对照实拍 065教育科学院_正面_01.jpg：3F 象牙白中央突出主亭+对称 2F 东西翼+浅灰坡屋顶+仅中央 3 跨半圆拱窗+平直暗棕红雨篷）
export function buildShouxiEduScienceHall(bGroup, ring, obb, mats, darkPortalMat, stoneBump) {
  const ivoryWall = cloneFacadeMat(mats.wallMat, '#edeae0', { cellWidth: 2.3, coolRatio: 0.28 });
  const trimWhite = getCachedSolidMat('#f4f2ec', 0.74, 0.04);
  const plinthMat = getCachedSolidMat('#8a8c8e', 0.84, 0.04);
  const lightGreyRoofMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getCrispTileRoofTexture('#8c9298'),
    roughness: 0.78,
    metalness: 0.04,
  }), { minUp: 0.44, maxUp: 0.82, strength: 0.94 });
  const roofDeckMat = getCachedSnowRoofMat('#8c9298', 0.82, 0.04);
  const brownRedCanopyMat = getCachedSnowRoofMat('#8a3c32', 0.72, 0.06);
  const stepStoneMat = getCachedSolidMat('#a8685c', 0.82, 0.04);
  const archGlassMat = new THREE.MeshStandardMaterial({
    map: getReflectiveWindowTexture('#5f849c'),
    color: '#d8eaf4',
    roughness: 0.14,
    metalness: 0.40,
    envMapIntensity: 1.85,
  });

  // 2F 全轮廓基座（32 顶点 GIS 实测轮廓挤出至 7.8m）
  const H2 = 7.8; // 估算：东西两翼 2F
  const H3 = 11.4; // 估算：中央突出 3F
  const part = createExtrudedPart(ring, null, 0.75, H2, { ...mats, wallMat: ivoryWall, roofCapMat: roofDeckMat, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  bGroup.add(createPerimeterBand(ring, H2 - 0.10, 0.42, 0.56, trimWhite));

  // 2F 各翼浅灰四坡屋顶（严贴 32 顶点真实范围）
  const wingRoofs = [
    [0.4, 49.5, -162.5, -147.5, 1.9],    // 西翼
    [65.5, 113.6, -163.8, -149.3, 1.9],  // 东翼
    [94.8, 110.6, -188.6, -163.8, 1.9],  // 东北后翼
    [44.0, 71.5, -179.1, -163.5, 2.0],   // 北中后厅
  ];
  for (const [x0, x1, z0, z1, rh] of wingRoofs) {
    const r = createHipRoof((x1 - x0) + 1.0, (z1 - z0) + 1.0, rh, lightGreyRoofMat);
    r.position.set((x0 + x1) * 0.5, H2 + 0.08, (z0 + z1) * 0.5);
    bGroup.add(r);
  }

  // 3F 中央突出主 pavilion（x=49.2..65.8, z=-163.2..-147.0, y=7.7..11.4m）
  const center3F = addUvBox(bGroup, 57.5, -155.1, 16.6, 16.2, H2 - 0.1, H3 - H2 + 0.1, ivoryWall, roofDeckMat, plinthMat);
  const centerCornice = new THREE.Mesh(new THREE.BoxGeometry(17.4, 0.44, 17.0), trimWhite);
  centerCornice.position.set(57.5, H3 - 0.06, -155.1);
  const centerRoof = createHipRoof(17.8, 17.4, 2.1, lightGreyRoofMat);
  centerRoof.position.set(57.5, H3 + 0.08, -155.1);
  bGroup.add(centerCornice, centerRoof);
  const highlightMeshes = [part.bodyMesh, center3F];

  // 正南中央立面（x=57.5, z=-147.0）：3F 仅中央 3 跨圆拱窗 + 2F 方窗 + 1F 平直暗棕红悬挑雨篷
  const wrap = new THREE.Group();
  wrap.position.set(57.5, 0, -147.0);
  bGroup.add(wrap);

  const trimGeos = [];
  const glassGeos = [];

  // 3F 4 根古典壁柱 + 3 跨半圆拱窗（ExtrudeGeometry absarc，杜绝假半圆）
  for (const px of [-6.4, -2.15, 2.15, 6.4]) {
    pushBox(trimGeos, 0.54, 3.6, 0.36, px, 9.6, 0.14);
  }
  const archOuter = new THREE.Shape();
  archOuter.moveTo(-1.12, 0);
  archOuter.lineTo(-1.12, 1.35);
  archOuter.absarc(0, 1.35, 1.12, Math.PI, 0, true);
  archOuter.lineTo(1.12, 0);
  archOuter.closePath();
  const archInner = new THREE.Shape();
  archInner.moveTo(-0.92, 0.12);
  archInner.lineTo(-0.92, 1.35);
  archInner.absarc(0, 1.35, 0.92, Math.PI, 0, true);
  archInner.lineTo(0.92, 0.12);
  archInner.closePath();
  const archFrameGeo = new THREE.ExtrudeGeometry(archOuter, { depth: 0.22, bevelEnabled: false, curveSegments: 14 });
  const archGlassGeo = new THREE.ExtrudeGeometry(archInner, { depth: 0.18, bevelEnabled: false, curveSegments: 14 });
  for (const wx of [-4.2, 0, 4.2]) {
    const fM = new THREE.Mesh(archFrameGeo, trimWhite);
    fM.position.set(wx, 8.25, -0.02);
    const gM = new THREE.Mesh(archGlassGeo, archGlassMat);
    gM.position.set(wx, 8.25, 0.06);
    wrap.add(fM, gM);
    pushBox(trimGeos, 0.08, 2.15, 0.12, wx, 9.35, 0.26);
    pushBox(trimGeos, 1.88, 0.08, 0.12, wx, 9.58, 0.26);
    // 2F 对应 3 跨白色方框多格窗
    pushBox(trimGeos, 2.28, 2.38, 0.20, wx, 5.75, 0.06);
    pushBox(glassGeos, 1.92, 2.04, 0.14, wx, 5.75, 0.14);
    pushBox(trimGeos, 0.08, 2.06, 0.12, wx, 5.75, 0.22);
    pushBox(trimGeos, 1.94, 0.08, 0.12, wx, 5.92, 0.22);
  }

  // 1F 内凹玻璃门厅 + 平直悬挑暗棕红色雨篷 + 2 根细方柱 + 3 级台阶
  const lobbyFrame = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.25, 0.28), trimWhite);
  lobbyFrame.position.set(0, 1.95, 0.0);
  const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(8.8, 2.95, 0.22), archGlassMat);
  lobbyGlass.position.set(0, 1.92, 0.08);
  for (const mx of [-2.2, 0, 2.2]) pushBox(trimGeos, 0.10, 2.95, 0.14, mx, 1.92, 0.20);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.42, 3.0), brownRedCanopyMat);
  canopy.position.set(0, 3.75, 1.48);
  canopy.castShadow = true;
  wrap.add(lobbyFrame, lobbyGlass, canopy);
  for (const px of [-4.8, 4.8]) {
    pushBox(trimGeos, 0.44, 3.55, 0.44, px, 1.78, 2.55);
  }
  for (let si = 0; si < 3; si += 1) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(12.6 + (2 - si) * 0.6, 0.18 * (3 - si), 0.56), stepStoneMat);
    step.position.set(0, 0.09 * (3 - si), 0.95 + si * 0.52);
    step.receiveShadow = true;
    wrap.add(step);
  }

  // 2F–3F 窗间墙挂装墨绿立体大字“教 科 楼”
  const eduSign = createSignMesh('教  科  楼', 'green_3d_horiz', 5.8, 1.35, { transparent: true });
  eduSign.position.set(0, 7.42, 0.24);
  wrap.add(eduSign);

  addMerged(wrap, trimGeos, trimWhite);
  addMerged(wrap, glassGeos, archGlassMat, { castShadow: false });

  return { bodyMesh: part.bodyMesh, highlightMeshes, extraWallMat: ivoryWall };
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
  const roofDeckMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(),
    color: '#9db0c4',
    roughness: 0.42,
    metalness: 0.28,
  }));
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
  const roofDeckMat = applyRoofSnow(new THREE.MeshStandardMaterial({
    map: getSkylightGridTexture(),
    color: '#c2c8ce',
    roughness: 0.60,
    metalness: 0.18,
  }));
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
  const roofGrayMat = getCachedSnowRoofMat('#788088', 0.82, 0.04);
  const railMat = getCachedSolidMat('#d5dde4', 0.36, 0.65);

  const plinthShape = shapeFromRing(ring);
  const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, { depth: 0.68, bevelEnabled: false, curveSegments: 1 });
  plinthGeo.rotateX(-Math.PI / 2);
  const plinthMesh = new THREE.Mesh(plinthGeo, stepStoneMat);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  bGroup.add(plinthMesh);


  const bl = getCachedBlenderModelSync('buildings', 'yangzijin_wencui_hall');
  if (bl?.group) {
    const wrap = new THREE.Group();
    wrap.position.set(obb.cx, 0, obb.cz);
    wrap.rotation.y = -obb.angle;
    bGroup.add(wrap);
    bl.group.userData.noMerge = true;
    bl.group.traverse((o) => {
      if (o.isMesh) {
        o.userData.noMerge = true;
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    wrap.add(bl.group);
    const wencuiSign = createSignMesh('文 萃 楼', 'teaching_plaque', 6.8, 1.35, { transparent: false });
    wencuiSign.rotation.y = Math.PI;
    wencuiSign.position.set(-14.5, 5.95, -11.65);
    wencuiSign.userData.noMerge = true;
    wrap.add(wencuiSign);
    const pickProxy = new THREE.Mesh(new THREE.BoxGeometry(125.0, 23.0, 33.0), new THREE.MeshBasicMaterial({ visible: false }));
    pickProxy.position.set(0.5, 11.5, 0);
    pickProxy.userData.noMerge = true;
    wrap.add(pickProxy);
    return { bodyMesh: pickProxy, highlightMeshes: [pickProxy] };
  }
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
    normalMap: cleanFac.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    color: '#dad6cd',
    metalness: 0.06,
    envMapIntensity: 1.45,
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
    map: getCurtainWallTexture('#5d8fa4'),
    emissive: '#284c5c',
    emissiveIntensity: 0.42,
    roughness: 0.24,
    metalness: 0.24,
    envMapIntensity: 1.75,
  });
  const plinthMat = getCachedSolidMat('#7e8286', 0.86, 0.04);

  const H = 18.0; // 5F 现代学院合院大楼
  const darkBrickBaseMat = getCachedSolidMat('#7e493f', 0.82);
  const darkCapMat = getCachedSnowRoofMat('#4c5257', 0.72);
  const part = createExtrudedPart(ring, null, 0.72, H, { ...mats, wallMat: stoneGridWall, plinthMat });
  bGroup.add(part.plinthMesh, part.bodyMesh);
  // 实拍核验：1F 暗红砖基座 + 屋顶深炭灰女儿墙压顶带
  bGroup.add(createPerimeterBand(ring, 0.72, 3.15, 0.22, darkBrickBaseMat));
  bGroup.add(createPerimeterBand(ring, H + 0.28, 0.96, 0.54, darkCapMat));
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

      // 外偏 +0.42m 的 5F 连续蓝灰反光玻璃幕墙（微向外倾 3° 营造倒圆台感，零 Z-fighting）
      const gPanel = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.85, H - 1.0, 0.42), curtainGlassMat);
      gPanel.position.set(0, H * 0.5 + 0.1, 0.46);
      gPanel.rotation.x = 0.045;
      segGrp.add(gPanel);

      // 水平深灰铝合金层间压条 + 竖向分隔立梃
      for (const fy of [4.2, 7.8, 11.4, 15.0]) {
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.92, 0.28, 0.18), darkMullionMat);
        hBar.position.set(0, fy, 0.74);
        segGrp.add(hBar);
      }
      const vPost = new THREE.Mesh(new THREE.BoxGeometry(0.24, H - 1.0, 0.24), darkMullionMat);
      vPost.position.set(-segLen * 0.5, H * 0.5 + 0.1, 0.70);
      segGrp.add(vPost);

      // 显著外挑弧形深灰钢构百叶眉檐
      const brow = new THREE.Mesh(new THREE.BoxGeometry(segLen + 1.45, 1.35, 2.35), getCachedSolidMat('#4e5860', 0.58, 0.32));
      brow.position.set(0, H + 0.35, 1.02);
      brow.castShadow = true;
      brow.receiveShadow = true;
      segGrp.add(brow);
      highlightMeshes.push(brow);

      wrap.add(segGrp);
    }

    // 东北东门方向醒目透明暖金“笃 行 楼”题字（外推至 brow 弧檐最外沿之外，双面可见）+ 带窗格的 6F 米白框架塔与 3F 砖红窗格体块
    const neSign = createSignMesh('笃 行 楼', 'yzj_gold_header', 10.8, 2.45, { transparent: true, doubleSide: true });
    neSign.position.set(52.6, H + 0.62, -2.8);
    neSign.rotation.y = Math.PI * 0.75;
    const brickWingWallMat = applyGroundContactAO(new THREE.MeshStandardMaterial({
      map: cleanFac.map,
      emissive: new THREE.Color('#fff0d2'),
      emissiveMap: cleanFac.emissiveMap,
      emissiveIntensity: mats.wallMat.emissiveIntensity,
      roughnessMap: cleanFac.roughnessMap,
      roughness: 1.0,
      normalMap: cleanFac.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      color: '#a2544a',
      metalness: 0.06,
      envMapIntensity: 1.4,
    }), 2.6, 0.68, { interiorMapping: true, cellWidth: 2.3, coolRatio: 0.30 });
    const frameTower = addUvBox(wrap, 35.0, -15.0, 8.5, 8.2, 0.72, 21.1, stoneGridWall, mats.roofCapMat, plinthMat, highlightMeshes);
    const ftCap = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.72, 8.6), warmStoneMat);
    ftCap.position.set(35.0, 21.9, -15.0);
    const brickWinglet = addUvBox(wrap, 22.0, -17.5, 10.2, 6.2, 0.72, 9.8, brickWingWallMat, mats.roofCapMat, plinthMat, highlightMeshes);
    const bwCap = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.45, 6.6), darkCapMat);
    bwCap.position.set(22.0, 10.7, -17.5);
    wrap.add(ftCap, bwCap);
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
  const roofCharcoalMat = getCachedSnowRoofMat('#565658', 0.88, 0.05);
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
