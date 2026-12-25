/* v16 原型交互层（file:// 可直接跑）—— 让静态稿能点、有反馈
   只做轻交互：背单词换词/计数、搜索可输入过滤、首页回车去执行、讲题判对错可切换。 */
(function () {
  'use strict'
  var file = (location.pathname.split('/').pop() || '').toLowerCase()
  function $(s, r) { return (r || document).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)) }

  /* ---------- 背单词：三档判定 + 下一个换词 + 计数 ---------- */
  var VW = [
    { w: 'acquire', p: '/əˈkwaɪər/', d: 'v. 获得；习得', e: 'He acquired a good knowledge of English in two years.' },
    { w: 'abandon', p: '/əˈbændən/', d: 'v. 放弃；抛弃', e: 'They had to abandon the plan because of the storm.' },
    { w: 'absorb', p: '/əbˈzɔːb/', d: 'v. 吸收；使全神贯注', e: 'Plants absorb water through their roots.' },
    { w: 'abstract', p: '/ˈæbstrækt/', d: 'adj. 抽象的 · n. 摘要', e: 'Beauty is an abstract concept.' },
    { w: 'abundant', p: '/əˈbʌndənt/', d: 'adj. 丰富的；充裕的', e: 'The region is abundant in natural resources.' },
    { w: 'accelerate', p: '/əkˈseləreɪt/', d: 'v. 加速；促进', e: 'The car accelerated smoothly onto the highway.' }
  ]
  function initVocab() {
    var word = $('.vc-word'), phon = $('.vc-phon'), ex = $('.vc-ex'), def = $('.vc-def-t')
    if (!word || !phon) return
    var next = $('.vc-next'), tiers = $$('.vc-tier')
    var idx = 0, learned = 10, okN = 8, noN = 2, pick = 2
    function paint() {
      word.textContent = VW[idx].w
      phon.textContent = VW[idx].p
      if (ex) ex.textContent = VW[idx].e
      if (def) def.textContent = VW[idx].d
      var meta = $('.vc-meta'); if (meta) meta.textContent = '第 ' + learned + ' 词'
      $$('.vc-spell-l .tag').forEach(function (t) { t.textContent = '第 ' + learned + ' 词' })
      var pn = $('.vc-prog-n'); if (pn) pn.textContent = learned + ' / 24'
      var st = $('.vc-stats .tag'); if (st) st.textContent = learned + ' / 24'
      $$('.vc-kvt').forEach(function (kv) {
        var k = $('.vc-k', kv), v = $('.vc-v', kv)
        if (!k || !v) return
        if ((k.textContent || '').indexOf('不认识') >= 0) v.textContent = String(noN)
        else if ((k.textContent || '').indexOf('认识') >= 0) v.textContent = String(okN)
      })
    }
    tiers.forEach(function (t, i) {
      t.addEventListener('click', function () {
        pick = i
        tiers.forEach(function (x, j) { x.classList.toggle('on', j === i); x.setAttribute('aria-pressed', j === i ? 'true' : 'false') })
      })
    })
    if (next) next.addEventListener('click', function () {
      if (pick === 2) okN += 1
      else if (pick === 0) noN += 1
      idx = (idx + 1) % VW.length
      if (learned < 24) learned += 1
      paint()
    })
    paint()
  }

  /* ---------- 搜索：搜索词可改，按词过滤结果（首次输入后才过滤，保持首屏原样） ---------- */
  function initSearch() {
    var q = $('.sr-q')
    if (!q) return
    var rows = $$('.sr-row')
    var grps = $$('.sr-grp')
    q.setAttribute('contenteditable', 'true')
    q.setAttribute('role', 'textbox')
    q.setAttribute('aria-label', '搜索词')
    q.spellcheck = false
    function term() { return (q.textContent || '').replace(/\s+/g, '').trim() }
    /* 单行输入：去掉换行，避免 contenteditable 变多行撑高/撑宽（样式已 nowrap + hidden，这里再兜底） */
    function keepOneLine(el) {
      var raw = el.textContent || ''
      var flat = raw.replace(/[\r\n]+/g, '')
      if (flat === raw) return false
      el.textContent = flat
      var sel = window.getSelection && window.getSelection()
      if (sel) {
        var r = document.createRange()
        r.selectNodeContents(el)
        r.collapse(false)
        sel.removeAllRanges()
        sel.addRange(r)
      }
      return true
    }
    function countEl() {
      var all = $$('h1,h2,h3,p,div,span')
      for (var i = all.length - 1; i >= 0; i--) {
        var el = all[i]
        if (el.children.length === 0 && /共\s*\d+\s*条结果/.test(el.textContent || '')) return el
      }
      return null
    }
    function apply() {
      var t = term(), shown = 0
      rows.forEach(function (r) {
        var hit = t === '' || (r.textContent || '').indexOf(t) >= 0
        r.style.display = hit ? '' : 'none'
        if (hit) shown += 1
      })
      grps.forEach(function (g) {
        var n = g.nextElementSibling
        if (!n || !n.classList || !n.classList.contains('sr-rows')) return
        var any = $$('.sr-row', n).some(function (r) { return r.style.display !== 'none' })
        var show = t === '' || any
        g.style.display = show ? '' : 'none'
        n.style.display = show ? '' : 'none'
      })
      var ce = countEl()
      if (ce) ce.textContent = '「' + t + '」共 ' + shown + ' 条结果'
    }
    q.addEventListener('input', function () { keepOneLine(q); apply() })
    q.addEventListener('paste', function (e) {
      var t = e.clipboardData && e.clipboardData.getData('text/plain')
      if (t == null) return
      e.preventDefault()
      document.execCommand('insertText', false, t.replace(/[\r\n]+/g, ''))
    })
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); apply() } })
    var x = $('.sr-x')
    if (x) x.addEventListener('click', function () { q.textContent = ''; apply() })
    $$('.sr-pill').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault()
        q.textContent = (a.textContent || '').trim()
        apply()
      })
    })
    var submit = $('.sr-submit')
    if (submit) submit.addEventListener('click', function (e) { e.preventDefault(); apply() })
  }

  /* ---------- 首页：输入区可打字，回车 → 执行中屏 ---------- */
  function initHome() {
    var f = $('.hm-field')
    if (!f) return
    f.setAttribute('contenteditable', 'true')
    f.setAttribute('role', 'textbox')
    f.setAttribute('aria-label', '说说你要考什么')
    f.spellcheck = false
    /* 单行输入：去掉换行，避免多行撑开 .hm-field */
    f.addEventListener('input', function () {
      var raw = f.textContent || ''
      var flat = raw.replace(/[\r\n]+/g, '')
      if (flat === raw) return
      f.textContent = flat
      var sel = window.getSelection && window.getSelection()
      if (sel) {
        var r = document.createRange()
        r.selectNodeContents(f)
        r.collapse(false)
        sel.removeAllRanges()
        sel.addRange(r)
      }
    })
    f.addEventListener('paste', function (e) {
      var t = e.clipboardData && e.clipboardData.getData('text/plain')
      if (t == null) return
      e.preventDefault()
      document.execCommand('insertText', false, t.replace(/[\r\n]+/g, ''))
    })
    f.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); location.href = 'airun.html' }
    })
  }

  /* ---------- 讲题：讲得对 / 讲错了 可点选 ---------- */
  function initExplain() {
    var fb = $('.ex-fb')
    if (!fb) return
    var btns = $$('.btn', fb).filter(function (b) { return /讲得对|讲错了/.test(b.textContent || '') })
    if (!btns.length) return
    btns.forEach(function (b) {
      b.setAttribute('aria-pressed', 'false')
      b.addEventListener('click', function () {
        var on = b.classList.toggle('on')
        btns.forEach(function (o) {
          if (o === b) return
          o.classList.remove('on'); o.setAttribute('aria-pressed', 'false'); o.style.background = ''; o.style.color = ''
        })
        b.setAttribute('aria-pressed', on ? 'true' : 'false')
        if (on) {
          b.style.background = (b.textContent || '').indexOf('讲得对') >= 0 ? '#2F7D5A' : '#B3261E'
          b.style.color = '#fff'
        } else { b.style.background = ''; b.style.color = '' }
      })
    })
  }

  function boot() {
    if (file === 'vocab.html') initVocab()
    else if (file === 'search.html') initSearch()
    else if (file === 'home.html') initHome()
    else if (file === 'explain.html') initExplain()
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot)
  else boot()
})()
