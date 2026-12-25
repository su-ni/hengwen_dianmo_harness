/* 画布按需显示：默认显示画布库（含概览）；点「图库」切到图库墙，点「画布」切回；#gallery 直接开图库 */
    (function () {
      var root = document.querySelector('.mv-layer[data-mv-file="canvas.html"]') || document
      var bar = root.querySelector('.cv-bar')
      var stats = root.querySelector('.cv-stats')
      var board = root.querySelector('.cv-board')
      var gallery = root.querySelector('.cv-gallery')
      var galHead = root.querySelector('.cv-gal-h')
      var wall = root.querySelector('.cv-wall')
      var tabs = root.querySelectorAll('.cv-tab')
      var tabCanvas = tabs[0]
      var tabGallery = tabs[1]
      function show(which) {
        var isGallery = which === 'gallery'
        if (bar) bar.classList.toggle('is-gal', isGallery)
        if (stats) stats.hidden = isGallery
        if (board) board.hidden = isGallery
        if (gallery) gallery.hidden = !isGallery
        if (galHead) galHead.hidden = !isGallery
        if (wall) wall.hidden = !isGallery
        if (tabCanvas) {
          tabCanvas.classList.toggle('on', !isGallery)
          if (!isGallery) tabCanvas.setAttribute('aria-current', 'page')
          else tabCanvas.removeAttribute('aria-current')
        }
        if (tabGallery) {
          tabGallery.classList.toggle('on', isGallery)
          if (isGallery) tabGallery.setAttribute('aria-current', 'page')
          else tabGallery.removeAttribute('aria-current')
        }
      }
      if (tabGallery) tabGallery.addEventListener('click', function (e) { e.preventDefault(); show('gallery') })
      if (tabCanvas) tabCanvas.addEventListener('click', function (e) { e.preventDefault(); show('canvas') })
      show(location.hash === '#gallery' ? 'gallery' : 'canvas')
    })()
;
/* canvas · 画布库 + 图库：真实 note_list / note_save / note_del / shot_list / shot_del / note_groups */
(function () {
  'use strict'
  var F = 'canvas.html'
  if (String(window.__v16File || '').toLowerCase() !== F) return
  var V = window.V16Data
  if (!V || typeof V.currentLayer !== 'function') return
  var layer = V.currentLayer(F)
  if (!layer) return
  var page = layer.querySelector('main.page') || layer

  function $(s, r) { return (r || page).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || page).querySelectorAll(s)) }
  function mk(tag, cls, text) {
    var n = document.createElement(tag)
    if (cls) n.className = cls
    if (text !== undefined && text !== null) n.textContent = String(text)
    return n
  }
  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild) }
  function textOf(el) { return el ? (el.textContent || '').trim() : '' }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    })
  }
  function errText(e) {
    try { return V.ui && V.ui.errorText ? V.ui.errorText(e) : ((e && e.message) || '操作失败') }
    catch (x) { return (e && e.message) || '操作失败' }
  }
  function toast(msg) {
    try { if (V.ui && V.ui.toast) V.ui.toast(msg); else fallbackToast(msg) } catch (e) { /* ignore */ }
  }
  var localToast = null, localToastTimer = 0
  function fallbackToast(msg) {
    var st = document.getElementById('stage') || layer
    if (!localToast || !localToast.isConnected) {
      localToast = mk('div', 'v16-toast')
      localToast.setAttribute('role', 'status')
      st.appendChild(localToast)
    }
    localToast.textContent = msg
    localToast.classList.add('is-on')
    window.clearTimeout(localToastTimer)
    localToastTimer = window.setTimeout(function () { if (localToast) localToast.classList.remove('is-on') }, 1800)
  }
  function clockShort(sec) {
    if (sec === null || sec === undefined || sec === '') return ''
    var s = Number(sec)
    if (!isFinite(s)) return ''
    s = Math.floor(s)
    return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60)
  }
  function encPath(p) {
    return String(p || '').replace(/\\/g, '/').split('/').map(function (x) { return encodeURIComponent(x) }).join('/')
  }
  function thumbUrl(shot) { return '/shots/thumb/' + encPath(shot && shot.file) + '?w=480' }
  function fullUrl(shot) { return '/shots/' + encPath(shot && shot.file) }
  function todayLabel() {
    var d = new Date()
    var w = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
    function p(n) { return n < 10 ? '0' + n : '' + n }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + w
  }
  var SRC_LABEL = {
    local: '本地', xmind: 'XMind', obsidian: 'Obsidian', notion: 'Notion',
    markdown: 'Markdown', joplin: 'Joplin', logseq: 'Logseq'
  }
  var ORIGIN_CN = { frame: '截帧', canvas: '画布导出', upload: '上传', file: '外部文件', note: '笔记里的图' }
  var CHIP_ORIGIN = { '全部': '', '截帧': 'frame', '画布导出': 'canvas', '上传': 'upload', '外部文件': 'upload' }

  var cardsBox = $('.cv-cards')
  var wall = $('.cv-wall')
  var bar = $('.cv-bar')
  var board = $('.cv-board')
  var gallery = $('.cv-gallery')
  var subjSel = $('.cv-subject')
  var subjVal = $('.cv-subj-val')
  var searchInput = $('.cv-search input')
  var searchClear = $('.cv-search-x')
  var galSearch = $('.cv-find input')
  var chips = $$('.cv-chip')

  var state = {
    disposed: false,
    seq: 0,
    ctrl: null,
    base: null,
    ws: null,
    maps: [],
    shots: [],
    shotTotal: 0,
    groups: null,
    lessonInfo: null,
    scope: '全部',
    query: '',
    galOrigin: '',
    galQuery: '',
    busy: false,
    armTimers: {},
    loaded: false,
    pop: null,
    popAnchor: null,
    onDocClick: null,
    onDocKey: null,
    subjOpts: ['全部'],
    subjPop: null,
    subjOpen: false,
    onSubjDocClick: null,
    onSubjDocKey: null,
    lightbox: null,
    lbList: [],
    lbIdx: 0
  }

  /* ---------- 状态区 / 守卫 ---------- */
  function statusHost() {
    var h = $('.cv-status', page)
    if (!h) {
      h = mk('div', 'cv-status')
      if (board && board.parentNode === page) page.insertBefore(h, board)
      else page.appendChild(h)
    }
    return h
  }
  function clearStatus() {
    $$('.cv-status .v16-empty', page).forEach(function (n) { n.remove() })
    var h = $('.cv-status', page)
    if (h) { clear(h); h.style.display = 'none' }
  }
  function emptyBox(kind, title, text, actions) {
    var box = mk('div', 'v16-empty ' + (kind === 'error' ? 'v16-empty-error' : (kind === 'ws' ? 'v16-empty-ws' : 'v16-empty-data')))
    var inner = mk('div', 'v16-empty-in')
    inner.appendChild(mk('div', 'v16-empty-title', title))
    if (text) inner.appendChild(mk('p', 'v16-empty-text', text))
    if (actions && actions.length) {
      var acts = mk('div', 'v16-empty-acts')
      actions.forEach(function (a) {
        var b = mk('button', 'btn ' + (a.primary ? 'btn-primary' : 'btn-sec'), a.label)
        b.type = 'button'
        b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); a.onClick() })
        acts.appendChild(b)
      })
      inner.appendChild(acts)
    }
    box.appendChild(inner)
    return box
  }
  function setFatal(kind, err) {
    if (bar) bar.style.display = 'none'
    if (board) board.style.display = 'none'
    if (gallery) gallery.style.display = 'none'
    layer.dataset.v16Empty = '1'
    layer.dataset.v16Ready = kind === 'no_workspace' ? 'empty' : 'error'
    var host = statusHost()
    host.style.display = ''
    clear(host)
    if (kind === 'no_workspace') {
      var fake = { root: page, file: F, layer: layer }
      var node = null
      try { node = V.ui.workspaceEmpty(fake, '还没有工作区') } catch (e) { node = null }
      if (node) { clear(host); host.appendChild(node) }
      else host.appendChild(emptyBox('ws', '还没有工作区', '先新建一个工作区，再挂上科目开始学习。'))
      return
    }
    host.appendChild(emptyBox('error', '画布库读取失败', errText(err), [{
      label: '重试', primary: true, onClick: function () { retryBase() }
    }]))
  }
  function showMain() {
    clearStatus()
    if (bar) bar.style.display = ''
    if (board) board.style.display = ''
    if (gallery) gallery.style.display = ''
  }
  function retryBase() {
    V.invalidate('base')
    V.api.base({ force: true }).then(function () { bootstrap() })
  }
  function bootstrap() {
    var base = V.getBase()
    var berr = V.baseError
    if (berr || !base) { setFatal('error', berr || { kind: 'business', message: '首屏数据为空' }); return }
    var ws = V.ws && V.ws.current ? V.ws.current() : null
    if (!ws) { state.base = base; state.ws = null; setFatal('no_workspace'); return }
    state.base = base
    state.ws = ws
    showMain()
    loadAll()
  }

  /* ---------- 加载 ---------- */
  function paintLoading() {
    if (cardsBox) {
      clear(cardsBox)
      var box = mk('div', 'cv-empty cv-card cv-loading', '正在读取画布…')
      box.style.gridColumn = '1 / -1'
      cardsBox.appendChild(box)
    }
    if (wall) {
      clear(wall)
      var g = mk('div', 'cv-empty cv-empty-gal', '正在读取图库…')
      wall.appendChild(g)
    }
  }

  function loadAll() {
    var my = ++state.seq
    if (state.ctrl) { try { state.ctrl.abort() } catch (e) { /* ignore */ } }
    state.ctrl = new AbortController()
    var sig = state.ctrl.signal
    if (!state.loaded) paintLoading()
    delete layer.dataset.v16Ready
    delete layer.dataset.v16Empty

    var jobs = [
      V.api.tool('note_list', { limit: 100 }, { signal: sig, timeoutMs: 20000 }),
      V.api.tool('shot_list', { limit: 200 }, { signal: sig, timeoutMs: 20000 }),
      V.api.tool('note_groups', {}, { signal: sig, timeoutMs: 10000 }),
      state.lessonInfo ? Promise.resolve({ ok: true, data: state.lessonInfo }) :
        V.api.tool('get_current_lesson', {}, { signal: sig, timeoutMs: 10000 })
    ]
    Promise.all(jobs).then(function (out) {
      if (state.disposed || my !== state.seq) return
      var mapRes = out[0], shotRes = out[1], groupRes = out[2], lesRes = out[3]
      if (lesRes && lesRes.ok && lesRes.data) state.lessonInfo = lesRes.data
      var errs = []
      if (mapRes && mapRes.ok && mapRes.data) {
        state.maps = Array.isArray(mapRes.data.maps) ? mapRes.data.maps : []
      } else {
        state.maps = []
        errs.push('画布列表：' + errText(mapRes && mapRes.error))
      }
      if (shotRes && shotRes.ok && shotRes.data) {
        state.shots = Array.isArray(shotRes.data.shots) ? shotRes.data.shots : []
        state.shotTotal = Number(shotRes.data.total) || state.shots.length
      } else {
        state.shots = []
        state.shotTotal = 0
      }
      state.groups = (groupRes && groupRes.ok && groupRes.data) ? groupRes.data : null
      state.loaded = true
      if (errs.length) {
        showGridError(errs.join(' · '))
        layer.dataset.v16Ready = 'error'
        return
      }
      buildSubjectOptions()
      renderAll()
      var empty = state.maps.length === 0 && state.shotTotal === 0
      layer.dataset.v16Ready = empty ? 'empty' : 'ok'
      if (empty) layer.dataset.v16Empty = '1'
    }).catch(function (e) {
      if (state.disposed || my !== state.seq) return
      console.warn('[v16data] canvas load', e)
      state.loaded = true
      showGridError(String((e && e.message) || e || '读取失败'))
      layer.dataset.v16Ready = 'error'
    })
  }

  function showGridError(msg) {
    if (!cardsBox) return
    clear(cardsBox)
    var box = emptyBox('error', '画布库读取失败', msg, [{ label: '重试', primary: true, onClick: function () { loadAll() } }])
    box.style.gridColumn = '1 / -1'
    cardsBox.appendChild(box)
    updateCounts()
  }

  /* ---------- 真实字段派生 ---------- */
  function baseSubjects() {
    var s = (state.base && Array.isArray(state.base.subjects)) ? state.base.subjects : []
    return s.filter(function (x) { return x && x.id })
  }
  function subjectNameById(id) {
    var subs = baseSubjects()
    for (var i = 0; i < subs.length; i++) if (String(subs[i].id) === String(id)) return subs[i].name || String(id)
    return String(id || '')
  }
  function mapLessonIds(map) {
    var ids = Array.isArray(map.lesson_ids) && map.lesson_ids.length ? map.lesson_ids.slice() : (map.lesson_id ? [map.lesson_id] : [])
    if (Array.isArray(map.lesson_titles)) {
      map.lesson_titles.forEach(function (t) { if (t && t.id && ids.indexOf(t.id) < 0) ids.push(t.id) })
    }
    return ids
  }
  function mapSubject(map) {
    var ids = mapLessonIds(map)
    for (var i = 0; i < ids.length; i++) {
      var sid = String(ids[i]).split('-')[0]
      var nm = subjectNameById(sid)
      if (nm && nm !== sid) return nm
    }
    return '未分科'
  }
  function mapSubjectId(map) {
    var ids = mapLessonIds(map)
    for (var i = 0; i < ids.length; i++) {
      var sid = String(ids[i]).split('-')[0]
      if (sid) return sid
    }
    return ''
  }
  function mapLessonLabel(map) {
    if (Array.isArray(map.lesson_titles) && map.lesson_titles.length) {
      return map.lesson_titles.map(function (t) {
        if (!t) return ''
        var n = t.n ? '第 ' + t.n + ' 讲 · ' : ''
        return n + (t.title || t.id || '')
      }).filter(Boolean).join('、')
    }
    var ids = mapLessonIds(map)
    return ids.length ? ids.join('、') : ''
  }
  function mapSrcLabel(map) {
    var s = String(map.src || 'local')
    return SRC_LABEL[s] || s
  }
  function nodesText(map) {
    if (map.nodes === null || map.nodes === undefined) return '节点数未知'
    return Number(map.nodes) + ' 个节点'
  }
  function timeAgo(map) {
    if (map.age) return String(map.age)
    var ts = String(map.updated_ts || '')
    return ts ? ts.slice(0, 16) : ''
  }

  function scopeLabel(v) {
    return !v || v === '全部' ? '全部学科' : String(v)
  }
  function subjectOptions() {
    var opts = ['全部']
    baseSubjects().forEach(function (s) {
      var nm = s.name || String(s.id)
      if (opts.indexOf(nm) < 0) opts.push(nm)
    })
    if (state.maps.some(function (m) { return mapSubject(m) === '未分科' })) opts.push('未分科')
    return opts
  }
  function syncSubjUI() {
    var label = scopeLabel(state.scope)
    if (subjVal) subjVal.textContent = label
    if (subjSel) {
      subjSel.setAttribute('aria-label', '按学科筛选画布，当前：' + label)
      subjSel.title = '按学科筛选画布 · ' + label
    }
    var wrap = subjSel && subjSel.closest ? subjSel.closest('.cv-subj-sel') : null
    if (wrap) {
      if (label && label !== '全部学科') wrap.title = label
      else wrap.removeAttribute('title')
    }
    if (state.subjOpen) renderSubjMenu()
  }
  function buildSubjectOptions() {
    var opts = subjectOptions()
    if (opts.indexOf(state.scope) < 0) state.scope = '全部'
    state.subjOpts = opts
    syncSubjUI()
  }
  function renderSubjMenu() {
    var pop = state.subjPop
    if (!pop) return
    clear(pop)
    var head = mk('div', 'cv-subj-pop-h')
    head.appendChild(mk('span', 'cv-subj-pop-t', '按学科筛选'))
    pop.appendChild(head)
    state.subjOpts.forEach(function (v) {
      var on = v === state.scope
      var item = mk('button', 'cv-subj-item' + (on ? ' on' : ''))
      item.type = 'button'
      item.setAttribute('role', 'option')
      item.setAttribute('data-scope', v)
      item.setAttribute('aria-selected', on ? 'true' : 'false')
      item.title = scopeLabel(v)
      item.appendChild(mk('span', 'cv-subj-item-t', scopeLabel(v)))
      if (on) {
        item.insertAdjacentHTML('beforeend', '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>')
      }
      item.addEventListener('click', function (e) {
        e.preventDefault()
        e.stopPropagation()
        selectScope(v)
      })
      pop.appendChild(item)
    })
  }
  function onSubjDocClick(e) {
    if (!state.subjOpen) return
    var wrap = subjSel && subjSel.closest ? subjSel.closest('.cv-subj-sel') : null
    if (wrap && wrap.contains(e.target)) return
    if (state.subjPop && state.subjPop.contains(e.target)) return
    closeSubjPop(false)
  }
  function onSubjDocKey(e) {
    if (!state.subjOpen) return
    if (e.key === 'Escape') { e.preventDefault(); closeSubjPop(true) }
    else if (e.key === 'Tab') closeSubjPop(false)
  }
  function closeSubjPop(restoreFocus) {
    if (state.subjPop && state.subjPop.parentNode) state.subjPop.parentNode.removeChild(state.subjPop)
    state.subjPop = null
    state.subjOpen = false
    if (subjSel) {
      subjSel.setAttribute('aria-expanded', 'false')
      var wrap = subjSel.closest ? subjSel.closest('.cv-subj-sel') : null
      if (wrap) wrap.classList.remove('is-open')
      if (restoreFocus) { try { subjSel.focus() } catch (e) { /* ignore */ } }
    }
    if (state.onSubjDocClick) { document.removeEventListener('click', state.onSubjDocClick, true); state.onSubjDocClick = null }
    if (state.onSubjDocKey) { document.removeEventListener('keydown', state.onSubjDocKey, true); state.onSubjDocKey = null }
  }
  function openSubjPop() {
    if (!subjSel || !bar) return
    closePop(false)
    closeSubjPop(false)
    buildSubjectOptions()
    var pop = mk('div', 'cv-subj-pop')
    pop.setAttribute('role', 'listbox')
    pop.setAttribute('aria-label', '按学科筛选画布')
    bar.appendChild(pop)
    state.subjPop = pop
    state.subjOpen = true
    var wrap = subjSel.closest ? subjSel.closest('.cv-subj-sel') : subjSel.parentNode
    if (wrap) wrap.classList.add('is-open')
    subjSel.setAttribute('aria-expanded', 'true')
    renderSubjMenu()
    var br = bar.getBoundingClientRect()
    var sr = (wrap || subjSel).getBoundingClientRect()
    var popW = Math.min(296, Math.max(200, window.innerWidth - 24))
    pop.style.width = Math.round(popW) + 'px'
    var left = sr.left - br.left
    if (sr.left + popW > window.innerWidth - 12) left = br.width - popW
    pop.style.left = Math.round(Math.max(0, left)) + 'px'
    pop.style.top = Math.round(sr.bottom - br.top + 6) + 'px'
    pop.style.right = 'auto'
    pop.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      var items = $$('.cv-subj-item', pop)
      if (!items.length) return
      e.preventDefault()
      var i = items.indexOf(document.activeElement)
      var next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i <= 0 ? items.length - 1 : i - 1)
      try { items[next].focus() } catch (err) { /* ignore */ }
    })
    state.onSubjDocClick = onSubjDocClick
    state.onSubjDocKey = onSubjDocKey
    document.addEventListener('click', onSubjDocClick, true)
    document.addEventListener('keydown', onSubjDocKey, true)
    var active = $('.cv-subj-item.on', pop) || $('.cv-subj-item', pop)
    if (active) { try { active.focus() } catch (e) { /* ignore */ } }
  }
  function selectScope(v) {
    state.scope = v || '全部'
    syncSubjUI()
    closeSubjPop(true)
    renderCards()
    toast('学科：' + scopeLabel(state.scope))
  }

  /* ---------- 画布缩略图：按 note_list.shape 真实结构画（文本逐个转义） ---------- */
  function shapeSvg(shape) {
    if (!shape || typeof shape !== 'object') {
      return '<svg class="cv-map" viewBox="0 0 360 156" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
        '<rect x="120" y="64" width="120" height="28" rx="8" fill="var(--surface)" stroke="var(--line-ink)" stroke-width="1" stroke-dasharray="3 3"/>' +
        '<text x="180" y="82" text-anchor="middle" font-size="10" font-weight="700" fill="var(--ink-3)">无缩略图数据</text></svg>'
    }
    var nodes = []
    var edges = ''
    function boxWidth(t) { return Math.max(58, Math.min(120, 28 + String(t || '').length * 12)) }
    var rootText = String(shape.t || '画布')
    var rw = boxWidth(rootText)
    nodes.push({ x: 10, y: 65, w: rw, h: 26, t: rootText, fill: 'var(--line-ink)', color: 'var(--accent-ink)' })
    var rootRight = 10 + rw
    var kids = Array.isArray(shape.c) ? shape.c.slice(0, 8) : []
    if (!kids.length) nodes[0].x = (360 - rw) / 2
    var n1 = kids.length || 1
    var gap1 = 140 / Math.max(1, n1)
    kids.forEach(function (k, i) {
      var t = String((k && k.t) || '节点')
      var w = boxWidth(t)
      var y = 8 + gap1 * i + Math.max(0, (gap1 - 24) / 2)
      var b = { x: 118, y: y, w: w, h: 24, t: t, fill: 'var(--surface)', color: 'var(--ink)' }
      nodes.push(b)
      var x1 = rootRight, y1 = 78, x2 = b.x, y2 = b.y + 12
      edges += '<path d="M' + x1 + ' ' + y1 + ' C' + (x1 + 22) + ' ' + y1 + ' ' + (x2 - 22) + ' ' + y2 + ' ' + x2 + ' ' + y2 + '" fill="none" stroke="var(--line-ink)" stroke-width="1.1" opacity=".42"/>'
      var gkids = Array.isArray(k && k.c) ? k.c.slice(0, 5) : []
      var gn = gkids.length
      var gtop = 4 + Math.max(0, y - (gn * 20) / 2)
      gkids.forEach(function (g, j) {
        var gt = String((g && g.t) || '节点')
        var gw = Math.min(boxWidth(gt), 112)
        var gy = Math.max(4, Math.min(156 - 20, gtop + j * 20))
        var gb = { x: 236, y: gy, w: gw, h: 18, t: gt, fill: 'var(--surface)', color: 'var(--ink-2)' }
        nodes.push(gb)
        var px1 = b.x + b.w, py1 = b.y + 12, px2 = gb.x, py2 = gb.y + 9
        edges += '<path d="M' + px1 + ' ' + py1 + ' C' + (px1 + 18) + ' ' + py1 + ' ' + (px2 - 18) + ' ' + py2 + ' ' + px2 + ' ' + py2 + '" fill="none" stroke="var(--line-ink)" stroke-width="1" opacity=".34"/>'
      })
    })
    var out = '<svg class="cv-map" viewBox="0 0 360 156" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + edges
    nodes.forEach(function (b) {
      var fs = String(b.t).length > 7 ? 8 : 9.2
      var label = String(b.t).length > 10 ? String(b.t).slice(0, 10) + '…' : String(b.t)
      var stroke = b.fill === 'var(--surface)' ? ' stroke="var(--line-ink)" stroke-width="1"' : ''
      out += '<rect x="' + b.x.toFixed(1) + '" y="' + b.y.toFixed(1) + '" width="' + b.w.toFixed(1) + '" height="' + b.h + '" rx="6" fill="' + b.fill + '"' + stroke + '/>'
      out += '<text x="' + (b.x + b.w / 2).toFixed(1) + '" y="' + (b.y + b.h / 2 + fs / 3).toFixed(1) + '" text-anchor="middle" font-size="' + fs + '" font-weight="700" fill="' + b.color + '">' + esc(label) + '</text>'
    })
    out += '</svg>'
    return out
  }

  /* ---------- 画布卡 ---------- */
  function buildCard(map, isRecent) {
    var card = mk('article', 'cv-card' + (isRecent ? ' is-recent' : ''))
    card.setAttribute('data-map-id', String(map.id || ''))
    card.setAttribute('data-les', mapLessonLabel(map) || '未关联讲次')
    card.setAttribute('data-subject', mapSubject(map))
    var open = mk('a', 'cv-open')
    open.href = 'canvasedit.html'
    open.setAttribute('aria-label', '打开画布：' + (map.title || '未命名画布'))
    card.appendChild(open)

    var thumb = mk('div', 'cv-thumb')
    thumb.setAttribute('aria-hidden', 'true')
    thumb.innerHTML = shapeSvg(map.shape) // 内部文本已逐个 esc()
    card.appendChild(thumb)

    var body = mk('div', 'cv-body')
    var trow = mk('div', 'cv-trow')
    trow.appendChild(mk('h3', 'cv-title', map.title || '未命名画布'))
    var del = mk('button', 'cv-del')
    del.type = 'button'
    del.setAttribute('aria-label', '删除画布：' + (map.title || '未命名画布'))
    del.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/></svg>'
    trow.appendChild(del)
    body.appendChild(trow)

    var meta = mk('div', 'cv-meta')
    meta.appendChild(mk('span', 'cv-meta-n', nodesText(map)))
    meta.appendChild(mk('i', '', '·'))
    meta.appendChild(mk('span', 'cv-meta-t', timeAgo(map) || '—'))
    body.appendChild(meta)

    var tags = mk('div', 'cv-tags')
    tags.appendChild(mk('span', 'cv-tag cv-tag-src', mapSrcLabel(map)))
    var lesN = mapLessonIds(map).length
    tags.appendChild(mk('span', 'cv-tag cv-tag-les', lesN ? ('挂 ' + lesN + ' 讲') : '未挂讲次'))
    var recent = mk('span', 'cv-tag cv-tag-recent')
    var rd = mk('i'); rd.setAttribute('aria-hidden', 'true'); recent.appendChild(rd)
    recent.appendChild(document.createTextNode('最近编辑'))
    if (!isRecent) recent.hidden = true
    tags.appendChild(recent)
    var go = mk('span')
    go.innerHTML = '<svg class="ico cv-go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
    tags.appendChild(go.firstElementChild)
    body.appendChild(tags)
    card.appendChild(body)
    return card
  }

  function cardMatches(map, q) {
    var scope = state.scope && state.scope !== '全部' ? state.scope : ''
    if (scope && mapSubject(map) !== scope) return false
    if (!q) return true
    var hay = [map.title, mapLessonLabel(map), map.lesson_id, mapSrcLabel(map), mapSubject(map)].join(' ').toLowerCase()
    return q.toLowerCase().split(/\s+/).filter(Boolean).every(function (tok) { return hay.indexOf(tok) >= 0 })
  }

  function renderCards() {
    if (!cardsBox) return
    clear(cardsBox)
    var maps = state.maps.slice()
    maps.sort(function (a, b) { return String(b.updated_ts || '').localeCompare(String(a.updated_ts || '')) })
    var recentId = maps.length ? maps[0].id : ''
    var shown = 0
    maps.forEach(function (map) {
      if (!cardMatches(map, state.query)) return
      var card = buildCard(map, map.id === recentId)
      card.style.setProperty('--mv-i', String(Math.min(shown, 12)))
      cardsBox.appendChild(card)
      shown++
    })
    if (!shown) {
      // 空态保留 .cv-card 占位（COVER 选择器依赖），同时如实说明原因
      var empty = mk('div', 'cv-empty cv-card')
      empty.setAttribute('data-v16-empty-card', '1')
      empty.style.gridColumn = '1 / -1'
      var isFiltered = !!state.query || (state.scope && state.scope !== '全部')
      if (!state.maps.length && !isFiltered) {
        empty.appendChild(mk('b', 'cv-empty-t', '还没有画布'))
        empty.appendChild(mk('p', 'cv-empty-s', '点「新建画布」选一个模板，会真实保存到本机画布库。'))
        var acts = mk('div', 'cv-empty-acts')
        var b1 = mk('button', 'btn btn-primary', '新建画布'); b1.type = 'button'
        b1.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openTplPop($('.cv-new') || b1) })
        var b2 = mk('button', 'btn btn-sec', '去课堂'); b2.type = 'button'
        b2.addEventListener('click', function (e) { e.preventDefault(); V.go('classroom.html') })
        acts.appendChild(b1); acts.appendChild(b2)
        empty.appendChild(acts)
      } else {
        empty.appendChild(mk('b', 'cv-empty-t', '没有匹配的画布'))
        empty.appendChild(mk('p', 'cv-empty-s', '当前筛选下没有画布。'))
        var acts2 = mk('div', 'cv-empty-acts')
        var b3 = mk('button', 'btn btn-sec', '清除筛选'); b3.type = 'button'
        b3.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); clearFilters() })
        acts2.appendChild(b3)
        empty.appendChild(acts2)
      }
      cardsBox.appendChild(empty)
    }
    updateCounts(shown)
  }

  function updateCounts(shownCanvas) {
    var filtering = !!state.query || (state.scope && state.scope !== '全部')
    var nShown = typeof shownCanvas === 'number' ? shownCanvas : state.maps.filter(function (m) { return cardMatches(m, state.query) }).length
    var subjN = $('.cv-subj-n')
    if (subjN) subjN.textContent = (filtering ? nShown + ' / ' + state.maps.length : state.maps.length) + ' 张画布'
    var lesN = $('.cv-les-n')
    if (lesN) lesN.textContent = (filtering ? nShown + ' / ' + state.maps.length : state.maps.length) + ' 张'
    var tabs = $$('.cv-tab b')
    if (tabs[0]) tabs[0].textContent = String(state.maps.length)
    if (tabs[1]) tabs[1].textContent = String(state.shotTotal)
    var phC = $('[data-cv-ph-canvas]'); if (phC) phC.textContent = String(state.maps.length)
    var phG = $('[data-cv-ph-gal]'); if (phG) phG.textContent = String(state.shotTotal)

    var subjEl = $('.cv-subj-name')
    if (subjEl) {
      var subjText = ''
      if (state.scope && state.scope !== '全部') subjText = state.scope
      else if (state.maps.length) {
        var names = []
        state.maps.forEach(function (m) { var n = mapSubject(m); if (n && n !== '未分科' && names.indexOf(n) < 0) names.push(n) })
        subjText = names.length === 1 ? names[0] : '全部学科'
      } else subjText = state.ws ? state.ws.name : '全部学科'
      subjEl.textContent = subjText
      subjEl.title = subjText
    }
    var tagsBox = $('.cv-subj-tags')
    if (tagsBox) {
      clear(tagsBox)
      var ws = state.ws
      if (ws && ws.name) tagsBox.appendChild(mk('span', 'cv-subj-tag', ws.name))
      var scopeName = state.scope && state.scope !== '全部' ? state.scope : ''
      var sub = null
      if (scopeName) baseSubjects().forEach(function (s) { if ((s.name || s.id) === scopeName) sub = s })
      else if (state.maps.length) {
        var sid = mapSubjectId(state.maps[0])
        baseSubjects().forEach(function (s) { if (String(s.id) === sid) sub = s })
      }
      if (sub && sub.lessons_total != null) tagsBox.appendChild(mk('span', 'cv-subj-tag', sub.lessons_total + ' 讲'))
      if (!tagsBox.firstChild) tagsBox.style.display = 'none'
      else tagsBox.style.display = ''
    }
    var lesT = $('.cv-les-t')
    if (lesT) {
      var info = state.lessonInfo || {}
      var les = info.lesson
      lesT.textContent = les ? ((les.n ? '第 ' + les.n + ' 讲 · ' : '') + (les.title || les.id || '')) : '全部画布'
    }
    var lesGo = $('.cv-les-go')
    if (lesGo) {
      var info2 = state.lessonInfo || {}
      var pos = info2.pos_sec != null ? clockShort(info2.pos_sec) : ''
      var gs = $('span', lesGo)
      if (gs) gs.textContent = pos ? ('课堂 ' + pos) : '去课堂'
    }
    var meta = $('.ph-meta')
    if (meta) {
      clear(meta)
      var wsName = state.ws ? state.ws.name : ''
      meta.appendChild(document.createTextNode(todayLabel() + (wsName ? ' · ' + wsName : '') + ' · '))
      var s1 = mk('span', '', String(state.maps.length)); s1.setAttribute('data-cv-ph-canvas', ''); meta.appendChild(s1)
      meta.appendChild(document.createTextNode(' 张画布 · 图库 '))
      var s2 = mk('span', '', String(state.shotTotal)); s2.setAttribute('data-cv-ph-gal', ''); meta.appendChild(s2)
      meta.appendChild(document.createTextNode(' 张'))
    }
  }

  function clearFilters() {
    state.query = ''
    state.scope = '全部'
    if (searchInput) searchInput.value = ''
    if (searchClear) searchClear.hidden = true
    syncSubjUI()
    closeSubjPop(false)
    renderCards()
    if (searchInput) searchInput.focus()
    toast('已清除筛选')
  }

  /* ---------- 图库墙 ---------- */
  function shotMatches(shot) {
    if (state.galOrigin && String(shot.origin || '') !== state.galOrigin) return false
    var q = state.galQuery.toLowerCase()
    if (!q) return true
    var hay = [shot.title, shot.lesson_title, shot.lesson_id, ORIGIN_CN[shot.origin] || shot.origin, shot.age, shot.ts, (shot.tags || []).join(' ')].join(' ').toLowerCase()
    return q.split(/\s+/).filter(Boolean).every(function (t) { return hay.indexOf(t) >= 0 })
  }

  function renderGallery() {
    if (!wall) return
    clear(wall)
    var limit = 60
    var matched = state.shots.filter(shotMatches)
    matched.slice(0, limit).forEach(function (shot, gidx) {
      var card = mk('article', 'cv-gcard')
      card.style.setProperty('--mv-i', String(Math.min(gidx, 12)))
      card.setAttribute('data-shot-id', String(shot.id || ''))
      var open = mk('a', 'cv-gopen')
      open.href = 'shots.html'
      open.setAttribute('aria-label', '打开图库图片：' + (shot.title || '未命名'))
      card.appendChild(open)
      var thumb = mk('div', 'cv-gthumb cv-gt-dark')
      thumb.setAttribute('aria-hidden', 'true')
      var img = mk('img', 'cv-gimg')
      img.alt = ''
      img.loading = 'lazy'
      img.src = thumbUrl(shot)
      img.addEventListener('error', function () {
        if (img.getAttribute('data-fallback') === '1') return
        img.setAttribute('data-fallback', '1')
        img.src = fullUrl(shot)
      })
      thumb.appendChild(img)
      var tm = clockShort(shot.pos_sec) || (ORIGIN_CN[shot.origin] || '图')
      thumb.appendChild(mk('span', 'cv-gtime', tm))
      card.appendChild(thumb)
      var del = mk('button', 'cv-gdel')
      del.type = 'button'
      del.setAttribute('aria-label', '删除图库图片：' + (shot.title || '未命名'))
      del.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/></svg>'
      card.appendChild(del)
      card.appendChild(mk('div', 'cv-gt-title', shot.title || '未命名截图'))
      card.appendChild(mk('div', 'cv-gm', (ORIGIN_CN[shot.origin] || '截图') + ' · ' + (shot.age || (shot.ts ? String(shot.ts).slice(5, 10) : ''))))
      wall.appendChild(card)
    })
    var filtering = !!state.galQuery || !!state.galOrigin
    var galN = $('.cv-gal-n')
    if (galN) galN.textContent = (filtering ? matched.length : state.shotTotal) + ' 张'
    var tabs = $$('.cv-tab b')
    if (tabs[1]) tabs[1].textContent = String(state.shotTotal)
    if (matched.length > limit) {
      var more = mk('div', 'cv-empty cv-empty-gal', '共 ' + matched.length + ' 张 · 显示前 ' + limit + ' 张')
      wall.appendChild(more)
    } else if (!matched.length) {
      var onChip = chips.filter(function (c) { return c.classList.contains('on') })[0]
      var empty = mk('div', 'cv-empty cv-empty-gal')
      empty.textContent = (!state.shots.length && !filtering) ? '还没有截图（图库里目前没有任何图片）'
        : (state.galQuery ? '没有匹配「' + state.galQuery + '」的图库图片' : '「' + (onChip ? textOf(onChip) : '') + '」来源暂无图片')
      wall.appendChild(empty)
    }
  }

  function renderAll() {
    renderCards()
    renderGallery()
  }

  /* ---------- 真实写操作 ---------- */
  function armClick(btn, key, hint, fn) {
    if (!btn) return
    if (btn.dataset.armed === '1') {
      btn.dataset.armed = ''
      btn.classList.remove('is-armed')
      window.clearTimeout(state.armTimers[key])
      fn()
      return
    }
    btn.dataset.armed = '1'
    btn.classList.add('is-armed')
    toast(hint || '再点一次确认')
    window.clearTimeout(state.armTimers[key])
    state.armTimers[key] = window.setTimeout(function () {
      if (!btn.isConnected) return
      btn.dataset.armed = ''
      btn.classList.remove('is-armed')
    }, 2600)
  }

  function deleteCanvas(mapId, btn) {
    if (state.busy) return
    var map = null
    state.maps.forEach(function (m) { if (String(m.id) === String(mapId)) map = m })
    if (!map) return
    state.busy = true
    if (btn) btn.disabled = true
    V.api.tool('note_del', { map_id: map.id }, { write: true, confirm: true, timeoutMs: 15000 }).then(function (res) {
      state.busy = false
      if (btn) btn.disabled = false
      if (state.disposed) return
      if (!res.ok || !res.data) {
        toast('删除画布失败：' + errText(res.error))
        return
      }
      toast(res.data.say || ('已删除画布：' + (map.title || '')))
      state.loaded = true
      loadAll()
    }).catch(function (e) {
      state.busy = false
      if (btn) btn.disabled = false
      console.warn('[v16data] note_del', e)
      toast('删除画布失败：' + String((e && e.message) || e || ''))
    })
  }

  function deleteShot(shotId, btn) {
    if (state.busy) return
    var shot = null
    state.shots.forEach(function (s) { if (String(s.id) === String(shotId)) shot = s })
    if (!shot) return
    state.busy = true
    if (btn) btn.disabled = true
    V.api.tool('shot_del', { id: shot.id }, { write: true, timeoutMs: 15000 }).then(function (res) {
      state.busy = false
      if (btn) btn.disabled = false
      if (state.disposed) return
      if (!res.ok || !res.data) { toast('删除图片失败：' + errText(res.error)); return }
      toast(res.data.say || '已从库里删掉这条截图记录')
      state.loaded = true
      loadAll()
    }).catch(function (e) {
      state.busy = false
      if (btn) btn.disabled = false
      console.warn('[v16data] shot_del', e)
      toast('删除图片失败：' + String((e && e.message) || e || ''))
    })
  }

  /* ---------- 新建画布（真实 note_save + 模板树） ---------- */
  var TEMPLATES = [
    { id: 'blank', name: '空白导图', hint: '从零开始，自由排布节点',
      ico: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>' },
    { id: 'note', name: '课堂笔记', hint: '按讲次分栏，记要点与例题',
      ico: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h9l3 3v13H6z"/><path d="M15 4v3h3"/><path d="M9 12h6M9 16h5"/></svg>' },
    { id: 'wrong', name: '错题整理', hint: '错因 → 订正 → 同类题',
      ico: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4v16"/><path d="M6 5h12l-2.5 4L18 13H6"/></svg>' },
    { id: 'review', name: '复习提纲', hint: '按考点列提纲，考前速览',
      ico: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 7h11M8 12h11M8 17h8"/><circle cx="4.5" cy="7" r=".9"/><circle cx="4.5" cy="12" r=".9"/><circle cx="4.5" cy="17" r=".9"/></svg>' }
  ]
  function nid() { return 'n-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) }
  function templateTree(tpl, rootTitle) {
    var root = { id: nid(), text: rootTitle, children: [] }
    if (tpl.id === 'note') root.children = [{ id: nid(), text: '要点', children: [] }, { id: nid(), text: '例题', children: [] }, { id: nid(), text: '疑问', children: [] }]
    else if (tpl.id === 'wrong') root.children = [{ id: nid(), text: '错因', children: [] }, { id: nid(), text: '订正', children: [] }, { id: nid(), text: '同类题', children: [] }]
    else if (tpl.id === 'review') root.children = [{ id: nid(), text: '考点一', children: [] }, { id: nid(), text: '考点二', children: [] }, { id: nid(), text: '考前速览', children: [] }]
    return root
  }
  function createFromTemplate(tpl) {
    if (state.busy) return
    var info = state.lessonInfo || {}
    var les = info.lesson
    var lessonId = (les && les.id) ? String(les.id) : 'free'
    var lesTitle = les ? (les.title || les.id || '') : ''
    var title = tpl.name + (lesTitle ? ' · ' + lesTitle : '')
    var srcId = 'new-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
    var tree = templateTree(tpl, lesTitle || tpl.name)
    state.busy = true
    toast('正在新建画布：' + tpl.name + '…')
    V.api.tool('note_save', {
      lesson_id: lessonId, src: 'local', src_id: srcId, title: title, tree: tree
    }, { write: true, timeoutMs: 20000 }).then(function (res) {
      state.busy = false
      if (state.disposed) return
      if (!res.ok || !res.data || !res.data.map) {
        toast('新建画布失败：' + errText(res.error))
        return
      }
      var map = res.data.map
      toast(res.data.say || ('画布已保存：' + title))
      V.go('canvasedit.html', { map_id: map.id })
    }).catch(function (e) {
      state.busy = false
      if (state.disposed) return
      console.warn('[v16data] note_save', e)
      toast('新建画布失败：' + String((e && e.message) || e || ''))
    })
  }

  /* ---------- 模板浮层 ---------- */
  function closePop(restoreFocus) {
    if (state.pop && state.pop.parentNode) state.pop.parentNode.removeChild(state.pop)
    var anchor = state.popAnchor
    state.pop = null
    state.popAnchor = null
    if (anchor) {
      anchor.classList.remove('v16-open')
      anchor.setAttribute('aria-expanded', 'false')
      if (restoreFocus && anchor.focus) { try { anchor.focus() } catch (e) { /* ignore */ } }
    }
    if (state.onDocClick) { document.removeEventListener('click', state.onDocClick, true); state.onDocClick = null }
    if (state.onDocKey) { document.removeEventListener('keydown', state.onDocKey, true); state.onDocKey = null }
  }
  function openTplPop(anchor) {
    if (!bar || !anchor) return
    closeSubjPop(false)
    var same = !!state.pop && state.popAnchor === anchor
    closePop(false)
    if (same) return
    var pop = mk('div', 'v16-pop cv-tpl-pop')
    pop.setAttribute('role', 'menu')
    pop.setAttribute('aria-label', '选择画布模板')
    pop.innerHTML =
      '<div class="cv-tpl-h"><span>新建画布 · 选个模板</span><span class="cv-tpl-hint">真实保存</span></div>' +
      TEMPLATES.map(function (t) {
        return '<button type="button" class="v16-pop-item cv-tpl-item" role="menuitem" data-tpl="' + t.id + '">' +
          '<span class="cv-tpl-ico" aria-hidden="true">' + t.ico + '</span>' +
          '<span class="cv-tpl-tx"><b>' + esc(t.name) + '</b><em>' + esc(t.hint) + '</em></span>' +
          '<svg class="ico cv-tpl-go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>' +
          '</button>'
      }).join('')
    bar.appendChild(pop)
    var br = bar.getBoundingClientRect()
    var ar = anchor.getBoundingClientRect()
    var popW = Math.min(264, Math.max(200, br.width - 8))
    var right = Math.max(0, br.right - ar.right)
    right = Math.min(right, Math.max(0, br.width - popW - 4))
    pop.style.width = Math.round(popW) + 'px'
    pop.style.right = Math.round(right) + 'px'
    pop.style.top = Math.round(ar.bottom - br.top + 6) + 'px'
    state.pop = pop
    state.popAnchor = anchor
    anchor.classList.add('v16-open')
    anchor.setAttribute('aria-expanded', 'true')
    pop.addEventListener('click', function (e) {
      var item = e.target && e.target.closest ? e.target.closest('.cv-tpl-item') : null
      if (!item) return
      var id = item.getAttribute('data-tpl')
      var tpl = null
      TEMPLATES.forEach(function (t) { if (t.id === id) tpl = t })
      closePop(false)
      if (tpl) createFromTemplate(tpl)
    })
    state.onDocClick = function (e) {
      if (!state.pop) return
      if (state.pop.contains(e.target)) return
      if (e.target && e.target.closest && e.target.closest('[data-cv-tpl]')) return
      closePop(false)
    }
    state.onDocKey = function (e) {
      if (!state.pop) return
      if (e.key === 'Escape') { e.preventDefault(); closePop(true) }
      else if (e.key === 'Tab') closePop(false)
    }
    document.addEventListener('click', state.onDocClick, true)
    document.addEventListener('keydown', state.onDocKey, true)
    var first = $('.cv-tpl-item', pop)
    if (first) { try { first.focus() } catch (e) { /* ignore */ } }
  }

  /* ---------- 图库灯箱 ---------- */
  function closeLb() {
    if (state.lightbox && state.lightbox.parentNode) state.lightbox.parentNode.removeChild(state.lightbox)
    state.lightbox = null
    document.removeEventListener('keydown', onLbKey)
  }
  function onLbKey(e) {
    if (!state.lightbox) return
    if (!state.lightbox.isConnected) { closeLb(); return }
    if (e.key === 'Escape') { e.preventDefault(); closeLb() }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); showLb(state.lbIdx - 1) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); showLb(state.lbIdx + 1) }
  }
  function showLb(i) {
    if (!state.lbList.length) return
    state.lbIdx = (i + state.lbList.length) % state.lbList.length
    var shot = state.lbList[state.lbIdx]
    if (!shot) return
    var stage = document.getElementById('stage') || layer
    if (!state.lightbox || !state.lightbox.isConnected) {
      var lb = mk('div', 'cv-lightbox')
      lb.setAttribute('role', 'dialog')
      lb.setAttribute('aria-modal', 'true')
      lb.setAttribute('aria-label', '图库预览')
      stage.appendChild(lb)
      state.lightbox = lb
      document.addEventListener('keydown', onLbKey)
      lb.addEventListener('click', function (e) {
        if (e.target === lb) { closeLb(); return }
        var cur = state.lbList[state.lbIdx]
        var btn = e.target && e.target.closest ? e.target.closest('.cv-lb-close') : null
        if (btn) { closeLb(); return }
        var prev = e.target && e.target.closest ? e.target.closest('.cv-lb-prev') : null
        if (prev) { showLb(state.lbIdx - 1); return }
        var next = e.target && e.target.closest ? e.target.closest('.cv-lb-next') : null
        if (next) { showLb(state.lbIdx + 1); return }
        var jump = e.target && e.target.closest ? e.target.closest('.cv-lb-jump') : null
        if (jump) { e.preventDefault(); jumpFromLb(cur); return }
        var toShots = e.target && e.target.closest ? e.target.closest('.cv-lb-to-shots') : null
        if (toShots) { e.preventDefault(); closeLb(); V.go('shots.html') }
      })
    }
    var box = state.lightbox
    clear(box)
    var card = mk('div', 'cv-lb-card')
    var stg = mk('div', 'cv-lb-stage')
    var art = mk('div', 'cv-lb-art')
    var img = mk('img', 'cv-lb-img')
    img.alt = shot.title || '图库图片'
    img.src = fullUrl(shot)
    img.addEventListener('error', function () {
      if (img.getAttribute('data-fallback') === '1') return
      img.setAttribute('data-fallback', '1')
      img.src = thumbUrl(shot)
    })
    art.appendChild(img)
    stg.appendChild(art)
    card.appendChild(stg)
    var barEl = mk('div', 'cv-lb-bar')
    var meta = mk('div', 'cv-lb-meta')
    meta.appendChild(mk('b', '', shot.title || '未命名截图'))
    var tm = clockShort(shot.pos_sec)
    meta.appendChild(mk('span', '', [ORIGIN_CN[shot.origin] || '截图', shot.lesson_title || shot.lesson_id, tm, (state.lbIdx + 1) + ' / ' + state.lbList.length].filter(Boolean).join(' · ')))
    barEl.appendChild(meta)
    var acts = mk('div', 'cv-lb-acts')
    var prevB = mk('button', 'cv-lb-nav cv-lb-prev'); prevB.type = 'button'; prevB.setAttribute('aria-label', '上一张')
    prevB.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>'
    acts.appendChild(prevB)
    var nextB = mk('button', 'cv-lb-nav cv-lb-next'); nextB.type = 'button'; nextB.setAttribute('aria-label', '下一张')
    nextB.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg>'
    acts.appendChild(nextB)
    var canJump = !!(shot.lesson_id && shot.pos_sec !== null && shot.pos_sec !== undefined && shot.pos_sec !== '')
    var jumpA = mk('a', 'btn btn-primary cv-lb-jump' + (canJump ? '' : ' is-disabled'))
    jumpA.href = 'classroom.html'
    jumpA.setAttribute('aria-disabled', canJump ? 'false' : 'true')
    jumpA.textContent = canJump ? ('跳到课堂这一帧 ' + (tm || '')) : '没有时间点，不能跳帧'
    acts.appendChild(jumpA)
    var toShots = mk('a', 'btn btn-sec cv-lb-to-shots')
    toShots.href = 'shots.html'
    toShots.textContent = '在截图库查看'
    acts.appendChild(toShots)
    var closeB = mk('button', 'cv-lb-close', '关闭')
    closeB.type = 'button'
    acts.appendChild(closeB)
    barEl.appendChild(acts)
    card.appendChild(barEl)
    box.appendChild(card)
  }
  function jumpFromLb(shot) {
    if (!shot) return
    var canJump = !!(shot.lesson_id && shot.pos_sec !== null && shot.pos_sec !== undefined && shot.pos_sec !== '')
    if (!canJump) { toast('这条记录没有讲次/时间点，无法跳回课堂这一帧'); return }
    var tm = clockShort(shot.pos_sec)
    try { if (tm) sessionStorage.setItem('v16_seek', tm) } catch (e) { /* ignore */ }
    var params = { lesson_id: shot.lesson_id, pos_sec: Math.round(Number(shot.pos_sec) || 0) }
    if (tm) params.t = tm
    closeLb()
    V.go('classroom.html', params)
  }

  /* ---------- 事件 ---------- */
  function onClick(e) {
    var t = e.target
    if (!t || !t.closest) return

    var open = t.closest('.cv-open')
    if (open) {
      var card = open.closest('.cv-card')
      if (!card) return
      var mapId = card.getAttribute('data-map-id')
      e.preventDefault()
      if (!card.classList.contains('is-sel')) {
        $$('.cv-card', cardsBox).forEach(function (c) { c.classList.remove('is-sel') })
        card.classList.add('is-sel')
        toast('已选中画布：' + textOf($('.cv-title', card)) + ' · 再点一次打开编辑')
      } else if (mapId) {
        V.go('canvasedit.html', { map_id: mapId })
      }
      return
    }

    var del = t.closest('.cv-del')
    if (del) {
      e.preventDefault(); e.stopPropagation()
      var card2 = del.closest('.cv-card')
      var id2 = card2 ? card2.getAttribute('data-map-id') : ''
      if (!id2) return
      armClick(del, 'del-' + id2, '再点一次确认删除画布（删了找不回）', function () { deleteCanvas(id2, del) })
      return
    }

    var gopen = t.closest('.cv-gopen')
    if (gopen) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
      e.preventDefault()
      var gcard = gopen.closest('.cv-gcard')
      var sid = gcard ? gcard.getAttribute('data-shot-id') : ''
      var list = state.shots.filter(shotMatches)
      var idx = -1
      for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(sid)) idx = i
      if (idx < 0) return
      state.lbList = list
      state.lbIdx = idx
      showLb(idx)
      return
    }

    var gdel = t.closest('.cv-gdel')
    if (gdel) {
      e.preventDefault(); e.stopPropagation()
      var gcard2 = gdel.closest('.cv-gcard')
      var sid2 = gcard2 ? gcard2.getAttribute('data-shot-id') : ''
      if (!sid2) return
      armClick(gdel, 'gdel-' + sid2, '再点一次确认删除这条截图记录（只删库，图还在盘上）', function () { deleteShot(sid2, gdel) })
      return
    }

    var chip = t.closest('.cv-chip')
    if (chip) {
      e.preventDefault()
      chips.forEach(function (c) {
        var on = c === chip
        c.classList.toggle('on', on)
        if (on) c.setAttribute('aria-current', 'page')
        else c.removeAttribute('aria-current')
      })
      var label = textOf(chip)
      state.galOrigin = CHIP_ORIGIN[label] !== undefined ? CHIP_ORIGIN[label] : ''
      renderGallery()
      toast('图库来源：' + label + ' · ' + state.shots.filter(shotMatches).length + ' 张')
    }
  }

  function onTplTrigger(e) {
    var tplBtn = e.target && e.target.closest ? e.target.closest('[data-cv-tpl]') : null
    if (!tplBtn) return
    e.preventDefault()
    e.stopPropagation()
    openTplPop(tplBtn)
  }
  if (bar) bar.addEventListener('click', onTplTrigger)
  var subjAdd = $('.cv-subj-add')
  if (subjAdd) subjAdd.addEventListener('click', onTplTrigger)
  if (cardsBox) cardsBox.addEventListener('click', onClick)
  if (gallery) gallery.addEventListener('click', onClick)

  if (searchInput) {
    searchInput.addEventListener('input', function () {
      state.query = (searchInput.value || '').trim()
      if (searchClear) searchClear.hidden = !searchInput.value
      renderCards()
    })
    searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && searchInput.value) {
        e.preventDefault()
        searchInput.value = ''
        state.query = ''
        if (searchClear) searchClear.hidden = true
        renderCards()
      }
    })
  }
  if (searchClear) {
    searchClear.addEventListener('click', function () {
      if (searchInput) { searchInput.value = ''; searchInput.focus() }
      state.query = ''
      searchClear.hidden = true
      renderCards()
    })
  }
  if (subjSel) {
    subjSel.addEventListener('click', function (e) {
      e.preventDefault()
      e.stopPropagation()
      if (state.subjOpen) closeSubjPop(true)
      else openSubjPop()
    })
    subjSel.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' && !state.subjOpen) {
        e.preventDefault()
        openSubjPop()
      }
    })
  }
  if (galSearch) {
    galSearch.addEventListener('input', function () {
      state.galQuery = (galSearch.value || '').trim()
      renderGallery()
    })
    galSearch.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && galSearch.value) {
        e.preventDefault()
        galSearch.value = ''
        state.galQuery = ''
        renderGallery()
      }
    })
  }
  chips.forEach(function (c) { c.addEventListener('click', function (e) { e.preventDefault() }) })

  function cleanup() {
    state.disposed = true
    closePop(false)
    closeSubjPop(false)
    closeLb()
    Object.keys(state.armTimers).forEach(function (k) { window.clearTimeout(state.armTimers[k]) })
    if (state.ctrl) { try { state.ctrl.abort() } catch (e) { /* ignore */ } }
    window.clearTimeout(localToastTimer)
  }
  layer.addEventListener('v16:dispose', cleanup)
  var offWs = null
  try {
    offWs = V.events.on('ws-changed', function () {
      if (state.disposed || layer.__v16BridgeStarted) return
      state.loaded = false
      state.lessonInfo = null
      bootstrap()
    })
  } catch (e) { /* ignore */ }
  layer.addEventListener('v16:dispose', function () { if (offWs) { try { offWs() } catch (e) { /* ignore */ } } })

  /* 首帧清掉演示数据 */
  paintLoading()
  var meta0 = $('.ph-meta'); if (meta0) meta0.textContent = '正在读取画布库…'
  $$('.cv-tab b').forEach(function (b) { b.textContent = '…' })
  var subjN0 = $('.cv-subj-n'); if (subjN0) subjN0.textContent = '… 张画布'
  var lesN0 = $('.cv-les-n'); if (lesN0) lesN0.textContent = '… 张'
  var lesT0 = $('.cv-les-t'); if (lesT0) lesT0.textContent = '正在读取当前讲…'
  var subjName0 = $('.cv-subj-name'); if (subjName0) subjName0.textContent = '正在读取…'
  var subjTags0 = $('.cv-subj-tags'); if (subjTags0) clear(subjTags0)
  var galN0 = $('.cv-gal-n'); if (galN0) galN0.textContent = '… 张'
  if (/gallery/i.test(String(location.hash || ''))) {
    var tabs0 = $$('.cv-tab')
    if (tabs0[1]) tabs0[1].click()
  }

  function boot() {
    return V.ready.then(function () {
      if (state.disposed || String(window.__v16File || '').toLowerCase() !== F) return
      bootstrap()
    })
  }
  layer.__v16IntBoot = boot
  boot()
})()