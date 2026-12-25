/* aiintake · AI 执行（核时长入库）交互：折叠回执 / 科目胶囊选择 / 分集选中 / 入库（toolRun 真实三步）/
   重新核验 / 输入坞（真实 mode/perm/effort + ASR 状态）/ 侧栏会话切换 */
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

  function modal(title) {
    var dlg = document.createElement('dialog')
    dlg.className = 'v16-dialog'
    var head = VD.ui.el('div', 'v16-dialog-head')
    var tt = VD.ui.el('b', 'v16-dialog-title', title)
    var x = VD.ui.el('button', 'v16-dialog-x', '×', { type: 'button', 'aria-label': '关闭' })
    head.append(tt, x)
    var body = VD.ui.el('div', 'v16-dialog-body')
    var foot = VD.ui.el('div', 'v16-dialog-foot')
    dlg.append(head, body, foot)
    var closed = false
    function close() {
      if (closed) return
      closed = true
      try { if (dlg.open) dlg.close() } catch (e) {}
      try { dlg.remove() } catch (e) {}
    }
    x.addEventListener('click', close)
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close() })
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close() })
    layer.appendChild(dlg)
    try { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '') } catch (e) { dlg.setAttribute('open', '') }
    return { dlg: dlg, body: body, foot: foot, close: close }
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

  /* ---------- 折叠：核过回执 ---------- */
  var collapseBtn = $('.ai-tool .ai-collapse')
  if (collapseBtn) {
    var lbl = collapseBtn.querySelector('span')
    collapseBtn.setAttribute('aria-expanded', 'true')
    collapseBtn.addEventListener('click', function () {
      var thread = $('.ai-thread')
      if (!thread) return
      var col = thread.classList.toggle('v16-collapsed')
      collapseBtn.setAttribute('aria-expanded', col ? 'false' : 'true')
      if (lbl) lbl.textContent = col ? '展开' : '收起'
    })
  }

  /* ---------- 入库：toolRun 真实三步进度；needConfirm → 对话框 → confirm:true ---------- */
  function markSteps(n, msg) {
    $$('.ai-step').forEach(function (st, i) {
      var idx = i + 1
      if (idx < n) st.classList.add('done')
      else if (idx === n) {
        var em = st.querySelector('.ai-step-tx em')
        if (em && msg) em.textContent = String(msg)
      }
    })
  }

  function finishPatch(added) {
    layer.__v16AiintakeAdded = added || null
    var p1 = api().get('/api/today/overview', { query: { days: 70 }, signal: sig(), timeoutMs: 15000 })
    var p2 = api().tool('get_current_lesson', {}, { signal: sig() })
    var p3 = api().tool('review_today', { limit: 20 }, { signal: sig() })
    Promise.all([p1, p2, p3]).then(function (arr) {
      if (!active()) return
      try {
        layer.dispatchEvent(new CustomEvent('v16:aiintake-patch', {
          detail: {
            added: added || null,
            overview: arr[0].ok ? arr[0].data : null,
            current: arr[1].ok ? arr[1].data : null,
            review: arr[2].ok ? arr[2].data : null,
          },
        }))
      } catch (e) {}
    })
  }

  function doAdd(btn) {
    if (!active()) return
    var bvid = layer.__v16AiintakeBvid || ''
    var title = layer.__v16AiintakeTitle || ''
    if (!bvid) { toast('没有待入库的课程'); return }
    if (!layer.__v16AiintakeVerifyOk) { toast('这门课还没核过，不能入库'); return }
    var subject = layer.__v16AiintakeSubjectId || ''
    var args = { bvid: bvid, name: title }
    if (subject) args.subject = subject
    if (btn) btn.disabled = true
    var handlers = { onStep: function (ev) { if (active()) markSteps(Number(ev.n || 0), ev.msg) } }
    api().toolRun('course_add', args, { write: true, timeoutMs: 90000, signal: sig(), handlers: handlers }, sig()).then(function (res) {
      if (!active()) return
      if (res.needConfirm) {
        if (btn) btn.disabled = false
        var m = modal('这一步要改本机')
        m.body.appendChild(VD.ui.el('p', 'v16-dialog-msg', (res.error && res.error.message) || '入库会写本机课程库，需要你确认'))
        m.body.appendChild(VD.ui.el('p', 'v16-dialog-note', '工具：course_add · 参数：' + JSON.stringify(args)))
        var ok = VD.ui.el('button', 'btn btn-primary', '确认入库', { type: 'button' })
        var cancel = VD.ui.el('button', 'btn btn-sec', '算了', { type: 'button' })
        ok.addEventListener('click', function () {
          ok.disabled = true
          cancel.disabled = true
          m.close()
          if (btn) btn.disabled = true
          api().toolRun('course_add', args, { write: true, confirm: true, timeoutMs: 90000, signal: sig(), handlers: handlers }, sig()).then(function (r2) {
            if (btn) btn.disabled = false
            if (!active()) return
            if (!r2.ok) {
              toast((r2.blocked ? '被挡住了：' : '入库没成功：') + errText(r2.error))
              return
            }
            var d = r2.data || {}
            markSteps(4, '')
            toast(String(d.say || '已入库'))
            try { VD.invalidate('base') } catch (e) {}
            finishPatch(d)
          })
        })
        cancel.addEventListener('click', m.close)
        m.foot.append(cancel, ok)
        return
      }
      if (btn) btn.disabled = false
      if (!res.ok) {
        toast((res.blocked ? '被挡住了：' : '入库没成功：') + errText(res.error))
        return
      }
      var d = res.data || {}
      markSteps(4, '')
      toast(String(d.say || '已入库'))
      try { VD.invalidate('base') } catch (e) {}
      finishPatch(d)
    })
  }

  /* ---------- 委托：科目胶囊 / 分集 / 按钮 / 会话 ---------- */
  layer.addEventListener('click', function (e) {
    var t = e.target
    if (!t || !t.closest) return

    var pill = t.closest('.ai-pill')
    if (pill && layer.contains(pill)) {
      var sid = pill.getAttribute('data-v16-subj') || ''
      if (!sid) return
      layer.__v16AiintakeSubjectId = sid
      $$('.ai-pill').forEach(function (p) {
        var on = p === pill
        p.classList.toggle('on', on)
        p.setAttribute('aria-pressed', on ? 'true' : 'false')
        var ic = p.querySelector('.ico')
        if (on && !ic) {
          var sp = document.createElement('span')
          sp.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
          if (sp.firstChild) p.insertBefore(sp.firstChild, p.firstChild)
        } else if (!on && ic) {
          ic.remove()
        }
      })
      var label = (pill.querySelector('span') ? pill.querySelector('span').textContent : pill.textContent) || ''
      var cvLabel = $('.ai-cv-label')
      if (cvLabel) cvLabel.textContent = String(label).trim().slice(0, 2)
      return
    }

    var ep = t.closest('.ai-ep')
    if (ep && layer.contains(ep)) {
      $$('.ai-ep').forEach(function (o) { o.classList.remove('on') })
      ep.classList.add('on')
      return
    }

    var actEl = t.closest('[data-v16-act]')
    if (actEl && layer.contains(actEl)) {
      var act = actEl.getAttribute('data-v16-act')
      if (act === 'add') { doAdd(actEl); return }
      if (act === 'recheck') { if (active()) VD.reload(window.__v16File); return }
      if (act === 'go-airun') { VD.go('airun.html'); return }
      if (act === 'go-search') { VD.go('search.html'); return }
      if (act === 'go-schedule') { VD.go('schedule.html'); return }
      if (act === 'go-aiask') { VD.go('aiask.html'); return }
      return
    }

    var sess = t.closest('a[data-v16-sid]')
    if (sess && layer.contains(sess)) {
      e.preventDefault()
      var ssid = sess.getAttribute('data-v16-sid')
      if (!ssid) return
      api().tool('session_switch', { sid: ssid }, { write: true, signal: sig() }).then(function (res) {
        if (!active()) return
        if (!res.ok) { toast(errText(res.error)); return }
        toast('已切到这条会话')
        VD.reload(window.__v16File)
      })
    }
  })

  /* ---------- 输入坞：@ / 模式 / 权限 / 模型（effort） / 麦克风 ---------- */
  var field = $('.ai-field')
  var toolsRoot = $('.ai-tools')
  if (toolsRoot) {
    $$('.ai-toolbtn', toolsRoot).forEach(function (btn) {
      var role = ''
      var txt = (btn.textContent || '').trim()
      if (btn.classList.contains('ai-tool-at')) role = 'at'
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

  /* ---------- 停止：跑着 → agent.stop 后去 aistop；空闲 → 去 aistop 看停止记录 ---------- */
  var stopBtn = $('.ai-stop')
  if (stopBtn) {
    stopBtn.addEventListener('click', function (e) {
      e.preventDefault()
      if (!active()) return
      if (VD.agent.isRunning()) {
        stopBtn.disabled = true
        VD.agent.stop().then(function () {
          stopBtn.disabled = false
          if (!active()) return
          VD.go('aistop.html')
        })
        return
      }
      VD.go('aistop.html')
    })
  }

  makeEditable(field, '输入')
})()
