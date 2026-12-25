/* askclassroom · 课堂提问抽屉（已接真实后端）：问这一帧 → V16Data.agent 流式（带 lesson_id/pos_sec 上下文）、当堂测判分、标记看完、返回课堂带帧位置 */
(function () {
  'use strict'

  var V = window.V16Data
  if (!V) return
  var file = window.__v16File || 'askclassroom.html'
  var layer = V.currentLayer(file)
  if (!layer || layer.dataset.v16Int === 'askclassroom') return
  layer.dataset.v16Int = 'askclassroom'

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

  var ICON_OK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
  var ICON_X = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'

  function backToClassroom() {
    var s = state()
    var params = {}
    if (s) {
      if (s.lesson && s.lesson.id) params.lesson_id = s.lesson.id
      else if (s.ctx && s.ctx.lesson_id) params.lesson_id = s.ctx.lesson_id
      if (s.subjectId) params.subject = s.subjectId
      if (s.posSec) params.pos_sec = Math.round(Number(s.posSec))
    }
    V.go('classroom.html', params)
  }

  /* ---------- 追问：V16Data.agent 流式 ---------- */
  function send(text) {
    var s = state()
    if (!s || s.empty || !s.lesson) { toast('先到课堂里打开一讲，再问这一帧'); return false }
    var t = String(text || '').replace(/\s+/g, ' ').trim()
    if (!t) return false
    var bodyCtx = {
      page: 'askclassroom.html',
      lesson_id: String(s.lesson.id || ''),
      lesson_title: String(s.lesson.title || ''),
      subject: s.subjectId || undefined,
      subject_name: s.subjectName || undefined,
      chapter: s.lesson.chapter || undefined,
      pos_sec: Number(s.posSec || 0),
      source: s.source || undefined,
      ref: s.ref || undefined,
    }
    Object.keys(bodyCtx).forEach(function (k) { if (bodyCtx[k] === undefined || bodyCtx[k] === '') delete bodyCtx[k] })
    var body = {
      text: t,
      focus: 'askclassroom',
      context: bodyCtx,
    }
    var p = V.agent.start(body, { screen: 'askclassroom' })
    if (p && p.catch) p.catch(function () { /* noop */ })
    return true
  }

  var sp = $('.ac-sp')
  var sendBtn = $('.ac-send')
  var composer = $('.ac-composer')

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
  if (sendBtn) sendBtn.addEventListener('click', function (e) { e.preventDefault(); doSend() })

  /* ---------- 当堂测：点选项 → grade_answer ---------- */
  function paintGraded(chosen, d) {
    var opts = $$('.cl-opts .cl-opt[data-k]')
    var ans = d && d.ans != null ? String(d.ans) : ''
    opts.forEach(function (o) {
      var k = o.getAttribute('data-k')
      var old = o.querySelector('.cl-opt-v')
      if (old && old.parentNode) old.parentNode.removeChild(old)
      o.classList.toggle('sel', k === chosen)
      o.setAttribute('aria-pressed', k === chosen ? 'true' : 'false')
      if (ans && k === ans) {
        var v = document.createElement('span')
        v.className = 'cl-opt-v ok'
        v.innerHTML = ICON_OK
        v.appendChild(document.createTextNode(k === chosen ? '正确答案 · 你选的' : '正确答案'))
        o.appendChild(v)
      } else if (k === chosen && d && d.ok === false) {
        var b = document.createElement('span')
        b.className = 'cl-opt-v bad'
        b.innerHTML = ICON_X
        b.appendChild(document.createTextNode('你选的'))
        o.appendChild(b)
      }
    })
  }

  function pickOption(opt) {
    var s = state()
    var quiz = s && s.quiz
    var box = $('.cl-quiz')
    if (!quiz || !box) return
    var qno = box.getAttribute('data-v16-qno')
    if (!qno) { toast('这一讲还没有当堂测题'); return }
    if (box.dataset.v16Busy === '1') return
    if (box.getAttribute('data-v16-graded') === '1') { toast('这一题已经判过了'); return }
    var source = box.getAttribute('data-v16-qsource') || quiz.source
    if (!source) { toast('这道题没有题源，判不了'); return }
    var k = opt.getAttribute('data-k')
    if (!k) return
    var part = box.getAttribute('data-v16-qpart') || ''
    box.dataset.v16Busy = '1'
    api().tool('grade_answer', { qno: Number(qno), chosen: k, kind: 'practice', source: source, part: part }, { write: true, signal: signal() }).then(function (res) {
      delete box.dataset.v16Busy
      if (!res.ok) { if (res.error && res.error.kind === 'aborted') return; toast((res.data && res.data.error) || errText(res.error)); return }
      var d = res.data || {}
      box.setAttribute('data-v16-graded', '1')
      paintGraded(k, d)
      var qs = Array.isArray(quiz.questions) ? quiz.questions : []
      for (var i = 0; i < qs.length; i++) {
        if (String(qs[i].no) === String(qno)) {
          if (!qs[i].done) {
            qs[i].done = true
            quiz.done = Number(quiz.done || 0) + 1
            if (d.ok === true) quiz.right = Number(quiz.right || 0) + 1
          }
          qs[i].last_ok = d.ok === true ? 1 : (d.ok === false ? 0 : null)
          break
        }
      }
      var meta = $('.cl-q-meta')
      if (meta) meta.textContent = '本讲练习 ' + Number(quiz.total || qs.length) + ' 题 · 已做 ' + Number(quiz.done || 0) + ' 题'
      if (d.ok === true) toast('答对了 · 答案 ' + (d.ans || k))
      else if (d.ok === false) toast('答错了 · 答案 ' + (d.ans || '—'))
      else toast(d.note || d.say || '这题判不了（不写作答记录）')
    })
  }

  /* ---------- 标记看完 / 截帧说明 ---------- */
  function finishLesson(btn) {
    var s = state()
    if (!s || !s.lesson || !btn) { toast('先到课堂里打开一讲'); return }
    if (btn.dataset.v16Busy === '1') return
    btn.dataset.v16Busy = '1'
    api().tool('finish_lesson', { lesson_id: s.lesson.id, subject: s.subjectId, pos_sec: Math.round(Number(s.posSec || 0)) }, { write: true, signal: signal() }).then(function (res) {
      delete btn.dataset.v16Busy
      if (!res.ok) { if (res.error && res.error.kind === 'aborted') return; toast((res.data && res.data.error) || errText(res.error)); return }
      var d = res.data || {}
      btn.classList.add('on')
      btn.setAttribute('aria-pressed', 'true')
      var wasDone = !!s.done
      s.done = true
      if (!wasDone) s.lessonsDone = Number(s.lessonsDone || 0) + 1
      var tag = $('.cl-r-head .cl-r-title .tag')
      if (tag) tag.textContent = '已学 ' + Number(s.lessonsDone || 0) + '/' + Number(s.lessonsTotal || 0)
      var l = (s.lessons || []).filter(function (x) { return x.id === s.lesson.id })[0]
      if (l) l.done = true
      toast(d.say || '已标记看完')
    })
  }

  /* ---------- 点击委托 ---------- */
  function onLayerClick(e) {
    var t = e.target
    if (!t || !t.closest) return

    var opt = t.closest('.cl-opt[data-k]')
    if (opt) {
      e.preventDefault()
      e.stopPropagation()
      pickOption(opt)
      return
    }
    var act = t.closest('[data-v16-act]')
    if (act) {
      e.preventDefault()
      e.stopPropagation()
      if (act.getAttribute('data-v16-disabled') === '1') { toast('先到课堂里打开一讲'); return }
      var which = act.getAttribute('data-v16-act')
      if (which === 'done') finishLesson(act)
      else if (which === 'shot') toast('截帧请在课堂播放器里操作（这里没有视频画面）')
      else if (which === 'ask') { if (sp) { sp.focus(); putCaretEnd(sp) } }
      return
    }
    if (t.closest('.cl-playbig')) {
      e.preventDefault()
      e.stopPropagation()
      backToClassroom()
      return
    }
    if (t.closest('.ac-scrim')) {
      e.preventDefault()
      e.stopPropagation()
      backToClassroom()
      return
    }
    var mic = t.closest('.ac-mic')
    if (mic) {
      e.preventDefault()
      e.stopPropagation()
      toast('语音输入还没接入本机 ASR，先用文字问')
      return
    }
    var chip = t.closest('.ac-chip[data-v16-suggest]')
    if (chip) {
      e.preventDefault()
      e.stopPropagation()
      if (send(chip.getAttribute('data-v16-suggest') || chip.textContent || '')) {
        $$('.ac-chip[data-v16-suggest]').forEach(function (c) {
          c.classList.toggle('v16-on', c === chip)
          c.setAttribute('aria-pressed', c === chip ? 'true' : 'false')
        })
      }
      return
    }
    var asking = t.closest('.ac-asking')
    if (asking) {
      if (sp) { sp.focus(); putCaretEnd(sp) }
      return
    }
    var a = t.closest('a[data-v16-go]')
    if (!a) return
    if (a.getAttribute('data-v16-disabled') === '1') { e.preventDefault(); e.stopPropagation(); toast('先到课堂里打开一讲'); return }
    if (a.getAttribute('data-v16-back') === '1') {
      e.preventDefault()
      e.stopPropagation()
      backToClassroom()
      return
    }
    var target = a.getAttribute('data-v16-go')
    var params = {}
    ;['subject', 'source', 'ref', 'chosen', 'lesson_id', 'scope'].forEach(function (k) {
      var v = a.getAttribute('data-' + k)
      if (v) params[k] = v
    })
    e.preventDefault()
    e.stopPropagation()
    V.go(target, params)
  }

  function onLayerKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return
    var t = e.target
    if (!t || !t.closest) return
    if (t.closest('a, button')) return
    var opt = t.closest('.cl-opt[data-k]')
    if (opt) { e.preventDefault(); pickOption(opt) }
  }

  /* 共享目录：长标题补 title，配合 CSS 省略号能看全 */
  function markDirTitles() {
    $$('.cl-lessons .cl-lesson .t').forEach(function (t) {
      if (!t.title) t.title = t.textContent || ''
    })
  }
  layer.addEventListener('v16:data', markDirTitles)

  layer.addEventListener('click', onLayerClick)
  layer.addEventListener('keydown', onLayerKey)

  function cleanup() {
    layer.removeEventListener('click', onLayerClick)
    layer.removeEventListener('keydown', onLayerKey)
    layer.removeEventListener('v16:data', markDirTitles)
    layer.removeEventListener('v16:dispose', cleanup)
  }
  layer.addEventListener('v16:dispose', cleanup)
})()
