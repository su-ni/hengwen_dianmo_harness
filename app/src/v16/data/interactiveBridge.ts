/* ============================================================================
   v16 · 交互式屏桥接（defineInteractiveScreen）
   ----------------------------------------------------------------------------
   一些屏（c/d 批 15 屏）的真实数据逻辑写在 app/src/v16/interactive/<id>.js 里：
   脚本在层创建时自己 boot()、自己走 V16Data.api 取数、自己写 DOM 并写
   layer.dataset.v16Ready（ok / empty / error）。本文件把它们接回 ScreenDef 契约，
   让这 15 屏也能：implemented:true（isMigrated 38/38）、由底座统一等数据就绪
   后再写 data-v16-ready、注入 .v16-ws-banner、支持 V16Data.go 同屏带参 reload
   与「重试」（重挂时重跑交互脚本暴露在 layer.__v16IntBoot 上的入口）。

   约定（interactive/<id>.js）：
     - layer.__v16IntBoot = <入口函数>   // 可重复调用：清状态 → 重新取数 → 写回 data-v16-ready
     - 交互脚本在最终状态写 layer.dataset.v16Ready = 'ok' | 'empty' | 'error'
   本桥接的 load：首挂等脚本自己写完（或复用底座暂存的 __v16EarlyReady）；
   重挂先重跑 __v16IntBoot 再等；apply 只把状态回传（DOM 由脚本负责）。
   ============================================================================ */
import type { ApiError, ScreenCtx, ScreenDef, ScreenStatus } from './types'
import { warn } from './api'

export type InteractiveStatus = 'ok' | 'empty' | 'error'

interface BridgeLayer extends HTMLElement {
  __v16IntBoot?: () => void
  __v16BridgeStarted?: boolean
  __v16EarlyReady?: string
}

function normalizeStatus(raw: unknown): InteractiveStatus | '' {
  const v = String(raw || '')
  return v === 'ok' || v === 'empty' || v === 'error' ? v : ''
}

/** 等交互脚本把 data-v16-ready 写成 ok / empty / error（首挂时脚本可能已写过，由 __v16EarlyReady 暂存） */
function waitInteractiveReady(
  layer: BridgeLayer,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<InteractiveStatus | ''> {
  return new Promise((resolve) => {
    let done = false
    let obs: MutationObserver | null = null
    let timer = 0
    const finish = (v: InteractiveStatus | '') => {
      if (done) return
      done = true
      try { if (obs) obs.disconnect() } catch { /* noop */ }
      try { window.clearTimeout(timer) } catch { /* noop */ }
      try { signal.removeEventListener('abort', onAbort) } catch { /* noop */ }
      resolve(v)
    }
    const read = (): InteractiveStatus | '' => normalizeStatus(layer.dataset.v16Ready)
    const onAbort = () => finish('')
    if (signal.aborted) { finish(''); return }
    try { signal.addEventListener('abort', onAbort, { once: true }) } catch { /* noop */ }
    try {
      obs = new MutationObserver(() => {
        const v = read()
        if (v) finish(v)
      })
      obs.observe(layer, { attributes: true, attributeFilter: ['data-v16-ready'] })
    } catch { /* noop */ }
    timer = window.setTimeout(() => finish(read()), timeoutMs)
    const now = read()
    if (now) finish(now)
  })
}

export function defineInteractiveScreen(
  file: string,
  opts: { needsWorkspace?: boolean; timeoutMs?: number; refreshMotion?: boolean; deferInTransition?: boolean } = {},
): ScreenDef<{ status: InteractiveStatus }> {
  const def: ScreenDef<{ status: InteractiveStatus }> = {
    file,
    implemented: true,
    requiresWorkspace: opts.needsWorkspace !== false,
    needsWorkspace: opts.needsWorkspace !== false,
    async load(ctx: ScreenCtx): Promise<{ status: InteractiveStatus }> {
      const layer = ctx.layer as BridgeLayer
      if (!layer.__v16BridgeStarted) {
        layer.__v16BridgeStarted = true
        /* 首挂：脚本在建层时已自行 boot；若在底座 await 期间已落定，用底座暂存的状态 */
        const early = normalizeStatus(layer.__v16EarlyReady)
        if (early) return { status: early }
      } else {
        /* 重挂（同屏带参 / 工作区切换 / 重试）：交互脚本只在建层时跑一次，这里重跑它的入口。
           同屏带参时 V16Data.go 不写 sessionStorage，这里补写，脚本 readParams 才拿得到新参数。 */
        const keys = Object.keys(ctx.params || {})
        if (keys.length) {
          try { sessionStorage.setItem('v16.params.' + file, JSON.stringify(ctx.params)) } catch { /* noop */ }
        }
        const boot = layer.__v16IntBoot
        if (typeof boot === 'function') {
          try { boot() } catch (e) { warn('interactive boot', file, e) }
        }
      }
      const st = await waitInteractiveReady(layer, ctx.signal, opts.timeoutMs || 25000)
      if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' } as ApiError
      if (!st) throw { kind: 'timeout', message: '页面数据还没准备好（超时）' } as ApiError
      return { status: st }
    },
    apply(_ctx: ScreenCtx, state: { status: InteractiveStatus }): ScreenStatus {
      /* DOM 已由交互脚本渲染完成；这里只把最终状态交回底座（决定 data-v16-ready 与 v16:data） */
      return state.status
    },
    /* setup 留空：交互脚本自己监听 v16:dispose 清理监听/定时器/连接 */
  }
  if (opts.refreshMotion !== undefined) def.refreshMotion = opts.refreshMotion
  if (opts.deferInTransition !== undefined) def.deferInTransition = opts.deferInTransition
  return def
}
