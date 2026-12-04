/* ============================================================================
   routes.ts —— 页面清单的**唯一真源**

   以前同一份清单散在 8 处：App 的白名单、Shell 的左栏两段、lib/nav 的
   defaultNav/TITLES/NAV_ICON、build/tour 的巡游页序、server/nav.py 的
   CATALOG/TAB_KEYS、server/tools.py 的 _GS_PAGES。新增一页要同步 6–8 个
   文件，漏一处就表现为「点了没反应」或「页在但进不去」—— notes / writing
   两条死路由就是这么漂出来的（docs/前端重构-设计与执行.md 1.2/B1、B2）。

   现在：前端所有页名集合、左栏分组、顶栏胶囊、标题、图标、巡游页序都从
   这张表派生；后端 server/nav.py 的 CATALOG/TAB_KEYS 是同一份 key 的手写
   镜像（不引跨语言构建），由 scripts/gate.mjs 的 3e 段做一致性校验，
   漂了就让质量门变红。

   字段口径：
   - key        路由 key，同时是 hash 页名（#today）与后端 key
   - title      中文页名（左栏 tooltip / 导航默认名）
   - kick       顶栏左段显示的页名；不写 = 同 title
   - face       所属面（7 面信息架构，见 SPEC 3.1）。本步只登记，不做合并
   - icon       左栏图标（必须是 components/Icon.tsx 里存在的名字）
   - needsCourse 页面内容是否依赖「当前课程」上下文（sid）
   - courseChrome 顶栏是否露出课程选择 + 视图胶囊。历史上搜索/技能/作文页
                也露这一排，保持原样；语义上它们并不 needsCourse
   - rail       'main' 左栏上半 / 'tail' 左栏下半 / false 不进左栏
   - tab        是否可作顶栏「这门课的视图」胶囊（对应后端 TAB_KEYS）
   - catalog    是否交给后端 AI 侧边栏挑（对应 nav.py 的 CATALOG）
   - tour       造物巡游的页序（数字小的先巡；不写 = 不参与巡游）
   - fill       整屏一格（内容区定高），懒加载骨架跟着撑满，不压成一条
   ============================================================================ */

import type { IconName } from './components/Icon'

/** 7 面信息架构（SPEC 3.1）。本步只登记归属，不合并页面。 */
export type Face = 'work' | 'class' | 'drill' | 'library' | 'plan' | 'stats' | 'stage'

export type RouteDef = {
  key: string
  title: string
  kick?: string
  face: Face
  icon: IconName
  needsCourse: boolean
  courseChrome: boolean
  rail: 'main' | 'tail' | false
  tab: boolean
  catalog: boolean
  tour?: number
  fill?: boolean
}

/* 顺序即左栏顺序（左栏 = ROUTES 里 rail 为 main/tail 的项按本表顺序过滤）。
   改顺序前先看一眼 Shell 的样子：左栏是每天点的东西，抖动一次用户就要重认。

   写法：先 `as const` 保住 key 的字面量类型（RouteKey 从这里来），再收敛成
   RouteDef[] 给消费方 —— 否则 union 里没写 kick/tour 的那几项取属性会报错。 */
const ROUTE_TABLE = [
  { key: 'today',     title: '今日',         face: 'work',    icon: 'today',     needsCourse: false, courseChrome: false, rail: 'main', tab: false, catalog: true,  tour: 2, fill: true },
  { key: 'home',      title: '课程主页',     kick: '课程',    face: 'class',   icon: 'courses',   needsCourse: true,  courseChrome: true,  rail: 'main', tab: true,  catalog: true,  tour: 1, fill: true },
  { key: 'classroom', title: '课堂',         face: 'class',   icon: 'classroom', needsCourse: true,  courseChrome: true,  rail: 'main', tab: true,  catalog: true,  tour: 3 },
  { key: 'schedule',  title: '课表',         face: 'plan',    icon: 'schedule',  needsCourse: true,  courseChrome: true,  rail: 'main', tab: true,  catalog: true,  tour: 4 },
  { key: 'practice',  title: '练习',         face: 'drill',   icon: 'practice',  needsCourse: true,  courseChrome: true,  rail: 'main', tab: true,  catalog: true,  tour: 5 },
  /* 这节课的笔记：跟课程走，入口在顶栏胶囊（和「课堂/练习」同一排）。
     不进左栏 —— 左栏那个「笔记（全部课）」是翻旧账的，两个入口同时存在
     是有意的，但图标条上放两个一样的笔会分不清。 */
  { key: 'notes',     title: '笔记',         face: 'library', icon: 'writing',   needsCourse: true,  courseChrome: true,  rail: false,  tab: true,  catalog: true },
  /* 全部课的笔记：不跟课程走，所以留在左栏。 */
  { key: 'notesAll',  title: '笔记（全部课）', kick: '笔记', face: 'library', icon: 'writing',  needsCourse: false, courseChrome: false, rail: 'main', tab: false, catalog: true,  tour: 11 },
  { key: 'vocab',     title: '背单词',       face: 'drill',   icon: 'vocab',     needsCourse: true,  courseChrome: true,  rail: 'main', tab: true,  catalog: true,  tour: 6, fill: true },
  { key: 'exam',      title: '考场',         face: 'drill',   icon: 'exam',      needsCourse: false, courseChrome: false, rail: 'tail', tab: false, catalog: true,  tour: 7 },
  { key: 'stats',     title: '统计',         face: 'stats',   icon: 'stats',     needsCourse: false, courseChrome: false, rail: 'tail', tab: false, catalog: true,  tour: 8 },
  { key: 'courses',   title: '课程库',       face: 'class',   icon: 'courses',   needsCourse: false, courseChrome: false, rail: 'tail', tab: false, catalog: true,  tour: 9 },
  { key: 'canvas',    title: '画布',         face: 'class',   icon: 'canvas',    needsCourse: false, courseChrome: false, rail: 'tail', tab: false, catalog: true, fill: true },
  /* 截图库：课堂按 S 存的帧、画布导出的图、上传的图，全在这儿翻。 */
  { key: 'shots',     title: '截图库',       face: 'library', icon: 'img',       needsCourse: false, courseChrome: false, rail: 'tail', tab: false, catalog: true,  tour: 10 },
  /* 作文：全局工具页（只读 base，不跟课程）。以前没有任何入口，只能手改
     hash 进 —— 现在挂左栏下半，跟截图库同一组工具。 */
  { key: 'writing',   title: '作文',         face: 'library', icon: 'md',        needsCourse: false, courseChrome: true,  rail: 'tail', tab: false, catalog: true },
  { key: 'skills',    title: '技能中心',     kick: '本机',    face: 'stats',   icon: 'stack',     needsCourse: false, courseChrome: true,  rail: 'tail', tab: false, catalog: true },
  { key: 'haloflux',  title: 'haloflux',     kick: '本机',    face: 'stage',   icon: 'canvas',    needsCourse: false, courseChrome: true,  rail: 'tail', tab: false, catalog: true },
  { key: 'agent',     title: '设置',         face: 'stats',   icon: 'agent',     needsCourse: false, courseChrome: false, rail: 'tail', tab: false, catalog: true },
  /* 搜索：不吃壳里的胶囊以外的任何页内导航，也不算后端可挑的入口
     （它是「随时随地」的浮层/页，不是工作区侧栏的一项）。 */
  { key: 'search',    title: '搜索',         face: 'library', icon: 'search',    needsCourse: false, courseChrome: true,  rail: false,  tab: false, catalog: false },
  /* 工作区列表：两级结构的第一级，不吃壳（App 里单独渲染）。 */
  { key: 'index',     title: '工作区',       face: 'work',    icon: 'folder',    needsCourse: false, courseChrome: false, rail: false,  tab: false, catalog: false },
] as const satisfies readonly RouteDef[]

/** 收敛后的读法：字段齐全（可选项为 undefined），顺序与 ROUTE_TABLE 一致。 */
export const ROUTES: readonly RouteDef[] = ROUTE_TABLE

export type RouteKey = (typeof ROUTE_TABLE)[number]['key']

/** key → 定义。查表比到处写 if 链好读，也保证 key 拼错时类型当场报。 */
export const ROUTE_BY_KEY: Record<RouteKey, RouteDef> = Object.fromEntries(
  ROUTES.map((r) => [r.key, r as RouteDef]),
) as Record<RouteKey, RouteDef>

/** 全部合法页名（App.tsx 的 hash 白名单）。 */
export const ROUTE_KEYS: RouteKey[] = ROUTE_TABLE.map((r) => r.key)

/** 从字面量表里挑 key：经 ROUTE_TABLE（而不是收敛后的 RouteDef[]）取，
    这样返回的是 RouteKey 而不是 string。 */
const keysWhere = (pred: (r: RouteDef) => boolean): RouteKey[] =>
  ROUTE_TABLE.filter(pred).map((r) => r.key)

/** 后端运行时的页名是字符串（地址栏/接口/模型输出），这里做一次收口。 */
export function isRouteKey(k: string): k is RouteKey {
  return Object.prototype.hasOwnProperty.call(ROUTE_BY_KEY, k)
}

/** 左栏图标条：main 在上、tail 在下，各按 ROUTES 顺序。 */
export const RAIL_MAIN: RouteKey[] = keysWhere((r) => r.rail === 'main')
export const RAIL_TAIL: RouteKey[] = keysWhere((r) => r.rail === 'tail')

/** 顶栏「这门课的视图」胶囊候选（顺序即默认顺序）。 */
export const TAB_ROUTES: RouteKey[] = keysWhere((r) => r.tab)

/** 交给后端 AI 侧边栏挑的页（server/nav.py 的 CATALOG 必须与这组 key 一致）。 */
export const CATALOG_ROUTES: RouteKey[] = keysWhere((r) => r.catalog)

/** 造物巡游页序（build/tour.ts 的 TOUR）。 */
export const TOUR_KEYS: RouteKey[] = ROUTE_TABLE
  .flatMap((r) => ('tour' in r && r.tour != null ? [{ key: r.key, n: r.tour }] : []))
  .sort((a, b) => a.n - b.n)
  .map((x) => x.key)

/** 纯 JSON 可直读的清单（给后端/脚本对齐用，不含函数与 React 类型）。 */
export const ROUTES_JSON = ROUTES.map((r) => ({
  key: r.key, title: r.title, face: r.face,
  needsCourse: r.needsCourse, rail: r.rail, tab: r.tab, catalog: r.catalog,
}))
