/* aiask · AI 提问卡交互：关闭卡片 / 选项（单选·多选·多问）/ 自己写（日期类选项才做 YYYY-MM-DD 校验）/
   发出去（拼文本 → agent.start）/ 输入坞（真实 mode/perm/effort + ASR 状态）/ 侧栏会话切换 */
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

  /* ---------- 提问卡：收集 / 校验 / 文案 ---------- */
  function groupsMeta() {
    return Array.isArray(layer.__v16AskMeta) ? layer.__v16AskMeta : []
  }
  function groupHasDate(gid) {
    var opts = $$('.ask-opt[data-gid="' + gid + '"]')
    for (var i = 0; i < opts.length; i++) {
      var lb = opts[i].getAttribute('data-label') || opts[i].getAttribute('data-value') || ''
      if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(lb.trim())) return true
    }
    return false
  }
  function collect() {
    var meta = groupsMeta()
    var n = meta.length
    if (!n) {
      // 没有 meta 时按 DOM 里出现的 gid 推断
      var gids = {}
      $$('.ask-opt[data-gid], .ask-write-in[data-gid]').forEach(function (el) { gids[el.getAttribute('data-gid')] = 1 })
      n = Object.keys(gids).length
    }
    var out = []
    for (var g = 0; g < n; g++) {
      var opts = $$('.ask-opt[data-gid="' + g + '"]')
      var sel = []
      opts.forEach(function (b) {
        if (b.classList.contains('v16-on')) {
          sel.push({ value: b.getAttribute('data-value') || '', label: b.getAttribute('data-label') || b.textContent || '' })
        }
      })
      var inp = $('.ask-write-in[data-gid="' + g + '"]')
      var written = inp ? String(inp.value || '').trim() : ''
      var dateOnly = groupHasDate(g)
      var badDate = !!(written && dateOnly && !/^\d{4}-\d{1,2}-\d{1,2}$/.test(written))
      out.push({ gid: g, selected: sel, written: written, dateOnly: dateOnly, badDate: badDate, multi: !!(meta[g] && meta[g].multi) })
    }
    return out
  }

  function updateLeft() {
    var card = $('.ask-card')
    if (!card) return
    var left = $('.ask-left', card)
    var leftTx = left ? $('span', left) : null
    var ans = collect()
    if (!ans.length) return
    var unanswered = 0
    var badDate = false
    ans.forEach(function (a) {
      if (!a.selected.length && !a.written) unanswered += 1
      if (a.badDate) badDate = true
    })
    var text = ''
    if (badDate) text = '日期格式 YYYY-MM-DD'
    else if (ans.length === 1) {
      var a = ans[0]
      if (a.selected.length) text = a.multi ? '已选 ' + a.selected.length + ' 项' : '已选 ' + (a.selected[0].label || a.selected[0].value)
      else if (a.written) text = '已填 ' + a.written
      else text = '还有 1 个没答'
    } else {
      text = unanswered > 0 ? '还有 ' + unanswered + ' 个没答' : '都答好了（' + ans.length + ' 问）'
    }
    if (leftTx) leftTx.textContent = text
    if (left) left.classList.toggle('v16-on', unanswered === 0 && !badDate)
  }

  function buildAnswerText() {
    var ans = collect()
    var parts = []
    ans.forEach(function (a, i) {
      var bits = []
      if (a.selected.length) {
        bits.push(a.selected.map(function (s) { return s.value || s.label }).join('、'))
      }
      if (a.written) bits.push(a.written)
      if (!bits.length) return
      var val = bits.join('；')
      if (ans.length > 1) {
        var qEl = $('.ask-grp-q[data-gid="' + i + '"]')
        var qt = qEl ? String(qEl.textContent || '').replace(/^\s*\d+[.、]\s*/, '').trim() : ''
        parts.push(qt ? qt + '：' + val : val)
      } else {
        parts.push(val)
      }
    })
    return parts.join('\n')
  }

  function submitAsk(btn) {
    if (!active()) return
    var ans = collect()
    var bad = ans.some(function (a) { return a.badDate })
    if (bad) { toast('日期格式要写成 YYYY-MM-DD'); return }
    var text = buildAnswerText().trim()
    if (!text) { toast('还没答：先选一个或写一句'); return }
    if (btn) btn.disabled = true
    VD.agent.start({ text: text, focus: 'aiask', context: { page: 'aiask.html' } }, { screen: 'aiask' }).catch(function () {})
  }

  /* ---------- 委托：关闭 / 选项 / 输入 / 按钮 / 会话 ---------- */
  layer.addEventListener('click', function (e) {
    var t = e.target
    if (!t || !t.closest) return

    var closeBtn = t.closest('.ask-close')
    if (closeBtn && layer.contains(closeBtn)) {
      var card = closeBtn.closest('.ask-card')
      if (card) card.classList.add('v16-closed')
      closeBtn.setAttribute('aria-expanded', 'false')
      return
    }

    var opt = t.closest('.ask-opt')
    if (opt && layer.contains(opt)) {
      var gid = opt.getAttribute('data-gid') || '0'
      var meta = groupsMeta()
      var multi = !!(meta[Number(gid)] && meta[Number(gid)].multi)
      if (multi) {
        var on = opt.classList.toggle('v16-on')
        opt.setAttribute('aria-pressed', on ? 'true' : 'false')
      } else {
        $$('.ask-opt[data-gid="' + gid + '"]').forEach(function (o) {
          o.classList.remove('v16-on')
          o.setAttribute('aria-pressed', 'false')
        })
        opt.classList.add('v16-on')
        opt.setAttribute('aria-pressed', 'true')
      }
      var inp = $('.ask-write-in[data-gid="' + gid + '"]')
      if (inp && inp.value) {
        inp.value = ''
        var wr = inp.closest('.ask-write')
        if (wr) wr.classList.remove('v16-on')
      }
      updateLeft()
      return
    }

    var actEl = t.closest('[data-v16-act]')
    if (actEl && layer.contains(actEl)) {
      var act = actEl.getAttribute('data-v16-act')
      if (act === 'submit-ask') { submitAsk(actEl); return }
      if (act === 'go-chat') { VD.go('chat.html'); return }
      if (act === 'go-home') { VD.go('home.html'); return }
      if (act === 'go-aiconfirm') { VD.go('aiconfirm.html'); return }
      if (act === 'go-aioffline') { VD.go('aioffline.html'); return }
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

  layer.addEventListener('input', function (e) {
    var inp = e.target
    if (!inp || !inp.classList || !inp.classList.contains('ask-write-in')) return
    var gid = inp.getAttribute('data-gid') || '0'
    var v = String(inp.value || '').trim()
    var wr = inp.closest('.ask-write')
    if (v) {
      $$('.ask-opt[data-gid="' + gid + '"]').forEach(function (o) {
        o.classList.remove('v16-on')
        o.setAttribute('aria-pressed', 'false')
      })
    }
    if (wr) wr.classList.toggle('v16-on', !!v)
    updateLeft()
  })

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

  /* ---------- 输入坞：@ / 模式 / 权限 / 模型（effort） / 麦克风 ---------- */
  var field = $('.ask-field')
  var toolsRoot = $('.ask-tools')
  if (toolsRoot) {
    $$('.ask-tool', toolsRoot).forEach(function (btn) {
      var role = ''
      var txt = (btn.textContent || '').trim()
      if (btn.classList.contains('ask-tool-at')) role = 'at'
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

  /* ---------- 输入坞发送：把输入框的话当新一轮发出去 ---------- */
  var sendBtn = $('.ask-sendbtn')
  if (sendBtn) {
    sendBtn.addEventListener('click', function (e) {
      e.preventDefault()
      if (!active()) return
      var text = field ? (field.textContent || '').replace(/\s+/g, ' ').trim() : ''
      if (!text) { toast('先在输入框里写一句'); return }
      if (field) field.textContent = ''
      VD.agent.start({ text: text, focus: 'aiask', context: { page: 'aiask.html' } }, { screen: 'aiask' }).catch(function () {})
    })
  }

  /* 数据落地后同步一次底部提示（真实 ask 重建了选项） */
  layer.addEventListener('v16:data', function () { try { updateLeft() } catch (e) {} })

  makeEditable(field, '输入')
})()
