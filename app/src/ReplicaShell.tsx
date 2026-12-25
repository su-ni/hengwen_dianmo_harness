/* ReplicaShell —— v15 拼贴工作台设计稿的 React 复刻壳（真组件版）
   24 屏全是 React 组件（src/replica-screens/*），与壳共享同一个 document 和路由状态，
   没有 iframe、没有静态 HTML 套壳。侧栏/顶栏是 React 组件，点击走 React 路由。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import './replica-base.css'
import './replica.css'
import './replica-motion.css'
import './replica-transition.css'
import { SCREENS } from './replica-screens/index'

type Item = { id: string; file: string; name: string; icon: string }

const ICONS: Record<string, string> = {
  home: '<path d="M3 10.8 12 3l9 7.8"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-5.5h5V20"/>',
  overview: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  today: '<circle cx="12" cy="12" r="3.6"/><path d="M12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M19.1 4.9l-1.6 1.6M6.5 17.5l-1.6 1.6"/>',
  classroom: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>',
  practice: '<path d="M4 19.5 8.5 15 19 4.5a2 2 0 0 1 3 3L11.5 18 4 19.5z"/><path d="M14.6 6.4l3 3"/>',
  library: '<path d="M5 4h14v16H5z"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  stats: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  chat: '<path d="M12 2l2.1 6.1L20.5 10l-6.4 1.9L12 18l-2.1-6.1L3.5 10l6.4-1.9z"/>',
  guide: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 1 1 4.2 2.1c-1 .8-1.7 1.2-1.7 2.4M12 17.2v.1"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/>',
}

const GROUPS: { label: string; items: Item[] }[] = [
  { label: '开始', items: [
    { id: 'home', file: 'home.html', name: '首页', icon: 'home' },
    { id: 'overview', file: 'overview.html', name: '工作区首页', icon: 'overview' },
    { id: 'today', file: 'today.html', name: '今日', icon: 'today' },
  ] },
  { label: '学习', items: [
    { id: 'classroom', file: 'classroom.html', name: '课堂', icon: 'classroom' },
    { id: 'practice', file: 'practice.html', name: '练习', icon: 'practice' },
    { id: 'library', file: 'library.html', name: '资料', icon: 'library' },
  ] },
  { label: '工作台', items: [
    { id: 'plan', file: 'plan.html', name: '计划', icon: 'plan' },
    { id: 'stats', file: 'stats.html', name: '数据', icon: 'stats' },
  ] },
]

function Ico({ n }: { n: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: ICONS[n] || ICONS.overview }} />
}

function readScreen(): string {
  const h = (location.hash || '').replace(/^#/, '').replace(/^replica\//, '')
  return SCREENS[h] ? h : 'overview.html'
}

/* ============================================================
   「承上启下」共享接力 —— v15 拼贴工作台
   不再让整屏 root 截图像帘子一样从矩形扫出来。
   主路径：被点的那张纸 -> 目标页里对应的下一块纸，用同一个 view-transition-name: vt-relay 由浏览器做 rect 形变。
   三对本来就同物的静态共享（lesson / map / question）继续保留。
   root 只在后面做很轻的接力垫场（旧页 .985 下沉，新页淡入），不做 clip。
   ============================================================ */
type PpMode = { mode: 'shared' | 'relay' | 'none'; share?: string }

/* 只有这三对同名「纸」才挂 view-transition-name（exact pair，否则不挂） */
const SM_SHARED: Record<string, string> = {
  'overview.html>classroom.html': 'lesson', 'today.html>classroom.html': 'lesson',
  'classroom.html>overview.html': 'lesson', 'classroom.html>today.html': 'lesson',
  'maps.html>canvas.html': 'map', 'canvas.html>maps.html': 'map',
  'practice.html>explain.html': 'question', 'explain.html>practice.html': 'question',
}

/* 目标页的「接力落点」：被点的对象变成这一块（同一主题的下一张纸）。
   没有就落回 .page-head。全部用可见元素（.ph-title 已隐藏，不能当落点）。 */
const LANDING: Record<string, string> = {
  'today.html': '.td-hero', 'classroom.html': '.cl-player', 'practice.html': '.pr-q',
  'library.html': '.li-grid', 'plan.html': '.pl-stats', 'stats.html': '.st-kpis', 'chat.html': '.ch-room',
  'course.html': '.co-continue', 'courses.html': '.cs-grid', 'maps.html': '.mp-grid',
  'canvas.html': '.cv-canvas', 'wrong.html': '.wr-main', 'exam.html': '.ex-wrap',
  'vocab.html': '.vc-main', 'explain.html': '.ex-sum', 'shots.html': '.sh-grid',
  'writing.html': '.wr-grid', 'halo.html': '.hl-field', 'skills.html': '.sk-board',
  'settings.html': '.st-grid', 'search.html': '.ss-panel', 'guide.html': '.gd-steps',
  'overview.html': '.ov-grid', 'home.html': '.hm-main',
}
function ppFor(from: string, to: string): PpMode {
  if (!from || !to || from === to) return { mode: 'none' }
  const sh = SM_SHARED[from + '>' + to]
  if (sh) return { mode: 'shared', share: sh }
  return { mode: 'relay' }
}

export function ReplicaShell() {
  const [screen, setScreen] = useState(readScreen)
  const mainRef = useRef<HTMLElement>(null)
  const vpRef = useRef<HTMLDivElement>(null)
  const screenRef = useRef(screen)
  const lastClickEl = useRef<HTMLElement | null>(null)
  const relayEls = useRef<HTMLElement[]>([])
  const [scale, setScale] = useState(1)

  useEffect(() => { screenRef.current = screen }, [screen])
  useEffect(() => {
    const onAnyClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('a, button, [role="button"]') as HTMLElement | null
      if (el) lastClickEl.current = el
    }
    document.addEventListener('click', onAnyClick, true)
    return () => document.removeEventListener('click', onAnyClick, true)
  }, [])

  // 整个壳是固定 1664×956 的设计画布（侧栏 224 + 主区 1440；顶栏 56 + 内容 900）。
  // 整体等比缩放贴合窗口：铺满且不变形（主区内容仍是原设计的 1440×900）。
  useEffect(() => {
    const el = vpRef.current
    if (!el) return
    const fit = () => {
      const s = 1
      setScale(s > 0 ? s : 1)
    }
    fit()
    window.addEventListener('resize', fit)
    const ro = new ResizeObserver(fit); ro.observe(el)
    return () => { window.removeEventListener('resize', fit); ro.disconnect() }
  }, [])

  const transitionTo = useCallback((f: string) => {
    const from = screenRef.current
    if (!SCREENS[f] || f === from) return
    const pp = ppFor(from, f)
    screenRef.current = f
    const de = document.documentElement
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const noVT = reduce || document.hidden || document.visibilityState !== 'visible'
      || typeof (document as any).startViewTransition !== 'function' || !!(document as any).activeViewTransition
    const commit = () => { flushSync(() => setScreen(f)) }
    if (pp.mode === 'none' || noVT) { commit(); return }

    const finish = (tr: any) => {
      tr.finished.finally(() => {
        delete de.dataset.pp
        delete de.dataset.ppShare
        de.style.removeProperty('--relay-r')
        de.style.removeProperty('--pp-dur')
        relayEls.current.forEach(el => { el.style.viewTransitionName = '' })
        relayEls.current = []
        de.classList.add('rp-vt-settled')
      }).catch(() => {})
    }

    if (pp.mode === 'shared') {
      de.dataset.pp = 'shared'
      if (pp.share) de.dataset.ppShare = pp.share
      else delete de.dataset.ppShare
      finish((document as any).startViewTransition(commit))
      return
    }

    /* 动态共享接力：点击源 → 目标页的落点，同一个 vt-relay 做 rect 形变 */
    const clicked = lastClickEl.current
    lastClickEl.current = null
    let src: HTMLElement | null = null
    let dstSel = LANDING[f] || '.page-head'
    if (clicked && !clicked.closest('.rp-side') && document.contains(clicked)) src = clicked
    if (!src) {
      src = document.querySelector<HTMLElement>('.rp-main .page-head') || document.querySelector<HTMLElement>('.page-head')
      dstSel = '.page-head'
    }

    if (!src) {
      de.dataset.pp = 'fade'
      finish((document as any).startViewTransition(commit))
      return
    }

    const r = parseFloat(getComputedStyle(src).borderTopLeftRadius) || 24
    const srcRect = src.getBoundingClientRect()
    de.style.setProperty('--relay-r', Math.min(28, r) + 'px')
    relayEls.current = [src]
    src.style.viewTransitionName = 'vt-relay'
    de.dataset.pp = 'relay'

    const commitRelay = () => {
      flushSync(() => setScreen(f))
      const dst = document.querySelector<HTMLElement>(dstSel) || document.querySelector<HTMLElement>('.page-head')
      if (dst) {
        dst.style.viewTransitionName = 'vt-relay'
        relayEls.current.push(dst)
        const dr = dst.getBoundingClientRect()
        const dist = Math.hypot(dr.left + dr.width / 2 - srcRect.left - srcRect.width / 2,
          dr.top + dr.height / 2 - srcRect.top - srcRect.height / 2)
        const size = Math.abs(dr.width - srcRect.width) / Math.max(1, window.innerWidth)
        const dur = Math.round(Math.min(560, Math.max(360, 360 + Math.min(1, dist / window.innerWidth + size) * 180)))
        de.style.setProperty('--pp-dur', dur + 'ms')
      }
    }
    finish((document as any).startViewTransition(commitRelay))
  }, [])

  const go = useCallback((f: string) => {
    if (!SCREENS[f]) return
    if (f === screenRef.current) { vpRef.current?.scrollTo(0, 0); return }
    if (location.hash !== '#replica/' + f) location.hash = 'replica/' + f
    transitionTo(f)
  }, [transitionTo])

  // 换屏：回到顶部；数字从 0 滚到目标（prefers-reduced-motion 时不动）。
  useEffect(() => {
    vpRef.current?.scrollTo(0, 0)
    const root = mainRef.current
    if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const raf: number[] = []
    const nodes = root.querySelectorAll<HTMLElement>('.stat-num, .ov-big, .hl-kpi-n')
    nodes.forEach((node) => {
      const raw = (node.textContent || '').trim()
      const m = raw.match(/^(\d+(?:\.\d+)?)(.*)$/)
      if (!m) return
      const target = parseFloat(m[1])
      if (!isFinite(target) || target <= 0) return
      const decimal = m[1].includes('.')
      const suffix = m[2] || ''
      const t0 = performance.now()
      const tick = (t: number) => {
        const p = Math.min(1, (t - t0) / 520)
        const e = 1 - Math.pow(1 - p, 3)
        node.textContent = (decimal ? (target * e).toFixed(1) : String(Math.round(target * e))) + suffix
        if (p < 1) raf.push(requestAnimationFrame(tick))
        else node.textContent = raw
      }
      raf.push(requestAnimationFrame(tick))
    })
    return () => raf.forEach((id) => cancelAnimationFrame(id))
  }, [screen])

  useEffect(() => {
    const onHash = () => {
      const h = (location.hash || '').replace(/^#/, '').replace(/^replica\//, '')
      if (SCREENS[h] && h !== screenRef.current) transitionTo(h)
    }
    window.addEventListener('hashchange', onHash)
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault(); go('search.html')
      }
    })
    return () => window.removeEventListener('hashchange', onHash)
  }, [go, transitionTo])

  const cur = SCREENS[screen]
  const { Comp } = cur

  /* 级 0 首页本来就不吃工作区的壳（它自己左边就是「会话 + 工作区列表」）。
     所以 home.html 不进 ReplicaShell 的顶栏/侧栏，整页按首页自己的布局铺满。 */
  if (screen === 'home.html') {
    return (
      <div className="rp-viewport rp-viewport-home">
        <Comp key={screen} go={go} />
      </div>
    )
  }

  return (
    <div className="rp-viewport" ref={vpRef}>
    <div className="rp-root" style={{ zoom: scale }}>
      <header className="rp-top">
        <button className="rp-brand" onClick={() => go('home.html')} aria-label="回到首页">
          <span className="rp-brand-mark">墨</span>
          <span className="rp-brand-tx"><span className="rp-brand-name">衡文点墨</span><span className="rp-brand-tag">HARNESS</span></span>
        </button>
        <span className="rp-crumb"><span>演示 · 专升本备考</span></span>
        <div className="rp-trt">
          <button className="rp-ai-top" onClick={() => go('chat.html')}>✦ 问点墨</button>
          <span className="rp-status"><i className="rp-dot" />本地优先</span>
          <button className="rp-search" onClick={() => go('search.html')}>搜索 <kbd>Ctrl K</kbd></button>
          <button className="rp-avatar" onClick={() => go('settings.html')} aria-label="设置">墨</button>
        </div>
      </header>

      <div className="rp-body">
        <aside className="rp-side" aria-label="工作区导航">
          <button className="rp-ws" onClick={() => go('home.html')} title="回工作区列表">
            <span className="rp-ws-ava">演</span>
            <span className="rp-ws-tx"><b>演示 · 专升本备考</b><em>2027-03-15 · 距 88 天</em></span>
            <span className="rp-ws-chev">⌄</span>
          </button>

          <button className={'rp-ai' + (screen === 'chat.html' ? ' on' : '')} onClick={() => go('chat.html')}>
            <span className="rp-ai-ico"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.1 6.1L20.5 10l-6.4 1.9L12 18l-2.1-6.1L3.5 10l6.4-1.9z"/></svg></span>
            <span className="rp-ai-tx"><b>问点墨</b><em>AI 对话 · 209 个工具</em></span>
            <span className="rp-ai-go">→</span>
          </button>

          <nav className="rp-nav" aria-label="工作区导航">
            {GROUPS.map(g => (
              <div key={g.label}>
                <div className="rp-h">{g.label}</div>
                {g.items.map(it => (
                  <button key={it.id} className={'rp-item' + (screen === it.file ? ' on' : '')}
                    onClick={() => go(it.file)} title={it.name}>
                    <span className="rp-ico"><Ico n={it.icon} /></span><b>{it.name}</b>
                  </button>
                ))}
              </div>
            ))}
          </nav>

          <div className="rp-foot">
            <div className="rp-foot-row"><i className="rp-dot" />本地引擎 <b>在线</b></div>
            <div className="rp-foot-mini"><span>记忆 <b>66</b></span><span>熟练 <b>73%</b></span></div>
            <div className="rp-foot-links">
              <button onClick={() => go('guide.html')}>怎么用 →</button>
              <button onClick={() => go('settings.html')}>设置</button>
            </div>
          </div>
        </aside>

        <main className="rp-main" ref={mainRef}>
          <div className="rp-scale">
            <Comp key={screen} go={go} />
          </div>
        </main>
      </div>
    </div>
    </div>
  )
}
