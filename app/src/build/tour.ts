/* ============================================================================
   build/tour.ts —— 多页连续巡游的页序与状态

   一页造完 → 自动翻下一页 → 再造 → 直到最后一页收场。
   ★ v6：页序按**本次方案正文**动态裁剪 —— 方案只说"找课+排课"，
     就只巡 home / courses / schedule / today，不硬跑 11 页。
   ============================================================================ */

import { TOUR_KEYS, type RouteKey } from '../routes'

/** 全量页序（没给方案正文时的兜底），跟真实导航一致。
    页序在 routes.ts 里用 tour 字段登记（1 起，数字小的先巡）：
    跳过 index（首屏）、haloflux（本身是可视化）、agent/skills/search（工具页）。 */
export const TOUR: RouteKey[] = TOUR_KEYS.slice()

/** 方案正文里的关键词 → 该巡的页。
    一条正文可能命中多页；按 TOUR 的先后排，保证顺序稳定。 */
const RULES: { re: RegExp; pages: RouteKey[] }[] = [
  // 「找一门…课 / 搜…课程 / 计算机基础的课」这类都要命中，
  // 不能只写"课程"两字 —— 口语里常只说"课"。
  { re: /搜.{0,6}课|找.{0,6}课|课程|入库|导入|科目|视频|讲次|上课|学.{0,4}课|的课/, pages: ['home', 'courses', 'classroom'] },
  { re: /排课|课表|计划|每天|分钟|拆到|日程|考试日期|备考/, pages: ['schedule', 'today'] },
  { re: /真题|试卷|卷子|考场|历年/, pages: ['exam'] },
  { re: /刷题|练习|题库|题源|语法专项|出题/, pages: ['practice'] },
  { re: /单词|词汇|词书|背词/, pages: ['vocab'] },
  { re: /笔记|导图|知识图|当堂|截图/, pages: ['notesAll', 'shots'] },
  { re: /统计|熟练度|掌握|进度|复习|回顾/, pages: ['stats', 'today'] },
]

/** 按方案正文算出这次要巡的页。
    ★ 不再"命中为空就退回全量" —— 那会让一句简单的话也硬跑 11 页。
      只给 home 打底，宁可少巡也不多跑。 */
export function pagesForPlan(text?: string): RouteKey[] {
  if (!text || !text.trim()) return TOUR.slice()   // 没给正文才用全量（调试/兼容）
  const hit = new Set<RouteKey>()
  for (const r of RULES) if (r.re.test(text)) for (const p of r.pages) hit.add(p)
  const picked = TOUR.filter(p => hit.has(p))
  if (!picked.includes('home')) picked.unshift('home')
  return picked
}

export type TourState = {
  active: boolean
  index: number
  startedAt: number
  /** 本次巡游的页序（动态算出来的） */
  pages: RouteKey[]
  /** 页序是谁定的：模型 / 规则 / 默认全量。界面上要如实标出来 */
  source: 'model' | 'rules' | 'default'
  /** 模型没接时的真实原因（不编） */
  reason?: string
}

const state: TourState = {
  active: false, index: 0, startedAt: 0,
  pages: TOUR.slice(), source: 'default',
}

/** 问后端模型「这份方案要巡哪些页」。
    模型没接时后端会如实回 model:false，这里回落到关键词规则 ——
    绝不假装用了模型。 */
export async function resolvePages(text?: string): Promise<void> {
  if (!text || !text.trim()) {
    state.pages = TOUR.slice(); state.source = 'default'; state.reason = undefined
    return
  }
  try {
    const r = await fetch('/api/tour/pages', {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ text: text.slice(0, 2000), allowed: TOUR }),
    }).then(x => x.json())
    if (r?.model && Array.isArray(r.pages) && r.pages.length) {
      const allow = new Set<string>(TOUR as string[])
      const pages = (r.pages as string[]).filter(p => allow.has(p)) as RouteKey[]
      if (pages.length) {
        if (!pages.includes('home')) pages.unshift('home')
        state.pages = pages
        state.source = 'model'
        state.reason = r.model_name ? String(r.model_name) : undefined
        return
      }
    }
    state.reason = r?.reason ? String(r.reason) : undefined
  } catch (e) {
    state.reason = String(e)
  }
  // 回落：关键词规则
  state.pages = pagesForPlan(text)
  state.source = 'rules'
}

/** 开一次巡游。
    同步先用规则定页序（保证立刻能开跑），然后异步问模型；
    模型真接了且还在第一页时才覆盖，避免翻到第 3 页突然换页序。 */
export function tourStart(planText?: string): void {
  state.active = true
  state.index = 0
  state.startedAt = Date.now()
  state.pages = pagesForPlan(planText)
  state.source = planText ? 'rules' : 'default'
  state.reason = undefined
  void resolvePages(planText).then(() => {
    // resolvePages 内部会在 model 命中时改 state.pages；
    // 这里只在还没翻页时让它生效，否则保持原页序继续跑完
    if (state.index > 0 && state.source === 'model') {
      state.source = 'rules'
      state.pages = pagesForPlan(planText)
    }
  })
}

export function tourStop(): void {
  state.active = false
}

/** 当前应该造哪一页 */
export function tourPage(): RouteKey | null {
  if (!state.active) return null
  return state.pages[state.index] ?? null
}

/** 一页造完，返回下一页；没有下一页就返回 null 并结束巡游 */
export function tourNext(): RouteKey | null {
  if (!state.active) return null
  state.index += 1
  if (state.index >= state.pages.length) {
    state.active = false
    return null
  }
  return state.pages[state.index]
}

export function tourInfo(): {
  active: boolean; index: number; total: number; page: RouteKey | null
  pages: RouteKey[]; source: TourState['source']; reason?: string
} {
  return {
    active: state.active,
    index: state.index,
    total: state.pages.length,
    page: tourPage(),
    pages: state.pages.slice(),
    source: state.source,
    reason: state.reason,
  }
}

/** 挂调试口，供验证巡游进度 */
export function exposeTour(): void {
  ;(window as any).__tourInfo = tourInfo
  ;(window as any).__tourPagesForPlan = pagesForPlan
}
