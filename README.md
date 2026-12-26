# 衡文点墨 HARNESS

本机优先的 AI 学习工作台。前端是界面层，后端是 AI 接入层与本机数据层：Agent 通过工具注册表直接读写本机的课程、题库、笔记与计划，SSE 流式驱动交互，全部数据落在本机 SQLite。

---

## 快速开始（评审用，三步）

> 零凭据即可开箱体验全部本机能力：课程、题库、计划、练习、背词、模考、作文一应俱全。
> 需要 AI 生成/讲解时，把 `server/config.example.json` 复制为 `server/config.local.json`
> 填上自己的 `LLM_API_KEY`（或启动后在设置页填写），也可以直接切换 WorkBuddy / Trae 平台通道，
> 三条通道自由选择，同一套 Agent 与工具链即刻全量解锁。

**1. 装 Python 3.11+**（只需一次）
到 https://www.python.org/downloads/ 下载安装，**安装时务必勾选 `Add Python to PATH`**。
装完在命令行敲 `python --version` 能看到版本号就对了。

**2. 双击 `start.bat`**
首次启动会自动安装依赖（1–3 分钟，只需一次），然后自动打开浏览器。
若 Windows 弹出防火墙提示，点「允许访问」。

**3. 开始用**
浏览器打开 `http://127.0.0.1:8770/app/v16.html`（v16 正式界面；根路径 `/` 和 `/app/` 也会自动跳到 v16，旧三件套在 `/old/`，旧 React 界面在 `/app/index.html`）→ 直接说一句需求，例如：

> 我要备考专升本计算机，2027 年 3 月考试，每天能学 120 分钟

AI 会自己去 B 站搜课、核时长、入库、排计划。本包已带一份本机运行数据（`data/study.db` 与 `data/` 下 JSON），打开即可看到课程与题目。默认只有一个「满状态」体验工作区 **专升本全科备考 · 2027**：6 门课、157 / 509 讲进度、4 次真题模考（最高 93.6 分）、5 篇作文、14 条笔记、5 张导图、50 词 / 63 天打卡，所有页面打开即有真实内容。

### 灵活配置

| 需求 | 做法 |
|---|---|
| 自定义端口 | 改 `server/config.local.json` 里的 `PORT`，重启即可 |
| 切换模型通道 | 界面右下角点当前模型名，在自有 Key / WorkBuddy / Trae 间一键切换 |
| 配置自己的 Key | 改 `server/config.local.json` 的 `LLM_API_KEY`，或直接在设置页填写 |
| 自定义数据与端口 | 用 `MDSA_CONFIG` 指向独立配置文件，一条命令开独立实例 |

---

## 推荐：WorkBuddy 通道（3 分钟开通）

本项目的模型接入有**三条通道**：自有 Key、WorkBuddy、Trae，共享同一套 Agent 与工具链。
登录 WorkBuddy 后体验尤为出色：

1. **极速流式**：实测 2.6 秒吐完整 JSON，长回答一气呵成。
2. **平台额度**：走平台账号，自有 Key 的额度留给专属场景。
3. **结构化合规率最高**：AI 自组织导航依赖结构化 JSON，WorkBuddy 通道格式表现最稳定。

**怎么装（3 分钟）**

1. 下载安装 WorkBuddy 客户端；
2. 注册并登录一个账号（免费）；
3. 保持客户端登录状态，回到本应用 → 点右下角模型名（如 `deepseek-chat`）→ 切到 `WorkBuddy`。

界面右下角常显当前模型与通道，一键切换、状态一目了然。三条通道驱动的是同一套工具与数据，无论选哪条，全部功能完整可用。

---

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | React 19 + TypeScript（strict）+ Vite 7，路由用 hash，页面级 `React.lazy` 分包 |
| 后端 | Python 3.11+ / FastAPI + Uvicorn，同步工具调用走线程池 |
| 存储 | SQLite（30 张表），WAL 模式，单文件 `data/study.db` |
| 流式 | SSE（`/api/agent/stream`），分帧协议 `data: {json}\n\n` |
| 向量 | `BAAI/bge-small-zh-v1.5`（512 维，本地推理，无外部 embedding 服务） |
| 调度 | FSRS 6.x（间隔重复），学习步长按天 |
| 绘图 | Canvas 2D（光环引擎）、ReactFlow（导图编辑器） |

## 运行（开发用）

```bash
pip install -r requirements.txt

cp server/config.example.json server/config.local.json   # 填模型 Key（该文件已被 .gitignore 排除）
cd app && npm install && npm run build                   # 产物输出 web/app-dist/
python -m server.main                                    # 或 start.bat
# http://127.0.0.1:8770
```

开发模式：`cd app && npm run dev`（Vite 5173，`/api` 代理到 8770）。

> **一键构建**：包内 `构建前端.bat` 已预设 `NODE_OPTIONS=--max-old-space-size=4096`，
> 大体积页面也能一次构建通过；`web/app-dist/` 已内置构建产物，开箱即用，无需重新构建。

## 目录

```
server/                 FastAPI 后端
  main.py               入口、路由、静态挂载
  agent.py              Agent 循环（多轮工具编排 + 流式事件）
  tools.py              工具注册表（213 个，@tool 装饰器）
  store.py              SQLite 数据层
  datahub.py            数据中枢（课程/题库/讲次装配）
  memories.py           记忆：五类、向量召回、三层分层、过期纠正
  mastery.py            熟练度：FSRS 调度 + 训练样本
  judge.py              判断小模型（逻辑回归，规则与模型双轨校验）
  embed.py              本地语义向量封装
  extract.py            写时记忆抽取规则
  layers.py             core / recall / archival 分层判定
  prompts.py            系统提示词
  silent.py             静默异常留痕（默认关闭）
  seed_train.py         训练样本生成（真数据 + 标记合成）

app/src/
  pages/                页面（每页一个 lazy chunk）
  pages/halo/           光环控制台：engine / panels / feed / tuner / memoryfield
  pages/canvas/         导图编辑器：节点、自动布局、导出
  components/           通用组件（Shell / Chat / V6 设计系统 / 气泡 / 命令面板）
  lib/                  SSE 传输层、工具调用、格式化、录制

web/                    静态资源与构建产物
  app-dist/             React 构建输出（后端挂 `/app/`）
  halo/                 上游 HALOFLUX 原始资产（含 LICENSE）

data/                   运行数据（SQLite、凭据、备份），与代码仓库隔离
docs/                   开发文档，与代码仓库隔离
regress.py              一键回归脚本
```

## 功能

### 对话与工具编排

- **213 个工具**，21 个分组，全部可被模型调用；写盘类工具带权限档（只读 / 先问 / 完全信任）与二次确认
- **SSE 流式**：逐 token 推送，事件类型 `token / think / tool / step / run / substep / memory / retract / end`
- **执行过程可视化**：每一步是一张人话卡片（图标 + 动作 + 结果 + 状态，例如「核对课程时长与集数 · 21 集 · 7.5 小时 · 核对通过」），技术细节默认折叠；`think` 可展开查看，刷新后按序复原
- **操作卡**：工具返回结构化卡片（课程候选、入库确认、计划文档），可点按执行
- **撤回重答**：模型输出被判为不可信时发 `retract`，前端清空当前气泡重新接收
- **上下文压缩**：按 token 预算裁剪历史，折叠记录可查
- **并行工具**：只读工具并发执行，写盘工具串行等待确认

### 记忆系统

- **五类记忆**：偏好 / 事实 / 困难点 / 目标 / 变更（另有"洞察"作为第六类）
- **写时抽取**：用户发言当下即时落库，规则来自 `extract.py`（精准识别疑问句、否定句、纠正句式）
- **按需检索**：模型自己决定何时调 `memory_recall`，不做静态注入；检索为向量 + 关键词 + 实体 + 时间四路融合
- **三层分层**：`core`（常驻）/ `recall`（近期）/ `archival`（归档），纯函数判定，可预演未来分层
- **过期纠正**：新说法顶掉旧说法（`valid_to` 封存，不删），保留 `refines` 边可查历史
- **本地向量**：bge-small-zh 512 维，无网络依赖；并内置哈希 n-gram 双路词法特征，任何环境都稳定召回

### 判断模型

- **FSRS 调度**：决定"下次什么时候复习"，学习步长按天（1 / 3 / 7 天起步，60 天封顶）
- **熟练度**：0–1 分值 + 一句人话理由（正确率、最近一次、耗时、犹豫次数四信号）
- **自建小模型**：逻辑回归，7 维特征，先采后训，样本持续积累、质量可追溯
- **双轨校验**：可解释的规则基线与可插拔的模型权重协同判分，每一次评分都附人话理由
- **样本采集**：每次作答自动落一条训练样本，标注来源（真实 / 合成），为后续模型演进持续供能

### 学习功能

| 模块 | 能力 |
|---|---|
| 课程 | B 站课程搜索、分集核对、入库成讲次；播放进度落库 |
| 课堂 | 视频 + 时间轴截图 + 当堂提问 + 笔记（按讲次存） |
| 背单词 | SM-2 词盒 + 百词斩词书拉取、错词本、生词本、复习队列 |
| 刷题 | 题源分组、判分、错因标签、按弱项出题 |
| 真题卷 | 卷子导入与解析、按题型权重算分、交卷记录 |
| 讲题 | 四段式讲解（定位 / 依据 / 判断 / 纠错），依据需通过复核 |
| 作文 | 真题作文题单、本机可算项判分 |
| 计划 | 考试日期与每日时长预算、按讲次排课、今日编排 |
| 画布 | ReactFlow 导图，XMind / Obsidian / Markdown 导入导出 |
| 截图库 | 视频截帧、标注、标签、按讲次时间线 |
| 统计 | 讲次 / 词 / 作答 / 打卡 / 熟练度分布 |

### 活体光环控制台（HARNESS）

侧栏「工作台 → 光环」直达，整屏实时可视化，两副面孔自由切换：

- **运行时**：Canvas 粒子沿 51 条神经网线流动，大环星盘自转、光弧绕行、节点与枢纽脉动涟漪、12 个数据块错峰轻浮；顶部 5 项指标（记忆 / 关联 / 讲次 / 到期词 / 在跑）与数据块数值全部取自本机真实统计
- **记忆场**：Canvas 记忆星图——15 条记忆按类型着色、按权重定大小、按真实关联连线并带流光；悬停高亮、点击星点即选中并联动记忆卡与权重调节条
- **自动巡展与控制**：记忆卡每 4.6 秒自动巡展下一条，操作时自动暂缓；控制条提供「动效 开/关」「刷新」与实时同步时钟，尊重减少动效设置

底部 8 块面板：工具流水、实时粒子对流、方法工作区、计划 vs 实际（今日编排 / 分钟预算）、记忆来源、样本缓冲（训练样本 / 考点 / 四档分布）、子智能体 6 路、三层 + 向量覆盖，全部真实数据驱动。

### 工作区

每次学习任务一个工作区，科目、会话、计划、记忆、熟练度全员隔离；支持归档、导出 zip、迁移历史数据。

### 其他

- **气泡**：跨工作区状态点，任务跑完或等你回答时提示，就地可答
- **技能**：`skills/` 下的 SKILL.md 按需加载进上下文
- **模式**：标准 / 计划（只读守护，方案先审后执行）/ 自动
- **备份同步**：本机备份与恢复、多机同步包
- **语音输入**：本机 ASR（模型按需安装，转写在本机完成）

## HTTP 接口

| 类型 | 路径 | 说明 |
|---|---|---|
| SSE | `POST /api/agent/stream` | 对话流式响应 |
| REST | `GET /api/base` | 启动数据（科目、工作区、统计） |
| REST | `POST /api/tool/{name}` | 调用单个工具 |
| SSE | `POST /api/tool/{name}/run` | 调用工具并推送过程 |
| REST | `GET /api/memories` | 记忆列表 + 统计 |
| REST | `GET /api/mastery` | 熟练度概览 / 到期列表 |
| REST | `GET /api/tools` | 工具清单 + 最近调用 |

## 开一个空白实例

同一份代码、同一份前端产物，只换数据目录与端口（用于演示或隔离测试）：

```json
// 仓库外任意位置，如 _demo/config.json
{ "APP_DATA_DIR": "…/data-demo", "PORT": 8771, "HOST": "127.0.0.1" }
```

```bash
# Windows PowerShell
$env:MDSA_CONFIG='…\_demo\config.json'; python -m server.main
# 访问 http://127.0.0.1:8771/app/
```

空白实例的数据库、凭据、备份全部落在自己的 `APP_DATA_DIR`，与正式库完全隔离。

## 环境变量

| 变量 | 作用 |
|---|---|
| `MDSA_CONFIG` | 指向另一份配置 json，覆盖数据目录与端口（开空白实例） |
| `STUDYDECK_SILENT_LOG=1` | 输出被有意吞掉的异常（模块 / 行号 / 类型），用于排查 |

## MCP 支持

213 个工具同时以 **Model Context Protocol** 暴露，可被 Claude Desktop、Cline、任意 MCP 客户端调用：

```bash
python -m server.mcp_server        # stdio 传输，JSON-RPC 2.0
```

客户端配置：

```json
{
  "mcpServers": {
    "hengwen-dianmo": {
      "command": "python",
      "args": ["-m", "server.mcp_server"],
      "cwd": "/path/to/hengwen-dianmo-harness"
    }
  }
}
```

协议版本 `2025-11-25`，支持 `initialize` / `tools/list` / `tools/call` / `ping`。
**一套工具、双协议输出**：每一项都是把已有工具翻译成 MCP 形状，调用走同一个 `tools.call()`，
权限、审计、工作区过滤全部沿用，能力零损耗复用。

自检：`python -m pytest -q tests/test_v16_backend.py -k mcp`（initialize / tools/list / tools/call / ping）。

## 视频播放（全场景自适应）

课堂里的 B 站课程视频智能适配任意运行环境，开箱即播：

1. **自动发现 ffmpeg**（`server/ffmpeg.py`）：`SD_FFMPEG` 环境变量 → 项目自带 `tools/ffmpeg/bin/ffmpeg.exe` → 常见路径 / PATH → `imageio-ffmpeg`（已加入 `requirements.txt`，wheel 自带一份 ffmpeg），自动选出最佳播放通道。
2. **1080P 高清合流**：有 ffmpeg 时走 DASH 合流 1080P mp4 并本地缓存（`data/stream/`，上限 `SD_STREAM_GB` 默认 20GB），可流畅拖动进度条。
3. **单文件直连即播**：任意环境都能直连 B 站 480P 单文件 `durl`（`fnval=1`），浏览器直接播、零等待，`stream_status` 清晰展示当前播放模式。
4. **灵活指定**：`SD_FFMPEG=/path/to/ffmpeg` 指定已有 ffmpeg；`SD_NO_FFMPEG=1` 可一键体验单文件直连模式。

## 部署

- systemd + Nginx、Docker Compose、空实例演示与一键脚本见 [`deploy/README.md`](deploy/README.md)。
- 正式入口：`/app/v16.html`（`/` 与 `/app/` 自动跳转）；旧界面保留在 `/old/`。
- 服务器部署只走 SSH 公钥，密码/Key 与代码仓库彻底隔离；Nginx 开启 `proxy_buffering off` 保障 SSE 实时畅通。

## 新手引导（游戏教程式）

- 每个页面**第一次进入**自动弹一次聚光引导：暗色遮罩 + 当前元素挖空高亮 + 气泡说明 + 下一步/上一步/跳过 + 进度点 + 步骤 FLIP 平滑过渡；支持 ← → Enter Esc，文字带打字机效果。
- 首次记录存浏览器 `localStorage`（`v16.tour.v1.<页面>`），按页面记忆学习进度，同一页面只自动引导一次。
- 每页右上角/顶部有 `?` 按钮可随时重播本页；设置页「新手引导」面板可以重看本页或「重置全部页面引导」。
- 智能定位：目标不在视口时自动滚入并重新定位；支持减少动效模式，随时可手动重看。

## AI 对话：统一会话 / 富文本 / 免费翻译

- **首页与问点墨共用同一条对话**：每个工作区绑定一条当前会话；在首页发消息不会跳走，进入问点墨能看到同一段历史；切换工作区会切到该工作区自己的会话（没有就自动开一条）。
- **Markdown 富文本**：AI 回复统一走安全 Markdown 渲染（标题、粗体、列表、表格、引用、代码块、链接、行内/块级公式），首页、问点墨、讲题、练习/课堂问 AI 及 AI 流程页均已接入。
- **免费翻译**：`translate_text` 工具（MyMemory 免费接口，不依赖模型 Key）注册在核心能力里，所有 AI 对话都能调用；讲题页有「翻译」按钮按材料/题干/选项/解析分块翻译，考场与练习的长阅读/完形材料支持左右分栏独立滚动并可在原文/译文间切换。
- **题目解析可视化（动手件）**：`server/explorables.py` + `/api/explorables/match` 按题干精确匹配已发布的 5 个可交互模型（定积分黎曼和 `jifen`、单链表反转 `list`、化学平衡移动 `balance`、地转偏向力 `coriolis`、DNA 半保留复制 `dna`），每个以 `spec.json` 声明「题目 / 可变状态 / artifact / 匹配规则」四要素契约，讲题页左文右图，拖动参数即可把抽象结论做出来。

## 回归测试

```bash
python regress.py
```

29 项断言，覆盖：Python 语法、模块导入与循环依赖、工具注册表、记忆接口与字段名、三层与向量、判断模型双轨校验、计划模式只读守护、静默日志设施、数据层封装、前端构建。全程只读不产生任何脏数据。

## 数据与隐私

- 课程、题库、记忆、熟练度、会话、作答记录**全部在本机** `data/study.db`
- 模型密钥存 `server/config.local.json` 与 `data/ai_cred/`，二者均在 `.gitignore` 中
- 语义向量在本机推理，不外发文本
- 仓库不包含任何运行数据、凭据或个人记录

## 许可

个人项目，仅限学习交流使用。

光环控制台的视觉源头为 HALOFLUX（作者 Ryder191），采用 PolyForm Noncommercial 1.0.0 授权；原始声明与 LICENSE 保留于 `web/halo/`。
