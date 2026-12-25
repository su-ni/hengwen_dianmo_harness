/* writing · 作文：真实 /api/writing/questions + /api/writing/drafts + writing_grade（本机能算什么就显示什么） */
(function () {
  'use strict'
  var FILE = 'writing.html'
  if (String(window.__v16File || '').toLowerCase() !== FILE) return

  var V = window.V16Data
  var layer = V && V.currentLayer ? V.currentLayer(FILE) : null
  if (!layer) return
  var root = layer.querySelector('main.page, .mv-full-page') || layer
  var stageEl = layer.querySelector('.stage') || layer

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
    var t = $('.v16-toast', stageEl)
    if (!t) { t = el('div', 'v16-toast'); stageEl.appendChild(t) }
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
  function nowStamp() {
    var d = new Date()
    return dateKeyOf(d) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes())
  }
  function shortTs(ts) {
    var s = String(ts || '')
    var m = s.match(/^\d{4}-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/)
    return m ? (m[1] + '-' + m[2] + ' ' + m[3] + ':' + m[4]) : s.slice(0, 16)
  }
  function countWords(text) {
    var m = String(text || '').match(/[A-Za-z][A-Za-z'\u2019-]*/g)
    return m ? m.length : 0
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
  function setText(node, text) { if (node) node.textContent = text === null || text === undefined ? '' : String(text) }

  var SVG_ARROW = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'

  var refs = {
    meta: $('.ph-meta'),
    kpis: $$('.wr-kpis .wr-kpi'),
    bar: $('.wr-bar'),
    segs: $('.wr-segs'),
    oldBtn: $('.wr-old'),
    oldCount: $('.wr-old b'),
    main: $('.wr-main'),
    kick: $('.wr-kick'),
    title: $('.wr-title'),
    pills: $$('.wr-pill'),
    pts: $('.wr-pts'),
    words: $('.wr-words'),
    sheet: $('.wr-sheet'),
    liveB: $('.wr-live b'),
    saved: $('.wr-saved'),
    gradeBtn: $('.wr-grade'),
    result: $('.wr-result'),
    rmeta: $('.wr-rmeta'),
    stats: $$('.wr-stat'),
    dims: $$('.wr-dim'),
    errs: $('.wr-errs'),
    advice: $('.wr-advice'),
    heads: $$('.wr-shead'),
    modelMeta: $('.wr-model-meta'),
    modelBox: $('.wr-model-box'),
    pink: $('.wr-kpi-pink'),
  }

  var state = {
    questions: null,
    dims: [],
    maxScore: 15,
    papers: [],
    paper: null,
    drafts: { total: 0, scored: 0, unscored: 0, best: null, avg_score: null, items: [] },
    currentDraft: null,
    result: null,
    gradedEssay: '',
    dirty: false,
    memoryEssays: {},
    grading: false,
    modal: null,
    seq: 0,
    draftSeq: 0,
  }

  /* ---------- 空 / 错态 ---------- */
  function fakeCtx() { return { file: FILE, layer: layer, root: root } }
  function clearEmptyNodes() { $$('.v16-empty, [data-v16-empty]').forEach(function (n) { n.remove() }) }
  function hideMain(hide) {
    if (refs.bar) refs.bar.style.display = hide ? 'none' : ''
    if (refs.main) refs.main.style.display = hide ? 'none' : ''
    var kp = $('.wr-kpis')
    if (kp) kp.style.display = hide ? 'none' : ''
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

  /* ---------- 文本与写作纸 ---------- */
  function essayText() {
    if (!refs.sheet) return ''
    var parts = $$('p, div', refs.sheet).filter(function (n) {
      if (n.parentElement && n.parentElement !== refs.sheet) return false
      return true
    })
    if (!parts.length) parts = [refs.sheet]
    var out = []
    parts.forEach(function (p) {
      var t = (p.textContent || '').replace(/\u200b/g, '').replace(/\r/g, '').trim()
      out.push(t)
    })
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  }
  function renderEssay(text) {
    if (!refs.sheet) return
    var live = $('.wr-live', refs.sheet)
    var old = $$('p', refs.sheet)
    old.forEach(function (p) { p.remove() })
    var paras = String(text || '').replace(/\r/g, '').split(/\n+/).map(function (s) { return s.trim() }).filter(function (s) { return s !== '' })
    if (!paras.length) paras = ['']
    paras.forEach(function (t) {
      var p = el('p')
      if (t) p.textContent = t
      else p.appendChild(document.createElement('br'))
      refs.sheet.appendChild(p)
    })
    if (live) refs.sheet.appendChild(live)
    refs.sheet.classList.remove('is-edit')
    applyEditable(false)
  }
  function applyEditable(on) {
    if (!refs.sheet) return
    $$('p', refs.sheet).forEach(function (p) {
      if (on) { p.setAttribute('contenteditable', 'true'); p.spellcheck = false }
      else p.removeAttribute('contenteditable')
    })
  }

  function minWords() { return state.paper ? Number(state.paper.min_words || 0) : 0 }
  function updateWordUI(n) {
    var need = minWords()
    setCount(refs.liveB, n)
    if (refs.pink) {
      var val = $('.wr-kpi-val b', refs.pink)
      setCount(val, n)
      var bar = $('.wr-prog b', refs.pink)
      if (bar) bar.style.width = (need > 0 ? Math.min(100, Math.round(n * 100 / need)) : 0) + '%'
      var flag = $('.wr-kpi-flag', refs.pink)
      if (flag) flag.textContent = need > 0 ? (n >= need ? '达标' : '未达标') : '未设词数'
      var bot = $('.wr-kpi-bot', refs.pink)
      if (bot) bot.textContent = need > 0 ? ('要求不少于 ' + need + ' 词') : '题目没有规定词数'
      var prog = $('.wr-prog', refs.pink)
      if (prog) prog.setAttribute('aria-label', n + ' 词，' + (need > 0 ? '要求不少于 ' + need + ' 词' : '未设词数要求'))
      var pillHi = refs.pills[0]
      if (pillHi) pillHi.textContent = need > 0 ? ('不少于 ' + need + ' 词') : '词数不限'
    }
  }

  /* ---------- 顶栏 / 题目 ---------- */
  function renderKpis() {
    var q = state.questions || {}
    var d = state.drafts || {}
    var years = Array.isArray(q.years) ? q.years : []
    var types = Array.isArray(q.types) ? q.types : []
    var k = refs.kpis
    if (k[0]) {
      setCount($('.wr-kpi-val b', k[0]), q.total != null ? q.total : state.papers.length)
      setText($('.wr-kpi-val span', k[0]), '道')
      var yr = years.length ? (years.length > 1 ? years[years.length - 1] + '–' + years[0] : String(years[0])) : '—'
      setText($('.wr-kpi-bot', k[0]), yr + ' · ' + (types.length || 0) + ' 种题型')
    }
    if (k[1]) {
      setCount($('.wr-kpi-val b', k[1]), d.total || 0)
      setText($('.wr-kpi-val span', k[1]), '篇')
      setText($('.wr-kpi-bot', k[1]), '已批改 ' + (d.scored || 0) + ' · 只算本机 ' + (d.unscored || 0))
    }
    if (k[2]) {
      var best = d.best
      setCount($('.wr-kpi-val b', k[2]), best == null ? '—' : best)
      setText($('.wr-kpi-val span', k[2]), best == null ? '' : '分')
      var bestItem = null
      ;(Array.isArray(d.items) ? d.items : []).forEach(function (it) {
        if (it && it.score != null && (bestItem == null || Number(it.score) > Number(bestItem.score))) bestItem = it
      })
      setText($('.wr-kpi-bot', k[2]), best == null ? '还没有模型批改过的稿' : ((bestItem && (bestItem.year || bestItem.type)) ? [bestItem.year, bestItem.type].filter(Boolean).join(' · ') : '历史最高分'))
    }
  }

  function renderHeaderMeta() {
    if (!refs.meta) return
    var now = new Date()
    var ds = dateKeyOf(now) + ' ' + weekdayCN(now)
    var q = state.questions || {}
    var d = state.drafts || {}
    var bits = [ds, '英语', (q.total != null ? q.total : state.papers.length) + ' 道题']
    bits.push((d.scored || 0) + ' 篇已批改存档')
    if (d.best != null) bits.push('最高 ' + d.best + ' 分')
    refs.meta.textContent = bits.join(' · ')
  }

  function renderSegs() {
    if (!refs.segs) return
    /* 保留 micro.js 的分段指示块，重建选项后挪回末尾并让它重新对齐选中项 */
    var ink = refs.segs.querySelector(':scope > .mv-seg-ink')
    if (ink && ink.parentNode) ink.parentNode.removeChild(ink)
    refs.segs.innerHTML = ''
    state.papers.forEach(function (p) {
      var on = state.paper && state.paper.id === p.id
      var a = el('a', 'wr-seg' + (on ? ' on' : ''))
      a.setAttribute('href', FILE)
      a.setAttribute('data-pid', p.id || '')
      if (on) a.setAttribute('aria-current', 'page')
      a.appendChild(el('span', null, String(p.year || '—')))
      a.appendChild(el('b', null, p.type || p.kind || '作文'))
      refs.segs.appendChild(a)
    })
    if (ink) {
      refs.segs.appendChild(ink)
      if (state.papers.length) ink.classList.remove('mv-hide')
      else ink.classList.add('mv-hide')
    }
    if (state.papers.length) {
      var onEl = refs.segs.querySelector(':scope > .on')
      if (onEl) {
        onEl.classList.remove('on'); onEl.classList.add('on')
        /* 切换条单行且隐藏滚动条：选中项若在可视区外，自动滚进视野 */
        window.requestAnimationFrame(function () {
          if (!onEl.isConnected) return
          var sr = refs.segs.getBoundingClientRect()
          var ar = onEl.getBoundingClientRect()
          var pad = 12
          var moved = false
          if (ar.left < sr.left + pad) { refs.segs.scrollLeft -= (sr.left + pad - ar.left); moved = true }
          else if (ar.right > sr.right - pad) { refs.segs.scrollLeft += (ar.right - sr.right + pad); moved = true }
          /* 滚动后让 micro.js 重新量一次墨块位置，否则指示块还停在滚动前的坐标 */
          if (moved) window.dispatchEvent(new Event('resize'))
        })
      }
    }
  }

  function renderPaperHeader() {
    var p = state.paper
    if (!p) {
      setText(refs.kick, '还没有题目')
      setText(refs.title, '这台机器还没有作文题库')
      refs.pills.forEach(function (x) { x.textContent = '—' })
      if (refs.pts) {
        refs.pts.innerHTML = ''
        var s = el('span', 'wr-pt')
        var i = el('i'); i.textContent = '1'
        s.appendChild(i)
        s.appendChild(document.createTextNode('还没有题目要点'))
        refs.pts.appendChild(s)
      }
      if (refs.words) {
        refs.words.innerHTML = ''
        var w = el('span', 'wr-word')
        w.appendChild(el('b', null, '—'))
        w.appendChild(el('span', null, '—'))
        refs.words.appendChild(w)
      }
      return
    }
    setText(refs.kick, [p.year, p.kind, (p.max_score || state.maxScore) + ' 分'].filter(Boolean).join(' · '))
    setText(refs.title, p.title || ((p.year || '') + ' · ' + (p.kind || '作文')))
    var count = 0
    ;(state.drafts.items || []).forEach(function (it) { if (it && it.pid === p.id) count += 1 })
    if (p.answered && p.answered > count) count = p.answered
    var pillTexts = [
      (p.min_words ? '不少于 ' + p.min_words + ' 词' : '词数不限'),
      '分值 ' + (p.max_score || state.maxScore) + ' 分',
      '写过 ' + count + ' 稿',
    ]
    refs.pills.forEach(function (x, i) { if (pillTexts[i]) x.textContent = pillTexts[i] })
    if (refs.pts) {
      refs.pts.innerHTML = ''
      var points = Array.isArray(p.points) ? p.points : []
      if (!points.length) {
        var s0 = el('span', 'wr-pt')
        var i0 = el('i'); i0.textContent = '1'
        s0.appendChild(i0)
        s0.appendChild(document.createTextNode('题目没有给要点'))
        refs.pts.appendChild(s0)
      }
      points.forEach(function (t, i) {
        var sp = el('span', 'wr-pt')
        var ic = el('i'); ic.textContent = String(i + 1)
        sp.appendChild(ic)
        sp.appendChild(document.createTextNode(String(t)))
        refs.pts.appendChild(sp)
      })
    }
    if (refs.words) {
      refs.words.innerHTML = ''
      var vocab = Array.isArray(p.vocab) ? p.vocab : []
      if (!vocab.length) {
        var w0 = el('span', 'wr-word')
        w0.appendChild(el('b', null, '—'))
        w0.appendChild(el('span', null, '题目没有给中英对照'))
        refs.words.appendChild(w0)
      }
      vocab.slice(0, 8).forEach(function (pair) {
        var cn = Array.isArray(pair) ? pair[0] : ''
        var en = Array.isArray(pair) ? pair[1] : ''
        var w = el('span', 'wr-word')
        w.appendChild(el('b', null, en || '—'))
        w.appendChild(el('span', null, cn || ''))
        refs.words.appendChild(w)
      })
    }
    if (refs.gradeBtn) refs.gradeBtn.disabled = false
  }

  /* ---------- 批改结果 ---------- */
  function ensureNoteNode() {
    var n = $('.wr-note', refs.result || root)
    if (!n && refs.result) {
      n = el('p', 'wr-note')
      var rh = $('.wr-rhead', refs.result)
      if (rh && rh.parentNode === refs.result) refs.result.insertBefore(n, rh.nextSibling)
      else refs.result.insertBefore(n, refs.result.firstChild)
    }
    return n
  }

  function renderDims(dims) {
    var meta = state.dims
    if (meta.length !== refs.dims.length) {
      /* 维度口径以题单为准；数量不同时按题单重建 */
      var box = $('.wr-dims')
      if (box && meta.length) {
        box.innerHTML = ''
        meta.forEach(function (dm, i) {
          var cls = ['wr-f-blue', 'wr-f-green', 'wr-f-violet', 'wr-f-accent'][i % 4]
          box.insertAdjacentHTML('beforeend',
            '<div class="wr-dim"><div class="wr-dim-top"><span class="wr-dim-k">' + esc(dm.label) + '</span>' +
            '<span class="wr-dim-v">— / ' + esc(dm.max) + '</span></div>' +
            '<div class="wr-track"><b class="' + cls + '" style="width:0%"></b></div></div>')
        })
        refs.dims = $$('.wr-dim')
      }
    }
    refs.dims.forEach(function (dim, i) {
      var dm = meta[i] || { label: '维度 ' + (i + 1), max: 5, key: '' }
      var v = dims && dm.key && dims[dm.key] != null ? Number(dims[dm.key]) : null
      var kEl = $('.wr-dim-k', dim); if (kEl) kEl.textContent = dm.label
      var vEl = $('.wr-dim-v', dim)
      if (vEl) vEl.textContent = v == null ? '— / ' + dm.max : (v + ' / ' + dm.max)
      var bar = $('.wr-track b', dim)
      if (bar) bar.style.width = (v == null || !dm.max ? 0 : Math.max(0, Math.min(100, Math.round(v * 100 / dm.max)))) + '%'
    })
  }

  function emptyRow(container, cls, text) {
    if (!container) return
    container.innerHTML = ''
    container.appendChild(el('div', cls, text))
  }

  function renderResult(d) {
    var scored = d && d.score != null
    var local = d && d.local ? d.local : {}
    var model = d && d.model && d.model !== 'local' ? d.model : null
    var errors = d && Array.isArray(d.errors) ? d.errors : []
    var advice = d && Array.isArray(d.advice) ? d.advice : []
    var sample = d && d.sample ? String(d.sample) : ''
    if (refs.rmeta) {
      refs.rmeta.textContent = d ? (d._ts ? shortTs(d._ts) : nowStamp()) : '未批改'
      refs.rmeta.title = d && d.note ? String(d.note) : ''
    }
    var stats = refs.stats
    if (stats[0]) {
      setCount($('.wr-stat-v b', stats[0]), scored ? d.score : '—')
      setText($('.wr-stat-v span', stats[0]), scored ? ('/ ' + (d.max_score || state.maxScore)) : '未判')
    }
    if (stats[1]) {
      setCount($('.wr-stat-v b', stats[1]), local.words != null ? local.words : '—')
      setText($('.wr-stat-v span', stats[1]), '词')
    }
    if (stats[2]) {
      setCount($('.wr-stat-v b', stats[2]), local.points_hit != null ? local.points_hit : '—')
      setText($('.wr-stat-v span', stats[2]), '/ ' + (local.points_total != null ? local.points_total : 0))
    }
    if (stats[3]) {
      var em = $('.wr-stat-v em', stats[3])
      if (em) em.textContent = local.fmt_ok === true ? '达标' : (local.fmt_ok === false ? '待改' : '—')
      stats[3].title = local.fmt_note || ''
    }
    renderDims(d && d.dims ? d.dims : null)

    if (refs.errs) {
      refs.errs.innerHTML = ''
      if (!errors.length) {
        refs.errs.appendChild(el('div', 'wr-erow', model ? '没有挑出错误' : '模型没接，本机不挑错（只算词数 / 要点 / 格式）'))
      } else {
        errors.forEach(function (e) {
          var row = el('div', 'wr-erow')
          var at = typeof e === 'string' ? e : (e.at || '')
          var fix = typeof e === 'string' ? '' : (e.fix || e.why || '')
          var tag = typeof e === 'string' ? '' : (e.type || e.why || '')
          if (e && e.why) row.title = e.why
          row.appendChild(el('s', 'wr-wrong', at))
          var arrow = el('span', 'wr-erow-arrow')
          arrow.innerHTML = SVG_ARROW
          row.appendChild(arrow)
          row.appendChild(el('b', 'wr-right', fix || '—'))
          if (tag) row.appendChild(el('span', 'wr-etag', tag))
          refs.errs.appendChild(row)
        })
      }
    }
    if (refs.advice) {
      refs.advice.innerHTML = ''
      if (!advice.length) {
        refs.advice.appendChild(el('div', 'wr-arow', model ? '没有额外建议' : '模型没接，暂无升格建议'))
      } else {
        advice.forEach(function (a) {
          var row = el('div', 'wr-arow')
          var i = el('i'); i.setAttribute('aria-hidden', 'true')
          row.appendChild(i)
          row.appendChild(el('span', null, String(a)))
          refs.advice.appendChild(row)
        })
      }
    }
    refs.heads.forEach(function (sh) {
      var h = $('h3', sh), n = $('.wr-n', sh)
      if (!h || !n) return
      if ((h.textContent || '').trim() === '挑出来的错') n.textContent = errors.length + ' 处'
      else if ((h.textContent || '').trim() === '建议') n.textContent = advice.length + ' 条'
    })
    if (refs.modelMeta) refs.modelMeta.textContent = sample ? ((d.type || (state.paper && state.paper.kind) || '作文') + ' · 模型升格片段') : (model ? '模型未给范文' : '模型未接')
    if (refs.modelBox) {
      refs.modelBox.innerHTML = ''
      var mp = el('p')
      if (sample) mp.textContent = sample
      else mp.textContent = model ? '这次模型没有给出范文。' : '模型没接，这里没有范文；本机只算了词数、要点命中与格式，语言与文采不给分。'
      refs.modelBox.appendChild(mp)
    }
    var noteEl = ensureNoteNode()
    if (noteEl) {
      noteEl.textContent = d && d.note ? String(d.note) : ''
      noteEl.style.display = d && d.note ? '' : 'none'
    }
  }

  function renderNoResult() {
    if (refs.rmeta) { refs.rmeta.textContent = '还没批改'; refs.rmeta.title = '' }
    var stats = refs.stats
    if (stats[0]) { setCount($('.wr-stat-v b', stats[0]), '—'); setText($('.wr-stat-v span', stats[0]), '未判') }
    if (stats[1]) { setCount($('.wr-stat-v b', stats[1]), '—'); setText($('.wr-stat-v span', stats[1]), '词') }
    if (stats[2]) { setCount($('.wr-stat-v b', stats[2]), '—'); setText($('.wr-stat-v span', stats[2]), '/ 0') }
    if (stats[3]) { var em = $('.wr-stat-v em', stats[3]); if (em) em.textContent = '—' }
    renderDims(null)
    emptyRow(refs.errs, 'wr-erow', '还没有批改结果')
    emptyRow(refs.advice, 'wr-arow', '写完点「批改」')
    refs.heads.forEach(function (sh) {
      var h = $('h3', sh), n = $('.wr-n', sh)
      if (!h || !n) return
      if ((h.textContent || '').trim() === '挑出来的错') n.textContent = '0 处'
      else if ((h.textContent || '').trim() === '建议') n.textContent = '0 条'
    })
    if (refs.modelMeta) refs.modelMeta.textContent = '—'
    if (refs.modelBox) { refs.modelBox.innerHTML = ''; refs.modelBox.appendChild(el('p', null, '点「批改」后，这里会显示本机算出来的词数 / 要点 / 格式；模型没接时语言与文采不给分、也没有范文。')) }
    var noteEl = ensureNoteNode()
    if (noteEl) { noteEl.textContent = ''; noteEl.style.display = 'none' }
  }

  function resultFromDraft(d) {
    if (!d) return null
    var local = d.local_json && typeof d.local_json === 'object' ? d.local_json : null
    var mj = d.model_json && typeof d.model_json === 'object' ? d.model_json : null
    var hasLocal = local && Object.keys(local).length > 0 && local.words != null
    if (!hasLocal && !mj) return null
    var model = d.model && d.model !== 'local' ? d.model : (mj ? (d.model || 'model') : null)
    return {
      local: local || {},
      model: model,
      score: d.score == null ? null : d.score,
      dims: mj ? mj.dims : null,
      errors: mj && Array.isArray(mj.errors) ? mj.errors : [],
      advice: mj && Array.isArray(mj.advice) ? mj.advice : [],
      sample: mj ? mj.sample : null,
      note: d.score == null ? '这一版只算了本机可量化的部分（词数 / 要点 / 格式）；模型没接，语言与文采不给分。' : '',
      max_score: d.max_score,
      type: d.type || d.kind || '',
      paper_title: d.title || '',
      _ts: d.ts,
    }
  }

  /* ---------- 当前题与草稿 ---------- */
  function countDraftVersions(pid) {
    var n = 0
    ;(state.drafts.items || []).forEach(function (it) { if (it && it.pid === pid) n += 1 })
    return Math.max(n, (state.paper && state.paper.answered) || 0)
  }
  function updateSavedLabel() {
    if (!refs.saved) return
    var d = state.currentDraft
    if (!d) {
      refs.saved.textContent = state.dirty ? '正文有改动 · 点「批改」会存档并批改' : '还没写过 · 本机'
      return
    }
    var modelTxt = (d.model && d.model !== 'local') ? d.model : '本机'
    refs.saved.textContent = '草稿 #' + (d.id != null ? d.id : '?') + ' · ' + shortTs(d.ts) + ' · ' + modelTxt + (state.dirty ? ' · 正文有改动（未保存）' : '')
  }

  function applyDraftToPaper(d) {
    state.currentDraft = d
    if (d && d.pid) delete state.memoryEssays[d.pid]
    var essay = d && typeof d.essay === 'string' ? d.essay : ''
    renderEssay(essay)
    state.result = resultFromDraft(d)
    state.gradedEssay = essay.trim()
    state.dirty = false
    if (refs.main) refs.main.classList.remove('result-off')
    if (state.result) renderResult(state.result)
    else renderNoResult()
    updateWordUI(countWords(essay))
    updateSavedLabel()
  }

  function selectPaper(pid, opts) {
    opts = opts || {}
    /* 记住当前题未保存的正文（不写库） */
    if (state.paper && state.dirty) state.memoryEssays[state.paper.id] = essayText()
    var p = null
    for (var i = 0; i < state.papers.length; i++) if (state.papers[i].id === pid) { p = state.papers[i]; break }
    if (!p) p = state.papers[0] || null
    state.paper = p
    state.currentDraft = null
    state.result = null
    state.gradedEssay = ''
    state.dirty = false
    state.draftSeq += 1
    renderSegs()
    renderPaperHeader()
    if (!p) {
      renderEssay('')
      renderNoResult()
      updateWordUI(0)
      observeEmptyBank()
      return
    }
    if (state.memoryEssays[p.id] != null) {
      renderEssay(state.memoryEssays[p.id])
      state.dirty = true
      if (refs.main) refs.main.classList.remove('result-off')
      renderNoResult()
      updateWordUI(countWords(state.memoryEssays[p.id]))
      updateSavedLabel()
    } else {
      renderEssay('')
      renderNoResult()
      updateWordUI(0)
      updateSavedLabel()
    }
    /* 看有没有这题的历史草稿；有就取最近一条回填 */
    var hit = null
    ;(state.drafts.items || []).forEach(function (it) {
      if (it && it.pid === p.id && (!hit || Number(it.id) > Number(hit.id))) hit = it
    })
    var pendingMemory = state.memoryEssays[p.id] != null
    if (!hit) {
      if (!pendingMemory) { state.currentDraft = null; updateSavedLabel() }
      return
    }
    if (!pendingMemory && refs.saved) refs.saved.textContent = '读取草稿中…'
    var my = ++state.draftSeq
    var pidNow = p.id
    V.api.get('/api/writing/drafts/' + encodeURIComponent(String(hit.id)), { timeoutMs: 15000 }).then(function (res) {
      if (my !== state.draftSeq || !layer.isConnected) return
      if (!state.paper || state.paper.id !== pidNow) return
      if (!res || !res.ok || !res.data || !res.data.draft) {
        if (!pendingMemory) updateSavedLabel()
        return
      }
      if (pendingMemory) { state.currentDraft = res.data.draft; updateSavedLabel(); return }
      applyDraftToPaper(res.data.draft)
      if (opts.toastOpen) toast('已打开 ' + [res.data.draft.year, res.data.draft.type || res.data.draft.kind].filter(Boolean).join(' · ') + ' 的存档')
    }).catch(function () {
      if (my === state.draftSeq) updateSavedLabel()
    })
  }

  /* ---------- 我的作文弹层 ---------- */
  function closeModal() {
    if (state.modal && state.modal.parentNode) state.modal.parentNode.removeChild(state.modal)
    state.modal = null
    if (refs.oldBtn) { refs.oldBtn.classList.remove('is-on'); refs.oldBtn.setAttribute('aria-pressed', 'false') }
  }
  function openModal() {
    if (state.modal) { closeModal(); return }
    var items = Array.isArray(state.drafts.items) ? state.drafts.items : []
    var d = state.drafts || {}
    var m = el('div', 'wr-modal')
    m.setAttribute('role', 'dialog')
    m.setAttribute('aria-modal', 'true')
    m.setAttribute('aria-label', '我的作文')
    var listHtml = ''
    if (!items.length) {
      listHtml = '<div class="wr-mrow"><span class="wr-mrow-tx"><b>还没有写过作文</b><span>写完点「批改」就会存进这里</span></span></div>'
    } else {
      items.forEach(function (it) {
        var scoreTxt = it.score != null ? String(it.score) : '—'
        var sub = shortTs(it.ts) + ' · ' + (it.essay_chars != null ? it.essay_chars + ' 字' : '') +
          ' · ' + (it.scored ? '模型批改' : (it.model === 'local' ? '只算本机' : '未批改')) +
          ' · 最高 ' + (it.max_score != null ? it.max_score : state.maxScore) + ' 分'
        listHtml += '<div class="wr-mrow" data-id="' + esc(it.id) + '" data-pid="' + esc(it.pid) + '" role="button" tabindex="0">' +
          '<span class="wr-mrow-score">' + esc(scoreTxt) + '</span>' +
          '<span class="wr-mrow-tx"><b>' + esc([it.year, it.type || it.kind, it.title].filter(Boolean).join(' · ') || it.pid || '作文') + '</b>' +
          '<span>' + esc(sub) + '</span></span>' +
          '<span class="wr-mrow-go">' + (it.scored ? '回看批改 →' : '打开 →') + '</span></div>'
      })
    }
    m.innerHTML =
      '<div class="wr-modal-card">' +
        '<div class="wr-modal-h"><h2>我的作文 · 存档</h2><span class="tag">' + esc((d.total || 0) + ' 篇 · 本机') + '</span>' +
          '<button class="wr-modal-x" type="button" aria-label="关闭">✕</button></div>' +
        '<div class="wr-modal-list">' + listHtml + '</div>' +
        '<div class="wr-modal-tip">所有写完并批改过的作文都会留在这里（按当前工作区，最新在前，最多显示 20 条）；点一条即可打开该题并回看批改。</div>' +
      '</div>'
    stageEl.appendChild(m)
    state.modal = m
    if (refs.oldBtn) { refs.oldBtn.classList.add('is-on'); refs.oldBtn.setAttribute('aria-pressed', 'true') }
    var x = $('.wr-modal-x', m)
    if (x) x.addEventListener('click', closeModal)
    m.addEventListener('click', function (e) { if (e.target === m) closeModal() })
    $$('.wr-mrow[data-id]', m).forEach(function (row) {
      function pick() {
        var pid = row.getAttribute('data-pid')
        closeModal()
        if (state.paper && state.dirty) state.memoryEssays[state.paper.id] = essayText()
        selectPaper(pid, { toastOpen: true })
      }
      row.addEventListener('click', pick)
      row.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick() } })
    })
  }

  /* ---------- 批改 ---------- */
  function setGradeBusy(busy) {
    state.grading = !!busy
    if (!refs.gradeBtn) return
    refs.gradeBtn.disabled = !!busy
    var span = $('span', refs.gradeBtn)
    if (span) span.textContent = busy ? '批改中…' : '批改'
  }
  function refreshDrafts() {
    if (!V || !V.api) return Promise.resolve()
    var my = state.seq
    return V.api.get('/api/writing/drafts', { query: { limit: 20, offset: 0 }, timeoutMs: 15000 }).then(function (res) {
      if (my !== state.seq || !layer.isConnected) return
      if (res && res.ok && res.data && !res.data.empty) {
        var d = res.data
        state.drafts = {
          total: Number(d.total || 0),
          scored: Number((d.stats && d.stats.scored) || 0),
          unscored: Number((d.stats && d.stats.unscored) || 0),
          best: d.stats ? d.stats.best : null,
          avg_score: d.stats ? d.stats.avg_score : null,
          items: Array.isArray(d.items) ? d.items : [],
        }
        renderKpis()
        renderHeaderMeta()
        if (refs.oldCount) refs.oldCount.textContent = String(state.drafts.total)
        renderPaperHeader()
      }
    }).catch(function () { /* 非致命 */ })
  }

  function doGrade() {
    if (!state.paper) { toast('还没有题目可批改'); return }
    var essay = essayText()
    if (!essay.trim()) { toast('先写点作文再批改'); return }
    if (state.grading) return
    if (state.result && state.gradedEssay === essay.trim() && !state.dirty) {
      var off = refs.main ? refs.main.classList.toggle('result-off') : false
      if (off) toast('已收起批改结果 · 再点「批改」展开')
      else { toast('已展开批改结果'); renderResult(state.result) }
      return
    }
    var pid = state.paper.id
    var my = state.seq
    setGradeBusy(true)
    toast('正在批改…本机先算词数 / 要点 / 格式')
    V.api.tool('writing_grade', { pid: pid, essay: essay, save: true }, { write: true, timeoutMs: 120000 }).then(function (res) {
      if (my !== state.seq || !layer.isConnected) return
      setGradeBusy(false)
      if (!res || !res.ok) {
        toast('批改失败：' + errText(res && res.error))
        return
      }
      var d = res.data || {}
      if (d.error) { toast('批改失败：' + d.error); return }
      state.result = d
      state.gradedEssay = essay.trim()
      state.dirty = false
      delete state.memoryEssays[pid]
      if (d.saved_id != null) {
        state.currentDraft = {
          id: d.saved_id, ts: nowStamp(), pid: pid, essay: essay,
          model: d.model || 'local', score: d.score == null ? null : d.score,
          local_json: d.local || null,
          model_json: d.model ? { dims: d.dims, errors: d.errors, advice: d.advice, sample: d.sample, type: d.type, paper_title: d.paper_title } : null,
          max_score: d.max_score, type: d.type, kind: d.kind, title: d.paper_title,
        }
      }
      if (refs.main) refs.main.classList.remove('result-off')
      renderResult(d)
      updateWordUI(countWords(essay))
      updateSavedLabel()
      toast(d.say || ('批改完成' + (d.score != null ? ' · ' + d.score + ' / ' + (d.max_score || state.maxScore) + ' 分' : ' · 本机部分已算')))
      refreshDrafts()
    }).catch(function (e) {
      if (my !== state.seq) return
      setGradeBusy(false)
      toast('批改失败：' + errText(e))
    })
  }

  /* ---------- 空题库 ---------- */
  function observeEmptyBank() {
    if (!refs.sheet) return
    var live = $('.wr-live', refs.sheet)
    $$('p', refs.sheet).forEach(function (p) { p.remove() })
    var p0 = el('p')
    p0.appendChild(document.createTextNode('这台机器还没有作文题库（'))
    p0.appendChild(el('u', 'wr-mk', 'writing_bank.json'))
    p0.appendChild(document.createTextNode(' 不在数据目录里），所以这里没有题目可写。'))
    refs.sheet.insertBefore(p0, live || null)
    if (live) refs.sheet.appendChild(live)
    refs.sheet.classList.remove('is-edit')
    applyEditable(false)
    if (refs.gradeBtn) refs.gradeBtn.disabled = true
    if (refs.saved) refs.saved.textContent = '没有题目'
    if (refs.liveB) setCount(refs.liveB, 0)
    renderNoResult()
  }

  /* ---------- 事件 ---------- */
  /* 年份/题型条单行且隐藏滚动条：鼠标停在 tab 条上滚动滚轮时，把上下滚映射为左右滚 */
  var onSegWheel = function (e) {
    var el = refs.segs
    if (!el) return
    var max = el.scrollWidth - el.clientWidth
    if (max <= 1) return
    var dx = Number(e.deltaX) || 0
    var dy = Number(e.deltaY) || 0
    var raw = Math.abs(dx) > Math.abs(dy) ? dx : dy
    if (!raw) return
    var mult = e.deltaMode === 1 ? 18 : (e.deltaMode === 2 ? el.clientWidth : 1)
    var next = Math.max(0, Math.min(max, el.scrollLeft + raw * mult))
    if (next === el.scrollLeft) return /* 已经到头：不拦截，让页面还能正常上下滚 */
    e.preventDefault()
    el.scrollLeft = next
  }
  if (refs.segs) {
    refs.segs.addEventListener('wheel', onSegWheel, { passive: false })
    refs.segs.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('.wr-seg') : null
      if (!a) return
      e.preventDefault()
      var pid = a.getAttribute('data-pid')
      if (!pid) return
      if (state.paper && state.paper.id === pid) return
      selectPaper(pid, {})
      if (state.paper) toast('已切换到 ' + state.paper.year + ' · ' + (state.paper.type || state.paper.kind || '作文'))
    })
  }
  if (refs.oldBtn) {
    refs.oldBtn.addEventListener('click', function (e) {
      e.preventDefault()
      openModal()
    })
  }
  if (refs.gradeBtn) {
    refs.gradeBtn.addEventListener('click', function () { doGrade() })
  }
  if (refs.sheet) {
    refs.sheet.addEventListener('click', function (e) {
      if (!state.paper) return
      if (!refs.sheet.classList.contains('is-edit')) {
        refs.sheet.classList.add('is-edit')
        applyEditable(true)
        var p = e.target && e.target.closest ? e.target.closest('p') : null
        if (p) { try { p.focus() } catch (err) { /* ignore */ } }
        toast('写作区可编辑 · 词数实时统计')
      }
      if (refs.modelBox) refs.modelBox.classList.remove('is-focus')
    })
    refs.sheet.addEventListener('input', function () {
      state.dirty = true
      updateWordUI(countWords(essayText()))
      updateSavedLabel()
    })
  }
  if (refs.modelBox) {
    refs.modelBox.addEventListener('click', function () {
      var on = refs.modelBox.classList.toggle('is-focus')
      if (on && refs.sheet) {
        refs.sheet.classList.remove('is-edit')
        applyEditable(false)
        toast('范文聚焦：' + ((refs.modelMeta && refs.modelMeta.textContent) || ''))
      } else if (!on) {
        toast('已退出范文聚焦')
      }
    })
  }
  var onDocKey = function (e) { if (e.key === 'Escape') closeModal() }
  document.addEventListener('keydown', onDocKey)
  layer.addEventListener('v16:dispose', function cleanup() {
    document.removeEventListener('keydown', onDocKey)
    if (refs.segs) refs.segs.removeEventListener('wheel', onSegWheel)
    closeModal()
    state.seq++
    state.draftSeq++
    layer.removeEventListener('v16:dispose', cleanup)
  })

  /* ---------- 加载 ---------- */
  function markLoading() {
    if (refs.meta) refs.meta.textContent = '加载中…'
    refs.kpis.forEach(function (k) {
      var b = $('.wr-kpi-val b', k)
      if (b) setCount(b, '—')
      var bot = $('.wr-kpi-bot', k)
      if (bot) bot.textContent = '加载中…'
    })
    if (refs.segs) refs.segs.innerHTML = ''
    if (refs.oldCount) refs.oldCount.textContent = '—'
    setText(refs.kick, '')
    setText(refs.title, '加载中…')
    refs.pills.forEach(function (x) { x.textContent = '—' })
    if (refs.pts) refs.pts.innerHTML = ''
    if (refs.words) refs.words.innerHTML = ''
    if (refs.sheet) renderEssay('')
    if (refs.liveB) setCount(refs.liveB, '—')
    if (refs.saved) refs.saved.textContent = '加载中…'
    if (refs.gradeBtn) refs.gradeBtn.disabled = true
    if (refs.rmeta) refs.rmeta.textContent = '加载中…'
    refs.stats.forEach(function (s) {
      var b = $('.wr-stat-v b', s)
      if (b) setCount(b, '—')
      var em = $('.wr-stat-v em', s)
      if (em) em.textContent = '—'
    })
    refs.dims.forEach(function (dim) {
      var v = $('.wr-dim-v', dim); if (v) v.textContent = '— / —'
      var bar = $('.wr-track b', dim); if (bar) bar.style.width = '0%'
    })
    if (refs.errs) refs.errs.innerHTML = ''
    if (refs.advice) refs.advice.innerHTML = ''
    if (refs.modelMeta) refs.modelMeta.textContent = '—'
    if (refs.modelBox) refs.modelBox.innerHTML = ''
  }

  function renderReady(d) {
    var q = d.questions || {}
    var dr = d.drafts || {}
    state.questions = q
    state.dims = Array.isArray(q.dims) ? q.dims.slice() : []
    state.maxScore = Number(q.max_score || 15)
    state.papers = (Array.isArray(q.papers) ? q.papers : []).slice().sort(function (a, b) { return String(b.year || '').localeCompare(String(a.year || '')) })
    state.drafts = {
      total: Number(dr.total || 0),
      scored: Number((dr.stats && dr.stats.scored) || 0),
      unscored: Number((dr.stats && dr.stats.unscored) || 0),
      best: dr.stats ? dr.stats.best : null,
      avg_score: dr.stats ? dr.stats.avg_score : null,
      items: Array.isArray(dr.items) ? dr.items : [],
    }
    clearEmptyNodes()
    hideMain(false)
    renderKpis()
    renderHeaderMeta()
    if (refs.oldCount) refs.oldCount.textContent = String(state.drafts.total)
    if (!state.papers.length) {
      state.paper = null
      renderSegs()
      renderPaperHeader()
      observeEmptyBank()
      layer.dataset.v16Ready = 'empty'
      layer.dataset.v16Empty = '1'
      try { layer.dispatchEvent(new CustomEvent('v16:data', { detail: { state: { papers: [], questions: q }, status: 'empty' } })); layer.dispatchEvent(new CustomEvent('v16:ready', { detail: { file: FILE, status: 'empty' } })) } catch (e) { /* noop */ }
      return
    }
    selectPaper(state.papers[0].id, {})
    layer.dataset.v16Ready = 'ok'
    delete layer.dataset.v16Empty
    try {
      layer.dispatchEvent(new CustomEvent('v16:data', { detail: { state: { papers: state.papers, drafts: state.drafts, questions: q }, status: 'ok' } }))
      layer.dispatchEvent(new CustomEvent('v16:ready', { detail: { file: FILE, status: 'ok' } }))
    } catch (e) { /* noop */ }
  }

  function loadAll() {
    var my = ++state.seq
    var p1 = V.api.get('/api/writing/questions', { timeoutMs: 15000 })
    var p2 = V.api.get('/api/writing/drafts', { query: { limit: 20, offset: 0 }, timeoutMs: 15000 })
    return Promise.all([p1, p2]).then(function (rs) {
      if (my !== state.seq || !layer.isConnected) return
      var qr = rs[0], dr = rs[1]
      if (!qr || !qr.ok) {
        hideMain(true)
        showErrorNode((qr && qr.error) || { kind: 'network', message: '作文题库没取到' })
        layer.dataset.v16Ready = 'error'
        toast('加载作文题库失败：' + errText(qr && qr.error))
        return
      }
      if (!dr || !dr.ok) {
        hideMain(true)
        showErrorNode((dr && dr.error) || { kind: 'network', message: '作文存档没取到' })
        layer.dataset.v16Ready = 'error'
        toast('加载作文存档失败：' + errText(dr && dr.error))
        return
      }
      renderReady({ questions: qr.data || {}, drafts: dr.data || {} })
    })
  }

  function boot() {
    if (!V) return
    clearEmptyNodes()
    hideMain(false)
    delete layer.dataset.v16Ready
    markLoading()
    var p = V.ready && V.ready.then ? V.ready : Promise.resolve(V.getBase ? V.getBase() : null)
    p.then(function () {
      if (!layer.isConnected) return
      var base = V.getBase ? V.getBase() : null
      var err = V.baseError || null
      if (!base) {
        hideMain(true)
        showErrorNode(err || { kind: 'network', message: '连不上本机服务' })
        layer.dataset.v16Ready = 'error'
        return
      }
      var ws = V.ws && V.ws.current ? V.ws.current() : null
      if (!ws) {
        hideMain(true)
        clearEmptyNodes()
        if (V.ui && V.ui.workspaceEmpty) V.ui.workspaceEmpty(fakeCtx(), '还没有工作区')
        else showErrorNode({ kind: 'business', message: '还没有工作区' })
        layer.dataset.v16Ready = 'empty'
        return
      }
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
