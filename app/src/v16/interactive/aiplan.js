/* aiplan · AI 方案文档交互：看全文（真实 Markdown）/ 讲次选中（再点去课堂）/ 按这个来（approved → aibuild）/
   算了（dropped）/ 模式·权限·思考强度真实切换 / 输入坞发送 / 侧栏会话切换 */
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

  /* ---------- 状态变更：POST /api/plan-doc/{pid}/status ---------- */
  function setStatus(pid, status, onOk) {
    if (!active()) return
    if (!pid) { toast('没有方案文档'); return }
    api().post('/api/plan-doc/' + encodeURIComponent(pid) + '/status', { status: status }, { retry: 0, timeoutMs: 15000, signal: sig() }).then(function (res) {
      if (!active()) return
      var d = res.ok ? res.data : null
      if (!d || d.ok === false) {
        toast('状态没改成：' + ((d && d.error) || errText(res.error)))
        return
      }
      onOk(d)
    })
  }

  /* ---------- 委托：看全文 / 讲次 / 按钮 / 会话 ---------- */
  layer.addEventListener('click', function (e) {
    var t = e.target
    if (!t || !t.closest) return

    var toggle = t.closest('.pl-toggle')
    if (toggle && layer.contains(toggle)) {
      var card = toggle.closest('.pl-card')
      var full = card ? $('.pl-full', card) : null
      var open = !layer.__v16PlOpen
      layer.__v16PlOpen = open
      if (card) card.classList.toggle('v16-open', open)
      if (full) full.classList.toggle('v16-open', open)
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false')
      var sp = toggle.querySelector('span')
      if (sp) sp.textContent = open ? '收起' : '看全文'
      return
    }

    var les = t.closest('.pl-les')
    if (les && layer.contains(les)) {
      var wasOn = les.classList.contains('on')
      var lid = les.getAttribute('data-lesson-id') || ''
      if (wasOn && lid) { VD.go('classroom.html', { lesson_id: lid }); return }
      $$('.pl-les').forEach(function (o) { o.classList.remove('on') })
      les.classList.add('on')
      return
    }

    var actEl = t.closest('[data-v16-act]')
    if (actEl && layer.contains(actEl)) {
      var act = actEl.getAttribute('data-v16-act')
      if (act === 'approve') {
        if (!active()) return
        var pid = layer.__v16PlanPid || ''
        var status = layer.__v16PlanStatus || ''
        if (!pid) { toast('没有方案文档'); return }
        if (status === 'draft') {
          actEl.disabled = true
          setStatus(pid, 'approved', function () {
            toast('方案已批准，去造物层')
            VD.go('aibuild.html', { pid: pid })
          })
          window.setTimeout(function () { if (actEl.isConnected) actEl.disabled = false }, 1200)
        } else {
          VD.go('aibuild.html', { pid: pid })
        }
        return
      }
      if (act === 'drop') {
        var pid2 = layer.__v16PlanPid || ''
        if (!pid2) { toast('没有方案文档'); return }
        actEl.disabled = true
        setStatus(pid2, 'dropped', function (d) {
          layer.__v16PlanStatus = 'dropped'
          try {
            layer.dispatchEvent(new CustomEvent('v16:plan-patch', { detail: { doc: d.doc || null } }))
          } catch (err) {}
          toast('已放弃这份方案')
        })
        window.setTimeout(function () { if (actEl.isConnected) actEl.disabled = false }, 1200)
        return
      }
      if (act === 'open-plan') {
        var np = actEl.getAttribute('data-pid') || ''
        if (np) VD.go('aiplan.html', { pid: np })
        return
      }
      if (act === 'go-chat') { VD.go('chat.html'); return }
      if (act === 'go-home') { VD.go('home.html'); return }
      if (act === 'go-aiconfirm') { VD.go('aiconfirm.html'); return }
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

  /* ---------- 输入坞：@ / 模式（真实） / 权限 / 模型（effort） / 麦克风 ---------- */
  var field = $('.pl-field')
  var toolsRoot = $('.pl-tools')
  if (toolsRoot) {
    $$('.pl-toolbtn', toolsRoot).forEach(function (btn) {
      var role = ''
      var txt = (btn.textContent || '').trim()
      if (btn.classList.contains('pl-tool-at')) role = 'at'
      else if (btn.classList.contains('pl-mode')) role = 'mode'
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
            if (!d.installed) toast('语音识别模型还没安装（去设置页装）')
            else if (d.loaded) toast('语音识别已加载；实时听写还没接到这一屏')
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

  /* ---------- 发送：输入框的话当新一轮发出去（agent.start 留在本屏订阅） ---------- */
  var sendBtn = $('.pl-send')
  if (sendBtn) {
    sendBtn.addEventListener('click', function (e) {
      e.preventDefault()
      if (!active()) return
      var text = field ? (field.textContent || '').replace(/\s+/g, ' ').trim() : ''
      if (!text) { toast('先在输入框里写一句'); return }
      if (field) field.textContent = ''
      VD.agent.start({ text: text, focus: 'aiplan', context: { page: 'aiplan.html' } }, { screen: 'aiplan' }).catch(function () {})
    })
  }

  makeEditable(field, '输入')
})()
