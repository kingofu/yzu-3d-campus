# 资产来源与许可（CC0 1.0 / CC-BY 3.0 / CC BY 4.0；人物与淡水鱼为预处理/程序化网格）

本目录保留的本地静态 GLB 为：**Quaternius 低模人物 11 套（含 3 个共用动画库）**、**Low Poly Brazil Props Kit 街景道具 6 件**、**Polyfork 既有动物模型 2 个**、**梗人物固定 NPC 5 个（`meme/`，图生 3D 减面）**。  
`assets/hdri/qwantani_afternoon_puresky_1k.hdr` 为 Poly Haven CC0 HDRI（见第 4 节）。  
电瓶车与淡水鱼已改为运行时程序化几何/配色（`src/scooters.js`、`src/campus-assets.js`），不再使用外部电瓶车 GLB；写实道具与 Rocketbox 写实人物已按评审撤除（不保留文件与许可依赖）。  
所有文件均为本地静态资源，无外网运行时依赖；开发期原始下载文件曾存于开发目录 `_diag/raw_assets/`（已清理），不进入发布目录。  
旧有 `cat.glb`、`waterfowl.glb` 的来源见同目录 `LICENSE.txt` 与第 2 节；白鸽模型 `pigeon.glb` 已随白鸽群功能一并移除。

## 处理说明

- 街景道具：将原 GLB 的多材质纯色合并为**单网格顶点色 GLB**（`POSITION/NORMAL/COLOR_0`），运行时与程序化电瓶车停放网格合并为 1 个顶点色静态网格（1 次绘制）。
- 淡水鱼：`src/campus-assets.js` 运行时程序化生成低模淡水鱼（鲫鱼/鲤鱼/草鱼，顶点色、约 1 m 长），以 3 个 `InstancedMesh` 贴水面游动；不占外部模型文件。
- 电瓶车：`src/scooters.js` 用基础几何程序化拼出 3 种常见造型（小龟王 / 圆润踏板车 / 轻便电动自行车），随机 12 套车漆；玩家骑行、NPC 骑行、停放与远景共用同一套精细度；停放车辆烘焙成顶点色几何并入静态合批；不占外部模型文件。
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

### 2. 既有动物骨骼模型（CC BY 4.0，Polyfork，本次未改动）

以下模型为项目早期接入，来源与署名以同目录 `LICENSE.txt` 为准（CC BY 4.0，允许个人与商业使用，须保留署名）：

| 文件 | 原始模型 | 作者 | 许可 | 来源 |
| :--- | :--- | :--- | :--- | :--- |
| `cat.glb` | `cat-option-b-base.glb` | Polyfork | CC BY 4.0 | https://polyfork.dev |
| `waterfowl.glb` | `duck-base.glb` | Polyfork | CC BY 4.0 | https://polyfork.dev |

### 3. Quaternius 低模人物（11 个角色 + 3 个共用动画库；CC0 1.0 / Suit 为 CC-BY 3.0）

来源：**Quaternius**（https://quaternius.com ，Ultimate Modular / HumanArmature 系列低模角色；经 Poly Pizza 免费下载页取得原始 GLB）。
原始下载文件曾存于开发目录 `_diag/raw_assets/quaternius/`（已清理），不进入发布目录。  
不纳入本次人物系统的原始文件（仍保留在 `_diag` 原始目录，不发布）：`worker`（安全帽）、`adventurer`（奇幻户外装）、`animated_woman`（旧贴图版）、`woman_dress`、`woman_tank`（季节性强，易与冬季冲突）、`man_suit2`（满脸络腮胡，与东亚校园人物不符）。

| 发布文件（`assets/models/people/`） | 原模型 / Poly Pizza 页面 | 作者 | 许可 | 面数 | 发布大小 |
| :--- | :--- | :--- | :--- | ---: | ---: |
| `quaternius_animated_woman_casual.glb` | Animated Woman（casual）· https://poly.pizza/m/qJ2gsTUBHL | Quaternius | CC0 1.0 | 6,424 | 743,416 B |
| `quaternius_animated_woman_formal.glb` | Animated Woman（formal）· https://poly.pizza/m/nIItLV9nxS | Quaternius | CC0 1.0 | 6,108 | 708,012 B |
| `quaternius_business_man.glb` | Business Man · https://poly.pizza/m/JFrLIKqvCH | Quaternius | CC0 1.0 | 6,634 | 765,600 B |
| `quaternius_casual_char.glb` | Casual Character · https://poly.pizza/m/kZ3DmIoGip | Quaternius | CC0 1.0 | 5,776 | 671,892 B |
| `quaternius_hoodie.glb` | Hoodie Character · https://poly.pizza/m/gKLBoRsyKe | Quaternius | CC0 1.0 | 6,206 | 719,048 B |
| `quaternius_suit.glb` | Suit · https://poly.pizza/m/sOUciDsoVV | Quaternius | **CC-BY 3.0**（页面标注；署名 Quaternius） | 6,482 | 749,084 B |
| `quaternius_man.glb` | Man · https://poly.pizza/m/HMnuH5geEG | Quaternius | CC0 1.0 | 1,852 | 236,956 B |
| `quaternius_man2.glb` | Man（叠穿款）· https://poly.pizza/m/fjHyMd5Wxw | Quaternius | CC0 1.0 | 1,854 | 237,692 B |
| `quaternius_man_long_sleeves.glb` | Man in Long Sleeves · https://poly.pizza/m/DLptRuewTn | Quaternius | CC0 1.0 | 1,970 | 248,728 B |
| `quaternius_woman2.glb` | Woman · https://poly.pizza/m/AQsd9ngvKU | Quaternius | CC0 1.0 | 2,004 | 252,720 B |
| `quaternius_woman_casual2.glb` | Woman Casual · https://poly.pizza/m/jpKRgGDxhk | Quaternius | CC0 1.0 | 2,776 | 337,488 B |
| `quaternius_people_anims.glb` | CharacterArmature 男性组共用动画库：Business Man 的 `Idle` / `Walk`（1.67s / 1.33s；用于 `business_man` / `casual_char` / `hoodie`） | Quaternius | CC0 1.0（同源） | — | 64,684 B |
| `quaternius_woman_anims.glb` | CharacterArmature 女性绑定组共用动画库：Animated Woman Casual 的 `Idle` / `Walk`（2.08s / 1.67s；用于 `animated_woman_casual` / `animated_woman_formal` / `suit`） | Quaternius | CC0 1.0（同源） | — | 65,500 B |
| `quaternius_human_anims.glb` | HumanArmature 共用动画库：Man 的 `Idle` / `Walk` / `Sitting`（4.17s / 1.04s / 8.33s，`Sitting` 用于电瓶车骑手坐姿；用于 `man` / `man2` / `man_long_sleeves` / `woman2` / `woman_casual2`） | Quaternius | CC0 1.0（同源） | — | 125,832 B |

> - **两套骨架、三套动画库**：前 6 个角色绑定 Quaternius **CharacterArmature**（62 关节，4 个原始蒙皮节点合并），但其中 `animated_woman_casual` / `animated_woman_formal` / `suit` 的骨骼绑定姿势（rest rotation，如上臂约 -0.74 四元数）与男性组 `business_man` / `casual_char` / `hoodie`（上臂约 +0.66）不同，必须使用各自的 `quaternius_woman_anims.glb`，否则通用 `Idle`/`Walk` 会把双臂反扭到背后（正面看像缺胳膊）；后 5 个角色（`man` / `man2` / `man_long_sleeves` / `woman2` / `woman_casual2`）绑定 **HumanArmature**（31 关节），共用 `quaternius_human_anims.glb`。运行时按模板 `animSet` 选择对应动画库，所有角色按节点名绑定。
> - **预处理**（`scripts/process_people_assets.py`，仅开发目录）：按原始网格名 + 材质名把分件归入 6 个语义槽位（skin/hair/top/bottom/shoes/accent），每个槽位合并为 1 个 SkinnedMesh；顶点色保存槽位内相对明暗（归一化 uint8 `COLOR_0`），材质 `baseColorFactor` 归一化进主色，运行时用实例配色替换材质颜色；丢 TEXCOORD_0、原始动画与多余 skin；换算矩阵 `C = inv(IBM_0) * IBM_i` 保持蒙皮姿态。
> - **许可说明**：`Suit` 的 Poly Pizza 页面许可标为 `CC-BY 3.0`（Creative Commons Attribution 3.0，需署名作者 Quaternius），其余 10 个角色及动画页标为 `CC0 1.0`；均属可商用宽松许可，署名已在本文件与 `README.md` 中记录。Quaternius 官方包页（Ultimate Modular Men/Women、Universal Animation Library）整体亦标 CC0 1.0。
> - 原始人形按估算目标身高约 1.72 m 归一（`campus-people.js` 按 `Box3` 自动求原始身高），运行时再乘身高系数 0.96–1.04；人物总发布体积 **5,926,652 B（14 个文件，约 5.65 MiB）**。

### 4. HDRI 环境反射（Poly Haven，CC0 1.0）

来源：**Poly Haven**「Qwantani Afternoon (Pure Sky)」，作者 Greg Zaal（Photography）/ Jarod Guest（Processing），https://polyhaven.com/a/qwantani_afternoon_puresky ，CC0 1.0（https://polyhaven.com/license ）。

| 发布文件 | 规格 | 发布大小 | 用途 |
| :--- | :--- | ---: | :--- |
| `assets/hdri/qwantani_afternoon_puresky_1k.hdr` | Radiance RGBE `.hdr`，1024×512（1K 等距柱状投影），32-bit 浮点 | 1,086,770 B | 仅作「午后暖阳」时段的 IBL 环境反射来源（`scene.environment`），由 `vendor/loaders/HDRLoader.js`（Three.js r187，MIT，随 `vendor/LICENSE-three.txt`）解码并烘焙 PMREM 一次后释放源纹理；**不替换可见程序化天空**，时段/季节/天气/雾/阴影/画质逻辑不变；默认开启，`?hdri=0` 可关闭。`src/hdri.js` 以 0.28 强度系数校准亮度（实测午后画面平均亮度 171.6 vs 未接入时 172.1）。 |

> HDRI 合计 **1,086,770 B（约 1.04 MiB）**；原始 1K `.hdr` 曾存于 `_diag/raw_assets/third/`（已清理）。许可 CC0 1.0 无需署名（以上为来源记录）。

### 5. 梗人物固定 NPC 模型（`meme/`，5 个，图生 3D + 减面）

| 文件 | 角色 | 面数 | 发布大小 | 来源 |
| :--- | :--- | ---: | ---: | :--- |
| `meme/miaocuijiao.glb` | 妙脆角猫 | 20,000 | 638,000 B | 参考图经 Hunyuan 图生 3D（原 40k 面），`scripts/glb_decimate.py` 减面 + 贴图 1024 JPEG |
| `meme/gugugaga.glb` | 咕咕嘎嘎 | 20,000 | 867,380 B | 同上 |
| `meme/daodungou.glb` | 刀盾狗（补耳版参考图） | 20,000 | 793,868 B | 同上 |
| `meme/nailong.glb` | 奶龙 | 20,000 | 647,192 B | 同上 |
| `meme/naiwa.glb` | 奶蛙 | 22,982 | 897,272 B | 用户提供 46 万面 GLB（pygltflib 导出），减面 + 贴图 1024 JPEG（保留 UV 接缝边界） |

> 5 个模型均为**静态单网格单材质**（无骨骼、无动画、无表情形变），运行时仅做整体待机浮动/移动弹跳；参考图为网络梗图（开发期参考图已清理，不同步发布目录）。角色形象源自 2026 年网络热梗（妙脆角猫 / 咕咕嘎嘎 / 刀盾狗 / 奶龙为商业 IP，仅作校园玩梗内部演示；如对外发布请替换为原创造型）。

## 外部数据服务

- **扬州实时天气**：由 [Open-Meteo](https://open-meteo.com/) 免费天气 API 提供（`api.open-meteo.com`，无需 API Key），实时天气数据结构基于 WMO 天气码；Open-Meteo 数据采用 **CC BY 4.0** 许可，本项目在天气选项与相关文档中注明来源「扬州实时天气 · Open-Meteo」。仅发送扬州坐标（32.393°N, 119.413°E）请求，不上传任何用户数据；请求失败/离线时自动回退本地缓存或手动天气。

## 树冠叶片图集（Poly Haven CC0）

`assets/textures/trees/` 下两张带透明通道的叶簇图集，用于近景树冠叶片卡面（`src/foliage-cards.js`）：

| 发布文件 | 来源模型 | 原始贴图 |
| :--- | :--- | :--- |
| `broadleaf_atlas.webp` | Poly Haven `jacaranda_tree`（CC0 1.0） | `jacaranda_tree_leaves_diff_1k.jpg` + `jacaranda_tree_leaves_alpha_1k.jpg` |
| `conifer_atlas.webp` | Poly Haven `fir_tree_01`（CC0 1.0） | `fir_tree_01_twig_diff_1k.jpg` + `fir_tree_01_twig_alpha_1k.jpg` |

处理：合并漫反射与 alpha → 颜色向透明区扩散 + 透明区填平均叶色（消除 mip 黑边）→ 亮度归一化到 0.78（色相交由 `InstancedMesh.instanceColor` 做四季换色）→ 1024×1024 WebP（quality 84）。
原始下载与处理脚本曾存于开发目录 `_diag/tree_dl/`（可随时删除，不进入发布目录）。

## 体积汇总
- 外部模型 GLB 共 **27 个**：`assets/models/` 下 12,471,540 B（人物 14 个 5,926,652 B、梗人物 5 个 3,843,708 B、动物 3 个 3,507,308 B、街景道具 6 个 63,092 B；另含 CREDITS/LICENSE 文本）；HDRI 1 个 **1,086,770 B**；`assets/textures/` 既有纹理约 0.29 MiB。
- `assets/` 累计资源约 **13.23 MiB**。淡水鱼与电瓶车为程序化几何，无额外文件；写实道具/Rocketbox 人物与旧电瓶车 GLB 已移除。
- 全部为本地静态资源；原始下载包与开发期预处理脚本（`scripts/process_campus_assets.py`、`scripts/process_people_assets.py`）不进入发布目录。
