/* examrun · 考场作答：/api/exam/papers/{id}/full 取卷 → 作答/标记/切题 → submit_exam 真实交卷 → examresult */
(function () {
  'use strict'
  var FILE = 'examrun.html'
  if (String(window.__v16File || '').toLowerCase() !== FILE) return

  var V = window.V16Data
  var layer = V && V.currentLayer ? V.currentLayer(FILE) : null
  if (!layer) return
  var root = layer.querySelector('main.page, .mv-full-page') || layer
  var erMain = layer.querySelector('.er-main') || root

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
  function fmtSec(s) {
    s = Math.max(0, Math.floor(Number(s) || 0))
    var m = Math.floor(s / 60), x = s % 60
    return pad2(m) + ':' + pad2(x)
  }

  var elTitle = $('.er-title')
  var elTimer = $('.er-timer b')
  var elCard = $('.er-card')
  var elCardHead = $('.er-card-head')
  var elTag = $('.er-tag')
  var elSrc = $('.er-src')
  var elStem = $('.er-stem')
  var elFig = $('#er-fig')
  var elOpts = $('.er-opts')
  var elWrite = $('.er-write')
  var elSt = $('.er-stext')
  var elSub = $('.er-ssub')
  var elTrack = $('.er-track')
  var elGrid = $('.er-grid')
  var elCnt = $('.er-sheet-cnt')
  var elMeta = $$('.er-sheet-meta span')
  var elSubmit = $('.er-submit')
  var elSheet = $('.er-sheet')
  var elStateBox = $('.er-state')
  var navBtns = $$('.er-nav button')
  var btnPrev = navBtns[0], btnNext = navBtns[1]
  var elSheetBtn = $('.er-sheet-btn')
  var elSheetBtnN = $('.er-sheet-btn-n')
  var elSheetX = $('.er-sheet-x')
  var elScrim = $('#er-sheet-scrim')

  function setSheetOpen(on) {
    if (!layer) return
    layer.classList.toggle('er-sheet-open', !!on)
    if (elScrim) elScrim.hidden = !on
    if (elSheetBtn) elSheetBtn.setAttribute('aria-expanded', on ? 'true' : 'false')
    if (on) {
      window.requestAnimationFrame(function () {
        try { fitGridRows() } catch (e) { /* noop */ }
      })
    }
  }
  function sheetIsOpen() { return !!(layer && layer.classList.contains('er-sheet-open')) }

  /* 材料区（真实试卷的阅读原文/完形/语法填空材料）插在题卡头后面：
     带「翻译 / 看译文」工具条；原文与译文在同一滚动区切换，不把题目顶走 */
  var elMaterial = null
  var elMatBody = null
  var elMatTrans = null
  var matTrBtn = null
  var matToggle = null
  var matState = { src: '', text: '', showing: false }
  if (elCardHead && elCardHead.parentNode) {
    elMaterial = el('div', 'er-material')
    elMaterial.setAttribute('aria-label', '材料')
    var matBar = el('div', 'er-mat-bar')
    matBar.appendChild(el('span', 'er-mat-t', '阅读材料'))
    matToggle = el('button', 'er-mat-toggle', '看译文')
    matToggle.type = 'button'
    matToggle.hidden = true
    matTrBtn = el('button', 'er-mat-tr', '翻译')
    matTrBtn.type = 'button'
    matBar.appendChild(matToggle)
    matBar.appendChild(matTrBtn)
    elMatBody = el('div', 'er-mat-body')
    elMatTrans = el('div', 'er-mat-trans v16-md')
    elMatTrans.hidden = true
    elMaterial.appendChild(matBar)
    elMaterial.appendChild(elMatBody)
    elMaterial.appendChild(elMatTrans)
    elCardHead.parentNode.insertBefore(elMaterial, elCardHead.nextSibling)
  }

  function setMatView(showTrans) {
    if (!elMatBody || !elMatTrans) return
    var on = !!showTrans && !!matState.text
    matState.showing = on
    elMatBody.hidden = on
    elMatTrans.hidden = !on
    if (matToggle) {
      matToggle.hidden = !matState.text
      matToggle.textContent = on ? '看原文' : '看译文'
    }
    if (matTrBtn) matTrBtn.textContent = matState.text ? (on ? '重新翻译' : '翻译') : '翻译'
  }
  function resetMatTrans() {
    matState = { src: '', text: '', showing: false }
    if (elMatBody) elMatBody.hidden = false
    if (elMatTrans) { elMatTrans.replaceChildren(); elMatTrans.hidden = true }
    if (matToggle) { matToggle.hidden = true; matToggle.textContent = '看译文' }
    if (matTrBtn) { matTrBtn.disabled = false; matTrBtn.textContent = '翻译' }
  }
  function translateMaterial() {
    var q = curQ()
    var src = q && q.material ? String(q.material) : ''
    if (!src) return
    if (matState.text && matState.src === src) { setMatView(!matState.showing); return }
    if (!V.ui || !V.ui.translate) { toast('翻译能力未加载'); return }
    if (matTrBtn) { matTrBtn.disabled = true; matTrBtn.textContent = '翻译中…' }
    Promise.resolve(V.ui.translate(src)).then(function (res) {
      if (!elMatTrans) return
      if (matTrBtn) matTrBtn.disabled = false
      if (!res || !res.ok || !res.translation) {
        if (matTrBtn) matTrBtn.textContent = '翻译'
        toast('翻译失败：' + ((res && res.error) || '请稍后再试'))
        return
      }
      matState = { src: src, text: String(res.translation), showing: true }
      if (V.ui.renderMd) V.ui.renderMd(elMatTrans, matState.text)
      else elMatTrans.textContent = matState.text
      setMatView(true)
    }).catch(function (e) {
      if (matTrBtn) { matTrBtn.disabled = false; matTrBtn.textContent = '翻译' }
      toast('翻译失败：' + String((e && e.message) || e || '请稍后再试'))
    })
  }
  if (matTrBtn) matTrBtn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); translateMaterial() })
  if (matToggle) matToggle.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); setMatView(!matState.showing) })

  /* 题卡头：翻译当前题（有材料时翻材料）+ 标记本题 */
  var transBtn = null
  if (elCardHead) {
    transBtn = el('button', 'er-translate', '翻译')
    transBtn.type = 'button'
    transBtn.title = '免费翻译本题材料 / 题干 / 选项'
    elCardHead.appendChild(transBtn)
  }
  var flagBtn = null
  if (elCardHead) {
    flagBtn = el('button', 'er-flag')
    flagBtn.type = 'button'
    flagBtn.setAttribute('aria-pressed', 'false')
    flagBtn.appendChild(el('span', null, '标记本题'))
    elCardHead.appendChild(flagBtn)
  }

  /* 把题面/选项/作答区收进右列容器，同一材料的多道题整组渲染在右侧；无材料时 display:contents 保持原布局 */
  var elUline = $('.er-uline')
  var elGroupBox = null
  var elQTrans = null
  if (elCard) {
    var rightBox = el('div', 'er-card-right')
    ;[elStem, elFig, elUline, elOpts, elWrite, elStateBox].forEach(function (n) { if (n) rightBox.appendChild(n) })
    elQTrans = el('div', 'er-trans-panel')
    elQTrans.hidden = true
    rightBox.appendChild(elQTrans)
    elGroupBox = el('div', 'er-group-qs')
    elGroupBox.hidden = true
    rightBox.appendChild(elGroupBox)
    elCard.appendChild(rightBox)
  }

  var state = {
    paper: null,
    questions: [],
    groups: [],
    answers: {},
    written: {},
    flags: {},
    cur: 0,
    startedAt: Date.now(),
    timer: 0,
    done: false,
    submitting: false,
    shellOnly: true,
    loading: true,
    seq: 0,
  }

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
      if (!out.paper_id && V && typeof V.params === 'function') {
        var vp = V.params(FILE) || {}
        if (vp.paper_id) out.paper_id = vp.paper_id
      }
    } catch (e) { /* noop */ }
    return out
  }

  /* ---------- 计时（从进入开始，交卷时传总秒数） ---------- */
  function tick() {
    if (state.done || state.shellOnly || !state.paper) return
    var s = Math.ceil((Date.now() - state.startedAt) / 1000)
    if (elTimer) elTimer.textContent = fmtSec(s)
  }
  state.timer = setInterval(tick, 1000)
  tick()

  /* ---------- 空 / 错态：保留题卡/答题卡骨架类名，内容如实说明 ---------- */
  function setShell(title, text, actions, status, errDetail) {
    state.shellOnly = true
    state.paper = null
    state.questions = []
    state.done = false
    setSheetOpen(false)
    if (elSheetBtn) elSheetBtn.style.display = 'none'
    if (elSheetBtnN) elSheetBtnN.textContent = '0 / 0' 
    if (elTitle) elTitle.textContent = title
    if (elCard) elCard.className = 'er-card'
    if (elGroupBox) { elGroupBox.hidden = true; elGroupBox.innerHTML = '' }
    if (elTimer) elTimer.textContent = '--:--'
    if (elTag) elTag.textContent = status === 'error' ? '加载失败' : '还没有题目'
    if (elSrc) elSrc.textContent = ''
    if (elMaterial) { resetMatTrans(); if (elMatBody) elMatBody.textContent = ''; elMaterial.classList.remove('is-on') }
    if (elQTrans) { elQTrans.hidden = true; elQTrans.replaceChildren() }
    if (transBtn) { transBtn.disabled = false; transBtn.textContent = '翻译' }
    if (elStem) { elStem.textContent = title; elStem.className = 'er-stem is-long' }
    if (elOpts) {
      elOpts.style.display = ''
      elOpts.innerHTML = '<button class="er-opt" type="button" data-k="A" disabled><span class="er-opt-k">—</span><span class="er-opt-v">' + esc(title) + '</span></button>'
    }
    if (elWrite) {
      elWrite.style.display = 'block'
      elWrite.innerHTML = ''
      var msgBox = el('div', 'er-shell-msg v16-empty ' + (status === 'error' ? 'v16-empty-error' : 'v16-empty-ws'))
      var msgIn = el('div', 'v16-empty-in')
      msgIn.appendChild(el('div', 'v16-empty-text', text || title))
      if (errDetail) msgIn.appendChild(el('div', 'er-shell-note', errDetail))
      if (actions && actions.length) {
        var box = el('div', 'v16-empty-acts')
        actions.forEach(function (a) {
          var b = el('button', 'btn ' + (a.primary ? 'btn-primary' : 'btn-sec'), a.label)
          b.type = 'button'
          b.addEventListener('click', function (e) { e.preventDefault(); a.onClick() })
          box.appendChild(b)
        })
        msgIn.appendChild(box)
      }
      msgBox.appendChild(msgIn)
      elWrite.appendChild(msgBox)
    }
    if (elStateBox) elStateBox.style.display = 'none'
    if (elGrid) { elGrid.innerHTML = ''; elGrid.style.gridAutoRows = ''; elGrid.classList.remove('is-tall', 'is-many'); var c0 = el('span', 'er-cell', '—'); elGrid.appendChild(c0); elGrid.setAttribute('aria-label', '题号') }
    if (elTrack) { elTrack.innerHTML = ''; elTrack.appendChild(el('i')) }
    if (elCnt) elCnt.textContent = '已答 0 / 0'
    if (elMeta[0]) elMeta[0].textContent = '0 题 · 满分 100'
    if (elMeta[1]) elMeta[1].textContent = '已答 0 · 未答 0'
    if (elSubmit) { elSubmit.setAttribute('aria-disabled', 'true'); elSubmit.classList.add('is-disabled') }
    if (btnPrev) btnPrev.disabled = true
    if (btnNext) btnNext.disabled = true
    if (flagBtn) { flagBtn.style.display = 'none' }
    layer.dataset.v16Ready = status
    if (status === 'empty' || status === 'error') layer.dataset.v16Empty = '1'
    try {
      layer.dispatchEvent(new CustomEvent('v16:data', { detail: { state: { shell: true, title: title, text: text }, status: status } }))
      layer.dispatchEvent(new CustomEvent('v16:ready', { detail: { file: FILE, status: status } }))
    } catch (e) { /* noop */ }
  }

  function withRetry(actions) {
    var out = actions.slice()
    out.push({ label: '重试', primary: false, onClick: function () { boot() } })
    return out
  }
  function goExam() { if (V && V.go) V.go('exam.html'); else window.location.href = 'exam.html' }

  /* ---------- 题目归一化 ---------- */
  function normQuestion(q, groups) {
    var opts = (q.opts && typeof q.opts === 'object' && !Array.isArray(q.opts)) ? q.opts : {}
    var keys = Object.keys(opts)
    var type = String(q.type || '').toLowerCase()
    var grp = groups && groups[q.group] ? groups[q.group] : {}
    var isJudge = /^judge/.test(type)
    if (isJudge && !keys.length) { opts = { A: '正确', B: '错误' }; keys = ['A', 'B'] }
    var isChoice = keys.length > 0
    var isMulti = /multi|multiple|多选/.test(type)
    var isBlank = !isChoice && (/blank|fill|cloze|gap/.test(type) || type !== 'essay')
    var blanks = 1
    if (isBlank) {
      var m = String(q.stem || '').match(/_{2,}\s*\d*\s*_{2,}|_{2,}|＿{2,}|＿+\s*\d*\s*＿+/g)
      if (m && m.length > 1) blanks = m.length
    }
    return {
      no: q.no,
      orig: q.orig,
      group: q.group,
      type: type,
      label: q.label || grp.label || grp.type || '题目',
      judgeable: q.judgeable !== false,
      each: q.each,
      stem: q.stem || '',
      material: q.material || '',
      opts: opts,
      keys: keys.sort(),
      isChoice: isChoice,
      isMulti: isMulti,
      isBlank: isBlank,
      blanks: blanks,
    }
  }

  function curQ() { return state.questions[state.cur] || null }

  function answerOf(i) { return state.answers[i] || '' }
  function keysOf(i) { var a = state.answers[i]; return a ? String(a).split('') : [] }
  function isAnswered(i) {
    var q = state.questions[i]
    if (!q) return false
    if (q.isChoice) return !!state.answers[i]
    if (q.isBlank) {
      var a = state.written[i]
      if (!Array.isArray(a)) a = a ? [String(a)] : []
      for (var k = 0; k < a.length; k++) if (String(a[k] || '').trim() !== '') return true
      return false
    }
    return !!String(state.written[i] || '').trim()
  }

  function buildSheet() {
    if (!elGrid || !elTrack) return
    elGrid.innerHTML = ''
    elTrack.innerHTML = ''
    state.questions.forEach(function (q, i) {
      var c = el('span', 'er-cell', pad2(i + 1))
      c.setAttribute('data-idx', String(i))
      c.setAttribute('role', 'button')
      c.setAttribute('tabindex', '0')
      c.setAttribute('aria-label', '第 ' + (i + 1) + ' 题 ' + q.label)
      elGrid.appendChild(c)
      var t = el('i')
      elTrack.appendChild(t)
    })
    elGrid.setAttribute('aria-label', '题号 1 至 ' + state.questions.length)
    /* 题量少（≤16）用 4 列大格；题多自动 6 列小格；>80 时不再垂直居中，避免溢出被裁掉顶部 */
    elGrid.classList.toggle('is-many', state.questions.length > 16)
    elGrid.classList.toggle('is-tall', state.questions.length > 80)
    fitGridRows()
  }

  /* 题号格高度按当前列数/题量算：让 45/65/75 题都能铺满答题卡剩余高度又不挤压 */
  function fitGridRows() {
    if (!elGrid) return
    var n = state.questions.length
    if (!n) { elGrid.style.gridAutoRows = ''; return }
    var cs = window.getComputedStyle(elGrid)
    if (!cs || cs.flexGrow === '0') { elGrid.style.gridAutoRows = ''; return }
    var cols = String(cs.gridTemplateColumns || '').split(' ').filter(Boolean).length || 1
    var rows = Math.max(1, Math.ceil(n / cols))
    var gap = parseFloat(cs.rowGap) || 8
    var avail = elGrid.clientHeight - 8
    if (avail <= 0) return
    var h = Math.floor((avail - gap * (rows - 1)) / rows)
    if (!isFinite(h)) return
    h = Math.max(30, Math.min(60, h))
    elGrid.style.gridAutoRows = h + 'px'
  }
  window.addEventListener('resize', fitGridRows)

  function syncStatus() {
    var cells = elGrid ? $$('.er-cell', elGrid) : []
    var total = state.questions.length
    var answered = 0
    cells.forEach(function (c, i) {
      var has = isAnswered(i)
      if (has) answered += 1
      c.classList.toggle('done', has)
      c.classList.toggle('cur', i === state.cur)
      c.classList.toggle('flagged', !!state.flags[i])
      if (i === state.cur) c.setAttribute('aria-current', 'true')
      else c.removeAttribute('aria-current')
    })
    if (elTrack) {
      $$('i', elTrack).forEach(function (t, i) {
        t.classList.toggle('done', isAnswered(i) && i !== state.cur)
        t.classList.toggle('cur', i === state.cur)
      })
    }
    if (elCnt) elCnt.textContent = '已答 ' + answered + ' / ' + total
    if (elSheetBtnN) elSheetBtnN.textContent = answered + ' / ' + total
    if (elSheetBtn) elSheetBtn.setAttribute('aria-label', '打开答题卡，已答 ' + answered + ' / ' + total + ' 题')
    if (elMeta[1]) elMeta[1].textContent = '已答 ' + answered + ' · 未答 ' + (total - answered)
    var q = curQ()
    if (q && elSt) {
      if (q.isChoice) {
        var p = keysOf(state.cur)
        if (!p.length) elSt.textContent = '未选'
        else if (q.isMulti) elSt.textContent = '已选 ' + p.join(' · ')
        else {
          var one = q.keys.indexOf(p[0]) >= 0 ? q.opts[p[0]] : ''
          elSt.textContent = '已选 ' + p[0] + (one ? ' · ' + one : '')
        }
      } else if (q.isBlank) {
        var a = Array.isArray(state.written[state.cur]) ? state.written[state.cur] : []
        var filled = 0
        for (var k = 0; k < a.length; k++) if (String(a[k] || '').trim() !== '') filled += 1
        elSt.textContent = filled ? ('已填 ' + filled + ' / ' + q.blanks + ' 空') : '未填'
      } else {
        var tx = String(state.written[state.cur] || '').trim()
        elSt.textContent = tx ? ('已写 ' + tx.length + ' 字') : '未写'
      }
    }
    if (elSub) elSub.textContent = '第 ' + (state.cur + 1) + ' 题 / ' + total + ' 题'
    if (elSt) elSt.title = String(elSt.textContent || '')
    if (btnPrev) btnPrev.disabled = state.cur <= 0
    if (btnNext) btnNext.disabled = state.cur >= total - 1
    if (flagBtn) {
      var on = !!state.flags[state.cur]
      flagBtn.classList.toggle('on', on)
      flagBtn.setAttribute('aria-pressed', on ? 'true' : 'false')
    }
    syncGroupStates()
  }

  function groupListOf(q) {
    if (!q || !q.material || q.group == null) return null
    var list = []
    state.questions.forEach(function (x, i) { if (x && x.group === q.group) list.push({ q: x, i: i }) })
    return list.length > 1 ? list : null
  }

  function optionHtml(q, picked) {
    var html = ''
    q.keys.forEach(function (k) {
      var on = picked.indexOf(k) >= 0
      var optTxt = q.opts[k] == null ? '' : String(q.opts[k])
      html += '<button class="er-opt' + (on ? ' on' : '') + '" type="button" data-k="' + esc(k) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span class="er-opt-k">' + esc(k) + '</span><span class="er-opt-v" title="' + esc(optTxt) + '">' + esc(optTxt) + '</span>' +
        (on ? '<span class="er-opt-s"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg><span>已选</span></span>' : '') +
        '</button>'
    })
    return html
  }

  function blockStateText(q, idx) {
    if (q.isChoice) {
      var p = keysOf(idx)
      if (!p.length) return '未选'
      if (q.isMulti) return '已选 ' + p.join(' · ')
      var one = q.keys.indexOf(p[0]) >= 0 ? q.opts[p[0]] : ''
      return '已选 ' + p[0] + (one ? ' · ' + one : '')
    }
    if (q.isBlank) {
      var a = Array.isArray(state.written[idx]) ? state.written[idx] : (state.written[idx] ? [String(state.written[idx])] : [])
      var filled = 0
      for (var k = 0; k < a.length; k++) if (String(a[k] || '').trim() !== '') filled += 1
      return filled ? ('已填 ' + filled + ' / ' + q.blanks + ' 空') : '未填'
    }
    var tx = String(state.written[idx] || '').trim()
    return tx ? ('已写 ' + tx.length + ' 字') : '未写'
  }

  function questionTranslateText(q) {
    if (!q) return ''
    var bits = []
    var stem = String(q.stem || '').trim()
    if (stem) bits.push('[Question]\n' + stem)
    if (q.isChoice && q.keys && q.keys.length) {
      var lines = []
      q.keys.forEach(function (k) {
        var v = q.opts && q.opts[k] != null ? String(q.opts[k]).trim() : ''
        if (v) lines.push(k + '. ' + v)
      })
      if (lines.length) bits.push('[Options]\n' + lines.join('\n'))
    }
    return bits.join('\n\n').trim()
  }
  function translateCurrentQuestion() {
    var q = curQ()
    if (!q) return
    if (q.material) { translateMaterial(); return }
    if (!elQTrans) return
    if (!elQTrans.hidden) { elQTrans.hidden = true; if (transBtn) transBtn.textContent = '翻译'; return }
    var src = questionTranslateText(q)
    if (!src) { toast('这道题没有可翻译的文字'); return }
    if (!V.ui || !V.ui.translate) { toast('翻译能力未加载'); return }
    if (transBtn) { transBtn.disabled = true; transBtn.textContent = '翻译中…' }
    Promise.resolve(V.ui.translate(src)).then(function (res) {
      if (transBtn) transBtn.disabled = false
      if (!res || !res.ok || !res.translation) {
        if (transBtn) transBtn.textContent = '翻译'
        toast('翻译失败：' + ((res && res.error) || '请稍后再试'))
        return
      }
      elQTrans.replaceChildren()
      var head = el('div', 'er-trans-head')
      head.appendChild(el('b', 'er-trans-title', '题目翻译'))
      var meta = el('span', 'er-trans-meta', '免费机器翻译 · ' + (res.source || 'auto') + ' → ' + (res.target || 'auto'))
      head.appendChild(meta)
      var x = el('button', 'er-trans-close', '收起')
      x.type = 'button'
      x.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); elQTrans.hidden = true; if (transBtn) transBtn.textContent = '翻译' })
      head.appendChild(x)
      var body = el('div', 'er-trans-body v16-md')
      if (V.ui.renderMd) V.ui.renderMd(body, res.translation)
      else body.textContent = res.translation
      elQTrans.appendChild(head)
      elQTrans.appendChild(body)
      elQTrans.hidden = false
      if (transBtn) transBtn.textContent = '收起译文'
    }).catch(function (e) {
      if (transBtn) { transBtn.disabled = false; transBtn.textContent = '翻译' }
      toast('翻译失败：' + String((e && e.message) || e || '请稍后再试'))
    })
  }
  if (transBtn) transBtn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); translateCurrentQuestion() })

  function renderGroupBox(grp) {
    if (!elGroupBox) return
    elGroupBox.hidden = false
    var head = el('div', 'er-group-head')
    var firstNo = grp[0].i + 1, lastNo = grp[grp.length - 1].i + 1
    head.appendChild(el('span', 'er-group-t', '同一篇材料 · 第 ' + firstNo + '–' + lastNo + ' 题（共 ' + grp.length + ' 题）'))
    head.appendChild(el('span', 'er-group-hint', '文章只展示一次，点选项/填空直接作答；点题号可定位到当前题'))
    elGroupBox.replaceChildren(head)
    grp.forEach(function (item) {
      var idx = item.i, q = item.q
      var sec = el('section', 'er-qblock' + (idx === state.cur ? ' is-cur' : ''))
      sec.setAttribute('data-idx', String(idx))
      var h = el('div', 'er-qblock-h')
      h.appendChild(el('span', 'er-qblock-no', '第 ' + (idx + 1) + ' 题'))
      if (q.label) h.appendChild(el('span', 'er-qblock-label', q.label))
      var qtr = el('button', 'er-qblock-tr', '翻译')
      qtr.type = 'button'
      qtr.title = '免费翻译这道题的题干和选项'
      qtr.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation()
        var panel = sec.querySelector('.er-qblock-trans')
        if (panel && !panel.hidden) { panel.hidden = true; qtr.textContent = '翻译'; return }
        var src = questionTranslateText(q)
        if (!src) { toast('这道题没有可翻译的文字'); return }
        if (!V.ui || !V.ui.translate) { toast('翻译能力未加载'); return }
        qtr.disabled = true; qtr.textContent = '翻译中…'
        Promise.resolve(V.ui.translate(src)).then(function (res) {
          qtr.disabled = false
          if (!res || !res.ok || !res.translation) {
            qtr.textContent = '翻译'
            toast('翻译失败：' + ((res && res.error) || '请稍后再试'))
            return
          }
          if (!panel) { panel = el('div', 'er-qblock-trans'); sec.appendChild(panel) }
          panel.replaceChildren()
          var body = el('div', 'er-trans-body v16-md')
          if (V.ui.renderMd) V.ui.renderMd(body, res.translation)
          else body.textContent = res.translation
          panel.appendChild(body)
          panel.hidden = false
          qtr.textContent = '收起译文'
        }).catch(function (err) {
          qtr.disabled = false; qtr.textContent = '翻译'
          toast('翻译失败：' + String((err && err.message) || err || '请稍后再试'))
        })
      })
      h.appendChild(qtr)
      h.appendChild(el('span', 'er-qblock-state', blockStateText(q, idx)))
      sec.appendChild(h)
      var stemTxt = q.stem
      if (!stemTxt) stemTxt = q.isChoice ? '（请结合材料作答）' : (q.isBlank ? '第 ' + (q.orig || q.no) + ' 空' : '第 ' + (q.orig || q.no) + ' 题')
      sec.appendChild(el('div', 'er-qblock-stem', stemTxt))
      if (q.isChoice) {
        var ob = el('div', 'er-opts er-qblock-opts')
        ob.innerHTML = optionHtml(q, keysOf(idx))
        sec.appendChild(ob)
      } else if (q.isBlank) {
        var vals = state.written[idx]
        if (!Array.isArray(vals)) { vals = vals ? [String(vals)] : []; state.written[idx] = vals }
        var w = el('div', 'er-write er-qblock-write')
        var hb = '<div class="er-blanks">'
        for (var b = 0; b < q.blanks; b++) {
          hb += '<label class="er-blank-row"><span class="er-blank-k">空 ' + (b + 1) + '</span>' +
            '<input class="er-blank" type="text" autocomplete="off" data-b="' + b + '" value="' + esc(vals[b] || '') + '" aria-label="第 ' + (b + 1) + ' 空"></label>'
        }
        hb += '</div>'
        w.innerHTML = hb
        sec.appendChild(w)
      } else {
        var tv = state.written[idx]
        var we = el('div', 'er-write er-qblock-write')
        we.innerHTML = '<textarea class="er-essay" aria-label="解答过程">' + esc(tv || '') + '</textarea>' +
          '<div class="er-essay-tools"><span class="er-essay-tag">解答题 · 待人工评阅，不计入本机分数</span></div>'
        sec.appendChild(we)
      }
      elGroupBox.appendChild(sec)
    })
  }

  function syncGroupStates() {
    if (!elGroupBox || elGroupBox.hidden) return
    $$('.er-qblock', elGroupBox).forEach(function (sec) {
      var idx = Number(sec.getAttribute('data-idx'))
      var q = state.questions[idx]
      if (!q) return
      sec.classList.toggle('is-cur', idx === state.cur)
      var st = sec.querySelector('.er-qblock-state')
      if (st) st.textContent = blockStateText(q, idx)
    })
  }

  function paint() {
    var q = curQ()
    if (!q) return
    var grp = groupListOf(q)
    var groupMode = !!grp
    if (elCard) {
      elCard.classList.toggle('has-material', !!q.material)
      elCard.classList.toggle('is-choice', !!q.isChoice)
      elCard.classList.toggle('is-blank', !!q.isBlank)
      elCard.classList.toggle('is-essay', !q.isChoice && !q.isBlank)
      elCard.classList.toggle('is-group', groupMode)
    }
    if (elGroupBox) { elGroupBox.hidden = true; elGroupBox.innerHTML = '' }
    if (elTag) elTag.textContent = '第 ' + (state.cur + 1) + ' 题 · ' + q.label
    if (elTag) elTag.title = '第 ' + (state.cur + 1) + ' 题 · ' + q.label
    if (elSrc) {
      var srcName = state.paper ? (state.paper.name || state.paper.id || '') : ''
      elSrc.textContent = srcName
      elSrc.title = srcName
    }
    if (elMaterial) {
      if (q.material) {
        /* 同一篇材料下作答/切题时不重置滚动位置与译文 */
        if (matState.src !== q.material) {
          resetMatTrans()
          if (elMatBody) elMatBody.textContent = q.material
          elMaterial.scrollTop = 0
        } else if (!matState.text && elMatBody && elMatBody.textContent !== q.material) {
          elMatBody.textContent = q.material
        }
        elMaterial.classList.add('is-on')
      } else {
        resetMatTrans()
        if (elMatBody && elMatBody.textContent) elMatBody.textContent = ''
        elMaterial.classList.remove('is-on')
      }
    }
    if (elQTrans) {
      if (!elQTrans.hidden && transBtn && !q.material) { /* 切题后旧译文收起 */ }
      if (elQTrans.getAttribute('data-q') !== String(state.cur)) {
        elQTrans.hidden = true
        elQTrans.replaceChildren()
        elQTrans.setAttribute('data-q', String(state.cur))
        if (transBtn) transBtn.textContent = '翻译'
      }
    }
    if (elStem) {
      var stemTxt = q.stem
      if (!stemTxt) {
        if (q.isChoice) stemTxt = '（请结合' + (q.material ? '上方材料' : '题目') + '作答）'
        else if (q.isBlank) stemTxt = '第 ' + (q.orig || q.no) + ' 空'
        else stemTxt = '第 ' + (q.orig || q.no) + ' 题'
      }
      elStem.textContent = stemTxt
      var n = stemTxt.length
      var hasCJK = /[\u4e00-\u9fa5]/.test(stemTxt)
      var cls = 'er-stem'
      if (q.material || n > 60 || (!hasCJK && n > 26)) cls += ' is-long'
      else if (n > 18 || hasCJK) cls += ' is-md'
      elStem.className = cls
    }
    if (elFig) { elFig.innerHTML = ''; elFig.style.display = 'none' }
    if (groupMode) {
      if (elOpts) { elOpts.style.display = 'none'; elOpts.innerHTML = '' }
      if (elWrite) { elWrite.style.display = 'none'; elWrite.innerHTML = '' }
      renderGroupBox(grp)
    } else if (q.isChoice) {
      if (elOpts) {
        elOpts.style.display = ''
        var picked = keysOf(state.cur)
        var html = ''
        q.keys.forEach(function (k) {
          var on = picked.indexOf(k) >= 0
          var optTxt = q.opts[k] == null ? '' : String(q.opts[k])
          html += '<button class="er-opt' + (on ? ' on' : '') + '" type="button" data-k="' + esc(k) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
            '<span class="er-opt-k">' + esc(k) + '</span><span class="er-opt-v" title="' + esc(optTxt) + '">' + esc(optTxt) + '</span>' +
            (on ? '<span class="er-opt-s"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg><span>已选</span></span>' : '') +
            '</button>'
        })
        elOpts.innerHTML = html
      }
      if (elWrite) { elWrite.style.display = 'none'; elWrite.innerHTML = '' }
    } else if (q.isBlank) {
      if (elOpts) { elOpts.style.display = 'none'; elOpts.innerHTML = '' }
      if (elWrite) {
        elWrite.style.display = 'block'
        var vals = state.written[state.cur]
        if (!Array.isArray(vals)) { vals = vals ? [String(vals)] : []; state.written[state.cur] = vals }
        var h = '<div class="er-blanks">'
        for (var b = 0; b < q.blanks; b++) {
          h += '<label class="er-blank-row"><span class="er-blank-k">空 ' + (b + 1) + '</span>' +
            '<input class="er-blank" type="text" autocomplete="off" data-b="' + b + '" value="' + esc(vals[b] || '') + '" aria-label="第 ' + (b + 1) + ' 空"></label>'
        }
        h += '</div>'
        elWrite.innerHTML = h
      }
    } else {
      if (elOpts) { elOpts.style.display = 'none'; elOpts.innerHTML = '' }
      if (elWrite) {
        elWrite.style.display = 'block'
        var tv = state.written[state.cur]
        elWrite.innerHTML = '<textarea class="er-essay" aria-label="解答过程">' + esc(tv || '') + '</textarea>' +
          '<div class="er-essay-tools"><span class="er-essay-tag">解答题 · 待人工评阅，不计入本机分数</span></div>'
      }
    }
    if (elStem) elStem.setAttribute('data-qno', String(q.no))
    syncStatus()
  }

  /* ---------- 交互 ---------- */
  /* 点选项会重绘题卡/整组题块；重绘瞬间容器高度先塌一下，浏览器会把外层滚动容器顶回 0。
     这里先记住滚动位置，重绘后恢复，避免做下方题目时自动跳回顶层。 */
  function keepScroll(fn) {
    var sc = layer ? layer.querySelector('.mv-full-page') : null
    var top = sc ? sc.scrollTop : 0
    fn()
    if (sc) {
      sc.scrollTop = top
      window.requestAnimationFrame(function () { if (sc.isConnected) sc.scrollTop = top })
    }
  }
  if (elOpts) {
    elOpts.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.er-opt') : null
      if (!b || state.done || state.submitting || b.disabled) return
      var q = curQ(); if (!q || !q.isChoice) return
      var k = b.getAttribute('data-k')
      var p = keysOf(state.cur)
      if (q.isMulti) {
        var idx = p.indexOf(k)
        if (idx >= 0) p.splice(idx, 1); else p.push(k)
        p.sort()
        if (p.length) state.answers[state.cur] = p.join(''); else delete state.answers[state.cur]
      } else {
        state.answers[state.cur] = k
      }
      keepScroll(function () { paint() })
    })
  }
  if (elWrite) {
    elWrite.addEventListener('input', function (e) {
      var t = e.target
      if (!t || !t.classList) return
      var q = curQ(); if (!q) return
      if (t.classList.contains('er-blank')) {
        var vals = state.written[state.cur]
        if (!Array.isArray(vals)) { vals = []; state.written[state.cur] = vals }
        vals[Number(t.getAttribute('data-b'))] = t.value
      } else if (t.classList.contains('er-essay')) {
        state.written[state.cur] = t.value
      }
      syncStatus()
    })
  }
  if (elGroupBox) {
    elGroupBox.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.er-opt') : null
      if (!b || state.done || state.submitting || b.disabled) return
      var block = b.closest('.er-qblock')
      if (!block) return
      var idx = Number(block.getAttribute('data-idx'))
      var q = state.questions[idx]
      if (!q || !q.isChoice) return
      var k = b.getAttribute('data-k')
      var p = keysOf(idx)
      if (q.isMulti) {
        var pos = p.indexOf(k)
        if (pos >= 0) p.splice(pos, 1); else p.push(k)
        p.sort()
        if (p.length) state.answers[idx] = p.join(''); else delete state.answers[idx]
      } else {
        state.answers[idx] = k
      }
      state.cur = idx
      keepScroll(function () { paint() })
    })
    elGroupBox.addEventListener('input', function (e) {
      var t = e.target
      if (!t || !t.classList) return
      var block = t.closest('.er-qblock')
      if (!block) return
      var idx = Number(block.getAttribute('data-idx'))
      var q = state.questions[idx]
      if (!q) return
      if (t.classList.contains('er-blank')) {
        var vals = state.written[idx]
        if (!Array.isArray(vals)) { vals = []; state.written[idx] = vals }
        vals[Number(t.getAttribute('data-b'))] = t.value
      } else if (t.classList.contains('er-essay')) {
        state.written[idx] = t.value
      }
      state.cur = idx
      syncGroupStates()
      syncStatus()
    })
  }

  function scrollTopNow() {
    var sc = layer ? layer.querySelector('.mv-full-page') : null
    if (sc && sc.scrollTo) { try { sc.scrollTo({ top: 0, behavior: 'smooth' }) } catch (e) { sc.scrollTop = 0 } }
    else if (sc) sc.scrollTop = 0
  }
  function goTo(i) {
    if (!(i >= 0 && i < state.questions.length)) return
    state.cur = i
    paint()
    setSheetOpen(false)
    var blk = elGroupBox && !elGroupBox.hidden ? elGroupBox.querySelector('.er-qblock[data-idx="' + i + '"]') : null
    if (blk) {
      window.requestAnimationFrame(function () {
        try { blk.scrollIntoView({ block: 'center', behavior: 'smooth' }) } catch (e) { /* noop */ }
      })
    } else {
      scrollTopNow()
    }
  }
  if (elSheetBtn) elSheetBtn.addEventListener('click', function (e) { e.preventDefault(); setSheetOpen(!sheetIsOpen()) })
  if (elSheetX) elSheetX.addEventListener('click', function (e) { e.preventDefault(); setSheetOpen(false) })
  if (elScrim) elScrim.addEventListener('click', function () { setSheetOpen(false) })
  var onExamKey = function (e) {
    if (e.key !== 'Escape') return
    if (sheetIsOpen()) { e.preventDefault(); setSheetOpen(false) }
  }
  document.addEventListener('keydown', onExamKey)
  if (elGrid) {
    elGrid.addEventListener('click', function (e) {
      var c = e.target && e.target.closest ? e.target.closest('.er-cell') : null
      if (!c || state.done || state.submitting || state.shellOnly) return
      var i = Number(c.getAttribute('data-idx'))
      if (!(i >= 0 && i < state.questions.length)) return
      goTo(i)
    })
  }
  if (elTrack) {
    elTrack.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('i') : null
      if (!t || state.done || state.submitting || state.shellOnly) return
      var i = $$('i', elTrack).indexOf(t)
      if (i >= 0 && i < state.questions.length) goTo(i)
    })
  }
  if (btnPrev) btnPrev.addEventListener('click', function () { if (state.cur > 0 && !state.shellOnly) goTo(state.cur - 1) })
  if (btnNext) btnNext.addEventListener('click', function () { if (state.cur < state.questions.length - 1 && !state.shellOnly) goTo(state.cur + 1) })
  if (flagBtn) {
    flagBtn.addEventListener('click', function (e) {
      e.preventDefault()
      e.stopPropagation()
      if (state.shellOnly) return
      state.flags[state.cur] = !state.flags[state.cur]
      syncStatus()
    })
  }

  /* ---------- 交卷 ---------- */
  function closeModal() {
    var d = document.getElementById('er-modal')
    if (d && d.parentNode) d.parentNode.removeChild(d)
  }
  function openConfirm() {
    if (state.done || state.submitting || state.shellOnly) return
    var total = state.questions.length
    if (!total) return
    var answered = 0, pending = 0
    for (var i = 0; i < total; i++) {
      if (isAnswered(i)) answered += 1
      if (state.questions[i] && !state.questions[i].judgeable) pending += 1
    }
    var old = document.getElementById('er-modal')
    if (old && old.parentNode) old.parentNode.removeChild(old)
    var d = document.createElement('div')
    d.id = 'er-modal'
    d.style.cssText = 'position:fixed;inset:0;z-index:99;display:flex;align-items:center;justify-content:center;background:rgba(23,33,29,.45)'
    d.innerHTML = '<div style="width:520px;max-width:calc(100vw - 32px);box-sizing:border-box;background:#FFFDF6;border-radius:22px;box-shadow:inset 0 0 0 2px #17211D, 8px 8px 0 rgba(23,33,29,.85);padding:26px 28px;font:14px/1.7 -apple-system,\'PingFang SC\',\'Microsoft YaHei\',sans-serif;color:#1B2A26">' +
      '<div style="font-size:24px;font-weight:900;margin-bottom:8px">交卷并算分</div>' +
      '<div style="margin-bottom:18px">已答 <b>' + answered + '</b> 题 · 未答 <b>' + (total - answered) + '</b> 题。' +
      (pending ? '其中 ' + pending + ' 道本机不判分（无选项/语法填空等），交卷后会标「待人工评阅」，不计入本次分数。' : '全部题目交卷后按题型权重统一判分，分数会落库。') +
      '</div>' +
      '<div style="display:flex;gap:12px;justify-content:flex-end">' +
      '<button id="er-cancel" type="button" style="height:46px;padding:0 20px;border-radius:999px;border:0;box-shadow:inset 0 0 0 2px #17211D;background:#FFFDF6;color:#1B2A26;font-size:14px;font-weight:800;cursor:pointer">继续作答</button>' +
      '<button id="er-ok" type="button" style="height:46px;padding:0 22px;border-radius:999px;border:0;box-shadow:inset 0 0 0 2px #17211D;background:#E4572E;color:#fff;font-size:14px;font-weight:800;cursor:pointer">确认交卷</button>' +
      '</div></div>'
    ;(layer || document.body).appendChild(d)
    var cancel = document.getElementById('er-cancel')
    var ok = document.getElementById('er-ok')
    if (cancel) cancel.addEventListener('click', closeModal)
    if (ok) ok.addEventListener('click', function () { closeModal(); doSubmit() })
    d.addEventListener('click', function (e) { if (e.target === d) closeModal() })
  }

  function buildSubmitAnswers() {
    var out = []
    state.questions.forEach(function (q, i) {
      if (!isAnswered(i)) return
      var chosen = ''
      if (q.isChoice) {
        chosen = answerOf(i)
      } else if (q.isBlank) {
        var arr = Array.isArray(state.written[i]) ? state.written[i] : [String(state.written[i] || '')]
        chosen = arr.map(function (x) { return String(x || '').trim() }).filter(function (x) { return x !== '' }).join('｜')
      } else {
        chosen = String(state.written[i] || '').trim()
      }
      if (chosen !== '') out.push({ qno: q.no, chosen: chosen })
    })
    return out
  }

  function setBusy(busy) {
    state.submitting = !!busy
    if (elSubmit) {
      elSubmit.classList.toggle('is-disabled', !!busy)
      elSubmit.setAttribute('aria-disabled', busy ? 'true' : 'false')
    }
  }

  function doSubmit() {
    if (state.submitting || state.done || state.shellOnly || !state.paper) return
    var pid = state.paper.id
    var answers = buildSubmitAnswers()
    var seconds = Math.max(0, Math.floor((Date.now() - state.startedAt) / 1000))
    setBusy(true)
    if (elSubmit) { var sp = $('span', elSubmit); if (sp) sp.textContent = '交卷中…' }
    toast('正在交卷并算分…')
    V.api.tool('submit_exam', { paper_id: pid, seconds: seconds, answers: answers }, { write: true, timeoutMs: 60000 }).then(function (res) {
      if (!layer.isConnected) return
      if (!res || !res.ok) {
        setBusy(false)
        if (elSubmit) { var sp2 = $('span', elSubmit); if (sp2) sp2.textContent = '交卷并算分' }
        toast('交卷失败：' + errText(res && res.error))
        return
      }
      var d = res.data || {}
      if (d.error) {
        setBusy(false)
        if (elSubmit) { var sp3 = $('span', elSubmit); if (sp3) sp3.textContent = '交卷并算分' }
        toast('交卷失败：' + d.error)
        return
      }
      state.done = true
      var sid = d.session_id != null ? String(d.session_id) : ''
      var payload = { session_id: sid, paper_id: pid, at: Date.now(), data: d }
      try {
        var js = JSON.stringify(payload)
        sessionStorage.setItem('v16.exam.last', js)
        if (sid) sessionStorage.setItem('v16.exam.last.' + sid, js)
      } catch (e) { /* 存储满了就只靠 session_id 调 N2 */ }
      if (V && V.go) V.go('examresult.html', sid ? { session_id: sid } : undefined)
      else window.location.href = 'examresult.html'
    }).catch(function (e) {
      setBusy(false)
      if (elSubmit) { var sp4 = $('span', elSubmit); if (sp4) sp4.textContent = '交卷并算分' }
      toast('交卷失败：' + errText(e))
    })
  }
  if (elSubmit) {
    elSubmit.addEventListener('click', function (e) {
      e.preventDefault()
      if (state.submitting) return
      if (state.shellOnly) return
      openConfirm()
    })
  }

  /* ---------- 加载 ---------- */
  function loadPaper(pid) {
    var my = ++state.seq
    state.loading = true
    if (elTitle) elTitle.textContent = '加载中…'
    if (elStem) elStem.textContent = '正在取卷…'
    if (elOpts) elOpts.innerHTML = ''
    if (elWrite) { elWrite.style.display = 'none'; elWrite.innerHTML = '' }
    if (elMaterial) { resetMatTrans(); if (elMatBody) elMatBody.textContent = ''; elMaterial.classList.remove('is-on') }
    V.api.get('/api/exam/papers/' + encodeURIComponent(pid) + '/full', { timeoutMs: 20000 }).then(function (res) {
      if (my !== state.seq || !layer.isConnected) return
      state.loading = false
      if (!res || !res.ok) {
        var err = (res && res.error) || { kind: 'network', message: '试卷没取到' }
        setShell('加载试卷失败', errText(err), withRetry([{ label: '去考场', primary: true, onClick: goExam }]), 'error', err.message)
        return
      }
      var d = res.data || {}
      if (d.ok === false || d.error) {
        setShell('加载试卷失败', String(d.error || '试卷没取到'), withRetry([{ label: '去考场', primary: true, onClick: goExam }]), 'error')
        return
      }
      var qs = Array.isArray(d.questions) ? d.questions : []
      if (!d.paper || !qs.length) {
        setShell('这套卷没有题目', d.note || '题量为 0，没法开考。', [{ label: '去考场', primary: true, onClick: goExam }], 'empty')
        return
      }
      state.paper = d.paper
      state.groups = Array.isArray(d.groups) ? d.groups : []
      state.questions = qs.map(function (q) { return normQuestion(q, state.groups) })
      state.answers = {}
      state.written = {}
      state.flags = {}
      state.cur = 0
      state.done = false
      state.shellOnly = false
      state.startedAt = Date.now()
      setSheetOpen(false)
      if (elSheetBtn) { elSheetBtn.style.display = ''; elSheetBtn.disabled = false }
      if (elTitle) elTitle.textContent = state.paper.name || state.paper.id || '真题卷'
      if (elOpts) elOpts.style.display = ''
      if (elStateBox) elStateBox.style.display = ''
      if (flagBtn) flagBtn.style.display = ''
      if (elSubmit) {
        elSubmit.setAttribute('aria-disabled', 'false')
        elSubmit.classList.remove('is-disabled')
        var sp = $('span', elSubmit)
        if (sp) sp.textContent = '交卷并算分'
      }
      buildSheet()
      if (elMeta[0]) elMeta[0].textContent = state.questions.length + ' 题 · 满分 100'
      paint()
      tick()
      layer.dataset.v16Ready = 'ok'
      delete layer.dataset.v16Empty
      try {
        layer.dispatchEvent(new CustomEvent('v16:data', { detail: { state: { paper: state.paper, questions: state.questions, count: state.questions.length }, status: 'ok' } }))
        layer.dispatchEvent(new CustomEvent('v16:ready', { detail: { file: FILE, status: 'ok' } }))
      } catch (e) { /* noop */ }
    }).catch(function (e) {
      if (my !== state.seq) return
      setShell('加载试卷失败', errText(e), withRetry([{ label: '去考场', primary: true, onClick: goExam }]), 'error')
    })
  }

  function resetLoading() {
    state.shellOnly = true
    setSheetOpen(false)
    if (elSheetBtn) elSheetBtn.style.display = 'none'
    delete layer.dataset.v16Ready
    if (elTitle) elTitle.textContent = '加载中…'
    if (elCard) elCard.className = 'er-card'
    if (elGroupBox) { elGroupBox.hidden = true; elGroupBox.innerHTML = '' }
    if (elTag) elTag.textContent = '加载中…'
    if (elSrc) elSrc.textContent = ''
    if (elStem) { elStem.textContent = '正在读取试卷…'; elStem.className = 'er-stem is-long' }
    if (elMaterial) { resetMatTrans(); if (elMatBody) elMatBody.textContent = ''; elMaterial.classList.remove('is-on') }
    if (elOpts) { elOpts.style.display = ''; elOpts.innerHTML = '' }
    if (elWrite) { elWrite.style.display = 'none'; elWrite.innerHTML = '' }
    if (elSt) elSt.textContent = ''
    if (elSub) elSub.textContent = ''
    if (elGrid) { elGrid.innerHTML = ''; elGrid.style.gridAutoRows = ''; elGrid.classList.remove('is-tall', 'is-many') }
    if (elTrack) elTrack.innerHTML = ''
    if (elCnt) elCnt.textContent = '已答 0 / 0'
    if (elMeta[0]) elMeta[0].textContent = '— 题 · 满分 100'
    if (elMeta[1]) elMeta[1].textContent = '已答 0 · 未答 0'
    if (elTimer) elTimer.textContent = '00:00'
    if (elSubmit) elSubmit.setAttribute('aria-disabled', 'true')
    if (btnPrev) btnPrev.disabled = true
    if (btnNext) btnNext.disabled = true
  }

  function boot() {
    if (!V) return
    resetLoading()
    var params = readParams()
    var p = V.ready && V.ready.then ? V.ready : Promise.resolve(V.getBase ? V.getBase() : null)
    p.then(function () {
      if (!layer.isConnected) return
      var base = V.getBase ? V.getBase() : null
      var err = V.baseError || null
      if (!base) {
        setShell('加载失败', errText(err || { kind: 'network', message: '连不上本机服务' }), withRetry([{ label: '去考场', primary: true, onClick: goExam }]), 'error')
        return
      }
      var ws = V.ws && V.ws.current ? V.ws.current() : null
      if (!ws) {
        var acts = [
          { label: '去考场', primary: true, onClick: goExam },
        ]
        setShell('还没有工作区', '先在左上角新建或切换一个工作区，再进考场。', acts, 'empty')
        return
      }
      var pid = params.paper_id || ''
      if (!pid) {
        setShell('从考场选一套卷', '还没有选卷：回到考场挑一套真题，或者自己 AI 组一套。', [{ label: '去考场选卷', primary: true, onClick: goExam }], 'empty')
        return
      }
      state.startedAt = Date.now()
      loadPaper(pid)
    }).catch(function () { /* ready 永不 reject */ })
  }

  layer.addEventListener('v16:dispose', function cleanup() {
    clearInterval(state.timer)
    window.removeEventListener('resize', fitGridRows)
    document.removeEventListener('keydown', onExamKey)
    setSheetOpen(false)
    state.seq++
    closeModal()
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
