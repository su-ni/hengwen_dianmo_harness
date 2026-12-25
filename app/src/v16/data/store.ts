/* ============================================================================
   v16 松果工作台 · 数据底座状态层
   ----------------------------------------------------------------------------
   - /api/base 首屏快照（ETag 条件请求、304 复用、失败只记录不 reject）
   - 当前工作区归一化（唯一真源 = base.ws）
   - 事件总线：ws-changed / data / screen / base
   - invalidate：清 base / options / 通用 GET 缓存
   - 工作区写操作（switch / attachSubjects / updateCurrent / create）：仅用户显式确认后调用
   - 首屏初始 hash query 捕获（shell 会把 hash 规范化为 #/<file>，所以只在这里抓一次）
   ============================================================================ */
import type {
  ApiError,
  BaseData,
  Result,
  V16WorkspaceApi,
  WorkspaceOptions,
  WorkspaceSummary,
} from './types'
import { apiCore, clearApiCache, requestWithHeaders, warn } from './api'

/* ------------------------------------------------------------------ 事件总线 */
type BusEvent = 'ws-changed' | 'data' | 'screen' | 'base'
const bus: Record<string, Set<(payload?: any) => void>> = {
  'ws-changed': new Set(),
  data: new Set(),
  screen: new Set(),
  base: new Set(),
}

export const events: {
  on(evt: BusEvent, cb: (payload?: any) => void): () => void
} = {
  on(evt, cb) {
    const set = bus[evt] || (bus[evt] = new Set())
    set.add(cb)
    return () => { set.delete(cb) }
  },
}

export function emit(evt: string, payload?: any): void {
  const set = bus[evt]
  if (!set || !set.size) return
  for (const cb of Array.from(set)) {
    try { cb(payload) } catch (e) { warn('event ' + evt, e) }
  }
}

/* ------------------------------------------------------------------ base 快照 */
let baseData: BaseData | null = null
let baseError: ApiError | null = null
let baseEtag = ''
let baseDirty = false
let baseLoadedAt = 0
let baseSettled = false
let baseInflight: Promise<BaseData | null> | null = null

export function getBase(): BaseData | null { return baseData }
export function getBaseError(): ApiError | null { return baseError }
export function isBaseLoading(): boolean { return !!baseInflight }
export function isBaseLoaded(): boolean { return baseLoadedAt > 0 }

/**
 * 拿首屏快照。永不 reject：失败时返回已有快照（没有则 null），原因在 getBaseError()。
 * - 首次成功后，未 invalidate 前直接返回同一快照（不重复请求）
 * - 首次失败后不把失败永久缓存：下一次 loadBase()（重试按钮 / 重新挂载 / 交互脚本 boot）
 *   会自动重新请求 /api/base（成功即恢复；仍失败就继续记着 baseError）
 * - force=true 或 invalidate 之后会带 If-None-Match 重新问服务端；304 复用旧对象
 */
export async function loadBase(opts: { force?: boolean; signal?: AbortSignal } = {}): Promise<BaseData | null> {
  const force = !!opts.force
  if (!force && !baseDirty && baseSettled) {
    /* 成功：复用快照；失败（baseData=null 且有 baseError）：落到下面当重试 */
    if (baseData || !baseError) return baseData
  }
  if (baseInflight) {
    /* force 赶上旧请求在飞：等它落定后再按 force 重拉一次，避免拿到切换前的旧快照 */
    if (force) return baseInflight.then(() => loadBase({ force: true }))
    return baseInflight
  }
  const p = (async (): Promise<BaseData | null> => {
    try {
      const headers: Record<string, string> = {}
      if (baseEtag) headers['If-None-Match'] = baseEtag
      const { result, etag } = await requestWithHeaders<BaseData>('GET', '/api/base', {
        headers,
        timeoutMs: 8000,
        retry: 0,
        dedupe: false,
        signal: opts.signal,
      })
      if (result.status === 304) {
        if (!baseData) {
          baseError = { kind: 'http', message: 'HTTP 304 但本地没有缓存可复用', status: 304 }
          warn('base', baseError.message)
          return null
        }
        baseLoadedAt = Date.now()
        baseDirty = false
        baseError = null
        emit('base', baseData)
        return baseData
      }
      if (!result.ok || !result.data) {
        if (result.error && result.error.kind === 'aborted') return baseData
        baseError = result.error || { kind: 'business', message: '首屏数据为空' }
        warn('base 失败', baseError.message)
        return baseData
      }
      if (etag) baseEtag = etag
      baseData = result.data
      baseLoadedAt = Date.now()
      baseDirty = false
      baseError = null
      emit('base', baseData)
      return baseData
    } catch (e: any) {
      baseError = { kind: 'business', message: String(e && e.message ? e.message : e || '首屏数据读取失败') }
      warn('base 异常', baseError.message)
      return baseData
    } finally {
      baseSettled = true
      baseDirty = false
      baseInflight = null
    }
  })()
  baseInflight = p
  return p
}

/* ------------------------------------------------------------------ 缓存失效 */
export function invalidate(what: string = 'all'): void {
  if (what === 'options') {
    optionsCache = null
    return
  }
  if (what === 'all' || what === 'base' || what === 'ws') {
    baseDirty = true
    optionsCache = null
    clearApiCache()
    return
  }
  clearApiCache()
}

/* ------------------------------------------------------------------ 工作区归一化 */
export function normalizeWs(raw: any): WorkspaceSummary | null {
  if (!raw || typeof raw !== 'object') return null
  const id = raw.id != null ? String(raw.id) : ''
  if (!id) return null
  const subjectIds: string[] = []
  if (Array.isArray(raw.subjects)) {
    for (const s of raw.subjects) {
      if (typeof s === 'string') {
        if (s) subjectIds.push(s)
      } else if (s && typeof s === 'object') {
        const sid = (s as any).subject_id ?? (s as any).id ?? (s as any).subject
        if (sid) subjectIds.push(String(sid))
      }
    }
  }
  if (!subjectIds.length && Array.isArray(raw.subject_ids)) {
    for (const x of raw.subject_ids) if (x != null && x !== '') subjectIds.push(String(x))
  }
  const mpd = raw.minutes_per_day
  const minutes = (mpd === null || mpd === undefined || mpd === '')
    ? null
    : (Number.isFinite(Number(mpd)) ? Number(mpd) : null)
  return {
    id,
    name: raw.name != null && String(raw.name).trim() ? String(raw.name) : '未命名工作区',
    exam_date: raw.exam_date ? String(raw.exam_date) : null,
    minutes_per_day: minutes,
    subject_ids: subjectIds,
    raw,
  }
}

export function currentWs(): WorkspaceSummary | null {
  return normalizeWs(baseData && baseData.ws)
}

export function listWs(): any[] {
  return baseData && Array.isArray(baseData.workspaces) ? baseData.workspaces : []
}

export function wsId(): string {
  const w = currentWs()
  return w ? w.id : ''
}

export function hasSubjects(): boolean {
  const w = currentWs()
  return !!w && w.subject_ids.length > 0
}

/* ------------------------------------------------------------------ 工作区选项（W1） */
interface OptionsCache { at: number; value: WorkspaceOptions }
let optionsCache: OptionsCache | null = null
const OPTIONS_TTL = 30_000

export async function options(force = false): Promise<Result<WorkspaceOptions>> {
  if (!force && optionsCache && Date.now() - optionsCache.at < OPTIONS_TTL) {
    return { ok: true, data: optionsCache.value, error: null, ms: 0, cached: true }
  }
  const res = await apiCore.get<any>('/api/v16/workspaces/options', { timeoutMs: 10_000 })
  if (!res.ok || !res.data) return { ...res, data: null }
  const raw = res.data
  const lpRaw = raw.legacy_plan && typeof raw.legacy_plan === 'object' ? raw.legacy_plan : {}
  const lpSource = lpRaw.source === 'plan.json' || lpRaw.source === 'kv' ? lpRaw.source : null
  const out: WorkspaceOptions = {
    current: normalizeWs(raw.current),
    workspaces: Array.isArray(raw.workspaces) ? raw.workspaces as WorkspaceOptions['workspaces'] : [],
    catalog: Array.isArray(raw.catalog) ? raw.catalog as WorkspaceOptions['catalog'] : [],
    legacy_plan: {
      exam_date: lpRaw.exam_date ?? null,
      minutes_per_day: lpRaw.minutes_per_day ?? null,
      vocab_minutes: lpRaw.vocab_minutes ?? null,
      source: lpSource,
    },
  }
  optionsCache = { at: Date.now(), value: out }
  return { ...res, data: out }
}

/* ------------------------------------------------------------------ 工作区写操作 */
function fail<T>(message: string, kind: ApiError['kind'] = 'business'): Result<T> {
  return { ok: false, data: null, error: { kind, message }, ms: 0 }
}

function rememberPrevWs(): void {
  try {
    const prev = currentWs()
    sessionStorage.setItem('v16.ws.prevId', prev ? prev.id : '')
    const snap = (window as any).V16Data && (window as any).V16Data.agent && (window as any).V16Data.agent.current
      ? (window as any).V16Data.agent.current()
      : null
    const sid = snap && snap.sessionId ? String(snap.sessionId) : ''
    if (sid) sessionStorage.setItem('v16.ws.prevSession', sid)
    else sessionStorage.removeItem('v16.ws.prevSession')
  } catch { /* sessionStorage 不可用就跳过 */ }
}

/** 切换当前工作区：只改指针；计划模式/只读档会被服务端 blocked。仅用户确认后调用。 */
export async function switchWs(wid: string): Promise<Result<{ current: any }>> {
  const id = String(wid || '')
  if (!id) return fail('缺少工作区 id')
  const prev = currentWs()
  rememberPrevWs()
  const res = await apiCore.post<{ current: any }>(
    '/api/ws/' + encodeURIComponent(id) + '/select',
    {},
    { retry: 0, timeoutMs: 15_000 },
  )
  if (!res.ok) return res
  invalidate('ws')
  await loadBase({ force: true })
  emit('ws-changed', { id, prev: prev ? prev.id : '', reason: 'switch' })
  return res
}

/** 给当前工作区挂科目：发送完整条目数组（保留已有 lessons_per_day/ord）。仅用户确认后调用。 */
export async function attachSubjects(
  subjects: Array<{ id: string; lessons_per_day?: number; ord?: number }>,
): Promise<Result<{ ws: any }>> {
  const ws = currentWs()
  if (!ws) return fail('还没有工作区，先新建一个再挂科目')
  const entries = (subjects || [])
    .filter((s) => !!(s && s.id))
    .map((s, i) => ({
      id: String(s.id),
      lessons_per_day: s.lessons_per_day !== undefined && s.lessons_per_day !== null && Number.isFinite(Number(s.lessons_per_day))
        ? Number(s.lessons_per_day)
        : 1,
      ord: s.ord !== undefined && s.ord !== null && Number.isFinite(Number(s.ord)) ? Number(s.ord) : i,
    }))
  const res = await apiCore.post<{ ws: any }>(
    '/api/ws/' + encodeURIComponent(ws.id),
    { subjects: entries },
    { retry: 0, timeoutMs: 15_000 },
  )
  if (!res.ok) return res
  invalidate('ws')
  await loadBase({ force: true })
  emit('ws-changed', { id: ws.id, reason: 'subjects' })
  return res
}

/** 改当前工作区：考试日期 / 每日时长 / 名字。null 表示显式清空。仅用户确认后调用。 */
export async function updateCurrentWs(
  patch: { exam_date?: string | null; minutes_per_day?: number | null; name?: string },
): Promise<Result<{ ws: any }>> {
  const ws = currentWs()
  if (!ws) return fail('还没有工作区')
  const body: Record<string, any> = {}
  if ('exam_date' in patch) body.exam_date = patch.exam_date ? String(patch.exam_date) : null
  if ('minutes_per_day' in patch) {
    const m = patch.minutes_per_day
    if (m === null || m === undefined || (m as any) === '') body.minutes_per_day = null
    else {
      const n = Number(m)
      body.minutes_per_day = Number.isFinite(n) ? n : null
    }
  }
  if ('name' in patch && patch.name !== undefined) body.name = String(patch.name)
  const res = await apiCore.post<{ ws: any }>(
    '/api/ws/' + encodeURIComponent(ws.id),
    body,
    { retry: 0, timeoutMs: 15_000 },
  )
  if (!res.ok) return res
  invalidate('ws')
  await loadBase({ force: true })
  emit('ws-changed', { id: ws.id, reason: 'update' })
  return res
}

/** 新建工作区。默认不切当前（显式 select:true 才切；服务端缺省是切，所以这里永远显式发）。 */
export async function createWs(
  input: { name: string; subjects?: Array<{ id: string; lessons_per_day?: number }>; select?: boolean },
): Promise<Result<{ ws: any }>> {
  const body = {
    name: String(input && input.name != null ? input.name : '').trim(),
    subjects: (input && input.subjects) || [],
    select: !!(input && input.select),
  }
  const res = await apiCore.post<{ ws: any }>('/api/ws', body, { retry: 0, timeoutMs: 15_000 })
  if (!res.ok) return res
  invalidate('ws')
  await loadBase({ force: true })
  if (body.select) emit('ws-changed', { id: res.data && res.data.ws ? res.data.ws.id : '', reason: 'create' })
  return res
}

/* ------------------------------------------------------------------ 首屏初始 hash query */
function parseHashQuery(): { file: string; params: Record<string, string> } | null {
  try {
    const h = String(location.hash || '')
    const qIdx = h.indexOf('?')
    if (qIdx < 0) return null
    const filePart = h.slice(0, qIdx).replace(/^#\/?/, '')
    if (!filePart) return null
    const file = decodeURIComponent(filePart).split('#')[0].replace(/^.*\//, '').toLowerCase()
    const params: Record<string, string> = {}
    const sp = new URLSearchParams(h.slice(qIdx + 1))
    sp.forEach((v, k) => { params[k] = v })
    return { file, params }
  } catch {
    return null
  }
}

let initialHash = parseHashQuery()
let initialConsumed = false

/** 仅首屏首次 mount 消费一次（不管命中与否都清空） */
export function takeInitialParams(file: string): Record<string, string> | null {
  if (initialConsumed) return null
  initialConsumed = true
  if (!initialHash) return null
  const f = String(file || '').split('#')[0].split('?')[0].replace(/^.*\//, '').toLowerCase()
  if (f !== initialHash.file) return null
  const out = { ...initialHash.params }
  initialHash = null
  return out
}

/* 给 client 拼装 V16WorkspaceApi 用的底层实现集合 */
export const storeWsImpl: Pick<V16WorkspaceApi, 'current' | 'list' | 'hasSubjects' | 'options' | 'switch' | 'attachSubjects' | 'updateCurrent' | 'create'> = {
  current: currentWs,
  list: listWs,
  hasSubjects,
  options,
  switch: switchWs,
  attachSubjects,
  updateCurrent: updateCurrentWs,
  create: createWs,
}
