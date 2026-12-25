/* ============================================================================
   v16 · 安全 Markdown 富文本渲染器
   ----------------------------------------------------------------------------
   所有 AI 回复统一走这里：标题、粗体/斜体、行内代码、代码块、引用、列表、
   表格、链接、分割线、数学公式（$...$ / $$...$$ / \(...\) / \[...\]）。
   安全约定：只创建 DOM 节点 + textContent，不把模型文本拼进 innerHTML；
   链接只允许 http/https。零第三方依赖（不增加打包体积）。
   ============================================================================ */

const GREEK: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ',
  nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ',
  phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
  Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
}
const SYMBOLS: Record<string, string> = {
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥',
  ne: '≠', neq: '≠', approx: '≈', equiv: '≡', sim: '∼', propto: '∝',
  infty: '∞', partial: '∂', nabla: '∇', int: '∫', iint: '∬', iiint: '∭', oint: '∮',
  sum: '∑', prod: '∏', lim: 'lim', to: '→', rightarrow: '→', leftarrow: '←',
  Rightarrow: '⇒', Leftarrow: '⇐', leftrightarrow: '↔', Leftrightarrow: '⇔',
  in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', cup: '∪', cap: '∩', emptyset: '∅',
  forall: '∀', exists: '∃', angle: '∠', perp: '⊥', parallel: '∥', degree: '°',
  ldots: '…', cdots: '⋯', dots: '…', quad: ' ', qquad: '  ', ',': ' ', ';': ' ', ':': ' ', '!': '',
  sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot', sec: 'sec', csc: 'csc',
  ln: 'ln', log: 'log', lg: 'lg', exp: 'exp', max: 'max', min: 'min', det: 'det',
  left: '', right: '', big: '', Big: '', bigg: '', Bigg: '',
  text: '', mathrm: '', mathbf: '', operatorname: '',
}

function mk(tag: string, cls?: string, text?: string): HTMLElement {
  const n = document.createElement(tag)
  if (cls) n.className = cls
  if (text !== undefined) n.textContent = text
  return n
}

function readBrace(s: string, i: number): { inner: string; next: number } {
  if (s[i] !== '{') return { inner: '', next: i }
  let depth = 0
  for (let k = i; k < s.length; k++) {
    if (s[k] === '{') depth++
    else if (s[k] === '}') {
      depth--
      if (depth === 0) return { inner: s.slice(i + 1, k), next: k + 1 }
    }
  }
  return { inner: s.slice(i + 1), next: s.length }
}

/* 轻量公式排版：常见 LaTeX 命令 → 可读的富文本节点（不引 MathJax/KaTeX） */
function renderMathInto(parent: HTMLElement, tex: string, depth = 0): void {
  const s = String(tex || '')
  let i = 0
  let buf = ''
  const flush = (): void => {
    if (!buf) return
    parent.appendChild(document.createTextNode(buf))
    buf = ''
  }
  while (i < s.length) {
    const ch = s[i]
    if (ch === '\\') {
      const m = /^\\([A-Za-z]+|[,;:!])/.exec(s.slice(i))
      if (m) {
        const name = m[1]
        i += m[0].length
        if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
          flush()
          let num = ''
          let den = ''
          if (s[i] === '{') { const a = readBrace(s, i); num = a.inner; i = a.next }
          else if (i < s.length) { num = s[i]; i++ }
          if (s[i] === '{') { const b = readBrace(s, i); den = b.inner; i = b.next }
          else if (i < s.length) { den = s[i]; i++ }
          if (depth < 8) {
            const frac = mk('span', 'md-frac')
            const n = mk('span', 'md-frac-n')
            const d = mk('span', 'md-frac-d')
            renderMathInto(n, num, depth + 1)
            renderMathInto(d, den, depth + 1)
            frac.append(n, d)
            parent.appendChild(frac)
          } else {
            buf += '(' + num + ')/(' + den + ')'
          }
          continue
        }
        if (name === 'sqrt') {
          flush()
          let inner = ''
          if (s[i] === '[') {
            const end = s.indexOf(']', i)
            if (end > 0) i = end + 1
          }
          if (s[i] === '{') { const a = readBrace(s, i); inner = a.inner; i = a.next }
          else if (i < s.length) { inner = s[i]; i++ }
          const root = mk('span', 'md-sqrt')
          root.appendChild(document.createTextNode('√'))
          const body = mk('span', 'md-sqrt-b')
          if (depth < 8) renderMathInto(body, inner, depth + 1)
          else body.textContent = inner
          root.appendChild(body)
          parent.appendChild(root)
          continue
        }
        if (name === 'text' || name === 'mathrm' || name === 'mathbf' || name === 'operatorname') {
          if (s[i] === '{') {
            const a = readBrace(s, i)
            i = a.next
            buf += a.inner
          }
          continue
        }
        if (name in GREEK) { buf += GREEK[name]; continue }
        if (name in SYMBOLS) { buf += SYMBOLS[name]; continue }
        buf += name
        continue
      }
      // 未知转义：保留后一个字符
      if (i + 1 < s.length) { buf += s[i + 1]; i += 2; continue }
      i++
      continue
    }
    if (ch === '^' || ch === '_') {
      const tag = ch === '^' ? 'sup' : 'sub'
      i++
      let inner = ''
      if (s[i] === '{') { const a = readBrace(s, i); inner = a.inner; i = a.next }
      else if (i < s.length) { inner = s[i]; i++ }
      flush()
      const node = mk(tag, 'md-' + tag)
      if (depth < 8) renderMathInto(node, inner, depth + 1)
      else node.textContent = inner
      parent.appendChild(node)
      continue
    }
    buf += ch
    i++
  }
  flush()
}

function mathNode(tex: string, display: boolean): HTMLElement {
  const box = mk(display ? 'div' : 'span', display ? 'md-math md-math-block' : 'md-math md-math-inline')
  renderMathInto(box, tex.trim())
  return box
}

/* 行内解析：**粗体**、*斜体*、`代码`、~~删除线~~、[链接](url)、$公式$ */
function renderInline(parent: HTMLElement, text: string): void {
  const s = String(text || '')
  let i = 0
  let buf = ''
  const flush = (): void => {
    if (buf) { parent.appendChild(document.createTextNode(buf)); buf = '' }
  }
  const appendNode = (n: Node): void => { flush(); parent.appendChild(n) }
  while (i < s.length) {
    const ch = s[i]
    if (ch === '\\' && i + 1 < s.length) {
      const nx = s[i + 1]
      if ('\\`*_{}[]()#+-.!~$|>'.indexOf(nx) >= 0) { buf += nx; i += 2; continue }
    }
    if (ch === '\n') { appendNode(document.createElement('br')); i++; continue }
    if (ch === '`') {
      const end = s.indexOf('`', i + 1)
      if (end > i + 1) {
        appendNode(mk('code', 'md-code-inline', s.slice(i + 1, end)))
        i = end + 1
        continue
      }
    }
    if (ch === '$') {
      if (s[i + 1] === '$') {
        const end = s.indexOf('$$', i + 2)
        if (end > i + 2) {
          appendNode(mathNode(s.slice(i + 2, end), true))
          i = end + 2
          continue
        }
      } else {
        // 行内公式：$...$ 不跨行，且不把「价格 $5」误判成公式（内容不能以空格开头/结尾）
        let end = -1
        for (let k = i + 1; k < s.length && s[k] !== '\n'; k++) {
          if (s[k] === '\\') { k++; continue }
          if (s[k] === '$') { end = k; break }
        }
        if (end > i + 1) {
          const inner = s.slice(i + 1, end)
          if (!/^\s|\s$/.test(inner) && /[\\A-Za-z0-9=+\-^_]/.test(inner)) {
            appendNode(mathNode(inner, false))
            i = end + 1
            continue
          }
        }
      }
    }
    if (ch === '\\' && (s[i + 1] === '(' || s[i + 1] === '[')) {
      const close = s[i + 1] === '(' ? '\\)' : '\\]'
      const end = s.indexOf(close, i + 2)
      if (end > i + 2) {
        appendNode(mathNode(s.slice(i + 2, end), s[i + 1] === '['))
        i = end + 2
        continue
      }
    }
    if (ch === '*' || ch === '_' || ch === '~') {
      const two = s.slice(i, i + 2)
      if (two === '**' || two === '__') {
        const end = s.indexOf(two, i + 2)
        if (end > i + 2) {
          const b = mk('strong')
          renderInline(b, s.slice(i + 2, end))
          appendNode(b)
          i = end + 2
          continue
        }
      } else if (two === '~~') {
        const end = s.indexOf('~~', i + 2)
        if (end > i + 2) {
          const d = mk('del')
          renderInline(d, s.slice(i + 2, end))
          appendNode(d)
          i = end + 2
          continue
        }
      } else if (ch === '*' || ch === '_') {
        const end = s.indexOf(ch, i + 1)
        if (end > i + 1 && s[i + 1] !== ' ' && s[end - 1] !== ' ') {
          const em = mk('em')
          renderInline(em, s.slice(i + 1, end))
          appendNode(em)
          i = end + 1
          continue
        }
      }
    }
    if (ch === '[') {
      const rb = s.indexOf(']', i + 1)
      if (rb > i && s[rb + 1] === '(') {
        const rp = s.indexOf(')', rb + 2)
        if (rp > rb + 2) {
          const label = s.slice(i + 1, rb)
          const href = s.slice(rb + 2, rp).trim()
          if (/^https?:\/\//i.test(href)) {
            const a = mk('a', 'md-link') as HTMLAnchorElement
            a.href = href
            a.target = '_blank'
            a.rel = 'noopener noreferrer'
            renderInline(a, label)
            appendNode(a)
            i = rp + 1
            continue
          }
        }
      }
    }
    buf += ch
    i++
  }
  flush()
}

function isTableSep(line: string): boolean {
  const t = String(line || '').trim()
  if (!t || t.indexOf('-') < 0) return false
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(t)
}

function splitRow(line: string): string[] {
  let t = String(line || '').trim()
  if (t.startsWith('|')) t = t.slice(1)
  if (t.endsWith('|')) t = t.slice(0, -1)
  const out: string[] = []
  let cur = ''
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '\\' && t[i + 1] === '|') { cur += '|'; i++; continue }
    if (t[i] === '|') { out.push(cur.trim()); cur = ''; continue }
    cur += t[i]
  }
  out.push(cur.trim())
  return out
}

function makeTable(headerLine: string, sepLine: string, bodyLines: string[]): HTMLElement {
  const wrap = mk('div', 'md-table-wrap')
  const table = mk('table', 'md-table')
  const headCells = splitRow(headerLine)
  const aligns = splitRow(sepLine).map((c) => {
    const l = c.startsWith(':')
    const r = c.endsWith(':')
    return l && r ? 'center' : r ? 'right' : l ? 'left' : ''
  })
  const thead = mk('thead')
  const trh = mk('tr')
  headCells.forEach((c, idx) => {
    const th = mk('th')
    if (aligns[idx]) th.style.textAlign = aligns[idx]
    renderInline(th, c)
    trh.appendChild(th)
  })
  thead.appendChild(trh)
  const tbody = mk('tbody')
  for (const line of bodyLines) {
    const cells = splitRow(line)
    const tr = mk('tr')
    for (let c = 0; c < headCells.length; c++) {
      const td = mk('td')
      if (aligns[c]) td.style.textAlign = aligns[c]
      renderInline(td, cells[c] || '')
      tr.appendChild(td)
    }
    tbody.appendChild(tr)
  }
  table.append(thead, tbody)
  wrap.appendChild(table)
  return wrap
}

function makeCodeBlock(lang: string, code: string): HTMLElement {
  const wrap = mk('div', 'md-code')
  const head = mk('div', 'md-code-h')
  head.appendChild(mk('span', 'md-code-lang', lang || 'text'))
  const copy = mk('button', 'md-code-copy', '复制') as HTMLButtonElement
  copy.type = 'button'
  copy.addEventListener('click', (e) => {
    e.preventDefault()
    e.stopPropagation()
    const done = (): void => {
      copy.textContent = '已复制'
      window.setTimeout(() => { if (copy.isConnected) copy.textContent = '复制' }, 1200)
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(done, () => fallbackCopy(code, done))
      } else fallbackCopy(code, done)
    } catch { fallbackCopy(code, done) }
  })
  head.appendChild(copy)
  const pre = mk('pre', 'md-pre')
  const codeEl = mk('code', 'md-code-block', code)
  pre.appendChild(codeEl)
  wrap.append(head, pre)
  return wrap
}

function fallbackCopy(text: string, done: () => void): void {
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
    done()
  } catch { /* noop */ }
}

function parseBlocks(text: string): DocumentFragment {
  const frag = document.createDocumentFragment()
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n')
  let i = 0
  const pushPara = (buf: string[]): void => {
    if (!buf.length) return
    const p = mk('p', 'md-p')
    renderInline(p, buf.join('\n'))
    frag.appendChild(p)
    buf.length = 0
  }
  let para: string[] = []
  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    // 围栏代码块
    const fence = /^```([\w+-]*)\s*$/.exec(trimmed)
    if (fence) {
      pushPara(para)
      const lang = fence[1] || ''
      const code: string[] = []
      i++
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        code.push(lines[i])
        i++
      }
      if (i < lines.length) i++
      frag.appendChild(makeCodeBlock(lang, code.join('\n')))
      continue
    }

    // 独立公式块 $$...$$ / \[...\]
    if (trimmed.startsWith('$$') || trimmed.startsWith('\\[')) {
      pushPara(para)
      const close = trimmed.startsWith('$$') ? '$$' : '\\]'
      let body = trimmed.startsWith('$$') ? trimmed.slice(2) : trimmed.slice(2)
      let closed = false
      if (body.endsWith(close)) {
        body = body.slice(0, -close.length)
        closed = true
        i++
      } else {
        const rest: string[] = body.trim() ? [body] : []
        i++
        while (i < lines.length) {
          const t = lines[i].trim()
          if (t.endsWith(close)) {
            rest.push(t.slice(0, -close.length))
            closed = true
            i++
            break
          }
          rest.push(lines[i])
          i++
        }
        body = rest.join('\n')
      }
      if (!closed) { /* 没闭合也当公式块显示，不吞文本 */ }
      frag.appendChild(mathNode(body, true))
      continue
    }

    // 空行
    if (!trimmed) {
      pushPara(para)
      i++
      continue
    }

    // 分割线
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      pushPara(para)
      frag.appendChild(mk('hr', 'md-hr'))
      i++
      continue
    }

    // 标题
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(trimmed)
    if (h) {
      pushPara(para)
      const lvl = Math.min(6, h[1].length)
      const node = mk('h' + lvl, 'md-h md-h' + lvl)
      renderInline(node, h[2])
      frag.appendChild(node)
      i++
      continue
    }

    // 表格：当前行有 |，下一行是分隔行
    if (line.indexOf('|') >= 0 && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      pushPara(para)
      const headerLine = line
      const sepLine = lines[i + 1]
      const body: string[] = []
      i += 2
      while (i < lines.length && lines[i].trim() && lines[i].indexOf('|') >= 0) {
        body.push(lines[i])
        i++
      }
      frag.appendChild(makeTable(headerLine, sepLine, body))
      continue
    }

    // 引用块
    if (/^>\s?/.test(trimmed)) {
      pushPara(para)
      const quoteLines: string[] = []
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''))
        i++
      }
      const bq = mk('blockquote', 'md-quote')
      // 引用里可能有列表/段落，简单按行渲染
      quoteLines.forEach((ql, idx) => {
        if (idx) bq.appendChild(document.createElement('br'))
        renderInline(bq, ql)
      })
      frag.appendChild(bq)
      continue
    }

    // 列表（有序 / 无序，支持一层缩进）
    const lm = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line)
    if (lm) {
      pushPara(para)
      const ordered = /\d/.test(lm[2])
      const list = mk(ordered ? 'ol' : 'ul', 'md-list' + (ordered ? ' md-ol' : ' md-ul'))
      if (ordered) {
        const start = parseInt(lm[2], 10)
        if (Number.isFinite(start) && start !== 1) (list as HTMLOListElement).start = start
      }
      let baseIndent = lm[1].replace(/\t/g, '  ').length
      while (i < lines.length) {
        const cur = lines[i]
        const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(cur)
        if (!m) {
          // 列表项的续行（缩进且非空）
          if (cur.trim() && /^\s+/.test(cur) && list.lastElementChild) {
            const li = list.lastElementChild as HTMLElement
            li.appendChild(document.createTextNode(' '))
            renderInline(li, cur.trim())
            i++
            continue
          }
          break
        }
        const indent = m[1].replace(/\t/g, '  ').length
        if (indent + 1 < baseIndent) break
        if (indent > baseIndent + 1 && list.lastElementChild) {
          // 嵌套一层：塞进上一项
          const li = list.lastElementChild
          let sub = li.querySelector<HTMLElement>(':scope > .md-list')
          if (!sub) {
            sub = mk(/\d/.test(m[2]) ? 'ol' : 'ul', 'md-list md-sub')
            li.appendChild(sub)
          }
          const sli = mk('li', 'md-li')
          renderInline(sli, m[3])
          sub.appendChild(sli)
          i++
          continue
        }
        baseIndent = Math.min(baseIndent, indent)
        const li = mk('li', 'md-li')
        renderInline(li, m[3])
        list.appendChild(li)
        i++
      }
      frag.appendChild(list)
      continue
    }

    para.push(line)
    i++
  }
  pushPara(para)
  return frag
}

export function markdownFragment(text: unknown): DocumentFragment {
  return parseBlocks(String(text == null ? '' : text))
}

export function renderMarkdown(target: HTMLElement | null | undefined, text: unknown): void {
  if (!target) return
  target.classList.add('v16-md')
  target.replaceChildren(parseBlocks(String(text == null ? '' : text)))
}

/** 生成一个装好富文本的容器（不挂载） */
export function markdownEl(text: unknown, cls = ''): HTMLElement {
  const box = mk('div', ('v16-md ' + cls).trim())
  box.replaceChildren(parseBlocks(String(text == null ? '' : text)))
  return box
}
