import type { ApiError, ScreenCtx, ScreenDef } from '../../types'
import { el, fmt } from '../../dom'

/* schedule · 课表
   - 真实接口：api.tool('plan_week', {days:7})（只读排程）+ W1 options（legacy_plan 只读提示）
   - 展示以 plan_week 返回的 exam_date / minutes_per_day / source / set 为准，不用 base.ws 覆盖
   - 设置走底座对话框（V16Data.ws.ensureDialog('exam') → ws.updateCurrent，只写当前工作区）；
     「重排」在 interactive/schedule.js 里走 plan_set_budget（PERM_CONFIRM，用户点击 + 确认才发）
   - 周切换没有历史/跨周数据源：只保留当前周（上一周 / 下一周禁用并说明） */

interface ScheduleState {
  guard?: 'no_workspace' | 'base_error' | 'loading'
  error?: ApiError | null
  plan: any | null
  planError: string | null
  legacy: { exam_date: string | null; minutes_per_day: number | null; vocab_minutes: number | null; source: string | null } | null
  optionsError: string | null
  status: 'ok' | 'empty'
}

function clip(s: unknown, n: number): string {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}

function parseYmd(s: unknown): Date | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(s || ''))
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return isNaN(d.getTime()) ? null : d
}

function mmdd(d: Date): string {
  const p = (n: number) => (n < 10 ? '0' + n : String(n))
  return p(d.getMonth() + 1) + '-' + p(d.getDate())
}

function weekdayCn(d: Date): string {
  return '周' + '日一二三四五六'.charAt(d.getDay())
}

function shortSubject(nameOrId: unknown): string {
  const s = String(nameOrId || '').trim()
  if (!s) return '—'
  const map: Record<string, string> = {
    math: '高数',
    '高等数学': '高数',
    cs: '计算机',
    '计算机基础': '计算机',
    '计算机': '计算机',
    english: '英语',
    '英语': '英语',
    politics: '政治',
    '政治': '政治',
    clang: 'C 语言',
    'C 语言': 'C 语言',
  }
  return map[s] || clip(s, 4)
}

async function load(ctx: ScreenCtx): Promise<ScheduleState> {
  const V = window.V16Data
  const g = V.requireWorkspace(ctx)
  if (g !== 'ok') {
    return { guard: g, error: null, plan: null, planError: null, legacy: null, optionsError: null, status: 'empty' }
  }
  try {
    const [pwRes, optRes] = await Promise.all([
      ctx.api.tool<any>('plan_week', { days: 7 }, { signal: ctx.signal, timeoutMs: 20_000 }),
      V.ws.options(),
    ])
    if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }

    let plan: any = null
    let planError: string | null = null
    if (pwRes.data && typeof pwRes.data === 'object') {
      plan = pwRes.data
      if (!pwRes.ok) planError = pwRes.error ? V.ui.errorText(pwRes.error) : (plan.reason || '排程没成功')
    } else if (pwRes.error) {
      planError = V.ui.errorText(pwRes.error)
    }
    if (!plan) {
      const fb: ApiError = { kind: 'business', message: planError || '排程读取失败' }
      const err: ApiError = pwRes.error || fb
      return { error: err, plan: null, planError: planError || err.message, legacy: null, optionsError: null, status: 'empty' }
    }

    const legacy = optRes.ok && optRes.data ? optRes.data.legacy_plan : null
    const optionsError = !optRes.ok && optRes.error ? V.ui.errorText(optRes.error) : null
    const days: any[] = Array.isArray(plan.days) ? plan.days : []
    const hasBlocks = days.some((d) => d && Array.isArray(d.blocks) && d.blocks.length > 0)
    const setOk = !!plan.set && plan.ok !== false
    const status: 'ok' | 'empty' = setOk && hasBlocks ? 'ok' : 'empty'
    return { error: null, plan, planError, legacy, optionsError, status }
  } catch (e: any) {
    if (ctx.signal.aborted || (e && e.kind === 'aborted')) throw e
    const err: ApiError = (e && typeof e.kind === 'string')
      ? e as ApiError
      : { kind: 'business', message: String(e && e.message ? e.message : e || '排程读取失败') }
    return { error: err, plan: null, planError: V.ui.errorText(err), legacy: null, optionsError: null, status: 'empty' }
  }
}

function setLastText(elx: Element | null, text: string): void {
  if (!elx) return
  const kids = Array.from(elx.childNodes)
  for (const n of kids) {
    if (n.nodeType === 3) elx.removeChild(n)
  }
  elx.appendChild(document.createTextNode(text))
}

function apply(ctx: ScreenCtx, state: ScheduleState): 'ok' | 'empty' | 'error' {
  const V = window.V16Data
  const root = ctx.root
  const page = ctx.root
  const ws = ctx.ws
  const today = new Date()
  const todayD = new Date(today.getFullYear(), today.getMonth(), today.getDate())

  if (state.guard === 'base_error') {
    page.classList.add('v16-guard')
    const meta = root.querySelector<HTMLElement>('.page-head .ph-meta')
    if (meta) meta.textContent = fmt.date(todayD) + ' ' + weekdayCn(todayD)
    const node = V.ui.errorEmpty(ctx, ctx.baseError || V.baseError)
    if (node) {
      const btn = node.querySelector<HTMLElement>('.v16-empty-acts .btn')
      if (btn) btn.addEventListener('click', () => { try { V.invalidate('base') } catch { /* noop */ } }, true)
    }
    return 'error'
  }
  if (state.guard === 'no_workspace' || state.guard === 'loading') {
    page.classList.add('v16-guard')
    const meta = root.querySelector<HTMLElement>('.page-head .ph-meta')
    if (meta) meta.textContent = fmt.date(todayD) + ' ' + weekdayCn(todayD)
    V.ui.workspaceEmpty(ctx, state.guard === 'loading' ? '正在读取工作区…' : '还没有工作区')
    return 'empty'
  }
  if (state.error) {
    page.classList.add('v16-guard')
    const meta = root.querySelector<HTMLElement>('.page-head .ph-meta')
    if (meta) meta.textContent = fmt.date(todayD) + ' ' + weekdayCn(todayD)
    V.ui.errorEmpty(ctx, state.error)
    return 'error'
  }
  page.classList.remove('v16-guard')

  const plan = state.plan || {}
  const days: any[] = Array.isArray(plan.days) ? plan.days : []
  const subjects: any[] = Array.isArray(plan.subjects) ? plan.subjects : []
  const wsName = ws ? ws.name : ''
  const examDate = plan.exam_date || null
  const daysLeft = plan.days_left != null && Number.isFinite(Number(plan.days_left))
    ? Number(plan.days_left)
    : (examDate ? fmt.daysLeft(examDate) : null)
  const mpd = plan.minutes_per_day != null && Number.isFinite(Number(plan.minutes_per_day))
    ? Number(plan.minutes_per_day)
    : null
  const vocabMin = plan.vocab_minutes != null && Number.isFinite(Number(plan.vocab_minutes)) ? Number(plan.vocab_minutes) : 0
  const noSubjects = !!plan.no_subjects || (!!ws && ws.subject_ids.length === 0)
  const setOk = !!plan.set && plan.ok !== false
  const hasBlocks = days.some((d) => d && Array.isArray(d.blocks) && d.blocks.length > 0)
  const planReason = state.planError || plan.reason || plan.empty_reason || ''

  /* ---------- 页头 meta ---------- */
  const metaEl = root.querySelector<HTMLElement>('.page-head .ph-meta')
  if (metaEl) {
    const dayTx = examDate
      ? (daysLeft != null ? (daysLeft >= 0 ? '距考 ' + daysLeft + ' 天' : '距考已过 ' + (-daysLeft) + ' 天') : '考试日期 ' + fmt.date(examDate))
      : '考试日期未设'
    metaEl.textContent = fmt.date(todayD) + ' ' + weekdayCn(todayD) + ' · ' + (mpd != null ? '每天 ' + mpd + ' 分钟' : '每日预算未设') + ' · ' + dayTx
  }

  /* ---------- 设置条（缺设置 / 空排程 / 旧全局设置只读提示） ---------- */
  const legacy = state.legacy
  const legacyHas = !!(legacy && legacy.source && (legacy.exam_date || legacy.minutes_per_day != null))
  const legacyNeeded = legacyHas && !(examDate && mpd != null)
  const showSetup = !setOk || !hasBlocks || noSubjects || !!planReason || legacyNeeded
  const setup = root.querySelector<HTMLElement>('#sc-setup')
  if (setup) setup.hidden = !showSetup
  const setupTx = root.querySelector<HTMLElement>('#sc-setup-tx')
  if (setupTx) {
    let tx = ''
    if (planReason && (!plan || plan.ok === false)) tx = planReason
    else if (noSubjects) tx = '这个工作区还没挂科目，先挂科目再排课'
    else if (!setOk || !hasBlocks) tx = plan.empty_reason || plan.reason || '还没设每日时长 / 考试日期，先设一下'
    else if (legacyNeeded) tx = '检测到旧全局设置，可写入当前工作区'
    else tx = '计划设置'
    setupTx.textContent = clip(tx, 64)
    setupTx.setAttribute('title', tx)
  }
  const legacyBox = root.querySelector<HTMLElement>('#sc-setup-legacy')
  const legacyTx = root.querySelector<HTMLElement>('#sc-setup-legacy-tx')
  if (legacyBox) legacyBox.hidden = !legacyNeeded
  if (legacyTx && legacyNeeded && legacy) {
    legacyTx.textContent = '检测到旧全局设置：考试日期 ' + (legacy.exam_date ? fmt.date(legacy.exam_date) : '未设') +
      '、每日 ' + (legacy.minutes_per_day != null ? legacy.minutes_per_day + ' 分钟' : '未设') +
      '（来源 ' + String(legacy.source) + '）'
  }
  const setupErr = root.querySelector<HTMLElement>('#sc-setup-err')
  if (setupErr) setupErr.textContent = state.optionsError || ''
  if (ctx.layer) {
    ctx.layer.dataset.v16Set = setOk ? '1' : '0'
    ctx.layer.dataset.v16NoSubjects = noSubjects ? '1' : '0'
  }

  /* ---------- 四格 KPI ---------- */
  const kpis = root.querySelectorAll<HTMLElement>('.sc-kpis .sc-kpi')

  /* 1 距考试 */
  const k0 = kpis[0]
  if (k0) {
    const b = k0.querySelector<HTMLElement>('.sc-kpi-val b')
    const span = k0.querySelector<HTMLElement>('.sc-kpi-val span')
    const cap = k0.querySelector<HTMLElement>('.sc-kpi-cap')
    if (examDate && daysLeft != null && daysLeft >= 0) {
      if (b) b.textContent = String(daysLeft)
      if (span) span.textContent = '天'
      k0.setAttribute('aria-label', '距考试 ' + daysLeft + ' 天')
    } else if (examDate && daysLeft != null && daysLeft < 0) {
      if (b) b.textContent = '—'
      if (span) span.textContent = '已过 ' + (-daysLeft) + ' 天'
      k0.setAttribute('aria-label', '考试日期已过 ' + (-daysLeft) + ' 天')
    } else {
      if (b) b.textContent = '—'
      if (span) span.textContent = '天'
      k0.setAttribute('aria-label', examDate ? '考试日期 ' + fmt.date(examDate) : '考试日期未设')
    }
    if (cap) {
      const parts: string[] = []
      if (examDate) parts.push(fmt.date(examDate))
      else parts.push('考试日期未设')
      if (wsName) parts.push(wsName)
      if (plan.source) parts.push(plan.source === 'workspace' ? '来自当前工作区' : '来源 ' + String(plan.source))
      cap.textContent = parts.join(' · ')
    }
  }

  /* 2 待学 */
  const k1 = kpis[1]
  if (k1) {
    const b = k1.querySelector<HTMLElement>('.sc-kpi-val b')
    const span = k1.querySelector<HTMLElement>('.sc-kpi-val span')
    const cap = k1.querySelector<HTMLElement>('.sc-kpi-cap')
    const pending = plan.pending_hours != null && Number.isFinite(Number(plan.pending_hours)) ? Number(plan.pending_hours) : null
    if (b) b.textContent = pending != null ? pending.toFixed(1) : '—'
    if (span) span.textContent = '小时'
    const totalLessons = subjects.reduce((n, s) => n + (Number(s && s.lessons_total) || 0), 0)
    const names = subjects.map((s) => String(s && s.name ? s.name : '')).filter(Boolean)
    if (cap) {
      let tx: string
      if (totalLessons > 0) tx = totalLessons + ' 讲 · ' + names.slice(0, 2).join('、') + (names.length > 2 ? ' 等' : '')
      else if (noSubjects) tx = '还没有挂科目'
      else if (!setOk) tx = '还没设每日时长 / 考试日期'
      else tx = '没有可排的讲次'
      cap.textContent = tx
    }
    k1.setAttribute('aria-label', '待学 ' + (pending != null ? pending.toFixed(1) + ' 小时' : '—') + ' · ' + totalLessons + ' 讲')
    const ico = k1.querySelector<HTMLElement>('.sc-icob')
    if (ico) ico.setAttribute('aria-hidden', 'true')
  }

  /* 3 吃下 / 砍掉 */
  const k2 = kpis[2]
  if (k2) {
    const b = k2.querySelector<HTMLElement>('.sc-kpi-val b')
    const ofSpan = k2.querySelector<HTMLElement>('.sc-of')
    const cap = k2.querySelector<HTMLElement>('.sc-kpi-cap')
    const meter = k2.querySelector<HTMLElement>('.sc-meter b')
    const keep = plan.keep_hours != null && Number.isFinite(Number(plan.keep_hours)) ? Number(plan.keep_hours) : null
    const cut = plan.cut_hours != null && Number.isFinite(Number(plan.cut_hours)) ? Number(plan.cut_hours) : null
    const cov = plan.coverage != null && Number.isFinite(Number(plan.coverage)) ? Number(plan.coverage) : null
    const cutTotal = Number(plan.cut_total) || 0
    if (b) b.textContent = keep != null ? keep.toFixed(1) : '—'
    if (ofSpan) ofSpan.textContent = '/ ' + (cut != null ? cut.toFixed(1) : '—') + ' 小时'
    if (meter) meter.style.width = cov != null ? Math.max(0, Math.min(100, Math.round(cov * 100))) + '%' : '0%'
    if (cap) {
      if (cov != null) cap.textContent = '覆盖率 ' + Math.round(cov * 100) + '% · 砍 ' + cutTotal + ' 讲'
      else if (plan.mode === 'quota') cap.textContent = '按科目配额排 · 不算覆盖率'
      else if (setOk) cap.textContent = '覆盖率算不出来（缺数据）'
      else cap.textContent = '还没设每日时长 / 考试日期'
    }
    k2.setAttribute('aria-label', '吃下 ' + (keep != null ? keep.toFixed(1) : '—') + ' 小时 / 砍掉 ' + (cut != null ? cut.toFixed(1) : '—') + ' 小时')
  }

  /* 4 每天 */
  const k3 = kpis[3]
  if (k3) {
    const b = k3.querySelector<HTMLElement>('.sc-kpi-val b')
    const span = k3.querySelector<HTMLElement>('.sc-kpi-val span')
    const cap = k3.querySelector<HTMLElement>('.sc-kpi-cap')
    if (b) b.textContent = mpd != null ? String(mpd) : '—'
    if (span) span.textContent = '分钟'
    if (cap) setLastText(cap, vocabMin > 0 ? '其中背单词 ' + vocabMin + ' 分钟' : '不安排背单词')
    k3.setAttribute('aria-label', '每天 ' + (mpd != null ? mpd + ' 分钟' : '未设') + '，' + (vocabMin > 0 ? '其中背单词 ' + vocabMin + ' 分钟' : '不安排背单词'))
  }

  /* ---------- 七天板 ---------- */
  const board = root.querySelector<HTMLElement>('.sc-board')
  const cols = Array.from(root.querySelectorAll<HTMLElement>('.sc-board .sc-col'))
  const dayMinutes: number[] = []
  const subjMinutes: Record<string, number> = {}
  let lessonMin = 0
  let vocabMinSum = 0
  cols.forEach((col, i) => {
    const day = days[i] || null
    let d = day && day.date ? parseYmd(day.date) : null
    if (!d) d = new Date(todayD.getFullYear(), todayD.getMonth(), todayD.getDate() + i)
    const dateStr = fmt.date(d)
    const isToday = day ? !!day.is_today : (i === 0 && dateStr === fmt.date(todayD))
    const blocks: any[] = day && Array.isArray(day.blocks) ? day.blocks : []
    const dayMin = day && Number.isFinite(Number(day.minutes)) ? Number(day.minutes) : 0
    dayMinutes.push(dayMin)

    col.className = 'sc-col' + (isToday ? ' today' : '')
    const head = col.querySelector<HTMLElement>('.sc-col-head')
    if (head) {
      head.replaceChildren()
      head.appendChild(el('b', 'sc-wd', weekdayCn(d)))
      if (isToday) head.appendChild(el('span', 'sc-today', '今天'))
      head.appendChild(el('span', 'sc-daymin', day ? dayMin + '′' : '—'))
    }
    const dateEl = col.querySelector<HTMLElement>('.sc-date')
    if (dateEl) dateEl.textContent = mmdd(d)

    const slots = col.querySelector<HTMLElement>('.sc-slots')
    if (slots) {
      slots.replaceChildren()
      for (const blk of blocks) {
        const isVocab = blk && (blk.cls === 'vo' || blk.subject === 'vocab')
        const minutes = Number(blk && blk.minutes) || 0
        const start = blk && blk.start ? String(blk.start) : ''
        const title = String((blk && (blk.title || blk.subject_name)) || (isVocab ? '背单词' : '学习'))
        const sub = isVocab ? '背单词' : shortSubject((blk && blk.subject_name) || (blk && blk.subject))
        const a = el('a', 'sc-blk ' + (isVocab ? 'sc-blk-vocab' : 'sc-blk-lesson'), null, {
          href: isVocab ? 'vocab.html' : 'classroom.html',
          'aria-label': sub + ' · ' + title + ' · ' + minutes + ' 分钟' + (start ? ' · ' + start + ' 开始' : ''),
        }) as HTMLAnchorElement
        if (!isVocab) {
          a.setAttribute('data-go-page', 'classroom.html')
          if (blk && blk.lesson_id) a.setAttribute('data-go-lesson', String(blk.lesson_id))
          lessonMin += minutes
          const key = String((blk && blk.subject_name) || (blk && blk.subject) || '其他')
          subjMinutes[key] = (subjMinutes[key] || 0) + minutes
        } else {
          vocabMinSum += minutes
        }
        const top = el('span', 'sc-blk-top')
        top.appendChild(el('span', 'sc-blk-sub', sub))
        const go = el('span')
        go.innerHTML = '<svg class="ico sc-blk-go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>'
        top.appendChild(go)
        a.appendChild(top)
        a.appendChild(el('span', 'sc-blk-t', clip(title, 18)))
        a.appendChild(el('span', 'sc-blk-m', minutes + '′' + (start ? ' · ' + start : '')))
        slots.appendChild(a)
      }
      /* 留白 / 空列说明 */
      let blankN: string | null = null
      let blankK = ''
      if (!blocks.length) {
        blankN = '—'
        blankK = noSubjects ? '没挂科目' : (!setOk ? '未排课' : '没有可排讲次')
      } else if (mpd != null && dayMin < mpd) {
        blankN = (mpd - dayMin) + '′'
        blankK = '留白'
      }
      if (blankN != null) {
        const blank = el('div', 'sc-blk-blank', null, {
          'aria-label': blankK === '留白' ? '留白 ' + blankN.replace('′', '') + ' 分钟' : blankK,
        })
        blank.appendChild(el('b', 'sc-blank-n', blankN))
        if (blankK) blank.appendChild(el('span', 'sc-blank-k', blankK))
        slots.appendChild(blank)
      }
    }
  })
  if (board) {
    const startD = days[0] && days[0].date ? parseYmd(days[0].date) : todayD
    const endD = days.length ? (parseYmd(days[days.length - 1].date) || todayD) : new Date(todayD.getFullYear(), todayD.getMonth(), todayD.getDate() + 6)
    board.setAttribute('aria-label', '这一周七天：' + fmt.date(startD) + ' 至 ' + fmt.date(endD))
  }

  /* ---------- 本周合计 ---------- */
  const sumMin = dayMinutes.reduce((n, x) => n + x, 0)
  const sumCard = root.querySelector<HTMLElement>('.sc-sum')
  if (sumCard) sumCard.setAttribute('aria-label', '本周合计 ' + sumMin + ' 分钟')
  const sumRange = root.querySelector<HTMLElement>('.sc-sum-range')
  if (sumRange) {
    const startD = days[0] && days[0].date ? parseYmd(days[0].date) : todayD
    const endD = days.length ? (parseYmd(days[days.length - 1].date) || todayD) : new Date(todayD.getFullYear(), todayD.getMonth(), todayD.getDate() + 6)
    sumRange.textContent = (startD ? mmdd(startD) : '—') + ' → ' + (endD ? mmdd(endD) : '—')
  }
  const sumN = root.querySelector<HTMLElement>('.sc-sum-n b')
  if (sumN) sumN.textContent = String(sumMin)
  const blue = root.querySelector<HTMLElement>('.sc-sum-bar .sc-b-blue')
  const pink = root.querySelector<HTMLElement>('.sc-sum-bar .sc-b-pink')
  if (blue) blue.style.flexGrow = String(Math.max(0, lessonMin))
  if (pink) pink.style.flexGrow = String(Math.max(0, vocabMinSum))
  const legBox = root.querySelector<HTMLElement>('.sc-sum-leg')
  if (legBox) {
    legBox.replaceChildren()
    const subsSorted = Object.keys(subjMinutes).map((k) => ({ name: k, n: subjMinutes[k] })).sort((a, b) => b.n - a.n)
    if (!subsSorted.length && !vocabMinSum) {
      const leg = el('span', 'sc-leg')
      leg.appendChild(el('i', 'sc-i-blue', null, { 'aria-hidden': 'true' }))
      leg.appendChild(el('b', '', '还没有排课'))
      leg.appendChild(el('span', '', '0 分钟'))
      legBox.appendChild(leg)
    } else {
      const show = subsSorted.slice(0, 2)
      const restN = subsSorted.slice(2).reduce((n, x) => n + x.n, 0)
      for (const s of show) {
        const leg = el('span', 'sc-leg')
        leg.appendChild(el('i', 'sc-i-blue', null, { 'aria-hidden': 'true' }))
        leg.appendChild(el('b', '', clip(s.name, 6)))
        leg.appendChild(el('span', '', s.n + ' 分钟'))
        legBox.appendChild(leg)
      }
      if (restN > 0) {
        const leg = el('span', 'sc-leg')
        leg.appendChild(el('i', 'sc-i-blue', null, { 'aria-hidden': 'true' }))
        leg.appendChild(el('b', '', '其他 ' + (subsSorted.length - 2) + ' 科'))
        leg.appendChild(el('span', '', restN + ' 分钟'))
        legBox.appendChild(leg)
      }
      if (vocabMinSum > 0) {
        const leg = el('span', 'sc-leg')
        leg.appendChild(el('i', 'sc-i-pink', null, { 'aria-hidden': 'true' }))
        leg.appendChild(el('b', '', '背单词'))
        leg.appendChild(el('span', '', vocabMinSum + ' 分钟'))
        legBox.appendChild(leg)
      }
    }
  }

  /* ---------- 砍掉的讲次 ---------- */
  const cutTotal = Number(plan.cut_total) || 0
  const sample: any[] = Array.isArray(plan.cut_sample) ? plan.cut_sample.slice(0, 4) : []
  const cuts = root.querySelector<HTMLElement>('.sc-cuts')
  if (cuts) cuts.setAttribute('aria-label', '砍掉的讲次 ' + cutTotal + ' 讲')
  const cutsTag = root.querySelector<HTMLElement>('.sc-cuts .tag')
  if (cutsTag) cutsTag.textContent = cutTotal + ' 讲'
  const cutsN = root.querySelector<HTMLElement>('.sc-cuts-n')
  if (cutsN) cutsN.textContent = sample.length ? '显示前 ' + sample.length + ' 条' : ''
  const cutGrid = root.querySelector<HTMLElement>('.sc-cut-grid')
  if (cutGrid) {
    cutGrid.replaceChildren()
    if (sample.length) {
      for (const c of sample) {
        const art = el('article', 'sc-cut')
        art.appendChild(el('i', 'sc-cut-bar', null, { 'aria-hidden': 'true' }))
        const inn = el('div', 'sc-cut-in')
        const r1 = el('div', 'sc-cut-r1')
        r1.appendChild(el('span', 'sc-cut-sub', shortSubject(c.subject)))
        r1.appendChild(el('span', 'sc-cut-t', clip(c.title || c.chapter || '讲次', 20)))
        r1.appendChild(el('span', 'sc-cut-min', Math.round(Number(c.minutes) || 0) + ' 分钟'))
        inn.appendChild(r1)
        inn.appendChild(el('div', 'sc-cut-why', clip(c.why || '超出额度', 28)))
        art.appendChild(inn)
        cutGrid.appendChild(art)
      }
    } else {
      const art = el('article', 'sc-cut sc-cut-empty')
      art.appendChild(el('i', 'sc-cut-bar', null, { 'aria-hidden': 'true' }))
      const inn = el('div', 'sc-cut-in')
      const tx = noSubjects
        ? '这个工作区还没挂科目'
        : (!setOk ? '还没设每日时长 / 考试日期，算不出要砍哪些' : (plan.mode === 'quota' ? '按科目配额排，没有砍掉的讲次' : '没有砍掉的讲次（课程都排得下）'))
      inn.appendChild(el('div', 'sc-cut-why', clip(tx, 30)))
      inn.appendChild(el('div', 'sc-cut-why', plan.rule ? clip(plan.rule, 32) : ''))
      art.appendChild(inn)
      cutGrid.appendChild(art)
    }
  }

  return state.status
}

const def: ScreenDef<ScheduleState> = {
  file: 'schedule.html',
  implemented: true,
  load,
  apply,
}

export default def
