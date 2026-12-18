# ABYSS SALVAGE INC. · 深渊打捞局

> 深海之下，活着回来才算赚到。

《深渊打捞局》是一款 **2D 俯视角深海打捞 Roguelite**。你驾驶一艘脆弱的打捞潜艇，在程序化生成的黑暗海底寻找沉船与遗迹，用声呐发现隐藏遗物，躲开深渊鮟鱇鱼，在氧气和船体耗尽前回到撤离点上浮；只有安全返航，战利品才会变成现金，用来升级潜艇、偿还公司债务，再挑战更深的海域。

- **在线游玩（GitHub Pages）**：<https://alunapp.cn/abyss-salvage-inc/>
- **源码仓库**：<https://github.com/unknownparticles/abyss-salvage-inc>
- **设计文档**：[《深渊打捞局》最终游戏设计文档（GDD）](./《深渊打捞局》最终游戏设计文档（GDD）.md)
- **规格与任务**：[`openspec/changes/add-playable-web-game/`](./openspec/changes/add-playable-web-game/)
- **验收记录**：[`docs/ACCEPTANCE.md`](./docs/ACCEPTANCE.md) · **开发日志**：[`docs/DEVLOG.md`](./docs/DEVLOG.md)

> 说明：GDD §5 原定 Godot 4；依据后续要求，本实现改为**零依赖静态 Web**（原生 ES Modules + Canvas 2D + Web Audio），以直接托管到 GitHub Pages。GDD 中锁定的玩法循环、数值、危险系统与验收标准保持不变。仓库账户配置了自定义域名 `alunapp.cn`，因此 `unknownparticles.github.io/abyss-salvage-inc/` 会自动跳转到上方的正式地址。

![ABYSS SALVAGE INC. 主菜单](./docs/screenshots/01-menu.png)

## 目录

- [玩法循环](#玩法循环)
- [本地运行](#本地运行)
- [操作方式](#操作方式)
- [玩法规则与数值](#玩法规则与数值)
- [存档与结算边界](#存档与结算边界)
- [截图与关键视觉瞬间](#截图与关键视觉瞬间)
- [技术架构](#技术架构)
- [OpenSpec 规格驱动流程](#openspec-规格驱动流程)
- [测试与验收](#测试与验收)
- [部署与发布](#部署与发布)
- [已知限制](#已知限制)

## 玩法循环

```text
主菜单 → 开始打捞（首局引导种子 / 后续随机种子）
      → 探索与声呐扫描 → 机械臂打捞入 8 格货舱
      → 躲避/甩开深渊鮟鱇鱼 → 管理氧气与船体
      → 回到绿色撤离点按 R 上浮（或氧气/船体归零失败）
      → 结算界面（安全返航才结算战利品）
      → 返回基地 / 装备库（升级氧气舱、声呐、机械臂，或偿还债务）
      → 再次下潜
```

- **首局引导**：固定种子 `20261218`，一次声呐即可发现出生点附近的初始物资；西侧沉船必有黄金怀表，北侧沉船必有沉船货箱/银质餐具/古代雕像/黑匣子，远端遗迹必有未知遗物，危险区藏有深海晶体和鮟鱇鱼。
- **后续随机**：每次新下潜使用新种子，生成 16–23 件战利品、18 块以上岩石与可复现的沉船/遗迹/危险区布局；每次生成都通过网格 BFS 连通性校验。
- **未知遗物保底**：连续 2 局未带回未知遗物后，下一局必定在遗迹区生成；成功带回后计数重置。
- **失败不清空进度**：氧气耗尽或船体损毁只损失本局未撤离战利品；永久现金、升级、图鉴与已清零债务全部保留，本局打捞过的物品种类仍会录入图鉴。

## 本地运行

游戏运行时**没有构建步骤、没有 npm 运行时依赖**，仓库根目录就是完整站点。

```bash
# 方式 A：仓库自带的零依赖 Node 静态服务器（Node 18+）
npm run serve            # http://127.0.0.1:4173
PORT=8080 npm run serve  # 自定义端口

# 方式 B：任意静态 HTTP 服务器也可以
python3 -m http.server 4173
```

> 请通过 HTTP 服务器访问（`http://127.0.0.1:4173/`），不要直接双击 `index.html`；浏览器会限制 `file://` 下的 ES Modules。

### 开发与测试依赖

只有运行自动化测试才需要安装开发依赖（`playwright-core`，驱动本机已安装的 Chrome/Chromium）：

```bash
npm install
npm test                 # 47 项 Node 逻辑与模拟测试
npm run test:e2e         # 6 个浏览器验收套件、30 个步骤，并刷新 docs/screenshots/
CHROME_PATH=/path/to/chrome npm run test:e2e   # 非标准安装位置时指定浏览器
```

`scripts/e2e.mjs` 会在 `127.0.0.1:4199` 自行启动零依赖静态服务器并驱动无头 Chrome；它不参与线上运行。

## 操作方式

### 键盘 + 鼠标

| 操作 | 按键 | 功能 |
| --- | --- | --- |
| 移动 | `W` `A` `S` `D` / 方向键 | 八方向驾驶，带轻微惯性与碰撞伤害 |
| 瞄准 | 鼠标移动 | 调整潜艇、探照灯与交互准星朝向 |
| 打捞 | 鼠标左键（或右下角“打捞”按钮） | 对已发现且在机械臂距离内的目标作业；按钮会自动选择最近可及目标 |
| 声呐 | `E` | 扫描当前范围（320 / 420 / 540px），揭示隐藏遗物与结构回波；也会惊动附近掠食者 |
| 推进器 | `Space` | 1.2 秒高速推进（360px/s），冷却 10 秒，生效期间额外耗氧 0.5/s |
| 探照灯 | `F` | 开关前向锥形探照灯（260px）；关灯后自身可见范围变小，鮟鱇鱼视觉发现距离从 260px 降到 135px |
| 返航 / 上浮 | `R` | 在撤离点外按下只点亮返航信标；进入绿色撤离圈（112px）后按下开始 1.8 秒上浮 |
| 暂停 | `Esc` / `P` | 暂停并冻结氧气、计时、冷却与全部 AI |
| 主菜单开始 | `Enter` | 未聚焦按钮时直接进入下潜 |

### 触屏

- 左侧虚拟摇杆：八方向移动。
- 右下按钮区：推进、探照灯、声呐、打捞、返航/上浮；按钮状态、冷却遮罩与键盘操作一致。
- 粗指针设备自动进入触屏模式；竖屏设备会显示“横屏游玩体验更佳”提示，但所有控件仍可操作。

## 玩法规则与数值

### 潜艇基准（GDD §3.1 / §3.4）

| 属性 | 初始值 | 升级 Lv.1 | 升级 Lv.2 |
| --- | --- | --- | --- |
| 移动速度 | 190 px/s（加速度 700，减速度 640） | — | — |
| 氧气 | 240 秒 | 300 秒（¥1,200） | 360 秒（¥3,000） |
| 船体 | 100 | — | — |
| 货舱 | 8 格 | — | — |
| 声呐范围 | 320 px | 420 px（¥1,000） | 540 px（¥2,500） |
| 探照灯范围 | 260 px | — | — |
| 推进器 | 360 px/s · 1.2 秒持续 · 10 秒冷却 | — | — |
| 机械臂距离 | 85 px | 120 px（¥1,500） | 160 px（¥3,000） |

初始现金 **¥1,000**，初始债务 **¥5,000**。装备库可选按 ¥500 分次偿还或一次还清；还清后显示“无债一身轻”，不强制、不影响升级购买。

### 10 种遗物（GDD §3.2）

| 物品 | 稀有度 | 售价 | 占格 | 常见区域 |
| --- | --- | --- | --- | --- |
| 废铁 | 普通 | ¥80 | 1 | 探索区 |
| 铜线圈 | 普通 | ¥120 | 1 | 探索区 |
| 旧工具箱 | 普通 | ¥180 | 1 | 沉船区 |
| 沉船货箱 | 优秀 | ¥350 | 2 | 沉船区 |
| 银质餐具 | 优秀 | ¥500 | 1 | 沉船区 |
| 黄金怀表 | 稀有 | ¥900 | 1 | 沉船区 |
| 古代雕像 | 稀有 | ¥1,400 | 2 | 沉船区 / 遗迹区 |
| 黑匣子 | 稀有 | ¥1,800 | 1 | 沉船区 |
| 深海晶体 | 史诗 | ¥3,000 | 1 | 危险区 / 遗迹区 |
| 未知遗物 | 传说 | ¥6,000 | 1 | 遗迹区 |

打捞耗时：普通/优秀/稀有 0.55 秒，史诗 0.72 秒，传说 0.95 秒。货舱按**占格**计算；`已用格 + 占格 > 8` 时拒绝并保留物品。打捞途中离开机械臂距离 12px 会取消并释放目标。

### 深渊鮟鱇鱼（GDD §3.3）

- 每局 1 只，五态 FSM：`patrol → suspicious → chase → search → return`。
- 视觉感知：开灯 260px / 关灯 135px / 近身 62px；岩石、残骸与遗迹结构可遮挡视线。
- 噪声：声呐（扫描范围 + 200px）、推进器（300px）、普通打捞（170px）、传说打捞（300px）都会把它引向声源；视野外噪声通常只触发调查/搜索，不会直接追逐。
- 追逐速度 155px/s（低于玩家 190px/s 与推进 360px/s）；接触伤害 25，之后双方各有约 1.35 秒的无敌/咬合恢复。
- 连续 5 秒无法感知玩家即判定“甩开”，在最后目击点搜索约 4.5 秒后返回巡逻。关灯 + 推进 + 利用遮挡是标准逃脱手段。
- HUD 以 `?`（警戒，琥珀）、`!`（追逐，红）、`…`（搜索，灰白）及诱饵颜色给出预警；追逐时叠加上浮前的红色屏幕边缘、警报横幅与音乐紧张层。

### 撤离与失败

| 结果 | 触发条件 | 战利品 | 现金 | 升级 / 图鉴 |
| --- | --- | --- | --- | --- |
| 安全返航 | 在撤离圈内按 `R` 并完成 1.8 秒上浮 | 全部保留并出售 | 正常结算 | 保留 |
| 船体损毁 | 船体降到 0（撞击或撕咬） | 本局遗失 | 不增加 | 保留；本局已打捞种类仍录入图鉴 |
| 氧气耗尽 | 氧气降到 0 | 本局遗失 | 不增加 | 保留；本局已打捞种类仍录入图鉴 |
| 放弃下潜 | 暂停菜单二次确认放弃 | 丢弃，不结算 | 不增加 | 保留 |

## 存档与结算边界

- 浏览器本地存档键：`localStorage["abyss_salvage_save_v1"]`；存档版本 `version: 1`。
- 保存内容：现金、债务、债务清零标记、三项升级等级、图鉴已发现列表与带回次数、下潜/成功/失败次数、最佳单次收获、累计收益、未知遗物保底计数、首局完成标记、生涯统计、设置（语言、音效、配乐、镜头震动）。
- **单局与永久资产严格分离**：下潜中的货舱只存在于模拟实例；安全撤离到达结果界面后，点击“返回基地 / 再次下潜 / 前往装备库”才把本局估值写入永久现金，且结算幂等。
- 如果玩家在**结果界面**直接关闭/刷新页面，会在 `pagehide`/`beforeunload` 时自动完成一次结算；如果还在**下潜途中**刷新，本局临时战利品直接丢弃，不会提前计入现金。
- 读取到损坏存档时回退默认状态，并把损坏原文备份到 `abyss_salvage_save_v1_corrupt_backup`；`localStorage` 被禁用时降级为内存存档并提示。
- 设置中的“重置存档”需二次确认，恢复初始状态并清空旧进度；进行中的下潜会被直接丢弃、不结算。

## 截图与关键视觉瞬间

| 主菜单 | 下潜开始与教学 |
| --- | --- |
| ![主菜单](./docs/screenshots/01-menu.png) | ![下潜开始](./docs/screenshots/02-dive-start.png) |

| 声呐扫描（沉船区） | 发现未知遗物 |
| --- | --- |
| ![声呐扫描](./docs/screenshots/08-wreck-sonar.png) | ![未知遗物](./docs/screenshots/09-relic.png) |

| 关灯潜行 | 深渊追逐 |
| --- | --- |
| ![关灯](./docs/screenshots/10-lights-off.png) | ![追逐](./docs/screenshots/11-anglerfish-chase.png) |

| 安全返航结算 | 装备库 |
| --- | --- |
| ![安全返航](./docs/screenshots/04-result-success.png) | ![装备库](./docs/screenshots/06-upgrades.png) |

更多截图（失败结算、图鉴、设置、暂停、触屏横竖屏、公网页面）见 [`docs/screenshots/`](./docs/screenshots/)。

## 技术架构

```text
.
├── index.html                  # 主菜单 / 下潜 HUD / 暂停 / 结果 / 模态 / 启动画面的静态语义结构
├── styles/main.css             # 深海工业控制台 UI、响应式与触屏布局
├── src/
│   ├── main.js                 # GameApp：状态机、输入、HUD、事件接线、面板、结算与存档
│   ├── core/
│   │   ├── config.js           # GDD 数值常量、世界尺寸、颜色
│   │   ├── rng.js              # 种子哈希与 mulberry32 PRNG
│   │   ├── items.js            # 10 种遗物与中英文名称/描述/权重
│   │   ├── upgrades.js         # 三项升级、属性聚合、可选债务偿还
│   │   ├── save.js             # 默认存档、规范化、损坏备份、无存储降级
│   │   ├── i18n.js             # 简体中文 / English 词典与插值
│   │   └── audio.js            # Web Audio 程序化氛围音乐、紧张层与全部 SFX
│   ├── game/
│   │   ├── mapgen.js           # 模板 + 种子生成、区域、战利品、BFS 连通性校验
│   │   ├── dive.js             # 纯逻辑 DiveSim：操控、声呐、打捞、氧气/船体、AI、撤离、事件队列
│   │   ├── art.js              # 程序化静态海床/沉船/遗迹/礁石/平台与物品矢量绘制
│   │   └── renderer.js         # 相机、光照遮罩、探照灯、声呐波纹、粒子、准星与后期
│   └── ui/
│       ├── icons.js            # 内联 SVG 图标与物品图
│       └── menuScene.js        # 系泊潜艇、深海平台、龙门吊、海藻/鱼群/光束动画
├── scripts/
│   ├── serve.mjs               # 零依赖静态文件服务器（防路径穿越）
│   └── e2e.mjs                 # Playwright 浏览器验收（桌面 / 失败 / 触屏 / 视觉 / 网络）
├── tests/                      # Node 内置测试运行器：core / mapgen / dive（47 项）
├── docs/                       # 开发日志、验收记录、22 张走查截图
├── openspec/                   # OpenSpec 配置与 add-playable-web-game 规格、设计、任务
├── package.json                # 仅开发脚本与 playwright-core 开发依赖
└── README.md
```

**核心设计**

- **逻辑与表现解耦**：`DiveSim` 不依赖 DOM、Canvas 或 Audio，只通过 `update(dt, input)` 推进并通过 `drainEvents()` 输出事件；`GameApp` 负责消费事件触发音效、警报、震动与教学；`DiveRenderer` 只读模拟状态。因此同一套规则可在 Node 中逐帧测试，也能在浏览器中通过调试钩子定位与验收。
- **静态层 + 动态层**：2048×1280 的海床、沉船、遗迹、岩石与装饰在开局预渲染到离屏画布；每帧只重绘动态对象。黑暗遮罩用离屏 `destination-out` 挖出环境光、三层柔边探照灯、遗物、撤离点、声呐目标与诱饵，再叠加 `lighter` 光效。
- **响应式视口**：相机按 `clamp(min(cssW/1180, cssH/650), 0.5, 2.2)` 缩放并平滑跟随；DPR 上限 2；桌面 1280×720 看到约 1180×650 世界区域。超宽、横屏手机与竖屏 390px 均有专门布局。
- **程序化音频**：`AudioContext` 在首次用户手势后创建；默认总线 `master → musicBus/sfxBus`；无任何音频文件或外部请求。
- **零运行时依赖**：线上不加载 `node_modules` 中的任何代码；`npm install` 仅用于 `npm run test:e2e`。

## OpenSpec 规格驱动流程

本项目从前期开始采用 [OpenSpec](https://github.com/Fission-AI/OpenSpec) 规格驱动：

- 配置：`openspec/config.yaml`（`spec-driven`，中文产物，保留 `SHALL/MUST` 结构）。
- 当前变更：`add-playable-web-game`，包含 4 个产物与 8 项能力规格：
  - `proposal.md`、`design.md`、`tasks.md`（41 项任务，已全部完成）
  - `specs/dive-generation/`、`specs/submarine-and-salvage/`、`specs/survival-and-extraction/`、`specs/anglerfish-ai/`、`specs/company-progression/`、`specs/game-flow-and-ui/`、`specs/presentation-and-audio/`、`specs/static-web-delivery/`

```bash
npx -y @fission-ai/openspec@2.4.1 status --change add-playable-web-game
npx -y @fission-ai/openspec@2.4.1 validate add-playable-web-game --strict
```

实现阶段按 `tasks.md` 推进并回勾任务；变更尚未归档，待审阅确认后再通过 `openspec archive add-playable-web-game` 合并主规格。

## 测试与验收

| 验证层 | 命令 | 最新结果 |
| --- | --- | --- |
| 逻辑与模拟 | `npm test` | ✅ 47 / 47 通过（数据/升级/存档/i18n、地图生成与连通性、完整 DiveSim 与 AI 状态机） |
| 浏览器端到端 | `npm run test:e2e` | ✅ 6 套件 / 30 步骤通过：桌面完整循环、失败/放弃/自动结算/债务/重置/存储降级、触屏横屏与竖屏、视觉走查、网络完整性 |
| 资源与隐私 | 同上（网络监听） | ✅ 224 个请求全部同源；外部请求 0；失败请求 0；无字体/音频文件请求 |
| 规格校验 | `npx -y @fission-ai/openspec@2.4.1 validate add-playable-web-game --strict` | ✅ 通过 |
| 语法检查 | `node --check src/main.js src/game/renderer.js scripts/e2e.mjs ...` | ✅ 通过 |
| 公网发布 | GitHub Pages + 外部浏览器渲染检查 | ✅ `https://alunapp.cn/abyss-salvage-inc/` 返回 200，外部渲染确认主菜单；见下节 |

GDD §7.2 的 12 项开发验收逐项证据见 [`docs/ACCEPTANCE.md`](./docs/ACCEPTANCE.md)。开发过程（每阶段完成内容、修改文件、验证方式、遗留问题）见 [`docs/DEVLOG.md`](./docs/DEVLOG.md)。

## 部署与发布

- **发布源**：GitHub 仓库 `main` 分支根目录（`build_type: legacy`，无构建步骤、无 Actions 产物）。
- **推送即部署**：任何推送到 `main` 的提交会被 GitHub Pages 自动构建；本项目最新构建状态可通过 `gh api repos/unknownparticles/abyss-salvage-inc/pages` 查看。
- **正式地址**：<https://alunapp.cn/abyss-salvage-inc/>（账户的用户站点配置了自定义域名 `alunapp.cn` 并强制 HTTPS；`unknownparticles.github.io/abyss-salvage-inc/` 会 301 跳转到这里）。
- **相对路径**：`index.html` 使用 `./styles/main.css` 与 `./src/main.js`，所有模块导入均为相对路径，页面内不发起任何根路径绝对请求，因此在 `/<repo>/` 子路径与本地根路径下都能运行。
- **公网验证**：
  - `r.jina.ai` 外部抓取 `http://alunapp.cn/abyss-salvage-inc/`：返回 200，最终 URL 为 `https://alunapp.cn/abyss-salvage-inc/`，标题 `ABYSS SALVAGE INC. · 深渊打捞局`；抓取 `/src/main.js` 返回 `application/javascript`。
  - Microlink 外部无头浏览器渲染并截图：成功加载主菜单（保存为 [`docs/screenshots/21-public-page.png`](./docs/screenshots/21-public-page.png)）。
  - 说明：开发机所在网络通过 TUN 代理访问外网，无法直连 `alunapp.cn` 的自定义域名，因此公网浏览器验证改由上述外部渲染/抓取服务完成；本地 Playwright 验收在同源的零依赖静态服务器上完成，两者使用同一份静态产物。

## 已知限制

- 本次范围严格限定在 GDD 的 P0 + 关键 P1；GDD P2（多人、多潜艇、多海域、复杂剧情、船员、动态市场、复杂物理、科技树、实时 AI 对话、复杂生态）与随机事件、保险、主动战斗均未实现。
- 不是 PWA：未注册 Service Worker，不能安装到桌面或离线启动；但页面加载完成后运行时不依赖外部网络。
- 鮟鱇鱼使用直线追逐 + 碰撞推出而非寻路，玩家可能利用大型障碍物卡住它；这是可接受的逃脱技巧。
- 结果页关闭标签页时的自动结算依赖 `pagehide`/`beforeunload`；在极少数不触发这些事件的强制终止场景下，待结算收益可能不会入账。
- 仅提供简体中文与 English；触屏竖屏可玩但推荐横屏；键盘焦点会保留在最后点击的按钮上，按 Space/Enter 会激活该按钮而非全局游戏动作。

## 许可与致谢

- 设计依据：仓库内的《深渊打捞局》最终游戏设计文档（GDD）。
- 实现与文档：由 AI 编程助手在 OpenCode 中按 OpenSpec 规格驱动流程完成；所有图形、音效与音乐均由代码程序化生成，无外部素材依赖。
