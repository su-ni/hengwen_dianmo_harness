/* notes · 这一门课笔记：真实 lesson_notes / list_lessons / get_current_lesson，按章归位（含 0 条章节） */
(function () {
  'use strict'
  var FILE = 'notes.html'
  if (String(window.__v16File || '').toLowerCase() !== FILE) return

  var V = window.V16Data
  var layer = V && V.currentLayer ? V.currentLayer(FILE) : null
  if (!layer) return
  var root = layer.querySelector('main.page, .mv-full-page') || layer

  function $(s, r) { return (r || root).querySelector(s) }
  function el(tag, cls, text) {
    var n = document.createElement(tag)
    if (cls) n.className = cls
    if (text !== undefined && text !== null) n.textContent = String(text)
    return n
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
  function weekdayCN(d) { return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()] || '' }
  function parseTs(ts) {
    var s = String(ts || '')
    var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})/)
    if (m) return { key: m[1] + '-' + pad2(Number(m[2])) + '-' + pad2(Number(m[3])), hm: pad2(Number(m[4])) + ':' + m[5] }
    return { key: s.slice(0, 10), hm: s.slice(5, 16) }
  }

  var SHORT = { math: '高等数学', english: '英语', cs: '计算机基础', politics: '政治', clang: 'C语言', c: 'C语言' }
  function shortName(id, full) { return SHORT[id] || full || id || '' }

  function ns(tag) { return document.createElementNS('http://www.w3.org/2000/svg', tag) }
  function arrowSvg(cls) {
    var s = ns('svg')
    s.setAttribute('class', cls)
    s.setAttribute('viewBox', '0 0 24 24')
    s.setAttribute('fill', 'none')
    s.setAttribute('stroke', 'currentColor')
    s.setAttribute('stroke-width', '2.2')
    s.setAttribute('stroke-linecap', 'round')
    s.setAttribute('stroke-linejoin', 'round')
    s.setAttribute('aria-hidden', 'true')
    var p = ns('path')
    p.setAttribute('d', 'M5 12h14M13 6l6 6-6 6')
    s.appendChild(p)
    return s
  }
  function playSvg() {
    var s = ns('svg')
    s.setAttribute('viewBox', '0 0 8 9')
    s.setAttribute('aria-hidden', 'true')
    var p = ns('path')
    p.setAttribute('d', 'M1 1v7l6-3.5z')
    p.setAttribute('fill', 'currentColor')
    s.appendChild(p)
    return s
  }

  function fakeCtx() { return { file: FILE, layer: layer, root: root } }
  function clearEmptyNodes() { Array.prototype.slice.call(root.querySelectorAll('.v16-empty, [data-v16-empty]')).forEach(function (n) { n.remove() }) }
  function hideChrome(hide) {
    var bar = $('.nd-bar'), board = $('.nd-board')
    if (bar) bar.style.display = hide ? 'none' : ''
    if (board) board.style.display = hide ? 'none' : ''
  }
  function showEmptyNode(kind, title, text, actions) {
    clearEmptyNodes()
    var node = el('div', 'v16-empty ' + (kind === 'error' ? 'v16-empty-error' : 'v16-empty-ws'))
    var inner = el('div', 'v16-empty-in')
    inner.appendChild(el('div', 'v16-empty-title', title))
    if (text) inner.appendChild(el('p', 'v16-empty-text', text))
    if (actions && actions.length) {
      var acts = el('div', 'v16-empty-acts')
      actions.forEach(function (a) {
        var b = el('button', 'btn ' + (a.primary ? 'btn-primary' : 'btn-sec'), a.label)
        b.type = 'button'
        b.addEventListener('click', function (e) { e.preventDefault(); a.onClick() })
        acts.appendChild(b)
      })
      inner.appendChild(acts)
    }
    node.appendChild(inner)
    var head = $('.page-head')
    if (head && head.parentNode === root) root.insertBefore(node, head.nextSibling)
    else root.appendChild(node)
    layer.dataset.v16Empty = '1'
  }
  function showErrorNode(err) {
    showEmptyNode('error', '加载失败', errText(err), [{ label: '重试', primary: true, onClick: function () { boot() } }])
  }

  var state = {
    subject: '',
    subjectName: '',
    items: [],
    chapters: [],
    lessonsTotal: 0,
    current: null,
    seq: 0,
  }

  function readParams() {
    try {
      var raw = sessionStorage.getItem('v16.params.' + FILE)
      if (!raw) return {}
      sessionStorage.removeItem('v16.params.' + FILE)
      var obj = JSON.parse(raw)
      return obj && typeof obj === 'object' ? obj : {}
    } catch (e) { return {} }
  }

  function splitChapter(ch) {
    var raw = String(ch || '未分组')
    var last = raw.split('/').pop().trim() || raw
    var m = last.match(/^第\s*([0-9一二三四五六七八九十百零两]+)\s*章\s*(.*)$/)
    if (m) return { k: '第 ' + m[1] + ' 章', t: m[2] || last }
    return { k: '章节', t: last }
  }

  function noteMap() {
    var by = {}
    state.items.forEach(function (it) {
      var c = it.chapter || '未分组'
      if (!by[c]) by[c] = []
      by[c].push(it)
    })
    return by
  }

  function buildNote(it) {
    var a = el('a', 'nd-note')
    a.setAttribute('href', 'classroom.html')
    a.setAttribute('data-note-id', it.id == null ? '' : String(it.id))
    a.setAttribute('data-lesson-id', it.lesson_id || '')
    var meta = el('div', 'nd-note-meta')
    var dot = el('i', 'nd-dot')
    dot.setAttribute('aria-hidden', 'true')
    meta.appendChild(dot)
    meta.appendChild(el('span', 'nd-note-lect', it.lesson_title || it.lesson_id || '未命名讲次'))
    var pos = el('span', 'nd-pos')
    pos.appendChild(playSvg())
    pos.appendChild(document.createTextNode(fmtDuration(it.pos_sec || 0)))
    meta.appendChild(pos)
    var p = parseTs(it.updated_ts)
    meta.appendChild(el('span', 'nd-when', p.hm || String(it.updated_ts || '').slice(5, 16)))
    meta.appendChild(arrowSvg('nd-go'))
    a.appendChild(meta)
    a.appendChild(el('div', 'nd-note-body', it.text || ''))
    return a
  }

  function buildZeroCard(ch, idx) {
    var parts = splitChapter(ch)
    var card = el('article', 'nd-off')
    card.setAttribute('aria-label', parts.k + ' ' + parts.t)
    card.setAttribute('role', 'button')
    card.setAttribute('tabindex', '0')
    card.setAttribute('data-chapter', ch)
    card.appendChild(el('span', 'nd-ch-no', pad2(idx + 1)))
    var tx = el('div', 'nd-ch-tx')
    tx.appendChild(el('span', 'nd-ch-k', parts.k))
    tx.appendChild(el('h2', 'nd-ch-t', parts.t))
    card.appendChild(tx)
    card.appendChild(el('span', 'nd-ch-n', '0 条'))
    return card
  }

  function buildChapter(ch, idx, notes) {
    var parts = splitChapter(ch)
    var sec = el('section', 'nd-chap')
    sec.setAttribute('aria-label', parts.k + ' ' + parts.t)
    sec.setAttribute('data-chapter', ch)
    var head = el('div', 'nd-chap-head')
    head.appendChild(el('span', 'nd-ch-no', pad2(idx + 1)))
    var tx = el('div', 'nd-ch-tx')
    tx.appendChild(el('span', 'nd-ch-k', parts.k))
    tx.appendChild(el('h2', 'nd-ch-t', parts.t))
    var ul = el('i', 'nd-uline')
    ul.setAttribute('aria-hidden', 'true')
    tx.appendChild(ul)
    head.appendChild(tx)
    head.appendChild(el('span', 'nd-ch-n', notes.length + ' 条'))
    var first = notes[0] || {}
    if (first.lesson_id) {
      var lec = el('a', 'nd-lec')
      lec.setAttribute('href', 'classroom.html')
      lec.setAttribute('data-lesson-id', first.lesson_id)
      lec.appendChild(el('span', null, first.lesson_title || first.lesson_id))
      lec.appendChild(arrowSvg('ico'))
      head.appendChild(lec)
    }
    sec.appendChild(head)
    var list = el('div', 'nd-notes')
    notes.forEach(function (it) { list.appendChild(buildNote(it)) })
    sec.appendChild(list)
    return sec
  }

  function render() {
    var board = $('.nd-board')
    if (!board) return
    var map = noteMap()
    board.innerHTML = ''
    if (state.items.length === 0) {
      board.appendChild(el('p', 'nd-empty', '这一门课还没记过笔记，去课堂学一讲记一条。'))
    }
    var zeroBuf = []
    function flushZero() {
      if (!zeroBuf.length) return
      var row = el('div', 'nd-offrow')
      zeroBuf.forEach(function (z) { row.appendChild(buildZeroCard(z.ch, z.idx)) })
      board.appendChild(row)
      zeroBuf = []
    }
    state.chapters.forEach(function (c, idx) {
      var ch = c.chapter || '未分组'
      var notes = map[ch] || []
      if (!notes.length) { zeroBuf.push({ ch: ch, idx: idx }); return }
      if (zeroBuf.length === 2) flushZero()
      else if (zeroBuf.length) {
        /* 避免三个以上零章挤进同一行：先落一行再开新行 */
        flushZero()
      }
      board.appendChild(buildChapter(ch, idx, notes))
    })
    flushZero()
  }

  function headerMeta() {
    var name = shortName(state.subject, state.subjectName)
    var crumb = $('.page-head .crumb b')
    if (crumb) crumb.textContent = name
    var subjName = $('.nd-subj-name')
    if (subjName) subjName.textContent = name
    var subjN = $('.nd-subj-n')
    if (subjN) subjN.textContent = state.items.length + ' 条 · 按章归位'
    var meta = $('.ph-meta')
    if (meta) {
      var now = new Date()
      var ds = dateKeyOf(now) + ' ' + weekdayCN(now)
      var bits = [ds, (state.lessonsTotal || 0) + ' 讲']
      var cur = state.current && state.current.lesson
      if (cur) {
        var pos = Number(state.current.pos_sec) || 0
        bits.push((cur.title || cur.id) + (pos > 0 ? ' · 已看到 ' + fmtDuration(pos) : ' · 还没开始看'))
      } else {
        bits.push('还没开始学')
      }
      meta.textContent = bits.join(' · ')
    }
    boardAria()
  }
  function boardAria() {
    var board = $('.nd-board')
    if (board) board.setAttribute('aria-label', shortName(state.subject, state.subjectName) + '的笔记，按章归位')
  }

  /* ---------- 事件 ---------- */
  var boardEl = $('.nd-board')
  if (boardEl) {
    boardEl.addEventListener('click', function (e) {
      var off = e.target && e.target.closest ? e.target.closest('.nd-off') : null
      if (off) {
        var offs = Array.prototype.slice.call(boardEl.querySelectorAll('.nd-off'))
        offs.forEach(function (o) { o.classList.toggle('is-on', o === off) })
        toast((off.getAttribute('aria-label') || '本章') + ' · 还没有笔记')
        return
      }
      var lec = e.target && e.target.closest ? e.target.closest('.nd-lec') : null
      if (lec) {
        var lid = lec.getAttribute('data-lesson-id')
        if (lid && V && V.go) { e.preventDefault(); V.go('classroom.html', { lesson_id: lid }) }
        return
      }
      var note = e.target && e.target.closest ? e.target.closest('.nd-note') : null
      if (note) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
        var nlid = note.getAttribute('data-lesson-id')
        if (nlid && V && V.go) { e.preventDefault(); V.go('classroom.html', { lesson_id: nlid }) }
      }
    })
    boardEl.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return
      var off = e.target && e.target.closest ? e.target.closest('.nd-off') : null
      if (!off) return
      e.preventDefault()
      off.click()
    })
  }

  var segs = Array.prototype.slice.call(document.querySelectorAll('.nd-seg'))
  segs.forEach(function (seg) {
    seg.addEventListener('click', function (e) {
      var href = (seg.getAttribute('href') || '').split('#')[0]
      if (href !== FILE) return
      e.preventDefault()
      segs.forEach(function (s) {
        var on = s === seg
        s.classList.toggle('on', on)
        if (on) s.setAttribute('aria-current', 'page')
        else s.removeAttribute('aria-current')
      })
      loadData(true)
    })
  })

  var refreshBtn = $('.nd-refresh')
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
  /* ---------- 新建本讲笔记（真实 save_note，带当前 lesson_id / pos_sec） ---------- */
  var noteDlg = null
  function closeNoteEditor() {
    if (!noteDlg) return
    try { if (typeof noteDlg.close === 'function' && noteDlg.open) noteDlg.close() } catch (e) { /* noop */ }
    try { if (noteDlg.parentNode) noteDlg.parentNode.removeChild(noteDlg) } catch (e) { /* noop */ }
    noteDlg = null
  }
  function openNoteEditor() {
    var cur = state.current || null
    var les = cur && cur.lesson
    if (!les || !les.id) {
      toast('还没有当前讲次：先去课堂打开一讲再记笔记')
      if (V && V.go) V.go('classroom.html', state.subject ? { subject: state.subject } : undefined)
      return
    }
    closeNoteEditor()
    var pos = Math.round(Number(cur.pos_sec || 0))
    var dlg = document.createElement('dialog')
    dlg.className = 'v16-dialog'
    dlg.setAttribute('aria-label', '新建本讲笔记')
    var head = el('div', 'v16-dialog-head')
    head.appendChild(el('b', 'v16-dialog-title', '新建本讲笔记'))
    var x = el('button', 'v16-dialog-x', '×')
    x.type = 'button'; x.setAttribute('aria-label', '关闭')
    x.addEventListener('click', closeNoteEditor)
    head.appendChild(x)
    var body = el('div', 'v16-dialog-body')
    var form = el('div', 'v16-dialog-form')
    var field = el('label', 'v16-dialog-field')
    field.appendChild(el('span', 'v16-dialog-label', '笔记内容（挂在「' + String(les.title || les.id) + '」· ' + fmtDuration(pos) + '）'))
    var ta = document.createElement('textarea')
    ta.className = 'v16-dialog-input'
    ta.rows = 7
    ta.style.height = 'auto'
    ta.style.minHeight = '150px'
    ta.style.padding = '9px 10px'
    ta.style.resize = 'vertical'
    ta.setAttribute('placeholder', '写下这一讲的重点、疑问或老师强调的地方…')
    ta.setAttribute('aria-label', '笔记内容')
    field.appendChild(ta)
    form.appendChild(field)
    form.appendChild(el('p', 'v16-dialog-note', '保存后写进本机笔记库；当前科目：' + shortName(state.subject, state.subjectName) + '。'))
    body.appendChild(form)
    var err = el('div', 'v16-dialog-err')
    function setErr(msg) {
      err.textContent = msg || ''
      if (msg) err.classList.add('is-on')
      else err.classList.remove('is-on')
    }
    var foot = el('div', 'v16-dialog-foot')
    var cancel = el('button', 'btn btn-sec', '取消')
    cancel.type = 'button'; cancel.addEventListener('click', closeNoteEditor)
    var save = el('button', 'btn btn-primary', '保存笔记')
    save.type = 'button'
    save.addEventListener('click', function () {
      var text = String(ta.value || '').trim()
      if (!text) { setErr('先写点笔记内容'); ta.focus(); return }
      if (save.disabled) return
      save.disabled = true
      save.textContent = '保存中…'
      setErr('')
      V.api.tool('save_note', {
        lesson_id: les.id, subject: state.subject, text: text,
        pos_sec: pos, action: 'create',
      }, { write: true, timeoutMs: 15000 }).then(function (res) {
        save.disabled = false
        save.textContent = '保存笔记'
        if (!res || !res.ok) {
          setErr((res && res.data && (res.data.error || res.data.say)) || errText(res && res.error) || '保存失败')
          return
        }
        var d = res.data || {}
        closeNoteEditor()
        toast(d.say || '笔记已保存')
        loadData(false)
      }).catch(function (e2) {
        save.disabled = false
        save.textContent = '保存笔记'
        setErr('保存失败：' + String((e2 && e2.message) || e2 || ''))
      })
    })
    foot.append(cancel, save)
    dlg.append(head, body, err, foot)
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); closeNoteEditor() })
    noteDlg = dlg
    document.body.appendChild(dlg)
    var shown = false
    try { if (typeof dlg.showModal === 'function') { dlg.showModal(); shown = true } } catch (e) { shown = false }
    if (!shown) dlg.setAttribute('open', '')
    try { ta.focus() } catch (e) { /* noop */ }
  }

  var addBtn = $('.nd-addnote')
  if (addBtn) {
    addBtn.addEventListener('click', function (e) {
      e.preventDefault()
      openNoteEditor()
    })
  }

  /* ---------- 数据 ---------- */
  function loadData(manual) {
    var my = ++state.seq
    var sub = state.subject
    var calls = [
      V.api.tool('lesson_notes', { subject: sub, limit: 300 }, { timeoutMs: 15000 }),
      V.api.tool('list_lessons', { subject: sub }, { timeoutMs: 15000 }),
      V.api.tool('get_current_lesson', { subject: sub }, { timeoutMs: 15000 }),
    ]
    return Promise.all(calls).then(function (rs) {
      if (my !== state.seq || !layer.isConnected) return
      var ln = rs[0], ls = rs[1], cl = rs[2]
      if (!ln || !ln.ok) {
        var err = (ln && ln.error) || { kind: 'network', message: '笔记没取到' }
        if (manual && state.items.length) { toast('刷新失败：' + errText(err)); return }
        hideChrome(true)
        showErrorNode(err)
        layer.dataset.v16Ready = 'error'
        toast('加载笔记失败：' + errText(err))
        return
      }
      var d = ln.data || {}
      state.items = Array.isArray(d.items) ? d.items.slice() : []
      state.chapters = Array.isArray(d.chapters) ? d.chapters.slice() : []
      if (ls && ls.ok && ls.data) {
        state.lessonsTotal = Number(ls.data.lessons_total) || 0
        if (!state.subjectName) state.subjectName = ls.data.name || ''
      }
      if (cl && cl.ok && cl.data) state.current = cl.data
      else state.current = null
      /* 没有章节骨架时，至少把有笔记的章节列出来 */
      if (!state.chapters.length && state.items.length) {
        var seen = {}
        state.items.forEach(function (it) {
          var c = it.chapter || '未分组'
          if (seen[c]) return
          seen[c] = 1
          state.chapters.push({ subject: state.subject, chapter: c, n: 0 })
        })
      }
      clearEmptyNodes()
      hideChrome(false)
      headerMeta()
      render()
      var empty = state.items.length === 0
      layer.dataset.v16Ready = empty ? 'empty' : 'ok'
      if (empty) layer.dataset.v16Empty = '1'
      else delete layer.dataset.v16Empty
      try {
        layer.dispatchEvent(new CustomEvent('v16:data', { detail: { state: { subject: state.subject, items: state.items, chapters: state.chapters, total: state.items.length }, status: empty ? 'empty' : 'ok' } }))
        layer.dispatchEvent(new CustomEvent('v16:ready', { detail: { file: FILE, status: empty ? 'empty' : 'ok' } }))
      } catch (e) { /* noop */ }
      if (manual) toast('已刷新笔记 · ' + shortName(state.subject, state.subjectName) + ' ' + state.items.length + ' 条')
    })
  }

  function boot() {
    if (!V) return
    clearEmptyNodes()
    hideChrome(false)
    delete layer.dataset.v16Ready
    var meta = $('.ph-meta')
    if (meta) meta.textContent = '加载中…'
    var sn = $('.nd-subj-name'); if (sn) sn.textContent = '…'
    var snn = $('.nd-subj-n'); if (snn) snn.textContent = '加载中…'
    var board = $('.nd-board')
    if (board) { board.innerHTML = ''; board.appendChild(el('div', 'v16-loading', '加载中…')) }
    var params = readParams()
    var p = V.ready && V.ready.then ? V.ready : Promise.resolve(V.getBase ? V.getBase() : null)
    p.then(function () {
      if (!layer.isConnected) return
      var base = V.getBase ? V.getBase() : null
      var err = V.baseError || null
      if (!base) {
        hideChrome(true)
        if (board) board.innerHTML = ''
        showErrorNode(err || { kind: 'network', message: '连不上本机服务' })
        layer.dataset.v16Ready = 'error'
        return
      }
      var ws = V.ws && V.ws.current ? V.ws.current() : null
      if (!ws) {
        hideChrome(true)
        if (board) board.innerHTML = ''
        clearEmptyNodes()
        if (V.ui && V.ui.workspaceEmpty) V.ui.workspaceEmpty(fakeCtx(), '还没有工作区')
        else showEmptyNode('ws', '还没有工作区', '先新建一个工作区，再挂上科目开始学习。')
        layer.dataset.v16Ready = 'empty'
        return
      }
      var subIds = Array.isArray(ws.subject_ids) ? ws.subject_ids : []
      if (!subIds.length && !params.subject) {
        hideChrome(true)
        if (board) board.innerHTML = ''
        showEmptyNode('ws', '这个工作区还没挂科目', '挂一门课后，这一门课的笔记才会出现在这里。', [
          { label: '挂科目', primary: true, onClick: function () { if (V.ws && V.ws.ensureDialog) V.ws.ensureDialog('attach') } },
          { label: '切换工作区', onClick: function () { if (V.ws && V.ws.ensureDialog) V.ws.ensureDialog('switch') } },
        ])
        layer.dataset.v16Ready = 'empty'
        return
      }
      var baseSubs = Array.isArray(base.subjects) ? base.subjects : []
      function applySubject(sid) {
        if (!layer.isConnected) return
        state.subject = sid || subIds[0] || ''
        state.subjectName = ''
        for (var bi = 0; bi < baseSubs.length; bi++) {
          if (baseSubs[bi] && baseSubs[bi].id === state.subject) { state.subjectName = baseSubs[bi].name || ''; break }
        }
        loadData(false)
      }
      if (params.subject) { applySubject(params.subject); return }
      /* 没带科目参数时跟课堂当前讲次走，不能默认取 workspace_subjects[0]——
         否则从政治课堂点「笔记」会误开计算机基础的笔记。 */
      V.api.tool('get_current_lesson', {}, { timeoutMs: 15000 }).then(function (r) {
        if (!layer.isConnected) return
        var curSid = r && r.ok && r.data && r.data.subject ? String(r.data.subject.id || '') : ''
        applySubject(curSid && subIds.indexOf(curSid) >= 0 ? curSid : subIds[0])
      }).catch(function () {
        applySubject(subIds[0])
      })
    }).catch(function () { /* ready 永不 reject */ })
  }


  /* 工作区切换 / 挂科目后重跑本屏（未迁移屏不走 ScreenDef.reload，这里自己接一棒） */
  var __offWs = (V && V.events && typeof V.events.on === 'function')
    ? V.events.on('ws-changed', function () { if (layer && layer.isConnected && !layer.__v16BridgeStarted) boot() })
    : null
  layer.addEventListener('v16:dispose', function () {
    closeNoteEditor()
    if (__offWs) { try { __offWs() } catch (e) { /* noop */ } __offWs = null }
  })

  /* 已迁正 ScreenDef（implemented:true）：重挂/重试/工作区切换由底座调这里重跑入口 */
  layer.__v16IntBoot = boot
  boot()
})();
