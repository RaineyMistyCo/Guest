# Guest

双击 `index.html` 进入草地。WASD 或方向键移动，按住 Shift 奔跑。触屏使用左侧摇杆和右侧奔跑按钮。需要支持 WebGL 2 的浏览器，无需安装依赖或运行服务器。

## 素体工作台

从主世界右上角「角色造型」进入，或双击 `character/index.html`。默认采用无五官的黏土素体。拖动旋转，滚轮或双指缩放。使用「全身」「头部」「三视图」查看比例，或单独查看正面、侧面和背面。「关节」显示 17 个关节及其连线，可配合站立、行走、奔跑预览。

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

这一阶段仅提供基础素体。发型、五官表情、服装、鞋子及衣物贴合算法尚未实现。
