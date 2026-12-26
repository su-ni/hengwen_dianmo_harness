/* ============================================================================
   v16 · 每个页面的新手引导步骤（游戏教程式：聚光框选 + 气泡卡片）
   ----------------------------------------------------------------------------
   每个页面 3 个左右关键位置；target 可以写逗号分隔的多个选择器，
   引擎取第一个「可见」的命中项；目标不存在时该步自动跳过。
   ============================================================================ */

export type TourPlacement = 'auto' | 'top' | 'bottom' | 'left' | 'right' | 'center'

export interface TourStepDef {
  /** CSS 选择器；留空表示居中欢迎/说明卡片 */
  target?: string
  title: string
  text: string
  placement?: TourPlacement
  pad?: number
}

export interface TourDef {
  name: string
  intro?: string
  /** 错误页 / 首启页本来就在做引导，不自动弹，只保留手动重看 */
  skipAuto?: boolean
  steps: TourStepDef[]
}

export const TOURS: Record<string, TourDef> = {
  'home.html': {
    name: '首页',
    intro: '这里是你的工作台入口：左边管工作区和会话，右边直接和问点墨对话。',
    steps: [
      { target: '.hm-side', title: '工作区与会话', text: '左侧可以切换工作区、切换/新建会话；每个工作区都有自己的一条当前会话。', placement: 'right' },
      { target: '.hm-head .hm-enter', title: '进入工作区', text: '想直接看今日任务、课表、练习和统计，点这里进入当前工作区。', placement: 'bottom' },
      { target: '.hm-hero, .hm-conv', title: '和问点墨同一条对话', text: '在首页直接问就会在当前会话里回答；这里和问点墨页面看到的是同一段历史。', placement: 'bottom' },
      { target: '.hm-input', title: '发送条', text: '输入一句话后回车或点右侧发送；@ 引用、模式/权限/模型都在这一排切换，运行中按钮会变成停止。', placement: 'top' },
    ],
  },
  'onboard.html': {
    name: '首启引导',
    skipAuto: true,
    steps: [
      { target: '.ob-card', title: '第一次设置', text: '这里是首次使用的三步引导：填工作区、确认信息，然后进入首页。' },
      { target: '.ob-skip', title: '可以跳过', text: '不想现在设置也可以跳过，之后随时能在首页重新建工作区。' },
    ],
  },
  'bootfail.html': {
    name: '启动失败',
    skipAuto: true,
    steps: [
      { target: '.bf-title, .bf-fail', title: '启动检查', text: '如果本机服务没连上，会停在这里并说明卡在哪一步。' },
      { target: '.bf-err, .bf-addr', title: '排查信息', text: '下面会给出具体地址和原因；按提示修复后再重试。' },
    ],
  },
  'today.html': {
    name: '今日',
    intro: '今日页把「现在最该做什么」放在最前面。',
    steps: [
      { target: '.st-kpis', title: '今日数据', text: '上面的数字来自你的真实学习数据：待学、已学、复习和连续天数。', placement: 'bottom' },
      { target: '.td-quick', title: '问点墨快捷入口', text: '有不懂的直接点这里问，或者点旁边的按钮快速进入常用页面。', placement: 'bottom' },
      { target: '.st-verdict, .st-meter', title: '今日建议', text: '根据你的进度给出今天先做什么，不需要自己排。', placement: 'top' },
    ],
  },
  'chat.html': {
    name: '问点墨',
    intro: '这里就是通用的 AI 对话页面，首页和这里共用同一条会话。',
    steps: [
      { target: '.td-head', title: '当前上下文', text: '顶部显示当前工作区、讲次和上下文；右边的「会话」可以切换历史会话。', placement: 'bottom' },
      { target: '.td-thread', title: '对话记录', text: '你问过的话、AI 的富文本回答都会留在这里；执行过程只在运行时展开。', placement: 'top' },
      { target: '.td-composer', title: '输入与工具', text: '和首页同一套发送条：@ 引用、模式、权限、模型、语音和发送。', placement: 'top' },
    ],
  },
  'todayplan.html': {
    name: '今日安排',
    intro: '今天要学的任务按顺序排在这里。',
    steps: [
      { target: '.tp-kpis', title: '今日概览', text: '先看今天安排了多少分钟、几项任务和完成进度。', placement: 'bottom' },
      { target: '.tp-meter', title: '时间预算', text: '进度条反映今天已用/剩余时间，超了会给出提示。', placement: 'bottom' },
      { target: '.tp-words', title: '今日单词', text: '如果今天安排了背词，这里会列出要复习的词。', placement: 'top' },
    ],
  },
  'airun.html': {
    name: 'AI 执行 · 思考搜课',
    intro: 'AI 执行页展示这一轮它做了什么；现在每一步都是人话卡片。',
    steps: [
      { target: '.ar-side', title: '会话与工作区', text: '左侧是当前工作区、会话列表和工作区入口；切会话不会丢正在跑的轮次。', placement: 'right' },
      { target: '.ar-steps, .ar-res', title: '执行过程', text: '每一步会显示动作、结果、状态和耗时；想看工具名/参数再点「详情」。', placement: 'top' },
      { target: '.ar-composer', title: '继续追问', text: '看完可以在这里接着问；发送条与首页、问点墨保持一致。', placement: 'top' },
    ],
  },
  'aiintake.html': {
    name: 'AI 执行 · 核时长入库',
    intro: '搜到的课程在真正入库前，要核分集数和总时长。',
    steps: [
      { target: '.ai-side', title: '侧栏', text: '这里可以切换会话和工作区，和首页保持一致。', placement: 'right' },
      { target: '.ai-main', title: '核验与入库', text: '中间展示待核验的课程；核对通过后可以点入库变成可学的讲次。', placement: 'top' },
      { target: '.ai-receipt, .ai-course', title: '课程结果', text: '这门课的标题、分集和时长会在这里列出来，确认没问题再入库。', placement: 'top' },
    ],
  },
  'aiask.html': {
    name: 'AI 提问卡',
    intro: 'AI 需要你拍板时，会在这里问几个问题。',
    steps: [
      { target: '.ask-main', title: '问题卡片', text: '问题会一次列全，能点选项也能自己打字回答。', placement: 'top' },
      { target: '.ask-card, .ask-main .ask-bubble', title: '你的选择', text: '选好后点发送，答案会直接继续当前这一轮对话。', placement: 'top' },
    ],
  },
  'aiconfirm.html': {
    name: 'AI 需确认',
    intro: 'AI 要修改本机数据时，会先停在这里等你确认。',
    steps: [
      { target: '.cf-main', title: '待确认操作', text: '这里会写清楚要调用的工具、参数和影响范围。', placement: 'top' },
      { target: '.cf-card, .cf-main .btn-primary', title: '确认或取消', text: '确认后才会真正执行；不想改就取消，不会动你的数据。', placement: 'top' },
    ],
  },
  'aiplan.html': {
    name: 'AI 方案文档',
    intro: 'AI 会把学习方案先写成可读的文档，再由你决定是否执行。',
    steps: [
      { target: '.pl-main', title: '方案内容', text: '方案会分块展示，重点看排期、科目和每天时长。', placement: 'top' },
      { target: '.pl-card, .pl-les', title: '课程与安排', text: '这里列出用到的课程和相关讲次，确认是否适合你。', placement: 'top' },
    ],
  },
  'aibuild.html': {
    name: 'AI 造物层',
    intro: '批准方案后，AI 会按你的工作区把页面「造」出来。',
    steps: [
      { target: '.bd-canvas', title: '工作区画布', text: '这里展示的是真实页面，不是替代页；动画结束后可以直接操作。', placement: 'top' },
      { target: '.bd-hud', title: '施工进度', text: '顶部 HUD 显示当前在做什么，可以跳过动画直接看结果。', placement: 'bottom' },
      { target: '.bd-finish', title: '完成', text: '造完后点完成，就能进入真正的工作区。', placement: 'left' },
    ],
  },
  'aioffline.html': {
    name: 'AI 断网 / 模型不可用',
    intro: '模型连不上时不会假装成功，而是如实说明。',
    steps: [
      { target: '.ao-main', title: '发生了什么', text: '这里会写清楚是网络、Key 还是模型通道的问题。', placement: 'top' },
      { target: '.ao-err, .ao-main .btn', title: '下一步', text: '按提示检查配置或稍后重试；本机缓存和已有数据不受影响。', placement: 'top' },
    ],
  },
  'aistop.html': {
    name: 'AI 停止',
    intro: '这一轮被停下来了，已经生成的内容还在。',
    steps: [
      { target: '.as-main', title: '半截回答', text: '这里保留停下前已经说出的内容，不会丢。', placement: 'top' },
      { target: '.as-answer, .as-main .btn', title: '继续或重发', text: '可以回到执行页重新发送，或继续当前会话。', placement: 'top' },
    ],
  },
  'askpractice.html': {
    name: '提问抽屉 · 练习',
    intro: '在练习里对某道题有疑问，会带着题面和你的选项问 AI。',
    steps: [
      { target: '.ap-paper', title: '题目信息', text: '左上角保留原题、你的选项和正确答案，AI 回答都基于它。', placement: 'bottom' },
      { target: '.ap-under-main, .ap-rail-card', title: '继续问', text: '在下面输入你的问题，或者点快捷问题直接问。', placement: 'top' },
      { target: '.ap-sugg', title: '快捷问题', text: '不知道问什么就点这些建议，会直接带上下文提问。', placement: 'top' },
    ],
  },
  'askclassroom.html': {
    name: '提问抽屉 · 课堂',
    intro: '在课堂里可以就当前讲次和这一帧提问。',
    steps: [
      { target: '.cl-grid', title: '课堂上下文', text: '左侧保留当前讲次和视频画面，右侧是提问抽屉。', placement: 'top' },
      { target: '.cl-player', title: '当前帧', text: 'AI 会带着当前讲次和播放秒数回答，不用重复说明在看哪。', placement: 'bottom' },
      { target: '.ac-drawer, .cl-left', title: '提问区域', text: '在抽屉里输入问题，回答会以富文本展示。', placement: 'left' },
    ],
  },
  'courses.html': {
    name: '课程库',
    intro: '这里管理你已经入库的课程。',
    steps: [
      { target: '.cs-filters', title: '按科目筛选', text: '点上面的胶囊切换科目，只看你要学的课。', placement: 'bottom' },
      { target: '.cs-kpis', title: '课程统计', text: '这里显示课程、讲次和总时长等概览。', placement: 'bottom' },
      { target: '.page-head', title: '新增课程', text: '想加新课程可以回首页/问点墨搜课，核对后入库。', placement: 'bottom' },
    ],
  },
  'coursehome.html': {
    name: '课程主页',
    intro: '一门课的所有讲次、进度和资料都在这里。',
    steps: [
      { target: '.ch-cover', title: '课程信息', text: '顶部是课程标题、来源和总体进度。', placement: 'bottom' },
      { target: '.ch-next', title: '继续学习', text: '这里直接接着你上次没看完的讲次继续。', placement: 'bottom' },
      { target: '.ch-stats', title: '学习数据', text: '已完成讲次、总时长和缓存情况一目了然。', placement: 'bottom' },
    ],
  },
  'classroom.html': {
    name: '课堂',
    intro: '课堂页边看视频边记笔记、做题、截图。',
    steps: [
      { target: '.cl-grid', title: '课堂布局', text: '左边是视频和笔记，右边是当前讲的重点与练习。', placement: 'top' },
      { target: '.cl-player', title: '视频播放', text: '有 ffmpeg 时自动合流高清；没有 ffmpeg 会自动降级 480P 单文件，仍可拖进度条。', placement: 'bottom' },
      { target: '.cl-left', title: '笔记与提问', text: '可以记笔记、截当前帧，或直接对当前这一帧问 AI。', placement: 'right' },
    ],
  },
  'explain.html': {
    name: '讲题',
    intro: '讲题页把一道题拆成可核对的步骤，并给出对应翻译和动手件。',
    steps: [
      { target: '.ex-q', title: '题面与选项', text: '先确认题干、你的选项和正确答案；材料也会完整展示。', placement: 'bottom' },
      { target: '.ex-sec', title: '分步讲解', text: '按定位、依据、判断、纠错分块解释，引文可以回到原文核对。', placement: 'top' },
      { target: '.ex-top .ex-ask, .ex-top .ex-translate', title: '翻译与追问', text: '英文题可以点「翻译」；不懂就点「问 AI 这题」继续追问。', placement: 'bottom' },
    ],
  },
  'practice.html': {
    name: '练习',
    intro: '按科目和题型挑题，练习结果会进入错题与熟练度。',
    steps: [
      { target: '.pr-bar', title: '范围切换', text: '顶部切换整门课/分题型，下面显示题量和已做情况。', placement: 'bottom' },
      { target: '.pr-set', title: '题目设置', text: '这里选本次练习的题源、范围与题量。', placement: 'bottom' },
      { target: '.pr-filters', title: '筛选', text: '可以按题型或状态筛选，点开始进入做题。', placement: 'top' },
    ],
  },
  'vocab.html': {
    name: '背单词',
    intro: '背词页按词书分组推进，并记录你对每个词的掌握程度。',
    steps: [
      { target: '.vc-queue, .vc-qrow', title: '词表与队列', text: '左侧是本次词表和进度，可以点词切换。', placement: 'right' },
      { target: '.vc-mid', title: '当前单词', text: '中间显示单词、释义和例句；听音拼写时可以隐藏单词自己拼。', placement: 'top' },
      { target: '.vc-grid', title: '认识 / 模糊 / 不认识', text: '选一档就会记录并进入下一个词。', placement: 'top' },
    ],
  },
  'exam.html': {
    name: '考场',
    intro: '考场用整套真题卷按考试节奏作答，交卷后出成绩与错题解析。',
    steps: [
      { target: '.xm-stats', title: '考试概览', text: '这里显示可用的试卷、历史成绩和练习进度。', placement: 'bottom' },
      { target: '.xm-sheet', title: '试卷列表', text: '选一套卷子开始模拟考试；也可以查看之前的答题记录。', placement: 'top' },
      { target: '.xm-rows', title: '开始作答', text: '点试卷上的开始按钮进入限时作答。', placement: 'top' },
    ],
  },
  'schedule.html': {
    name: '课表',
    intro: '课表把你的学习目标拆到每周/每天。',
    steps: [
      { target: '.sc-kpis', title: '计划概览', text: '顶部显示距离考试、每天时长和总进度。', placement: 'bottom' },
      { target: '.sc-setup', title: '考试与预算设置', text: '在这里改考试日期、每天可学分钟数，计划会跟着重排。', placement: 'bottom' },
      { target: '.page-head', title: '课表内容', text: '下面按周展示安排，可以回到今日看今天具体学什么。', placement: 'bottom' },
    ],
  },
  'stats.html': {
    name: '统计',
    intro: '统计页把你的学习数据汇总成趋势和弱项。',
    steps: [
      { target: '.st-kpis', title: '关键数字', text: '顶部是学习时长、完成讲次、正确率等核心指标。', placement: 'bottom' },
      { target: '.st-meter', title: '完成度', text: '进度条显示各科目/计划的完成情况。', placement: 'bottom' },
      { target: '.st-boxbars, .st-boxbars', title: '分布与弱项', text: '下面的柱状图帮你看时间和错因分布，优先补最弱的一块。', placement: 'top' },
    ],
  },
  'skills.html': {
    name: '技能中心',
    intro: '技能中心展示本机可用的技能包和触发方式。',
    steps: [
      { target: '.page-head', title: '技能中心', text: '这里列出本机已有的技能，每个技能都有适用场景和触发词。', placement: 'bottom' },
      { target: '.sk-grid', title: '技能列表', text: '点开卡片可以查看规则和字段，也可以到设置里管理。', placement: 'top' },
      { target: '.sk-card', title: '单个技能', text: '卡片上写明了它什么时候会被调用，以及需要哪些输入。', placement: 'bottom' },
    ],
  },
  'haloflux.html': {
    name: '光环',
    intro: '光环把本机学习状态做成一块会呼吸的实时可视化：粒子沿神经网线流动，记忆会自动巡展，也能切到星图自己点。',
    steps: [
      { target: '.hf-kpis', title: '核心指标', text: '记忆、关联、讲次、到期词、在跑五个数字全部取自本机真实统计。', placement: 'bottom' },
      { target: '.hf-modes', title: '两种看法', text: '「运行时」看光子沿网线流动与环节点脉动；「记忆场」切到记忆星图，点任意星点查看对应记忆。', placement: 'bottom' },
      { target: '.hf-ctlbar', title: '实时控制', text: '「动效 开/关」随时暂停或恢复动画，「刷新」重新拉取数据，旁边是实时同步时间。', placement: 'bottom' },
      { target: '.hf-stage', title: '活体光环', text: '大环自转、粒子沿 51 条网线流动、枢纽涟漪扩散；记忆卡每 4.6 秒自动巡展下一条。', placement: 'left' },
    ],
  },
  'notesall.html': {
    name: '笔记（全部课）',
    intro: '全部课笔记按课程汇总，方便跨课程搜索和整理。',
    steps: [
      { target: '.nt-bar', title: '范围与操作', text: '顶部可以切换范围、刷新和新建笔记。', placement: 'bottom' },
      { target: '.nt-board', title: '笔记画板', text: '这里集中展示各课程的笔记，可搜索和筛选。', placement: 'top' },
      { target: '.nt-acts', title: '添加与刷新', text: '需要新笔记点这里；从外部来源同步也在这一排。', placement: 'bottom' },
    ],
  },
  'notes.html': {
    name: '笔记（这一门课）',
    intro: '这一页只看当前课程的笔记，和课堂里的笔记是同一份。',
    steps: [
      { target: '.nd-bar', title: '课程与搜索', text: '顶部选科目、搜索或切换笔记视图。', placement: 'bottom' },
      { target: '.nd-board', title: '课程笔记', text: '笔记按课程展示，课堂里记的会同步出现在这里。', placement: 'top' },
      { target: '.nd-acts', title: '新建与同步', text: '可以新建笔记，或从外部笔记源同步。', placement: 'bottom' },
    ],
  },
  'shots.html': {
    name: '截图库',
    intro: '课堂里截下的画面都收在截图库。',
    steps: [
      { target: '.sh-bar', title: '筛选工具', text: '顶部按课程、讲次筛选，也可以搜索和批量操作。', placement: 'bottom' },
      { target: '.sh-main', title: '截图墙', text: '这里按时间展示截图，点开可以看大图或回到对应讲次。', placement: 'top' },
      { target: '.sh-left', title: '来源与统计', text: '左侧显示截图来源和数量。', placement: 'right' },
    ],
  },
  'writing.html': {
    name: '作文',
    intro: '作文页可以按题目写、看范文、保存草稿并获取评分。',
    steps: [
      { target: '.wr-kpis', title: '作文概览', text: '顶部显示题量、已写和评分等统计。', placement: 'bottom' },
      { target: '.wr-sheet', title: '写作区', text: '在这里写作文，可以随时保存草稿或提交评分。', placement: 'top' },
      { target: '.wr-row-words', title: '可用词', text: '题目关联的词条在这里，点击可以插入或参考。', placement: 'bottom' },
    ],
  },
  'canvas.html': {
    name: '画布',
    intro: '画布页管理思维导图，可以新建或打开已有导图。',
    steps: [
      { target: '.cv-bar', title: '画布工具栏', text: '顶部可以切换视图、选科目和搜索画布。', placement: 'bottom' },
      { target: '.cv-tabs', title: '视图切换', text: '在「画布」和「图库」之间切换，图库会展示所有截图与图片。', placement: 'bottom' },
      { target: '.cv-board', title: '画布区域', text: '这里展示选中科目的思维导图，点一张进入编辑。', placement: 'top' },
    ],
  },
  'canvasedit.html': {
    name: '画布 · 编辑',
    intro: '画布编辑页可以拖动节点、连线、改颜色并导出。',
    steps: [
      { target: '.ce-tools', title: '编辑工具', text: '顶部是缩放、布局和导出工具。', placement: 'bottom' },
      { target: '.ce-stage', title: '导图舞台', text: '拖动空白处平移、拖动节点调整位置；节点和连线始终对齐。', placement: 'top' },
      { target: '.ce-insp', title: '节点检查器', text: '选中节点后在这里改文字、类型和颜色。', placement: 'left' },
    ],
  },
  'search.html': {
    name: '搜索',
    intro: '搜索页同时搜本机课程、题库、笔记和网上资料。',
    steps: [
      { target: '.sr-searchrow', title: '搜索框', text: '输入关键词回车；不知道搜什么可以先点下面的推荐词。', placement: 'bottom' },
      { target: '.sr-pills', title: '推荐与范围', text: '推荐词和筛选胶囊可以快速缩小范围。', placement: 'bottom' },
      { target: '.sr-cats', title: '分类结果', text: '结果按课程、题目、讲次、笔记等分类展示。', placement: 'top' },
    ],
  },
  'agent.html': {
    name: '设置',
    intro: '设置页管模型通道、权限档、语音、备份和新手引导。',
    steps: [
      { target: '.ag-nav', title: '设置分类', text: '左侧按类别切换设置项。', placement: 'right' },
      { target: '.ag-main', title: '当前设置', text: '右侧是当前分类的具体配置。', placement: 'top' },
      { target: '.ag-models, .ag-group', title: '模型与权限', text: '模型 Key、通道和权限档都在这里管理，改完会即时生效。', placement: 'top' },
      { target: '.v16-tour-settings', title: '新手引导重播', text: '这里可以重看本页引导，或重置全部页面的新手引导。', placement: 'top' },
    ],
  },
  'examrun.html': {
    name: '考场 · 作答',
    intro: '这是限时作答页，所有操作都会自动记录。',
    steps: [
      { target: '.er-top', title: '计时与交卷', text: '顶部显示计时、答题卡和交卷按钮；可以先看答题卡再作答。', placement: 'bottom' },
      { target: '.er-card', title: '题目与材料', text: '长阅读会在左边固定材料、右边做题，两边可以独立滚动。', placement: 'bottom' },
      { target: '.er-sheet-btn', title: '答题卡', text: '点这里打开答题卡，快速跳到任意题目或标记检查。', placement: 'bottom' },
    ],
  },
  'practicerun.html': {
    name: '练习 · 做题',
    intro: '这是练习做题页，答完会立刻判分并记录错因。',
    steps: [
      { target: '.prr-top', title: '进度与求助', text: '顶部显示当前题号和进度，也可以带题面问助手。', placement: 'bottom' },
      { target: '.prr-card', title: '题目', text: '有阅读材料时会左右分栏：材料固定在左，题目在右；材料还支持「翻译/看原文」。', placement: 'bottom' },
      { target: '.prr-nav', title: '上一题 / 下一题', text: '答完后用这里切题，底部进度条也可以直接点题号跳转。', placement: 'top' },
    ],
  },
  'examresult.html': {
    name: '考场 · 结果',
    intro: '交卷后在这里看分数、各题型得分和错题解析。',
    steps: [
      { target: '.xr-score', title: '成绩单', text: '顶部是本次得分和用时等概览。', placement: 'bottom' },
      { target: '.xr-types', title: '题型分布', text: '这里按题型拆开看得分和正确率，找出薄弱项。', placement: 'top' },
      { target: '.xr-track, .xr-pend', title: '错题与解析', text: '下面可以看错题列表，并逐题进入讲题解析。', placement: 'top' },
    ],
  },
}
