/* stats · 统计：真实 stats_overview / explain_stats / checkin_calendar / list_subjects / mastery_list / list_item_sources + N9 可讲率 */
(function () {
  'use strict'
  var FILE = 'stats.html'
  if (String(window.__v16File || '').toLowerCase() !== FILE) return
  var V = window.V16Data
  var layer = V && V.currentLayer ? V.currentLayer(FILE) : null
  if (!layer) return
  var root = layer.querySelector('main.page, .mv-full-page') || layer

  function $(s, r) { return (r || root).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)) }
  function el(tag, cls, text) {
    var n = document.createElement(tag)
    if (cls) n.className = cls
    if (text !== undefined && text !== null) n.textContent = String(text)
    return n
  }
  function esc(s) {
    if (V && V.ui && V.ui.esc) return V.ui.esc(s)
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  }
  function toast(msg, ms) {
    if (V && V.ui && V.ui.toast) { V.ui.toast(msg, ms || 1800); return }
    var t = $('#stage .v16-toast') || $('.v16-toast')
    if (!t) { t = el('div', 'v16-toast'); ($('.stage') || document.body).appendChild(t) }
    t.textContent = msg
    t.classList.add('is-on')
  }
  function errText(err) {
    if (V && V.ui && V.ui.errorText) return V.ui.errorText(err || null)
    return (err && err.message) || '出了点问题，请稍后再试'
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n) }
  function dateKeyOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) }
  function weekdayCN(d) { return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()] || '' }

  /* content.js 的数字补间会在 prepare 时接管纯数字节点；这里写真实值前先脱离它的记录，避免旧演示值回写 */
  function setCount(node, text) {
    if (!node) return
    try { delete node.__mvCount } catch (e) { node.__mvCount = undefined }
    node.removeAttribute('data-mv-count')
    node.style.display = ''
    node.style.width = ''
    node.style.textAlign = ''
    node.textContent = text === null || text === undefined ? '—' : String(text)
  }
  function setText(node, text) { if (node) node.textContent = text === null || text === undefined ? '' : String(text) }

  function fakeCtx() { return { file: FILE, layer: layer, root: root } }
  function clearEmptyNodes() { $$('.v16-empty, [data-v16-empty]').forEach(function (n) { n.remove() }) }
  var SECTIONS = '.st-kpis, .st-verdict, .st-row, .st-foot'
  function setSectionsVisible(vis) {
    $$(SECTIONS).forEach(function (n) { n.style.display = vis ? '' : 'none' })
  }
  function showErrorNode(err) {
    clearEmptyNodes()
    var node = el('div', 'v16-empty v16-empty-error')
    var inner = el('div', 'v16-empty-in')
    inner.appendChild(el('div', 'v16-empty-title', '加载失败'))
    inner.appendChild(el('p', 'v16-empty-text', errText(err)))
    var acts = el('div', 'v16-empty-acts')
    var btn = el('button', 'btn btn-primary', '重试')
    btn.type = 'button'
    btn.addEventListener('click', function () { btn.disabled = true; boot() })
    acts.appendChild(btn)
    inner.appendChild(acts)
    node.appendChild(inner)
    var head = $('.page-head')
    if (head && head.parentNode === root) root.insertBefore(node, head.nextSibling)
    else root.appendChild(node)
    layer.dataset.v16Empty = '1'
  }

  var histState = { counts: [0, 0, 0, 0, 0], total: 0, mode: 'cnt' }
  var rangeState = { days: 70 }
  var calDates = []

  function markLoading() {
    var meta = $('.ph-meta')
    if (meta) meta.textContent = '加载中…'
    $$('.st-kpi-val b').forEach(function (n) { setCount(n, '—') })
    $$('.st-kpi .st-pct').forEach(function (n) { n.textContent = '' })
    $$('.st-kpi-cap').forEach(function (n) { n.textContent = '加载中…' })
    $$('.st-kpi[aria-label]').forEach(function (n) { n.setAttribute('aria-label', '加载中') })
    setText($('.st-verdict-t'), '加载中…')
    $$('.st-vchk').forEach(function (n) { n.textContent = '—' })
    $$('.st-explain .st-tags .tag').forEach(function (n) { n.textContent = '—' })
    $$('.st-xf-v b').forEach(function (n) { setCount(n, '—') })
    setText($('.st-cov-n'), '计算中…')
    setCount($('.st-cov-p'), '—')
    $$('.st-cov-v').forEach(function (n) { n.textContent = '—' })
    $$('.st-cov-track i').forEach(function (n) { n.style.width = '0%' })
    setCount($('.st-cal-big b'), '—')
    $$('.st-cal i').forEach(function (c) { c.className = ''; c.removeAttribute('title'); c.setAttribute('aria-label', '打卡格') })
    $$('.st-subj .st-tags .tag').forEach(function (n) { n.textContent = '—' })
    setText($('.st-subj-k'), '加载中…')
    setText($('.st-subj-v'), '—')
    var track = $('.st-subj-track b'); if (track) track.style.width = '0%'
    var pills = $('.st-subj-pills'); if (pills) pills.innerHTML = ''
    $$('.st-boxes .st-tags .tag').forEach(function (n) { n.textContent = '—' })
    $$('.st-box-top b').forEach(function (n) { n.textContent = '—' })
    $$('.st-box-track i').forEach(function (n) { n.style.width = '0%' })
    $$('.st-mastery .st-tags .tag').forEach(function (n) { n.textContent = '—' })
    $$('.st-ms-v').forEach(function (n) { n.textContent = '—' })
    $$('.st-ms-sub').forEach(function (n) { n.textContent = '' })
    $$('.st-ms-bar i').forEach(function (n) { n.style.flex = '0 1 0' })
    $$('.st-hist-n').forEach(function (n) { setCount(n, '—') })
    $$('.st-hist-bar').forEach(function (n) { n.style.height = '0px' })
    var wk = $('.st-weak-list')
    if (wk) { wk.innerHTML = ''; wk.appendChild(el('div', 'st-weak-row', '加载中…')) }
    $$('.st-weak .st-sub-h .tag').forEach(function (n) { n.textContent = '—' })
    var foot = $('.st-foot')
    if (foot) foot.textContent = '加载中…'
  }

  /* ---------- 渲染 ---------- */
  var SHORT = { math: '高等数学', english: '英语', cs: '计算机基础', politics: '政治', clang: 'C语言', c: 'C语言' }
  function shortName(s) { return SHORT[s && s.id] || (s && s.name) || (s && s.id) || '' }
  function pctText(part, total) {
    if (!Number.isFinite(Number(part)) || !Number.isFinite(Number(total)) || Number(total) <= 0) return '—'
    return Math.round(Number(part) * 100 / Number(total)) + '%'
  }
  function pctNum(part, total) {
    if (!Number.isFinite(Number(part)) || !Number.isFinite(Number(total)) || Number(total) <= 0) return null
    return Math.round(Number(part) * 100 / Number(total))
  }
  function setMeterWidth(node, n) { if (node) node.style.width = (n == null ? 0 : Math.max(0, Math.min(100, n))) + '%' }

  function renderKpis(data, checkin) {
    var st = (data && data.stats) || data || {}
    var lessons = st.lessons || {}
    var words = st.words || {}
    var ans = st.answers || {}
    var time = st.time || {}
    var kpis = $$('.st-kpis > .st-kpi')
    /* 1 完成 */
    var k1 = kpis[0]
    if (k1) {
      var p = pctNum(lessons.done, lessons.total)
      setCount($('.st-kpi-val b', k1), p == null ? '—' : p)
      setText($('.st-pct', k1), p == null ? '' : '%')
      setText($('.st-kpi-cap', k1), '讲次 ' + (lessons.done || 0) + ' / ' + (lessons.total || 0))
      setMeterWidth($('.st-meter b', k1), p || 0)
      k1.setAttribute('aria-label', '完成 ' + (p == null ? '—' : p + '%') + '，讲次 ' + (lessons.done || 0) + ' / ' + (lessons.total || 0) + '，去课程库')
    }
    /* 2 待复习（口径：在记的词 due_total；今日到期在说明里） */
    var k2 = kpis[1]
    if (k2) {
      var dueTotal = Number(words.due_total || words.in_memory || 0)
      var dueToday = Number(words.due_today || 0)
      var boxes = words.boxes || {}
      var boxKeys = Object.keys(boxes)
      setCount($('.st-kpi-val b', k2), dueTotal)
      setText($('.st-kpi-cap', k2), '在记的词 · 今日到期 ' + dueToday + ' · ' + boxKeys.length + ' 盒')
      var bars = $$('.st-boxbars i', k2)
      var vals = [0, 1, 2, 3].map(function (i) { return Number(boxes[String(i + 1)] || boxes[i + 1] || 0) })
      var maxV = Math.max.apply(null, vals.concat([1]))
      bars.forEach(function (bar, i) { bar.style.height = Math.round(3 + (vals[i] || 0) / maxV * 11) + 'px' })
      k2.setAttribute('aria-label', '在记的词 ' + dueTotal + '，今日到期 ' + dueToday + '，去背单词')
    }
    /* 3 作答 */
    var k3 = kpis[2]
    if (k3) {
      var acc = ans.accuracy
      setCount($('.st-kpi-val b', k3), acc == null ? '—' : Math.round(Number(acc)))
      setText($('.st-pct', k3), acc == null ? '' : '%')
      setText($('.st-kpi-cap', k3), '正确率 · 错题 ' + (ans.wrong || 0) + ' 道')
      setMeterWidth($('.st-meter b', k3), acc == null ? 0 : Number(acc))
      k3.setAttribute('aria-label', '作答正确率 ' + (acc == null ? '—' : Math.round(Number(acc)) + '%') + '，去练习')
    }
    /* 4 连续 */
    var k4 = kpis[3]
    if (k4) {
      var streak = Number(checkin.streak || 0)
      setCount($('.st-kpi-val b', k4), streak)
      setText($('.st-kpi-cap', k4), '本周已打卡 ' + (checkin.week_checked_days || 0) + ' 天')
      var wk = $$('.st-week i', k4)
      var weekDays = Array.isArray(checkin.week_days) ? checkin.week_days : []
      wk.forEach(function (dot, i) { dot.classList.toggle('on', !!(weekDays[i] && weekDays[i].checked)) })
      k4.setAttribute('aria-label', '连续 ' + streak + ' 天，本周已打卡 ' + (checkin.week_checked_days || 0) + ' 天')
    }
    /* 结论条 */
    var doneN = 0
    var pTxt = pctNum(lessons.done, lessons.total)
    if (pTxt != null) doneN += 1
    var accTxt = (ans.accuracy == null) ? null : Math.round(Number(ans.accuracy)) + '%'
    if (accTxt != null) doneN += 1
    if (Number(checkin.count || 0) > 0) doneN += 1
    var todayMin = Number(time.today_minutes || 0)
    if (todayMin > 0) doneN += 1
    var verdictT = doneN === 4 ? '四项都在走' : (doneN === 0 ? '还没有记录，先学一讲或背一组词' : doneN + ' 项在走 · 其余还没开始')
    var vt = $('.st-verdict-t')
    setText(vt, verdictT)
    var vchk = $$('.st-vchk')
    var vtexts = [
      '讲次 ' + (pTxt == null ? '—' : pTxt + '%'),
      '正确率 ' + (accTxt == null ? '—' : accTxt),
      '打卡 ' + Number(checkin.streak || 0) + ' 天',
      '计时 ' + Math.round(todayMin) + ' 分钟',
    ]
    var CHECK_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
    vchk.forEach(function (n, i) {
      n.innerHTML = CHECK_SVG + esc(vtexts[i] || '')
    })
    var verdict = $('.st-verdict')
    if (verdict) verdict.setAttribute('aria-label', '结论：' + verdictT)
  }

  function renderExplain(data, ex) {
    var tags = $$('.st-explain .st-tags .tag')
    var up = Number(ex.votes_up || 0), down = Number(ex.votes_down || 0)
    var rate = (up + down) > 0 ? Math.round(up * 100 / (up + down)) + '%' : '—'
    if (tags[0]) tags[0].textContent = '讲对率 ' + rate
    if (tags[1]) tags[1].textContent = '留底 ' + Number(ex.revisions || 0) + ' 版'
    var vals = [Number(ex.total || 0), Number(ex.verified || 0), up, down]
    $$('.st-xf-v b').forEach(function (n, i) { setCount(n, vals[i] == null ? 0 : vals[i]) })
  }

  var COV_LABELS = ['有据可依', '依据部分成立', '无解析 · 可定位', '只能靠背']
  var COV_CLASS = ['st-fill-ok', 'st-fill-warn', 'st-fill-mute', 'st-fill-mute']
  function renderCoverage(cov, err) {
    var nEl = $('.st-cov-n'), pEl = $('.st-cov-p')
    var rows = $$('.st-cov-row')
    if (!cov) {
      if (nEl) { setCount(nEl, '暂算不出'); nEl.title = err ? errText(err) : '可讲率暂时没算出来' }
      setCount(pEl, '—')
      rows.forEach(function (row) {
        var v = $('.st-cov-v', row); if (v) v.textContent = '—'
        var bar = $('.st-cov-track i', row); if (bar) { bar.className = ''; bar.style.width = '0%' }
      })
      return
    }
    var total = Number(cov.total || 0)
    var speakable = Number(cov.speakable != null ? cov.speakable : 0)
    if (nEl) { setCount(nEl, speakable + ' / ' + total + ' 题'); nEl.title = cov.note || '' }
    var rate = cov.speakable_rate != null ? Number(cov.speakable_rate) : (total > 0 ? speakable / total : null)
    setCount(pEl, rate == null ? '—' : (rate * 100).toFixed(1) + '%')
    var by = cov.by_verdict || {}
    rows.forEach(function (row, i) {
      var n = Number(by[COV_LABELS[i]] || 0)
      var v = $('.st-cov-v', row); if (v) v.textContent = n + ' 题'
      var bar = $('.st-cov-track i', row)
      if (bar) {
        bar.className = COV_CLASS[i]
        bar.style.width = (total > 0 ? Math.round(n * 1000 / total) / 10 : 0) + '%'
      }
    })
  }

  function renderCheckin(checkin) {
    var days = checkin.days || {}
    var today = new Date()
    var cells = $$('.st-cal i')
    calDates = []
    var start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (cells.length - 1))
    var todayKey = dateKeyOf(today)
    cells.forEach(function (cell, i) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
      var key = dateKeyOf(d)
      calDates.push({ key: key, rec: days[key] || null })
      var rec = days[key] || null
      var n = rec ? Number(rec.n || 0) : 0
      var cls = ''
      if (n >= 60) cls = 'b'
      else if (n > 0) cls = 'a'
      if (key === todayKey) cls = (cls ? cls + ' ' : '') + 'today'
      cell.className = cls
      cell.setAttribute('role', 'button')
      cell.setAttribute('tabindex', '0')
      cell.setAttribute('title', key + ' · ' + (n > 0 ? n + ' 次记录' : '无记录'))
      cell.setAttribute('aria-label', key + (n > 0 ? '，' + n + ' 次记录' : '，无记录'))
      if (rangeState.days < cells.length) cell.classList.toggle('is-out', i < cells.length - rangeState.days)
    })
    setCount($('.st-cal-big b'), Number(checkin.count || 0))
    var cal = $('.st-cal')
    if (cal) cal.setAttribute('aria-label', '最近 ' + cells.length + ' 天打卡格：' + Number(checkin.count || 0) + ' 天有记录，连续 ' + Number(checkin.streak || 0) + ' 天')
    var card = $('.st-checkin')
    if (card) card.setAttribute('aria-label', '打卡 ' + cells.length + ' 格：最近 ' + cells.length + ' 天有 ' + Number(checkin.count || 0) + ' 天记录')
    var tag = $('.st-checkin .st-tags > .tag')
    if (tag) tag.textContent = '最近 ' + cells.length + ' 天'
  }

  function renderSubjects(subjectsRes) {
    var subs = (subjectsRes && Array.isArray(subjectsRes.subjects)) ? subjectsRes.subjects.slice() : []
    var card = $('.st-subj')
    var tag = $('.st-subj .st-tags .tag')
    if (tag) tag.textContent = subs.length + ' 门'
    var k = $('.st-subj-k'), v = $('.st-subj-v')
    var track = $('.st-subj-track b')
    var pills = $('.st-subj-pills')
    if (pills) pills.innerHTML = ''
    if (!subs.length) {
      setText(k, '还没有挂科目')
      setText(v, '—')
      setMeterWidth(track, 0)
      if (card) card.setAttribute('aria-label', '讲次按科目：还没有挂科目')
      return
    }
    var top = subs[0]
    var done = Number(top.lessons_done || 0), total = Number(top.lessons_total || 0)
    setText(k, shortName(top))
    setText(v, done + ' / ' + total + ' 讲')
    setMeterWidth(track, total > 0 ? Math.round(done * 100 / total) : 0)
    subs.slice(1).forEach(function (s) {
      var d = Number(s.lessons_done || 0), t = Number(s.lessons_total || 0)
      var stateTxt = t > 0 && d >= t ? '已完成' : (d > 0 ? d + '/' + t : '未开始')
      var sp = el('span', 'st-spill')
      var i = el('i'); i.setAttribute('aria-hidden', 'true')
      sp.appendChild(i)
      sp.appendChild(el('span', 'st-spill-t', shortName(s)))
      sp.appendChild(el('span', 'st-spill-s', stateTxt))
      if (pills) pills.appendChild(sp)
    })
    if (card) card.setAttribute('aria-label', '讲次按科目：' + shortName(top) + ' ' + done + ' / ' + total + ' 讲')
  }

  function renderBoxes(st) {
    var words = st.words || {}
    var boxes = words.boxes || {}
    var inMem = Number(words.in_memory || words.due_total || 0)
    var card = $('.st-boxes')
    var tag = $('.st-boxes .st-tags .tag')
    var keys = Object.keys(boxes).filter(function (k) { return Number(boxes[k]) > 0 })
    if (tag) tag.textContent = keys.length + ' 盒 · ' + inMem + ' 词'
    if (card) card.setAttribute('aria-label', '词记忆分布：' + inMem + ' 词，' + keys.length + ' 盒')
    var intervals = [0, 1, 2, 4, 7]
    var cells = $$('.st-box')
    var counts = [1, 2, 3, 4].map(function (k) { return Number(boxes[String(k)] || boxes[k] || 0) })
    var maxV = Math.max.apply(null, counts.concat([1]))
    cells.forEach(function (cell, i) {
      var k = i + 1
      var n = counts[i] || 0
      var top = $('.st-box-top b', cell)
      if (top) top.textContent = String(n)
      var lab = $('.st-box-k', cell)
      if (lab) lab.textContent = '盒 ' + k + ' · ' + intervals[k] + ' 天'
      var bar = $('.st-box-track i', cell)
      if (bar) bar.style.width = (n > 0 ? Math.max(6, Math.round(n * 100 / maxV)) : 0) + '%'
    })
  }

  function renderMastery(m, subjectsRes) {
    var total = Number(m.total || 0)
    var buckets = Array.isArray(m.buckets) ? m.buckets.slice(0, 5) : [0, 0, 0, 0, 0]
    while (buckets.length < 5) buckets.push(0)
    histState.counts = buckets.map(function (x) { return Number(x) || 0 })
    histState.total = histState.counts.reduce(function (a, b) { return a + b }, 0) || total
    var card = $('.st-mastery')
    var tag = $('.st-mastery .st-tags .tag')
    if (tag) tag.textContent = total + ' 考点'
    if (card) card.setAttribute('aria-label', '熟练度：' + total + ' 考点')
    var tiers = m.tiers || {}
    var keys = ['proficient', 'mastered', 'shaky', 'unlearned']
    var labels = ['熟练', '掌握', '生疏', '未学']
    var cells = $$('.st-ms-cell')
    var ns = keys.map(function (k) { return Number(tiers[k] || 0) })
    cells.forEach(function (cell, i) {
      var n = ns[i] || 0
      var pct = total > 0 ? Math.round(n * 100 / total) : null
      var v = $('.st-ms-v', cell); if (v) v.textContent = pct == null ? '—' : pct + '%'
      var sub = $('.st-ms-sub', cell); if (sub) sub.textContent = n + ' 考点'
    })
    var bars = $$('.st-ms-bar i')
    bars.forEach(function (bar, i) { bar.style.flex = (ns[i] || 0) + ' 1 0' })
    /* 五档柱 */
    var cols = $$('.st-hist-col')
    var maxCount = Math.max.apply(null, histState.counts.concat([1]))
    cols.forEach(function (col, i) {
      var n = histState.counts[i] || 0
      var numEl = $('.st-hist-n', col)
      if (numEl) setCount(numEl, n)
      col.setAttribute('aria-label', '五档分布 ' + (($('.st-hist-x', col) || {}).textContent || '').trim() + ' 分 · ' + n + ' 个考点')
    })
    applyHistMode(histState.mode)
    /* 最不牢 */
    var weak = Array.isArray(m.weak) ? m.weak.slice(0, 5) : []
    var list = $('.st-weak-list')
    var wtag = $('.st-weak .st-sub-h .tag')
    if (wtag) wtag.textContent = weak.length + ' 条'
    if (list) {
      list.innerHTML = ''
      if (!weak.length) {
        var row = el('div', 'st-weak-row')
        row.appendChild(el('span', 'st-weak-n', total > 0 ? '还没有低于 60% 的薄弱项' : '还没有掌握度记录'))
        row.appendChild(el('span', 'st-weak-r', ''))
        row.appendChild(el('span', 'st-weak-s', '—'))
        list.appendChild(row)
      } else {
        weak.forEach(function (w) {
          var row = el('div', 'st-weak-row')
          row.appendChild(el('span', 'st-weak-n', w.item_id || '未命名考点'))
          var rw = Number(w.right || 0), wn = Number(w.wrong || 0)
          row.appendChild(el('span', 'st-weak-r', (rw + wn) > 0 ? '正确率 ' + rw + '/' + (rw + wn) : '看过 ' + Number(w.seen || 0) + ' 次'))
          var sc = w.score == null ? null : Math.round(Number(w.score) * 100)
          row.appendChild(el('span', 'st-weak-s', sc == null ? '—' : sc))
          list.appendChild(row)
        })
      }
    }
  }

  function applyHistMode(mode) {
    histState.mode = mode || 'cnt'
    var cols = $$('.st-hist-col')
    var counts = histState.counts
    var total = histState.total || counts.reduce(function (a, b) { return a + b }, 0) || 1
    var maxCount = Math.max.apply(null, counts.concat([1]))
    var cum = 0
    cols.forEach(function (col, i) {
      var bar = $('.st-hist-bar', col)
      if (!bar) return
      if (histState.mode === 'sum') {
        cum += counts[i] || 0
        bar.style.height = Math.round(cum * 76 / total) + 'px'
      } else {
        var n = counts[i] || 0
        bar.style.height = (n > 0 ? Math.max(4, Math.round(n * 76 / maxCount)) : 0) + 'px'
      }
    })
    var hist = $('.st-hist')
    if (hist) hist.classList.toggle('is-cum', histState.mode === 'sum')
    $$('.st-dim-b').forEach(function (b) {
      var on = b.getAttribute('data-dim') === histState.mode
      b.classList.toggle('on', on)
      b.setAttribute('aria-pressed', on ? 'true' : 'false')
    })
  }

  function renderFooter(st) {
    var foot = $('.st-foot')
    if (!foot) return
    var books = Array.isArray(st.vocab_books) ? st.vocab_books : []
    var vocabTotal = Number(st.vocab_books_total || 0)
    var bankTotal = Number((st.bank && st.bank.total) || 0)
    var examTotal = Number(st.exam_bank_total || 0)
    var cards = Array.isArray(st.point_cards) ? st.point_cards : []
    var pointTotal = cards.reduce(function (a, c) { return a + Number(c.count || 0) }, 0)
    var grand = vocabTotal + bankTotal + examTotal + pointTotal
    foot.innerHTML = ''
    var s1 = el('span')
    s1.appendChild(document.createTextNode('本机家底合计 '))
    s1.appendChild(el('b', null, String(grand)))
    s1.appendChild(document.createTextNode(' 条 · 词书 ' + vocabTotal + ' + 语法 ' + bankTotal + ' + 真题 ' + examTotal + ' + 考点卡 ' + pointTotal))
    foot.appendChild(s1)
    var s2 = el('span')
    if (books.length) {
      s2.textContent = '词书 ' + books.length + ' 本：' + books.map(function (b) { return (b.name || '未命名') + ' ' + (b.count || 0); }).join(' · ')
    } else {
      s2.textContent = '词书 0 本（这个工作区还没挂科目）'
    }
    foot.appendChild(s2)
  }

  function renderAll(bundle) {
    var data = bundle.overview || {}
    var checkin = bundle.checkin || {}
    var m = bundle.mastery || {}
    var ex = bundle.explain || {}
    var st = (data && data.stats) || data || {}
    var time = st.time || {}
    var meta = $('.ph-meta')
    if (meta) {
      var now = new Date()
      var ds = dateKeyOf(now) + ' ' + weekdayCN(now)
      var ws = V.ws && V.ws.current ? V.ws.current() : null
      var bits = [ds]
      if (ws && ws.name) bits.push(ws.name)
      if (bundle.overviewData && bundle.overviewData.plan && bundle.overviewData.plan.days_left != null) {
        bits.push('距考 ' + bundle.overviewData.plan.days_left + ' 天')
      } else if (ws && ws.exam_date) {
        var dl = V.ui && V.ui.fmt && V.ui.fmt.daysLeft ? V.ui.fmt.daysLeft(ws.exam_date) : null
        bits.push(dl == null ? '距考 —' : '距考 ' + dl + ' 天')
      } else {
        bits.push('考试日期未设')
      }
      meta.textContent = bits.join(' · ')
    }
    setSectionsVisible(true)
    clearEmptyNodes()
    renderKpis(data, checkin)
    renderExplain(data, ex)
    renderCheckin(checkin)
    renderSubjects(bundle.subjects)
    renderBoxes(st)
    renderMastery(m)
    renderFooter(st)
    renderCoverage(bundle.coverage || null, bundle.coverageErr || null)
    layer.dataset.v16Ready = 'ok'
    delete layer.dataset.v16Empty
    try {
      layer.dispatchEvent(new CustomEvent('v16:data', { detail: { state: bundle, status: 'ok' } }))
      layer.dispatchEvent(new CustomEvent('v16:ready', { detail: { file: FILE, status: 'ok' } }))
    } catch (e) { /* noop */ }
  }

  /* ---------- 交互绑定（真实数据下仍保持原交互） ---------- */
  var calEl = $('.st-cal')
  if (calEl) {
    function pickCell(cell) {
      $$('.st-cal i').forEach(function (c) { c.classList.toggle('is-pick', c === cell) })
      var idx = $$('.st-cal i').indexOf(cell)
      var info = calDates[idx] || {}
      var rec = info.rec
      var txt = info.key ? info.key + ' · ' + (rec ? Number(rec.n || 0) + ' 次记录' : '无记录') : '打卡格 ' + (idx + 1)
      if (info.key && dateKeyOf(new Date()) === info.key) txt += ' · 今天'
      toast(txt)
    }
    calEl.addEventListener('click', function (e) {
      var cell = e.target && e.target.closest ? e.target.closest('i') : null
      if (cell) pickCell(cell)
    })
    calEl.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return
      var cell = e.target && e.target.closest ? e.target.closest('i') : null
      if (!cell) return
      e.preventDefault()
      pickCell(cell)
    })
  }

  var tags = $('.st-checkin .st-tags')
  function applyRange(n) {
    rangeState.days = n
    $$('.st-range-b').forEach(function (b) {
      var on = Number(b.getAttribute('data-days')) === n
      b.classList.toggle('on', on)
      b.setAttribute('aria-pressed', on ? 'true' : 'false')
    })
    var cells = $$('.st-cal i')
    cells.forEach(function (c, i) { c.classList.toggle('is-out', i < cells.length - n) })
    toast('打卡视图：最近 ' + n + ' 天')
  }
  if (tags) {
    var rangeWrap = el('span', 'st-range')
    rangeWrap.setAttribute('role', 'group')
    rangeWrap.setAttribute('aria-label', '打卡天数')
    ;[7, 30, 70].forEach(function (n) {
      var b = el('button', 'st-range-b' + (n === rangeState.days ? ' on' : ''), n + ' 天')
      b.type = 'button'
      b.setAttribute('data-days', String(n))
      b.setAttribute('aria-pressed', n === rangeState.days ? 'true' : 'false')
      b.addEventListener('click', function () { applyRange(n) })
      rangeWrap.appendChild(b)
    })
    tags.appendChild(rangeWrap)
  }

  $$('.st-hist-col').forEach(function (col) {
    col.setAttribute('role', 'button')
    col.setAttribute('tabindex', '0')
    function pick() {
      $$('.st-hist-col').forEach(function (c) { c.classList.toggle('is-pick', c === col) })
      var n = $('.st-hist-n', col), x = $('.st-hist-x', col)
      toast('五档分布：' + (x ? x.textContent.trim() : '') + ' 分 · ' + (n ? n.textContent.trim() : '0') + ' 个考点')
    }
    col.addEventListener('click', pick)
    col.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick() }
    })
  })

  var subH = $('.st-dist .st-sub-h')
  if (subH) {
    var dimWrap = el('span', 'st-dim')
    dimWrap.setAttribute('role', 'group')
    dimWrap.setAttribute('aria-label', '柱状图维度')
    ;[['cnt', '数量'], ['sum', '累计']].forEach(function (pair) {
      var b = el('button', 'st-dim-b' + (pair[0] === 'cnt' ? ' on' : ''), pair[1])
      b.type = 'button'
      b.setAttribute('data-dim', pair[0])
      b.setAttribute('aria-pressed', pair[0] === 'cnt' ? 'true' : 'false')
      b.addEventListener('click', function () {
        applyHistMode(pair[0])
        toast(pair[0] === 'sum' ? '柱状图维度：累计占比' : '柱状图维度：数量')
      })
      dimWrap.appendChild(b)
    })
    subH.appendChild(dimWrap)
  }

  /* ---------- 数据加载 ---------- */
  var seq = 0
  function loadAll() {
    var my = ++seq
    var calls = [
      V.api.tool('stats_overview', {}, { timeoutMs: 15000 }),
      V.api.tool('explain_stats', {}, { timeoutMs: 15000 }),
      V.api.tool('checkin_calendar', { days: 70 }, { timeoutMs: 15000 }),
      V.api.tool('list_subjects', {}, { timeoutMs: 15000 }),
      V.api.tool('mastery_list', {}, { timeoutMs: 15000 }),
      V.api.tool('list_item_sources', {}, { timeoutMs: 15000 }),
    ]
    return Promise.all(calls).then(function (rs) {
      if (my !== seq || !layer.isConnected) return
      var names = ['stats_overview', 'explain_stats', 'checkin_calendar', 'list_subjects', 'mastery_list', 'list_item_sources']
      for (var i = 0; i < rs.length; i++) {
        if (!rs[i] || !rs[i].ok) {
          var err = (rs[i] && rs[i].error) || { kind: 'network', message: names[i] + ' 没取到' }
          setSectionsVisible(false)
          showErrorNode(err)
          layer.dataset.v16Ready = 'error'
          if (i === 0) toast('加载统计失败：' + errText(err))
          return
        }
      }
      var bundle = {
        overview: rs[0].data || {},
        explain: rs[1].data || {},
        checkin: rs[2].data || {},
        subjects: rs[3].data || {},
        mastery: rs[4].data || {},
        sources: rs[5].data || {},
        coverage: null,
        coverageErr: null,
      }
      renderAll(bundle)
      /* 可讲率单独异步：N9（进程内存缓存、零审计），慢也不挡主页面 */
      var myCoverage = my
      V.api.get('/api/today/overview', { query: { days: 70, coverage: 1 }, timeoutMs: 20000 }).then(function (cr) {
        if (myCoverage !== seq || !layer.isConnected) return
        if (cr && cr.ok && cr.data) {
          if (cr.data.plan && cr.data.plan.days_left != null) {
            var meta = $('.ph-meta')
            if (meta) {
              var ws = V.ws && V.ws.current ? V.ws.current() : null
              var now = new Date()
              var bits = [dateKeyOf(now) + ' ' + weekdayCN(now)]
              if (ws && ws.name) bits.push(ws.name)
              bits.push('距考 ' + cr.data.plan.days_left + ' 天')
              meta.textContent = bits.join(' · ')
            }
          }
          renderCoverage(cr.data.coverage || null, null)
        } else {
          renderCoverage(null, (cr && cr.error) || { kind: 'business', message: '可讲率没算出来' })
        }
      })
    })
  }

  function boot() {
    if (!V) return
    clearEmptyNodes()
    setSectionsVisible(false)
    markLoading()
    var p = V.ready && V.ready.then ? V.ready : Promise.resolve(V.getBase ? V.getBase() : null)
    p.then(function () {
      if (!layer.isConnected) return
      var base = V.getBase ? V.getBase() : null
      var err = V.baseError || null
      if (!base) {
        showErrorNode(err || { kind: 'network', message: '连不上本机服务' })
        layer.dataset.v16Ready = 'error'
        return
      }
      var ws = V.ws && V.ws.current ? V.ws.current() : null
      if (!ws) {
        clearEmptyNodes()
        if (V.ui && V.ui.workspaceEmpty) V.ui.workspaceEmpty(fakeCtx(), '还没有工作区')
        else showErrorNode({ kind: 'business', message: '还没有工作区' })
        layer.dataset.v16Ready = 'empty'
        return
      }
      setSectionsVisible(true)
      markLoading()
      loadAll()
    }).catch(function () { /* ready 永不 reject */ })
  }


  /* 工作区切换 / 挂科目后重跑本屏（未迁移屏不走 ScreenDef.reload，这里自己接一棒） */
  var __offWs = (V && V.events && typeof V.events.on === 'function')
    ? V.events.on('ws-changed', function () { if (layer && layer.isConnected && !layer.__v16BridgeStarted) boot() })
    : null
  layer.addEventListener('v16:dispose', function () {
    if (__offWs) { try { __offWs() } catch (e) { /* noop */ } __offWs = null }
  })

  /* 已迁正 ScreenDef（implemented:true）：重挂/重试/工作区切换由底座调这里重跑入口 */
  layer.__v16IntBoot = boot
  boot()
})();
