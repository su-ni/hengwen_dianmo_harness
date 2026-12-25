/* airun.html · AI 执行（思考搜课）
   - 读 V16Data.agent 共享快照（home / chat 带进来的同一轮）+ agent_history 最近记录
   - ctx.params.text / resume 且无在跑轮次 → agent.start（不 await 整条流）
   - setup 订阅快照，rAF 节流 redraw({refresh:false})；end.pending → aiconfirm
   - 课卡 / 工具行 / 思考块 / 状态条全部来自真实事件与工具回执（ui.kind='courses'） */
import type { AgentRunSnapshot, ApiError, ScreenCtx, ScreenDef } from '../../types'

interface UiState { perm: any; mode: any; effort: any }

interface AirunState {
  guard?: 'no_workspace' | 'base_error' | 'loading'
  runId: number | null
  snap: AgentRunSnapshot | null
  history: any[]
  sessions: any[]
  ui: UiState
}

const TOOL_LABEL: Record<string, string> = {
  bili_search: '搜 B 站课程', bili_verify: '核对课程', bili_pages: '拉分集表',
  course_add: '入库课程', course_add_many: '批量入库', plan_today: '排今日任务',
  plan_doc_write: '写方案', plan_set_budget: '设置预算', plan_from_sentence: '从一句话排计划',
  get_current_lesson: '取当前讲次', list_lessons: '列讲次', review_today: '看今日复习',
  ai_providers: '查模型状态', agent_history: '读会话记录', session_list: '列会话',
  stats_overview: '盘数据', web_search: '全网搜索', web_fetch: '读网页',
  list_subjects: '列科目', ai_use: '切换模型', agent_effort: '调思考强度',
  list_errors: '列错题', checkin: '打卡', note_save: '存笔记',
}

const ICON_PLAY = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>'
const ICON_CHECK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
const ICON_ARROW = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
const ICON_STAR = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l2.1 6.4L20.5 11l-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.1z"/></svg>'
const ICON_SEARCH = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/></svg>'
const ICON_CHEV = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 14 6-6 6 6"/></svg>'

function V(): typeof window.V16Data { return window.V16Data }
function el(tag: string, cls?: string | null, text?: string | null, attrs?: Record<string, string | null | undefined>): HTMLElement {
  return V().ui.el(tag, cls || undefined, text, attrs)
}
function q<T extends Element = HTMLElement>(root: ParentNode, sel: string): T | null {
  return root.querySelector(sel) as T | null
}

async function loadUi(ctx: ScreenCtx): Promise<UiState> {
  const [perm, mode, eff] = await Promise.all([
    ctx.api.get<any>('/api/perm', { signal: ctx.signal, timeoutMs: 8000 }),
    ctx.api.get<any>('/api/mode', { signal: ctx.signal, timeoutMs: 8000 }),
    ctx.api.tool<any>('agent_effort', {}, { signal: ctx.signal }),
  ])
  return {
    perm: perm.ok && perm.data ? perm.data : null,
    mode: mode.ok && mode.data ? mode.data : null,
    effort: eff.ok && eff.data ? eff.data : null,
  }
}

function setVal(btn: Element | null, val: string, title?: string): void {
  if (!btn) return
  let b = btn.querySelector('b') as HTMLElement | null
  if (!b) {
    b = document.createElement('b')
    b.className = 'v16-val'
    btn.appendChild(b)
  }
  b.textContent = val
  if (title) {
    btn.setAttribute('title', title)
    btn.setAttribute('aria-label', title)
  }
}

function paintToolbar(root: HTMLElement, st: UiState): void {
  /* 首页 / 问点墨 / 执行页共用同一套发送条：模式 标准 / 权限 完全信任 / 模型 真实模型名 */
  const C = V().ui && V().ui.composer
  if (C && typeof C.paint === 'function') C.paint(root)
}

function renderSidebar(root: HTMLElement, ctx: ScreenCtx, sessions: any[]): void {
  const ws = ctx.ws
  const date = ws && ws.exam_date ? ws.exam_date : ''
  const dl = date ? V().ui.fmt.daysLeft(date) : null
  const et = q(root, '.ar-exam-top span:last-child')
  if (et) et.textContent = date || '未设'
  const en = q(root, '.ar-exam-num b')
  if (en) en.textContent = dl != null ? String(dl) : '—'
  const groups = root.querySelectorAll('.ar-group b')
  if (groups[0]) groups[0].textContent = String(sessions.length)
  const wl = ctx.base && Array.isArray(ctx.base.workspaces) ? ctx.base.workspaces : []
  if (groups[1]) groups[1].textContent = String(wl.length || (ws ? 1 : 0))
  const sess = q(root, '.ar-sess')
  if (sess) {
    sess.replaceChildren()
    if (!sessions.length) {
      const a = el('a', null, null, { href: 'home.html' }) as HTMLAnchorElement
      a.appendChild(el('span', null, '还没有会话'))
      sess.appendChild(a)
    } else {
      sessions.slice(0, 5).forEach((s: any) => {
        const a = el('a', s && s.current ? 'on' : null, null, {
          href: 'chat.html',
          'data-v16-sid': String(s.id || ''),
        }) as HTMLAnchorElement
        a.appendChild(el('span', null, String(s.title || '（还没起名）')))
        sess.appendChild(a)
      })
    }
  }
  if (ws) {
    const ava = q(root, '.ar-ws-ava')
    if (ava) ava.textContent = ws.name.slice(0, 1) || '学'
    const nm = q(root, '.ar-ws-tx b')
    if (nm) nm.textContent = ws.name
    const em = q(root, '.ar-ws-tx em')
    if (em) em.textContent = (date || '未设考试日') + (dl != null ? ' · 距 ' + dl + ' 天' : '')
  }
}

type StepIcon = 'search' | 'check' | 'book' | 'folder' | 'plan' | 'note' | 'translate' | 'spark' | 'list' | 'mic'

const STEP_META: Record<string, { title: string; icon: StepIcon }> = {
  bili_search: { title: '搜索 B 站课程', icon: 'search' },
  web_search: { title: '全网搜资料', icon: 'search' },
  web_fetch: { title: '打开网页读正文', icon: 'book' },
  bili_verify: { title: '核对课程时长与集数', icon: 'check' },
  bili_pages: { title: '拉取分集表', icon: 'list' },
  course_add: { title: '加入课程库', icon: 'folder' },
  course_add_many: { title: '批量加入课程库', icon: 'folder' },
  list_subjects: { title: '看看你的科目', icon: 'book' },
  list_lessons: { title: '列出课程讲次', icon: 'list' },
  kb_search: { title: '翻一翻知识库', icon: 'search' },
  kb_stats: { title: '看看知识库有多大', icon: 'book' },
  get_current_lesson: { title: '看看学到哪一讲', icon: 'book' },
  list_lesson_content: { title: '读这一讲的内容', icon: 'book' },
  list_lesson_words: { title: '读这一讲的词表', icon: 'book' },
  plan_today: { title: '安排今天的任务', icon: 'plan' },
  plan_from_sentence: { title: '从一句话排计划', icon: 'plan' },
  plan_set_budget: { title: '调整学习预算', icon: 'plan' },
  plan_week: { title: '看一眼这周课表', icon: 'plan' },
  review_today: { title: '整理今天要复习的词', icon: 'book' },
  explain_question: { title: '把这道题讲清楚', icon: 'spark' },
  grade_answer: { title: '判一下这道题', icon: 'check' },
  grade_word: { title: '判一下这个单词', icon: 'check' },
  make_quiz: { title: '挑几道练习题', icon: 'list' },
  quiz_gen: { title: '出几道练习题', icon: 'spark' },
  list_exam_papers: { title: '看看有哪些真题卷', icon: 'book' },
  get_exam_paper: { title: '打开一套真题卷', icon: 'book' },
  paper_search: { title: '上网找真题卷', icon: 'search' },
  paper_pull: { title: '把真题卷拉进来', icon: 'folder' },
  stats_overview: { title: '看一下学习统计', icon: 'plan' },
  checkin_calendar: { title: '看看打卡记录', icon: 'check' },
  save_note: { title: '记一条笔记', icon: 'note' },
  get_note: { title: '读一条笔记', icon: 'note' },
  translate_text: { title: '翻译这段内容', icon: 'translate' },
  fs_read: { title: '读一份资料', icon: 'book' },
  fs_grep: { title: '在资料里找内容', icon: 'search' },
  fs_ls: { title: '看看有哪些资料', icon: 'list' },
  list_item_sources: { title: '看看有哪些题库', icon: 'book' },
  search_all: { title: '在本机搜一搜', icon: 'search' },
  search_global: { title: '全库搜索', icon: 'search' },
  mastery_list: { title: '看看掌握情况', icon: 'plan' },
  mastery_record: { title: '记录一次练习结果', icon: 'check' },
  error_tag_stats: { title: '看看错因分布', icon: 'plan' },
  list_errors: { title: '看看错题', icon: 'list' },
}

/* 这些是模型给自己挑工具/读会话状态的内部步骤，对用户没有意义，不放进执行时间线 */
const INTERNAL_TOOLS = new Set([
  'find_tool', 'catalog', 'session_list', 'agent_history', 'ai_providers',
  'agent_effort', 'asr_status', 'intent_parse',
])

const ICON_PATHS: Record<StepIcon, string> = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 5.5v16M8 7h8M8 11h6"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M8 14h3M8 17h6"/>',
  note: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 10h8M8 14h6"/>',
  translate: '<path d="M4 5h9M8.5 5v2c0 3-1.8 6-4.5 8"/><path d="M6 9c1.2 2.5 3.2 4.6 5.5 5.8"/><path d="M13 20l4-10 4 10M14.5 17h5"/>',
  spark: '<path d="M12 2.5l2.1 6.4L20.5 11l-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.1z"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7"/>',
}

function parseObj(v: any): any {
  if (v && typeof v === 'object') return v
  if (typeof v === 'string') {
    const t = v.trim()
    if ((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']'))) {
      try { return JSON.parse(t) } catch { /* not json */ }
    }
  }
  return null
}

function clipText(v: any, n = 86): string {
  const t = String(v == null ? '' : v).replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}

function fmtMs(ms: any): string {
  const n = Number(ms)
  if (!Number.isFinite(n) || n < 0) return ''
  return n >= 1000 ? (n / 1000).toFixed(1) + 's' : Math.round(n) + 'ms'
}

function argHint(name: string, args: any): string {
  if (!args || typeof args !== 'object') return ''
  if (name === 'course_add_many' && Array.isArray(args.items)) return '批量 ' + args.items.length + ' 门'
  if (args.keyword) return '「' + clipText(args.keyword, 28) + '」'
  if (args.q || args.query) return '「' + clipText(args.q || args.query, 28) + '」'
  if (args.title) return '「' + clipText(args.title, 28) + '」'
  if (args.name) return '「' + clipText(args.name, 28) + '」'
  if (args.pattern) return '「' + clipText(args.pattern, 24) + '」'
  if (args.bvid) return String(args.bvid)
  if (args.subject) return '「' + clipText(args.subject, 16) + '」'
  return ''
}

interface StepView {
  title: string
  summary: string
  chips: string[]
  icon: StepIcon
}

function toolNameOf(t: any): string {
  return String((t && (t.name || t.tool || t.n)) || '')
}

function stepView(t: any, courses?: any): StepView {
  const name = toolNameOf(t)
  const meta = STEP_META[name] || { title: '继续处理', icon: 'spark' as StepIcon }
  const args = t && t.args && typeof t.args === 'object' ? t.args : {}
  const o = parseObj(t && t.summary) || {}
  const ui = t && t.ui && typeof t.ui === 'object' ? t.ui : null
  const running = !!(t && t.running)
  const failed = !running && (t.ok === false || !!t.error)
  const chips: string[] = []
  let title = meta.title
  let summary = ''

  if (running) {
    summary = clipText(t.substep || t.desc || '正在处理…', 92)
    return { title, summary, chips, icon: meta.icon }
  }
  if (failed) {
    summary = '这一步没成功：' + clipText(t.error || o.error || o.reason || '原因没拿到', 90)
    return { title, summary, chips, icon: meta.icon }
  }

  if (name === 'list_subjects') {
    const u = ui && ui.kind === 'subjects' ? ui : null
    const arr: any[] = u && Array.isArray(u.items) ? u.items : (Array.isArray(o.subjects) ? o.subjects : (Array.isArray(o.items) ? o.items : []))
    const names = arr.map((x: any) => String((x && (x.name || x.id)) || '')).filter(Boolean)
    const shorts = names.map((n) => clipText(n, 12))
    title = '看看你的科目'
    if (names.length) summary = '发现 ' + names.length + ' 个科目：' + shorts.slice(0, 3).join('、') + (names.length > 3 ? '…' : '')
    else summary = '这个工作区还没有挂科目'
    chips.push(...shorts.slice(0, 5))
    if (names.length > 5) chips.push('+' + (names.length - 5))
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'bili_search' || (name === 'web_search' && ui && ui.kind === 'courses')) {
    const items: any[] = ui && Array.isArray(ui.items) ? ui.items : (Array.isArray(o.items) ? o.items : [])
    const kw = String((ui && ui.keyword) || o.keyword || args.keyword || '').trim()
    const n = ui && ui.n != null ? Number(ui.n) : (o.count != null ? Number(o.count) : items.length)
    title = '搜索 B 站课程'
    summary = (kw ? '「' + clipText(kw, 30) + '」 · ' : '') + '找到 ' + (Number.isFinite(n) ? n : items.length) + ' 门候选课程，下面可以挑一门'
    if (items.length) chips.push(...items.slice(0, 2).map((x: any) => clipText(x.title || x.name || x.bvid || '', 16)))
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'web_search') {
    const ch = o.channels || {}
    const v = ch.video && Array.isArray(ch.video.items) ? ch.video.items.length : 0
    const w = ch.web && Array.isArray(ch.web.items) ? ch.web.items.length : 0
    summary = '全网找到 ' + v + ' 个视频、' + w + ' 篇网页' + (o.keyword ? '（' + clipText(o.keyword, 22) + '）' : '')
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'bili_verify') {
    const u = ui && ui.kind === 'verify' ? ui : null
    const list = courses && Array.isArray(courses.items) ? courses.items : []
    const hit = list.find((x: any) => x && String(x.bvid || '') === String(args.bvid || ''))
    const nm = String((u && u.title) || o.title || (hit && hit.title) || args.title || args.bvid || '这门课')
    const ok = (u ? u.ok !== false : o.ok !== false) && t.ok !== false
    const pages = u ? u.pages : o.pages
    const hours = u ? u.hours : o.hours
    const bits: string[] = []
    if (pages != null) bits.push(pages + ' 集')
    if (hours != null) bits.push(hours + ' 小时')
    summary = '《' + clipText(nm, 34) + '》' + (bits.length ? ' · ' + bits.join(' · ') : '') + ' · ' + (ok ? '核对通过' : '对不上')
    if (ok) chips.push('分集数对得上', '总时长对得上')
    else chips.push(clipText((u && u.reason) || o.reason || '分集数或总时长对不上', 28))
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'bili_pages') {
    const u = ui && ui.kind === 'pages' ? ui : null
    const pages: any[] = Array.isArray(o.pages) ? o.pages : []
    const total = (u && u.total != null) ? u.total : (o.total != null ? o.total : pages.length)
    const totalMin = (u && u.total_min != null) ? u.total_min : o.total_min
    summary = '拿到 ' + total + ' 集分集表' + (totalMin != null ? ' · 共 ' + totalMin + ' 分钟' : '')
    if (total) chips.push('分集表已拿到')
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'course_add') {
    const u = ui && ui.kind === 'course_add' ? ui : null
    const nm = String((u && u.name) || o.name || o.title || args.name || args.title || '课程')
    summary = (u && u.say) ? clipText(u.say, 88) : (o.say ? clipText(o.say, 88) : ('已加入课程库：' + clipText(nm, 34)))
    chips.push('已入库')
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'course_add_many') {
    const u = ui && ui.kind === 'course_add_many' ? ui : null
    const added = (u && u.added != null) ? Number(u.added) : (o.added != null ? Number(o.added) : (Array.isArray(o.items) ? o.items.length : 0))
    const failedN = (u && u.failed != null) ? Number(u.failed) : (o.failed != null ? Number(o.failed) : 0)
    const say = (u && u.say) || o.say
    summary = say ? clipText(say, 88) : ('已加入 ' + added + ' 门课程' + (failedN ? '，' + failedN + ' 门没成功' : ''))
    if (added) chips.push('入库 ' + added + ' 门')
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'kb_search') {
    const u = ui && ui.kind === 'kb' ? ui : null
    const hits: any[] = u && Array.isArray(u.hits) ? u.hits : (Array.isArray(o.hits) ? o.hits : [])
    const weak = u ? !!u.weak : !!o.weak
    const scanned = u ? u.scanned : o.scanned
    const say = (u && u.say) || o.say
    if (!hits.length) summary = say ? clipText(say, 92) : '知识库里没有找到对得上的内容'
    else if (weak) summary = '没有特别对得上的资料（扫了 ' + (scanned || '—') + ' 条，只找到相近的）'
    else summary = '找到 ' + hits.length + ' 条相关资料'
    hits.slice(0, 2).forEach((h: any) => {
      const nm = String((h && (h.title || h.name || h.text)) || '').trim()
      if (nm) chips.push(clipText(nm, 20))
    })
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'list_lesson_content') {
    const u = ui && ui.kind === 'lesson_content' ? ui : null
    const nm = String((u && u.title) || o.title || args.lesson_id || '这一讲')
    const pts = u ? Number(u.points || 0) : (Array.isArray(o.points) ? o.points.length : 0)
    summary = '读了「' + clipText(nm, 32) + '」' + (pts ? ' · ' + pts + ' 个知识点' : '')
    const subj = (u && u.subject_name) || o.subject_name
    if (subj) chips.push(String(subj))
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'get_current_lesson') {
    const u = ui && ui.kind === 'lesson' ? ui : null
    const les = o.lesson || {}
    const nm = String((u && u.title) || les.title || o.lesson_title || '当前讲次')
    summary = '当前学到「' + clipText(nm, 32) + '」'
    const subj = (u && u.subject) || (o.subject && o.subject.name)
    if (subj) chips.push(String(subj))
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'plan_today') {
    const u = ui && ui.kind === 'plan' ? ui : null
    const rows: any[] = u && Array.isArray(u.rows) ? u.rows : (Array.isArray(o.rows) ? o.rows : (Array.isArray(o.items) ? o.items : []))
    const n = u && u.n != null ? u.n : rows.length
    const rule = (u && u.rule) || o.rule
    summary = '排好今天 ' + n + ' 项任务' + (rule ? ' · ' + clipText(rule, 26) : '')
    rows.slice(0, 2).forEach((r: any) => { if (r && r.title) chips.push(clipText(r.title, 18)) })
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'translate_text') {
    const u = ui && ui.kind === 'translate' ? ui : null
    const chars = (u && u.chars != null) ? u.chars : (o.chars != null ? o.chars : (args.text ? String(args.text).length : 0))
    const ok = u ? u.ok !== false : o.ok !== false
    summary = !ok ? '翻译没成功' : ('翻译完成' + (chars ? ' · ' + chars + ' 字' : '') + '（免费翻译）')
    const tgt = (u && u.target) || o.target
    const src = (u && u.source) || o.source
    if (tgt) chips.push(String(src || 'auto') + ' → ' + String(tgt))
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'explain_question') {
    const topic = (ui && ui.kind === 'explain' && ui.topic) || o.topic
    summary = '把这道题讲清楚了' + (topic ? ' · ' + clipText(topic, 22) : '')
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'make_quiz' || name === 'quiz_gen') {
    const n = (ui && ui.kind === 'quiz' && ui.n != null) ? ui.n : (o.count != null ? o.count : (Array.isArray(o.questions) ? o.questions.length : 0))
    summary = (name === 'make_quiz' ? '挑出 ' : '出了 ') + n + ' 道练习题'
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'fs_grep' || name === 'search_all' || name === 'search_global') {
    summary = o.say ? clipText(o.say, 92) : ('找到 ' + (Array.isArray(o.hits) ? o.hits.length : 0) + ' 处相关内容')
    return { title, summary, chips, icon: meta.icon }
  }
  if (name === 'fs_read') {
    summary = o.say ? clipText(o.say, 92) : ('读完了' + (args.path ? '「' + clipText(String(args.path).split(/[\\/]/).pop(), 28) + '」' : ''))
    return { title, summary, chips, icon: meta.icon }
  }

  /* 通用兜底：优先用工具自己回的中文 say，其次参数提示，绝不把 JSON 原样倒给用户 */
  if (o.say) summary = clipText(o.say, 92)
  else if (typeof t.summary === 'string' && t.summary.trim() && !/^[\[{]/.test(t.summary.trim())) summary = clipText(t.summary, 92)
  else if (argHint(name, args)) summary = argHint(name, args)
  else summary = '这一步完成了'
  return { title, summary, chips, icon: meta.icon }
}

function toolRow(t: any, courses?: any): HTMLElement {
  const view = stepView(t, courses)
  const running = !!(t && t.running)
  const failed = !running && (t.ok === false || !!t.error)
  const row = el('div', 'ar-tool ar-step' + (failed ? ' is-fail' : '') + (running ? ' is-run' : ''))
  row.setAttribute('data-tool', toolNameOf(t))
  row.setAttribute('data-step-title', view.title)
  const ico = el('span', 'ar-step-ico is-' + view.icon)
  ico.setAttribute('aria-hidden', 'true')
  ico.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' + (ICON_PATHS[view.icon] || ICON_PATHS.spark) + '</svg>'
  const main = el('div', 'ar-step-main')
  const head = el('div', 'ar-step-head')
  head.appendChild(el('span', 'ar-step-title', view.title))
  const status = el('span', 'ar-step-status' + (failed ? ' is-fail' : running ? ' is-run' : ' is-ok'), running ? '进行中' : (failed ? '没成功' : '完成'))
  head.appendChild(status)
  if (!running && typeof t.ms === 'number') head.appendChild(el('span', 'ar-step-ms', fmtMs(t.ms)))
  main.appendChild(head)
  main.appendChild(el('div', 'ar-step-sub', view.summary))
  if (view.chips.length) {
    const chips = el('div', 'ar-step-chips')
    view.chips.slice(0, 6).forEach((c) => chips.appendChild(el('span', 'ar-step-chip', c)))
    main.appendChild(chips)
  }

  /* 技术细节默认收起：写代码的人想看工具名/参数时再展开，普通用户只看到人话 */
  let detailText = ''
  if (t && t.name) detailText += '工具：' + String(t.name) + '\n'
  if (t && t.args && typeof t.args === 'object' && Object.keys(t.args).length) {
    try { detailText += '参数：' + JSON.stringify(t.args) + '\n' } catch { /* noop */ }
  }
  if (t && t.summary) detailText += '回执：' + clipText(t.summary, 600)
  if (detailText.trim()) {
    const more = el('button', 'ar-step-more', '详情', { type: 'button', 'aria-expanded': 'false' }) as HTMLButtonElement
    more.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopPropagation()
      const det = row.querySelector<HTMLElement>('.ar-step-detail')
      if (!det) return
      const open = det.hidden
      det.hidden = !open
      more.setAttribute('aria-expanded', open ? 'true' : 'false')
      more.textContent = open ? '收起' : '详情'
      row.classList.toggle('is-open', open)
    })
    head.appendChild(more)
    const det = el('div', 'ar-step-detail')
    det.hidden = true
    const pre = el('pre', 'ar-step-pre', detailText.trim())
    det.appendChild(pre)
    main.appendChild(det)
  }

  row.append(ico, main)
  return row
}

function courseCard(item: any, idx: number, hi: boolean): HTMLElement {
  const card = el('article', 'ar-card' + (hi ? ' ar-card-hi' : ''))
  const top = el('div', 'ar-toprow')
  const cv = el('div', 'ar-cv ar-cv-' + ['o', 'b', 'y', 'v', 'g', 'p'][idx % 6])
  cv.innerHTML = '<svg class="ar-cv-art" viewBox="0 0 92 58" aria-hidden="true"><path d="M2 54 C 20 50, 26 34, 42 37 S 66 30, 90 8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity=".85"/><circle cx="78" cy="36" r="2.4" fill="currentColor" opacity=".9"/></svg>'
  cv.appendChild(el('span', 'ar-cv-label', String(item.title || '').slice(0, 2) || '课'))
  if (hi) cv.appendChild(el('span', 'ar-cv-tag', '候选'))
  cv.appendChild(el('span', 'ar-cv-dur', V().ui.fmt.duration(item.secs)))
  const tx = el('div', 'ar-tx')
  tx.appendChild(el('h3', 'ar-t', String(item.title || '未命名课程')))
  tx.appendChild(el('p', 'ar-m', (item.up || '未知 UP') + ' · ' + V().ui.fmt.num(item.play, '0') + ' 播放'))
  top.append(cv, tx)
  const acts = el('div', 'ar-acts')
  const prev = el('button', 'ar-prev', null, {
    type: 'button', 'data-v16-act': 'preview', 'data-bvid': String(item.bvid || ''),
    'data-title': String(item.title || ''), 'aria-label': '预览 ' + String(item.title || ''),
  }) as HTMLButtonElement
  prev.innerHTML = ICON_PLAY + '<span>预览</span>'
  const use = el('button', 'ar-use', null, {
    type: 'button', 'data-v16-act': 'use', 'data-bvid': String(item.bvid || ''),
    'data-title': String(item.title || ''),
  }) as HTMLButtonElement
  use.innerHTML = ICON_CHECK + '<span>用这门</span>'
  acts.append(prev, use)
  card.append(top, acts)
  return card
}

function lastCourses(tools: any[]): any | null {
  for (let i = tools.length - 1; i >= 0; i--) {
    const ui = tools[i] && tools[i].ui
    if (ui && ui.kind === 'courses' && Array.isArray(ui.items)) return ui
  }
  return null
}

function lastAssistant(history: any[]): any | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const r = history[i]
    if (r && r.role === 'assistant' && ((r.content || '').trim() || (r.steps && r.steps.length))) return r
  }
  return null
}

function lastUser(history: any[]): string {
  for (let i = history.length - 1; i >= 0; i--) {
    const r = history[i]
    if (r && r.role === 'user' && (r.content || '').trim()) return String(r.content)
  }
  return ''
}

interface View {
  userText: string
  think: string
  text: string
  tools: any[]
  runningTool: any | null
  courses: any | null
  running: boolean
  ask: any | null
  pending: any | null
  error: ApiError | null
  rounds: number
  steps: number
  usage: any
  status: string
  stopped: boolean
}

function buildView(snap: AgentRunSnapshot | null, history: any[]): View {
  const out: View = {
    userText: '', think: '', text: '', tools: [], runningTool: null, courses: null,
    running: false, ask: null, pending: null, error: null, rounds: 0, steps: 0,
    usage: null, status: 'idle', stopped: false,
  }
  if (snap) {
    const end: any = snap.end || {}
    out.running = snap.status === 'running' || snap.status === 'stopping'
    out.status = snap.status
    out.stopped = snap.status === 'stopped' || !!end.stopped
    out.userText = String((snap.body && snap.body.text) || '') || lastUser(history)
    if (!out.userText && snap.body && (snap.body as any).resume) out.userText = '接着上一轮干'
    out.think = snap.think || ''
    out.text = snap.text || (end && end.text) || ''
    out.tools = snap.toolCalls || []
    out.courses = lastCourses(out.tools)
    out.ask = snap.ask || (end && end.ask) || null
    out.pending = snap.pending || (end && end.pending) || null
    out.error = snap.error || null
    out.usage = end && end.usage ? end.usage : null
    out.steps = out.tools.length
    for (let i = snap.trace.length - 1; i >= 0; i--) {
      const ev = snap.trace[i]
      if (ev && ev.t === 'step' && typeof ev.n === 'number') { out.rounds = ev.n; break }
    }
    if (!out.rounds && typeof end.rounds === 'number') out.rounds = end.rounds
    let runEv: any = null
    let sub = ''
    for (let i = 0; i < snap.trace.length; i++) {
      const ev = snap.trace[i]
      if (!ev || typeof ev !== 'object') continue
      if (ev.t === 'run') { runEv = ev; sub = '' }
      else if (ev.t === 'substep') { if (ev.msg) sub = String(ev.msg) }
      else if (ev.t === 'tool') {
        if (runEv && String(ev.n || '') === String(runEv.n || '')) runEv = null
      }
    }
    if (out.running && runEv) {
      out.runningTool = { name: runEv.n, desc: runEv.desc || '', substep: sub, running: true }
    } else if (out.running && sub) {
      out.runningTool = { name: 'step', desc: sub, running: true }
    }
    return out
  }
  const a = lastAssistant(history)
  out.userText = lastUser(history)
  if (!a) return out
  out.think = String(a.think || '')
  out.text = String(a.content || '')
  const trace = Array.isArray(a.trace) ? a.trace : []
  out.tools = trace
  out.courses = lastCourses(trace)
  out.steps = trace.length
  out.status = 'history'
  out.pending = a.pending || null
  out.ask = a.ask || null
  return out
}

function emptyBlock(): HTMLElement {
  const box = el('div', 'v16-empty v16-empty-data')
  const inner = el('div', 'v16-empty-in')
  inner.appendChild(el('div', 'v16-empty-title', '还没有进行中的任务'))
  inner.appendChild(el('p', 'v16-empty-text', '在首页或对话里说一句要做什么，执行过程会显示在这里。'))
  const acts = el('div', 'v16-empty-acts')
  const go = el('button', 'btn btn-primary', '去问点墨', { type: 'button' }) as HTMLButtonElement
  go.setAttribute('data-v16-act', 'go-chat')
  const home = el('button', 'btn btn-sec', '回首页', { type: 'button' }) as HTMLButtonElement
  home.setAttribute('data-v16-act', 'go-home')
  acts.append(go, home)
  inner.appendChild(acts)
  box.appendChild(inner)
  return box
}

function paint(root: HTMLElement, ctx: ScreenCtx, state: AirunState, snap: AgentRunSnapshot | null): boolean {
  const layer: any = ctx.layer
  const thread = q(root, '.ar-thread')
  if (!thread) return false
  const view = buildView(snap, state.history)
  const hasAny = !!(snap || view.text || view.think || view.tools.length || view.userText)
  layer.__v16AirunCourses = view.courses
    ? { keyword: view.courses.keyword || '', n: view.courses.n || (view.courses.items || []).length, items: view.courses.items || [] }
    : null
  layer.__v16AirunRunning = view.running

  Array.prototype.slice.call(thread.children).forEach((n: Element) => {
    if (!n.classList.contains('ar-head') && !n.classList.contains('ar-bubble')) n.remove()
  })

  const dateEl = q(thread, '.ar-date')
  if (dateEl) {
    const d = new Date()
    const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
    dateEl.textContent = '今天 · ' + V().ui.fmt.date(d) + ' ' + wd
  }

  let bubbleEl = q(thread, '.ar-bubble')
  if (view.userText) {
    if (!bubbleEl) {
      bubbleEl = el('div', 'ar-bubble')
      const head = q(thread, '.ar-head')
      if (head && head.parentNode === thread) thread.insertBefore(bubbleEl, head.nextSibling)
      else thread.appendChild(bubbleEl)
    }
    bubbleEl.hidden = false
    bubbleEl.textContent = view.userText
  } else if (bubbleEl) {
    bubbleEl.hidden = true
  }

  if (view.running) {
    const prog = el('div', 'ar-prog')
    prog.setAttribute('role', 'status')
    const dots = el('span', 'ar-dots')
    dots.setAttribute('aria-hidden', 'true')
    dots.append(el('i'), el('i'), el('i'))
    prog.appendChild(dots)
    const secs = Math.max(0, Math.floor(((snap && snap.updatedAt ? snap.updatedAt : Date.now()) - (snap ? snap.startedAt : Date.now())) / 1000))
    const found = view.courses ? (view.courses.n || (view.courses.items || []).length) : 0
    const line = el('span')
    line.append(
      V().ui.textNode('第 '), el('b', null, String(view.rounds || 1)), V().ui.textNode(' 轮 · 已查 '),
      el('b', null, String(found)), V().ui.textNode(' 条 · '), el('b', null, String(secs)), V().ui.textNode('s'),
    )
    prog.appendChild(line)
    thread.appendChild(prog)
  }

  if (view.think) {
    const sec = el('section', 'ar-think')
    sec.setAttribute('aria-label', '正在想')
    const head = el('div', 'ar-think-head')
    const ico = el('span')
    ico.innerHTML = ICON_STAR
    if (ico.firstChild) head.appendChild(ico.firstChild)
    head.appendChild(el('b', null, view.running ? '正在想' : '想过'))
    head.appendChild(el('span', 'ar-think-tok mono', view.think.length + ' 字'))
    const btn = el('button', 'ar-collapse', null, { type: 'button', 'aria-expanded': 'true' }) as HTMLButtonElement
    btn.innerHTML = '<span>收起</span>' + ICON_CHEV
    head.appendChild(btn)
    sec.appendChild(head)
    sec.appendChild(el('p', 'ar-think-body', view.think))
    if (layer.__v16ArThinkCollapsed) {
      sec.classList.add('v16-collapsed')
      btn.setAttribute('aria-expanded', 'false')
      const sp = btn.querySelector('span')
      if (sp) sp.textContent = '展开'
    }
    thread.appendChild(sec)
  }

  if (view.text) {
    const say = el('p', 'ar-say v16-md')
    if (window.V16Data.ui && window.V16Data.ui.renderMd) window.V16Data.ui.renderMd(say, view.text)
    else say.textContent = view.text
    thread.appendChild(say)
  }

  const visibleTools = view.tools.filter((t: any) => !INTERNAL_TOOLS.has(toolNameOf(t)))
  const stepRows: HTMLElement[] = []
  visibleTools.forEach((t: any) => stepRows.push(toolRow(t, view.courses)))
  if (view.runningTool && !INTERNAL_TOOLS.has(toolNameOf(view.runningTool))) stepRows.push(toolRow(view.runningTool, view.courses))
  let stepsBox: HTMLElement | null = null
  if (stepRows.length) {
    stepsBox = el('section', 'ar-steps')
    stepsBox.setAttribute('aria-label', 'AI 执行过程')
    const shead = el('div', 'ar-steps-head')
    shead.appendChild(el('span', 'ar-steps-title', 'AI 执行过程'))
    const flowTitles = stepRows.map((r) => String(r.getAttribute('data-step-title') || '')).filter(Boolean)
    const flowCounts = new Map<string, number>()
    flowTitles.forEach((t) => flowCounts.set(t, (flowCounts.get(t) || 0) + 1))
    const flowParts = Array.from(flowCounts.entries()).map(([t, n]) => n > 1 ? t + ' ×' + n : t)
    const flow = flowParts.slice(0, 4).join(' → ') + (flowParts.length > 4 ? ' → …' : '')
    shead.appendChild(el('span', 'ar-steps-count', (view.running ? '进行中' : '已完成') + ' · ' + stepRows.length + ' 步'))
    stepsBox.appendChild(shead)
    if (flow) stepsBox.appendChild(el('div', 'ar-steps-flow', flow))
    stepRows.forEach((r) => stepsBox!.appendChild(r))
    thread.appendChild(stepsBox)
  } else if (view.running) {
    const row = el('div', 'ar-tool ar-step is-run')
    const ico = el('span', 'ar-step-ico is-spark')
    ico.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' + ICON_PATHS.spark + '</svg>'
    const main = el('div', 'ar-step-main')
    main.appendChild(el('div', 'ar-step-head')).appendChild(el('span', 'ar-step-title', '正在理解你的问题'))
    main.appendChild(el('div', 'ar-step-sub', '想清楚后会直接开始处理'))
    row.append(ico, main)
    stepRows.push(row)
    thread.appendChild(row)
  }

  const res = el('section', 'ar-res')
  res.setAttribute('aria-label', '搜到的课')
  const rhead = el('div', 'ar-res-head')
  const rico = el('span', 'ar-res-ico')
  rico.setAttribute('aria-hidden', 'true')
  rico.innerHTML = ICON_SEARCH
  const rt = el('h2', 'ar-res-t')
  rt.appendChild(el('span', 'ar-res-main', '搜到的课'))
  const kw = view.courses && view.courses.keyword ? String(view.courses.keyword) : ''
  rt.appendChild(el('span', 'ar-res-kw', kw ? '·「' + kw + '」' : ''))
  const n = view.courses ? (view.courses.n != null ? view.courses.n : (view.courses.items || []).length) : 0
  rt.appendChild(el('span', 'ar-res-n', view.courses ? n + ' 门' : '0 门'))
  const allBtn = el('button', 'btn btn-primary ar-all', null, { type: 'button', 'data-v16-act': 'all' }) as HTMLButtonElement
  allBtn.innerHTML = '<span>全部入库</span>' + ICON_ARROW
  if (!view.courses || !(view.courses.items || []).length) {
    allBtn.disabled = true
    allBtn.setAttribute('aria-disabled', 'true')
  }
  rhead.append(rico, rt, allBtn)
  res.appendChild(rhead)
  const grid = el('div', 'ar-grid')
  const items = view.courses && Array.isArray(view.courses.items) ? view.courses.items : []
  if (items.length) {
    items.forEach((it: any, i: number) => grid.appendChild(courseCard(it, i, i === 0)))
  } else {
    const ph = el('article', 'ar-card ar-card-empty')
    ph.appendChild(el('span', null, view.running ? '正在搜课，结果回来会列在这里…' : '还没有搜到课程'))
    grid.appendChild(ph)
  }
  res.appendChild(grid)
  thread.appendChild(res)
  const hadSearch = view.tools.some((t: any) => { const n = toolNameOf(t); return n === 'bili_search' || (n === 'web_search' && t.ui && t.ui.kind === 'courses') })
  const searching = !!(view.runningTool && toolNameOf(view.runningTool) === 'bili_search')
  const showRes = !!view.courses || hadSearch || searching

  if (!hasAny) {
    stepRows.forEach((r) => { r.hidden = true })
    if (stepsBox) stepsBox.hidden = true
    res.hidden = true
    thread.appendChild(emptyBlock())
    paintStat(root, view)
    paintComposer(root, false)
    paintToolbar(root, state.ui)
    return false
  }

  if (!showRes) res.hidden = true

  if (view.pending) {
    const note = el('div', 'ar-note')
    note.appendChild(el('span', null, '这一步要你确认：' + String(view.pending.desc || view.pending.tool || '')))
    const go = el('button', 'btn btn-primary', '去确认', { type: 'button', 'data-v16-act': 'go-aiconfirm' }) as HTMLButtonElement
    note.appendChild(go)
    thread.appendChild(note)
  } else if (view.ask) {
    const note = el('div', 'ar-note')
    const qtext = String(view.ask.question || '助手有几个问题想先问清楚')
    note.appendChild(el('span', null, '有件事要问你：' + qtext))
    const go = el('button', 'btn btn-primary', '去回答', { type: 'button', 'data-v16-act': 'go-aiask' }) as HTMLButtonElement
    note.appendChild(go)
    thread.appendChild(note)
  }
  if (view.error && !view.running) {
    const note = el('div', 'ar-note')
    note.appendChild(el('span', null, '这一轮没跑完：' + V().ui.errorText(view.error)))
    const go = el('button', 'btn btn-sec', '去断网页', { type: 'button', 'data-v16-act': 'go-aioffline' }) as HTMLButtonElement
    note.appendChild(go)
    thread.appendChild(note)
  }

  paintStat(root, view)
  paintComposer(root, view.running)
  paintToolbar(root, state.ui)
  return true
}

function paintComposer(root: HTMLElement, running: boolean): void {
  const stopBtn = q(root, '.ar-stop')
  if (!stopBtn) return
  stopBtn.textContent = running ? '停' : '发'
  stopBtn.setAttribute('aria-label', running ? '停止' : '发送')
  stopBtn.setAttribute('title', running ? '停止' : '发送')
  stopBtn.classList.toggle('v16-send', !running)
}

function paintStat(root: HTMLElement, view: View): void {
  const stat = q(root, '.ar-stat')
  if (!stat) return
  const addr = q(stat, '.ar-svc-addr')
  if (addr) addr.textContent = location.host || '本机'
  const spans = stat.querySelectorAll(':scope > span:not(.ar-stat-r)')
  const tok = view.usage && typeof view.usage.tok_s === 'number' ? String(view.usage.tok_s) : '—'
  if (spans[0]) {
    const b = el('b', null, view.rounds + ' 轮 ' + view.steps + ' 步')
    spans[0].replaceChildren(b, V().ui.textNode(' · ' + tok + ' tok/s'))
  }
  if (spans[1]) {
    let st = '空闲'
    if (view.running) st = view.status === 'stopping' ? '正在停…' : '跑着…'
    else if (view.status === 'done') st = view.pending ? '等确认' : '完成了'
    else if (view.status === 'error') st = '出错了'
    else if (view.stopped) st = '已停止'
    else if (view.status === 'history') st = '历史记录'
    spans[1].textContent = st
  }
  const pct = view.usage && typeof view.usage.ctx_pct === 'number' ? view.usage.ctx_pct : null
  const arc = q(stat, '.ar-ring .arc')
  if (arc) {
    const total = 43.98
    const dash = pct == null ? 0 : Math.max(0, Math.min(1, pct / 100)) * total
    arc.setAttribute('stroke-dasharray', dash.toFixed(2) + ' ' + (total - dash).toFixed(2))
  }
  const ctxB = q(stat, '.ar-stat-r span b')
  if (ctxB) ctxB.textContent = pct == null ? '—' : String(Math.round(pct))
}

async function load(ctx: ScreenCtx): Promise<AirunState> {
  const emptyUi: UiState = { perm: null, mode: null, effort: null }
  const g = V().requireWorkspace(ctx)
  if (g !== 'ok') return { guard: g as any, runId: null, snap: null, history: [], sessions: [], ui: emptyUi }
  const A = V().agent
  const text = String(ctx.params.text || '').trim()
  const resume = ctx.params.resume === '1' || ctx.params.resume === 'true'
  let snap0 = A.current()
  const sameRun = !!(snap0 && snap0.status === 'running' && snap0.body && String(snap0.body.text || '') === text)
  const layer: any = ctx.layer
  if (text && !sameRun && layer.__v16AirunText !== text) {
    const running = !!(snap0 && snap0.status === 'running')
    if (!running) {
      void A.start({ text, focus: 'airun', context: { page: 'airun.html' } }, { screen: 'airun' }).catch(() => {})
      snap0 = A.current()
    }
  }
  if (text) layer.__v16AirunText = text
  if (resume && !A.isRunning() && !layer.__v16AirunResumed) {
    void A.start({ text: '', resume: true, focus: 'airun', context: { page: 'airun.html' } }, { screen: 'airun' }).catch(() => {})
    snap0 = A.current()
    layer.__v16AirunResumed = true
  }
  const [hist, sess, ui] = await Promise.all([
    ctx.api.tool<any>('agent_history', { limit: 16 }, { signal: ctx.signal }),
    ctx.api.tool<any>('session_list', { limit: 8 }, { signal: ctx.signal }),
    loadUi(ctx),
  ])
  if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
  const history = hist.ok && hist.data && Array.isArray(hist.data.messages) ? hist.data.messages : []
  const sessions = sess.ok && sess.data && Array.isArray(sess.data.sessions) ? sess.data.sessions : []
  const curSid = sess.ok && sess.data ? String(sess.data.current || '') : ''
  for (const s of sessions) { if (s && curSid && String(s.id) === curSid) s.current = true }
  return { runId: snap0 ? snap0.id : null, snap: snap0, history, sessions, ui }
}

function apply(ctx: ScreenCtx, state: AirunState): 'ok' | 'empty' | 'error' {
  const root = ctx.root
  if (state.guard === 'base_error') {
    V().ui.errorEmpty(ctx, V().baseError)
    return 'error'
  }
  if (state.guard === 'loading') return 'empty'
  if (state.guard === 'no_workspace') {
    V().ui.workspaceEmpty(ctx, '还没有工作区')
    return 'empty'
  }
  renderSidebar(root, ctx, state.sessions)
  const has = paint(root, ctx, state, state.snap)
  return has ? 'ok' : 'empty'
}

function setup(ctx: ScreenCtx, state: AirunState): () => void {
  const root = ctx.root
  const C = V().ui && V().ui.composer
  if (C && typeof C.paintAll === 'function') void C.paintAll()
  let runId = state.runId
  let raf = 0
  const flush = (refresh: boolean) => {
    const snap = V().agent.current()
    V().redraw(ctx, () => { paint(root, ctx, state, snap) }, { refresh })
  }
  const off = V().agent.subscribe((ev: any) => {
    const run = ev && ev.run
    if (!run) return
    if (runId == null) {
      if (run.status !== 'running') return
      runId = run.id
    } else if (run.id !== runId) {
      if (run.status === 'running' && run.screen === 'airun') runId = run.id
      else return
    }
    if (ev.type === 'end') {
      const end = ev.end || {}
      flush(true)
      if (end.pending && V().isActive(ctx.layer, ctx.file)) {
        V().go('aiconfirm.html')
      }
      return
    }
    if (raf) return
    raf = requestAnimationFrame(() => {
      raf = 0
      flush(false)
    })
  })
  return () => {
    off()
    if (raf) cancelAnimationFrame(raf)
  }
}

const def: ScreenDef<AirunState> = {
  file: 'airun.html',
  implemented: true,
  load,
  apply,
  setup,
}
export default def
