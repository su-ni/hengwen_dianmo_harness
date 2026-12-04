/* ============================================================================
   build/stageBus.ts —— 方案批准 → 进入工作区造物 的一次性信号

   为什么用事件总线：PlanCard 在 Chat 里（组件树很深），BuildLayer 在 App 最外层，
   逐层透传回调要改三层文件。项目里 shotBus.ts / intent.ts 已经是这个套路，
   照它写，一处发、一处收。
   ============================================================================ */

export type StageCue = {
  /** 方案文档 id */
  docId: string
  /** 方案标题（HUD 上可以显示） */
  title: string
  /** 方案正文（用来裁剪巡游页序、拼批准那句话） */
  body?: string
  /** 批准时刻 */
  at: number
}

type Listener = (cue: StageCue) => void

let listener: Listener | null = null

/** App / BuildLayer 挂载时注册 */
export function onStageCue(fn: Listener | null): void {
  listener = fn
}

/** PlanCard 点「按这个来」时发 */
export function fireStageCue(cue: StageCue): void {
  listener?.(cue)
}

/** 供调试：控制台手动触发一次（等价于点了「按这个来」）。
    不传正文时，从后端拉当前工作区最新一份 draft 方案的正文 ——
    这样调试触发和真实点按钮走的是同一份数据。 */
export async function forceStageCue(body?: string): Promise<void> {
  let text = body
  if (!text) {
    try {
      const r = await fetch('/api/ws/' + encodeURIComponent(
        (await fetch('/api/base').then(x => x.json())).ws?.id || '') + '/plans')
        .then(x => x.json())
      const doc = (r?.items || []).find((p: any) => p.status === 'draft') || (r?.items || [])[0]
      if (doc?.id) {
        const d = await fetch('/api/plan-doc/' + encodeURIComponent(doc.id)).then(x => x.json())
        text = d?.doc?.body || ''
      }
    } catch { /* 拉不到就用空，tour 会退回全量 */ }
  }
  fireStageCue({ docId: 'debug', title: '手动触发', body: text || undefined, at: Date.now() })
}

/** 挂到 window 上，方便自动化验证整条链路。
    __stageCue 是异步的（要先拉方案正文），录制脚本时序不好控；
    __stageCueNow 是同步版，传什么正文就立刻触发，专供演示录制。 */
export function exposeStageBus(): void {
  ;(window as any).__stageCue = forceStageCue
  ;(window as any).__stageCueNow = (body?: string) => fireStageCue({
    docId: 'demo', title: '演示方案', body: body || undefined, at: Date.now(),
  })
}
