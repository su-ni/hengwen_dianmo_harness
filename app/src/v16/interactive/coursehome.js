/* coursehome · 课程主页（已接真实后端）：讲次行/接着学 → 先 pick_lesson 再进课堂；目录聚焦；题源去练习 */
(function () {
  'use strict'

  var V = window.V16Data
  if (!V) return
  var file = window.__v16File || 'coursehome.html'
  var layer = V.currentLayer(file)
  if (!layer || layer.dataset.v16Coursehome === '1') return
  layer.dataset.v16Coursehome = '1'

  function $(s, r) { return (r || layer).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || layer).querySelectorAll(s)) }
  function toast(msg) { try { V.ui.toast(msg) } catch (e) { /* noop */ } }
  function errText(err) { try { return V.ui.errorText(err) } catch (e) { return '操作没成功' } }

  /* ---------- 看讲次目录：聚焦讲次面板 ---------- */
  var dir = $('.ch-dir')
  var chapters = $('#chapters')
  var focusTimer = 0
  if (dir && chapters) {
    dir.addEventListener('click', function (e) {
      e.preventDefault()
      e.stopPropagation()
      chapters.classList.add('is-focus')
      if (focusTimer) window.clearTimeout(focusTimer)
      focusTimer = window.setTimeout(function () { chapters.classList.remove('is-focus') }, 900)
      if (chapters.scrollIntoView) {
        try { chapters.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) } catch (err) { chapters.scrollIntoView() }
      }
    })
  }

  /* ---------- 接着学信息 chip：纯展示选中态（真实数值由 apply 写入） ---------- */
  var caps = $$('.ch-caps .ch-cap')
  caps.forEach(function (cap) {
    cap.setAttribute('role', 'button')
    cap.setAttribute('tabindex', '0')
    cap.setAttribute('aria-pressed', cap.classList.contains('on') ? 'true' : 'false')
    function pick() {
      caps.forEach(function (x) {
        var on = x === cap
        x.classList.toggle('on', on)
        x.setAttribute('aria-pressed', on ? 'true' : 'false')
      })
    }
    cap.addEventListener('click', pick)
    cap.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick() }
    })
  })

  /* ---------- 点击委托：带参数跳转；学习入口先 pick_lesson（用户显式） ---------- */
  function onLayerClick(e) {
    var t = e.target
    if (!t || !t.closest) return
    var a = t.closest('a[data-v16-go], .ch-dir')
    if (!a) return
    var target = a.getAttribute('data-v16-go')
    if (!target) return
    if (a.getAttribute('data-v16-disabled') === '1') {
      e.preventDefault()
      e.stopPropagation()
      toast('还没有可学的讲次')
      return
    }
    var params = {}
    ;['subject', 'source', 'lesson_id', 'scope'].forEach(function (k) {
      var v = a.getAttribute('data-' + k)
      if (v) params[k] = v
    })
    e.preventDefault()
    e.stopPropagation()
    if (target === 'classroom.html') {
      var lessonId = a.getAttribute('data-lesson-id')
      if (lessonId) {
        if (a.dataset.v16Busy === '1') return
        a.dataset.v16Busy = '1'
        var ctx = V.screenCtx(file)
        var api = ctx && ctx.api ? ctx.api : V.api
        var subject = a.getAttribute('data-subject') || params.subject
        api.tool('pick_lesson', { lesson_id: lessonId, subject: subject }, { write: true }).then(function (res) {
          delete a.dataset.v16Busy
          if (res.error && res.error.kind === 'aborted') return
          if (!res.ok) toast(errText(res.error) || '切换讲次没成功')
          V.go('classroom.html', { lesson_id: lessonId, subject: subject })
        })
        return
      }
      V.go('classroom.html', params)
      return
    }
    V.go(target, params)
  }
  layer.addEventListener('click', onLayerClick)

  function cleanup() {
    layer.removeEventListener('click', onLayerClick)
    if (focusTimer) window.clearTimeout(focusTimer)
    layer.removeEventListener('v16:dispose', cleanup)
  }
  layer.addEventListener('v16:dispose', cleanup)
})()
