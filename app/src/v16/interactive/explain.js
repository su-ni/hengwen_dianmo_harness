/* explain · 讲题（已接真实后端）：讲得对/讲错了 → rate_explain 真实投票；判断选项保留点选；依据出处按真实引用跳转 */
(function () {
  'use strict'

  var V = window.V16Data
  if (!V) return
  var file = window.__v16File || 'explain.html'
  var layer = V.currentLayer(file)
  if (!layer || layer.dataset.v16Explain === '1') return
  layer.dataset.v16Explain = '1'

  function $(s, r) { return (r || layer).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || layer).querySelectorAll(s)) }
  function toast(msg) { try { V.ui.toast(msg) } catch (e) { /* noop */ } }
  function errText(err) { try { return V.ui.errorText(err) } catch (e) { return '操作没成功' } }
  function state() {
    try { return V.state(file) || layer.__v16State || null } catch (e) { return layer.__v16State || null }
  }
  function ctx() { try { return V.screenCtx(file) } catch (e) { return null } }
  function api() { var c = ctx(); return c && c.api ? c.api : V.api }
  function signal() { var c = ctx(); return c && c.signal ? c.signal : undefined }

  /* ---------- 03 判断：选项块点选（纯前端选中态，不落库） ---------- */
  function toggleOpt(opt) {
    var opts = $$('.ex-opts .ex-opt')
    var b = opt.querySelector('b')
    var k = (b && b.textContent || '').trim().charAt(0)
    var on = !opt.classList.contains('sel')
    opts.forEach(function (x) {
      var xb = x.querySelector('b')
      var xk = (xb && xb.textContent || '').trim().charAt(0)
      var sel = on && xk === k
      x.classList.toggle('sel', sel)
      x.setAttribute('aria-pressed', sel ? 'true' : 'false')
    })
  }

  /* ---------- 讲得对 / 讲错了：rate_explain 真实写入 ---------- */
  function vote(btn) {
    var s = state()
    if (!s || !s.found) { toast('这道题还没讲成，暂时不能投票'); return }
    if (btn.disabled) return
    if (btn.dataset.v16Busy === '1') return
    var source = (s.params && s.params.source) || (s.doc && s.doc.source) || ''
    var ref = (s.params && s.params.ref) || (s.doc && s.doc.ref) || ''
    if (!source || !ref) { toast('缺少题源信息，投不了票'); return }
    var up = (btn.textContent || '').indexOf('讲得对') >= 0
    btn.dataset.v16Busy = '1'
    api().tool('rate_explain', { source: source, ref: ref, up: up, down: !up }, { write: true, signal: signal() }).then(function (res) {
      delete btn.dataset.v16Busy
      if (!res.ok) { if (res.error && res.error.kind === 'aborted') return; toast((res.data && res.data.error) || errText(res.error)); return }
      var d = res.data || {}
      $$('.ex-fb .btn').forEach(function (b) {
        b.classList.remove('on')
        b.setAttribute('aria-pressed', 'false')
        b.style.background = ''
        b.style.color = ''
      })
      btn.classList.add('on')
      btn.setAttribute('aria-pressed', 'true')
      btn.style.background = up ? '#2F7D5A' : '#B3261E'
      btn.style.color = '#fff'
      var votes = $('.ex-fb-votes')
      if (votes) {
        var u = d.votes_up != null ? Number(d.votes_up) : 0
        var dn = d.votes_down != null ? Number(d.votes_down) : 0
        votes.textContent = '赞 ' + u + ' · 踩 ' + dn
      }
      toast(d.say || '已记录这次反馈')
    })
  }

  function onLayerClick(e) {
    var t = e.target
    if (!t || !t.closest) return
    var opt = t.closest('.ex-opts .ex-opt')
    if (opt) {
      e.preventDefault()
      e.stopPropagation()
      toggleOpt(opt)
      return
    }
    var fb = t.closest('.ex-fb .btn')
    if (fb) {
      e.preventDefault()
      e.stopPropagation()
      vote(fb)
      return
    }
    var a = t.closest('a[data-v16-go]')
    if (a) {
      if (a.getAttribute('data-v16-disabled') === '1') { e.preventDefault(); e.stopPropagation(); return }
      var target = a.getAttribute('data-v16-go')
      var params = {}
      ;['subject', 'source', 'ref', 'lesson_id', 'chosen', 'scope'].forEach(function (k) {
        var v = a.getAttribute('data-' + k)
        if (v) params[k] = v
      })
      e.preventDefault()
      e.stopPropagation()
      V.go(target, params)
    }
  }

  function onLayerKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return
    var t = e.target
    if (!t || !t.closest) return
    if (t.closest('a, button')) return
    var opt = t.closest('.ex-opts .ex-opt')
    if (opt) { e.preventDefault(); toggleOpt(opt) }
  }

  /* 让真实 .ex-opt 可键盘聚焦（apply 重建后会重新补） */
  function markFocusable() {
    $$('.ex-opts .ex-opt').forEach(function (o) {
      if (!o.hasAttribute('tabindex')) {
        o.setAttribute('role', 'button')
        o.setAttribute('tabindex', '0')
        o.setAttribute('aria-pressed', o.classList.contains('sel') ? 'true' : 'false')
      }
    })
  }
  layer.addEventListener('v16:data', markFocusable)

  layer.addEventListener('click', onLayerClick)
  layer.addEventListener('keydown', onLayerKey)

  function cleanup() {
    layer.removeEventListener('click', onLayerClick)
    layer.removeEventListener('keydown', onLayerKey)
    layer.removeEventListener('v16:data', markFocusable)
    layer.removeEventListener('v16:dispose', cleanup)
  }
  layer.addEventListener('v16:dispose', cleanup)
})()
