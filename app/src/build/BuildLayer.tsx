/* ============================================================================
   build/BuildLayer.tsx —— 造物层宿主（React 外壳）

   只做三件事：挂两块 canvas、驱动 director、提供 HUD / 跳过。
   所有动画在 director 里跑，不进 React state（每帧 setState 会掉帧）。
   ============================================================================ */

import { useEffect, useRef, useState } from 'react'
import { BuildDirector } from './director'
import { BUILD } from './config'
import { onLive, exposeLiveBus, type LiveEvent } from './liveBus'
import { tourInfo } from './tour'

type Props = {
  /** 是否要演这一次 */
  active: boolean
  /** 造完 / 跳过之后的回调 */
  onDone?: () => void
  /** 当前页（决定用哪套选择器规则）；不传就从地址栏取 */
  page?: string
  /** 触发序号：变了就重开一次，即使 active 没变 */
  nonce?: number
}

/** 当前页名，跟 App.tsx 的 hash 路由同一个口径 */
function currentPage(): string {
  return (location.hash || '').replace('#', '').split('?')[0] || 'index'
}

/** 创建一个 director 并开跑。active 触发和全局强制事件都走这里。 */
function launch(
  cvC: HTMLCanvasElement, cvO: HTMLCanvasElement, badge: HTMLDivElement,
  setHud: (h: { say: string; tool: string; n: number }) => void,
  setOn: (v: boolean) => void,
  onDone?: () => void,
  page = '',
): BuildDirector {
  const root = document.querySelector<HTMLElement>('.content .pagein, .content')!
  const d = new BuildDirector(cvC, cvO, badge, {
    onHud: (say, tool, n) => setHud({ say, tool, n }),
    onDone: () => {
      setOn(false)
      document.body.classList.remove('build-rulers-on')
      onDone?.()
    },
  })
  setOn(true)
  d.start(root, page)
  return d
}

export function BuildLayer({ active, onDone, page, nonce = 0 }: Props) {
  const cvCRef = useRef<HTMLCanvasElement>(null)
  const cvORef = useRef<HTMLCanvasElement>(null)
  const badgeRef = useRef<HTMLDivElement>(null)
  const dirRef = useRef<BuildDirector | null>(null)
  const [hud, setHud] = useState({ say: '', tool: '', n: 0 })
  const [on, setOn] = useState(false)
  /** 施工条上的当前真工具（面板已删，只保留这一个显示位） */
  const [liveNow, setLiveNow] = useState<LiveEvent | null>(null)

  /* 订阅真实 SSE 工具事件。
     ★ 只驱动"显示"，不驱动造物节奏 —— 造物是满页面整页造（用户定过）。 */
  useEffect(() => {
    exposeLiveBus()
    return onLive((e) => {
      if (e.name) setLiveNow(e)
    })
  }, [])

  /* 小窗里的完整会话有几万像素，Chat 自己挂载时那次 scrollTop 会被
     异步加载的历史覆盖掉，结果停在最旧一条。监听 chat-body 子树变化，
     内容稳定后滚到底；只滚一次，之后交给 Chat 自己的 bodyRef 逻辑。 */
  useEffect(() => {
    let done = false
    let timer = 0
    const mo = new MutationObserver(() => {
      if (done) return
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const b = document.querySelector<HTMLElement>('.build-mini-host .chat-body')
        /* 小窗还没挂、或历史还没加载完（scrollHeight 接近容器高）就先不动，
           保持观察，等下一批 DOM 变化再试。只有真的滚成功才断开。 */
        if (!b || b.scrollHeight <= b.clientHeight + 20) return
        b.scrollTop = b.scrollHeight
        done = true
        mo.disconnect()
      }, 180)
    })
    mo.observe(document.body, { childList: true, subtree: true })
    return () => { mo.disconnect(); window.clearTimeout(timer) }
  }, [])

  /* 全局强制重演通道：不依赖 React 状态时序，后台标签页 / StrictMode 都可靠。
     控制台执行 window.__buildForce() 即可（原先还额外监听 sd:build-force 事件，
     但全仓没有任何地方派发它，已删；调试口本身保留）。 */
  useEffect(() => {
    const force = () => {
      const cvC = cvCRef.current, cvO = cvORef.current, badge = badgeRef.current
      if (!cvC || !cvO || !badge) return
      dirRef.current?.destroy()
      setOn(true)   // 调试口必须显式亮 HUD（launch 内的 setOn 可能被同批 state 覆盖）
      dirRef.current = launch(cvC, cvO, badge, setHud, setOn, undefined, currentPage())
      ;(window as any).__buildDir = dirRef.current
      ;(window as any).__buildAdvance = (sec: number) => dirRef.current?.advanceFor(sec)
      document.body.dataset.buildEffect = 'forced'
    }
    ;(window as any).__buildForce = force
    ;(window as any).__buildProbe = (p: string) => {
      const root = document.querySelector<HTMLElement>('.content .pagein, .content')
      return root ? BuildDirector.probe(root, p || currentPage()) : null
    }
    return () => {
      delete (window as any).__buildForce
    }
  }, [])

  /* active 触发的自动造物 */
  useEffect(() => {
    if (!active) return
    if (BUILD.RESPECT_REDUCED_MOTION &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      onDone?.()
      return
    }
    const cvC = cvCRef.current, cvO = cvORef.current, badge = badgeRef.current
    const root = document.querySelector<HTMLElement>('.content .pagein, .content')
    if (!cvC || !cvO || !badge || !root) { onDone?.(); return }

    // 后台标签页里 requestAnimationFrame 会被完全暂停，所以创建 director
    // 用 setTimeout 兜底（它不会被暂停），只把"量坐标"稍微延后一点。
    let booted = false
    const boot = () => {
      if (booted || !cvC.isConnected) return
      booted = true
      dirRef.current?.destroy()
      /* 用当前 hash 而不是闭包里的 page —— 批准时会切页，
         闭包里的 page 可能是切页前的值。 */
      dirRef.current = launch(cvC, cvO, badge, setHud, setOn, onDone, currentPage())
      ;(window as any).__buildDir = dirRef.current
      ;(window as any).__buildAdvance = (sec: number) => dirRef.current?.advanceFor(sec)
      document.body.dataset.buildEffect = 'started'
    }
    const timerId = window.setTimeout(boot, 60)
    const raf = requestAnimationFrame(boot)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(timerId)
      dirRef.current?.destroy()
      dirRef.current = null
      document.body.classList.remove('build-rulers-on')
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, nonce])

  const skip = () => dirRef.current?.skip()

  return (
    <>
      <div id="build-ruler-t" className="build-ruler build-ruler-t" aria-hidden />
      <div id="build-ruler-l" className="build-ruler build-ruler-l" aria-hidden />
      <div ref={badgeRef} className="build-badges" aria-hidden />
      <canvas ref={cvORef} className="build-canvas build-canvas-o" aria-hidden />
      <canvas ref={cvCRef} className="build-canvas build-canvas-c" aria-hidden />
      {on ? (
        <>
        <div className="build-hud" role="status">
          <span className="build-hud-dot" />
          <span className="build-hud-n">{hud.n}</span>
          {tourInfo().active ? (
            <span className="build-hud-tour" title={
              tourInfo().source === 'model' ? '页序由模型判断'
                : tourInfo().source === 'rules' ? '页序由规则推的（本机没接模型）'
                  : '默认全量页序'
            }>
              {tourInfo().index + 1}/{tourInfo().total}
              {tourInfo().source === 'rules' ? ' ·规则' : tourInfo().source === 'model' ? ' ·模型' : ''}
            </span>
          ) : null}
          <span className="build-hud-say">{hud.say}</span>
          {/* 优先显示真实 SSE 工具名；没跑工具时用登记表里的来源名 */}
          {liveNow && (liveNow.t === 'run' || liveNow.t === 'tool') ? (
            <span className="build-hud-tool live" title="真实工具事件">
              {liveNow.t === 'run' ? '▸ ' : '✓ '}{liveNow.name}
              {liveNow.ms ? ` ${liveNow.ms}ms` : ''}
            </span>
          ) : hud.tool ? (
            <span className="build-hud-tool">{hud.tool}</span>
          ) : null}
          <span className="build-hud-sp" />
          <button className="build-hud-skip" onClick={skip}>跳过</button>
        </div>
        </>
      ) : null}
      {/* 工具流水面板已按用户要求删除：它固定在左上，正好压住工作区大标题。
          真工具名仍显示在施工条 HUD 上（.build-hud-tool.live），信息没丢。 */}
    </>
  )
}
