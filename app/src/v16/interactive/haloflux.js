/* haloflux · 光环：真实接口（/api/memories、/api/bubbles、/api/tools、/api/base）驱动舞台与 8 面板 */
(function () {
  'use strict'
  var F = 'haloflux.html'
  if (String(window.__v16File || '').toLowerCase() !== F) return
  var V = window.V16Data
  if (!V || typeof V.currentLayer !== 'function') return
  var layer = V.currentLayer(F)
  if (!layer) return

  function $(s, r) { return (r || layer).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || layer).querySelectorAll(s)) }
  function mk(tag, cls, text) {
    var n = document.createElement(tag)
    if (cls) n.className = cls
    if (text !== undefined && text !== null) n.textContent = String(text)
    return n
  }
  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild) }
  function errText(e) {
    try { return V.ui && V.ui.errorText ? V.ui.errorText(e) : ((e && e.message) || '读取失败') }
    catch (x) { return (e && e.message) || '读取失败' }
  }
  function toast(msg) {
    try { V.ui.toast(msg) } catch (e) { /* ignore */ }
  }
  function clock(sec) {
    var s = Math.max(0, Math.round(Number(sec) || 0))
    var m = Math.floor(s / 60), r = s % 60
    return m + ':' + (r < 10 ? '0' + r : r)
  }
  function todayLabel() {
    var d = new Date()
    var w = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
    function p(n) { return n < 10 ? '0' + n : '' + n }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + w
  }
  function normFile() { return String(window.__v16File || '').toLowerCase() }

  var KIND_CN = { goal: '目标', fact: '事实', difficulty: '困难点', pref: '偏好', change: '变更' }
  var KIND_ORDER = ['goal', 'fact', 'difficulty', 'pref', 'change']
  var LAYER_CN = { core: '常驻', recall: '近期', archival: '归档' }
  var TICKS = 12

  var state = {
    disposed: false,
    seq: 0,
    ctrl: null,
    writeCtl: null,
    memories: [],
    links: 0,
    stats: null,
    bubbles: [],
    recent: [],
    base: null,
    lesson: null,
    selIdx: 0,
    saving: false,
    kbdTimer: 0,
    kbdLit: 0
  }

  /* ---------- 工具 ---------- */
  function panelByLabel(label) {
    var list = $$('.hf-p')
    for (var i = 0; i < list.length; i++) {
      if ((list[i].getAttribute('aria-label') || '') === label) return list[i]
    }
    return null
  }
  function setPm(panel, text) {
    if (!panel) return
    var pm = $('.hf-pm', panel)
    if (pm) pm.textContent = text
  }
  function setCoreTag(el, text) {
    if (!el) return
    clear(el)
    var i = mk('i')
    i.setAttribute('aria-hidden', 'true')
    el.appendChild(i)
    el.appendChild(document.createTextNode(text))
  }
  function removeErr() {
    var old = $('.hf-data-err', layer)
    if (old && old.parentNode) old.parentNode.removeChild(old)
  }
  function showErr(lines) {
    removeErr()
    var hf = $('.hf', layer)
    if (!hf) return
    var box = mk('div', 'v16-data-error hf-data-err')
    var tx = mk('span', 'v16-data-error-tx', lines.join(' · '))
    var btn = mk('button', 'v16-data-error-retry btn btn-sec', '重试')
    btn.type = 'button'
    btn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); loadAll() })
    box.appendChild(tx)
    box.appendChild(btn)
    var stage = $('.hf-stage', hf)
    if (stage && stage.parentNode === hf) hf.insertBefore(box, stage)
    else hf.insertBefore(box, hf.firstChild)
  }

  /* ---------- 加载态：清掉写死的演示数字，不伪装真实 ---------- */
  function paintLoading() {
    var vals = $$('.hf-kpi-v')
    vals.forEach(function (v) { v.textContent = '—' })
    var kv = $$('.hf-kv b')
    kv.forEach(function (b) { b.textContent = '—' })
    var progB = $('.hf-prog b')
    if (progB) progB.textContent = '—'
    var coreK = $('.hf-core-k'); if (coreK) coreK.textContent = '记忆 —'
    var coreV = $('.hf-core-v'); if (coreV) coreV.textContent = '—'
    $$('.hf-lbl.is-dom').forEach(function (l) { l.textContent = '…' })
    var rowT = $('.hf-memrow-t'); if (rowT) rowT.textContent = '正在读取记忆…'
    var mcBody = $('.hf-mc-body'); if (mcBody) mcBody.textContent = '正在读取…'
    var mcType = $('.hf-mc-type'); if (mcType) mcType.textContent = '—'
    var mcTime = $('.hf-mc-time'); if (mcTime) mcTime.textContent = ''
    var footV = $('.hf-mc-foot-v'); if (footV) footV.textContent = '—'
    $$('.hf-ticks i').forEach(function (t) { t.classList.add('off') })
    $$('.hf-p').forEach(function (p) {
      var pm = $('.hf-pm', p)
      if (pm) pm.textContent = '…'
    })
    var rowTag0 = $('.hf-memrow .hf-coretag'); if (rowTag0) setCoreTag(rowTag0, '—')
    var mcTag0 = $('.hf-memcard .hf-coretag'); if (mcTag0) setCoreTag(mcTag0, '—')
    var rowTime0 = $('.hf-memrow-time'); if (rowTime0) rowTime0.textContent = ''
    var mcTime0 = $('.hf-mc-time'); if (mcTime0) mcTime0.textContent = ''
    // 清掉面板里写死的演示数字，加载中只留占位
    var callsBox0 = $('.hf-calls')
    if (callsBox0) {
      clear(callsBox0)
      var lc = mk('div', 'hf-call')
      lc.appendChild(mk('span', 'hf-seq', '—'))
      lc.appendChild(mk('span', 'hf-verb v-read', '…'))
      lc.appendChild(mk('span', 'hf-tool', '正在读取工具流水…'))
      lc.appendChild(mk('span', 'hf-ms', '—'))
      callsBox0.appendChild(lc)
    }
    var methBox0 = $('.hf-meth')
    if (methBox0) {
      clear(methBox0)
      var lm = mk('div', 'hf-mrow')
      lm.appendChild(mk('span', 'hf-seq', '--'))
      lm.appendChild(mk('span', 'hf-mtool', '正在读取…'))
      lm.appendChild(mk('span', 'hf-mms', '(—)'))
      methBox0.appendChild(lm)
    }
    var srcBox0 = $('.hf-srcs'); if (srcBox0) { clear(srcBox0); srcBox0.appendChild(mk('div', 'hf-nodata', '正在读取…')) }
    var agBox0 = $('.hf-agents'); if (agBox0) clear(agBox0)
    var legB0 = $$('.hf-lleg b'); legB0.forEach(function (b) { b.textContent = '—' })
    var vsp0 = $$('.hf-lvec > span')
    if (vsp0[0]) vsp0[0].textContent = '向量 — 维'
    if (vsp0[2]) vsp0[2].textContent = '覆盖 —'
    var vbar0 = $('.hf-lvec-bar i'); if (vbar0) vbar0.style.width = '0%'
  }

  /* ---------- KPI / 舞台 / 记忆 ---------- */
  function paintSummary() {
    var base = state.base
    var kpi = (base && base.kpi) || {}
    var due = (base && base.vocab && base.vocab.mem_counts && base.vocab.mem_counts.due_today)
    due = Number(due) || 0
    var done = Number(kpi.lesson_done) || 0
    var total = Number(kpi.lesson_total) || 0
    var running = state.bubbles.filter(function (b) { return b && (b.state === 'running' || b.state === 'ask') }).length
    var totalMem = state.stats && typeof state.stats.total === 'number' ? state.stats.total : state.memories.length
    var links = state.stats && typeof state.stats.links === 'number' ? state.stats.links : state.links

    var vals = $$('.hf-kpi-v')
    if (vals[0]) vals[0].textContent = String(totalMem)
    if (vals[1]) vals[1].textContent = String(links)
    if (vals[2]) {
      clear(vals[2])
      vals[2].appendChild(document.createTextNode(String(done)))
      vals[2].appendChild(mk('span', 'hf-of', '/' + String(total)))
    }
    if (vals[3]) vals[3].textContent = String(due)
    if (vals[4]) {
      clear(vals[4])
      var live = mk('i', 'hf-live')
      vals[4].appendChild(live)
      vals[4].appendChild(document.createTextNode(String(running)))
    }

    var hf = $('.hf', layer)
    if (hf) hf.classList.toggle('is-running', running > 0)

    /* 舞台头：真实日期 + 工作区名 */
    var smeta = $('.hf-smeta')
    if (smeta) {
      var ws = V.ws && V.ws.current ? V.ws.current() : null
      smeta.textContent = todayLabel() + ' · ' + (ws ? ws.name : '还没有工作区')
    }
    var wsLink = $('.hf-ws')
    if (wsLink) {
      var ws2 = V.ws && V.ws.current ? V.ws.current() : null
      var wsName = ws2 ? ws2.name : '还没有工作区'
      var ava = $('.hf-ws-ava', wsLink)
      if (ava) ava.textContent = ws2 ? (ws2.name.slice(0, 1) || '学') : '—'
      var nameSpan = wsLink.querySelector('span:last-child')
      if (nameSpan) nameSpan.textContent = wsName
    }

    /* 12 数据块：有真值的写实值，其余纯装饰显式标注 */
    $$('.hf-tile').forEach(function (t, i) {
      if (i === 1 || i === 4) t.removeAttribute('data-v16-demo')
      else t.setAttribute('data-v16-demo', 'decor')
    })
    var kv = $$('.hf-kv b')
    if (kv[0]) kv[0].textContent = String(totalMem)
    if (kv[1]) kv[1].textContent = String(links)
    var progB = $('.hf-prog b')
    var pctNum = total > 0 ? Math.round((done / total) * 100) : null
    if (progB) progB.textContent = pctNum === null ? '—' : pctNum + '%'
    var ring = $('.hf-prog .prog-val')
    if (ring) {
      var circ = 62.83
      var dash = pctNum === null ? 0 : Math.round((circ * Math.max(0, Math.min(100, pctNum)) / 100) * 100) / 100
      ring.setAttribute('stroke-dasharray', dash + ' ' + circ)
    }
    var coreK = $('.hf-core-k'); if (coreK) coreK.textContent = '记忆 ' + totalMem
    var coreV = $('.hf-core-v'); if (coreV) coreV.textContent = String(links)
    var coreL = $('.hf-core-l'); if (coreL) coreL.textContent = '关联'

    /* 网线标签：领域节点用真实讲次/科目与到期词数；工具名节点是装饰标注 */
    $$('.hf-lbl').forEach(function (l) {
      if (l.classList.contains('is-dom')) l.removeAttribute('data-v16-demo')
      else l.setAttribute('data-v16-demo', 'decor')
    })
    var doms = $$('.hf-lbl.is-dom')
    var les = state.lesson
    if (doms[0]) {
      var sub = les && les.subject ? les.subject : null
      var ltotal = les && typeof les.lessons_total === 'number' ? les.lessons_total : (sub && sub.lessons_total) || 0
      doms[0].textContent = sub ? (sub.name + ' · ' + ltotal + ' 讲') : '未挂科目'
    }
    if (doms[1]) {
      doms[1].textContent = (les && les.lesson && (les.lesson.title || les.lesson.id)) ? String(les.lesson.title || les.lesson.id) : '还没有当前讲'
    }
    if (doms[2]) doms[2].textContent = '到期词 · ' + due + ' 词'

    paintMemory()
  }

  function currentMemory() {
    if (!state.memories.length) return null
    if (state.selIdx >= state.memories.length) state.selIdx = 0
    if (state.selIdx < 0) state.selIdx = state.memories.length - 1
    return state.memories[state.selIdx]
  }

  function timeOf(item) {
    var t = String((item && (item.updated_at || item.created_at)) || '')
    if (t.length >= 16 && t.charAt(4) === '-') return t.slice(5, 16)
    return t.slice(0, 16) || ''
  }

  function paintMemory() {
    var item = currentMemory()
    var memrow = $('.hf-memrow')
    var memcard = $('.hf-memcard')
    var ticksBox = $('.hf-ticks')
    var ticks = ticksBox ? $$('i', ticksBox) : []
    var valEl = $('.hf-mc-foot-v')
    var rowT = $('.hf-memrow-t')
    var rowTag = $('.hf-memrow .hf-coretag')
    var rowTime = $('.hf-memrow-time')
    var mcType = $('.hf-mc-type')
    var mcTag = $('.hf-memcard .hf-coretag')
    var mcTime = $('.hf-mc-time')
    var mcBody = $('.hf-mc-body')

    if (ticksBox) {
      ticksBox.removeAttribute('aria-hidden')
      ticksBox.setAttribute('role', 'slider')
      ticksBox.setAttribute('tabindex', '0')
      ticksBox.setAttribute('aria-label', '记忆权重')
      ticksBox.setAttribute('aria-valuemin', '0')
      ticksBox.setAttribute('aria-valuemax', String(TICKS))
    }

    if (!item) {
      if (rowT) rowT.textContent = '这个工作区还没有记忆'
      setCoreTag(rowTag, '—')
      if (rowTime) rowTime.textContent = ''
      if (mcType) mcType.textContent = '—'
      setCoreTag(mcTag, '—')
      if (mcTime) mcTime.textContent = ''
      if (mcBody) mcBody.textContent = '还没有记忆。在对话里说说你的目标、偏好或薄弱点，我会记在这里。'
      ticks.forEach(function (t) { t.classList.add('off') })
      if (valEl) valEl.textContent = '—'
      if (ticksBox) {
        ticksBox.setAttribute('aria-valuenow', '0')
        ticksBox.setAttribute('aria-valuetext', '还没有记忆')
        ticksBox.setAttribute('aria-disabled', 'true')
      }
      if (memrow) memrow.setAttribute('data-v16-empty', '1')
      if (memcard) memcard.setAttribute('data-v16-empty', '1')
      return
    }

    if (memrow) { memrow.removeAttribute('data-v16-empty'); memrow.removeAttribute('data-v16-demo') }
    if (memcard) { memcard.removeAttribute('data-v16-empty'); memcard.removeAttribute('data-v16-demo') }
    if (ticksBox) ticksBox.removeAttribute('aria-disabled')

    var content = String(item.content || item.text || '')
    var kind = String(item.kind || 'fact')
    var kindCn = KIND_CN[kind] || kind
    var layerKey = String(item.layer || 'recall')
    var layerCn = LAYER_CN[layerKey] || layerKey
    var weight = Number(item.weight)
    if (!isFinite(weight)) weight = 0.6
    weight = Math.max(0, Math.min(1, weight))
    var lit = Math.round(weight * TICKS)

    if (rowT) rowT.textContent = content.length > 42 ? content.slice(0, 42) + '…' : content
    setCoreTag(rowTag, layerCn)
    if (rowTime) rowTime.textContent = timeOf(item)
    if (mcType) mcType.textContent = kindCn
    setCoreTag(mcTag, layerCn)
    if (mcTime) mcTime.textContent = timeOf(item)
    if (mcBody) mcBody.textContent = content.length > 80 ? content.slice(0, 80) + '…' : content
    ticks.forEach(function (t, i) { t.classList.toggle('off', i >= lit) })
    if (valEl) valEl.textContent = weight.toFixed(2)
    if (ticksBox) {
      ticksBox.setAttribute('aria-valuenow', String(lit))
      ticksBox.setAttribute('aria-valuetext', '权重 ' + weight.toFixed(2))
    }
  }

  function writeWeight(lit) {
    var item = currentMemory()
    if (!item || !item.id) { toast('还没有可保存的记忆'); return }
    if (state.saving) return
    lit = Math.max(0, Math.min(TICKS, Math.round(Number(lit) || 0)))
    var w = Math.round((lit / TICKS) * 100) / 100
    var old = Number(item.weight)
    if (!isFinite(old)) old = 0.6
    item.weight = w
    paintMemory()
    state.saving = true
    if (state.writeCtl) { try { state.writeCtl.abort() } catch (e) { /* ignore */ } }
    state.writeCtl = new AbortController()
    V.api.post('/api/memories/' + encodeURIComponent(item.id), { weight: w }, {
      signal: state.writeCtl.signal, timeoutMs: 10000
    }).then(function (res) {
      state.saving = false
      if (state.disposed) return
      if (!res.ok) {
        item.weight = old
        paintMemory()
        toast('权重没存上：' + errText(res.error))
        return
      }
      var m = res.data && (res.data.m || res.data)
      if (m && typeof m.weight === 'number') item.weight = m.weight
      paintMemory()
      toast('记忆权重已保存：' + Number(item.weight).toFixed(2))
    }).catch(function (e) {
      state.saving = false
      if (state.disposed) return
      item.weight = old
      paintMemory()
      console.warn('[v16data] memory weight', e)
      toast('权重没存上：' + String((e && e.message) || e || ''))
    })
  }

  /* ---------- 8 面板 ---------- */
  function pad3(n) {
    var s = String(n == null ? '' : n)
    while (s.length < 3) s = '0' + s
    return s.slice(-3)
  }
  function verbOf(name) {
    if (/^(grade|judge|answer|submit|exam|rating|rate_)/.test(name)) return ['qa', 'v-qa']
    if (/^(course_add|plan_|make_|save_|note_save|create|shot_save|bili_verify)/.test(name)) return ['build', 'v-build']
    return ['read', 'v-read']
  }

  function paintCalls() {
    var panel = panelByLabel('工具流水')
    if (!panel) return
    var box = $('.hf-calls', panel)
    if (!box) return
    var rows = state.recent.slice(0, 4)
    setPm(panel, state.recent.length + ' 条')
    clear(box)
    if (!rows.length) {
      var ph = mk('div', 'hf-call')
      ph.style.setProperty('--mv-i', '0')
      ph.appendChild(mk('span', 'hf-seq', '—'))
      ph.appendChild(mk('span', 'hf-verb v-read', '—'))
      ph.appendChild(mk('span', 'hf-tool', '还没有工具调用记录'))
      ph.appendChild(mk('span', 'hf-ms', '—'))
      box.appendChild(ph)
      return
    }
    rows.forEach(function (r, idx) {
      var name = String(r.name || '')
      var v = verbOf(name)
      var row = mk('div', 'hf-call' + (idx === 0 ? ' is-new' : ''))
      row.style.setProperty('--mv-i', String(idx))
      row.setAttribute('data-v16-call', name)
      row.appendChild(mk('span', 'hf-seq', pad3(r.id)))
      row.appendChild(mk('span', 'hf-verb ' + v[1], v[0]))
      row.appendChild(mk('span', 'hf-tool', name))
      row.appendChild(mk('span', 'hf-ms', (r.ms == null ? '—' : r.ms + 'ms')))
      if (r.ok === 0 || r.ok === false) row.setAttribute('title', '这条调用失败了' + (r.note ? '：' + r.note : ''))
      box.appendChild(row)
    })
  }

  function paintMeth() {
    var panel = panelByLabel('方法工作区')
    if (!panel) return
    var box = $('.hf-meth', panel)
    if (!box) return
    var rows = state.recent.slice(0, 4)
    setPm(panel, rows.length + ' 行')
    clear(box)
    if (!rows.length) {
      var ph = mk('div', 'hf-mrow')
      ph.appendChild(mk('span', 'hf-seq', '--'))
      ph.appendChild(mk('span', 'hf-mtool', '暂无方法调用'))
      ph.appendChild(mk('span', 'hf-mms', '(—)'))
      box.appendChild(ph)
      return
    }
    rows.forEach(function (r, idx) {
      var row = mk('div', 'hf-mrow' + (idx === rows.length - 1 ? ' is-on' : ''))
      row.appendChild(mk('span', 'hf-seq', (idx + 1 < 10 ? '0' : '') + (idx + 1)))
      row.appendChild(mk('span', 'hf-mtool', String(r.name || '')))
      row.appendChild(mk('span', 'hf-mms', '(' + (r.ms == null ? '—' : r.ms + 'ms') + ')'))
      if (idx === rows.length - 1) row.appendChild(mk('span', 'hf-caret'))
      box.appendChild(row)
    })
  }

  function paintNoData(label) {
    var panel = panelByLabel(label)
    if (!panel) return
    panel.setAttribute('data-v16-demo', 'nodata')
    setPm(panel, '暂无数据源')
    var pb = $('.hf-pb', panel)
    if (!pb) return
    clear(pb)
    var l = $('.hf-fig', panel)
    if (l) l.setAttribute('data-v16-demo', 'decor')
    pb.appendChild(mk('div', 'hf-nodata', '暂无数据源'))
  }

  function paintSources() {
    var panel = panelByLabel('记忆来源')
    if (!panel) return
    var box = $('.hf-srcs', panel)
    if (!box) return
    var stats = state.stats || {}
    var kinds = Array.isArray(stats.kinds) ? stats.kinds.slice() : []
    if (!kinds.length) {
      kinds = KIND_ORDER.map(function (k) { return { k: k, cn: KIND_CN[k] || k, n: 0 } })
    }
    kinds = kinds.slice(0, 5)
    var total = typeof stats.total === 'number' ? stats.total : state.memories.length
    setPm(panel, total + ' 条')
    var maxN = 1
    kinds.forEach(function (k) { maxN = Math.max(maxN, Number(k.n) || 0) })
    clear(box)
    kinds.forEach(function (k) {
      var n = Number(k.n) || 0
      var item = mk('div', 'hf-src')
      item.setAttribute('title', '只读计数示意：没有按类开关记忆源的配置接口')
      var blks = mk('div', 'hf-blks')
      var lit = n > 0 ? Math.max(1, Math.min(3, Math.ceil((n / maxN) * 3))) : 0
      for (var i = 0; i < 3; i++) {
        var b = mk('i', i < lit ? 'on' : '')
        b.setAttribute('aria-hidden', 'true')
        blks.appendChild(b)
      }
      item.appendChild(blks)
      item.appendChild(mk('div', 'hf-src-k', k.cn || KIND_CN[k.k] || k.k || '—'))
      item.appendChild(mk('div', 'hf-src-n', String(n)))
      box.appendChild(item)
    })
  }

  function agentBuckets() {
    var buckets = [
      { k: '记忆', re: /^(memory|mem_|remember)/ },
      { k: '判断', re: /^(grade|judge|answer|submit|exam|rate_|tag_error|verify)/ },
      { k: '课程', re: /^(bili|course|lesson|play_|note_|search_global|list_)/ },
      { k: '词', re: /^(vocab|word_|resolve_vocab|mnemonic)/ },
      { k: '计划', re: /^(plan_|today_|ws_|schedule)/ },
      { k: '会话', re: /^(session_|agent_|ask_|chat)/ }
    ]
    buckets.forEach(function (b) { b.n = 0 })
    state.recent.forEach(function (r) {
      var name = String(r.name || '')
      for (var i = 0; i < buckets.length; i++) {
        if (buckets[i].re.test(name)) { buckets[i].n += 1; break }
      }
    })
    return buckets
  }

  function paintAgents() {
    var panel = panelByLabel('子智能体 6 路')
    if (!panel) return
    var box = $('.hf-agents', panel)
    if (!box) return
    var running = state.bubbles.filter(function (b) { return b && (b.state === 'running' || b.state === 'ask') }).length
    setPm(panel, running + ' 在跑')
    var buckets = agentBuckets()
    clear(box)
    buckets.forEach(function (b, idx) {
      var row = mk('div', 'hf-ag')
      row.setAttribute('title', '按最近工具调用归类，没有独立子智能体运行时')
      row.appendChild(mk('span', 'hf-seq', (idx + 1 < 10 ? '0' : '') + (idx + 1)))
      row.appendChild(mk('span', 'hf-ag-k', b.k))
      var cells = mk('span', 'hf-cells')
      var lit = Math.min(6, b.n)
      for (var i = 0; i < 6; i++) cells.appendChild(mk('i', i < lit ? 'on' : ''))
      row.appendChild(cells)
      row.appendChild(mk('span', 'hf-ag-st', b.n ? (b.n + ' 次') : '空闲'))
      box.appendChild(row)
    })
  }

  function paintLayers() {
    var panel = panelByLabel('三层 + 向量')
    if (!panel) return
    var stats = state.stats || {}
    var total = typeof stats.total === 'number' ? stats.total : state.memories.length
    setPm(panel, total + ' 条')
    var layers = stats.layers || {}
    var core = Number(layers.core) || 0, recall = Number(layers.recall) || 0, arch = Number(layers.archival) || 0
    var legB = $$('.hf-lleg b', panel)
    if (legB[0]) legB[0].textContent = String(core)
    if (legB[1]) legB[1].textContent = String(recall)
    if (legB[2]) legB[2].textContent = String(arch)
    var bars = $$('.hf-lbar i', panel)
    ;[core, recall, arch].forEach(function (n, i) {
      if (!bars[i]) return
      bars[i].style.flex = n > 0 ? String(n) : '0 0 0px'
    })
    var vec = stats.vector || {}
    var vspans = $$('.hf-lvec > span', panel)
    var dim = vec.dim != null ? String(vec.dim) : '—'
    if (vspans[0]) vspans[0].textContent = '向量 ' + dim + ' 维'
    var cov = Number(vec.covered) || 0
    var vtot = Number(vec.total)
    if (!isFinite(vtot) || vtot <= 0) vtot = total
    if (vspans[2]) vspans[2].textContent = '覆盖 ' + cov + '/' + vtot
    var bar = $('.hf-lvec-bar i', panel)
    if (bar) {
      var p = vtot > 0 ? Math.round((cov / vtot) * 100) : 0
      bar.style.width = Math.max(0, Math.min(100, p)) + '%'
      bar.parentNode.setAttribute('title', p + '%')
    }
  }

  function paintPanels() {
    paintCalls()
    paintMeth()
    var conv = panelByLabel('对流')
    if (conv) {
      conv.setAttribute('data-v16-demo', 'decor')
      setPm(conv, '示意')
      var fig = $('.hf-fig', conv)
      if (fig) fig.setAttribute('data-v16-demo', 'decor')
    }
    paintNoData('计划 vs 实际')
    paintNoData('样本缓冲')
    paintSources()
    paintAgents()
    paintLayers()
  }

  /* ---------- 加载 ---------- */
  function loadAll() {
    var my = ++state.seq
    if (state.ctrl) { try { state.ctrl.abort() } catch (e) { /* ignore */ } }
    state.ctrl = new AbortController()
    var sig = state.ctrl.signal
    removeErr()
    paintLoading()
    delete layer.dataset.v16Ready
    delete layer.dataset.v16Empty

    var jobs = [
      V.api.get('/api/memories', { signal: sig, timeoutMs: 15000 }),
      V.api.get('/api/bubbles', { query: { only_current: 0 }, signal: sig, timeoutMs: 10000 }),
      V.api.get('/api/tools', { signal: sig, timeoutMs: 10000 }),
      V.api.tool('get_current_lesson', {}, { signal: sig, timeoutMs: 10000 }),
      V.ready
    ]
    Promise.all(jobs).then(function (out) {
      if (state.disposed || my !== state.seq) return
      var memRes = out[0], bubRes = out[1], toolRes = out[2], lessonRes = out[3], base = out[4]
      var errs = []
      state.base = base || null
      if (V.baseError) errs.push('首屏快照：' + errText(V.baseError))

      if (memRes && memRes.ok && memRes.data) {
        state.memories = Array.isArray(memRes.data.items) ? memRes.data.items : []
        state.stats = memRes.data.stats || null
        state.links = Array.isArray(memRes.data.links) ? memRes.data.links.length : 0
      } else {
        state.memories = []
        state.stats = null
        state.links = 0
        errs.push('记忆场：' + errText(memRes && memRes.error))
      }
      if (bubRes && bubRes.ok && bubRes.data) {
        state.bubbles = Array.isArray(bubRes.data.items) ? bubRes.data.items : []
      } else {
        state.bubbles = []
        errs.push('气泡：' + errText(bubRes && bubRes.error))
      }
      if (toolRes && toolRes.ok && toolRes.data) {
        state.recent = Array.isArray(toolRes.data.recent) ? toolRes.data.recent : []
      } else {
        state.recent = []
        errs.push('工具流水：' + errText(toolRes && toolRes.error))
      }
      state.lesson = (lessonRes && lessonRes.ok && lessonRes.data) ? lessonRes.data : null
      if (state.selIdx >= state.memories.length) state.selIdx = 0

      try {
        paintSummary()
        paintPanels()
      } catch (e) {
        console.warn('[v16data] haloflux render', e)
      }
      if (errs.length) showErr(errs)
      var memTotal = state.stats && typeof state.stats.total === 'number' ? state.stats.total : state.memories.length
      var empty = !errs.length && memTotal === 0 && state.bubbles.length === 0 && state.recent.length === 0
      layer.dataset.v16Ready = errs.length ? 'error' : (empty ? 'empty' : 'ok')
      if (empty) layer.dataset.v16Empty = '1'
    }).catch(function (e) {
      if (state.disposed || my !== state.seq) return
      console.warn('[v16data] haloflux', e)
      showErr(['读取失败：' + String((e && e.message) || e || '')])
      layer.dataset.v16Ready = 'error'
    })
  }

  /* ---------- 交互（全部委托到 layer，随层销毁） ---------- */
  function onKeyActivate(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return
    var t = e.target
    if (!t || !t.closest) return
    var sel = '.hf-mode, .hf-tile, .hf-lbl, .hf-p, .hf-memrow, .hf-memcard'
    var el = t.closest(sel)
    if (!el) return
    e.preventDefault()
    el.click()
  }

  function onClick(e) {
    var t = e.target
    if (!t || !t.closest) return

    var tick = t.closest('.hf-ticks i')
    if (tick) {
      e.preventDefault(); e.stopPropagation()
      var ticksBox = tick.closest('.hf-ticks')
      if (ticksBox && ticksBox.getAttribute('aria-disabled') === 'true') { toast('还没有可调权重的记忆'); return }
      var ticks = $$('i', ticksBox)
      var idx = ticks.indexOf(tick)
      if (idx < 0) return
      window.clearTimeout(state.kbdTimer)
      writeWeight(idx + 1)
      return
    }

    var mode = t.closest('.hf-mode')
    if (mode) {
      e.preventDefault()
      var hf = $('.hf', layer)
      var modes = $$('.hf-mode')
      var mem = (mode.textContent || '').indexOf('记忆场') >= 0
      modes.forEach(function (m) {
        var on = m === mode
        m.classList.toggle('on', on)
        m.setAttribute('aria-pressed', on ? 'true' : 'false')
      })
      if (hf) hf.classList.toggle('is-memory', mem)
      toast('舞台模式：' + mode.textContent.trim())
      return
    }

    var tile = t.closest('.hf-tile')
    if (tile) {
      var tiles = $$('.hf-tile')
      tiles.forEach(function (x) { x.classList.toggle('is-pick', x === tile) })
      toast('已选中数据块 ' + (tiles.indexOf(tile) + 1) + (tile.getAttribute('data-v16-demo') === 'decor' ? '（装饰示意）' : ''))
      return
    }

    var lbl = t.closest('.hf-lbl')
    if (lbl) {
      var labels = $$('.hf-lbl')
      labels.forEach(function (x) { x.classList.toggle('is-pick', x === lbl) })
      toast('节点：' + lbl.textContent.trim())
      return
    }

    var memrow = t.closest('.hf-memrow')
    var memcard = t.closest('.hf-memcard')
    if (memrow || memcard) {
      e.preventDefault()
      var which = memrow || memcard
      $$('.hf-memrow, .hf-memcard').forEach(function (x) { x.classList.toggle('is-pick', x === which) })
      if (!state.memories.length) { toast('这个工作区还没有记忆'); return }
      if (state.memories.length > 1) {
        state.selIdx = (state.selIdx + 1) % state.memories.length
        paintMemory()
      }
      var it = currentMemory()
      toast('记忆 ' + (state.selIdx + 1) + '/' + state.memories.length + '：' + String((it && it.content) || '').slice(0, 32))
      return
    }

    var callRow = t.closest('.hf-call')
    if (callRow) {
      $$('.hf-calls .hf-call').forEach(function (x) { x.classList.toggle('is-pick', x === callRow) })
      toast('工具流水：' + callRow.textContent.replace(/\s+/g, ' ').trim())
      return
    }
    var mrow = t.closest('.hf-mrow')
    if (mrow) {
      $$('.hf-meth .hf-mrow').forEach(function (x) { x.classList.toggle('is-on', x === mrow) })
      toast('方法工作区：' + mrow.textContent.replace(/\s+/g, ' ').trim())
      return
    }
    var ag = t.closest('.hf-ag')
    if (ag) {
      $$('.hf-ag').forEach(function (x) { x.classList.toggle('is-pick', x === ag) })
      var k = $('.hf-ag-k', ag), st = $('.hf-ag-st', ag)
      toast('子智能体：' + (k ? k.textContent.trim() : '') + ' · ' + (st ? st.textContent.trim() : ''))
      return
    }
    var src = t.closest('.hf-src')
    if (src) {
      toast('记忆来源：' + src.textContent.replace(/\s+/g, ' ').trim() + '（只读）')
      return
    }

    var panel = t.closest('.hf-p')
    if (panel) {
      var panels = $$('.hf-p')
      panels.forEach(function (p) {
        var on = p === panel
        p.classList.toggle('is-pick', on)
        p.setAttribute('aria-pressed', on ? 'true' : 'false')
      })
      var pt = $('.hf-pt', panel), pm = $('.hf-pm', panel)
      toast('面板：' + (pt ? pt.textContent.trim() : '') + (pm ? ' · ' + pm.textContent.trim() : ''))
    }
  }

  function onKeydown(e) {
    if (e.key === 'Escape') return
    var tick = e.target && e.target.closest ? e.target.closest('.hf-ticks') : null
    if (tick) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowUp' && e.key !== 'ArrowLeft' && e.key !== 'ArrowDown' && e.key !== 'Home' && e.key !== 'End') return
      e.preventDefault(); e.stopPropagation()
      if (tick.getAttribute('aria-disabled') === 'true') return
      var item = currentMemory()
      if (!item) return
      var w = Number(item.weight)
      if (!isFinite(w)) w = 0.6
      var cur = Math.round(Math.max(0, Math.min(1, w)) * TICKS)
      var next = cur
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = cur + 1
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = cur - 1
      else if (e.key === 'Home') next = 0
      else if (e.key === 'End') next = TICKS
      next = Math.max(0, Math.min(TICKS, next))
      if (next === cur) return
      state.kbdLit = next
      // 先改显示，再防抖落库
      item.weight = Math.round((next / TICKS) * 100) / 100
      paintMemory()
      window.clearTimeout(state.kbdTimer)
      state.kbdTimer = window.setTimeout(function () { writeWeight(state.kbdLit) }, 350)
      return
    }
    onKeyActivate(e)
  }

  function cleanup() {
    state.disposed = true
    window.clearTimeout(state.kbdTimer)
    if (state.ctrl) { try { state.ctrl.abort() } catch (e) { /* ignore */ } }
    if (state.writeCtl) { try { state.writeCtl.abort() } catch (e) { /* ignore */ } }
    layer.removeEventListener('click', onClick)
    layer.removeEventListener('keydown', onKeydown)
  }
  layer.addEventListener('click', onClick)
  layer.addEventListener('keydown', onKeydown)
  layer.addEventListener('v16:dispose', cleanup)

  /* 绑定可访问性角色（静态节点） */
  $$('.hf-tile').forEach(function (t, i) {
    t.setAttribute('role', 'button')
    t.setAttribute('tabindex', '0')
    t.setAttribute('aria-label', '数据块 ' + (i + 1))
  })
  $$('.hf-lbl').forEach(function (l) { l.setAttribute('role', 'button'); l.setAttribute('tabindex', '0') })
  $$('.hf-p').forEach(function (p) { p.setAttribute('role', 'button'); p.setAttribute('tabindex', '0'); p.setAttribute('aria-pressed', 'false') })
  var mr = $('.hf-memrow'); if (mr) { mr.setAttribute('role', 'button'); mr.setAttribute('tabindex', '0') }
  var mc = $('.hf-memcard'); if (mc) { mc.setAttribute('role', 'button'); mc.setAttribute('tabindex', '0') }
  var tb = $('.hf-ticks')
  if (tb) {
    tb.setAttribute('tabindex', '0')
    var mrParent = mc
    if (mrParent) mrParent.addEventListener('keydown', function (e) {
      if (e.target === tb || (e.target && e.target.closest && e.target.closest('.hf-ticks'))) return
    })
  }

  $$('.hf-art, .hf-sky').forEach(function (n) { n.setAttribute('data-v16-demo', 'decor') })
  paintLoading()
  function boot() {
    return V.ready.then(function () {
      if (state.disposed || normFile() !== F) return
      loadAll()
    })
  }
  layer.__v16IntBoot = boot
  boot()
})()
