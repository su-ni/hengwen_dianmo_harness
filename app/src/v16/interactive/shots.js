/* shots · 截图库：真实 shot_list/shot_del/shot_tag/shot_batch_del/shot_batch_tag + 真实缩略图/原图 + 灯箱 */
(function () {
  'use strict'
  var F = 'shots.html'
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
  function errText(e) {
    try { return V.ui && V.ui.errorText ? V.ui.errorText(e) : ((e && e.message) || '操作失败') }
    catch (x) { return (e && e.message) || '操作失败' }
  }
  function toast(msg) {
    try { if (V.ui && V.ui.toast) V.ui.toast(msg); else fallbackToast(msg) } catch (e) { /* ignore */ }
  }
  var localToast = null, localToastTimer = 0
  function fallbackToast(msg) {
    var stage = layer.querySelector('.stage') || layer
    if (!localToast || !localToast.isConnected) {
      localToast = mk('div', 'v16-toast')
      localToast.setAttribute('role', 'status')
      stage.appendChild(localToast)
    }
    localToast.textContent = msg
    localToast.classList.add('is-on')
    window.clearTimeout(localToastTimer)
    localToastTimer = window.setTimeout(function () { if (localToast) localToast.classList.remove('is-on') }, 1800)
  }
  function clock(sec) {
    if (sec === null || sec === undefined || sec === '') return ''
    var s = Number(sec)
    if (!isFinite(s) || s < 0) return ''
    s = Math.floor(s)
    var m = Math.floor(s / 60), r = s % 60
    return (m < 10 ? '0' + m : '' + m) + ':' + (r < 10 ? '0' + r : '' + r)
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
  function originLabel(o) {
    return { frame: '视频截帧', canvas: '画布导出', upload: '上传', note: '笔记里的图', file: '外部文件' }[String(o || '')] || '截图'
  }
  function originShort(o) {
    return { frame: '截帧', canvas: '画布', upload: '上传', note: '笔记图', file: '外部文件' }[String(o || '')] || '截图'
  }
  var ORIGIN_BY_LABEL = { '全部来源': '', '视频截帧': 'frame', '画布导出': 'canvas', '上传': 'upload', '笔记里的图': 'note' }

  /* 受信任的静态图标（不拼任何后端文本） */
  var CHECK_SVG = '<svg class="ico ico-12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
  var ZOOM_SVG = '<svg class="ico ico-14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2M8.5 11h5M11 8.5v5"/></svg>'
  var DEL_SVG = '<svg class="ico ico-14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5"/></svg>'
  var CLOSE_SVG = '<svg class="ico ico-16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  var PREV_SVG = '<svg class="ico ico-18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'
  var NEXT_SVG = '<svg class="ico ico-18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>'
  var PLAY_SVG = '<svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true"><path d="M1.5 1v12l9.5-6z" fill="currentColor"/></svg>'
  var GRID_SVG = '<svg class="ico ico-14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9" width="6" height="6" rx="1.5"/><rect x="15" y="4" width="6" height="6" rx="1.5"/><rect x="15" y="14" width="6" height="6" rx="1.5"/><path d="M9 12h3M12 12V7h3M12 12v5h3"/></svg>'
  function svgNode(str) {
    var wrap = document.createElement('span')
    wrap.innerHTML = str
    return wrap.firstElementChild
  }

  var grid = $('.sh-grid')
  var board = $('.sh-board')
  var main = $('.sh-main')
  var bar = $('.sh-bar')
  var countEl = $('.sh-count')
  var selCountB = $('.sh-selcount b')
  var multiBtn = $('.sh-multi')
  var tagInput = $('.sh-tagbox input')
  var searchInput = $('.sh-search input')
  var segs = $$('.sh-seg')
  var lb = $('.sh-lb')

  /* ---------- 状态 ---------- */
  var state = {
    disposed: false,
    seq: 0,
    ctrl: null,
    base: null,
    ws: null,
    shots: [],
    total: 0,
    tags: [],
    lessons: [],
    lessonInfo: null,
    sel: {},
    curId: '',
    multi: !multiBtn || multiBtn.getAttribute('aria-pressed') !== 'false',
    query: '',
    origin: '',
    loaded: false,
    busy: false,
    filterTimer: 0,
    armTimers: {},
    guardShown: false
  }

  /* ---------- 工作区 / 错误态 ---------- */
  function statusHost() {
    var h = $('.sh-status', page)
    if (!h) {
      h = mk('div', 'sh-status')
      if (main && main.parentNode === page) page.insertBefore(h, main)
      else page.appendChild(h)
    }
    return h
  }
  function clearStatus() {
    $$('.sh-status .v16-empty', page).forEach(function (n) { n.remove() })
    var h = $('.sh-status', page)
    if (h) { clear(h); h.style.display = 'none' }
  }
  function setFatal(kind, err) {
    if (bar) bar.style.display = 'none'
    if (main) main.style.display = 'none'
    layer.dataset.v16Empty = '1'
    layer.dataset.v16Ready = kind === 'no_workspace' ? 'empty' : 'error'
    var host = statusHost()
    host.style.display = ''
    clear(host)
    if (kind === 'no_workspace') {
      var fake = { root: page, file: F, layer: layer }
      var wsNode = null
      try { wsNode = V.ui.workspaceEmpty(fake, '还没有工作区') } catch (e) { wsNode = null }
      if (wsNode) {
        clear(host)
        host.appendChild(wsNode)
      } else {
        host.appendChild(emptyBox('ws', '还没有工作区', '先新建一个工作区，再挂上科目开始学习。'))
      }
      return
    }
    host.appendChild(emptyBox('error', '截图库读取失败', errText(err), [{
      label: '重试', primary: true, onClick: function () { retryBase() }
    }]))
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
  function showMain() {
    clearStatus()
    if (bar) bar.style.display = ''
    if (main) main.style.display = ''
  }
  function retryBase() {
    V.invalidate('base')
    V.api.base({ force: true }).then(function () { bootstrap() })
  }

  /* ---------- 启动 / 守卫 ---------- */
  function bootstrap() {
    var base = V.getBase()
    var berr = V.baseError
    if (berr || !base) {
      setFatal('error', berr || { kind: 'business', message: '首屏数据为空' })
      return
    }
    var ws = V.ws && V.ws.current ? V.ws.current() : null
    if (!ws) {
      state.base = base; state.ws = null
      setFatal('no_workspace')
      return
    }
    state.base = base
    state.ws = ws
    showMain()
    loadList()
  }

  function paintLoading() {
    if (!grid) return
    clear(grid)
    var box = mk('div', 'sh-empty sh-loading')
    box.textContent = '正在读取截图…'
    grid.appendChild(box)
  }

  /* ---------- 读取 ---------- */
  function loadList() {
    var my = ++state.seq
    if (state.ctrl) { try { state.ctrl.abort() } catch (e) { /* ignore */ } }
    state.ctrl = new AbortController()
    var sig = state.ctrl.signal
    if (!state.loaded) paintLoading()
    delete layer.dataset.v16Ready
    delete layer.dataset.v16Empty

    var args = { limit: 200 }
    if (state.query) args.q = state.query
    if (state.origin) args.origin = state.origin
    var jobs = [
      V.api.tool('shot_list', args, { signal: sig, timeoutMs: 20000 }),
      state.lessonInfo ? Promise.resolve({ ok: true, data: state.lessonInfo }) :
        V.api.tool('get_current_lesson', {}, { signal: sig, timeoutMs: 10000 })
    ]
    Promise.all(jobs).then(function (out) {
      if (state.disposed || my !== state.seq) return
      var res = out[0], les = out[1]
      if (res && res.ok && res.data) state.lessonInfo = (les && les.ok && les.data) ? les.data : state.lessonInfo
      if (!res || !res.ok || !res.data) {
        state.loaded = true
        showGridError(res && res.error)
        layer.dataset.v16Ready = 'error'
        return
      }
      state.loaded = true
      var d = res.data
      state.shots = Array.isArray(d.shots) ? d.shots : []
      state.total = Number(d.total) || 0
      state.tags = Array.isArray(d.tags) ? d.tags : []
      state.lessons = Array.isArray(d.lessons) ? d.lessons : []
      // 清理已经不存在的选中项
      var alive = {}
      state.shots.forEach(function (s) { alive[s.id] = true })
      Object.keys(state.sel).forEach(function (id) { if (!alive[id]) delete state.sel[id] })
      if (!state.shots.some(function (s) { return s.id === state.curId })) {
        state.curId = state.shots.length ? state.shots[0].id : ''
      }
      renderAll()
      var empty = state.shots.length === 0 && !state.query && !state.origin
      layer.dataset.v16Ready = empty ? 'empty' : 'ok'
      if (empty) layer.dataset.v16Empty = '1'
    }).catch(function (e) {
      if (state.disposed || my !== state.seq) return
      console.warn('[v16data] shots list', e)
      state.loaded = true
      showGridError({ kind: 'business', message: String((e && e.message) || e || '读取失败') })
      layer.dataset.v16Ready = 'error'
    })
  }

  function showGridError(err) {
    if (!grid) return
    clear(grid)
    var box = emptyBox('error', '截图列表读取失败', errText(err), [{
      label: '重试', primary: true, onClick: function () { loadList() }
    }])
    box.classList.add('sh-empty')
    grid.appendChild(box)
    updatePreview()
    updateMeta()
  }

  /* ---------- 渲染 ---------- */
  function subjectName(id) {
    var subs = (state.base && Array.isArray(state.base.subjects)) ? state.base.subjects : []
    for (var i = 0; i < subs.length; i++) if (String(subs[i].id) === String(id)) return subs[i].name || String(id)
    return String(id || '')
  }
  function subjectIdOfLesson(lid) {
    var id = String(lid || '')
    var subs = (state.base && Array.isArray(state.base.subjects)) ? state.base.subjects : []
    for (var i = 0; i < subs.length; i++) {
      if (String(subs[i].id) && id.indexOf(String(subs[i].id) + '-') === 0) return String(subs[i].id)
    }
    return id.split('-')[0] || ''
  }
  function lessonTitle(shot) {
    return shot && (shot.lesson_title || shot.lesson_id) ? (shot.lesson_title || shot.lesson_id) : ''
  }
  function updateMeta() {
    var info = state.lessonInfo || {}
    var subj = info.subject ? (info.subject.name || '') : ''
    if (!subj) {
      var firstShot = state.shots[0]
      if (firstShot && firstShot.subject) subj = subjectName(firstShot.subject)
    }
    var lesTitle = info.lesson ? (info.lesson.title || '') : ''
    var pos = info.pos_sec != null ? clock(info.pos_sec) : ''
    var parts = []
    if (subj) parts.push(subj)
    if (lesTitle) parts.push((info.lesson && info.lesson.n ? '第 ' + info.lesson.n + ' 讲 · ' : '') + lesTitle)
    parts.push(state.total + ' 张')
    if (pos) parts.push('已看到 ' + pos)
    var metaEl = $('.ph-meta')
    if (metaEl) metaEl.textContent = parts.join(' · ')

    var subjEl = $('.sh-subj')
    if (subjEl) {
      clear(subjEl)
      var dot = mk('i', 'sh-dot-b')
      dot.setAttribute('aria-hidden', 'true')
      subjEl.appendChild(dot)
      subjEl.appendChild(document.createTextNode(subj || '全部学科'))
    }
    var lesEl = $('.sh-lesson')
    if (lesEl) {
      var sp = $('span', lesEl)
      if (sp) sp.textContent = lesTitle || (state.shots.length ? '全部截图' : '暂无截图')
      var b = $('b', lesEl)
      if (b) b.textContent = String(state.total)
    }
    var filtering = !!state.query || !!state.origin
    if (countEl) countEl.textContent = (filtering ? state.shots.length : state.total) + ' 张'
  }

  function cardVisibleText(shot) {
    return [shot.title, shot.lesson_title, shot.lesson_id, originLabel(shot.origin), (shot.tags || []).join(' '), shot.subject].join(' ')
  }

  function buildCard(shot) {
    var card = mk('article', 'sh-card')
    card.setAttribute('data-shot-id', String(shot.id || ''))
    if (state.sel[shot.id]) card.classList.add('is-sel')
    if (shot.id === state.curId) card.classList.add('is-cur')

    var pic = mk('a', 'sh-pic')
    pic.href = 'shots.html'
    pic.setAttribute('aria-label', '打开 ' + (shot.title || '截图'))
    var img = mk('img', 'sh-svg')
    img.alt = shot.title || '截图'
    img.loading = 'lazy'
    img.decoding = 'async'
    img.src = thumbUrl(shot)
    img.addEventListener('error', function () {
      if (img.getAttribute('data-fallback') === '1') return
      img.setAttribute('data-fallback', '1')
      img.src = fullUrl(shot)
    })
    pic.appendChild(img)
    var label = mk('span', 'sh-flabel', originShort(shot.origin))
    pic.appendChild(label)
    var tm = clockShort(shot.pos_sec)
    if (tm) pic.appendChild(mk('span', 'sh-time', tm))
    var chk = mk('span', 'sh-check')
    if (state.sel[shot.id]) chk.appendChild(svgNode(CHECK_SVG))
    pic.appendChild(chk)
    pic.addEventListener('click', function (e) {
      e.preventDefault()
      var wasCur = shot.id === state.curId
      setCurrent(shot.id)
      if (state.multi) {
        if (state.sel[shot.id]) delete state.sel[shot.id]
        else state.sel[shot.id] = true
        syncSel()
      } else if (wasCur) {
        openViewer(shot.id)
      }
    })
    pic.addEventListener('dblclick', function (e) { e.preventDefault(); openViewer(shot.id) })
    card.appendChild(pic)

    var trow = mk('div', 'sh-trow')
    var title = mk('a', 'sh-title', shot.title || '未命名截图')
    title.href = 'shots.html'
    title.title = shot.title || '未命名截图'
    title.addEventListener('click', function (e) { e.preventDefault(); setCurrent(shot.id) })
    trow.appendChild(title)
    var zoom = mk('button', 'sh-zoom')
    zoom.type = 'button'
    zoom.setAttribute('aria-label', '放大查看 ' + (shot.title || '截图'))
    zoom.appendChild(svgNode(ZOOM_SVG))
    zoom.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openViewer(shot.id) })
    trow.appendChild(zoom)
    var del = mk('button', 'sh-del')
    del.type = 'button'
    del.setAttribute('aria-label', '删除 ' + (shot.title || '截图'))
    del.appendChild(svgNode(DEL_SVG))
    del.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation()
      armClick(del, 'del-' + shot.id, '再点一次确认删除这条记录', function () { deleteOne(shot.id, del) })
    })
    trow.appendChild(del)
    card.appendChild(trow)

    var tagsBox = mk('div', 'sh-tags')
    var tags = Array.isArray(shot.tags) ? shot.tags : []
    if (tags.length) {
      tags.slice(0, 4).forEach(function (t) { tagsBox.appendChild(mk('span', '', t)) })
    } else {
      var none = mk('span', '', '未打标签')
      none.setAttribute('data-v16-empty', '1')
      none.style.color = 'var(--ink-3)'
      none.style.background = 'transparent'
      none.style.boxShadow = 'none'
      tagsBox.appendChild(none)
    }
    card.appendChild(tagsBox)

    var metaParts = []
    if (shot.subject) metaParts.push(subjectName(shot.subject))
    if (lessonTitle(shot)) metaParts.push(lessonTitle(shot))
    if (!metaParts.length) metaParts.push(originLabel(shot.origin))
    card.appendChild(mk('div', 'sh-meta', metaParts.join(' · ')))
    return card
  }

  function renderGrid() {
    if (!grid) return
    clear(grid)
    var filtering = !!state.query || !!state.origin
    var limit = 60
    var rows = state.shots.slice(0, limit)
    rows.forEach(function (shot, idx) {
      var card = buildCard(shot)
      card.style.setProperty('--mv-i', String(Math.min(idx, 12)))
      grid.appendChild(card)
    })
    if (state.shots.length > rows.length) {
      var note = mk('div', 'sh-more', '共 ' + state.shots.length + ' 条 · 显示前 ' + rows.length + ' 条')
      note.style.gridColumn = '1 / -1'
      note.style.textAlign = 'center'
      grid.appendChild(note)
    }
    if (!state.shots.length) {
      var empty = mk('div', 'sh-empty')
      if (filtering) empty.textContent = state.query
        ? '没有匹配「' + state.query + '」的截图'
        : '「' + (state.origin ? originLabel(state.origin) : '') + '」来源暂无截图'
      else empty.textContent = '还没有截图'
      grid.appendChild(empty)
    }
  }

  function currentShot() {
    for (var i = 0; i < state.shots.length; i++) if (state.shots[i].id === state.curId) return state.shots[i]
    return state.shots[0] || null
  }

  var lbImg = null
  function ensureLbImg() {
    if (lbImg && lbImg.isConnected) return lbImg
    var pic = $('.sh-lb-pic')
    if (!pic) return null
    lbImg = mk('img', 'sh-lb-img')
    lbImg.alt = '截图大图'
    lbImg.addEventListener('error', function () {
      if (lbImg.getAttribute('data-fallback') === '1') return
      var shot = currentShot()
      if (!shot) return
      lbImg.setAttribute('data-fallback', '1')
      lbImg.src = fullUrl(shot)
    })
    pic.insertBefore(lbImg, pic.firstChild)
    return lbImg
  }

  function updatePreview() {
    if (!lb) return
    var shot = currentShot()
    var titleEl = $('.sh-lb-title b')
    var chip = $('.sh-lb-chip')
    var txt = $('.sh-lb-txt')
    var plot = $('.sh-lb-plot')
    var tm = $('.sh-lb-time')
    var tagset = $('.sh-lb-tagset')
    var src = $('.sh-lb-src')
    var goA = $('.sh-lb-go')
    var noteA = $('.sh-lb-note')
    var saveBtn = $('.sh-lb-save')
    var delBtn = $('.sh-lb-del')
    var zoomBtn = $('.sh-lb-zoom')
    var img = ensureLbImg()

    if (noteA) noteA.style.display = 'none' // shots 表没有关联笔记字段（无后端）
    if (txt) txt.style.display = 'none'
    if (plot) plot.style.display = 'none'
    if (!shot) {
      if (titleEl) titleEl.textContent = '暂无截图'
      if (chip) chip.style.display = 'none'
      if (img) { img.removeAttribute('src'); img.style.display = 'none' }
      if (tm) tm.style.display = 'none'
      if (tagset) clear(tagset)
      if (src) src.textContent = ''
      if (goA) { goA.classList.add('is-disabled'); goA.setAttribute('aria-disabled', 'true'); var gs0 = $('span', goA); if (gs0) gs0.textContent = '跳到课堂这一帧' }
      if (saveBtn) saveBtn.disabled = true
      if (delBtn) delBtn.disabled = true
      if (zoomBtn) zoomBtn.disabled = true
      renderFilm()
      return
    }
    if (img) {
      img.style.display = ''
      img.removeAttribute('data-fallback')
      img.src = fullUrl(shot)
      img.alt = shot.title || '截图'
    }
    var t = clockShort(shot.pos_sec)
    if (titleEl) titleEl.textContent = [shot.lesson_title || shot.lesson_id, shot.title || '未命名截图', t].filter(Boolean).join(' · ')
    if (chip) {
      chip.style.display = ''
      clear(chip)
      var dot = mk('i'); dot.setAttribute('aria-hidden', 'true'); chip.appendChild(dot)
      chip.appendChild(document.createTextNode(originLabel(shot.origin)))
    }
    if (tm) { if (t) { tm.style.display = ''; tm.textContent = t } else tm.style.display = 'none' }
    if (tagset) {
      clear(tagset)
      var tg = Array.isArray(shot.tags) ? shot.tags : []
      if (tg.length) tg.forEach(function (x) { tagset.appendChild(mk('span', 'sh-lbtag', x)) })
      else tagset.appendChild(mk('span', 'sh-lbtag', '未打标签'))
    }
    if (src) src.textContent = originLabel(shot.origin) + (shot.ts ? ' · ' + String(shot.ts).slice(5, 16) : '')
    var canJump = !!(shot.lesson_id && shot.pos_sec !== null && shot.pos_sec !== undefined && shot.pos_sec !== '')
    if (goA) {
      goA.classList.toggle('is-disabled', !canJump)
      goA.setAttribute('aria-disabled', canJump ? 'false' : 'true')
      goA.setAttribute('title', canJump ? '' : '这条记录没有讲次/时间点，无法跳回课堂这一帧')
      var gs = $('span', goA)
      if (gs) gs.textContent = canJump ? ('跳到课堂 ' + (t || clockShort(shot.pos_sec))) : '跳到课堂这一帧'
    }
    if (saveBtn) saveBtn.disabled = !shot.file
    if (delBtn) delBtn.disabled = false
    if (zoomBtn) zoomBtn.disabled = false
    renderFilm()
  }

  function renderFilm() {
    var film = $('.sh-film')
    if (!film) return
    clear(film)
    var shots = state.shots.slice(0, 4)
    if (!shots.length) {
      film.appendChild(mk('span', 'sh-film-empty', '暂无缩略图'))
      return
    }
    shots.forEach(function (shot) {
      var a = mk('a', 'sh-fthumb' + (shot.id === state.curId ? ' on' : ''))
      a.href = 'shots.html'
      a.setAttribute('aria-label', shot.title || '截图')
      if (shot.id === state.curId) a.setAttribute('aria-current', 'true')
      var img = mk('img')
      img.alt = ''
      img.src = thumbUrl(shot)
      img.loading = 'lazy'
      img.addEventListener('error', function () { img.src = fullUrl(shot) })
      a.appendChild(img)
      var t = clockShort(shot.pos_sec)
      if (t) a.appendChild(mk('span', 'sh-time', t))
      a.addEventListener('click', function (e) { e.preventDefault(); setCurrent(shot.id); toast('预览：' + (shot.title || '截图')) })
      film.appendChild(a)
    })
  }

  function setCurrent(id) {
    state.curId = id
    $$('.sh-card', grid).forEach(function (c) {
      c.classList.toggle('is-cur', c.getAttribute('data-shot-id') === id)
    })
    updatePreview()
  }

  function syncSel() {
    var cards = $$('.sh-card', grid)
    var n = 0
    cards.forEach(function (card) {
      var id = card.getAttribute('data-shot-id')
      var on = !!state.sel[id]
      card.classList.toggle('is-sel', on)
      var chk = $('.sh-check', card)
      if (chk) {
        if (on && !$('svg', chk)) chk.appendChild(svgNode(CHECK_SVG))
        else if (!on) clear(chk)
      }
      if (on) n++
    })
    if (selCountB) selCountB.textContent = String(n)
  }

  function renderAll() {
    updateMeta()
    renderGrid()
    syncSel()
    updatePreview()
    // 当前选中卡滚到视野内
    if (state.curId) {
      var cur = $('.sh-card[data-shot-id="' + String(state.curId).replace(/"/g, '\\"') + '"]', grid)
      if (cur && cur.scrollIntoView) { try { cur.scrollIntoView({ block: 'nearest' }) } catch (e) { /* ignore */ } }
    }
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
      btn.dataset.armed = ''
      btn.classList.remove('is-armed')
    }, 2600)
  }

  function deleteOne(id, btn) {
    if (state.busy) return
    state.busy = true
    if (btn) btn.disabled = true
    V.api.tool('shot_del', { id: id }, { write: true, timeoutMs: 15000 }).then(function (res) {
      state.busy = false
      if (state.disposed) return
      if (!res.ok || !res.data) {
        if (btn) btn.disabled = false
        toast('删除失败：' + errText(res.error))
        return
      }
      var d = res.data
      delete state.sel[id]
      toast(d.say || ('已从库里删掉 1 条截图记录'))
      loadList()
    }).catch(function (e) {
      state.busy = false
      if (btn) btn.disabled = false
      console.warn('[v16data] shot_del', e)
      toast('删除失败：' + String((e && e.message) || e || ''))
    })
  }

  function selectedIds() {
    return Object.keys(state.sel).filter(function (id) { return state.sel[id] })
  }

  function deleteSelected(btn) {
    var ids = selectedIds()
    if (!ids.length) { toast('先选中要删掉的截图'); return }
    if (state.busy) return
    state.busy = true
    if (btn) btn.disabled = true
    V.api.tool('shot_batch_del', { ids: ids }, { write: true, timeoutMs: 20000 }).then(function (res) {
      state.busy = false
      if (btn) btn.disabled = false
      if (state.disposed) return
      if (!res.ok || !res.data) {
        toast('批量删除失败：' + errText(res.error))
        if (res.data && res.data.say) toast(res.data.say)
        loadList()
        return
      }
      var d = res.data
      ids.forEach(function (id) { delete state.sel[id] })
      toast(d.say || ('已删掉 ' + (d.deleted || ids.length) + ' 条截图记录（盘上的图还在）'))
      loadList()
    }).catch(function (e) {
      state.busy = false
      if (btn) btn.disabled = false
      console.warn('[v16data] shot_batch_del', e)
      toast('批量删除失败：' + String((e && e.message) || e || ''))
    })
  }

  function applyTag() {
    if (!tagInput) return
    var tag = (tagInput.value || '').trim().replace(/\s+/g, ' ')
    if (!tag) { toast('先输入标签内容'); tagInput.focus(); return }
    var ids = selectedIds()
    if (!ids.length) { toast('先选中要打标签的截图'); return }
    if (state.busy) return
    state.busy = true
    var btn = $('.sh-apply')
    if (btn) btn.disabled = true
    V.api.tool('shot_batch_tag', { ids: ids, add: [tag] }, { write: true, timeoutMs: 20000 }).then(function (res) {
      state.busy = false
      if (btn) btn.disabled = false
      if (state.disposed) return
      if (!res.ok || !res.data) {
        toast('打标签失败：' + errText(res.error))
        return
      }
      tagInput.value = ''
      toast(res.data.say || ('已为 ' + ids.length + ' 张打上「' + tag + '」'))
      loadList()
    }).catch(function (e) {
      state.busy = false
      if (btn) btn.disabled = false
      console.warn('[v16data] shot_batch_tag', e)
      toast('打标签失败：' + String((e && e.message) || e || ''))
    })
  }

  /* ---------- 全屏灯箱 ---------- */
  var viewer = null
  var viewerId = ''
  var viewerOpener = null

  function focusQuiet(el) {
    if (!el || !el.focus) return
    try { el.focus({ preventScroll: true }) } catch (e) { try { el.focus() } catch (e2) { /* ignore */ } }
  }
  function shotById(id) {
    for (var i = 0; i < state.shots.length; i++) if (state.shots[i].id === id) return state.shots[i]
    return null
  }
  function ensureViewer() {
    if (viewer) return viewer
    var stage = document.getElementById('stage') || page
    var v = mk('div', 'sh-lightbox')
    v.setAttribute('role', 'dialog')
    v.setAttribute('aria-modal', 'true')
    v.setAttribute('aria-label', '截图灯箱')
    v.innerHTML =
      '<div class="sh-lbx-card">' +
        '<div class="sh-lbx-head">' +
          '<div class="sh-lbx-title"><i aria-hidden="true"></i><b></b></div>' +
          '<div class="sh-lbx-headr">' +
            '<span class="sh-lbx-idx" aria-live="polite"></span>' +
            '<button class="sh-lbx-close" type="button" aria-label="关闭灯箱" data-sh-lb="close">' + CLOSE_SVG + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="sh-lbx-stage">' +
          '<button class="sh-lbx-nav sh-lbx-prev" type="button" aria-label="上一张" data-sh-lb="prev">' + PREV_SVG + '</button>' +
          '<figure class="sh-lbx-art">' +
            '<img class="sh-lbx-img" alt="">' +
            '<figcaption class="sh-flabel"></figcaption>' +
            '<span class="sh-time"></span>' +
          '</figure>' +
          '<button class="sh-lbx-nav sh-lbx-next" type="button" aria-label="下一张" data-sh-lb="next">' + NEXT_SVG + '</button>' +
        '</div>' +
        '<div class="sh-lbx-bar">' +
          '<div class="sh-lbx-meta">' +
            '<b class="sh-lbx-name"></b>' +
            '<span class="sh-lbx-sub"></span>' +
            '<div class="sh-lbx-tags"></div>' +
          '</div>' +
          '<div class="sh-lbx-acts">' +
            '<button class="sh-lbx-act sh-lbx-jump" type="button" aria-label="跳到课堂这一帧" data-sh-lb="jump">' + PLAY_SVG + '<span>跳到课堂这一帧</span></button>' +
            '<button class="sh-lbx-act sh-lbx-see" type="button" aria-label="在截图库中查看" data-sh-lb="see">' + GRID_SVG + '<span>在截图库中查看</span></button>' +
          '</div>' +
        '</div>' +
      '</div>'
    v.addEventListener('click', function (e) {
      if (e.target === v) { closeViewer(true); return }
      var btn = e.target && e.target.closest ? e.target.closest('[data-sh-lb]') : null
      if (!btn || !v.contains(btn)) return
      e.preventDefault()
      var act = btn.getAttribute('data-sh-lb')
      if (act === 'close') closeViewer(true)
      else if (act === 'prev') stepViewer(-1)
      else if (act === 'next') stepViewer(1)
      else if (act === 'jump') {
        var shot = shotById(viewerId)
        if (shot) jumpToShot(shot)
      } else if (act === 'see') revealInGrid()
    })
    viewer = v
    return v
  }

  function renderViewer() {
    if (!viewer) return
    var shot = shotById(viewerId)
    if (!shot) { closeViewer(false); return }
    var list = state.shots
    var idx = list.findIndex(function (s) { return s.id === shot.id })
    var titleB = $('.sh-lbx-title b', viewer)
    if (titleB) titleB.textContent = [shot.lesson_title || shot.lesson_id, shot.title || '未命名截图'].filter(Boolean).join(' · ')
    var idxEl = $('.sh-lbx-idx', viewer)
    if (idxEl) idxEl.textContent = (idx >= 0 ? idx + 1 : 1) + ' / ' + Math.max(1, list.length)
    var img = $('.sh-lbx-img', viewer)
    if (img) {
      img.removeAttribute('data-fallback')
      img.src = fullUrl(shot)
      img.alt = shot.title || '截图'
      img.onerror = function () {
        if (img.getAttribute('data-fallback') === '1') return
        img.setAttribute('data-fallback', '1')
        img.src = thumbUrl(shot)
      }
    }
    var fl = $('.sh-lbx-art .sh-flabel', viewer)
    if (fl) fl.textContent = originLabel(shot.origin)
    var tm = $('.sh-lbx-art .sh-time', viewer)
    var t = clockShort(shot.pos_sec)
    if (tm) { tm.textContent = t; tm.style.display = t ? '' : 'none' }
    var name = $('.sh-lbx-name', viewer)
    if (name) name.textContent = shot.title || '未命名截图'
    var sub = $('.sh-lbx-sub', viewer)
    if (sub) {
      var parts = []
      if (shot.subject) parts.push(subjectName(shot.subject))
      if (lessonTitle(shot)) parts.push(lessonTitle(shot))
      parts.push(originLabel(shot.origin))
      if (shot.ts) parts.push(String(shot.ts).slice(5, 16))
      sub.textContent = parts.join(' · ')
    }
    var tagsBox = $('.sh-lbx-tags', viewer)
    if (tagsBox) {
      clear(tagsBox)
      var tg = Array.isArray(shot.tags) ? shot.tags : []
      tg.forEach(function (x) { tagsBox.appendChild(mk('span', '', x)) })
      tagsBox.style.display = tg.length ? '' : 'none'
    }
    var jumpBtn = $('.sh-lbx-jump', viewer)
    var canJump = !!(shot.lesson_id && shot.pos_sec !== null && shot.pos_sec !== undefined && shot.pos_sec !== '')
    if (jumpBtn) {
      jumpBtn.disabled = false
      jumpBtn.classList.toggle('is-disabled', !canJump)
      jumpBtn.setAttribute('aria-disabled', canJump ? 'false' : 'true')
      var jt = $('span', jumpBtn)
      if (jt) jt.textContent = canJump ? ('跳到课堂这一帧 ' + (t || '')) : '没有时间点，不能跳帧'
    }
    var many = list.length > 1
    var prev = $('.sh-lbx-prev', viewer), next = $('.sh-lbx-next', viewer)
    if (prev) prev.disabled = !many
    if (next) next.disabled = !many
    viewer.setAttribute('aria-label', '截图灯箱 · ' + (shot.title || '截图'))
  }

  function openViewer(id) {
    var shot = shotById(id)
    if (!shot) return
    if (viewer && viewer.parentNode && viewerId === id) return
    viewerOpener = document.activeElement
    viewerId = id
    setCurrent(id)
    var node = ensureViewer()
    renderViewer()
    var stage = document.getElementById('stage') || page
    if (node.parentNode !== stage) stage.appendChild(node)
    document.addEventListener('keydown', onViewerKey, true)
    focusQuiet($('.sh-lbx-close', node) || node)
  }
  function closeViewer(refocus) {
    if (!viewer) return
    document.removeEventListener('keydown', onViewerKey, true)
    if (viewer.parentNode) viewer.parentNode.removeChild(viewer)
    var opener = viewerOpener
    viewerId = ''
    viewerOpener = null
    if (refocus && opener && opener.isConnected && opener.focus) focusQuiet(opener)
  }
  function stepViewer(delta) {
    if (!viewer || !viewer.parentNode) return
    var list = state.shots
    if (list.length < 2) return
    var idx = list.findIndex(function (s) { return s.id === viewerId })
    if (idx < 0) idx = 0
    var j = (idx + delta) % list.length
    if (j < 0) j += list.length
    viewerId = list[j].id
    setCurrent(viewerId)
    renderViewer()
  }
  function onViewerKey(e) {
    if (!viewer || !viewer.parentNode) return
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeViewer(true) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); stepViewer(-1) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); stepViewer(1) }
    else if (e.key === 'Tab') {
      var f = $$('button:not([disabled])', viewer)
      if (!f.length) { e.preventDefault(); return }
      var first = f[0], last = f[f.length - 1]
      var cur = document.activeElement
      if (e.shiftKey && (cur === first || !viewer.contains(cur))) { e.preventDefault(); focusQuiet(last) }
      else if (!e.shiftKey && (cur === last || !viewer.contains(cur))) { e.preventDefault(); focusQuiet(first) }
    }
  }
  function revealInGrid() {
    var id = viewerId
    var shot = shotById(id)
    if (!shot) return
    closeViewer(false)
    if (!state.shots.some(function (s) { return s.id === id })) return
    setCurrent(id)
    var card = $('.sh-card[data-shot-id="' + String(id).replace(/"/g, '\\"') + '"]', grid)
    if (card) {
      if (card.scrollIntoView) { try { card.scrollIntoView({ block: 'nearest' }) } catch (e) { /* ignore */ } }
      focusQuiet($('.sh-pic', card))
    }
    toast('已在截图库中定位：' + (shot.title || '截图'))
  }
  function jumpToShot(shot) {
    if (!shot) return
    var canJump = !!(shot.lesson_id && shot.pos_sec !== null && shot.pos_sec !== undefined && shot.pos_sec !== '')
    if (!canJump) { toast('这条记录没有讲次/时间点，无法跳回课堂这一帧'); return }
    var t = clockShort(shot.pos_sec)
    try { if (t) sessionStorage.setItem('v16_seek', t) } catch (e) { /* ignore */ }
    var params = { lesson_id: shot.lesson_id, pos_sec: Math.round(Number(shot.pos_sec) || 0) }
    if (t) params.t = t
    closeViewer(false)
    if (V.go) V.go('classroom.html', params)
    else { try { location.hash = '/classroom.html' } catch (e) { /* ignore */ } }
  }

  /* ---------- 静态控件绑定 ---------- */
  if (multiBtn) {
    multiBtn.addEventListener('click', function () {
      state.multi = !state.multi
      multiBtn.setAttribute('aria-pressed', state.multi ? 'true' : 'false')
      if (!state.multi) {
        state.sel = {}
        syncSel()
        toast('已退出多选 · 点缩略图只切换预览，再点放大')
      } else {
        syncSel()
        toast('已开启多选 · 点缩略图可选中')
      }
    })
  }
  $$('.sh-sbtn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var label = textOf(btn)
      var ids = state.shots.map(function (s) { return s.id })
      if (label === '全选') ids.forEach(function (id) { state.sel[id] = true })
      else if (label === '反选') ids.forEach(function (id) { if (state.sel[id]) delete state.sel[id]; else state.sel[id] = true })
      else if (label === '清空') state.sel = {}
      syncSel()
      toast('已' + label + ' · ' + selectedIds().length + ' 张已选')
    })
  })
  function requestTagApply() {
    if (!tagInput) return
    var tag = (tagInput.value || '').trim().replace(/\s+/g, ' ')
    if (!tag) { toast('先输入标签内容'); tagInput.focus(); return }
    var ids = selectedIds()
    if (!ids.length) { toast('先选中要打标签的截图'); return }
    armClick(applyBtn, 'apply-tag', '再点一次确认给 ' + ids.length + ' 张打上「' + tag + '」', function () { applyTag() })
  }
  var applyBtn = $('.sh-apply')
  if (applyBtn) applyBtn.addEventListener('click', requestTagApply)
  if (tagInput) {
    tagInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); requestTagApply() }
    })
  }
  var dropBtn = $('.sh-drop')
  if (dropBtn) {
    dropBtn.addEventListener('click', function () {
      if (!selectedIds().length) { toast('先选中要删掉的截图'); return }
      armClick(dropBtn, 'drop', '再点一次确认删除选中的 ' + selectedIds().length + ' 条记录（只删库，图还在盘上）', function () {
        deleteSelected(dropBtn)
      })
    })
  }
  segs.forEach(function (seg) {
    seg.addEventListener('click', function (e) {
      e.preventDefault()
      segs.forEach(function (s) {
        var on = s === seg
        s.classList.toggle('on', on)
        if (on) s.setAttribute('aria-current', 'page')
        else s.removeAttribute('aria-current')
      })
      var label = textOf(seg)
      state.origin = ORIGIN_BY_LABEL[label] !== undefined ? ORIGIN_BY_LABEL[label] : ''
      loadList()
      toast('来源：' + label)
    })
  })
  if (searchInput) {
    searchInput.addEventListener('input', function () {
      state.query = (searchInput.value || '').trim()
      window.clearTimeout(state.filterTimer)
      state.filterTimer = window.setTimeout(function () { if (!state.disposed) loadList() }, 300)
    })
    searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && searchInput.value) {
        e.preventDefault()
        searchInput.value = ''
        state.query = ''
        loadList()
      }
    })
  }
  var lessonLink = $('.sh-lesson')
  if (lessonLink) {
    lessonLink.addEventListener('click', function (e) {
      e.preventDefault()
      var info = state.lessonInfo || {}
      var tl = info.lesson ? (info.lesson.title || info.lesson.id) : '全部截图'
      toast('当前筛选：' + tl + ' · ' + state.total + ' 张')
    })
  }
  var closeBtn = $('.sh-lb-close')
  if (closeBtn) {
    closeBtn.addEventListener('click', function (e) {
      e.preventDefault()
      if (main) main.classList.add('lb-closed')
      toast('预览已关闭 · 点缩略图重新打开')
    })
  }
  var lbZoom = $('.sh-lb-zoom')
  if (lbZoom) {
    lbZoom.addEventListener('click', function (e) {
      e.preventDefault()
      var shot = currentShot()
      if (shot) openViewer(shot.id)
    })
  }
  var lbPic = $('.sh-lb-pic')
  if (lbPic) {
    lbPic.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('.sh-lb-zoom')) return
      var shot = currentShot()
      if (shot) openViewer(shot.id)
    })
  }
  var goBtn = $('.sh-lb-go')
  if (goBtn) {
    goBtn.addEventListener('click', function (e) {
      e.preventDefault()
      var shot = currentShot()
      if (!shot) { toast('还没有可跳转的截图'); return }
      var canJump = !!(shot.lesson_id && shot.pos_sec !== null && shot.pos_sec !== undefined && shot.pos_sec !== '')
      if (!canJump) { toast('这条记录没有讲次/时间点，无法跳回课堂这一帧'); return }
      var t = clockShort(shot.pos_sec)
      try { if (t) sessionStorage.setItem('v16_seek', t) } catch (err) { /* ignore */ }
      var params = { lesson_id: shot.lesson_id, pos_sec: Math.round(Number(shot.pos_sec) || 0) }
      if (t) params.t = t
      closeViewer(false)
      if (V.go) V.go('classroom.html', params)
    })
  }
  var saveBtn = $('.sh-lb-save')
  if (saveBtn) {
    saveBtn.addEventListener('click', function (e) {
      e.preventDefault()
      var shot = currentShot()
      if (!shot) { toast('没有可保存的截图'); return }
      if (!shot.file) { toast('这条记录没有文件'); return }
      var a = document.createElement('a')
      a.href = fullUrl(shot)
      a.download = (String(shot.title || 'shot').replace(/[\\/:*?"<>|]/g, '_')) + '.' + (String(shot.file).split('.').pop() || 'png')
      a.rel = 'noopener'
      document.body.appendChild(a)
      try { a.click() } catch (err) { /* ignore */ }
      a.remove()
      toast('已开始下载原图：' + (shot.title || '截图'))
    })
  }
  var lbDel = $('.sh-lb-del')
  if (lbDel) {
    lbDel.addEventListener('click', function (e) {
      e.preventDefault()
      var shot = currentShot()
      if (!shot) { toast('库里没有可删除的截图'); return }
      armClick(lbDel, 'lbdel-' + shot.id, '再点一次确认从库里删除（只删记录，盘上的图还在）', function () {
        deleteOne(shot.id, lbDel)
      })
    })
  }

  /* ---------- 清理 ---------- */
  function cleanup() {
    state.disposed = true
    window.clearTimeout(state.filterTimer)
    window.clearTimeout(localToastTimer)
    Object.keys(state.armTimers).forEach(function (k) { window.clearTimeout(state.armTimers[k]) })
    if (state.ctrl) { try { state.ctrl.abort() } catch (e) { /* ignore */ } }
    closeViewer(false)
    if (viewer && viewer.parentNode) viewer.parentNode.removeChild(viewer)
    document.removeEventListener('keydown', onViewerKey, true)
  }
  layer.addEventListener('v16:dispose', cleanup)

  /* 工作区切换/新建后重新判断守卫与数据 */
  var offWs = null
  try {
    offWs = V.events.on('ws-changed', function () {
      if (state.disposed || layer.__v16BridgeStarted) return
      if (window.__v16File && String(window.__v16File).toLowerCase() !== F) return
      state.lessonInfo = null
      state.loaded = false
      bootstrap()
    })
  } catch (e) { /* ignore */ }
  var origCleanup = cleanup
  layer.addEventListener('v16:dispose', function () { if (offWs) { try { offWs() } catch (e) { /* ignore */ } } })

  /* 首帧就先去掉写死的演示卡片/演示文案 */
  if (grid) paintLoading()
  var meta0 = $('.ph-meta'); if (meta0) meta0.textContent = '正在读取截图…'
  var subj0 = $('.sh-subj'); if (subj0) subj0.textContent = '正在读取…'
  var lesSpan0 = $('.sh-lesson span'); if (lesSpan0) lesSpan0.textContent = '…'
  var lesB0 = $('.sh-lesson b'); if (lesB0) lesB0.textContent = '…'
  if (countEl) countEl.textContent = '… 张'
  if (selCountB) selCountB.textContent = '0'
  updatePreview()
  $$('.sh-lb-txt, .sh-lb-plot, .sh-lb-note').forEach(function (n) { n.style.display = 'none' })

  function boot() {
    return V.ready.then(function () {
      if (state.disposed || String(window.__v16File || '').toLowerCase() !== F) return
      bootstrap()
    })
  }
  layer.__v16IntBoot = boot
  boot()
})()
