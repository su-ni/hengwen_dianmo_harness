import type { ScreenCtx, ScreenDef } from '../../types'
import { el, fmt } from '../../dom'

/* coursehome · 课程主页：讲次/接着学/题源/家底/进度环/缺什么，全部来自真实工具；进度按 done 布尔 + 当前讲真实 pos_sec */
type Any = any

interface HomeLesson {
  id: string
  title: string
  chapter: string
  dur: number
  done: boolean
  no: number
}

interface CoursehomeState {
  guard?: 'base_error' | 'loading' | 'no_workspace'
  subjectId: string | null
  info: Any | null
  name: string
  cover: string
  lessons: HomeLesson[]
  lessonsTotal: number
  lessonsDone: number
  current: Any | null
  stats: Any | null
  mastery: Any | null
  plan: Any | null
  sources: Any[]
  stream: Any | null
}

function abortedErr(): Any { return { kind: 'aborted', message: 'aborted' } }

function judgeText(j: Any): string {
  switch (String(j || '')) {
    case 'exact': return '精确判分'
    case 'ai_exact': return 'AI 判分·对答案'
    case 'ai_semantic': return 'AI 判分·看意思'
    case 'manual': return '人工判分'
    default: return j ? String(j) : '判分'
  }
}

async function load(ctx: ScreenCtx): Promise<CoursehomeState> {
  const V = window.V16Data
  const g = V.requireWorkspace(ctx)
  const base: Any = ctx.base || {}
  const ws: Any = ctx.ws || {}
  const baseSubs: Any[] = Array.isArray(base.subjects) ? base.subjects : []
  const empty: CoursehomeState = {
    guard: g !== 'ok' ? g : undefined,
    subjectId: null, info: null, name: '', cover: '', lessons: [], lessonsTotal: 0, lessonsDone: 0,
    current: null, stats: null, mastery: null, plan: null, sources: [], stream: null,
  }
  if (g !== 'ok') return empty

  let subjectId = ctx.params && ctx.params.subject ? String(ctx.params.subject) : ''
  if (!subjectId && Array.isArray(ws.subject_ids) && ws.subject_ids.length) subjectId = String(ws.subject_ids[0])
  if (!subjectId && baseSubs.length) subjectId = String(baseSubs[0].id || '')
  if (!subjectId) {
    /* 有工作区但 0 科：不发科目级请求，如实空态 */
    return empty
  }
  const info: Any | null = baseSubs.find((x: Any) => String(x.id) === subjectId) || null

  const [lesRes, curRes, stRes, maRes, planRes, srcRes, streamRes] = await Promise.all([
    ctx.api.tool<Any>('list_lessons', { subject: subjectId }, { signal: ctx.signal }),
    ctx.api.tool<Any>('get_current_lesson', { subject: subjectId }, { signal: ctx.signal }),
    ctx.api.tool<Any>('stats_overview', {}, { signal: ctx.signal }),
    ctx.api.tool<Any>('mastery_list', {}, { signal: ctx.signal }),
    ctx.api.tool<Any>('plan_week', { days: 7 }, { signal: ctx.signal }),
    ctx.api.tool<Any>('list_item_sources', { subject: subjectId }, { signal: ctx.signal }),
    ctx.api.tool<Any>('stream_status', { subject: subjectId }, { signal: ctx.signal }),
  ])
  if (ctx.signal.aborted) throw abortedErr()
  if (!lesRes.ok) throw lesRes.error || { kind: 'http', message: 'list_lessons 失败' }
  const ld: Any = lesRes.data || {}
  const lessons: HomeLesson[] = []
  const groups: Any[] = Array.isArray(ld.groups) ? ld.groups : []
  for (const grp of groups) {
    const chapter = String((grp && grp.chapter) || '未分组')
    for (const l of (grp && Array.isArray(grp.lessons) ? grp.lessons : [])) {
      lessons.push({
        id: String(l.id || ''),
        title: String(l.title || l.id || ''),
        chapter,
        dur: Number(l.dur || 0),
        done: !!l.done,
        no: lessons.length + 1,
      })
    }
  }
  const lessonsTotal = Number(ld.lessons_total != null ? ld.lessons_total : lessons.length) || 0
  const lessonsDone = Number(ld.lessons_done != null ? ld.lessons_done : lessons.filter((x) => x.done).length) || 0
  const current: Any | null = curRes.ok && curRes.data && curRes.data.lesson ? curRes.data : null
  const curSubject: Any = curRes.ok && curRes.data && curRes.data.subject ? curRes.data.subject : null
  /* 封面优先用本机缓存：B 站外链封面统一缓存成 /img/courses/<bvid>.jpg，
     页面不直连外网（离线可用、不发外部请求）；没有对应缓存时上层回退 SVG 占位。 */
  const rawCover = String((info && info.cover) || (curSubject && curSubject.cover) || '')
  const coverBvid = String((info && info.bvid) || (curSubject && curSubject.bvid) || '').trim()
  const cover = rawCover && /^https?:\/\//i.test(rawCover)
    ? (coverBvid ? '/img/courses/' + encodeURIComponent(coverBvid) + '.jpg' : '')
    : rawCover
  return {
    subjectId,
    info,
    name: String(ld.name || (info && info.name) || ld.subject || subjectId),
    cover,
    lessons,
    lessonsTotal,
    lessonsDone,
    current,
    stats: stRes.ok ? stRes.data : null,
    mastery: maRes.ok ? maRes.data : null,
    plan: planRes.ok ? planRes.data : null,
    sources: srcRes.ok && srcRes.data && Array.isArray(srcRes.data.sources) ? srcRes.data.sources : [],
    stream: streamRes.ok ? streamRes.data : null,
  }
}

function $<T extends Element = HTMLElement>(root: Element, sel: string): T | null {
  return root.querySelector(sel) as T | null
}
function setText(root: Element, sel: string, text: string | number): void {
  const n = $(root, sel)
  if (n) n.textContent = String(text)
}

/* 封面地址：后端给的是相对路径（img/courses/xxx.jpg）或 B 站外链；
   本机图片统一落到 /img/ 静态根；外链不直连（asset 已缓存为 /img/courses/<bvid>.jpg），
   没有本地缓存就返回空串回退 SVG 占位，保证零外部请求。 */
function coverUrl(raw: Any): string {
  const s = String(raw == null ? '' : raw).trim()
  if (!s) return ''
  if (/^data:/i.test(s)) return s
  if (s.startsWith('//') || /^https?:\/\//i.test(s)) return ''
  let p = s.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '')
  if (p.startsWith('web/')) p = p.slice(4)
  if (p.startsWith('img/') || p.startsWith('assets/') || p.startsWith('media/') || p.startsWith('noteimg/')) return '/' + p
  return '/img/' + p
}

function hideBody(root: HTMLElement): void {
  for (const child of Array.from(root.children)) {
    if (child.classList.contains('page-head') || child.classList.contains('v16-empty') || child.classList.contains('v16-data-error')) continue
    ;(child as HTMLElement).style.display = 'none'
  }
}
function resetBody(root: HTMLElement): void {
  for (const child of Array.from(root.children)) {
    if (child.classList.contains('v16-empty') || child.classList.contains('v16-data-error')) continue
    ;(child as HTMLElement).style.display = ''
  }
}

function makeRow(
  lesson: HomeLesson | null,
  subjectId: string,
  isCur: boolean,
  pct: number | null,
  emptyText?: string,
): HTMLElement {
  const a = el('a', 'ch-row') as HTMLAnchorElement
  if (!lesson) {
    a.className = 'ch-row zero'
    a.href = '#'
    a.setAttribute('data-v16-disabled', '1')
    a.append(
      el('span', 'ch-row-n', '—'),
      el('span', 'ch-row-t', emptyText || '这一门还没有讲次'),
      el('span', 'ch-row-bar'),
      el('span', 'ch-row-pct', '—'),
      el('span', 'ch-row-min', '—'),
    )
    return a
  }
  const p = pct === null ? 0 : pct
  a.className = 'ch-row' + (isCur ? ' on' : '') + (p > 0 ? '' : ' zero')
  a.href = 'classroom.html'
  a.setAttribute('data-v16-go', 'classroom.html')
  a.setAttribute('data-lesson-id', lesson.id)
  a.setAttribute('data-subject', subjectId)
  if (isCur) a.setAttribute('aria-current', 'page')
  const n = el('span', 'ch-row-n', '第 ' + lesson.no + ' 讲')
  const t = el('span', 'ch-row-t', lesson.title)
  t.title = lesson.title
  const bar = el('span', 'ch-row-bar')
  bar.setAttribute('aria-hidden', 'true')
  const fill = el('i')
  fill.style.width = p + '%'
  bar.appendChild(fill)
  let pctText = '未学'
  if (lesson.done) pctText = '100%'
  else if (isCur && p !== null) pctText = Math.round(p) + '%'
  const pctEl = el('span', 'ch-row-pct', pctText)
  const min = el('span', 'ch-row-min')
  if (lesson.dur > 0) {
    min.append(el('b', '', String(Math.round(lesson.dur / 60))), document.createTextNode(' 分钟'))
  } else {
    min.textContent = '—'
  }
  const arr = el('span', 'ch-row-arr')
  arr.innerHTML = '<svg class="ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
  a.append(n, t, bar, pctEl, min, arr)
  return a
}

function apply(ctx: ScreenCtx, s: CoursehomeState): 'ok' | 'empty' | 'error' {
  const V = window.V16Data
  const root = ctx.root
  if (s.guard) {
    hideBody(root)
    if (s.guard === 'base_error') {
      V.ui.errorEmpty(ctx, ctx.baseError || V.baseError)
      return 'error'
    }
    if (s.guard === 'no_workspace') {
      V.ui.workspaceEmpty(ctx, '还没有工作区')
      return 'empty'
    }
    return 'empty'
  }
  resetBody(root)

  const info: Any = s.info || {}
  const ws: Any = ctx.ws || {}
  const subjectId = s.subjectId || ''
  const total = s.lessonsTotal
  const done = s.lessonsDone
  const pct: number | null = total > 0 ? Math.round((done / total) * 100) : null
  const cur: Any = s.current && s.current.lesson ? s.current : null
  const curLesson: Any = cur ? cur.lesson : null
  const curId = curLesson ? String(curLesson.id || '') : ''
  const curPos = cur ? Number(cur.pos_sec || 0) : 0
  const curDur = curLesson ? Number(curLesson.dur || 0) : 0
  const curPct = curDur > 0 ? Math.min(100, Math.max(0, Math.round((curPos / curDur) * 1000) / 10)) : null

  /* ---------- 封面抬头 ---------- */
  const score = Number(info.score || 0)
  const eyebrow = $(root, '.ch-eyebrow')
  if (eyebrow) {
    eyebrow.replaceChildren(el('i'), document.createTextNode('课程' + (score ? ' · ' + score + ' 分' : '')))
  }
  setText(root, '.ch-h1', s.name || '—')
  const h1 = $(root, '.ch-h1')
  if (h1) h1.title = s.name || ''

  /* ---------- 封面图：真实 cover → /img/...，失败自动回退 SVG 占位图 ---------- */
  const media = $<HTMLElement>(root, '.ch-cover-media')
  const coverImg = $<HTMLImageElement>(root, '.ch-cover-img')
  if (media && coverImg) {
    const src = coverUrl(s.cover)
    media.classList.remove('has-img')
    coverImg.onload = () => {
      if (src && coverImg.getAttribute('src') === src) media.classList.add('has-img')
    }
    coverImg.onerror = () => {
      media.classList.remove('has-img')
      coverImg.removeAttribute('src')
    }
    coverImg.alt = (s.name || '课程') + ' 封面'
    if (src) {
      if (coverImg.getAttribute('src') !== src) coverImg.src = src
      if (coverImg.complete && coverImg.naturalWidth > 0) media.classList.add('has-img')
    } else {
      coverImg.removeAttribute('src')
    }
  }

  const durTotal = Number(info.dur_total != null ? info.dur_total : s.lessons.reduce((a, x) => a + Number(x.dur || 0), 0))
  const hours = durTotal > 0 ? Math.round((durTotal / 3600) * 10) / 10 : null
  let daysLeft: number | null = null
  if (s.plan && s.plan.days_left != null) daysLeft = Number(s.plan.days_left)
  else daysLeft = fmt.daysLeft(ws.exam_date)
  if (daysLeft !== null && !Number.isFinite(daysLeft)) daysLeft = null

  const statB = Array.from(root.querySelectorAll<HTMLElement>('.ch-stats .ch-stat-v b'))
  if (statB[0]) statB[0].textContent = String(total)
  if (statB[1]) statB[1].textContent = hours === null ? '—' : String(hours)
  if (statB[2]) statB[2].textContent = pct === null ? '—' : String(pct)
  if (statB[3]) statB[3].textContent = daysLeft === null ? '—' : String(daysLeft)

  /* ---------- 接着学卡 ---------- */
  const nextT = $(root, '.ch-next-t')
  if (nextT) {
    if (curLesson) {
      const idx = s.lessons.findIndex((x) => x.id === curId)
      nextT.textContent = (idx >= 0 ? '第 ' + (idx + 1) + ' 讲 · ' : '') + String(curLesson.title || curLesson.id || '')
    } else {
      nextT.textContent = s.lessons.length ? '还没有学习记录' : '这一门还没有讲次'
    }
    nextT.title = nextT.textContent || ''
  }
  const caps = $(root, '.ch-caps')
  if (caps) {
    if (curLesson) {
      const chapter = String(curLesson.chapter || '未分组')
      const inChapter = s.lessons.filter((x) => x.chapter === chapter).length
      const c1 = el('span', 'ch-cap', chapter + ' · ' + inChapter + ' 讲')
      const c2 = el('span', 'ch-cap', curDur > 0 ? Math.round(curDur / 60) + ' 分钟' : '时长未知')
      const c3 = el('span', 'ch-cap on')
      c3.append(document.createTextNode('上次看到'), el('span', 'mono', curPos > 0 ? fmt.duration(curPos) : '0:00'))
      caps.replaceChildren(c1, c2, c3)
    } else {
      caps.replaceChildren(el('span', 'ch-cap', s.lessons.length ? '还没有开始看' : '暂无讲次'))
    }
  }
  const resBar = $(root, '.ch-resume-bar')
  if (resBar) {
    const i = resBar.querySelector<HTMLElement>('i')
    const b = resBar.querySelector<HTMLElement>('b')
    const w = curPct === null ? 0 : curPct
    if (i) i.style.width = w + '%'
    if (b) b.style.left = w + '%'
  }
  setText(root, '.ch-resume-t', curLesson && curDur > 0
    ? fmt.duration(curPos) + ' / ' + fmt.duration(curDur)
    : '— / —')

  const go = $<HTMLAnchorElement>(root, '.ch-go')
  if (go) {
    go.href = 'classroom.html'
    go.setAttribute('data-v16-go', 'classroom.html')
    if (curId) go.setAttribute('data-lesson-id', curId)
    if (subjectId) go.setAttribute('data-subject', subjectId)
    if (!curLesson) go.setAttribute('data-v16-disabled', '1')
  }

  /* ---------- 讲次目录（真实讲次；按 done/当前讲真实进度显示，不编百分比） ---------- */
  const rowsEl = $<HTMLElement>(root, '.ch-rows')
  setText(root, '.ch-chapters .ch-panel-head .tag', '共 ' + total + ' 讲')
  if (rowsEl) {
    /* 全部讲次都在本目录内滚动显示：不再给「还有 N 讲 · 全部在课堂目录里」跳回课堂，
       课堂的「看全部目录」又跳回这里 —— 两页互相踢皮球。 */
    const shown = s.lessons
    const rows: HTMLElement[] = shown.map((l) => {
      const isCur = l.id === curId
      let lp: number | null = null
      if (isCur && curPct !== null) lp = curPct
      else if (l.done) lp = 100
      else lp = 0
      return makeRow(l, subjectId, isCur, lp)
    })
    if (!rows.length) rows.push(makeRow(null, subjectId, false, 0, '这一门还没有讲次，先到课程库选一门课'))
    rowsEl.replaceChildren(...rows)
    try { V.ui.markScroll(rowsEl) } catch (e) { /* noop */ }
    const curRow = rowsEl.querySelector<HTMLElement>('.ch-row.on')
    if (curRow) {
      window.requestAnimationFrame(() => {
        try {
          const rr = rowsEl.getBoundingClientRect(), cr = curRow.getBoundingClientRect()
          const top = cr.top - rr.top + rowsEl.scrollTop
          rowsEl.scrollTop = Math.max(0, top - rowsEl.clientHeight / 2 + curRow.offsetHeight / 2)
        } catch (e) { /* noop */ }
      })
    }
  }

  /* ---------- 题源面板 ---------- */
  const src = s.sources.length ? s.sources[0] : null
  const srcA = $<HTMLAnchorElement>(root, '.ch-src')
  if (srcA) {
    srcA.href = 'practice.html'
    srcA.setAttribute('data-v16-go', 'practice.html')
    if (subjectId) srcA.setAttribute('data-subject', subjectId)
    if (src && src.id) srcA.setAttribute('data-source', String(src.id))
  }
  setText(root, '.ch-src-t', src ? String(src.name || src.id || '题源') : '暂无题源')
  setText(root, '.ch-src-n b', src ? String(src.total != null ? src.total : 0) : '0')
  setText(root, '.ch-src-tag', src ? judgeText(src.judge) : '—')
  if (srcA) srcA.setAttribute('aria-label', (src ? String(src.name || '题源') + ' · ' + (src.total || 0) + ' 题' : '暂无题源') + ' · 去练')

  /* ---------- 右栏：家底 ---------- */
  const assetRows = Array.from(root.querySelectorAll<HTMLElement>('.ch-assets .ch-asset-row'))
  const stream: Any = s.stream || null
  const cached = stream && stream.cached != null ? Number(stream.cached) : null
  const pending = stream && stream.pending != null ? Number(stream.pending) : null
  const assetVals = [
    score ? score + ' 分' : '—',
    total + ' 讲',
    hours === null ? '—' : hours + ' 小时',
    cached === null ? '—' : cached + ' / ' + total,
    pending === null ? '—' : pending + ' 讲',
  ]
  const assetKeys = ['分值', '讲次', '总时长', '本机缓存', '排队合流']
  assetRows.forEach((row, i) => {
    const k = row.querySelector('.ch-asset-k')
    const v = row.querySelector('.ch-asset-v')
    if (k && assetKeys[i]) k.textContent = assetKeys[i]
    if (v) {
      if (i >= 3) {
        v.replaceChildren(el('span', 'mono', assetVals[i]))
      } else {
        v.textContent = assetVals[i]
      }
      row.title = i >= 3 && stream && stream.say ? String(stream.say) : ''
    }
  })

  /* ---------- 右栏：走完百分比环 ---------- */
  const ringB = $<HTMLElement>(root, '.ch-ring-num b')
  if (ringB) ringB.textContent = pct === null ? '—' : String(pct)
  const ringV = $(root, '.ch-ring-info .ch-ring-v')
  if (ringV) {
    ringV.replaceChildren(el('span', 'mono', String(done)), document.createTextNode(' / ' + total + ' 讲'))
  }
  setText(root, '.ch-ring-m', total > 0 ? '剩 ' + Math.max(0, total - done) + ' 讲' : '暂无讲次')
  const ringFill = $<SVGCircleElement>(root, '.ch-ring-fill')
  if (ringFill) {
    const C = 2 * Math.PI * 46
    ringFill.setAttribute('stroke-dasharray', C.toFixed(2))
    ringFill.setAttribute('stroke-dashoffset', (C * (1 - (pct || 0) / 100)).toFixed(2))
  }
  const ringCap = $<SVGCircleElement>(root, '.ch-ring-cap')
  if (ringCap) {
    const deg = -90 + (pct || 0) * 3.6
    const rad = deg * Math.PI / 180
    ringCap.setAttribute('cx', (56 + 46 * Math.cos(rad)).toFixed(1))
    ringCap.setAttribute('cy', (56 + 46 * Math.sin(rad)).toFixed(1))
  }

  /* ---------- 缺什么 ---------- */
  const gapRows = Array.from(root.querySelectorAll<HTMLElement>('.ch-gaps-list .ch-gap'))
  const wrongN = s.stats && s.stats.answers && s.stats.answers.wrong != null ? Number(s.stats.answers.wrong) : null
  let shakyText = '—'
  const ma: Any = s.mastery || {}
  const mTotal = Number(ma.total || 0)
  if (mTotal > 0 && ma.tiers) {
    const shaky = Number(ma.tiers.shaky || 0) + Number(ma.tiers.unlearned || 0)
    shakyText = Math.round((shaky / mTotal) * 100) + '%'
  }
  const gapVals = [
    total > 0 ? Math.max(0, total - done) + ' 讲' : '—',
    wrongN === null ? '—' : wrongN + ' 道',
    shakyText,
  ]
  gapRows.forEach((row, i) => {
    const v = row.querySelector('.ch-gap-v')
    if (v) v.textContent = gapVals[i] ?? '—'
  })

  return s.lessons.length ? 'ok' : 'empty'
}

const def: ScreenDef<CoursehomeState> = {
  file: 'coursehome.html',
  implemented: true,
  load,
  apply,
}
export default def
