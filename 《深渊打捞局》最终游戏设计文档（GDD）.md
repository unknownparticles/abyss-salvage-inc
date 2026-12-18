# **《深渊打捞局》最终游戏设计文档（GDD）**

# **ABYSS SALVAGE INC.**

## 深海之下，活着回来才算赚到。

[5 Barotrauma Secrets and Easter Eggs You Must Discover](https://images.openai.com/static-rsc-4/5Ld-1TWymGbCNHdpqmq_h7WD9P52JmjQ0XoZ9cexOy3UaCu_A05CM-544UoVQhbvxWabCwcVwZJEm64yYGB5PTTEToh7DXygCoZzS8Rho3Q_-jkGZLFczUcpsfwjobG3m0_-qMDd_C5ZzAq_BTzwyy2V6WjvpvPZxHGzrwbAmOA?purpose=inline)

[hyper3d.ai](https://hyper3d.ai/collections/top-5-hidden-secrets-and-easter-eggs-in-barotrauma-you-need-to-find?utm_source=chatgpt.com)

确定版设计

Godot 4 · Web

Top-down 2D

Roguelite

先锁定你的四项选择，不再反复讨论方向：

| 设计维度 | 最终决定                    |
| ---- | ----------------------- |
| 视角   | 2D 俯视角                  |
| 危险系统 | 躲避、潜行、逃生，不主动战斗          |
| 下潜结构 | 每次独立生成地图，失败回到基地         |
| 产品方向 | Web Demo 参赛，后续可扩展 Steam |

我还要做一个重要调整：

**这不是一个传统的潜艇模拟器，而是一个以「探索—贪婪—撤离」为核心的短局 Roguelite。**

比赛版必须让第一次接触游戏的人在 30 秒内理解玩法，在 3 分钟内体验完整循环，并且在结算时产生再来一局的欲望。

## **1. 产品定位**

### **1.1 核心卖点**

玩家驾驶一艘脆弱的打捞潜艇，在黑暗海底探索沉船、搜寻遗物、收集资源。

每一次发现都意味着新的选择：

- 继续深入，寻找更珍贵的宝物。
- 原路返回，保住已经获得的收益。
- 冒险进入危险区域，争取稀有遗物。
- 提前撤离，利用收益升级潜艇。

核心情绪曲线：

**第一次发现**

兴奋

发现沉船、打开货箱、获得战利品。

**深入探索**

贪婪

发现更深的遗迹，想要更多财富。

**危险逼近**

紧张

氧气下降，危险生物出现，回程越来越远。

**是否撤离**

抉择

现在撤离，还是拿命赌最后一件宝物？

**结算与升级**

成长

赚到钱，强化潜艇，再挑战更深的海域。

### **1.2 目标玩家**

- 喜欢短局探索和资源管理的玩家。
- 喜欢 DREDGE、FTL、潜水探索题材的玩家。
- 喜欢每次开局都有不同体验的玩家。
- 喜欢收集、升级、图鉴和解锁内容的玩家。

### **1.3 游戏规格**

| 项目      | 目标                    |
| ------- | --------------------- |
| 游戏类型    | 2D Top-down Roguelite |
| 单局时长    | 4～8 分钟                |
| 首次教学    | 约 1 分钟                |
| 比赛 Demo | 10～15 分钟可体验完整成长       |
| 目标分辨率   | 1280×720              |
| 输入      | 键盘 + 鼠标，兼容触屏          |
| 语言      | 简体中文、英文               |
| 存档      | 浏览器本地存档               |
| 渲染      | 2D + Shader + 粒子      |
| 引擎      | Godot 4.x             |

# **2. 核心玩法设计**

## **2.1 游戏主界面**

[Comunidad de Steam :: Diluvion](https://images.openai.com/static-rsc-4/qLYi8i5Al1vlhkx3aKGXfciDYWnU_4OJjOrLwNb4v-Y9JolkHC3eBdLrktIjFNrZuieqU9-4Z1qJ0jyBmVeYtxDsx7Jp0s3h_1KGKJedHzzflZV_EYjD6SwRz6hzRbLqY8KFERIvFLC6PPvUNMrncdxvSCaIp9OgW__S3dpARXk?purpose=inline)

[steamcommunity.com](https://steamcommunity.com/app/446790?l=latam\&utm_source=chatgpt.com)

主界面不要做成传统手游风格。

采用深海工业控制台的视觉语言：

- 左侧：公司名称、游戏标题。
- 中间：潜艇停泊在深海平台。
- 右侧：公司资产、债务、当前解锁海域。
- 底部：开始下潜、装备库、打捞图鉴、设置。

主按钮：

**开始打捞 / START DIVE**

首次进入不需要复杂的新手流程，直接进入第一场下潜。

## **2.2 水下操作**

采用 8 方向移动，潜艇有惯性，但不能过于飘。

| 操作  | 键位    | 功能     |
| --- | ----- | ------ |
| 移动  | WASD  | 驾驶潜艇   |
| 方向  | 鼠标    | 调整潜艇朝向 |
| 打捞  | 鼠标左键  | 操作机械臂  |
| 声呐  | E     | 扫描附近资源 |
| 推进器 | Space | 短时间加速  |
| 撤离  | R     | 请求返航   |
| 暂停  | Esc   | 暂停游戏   |

触屏适配：

- 左侧虚拟摇杆。
- 右侧打捞按钮。
- 独立声呐和推进器按钮。
- 撤离按钮固定在 HUD 中。

建议同时支持鼠标和键盘，不要只做键盘操作。

## **2.3 地图结构**

[Cerulean Abyss | Inkarnate - Create Fantasy Maps Online](https://images.openai.com/static-rsc-4/cBOYHa0Ms9tyMSwMNGCyTmK14UCWVCTmun76yJ7jPAJosaJPP-nV3JYfiqob9s7bbxA8VR8aSZAJWNgdfc4HckXObtY23ZnEHaJWHI6osZ4-0wAONTatEp0cxXWQeYG8XE27AbrNzvgaDse8HCxnCR4yMXNnB5FVifWopm72oRg?purpose=inline)

[inkarnate.com](https://inkarnate.com/m/ElmP0d--cerulean-abyss?utm_source=chatgpt.com)

每局采用程序化生成，但不是完全随机。

采用「固定规则 + 随机种子 + 模块化房间」：

- 出生区：潜艇起点。
- 普通探索区：基础资源。
- 沉船区：货箱和稀有物品。
- 危险区：生物活动区域。
- 遗迹区：高价值目标。
- 撤离区：返航位置。

地图使用房间或区域拼接，保证通路连通。

第一版采用单张连续地图，不做多层楼梯、复杂水流模拟。

地图尺寸：

**建议初始地图：64 × 40 格**

每格 32px，逻辑地图 2048 × 1280px。

# **20%**

安全区

# **40%**

探索区

# **25%**

沉船区

# **15%**

危险区

这是初始生成权重，不代表每局固定面积。生成时必须进行连通性校验。

# **3. 核心数值设计**

数值设计的原则是：**玩家总觉得自己还能再捞一件，但又清楚自己可能回不去。**

以下数值作为第一版平衡基准，后续根据试玩数据调整。

## **3.1 潜艇基础属性**

[We Need to go Deeper is a Jules Verne-inspired undersea roguelike | PC Gamer](https://images.openai.com/static-rsc-4/v7x2tKm8iU0RQBt3nT6aqLikZKiPj6lNRb-GFiUi9bIStohAb1pMAsq2WntKn_T0jPctJNgmZ3a5AAGm7DlKJXSLMyriLqD5VR7RWna3UpzHsWC6sH3QneouoKzQannRe1PZ1xa9yXJUgw3Hm7VYlVHCpck0CxfEax7JIbtsIe4?purpose=inline)

[pcgamer.com](https://www.pcgamer.com/we-need-to-go-deeper-is-a-jules-verne-inspired-undersea-roguelike/?utm_source=chatgpt.com)

| 属性      | 初始值       | 说明          |
| ------- | --------- | ----------- |
| 移动速度    | 190 px/s  | 八方向移动       |
| 加速度     | 700 px/s² | 有轻微惯性       |
| 氧气      | 240 秒     | 本局主要时间限制    |
| 船体耐久    | 100       | 撞击和危险生物造成损伤 |
| 货舱容量    | 8 格       | 每件物品占用格数    |
| 声呐范围    | 320 px    | 扫描隐藏物品      |
| 探照灯范围   | 260 px    | 可视范围        |
| 推进器持续时间 | 1.2 秒     | 紧急逃生        |
| 推进器冷却   | 10 秒      | 限制滥用        |
| 机械臂距离   | 85 px     | 打捞距离        |

氧气消耗：

- 正常移动：1 秒消耗 1 秒氧气。
- 推进器：额外消耗 0.5 秒等效氧气 / 游戏秒。
- 静止：仍然消耗氧气。
- 升级氧气舱：提高总氧气量。

这样玩家不能通过停在原地无限拖延。

## **3.2 物品经济系统**

第一版只需要 10 种物品，分成四种稀有度。

| 物品   | 稀有度 | 售价    | 占格 |
| ---- | --- | ----- | -- |
| 废铁   | 普通  | 80    | 1  |
| 铜线圈  | 普通  | 120   | 1  |
| 旧工具箱 | 普通  | 180   | 1  |
| 沉船货箱 | 优秀  | 350   | 2  |
| 银质餐具 | 优秀  | 500   | 1  |
| 黄金怀表 | 稀有  | 900   | 1  |
| 古代雕像 | 稀有  | 1,400 | 2  |
| 黑匣子  | 稀有  | 1,800 | 1  |
| 深海晶体 | 史诗  | 3,000 | 1  |
| 未知遗物 | 传说  | 6,000 | 1  |

物品出现概率：

优秀

史诗及传说

普通

稀有

注意：这是物品生成权重，不是每局一定掉落的保证。传说物品应有独立的保底规则，避免玩家连续多局毫无收获。

## **3.3 危险系统**

第一版只需要一种主要危险生物。

[AquaDream (簡體中文, 英文, 日文)](https://images.openai.com/static-rsc-4/zPlVsFjEA3axTdyZD4ncbnoi6nGD7qhbADm1jE-RtrtQI_tZLdM9RrBBqcQtUC5G7VpgS5kv5O-tkUfkxmPCcQOAKcY3mC_7v912jxf3CsOdc-QaxOSyEwowIF0nOvqFYaziA_oFsW11ntPbbYGXLKYlH7i1Uw30v3IcSF7zVSE?purpose=inline)

[store.playstation.com](https://store.playstation.com/zh-hant-tw/product/HB0876-PPSA31892_00-0384909078359455?utm_source=chatgpt.com)

**深渊鮟鱇鱼**

AI 状态：

1. Patrol：在区域内巡逻。
2. Suspicious：检测到玩家灯光或声呐活动。
3. Chase：追逐玩家。
4. Search：失去目标后搜索。
5. Return：回到原巡逻区域。

初始数值：

| 参数     | 数值       |
| ------ | -------- |
| 发现距离   | 260 px   |
| 追逐速度   | 155 px/s |
| 玩家正常速度 | 190 px/s |
| 玩家冲刺速度 | 360 px/s |
| 触碰伤害   | 25       |
| 失去目标时间 | 5 秒      |

重要设计：它不应该总是追着玩家跑。

应该通过声呐波纹、眼睛发光、阴影、音效给玩家预警，让玩家提前判断危险。

初版不做武器、不做战斗、不做复杂攻击动画。

## **3.4 三种升级**

[Steam Community :: Astrometica](https://images.openai.com/static-rsc-4/QSeu_7i6R5MX78myP7A__QKQ3KIDSJX22flx4nxAX-dTJqc9TBHZEs2grG5K3vuXpnvhXCZdYWewYdm0vOng88ss1LFwYyxOsjL1Wu9Mw8ryAnLKZhUsmYwPmqi4rngTo26Au9mddk8DM_6EK_06exa5l0dUQWzHxVH0a2v1iDA?purpose=inline)

**氧气舱升级**

- Lv.0：240 秒
- Lv.1：300 秒，费用 1,200
- Lv.2：360 秒，费用 3,000

[DeepSeek's AI Model Shakes Up the Industry with Low-Cost Training | Technology](https://images.openai.com/static-rsc-4/-He9OWkL2f39ugqUUXpZFYpTlFwDWBBLyyWb-zxVpRnZVMKuqTrgaZSiHQ22valJwXVbSrpEYCBt2upmiILg_gzM197v4pRY94pO1mxrspmAKN-4zsFzzwkUt8h1F2N5XorKKv24PPBQdg0dLXn12ggRP-bq-w0PAG-31he9clw?purpose=inline)

**声呐升级**

- Lv.0：320 px
- Lv.1：420 px，费用 1,000
- Lv.2：540 px，费用 2,500

[深海相关赛道包括深海资源开发、深海装备制造与深海攻防三大板块_财富号_东方财富网](https://images.openai.com/static-rsc-4/MRHdx3jCTv6Dn14vGrOXOO8EaN-j3U77B-VD4TTlMxkXaLZRN7ptTmGG14TiqiTzAcjDj_pU28msLkEh7VDmkENNtNZcfSf5ox-yxqLXL59HDmRMIC8duwIbS0OvNmGNGa8oN0bjyuMiL5EVONi7a1PE5SSMtyB3dKXHZrz1ksM?purpose=inline)

**机械臂升级**

- Lv.0：85 px
- Lv.1：120 px，费用 1,500
- Lv.2：160 px，费用 3,000

初始现金：1,000。

初始债务：5,000。

升级费用是累计的，初版只开放三个升级项目。

## **3.5 撤离和失败规则**

这是最需要仔细设计的部分。

| 结果   | 战利品     | 现金     | 升级 |
| ---- | ------- | ------ | -- |
| 安全撤离 | 全部保留    | 正常结算   | 保留 |
| 船体损毁 | 损失未保险物品 | 保留既有现金 | 保留 |
| 氧气耗尽 | 损失未保险物品 | 保留既有现金 | 保留 |
| 主动撤离 | 全部保留    | 正常结算   | 保留 |

保险作为正式版扩展。比赛 MVP 不做复杂保险系统。

最关键的一条：**失败不能清空全部进度。**

玩家每次下潜都能积累一些长期成长，否则失败的挫败感可能超过重新开局的动力。

# **4. 完整 MVP 范围**

我把功能分为三个层级。

P0 · 必须实现

| 模块   | 功能       | 验收标准     |
| ---- | -------- | -------- |
| 主菜单  | 开始、设置    | 可以正常进入游戏 |
| 潜艇   | 移动、转向、惯性 | 操作流畅     |
| 地图   | 海底地形、障碍物 | 有完整探索区域  |
| 资源   | 10 种物品   | 能发现和打捞   |
| 背包   | 容量、物品列表  | 超出容量不能拾取 |
| 声呐   | 扫描隐藏资源   | 有视觉反馈    |
| 氧气   | 倒计时      | 归零触发失败   |
| 船体   | 碰撞损伤     | 归零触发失败   |
| 危险生物 | 巡逻、追逐、脱离 | 可以成功躲避   |
| 撤离   | 手动返航     | 成功结算     |
| 经营   | 资金、三种升级  | 升级后属性改变  |
| 存档   | 现金、升级、图鉴 | 刷新页面后仍保留 |

P1 · 有时间再做

- 声呐脉冲波纹 Shader。
- 深海漂浮粒子。
- 潜艇探照灯动态光照。
- 物品品质特效。
- 结算动画。
- 随机事件。
- 图鉴和首次发现奖励。
- 音效和背景音乐。
- 中英文切换。

P2 · 本次冻结

- 多人联机。
- 多艘潜艇。
- 多海域。
- 复杂剧情。
- 船员管理。
- 动态市场。
- 复杂物理。
- 完整科技树。
- 实时 AI 对话。
- 复杂生物生态。

**不要在比赛版本中开发 P2。**

## **4.1 第一局的完整体验脚本**

为了保证玩家能在短时间内理解玩法，第一局应该有经过设计的内容。

| 阶段    | 时间        | 事件         |
| ----- | --------- | ---------- |
| 下潜    | 0～20 秒    | 潜艇进入海底     |
| 初次探索  | 20～60 秒   | 发现废料和第一个沉船 |
| 第一次打捞 | 60～90 秒   | 获取黄金怀表     |
| 危险出现  | 90～120 秒  | 鲛鱼类危险生物出现  |
| 高价值诱惑 | 120～160 秒 | 声呐发现未知遗物   |
| 撤离抉择  | 160～200 秒 | 氧气不足，选择撤退  |
| 结算    | 200～240 秒 | 统计收益、升级潜艇  |

这里有个重要的技术设计：

第一局采用引导式种子地图，后续才完全随机。

这样玩家一定能体验到核心玩法，同时又不会让所有局都变成固定流程。

# **5. Godot 项目架构**

## **5.1 技术决策**

**Godot 4.x**

确定

使用 GDScript，面向 Web 导出。

- 渲染模式：Compatibility
- Web 导出：Single Thread
- 逻辑：GDScript
- 地图：TileMapLayer + 程序化摆放
- UI：Control
- 数据：JSON / Resource
- 存档：user:// 本地存储
- Shader：CanvasItem Shader
- 音频：AudioStreamPlayer

特别提醒：Godot 4 的 C# 项目不能直接导出 Web；4.3 起支持单线程 Web 导出，能减少跨域隔离和服务器响应头方面的部署麻烦。我们采用 GDScript + 单线程导出。

[image](https://www.google.com/s2/favicons?domain=https://docs.godotengine.org\&sz=32)

Godot Engine (latest) documentation in English+1



不要为了追求复杂 3D 效果使用 Forward+。这个项目的核心是 2D 画面，Compatibility 足够。

## **5.2 完整目录结构**

我建议采用轻量模块化架构，不要过度抽象。

```
abyss_salvage/
│
├── project.godot
├── README.md
├── export_presets.cfg
│
├── scenes/
│   ├── main/
│   │   └── Main.tscn
│   │
│   ├── menu/
│   │   └── MainMenu.tscn
│   │
│   ├── base/
│   │   └── CompanyBase.tscn
│   │
│   ├── dive/
│   │   ├── DiveScene.tscn
│   │   ├── Submarine.tscn
│   │   ├── LootItem.tscn
│   │   ├── SonarEffect.tscn
│   │   └── Creature.tscn
│   │
│   └── ui/
│       ├── DiveHUD.tscn
│       ├── Inventory.tscn
│       ├── ResultPanel.tscn
│       └── UpgradePanel.tscn
│
├── scripts/
│   ├── autoload/
│   │   ├── GameManager.gd
│   │   ├── SaveManager.gd
│   │   └── AudioManager.gd
│   │
│   ├── dive/
│   │   ├── SubmarineController.gd
│   │   ├── DiveManager.gd
│   │   ├── MapGenerator.gd
│   │   ├── LootGenerator.gd
│   │   ├── CreatureAI.gd
│   │   └── SonarController.gd
│   │
│   ├── economy/
│   │   └── EconomyManager.gd
│   │
│   └── ui/
│       ├── DiveHUD.gd
│       ├── Inventory.gd
│       └── ResultPanel.gd
│
├── data/
│   ├── items.json
│   ├── upgrades.json
│   └── events.json
│
└── assets/
    ├── sprites/
    ├── textures/
    ├── shaders/
    ├── fonts/
    └── audio/
```

这份目录是目标结构，不要求第一轮一次生成所有文件。优先只建立实际使用的文件。

## **5.3 场景节点结构**

### **DiveScene.tscn**

```
DiveScene (Node2D)
│
├── WorldEnvironment
│
├── World (Node2D)
│   ├── Terrain (TileMapLayer)
│   ├── Obstacles (Node2D)
│   ├── Wrecks (Node2D)
│   ├── LootContainer (Node2D)
│   ├── Creatures (Node2D)
│   └── ExtractionPoint (Area2D)
│
├── Submarine (CharacterBody2D)
│   ├── Sprite2D
│   ├── CollisionShape2D
│   ├── Light2D
│   ├── SalvageArea (Area2D)
│   ├── SonarOrigin (Marker2D)
│   └── Camera2D
│
├── Effects (Node2D)
│   ├── Particles
│   ├── SonarWaves
│   └── FloatingDebris
│
└── UI (CanvasLayer)
    ├── DiveHUD
    ├── Inventory
    ├── WarningPanel
    ├── PausePanel
    └── ResultPanel
```

### **自动加载模块**

| 模块           | 职责          |
| ------------ | ----------- |
| GameManager  | 当前游戏状态、场景切换 |
| SaveManager  | 存档、读取、版本管理  |
| AudioManager | 音效和音乐       |

不要再增加全局单例。

特别是 EconomyManager、LootGenerator、CreatureAI，应该由场景管理器持有，而不是全部设置成 Autoload。

## **5.4 核心数据结构**

所有物品采用数据驱动。

例如 `items.json`：

```
{
  "scrap_metal": {
    "name": "废铁",
    "rarity": "common",
    "value": 80,
    "size": 1
  },
  "gold_watch": {
    "name": "黄金怀表",
    "rarity": "rare",
    "value": 900,
    "size": 1
  },
  "ancient_relic": {
    "name": "未知遗物",
    "rarity": "legendary",
    "value": 6000,
    "size": 1
  }
}
```

游戏状态：

```
var player_data = {
    "cash": 1000,
    "debt": 5000,
    "upgrades": {
        "oxygen": 0,
        "sonar": 0,
        "arm": 0
    },
    "discovered_items": [],
    "runs_completed": 0
}
```

单局数据：

```
var dive_data = {
    "seed": 0,
    "oxygen": 240.0,
    "hull": 100.0,
    "cargo": [],
    "loot_value": 0,
    "distance": 0.0,
    "status": "diving"
}
```

注意：本局战利品和永久资产必须分开存储。

不能在游戏运行过程中把尚未撤离的战利品直接写入永久现金，否则死亡惩罚就失去意义。

## **5.5 核心游戏状态机**

\#chatgpt-mermaid-\_r_2vl\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_2vl\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_2vl\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_2vl\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_2vl\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_2vl\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_2vl\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_2vl\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_2vl\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_2vl\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_2vl\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_2vl\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_2vl\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_2vl\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_2vl\_ p{margin:0;}#chatgpt-mermaid-\_r_2vl\_ defs [id$="-barbEnd"]{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_2vl\_ g.stateGroup text{fill:rgb(31, 78, 148);stroke:none;font-size:10px;}#chatgpt-mermaid-\_r_2vl\_ g.stateGroup text{fill:rgb(237, 237, 237);stroke:none;font-size:10px;}#chatgpt-mermaid-\_r_2vl\_ g.stateGroup .state-title{font-weight:bolder;fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_2vl\_ g.stateGroup rect{fill:rgb(9, 23, 44);stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_2vl\_ g.stateGroup line{stroke:rgb(175, 175, 175);stroke-width:1;}#chatgpt-mermaid-\_r_2vl\_ .transition{stroke:rgb(175, 175, 175);stroke-width:1;fill:none;}#chatgpt-mermaid-\_r_2vl\_ .stateGroup .composit{fill:transparent;border-bottom:1px;}#chatgpt-mermaid-\_r_2vl\_ .stateGroup .alt-composit{fill:#e0e0e0;border-bottom:1px;}#chatgpt-mermaid-\_r_2vl\_ .state-note{stroke:rgb(58, 132, 63);fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_2vl\_ .state-note text{fill:rgb(237, 237, 237);stroke:none;font-size:10px;}#chatgpt-mermaid-\_r_2vl\_ .stateLabel .box{stroke:none;stroke-width:0;fill:rgb(9, 23, 44);opacity:0.5;}#chatgpt-mermaid-\_r_2vl\_ .edgeLabel .label rect{fill:rgb(9, 23, 44);opacity:0.5;}#chatgpt-mermaid-\_r_2vl\_ .edgeLabel{background-color:rgb(0, 0, 0);text-align:center;}#chatgpt-mermaid-\_r_2vl\_ .edgeLabel p{background-color:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_2vl\_ .edgeLabel rect{opacity:0.5;background-color:rgb(0, 0, 0);fill:rgb(0, 0, 0);}#chatgpt-mermaid-\_r_2vl\_ .edgeLabel .label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_2vl\_ .label div .edgeLabel{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_2vl\_ .stateLabel text{fill:rgb(237, 237, 237);font-size:10px;font-weight:bold;}#chatgpt-mermaid-\_r_2vl\_ .node circle.state-start{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_2vl\_ .node .fork-join{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_2vl\_ .node circle.state-end{fill:rgb(31, 78, 148);stroke:transparent;stroke-width:1.5;}#chatgpt-mermaid-\_r_2vl\_ .end-state-inner{fill:transparent;stroke-width:1.5;}#chatgpt-mermaid-\_r_2vl\_ .node rect{fill:rgb(9, 23, 44);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_2vl\_ .node polygon{fill:rgb(9, 23, 44);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_2vl\_ [id$="-barbEnd"]{fill:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_2vl\_ .statediagram-cluster rect{fill:rgb(9, 23, 44);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_2vl\_ .cluster-label,#chatgpt-mermaid-\_r_2vl\_ .nodeLabel{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_2vl\_ .statediagram-cluster rect.outer{rx:5px;ry:5px;}#chatgpt-mermaid-\_r_2vl\_ .statediagram-state .divider{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_2vl\_ .statediagram-state .title-state{rx:5px;ry:5px;}#chatgpt-mermaid-\_r_2vl\_ .statediagram-cluster.statediagram-cluster .inner{fill:transparent;}#chatgpt-mermaid-\_r_2vl\_ .statediagram-cluster.statediagram-cluster-alt .inner{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_2vl\_ .statediagram-cluster .inner{rx:0;ry:0;}#chatgpt-mermaid-\_r_2vl\_ .statediagram-state rect.basic{rx:5px;ry:5px;}#chatgpt-mermaid-\_r_2vl\_ .statediagram-state rect.divider{stroke-dasharray:10,10;fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_2vl\_ .note-edge{stroke-dasharray:5;}#chatgpt-mermaid-\_r_2vl\_ .statediagram-note rect{fill:rgb(48, 48, 48);stroke:rgb(58, 132, 63);stroke-width:1px;rx:0;ry:0;}#chatgpt-mermaid-\_r_2vl\_ .statediagram-note rect{fill:rgb(48, 48, 48);stroke:rgb(58, 132, 63);stroke-width:1px;rx:0;ry:0;}#chatgpt-mermaid-\_r_2vl\_ .statediagram-note text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_2vl\_ .statediagram-note .nodeLabel{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_2vl\_ .statediagram .edgeLabel{color:red;}#chatgpt-mermaid-\_r_2vl\_ [id$="-dependencyStart"],#chatgpt-mermaid-\_r_2vl\_ [id$="-dependencyEnd"]{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);stroke-width:1;}#chatgpt-mermaid-\_r_2vl\_ .statediagramTitleText{text-anchor:middle;font-size:18px;fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_2vl\_ [data-look="neo"].statediagram-cluster rect{fill:rgb(9, 23, 44);stroke:url(#chatgpt-mermaid-\_r_2vl\_-gradient);stroke-width:1;}#chatgpt-mermaid-\_r_2vl\_ [data-look="neo"].statediagram-cluster rect.outer{rx:5px;ry:5px;filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_2vl\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_2vl\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_2vl\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_2vl\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_2vl\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_2vl\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_2vl\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_2vl\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_2vl\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_2vl\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_2vl\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_2vl\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_2vl\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_2vl\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_2vl\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_2vl\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_2vl\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_2vl\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}MainMenuBasePreparingDivingExploringSalvagingDangerFailedExtractingResult

特别注意：

- 只有 Result → Base 才结算永久资产。
- 主动撤离必须判断是否真的到达撤离点。
- 死亡不能被当作成功撤离。
- 暂停时必须停止氧气消耗和危险生物 AI。
- 场景切换时必须清理本局临时数据。

# **6. 视觉和音效设计**

这是比赛展示最重要的一环。

单纯把潜艇、物品和怪物放在深蓝背景上，不足以让人惊艳。

我建议采用「深海工业探索纪录片」的美术方向。

## **6.1 视觉分层**

[Feed the Deep on Steam](https://images.openai.com/static-rsc-4/fJ0UbRmtowJcVyTrSg3yZHrxvPiM-Ctivbb8c9Qhtq0Hzmlr0xcRewxO8WMuFWwsVR8j0DCMGl4WhZjoLcWyI8brJQTvtx7FMoMEIdM4ZNEbQNLv-5JK1wl9_xVqqy47xr6_EuIPyO1G-bC9nHx_XMlus5tAu90rXGUMH10-aIA?purpose=inline)

[store.steampowered.com](https://store.steampowered.com/app/2332260/Feed_the_Deep/?utm_source=chatgpt.com)

画面分成五层：

1. 背景：深海渐变、海底地貌。
2. 环境：漂浮颗粒、海草、岩石。
3. 主体：潜艇、沉船、打捞物品。
4. 动态：探照灯、声呐、泡泡、危险生物。
5. 后期：暗角、雾效、颜色调节。

## **6.2 颜色规范**

| 用途   | 色彩        |
| ---- | --------- |
| 深海背景 | `#071722` |
| 中层海水 | `#0B2C3B` |
| 探照灯  | `#D6EAF0` |
| 工业警示 | `#F2B84B` |
| 危险提示 | `#E45C4C` |
| 普通物品 | `#A7B7BC` |
| 稀有物品 | `#57D6C5` |
| 传说物品 | `#D9AEFF` |

## **6.3 三个必须做好的视觉瞬间**

**瞬间一：声呐扫描**

[Sunless Sea plunging underwater for its Zubmariner DLC | PC Gamer](https://images.openai.com/static-rsc-4/dMKNFYLAmnG3PdwbqvL8yWt_diu3HX2MPN0HNfMVzh3hVMuShxH2rJS7MXe5ImEQs3_mX0p0jX9tVlYRHXuLEmZdupHYo-V4YB8NB_lKfGo4vPtu-2Syh_DbdwG_I7D50n4AVJf6dZKd1FQQHKXNK1ZZvJLbugGmy1XxHm85EHw?purpose=inline)

[pcgamer.com](https://www.pcgamer.com/sunless-sea-plunging-underwater-for-its-zubmariner-dlc/?utm_source=chatgpt.com)

黑暗中出现扩散的声呐波纹，沉船和隐藏资源短暂显现。

**瞬间二：发现传说遗物**

[21 Relics of the Ocean | Grandline](https://images.openai.com/static-rsc-4/kcgCiwz0LpG99YbWnw1NfmedutoFW-chhQ4DCkbrm9sXhvEdt1kTeMJ4m3JcAQsoJ7VIcM1o5iAAFIEBcMFzX4Oi6_yAUAD2e_Yz5B6xvJ_Xm0-04wAO-ijtC53Ds9hTcSYadC-4yzzzSpRC-9jwqEx-UE6Yl9rL0WfhM-FTS_Q?purpose=inline)

[relic.grandline.world](https://relic.grandline.world/?utm_source=chatgpt.com)

环境音突然降低，物品从黑暗中浮现，金色粒子环绕。

**瞬间三：深渊追逐**

[Atlantis — RODERY STUDIO](https://images.openai.com/static-rsc-4/QqzDB1D8ztP-r0xoC-uMljX5Kl-oFTlHcXhlFpvtkmKzk455K95mzHiFGxB46sgQG3Ae43qoY1w8JAlTzSPw_Smwgnd-CoQK37nremd6ic1LGZpUVi7Ch-AUQKC5iBnjQXKm_NuPgSKyNAAcIgqIj7MlM04GvjRgBqonBhkLboE?purpose=inline)

[roderystudio.com](https://www.roderystudio.com/immersive-art/atlantis?utm_source=chatgpt.com)

巨大的生物从屏幕边缘出现，玩家必须关闭探照灯、使用推进器逃脱。

第三个瞬间特别重要：**让玩家感觉到自己很渺小。**

# **7. 开发执行计划**

这里需要区分两个目标：

- 比赛 Demo：短时间做出完整、有视觉冲击、可玩的作品。
- Steam 正式版：后续逐步扩展内容和系统。

**不能用正式版的工作量要求比赛 Demo。**

按照目前距离活动截止的时间，建议按约 8 小时冲刺规划。活动要求使用 DeepSeek V4.1 Flash 1214 创作、公开发布作品并提交帖子链接，且保留开发过程记录。

[image](https://www.google.com/s2/favicons?domain=https://vibefriends.com\&sz=32)

VibeFriends



## **7.1 冲刺时间表**

## **比赛版开发冲刺**

1. **第 0 阶段：项目初始化｜20 分钟**
   - 创建 Godot 项目。
   - 创建主场景。
   - 配置 Compatibility。
   - 配置 Web 单线程导出。
   - 导出空白网页并验证能够运行。

   验收：浏览器成功启动
2. **第 1 阶段：潜艇与地图｜60 分钟**
   - 潜艇八方向移动。
   - 鼠标转向。
   - 相机跟随。
   - 障碍物碰撞。
   - 一张完整海底地图。

   验收：可以自由驾驶
3. **第 2 阶段：打捞系统｜60 分钟**
   - 生成 6～10 种物品。
   - 鼠标打捞。
   - 货舱容量。
   - 物品价值。
   - 打捞反馈动画。

   验收：可以发现、拾取和管理物品
4. **第 3 阶段：生存与撤离｜50 分钟**
   - 氧气倒计时。
   - 船体耐久。
   - 撤离点。
   - 死亡和失败。
   - 结算战利品。

   验收：完整跑通一局
5. **第 4 阶段：声呐与危险｜50 分钟**
   - 声呐扫描动画。
   - 隐藏资源显示。
   - 危险生物巡逻。
   - 追逐和脱离。

   验收：玩家需要主动规避危险
6. **第 5 阶段：经营成长｜50 分钟**
   - 结算页面。
   - 资金。
   - 三种升级。
   - 本地存档。
   - 再次下潜。

   验收：可以完成第二局
7. **第 6 阶段：视觉精修｜60 分钟**
   - 探照灯。
   - 海底粒子。
   - 声呐 Shader。
   - UI 精修。
   - 音效。
   - 开场和结算动画。

   验收：录屏具有展示效果
8. **第 7 阶段：发布｜40 分钟**
   - Web 导出。
   - 浏览器测试。
   - 部署。
   - 录制视频。
   - 社交媒体发布。
   - 提交比赛链接。

   验收：公开作品可以访问

如果时间不够，优先保证第 1～3 阶段和第 7 阶段，不能为了粒子效果牺牲完整游戏循环。

## **7.2 开发过程的验收标准**

不要用「代码写完了」作为验收。

必须用实际游戏行为验收。

**开发验收清单**

# **0/12**

浏览器能够正常加载游戏

基础

潜艇能够移动、转向和碰撞

基础

能够发现并打捞物品

核心

货舱满载时不能继续拾取

核心

氧气归零能够触发失败

核心

能够到达撤离点并结算

核心

危险生物能够追逐玩家

玩法

声呐可以显示隐藏资源

玩法

能够购买升级并再次下潜

成长

刷新浏览器后永久进度保留

存档

网页端键盘操作正常

发布

手机触控基本可用

发布

重置验收状态

# **8. 比赛版与正式版的区别**

不要在比赛版本里承诺尚未实现的功能。

| 系统   | 比赛版    | Steam 正式版 |
| ---- | ------ | --------- |
| 海域   | 1 个    | 5～8 个     |
| 潜艇   | 1 艘    | 5 艘以上     |
| 地图   | 模板随机化  | 模块化程序生成   |
| 物品   | 10 种   | 60 种以上    |
| 危险生物 | 1 种    | 10 种以上    |
| 升级   | 3 种    | 完整科技树     |
| 公司经营 | 基础资金系统 | 完整经营系统    |
| 事件   | 3 种    | 50 种以上    |
| 剧情   | 少量线索   | 深海主线剧情    |
| 存档   | 浏览器本地  | 多存档、云存档   |

正式版可以逐步形成三个游戏阶段：

[Explorer's Descent by Briskled](https://images.openai.com/static-rsc-4/YKpJ2OLvOiToiOgOslIpM43vD9leVyMESLV6cnLEV_VsN-Cn9JwEklEMl-58CJuC7QxPm-bTfz3WrkIr7pgjr8XeoRs9WwAYQS7drh4eVqBYYJn8M16YDSsMHR5XYdlrBh9sTZgt991m_0hmkF6kKAksxHWbxVQufzyfnBe8wm8?purpose=inline)

**第一阶段：海底淘金**

探索、打捞、撤离、升级。

比赛 MVP

[Re: Weekly Challenge - Underwater scene - Page 6 - Adobe Product Community - 14862932](https://images.openai.com/static-rsc-4/EEibjMNNWKCZYDc1pZqwFDjbVEXTQ3cG1YjhXzP0oCCg_McdNZklYARXrSDK2JwHz0zfvKbY8tdjHGqVWJfXpGnbb_hlhx-9C-8I96mQUq6nNdyAnZV0U5xZ_KiamVMUNu0JHr-kxi7GMnS96x7nFnhFP0t7p6BT1p4RvY8pcvY?purpose=inline)

**第二阶段：深海企业**

多潜艇、船员、科技、市场和公司扩建。

[A diver in a futuristic suit explores a sunken city in the depths of the ocean. Gigantic buildings c - Arthub.ai](https://images.openai.com/static-rsc-4/-RvJUJOrviH88_J36ECDdZurz75RzuPpGtps-Pxe7pAeHmLK8aIS3QE952BWB5mLXg0OiT403428TVBBG825f_R6Aw_peSuYLLfM8oofhAMHVP1WVGxv45cRQlbtfStYg_ao9hO5y0T91SC6rYMFBnPFJww6BBwoZw3yqXSds5c?purpose=inline)

**第三阶段：深渊真相**

未知文明、深海异化、危险生态和剧情探索。

## **9. 商业化和后续产品路线**

我的建议是先免费发布 Web Demo，验证玩家是否愿意重复游玩，再决定是否投入 Steam 正式版。

不要一开始就把商业模式设计成内购。

### **第一阶段：Web Demo**

目标：

- 获得真实玩家反馈。
- 验证平均单局时长。
- 观察第二局开始率。
- 观察玩家最喜欢哪些物品和升级。
- 收集玩家希望增加的功能。

### **第二阶段：Steam Early Access**

初步定价假设：¥38～48。

正式版核心内容：

- 多海域。
- 多潜艇。
- 深海生态。
- 遗迹探索。
- 装备构筑。
- 公司成长。

### **第三阶段：内容扩展**

- 深海遗迹 DLC。
- 新潜艇和装备。
- 特殊海域。
- 挑战模式。
- 创意工坊支持。

真正值得观察的商业指标不是 Demo 下载量，而是玩家在完成第一局之后，是否愿意继续玩，以及是否愿意购买更完整的版本。

# **10. 给 Codex / DeepSeek 的执行总指令**

我建议让 DeepSeek V4.1 Flash 1214 作为主要代码生成模型，Codex 负责执行、运行、检查和修复。

下面这段可以直接交给你的开发 Agent。

# ABYSS SALVAGE INC. — 开发执行总任务

你现在是本项目的主程、游戏设计师和技术负责人。

请直接开发一款可在浏览器运行的 2D Top-down Roguelite 游戏。

## 一、项目定位

名称：ABYSS SALVAGE INC.\
中文名：深渊打捞局

核心玩法：\
驾驶潜艇探索深海，打捞资源，躲避危险，管理氧气和船体耐久，在安全撤离后出售战利品并升级潜艇。

视角：2D 俯视角。\
引擎：Godot 4.x。\
语言：GDScript。\
目标平台：Web。\
渲染模式：Compatibility。\
Web 导出：Single Thread。

## 二、设计约束

- 不做主动战斗。
- 不做多人联机。
- 不做复杂物理模拟。
- 不做实时 AI 对话。
- 不使用付费 API。
- 不依赖外部网络资源。
- 不增加不必要的第三方依赖。
- 所有单局数据与永久资产分离。
- 失败不清空已获得的永久升级。

## 三、必须实现的玩法

1. 潜艇八方向移动和鼠标转向。
2. 相机跟随。
3. 海底地图和障碍物。
4. 随机资源分布。
5. 物品打捞与货舱管理。
6. 声呐扫描和隐藏资源发现。
7. 氧气倒计时。
8. 船体耐久。
9. 危险生物巡逻和追逐。
10. 安全撤离和失败结算。
11. 公司资金。
12. 氧气舱、声呐、机械臂升级。
13. 本地存档。
14. 再次下潜。

## 四、数值基准

潜艇：

- 速度 190px/s。
- 氧气 240 秒。
- 船体 100。
- 货舱 8 格。
- 声呐范围 320px。
- 机械臂距离 85px。
- 推进器持续 1.2 秒，冷却 10 秒。

初始现金 1000。\
初始债务 5000。

物品至少 10 种，拥有不同价值、稀有度和占格。

危险生物至少 1 种，具有巡逻、警戒、追逐、搜索和返回状态。

## 五、视觉要求

风格：\
深海工业科幻、2D 俯视角、克制的恐怖氛围。

重点制作：

- 黑暗海水。
- 潜艇探照灯。
- 漂浮颗粒。
- 声呐波纹。
- 沉船残骸。
- 稀有物品光效。
- 危险生物的巨大阴影。
- 工业风 HUD。

避免廉价霓虹和普通手游 UI。

## 六、开发原则

第一优先级：完整游戏循环。\
第二优先级：操作手感。\
第三优先级：视觉表现。\
第四优先级：额外内容。

不要一次生成全部代码。

分阶段直接操作项目文件，每完成一个阶段都要运行和验证。

每个阶段报告：

1. 完成了什么。
2. 修改了哪些文件。
3. 如何验证。
4. 仍然存在什么问题。

不要重复输出完整源码。\
不要为了抽象而增加类。\
不要擅自改变已确定的核心设计。\
不要在没有验证的情况下宣称功能完成。

## 七、交付标准

必须提供：

- 完整 Godot 工程。
- 可运行的 Web 导出版本。
- README。
- 操作说明。
- 本地存档。
- 一次完整的下潜、打捞、撤离、结算、升级、再次下潜流程。

先验证最小 Web 导出，再开发游戏。

现在开始执行，不要停留在设计讨论阶段。

# **11. 最终开发决策**

# **ABYSS SALVAGE INC.**

[Tech Turtles / The Subminer](https://images.openai.com/static-rsc-4/GCShFc7SpNq2t9CJPvaSnrmmRctcZ2ld88UK8y6PAnF009xVZ0bEUIGP-BC82Zk4g7bacBcRWlp7BRnzXITWq2XiAOgfex-BxEVNo388_On5CeexRfZDsPzVtauBtwzKRYtgVQCBY2YFKkp7DnZzfBGPs805DdKTTSZ2J3Ibtw0?purpose=inline)

[techturtlesgames.com](https://techturtlesgames.com/?utm_source=chatgpt.com)

设计已锁定

| 项目   | 最终方案        |
| ---- | ----------- |
| 游戏类型 | Roguelite   |
| 核心玩法 | 打捞、躲避、撤离    |
| 视角   | 2D Top-down |
| 引擎   | Godot 4.x   |
| 语言   | GDScript    |
| 平台   | Web         |
| 核心循环 | 4～8 分钟      |
| 美术   | 深海工业科幻      |
| 商业方向 | Steam 买断制   |
| 比赛目标 | 可玩的完整 Demo  |

**最重要的开发原则：先让玩家舍不得撤离，再让玩家舍不得离开游戏。**

我的最后一个建议：不要把这次 Demo 做成一张普通的深海地图加几个拾取物。

一定要把「声呐发现未知目标 → 靠近沉船 → 捞到珍贵遗物 → 巨大危险逼近 → 惊险撤离 → 回基地升级」这条体验打磨完整。

这才是《深渊打捞局》真正值得让人记住的东西。

官方技术参考：[Godot Web 导出文档](https://docs.godotengine.org/en/latest/tutorials/export/exporting_for_web.html?highlight=webgl\&utm_source=chatgpt.com)；[VibeFriends 活动规则与投稿入口](https://vibefriends.com/creators/campaigns/deepseek-v4-1-flash-1214?utm_source=chatgpt.com)。
