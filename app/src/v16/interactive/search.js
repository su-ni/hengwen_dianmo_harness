/* search · 搜索页：可编辑搜索框（防抖 250ms / 回车立即搜）、search_global 结果渲染（details.sr-grp）、
   类别过滤、goto 映射（完整决策表见方案 4.1-a6）、最近搜索 localStorage['v16.search.recent']（≤10 条） */
(function () {
  'use strict'
  var V = window.V16Data
  if (!V) return
  var file = window.__v16File
  var layer = V.currentLayer(file)
  if (!layer) return
  var host = layer.querySelector('.mv-full-page, main.page') || layer
  if (host.getAttribute('data-v16-int') === 'search') return
  host.setAttribute('data-v16-int', 'search')

  function $(s, r) { return (r || host).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || host).querySelectorAll(s)) }
  function el(tag, cls, text, attrs) {
    var n = document.createElement(tag)
    if (cls) n.className = cls
    if (text !== undefined && text !== null) n.textContent = String(text)
    if (attrs) { for (var k in attrs) { if (Object.prototype.hasOwnProperty.call(attrs, k) && attrs[k] != null) n.setAttribute(k, String(attrs[k])) } }
    return n
  }

  var q = $('.sr-q')
  if (!q) return
  var board = $('.sr-board')
  var catList = $('.sr-cat-list')
  var rlist = $('.sr-rlist')
  var clearBtn = $('.sr-clear')
  var foundList = $('.sr-flist')
  var h1 = $('.sr-h1')
  if (rlist && V.ui && V.ui.markScroll) V.ui.markScroll(rlist)

  var RECENT_KEY = 'v16.search.recent'
  var CHEV_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>'
  var ARROW_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
  var CLOCK_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/></svg>'

  var note = null
  var noteTimer = 0
  function toast(msg) {
    if (!note || !note.isConnected) {
      note = document.createElement('div')
      note.className = 'v16-note'
      note.setAttribute('role', 'status')
      note.setAttribute('aria-live', 'polite')
      host.appendChild(note)
    }
    note.textContent = msg
    note.classList.add('on')
    window.clearTimeout(noteTimer)
    noteTimer = window.setTimeout(function () { note.classList.remove('on') }, 1800)
  }

  function st() { return (V.state ? V.state(file) : null) || layer.__v16State || null }
  function hasNoSubjects() {
    var cur = V.ws && V.ws.current ? V.ws.current() : null
    return !!(cur && (!cur.subject_ids || cur.subject_ids.length === 0))
  }

  /* ---------- 搜索框：contenteditable 单行 ---------- */
  q.setAttribute('contenteditable', 'true')
  q.setAttribute('role', 'textbox')
  q.setAttribute('aria-label', '搜索词')
  q.spellcheck = false
  q.classList.add('v16-edit')

  function caretEl() {
    var c = document.createElement('i')
    c.className = 'sr-caret'
    c.setAttribute('aria-hidden', 'true')
    return c
  }
  function caretEnd() {
    var sel = window.getSelection && window.getSelection()
    if (!sel) return
    var r = document.createRange()
    r.selectNodeContents(q)
    r.collapse(false)
    sel.removeAllRanges()
    sel.addRange(r)
  }
  function term() { return String(q.textContent || '').replace(/\s+/g, ' ').trim() }
  function setTerm(t) {
    q.replaceChildren()
    if (t) q.appendChild(document.createTextNode(String(t)))
    q.appendChild(caretEl())
    try { caretEnd() } catch (e) {}
  }
  function keepOneLine() {
    var raw = q.textContent || ''
    var flat = raw.replace(/[\r\n]+/g, '')
    if (flat === raw) return
    setTerm(flat)
  }

  /* ---------- 状态 ---------- */
  var lastTerm = ''
  var activeCat = '全部'
  var lastGroups = []
  var seq = 0
  var debounceTimer = 0
  var ac = null

  function abortCurrent() {
    if (ac) { try { ac.abort() } catch (e) {} ac = null }
  }
  function clearDebounce() {
    if (debounceTimer) { window.clearTimeout(debounceTimer); debounceTimer = 0 }
  }

  /* ---------- goto 决策表 ---------- */
  function resolveGoto(item) {
    var g = item && item.goto
    if (!g || typeof g !== 'object') return { disabled: true, label: '暂不可点' }
    if (g.type === 'page') {
      var p = String(g.page || '')
      if (!p) return { disabled: true, label: '暂不可点' }
      if (p === 'home') return { page: 'coursehome.html', params: {}, label: '前往' }
      if (p === 'today') return { page: 'today.html', params: {}, label: '前往' }
      if (p === 'agent') {
        if (item && item.kind === '会话') {
          var ps = {}
          var sid = item.session_id || g.session_id
          if (sid) ps.session_id = String(sid)
          return { page: 'chat.html', params: ps, label: '前往' }
        }
        return { page: 'agent.html', params: {}, label: '去设置' }
      }
      var map = {
        classroom: 'classroom.html', schedule: 'schedule.html', practice: 'practice.html',
        vocab: 'vocab.html', exam: 'exam.html', stats: 'stats.html', writing: 'writing.html',
        canvas: 'canvas.html', shots: 'shots.html', courses: 'courses.html',
        notes: 'notes.html', notesAll: 'notesall.html'
      }
      var f = map[p]
      if (!f) return { disabled: true, label: '暂不可点' }
      var params = {}
      if (p === 'classroom') {
        var lid = item && (item.lesson_id || g.lesson_id)
        if (!lid && item) {
          var rawRef = String(item.ref || g.ref || '')
          var cand = rawRef.indexOf('lesson:') === 0 ? rawRef.slice(7) : (rawRef && item.kind === '讲次' ? rawRef : '')
          if (!cand && item.id && item.kind === '讲次') cand = String(item.id)
          if (cand) lid = cand
        }
        if (lid) params.lesson_id = String(lid)
        var sid = item && (item.subject || g.subject)
        if (sid) params.subject = String(sid)
      }
      return { page: f, params: params, label: '前往' }
    }
    if (g.type === 'kb') {
      var src = String(g.source || '')
      var ref = g.ref != null ? String(g.ref) : ''
      if (src === 'paper') {
        var m = /^(.+?)#g\d+-(\d+)$/.exec(ref)
        if (!m) return { disabled: true, label: '暂不可点', why: '试卷条目解析不了：' + ref }
        return { page: 'explain.html', params: { source: 'exam_papers', ref: m[1] + '|' + m[2] }, label: '去看讲题' }
      }
      if (src === 'paper-material') return { disabled: true, label: '暂不可点', why: '材料没有独立题页' }
      if (src === 'lesson') {
        var i = ref.indexOf(':')
        var lid = i >= 0 ? ref.slice(i + 1) : ref
        if (!lid) return { disabled: true, label: '暂不可点' }
        return { page: 'classroom.html', params: { lesson_id: lid }, label: '去课堂' }
      }
      if (src === 'note') return { page: 'notesall.html', params: {}, label: '看笔记' }
      if (src === 'canvas') return { page: 'canvasedit.html', params: ref ? { map_id: ref } : {}, label: '看画布' }
      if (src === 'word') return { page: 'vocab.html', params: {}, label: '去背词' }
      if (src) return { page: 'explain.html', params: { source: src, ref: ref }, label: '去看讲题' }
      return { disabled: true, label: '暂不可点' }
    }
    if (g.type === 'file') return { disabled: true, label: '暂不可点', why: '文件路径：' + String(g.path || '') }
    return { disabled: true, label: '暂不可点' }
  }

  function badgeClass(kind) {
    var map = {
      '页面': 'sr-b-slate', '能力': 'sr-b-violet', '单词': 'sr-b-pink', '考点': 'sr-b-green',
      '题目': 'sr-b-yellow', '讲次': 'sr-b-blue', '语义': 'sr-b-halo', '文件': 'sr-b-slate', '会话': 'sr-b-green'
    }
    return map[kind] || 'sr-b-slate'
  }
  function dotClass(kind) {
    var map = {
      '页面': 'sr-d-slate', '能力': 'sr-d-violet', '单词': 'sr-d-pink', '考点': 'sr-d-green',
      '题目': 'sr-d-yellow', '讲次': 'sr-d-blue', '语义': 'sr-d-halo', '文件': 'sr-d-slate', '会话': 'sr-d-green'
    }
    return map[kind] || 'sr-d-slate'
  }
  function groupColor(name) {
    var map = {
      '去哪儿': 'sr-c-blue', '字面命中': 'sr-c-yellow', '按意思找到': 'sr-c-violet',
      '文件里出现过': 'sr-c-slate', '聊过': 'sr-c-green'
    }
    return map[name] || 'sr-c-slate'
  }
  var KIND_ORDER = ['页面', '能力', '单词', '考点', '题目', '讲次', '语义', '文件', '会话']

  /* ---------- DOM 渲染 ---------- */
  function setHeading(t, count, mode) {
    if (!h1) return
    h1.replaceChildren()
    if (mode) { h1.textContent = mode; return }
    h1.appendChild(document.createTextNode('「'))
    h1.appendChild(el('em', '', t))
    h1.appendChild(document.createTextNode('」共 '))
    h1.appendChild(el('b', '', String(count)))
    h1.appendChild(document.createTextNode(' 条结果'))
  }
  function setNote(text, title) {
    /* .sr-note 由 ScreenDef.apply 在首挂时插入，脚本初始化时它还不存在；
       所以每次都现查，不能只在开头取一次引用。 */
    var node = $('.sr-note')
    if (!node) {
      var head = $('.sr-head')
      if (!head) return
      node = el('span', 'sr-note')
      head.appendChild(node)
    }
    node.textContent = text || ''
    if (title) node.title = title
    else node.removeAttribute('title')
  }
  function appendHighlighted(elx, text, t) {
    text = String(text == null ? '' : text)
    if (!t) { elx.appendChild(document.createTextNode(text)); return }
    var lower = text.toLowerCase()
    var lt = t.toLowerCase()
    var idx = 0
    while (lt && idx < text.length) {
      var at = lower.indexOf(lt, idx)
      if (at < 0) break
      if (at > idx) elx.appendChild(document.createTextNode(text.slice(idx, at)))
      elx.appendChild(el('mark', '', text.slice(at, at + t.length)))
      idx = at + t.length
    }
    if (idx < text.length) elx.appendChild(document.createTextNode(text.slice(idx)))
  }

  function emptyGroup(title, sub, gname) {
    var d = el('details', 'sr-grp')
    d.open = true
    d.setAttribute('data-v16-empty-grp', '1')
    var sum = el('summary', 'sr-gsum')
    var chev = el('span', 'sr-chev sr-c-blue', null, { 'aria-hidden': 'true' })
    chev.innerHTML = CHEV_SVG
    sum.appendChild(chev)
    sum.appendChild(el('span', 'sr-gname', gname || '搜索'))
    sum.appendChild(el('span', 'sr-gcount', '0'))
    sum.appendChild(el('span', 'sr-gline', null, { 'aria-hidden': 'true' }))
    var rows = el('div', 'sr-rows')
    var row = el('div', 'sr-row sr-row-empty')
    row.appendChild(el('span', 'sr-badge sr-b-slate', '提示'))
    var main = el('span', 'sr-main')
    main.appendChild(el('b', 'sr-t', title))
    if (sub) main.appendChild(el('span', 'sr-src', sub))
    row.appendChild(main)
    rows.appendChild(row)
    d.append(sum, rows)
    return d
  }

  function buildCats(groups) {
    if (!catList) return
    var counts = {}
    var total = 0
    ;(groups || []).forEach(function (g) {
      (g.items || []).forEach(function (it) {
        var k = String(it && it.kind || '')
        if (!k) return
        counts[k] = (counts[k] || 0) + 1
        total += 1
      })
    })
    var kinds = KIND_ORDER.filter(function (k) { return counts[k] > 0 })
    Object.keys(counts).forEach(function (k) { if (kinds.indexOf(k) < 0) kinds.push(k) })
    if (kinds.length > 9) kinds = kinds.slice(0, 9)
    catList.replaceChildren()
    function addCat(kind, n, dot) {
      var btn = el('button', 'sr-cat' + (kind === activeCat ? ' on' : ''), null, {
        type: 'button', 'data-cat': kind, 'aria-pressed': kind === activeCat ? 'true' : 'false'
      })
      btn.appendChild(el('i', 'sr-cdot' + (dot ? ' ' + dot : ''), null, { 'aria-hidden': 'true' }))
      btn.appendChild(el('span', '', kind))
      btn.appendChild(el('b', '', String(n)))
      catList.appendChild(btn)
    }
    addCat('全部', total, '')
    kinds.forEach(function (k) { addCat(k, counts[k], dotClass(k)) })
  }

  function applyCatFilter() {
    if (!board) return
    var total = 0
    $$('.sr-grp', board).forEach(function (g) {
      var rows = $$('.sr-row', g).filter(function (r) { return !r.classList.contains('sr-row-empty') })
      var vis = 0
      rows.forEach(function (r) {
        var badge = $('.sr-badge', r)
        var k = badge ? String(badge.textContent || '').replace(/\s+/g, '').trim() : ''
        var hide = activeCat !== '全部' && k !== activeCat
        r.style.display = hide ? 'none' : ''
        if (!hide) vis++
      })
      total += vis
      var cnt = $('.sr-gcount', g)
      if (cnt) cnt.textContent = String(vis)
      g.style.display = (rows.length && vis === 0) ? 'none' : ''
    })
    if (lastGroups.length) setHeading(lastTerm, total)
    $$('.sr-cat', catList).forEach(function (b) {
      var on = (b.getAttribute('data-cat') || '') === activeCat
      b.classList.toggle('on', on)
      b.setAttribute('aria-pressed', on ? 'true' : 'false')
    })
  }

  function makeRow(item, t) {
    var row = el('div', 'sr-row')
    var kind = String(item && item.kind || '')
    row.appendChild(el('span', 'sr-badge ' + badgeClass(kind), kind || '结果'))
    var main = el('span', 'sr-main')
    var tt = el('b', 'sr-t')
    appendHighlighted(tt, String(item && (item.title || item.snippet) || '(无标题)'), t)
    main.appendChild(tt)
    var where = String(item && item.where || '')
    var snippet = String(item && item.snippet || '')
    var srcText = where
    if (snippet && snippet !== item.title) srcText += (srcText ? ' · ' : '') + snippet
    if (srcText) main.appendChild(el('span', 'sr-src', srcText))
    row.appendChild(main)

    var sim = el('span', 'sr-sim')
    var sc = item && item.score != null ? Number(item.score) : NaN
    if (isFinite(sc) && sc > 0) {
      sim.appendChild(document.createTextNode('相似度 '))
      sim.appendChild(el('b', '', sc.toFixed(2)))
    } else {
      sim.classList.add('is-blank')
      sim.setAttribute('aria-hidden', 'true')
    }
    row.appendChild(sim)

    var act = resolveGoto(item)
    if (act.disabled) {
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'sr-act sr-act-off'
      btn.disabled = true
      btn.textContent = act.label || '暂不可点'
      if (act.why) btn.title = act.why
      row.appendChild(btn)
    } else {
      var a = el('a', 'sr-act', null, { href: act.page })
      a.setAttribute('data-go-page', act.page)
      if (act.params && Object.keys(act.params).length) a.setAttribute('data-go-params', JSON.stringify(act.params))
      a.appendChild(el('span', '', act.label || '前往'))
      var sw = el('span')
      sw.innerHTML = ARROW_SVG
      if (sw.firstChild) a.appendChild(sw.firstChild)
      row.appendChild(a)
    }
    return row
  }

  function renderBoard(t, groups) {
    if (!board) return
    board.replaceChildren()
    if (!groups.length) {
      if (hasNoSubjects()) {
        board.appendChild(emptyGroup('当前工作区还没挂科目，没有可搜索的数据', '先去挂科目或切换工作区', '搜索'))
      } else {
        board.appendChild(emptyGroup('没有搜到「' + t + '」', '换个说法试试，或让点墨联网搜一次', '搜索'))
      }
      return
    }
    groups.forEach(function (g) {
      var name = String(g && g.name || '结果')
      var items = Array.isArray(g && g.items) ? g.items : []
      if (!items.length) return
      var d = el('details', 'sr-grp')
      d.open = true
      var sum = el('summary', 'sr-gsum')
      var chev = el('span', 'sr-chev ' + groupColor(name), null, { 'aria-hidden': 'true' })
      chev.innerHTML = CHEV_SVG
      sum.appendChild(chev)
      sum.appendChild(el('span', 'sr-gname', name))
      sum.appendChild(el('span', 'sr-gcount', String(items.length)))
      sum.appendChild(el('span', 'sr-gline', null, { 'aria-hidden': 'true' }))
      var rows = el('div', 'sr-rows')
      items.forEach(function (it) { rows.appendChild(makeRow(it, t)) })
      d.append(sum, rows)
      board.appendChild(d)
    })
    if (board.children.length === 0) {
      board.appendChild(emptyGroup('没有搜到「' + t + '」', '换个说法试试，或让点墨联网搜一次', '搜索'))
    }
  }

  function renderFound(groups) {
    if (!foundList) return
    foundList.replaceChildren()
    var stats = (groups || []).map(function (g) {
      return { name: String(g && g.name || '结果'), n: Array.isArray(g && g.items) ? g.items.length : 0 }
    }).filter(function (x) { return x.n > 0 })
    if (!stats.length) {
      var row0 = el('div', 'sr-frow')
      var h0 = el('div', 'sr-fhead')
      h0.appendChild(el('span', '', '还没有搜索结果'))
      h0.appendChild(el('b', '', '0'))
      var b0 = el('div', 'sr-fbar')
      var i0 = document.createElement('i')
      i0.style.width = '0%'
      b0.appendChild(i0)
      row0.append(h0, b0)
      foundList.appendChild(row0)
      return
    }
    var mx = Math.max.apply(null, stats.map(function (s) { return s.n }).concat([1]))
    stats.forEach(function (s) {
      var row = el('div', 'sr-frow')
      var head = el('div', 'sr-fhead')
      head.appendChild(el('span', '', s.name))
      head.appendChild(el('b', '', String(s.n)))
      var bar = el('div', 'sr-fbar')
      var fill = document.createElement('i')
      fill.style.width = Math.max(6, Math.round((s.n / mx) * 100)) + '%'
      bar.appendChild(fill)
      row.append(head, bar)
      foundList.appendChild(row)
    })
  }

  /* ---------- 最近搜索（localStorage['v16.search.recent']，不写后端） ---------- */
  function readRecent() {
    try {
      var v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
      if (!Array.isArray(v)) return []
      return v.filter(function (x) { return x && typeof x.q === 'string' && x.q }).slice(0, 10)
    } catch (e) { return [] }
  }
  function writeRecent(list) {
    try { localStorage.setItem(RECENT_KEY, JSON.stringify((list || []).slice(0, 10))) } catch (e) {}
  }
  function renderRecent(activeQ) {
    if (!rlist) return
    var list = readRecent()
    rlist.replaceChildren()
    if (!list.length) {
      var p = el('p', 'sr-empty', '还没有搜索记录')
      rlist.appendChild(p)
      if (clearBtn) { clearBtn.disabled = true; clearBtn.setAttribute('aria-disabled', 'true') }
      return
    }
    if (clearBtn) { clearBtn.disabled = false; clearBtn.removeAttribute('aria-disabled') }
    list.forEach(function (it) {
      var a = el('a', 'sr-rc' + (activeQ && it.q === activeQ ? ' on' : ''), null, {
        href: 'search.html', 'data-q': String(it.q), 'aria-label': '最近搜过：' + it.q
      })
      var ic = el('span')
      ic.innerHTML = CLOCK_SVG
      if (ic.firstChild) a.appendChild(ic.firstChild)
      a.appendChild(el('span', '', it.q))
      a.appendChild(el('b', '', String(Number(it.n) || 0)))
      rlist.appendChild(a)
    })
  }
  function rememberRecent(t, n) {
    var list = readRecent().filter(function (x) { return x.q !== t })
    list.unshift({ q: t, n: Number(n) || 0 })
    writeRecent(list.slice(0, 10))
    renderRecent(t)
  }

  /* ---------- 各种状态 ---------- */
  function resetToInitial() {
    lastTerm = ''
    lastGroups = []
    activeCat = '全部'
    setHeading('', 0, '输入关键词开始搜索')
    setNote('')
    buildCats([])
    renderFound([])
    if (board) {
      board.replaceChildren()
      board.appendChild(emptyGroup('输入关键词开始搜索', '支持页面、能力、单词、考点、题目、讲次、语义、文件、会话，回车或点「搜索」', '搜索'))
    }
    renderRecent('')
  }

  function renderLoading(t) {
    lastTerm = t
    lastGroups = []
    activeCat = '全部'
    setHeading(t, 0, '正在搜索「' + t + '」…')
    setNote('正在搜索…')
    buildCats([])
    renderFound([])
    if (board) {
      board.replaceChildren()
      board.appendChild(emptyGroup('正在搜索…', '正在查页面、能力、字词、考点、题目、讲次、语义、文件与会话', '搜索'))
    }
  }

  function renderError(t, msg) {
    lastTerm = t
    lastGroups = []
    setHeading(t, 0, '搜索失败')
    setNote('搜索失败', msg)
    buildCats([])
    renderFound([])
    if (board) {
      board.replaceChildren()
      board.appendChild(emptyGroup('搜索失败：' + msg, '改一下关键词再试，或稍后重试', '搜索'))
    }
    toast('搜索失败：' + msg)
  }

  function applyResult(t, data) {
    var groups = Array.isArray(data && data.groups) ? data.groups : []
    var total = 0
    groups.forEach(function (g) { total += Array.isArray(g && g.items) ? g.items.length : 0 })
    lastTerm = t
    lastGroups = groups
    activeCat = '全部'
    renderBoard(t, groups)
    renderFound(groups)
    buildCats(groups)
    setHeading(t, total)
    var errs = data && data.errors && typeof data.errors === 'object' ? Object.keys(data.errors) : []
    var noteParts = []
    if (groups.length) noteParts.push('每类上限约 6–10 条，非全量计数')
    if (hasNoSubjects()) noteParts.push('当前工作区还没挂科目')
    else noteParts.push('本机全库检索（未按工作区过滤）')
    if (errs.length) noteParts.push('部分通道没查成：' + errs.join('、'))
    setNote(noteParts.join(' · '), errs.length ? errs.map(function (k) { return k + '：' + String(data.errors[k]) }).join('；') : '')
    applyCatFilter()
    rememberRecent(t, total)
  }

  /* ---------- 请求：防抖 250ms / 回车立即 ---------- */
  function runSearch(t) {
    t = String(t == null ? '' : t).trim()
    clearDebounce()
    if (!t) {
      seq++
      abortCurrent()
      resetToInitial()
      return
    }
    var s = st()
    if (s && s.guard) return
    abortCurrent()
    var my = ++seq
    var ctrl = new AbortController()
    ac = ctrl
    var ctx = V.screenCtx ? V.screenCtx() : null
    if (ctx && ctx.signal) {
      if (ctx.signal.aborted) return
      ctx.signal.addEventListener('abort', function () { try { ctrl.abort() } catch (e) {} }, { once: true })
    }
    renderLoading(t)
    var api = (ctx && ctx.api) ? ctx.api : V.api
    Promise.resolve(api.tool('search_global', { q: t, semantic: true, limit: 10 }, {
      timeoutMs: 20000, signal: ctrl.signal, dedupe: false
    })).then(function (res) {
      if (my !== seq) return
      ac = null
      if (!res) { renderError(t, '没有返回结果'); return }
      if (!res.ok) {
        if (res.error && res.error.kind === 'aborted') return
        renderError(t, V.ui && V.ui.errorText ? V.ui.errorText(res.error) : ((res.error && res.error.message) || '搜索失败'))
        return
      }
      applyResult(t, res.data || {})
    }, function (err) {
      if (my !== seq) return
      ac = null
      if (err && (err.name === 'AbortError' || err.kind === 'aborted')) return
      console.warn('[v16] search_global', err && err.message ? err.message : err)
      renderError(t, '搜索请求失败')
    })
  }
  function scheduleSearch(t, ms) {
    clearDebounce()
    if (!t) {
      seq++
      abortCurrent()
      resetToInitial()
      return
    }
    debounceTimer = window.setTimeout(function () {
      debounceTimer = 0
      runSearch(t)
    }, ms == null ? 250 : ms)
  }

  q.addEventListener('input', function () {
    keepOneLine()
    scheduleSearch(term(), 250)
  })
  q.addEventListener('paste', function (e) {
    var t = e.clipboardData && e.clipboardData.getData('text/plain')
    if (t == null) return
    e.preventDefault()
    try { document.execCommand('insertText', false, t.replace(/[\r\n]+/g, '')) } catch (err) {}
  })
  q.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault()
      clearDebounce()
      runSearch(term())
    }
  })

  /* ---------- 点击委托 ---------- */
  layer.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null
    if (!t) return

    if (t.closest && t.closest('.sr-x')) {
      e.preventDefault()
      clearDebounce()
      seq++
      abortCurrent()
      setTerm('')
      resetToInitial()
      try { q.focus() } catch (err) {}
      return
    }
    if (t.closest && t.closest('.sr-submit')) {
      e.preventDefault()
      clearDebounce()
      runSearch(term())
      return
    }
    var pill = t.closest('.sr-pill')
    if (pill && layer.contains(pill)) {
      e.preventDefault()
      var labelSpan = pill.querySelector('span')
      var txt = labelSpan ? String(labelSpan.textContent || '').trim() : String(pill.textContent || '').trim()
      if (!txt) return
      setTerm(txt)
      clearDebounce()
      runSearch(txt)
      return
    }
    var cat = t.closest('.sr-cat')
    if (cat && layer.contains(cat)) {
      e.preventDefault()
      activeCat = cat.getAttribute('data-cat') || '全部'
      applyCatFilter()
      var c = $('.sr-h1 b')
      toast('按类别看：' + activeCat + ' · ' + (c ? c.textContent : '0') + ' 条')
      return
    }
    var rc = t.closest('.sr-rc')
    if (rc && layer.contains(rc)) {
      e.preventDefault()
      var rq = rc.getAttribute('data-q') || ''
      if (!rq) return
      setTerm(rq)
      clearDebounce()
      runSearch(rq)
      return
    }
    if (t.closest && t.closest('.sr-clear')) {
      e.preventDefault()
      writeRecent([])
      renderRecent('')
      toast('已清空最近搜索记录')
      return
    }
    var go = t.closest('[data-go-page]')
    if (go && layer.contains(go)) {
      e.preventDefault()
      var page = go.getAttribute('data-go-page') || ''
      if (!page) return
      var params = {}
      try {
        var raw = go.getAttribute('data-go-params') || ''
        if (raw) params = JSON.parse(raw) || {}
      } catch (err) { params = {} }
      V.go(page, params)
    }
  })

  /* ---------- 数据落地：每次挂载/重载重置到首屏（不自动搜） ---------- */
  function onData() {
    clearDebounce()
    seq++
    abortCurrent()
    var s = st()
    if (s && s.guard) return
    resetToInitial()
  }

  layer.addEventListener('v16:data', onData)
  layer.addEventListener('v16:dispose', function cleanup() {
    clearDebounce()
    abortCurrent()
    window.clearTimeout(noteTimer)
    layer.removeEventListener('v16:data', onData)
    layer.removeEventListener('v16:dispose', cleanup)
  })

  /* 初装时先把最近搜索渲染出来（不等 v16:data） */
  renderRecent('')
})()
