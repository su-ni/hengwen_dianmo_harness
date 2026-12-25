/* ============================================================================
   v16 · 游戏教程式新手引导（每页首次进入自动弹一次；聚光框选 + 气泡卡片）
   ----------------------------------------------------------------------------
   - 记录：localStorage 按页面记录（v16.tour.v1.<file>）；换浏览器/清缓存才会重来
   - 触发：页面数据 ready + 入场动效落定后；同一页面只自动弹一次；可手动重播
   - 交互：下一步 / 上一步 / 跳过 / 进度点 / 键盘 ← → Enter Esc / 打字机文字
   - 兜底：目标元素不存在时自动跳过该步；目标不在视口时自动滚入并重新定位
   ============================================================================ */
import { TOURS, type TourDef, type TourStepDef } from './tour-data'

const PREFIX = 'v16.tour.v1.'
const AUTO_DELAY_MS = 1100
let memSeen: Record<string, boolean> = {}

function lsGet(k: string): string | null {
  try { return window.localStorage.getItem(k) } catch { return null }
}
function lsSet(k: string, v: string): void {
  try { window.localStorage.setItem(k, v) } catch { /* private mode */ }
}
function lsRemove(k: string): void {
  try { window.localStorage.removeItem(k) } catch { /* noop */ }
}
function normFile(file?: string | null): string {
  return String(file || '').split('#')[0].split('?')[0].replace(/^.*\//, '').trim().toLowerCase()
}

export function isSeen(file?: string): boolean {
  const f = normFile(file || window.__v16File || '')
  if (!f) return false
  if (memSeen[f]) return true
  return lsGet(PREFIX + f) === '1'
}
function markSeen(file: string): void {
  memSeen[file] = true
  lsSet(PREFIX + file, '1')
}
export function resetTour(file?: string): void {
  const f = normFile(file || window.__v16File || '')
  if (!f) return
  delete memSeen[f]
  lsRemove(PREFIX + f)
}
export function resetAllTours(): void {
  memSeen = {}
  for (const f of Object.keys(TOURS)) lsRemove(PREFIX + f)
}
export function tourList(): Array<{ file: string; name: string; seen: boolean }> {
  return Object.keys(TOURS).map((f) => ({ file: f, name: TOURS[f].name, seen: isSeen(f) }))
}

function reduceMotion(): boolean {
  try {
    if (window.V16Data && typeof window.V16Data.isReduce === 'function' && window.V16Data.isReduce()) return true
  } catch { /* noop */ }
  try { return document.documentElement.classList.contains('mv-reduce') } catch { return false }
}

function isVisible(el: Element | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement) || !el.isConnected) return false
  const r = el.getBoundingClientRect()
  if (r.width < 1 || r.height < 1) return false
  const cs = window.getComputedStyle(el)
  if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false
  if (el.closest('.v16-tour')) return false
  return true
}

function resolveTarget(selector?: string): HTMLElement | null {
  if (!selector) return null
  try {
    const list = document.querySelectorAll<HTMLElement>(selector)
    for (let i = 0; i < list.length; i++) {
      if (isVisible(list[i])) return list[i]
    }
  } catch { /* bad selector: skip */ }
  return null
}

interface ActiveTour {
  file: string
  def: TourDef
  steps: TourStepDef[]
  idx: number
  root: HTMLElement
  dim: HTMLElement
  shades: HTMLElement[]
  hole: HTMLElement
  tip: HTMLElement
  kicker: HTMLElement
  title: HTMLElement
  text: HTMLElement
  typed: HTMLElement
  sizer: HTMLElement
  dots: HTMLElement
  prevBtn: HTMLButtonElement
  nextBtn: HTMLButtonElement
  skipBtn: HTMLButtonElement
  target: HTMLElement | null
  typing: boolean
  typeTimer: number
  fullText: string
  started: boolean
  raf: number
  keyHandler: (e: KeyboardEvent) => void
  viewportHandler: () => void
  closed: boolean
}

let active: ActiveTour | null = null
let autoTimer = 0
let autoToken = 0

function makeEl(tag: string, cls?: string, text?: string): HTMLElement {
  const n = document.createElement(tag)
  if (cls) n.className = cls
  if (text !== undefined) n.textContent = text
  return n
}

function stopTyping(st: ActiveTour, revealAll: boolean): void {
  if (st.typeTimer) {
    window.clearTimeout(st.typeTimer)
    st.typeTimer = 0
  }
  st.sizer.textContent = st.fullText
  if (revealAll) {
    st.typed.textContent = st.fullText
    st.typing = false
  }
}

function startTyping(st: ActiveTour, text: string): void {
  stopTyping(st, false)
  st.fullText = text
  st.sizer.textContent = text
  st.typed.textContent = ''
  if (reduceMotion() || !text) {
    st.typed.textContent = text
    st.typing = false
    return
  }
  const chars = Array.from(text)
  let i = 0
  st.typing = true
  const tick = (): void => {
    if (!active || active !== st || st.closed) return
    i += 1
    st.typed.textContent = chars.slice(0, i).join('')
    if (i >= chars.length) {
      st.typing = false
      st.typeTimer = 0
      return
    }
    st.typeTimer = window.setTimeout(tick, 20)
  }
  st.typeTimer = window.setTimeout(tick, 20)
}

function tipSize(tip: HTMLElement): { w: number; h: number } {
  const r = tip.getBoundingClientRect()
  return { w: r.width || 340, h: r.height || 170 }
}

function placeTip(st: ActiveTour, target: HTMLElement | null): void {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const tip = st.tip
  const step = st.steps[st.idx] || {}
  if (!target) {
    tip.style.left = '50%'
    tip.style.top = '50%'
    tip.style.transform = 'translate(-50%, -50%)'
    return
  }
  tip.style.transform = 'none'
  const r = target.getBoundingClientRect()
  const { w: tw, h: th } = tipSize(tip)
  const gap = 14
  const pre = step.placement || 'auto'
  const canBottom = vh - r.bottom >= th + gap + 8
  const canTop = r.top >= th + gap + 8
  const canRight = vw - r.right >= tw + gap + 8
  const canLeft = r.left >= tw + gap + 8
  let place: string = pre
  if (pre === 'auto' || pre === 'center') {
    if (canBottom) place = 'bottom'
    else if (canTop) place = 'top'
    else if (canRight) place = 'right'
    else if (canLeft) place = 'left'
    else place = (vh - r.bottom > r.top) ? 'bottom' : 'top'
  } else if (pre === 'bottom' && !canBottom && canTop) place = 'top'
  else if (pre === 'top' && !canTop && canBottom) place = 'bottom'
  else if (pre === 'right' && !canRight && canLeft) place = 'left'
  else if (pre === 'left' && !canLeft && canRight) place = 'right'

  let left = 12
  let top = 12
  if (place === 'bottom') {
    left = r.left + r.width / 2 - tw / 2
    top = r.bottom + gap
  } else if (place === 'top') {
    left = r.left + r.width / 2 - tw / 2
    top = r.top - th - gap
  } else if (place === 'right') {
    left = r.right + gap
    top = r.top + r.height / 2 - th / 2
  } else if (place === 'left') {
    left = r.left - tw - gap
    top = r.top + r.height / 2 - th / 2
  }
  const maxL = Math.max(12, vw - tw - 12)
  const maxT = Math.max(12, vh - th - 12)
  left = Math.max(12, Math.min(maxL, left))
  top = Math.max(12, Math.min(maxT, top))
  tip.style.left = Math.round(left) + 'px'
  tip.style.top = Math.round(top) + 'px'
}

function position(st: ActiveTour): void {
  if (st.closed) return
  const target = st.target && st.target.isConnected ? st.target : (st.steps[st.idx]?.target ? resolveTarget(st.steps[st.idx].target) : null)
  st.target = target
  const vw = window.innerWidth
  const vh = window.innerHeight
  if (target) {
    const step = st.steps[st.idx] || {}
    const pad = Number(step.pad && step.pad > 0 ? step.pad : 8)
    const r = target.getBoundingClientRect()
    const x1 = Math.max(4, Math.min(vw - 4, r.left - pad))
    const y1 = Math.max(4, Math.min(vh - 4, r.top - pad))
    const x2 = Math.max(x1 + 4, Math.min(vw - 4, r.right + pad))
    const y2 = Math.max(y1 + 4, Math.min(vh - 4, r.bottom + pad))
    st.hole.hidden = false
    st.dim.hidden = true
    st.hole.style.left = Math.round(x1) + 'px'
    st.hole.style.top = Math.round(y1) + 'px'
    st.hole.style.width = Math.round(x2 - x1) + 'px'
    st.hole.style.height = Math.round(y2 - y1) + 'px'
    const h = Math.max(0, y2 - y1)
    const [top, bottom, left, right] = st.shades
    top.hidden = false; bottom.hidden = false; left.hidden = false; right.hidden = false
    top.style.cssText = 'left:0;top:0;width:' + vw + 'px;height:' + Math.round(y1) + 'px;'
    bottom.style.cssText = 'left:0;top:' + Math.round(y2) + 'px;width:' + vw + 'px;height:' + Math.round(Math.max(0, vh - y2)) + 'px;'
    left.style.cssText = 'left:0;top:' + Math.round(y1) + 'px;width:' + Math.round(x1) + 'px;height:' + Math.round(h) + 'px;'
    right.style.cssText = 'left:' + Math.round(x2) + 'px;top:' + Math.round(y1) + 'px;width:' + Math.round(Math.max(0, vw - x2)) + 'px;height:' + Math.round(h) + 'px;'
  } else {
    st.hole.hidden = true
    st.dim.hidden = false
    st.shades.forEach((n) => { n.hidden = true })
  }
  placeTip(st, target)
}

function schedulePosition(st: ActiveTour): void {
  if (st.raf || st.closed) return
  st.raf = window.requestAnimationFrame(() => {
    st.raf = 0
    if (!st.closed && active === st) position(st)
  })
}

function updateDots(st: ActiveTour): void {
  const btns = Array.from(st.dots.querySelectorAll<HTMLButtonElement>('button'))
  btns.forEach((b, i) => {
    const on = i === st.idx
    b.classList.toggle('on', on)
    b.setAttribute('aria-current', on ? 'step' : 'false')
    b.setAttribute('aria-label', '第 ' + (i + 1) + ' 步')
  })
}

function showStep(st: ActiveTour, index: number): void {
  if (st.closed) return
  if (index >= st.steps.length) { closeTour(); return }
  if (index < 0) index = 0
  let i = index
  while (i < st.steps.length) {
    const s = st.steps[i]
    if (!s.target || resolveTarget(s.target)) break
    i += 1
  }
  if (i >= st.steps.length) { closeTour(); return }
  const prevTip = st.started ? st.tip.getBoundingClientRect() : null
  const prevIdx = st.idx
  const prevHole = st.started && !st.hole.hidden ? st.hole.getBoundingClientRect() : null
  const prevShades = st.started ? st.shades.map((n) => (n.hidden ? null : n.getBoundingClientRect())) : []
  st.idx = i
  const step = st.steps[i]
  st.target = step.target ? resolveTarget(step.target) : null
  st.kicker.textContent = '新手引导 · 第 ' + (i + 1) + ' / ' + st.steps.length + ' 步'
  st.title.textContent = step.title || st.def.name
  st.prevBtn.disabled = i <= 0
  st.nextBtn.textContent = i >= st.steps.length - 1 ? '完成' : '下一步'
  st.skipBtn.hidden = false
  updateDots(st)
  startTyping(st, step.text || '')

  if (st.target) {
    const r = st.target.getBoundingClientRect()
    const out = r.top < 8 || r.bottom > window.innerHeight - 8 || r.left < 8 || r.right > window.innerWidth - 8
    if (out) {
      try { st.target.scrollIntoView({ block: 'center', inline: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' }) } catch { /* noop */ }
      if (!reduceMotion()) window.setTimeout(() => { if (active === st && st.idx === i) schedulePosition(st) }, 340)
    }
  }
  position(st)
  // 内容设置后高度可能变化，下一帧再校正一次
  window.requestAnimationFrame(() => { if (active === st && st.idx === i) position(st) })
  /* 步骤切换动画：聚光框/四块遮罩走 FLIP transform，气泡卡片走 translate/opacity，全部 GPU 合成 */
  st.started = true
  if (prevIdx !== i && !reduceMotion()) {
    const flip = (el: HTMLElement, old: DOMRect): void => {
      if (!el || el.hidden) return
      const nr = el.getBoundingClientRect()
      if (!nr.width || !nr.height || !old.width || !old.height) return
      const dx = old.left - nr.left
      const dy = old.top - nr.top
      const sx = old.width / nr.width
      const sy = old.height / nr.height
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return
      try {
        el.animate(
          [{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')' }, { transform: 'none' }],
          { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' },
        )
      } catch { /* old browser */ }
    }
    if (prevHole) flip(st.hole, prevHole)
    st.shades.forEach((n, k) => { if (prevShades[k]) flip(n, prevShades[k] as DOMRect) })
    if (prevTip) {
      const nr = st.tip.getBoundingClientRect()
      const dx = Math.round(prevTip.left - nr.left)
      const dy = Math.round(prevTip.top - nr.top)
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        try {
          st.tip.animate(
            [{ translate: dx + 'px ' + dy + 'px', opacity: 0.35 }, { translate: '0 0', opacity: 1 }],
            { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' },
          )
        } catch { /* old browser */ }
      }
    }
  }
}

function closeTour(): void {
  const st = active
  if (!st || st.closed) return
  st.closed = true
  stopTyping(st, false)
  if (st.raf) { try { window.cancelAnimationFrame(st.raf) } catch { /* noop */ } }
  document.removeEventListener('keydown', st.keyHandler, true)
  window.removeEventListener('resize', st.viewportHandler)
  window.removeEventListener('scroll', st.viewportHandler, true)
  if (st.root.parentNode) st.root.parentNode.removeChild(st.root)
  document.documentElement.classList.remove('v16-tour-open')
  if (active === st) active = null
}

function nextStep(): void {
  const st = active
  if (!st) return
  if (st.idx >= st.steps.length - 1) { closeTour(); return }
  showStep(st, st.idx + 1)
}
function prevStep(): void {
  const st = active
  if (!st || st.idx <= 0) return
  showStep(st, st.idx - 1)
}

export function startTour(file?: string, opts: { force?: boolean; markSeen?: boolean } = {}): boolean {
  const f = normFile(file || window.__v16File || '')
  const def = TOURS[f]
  if (!def) return false
  if (!opts.force && isSeen(f)) return false
  closeTour()
  if (opts.markSeen !== false) markSeen(f)

  const intro: TourStepDef = {
    title: '欢迎来到「' + def.name + '」',
    text: def.intro || '花 30 秒熟悉这个页面的几个关键位置；随时可以跳过，之后也能点右上角 ? 重看。',
  }
  const raw = [intro, ...(def.steps || [])]
  const steps = raw.filter((s) => !s.target || resolveTarget(s.target))
  if (!steps.length) return false

  const root = makeEl('div', 'v16-tour') as HTMLDivElement
  root.setAttribute('data-tour-file', f)
  root.setAttribute('role', 'presentation')
  const dim = makeEl('div', 'v16-tour-dim')
  const shades = [
    makeEl('div', 'v16-tour-shade v16-tour-shade-top'),
    makeEl('div', 'v16-tour-shade v16-tour-shade-bottom'),
    makeEl('div', 'v16-tour-shade v16-tour-shade-left'),
    makeEl('div', 'v16-tour-shade v16-tour-shade-right'),
  ]
  shades.forEach((n) => { n.hidden = true })
  const hole = makeEl('div', 'v16-tour-hole')
  hole.setAttribute('aria-hidden', 'true')
  const tip = makeEl('div', 'v16-tour-tip') as HTMLDivElement
  tip.setAttribute('role', 'dialog')
  tip.setAttribute('aria-modal', 'true')
  tip.setAttribute('aria-label', def.name + ' 新手引导')

  const head = makeEl('div', 'v16-tour-head')
  const kicker = makeEl('span', 'v16-tour-kicker', '新手引导')
  const skipBtn = makeEl('button', 'v16-tour-skip', '跳过') as HTMLButtonElement
  skipBtn.type = 'button'
  skipBtn.setAttribute('aria-label', '跳过本页引导')
  head.append(kicker, skipBtn)

  const title = makeEl('h3', 'v16-tour-title', def.name)
  const text = makeEl('p', 'v16-tour-text', '')
  text.setAttribute('aria-live', 'polite')
  const sizer = makeEl('span', 'v16-tour-text-sizer', '')
  sizer.setAttribute('aria-hidden', 'true')
  const typed = makeEl('span', 'v16-tour-text-typed', '')
  text.append(sizer, typed)

  const foot = makeEl('div', 'v16-tour-foot')
  const dots = makeEl('div', 'v16-tour-dots')
  dots.setAttribute('role', 'tablist')
  const btns = makeEl('div', 'v16-tour-btns')
  const prevBtn = makeEl('button', 'v16-tour-btn', '上一步') as HTMLButtonElement
  prevBtn.type = 'button'
  const nextBtn = makeEl('button', 'v16-tour-btn v16-tour-next', '下一步') as HTMLButtonElement
  nextBtn.type = 'button'
  btns.append(prevBtn, nextBtn)
  foot.append(dots, btns)
  tip.append(head, title, text, foot)
  root.append(dim, ...shades, hole, tip)
  document.body.appendChild(root)
  document.documentElement.classList.add('v16-tour-open')

  const st: ActiveTour = {
    file: f, def, steps, idx: 0, root, dim, shades, hole, tip, kicker, title, text, typed, sizer, dots,
    prevBtn, nextBtn, skipBtn, target: null, typing: false, typeTimer: 0, fullText: '',
    started: false, raf: 0, closed: false,
    keyHandler: () => {},
    viewportHandler: () => {},
  }

  steps.forEach((_, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = i === 0 ? 'on' : ''
    b.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopPropagation()
      if (active === st) showStep(st, i)
    })
    dots.appendChild(b)
  })

  st.viewportHandler = () => schedulePosition(st)
  st.keyHandler = (e: KeyboardEvent) => {
    if (active !== st) return
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeTour(); return }
    if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); nextStep(); return }
    if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); prevStep(); return }
  }
  window.addEventListener('resize', st.viewportHandler)
  window.addEventListener('scroll', st.viewportHandler, true)
  document.addEventListener('keydown', st.keyHandler, true)

  skipBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); closeTour() })
  prevBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); prevStep() })
  nextBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); nextStep() })
  tip.addEventListener('click', (e) => {
    const t = e.target as Node | null
    if (st.typing && (t === tip || t === text || t === title || t === typed || t === sizer)) {
      stopTyping(st, true)
    }
  })

  active = st
  showStep(st, 0)
  return true
}

export function replayTour(file?: string): boolean {
  return startTour(file, { force: true })
}

/* ------------------------------------------------------------------ 自动触发 */
export function cancelAutoTour(): void {
  autoToken += 1
  if (autoTimer) { window.clearTimeout(autoTimer); autoTimer = 0 }
}

export function scheduleAutoTour(file: string, layer?: HTMLElement | null): void {
  cancelAutoTour()
  const f = normFile(file)
  const def = TOURS[f]
  if (!def || def.skipAuto || isSeen(f)) return
  /* 自动化测试（Playwright 等 webdriver）默认不自动弹，避免遮挡交互；显式 forceAuto 才测自动引导 */
  try {
    if (window.localStorage.getItem('v16.tour.disabled') === '1') return
    if (navigator.webdriver && window.localStorage.getItem('v16.tour.forceAuto') !== '1') return
  } catch { /* noop */ }
  const token = autoToken
  const startAt = Date.now()
  let tries = 0
  const tryStart = (): void => {
    autoTimer = 0
    if (token !== autoToken) return
    if (normFile(window.__v16File || '') !== f) return
    if (!layer || !layer.isConnected) return
    const ready = layer.dataset.v16Ready || ''
    if (!layer.dataset.v16Shown || !ready || ready === 'loading') {
      if (tries++ < 100) autoTimer = window.setTimeout(tryStart, 120)
      return
    }
    if (ready === 'error' || ready === 'empty') return
    if (document.documentElement.classList.contains('mv-transitioning')) {
      if (tries++ < 100) autoTimer = window.setTimeout(tryStart, 120)
      return
    }
    // mv-play 会一直留在层上（表示本轮内容入场已触发），不能等它消失；
    // 用固定延迟等入场动画播完即可。
    if (Date.now() - startAt < AUTO_DELAY_MS) {
      if (tries++ < 100) autoTimer = window.setTimeout(tryStart, 120)
      return
    }
    if (active) return
    startTour(f, { force: false })
  }
  autoTimer = window.setTimeout(tryStart, AUTO_DELAY_MS)
}

/** 页面切换：取消待触发的自动引导；正在看的引导若属于别的页面就关掉 */
export function onTourNavigate(file?: string): void {
  cancelAutoTour()
  const f = normFile(file)
  if (active && active.file !== f) closeTour()
}

/* ------------------------------------------------------------------ 每页帮助入口 / 设置页重播面板 */
function injectTourSettings(layer: HTMLElement): void {
  const host = layer.querySelector<HTMLElement>('.ag-main') || layer.querySelector<HTMLElement>('main.page') || layer
  if (!host) return
  const card = makeEl('section', 'v16-tour-settings') as HTMLElement
  card.setAttribute('aria-label', '新手引导')
  const head = makeEl('div', 'v16-tour-settings-head')
  head.appendChild(makeEl('b', 'v16-tour-settings-t', '新手引导'))
  head.appendChild(makeEl('span', 'v16-tour-settings-m', '每个页面第一次进入会自动弹出教程；也可以在这里重看。'))
  const acts = makeEl('div', 'v16-tour-settings-acts')
  const replay = makeEl('button', 'btn btn-primary', '重看本页引导') as HTMLButtonElement
  replay.type = 'button'
  replay.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); replayTour('agent.html') })
  const reset = makeEl('button', 'btn btn-sec', '重置全部页面引导') as HTMLButtonElement
  reset.type = 'button'
  reset.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation()
    resetAllTours()
    try { (window.V16Data as any)?.ui?.toast?.('已重置：下次进入每个页面会重新弹出引导') } catch { /* noop */ }
  })
  acts.append(replay, reset)
  card.append(head, acts)
  const firstCard = host.querySelector<HTMLElement>('.ag-group, .ag-models, .ag-card')
  if (firstCard && firstCard.parentNode === host) host.insertBefore(card, firstCard)
  else host.appendChild(card)
}

export function injectTourHelp(file: string, layer?: HTMLElement | null): void {
  if (!layer) return
  const f = normFile(file)
  if (!TOURS[f]) return
  layer.querySelectorAll('.v16-tour-help, .v16-tour-settings').forEach((n) => n.remove())
  const btn = makeEl('button', 'v16-tour-help', '?') as HTMLButtonElement
  btn.type = 'button'
  btn.setAttribute('aria-label', '查看本页新手引导')
  btn.title = '本页新手引导（点击重看）'
  btn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); startTour(f, { force: true }) })
  const hosts = [
    '.page-head .ph-r', '.ph-r', '.ex-top', '.er-top-r', '.prr-top .prr-right',
    '.hm-head-r', '.ar-top', '.td-head-r', '.bd-top-r', '.xr-top-r', '.hf-top', '.sr-top',
  ]
  let host: Element | null = null
  for (const sel of hosts) {
    try {
      const h = layer.querySelector(sel)
      if (h) { host = h; break }
    } catch { /* noop */ }
  }
  if (host) {
    btn.classList.add('is-inline')
    host.appendChild(btn)
  } else {
    btn.classList.add('is-floating')
    layer.appendChild(btn)
  }
  if (f === 'agent.html') injectTourSettings(layer)
}

export function activeTourFile(): string {
  return active ? active.file : ''
}
