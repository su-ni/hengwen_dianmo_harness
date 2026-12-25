import type { ScreenCtx, ScreenDef } from '../../types'
import { el, fmt } from '../../dom'

/* onboard · 首启引导（无壳，全局屏）
   - 真实接口：GET /api/base（onboarded、当前工作区）；「开始用 / 跳过」→ POST /api/onboard {done:true} → go('home.html')
   - 第 3 步「搜课 → 核时长 → 入库 / 第 4 讲」是流程示意（data-v16-demo="walkthrough"，注明示例流程），不真跑 bili_*
   - 第 1 / 2 步有真实工作区时显示真实值；没有工作区时如实显示还没有工作区 */

interface OnboardState {
  onboarded: boolean
  baseFailed: boolean
}

async function load(ctx: ScreenCtx): Promise<OnboardState> {
  return {
    onboarded: !!(ctx.base && ctx.base.onboarded),
    baseFailed: !ctx.base && !!ctx.baseError,
  }
}

function setWithDot(span: Element | null, text: string): void {
  if (!span) return
  const kids = Array.from(span.childNodes)
  for (const n of kids) {
    if (n.nodeType === 3) span.removeChild(n)
  }
  span.appendChild(document.createTextNode(text))
}

function ensureWalkthroughNote(col: HTMLElement | null): void {
  if (!col) return
  let note = col.querySelector<HTMLElement>('.ob-demo-note')
  if (!note) {
    note = el('p', 'ob-demo-note', '示例流程 · 真实搜课、核时长与入库在问点墨里完成')
    const pipe = col.querySelector('.ob-pipe')
    if (pipe && pipe.parentNode === col) col.insertBefore(note, pipe.nextSibling)
    else col.appendChild(note)
  }
}

function apply(ctx: ScreenCtx, state: OnboardState): 'ok' | 'empty' {
  const root = ctx.root
  const stage = root.querySelector<HTMLElement>('.stage') || root
  const ws = ctx.ws
  const base = ctx.base
  const baseSubs = base && Array.isArray(base.subjects) ? base.subjects : []
  const lessonsTotal = baseSubs.reduce((n: number, s: any) => n + (Number(s && s.lessons_total) || 0), 0)

  /* ① 工作区卡：真实工作区 / 还没有工作区 / 连不上本机 */
  const ava = stage.querySelector<HTMLElement>('.ob-ws-ava')
  const name = stage.querySelector<HTMLElement>('.ob-ws-tx b')
  const meta = stage.querySelector<HTMLElement>('.ob-ws-tx em')
  const tag = stage.querySelector<HTMLElement>('.ob-ws-tag')
  if (ws) {
    const days = ws.exam_date ? fmt.daysLeft(ws.exam_date) : null
    if (ava) ava.textContent = (ws.name || '学').slice(0, 1)
    if (name) name.textContent = ws.name
    if (meta) {
      meta.textContent = ws.exam_date
        ? fmt.date(ws.exam_date) + ' · ' + (days != null ? '距 ' + Math.max(days, 0) + ' 天' : '距考未知')
        : '考试日期未设'
    }
    if (tag) tag.textContent = lessonsTotal > 0 ? lessonsTotal + ' 讲' : ws.subject_ids.length + ' 科'
  } else if (state.baseFailed) {
    if (ava) ava.textContent = '—'
    if (name) name.textContent = '本机服务未连接'
    if (meta) meta.textContent = '引导记录暂时读不到，也可以先继续'
    if (tag) tag.textContent = '—'
  } else {
    if (ava) ava.textContent = '—'
    if (name) name.textContent = '还没有工作区'
    if (meta) meta.textContent = '开始用之后，在首页说一句话建一个'
    if (tag) tag.textContent = '0 科'
  }

  /* ② 需求句（示例）→ 回执：有真实工作区就写真实信息 */
  const bubble = stage.querySelector<HTMLElement>('.ob-bubble')
  if (bubble) bubble.setAttribute('data-v16-demo', 'example')
  const recH = stage.querySelector<HTMLElement>('.ob-receipt-tx b')
  const recS = stage.querySelector<HTMLElement>('.ob-receipt-tx span')
  const check = stage.querySelector<HTMLElement>('.ob-check')
  if (ws) {
    if (recH) recH.textContent = '当前工作区：'
    if (recS) {
      const parts = [ws.name]
      if (lessonsTotal > 0) parts.push(lessonsTotal + ' 讲')
      parts.push(ws.minutes_per_day != null ? '每天 ' + ws.minutes_per_day + ' 分钟' : '每日时长未设')
      recS.textContent = parts.join(' · ')
    }
    if (check) check.style.display = ''
  } else {
    if (recH) recH.textContent = state.baseFailed ? '本机服务未连接' : '还没有工作区'
    if (recS) recS.textContent = state.baseFailed ? '连不上本机服务，引导状态暂时读不到' : '点「开始用」去首页建一个'
    if (check) check.style.display = 'none'
  }

  /* ③ 流程示意：标注示例，不干跑真实工具 */
  const pipe = stage.querySelector<HTMLElement>('.ob-pipe')
  if (pipe) {
    pipe.setAttribute('data-v16-demo', 'walkthrough')
    const result = pipe.querySelector<HTMLElement>('.ob-result')
    if (result) result.setAttribute('data-v16-demo', 'walkthrough')
    ensureWalkthroughNote(pipe.parentElement as HTMLElement | null)
  }

  if (ctx.layer) ctx.layer.dataset.v16Onboarded = state.onboarded ? '1' : '0'
  return state.baseFailed ? 'empty' : 'ok'
}

const def: ScreenDef<OnboardState> = {
  file: 'onboard.html',
  implemented: true,
  requiresWorkspace: false,
  needsWorkspace: false,
  load,
  apply,
}

export default def
