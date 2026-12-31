# 资产来源与许可（CC0 1.0 / CC-BY 3.0 / CC BY 4.0；人物与淡水鱼为预处理/程序化网格）

本目录保留的本地静态 GLB 为：**Quaternius 低模人物 11 套（含 3 个共用动画库）**、**Low Poly Brazil Props Kit 街景道具 6 件**、**Polyfork 既有动物模型 2 个**、**梗人物固定 NPC 5 个（`meme/`，图生 3D 减面）**。  
`assets/hdri/qwantani_afternoon_puresky_1k.hdr` 为 Poly Haven CC0 HDRI（见第 4 节）。  
电瓶车已改为运行时程序化几何/配色（`src/scooters.js`、`src/campus-assets.js`），并新增 3 个轻量 Blender 曲面外壳 GLB（`blender/scooters/`）用于 3 种造型的精细外观，运行时叠加 12 套车漆动态换色并保留程序化几何回退；淡水鱼仍为纯运行时程序化几何，不使用外部模型；写实道具与 Rocketbox 写实人物已按评审撤除（不保留文件与许可依赖）。  
所有文件均为本地静态资源，无外网运行时依赖；开发期原始下载文件曾存于开发目录 `_diag/raw_assets/`（已清理），不进入发布目录。  
旧有 `cat.glb`、`waterfowl.glb` 的来源见同目录 `LICENSE.txt` 与第 2 节；白鸽模型 `pigeon.glb` 已随白鸽群功能一并移除。

## 处理说明

- 街景道具：将原 GLB 的多材质纯色合并为**单网格顶点色 GLB**（`POSITION/NORMAL/COLOR_0`），运行时与程序化电瓶车停放网格合并为 1 个顶点色静态网格（1 次绘制）。
- 淡水鱼：`src/campus-assets.js` 运行时程序化生成低模淡水鱼（鲫鱼/鲤鱼/草鱼，顶点色、约 1 m 长），以 3 个 `InstancedMesh` 贴水面游动；不占外部模型文件。
- 电瓶车：`src/scooters.js` 在基础程序化几何基础上加载 `blender/scooters/` 的 3 个 Blender 曲面外壳 GLB（小龟王 / 圆润踏板车 / 轻便电动自行车）呈现车壳细节，运行时叠加 12 套车漆动态换色，缺失时回退程序化造型；玩家骑行、NPC 骑行、停放与远景共用同一套精细度；停放车辆烘焙成顶点色几何并入静态合批。
- 人物：Quaternius 低模人物由 `scripts/process_people_assets.py`（仅开发目录）转为多槽位（skin/hair/top/bottom/shoes/accent）蒙皮 GLB，运行时按实例随机东亚肤色、黑/深棕发色与校园服装配色，并随机身高系数/双肩包/雨伞/冬季围巾。
- 摆放位置为按现有广场、湖岸、教学/公寓外围与道路净距程序化估算的装饰点位（估算），不新增建筑、树木、官方地图没有的大型设施、四轮汽车或手绘人物。

## 资产清单

### 1. 街景道具（低模，巴西街景道具包选件）

来源：**Low Poly Brazil Props Kit**（作者 kayquer，CC0 1.0）  
https://github.com/kayquer/kit-props-brasil-lowpoly （许可：CC0 1.0，仓库 README 声明）

| 文件 | 对应原模型 | 描述 | 面数 | 发布大小 |
| :--- | :--- | :--- | ---: | ---: |
| `props/bench.glb` | `rua/banco_praca.glb` | 公园长椅 | 96 | 9,368 B |
| `props/trash_bin.glb` | `rua/lixeira_grade.glb` | 立柱式网筐垃圾桶 | 140 | 13,960 B |
| `props/street_sign.glb` | `rua/placa_rua.glb` | 街道路名牌（无文字） | 36 | 4,208 B |
| `props/aframe_sign.glb` | `rua/cavalete_pf.glb` | A 字提示牌（无文字） | 84 | 7,880 B |
| `props/bike_rack.glb` | `rua/bicicletario.glb` | 自行车/两轮停放架（含一辆自行车） | 148 | 13,524 B |
| `props/notice_board.glb` | `tecnologia/placa_educativa.glb` | 河畔科普/导览牌（无文字） | 132 | 14,152 B |

> 原始包为玩具比例（1 单元≈真实尺寸的 1/2 左右），运行时代码按估算真实尺寸缩放：长椅宽约 1.73 m、垃圾桶高约 0.92 m、路牌高约 2.32 m、A 字牌高约 0.84 m、停放架宽约 1.65 m、导览牌高约 1.52 m。街景道具合计 **63,092 B**。

### 2. 既有动物骨骼模型（CC BY 4.0，Polyfork）

以下模型为项目早期接入，来源与署名以同目录 `LICENSE.txt` 为准（CC BY 4.0，允许个人与商业使用，须保留署名）：

| 文件 | 原始模型 | 作者 | 许可 | 来源 |
| :--- | :--- | :--- | :--- | :--- |
| `cat.glb` | `cat-option-b-base.glb` | Polyfork | CC BY 4.0 | https://polyfork.dev |
| `waterfowl.glb` | `duck-base.glb` | Polyfork | CC BY 4.0 | https://polyfork.dev |

> 两个模型均已通过 `weld + resample + EXT_meshopt_compression` 压缩（`cat.glb` 239.0 KB / `waterfowl.glb` 206.5 KB），保留未量化的局部坐标以便运行时毛色重着色（coat recoloring）。

### 3. Quaternius 低模人物（11 个角色 + 3 个共用动画库；CC0 1.0 / Suit 为 CC-BY 3.0）

来源：**Quaternius**（https://quaternius.com ，Ultimate Modular / HumanArmature 系列低模角色；经 Poly Pizza 免费下载页取得原始 GLB）。
原始下载文件曾存于开发目录 `_diag/raw_assets/quaternius/`（已清理），不进入发布目录。  
不纳入本次人物系统的原始文件（仍保留在 `_diag` 原始目录，不发布）：`worker`（安全帽）、`adventurer`（奇幻户外装）、`animated_woman`（旧贴图版）、`woman_dress`、`woman_tank`（季节性强，易与冬季冲突）、`man_suit2`（满脸络腮胡，与东亚校园人物不符）。

| 发布文件（`assets/models/people/`） | 原模型 / Poly Pizza 页面 | 作者 | 许可 | 面数 | 发布大小 |
| :--- | :--- | :--- | :--- | ---: | ---: |
| `quaternius_animated_woman_casual.glb` | Animated Woman（casual）· https://poly.pizza/m/qJ2gsTUBHL | Quaternius | CC0 1.0 | 6,424 | 256.3 KB |
| `quaternius_animated_woman_formal.glb` | Animated Woman（formal）· https://poly.pizza/m/nIItLV9nxS | Quaternius | CC0 1.0 | 6,108 | 245.7 KB |
| `quaternius_business_man.glb` | Business Man · https://poly.pizza/m/JFrLIKqvCH | Quaternius | CC0 1.0 | 6,634 | 274.8 KB |
| `quaternius_casual_char.glb` | Casual Character · https://poly.pizza/m/kZ3DmIoGip | Quaternius | CC0 1.0 | 5,776 | 248.9 KB |
| `quaternius_hoodie.glb` | Hoodie Character · https://poly.pizza/m/gKLBoRsyKe | Quaternius | CC0 1.0 | 6,206 | 266.2 KB |
| `quaternius_suit.glb` | Suit · https://poly.pizza/m/sOUciDsoVV | Quaternius | **CC-BY 3.0**（页面标注；署名 Quaternius） | 6,482 | 260.4 KB |
| `quaternius_man.glb` | Man · https://poly.pizza/m/HMnuH5geEG | Quaternius | CC0 1.0 | 1,852 | 97.6 KB |
| `quaternius_man2.glb` | Man（叠穿款）· https://poly.pizza/m/fjHyMd5Wxw | Quaternius | CC0 1.0 | 1,854 | 96.5 KB |
| `quaternius_man_long_sleeves.glb` | Man in Long Sleeves · https://poly.pizza/m/DLptRuewTn | Quaternius | CC0 1.0 | 1,970 | 101.1 KB |
| `quaternius_woman2.glb` | Woman · https://poly.pizza/m/AQsd9ngvKU | Quaternius | CC0 1.0 | 2,004 | 104.9 KB |
| `quaternius_woman_casual2.glb` | Woman Casual · https://poly.pizza/m/jpKRgGDxhk | Quaternius | CC0 1.0 | 2,776 | 119.4 KB |
| `quaternius_people_anims.glb` | CharacterArmature 男性组共用动画库：Business Man 的 `Idle` / `Walk`（1.67s / 1.33s；用于 `business_man` / `casual_char` / `hoodie`） | Quaternius | CC0 1.0（同源） | — | 38.8 KB |
| `quaternius_woman_anims.glb` | CharacterArmature 女性绑定组共用动画库：Animated Woman Casual 的 `Idle` / `Walk`（2.08s / 1.67s；用于 `animated_woman_casual` / `animated_woman_formal` / `suit`） | Quaternius | CC0 1.0（同源） | — | 38.3 KB |
| `quaternius_human_anims.glb` | HumanArmature 共用动画库：Man 的 `Idle` / `Walk` / `Sitting`（4.17s / 1.04s / 8.33s，`Sitting` 用于电瓶车骑手坐姿；用于 `man` / `man2` / `man_long_sleeves` / `woman2` / `woman_casual2`） | Quaternius | CC0 1.0（同源） | — | 28.6 KB |

> - **两套骨架、三套动画库**：前 6 个角色绑定 Quaternius **CharacterArmature**（62 关节，4 个原始蒙皮节点合并），但其中 `animated_woman_casual` / `animated_woman_formal` / `suit` 的骨骼绑定姿势（rest rotation，如上臂约 -0.74 四元数）与男性组 `business_man` / `casual_char` / `hoodie`（上臂约 +0.66）不同，必须使用各自的 `quaternius_woman_anims.glb`，否则通用 `Idle`/`Walk` 会把双臂反扭到背后（正面看像缺胳膊）；后 5 个角色（`man` / `man2` / `man_long_sleeves` / `woman2` / `woman_casual2`）绑定 **HumanArmature**（31 关节），共用 `quaternius_human_anims.glb`。运行时按模板 `animSet` 选择对应动画库，所有角色按节点名绑定。
> - **预处理**（`scripts/process_people_assets.py`，仅开发目录）：按原始网格名 + 材质名把分件归入 6 个语义槽位（skin/hair/top/bottom/shoes/accent），每个槽位合并为 1 个 SkinnedMesh；顶点色保存槽位内相对明暗（归一化 uint8 `COLOR_0`），材质 `baseColorFactor` 归一化进主色，运行时用实例配色替换材质颜色；丢 TEXCOORD_0、原始动画与多余 skin；换算矩阵 `C = inv(IBM_0) * IBM_i` 保持蒙皮姿态。
> - **许可说明**：`Suit` 的 Poly Pizza 页面许可标为 `CC-BY 3.0`（Creative Commons Attribution 3.0，需署名作者 Quaternius），其余 10 个角色及动画页标为 `CC0 1.0`；均属可商用宽松许可，署名已在本文件与 `README.md` 中记录。Quaternius 官方包页（Ultimate Modular Men/Women、Universal Animation Library）整体亦标 CC0 1.0。
> - 原始人形按估算目标身高约 1.72 m 归一（`campus-people.js` 按 `Box3` 自动求原始身高），运行时再乘身高系数 0.96–1.04；人物总发布体积 **约 2.13 MiB（14 个文件，经 weld + EXT_meshopt_compression 压缩，保留单骨架与全部 Slot_* 网格）**。

### 4. 2K 实拍天空盒、HDRI 环境反射与摄影级 PBR/枝叶纹理（Poly Haven，CC0 1.0）

来源：**Poly Haven**（CC0 1.0，https://polyhaven.com/license ）：
- **HDRI 与 2K 全景天空**（`assets/hdri/`）：`qwantani_afternoon_puresky_1k.hdr`、`env_afternoon_1k.hdr` / `sky_afternoon_2k.webp`（`kloofendal_48d_partly_cloudy_puresky`）、`sky_morning_2k.webp`（`qwantani_morning_puresky`）、`env_dusk_1k.hdr` / `sky_dusk_2k.webp`（`belfast_sunset_puresky`）、`sky_overcast_2k.webp`（`kloofendal_overcast_puresky`）。由 `vendor/loaders/HDRLoader.js`（Three.js r187，MIT）按时段加载并烘焙 PMREM 一次后释放浮点源纹理；默认开启，`?hdri=0` 可关闭。三张 IBL `.hdr` 环境反射图已由 `scripts/downsample_hdri.py` 做能量守恒降采样（`1024×512` → `512×256`，合计约 0.97 MiB），四张 2K WebP 可见天空盒仍保持 2K（合计约 0.16 MiB）。
- **摄影级透明枝叶与树皮**（`assets/textures/foliage/`）：由 Poly Haven CC0 实拍叶片/松针与树皮（`island_tree_01`、`jacaranda_tree`、`fir_tree_01`、`bark_platanus`、`chinese_cedar_bark`）合成为 5 套带法线与 Alpha 溢色防白边的植物枝叶簇 WebP（阔叶/水杉/垂柳/雪松/灌木）与 2 套树皮。
- **摄影级建筑与路面完整 PBR 纹理库**（`assets/textures/pbr/`，全套 Diffuse + Normal + ARM 粗糙度/AO 通道，共 11 套 33 张 512×512 WebP，合计 1.71 MiB）：`red_brick_03`、`brick_wall_005`（青砖去饱和校色）、`painted_plaster_wall`、`granite_tile_03`、`clay_roof_tiles_02`（暖陶瓦及江南小青瓦去饱和校色）、`asphalt_04`、`precast_stone_paving`、`rough_wood`、`blue_metal_plate`（炭黑锻铁去饱和校色）、`plastered_wall`，全部全 6 校区共享；同步由 `src/textures.js` / `src/hero-helpers.js` / `src/gltf-loader.js` 接入法线与粗糙度通道。
- **Blender 5.3 Cycles 离线烘焙质感图集**（`assets/textures/bakes/`，70 张 RGB WebP，合计 7.73 MiB，自建 CC0 1.0）：基于双 UV（`TEXCOORD_0` 平铺实拍 PBR + `TEXCOORD_1` 非重叠 `BakeUV`）在 CUDA Cycles 下烘焙 R（近距缝隙与挑檐/接地光追 AO）、G（墙脚返潮、檐下竖向雨渍与宏尺度自然变化）、B（Cycles Bevel 凸边磨损与阴角积灰粗糙度偏移），覆盖全部 18/18 座校门的 17 个校门 GLB（1024×1024：瘦西湖东门与南门核心、荷花池北门，Batch 5 文汇南门/荷花池东门/荷花池南门/扬子津东南与西南大门/江阳北南门/江阳南北门 7 座，以及 Batch 6 瘦西湖西一门/西二门/念泗公寓东大门、扬子津东门/西门、江阳路北北门，与文汇路东门及文昌北门共用的 `wenhuilu_side_gate` 原型）、31 件核心地标建筑与江南亭台/水榭/拱桥/花架模块（1024×1024，含 Batch 1 荷花池 5 座旗舰地标、Batch 2 扬子津 4 座核心地标、Batch 3 瘦西湖与文汇路 5 件核心地标（覆盖 6 栋楼，含 022/023 共用 1 套原型）、Batch 7 园林水景 6 件与 Batch 4 江阳路北/南 6 件核心地标）9 套名木古树实景老皮树干（512×512），以及 13 件雕塑烘焙（512×512：Batch 8 Part A 既有 5 件雕塑重烘与 Part B 8 座人物铜像）。Batch 9 的 9 件建筑乐高小构件直接绑定共享 PBR 材质槽、零内嵌贴图且不烘焙，故烘焙图集保持 **70 张（7.73 MiB）** 不变。

### 5. 梗人物固定 NPC 模型（`meme/`，5 个，图生 3D + 减面）

| 文件 | 角色 | 面数 | 发布大小 | 来源 |
| :--- | :--- | ---: | ---: | :--- |
| `meme/miaocuijiao.glb` | 妙脆角猫 | ~9,000 | 114.6 KB | 参考图经 Hunyuan 图生 3D（原 40k 面），`scripts/glb_decimate.py` 减面 + 贴图 1024 JPEG；`~9k 面（lockBorder 减面）+ 512 WebP + Meshopt` |
| `meme/gugugaga.glb` | 咕咕嘎嘎 | ~9,000 | 163.7 KB | 同上 |
| `meme/daodungou.glb` | 刀盾狗（补耳版参考图） | ~9,000 | 141.8 KB | 同上 |
| `meme/nailong.glb` | 奶龙 | ~9,000 | 112.4 KB | 同上 |
| `meme/naiwa.glb` | 奶蛙 | ~9,000 | 125.9 KB | 用户提供 46 万面 GLB（pygltflib 导出），减面 + 贴图 1024 JPEG（保留 UV 接缝边界）；`~9k 面（lockBorder 减面）+ 512 WebP + Meshopt` |

> 5 个模型均为**静态单网格单材质**（无骨骼、无动画、无表情形变），运行时仅做整体待机浮动/移动弹跳；均经 `~9k 面（lockBorder 减面）+ 512 WebP + Meshopt` 压缩；参考图为网络梗图（开发期参考图已清理，不同步发布目录）。角色形象源自 2026 年网络热梗（妙脆角猫 / 咕咕嘎嘎 / 刀盾狗 / 奶龙为商业 IP，仅作校园玩梗内部演示；如对外发布请替换为原创造型）。

### 6. 原创 Blender 5.3 精雕资产（`assets/models/blender/`，97 件，本项目自建）

本节 97 件模型均为**本项目使用 Blender 5.3 自建原创资产**，无第三方来源与许可限制。`.blend` 工程源文件仅存开发目录 `_diag/blender_src/`（不进入发布目录），经 `scripts/blender/*.py` 生成/导出脚本导出，再由 `scripts/export_blender_glb.mjs` 统一处理：**Meshopt 压缩 + 量化（quantization） + 共享材质槽绑定（`shared_*` 材质槽引用共享贴图，GLB 内零重复内嵌贴图）**。

| 文件 | 分类 / 说明 | 三角面数 | 发布大小 |
| :--- | :--- | ---: | ---: |
| `blender/statues/cauldron.glb` | 荷花池铜鼎@图书馆（四足方鼎 + 锯齿扉棱 + 双立耳，双 UV + Cycles 512² 烘焙） | 8,700 | 153.0 KB |
| `blender/statues/motto_stone.glb` | 荷花池扬大校训石天然巨石（双 UV + Cycles 512² 烘焙，金色刻字留 JS） | 1,280 | 21.6 KB |
| `blender/statues/eternal_song.glb` | 荷花池《永恒之歌》雕塑主体（双 UV + Cycles 512² 烘焙） | 3,788 | 64.8 KB |
| `blender/statues/abstract_sculpture.glb` | 文汇路环岛现代金属丝带雕塑（双 UV + Cycles 512² 烘焙） | 6,488 | 100.6 KB |
| `blender/statues/yzj_calligraphy.glb` | 扬子津朗月湖《善水》书法雕塑（双 UV + Cycles 512² 烘焙，「善水」铭牌留 JS） | 3,204 | 53.4 KB |
| `blender/statues/statue_sun_weimin.glb` | 瘦西湖孙蔚民先生半身铜像（中山装四袋立领圆框眼镜交手；花岗岩座与生平牌留 JS，单槽 shared_bronze，双 UV + Cycles 512² 烘焙） | 13,356 | 170.5 KB |
| `blender/statues/statue_ren_zhongmin.glb` | 瘦西湖任中敏先生长衫半身铜像（谢顶山羊胡圆镜拱手里；石座生平牌与《半塘》碑留 JS，单槽 shared_bronze，双 UV + Cycles 512² 烘焙） | 12,884 | 155.5 KB |
| `blender/statues/statue_cheng_kejian.glb` | 文汇路成克坚披风半身铜像（披风敞开、演讲手势持卷；石座生平牌留 JS，单槽 shared_bronze，双 UV + Cycles 512² 烘焙） | 14,152 | 164.1 KB |
| `blender/statues/statue_zhang_jian.glb` | 文汇路张謇西装大衣坐姿铜像（山石铜底一体、膝展横卷；花岗岩座与铭牌留 JS，单槽 shared_bronze，双 UV + Cycles 512² 烘焙） | 14,892 | 177.6 KB |
| `blender/statues/statue_feng_huanwen.glb` | 文汇路冯焕文西装领带半身铜像（书垛于臂；石栏台座与生平牌留 JS，单槽 shared_bronze，双 UV + Cycles 512² 烘焙） | 12,276 | 146.2 KB |
| `blender/statues/statue_fang_dingyi.glb` | 文汇路方定一西装领带半身铜像（前臂搭垂大衣交手；石座生平牌留 JS，单槽 shared_bronze，双 UV + Cycles 512² 烘焙） | 12,252 | 144.6 KB |
| `blender/statues/statue_confucius.glb` | 扬子津孔子青铜立像（束发儒冠、广袖施教持书、长须，含一体铸造青铜底座；「萬世師表」贴牌/石座碑文留 JS，单槽 shared_bronze，双 UV + Cycles 512² 烘焙） | 16,396 | 187.3 KB |
| `blender/statues/statue_marx_engels.glb` | 江阳路南马克思恩格斯青铜群像（坐姿持书马克思 + 立姿扶椅持卷恩格斯与一体座椅；花岗岩基座、铭牌与后方紫藤架留 JS，单槽 shared_bronze，双 UV + Cycles 512² 烘焙） | 16,468 | 196.4 KB |
| `blender/lego/ac_unit.glb` | 建筑外墙与宿舍空调外机（全 6 校区 InstancedMesh） | 2,936 | 41.8 KB |
| `blender/lego/pergola_wisteria_bay.glb` | 单跨榫卯紫藤花架模块（倒角石柱墩+雀替挑头横梁+对缝檩椽格栅，InstancedMesh 复用，透明叶卡花穗随四季变色，双 UV + Cycles 烘焙） | 508 | 21.2 KB |
| `blender/lego/roof_hvac.glb` | 建筑屋顶冷却机组（全 6 校区 InstancedMesh） | 1,112 | 24.9 KB |
| `blender/lego/lamp_magnolia.glb` | 五头玉兰球形校园路灯（全 6 校区 InstancedMesh，分件 pole/globes） | 4,740 | 63.2 KB |
| `blender/lego/lamp_palace.glb` | 江南黑铁仿古方形宫灯（全 6 校区 InstancedMesh，分件 frame/glass） | 2,418 | 35.5 KB |
| `blender/lego/lamp_modern.glb` | 现代校园纤细 LED 路灯（全 6 校区 InstancedMesh，分件 pole/head） | 1,092 | 17.9 KB |
| `blender/lego/stone_bench.glb` | 花岗岩条石长凳（全 6 校区 InstancedMesh，分件 seat/legs） | 1,160 | 18.5 KB |
| `blender/lego/stone_bollard.glb` | 花岗岩石球路障含倒角基座（全 6 校区 InstancedMesh） | 896 | 12.7 KB |
| `blender/lego/eave_corner_jiangnan.glb` | 江南嫩戗飞檐翘角与卷尾吻兽（Batch 9，分件 tiles/ridge；挂载直线四坡灰黑黛瓦檐角与古建景墙黛瓦压顶转角，InstancedMesh） | 840 | 23.4 KB |
| `blender/lego/republican_dormer.glb` | 民国风老虎窗含山花挑檐小坡顶、圆窗饰与白框分格窗（Batch 9，分件 wall/trim/roof/glass；瘦西湖/文汇路/江阳南坡顶历史教学楼与宿舍 InstancedMesh） | 528 | 18.2 KB |
| `blender/lego/entry_canopy_modern.glb` | 现代教学楼钢拉杆玻璃雨棚（Batch 9，分件 frame/glass；原位替换 buildings.js 两处厚块雨棚及补建门廊，InstancedMesh） | 456 | 12.8 KB |
| `blender/lego/column_capital_classic.glb` | 古典柱础与柱头组件（Batch 9，分件 base/capital；方底盘凸线脚柱础+颈圈外撇圆盘方顶板涡卷柱头，门廊圆柱配套 InstancedMesh） | 480 | 13.6 KB |
| `blender/lego/balustrade_stone_seg.glb` | 1m 模数镂空石栏杆节段与望柱（Batch 9，分件 rail/post；宝瓶栏板无缝拼接+四棱锥顶望柱，入口平台与台阶护栏 InstancedMesh） | 510 | 13.9 KB |
| `blender/lego/roof_skylight_prism.glb` | 四坡采光天窗玻璃棱锥与铝合金骨架（Batch 9，分件 curb/glass/metal；大型图书馆、教学楼与宿舍平屋顶，InstancedMesh） | 356 | 13.3 KB |
| `blender/lego/roof_water_tank.glb` | 屋顶不锈钢水箱与倾斜太阳能阵列组合（Batch 9，分件 tank/solar_frame/solar_panel；与 roof_hvac 搭配，InstancedMesh） | 640 | 18.8 KB |
| `blender/lego/campus_wayfinding_sign.glb` | 多向校园导视牌与带檐玻璃宣传橱窗骨架（Batch 9，分件 wayfind/notice；动态中文导视与海报贴图由 JS 生成，InstancedMesh） | 492 | 13.6 KB |
| `blender/lego/planter_granite_box.glb` | 倒角花岗岩立体花箱底座（Batch 9，单件 stone；校门与广场花箱升级，JS 配灌木花簇，InstancedMesh） | 516 | 9.5 KB |
| `blender/gates/shouxi_east_gate.glb` | 瘦西湖东门江南白墙黛瓦歇山飞檐古门 + 海棠形立体漏窗 + 019 传达室 + 铁艺双开门（双 UV + Cycles 烘焙） | 6,696 | 166.8 KB |
| `blender/gates/shouxi_south_gate_core.glb` | 瘦西湖南门 45° 倒角干挂花岗岩门额 + 18 格深凹藻井 + 双塔墩四角冠框 + 陶红筒瓦披檐（双 UV + Cycles 烘焙） | 6,092 | 173.4 KB |
| `blender/gates/hehuachi_north_gate.glb` | 荷花池北门五段式主体（东西圆弧红瓦挑檐柱廊传达室 + 倾斜梯形抛光枣红花岗岩校名墙岛 + 四坡红瓦岗亭，双 UV + Cycles 烘焙） | 8,172 | 175.9 KB |
| `blender/gates/wenhuilu_south_gate.glb` | 文汇路南门双红瓦四坡门房 + 红瓦攒尖中亭 + 深绿檐带预留（牌匾/LED/道闸/邮路牌留 JS，双 UV + Cycles 烘焙） | 1,944 | 77.6 KB |
| `blender/gates/hehuachi_east_gate.glb` | 荷花池东门白瓷砖门房与南向方柱门廊 + 陶土红四坡挑檐 + 双白砖球灯门柱（铜牌/蓝门牌/球灯/卷帘门留 JS，双 UV + Cycles 烘焙） | 942 | 44.3 KB |
| `blender/gates/hehuachi_south_gate.glb` | 荷花池南门白瓷砖平顶门房与北延 ATM 翼房 + 西侧素面红褐景墙与校牌门柱（ICBC/CCB/铜牌/蓝门牌/竖匾/道闸留 JS，双 UV + Cycles 烘焙） | 1,228 | 48.2 KB |
| `blender/gates/yangzijin_se_gate.glb` | 扬子津东南大门对称纪念性石构柱廊门架 + 两层镂空石格屏 + 门卫玻璃房 + 天然灰褐校名景石（金字校名留 JS，双 UV + Cycles 烘焙） | 2,208 | 86.2 KB |
| `blender/gates/yangzijin_sw_gate.glb` | 扬子津西南大门暖红砖白挑檐双门房 + 深红校名墙 + 东西弧形白柱廊翼墙（题字牌/伸缩门/标线留 JS，双 UV + Cycles 烘焙） | 2,176 | 79.4 KB |
| `blender/gates/jyb_south_gate.glb` | 江阳路北南门圆角叠涩干挂石材柱廊 + 西延非机动车道门廊 + 深灰平顶岗亭 + 红褐校名墙（导视牌/题字牌留 JS，双 UV + Cycles 烘焙） | 1,986 | 72.9 KB |
| `blender/gates/jyn_north_gate.glb` | 江阳路南北门斜坡浅灰石材门房与立柱 + 深灰平顶岗亭 + 红褐校名墙（黄岛/道闸/「揚州大學」牌/雪松林留 JS，双 UV + Cycles 烘焙） | 1,028 | 50.5 KB |
| `blender/gates/shouxi_west1_gate.glb` | 瘦西湖西一门冷灰平顶传达室与方框挑檐暗槽 + 前/侧/后窗套窗棂 + 中灰花岗岩鎏金校名景墙与端柱（鎏金「揚州大學」字、斜玻璃雨篷与钢柱、闸机道闸、伸缩门与石球留 JS，双 UV + Cycles 1024² 烘焙） | 342 | 21.4 KB |
| `blender/gates/shouxi_west2_gate.glb` | 瘦西湖西二门暖米黄双细长门墩 + 浅灰石压顶帽与腰线 + 门铰链座（常闭铁艺门、地轨、黄黑防撞柱与两侧围栏留 JS，双 UV + Cycles 1024² 烘焙） | 192 | 12.7 KB |
| `blender/gates/shouxi_niansi_gate.glb` | 念泗公寓东大门米黄平顶传达室白檐 + 欧式白线脚米黄门柱与双层拱龛 + 白色围墙与压顶（公告牌、`9-8` 蓝牌、枣红校名牌、铁艺门扇与竹林留 JS，双 UV + Cycles 1024² 烘焙） | 406 | 24.8 KB |
| `blender/gates/yangzijin_east_gate.glb` | 扬子津东门石材柱廊门房与双面窗/背门 + 三层跌级挑檐暗槽与方柱柱础柱帽 + 枣红花岗岩校名景墙（`扬州大学|扬子津东门` 牌、白护栏、道闸与绿篱留 JS，双 UV + Cycles 1024² 烘焙） | 536 | 28.4 KB |
| `blender/gates/yangzijin_west_gate.glb` | 扬子津西门粉红褐门房 + 宽大平顶挑檐门头与前柱 + 抛光黑石校名墙（门头蓝牌 `扬州大学扬子津校区西门`、黑墙金字牌、顶银饰条、路缘石球与银灰伸缩门留 JS，双 UV + Cycles 1024² 烘焙） | 342 | 23.3 KB |
| `blender/gates/jyb_north_gate.glb` | 江阳路北北门 2020s 浅灰平顶门卫室 + 屋面玻璃天窗带 + 门卫室前侧古铜深咖校名墙与补实基座（`扬州大学|江阳路北校区` 双面牌、黄岛道闸与候车亭留 JS，双 UV + Cycles 1024² 烘焙） | 318 | 21.2 KB |
| `blender/gates/wenhuilu_side_gate.glb` | 文汇路东门与文昌北门共用单侧原型（`flat` 单侧）：灰白平顶门卫平房与檐带盖板三面窗 + 白碑柱方帽与柱础（双面竖金 `扬州大学` 牌留 JS，双 UV + Cycles 1024² 烘焙） | 306 | 18.9 KB |
| `blender/buildings/pavilion_touhong.glb` | 瘦西湖透红亭（凹曲江南小青瓦歇山飞檐亭 + 汉白玉莲柱石栏引桥，双 UV + Cycles 烘焙） | 6,428 | 160.3 KB |
| `blender/buildings/pavilion_yangshi.glb` | 瘦西湖仰师亭（凹曲六角小青瓦攒尖飞檐亭 + 细颈宝瓶宝顶 + 嵌板六角花岗岩台基，双 UV + Cycles 烘焙） | 3,804 | 97.9 KB |
| `blender/buildings/pavilion_siyuan.glb` | 扬子津思源亭四角单檐攒尖飞檐灰瓦亭 + 美人靠 + 石圆桌四鼓凳 + 青砖裙墙（亭匾/楹联/翻书碑留 JS，双 UV + Cycles 烘焙） | 6,572 | 165.9 KB |
| `blender/buildings/pavilion_chunhui.glb` | 扬子津春晖亭栗木构四角攒尖飞檐亭 + 回纹裙板美人靠 + 多节环纹石宝顶（亭匾/楹联/春晖园石刻留 JS，双 UV + Cycles 烘焙） | 7,040 | 182.0 KB |
| `blender/buildings/pavilion_huxin.glb` | 江阳南湖心亭重檐六角攒尖飞檐亭（朱红圆柱+灰瓦双重檐+灰石葫芦宝顶，岛石/石台/九曲桥留 JS，双 UV + Cycles 烘焙） | 11,828 | 287.4 KB |
| `blender/buildings/pavilion_waterside_red.glb` | 红瓦重檐飞檐水榭/休闲亭原型（文汇黛黉苑水榭 + 荷花池 010 双红瓦亭共用，深木栏杆白粉墙裙+白颈阁，双 UV + Cycles 烘焙） | 8,808 | 220.1 KB |
| `blender/buildings/bridge_jiangnan_arch.glb` | 江南单孔圆弧景观拱桥原型（券脸石线脚+望柱镂空石栏板，按跨度缩放接入护城河拱桥/黛黉桥/湖心花园石桥，双 UV + Cycles 烘焙） | 10,396 | 256.9 KB |
| `blender/buildings/shouxi_jingwen_library.glb` | 瘦西湖 039敬文图书馆（4F 32 扇四分格圆拱窗 + 四角高女儿墙角楼 + 屋顶 5 跨采光中庭 + 南礼仪门廊，双 UV + Cycles 烘焙） | 10,836 | 285.8 KB |
| `blender/buildings/wenhuilu_history_hall.glb` | 文汇路 024校史馆（青砖花岗岩干挂合院 + 四坡红瓦顶 + 西立面双罗马石拱门楼与钢拉杆玻璃雨棚，双 UV + Cycles 烘焙） | 5,044 | 154.4 KB |
| `blender/buildings/wenhuilu_grand_hall.glb` | 文汇路 009大礼堂（水刷石收分扶壁柱礼堂大厅 + 铁锈红人字双坡顶 + 70.4m 东二层带窗前厅翼，双 UV + Cycles 烘焙） | 4,144 | 136.2 KB |
| `blender/buildings/hehuachi_yifu_library.glb` | 荷花池 002逸夫图书馆（西 5F 回字主馆 + 双玫瑰红巨柱门厅与 6F-7F 退台主红顶 + 东 5F 悬挑九组高窗书库，双 UV + Cycles 烘焙） | 7,174 | 220.5 KB |
| `blender/buildings/hehuachi_main_tower.glb` | 荷花池 005教学主楼（12F 主塔 + 13F T 退台 + 14F 顶冠红瓦四坡顶与设备间 + 双 5F 天井翼 + 4 座 6F 截顶角塔 + 双 3F 报告厅 + 北花岗石大台阶门廊，双 UV + Cycles 烘焙） | 6,732 | 202.1 KB |
| `blender/buildings/hehuachi_activity_center.glb` | 荷花池 001大学生活动中心（6F 二阶错落双翼平板大挑檐与牛腿托梁 + 青绿玻璃竖带 + 4 棕红圆柱红四坡瓦顶门廊，双 UV + Cycles 烘焙） | 2,616 | 91.9 KB |
| `blender/buildings/hehuachi_admin_building.glb` | 荷花池 004行政楼（王字平面主楼 + 湛蓝幕墙与酒红校徽衬底 + 三连红坡门廊 + 5 座镂空框廊红顶塔亭，双 UV + Cycles 烘焙） | 1,932 | 70.6 KB |
| `blender/buildings/hehuachi_gym.glb` | 荷花池 018体育馆（弧面立边咬合大悬挑屋盖 + 南面大幕墙与双外撇大台阶 + 百叶连廊 + 运动场双白塔 8 级看台与观礼长廊，双 UV + Cycles 烘焙） | 4,188 | 141.3 KB |
| `blender/buildings/yangzijin_zhaowen_library.glb` | 扬子津 014昭文图书馆（知识之门巨画框与 3 层通透门洞 + ┐ 形钴蓝斜顶细蓝肋与双浅灰白天窗带 + 东三角斜墙与红褐砖柱玻璃切口 + 北后 72° 石斜墙，金字留 JS，双 UV + Cycles 1024² 烘焙） | 2,438 | 105.9 KB |
| `blender/buildings/yangzijin_sports_center.glb` | 扬子津 036文体馆（4 层退进石材主体 + 通高圆柱柱廊 + 外圈深灰 fascia 与大悬挑镂空钢梁格栅 + 南北密排水平百叶，「文 体 馆」牌留 JS，双 UV + Cycles 1024² 烘焙） | 7,344 | 233.0 KB |
| `blender/buildings/yangzijin_wenjin_hall.glb` | 扬子津 016文津楼（三列暖米石教学翼与 3 联白框窗 + 5F 深灰层带暖粉竖柱 + 东架空石材门桥斜切梯形侧玻璃与 4 根向东外倾方柱 + 北斜柱廊桥，金字留 JS，双 UV + Cycles 1024² 烘焙） | 3,204 | 110.0 KB |
| `blender/buildings/yangzijin_wencui_hall.glb` | 扬子津 012文萃楼（西 5F 教学主翼 + 北入口台阶平台与门楣 + 6F 红砖方塔白阁楼与 4 层阳台 + 三跨开敞半圆拱连廊 + 东端圆柱报告厅圆环顶，门牌留 JS，双 UV + Cycles 1024² 烘焙） | 5,244 | 161.9 KB |
| `blender/buildings/shouxi_chemistry_hall.glb` | 瘦西湖 007化学化工学院（四翼暖白/1F 灰裙多翼 + 3 道落地排风静压箱与 18 根锥帽立管 + 中央双坡顶双肩亭顶 + 东侧 U 院齿饰雨棚/玻璃门厅/4 巨柱三角山花/5F 宝瓶凉廊，双 UV + Cycles 1024² 烘焙） | 5,038 | 159.7 KB |
| `blender/buildings/shouxi_twin_brick_hall.glb` | 瘦西湖 022文科楼与 023理科楼共用原型（居中 3F 青砖门楼敞廊/白匾带/3×3 木格窗 + 两侧外廊青砖方柱与双层楼板内墙窗；南墙基准系，门牌/栏杆色/ring 主体与多翼红瓦顶留 JS，双 UV + Cycles 1024² 烘焙） | 858 | 42.6 KB |
| `blender/buildings/shouxi_tenghua_hall.glb` | 瘦西湖 036藤花馆（红砖主体至 9.35m + 深木多格大窗与腰线 + 红砖女儿墙；浅灰勒脚、随轮廓红瓦四坡顶与「藤 花 馆」牌留 JS，双 UV + Cycles 1024² 烘焙） | 514 | 25.7 KB |
| `blender/buildings/wenhuilu_life_science.glb` | 文汇路 068生命科学大楼（精确外圈与双内庭敞空墙壳屋面 + 白框蓝玻璃十字窗 + 内庭陶土腰线 + 白钢十字格栅花架与机电箱 + 正西白钢幕墙玻璃门厅大挑檐；金字牌与背板留 JS，双 UV + Cycles 1024² 烘焙） | 5,310 | 162.3 KB |
| `blender/buildings/wenhuilu_old_lib_south.glb` | 文汇路 015原图书馆南楼（暖米灰 3F 墙身与四面白框窗 + 深灰四坡瓦顶白脊 + 南双柱门廊与双级台阶落地修正，双 UV + Cycles 1024² 烘焙） | 1,008 | 41.7 KB |
| `blender/buildings/jyb_library_017.glb` | 江阳路北 017图书馆（奶油米白 2F 裙房+北 4F 跌落体量+GT 灰石柱+白色挑檐线脚+北侧 4 层窗阵+西立面细格白色混凝土花格窗幕；双 UV + Cycles 1024² 烘焙） | 1,046 | 46.8 KB |
| `blender/buildings/jyb_intl_teaching_016.glb` | 江阳路北 016留学生教学楼（精确 U 形青灰砖墙身与勒脚+主楼双坡与两翼四坡灰瓦顶+双卡其方塔木门与拱窗、立体金五角星与内侧门洞+白柱深木栏杆外廊；金星留 JS，双 UV + Cycles 1024² 烘焙） | 2,434 | 90.4 KB |
| `blender/buildings/jyb_new_teaching_005.glb` | 江阳路北 005新教学楼（精确裁剪轮廓白墙身+6F 抬高顶体量与白色挑梁框+门架横梁与银灰刀片塔尖+薄荷绿竖向玻璃带+白门廊与薄荷檐带及百叶；橄榄褐楼层腰带、红字牌「扬 州 大 学」「医 学 院」、红横幅与北绿棚留 JS，双 UV + Cycles 1024² 烘焙） | 2,201 | 79.4 KB |
| `blender/buildings/jyn_old_library_013.glb` | 江阳路南 013原图书馆（灰石勒脚白墙裙房与枣红压顶+东 4F 白书库与西墙 2×4 紧凑窄竖窗+正南三层深挑水平板与方柱外廊+西侧石材门框玻璃门廊雨棚；竖排金「图书馆」牌留 JS，双 UV + Cycles 1024² 烘焙） | 1,076 | 45.4 KB |
| `blender/buildings/jyn_old_gym_020.glb` | 江阳路南 020原体育馆（1F 灰勒脚白裙房与主馆上部+砖红双坡大屋顶+暗粉山墙框与白山花背板+青蓝玻璃五边形幕墙与 3D 白窗棂+正「∧」5 连折板锯齿雨棚与 6 方柱横格栏；金「体」「育」「馆」留 JS，双 UV + Cycles 1024² 烘焙） | 1,640 | 68.8 KB |
| `blender/buildings/jyn_old_teaching_004.glb` | 江阳路南 004老教学楼（灰石勒脚珍珠白 3F 墙身+按真实轮廓覆盖 7 段深灰青瓦双坡顶与白三角山墙+南 4 根红砖方柱礼仪门廊红砖垛、玻璃双开门与白石雨棚瓦帽；双 UV + Cycles 1024² 烘焙） | 3,726 | 121.5 KB |
| `blender/weapons/rifle.glb` | 第一人称战术突击步枪主体 | 3,020 | 48.8 KB |
| `blender/weapons/shotgun.glb` | 第一人称泵动战术霰弹枪 | 2,120 | 40.5 KB |
| `blender/weapons/crowbar.glb` | 第一人称消防撬棍 | 1,192 | 20.7 KB |
| `blender/scooters/turtle.glb` | 小龟王曲面壳体与镂空前车筐 | 3,420 | 63.1 KB |
| `blender/scooters/classic.glb` | 圆润复古踏板车曲面壳体 | 3,344 | 57.7 KB |
| `blender/scooters/ebike.glb` | 轻便电动自行车车架与壳体 | 3,900 | 69.0 KB |
| `blender/trees/tree_broadleaf_a.glb` | 全六校区法桐/悬铃木行道树原型（5 板根无缝刷白分件 + 3 级展枝 + 枝梢叶卡，带顶点色 AO） | 2,106 | 33.5 KB |
| `blender/trees/tree_broadleaf_b.glb` | 全六校区香樟/银杏宽卵冠乔木原型（6 根爪无缝低叉 + 3 级展枝 + 枝梢叶卡，带顶点色 AO） | 2,157 | 34.0 KB |
| `blender/trees/tree_metasequoia.glb` | 全六校区挺拔羽状水杉原型（6 纵槽板根塔干 + 18 轮生斜升枝 + 10 层羽叶盘） | 1,902 | 29.2 KB |
| `blender/trees/tree_cedar.glb` | 全六校区宽展层状雪松原型（苍劲平展略垂主枝 + 8 层松针云盘） | 1,813 | 27.8 KB |
| `blender/trees/tree_willow.glb` | 全六校区滨水斜干垂柳原型（临水倾干拱枝 + 顺枝下垂柳帘） | 1,350 | 21.9 KB |
| `blender/trees/ancient_ginkgo.glb` | 百年古银杏（瘦西湖银杏02 + 文汇路银杏01，双 UV + Cycles 老皮烘焙） | 3,142 | 65.9 KB |
| `blender/trees/ancient_huai.glb` | 百年古国槐（瘦西湖国槐，高 Y 形双主枝 + Cycles 烘焙） | 1,876 | 39.7 KB |
| `blender/trees/ancient_podocarpus.glb` | 百年古罗汉松（瘦西湖罗汉松，5 干丛生低分枝云盘 + Cycles 烘焙） | 1,896 | 41.1 KB |
| `blender/trees/ancient_juniper.glb` | 百年古圆柏（瘦西湖圆柏，45° 升侧枝与老疤结焰冠 + Cycles 烘焙） | 1,468 | 32.3 KB |
| `blender/trees/ancient_crape.glb` | 百年古紫薇（瘦西湖紫薇，宽 U 形滑皮双干瘤结 + Cycles 烘焙） | 1,508 | 31.7 KB |
| `blender/trees/ancient_boxwood.glb` | 百年古瓜子黄杨（瘦西湖瓜子黄杨，S 形盆景虬枝云片 + Cycles 烘焙） | 1,154 | 26.3 KB |
| `blender/trees/ancient_camphor.glb` | 百年古香樟（文汇路香樟，巨型板根 0.38H 开叉宏伟穹冠 + Cycles 烘焙） | 1,980 | 41.1 KB |
| `blender/trees/ancient_euonymus.glb` | 百年古丝棉木（文汇路丝棉木，倾基 0.18H 双拱干阔冠 + Cycles 烘焙） | 1,453 | 32.1 KB |
| `blender/trees/ancient_poplar.glb` | 百年古毛白杨（文汇路毛白杨，高挑倾倚银灰双柱干 + Cycles 烘焙） | 1,704 | 35.7 KB |

> 97 件合计约 8.01 MiB（8197.1 KB，按 GLB 字节精确合计 8,393,800 B），单个文件体积均低于其分类上限（lego <= 80 KB，trees <= 150 KB，statues/gates <= 200 KB，buildings <= 300 KB；Batch 8 起 13 件雕塑 GLB 亦含双 UV `TEXCOORD_0` + `TEXCOORD_1` 并在 JS 挂 Cycles 512² 烘焙图，人物铜像统一单槽 `shared_bronze` metalness=0.26）。Batch 9 新增 9 件 `lego` 构件三角面 356–840、单件 9.5–23.4 KB（合计约 137.0 KB），均仅绑定 18 个 `shared_*` 白名单材质槽、GLB 内 `images=0` 零内嵌贴图，不做 Cycles 烘焙（因此烘焙图集保持 70 张不变），运行时通过 `getCachedBlenderSubmeshGeometrySync` 提取命名子网格以 `InstancedMesh` 全六校区共享合批。

## 外部数据服务

- **扬州实时天气**：由 [Open-Meteo](https://open-meteo.com/) 免费天气 API 提供（`api.open-meteo.com`，无需 API Key），实时天气数据结构基于 WMO 天气码；Open-Meteo 数据采用 **CC BY 4.0** 许可，本项目在天气选项与相关文档中注明来源「扬州实时天气 · Open-Meteo」。仅发送扬州坐标（32.393°N, 119.413°E）请求，不上传任何用户数据；请求失败/离线时自动回退本地缓存或手动天气。

## 体积汇总
- 模型 GLB 共 **124 个**（`assets/models/` 下合计约 **11.27 MiB**）：第三方压缩模型 27 个（人物 14 个含 3 动画库、梗人物 5 个、动物 2 个、街景道具 6 个）+ 原创 Blender 5.3 资产 **97 个**。
- 贴图与环境反射：`assets/textures/`（含摄影级 PBR 全通道库、透明枝叶树皮与 **70 张 Cycles 双 UV 烘焙图集 7.73 MiB**）合计约 **11.65 MiB**，`assets/hdri/`（2K 实拍天空与 1K IBL 环境反射）约 **1.13 MiB**。
- 发布目录 `assets/` 同步资源：**24.08 MiB**（校区实景参考图仅留开发目录 `campuses/` 下，不进入 `assets/` 与发布目录）；Batch 9 后发布目录实测 **29.33 MB / 50.00 MB**（升级余量 20.67 MB，由 `scripts/sync_web.py` 强制执行 50 MB 硬预算与 40 MB 预警 / 48 MB 阻断门禁）。淡水鱼为纯程序化几何，电瓶车为 3 个轻量 Blender 曲面外壳 GLB + 运行时 12 套车漆动态换色与程序化回退。
- 全部为本地静态资源；原始下载包与开发期预处理脚本不进入发布目录。
- 压缩模型使用的 Meshopt 解码器为本地 `vendor/libs/meshopt_decoder.module.js`（meshoptimizer，MIT License，许可全文见 `vendor/libs/LICENSE-meshopt.txt`）。
