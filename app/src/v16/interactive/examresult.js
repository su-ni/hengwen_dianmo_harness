/* examresult · 考场结果：/api/exam/results/{session_id}（N2）或刚交卷响应；错题/待评/分题型真实渲染 */
(function () {
  'use strict'
  var FILE = 'examresult.html'
  if (String(window.__v16File || '').toLowerCase() !== FILE) return

  var V = window.V16Data
  var layer = V && V.currentLayer ? V.currentLayer(FILE) : null
  if (!layer) return
  var root = layer.querySelector('main.page, .mv-full-page') || layer
  var xrMain = layer.querySelector('.xr-main') || root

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
  function fmtDuration(sec) {
    if (V && V.ui && V.ui.fmt) return V.ui.fmt.duration(sec)
    var n = Math.max(0, Math.floor(Number(sec) || 0))
    var h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), s = n % 60
    return h > 0 ? h + ':' + pad2(m) + ':' + pad2(s) : m + ':' + pad2(s)
  }
  function setCount(node, text) {
    if (!node) return
    try { delete node.__mvCount } catch (e) { node.__mvCount = undefined }
    node.removeAttribute('data-mv-count')
    node.style.display = ''
    node.style.width = ''
    node.style.textAlign = ''
    node.textContent = text === null || text === undefined ? '—' : String(text)
  }

  var SVG_X = '<svg class="xr-ans-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  var SVG_OK = '<svg class="xr-ans-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
  var SVG_ARROW = '<svg class="xr-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'

  var refs = {
    topTitle: $('.xr-top-t'),
    topBtnRe: $('.xr-top-r a[href="examrun.html"]'),
    score: $('.xr-score'),
    scoreTags: $$('.xr-score-tag'),
    scoreNum: $('.xr-score-num b'),
    scoreFull: $('.xr-score-num span'),
    scoreMeta: $$('.xr-score-meta span'),
    ring: $('.xr-ring'),
    ringArc: $('.xr-ring .arc'),
    ringPct: $('.xr-ring text'),
    ringAll: $$('.xr-ring text'),
    types: $('.xr-types'),
    wrong: $('.xr-wrong'),
    whCnt: $('.xr-wh-cnt'),
    whR: $('.xr-wh-r'),
    wrows: $('.xr-wrows'),
    next: $('.xr-next'),
    steps: $$('.xr-next .xr-step'),
    foot: $('.xr-foot'),
    footRe: $('.xr-foot a[href="examrun.html"]'),
    footBack: $('.xr-foot a[href="exam.html"]'),
    footExplain: $('.xr-foot a.btn-primary'),
  }
  var RING_C = 2 * Math.PI * 68

  var state = {
    model: null,
    seq: 0,
    pendingNoteNode: null,
    shellNoteNode: null,
  }

  function go(file, params, fallbackHref) {
    if (V && V.go) { try { V.go(file, params || undefined); return } catch (e) { /* fallthrough */ } }
    window.location.href = fallbackHref || file
  }
  function explainRefOf(model) {
    if (!model) return null
    var w = model.wrong && model.wrong[0]
    if (w) return { ref: w.ref || (model.paperId + '|' + w.qno), chosen: w.chosen || '', qno: w.qno }
    if (model.detail && model.detail.length) {
      var d0 = model.detail[0]
      return { ref: model.paperId + '|' + d0.qno, chosen: d0.chosen || '', qno: d0.qno }
    }
    return null
  }

  /* ---------- 空 / 错态骨架 ---------- */
  function ensureNoteNode(cls) {
    var n = $('.' + cls, xrMain)
    if (n) return n
    n = el('p', cls)
    var score = $('.xr-score')
    if (score && score.parentNode) score.parentNode.insertBefore(n, score.nextSibling)
    else xrMain.insertBefore(n, xrMain.firstChild)
    return n
  }
  function setShell(title, text, actions, status) {
    var note = ensureNoteNode('xr-note')
    note.className = 'xr-note v16-empty ' + (status === 'error' ? 'v16-empty-error' : 'v16-empty-ws')
    note.innerHTML = ''
    var box = el('div', 'xr-note-in')
    box.appendChild(el('b', null, title))
    if (text) box.appendChild(el('span', null, text))
    if (actions && actions.length) {
      var acts = el('div', 'xr-note-acts')
      actions.forEach(function (a) {
        var b = el('button', 'btn ' + (a.primary ? 'btn-primary' : 'btn-sec'), a.label)
        b.type = 'button'
        b.addEventListener('click', function (e) { e.preventDefault(); a.onClick() })
        acts.appendChild(b)
      })
      box.appendChild(acts)
    }
    note.appendChild(box)
    note.style.display = ''
    if (refs.topTitle) refs.topTitle.textContent = title
    if (refs.scoreTags[0]) refs.scoreTags[0].textContent = title
    if (refs.scoreTags[1]) refs.scoreTags[1].textContent = '0 题 · 满分 100'
    setCount(refs.scoreNum, '—')
    if (refs.scoreFull) refs.scoreFull.textContent = '未交卷'
    if (refs.scoreMeta[0]) refs.scoreMeta[0].textContent = '答对 — / — 题'
    if (refs.scoreMeta[1]) refs.scoreMeta[1].textContent = '用时 —'
    if (refs.scoreMeta[2]) refs.scoreMeta[2].textContent = '正确率 —'
    if (refs.ringArc) refs.ringArc.setAttribute('stroke-dasharray', '0 ' + RING_C.toFixed(2))
    if (refs.ringAll[0]) refs.ringAll[0].textContent = '—'
    if (refs.ring) refs.ring.setAttribute('aria-label', '正确率 —')
    if (refs.types) {
      refs.types.innerHTML = '<div class="xr-type"><span class="xr-type-k">题型</span><span class="xr-type-v"><span class="xr-pend">—</span></span><i class="xr-track" aria-hidden="true"><b style="width:0%"></b></i></div>'
      refs.types.setAttribute('aria-label', '分题型')
    }
    if (refs.whCnt) refs.whCnt.textContent = '0 道'
    if (refs.whR) refs.whR.textContent = ''
    if (refs.wrows) {
      refs.wrows.innerHTML = ''
      var row = el('div', 'xr-wrow')
      row.appendChild(el('span', 'xr-wno', '—'))
      row.appendChild(el('span', 'xr-wtype', title))
      var ans = el('span', 'xr-ans')
      ans.appendChild(el('span', 'xr-ans-k', text || ''))
      row.appendChild(ans)
      refs.wrows.appendChild(row)
    }
    refs.steps.forEach(function (st) {
      var b = $('.xr-step-tx b', st), sp = $('.xr-step-tx span', st)
      if (b) b.textContent = '—'
      if (sp) sp.textContent = ''
    })
    if (refs.footExplain) refs.footExplain.style.display = 'none'
    layer.dataset.v16Ready = status
    if (status === 'empty' || status === 'error') layer.dataset.v16Empty = '1'
    try {
      layer.dispatchEvent(new CustomEvent('v16:data', { detail: { state: { shell: true, title: title, text: text }, status: status } }))
      layer.dispatchEvent(new CustomEvent('v16:ready', { detail: { file: FILE, status: status } }))
    } catch (e) { /* noop */ }
  }

  /* ---------- 归一化 N2 / 刚交卷响应 ---------- */
  function fromN2(d) {
    var s = d.session || {}, t = d.totals || {}
    return {
      sessionId: s.id != null ? String(s.id) : '',
      paperId: s.paper_id || (d.paper && d.paper.id) || '',
      paperName: d.paper && d.paper.name ? d.paper.name : (s.paper_id || '真题卷'),
      paperYear: d.paper ? d.paper.year : '',
      ts: s.ts || '',
      seconds: s.seconds != null ? s.seconds : 0,
      totals: t,
      rows: Array.isArray(d.rows) ? d.rows : [],
      wrong: Array.isArray(d.wrong) ? d.wrong : [],
      pending: Array.isArray(d.pending) ? d.pending : [],
      detail: Array.isArray(d.detail) ? d.detail : [],
      note: d.note || '',
    }
  }
  function fromSubmit(data, pid) {
    var t = data.totals || {}
    var rows = Array.isArray(data.rows) ? data.rows : []
    var totalQ = rows.reduce(function (a, r) { return a + (Number(r.total) || 0) }, 0)
    return {
      sessionId: data.session_id != null ? String(data.session_id) : '',
      paperId: data.paper_id || pid || '',
      paperName: data.name || data.paper_id || pid || '真题卷',
      paperYear: '',
      ts: '',
      seconds: data.seconds != null ? data.seconds : 0,
      totals: t,
      rows: rows,
      wrong: Array.isArray(data.wrong) ? data.wrong : [],
      pending: Array.isArray(data.pending_review) ? data.pending_review : [],
      detail: Array.isArray(data.detail) ? data.detail : [],
      note: data.note || data.say || '',
      totalQ: totalQ,
    }
  }

  /* ---------- 渲染 ---------- */
  function renderModel(m) {
    state.model = m
    var screenNote = ensureNoteNode('xr-note')
    screenNote.style.display = 'none'
    var t = m.totals || {}
    var totalQ = m.totalQ != null ? m.totalQ : m.rows.reduce(function (a, r) { return a + (Number(r.total) || 0) }, 0)
    if (!totalQ && t.judgeable != null) totalQ = Number(t.judgeable || 0) + Number(t.pending || 0)
    var name = m.paperName || m.paperId || '真题卷'
    if (refs.topTitle) refs.topTitle.textContent = name + ' · 交卷完成'
    if (refs.scoreTags[0]) {
      // paperName 本身常已带「2023 年 ·」前缀（如「2023 年 · 广东《公共英语》真题」），
      // 这里只在名字里还没有年份时才补，避免出现「2023 年 · 2023 年 · …」。
      var yr = String(m.paperYear || '').trim()
      var yrPrefix = yr && !new RegExp('^\\s*' + yr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*年').test(String(name).trim())
      refs.scoreTags[0].textContent = yrPrefix ? (yr + ' 年 · ' + name) : name
    }
    if (refs.scoreTags[1]) refs.scoreTags[1].textContent = totalQ + ' 题 · 满分 ' + (t.full != null ? t.full : 100)
    var scored = t.scored
    if (scored != null) {
      setCount(refs.scoreNum, scored)
      if (refs.scoreFull) refs.scoreFull.textContent = '/ ' + (t.full != null ? t.full : 100)
    } else {
      setCount(refs.scoreNum, '—')
      if (refs.scoreFull) refs.scoreFull.textContent = (t.answered ? '不判分' : '未作答')
    }
    var right = Number(t.right || 0)
    var judgeable = Number(t.judgeable || 0)
    var answered = Number(t.answered || 0)
    var accuracy = t.accuracy == null ? null : Number(t.accuracy)
    if (refs.scoreMeta[0]) refs.scoreMeta[0].textContent = '答对 ' + right + ' / ' + judgeable + ' 题'
    if (refs.scoreMeta[1]) refs.scoreMeta[1].textContent = '用时 ' + fmtDuration(m.seconds)
    if (refs.scoreMeta[2]) refs.scoreMeta[2].textContent = '正确率 ' + (accuracy == null ? '—' : (Math.round(accuracy * 10) / 10) + '%')
    var pct = accuracy == null ? null : Math.max(0, Math.min(100, accuracy))
    if (refs.ringArc) refs.ringArc.setAttribute('stroke-dasharray', (pct == null ? 0 : RING_C * pct / 100).toFixed(2) + ' ' + RING_C.toFixed(2))
    if (refs.ringAll[0]) refs.ringAll[0].textContent = pct == null ? '—' : Math.round(pct) + '%'
    if (refs.ring) refs.ring.setAttribute('aria-label', '正确率 ' + (pct == null ? '—' : Math.round(pct) + '%'))
    if (refs.score) {
      refs.score.setAttribute('aria-label', scored != null ? ('成绩 ' + scored + ' / ' + (t.full != null ? t.full : 100) + ' 分') : '未判分')
      refs.score.title = m.note || ''
    }

    /* 分题型 */
    if (refs.types) {
      var rowsHtml = ''
      var rows = Array.isArray(m.rows) ? m.rows : []
      if (!rows.length) {
        rowsHtml = '<div class="xr-type"><span class="xr-type-k">题型</span><span class="xr-type-v"><span class="xr-pend">—</span></span><i class="xr-track" aria-hidden="true"><b style="width:0%"></b></i></div>'
      } else {
        rows.forEach(function (r) {
          var label = r.label || r.type || '题型'
          var each = Number(r.each || 0)
          var judgeableRow = r.judgeable !== false && r.full != null
          if (judgeableRow) {
            var got = Number(r.got || 0), full = Number(r.full || 0)
            var bpct = full > 0 ? Math.max(0, Math.min(100, Math.round(got * 100 / full))) : 0
            rowsHtml += '<div class="xr-type"' + (r.src ? ' title="' + esc(r.src) + '"' : '') + '>' +
              '<span class="xr-type-k">' + esc(label) + '</span>' +
              '<span class="xr-type-v"><b>' + esc(String(Number(got.toFixed ? got.toFixed(2) : got))) + '</b><span>/ ' + esc(String(Number(full.toFixed ? full.toFixed(2) : full))) + '</span></span>' +
              '<i class="xr-track" aria-hidden="true"><b style="width:' + bpct + '%"></b></i></div>'
          } else {
            rowsHtml += '<div class="xr-type"' + (r.src ? ' title="' + esc(r.src) + '"' : '') + '>' +
              '<span class="xr-type-k">' + esc(label) + '</span>' +
              '<span class="xr-type-v"><span class="xr-pend">待人工评阅</span></span>' +
              '<i class="xr-track xr-track-pend" aria-hidden="true"></i></div>'
          }
        })
      }
      refs.types.innerHTML = rowsHtml
      refs.types.setAttribute('aria-label', '分题型')
    }

    /* 错题清单（+ 待人工评阅） */
    var wrong = Array.isArray(m.wrong) ? m.wrong : []
    var pending = Array.isArray(m.pending) ? m.pending : []
    /* 记下这次成绩单的全部错题，讲题页可「上一题 / 下一题」轮流看解析 */
    try {
      if (wrong.length) {
        sessionStorage.setItem('v16.explain.queue', JSON.stringify({
          paperId: m.paperId || '',
          paperName: name || '',
          items: wrong.map(function (w) {
            return {
              source: 'exam_papers',
              ref: w.ref || (m.paperId + '|' + w.qno),
              chosen: w.chosen == null ? '' : String(w.chosen),
              qno: w.qno,
              label: w.label || w.type || '题目',
            }
          }),
        }))
      } else {
        sessionStorage.removeItem('v16.explain.queue')
      }
    } catch (e) { /* noop */ }
    if (refs.whCnt) refs.whCnt.textContent = wrong.length + ' 道'
    if (refs.whR) {
      refs.whR.textContent = name + (pending.length ? ' · 待人工评阅 ' + pending.length + ' 道' : '')
      refs.whR.title = m.note || ''
    }
    if (refs.wrows) {
      refs.wrows.innerHTML = ''
      if (!wrong.length && !pending.length) {
        var row0 = el('div', 'xr-wrow')
        row0.appendChild(el('span', 'xr-wno', '—'))
        row0.appendChild(el('span', 'xr-wtype', '本次'))
        var a0 = el('span', 'xr-ans')
        a0.appendChild(el('span', 'xr-ans-k', '没有错题'))
        row0.appendChild(a0)
        refs.wrows.appendChild(row0)
      } else {
        wrong.forEach(function (w) {
          var chosen = w.chosen
          var ans = w.ans
          var opts = w.opts || {}
          var chosenTxt = chosen == null || chosen === '' ? '未存作答' : String(chosen) + (opts[chosen] ? ' · ' + String(opts[chosen]) : '')
          var ansTxt = ans == null || ans === '' ? '未存答案' : String(ans) + (opts[ans] ? ' · ' + String(opts[ans]) : '')
          var ref = w.ref || (m.paperId + '|' + w.qno)
          var row = el('div', 'xr-wrow')
          row.setAttribute('data-ref', ref)
          row.appendChild(el('span', 'xr-wno', '第 ' + w.qno + ' 题'))
          row.appendChild(el('span', 'xr-wtype', w.label || w.type || '题目'))
          var ansBox = el('span', 'xr-ans')
          ansBox.appendChild(el('span', 'xr-ans-k', '你选'))
          var bad = el('span', 'xr-ans-bad')
          bad.title = chosenTxt
          bad.innerHTML = SVG_X + esc(chosenTxt)
          ansBox.appendChild(bad)
          var ar = el('span', 'xr-ans-arrow')
          ar.innerHTML = SVG_ARROW
          ansBox.appendChild(ar)
          ansBox.appendChild(el('span', 'xr-ans-k', '正确答案'))
          var ok = el('span', 'xr-ans-ok')
          ok.title = ansTxt
          ok.innerHTML = SVG_OK + esc(ansTxt)
          ansBox.appendChild(ok)
          row.appendChild(ansBox)
          var link = el('a', 'link-strong xr-explain-link')
          link.setAttribute('href', 'explain.html')
          link.setAttribute('data-ref', ref)
          link.setAttribute('data-chosen', chosen == null ? '' : String(chosen))
          link.appendChild(el('span', null, '看解析'))
          var lic = el('span', 'xr-link-ico')
          lic.innerHTML = SVG_ARROW
          link.appendChild(lic)
          row.appendChild(link)
          refs.wrows.appendChild(row)
        })
        pending.forEach(function (p) {
          var row = el('div', 'xr-wrow xr-wrow-pend')
          row.appendChild(el('span', 'xr-wno', '第 ' + p.qno + ' 题'))
          row.appendChild(el('span', 'xr-wtype', (p.type || '题目')))
          var ansBox = el('span', 'xr-ans')
          ansBox.appendChild(el('span', 'xr-ans-k', '本机'))
          var pend = el('span', 'xr-ans-pend', p.reason || '待人工评阅')
          ansBox.appendChild(pend)
          row.appendChild(ansBox)
          refs.wrows.appendChild(row)
        })
      }
    }

    /* 下一步 */
    var ex = explainRefOf(m)
    var steps = refs.steps
    if (steps[0]) {
      var b0 = $('.xr-step-tx b', steps[0]), s0 = $('.xr-step-tx span', steps[0])
      steps[0].setAttribute('href', 'explain.html')
      steps[0].classList.toggle('is-now', !!ex)
      if (wrong.length) {
        if (b0) b0.textContent = '先弄懂 ' + wrong.length + ' 道错题'
        if (s0) s0.textContent = '第 ' + wrong[0].qno + ' 题 · ' + (wrong[0].label || wrong[0].type || '题目')
        steps[0].setAttribute('data-ref', wrong[0].ref || (m.paperId + '|' + wrong[0].qno))
        steps[0].setAttribute('data-chosen', wrong[0].chosen == null ? '' : String(wrong[0].chosen))
      } else {
        if (b0) b0.textContent = '这次没有错题'
        if (s0) s0.textContent = pending.length ? ('还有 ' + pending.length + ' 道待人工评阅') : ('答对 ' + right + ' / ' + judgeable + ' 题')
        steps[0].removeAttribute('data-ref')
        steps[0].removeAttribute('data-chosen')
      }
    }
    if (steps[1]) {
      var b1 = $('.xr-step-tx b', steps[1]), s1 = $('.xr-step-tx span', steps[1])
      steps[1].setAttribute('href', 'practice.html')
      if (b1) b1.textContent = '针对薄弱点练 10 题'
      if (s1) s1.textContent = '正确率 ' + (accuracy == null ? '—' : (Math.round(accuracy * 10) / 10) + '%') + ' · 去练习页选范围'
    }
    if (steps[2]) {
      var b2 = $('.xr-step-tx b', steps[2]), s2 = $('.xr-step-tx span', steps[2])
      steps[2].setAttribute('href', 'chat.html')
      if (b2) b2.textContent = '问问点墨排明天计划'
      if (s2) s2.textContent = '按这次成绩生成复习建议'
    }
    if (refs.footExplain) {
      refs.footExplain.style.display = ''
      if (ex) {
        refs.footExplain.setAttribute('data-ref', ex.ref)
        refs.footExplain.setAttribute('data-chosen', ex.chosen || '')
      } else {
        refs.footExplain.removeAttribute('data-ref')
      }
    }
    if (refs.topBtnRe) refs.topBtnRe.setAttribute('data-paper-id', m.paperId || '')
    if (refs.footRe) refs.footRe.setAttribute('data-paper-id', m.paperId || '')

    var noteEl = $('.xr-note', xrMain)
    if (noteEl) noteEl.style.display = 'none'
    layer.dataset.v16Ready = 'ok'
    delete layer.dataset.v16Empty
    try {
      layer.dispatchEvent(new CustomEvent('v16:data', { detail: { state: m, status: 'ok' } }))
      layer.dispatchEvent(new CustomEvent('v16:ready', { detail: { file: FILE, status: 'ok' } }))
    } catch (e) { /* noop */ }
  }

  /* ---------- 事件委托 ---------- */
  if (xrMain) {
    xrMain.addEventListener('click', function (e) {
      var t = e.target
      var link = t && t.closest ? t.closest('a, button') : null
      if (link) {
        var ref = link.getAttribute('data-ref')
        var chosen = link.getAttribute('data-chosen') || ''
        if (link.classList.contains('xr-explain-link') || (link.closest('.xr-step') && ref) || (link === refs.footExplain && link.getAttribute('data-ref'))) {
          e.preventDefault()
          if (!ref) { toast('这次没有可看解析的题'); return }
          go('explain.html', { source: 'exam_papers', ref: ref, chosen: chosen, from: 'exam' }, 'explain.html')
          return
        }
        if (link.classList.contains('xr-step') && !ref) {
          /* 没有错题时的下一步：按原 href 走，但用 V16Data.go 保路由 */
          e.preventDefault()
          var href = link.getAttribute('href') || 'practice.html'
          go(href, undefined, href)
          return
        }
        if (link.classList.contains('xr-step')) {
          e.preventDefault()
          var href2 = link.getAttribute('href') || 'practice.html'
          go(href2, undefined, href2)
          return
        }
        if (link === refs.footExplain && !ref) {
          e.preventDefault()
          toast('这次没有可看解析的题')
          return
        }
        if (link === refs.footRe || link === refs.topBtnRe) {
          e.preventDefault()
          var pid = link.getAttribute('data-paper-id')
          if (pid) go('examrun.html', { paper_id: pid }, 'examrun.html')
          else go('examrun.html', undefined, 'examrun.html')
          return
        }
        return
      }
      /* 错题行选中高亮 */
      var wrow = t && t.closest ? t.closest('.xr-wrow') : null
      if (wrow) {
        var all = $$('.xr-wrows .xr-wrow')
        var on = !wrow.classList.contains('sel')
        all.forEach(function (x) { x.classList.remove('sel') })
        if (on) wrow.classList.add('sel')
        return
      }
      var type = t && t.closest ? t.closest('.xr-type') : null
      if (type) {
        var types = $$('.xr-types .xr-type')
        var sel = !type.classList.contains('sel')
        types.forEach(function (x) { x.classList.remove('sel'); x.setAttribute('aria-pressed', 'false') })
        if (sel) { type.classList.add('sel'); type.setAttribute('aria-pressed', 'true') }
      }
    })
    xrMain.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return
      var type = e.target && e.target.closest ? e.target.closest('.xr-type') : null
      if (type) {
        e.preventDefault()
        var types = $$('.xr-types .xr-type')
        var sel = !type.classList.contains('sel')
        types.forEach(function (x) { x.classList.remove('sel'); x.setAttribute('aria-pressed', 'false') })
        if (sel) { type.classList.add('sel'); type.setAttribute('aria-pressed', 'true') }
      }
    })
  }

  /* ---------- 读参数与加载 ---------- */
  function readParams() {
    var out = {}
    try {
      var raw = sessionStorage.getItem('v16.params.' + FILE)
      if (raw) {
        sessionStorage.removeItem('v16.params.' + FILE)
        var obj = JSON.parse(raw)
        if (obj && typeof obj === 'object') out = obj
      }
    } catch (e) { /* noop */ }
    try {
      if (!out.session_id && V && typeof V.params === 'function') {
        var vp = V.params(FILE) || {}
        if (vp.session_id) out.session_id = vp.session_id
      }
    } catch (e) { /* noop */ }
    return out
  }
  function readLastPayload(sid) {
    try {
      if (sid) {
        var one = sessionStorage.getItem('v16.exam.last.' + sid)
        if (one) { var o1 = JSON.parse(one); if (o1 && o1.data) return o1 }
      }
      var raw = sessionStorage.getItem('v16.exam.last')
      if (!raw) return null
      var o = JSON.parse(raw)
      if (o && o.data && (!sid || String(o.session_id) === String(sid))) return o
      return null
    } catch (e) { return null }
  }
  function showEmptyNoSession() {
    setShell('还没有交卷记录', '先去考场做一套卷并交卷，这里才会出成绩。', [
      { label: '去考场', primary: true, onClick: function () { go('exam.html', undefined, 'exam.html') } },
      { label: '重试', onClick: function () { boot() } },
    ], 'empty')
  }

  function loadResult(sid, last) {
    var my = ++state.seq
    if (!sid) {
      if (last && last.data) {
        renderModel(fromSubmit(last.data, last.paper_id))
        return
      }
      showEmptyNoSession()
      return
    }
    if (last && last.data && String(last.session_id) === String(sid)) {
      /* 刚交卷：先用提交回执立即显示，同时用 N2 拿带题干/选项的错题明细刷新 */
      var provisional = fromSubmit(last.data, last.paper_id)
      provisional.note = provisional.note || '（显示的是刚交卷的回执；正在向本机核对完整结果）'
      renderModel(provisional)
    } else {
      if (refs.topTitle) refs.topTitle.textContent = '加载中…'
    }
    V.api.get('/api/exam/results/' + encodeURIComponent(sid), { timeoutMs: 15000 }).then(function (res) {
      if (my !== state.seq || !layer.isConnected) return
      if (!res || !res.ok) {
        var err = (res && res.error) || { kind: 'network', message: '结果没取到' }
        if (last && last.data && String(last.session_id) === String(sid)) {
          /* N2 失败但手里有刚交卷回执：保留回执渲染，提示核对失败 */
          var m = fromSubmit(last.data, last.paper_id)
          m.note = '完整结果没取到（' + errText(err) + '），下面是刚交卷的回执。'
          renderModel(m)
          return
        }
        setShell('没有这次交卷记录', errText(err), [
          { label: '去考场', primary: true, onClick: function () { go('exam.html', undefined, 'exam.html') } },
          { label: '重试', onClick: function () { boot() } },
        ], 'error')
        return
      }
      var d = res.data || {}
      if (d.ok === false || d.error) {
        setShell('没有这次交卷记录', String(d.error || '结果没取到'), [
          { label: '去考场', primary: true, onClick: function () { go('exam.html', undefined, 'exam.html') } },
          { label: '重试', onClick: function () { boot() } },
        ], 'error')
        return
      }
      renderModel(fromN2(d))
    }).catch(function (e) {
      if (my !== state.seq) return
      setShell('加载失败', errText(e), [
        { label: '去考场', primary: true, onClick: function () { go('exam.html', undefined, 'exam.html') } },
        { label: '重试', onClick: function () { boot() } },
      ], 'error')
    })
  }

  function resetLoading() {
    delete layer.dataset.v16Ready
    var note = $('.xr-note', xrMain)
    if (note) note.style.display = 'none'
    if (refs.topTitle) refs.topTitle.textContent = '加载中…'
    if (refs.score) refs.score.setAttribute('aria-label', '加载中')
    if (refs.ring) refs.ring.setAttribute('aria-label', '正确率 加载中')
    if (refs.scoreTags[0]) refs.scoreTags[0].textContent = '加载中…'
    if (refs.scoreTags[1]) refs.scoreTags[1].textContent = ''
    setCount(refs.scoreNum, '—')
    if (refs.scoreFull) refs.scoreFull.textContent = ''
    if (refs.scoreMeta[0]) refs.scoreMeta[0].textContent = '正在读取交卷结果…'
    if (refs.scoreMeta[1]) refs.scoreMeta[1].textContent = ''
    if (refs.scoreMeta[2]) refs.scoreMeta[2].textContent = ''
    if (refs.ringArc) refs.ringArc.setAttribute('stroke-dasharray', '0 ' + RING_C.toFixed(2))
    if (refs.ringAll[0]) refs.ringAll[0].textContent = '—'
    if (refs.types) refs.types.innerHTML = ''
    if (refs.whCnt) refs.whCnt.textContent = '—'
    if (refs.whR) refs.whR.textContent = ''
    if (refs.wrows) refs.wrows.innerHTML = ''
    refs.steps.forEach(function (st) {
      var b = $('.xr-step-tx b', st), sp = $('.xr-step-tx span', st)
      if (b) b.textContent = '—'
      if (sp) sp.textContent = ''
    })
    if (refs.footExplain) refs.footExplain.style.display = 'none'
  }

  function boot() {
    if (!V) return
    resetLoading()
    var params = readParams()
    var sid = params.session_id ? String(params.session_id) : ''
    var p = V.ready && V.ready.then ? V.ready : Promise.resolve(V.getBase ? V.getBase() : null)
    p.then(function () {
      if (!layer.isConnected) return
      var base = V.getBase ? V.getBase() : null
      var err = V.baseError || null
      if (!base) {
        setShell('加载失败', errText(err || { kind: 'network', message: '连不上本机服务' }), [
          { label: '去考场', primary: true, onClick: function () { go('exam.html', undefined, 'exam.html') } },
          { label: '重试', onClick: function () { boot() } },
        ], 'error')
        return
      }
      /* 结果页按 session_id 读（N2 允许读旧会话）；无工作区时不发数据请求，直接空态 */
      var ws = V.ws && V.ws.current ? V.ws.current() : null
      if (!ws) {
        setShell('还没有工作区', '先在左上角新建或切换一个工作区，再看交卷结果。', [
          { label: '新建工作区', primary: true, onClick: function () { if (V.ws && V.ws.ensureDialog) V.ws.ensureDialog('create') } },
          { label: '切换工作区', onClick: function () { if (V.ws && V.ws.ensureDialog) V.ws.ensureDialog('switch') } },
        ], 'empty')
        return
      }
      var last = readLastPayload(sid)
      loadResult(sid, last)
    }).catch(function () { /* ready 永不 reject */ })
  }

  layer.addEventListener('v16:dispose', function cleanup() {
    state.seq++
    layer.removeEventListener('v16:dispose', cleanup)
  })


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
