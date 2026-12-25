/* ============================================================================
   v16 松果工作台 · 数据底座契约类型
   ----------------------------------------------------------------------------
   与 outputs/v16-backend-plan.md §2.2 逐项对齐。
   屏幕模块（app/src/v16/data/screens/defs/<id>.ts）只从本文件 import type。
   ============================================================================ */

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json }

export interface ApiError {
  kind: 'aborted' | 'timeout' | 'network' | 'http' | 'parse' | 'business'
  message: string
  status?: number
}

export interface Result<T> {
  ok: boolean                 // HTTP 成功且业务 ok（对 /api/tool 为外层 ok && data 无 error）
  data: T | null
  error: ApiError | null
  ms: number
  status?: number
  cached?: boolean
  needConfirm?: boolean       // 工具返回 need_confirm
  blocked?: boolean           // 计划模式/只读档 blocked
}

export interface RequestOpts {
  query?: Record<string, string | number | boolean | null | undefined>
  body?: unknown
  signal?: AbortSignal
  timeoutMs?: number          // JSON GET/POST 默认 10_000；tool 默认 30_000；SSE 不使用总超时
  idleTimeoutMs?: number      // 仅 SSE：无任何字节/事件的最长等待
  retry?: number              // GET 默认 1；写请求 0；tool 只读 1、写 0
  dedupe?: boolean            // GET 默认 true（同 key inflight 共用一个 Promise）
  cacheMs?: number            // 默认 0；/api/resources、/api/explorables/match 等可传 60_000
  headers?: Record<string, string>
}

export interface ToolOpts extends Omit<RequestOpts, 'body'> {
  confirm?: boolean           // 发 {args, confirm}（server/main.py 的 /api/tool/{name}）
  write?: boolean             // true：不重试；默认按调用点显式传
}

export interface StreamHandlers {
  onEvent?: (ev: any) => void
  onStep?: (ev: { t: 'step'; msg: string; n?: number; total?: number } & Record<string, any>) => void
  onAlive?: (sec: number) => void
  onEnd?: (ev: any) => void
}

export interface AgentContext {
  page?: string
  lesson_id?: string
  pos_sec?: number
  shot_id?: string
  source?: string
  ref?: string
  chosen?: string
  subject?: string
}

export interface AgentStreamBody {
  text: string
  confirmed?: { tool: string; args?: Record<string, unknown> } | null
  focus?: string | null
  effort?: 'low' | 'medium' | 'high' | null
  resume?: boolean
  images?: string[]
  context?: AgentContext | null
}

export interface AgentEnd {
  ok: boolean
  text?: string
  trace?: any[]
  pending?: { tool: string; args?: any; desc?: string } | null
  usage?: any
  ctx?: any
  rounds?: number
  max_rounds?: number
  stopped?: boolean
  ask?: any
  card?: any
  suggest?: string[]
  title?: string
  plans?: any[]
  error?: string
  model?: string
  provider?: string
  [k: string]: any
}

export interface AgentStreamHandlers {
  onToken?(d: string): void
  onThink?(d: string): void
  onRun?(ev: any): void
  onTool?(ev: any): void
  onStep?(ev: any): void
  onEnd?(end: AgentEnd): void
  onError?(err: ApiError): void
  /** 所有非 end 事件（含 substep/memory/retract 等）都会先经过这里 */
  onEvent?(ev: any): void
}

/* ---------- 跨屏共享的流式状态（V16Data.agent） ---------- */
export type AgentRunStatus = 'idle' | 'running' | 'stopping' | 'stopped' | 'done' | 'error'

export interface AgentRunSnapshot {
  id: number                       // 每次 start 递增；订阅者可据此忽略旧事件
  status: AgentRunStatus
  body: AgentStreamBody
  text: string                     // 累积的 token 正文
  think: string                    // 累积的 think 文本
  trace: any[]                     // 已收到的 run/tool/step/substep 事件（按序）
  toolCalls: Array<{
    name: string
    args?: any
    ok?: boolean
    ms?: number
    summary?: string
    ui?: any
    error?: string
    needConfirm?: boolean
  }>
  pending: { tool: string; args?: any; desc?: string } | null
  ask: any | null
  end: AgentEnd | null
  error: ApiError | null
  startedAt: number
  updatedAt: number
  sessionId: string | null
  screen?: string                  // 仅 attach() 标记用（调试/测试）
}

export type AgentRunEvent =
  | { type: 'state'; run: AgentRunSnapshot }              // 快照有更新（run/step/status 等）
  | { type: 'token'; run: AgentRunSnapshot; d: string }
  | { type: 'think'; run: AgentRunSnapshot; d: string }
  | { type: 'tool'; run: AgentRunSnapshot; ev: any }
  | { type: 'end'; run: AgentRunSnapshot; end: AgentEnd }
  | { type: 'error'; run: AgentRunSnapshot; error: ApiError }

export interface V16AgentApi {
  /** 启动新一轮；异步跑完整条 SSE，Promise 在 end/error 时 resolve（不 reject） */
  start(body: AgentStreamBody, opts?: { screen?: string; handlers?: AgentStreamHandlers; replace?: boolean }): Promise<Result<AgentEnd>>
  /** 用户按停：POST /api/agent/stop，等 end（带 stopped:true）或超时 3s 后 abort 读流 */
  stop(): Promise<void>
  /** 立即取消本地读流（不保证服务端已停；通常配合 stop()） */
  abort(): void
  /** 标记当前 run 进入某个屏（仅用于调试/测试；不启动请求） */
  attach(screen: string): void
  current(): AgentRunSnapshot | null
  isRunning(): boolean
  subscribe(cb: (ev: AgentRunEvent) => void): () => void
  reset(): void
}

export interface WorkspaceSummary {
  id: string
  name: string
  exam_date: string | null
  minutes_per_day: number | null
  subject_ids: string[]
  raw: any
}

export interface WorkspaceSubjectEntry {
  subject_id: string
  lessons_per_day: number
  ord: number
}

export interface WorkspaceOptions {
  current: WorkspaceSummary | null
  workspaces: Array<{
    id: string
    name: string
    subject_count: number
    subjects: WorkspaceSubjectEntry[]           // 完整条目（保留 lessons_per_day/ord）
    subject_ids: string[]
    lessons_total: number
    lessons_done: number
    exam_date: string | null
    minutes_per_day: number | null
    archived?: number
  }>
  catalog: Array<{ id: string; name: string; lessons_total: number; source: 'base' | 'extra' }>
  legacy_plan: {
    exam_date: string | null
    minutes_per_day: number | null
    vocab_minutes: number | null
    source: 'plan.json' | 'kv' | null
  }
}

export interface V16WorkspaceApi {
  current(): WorkspaceSummary | null              // 同步读缓存（base.ws）
  list(): any[]                                   // base.workspaces
  hasSubjects(): boolean
  options(force?: boolean): Promise<Result<WorkspaceOptions>>        // W1
  switch(wid: string): Promise<Result<{ current: any }>>             // 仅用户确认后调用；计划/只读档会被 blocked
  attachSubjects(subjects: Array<{ id: string; lessons_per_day?: number; ord?: number }>): Promise<Result<{ ws: any }>>
  updateCurrent(patch: { exam_date?: string | null; minutes_per_day?: number | null; name?: string }): Promise<Result<{ ws: any }>>
  create(input: { name: string; subjects?: Array<{ id: string; lessons_per_day?: number }>; select?: boolean }): Promise<Result<{ ws: any }>>
  ensureDialog(mode?: 'auto' | 'switch' | 'attach' | 'exam' | 'create'): void
}

export interface V16Api {
  request<T = unknown>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, opts?: RequestOpts): Promise<Result<T>>
  get<T = unknown>(path: string, opts?: RequestOpts): Promise<Result<T>>
  post<T = unknown>(path: string, body?: unknown, opts?: RequestOpts): Promise<Result<T>>
  put<T = unknown>(path: string, body?: unknown, opts?: RequestOpts): Promise<Result<T>>
  del<T = unknown>(path: string, opts?: RequestOpts): Promise<Result<T>>
  tool<T = unknown>(name: string, args?: Record<string, unknown>, opts?: ToolOpts): Promise<Result<T>>
  toolRun<T = unknown>(
    name: string,
    args: Record<string, unknown> | undefined,
    opts: ToolOpts & { handlers?: StreamHandlers },
    signal?: AbortSignal,
  ): Promise<Result<T>>
  agentStream(body: AgentStreamBody, handlers?: AgentStreamHandlers, signal?: AbortSignal): Promise<Result<AgentEnd>>
  agentStop(): Promise<Result<unknown>>
  base(opts?: { force?: boolean; signal?: AbortSignal }): Promise<BaseData | null>
}

export type ScreenStatus = 'ok' | 'empty' | 'error'
export type WorkspaceGuard = 'ok' | 'loading' | 'base_error' | 'no_workspace'

export interface BaseData {
  built_at?: string
  generated_at?: string
  kpi?: any
  subjects?: any[]
  vocab?: any
  wordmap?: any
  exercise_bank?: any
  exam?: any
  sources?: any
  point_cards?: any
  resources?: any
  events?: any
  tools_note?: any
  tools?: any[]
  confirm_tools?: string[]
  brand?: any
  mode?: any
  onboarded?: boolean
  workspaces?: any[]
  ws?: any
  ws_error?: string
  [k: string]: any
}

export interface ScreenCtx {
  file: string                     // 'today.html'
  id: string                       // 'today'
  layer: HTMLElement               // 当前 .mv-layer（非 .mv-leaving）
  root: HTMLElement                // layer.querySelector('main.page, .mv-full-page') || layer
  signal: AbortSignal              // 切屏/重进/手动 reload 时 abort
  seq: number                      // 本次挂载序号（单调递增）
  navGen: number                   // 挂载开始时的导航代次
  params: Record<string, string>   // 仅 V16Data.go() 传入 + 首屏初始 hash query 捕获
  api: V16Api
  base: BaseData | null            // mount 已 await V16Data.base()（永不 reject）
  baseError: ApiError | null       // /api/base 失败原因（与 no_workspace 区分）
  ws: WorkspaceSummary | null      // 归一化当前工作区；仅当 base 成功且 base.ws 非空时非 null
}

export interface ScreenDef<S = unknown> {
  file: string                     // 必须与 manifest 的 file 完全一致，带 .html
  implemented?: boolean            // 底座默认 false：未实现屏保留静态演示
  requiresWorkspace?: boolean      // 默认 true
  needsWorkspace?: boolean         // 默认 true：no_subjects（0 科）时注入 .v16-ws-banner
  load(ctx: ScreenCtx): Promise<S>
  apply(ctx: ScreenCtx, state: S): ScreenStatus | void
  setup?(ctx: ScreenCtx, state: S): void | (() => void)
  renderError?(ctx: ScreenCtx, err: ApiError): void
  refreshMotion?: boolean          // 默认 true：首次 apply 后调用 MotionContent.refresh
  deferInTransition?: boolean      // 默认 true：转场中等待落定再 apply
}

export interface V16DataRoot {
  readonly version: '1.0'
  readonly navGen: number
  register<S>(def: ScreenDef<S>): void
  mount(file?: string): Promise<{ file: string; status: ScreenStatus | 'skipped' | 'demo'; error?: ApiError }>
  reload(file?: string, opts?: { params?: Record<string, string | number | undefined> }): Promise<{ file: string; status: ScreenStatus | 'skipped' | 'demo'; error?: ApiError }>
  redraw(ctx: ScreenCtx, mutate: (ctx: ScreenCtx) => void, opts?: { refresh?: boolean }): boolean
  redrawCurrent(mutate: (ctx: ScreenCtx) => void, opts?: { refresh?: boolean }): boolean
  currentLayer(file?: string): HTMLElement | null
  screenCtx(file?: string): ScreenCtx | null
  screenSignal(file?: string): AbortSignal | null
  isActive(layer: HTMLElement | null, file?: string): boolean
  isReduce(): boolean
  onScreen(cb: (file: string, seq: number) => void): () => void
  onData(cb: (file: string, state: unknown, status: ScreenStatus) => void): () => void
  state<S = unknown>(file?: string): S | null
  params(file?: string): Record<string, string>
  go(file: string, params?: Record<string, string | number | undefined>): void
  readonly ready: Promise<BaseData | null>
  readonly baseError: ApiError | null
  getBase(): BaseData | null
  requireWorkspace(ctx: ScreenCtx): WorkspaceGuard
  isMigrated(file: string): boolean
  invalidate(what?: 'all' | 'base' | 'ws' | 'options' | string): void
  readonly events: {
    on(evt: 'ws-changed' | 'data' | 'screen' | 'base', cb: (payload?: any) => void): () => void
  }
  ws: V16WorkspaceApi
  api: V16Api
  agent: V16AgentApi
  tour: {
    start(file?: string, opts?: { force?: boolean; markSeen?: boolean }): boolean
    replay(file?: string): boolean
    reset(file?: string): void
    resetAll(): void
    seen(file?: string): boolean
    list(): Array<{ file: string; name: string; seen: boolean }>
    active(): string
  }
  ui: {
    toast(msg: string, ms?: number): void
    errorText(err: ApiError | null): string
    workspaceEmpty(ctx: ScreenCtx, text?: string): HTMLElement | null
    errorEmpty(ctx: ScreenCtx, err: ApiError | null): HTMLElement | null
    /* 附加的安全 DOM / 格式化工具（屏幕可选用） */
    el(tag: string, cls?: string, text?: string | null, attrs?: Record<string, string | null | undefined>): HTMLElement
    textNode(text: string): Text
    esc(s: unknown): string
    fmt: {
      num(n: unknown, fallback?: string): string
      pct(part: number, total: number, fallback?: string): string
      minutes(m: unknown, fallback?: string): string
      duration(sec: unknown, fallback?: string): string
      date(v: unknown, fallback?: string): string
      daysLeft(dateStr: unknown, now?: Date): number | null
    }
    limitRows<T>(items: T[], max?: number): { rows: T[]; total: number; truncated: boolean }
    markScroll(el: HTMLElement | null): HTMLElement | null
    truncNote(total: number, shown: number): string
    /* 统一富文本 / 免费翻译 / 发送条工具（首页与问点墨共用） */
    md(text: unknown): DocumentFragment
    renderMd(target: HTMLElement | null | undefined, text: unknown): void
    mdEl(text: unknown, cls?: string): HTMLElement
    translate(text: unknown, opts?: { target?: string; source?: string; timeoutMs?: number }): Promise<{
      ok: boolean; translation: string; target: string; source: string; provider: string; error?: string
    }>
    composer: {
      paint(root: ParentNode | null | undefined, opts?: any): void
      paintAll(): Promise<void>
      open(anchor: HTMLElement | null, kind: 'mode' | 'perm' | 'model', onChanged?: () => void): Promise<void>
      close(): void
    }
  }
}

declare global {
  interface Window {
    V16Data: V16DataRoot
    __v16File?: string
    MotionDraft?: {
      go(file: string): Promise<void> | void
      replay(): Promise<void> | void
      state(): {
        file: string | null
        slow: boolean
        reduce: boolean
        transitioning: boolean
        last: { from: string; to: string; dir: string } | null
      }
      setSlow(v: boolean): void
      setReduce(v: boolean): void
    }
    MotionContent?: {
      prepare(layer: HTMLElement, id: string): void
      play(layer: HTMLElement, id: string): void
      stop(layer: HTMLElement | null): void
      stopAll(): void
      refresh(layer: HTMLElement, id: string): void
    }
    __v16MotionBooted?: boolean
  }
}
