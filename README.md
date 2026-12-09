# Guest

直接双击本目录的 **index.html**，即可在支持 WebGL 2 的桌面浏览器中进入草地。不需要安装依赖、执行命令或启动服务器。

WASD / 方向键移动，按住 Shift 奔跑。触屏布局使用左侧摇杆和右侧奔跑按钮。

## 角色工作台

双击 `character/index.html` 打开独立捏人页面；发布后对应 `/character/` 路径。

- 拖动旋转人物，滚轮或双指缩放；可切换全身、面部取景和正面视角。
- 调整体态、脸型、肤色、头发、五官和服装，预览站立、行走、奔跑。
- 「保存角色」下载 `guest-character.json`；「载入参数」继续编辑之前保存的角色。
- 「在草地预览」把当前参数通过网址片段交给草地页，在世界中生成相同人物。

两页共用 `src/character-parameters.js`（参数约束与序列化）和 `src/character.js`（模型与动画）。模型接口是 `Guest.createCharacter(scene, parameters)`，实例可通过 `setParameters(parameters)` 更新；根节点脚底为本地 Y=0。

角色文件格式为 `{ "schema": "guest.character", "version": 1, "appearance": { ... } }`。参数经过白名单和范围约束，只描述外观。保存、载入和页面间传递均在前端完成，不使用数据库或账户。

## 文件

- `index.html`：网页入口，按顺序加载本地脚本。
- `src/`：可直接修改的 JavaScript 和 CSS。修改后刷新网页即可生效。
- `character/`：角色工作台的入口、界面样式与预览控制，不加载世界地图。
- `vendor/three.min.js`：随项目提供的 Three.js 0.180.0 浏览器脚本，包含几何合并工具。
- `vendor/LICENSE.three.txt`：Three.js 的 MIT 许可证。

请保持这些文件的相对位置。全部资源在本地，运行时没有 CDN、数据库或后端请求。

源码仍按 main、renderer、world、character、camera、movement、input、art、config 划分。各文件通过 `window.Guest` 共享必要函数，并用独立作用域避免变量冲突；不使用需要服务器加载的 ES modules。

美术采用圆润实体、短肢大头比例和哑光自然色板。主要参数在 `src/config.js`，共享几何与材质在 `src/art.js`。

将来发布到 Cloudflare 时，直接提供 `index.html`、`src/` 和 `vendor/` 即可；不需要构建步骤。后续若增加后端，再单独使用 Workers。
