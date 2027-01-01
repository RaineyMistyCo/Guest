# Guest

[Guest 首页](./index.html) 是自己的岛，右下角进入独立的[建造室](./build/index.html)。可直接用支持 WebGL 2 的浏览器打开，无需安装依赖。右上角菜单可管理岛上作品、复位视角、切换海面动效或返回 Hall。

## 造第一件作品

打开[建造室](./build/index.html)，新作品默认使用 [Guest 空间声明 0.4](./build/LANGUAGE.md)。打开「作品集」即可选择示例，或从「空白作品」开始。每份示例都有可以直接修改的 Guest 源码。

- **建造作品** 收录杏子小屋、风车、吊桥、小船、椅子、螺旋楼梯、六角亭、开放围栏、圆形花坛、玻璃廊架。
- **原型与属性** 中的「木板派生」演示颜色和厚度复用，「木窗派生」演示自定义原型和尺寸覆盖。物品写 `木板{宽=2}`，运算写 `内退(区域, 0.1)`。
- **改动对照** 可以比较四叶与六叶风车、八米与十米吊桥、两种船舷、两种椅背，以及螺旋楼梯改变转角和级数的效果。
- **几何试验** 包含围面试验、杏子小屋·展开围面、平顶柱廊、倾斜骨架、斜梁截面、屋顶缺口、五角星连线，以及两种门窗安装顺序。「屋顶缺口」会有意触发第三项未闭合的提示，按源码注释修改偏移量就能补齐。

1. 在预览左上角选择「单独看 · 屋檐轮廓」「单独看 · 外墙区域」或「单独看 · 木窗」。切换预览不改变成品。拖动旋转，滚轮缩放，按住 Shift 拖动平移。
2. 可以直接横拖源码里的数字。选中共享参数引用时，也可以拖动编辑区底部的数值。普通长度每档 0.25 米，数量每档 1。也可以直接输入小数。拖动结果支持撤销。
3. 交换杏子小屋里「正门」和「四周木窗」的声明顺序，观察前墙的变化。只调整 `main` 里的组合顺序，安装位置保持不变。想从草图开始，可以先不写 `main`。
4. 「保存」将作品存入本机作品集。「放到岛上」使用完整的 `main` 结果。点击草地选位置，旋转、缩放后确认。点岛上的作品或菜单里的「岛上作品」可以移动、收起或编辑副本。

[编辑器操作手册](./build/IDE.md) 介绍拼音补全、公式提示、三维拾取和重构。编辑区右上角打开「编辑工具」，底部状态栏打开问题和快速修复。

建造室草稿、版本历史、作品集和岛上已确认的副本分别保存在当前浏览器的本地存储里。清除站点数据会丢失这些内容。通过作品集导出、导入 `.guest.json` 分享或备份单件作品。不同设备尚不共用岛屿。建议持续使用同一网址，本地文件和网站的存储可能相互独立。

[角色工作台](./character/index.html) 独立保留，可直接打开本地文件换装和调整体型。三维预览需要支持 WebGL 2 的浏览器。

[设计规范](./GENERATIVE-DESIGN.md) 定义空间关系。[运行手册](./build/LANGUAGE.md) 列出解释器入口、输出和当前边界。0.3 作品在读取时转换为 0.4 的属性写法。v1 作品保留原版本，继续通过 [v1 兼容模块](./build/v1/) 读取。建造室与岛屿共享生成结果，当前没有模拟承重、破坏或多人同步。

- `node tests/build.cjs` 检查 0.4 语言、规范里的示例、安装顺序、几何裁切、编辑和混合版本的岛屿。
- `node tests/geometry.cjs` 检查截线、孔和截面、放样、几何选择、公开属性、承载来源、材料工艺及可选的构造库。
- `node tests/prototypes.cjs` 检查属性集、派生、默认值、装配、数字调整和旧作品转换。
- `node tests/intelligence.cjs` 在没有 DOM 和编辑器的环境中验证语言服务、增量输入、诊断、格式化和重构。
- `node tests/ide.cjs` 使用与下方浏览器测试相同的环境检查补全、输入法、工具面板、三维联动、历史恢复和移动输入。
- `node tests/positions.cjs` 检查方括号、相邻成员、逐项调用、空组与安装顺序，并验证移除构造库后内联的 Guest 围面源码仍能独立运行。
- `node tests/v1.cjs` 检查旧作品兼容性。
- `node tests/studio.cjs` 检查桌面及移动布局、预览、撤销、保存和上岛。需 Playwright 和 Chromium，也可设置 `EDGE_PATH` 指向 Edge。使用独立浏览器上下文，不写入个人作品集。

## 风车岛存档

[archive/windmill-island](https://github.com/RaineyMistyCo/Guest/tree/archive/windmill-island) 保留完整旧版。主分支的建造岛单独生成。要复用旧素材，可以直接查看[地形与河道](https://github.com/RaineyMistyCo/Guest/blob/716e9dd85d155dea037d1db03c1821bf4a3d74c7/src/island.js)、[场景网格](https://github.com/RaineyMistyCo/Guest/blob/716e9dd85d155dea037d1db03c1821bf4a3d74c7/src/scenery.js)和[风车、木桥与花木](https://github.com/RaineyMistyCo/Guest/blob/716e9dd85d155dea037d1db03c1821bf4a3d74c7/src/world.js)。

## 角色工作台

装扮页可一键穿上「樱桃套装」「星月套装」或「机械师套装」。展开单件名称，可分别混搭发型、表情、服装和鞋袜。右侧开关控制单件显示，左下角按钮切换整套显示。点击缩略图查看完整参考图。素体页可选择软萌、经典、修长三种比例，调节身材和肤色。拖动旋转，滚轮缩放，支持三视图、关节显示、动作预览和保存图片。

角色使用 17 个关节和 CPU 蒙皮。src/body-surface.js 生成基础网格，src/fitting.js 负责塑形，src/motion.js 和 src/character.js 驱动动作。src/character-parameters.js 管理参数与本地存档，旧记录保留身材和肤色，忽略旧脸型设置，统一使用新版头型。头部大小随三种素体预设变化，未指定的装扮默认启用。

character/wardrobe.js 用截面、曲线扫掠和贴合脸部的网格创建四组部件。hair、features、outfit、shoes 是独立布尔参数。服装和鞋袜会临时隐藏遮挡区域的素体三角形，关闭后恢复。工作台使用精细网格，另保留低采样密度的角色资源供测试和复用。裙摆使用随步态变化的形变，未做布料碰撞模拟。参考图仅用于装扮页预览，模型不需要加载图片。

星月套装的建模代码在 `character/luna.js`，参考图和生成提示词在 `character/references/luna/`。每件的款式保存为对应的 hairStyle、featuresStyle、outfitStyle、shoesStyle（cherry、luna 或 mechanic）。未指定款式的旧存档沿用樱桃款式。

护目镜机械师的原画在 `character/design/护目镜机械师手办-5.png`。展示视角中穿上机械师工装可看到叉腰姿势。发型、工装和靴子来自 Meshy GLB，表情和手套由 `character/mechanic.js` 生成。工作台使用颜色、法线、粗糙度和金属度贴图，轻量模型只载入较小的颜色贴图。仓库已包含离线资源，运行时无需 GLB。如需重新生成，在安装了 sharp 的 Node.js 环境中运行 `node character/mechanic/bake.cjs <包含三个原始 GLB 的目录>`。

在工作台选择「捧球」动作，或点击「预览捧球动作」查看斜前方效果。可在动作中混搭或切换到三视图。水晶球和底座属于动作 `orb`，不写入装扮存档。`src/crystal.js` 根据手掌位置求肩肘旋转，球体使用程序化星云材质，随呼吸轻微起伏。

头部以 `character/references/luna/head-base.png` 为基准。`src/body-surface.js` 中的 headRows 记录由头顶到下巴的高度、半宽、后缘与前缘深度。headSection 生成截面，earField 塑造耳廓，faceDepth 供各套五官贴合。三种比例共享这套曲面。

运行 node tests/fit.cjs 检查两种精度下的比例、动作、网格和还原。

在「素体」的「曲线」或「细节」页可点击「隐藏衣鞋」检查轮廓，两页之间切换会保留预览。切换到其他页或点击「恢复衣鞋」会还原装扮。该开关只作用于工作台，不会写入存档。

胸部和胯宽的截面位移定义在 src/fitting.js。臀部的左右曲面在 src/body-surface.js 中与后腰和大腿融合。原有的「臀部轮廓」滑杆同时调节厚度、侧面弧度和高度，100% 使用新版中性轮廓，裙摆随整体体积变化。脚掌从踝关节以下分别改变前掌、足背和足跟，脚踝的高度由身高和骨架决定。衣鞋与素体共用变形函数，裙摆按布料垂落方向放宽。

## 模型结构


所有脚本以普通浏览器脚本顺序加载，依赖随项目提供的 Three.js（许可证见 `vendor/LICENSE.three.txt`）。部署时请包含 `index.html`、`build/`、`src/`、`character/` 和 `vendor/`。

- `body-surface.js` 使用设计图坐标建立横截面，融合头、耳、颈、躯干、手臂、拇指、腿和足部的隐式曲面。Surface Nets 生成连续网格，首次创建后缓存模板。工作台使用完整精度，创建轻量角色时可传入第三个参数 `{worldView:true}` 使用远景网格。两者共用形体参数和关节，各自的顶点顺序稳定，跨精度不能直接复用顶点索引。
- `character.js` 在固定顶点顺序上调整身材比例。模型面向本地 +Z，站姿脚底位于 Y=0。通过关节层级、逆绑定矩阵和顶点权重进行 CPU 蒙皮。
- 关节中轴为 Hips → Spine → Chest → Neck → Head。左右手臂分别由 Chest 连接 Shoulder → Elbow → Wrist，左右腿由 Hips 连接 Hip → Knee → Foot。左右以角色自身为准，名称前缀为 Left 或 Right。关节连接参考 SVG，位置按 PNG 的站姿调整。
- `Guest.createCharacter(scene, parameters)` 返回的对象提供 `root`、`body`、`joints`、`setParameters()`、`getParameters()`、`getMetrics()`、`update()` 和 `dispose()`。调用 `getRestPositions()` 可取得当前体型静止姿态下的局部顶点副本。对应三角形索引在 `body.geometry.index`，实时变形后的顶点在 `body.geometry.attributes.position`。计算世界坐标时需应用 `body.matrixWorld`。
- `Guest.getCurrentCharacter()`、`Guest.setCurrentCharacter(parameters)`、`Guest.onCharacterChange(listener)` 管理共享状态。更新外观会保留角色的根节点、网格、位置和运动状态。
