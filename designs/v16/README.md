# v16 · 松果工作台（37 屏设计稿）

> **一句话：给「衡文点墨 HARNESS」重画一套方向 C · 松果工作台界面——37 屏静态 HTML（1440×900，一屏排完），全部用真 `<a href>` 可点、每条子页能回上一级，共用 `common.css` 设计系统与 `common.js` 壳注入。**

依据：`designs/v16/BRIEF.md`、`designs/v16/screens.json`、`designs/v16/common.css`、`designs/v16/common.js`、`designs/v16/00-勘察/页面与跳转清单.md`。设计令牌、壳组件、图标与红线见同目录 `设计规范.md`。

---

## 1. 层级：级 0 → 工作区首页 → 各面 → 子页

按 `screens.json` 的 `screens[].parent` 字段排（`entry = home.html`；无壳 14 屏、有壳 23 屏；`routeKeys` 覆盖 19/19 条路由，见 `00-勘察/页面与跳转清单.md` §7）。横向并联入口见 §2 入口闭合表。

```text
home.html                         级 0 首页（entry · 无壳 · routeKeys index）｜ 工作区列表 + 整屏 AI 对话
├─ onboard.html                   首启引导（无壳 · parent home.html）
├─ bootfail.html                  启动失败 / 读取中（无壳 · parent home.html）
├─ airun.html                     AI 执行 · 思考搜课（无壳 · parent home.html）
│   ├─ aiintake.html              AI 执行 · 核时长入库（无壳 · parent home.html）
│   │   └─ aiask.html             AI 提问卡（无壳 · parent home.html）
│   │        └─ aiconfirm.html    AI 需确认（无壳 · parent home.html）
│   │             └─ aiplan.html  AI 方案文档（无壳 · parent home.html）
│   │                  └─ aibuild.html   AI 造物层（有壳 face today · parent today.html）
│   ├─ aistop.html                AI 停止（无壳 · parent home.html）
│   └─ aioffline.html             AI 断网 / 模型不可用（无壳 · parent home.html）
└─ today.html                     工作区首页 · 今日 · 工作区对话整屏页（有壳 face today · parent home.html · routeKeys today）
    ├─ todayplan.html             今日安排（有壳 face today · parent today.html）
    ├─ courses.html               课堂面 · 课程库（parent today.html）
    │   └─ coursehome.html        课堂面 · 课程主页（parent courses.html）
    │        └─ classroom.html    课堂面 · 课堂（parent coursehome.html）
    │             ├─ askclassroom.html   提问抽屉 · 课堂 32:10（parent classroom.html）
    │             ├─ canvas.html         资料 · 画布库（parent classroom.html）
    │             │   └─ canvasedit.html 画布 · 编辑（parent canvas.html）
    │             └─ shots.html          资料 · 截图库（parent classroom.html）
    ├─ practice.html              练习面 · 练习（parent today.html）
    │   ├─ explain.html           讲题（parent practice.html）
    │   ├─ askpractice.html       提问抽屉 · 练习第 3 题（parent practice.html）
    │   ├─ vocab.html             背单词（parent practice.html）
    │   ├─ practicerun.html       练习 · 做题（无壳 · parent practice.html · routeKeys practice）
    │   └─ exam.html              考场（parent practice.html）
    │       └─ examrun.html       考场 · 作答（无壳 · parent exam.html · routeKeys exam）
    │           └─ examresult.html 考场 · 结果（无壳 · parent examrun.html · routeKeys exam）
    ├─ notesall.html              资料 · 笔记（全部课）（parent today.html）
    │   └─ notes.html             资料 · 笔记（这一门课）（parent notesall.html）
    ├─ writing.html               资料 · 作文（parent today.html）
    ├─ schedule.html              计划与数据 · 课表（parent today.html）
    ├─ stats.html                 计划与数据 · 统计（parent today.html）
    ├─ skills.html                计划与数据 · 技能中心（parent today.html）
    ├─ haloflux.html              计划与数据 · 光环（无壳整屏 · parent today.html）
    ├─ search.html                全局 · 搜索（parent today.html）
    └─ agent.html                 全局 · 设置（parent today.html）
```

- 级 0 首页及其状态屏无壳（不写 `#topbar`，不注入顶栏与侧栏）；`aibuild.html` 虽在首页 AI 流程里，但本身有壳（`face=today`，`parent=today.html`）。
- `haloflux.html` 无壳整屏（`App.tsx:566-569` 口径），但它是左栏 `nav` 的一项，由 `common.js` 注入到 23 个有壳屏的左侧栏。
- 级 0 侧栏之外的「工作区首页」= `today.html`（今日，`routeKeys today`）；它是工作区对话整屏页，卡片看板态是 `todayplan.html`（同 `routeKeys today`）。v15 的 `overview.html` 不造（`00-勘察/页面与跳转清单.md` §1 判定 2）。
- 「画布」两态同路由 `canvas`：`canvas.html`（库）+ `canvasedit.html`（编辑）；「今日」两态同路由 `today`：`today.html` + `todayplan.html`。

---

## 2. 入口闭合表（全部 37 屏）

规则来源：`screens.json` 的 `screens[].parent` / `mustLink[]`（77 条）/ `shellLinks[]`（17 项）/ `nav[]`（4 组 16 项），以及 `common.js:53-78`（左栏 `NAV`）、`common.js:94-103`（顶栏四角）。

- **左栏 16 项 + 顶栏**由 `common.js` 注入到全部 **23 个有壳屏**：左栏 16 项 `nav` 全部（含 `home.html`、`today.html`、`haloflux.html` 等）；顶栏四角 = 品牌 `墨` → `home.html`、问点墨 → `today.html`、搜索 pill / `Ctrl/Cmd + K` → `search.html`、头像 `墨` → `agent.html`。
- `search.html` 不在左栏 `nav`，仅由顶栏搜索 pill / 快捷键进入（在 `shellLinks` 里）；它自己是有壳屏，同样注入上述左栏与顶栏。
- **14 个无壳屏**不注入 `shellLinks`，入口只靠 `mustLink` 或（`home.html`、`haloflux.html`）由 23 个有壳屏的左栏注入；`home.html` 另是 `entry` 与顶栏品牌目标。
- 下表「上一级」= `screens.json` 的 `parent`；「入口」列全。

| # | 屏（id · 文件） | 壳 / face | 上一级 `parent` | 入口（按 screens.json 的 mustLink / shellLinks / nav） |
|---:|---|---|---|---|
| 1 | `home`<br>`home.html` | 无 | — | `entry`（根）；shellLinks 注入（23 个有壳屏）：左栏 开始 › 首页（组内第1项，icon `home`） + 顶栏品牌 `墨`（`common.js:94`）；mustLink：onboard.html、bootfail.html |
| 2 | `onboard`<br>`onboard.html` | 无 | `home.html` | mustLink：home.html |
| 3 | `bootfail`<br>`bootfail.html` | 无 | `home.html` | mustLink：home.html |
| 4 | `today`<br>`today.html` | 有<br>face `today` | `home.html` | shellLinks 注入（23 个有壳屏）：左栏 开始 › 今日（组内第2项，icon `today`） + 顶栏「问点墨」（`common.js:101`）；mustLink：home.html、askpractice.html、askclassroom.html、vocab.html、writing.html、skills.html、haloflux.html |
| 5 | `todayplan`<br>`todayplan.html` | 有<br>face `today` | `today.html` | mustLink：today.html |
| 6 | `airun`<br>`airun.html` | 无 | `home.html` | mustLink：home.html、aistop.html、aioffline.html |
| 7 | `aiintake`<br>`aiintake.html` | 无 | `home.html` | mustLink：airun.html |
| 8 | `aiask`<br>`aiask.html` | 无 | `home.html` | mustLink：aiintake.html |
| 9 | `aiconfirm`<br>`aiconfirm.html` | 无 | `home.html` | mustLink：aiask.html |
| 10 | `aiplan`<br>`aiplan.html` | 无 | `home.html` | mustLink：aiconfirm.html |
| 11 | `aibuild`<br>`aibuild.html` | 有<br>face `today` | `today.html` | mustLink：aiplan.html |
| 12 | `aioffline`<br>`aioffline.html` | 无 | `home.html` | mustLink：airun.html |
| 13 | `aistop`<br>`aistop.html` | 无 | `home.html` | mustLink：airun.html |
| 14 | `askpractice`<br>`askpractice.html` | 有<br>face `practice` | `practice.html` | mustLink：practice.html |
| 15 | `askclassroom`<br>`askclassroom.html` | 有<br>face `classroom` | `classroom.html` | mustLink：classroom.html |
| 16 | `courses`<br>`courses.html` | 有<br>face `courses` | `today.html` | shellLinks 注入（23 个有壳屏）：左栏 学习 › 课程库（组内第2项，icon `courses`）；mustLink：todayplan.html、coursehome.html、stats.html |
| 17 | `coursehome`<br>`coursehome.html` | 有<br>face `courses` | `courses.html` | mustLink：classroom.html、courses.html |
| 18 | `classroom`<br>`classroom.html` | 有<br>face `classroom` | `coursehome.html` | shellLinks 注入（23 个有壳屏）：左栏 学习 › 课堂（组内第1项，icon `classroom`）；mustLink：todayplan.html、askclassroom.html、practice.html、explain.html、courses.html、coursehome.html、schedule.html、notesall.html、notes.html、canvas.html、shots.html |
| 19 | `explain`<br>`explain.html` | 有<br>face `practice` | `practice.html` | mustLink：practice.html、classroom.html |
| 20 | `practice`<br>`practice.html` | 有<br>face `practice` | `today.html` | shellLinks 注入（23 个有壳屏）：左栏 学习 › 练习（组内第4项，icon `practice`）；mustLink：todayplan.html、askpractice.html、explain.html、vocab.html、practicerun.html、exam.html、classroom.html、coursehome.html、stats.html |
| 21 | `vocab`<br>`vocab.html` | 有<br>face `vocab` | `practice.html` | shellLinks 注入（23 个有壳屏）：左栏 学习 › 背单词（组内第5项，icon `vocab`）；mustLink：todayplan.html、stats.html |
| 22 | `exam`<br>`exam.html` | 有<br>face `exam` | `practice.html` | shellLinks 注入（23 个有壳屏）：左栏 工作台 › 考场（组内第1项，icon `exam`）；mustLink：practice.html、examrun.html |
| 23 | `schedule`<br>`schedule.html` | 有<br>face `schedule` | `today.html` | shellLinks 注入（23 个有壳屏）：左栏 学习 › 课表（组内第3项，icon `schedule`） |
| 24 | `stats`<br>`stats.html` | 有<br>face `stats` | `today.html` | shellLinks 注入（23 个有壳屏）：左栏 工作台 › 统计（组内第2项，icon `stats`）；mustLink：todayplan.html |
| 25 | `skills`<br>`skills.html` | 有<br>face `skills` | `today.html` | shellLinks 注入（23 个有壳屏）：左栏 工作台 › 技能中心（组内第3项，icon `skills`）；mustLink：home.html |
| 26 | `haloflux`<br>`haloflux.html` | 无 | `today.html` | shellLinks 注入（23 个有壳屏）：左栏 工作台 › 光环（组内第4项，icon `halo`） |
| 27 | `notesall`<br>`notesall.html` | 有<br>face `notes` | `today.html` | shellLinks 注入（23 个有壳屏）：左栏 资料 › 笔记（组内第1项，icon `notes`）；mustLink：notes.html |
| 28 | `notes`<br>`notes.html` | 有<br>face `notes` | `notesall.html` | mustLink：classroom.html、notesall.html |
| 29 | `shots`<br>`shots.html` | 有<br>face `shots` | `classroom.html` | shellLinks 注入（23 个有壳屏）：左栏 资料 › 截图库（组内第3项，icon `shots`）；mustLink：askclassroom.html、explain.html、classroom.html |
| 30 | `writing`<br>`writing.html` | 有<br>face `writing` | `today.html` | shellLinks 注入（23 个有壳屏）：左栏 资料 › 作文（组内第4项，icon `writing`） |
| 31 | `canvas`<br>`canvas.html` | 有<br>face `canvas` | `classroom.html` | shellLinks 注入（23 个有壳屏）：左栏 资料 › 画布（组内第2项，icon `canvas`）；mustLink：classroom.html、canvasedit.html |
| 32 | `canvasedit`<br>`canvasedit.html` | 有<br>face `canvas` | `canvas.html` | mustLink：canvas.html |
| 33 | `search`<br>`search.html` | 有<br>face `` | `today.html` | shellLinks 注入（23 个有壳屏）：顶栏「搜索」pill + `Ctrl K`（`common.js:102`；`Ctrl/Cmd+K` → `search.html`，`common.js:200-205`） |
| 34 | `agent`<br>`agent.html` | 有<br>face `` | `today.html` | shellLinks 注入（23 个有壳屏）：左栏 工作台 › 设置（组内第5项，icon `settings`） + 顶栏头像 `墨`（`common.js:103`）；mustLink：home.html、aioffline.html、courses.html、schedule.html |
| 35 | `examrun`<br>`examrun.html` | 无<br>face `examrun` | `exam.html` | mustLink：exam.html、examresult.html |
| 36 | `practicerun`<br>`practicerun.html` | 无<br>face `practicerun` | `practice.html` | mustLink：practice.html、explain.html |
| 37 | `examresult`<br>`examresult.html` | 无<br>face `examresult` | `examrun.html` | mustLink：examrun.html、exam.html、explain.html |

**按目标屏汇总（mustLink 入边数，不含 shellLinks 注入；`00-勘察/页面与跳转清单.md` §5）**：`home.html` 2（onboard、bootfail）；`today.html` 7（home、askpractice、askclassroom、vocab、writing、skills、haloflux）；`practice.html` 9（todayplan、askpractice、explain、vocab、practicerun、exam、classroom、coursehome、stats）；`classroom.html` 11（todayplan、askclassroom、practice、explain、courses、coursehome、schedule、notesall、notes、canvas、shots）；其余屏见上表「mustLink」列。`shellLinks` 17 项：`home.html`、`today.html`、`classroom.html`、`courses.html`、`schedule.html`、`practice.html`、`vocab.html`、`notesall.html`、`canvas.html`、`shots.html`、`writing.html`、`exam.html`、`stats.html`、`skills.html`、`haloflux.html`、`agent.html`、`search.html`。

**主链路 `chain`（12 步，`screens.json`）**：`home.html` → `airun.html` → `aiintake.html` → `aiask.html` → `aiconfirm.html` → `aiplan.html` → `aibuild.html` → `today.html` → `todayplan.html` → `classroom.html` → `practice.html` → `explain.html`。

---

## 3. 统一演示数据（`BRIEF.md` §4，全套一字不改）

| 项 | 值 |
|---|---|
| 今天 | 2026-12-17 周四 |
| 考试 | 2027-03-15 · 距 88 天 |
| 每日预算 | 120 分钟 |
| 工作区 | 演示 · 专升本备考 |
| 主课程 | 高等数学 · 28 讲 · 专升本 |
| 当前讲 | **第 4 讲 · 定积分** · 48:20 · 已看到 32:10 |
| 当前题 | ∫₀¹ (2x+1)³ dx = ?　A 8　B 10（正确）　C 12（你选的）　D 16 |
| 错题 | 10 道 |
| 单词 | acquire /əˈkwaɪər/ v. 获得；习得 · 今日待复习 24 词 |
| 数据四数 | 完成 73% · 正确率 78% · 连续 12 天 · 待复习 42 |
| 熟练度 | 熟练 31% · 掌握 42% · 生疏 15% · 未学 12%（136 考点） |
| 打卡 | 本周已打卡 3 天 |
| 本讲练习 | 10 题 · 已做 3 题 |
| 本讲截图 | 42 张 |
| 本讲笔记 | 3 条 |
| 回答耗时 | 90 秒内可答 |

主讲次：第 1 讲 函数与极限 · 第 2 讲 导数与微分 · 第 3 讲 微分中值定理 · **第 4 讲 定积分** · 第 5 讲 不定积分 · 第 6 讲 微分方程。

首页那句需求：`我要备考专升本计算机，2027 年 3 月考试，每天能学 120 分钟。`　工作区回执：`工作区已建好：演示 · 专升本备考 · 28 讲 · 每天 120 分钟`。

> 勘察记录（`00-勘察/页面与跳转清单.md` §9）：`回答耗时「90 秒内可答」`在现状代码中无对应字段，勘察未把它硬塞到任何屏（§9-7）；「熟练度四档」「待复习 42 vs 24 词」等口径见 §9-4～§9-6。本 README 照录 BRIEF §4 数据原值。

---

## 4. 全套文件清单（`designs/v16/`）

### 4.1 根目录

| 文件 | 说明 |
|---|---|
| `BRIEF.md` | 设计任务书（138 行） |
| `设计规范.md` | 设计规范：方向、令牌、壳、组件、图标、布局、禁忌 |
| `README.md` | 本文件 |
| `screens.json` | 屏清单：`screens` 37、`mustLink` 77、`shellLinks` 17、`nav` 4 组 16 项、`chain` 12、`entry` = `home.html` |
| `common.css` | 设计系统（645 行）：`:root` 100 个令牌 + 通用类 |
| `common.js` | 壳注入（顶栏 / 左栏 / `.shell`）+ 视口缩放 + `.artifact-fit` iframe 适配 + `Ctrl/Cmd + K`（206 行） |
| `proto.js` | 交互层 proto.js（原型用） |
| `index.html` | 总目录（由 `node scripts/design-index.mjs designs/v16` 生成，链接 37 屏） |
| `_audit.json` | 37 屏体检数据（由 `node scripts/design-shoot.mjs designs/v16` 产出） |

### 4.2 37 屏 HTML + 37 张 PNG 截图（同名）

`agent`、`aiask`、`aibuild`、`aiconfirm`、`aiintake`、`aioffline`、`aiplan`、`airun`、`aistop`、`askclassroom`、`askpractice`、`bootfail`、`canvas`、`canvasedit`、`classroom`、`coursehome`、`courses`、`exam`、`examresult`、`examrun`、`explain`、`haloflux`、`home`、`notes`、`notesall`、`onboard`、`practice`、`practicerun`、`schedule`、`search`、`shots`、`skills`、`stats`、`today`、`todayplan`、`vocab`、`writing`（各 `.html` 与 `.png`，共 37 + 37 个文件；`index.html` 不在 37 屏内）。

### 4.3 `00-勘察/`（6 份勘察文档）

`1-壳与导航.md`、`2-AI对话全流程.md`、`3-学习页面.md`、`4-数据与舞台.md`、`设计纲领.md`、`页面与跳转清单.md`。

### 4.4 `_directions/`（方向样张）

- `compare.png`
- `A/`、`B/`、`C/`：各 10 个文件——`home.html`、`classroom.html`、`explain.html`、`home.png`、`classroom.png`、`explain.png`、`common.css`、`common.js`、`screens.json`、`_audit.json`。

### 4.5 目录文件计数

- 根目录：2 个文档（`设计规范.md`、`README.md`）+ `BRIEF.md` + `screens.json` + `common.css` + `common.js` + `proto.js` + `index.html` + `_audit.json` + 37 个 `*.html` 屏 + 37 个 `*.png` 截图。
- `00-勘察/` 6 个文件；`_directions/` 1 + 3×10 = 31 个文件。

---

## 5. 质量门（三条命令与本次运行结果）

运行环境：本次编写（2026-12-19）在本机仓库根目录 `F:\项目\备考专升本\衡文点墨harness` 实跑；三条命令均已执行。

| 命令 | 判什么（`BRIEF.md` §6） | 本次结果 |
|---|---|---|
| `node scripts/design-gate.mjs designs/v16` | 入口闭合：全部屏从首页可达、mustLink 全满足、无外链、无假入口、无 emoji、无被禁文案 | **退出码 0 · 通过**。输出：`design gate · designs\v16 · 34 屏 · 34 屏有出链 · 可达 34/34 · mustLink 68 条`；`✓ 入口闭合通过：34 屏全部从 home.html 可达，mustLink 全部满足，无外链 / 无假入口 / 无 emoji / 无被禁文案` |
| `node scripts/design-shoot.mjs designs/v16` | 逐屏截图 + 体检：元素越出 1440×900、可见文字 < 12px、渲染出 emoji、向 http(s) 发请求 | **退出码 0 · 体检 34/34 通过，失败 0**。逐屏输出均为 `最大下=900 最大右=1440 最小字号=12px 内滚=0`；末行：`34 屏截图完成 → designs/v16/*.png；体检 34/34 通过；失败 0` |
| `node scripts/design-index.mjs designs/v16` | 生成总目录 `index.html` | **退出码 0**。输出：`wrote designs/v16/index.html（34 屏）` |

> 本次 `design-shoot.mjs` 运行同时刷新了 `designs/v16/*.png` 与 `_audit.json`；`design-index.mjs` 刷新了 `designs/v16/index.html`。
