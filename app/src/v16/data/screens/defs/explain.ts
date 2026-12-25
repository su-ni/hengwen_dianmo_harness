import type { ScreenCtx, ScreenDef } from '../../types'
import { el } from '../../dom'

/* explain · 讲题：explain_question 四段式讲解 + rate_explain 投票 + explorables 动手件（只显示真实匹配） */
type Any = any

interface ExplainState {
  guard?: 'base_error' | 'loading' | 'no_workspace'
  empty?: boolean
  reason?: string
  params: { source: string; ref: string; chosen: string; lesson_id?: string }
  doc: Any | null
  found: boolean
  artifact: Any | null
  artifactReason: string
  examNav?: { idx: number; total: number; items: Any[]; title?: string } | null
}

function abortedErr(): Any { return { kind: 'aborted', message: 'aborted' } }
function emptyParams(): { source: string; ref: string; chosen: string } { return { source: '', ref: '', chosen: '' } }

async function load(ctx: ScreenCtx): Promise<ExplainState> {
  const V = window.V16Data
  const g = V.requireWorkspace(ctx)
  if (g !== 'ok') {
    return { guard: g, params: emptyParams(), doc: null, found: false, artifact: null, artifactReason: '' }
  }
  const p: Record<string, string> = ctx.params || {}
  let source = p.source ? String(p.source) : ''
  let ref = p.ref ? String(p.ref) : (p.qno ? String(p.qno) : '')
  let chosen = p.chosen ? String(p.chosen) : ''
  let lessonId = p.lesson_id ? String(p.lesson_id) : ''
  if (!source || !ref) {
    try {
      const raw = sessionStorage.getItem('v16.explain.last')
      if (raw) {
        const last = JSON.parse(raw)
        if (!source && last && last.source) source = String(last.source)
        if (!ref && last && last.ref) ref = String(last.ref)
        if (!chosen && last && last.chosen) chosen = String(last.chosen)
        if (!lessonId && last && last.lesson_id) lessonId = String(last.lesson_id)
      }
    } catch (e) { /* noop */ }
  }
  const params = { source, ref, chosen, lesson_id: lessonId || undefined }
  if (!ref) {
    return {
      empty: true, reason: '还没有选要讲的题：回练习点一道题，或在课堂里点「这题为什么错」。',
      params, doc: null, found: false, artifact: null, artifactReason: '',
    }
  }

  const res = await ctx.api.tool<Any>('explain_question', {
    source: source || undefined, ref, qno: ref, chosen: chosen || undefined, save: true,
  }, { timeoutMs: 60000, signal: ctx.signal })
  if (ctx.signal.aborted) throw abortedErr()
  const doc: Any = res.data || null
  if (!doc) throw res.error || { kind: 'http', message: '讲题失败' }

  const src = String(doc.source || source || '')
  const rf = String(doc.ref != null ? doc.ref : ref)
  try {
    sessionStorage.setItem('v16.explain.last', JSON.stringify({ source: src, ref: rf, chosen, lesson_id: lessonId || undefined }))
  } catch (e) { /* noop */ }
  const found = doc.found !== false && res.ok !== false

  let artifact: Any | null = doc.artifact || null
  let artifactReason = ''
  if (found && !artifact) {
    const m = await ctx.api.get<Any>('/api/explorables/match', {
      query: { source: src, ref: rf, topic: doc.topic || undefined, subject: doc.subject || undefined, stem: doc.stem || undefined },
      signal: ctx.signal, cacheMs: 60000,
    })
    if (ctx.signal.aborted) throw abortedErr()
    if (m.ok && m.data && m.data.matched && m.data.artifact) artifact = m.data.artifact
    else artifactReason = (m.ok && m.data && m.data.reason) ? String(m.data.reason) : ''
  } else if (!found) {
    artifactReason = '这道题没讲成，先不匹配动手件'
  }

  /* 试卷成绩单的错题队列：讲题页可上一题/下一题轮流看所有错题解析 */
  let examNav: { idx: number; total: number; items: Any[]; title?: string } | null = null
  try {
    const rawQ = sessionStorage.getItem('v16.explain.queue')
    if (rawQ) {
      const q: Any = JSON.parse(rawQ)
      const items: Any[] = q && Array.isArray(q.items) ? q.items : []
      const idx = items.findIndex((x: Any) => x && (String(x.ref) === String(rf) || String(x.ref) === String(ref)))
      if (idx >= 0) examNav = { idx, total: items.length, items, title: String((q && q.paperName) || '') }
    }
  } catch (e) { /* noop */ }
  return { params: { source: src, ref: rf, chosen, lesson_id: lessonId || undefined }, doc, found, artifact, artifactReason, examNav }
}

function $<T extends Element = HTMLElement>(root: Element, sel: string): T | null {
  return root.querySelector(sel) as T | null
}
function setText(root: Element, sel: string, text: string | number): void {
  const n = $(root, sel)
  if (n) n.textContent = String(text)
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

function emptyBox(title: string, text: string, actions: Array<{ label: string; primary?: boolean; onClick: () => void }>): HTMLElement {
  const box = el('div', 'v16-empty ex-empty')
  const inn = el('div', 'v16-empty-in')
  inn.appendChild(el('div', 'v16-empty-title', title))
  if (text) inn.appendChild(el('p', 'v16-empty-text', text))
  const acts = el('div', 'v16-empty-acts')
  for (const a of actions) {
    const b = el('button', 'btn ' + (a.primary ? 'btn-primary' : 'btn-sec'), a.label) as HTMLButtonElement
    b.type = 'button'
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); a.onClick() })
    acts.appendChild(b)
  }
  inn.appendChild(acts)
  box.appendChild(inn)
  return box
}

function renderArtifact(root: HTMLElement, artifact: Any | null, reason: string): void {
  const title = $(root, '.ex-art-t')
  const newA = $<HTMLAnchorElement>(root, '.ex-art-new')
  const fit = $<HTMLElement>(root, '.artifact-fit')
  const iframe = fit ? fit.querySelector('iframe') : null
  const emptyEl = $<HTMLElement>(root, '.ex-art-empty')
  const grid = $<HTMLElement>(root, '.ex-grid')
  const url = artifact && artifact.artifact_url ? String(artifact.artifact_url) : ''
  /* 没有动手件时直接收起右栏，把左卡放宽放大；有匹配到的动手件才保留双栏 */
  if (grid) grid.classList.toggle('ex-no-art', !url)
  if (url) {
    const t = artifact.title ? '动手看 · ' + String(artifact.title) : '动手看'
    if (title) title.textContent = t
    if (newA) { newA.hidden = false; newA.style.display = ''; newA.href = url }
    if (iframe) {
      iframe.style.display = ''
      if (iframe.getAttribute('src') !== url) iframe.setAttribute('src', url)
      iframe.setAttribute('title', t)
    }
    if (emptyEl) { emptyEl.hidden = true; emptyEl.style.display = 'none'; emptyEl.replaceChildren() }
    if (fit) fit.style.display = ''
  } else {
    if (title) title.textContent = '动手看'
    if (newA) { newA.hidden = true; newA.style.display = 'none'; newA.setAttribute('href', '#') }
    if (iframe) { iframe.removeAttribute('src'); iframe.style.display = 'none'; iframe.setAttribute('title', '动手看') }
    if (emptyEl) {
      emptyEl.hidden = false
      emptyEl.style.display = ''
      emptyEl.replaceChildren(
        el('b', 'ex-art-empty-t', '这道题暂无动手件'),
        el('span', 'ex-art-empty-m', reason ? '原因：' + reason : '本机 explorables 里没有匹配这道题主题的交互件'),
      )
    }
    if (fit) fit.style.display = 'none'
  }
}

function clearQuestionExtras(root: HTMLElement): void {
  root.querySelectorAll('.ex-material, .ex-q-opts, .ex-trans').forEach((n) => n.remove())
  const tb = root.querySelector<HTMLButtonElement>('.ex-translate')
  if (tb) {
    tb.disabled = false
    tb.textContent = '翻译'
    tb.setAttribute('aria-expanded', 'false')
    tb.title = '免费翻译这道题的题干、材料和解析'
  }
}

/* ---------- 讲题翻译：免费接口（MyMemory），按 材料 / 题干 / 选项 / 解析 分块译 ---------- */
function collectExplainSections(root: HTMLElement): Array<{ key: string; label: string; text: string }> {
  const out: Array<{ key: string; label: string; text: string }> = []
  const qEl = root.querySelector<HTMLElement>('.ex-q')
  const material = qEl?.querySelector<HTMLElement>('.ex-material-body')?.textContent?.trim() || ''
  const stem = qEl?.querySelector<HTMLElement>('.ex-q-formula')?.textContent?.trim() || ''
  if (material) out.push({ key: 'material', label: '材料', text: material })
  if (stem && stem !== '—') out.push({ key: 'stem', label: '题干', text: stem })
  root.querySelectorAll<HTMLElement>('.ex-q-opt').forEach((cell, idx) => {
    const k = cell.querySelector('.ex-q-opt-k')?.textContent?.trim() || String.fromCharCode(65 + idx)
    const v = cell.querySelector('.ex-q-opt-v')?.textContent?.trim() || ''
    if (v) out.push({ key: 'opt-' + k, label: '选项 ' + k, text: v })
  })
  root.querySelectorAll<HTMLElement>('.ex-main .ex-sec').forEach((sec, idx) => {
    const title = sec.querySelector('.ex-sec-t')?.textContent?.trim() || ('解析 ' + (idx + 1))
    const lines: string[] = []
    sec.querySelectorAll<HTMLElement>('.ex-sec-b, .ex-fix').forEach((b) => {
      const t = b.textContent?.trim() || ''
      if (t) lines.push(t)
    })
    sec.querySelectorAll<HTMLElement>('.ex-quote > div').forEach((q) => {
      const t = q.textContent?.trim() || ''
      if (t) lines.push(t)
    })
    if (lines.length) out.push({ key: 'sec-' + idx, label: title, text: lines.join('\n') })
  })
  return out
}

function runExplainTranslate(root: HTMLElement, btn: HTMLButtonElement): void {
  const V = window.V16Data
  const old = root.querySelector<HTMLElement>('.ex-trans')
  if (old) {
    old.remove()
    btn.textContent = '翻译'
    btn.setAttribute('aria-expanded', 'false')
    return
  }
  const cjkRatio = (t: string): number => {
    const s = String(t || '').replace(/\s+/g, '')
    if (!s) return 0
    let n = 0
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i)
      if (c >= 0x4e00 && c <= 0x9fff) n++
    }
    return n / s.length
  }
  const allSections = collectExplainSections(root).filter((x) => x.text.trim())
  if (!allSections.length) { V.ui.toast('这道题没有可翻译的文字'); return }
  /* 讲题页翻译只译英文内容（题干/材料/选项/英文解析）；中文解析不反向译成英文，避免越译越乱 */
  const sections = allSections.filter((x) => cjkRatio(x.text) < 0.22)
  if (!sections.length) {
    V.ui.toast('这道题内容已是中文，不需要翻译；需要中译英可以直接问 AI')
    return
  }
  if (btn.disabled) return
  btn.disabled = true
  btn.textContent = '翻译中…'
  btn.setAttribute('aria-expanded', 'true')

  /* 最多 3 路并发：长材料单独一块，其余小块并行；失败的单块保留原文并标注 */
  const results: Array<{ key: string; label: string; original: string; translated: string; ok: boolean }> = new Array(sections.length)
  let cursor = 0
  const worker = (): Promise<void> => {
    const i = cursor++
    if (i >= sections.length) return Promise.resolve()
    const sec = sections[i]
    return Promise.resolve(V.ui.translate(sec.text)).then((res) => {
      results[i] = {
        key: sec.key, label: sec.label, original: sec.text,
        translated: res && res.ok && res.translation ? String(res.translation) : sec.text,
        ok: !!(res && res.ok && res.translation),
      }
    }).catch(() => {
      results[i] = { key: sec.key, label: sec.label, original: sec.text, translated: sec.text, ok: false }
    }).then(worker)
  }
  Promise.all([worker(), worker(), worker()]).then(() => {
    if (!btn.isConnected) return
    btn.disabled = false
    btn.textContent = '收起译文'
    const anyOk = results.some((r) => r && r.ok)
    if (!anyOk) {
      btn.textContent = '翻译'
      btn.setAttribute('aria-expanded', 'false')
      V.ui.toast('翻译失败：免费翻译服务暂时不可用，请稍后再试')
      return
    }
    const qEl = root.querySelector<HTMLElement>('.ex-q')
    if (!qEl || !qEl.parentNode) return
    root.querySelectorAll('.ex-trans').forEach((n) => n.remove())
    const panel = el('div', 'ex-trans')
    panel.setAttribute('aria-live', 'polite')
    const head = el('div', 'ex-trans-head')
    head.appendChild(el('b', 'ex-trans-title', '翻译'))
    head.appendChild(el('span', 'ex-trans-meta', '免费机器翻译 · 按材料 / 题干 / 选项 / 解析分块'))
    const close = el('button', 'ex-trans-close', '收起') as HTMLButtonElement
    close.type = 'button'
    close.addEventListener('click', () => {
      panel.remove()
      btn.textContent = '翻译'
      btn.setAttribute('aria-expanded', 'false')
    })
    head.appendChild(close)
    panel.appendChild(head)
    const bodyWrap = el('div', 'ex-trans-body')
    results.forEach((r) => {
      if (!r) return
      const sec = el('div', 'ex-trans-sec' + (r.ok ? '' : ' is-fail'))
      const k = el('div', 'ex-trans-k')
      k.appendChild(el('span', 'ex-trans-k-t', r.label + ' 译文'))
      if (!r.ok) k.appendChild(el('span', 'ex-trans-k-warn', '翻译失败，暂显示原文'))
      sec.appendChild(k)
      const b = el('div', 'ex-trans-sec-b v16-md')
      if (V.ui && V.ui.renderMd) V.ui.renderMd(b, r.translated)
      else b.textContent = r.translated
      sec.appendChild(b)
      bodyWrap.appendChild(sec)
    })
    panel.appendChild(bodyWrap)
    qEl.parentNode.insertBefore(panel, qEl.nextSibling)
  }).catch(() => {
    if (!btn.isConnected) return
    btn.disabled = false
    btn.textContent = '翻译'
    btn.setAttribute('aria-expanded', 'false')
    V.ui.toast('翻译失败：请稍后再试')
  })
}

function ensureTranslateButton(root: HTMLElement): HTMLButtonElement | null {
  const top = root.querySelector<HTMLElement>('.ex-top')
  if (!top) return null
  let btn = top.querySelector<HTMLButtonElement>('.ex-translate')
  if (!btn) {
    btn = el('button', 'btn btn-sec ex-translate', '翻译') as HTMLButtonElement
    btn.type = 'button'
    btn.title = '免费翻译这道题的题干、材料和解析'
    btn.setAttribute('aria-expanded', 'false')
    btn.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopPropagation()
      runExplainTranslate(root, btn!)
    })
    const ask = top.querySelector('.ex-ask')
    if (ask) top.insertBefore(btn, ask)
    else top.appendChild(btn)
  }
  return btn
}

/* 题面：完整材料 + 完整选项（选项带「你选的 / 正确答案」标记），不再只给解析 */
function renderQuestionExtras(
  root: HTMLElement,
  material: string,
  materialLabel: string,
  opts: Any,
  ans: string,
  chosen: string,
): void {
  clearQuestionExtras(root)
  const qEl = $(root, '.ex-q')
  const formula = $<HTMLElement>(root, '.ex-q-formula')
  const resEl = $(root, '.ex-q-res')
  if (!qEl) return
  if (material) {
    const box = el('div', 'ex-material')
    const head = el('div', 'ex-material-head')
    head.append(el('span', 'ex-material-tag', materialLabel || '题目材料'), el('span', 'ex-material-hint', '完整原文'))
    box.append(head, el('div', 'ex-material-body', material))
    if (formula) qEl.insertBefore(box, formula)
    else qEl.appendChild(box)
  }
  const keys = opts && typeof opts === 'object' ? Object.keys(opts).sort() : []
  if (keys.length && resEl) {
    const grid = el('div', 'ex-q-opts')
    grid.setAttribute('role', 'group')
    grid.setAttribute('aria-label', '选项')
    for (const k of keys) {
      const isAns = !!ans && k === ans
      const isChosen = !!chosen && k === chosen
      const cell = el('div', 'ex-q-opt' + (isAns ? ' is-ans' : '') + (isChosen && !isAns ? ' is-bad' : '') + (isChosen && isAns ? ' is-right' : ''))
      cell.appendChild(el('span', 'ex-q-opt-k', k))
      cell.appendChild(el('span', 'ex-q-opt-v', String(opts[k] == null ? '' : opts[k])))
      if (isAns) cell.appendChild(el('span', 'ex-q-opt-s ok', isChosen ? '你选的 · 正确' : '正确答案'))
      else if (isChosen) cell.appendChild(el('span', 'ex-q-opt-s bad', '你选的'))
      grid.appendChild(cell)
    }
    resEl.parentNode?.insertBefore(grid, resEl.nextSibling)
  }
}

function setFbDisabled(root: HTMLElement, disabled: boolean): void {
  const btns = Array.from(root.querySelectorAll<HTMLButtonElement>('.ex-fb .btn'))
  btns.forEach((b) => {
    b.disabled = disabled
    b.setAttribute('aria-pressed', 'false')
    b.classList.remove('on')
    b.style.background = ''
    b.style.color = ''
    if (disabled) b.title = '这道题没讲成，暂时不能投票'
    else b.removeAttribute('title')
  })
}

function optLabel(opts: Any, key: string): string {
  if (!opts || !key) return ''
  const t = opts[key]
  return t != null ? String(t) : ''
}

/* 真题卷的 ref 形如 paper:<id>|<题号>；题号只取最后一段，避免把整串卷 id 顶到题头 */
function refNoLabel(ref: string): string {
  const parts = String(ref || '').split('|')
  return parts[parts.length - 1] || String(ref || '')
}

function apply(ctx: ScreenCtx, s: ExplainState): 'ok' | 'empty' | 'error' {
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

  const main = $<HTMLElement>(root, '.ex-main')
  /* 成绩单错题队列导航：顶部显示「错题解析 i / N」+ 上一题/下一题 */
  const exTop = $<HTMLElement>(root, '.ex-top')
  if (exTop) {
    exTop.querySelectorAll('.ex-exam-nav').forEach((n) => n.remove())
    const qnav = s.examNav || null
    if (qnav && qnav.total > 1) {
      const box = el('div', 'ex-exam-nav')
      box.appendChild(el('span', 'ex-exam-pos', '错题解析 ' + (qnav.idx + 1) + ' / ' + qnav.total))
      const jump = (k: number): void => {
        const it = qnav.items[k]
        if (!it) return
        try {
          V.go('explain.html', { source: 'exam_papers', ref: String(it.ref), chosen: String(it.chosen || ''), from: 'exam' })
        } catch (e) { /* noop */ }
      }
      const prev = el('button', 'btn btn-sec ex-exam-prev', '上一题') as HTMLButtonElement
      prev.type = 'button'
      prev.disabled = qnav.idx <= 0
      prev.addEventListener('click', () => { if (qnav.idx > 0) jump(qnav.idx - 1) })
      const next = el('button', 'btn btn-primary ex-exam-next', '下一题') as HTMLButtonElement
      next.type = 'button'
      next.disabled = qnav.idx >= qnav.total - 1
      next.addEventListener('click', () => { if (qnav.idx < qnav.total - 1) jump(qnav.idx + 1) })
      box.append(prev, next)
      exTop.insertBefore(box, exTop.firstChild)
    }
  }
  const topBack = $<HTMLAnchorElement>(root, '.ex-top a.btn:not(.ex-ask)')
  if (topBack) {
    topBack.href = 'practice.html'
    topBack.setAttribute('data-v16-go', 'practice.html')
  }
  const transBtn = ensureTranslateButton(root)
  let askA = $<HTMLAnchorElement>(root, '.ex-top .ex-ask')
  if (!askA) {
    const topBox = $<HTMLElement>(root, '.ex-top')
    if (topBox) {
      askA = el('a', 'btn btn-primary ex-ask') as HTMLAnchorElement
      askA.appendChild(document.createTextNode('问 AI 这题'))
      topBox.appendChild(askA)
    }
  }
  if (askA) {
    askA.href = 'askpractice.html'
    askA.removeAttribute('data-v16-go')
    askA.setAttribute('data-v16-disabled', '1')
  }
  const fbBack = $<HTMLAnchorElement>(root, '.ex-fb-back')
  if (fbBack) {
    if (s.params.lesson_id) {
      fbBack.href = 'classroom.html'
      fbBack.setAttribute('data-v16-go', 'classroom.html')
      fbBack.setAttribute('data-lesson-id', s.params.lesson_id)
    } else {
      fbBack.href = 'classroom.html'
      fbBack.removeAttribute('data-v16-go')
    }
    const backSpan = fbBack.querySelector('span')
    if (backSpan) backSpan.textContent = s.params.lesson_id ? '回课堂' : '回课堂'
  }

  /* ---------- 无题目上下文 ---------- */
  if (s.empty) {
    clearQuestionExtras(root)
    if (transBtn) { transBtn.hidden = true; transBtn.style.display = 'none' }
    if (main) {
      main.replaceChildren(emptyBox('还没有选要讲的题', s.reason || '', [
        { label: '去练习选一道题', primary: true, onClick: () => V.go('practice.html') },
        { label: '回课堂', onClick: () => V.go('classroom.html') },
      ]))
    }
    setText(root, '.ex-q-meta', '讲题')
    setText(root, '.ex-q-formula', '—')
    const resEl = $(root, '.ex-q-res')
    if (resEl) resEl.replaceChildren()
    renderArtifact(root, null, s.reason || '')
    setFbDisabled(root, true)
    return 'empty'
  }

  const doc: Any = s.doc || {}
  const params = s.params
  if (transBtn) { transBtn.hidden = false; transBtn.style.display = '' }
  const opts: Any = doc.opts && typeof doc.opts === 'object' ? doc.opts : {}
  const ans = doc.ans != null ? String(doc.ans) : ''
  const chosen = params.chosen || (doc.chosen != null ? String(doc.chosen) : '')

  /* ---------- 找不到可讲的依据 ---------- */
  if (!s.found) {
    clearQuestionExtras(root)
    if (transBtn) { transBtn.hidden = true; transBtn.style.display = 'none' }
    setText(root, '.ex-q-meta', '第 ' + refNoLabel(params.ref) + ' 题')
    setText(root, '.ex-q-formula', doc.stem || '这道题讲不了')
    const resEl = $(root, '.ex-q-res')
    if (resEl) resEl.replaceChildren()
    if (main) {
      main.querySelectorAll('.ex-sec').forEach((n) => n.remove())
      const sec = el('section', 'ex-sec')
      const head = el('div', 'ex-sec-h')
      head.append(el('span', 'ex-num', '01'), el('h2', 'ex-sec-t', '讲不了'))
      sec.appendChild(head)
      sec.appendChild(el('div', 'ex-sec-b', String(doc.verdict_note || doc.reason || s.reason || '这道题在现有题源里找不到可讲的依据。')))
      const gaps: Any[] = Array.isArray(doc.gaps) ? doc.gaps : []
      if (gaps.length) {
        const q = el('div', 'ex-quote')
        gaps.slice(0, 3).forEach((g) => q.appendChild(el('div', '', String(g))))
        sec.appendChild(q)
      }
      main.appendChild(sec)
      const sec2 = el('section', 'ex-sec')
      const head2 = el('div', 'ex-sec-h')
      head2.append(el('span', 'ex-num', '02'), el('h2', 'ex-sec-t', '下一步'))
      sec2.appendChild(head2)
      sec2.appendChild(el('div', 'ex-sec-b', '回练习页换一道题；如果题源里确实有这道题，可以在课程库里确认对应题源是否已导入。'))
      main.appendChild(sec2)
    }
    renderArtifact(root, null, s.artifactReason)
    setFbDisabled(root, true)
    return 'empty'
  }

  /* ---------- 题面摘要 ---------- */
  const ref = params.ref
  const metaParts = ['第 ' + refNoLabel(ref) + ' 题']
  if (doc.topic) metaParts.push(String(doc.topic))
  else if (Object.keys(opts).length) metaParts.push('选择题')
  const metaEl = $(root, '.ex-q-meta')
  if (metaEl) {
    const metaNodes: Array<Node> = [document.createTextNode(metaParts.join(' · '))]
    if (doc.stem || Object.keys(opts).length) {
      const modelName = String(doc.model || '')
      const aiUsed = !!modelName && modelName !== 'local-evidence'
      const mp: Any = doc.model_pass && typeof doc.model_pass === 'object' ? doc.model_pass : null
      const badge = el('span', 'ex-ai-badge' + (aiUsed ? ' is-ai' : ''))
      if (aiUsed) {
        badge.textContent = 'AI 讲解 · ' + modelName + (mp && mp.ok ? (mp.insufficient ? ' · 依据不足' : ' · 引文已复核') : '') + (doc.saved ? (doc.cached ? ' · 已读存档' : ' · 已存本机') : '')
        badge.title = '判断/纠错由模型基于本机依据生成；引文逐字回查原文' + (mp && mp.quotes != null ? '（命中 ' + mp.quotes + ' 句）' : '') + (doc.saved_ts ? '；存档时间 ' + doc.saved_ts : '')
      } else {
        badge.textContent = '本机依据讲解 · 模型未参与'
        badge.title = mp && mp.reason ? String(mp.reason) : '当前只由本机证据整理，未调用模型'
      }
      metaNodes.push(badge)
    }
    metaEl.replaceChildren(...metaNodes)
  }
  const formula = $(root, '.ex-q-formula')
  if (formula) {
    formula.textContent = doc.stem || '（题干为空）'
    formula.title = String(doc.stem || '')
  }
  const resEl = $(root, '.ex-q-res')
  if (resEl) {
    const spans: HTMLElement[] = []
    if (chosen) {
      const ct = optLabel(opts, chosen)
      spans.push(el('span', 'bad', '你选 ' + chosen + (ct ? '（' + ct + '）' : '')))
    }
    if (ans) {
      const at = optLabel(opts, ans) || (doc.ans_text ? String(doc.ans_text) : '')
      spans.push(el('span', 'ok', '正确答案 ' + ans + (at ? '（' + at + '）' : '')))
    } else if (doc.verdict) {
      spans.push(el('span', '', String(doc.verdict)))
    }
    resEl.replaceChildren(...spans)
  }
  renderQuestionExtras(
    root,
    typeof doc.material === 'string' ? doc.material.trim() : '',
    String(doc.material_label || '题目材料'),
    opts, ans, chosen,
  )
  if (askA) {
    askA.href = 'askpractice.html'
    askA.setAttribute('data-v16-go', 'askpractice.html')
    askA.removeAttribute('data-v16-disabled')
    const qsrc = params.source || doc.source || ''
    if (qsrc) askA.setAttribute('data-source', String(qsrc))
    askA.setAttribute('data-ref', String(params.ref || ''))
    if (chosen) askA.setAttribute('data-chosen', String(chosen))
    if (doc.subject) askA.setAttribute('data-subject', String(doc.subject))
    if (params.lesson_id) askA.setAttribute('data-lesson-id', String(params.lesson_id))
    askA.title = '带着这道题的题面/选项/解析继续和 AI 对话'
  }

  /* ---------- 01–05 段落 ---------- */
  if (main) {
    main.querySelectorAll('.ex-sec').forEach((n) => n.remove())
    const rawParts: Any[] = Array.isArray(doc.parts) ? doc.parts : []
    const order: Record<string, number> = { locate: 0, basis: 1, context: 2, judge: 3, fix: 4 }
    const materialAll = typeof doc.material === 'string' ? doc.material : ''
    const normTxt = (x: Any): string => String(x || '').replace(/\s+/g, '')
    const matN = normTxt(materialAll)
    const parts = rawParts.slice().sort((a, b) => {
      const ka = String((a && a.key) || '')
      const kb = String((b && b.key) || '')
      return (order[ka] ?? 9) - (order[kb] ?? 9)
    })
    let seq = 1
    for (const part of parts) {
      if (!part) continue
      const key = String(part.key || '')
      let lines: Any[] = Array.isArray(part.lines) ? part.lines.slice() : []
      /* 完整材料已经在题面里展示，参考段里截出来的同一段原文不再重复占一屏 */
      if (key === 'context' && matN) {
        lines = lines.filter((ln) => {
          const t = normTxt(ln && ln.text != null ? ln.text : ln)
          if (!t) return false
          if (t.length >= 24 && matN.indexOf(t.slice(0, Math.min(t.length, 160))) >= 0) return false
          return true
        })
        if (!lines.length) continue
      }
      const sec = el('section', 'ex-sec ex-sec-' + key)
      const head = el('div', 'ex-sec-h')
      head.append(el('span', 'ex-num', (seq < 10 ? '0' : '') + seq), el('h2', 'ex-sec-t', String(part.title || key || '讲解')))
      sec.appendChild(head)
      seq += 1

      if (part.text) {
        const body = el('div', 'ex-sec-b' + (key === 'fix' ? ' ex-fix' : ''))
        if (V.ui && V.ui.renderMd) V.ui.renderMd(body, String(part.text))
        else body.textContent = String(part.text)
        sec.appendChild(body)
      }

      if (key === 'basis' || key === 'context') {
        if (lines.length) {
          const quote = el('div', 'ex-quote')
          lines.slice(0, 8).forEach((ln) => quote.appendChild(el('div', '', String((ln && ln.text) || ln || ''))))
          sec.appendChild(quote)
        }
        if (key === 'basis' && lines.length) {
          const srcRow = el('div', 'ex-src')
          srcRow.appendChild(el('span', 'ex-src-l', '出处'))
          const seen: Record<string, boolean> = {}
          let count = 0
          for (const ln of lines) {
            if (!ln || count >= 3) continue
            const where = String(ln.where || ln.role || '')
            const rtype = String(ln.ref_type || '')
            const label = where || (rtype + (ln.source || ''))
            if (!label) continue
            const dkey = label + '|' + rtype + '|' + String(ln.ref || '')
            if (seen[dkey]) continue
            seen[dkey] = true
            /* 出处标签不截断：长标签交给卡片折行，title 再保留全文兜底 */
            const short = label
            let pill: HTMLElement
            if (rtype === 'exam_question') {
              const a = el('a', 'ex-src-pill', short) as HTMLAnchorElement
              a.href = 'exam.html'
              a.setAttribute('data-v16-go', 'exam.html')
              a.title = label
              pill = a
            } else if (rtype === 'question') {
              const a = el('a', 'ex-src-pill', short) as HTMLAnchorElement
              a.href = 'practice.html'
              a.setAttribute('data-v16-go', 'practice.html')
              a.title = label
              pill = a
            } else {
              pill = el('span', 'ex-src-pill', short)
              pill.title = label
            }
            srcRow.appendChild(pill)
            count += 1
          }
          if (count) sec.appendChild(srcRow)
        }
      }
      main.appendChild(sec)
    }
    if (!parts.length) {
      const sec = el('section', 'ex-sec ex-sec-locate')
      const head = el('div', 'ex-sec-h')
      head.append(el('span', 'ex-num', '01'), el('h2', 'ex-sec-t', '讲解'))
      sec.appendChild(head)
      sec.appendChild(el('div', 'ex-sec-b', '这份讲解没有段落内容。'))
      main.appendChild(sec)
    }
  }

  /* ---------- 反馈按钮可用 + 票数占位 ---------- */
  setFbDisabled(root, false)
  const fb = $<HTMLElement>(root, '.ex-fb')
  if (fb && !fb.querySelector('.ex-fb-votes')) {
    const votes = el('span', 'ex-fb-votes')
    votes.setAttribute('aria-live', 'polite')
    fb.appendChild(votes)
  }
  const votesEl = $(root, '.ex-fb-votes')
  if (votesEl) votesEl.textContent = ''

  /* ---------- 动手看 ---------- */
  renderArtifact(root, s.artifact, s.artifactReason)

  return 'ok'
}

const def: ScreenDef<ExplainState> = {
  file: 'explain.html',
  implemented: true,
  load,
  apply,
}
export default def
