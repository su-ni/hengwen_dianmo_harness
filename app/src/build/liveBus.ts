/* ============================================================================
   build/liveBus.ts —— 把真实的 SSE 工具事件喂给造物层

   为什么用总线：事件在 Chat.tsx 里产生，施工条/流水面板在 BuildLayer 里，
   两者隔了好几层。项目里 shotBus.ts / stageBus.ts 都是这个套路。

   ★ 边界（用户定过）：造物是「满页面整页造」，不是「工具来一条造一块」。
     这个总线只驱动**施工条上的当前动作 + 工具流水面板**，不驱动造物节奏。
   ============================================================================ */

export type LiveEvent = {
  /** 事件类型：工具开跑 / 工具完成 / 内部小步 / 一轮结束 */
  t: 'run' | 'tool' | 'substep' | 'end'
  /** 真工具名 */
  name: string
  /** 人话描述 */
  desc: string
  /** 耗时（tool 事件有） */
  ms?: number
  /** 是否成功 */
  ok?: boolean
  /** 时间戳 */
  at: number
}

type Listener = (e: LiveEvent) => void
const listeners = new Set<Listener>()

/** BuildLayer / 流水面板挂载时订阅 */
export function onLive(fn: Listener): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** Chat 的 onEvent 顶层调用：把 SSE 帧翻译成一条 LiveEvent */
export function pushLive(ev: Record<string, unknown>): void {
  const t = ev.t as string
  if (t !== 'run' && t !== 'tool' && t !== 'substep' && t !== 'end') return
  const e: LiveEvent = {
    t: t as LiveEvent['t'],
    name: String((ev.n as string) || (ev.tool as string) || ''),
    desc: String((ev.desc as string) || (ev.msg as string) || (ev.label as string) || ''),
    ms: typeof ev.ms === 'number' ? ev.ms : undefined,
    ok: typeof ev.ok === 'boolean' ? ev.ok : undefined,
    at: Date.now(),
  }
  for (const fn of listeners) {
    try { fn(e) } catch { /* 一个订阅者出错不能掐断整条流 */ }
  }
}

/** 最近 N 条流水（供面板重绘时用） */
const history: LiveEvent[] = []
export function liveHistory(): LiveEvent[] {
  // 订阅时顺手记，不订阅时也不漏
  return history.slice(-24)
}
onLive(e => {
  history.push(e)
  if (history.length > 60) history.shift()
})

/** 挂调试口，供验证整条链路（也方便以后手动演示） */
export function exposeLiveBus(): void {
  ;(window as any).__livePush = (e: Partial<LiveEvent> & { t: LiveEvent['t']; name: string }) => {
    // 转成 SSE 原始帧形状（pushLive 吃的是帧，不是 LiveEvent）
    pushLive({ t: e.t, n: e.name, desc: e.desc, ms: e.ms, ok: e.ok })
  }
  ;(window as any).__liveHistory = liveHistory
}
