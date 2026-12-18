# Design

## Context

- 基线实现见已完成的 `openspec/changes/add-playable-web-game`：原生 ES Modules + Canvas 2D + Web Audio，零运行时依赖，逻辑模拟 `DiveSim` 与渲染/界面解耦，47 项 Node 测试与 30 步浏览器 E2E 为回归基线。
- GDD 锁定的俯视角、非主动战斗、探索—贪婪—撤离核心不变；本次扩展的是可玩性变化量与视觉纵深，不把游戏改成另一种类型。
- 用户新增要求“看起来至少像 3D”。本设计选择 **2.5D 电影化立体视觉**：零引擎迁移、保留现有命中与触屏，不引入 WebGL/Three.js 依赖。

## Goals / Non-Goals

**Goals:**

- 用 3 个海域模板、3 类危险生物、3 种可携带工具和每图 2 个补给站，让第二局之后的选择与路线明显不同。
- 让画面从“平面的 2D 俯视”提升为具备浮雕厚度、体积光、焦散、Bloom、强投影与透视 UI 的 2.5D 电影化呈现。
- 旧存档、原 12 项验收、触屏与部署链路全部保持通过。

**Non-Goals:**

- 不实现可自由旋转/缩放视角的真 3D、WebGL 渲染器或第三方 3D 库。
- 不改碰撞形状、命中判定、输入映射或原有数值（现有 47 项逻辑断言保持有效）。
- 不做付费补给、补给站商店议价、动态市场、多人、多潜艇。

## Decisions

### 1. 海域作为数据配置，而不是三套地图代码

- 新增 `src/core/biomes.js`：`BIOMES`（id、中英文名、描述、模板锚点、岩石数量/种类偏置、装饰偏置、主要生物类型、水母数量/锚点、补给站锚点、调色板 id）。
- `mapgen.buildMap` 按 `biome` 读取模板锚点、生成对应装备/战利品/生物/补给站；`map.biome` 写入地图；`generateMap(seed, { biome, guided, legendaryGuaranteed })` 保持默认 `sulfur_rift`，保证旧调用与 47 项测试不变。
- 三个模板（相对 2048×1280 世界）：
  - `sulfur_rift`：现有布局原样保留（引导种子哈希、现有测试完全不变）。
  - `kelp_labyrinth`：出生点西侧中部；两艘沉船南/东北侧，遗迹东侧偏南，危险区中北部，鮟鱇鱼巡逻环围绕危险区；更多礁石/海藻；4 只水母；补给站约 (830, 590) 与 (1420, 540)。
  - `crystal_abyss`：出生点西侧中部；两沉船西北/东南，遗迹东侧偏北，危险区东侧偏南；以守卫为第一威胁，2 只水母，额外晶体/雕像；补给站约 (840, 500) 与 (1450, 720)。
- 每个海域沿用 BFS 连通性校验与随机重试；水母/补给站位置计入岩石净空，避免生成在岩石内。

### 2. 生物 FSM：参数化 + 独立水母状态机

- `dive.js` 为每只追击者保存 `type` 与 `cfg = { ...CREATURE, ...TYPE_OVERRIDES[type] }`。鮟鱇鱼沿用既有参数；守卫覆盖感知/速度/伤害/时间参数，并增加 `home = 遗迹中心` 与 `territoryRadius=330`。
- `updateCreature` 通用逻辑改用 `cr.cfg`；chase 分支末尾检查守卫距 `home` 超过领地半径时立即 `enterReturn` + 丢失事件（`reason:'territory'`）。`emitNoise`/`bitePlayer`/`creatureCanSense` 使用 `cr.cfg`。
- 水母为独立对象 `type:'jelly'`，仅实现 `idle → charging → discharge → cooldown`，围绕锚点轨迹漂移；触发半径随潜艇开灯/关灯变化；蓄能 0.9s 后判定距离（≤100px）并造成 15 伤害，冷却 2.2s。水母不接收 `emitNoise`，不进入追逐，不参与甩开统计。
- `sim.creatures[0]` 固定为主要追击者，水母追加在后；HUD/音频/紧张层仍围绕主要追击者，水母通过 `jelly_charge` / `jelly_discharge` 事件驱动预警与音效。

### 3. 工具与诱饵：库存只在结算时写回

- 新增 `src/core/tools.js`：三种工具定义（价格、效果、说明、图标、颜色、库存上限 3），`buyTool(save, type)` 纯函数；`save.tools` 为永久库存，`normalizeSave` 补齐缺省字段、截断 0–3。
- `startDive` 把库存深拷贝给 `DiveSim`（构造参数 `options.tools`）；`useTool(type)` 修改本局副本并发出 `tool_used` / `tool_denied`；`getResult()` 输出 `toolsLeft`、`toolsUsed`；`finalizePendingResult()` 把 `toolsLeft` 写回存档。这样中途刷新/放弃不消耗工具，结算后已用部分才扣除，且沿用原结算幂等边界。
- 诱饵：`sim.decoys` 最多 1 个，`ttl=7s`，部署时与之后每 1s 调用 `emitNoise(x, y, 520, 'decoy')`。`emitNoise` 对 `chase` 的处理区分噪声类型：`decoy` 把 `lastSeen` 设为诱饵位置并清零 `loseTimer`；其他噪声沿用原行为；之后仍以实际可见性覆盖 `lastSeen`。渲染器读取 `sim.decoys` 绘制浮标与扩散环，光照遮罩给诱饵开局部光孔。
- 工具带 DOM：`#tool-belt` 含 `#tool-supply`（情境显示）+ 氧气/维修/诱饵三按钮，桌面左下、触屏按布局规则避让摇杆/提示/动作栏；键位 `1/2/3`，补给 `G`。

### 4. 补给站：免费限量的一次性局内补给

- `map.supplyStations` 由模板锚点加小抖动生成 2 个；非碰撞实体；模拟保存 `used` 状态；`getNearbyStation()` 返回 86px 内未使用站点；`useSupplyStation()` 回复 hull +30 / O2 +45 / 诱饵 +1（有上限），发 `supply_used` 事件并累加 `stats.suppliesUsed`。
- 补给站与诱饵、水母、工具统一接入 `GameApp.handleEvent`：新音效（`supply`、`tool*`、`jelly*`）、提示横幅、飘字、屏幕震动。`renderer` 在基础层/光照层/辉光层/标签层绘制补给站，并在声呐 ping 中增加 `supply` 类型。

### 5. 2.5D 立体渲染管线（不改变模拟）

- **静态浮雕层**（`art.js`，仍每局只构建一次）：在现有 `buildStaticMap` 中增加 `extrudePolygon` / `drawExtrudedRock` / `drawExtrudedWreck` / `drawExtrudedRuin` 等绘制：先画右下偏移的挤出侧面（压暗 35–55%）、再画顶面与左上高光、再叠接触 AO 与落到海床的软投影。海床本身叠加：深度渐变、焦散光纹层（静态底纹 + 动态层）、A/O 斑块。各海域读取 `BIOME_PALETTES` 替换基调、标签与装饰偏置。
- **动态层**（`renderer.js`）：统一左上主光与右下投影（软椭圆偏移随实体尺寸与状态变化）；潜艇/生物绘制增加轮廓边缘光与底部暗面；水母/守卫/诱饵新绘制函数；`features` 用 `app.cinematicFx` 控制。
- **焦散与体积光**：在 `_drawBaseWorld` 中叠加动态焦散（若干程序化曲线光带，随 `sim.time` 缓慢漂移，低对比度、`lighter`）；`_drawGlows` 增加从屏幕上方斜射的体积光柱（世界坐标固定、缓慢呼吸）、探照灯锥内雾光与漂浮尘埃（确定性 hash 粒子，不在模拟里持久化）。
- **Bloom**：维护半分辨率（宽高均 ≤ 主画布 1/2 且 ≤ 960×540）离屏画布；在每帧发光元素（探照灯亮斑、声呐、遗物、诱饵、爆炸、水母）绘制后，用 `ctx.filter='blur(6px)'`（不支持则跳过）将动态画布缩绘到 bloom 画布，再以 `lighter` + 低透明度叠加回主画布；不影响拾取/点击坐标。设置新增 `cinematicFx`（默认 true），`prefers-reduced-motion` 时自动减少平移/视差。
- **主菜单**：Canvas 系泊场景重绘加强 3D 感——潜艇多层高光/边缘光/反射/投影、龙门吊钢梁侧面与警示灯、平台台阶与反射水纹、水下体积光柱、前后景海藻与微粒；鼠标视差用反向小位移绘制主场景/前景层（不改 DOM 位置）。CSS 增加 `.company-panel` 的 `perspective/rotateY(-3deg) rotateX(1deg)`、标题 `text-shadow` 立体叠层、按钮内高光扫过与更深层次阴影；触摸/小屏/`reduced-motion` 关闭倾斜；所有热区不变。
- **性能**：静态层一次构建；Bloom 降采样；焦散/尘埃/光束使用受限数量与廉价渐变；不引入逐像素操作；DPR 仍上限 2。

### 6. UI、文案与音频扩展

- 主菜单：资产面板内新增 `.biome-picker`（3 个 chip，首局前非硫磺禁用），刷新菜单时同步选中态、当前海域名/说明；开场与结算显示海域。
- 装备库：在债务卡下方新增 `.supply-rack`（三张紧凑卡片：图标、名称、效果、价格、库存 n/3、购买按钮）；保留债务与升级卡片布局，模态可滚动。
- 新 i18n 键成对（中/英）加入并用测试保证键集合一致；新图标 `canister`、`wrench`、`decoy`、`supply` 以现有内联 SVG 风格添加。
- 新音效：`toolUse(kind)`（气阀/棘轮/浮标 ping）、`supply`（上升机械和声）、`jellyCharge`（渐高电流嗡鸣）、`jellyShock`（放电爆裂）。全部由现有振荡器/噪声合成器生成，无音频文件。

### 7. 测试与发布策略

- 新增 `tests/expansion.test.js`（工具/存档/海域配置/新生物/补给站），并补充 `tests/core.test.js`、`tests/dive.test.js`；保留原有 47 项作为回归。
- E2E 新增扩展套件：解锁切换海域、购买/使用工具、补给站、守卫/水母预警、Bloom/特效开关与 3D 感截屏；调整旧断言仅限新增 DOM/数值，不降低原有验收标准。
- 文档：README/DEVLOG/ACCEPTANCE 记录新玩法、视觉升级、截图与规格映射；推送 `main` 由 GitHub Pages 自动部署，外部抓取 + Microlink 再验证。

## Risks / Trade-offs

- **[范围较大，跨越数据/模拟/渲染/UI]** → 拆分为 4 个可独立验证的切片（数据与地图 → 模拟与测试 → 渲染与 UI → E2E/文档），每步跑 `npm test` 与浏览器冒烟；保持旧 API 默认参数不变。
- **[Bloom/焦散拖慢低端设备]** → 半分辨率上限、静态焦散底纹 + 少量动态光带、`cinematicFx` 开关、`prefers-reduced-motion`；性能不足时降级而不影响玩法。
- **[2.5D 浮雕让命中位置看起来偏移]** → 挤出仅向右下固定偏移且不改变世界坐标；碰撞/点击/光照仍使用原始圆心与位置，测试断言经纬度不变。
- **[多生物/新工具破坏既有平衡]** → 新海域先按本文数值实现；水母/守卫为可规避伤害，补给站免费但限量，工具需花现金购买；通过 E2E 与模拟测试锁定最低行为，真实试玩后再调数值并同步规格。
- **[旧存档兼容]** → `normalizeSave` 补齐新字段，`version` 保持 1；增加旧存档读取测试与浏览器存储测试。
- **[CSS 3D 影响小屏/触屏点击]** → 仅在足够宽的桌面主菜单应用透视倾斜，`reduced-motion` 与触屏关闭；测试验证三视口无溢出且按钮可点。
- **[与未归档的 `add-playable-web-game` 并存]** → 新变更只新增能力规格，不修改前一份规格；实现时两份规格都需通过校验，审阅后可依次归档，新变更依赖前一份实现基线。

## Migration Plan

1. 先实现无 UI 依赖的数据/模拟层（biomes/tools/mapgen/dive/save），运行旧 47 项 + 新测试。
2. 再接入 UI（菜单选择器、补给架、工具带、补给按钮、提示/警报/音频）并跑浏览器冒烟。
3. 最后落地 2.5D 渲染与主菜单 3D 化，逐张截图对比，保证布局与点击回归通过。
4. 运行完整单测、E2E、OpenSpec strict 校验，更新任务与文档，推送 `main` 触发 GitHub Pages 部署；外部服务复核公网页面。
5. 回滚：每个切片独立提交，可按提交回退；存档新字段缺省不影响旧版本读取（旧读取会忽略未知字段）。

## Open Questions

- 是否需要在后续版本升级为真正的 WebGL 3D/可旋转视角？本次以 2.5D 视觉达成“看起来像 3D”，不阻塞后续替换渲染层。
- 海域是否要加入解锁梯度（例如按累计收益解锁）？本次首局后全部开放，便于 Demo 展示；后续可按留存数据调整。
