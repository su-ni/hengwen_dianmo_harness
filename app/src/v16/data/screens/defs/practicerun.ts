import type { ScreenCtx, ScreenDef } from '../../types'
import { el } from '../../dom'

/* practicerun · 练习做题：题目来自 practice 写入的 sessionStorage 队列或真实 make_quiz；判分/打标交互在 interactive/practicerun.js */
type Any = any

interface RunItem { no: any; stem: string; opts: Any; material?: string; part: Any; topic: Any }

interface PracticerunState {
  guard?: 'base_error' | 'loading' | 'no_workspace'
  empty?: boolean
  note?: string
  source: string
  sourceName: string
  subject: string
  title: string
  part: string
  items: RunItem[]
}

function abortedErr(): Any { return { kind: 'aborted', message: 'aborted' } }
function emptyState(guard?: 'base_error' | 'loading' | 'no_workspace'): PracticerunState {
  return { guard, source: '', sourceName: '', subject: '', title: '', part: '', items: [] }
}

function kindLabel(opts: Any): string {
  return opts && typeof opts === 'object' && Object.keys(opts).length ? '单项选择' : '填空/解答'
}

function readQueue(): Any | null {
  try {
    const raw = sessionStorage.getItem('v16.practice.queue')
    if (!raw) return null
    const q = JSON.parse(raw)
    if (q && Array.isArray(q.items) && q.items.length) return q
  } catch (e) { /* noop */ }
  return null
}

async function load(ctx: ScreenCtx): Promise<PracticerunState> {
  const V = window.V16Data
  const g = V.requireWorkspace(ctx)
  if (g !== 'ok') return emptyState(g)
  const p: Record<string, string> = ctx.params || {}
  const wantSource = p.source ? String(p.source) : ''
  const wantPart = p.part ? String(p.part) : ''
  const q = readQueue()
  const useQueue = !!(q && (!wantSource || String(q.source || '') === wantSource))

  let items: RunItem[] = []
  let source = wantSource
  let sourceName = ''
  let subject = p.subject ? String(p.subject) : ''
  let title = ''
  let part = wantPart
  let note = ''

  if (useQueue && q) {
    source = String(q.source || wantSource || '')
    sourceName = String(q.source_name || '')
    subject = String(q.subject || subject || '')
    title = String(q.title || '')
    part = String(q.part || part || '')
    items = q.items.map((x: Any) => ({
      no: x.no != null ? x.no : x.ref,
      stem: String(x.stem || ''),
      opts: x.opts && typeof x.opts === 'object' ? x.opts : {},
      material: String(x.material || ''),
      part: x.part != null ? x.part : null,
      topic: x.topic != null ? x.topic : null,
    }))
  } else {
    const args: Any = {}
    if (source) args.source = source
    if (part) args.part = part
    const n = p.n ? Number(p.n) : 0
    args.n = Number.isFinite(n) && n > 0 ? Math.min(n, 20) : 10
    if (p.offset) args.offset = Number(p.offset) || 0
    const res = await ctx.api.tool<Any>('make_quiz', args, { timeoutMs: 60000, signal: ctx.signal })
    if (ctx.signal.aborted) throw abortedErr()
    if (!res.ok) {
      const err: Any = res.error
      if (err && err.kind && err.kind !== 'business') throw err
      const d = res.data || {}
      const st = emptyState()
      st.note = String(d.error || d.note || d.say || (err && err.message) || '没有取到题目')
      return st
    }
    const d = res.data || {}
    source = String(d.source || source || '')
    part = String(d.part || part || '')
    subject = String(d.subject || subject || '')
    sourceName = String(d.source_name || source || '')
    title = String(d.title || '')
    items = (Array.isArray(d.questions) ? d.questions : []).map((x: Any) => ({
      no: x.no != null ? x.no : x.ref,
      stem: String(x.stem || ''),
      opts: x.opts && typeof x.opts === 'object' ? x.opts : {},
      material: String(x.material || ''),
      part: x.part != null ? x.part : null,
      topic: x.topic != null ? x.topic : null,
    }))
  }

  if (!items.length) {
    const st = emptyState()
    st.note = note || '还没有取到题目'
    return st
  }
  return { source, sourceName, subject, title: title || '练习做题', part, items }
}

function $<T extends Element = HTMLElement>(root: Element, sel: string): T | null { return root.querySelector(sel) as T | null }
function setText(root: Element, sel: string, text: string | number): void { const n = $(root, sel); if (n) n.textContent = String(text) }
function hideBody(root: HTMLElement): void {
  for (const child of Array.from(root.children)) {
    if (child.classList.contains('page-head') || child.classList.contains('v16-empty') || child.classList.contains('v16-data-error')) continue
    ;(child as HTMLElement).style.display = 'none'
  }
}

const DASH = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/></svg>'

function apply(ctx: ScreenCtx, s: PracticerunState): 'ok' | 'empty' | 'error' {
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
  const items = s.items || []
  setText(root, '.prr-title', s.title || '练习做题')
  const q = items[0] || null
  const opts: Any = q ? (q.opts || {}) : {}
  setText(root, '.prr-progress', items.length ? '第 1 / ' + items.length + ' 题' : '第 0 / 0 题')
  setText(root, '#prr-tag', q ? '第 ' + q.no + ' 题 · ' + kindLabel(opts) : '题目')
  setText(root, '#prr-src', s.sourceName || s.source || '')
  setText(root, '#prr-stem', q ? (q.stem || '（题干为空）') : '还没有取到题目，回练习选一组')
  const matEl = $<HTMLElement>(root, '#prr-material')
  const matBody = $<HTMLElement>(root, '#prr-material-body')
  if (matEl && matBody) {
    const mt = q && q.material ? String(q.material) : ''
    matBody.textContent = mt
    matEl.hidden = !mt
  }
  const card = $<HTMLElement>(root, '#prr-card')
  if (card) card.classList.toggle('has-material', !!(q && q.material))
  if (card) card.setAttribute('aria-label', q ? '第 ' + q.no + ' 题 · ' + kindLabel(opts) : '还没有题目')

  const box = $<HTMLElement>(root, '#prr-opts')
  if (box) {
    const nodes: HTMLElement[] = []
    if (!q) {
      const b = el('button', 'prr-opt') as HTMLButtonElement
      b.type = 'button'
      b.disabled = true
      b.append(el('span', 'prr-opt-k', '—'), el('span', 'prr-opt-v', '还没有题目'))
      nodes.push(b)
    } else if (Object.keys(opts).length) {
      Object.keys(opts).sort().forEach((k) => {
        const b = el('button', 'prr-opt') as HTMLButtonElement
        b.type = 'button'
        b.setAttribute('data-k', k)
        b.append(el('span', 'prr-opt-k', k), el('span', 'prr-opt-v', String(opts[k])))
        nodes.push(b)
      })
    } else {
      const inp = document.createElement('input')
      inp.className = 'prr-input'
      inp.type = 'text'
      inp.setAttribute('placeholder', '这道题没有选项：填答案后回车 / 点提交')
      inp.setAttribute('aria-label', '填写答案')
      nodes.push(inp)
      const b = el('button', 'prr-opt prr-submit') as HTMLButtonElement
      b.type = 'button'
      b.setAttribute('data-v16-submit', '1')
      b.append(el('span', 'prr-opt-k', '提交'), el('span', 'prr-opt-v', '你的答案'))
      nodes.push(b)
    }
    box.replaceChildren(...nodes)
  }

  const verdict = $<HTMLElement>(root, '#prr-verdict')
  if (verdict) {
    verdict.className = 'prr-verdict'
    const vico = $<HTMLElement>(root, '#prr-vico')
    if (vico) vico.innerHTML = DASH
    setText(root, '#prr-vtext', q ? '未作答' : '还没有题目')
    setText(root, '#prr-vsub', q ? kindLabel(opts) : (s.note || '回练习选一组'))
  }
  const causes = $<HTMLElement>(root, '#prr-causes')
  if (causes) causes.hidden = true

  const explainA = $<HTMLAnchorElement>(root, '.prr-explain')
  if (explainA) {
    explainA.href = 'explain.html'
    if (q && s.source) {
      explainA.setAttribute('data-v16-go', 'explain.html')
      explainA.setAttribute('data-source', s.source)
      explainA.setAttribute('data-ref', String(q.no))
      if (s.subject) explainA.setAttribute('data-subject', s.subject)
    } else {
      explainA.removeAttribute('data-v16-go')
      explainA.setAttribute('data-v16-disabled', '1')
    }
  }
  const askA = $<HTMLAnchorElement>(root, '.prr-ask')
  if (askA) {
    askA.href = 'askpractice.html'
    askA.setAttribute('data-v16-ask', '1')
  }
  const exitA = $<HTMLAnchorElement>(root, '.prr-exit')
  if (exitA) {
    exitA.href = 'practice.html'
    exitA.setAttribute('data-v16-go', 'practice.html')
    if (s.subject) exitA.setAttribute('data-subject', s.subject)
  }

  /* 底部进度条：每题一格（真实题数） */
  const track = $<HTMLElement>(root, '#prr-track')
  if (track) {
    const n = Math.max(1, items.length)
    const cells: HTMLElement[] = []
    for (let i = 0; i < n; i++) cells.push(el('i', i === 0 ? 'cur' : ''))
    track.replaceChildren(...cells)
  }
  const prev = $<HTMLButtonElement>(root, '#prr-prev')
  const next = $<HTMLButtonElement>(root, '#prr-next')
  if (prev) prev.disabled = true
  if (next) {
    next.disabled = items.length === 0
    const sp = next.querySelector('span')
    if (sp) sp.textContent = items.length <= 1 ? '查看结果' : '下一题'
  }

  return items.length ? 'ok' : 'empty'
}

const def: ScreenDef<PracticerunState> = {
  file: 'practicerun.html',
  implemented: true,
  load,
  apply,
}
export default def
