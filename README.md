# Guest

[Guest 首页](./index.html) 以 45° 斜俯视角展示海面。右上角菜单可开关海面动效或返回 Hall。系统偏好减少动态效果时，海面默认静止。

[角色工作台](./character/index.html) 独立保留，可直接打开本地文件换装和调整体型。三维预览需要支持 WebGL 2 的浏览器。

[生成式设计](./GENERATIVE-DESIGN.md) 记录下一阶段的建造与分享设想。

## 风车岛存档

[archive/windmill-island](https://github.com/RaineyMistyCo/Guest/tree/archive/windmill-island) 保留完整旧版。主分支不加载地图。要复用素材，可以直接查看[地形与河道](https://github.com/RaineyMistyCo/Guest/blob/716e9dd85d155dea037d1db03c1821bf4a3d74c7/src/island.js)、[场景网格](https://github.com/RaineyMistyCo/Guest/blob/716e9dd85d155dea037d1db03c1821bf4a3d74c7/src/scenery.js)和[风车、木桥与花木](https://github.com/RaineyMistyCo/Guest/blob/716e9dd85d155dea037d1db03c1821bf4a3d74c7/src/world.js)。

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


所有脚本以普通浏览器脚本顺序加载，依赖随项目提供的 Three.js（许可证见 `vendor/LICENSE.three.txt`）。部署时请包含 `index.html`、`src/`、`character/` 和 `vendor/`。

- `body-surface.js` 使用设计图坐标建立横截面，融合头、耳、颈、躯干、手臂、拇指、腿和足部的隐式曲面。Surface Nets 生成连续网格，首次创建后缓存模板。工作台使用完整精度，创建轻量角色时可传入第三个参数 `{worldView:true}` 使用远景网格。两者共用形体参数和关节，各自的顶点顺序稳定，跨精度不能直接复用顶点索引。
- `character.js` 在固定顶点顺序上调整身材比例。模型面向本地 +Z，站姿脚底位于 Y=0。通过关节层级、逆绑定矩阵和顶点权重进行 CPU 蒙皮。
- 关节中轴为 Hips → Spine → Chest → Neck → Head。左右手臂分别由 Chest 连接 Shoulder → Elbow → Wrist，左右腿由 Hips 连接 Hip → Knee → Foot。左右以角色自身为准，名称前缀为 Left 或 Right。关节连接参考 SVG，位置按 PNG 的站姿调整。
- `Guest.createCharacter(scene, parameters)` 返回的对象提供 `root`、`body`、`joints`、`setParameters()`、`getParameters()`、`getMetrics()`、`update()` 和 `dispose()`。调用 `getRestPositions()` 可取得当前体型静止姿态下的局部顶点副本。对应三角形索引在 `body.geometry.index`，实时变形后的顶点在 `body.geometry.attributes.position`。计算世界坐标时需应用 `body.matrixWorld`。
- `Guest.getCurrentCharacter()`、`Guest.setCurrentCharacter(parameters)`、`Guest.onCharacterChange(listener)` 管理共享状态。更新外观会保留角色的根节点、网格、位置和运动状态。
