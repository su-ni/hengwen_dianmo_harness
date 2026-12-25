/* exam · 考场：真实 list_exam_papers / weak_points / plan_week / exam_scores + paper_make 组卷 */
(function () {
  'use strict'
  var FILE = 'exam.html'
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
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  }
  function toast(msg, ms) {
    if (V && V.ui && V.ui.toast) { V.ui.toast(msg, ms || 1800); return }
    var host = $('.stage') || document.body
    var t = $('.v16-toast', host)
    if (!t) { t = el('div', 'v16-toast'); host.appendChild(t) }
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
  function shortTs(ts) { var s = String(ts || ''); return s.length >= 10 ? s.slice(5, 10) : s }

  var SHORT = { math: '高等数学', english: '英语', cs: '计算机基础', politics: '政治', clang: 'C语言', c: 'C语言' }
  function shortName(id, full) { return SHORT[id] || full || id || '' }

  var SVG_ARROW = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
  var SVG_SPARK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l2.1 6.4L20.5 11l-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.1z"/></svg>'

  var refs = {
    meta: $('.ph-meta'),
    stats: $('.xm-stats'),
    body: $('.xm-body'),
    mk: $('.xm-mk'),
    rows: $('.xm-rows'),
    cnt: $('.xm-cnt'),
    tip: $('.xm-tip'),
    tipTag: $('.xm-tip .tag'),
    tipMainB: $('.xm-tip-main b'),
    tipMainS: $('.xm-tip-main span'),
    tipTx: $('.xm-tip-tx'),
    tipGo: $('.xm-tip-acts .btn-primary'),
    trend: $('.xm-trend'),
    trendSvg: $('.xm-trend-svg'),
    trendTag: $('.xm-trend .tag'),
    weak: $('.xm-weak'),
    weakTag: $('.xm-weak .tag'),
    weakList: $('.xm-weak-list'),
    gen: $('.xm-gen'),
    subj: $('.xm-mk .xm-subj'),
    subjB: $('.xm-mk .xm-subj b'),
    qtyBtns: $$('.xm-seg .xm-seg-p'),
  }

  var state = {
    allPapers: [],
    papers: [],
    subjects: [],
    weak: null,
    plan: null,
    scores: null,
    n: 20,
    subject: '',
    subjectName: '',
    genBusy: false,
    errs: { weak: null, plan: null, scores: null },
    seq: 0,
  }

  var subjMenu = null
  function closeSubjMenu() {
    if (subjMenu && subjMenu.parentNode) subjMenu.parentNode.removeChild(subjMenu)
    subjMenu = null
    if (refs.subj) refs.subj.setAttribute('aria-expanded', 'false')
    document.removeEventListener('pointerdown', onSubjDocDown, true)
    document.removeEventListener('keydown', onSubjDocKey, true)
    window.removeEventListener('resize', closeSubjMenu)
  }
  function onSubjDocDown(e) {
    var t = e.target
    if (!subjMenu) return
    if ((t && subjMenu.contains(t)) || (refs.subj && t && refs.subj.contains(t))) return
    closeSubjMenu()
  }
  function onSubjDocKey(e) {
    if (e.key !== 'Escape' || !subjMenu) return
    e.preventDefault()
    closeSubjMenu()
    if (refs.subj) { try { refs.subj.focus() } catch (err) { /* noop */ } }
  }
  function openSubjMenu() {
    if (!refs.subj) return
    if (subjMenu) { closeSubjMenu(); return }
    var opts = state.subjects || []
    if (!opts.length) { toast('当前工作区还没挂科目'); return }
    var menu = el('div', 'xm-subj-menu')
    menu.setAttribute('role', 'listbox')
    menu.setAttribute('aria-label', '选择 AI 组卷科目')
    var h = el('div', 'xm-subj-menu-h', 'AI 组卷科目 · 共 ' + opts.length + ' 门')
    menu.appendChild(h)
    opts.forEach(function (o) {
      var on = String(o.id) === String(state.subject)
      var b = el('button', 'xm-subj-mi' + (on ? ' on' : ''))
      b.type = 'button'
      b.setAttribute('role', 'option')
      b.setAttribute('aria-selected', on ? 'true' : 'false')
      b.setAttribute('data-subject', String(o.id))
      b.appendChild(el('span', '', String(o.name || o.id)))
      if (on) b.appendChild(el('span', 'xm-subj-mi-kind', '当前'))
      b.addEventListener('click', function (ev) {
        ev.preventDefault()
        ev.stopPropagation()
        closeSubjMenu()
        if (String(o.id) === String(state.subject)) return
        setSubject(o.id)
        renderAll(null)
        toast('AI 组卷科目：' + String(o.name || o.id))
      })
      menu.appendChild(b)
    })
    document.body.appendChild(menu)
    subjMenu = menu
    refs.subj.setAttribute('aria-expanded', 'true')
    var rect = refs.subj.getBoundingClientRect()
    var mw = menu.offsetWidth
    var mh = menu.offsetHeight
    var left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - mw - 8))
    var top = rect.top - mh - 6
    if (top < 8) top = Math.min(window.innerHeight - mh - 8, rect.bottom + 6)
    menu.style.left = Math.round(left) + 'px'
    menu.style.top = Math.round(Math.max(8, top)) + 'px'
    document.addEventListener('pointerdown', onSubjDocDown, true)
    document.addEventListener('keydown', onSubjDocKey, true)
    window.addEventListener('resize', closeSubjMenu)
    var first = menu.querySelector('.xm-subj-mi.on') || menu.querySelector('.xm-subj-mi')
    if (first) { try { first.focus({ preventScroll: true }) } catch (err) { /* noop */ } }
  }
  function setSubject(id) {
    state.subject = String(id || '')
    var hit = null
    ;(state.subjects || []).forEach(function (o) { if (String(o.id) === state.subject) hit = o })
    state.subjectName = hit ? String(hit.name || hit.id) : ''
    state.papers = state.subject
      ? (state.allPapers || []).filter(function (p) { return String(p && p.subject) === state.subject })
      : (state.allPapers || []).slice()
  }
  function buildSubjects(base, ws) {
    var out = [], seen = {}
    var subs = base && Array.isArray(base.subjects) ? base.subjects : []
    subs.forEach(function (s) {
      if (!s) return
      var key = String(s.subject_id || s.id || '')
      if (!key || seen[key]) return
      seen[key] = true
      // 科名优先用 base 行带的规范 subject_name（英语 / 高等数学 / 计算机基础…）；
      // s.name 可能被 courses_extra 覆盖成长课程标题，不能拿来当科目下拉名。
      var nm = s.subject_name || (String(s.id) === key ? (s.name || SHORT[key] || key) : (SHORT[key] || s.name || key))
      out.push({ id: key, name: nm })
    })
    if (!out.length) {
      var ids = ws && Array.isArray(ws.subject_ids) ? ws.subject_ids : []
      ids.forEach(function (raw) {
        var id = String(raw || '')
        if (!id) return
        var key = id.indexOf('-bv') > 0 ? id.split('-')[0] : id
        if (seen[key]) return
        seen[key] = true
        out.push({ id: key, name: shortName(key, key) })
      })
    }
    return out
  }

  function fakeCtx() { return { file: FILE, layer: layer, root: root } }
  function clearEmptyNodes() { $$('.v16-empty, [data-v16-empty]').forEach(function (n) { n.remove() }) }
  function hideChrome(hide) {
    [refs.stats, refs.body, refs.mk].forEach(function (n) { if (n) n.style.display = hide ? 'none' : '' })
  }
  function showEmptyNode(kind, title, text, actions) {
    clearEmptyNodes()
    var node = el('div', 'v16-empty ' + (kind === 'error' ? 'v16-empty-error' : 'v16-empty-ws'))
    var inner = el('div', 'v16-empty-in')
    inner.appendChild(el('div', 'v16-empty-title', title))
    if (text) inner.appendChild(el('p', 'v16-empty-text', text))
    if (actions && actions.length) {
      var acts = el('div', 'v16-empty-acts')
      actions.forEach(function (a) {
        var b = el('button', 'btn ' + (a.primary ? 'btn-primary' : 'btn-sec'), a.label)
        b.type = 'button'
        b.addEventListener('click', function (e) { e.preventDefault(); a.onClick() })
        acts.appendChild(b)
      })
      inner.appendChild(acts)
    }
    node.appendChild(inner)
    var head = $('.page-head')
    if (head && head.parentNode === root) root.insertBefore(node, head.nextSibling)
    else root.appendChild(node)
    layer.dataset.v16Empty = '1'
  }
  function showErrorNode(err) {
    showEmptyNode('error', '加载失败', errText(err), [{ label: '重试', primary: true, onClick: function () { boot() } }])
  }

  function markLoading() {
    if (refs.meta) refs.meta.textContent = '加载中…'
    $$('.xm-stat-v').forEach(function (n, i) {
      if (i === 0) n.innerHTML = '—<i>/—</i>'
      else if (i === 1) n.innerHTML = '—<small>次</small>'
      else if (i === 2) n.innerHTML = '—<small>分</small>'
      else n.textContent = '—'
    })
    $$('.xm-meter b').forEach(function (n) { n.style.width = '0%' })
    if (refs.rows) { refs.rows.innerHTML = ''; refs.rows.appendChild(el('div', 'xm-row xm-empty', '加载中…')) }
    if (refs.cnt) refs.cnt.textContent = '—'
    if (refs.tipTag) refs.tipTag.textContent = '—'
    if (refs.tipMainB) refs.tipMainB.textContent = '加载中…'
    if (refs.tipMainS) refs.tipMainS.textContent = ''
    if (refs.tipTx) refs.tipTx.textContent = ''
    if (refs.trendSvg) refs.trendSvg.remove()
    if (refs.trend) $$('.xm-trend-empty', refs.trend).forEach(function (n) { n.remove() })
    if (refs.trendTag) refs.trendTag.textContent = '—'
    if (refs.weakTag) refs.weakTag.textContent = '—'
    if (refs.weakList) { refs.weakList.innerHTML = ''; refs.weakList.appendChild(el('div', 'xm-weak-row xm-empty', '加载中…')) }
    if (refs.subjB) refs.subjB.textContent = '…'
    refs.qtyBtns.forEach(function (b) { b.classList.remove('on') })
  }

  function cleanName(p) {
    var nm = String(p.name || p.id || '')
    var yr = String(p.year || '')
    if (yr && nm.indexOf(yr + ' 年') === 0) {
      nm = nm.replace(new RegExp('^' + yr + '\\s*年\\s*[·.]?\\s*'), '')
    }
    return nm || (yr ? (yr + ' 年真题') : '真题卷')
  }
  function paperById(id) {
    for (var i = 0; i < state.papers.length; i++) if (state.papers[i].id === id) return state.papers[i]
    return null
  }

  function renderStats() {
    var ps = state.papers
    var attempts = 0, best = null
    var touched = 0, real = 0, ai = 0, totalQ = 0
    ps.forEach(function (p) {
      attempts += Number(p.attempts || 0)
      if (p.best != null && (best == null || Number(p.best) > Number(best))) best = Number(p.best)
      if (Number(p.answered || 0) > 0 || Number(p.attempts || 0) > 0) touched += 1
      if ((p.origin || '') === 'ai-paper') ai += 1
      else real += 1
      totalQ += Number(p.total || 0)
    })
    var vals = $$('.xm-stat')
    function setV(idx, html) { if (vals[idx]) { var v = $('.xm-stat-v', vals[idx]); if (v) v.innerHTML = html } }
    setV(0, touched + '<i>/' + ps.length + '</i>')
    setV(1, attempts + '<small>次</small>')
    setV(2, (best == null ? '—' : String(best)) + '<small>分</small>')
    setV(3, String(real))
    setV(4, String(ai))
    var meter = vals[0] ? $('.xm-meter b', vals[0]) : null
    if (meter) meter.style.width = (ps.length ? Math.round(touched * 100 / ps.length) : 0) + '%'
    if (refs.stats) refs.stats.setAttribute('aria-label', '动过 ' + touched + '/' + ps.length + '，交过 ' + attempts + ' 次' + (best == null ? '' : '，最高 ' + best + ' 分'))
    return { totalQ: totalQ, attempts: attempts, best: best, touched: touched, real: real, ai: ai }
  }

  function renderRows(highlightId) {
    if (!refs.rows) return
    refs.rows.innerHTML = ''
    var ps = state.papers
    if (refs.cnt) refs.cnt.textContent = ps.length + ' 份'
    if (!ps.length) {
      var row = el('div', 'xm-row xm-empty')
      row.appendChild(el('span', 'xm-empty-tx', '当前科目还没有可用真题卷'))
      refs.rows.appendChild(row)
      return
    }
    ps.forEach(function (p, idx) {
      var isAI = (p.origin || '') === 'ai-paper'
      var attempts = Number(p.attempts || 0)
      var answered = Number(p.answered || 0)
      var total = Number(p.total || 0)
      var best = p.best != null ? Number(p.best) : null
      var doing = attempts === 0 && answered > 0
      var row = el('article', 'xm-row' + (idx === 0 ? ' on' : ''))
      row.setAttribute('data-paper-id', p.id || '')
      row.setAttribute('aria-label', cleanName(p) + (best != null ? ' · 最佳 ' + best + ' 分' : ' · 未交') + (doing ? ' · 在做' : ''))
      var idBox = el('div', 'xm-id')
      var pname = cleanName(p)
      if (isAI) {
        var mark = el('span', 'xm-ai-mark')
        var mic = el('span', 'xm-ai-mark-ic'); mic.innerHTML = SVG_SPARK
        mark.appendChild(mic)
        mark.appendChild(el('span', null, 'AI'))
        idBox.appendChild(mark)
        var nmAI = el('span', 'xm-name', pname)
        nmAI.title = pname
        idBox.appendChild(nmAI)
      } else {
        idBox.appendChild(el('span', 'xm-year', String(p.year || '—')))
        idBox.appendChild(el('span', 'xm-yr', '年'))
        var nm = el('span', 'xm-name', pname)
        nm.title = pname
        idBox.appendChild(nm)
      }
      row.appendChild(idBox)
      var qty = el('span', 'xm-qty')
      qty.appendChild(el('b', null, String(total)))
      qty.appendChild(document.createTextNode(' 题'))
      row.appendChild(qty)
      var bestBox = el('div', 'xm-best')
      if (best != null) {
        var sc = el('span', 'xm-score')
        sc.appendChild(el('b', null, String(best)))
        sc.appendChild(el('span', null, '分'))
        bestBox.appendChild(sc)
        var track = el('i', 'xm-track')
        track.setAttribute('aria-hidden', 'true')
        var tb = el('b')
        tb.style.width = Math.max(0, Math.min(100, best)) + '%'
        track.appendChild(tb)
        bestBox.appendChild(track)
      } else {
        bestBox.appendChild(el('span', 'xm-best-none', attempts > 0 ? '未判分' : '未做'))
      }
      row.appendChild(bestBox)
      var st = el('div', 'xm-st')
      if (attempts > 0) {
        st.appendChild(el('span', 'xm-st-p done', '已交'))
        st.appendChild(el('span', 'xm-st-sub', '做过 ' + attempts + ' 次'))
      } else if (doing) {
        var pDo = el('span', 'xm-st-p doing')
        var dot = el('i'); dot.setAttribute('aria-hidden', 'true')
        pDo.appendChild(dot)
        pDo.appendChild(document.createTextNode('在做'))
        st.appendChild(pDo)
        st.appendChild(el('span', 'xm-st-sub', '已答 ' + answered + ' / ' + total))
      } else {
        st.appendChild(el('span', 'xm-st-p todo', '未做'))
        st.appendChild(el('span', 'xm-st-sub', '未开始'))
      }
      row.appendChild(st)
      var label = attempts > 0 ? '重做' : (doing ? '继续' : '开始')
      var a = el('a', 'btn ' + (doing ? 'btn-primary' : 'btn-sec') + ' xm-go')
      a.setAttribute('href', 'examrun.html')
      a.setAttribute('data-paper-id', p.id || '')
      a.appendChild(el('span', null, label))
      var ico = el('span', 'xm-go-ico'); ico.innerHTML = SVG_ARROW
      a.appendChild(ico)
      row.appendChild(a)
      refs.rows.appendChild(row)
    })
    if (highlightId) {
      var hit = refs.rows.querySelector('.xm-row[data-paper-id="' + (window.CSS && CSS.escape ? CSS.escape(highlightId) : String(highlightId).replace(/"/g, '\\"')) + '"]')
      if (hit) {
        $$('.xm-row', refs.rows).forEach(function (r) { r.classList.toggle('on', r === hit) })
        hit.classList.add('is-gen')
        window.setTimeout(function () { hit.classList.remove('is-gen') }, 900)
      }
    }
  }

  function renderTip() {
    var ps = state.papers
    var plan = state.plan || {}
    var dl = plan.days_left
    if (refs.tipTag) refs.tipTag.textContent = (dl != null && Number(dl) >= 0) ? ('距考 ' + dl + ' 天') : (dl != null && Number(dl) < 0 ? '考试日期已过' : '考试日期未设')
    var pick = null
    if (ps.length) {
      var scored = ps.filter(function (p) { return p.best != null && Number(p.attempts || 0) > 0 })
      if (scored.length) {
        scored.sort(function (a, b) { return Number(a.best) - Number(b.best) })
        pick = { p: scored[0], mode: 'redo' }
      } else {
        var started = ps.filter(function (p) { return Number(p.answered || 0) > 0 })
        pick = { p: started[0] || ps[0], mode: started.length ? 'cont' : 'new' }
      }
    }
    if (pick) {
      var p = pick.p
      if (refs.tipMainB) refs.tipMainB.textContent = pick.mode === 'redo' ? ('先重做 ' + (p.year || '') + ' 年真题') : (pick.mode === 'cont' ? ('继续做 ' + (p.year || '') + ' 年真题') : ('先做 ' + (p.year || '') + ' 年真题'))
      if (refs.tipMainS) {
        if (pick.mode === 'redo') refs.tipMainS.textContent = '上次 ' + p.best + ' 分 · 做过 ' + (p.attempts || 0) + ' 次 · 共 ' + (p.total || 0) + ' 题'
        else if (pick.mode === 'cont') refs.tipMainS.textContent = '已答 ' + (p.answered || 0) + ' / ' + (p.total || 0) + ' 题 · 还没交卷'
        else refs.tipMainS.textContent = '还没交过卷 · 共 ' + (p.total || 0) + ' 题'
      }
      if (refs.tipGo) {
        refs.tipGo.textContent = pick.mode === 'redo' ? '去重做' : (pick.mode === 'cont' ? '去继续' : '去做')
        refs.tipGo.setAttribute('href', 'examrun.html')
        refs.tipGo.setAttribute('data-paper-id', p.id || '')
      }
    } else {
      if (refs.tipMainB) refs.tipMainB.textContent = '当前科目还没有可做的真题卷'
      if (refs.tipMainS) refs.tipMainS.textContent = '点下面「组一套」用 AI 组卷，或在底部切换科目'
      if (refs.tipGo) { refs.tipGo.textContent = '去组一套'; refs.tipGo.removeAttribute('data-paper-id') }
    }
    if (refs.tipTx) {
      var weak = state.weak || {}
      if (state.errs.weak) refs.tipTx.textContent = '薄弱考点没取到：' + errText(state.errs.weak)
      else if (Array.isArray(weak.parts) && weak.parts.length) {
        var top = weak.parts[0]
        refs.tipTx.textContent = '薄弱集中在「' + (top.label || top.part || '未分组') + '」等 ' + weak.parts.length + ' 块，先限时做一套再对答案。'
      } else {
        refs.tipTx.textContent = '还没有足够的作答记录（同一块至少答过 2 题才算数），先做一套记录一下。'
      }
    }
  }

  function renderTrend() {
    if (!refs.trend) return
    var sc = state.scores
    var wrap = refs.trend
    var oldSvg = $('.xm-trend-svg', wrap)
    if (oldSvg) oldSvg.remove()
    $$('.xm-trend-empty', wrap).forEach(function (n) { n.remove() })
    wrap.title = '最近交卷记录来自本机全工作区（exam_scores 不带工作区过滤）'
    if (state.errs.scores) {
      if (refs.trendTag) refs.trendTag.textContent = '—'
      var pErr = el('p', 'xm-trend-empty', '最近成绩没取到：' + errText(state.errs.scores))
      wrap.appendChild(pErr)
      return
    }
    var sessions = sc && Array.isArray(sc.sessions) ? sc.sessions.slice() : []
    var scored = sessions.filter(function (s) { return s && s.scored != null }).slice(0, 4)
    /* exam_scores 按 id 倒序：取最近 4 条再按时间正序画 */
    scored.reverse()
    if (refs.trendTag) refs.trendTag.textContent = '近 ' + scored.length + ' 次（全工作区）'
    if (!scored.length) {
      var p0 = el('p', 'xm-trend-empty', '还没有交卷记录 · 交卷后这里会画分数趋势')
      wrap.appendChild(p0)
      return
    }
    var W = 264, H = 86, x0 = 20, x1 = 234, yTop = 16, yBot = 64
    var pts = scored.map(function (s, i) {
      var n = scored.length
      var x = n === 1 ? 127 : Math.round(x0 + (x1 - x0) * i / (n - 1))
      var val = Math.max(0, Math.min(100, Number(s.scored) || 0))
      var y = Math.round(yBot - (val / 100) * (yBot - yTop))
      return { x: x, y: y, val: val, s: s }
    })
    var poly = pts.map(function (p) { return p.x + ',' + p.y }).join(' ')
    var area = 'M' + pts[0].x + ' ' + pts[0].y + ' ' + pts.slice(1).map(function (p) { return 'L' + p.x + ' ' + p.y }).join(' ') + ' L' + pts[pts.length - 1].x + ' ' + yBot + ' L' + pts[0].x + ' ' + yBot + ' Z'
    var maxPt = pts.reduce(function (a, b) { return b.val > a.val ? b : a }, pts[0])
    var html = '<svg class="xm-trend-svg" viewBox="0 0 264 86" role="img" aria-label="最近成绩 ' + esc(pts.map(function (p) { return p.val; }).join('、')) + ' 分">' +
      '<path d="M18 16H252M18 40H252M18 64H252" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 4"/>' +
      '<path d="' + area + '" fill="var(--accent-soft)" opacity=".55"/>' +
      '<polyline points="' + poly + '" fill="none" stroke="var(--accent-strong)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
    pts.forEach(function (p, i) {
      var last = i === pts.length - 1
      html += '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + (last ? 5 : 4) + '" fill="' + (last ? 'var(--accent-strong)' : 'var(--surface)') + '" stroke="var(--accent-strong)" stroke-width="2.5"/>'
    })
    pts.forEach(function (p, i) {
      var last = i === pts.length - 1
      var paper = paperById(p.s.paper_id)
      var lbl = paper && paper.year ? String(paper.year) : (p.s.ts ? shortTs(p.s.ts) : ('#' + (i + 1)))
      if (last) lbl = '本次 ' + p.val
      html += '<text x="' + p.x + '" y="78" text-anchor="middle" font-size="10" font-weight="700" fill="' + (last ? 'var(--accent-strong)' : 'var(--ink-3)') + '" font-family="var(--mono)">' + esc(lbl) + '</text>'
    })
    if (maxPt) {
      var safeX = Math.max(36, Math.min(228, maxPt.x))
      html += '<text x="' + safeX + '" y="12" text-anchor="middle" font-size="10" font-weight="800" fill="var(--ink)" font-family="var(--mono)">最高 ' + maxPt.val + '</text>'
    }
    html += '</svg>'
    var holder = el('div', 'xm-trend-holder')
    holder.innerHTML = html
    var svg = holder.firstChild
    if (svg) wrap.appendChild(svg)
  }

  function renderWeak() {
    if (!refs.weakList) return
    refs.weakList.innerHTML = ''
    if (state.errs.weak) {
      if (refs.weakTag) refs.weakTag.textContent = '—'
      refs.weakList.appendChild(el('div', 'xm-weak-row xm-empty', '薄弱考点没取到：' + errText(state.errs.weak)))
      return
    }
    var parts = state.weak && Array.isArray(state.weak.parts) ? state.weak.parts : []
    if (refs.weakTag) refs.weakTag.textContent = parts.length + ' 条'
    if (!parts.length) {
      refs.weakList.appendChild(el('div', 'xm-weak-row xm-empty', '还没有薄弱记录（同一块至少答过 2 题才算数）'))
      return
    }
    parts.forEach(function (p) {
      var a = el('a', 'xm-weak-row')
      a.setAttribute('href', 'practice.html')
      a.appendChild(el('span', 'xm-weak-n', p.label || p.part || '未分组'))
      var right = Number(p.right || 0), total = Number(p.total || 0)
      a.appendChild(el('span', 'xm-weak-r', right + ' / ' + total))
      var bar = el('i', 'xm-weak-bar')
      bar.setAttribute('aria-hidden', 'true')
      var b = el('b')
      var acc = p.accuracy != null ? Number(p.accuracy) : (total ? right * 100 / total : 0)
      b.style.width = Math.max(0, Math.min(100, Math.round(acc))) + '%'
      bar.appendChild(b)
      a.appendChild(bar)
      refs.weakList.appendChild(a)
    })
  }

  function renderHeader(totalQ) {
    if (!refs.meta) return
    var now = new Date()
    var ws = V.ws && V.ws.current ? V.ws.current() : null
    var bits = [dateKeyOf(now) + ' ' + weekdayCN(now)]
    if (ws && ws.name) bits.push(ws.name)
    bits.push(state.papers.length + ' 份卷 · ' + totalQ + ' 题')
    refs.meta.textContent = bits.join(' · ')
  }

  function renderAll(highlightId) {
    var agg = renderStats()
    renderRows(highlightId)
    renderTip()
    renderTrend()
    renderWeak()
    renderHeader(agg.totalQ)
    if (refs.subjB) {
      var subjTx = state.subjectName || '未挂科目'
      refs.subjB.textContent = subjTx
      refs.subjB.title = subjTx
    }
    if (refs.subj) refs.subj.setAttribute('aria-label', '切换 AI 组卷科目，当前：' + (state.subjectName || '未挂科目'))
    refs.qtyBtns.forEach(function (b) {
      var n = Number((b.textContent || '').replace(/[^\d]/g, '')) || 0
      var on = n === state.n
      b.classList.toggle('on', on)
      if (on) b.setAttribute('aria-current', 'true')
      else b.removeAttribute('aria-current')
    })
    if (refs.gen) refs.gen.classList.toggle('is-busy', state.genBusy)
    layer.dataset.v16Ready = state.papers.length ? 'ok' : 'empty'
    if (state.papers.length) delete layer.dataset.v16Empty
    else layer.dataset.v16Empty = '1'
    try {
      layer.dispatchEvent(new CustomEvent('v16:data', { detail: { state: { papers: state.papers, weak: state.weak, scores: state.scores }, status: state.papers.length ? 'ok' : 'empty' } }))
      layer.dispatchEvent(new CustomEvent('v16:ready', { detail: { file: FILE, status: state.papers.length ? 'ok' : 'empty' } }))
    } catch (e) { /* noop */ }
  }

  /* ---------- 交互 ---------- */
  if (refs.rows) {
    refs.rows.addEventListener('click', function (e) {
      var go = e.target && e.target.closest ? e.target.closest('.xm-go') : null
      if (go) {
        e.preventDefault()
        var pid = go.getAttribute('data-paper-id')
        if (pid) {
          if (V && V.go) V.go('examrun.html', { paper_id: pid })
          else window.location.href = 'examrun.html'
        }
        return
      }
      var row = e.target && e.target.closest ? e.target.closest('.xm-row') : null
      if (!row || row.classList.contains('xm-empty')) return
      var rows = $$('.xm-row', refs.rows)
      rows.forEach(function (x) { x.classList.toggle('on', x === row) })
    })
  }
  refs.qtyBtns.forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault()
      e.stopPropagation()
      var n = Number((a.textContent || '').replace(/[^\d]/g, '')) || 20
      state.n = n
      refs.qtyBtns.forEach(function (x) {
        var on = x === a
        x.classList.toggle('on', on)
        if (on) x.setAttribute('aria-current', 'true')
        else x.removeAttribute('aria-current')
      })
      toast('AI 组卷题量：' + n + ' 题')
    })
  })
  if (refs.subj) {
    refs.subj.addEventListener('click', function (e) {
      e.preventDefault()
      e.stopPropagation()
      openSubjMenu()
    })
  }
  if (refs.tipGo) {
    refs.tipGo.addEventListener('click', function (e) {
      var pid = refs.tipGo.getAttribute('data-paper-id')
      e.preventDefault()
      if (pid && V && V.go) { V.go('examrun.html', { paper_id: pid }); return }
      if (refs.gen) refs.gen.click()
    })
  }
  if (refs.gen) {
    refs.gen.addEventListener('click', function (e) {
      e.preventDefault()
      e.stopPropagation()
      if (state.genBusy) return
      if (!state.subject) { toast('还没挂科目，不知道组哪一门的卷'); return }
      state.genBusy = true
      if (refs.gen) refs.gen.classList.add('is-busy')
      toast('正在组卷…可能要等十几秒')
      V.api.tool('paper_make', { subject: state.subject, n: state.n }, { timeoutMs: 120000 }).then(function (res) {
        state.genBusy = false
        if (refs.gen) refs.gen.classList.remove('is-busy')
        if (!res || !res.ok) {
          var d = res && res.data ? res.data : null
          var extra = d && (d.say || d.reason) ? ' · ' + (d.say || d.reason) : ''
          toast('组卷没成：' + errText(res && res.error) + extra, 3200)
          return
        }
        var d2 = res.data || {}
        toast('已组好一套：' + (d2.name || '') + '（' + (d2.total != null ? d2.total + ' 题' : '见卷单') + '）', 2400)
        reloadPapers(d2.paper_id)
      }).catch(function (err) {
        state.genBusy = false
        if (refs.gen) refs.gen.classList.remove('is-busy')
        toast('组卷没成：' + errText(err))
      })
    })
  }

  function reloadPapers(highlightId) {
    V.api.tool('list_exam_papers', {}, { timeoutMs: 15000 }).then(function (r) {
      if (!r || !r.ok) { toast('卷单刷新失败：' + errText(r && r.error)); return }
      state.allPapers = (r.data && Array.isArray(r.data.papers)) ? r.data.papers.slice() : []
      setSubject(state.subject)
      renderAll(highlightId)
    }).catch(function (e) { toast('卷单刷新失败：' + errText(e)) })
  }

  /* ---------- 数据 ---------- */
  function loadAll() {
    var my = ++state.seq
    var calls = [
      V.api.tool('list_exam_papers', {}, { timeoutMs: 15000 }),
      V.api.tool('weak_points', { limit: 3 }, { timeoutMs: 15000 }),
      V.api.tool('plan_week', { days: 7 }, { timeoutMs: 15000 }),
      V.api.tool('exam_scores', { limit: 8 }, { timeoutMs: 15000 }),
    ]
    return Promise.all(calls).then(function (rs) {
      if (my !== state.seq || !layer.isConnected) return
      if (!rs[0] || !rs[0].ok) {
        hideChrome(true)
        showErrorNode((rs[0] && rs[0].error) || { kind: 'network', message: '卷单没取到' })
        layer.dataset.v16Ready = 'error'
        toast('加载考场失败：' + errText(rs[0] && rs[0].error))
        return
      }
      var d0 = rs[0].data || {}
      state.allPapers = Array.isArray(d0.papers) ? d0.papers.slice() : []
      state.errs = { weak: null, plan: null, scores: null }
      state.weak = null
      state.plan = null
      state.scores = null
      if (rs[1] && rs[1].ok) state.weak = rs[1].data || {}
      else state.errs.weak = (rs[1] && rs[1].error) || { kind: 'business', message: '没取到' }
      if (rs[2] && rs[2].ok) state.plan = rs[2].data || {}
      else state.errs.plan = (rs[2] && rs[2].error) || { kind: 'business', message: '没取到' }
      if (rs[3] && rs[3].ok) state.scores = rs[3].data || {}
      else state.errs.scores = (rs[3] && rs[3].error) || { kind: 'business', message: '没取到' }
      /* 默认科目优先跟卷单里已有真题的科目走（例如默认工作区第一科是 C 语言、
         卷单却全是英语卷）；没有卷时再落到工作区第一门有选项的科目。 */
      var opts = state.subjects || []
      function hasOpt(id) {
        for (var oi = 0; oi < opts.length; oi++) if (String(opts[oi].id) === String(id)) return true
        return false
      }
      var pickSub = state.subject && hasOpt(state.subject) ? state.subject : ''
      if (!pickSub) {
        for (var pi = 0; pi < state.allPapers.length; pi++) {
          var ps = state.allPapers[pi] && state.allPapers[pi].subject
          if (ps && hasOpt(ps)) { pickSub = String(ps); break }
        }
      }
      if (!pickSub) pickSub = opts.length ? String(opts[0].id) : ''
      setSubject(pickSub)
      renderAll(null)
    })
  }

  function boot() {
    if (!V) return
    clearEmptyNodes()
    hideChrome(false)
    delete layer.dataset.v16Ready
    markLoading()
    var p = V.ready && V.ready.then ? V.ready : Promise.resolve(V.getBase ? V.getBase() : null)
    p.then(function () {
      if (!layer.isConnected) return
      var base = V.getBase ? V.getBase() : null
      var err = V.baseError || null
      if (!base) {
        hideChrome(true)
        showErrorNode(err || { kind: 'network', message: '连不上本机服务' })
        layer.dataset.v16Ready = 'error'
        return
      }
      var ws = V.ws && V.ws.current ? V.ws.current() : null
      if (!ws) {
        hideChrome(true)
        clearEmptyNodes()
        if (V.ui && V.ui.workspaceEmpty) V.ui.workspaceEmpty(fakeCtx(), '还没有工作区')
        else showErrorNode({ kind: 'business', message: '还没有工作区' })
        layer.dataset.v16Ready = 'empty'
        return
      }
      state.subjects = buildSubjects(base, ws)
      state.subject = ''
      state.subjectName = ''
      state.allPapers = []
      state.papers = []
      closeSubjMenu()
      loadAll()
    }).catch(function () { /* ready 永不 reject */ })
  }


  /* 工作区切换 / 挂科目后重跑本屏（未迁移屏不走 ScreenDef.reload，这里自己接一棒） */
  var __offWs = (V && V.events && typeof V.events.on === 'function')
    ? V.events.on('ws-changed', function () { if (layer && layer.isConnected && !layer.__v16BridgeStarted) boot() })
    : null
  layer.addEventListener('v16:dispose', function () {
    closeSubjMenu()
    if (__offWs) { try { __offWs() } catch (e) { /* noop */ } __offWs = null }
  })

  /* 已迁正 ScreenDef（implemented:true）：重挂/重试/工作区切换由底座调这里重跑入口 */
  layer.__v16IntBoot = boot
  boot()
})();
