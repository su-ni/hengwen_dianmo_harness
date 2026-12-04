import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { loadBase, type Base } from './lib/api'
import { revealTransition } from './lib/reveal'
import { Shell } from './components/Shell'
import { SearchModal } from './components/SearchModal'
import { Bubbles, useBubbles } from './components/Bubbles'
import { CourseHome } from './pages/CourseHome'
import { Skel } from './components/V6'
import { grabViaBus, shotBus } from './lib/shotBus'
import { callTool } from './lib/api'
import { useHotkey } from './lib/useHotkey'
import { ShotDock } from './components/ShotDock'
import { BuildLayer } from './build/BuildLayer'
import { useBuild } from './build/useBuild'
import { onStageCue, exposeStageBus } from './build/stageBus'
import { tourStart, tourNext, tourInfo, tourStop, exposeTour } from './build/tour'
import { generateNav, askNavRefresh, shouldRegenerate, exposeNavDebug,
         readLastNavText, saveLastNavText } from './lib/nav'
import { Chat, type SessionReq } from './components/Chat'
import { ErrorPanel, PageBoundary } from './components/Boundary'
/* 页面清单只在 routes.ts 定义一处：白名单、顶栏标题、懒加载分派都从它派生。
   以前这里有一份 PAGES 白名单、Shell 里一份、lib/nav 里一份、后端两份 ——
   新增一页漏改一处就表现为「点了没反应」（文档 1.2/B1）。 */
import { ROUTE_BY_KEY, isRouteKey, type RouteKey } from './routes'
import { bindGo } from './lib/go'

/* 除课程主页外，每一页都按需下。
   之前所有页面连同画布页的 reactflow 一起打进一个 700KB 的 index.js，
   打开课程主页那一刻就全量下载 —— 用户可能一整天都不点画布。
   CourseHome 不懒加载：它是首屏（/app/#home）本身，包在 Suspense 里
   等于让首屏多等一次网络往返。

   变量名必须大写开头 —— JSX 里小写开头的标签会被当成内建 HTML 元素，
   编译期就报「JSX.IntrinsicElements 上没有这个属性」。 */
const LazyToday = lazy(() => import('./pages/Today').then((m) => ({ default: m.Today })))
const LazyClassroom = lazy(() => import('./pages/Classroom').then((m) => ({ default: m.Classroom })))
const LazyCourses = lazy(() => import('./pages/Courses').then((m) => ({ default: m.Courses })))
const LazySchedule = lazy(() => import('./pages/Schedule').then((m) => ({ default: m.Schedule })))
const LazyVocab = lazy(() => import('./pages/Vocab').then((m) => ({ default: m.Vocab })))
const LazyPractice = lazy(() => import('./pages/Practice').then((m) => ({ default: m.Practice })))
const LazyNotes = lazy(() => import('./pages/Notes').then((m) => ({ default: m.Notes })))
const LazyExam = lazy(() => import('./pages/Exam').then((m) => ({ default: m.Exam })))
const LazyStats = lazy(() => import('./pages/Stats').then((m) => ({ default: m.Stats })))
const LazyWriting = lazy(() => import('./pages/Writing').then((m) => ({ default: m.Writing })))
const LazyAgent = lazy(() => import('./pages/Agent').then((m) => ({ default: m.Agent })))
const LazyCanvas = lazy(() => import('./pages/Canvas').then((m) => ({ default: m.Canvas })))
const LazyShots = lazy(() => import('./pages/Shots').then((m) => ({ default: m.Shots })))
const LazySearch = lazy(() => import('./pages/Search').then((m) => ({ default: m.Search })))
/* 全局首屏（工作区列表 + 一个能聊的框）。它是两级结构的第一级：
   index → 点工作区 → 进 home（原课程主页）及以下各页。 */
const LazyIndex = lazy(() => import('./pages/Home').then((m) => ({ default: m.Home })))
const LazySkills = lazy(() => import('./pages/Skills').then((m) => ({ default: m.Skills })))
const LazyHaloflux = lazy(() => import('./pages/Haloflux').then((m) => ({ default: m.Haloflux })))

const KEY = 'sd_page'
const SID_KEY = 'sd_sid'

/* 懒加载页面的占位。
   为什么不是一句「正在读本机数据…」：那一行是给「还没连上服务」用的，
   而这里页面内容 100 毫秒后就到，闪一行灰字再被大块内容顶开，看得出是卡了一下。
   摆一块和目标页差不多高的骨架，加载完只是把骨架换成真内容，眼感上是连续的。
   fill=true 的页（背单词/今日/画布）内容区定高，骨架跟着撑满，不能被压成一条。 */
function ChunkGate({ fill }: { fill?: boolean }) {
  return (
    <div
      className="muted"
      style={fill
        ? { height: '100%', minHeight: 0, padding: '18px 2px' }
        : { minHeight: 820, padding: '18px 2px' }}
      aria-busy="true"
      aria-label="正在读本机数据…"
    >
      <Skel kind="kpi" n={4} />
      <div style={{ marginTop: 18 }}><Skel kind="card" n={4} /></div>
    </div>
  )
}

/* hash 里认不出页名就弹回 index。白名单就是 routes.ts 的全量 key，
   不再是这里手写的一份数组 —— 两张单子不同步过一次，notes 因此成了死路由。 */
function initPage(): RouteKey {
  /* 搜索页的 hash 带查询串（#search?q=xxx），先切掉 ? 再认页名 ——
     否则 #search?q=课堂 会被判成不在白名单里，当场弹回首页。 */
  const h = (location.hash || '').replace('#', '').split('?')[0]
  if (isRouteKey(h)) return h
  const s = localStorage.getItem(KEY)
  if (s && isRouteKey(s)) return s
  /* 第一次打开就停在全局首屏：先问「在哪个学习任务里」，
     而不是直接把人扔进课程主页（那是单任务时代的样子）。 */
  return 'index'
}

export function App() {
  const [base, setBase] = useState<Base | null>(null)
  const [bootErr, setBootErr] = useState<string | null>(null)
  /* 默认进哪一页：没进过工作区就停在全局首屏（index）。
     以前一进来就是课程主页 —— 那是「只有一个学习任务」时代的样子，
     现在得先知道人在哪个工作区里。 */
  const [page, setPage] = useState<RouteKey>(initPage)
  /* 当前科目是全局的：左栏「课程」一组、课程主页、课堂、练习都读同一个值。
     以前每个页面自己藏一个 sid，切页就忘、还互相打架（课堂选的计算机，
     进练习又回到英语）。 */
  const [sid, setSid] = useState<string>(() => localStorage.getItem(SID_KEY) || '')
  /* 画布页的工具条要住进顶栏 —— 它自己那条 98px 的工具栏把舞台压掉了六分之一。
     页往上抛一个节点，壳照着渲染；切走这一页就没了（state 跟着重置），
     不留一条属于画布的工具条挂在别的页上。 */
  const [canvasTop, setCanvasTop] = useState<React.ReactNode>(null)
  /* 从别的页「带着一张图进画布」的传递口。
     以前课堂右栏的笔记卡片是个 <a href="#canvas"> —— 点了只会切到画布首页，
     连挂在哪张图上的信息一起丢掉，用户以为「进不去」。这里带 mapId 或 lessonId
     进去，画布页自己决定是打开那一张还是给这一讲新建一张。
     nonce 每次都换：同一张图连点两下也要重新打开，不然 effect 不触发。 */
  const [cvOpen, setCvOpen] = useState<{ mapId?: string; lessonId?: string; nonce: number } | null>(null)
  const goCanvas = (o: { mapId?: string; lessonId?: string }) => {
    setCvOpen({ ...o, nonce: Date.now() })
    setPage('canvas')
  }

  useEffect(() => {
    loadBase().then(setBase).catch((e) => setBootErr(String(e?.message || e)))

    /* 助手在后台入库 / 改计划时界面自己跟上 —— 之前只拉一次，
       刚加进来的课要手动刷新才出现，人以为「课程库还是 0」。

       15 秒 → 60 秒：loadBase 现在带 If-None-Match，常态是一次 304
       （几百字节），但这么问一分钟四次仍然没必要 —— 入库是人主动触发的，
       分钟级完全跟得上。

       两次判据，缺一不可：
       1) loadBase 内部：304 / 内容没变都返回同一个引用（见 lib/api.ts）。
       2) 这里的 setBase(next => next === d ? next : d)：即便哪天 loadBase
          退化成返回新对象（比如后端换了序列化顺序），同一个引用也还能挡一层。
       拿到同一个引用时 React 直接 bailout，不重渲染整棵树 —— 这才是 60 秒
       那次探测真正的目的：它应该是无声的。

       页面在后台时（document.hidden）不发请求：切回来那一刻补一次，
       而不是在用户看不见的标签页里循环唤醒 CPU。 */
    const pull = (force: boolean) => {
      if (document.hidden) return
      loadBase(force)
        .then((d) => setBase((prev) => (prev === d ? prev : d)))
        .catch(() => { /* 轮询失败不吵人：下一次 tick 会再试，首屏那次失败另有 bootErr 兜底 */ })
    }
    const t = setInterval(() => pull(true), 60_000)
    /* 从后台切回来补一次 —— 否则最长要等满一个 60 秒周期才看到新数据。
       这里用 pull(false) 而不是 pull(true)：来回切两下标签页会连着触发
       visibilitychange，强制拉就变成了连点刷新。非强制那一次由 loadBase
       的 20 秒缓存挡一下 —— 刚走开几秒就回来的人不该付一次往返。 */
    const onVis = () => { if (!document.hidden) pull(false) }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  /* 科目初值：地址栏没有、localStorage 也没有，就落到第一门课。
     存过的那门课已经被删了，也落回第一门 —— 不留一个不存在的科目挂在左栏高亮。 */
  useEffect(() => {
    const subs: any[] = (base as any)?.subjects ?? []
    if (!subs.length) return
    if (!sid || !subs.some((s) => s.id === sid)) setSid(subs[0].id)
  }, [base, sid])

  useEffect(() => { localStorage.setItem(SID_KEY, sid) }, [sid])
  useEffect(() => {
    /* 写地址栏时不能把查询串冲掉：搜索页的地址是 #search?q=关键词，
       而这一句在切页后立刻执行 —— 原样 location.hash = 'search' 会把
       ?q=... 抹掉，Search 页再读 q 就是空，表现为「跳过去了但什么都没搜」。
       所以页名没变时保留 ? 后面那一段；页名变了才重写。 */
    const curh = (location.hash || '').replace('#', '')
    const seg = curh.split('?')
    const curPage = seg[0] || ''
    const qs = seg.length > 1 ? '?' + seg.slice(1).join('?') : ''
    if (curPage !== String(page)) {
      location.hash = qs ? (String(page) + qs) : String(page)
    }
    localStorage.setItem(KEY, page)
  }, [page])

  // 地址栏 hash 变了就跟着切页（无头截图与手动改地址都靠这条）
  useEffect(() => {
    const onHash = () => setPage(initPage())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  /* Ctrl/Cmd+F：先弹居中的搜索弹窗，回车之后才飞到顶栏并显示搜索页。
     为什么不一步跳到搜索页：用户要的是「在任何页面上唤起一个搜索」，
     而不是「立刻离开当前页」。正在看某一讲的视频、正在背单词，按下 Ctrl+F
     只是想问一句 —— 页面不该当场被换掉。

     画布页是这条规则的例外：那一页按 Ctrl+F 要的是「在这张图里找到那个节点」，
     不是「离开画布去全局搜一遍」，所以那里连弹窗都不弹。

     三处必须让路的例外：
     1) 焦点已经在输入框/文本域/contenteditable 里时（写笔记、跟助手说话），
        Ctrl+F 的含义是「在当前这段文字里找」，让给浏览器原生 —— 抢了会没法在
        自己的笔记里找字。这一条同样覆盖画布页：画布名、搜节点框、节点备注
        文本域、Markdown 导入框都是 input/textarea，在里面打字时不被抢。
     2) 弹窗已经开着时再按，不应该叠加，交给弹窗自己处理（清空并重新聚焦）。
     3) 画布页（page === 'canvas'）：只把「搜节点」请求交给画布页自己
        （canvasFind 递增，经 prop 传给 Canvas）。这里既不改 hash 也不跳搜索页 ——
        用户要全局搜时，是在搜节点的结果里主动点一条非节点结果才走，那一步跳转归画布页，
        不由这里替他决定。
     preventDefault 是必须的：不拦的话浏览器查找栏会跟着弹出来，两层 UI 叠在一起。 */
  const [srchOpen, setSrchOpen] = useState(false)
  /* 画布「搜节点」请求：nonce 每按一次 Ctrl+F 加一，经 prop 传给 Canvas。
     以前是 window 事件 cv:find，收发两端靠字符串约定，谁先被删都不会报错。 */
  const [canvasFind, setCanvasFind] = useState(0)

  /* 截图置顶小窗：null = 关着。快捷键触发后把图交进来，小窗自动问一轮。
     小窗与主对话各走各的会话，关掉它不改变主对话停在哪儿。 */
  const [dockShot, setDockShot] = useState<{ path?: string; title?: string; pos_sec?: number | null } | null>(null)

  /* 快捷键统一走 lib/keys.ts（设置页可改）。这里只保留「按了做什么」，
     「什么键 / 要不要抢输入框 / 怎么 preventDefault」归 useHotkey。 */
  useHotkey('search', () => {
    /* 已经在搜索页了就别再弹：那一页自己有大输入框，
       再盖一层居中的弹窗等于把刚搜到的结果挡住。 */
    if (page === 'search') return
    /* 画布页：Ctrl+F 归画布自己的搜节点框。用递增 nonce 交给 Canvas 的 prop，
       不再走 window 自定义事件 —— 事件名没有类型，删掉一个监听也不会编译报错。 */
    if (page === 'canvas') { setCanvasFind((n) => n + 1); return }
    setSrchOpen(true)
  }, [page])

  /* 截图并提问：课堂页借它自己的抓帧（不复制逻辑），其他页截当前画面。
     两条路最后都汇到 setDockShot —— 小窗只认「有没有一张图」。 */
  useHotkey('shotAsk', () => {
    void (async () => {
      const r = await grabViaBus()
      if (r?.ok && r.path) { setDockShot({ path: r.path, title: '课堂截帧' }); return }
      /* 不在课堂页：让用户自己框一块区域截图（浏览器原生能力），
         比我们模拟一张整屏更有用，也不需要引入 html2canvas。 */
      try {
        const stream = await (navigator.mediaDevices as any).getDisplayMedia({ video: true })
        const v = document.createElement('video')
        v.srcObject = stream
        await v.play()
        await new Promise((res) => setTimeout(res, 220))
        const c = document.createElement('canvas')
        c.width = v.videoWidth; c.height = v.videoHeight
        c.getContext('2d')?.drawImage(v, 0, 0)
        stream.getTracks().forEach((t: any) => t.stop())
        const data = c.toDataURL('image/jpeg', 0.86).replace(/^data:image\/jpeg;base64,/, '')
        const up = await callTool<any>('shot_save', {
          data, title: '屏幕截图 ' + new Date().toLocaleTimeString(), w: c.width, h: c.height,
        }, { write: true })
        const fp = up.ok ? (up.data?.file || up.data?.path) : null
        if (fp) setDockShot({ path: fp, title: '屏幕截图' })
        else setDockShot({ title: '截图失败', pos_sec: null })
      } catch {
        /* 用户取消了屏幕共享：什么都不做，静默退出。
           但如果是环境不支持（比如自动化/无设备），要如实说 —— 静默什么都不发生，
           用户会以为快捷键坏了。 */
        if (!(navigator.mediaDevices as any)?.getDisplayMedia) {
          setDockShot({ title: '这个环境不支持屏幕截图', pos_sec: null })
        }
      }
    })()
  }, [])

  /* 带科目的跳转：点章节 → pick_lesson + 进课堂，课堂要知道是哪门课，
     否则它按自己的默认科目取断点，跳到别的课上去。
     entry 记的是「从顶栏还是左栏进来的」—— 练习页靠它决定默认范围：
     顶栏进来跟着当前讲次，左栏进来是整门课。 */
  const [navEntry, setNavEntry] = useState<'tab' | 'rail'>('rail')
  /* 唯一的跳转口（文档 1.2/B4）。所有入口 —— 左栏、顶栏胶囊、搜索框、
     Kpi 格子、命令面板、课堂里的「去练习」—— 都走这里：
       1) 带 sid：切课程时一起把当前科目换掉（不再各自写 hash 丢掉上下文）
       2) 带 entry：练习页靠它决定默认范围
       3) 带 q：搜索词进地址栏（#search?q=…），刷新/后退/分享都还在
     深层组件拿不到这个回调，走 lib/go.ts 的 goPage()，由下面 effect 注册。 */
  const go = (p: RouteKey, o?: { sid?: string; entry?: 'tab' | 'rail'; q?: string }) => {
    if (!isRouteKey(p)) return
    if (o?.sid && o.sid !== sid) setSid(o.sid)
    if (o?.entry) setNavEntry(o.entry)
    if (o?.q !== undefined) {
      setSrchInit(o.q)
      /* 先写 hash 再切页：页名同时写进去，[page] effect 看到已经对上就不会
         再把旧的查询串拼回来（B8 正是「切页时把 ?q 原样带走」）。
         这里写的是「明确要为这一跳设定的词」，与 B8 无关。 */
      location.hash = p + (o.q ? '?q=' + encodeURIComponent(o.q) : '')
    }
    setPage(p)
  }

  /* 进一个工作区：先告诉后端「当前是它」（会话、计划、科目都跟着这个 id 走），
     再刷新一次 base（科目/进度/计划按工作区重算），最后切到课程主页。
     失败不静默：把错误塞进 bootErr，界面会显示「连不上/切不过去」的原因。 */
  const openWs = async (wid: string) => {
    try {
      const r = await fetch('/api/ws/' + encodeURIComponent(wid) + '/select',
        { method: 'POST' }).then((x) => x.json())
      if (!r?.ok) { setBootErr(r?.error || '切不到这个工作区'); return }
      const d = await loadBase(true)
      setBase(d)
      const subs: any[] = (d as any)?.subjects ?? []
      if (subs.length && !subs.some((s) => s.id === sid)) setSid(subs[0].id)
      /* 切页走圆形扩散：从右下角漾开盖住旧界面，再露出工作区。
         数据先到位再切，避免中途闪一帧空态。 */
      /* 进工作区第一眼是**对话**（用户明确要求）：
         不再是课程主页那堆卡片 —— 卡片是进去之后从对话里点出来的。
         today 页内部渲染的就是 <Chat>，所以直接落到线程。 */
      revealTransition(() => setPage('today'))
    } catch (e: any) {
      setBootErr(String(e?.message || e))
    }
  }

  /* ↓↓↓ 这几个 hook 必须放在下面那两个提前 return 之前。
     React 靠「hook 的调用顺序」认钩子：同一渲染里第 1 个 useState 永远是同一个。
     一旦 early return 走了「少调用几个 hook」的那条分支，下一次渲染回来时
     顺序就对不上了 —— 报 Minified React error #310
     （Rendered more hooks than during the previous render），整棵树直接白屏。
     所以这里是硬规矩：App 里所有 useState / useEffect 都在 return 之前。 */
  /* 搜索弹窗提交：飞行动画结束之后才切页。
     为什么不直接 setPage：动画的意义就是「让用户看见这个框去了顶栏」，
     如果跳转和动画同时发生，页面瞬间重排，那段位移根本来不及被看见。 */
  const [srchInit, setSrchInit] = useState('')
  const runSearch = (w: string) => {
    setSrchInit(w)
    setSrchOpen(false)
    setPage('search')
  }
  /* 搜索页顶栏那只框要显示「现在搜的是什么词」。
     优先用弹窗带过来的 srchInit（刚刚那一次意图），否则读地址栏
     —— 刷新、后退、直接改 hash 都靠后者。 */
  const searchQ = (() => {
    if (page !== 'search') return ''
    if (srchInit) return srchInit
    const h = (location.hash || '').replace('#', '')
    const i = h.indexOf('?')
    return i < 0 ? '' : (new URLSearchParams(h.slice(i + 1)).get('q') || '')
  })()

  /* 任何地方都能喊「开搜索」—— 包括 Chat 那种绕过 Shell、自己占满整屏的界面。
     以前用 window 事件 sd:search-open 广播，现在把回调经页面的 props 传下去：
     App 仍是唯一持有 srchOpen 的地方，但收发两端由 TypeScript 保证都存在。 */
  const openSearch = useCallback(() => setSrchOpen(true), [])

  /* 把 go() 交给全局跳转口（lib/go.ts）：Chat / ModelPicker / Vocab / Classroom
     这些组件拿不到 props 回调，以前各自写 location.hash（B4）。
     不写依赖数组 —— 每次渲染都把捕获了最新 sid / page 的 go 重新注册一次；
     这个 effect 在所有提前 return 之前，hook 数量仍然恒定（A1 的硬规矩）。 */
  useEffect(() => {
    bindGo(go)
    return () => bindGo(null)
  })

  /* bootErr 的界面不在这里渲染 —— 见本组件末尾（所有 hook 之后）。
     以前这一句提前 return，后面的 useBubbles/useBuild/useState/useEffect
     这一轮就不调用了；后端不可用时 hook 数量比正常渲染少，React 抛
     #310 并把整棵树卸载，#root 变空（SPEC 1.1 / A1 白屏）。 */
  /* 气泡：挂在最外层，首屏和任何工作区页都能看见（D18 跨工作区）。
     状态来自后端，所以切页/切工作区都不丢。 */
  const bub = useBubbles()
  /* 造物层：挂最外层，任何工作区页都能演（index 首屏、haloflux 除外）。
     一个浏览器会话只自动演一次；切页不重演（effect 依赖 enabled，不是 page）。 */
  const build = useBuild(page !== 'index' && page !== 'haloflux')
  /* 方案批准后：对话缩成小窗。切到非聊天页时，额外挂一个 mini Chat 保住对话。 */
  const [stageOn, setStageOn] = useState(false)
  /* 本次批准的方案正文：用来拼 mini Chat 自动发的那句，
     也让巡游页序按方案裁剪。 */
  const [planText, setPlanText] = useState('')
  /* 气泡「回到会话」：把「切到哪条」带进 Today 里的 Chat。
     以前 App 广播 window 事件 sd:switch-session，Chat 可能还没挂载，
     只能 setTimeout 120ms 赌它已经注册监听；现在它作为 prop 跟着页面渲染，
     Chat 什么时候挂上都能拿到。 */
  const [sessionReq, setSessionReq] = useState<SessionReq | null>(null)
  const clearSessionReq = useCallback(() => setSessionReq(null), [])

  /* 对话里发一句需求 → 让 WorkBuddy 重新生成侧边栏。
     ★ 只在「这句话真的在改需求」时才生成：闲聊、追问、批准后的固定
       执行句、重复同一句都不再白烧一次模型（省 2~3 秒 + 一次调用）。
     生成期间 Shell 保持上一次配置，不闪空。
     以前由 Chat 广播 sd:nav-request，现在 Chat 直接调用这个回调。 */
  const navBusyRef = useRef(false)
  const handleNavRequest = useCallback(async (raw: string) => {
    const text = raw.trim()
    if (!text || navBusyRef.current) return
    const last = readLastNavText()
    if (!shouldRegenerate(text, last)) return
    navBusyRef.current = true
    try {
      const conf = await generateNav(text)
      /* 只有生成成功才刷新 + 记下这句；失败保持上一版，下次同一句还能重试 */
      if (conf && conf.items.length) {
        saveLastNavText(text)
        askNavRefresh()
      }
    } finally {
      navBusyRef.current = false
    }
  }, [])

  /* 调试口只挂一次，与「生成侧边栏」的数据流无关。 */
  useEffect(() => {
    exposeNavDebug()
  }, [])

  /* 方案批准 → 对话缩成小窗 → 自动进工作区造物。
     批准信号由 PlanCard 经 stageBus 发过来，不层层透传回调。 */
  useEffect(() => {
    onStageCue((cue) => {
      const text = cue.body || ''
      setPlanText(text)
      /* 巡游页序按方案正文裁剪：只说找课+排课，就只巡那几页 */
      tourStart(text)
      setStageOn(true)
      document.body.classList.add('build-stage-on')
      /* 给 Chat 元素自己挂 class，而不是靠 body 后代选择器 */
      document.querySelectorAll<HTMLElement>('.chat').forEach(el => el.classList.add('build-mini'))
      /* 巡游第一页固定是 home（满数据课程主页），不管当前在哪一页。
         ★ 只 setPage，不自己写 location.hash —— 上面那个 [page] effect
           会同步地址栏；两处都写会和 hashchange 监听打架，实测会把
           page 顶回 today，小窗就出不来。 */
      setPage('home')
      /* 延后一点再开造物：先让 React 把 home 页渲染出来、DOM 落地。
         用 start() 不用 replay()：后者先 false 再 true，会让 BuildLayer
         先 destroy 再重建，中间出现一帧全空的页面。 */
      window.setTimeout(() => build.start(), 140)
    })
    exposeStageBus()
    exposeTour()
    return () => onStageCue(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* 重试：不整页刷新，只重新问一次 base；成功就把错误页换成正常界面。 */
  const retryBoot = () => {
    setBootErr(null)
    loadBase(true).then(setBase).catch((e) => setBootErr(String(e?.message || e)))
  }

  /* 写在这里而不是函数开头：到这里 App 的 hook（原有 27 个 + 本步新增的
     bindGo 注册）已经按固定顺序全部调用过，所以「连不上服务」这条分支与
     正常渲染的 hook 数一致（SPEC 1.1 / A1）。 */
  if (bootErr) {
    return (
      <ErrorPanel
        full
        title="连不上本机服务"
        reason="这个页面要读本机服务里的数据，但刚才没连上。多半是服务还没启动，或者启动窗口被关掉了。"
        hint="打不开本机服务？先运行 star.bat（服务地址 127.0.0.1:8770），等窗口出现监听提示后点「重试」。"
        detail={bootErr}
        actions={[
          { label: '重试', onClick: retryBoot, primary: true },
          { label: '重新加载', onClick: () => location.reload() },
        ]}
      />
    )
  }

  if (!base) return <div style={{ padding: 40 }} className="muted">正在读本机数据…</div>

  /* 每页渲染哪一块。Record<RouteKey> 是硬约束：routes.ts 里加一页而这里没接，
     tsc 当场报「缺少 key」—— 以前白名单和渲染是两张单子，漏一页是静默的
     （PAGES 里有、界面里没有 = 点了没反应）。
     index / haloflux 不吃壳，在下面单独渲染，所以排除掉。 */
  const VIEW: Record<Exclude<RouteKey, 'index' | 'haloflux'>, () => React.ReactNode> = {
    skills: () => <LazySkills onGo={go} />,
    home: () => <CourseHome base={base} sid={sid} onGo={go} />,
    today: () => (
      <LazyToday
        base={base} go={go}
        onSearchOpen={openSearch} onNavRequest={handleNavRequest}
        sessionReq={sessionReq} onSessionReqDone={clearSessionReq}
      />
    ),
    classroom: () => <LazyClassroom base={base} goCanvas={goCanvas} initSid={sid} />,
    courses: () => <LazyCourses base={base} go={go} />,
    schedule: () => <LazySchedule base={base} go={go} />,
    vocab: () => <LazyVocab base={base} />,
    practice: () => <LazyPractice base={base} initSid={sid} entry={navEntry} />,
    /* 笔记两个入口：顶栏那个看这一门课（跟课程走），左栏那个看全部课（不跟）。 */
    notes: () => <LazyNotes base={base} sid={sid} scope="course" go={go} />,
    notesAll: () => <LazyNotes base={base} sid={sid} scope="all" go={go} />,
    exam: () => <LazyExam base={base} />,
    stats: () => <LazyStats base={base} />,
    writing: () => <LazyWriting base={base} />,
    agent: () => <LazyAgent base={base} />,
    canvas: () => <LazyCanvas base={base} openReq={cvOpen} findReq={canvasFind} topHost={(x: React.ReactNode) => setCanvasTop(() => x)} />,
    shots: () => <LazyShots base={base} />,
    /* Search 既认地址栏里的 q（刷新/后退/从顶栏框来），也认 srchInit
       （从 Ctrl+F 弹窗来）—— 后者的优先级更高，因为它是「刚刚那一次」
       的意图，而 hash 可能还停在上一次搜的词上。 */
    search: () => <LazySearch base={base} go={go} initial={srchInit} />,
  }

  return (
    <>
    <BuildLayer active={build.active} nonce={build.nonce} page={page}
      onDone={() => {
        build.done()
        /* 一页造完：巡游还有下一页就翻过去继续造，没有就收场 */
        const next = tourInfo().active ? tourNext() : null
        if (next) {
          setPage(next)   // 地址栏由 [page] effect 同步，别自己写 hash
          /* 等新页 DOM 落地再开造物（不用 replay，避免空窗） */
          window.setTimeout(() => build.start(), 200)
          return
        }
        tourStop()
        setStageOn(false)
        document.body.classList.remove('build-stage-on')
        document.querySelectorAll<HTMLElement>('.chat.build-mini')
          .forEach(el => el.classList.remove('build-mini'))
      }} />
    {/* 造物期间，切到非聊天页后额外挂一个对话小窗。
        ★ 纯展示：不 autoSend、不另起一轮。批准那句由原 Chat 发，
          两边读同一份 agent_history，内容自然一致。 */}
    {stageOn && page !== 'today' && page !== 'index' ? (
      <div className="build-mini-host">
        <Chat page="today" wsKey={((base as any)?.ws || {}).id || ''} hideSessBar
          onSearchOpen={openSearch} onNavRequest={handleNavRequest} />
      </div>
    ) : null}
    {/* 右上角气泡：**只在非聊天页出现**。
        首屏（index）和会话页（home）本身就是 AI 聊天的地方 ——
        在那里它已经在回答你、在等你了，再弹一个气泡就是重复打扰。
        只有在课程 / 单词 / 真题这些「你正在干别的事」的页面上，
        气泡才有存在意义：让你知道另一头还在跑、或者有事等你答。 */}
    {/* haloflux 也不弹气泡：它自己就是一整屏「现在在跑什么」，
        再叠一个右上角小卡片，位置还正好压在舞台切换按钮上。
        这一页的气泡信息由页面内的「在跑」KPI 和左下角流水面板承担。 */}
    {(page !== 'index' && page !== 'home' && page !== 'haloflux') ? (
      <Bubbles
        items={bub.items}
        onRefresh={bub.pull}
        onJump={(b) => {
          /* 回到会话 = 切到对话页 today，并让 Chat 换到那条会话。
             ★ 原来 setPage('home') 跳到课程主页（压根不是对话），
               而且把 b.session_id（会话 id）塞进 sid（科目 id），两处都错。
             现在通过 sessionReq 交给 Today 里的 Chat；换页与切会话同时发生，
             不需要再等 Chat 注册 window 监听。 */
          setPage('today')
          /* 地址栏交给 [page] effect 同步，双写会和 hashchange 打架 */
          if (b.session_id) {
            setSessionReq((r) => ({
              sid: String(b.session_id), mode: 'switch', nonce: (r?.nonce || 0) + 1,
            }))
          }
        }}
      />
    ) : null}
    {srchOpen ? (
      <SearchModal
        onClose={() => setSrchOpen(false)}
        onSubmit={runSearch}
      />
    ) : null}
    {/* 截图提问小窗：状态在 App 这一层，切页不丢；只有用户点 × 才关。
        以前只 setDockShot 不渲染，快捷键拿到的图被塞进一个永远不会显示的状态
        （文档 1.5/E3）—— 现在把已经写好的 ShotDock 挂上，功能才是真的。 */}
    {dockShot ? <ShotDock shot={dockShot} onClose={() => setDockShot(null)} /> : null}
    {/* 全局首屏不吃壳：它本身就是「第一层」（工作区列表 + 一个框）。
        套上左栏图标条会变成「两级壳套在一起」——左栏那 13 个图标在没有工作区时
        一个都点不出内容。 */}
    {/* haloflux 也不吃壳 —— 跟官方 lab.html 一样是**整屏**的控制台：
       顶部一条 KPI 带、中间一块舞台、底部一排面板，三行铺满整个窗口。
       套在 Shell 里就变成「页面里的一个页面」：左栏 56px + 顶栏 48px 白占掉，
       下面还被内容区限高，环永远铺不满 —— 用户一眼就看出来不对。
       退出靠左上角那个「返回」（页面自己画），不是靠系统导航。 */}
    {page === 'haloflux' ? (
      <Suspense fallback={<div style={{ padding: 40 }} className="muted">正在载入光环…</div>}>
        <LazyHaloflux onExit={() => revealTransition(() => setPage('index'))} />
      </Suspense>
    ) : page === 'index' ? (
      <Suspense fallback={<div style={{ padding: 40 }} className="muted">正在读本机数据…</div>}>
        <LazyIndex base={base} onOpen={openWs} onGo={(p: any) => setPage(p)}
          onSearchOpen={openSearch} onNavRequest={handleNavRequest} />
      </Suspense>
    ) : (
    <Shell page={page} onGo={go} base={base} sid={sid} onSid={(id) => { setSid(id); setPage('home') }}
      onHome={() => revealTransition(() => setPage('index'))}
      wsName={((base as any)?.ws || {}).name}
      topRight={page === 'canvas' ? canvasTop : undefined}
      searchQ={searchQ}
      /* 弹窗开着时把顶栏那只藏掉：同屏两只搜索框，人会分不清往哪打。
         弹窗关掉（含飞完切页）之后它自己回来。 */
      hideSearch={srchOpen}>
      <div key={page} className={"pagein" + (ROUTE_BY_KEY[page].fill ? ' pagein-fill' : '')}>
        {/* 懒加载的兜底必须「长得像目标页」。
            页面 chunk 是第一次点进去才下的（本机服务几十毫秒，冷缓存下也就一两百毫秒），
            但兜底如果是一条灰色小字，切页时会看到内容区塌成一行再撑开 —— 那就是闪一下。
            这里按页量身高，先摆一块同高的骨架占住：
            - vocab / today / canvas 是整屏一格（pagein-fill，高 100%），骨架自己撑满；
            - 其余页面是普通文档流。minHeight 取 820：1440×1000 下内容区实测 848，
              820 比它略矮 —— 矮一截是向下长，人的眼睛不会察觉；高过内容区就会
              凭空多出一条滚动条，再缩回去，那才叫闪。
            形状统一用 V6 的 Skel（kpi 那款：几块数字格），它已经是全站「在读」的语言；
            这里不新造花哨骨架，也不写新的 CSS。 */}
        {/* 页面级错误边界：19 页里任意一页渲染崩了、或懒加载 chunk 没下下来，
            都只换掉这块内容区，Shell（左栏/顶栏）与正在跑的对话仍可用。
            外层 div 的 key={page} 保证切页时它整体重挂，错误态不会带到下一页。 */}
        <PageBoundary>
          <Suspense fallback={<ChunkGate fill={!!ROUTE_BY_KEY[page].fill && page !== 'home'} />}>
            {/* 渲染哪一块由下面的 VIEW 全量登记（Record<RouteKey>），
                这里不再写一串 page === 'xxx' —— 那种写法漏一页是静默的。
                走到这个分支时 page 一定不是 index / haloflux（上面已分流）。 */}
            {VIEW[page]()}
          </Suspense>
        </PageBoundary>
      </div>
    </Shell>
    )}
    </>
  )
}
