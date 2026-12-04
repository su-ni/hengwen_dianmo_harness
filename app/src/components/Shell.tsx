import { useEffect, useState } from 'react'
import { Icon, type IconName } from './Icon'
import { Logo } from './Logo'
import { clsColor } from './V6'
import { Sel } from './Sel'
import { type Base } from '../lib/api'
import { useTool } from '../lib/useTool'
import { fetchNav, defaultNav, NAV_ICON, NAV_REFRESH, type NavConfig, type NavEntry } from '../lib/nav'
/* 左栏两段、顶栏胶囊、标题、图标全部从 routes.ts 派生。
   ★ 这里曾经各写一份 PageKey / ICON_NAV / ICON_NAV_TAIL / COURSE_TABS_FIXED，
     App 里还有一份 PAGES —— 新增一页要同步 6–8 个文件（文档 1.2/B1）。 */
import { RAIL_MAIN, RAIL_TAIL, ROUTES, ROUTE_BY_KEY, type RouteKey } from '../routes'

export type NavItem = { k: RouteKey; t: string; n: IconName; cnt?: (b: Base) => number }

/* 全量左栏（默认序，也是 AI 不可用时的兜底）。顺序 = routes.ts 的表顺序。 */
export const NAV: NavItem[] = RAIL_MAIN.concat(RAIL_TAIL).map((k) => ({
  k, t: ROUTE_BY_KEY[k].title, n: ROUTE_BY_KEY[k].icon,
}))

/* 左栏分两段：上半是学习流，下半是工具/全局页。
   哪些页在哪一段由 routes.ts 的 rail 字段决定，这里只做集合查表。 */
const RAIL_MAIN_KEYS = new Set<string>(RAIL_MAIN)
const RAIL_TAIL_KEYS = new Set<string>(RAIL_TAIL)

/* 新增页兜底（文档 1.2/B2）：侧栏配置是模型在「这两页还没有入口」的时候
   生成的，里面当然不会有 notes / writing —— 只按配置渲染的话，这两页
   依旧只能手改 hash 才到得了。配置里有的页一律以配置为准（位置、措辞都听它），
   只在「完全没有」时补一条默认名：
     writing → 左栏下半（全局工具）
     notes   → 顶栏胶囊（这一门课的笔记）
   下次重新生成侧栏，这两条就由模型自己排位置了。 */
function ensureEntry(items: NavEntry[], key: RouteKey): NavEntry[] {
  if (items.some((x) => x.key === key)) return items
  return [...items, { key, label: ROUTE_BY_KEY[key].title }]
}

/* AI 自组织侧边栏：真正渲染的是后端生成的 conf —— 模型自己编名字与顺序，
   且只有「相关 + 有数据」的入口才会出现在配置里。defaultNav() 只是接口
   挂掉时的全量兜底，不是默认展示。 */
function useNavConfig(): NavConfig {
  const [conf, setConf] = useState<NavConfig>(defaultNav)
  useEffect(() => {
    let alive = true
    const load = () => { fetchNav().then(c => { if (alive) setConf(c) }) }
    load()
    window.addEventListener(NAV_REFRESH, load)
    return () => { alive = false; window.removeEventListener(NAV_REFRESH, load) }
  }, [])
  return conf
}

/* 顶栏左段那句「你在哪」。页名与 kick 都来自 routes.ts：
   kick 只在「顶栏要短一点」的页与 title 不同（例如课程主页 → 课程）。
   h1 / sub 是老接口，壳里已经不画大标题了（每页内容自己会说话），
   保留字段是为了不动既有导出。 */
export const TITLES = Object.fromEntries(
  ROUTES.map((r) => [r.key, { kick: r.kick || r.title, h1: r.title, sub: '' }]),
) as Record<RouteKey, { kick: string; h1: string; sub: string }>

function coverOf(s: any): string {
  const c = String(s?.cover || '')
  if (!c) return ''
  return /^https?:\/\//i.test(c) ? c : '/' + c.replace(/^\//, '')
}

/* 顶栏搜索框。
   状态只放在自己身上：打字的时候不碰路由、不碰全局，所以敲字不会跳页。
   回车才把词塞进 #search?q=… —— 跳过去之后由 Search 页自己拿 q 去问后端。

   搜索页自己那个大输入框不再显示这一只（那会变成两个框）。
   画布页也不显示 —— 那一页的 Ctrl+F 唤的是画布自己的搜节点框，
   摆一个写着「Ctrl+F」的全局搜索框在那儿，等于告诉用户按下去会搜全局，
   而实际不会。这道闸在 Shell 的 JSX 里（{page !== 'canvas'}），
   不在这里：本组件只管「框长什么样、回车往哪跳」，该不该出现由调用方决定。 */
function TopSearch({ page, initial, big, onSearch }: {
  page: RouteKey; initial?: string; big?: boolean; onSearch: (q: string) => void
}) {
  const [v, setV] = useState(initial || '')
  const [on, setOn] = useState(false)
  /* initial 变了要跟着变：搜索页的词是从弹窗/地址栏来的，
     不跟过来的话框里会停在旧词上 —— 用户看到的和搜的就不是一回事了。 */
  useEffect(() => { setV(initial || '') }, [initial])
  return (
    <form
      className={'srchbox' + (on ? ' on' : '') + (big ? ' big' : '')}
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        const w = v.trim()
        /* 走 App 的 go()：它同时写 #search?q=… 与「这一次搜的词」，
           不再由壳直接改地址栏（B4 的 9 个写入口之一就是这里）。 */
        if (w) onSearch(w)
      }}
    >
      <Icon n="search" size={13} />
      <input
        value={v}
        placeholder="搜索"
        aria-label="全局搜索"
        onChange={(e) => setV(e.target.value)}
        onFocus={() => setOn(true)}
        onBlur={() => setOn(false)}
        onKeyDown={(e) => { if (e.key === 'Escape') { setV(''); e.currentTarget.blur() } }}
      />
      {/* 只在没输入时显示快捷键提示：打字的时候它是干扰。
          画布页渲染不到这里（见上面那道闸），所以这个 Ctrl+F 不会出现在
          画布页上误导用户去按它搜全局。 */}
      {!v ? <kbd>Ctrl+F</kbd> : null}
    </form>
  )
}

export function Shell({
  page, onGo, base, children, topRight, sid, onSid, searchQ, hideSearch, onHome, wsName,
}: {
  page: RouteKey
  /* entry 说明「这一次是从哪条路进去的」：顶栏胶囊 = tab，左栏图标 = rail。
     练习页靠这个决定默认范围（tab 跟着当前讲次，rail 是整门课）。
     q 只有搜索框用：搜索词随跳转一起进地址栏。 */
  onGo: (p: RouteKey, o?: { sid?: string; entry?: 'tab' | 'rail'; q?: string }) => void
  base: Base | null
  children: React.ReactNode
  topRight?: React.ReactNode
  sid?: string
  onSid?: (id: string) => void
  /* 点左上角「研」回全局首屏（工作区列表）。 */
  onHome?: () => void
  /* 现在在哪个工作区 —— 顶栏要标出来，否则进了工作区就像进了无名之地。 */
  wsName?: string
  /* 搜索页顶栏那只框要显示「当前搜的词」，由 App 传下来。 */
  searchQ?: string
  /* 什么时候藏掉顶栏框：目前只有「Ctrl+F 弹窗开着」那一下 ——
     弹窗里有框、顶栏也有框，同屏两只框就是用户说的「三个搜索框」。
     藏掉顶栏那只，同一时刻画面里就只有一只。 */
  hideSearch?: boolean
  bare?: boolean
  /* bare 已废弃（pagehead 整个删了），参数留着只是兼容旧调用 —— 下次清理时去掉 */
}) {
  const t = TITLES[page]
  const subs: any[] = (base as any)?.subjects ?? []
  const cur = subs.find((s) => s.id === sid) || subs[0]
  /* 距考天数：诚实取，取不到就写「未设考试日期」—— 不编一个倒计时。 */
  const wk = useTool<{ days_left?: number; exam_date?: string }>('plan_week', { days: 1 })
  const daysLeft = wk.data?.days_left
  const done = cur?.lessons_done ?? 0
  const total = cur?.lessons_total ?? 0
  const cv = coverOf(cur)
  /* 封面渐变铺满整个内容区（不是只铺抬头那一条）。
     做法是把它挂到 .content 自己的背景上，background-attachment: fixed ——
     图钉在视口不动，正文从上面滚过去，等于一进屋就有一层环境光。
     只在课程主页挂：课堂/练习页要的是安静的黑，不是海报。 */
  const fullCv = page === 'home' && !!cv
  /* 这门课要不要背单词：后端按词表归属算（datahub.vocab_owner）。
     高数没有词表，就不出现这一项 —— 不是前端写死一份名单。 */
  const hasVocab = !!cur?.has_vocab
  /* AI 生成的配置：左栏按它渲染，顶栏胶囊也按它渲染。
     配置里没有的入口一律不出现 —— 这就是「有对应内容才显示入口」。
     唯一的例外是 B2 那两条死路由（notes / writing），见下面的 ensureEntry。 */
  const navConf = useNavConfig()
  /* 左栏两段由 routes.ts 的 rail 字段定：main 在上、tail 在下。
     配置里出现的 key 已在 lib/nav 的 sanitize 收口过，这里只判段位。 */
  const railMain = navConf.items.filter(x => RAIL_MAIN_KEYS.has(x.key))
  const railTail = ensureEntry(
    navConf.items.filter(x => RAIL_TAIL_KEYS.has(x.key)), 'writing')
  /* 顶栏胶囊：配置里的 tabs；带 vocab 时还要本机真有词书（hasVocab）。
     配置里一条胶囊都没有（模型判断这门课没有可切的面）就保持空着；
     有胶囊但没登记「笔记」时补上 —— 这一页以前只能从全局搜索进。 */
  const tabs = navConf.tabs.length
    ? ensureEntry(navConf.tabs.filter(x => x.key !== 'vocab' || hasVocab), 'notes')
    : []
  /* 哪些页不显示这排胶囊：全局页与工具页（routes.ts 的 courseChrome=false），
     以及一门课都没有的时候（空库）—— 那排 tab 点了也没有内容可切。 */
  const showTabs = subs.length > 0 && ROUTE_BY_KEY[page].courseChrome
    && (page !== 'vocab' || hasVocab) && tabs.length > 0

  return (
    <div className="app app-mn app-icons">
      <aside className="rail rail-icons">
        <div className="lg" title="回工作区列表" onClick={() => onHome && onHome()}
          style={{ cursor: onHome ? 'pointer' : 'default', display: 'flex',
                   alignItems: 'center', justifyContent: 'center' }}>
          <Logo size={26} tone="white" />
        </div>
        <nav className="railnav">
          {railMain.map((it) => (
            <button key={it.key} className={'rb' + (page === it.key ? ' on' : '')}
              title={it.label + (it.why ? ' · ' + it.why : '')} aria-label={it.label}
              onClick={() => onGo(it.key, { sid, entry: 'rail' })}>
              <Icon n={NAV_ICON[it.key] || 'courses'} size={16} />
            </button>
          ))}
        </nav>
        <div className="sp" />
        <nav className="railnav">
          {railTail.map((it) => (
            <button key={it.key} className={'rb' + (page === it.key ? ' on' : '')}
              title={it.label + (it.why ? ' · ' + it.why : '')} aria-label={it.label}
              onClick={() => onGo(it.key)}>
              <Icon n={NAV_ICON[it.key] || 'courses'} size={16} />
            </button>
          ))}
        </nav>
        {/* 来源如实标：AI / 规则兜底 / 默认全量。不弹窗、不抢位置 */}
        <div className="rail-src" title={
          navConf.source === 'ai'
            ? '入口由 ' + (navConf.model || 'WorkBuddy') + ' 生成'
            : navConf.source === 'rules'
              ? '模型不可用，回落规则：' + (navConf.reason || '')
              : '还没生成过，显示默认全量'
        }>
          {navConf.source === 'ai' ? 'AI' : navConf.source === 'rules' ? '规则' : '默认'}
        </div>
      </aside>

      <div className="main">
        {/* 课程主页的背景光：把课程封面糊成一片色，铺满整个工作区（顶栏也在它上面）。
            它不是一张图 —— 是这门课的「环境色」，所以要虚到认不出字，只剩冷暖。
            用绝对定位挂在不滚动的 .main 上：正文滚，底色不动。 */}
        {fullCv ? (
          <div className="shell-cv" aria-hidden="true">
            <i style={{ backgroundImage: `url("${cv}")` }} />
          </div>
        ) : null}
        <header className="top top-ctx">
          {/* 属于某门课的页：左段是当前课程（封面 + 课名 + 分值），点它就是换课 —— 全站只在这一处换。
              不属于某门课的页：只留一个页名，说明「你在哪」，不留空地让版式塌掉。 */}
          {showTabs ? (
            cur ? (
              <div className="tcur">
                <span className={'cv' + (cv ? '' : ' flat')}
                  style={cv ? { backgroundImage: `url("${cv}")` }
                    : { background: clsColor(cur.cls || cur.accent || cur.id) }} />
                <Sel className="tcur-sel" value={String(sid || cur.id)}
                  ariaLabel="切换当前课程"
                  onChange={(v) => (onSid ? onSid(v) : onGo('home', { sid: v }))}
                  options={subs.map((s) => ({
                    value: s.id,
                    label: s.name,
                    note: (s.score ? s.score + ' 分' : '不计分') + ' · ' + (s.lessons_done ?? 0) + '/' + (s.lessons_total ?? 0) + ' 讲',
                  }))} />
              </div>
            ) : <div className="tcur"><span className="cv flat" /><b>还没有课程</b></div>
          ) : (
            <div className="tplain">
              <span className="dot" aria-hidden="true"
                style={{ background: cur ? clsColor(cur.cls || cur.accent || cur.id) : 'var(--tx3)' }} />
              {wsName ? <span className="tws" title="当前工作区">{wsName}</span> : null}
              {t.kick}
            </div>
          )}

          {showTabs ? (
            <div className="tvt" role="tablist" aria-label="这门课的视图">
              {tabs.map((x) => (
                <button key={x.key} role="tab" aria-selected={page === x.key}
                  className={page === x.key ? 'on' : ''}
                  title={x.why || undefined}
                  onClick={() => onGo(x.key, { sid, entry: 'tab' })}>{x.label}</button>
              ))}
            </div>
          ) : null}

          {/* 顶栏搜索框：全站**只有这一只**。
              - 普通页面：在右侧那排 pill 里，跟以前一样（不居中、不挪位置）。
              - 搜索页：同一只框改为居中 —— 不是新画一个，是它挪到中间。
              两只框会让人分不清「刚才打的字去哪了」，所以这里只有一个组件，
              靠 placement 决定放哪儿。 */}
          {page !== 'canvas' && page === 'search' && !hideSearch ? (
            <div className="tmid">
              <TopSearch page={page} initial={searchQ} big
                onSearch={(q) => onGo('search', { q })} />
            </div>
          ) : null}

          <div className="trt">
            {/* 普通页面的搜索框就在这儿 —— 回到它本来的位置，不居中。 */}
            {page !== 'canvas' && page !== 'search' && !hideSearch
              ? <TopSearch page={page} onSearch={(q) => onGo('search', { q })} /> : null}
            {showTabs ? <span className="pill"><b>{done}</b>/{total} 讲</span> : null}
            <span className="pill" title={wk.data?.exam_date ? '考试日期 ' + wk.data.exam_date : '还没设考试日期'}>
              {daysLeft != null ? <>距考 <b>{daysLeft}</b> 天</> : '未设考试日期'}
            </span>
            {topRight}
          </div>
        </header>

        <div className="content">
          {/* 不再有 pagehead 大标题。以前每页顶一条「今日 / 今天怎么排 / 按……现场算」，
              三行里有两行是自我介绍 —— 用户原话：能不能别这么人机。
              每页的内容自己会说话，壳不再替它念旁白。「我在哪」由顶栏左段的页名标回答。 */}
          {children}
        </div>
      </div>
    </div>
  )
}

export function Sec({ title, note, children, style }: { title: string; note?: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div className="blkcard-mn" style={style}>
      <div className="hd"><b>{title}</b>{note ? <span>{note}</span> : null}</div>
      {children}
    </div>
  )
}

export function Kpi({ k, v, unit, pctv, green }: { k: string; v: string | number; unit?: string | number; pctv?: number; green?: boolean }) {
  return (
    <div className="kpi">
      <div className="k">{k}</div>
      <div className="v">{v}{unit ? <small>/ {unit}</small> : null}</div>
      {pctv != null ? <div className={'bar' + (green ? ' g' : '')}><i style={{ width: Math.max(0, Math.min(100, pctv)) + '%' }} /></div> : null}
    </div>
  )
}

export function Row({ nm, v, pctv }: { nm: string; v: string | number; pctv?: number }) {
  return (
    <div className="statrow">
      <span className="nm">{nm}</span>
      <div className="bar"><i style={{ width: Math.max(0, Math.min(100, pctv ?? 0)) + '%' }} /></div>
      <span className="v">{v}</span>
    </div>
  )
}

export function Tag({ children, c }: { children: React.ReactNode; c?: 'a' | 'g' | 'r' }) {
  return <span className={'tagg' + (c ? ' ' + c : '')}>{children}</span>
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="galempty" style={{ padding: '26px 18px', textAlign: 'center' }}>{children}</div>
}

export function Err({ children }: { children: React.ReactNode }) {
  return (
    <div className="blkcard-mn" style={{ borderColor: 'rgba(255,107,74,.4)' }}>
      <div className="hd"><b style={{ color: 'var(--bad)' }}>没取到</b></div>
      <div className="note-mn">{children}</div>
    </div>
  )
}
