/* ============================================================================
   build/pull.ts —— 把造物动作落到真实 DOM 上

   ★ 最重要的约束：**绝不改 textContent / innerHTML**。
     这些节点是 React 渲染的，改了会被下一次重渲染覆盖，还会引发
     "文字突然变回去"的鬼影。所以：
       · 元素显隐      → visibility（保留占位，版式不跳）
       · 元素"长出来" → clip-path inset（从左上角揭开）
       · 打字效果      → 文字用 CSS 遮罩从左到右揭开 + canvas 画 I 型光标
                         （文字本身一直是 React 给的原文，一个字都不动）
   ============================================================================ */

import { BUILD } from './config'
import { clamp, f1, rand, pause, moveTo, click, type Cursor, type Point, type OverlayItem } from './cursor'

export type Item = {
  el: HTMLElement
  r: DOMRect
  draw: { w: number; h: number } | null
  /** 这块要不要有"打字"这拍 */
  type?: boolean
  /** 文字元素（画插入符用） */
  textEl?: HTMLElement | null
  /** 揭示进度 0..1 */
  shown?: number
}

/** draw → clip-path（等价 swarm 的 n.style.width/height） */
export function applyClip(it: Item): void {
  const el = it.el
  if (!it.draw) { el.style.clipPath = ''; return }
  const w = clamp(it.draw.w, 0, it.r.width)
  const h = clamp(it.draw.h, 0, it.r.height)
  el.style.clipPath = `inset(0px ${f1(it.r.width - w)}px ${f1(it.r.height - h)}px 0px)`
}

/** 光标拖不到右下角（撞屏幕边）时的收尾点（swarm.js:2689） */
export function dragEnd(r: DOMRect): Point {
  const W = window.innerWidth, H = window.innerHeight
  const x = r.right > W - 16 ? Math.max(r.left + Math.min(r.width, 40), W - 30) : r.right
  const y = r.bottom > H - 16 ? Math.max(r.top + Math.min(r.height, 40), H - 40) : r.bottom
  return { x: Math.min(x, r.right), y: Math.min(y, r.bottom) }
}

/**
 * 动作 1：drawBox —— 空框被拖出来，然后才套样式
 * 元素在此之前是 `.w`（visibility:hidden）且没有 `.st`（无背景/圆角）。
 */
export function* drawBox(
  c: Cursor, it: Item,
  o: {
    ruler?: boolean
    showRulers?: (on: boolean) => void
    speed?: number
    /** 拖框每帧的揭示进度 0..1（列表组用来一次揭开所有行） */
    onReveal?: (frac: number) => void
  } = {},
): Generator<number, void, number> {
  const r = it.r
  /** 把当前 draw 换算成 0..1 进度并回调 */
  const reveal = () => {
    if (!o.onReveal || !it.draw) return
    const f = Math.max(
      it.draw.w / Math.max(1, r.width),
      it.draw.h / Math.max(1, r.height),
    )
    o.onReveal(clamp(f, 0, 1))
  }
  c.shape = 'cross'
  yield* moveTo(c, { x: r.left, y: r.top })
  c.press = 1

  it.el.classList.remove('build-pending')
  it.el.classList.add('build-vis')   // vis = true（此刻才存在）
  it.el.classList.remove('build-st') // styled = false（只有一根线）
  it.draw = { w: 0, h: 0 }
  applyClip(it)
  if (o.ruler) o.showRulers?.(true)

  const end = dragEnd(r)
  yield* moveTo(c, end, {
    speed: o.speed ?? BUILD.SPEED_BOX, drag: true, bend: 0,
    onStep: () => {
      it.draw = { w: Math.max(0, c.x - r.left), h: Math.max(0, c.y - r.top) }
      applyClip(it)
      reveal()
    },
  })

  // 补一段 easeOut 收尾（撞到屏幕边没拖到位时）
  if (end.x < r.right - 0.5 || end.y < r.bottom - 0.5) {
    const w0 = it.draw!.w, h0 = it.draw!.h
    let k = 0
    while (k < 1) {
      const dt = yield 0
      k = Math.min(1, k + dt / 0.5)
      const e = 1 - Math.pow(1 - k, 3)
      it.draw = { w: w0 + (r.width - w0) * e, h: h0 + (r.height - h0) * e }
      applyClip(it)
      reveal()
    }
  }
  it.draw = null
  applyClip(it)
  o.onReveal?.(1)
  if (o.ruler) o.showRulers?.(false)

  yield* pause(rand(0.07, 0.12))
  it.el.classList.add('build-st') // 套样式：背景/圆角才落下来
  c.shape = 'arrow'

  c.ov = () => [{
    t: 'box', b: r, handles: true,
    badge: `${Math.round(r.width)} × ${Math.round(r.height)}`,
    rulerLines: true,
  }]
  yield* pause(rand(0.13, 0.22))
  c.ov = null
}

/**
 * 动作 2：typeReveal —— 打字（不改文本，只揭遮罩）
 * 原版是 `it.shown` 逐字插字符；我们用一个从左往右的 clip 遮罩 +
 * I 型光标沿基线移动，视觉等价，且完全不碰 React 的文字节点。
 */
export function* typeReveal(c: Cursor, it: Item): Generator<number, void, number> {
  const r = it.r
  const target = it.textEl || it.el
  const chars = (target.textContent || '').length
  const N = Math.max(1, chars)
  const k = clamp(70 / N, 0.06, 1)

  c.shape = 'ibeam'
  c.ov = () => [{ t: 'box', b: r }]

  it.shown = 0
  const baseY = r.top + Math.min(r.height * 0.55, 22)
  let budget = 0, i = 0
  while (i < N) {
    const dt = yield 0
    budget += dt
    while (i < N && budget > 0) {
      const ch = (target.textContent || '')[i] || ' '
      let d = rand(BUILD.CHAR_MIN, BUILD.CHAR_MAX)
      if (ch === ' ') d += rand(0, 0.018)
      if (Math.random() < 0.022) d += rand(0.05, 0.12)
      budget -= d * k
      i++
    }
    it.shown = clamp(i / N, 0, 1)
    // 遮罩：左往右揭开
    target.style.clipPath = `inset(0 ${(1 - it.shown) * 100}% 0 0)`
    // I 型光标**平滑跟随**当前字的位置。
    // 直接 c.x = 目标 会一格一格瞬移，看着一顿一顿；
    // 用弹簧收敛（和 moveTo 同一套手感），光标就是"滑"过去的。
    const wantX = r.left + r.width * Math.min(it.shown, 0.98)
    const kFollow = Math.min(1, dt * 18)
    c.x += (wantX - c.x) * kFollow
    c.y += (baseY - c.y) * kFollow
  }
  target.style.clipPath = ''
  c.vx = 0; c.vy = 0
  c.ov = null
  c.shape = 'arrow'
  yield* pause(0.05)
}

/** 动作 3：duplicate —— alt 拖复制（用于重复型行） */
export function spacingBetween(a: DOMRect, b: DOMRect): OverlayItem | null {
  const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left)
  if (oy > 0) {
    const y = Math.max(a.top, b.top) + oy / 2
    const [l, r] = a.left < b.left ? [a, b] : [b, a]
    const gap = r.left - l.right
    if (gap > 2) return { t: 'measure', a: { x: l.right, y }, z: { x: r.left, y }, label: String(Math.round(gap)) }
  } else if (ox > 0) {
    const x = Math.max(a.left, b.left) + ox / 2
    const [t, bt] = a.top < b.top ? [a, b] : [b, a]
    const gap = bt.top - t.bottom
    if (gap > 2) return { t: 'measure', a: { x, y: t.bottom }, z: { x, y: bt.top }, label: String(Math.round(gap)) }
  }
  return null
}

export function* duplicate(
  c: Cursor, srcEl: HTMLElement, dstEl: HTMLElement,
): Generator<number, void, number> {
  const sb = srcEl.getBoundingClientRect()
  const db = dstEl.getBoundingClientRect()
  c.shape = 'arrow'
  const u = {
    x: sb.left + Math.min(sb.width * 0.45, 70) + rand(-8, 8),
    y: sb.top + Math.min(sb.height * 0.45, 30) + rand(-4, 4),
  }
  yield* moveTo(c, u)
  yield* click(c)
  c.ov = () => [{ t: 'box', b: sb, handles: true, badge: `${Math.round(sb.width)} × ${Math.round(sb.height)}` }]
  yield* pause(rand(0.08, 0.14))
  c.shape = 'dup'
  yield* pause(0.08)
  c.press = 1

  dstEl.classList.remove('build-pending')
  dstEl.classList.add('build-vis', 'build-st')
  /* 几何推导：元素自然位置是 db，加 transform=T 后视觉位置是 db+T。
     要"从源行 sb 拖到目标 db"：
       T_start = sb-db = -ox  → 视觉在源头
       T_end   = 0            → 视觉落在目标
     光标从 u.x 走到 u.x+ox，令 p=(c.x-u.x)/ox ∈[0,1]，
       T = -ox + p*ox = (c.x-u.x) - ox
     原版公式写成 ox-(c.x-u.x)，第一帧就把副本甩到错误位置，
     然后又跳回来 —— 这就是看得见的"一顿"。 */
  const ox = db.left - sb.left, oy = db.top - sb.top
  let T = { x: -ox, y: -oy }
  dstEl.style.transform = `translate(${f1(T.x)}px,${f1(T.y)}px)`
  /* 用缓存 db + 当前 T 算边界，不每帧读 getBoundingClientRect() */
  const movedBox = (): DOMRect =>
    new DOMRect(db.left + T.x, db.top + T.y, db.width, db.height)
  c.ov = () => {
    const moving = movedBox()
    return [
      { t: 'box', b: sb, color: 'red' as const },
      { t: 'box', b: moving, color: 'red' as const },
      spacingBetween(sb, moving),
    ].filter(Boolean) as OverlayItem[]
  }

  yield* moveTo(c, { x: u.x + ox, y: u.y + oy }, {
    speed: BUILD.SPEED_DUP, drag: true,
    onStep: () => {
      T = { x: (c.x - u.x) - ox, y: (c.y - u.y) - oy }
      dstEl.style.transform = `translate(${f1(T.x)}px,${f1(T.y)}px)`
    },
  })
  dstEl.style.transform = ''
  dstEl.classList.add('build-settle')
  window.setTimeout(() => dstEl.classList.remove('build-settle'), 380)
  yield* pause(0.08)
  c.shape = 'arrow'
  c.ov = null
  yield* pause(0.08)
}

/** 动作 4：dragGuide —— 从标尺拉参考线，靠近目标吸附 */
export function* dragGuide(
  c: Cursor, axis: 'x' | 'y', pos: number,
  setGuide: (g: { axis: 'x' | 'y'; cur: number; flash: number } | null) => void,
  showRulers: (on: boolean) => void,
): Generator<number, void, number> {
  const W = window.innerWidth, H = window.innerHeight
  showRulers(true)
  const from = () => axis === 'x'
    ? { x: W * rand(0.25, 0.75), y: 10 }
    : { x: 10, y: H * rand(0.3, 0.7) }
  c.shape = 'arrow'
  yield* moveTo(c, from)
  yield* moveTo(c, from, { speed: 3 })
  c.press = 1
  c.shape = axis === 'x' ? 'ew' : 'ns'
  const g = { axis, cur: axis === 'x' ? c.x : c.y, flash: 0 }
  setGuide(g)
  const upd = () => { g.cur = axis === 'x' ? c.x : c.y }
  upd()
  const to = axis === 'x' ? { x: pos, y: c.y + 40 } : { x: c.x + 30, y: pos }
  yield* moveTo(c, to, { speed: BUILD.SPEED_GUIDE, drag: true, onStep: upd })
  if (Math.abs(g.cur - pos) < 40) { g.cur = pos; g.flash = 1 }
  c.shape = 'arrow'
  yield* pause(0.2)
  setGuide(null)
  showRulers(false)
}

/** 动作 5：restyle —— 点一下套最终样式 */
export function* restyle(c: Cursor, el: HTMLElement): Generator<number, void, number> {
  const b = el.getBoundingClientRect()
  c.shape = 'arrow'
  yield* moveTo(c, {
    x: b.left + Math.min(b.width * 0.5, 60) + rand(-6, 6),
    y: b.top + Math.min(b.height * 0.5, 26) + rand(-4, 4),
  })
  yield* click(c)
  c.ov = () => [{
    t: 'box', b, handles: true,
    badge: `${Math.round(b.width)} × ${Math.round(b.height)}`,
  }]
  yield* pause(rand(0.10, 0.16))
  el.classList.remove('build-pending')
  el.classList.add('build-vis', 'build-st')
  yield* pause(0.18)
  c.ov = null
}
