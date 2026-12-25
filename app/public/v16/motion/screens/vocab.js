/* 背单词按需显示：默认只留学习卡 + 本次战绩；词表 / 听音拼写各自点开、再点收起 */
    (function () {
      var grid = document.querySelector('.vc-grid')
      var queue = document.querySelector('.vc-queue')
      var qBtn = document.querySelector('.vc-q-toggle')
      var qLabel = qBtn ? qBtn.querySelector('span') : null
      var spell = document.querySelector('.vc-spell')
      var sBtn = document.querySelector('.vc-spell-toggle')
      var sLabel = sBtn ? sBtn.querySelector('span') : null
      if (qBtn) qBtn.addEventListener('click', function () {
        var open = grid.classList.toggle('queue-open')
        if (queue) queue.hidden = !open
        qBtn.classList.toggle('on', open)
        qBtn.setAttribute('aria-expanded', open ? 'true' : 'false')
        if (qLabel) qLabel.textContent = open ? '收起本组词表' : '查看本组 24 词'
      })
      if (sBtn && spell) sBtn.addEventListener('click', function () {
        var collapsed = spell.classList.toggle('is-collapsed')
        var open = !collapsed
        grid.classList.toggle('spell-open', open)
        sBtn.setAttribute('aria-expanded', open ? 'true' : 'false')
        if (sLabel) sLabel.textContent = open ? '收起拼写' : '展开拼写'
      })
    })()
;
/* vocab · 背单词：真实 review_today / vocab_library / word_goal / list_word_group + grade_word / star_word */
(function () {
  'use strict'
  var FILE = 'vocab.html'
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

  /* 旧 proto.js 演示层已在本屏脚本运行前绑过 .vc-next/.vc-tier/.vc-group/.vc-q-list；
     这里把节点换成同内容克隆，断掉旧监听，所有行为由真实数据接管。 */
  function stripListeners(sel) {
    $$(sel).forEach(function (n) {
      if (!n.parentNode) return
      var c = n.cloneNode(true)
      n.parentNode.replaceChild(c, n)
    })
  }
  stripListeners('.vc-next')
  stripListeners('.vc-tier')
  stripListeners('.vc-group')
  stripListeners('.vc-clear')
  stripListeners('.vc-q-list')

  var refs = {
    meta: $('.ph-meta'),
    qList: $('.vc-q-list'),
    qTag: $('.vc-q-head .tag'),
    qNav: $('.vc-q-list'),
    progN: $('.vc-prog-n'),
    progBar: $('.vc-prog-track i'),
    word: $('.vc-word'),
    phon: $('.vc-phon'),
    ex: $('.vc-ex'),
    defT: $('.vc-def-t'),
    mnText: $('.vc-mnemonic-t'),
    mnK: $('.vc-mn-k'),
    mnArt: $('.vc-mn-art'),
    card: $('.vc-card'),
    metaN: $('.vc-meta'),
    tiers: $$('.vc-tier'),
    next: $('.vc-next'),
    groupBtn: $('.vc-group'),
    endBtn: $('.vc-end'),
    clearBtn: $('.vc-clear'),
    grid: $('.vc-grid'),
    ringArc: $('.vc-ring-arc'),
    ringN: $('.vc-ring-n'),
    kvt: $$('.vc-kvt'),
    rowBig: $('.vc-row-lg .vc-row-v b'),
    rowBar: $('.vc-bar i'),
    rowSm: $('.vc-row-sm .vc-row-v b'),
    statsTag: $('.vc-stats .vc-s-head .tag'),
    spellTag: $('.vc-spell .vc-spell-l .tag'),
    spellInput: null,
    tiles: $('.vc-tiles'),
    clue: $('.vc-clue'),
    favBtn: $$('.vc-ico-btn').filter(function (b) { return b.getAttribute('aria-label') === '收藏' })[0] || null,
  }
  var CIRC = 2 * Math.PI * 88
  var MN_PLACEHOLDER = refs.mnArt ? refs.mnArt.innerHTML : ''

  /* ---------- 状态 ---------- */
  var state = {
    mode: 'review',
    reviewWords: [],
    groupWords: [],
    groupLoaded: false,
    groupKey: '',
    groupKeys: [],
    groupIdx: -1,
    books: [],
    goal: {},
    queue: [],
    idx: 0,
    pick: 2,
    stars: {},
    stats: { right: 0, wrong: 0, fuzzy: 0, answered: {} },
    detail: null,
    sentences: [],
    detailSeq: 0,
    busy: false,
    seq: 0,
    spellWord: '',
    spellValue: '',
  }

  function normReview(x) {
    return { w: x.w || '', ph: x.ph || '', pos: x.pos || '', cn: x.cn || '', box: x.box || 0, due: x.due || '', freq: null, group: x.group || '' }
  }
  function normGroup(x, key) {
    var mem = x.mem || {}
    return { w: x.w || '', ph: x.ph || '', pos: x.pos || '', cn: x.cn || '', box: mem.box || 0, due: mem.due || '', freq: x.freq || null, group: key || '' }
  }
  function curItem() { return state.queue[state.idx] || null }
  function totalN() { return state.queue.length }

  /* ---------- 空 / 错态 ---------- */
  function fakeCtx() { return { file: FILE, layer: layer, root: root } }
  function clearEmptyNodes() { $$('.v16-empty, [data-v16-empty]').forEach(function (n) { n.remove() }) }
  function hideGrid(hide) { if (refs.grid) refs.grid.style.display = hide ? 'none' : '' }
  function showEmptyNode(title, text, actions) {
    clearEmptyNodes()
    var node = el('div', 'v16-empty v16-empty-ws')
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

  /* ---------- loading（同步清掉设计稿演示词/数字） ---------- */
  function markLoading() {
    if (refs.meta) refs.meta.textContent = '加载中…'
    if (refs.qList) { refs.qList.innerHTML = ''; refs.qList.appendChild(el('div', 'v16-loading', '加载中…')) }
    if (refs.qTag) refs.qTag.textContent = '—'
    if (refs.progN) refs.progN.textContent = '—'
    if (refs.progBar) refs.progBar.style.width = '0%'
    if (refs.word) refs.word.textContent = '—'
    if (refs.phon) refs.phon.textContent = ''
    if (refs.ex) refs.ex.textContent = ''
    if (refs.defT) refs.defT.textContent = '加载中…'
    if (refs.mnText) refs.mnText.textContent = ''
    if (refs.metaN) refs.metaN.textContent = ''
    if (refs.card) refs.card.setAttribute('aria-label', '学习卡 加载中')
    if (refs.ringN) refs.ringN.textContent = '—'
    if (refs.ringArc) refs.ringArc.setAttribute('stroke-dasharray', '0 ' + CIRC.toFixed(2))
    refs.kvt.forEach(function (kv) { var v = $('.vc-v', kv); if (v) v.textContent = '—' })
    if (refs.rowBig) refs.rowBig.textContent = '—'
    if (refs.rowBar) refs.rowBar.style.width = '0%'
    if (refs.rowSm) refs.rowSm.textContent = '—'
    if (refs.statsTag) refs.statsTag.textContent = '—'
    if (refs.spellTag) refs.spellTag.textContent = '—'
    state.spellWord = ''
    state.spellValue = ''
    if (refs.spellInput) refs.spellInput.value = ''
    if (refs.grid) refs.grid.classList.remove('spell-revealed')
    if (refs.clue) refs.clue.textContent = ''
    if (refs.tiles) refs.tiles.innerHTML = ''
    if (refs.mnArt) {
      refs.mnArt.classList.remove('has-img')
      refs.mnArt.removeAttribute('role')
      refs.mnArt.removeAttribute('tabindex')
      refs.mnArt.removeAttribute('aria-label')
      refs.mnArt.removeAttribute('title')
      refs.mnArt.innerHTML = MN_PLACEHOLDER
    }
    if (refs.clearBtn) { var spc = $('span', refs.clearBtn); if (spc) spc.textContent = '—' }
    refs.tiers.forEach(function (t) { t.classList.remove('on'); t.setAttribute('aria-pressed', 'false') })
    if (refs.next) refs.next.disabled = true
  }

  /* ---------- 渲染 ---------- */
  function headerMeta() {
    if (!refs.meta) return
    var now = new Date()
    var ds = dateKeyOf(now) + ' ' + weekdayCN(now)
    var due = state.reviewWords.length
    var g = state.goal || {}
    var doneTxt = g.done != null ? String(g.done) : '0'
    var goalTxt = g.goal ? ' / ' + g.goal : '（未设目标）'
    refs.meta.textContent = ds + ' · 今日待复习 ' + due + ' 词 · 今日已背 ' + doneTxt + goalTxt
  }

  function renderQueue() {
    if (!refs.qList) return
    refs.qList.innerHTML = ''
    if (!state.queue.length) return
    state.queue.forEach(function (it, i) {
      var a = el('a', 'vc-qrow ' + (i === state.idx ? 'on' : (state.stats.answered[i] ? 'done' : 'pending')))
      a.setAttribute('href', FILE)
      a.setAttribute('data-idx', String(i))
      if (i === state.idx) a.setAttribute('aria-current', 'true')
      var dot = el('i', 'vc-qdot')
      a.appendChild(dot)
      a.appendChild(el('span', 'vc-qw', it.w))
      a.appendChild(el('span', 'vc-qc', it.cn || ''))
      refs.qList.appendChild(a)
    })
    if (refs.qTag) refs.qTag.textContent = state.queue.length + ' 词'
    if (refs.qNav) refs.qNav.setAttribute('aria-label', '这一组 ' + state.queue.length + ' 词')
  }

  function mnemonicText() {
    var d = state.detail
    if (d && d.available) {
      var ety = d.etyma
      if (typeof ety === 'string' && ety.trim()) return ety.trim()
      if (ety && typeof ety === 'object') {
        try {
          if (Array.isArray(ety)) return ety.map(function (x) { return typeof x === 'string' ? x : (x && (x.part || x.text || x.mean)) || '' }).filter(Boolean).join(' + ')
          if (ety.text) return String(ety.text)
          if (ety.mean) return String(ety.mean)
        } catch (e) { /* ignore */ }
      }
      if (d.short_phrase) return String(d.short_phrase)
      if (d.mean_en) return String(d.mean_en)
      return '词条没有给词根词缀'
    }
    if (d && d.fallback && Array.isArray(d.fallback.segments)) {
      var parts = d.fallback.segments.map(function (s) {
        return (s.part || '') + '（' + (s.kind || '') + (s.meaning ? '：' + s.meaning : '') + '）'
      }).filter(Boolean)
      if (parts.length) return parts.join(' + ') + ' · 构词推测，不是词典释义'
    }
    return ''
  }

  function sentenceText() {
    var d = state.detail
    if (d && d.available) {
      if (d.sentence) return String(d.sentence) + (d.sentence_trans ? '　' + d.sentence_trans : '')
      if (Array.isArray(d.examples) && d.examples.length) {
        var e = d.examples[0] || {}
        var tx = e.en || e.sentence || e.text || ''
        if (tx) return String(tx) + (e.trans || e.cn ? '　' + String(e.trans || e.cn) : '')
      }
    }
    if (state.sentences.length) {
      var s = state.sentences[0] || {}
      if (s.t) return String(s.t) + (s.trans ? '　' + s.trans : '')
    }
    if (d && d.available === false) {
      var reason = d.reason ? '（' + d.reason + '）' : ''
      return '这个词暂时没有例句' + reason
    }
    return state.sentencesLoaded ? '这个词在真卷里没有出现，暂时没有例句' : '例句加载中…'
  }

  function renderDetailBits(it) {
    var d = state.detail
    if (refs.defT) refs.defT.textContent = it.cn || (d && d.available && d.mean_cn) || '—'
    if (refs.ex) refs.ex.textContent = sentenceText()
    if (refs.mnText) refs.mnText.textContent = mnemonicText()
    if (refs.mnK) refs.mnK.textContent = (d && d.available === false) ? '构词推测 · 不是词典释义' : '图文助记'
    if (refs.clue) refs.clue.textContent = it.cn || (d && d.available && d.mean_cn) || ''
    if (refs.mnArt) {
      var imgUrl = d && d.available ? (d.image_url || d.image) : null
      refs.mnArt.classList.toggle('has-img', !!imgUrl)
      if (imgUrl) {
        refs.mnArt.setAttribute('role', 'button')
        refs.mnArt.setAttribute('tabindex', '0')
        refs.mnArt.setAttribute('aria-label', '查看图文助记大图')
        refs.mnArt.title = '点击查看大图'
        refs.mnArt.innerHTML = ''
        var img = document.createElement('img')
        img.src = imgUrl
        img.alt = (it.w || '词条') + ' 图文助记'
        img.loading = 'lazy'
        refs.mnArt.appendChild(img)
      } else {
        refs.mnArt.removeAttribute('role')
        refs.mnArt.removeAttribute('tabindex')
        refs.mnArt.removeAttribute('aria-label')
        refs.mnArt.removeAttribute('title')
        refs.mnArt.innerHTML = MN_PLACEHOLDER
      }
    }
  }

  /* ---------- 图文助记灯箱：点图放大、Esc/遮罩/关闭按钮退出 ---------- */
  var lightbox = null
  function closeLightbox() {
    if (!lightbox) return
    var old = lightbox
    lightbox = null
    old.remove()
    document.removeEventListener('keydown', onLightboxKey, true)
  }
  function onLightboxKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); closeLightbox() }
  }
  function openLightbox(url, word) {
    if (!url) return
    closeLightbox()
    var host = $('.stage') || document.body
    lightbox = el('div', 'vc-lightbox')
    lightbox.setAttribute('role', 'dialog')
    lightbox.setAttribute('aria-modal', 'true')
    lightbox.setAttribute('aria-label', (word || '单词') + ' 图文助记大图')
    var card = el('div', 'vc-lightbox-card')
    var x = el('button', 'vc-lightbox-x')
    x.type = 'button'
    x.setAttribute('aria-label', '关闭大图')
    x.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
    x.addEventListener('click', closeLightbox)
    var img = document.createElement('img')
    img.className = 'vc-lightbox-img'
    img.src = url
    img.alt = (word || '单词') + ' 图文助记'
    var cap = el('div', 'vc-lightbox-cap', (word ? word + ' · ' : '') + '图文助记')
    card.appendChild(x)
    card.appendChild(img)
    card.appendChild(cap)
    lightbox.appendChild(card)
    lightbox.addEventListener('click', function (e) { if (e.target === lightbox) closeLightbox() })
    host.appendChild(lightbox)
    document.addEventListener('keydown', onLightboxKey, true)
  }
  if (refs.mnArt) {
    refs.mnArt.addEventListener('click', function () {
      if (!refs.mnArt.classList.contains('has-img')) return
      var d = state.detail
      var url = d && d.available ? (d.image_url || d.image) : null
      var it = curItem()
      if (url) openLightbox(url, it ? it.w : '')
    })
    refs.mnArt.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return
      if (!refs.mnArt.classList.contains('has-img')) return
      e.preventDefault()
      refs.mnArt.click()
    })
  }

  /* ---------- 听音拼写：真实键盘输入 / 自适应字母格 / 展开时隐藏单词 ----------
     旧实现只有静态 span，没有 input 或 keydown，所以“不能在框里打字”；
     字母格固定 50px 宽，长词直接溢出卡片；展开拼写时学习卡仍显示单词本身。
     这里用一个视觉隐藏的 input 承接键盘/输入法输入，tiles 只负责显示。 */
  function ensureSpellInput() {
    if (refs.spellInput) return refs.spellInput
    var body = $('.vc-spell-body')
    if (!body) return null
    var inp = document.createElement('input')
    inp.type = 'text'
    inp.className = 'vc-spell-input'
    inp.setAttribute('autocomplete', 'off')
    inp.setAttribute('autocapitalize', 'off')
    inp.setAttribute('spellcheck', 'false')
    inp.setAttribute('aria-label', '听音拼写输入')
    inp.setAttribute('inputmode', 'text')
    inp.tabIndex = -1
    body.appendChild(inp)
    refs.spellInput = inp
    inp.addEventListener('input', onSpellInput)
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); compareSpell() }
      else if (e.key === 'Escape') { try { inp.blur() } catch (x) {} }
    })
    return inp
  }
  function spellOpen() { return !!(refs.grid && refs.grid.classList.contains('spell-open')) }
  function focusSpellInput() {
    var inp = ensureSpellInput()
    if (!inp) return
    try { inp.focus({ preventScroll: true }) } catch (e) { try { inp.focus() } catch (e2) {} }
  }
  function resetSpellState() {
    state.spellWord = ''
    state.spellValue = ''
    if (refs.spellInput) refs.spellInput.value = ''
    if (refs.grid) refs.grid.classList.remove('spell-revealed')
  }
  function paintSpellTiles(reveal) {
    if (!refs.tiles) return
    var w = String(state.spellWord || '')
    var val = String(state.spellValue || '')
    refs.tiles.innerHTML = ''
    refs.tiles.classList.toggle('is-done', !!reveal)
    refs.tiles.style.setProperty('--vc-n', String(Math.max(1, w.length)))
    for (var i = 0; i < w.length; i++) {
      var ch = reveal ? w.charAt(i) : (i < val.length ? val.charAt(i) : '')
      var t = el('span', 'vc-tile' + (ch ? ' has' : ''))
      if (reveal) {
        if (i < val.length) t.classList.add(val.charAt(i).toLowerCase() === w.charAt(i).toLowerCase() ? 'is-ok' : 'is-bad')
      } else if (i === val.length) {
        t.classList.add('cur')
      }
      if (ch) t.textContent = ch
      else if (!reveal && i === val.length) t.appendChild(el('i'))
      refs.tiles.appendChild(t)
    }
  }
  function renderTiles(it) {
    if (!refs.tiles) return
    ensureSpellInput()
    state.spellWord = String(it.w || '')
    state.spellValue = ''
    if (refs.spellInput) refs.spellInput.value = ''
    if (refs.grid) refs.grid.classList.remove('spell-revealed')
    paintSpellTiles(false)
  }
  function onSpellInput() {
    var inp = refs.spellInput
    if (!inp) return
    var w = String(state.spellWord || '')
    var raw = inp.value || ''
    var clean = raw.replace(/[^A-Za-z'-]/g, '').slice(0, w.length)
    if (clean !== raw) inp.value = clean
    state.spellValue = clean
    if (refs.grid) refs.grid.classList.remove('spell-revealed')
    paintSpellTiles(false)
  }
  function revealTiles() {
    var it = curItem()
    if (!it) return
    var w = String(it.w || '')
    state.spellValue = String(state.spellValue || '').slice(0, w.length)
    paintSpellTiles(true)
    if (refs.tiles) refs.tiles.classList.add('is-done')
    if (refs.grid) refs.grid.classList.add('spell-revealed')
  }
  function compareSpell() {
    var it = curItem()
    if (!it) return
    var w = String(it.w || '')
    var typed = String(state.spellValue || '')
    if (!typed) { toast('先在字母格里拼出单词'); focusSpellInput(); return }
    revealTiles()
    var ok = typed.toLowerCase() === w.toLowerCase()
    toast(ok ? ('拼写正确：' + w) : ('对照答案：' + w + (it.cn ? ' · ' + it.cn : '')))
  }

  function renderProgress() {
    var total = totalN()
    var shown = total ? state.idx + 1 : 0
    if (refs.progN) refs.progN.textContent = shown + ' / ' + total
    if (refs.progBar) refs.progBar.style.width = (total ? Math.round(shown * 100 / total) : 0) + '%'
    if (refs.statsTag) refs.statsTag.textContent = shown + ' / ' + total
    if (refs.rowBig) refs.rowBig.textContent = String(total)
    if (refs.rowBar) refs.rowBar.style.width = (total ? Math.round(shown * 100 / total) : 0) + '%'
    if (refs.rowSm) refs.rowSm.textContent = String(state.reviewWords.length)
    if (refs.clearBtn) {
      var span = $('span', refs.clearBtn)
      if (span) {
        if (state.mode === 'review') span.textContent = state.groupWords.length ? '切到这一组新词（' + state.groupWords.length + '）' : '切到这一组新词'
        else span.textContent = '回到到期复习（' + state.reviewWords.length + '）'
      }
    }
  }

  function renderCard() {
    var it = curItem()
    if (!it) {
      if (refs.word) refs.word.textContent = '—'
      if (refs.phon) refs.phon.textContent = ''
      if (refs.defT) refs.defT.textContent = '今天没有到期词，当前词组里也没有词'
      if (refs.ex) refs.ex.textContent = '可以点「换一组」，或先到课堂学一讲。'
      if (refs.mnText) refs.mnText.textContent = ''
      if (refs.metaN) refs.metaN.textContent = ''
      if (refs.next) refs.next.disabled = true
      return
    }
    if (refs.card) refs.card.setAttribute('aria-label', '学习卡 ' + it.w)
    if (refs.word) refs.word.textContent = it.w
    if (refs.phon) refs.phon.textContent = it.ph || ''
    if (refs.metaN) refs.metaN.textContent = '第 ' + (state.idx + 1) + ' 词'
    if (refs.spellTag) refs.spellTag.textContent = '第 ' + (state.idx + 1) + ' 词'
    renderDetailBits(it)
    /* 词条详情异步回来会再次 renderCard：同词不重置拼写格，避免把用户已输入的内容清掉 */
    if (String(it.w || '') !== String(state.spellWord || '')) renderTiles(it)
    refs.tiers.forEach(function (t, i) {
      var on = i === state.pick
      t.classList.toggle('on', on)
      t.setAttribute('aria-pressed', on ? 'true' : 'false')
    })
    if (refs.next) refs.next.disabled = state.busy
    if (refs.favBtn) {
      var on = !!state.stars[it.w]
      refs.favBtn.classList.toggle('on', on)
      refs.favBtn.setAttribute('aria-pressed', on ? 'true' : 'false')
    }
    renderProgress()
  }

  function renderStats() {
    var st = state.stats
    var okN = st.right
    var noN = st.wrong + st.fuzzy
    var answered = st.right + st.wrong + st.fuzzy
    var acc = answered > 0 ? Math.round(st.right * 100 / answered) : null
    if (refs.ringN) refs.ringN.textContent = acc == null ? '—' : acc + '%'
    if (refs.ringArc) refs.ringArc.setAttribute('stroke-dasharray', ((acc || 0) / 100 * CIRC).toFixed(1) + ' ' + CIRC.toFixed(2))
    refs.kvt.forEach(function (kv) {
      var k = $('.vc-k', kv), v = $('.vc-v', kv)
      if (!k || !v) return
      var kt = k.textContent || ''
      if (kt.indexOf('不认识') >= 0) v.textContent = String(noN)
      else if (kt.indexOf('认识') >= 0) v.textContent = String(okN)
    })
  }

  function renderAll() {
    headerMeta()
    renderQueue()
    renderCard()
    renderStats()
    renderProgress()
    if (refs.next) refs.next.disabled = state.busy || !state.queue.length
  }

  /* ---------- 词条详情（异步） ---------- */
  function loadDetail(word) {
    var my = ++state.detailSeq
    state.detail = null
    state.sentences = []
    state.sentencesLoaded = false
    var it = curItem()
    if (it) renderCard()
    if (!V || !V.api) return
    var p1 = V.api.tool('fetch_word_detail', { word: word }, { timeoutMs: 15000 })
    var p2 = V.api.tool('word_sentences', { word: word, limit: 3 }, { timeoutMs: 15000 })
    Promise.all([p1, p2]).then(function (rs) {
      if (my !== state.detailSeq || !layer.isConnected) return
      var cur = curItem()
      if (!cur || cur.w !== word) return
      if (rs[0] && rs[0].ok) state.detail = rs[0].data || null
      else if (rs[0] && rs[0].data) state.detail = rs[0].data
      else state.detail = { available: false, reason: '词条没取到：' + errText(rs[0] && rs[0].error), fallback: { segments: [] }, fallback_is_guess: true }
      state.sentences = rs[1] && rs[1].ok && rs[1].data && Array.isArray(rs[1].data.sentences) ? rs[1].data.sentences : []
      state.sentencesLoaded = true
      renderCard()
    }).catch(function () {
      if (my !== state.detailSeq || !layer.isConnected) return
      state.sentencesLoaded = true
      renderCard()
    })
  }

  /* ---------- 交互 ---------- */
  if (refs.qList) {
    refs.qList.addEventListener('click', function (e) {
      var row = e.target && e.target.closest ? e.target.closest('.vc-qrow') : null
      if (!row) return
      e.preventDefault()
      var i = Number(row.getAttribute('data-idx'))
      if (!(i >= 0 && i < state.queue.length)) return
      state.idx = i
      resetSpellState()
      renderAll()
      var it = curItem()
      if (it) { loadDetail(it.w); toast('已定位词条：' + it.w) }
    })
  }
  var tiersBox = $('.vc-tiers')
  if (tiersBox) {
    tiersBox.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('.vc-tier') : null
      if (!t) return
      var idx = refs.tiers.indexOf(t)
      if (idx < 0) return
      state.pick = idx
      refs.tiers.forEach(function (x, j) {
        x.classList.toggle('on', j === idx)
        x.setAttribute('aria-pressed', j === idx ? 'true' : 'false')
      })
      // 三档按钮直接判词并进入下一词：点“不认识/模糊/认识”立即落库，不要求再点“下一个”
      if (!state.busy && state.queue.length) gradeCurrent(idx)
    })
  }

  function advance() {
    if (!state.queue.length) return
    state.idx = (state.idx + 1) % state.queue.length
    state.detail = null
    state.sentences = []
    state.sentencesLoaded = false
    resetSpellState()
    renderAll()
    var it = curItem()
    if (it) loadDetail(it.w)
    if (spellOpen()) window.setTimeout(focusSpellInput, 0)
  }

  function gradeCurrent(pickIdx) {
    if (state.busy) return
    var it = curItem()
    if (!it) return
    var pick = typeof pickIdx === 'number' ? pickIdx : state.pick
    var right = pick === 2
    var fuzzy = pick === 1 ? 1 : 0
    state.busy = true
    if (refs.next) {
      refs.next.disabled = true
      refs.next.classList.add('is-busy')
    }
    refs.tiers.forEach(function (x) { x.disabled = true })
    if (!V || !V.api) {
      state.busy = false
      if (refs.next) { refs.next.disabled = false; refs.next.classList.remove('is-busy') }
      refs.tiers.forEach(function (x) { x.disabled = false })
      toast('数据底座未加载，记不上')
      return
    }
    V.api.tool('grade_word', { word: it.w, mode: 'card', right: right, fuzzy: fuzzy }, { write: true, timeoutMs: 15000 }).then(function (res) {
      state.busy = false
      refs.tiers.forEach(function (x) { x.disabled = false })
      if (refs.next) refs.next.classList.remove('is-busy')
      if (!res || !res.ok) {
        if (refs.next) refs.next.disabled = false
        toast('没记上：' + errText(res && res.error))
        return
      }
      var curIdx = state.idx
      state.stats.answered[curIdx] = true
      if (fuzzy) state.stats.fuzzy += 1
      else if (right) state.stats.right += 1
      else state.stats.wrong += 1
      var d = res.data || {}
      if (d.mem) { it.box = d.mem.box || it.box; it.due = d.mem.due || it.due }
      if (d.stats) {
        state.goal.due_total = d.stats.words
        state.goal.due_today = d.stats.due_today
      }
      toast(d.say || ((right ? '记住了：' : (fuzzy ? '标了模糊：' : '没记住：')) + it.w))
      advance()
    }).catch(function (e) {
      state.busy = false
      refs.tiers.forEach(function (x) { x.disabled = false })
      if (refs.next) { refs.next.classList.remove('is-busy'); refs.next.disabled = false }
      toast('没记上：' + errText(e))
    })
  }

  if (refs.next) {
    refs.next.addEventListener('click', function () { gradeCurrent(state.pick) })
  }

  if (refs.favBtn) {
    refs.favBtn.addEventListener('click', function () {
      var it = curItem()
      if (!it) return
      var want = !state.stars[it.w]
      if (!V || !V.api) { toast('数据底座未加载，收藏不了'); return }
      if (refs.favBtn.__busy) return
      refs.favBtn.__busy = true
      V.api.tool('star_word', { word: it.w, on: want }, { write: true, timeoutMs: 15000 }).then(function (res) {
        refs.favBtn.__busy = false
        if (!res || !res.ok) { toast('收藏没成功：' + errText(res && res.error)); return }
        if (want) state.stars[it.w] = true
        else delete state.stars[it.w]
        renderCard()
        toast(want ? '已收藏：' + it.w : '已取消收藏：' + it.w)
      }).catch(function (e) {
        refs.favBtn.__busy = false
        toast('收藏没成功：' + errText(e))
      })
    })
  }

  /* 换一组：在 vocab_library.books[].keys 里循环取下一组 */
  function loadGroupKey(key) {
    return V.api.tool('list_word_group', { key: key }, { timeoutMs: 15000 }).then(function (r) {
      if (!r || !r.ok) return { ok: false, error: (r && r.error) || { kind: 'business', message: '这一组没取到' } }
      var d = r.data || {}
      var words = Array.isArray(d.words) ? d.words : []
      return { ok: true, key: d.key || key, words: words.map(function (x) { return normGroup(x, d.key || key) }) }
    })
  }
  if (refs.groupBtn) {
    refs.groupBtn.addEventListener('click', function () {
      if (refs.groupBtn.__busy) return
      if (!state.groupKeys.length) { toast('没有其他词组可切换'); return }
      if (state.groupKeys.length === 1 && state.mode === 'group') { toast('这本词书只有这一组'); return }
      var nextIdx = (state.groupIdx + 1 + state.groupKeys.length) % state.groupKeys.length
      var key = state.groupKeys[nextIdx]
      refs.groupBtn.__busy = true
      loadGroupKey(key).then(function (r) {
        refs.groupBtn.__busy = false
        if (!r.ok) { toast('换组失败：' + errText(r.error)); return }
        if (!r.words.length) { toast('这一组没有词：' + key); return }
        state.groupIdx = nextIdx
        state.groupKey = r.key || key
        state.groupWords = r.words
        state.groupLoaded = true
        state.mode = 'group'
        state.queue = state.groupWords
        state.idx = 0
        state.stats = { right: 0, wrong: 0, fuzzy: 0, answered: {} }
        resetSpellState()
        renderAll()
        loadDetail(state.queue[0].w)
        toast('已切换到词组：' + state.groupKey + ' · ' + state.queue.length + ' 词')
      }).catch(function (e) {
        refs.groupBtn.__busy = false
        toast('换组失败：' + errText(e))
      })
    })
  }

  /* 「去清今天的复习」没有后端清空接口 → 改为在到期复习 / 当前组新词之间切换（都是真实队列） */
  if (refs.clearBtn) {
    refs.clearBtn.addEventListener('click', function () {
      if (refs.clearBtn.__busy) return
      if (state.mode === 'review') {
        if (state.groupLoaded && state.groupWords.length) {
          state.mode = 'group'
          state.queue = state.groupWords
          state.idx = 0
          resetSpellState()
          renderAll()
          loadDetail(state.queue[0].w)
          toast('已切到这一组新词 · ' + state.queue.length + ' 词')
          return
        }
        var key = state.groupKey || (state.groupKeys[state.groupIdx] || '')
        if (!key) { toast('今天没有别的词组可切'); return }
        refs.clearBtn.__busy = true
        loadGroupKey(key).then(function (r) {
          refs.clearBtn.__busy = false
          if (!r.ok) { toast('换组失败：' + errText(r.error)); return }
          if (!r.words.length) { toast('这一组没有词：' + key); return }
          state.groupKey = r.key || key
          state.groupWords = r.words
          state.groupLoaded = true
          state.mode = 'group'
          state.queue = state.groupWords
          state.idx = 0
          resetSpellState()
          renderAll()
          loadDetail(state.queue[0].w)
          toast('已切到这一组新词 · ' + state.queue.length + ' 词')
        }).catch(function (e) {
          refs.clearBtn.__busy = false
          toast('换组失败：' + errText(e))
        })
        return
      }
      if (!state.reviewWords.length) { toast('今天没有到期复习的词'); return }
      state.mode = 'review'
      state.queue = state.reviewWords
      state.idx = 0
      resetSpellState()
      renderAll()
      loadDetail(state.queue[0].w)
      toast('回到到期复习 · ' + state.queue.length + ' 词')
    })
  }

  /* 听音拼写：对答案 / 看答案 / 点击字母格聚焦输入 / 展开时重置并聚焦 */
  $$('.vc-spell-r .btn').forEach(function (btn) {
    var label = (btn.textContent || '').trim()
    if (label === '对答案') {
      btn.addEventListener('click', function () { compareSpell() })
    } else if (label === '想不起来，看答案') {
      btn.addEventListener('click', function () {
        var it = curItem(); if (!it) return
        revealTiles()
        toast('答案：' + it.w + ' · ' + (it.cn || ''))
      })
    }
  })
  if (refs.tiles) {
    refs.tiles.addEventListener('click', function (e) { e.preventDefault(); focusSpellInput() })
  }
  var spellBody = $('.vc-spell-body')
  if (spellBody) {
    spellBody.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('button')) return
      if (e.target && e.target.classList && e.target.classList.contains('vc-spell-input')) return
      focusSpellInput()
    })
  }
  var spellToggle = $('.vc-spell-toggle')
  if (spellToggle) {
    spellToggle.addEventListener('click', function () {
      /* 内联脚本先切换 is-collapsed / spell-open，这里等它切完再重置并聚焦输入框 */
      window.setTimeout(function () {
        if (spellOpen()) {
          if (refs.grid) refs.grid.classList.remove('spell-revealed')
          state.spellValue = ''
          if (refs.spellInput) refs.spellInput.value = ''
          var it = curItem()
          if (it && String(it.w || '')) paintSpellTiles(false)
          focusSpellInput()
        } else if (refs.spellInput) {
          try { refs.spellInput.blur() } catch (e) {}
        }
      }, 0)
    })
  }
  ensureSpellInput()

  /* 发音：有词条音频就播，没有就如实说 */
  $$('.vc-say, .vc-ico-btn[aria-label="发音"]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var it = curItem(); if (!it) return
      var d = state.detail
      var url = d && d.available ? (d.audio || d.audio_us || d.audio_uk) : null
      if (url) {
        try {
          var a = new window.Audio(url)
          var p = a.play()
          if (p && p.catch) p.catch(function () { toast('发音播放失败：' + it.w) })
          toast('播放发音：' + it.w)
        } catch (e) { toast('发音播放失败：' + it.w) }
      } else {
        toast('这个词暂时没有发音素材：' + it.w)
      }
    })
  })

  /* 词表收起/展开按钮：标签跟着真实词数走（原内联脚本把 24 写死了） */
  var qToggle = $('.vc-q-toggle')
  if (qToggle) {
    qToggle.addEventListener('click', function () {
      window.setTimeout(function () {
        var open = refs.grid && refs.grid.classList.contains('queue-open')
        var lab = $('span', qToggle)
        if (lab) lab.textContent = open ? '收起本组词表' : ('查看本组 ' + totalN() + ' 词')
      }, 0)
    })
  }

  /* 结束这一组：本地小结（读真实 state） */
  var modal = null
  function closeSummary() { if (modal) { modal.remove(); modal = null } }
  function openSummary() {
    closeSummary()
    var host = $('.stage') || document.body
    var total = totalN()
    var st = state.stats
    var answered = st.right + st.wrong + st.fuzzy
    var acc = answered ? Math.round(st.right * 100 / answered) + '%' : '—'
    var meta = refs.metaN ? refs.metaN.textContent : ''
    modal = el('div', 'vc-modal')
    modal.setAttribute('role', 'dialog')
    modal.setAttribute('aria-modal', 'true')
    modal.setAttribute('aria-label', '本组小结')
    modal.innerHTML =
      '<div class="vc-modal-card">' +
        '<div class="vc-modal-h">' +
          '<span class="vc-modal-k">本组小结</span>' +
          '<button class="vc-modal-x" type="button" aria-label="关闭小结">' +
            '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>' +
          '</button>' +
        '</div>' +
        '<div class="vc-modal-body">' +
          '<div class="vc-modal-ring"><b>' + acc + '</b><span>正确率</span></div>' +
          '<div class="vc-modal-list">' +
            '<div class="vc-modal-row"><span>进度</span><b>' + (total ? (state.idx + 1) + ' / ' + total : '0 / 0') + '</b></div>' +
            '<div class="vc-modal-row"><span>认识</span><b>' + st.right + ' 词</b></div>' +
            '<div class="vc-modal-row"><span>不认识</span><b>' + (st.wrong + st.fuzzy) + ' 词</b></div>' +
          '</div>' +
        '</div>' +
        '<div class="vc-modal-tip">' + (meta ? meta + ' · ' : '') + '已答 ' + answered + ' 词' + (st.fuzzy ? '（含模糊 ' + st.fuzzy + '）' : '') + '</div>' +
        '<button class="btn btn-primary vc-modal-ok" type="button">继续背</button>' +
      '</div>'
    host.appendChild(modal)
    var closeBtns = [$('.vc-modal-x', modal), $('.vc-modal-ok', modal)]
    closeBtns.forEach(function (b) { if (b) b.addEventListener('click', closeSummary) })
    modal.addEventListener('click', function (e) { if (e.target === modal) closeSummary() })
  }
  if (refs.endBtn) {
    refs.endBtn.addEventListener('click', function () {
      openSummary()
      toast('本组小结 · 数据来自本次真实作答')
    })
  }
  layer.addEventListener('v16:dispose', function cleanup() {
    closeSummary()
    closeLightbox()
    state.detailSeq++
    state.seq++
    layer.removeEventListener('v16:dispose', cleanup)
  })

  /* ---------- 数据加载 ---------- */
  function applyLoaded(bundle) {
    var rv = bundle.review || {}
    var lib = bundle.library || {}
    var goal = bundle.goal || {}
    var resolve = bundle.resolve || {}
    var stars = bundle.stars || {}
    state.goal = goal
    state.books = Array.isArray(lib.books) ? lib.books.slice() : []
    state.reviewWords = (Array.isArray(rv.words) ? rv.words : []).filter(function (x) { return x && x.w }).map(normReview)
    state.groupKeys = []
    state.books.forEach(function (b) {
      (b.keys || []).forEach(function (k) { if (k && state.groupKeys.indexOf(k) < 0) state.groupKeys.push(k) })
    })
    state.groupKey = resolve.key || (state.books[0] && state.books[0].first_key) || (state.groupKeys[0] || '')
    state.groupIdx = state.groupKeys.indexOf(state.groupKey)
    state.stars = {}
    ;(Array.isArray(stars.words) ? stars.words : []).forEach(function (x) { if (x && x.w) state.stars[x.w] = true })
    state.stats = { right: 0, wrong: 0, fuzzy: 0, answered: {} }
    state.idx = 0
    state.pick = 2
    state.detail = null
    state.sentences = []
    state.sentencesLoaded = false

    function finish() {
      clearEmptyNodes()
      hideGrid(false)
      state.groupLoaded = state.mode === 'group'
      renderAll()
      var it = curItem()
      if (it) loadDetail(it.w)
      var empty = state.queue.length === 0
      layer.dataset.v16Ready = empty ? 'empty' : 'ok'
      if (empty) layer.dataset.v16Empty = '1'
      else delete layer.dataset.v16Empty
      try {
        layer.dispatchEvent(new CustomEvent('v16:data', { detail: { state: { mode: state.mode, queue: state.queue, goal: state.goal }, status: empty ? 'empty' : 'ok' } }))
        layer.dispatchEvent(new CustomEvent('v16:ready', { detail: { file: FILE, status: empty ? 'empty' : 'ok' } }))
      } catch (e) { /* noop */ }
    }

    if (state.reviewWords.length) {
      state.mode = 'review'
      state.queue = state.reviewWords.slice()
      finish()
      return
    }
    if (!state.groupKey) {
      state.mode = 'group'
      state.queue = []
      finish()
      return
    }
    state.mode = 'group'
    loadGroupKey(state.groupKey).then(function (r) {
      if (!layer.isConnected) return
      state.queue = (r.ok && r.words.length) ? r.words.slice() : []
      if (r.ok && r.words.length) {
        state.groupWords = r.words
        state.groupKey = r.key || state.groupKey
      }
      finish()
    }).catch(function () {
      if (!layer.isConnected) return
      state.queue = []
      finish()
    })
  }

  function loadAll() {
    var my = ++state.seq
    var calls = [
      V.api.tool('review_today', { limit: 200 }, { timeoutMs: 15000 }),
      V.api.tool('vocab_library', {}, { timeoutMs: 15000 }),
      V.api.tool('word_goal', {}, { timeoutMs: 15000 }),
      V.api.tool('resolve_vocab_group', {}, { timeoutMs: 15000 }),
      V.api.tool('list_star_words', { limit: 200 }, { timeoutMs: 15000 }),
    ]
    return Promise.all(calls).then(function (rs) {
      if (my !== state.seq || !layer.isConnected) return
      if (!rs[0] || !rs[0].ok) {
        var err = (rs[0] && rs[0].error) || { kind: 'network', message: '到期词没取到' }
        hideGrid(true)
        showErrorNode(err)
        layer.dataset.v16Ready = 'error'
        toast('加载词表失败：' + errText(err))
        return
      }
      applyLoaded({
        review: rs[0].data || {},
        library: rs[1] && rs[1].ok ? (rs[1].data || {}) : {},
        goal: rs[2] && rs[2].ok ? (rs[2].data || {}) : {},
        resolve: rs[3] && rs[3].ok ? (rs[3].data || {}) : {},
        stars: rs[4] && rs[4].ok ? (rs[4].data || {}) : {},
      })
    })
  }

  function boot() {
    if (!V) return
    clearEmptyNodes()
    hideGrid(false)
    delete layer.dataset.v16Ready
    markLoading()
    var p = V.ready && V.ready.then ? V.ready : Promise.resolve(V.getBase ? V.getBase() : null)
    p.then(function () {
      if (!layer.isConnected) return
      var base = V.getBase ? V.getBase() : null
      var err = V.baseError || null
      if (!base) {
        hideGrid(true)
        showErrorNode(err || { kind: 'network', message: '连不上本机服务' })
        layer.dataset.v16Ready = 'error'
        return
      }
      var ws = V.ws && V.ws.current ? V.ws.current() : null
      if (!ws) {
        hideGrid(true)
        clearEmptyNodes()
        if (V.ui && V.ui.workspaceEmpty) V.ui.workspaceEmpty(fakeCtx(), '还没有工作区')
        else showErrorNode({ kind: 'business', message: '还没有工作区' })
        layer.dataset.v16Ready = 'empty'
        return
      }
      var subIds = Array.isArray(ws.subject_ids) ? ws.subject_ids : []
      if (!subIds.length) {
        hideGrid(true)
        showEmptyNode('这个工作区还没挂科目', '挂一门课（比如英语）后，词书和到期词才会出现在这里。', [
          { label: '挂科目', primary: true, onClick: function () { if (V.ws && V.ws.ensureDialog) V.ws.ensureDialog('attach') } },
          { label: '切换工作区', onClick: function () { if (V.ws && V.ws.ensureDialog) V.ws.ensureDialog('switch') } },
        ])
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