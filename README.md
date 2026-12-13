# Guest

双击 `index.html` 进入风车岛。WASD 或方向键移动，按住 Shift 奔跑。触屏使用左侧摇杆和右侧奔跑按钮。需要支持 WebGL 2 的浏览器，无需安装依赖或运行服务器。

默认镜头从起步开始连续跟随，反向时平滑转向，过桥、上下坡时镜头高度不变。点左上角「全岛」或按 V 可以固定视角查看整座岛，仍能正常行走、奔跑。点「跟随」或再按 V 返回。

从风车前的岔路往左过桥，可沿西岸小路向北绕回风车。往右下方走能到薰衣草花田。河道只能从两座木桥通行。靠近时，挡住视线的树木和风车会逐渐淡出。

- `src/island.js` 定义海岸、河道、桥面和地形高度，初始化时绘制草地、小路与水纹。
- `src/scenery.js` 和 `src/world.js` 生成分区合并的场景网格，预先计算光照和落影。人物仍使用动态光照。
- `src/movement.js` 根据经过的时间积分移动，并将较长的帧拆开做碰撞检测。镜头根据实际位移连续跟随。系统开启减少动态效果时关闭风车转动、水面动画和滚动时的背景平滑。
- `src/renderer.js` 沿镜头平移方向对当前帧的背景进行短距离采样，人物周围和界面保持清晰。项目使用的 Three.js 精简包已导出 `WebGLRenderTarget` 和 `ShaderMaterial`，升级时需保留这两个导出。

## 角色工作台

从主世界右上角「角色造型」进入，或双击 `character/index.html`。新角色预览 A 套装，旧存档保留原有素体及比例。拖动旋转，滚轮或双指缩放。使用「全身」「头部」「三视图」查看比例，或单独查看正面、侧面和背面。「关节」显示 17 个关节及其连线，可配合站立、行走、奔跑预览。

- 「换装」里可一键试穿 A 林间物语、B 花瓷舞会、C 柔雾日常。发型、五官、表情、服装、鞋子可各自选择，点「无」卸下单项。「随机搭配」不改变素体，「卸下全部」回到原素体。
- 五官包含眉眼、鼻子和腮红，表情切换嘴型。金色耳环随 C 发型装卸，领饰、腰带、上下装随各自服装装卸。
- 身高调节下颌以下的高度，头部大小独立控制。体型调整躯干及四肢的宽度和厚度。
- 脸型有柔圆脸、鹅蛋脸、圆角脸和饱满脸。黏土颜色可自选。
- 「随机体型」保留颜色。「恢复原型」恢复三视图的基础比例和颜色。
- 参数自动同步到主世界。由主世界打开时，点击「回到主世界」会返回原来的人物和位置。浏览器本地存储使用 `guest.clay-body.v1`，与旧版造型分开。跳转链接包含外观和版本号，读取后优先保留最新记录。浏览器阻止弹窗时，工作台会在当前页面打开，返回时恢复人物位置与朝向。

## 模型结构

工作台和主世界共用 `src/character-parameters.js`、`src/body-surface.js` 和 `src/character.js`。所有脚本以普通浏览器脚本顺序加载，依赖随项目提供的 Three.js（许可证见 `vendor/LICENSE.three.txt`）。部署时请包含 `index.html`、`src/`、`character/` 和 `vendor/`。

- `body-surface.js` 使用设计图坐标建立横截面，融合头、耳、颈、躯干、手臂、拇指、腿和足部的隐式曲面。Surface Nets 生成连续网格，首次创建后缓存模板。工作台使用完整精度，主世界传入第三个参数 `{worldView:true}` 使用远景网格。两者共用形体参数和关节，各自的顶点顺序稳定，跨精度不能直接复用顶点索引。
- `character.js` 在固定顶点顺序上调整比例和脸型。模型面向本地 +Z，站姿脚底位于 Y=0。通过关节层级、逆绑定矩阵和顶点权重进行 CPU 蒙皮。
- 关节中轴为 Hips → Spine → Chest → Neck → Head。左右手臂分别由 Chest 连接 Shoulder → Elbow → Wrist，左右腿由 Hips 连接 Hip → Knee → Foot。左右以角色自身为准，名称前缀为 Left 或 Right。关节连接参考 SVG，位置按 PNG 的站姿调整。
- `Guest.createCharacter(scene, parameters)` 返回的对象提供 `root`、`body`、`joints`、`setParameters()`、`getParameters()`、`getMetrics()`、`update()` 和 `dispose()`。调用 `getRestPositions()` 可取得当前体型静止姿态下的局部顶点副本。对应三角形索引在 `body.geometry.index`，实时变形后的顶点在 `body.geometry.attributes.position`。计算世界坐标时需应用 `body.matrixWorld`。
- `Guest.getCurrentCharacter()`、`Guest.setCurrentCharacter(parameters)`、`Guest.onCharacterChange(listener)` 管理共享状态。更新外观会保留角色的根节点、网格、位置和运动状态。

## 换装模型

- `src/character-parameters.js` 的 `DRESS_SLOTS` 定义 hair、features、expression、outfit、shoes。每个字段接受 A、B、C 或空字符串。仅替换一件时使用 `Guest.setCurrentCharacter({...Guest.getCurrentCharacter(), shoes:"B"})`。
- `src/portraits.js` 生成发型、眉眼、鼻子和嘴型。五官依照头部隐式曲面取深度。头部件使用头关节矩阵。
- `src/garments.js` 生成服装、鞋和服饰细节。`src/wardrobe.js` 缓存各精度的基础网格，按当前素体比例变形，使用原骨架蒙皮，按穿着情况隐藏被覆盖的素体三角形。活动索引数量见 `body.geometry.drawRange.count`。用 `character.garments()` 取得当前已装配的网格。
- 贴合规则针对这三套模型。裙摆依据步幅和屈膝程度调整，没有通用布料物理模拟。
