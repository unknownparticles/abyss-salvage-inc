# 验收记录 · ABYSS SALVAGE INC.

> 对应 GDD §7.2 “开发验收清单” 12 项与 `openspec/changes/add-playable-web-game` 能力规格。  
> 最近一次完整验证：`npm test` → **47 / 47 通过**；`npm run test:e2e` → **6 套件 / 30 步通过**；`openspec validate add-playable-web-game --strict` → **valid**；公网 `https://alunapp.cn/abyss-salvage-inc/` 外部渲染确认主菜单。

## GDD 12 项开发验收清单

| # | 验收标准 | 状态 | 证据（自动化 / 截图 / 说明） |
| --- | --- | --- | --- |
| 1 | 浏览器能够正常加载游戏 | ✅ | E2E 套件 1 步骤 1/3：页面无 `pageerror`/控制台错误，启动画面淡出进入主菜单，菜单 Canvas 非空，首次手势后 `AudioContext` 就绪。截图 `01-menu.png` |
| 2 | 潜艇能够移动、转向和碰撞 | ✅ | E2E 套件 1 步骤 4（`D` 950ms 位移 > 45px、无滚动）、音频/Canvas 步骤、步骤 8（撞岩：`collisions≥1`、`damageTaken>0`、HUD 船体同步下降且存活）；逻辑测试 `tests/dive.test.js` 的 WASD 惯性、鼠标转向、对角归一化、岩石/边界撞击与船体归零失败。截图 `02-dive-start.png` |
| 3 | 能够发现并打捞物品 | ✅ | E2E 套件 1 步骤 5–6：`E` 声呐揭示 6+ 目标、冷却遮罩；真实鼠标点击 58px 处废铁 → 机械臂动画（`salvaging` 为真）→ 0.55s 后入舱，HUD `¥80`/`1 / 8`、教学第 3 步完成；逻辑测试声呐/发现/打捞/取消/机械臂升级。截图 `03-salvage.png`、`08-wreck-sonar.png` |
| 4 | 货舱满载时不能继续拾取 | ✅ | E2E 套件 2 步骤 6：真实打捞一件铜线圈后达到 8/8 满舱并点击可及废铁 → 未进入打捞、目标未消失、货舱仍 8 格、警报“货舱已满”、打捞按钮高亮阻塞；逻辑测试 `cargo capacity of 8 slots is enforced, including 2-slot items`（7 格时拒绝 2 格货箱、8 格时拒绝 1 格物品） |
| 5 | 氧气归零能够触发失败 | ✅ | E2E 套件 2 步骤 1：将氧气压到 2.2s → “信号丢失 · 氧气耗尽”，出售所得 +¥0、遗失清单含黄金怀表、现金未受影响、图鉴保留；逻辑测试氧气消耗/推进额外耗氧/归零失败/阈值预警。截图 `13-result-failure.png` |
| 6 | 能够到达撤离点并结算 | ✅ | E2E 套件 1 步骤 9–10：撤离点外按 `R` 只发请求不结算；圈内按 `R` → 冻结 1.8s → 0.95s 收尾 → 结果页（安全返航、+¥80、现金 ¥1,000→¥1,080、待结算不入账）；点击返回基地后入账且幂等；套件 2 验证结果页直接刷新自动结算、下潜中刷新不结算；逻辑测试完整撤离/失败结果结构。截图 `04-result-success.png`、`18-touch-result.png` |
| 7 | 危险生物能够追逐玩家 | ✅ | 逻辑测试：视觉预警（suspicious 0.55s → chase）、开灯 260/关灯 135 感知、遮挡视线、噪声调查、撕咬 25 伤害 + 1.35s 无敌、5s 丢失 → search → return → patrol、速度差可脱离；E2E 视觉巡游步骤 4：靠近后 `state=chase`、HUD 红色警报/边缘/提示、船体 ≤75；截图 `11-anglerfish-chase.png` |
| 8 | 声呐可以显示隐藏资源 | ✅ | E2E 套件 1 步骤 5：首次声呐揭示多个隐藏目标并开始 1.4s 冷却，按钮进入冷却遮罩；套件 3 触屏声呐按钮同样生效；逻辑测试声呐半径、升级 320/420/540、范围外保持隐藏、噪声引怪、冷却；视觉证据 `08-wreck-sonar.png`（扩散波纹、遗物高亮、沉船接触框）、`09-relic.png`（未知遗物紫色警报与遗迹接触框） |
| 9 | 能够购买升级并再次下潜 | ✅ | E2E 套件 1 步骤 10–11：回基地 ¥1,080 买声呐 Lv.1 → ¥80、按钮禁用、弹窗现金更新；刷新后保留；再次下潜 `guided=false`、新种子、`sonarRange=420`、无教学；套件 2 验证债务分次/一次还清、氧气 Lv.2 后重置；逻辑测试三项升级数值/扣款/满级/余额不足。截图 `06-upgrades.png`、`05-second-dive-random.png`、`14-upgrades-debt-cleared.png` |
| 10 | 刷新浏览器后永久进度保留 | ✅ | E2E 套件 1 步骤 11：`page.reload()` 后现金 ¥80、声呐 Lv.1、完成下潜 1 次、`firstRunDone=true`、图鉴 `scrap_metal`、中英语言设置均保留；套件 2 验证损坏/无存储降级（`localStorage` 被禁用仍可启动与下潜）与重置存档持久化；逻辑测试 `SaveManager` 持久化/损坏恢复/重置/无存储回退 |
| 11 | 网页端键盘操作正常 | ✅ | E2E 使用真实键盘事件完成：`E` 声呐、`D` 移动、`F` 关灯/开灯（视觉巡游）、`R` 返航/上浮、`Esc` 暂停/恢复/关闭面板、`Enter` 从主菜单开始下潜（首次放弃引导局后仅按 Enter 进入）；`Space` 推进与跳跃防滚动由逻辑/模拟测试和触屏推进按钮覆盖；逻辑测试覆盖全部键位映射；E2E 确认 `scrollY=0`、焦点按钮 Space/Enter 不冲突 |
| 12 | 手机触控基本可用 | ✅ | E2E 套件 3（844×390 横屏触屏）：主菜单开始按钮在视口内；CDP 触摸拖拽虚拟摇杆移动并复位；推进/探照灯/声呐/自动打捞（铜线圈入舱 ¥120）/返航上浮；紧凑结果页三按钮在视口内；套件 4（390×844 竖屏）：主菜单无横向溢出、开始按钮完整可见、下潜显示横屏提示且摇杆/按钮/提示互不遮挡。截图 `16-touch-menu-landscape.png`、`17-touch-dive-landscape.png`、`18-touch-result.png`、`19-mobile-menu-portrait.png`、`20-mobile-dive-portrait.png` |

**12 / 12 通过。**

## 自动化验证命令与结果

```bash
npm test
# ℹ tests 47 · pass 47 · fail 0

npm run test:e2e
# E2E PASSED — 6 suites, 30 steps, 224 same-origin requests, 0 external requests, 0 failed requests.

npx -y @fission-ai/openspec@2.4.1 validate add-playable-web-game --strict
# Change 'add-playable-web-game' is valid
```

### `npm test` 分布（47 项）

| 文件 | 数量 | 覆盖内容 |
| --- | --- | --- |
| `tests/core.test.js` | 10 | 10 件遗物精确数据、三项升级表、购买扣款/余额不足/满级、债务分次/一次还清、默认存档、规范化、持久化/损坏备份/重置/无存储回退、RNG 可复现、i18n 键一致 |
| `tests/mapgen.test.js` | 11 | 64×40/32px 尺寸、引导种子确定性/内容/十种遗物/引导首局安全距离、40 个随机种子连通与净空、同种子一致/不同种子差异、未知遗物保底与概率、区域分类、封闭战利品判不可达、无重叠 |
| `tests/dive.test.js` | 26 | 声呐揭示/冷却/半径升级/范围外隐藏、邻近与灯光锥形发现、传说事件、打捞/超距/自动目标/容量/机械臂升级/移动取消、移动/惯性/朝向、氧气与推进耗氧/冷却/归零失败、撞岩/边界/归零、鮟鱇鱼预警/开灯关灯/撕咬无敌/完整五态循环/噪声调查/推进噪声、区域外返航/圈内上浮冻结/失败结果/结束冻结/预警阈值 |

### E2E 套件（6 套件 30 步）

| 套件 | 步骤数 | 关键断言 |
| --- | --- | --- |
| 1. Desktop 1280×720 主流程 | 12 | 启动/菜单资产/音频手势、四面板、引导局与教学、WASD、声呐、打捞、暂停冻结、撞岩、区域外 `R`/圈内上浮 + 教学完成自动隐藏、结算字段/入账幂等、刷新持久化 + 中英切换、随机二局/同种子重开/放弃二次确认 |
| 2. Desktop 边界流程 | 6 | 氧气失败 + 再次下潜、放弃首局保持引导、下潜刷新不结算/结果页刷新自动结算、债务 + 升级 + 重置存档、存储禁用降级、浏览器内满舱拒绝 |
| 3. Touch landscape 844×390 | 4 | 触屏模式/菜单适配、CDP 摇杆拖拽、按钮动作与自动打捞、返航 + 紧凑结果页按钮在视口内 |
| 4. Touch portrait 390×844 | 2 | 无横向溢出/开始按钮可见、横屏提示 + 控件不越界/不遮挡、触屏灯按钮 |
| 5. Visual tour 1280×720 | 5 | 沉船声呐、未知遗物警报、关灯、鮟鱇鱼追逐/咬伤、追逐中暂停 |
| 6. Network & resource integrity | 1 | 224 个请求全部同源、0 外部请求、0 失败请求、无音频/字体文件请求、核心资源均已请求 |

## 能力规格 → 验证映射

| 规格能力 | 主要验证 |
| --- | --- |
| `dive-generation` | `tests/mapgen.test.js` 全部；E2E 套件 1 引导/随机/种子一致；`06-升级后第二局` 种子断言 |
| `submarine-and-salvage` | `tests/dive.test.js` 移动/声呐/发现/打捞/货舱/碰撞/结束冻结；E2E 移动/声呐/打捞/撞岩/满舱 |
| `survival-and-extraction` | `tests/dive.test.js` 氧气/船体/撤离/失败/预警；E2E 暂停冻结/圈外请求/圈内上浮/失败结果/自动结算；逻辑测试 `a finished simulation only animates effects` 对应结束冻结（暂停冻结在浏览器循环层验证） |
| `anglerfish-ai` | `tests/dive.test.js` 10 项 AI 用例；E2E 视觉巡游追逐 |
| `company-progression` | `tests/core.test.js` 数据/升级/存档；`tests/dive.test.js` 结果结构；E2E 入账/幂等/失败/图鉴/保底/首局标记/刷新/自动结算/债务/重置/满级/余额不足 |
| `game-flow-and-ui` | E2E 套件 1–5 全流程；中英切换与键集合测试；教学/暂停/重开/放弃/结果三按钮/四个面板/触屏 |
| `presentation-and-audio` | E2E 视觉巡游截图与 HUD 类断言；网络检查确认无外部音频/图片/字体；离屏静态层与 DPR 上限实现于 `renderer.js` |
| `static-web-delivery` | 零依赖静态服务器；E2E 全部经 HTTP 静态托管；网络套件；GitHub Pages API + `r.jina.ai` + Microlink 外部渲染确认公网 |

## 截图清单（`docs/screenshots/`）

| 文件 | 内容 |
| --- | --- |
| `01-menu.png` | 主菜单（1280×720）：系泊潜艇、资产面板、五个入口 |
| `02-dive-start.png` | 引导首局开始：教学清单、HUD、探照灯 |
| `03-salvage.png` | 机械臂打捞进行中：伸展的机械臂、进度环、教学第 3 步 |
| `04-result-success.png` | 安全返航结算：首次发现标签、+¥1,400、统计、三按钮 |
| `05-second-dive-random.png` | 升级后第二局随机航线：新种子、无教学 |
| `06-upgrades.png` | 装备库购买声呐后：¥80、现金不足禁用态 |
| `07-archive.png` | 打捞图鉴：1/10，已发现与锁定卡片、线索 |
| `08-wreck-sonar.png` | 声呐扫描沉船区：波纹、遗物高亮、沉船接触框、鮟鱇鱼被惊动 |
| `09-relic.png` | 未知遗物发现：紫色警报、遗迹接触框、传说光效、搜索中的鮟鱇鱼 |
| `10-lights-off.png` | 关闭探照灯：锥形消失、环境光缩小、冷色暗场 |
| `11-anglerfish-chase.png` | 深渊追逐：`!`、红色虚线环、警报横幅、撕咬粒子、HUD 75 |
| `12-pause.png` | 暂停面板（追逐中冻结） |
| `13-result-failure.png` | 失败结算：信号丢失、遗失战利品、+¥0、现金未受影响 |
| `14-upgrades-debt-cleared.png` | 债务清零后的装备库 |
| `15-settings-en.png` | 英文设置面板（Screen Shake 等完整词条） |
| `15b-archive-en.png` | 英文图鉴（Scrap Metal 等） |
| `16-touch-menu-landscape.png` | 844×390 横屏主菜单（首屏可见开始按钮） |
| `17-touch-dive-landscape.png` | 横屏触屏下潜：虚拟摇杆、放大的按钮区、单行教学 |
| `18-touch-result.png` | 横屏紧凑结算：两列布局、按钮全部可见 |
| `19-mobile-menu-portrait.png` | 390×844 竖屏主菜单 |
| `20-mobile-dive-portrait.png` | 竖屏下潜：横屏提示、摇杆按钮、教学与提示互不遮挡 |
| `21-public-page.png` | 公网 `https://alunapp.cn/abyss-salvage-inc/` 外部无头浏览器渲染截图（Microlink） |

## 公网发布验证

| 检查 | 结果 |
| --- | --- |
| 仓库可见性 | `unknownparticles/abyss-salvage-inc` · `PUBLIC` |
| Pages 配置 | `source.branch = main`，`source.path = /`，`build_type = legacy`（无构建） |
| Pages 构建 | `status = built`，提交 `01e421e` 的构建耗时约 45 秒（最终文档提交后再次自动构建） |
| 外部抓取（r.jina.ai） | `http://alunapp.cn/abyss-salvage-inc/` → 200，最终 URL `https://alunapp.cn/abyss-salvage-inc/`，标题 `ABYSS SALVAGE INC. · 深渊打捞局`；`/src/main.js` 可获取（`application/javascript`） |
| 外部浏览器渲染（Microlink） | 2560×1440 截图确认主菜单、Canvas 场景、资产面板与入口按钮全部渲染正确，见 `21-public-page.png` |
| 本地直连说明 | 开发机网络使用 TUN 代理，无法直连 `alunapp.cn` 的自定义域名（`github.io` 301 指向该域名）；因此公网渲染用外部无头浏览器服务确认，本地 Playwright 验收在相同静态产物的同源服务器上完成 |

## 尚未覆盖 / 后续事项

- 真实玩家试玩与数据指标（平均单局时长、第二局开始率、升级/遗物偏好）尚未采集；当前平衡严格按 GDD 基准值。
- GDD P2 与随机事件、保险、主动战斗、额外海域/潜艇/遗物均不在本次范围。
- OpenSpec 变更 `add-playable-web-game` 待用户确认后归档（`openspec archive add-playable-web-game`），将 8 份能力规格同步进主规格库。
