/* askpractice · 练习提问抽屉（已接真实后端）：标错因 → tag_error、错题列表 → list_errors、追问 → V16Data.agent 流式；移除全部本地演示假数据 */
(function () {
  'use strict'

  var V = window.V16Data
  if (!V) return
  var file = window.__v16File || 'askpractice.html'
  var layer = V.currentLayer(file)
  if (!layer || layer.dataset.v16Int === 'askpractice') return
  layer.dataset.v16Int = 'askpractice'

  function $(s, r) { return (r || layer).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || layer).querySelectorAll(s)) }
  function toast(msg) { try { V.ui.toast(msg) } catch (e) { /* noop */ } }
  function errText(err) { try { return V.ui.errorText(err) } catch (e) { return '操作没成功' } }
  function state() {
    try { return V.state(file) || layer.__v16State || null } catch (e) { return layer.__v16State || null }
  }
  function api() {
    try { var c = V.screenCtx(file); return c && c.api ? c.api : V.api } catch (e) { return V.api }
  }
  function signal() {
    try { var c = V.screenCtx(file); return c && c.signal ? c.signal : undefined } catch (e) { return undefined }
  }

  /* ---------- 轻浮层（错因菜单 / 错题列表） ---------- */
  var openPop = null
  var popAnchor = null
  function closePop() {
    if (openPop && openPop.parentNode) openPop.parentNode.removeChild(openPop)
    openPop = null
    if (popAnchor) {
      popAnchor.classList.remove('v16-open')
      popAnchor.setAttribute('aria-expanded', 'false')
      popAnchor = null
    }
  }
  function showPop(anchor, parent, cls) {
    if (!anchor || !parent) return null
    closePop()
    var pop = document.createElement('div')
    pop.className = 'v16-pop ' + cls
    parent.appendChild(pop)
    openPop = pop
    popAnchor = anchor
    anchor.classList.add('v16-open')
    anchor.setAttribute('aria-expanded', 'true')
    return pop
  }
  function onDocClick(e) {
    if (!layer.isConnected) { document.removeEventListener('click', onDocClick, true); return }
    if (!openPop) return
    var t = e.target
    if (openPop.contains(t)) return
    if (t && t.closest && t.closest('.v16-open')) return
    closePop()
  }
  function onDocKey(e) {
    if (!layer.isConnected) { document.removeEventListener('keydown', onDocKey, true); return }
    if (e.key === 'Escape') closePop()
  }
  document.addEventListener('click', onDocClick, true)
  document.addEventListener('keydown', onDocKey, true)

  /* ---------- 标个错因：真实 tag_error（五类与练习页一致） ---------- */
  var TAGS = ['算错', '没记住', '看错题干', '语法不熟', '单词不认识']
  function openWhy(btn) {
    var s = state()
    if (!s || s.empty || !s.ctx || !s.ctx.qno) { toast('先从练习里选一道题'); return }
    if (openPop && openPop.getAttribute('data-for') === 'why') { closePop(); return }
    var head = document.createElement('div')
    head.className = 'v16-pop-h'
    head.textContent = '选择错因'
    var pop = showPop(btn, btn.parentNode, 'v16-why-pop')
    if (!pop) return
    pop.setAttribute('data-for', 'why')
    pop.appendChild(head)
    var curTag = s.tag || ''
    TAGS.forEach(function (w) {
      var it = document.createElement('button')
      it.type = 'button'
      it.className = 'v16-pop-item' + (w === curTag ? ' on' : '')
      it.textContent = w
      it.addEventListener('click', function () { applyWhy(w, btn) })
      pop.appendChild(it)
    })
    pop.style.left = Math.max(0, (btn.offsetLeft || 0) - 24) + 'px'
  }
  function applyWhy(tag, btn) {
    var s = state()
    if (!s || !s.ctx || !s.ctx.qno) return
    var source = s.ctx.source || (s.doc && s.doc.source) || ''
    var q = (s.quiz && s.quiz.questions ? s.quiz.questions : []).filter(function (x) { return String(x.no) === String(s.ctx.qno) })[0]
    var part = (q && q.part) || s.ctx.part || ''
    var qnoNum = Number(s.ctx.qno)
    var payload = { qno: Number.isFinite(qnoNum) ? qnoNum : s.ctx.qno, part: part, tag: tag }
    if (source) payload.source = source
    closePop()
    if (btn) btn.disabled = true
    api().tool('tag_error', payload, { write: true, signal: signal() }).then(function (res) {
      if (btn) btn.disabled = false
      if (!res.ok) { if (res.error && res.error.kind === 'aborted') return; toast((res.data && res.data.error) || errText(res.error)); return }
      var d = res.data || {}
      s.tag = tag
      if (btn) { btn.classList.add('v16-on'); btn.title = '当前错因：' + tag }
      var whyEl = $('.ap-wrong-why')
      if (whyEl) whyEl.textContent = '错因 · ' + tag
      // 同步错题行上的 tag
      if (s.errors) {
        s.errors.forEach(function (e) { if (String(e.qno) === String(s.ctx.qno) && (!source || String(e.source || '') === source)) e.tag = tag })
      }
      toast(d.say || ('已标记错因「' + tag + '」'))
    })
  }

  /* ---------- 全部 N 道：真实错题列表（list_errors），点一条去讲题 ---------- */
  function openWrongs(btn) {
    var s = state()
    if (!s) return
    if (openPop && openPop.getAttribute('data-for') === 'wrong') { closePop(); return }
    var wrap = btn.closest('.ap-wrong') || btn.parentNode
    var head = document.createElement('div')
    head.className = 'v16-pop-h'
    head.textContent = '错题列表 · 共 ' + (s.errorCount || (s.errors || []).length) + ' 道'
    var pop = showPop(btn, wrap, 'v16-wrong-pop')
    if (!pop) return
    pop.setAttribute('data-for', 'wrong')
    pop.appendChild(head)
    var list = (s.errors || []).slice(0, 10)
    if (!list.length) {
      var empty = document.createElement('div')
      empty.className = 'v16-pop-item'
      empty.textContent = '还没有错题记录'
      pop.appendChild(empty)
      return
    }
    list.forEach(function (e) {
      var it = document.createElement('button')
      it.type = 'button'
      it.className = 'v16-pop-item'
      var left = document.createElement('span')
      left.textContent = '第 ' + e.qno + ' 题'
      var right = document.createElement('em')
      right.textContent = e.tag ? String(e.tag) : '未标错因'
      it.appendChild(left)
      it.appendChild(right)
      it.addEventListener('click', function () {
        closePop()
        var params = { ref: String(e.qno) }
        if (e.source) params.source = String(e.source)
        if (e.chosen != null) params.chosen = String(e.chosen)
        if (e.subject) params.subject = String(e.subject)
        V.go('explain.html', params)
      })
      pop.appendChild(it)
    })
  }

  /* ---------- 范围 / 生成：去练习页（真实切换） ---------- */
  function goPractice(extra) {
    var s = state()
    var params = {}
    if (s && s.ctx) {
      if (s.ctx.subject) params.subject = s.ctx.subject
      if (s.ctx.lesson_id) params.lesson_id = s.ctx.lesson_id
    }
    if (extra) { Object.keys(extra).forEach(function (k) { if (extra[k] != null && extra[k] !== '') params[k] = extra[k] }) }
    V.go('practice.html', params)
  }

  function lessonCtx(s) {
    return !!(s && (s.lessonTitle || s.subjectName || (s.ctx && (s.ctx.lesson_id || s.ctx.subject))))
  }
  function canAsk(s) { return !!(s && (!s.empty || lessonCtx(s))) }

  /* ---------- 追问：V16Data.agent 流式 ---------- */
  function send(text) {
    var s = state()
    if (!canAsk(s)) { toast('先从练习里点一道题再问'); return false }
    var t = String(text || '').replace(/\s+/g, ' ').trim()
    if (!t) return false
    /* 把题面与选项一起带给问点墨：只给 source/ref 时模型看不到题干，会回“题目内容没带出来” */
    var qtext = ''
    try {
      var stem = String(s.stem || (s.doc && s.doc.stem) || '').replace(/\s+/g, ' ').trim()
      var opts = s.opts && typeof s.opts === 'object' ? s.opts : {}
      var optTxt = Object.keys(opts).map(function (k) { return k + '. ' + String(opts[k]) }).join(' | ')
      qtext = (stem + (optTxt ? '　选项：' + optTxt : '')).trim()
      if (s.chosen) qtext += '　我的选择：' + s.chosen
      if (!qtext && (s.lessonTitle || s.subjectName)) {
        qtext = '当前范围：' + [s.subjectName, s.lessonTitle].filter(Boolean).join(' · ') +
          '；这一讲还没有题目，请直接回答学生关于这一讲的问题（可先取当前讲次信息再答）。'
      }
    } catch (e) { qtext = '' }
    var body = {
      text: t,
      focus: 'askpractice',
      context: {
        page: 'askpractice.html',
        source: s.ctx.source || (s.doc && s.doc.source) || undefined,
        ref: s.ctx.qno || undefined,
        chosen: s.ctx.chosen || undefined,
        subject: s.ctx.subject || s.subject || undefined,
        lesson_id: s.ctx.lesson_id || undefined,
        question: qtext ? qtext.slice(0, 500) : undefined,
      },
    }
    var p = V.agent.start(body, { screen: 'askpractice' })
    if (p && p.catch) p.catch(function () { /* noop */ })
    return true
  }

  var sp = $('.ap-sp')
  var sendBtn = $('.ap-send')
  var composer = $('.ap-composer')

  function putCaretEnd(el) {
    var sel = window.getSelection && window.getSelection()
    if (!sel) return
    var r = document.createRange()
    r.selectNodeContents(el)
    r.collapse(false)
    sel.removeAllRanges()
    sel.addRange(r)
  }
  function keepOneLine(el) {
    var raw = el.textContent || ''
    var flat = raw.replace(/[\r\n]+/g, '')
    if (flat === raw) return
    el.textContent = flat
    putCaretEnd(el)
  }
  function doSend() {
    if (!sp) return
    var t = (sp.textContent || '').replace(/\s+/g, ' ').trim()
    if (!t) {
      if (composer) {
        composer.classList.add('v16-nudge')
        window.setTimeout(function () { if (composer) composer.classList.remove('v16-nudge') }, 600)
      }
      sp.focus()
      return
    }
    var s = state()
    if (!canAsk(s)) { toast('先从练习里选一道题再问'); return }
    if (send(t)) sp.textContent = ''
  }
  if (sp) {
    sp.setAttribute('contenteditable', 'true')
    sp.setAttribute('role', 'textbox')
    sp.setAttribute('aria-label', '输入追问')
    sp.spellcheck = false
    sp.addEventListener('input', function () { keepOneLine(sp) })
    sp.addEventListener('paste', function (e) {
      var t = e.clipboardData && e.clipboardData.getData('text/plain')
      if (t == null) return
      e.preventDefault()
      document.execCommand('insertText', false, t.replace(/[\r\n]+/g, ''))
    })
    sp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); doSend() }
    })
  }
  if (composer) {
    composer.addEventListener('click', function (e) {
      if (!sp) return
      if (e.target && e.target.closest && e.target.closest('button')) return
      sp.focus()
    })
  }
  if (sendBtn) {
    sendBtn.addEventListener('click', function (e) { e.preventDefault(); doSend() })
  }

  /* ---------- 点击委托 ---------- */
  function onLayerClick(e) {
    var t = e.target
    if (!t || !t.closest) return
    var a = t.closest('a[data-v16-go]')
    if (a) {
      if (a.getAttribute('data-v16-disabled') === '1') { e.preventDefault(); e.stopPropagation(); toast('先从练习里选一道题'); return }
      var target = a.getAttribute('data-v16-go')
      var params = {}
      ;['subject', 'source', 'ref', 'chosen', 'lesson_id', 'scope'].forEach(function (k) {
        var v = a.getAttribute('data-' + k)
        if (v) params[k] = v
      })
      e.preventDefault()
      e.stopPropagation()
      V.go(target, params)
      return
    }
    var chip = t.closest('.ap-chip[data-v16-suggest]')
    if (chip) {
      e.preventDefault()
      e.stopPropagation()
      if (send(chip.getAttribute('data-v16-suggest') || chip.textContent || '')) {
        $$('.ap-chip[data-v16-suggest]').forEach(function (c) {
          c.classList.toggle('v16-on', c === chip)
          c.setAttribute('aria-pressed', c === chip ? 'true' : 'false')
        })
      }
      return
    }
    var scope = t.closest('.ap-scope-p')
    if (scope) {
      e.preventDefault()
      var label = (scope.textContent || '').trim()
      if (label.indexOf('整门课') >= 0) goPractice({ scope: 'subject' })
      else if (label.indexOf('全部') >= 0) goPractice({ scope: 'all' })
      else goPractice({ scope: 'lesson' })
      return
    }
    var gen = t.closest('.ap-gen')
    if (gen) {
      e.preventDefault()
      goPractice({ scope: 'subject' })
      return
    }
    var filter = t.closest('.ap-filter')
    if (filter) {
      e.preventDefault()
      toast('筛选：' + (filter.textContent || '').replace(/\s+/g, ' ').trim())
      return
    }
    var whyBtn = t.closest('[data-v16-why]')
    if (whyBtn) {
      e.preventDefault()
      e.stopPropagation()
      if (whyBtn.disabled) { toast('先从练习里选一道题'); return }
      openWhy(whyBtn)
      return
    }
    var moreBtn = t.closest('.ap-wrong-more')
    if (moreBtn) {
      e.preventDefault()
      e.stopPropagation()
      openWrongs(moreBtn)
      return
    }
    var asking = t.closest('.ap-asking')
    if (asking) {
      asking.classList.add('v16-on')
      if (sp) { sp.focus(); putCaretEnd(sp) }
    }
  }
  layer.addEventListener('click', onLayerClick)

  function cleanup() {
    closePop()
    layer.removeEventListener('click', onLayerClick)
    document.removeEventListener('click', onDocClick, true)
    document.removeEventListener('keydown', onDocKey, true)
    layer.removeEventListener('v16:dispose', cleanup)
  }
  layer.addEventListener('v16:dispose', cleanup)
})()
