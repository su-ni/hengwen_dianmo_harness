import type { ApiError, ScreenCtx, ScreenDef } from '../../types'
import { fmt } from '../../dom'

/* bootfail · 启动失败（无壳状态屏）
   - 真实来源：/api/base 失败（ctx.base / ctx.baseError 来自底座 mount 的 loadBase），
     失败时再探一次 /api/health 区分「服务没起」与「服务起了但 base 失败」
   - 地址取 location.host，不硬编码端口；错误文案取真实 ApiError
   - 重试次数放在 sessionStorage（只有真的点了重试才 +1） */

interface BootfailState {
  ok: boolean
  error: ApiError | null
  host: string
  serverAlive: boolean | null
  healthError: string | null
  retries: number
}

const TRIES_KEY = 'v16.bootfail.tries'

function readTries(): number {
  try {
    const n = Number(sessionStorage.getItem(TRIES_KEY) || '0')
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
  } catch {
    return 0
  }
}

function hostText(): string {
  try {
    const h = String(location.host || '').trim()
    if (h) return h
    const o = String(location.origin || '').trim()
    if (o && o !== 'null') return o.replace(/^https?:\/\//, '')
  } catch {
    /* noop */
  }
  return '本机服务地址'
}

async function load(ctx: ScreenCtx): Promise<BootfailState> {
  const V = window.V16Data
  let base = ctx.base
  let err: ApiError | null = ctx.baseError
  /* 正常 mount 已 await 过一次 base；只有两者都空（极少见）才补拉一次 */
  if (!base && !err) {
    base = await ctx.api.base({ force: true, signal: ctx.signal })
    if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
    if (!base) err = V.baseError || { kind: 'network', message: '连不上本机服务' }
  }
  let serverAlive: boolean | null = null
  let healthError: string | null = null
  if (!base) {
    const h = await ctx.api.get<any>('/api/health', {
      timeoutMs: 3000,
      retry: 0,
      dedupe: false,
      signal: ctx.signal,
    })
    if (ctx.signal.aborted) throw { kind: 'aborted', message: 'aborted' }
    serverAlive = !!h.ok
    healthError = h.ok ? null : (h.error ? h.error.message : '健康检查没有回话')
  } else {
    serverAlive = true
  }
  return {
    ok: !!base,
    error: base ? null : (err || { kind: 'network', message: '连不上本机服务' }),
    host: hostText(),
    serverAlive,
    healthError,
    retries: readTries(),
  }
}

function describeError(err: ApiError | null, alive: boolean | null, healthErr: string | null): string {
  if (!err) return '读取失败'
  let msg: string
  if (err.kind === 'network') msg = 'HTTP 000 · ' + (err.message || '连不上本机服务')
  else if (err.kind === 'timeout') msg = '请求超时 · ' + (err.message || '等了太久')
  else if (err.kind === 'http') msg = 'HTTP ' + (err.status ?? '?') + ' · ' + (err.message || '服务返回异常')
  else msg = (err.kind ? err.kind + ' · ' : '') + (err.message || '读取失败')
  if (alive === false) msg += '（/api/health 也没回话）'
  else if (alive === true && healthErr) msg += '（服务活着，health：' + healthErr.slice(0, 32) + '）'
  return msg.length > 64 ? msg.slice(0, 63) + '…' : msg
}

function apply(ctx: ScreenCtx, state: BootfailState): 'ok' | 'error' {
  const root = ctx.root
  const loading = root.querySelector<HTMLElement>('.bf-loading')
  const fail = root.querySelector<HTMLElement>('.bf-fail')
  const emblem = root.querySelector<HTMLElement>('.bf-emblem')
  const title = root.querySelector<HTMLElement>('.bf-title')
  const addr = root.querySelector<HTMLElement>('.bf-addr span')
  const errBox = root.querySelector<HTMLElement>('.bf-err')
  const errTx = root.querySelector<HTMLElement>('.bf-err span')
  const retry = root.querySelector<HTMLElement>('.bf-retry')
  const retryTx = root.querySelector<HTMLElement>('.bf-retry span')
  const reload = root.querySelector<HTMLElement>('.bf-reload')
  const l = ctx.layer

  if (loading) loading.style.display = 'none'
  if (fail) fail.style.display = ''
  if (addr) addr.textContent = state.host
  if (l) {
    l.dataset.v16BootOk = state.ok ? '1' : '0'
    l.dataset.v16BootChecked = fmt.date(new Date())
  }

  const oldNote = root.querySelector<HTMLElement>('.bf-retry-n')
  if (oldNote) oldNote.remove()

  if (state.ok) {
    if (title) title.textContent = '本机服务正常'
    if (emblem) emblem.style.display = 'none'
    if (errBox) errBox.style.display = 'none'
    if (retryTx) retryTx.textContent = '返回首页'
    if (retry) retry.setAttribute('href', 'home.html')
    if (reload) reload.style.display = 'none'
    return 'ok'
  }

  if (title) title.textContent = '连不上本机服务'
  if (emblem) emblem.style.display = ''
  if (errBox) errBox.style.display = ''
  if (errTx) errTx.textContent = describeError(state.error, state.serverAlive, state.healthError)
  if (retryTx) retryTx.textContent = '重试'
  if (reload) reload.style.display = ''
  if (state.retries > 0 && errBox) {
    const note = document.createElement('span')
    note.className = 'bf-retry-n'
    note.textContent = '已重试 ' + state.retries + ' 次'
    errBox.appendChild(note)
  }
  return 'error'
}

const def: ScreenDef<BootfailState> = {
  file: 'bootfail.html',
  implemented: true,
  requiresWorkspace: false,
  needsWorkspace: false,
  load,
  apply,
}

export default def
