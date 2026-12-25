/* canvasedit · 画布编辑：真实 note_open/note_load/note_save/note_from_md/shot_save/note_asset_put + 树驱动编辑 */
(function () {
  'use strict'
  var F = 'canvasedit.html'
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
  function textOf(el) { return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '' }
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
    try { V.ui.toast(msg) } catch (e) { /* ignore */ }
  }
  function clockShort(sec) {
    if (sec === null || sec === undefined || sec === '') return ''
    var s = Number(sec)
    if (!isFinite(s)) return ''
    s = Math.floor(s)
    return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60)
  }
  var SVGNS = 'http://www.w3.org/2000/svg'
  function nid() { return 'n-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) }
  function svgEl(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag)
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, String(attrs[k])) })
    return e
  }
  function setTip(el, text) {
    if (!el) return
    if (text === null || text === undefined || text === '') el.removeAttribute('title')
    else el.setAttribute('title', String(text))
  }

  var TYPE_LABEL = { text: '文字', code: '代码', table: '表格', todo: '待办', callout: '提示', formula: '公式', image: '图片' }
  var LABEL_TYPE = { '文字': 'text', '代码': 'code', '表格': 'table', '待办': 'todo', '提示': 'callout', '公式': 'formula', '图片': 'image' }
  var LAYER_CN = { core: '常驻', recall: '近期', archival: '归档' }

  var outline = $('.ce-outline')
  var stage = $('.ce-stage')
  var wires = $('.ce-wires')
  var board = $('.ce-board')
  var minesBox = $('.ce-mines')
  var miniBox = $('.ce-mini')

  var ed = {
    disposed: false,
    seq: 0,
    ctrl: null,
    base: null,
    ws: null,
    map: null,
    tree: null,
    list: [],
    byId: {},
    parent: {},
    depth: {},
    pos: {},
    selId: '',
    mode: 'mind',
    zoom: 100,
    dirty: false,
    saving: false,
    busy: false,
    undo: [],
    redo: [],
    editSnap: '',
    editId: '',
    mines: [],
    minesLoaded: false,
    openState: 'loading', // loading | ok | empty | error
    drag: null,
    pan: null,
    panX: 0,
    panY: 0,
    picker: null,
    params: {}
  }

  /* ---------- 状态区 ---------- */
  function statusHost() {
    var h = $('.ce-status', page)
    if (!h) {
      h = mk('div', 'ce-status')
      var body = $('.ce-body')
      if (body && body.parentNode) body.parentNode.insertBefore(h, body)
      else page.appendChild(h)
    }
    return h
  }
  function orderBox(active) {
    var body = $('.ce-body')
    if (body) body.style.display = active ? '' : 'none'
    var host = statusHost()
    host.style.display = active ? 'none' : ''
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
  function showEmpty(kind, title, text, actions) {
    var host = statusHost()
    clear(host)
    host.style.display = ''
    orderBox(false)
    if (kind === 'ws') {
      var fake = { root: page, file: F, layer: layer }
      var node = null
      try { node = V.ui.workspaceEmpty(fake, title || '还没有工作区') } catch (e) { node = null }
      if (node) { host.appendChild(node); return }
    }
    host.appendChild(emptyBox(kind, title, text, actions))
  }
  function hideEmpty() {
    var host = $('.ce-status')
    if (host) { clear(host); host.style.display = 'none' }
    orderBox(true)
  }

  function readParams() {
    var out = {}
    try {
      var raw = sessionStorage.getItem('v16.params.canvasedit.html')
      if (raw) {
        var o = JSON.parse(raw)
        if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { out[k] = String(o[k]) })
        sessionStorage.removeItem('v16.params.canvasedit.html')
      }
    } catch (e) { /* ignore */ }
    return out
  }

  /* ---------- 首帧：清掉写死的演示数据 ---------- */
  function clearDemo() {
    if (outline) {
      clear(outline)
      var ph = mk('div', 'ce-oi')
      var ic = mk('i', 'ce-od-root'); ic.setAttribute('aria-hidden', 'true')
      ph.appendChild(ic)
      ph.appendChild(mk('span', 'ce-oi-t', '正在读取画布…'))
      outline.appendChild(ph)
    }
    if (wires) {
      clear(wires)
      var p = document.createElementNS(SVGNS, 'path')
      p.setAttribute('d', 'M0 0')
      wires.appendChild(p)
    }
    if (stage) {
      $$('.ce-node', stage).forEach(function (n) { n.remove() })
    }
    var title = $('.ce-title'); if (title) title.textContent = '正在读取画布…'
    var chips = $$('.ce-chip')
    chips.forEach(function (c) {
      if (c.classList.contains('ce-chip-save')) { c.textContent = '…'; var d = mk('i'); d.setAttribute('aria-hidden', 'true'); c.insertBefore(d, c.firstChild) }
      else if (c.classList.contains('ce-chip-les')) c.textContent = '…'
      else if (/节点/.test(textOf(c))) c.textContent = '…'
    })
    var pinT = $('.ce-pin-t'); if (pinT) pinT.textContent = '未挂讲次'
    var pinM = $('.ce-pin-m'); if (pinM) pinM.textContent = '打开画布后显示'
    var inspPos = $('.ce-insp-h .ce-fld-v'); if (inspPos) inspPos.textContent = '— / —'
    var idt = $('.ce-insp-idt'); if (idt) idt.textContent = '未选中节点'
    var ids = $('.ce-insp-ids'); if (ids) ids.textContent = '—'
    var textBox = $('.ce-text'); if (textBox) clear(textBox)
    var mines = $$('.ce-sec-h .ce-sec-n')
    if (mines[0]) mines[0].textContent = '…'
    if (mines[1]) mines[1].textContent = '0'
    if (minesBox) {
      clear(minesBox)
      minesBox.appendChild(mk('span', 'ce-mine', '正在读取…'))
    }
    $$('.ce-fld .ce-fld-v').forEach(function (v) {
      var fld = v.closest('.ce-fld')
      var k = fld ? $('.ce-fld-k', fld) : null
      if (k && ['类型', '文字', '颜色', '字号'].indexOf(textOf(k)) >= 0) v.textContent = '—'
    })
    var kvs = $$('.ce-kv b')
    kvs.forEach(function (b) { b.textContent = '—' })
    var footL = $('.ce-foot-l'); if (footL) { clear(footL); footL.appendChild(mk('b', '', '—')) }
    var footR = $('.ce-foot-r'); if (footR) { clear(footR); footR.appendChild(mk('span', '', '—')) }
    renderMini()
  }

  /* ---------- 树索引 ---------- */
  function reindex() {
    ed.list = []
    ed.byId = {}
    ed.parent = {}
    ed.depth = {}
    if (!ed.tree) return
    function walk(n, depth, parent) {
      if (!n || typeof n !== 'object') return
      if (!n.id) n.id = depth === 0 ? 'root' : nid()
      n.text = n.text == null ? '' : String(n.text)
      if (!Array.isArray(n.children)) n.children = []
      ed.byId[n.id] = n
      ed.parent[n.id] = parent
      ed.depth[n.id] = depth
      ed.list.push(n)
      n.children.forEach(function (c) { walk(c, depth + 1, n) })
    }
    walk(ed.tree, 0, null)
    ed.list.forEach(function (n) {
      if (ed.depth[n.id] === 0) ed.parent[n.id] = null
    })
  }

  function sizeOf(depth) {
    if (depth === 0) return { w: 130, h: 38 }
    if (depth === 1) return { w: 150, h: 34 }
    return { w: 176, h: 30 }
  }

  function layoutTree(mode, write) {
    if (!ed.tree) { ed.pos = {}; return }
    var slot = {}, idx = 0
    function rec(n) {
      var kids = n.children || []
      if (!kids.length) { slot[n.id] = idx++; return slot[n.id] }
      var sum = 0
      kids.forEach(function (k) { sum += rec(k) })
      slot[n.id] = sum / kids.length
      return slot[n.id]
    }
    rec(ed.tree)
    var N = Math.max(1, idx)
    var out = {}
    var maxDepth = 0
    ed.list.forEach(function (n) { maxDepth = Math.max(maxDepth, ed.depth[n.id] || 0) })
    var byDepth = {}
    ed.list.forEach(function (n) {
      var d = ed.depth[n.id] || 0
      if (!byDepth[d]) byDepth[d] = []
      byDepth[d].push(n)
    })
    ed.list.forEach(function (n) {
      var id = n.id
      var d = ed.depth[id] || 0
      var s = sizeOf(d)
      var sl = slot[id] != null ? slot[id] : 0
      var x = 16, y = 16
      if (mode === 'vert') {
        var colW = Math.min(180, 720 / N)
        var startX = (758 - colW * N) / 2
        var cx = startX + (sl + 0.5) * colW
        x = cx - s.w / 2
        y = 18 + d * 92
      } else if (mode === 'radial') {
        if (d === 0) { x = 379 - s.w / 2; y = 335 - s.h / 2 }
        else {
          var arr = byDepth[d] || [n]
          var i = arr.indexOf(n)
          var count = arr.length || 1
          var ang = -Math.PI / 2 + (i * 2 * Math.PI) / count
          var radius = 150 + (d - 1) * 120
          x = 379 + Math.cos(ang) * radius * 1.05 - s.w / 2
          y = 335 + Math.sin(ang) * radius * 0.72 - s.h / 2
        }
      } else {
        var rowH = Math.min(64, 620 / N)
        var startY = (670 - rowH * N) / 2
        y = startY + (sl + 0.5) * rowH - s.h / 2
        x = d === 0 ? 16 : Math.min(758 - s.w - 10, 16 + d * 150)
      }
      x = Math.max(4, Math.min(758 - s.w - 4, x))
      y = Math.max(4, Math.min(670 - s.h - 4, y))
      out[id] = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, w: s.w, h: s.h }
      if (write) {
        n.x = out[id].x
        n.y = out[id].y
      }
    })
    ed.pos = {}
    ed.list.forEach(function (n) {
      var s = sizeOf(ed.depth[n.id] || 0)
      var p = out[n.id]
      var hasStored = !write && typeof n.x === 'number' && typeof n.y === 'number'
      var x = hasStored ? n.x : (write ? p.x : p.x)
      var y = hasStored ? n.y : (write ? p.y : p.y)
      if (!hasStored && !write) { n.x = x; n.y = y }
      ed.pos[n.id] = { x: Number(n.x), y: Number(n.y), w: s.w, h: s.h }
    })
  }

  function ensurePositions() {
    if (!ed.list.length) return
    layoutTree(ed.mode, false)
  }

  /* ---------- 舞台视口：用户缩放 + 平移（所有子项共用同一缩放/偏移，节点与连线才对得上） ----------
     旧实现直接给 .ce-stage 设 style.zoom：stage 自身又是 container-type:size，子项还有
     --ce-s/transform，结果 zoom 与 cqw/拖动换算互相打架（线错位、节点只能挪一小块）。
     现在 zoom 只写 --ce-user，由 .ce-stage > * 统一计算 --ce-s；拖动按连线实际渲染宽度换算。 */
  function applyStageView() {
    if (!stage) return
    stage.style.removeProperty('zoom')
    stage.style.setProperty('--ce-user', String(Math.max(0.5, Math.min(2, (Number(ed.zoom) || 100) / 100))))
    stage.style.setProperty('--ce-pan-x', (Number(ed.panX) || 0) + 'px')
    stage.style.setProperty('--ce-pan-y', (Number(ed.panY) || 0) + 'px')
  }
  function stageScale() {
    if (!wires) return 1
    var r = wires.getBoundingClientRect()
    return r.width > 0 ? r.width / 758 : 1
  }
  function clampPan() {
    if (!stage) return
    var sc = stageScale()
    var sw = stage.clientWidth || 0
    var sh = stage.clientHeight || 0
    var overX = Math.max(0, (758 * sc - sw) / 2)
    var overY = Math.max(0, (670 * sc - sh) / 2)
    ed.panX = Math.max(-overX, Math.min(overX, Number(ed.panX) || 0))
    ed.panY = Math.max(-overY, Math.min(overY, Number(ed.panY) || 0))
  }
  /* 允许节点在整个可见舞台内拖动（含 758×670 原始画布之外的网格留白）。
     旧实现把节点夹在 4..758/670 的逻辑画布里：缩小到 70% 时这块只占舞台中间一小片，
     用户就感觉「节点只能在小区域拖拽」。这里按当前缩放/平移换算可见世界范围。 */
  function dragBounds(w, h) {
    var sc = stageScale() || 1
    var sw = (stage && stage.clientWidth) || 0
    var sh = (stage && stage.clientHeight) || 0
    var panX = Number(ed.panX) || 0
    var panY = Number(ed.panY) || 0
    var worldLeft = (sw - 758 * sc) / 2 + panX
    var worldTop = (sh - 670 * sc) / 2 + panY
    var visLeft = -worldLeft / sc
    var visTop = -worldTop / sc
    var visRight = (sw - worldLeft) / sc
    var visBottom = (sh - worldTop) / sc
    var pad = 8
    return {
      minX: Math.min(4, visLeft + pad),
      maxX: Math.max(758 - w - 4, visRight - pad - w),
      minY: Math.min(4, visTop + pad),
      maxY: Math.max(670 - h - 4, visBottom - pad - h),
    }
  }

  /* ---------- 渲染 ---------- */
  function setSaveChip() {
    var chip = $('.ce-chip-save')
    if (!chip) return
    clear(chip)
    var d = mk('i'); d.setAttribute('aria-hidden', 'true'); chip.appendChild(d)
    var label = '未打开'
    if (ed.openState === 'ok') label = ed.saving ? '保存中…' : (ed.dirty ? '未保存' : '已保存')
    chip.appendChild(document.createTextNode(label))
    chip.classList.toggle('is-dirty', !!ed.dirty)
    chip.setAttribute('aria-label', '保存画布（' + label + '）')
  }

  function renderMeta() {
    var map = ed.map || {}
    var titleEl = $('.ce-title')
    if (titleEl) {
      titleEl.textContent = map.title || (ed.tree && ed.tree.text) || (ed.openState === 'loading' ? '正在读取画布…' : (ed.openState === 'ok' ? '未命名画布' : '未打开画布'))
      setTip(titleEl, titleEl.textContent)
    }
    var chips = $$('.ce-chip')
    chips.forEach(function (c) {
      if (c.classList.contains('ce-chip-les')) {
        var n = lessonIdsOf(map).length
        c.textContent = n ? ('挂 ' + n + ' 讲') : '未挂讲次'
      } else if (!c.classList.contains('ce-chip-save') && !c.classList.contains('ce-chip-les')) {
        // 节点数 chip 在 clearDemo 里被清成「…」后就不含「节点」两字了，
        // 不能再靠 /节点/.test(text) 找它；除保存/讲次外的第三个 chip 就是它。
        c.textContent = ed.list.length + ' 节点'
        c.setAttribute('aria-label', ed.list.length + ' 个节点')
      }
    })
    setSaveChip()

    var lessons = lessonIdsOf(map)
    var titles = Array.isArray(map.lesson_titles) ? map.lesson_titles : []
    var pinT = $('.ce-pin-t')
    if (pinT) {
      if (titles.length) pinT.textContent = titles.map(function (t) { return t && (t.title || t.id) ? (t.title || t.id) : '' }).filter(Boolean).join('、') || lessons.join('、')
      else pinT.textContent = lessons.length ? lessons.join('、') : '未挂讲次'
      setTip(pinT, pinT.textContent)
    }
    var pinM = $('.ce-pin-m')
    if (pinM) {
      var pin = $('.ce-pin-k > span')
      pinM.textContent = titles.length ? (titles[0].chapter || '点这里去课堂') : (map.updated_ts ? '更新于 ' + String(map.updated_ts).slice(0, 16) : '打开画布后显示')
      setTip(pinM, pinM.textContent)
    }
    var pinK = $('.ce-pin-k > span')
    if (pinK) {
      var ico = pinK.querySelector('.ico')
      clear(pinK)
      if (ico) pinK.appendChild(ico)
      pinK.appendChild(document.createTextNode(lessons.length ? ('挂 ' + lessons.length + ' 讲') : '未挂讲次'))
    }
    var pinLink = $('.ce-pin')
    if (pinLink) pinLink.setAttribute('href', 'classroom.html')

    var footL = $('.ce-foot-l')
    if (footL) {
      clear(footL)
      footL.appendChild(mk('b', '', map.title || '未命名画布'))
      footL.appendChild(mk('i', ''))
      footL.appendChild(mk('span', '', '来源：' + srcLabel(map.src)))
      footL.appendChild(mk('i', ''))
      footL.appendChild(mk('span', '', lessons.length ? ('挂 ' + lessons.length + ' 讲') : '未挂讲次'))
      var footTitle = $('b', footL)
      setTip(footTitle, footTitle ? footTitle.textContent : '')
    }
    var footR = $('.ce-foot-r')
    if (footR) {
      clear(footR)
      var types = {}
      ed.list.forEach(function (n) { types[String(n.type || 'text')] = true })
      var tc = Object.keys(types).length || 1
      footR.appendChild(mk('span', '', ed.list.length + ' 节点'))
      footR.appendChild(mk('i', ''))
      footR.appendChild(mk('span', '', tc + ' 类'))
      footR.appendChild(mk('i', ''))
      footR.appendChild(mk('span', '', map.updated_ts ? String(map.updated_ts).slice(0, 16) : '未保存'))
    }
    var secHeads = $$('.ce-sec-h')
    if (secHeads[0]) {
      var n0 = $('.ce-sec-n', secHeads[0])
      if (n0) n0.textContent = String(ed.mines.length)
    }
    if (secHeads[1]) {
      var n1 = $('.ce-sec-n', secHeads[1])
      if (n1) n1.textContent = String(ed.list.length)
    }
  }

  function srcLabel(s) {
    return { local: '本地', xmind: 'XMind', obsidian: 'Obsidian', notion: 'Notion', markdown: 'Markdown', joplin: 'Joplin', logseq: 'Logseq' }[String(s || 'local')] || String(s || '本地')
  }
  function lessonIdsOf(map) {
    if (!map) return []
    if (Array.isArray(map.lesson_ids) && map.lesson_ids.length) return map.lesson_ids.slice()
    if (map.lesson_id) return [String(map.lesson_id)]
    if (Array.isArray(map.lesson_titles)) return map.lesson_titles.map(function (t) { return t && t.id }).filter(Boolean)
    return []
  }

  function renderOutline() {
    if (!outline) return
    clear(outline)
    if (!ed.list.length) {
      var ph = mk('div', 'ce-oi')
      var ic = mk('i', 'ce-od-root'); ic.setAttribute('aria-hidden', 'true'); ph.appendChild(ic)
      ph.appendChild(mk('span', 'ce-oi-t', '未打开画布'))
      outline.appendChild(ph)
      return
    }
    ed.list.forEach(function (n, oidx) {
      var d = ed.depth[n.id] || 0
      var row = mk('div', 'ce-oi' + (d === 1 ? ' ce-oi-1' : d >= 2 ? ' ce-oi-2' : '') + (n.id === ed.selId ? ' on' : ''))
      row.setAttribute('data-node-id', n.id)
      row.title = n.text || '（空）'
      row.style.setProperty('--mv-i', String(Math.min(oidx, 12)))
      row.setAttribute('role', 'button')
      row.setAttribute('tabindex', '0')
      if (n.id === ed.selId) row.setAttribute('aria-current', 'true')
      if (d === 0) {
        var r = mk('i', 'ce-od-root'); r.setAttribute('aria-hidden', 'true'); row.appendChild(r)
      } else if (d === 1) {
        var b = mk('i', 'ce-od ce-od-b'); b.setAttribute('aria-hidden', 'true'); row.appendChild(b)
      } else {
        var v = mk('i', 'ce-od ce-od-v'); v.setAttribute('aria-hidden', 'true'); row.appendChild(v)
      }
      row.appendChild(mk('span', 'ce-oi-t', n.text || '（空）'))
      outline.appendChild(row)
    })
  }

  function colOf(node) {
    return node && node.col ? String(node.col) : ''
  }

  /* 把检查器选中的色板真正画到节点填充/文字上，而不是只描边。
     色板按钮的 color 是深色文字色、background 是渐变/底色；node.col 存的是 color，
     这里回查同一个按钮，取它的背景和文字色；找不到时按亮度挑对比文字色。 */
  function contrastInk(col) {
    var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(String(col || ''))
    if (!m) return '#FFFDF6'
    var r = Number(m[1]) / 255, g = Number(m[2]) / 255, b = Number(m[3]) / 255
    var lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    return lum < 0.55 ? '#FFFDF6' : '#17211D'
  }
  function paintNodeColor(el, col) {
    if (!el || !col) return
    var paint = null
    var btns = $$('.ce-color')
    for (var i = 0; i < btns.length; i++) {
      var c = ''
      try { c = getComputedStyle(btns[i]).color } catch (e) { c = '' }
      if (c === col || btns[i].getAttribute('aria-label') === col) {
        var cs = getComputedStyle(btns[i])
        paint = {
          bg: cs.backgroundImage && cs.backgroundImage !== 'none' ? cs.backgroundImage : cs.backgroundColor,
          color: c || col,
        }
        break
      }
    }
    if (!paint) paint = { bg: col, color: contrastInk(col) }
    el.style.background = paint.bg
    el.style.backgroundColor = ''
    el.style.color = paint.color
    el.style.setProperty('--ink', paint.color)
    el.style.borderColor = 'var(--line-ink)'
  }

  function renderStage() {
    if (!stage || !wires) return
    $$('.ce-node', stage).forEach(function (n) { n.remove() })
    clear(wires)
    if (!ed.list.length) {
      var p0 = document.createElementNS(SVGNS, 'path')
      p0.setAttribute('d', 'M0 0')
      wires.appendChild(p0)
      return
    }
    ensurePositions()
    ed.list.forEach(function (n, sidx) {
      var d = ed.depth[n.id] || 0
      var p = ed.pos[n.id]
      if (!p) return
      var cls = 'ce-node' + (d === 0 ? ' is-root' : d === 1 ? ' is-branch' : '') + (n.id === ed.selId ? ' is-node-sel' : '')
      var el = mk('div', cls)
      el.style.setProperty('--mv-i', String(Math.min(sidx, 12)))
      el.setAttribute('data-node-id', n.id)
      el.title = n.text || '（空）'
      el.style.left = p.x + 'px'
      el.style.top = p.y + 'px'
      el.style.width = p.w + 'px'
      el.style.height = p.h + 'px'
      if (n.fontSize) {
        var fs = Math.max(11, Math.min(24, Number(n.fontSize) || 14))
        el.style.fontSize = fs + 'px'
      }
      var col = colOf(n)
      if (col) paintNodeColor(el, col)
      if (d === 0) {
        var tx0 = mk('span', 'ce-txt', n.text || '（空）')
        if (n.fontSize) tx0.style.fontSize = (Number(n.fontSize) || 14) + 'px'
        el.appendChild(tx0)
      } else if (d === 1) {
        var b = mk('b'); b.textContent = n.text || '（空）'; el.appendChild(b)
        var cnt = mk('i', '', String((n.children || []).length)); el.appendChild(cnt)
      } else {
        var ty = String(n.type || 'text')
        if (TYPE_LABEL[ty] && ty !== 'text') {
          var tg = mk('span', 'ce-tag t-' + (ty === 'callout' ? 'note' : ty), TYPE_LABEL[ty])
          el.appendChild(tg)
        }
        var tx = mk('span', 'ce-txt', n.text || '（空）')
        if (n.fontSize) tx.style.fontSize = (Number(n.fontSize) || 14) + 'px'
        el.appendChild(tx)
      }
      stage.appendChild(el)
    })
    applyStageView()
    redrawWires()
  }

  function redrawWires() {
    if (!wires) return
    var keep = []
    ed.list.forEach(function (n) {
      if (!ed.parent[n.id]) return
      var a = ed.pos[ed.parent[n.id].id]
      var b = ed.pos[n.id]
      if (!a || !b) return
      var x1 = a.x + a.w, y1 = a.y + a.h / 2
      var x2 = b.x, y2 = b.y + b.h / 2
      if (b.x < a.x) { x1 = a.x; x2 = b.x + b.w }
      var dx = Math.max(26, Math.abs(x2 - x1) * 0.5)
      var c1x = x2 >= x1 ? x1 + dx : x1 - dx
      var c2x = x2 >= x1 ? x2 - dx : x2 + dx
      var d = 'M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' C' + c1x.toFixed(1) + ' ' + y1.toFixed(1) + ' ' + c2x.toFixed(1) + ' ' + y2.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1)
      keep.push({ d: d, sel: n.id === ed.selId })
    })
    clear(wires)
    if (!keep.length) {
      var p0 = document.createElementNS(SVGNS, 'path')
      p0.setAttribute('d', 'M0 0')
      wires.appendChild(p0)
      return
    }
    keep.forEach(function (k) {
      var p = document.createElementNS(SVGNS, 'path')
      p.setAttribute('d', k.d)
      if (k.sel) p.setAttribute('class', 'is-sel')
      wires.appendChild(p)
    })
  }

  /* ---------- 真实小地图：ed.pos / ed.list / ed.selId 直接映射到 758×670 画布坐标 ---------- */
  function appendMiniMeta(rightText) {
    if (!miniBox) return
    var meta = mk('div', 'ce-mini-meta')
    meta.appendChild(mk('span', 'ce-mini-t', '小地图'))
    meta.appendChild(mk('span', 'ce-mini-m', rightText))
    miniBox.appendChild(meta)
  }
  function renderMiniEmpty(text, ariaLabel, metaText) {
    if (!miniBox) return
    clear(miniBox)
    miniBox.classList.add('is-empty')
    miniBox.setAttribute('data-nodes', '0')
    miniBox.setAttribute('data-sel', ed.selId || '')
    miniBox.setAttribute('aria-label', ariaLabel || '画布缩略图')
    miniBox.appendChild(mk('div', 'ce-mini-empty', text))
    appendMiniMeta(metaText || '—')
  }
  function renderMini() {
    if (!miniBox) return
    var count = ed.list.length
    miniBox.removeAttribute('aria-hidden')
    if (!miniBox.getAttribute('role')) miniBox.setAttribute('role', 'img')
    miniBox.setAttribute('data-zoom', String(ed.zoom))
    miniBox.setAttribute('data-nodes', String(count))
    miniBox.setAttribute('data-sel', ed.selId || '')
    if (ed.openState === 'loading') { renderMiniEmpty('正在读取…', '正在读取画布缩略图', '—'); return }
    if (ed.openState === 'error') { renderMiniEmpty('读取失败', '画布缩略图不可用', '—'); return }
    if (ed.openState === 'empty' || !count || !ed.tree) {
      var noMap = ed.openState === 'empty'
      renderMiniEmpty(noMap ? '未打开画布' : '没有节点', noMap ? '当前未打开画布' : '当前画布没有节点', '0 节点 · ' + ed.zoom + '%')
      return
    }
    clear(miniBox)
    miniBox.classList.remove('is-empty')
    var minX = 0, minY = 0, maxX = 758, maxY = 670
    ed.list.forEach(function (n) {
      var p = ed.pos[n.id]
      if (!p) return
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x + p.w); maxY = Math.max(maxY, p.y + p.h)
    })
    var mpad = 24
    minX -= mpad; minY -= mpad; maxX += mpad; maxY += mpad
    var svg = svgEl('svg', {
      class: 'ce-mini-svg',
      viewBox: [minX, minY, maxX - minX, maxY - minY].map(function (v) { return Math.round(v) }).join(' '),
      preserveAspectRatio: 'xMidYMid meet',
      'aria-hidden': 'true'
    })
    svg.appendChild(svgEl('rect', { class: 'ce-mini-bg', x: minX + 2, y: minY + 2, width: Math.max(1, maxX - minX - 4), height: Math.max(1, maxY - minY - 4), rx: 18 }))
    ed.list.forEach(function (n) {
      var par = ed.parent[n.id]
      if (!par) return
      var a = ed.pos[par.id]
      var b = ed.pos[n.id]
      if (!a || !b) return
      var line = svgEl('line', {
        class: 'ce-mini-edge' + (n.id === ed.selId ? ' is-sel' : ''),
        x1: (a.x + a.w / 2).toFixed(1),
        y1: (a.y + a.h / 2).toFixed(1),
        x2: (b.x + b.w / 2).toFixed(1),
        y2: (b.y + b.h / 2).toFixed(1)
      })
      svg.appendChild(line)
    })
    ed.list.forEach(function (n) {
      var p = ed.pos[n.id]
      if (!p) return
      var d = ed.depth[n.id] || 0
      var cls = 'ce-mini-node' + (d === 0 ? ' is-root' : d === 1 ? ' is-branch' : '') + (n.id === ed.selId ? ' is-sel' : '')
      var rect = svgEl('rect', {
        class: cls,
        x: p.x.toFixed(1),
        y: p.y.toFixed(1),
        width: Math.max(1, p.w).toFixed(1),
        height: Math.max(1, p.h).toFixed(1),
        rx: Math.max(2, Math.min(14, p.h / 3)).toFixed(1)
      })
      svg.appendChild(rect)
    })
    miniBox.appendChild(svg)
    appendMiniMeta(count + ' 节点 · ' + ed.zoom + '%')
    var selected = ed.byId[ed.selId]
    var selTxt = selected ? '，已选中节点' : ''
    miniBox.setAttribute('aria-label', '当前画布小地图：' + count + ' 个节点' + selTxt + '，缩放 ' + ed.zoom + '%')
  }

  var textBox = $('.ce-text')
  var origFormula = null

  function setColorButtons(col) {
    var btns = $$('.ce-color')
    var matched = false
    btns.forEach(function (b) {
      var c = ''
      try { c = getComputedStyle(b).color } catch (e) { c = '' }
      var on = !!col && (c === col || b.getAttribute('aria-label') === col)
      if (on) matched = true
      b.classList.toggle('on', on)
      b.setAttribute('aria-pressed', on ? 'true' : 'false')
      var svg = $('svg', b)
      if (on && !svg) {
        var s = document.createElementNS(SVGNS, 'svg')
        s.setAttribute('class', 'ico'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none')
        s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2.4')
        s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round')
        var path = document.createElementNS(SVGNS, 'path'); path.setAttribute('d', 'm5 12.5 4.5 4.5L19 7')
        s.appendChild(path); b.appendChild(s)
      } else if (!on && svg) {
        svg.remove()
      }
    })
    if (!matched && btns.length) {
      btns.forEach(function (b) {
        if (b.getAttribute('aria-label') === '白' && !col) {
          b.classList.add('on'); b.setAttribute('aria-pressed', 'true')
        }
      })
    }
  }

  function renderInspector() {
    var inspPos = $('.ce-insp-h .ce-fld-v')
    var idt = $('.ce-insp-idt')
    var ids = $('.ce-insp-ids')
    var node = ed.byId[ed.selId] || null
    var idx = node ? ed.list.indexOf(node) : -1
    if (inspPos) {
      inspPos.textContent = node ? ((idx + 1) + ' / ' + ed.list.length) : '— / ' + ed.list.length
      setTip(inspPos, inspPos.textContent)
    }
    if (!node) {
      if (idt) { idt.textContent = '未选中节点'; setTip(idt, '未选中节点') }
      if (ids) { ids.textContent = '—'; setTip(ids, '') }
      if (textBox) { clear(textBox); textBox.textContent = ''; setTip(textBox, '') }
      $$('.ce-kv b').forEach(function (b) {
        var k = $('span', b.parentNode)
        if (k && textOf(k) === '挂载') b.textContent = ed.map ? (lessonIdsOf(ed.map).join('、') || '未挂载') : '—'
        else b.textContent = '—'
        setTip(b, b.textContent)
      })
      return
    }
    var d = ed.depth[node.id] || 0
    var type = String(node.type || 'text')
    var typeLabel = TYPE_LABEL[type] || '文字'
    var parent = ed.parent[node.id] || null
    var parentLabel = parent ? (parent.text || '（空）') : '根节点'
    var nodeText = node.text || '（空）'
    if (idt) { idt.textContent = nodeText; setTip(idt, nodeText) }
    if (ids) { ids.textContent = typeLabel + ' · ' + parentLabel; setTip(ids, ids.textContent) }

    var fieldType = null, fieldText = null, fieldColor = null, fieldSize = null
    $$('.ce-fld').forEach(function (f) {
      var k = textOf($('.ce-fld-k', f))
      var v = $('.ce-fld-v', f)
      if (k === '类型') fieldType = v
      else if (k === '文字') fieldText = v
      else if (k === '颜色') fieldColor = v
      else if (k === '字号') fieldSize = v
    })
    if (fieldType) { fieldType.textContent = typeLabel; setTip(fieldType, typeLabel) }
    if (fieldText) { fieldText.textContent = nodeText; setTip(fieldText, nodeText) }
    var col = colOf(node)
    if (fieldColor) {
      var cl = '默认'
      if (col) {
        var hit = $$('.ce-color').filter(function (b) {
          try { return getComputedStyle(b).color === col } catch (e) { return false }
        })[0]
        cl = hit ? (hit.getAttribute('aria-label') || '已选') : '自定义'
      }
      fieldColor.textContent = cl
      setTip(fieldColor, cl)
    }
    setColorButtons(col)
    $$('.ce-type').forEach(function (b) {
      var on = (b.getAttribute('aria-label') || b.getAttribute('title') || '') === typeLabel
      b.classList.toggle('on', on)
      b.setAttribute('aria-pressed', on ? 'true' : 'false')
    })
    var fs = Math.max(12, Math.min(24, Number(node.fontSize) || 14))
    if (fieldSize) { fieldSize.textContent = fs + ' px'; setTip(fieldSize, fs + ' px') }
    var steppB = $('.ce-stepp b'); if (steppB) steppB.textContent = String(fs)
    if (textBox) {
      setTip(textBox, node.text || '')
      if (document.activeElement !== textBox) {
        clear(textBox)
        var span = mk('span', 'ce-eq', node.text || '')
        textBox.appendChild(span)
      }
    }
    // kv
    var siblings = 0
    if (parent && Array.isArray(parent.children)) siblings = Math.max(0, parent.children.length - 1)
    var kids = Array.isArray(node.children) ? node.children.length : 0
    $$('.ce-kv').forEach(function (kv) {
      var k = textOf($('span', kv))
      var b = $('b', kv)
      if (!b) return
      if (k === '上级') b.textContent = parent ? (parent.text || '（空）') : '—'
      else if (k === '同级') b.textContent = String(siblings)
      else if (k === '子节点') b.textContent = String(kids)
      else if (k === '挂载') b.textContent = ed.map ? (lessonIdsOf(ed.map).join('、') || '未挂载') : '—'
      setTip(b, b.textContent)
    })
  }

  function renderMines() {
    if (!minesBox) return
    clear(minesBox)
    if (!ed.mines.length) {
      minesBox.appendChild(mk('a', 'ce-mine', '还没有画布'))
      var first = minesBox.firstChild
      if (first) first.setAttribute('href', 'canvas.html')
      return
    }
    ed.mines.slice(0, 8).forEach(function (m) {
      var cur = ed.map && String(ed.map.id) === String(m.id)
      var a = mk('a', 'ce-mine' + (cur ? ' on' : ''))
      a.href = 'canvasedit.html'
      a.setAttribute('data-map-id', String(m.id || ''))
      a.title = m.title || '未命名画布'
      if (cur) a.setAttribute('aria-current', 'page')
      var ic = mk('span', 'ce-mine-ic')
      ic.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9" width="6" height="6" rx="1.5"/><rect x="15" y="4" width="6" height="6" rx="1.5"/><rect x="15" y="14" width="6" height="6" rx="1.5"/><path d="M9 12h3M12 12V7h3M12 12v5h3"/></svg>'
      a.appendChild(ic)
      var tx = mk('span', 'ce-mine-tx')
      tx.appendChild(mk('span', 'ce-mine-t', m.title || '未命名画布'))
      tx.appendChild(mk('span', 'ce-mine-n', (m.nodes != null ? m.nodes + ' 节点' : '未打开')))
      a.appendChild(tx)
      minesBox.appendChild(a)
    })
    var secHeads = $$('.ce-sec-h')
    if (secHeads[0]) {
      var n0 = $('.ce-sec-n', secHeads[0])
      if (n0) n0.textContent = String(ed.mines.length)
    }
  }

  function renderAll() {
    ensurePositions()
    renderMeta()
    renderOutline()
    renderStage()
    renderMini()
    renderInspector()
    renderMines()
  }

  function selectNode(id, silent) {
    if (!ed.byId[id]) return
    if (ed.selId !== id && textBox && document.activeElement === textBox) {
      try { textBox.blur() } catch (e) { /* ignore */ }
    }
    ed.selId = id
    $$('.ce-oi', outline).forEach(function (r) {
      var on = r.getAttribute('data-node-id') === id
      r.classList.toggle('on', on)
      if (on) r.setAttribute('aria-current', 'true')
      else r.removeAttribute('aria-current')
    })
    $$('.ce-node', stage).forEach(function (n) { n.classList.toggle('is-node-sel', n.getAttribute('data-node-id') === id) })
    redrawWires()
    renderMini()
    renderInspector()
    if (!silent) {
      var n = ed.byId[id]
      toast('已选中节点：' + ((n && n.text) || '节点'))
    }
  }

  /* ---------- 历史 / 修改 ---------- */
  function snapshot() { return JSON.stringify(ed.tree) }
  function pushHistory(prev) {
    if (!prev) return
    ed.undo.push(prev)
    if (ed.undo.length > 60) ed.undo.shift()
    ed.redo.length = 0
    ed.dirty = true
    setSaveChip()
  }
  function mutate(fn) {
    if (ed.openState !== 'ok') { toast('先打开一张画布'); return }
    var prev = snapshot()
    var r = fn()
    if (r === false) return
    pushHistory(prev)
    reindex()
    renderAll()
  }
  function restore(json) {
    try {
      ed.tree = JSON.parse(json)
    } catch (e) { return false }
    reindex()
    if (!ed.byId[ed.selId]) ed.selId = ed.tree ? ed.tree.id : ''
    ensurePositions()
    renderAll()
    return true
  }
  function doUndo() {
    var prev = ed.undo.pop()
    if (!prev) { toast('没有可撤销的操作'); return }
    ed.redo.push(snapshot())
    if (restore(prev)) { ed.dirty = true; setSaveChip(); toast('已撤销') }
  }
  function doRedo() {
    var next = ed.redo.pop()
    if (!next) { toast('没有可重做的操作'); return }
    ed.undo.push(snapshot())
    if (restore(next)) { ed.dirty = true; setSaveChip(); toast('已重做') }
  }

  function addNode(kind) {
    var sel = ed.byId[ed.selId]
    if (!sel) { toast('先选中一个节点'); return }
    mutate(function () {
      var node = { id: nid(), text: kind === 'child' ? '新子节点' : '新节点', children: [] }
      if (kind === 'child' || !ed.parent[sel.id]) {
        sel.children = sel.children || []
        sel.children.push(node)
      } else {
        var p = ed.parent[sel.id]
        var idx = p.children.indexOf(sel)
        p.children.splice(idx + 1, 0, node)
      }
      var sp = ed.pos[sel.id] || { x: 200, y: 300 }
      node.x = Math.max(4, Math.min(758 - 176 - 4, sp.x + (kind === 'child' ? 160 : 40)))
      node.y = Math.max(4, Math.min(670 - 30 - 4, sp.y + (kind === 'child' ? 38 : 42)))
      ed.selId = node.id
      toast((kind === 'child' ? '已添加子节点：' : '已添加同级节点：') + node.text)
    })
  }
  function deleteSelected() {
    var sel = ed.byId[ed.selId]
    if (!sel) { toast('先选中要删除的节点'); return }
    var parent = ed.parent[sel.id]
    if (!parent) { toast('根节点不能删除'); return }
    mutate(function () {
      var arr = parent.children
      var idx = arr.indexOf(sel)
      if (idx >= 0) arr.splice(idx, 1)
      ed.selId = parent.id
      toast('已删除节点（可撤销）')
    })
  }

  /* ---------- 保存 / 读取 ---------- */
  function saveCanvas() {
    if (ed.openState !== 'ok' || !ed.map) { toast('还没有打开画布'); return }
    if (ed.saving) return
    ed.saving = true
    setSaveChip()
    var title = ed.map.title || (ed.tree && ed.tree.text) || '未命名画布'
    var payload = { map_id: ed.map.id, title: title, tree: ed.tree, src: ed.map.src || 'local' }
    V.api.tool('note_save', payload, { write: true, timeoutMs: 20000, signal: ed.ctrl ? ed.ctrl.signal : undefined }).then(function (res) {
      ed.saving = false
      if (ed.disposed) return
      if (!res.ok || !res.data) {
        setSaveChip()
        toast('保存失败：' + errText(res.error))
        return
      }
      if (res.data.map) ed.map = Object.assign({}, ed.map, res.data.map)
      ed.dirty = false
      renderMeta()
      setSaveChip()
      toast(res.data.say || '画布已保存')
      loadMines()
    }).catch(function (e) {
      ed.saving = false
      if (ed.disposed) return
      setSaveChip()
      console.warn('[v16data] note_save', e)
      toast('保存失败：' + String((e && e.message) || e || ''))
    })
  }

  function normalizeTree(raw, fallbackTitle) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { id: 'root', text: fallbackTitle || '未命名画布', children: [] }
    }
    if (!raw.text && !Array.isArray(raw.children)) {
      return { id: raw.id || 'root', text: fallbackTitle || '未命名画布', children: [], note: raw.note || '' }
    }
    return raw
  }

  function applyLoaded(map, tree, fromSave) {
    ed.map = map || {}
    ed.tree = normalizeTree(tree, ed.map.title)
    ed.selId = ed.tree.id
    ed.undo = []; ed.redo = []
    ed.dirty = !!fromSave
    ed.openState = 'ok'
    ed.mode = ed.mode || 'mind'
    reindex()
    layoutTree(ed.mode, false)
    ed.pos = {}
    ed.list.forEach(function (n) {
      var s = sizeOf(ed.depth[n.id] || 0)
      if (typeof n.x !== 'number' || !isFinite(n.x)) n.x = 16
      if (typeof n.y !== 'number' || !isFinite(n.y)) n.y = 16
      ed.pos[n.id] = { x: Number(n.x), y: Number(n.y), w: s.w, h: s.h }
    })
    // 首帧：没有坐标的节点用自动布局坐标（不标脏）
    ed.zoom = 100; ed.panX = 0; ed.panY = 0
    var zval0 = $('.ce-zval'); if (zval0) zval0.textContent = '100%'
    applyStageView()
    hideEmpty()
    renderAll()
    layer.dataset.v16Ready = 'ok'
    delete layer.dataset.v16Empty
  }

  function openError(msg, canRetry) {
    ed.openState = 'error'
    ed.map = null
    ed.tree = null
    reindex()
    layer.dataset.v16Ready = 'error'
    var actions = [{ label: '从画布库打开', primary: true, onClick: function () { V.go('canvas.html') } }]
    if (canRetry) actions.push({ label: '重试', onClick: function () { openFromParams(ed.params) } })
    showEmpty('error', '画布打开失败', msg, actions)
    renderMeta()
    renderOutline()
    renderStage()
    renderMini()
  }
  function openEmpty(title, text, extraActions) {
    ed.openState = 'empty'
    ed.map = null
    ed.tree = null
    reindex()
    layer.dataset.v16Ready = 'empty'
    layer.dataset.v16Empty = '1'
    var actions = (extraActions || []).concat([{ label: '从画布库打开', primary: true, onClick: function () { V.go('canvas.html') } }])
    showEmpty('data', title, text, actions)
    renderMeta()
    renderOutline()
    renderStage()
    renderMini()
    renderMines()
  }

  function openMapById(mapId, opts) {
    opts = opts || {}
    var my = ++ed.seq
    if (ed.ctrl) { try { ed.ctrl.abort() } catch (e) { /* ignore */ } }
    ed.ctrl = new AbortController()
    var sig = ed.ctrl.signal
    ed.openState = 'loading'
    layer.dataset.v16Ready = ''
    delete layer.dataset.v16Ready
    showEmpty('data', '正在读取画布…', '')
    renderMini()
    V.api.tool('note_open', { map_id: mapId }, { signal: sig, timeoutMs: 15000 }).then(function (res) {
      if (ed.disposed || my !== ed.seq) return
      if (!res.ok || !res.data) {
        openError(errText(res.error), true)
        return
      }
      var d = res.data
      applyLoaded(d.map || { id: mapId }, d.tree, false)
    }).catch(function (e) {
      if (ed.disposed || my !== ed.seq) return
      console.warn('[v16data] note_open', e)
      openError(String((e && e.message) || e || ''), true)
    })
  }

  function openLesson(lessonId, src, srcId) {
    var my = ++ed.seq
    if (ed.ctrl) { try { ed.ctrl.abort() } catch (e) { /* ignore */ } }
    ed.ctrl = new AbortController()
    var sig = ed.ctrl.signal
    ed.openState = 'loading'
    showEmpty('data', '正在读取画布…', '')
    renderMini()
    var args = { lesson_id: lessonId, src: src || 'local' }
    if (srcId) args.src_id = srcId
    V.api.tool('note_load', args, { signal: sig, timeoutMs: 15000 }).then(function (res) {
      if (ed.disposed || my !== ed.seq) return
      if (!res.ok || !res.data) { openError(errText(res.error), true); return }
      var d = res.data
      if (!d.exists) {
        openEmpty('这一讲还没有画布', '可以新建一张空白画布，或去画布库挑一张。', [{
          label: '新建空白画布', onClick: function () { createBlank(lessonId) }
        }])
        return
      }
      applyLoaded(d.map || {}, d.tree, false)
    }).catch(function (e) {
      if (ed.disposed || my !== ed.seq) return
      console.warn('[v16data] note_load', e)
      openError(String((e && e.message) || e || ''), true)
    })
  }

  function createBlank(lessonId) {
    if (ed.busy) return
    ed.busy = true
    toast('正在新建空白画布…')
    var srcId = 'new-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
    var tree = { id: 'root', text: '新画布', children: [] }
    V.api.tool('note_save', { lesson_id: lessonId || 'free', src: 'local', src_id: srcId, title: '新画布', tree: tree }, { write: true, timeoutMs: 20000 }).then(function (res) {
      ed.busy = false
      if (ed.disposed) return
      if (!res.ok || !res.data || !res.data.map) { toast('新建失败：' + errText(res.error)); return }
      applyLoaded(res.data.map, tree, true)
      toast(res.data.say || '空白画布已保存')
      loadMines()
    }).catch(function (e) {
      ed.busy = false
      if (ed.disposed) return
      console.warn('[v16data] create blank', e)
      toast('新建失败：' + String((e && e.message) || e || ''))
    })
  }

  function loadMines() {
    V.api.tool('note_list', { limit: 20 }, { timeoutMs: 15000 }).then(function (res) {
      if (ed.disposed) return
      if (!res.ok || !res.data) return
      ed.mines = Array.isArray(res.data.maps) ? res.data.maps : []
      ed.minesLoaded = true
      renderMines()
      renderMeta()
    }).catch(function (e) { /* 非致命：侧栏列表读不到不阻塞编辑 */ })
  }

  function openFromParams(params) {
    ed.params = params || {}
    var p = ed.params
    if (p.map_id) { openMapById(p.map_id); return }
    if (p.lesson_id) { openLesson(p.lesson_id, p.src, p.src_id); return }
    // 没带参数：先看当前讲次有没有画布；没有就提示去画布库
    var my = ++ed.seq
    V.api.tool('get_current_lesson', {}, { timeoutMs: 10000 }).then(function (res) {
      if (ed.disposed || my !== ed.seq) return
      var d = res && res.ok ? res.data : null
      var les = d && d.lesson ? d.lesson : null
      if (les && les.id) { openLesson(les.id); return }
      openEmpty('还没有打开画布', '从画布库打开一张，或先在课堂里选一讲再回来。')
    }).catch(function () {
      if (ed.disposed || my !== ed.seq) return
      openEmpty('还没有打开画布', '从画布库打开一张，或先在课堂里选一讲再回来。')
    })
  }

  function bootstrap() {
    var base = V.getBase()
    var berr = V.baseError
    if (berr || !base) {
      ed.openState = 'error'
      layer.dataset.v16Ready = 'error'
      showEmpty('error', '画布编辑器读取失败', errText(berr || { kind: 'business', message: '首屏数据为空' }), [{
        label: '重试', primary: true, onClick: function () {
          V.invalidate('base')
          V.api.base({ force: true }).then(function () { bootstrap() })
        }
      }])
      renderMini()
      return
    }
    var ws = V.ws && V.ws.current ? V.ws.current() : null
    if (!ws) {
      ed.base = base; ed.ws = null; ed.openState = 'empty'
      layer.dataset.v16Ready = 'empty'
      showEmpty('ws', '还没有工作区', '先新建一个工作区，再挂上科目开始学习。')
      renderMini()
      return
    }
    ed.base = base
    ed.ws = ws
    loadMines()
    openFromParams(ed.params)
  }

  /* ---------- 编辑动作 ---------- */
  function onOutlineClick(e) {
    var row = e.target && e.target.closest ? e.target.closest('.ce-oi') : null
    if (!row) return
    var id = row.getAttribute('data-node-id')
    if (id) selectNode(id)
  }
  if (outline) {
    outline.addEventListener('click', onOutlineClick)
    outline.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return
      var row = e.target && e.target.closest ? e.target.closest('.ce-oi') : null
      if (!row) return
      e.preventDefault()
      var id = row.getAttribute('data-node-id')
      if (id) selectNode(id)
    })
  }

  if (stage) {
    stage.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return
      var nodeEl = e.target && e.target.closest ? e.target.closest('.ce-node') : null
      if (!nodeEl) {
        /* 空白处拖动 = 平移视口（放大后可拖到画布各边；节点拖动范围始终是整张 758×670 画布） */
        if (e.target && e.target.closest && e.target.closest('.ce-zoom, .ce-mini')) return
        ed.pan = { id: e.pointerId, sx: e.clientX, sy: e.clientY, px: ed.panX || 0, py: ed.panY || 0 }
        try { stage.setPointerCapture(e.pointerId) } catch (err) { /* ignore */ }
        stage.classList.add('is-panning')
        e.preventDefault()
        return
      }
      var id = nodeEl.getAttribute('data-node-id')
      var node = ed.byId[id]
      if (!node) return
      if (ed.selId !== id) selectNode(id, true)
      var p = ed.pos[id] || { x: Number(node.x) || 0, y: Number(node.y) || 0, w: 150, h: 32 }
      ed.drag = {
        id: e.pointerId, nodeId: id, el: nodeEl,
        sx: e.clientX, sy: e.clientY, ox: p.x, oy: p.y, w: p.w, h: p.h,
        scale: stageScale() || 1, moved: false, prev: snapshot()
      }
      try { nodeEl.setPointerCapture(e.pointerId) } catch (err) { /* ignore */ }
      nodeEl.classList.add('is-dragging')
      e.preventDefault()
    })
    stage.addEventListener('pointermove', function (e) {
      var pan = ed.pan
      if (pan && e.pointerId === pan.id) {
        ed.panX = pan.px + (e.clientX - pan.sx)
        ed.panY = pan.py + (e.clientY - pan.sy)
        clampPan()
        applyStageView()
        return
      }
      var d = ed.drag
      if (!d || e.pointerId !== d.id) return
      var dx = (e.clientX - d.sx) / d.scale
      var dy = (e.clientY - d.sy) / d.scale
      if (!d.moved && Math.abs(dx) + Math.abs(dy) < 3) return
      d.moved = true
      var bnd = dragBounds(d.w, d.h)
      var nx = Math.max(bnd.minX, Math.min(bnd.maxX, d.ox + dx))
      var ny = Math.max(bnd.minY, Math.min(bnd.maxY, d.oy + dy))
      var node = ed.byId[d.nodeId]
      if (!node) return
      node.x = Math.round(nx * 10) / 10
      node.y = Math.round(ny * 10) / 10
      if (!ed.pos[d.nodeId]) ed.pos[d.nodeId] = { x: 0, y: 0, w: d.w, h: d.h }
      ed.pos[d.nodeId].x = node.x
      ed.pos[d.nodeId].y = node.y
      d.el.style.left = node.x + 'px'
      d.el.style.top = node.y + 'px'
      redrawWires()
      renderMini()
    })
    function endDrag(e) {
      var pan = ed.pan
      if (pan && (!e || e.pointerId === undefined || e.pointerId === pan.id)) {
        ed.pan = null
        stage.classList.remove('is-panning')
      }
      var d = ed.drag
      if (!d || (e && e.pointerId !== undefined && e.pointerId !== d.id)) return
      ed.drag = null
      d.el.classList.remove('is-dragging')
      if (d.moved) {
        pushHistory(d.prev)
        setSaveChip()
        toast('已移动节点：' + ((ed.byId[d.nodeId] && ed.byId[d.nodeId].text) || '节点'))
      }
    }
    stage.addEventListener('pointerup', endDrag)
    stage.addEventListener('pointercancel', endDrag)
  }

  /* 文字编辑 */
  if (textBox) {
    textBox.setAttribute('contenteditable', 'true')
    textBox.setAttribute('spellcheck', 'false')
    textBox.setAttribute('role', 'textbox')
    textBox.setAttribute('aria-label', '节点文字')
    textBox.addEventListener('focus', function () {
      ed.editSnap = snapshot()
      ed.editId = ed.selId
    })
    textBox.addEventListener('input', function () {
      var node = ed.byId[ed.selId]
      if (!node) return
      var raw = (textBox.textContent || '').replace(/[\r\n]+/g, ' ')
      if (raw.length > 200) raw = raw.slice(0, 200)
      node.text = raw
      var row = $('.ce-oi[data-node-id="' + String(node.id).replace(/"/g, '\\"') + '"] .ce-oi-t', outline)
      if (row) row.textContent = raw || '（空）'
      var el = $('.ce-node[data-node-id="' + String(node.id).replace(/"/g, '\\"') + '"]', stage)
      if (el) {
        var tx = $('.ce-txt', el) || $('b', el)
        if (tx) tx.textContent = raw || '（空）'
      }
      if (!ed.dirty) { ed.dirty = true; setSaveChip() }
      var idt = $('.ce-insp-idt'); if (idt) { idt.textContent = raw || '（空）'; setTip(idt, raw || '（空）') }
      var fieldText = null
      $$('.ce-fld').forEach(function (f) { if (textOf($('.ce-fld-k', f)) === '文字') fieldText = $('.ce-fld-v', f) })
      if (fieldText) { fieldText.textContent = raw || '（空）'; setTip(fieldText, raw || '（空）') }
      if (textBox) setTip(textBox, raw || '')
    })
    function commitEdit() {
      var node = ed.byId[ed.editId || ed.selId]
      if (!node) return
      if (ed.editSnap && snapshot() !== ed.editSnap) {
        pushHistory(ed.editSnap)
        ed.editSnap = ''
      }
    }
    textBox.addEventListener('blur', commitEdit)
    textBox.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault()
        textBox.blur()
        toast('节点文字已更新')
      }
    })
  }

  /* 类型 / 颜色 / 字号 */
  $$('.ce-type').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var node = ed.byId[ed.selId]
      if (!node) { toast('先选中一个节点'); return }
      var label = btn.getAttribute('aria-label') || btn.getAttribute('title') || '文字'
      var ty = LABEL_TYPE[label] || 'text'
      if (String(node.type || 'text') === ty) return
      mutate(function () { node.type = ty; toast('节点类型改为：' + label) })
    })
  })
  $$('.ce-color').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var node = ed.byId[ed.selId]
      if (!node) { toast('先选中一个节点'); return }
      var label = btn.getAttribute('aria-label') || '颜色'
      var col = ''
      try { col = getComputedStyle(btn).color } catch (e) { col = '' }
      mutate(function () { node.col = col; toast('节点颜色：' + label) })
    })
  })
  var stepp = $('.ce-stepp')
  if (stepp) {
    var sBtns = $$('button', stepp)
    function stepSize(delta) {
      var node = ed.byId[ed.selId]
      if (!node) { toast('先选中一个节点'); return }
      var cur = Math.max(12, Math.min(24, Number(node.fontSize) || 14))
      var next = Math.max(12, Math.min(24, cur + delta))
      if (next === cur) return
      mutate(function () { node.fontSize = next; toast('字号：' + next + ' px') })
    }
    if (sBtns[0]) sBtns[0].addEventListener('click', function () { stepSize(-1) })
    if (sBtns[1]) sBtns[1].addEventListener('click', function () { stepSize(1) })
  }

  /* 版面 / 整理 */
  var segBtns = $$('.ce-seg-a')
  var MODE_BY_LABEL = { '导图': 'mind', '纵向': 'vert', '放射': 'radial' }
  function applyLayout(mode, label) {
    if (ed.openState !== 'ok') { toast('先打开一张画布'); return }
    mutate(function () {
      ed.mode = mode
      layoutTree(mode, true)
      toast('版面：' + (label || mode))
    })
  }
  segBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      segBtns.forEach(function (b) {
        var on = b === btn
        b.classList.toggle('on', on)
        if (on) b.setAttribute('aria-pressed', 'true')
        else b.setAttribute('aria-pressed', 'false')
      })
      var label = textOf(btn)
      var mode = MODE_BY_LABEL[label] || 'mind'
      if (ed.openState === 'ok') applyLayout(mode, label)
    })
  })

  /* 缩放 */
  var zoomBox = $('.ce-zoom')
  function setZoom(z) {
    z = Math.max(50, Math.min(200, z))
    ed.zoom = z
    ed.panX = 0; ed.panY = 0
    var zval = $('.ce-zval'); if (zval) zval.textContent = z + '%'
    applyStageView()
    renderMini()
  }
  if (zoomBox) {
    var zbtns = $$('.ce-zbtn', zoomBox)
    if (zbtns[0]) zbtns[0].addEventListener('click', function () { setZoom(ed.zoom - 10) })
    if (zbtns[1]) zbtns[1].addEventListener('click', function () { setZoom(ed.zoom + 10) })
    if (zbtns[2]) zbtns[2].addEventListener('click', function () { setZoom(100) })
  }

  /* 全屏 */
  function toggleFull() {
    if (!board) return
    var on = board.classList.toggle('is-full')
    var pg = board.closest ? board.closest('.page') : null
    if (pg) pg.classList.toggle('ce-full', on)
    var btn = $('.ce-ibtn[aria-label="全屏"]')
    if (btn) btn.setAttribute('aria-pressed', on ? 'true' : 'false')
    toast(on ? '已进入全屏预览（再点退出）' : '已退出全屏预览')
  }

  /* 顶部按钮 */
  $$('.ce-ibtn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var label = btn.getAttribute('aria-label') || ''
      if (label === '撤销') doUndo()
      else if (label === '重做') doRedo()
      else if (label === '全屏') toggleFull()
    })
  })

  /* 导出 */
  function buildSvg(scale) {
    ensurePositions()
    var S = scale || 1
    var W = 758 * S, H = 670 * S
    var out = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 758 670">'
    out += '<rect x="0" y="0" width="758" height="670" fill="#FBF8F1"/>'
    ed.list.forEach(function (n) {
      var par = ed.parent[n.id]
      if (!par) return
      var a = ed.pos[par.id], b = ed.pos[n.id]
      if (!a || !b) return
      var x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2
      if (b.x < a.x) { x1 = a.x; x2 = b.x + b.w }
      var dx = Math.max(26, Math.abs(x2 - x1) * 0.5)
      var c1x = x2 >= x1 ? x1 + dx : x1 - dx
      var c2x = x2 >= x1 ? x2 - dx : x2 + dx
      out += '<path d="M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' C' + c1x.toFixed(1) + ' ' + y1.toFixed(1) + ' ' + c2x.toFixed(1) + ' ' + y2.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1) + '" fill="none" stroke="#97A0AF" stroke-width="1.75" stroke-linecap="round"/>'
    })
    ed.list.forEach(function (n) {
      var p = ed.pos[n.id]
      if (!p) return
      var d = ed.depth[n.id] || 0
      var fill = d === 0 ? '#182233' : (d === 1 ? '#DCEBFF' : '#FFFFFF')
      var stroke = esc(n.col || '#182233')
      var color = d === 0 ? '#FBF8F1' : (d === 1 ? '#1E4E8C' : '#182233')
      var fs = Math.max(11, Math.min(24, Number(n.fontSize) || (d === 0 ? 16 : 13)))
      out += '<rect x="' + p.x.toFixed(1) + '" y="' + p.y.toFixed(1) + '" width="' + p.w + '" height="' + p.h + '" rx="10" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2"/>'
      out += '<text x="' + (p.x + p.w / 2).toFixed(1) + '" y="' + (p.y + p.h / 2 + fs / 3).toFixed(1) + '" text-anchor="middle" font-family="sans-serif" font-size="' + fs + '" font-weight="700" fill="' + color + '">' + esc(n.text || '') + '</text>'
    })
    out += '</svg>'
    return out
  }

  function downloadBlob(name, content, mime) {
    var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' })
    var a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(function () { try { URL.revokeObjectURL(a.href) } catch (e) { /* ignore */ } }, 2000)
  }
  function treeToMd(title, tree) {
    var lines = ['# ' + (title || '画布'), '']
    function walk(n, depth) {
      lines.push('  '.repeat(depth) + '- ' + (n.text || ''))
      ;(n.children || []).forEach(function (c) { walk(c, depth + 1) })
    }
    walk(tree, 0)
    return lines.join('\n') + '\n'
  }
  function treeToTxt(title, tree) {
    var lines = [title || '画布', '']
    function walk(n, depth) {
      lines.push('  '.repeat(depth) + (n.text || ''))
      ;(n.children || []).forEach(function (c) { walk(c, depth + 1) })
    }
    walk(tree, 0)
    return lines.join('\n') + '\n'
  }
  function treeToOpml(title, tree) {
    function walk(n, ind) {
      var s = ind + '<outline text="' + esc(n.text || '') + '"'
      if (n.children && n.children.length) {
        return s + '>\n' + n.children.map(function (c) { return walk(c, ind + '  ') }).join('\n') + '\n' + ind + '</outline>'
      }
      return s + '/>'
    }
    return '<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n<head><title>' + esc(title || '画布') + '</title></head>\n<body>\n' + walk(tree, '  ') + '\n</body>\n</opml>\n'
  }
  function safeName() {
    return String((ed.map && ed.map.title) || (ed.tree && ed.tree.text) || 'canvas').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60)
  }
  function exportFile(fmt) {
    if (ed.openState !== 'ok' || !ed.tree) { toast('还没有可导出的画布'); return }
    if (fmt === 'JSON') {
      downloadBlob(safeName() + '.json', JSON.stringify({ title: (ed.map && ed.map.title) || '', tree: ed.tree }, null, 2), 'application/json')
      toast('已导出 JSON · ' + ed.list.length + ' 个节点')
    } else if (fmt === 'MD') {
      downloadBlob(safeName() + '.md', treeToMd((ed.map && ed.map.title) || '', ed.tree), 'text/markdown;charset=utf-8')
      toast('已导出 MD · ' + ed.list.length + ' 个节点')
    } else if (fmt === '文本') {
      downloadBlob(safeName() + '.txt', treeToTxt((ed.map && ed.map.title) || '', ed.tree), 'text/plain;charset=utf-8')
      toast('已导出 文本 · ' + ed.list.length + ' 个节点')
    } else if (fmt === 'OPML') {
      downloadBlob(safeName() + '.opml', treeToOpml((ed.map && ed.map.title) || '', ed.tree), 'text/x-opml;charset=utf-8')
      toast('已导出 OPML · ' + ed.list.length + ' 个节点')
    } else if (fmt === 'SVG') {
      downloadBlob(safeName() + '.svg', buildSvg(1), 'image/svg+xml;charset=utf-8')
      toast('已导出 SVG · ' + ed.list.length + ' 个节点')
    } else if (fmt === 'PNG') {
      var svg = buildSvg(2)
      var url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      var img = new Image()
      img.onload = function () {
        try {
          var c = document.createElement('canvas')
          c.width = 758 * 2; c.height = 670 * 2
          var ctx = c.getContext('2d')
          ctx.drawImage(img, 0, 0, c.width, c.height)
          var png = c.toDataURL('image/png')
          var a = document.createElement('a')
          a.href = png
          a.download = safeName() + '.png'
          document.body.appendChild(a); a.click(); a.remove()
          toast('已导出 PNG · ' + ed.list.length + ' 个节点')
        } catch (e) {
          toast('导出 PNG 失败：' + String((e && e.message) || e || ''))
        }
      }
      img.onerror = function () { toast('导出 PNG 失败：浏览器无法渲染 SVG') }
      img.src = url
    }
  }
  $$('.ce-fmt').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation()
      exportFile(textOf(btn))
    })
  })

  /* 导入 MD */
  function importMd() {
    if (ed.openState !== 'ok') { toast('先打开一张画布'); return }
    var text = ''
    try { text = window.prompt('粘贴 Markdown（# 标题 / 缩进列表）', '') || '' } catch (e) { text = '' }
    if (!text.trim()) { toast('没有粘贴内容'); return }
    V.api.tool('note_from_md', { text: text, title: (ed.map && ed.map.title) || '导入的导图' }, { timeoutMs: 15000 }).then(function (res) {
      if (ed.disposed) return
      if (!res.ok || !res.data || !res.data.tree) { toast('导入 MD 失败：' + errText(res.error)); return }
      var d = res.data
      mutate(function () {
        ed.tree = d.tree
        ed.selId = ed.tree.id || 'root'
        ed.mode = 'mind'
        reindex()
        layoutTree('mind', true)
        toast((d.note || ('已导入 ' + (d.nodes || 0) + ' 个节点')) + '（尚未保存，记得点保存）')
      })
    }).catch(function (e) {
      if (ed.disposed) return
      console.warn('[v16data] note_from_md', e)
      toast('导入 MD 失败：' + String((e && e.message) || e || ''))
    })
  }

  /* 截图入库：把当前导图渲染成 PNG 调 shot_save */
  function shotCurrent() {
    if (ed.openState !== 'ok' || !ed.tree) { toast('先打开一张画布'); return }
    var svg = buildSvg(2)
    var url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    var img = new Image()
    img.onload = function () {
      try {
        var c = document.createElement('canvas')
        c.width = 758 * 2; c.height = 670 * 2
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
        var png = c.toDataURL('image/png')
        var lessons = lessonIdsOf(ed.map)
        var lessonId = lessons[0] || null
        var subject = lessonId ? String(lessonId).split('-')[0] : 'free'
        toast('正在存进截图库…')
        V.api.tool('shot_save', {
          data: png, subject: subject, lesson_id: lessonId,
          title: ((ed.map && ed.map.title) || '画布') + ' · 导图',
          w: 758 * 2, h: 670 * 2, tag: 'canvas', origin: 'canvas'
        }, { write: true, timeoutMs: 30000 }).then(function (res) {
          if (ed.disposed) return
          if (!res.ok || !res.data) { toast('截图入库失败：' + errText(res.error)); return }
          toast(res.data.say || '截图已存进素材库')
        }).catch(function (e) {
          if (ed.disposed) return
          console.warn('[v16data] shot_save', e)
          toast('截图入库失败：' + String((e && e.message) || e || ''))
        })
      } catch (e) {
        toast('截图失败：' + String((e && e.message) || e || ''))
      }
    }
    img.onerror = function () { toast('截图失败：浏览器无法渲染 SVG') }
    img.src = url
  }

  /* 素材面板：真实 shot_list，点一张插入图片节点 */
  function closePicker() {
    if (ed.picker && ed.picker.parentNode) ed.picker.parentNode.removeChild(ed.picker)
    ed.picker = null
    document.removeEventListener('keydown', onPickerKey, true)
  }
  function onPickerKey(e) { if (e.key === 'Escape') { e.preventDefault(); closePicker() } }
  function openPicker() {
    if (ed.openState !== 'ok') { toast('先打开一张画布'); return }
    if (ed.picker) { closePicker(); return }
    var lessons = lessonIdsOf(ed.map)
    var args = { limit: 40 }
    if (lessons.length) args.lesson_id = lessons[0]
    toast('正在读取素材库…')
    V.api.tool('shot_list', args, { timeoutMs: 15000 }).then(function (res) {
      if (ed.disposed) return
      if (!res.ok || !res.data) { toast('素材读取失败：' + errText(res.error)); return }
      var shots = Array.isArray(res.data.shots) ? res.data.shots : []
      var host = board || page
      var pop = mk('div', 'ce-picker')
      pop.setAttribute('role', 'dialog')
      pop.setAttribute('aria-label', '素材库')
      var head = mk('div', 'ce-picker-h')
      head.appendChild(mk('b', '', '素材库（本讲 ' + shots.length + ' 张）'))
      var x = mk('button', 'ce-picker-x btn btn-sec', '关闭'); x.type = 'button'
      x.addEventListener('click', closePicker)
      head.appendChild(x)
      pop.appendChild(head)
      var list = mk('div', 'ce-picker-list')
      if (!shots.length) {
        list.appendChild(mk('div', 'ce-picker-empty', '这一讲还没有截图素材'))
      } else {
        shots.forEach(function (shot) {
          var item = mk('button', 'ce-picker-item'); item.type = 'button'
          var img = mk('img'); img.alt = ''; img.loading = 'lazy'
          var f = String(shot.file || '').replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/')
          img.src = '/shots/thumb/' + f + '?w=240'
          item.appendChild(img)
          item.appendChild(mk('span', '', shot.title || '未命名截图'))
          item.addEventListener('click', function () {
            var sel = ed.byId[ed.selId]
            var target = sel || ed.tree
            if (!target) return
            mutate(function () {
              var node = { id: nid(), text: shot.title || '图片', type: 'image', note: '/shots/' + f, children: [] }
              target.children = target.children || []
              target.children.push(node)
              var sp = ed.pos[target.id] || { x: 200, y: 300 }
              node.x = Math.max(4, Math.min(758 - 176 - 4, sp.x + 160))
              node.y = Math.max(4, Math.min(670 - 30 - 4, sp.y + 38))
              ed.selId = node.id
              toast('已插入图片节点：' + node.text + '（记得保存）')
            })
            closePicker()
          })
          list.appendChild(item)
        })
      }
      pop.appendChild(list)
      host.appendChild(pop)
      ed.picker = pop
      document.addEventListener('keydown', onPickerKey, true)
    }).catch(function (e) {
      if (ed.disposed) return
      console.warn('[v16data] shot_list', e)
      toast('素材读取失败：' + String((e && e.message) || e || ''))
    })
  }

  /* 工具栏按钮 */
  $$('.ce-tbtn').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      var label = textOf(btn)
      if (label === '导入 MD') importMd()
      else if (label === '截图') shotCurrent()
      else if (label === '素材') openPicker()
      else if (label === '整理') {
        if (ed.openState === 'ok') applyLayout(ed.mode, '整理')
        else toast('先打开一张画布')
      } else if (label === '子节点') addNode('child')
      else if (label === '同级') addNode('sibling')
      else if (label === '删除') deleteSelected()
    })
  })

  /* 我的画布切换 */
  if (minesBox) {
    minesBox.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('.ce-mine') : null
      if (!a) return
      e.preventDefault()
      var id = a.getAttribute('data-map-id')
      if (!id) { V.go('canvas.html'); return }
      if (ed.map && String(ed.map.id) === String(id)) return
      if (ed.dirty) {
        var ok = false
        try { ok = window.confirm('当前画布有未保存修改，切换会丢弃这些修改。继续吗？') } catch (err) { ok = false }
        if (!ok) return
      }
      ed.params = { map_id: id }
      openMapById(id)
    })
  }

  /* 保存 chip / 快捷键 / 挂载链接 */
  var saveChip = $('.ce-chip-save')
  if (saveChip) {
    saveChip.style.cursor = 'pointer'
    saveChip.setAttribute('role', 'button')
    saveChip.setAttribute('tabindex', '0')
    saveChip.addEventListener('click', saveCanvas)
    saveChip.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); saveCanvas() }
    })
  }
  function onWinKey(e) {
    if (!(e.ctrlKey || e.metaKey) || (e.key !== 's' && e.key !== 'S')) return
    if (String(window.__v16File || '').toLowerCase() !== F) return
    e.preventDefault()
    saveCanvas()
  }
  window.addEventListener('keydown', onWinKey)
  var pinLink = $('.ce-pin')
  if (pinLink) {
    pinLink.addEventListener('click', function (e) {
      var lessons = lessonIdsOf(ed.map)
      if (!lessons.length) return
      e.preventDefault()
      V.go('classroom.html', { lesson_id: lessons[0] })
    })
  }

  /* ---------- 清理 / 事件绑定 ---------- */
  function cleanup() {
    ed.disposed = true
    closePicker()
    if (ed.ctrl) { try { ed.ctrl.abort() } catch (e) { /* ignore */ } }
    window.removeEventListener('keydown', onWinKey)
  }
  layer.addEventListener('v16:dispose', cleanup)
  var offWs = null
  try {
    offWs = V.events.on('ws-changed', function () {
      if (ed.disposed || layer.__v16BridgeStarted) return
      ed.mines = []; ed.minesLoaded = false; ed.map = null; ed.tree = null
      bootstrap()
    })
  } catch (e) { /* ignore */ }
  layer.addEventListener('v16:dispose', function () { if (offWs) { try { offWs() } catch (e) { /* ignore */ } } })

  /* 首帧清演示数据；占位的 .ce-oi / .ce-wires path 保留给 COVER 动效钩子 */
  clearDemo()
  stage && stage.style.removeProperty('zoom')
  ed.params = readParams()
  if (ed.params.map_id || ed.params.lesson_id) {
    showEmpty('data', '正在读取画布…', '')
  } else {
    showEmpty('data', '正在读取画布…', '')
  }

  function boot() {
    return V.ready.then(function () {
      if (ed.disposed || String(window.__v16File || '').toLowerCase() !== F) return
      /* 同屏带参 reload / 重试：重读一次参数（桥接层会先把 ctx.params 写进 sessionStorage） */
      var np = readParams()
      if (np && (np.map_id || np.lesson_id)) ed.params = np
      bootstrap()
    })
  }
  layer.__v16IntBoot = boot
  boot()
})()
