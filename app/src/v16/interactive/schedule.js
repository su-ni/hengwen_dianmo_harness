/* schedule · 课表交互：日列选中、真实跳转（classroom 带 lesson_id）、设置入口、重排（plan_set_budget）、旧全局设置写入当前工作区 */
(function () {
  'use strict'
  var V = window.V16Data
  if (!V) return
  var file = window.__v16File
  var layer = V.currentLayer(file)
  if (!layer) return
  var host = layer.querySelector('.mv-full-page, main.page') || layer
  if (host.getAttribute('data-v16-int') === 'schedule') return
  host.setAttribute('data-v16-int', 'schedule')

  function $(s, r) { return (r || host).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || host).querySelectorAll(s)) }
  function st() { return (V.state ? V.state(file) : null) || layer.__v16State || null }
  function apiOf() {
    var ctx = V.screenCtx ? V.screenCtx() : null
    return (ctx && ctx.api) ? ctx.api : V.api
  }

  var note = null
  var noteTimer = 0
  function toast(msg) {
    if (!note || !note.isConnected) {
      note = document.createElement('div')
      note.className = 'v16-note'
      note.setAttribute('role', 'status')
      note.setAttribute('aria-live', 'polite')
      host.appendChild(note)
    }
    note.textContent = msg
    note.classList.add('on')
    window.clearTimeout(noteTimer)
    noteTimer = window.setTimeout(function () { note.classList.remove('on') }, 1800)
  }
  function toastOk(msg) {
    if (V.ui && V.ui.toast) V.ui.toast(msg)
    else toast(msg)
  }
  function setupErr(msg) {
    var elx = $('#sc-setup-err')
    if (elx) elx.textContent = msg || ''
  }

  /* ---------- 周切换：只有当前周有数据源（上一周 / 下一周禁用并说明） ---------- */
  var sumHead = $('.sc-sum-head')
  if (sumHead && !$('.sc-week')) {
    var weekWrap = document.createElement('span')
    weekWrap.className = 'sc-week'
    weekWrap.setAttribute('role', 'group')
    weekWrap.setAttribute('aria-label', '周切换')
    ;[[-1, '上一周', '历史周暂无数据'], [0, '本周', ''], [1, '下一周', '排程只算未来 7 天，未接更长周数据']].forEach(function (it) {
      var b = document.createElement('button')
      b.type = 'button'
      b.className = 'sc-week-b' + (it[0] === 0 ? ' on' : '')
      b.setAttribute('data-week', String(it[0]))
      b.setAttribute('aria-pressed', it[0] === 0 ? 'true' : 'false')
      b.textContent = it[1]
      if (it[0] !== 0) {
        b.disabled = true
        b.setAttribute('aria-disabled', 'true')
        b.title = it[2]
      } else {
        b.title = '当前周（排程只算未来 7 天）'
      }
      weekWrap.appendChild(b)
    })
    sumHead.appendChild(weekWrap)
  }

  /* ---------- 重排（plan_set_budget，PERM_CONFIRM 需确认） ---------- */
  var replanBusy = false
  function doReplanTool(btn, args, confirm) {
    var opts = { write: true, timeoutMs: 30000 }
    if (confirm) opts.confirm = true
    return Promise.resolve(apiOf().tool('plan_set_budget', args, opts)).then(function (res) {
      if (res && res.ok) {
        replanBusy = false
        btn.disabled = false
        var d = res.data || {}
        toastOk(d.say || d.note || '已按当前设置重排')
        setupErr('')
        if (V.screenCtx && V.screenCtx()) V.reload(file)
        return
      }
      if (res && res.needConfirm) {
        var msg = (res.error && res.error.message) || '这一步会改本机设置（计划/预算），确认执行？'
        var ok = false
        try { ok = window.confirm(msg + '\n\n工具：plan_set_budget\n参数：' + JSON.stringify(args)) } catch (e) { ok = false }
        if (!ok) {
          replanBusy = false
          btn.disabled = false
          toast('已取消重排')
          return
        }
        doReplanTool(btn, args, true)
        return
      }
      replanBusy = false
      btn.disabled = false
      var err = res && res.error ? V.ui.errorText(res.error) : '重排没成功'
      toast(err)
      setupErr(err)
    }, function (err) {
      replanBusy = false
      btn.disabled = false
      console.warn('[v16] schedule replan', err && err.message ? err.message : err)
      toast('重排请求失败')
    })
  }
  function replan(btn) {
    if (replanBusy) return
    var s = st()
    var plan = s && s.plan ? s.plan : null
    if (!plan || !plan.set) {
      toast('先设置考试日期和每日时长')
      if (V.ws && V.ws.ensureDialog) V.ws.ensureDialog('exam')
      return
    }
    var args = {
      exam_date: plan.exam_date || null,
      minutes_per_day: plan.minutes_per_day != null ? Number(plan.minutes_per_day) : null,
      vocab_minutes: plan.vocab_minutes != null ? Number(plan.vocab_minutes) : null
    }
    if (Array.isArray(plan.per_subject) && plan.per_subject.length) {
      args.per_subject = plan.per_subject.map(function (x) {
        return { subject: x.subject || x.subject_id, lessons_per_day: Number(x.lessons_per_day) || 1 }
      })
    }
    replanBusy = true
    btn.disabled = true
    setupErr('')
    doReplanTool(btn, args, false)
  }

  /* ---------- 旧全局设置 → 显式写入当前工作区（只写工作区，不改 kv） ---------- */
  var copyBusy = false
  function copyLegacy(btn) {
    if (copyBusy) return
    var s = st()
    var lp = s && s.legacy ? s.legacy : null
    if (!lp || (!lp.exam_date && lp.minutes_per_day == null)) {
      toast('没有可写入的旧全局设置')
      return
    }
    if (!V.ws || !V.ws.updateCurrent) return
    copyBusy = true
    btn.disabled = true
    setupErr('')
    Promise.resolve(V.ws.updateCurrent({
      exam_date: lp.exam_date || null,
      minutes_per_day: lp.minutes_per_day != null ? Number(lp.minutes_per_day) : null
    })).then(function (res) {
      copyBusy = false
      btn.disabled = false
      if (res && res.ok) {
        toastOk('已写入当前工作区')
      } else {
        var err = res && res.error ? V.ui.errorText(res.error) : '写入失败'
        setupErr(err)
        toast(err)
      }
    }, function (err) {
      copyBusy = false
      btn.disabled = false
      console.warn('[v16] schedule legacy copy', err && err.message ? err.message : err)
    })
  }

  /* ---------- 点击委托 ---------- */
  layer.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null
    if (!t) return

    var setA = t.closest('.sc-set')
    if (setA && layer.contains(setA)) {
      e.preventDefault()
      if (V.ws && V.ws.ensureDialog) V.ws.ensureDialog('exam')
      return
    }
    var act = t.closest('[data-act]')
    if (act && layer.contains(act)) {
      var a = act.getAttribute('data-act') || ''
      if (a === 'open-exam') {
        e.preventDefault()
        if (V.ws && V.ws.ensureDialog) V.ws.ensureDialog('exam')
        return
      }
      if (a === 'legacy-copy') {
        e.preventDefault()
        copyLegacy(act)
        return
      }
    }
    var re = t.closest('.sc-re')
    if (re && layer.contains(re)) {
      e.preventDefault()
      replan(re)
      return
    }
    var go = t.closest('[data-go-page]')
    if (go && layer.contains(go)) {
      e.preventDefault()
      var page = go.getAttribute('data-go-page') || ''
      if (!page) return
      var params = {}
      var lid = go.getAttribute('data-go-lesson')
      if (lid) params.lesson_id = lid
      V.go(page, params)
      return
    }

    var col = t.closest('.sc-board .sc-col')
    if (col && layer.contains(col)) {
      if (t.closest('a,button')) return
      var cols = $$('.sc-board .sc-col')
      cols.forEach(function (c) { c.classList.toggle('is-pick', c === col) })
      var wd = $('.sc-wd', col)
      var date = $('.sc-date', col)
      var min = $('.sc-daymin', col)
      toast('已选 ' + (wd ? wd.textContent.trim() : '') + ' ' + (date ? date.textContent.trim() : '') + ' · ' + (min ? min.textContent.trim() : '—'))
    }
  })

  layer.addEventListener('v16:dispose', function cleanup() {
    window.clearTimeout(noteTimer)
    layer.removeEventListener('v16:dispose', cleanup)
  })
})()
