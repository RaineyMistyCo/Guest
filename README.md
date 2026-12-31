# Guest

设计讨论见[《Guest 生成式设计》](./GENERATIVE-DESIGN.md)，记录朋友如何在同一座岛上建造和分享作品。下文介绍当前可玩的版本。

双击 `index.html` 进入风车岛。WASD 或方向键移动，按住 Shift 奔跑。触屏使用左侧摇杆和右侧奔跑按钮。需要支持 WebGL 2 的浏览器，无需安装依赖或运行服务器。

默认镜头从起步开始连续跟随，反向时平滑转向，过桥、上下坡时镜头高度不变。点左上角「全岛」或按 V 可以固定视角查看整座岛，仍能正常行走、奔跑。点「跟随」或再按 V 返回。

从风车前的岔路往左过桥，可沿西岸小路向北绕回风车。往右下方走能到薰衣草花田。河道只能从两座木桥通行。靠近时，挡住视线的树木和风车会逐渐淡出。

- `src/island.js` 定义海岸、河道、桥面和地形高度，初始化时绘制草地、小路与水纹。
- `src/scenery.js` 和 `src/world.js` 生成分区合并的场景网格，预先计算光照和落影。人物仍使用动态光照。
- `src/movement.js` 根据经过的时间积分移动，并将较长的帧拆开做碰撞检测。镜头根据实际位移连续跟随。系统开启减少动态效果时关闭风车转动、水面动画和滚动时的背景平滑。
- `src/renderer.js` 沿镜头平移方向对当前帧的背景进行短距离采样，人物周围和界面保持清晰。项目使用的 Three.js 精简包已导出 `WebGLRenderTarget` 和 `ShaderMaterial`，升级时需保留这两个导出。

## 角色工作台

双击 character/index.html 或从主世界进入。装扮页可一键穿上「樱桃套装」「星月套装」或「机械师套装」。展开单件名称，可分别混搭发型、表情、服装和鞋袜。右侧开关控制单件显示，左下角按钮切换整套显示。点击缩略图查看完整参考图。素体页可选择软萌、经典、修长三种比例，调节身材和肤色。拖动旋转，滚轮缩放，支持三视图、关节显示、动作预览和保存图片。

主世界和工作台共用 17 个关节和 CPU 蒙皮。src/body-surface.js 生成基础网格，src/fitting.js 负责塑形，src/motion.js 和 src/character.js 驱动动作。src/character-parameters.js 管理参数与本地存档，旧记录保留身材和肤色，忽略旧脸型设置，统一使用新版头型。头部大小随三种素体预设变化，未指定的装扮默认启用。

character/wardrobe.js 用截面、曲线扫掠和贴合脸部的网格创建四组部件。hair、features、outfit、shoes 是独立布尔参数。服装和鞋袜会临时隐藏遮挡区域的素体三角形，关闭后恢复。工作台和主世界共用关节矩阵，前者使用精细网格，后者降低采样密度。裙摆使用随步态变化的形变，未做布料碰撞模拟。参考图仅用于装扮页预览，模型不需要加载图片。

星月套装的建模代码在 `character/luna.js`，参考图和生成提示词在 `character/references/luna/`。每件的款式保存为对应的 hairStyle、featuresStyle、outfitStyle、shoesStyle（cherry、luna 或 mechanic）。未指定款式的旧存档沿用樱桃款式。

护目镜机械师的原画在 `character/design/护目镜机械师手办-5.png`。展示视角中穿上机械师工装可看到叉腰姿势。发型、工装和靴子来自 Meshy GLB，表情和手套由 `character/mechanic.js` 生成。工作台使用颜色、法线、粗糙度和金属度贴图，主世界只载入较小的颜色贴图。仓库已包含离线资源，运行时无需 GLB。如需重新生成，在安装了 sharp 的 Node.js 环境中运行 `node character/mechanic/bake.cjs <包含三个原始 GLB 的目录>`。

在工作台选择「捧球」动作，或点击「预览捧球动作」查看斜前方效果。可在动作中混搭或切换到三视图。主世界右上角「捧水晶球」独立触发，移动时自动结束。水晶球和底座属于动作 `orb`，不写入装扮存档。`src/crystal.js` 根据手掌位置求肩肘旋转，球体使用程序化星云材质，随呼吸轻微起伏。

头部以 `character/references/luna/head-base.png` 为基准。`src/body-surface.js` 中的 headRows 记录由头顶到下巴的高度、半宽、后缘与前缘深度。headSection 生成截面，earField 塑造耳廓，faceDepth 供各套五官贴合。三种比例共享这套曲面。

运行 node tests/fit.cjs 检查两种精度下的比例、动作、网格和还原。

在「素体」的「曲线」或「细节」页可点击「隐藏衣鞋」检查轮廓，两页之间切换会保留预览。切换到其他页或点击「恢复衣鞋」会还原装扮。该开关只作用于工作台，不会写入存档，也不会同步到主世界。

胸部和胯宽的截面位移定义在 src/fitting.js。臀部的左右曲面在 src/body-surface.js 中与后腰和大腿融合。原有的「臀部轮廓」滑杆同时调节厚度、侧面弧度和高度，100% 使用新版中性轮廓，裙摆随整体体积变化。脚掌从踝关节以下分别改变前掌、足背和足跟，脚踝的高度由身高和骨架决定。衣鞋与素体共用变形函数，裙摆按布料垂落方向放宽。

## 模型结构


工作台和主世界共用同一份模型及动作代码。所有脚本以普通浏览器脚本顺序加载，依赖随项目提供的 Three.js（许可证见 `vendor/LICENSE.three.txt`）。部署时请包含 `index.html`、`src/`、`character/` 和 `vendor/`。

- `body-surface.js` 使用设计图坐标建立横截面，融合头、耳、颈、躯干、手臂、拇指、腿和足部的隐式曲面。Surface Nets 生成连续网格，首次创建后缓存模板。工作台使用完整精度，主世界传入第三个参数 `{worldView:true}` 使用远景网格。两者共用形体参数和关节，各自的顶点顺序稳定，跨精度不能直接复用顶点索引。
- `character.js` 在固定顶点顺序上调整身材比例。模型面向本地 +Z，站姿脚底位于 Y=0。通过关节层级、逆绑定矩阵和顶点权重进行 CPU 蒙皮。
- 关节中轴为 Hips → Spine → Chest → Neck → Head。左右手臂分别由 Chest 连接 Shoulder → Elbow → Wrist，左右腿由 Hips 连接 Hip → Knee → Foot。左右以角色自身为准，名称前缀为 Left 或 Right。关节连接参考 SVG，位置按 PNG 的站姿调整。
- `Guest.createCharacter(scene, parameters)` 返回的对象提供 `root`、`body`、`joints`、`setParameters()`、`getParameters()`、`getMetrics()`、`update()` 和 `dispose()`。调用 `getRestPositions()` 可取得当前体型静止姿态下的局部顶点副本。对应三角形索引在 `body.geometry.index`，实时变形后的顶点在 `body.geometry.attributes.position`。计算世界坐标时需应用 `body.matrixWorld`。
- `Guest.getCurrentCharacter()`、`Guest.setCurrentCharacter(parameters)`、`Guest.onCharacterChange(listener)` 管理共享状态。更新外观会保留角色的根节点、网格、位置和运动状态。
