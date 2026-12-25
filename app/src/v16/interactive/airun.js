/* airun · AI 执行（思考搜课）交互：折叠 / 输入坞（真实 mode/perm/effort + ASR 状态）/ 停止与发送 /
   课卡预览（bili_verify+bili_pages）/ 用这门（course_add）/ 全部入库（course_add_many）/ 侧栏会话切换
   事件全部委托在 layer 上；动态渲染由 ScreenDef(airun.ts) 负责 */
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

  /* ---------- 通用：轻量 dialog（用共享 .v16-dialog 样式） ---------- */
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
    return { dlg: dlg, body: body, foot: foot, close: close, setTitle: function (t) { tt.textContent = t } }
  }

  /* ---------- 写操作：needConfirm → 对话框 → confirm:true 重发；blocked/失败如实提示 ---------- */
  function runWrite(name, args, timeoutMs, btn, onDone) {
    if (!active()) return
    if (btn) btn.disabled = true
    api().tool(name, args, { write: true, timeoutMs: timeoutMs || 60000, signal: sig() }).then(function (res) {
      if (btn) btn.disabled = false
      if (!active()) return
      if (res.needConfirm) {
        var m = modal('这一步要改本机')
        m.body.appendChild(VD.ui.el('p', 'v16-dialog-msg', (res.error && res.error.message) || '这个操作需要你确认'))
        m.body.appendChild(VD.ui.el('p', 'v16-dialog-note', '工具：' + name + ' · 参数：' + JSON.stringify(args)))
        var ok = VD.ui.el('button', 'btn btn-primary', '确认执行', { type: 'button' })
        var cancel = VD.ui.el('button', 'btn btn-sec', '算了', { type: 'button' })
        ok.addEventListener('click', function () {
          ok.disabled = true
          cancel.disabled = true
          m.close()
          api().tool(name, args, { write: true, confirm: true, timeoutMs: timeoutMs || 60000, signal: sig() }).then(function (r2) {
            if (!active()) return
            if (!r2.ok) { toast(errText(r2.error)); return }
            onDone(r2)
          })
        })
        cancel.addEventListener('click', m.close)
        m.foot.append(cancel, ok)
        return
      }
      if (!res.ok) {
        toast((res.blocked ? '被挡住了：' : '') + errText(res.error))
        return
      }
      onDone(res)
    })
  }

  function subjectArg() {
    var c = ctx()
    var ids = c && c.ws && c.ws.subject_ids ? c.ws.subject_ids : []
    return ids.length === 1 ? ids[0] : undefined
  }

  function afterWrite() {
    try { VD.invalidate('base') } catch (e) {}
    if (active()) VD.reload(window.__v16File)
  }

  /* ---------- 预览：bili_verify + bili_pages（真实回执，失败给 reason） ---------- */
  function preview(bvid, title, btn) {
    if (!bvid) { toast('这条结果没有 BV 号'); return }
    if (!active()) return
    if (btn) btn.disabled = true
    Promise.all([
      api().tool('bili_verify', { bvid: bvid }, { timeoutMs: 30000, signal: sig() }),
      api().tool('bili_pages', { bvid: bvid, limit: 60 }, { timeoutMs: 30000, signal: sig() })
    ]).then(function (arr) {
      if (btn) btn.disabled = false
      if (!active()) return
      var v = arr[0], p = arr[1]
      var m = modal('预览 · ' + (title || bvid))
      if (!v.ok) {
        m.body.appendChild(VD.ui.el('p', 'v16-dialog-msg', '核对没通过：' + errText(v.error)))
        var reason = v.data && (v.data.reason || v.data.error)
        if (reason) m.body.appendChild(VD.ui.el('p', 'v16-dialog-note', String(reason)))
      } else {
        var d = v.data || {}
        var lines = [
          '标题：' + (d.title || title || bvid),
          'UP：' + (d.up || '—'),
          '分集：' + (d.pages != null ? d.pages : '—') + ' P · 总时长 ' + (d.hours != null ? d.hours + ' 小时' : '—'),
          '核对：' + (d.ok ? '分集数与总时长对得上' : (d.reason || '对不上'))
        ]
        lines.forEach(function (t) { m.body.appendChild(VD.ui.el('p', 'v16-dialog-msg', t)) })
      }
      if (p.ok && p.data && Array.isArray(p.data.pages) && p.data.pages.length) {
        m.body.appendChild(VD.ui.el('p', 'v16-dialog-note', '分集表（共 ' + (p.data.total || p.data.pages.length) + ' 集 · ' + (p.data.total_min || '—') + ' 分钟）'))
        var list = VD.ui.el('div', 'v16-dialog-list')
        p.data.pages.slice(0, 8).forEach(function (pg) {
          var row = VD.ui.el('div', 'v16-dialog-row')
          row.appendChild(VD.ui.el('span', 'v16-dialog-row-t', 'P' + (pg.p != null ? pg.p : '?') + ' · ' + (pg.t || '（无标题）')))
          row.appendChild(VD.ui.el('span', 'v16-dialog-row-m', (pg.min != null ? pg.min + ' 分钟' : '—')))
          list.appendChild(row)
        })
        m.body.appendChild(list)
        var more = (p.data.total || 0) - Math.min(8, p.data.pages.length)
        if (more > 0) m.body.appendChild(VD.ui.el('p', 'v16-dialog-note', '还有 ' + more + ' 集没列出来'))
      } else if (!p.ok) {
        m.body.appendChild(VD.ui.el('p', 'v16-dialog-note', '分集表没取到：' + errText(p.error)))
      }
      var close = VD.ui.el('button', 'btn btn-primary', '知道了', { type: 'button' })
      close.addEventListener('click', m.close)
      m.foot.appendChild(close)
    })
  }

  /* ---------- 折叠：思考块 / 工具结果面板（状态记在 layer 上，重绘不丢） ---------- */
  layer.addEventListener('click', function (e) {
    var t = e.target
    var col = t && t.closest ? t.closest('.ar-collapse') : null
    if (col && layer.contains(col)) {
      var lbl = col.querySelector('span')
      if (col.closest('.ar-think')) {
        var think = col.closest('.ar-think')
        var on = think.classList.toggle('v16-collapsed')
        layer.__v16ArThinkCollapsed = on
        col.setAttribute('aria-expanded', on ? 'false' : 'true')
        if (lbl) lbl.textContent = on ? '展开' : '收起'
      } else if (col.closest('.ar-tool')) {
        var thread = col.closest('.ar-thread')
        if (thread) {
          var on2 = thread.classList.toggle('v16-collapsed')
          col.setAttribute('aria-expanded', on2 ? 'false' : 'true')
          if (lbl) lbl.textContent = on2 ? '展开' : '收起'
        }
      }
      return
    }

    var actEl = t && t.closest ? t.closest('[data-v16-act]') : null
    if (actEl && layer.contains(actEl)) {
      var act = actEl.getAttribute('data-v16-act')
      if (act === 'preview') { preview(actEl.getAttribute('data-bvid'), actEl.getAttribute('data-title'), actEl); return }
      if (act === 'use') {
        var bv = actEl.getAttribute('data-bvid')
        var nm = actEl.getAttribute('data-title')
        if (!bv) { toast('这条结果没有 BV 号'); return }
        var args = { bvid: bv, name: nm || '' }
        var subj = subjectArg()
        if (subj) args.subject = subj
        runWrite('course_add', args, 60000, actEl, function (res) {
          toast((res.data && res.data.say) || '已入库')
          afterWrite()
        })
        return
      }
      if (act === 'all') {
        var cur = layer.__v16AirunCourses
        if (!cur || !cur.items || !cur.items.length) { toast('还没有可入库的课程'); return }
        var items = cur.items.slice(0, 8).map(function (it) { return { bvid: it.bvid, name: it.title } })
        var margs = { items: items }
        var subj2 = subjectArg()
        if (subj2) margs.subject = subj2
        runWrite('course_add_many', margs, 120000, actEl, function (res) {
          var d = res.data || {}
          var m = modal('批量入库结果')
          m.body.appendChild(VD.ui.el('p', 'v16-dialog-msg', String(d.say || ('入库了 ' + (d.added || 0) + ' 门，失败 ' + (d.failed || 0) + ' 门'))))
          if (Array.isArray(d.failed_detail) && d.failed_detail.length) {
            var list = VD.ui.el('div', 'v16-dialog-list')
            d.failed_detail.forEach(function (f) {
              var row = VD.ui.el('div', 'v16-dialog-row')
              row.appendChild(VD.ui.el('span', 'v16-dialog-row-t', String(f.name || f.bvid || '')))
              row.appendChild(VD.ui.el('span', 'v16-dialog-row-m', String(f.why || '原因没拿到')))
              list.appendChild(row)
            })
            m.body.appendChild(list)
          }
          var close = VD.ui.el('button', 'btn btn-primary', '知道了', { type: 'button' })
          close.addEventListener('click', function () { m.close(); afterWrite() })
          m.foot.appendChild(close)
        })
        return
      }
      if (act === 'go-chat') { VD.go('chat.html'); return }
      if (act === 'go-home') { VD.go('home.html'); return }
      if (act === 'go-aiask') { VD.go('aiask.html'); return }
      if (act === 'go-aiconfirm') { VD.go('aiconfirm.html'); return }
      if (act === 'go-aioffline') { VD.go('aioffline.html'); return }
      return
    }

    var sess = t && t.closest ? t.closest('a[data-v16-sid]') : null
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

  /* ---------- 输入坞：@ / 模式 / 权限 / 模型 / 麦克风（与首页、问点墨共用同一套工具） ---------- */
  var field = $('.ar-field')
  var toolsRoot = $('.ar-tools')
  if (toolsRoot) {
    $$('.ar-toolbtn', toolsRoot).forEach(function (btn) {
      var role = btn.getAttribute('data-v16-tool') || ''
      var txt = (btn.textContent || '').trim()
      if (!role) {
        if (btn.classList.contains('ar-tool-at')) role = 'at'
        else if (/麦克风/.test(btn.getAttribute('aria-label') || '') || !txt) role = 'mic'
        else if (txt === '模式') role = 'mode'
        else if (txt === '权限') role = 'perm'
        else if (txt === '模型') role = 'model'
      }
      if (!role) return
      btn.setAttribute('data-v16-tool', role)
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
      } else if (role === 'mode' || role === 'perm' || role === 'model') {
        btn.addEventListener('click', function (e) {
          e.preventDefault()
          e.stopPropagation()
          if (VD.ui && VD.ui.composer) VD.ui.composer.open(btn, role)
        })
      }
    })
    if (VD.ui && VD.ui.composer) {
      VD.ui.composer.paint(layer)
      VD.ui.composer.paintAll()
    }
  }

  /* ---------- 停止 / 发送（红色圆钮：跑着=停，空闲=发） ---------- */
  var stopBtn = $('.ar-stop')
  if (stopBtn) {
    stopBtn.addEventListener('click', function (e) {
      e.preventDefault()
      if (!active()) return
      if (VD.agent.isRunning() || layer.__v16AirunRunning) {
        stopBtn.disabled = true
        VD.agent.stop().then(function () {
          stopBtn.disabled = false
          if (!active()) return
          if (VD.agent.isRunning()) { toast('还没停下来，稍等或再点一次'); return }
          VD.go('aistop.html')
        })
        return
      }
      var text = field ? (field.textContent || '').replace(/\s+/g, ' ').trim() : ''
      if (!text) { toast('先在输入框里写一句要做什么'); return }
      if (field) field.textContent = ''
      VD.agent.start({ text: text, focus: 'airun', context: { page: 'airun.html' } }, { screen: 'airun' }).catch(function () {})
    })
  }

  makeEditable(field, '输入')
})()
