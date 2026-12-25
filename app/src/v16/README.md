# app/src/v16 · v16「松果工作台」正式入口（全屏铺满 + 墨引纸覆动效）

正式入口是 `app/v16.html` → `/src/v16/main.tsx` → `V16Shell.tsx`：
**全屏铺满**的常驻壳 + 与动效设计稿同一套运行时（墨块引路 / 纸面覆上 / 共享元素接力 / 内容入场 / 微交互）；共 38 屏，含「今日总览」统计面板与独立的「问点墨」对话页。
`designs/v16/motion-mvp/` 仍是独立的动效设计稿（固定 1440×900 缩放预览 + 顶部工具条），**不是**正式入口。

## 1. 文件

| 路径 | 作用 |
|---|---|
| `app/v16.html` | Vite 入口：`#root` + `/src/v16/main.tsx` |
| `src/v16/main.tsx` | 挂载 `<V16Shell />`（不加 StrictMode） |
| `src/v16/V16Shell.tsx` | 渲染常驻骨架 `#stage > (#mv-shell + #mv-full)`，注入样式并按序启动运行时一次 |
| `src/v16/motion/shell.js` | 路由（`#/<file>`）、常驻壳填充、墨块、纸面转场、共享元素接力、`MotionDraft` API。源自 `designs/v16/motion-mvp/shell.js`，适配：全屏无缩放、hash 路由、静态资源从 `v16/motion/` 取、去掉工具条 |
| `src/v16/motion/micro.js` | 按压/墨洗、分段共享指示块、浮层触发角、Toast/Note、数字补间、MutationObserver 等微交互（原样复用） |
| `src/v16/motion/content.js` | 页面内容动效：写 `--mv-i` 错峰、数字从 0 补间；暴露 `MotionContent.{prepare,play,stop,stopAll,refresh}`（原样复用） |
| `src/v16/motion/shell.css` | 墨引纸覆壳层样式（去掉工具条与 1440×900 缩放，全屏铺满；其余同动效稿） |
| `src/v16/motion/micro.css`、`content.css` | 微交互与内容动效样式（原样复用） |
| `src/v16/common.css`、`fill.css` | 设计系统令牌；铺满窗口基础（`.v16-root` 固定满屏、侧栏 224 + 主区铺满） |
| `src/v16/proto.js` | 各屏通用行为；按 `window.__v16File` 判屏（打包进 `v16/motion/vendor/proto.js`） |
| `src/v16/responsive/`、`interactive/` | 38 屏响应式 CSS 与交互脚本；是 `build-v16-motion.mjs` 的输入源 |
| `src/v16/scroll/` | 滚动登记，给旧审计脚本 `v16-app-audit.mjs` 用 |
| `app/public/v16/motion/` | **生成物**：`screens/<id>.{html,css,js}` + `manifest.json` + `vendor/proto.js`，不要手改 |
| `app/public/v16/embed/`、`explorables/jifen/artifact.html` | 首启背景 iframe、讲题「动手看」iframe |

## 2. 生成与运行

```bash
# 改了 designs/v16 的屏、responsive/ 或 interactive/ 后：重新生成动效运行时资产
node scripts/build-v16-motion.mjs

# 开发（默认 5173；本机常用 5199）
cd app && npx vite --port 5199
# http://localhost:5199/app/v16.html#/home.html

# 生产构建（tsc -b → 清空 web/app-dist → vite build，public/v16/motion 会一起拷进去）
cd app && NODE_OPTIONS=--max-old-space-size=4096 npm run build

# 生产运行（FastAPI 挂载 web/app-dist）
python -m server.main
# http://127.0.0.1:8770/app/v16.html#/home.html
```

- `app/vite.config.ts`：`base: '/app/'`；入口 `main` / `replica` / `v16`；产物输出到 `../web/app-dist`。
- `server/main.py` 的 `/app/{rel}`：先找 `web/app-dist/<rel>` 真实文件（含 `v16.html`、`v16/motion/**`），找不到才回 `index.html`。
- `build-v16-motion.mjs`：从 `designs/v16` 提取 38 屏（壳屏取 `main.page` 内部、无壳屏取 `.stage` 内部），拼上 `responsive/`、`interactive/`；剔除会改持久壳的规则（`.side*` / `.topbar` / `.tb-*` / `.shell` / `.main-col`），把 `.page` / `.page-head` / `.stage` 布局规则收进 `.mv-layer[data-mv-file]` 作用域；路径改写为 `/app/v16/...`；侧栏导航 13 项（技能中心、光环、统计不进主导航；统计已并入「今日」，技能中心/光环/统计页面仍可直达）。

## 3. 运行时行为要点

- **路由**：hash `#/<file>`；未知或空 hash 回 `home.html`；站内 `.html` 链接点击劫持为 `#/<file>`；`Ctrl/Cmd+K` → 搜索；不支持/页内锚点 hash（如 `#gallery`）不改屏。
- **常驻壳**：`#mv-side` / `#mv-topbar` / `.mv-nav-ink` 换屏不重建；无壳屏（home / AI 流程 / 光环 / 考场答题 / 练习答题 / 成绩）隐藏 `#mv-shell`、显示 `#mv-full`。
- **转场**：侧栏/面包屑/返回 = 墨引纸覆（新层 `clip-path` 覆上 + 旧层同步让位 + 墨块滑移 + 末级面包屑换字；壳↔无壳时顶栏/品牌平滑交接）；内容区有承接关系的入口（问点墨任务行→课堂/背单词/练习、今日编排→课堂、今日总览 KPI→课程库/背单词/练习、错题行→讲题等）= 共享元素接力（`.mv-ghost` 从源卡飞到目标卡，新层从目标卡矩形长满整页）。
- **信息架构**：`today.html` = 今日总览（统计四格 + 问点墨建议条自动轮换/换一条 + 打卡 + 练习/背词/课堂快捷入口 + 最不牢可点去练）；`chat.html` = 问点墨独立对话页（侧栏「问点墨」卡片与顶栏 pill 指向它）；`stats.html` 页面保留但不再占侧栏；首页（无壳）补了助手回复气泡，与问点墨使用同一套对话语气。
- **本轮能力（2026-12-23）**：今日总览加自动动态（KPI 轮播聚光 / 词盒聚光 / 打卡矩阵波纹，悬停暂停）与「问点墨 · 今日建议」条（7s 自动轮换 /「换一条」/ CTA）；全站分段 tab 共用一枚 `.mv-seg-ink` 指示块（覆盖 `.pr-seg / .sh-src / .nt-segs / .nd-segs / .wr-segs / .ag-nav / .cv-tabs / .cv-grp / .cv-chips / .ce-seg / .xm-seg / .sk-tabs / .sc-week / .hf-modes` 14 类容器）；画布库与画布编辑整层铺满视口（`position: fixed; inset: 0`，返回其他页时照常让位、不触发底层重排），图库灯箱支持上一张/下一张/Esc 与「跳到课堂这一帧」（时间经 `sessionStorage.v16_seek` 带入课堂并定位进度条）；画布编辑节点入场只淡入、不用 transform 关键帧，避免居中缩放偏移回跳（位置稳定）；侧栏可折叠成 64px 图标栏（`localStorage['v16_side_collapsed']`，仅壳屏、纯前端、无后端接口）；背单词「换一组」；作文 2025–2021 五种题型（应用文/议论文/通知/图表作文/演讲稿）与「我的作文 · 已批改」复习存档弹层；窄窗 ≤1100px 全站允许纵向滚动、多栏折单列铺满兜底。
- **挂载顺序**：新层脚本与 `.artifact-fit` iframe 适配在转场开始前跑完（同步），落定后不再重排。
- **样式顺序**：common → 当前屏样式 → fill → shell → micro → content（`V16Shell` 用 `?raw` 注入，屏幕样式由 shell.js 插在 `fill` 之前）。
- **全屏**：无 1440×900 缩放；`--mv-fit` 恒为 1；墨块、幽灵卡、面包屑坐标都是真实 CSS 像素；38 屏在 1366×768 / 1536×730 / 1920×1080 下铺满且无文档滚动条。
- **控制 API**：`window.MotionDraft = { go(file), replay(), state(), setSlow(bool), setReduce(bool) }`；`html.mv-slow` 时长 ×4，`html.mv-reduce` 去掉位移/裁切/幽灵卡/墨波/数字补间，仅即时或 ≤120ms 淡化。

## 4. 数据现状

- **已接入真实后端（2026-12-23）**：38 屏全部通过 `app/src/v16/data/` 共享数据层（全局 `window.V16Data`，由 `V16Shell` 在任何屏脚本执行前注入）请求 FastAPI；`server/v16api.py` 补齐 N1–N14 与 W1 接口，旧工具按缺口清单做了增量兼容，测试在 `tests/test_v16_backend.py`。15 个交互式屏（vocab/exam/examrun/examresult/stats/writing/notes/notesall/canvas/canvasedit/shots/skills/haloflux/agent/chat）通过 `data/interactiveBridge.ts` 接回 ScreenDef 契约，`isMigrated` 38/38；分屏数据逻辑在 `data/screens/defs/<id>.ts` 与 `interactive/<id>.js`。
- **工作区策略**：启动只读，绝不自动切换工作区或改挂科目；当前工作区没挂科目时如实显示 0 与空态，`.v16-ws-banner` 提供显式的切换/挂科/设日期/新建入口（二次确认后才 POST）。`/api/tool/{name}` 的请求体是 `{args:{...}, confirm?}`，返回外层由数据层统一解包。
- **真实空态与错误**：接口失败/空数据显示真实原因与可重试入口，不用假数字占位；异步渲染完需要重播入场时用 `MotionContent.refresh(layer, file)`（`file` 带 `.html`）。背单词图文助记等仍是本地演示，作文题库/草稿接口已接 N11–N14。
- **已知口径/暂缓项**：`bili_search` 整门课 pages/hours（C4）、`search_global` category/counts（C5）、作文 100 分制/语法维度（C17/C18/D10）、百词斩音频缓存（C22）、词书分页（C25）、多选题型扩展（D7）等按方案暂缓；`aiconfirm` 的「算了」只本地收起、无后端拒绝接口；0 科工作区下 `_ws_filter` 仍会清空部分列表字段。详见 `outputs/v16-backend-plan.md` 与 `outputs/v16-backend-survey/`。

## 5. 验证

| 命令 | 查什么 |
|---|---|
| `node scripts/v16-backend-check.mjs` | 自包含联调门禁：临时数据副本 + 隔离后端 + Playwright 逐屏验证真实数据/操作/错误态与 38/38 就绪（不污染 `data/study.db`） |
| `python -m pytest tests/test_v16_backend.py -q` | 后端 N1–N14/W1 与旧接口兼容的单测/接口测试 |
| `node scripts/v16-motion-check.mjs http://<隔离实例>/app/v16.html` | 正式入口动效自检 **73 条断言**（需当前工作区有数据；隔离实例下实跑 73/73） |
| `node scripts/v16-smoke.mjs http://<隔离实例>/app/v16.html` | 8 步功能冒烟（需真实数据；实跑 8/8） |
| `node scripts/motion-mvp-check.mjs` | 独立动效设计稿（`designs/v16/motion-mvp/`）162 项，不替代上面的正式入口检查 |
| `cd app && npx tsc -b` / `NODE_OPTIONS=--max-old-space-size=4096 npm run build` | 类型检查与生产构建 |
| `scripts/v16-fit.mjs`、`v16-app-audit.mjs`、`v16-controls.mjs`、`v16-shot.mjs` | 旧版全屏审计/截图脚本（按 260ms 固定等待；转场中可能采到中间帧，用新脚本为准） |

## 6. 与动效设计稿的关系

- `designs/v16/motion-mvp/` → 设计稿（`node scripts/build-motion-mvp.mjs` 生成 screens/vendor；`node scripts/serve-motion-mvp.mjs --port 5201` 预览；`motion-mvp-check.mjs` 162 项）。
- 正式入口 `src/v16/motion/{shell,micro,content}.*` 是它的全屏 + hash 路由版本；改设计稿动效后，把变化同步到 `src/v16/motion/`（`shell.js` / `shell.css` 需保留本文件头列出的适配点：无工具条、无 1440×900 缩放、hash 路由、`ASSET` 前缀、`stageBox` 不除缩放系数、`.v16-root[data-screen]` 同步）。
