/* ============================================================================
   build/cursor.ts —— 光标与生成器原语（逐行照搬 swarm.js）

   为什么用生成器：swarm.js 的每个动作都是 `function*`，由帧循环 `gen.next(dt)`
   推进。这样"时间"完全由 dt 控制，暂停/加速/跳过都只要改 dt，不需要
   一堆 setTimeout 互相穿插。照搬它，不自己发明调度。
   ============================================================================ */

export const rand = (a: number, b: number) => a + Math.random() * (b - a)
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
export const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
export const f1 = (n: number) => Math.round(n * 10) / 10

export type Point = { x: number; y: number }
export type CursorShape = 'arrow' | 'dup' | 'pen' | 'pen-add' | 'cross' | 'ibeam' | 'ew' | 'ns'

export const HOT: Record<CursorShape, [number, number]> = {
  arrow: [5, 3.5], dup: [5, 3.5], pen: [3, 3], 'pen-add': [3, 3],
  cross: [12, 12], ibeam: [12, 12], ew: [12, 12], ns: [12, 12],
}

/** 原版 SVG 路径数据（swarm.js:78-148） */
const ARROW_D =
  'M4.6 3.9 C4.2 3.1 4.9 2.4 5.7 2.8 L20.6 9.4 C21.5 9.8 21.4 11.1 20.4 11.3 ' +
  'L13.9 12.9 C13.4 13 13 13.4 12.9 13.9 L11.3 20.4 C11.1 21.4 9.8 21.5 9.4 20.6 Z'

function makePath(shape: CursorShape): Path2D {
  const p = new Path2D()
  switch (shape) {
    case 'arrow': case 'dup':
      p.addPath(new Path2D(ARROW_D)); break
    case 'pen': case 'pen-add':
      p.addPath(new Path2D('M17.4 10.6 L20.6 13.8 L13.8 20.6 L10.6 17.4 Z'))
      p.addPath(new Path2D('M3 3 L13.1 6.3 L17.4 10.6 L10.6 17.4 L6.3 13.1 Z'))
      if (shape === 'pen-add') p.addPath(new Path2D('M23 19.5 V26.5 M19.5 23 H26.5'))
      break
    case 'cross':
      p.addPath(new Path2D('M12 3.5 V20.5 M3.5 12 H20.5')); break
    case 'ibeam':
      p.addPath(new Path2D(
        'M8.5 4.5 H10.5 Q12 4.5 12 6 Q12 4.5 13.5 4.5 H15.5 ' +
        'M12 6 V18 M8.5 19.5 H10.5 Q12 19.5 12 18 Q12 19.5 13.5 19.5 H15.5'))
      break
    case 'ew': case 'ns':
      p.addPath(new Path2D('M2.5 12 L7 7.5 V10.4 H17 V7.5 L21.5 12 L17 16.5 V13.6 H7 V16.5 Z'))
      break
  }
  return p
}

export const PATHS: Record<CursorShape, Path2D> = {
  arrow: makePath('arrow'), dup: makePath('dup'),
  pen: makePath('pen'), 'pen-add': makePath('pen-add'),
  cross: makePath('cross'), ibeam: makePath('ibeam'),
  ew: makePath('ew'), ns: makePath('ns'),
}

export const COLORS = [
  '#F24E1E', '#A259FF', '#1ABCFE', '#0ACF83', '#FF7262', '#FFC700',
  '#9747FF', '#E8467C', '#14AE5C', '#0D99FF', '#FF8A00', '#00B5CE',
]
export const NAMES = [
  '检索', '建卡', '铺目录', '填题源', '立家底', '画环',
  '排课', '标注', '核对', '入库', '记笔记', '截图',
]

export type OverlayItem =
  | { t: 'box'; b: DOMRect; handles?: boolean; badge?: string; rulerLines?: boolean; color?: 'red' }
  | { t: 'measure'; a: Point; z: Point; label: string }

export class Cursor {
  id: number
  x: number; y: number
  vx = 0; vy = 0; angle = 0
  press = 0
  shape: CursorShape = 'arrow'
  color: string
  name: string
  gen: Generator<number, void, number> | null = null
  leaving = false
  idleFor = 0
  /** 覆盖层回调：返回这只光标当前要画的选中框 */
  ov: (() => OverlayItem[]) | null = null

  constructor(id: number, x: number, y: number) {
    this.id = id
    this.x = x; this.y = y
    this.color = COLORS[id % COLORS.length]
    this.name = NAMES[id % NAMES.length]
  }
}

/** wait：生成器版 sleep */
export function* pause(t: number): Generator<number, void, number> {
  let left = t
  while (left > 0) left -= yield 0
}

export type MoveOpts = {
  speed?: number
  drag?: boolean
  bend?: number | null
  onStep?: () => void
}

/**
 * moveTo —— 贝塞尔 + 随机弯曲 + 缓动（swarm.js:2575）
 * 距离越远越久；每次随机左右弯一下，所以永不走直线。
 */
export function* moveTo(
  c: Cursor,
  target: Point | (() => Point),
  o: MoveOpts = {},
): Generator<number, void, number> {
  const get = typeof target === 'function' ? target : () => target
  const x0 = c.x, y0 = c.y, p0 = get()
  const dist = Math.hypot(p0.x - x0, p0.y - y0)
  if (dist < 0.5) {
    c.x = p0.x; c.y = p0.y
    o.onStep?.()
    return
  }
  const dur = clamp(0.10 + Math.sqrt(dist) * 0.016, 0.12, 0.65) / (o.speed || 1)
  const bend = (o.bend != null ? o.bend : (Math.random() < 0.5 ? -1 : 1) * rand(0.04, 0.14))
    * Math.min(dist, 600)
  let t = 0
  let px = x0, py = y0
  while (t < dur) {
    const dt = yield 0
    t += dt * 1 // TEMPO 由 director 在喂 dt 时统一乘
    const k = Math.min(1, t / dur)
    const e = (o.drag || k < 0.15) ? easeInOut(k) : easeOut(k)
    const p = get()
    const dx = p.x - x0, dy = p.y - y0, L = Math.hypot(dx, dy) || 1
    const off = Math.sin(Math.PI * e) * bend
    c.x = x0 + dx * e + (-dy / L) * off
    c.y = y0 + dy * e + (dx / L) * off
    // 用真实位移算速度，光标才能朝行进方向转（原版 follow() 的角度逻辑）
    if (dt > 0) {
      c.vx = (c.x - px) / dt
      c.vy = (c.y - py) / dt
    }
    px = c.x; py = c.y
    o.onStep?.()
  }
  const p = get()
  c.x = p.x; c.y = p.y
  c.vx = 0; c.vy = 0
  o.onStep?.()
}

export function* click(c: Cursor): Generator<number, void, number> {
  c.press = 1
  yield* pause(0.07)
}

/** 光标飞出屏幕（原版 leave） */
export function* leaveCursor(c: Cursor, W: number): Generator<number, void, number> {
  const right = c.x > W / 2
  yield* moveTo(c, { x: right ? W + 70 : -70, y: c.y + rand(-40, 40) }, { speed: 0.9 })
}
