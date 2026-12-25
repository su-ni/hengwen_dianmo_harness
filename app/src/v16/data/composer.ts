/* ============================================================================
   v16 · 统一发送条工具（首页 / 问点墨共用）
   ----------------------------------------------------------------------------
   模式 / 权限 / 模型 三枚按钮：同样的文字（名称 + 当前值）、同样的浮层菜单、
   同样的切换接口。首页和问点墨不再各写一套。
   ============================================================================ */
import { apiCore } from './api'
import { toast } from './dom'

export type ComposerKind = 'mode' | 'perm' | 'model'

export interface ComposerOptions {
  modeData: any
  permData: any
  modelData: any
  providers: any[]
  modeLabel: string
  permLabel: string
  modelLabel: string
}

export const PERM_CN: Record<string, string> = {
  readonly: '只看不改',
  ask: '先问我',
  auto: '完全信任',
}

const MODE_CN: Record<string, string> = {
  standard: '标准',
  plan: '计划',
  auto: '自动',
}

export function modeText(data: any): string {
  const d = data || {}
  const info = d.info || {}
  const k = String(d.mode || '')
  return String(info.cn || info.name || MODE_CN[k] || k || '—')
}

export function permText(id: unknown): string {
  const k = String(id || '')
  return PERM_CN[k] || k || '—'
}

export function modelText(modelData: any, providers?: any[]): string {
  const d = modelData || {}
  let t = String(d.model || d.current_name || d.current_model || '').trim()
  if (!t && Array.isArray(providers)) {
    const p = providers.find((x: any) => x && (x.selected || x.current))
    if (p) t = String(p.model || p.name || p.provider || '')
  }
  if (!t && Array.isArray(d.providers)) {
    const p = d.providers.find((x: any) => x && (x.selected || x.current))
    if (p) t = String(p.model || p.name || p.provider || '')
  }
  return t || '—'
}

export async function loadComposerOptions(): Promise<ComposerOptions> {
  const [modeRes, permRes, modelRes, provRes] = await Promise.all([
    apiCore.get<any>('/api/mode', { timeoutMs: 8000 }).catch(() => null),
    apiCore.get<any>('/api/perm', { timeoutMs: 8000 }).catch(() => null),
    apiCore.get<any>('/api/model-accounts', { timeoutMs: 8000 }).catch(() => null),
    apiCore.tool<any>('ai_providers', {}, { timeoutMs: 8000 }).catch(() => null),
  ])
  const modeData = modeRes && modeRes.ok ? modeRes.data : null
  const permData = permRes && permRes.ok ? permRes.data : null
  const modelData = modelRes && modelRes.ok ? modelRes.data : null
  const providers = provRes && provRes.ok && provRes.data && Array.isArray(provRes.data.providers)
    ? provRes.data.providers
    : []
  return {
    modeData,
    permData,
    modelData,
    providers,
    modeLabel: modeData ? modeText(modeData) : '—',
    permLabel: permData ? permText(permData.mode) : '—',
    modelLabel: modelText(modelData || (provRes && provRes.ok ? provRes.data : null), providers),
  }
}

function inferRole(btn: HTMLElement): string {
  const role = btn.getAttribute('data-v16-tool') || ''
  if (role) return role
  if (btn.classList.contains('hm-tool-at') || btn.classList.contains('td-tool-at')) return 'at'
  if (btn.classList.contains('td-tool-mic') || /麦克风/.test(btn.getAttribute('aria-label') || '')) return 'mic'
  const t = (btn.textContent || '').replace(/\s+/g, ' ').trim()
  if (t.startsWith('模式')) return 'mode'
  if (t.startsWith('权限')) return 'perm'
  if (t.startsWith('模型')) return 'model'
  return ''
}

const ROLE_NAME: Record<string, string> = { mode: '模式', perm: '权限', model: '模型' }

/** 把模式/权限/模型的当前值写进按钮：名称 + 当前值，与问点墨/首页统一 */
export function paintComposer(root: ParentNode | null | undefined, opts?: Partial<ComposerOptions>): void {
  if (!root) return
  const nodes = root.querySelectorAll<HTMLElement>('.hm-tool, .td-tool, [data-v16-tool]')
  for (const btn of Array.from(nodes)) {
    const role = inferRole(btn)
    if (role !== 'mode' && role !== 'perm' && role !== 'model') continue
    if (!btn.getAttribute('data-v16-tool')) btn.setAttribute('data-v16-tool', role)
    // 没传 opts 时保留按钮里已有的真实值，绝不把「模式 标准」刷成「模式 —」
    const oldVal = btn.querySelector<HTMLElement>('.v16-val')?.textContent?.trim() || '—'
    const vals: Record<string, string> = {
      mode: opts && opts.modeLabel ? opts.modeLabel : oldVal,
      perm: opts && opts.permLabel ? opts.permLabel : oldVal,
      model: opts && opts.modelLabel ? opts.modelLabel : oldVal,
    }
    // 先清掉旧值节点，避免按钮里残留多份
    btn.querySelectorAll('.v16-val').forEach((n) => n.remove())
    // 保留图标（如麦克风）与名称文本；只清纯文本节点再重建
    const icons = Array.from(btn.children).filter((c) => c.tagName.toLowerCase() === 'svg')
    btn.replaceChildren(...icons)
    btn.appendChild(document.createTextNode(ROLE_NAME[role]))
    const b = document.createElement('b')
    b.className = 'v16-val'
    b.textContent = vals[role] || '—'
    btn.appendChild(b)
    btn.setAttribute('aria-label', ROLE_NAME[role] + '：' + (vals[role] || '—') + '（点击切换）')
    btn.title = ROLE_NAME[role] + '：' + (vals[role] || '—') + '（点击切换）'
    btn.setAttribute('aria-haspopup', 'menu')
    btn.setAttribute('aria-expanded', 'false')
  }
}

let openPop: HTMLElement | null = null
let onDocDown: ((e: Event) => void) | null = null
let onDocKey: ((e: KeyboardEvent) => void) | null = null

function closeMenu(): void {
  if (openPop && openPop.parentNode) openPop.parentNode.removeChild(openPop)
  openPop = null
  if (onDocDown) { document.removeEventListener('pointerdown', onDocDown, true); onDocDown = null }
  if (onDocKey) { document.removeEventListener('keydown', onDocKey, true); onDocKey = null }
  document.querySelectorAll('.v16-cmenu-open').forEach((n) => {
    n.classList.remove('v16-cmenu-open')
    n.setAttribute('aria-expanded', 'false')
  })
}

function positionMenu(pop: HTMLElement, anchor: HTMLElement): void {
  const r = anchor.getBoundingClientRect()
  const pw = pop.offsetWidth || 220
  const ph = pop.offsetHeight || 160
  let left = r.left + r.width / 2 - pw / 2
  left = Math.max(8, Math.min(window.innerWidth - pw - 8, left))
  let top = r.top - ph - 8
  if (top < 8) top = Math.min(window.innerHeight - ph - 8, r.bottom + 8)
  pop.style.left = Math.round(left) + 'px'
  pop.style.top = Math.round(top) + 'px'
}

export async function openComposerMenu(
  anchor: HTMLElement | null,
  kind: ComposerKind,
  onChanged?: () => void,
): Promise<void> {
  if (!anchor) return
  const already = openPop && openPop.getAttribute('data-kind') === kind && openPop.getAttribute('data-anchor') === (anchor.getAttribute('data-v16-tool') || '')
  closeMenu()
  if (already) return
  let opts: ComposerOptions
  try { opts = await loadComposerOptions() } catch { opts = await loadComposerOptions() }
  const pop = document.createElement('div')
  pop.className = 'v16-cmenu'
  pop.setAttribute('role', 'menu')
  pop.setAttribute('data-kind', kind)
  pop.setAttribute('data-anchor', anchor.getAttribute('data-v16-tool') || '')
  const head = document.createElement('div')
  head.className = 'v16-cmenu-h'
  head.textContent = kind === 'mode' ? '模式' : kind === 'perm' ? '权限档' : ('模型通道' + (opts.modelLabel && opts.modelLabel !== '—' ? ' · ' + opts.modelLabel : ''))
  pop.appendChild(head)

  const addItem = (label: string, sub: string, on: boolean, title: string, onClick: () => void): void => {
    const it = document.createElement('button')
    it.type = 'button'
    it.className = 'v16-cmenu-item' + (on ? ' on' : '')
    it.setAttribute('role', 'menuitemradio')
    it.setAttribute('aria-checked', on ? 'true' : 'false')
    if (title) it.title = title
    const sp = document.createElement('span')
    sp.textContent = label
    const em = document.createElement('em')
    em.textContent = sub || ''
    it.append(sp, em)
    it.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopPropagation()
      closeMenu()
      onClick()
    })
    pop.appendChild(it)
  }

  if (kind === 'mode') {
    const all: any[] = opts.modeData && Array.isArray(opts.modeData.all) ? opts.modeData.all : []
    const cur = String((opts.modeData && opts.modeData.mode) || '')
    for (const m of all) {
      const k = String(m && m.k != null ? m.k : '')
      const on = !!(m && m.on) || k === cur
      addItem(String((m && (m.cn || m.name)) || MODE_CN[k] || k), k, on, String((m && m.desc) || ''), () => {
        apiCore.post<any>('/api/mode', { mode: k }, { retry: 0, timeoutMs: 10000 }).then((r) => {
          if (!r.ok || !r.data || r.data.ok === false) {
            toast('切换模式失败：' + ((r.data && r.data.error) || (r.error && r.error.message) || '失败'))
            return
          }
          toast('模式：' + String((m && (m.cn || m.name)) || MODE_CN[k] || k))
          void paintAll().then(() => onChanged && onChanged())
        })
      })
    }
    if (!all.length) addItem('读取模式失败', '', false, '', () => {})
  } else if (kind === 'perm') {
    const modes: any[] = opts.permData && Array.isArray(opts.permData.modes) ? opts.permData.modes : []
    const cur = String((opts.permData && opts.permData.mode) || '')
    for (const m of modes) {
      const id = String(m && m.id != null ? m.id : '')
      addItem(permText(id), id, id === cur, String((m && m.why) || ''), () => {
        apiCore.post<any>('/api/perm', { mode: id }, { retry: 0, timeoutMs: 10000 }).then((r) => {
          if (!r.ok || !r.data || r.data.ok === false) {
            toast('切换权限失败：' + ((r.data && r.data.error) || (r.error && r.error.message) || '失败'))
            return
          }
          toast('权限：' + permText(id))
          void paintAll().then(() => onChanged && onChanged())
        })
      })
    }
    if (!modes.length) addItem('读取权限失败', '', false, '', () => {})
  } else {
    const providers = opts.providers || []
    const curModel = String((opts.modelData && (opts.modelData.current || opts.modelData.provider)) || '')
    for (const p of providers) {
      const pid = String((p && (p.provider || p.id)) || '')
      const on = !!(p && p.selected) || (!!curModel && pid === curModel)
      addItem(
        String((p && (p.name || p.provider || pid)) || '') + (p && p.usable === false ? '（不可用）' : ''),
        String((p && p.model) || ''),
        on,
        String((p && p.note) || ''),
        () => {
          if (on) return
          apiCore.tool<any>('ai_use', { provider: pid }, { write: true, timeoutMs: 15000 }).then((r) => {
            if (!r.ok || !r.data) {
              toast('切换模型失败：' + ((r.error && r.error.message) || '失败'))
              return
            }
            toast(r.data.say || ('已切到 ' + String((p && (p.name || pid)) || '')))
            void paintAll().then(() => onChanged && onChanged())
          })
        },
      )
    }
    if (!providers.length) addItem('没有可用通道', '', false, '', () => {})
  }

  document.body.appendChild(pop)
  positionMenu(pop, anchor)
  openPop = pop
  anchor.classList.add('v16-cmenu-open')
  anchor.setAttribute('aria-expanded', 'true')
  onDocDown = (e: Event) => {
    const t = e.target as Node | null
    if (openPop && t && (openPop.contains(t) || anchor.contains(t))) return
    closeMenu()
  }
  onDocKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeMenu() }
  document.addEventListener('pointerdown', onDocDown, true)
  document.addEventListener('keydown', onDocKey, true)
  window.addEventListener('resize', closeMenu, { once: true })
}

/** 刷新当前可见屏上的所有发送条按钮值 */
export async function paintAll(): Promise<void> {
  try {
    const opts = await loadComposerOptions()
    const layers = document.querySelectorAll<HTMLElement>('.mv-layer')
    for (const l of Array.from(layers)) {
      if (l.dataset.v16Shown === '0') continue
      paintComposer(l, opts)
    }
  } catch { /* noop */ }
}

export function closeComposerMenu(): void { closeMenu() }
