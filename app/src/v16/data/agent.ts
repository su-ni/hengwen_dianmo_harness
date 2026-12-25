/* ============================================================================
   v16 松果工作台 · 跨屏共享的流式运行状态（V16Data.agent）
   ----------------------------------------------------------------------------
   - start() 把 api.agentStream 的 token/think/run/tool/step/substep/retract/end
     累积成 AgentRunSnapshot 并广播给订阅屏
   - 切屏不取消正在进行的 run；只有 stop()/abort()/新 start(replace)/页面卸载才终止
   - 所有订阅回调都包 try/catch，日志只用 console.warn
   ============================================================================ */
import type {
  AgentEnd,
  AgentRunEvent,
  AgentRunSnapshot,
  AgentStreamBody,
  AgentStreamHandlers,
  Result,
  V16AgentApi,
} from './types'
import { apiCore, warn } from './api'

let runSeq = 0
let currentRun: AgentRunSnapshot | null = null
const listeners = new Set<(ev: AgentRunEvent) => void>()
let activeController: AbortController | null = null
let stopWaiters: Array<() => void> = []

function emit(ev: AgentRunEvent): void {
  for (const cb of Array.from(listeners)) {
    try { cb(ev) } catch (e) { warn('agent listener', e) }
  }
}

function resolveStopWaiters(): void {
  const list = stopWaiters
  stopWaiters = []
  for (const fn of list) {
    try { fn() } catch { /* noop */ }
  }
}

function toolCallFromEvent(ev: any): AgentRunSnapshot['toolCalls'][number] {
  return {
    name: String(ev && (ev.n ?? ev.tool ?? ev.name) != null ? (ev.n ?? ev.tool ?? ev.name) : ''),
    args: ev && ev.args,
    ok: ev && ev.ok !== undefined ? !!ev.ok : undefined,
    ms: ev && typeof ev.ms === 'number' ? ev.ms : undefined,
    summary: ev && ev.summary !== undefined ? String(ev.summary) : undefined,
    ui: ev && ev.ui,
    error: ev && ev.error ? String(ev.error) : undefined,
    needConfirm: !!(ev && ev.need_confirm),
  }
}

function finalizeEnd(snap: AgentRunSnapshot, end: AgentEnd): void {
  snap.end = end || null
  snap.pending = end && end.pending ? end.pending : null
  snap.ask = end && end.ask ? end.ask : null
  if (end && end.text && !snap.text) snap.text = String(end.text)
  if (end && Array.isArray(end.trace) && !snap.toolCalls.length) {
    for (const t of end.trace) {
      if (t && typeof t === 'object' && (t.tool || t.name)) {
        snap.toolCalls.push({
          name: String(t.tool ?? t.name ?? ''),
          args: t.args,
          ok: t.ok !== undefined ? !!t.ok : undefined,
          ms: typeof t.ms === 'number' ? t.ms : undefined,
          summary: t.summary !== undefined ? String(t.summary) : undefined,
          ui: t.ui,
          error: t.error ? String(t.error) : undefined,
          needConfirm: !!t.need_confirm,
        })
      }
    }
  }
  if (end && (end as any).session_id) snap.sessionId = String((end as any).session_id)
  else if (end && end.ctx && end.ctx.session_id) snap.sessionId = String(end.ctx.session_id)
  if (end && end.stopped) {
    snap.status = 'stopped'
    snap.error = null
  } else if (end && end.ok) {
    snap.status = 'done'
    snap.error = null
  } else {
    snap.status = 'error'
    snap.error = { kind: 'business', message: String((end && end.error) || '这一轮没跑完') }
  }
  snap.updatedAt = Date.now()
  resolveStopWaiters()
}

function isRunning(): boolean {
  return !!currentRun && (currentRun.status === 'running' || currentRun.status === 'stopping')
}

async function start(
  body: AgentStreamBody,
  opts: { screen?: string; handlers?: AgentStreamHandlers; replace?: boolean } = {},
): Promise<Result<AgentEnd>> {
  const screen = opts.screen || ''
  if (isRunning()) {
    if (opts.replace === false) {
      return { ok: false, data: null, error: { kind: 'business', message: '当前有进行中的轮次' }, ms: 0 }
    }
    await stop()
  }
  const id = ++runSeq
  const snap: AgentRunSnapshot = {
    id,
    status: 'running',
    body: body || { text: '' },
    text: '',
    think: '',
    trace: [],
    toolCalls: [],
    pending: null,
    ask: null,
    end: null,
    error: null,
    startedAt: Date.now(),
    updatedAt: Date.now(),
    sessionId: null,
    screen: screen || undefined,
  }
  currentRun = snap
  const ctl = new AbortController()
  activeController = ctl
  const user = opts.handlers || {}
  let reportedError = false
  const touch = () => { snap.updatedAt = Date.now() }
  const stale = () => snap.id !== runSeq || currentRun !== snap
  emit({ type: 'state', run: snap })

  const h: AgentStreamHandlers = {
    onToken(d: string) {
      if (stale()) return
      snap.text += d
      touch()
      emit({ type: 'token', run: snap, d })
      try { user.onToken?.(d) } catch (e) { warn('agent onToken', e) }
    },
    onThink(d: string) {
      if (stale()) return
      snap.think += d
      touch()
      emit({ type: 'think', run: snap, d })
      try { user.onThink?.(d) } catch (e) { warn('agent onThink', e) }
    },
    onRun(ev: any) {
      if (stale()) return
      snap.trace.push(ev)
      touch()
      emit({ type: 'state', run: snap })
      try { user.onRun?.(ev) } catch (e) { warn('agent onRun', e) }
    },
    onTool(ev: any) {
      if (stale()) return
      snap.trace.push(ev)
      snap.toolCalls.push(toolCallFromEvent(ev))
      touch()
      emit({ type: 'tool', run: snap, ev })
      try { user.onTool?.(ev) } catch (e) { warn('agent onTool', e) }
    },
    onStep(ev: any) {
      if (stale()) return
      snap.trace.push(ev)
      touch()
      emit({ type: 'state', run: snap })
      try { user.onStep?.(ev) } catch (e) { warn('agent onStep', e) }
    },
    onEvent(ev: any) {
      if (stale()) return
      const t = ev && ev.t
      if (t === 'retract') {
        /* 闸门打回后重答：旧正文作废，避免同一句话说两遍 */
        snap.text = ''
        touch()
        emit({ type: 'state', run: snap })
        try { user.onEvent?.(ev) } catch (e) { warn('agent onEvent', e) }
        return
      }
      if (t === 'substep' || t === 'memory') {
        snap.trace.push(ev)
        touch()
        emit({ type: 'state', run: snap })
      }
      try { user.onEvent?.(ev) } catch (e) { warn('agent onEvent', e) }
    },
    onEnd(end: AgentEnd) {
      if (stale()) return
      finalizeEnd(snap, end)
      emit({ type: 'state', run: snap })
      emit({ type: 'end', run: snap, end })
      try { user.onEnd?.(end) } catch (e) { warn('agent onEnd', e) }
    },
    onError(err) {
      if (stale()) return
      reportedError = true
      if (err && err.kind === 'aborted') return
      try { user.onError?.(err) } catch (e) { warn('agent onError', e) }
    },
  }

  let res: Result<AgentEnd>
  try {
    res = await apiCore.agentStream(body, h, ctl.signal)
  } catch (e: any) {
    res = {
      ok: false, data: null,
      error: { kind: 'business', message: String(e && e.message ? e.message : e || '这一轮没跑完') },
      ms: 0,
    }
  }
  if (activeController === ctl) activeController = null
  if (!stale()) {
    if (res.ok && res.data) {
      if (!snap.end) {
        finalizeEnd(snap, res.data)
        emit({ type: 'state', run: snap })
        emit({ type: 'end', run: snap, end: res.data })
      }
    } else if (!snap.end) {
      const err = res.error || { kind: 'business' as const, message: '这一轮没跑完' }
      if (snap.status === 'stopping' || err.kind === 'aborted') {
        snap.status = 'stopped'
        snap.updatedAt = Date.now()
        emit({ type: 'state', run: snap })
      } else if (snap.status !== 'stopped') {
        snap.status = 'error'
        snap.error = err
        snap.updatedAt = Date.now()
        emit({ type: 'state', run: snap })
        emit({ type: 'error', run: snap, error: err })
        if (!reportedError) {
          try { user.onError?.(err) } catch (e) { warn('agent onError', e) }
        }
      }
    }
    resolveStopWaiters()
  }
  return res
}

async function stop(): Promise<void> {
  const snap = currentRun
  if (!snap || (snap.status !== 'running' && snap.status !== 'stopping')) {
    try { activeController?.abort() } catch { /* noop */ }
    return
  }
  const ctl = activeController
  if (snap.status === 'running') {
    snap.status = 'stopping'
    snap.updatedAt = Date.now()
    emit({ type: 'state', run: snap })
  }
  const waited = new Promise<void>((resolve) => { stopWaiters.push(resolve) })
  try {
    const stopRes = await apiCore.agentStop()
    if (!stopRes.ok && stopRes.error && stopRes.error.kind !== 'aborted') {
      warn('agent stop', stopRes.error.message)
    }
  } catch { /* 停不下来也要继续等/abort */ }
  const timeout = new Promise<'timeout'>((resolve) => {
    window.setTimeout(() => resolve('timeout'), 3000)
  })
  const r = await Promise.race([waited.then(() => 'done' as const), timeout])
  if (r === 'timeout' && snap.status === 'stopping') {
    try { ctl?.abort() } catch { /* noop */ }
    snap.status = 'stopped'
    snap.updatedAt = Date.now()
    emit({ type: 'state', run: snap })
  }
  resolveStopWaiters()
}

function abort(): void {
  try { activeController?.abort() } catch { /* noop */ }
  const snap = currentRun
  if (snap && (snap.status === 'running' || snap.status === 'stopping')) {
    snap.status = 'stopped'
    snap.updatedAt = Date.now()
    emit({ type: 'state', run: snap })
  }
  resolveStopWaiters()
}

function attach(screen: string): void {
  if (currentRun && screen) currentRun.screen = String(screen)
}

function current(): AgentRunSnapshot | null {
  return currentRun
}

function subscribe(cb: (ev: AgentRunEvent) => void): () => void {
  if (typeof cb !== 'function') return () => {}
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

function reset(): void {
  if (isRunning()) return
  currentRun = null
}

export const agentApi: V16AgentApi = {
  start,
  stop,
  abort,
  attach,
  current,
  isRunning,
  subscribe,
  reset,
}
