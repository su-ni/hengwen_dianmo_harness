/* practice · 练习（已接真实后端）：范围切换 reload 真实数据、筛选/出题/开始做题/问助手走真实接口，移除三套写死演示数据 */
(function () {
  'use strict'

  var V = window.V16Data
  if (!V) return
  var file = window.__v16File || 'practice.html'
  var layer = V.currentLayer(file)
  if (!layer || layer.dataset.v16Practice === '1') return
  layer.dataset.v16Practice = '1'

  function $(s, r) { return (r || layer).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || layer).querySelectorAll(s)) }
  function toast(msg) { try { V.ui.toast(msg) } catch (e) { /* noop */ } }
  function errText(err) { try { return V.ui.errorText(err) } catch (e) { return '操作没成功' } }
  function state() {
    try { return V.state(file) || layer.__v16State || null } catch (e) { return layer.__v16State || null }
  }
  function ctx() { try { return V.screenCtx(file) } catch (e) { return null } }
  function api() { var c = ctx(); return c && c.api ? c.api : V.api }
  function signal() { var c = ctx(); return c && c.signal ? c.signal : undefined }

  var QUEUE_KEY = 'v16.practice.queue'
  var ICON_CHECK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
  var menuEl = null
  var menuOwner = null

  function saveQueue(q) {
    try { sessionStorage.setItem(QUEUE_KEY, JSON.stringify(q)) } catch (e) { /* noop */ }
  }

  /* ---------- 下拉选择菜单（科目 / 题源 / 分段）：点开列出全部选项，点中才切换 ---------- */
  function onDocPointerDown(e) {
    if (!menuEl) return
    var t = e.target
    if ((t && menuEl.contains(t)) || (menuOwner && t && menuOwner.contains(t))) return
    closeMenu()
  }
  function onWinResize() { closeMenu() }
  function onDocScroll(e) {
    if (!menuEl) return
    var t = e.target
    if (t && t.nodeType === 1 && menuEl.contains(t)) return
    closeMenu()
  }
  function onDocKey(e) {
    if (e.key !== 'Escape' || !menuEl) return
    e.preventDefault()
    closeMenu(true)
  }
  function closeMenu(refocus) {
    if (!menuEl) return
    var owner = menuOwner
    if (menuEl.parentNode) menuEl.parentNode.removeChild(menuEl)
    menuEl = null
    menuOwner = null
    if (owner) {
      owner.setAttribute('aria-expanded', 'false')
      owner.classList.remove('is-open')
      if (refocus && typeof owner.focus === 'function') { try { owner.focus() } catch (e) { /* noop */ } }
    }
    document.removeEventListener('pointerdown', onDocPointerDown, true)
    window.removeEventListener('resize', onWinResize)
    document.removeEventListener('scroll', onDocScroll, true)
    document.removeEventListener('keydown', onDocKey, true)
  }
  function openMenu(btn, items, currentId, onPick, opts) {
    closeMenu()
    if (!items || !items.length) return
    opts = opts || {}
    var menu = document.createElement('div')
    menu.className = 'pr-menu'
    menu.setAttribute('role', 'listbox')
    menu.setAttribute('aria-label', opts.label || '选择')
    if (opts.head) {
      var h = document.createElement('div')
      h.className = 'pr-menu-h'
      h.textContent = opts.head
      menu.appendChild(h)
    }
    items.forEach(function (it) {
      var b = document.createElement('button')
      b.type = 'button'
      var on = String(it.id) === String(currentId)
      b.className = 'pr-menu-i' + (on ? ' on' : '')
      b.setAttribute('role', 'option')
      b.setAttribute('aria-selected', on ? 'true' : 'false')
      var tx = document.createElement('span')
      tx.className = 'pr-menu-tx'
      tx.textContent = it.label || it.name || String(it.id || '')
      b.title = tx.textContent
      b.appendChild(tx)
      var ck = document.createElement('span')
      ck.className = 'pr-menu-ck'
      ck.innerHTML = ICON_CHECK
      b.appendChild(ck)
      b.addEventListener('click', function (ev) {
        ev.preventDefault()
        ev.stopPropagation()
        closeMenu()
        if (onPick) onPick(it)
      })
      menu.appendChild(b)
    })
    /* 挂到 body（fixed 相对视口），避免层内定位偏移/裁切 */
    document.body.appendChild(menu)
    menuEl = menu
    menuOwner = btn
    btn.setAttribute('aria-expanded', 'true')
    btn.classList.add('is-open')
    var rect = btn.getBoundingClientRect()
    var mw = menu.offsetWidth
    var mh = menu.offsetHeight
    var left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - mw - 8))
    var top = rect.bottom + 6
    if (top + mh > window.innerHeight - 8) {
      var up = rect.top - mh - 6
      top = up >= 8 ? up : Math.max(8, window.innerHeight - mh - 8)
    }
    menu.style.left = Math.round(left) + 'px'
    menu.style.top = Math.round(top) + 'px'
    document.addEventListener('pointerdown', onDocPointerDown, true)
    window.addEventListener('resize', onWinResize)
    document.addEventListener('scroll', onDocScroll, true)
    document.addEventListener('keydown', onDocKey, true)
    var first = menu.querySelector('.pr-menu-i.on') || menu.querySelector('.pr-menu-i')
    if (first) { try { first.focus({ preventScroll: true }) } catch (e) { try { first.focus() } catch (e2) { /* noop */ } } }
  }

  function filterKey(btn) {
    var k = btn.getAttribute('data-f')
    if (k) return k
    var kEl = btn.querySelector('.pr-f-k')
    var label = String(kEl ? kEl.textContent : '').trim()
    if (label === '科目') return 'subject'
    if (label === '题型') return 'kind'
    if (label === '题源') return 'source'
    if (label === '分段') return 'part'
    return ''
  }

  function initFilterTags() {
    $$('.pr-filter').forEach(function (btn) {
      if (!btn.getAttribute('data-f')) {
        var key = filterKey(btn)
        if (key) btn.setAttribute('data-f', key)
      }
      if (!btn.hasAttribute('aria-haspopup')) btn.setAttribute('aria-haspopup', 'listbox')
      if (!btn.hasAttribute('aria-expanded')) btn.setAttribute('aria-expanded', 'false')
      btn.setAttribute('data-v16-picker', '1')
    })
  }

  /* 顶部 tab / 筛选：文字超长省略（CSS）并补 title，宽度由 CSS 固定 */
  function refreshTitles() {
    $$('.pr-seg-p').forEach(function (b) {
      b.title = String(b.textContent || '').trim()
    })
    $$('.pr-filter').forEach(function (btn) {
      var kEl = btn.querySelector('.pr-f-k')
      var vEl = btn.querySelector('b')
      var k = String(kEl ? kEl.textContent : '').trim()
      var v = String(vEl ? vEl.textContent : '').trim()
      if (vEl) vEl.title = v
      btn.title = k ? (k + '：' + v) : v
    })
    var titleEl = $('.pr-set-title')
    if (titleEl) titleEl.title = String(titleEl.textContent || '').trim()
    var metaEl = $('.pr-set-meta')
    if (metaEl) metaEl.title = String(metaEl.textContent || '').trim()
  }
  function onDataEvent() { refreshTitles() }

  function reloadWith(patch) {
    var s = state() || {}
    var params = { scope: s.scope, subject: s.subjectId || '', source: s.sourceId || '', part: s.part || '', kind: s.kind || '' }
    if (patch) Object.keys(patch).forEach(function (k) { params[k] = patch[k] })
    V.reload(file, { params: params })
  }

  function subjectList() {
    try {
      var base = V.getBase ? V.getBase() : null
      var subs = base && Array.isArray(base.subjects) ? base.subjects : []
      return subs.map(function (x) { return { id: String(x.id), name: String(x.name || x.id) } })
    } catch (e) { return [] }
  }

  /* ---------- 开始做题 ---------- */
  function startRun(a) {
    var s = state()
    if (!s) return
    if (a.dataset.v16Busy === '1') return
    a.dataset.v16Busy = '1'
    function done() { delete a.dataset.v16Busy }

    if (s.scope === 'lesson') {
      var quiz = s.quiz
      var qs = quiz && Array.isArray(quiz.questions) ? quiz.questions : []
      if (!qs.length || !quiz.source) {
        done()
        toast(qs.length ? '这道题没有题源，暂时做不了' : '这一讲还没有当堂测题：先点「按这一科出 3 题」生成，或到课堂里出一组')
        return
      }
      var title = (s.lessonNo ? '第 ' + s.lessonNo + ' 讲 · ' : '') + (quiz.lesson_title || s.subjectName || '') + ' · 本讲练习'
      saveQueue({
        source: quiz.source,
        subject: s.subjectId,
        lesson_id: s.lessonId,
        title: title,
        source_name: '当堂测',
        items: qs.map(function (q) {
          return { no: q.no, stem: q.stem, opts: q.opts || {}, material: q.material || "", part: q.part, topic: q.topic }
        }),
      })
      V.go('practicerun.html', { source: quiz.source, mode: 'lesson', n: qs.length })
      return
    }

    var src = (s.sources || []).filter(function (x) { return String(x.id) === String(s.sourceId) })[0] || (s.sources || [])[0]
    if (!src) { done(); toast('当前范围还没有可用题源'); return }
    api().tool('make_quiz', {
      source: src.id, part: s.part || undefined, kind: s.kind || undefined, n: 10, offset: 0,
    }, { timeoutMs: 60000, signal: signal() }).then(function (res) {
      done()
      if (!res.ok) {
        if (res.error && res.error.kind === 'aborted') return
        var d0 = res.data || {}
        toast(d0.error || d0.say || errText(res.error))
        return
      }
      var d = res.data || {}
      var list = Array.isArray(d.questions) ? d.questions : []
      if (!list.length) { toast('这个题源里暂时取不到题'); return }
      var title = (s.scope === 'all' ? '全部课程' : (s.subjectName || '课程')) + ' · ' + (src.name || '练习')
      saveQueue({
        source: d.source || src.id,
        subject: src.subject || s.subjectId,
        title: title,
        source_name: src.name || src.id,
        items: list.map(function (q) {
          return { no: q.no, stem: q.stem, opts: q.opts || {}, material: q.material || "", part: q.part || d.part, topic: q.topic }
        }),
      })
      V.go('practicerun.html', { source: d.source || src.id, part: d.part || s.part || '', offset: 0, n: list.length, mode: s.scope })
    })
  }

  /* ---------- 问助手：带当前题上下文去 askpractice ---------- */
  function askRun(a) {
    var s = state()
    if (!s) return
    if (a.dataset.v16Busy === '1') return
    function go(params) { V.go('askpractice.html', params) }
    if (s.scope === 'lesson') {
      var quiz = s.quiz
      var qs = quiz && Array.isArray(quiz.questions) ? quiz.questions : []
      var q = qs.filter(function (x) { return !x.done })[0] || qs[0]
      if (q && quiz.source) {
        go({ source: quiz.source, qno: String(q.no), part: q.part || '', subject: s.subjectId, lesson_id: s.lessonId })
        return
      }
      /* 本讲还没出题也能问：带科目/讲次去问助手，直接问这一讲的知识点/学法，不再用 toast 挡回去 */
      if (s.lessonId || s.subjectId) {
        go({ subject: s.subjectId || '', lesson_id: s.lessonId || '' })
        return
      }
      toast('还没有可问的科目：先到课程库挂一门课')
      return
    }
    var src = (s.sources || []).filter(function (x) { return String(x.id) === String(s.sourceId) })[0] || (s.sources || [])[0]
    if (!src) { toast('当前范围还没有可用题源'); return }
    a.dataset.v16Busy = '1'
    api().tool('make_quiz', { source: src.id, part: s.part || undefined, kind: s.kind || undefined, n: 1, offset: 0 }, { timeoutMs: 60000, signal: signal() }).then(function (res) {
      delete a.dataset.v16Busy
      if (!res.ok) { if (res.error && res.error.kind === 'aborted') return; toast((res.data && (res.data.error || res.data.say)) || errText(res.error)); return }
      var d = res.data || {}
      var q = (d.questions || [])[0]
      if (!q) { toast('这个题源里暂时取不到题'); return }
      go({ source: d.source || src.id, qno: String(q.no), part: q.part || d.part || '', subject: src.subject || s.subjectId })
    })
  }

  /* ---------- 生成练习：按这一科 3 题 / 按弱项 5 题（真实 quiz_gen / make_quiz） ---------- */
  function genRun(btn, which) {
    var s = state()
    if (!s || btn.dataset.v16Busy === '1') return
    btn.dataset.v16Busy = '1'
    btn.disabled = true
    function finish() { delete btn.dataset.v16Busy; btn.disabled = false }
    if (which === 'subject') {
      var subject = s.subjectName || s.subjectId
      if (!subject) { finish(); toast('还没有科目：先去课程库挂科'); return }
      toast('正在按这一科出题（AI 生成 + 盲答复核），稍等…')
      api().tool('quiz_gen', { subject: subject, n: 3, lesson_id: s.lessonId || undefined }, { timeoutMs: 180000, signal: signal() }).then(function (res) {
        finish()
        var d = res.data || {}
        if (!res.ok) { if (res.error && res.error.kind === 'aborted') return; toast(d.say || d.error || errText(res.error)); return }
        var qs = Array.isArray(d.questions) ? d.questions : []
        if (!qs.length) { toast(d.say || '这次没出到可用的题'); return }
        saveQueue({
          source: d.source, subject: d.subject || s.subjectId,
          lesson_id: d.lesson_id || undefined,
          title: '按这一科出的 ' + qs.length + ' 题 · ' + (d.subject_name || subject),
          source_name: 'AI 生成 · ' + (d.subject_name || subject),
          items: qs.map(function (q) { return { no: q.no, stem: q.stem, opts: q.opts || {}, material: q.material || "", part: q.part, topic: q.topic } }),
        })
        toast(d.say || ('出了 ' + qs.length + ' 道题'))
        V.go('practicerun.html', { source: d.source, mode: 'gen', n: qs.length })
      })
      return
    }
    // 按弱项
    var weak = s.weak || {}
    var top = weak.top
    if (!top) {
      finish()
      toast(weak.say || '还没有足够的作答记录（同一块至少答过 2 题才算数），先刷几道')
      return
    }
    var payload = { source: top.source, part: top.part, n: 5, offset: 0 }
    api().tool('make_quiz', payload, { timeoutMs: 60000, signal: signal() }).then(function (res) {
      finish()
      var d = res.data || {}
      if (!res.ok) { if (res.error && res.error.kind === 'aborted') return; toast(d.error || d.say || errText(res.error)); return }
      var list = Array.isArray(d.questions) ? d.questions : []
      if (!list.length) { toast('这个弱项分组里暂时取不到题'); return }
      saveQueue({
        source: d.source || top.source, subject: s.subjectId,
        title: '按弱项出的 ' + list.length + ' 题 · ' + (top.label || top.part || ''),
        source_name: top.label || top.source,
        items: list.map(function (q) { return { no: q.no, stem: q.stem, opts: q.opts || {}, material: q.material || "", part: q.part || d.part, topic: q.topic } }),
      })
      V.go('practicerun.html', { source: d.source || top.source, part: d.part || top.part || '', mode: 'weak', n: list.length })
    })
  }

  /* ---------- 筛选按钮：科目 / 题源 / 分段 都是点开菜单选，不再点一下就误切 ---------- */
  function subjectItems(s) {
    var subs = subjectList()
    var cur = String(s.subjectId || '')
    var hit = false
    for (var i = 0; i < subs.length; i++) if (String(subs[i].id) === cur) hit = true
    if (!hit && (cur || s.subjectName)) subs.unshift({ id: cur, name: String(s.subjectName || cur) })
    return subs.map(function (x) { return { id: String(x.id), label: String(x.name || x.id) } })
  }

  function openFilterMenu(btn, key) {
    var s = state()
    if (!s) return
    if (menuEl && menuOwner === btn) { closeMenu(true); return }
    if (key === 'subject') {
      var subItems = subjectItems(s)
      if (!subItems.length) { toast('还没有可选科目：先去课程库挂科'); return }
      var curSub = String(s.subjectId || '')
      openMenu(btn, subItems, curSub, function (it) {
        if (String(it.id) === curSub) return
        toast('科目：' + it.label)
        reloadWith({ subject: it.id, source: '', part: '', kind: '' })
      }, { label: '选择科目', head: '选择科目 · 共 ' + subItems.length + ' 门' })
      return
    }
    if (key === 'source') {
      var srcList = s.sources || []
      if (!srcList.length) { toast('当前范围还没有可用题源'); return }
      var curSrc = String(s.sourceId || '')
      var srcItems = srcList.map(function (x) { return { id: String(x.id), label: String(x.name || x.id || '') } })
      openMenu(btn, srcItems, curSrc, function (it) {
        if (String(it.id) === curSrc) return
        toast('题源：' + it.label)
        reloadWith({ scope: s.scope === 'lesson' ? 'subject' : s.scope, source: it.id, part: '', kind: '' })
      }, { label: '选择题源', head: '选择题源 · 共 ' + srcItems.length + ' 个' })
      return
    }
    if (key === 'part') {
      if (s.scope === 'lesson') { toast('本讲题目按当堂测来，不分段'); return }
      var cu = (s.sources || []).filter(function (x) { return String(x.id) === String(s.sourceId) })[0] || (s.sources || [])[0]
      if (!cu) { toast('当前范围还没有可用题源'); return }
      if (btn.dataset.v16Busy === '1') return
      btn.dataset.v16Busy = '1'
      btn.classList.add('is-busy')
      btn.setAttribute('aria-busy', 'true')
      api().tool('make_quiz', { source: cu.id, n: 1, offset: 0 }, { timeoutMs: 60000, signal: signal() }).then(function (res) {
        delete btn.dataset.v16Busy
        btn.classList.remove('is-busy')
        btn.removeAttribute('aria-busy')
        if (!res.ok) { if (res.error && res.error.kind === 'aborted') return; toast((res.data && res.data.error) || errText(res.error)); return }
        if (!layer.isConnected) return
        var d = res.data || {}
        var parts = (Array.isArray(d.parts) ? d.parts : []).map(function (p) { return String(p.name || '') }).filter(Boolean)
        if (!parts.length) { toast('这个题源没有分段'); return }
        var partItems = [{ id: '', label: '全部分段' }].concat(parts.map(function (p) { return { id: p, label: p } }))
        openMenu(btn, partItems, String(s.part || ''), function (it) {
          if (String(s.part || '') === String(it.id || '')) return
          toast(it.id ? ('分段：' + it.label + '（共 ' + parts.length + ' 段）') : '分段：全部分段')
          reloadWith({ part: it.id || '' })
        }, { label: '选择分段', head: '选择分段 · 共 ' + parts.length + ' 段' })
      })
      return
    }
    if (key === 'kind') {
      var kindSrc = (s.sources || []).filter(function (x) { return String(x.id) === String(s.sourceId) })[0] || (s.sources || [])[0]
      if (!kindSrc) { toast('当前范围还没有可用题源'); return }
      var kinds = Array.isArray(kindSrc.kinds) ? kindSrc.kinds.map(function (k) {
        return { id: String(k.id || ''), label: String(k.label || k.id || '') }
      }).filter(function (k) { return k.id }) : []
      if (!kinds.length) kinds = [{ id: String(kindSrc.kind || 'choice'), label: String(kindSrc.kind || '题目') }]
      var curKind = String(s.kind || (kinds.length === 1 ? kinds[0].id : ''))
      var kindItems = kinds.length > 1 ? [{ id: '', label: '全部题型' }].concat(kinds) : kinds
      openMenu(btn, kindItems, curKind, function (it) {
        var next = String(it.id || '')
        if (next === curKind) return
        toast('题型：' + it.label)
        reloadWith({ kind: next })
      }, { label: '选择题型', head: '选择题型 · 共 ' + kinds.length + ' 种' })
      return
    }
    toast('筛选：' + (btn.title || ''))
  }

  function onFilterClick(btn, idx) {
    var key = filterKey(btn)
    openFilterMenu(btn, key)
    void idx
  }

  function onLayerClick(e) {
    var t = e.target
    if (!t || !t.closest) return

    var seg = t.closest('.pr-seg-p')
    if (seg) {
      var idx = $$('.pr-seg-p').indexOf(seg)
      var sc = idx === 1 ? 'subject' : (idx === 2 ? 'all' : 'lesson')
      var st = state()
      if (st && st.scope === sc) { e.preventDefault(); return }
      e.preventDefault()
      reloadWith({ scope: sc, part: '', kind: sc === 'lesson' ? '' : (st && st.kind) || '' })
      return
    }
    var filter = t.closest('.pr-filter')
    if (filter) {
      e.preventDefault()
      onFilterClick(filter, $$('.pr-filter').indexOf(filter))
      return
    }
    var goA = t.closest('.pr-go[data-v16-start]')
    if (goA) {
      e.preventDefault()
      e.stopPropagation()
      startRun(goA)
      return
    }
    var askA = t.closest('.pr-ask[data-v16-ask]')
    if (askA) {
      e.preventDefault()
      e.stopPropagation()
      askRun(askA)
      return
    }
    var genB = t.closest('.pr-gen-b')
    if (genB) {
      e.preventDefault()
      e.stopPropagation()
      genRun(genB, genB === $$('.pr-gen-b')[0] ? 'subject' : 'weak')
      return
    }
    var why = t.closest('.pr-why')
    if (why) {
      e.preventDefault()
      if (why.hasAttribute('data-v16-nav')) return
      var on = why.classList.toggle('on')
      why.setAttribute('aria-pressed', on ? 'true' : 'false')
      return
    }
    var wrow = t.closest('a.pr-wrow')
    if (wrow) {
      if (wrow.getAttribute('data-v16-disabled') === '1') { e.preventDefault(); e.stopPropagation(); toast('还没有错题记录'); return }
      if (wrow.getAttribute('data-v16-go') === 'explain.html') {
        var params = {}
        ;['subject', 'source', 'ref', 'chosen', 'lesson_id'].forEach(function (k) {
          var v = wrow.getAttribute('data-' + k)
          if (v) params[k] = v
        })
        e.preventDefault()
        e.stopPropagation()
        V.go('explain.html', params)
      }
      return
    }
    var gA = t.closest('a[data-v16-go]')
    if (gA) {
      if (gA.getAttribute('data-v16-disabled') === '1') { e.preventDefault(); e.stopPropagation(); return }
      var gp = {}
      ;['subject', 'source', 'ref', 'chosen', 'lesson_id', 'scope'].forEach(function (k) {
        var v = gA.getAttribute('data-' + k)
        if (v) gp[k] = v
      })
      e.preventDefault()
      e.stopPropagation()
      V.go(gA.getAttribute('data-v16-go'), gp)
    }
  }

  function onLayerKey(e) {
    if (e.key === 'Escape' && menuEl) {
      e.preventDefault()
      closeMenu(true)
      return
    }
    if (e.key !== 'Enter' && e.key !== ' ') return
    var t = e.target
    if (!t || !t.closest) return
    if (t.closest('a, button')) return
    var why = t.closest('.pr-why')
    if (why) {
      e.preventDefault()
      var on = why.classList.toggle('on')
      why.setAttribute('aria-pressed', on ? 'true' : 'false')
    }
  }

  initFilterTags()
  refreshTitles()
  layer.addEventListener('click', onLayerClick)
  layer.addEventListener('keydown', onLayerKey)
  layer.addEventListener('v16:data', onDataEvent)
  layer.addEventListener('v16:ready', onDataEvent)

  function cleanup() {
    closeMenu()
    layer.removeEventListener('click', onLayerClick)
    layer.removeEventListener('keydown', onLayerKey)
    layer.removeEventListener('v16:data', onDataEvent)
    layer.removeEventListener('v16:ready', onDataEvent)
    layer.removeEventListener('v16:dispose', cleanup)
  }
  layer.addEventListener('v16:dispose', cleanup)
})()
