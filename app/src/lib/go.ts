/* ============================================================================
   lib/go.ts —— 全站唯一的页面跳转口

   背景：文档 1.2/B4 数出 9 处写入口，其中 8 处绕过 App 的 go() 直接
   `location.hash = 'xxx'`：不携带当前科目（sid）、不记 entry（顶栏还是左栏
   进来的），练习页因此拿不到「该按当前讲次还是整门课」的上下文。

   做法：App 挂载时把自己的 go() 注册进来，任何组件（Chat / ModelPicker /
   Vocab / Classroom 这些拿不到 props 回调的深层组件）都调 goPage()。
   注册还没发生（首帧、单测）时退回写 hash —— 跟改造前的行为一致，
   不会出现「点了一下没反应」。

   注意：这里只做「去哪个页面」的转交，不持有路由状态。地址栏的同步仍然
   由 App 的 [page] effect 负责，避免两处各写一份 hash（实测会互相顶回）。
   ============================================================================ */

import { isRouteKey, type RouteKey } from '../routes'

export type GoOpts = {
  /** 带上要切换到的科目；不传 = 沿用当前科目 */
  sid?: string
  /** 从哪条路进去的：顶栏胶囊 = tab，左栏图标 = rail */
  entry?: 'tab' | 'rail'
  /** 搜索词：只有搜索页用，落进 #search?q=… */
  q?: string
}

type GoFn = (p: RouteKey, o?: GoOpts) => void

let current: GoFn | null = null

/** App 挂载时注册；传 null 注销。 */
export function bindGo(fn: GoFn | null): void {
  current = fn
}

export function goPage(p: RouteKey, o?: GoOpts): void {
  if (!isRouteKey(p)) return
  if (current) { current(p, o); return }
  /* 还没注册：退回改造前的写法，行为不变 */
  location.hash = o?.q ? p + '?q=' + encodeURIComponent(o.q) : p
}
