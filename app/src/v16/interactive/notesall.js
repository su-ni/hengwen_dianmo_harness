/* notesall · 全部课笔记时间线：真实 lesson_notes 数据驱动（科目筛选 / 刷新 / 页内阅读器 / 删除 / 去课堂） */
(function () {
  'use strict'
  var FILE = 'notesall.html'
  if (String(window.__v16File || '').toLowerCase() !== FILE) return

  var V = window.V16Data
  var layer = V && V.currentLayer ? V.currentLayer(FILE) : null
  if (!layer) return
  var root = layer.querySelector('main.page, .mv-full-page') || layer

  function $(s, r) { return (r || root).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)) }
  function el(tag, cls, text) {
    var n = document.createElement(tag)
    if (cls) n.className = cls
    if (text !== undefined && text !== null) n.textContent = String(text)
    return n
  }
  function esc(s) {
    if (V && V.ui && V.ui.esc) return V.ui.esc(s)
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  }
  function toast(msg, ms) {
    if (V && V.ui && V.ui.toast) { V.ui.toast(msg, ms || 1800); return }
    var host = $('.stage') || document.body
    var t = $('.v16-toast', host)
    if (!t) { t = el('div', 'v16-toast'); host.appendChild(t) }
    t.textContent = msg
    t.classList.add('is-on')
  }
  function errText(err) {
    if (V && V.ui && V.ui.errorText) return V.ui.errorText(err || null)
    return (err && err.message) || '出了点问题，请稍后再试'
  }
  function fmtDuration(sec) {
    if (V && V.ui && V.ui.fmt) return V.ui.fmt.duration(sec)
    var n = Number(sec) || 0
    var m = Math.floor(n / 60), s = Math.floor(n % 60)
    return m + ':' + (s < 10 ? '0' : '') + s
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n) }
  function dateKeyOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) }
  function todayKey() { return dateKeyOf(new Date()) }
  function weekdayCN(d) { return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()] || '' }
  function parseTs(ts) {
    var s = String(ts || '')
    var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})/)
    if (m) return { key: m[1] + '-' + pad2(Number(m[2])) + '-' + pad2(Number(m[3])), date: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), hm: pad2(Number(m[4])) + ':' + m[5] }
    return { key: s.slice(0, 10), date: null, hm: s.slice(5, 16) }
  }
  function dayHead(key) {
    var p = key.split('-')
    if (p.length !== 3) return { title: key || '未记时间', sub: '', isToday: false }
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]))
    var now = new Date()
    var tKey = dateKeyOf(now)
    var y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
    var yKey = dateKeyOf(y)
    var md = p[1] + '-' + p[2]
    var wd = weekdayCN(d)
    if (key === tKey) return { title: '今天', sub: md + ' ' + wd, isToday: true }
    if (key === yKey) return { title: '昨天', sub: md + ' ' + wd, isToday: false }
    return { title: md, sub: wd, isToday: false }
  }

  /* 科目短名：优先用后端 subject_name；已知 id 用界面惯用简称，未知原样显示 */
  var SHORT = { math: '高等数学', english: '英语', cs: '计算机基础', politics: '政治', clang: 'C语言', c: 'C语言' }
  var COLOR = { math: 'b', english: 'p', cs: 'v', politics: 'g', clang: 'b' }
  function shortName(s) {
    if (!s) return ''
    return SHORT[s.id] || s.name || s.id || ''
  }
  function colorOf(id) { return COLOR[id] || 'b' }

  /* ---------- 头部/空态辅助 ---------- */
  function fakeCtx() {
    return { file: FILE, layer: layer, root: root }
  }
  function setBusy() {
    layer.dataset.v16Ready = ''
    delete layer.dataset.v16Ready
    var meta = $('.ph-meta')
    if (meta) meta.textContent = '加载中…'
    var nav = $('.nt-segs')
    if (nav) nav.innerHTML = '<a class="nt-seg on" href="notesall.html" aria-current="page"><span>加载中…</span><b>—</b></a>'
  }
  function hideChrome(hide) {
    var bar = $('.nt-bar'), board = $('.nt-board')
    if (bar) bar.style.display = hide ? 'none' : ''
    if (board) board.style.display = hide ? 'none' : ''
  }
  function clearEmptyNodes() {
    $$('.v16-empty, [data-v16-empty]', root).forEach(function (n) { n.remove() })
  }
  function showErrorNode(err) {
    clearEmptyNodes()
    var node = el('div', 'v16-empty v16-empty-error')
    var inner = el('div', 'v16-empty-in')
    inner.appendChild(el('div', 'v16-empty-title', '加载失败'))
    inner.appendChild(el('p', 'v16-empty-text', errText(err)))
    if (err && err.message && errText(err) !== err.message) inner.appendChild(el('p', 'v16-empty-note', err.message))
    var acts = el('div', 'v16-empty-acts')
    var btn = el('button', 'btn btn-primary', '重试')
    btn.type = 'button'
    btn.addEventListener('click', function () { btn.disabled = true; boot() })
    acts.appendChild(btn)
    inner.appendChild(acts)
    node.appendChild(inner)
    var head = $('.page-head')
    if (head && head.parentNode === root) root.insertBefore(node, head.nextSibling)
    else root.appendChild(node)
    layer.dataset.v16Empty = '1'
  }
  function showWsEmpty() {
    clearEmptyNodes()
    if (V && V.ui && V.ui.workspaceEmpty) {
      V.ui.workspaceEmpty(fakeCtx(), '还没有工作区')
    } else {
      showErrorNode({ kind: 'business', message: '还没有工作区' })
    }
  }

  /* ---------- 状态 ---------- */
  var state = {
    items: [],
    subjects: [],
    total: 0,
    dropped: 0,
    note: '',
    filter: 'all',
    pickerReady: false,
    seq: 0,
  }
  var reader = null
  var activeNote = null

  function subjectById(id) {
    for (var i = 0; i < state.subjects.length; i++) if (state.subjects[i].id === id) return state.subjects[i]
    return null
  }
  function subjectName(id, fallback) {
    var s = subjectById(id)
    return (s ? shortName(s) : '') || fallback || id || '未分类'
  }

  /* ---------- 渲染：科目胶囊 + 选择器 ---------- */
  function renderSegs() {
    var nav = $('.nt-segs')
    if (!nav) return
    nav.innerHTML = ''
    var all = el('a', 'nt-seg' + (state.filter === 'all' ? ' on' : ''))
    all.setAttribute('href', FILE)
    if (state.filter === 'all') all.setAttribute('aria-current', 'page')
    all.setAttribute('data-subject', 'all')
    all.appendChild(el('span', null, '全部'))
    all.appendChild(el('b', null, String(state.total)))
    nav.appendChild(all)
    state.subjects.forEach(function (s) {
      var a = el('a', 'nt-seg' + (state.filter === s.id ? ' on' : ''))
      a.setAttribute('href', FILE)
      a.setAttribute('data-subject', s.id || '')
      if (state.filter === s.id) a.setAttribute('aria-current', 'page')
      var dot = el('i', 'nt-sdot nt-sd-' + colorOf(s.id))
      dot.setAttribute('aria-hidden', 'true')
      a.appendChild(dot)
      a.appendChild(el('span', null, shortName(s)))
      a.appendChild(el('b', null, String(s.n || 0)))
      nav.appendChild(a)
    })
  }

  var picker = null
  function ensurePicker() {
    if (state.pickerReady) return
    var bar = $('.nt-bar'), segNav = $('.nt-segs')
    if (!bar || !segNav) return
    segNav.classList.add('nt-segs-legacy')
    picker = el('div', 'nt-picker')
    picker.innerHTML =
      '<button class="nt-picker-btn" type="button" aria-haspopup="listbox" aria-expanded="false">' +
        '<span class="nt-picker-k">学科</span><span class="nt-picker-v">全部学科</span>' +
        '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>' +
      '</button>' +
      '<div class="nt-picker-pop" hidden role="dialog" aria-label="选择学科">' +
        '<label class="nt-picker-find"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/></svg><input type="text" placeholder="搜索学科…" aria-label="搜索学科" autocomplete="off"></label>' +
        '<div class="nt-picker-list" role="listbox"></div>' +
      '</div>'
    bar.insertBefore(picker, segNav)
    var pBtn = $('.nt-picker-btn', picker), pVal = $('.nt-picker-v', picker)
    var pPop = $('.nt-picker-pop', picker), pList = $('.nt-picker-list', picker), pInput = $('.nt-picker-find input', picker)
    function closePicker() {
      pPop.hidden = true
      pBtn.setAttribute('aria-expanded', 'false')
    }
    function optList() {
      var out = [{ id: 'all', name: '全部', count: state.total }]
      state.subjects.forEach(function (s) { out.push({ id: s.id, name: shortName(s), count: s.n || 0 }) })
      return out
    }
    function renderPickerOpts(q) {
      var term = (q || '').trim().toLowerCase()
      var list = optList().filter(function (it) { return !term || it.name.toLowerCase().indexOf(term) >= 0 })
      if (!list.length) {
        pList.innerHTML = '<div class="nt-picker-empty">没有匹配的学科</div>'
        return
      }
      pList.innerHTML = ''
      list.forEach(function (it) {
        var on = (it.id === 'all' && state.filter === 'all') || it.id === state.filter
        var b = el('button', 'nt-picker-opt' + (on ? ' on' : ''))
        b.type = 'button'
        b.setAttribute('role', 'option')
        b.setAttribute('data-id', it.id || 'all')
        if (it.id !== 'all') {
          var dot = el('i', 'nt-sdot nt-sd-' + colorOf(it.id))
          dot.setAttribute('aria-hidden', 'true')
          b.appendChild(dot)
        }
        b.appendChild(el('span', null, it.name))
        b.appendChild(el('b', null, String(it.count)))
        b.addEventListener('click', function () {
          applyFilter(it.id || 'all')
          pVal.textContent = it.id === 'all' ? '全部学科' : it.name
          closePicker()
          toast('已筛选：' + (it.id === 'all' ? '全部课' : it.name) + ' · ' + filteredItems().length + ' 条')
        })
        pList.appendChild(b)
      })
    }
    pBtn.addEventListener('click', function (e) {
      e.stopPropagation()
      var open = pPop.hidden
      pPop.hidden = !open
      pBtn.setAttribute('aria-expanded', open ? 'true' : 'false')
      if (open) { renderPickerOpts(''); pInput.value = ''; window.setTimeout(function () { pInput.focus() }, 30) }
    })
    pInput.addEventListener('input', function () { renderPickerOpts(pInput.value) })
    picker.addEventListener('click', function (e) { e.stopPropagation() })
    var onDocClick = function () { if (!pPop.hidden) closePicker() }
    var onDocKey = function (e) { if (e.key === 'Escape') { if (!pPop.hidden) closePicker(); if (reader) closeReader() } }
    document.addEventListener('click', onDocClick)
    document.addEventListener('keydown', onDocKey)
    layer.addEventListener('v16:dispose', function cleanup() {
      document.removeEventListener('click', onDocClick)
      document.removeEventListener('keydown', onDocKey)
      closeReader()
      layer.removeEventListener('v16:dispose', cleanup)
    })
    picker.__close = closePicker
    picker.__render = renderPickerOpts
    picker.__val = pVal
    state.pickerReady = true
  }
  function syncPickerValue() {
    if (!picker || !picker.__val) return
    if (state.filter === 'all') picker.__val.textContent = '全部学科'
    else picker.__val.textContent = subjectName(state.filter)
  }

  /* ---------- 渲染：时间线 ---------- */
  function filteredItems() {
    if (state.filter === 'all') return state.items.slice()
    return state.items.filter(function (it) { return it.subject === state.filter })
  }
  function svgGo() {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    s.setAttribute('class', 'nt-go')
    s.setAttribute('viewBox', '0 0 24 24')
    s.setAttribute('fill', 'none')
    s.setAttribute('stroke', 'currentColor')
    s.setAttribute('stroke-width', '2.2')
    s.setAttribute('stroke-linecap', 'round')
    s.setAttribute('stroke-linejoin', 'round')
    s.setAttribute('aria-hidden', 'true')
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    p.setAttribute('d', 'M5 12h14M13 6l6 6-6 6')
    s.appendChild(p)
    return s
  }
  function buildNoteRow(it) {
    var a = el('a', 'nt-note')
    a.setAttribute('href', 'classroom.html')
    a.setAttribute('data-note-id', it.id == null ? '' : String(it.id))
    a.setAttribute('data-lesson-id', it.lesson_id || '')
    var dot = el('i', 'nt-dot nt-' + colorOf(it.subject))
    dot.setAttribute('aria-hidden', 'true')
    a.appendChild(dot)
    a.appendChild(el('span', 'nt-lect', it.lesson_title || it.lesson_id || '未命名讲次'))
    a.appendChild(el('span', 'nt-code', fmtDuration(it.pos_sec || 0)))
    a.appendChild(el('span', 'nt-body', it.text || ''))
    var course = el('span', 'nt-course nt-' + colorOf(it.subject), subjectName(it.subject, it.subject_name))
    a.appendChild(course)
    var p = parseTs(it.updated_ts)
    a.appendChild(el('span', 'nt-when', p.hm || String(it.updated_ts || '').slice(5, 16)))
    a.appendChild(svgGo())
    return a
  }
  function renderTimeline() {
    var flow = $('.nt-flow')
    if (!flow) return
    var list = filteredItems()
    flow.innerHTML = ''
    if (!list.length) {
      var empty = el('div', 'nt-empty')
      var msg = state.items.length
        ? '这个科目下还没有笔记'
        : '还没有笔记 · 去课堂学一讲，记一条'
      empty.appendChild(el('p', 'nt-empty-t', msg))
      if (state.note) empty.appendChild(el('p', 'nt-empty-n', state.note))
      flow.appendChild(empty)
      return
    }
    var groups = []
    var byKey = {}
    list.forEach(function (it) {
      var p = parseTs(it.updated_ts)
      var k = p.key || 'unknown'
      if (!byKey[k]) { byKey[k] = []; groups.push(k) }
      byKey[k].push(it)
    })
    groups.forEach(function (k) {
      var head = dayHead(k)
      var sec = el('section', 'nt-group' + (head.isToday ? ' nt-today' : ''))
      var day = el('div', 'nt-day')
      day.appendChild(el('h2', 'nt-day-t', head.title))
      if (head.isToday) {
        var ul = el('i', 'nt-uline')
        ul.setAttribute('aria-hidden', 'true')
        day.appendChild(ul)
      }
      var dm = el('div', 'nt-day-m')
      if (head.sub) dm.appendChild(el('span', 'nt-day-d', head.sub))
      dm.appendChild(el('span', 'nt-day-n', byKey[k].length + ' 条'))
      day.appendChild(dm)
      sec.appendChild(day)
      var notes = el('div', 'nt-notes')
      byKey[k].forEach(function (it) { notes.appendChild(buildNoteRow(it)) })
      sec.appendChild(notes)
      flow.appendChild(sec)
    })
  }

  function applyFilter(id) {
    state.filter = id || 'all'
    renderSegs()
    syncPickerValue()
    renderTimeline()
    var board = $('.nt-board')
    if (board) board.classList.toggle('is-filtered', state.filter !== 'all')
  }

  function headerMeta() {
    var meta = $('.ph-meta')
    if (!meta) return
    var now = new Date()
    var ds = dateKeyOf(now) + ' ' + weekdayCN(now)
    var subjWithNotes = state.subjects.filter(function (s) { return (s.n || 0) > 0 }).length
    var days = {}
    state.items.forEach(function (it) { days[parseTs(it.updated_ts).key] = 1 })
    var dayN = Object.keys(days).filter(Boolean).length
    meta.textContent = ds + ' · ' + state.total + ' 条 · ' + subjWithNotes + ' 门课 · ' + dayN + ' 天'
  }

  /* ---------- 阅读器 ---------- */
  function closeReader() {
    if (reader && reader.parentNode) reader.parentNode.removeChild(reader)
    reader = null
    activeNote = null
  }
  function openReader(it) {
    closeReader()
    activeNote = it
    var course = subjectName(it.subject, it.subject_name)
    var color = colorOf(it.subject)
    reader = el('div', 'nt-reader')
    reader.setAttribute('role', 'dialog')
    reader.setAttribute('aria-modal', 'true')
    reader.setAttribute('aria-label', '笔记详情')
    var card = el('div', 'nt-rd-card')
    var head = el('div', 'nt-rd-head')
    var dot = el('i', 'nt-rd-dot nt-dot nt-' + color)
    head.appendChild(dot)
    head.appendChild(el('span', 'nt-rd-kind', course + ' · 笔记'))
    var x = el('button', 'nt-rd-close', '✕')
    x.type = 'button'
    x.setAttribute('aria-label', '关闭阅读器')
    x.addEventListener('click', closeReader)
    head.appendChild(x)
    card.appendChild(head)

    var body = el('div', 'nt-rd-body')
    var title = el('div', 'nt-rd-title')
    title.appendChild(el('span', null, it.lesson_title || it.lesson_id || '笔记'))
    if (it.pos_sec) title.appendChild(el('span', 'nt-rd-code', fmtDuration(it.pos_sec)))
    body.appendChild(title)
    var tx = el('div', 'nt-rd-text', it.text || '')
    body.appendChild(tx)
    var p = parseTs(it.updated_ts)
    var meta = el('div', 'nt-rd-meta')
    meta.appendChild(el('span', null, course))
    meta.appendChild(el('span', null, '·'))
    meta.appendChild(el('span', null, it.lesson_id || '未挂讲次'))
    meta.appendChild(el('span', null, '·'))
    meta.appendChild(el('span', null, p.key + (p.hm ? ' ' + p.hm : '')))
    body.appendChild(meta)
    card.appendChild(body)

    var foot = el('div', 'nt-rd-foot')
    var leftActs = el('div', 'nt-rd-acts')
    var delBtn = null
    if (it.id !== undefined && it.id !== null && it.id !== '') {
      delBtn = el('button', 'btn btn-sec nt-rd-del', '删除这条')
      delBtn.type = 'button'
      var armed = false
      var delTimer = 0
      delBtn.addEventListener('click', function () {
        if (!armed) {
          armed = true
          delBtn.textContent = '再点一次确认删除'
          delBtn.classList.add('is-armed')
          delTimer = window.setTimeout(function () { armed = false; delBtn.textContent = '删除这条'; delBtn.classList.remove('is-armed') }, 3200)
          return
        }
        window.clearTimeout(delTimer)
        delBtn.disabled = true
        delBtn.textContent = '删除中…'
        if (!V || !V.api || !V.api.del) { delBtn.disabled = false; delBtn.textContent = '删除这条'; toast('数据底座未加载，删不了'); return }
        V.api.del('/api/notes/' + encodeURIComponent(String(it.id))).then(function (res) {
          if (res && res.ok) {
            toast('已删除这条笔记')
            closeReader()
            loadData(true)
            return
          }
          delBtn.disabled = false
          armed = false
          delBtn.textContent = '删除这条'
          delBtn.classList.remove('is-armed')
          toast('删除失败：' + errText(res && res.error))
        }).catch(function (e) {
          delBtn.disabled = false
          armed = false
          delBtn.textContent = '删除这条'
          delBtn.classList.remove('is-armed')
          toast('删除失败：' + errText(e))
        })
      })
      leftActs.appendChild(delBtn)
    }
    var close2 = el('button', 'btn btn-sec nt-rd-close2', '关闭')
    close2.type = 'button'
    close2.addEventListener('click', closeReader)
    leftActs.appendChild(close2)
    foot.appendChild(leftActs)
    var goBtn = el('a', 'btn btn-primary nt-rd-go', '去课堂看这一讲 →')
    goBtn.setAttribute('href', 'classroom.html')
    goBtn.addEventListener('click', function (e) {
      if (!it.lesson_id) return
      e.preventDefault()
      closeReader()
      if (V && V.go) V.go('classroom.html', { lesson_id: it.lesson_id })
      else window.location.href = 'classroom.html'
    })
    foot.appendChild(goBtn)
    card.appendChild(foot)
    reader.appendChild(card)
    var host = layer || document.body
    host.appendChild(reader)
    reader.addEventListener('click', function (e) { if (e.target === reader) closeReader() })
    var active = $('.nt-note.on-read', root)
    if (active) active.classList.remove('on-read')
    var rows = $$('.nt-note', root)
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].getAttribute('data-note-id') === String(it.id)) { rows[i].classList.add('is-read'); break }
    }
  }

  /* ---------- 事件委托 ---------- */
  var flowEl = $('.nt-flow')
  if (flowEl) {
    flowEl.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('.nt-note') : null
      if (!a) return
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
      e.preventDefault()
      var nid = a.getAttribute('data-note-id')
      var hit = null
      for (var i = 0; i < state.items.length; i++) {
        if (String(state.items[i].id) === String(nid)) { hit = state.items[i]; break }
      }
      if (!hit) {
        var lid = a.getAttribute('data-lesson-id')
        if (lid && V && V.go) V.go('classroom.html', { lesson_id: lid })
        return
      }
      openReader(hit)
    })
  }
  var segNav = $('.nt-segs')
  if (segNav) {
    segNav.addEventListener('click', function (e) {
      var seg = e.target && e.target.closest ? e.target.closest('.nt-seg') : null
      if (!seg) return
      e.preventDefault()
      var id = seg.getAttribute('data-subject') || 'all'
      applyFilter(id)
      if (picker && picker.__render) picker.__render('')
      toast('已筛选：' + (id === 'all' ? '全部课' : subjectName(id)) + ' · ' + filteredItems().length + ' 条')
    })
  }
  var refreshBtn = $('.nt-refresh')
  if (refreshBtn) {
    refreshBtn.addEventListener('click', function (e) {
      e.preventDefault()
      refreshBtn.classList.remove('is-spin')
      void refreshBtn.offsetWidth
      refreshBtn.classList.add('is-spin')
      window.setTimeout(function () { refreshBtn.classList.remove('is-spin') }, 650)
      loadData(true)
    })
  }
  var addBtn = $('.nt-addnote')
  if (addBtn) {
    addBtn.addEventListener('click', function (e) {
      e.preventDefault()
      if (V && V.go) V.go('classroom.html')
      else window.location.href = 'classroom.html'
    })
  }

  /* ---------- 数据 ---------- */
  var inflight = 0
  function loadData(manual) {
    var my = ++state.seq
    inflight += 1
    var res = V.api.tool('lesson_notes', { limit: 300 }, { timeoutMs: 15000 })
    return res.then(function (r) {
      inflight -= 1
      if (my !== state.seq || !layer.isConnected) return
      if (!r || !r.ok) {
        var err = (r && r.error) || { kind: 'network', message: '笔记没取到' }
        if (state.items.length === 0) {
          hideChrome(true)
          showErrorNode(err)
          layer.dataset.v16Ready = 'error'
        }
        toast('加载笔记失败：' + errText(err))
        return
      }
      var d = r.data || {}
      state.items = Array.isArray(d.items) ? d.items.slice() : []
      state.subjects = Array.isArray(d.subjects) ? d.subjects.slice() : []
      state.total = typeof d.total === 'number' ? d.total : state.items.length
      state.dropped = d.dropped || 0
      state.note = d.note || d.say || ''
      /* 若当前筛选的科目没了，回全部 */
      if (state.filter !== 'all' && !state.subjects.some(function (s) { return s.id === state.filter })) state.filter = 'all'
      clearEmptyNodes()
      hideChrome(false)
      renderSegs()
      ensurePicker()
      syncPickerValue()
      if (picker && picker.__render) picker.__render('')
      headerMeta()
      renderTimeline()
      var empty = state.items.length === 0
      layer.dataset.v16Ready = empty ? 'empty' : 'ok'
      if (empty) layer.dataset.v16Empty = '1'
      else delete layer.dataset.v16Empty
      try {
        layer.dispatchEvent(new CustomEvent('v16:data', { detail: { state: { items: state.items, subjects: state.subjects, total: state.total }, status: empty ? 'empty' : 'ok' } }))
        layer.dispatchEvent(new CustomEvent('v16:ready', { detail: { file: FILE, status: empty ? 'empty' : 'ok' } }))
      } catch (e) { /* noop */ }
      if (manual) {
        var cur = state.filter === 'all' ? '全部课' : subjectName(state.filter)
        toast('已刷新笔记 · ' + cur + ' ' + filteredItems().length + ' 条')
      }
    })
  }

  function boot() {
    if (!V) return
    clearEmptyNodes()
    hideChrome(false)
    setBusy()
    var flow = $('.nt-flow')
    if (flow) {
      flow.innerHTML = ''
      flow.appendChild(el('div', 'v16-loading', '加载中…'))
    }
    var p = V.ready && V.ready.then ? V.ready : Promise.resolve(V.getBase ? V.getBase() : null)
    p.then(function () {
      if (!layer.isConnected) return
      var base = V.getBase ? V.getBase() : null
      var err = V.baseError || null
      if (!base) {
        hideChrome(true)
        if (flow) flow.innerHTML = ''
        showErrorNode(err || { kind: 'network', message: '连不上本机服务' })
        layer.dataset.v16Ready = 'error'
        return
      }
      var ws = V.ws && V.ws.current ? V.ws.current() : null
      if (!ws) {
        hideChrome(true)
        if (flow) flow.innerHTML = ''
        showWsEmpty()
        layer.dataset.v16Ready = 'empty'
        return
      }
      loadData(false)
    }).catch(function () { /* never reject in V16Data.ready */ })
  }


  /* 工作区切换 / 挂科目后重跑本屏（未迁移屏不走 ScreenDef.reload，这里自己接一棒） */
  var __offWs = (V && V.events && typeof V.events.on === 'function')
    ? V.events.on('ws-changed', function () { if (layer && layer.isConnected && !layer.__v16BridgeStarted) boot() })
    : null
  layer.addEventListener('v16:dispose', function () {
    if (__offWs) { try { __offWs() } catch (e) { /* noop */ } __offWs = null }
  })

  /* 已迁正 ScreenDef（implemented:true）：重挂/重试/工作区切换由底座调这里重跑入口 */
  layer.__v16IntBoot = boot
  boot()
})();
