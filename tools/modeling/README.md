# 瘦西湖校区建筑模型

本分支包含 74 个独立 GLB。浏览校园只需要仓库现有的静态服务。模型和共享饰面位于 [campuses/shouxi/assets](../../campuses/shouxi/assets)，无需安装 Blender 或 Node.js。

| 敬文图书馆实景（沿用仓库原图） | 网页正立面 | 网页黄昏 |
| --- | --- | --- |
| ![原图](../../campuses/shouxi/assets/官方电子地图实景/039敬文图书馆.jpg) | ![正面](preview/close.png) | ![黄昏](preview/dusk.png) |

## 运行与回退

在仓库根目录运行 `python3 -m http.server 8719 --bind 127.0.0.1`，打开 [瘦西湖校区](http://127.0.0.1:8719/?campus=shouxi)。在名录选择建筑并漫步至入口，拉远可切回程序化建筑。静态服务器需能提供 .glb 文件，不要直接双击 index.html。

- [建筑加载](../../src/buildings.js) 按建筑 ID 查表。73 栋进入 135 米内后按距离排队，最多同时请求两栋。90 米内显示，退到 115 米外恢复原建筑，超过 240 米释放近景模型。敬文单独使用 230、175、200 米的预加载、显示与回退距离。请求失败保留原建筑。
- 校园坐标单位为米。批量模型采用校园原点，Blender 的 X、Y 对应地图 X、负 Z。敬文使用独立原点，见 [参数](jingwen/parameters.json)。入口记录依次为地图 X、Z 和朝外单位向量的两个分量。
- [逐栋记录](build_manifest.json) 列出模型、估算依据和已知差异。74 栋中 54 栋关联实景，20 栋仅凭地图和用途估算。055 与 061 教工宿舍的照片与层数记录不符，保留地图体量。藤花馆临街面按可见单层估算。背面、屋顶、踏步和环境装饰位置没有现场测量。除敬文外，73 栋仍待外观复核。
- 模型与贴图由本目录脚本生成，敬文贴图内嵌在 GLB，其他楼共享九张饰面贴图。字形使用 Noto Sans SC Bold，未打包字体。Three.js r187 的加载器及两个依赖沿用 [Three.js MIT 许可](../../vendor/LICENSE-three.txt)。

## 复测

保持本地服务运行，在本目录使用 Node.js 22 或更新版本、Python 3 和已安装的 Google Chrome 执行以下命令。

```sh
npm ci
npm test
npm run capture
python3 register.py
```

测试会主动阻断模型请求验证回退，出现预期的加载失败日志。accept.mjs 检查 71 个入口、两座开放车棚、专项柱体和外梯、拾取、遮挡及窗灯。jingwen/verify.mjs 检查敬文近景、模式切换、校区切换和回退。check.mjs 生成逐栋视图。结果位于 checks/ 和 jingwen/web/，未纳入提交。register.py 根据本地结果和模型哈希生成 asset_registry.json，缺少测试记录时功能状态为待测。

一次 Intel Arc 核显、Chrome、1080 × 720 的敬文近景短测中，60 帧平均帧时为 23.89 ms。该样本不能证明长时间漫游稳定帧率。未测试移动真机、线上排行或完整战斗流程。

## 重建

使用 Blender 5.3.1 和 Noto Sans SC Bold。默认字体路径为 /usr/share/fonts/google-noto-sans-sc-fonts/NotoSansSC-Bold.otf。其他系统可设置环境变量 YZU_FONT 指向本机字体文件。以下命令会覆盖相应 GLB，建议在干净分支运行。

```sh
blender -b --factory-startup --python-exit-code 1 -P jingwen/build.py
REBUILD=ec1a0969 npm run model
python3 register.py
```

第一条生成敬文模型、可编辑源文件及贴图。第二条以虹桥专家楼为例，REBUILD 接受逗号分隔的短 ID，默认跳过已有模型。批量参数见 [公共楼与构件](batch.py)、[地标](landmarks.py)、[宿舍参数](shouxi.json) 和 [住宅细节](residential.py)。重建后重新运行测试并核对实景。
