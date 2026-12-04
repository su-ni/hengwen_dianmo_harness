/* ============================================================================
   build/director.ts —— 造物时间线（调度 + 帧循环 + 绘制）

   对齐 swarm.js 的 Engine：
     · tasks 表，state: wait / active / done
     · pick() 按距离 + 屏幕位置打分
     · available() 只给"上一个已完成"的复制行派活
     · 每帧 gen.next(dt) 推进
   ============================================================================ */

import { BUILD, agentsFor } from './config'
import {
  Cursor, PATHS, HOT, rand, clamp, f1, moveTo, pause, leaveCursor,
  type CursorShape, type OverlayItem,
} from './cursor'
import {
  applyClip, drawBox, typeReveal, duplicate, dragGuide, restyle,
  type Item,
} from './pull'
import { rulesFor } from './targets'

export type Task = {
  el: HTMLElement
  /** 自己名下的文字元素（不认子元素的） */
  textSpans: HTMLElement[]
  /** 造这块时在 HUD 上说的一句话 */
  say: string
  /** 真工具名 */
  tool: string
  /** 复制型：由上一行 alt-drag 出来 */
  dup: boolean
  /** 大标题：字号逐级放大 */
  grow: boolean
  /** 拉参考线对齐 */
  guide: boolean
  /** 编辑型：双击全选重打（用遮罩表现，不改文本） */
  edit: boolean
  /** 整组一次造：这个任务代表整个列表，children 是组内所有行。
      拖一次框把整组揭开，不一行一行拖。 */
  children?: HTMLElement[]
  y: number
  x: number
  /** 开工时量好的坐标，整个造物过程复用。
      每帧再调 getBoundingClientRect() 会强制同步布局，30 任务 × 10 光标
      ≈ 每帧 300 次 reflow，这是"不丝滑"的头号原因。 */
  r: DOMRect
  state: 'wait' | 'active' | 'done'
}

type Guide = { axis: 'x' | 'y'; cur: number; flash: number } | null

export type DirectorOpts = {
  onHud: (say: string, tool: string, active: number) => void
  onDone: () => void
}

export class BuildDirector {
  private tasks: Task[] = []
  private cursors: Cursor[] = []
  private cvC: HTMLCanvasElement
  private cvO: HTMLCanvasElement
  private ctxC: CanvasRenderingContext2D
  private ctxO: CanvasRenderingContext2D
  private badgeHost: HTMLElement
  private W = 0; private H = 0; private dpr = 1
  private running = false
  private raf = 0
  private timer: number | null = null
  private lastT = 0
  private idleAt = 0
  private guide: Guide = null
  private rulersOn = false
  private watch = new Map<HTMLElement, number>()
  private opts: DirectorOpts
  private destroyed = false
  private finished = false

  constructor(cvC: HTMLCanvasElement, cvO: HTMLCanvasElement, badgeHost: HTMLElement, opts: DirectorOpts) {
    this.cvC = cvC; this.cvO = cvO; this.badgeHost = badgeHost
    this.ctxC = cvC.getContext('2d')!
    this.ctxO = cvO.getContext('2d')!
    this.opts = opts
    this.resize()
  }

  /** 只读探针：不改 DOM，统计某页能登记多少块、各命中什么。
      验证 17 页选择器是否真的找到真实元素。 */
  static probe(root: HTMLElement, page: string): { page: string; total: number; hits: { sel: string; n: number }[] } {
    const marked = root.querySelectorAll('[data-k]').length
    const hits: { sel: string; n: number }[] = []
    if (marked >= 6) return { page, total: marked, hits: [{ sel: '[data-k]', n: marked }] }
    for (const rule of rulesFor(page)) {
      const n = [...root.querySelectorAll<HTMLElement>(rule.sel)]
        .filter(el => el.getBoundingClientRect().height > 4)
        .slice(0, rule.max ?? 8).length
      if (n) hits.push({ sel: rule.sel, n })
    }
    return { page, total: marked + hits.reduce((a, b) => a + b.n, 0), hits }
  }

  /** 从真实 DOM 收集任务。
      优先用页面里手工打的 data-k（精确）；元素太少时，按 targets.ts 的
      选择器表补充登记（运行时找真实 DOM，不改页面源码）。 */
  collect(root: HTMLElement, page = ''): void {
    const nodes = [...root.querySelectorAll<HTMLElement>('[data-k]')]
    const own = (el: HTMLElement) =>
      [...el.querySelectorAll<HTMLElement>('[data-x]')].filter(s => s.closest('[data-k]') === el)

    const make = (el: HTMLElement, o: Partial<Task> = {}): Task => {
      const r = el.getBoundingClientRect()
      return {
        el, textSpans: own(el),
        say: el.dataset.say || o.say || '',
        tool: el.dataset.tool || o.tool || '',
        dup: el.dataset.dup === '1' || !!o.dup,
        grow: el.dataset.grow === '1' || !!o.grow,
        guide: el.dataset.guide === '1' || !!o.guide,
        edit: el.dataset.edit === '1',
        y: r.top, x: r.left, r,
        state: 'wait' as const,
      }
    }

    this.tasks = nodes.map(el => make(el))

    // 手工标记不够 6 块时，用选择器表补（大部分页面走这条路）
    if (this.tasks.length < 6) {
      const seen = new Set(nodes)
      for (const rule of rulesFor(page)) {
        const hits = [...root.querySelectorAll<HTMLElement>(rule.sel)]
          .filter(el => !seen.has(el) && el.getBoundingClientRect().height > 4)
          .slice(0, rule.max ?? 8)
        if (!hits.length) continue

        /* 列表组：整组只登记 1 个任务，代表元素取这些行的公共父容器。
           造的时候拖一次框，children 一起揭开 —— 不一行一只鼠标拖。 */
        if (rule.group && hits.length > 1) {
          const parent = (hits[0].parentElement as HTMLElement) || hits[0]
          const pr = parent.getBoundingClientRect()
          const t = make(parent, {
            say: `${rule.say}（${hits.length} 项整组一次）`,
            tool: rule.tool, guide: rule.guide,
          })
          t.children = hits
          // 组内每行先隐身，等整组拖框时一起揭开
          for (const h of hits) {
            seen.add(h)
            h.classList.add('build-pending')
            h.classList.remove('build-vis', 'build-st')
          }
          this.tasks.push(t)
          continue
        }

        for (let i = 0; i < hits.length; i++) {
          const el = hits[i]
          seen.add(el)
          const t = make(el, {
            say: rule.say, tool: rule.tool,
            dup: !!rule.dup && i > 0, grow: rule.grow, guide: rule.guide,
          })
          // 选择器命中的块没有 data-x，就按规则找文字子节点揭幕
          if (!t.textSpans.length && rule.text !== undefined) {
            const ts = rule.text
              ? [...el.querySelectorAll<HTMLElement>(rule.text)]
              : [el]
            t.textSpans = ts.filter(s => s.getBoundingClientRect().height > 2)
          }
          this.tasks.push(t)
        }
      }
    }
    this.tasks.sort((a, b) => Math.abs(a.y - b.y) < 24 ? a.x - b.x : a.y - b.y)
  }

  private resize(): void {
    this.W = window.innerWidth; this.H = window.innerHeight
    this.dpr = Math.min(window.devicePixelRatio || 1, BUILD.DPR_CAP)
    for (const cv of [this.cvC, this.cvO]) {
      cv.width = Math.round(this.W * this.dpr)
      cv.height = Math.round(this.H * this.dpr)
      cv.style.width = this.W + 'px'
      cv.style.height = this.H + 'px'
    }
    this.ctxC.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    this.ctxO.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    if (this.rulersOn) this.buildRulers()
  }

  /** 开始一次造物 */
  start(root: HTMLElement, page = ''): void {
    if (!BUILD.ENABLED || this.destroyed) { this.opts.onDone(); return }
    this.collect(root, page)
    // 记录原始高度：文字被遮罩时不能让元素塌成 0 高
    // （真实 React 页面里文字是原文，不会塌，但保险起见仍记一遍）
    for (const t of this.tasks) {
      if (!t.el.dataset.h0) {
        const r = t.el.getBoundingClientRect()
        if (r.height > 0) t.el.dataset.h0 = String(Math.round(r.height))
      }
    }
    // 全部先隐身（不改文字！）
    for (const t of this.tasks) {
      t.el.classList.add('build-pending')
      t.el.classList.remove('build-vis', 'build-st', 'build-settle', 'build-selall')
      t.el.style.clipPath = ''
    }

    const n = agentsFor(this.tasks.length) + BUILD.AG_SPARE
    this.cursors = []
    for (let i = 0; i < n; i++) {
      const left = i % 2 === 0
      this.cursors.push(new Cursor(i,
        left ? -40 - rand(0, 140) : this.W + 40 + rand(0, 140),
        this.H * rand(0.15, 0.85)))
    }

    this.running = true
    this.finished = false
    this.idleAt = 0
    this.lastT = performance.now()
    this.opts.onHud('开始建这一页', '', 0)
    /* 只留一条时钟（RAF）。后台标签页里 RAF 会被浏览器暂停 —— 这是对的，
       人看不见就不该偷偷把动画演完；回到前台时 RAF 自然恢复，
       step 里 dt 被 clamp 到 0.05，不会一帧跳到底。 */
    const loop = (t: number) => {
      if (this.destroyed) return
      this.step(t)
      this.raf = requestAnimationFrame(loop)
    }
    this.raf = requestAnimationFrame(loop)
  }

  /** 跳过：全部瞬间到位 */
  skip(): void {
    for (const t of this.tasks) this.finishTask(t, true)
    this.stop()
    this.opts.onDone()
  }

  stop(): void {
    this.running = false
    if (this.raf) cancelAnimationFrame(this.raf)
    if (this.timer) window.clearInterval(this.timer)
    this.raf = 0; this.timer = null
  }

  destroy(): void {
    this.destroyed = true
    this.stop()
    for (const t of this.tasks) this.finishTask(t, true)
    this.ctxO.clearRect(0, 0, this.W, this.H)
    this.ctxC.clearRect(0, 0, this.W, this.H)
    this.badgeHost.innerHTML = ''
  }

  /** 把一个任务收尾（恢复成正常页面） */
  private finishTask(t: Task, instant = false): void {
    t.el.classList.add('build-vis', 'build-st')
    t.el.classList.remove('build-pending', 'build-settle', 'build-selall')
    t.el.style.clipPath = ''
    t.el.style.minHeight = ''
    for (const sp of t.textSpans) sp.style.clipPath = ''
    t.state = 'done'
    this.watch.delete(t.el)
    if (!instant) {
      const c = this.cursors.find(c => c.gen && this.taskOf(c) === t)
      if (c) { c.gen = null }
    }
  }

  private taskOf(c: Cursor): Task | undefined {
    return this.tasks.find(t => t.state === 'active' && this.cursorTask.get(c) === t)
  }
  private cursorTask = new Map<Cursor, Task>()

  /** 派活：距离 + 屏幕位置打分（对齐原版 pick） */
  private pick(c: Cursor): Task | null {
    let best: Task | null = null, bestS = Infinity
    for (const t of this.tasks) {
      if (t.state !== 'wait' || t.dup) continue
      const r = t.r          // 缓存坐标，不碰 DOM
      if (r.bottom < -300 || r.top > this.H + 300) continue
      const d = Math.hypot(r.left + r.width / 2 - c.x, r.top + r.height / 2 - c.y)
      const s = d + Math.abs(r.top) * 0.5
      if (s < bestS) { bestS = s; best = t }
    }
    return best
  }

  private alloc(c: Cursor): void {
    if (this.cursorTask.has(c) || c.gen || c.leaving) return
    if (this.cursors.filter(x => this.cursorTask.has(x)).length >= agentsFor(this.tasks.length)) return
    const t = this.pick(c)
    if (!t) return
    t.state = 'active'
    this.cursorTask.set(c, t)
    c.gen = this.runTask(c, t)
    this.opts.onHud(t.say, t.tool, this.cursors.filter(x => this.cursorTask.has(x)).length)
  }

  /** 一个任务的完整造法 */
  private *runTask(c: Cursor, t: Task): Generator<number, void, number> {
    const el = t.el
    /* 只在元素确实落在视口外时才滚动。每个任务都 scrollIntoView
       会让页面反复跳一下，这是"不丝滑"的第二个原因。 */
    if (t.r.top < 0 || t.r.bottom > this.H - 10) {
      el.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
    yield* pause(0.02)

    // 参考线：从标尺拉出来，吸到这一块的左边 / 上边
    if (t.guide) {
      yield* dragGuide(c, 'x', Math.round(t.r.left), g => this.guide = g, on => this.showRulers(on))
      yield* dragGuide(c, 'y', Math.round(t.r.top), g => this.guide = g, on => this.showRulers(on))
    }

    if (!t.textSpans.length) {
      /* 列表组：一次拖框把整组揭开，不一行一只鼠标拖。 */
      const kids = t.children
      yield* drawBox(c, { el, r: t.r, draw: null },
        {
          ruler: !kids && Math.random() < 0.4,
          showRulers: on => this.showRulers(on),
          onReveal: kids ? (frac) => {
            for (let i = 0; i < kids.length; i++) {
              if (frac >= (i + 1) / kids.length) {
                kids[i].classList.remove('build-pending')
                kids[i].classList.add('build-vis', 'build-st')
              }
            }
          } : undefined,
        })
      if (kids) for (const h of kids) {
        h.classList.remove('build-pending')
        h.classList.add('build-vis', 'build-st')
      }
      yield* restyle(c, el)
      this.done(c, t)
      return
    }

    // 文字块：先拖空框 → 套样式 → 逐段"打字"（只揭遮罩，不改文本）
    yield* drawBox(c, { el, r: t.r, draw: null },
      { ruler: t.grow, showRulers: on => this.showRulers(on) })
    el.classList.add('build-st')

    for (const sp of t.textSpans) {
      const r = sp.getBoundingClientRect()
      if (r.width < 1 || r.height < 1) continue
      c.shape = 'cross'
      yield* moveTo(c, { x: r.left, y: r.top })
      yield* typeReveal(c, { el: sp, r, draw: null, textEl: sp })
    }

    if (t.grow) {
      const base = parseFloat(getComputedStyle(el).fontSize) || 42
      const steps = [24, 32, 40, 48, 56, 64, 72].filter(s => s < base && s > 18)
      el.style.fontSize = Math.min(base, 18) + 'px'
      for (const s of [...steps, base]) { yield* pause(0.05); el.style.fontSize = s + 'px' }
      el.style.fontSize = ''
      yield* pause(0.08)
    }

    // 编辑型：双击全选再重打一遍（视觉上是遮罩重扫，不动文本）
    if (t.edit && t.textSpans.length) {
      const sp = t.textSpans[0]
      const b = sp.getBoundingClientRect()
      c.shape = 'arrow'
      yield* moveTo(c, { x: b.left + Math.min(b.width * 0.5, 50), y: b.top + Math.min(b.height, 22) * 0.55 })
      yield* pause(0.06)
      sp.classList.add('build-selall')
      c.ov = () => [{ t: 'box', b }]
      yield* pause(0.18)
      sp.classList.remove('build-selall')
      yield* typeReveal(c, { el: sp, r: b, draw: null, textEl: sp })
    }

    this.done(c, t)
  }

  private done(c: Cursor, t: Task): void {
    t.el.style.minHeight = ''
    t.state = 'done'
    this.cursorTask.delete(c)
    this.watch.delete(t.el)
  }

  /** 复制型任务：源行造完后，派一只手做 alt-drag（一次只派一个，防抢源） */
  private allocDup(): void {
    const waiting = this.tasks.filter(t => t.state === 'wait' && t.dup)
    if (!waiting.length) return
    if (this.tasks.some(t => t.state === 'active' && t.dup)) return
    for (const t of waiting) {
      const tr = t.r
      // 「前一个」不能只看 top —— 横排的元素 top 全相同。
      const before = (r: DOMRect) =>
        (r.top < tr.top - 4) || (Math.abs(r.top - tr.top) <= 4 && r.left < tr.left)
      const src = this.tasks.filter(x =>
        x.state === 'done' && x.el.parentElement === t.el.parentElement && before(x.r))
        .sort((a, b) => (b.r.top - a.r.top) || (b.r.left - a.r.left))[0]
      if (!src) continue
      const free = this.cursors.find(c => !c.gen && !c.leaving && !this.cursorTask.has(c))
      if (!free) return
      t.state = 'active'
      this.cursorTask.set(free, t)
      free.gen = this.runDup(free, t, src)
      this.opts.onHud('把上一行复制下来，再拖到位', 'duplicate',
        this.cursors.filter(x => this.cursorTask.has(x)).length)
      return
    }
  }

  private *runDup(c: Cursor, t: Task, src: Task): Generator<number, void, number> {
    yield* duplicate(c, src.el, t.el)
    this.done(c, t)
  }

  /** 调试/自动化截图用：把动画同步推进指定的模拟秒数，然后停住。
   *  后台标签页里 RAF 会被暂停，截图工具看不到过程，这个方法让验证可行。
   *  正常使用时不会调用。 */
  advanceFor(seconds: number): void {
    const dt = 0.016 * BUILD.TEMPO
    const steps = Math.round(seconds / 0.016)
    for (let i = 0; i < steps; i++) this.tick(dt)
  }

  /** 手动推进一帧（不经过 RAF / 不重绘之外的调度） */
  private tick(dt: number): void {
    if (!this.running || this.destroyed) return
    for (const c of this.cursors) {
      if (c.gen) {
        try {
          const r = c.gen.next(dt)
          if (r.done) { c.gen = null; c.idleFor = 0 }
        } catch (e) {
          c.gen = null
          const t = this.cursorTask.get(c)
          if (t) this.finishTask(t, true)
          console.warn('[build] task generator failed', e)
        }
      } else if (!c.leaving) {
        this.alloc(c)
      }
    }
    this.allocDup()
    /* 看门狗（跟 step 一致）：单个任务 active 太久强制收尾，防死锁 */
    const nowT = performance.now()
    for (const t of this.tasks) {
      if (t.state !== 'active') { this.watch.delete(t.el); continue }
      const t0 = this.watch.get(t.el)
      if (!t0) this.watch.set(t.el, nowT)
      else if (nowT - t0 > BUILD.WATCHDOG_MS) {
        const c = this.cursors.find(c => this.cursorTask.get(c) === t)
        if (c) { c.gen = null; this.cursorTask.delete(c) }
        this.finishTask(t, true)
      }
    }
    this.drawOverlay()
    this.drawCursors()
    if (this.tasks.every(t => t.state === 'done')) {
      this.running = false
      /* 调试推进也要走收场，否则巡游翻页不会触发。
         正常 RAF 走 step()（它有自己的 idle 判定），不会重复调：
         step 里一旦 onDone 就把 running 置 false，tick 里这行也就不会再进。 */
      this.finish()
    }
  }

  /** 收场：只调一次 onDone */
  private finish(): void {
    if (this.destroyed || this.finished) return
    this.finished = true
    this.opts.onDone()
  }

  /** 帧推进 */
  private step(now: number): void {
    if (!this.running || this.destroyed) return
    const raw = (now - this.lastT) / 1000
    if (raw < 0.008 && raw > 0) return   // 同一帧被 RAF 与 interval 重复触发
    this.lastT = now
    const dt = Math.min(0.05, Math.max(0.008, raw)) * BUILD.TEMPO

    for (const c of this.cursors) {
      if (c.gen) {
        try {
          const r = c.gen.next(dt)
          if (r.done) { c.gen = null; c.idleFor = 0 }
        } catch (e) {
          // 单个生成器异常不能拖垮整页
          c.gen = null
          const t = this.cursorTask.get(c)
          if (t) this.finishTask(t, true)
          console.warn('[build] task generator failed', e)
        }
      } else if (!c.leaving) {
        c.idleFor += dt
        this.alloc(c)
        if (!this.cursorTask.has(c) && c.idleFor > 2.2 &&
            this.cursors.filter(x => !x.leaving).length > agentsFor(this.tasks.length)) {
          c.leaving = true
          c.gen = leaveCursor(c, this.W)
        }
      }
    }

    this.allocDup()

    // 看门狗：某个任务 active 太久就强制收尾，否则整页永远翻不过去
    for (const t of this.tasks) {
      if (t.state !== 'active') { this.watch.delete(t.el); continue }
      const t0 = this.watch.get(t.el)
      if (!t0) this.watch.set(t.el, now)
      else if (now - t0 > BUILD.WATCHDOG_MS) {
        const c = this.cursors.find(c => this.cursorTask.get(c) === t)
        if (c) { c.gen = null; this.cursorTask.delete(c) }
        this.finishTask(t, true)
      }
    }

    // 光标角度跟速度、按下衰减
    for (const c of this.cursors) {
      if (Math.hypot(c.vx, c.vy) > 30) {
        const d = ((((Math.atan2(c.vy, c.vx) * 180 / Math.PI + 128 - c.angle + 540) % 360) + 360) % 360) - 180
        c.angle += d * Math.min(1, dt * 8)
      }
      c.press = Math.max(0, c.press - dt * 6)
    }

    this.drawOverlay()
    this.drawCursors()

    if (this.tasks.every(t => t.state === 'done')) {
      if (!this.idleAt) this.idleAt = now
      if (now - this.idleAt > BUILD.IDLE_MS) {
        this.running = false
        this.finish()
      }
    }
  }

  // ---------------- 绘制 ----------------
  private showRulers(on: boolean): void {
    this.rulersOn = on
    document.body.classList.toggle('build-rulers-on', on)
    if (on) this.buildRulers()
  }

  private buildRulers(): void {
    const step = 100
    let u = '', a = ''
    for (let x = 0; x < this.W; x += step) {
      u += `<line x1="${x}" x2="${x}" y1="13" y2="20" stroke="#5E5E5E"/>`
      u += `<text x="${x + 3}" y="11" fill="#7A7A7A" font-size="9" font-family="ui-monospace">${x}</text>`
    }
    for (let y = 0; y < this.H; y += step) {
      a += `<line y1="${y}" y2="${y}" x1="13" x2="20" stroke="#5E5E5E"/>`
      a += `<text x="3" y="${y + 9}" fill="#7A7A7A" font-size="9" font-family="ui-monospace">${y}</text>`
    }
    const t = document.getElementById('build-ruler-t')
    const l = document.getElementById('build-ruler-l')
    if (t) t.innerHTML = `<svg width="${this.W}" height="20">${u}</svg>`
    if (l) l.innerHTML = `<svg width="20" height="${this.H}">${a}</svg>`
  }

  private drawOverlay(): void {
    const x = this.ctxO
    x.clearRect(0, 0, this.W, this.H)
    const badges: string[] = []

    if (this.guide) {
      const g = this.guide
      x.strokeStyle = '#F24822'
      x.lineWidth = 1 + g.flash
      x.beginPath()
      if (g.axis === 'x') { x.moveTo(g.cur, 0); x.lineTo(g.cur, this.H) }
      else { x.moveTo(0, g.cur); x.lineTo(this.W, g.cur) }
      x.stroke()
    }

    for (const c of this.cursors) {
      if (!c.ov) continue
      for (const v of c.ov()) {
        if (!v) continue
        if (v.t === 'box') {
          const b = v.b
          const col = v.color === 'red' ? '#F24822' : '#0D99FF'
          x.strokeStyle = col; x.lineWidth = 1
          x.strokeRect(f1(b.left), f1(b.top), f1(b.width), f1(b.height))
          if (v.rulerLines) {
            x.save(); x.strokeStyle = '#0D99FF'; x.setLineDash([2, 2])
            x.beginPath()
            x.moveTo(20, b.top + b.height / 2); x.lineTo(b.left, b.top + b.height / 2)
            x.moveTo(b.left + b.width / 2, 20); x.lineTo(b.left + b.width / 2, b.top)
            x.stroke(); x.restore()
          }
          if (v.handles) {
            x.fillStyle = '#fff'; x.strokeStyle = col; x.lineWidth = 1
            for (const [hx, hy] of [[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]]) {
              x.fillRect(f1(hx - 3.5), f1(hy - 3.5), 7, 7)
              x.strokeRect(f1(hx - 3.5), f1(hy - 3.5), 7, 7)
            }
          }
          if (v.badge && b.width > 2)
            badges.push(`<div class="build-badge" style="left:${f1(b.left + b.width / 2)}px;top:${f1(b.bottom + 8)}px;background:${col}">${v.badge}</div>`)
        } else {
          x.strokeStyle = '#F24822'; x.lineWidth = 1
          x.beginPath(); x.moveTo(v.a.x, v.a.y); x.lineTo(v.z.x, v.z.y); x.stroke()
          const horiz = Math.abs(v.a.y - v.z.y) < 1
          badges.push(`<div class="build-badge" style="left:${f1(horiz ? (v.a.x + v.z.x) / 2 : v.a.x + 18)}px;top:${f1(horiz ? v.a.y + 8 : (v.a.y + v.z.y) / 2 - 9)}px;background:#F24822">${v.label}</div>`)
        }
      }
    }
    const html = badges.join('')
    if (html !== this.badgeHost._h) { this.badgeHost.innerHTML = html; this.badgeHost._h = html }
  }

  private drawCursors(): void {
    const x = this.ctxC
    x.clearRect(0, 0, this.W, this.H)
    for (const c of this.cursors) {
      if (!this.cursorTask.has(c) && !c.gen && !c.leaving) continue
      x.save()
      x.translate(c.x, c.y)
      const s = 1 - c.press * 0.12
      x.scale(s, s)
      if (c.press > 0) {
        x.globalAlpha = c.press * 0.35
        x.strokeStyle = c.color; x.lineWidth = 1.2
        x.beginPath(); x.arc(0, 6, 8 + (1 - c.press) * 14, 0, 7); x.stroke()
        x.globalAlpha = 1
      }
      const p = PATHS[c.shape] || PATHS.arrow
      const [hx, hy] = HOT[c.shape] || HOT.arrow
      x.translate(-hx, -hy)
      x.fillStyle = c.color; x.strokeStyle = '#fff'; x.lineWidth = 1.3
      x.fill(p); x.stroke(p)
      x.restore()
      x.globalAlpha = 0.5
      x.fillStyle = c.color
      x.font = '600 8.5px system-ui'
      x.fillText(c.name, c.x + 13, c.y + 24)
      x.globalAlpha = 1
    }
  }
}

declare global {
  interface HTMLElement { _h?: string }
}
