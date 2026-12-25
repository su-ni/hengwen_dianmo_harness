/* today · 今日页交互：打卡格（hover 浮标 / 选中 / 最近天数）、五档分布、
   问点墨建议轮换（只轮换 /api/today/advice 返回的 items）、今日打卡按钮 → vocab.html（不做本地 +1）。
   数据全部来自 defs/today.ts apply 后的 state（读 V16Data.state）。 */
(function () {
  'use strict'
  var V = window.V16Data
  if (!V) return
  var file = window.__v16File
  var layer = V.currentLayer(file)
  if (!layer) return
  var host = layer.querySelector('.mv-full-page, main.page') || layer
  if (host.getAttribute('data-v16-int') === 'today') return
  host.setAttribute('data-v16-int', 'today')

  function $(s, r) { return (r || host).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || host).querySelectorAll(s)) }
  function pad2(n) { return (n < 10 ? '0' : '') + n }
  function state() {
    var st = V.state ? V.state(file) : null
    return st || layer.__v16State || null
  }

  /* 动效倍率：micro.css 里 --mv-k 在 mv-slow=4、mv-reduce=0（含系统「减少动态」兜底） */
  function motionK() {
    var raw = (getComputedStyle(document.documentElement).getPropertyValue('--mv-k') || '').trim()
    var k = raw === '' ? NaN : parseFloat(raw)
    if (!isFinite(k)) {
      k = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 0 : 1
    }
    return k
  }

  /* ---------- 轻提示：右下角墨签（操作反馈）/ 顶部墨条（状态变化） ---------- */
  var note = null
  var noteTimer = 0
  function toastNote(msg) {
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

  var toastEl = null, toastTimer = 0
  function toast(msg) {
    if (!toastEl || !toastEl.isConnected) {
      toastEl = document.createElement('div')
      toastEl.className = 'v16-toast'
      toastEl.setAttribute('role', 'status')
      toastEl.setAttribute('aria-live', 'polite')
      host.appendChild(toastEl)
    }
    toastEl.textContent = msg
    toastEl.classList.add('is-on')
    window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(function () { toastEl.classList.remove('is-on') }, 1800)
  }

  function activate(el, fn) {
    el.addEventListener('click', function (e) { e.preventDefault(); fn(e) })
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(e) }
    })
  }

  /* ---------- 打卡 70 格：日期 / 当天记录文案、hover 浮标、点格选中 ---------- */
  var cal = $$('.st-cal i')
  var calCard = $('.st-checkin')
  var calGrid = $('.st-cal')
  var calTip = null, calTipDay = null, calTipMeta = null, calHideTimer = 0
  if (calCard) {
    calTip = document.createElement('div')
    calTip.className = 'st-cal-tip'
    calTip.setAttribute('aria-hidden', 'true')
    calTipDay = document.createElement('b')
    calTipMeta = document.createElement('span')
    calTip.appendChild(calTipDay)
    calTip.appendChild(calTipMeta)
    calCard.appendChild(calTip)
  }

  /* “今天”以页头日期为准（apply 写入真实今天）；取不到用本机今天 */
  function baseDate() {
    var phMeta = $('.ph-meta')
    var dateMatch = phMeta && /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(phMeta.textContent || '')
    if (dateMatch) {
      var d = new Date(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3]))
      if (!isNaN(d.getTime())) return d
    }
    var now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), now.getDate())
  }
  var WEEK = '日一二三四五六'

  function cellRecord(cell) {
    if (cell.classList.contains('today')) return cell.classList.contains('is-done') ? '今天 · 已打卡' : '今天 · 待打卡'
    if (cell.classList.contains('b')) return '有记录 60+ 次'
    if (cell.classList.contains('a')) return '有记录 1–59 次'
    return '无记录'
  }
  function cellDay(cell, i) {
    var base = baseDate()
    var d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - (cal.length - 1 - i))
    return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' 周' + WEEK.charAt(d.getDay())
  }
  function cellLabel(cell, i) {
    return cellDay(cell, i) + ' · ' + cellRecord(cell)
  }
  function setCellAria(cell, i) {
    cell.setAttribute('aria-label', '打卡格 ' + (i + 1) + ' · ' + cellLabel(cell, i))
  }
  function hideCalTip() {
    window.clearTimeout(calHideTimer)
    if (calTip) {
      calTip.classList.remove('is-on')
      calTip.__cell = null
    }
  }
  function showCalTip(cell) {
    if (!calTip || !calCard || !cell) return
    var idx = cal.indexOf(cell)
    if (idx < 0) return
    calTipDay.textContent = cellDay(cell, idx)
    calTipMeta.textContent = cellRecord(cell)
    var cardBox = calCard.getBoundingClientRect()
    var cellBox = cell.getBoundingClientRect()
    if (!cellBox.width || !cardBox.width) return
    var tw = calTip.offsetWidth || 128
    var cx = cellBox.left - cardBox.left + cellBox.width / 2
    var minX = tw / 2 + 8
    var maxX = Math.max(minX, cardBox.width - tw / 2 - 8)
    var x = Math.min(Math.max(cx, minX), maxX)
    calTip.style.left = x.toFixed(1) + 'px'
    calTip.style.top = (cellBox.top - cardBox.top).toFixed(1) + 'px'
    calTip.classList.add('is-on')
    calTip.__cell = cell
  }
  function pickCell(cell) {
    cal.forEach(function (c) { c.classList.toggle('is-pick', c === cell) })
    var idx = cal.indexOf(cell)
    showCalTip(cell)
    if (!cell.matches(':hover') && document.activeElement !== cell) {
      window.clearTimeout(calHideTimer)
      calHideTimer = window.setTimeout(hideCalTip, 1600)
    }
    toastNote('打卡格 ' + (idx + 1) + ' · ' + cellLabel(cell, idx))
  }
  cal.forEach(function (cell, i) {
    cell.setAttribute('role', 'button')
    cell.setAttribute('tabindex', '0')
    setCellAria(cell, i)
    cell.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'touch') return
      window.clearTimeout(calHideTimer)
      showCalTip(cell)
    })
    cell.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'touch') return
      hideCalTip()
    })
    cell.addEventListener('focus', function () { showCalTip(cell) })
    cell.addEventListener('blur', hideCalTip)
    activate(cell, function () { pickCell(cell) })
  })

  /* ---------- 天数切换：7 / 30 / 70 天（真实 days 过滤：只加 is-out） ---------- */
  var tags = $('.st-checkin .st-tags')
  var rangeBtns = []
  var rangeDays = 70
  function applyRangeClasses(n) {
    cal.forEach(function (c, i) { c.classList.toggle('is-out', i < cal.length - n) })
  }
  function applyRange(n, silent) {
    rangeDays = n
    rangeBtns.forEach(function (b) {
      var on = Number(b.getAttribute('data-days')) === n
      b.classList.toggle('on', on)
      b.setAttribute('aria-pressed', on ? 'true' : 'false')
    })
    applyRangeClasses(n)
    hideCalTip()
    if (!silent) toastNote('打卡视图：最近 ' + n + ' 天')
  }
  if (tags) {
    var rangeWrap = document.createElement('span')
    rangeWrap.className = 'st-range'
    rangeWrap.setAttribute('role', 'group')
    rangeWrap.setAttribute('aria-label', '打卡天数')
    ;[7, 30, 70].forEach(function (n) {
      var b = document.createElement('button')
      b.type = 'button'
      b.className = 'st-range-b' + (n === 70 ? ' on' : '')
      b.setAttribute('data-days', String(n))
      b.setAttribute('aria-pressed', n === 70 ? 'true' : 'false')
      b.textContent = n + ' 天'
      b.addEventListener('click', function () { applyRange(n) })
      rangeWrap.appendChild(b)
      rangeBtns.push(b)
    })
    tags.appendChild(rangeWrap)
  }

  /* ---------- 五档分布柱：点柱选中 + 数量 / 累计维度切换（读真实 buckets） ---------- */
  var hist = $('.st-hist')
  var cols = hist ? $$('.st-hist-col', hist) : []
  var dimMode = 'cnt'
  var dimBtns = []

  function bucketCounts() {
    var st = state()
    var ma = st && st.overview && st.overview.mastery
    var b = ma && Array.isArray(ma.buckets) ? ma.buckets : []
    var out = []
    for (var i = 0; i < 5; i++) out.push(Number(b[i]) || 0)
    return out
  }
  function bucketTotal() {
    var st = state()
    var ma = st && st.overview && st.overview.mastery
    var t = ma && Number(ma.total)
    if (t) return t
    return bucketCounts().reduce(function (a, b) { return a + b }, 0)
  }
  function paintDim(silent) {
    dimBtns.forEach(function (b) {
      var on = b.getAttribute('data-dim') === dimMode
      b.classList.toggle('on', on)
      b.setAttribute('aria-pressed', on ? 'true' : 'false')
    })
    var counts = bucketCounts()
    var total = bucketTotal()
    var mx = Math.max.apply(null, counts.concat([1]))
    var cum = 0
    cols.forEach(function (c, i) {
      var bar = $('.st-hist-bar', c)
      if (!bar) return
      if (dimMode === 'sum') {
        cum += counts[i] || 0
        bar.style.height = (total > 0 ? Math.round((cum / total) * 76) : 2) + 'px'
      } else {
        var n = counts[i] || 0
        bar.style.height = n > 0 ? Math.max(6, Math.round((n / mx) * 76)) + 'px' : '2px'
      }
    })
    if (hist) hist.classList.toggle('is-cum', dimMode === 'sum')
    if (!silent) toastNote(dimMode === 'sum' ? '柱状图维度：累计占比' : '柱状图维度：数量')
  }
  function pickCol(col) {
    cols.forEach(function (c) { c.classList.toggle('is-pick', c === col) })
    var n = $('.st-hist-n', col)
    var x = $('.st-hist-x', col)
    toastNote('五档分布：' + (x ? x.textContent.trim() : '') + ' 分 · ' + (n ? n.textContent.trim() : '0') + ' 个考点')
  }
  cols.forEach(function (col) {
    col.setAttribute('role', 'button')
    col.setAttribute('tabindex', '0')
    col.addEventListener('pointerenter', function () {
      col.setAttribute('aria-label', '五档分布 ' + col.textContent.replace(/\s+/g, ' ').trim())
    })
    col.setAttribute('aria-label', '五档分布 ' + col.textContent.replace(/\s+/g, ' ').trim())
    activate(col, function () { pickCol(col) })
  })
  function setDim(mode) {
    dimMode = mode
    paintDim(false)
  }
  var subH = $('.st-dist .st-sub-h')
  if (subH) {
    var dimWrap = document.createElement('span')
    dimWrap.className = 'st-dim'
    dimWrap.setAttribute('role', 'group')
    dimWrap.setAttribute('aria-label', '柱状图维度')
    ;[['cnt', '数量'], ['sum', '累计']].forEach(function (pair) {
      var b = document.createElement('button')
      b.type = 'button'
      b.className = 'st-dim-b' + (pair[0] === 'cnt' ? ' on' : '')
      b.setAttribute('data-dim', pair[0])
      b.setAttribute('aria-pressed', pair[0] === 'cnt' ? 'true' : 'false')
      b.textContent = pair[1]
      b.addEventListener('click', function () { setDim(pair[0]) })
      dimWrap.appendChild(b)
      dimBtns.push(b)
    })
    subH.appendChild(dimWrap)
  }

  /* ---------- 问点墨 · 今日建议：只轮换 /api/today/advice 的 items ---------- */
  var tips = []
  var tipEmpty = ''
  var tipError = ''
  var TIP_MS = 7000
  var ai = $('#st-ai')
  var tipText = $('#st-ai-text'), tipCta = $('#st-ai-cta'), tipNext = $('#st-ai-next')
  var tipCount = $('#st-ai-count'), tipProg = $('#st-ai-prog')
  var progSegs = []
  var tipIdx = 0, tipSeq = 0, tipAnim = null
  var tipHover = false, tipFocus = false
  var tipRemain = TIP_MS, tipLastTick = 0

  function tipPaused() { return tipHover || tipFocus }
  function syncTipPaused() { if (ai) ai.classList.toggle('is-paused', tipPaused()) }
  function resetTipCountdown() { tipRemain = TIP_MS; tipLastTick = Date.now() }

  function buildProg(n) {
    if (!tipProg) return
    tipProg.replaceChildren()
    progSegs = []
    for (var i = 0; i < n; i++) {
      var seg = document.createElement('i')
      tipProg.appendChild(seg)
      progSegs.push(seg)
    }
    tipProg.style.display = n > 0 ? '' : 'none'
  }
  function syncTipUI(restart) {
    var len = tips.length
    if (tipCount) {
      tipCount.textContent = (tipIdx + 1) + '/' + len
      tipCount.style.display = len > 1 ? '' : 'none'
    }
    if (tipNext) tipNext.style.display = len > 1 ? '' : 'none'
    progSegs.forEach(function (seg, i) {
      var on = i === tipIdx
      seg.classList.toggle('is-past', i < tipIdx)
      if (on && seg.classList.contains('is-on')) {
        if (restart) {
          seg.classList.remove('is-on')
          void seg.offsetWidth
          seg.classList.add('is-on')
        }
      } else {
        seg.classList.toggle('is-on', on)
      }
    })
  }
  function commitTip(item, idx) {
    if (!tipText) return
    tipIdx = idx
    tipText.textContent = String(item && item.text ? item.text : '')
    if (tipCta) {
      var cta = (item && item.cta) || {}
      var ctaParams = cta.params && typeof cta.params === 'object' ? cta.params : {}
      ;['lesson_id', 'group', 'part', 'subject'].forEach(function (k) {
        var attr = 'data-go-' + k.replace('lesson_id', 'lesson')
        if (ctaParams[k] != null && ctaParams[k] !== '') tipCta.setAttribute(attr, String(ctaParams[k]))
        else tipCta.removeAttribute(attr)
      })
      if (cta.page) {
        tipCta.style.display = ''
        tipCta.textContent = String(cta.label || '去看看') + ' →'
        tipCta.setAttribute('href', String(cta.page))
        tipCta.setAttribute('data-go-page', String(cta.page))
        tipCta.setAttribute('aria-label', String(cta.label || '去看看'))
      } else {
        tipCta.style.display = 'none'
        tipCta.removeAttribute('data-go-page')
      }
    }
    syncTipUI(true)
    resetTipCountdown()
  }
  var TIP_OUT = [
    { opacity: 1, transform: 'translateY(0px)', clipPath: 'inset(0 0 0 0)' },
    { opacity: 0, transform: 'translateY(-5px)', clipPath: 'inset(0 0 100% 0)' }
  ]
  var TIP_IN = [
    { opacity: 0, transform: 'translateY(6px)', clipPath: 'inset(100% 0 0 0)' },
    { opacity: 1, transform: 'translateY(0px)', clipPath: 'inset(0 0 0 0)' }
  ]
  function swapTip(next) {
    if (!tipText || tips.length < 2) return
    var idx = ((next === undefined ? tipIdx + 1 : next) % tips.length + tips.length) % tips.length
    var seq = ++tipSeq
    var interrupting = !!tipAnim
    if (tipAnim) { try { tipAnim.cancel() } catch (e) { /* noop */ } tipAnim = null }
    var tip = tips[idx]
    var k = motionK()
    function commit() {
      if (seq !== tipSeq || !tipText.isConnected) return
      commitTip(tip, idx)
      if (k > 0 && tipText.animate) {
        var inAnim = tipText.animate(TIP_IN, {
          duration: Math.round(220 * k),
          easing: 'cubic-bezier(.22, 1, .36, 1)'
        })
        tipAnim = inAnim
        inAnim.onfinish = function () { if (tipAnim === inAnim) tipAnim = null }
      }
    }
    if (k > 0 && tipText.animate && !interrupting) {
      var outAnim = tipText.animate(TIP_OUT, {
        duration: Math.round(120 * k),
        easing: 'cubic-bezier(.4, 0, 1, 1)',
        fill: 'forwards'
      })
      tipAnim = outAnim
      outAnim.onfinish = function () {
        if (seq !== tipSeq) return
        try { outAnim.cancel() } catch (e) { /* noop */ }
        tipAnim = null
        commit()
      }
    } else {
      commit()
    }
  }

  function renderAdvice() {
    var st = state()
    if (!st || st.guard) return
    var items = Array.isArray(st.advice) ? st.advice : []
    tipError = st.adviceError || ''
    tipEmpty = st.adviceEmpty || ''
    TIP_MS = Math.max(1, Number(st.rotateSec) || 7) * 1000
    if (tipAnim) { try { tipAnim.cancel() } catch (e) { /* noop */ } tipAnim = null }
    tipSeq++
    if (items.length) {
      tips = items
      if (ai) { ai.classList.remove('is-empty', 'is-error') }
      buildProg(tips.length)
      commitTip(tips[0], 0)
      if (ai) ai.setAttribute('aria-label', '问点墨今日建议：' + String(tips[0].text || ''))
    } else {
      tips = []
      if (tipCta) { tipCta.style.display = 'none'; tipCta.removeAttribute('data-go-page') }
      if (tipNext) tipNext.style.display = 'none'
      if (tipCount) tipCount.style.display = 'none'
      buildProg(0)
      if (tipText) tipText.textContent = tipError
        ? ('建议读取失败：' + tipError)
        : (tipEmpty || '今天还没有可建议的事项')
      if (ai) {
        ai.classList.toggle('is-error', !!tipError)
        ai.classList.add('is-empty')
        ai.setAttribute('aria-label', '问点墨今日建议：' + (tipText ? tipText.textContent : ''))
      }
    }
  }

  if (tipNext) tipNext.addEventListener('click', function (e) {
    e.preventDefault()
    if (tips.length < 2) return
    swapTip(tipIdx + 1)
    resetTipCountdown()
  })
  if (ai) {
    ai.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'touch') return
      tipHover = true
      syncTipPaused()
    })
    ai.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'touch') return
      tipHover = false
      syncTipPaused()
    })
    ai.addEventListener('focusin', function (e) {
      var t = e.target
      if (t && t.matches && t.matches(':focus-visible')) {
        tipFocus = true
        syncTipPaused()
      }
    })
    ai.addEventListener('focusout', function (e) {
      if (ai.contains(e.relatedTarget)) return
      if (tipFocus) {
        tipFocus = false
        syncTipPaused()
      }
    })
  }

  /* 唯一的时间循环：建议条自动轮换（悬停/聚焦暂停，减少动效停播） */
  var tipTimer = window.setInterval(function () {
    var now = Date.now()
    if (!tipLastTick) tipLastTick = now
    var dt = now - tipLastTick
    tipLastTick = now
    if (tipPaused() || motionK() === 0) return
    if (tips.length < 2) return
    tipRemain -= dt
    if (tipRemain <= 0) {
      swapTip(tipIdx + 1)
      tipRemain = TIP_MS
    }
  }, 200)

  /* ---------- 点击委托：打卡按钮去背词 / 带参跳转 / 建议 CTA ---------- */
  function paramsOf(a) {
    var p = {}
    if (a.getAttribute('data-go-lesson')) p.lesson_id = a.getAttribute('data-go-lesson')
    if (a.getAttribute('data-go-group')) p.group = a.getAttribute('data-go-group')
    if (a.getAttribute('data-go-part')) p.part = a.getAttribute('data-go-part')
    if (a.getAttribute('data-go-subject')) p.subject = a.getAttribute('data-go-subject')
    return p
  }
  layer.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null
    if (!t) return
    var ck = t.closest('#st-checkin-btn')
    if (ck) {
      e.preventDefault()
      V.go('vocab.html')
      return
    }
    var go = t.closest('[data-go-page]')
    if (go && layer.contains(go)) {
      e.preventDefault()
      var page = go.getAttribute('data-go-page') || ''
      if (!page) return
      V.go(page, paramsOf(go))
    }
  })

  /* ---------- 数据落地后同步日历 aria / 范围 / 柱状图维度 ---------- */
  function onData() {
    cal.forEach(function (cell, i) { setCellAria(cell, i) })
    applyRangeClasses(rangeDays)
    hideCalTip()
    if (dimMode === 'sum') paintDim(true)
    renderAdvice()
  }
  layer.addEventListener('v16:data', onData)

  /* 初次挂载：若 apply 已完成（v16:data 已派发过）补一次同步 */
  if (state()) onData()

  layer.addEventListener('v16:dispose', function cleanup() {
    window.clearInterval(tipTimer)
    window.clearTimeout(noteTimer)
    window.clearTimeout(toastTimer)
    window.clearTimeout(calHideTimer)
    layer.removeEventListener('v16:data', onData)
    layer.removeEventListener('v16:dispose', cleanup)
  })
})()

/* ---------- 今日更多卡片轮播：KPI 说明轮换（5s 错峰，文案来自真实 state）+ 最不牢行焦点轮换（3.2s） ---------- */
;(function () {
  'use strict'
  var V = window.V16Data
  if (!V) return
  var file = window.__v16File
  var layer = V.currentLayer(file)
  if (!layer) return
  var host = layer.querySelector('.mv-full-page, main.page') || layer
  function $(s, r) { return (r || host).querySelector(s) }
  function st() { return V.state ? V.state(file) : null }
  function reduce() {
    if (document.documentElement.classList.contains('mv-reduce')) return true
    if (document.documentElement.classList.contains('mv-slow')) return false
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }
  function hovering(el) { return !!(el && el.matches && el.matches(':hover')) }

  function capsFor(label) {
    var s = st()
    if (!s || s.guard || !s.overview) return []
    var stats = s.overview.stats || {}
    if (label === '完成') {
      var l = stats.lessons || { done: 0, total: 0 }
      var done = Number(l.done) || 0
      var total = Number(l.total) || 0
      var out = ['讲次 ' + done + ' / ' + total]
      var left = total - done
      if (left > 0) out.push('还剩 ' + left + ' 讲')
      if (total > 0) out.push('完成率 ' + Math.round((done / total) * 100) + '%')
      return out
    }
    if (label === '待复习') {
      var w = stats.words || {}
      var boxes = w.boxes && typeof w.boxes === 'object' ? w.boxes : {}
      var n = Object.keys(boxes).filter(function (k) { return Number(boxes[k]) > 0 }).length
      return ['在记的词 · ' + n + ' 盒', '今天到期 ' + (Number(w.due_today) || 0) + ' 词']
    }
    if (label === '作答') {
      var a = stats.answers || {}
      if (!(Number(a.answered) > 0)) return ['还没有作答记录']
      return ['正确率 · 错题 ' + (Number(a.wrong) || 0) + ' 道', '已作答 ' + (Number(a.answered) || 0) + ' 题']
    }
    return []
  }

  var intervals = []
  Array.prototype.slice.call(host.querySelectorAll('.st-kpi')).forEach(function (card) {
    if (card.classList.contains('st-kpi-plain')) return
    var kEl = $('.st-kpi-k', card), cap = $('.st-kpi-cap', card)
    if (!kEl || !cap) return
    var label = (kEl.textContent || '').trim()
    var swapTimer = 0
    intervals.push(window.setInterval(function () {
      if (reduce() || hovering(card)) return
      var list = capsFor(label)
      if (list.length < 2) return
      var cur = (cap.textContent || '').trim()
      var at = list.indexOf(cur)
      var next = at >= 0 ? list[(at + 1) % list.length] : list[1]
      if (next === cur) return
      cap.classList.add('is-swap')
      window.clearTimeout(swapTimer)
      swapTimer = window.setTimeout(function () {
        if (!cap.isConnected) return
        cap.textContent = next
        cap.classList.remove('is-swap')
      }, 170)
    }, 5000))
  })

  intervals.push(window.setInterval(function () {
    if (reduce()) return
    var weakList = $('.st-weak-list')
    if (!weakList || hovering(weakList)) return
    var rows = Array.prototype.slice.call(host.querySelectorAll('.st-weak-row:not(.is-empty)'))
    if (!rows.length) return
    var idx = typeof weakList.__wIdx === 'number' ? weakList.__wIdx : -1
    rows.forEach(function (r) { r.classList.remove('is-focus') })
    idx = (idx + 1) % rows.length
    weakList.__wIdx = idx
    rows[idx].classList.add('is-focus')
  }, 3200))

  layer.addEventListener('v16:dispose', function cleanup2() {
    for (var i = 0; i < intervals.length; i++) { try { window.clearInterval(intervals[i]) } catch (e) {} }
    intervals = []
    layer.removeEventListener('v16:dispose', cleanup2)
  })
})()
