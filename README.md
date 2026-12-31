# Guest

[Guest 首页](./index.html) 是自己的岛，右下角进入独立的[建造室](./build/index.html)。可直接用支持 WebGL 2 的浏览器打开，无需安装依赖。右上角菜单可管理岛上作品、复位视角、切换海面动效或返回 Hall。

## 造第一件作品

想照着代码学，进建造室点「作品集 → 看代码」。可以同时展开几份范例对照，当前草稿会保留。展开后点「打开」就能在代码页试改。先看「木板接长」和「门前台阶」，再看「门窗自动排列」「双坡瓦顶」，最后看「杏子小屋」如何把它们组合起来。

想看木板怎么自动裁切，可以从「作品集」打开新版「杏子小屋」，在场景顶部切换「框架」「铺板」「成品」。改地板的宽度，观察窗洞和屋檐下的裁口。已有草稿会保留原做法。要从零试一次，打开「分格木框」再点「填充」。[填充示例与参数](./build/LANGUAGE.md#在框架内逐块铺板)

1. 打开建造室，先试试「杏子小屋」。选小屋改板色、宽度或升高，窗距和瓦片数量会跟着变化。打开「气泡」，悬停看参数，点开编辑。切到「代码」从「单独看」选屋架、坡板或其他部件。[空间关系示例](./build/LANGUAGE.md#让空间关系决定尺寸)
2. 在「作品集」里打开「空白作品」可以从零开始。添加木板和苹果，选中苹果，点「操作」，以木板为基准选「上」。如果想让苹果自由落下，贴合前取消「固定连接」。
3. 勾选作品结构中的零件，点「组合成函数」，命名并选出想调整的参数。点「保存」存入本机作品集。「插入」可以在另一个作品中调用这份设计。
4. 「放到岛上」进入摆放预览。点击草地选位置，旋转、缩放后确认。点岛上的作品或菜单里的「岛上作品」可以移动、收起或编辑副本。编辑后回到岛上再选原位更新或另摆一份。

建造室草稿、作品集和岛上已确认的副本分别保存在当前浏览器的本地存储里。清除站点数据会丢失这些内容。通过作品集导出、导入 `.guest.json` 分享或备份单件作品。不同设备尚不共用岛屿。建议持续使用同一网址，本地文件和网站的存储可能相互独立。

[角色工作台](./character/index.html) 独立保留，可直接打开本地文件换装和调整体型。三维预览需要支持 WebGL 2 的浏览器。

[v1 语言手册](./build/LANGUAGE.md) 收录当前可运行的写法。下一版的[空间声明式语言规范](./GENERATIVE-DESIGN.md) 从[四条建造原则](./GENERATIVE-DESIGN.md#principles)出发，用[杏子小屋](./GENERATIVE-DESIGN.md#s1)说明[在、沿、铺](./GENERATIVE-DESIGN.md#s4)和[门窗布置](./GENERATIVE-DESIGN.md#s7)，并规定[直接编辑](./GENERATIVE-DESIGN.md#s10)与[验收要求](./GENERATIVE-DESIGN.md#s12)。新设计尚未实装。

运行 `node tests/build.cjs` 检查语言、示例、几何和土地。可选浏览器测试 `node tests/studio.cjs` 需要本机可用的 Playwright 和 Chromium，或设置 `EDGE_PATH` 指向 Edge 可执行文件。测试使用独立浏览器上下文，不写入个人作品集。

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


所有脚本以普通浏览器脚本顺序加载，依赖随项目提供的 Three.js（许可证见 `vendor/LICENSE.three.txt`）。部署时请包含 `index.html`、`src/`、`character/` 和 `vendor/`。

- `body-surface.js` 使用设计图坐标建立横截面，融合头、耳、颈、躯干、手臂、拇指、腿和足部的隐式曲面。Surface Nets 生成连续网格，首次创建后缓存模板。工作台使用完整精度，创建轻量角色时可传入第三个参数 `{worldView:true}` 使用远景网格。两者共用形体参数和关节，各自的顶点顺序稳定，跨精度不能直接复用顶点索引。
- `character.js` 在固定顶点顺序上调整身材比例。模型面向本地 +Z，站姿脚底位于 Y=0。通过关节层级、逆绑定矩阵和顶点权重进行 CPU 蒙皮。
- 关节中轴为 Hips → Spine → Chest → Neck → Head。左右手臂分别由 Chest 连接 Shoulder → Elbow → Wrist，左右腿由 Hips 连接 Hip → Knee → Foot。左右以角色自身为准，名称前缀为 Left 或 Right。关节连接参考 SVG，位置按 PNG 的站姿调整。
- `Guest.createCharacter(scene, parameters)` 返回的对象提供 `root`、`body`、`joints`、`setParameters()`、`getParameters()`、`getMetrics()`、`update()` 和 `dispose()`。调用 `getRestPositions()` 可取得当前体型静止姿态下的局部顶点副本。对应三角形索引在 `body.geometry.index`，实时变形后的顶点在 `body.geometry.attributes.position`。计算世界坐标时需应用 `body.matrixWorld`。
- `Guest.getCurrentCharacter()`、`Guest.setCurrentCharacter(parameters)`、`Guest.onCharacterChange(listener)` 管理共享状态。更新外观会保留角色的根节点、网格、位置和运动状态。
