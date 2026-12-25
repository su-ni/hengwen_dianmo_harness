/* home · 首页交互：真实会话切换/新建、工作区入口、发送到 V16Data.agent + 工具条真实值入口 */
(function () {
  'use strict'
  var V = window.V16Data
  if (!V) return
  var file = window.__v16File
  var layer = V.currentLayer(file)
  if (!layer || layer.dataset.v16Int === 'home') return
  layer.dataset.v16Int = 'home'

  function $(s, r) { return (r || layer).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || layer).querySelectorAll(s)) }

  var field = $('.hm-field')
  var busy = false
  var sending = false
  var resetTimer = 0

  function toast(msg) {
    if (V.ui && V.ui.toast) V.ui.toast(msg)
  }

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
  function clearField(el) {
    if (!el) return
    var ns = textNodes(el)
    for (var i = 0; i < ns.length; i++) ns[i].nodeValue = ''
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
  function fieldText() {
    return field ? String(field.textContent || '').replace(/\s+/g, ' ').trim() : ''
  }

  /* ---------- 输入框：单行可编辑 + 粘贴纯文本 ---------- */
  if (field) {
    /* 旧设计稿在可编辑框里放了一个假光标 <i class="hm-caret">；中文输入法会把
       组合串直接塞进这个 2px 宽的 <i> 里，被 overflow:hidden 裁掉。改成真光标。 */
    var fakeCaret = field.querySelector('i[class*="caret"]')
    if (fakeCaret && fakeCaret.parentNode) fakeCaret.parentNode.removeChild(fakeCaret)
    field.setAttribute('contenteditable', 'true')
    field.setAttribute('role', 'textbox')
    field.setAttribute('aria-label', '说说你要考什么')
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
      try { document.execCommand('insertText', false, t.replace(/[\r\n]+/g, '')) } catch (err) {}
    })
    field.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault()
        submit()
      }
    })
  }

  /* ---------- 发送：留在首页直接对话（与问点墨共用当前会话和同一个 run） ---------- */
  function submit() {
    var snap = V.agent && V.agent.current ? V.agent.current() : null
    if (snap && (snap.status === 'running' || snap.status === 'stopping')) {
      toast('正在回复中，点右侧按钮可停止')
      return
    }
    var text = fieldText()
    if (!text) {
      toast('先说说你要考什么')
      if (field) { try { field.focus(); caretEnd(field) } catch (e) {} }
      return
    }
    var ws = V.ws && V.ws.current ? V.ws.current() : null
    if (!ws) {
      toast('先新建或切换到一个工作区')
      if (V.ws && V.ws.ensureDialog) V.ws.ensureDialog('auto')
      return
    }
    if (sending) return
    sending = true
    if (field) clearField(field)
    try {
      var p = V.agent.start({ text: text, focus: 'index', context: { page: 'home.html' } }, { screen: 'home' })
      if (p && typeof p.catch === 'function') p.catch(function () {})
    } catch (err) {
      console.warn('[v16] home submit', err && err.message ? err.message : err)
    }
    resetTimer = window.setTimeout(function () { sending = false; resetTimer = 0 }, 900)
  }

  /* ---------- 会话：新建 / 切换 ---------- */
  function apiOf() {
    var ctx = V.screenCtx ? V.screenCtx() : null
    return (ctx && ctx.api) ? ctx.api : V.api
  }
  function newSession() {
    if (busy) return
    busy = true
    Promise.resolve(apiOf().tool('session_new', { focus: 'index' }, { write: true, timeoutMs: 15000 })).then(function (res) {
      busy = false
      if (res && res.ok) {
        var d = res.data || {}
        toast(d.say || '已新建会话')
        clearField(field)
        if (V.agent && !V.agent.isRunning()) V.agent.reset()
        if (V.screenCtx && V.screenCtx()) V.reload(file)
      } else if (res && res.error && res.error.kind !== 'aborted') {
        toast(V.ui.errorText ? V.ui.errorText(res.error) : (res.error.message || '新建会话失败'))
      }
    }, function (err) {
      busy = false
      console.warn('[v16] home session_new', err && err.message ? err.message : err)
    })
  }
  function switchSession(sid, a) {
    if (!sid) return
    if (a && a.getAttribute('data-current') === '1') {
      toast('已经是当前会话')
      return
    }
    if (busy) return
    busy = true
    Promise.resolve(apiOf().tool('session_switch', { sid: sid }, { write: true, timeoutMs: 15000 })).then(function (res) {
      busy = false
      if (res && res.ok) {
        var d = res.data || {}
        toast(d.note || d.say || '已切换会话')
        clearField(field)
        if (V.agent && !V.agent.isRunning()) V.agent.reset()
        if (V.screenCtx && V.screenCtx()) V.reload(file)
      } else if (res && res.error && res.error.kind !== 'aborted') {
        toast(V.ui.errorText ? V.ui.errorText(res.error) : (res.error.message || '切换会话失败'))
      }
    }, function (err) {
      busy = false
      console.warn('[v16] home session_switch', err && err.message ? err.message : err)
    })
  }

  /* ---------- 统一发送条：先按当前值上色，随后 apply/load 会刷新真实值 ---------- */
  if (V.ui && V.ui.composer) {
    V.ui.composer.paint(layer)
    V.ui.composer.paintAll()
  }

  /* ---------- 工具条角色标记（def apply 往 data-v16-tool 对应按钮里写真实值） ---------- */
  $$('.hm-tool').forEach(function (btn) {
    var role = ''
    if (btn.classList.contains('hm-tool-at')) role = 'at'
    else if (/麦克风/.test(btn.getAttribute('aria-label') || '') || !(btn.textContent || '').trim()) role = 'mic'
    else {
      var t = (btn.textContent || '').trim()
      if (t === '模式') role = 'mode'
      else if (t === '权限') role = 'perm'
      else if (t === '模型') role = 'model'
    }
    if (role) btn.setAttribute('data-v16-tool', role)
  })

  function toggleAt(btn) {
    if (!field) return
    var trimmed = (field.textContent || '').replace(/\s+$/, '')
    var on = trimmed.charAt(trimmed.length - 1) !== '@'
    if (on) field.appendChild(document.createTextNode('@'))
    else stripLastAt(field)
    btn.classList.toggle('v16-on', on)
    btn.setAttribute('aria-pressed', on ? 'true' : 'false')
    try { field.focus(); caretEnd(field) } catch (e) {}
  }

  /* ---------- 点击委托（会话 / 工作区 / 新建 / 工具条 / 发送） ---------- */
  layer.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null
    if (!t) return
    var el
    if ((el = t.closest('.hm-send'))) {
      e.preventDefault()
      var snapNow = V.agent && V.agent.current ? V.agent.current() : null
      if (snapNow && (snapNow.status === 'running' || snapNow.status === 'stopping')) {
        V.agent.stop()
        toast('正在停止当前轮…')
        return
      }
      submit()
      return
    }
    if ((el = t.closest('.hm-add'))) {
      e.preventDefault()
      toggleAt(el)
      return
    }
    if ((el = t.closest('.hm-chip'))) {
      e.preventDefault()
      var chip = el.getAttribute('data-hm-chip') || ''
      if (chip && field) {
        clearField(field)
        field.appendChild(document.createTextNode(chip))
        try { field.focus(); caretEnd(field) } catch (err) {}
      }
      return
    }
    if ((el = t.closest('.hm-new')) || (el = t.closest('.hm-sess-empty'))) {
      e.preventDefault()
      newSession()
      return
    }
    if ((el = t.closest('.hm-sess-retry'))) {
      e.preventDefault()
      if (V.screenCtx && V.screenCtx()) V.reload(file)
      return
    }
    if ((el = t.closest('.hm-sess a[data-session-id]'))) {
      e.preventDefault()
      switchSession(el.getAttribute('data-session-id') || '', el)
      return
    }
    if ((el = t.closest('.hm-ws'))) {
      e.preventDefault()
      var wid = el.getAttribute('data-ws-id') || ''
      var cur = V.ws && V.ws.current ? V.ws.current() : null
      if (cur && wid && cur.id === wid) { V.go('today.html'); return }
      if (!wid) return
      toast('正在切换工作区…')
      Promise.resolve(V.ws.switch(wid)).then(function (res) {
        if (res && res.ok) {
          toast('已切换工作区，进入「' + ((res.data && res.data.current && res.data.current.name) || '工作区') + '」')
          V.go('today.html')
        } else {
          toast('切换工作区失败：' + ((res && res.error && res.error.message) || '请稍后再试'))
        }
      }).catch(function (err) {
        toast('切换工作区失败：' + String((err && err.message) || err || ''))
      })
      return
    }
    if ((el = t.closest('.hm-newws'))) {
      e.preventDefault()
      if (V.ws && V.ws.ensureDialog) V.ws.ensureDialog('create')
      return
    }
    if ((el = t.closest('.hm-tool'))) {
      e.preventDefault()
      e.stopPropagation()
      var role = el.getAttribute('data-v16-tool') || ''
      if (role === 'at') { toggleAt(el); return }
      if (role === 'mic') {
        V.api.tool('asr_status', {}, { timeoutMs: 10000 }).then(function (res) {
          if (!res.ok || !res.data) { toast('语音状态读取失败'); return }
          var d = res.data
          el.classList.add('v16-on')
          toast(d.loaded ? '语音模型已就绪；当前屏暂未接入录音入口' : (d.installed ? '语音模型已安装但未加载；当前屏暂未接入录音入口' : '语音模型未安装，可到设置 → 语音输入安装'))
          window.setTimeout(function () { if (el.isConnected) el.classList.remove('v16-on') }, 1400)
        }).catch(function () { toast('语音状态读取失败') })
        return
      }
      if (role === 'mode' || role === 'perm' || role === 'model') {
        if (V.ui && V.ui.composer) V.ui.composer.open(el, role)
        return
      }
    }
  })

  layer.addEventListener('v16:dispose', function cleanup() {
    if (resetTimer) { window.clearTimeout(resetTimer); resetTimer = 0 }
    busy = false
    sending = false
    try { if (V.ui && V.ui.composer) V.ui.composer.close() } catch (e) { /* noop */ }
    layer.removeEventListener('v16:dispose', cleanup)
  })
})()
