/* aibuild · AI 造物层交互：任务行高亮 / 游标选中 / 小窗输入与发送（真实 agent.start）/ 收场回今日
   页面数据（HUD / 游标 / 今日编排 / 小窗）由 ScreenDef(aibuild.ts) 按真实快照与接口渲染 */
(function () {
  'use strict'
  var VD = window.V16Data
  var layer = VD && VD.currentLayer ? VD.currentLayer(window.__v16File) : null
  if (!layer) return

  function $(s, r) { return (r || layer).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || layer).querySelectorAll(s)) }
  function ctx() { return VD.screenCtx() }
  function active() { return !!ctx() && !layer.classList.contains('mv-leaving') }
  function toast(msg) { VD.ui.toast(String(msg == null ? '' : msg)) }

  function textNodes(el, out) {
    out = out || []
    for (var i = 0; i < el.childNodes.length; i++) {
      var n = el.childNodes[i]
      if (n.nodeType === 3) out.push(n)
      else if (n.nodeType === 1 && n.tagName !== 'BR') textNodes(n, out)
    }
    return out
  }
  function caretEnd(el) {
    var sel = window.getSelection && window.getSelection()
    if (!sel) return
    var r = document.createRange()
    r.selectNodeContents(el)
    r.collapse(false)
    sel.removeAllRanges()
    sel.addRange(r)
  }
  function makeEditable(field, label) {
    if (!field || field.getAttribute('contenteditable') === 'true') return
    var fakeCaret = field.querySelector('i[class*="caret"]')
    if (fakeCaret && fakeCaret.parentNode) fakeCaret.parentNode.removeChild(fakeCaret)
    field.setAttribute('contenteditable', 'true')
    field.setAttribute('role', 'textbox')
    field.setAttribute('aria-label', label || '输入')
    field.spellcheck = false
    field.classList.add('v16-edit')
    field.addEventListener('input', function () {
      var raw = field.textContent || ''
      if (!/[\r\n]/.test(raw)) return
      var ns = textNodes(field)
      for (var i = 0; i < ns.length; i++) ns[i].nodeValue = ns[i].nodeValue.replace(/[\r\n]+/g, '')
      try { caretEnd(field) } catch (e) {}
    })
    field.addEventListener('paste', function (e) {
      var t = e.clipboardData && e.clipboardData.getData('text/plain')
      if (t == null) return
      e.preventDefault()
      document.execCommand('insertText', false, t.replace(/[\r\n]+/g, ''))
    })
    field.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) e.preventDefault()
    })
  }

  var field = $('.bd-mini-field')

  layer.addEventListener('click', function (e) {
    var t = e.target
    if (!t || !t.closest) return

    var task = t.closest('.bd-task')
    if (task && layer.contains(task)) {
      $$('.bd-task').forEach(function (o) { o.classList.remove('bd-task-hi') })
      task.classList.add('bd-task-hi')
      return
    }

    var cur = t.closest('.bd-cur')
    if (cur && layer.contains(cur)) {
      var on = cur.classList.contains('v16-on')
      $$('.bd-cur').forEach(function (o) { o.classList.remove('v16-on') })
      if (!on) cur.classList.add('v16-on')
      return
    }

    var actEl = t.closest('[data-v16-act]')
    if (actEl && layer.contains(actEl)) {
      var act = actEl.getAttribute('data-v16-act')
      if (act === 'finish') { VD.go('today.html'); return }
      return
    }

    var sendBtn = t.closest('.bd-mini-send')
    if (sendBtn && layer.contains(sendBtn)) {
      e.preventDefault()
      if (!active()) return
      var text = field ? (field.textContent || '').replace(/\s+/g, ' ').trim() : ''
      if (!text) { toast('先在小窗里写一句'); return }
      if (field) field.textContent = ''
      VD.agent.start({ text: text, focus: 'aibuild', context: { page: 'aibuild.html' } }, { screen: 'aibuild' }).catch(function () {})
    }
  })

  makeEditable(field, '对话小窗输入')
})()
