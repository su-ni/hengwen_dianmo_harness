/* courses · 课程库（已接真实后端）：筛选 pill 客户端过滤 + 跳转带参数 + 从 B 站链接入库（bili_search → bili_verify → course_add） */
(function () {
  'use strict'

  var V = window.V16Data
  if (!V) return
  var file = window.__v16File || 'courses.html'
  var layer = V.currentLayer(file)
  if (!layer || layer.dataset.v16Courses === '1') return
  layer.dataset.v16Courses = '1'

  function $(s, r) { return (r || layer).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || layer).querySelectorAll(s)) }
  function toast(msg) { try { V.ui.toast(msg) } catch (e) { /* noop */ } }
  function errText(err) { try { return V.ui.errorText(err) } catch (e) { return '操作没成功' } }

  /* ---------- 顶部筛选 pill：纯客户端过滤（数据由 apply 真实渲染） ---------- */
  var pills = $$('.cs-pill')
  var grid = $('.cs-grid')
  var KEYS = { '全部': 'all', '课程': 'courses', '题源': 'src', '本地资料': 'mats' }
  var CLASSES = ['filter-courses', 'filter-src', 'filter-mats']

  function labelOf(pill) {
    var first = pill.childNodes && pill.childNodes[0]
    var text = first && first.nodeType === 3 ? first.textContent : ''
    return (text || pill.textContent || '').replace(/\d+/g, '').trim()
  }

  function applyPill(pill) {
    var key = KEYS[labelOf(pill)] || 'all'
    pills.forEach(function (p) {
      var on = p === pill
      p.classList.toggle('on', on)
      p.setAttribute('aria-pressed', on ? 'true' : 'false')
    })
    if (!grid) return
    CLASSES.forEach(function (c) { grid.classList.remove(c) })
    if (key === 'courses' || key === 'src' || key === 'mats') grid.classList.add('filter-' + key)
  }

  pills.forEach(function (pill) {
    pill.addEventListener('click', function () { applyPill(pill) })
  })

  /* ---------- 点击委托：带参数跳转 / 挂科入口 / 添加入口 ---------- */
  function goLink(a) {
    var target = a.getAttribute('data-v16-go')
    if (!target) return false
    var params = {}
    ;['subject', 'source', 'lesson_id', 'scope'].forEach(function (k) {
      var v = a.getAttribute('data-' + k)
      if (v) params[k] = v
    })
    V.go(target, params)
    return true
  }

  function onLayerClick(e) {
    var t = e.target
    if (!t || !t.closest) return
    var add = t.closest('.cs-add')
    if (add) {
      e.preventDefault()
      e.stopPropagation()
      openAdd()
      return
    }
    var act = t.closest('[data-v16-action]')
    if (act) {
      var what = act.getAttribute('data-v16-action')
      if (what === 'attach') { e.preventDefault(); e.stopPropagation(); V.ws.ensureDialog('attach'); return }
      if (what === 'switch') { e.preventDefault(); e.stopPropagation(); V.ws.ensureDialog('switch'); return }
    }
    var a = t.closest('a[data-v16-go]')
    if (a) {
      if (goLink(a)) { e.preventDefault(); e.stopPropagation() }
    }
  }
  layer.addEventListener('click', onLayerClick)

  /* ---------- 从 B 站链接入库：真实搜索 → 核对 → 入库（PERM_CONFIRM 走确认） ---------- */
  var dlg = null
  function closeDialog() {
    if (!dlg) return
    try { if (typeof dlg.close === 'function' && dlg.open) dlg.close() } catch (e) { /* noop */ }
    try { dlg.remove() } catch (e) { /* noop */ }
    dlg = null
  }

  function mk(tag, cls, text) {
    var n = document.createElement(tag)
    if (cls) n.className = cls
    if (text != null) n.textContent = String(text)
    return n
  }

  function openAdd() {
    if (dlg) { closeDialog() }
    var ctx = V.screenCtx(file)
    var api = ctx && ctx.api ? ctx.api : V.api
    var signal = ctx && ctx.signal ? ctx.signal : undefined

    dlg = document.createElement('dialog')
    dlg.className = 'v16-dialog'
    dlg.setAttribute('data-v16-dialog', 'bili-add')
    dlg.setAttribute('aria-label', '从 B 站链接入库')

    var head = mk('div', 'v16-dialog-head')
    var title = mk('b', 'v16-dialog-title', '从 B 站链接入库')
    var x = mk('button', 'v16-dialog-x', '×')
    x.type = 'button'
    x.setAttribute('aria-label', '关闭')
    x.addEventListener('click', closeDialog)
    head.append(title, x)

    var body = mk('div', 'v16-dialog-body')
    var errBox = mk('div', 'v16-dialog-err')
    var foot = mk('div', 'v16-dialog-foot')

    var form = mk('div', 'v16-dialog-form')
    var kwField = mk('label', 'v16-dialog-field')
    kwField.append(mk('span', 'v16-dialog-label', '搜什么课（例如：专升本 高数）'))
    var kw = document.createElement('input')
    kw.className = 'v16-dialog-input'
    kw.type = 'text'
    kw.placeholder = '关键词或 BV 号'
    kwField.appendChild(kw)

    var subField = mk('label', 'v16-dialog-field')
    subField.append(mk('span', 'v16-dialog-label', '归到哪门科'))
    var sel = document.createElement('select')
    sel.className = 'v16-dialog-input'
    subField.appendChild(sel)

    form.append(kwField, subField)
    body.append(form)

    var resultBox = mk('div', 'v16-dialog-list')
    resultBox.style.marginTop = '10px'
    body.append(resultBox)
    var hint = mk('p', 'v16-dialog-note', '搜到后先核对（分集数 + 总时长），核对通过才能入库；入库只写本机课程库。')
    body.append(hint)

    dlg.append(head, body, errBox, foot)
    document.body.appendChild(dlg)

    function setErr(msg) {
      errBox.textContent = msg || ''
      if (msg) errBox.classList.add('is-on')
      else errBox.classList.remove('is-on')
    }

    /* 科目选项：来自 W1 catalog（真实科目 id） */
    function fillSubjects() {
      var done = false
      var opts = []
      try {
        var base = V.getBase ? V.getBase() : null
        var subs = base && Array.isArray(base.subjects) ? base.subjects : []
        for (var i = 0; i < subs.length; i++) {
          if (subs[i] && subs[i].id) opts.push({ id: String(subs[i].id), name: String(subs[i].name || subs[i].id) })
        }
      } catch (e) { /* noop */ }
      function applyOpts(list) {
        if (done || !list || !list.length) return
        done = true
        sel.replaceChildren()
        list.forEach(function (o) {
          var op = document.createElement('option')
          op.value = o.id
          op.textContent = o.name
          sel.appendChild(op)
        })
      }
      if (opts.length) applyOpts(opts)
      try {
        Promise.resolve(V.ws.options()).then(function (res) {
          if (!res || !res.ok || !res.data) return
          var cat = res.data.catalog || []
          applyOpts(cat.map(function (c) { return { id: String(c.id), name: String(c.name || c.id) } }))
        }).catch(function () { /* noop */ })
      } catch (e) { /* noop */ }
    }
    fillSubjects()

    function searchBtn() {
      var q = (kw.value || '').trim()
      if (!q) { setErr('先输一个关键词'); kw.focus(); return false }
      setErr('')
      resultBox.replaceChildren(mk('div', 'v16-loading', '正在搜 B 站…'))
      foot.replaceChildren()
      api.tool('bili_search', { keyword: q, limit: 12 }, { timeoutMs: 60000, signal: signal }).then(function (res) {
        if (!dlg) return
        if (!res.ok || !res.data) {
          var d = res.data || {}
          setErr(d.reason || d.error || errText(res.error))
          resultBox.replaceChildren()
          return
        }
        var items = Array.isArray(res.data.items) ? res.data.items : []
        var rows = []
        if (!items.length) {
          rows.push(mk('p', 'v16-dialog-msg', '没搜到候选课。'))
        }
        items.forEach(function (it) {
          var row = mk('div', 'v16-dialog-row')
          row.style.flexDirection = 'row'
          row.style.alignItems = 'center'
          row.style.gap = '10px'
          var info = mk('div')
          info.style.flex = '1'
          info.style.minWidth = '0'
          var t = mk('div', 'v16-dialog-row-t', it.title || it.bvid || '')
          var mins = it.secs ? Math.round(Number(it.secs) / 6) / 10 : null
          var m = mk('div', 'v16-dialog-row-m', [it.bvid || '', it.up || '', mins ? mins + ' 分钟' : ''].filter(Boolean).join(' · '))
          info.append(t, m, mk('div', 'v16-dialog-note', '先核对（分集数 + 总时长），再入库到所选科目'))
          var btn = mk('button', 'btn btn-primary', '核一下并入库')
          btn.type = 'button'
          btn.style.flex = 'none'
          btn.addEventListener('click', function () { addCourse(it, btn) })
          row.append(info, btn)
          rows.push(row)
        })
        resultBox.replaceChildren.apply(resultBox, rows)
      })
      return true
    }

    function addCourse(item, btn) {
      var subject = sel.value
      if (!subject) { setErr('还没有可选的科目：先到工作区挂一门科'); return }
      setErr('')
      btn.disabled = true
      var old = btn.textContent
      btn.textContent = '核对中…'
      api.tool('bili_verify', { bvid: item.bvid }, { timeoutMs: 90000, signal: signal }).then(function (v) {
        if (!dlg) return
        var vd = v.data || {}
        if (!v.ok || !vd.ok) {
          setErr(vd.say || vd.reason || errText(v.error) || '核对没通过')
          btn.disabled = false
          btn.textContent = old
          return
        }
        btn.textContent = '入库中…'
        var payload = { bvid: item.bvid, name: item.title || item.bvid, subject: subject }
        api.tool('course_add', payload, { write: true, timeoutMs: 120000, signal: signal }).then(function (res) {
          if (!dlg) return
          if (res.needConfirm) {
            showConfirm(res.error && res.error.message ? res.error.message : '这一步需要确认', payload, btn, old)
            return
          }
          finish(res, item, btn, old)
        })
      })
    }

    function showConfirm(msg, payload, btn, old) {
      setErr('')
      var box = mk('div', 'v16-dialog-confirm')
      box.append(mk('p', 'v16-dialog-msg', msg))
      box.append(mk('p', 'v16-dialog-note', '确认后会把「' + payload.name + '」写进本机课程库（BV ' + payload.bvid + '）。'))
      var acts = mk('div', 'v16-dialog-acts')
      var cancel = mk('button', 'btn btn-sec', '取消')
      cancel.type = 'button'
      var okBtn = mk('button', 'btn btn-primary', '确认入库')
      okBtn.type = 'button'
      cancel.addEventListener('click', function () {
        if (dlg) dlg.querySelector('.v16-dialog-body').replaceChildren(form, resultBox, hint)
        if (btn) { btn.disabled = false; btn.textContent = old }
      })
      okBtn.addEventListener('click', function () {
        okBtn.disabled = true
        cancel.disabled = true
        var ctx = V.screenCtx(file)
        var api = ctx && ctx.api ? ctx.api : V.api
        var signal = ctx && ctx.signal ? ctx.signal : undefined
        api.tool('course_add', payload, { write: true, confirm: true, timeoutMs: 120000, signal: signal }).then(function (res) {
          if (!dlg) return
          finish(res, { bvid: payload.bvid, title: payload.name }, btn, old)
        })
      })
      acts.append(cancel, okBtn)
      box.append(acts)
      body.replaceChildren(box)
    }

    function finish(res, item, btn, old) {
      if (res.ok) {
        toast('已入库：' + (item.title || item.bvid))
        closeDialog()
        try { V.invalidate('base') } catch (e) { /* noop */ }
        try { V.reload(file) } catch (e) { /* noop */ }
        return
      }
      var d = res.data || {}
      setErr(d.reason || d.say || d.error || errText(res.error))
      if (btn) { btn.disabled = false; btn.textContent = old }
    }

    var searchRow = mk('div', 'v16-dialog-acts')
    searchRow.style.justifyContent = 'flex-start'
    searchRow.style.marginTop = '8px'
    var doSearch = mk('button', 'btn btn-primary', '搜索')
    doSearch.type = 'button'
    doSearch.addEventListener('click', searchBtn)
    searchRow.append(doSearch)
    form.append(searchRow)
    kw.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); searchBtn() }
    })

    dlg.addEventListener('cancel', function (e) { e.preventDefault(); closeDialog() })
    dlg.addEventListener('click', function (e) { if (e.target === dlg) closeDialog() })
    try { if (typeof dlg.showModal === 'function') dlg.showModal() } catch (e) { /* noop */ }
    kw.focus()
  }

  function cleanup() {
    layer.removeEventListener('click', onLayerClick)
    closeDialog()
    layer.removeEventListener('v16:dispose', cleanup)
  }
  layer.addEventListener('v16:dispose', cleanup)
})()
