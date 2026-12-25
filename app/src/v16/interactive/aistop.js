/* aistop · AI 停止交互：停止（agent.stop）/ 重新发送（最后一条 user 文本）/ 接着干（resume）/ 发送 /
   输入坞（真实 mode/perm/effort + ASR 状态）/ 侧栏会话切换 */
(function () {
  'use strict'
  var VD = window.V16Data
  var layer = VD && VD.currentLayer ? VD.currentLayer(window.__v16File) : null
  if (!layer) return

  function $(s, r) { return (r || layer).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || layer).querySelectorAll(s)) }
  function api() { return VD.api }
  function ctx() { return VD.screenCtx() }
  function sig() { var c = ctx(); return c ? c.signal : undefined }
  function active() { return !!ctx() && !layer.classList.contains('mv-leaving') }
  function toast(msg) { VD.ui.toast(String(msg == null ? '' : msg)) }
  function errText(e) { return VD.ui.errorText(e || { kind: 'business', message: '操作没成功' }) }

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
  function stripLastAt(el) {
    var ns = textNodes(el)
    for (var i = ns.length - 1; i >= 0; i--) {
      var v = ns[i].nodeValue || ''
      if (!v) continue
      if (v.charAt(v.length - 1) === '@') ns[i].nodeValue = v.slice(0, -1)
      return
    }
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

  function setVal(btn, val, title) {
    if (!btn) return
    var b = btn.querySelector('b')
    if (!b) {
      b = document.createElement('b')
      b.className = 'v16-val'
      btn.appendChild(b)
    }
    b.textContent = val
    if (title) { btn.title = title; btn.setAttribute('aria-label', title) }
  }

  function retry() {
    if (!active()) return
    var text = layer.__v16StopText || ''
    if (!text) { toast('没有可重新发送的内容'); return }
    VD.agent.start({ text: text, focus: 'aistop', context: { page: 'aistop.html' } }, { screen: 'aistop' }).catch(function () {})
  }

  function resume() {
    if (!active()) return
    if (VD.agent.isRunning()) { toast('这一轮还在跑'); return }
    VD.agent.start({ text: '', resume: true, focus: 'aistop', context: { page: 'aistop.html' } }, { screen: 'aistop' }).then(function (res) {
      if (!active()) return
      if (res && !res.ok && res.error && res.error.kind !== 'aborted') toast(errText(res.error))
    })
  }

  layer.addEventListener('click', function (e) {
    var t = e.target
    if (!t || !t.closest) return
    var actEl = t.closest('[data-v16-act]')
    if (actEl && layer.contains(actEl)) {
      var act = actEl.getAttribute('data-v16-act')
      if (act === 'stop') {
        if (!active()) return
        actEl.disabled = true
        VD.agent.stop().then(function () {
          if (!active()) return
          actEl.disabled = false
          if (VD.agent.isRunning()) toast('还没停下来，稍等或再点一次')
        })
        return
      }
      if (act === 'retry') { retry(); return }
      if (act === 'resume') { resume(); return }
      if (act === 'go-chat') { VD.go('chat.html'); return }
      if (act === 'go-home') { VD.go('home.html'); return }
      return
    }
    var sess = t.closest('a[data-v16-sid]')
    if (sess && layer.contains(sess)) {
      e.preventDefault()
      var sid = sess.getAttribute('data-v16-sid')
      if (!sid) return
      api().tool('session_switch', { sid: sid }, { write: true, signal: sig() }).then(function (res) {
        if (!active()) return
        if (!res.ok) { toast(errText(res.error)); return }
        toast('已切到这条会话')
        VD.reload(window.__v16File)
      })
    }
  })

  /* ---------- 输入坞：@ / 模式 / 权限 / 模型（effort） / 麦克风 ---------- */
  var field = $('.as-field')
  var toolsRoot = $('.as-tools')
  if (toolsRoot) {
    $$('.as-toolbtn', toolsRoot).forEach(function (btn) {
      var role = ''
      var txt = (btn.textContent || '').trim()
      if (btn.classList.contains('as-tool-at')) role = 'at'
      else if (/麦克风/.test(btn.getAttribute('aria-label') || '') || !txt) role = 'mic'
      else if (txt === '模式') role = 'mode'
      else if (txt === '权限') role = 'perm'
      else if (txt === '模型') role = 'model'
      if (!role) return
      btn.setAttribute('data-v16-role', role)
      if (role === 'at') {
        btn.setAttribute('aria-pressed', 'false')
        btn.addEventListener('click', function () {
          if (!field) return
          var trimmed = (field.textContent || '').replace(/\s+$/, '')
          var on = trimmed.charAt(trimmed.length - 1) !== '@'
          if (on) field.appendChild(document.createTextNode('@'))
          else stripLastAt(field)
          btn.classList.toggle('v16-on', on)
          btn.setAttribute('aria-pressed', on ? 'true' : 'false')
          try { field.focus(); caretEnd(field) } catch (err) {}
        })
      } else if (role === 'mic') {
        btn.setAttribute('aria-pressed', 'false')
        btn.addEventListener('click', function () {
          if (!active()) return
          api().get('/api/asr/status', { signal: sig(), timeoutMs: 8000 }).then(function (res) {
            if (!active()) return
            if (!res.ok || !res.data) { toast('语音识别状态没取到：' + errText(res.error)); return }
            var d = res.data || {}
            var live = d.job && typeof d.job === 'object' && d.job.state ? String(d.job.state) : ''
            if (!d.installed) toast('语音识别模型还没安装（去设置页装）')
            else if (d.loaded) toast('语音识别已加载' + (live ? '（任务：' + live + '）' : '') + '；实时听写还没接到这一屏')
            else toast('语音识别模型已就绪；实时听写还没接到这一屏')
          })
        })
      } else if (role === 'mode') {
        btn.addEventListener('click', function () {
          if (!active()) return
          var st = layer.__v16State && layer.__v16State.ui
          var mode = st && st.mode
          if (!mode || !Array.isArray(mode.all) || !mode.all.length) { toast('模式还没读到，稍后再试'); return }
          var idx = 0
          mode.all.forEach(function (x, i) { if (x && x.on) idx = i })
          var next = mode.all[(idx + 1) % mode.all.length]
          btn.disabled = true
          api().post('/api/mode', { mode: next.k }, { retry: 0, timeoutMs: 8000, signal: sig() }).then(function (res) {
            btn.disabled = false
            if (!active()) return
            var d = res.ok ? res.data : null
            if (!d || d.ok === false) { toast('切模式没成功：' + (d && d.error ? d.error : errText(res.error))); return }
            mode.all = d.all || mode.all
            mode.mode = d.mode
            mode.info = d.info
            var label = (d.info && d.info.cn) || next.cn || d.mode
            setVal(btn, label, '模式：' + label)
            toast('模式已切到「' + label + '」')
          })
        })
      } else if (role === 'perm') {
        btn.addEventListener('click', function () {
          if (!active()) return
          var st = layer.__v16State && layer.__v16State.ui
          var perm = st && st.perm
          if (!perm || !Array.isArray(perm.modes) || !perm.modes.length) { toast('权限档还没读到，稍后再试'); return }
          var idx = 0
          perm.modes.forEach(function (x, i) { if (x && x.id === perm.mode) idx = i })
          var next = perm.modes[(idx + 1) % perm.modes.length]
          btn.disabled = true
          api().post('/api/perm', { mode: next.id }, { retry: 0, timeoutMs: 8000, signal: sig() }).then(function (res) {
            btn.disabled = false
            if (!active()) return
            var d = res.ok ? res.data : null
            if (!d || d.ok === false) { toast('切权限档没成功：' + (d && d.error ? d.error : errText(res.error))); return }
            perm.mode = d.mode
            perm.modes = d.modes || perm.modes
            var map = { readonly: '只看不改', ask: '先问我', auto: '完全信任' }
            var label = map[d.mode] || d.mode
            setVal(btn, label, '权限档：' + label)
            toast('权限档已切到「' + label + '」')
          })
        })
      } else if (role === 'model') {
        btn.addEventListener('click', function () {
          if (!active()) return
          var st = layer.__v16State && layer.__v16State.ui
          var eff = st && st.effort
          if (!eff || !Array.isArray(eff.levels) || !eff.levels.length) { toast('思考强度还没读到，稍后再试'); return }
          var idx = 0
          eff.levels.forEach(function (x, i) { if (x && x.on) idx = i })
          var next = eff.levels[(idx + 1) % eff.levels.length]
          btn.disabled = true
          api().tool('agent_effort', { level: next.k }, { timeoutMs: 8000, signal: sig() }).then(function (res) {
            btn.disabled = false
            if (!active()) return
            if (!res.ok) { toast('切思考强度没成功：' + errText(res.error)); return }
            var d = res.data || {}
            eff.levels = d.levels || eff.levels
            eff.current = d.current || next.k
            var lv = null
            eff.levels.forEach(function (x) { if (x && x.on) lv = x })
            var label = lv ? lv.label : eff.current
            setVal(btn, String(label), '思考强度：' + label)
            toast('思考强度已切到「' + label + '」')
          })
        })
      }
    })
  }

  /* ---------- 发送：把输入框的话当新一轮发出去 ---------- */
  var sendBtn = $('.as-send')
  if (sendBtn) {
    sendBtn.addEventListener('click', function (e) {
      e.preventDefault()
      if (!active()) return
      var text = field ? (field.textContent || '').replace(/\s+/g, ' ').trim() : ''
      if (!text) { toast('先在输入框里写一句'); return }
      if (field) field.textContent = ''
      VD.agent.start({ text: text, focus: 'aistop', context: { page: 'aistop.html' } }, { screen: 'aistop' }).catch(function () {})
    })
  }

  makeEditable(field, '输入')
})()
