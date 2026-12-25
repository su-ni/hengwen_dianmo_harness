/* v16 原型交互层（file:// 可直接跑）—— 让静态稿能点、有反馈
   只做轻交互：背单词换词/计数、搜索可输入过滤、首页回车去执行、讲题判对错可切换。 */
(function () {
  'use strict'
  var file = String(window.__v16File || '').toLowerCase()
  function $(s, r) { return (r || document).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)) }

  /* ---------- 背单词：三档判定 + 下一个换词 + 计数 ---------- */
  var VW = [
    { w: 'acquire', p: '/əˈkwaɪər/', d: 'v. 获得；习得', e: 'He acquired a good knowledge of English in two years.', m: 'ac（加强）+ quire（寻求）→ 反复寻求 → 获得；习得' },
    { w: 'abandon', p: '/əˈbændən/', d: 'v. 放弃；抛弃', e: 'They had to abandon the plan because of the storm.', m: 'a + bandon（控制）→ 放弃控制 → 抛弃' },
    { w: 'absorb', p: '/əbˈzɔːb/', d: 'v. 吸收；使全神贯注', e: 'Plants absorb water through their roots.', m: 'ab（离开）+ sorb（吸）→ 吸走 → 吸收' },
    { w: 'abstract', p: '/ˈæbstrækt/', d: 'adj. 抽象的 · n. 摘要', e: 'Beauty is an abstract concept.', m: 'abs（离开）+ tract（拉）→ 从具体中拉出 → 抽象的' },
    { w: 'abundant', p: '/əˈbʌndənt/', d: 'adj. 丰富的；充裕的', e: 'The region is abundant in natural resources.', m: 'ab + und（波浪）→ 如波浪涌来 → 丰富的' },
    { w: 'accelerate', p: '/əkˈseləreɪt/', d: 'v. 加速；促进', e: 'The car accelerated smoothly onto the highway.', m: 'ac + celer（快）→ 变快 → 加速' }
  ]
  var VW2 = [
    { w: 'ambition', p: '/æmˈbɪʃn/', d: 'n. 雄心；抱负', e: 'She has a strong ambition to become a doctor.', m: 'amb（围绕）+ it（走）→ 四处奔走追求 → 雄心' },
    { w: 'apply', p: '/əˈplaɪ/', d: 'v. 申请；应用', e: 'He applied for the scholarship last week.', m: 'ap（向）+ ply（折叠）→ 贴上去 → 应用；申请' },
    { w: 'approach', p: '/əˈprəʊtʃ/', d: 'v. 接近 · n. 方法', e: 'We need a new approach to solve the problem.', m: 'ap + proach（靠近）→ 走近 → 接近；方法' },
    { w: 'approve', p: '/əˈpruːv/', d: 'v. 赞成；批准', e: 'The teacher approved our plan.', m: 'ap + prove（证明）→ 证明可行 → 批准' },
    { w: 'arise', p: '/əˈraɪz/', d: 'v. 出现；发生', e: 'Problems may arise during the experiment.', m: 'a + rise（升起）→ 冒出来 → 出现' },
    { w: 'arrange', p: '/əˈreɪndʒ/', d: 'v. 安排；整理', e: 'Please arrange the books on the shelf.', m: 'ar + range（排列）→ 排好 → 安排' }
  ]
  function initVocab() {
    var word = $('.vc-word'), phon = $('.vc-phon'), ex = $('.vc-ex'), def = $('.vc-def-t'), mn = $('.vc-mnemonic-t')
    if (!word || !phon) return
    var next = $('.vc-next'), tiers = $$('.vc-tier')
    var nav = $('.vc-q-list'), initialQueue = nav ? nav.innerHTML : ''
    var groups = [VW, VW2]
    var states = [{ idx: 0, learned: 10 }, { idx: 0, learned: 1 }]
    var gIdx = 0, idx = 0, learned = 10, okN = 8, noN = 2, pick = 2
    function bank() { return groups[gIdx] }
    function groupName() { return gIdx === 0 ? '第 10 组' : '第 11 组' }
    function shortDef(d) { return String(d || '').replace(/^[a-z]+\.\s*/, '').split('；')[0].slice(0, 8) }
    function notify(msg) {
      var host = $('.stage') || document.body
      var t = $('.v16-toast', host)
      if (!t) { t = document.createElement('div'); t.className = 'v16-toast'; host.appendChild(t) }
      t.textContent = msg
      t.classList.add('is-on')
      window.clearTimeout(t.__vcT)
      t.__vcT = window.setTimeout(function () { t.classList.remove('is-on') }, 1800)
    }
    function renderQueue(cur) {
      if (!nav) return
      if (gIdx === 0 && initialQueue) {
        nav.innerHTML = initialQueue
      } else {
        nav.innerHTML = bank().map(function (it) {
          return '<a class="vc-qrow pending" href="vocab.html"><i class="vc-qdot"></i><span class="vc-qw">' + it.w + '</span></a>'
        }).join('')
      }
      $$('.vc-qrow', nav).forEach(function (row) {
        row.classList.remove('on')
        var w = $('.vc-qw', row)
        if (w && (w.textContent || '').trim() === cur.w) {
          row.classList.remove('pending', 'done')
          row.classList.add('on')
        }
      })
      var cnt = $('.vc-q-head .tag'); if (cnt) cnt.textContent = (gIdx === 0 ? 24 : bank().length) + ' 词'
    }
    function paint() {
      var cur = bank()[idx] || bank()[0]
      word.textContent = cur.w
      phon.textContent = cur.p
      if (ex) ex.textContent = cur.e
      if (def) def.textContent = cur.d
      if (mn) mn.textContent = cur.m
      var card = $('.vc-card'); if (card) card.setAttribute('aria-label', '学习卡 ' + cur.w)
      var meta = $('.vc-meta'); if (meta) meta.textContent = (gIdx === 0 ? '' : groupName() + ' · ') + '第 ' + learned + ' 词'
      $$('.vc-spell-l .tag').forEach(function (t) { t.textContent = '第 ' + learned + ' 词' })
      var total = gIdx === 0 ? 24 : bank().length
      var shown = gIdx === 0 ? learned : (idx + 1)
      var pn = $('.vc-prog-n'); if (pn) pn.textContent = shown + ' / ' + total
      var st = $('.vc-stats .tag'); if (st) st.textContent = shown + ' / ' + total
      $$('.vc-kvt').forEach(function (kv) {
        var k = $('.vc-k', kv), v = $('.vc-v', kv)
        if (!k || !v) return
        if ((k.textContent || '').indexOf('不认识') >= 0) v.textContent = String(noN)
        else if ((k.textContent || '').indexOf('认识') >= 0) v.textContent = String(okN)
      })
      states[gIdx] = { idx: idx, learned: learned }
      renderQueue(cur)
    }
    /* 队列行点击（事件委托：换组替换 innerHTML 后仍然有效） */
    if (nav) nav.addEventListener('click', function (e) {
      var row = e.target && e.target.closest ? e.target.closest('.vc-qrow') : null
      if (!row || !nav.contains(row)) return
      e.preventDefault()
      $$('.vc-qrow', nav).forEach(function (r) { r.classList.toggle('on', r === row) })
      var w = $('.vc-qw', row)
      notify('已定位词条：' + (w ? (w.textContent || '').trim() : '词条'))
    })
    tiers.forEach(function (t, i) {
      t.addEventListener('click', function () {
        pick = i
        tiers.forEach(function (x, j) { x.classList.toggle('on', j === i); x.setAttribute('aria-pressed', j === i ? 'true' : 'false') })
      })
    })
    if (next) next.addEventListener('click', function () {
      if (pick === 2) okN += 1
      else if (pick === 0) noN += 1
      idx = (idx + 1) % bank().length
      var total = gIdx === 0 ? 24 : bank().length
      if (learned < total) learned += 1
      paint()
    })
    var groupBtn = $('.vc-group')
    if (groupBtn) groupBtn.addEventListener('click', function () {
      states[gIdx] = { idx: idx, learned: learned }
      gIdx = (gIdx + 1) % groups.length
      idx = states[gIdx].idx
      learned = states[gIdx].learned
      okN = gIdx === 0 ? 8 : 0
      noN = gIdx === 0 ? 2 : 0
      pick = 2
      tiers.forEach(function (x, j) {
        x.classList.toggle('on', j === 2)
        x.setAttribute('aria-pressed', j === 2 ? 'true' : 'false')
      })
      paint()
      var m = $('.vc-meta'); if (m) m.textContent = groupName() + ' · 第 ' + learned + ' 词'
      notify('已切换到 ' + groupName() + ' · ' + bank().length + ' 词')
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
    /* 已迁移屏（ScreenDef.implemented === true）由数据底座接管，旧演示不再运行；
       未迁移屏在底座阶段继续跑旧演示（见 outputs/v16-backend-plan.md §2.1）。 */
    var migrated = !!(window.V16Data && window.V16Data.isMigrated && window.V16Data.isMigrated(file))
    if (file === 'vocab.html') { if (!migrated) initVocab() }
    else if (file === 'search.html') { if (!migrated) initSearch() }
    else if (file === 'home.html') { if (!migrated) initHome() }
    else if (file === 'explain.html') { if (!migrated) initExplain() }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot)
  else boot()
})()
