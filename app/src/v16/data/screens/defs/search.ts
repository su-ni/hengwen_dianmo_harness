import type { ScreenCtx, ScreenDef } from '../../types'
import { el } from '../../dom'

/* search · 全局搜索
   - 进入时不自动搜（q 为空 → 空态）；搜索动作在 interactive/search.js：
     api.tool('search_global', {q, semantic:true, limit:10}, {timeoutMs: 20000})
   - 结果渲染：groups[{name, items[{kind,title,snippet,where,goto}]}]，goto 映射见 interactive/search.js
   - 最近搜索只存 localStorage['v16.search.recent']（≤10 条，不写后端）
   - apply 只做三态守卫 + 清掉设计稿演示数据（首屏空态保留 .sr-grp / .sr-row 钩子） */

interface SearchState {
  guard?: 'no_workspace' | 'base_error' | 'loading'
}

async function load(ctx: ScreenCtx): Promise<SearchState> {
  const V = window.V16Data
  const g = V.requireWorkspace(ctx)
  if (g !== 'ok') return { guard: g }
  return {}
}

const CHEV_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>'
const SEARCH_ICON_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/></svg>'

function makeEmptyGroup(title: string, sub: string, gname: string): HTMLElement {
  const d = document.createElement('details')
  d.className = 'sr-grp'
  d.open = true
  d.setAttribute('data-v16-empty-grp', '1')
  const sum = document.createElement('summary')
  sum.className = 'sr-gsum'
  const chev = el('span', 'sr-chev sr-c-blue', null, { 'aria-hidden': 'true' })
  chev.innerHTML = CHEV_SVG
  sum.appendChild(chev)
  sum.appendChild(el('span', 'sr-gname', gname))
  sum.appendChild(el('span', 'sr-gcount', '0'))
  sum.appendChild(el('span', 'sr-gline', null, { 'aria-hidden': 'true' }))
  const rows = el('div', 'sr-rows')
  const row = el('div', 'sr-row sr-row-empty')
  row.appendChild(el('span', 'sr-badge sr-b-slate', '提示'))
  const main = el('span', 'sr-main')
  main.appendChild(el('b', 'sr-t', title))
  main.appendChild(el('span', 'sr-src', sub))
  row.appendChild(main)
  rows.appendChild(row)
  d.append(sum, rows)
  return d
}

function resetQ(root: HTMLElement): void {
  const q = root.querySelector<HTMLElement>('.sr-q')
  if (!q) return
  q.replaceChildren()
  const caret = document.createElement('i')
  caret.className = 'sr-caret'
  caret.setAttribute('aria-hidden', 'true')
  q.appendChild(caret)
}

function resetUi(root: HTMLElement, guard: boolean): void {
  resetQ(root)
  const h1 = root.querySelector<HTMLElement>('.sr-h1')
  if (h1) h1.textContent = '输入关键词开始搜索'
  const note = root.querySelector<HTMLElement>('.sr-note')
  if (note) note.textContent = ''

  /* 左类别：只剩 全部 0（不保留设计稿的假分类计数） */
  const catList = root.querySelector<HTMLElement>('.sr-cat-list')
  if (catList) {
    catList.replaceChildren()
    const btn = el('button', 'sr-cat on', null, { type: 'button', 'aria-pressed': 'true' }) as HTMLButtonElement
    const dot = el('i', 'sr-cdot', null, { 'aria-hidden': 'true' })
    btn.appendChild(dot)
    btn.appendChild(el('span', '', '全部'))
    btn.appendChild(el('b', '', '0'))
    catList.appendChild(btn)
  }

  /* 中栏：首屏空态（保留 .sr-grp / .sr-rows / .sr-row 钩子） */
  const board = root.querySelector<HTMLElement>('.sr-board')
  if (board) {
    board.replaceChildren()
    if (guard) {
      board.appendChild(makeEmptyGroup('先有工作区，才有可搜索的内容', '在上面新建或切换工作区', '搜索'))
    } else {
      board.appendChild(makeEmptyGroup('输入关键词开始搜索', '支持页面、能力、单词、考点、题目、讲次、语义、文件、会话，回车或点「搜索」', '搜索'))
    }
  }

  /* 右栏统计卡：不保留演示数字 */
  const flist = root.querySelector<HTMLElement>('.sr-flist')
  if (flist) {
    flist.replaceChildren()
    const row = el('div', 'sr-frow')
    const head = el('div', 'sr-fhead')
    head.appendChild(el('span', '', '还没有搜索'))
    head.appendChild(el('b', '', '0'))
    const bar = el('div', 'sr-fbar')
    const fill = document.createElement('i')
    fill.style.width = '0%'
    bar.appendChild(fill)
    row.append(head, bar)
    flist.appendChild(row)
  }
}

function apply(ctx: ScreenCtx, state: SearchState): 'ok' | 'empty' | 'error' {
  const V = window.V16Data
  const root = ctx.root
  const page = ctx.root
  const head = root.querySelector<HTMLElement>('.sr-head')
  if (head && !head.querySelector('.sr-note')) {
    const note = el('span', 'sr-note')
    head.appendChild(note)
  }

  if (state.guard === 'base_error') {
    page.classList.add('v16-guard')
    const node = V.ui.errorEmpty(ctx, ctx.baseError || V.baseError)
    if (node) {
      const btn = node.querySelector<HTMLElement>('.v16-empty-acts .btn')
      if (btn) btn.addEventListener('click', () => { try { V.invalidate('base') } catch { /* noop */ } }, true)
    }
    resetUi(root, true)
    return 'error'
  }
  if (state.guard === 'no_workspace' || state.guard === 'loading') {
    page.classList.add('v16-guard')
    V.ui.workspaceEmpty(ctx, state.guard === 'loading' ? '正在读取工作区…' : '还没有工作区')
    resetUi(root, true)
    return 'empty'
  }
  page.classList.remove('v16-guard')
  resetUi(root, false)
  void SEARCH_ICON_SVG
  return 'ok'
}

const def: ScreenDef<SearchState> = {
  file: 'search.html',
  implemented: true,
  load,
  apply,
}

export default def
