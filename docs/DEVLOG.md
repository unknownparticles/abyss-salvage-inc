# 开发日志 · ABYSS SALVAGE INC.

> 按 GDD 要求，每个阶段记录：**完成了什么、修改了哪些文件、如何验证、仍然存在什么问题**。  
> 分支：`main`；规格变更：`openspec/changes/add-playable-web-game`。

## 阶段总览

| 阶段 | 提交（示例） | 结果 |
| --- | --- | --- |
| 0. 仓库与 OpenSpec 规格基线 | `2084de0` `a98e225` `3ee4e28` | ✅ 仓库、静态骨架、GitHub Pages、OpenSpec 4 产物 + 8 份规格 |
| 1. 核心数据层 | `3a21f41` | ✅ 数值、物品、升级、存档、双语文案；10 项测试 |
| 2. 地图生成与纯逻辑模拟 | `9c19728` | ✅ 引导/随机地图、BFS 连通校验、完整 DiveSim、鮟鱇鱼 FSM；累计 47 项测试 |
| 3. 渲染、音频与界面接线 | `dbb1dca` `54805a0` | ✅ 主菜单场景、控制台 UI、光照/声呐/追逐视觉、Web Audio、HUD/触屏/结算/面板 |
| 4. 浏览器验收与视觉走查 | `01e421e` | ✅ 6 套件 30 步 E2E、22 张截图、修复走查问题 |
| 5. 文档、规格勾选与发布 | `docs: 完成 README…`（最终提交见 `git log -1`） | ✅ README、DEVLOG、ACCEPTANCE、任务 41/41、Pages 公网验证 |

---

## 阶段 0 · 仓库初始化与 OpenSpec 规格基线

**完成了什么**

1. 在 `ABYSS SALVAGE INC./` 初始化 git 仓库（`main`），提交 GDD 原文。
2. 依据用户调整，将技术栈从 GDD 的 Godot 4 改为**零依赖静态 Web**（HTML/CSS/Canvas 2D/Web Audio/ES Modules），目标托管 GitHub Pages；GDD 玩法、数值与验收不变。
3. 建立零依赖静态服务器 `scripts/serve.mjs`、`package.json` 脚本与 `index.html` 最小可运行页；创建 GitHub 公开仓库 `unknownparticles/abyss-salvage-inc` 并启用 Pages（`main` 根目录）。
4. 引入 OpenSpec 2.4.1：`openspec init . --tools opencode --language zh-CN`，生成 `openspec/config.yaml` 与项目技能；编写变更 `add-playable-web-game`：
   - `proposal.md`、`design.md`、`tasks.md`（7 组 41 项任务）
   - 8 份能力规格（`dive-generation`、`submarine-and-salvage`、`survival-and-extraction`、`anglerfish-ai`、`company-progression`、`game-flow-and-ui`、`presentation-and-audio`、`static-web-delivery`）

**修改的文件**

- `《深渊打捞局》最终游戏设计文档（GDD）.md`（原文导入）
- `.gitignore`、`package.json`、`package-lock.json`、`scripts/serve.mjs`、`index.html`、`styles/main.css`、`src/main.js`（初始版）
- `openspec/config.yaml`、`openspec/changes/add-playable-web-game/**`、`.agents/skills/**`

**如何验证**

- `openspec validate add-playable-web-game --strict` → `Change 'add-playable-web-game' is valid`
- `openspec status --change add-playable-web-game` → `4/4 artifacts complete`
- 本地 `npm run serve` + Playwright 打开 `http://127.0.0.1:4173/` → 标题与启动状态正常、控制台零错误
- `gh api repos/unknownparticles/abyss-salvage-inc/pages` → `source: main /`，构建 `built`

**仍然存在的问题**

- 此时页面仅为启动占位页，尚无游戏玩法；规格任务中 14 项前置任务已勾选、27 项待实现。
- 发现账户的用户站点设置了自定义域名 `alunapp.cn`，项目站点会被重定向到 `https://alunapp.cn/abyss-salvage-inc/`；开发机 TUN 网络无法直连该域名，需要后续用外部渲染服务验证公网，并在文档中写明正式地址。

---

## 阶段 1 · 核心数据层

**完成了什么**

1. `config.js`：集中定义 GDD 数值（速度 190/推进 360、氧气 240、船体 100、货舱 8、声呐 320、探照灯 260、推进 1.2s/冷却 10s、机械臂 85、鮟鱇鱼 260/135/155/25/5s、初始现金 1000/债务 5000、引导种子 20261218）及数学工具。
2. `items.js`：10 种遗物的稀有度/售价/占格/权重/中英文名称与描述/区域线索，货舱占格与价值计算。
3. `upgrades.js`：氧气舱 240→300→360（¥1,200/¥3,000）、声呐 320→420→540（¥1,000/¥2,500）、机械臂 85→120→160（¥1,500/¥3,000）；`getSubStats` 聚合、购买校验、可选债务分次/一次偿还。
4. `save.js`：默认存档、`normalizeSave` 规范化、损坏存档备份键、`localStorage` 不可用时的内存降级、重置。
5. `rng.js`：字符串/数字种子哈希 + `mulberry32` 可复现随机流。
6. `i18n.js`：中英双语词典与插值；`icons.js`：全部 UI 图标与 10 种物品的内联 SVG 图。

**修改的文件**

- `src/core/config.js`、`rng.js`、`items.js`、`upgrades.js`、`save.js`、`i18n.js`（后续阶段扩充词条）
- `src/ui/icons.js`
- `tests/core.test.js`、`openspec/changes/add-playable-web-game/tasks.md`

**如何验证**

- `node --test tests/core.test.js` → 10 / 10 通过：
  - 10 件遗物数值与 GDD 完全一致；升级表与购买逻辑；债务分次/一次还清与余额不足；
  - 默认值、损坏数据规范化、读写/损坏备份/重置/无存储回退；RNG 可复现；中英键集合一致与切换。
- 过程中修正：债务偿还最初允许“不足 ¥500 的任意部分支付”，与“每次偿还 ¥500”规格不符，已改为必须足额；测试初稿中把一个 6 格组合误写为 5，已按实际规则更正。

**仍然存在的问题**

- 数据层就绪但尚未被任何游戏循环或界面消费；`getSubStats` 最初漏掉 `invulnTime`，在阶段 2 测试中被发现并补齐。
- 此时无音频、无地图、无模拟。

---

## 阶段 2 · 地图生成、纯逻辑模拟与鮟鱇鱼 AI

**完成了什么**

1. `mapgen.js`
   - 64×40×32px（2048×1280）单张连续地图；模板 + 种子抖动；双沉船、遗迹（刻纹平台/石柱/祭坛）、危险区（热泉/骸骨）、撤离平台、岩石与 148+ 装饰物。
   - 引导种子 `20261218`：固定布局与 17 件战利品，覆盖全部 10 种遗物；后续随机航线按权重生成 16–23 件战利品。
   - 未知遗物保底：引导必出，随机 45% 概率或保底计数 ≥2 必出；每局最多 1 件且仅位于遗迹区。
   - 16px 网格 BFS 连通性校验：障碍膨胀（潜艇半径 + 余量）、检查出生点/撤离区/所有战利品机械臂可达/全部巡逻点；失败自动重试 12 次。
2. `dive.js`（纯模拟，无 DOM/Canvas/Audio）
   - 输入向量归一化、加速度/减速度惯性模型、推进器（360px/s，1.2s，10s 冷却，额外 0.5/s 耗氧）、速度回落。
   - 探照灯锥形 + 邻近发现 + 遮挡；声呐扫描（1.4s 冷却、8s 揭示、结构接触 ping、噪声惊动）；机械臂打捞（0.55/0.72/0.95s、预留与取消、占格校验）；碰撞推出与 1–18 点伤害（0.35s 冷却）。
   - 氧气/船体阈值预警与失败；返航请求、撤离圈判断、1.8s 上浮冻结；结果结构（outcome/reason/cargo/payout/stats/discovered）。
   - 事件队列（`sonar`、`item_discovered`、`legendary_appeared`、`salvage_*`、`collision`、`damage`、`creature_*`、`oxygen_*`、`hull_*`、`extract_*`、`extracted`、`fail` 等）与视觉特效状态（波纹/环/粒子/气泡/飘字/结构 ping）。
   - 鮟鱇鱼五态 FSM：巡逻/警戒/追逐/搜索/返回；开灯 260 / 关灯 135 / 近身 62 感知 + 线段遮挡；统一 `emitNoise`；0.55s 预警；155px/s 追逐；接触 25 伤害 + 双方 1.35s 冷却；5 秒丢失 → 4.5 秒搜索 → 返回巡逻。
3. 单元/模拟测试：`tests/mapgen.test.js`、`tests/dive.test.js`。

**修改的文件**

- `src/game/mapgen.js`、`src/game/dive.js`、`src/core/upgrades.js`（补 `invulnTime`）
- `tests/mapgen.test.js`、`tests/dive.test.js`、`tests/core.test.js`（小修正）

**如何验证**

- `npm test` → **47 / 47 通过**：
  - core 10 项；mapgen 11 项（标准尺寸、引导内容覆盖 10 种遗物、40 个随机种子全部连通且边界/净空合法、同种子可复现、不同种子有差异、封闭战利品被 BFS 判不可达）；dive 26 项（声呐/发现/打捞/容量/升级/推进/碰撞/氧气/鮟鱇鱼全循环/咬伤/噪声/撤离/失败/预警）。
- 测试驱动修正的真实缺陷：
  1. **事件负载覆盖事件类型**：`emit('salvage_done', { type: item.type })` 会让 `event.type` 变成物品 id；统一改名为 `itemType`，规格 3.7 记录。
  2. **推进器速度未被限制在 360**：加速每帧增加 24px/s，而超速衰减仅 15.7px/s，导致 1 秒后速度达到 742px/s；改为推进期间硬性钳制 360、结束后按 1100px/s² 回落。
  3. **`invulnTime` 缺失**：`getSubStats` 未返回无敌时长，导致撕咬后 `invuln` 为 `undefined`；补齐并加测试。
  4. 随机图稀有度权重池耗尽导致 `pickUnused` 崩溃；简化为按权重独立抽取并限制每局未知遗物唯一。
  5. 碰撞/朝向测试中的位置设置与真实物理不一致处按实际手感修正测试而非放宽规则。

**仍然存在的问题**

- 没有渲染器和界面，无法在浏览器中游玩；事件与特效数据仅被测试消费。
- 鮟鱇鱼未使用寻路（直线追逐 + 推出），复杂岩石旁可能被暂时卡住，设计上接受该取舍。

---

## 阶段 3 · 渲染、音频与界面接线

**完成了什么**

1. `src/game/art.js`：静态海床与物件程序化绘制（渐变海床、等深线/淤泥、热泉与骸骨、遗迹平台与符文石柱、沉船、不同材质礁石、水草珊瑚、撤离平台、10 种物品矢量绘制）。
2. `src/game/renderer.js`：相机（缩放/平滑/前瞻/边界夹取）、离屏黑暗遮罩（三层柔边探照灯、环境光、已知遗物、声呐接触、诱饵、撤离点、热泉）、`lighter` 光效层（光束、声呐多环与刻度、传说射线、鮟鱇鱼诱饵、粒子/气泡/漂游浮游生物）、打捞机械臂/进度环/爪、受伤烟雾/无敌闪烁、接触框与状态图标、飘字、世界标签、后期暗角/告警边缘、准星与拖尾。
3. `src/ui/menuScene.js`：主菜单 Canvas 场景（系泊 SS 渡鸦-07、龙门吊/吊具/缆绳、钢制平台、鱼群、光束、海藻、气泡、Marine snow、可读性渐变）。
4. `src/core/audio.js`：Web Audio 程序化音频——低频氛围 Pad、海浪噪声、紧张层（失谐低频 + 心跳脉冲）、菜单声呐回响；30+ 游戏音效（声呐、打捞音阶、传说和弦、拒绝、推进、开关灯、碰撞、撕咬、警戒/追逐/丢失、预警、返航、上浮、失败、升级、还债等）。
5. `index.html` + `styles/main.css` + `src/main.js`：完整主菜单、下潜 HUD、教学面板、警报优先级、动作按钮与冷却遮罩、虚拟摇杆、暂停、结果页（成功/失败）、装备库（升级+债务）、图鉴、设置（语言/音效/配乐/镜头震动/重置）、帮助、toast、语言即时切换、响应式与触屏布局。
6. 结算与存档：结果按钮先幂等结算再跳转；`pagehide/beforeunload` 在结果页自动结算；下潜途中刷新不结算；首局完成标记；图鉴/统计/保底更新；无存储降级。

**修改的文件**

- `src/game/art.js`、`src/game/renderer.js`、`src/ui/menuScene.js`、`src/ui/icons.js`（前阶段已建，阶段内定稿）
- `src/core/audio.js`、`src/core/i18n.js`（新增 HUD/教学/结算/面板/触屏词条）
- `index.html`、`styles/main.css`、`src/main.js`（从占位页重写为完整应用）

**如何验证**

- 语法：`node --check` 全部源码通过。
- Playwright 手动走查与脚本化检查：
  - 主菜单 → 下潜：无控制台错误；首局 `seed=20261218`、`audioReady=true`；
  - 键盘 `D` 移动 → 声呐揭示 → 鼠标左键打捞废铁入舱（HUD ¥80、1/8）→ 暂停冻结 → 回到撤离点 `R` → 1.8s + 0.95s 后结果页显示安全返航、+¥80、现金 ¥1,000→¥1,080 → 回基地入账 → 买声呐（¥1,080→¥80）→ 刷新后保留 → 第二局随机种子且声呐 420px；
  - 失败流程（氧气耗尽）：信号丢失、遗失黄金怀表、+¥0、现金不变、图鉴仍记录、再次下潜为随机局；
  - 首局放弃两次确认、结果页直接刷新自动结算、下潜中刷新不结算、债务分次/一次还清、重置存档、本地存储被禁用降级；
  - 触屏虚拟摇杆（CDP 触摸拖拽）与按钮、横屏 844×390 与竖屏 390×844。
- 走查发现并修复的问题：
  1. **渲染器中 `t` 变量遮蔽翻译函数**：`_drawCrisp(ctx, sim, t, mouse)` 的时间参数 `t` 遮蔽了 i18n 的 `t()`，导致每帧 `t is not a function`；翻译导入改名 `tr` 后修复。
  2. **设置面板缺词条**：`settings.shake/shakeDesc` 键名与实现使用的 `settings.screenShake/screenShakeDesc` 不一致，界面露出原始键名；补齐双语并加脚本扫描全部静态/动态键。
  3. **引导首步提示被“已抵达撤离点”覆盖**：提示优先级调整为先教学、再到达提示；同时随机局空货舱在撤离点不再催促上浮（显示默认提示）。
  4. **提示条/教学文案未区分触屏**：触屏新增“拖动左下角摇杆驾驶潜艇”“点击右下角「打捞」”词条并按 `touchMode` 选择。
  5. **Toast 遮挡面板按钮**：toast 改到底部居中，并在从结果页进入装备库时不再弹“已返回基地”，避免盖住关闭/购买按钮。
  6. **横屏手机主菜单超高**：844×390 触发单列布局导致开始按钮在首屏外；增加“短横屏两列控制台”覆盖，开始按钮回到视口内；触屏结算页同样改为紧凑两列，三个按钮在 390px 高度内可见。
  7. **主菜单标题与潜艇尾翼轻微重叠、船只铭牌压住艇身**：标题略缩、铭牌移至平台左前侧。
  8. **`vital-head` 继承大写样式**：把氧气“238s”显示成“238S”，单独取消数字的大小写转换。
- 阶段内多次截图走查（主菜单、下潜开始、声呐、遗迹、追逐、关灯、结算、装备库、图鉴、设置、帮助、暂停、债务清零、英文设置、横竖屏菜单/下潜），结论：三个关键视觉瞬间（声呐、传说遗物、深渊追逐）与关灯效果清晰可辨。

**仍然存在的问题**

- 尚未把这些手工浏览器检查固化为可重复的自动化脚本；截图命名、部分测试时序仍需整理。
- 走查均为开发者/模型视角，未做真实玩家试玩；单局时长与难度曲线仍待真实反馈调优。

---

## 阶段 4 · 浏览器自动化验收与视觉定稿

**完成了什么**

1. 新建 `scripts/e2e.mjs`：进程内启动零依赖静态服务器，使用 `playwright-core` 驱动本机 Chrome，执行 6 个套件、30 个步骤：
   - **套件 1 桌面 1280×720 主流程**：启动/资产/画面非空/首次手势初始化音频；四个面板开合、开关、语言、重置二次确认；引导下潜与教学；WASD；声呐；鼠标打捞；暂停冻结；撞岩掉血；区域外 `R` 仅点亮信标；区域内上浮 + 教学第 4 步完成并自动隐藏；结算页字段与计数；返回基地幂等入账；升级声呐与禁用态；刷新持久化；中英切换；第二局随机种子/声呐 420px/无教学；暂停重开同种子；放弃二次确认与恢复取消确认。
   - **套件 2 边界流程**：氧气耗尽失败 + 再次下潜（现金不加、图鉴保留、保底 +1、首局完成）；放弃首局后仍是引导（并验证失焦状态下仅按 `Enter` 即可从主菜单再次进入引导局）；下潜中刷新不结算 + 结果页刷新自动结算；债务分次/一次还清、氧气 Lv.2、重置存档（二次确认与持久化）；`localStorage` 被禁用时降级内存存档并在暂停设置中提示；浏览器内货舱满载拒绝打捞与警报。
   - **套件 3 触屏横屏 844×390**：主菜单开始按钮在视口内；虚拟摇杆 CDP 拖拽移动与复位；推进/探照灯/声呐/自动打捞/返航；紧凑两列结算页三个按钮位于视口内。
   - **套件 4 触屏竖屏 390×844**：主菜单无横向溢出且开始按钮完整可见；下潜显示横屏提示，摇杆/按钮/提示均在视口内且互不遮挡。
   - **套件 5 视觉巡游**：沉船区声呐、未知遗物发现、关灯、鮟鱇鱼追逐（含咬伤）、追逐中暂停。
   - **套件 6 网络完整性**：汇总所有套件请求，全部同源；无外部 CDN/字体/音频等请求；无失败请求。
2. 测试过程中对脚本时序与工作区问题的处理：
   - 加入截图前等待让开场动画完全淡出（`05-second-dive-random.png` 初版出现过引导文字残影）；
   - 把最初写错的选择器（`#result-loot-list` → `#result-overlay .loot-row`）与过严的时序断言（移动 700ms 仅 108.8px < 教学阈值 110px；推进后立即打捞导致漂离范围）调整为符合规格的真实值；
   - 截图文件重命名消除编号冲突（`15-settings-en.png`、`15b-archive-en.png`、`16-touch-menu-landscape.png`…）。
3. 最终运行结果：
   - `E2E PASSED — 6 suites, 30 steps, 224 same-origin requests, 0 external requests, 0 failed requests.`
   - 产出 22 张截图至 `docs/screenshots/`（含公网页面外部渲染截图）。

**修改的文件**

- `scripts/e2e.mjs`（新增）
- `src/main.js`（提示优先级、触屏教学、toast 行为等走查修正）
- `styles/main.css`（短横屏菜单/结算、toast、面板间距等）
- `src/game/renderer.js`（`tr` 命名、标签语言等）
- `src/core/i18n.js`（缺失键、触屏词条）
- `docs/screenshots/*.png`（22 张）
- `openspec/changes/add-playable-web-game/tasks.md`（回勾 35/41 项）

**如何验证**

- `npm test` → 47/47 通过
- `npm run test:e2e` → 6 套件 / 30 步通过
- `npx -y @fission-ai/openspec@2.4.1 validate add-playable-web-game --strict` → valid
- 人工逐张查看截图：01、02、03、05、08、09、10、11、14、15、16、18、20、21 等确认视觉与布局符合预期

**仍然存在的问题**

- README、DEVLOG、ACCEPTANCE 与任务最终勾选尚未完成；发布与公网验证记录待收尾。
- 截图中的数值、时钟、随机种子每次运行会略有差异，属正常现象。

---

## 阶段 5 · 文档、规格勾选与发布

**完成了什么**

1. 撰写 `README.md`（项目定位、在线地址、本地运行、操作说明、数值、存档边界、截图、架构、OpenSpec 流程、测试、部署、限制）与本 `docs/DEVLOG.md`。
2. 撰写 `docs/ACCEPTANCE.md`：逐项对应 GDD §7.2 的 12 条验收，附自动化用例/命令、E2E 步骤与截图证据。
3. 将 `tasks.md` 全部 41 项置为完成，并重新运行 OpenSpec 校验。
4. 提交并推送 `main`，等待 GitHub Pages 构建完成（`status: built`）。
5. 公网验证（外部网络视角，绕过开发机 TUN 对自定义域名的直连限制）：
   - `https://alunapp.cn/abyss-salvage-inc/` 返回 200，最终 URL 为 HTTPS；`r.jina.ai` 抓取到标题 `ABYSS SALVAGE INC. · 深渊打捞局` 与主菜单静态内容；抓取 `/src/main.js` 得到 `application/javascript`（HTTP 可达）。
   - Microlink 外部无头浏览器打开公网地址并成功渲染主菜单截图（已保存为 `docs/screenshots/21-public-page.png`），证明入口 HTML、CSS、ES Modules 与 Canvas 渲染在公网环境完整工作。
   - GitHub Pages API：`status: built`，`source.branch: main`，`source.path: /`。
6. 最终检查：`git status` 干净、仓库公开、无密钥或本地绝对路径硬编码（调试钩子与文档中的路径仅为项目说明）。

**修改的文件**

- `README.md`、`docs/DEVLOG.md`、`docs/ACCEPTANCE.md`
- `docs/screenshots/21-public-page.png`
- `openspec/changes/add-playable-web-game/tasks.md`

**如何验证**

- `npm test`、`npm run test:e2e`、`openspec validate --strict`、`node --check`
- `git log --oneline`、`git status --short`
- GitHub Pages API 与外部渲染/抓取结果（见 README“部署与发布”）

**仍然存在的问题 / 后续建议**

- OpenSpec 变更尚未归档：按流程需在审阅确认后执行 `openspec archive add-playable-web-game`，把 8 份能力规格合入 `openspec/specs/` 主规格。
- 未进行真实玩家试玩与数据采集（平均单局时长、第二局开始率、最受欢迎升级/遗物）；建议 Demo 公开后根据反馈微调数值，但任何改动应先更新规格与测试。
- 可选后续：PWA Service Worker 离线安装、随机事件、更多海域/遗物（属于后续版本范围）。
- 开发机网络无法直接对 `https://alunapp.cn` 进行本地 Playwright 公网走查，已用外部抓取 + Microlink 浏览器渲染替代；若需本地直连复测，请在可正常解析/访问 `alunapp.cn` 的网络环境执行。
