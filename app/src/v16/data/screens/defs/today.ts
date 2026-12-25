import type { ApiError, ScreenCtx, ScreenDef } from '../../types'
import { el, fmt } from '../../dom'

/* today · 今日总览
   - load：GET /api/today/overview?days=70（纯函数聚合，不写 events/kv/tool_calls）+ GET /api/today/advice
   - setup 第二段异步：GET /api/today/overview?days=70&coverage=1（timeout 20s）→ redraw 可讲率卡；失败显示“暂算不出”+原因
   - 打卡按钮改为去 vocab.html（只有 grade_word 事件产生打卡，无独立打卡写入接口，不做本地 +1）
   - 不调 /api/tool/plan_today（会写 plan_today 事件） */

interface TodayState {
  guard?: 'no_workspace' | 'base_error' | 'loading'
  error?: ApiError | null
  overview: any | null
  advice: any[]
  adviceEmpty: string
  adviceError: string
  rotateSec: number
  coverage: any | null
  status: 'ok' | 'empty'
}

function clip(s: unknown, n: number): string {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}

function guardState(guard: 'no_workspace' | 'base_error' | 'loading'): TodayState {
  return { guard, error: null, overview: null, advice: [], adviceEmpty: '', adviceError: '', rotateSec: 7, coverage: null, status: 'empty' }
}

function errorState(err: ApiError): TodayState {
  return { error: err, overview: null, advice: [], adviceEmpty: '', adviceError: '', rotateSec: 7, coverage: null, status: 'empty' }
}

function asApiError(e: any): ApiError {
  if (e && typeof e.kind === 'string') return e as ApiError
  return { kind: 'business', message: String(e && e.message ? e.message : e || '读取失败') }
}

async function load(ctx: ScreenCtx): Promise<TodayState> {
  const V = window.V16Data
  const g = V.requireWorkspace(ctx)
  if (g !== 'ok') return guardState(g)

  try {
  const [ovRes, advRes] = await Promise.all([
    ctx.api.get<any>('/api/today/overview', { query: { days: 70 }, signal: ctx.signal, timeoutMs: 15_000 }),
    ctx.api.get<any>('/api/today/advice', { signal: ctx.signal, timeoutMs: 15_000 }),
  ])
  if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
  if (!ovRes.ok || !ovRes.data) {
    const fb: ApiError = { kind: 'http', message: '今日总览读取失败' }
    return errorState(ovRes.error || fb)
  }
  const ov = ovRes.data

  let advice: any[] = []
  let adviceEmpty = ''
  let adviceError = ''
  let rotateSec = 7
  if (advRes.ok && advRes.data) {
    const d: any = advRes.data
    advice = Array.isArray(d.items) ? d.items : []
    adviceEmpty = String(d.empty_reason || '')
    const rs = Number(d.rotate_sec)
    if (Number.isFinite(rs) && rs >= 1) rotateSec = Math.min(60, rs)
  } else if (advRes.error && advRes.error.kind !== 'aborted') {
    adviceError = V.ui.errorText(advRes.error)
  }

  const st = ov.stats || {}
  const subs = Array.isArray(ov.subjects) ? ov.subjects : []
  const lessonsTotal = Number(st.lessons && st.lessons.total) || 0
  const units = Number(st.words && st.words.due_total) || 0
  const answered = Number(st.answers && st.answers.answered) || 0
  const ckCount = Number(ov.checkin && ov.checkin.count) || 0
  const masteryTotal = Number(ov.mastery && ov.mastery.total) || 0
  const explainTotal = Number(ov.explain_stats && ov.explain_stats.total) || 0
  const hasData = subs.length > 0 || lessonsTotal > 0 || units > 0 || answered > 0 || ckCount > 0 || masteryTotal > 0 || explainTotal > 0
  return {
    overview: ov, advice, adviceEmpty, adviceError, rotateSec, coverage: null,
    status: hasData ? 'ok' : 'empty',
  }
  } catch (e: any) {
    if (ctx.signal.aborted || (e && e.kind === 'aborted')) throw e
    return errorState(asApiError(e))
  }
}

/* ------------------------------------------------------------------ 渲染小件 */
function setText(root: ParentNode, sel: string, text: string): HTMLElement | null {
  const n = root.querySelector<HTMLElement>(sel)
  if (n) n.textContent = text
  return n
}

function renderMeta(root: HTMLElement, ctx: ScreenCtx, ov: any): void {
  const meta = root.querySelector<HTMLElement>('.page-head .ph-meta')
  if (!meta) return
  const d = new Date()
  const wd = '日一二三四五六'.charAt(d.getDay())
  const ws = ctx.ws
  const wsName = (ov && ov.ws && ov.ws.name) || (ws ? ws.name : '')
  const exam = (ov && ov.ws && ov.ws.exam_date) || (ws ? ws.exam_date : null)
  const parts = [fmt.date(d) + ' 周' + wd]
  if (wsName) parts.push(String(wsName))
  if (exam) {
    const dl = fmt.daysLeft(exam)
    parts.push(dl != null ? (dl >= 0 ? '距考 ' + dl + ' 天' : '距考已过 ' + (-dl) + ' 天') : '距考 ' + fmt.date(exam))
  } else {
    parts.push('考试日期未设')
  }
  meta.textContent = parts.join(' · ')
}

function renderQuick(root: HTMLElement, ov: any): void {
  const btns = Array.from(root.querySelectorAll<HTMLElement>('.td-quick .td-qbtn'))
  const plan = ov.plan || {}
  const rows: any[] = Array.isArray(plan.rows) ? plan.rows : []
  const stats = ov.stats || {}
  const words = stats.words || {}
  const answers = stats.answers || {}

  const setGo = (a: HTMLElement, page: string, extra?: Record<string, string>): void => {
    a.setAttribute('href', page)
    a.setAttribute('data-go-page', page)
    ;['lesson', 'group', 'part', 'subject'].forEach((k) => a.removeAttribute('data-go-' + k))
    if (extra) {
      for (const k of Object.keys(extra)) {
        if (extra[k]) a.setAttribute('data-go-' + k, extra[k])
      }
    }
  }

  const clsRow = rows.find((r) => r && r.page === 'classroom' && r.lesson_id)
  const a0 = btns[0]
  if (a0) {
    if (clsRow) {
      const short = String(clsRow.title || '').split('·').pop() || String(clsRow.title || '')
      a0.textContent = '继续 ' + clip(short, 6)
      setGo(a0, 'classroom.html', { lesson: String(clsRow.lesson_id) })
      a0.setAttribute('aria-label', '继续学习 ' + String(clsRow.title || ''))
    } else {
      a0.textContent = '今日安排'
      setGo(a0, 'todayplan.html')
      a0.setAttribute('aria-label', '看今日安排')
    }
  }
  const a1 = btns[1]
  if (a1) {
    const due = Number(words.due_today) || 0
    a1.textContent = due > 0 ? '背 ' + due + ' 词' : '背单词'
    setGo(a1, 'vocab.html')
    a1.setAttribute('aria-label', due > 0 ? '背 ' + due + ' 个到期词' : '去背单词')
  }
  const a2 = btns[2]
  if (a2) {
    const wrong = Number(answers.wrong) || 0
    const pr = rows.find((r) => r && r.page === 'practice')
    a2.textContent = wrong > 0 ? '练错题 ' + wrong : '去练习'
    setGo(a2, 'practice.html', pr ? {
      subject: String(pr.subject || ''),
      part: String(pr.part || ''),
    } : undefined)
    a2.setAttribute('aria-label', wrong > 0 ? '去练错题，共 ' + wrong + ' 道' : '去练习')
  }
}

function renderKpis(root: HTMLElement, ov: any): void {
  const st = ov.stats || {}
  const kpis = root.querySelectorAll<HTMLElement>('.st-kpis .st-kpi')
  const lessons = st.lessons || { done: 0, total: 0 }
  const words = st.words || {}
  const answers = st.answers || {}
  const ck = ov.checkin || {}

  /* 1 完成：lessons.done / total */
  const done = Number(lessons.done) || 0
  const total = Number(lessons.total) || 0
  const pct = total > 0 ? Math.round((done / total) * 100) : null
  const k0 = kpis[0]
  if (k0) {
    const b = k0.querySelector<HTMLElement>('.st-kpi-val b')
    const p = k0.querySelector<HTMLElement>('.st-pct')
    const cap = k0.querySelector<HTMLElement>('.st-kpi-cap')
    const bar = k0.querySelector<HTMLElement>('.st-meter b')
    if (b) b.textContent = pct != null ? String(pct) : '—'
    if (p) p.textContent = pct != null ? '%' : ''
    if (cap) cap.textContent = '讲次 ' + done + ' / ' + total
    if (bar) bar.style.width = pct != null ? pct + '%' : '0%'
    k0.setAttribute('aria-label', '完成 ' + (pct != null ? pct + '%' : '—') + '，讲次 ' + done + ' / ' + total + '，去课程库')
  }

  /* 2 待复习：在记的词总数 due_total（=in_memory）；小柱 = 各盒词数 */
  const dueTotal = Number(words.due_total != null ? words.due_total : words.in_memory) || 0
  const boxes: Record<string, any> = words.boxes && typeof words.boxes === 'object' ? words.boxes : {}
  const boxKeys = Object.keys(boxes).filter((k) => Number(boxes[k]) > 0).sort((a, b) => Number(a) - Number(b))
  const k1 = kpis[1]
  if (k1) {
    const b = k1.querySelector<HTMLElement>('.st-kpi-val b')
    const cap = k1.querySelector<HTMLElement>('.st-kpi-cap')
    const barsBox = k1.querySelector<HTMLElement>('.st-boxbars')
    if (b) b.textContent = String(dueTotal)
    if (cap) cap.textContent = '在记的词 · ' + boxKeys.length + ' 盒'
    if (barsBox) {
      barsBox.replaceChildren()
      const vals = boxKeys.slice(0, 4).map((k) => Number(boxes[k]) || 0)
      const mx = Math.max(1, ...vals)
      vals.forEach((v) => {
        const i = document.createElement('i')
        i.style.height = Math.max(3, Math.round((v / mx) * 14)) + 'px'
        barsBox.appendChild(i)
      })
    }
    k1.setAttribute('aria-label', '待复习 ' + dueTotal + '，在记的词，去背单词')
    k1.setAttribute('title', '待复习 = 在记的词总数（due_total）；今日到期 ' + (Number(words.due_today) || 0) + ' 词')
  }

  /* 3 作答：正确率 / 错题 */
  const accRaw = answers.accuracy
  const acc = accRaw != null && Number.isFinite(Number(accRaw)) ? Number(accRaw) : null
  const wrong = Number(answers.wrong) || 0
  const answered = Number(answers.answered) || 0
  const k2 = kpis[2]
  if (k2) {
    const b = k2.querySelector<HTMLElement>('.st-kpi-val b')
    const p = k2.querySelector<HTMLElement>('.st-pct')
    const cap = k2.querySelector<HTMLElement>('.st-kpi-cap')
    const bar = k2.querySelector<HTMLElement>('.st-meter b')
    if (b) b.textContent = acc != null ? String(Math.round(acc)) : '—'
    if (p) p.textContent = acc != null ? '%' : ''
    if (cap) cap.textContent = wrong > 0
      ? '正确率 · 错题 ' + wrong + ' 道'
      : (answered > 0 ? '正确率 · 已答 ' + answered + ' 题' : '还没有作答记录')
    if (bar) bar.style.width = acc != null ? Math.max(0, Math.min(100, Math.round(acc))) + '%' : '0%'
    k2.setAttribute('aria-label', '作答正确率 ' + (acc != null ? Math.round(acc) + '%' : '—') + (wrong > 0 ? '，错题 ' + wrong + ' 道' : '') + '，去练习')
  }

  /* 4 连续打卡：streak / 本周已打卡天数 / 7 格 */
  const streak = Number(ck.streak) || 0
  const weekDays: any[] = Array.isArray(ck.week_days) ? ck.week_days : []
  const weekChecked = Number(ck.week_checked_days) || weekDays.filter((x) => x && x.checked).length
  const k3 = kpis[3]
  if (k3) {
    const b = k3.querySelector<HTMLElement>('.st-kpi-val b')
    const cap = k3.querySelector<HTMLElement>('.st-kpi-cap')
    const dots = Array.from(k3.querySelectorAll<HTMLElement>('.st-week i'))
    if (b) b.textContent = String(streak)
    if (cap) cap.textContent = '本周已打卡 ' + weekChecked + ' 天'
    dots.forEach((dot, i) => {
      const on = weekDays.length ? !!(weekDays[i] && weekDays[i].checked) : i < weekChecked
      dot.classList.toggle('on', on)
    })
    k3.setAttribute('aria-label', '连续 ' + streak + ' 天，本周已打卡 ' + weekChecked + ' 天')
  }
}

function renderExplain(root: HTMLElement, ov: any): void {
  const es = ov.explain_stats || {}
  const total = Number(es.total) || 0
  const verified = Number(es.verified) || 0
  const up = Number(es.votes_up) || 0
  const down = Number(es.votes_down) || 0
  const rev = Number(es.revisions) || 0
  const card = root.querySelector<HTMLElement>('.st-explain')
  if (card) {
    card.setAttribute('title', '讲题记录是本机全局口径（explain_stats.scope=global），不按工作区隔离')
    card.setAttribute('aria-label', '讲题记录与可讲率（讲题记录为本机全局：讲过 ' + total + ' 道）')
  }
  const tags = root.querySelectorAll<HTMLElement>('.st-explain .st-tags .tag')
  if (tags[0]) tags[0].textContent = (up + down) > 0 ? '讲对率 ' + Math.round((up / (up + down)) * 100) + '%' : '讲对率 —'
  if (tags[1]) tags[1].textContent = '留底 ' + rev + ' 版'
  const vals = root.querySelectorAll<HTMLElement>('.st-explain .st-xf-v b')
  const nums = [total, verified, up, down]
  vals.forEach((v, i) => { if (i < nums.length) v.textContent = String(nums[i]) })
}

function renderCoveragePending(root: HTMLElement): void {
  const cov = root.querySelector<HTMLElement>('.st-cov')
  if (!cov) return
  setText(cov, '.st-cov-t', '可讲率')
  setText(cov, '.st-cov-n', '正在计算…')
  setText(cov, '.st-cov-p', '—')
  const rowsBox = cov.querySelector<HTMLElement>('.st-cov-rows')
  if (rowsBox) {
    rowsBox.classList.remove('is-dense')
    rowsBox.querySelectorAll<HTMLElement>('.st-cov-row').forEach((row) => {
      const v = row.querySelector<HTMLElement>('.st-cov-v')
      const fill = row.querySelector<HTMLElement>('.st-cov-track i')
      if (v) v.textContent = '—'
      if (fill) fill.style.width = '0%'
    })
  }
  cov.setAttribute('aria-label', '可讲率正在计算')
}

function renderCoverage(root: HTMLElement, cov: any): void {
  const box = root.querySelector<HTMLElement>('.st-cov')
  if (!box) return
  const total = Number(cov && cov.total) || 0
  const speakable = Number(cov && cov.speakable) || 0
  const rateNum = cov && cov.speakable_rate != null ? Number(cov.speakable_rate) : NaN
  const by: Record<string, any> = (cov && cov.by_verdict && typeof cov.by_verdict === 'object') ? cov.by_verdict : {}
  setText(box, '.st-cov-t', '可讲率（全题源）')
  setText(box, '.st-cov-n', total > 0 ? speakable + ' / ' + total + ' 题' : '还没有可讲的题')
  setText(box, '.st-cov-p', total > 0 && Number.isFinite(rateNum) ? (rateNum * 100).toFixed(1) + '%' : '—')

  const base: Array<[string, string]> = [
    ['有据可依', 'st-fill-ok'],
    ['依据部分成立', 'st-fill-warn'],
    ['无解析 · 可定位', 'st-fill-mute'],
    ['只能靠背', 'st-fill-mute'],
  ]
  const rows: Array<{ label: string; n: number; fill: string }> = []
  const seen: Record<string, boolean> = {}
  for (const [label, fill] of base) {
    rows.push({ label, n: Number(by[label]) || 0, fill })
    seen[label] = true
  }
  let extra = 0
  for (const k of Object.keys(by)) {
    if (!seen[k]) extra += Number(by[k]) || 0
  }
  if (extra > 0) rows.push({ label: '其他判定', n: extra, fill: 'st-fill-mute' })

  const rowsBox = box.querySelector<HTMLElement>('.st-cov-rows')
  if (rowsBox) {
    rowsBox.classList.toggle('is-dense', rows.length > 4)
    rowsBox.replaceChildren()
    for (const r of rows) {
      const row = el('div', 'st-cov-row')
      row.appendChild(el('span', 'st-cov-k', r.label))
      const track = el('span', 'st-cov-track')
      const fill = el('i', r.fill)
      fill.style.width = total > 0 ? (Math.round((r.n / total) * 1000) / 10) + '%' : '0%'
      track.appendChild(fill)
      row.appendChild(track)
      row.appendChild(el('span', 'st-cov-v', r.n + ' 题'))
      rowsBox.appendChild(row)
    }
  }
  const note = cov && cov.note ? String(cov.note) : '全题源口径：语法 + 真题 + 考点卡，不随工作区科目变化'
  box.setAttribute('title', note)
  box.setAttribute('aria-label', '可讲率（全题源）' + (total > 0 ? speakable + '/' + total + ' 题 ' + (Number.isFinite(rateNum) ? (rateNum * 100).toFixed(1) + '%' : '') : '还没有可讲的题'))
}

function renderCoverageError(root: HTMLElement, msg: string): void {
  const box = root.querySelector<HTMLElement>('.st-cov')
  if (!box) return
  setText(box, '.st-cov-t', '可讲率')
  setText(box, '.st-cov-n', '暂算不出：' + clip(msg, 22))
  setText(box, '.st-cov-p', '—')
  const rowsBox = box.querySelector<HTMLElement>('.st-cov-rows')
  if (rowsBox) {
    rowsBox.classList.remove('is-dense')
    rowsBox.querySelectorAll<HTMLElement>('.st-cov-row').forEach((row) => {
      const v = row.querySelector<HTMLElement>('.st-cov-v')
      const fill = row.querySelector<HTMLElement>('.st-cov-track i')
      if (v) v.textContent = '—'
      if (fill) fill.style.width = '0%'
    })
  }
  box.setAttribute('title', msg)
  box.setAttribute('aria-label', '可讲率暂算不出：' + msg)
}

function renderCheckin(root: HTMLElement, ov: any): void {
  const ck = ov.checkin || {}
  const days = ck.days && typeof ck.days === 'object' ? ck.days : {}
  const count = Number(ck.count) || 0
  const streak = Number(ck.streak) || 0
  const checkedToday = !!ck.checked_today
  const card = root.querySelector<HTMLElement>('.st-checkin')
  if (card) card.setAttribute('aria-label', '打卡 70 格：最近 70 天有 ' + count + ' 天记录')
  const cal = root.querySelector<HTMLElement>('.st-cal')
  if (cal) {
    const cells = Array.from(cal.querySelectorAll<HTMLElement>(':scope > i'))
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const totalCells = cells.length || 70
    cells.forEach((cell, i) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (totalCells - 1 - i))
      const key = fmt.date(d)
      const rec = days[key]
      const n = rec ? Number(rec.n != null ? rec.n : rec.d) || 0 : 0
      const isToday = i === totalCells - 1
      const cls: string[] = []
      if (rec && n > 0) cls.push(n >= 60 ? 'b' : 'a')
      else if (rec) cls.push('a')
      if (isToday) {
        cls.push('today')
        if (checkedToday || rec) cls.push('is-done')
      }
      cell.className = cls.join(' ')
      cell.setAttribute('data-date', key)
    })
    cal.setAttribute('aria-label', '最近 70 天打卡格：' + count + ' 天有记录，连续 ' + streak + ' 天')
  }
  const big = root.querySelector<HTMLElement>('.st-cal-big b')
  if (big) big.textContent = String(count)
  const btn = root.querySelector<HTMLElement>('#st-checkin-btn')
  if (btn) {
    btn.textContent = checkedToday ? '今日已打卡 · 去背词' : '去背词打卡'
    btn.classList.toggle('on', checkedToday)
    btn.removeAttribute('aria-pressed')
    btn.setAttribute('aria-label', '去背单词页背词打卡：只有背词判定才算打卡')
    btn.setAttribute('title', '背词判定（认识/不认识/选项）才算打卡；去背单词页完成')
  }
}

function renderSubjects(root: HTMLElement, ov: any): void {
  const subs: any[] = Array.isArray(ov.subjects) ? ov.subjects : []
  const card = root.querySelector<HTMLElement>('.st-subj')
  const tag = card ? card.querySelector<HTMLElement>('.st-ch .st-tags .tag') : null
  if (tag) tag.textContent = subs.length + ' 门'
  const k = root.querySelector<HTMLElement>('.st-subj-k')
  const v = root.querySelector<HTMLElement>('.st-subj-v')
  const trackB = root.querySelector<HTMLElement>('.st-subj-track b')
  const pills = root.querySelector<HTMLElement>('.st-subj-pills')
  if (!subs.length) {
    if (k) k.textContent = '还没挂科目'
    if (v) v.textContent = '—'
    if (trackB) trackB.style.width = '0%'
    if (pills) {
      pills.replaceChildren()
      pills.appendChild(el('span', 'st-spill is-empty', '当前工作区还没挂科目'))
    }
    if (card) card.setAttribute('aria-label', '讲次按科目：当前工作区还没挂科目')
    return
  }
  const main = subs[0]
  const mDone = Number(main.lessons_done) || 0
  const mTotal = Number(main.lessons_total) || 0
  const mPct = mTotal > 0 ? Math.round((mDone / mTotal) * 100) : null
  if (k) k.textContent = String(main.name || main.id || '科目')
  if (v) v.textContent = mDone + ' / ' + mTotal + ' 讲'
  if (trackB) trackB.style.width = mPct != null ? mPct + '%' : '0%'
  if (pills) {
    pills.replaceChildren()
    const rest = subs.slice(1)
    const show = rest.slice(0, rest.length > 4 ? 3 : 4)
    for (const s of show) {
      const sDone = Number(s.lessons_done) || 0
      const sTotal = Number(s.lessons_total) || 0
      const status = sDone === 0 ? '未开始' : (sTotal > 0 ? Math.round((sDone / sTotal) * 100) + '%' : sDone + ' 讲')
      const pill = el('span', 'st-spill')
      const dot = document.createElement('i')
      dot.setAttribute('aria-hidden', 'true')
      pill.appendChild(dot)
      pill.appendChild(el('span', 'st-spill-t', String(s.name || s.id || '科目')))
      pill.appendChild(el('span', 'st-spill-s', status))
      pills.appendChild(pill)
    }
    if (rest.length > show.length) {
      pills.appendChild(el('span', 'st-spill is-empty', '另 ' + (rest.length - show.length) + ' 门'))
    }
  }
  if (card) {
    card.setAttribute('aria-label', '讲次按科目：' + subs.map((s) => (s.name || s.id) + ' ' + (Number(s.lessons_done) || 0) + '/' + (Number(s.lessons_total) || 0)).join('、'))
  }
}

function renderBoxes(root: HTMLElement, ov: any): void {
  const st = ov.stats || {}
  const words = st.words || {}
  const boxes: Record<string, any> = words.boxes && typeof words.boxes === 'object' ? words.boxes : {}
  const inMem = Number(words.due_total != null ? words.due_total : words.in_memory) || 0
  const keys = Object.keys(boxes).filter((k) => Number(boxes[k]) > 0).map((k) => Number(k)).filter((n) => Number.isFinite(n))
  const card = root.querySelector<HTMLElement>('.st-boxes')
  const tag = card ? card.querySelector<HTMLElement>('.st-ch .st-tags .tag') : null
  if (tag) tag.textContent = keys.length + ' 盒 · ' + inMem + ' 词'
  if (card) card.setAttribute('aria-label', '词记忆四盒分布：' + inMem + ' 词 · ' + keys.length + ' 盒')
  const hasAbove4 = keys.some((n) => n > 4) || Object.keys(boxes).some((k) => Number(k) > 4 && Number(boxes[k]) > 0)
  let c4 = Number(boxes['4']) || 0
  if (hasAbove4) {
    c4 = 0
    for (const k of Object.keys(boxes)) {
      if (Number(k) >= 4) c4 += Number(boxes[k]) || 0
    }
  }
  const counts = [Number(boxes['1']) || 0, Number(boxes['2']) || 0, Number(boxes['3']) || 0, c4]
  const labels = ['盒 1 · 今天', '盒 2 · 2 天', '盒 3 · 4 天', hasAbove4 ? '盒 4+ · 7 天以上' : '盒 4 · 7 天']
  const mx = Math.max(1, ...counts)
  const cells = Array.from(root.querySelectorAll<HTMLElement>('.st-box-grid .st-box'))
  cells.forEach((cell, i) => {
    const b = cell.querySelector<HTMLElement>('.st-box-top b')
    const kEl = cell.querySelector<HTMLElement>('.st-box-k')
    const fill = cell.querySelector<HTMLElement>('.st-box-track i')
    const c = counts[i] || 0
    if (b) b.textContent = String(c)
    if (kEl) kEl.textContent = labels[i] || ('盒 ' + (i + 1))
    if (fill) fill.style.width = c > 0 ? (Math.round((c / mx) * 1000) / 10) + '%' : '0%'
  })
}

function renderMastery(root: HTMLElement, ov: any): void {
  const ma = ov.mastery || {}
  const total = Number(ma.total) || 0
  const tiers = ma.tiers && typeof ma.tiers === 'object' ? ma.tiers : {}
  const buckets: number[] = Array.isArray(ma.buckets) ? ma.buckets.map((x: any) => Number(x) || 0) : [0, 0, 0, 0, 0]
  const weak: any[] = Array.isArray(ma.weak) ? ma.weak : []

  const card = root.querySelector<HTMLElement>('.st-mastery')
  if (card) {
    card.setAttribute('aria-label', total > 0 ? '熟练度：' + total + ' 考点' : '熟练度：还没有掌握度记录')
    const tag = card.querySelector<HTMLElement>('.st-ch .st-tags .tag')
    if (tag) tag.textContent = total > 0 ? total + ' 考点' : '还没有掌握度记录'
  }
  const order = ['proficient', 'mastered', 'shaky', 'unlearned']
  const barEls = Array.from(root.querySelectorAll<HTMLElement>('.st-ms-bar i'))
  barEls.forEach((bar, i) => {
    const n = Number(tiers[order[i]]) || 0
    bar.style.flexGrow = String(n > 0 ? n : 0)
  })
  const cells = Array.from(root.querySelectorAll<HTMLElement>('.st-ms-cells .st-ms-cell'))
  cells.forEach((cell, i) => {
    const n = Number(tiers[order[i]]) || 0
    const v = cell.querySelector<HTMLElement>('.st-ms-v')
    const sub = cell.querySelector<HTMLElement>('.st-ms-sub')
    if (v) v.textContent = total > 0 ? Math.round((n / total) * 100) + '%' : '—'
    if (sub) sub.textContent = n + ' 考点'
  })

  const cols = Array.from(root.querySelectorAll<HTMLElement>('.st-hist .st-hist-col'))
  const mx = Math.max(1, ...buckets)
  cols.forEach((col, i) => {
    const c = Number(buckets[i]) || 0
    const nEl = col.querySelector<HTMLElement>('.st-hist-n')
    const bar = col.querySelector<HTMLElement>('.st-hist-bar')
    const xEl = col.querySelector<HTMLElement>('.st-hist-x')
    if (nEl) nEl.textContent = String(c)
    if (bar) bar.style.height = c > 0 ? Math.max(6, Math.round((c / mx) * 76)) + 'px' : '2px'
    const label = xEl ? (xEl.textContent || '').trim() : ''
    col.setAttribute('aria-label', '五档分布 ' + label + ' 分 · ' + c + ' 个考点')
  })

  const weakBox = root.querySelector<HTMLElement>('.st-weak-list')
  const weakTag = root.querySelector<HTMLElement>('.st-weak .st-sub-h .tag')
  if (weakTag) weakTag.textContent = Math.min(weak.length, 5) + ' 条'
  if (weakBox) {
    weakBox.replaceChildren()
    if (!weak.length) {
      const row = el('div', 'st-weak-row is-empty')
      row.appendChild(el('span', 'st-weak-n', '还没有作答记录，先做几套题'))
      weakBox.appendChild(row)
    } else {
      weak.slice(0, 5).forEach((w) => {
        const right = Number(w.right) || 0
        const wrong = Number(w.wrong) || 0
        const rw = right + wrong
        const scoreNum = w.score != null && Number.isFinite(Number(w.score)) ? Number(w.score) : null
        const scale = scoreNum != null ? Math.round(scoreNum * 100) : null
        const rate = rw > 0
          ? '正确率 ' + right + '/' + rw
          : (scale != null ? '掌握度 ' + scale + '%' : clip(w.reason || '—', 12))
        const href = String(w.kind || '') === 'word' ? 'vocab.html' : 'practice.html'
        const a = el('a', 'st-weak-row', null, { href }) as HTMLAnchorElement
        if (w.subject) a.setAttribute('data-subject', String(w.subject))
        a.setAttribute('aria-label', String(w.item_id || '薄弱项') + ' · ' + rate + (scale != null ? ' · 掌握度分 ' + scale : ''))
        a.appendChild(el('span', 'st-weak-n', String(w.item_id || '未命名考点')))
        a.appendChild(el('span', 'st-weak-r', rate))
        const s = el('span', 'st-weak-s', scale != null ? String(scale) : '—')
        s.setAttribute('title', '掌握度评分 0–100（model_score）')
        a.appendChild(s)
        weakBox.appendChild(a)
      })
    }
  }
}

function renderFooter(root: HTMLElement, ov: any): void {
  const st = ov.stats || {}
  const books: any[] = Array.isArray(st.vocab_books) ? st.vocab_books : []
  const first = books[0] ? Number(books[0].count) || 0 : 0
  const others = books.slice(1)
  const otherTotal = others.reduce((n, b) => n + (Number(b && b.count) || 0), 0)
  const bank = st.bank && typeof st.bank === 'object' ? st.bank : {}
  const bankTotal = Number(bank.total) || 0
  const examBank = Number(st.exam_bank_total) || 0
  const cards: any[] = Array.isArray(st.point_cards) ? st.point_cards : []
  const pointTotal = cards.reduce((n, c) => n + (Number(c && c.count) || 0), 0)
  const total = first + bankTotal + examBank + pointTotal
  const spans = root.querySelectorAll<HTMLElement>('.st-foot > span')
  if (spans[0]) {
    spans[0].replaceChildren()
    spans[0].appendChild(document.createTextNode('本机家底合计 '))
    spans[0].appendChild(el('b', '', fmt.num(total)))
    spans[0].appendChild(document.createTextNode(
      ' 条 · 词书 ' + fmt.num(first) + ' + 语法 ' + fmt.num(bankTotal) + ' + 真题 ' + fmt.num(examBank) + ' + 考点卡 ' + fmt.num(pointTotal)
    ))
    spans[0].setAttribute('title', '来自 stats_overview：词书第一本 / 语法题库 / 真题可判分题 / 考点卡')
  }
  if (spans[1]) {
    spans[1].textContent = others.length
      ? '另有 ' + others.length + ' 本词书共 ' + fmt.num(otherTotal) + ' 词'
      : (books.length ? '仅 1 本词书' : '还没有词书')
  }
}

function fixBaseRetry(node: HTMLElement | null): void {
  if (!node) return
  const btn = node.querySelector<HTMLElement>('.v16-empty-acts .btn')
  if (!btn) return
  btn.addEventListener('click', () => { try { window.V16Data.invalidate('base') } catch { /* noop */ } }, true)
}

/* ------------------------------------------------------------------ apply / setup */
function apply(ctx: ScreenCtx, state: TodayState): 'ok' | 'empty' | 'error' {
  const V = window.V16Data
  const root = ctx.root
  const page = ctx.root

  if (state.guard === 'base_error') {
    page.classList.add('v16-guard')
    renderMeta(root, ctx, null)
    const node = V.ui.errorEmpty(ctx, ctx.baseError || V.baseError)
    fixBaseRetry(node)
    return 'error'
  }
  if (state.guard === 'no_workspace' || state.guard === 'loading') {
    page.classList.add('v16-guard')
    renderMeta(root, ctx, null)
    V.ui.workspaceEmpty(ctx, state.guard === 'loading' ? '正在读取工作区…' : '还没有工作区')
    return 'empty'
  }
  if (state.error) {
    page.classList.add('v16-guard')
    const meta = root.querySelector<HTMLElement>('.page-head .ph-meta')
    if (meta) {
      const dd = new Date()
      meta.textContent = fmt.date(dd) + ' 周' + '日一二三四五六'.charAt(dd.getDay())
    }
    V.ui.errorEmpty(ctx, state.error)
    return 'error'
  }
  page.classList.remove('v16-guard')
  const ov = state.overview || {}
  renderMeta(root, ctx, ov)
  renderQuick(root, ov)
  renderKpis(root, ov)
  renderExplain(root, ov)
  renderCoveragePending(root)
  renderCheckin(root, ov)
  renderSubjects(root, ov)
  renderBoxes(root, ov)
  renderMastery(root, ov)
  renderFooter(root, ov)
  return state.status
}

/* 迟到的数据（可讲率）落 DOM：
   - 入场动画（mv-play）还在播时直接写文字 —— 不能调用 redraw（它会先 MotionContent.stop；
     可讲率命中服务端缓存时几十毫秒就回来，会把今日页的内容入场整段掐断）；
   - 动画结束后再走标准 redraw（stop → mutate，refresh:false 不重播整屏入场）。 */
function paintLate(ctx: ScreenCtx, mutate: () => void): void {
  const layer = ctx.layer
  if (layer && layer.classList.contains('mv-play')) {
    if (!ctx.signal.aborted && layer.isConnected) {
      try { mutate() } catch (e) { console.warn('[v16data] today paintLate', e) }
    }
    return
  }
  window.V16Data.redraw(ctx, mutate, { refresh: false })
}

function setup(ctx: ScreenCtx, state: TodayState): () => void {
  if (state.guard || state.error) return () => {}
  const V = window.V16Data
  let cancelled = false
  const run = async (): Promise<void> => {
    const res = await ctx.api.get<any>('/api/today/overview', {
      query: { days: 70, coverage: 1 },
      signal: ctx.signal,
      timeoutMs: 20_000,
    })
    if (cancelled || ctx.signal.aborted) return
    if (res.error && res.error.kind === 'aborted') return
    if (!res.ok || !res.data) {
      const fb: ApiError = { kind: 'http', message: '可讲率没有返回' }
      const msg = V.ui.errorText(res.error || fb)
      paintLate(ctx, () => { renderCoverageError(ctx.root, msg) })
      return
    }
    const data: any = res.data
    if (!data.coverage) {
      const w = Array.isArray(data.warnings) && data.warnings.length ? String(data.warnings[0]) : '接口没有返回可讲率'
      paintLate(ctx, () => { renderCoverageError(ctx.root, w) })
      return
    }
    state.coverage = data.coverage
    paintLate(ctx, () => { renderCoverage(ctx.root, data.coverage) })
  }
  void run().catch((e: any) => {
    if (cancelled || ctx.signal.aborted) return
    const msg = V.ui.errorText({ kind: 'business', message: String(e && e.message ? e.message : e || '可讲率没算出来') })
    paintLate(ctx, () => { renderCoverageError(ctx.root, msg) })
  })
  return () => { cancelled = true }
}

const def: ScreenDef<TodayState> = {
  file: 'today.html',
  implemented: true,
  load,
  apply,
  setup,
}

export default def
