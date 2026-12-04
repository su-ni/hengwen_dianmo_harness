/* ============================================================================
   build/targets.ts —— 各页面的"造物目标"登记表

   ★ 为什么不在 17 个页面里逐个手写 data-k：
       1. 那些 JSX 加起来 10453 行，逐页改必然漏、必然漂移；
       2. React 重渲染会把手工加在 DOM 上的 attribute 抹掉；
       3. 用选择器在**运行时**找元素，光标拖的仍然是真实 DOM，
          满足"不画替代版"的要求，而且零侵入。

   规则：
     · CourseHome 等已手工打了 data-k 的页 → 优先用 data-k（更精确）
     · 其余页 → 按这里的 selectors 顺序找，命中即登记
     · 每块给一句话（HUD 显示）和一个真工具名
     · 大块用 data-grow / data-guide 之类标记，由标记决定是否加戏
   ============================================================================ */

export type TargetRule = {
  /** CSS 选择器，命中多个就按文档顺序全收 */
  sel: string
  /** HUD 上的一句话 */
  say: string
  /** 真实工具名（跟这块数据的来源一致） */
  tool: string
  /** 这些元素视为重复型，第 2 个起由上一个复制出来 */
  dup?: boolean
  /** 列表组：命中多个时**整组一次造**（一次拖框全揭开）。
      一行一只鼠标拖 12 章太慢，用户明确嫌慢。 */
  group?: boolean
  /** 大标题：字号逐级放大 */
  grow?: boolean
  /** 施工前拉参考线 */
  guide?: boolean
  /** 文字节点选择器（相对该块），不填就整块揭幕 */
  text?: string
  /** 最多登记几块（防止一页上千行拖不完） */
  max?: number
}

/** 所有页面共用的基础选择器（v6 设计系统里到处都是这些类） */
const COMMON: TargetRule[] = [
  { sel: '.kick, .chome-head .kick, .page-kick', say: '先写清这一页是什么', tool: 'stats_overview', max: 1 },
  { sel: 'h1', say: '把这一页的标题摆上去', tool: 'stats_overview', grow: true, max: 1 },
  { sel: '.kpi-mn > *, .kpi > *', say: '四格数字，一格一格填', tool: 'stats_overview', max: 8 },
  { sel: '.blkcard-mn, .pan, .chome-pan, .card-mn', say: '立起一块内容卡', tool: 'stats_overview', guide: true, max: 6 },
  { sel: '.blkcard-mn .hd, .pan h4, .chome-pan-h', say: '给这块写个小标题', tool: 'stats_overview', text: 'h3, h4, b', max: 6 },
]

/** 每页专属规则（键 = routes.ts 的 RouteKey） */
export const PAGE_RULES: Record<string, TargetRule[]> = {
  /* ---------- 课程主页：已手工打 data-k，这里留空走精确模式 ---------- */
  home: [],

  /* ---------- 今日：这一页主体是对话流，造"工具调用行 + 输入框" ---------- */
  today: [
    { sel: '.chat-head', say: '先把这一行的「谁在说话」摆上', tool: 'agent_turn', max: 1 },
    { sel: '.cmsg.user .cbub, .cmsg.assistant .cbub', say: '一条消息一条消息接着来', tool: 'agent_turn', dup: true, group: true, max: 8 },
    { sel: '.csteps .cln, .cln', say: '思考与工具调用交错成时间线', tool: 'agent_turn', dup: true, group: true, max: 8 },
    { sel: '.cbox, .cbar', say: '最后落输入框和状态条', tool: 'agent_turn', guide: true, max: 2 },
  ],

  /* ---------- 课堂（真机类名：cls2-* / v* / panels-mn） ---------- */
  classroom: [
    { sel: '.cls2-toc', say: '左栏讲次目录', tool: 'list_lessons', guide: true, max: 1 },
    { sel: '.cls2-gh', say: '章节分组标题', tool: 'list_lessons', dup: true, group: true, max: 8 },
    { sel: '.cls2-li', say: '一讲一行铺下去', tool: 'list_lessons', dup: true, group: true, max: 12 },
    { sel: '.cls2-stage', say: '中间舞台', tool: 'stream_status', max: 1 },
    { sel: '.cls2-screen', say: '先立播放器这块', tool: 'stream_status', guide: true, max: 1 },
    { sel: '.vposter, .vplay, .vctrl', say: '视频封面与控制条', tool: 'stream_status', max: 3 },
    { sel: '.vc-btn', say: '播放按钮', tool: 'stream_status', dup: true, group: true, max: 6 },
    { sel: '.panels-mn', say: '下方工具面板', tool: 'note_list', max: 1 },
    { sel: '.cls2-side, .cls2-tab', say: '右栏笔记与截图', tool: 'note_list', max: 2 },
  ],

  /* ---------- 课程库 ---------- */
  courses: [
    { sel: '.cgrid-mn > *, .cc-mn', say: '一门课一张卡', tool: 'list_subjects', dup: true, group: true, max: 12 },
    { sel: '.cc-mn .bd, .cc-mn .ft', say: '卡片里的字段', tool: 'list_subjects', text: '', max: 12 },
  ],

  /* ---------- 课表（真机：wk-mn / wcol-mn / wksum-mn / blk-mn） ---------- */
  schedule: [
    { sel: '.wk-mn', say: '整周课表', tool: 'plan_week', guide: true, max: 1 },
    { sel: '.wcol-mn', say: '一天一列铺下来', tool: 'plan_week', dup: true, group: true, max: 8 },
    { sel: '.blk-mn', say: '每块里再排科目', tool: 'plan_week', dup: true, group: true, max: 10 },
    { sel: '.wksum-mn', say: '本周汇总条', tool: 'plan_week', max: 1 },
    { sel: '.ws-bar', say: '科目占比条', tool: 'plan_week', max: 4 },
    { sel: '.sect-mn', say: '说明区', tool: 'plan_week', max: 2 },
  ],

  /* ---------- 背单词 ---------- */
  vocab: [
    { sel: '.vx-q', say: '词群题头', tool: 'vocab_pull', max: 2 },
    { sel: '.vx-w', say: '一个词一行铺下去', tool: 'vocab_pull', dup: true, group: true, max: 10 },
    { sel: '.vx-book', say: '词书列表', tool: 'vocab_pull', max: 3 },
    { sel: '.vx-stage, .vx-card', say: '立起背词卡', tool: 'vocab_pull', guide: true, max: 2 },
    { sel: '.vx-bigword', say: '把当前这个词打出来', tool: 'vocab_pull', grow: true, max: 1 },
  ],

  /* ---------- 练习（真机：rng-mn / pktool-mn / qnav-mn / paper-mn） ---------- */
  practice: [
    { sel: '.rng-mn', say: '先立题源范围条', tool: 'list_item_sources', max: 1 },
    { sel: '.rng-mn .seg button', say: '范围切换按钮', tool: 'list_item_sources', dup: true, group: true, max: 6 },
    { sel: '.srcbar-mn', say: '题源条', tool: 'list_item_sources', max: 1 },
    { sel: '.pktool-mn, .pkgen-mn', say: '出题工具条', tool: 'list_item_sources', max: 3 },
    { sel: '.qhead-mn', say: '题干抬头', tool: 'list_item_sources', max: 1 },
    { sel: '.qnav-mn, .pn-mn, .jump-mn', say: '题号导航', tool: 'list_item_sources', max: 3 },
    { sel: '.qspread-mn', say: '题面展开区', tool: 'list_item_sources', guide: true, max: 1 },
    { sel: '.paper-mn, .paperbody-mn', say: '卷面一块块落下来', tool: 'list_item_sources', max: 2 },
    { sel: '.pchip-mn', say: '考点标签', tool: 'list_item_sources', dup: true, group: true, max: 8 },
    { sel: '.leaf-mn', say: '题目叶子', tool: 'list_item_sources', dup: true, group: true, max: 8 },
  ],

  /* ---------- 真题 ---------- */
  exam: [
    { sel: '.kpi-mn > *', say: '四格：套数 / 题量 / 年份', tool: 'list_exam_papers', max: 4 },
    { sel: '.twocol-mn .blkcard-mn', say: '左右两块内容卡', tool: 'list_exam_papers', guide: true, max: 2 },
    { sel: '.pgrid-mn .pc-mn', say: '一套卷一张卡', tool: 'list_exam_papers', dup: true, group: true, max: 12 },
    { sel: '.tr-mn', say: '成绩一行行排', tool: 'list_exam_papers', max: 6 },
  ],

  /* ---------- 统计 ---------- */
  stats: [
    { sel: '.kpi-mn > *', say: '家底四格', tool: 'stats_overview', max: 6 },
    { sel: '.twocol-mn .blkcard-mn', say: '左右两块内容卡', tool: 'stats_overview', max: 2 },
    { sel: '.cal-mn', say: '画投入日历', tool: 'stats_overview', guide: true, max: 1 },
    { sel: '.li-mn', say: '掌握度一条条排', tool: 'mastery_list', dup: true, group: true, max: 10 },
  ],

  /* ---------- 笔记（全部课）：空库时也要能造引导条，不落 0 块 ---------- */
  notesAll: [
    { sel: '.nts-bar', say: '笔记工具条', tool: 'note_list', max: 1 },
    { sel: '.nts-seg', say: '科目切换条', tool: 'note_list', max: 1 },
    { sel: '.nts-pick', say: '一个科目一格', tool: 'note_list', dup: true, group: true, max: 8 },
    { sel: '.nts-empty', say: '空态引导（真没笔记时如实造）', tool: 'note_list', max: 1 },
    { sel: '.nts-item', say: '一条笔记一行', tool: 'note_list', dup: true, group: true, max: 10 },
  ],
  notes: [
    { sel: '.nts-bar', say: '笔记工具条', tool: 'note_list', max: 1 },
    { sel: '.nts-seg', say: '科目切换条', tool: 'note_list', max: 1 },
    { sel: '.nts-item', say: '一条笔记一行', tool: 'note_list', dup: true, group: true, max: 10 },
    { sel: '.nts-empty', say: '空态引导', tool: 'note_list', max: 1 },
  ],

  /* ---------- 作文 ---------- */
  writing: [
    { sel: '.kpi-mn > *', say: '本机先数能数的', tool: 'writing_list', max: 4 },
    { sel: '.srcbar-mn, .yrbar-mn, .pickrow-mn', say: '题源与年份条', tool: 'writing_list', max: 3 },
    { sel: '.wgrid-mn .paper-mn', say: '作文题纸', tool: 'writing_list', guide: true, max: 2 },
    { sel: '.paperbody-mn, .stem-mn', say: '题干一块块落下来', tool: 'writing_list', max: 3 },
    { sel: '.expart-mn', say: '分论点', tool: 'writing_list', max: 4 },
    { sel: '.pchip-mn', say: '要点标签', tool: 'writing_list', max: 6 },
  ],

  /* ---------- 截图库（真机：shots-grid / shot-c） ---------- */
  shots: [
    { sel: '.shots-filter', say: '先立筛选条', tool: 'shot_list', max: 1 },
    { sel: '.shots-n', say: '结果条', tool: 'shot_list', max: 1 },
    { sel: '.shots-grid', say: '截图网格', tool: 'shot_list', guide: true, max: 1 },
    { sel: '.shot-c', say: '一张截图一格', tool: 'shot_list', dup: true, group: true, max: 12 },
    { sel: '.shot-b', say: '截图说明', tool: 'shot_list', dup: true, group: true, max: 12 },
  ],

  /* ---------- 画布：空库时是引导态，有导图时是 ReactFlow（不逐节点拖） ---------- */
  canvas: [
    { sel: '.cvwrap', say: '立起画布这块', tool: 'xmind_list_maps', guide: true, max: 1 },
    { sel: '.cvgall', say: '导图库面板', tool: 'xmind_list_maps', max: 1 },
    { sel: '.cvgalbody', say: '导图列表', tool: 'xmind_list_maps', max: 1 },
    { sel: '.cvgalempty', say: '空态提示', tool: 'xmind_list_maps', max: 1 },
    { sel: '.cvbar-group, .cvbar-seg', say: '画布工具条', tool: 'xmind_list_maps', dup: true, group: true, max: 6 },
    { sel: '.cvbindbar', say: '绑定条', tool: 'xmind_list_maps', max: 1 },
    { sel: '.cvbindfoot', say: '绑定底栏', tool: 'xmind_list_maps', max: 1 },
  ],

  /* ---------- 设置 ---------- */
  agent: [
    { sel: '.setnav', say: '设置左栏', tool: 'ai_cost', max: 1 },
    { sel: '.set-group', say: '一组设置', tool: 'ai_cost', dup: true, group: true, max: 6 },
    { sel: '.setrow-mn', say: '一行一项', tool: 'ai_cost', dup: true, group: true, max: 12 },
    { sel: '.blrow', say: '账号行', tool: 'ai_cost', max: 2 },
  ],

  /* ---------- 技能中心 ---------- */
  skills: [
    { sel: '.skhead', say: '技能中心抬头', tool: 'skill', max: 1 },
    { sel: '.sklist .skcard', say: '一张技能卡', tool: 'skill', dup: true, group: true, max: 12 },
    { sel: '.skbody', say: '技能正文', tool: 'skill', max: 1 },
  ],

  /* ---------- 搜索 ---------- */
  search: [
    { sel: '.sp-head', say: '搜索抬头', tool: 'search_all', max: 1 },
    { sel: '.sp-cols > *', say: '一列一路结果', tool: 'search_all', max: 4 },
    { sel: '.sp-facet', say: '筛选项', tool: 'search_all', dup: true, group: true, max: 8 },
    { sel: '.sp-tip', say: '搜索建议', tool: 'search_all', max: 4 },
  ],

  /* ---------- 光环控制台：它自己就是可视化，不演 ---------- */
  haloflux: [],
  /* 首屏（工作区列表 + 对话）：不是造物对象 */
  index: [],
}

/** 拿一页的完整规则（通用 + 专属） */
export function rulesFor(page: string): TargetRule[] {
  const own = PAGE_RULES[page]
  // 未登记的页也用通用规则兜底，不至于什么都不造
  if (own === undefined) return COMMON
  return [...COMMON, ...own]
}
