/* ============================================================================
   v16 松果工作台 · 请求层（唯一允许调用 fetch 的模块）
   ----------------------------------------------------------------------------
   - /api/tool/{name} 统一 {args, confirm} 包装 + 外层回执解包
   - GET/POST/PUT/DELETE JSON 请求（根相对 /api/...）
   - 超时 / 网络重试（仅幂等读）/ inflight 去重 / 可选内存缓存
   - SSE：/api/tool/{name}/run（idle 15s）与 /api/agent/stream（idle 30s，无总超时）
   - 错误归一化为 Result<T>；aborted 静默；日志只用 console.warn，绝不 console.error
   ============================================================================ */
import type {
  AgentEnd,
  AgentStreamBody,
  AgentStreamHandlers,
  ApiError,
  RequestOpts,
  Result,
  StreamHandlers,
  ToolOpts,
  V16Api,
} from './types'

const DEFAULT_TIMEOUT = 10_000
const TOOL_TIMEOUT = 30_000
const TOOL_RUN_IDLE = 15_000
const AGENT_IDLE = 30_000

/* 写工具白名单：即便调用点忘了 write:true，也绝不重试（重发可能多落一条） */
const WRITE_TOOLS = new Set([
  'submit_exam', 'grade_answer', 'grade_word', 'save_note', 'delete_note',
  'plan_today', 'plan_doc_write', 'course_add', 'course_add_many', 'intake_pick',
  'intake_confirm', 'intake_commit', 'bili_verify', 'set_exam_date',
])

let cacheScope: () => string = () => ''
export function setCacheScope(fn: () => string): void { cacheScope = typeof fn === 'function' ? fn : () => '' }
function scopeKey(): string { try { return String(cacheScope() || '') } catch { return '' } }

export function warn(...args: any[]): void {
  try { console.warn('[v16data]', ...args) } catch { /* noop */ }
}

function now(): number {
  try { return performance.now() } catch { return Date.now() }
}
function elapsed(t0: number): number { return Math.max(0, Math.round(now() - t0)) }
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => { window.setTimeout(resolve, ms) })
}

function hostName(): string {
  try { return (typeof location !== 'undefined' && location.host) ? location.host : '127.0.0.1:8770' } catch { return '127.0.0.1:8770' }
}

function abortedError(): ApiError { return { kind: 'aborted', message: '已取消' } }
function timeoutError(ms: number): ApiError {
  const sec = Math.max(1, Math.round(ms / 1000))
  return { kind: 'timeout', message: '等了 ' + sec + ' 秒还没回来' }
}
function networkError(detail?: string): ApiError {
  return { kind: 'network', message: '连不上本机服务（' + hostName() + '）' + (detail ? '：' + detail : '') }
}

export function isAbortError(e: any): boolean {
  if (!e) return false
  if (e.kind === 'aborted' || e.name === 'AbortError') return true
  return /aborted|abort/i.test(String(e.message ?? e))
}

function abortedResult<T>(ms = 0): Result<T> {
  return { ok: false, data: null, error: abortedError(), ms }
}

function hasHeader(headers: Record<string, string>, name: string): boolean {
  const low = name.toLowerCase()
  for (const k of Object.keys(headers)) if (k.toLowerCase() === low) return true
  return false
}

function stableStringify(v: any): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null'
  if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']'
  const keys = Object.keys(v).sort()
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}'
}

function buildUrl(path: string, query?: RequestOpts['query']): string {
  let p = String(path || '')
  if (!/^https?:\/\//i.test(p) && !p.startsWith('/')) p = '/' + p
  if (!query) return p
  const parts: string[] = []
  for (const k of Object.keys(query)) {
    const v = query[k]
    if (v === undefined || v === null) continue
    parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)))
  }
  if (!parts.length) return p
  return p + (p.indexOf('?') >= 0 ? '&' : '?') + parts.join('&')
}

function extractErrMessage(parsed: any, fallback: string): string {
  if (typeof parsed === 'string' && parsed.trim()) return parsed.trim()
  if (parsed && typeof parsed === 'object') {
    const raw = parsed.error ?? parsed.detail ?? parsed.message
    if (typeof raw === 'string' && raw.trim()) return raw.trim()
    if (Array.isArray(raw)) {
      const msgs = raw.map((x: any) => {
        if (typeof x === 'string') return x
        if (x && typeof x === 'object') {
          const loc = Array.isArray(x.loc) ? x.loc.join('.') : ''
          return (loc ? loc + ': ' : '') + String(x.msg ?? x.message ?? '')
        }
        return String(x)
      }).filter(Boolean)
      if (msgs.length) return msgs.join('；')
    }
    if (raw != null && typeof raw === 'object') {
      try { return JSON.stringify(raw).slice(0, 200) } catch { /* noop */ }
    }
  }
  return fallback
}

function classifyFetchError(e: any, outerAborted: boolean, timedOut: boolean, timeoutMs: number): ApiError {
  if (timedOut) return timeoutError(timeoutMs)
  if (outerAborted || isAbortError(e)) return abortedError()
  const msg = e && e.message ? String(e.message) : String(e || '')
  return networkError(msg && msg !== 'Failed to fetch' ? msg : '')
}

interface ExecOutcome<T> {
  result: Result<T>
  headers: Headers | null
}

function parseToolEnvelope<T>(raw: any, ms: number, status: number): Result<T> {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, data: null, error: { kind: 'parse', message: '工具回执不是 JSON 对象' }, ms, status }
  }
  const data = raw.data !== undefined ? raw.data : null
  const innerErr = data && typeof data === 'object' && !Array.isArray(data) ? (data as any).error : null
  const needConfirm = !!raw.need_confirm
  const blocked = !!raw.blocked
  if (blocked) {
    return {
      ok: false, data: data as T, error: { kind: 'business', message: String(raw.error || '被挡住了') },
      ms, status, blocked: true, needConfirm,
    }
  }
  if (needConfirm) {
    const msg = raw.error || raw.confirm_hint || raw.desc || '这一步需要确认'
    return {
      ok: false, data: data as T, error: { kind: 'business', message: String(msg) },
      ms, status, needConfirm: true,
    }
  }
  if (raw.ok === false) {
    const innerReason = data && typeof data === 'object' && !Array.isArray(data)
      ? ((data as any).reason || (data as any).message)
      : ''
    const msg = raw.error || (innerErr ? String(innerErr) : (innerReason ? String(innerReason) : '工具没调通'))
    return { ok: false, data: data as T, error: { kind: 'business', message: String(msg) }, ms, status, blocked }
  }
  if (innerErr) {
    return { ok: false, data: data as T, error: { kind: 'business', message: String(innerErr) }, ms, status }
  }
  return { ok: true, data: data as T, error: null, ms, status }
}

async function executeOnce<T>(
  method: string,
  url: string,
  opts: RequestOpts,
  parseMode: 'json' | 'tool',
  t0: number,
): Promise<ExecOutcome<T>> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT
  const ctl = new AbortController()
  let timedOut = false
  let outerAborted = false
  const onOuterAbort = () => { outerAborted = true; try { ctl.abort() } catch { /* noop */ } }
  if (opts.signal) {
    if (opts.signal.aborted) return { result: abortedResult<T>(elapsed(t0)), headers: null }
    opts.signal.addEventListener('abort', onOuterAbort, { once: true })
  }
  const timer = timeoutMs > 0
    ? window.setTimeout(() => { timedOut = true; try { ctl.abort() } catch { /* noop */ } }, timeoutMs)
    : 0
  try {
    let bodyStr: string | undefined
    if (opts.body !== undefined && opts.body !== null) {
      bodyStr = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body)
    }
    const headers: Record<string, string> = { Accept: 'application/json', ...(opts.headers || {}) }
    if (bodyStr !== undefined && !hasHeader(headers, 'content-type')) headers['Content-Type'] = 'application/json'
    let resp: Response
    try {
      resp = await fetch(url, {
        method,
        headers,
        body: bodyStr,
        signal: ctl.signal,
        cache: 'no-store',
      })
    } catch (e: any) {
      const err = classifyFetchError(e, outerAborted, timedOut, timeoutMs)
      if (err.kind !== 'aborted') warn(method, url, err.message)
      return { result: { ok: false, data: null, error: err, ms: elapsed(t0) }, headers: null }
    }
    const status = resp.status
    const respHeaders = resp.headers
    /* 304 只给 /api/base 条件请求用：返回 ok + status 304，由 store 复用旧快照 */
    if (status === 304) {
      return { result: { ok: true, data: null, error: null, ms: elapsed(t0), status }, headers: respHeaders }
    }
    let text = ''
    try {
      text = await resp.text()
    } catch (e: any) {
      const err = classifyFetchError(e, outerAborted, timedOut, timeoutMs)
      if (err.kind !== 'aborted') warn(method, url, err.message)
      return { result: { ok: false, data: null, error: err, ms: elapsed(t0), status }, headers: respHeaders }
    }
    if (!resp.ok) {
      let parsed: any = null
      if (text && text.trim()) { try { parsed = JSON.parse(text) } catch { /* 保留 null */ } }
      const message = extractErrMessage(parsed, 'HTTP ' + status)
      const blocked = !!(parsed && typeof parsed === 'object' && parsed.blocked)
      const err: ApiError = { kind: 'http', message, status }
      warn(method, url, 'HTTP ' + status, message)
      return {
        result: { ok: false, data: (parsed ?? null) as T, error: err, ms: elapsed(t0), status, blocked },
        headers: respHeaders,
      }
    }
    let parsed: any = null
    if (text && text.trim()) {
      try {
        parsed = JSON.parse(text)
      } catch {
        const err: ApiError = { kind: 'parse', message: '返回的不是有效 JSON' }
        warn(method, url, err.message)
        return { result: { ok: false, data: null, error: err, ms: elapsed(t0), status }, headers: respHeaders }
      }
    }
    if (parseMode === 'tool') {
      const result = parseToolEnvelope<T>(parsed, elapsed(t0), status)
      if (!result.ok && result.error && result.error.kind !== 'aborted' && !result.needConfirm) {
        warn(method, url, result.error.message)
      }
      return { result, headers: respHeaders }
    }
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && (parsed as any).ok === false) {
      const message = extractErrMessage(parsed, '操作没成功')
      const blocked = !!(parsed as any).blocked
      const err: ApiError = { kind: 'business', message }
      warn(method, url, message)
      return {
        result: { ok: false, data: parsed as T, error: err, ms: elapsed(t0), status, blocked },
        headers: respHeaders,
      }
    }
    return {
      result: { ok: true, data: (parsed as T) ?? null, error: null, ms: elapsed(t0), status },
      headers: respHeaders,
    }
  } finally {
    if (timer) window.clearTimeout(timer)
    if (opts.signal) opts.signal.removeEventListener('abort', onOuterAbort)
  }
}

async function runWithRetry<T>(
  method: string,
  url: string,
  opts: RequestOpts,
  parseMode: 'json' | 'tool',
): Promise<ExecOutcome<T>> {
  const defaultRetry = method === 'GET' ? 1 : 0
  const retryMax = Math.max(0, opts.retry ?? defaultRetry)
  let attempt = 0
  let last: ExecOutcome<T> | null = null
  while (attempt <= retryMax) {
    if (opts.signal?.aborted) return { result: abortedResult<T>(), headers: null }
    const t0 = now()
    try {
      last = await executeOnce<T>(method, url, opts, parseMode, t0)
    } catch (e: any) {
      const msg = e && e.message ? String(e.message) : String(e || '')
      last = {
        result: { ok: false, data: null, error: { kind: 'business', message: '请求构造失败：' + (msg || '未知异常') }, ms: elapsed(t0) },
        headers: null,
      }
      break
    }
    const err = last.result.error
    /* 只对网络层失败重试（非 aborted / 非 timeout / 非 4xx / 非业务失败） */
    const canRetry = attempt < retryMax && !last.result.ok && !!err && err.kind === 'network'
    if (!canRetry) break
    attempt++
    await delay(260 * attempt)
  }
  return last as ExecOutcome<T>
}

/* ------------------------------------------------------------------ 去重 */
interface Flight {
  key: string
  controller: AbortController
  promise: Promise<ExecOutcome<any>>
  refs: number
  done: boolean
}
const inflight = new Map<string, Flight>()

function requestKey(method: string, url: string, opts: RequestOpts, parseMode: 'json' | 'tool'): string {
  const body = opts.body === undefined
    ? ''
    : (typeof opts.body === 'string' ? opts.body : stableStringify(opts.body))
  return [scopeKey(), method, url, parseMode, body].join('\n')
}

function joinFlight<T>(flight: Flight, callerSignal: AbortSignal | undefined, t0: number): Promise<Result<T>> {
  flight.refs++
  return new Promise<Result<T>>((resolve) => {
    let settled = false
    const finish = (r: Result<T>) => {
      if (settled) return
      settled = true
      if (callerSignal) callerSignal.removeEventListener('abort', onAbort)
      resolve(r)
    }
    const onAbort = () => {
      flight.refs--
      if (flight.refs <= 0 && !flight.done) {
        try { flight.controller.abort() } catch { /* noop */ }
      }
      finish(abortedResult<T>(elapsed(t0)))
    }
    if (callerSignal) {
      if (callerSignal.aborted) {
        flight.refs--
        if (flight.refs <= 0 && !flight.done) {
          try { flight.controller.abort() } catch { /* noop */ }
        }
        finish(abortedResult<T>(elapsed(t0)))
        return
      }
      callerSignal.addEventListener('abort', onAbort, { once: true })
    }
    flight.promise.then((out) => {
      const copy: Result<T> = { ...(out.result as Result<T>) }
      copy.ms = elapsed(t0)
      finish(copy)
    }, () => {
      finish({ ok: false, data: null, error: networkError(), ms: elapsed(t0) })
    })
  })
}

/* ------------------------------------------------------------------ 缓存 */
interface CacheEntry {
  at: number
  value: Result<any>
}
const cache = new Map<string, CacheEntry>()

export function clearApiCache(): void {
  cache.clear()
}

function cacheKeyOf(method: string, url: string, opts: RequestOpts, parseMode: 'json' | 'tool'): string {
  return requestKey(method, url, opts, parseMode)
}

/* ------------------------------------------------------------------ 统一入口 */
async function perform<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  opts: RequestOpts,
  parseMode: 'json' | 'tool',
): Promise<Result<T>> {
  const t0 = now()
  const url = buildUrl(path, opts.query)
  const o: RequestOpts = { ...opts, query: undefined }
  const methodUp = method.toUpperCase()
  const cacheMs = Math.max(0, Number(o.cacheMs || 0))
  const cacheKey = cacheKeyOf(methodUp, url, o, parseMode)

  if (cacheMs > 0 && methodUp === 'GET') {
    const hit = cache.get(cacheKey)
    if (hit && Date.now() - hit.at < cacheMs) {
      const copy: Result<T> = { ...(hit.value as Result<T>), cached: true, ms: elapsed(t0) }
      return copy
    }
  }

  const dedupe = o.dedupe === true || (methodUp === 'GET' && o.dedupe !== false)
  let result: Result<T>

  if (dedupe) {
    const key = requestKey(methodUp, url, o, parseMode)
    let flight = inflight.get(key)
    if (!flight || flight.done) {
      const controller = new AbortController()
      const flightOpts: RequestOpts = { ...o, signal: controller.signal }
      const f: Flight = {
        key,
        controller,
        promise: null as any,
        refs: 0,
        done: false,
      }
      f.promise = runWithRetry<any>(methodUp, url, flightOpts, parseMode).then((out) => {
        f.done = true
        if (inflight.get(key) === f) inflight.delete(key)
        return out
      })
      inflight.set(key, f)
      flight = f
    }
    result = await joinFlight<T>(flight, o.signal, t0)
  } else {
    const out = await runWithRetry<T>(methodUp, url, o, parseMode)
    result = out.result
  }

  if (cacheMs > 0 && methodUp === 'GET' && result.ok) {
    cache.set(cacheKey, { at: Date.now(), value: { ...result, cached: undefined } })
    if (cache.size > 120) {
      const oldest = Array.from(cache.entries()).sort((a, b) => a[1].at - b[1].at).slice(0, 20)
      for (const [k] of oldest) cache.delete(k)
    }
  }
  return result
}

async function request<T = unknown>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  opts: RequestOpts = {},
): Promise<Result<T>> {
  return perform<T>(method, path, opts, 'json')
}

function get<T = unknown>(path: string, opts: RequestOpts = {}): Promise<Result<T>> {
  return perform<T>('GET', path, opts, 'json')
}
function post<T = unknown>(path: string, body?: unknown, opts: RequestOpts = {}): Promise<Result<T>> {
  return perform<T>('POST', path, { ...opts, body }, 'json')
}
function put<T = unknown>(path: string, body?: unknown, opts: RequestOpts = {}): Promise<Result<T>> {
  return perform<T>('PUT', path, { ...opts, body }, 'json')
}
function del<T = unknown>(path: string, opts: RequestOpts = {}): Promise<Result<T>> {
  return perform<T>('DELETE', path, opts, 'json')
}

/* ------------------------------------------------------------------ 工具调用 */
async function tool<T = unknown>(
  name: string,
  args?: Record<string, unknown>,
  opts: ToolOpts = {},
): Promise<Result<T>> {
  const nm = String(name || '')
  const write = !!opts.write || WRITE_TOOLS.has(nm)
  const timeoutMs = opts.timeoutMs ?? TOOL_TIMEOUT
  const retry = opts.retry ?? (write ? 0 : 1)
  const body = { args: args || {}, confirm: !!opts.confirm }
  const o: RequestOpts = {
    ...opts,
    body,
    timeoutMs,
    retry,
    dedupe: opts.dedupe === true && !write,
  }
  return perform<T>('POST', '/api/tool/' + encodeURIComponent(nm), o, 'tool')
}

/* ------------------------------------------------------------------ SSE 解析 */
function parseSseFrame(frame: string): any | null {
  if (!frame) return null
  const lines = frame.split('\n')
  const dataLines: string[] = []
  let eventName = ''
  for (const rawLine of lines) {
    const line = rawLine.replace(/\r$/, '')
    if (!line || line.startsWith(':')) continue
    if (line.startsWith('data:')) {
      let v = line.slice(5)
      if (v.startsWith(' ')) v = v.slice(1)
      dataLines.push(v)
    } else if (line.startsWith('event:')) {
      eventName = line.slice(6).trim()
    }
  }
  if (!dataLines.length) return null
  const payload = dataLines.join('\n')
  try {
    const parsed = JSON.parse(payload)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      if (!parsed.t && eventName) parsed.t = eventName
      return parsed
    }
    return { t: eventName || 'message', data: parsed }
  } catch {
    return null
  }
}

interface StreamOutcome<T> {
  result: Result<T>
  idleExpired: boolean
  outerAborted: boolean
}

async function readSse(
  resp: Response,
  idleMs: number,
  outerSignal: AbortSignal | undefined,
  controller: AbortController,
  onFrame: (ev: any) => any,
): Promise<{ stopped: boolean; value: any; idleExpired: boolean; outerAborted: boolean; error: ApiError | null }> {
  let idleExpired = false
  let outerAborted = false
  let idleTimer = 0
  const onOuterAbort = () => { outerAborted = true; try { controller.abort() } catch { /* noop */ } }
  if (outerSignal) {
    if (outerSignal.aborted) { outerAborted = true; try { controller.abort() } catch { /* noop */ } }
    else outerSignal.addEventListener('abort', onOuterAbort, { once: true })
  }
  const resetIdle = () => {
    if (idleTimer) window.clearTimeout(idleTimer)
    idleTimer = window.setTimeout(() => {
      idleExpired = true
      try { controller.abort() } catch { /* noop */ }
    }, idleMs)
  }
  const cleanup = () => {
    if (idleTimer) { window.clearTimeout(idleTimer); idleTimer = 0 }
    if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort)
  }
  try {
    if (!resp.body) return { stopped: false, value: null, idleExpired, outerAborted, error: { kind: 'parse', message: '响应没有可读的数据流' } }
    resetIdle()
    const reader = resp.body.getReader()
    const decoder = new TextDecoder()
    let buf = ''
    while (true) {
      let chunk: ReadableStreamReadResult<Uint8Array>
      try {
        chunk = await reader.read()
      } catch (e: any) {
        const err = classifyFetchError(e, outerAborted, idleExpired, idleMs)
        return { stopped: false, value: null, idleExpired, outerAborted, error: err }
      }
      if (chunk.done) break
      resetIdle()
      buf += decoder.decode(chunk.value, { stream: true })
      buf = buf.replace(/\r\n/g, '\n')
      let idx = buf.indexOf('\n\n')
      while (idx >= 0) {
        const frame = buf.slice(0, idx)
        buf = buf.slice(idx + 2)
        const ev = parseSseFrame(frame)
        if (ev) {
          const val = onFrame(ev)
          if (val) {
            try {
              const p = reader.cancel()
              if (p && typeof p.catch === 'function') p.catch(() => { /* noop */ })
            } catch { /* noop */ }
            return { stopped: true, value: val, idleExpired, outerAborted, error: null }
          }
        }
        idx = buf.indexOf('\n\n')
      }
    }
    /* 流结束时处理残余帧 */
    const tail = parseSseFrame(buf.trim())
    if (tail) {
      const val = onFrame(tail)
      if (val) return { stopped: true, value: val, idleExpired, outerAborted, error: null }
    }
    if (outerAborted) return { stopped: false, value: null, idleExpired, outerAborted, error: abortedError() }
    if (idleExpired) return { stopped: false, value: null, idleExpired, outerAborted, error: timeoutError(idleMs) }
    return { stopped: false, value: null, idleExpired, outerAborted, error: { kind: 'network', message: '连接断了，没等到结果' } }
  } finally {
    cleanup()
  }
}

/* ------------------------------------------------------------------ 流式工具 */
async function toolRun<T = unknown>(
  name: string,
  args: Record<string, unknown> | undefined,
  opts: ToolOpts & { handlers?: StreamHandlers } = {},
  signal?: AbortSignal,
): Promise<Result<T>> {
  const t0 = now()
  const nm = String(name || '')
  const useSignal = signal || opts.signal
  const idleMs = opts.idleTimeoutMs ?? TOOL_RUN_IDLE
  const handlers = opts.handlers
  if (useSignal?.aborted) return abortedResult<T>(elapsed(t0))
  const ctl = new AbortController()
  const url = '/api/tool/' + encodeURIComponent(nm) + '/run'
  try {
    let resp: Response
    try {
      resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ args: args || {}, confirm: !!opts.confirm }),
        signal: ctl.signal,
        cache: 'no-store',
      })
    } catch (e: any) {
      const err = classifyFetchError(e, !!useSignal?.aborted, false, opts.timeoutMs ?? DEFAULT_TIMEOUT)
      if (err.kind !== 'aborted') warn('POST', url, err.message)
      return { ok: false, data: null, error: err, ms: elapsed(t0) }
    }
    if (!resp.ok) {
      let parsed: any = null
      try { parsed = await resp.json() } catch { /* noop */ }
      const message = extractErrMessage(parsed, 'HTTP ' + resp.status)
      const err: ApiError = { kind: 'http', message, status: resp.status }
      warn('POST', url, 'HTTP ' + resp.status, message)
      return { ok: false, data: null, error: err, ms: elapsed(t0), status: resp.status }
    }
    const out = await readSse(resp, idleMs, useSignal, ctl, (ev) => {
      handlers?.onEvent?.(ev)
      if (ev.t === 'step') handlers?.onStep?.(ev)
      else if (ev.t === 'alive') handlers?.onAlive?.(Number(ev.sec ?? ev.n ?? 0))
      else if (ev.t === 'end') {
        handlers?.onEnd?.(ev)
        return ev
      }
      return null
    })
    if (out.stopped && out.value) {
      const ev = out.value
      const data = ev.data ?? {}
      const innerErr = data && typeof data === 'object' ? (data as any).error : null
      const ok = !!ev.ok && !innerErr
      const needConfirm = !!ev.need_confirm
      const blocked = !!(data && typeof data === 'object' && (data as any).blocked)
      const err: ApiError | null = ok ? null : {
        kind: 'business',
        message: String(ev.error || innerErr || (needConfirm ? '这一步需要确认' : '工具没跑完')),
      }
      return {
        ok, data: (data ?? null) as T, error: err, ms: elapsed(t0),
        needConfirm: needConfirm || undefined,
        blocked: blocked || undefined,
      }
    }
    const err = out.error || { kind: 'network' as const, message: '连接断了，没等到结果' }
    if (err.kind !== 'aborted') warn('POST', url, err.message)
    return { ok: false, data: null, error: err, ms: elapsed(t0) }
  } finally {
    try { ctl.abort() } catch { /* noop */ }
  }
}

/* ------------------------------------------------------------------ agent SSE */
async function agentStream(
  body: AgentStreamBody,
  handlers: AgentStreamHandlers = {},
  signal?: AbortSignal,
): Promise<Result<AgentEnd>> {
  const t0 = now()
  if (signal?.aborted) return abortedResult<AgentEnd>(elapsed(t0))
  const ctl = new AbortController()
  const url = '/api/agent/stream'
  try {
    let resp: Response
    try {
      resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify(body || {}),
        signal: ctl.signal,
        cache: 'no-store',
      })
    } catch (e: any) {
      const err = classifyFetchError(e, !!signal?.aborted, false, DEFAULT_TIMEOUT)
      if (err.kind !== 'aborted') warn('POST', url, err.message)
      handlers.onError?.(err)
      return { ok: false, data: null, error: err, ms: elapsed(t0) }
    }
    if (!resp.ok) {
      let parsed: any = null
      try { parsed = await resp.json() } catch { /* noop */ }
      const message = extractErrMessage(parsed, 'HTTP ' + resp.status)
      const err: ApiError = { kind: 'http', message, status: resp.status }
      warn('POST', url, 'HTTP ' + resp.status, message)
      handlers.onError?.(err)
      return { ok: false, data: null, error: err, ms: elapsed(t0), status: resp.status }
    }
    const out = await readSse(resp, AGENT_IDLE, signal, ctl, (ev) => {
      if (ev.t === 'end') {
        const end = { ...ev } as AgentEnd
        delete (end as any).t
        handlers.onEnd?.(end)
        return end
      }
      handlers.onEvent?.(ev)
      if (ev.t === 'token') handlers.onToken?.(String(ev.d ?? ''))
      else if (ev.t === 'think') handlers.onThink?.(String(ev.d ?? ''))
      else if (ev.t === 'run') handlers.onRun?.(ev)
      else if (ev.t === 'tool') handlers.onTool?.(ev)
      else if (ev.t === 'step') handlers.onStep?.(ev)
      return null
    })
    if (out.stopped && out.value) {
      const end = out.value as AgentEnd
      return {
        ok: !!end.ok,
        data: end,
        error: end.ok ? null : { kind: 'business', message: String(end.error || '这一轮没跑完') },
        ms: elapsed(t0),
      }
    }
    const err = out.error || { kind: 'network' as const, message: '连接断了，没等到这一轮的结果' }
    if (err.kind !== 'aborted') warn('POST', url, err.message)
    handlers.onError?.(err)
    return { ok: false, data: null, error: err, ms: elapsed(t0) }
  } finally {
    try { ctl.abort() } catch { /* noop */ }
  }
}

async function agentStop(): Promise<Result<unknown>> {
  return post('/api/agent/stop', {}, { timeoutMs: 5000, retry: 0, dedupe: false })
}

/* ------------------------------------------------------------------ 导出 */
export const apiCore: Omit<V16Api, 'base'> = {
  request,
  get,
  post,
  put,
  del,
  tool,
  toolRun,
  agentStream,
  agentStop,
}

/* /api/base 专用：额外拿响应头（ETag）与 status（304） */
export async function requestWithHeaders<T = unknown>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  opts: RequestOpts = {},
): Promise<{ result: Result<T>; headers: Headers | null; etag: string }> {
  const url = buildUrl(path, opts.query)
  const o: RequestOpts = { ...opts, query: undefined }
  const out = await runWithRetry<T>(method, url, o, 'json')
  const etag = out.headers?.get('ETag') || out.headers?.get('etag') || ''
  return { result: out.result, headers: out.headers, etag }
}
