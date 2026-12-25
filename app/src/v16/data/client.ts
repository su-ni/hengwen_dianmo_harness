/* ============================================================================
   v16 松果工作台 · 共享数据客户端入口（window.V16Data）
   ----------------------------------------------------------------------------
   在 app/src/v16/main.tsx 第一行 side-effect import：
     import './data/client'
   因此它在 V16Shell 渲染、motion 脚本启动、任何屏脚本执行之前完成模块求值。
   本文件负责：
     - 注册 38 屏 ScreenDef（screens/defs/*.ts）
     - 监听 shell 的 mv:screen / html.mv-transitioning（导航代次 navGen）
     - mount/reload：load → waitSettled → MotionContent.stop → apply → v16:data
       → setup → data-v16-ready → v16:ready → MotionContent.refresh（reduce/转场中跳过）
     - 切屏竞态：seq / navGen / AbortController / isLayerCurrent / isActive
     - V16Data.go 跨屏与同屏参数传递（同屏走 reload，不调 MotionDraft.go）
     - 壳工作区名同步（对抗 renderShell 重绘）、.v16-ws-banner 注入
     - redraw/redrawCurrent（唯一允许的 stop → mutate → refresh 序列）
   ============================================================================ */
import type {
  ApiError,
  BaseData,
  ScreenCtx,
  ScreenDef,
  ScreenStatus,
  V16Api,
  V16DataRoot,
  V16WorkspaceApi,
  WorkspaceGuard,
  WorkspaceSummary,
} from './types'
import { apiCore, isAbortError, setCacheScope, warn } from './api'
import * as store from './store'
import { agentApi } from './agent'
import {
  el,
  emptyNode,
  errorText,
  esc,
  fmt,
  limitRows,
  markScroll,
  openWorkspaceDialog,
  textNode,
  toast,
  truncNote,
} from './dom'
import type { EmptyAction } from './dom'
import { markdownEl, markdownFragment, renderMarkdown } from './markdown'
import {
  closeComposerMenu,
  openComposerMenu,
  paintAll,
  paintComposer,
  type ComposerKind,
  type ComposerOptions,
} from './composer'
import { translateViaApi, type TranslateResult } from './translate'
import {
  activeTourFile,
  injectTourHelp,
  isSeen as tourSeen,
  onTourNavigate,
  replayTour,
  resetAllTours,
  resetTour,
  scheduleAutoTour,
  startTour,
  tourList,
} from '../tour'
import { screenDefs } from './screens'

/* ------------------------------------------------------------------ 基础工具 */
function normalizeFile(file?: string | null): string {
  return String(file || '').split('#')[0].split('?')[0].replace(/^.*\//, '').trim().toLowerCase()
}

function nowMs(): number {
  try { return performance.now() } catch { return Date.now() }
}

function stringifyParams(params?: Record<string, string | number | undefined>): Record<string, string> {
  const out: Record<string, string> = {}
  if (!params) return out
  for (const k of Object.keys(params)) {
    const v = params[k]
    if (v === undefined || v === null) continue
    out[k] = String(v)
  }
  return out
}

function isReduce(): boolean {
  try { return document.documentElement.classList.contains('mv-reduce') } catch { return false }
}

function isNavigating(): boolean {
  try {
    const md = window.MotionDraft
    if (!md) return true
    if (typeof md.state === 'function') {
      const st = md.state()
      if (st && st.transitioning) return true
    }
  } catch {
    return true
  }
  return document.documentElement.classList.contains('mv-transitioning')
}

/* ------------------------------------------------------------------ 注册表 */
const registry = new Map<string, ScreenDef<any>>()

function register<S>(def: ScreenDef<S>): void {
  if (!def || typeof def !== 'object') return
  const f = normalizeFile(def.file)
  if (!f || !/\.html$/.test(f)) {
    warn('register 需要带 .html 的 file', def && (def as any).file)
    return
  }
  registry.set(f, def as ScreenDef<any>)
}

for (const def of screenDefs()) register(def)

function isMigrated(file: string): boolean {
  const d = registry.get(normalizeFile(file))
  return !!(d && d.implemented === true)
}

/* ------------------------------------------------------------------ 层 / 代次 */
let seq = 0
let navGen = 0
let activeMount: Mount | null = null
let pendingParams: { file: string; params: Record<string, string> } | null = null
let firstScreenSeen = false
let bootFile: string | null = null
let navigatedSinceBoot = false
let bootfailRedirected = false
const screenListeners = new Set<(file: string, seq: number) => void>()

interface Mount {
  seq: number
  file: string
  layer: HTMLElement
  ctx: ScreenCtx
  controller: AbortController
  cleanup: (() => void) | null
  disposed: boolean
  state: unknown
}

function currentLayer(file?: string): HTMLElement | null {
  const f = normalizeFile(file || window.__v16File || '')
  if (!f) return null
  const sel = '.mv-layer[data-mv-file=' + JSON.stringify(f) + ']:not(.mv-leaving)'
  const wrap = document.getElementById('mv-page-wrap')
  const full = document.getElementById('mv-full')
  let hit: HTMLElement | null = null
  try { if (wrap) hit = wrap.querySelector<HTMLElement>(':scope > ' + sel) } catch { hit = null }
  if (!hit) {
    try { if (full) hit = full.querySelector<HTMLElement>(':scope > ' + sel) } catch { hit = null }
  }
  return hit
}

function isLayerCurrent(layer: HTMLElement | null, file: string): boolean {
  if (!layer || !layer.isConnected) return false
  if (layer.classList.contains('mv-leaving')) return false
  const f = normalizeFile(file)
  if (!f) return false
  if (normalizeFile(window.__v16File || '') !== f) return false
  return layer === currentLayer(f)
}

function stillCurrent(m: Mount): boolean {
  return !m.disposed && !m.controller.signal.aborted && m.seq === seq && m.ctx.navGen === navGen && isLayerCurrent(m.layer, m.file)
}

function isActive(layer: HTMLElement | null, file?: string): boolean {
  if (!layer) return false
  const f = normalizeFile(file || window.__v16File || '')
  if (!f || !isLayerCurrent(layer, f)) return false
  if (isNavigating()) return false
  const m = activeMount
  if (!m || m.disposed) return false
  if (m.seq !== seq || m.ctx.navGen !== navGen) return false
  if (m.ctx.signal.aborted) return false
  if (m.layer !== layer) return false
  return true
}

function dispatchLayer(layer: HTMLElement, type: string, detail: any): void {
  try { layer.dispatchEvent(new CustomEvent(type, { detail })) } catch { /* noop */ }
}

function dispatchDispose(layer: HTMLElement | null, file: string, reason: string): void {
  if (!layer) return
  if ((layer as any).__v16Disposed) return
  try { (layer as any).__v16Disposed = true } catch { /* noop */ }
  try { layer.dispatchEvent(new CustomEvent('v16:dispose', { detail: { file, reason } })) } catch { /* noop */ }
}

function disposeMount(m: Mount | null, reason: 'navigate' | 'reload' | 'hide'): void {
  if (!m || m.disposed) return
  m.disposed = true
  try { m.controller.abort() } catch { /* noop */ }
  const fn = m.cleanup
  m.cleanup = null
  if (fn) {
    try { fn() } catch (e) { warn('setup cleanup', e) }
  }
  if (reason !== 'reload') dispatchDispose(m.layer, m.file, reason)
}

function disposeOtherLayers(keep: HTMLElement | null): void {
  const layers = document.querySelectorAll<HTMLElement>('.mv-layer')
  for (let i = 0; i < layers.length; i++) {
    const l = layers[i]
    if (l === keep) continue
    dispatchDispose(l, normalizeFile(l.dataset.mvFile || ''), 'navigate')
  }
}

async function waitSettled(ctx: ScreenCtx): Promise<'ok' | 'timeout' | 'stale'> {
  const t0 = nowMs()
  while (true) {
    if (ctx.signal.aborted) return 'stale'
    const m = activeMount
    if (!m || m.disposed || ctx.seq !== m.seq || ctx.seq !== seq || ctx.navGen !== navGen || !isLayerCurrent(ctx.layer, ctx.file)) {
      return 'stale'
    }
    if (!isNavigating()) return 'ok'
    if (nowMs() - t0 >= 5000) return 'timeout'
    await new Promise<void>((resolve) => { window.setTimeout(resolve, 16) })
  }
}

/* ------------------------------------------------------------------ 工作区名 / 浮条 */
const NO_BANNER_FILES = new Set([
  'home.html', 'onboard.html', 'bootfail.html', 'chat.html', 'aiask.html', 'aiconfirm.html',
  'aioffline.html', 'aistop.html', 'aiplan.html', 'aibuild.html', 'airun.html', 'aiintake.html',
  'search.html', 'agent.html', 'skills.html', 'haloflux.html',
])
const WS_BANNER_DISMISS_KEY = 'v16.wsBannerDismissed'

function bannerDismissed(): boolean {
  try { return sessionStorage.getItem(WS_BANNER_DISMISS_KEY) === '1' } catch { return false }
}

function screenNeedsBanner(file: string): boolean {
  const def = registry.get(file)
  /* 未迁移（占位）屏保留静态演示：不叠加浮条，保证底座阶段既有动效/冒烟断言照旧 */
  if (!def || def.implemented !== true) return false
  if (def.needsWorkspace === false) return false
  if (NO_BANNER_FILES.has(file)) return false
  return true
}

let sideObs: MutationObserver | null = null
let barObs: MutationObserver | null = null
let shellWatch: MutationObserver | null = null

function ensureShellObservers(): void {
  if (typeof MutationObserver === 'undefined') return
  const side = document.getElementById('mv-side')
  const bar = document.getElementById('mv-topbar')
  if (side && !sideObs) {
    sideObs = new MutationObserver(() => { applyShellWsName() })
    sideObs.observe(side, { childList: true, subtree: false })
  }
  if (bar && !barObs) {
    barObs = new MutationObserver(() => { applyShellWsName() })
    barObs.observe(bar, { childList: true, subtree: false })
  }
  if (sideObs && barObs && shellWatch) {
    try { shellWatch.disconnect() } catch { /* noop */ }
    shellWatch = null
  }
}

function applyShellWsName(): void {
  const side = document.getElementById('mv-side')
  const bar = document.getElementById('mv-topbar')
  if (!side && !bar) return
  ensureShellObservers()
  const ws = store.currentWs()
  const base = store.getBase()
  const baseErr = store.getBaseError()
  let name: string
  let ava: string
  let wid: string
  if (ws) {
    name = ws.name
    ava = ws.name.slice(0, 1) || '学'
    wid = ws.id
  } else if (baseErr && !base) {
    name = '本机服务未连接'
    ava = '—'
    wid = ''
  } else if (!base) {
    return
  } else {
    name = '还没有工作区'
    ava = '—'
    wid = ''
  }
  const nameEls: Element[] = []
  if (side) {
    const n = side.querySelector('.side-ws-name')
    if (n) nameEls.push(n)
    const a = side.querySelector('.side-ws-ava')
    if (a) {
      if (a.textContent !== ava) a.textContent = ava
      a.setAttribute('data-v16-ws', wid)
    }
  }
  if (bar) {
    const c = bar.querySelector('.tb-crumb > a[href="today.html"]')
    if (c) nameEls.push(c)
  }
  for (const n of nameEls) {
    if (n.textContent !== name) n.textContent = name
    n.setAttribute('data-v16-ws', wid)
  }
}

function startShellWatch(): void {
  if (typeof MutationObserver === 'undefined' || !document.body) return
  if (!sideObs || !barObs) {
    shellWatch = new MutationObserver(() => { ensureShellObservers() })
    shellWatch.observe(document.body, { childList: true, subtree: true })
  }
  ensureShellObservers()
  applyShellWsName()
}

function pollShellName(ms = 2000): void {
  const t0 = nowMs()
  const tick = (): void => {
    applyShellWsName()
    if (nowMs() - t0 < ms) window.requestAnimationFrame(tick)
  }
  try { window.requestAnimationFrame(tick) } catch { /* noop */ }
}

function buildBanner(ws: WorkspaceSummary): HTMLElement {
  const bar = el('div', 'v16-ws-banner')
  bar.setAttribute('data-v16-ws-banner', ws.id)
  bar.setAttribute('data-v16-ws-name', ws.name)
  bar.append(el('span', 'v16-ws-banner-tx', '当前工作区「' + ws.name + '」还没有挂科目'))
  const acts = el('div', 'v16-ws-banner-acts')
  const bSwitch = el('button', 'btn btn-sec v16-ws-banner-btn', '切换工作区') as HTMLButtonElement
  bSwitch.type = 'button'
  bSwitch.addEventListener('click', (e) => {
    e.preventDefault()
    e.stopPropagation()
    wsApi.ensureDialog('switch')
  })
  const bAttach = el('button', 'btn btn-primary v16-ws-banner-btn', '挂科目') as HTMLButtonElement
  bAttach.type = 'button'
  bAttach.addEventListener('click', (e) => {
    e.preventDefault()
    e.stopPropagation()
    wsApi.ensureDialog('attach')
  })
  acts.append(bSwitch, bAttach)
  const x = el('button', 'v16-ws-banner-x', '×') as HTMLButtonElement
  x.type = 'button'
  x.setAttribute('aria-label', '关闭提示')
  x.addEventListener('click', (e) => {
    e.preventDefault()
    e.stopPropagation()
    try { sessionStorage.setItem(WS_BANNER_DISMISS_KEY, '1') } catch { /* noop */ }
    bar.remove()
  })
  bar.append(acts, x)
  return bar
}

function syncWsBanner(layer: HTMLElement | null, file: string): void {
  if (!layer || !layer.isConnected) return
  let existing: HTMLElement | null = null
  const kids = layer.children
  for (let i = 0; i < kids.length; i++) {
    if (kids[i].classList && kids[i].classList.contains('v16-ws-banner')) {
      existing = kids[i] as HTMLElement
      break
    }
  }
  const ws = store.currentWs()
  const show = !!ws && ws.subject_ids.length === 0 && screenNeedsBanner(file) && !bannerDismissed()
  if (!show) {
    if (existing) existing.remove()
    return
  }
  if (existing && existing.getAttribute('data-v16-ws-banner') === ws!.id && existing.getAttribute('data-v16-ws-name') === ws!.name) return
  if (existing) existing.remove()
  layer.appendChild(buildBanner(ws!))
}

function syncWsBannerCurrent(): void {
  const f = normalizeFile(window.__v16File || (activeMount && activeMount.file) || '')
  if (!f) return
  syncWsBanner(currentLayer(f), f)
}

/* ------------------------------------------------------------------ 默认错误块 */
function normalizeError(e: any): ApiError {
  if (e && typeof e === 'object' && typeof e.kind === 'string') return e as ApiError
  if (e && typeof e === 'object' && e.error && typeof e.error.kind === 'string') return e.error as ApiError
  const msg = e && e.message ? String(e.message) : String(e == null ? '未知错误' : e)
  return { kind: 'business', message: msg || '未知错误' }
}

function renderDefaultError(ctx: ScreenCtx, err: ApiError): void {
  const root = ctx.root
  root.querySelectorAll('.v16-data-error').forEach((n) => n.remove())
  /* 设计稿的结构/示例内容还在 DOM 里；只插一条错误条不隐藏主体，失败时用户会
     同时看到错误和「定积分/28 讲」这种样例。统一把其它直接子节点藏起来，
     重试时由各屏 resetBody 或 mount 清理时恢复。 */
  for (const child of Array.from(root.children)) {
    if (child.classList.contains('v16-data-error')) continue
    const h = child as HTMLElement
    h.setAttribute('data-v16-err-hidden', '1')
    h.style.display = 'none'
  }
  const box = el('div', 'v16-data-error')
  box.setAttribute('data-v16-error', '1')
  box.append(el('div', 'v16-data-error-tx', errorText(err)))
  const btn = el('button', 'btn btn-sec v16-data-error-retry', '重试') as HTMLButtonElement
  btn.type = 'button'
  btn.addEventListener('click', (e) => {
    e.preventDefault()
    e.stopPropagation()
    btn.disabled = true
    Promise.resolve(reload(ctx.file)).finally(() => { btn.disabled = false })
  })
  box.append(btn)
  root.insertBefore(box, root.firstChild)
}

function finishError(m: Mount, e: any): { file: string; status: 'error'; error: ApiError } {
  const err = normalizeError(e)
  const def = registry.get(m.file)
  try { if (window.MotionContent) window.MotionContent.stop(m.layer) } catch { /* noop */ }
  let rendered = false
  if (def && typeof def.renderError === 'function') {
    try { def.renderError(m.ctx, err); rendered = true } catch (e2) { warn('renderError', e2) }
  }
  if (!rendered) renderDefaultError(m.ctx, err)
  m.state = null
  m.layer.dataset.v16Ready = 'error'
  m.layer.dataset.v16Shown = '1'
  dispatchLayer(m.layer, 'v16:data', { state: null, status: 'error', error: err })
  store.emit('data', { file: m.file, state: null, status: 'error', error: err })
  dispatchLayer(m.layer, 'v16:ready', { file: m.file, status: 'error' })
  return { file: m.file, status: 'error', error: err }
}

/* ------------------------------------------------------------------ mount / reload */
function rootOf(layer: HTMLElement): HTMLElement {
  return layer.querySelector<HTMLElement>('main.page, .mv-full-page') || layer
}

function consumeParams(file: string): Record<string, string> {
  let out: Record<string, string> = {}
  if (pendingParams) {
    if (pendingParams.file === file) out = { ...pendingParams.params }
    pendingParams = null
  }
  if (!firstScreenSeen) {
    firstScreenSeen = true
    const init = store.takeInitialParams(file)
    if (init) out = { ...init, ...out }
  }
  return out
}

function paramsFor(file: string): Record<string, string> {
  if (activeMount && activeMount.file === file) return { ...activeMount.ctx.params }
  if (pendingParams && pendingParams.file === file) {
    const p = pendingParams.params
    pendingParams = null
    return { ...p }
  }
  if (!firstScreenSeen) {
    firstScreenSeen = true
    const init = store.takeInitialParams(file)
    if (init) return { ...init }
  }
  return {}
}

async function mount(
  file?: string,
  mode: 'screen' | 'reload' = 'screen',
  params?: Record<string, string>,
  forcedLayer?: HTMLElement | null,
): Promise<{ file: string; status: ScreenStatus | 'skipped' | 'demo'; error?: ApiError }> {
  const target = normalizeFile(file || window.__v16File || '')
  if (!target) return { file: '', status: 'skipped' }
  const layer = forcedLayer || currentLayer(target)
  const def = registry.get(target)
  const myNavGen = navGen

  /* 未迁移屏：保留静态演示，不调 load/apply/setup，仅写 data-v16-ready='demo' */
  if (!def || def.implemented !== true) {
    if (mode === 'screen') {
      const prev = activeMount
      if (prev) {
        disposeMount(prev, 'navigate')
        if (activeMount === prev) activeMount = null
      }
      disposeOtherLayers(layer)
    }
    if (layer) {
      layer.dataset.v16Ready = 'demo'
      layer.dataset.v16Shown = '1'
      syncWsBanner(layer, target)
    }
    return { file: target, status: 'demo' }
  }

  if (!layer) return { file: target, status: 'skipped' }

  const prev = activeMount
  if (prev) {
    disposeMount(prev, mode === 'reload' && prev.file === target ? 'reload' : 'navigate')
    if (activeMount === prev) activeMount = null
  }
  if (mode === 'screen') disposeOtherLayers(layer)

  const mySeq = ++seq
  const controller = new AbortController()
  const base = await store.loadBase()
  if (mySeq !== seq || controller.signal.aborted || myNavGen !== navGen || !isLayerCurrent(layer, target)) {
    return { file: target, status: 'skipped' }
  }
  const ctx: ScreenCtx = {
    file: target,
    id: target.replace(/\.html$/, ''),
    layer,
    root: rootOf(layer),
    signal: controller.signal,
    seq: mySeq,
    navGen: myNavGen,
    params: { ...(params || {}) },
    api,
    base,
    baseError: store.getBaseError(),
    ws: store.normalizeWs(base && base.ws),
  }
  const m: Mount = {
    seq: mySeq,
    file: target,
    layer,
    ctx,
    controller,
    cleanup: null,
    disposed: false,
    state: undefined,
  }
  activeMount = m
  /* loading 态不写 data-v16-ready；清掉上一次的状态标记与错误/空态壳 */
  /* 交互式屏（defineInteractiveScreen）：脚本在建层时已启动、可能在底座 yield 期间就写完
     data-v16-ready；先把已落定的真实状态存到 __v16EarlyReady，桥接 load 首挂时复用（重挂忽略旧值）。 */
  try {
    const early = layer.dataset.v16Ready || ''
    ;(layer as any).__v16EarlyReady = early && early !== 'demo' ? early : ''
  } catch { /* noop */ }
  delete layer.dataset.v16Ready
  delete layer.dataset.v16Empty
  delete layer.dataset.v16SetupError
  try {
    layer.querySelectorAll('.v16-data-error, [data-v16-empty]').forEach((n) => n.remove())
    layer.querySelectorAll<HTMLElement>('[data-v16-err-hidden]').forEach((n) => {
      n.style.display = ''
      n.removeAttribute('data-v16-err-hidden')
    })
  } catch { /* noop */ }

  let state: unknown
  try {
    state = await def.load(ctx)
  } catch (e: any) {
    if (controller.signal.aborted || isAbortError(e) || mySeq !== seq || m.ctx.navGen !== navGen) {
      return { file: target, status: 'skipped' }
    }
    return finishError(m, e)
  }
  if (!stillCurrent(m)) return { file: target, status: 'skipped' }
  if (def.deferInTransition !== false) {
    const w = await waitSettled(ctx)
    if (w === 'stale' || !stillCurrent(m)) return { file: target, status: 'skipped' }
  }
  if (!stillCurrent(m)) return { file: target, status: 'skipped' }

  try { if (window.MotionContent) window.MotionContent.stop(layer) } catch { /* noop */ }
  let status: ScreenStatus = 'ok'
  try {
    const r = def.apply(ctx, state)
    status = (r === 'ok' || r === 'empty' || r === 'error') ? r : 'ok'
  } catch (e) {
    return finishError(m, e)
  }
  try { (layer as any).__v16State = state } catch { /* noop */ }
  m.state = state
  dispatchLayer(layer, 'v16:data', { state, status })
  store.emit('data', { file: target, state, status })

  if (typeof def.setup === 'function') {
    try {
      const ret = def.setup(ctx, state)
      if (typeof ret === 'function') m.cleanup = ret
    } catch (e) {
      warn('setup 失败', target, e)
      layer.dataset.v16SetupError = '1'
    }
  }
  layer.dataset.v16Ready = status
  if (status === 'empty') layer.dataset.v16Empty = '1'
  /* 数据已经落到 DOM：显示本层（之前由全局 CSS 隐藏设计稿占位内容），再启动唯一一次内容入场 */
  layer.dataset.v16Shown = '1'
  dispatchLayer(layer, 'v16:ready', { file: target, status })
  syncWsBanner(layer, target)
  /* 新手引导：每页注入 ? 重播入口；首次进入且数据就绪后自动弹一次（错误/空态不打扰） */
  try { injectTourHelp(target, layer) } catch (e) { warn('tour help', e) }
  if (mode === 'screen') {
    try { scheduleAutoTour(target, layer) } catch (e) { warn('tour auto', e) }
  }

  /* 只在“整屏首次挂载”时播一次内容入场；同屏 reload（切科目/保存后刷新等）不再重播 */
  if (mode === 'screen' && window.MotionContent && def.refreshMotion !== false && !isReduce() && !isNavigating() && stillCurrent(m)) {
    try { window.MotionContent.refresh(layer, target) } catch (e) { warn('refresh', e) }
  }
  return { file: target, status }
}

async function reload(
  file?: string,
  opts: { params?: Record<string, string | number | undefined> } = {},
): Promise<{ file: string; status: ScreenStatus | 'skipped' | 'demo'; error?: ApiError }> {
  const target = normalizeFile(file || window.__v16File || (activeMount && activeMount.file) || '')
  if (!target) return { file: '', status: 'skipped' }
  const layer = currentLayer(target)
  if (!layer) return { file: target, status: 'skipped' }
  let params: Record<string, string>
  if (opts && opts.params !== undefined) params = stringifyParams(opts.params)
  else if (activeMount && activeMount.file === target) params = { ...activeMount.ctx.params }
  else params = paramsFor(target)
  return mount(target, 'reload', params, layer)
}

function publicMount(file?: string): Promise<{ file: string; status: ScreenStatus | 'skipped' | 'demo'; error?: ApiError }> {
  const target = normalizeFile(file || window.__v16File || (activeMount && activeMount.file) || '')
  if (!target) return Promise.resolve({ file: '', status: 'skipped' })
  const layer = currentLayer(target)
  if (!layer) return Promise.resolve({ file: target, status: 'skipped' })
  return mount(target, 'reload', paramsFor(target), layer)
}

/* ------------------------------------------------------------------ 导航 / 切屏 */
function go(file: string, params?: Record<string, string | number | undefined>): void {
  const target = normalizeFile(file)
  if (!target) return
  const p = stringifyParams(params)
  const cur = normalizeFile(window.__v16File || '')
  if (cur && target === cur) {
    /* 同屏：MotionDraft.go(target) 在 shell 里是静默 no-op；改为同层 reload */
    void reload(target, { params: p })
    return
  }
  pendingParams = { file: target, params: p }
  try { sessionStorage.setItem('v16.params.' + target, JSON.stringify(p)) } catch { /* noop */ }
  const md = window.MotionDraft
  if (md && typeof md.go === 'function') {
    try {
      const ret: any = md.go(target)
      if (ret && typeof ret.catch === 'function') ret.catch(() => { /* shell 内已提示 */ })
    } catch (e) { warn('go', e) }
  } else {
    try { location.hash = '#/' + target } catch { /* noop */ }
  }
}

function onMvScreen(e: Event): void {
  const detail: any = (e as CustomEvent).detail || {}
  const file = normalizeFile(detail.file || window.__v16File || '')
  if (!file) return
  navGen++
  seq++
  const mySeq = seq
  const prev = activeMount
  if (prev) {
    disposeMount(prev, 'navigate')
    activeMount = null
  }
  const layer = currentLayer(file)
  disposeOtherLayers(layer)
  try { onTourNavigate(file) } catch (e) { warn('tour navigate', e) }
  const params = consumeParams(file)
  if (bootFile === null) bootFile = file
  else if (file !== bootFile) navigatedSinceBoot = true
  store.emit('screen', { file, seq: mySeq })
  for (const cb of Array.from(screenListeners)) {
    try { cb(file, mySeq) } catch (err) { warn('onScreen listener', err) }
  }
  void mount(file, 'screen', params, layer)
  applyShellWsName()
  maybeRedirectBootfail()
  try {
    window.requestAnimationFrame(() => {
      applyShellWsName()
      window.requestAnimationFrame(() => {
        applyShellWsName()
        syncWsBannerCurrent()
      })
    })
  } catch { /* noop */ }
}

function onScreen(cb: (file: string, seq: number) => void): () => void {
  if (typeof cb !== 'function') return () => {}
  screenListeners.add(cb)
  return () => { screenListeners.delete(cb) }
}

function onData(cb: (file: string, state: unknown, status: ScreenStatus) => void): () => void {
  if (typeof cb !== 'function') return () => {}
  return store.events.on('data', (p: any) => {
    cb(p && p.file ? p.file : '', p ? p.state : null, p && p.status ? p.status : 'ok')
  })
}

/* ------------------------------------------------------------------ redraw / 查询 */
function redraw(ctx: ScreenCtx, mutate: (ctx: ScreenCtx) => void, opts: { refresh?: boolean } = {}): boolean {
  if (!ctx || typeof mutate !== 'function') return false
  if (ctx.signal.aborted) return false
  if (!isActive(ctx.layer, ctx.file)) return false
  if (isNavigating()) return false
  const layer = ctx.layer
  try { if (window.MotionContent) window.MotionContent.stop(layer) } catch { /* noop */ }
  try { mutate(ctx) } catch (e) { warn('redraw mutate', e); return false }
  if (opts.refresh !== false && window.MotionContent && !isReduce() && !isNavigating() && isActive(layer, ctx.file)) {
    try { window.MotionContent.refresh(layer, ctx.file) } catch (e) { warn('redraw refresh', e) }
  }
  return true
}

function redrawCurrent(mutate: (ctx: ScreenCtx) => void, opts: { refresh?: boolean } = {}): boolean {
  const ctx = screenCtx()
  if (!ctx) return false
  return redraw(ctx, mutate, opts)
}

function screenCtx(file?: string): ScreenCtx | null {
  const m = activeMount
  if (!m || m.disposed) return null
  if (file && normalizeFile(file) !== m.file) return null
  if (!isActive(m.layer, m.file)) return null
  return m.ctx
}

function screenSignal(file?: string): AbortSignal | null {
  const c = screenCtx(file)
  return c ? c.signal : null
}

function getState<S = unknown>(file?: string): S | null {
  const m = activeMount
  if (!m || m.disposed) return null
  if (file && normalizeFile(file) !== m.file) return null
  return (m.state as S) ?? null
}

function getParams(file?: string): Record<string, string> {
  const m = activeMount
  if (!m || m.disposed) return {}
  if (file && normalizeFile(file) !== m.file) return {}
  return { ...m.ctx.params }
}

function requireWorkspace(ctx: ScreenCtx): WorkspaceGuard {
  if (!ctx) return 'base_error'
  if (ctx.baseError) return 'base_error'
  if (!ctx.base) return store.isBaseLoading() ? 'loading' : 'base_error'
  if (!ctx.ws) return 'no_workspace'
  return 'ok'
}

/* ------------------------------------------------------------------ UI 辅助 */
function workspaceEmpty(ctx: ScreenCtx, text?: string): HTMLElement | null {
  if (!ctx || !ctx.root) return null
  const root = ctx.root
  root.querySelectorAll('[data-v16-empty="ws"]').forEach((n) => n.remove())
  const actions: EmptyAction[] = [{ label: '新建工作区', primary: true, onClick: () => { wsApi.ensureDialog('create') } }]
  if (store.listWs().length) actions.push({ label: '切换工作区', onClick: () => { wsApi.ensureDialog('switch') } })
  const node = emptyNode({
    kind: 'ws',
    title: text || '还没有工作区',
    text: '先新建一个工作区，再挂上科目开始学习。',
    actions,
  })
  node.setAttribute('data-v16-empty', 'ws')
  const head = root.querySelector('.page-head')
  if (head && head.parentNode === root) root.insertBefore(node, head.nextSibling)
  else root.appendChild(node)
  if (ctx.layer) ctx.layer.dataset.v16Empty = '1'
  return node
}

function errorEmpty(ctx: ScreenCtx, err: ApiError | null): HTMLElement | null {
  if (!ctx || !ctx.root) return null
  const root = ctx.root
  root.querySelectorAll('[data-v16-empty="error"]').forEach((n) => n.remove())
  const msg = errorText(err)
  const detail = err && err.message && err.message !== msg ? err.message : undefined
  const node = emptyNode({
    kind: 'error',
    title: '加载失败',
    text: msg,
    note: detail,
    actions: [{ label: '重试', primary: true, onClick: () => {
      /* /api/base 失败后的重试：invalidate 让下一次 loadBase 一定重新请求（store 也会对失败态自动重试） */
      try { store.invalidate('base') } catch { /* noop */ }
      void reload(ctx.file)
    } }],
  })
  node.setAttribute('data-v16-empty', 'error')
  const head = root.querySelector('.page-head')
  if (head && head.parentNode === root) root.insertBefore(node, head.nextSibling)
  else root.appendChild(node)
  if (ctx.layer) ctx.layer.dataset.v16Empty = '1'
  return node
}

/* ------------------------------------------------------------------ 装配 */
setCacheScope(() => store.wsId())

const api: V16Api = {
  ...apiCore,
  base: (opts) => store.loadBase(opts),
}

function reloadAfterWsChange(): void {
  const f = normalizeFile(window.__v16File || (activeMount && activeMount.file) || '')
  if (!f) return
  void reload(f)
}

const wsApi: V16WorkspaceApi = {
  current: store.currentWs,
  list: store.listWs,
  hasSubjects: store.hasSubjects,
  options: store.options,
  switch: (wid: string) => store.switchWs(wid),
  attachSubjects: (subjects) => store.attachSubjects(subjects),
  updateCurrent: (patch) => store.updateCurrentWs(patch),
  create: (input) => store.createWs(input),
  ensureDialog: (mode = 'auto') => { openWorkspaceDialog(wsApi, mode) },
}

function invalidate(what: 'all' | 'base' | 'ws' | 'options' | string = 'all'): void {
  store.invalidate(what)
  applyShellWsName()
  syncWsBannerCurrent()
}

/* 首屏预取：启动时先发一次；之后 V16Data.ready 每次取都是 store.loadBase()（成功走缓存、
   失败自动重试），因此交互式屏 boot() 里 `V.ready.then(...)` 在「重试」时能拿到新快照。 */
const readyBoot: Promise<BaseData | null> = store.loadBase()

const root: V16DataRoot = {
  version: '1.0',
  get navGen() { return navGen },
  register,
  mount: publicMount,
  reload,
  redraw,
  redrawCurrent,
  currentLayer,
  screenCtx,
  screenSignal,
  isActive,
  isReduce,
  onScreen,
  onData,
  state: getState,
  params: getParams,
  go,
  get ready() { return store.loadBase() },
  get baseError() { return store.getBaseError() },
  getBase: store.getBase,
  requireWorkspace,
  isMigrated,
  invalidate,
  events: { on: store.events.on },
  ws: wsApi,
  api,
  agent: agentApi,
  tour: {
    start(file?: string, opts?: { force?: boolean; markSeen?: boolean }): boolean {
      return startTour(file, opts)
    },
    replay(file?: string): boolean { return replayTour(file) },
    reset(file?: string): void { resetTour(file) },
    resetAll(): void { resetAllTours() },
    seen(file?: string): boolean { return tourSeen(file) },
    list(): Array<{ file: string; name: string; seen: boolean }> { return tourList() },
    active(): string { return activeTourFile() },
  },
  ui: {
    toast,
    errorText,
    workspaceEmpty,
    errorEmpty,
    el,
    textNode,
    esc,
    fmt,
    limitRows,
    markScroll,
    truncNote,
    md(text: unknown): DocumentFragment { return markdownFragment(text) },
    renderMd(target: HTMLElement | null | undefined, text: unknown): void { renderMarkdown(target, text) },
    mdEl(text: unknown, cls?: string): HTMLElement { return markdownEl(text, cls) },
    translate(text: unknown, opts?: { target?: string; source?: string; timeoutMs?: number }): Promise<TranslateResult> {
      return translateViaApi(text, opts)
    },
    composer: {
      paint(root: ParentNode | null | undefined, opts?: Partial<ComposerOptions>): void { paintComposer(root, opts) },
      paintAll(): Promise<void> { return paintAll() },
      open(anchor: HTMLElement | null, kind: ComposerKind, onChanged?: () => void): Promise<void> {
        return openComposerMenu(anchor, kind, onChanged)
      },
      close(): void { closeComposerMenu() },
    },
  },
}

declare global {
  interface Window {
    V16Data: V16DataRoot
  }
}

window.V16Data = root

/* ------------------------------------------------------------------ 模块级副作用 */
/* 事件：工作区变更 / base 更新 → 壳名、浮条、当前屏重挂 */
store.events.on('ws-changed', () => {
  applyShellWsName()
  reloadAfterWsChange()
  syncWsBannerCurrent()
})
store.events.on('base', () => {
  applyShellWsName()
  syncWsBannerCurrent()
})

/* 导航代次：html.mv-transitioning 从无到有 = shell go() 开始 */
let lastTransitioning = false
try { lastTransitioning = document.documentElement.classList.contains('mv-transitioning') } catch { /* noop */ }
if (typeof MutationObserver !== 'undefined') {
  try {
    const htmlObs = new MutationObserver(() => {
      let has = false
      try { has = document.documentElement.classList.contains('mv-transitioning') } catch { has = false }
      if (has && !lastTransitioning) {
        navGen++
        const m = activeMount
        if (m) {
          disposeMount(m, 'navigate')
          activeMount = null
        }
      }
      lastTransitioning = has
    })
    htmlObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  } catch { /* noop */ }
}

window.addEventListener('mv:screen', onMvScreen)

let pageHideDone = false
function onPageHide(): void {
  if (pageHideDone) return
  pageHideDone = true
  const m = activeMount
  if (m) {
    disposeMount(m, 'hide')
    activeMount = null
  }
  const layers = document.querySelectorAll<HTMLElement>('.mv-layer')
  for (let i = 0; i < layers.length; i++) {
    dispatchDispose(layers[i], normalizeFile(layers[i].dataset.mvFile || ''), 'hide')
  }
  try { agentApi.abort() } catch { /* noop */ }
}
window.addEventListener('pagehide', onPageHide)
window.addEventListener('beforeunload', onPageHide)

/* 首屏快照结果：壳名补写；home 首屏且用户尚未导航时 base 失败 → bootfail */
let baseFailedOnce = false

function maybeRedirectBootfail(): void {
  if (!baseFailedOnce || bootfailRedirected) return
  if (!store.getBaseError() || store.getBase()) return
  const cur = normalizeFile(window.__v16File || '')
  if (cur !== 'home.html' || navigatedSinceBoot) return
  const md = window.MotionDraft
  if (!md || typeof md.go !== 'function') return
  if (isNavigating()) {
    window.setTimeout(maybeRedirectBootfail, 120)
    return
  }
  bootfailRedirected = true
  try {
    const ret: any = md.go('bootfail.html')
    if (ret && typeof ret.catch === 'function') ret.catch(() => { /* shell 内已提示 */ })
  } catch (e) { warn('bootfail redirect', e) }
}

readyBoot.then((b) => {
  if (b) {
    applyShellWsName()
    syncWsBannerCurrent()
    pollShellName()
    return
  }
  baseFailedOnce = true
  applyShellWsName()
  pollShellName()
  maybeRedirectBootfail()
}).catch(() => { /* loadBase 永不 reject；这里只是兜底 */ })

/* 壳节点出现后挂 MutationObserver（对抗 renderShell innerHTML 重绘） */
if (document.body) startShellWatch()
else document.addEventListener('DOMContentLoaded', startShellWatch)
