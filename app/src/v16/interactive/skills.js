/* skills · 技能中心：/api/skills 真实列表 + /api/skills/{name} 正文（Markdown 安全分节渲染） */
(function () {
  'use strict'
  var F = 'skills.html'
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
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild) }

  /* ---------- 轻提示（沿用 responsive/skills.css 的 .v16-note 样式） ---------- */
  var note = null
  var noteTimer = 0
  function toast(msg) {
    if (!note || !note.isConnected) {
      note = mk('div', 'v16-note')
      note.setAttribute('role', 'status')
      note.setAttribute('aria-live', 'polite')
      var stage = layer.querySelector('.stage') || layer
      stage.appendChild(note)
    }
    note.textContent = msg
    note.classList.add('on')
    window.clearTimeout(noteTimer)
    noteTimer = window.setTimeout(function () { if (note) note.classList.remove('on') }, 1800)
  }

  var grid = $('.sk-grid')
  var statusHost = mk('div', 'sk-status')
  statusHost.style.display = 'none'
  if (grid && grid.parentNode) grid.parentNode.insertBefore(statusHost, grid)

  var state = { items: [], detail: {}, sel: '', seq: 0, disposed: false, ctrl: null }
  var detailReq = 0

  function setStatus(kind, title, text, actions) {
    clearNode(statusHost)
    statusHost.style.display = ''
    if (kind === 'loading') {
      statusHost.appendChild(mk('div', 'v16-loading', title || '正在读取技能…'))
      return
    }
    var box = mk('div', 'v16-empty ' + (kind === 'error' ? 'v16-empty-error' : 'v16-empty-data'))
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
    statusHost.appendChild(box)
  }

  function fmtErr(err) {
    try { return V.ui && V.ui.errorText ? V.ui.errorText(err) : ((err && err.message) || '加载失败') }
    catch (e) { return (err && err.message) || '加载失败' }
  }

  /* ---------- 真实数据 ---------- */
  function loadList() {
    var my = ++state.seq
    if (state.ctrl) { try { state.ctrl.abort() } catch (e) { /* ignore */ } }
    state.ctrl = new AbortController()
    if (grid) grid.style.display = 'none'
    setStatus('loading', '正在读取技能…')
    delete layer.dataset.v16Ready
    delete layer.dataset.v16Empty
    V.api.get('/api/skills', { signal: state.ctrl.signal, timeoutMs: 15000 }).then(function (res) {
      if (state.disposed || my !== state.seq) return
      if (!res.ok || !res.data) {
        layer.dataset.v16Ready = 'error'
        setStatus('error', '技能列表读取失败', fmtErr(res.error), [{ label: '重试', primary: true, onClick: loadList }])
        return
      }
      var items = res.data && Array.isArray(res.data.items) ? res.data.items : []
      state.items = items
      state.detail = {}
      var bytes = 0
      items.forEach(function (it) { bytes += Number(it && it.bytes) || 0 })
      var meta = $('.ph-meta')
      if (meta) meta.textContent = 'skills/ · ' + items.length + ' 个技能' + (items.length ? ' · ' + bytes + ' 字节' : '')
      if (!items.length) {
        layer.dataset.v16Ready = 'empty'
        layer.dataset.v16Empty = '1'
        setStatus('data', '还没有技能', '在 skills/ 目录下放一个带 frontmatter 的 SKILL.md，这里就会列出来。')
        return
      }
      statusHost.style.display = 'none'
      if (grid) { grid.hidden = false; grid.style.display = '' }
      renderList()
      var first = items[0]
      selectSkill(first.name, true)
    }).catch(function (e) {
      if (state.disposed || my !== state.seq) return
      console.warn('[v16data] skills list', e)
      layer.dataset.v16Ready = 'error'
      setStatus('error', '技能列表读取失败', String((e && e.message) || e || ''), [{ label: '重试', primary: true, onClick: loadList }])
    })
  }

  /* ---------- 左侧技能卡 ---------- */
  function frontOf(item) { return (item && item.frontmatter && typeof item.frontmatter === 'object') ? item.frontmatter : {} }
  function triggerWords(item) {
    var fm = frontOf(item)
    var raw = fm.triggers || fm.tags || []
    if (Array.isArray(raw)) return raw.map(function (x) { return String(x).trim() }).filter(Boolean)
    if (typeof raw === 'string') {
      return raw.split(/[,，;；\n]+/).map(function (x) { return x.trim() }).filter(Boolean)
    }
    return []
  }
  function fileTag(item) {
    var p = String((item && item.path) || '')
    var base = p.split('/').pop() || ''
    return base || 'SKILL.md'
  }
  var LIGHTNING = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 5 13h6l-1 9 8-11h-6z"/></svg>'
  var CHECK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
  var SPARK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l2.1 6.4L20.5 11l-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.1z"/></svg>'

  function badge(svg, label) {
    var b = mk('span', 'sk-badge')
    var wrap = mk('span')
    wrap.innerHTML = svg // 受信任静态图标
    b.appendChild(wrap.firstChild)
    b.appendChild(mk('span', '', label))
    return b
  }

  function buildCard(item) {
    var name = String(item.name || '')
    var card = document.createElement('a')
    card.className = 'sk-card'
    card.href = 'skills.html'
    card.setAttribute('data-skill', name)
    card.setAttribute('aria-current', name === state.sel ? 'true' : 'false')

    var top = mk('div', 'sk-card-top')
    var tile = mk('span', 'sk-tile')
    tile.setAttribute('aria-hidden', 'true')
    tile.innerHTML = LIGHTNING
    top.appendChild(tile)
    var badges = mk('span', 'sk-badges')
    if (item.modelCan !== false) badges.appendChild(badge(CHECK, '模型可用'))
    if (item.userInvocable !== false) badges.appendChild(badge(SPARK, '可手动调用'))
    if (!badges.firstChild) badges.appendChild(badge(CHECK, '未声明权限'))
    top.appendChild(badges)
    card.appendChild(top)

    card.appendChild(mk('h2', 'sk-name', name))
    card.appendChild(mk('p', 'sk-desc', item.description || '（没有写 description）'))

    var rule = mk('i', 'sk-rule'); rule.setAttribute('aria-hidden', 'true'); card.appendChild(rule)

    var whenLabel = mk('div', 'sk-when-label')
    var dot = mk('i'); dot.setAttribute('aria-hidden', 'true'); whenLabel.appendChild(dot)
    whenLabel.appendChild(mk('span', '', '什么时候用'))
    card.appendChild(whenLabel)

    var when = mk('div', 'sk-when')
    when.appendChild(mk('p', 'sk-when-p', item.whenToUse || '未声明'))
    var trig = mk('div', 'sk-triggers')
    var words = triggerWords(item)
    if (words.length) {
      words.slice(0, 6).forEach(function (w) { trig.appendChild(mk('span', '', w)) })
    } else {
      var none = mk('span', '', '未声明触发词')
      none.setAttribute('data-v16-empty', '1')
      trig.appendChild(none)
    }
    when.appendChild(trig)
    card.appendChild(when)

    var fieldsLabel = mk('div', 'sk-fields-label')
    var dot2 = mk('i'); dot2.setAttribute('aria-hidden', 'true'); fieldsLabel.appendChild(dot2)
    fieldsLabel.appendChild(mk('span', '', '字段'))
    card.appendChild(fieldsLabel)

    var fields = mk('div', 'sk-fields')
    function field(k, v) {
      var row = mk('div', 'sk-field')
      row.appendChild(mk('span', 'sk-field-k', k))
      row.appendChild(mk('span', 'sk-field-v', v))
      return row
    }
    fields.appendChild(field('user-invocable', item.userInvocable !== false ? 'true' : 'false'))
    fields.appendChild(field('disable-model-invocation', item.modelCan === false ? 'true' : 'false'))
    card.appendChild(fields)

    var mark = mk('span', 'sk-mark')
    mark.setAttribute('aria-hidden', 'true')
    mark.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 5 13h6l-1 9 8-11h-6z"/></svg>'
    card.appendChild(mark)

    var metaBox = mk('div', 'sk-meta')
    function mrow(k, v, cls) {
      var row = mk('div', 'sk-meta-row')
      row.appendChild(mk('span', 'sk-meta-k', k))
      row.appendChild(mk('span', 'sk-meta-v' + (cls ? ' ' + cls : ''), v))
      return row
    }
    metaBox.appendChild(mrow('文件', item.path || '（未知路径）', 'sk-path'))
    metaBox.appendChild(mrow('大小', (item.bytes != null ? item.bytes + ' 字节' : '—')))
    var secN = Array.isArray(item.sections) ? item.sections.length : 0
    metaBox.appendChild(mrow('正文', (item.chars != null ? item.chars + ' 字' : '—') + ' · ' + secN + ' 节'))
    card.appendChild(metaBox)

    card.addEventListener('click', function (e) {
      e.preventDefault()
      card.classList.add('is-picked')
      window.setTimeout(function () { card.classList.remove('is-picked') }, 900)
      selectSkill(name, false)
    })
    return card
  }

  function renderList() {
    if (!grid) return
    var list = $('.sk-list', grid)
    if (!list) {
      list = mk('div', 'sk-list')
      var old = $('.sk-card', grid)
      if (old && old.parentNode === grid) grid.insertBefore(list, old)
      else grid.insertBefore(list, grid.firstChild)
      if (old) old.remove()
    }
    clearNode(list)
    state.items.forEach(function (item) { list.appendChild(buildCard(item)) })
  }

  function markActiveCard() {
    $$('.sk-card', grid).forEach(function (c) {
      var on = c.getAttribute('data-skill') === state.sel
      c.setAttribute('aria-current', on ? 'true' : 'false')
    })
  }

  /* ---------- Markdown → 安全 DOM（只用 textContent / createTextNode） ---------- */
  function inline(parent, text) {
    var s = String(text == null ? '' : text)
    var re = /\*\*([^*]+)\*\*/g
    var last = 0, m
    while ((m = re.exec(s))) {
      if (m.index > last) parent.appendChild(document.createTextNode(s.slice(last, m.index)))
      var strong = document.createElement('strong')
      strong.textContent = m[1]
      parent.appendChild(strong)
      last = m.index + m[0].length
    }
    if (last < s.length) parent.appendChild(document.createTextNode(s.slice(last)))
  }
  function inlineEl(tag, cls, text) {
    var n = mk(tag, cls)
    inline(n, text)
    return n
  }

  function parseMd(md) {
    var lines = String(md || '').replace(/\r\n/g, '\n').split('\n')
    var out = { title: '', lead: [], sections: [] }
    var cur = null
    var i = 0
    function target() { return cur ? cur.blocks : out.lead }
    while (i < lines.length) {
      var line = lines[i]
      if (!line.trim()) { i++; continue }
      var h1 = line.match(/^#\s+(.*\S)\s*$/)
      var h2 = line.match(/^##+\s+(.*\S)\s*$/)
      if (h1 && !/^##/.test(line)) {
        if (!out.title) out.title = h1[1].trim()
        else { cur = { title: h1[1].trim(), blocks: [] }; out.sections.push(cur) }
        i++; continue
      }
      if (h2) {
        cur = { title: h2[1].trim(), blocks: [] }
        out.sections.push(cur)
        i++; continue
      }
      // 引用块
      if (/^\s*>\s?/.test(line)) {
        var qLines = []
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          qLines.push(lines[i].replace(/^\s*>\s?/, ''))
          i++
        }
        target().push({ t: 'quote', lines: qLines })
        continue
      }
      // 无序列表
      if (/^\s*[-*+]\s+/.test(line)) {
        var ul = []
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          ul.push(lines[i].replace(/^\s*[-*+]\s+/, '').trim())
          i++
        }
        target().push({ t: 'ul', items: ul })
        continue
      }
      // 有序列表
      if (/^\s*\d+[.)]\s+/.test(line)) {
        var ol = []
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
          ol.push(lines[i].replace(/^\s*\d+[.)]\s+/, '').trim())
          i++
        }
        target().push({ t: 'ol', items: ol })
        continue
      }
      // 段落（连续非空、非特殊行合并）
      var para = []
      while (i < lines.length) {
        var l = lines[i]
        if (!l.trim()) break
        if (/^#{1,6}\s+/.test(l) || /^\s*>\s?/.test(l) || /^\s*[-*+]\s+/.test(l) || /^\s*\d+[.)]\s+/.test(l)) break
        para.push(l.trim())
        i++
      }
      if (para.length) target().push({ t: 'p', text: para.join('') })
    }
    return out
  }

  var X_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'

  function renderQuote(blk) {
    var box = mk('blockquote', 'sk-quote')
    var items = []
    var notes = []
    var head = ''
    blk.lines.forEach(function (l) {
      var t = l.trim()
      if (!t) return
      if (/^[-*+]\s+/.test(t)) items.push(t.replace(/^[-*+]\s+/, ''))
      else if (/^\d+[.)]\s+/.test(t)) items.push(t.replace(/^\d+[.)]\s+/, ''))
      else if (!head) head = t
      else notes.push(t)
    })
    if (head) box.appendChild(inlineEl('div', 'sk-quote-q', head))
    if (items.length) {
      var ul = mk('ul', 'sk-quote-list')
      items.forEach(function (it) { ul.appendChild(inlineEl('li', '', it)) })
      box.appendChild(ul)
    }
    if (notes.length) box.appendChild(mk('div', 'sk-quote-note', notes.join(' ')))
    return box
  }

  function renderSteps(items, ordered) {
    var box = mk('div', 'sk-steps')
    items.forEach(function (it, idx) {
      var step = mk('div', 'sk-step')
      step.appendChild(mk('span', 'sk-bnum', String(idx + 1)))
      step.appendChild(inlineEl('p', 'sk-step-tx', it))
      box.appendChild(step)
    })
    return box
  }

  function renderBranches(items) {
    var box = mk('div', 'sk-branches')
    items.forEach(function (it, idx) {
      var br = mk('div', 'sk-branch')
      br.appendChild(mk('span', 'sk-bnum', String(idx + 1)))
      var tx = mk('div', 'sk-btx')
      var parts = it.split(/\s*(?:——|—|--)\s*/)
      var head = parts.shift() || it
      var b = mk('b')
      inline(b, head)
      tx.appendChild(b)
      if (parts.length) {
        var em = mk('em')
        var i = mk('i'); i.setAttribute('aria-hidden', 'true'); em.appendChild(i)
        em.appendChild(document.createTextNode(parts.join(' ')))
        tx.appendChild(em)
      }
      br.appendChild(tx)
      box.appendChild(br)
    })
    return box
  }

  function renderDonts(items) {
    var box = mk('div', 'sk-dont-list')
    items.forEach(function (it) {
      var row = mk('div', 'sk-dont')
      var ico = mk('span')
      ico.innerHTML = X_SVG
      row.appendChild(ico.firstChild)
      var span = document.createElement('span')
      inline(span, it)
      row.appendChild(span)
      box.appendChild(row)
    })
    return box
  }

  function sectionClass(idx, title) {
    if (idx === 0) return 'sk-how'
    if (idx === 1) return 'sk-tree'
    if (idx === 2) return 'sk-after'
    if (idx === 3) return 'sk-donts'
    return 'sk-sec'
  }

  function buildSection(sec, idx) {
    var cls = sectionClass(idx, sec.title)
    var node = mk('section', cls)
    node.setAttribute('data-sec-id', 's' + idx)
    var listCount = 0
    sec.blocks.forEach(function (b) {
      if (b.t === 'ul' || b.t === 'ol') listCount += b.items.length
    })
    var headRow = null
    var h = mk('h3', 'sk-h2')
    var bar = mk('i'); bar.setAttribute('aria-hidden', 'true'); h.appendChild(bar)
    h.appendChild(mk('span', '', sec.title))
    if (cls === 'sk-tree' || cls === 'sk-donts') {
      headRow = mk('div', 'sk-card-h')
      headRow.appendChild(h)
      if (cls === 'sk-tree') headRow.appendChild(mk('span', 'tag', listCount + ' 个分支'))
      else headRow.appendChild(mk('span', 'tag', listCount + ' 条'))
      node.appendChild(headRow)
    } else {
      node.appendChild(h)
    }
    var blockIdx = 0
    sec.blocks.forEach(function (b) {
      if (b.t === 'p') {
        var isLast = blockIdx === sec.blocks.length - 1
        var isFirst = blockIdx === 0
        if (cls === 'sk-tree' && isFirst) node.appendChild(inlineEl('p', 'sk-tree-lead', b.text))
        else if (cls === 'sk-tree' && isLast) node.appendChild(inlineEl('p', 'sk-tree-foot', b.text))
        else node.appendChild(inlineEl('p', 'sk-p', b.text))
      } else if (b.t === 'quote') {
        node.appendChild(renderQuote(b))
      } else if (b.t === 'ol') {
        if (cls === 'sk-tree') node.appendChild(renderBranches(b.items))
        else node.appendChild(renderSteps(b.items, true))
      } else if (b.t === 'ul') {
        if (cls === 'sk-donts') node.appendChild(renderDonts(b.items))
        else if (cls === 'sk-tree') node.appendChild(renderBranches(b.items))
        else node.appendChild(renderSteps(b.items, false))
      }
      blockIdx++
    })
    return node
  }

  /* ---------- 右侧正文面板 ---------- */
  function renderDoc(item, detail) {
    var doc = $('.sk-doc', grid)
    if (!doc) return
    doc.setAttribute('aria-label', '技能正文 · ' + String(item.name || ''))
    var head = $('.sk-doc-head', doc)
    var body = String((detail && detail.body) || '')
    var parsed = parseMd(body)
    var secs = parsed.sections.length ? parsed.sections : []
    if (head) {
      var nameEl = $('.sk-doc-name', head)
      if (nameEl) nameEl.textContent = item.name || '技能'
      var tagEl = $('.sk-doc-tag', head)
      if (tagEl) tagEl.textContent = fileTag(item)
      var facts = $('.sk-facts', head)
      if (facts) {
        facts.textContent = ''
        function fact(k, v, unit) {
          var f = mk('span', 'sk-fact')
          f.appendChild(mk('em', '', k))
          f.appendChild(mk('b', '', (v == null ? '—' : String(v))))
          if (unit) f.appendChild(mk('span', '', unit))
          return f
        }
        facts.appendChild(fact('大小', item.bytes != null ? item.bytes : (detail && detail.bytes), '字节'))
        facts.appendChild(fact('字数', item.chars != null ? item.chars : (detail && detail.body ? detail.body.length : null), '字'))
      }
      // 分段 tabs（SEG 容器 .sk-tabs，micro.js 维护 .mv-seg-ink）
      var oldTabs = $('.sk-tabs', head)
      if (oldTabs) oldTabs.remove()
      var tabs = mk('div', 'sk-tabs')
      tabs.setAttribute('role', 'group')
      tabs.setAttribute('aria-label', '正文分段')
      var TABS = [['all', '全部']].concat(secs.map(function (s, i) { return ['s' + i, s.title] }))
      tabs.__tabs = TABS
      TABS.forEach(function (pair, idx) {
        var b = mk('button', 'sk-tab' + (idx === 0 ? ' on' : ''), pair[1])
        b.type = 'button'
        b.setAttribute('data-tab', pair[0])
        b.setAttribute('aria-pressed', idx === 0 ? 'true' : 'false')
        b.addEventListener('click', function () {
          setTab(doc, pair[0])
          toast(pair[0] === 'all' ? '正文：显示全部 ' + secs.length + ' 节' : '正文：' + pair[1])
        })
        tabs.appendChild(b)
      })
      if (facts) head.insertBefore(tabs, facts)
      else head.appendChild(tabs)
    }

    var md = $('.sk-md', doc)
    if (!md) return
    clearNode(md)
    var top = mk('div', 'sk-md-top')
    var h1 = mk('h1', 'sk-h1', parsed.title || item.name || '技能')
    top.appendChild(h1)
    var ul = mk('i', 'sk-uline'); ul.setAttribute('aria-hidden', 'true'); top.appendChild(ul)
    // 导语：正文里 # 标题后的第一段
    var leadTexts = []
    parsed.lead.forEach(function (b) {
      if (b.t === 'p') leadTexts.push(b.text)
    })
    if (leadTexts.length) top.appendChild(inlineEl('p', 'sk-lead', leadTexts.join(' ')))
    else if (item.description) top.appendChild(inlineEl('p', 'sk-lead', item.description))
    md.appendChild(top)

    var mdGrid = mk('div', 'sk-md-grid')
    mdGrid.__secs = []
    if (!secs.length) {
      var p = mk('p', 'sk-p', body.trim() ? '（正文没有 ## 分节，按原文显示）' : '（这个技能的正文是空的）')
      p.style.gridColumn = '1 / -1'
      mdGrid.appendChild(p)
      if (body.trim()) {
        var pre = mk('p', 'sk-p', body.trim().slice(0, 1600))
        pre.style.gridColumn = '1 / -1'
        pre.style.whiteSpace = 'pre-wrap'
        mdGrid.appendChild(pre)
      }
      md.append(mdGrid)
    } else {
      secs.forEach(function (sec, idx) {
        var node = buildSection(sec, idx)
        mdGrid.appendChild(node)
        mdGrid.__secs.push(node)
      })
      md.appendChild(mdGrid)
    }
    // 侧栏里副标题信息（原文没有时给出真实元信息）
    var extra = $('.sk-md-top', md)
    if (extra && detail && detail.whenToUse) {
      var w = mk('p', 'sk-p', '')
      w.style.marginTop = '4px'
      w.appendChild(document.createTextNode('使用时机：' + detail.whenToUse))
      extra.appendChild(w)
    }
  }

  function setTab(doc, id) {
    var head = $('.sk-doc-head', doc)
    var tabs = head ? $('.sk-tabs', head) : null
    if (tabs) {
      $$('.sk-tab', tabs).forEach(function (b) {
        var on = b.getAttribute('data-tab') === id
        b.classList.toggle('on', on)
        b.setAttribute('aria-pressed', on ? 'true' : 'false')
      })
    }
    var md = $('.sk-md', doc)
    var mdGrid = md ? $('.sk-md-grid', md) : null
    if (!mdGrid) return
    mdGrid.classList.toggle('is-single', id !== 'all')
    $$(':scope > section', mdGrid).forEach(function (sec) {
      var focused = id !== 'all' && sec.getAttribute('data-sec-id') === id
      sec.classList.toggle('is-focus', focused)
      sec.classList.toggle('is-dim', id !== 'all' && !focused)
    })
    if (id === 'all' && doc) doc.scrollTop = 0
  }

  function findItem(name) {
    for (var i = 0; i < state.items.length; i++) {
      if (String(state.items[i].name) === String(name)) return state.items[i]
    }
    return null
  }

  function selectSkill(name, silent) {
    var item = findItem(name)
    if (!item) return
    state.sel = name
    markActiveCard()
    if (!silent) toast('已选技能：' + name)
    if (state.detail[name]) {
      renderDoc(item, state.detail[name])
      layer.dataset.v16Ready = 'ok'
      return
    }
    var doc = $('.sk-doc', grid)
    if (doc) {
      var md = $('.sk-md', doc)
      if (md) { clearNode(md); md.appendChild(mk('div', 'v16-loading', '正在读取技能正文…')) }
    }
    var req = ++detailReq
    var my = state.seq
    V.api.get('/api/skills/' + encodeURIComponent(name), { timeoutMs: 15000, signal: state.ctrl ? state.ctrl.signal : undefined }).then(function (res) {
      if (state.disposed || req !== detailReq || my !== state.seq || state.sel !== name) return
      if (!res.ok || !res.data) {
        if (doc) {
          var m2 = $('.sk-md', doc)
          if (m2) {
            clearNode(m2)
            var box = mk('div', 'v16-empty v16-empty-error')
            var inner = mk('div', 'v16-empty-in')
            inner.appendChild(mk('div', 'v16-empty-title', '技能正文读取失败'))
            inner.appendChild(mk('p', 'v16-empty-text', fmtErr(res.error)))
            var b = mk('button', 'btn btn-primary', '重试')
            b.type = 'button'
            b.addEventListener('click', function () { selectSkill(name, true) })
            inner.appendChild(b)
            box.appendChild(inner)
            m2.appendChild(box)
          }
        }
        layer.dataset.v16Ready = 'error'
        return
      }
      state.detail[name] = res.data
      renderDoc(item, res.data)
      layer.dataset.v16Ready = 'ok'
    }).catch(function (e) {
      if (state.disposed || req !== detailReq || my !== state.seq) return
      console.warn('[v16data] skill detail', e)
      toast('技能正文读取失败：' + String((e && e.message) || e || ''))
      layer.dataset.v16Ready = 'error'
    })
  }

  function cleanup() {
    state.disposed = true
    window.clearTimeout(noteTimer)
    if (state.ctrl) { try { state.ctrl.abort() } catch (e) { /* ignore */ } }
  }
  layer.addEventListener('v16:dispose', cleanup)

  var meta0 = $('.ph-meta'); if (meta0) meta0.textContent = 'skills/ · 正在读取…'
  layer.__v16IntBoot = loadList
  loadList()
})()
