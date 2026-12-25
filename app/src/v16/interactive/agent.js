/* agent · 设置页：8 分区真实数据（模型通道 / B 站 / 数据来源 / 语音 / 备份 / 关于 / 危险区） */
(function () {
  'use strict'
  var F = 'agent.html'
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
  function svgIcon(str) {
    var w = document.createElement('span'); w.innerHTML = str; return w.firstElementChild
  }
  function fmtBytes(n) {
    n = Number(n) || 0
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB'
    if (n >= 1024) return (n / 1024).toFixed(0) + ' KB'
    return n + ' B'
  }
  function fmtCtx(n) {
    n = Number(n)
    if (!isFinite(n) || n <= 0) return ''
    if (n >= 1000000) return Math.round(n / 1000) + 'k'
    if (n >= 1000) return Math.round(n / 1000) + 'k'
    return String(n)
  }

  var ICON = {
    gear: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h8M16 7h4M4 17h4M12 17h8"/><circle cx="14" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>',
    spark: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2 5.7 5.7 2-5.7 2-2 5.7-2-5.7-5.7-2 5.7-2z"/></svg>',
    box: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7.5 4.5v9L12 21l-7.5-4.5v-9z"/><circle cx="12" cy="12" r="2.3"/></svg>',
    cloud: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.2 18.5a4.5 4.5 0 0 1-.7-8.95 6 6 0 0 1 11.45 1.5 3.8 3.8 0 0 1-.45 7.45z"/></svg>',
    refresh: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 4v7h-7"/></svg>'
  }

  var main = $('.ag-main')
  var desk = $('.ag-desk')
  var drawer = $('.ag-drawer')
  var navItems = $$('.ag-nav-item')
  var titleEl = $('.ag-mtitle')
  var countEl = $('.ag-mcount')
  var modelsEl = $('.ag-models')
  var judgeEl = $('.ag-judge')
  var groups = main ? $$(':scope > .ag-group', main) : []

  var SECTION_TITLE = {
    model: '模型接入', account: 'B 站账号', sources: '数据来源', voice: '语音输入',
    keys: '快捷键', backup: '备份', about: '关于', danger: '危险区'
  }
  var PANEL_IDS = ['model', 'account', 'sources', 'voice', 'keys', 'backup', 'about', 'danger']

  var S = {
    disposed: false,
    section: 'model',
    ctrl: null,
    seq: 0,
    providers: [],
    modelAccounts: null,
    models: {},
    compact: false,
    compactInfo: null,
    ctxInfo: null,
    drawerProvider: 'apikey',
    saving: false,
    armTimers: {},
    asrTimer: 0,
    qrTimer: 0,
    qrSeq: 0,
    qrBox: null,
    qrExpiresAt: 0,
    panels: {},
    drawerRefs: null,
    cache: {}
  }

  /* ---------- 面板容器 ---------- */
  var panelsHost = []
  if (main) {
    PANEL_IDS.forEach(function (id) {
      var p = mk('div', 'ag-panel')
      p.setAttribute('data-panel', id)
      p.hidden = true
      main.appendChild(p)
      S.panels[id] = p
    })
  }

  function panelStatus(panel, kind, text, retry) {
    if (!panel) return
    clear(panel)
    if (kind === 'loading') {
      panel.appendChild(mk('div', 'v16-loading', text || '正在读取…'))
      return
    }
    var box = mk('div', 'ag-prow ag-prow-msg')
    box.appendChild(mk('span', 'ag-pk', text || (kind === 'error' ? '读取失败' : '暂无数据')))
    if (retry) {
      var b = mk('button', 'ag-btn ag-btn-sec ag-panel-btn', '重试')
      b.type = 'button'
      b.style.width = 'auto'
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); retry() })
      box.appendChild(b)
    }
    panel.appendChild(box)
  }

  function prow(k, v, cls) {
    var row = mk('div', 'ag-prow' + (cls ? ' ' + cls : ''))
    row.appendChild(mk('span', 'ag-pk', k))
    row.appendChild(mk('span', 'ag-pv', v == null || v === '' ? '—' : String(v)))
    return row
  }
  function switchRow(label, on, onChange, hint, cls) {
    var row = mk('div', 'ag-switch-row' + (cls ? ' ' + cls : ''))
    row.appendChild(mk('span', 'ag-switch-k', label))
    if (hint) row.appendChild(mk('span', 'ag-switch-hint', hint))
    var st = mk('span', 'ag-switch-st', on ? '开' : '关')
    var sw = mk('button', 'ag-switch' + (on ? ' on' : ''))
    sw.type = 'button'
    sw.setAttribute('role', 'switch')
    sw.setAttribute('aria-checked', on ? 'true' : 'false')
    sw.setAttribute('aria-label', label)
    function paint(v) {
      sw.classList.toggle('on', !!v)
      sw.setAttribute('aria-checked', v ? 'true' : 'false')
      st.textContent = v ? '开' : '关'
    }
    sw.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation()
      var next = sw.getAttribute('aria-checked') !== 'true'
      paint(next)
      try { onChange(next, function revert() { paint(!next) }) } catch (err) { paint(!next) }
    })
    row.appendChild(st)
    row.appendChild(sw)
    row._paint = paint
    row._sw = sw
    return row
  }
  function actionBtn(label, cls, onClick) {
    var b = mk('button', 'ag-btn ' + (cls || 'ag-btn-sec') + ' ag-panel-btn', label)
    b.type = 'button'
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); onClick(b) })
    return b
  }
  function armClick(btn, key, hint, fn) {
    if (!btn) return
    if (btn.dataset.armed === '1') {
      btn.dataset.armed = ''
      btn.classList.remove('is-armed')
      window.clearTimeout(S.armTimers[key])
      fn()
      return
    }
    btn.dataset.armed = '1'
    btn.classList.add('is-armed')
    toast(hint || '再点一次确认')
    window.clearTimeout(S.armTimers[key])
    S.armTimers[key] = window.setTimeout(function () {
      if (!btn.isConnected) return
      btn.dataset.armed = ''
      btn.classList.remove('is-armed')
    }, 2600)
  }

  /* ---------- 分区切换 ---------- */
  function navKey(a) {
    var href = a.getAttribute('href') || ''
    var m = href.match(/#([a-z]+)/i)
    return m ? m[1].toLowerCase() : 'model'
  }
  function setSection(id) {
    if (!SECTION_TITLE[id]) id = 'model'
    S.section = id
    var isModel = id === 'model'
    groups.forEach(function (g) { g.style.display = isModel ? '' : 'none' })
    if (modelsEl) modelsEl.style.display = isModel ? '' : 'none'
    if (judgeEl) judgeEl.style.display = isModel ? '' : 'none'
    Object.keys(S.panels).forEach(function (k) { S.panels[k].hidden = !(k === id) })
    if (titleEl) titleEl.textContent = SECTION_TITLE[id] || '设置'
    updateHeaderCount()
    if (main) main.scrollTop = 0
    if (!isModel && desk) desk.classList.remove('is-drawer-closed')
    if (id !== 'model' && !S.loadedSections[id]) loadSection(id)
  }
  S.loadedSections = {}

  function updateHeaderCount() {
    if (!countEl) return
    var id = S.section
    if (id === 'model') {
      var ps = S.providers
      if (!ps.length) { countEl.textContent = S.modelAccounts === null ? '…' : '0 / 0 可用'; return }
      var usable = ps.filter(function (p) { return p && p.usable }).length
      countEl.textContent = usable + ' / ' + ps.length + ' 可用'
    } else if (id === 'account') {
      var c = S.cache.account
      countEl.textContent = c && c.state ? (c.state.logged_in ? '已登录' : '未登录') : '…'
    } else if (id === 'sources') {
      var s = S.cache.sources
      countEl.textContent = s && s.sources ? (s.sources.length + ' 个来源') : '…'
    } else if (id === 'voice') {
      var v = S.cache.voice
      if (!v) countEl.textContent = '…'
      else countEl.textContent = v.loaded ? '已就绪' : (v.installed ? '已安装未加载' : (v.job && v.job.running ? '安装中' : '未安装'))
    } else if (id === 'keys') {
      countEl.textContent = '4 组'
    } else if (id === 'backup') {
      var b = S.cache.backup
      countEl.textContent = b ? (b.empty ? '暂无备份' : ('本机 ' + b.count + ' 份')) : '…'
    } else if (id === 'about') {
      var ab = S.cache.about
      countEl.textContent = ab && ab.version ? ('v' + ab.version) : '…'
    } else if (id === 'danger') {
      countEl.textContent = '不可撤销'
    }
  }

  navItems.forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault()
      var key = navKey(a)
      navItems.forEach(function (item) {
        var on = item === a
        item.classList.toggle('on', on)
        if (on) item.setAttribute('aria-current', 'page')
        else item.removeAttribute('aria-current')
      })
      setSection(key)
      toast('设置分区：' + (SECTION_TITLE[key] || key))
    })
  })

  /* ---------- 模型接入 ---------- */
  function formatProviderStatus(p) {
    if (!p) return { label: '—', cls: 'ag-status-off' }
    if (p.selected) {
      if (p.usable) return { label: '在用', cls: 'ag-status-on' }
      return { label: p.configured ? '在用 · 不可用' : '在用 · 未配置', cls: 'ag-status-bad' }
    }
    if (p.usable) return { label: '可用', cls: 'ag-status-off' }
    if (p.configured) return { label: '不可用', cls: 'ag-status-bad' }
    return { label: '没配', cls: 'ag-status-off' }
  }

  function buildProviderCard(p, idx) {
    var on = !!p.selected
    var stt = formatProviderStatus(p)
    var bad = on && !p.usable
    var card = mk('article', on ? 'ag-model-on' : 'ag-model-off')
    if (bad) card.classList.add('is-bad')
    card.setAttribute('data-provider', String(p.provider || ''))
    card.setAttribute('aria-label', (p.name || p.provider || '通道') + ' · ' + stt.label)
    var tile = mk('span', on ? 'ag-mt-on' : 'ag-mt-off')
    tile.setAttribute('aria-hidden', 'true')
    tile.innerHTML = on ? ICON.spark : (idx % 2 === 0 ? ICON.box : ICON.cloud)
    card.appendChild(tile)
    var mainBox = mk('div', 'ag-m-main')
    mainBox.appendChild(mk('h3', on ? 'ag-m-name-on' : 'ag-m-name', p.name || p.provider || '通道'))
    if (on) {
      var chips = mk('div', 'ag-chips')
      if (p.model) chips.appendChild(mk('span', 'ag-chip', String(p.model)))
      var ctx = fmtCtx(p.ctx)
      if (ctx) chips.appendChild(mk('span', 'ag-chip', ctx + ' 上下文'))
      if (p.latency_ms != null && isFinite(Number(p.latency_ms))) chips.appendChild(mk('span', 'ag-chip', Math.round(Number(p.latency_ms)) + 'ms'))
      if (bad) chips.appendChild(mk('span', 'ag-chip ag-chip-bad', '不可用'))
      if (!chips.firstChild) chips.appendChild(mk('span', 'ag-chip', '—'))
      mainBox.appendChild(chips)
      if (bad) {
        var whyOn = p.why ? String(p.why) : (p.configured ? '当前选中但不可用' : '当前选中但还没配置')
        mainBox.appendChild(mk('div', 'ag-m-sub', whyOn))
      }
    } else {
      var why = p.why ? String(p.why) : (p.configured ? (p.usable ? '可用' : '不可用') : '还没配置')
      mainBox.appendChild(mk('div', 'ag-m-sub', (p.model ? String(p.model) + ' · ' : '') + why))
    }
    card.appendChild(mainBox)
    var side = mk('div', on ? 'ag-m-side' : 'ag-m-act')
    side.appendChild(providerStatusEl(stt))
    var setBtn = mk('button', 'ag-set' + (on ? ' on' : ''))
    setBtn.type = 'button'
    setBtn.setAttribute('data-provider', String(p.provider || ''))
    setBtn.setAttribute('aria-label', '设置 ' + (p.name || p.provider || ''))
    setBtn.appendChild(svgIcon(ICON.gear))
    setBtn.appendChild(mk('span', '', '设置'))
    side.appendChild(setBtn)
    card.appendChild(side)
    return card
  }
  function providerStatusEl(stt) {
    var s = mk('span', 'ag-status ' + stt.cls)
    var dot = mk('i', 'dot'); s.appendChild(dot)
    s.appendChild(document.createTextNode(stt.label))
    return s
  }

  function renderModelError(msg) {
    if (!modelsEl) return
    clear(modelsEl)
    var row = mk('div', 'ag-prow ag-prow-msg')
    row.appendChild(mk('span', 'ag-pk', '模型通道读取失败：' + msg))
    row.appendChild(actionBtn('重试', 'ag-btn-sec', function () { loadModel() }))
    modelsEl.appendChild(row)
  }

  function renderModel() {
    if (!modelsEl) return
    clear(modelsEl)
    if (!S.providers.length) {
      var row = mk('div', 'ag-prow ag-prow-msg')
      row.appendChild(mk('span', 'ag-pk', '没有可用的模型通道'))
      row.appendChild(actionBtn('刷新', 'ag-btn-sec', function () { loadModel() }))
      modelsEl.appendChild(row)
      updateHeaderCount()
      return
    }
    S.providers.forEach(function (p, i) {
      var card = buildProviderCard(p, i)
      card.style.setProperty('--mv-i', String(Math.min(i, 12)))
      modelsEl.appendChild(card)
    })
    updateHeaderCount()
    renderModelPanel()
  }

  function renderModelPanel() {
    var panel = S.panels.model
    if (!panel) return
    clear(panel)
    panel.appendChild(switchRow('上下文自动压缩', S.compact, function (next, revert) {
      V.api.post('/api/agent/compact', { on: next }, { retry: 0, timeoutMs: 10000 }).then(function (res) {
        if (S.disposed) return
        if (!res.ok || !res.data) { revert(); toast('切换失败：' + errText(res.error)); return }
        var d = res.data
        if (d.ok === false) { revert(); toast('切换失败：' + (d.error || '服务端拒绝')); return }
        S.compact = d.on != null ? !!d.on : next
        S.compactInfo = d
        toast(d.note || (S.compact ? '已开启上下文自动压缩' : '已关闭上下文自动压缩'))
        renderModelPanel()
      }).catch(function (e) {
        if (S.disposed) return
        revert()
        console.warn('[v16data] compact', e)
        toast('切换失败：' + String((e && e.message) || e || ''))
      })
    }, null))
    var info = S.compactInfo
    if (info && info.note) panel.appendChild(prow('压缩结果', String(info.note)))
    var ctx = S.ctxInfo
    if (ctx) {
      var parts = []
      if (ctx.provider) parts.push('通道 ' + ctx.provider)
      if (ctx.model) parts.push('模型 ' + ctx.model)
      if (ctx.window) parts.push('窗口 ' + fmtCtx(ctx.window) + ' tokens')
      if (ctx.last_prompt_tokens != null) parts.push('上次用量 ' + ctx.last_prompt_tokens + ' tok' + (ctx.used_pct != null ? '（' + ctx.used_pct + '%）' : ''))
      if (ctx.kept != null) parts.push('留原文 ' + ctx.kept + ' 条')
      if (ctx.folded != null) parts.push('折叠 ' + ctx.folded + ' 条')
      if (parts.length) panel.appendChild(prow('上下文', parts.join(' · ')))
      panel.appendChild(prow('说明', '上下文压缩为服务端每轮即时生效；这里是本机实测数字。'))
    } else {
      panel.appendChild(prow('上下文', '还没有读到 context_status（点刷新可重试）'))
    }
  }

  function loadModel() {
    var my = ++S.seq
    if (S.ctrl) { try { S.ctrl.abort() } catch (e) { /* ignore */ } }
    S.ctrl = new AbortController()
    var sig = S.ctrl.signal
    if (modelsEl) {
      clear(modelsEl)
      var load = mk('div', 'v16-loading', '正在读取模型通道…')
      modelsEl.appendChild(load)
    }
    Promise.all([
      V.api.get('/api/model-accounts', { signal: sig, timeoutMs: 15000 }),
      V.api.tool('context_status', {}, { signal: sig, timeoutMs: 10000 })
    ]).then(function (out) {
      if (S.disposed || my !== S.seq) return
      var accRes = out[0], ctxRes = out[1]
      if (ctxRes && ctxRes.ok && ctxRes.data) S.ctxInfo = ctxRes.data
      if (accRes && accRes.ok && accRes.data && accRes.data.ok !== false) {
        S.modelAccounts = accRes.data
        S.providers = Array.isArray(accRes.data.providers) ? accRes.data.providers : []
        renderModel()
        paintDrawer()
        return
      }
      // 退回 ai_providers 工具（N7 不可用时的只读兜底）
      V.api.tool('ai_providers', {}, { signal: sig, timeoutMs: 15000 }).then(function (r2) {
        if (S.disposed || my !== S.seq) return
        if (!r2.ok || !r2.data) {
          renderModelError(errText((accRes && accRes.error) || (r2 && r2.error)))
          return
        }
        var d = r2.data
        S.modelAccounts = { current: d.current, current_name: d.current_name, model: d.model, function: d.function, ctx: d.ctx, providers: d.providers || [], presets: [] }
        S.providers = Array.isArray(d.providers) ? d.providers : []
        renderModel()
        paintDrawer()
      }).catch(function (e) {
        if (S.disposed || my !== S.seq) return
        console.warn('[v16data] ai_providers', e)
        renderModelError(String((e && e.message) || e || ''))
      })
    }).catch(function (e) {
      if (S.disposed || my !== S.seq) return
      console.warn('[v16data] model accounts', e)
      renderModelError(String((e && e.message) || e || ''))
    })
  }

  /* ---------- 抽屉「自己的 API」 ---------- */
  function ensureDrawer() {
    if (S.drawerRefs) return S.drawerRefs
    var body = $('.ag-dr-body')
    if (!body) return null
    clear(body)
    var fieldSeq = 0
    function field(label, inner) {
      var f = mk('div', 'ag-field')
      f.style.setProperty('--mv-i', String(fieldSeq++))
      f.appendChild(mk('span', 'ag-fl', label))
      f.appendChild(inner)
      return f
    }
    // 厂家
    var selBox = mk('div', 'ag-select')
    var sel = mk('select', 'ag-inp')
    sel.setAttribute('aria-label', '模型厂家预设')
    selBox.appendChild(sel)
    var caret = svgIcon('<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>')
    selBox.appendChild(caret)
    body.appendChild(field('厂家', selBox))
    // 地址
    var addrBox = mk('div', 'ag-input ag-mono')
    var addrInp = mk('input', 'ag-inp')
    addrInp.type = 'text'
    addrInp.placeholder = 'https://api.example.com/v1'
    addrInp.setAttribute('aria-label', '模型接口地址')
    addrInp.spellcheck = false
    addrBox.appendChild(addrInp)
    body.appendChild(field('地址', addrBox))
    // Key
    var keyBox = mk('div', 'ag-input ag-mono ag-key')
    var keyInp = mk('input', 'ag-inp')
    keyInp.type = 'password'
    keyInp.autocomplete = 'off'
    keyInp.setAttribute('aria-label', 'API Key')
    var keyMask = mk('span', 'ag-key-mask', '')
    keyBox.appendChild(keyInp)
    keyBox.appendChild(keyMask)
    body.appendChild(field('API Key', keyBox))
    // 型号
    var modelWrap = mk('div')
    var inline = mk('div', 'ag-inline')
    var modelBox = mk('div', 'ag-input ag-mono')
    var modelInp = mk('input', 'ag-inp')
    modelInp.type = 'text'
    modelInp.placeholder = '模型名'
    modelInp.setAttribute('aria-label', '模型名')
    modelInp.spellcheck = false
    modelBox.appendChild(modelInp)
    inline.appendChild(modelBox)
    var pullBtn = mk('button', 'ag-pull')
    pullBtn.type = 'button'
    pullBtn.appendChild(svgIcon(ICON.refresh))
    pullBtn.appendChild(mk('span', '', '拉取'))
    inline.appendChild(pullBtn)
    modelWrap.appendChild(inline)
    var pulled = mk('div', 'ag-pulled')
    pulled.setAttribute('role', 'listbox')
    pulled.setAttribute('aria-label', '拉回的型号')
    modelWrap.appendChild(pulled)
    body.appendChild(field('型号', modelWrap))
    // 上下文窗宽
    var ctxBox = mk('div', 'ag-input ag-mono ag-ctx')
    var ctxInp = mk('input', 'ag-inp')
    ctxInp.type = 'text'
    ctxInp.inputMode = 'numeric'
    ctxInp.placeholder = '如 128000'
    ctxInp.setAttribute('aria-label', '上下文窗宽 tokens')
    ctxBox.appendChild(ctxInp)
    ctxBox.appendChild(mk('em', '', 'tokens'))
    body.appendChild(field('上下文窗宽', ctxBox))
    // 探针
    var probe = mk('div', 'ag-probe')
    probe.setAttribute('aria-label', '连通状态')
    probe.appendChild(mk('i', 'dot'))
    var probeSpan = mk('span', '', '未检测')
    probe.appendChild(probeSpan)
    var probeB = mk('b', '', '—')
    probe.appendChild(probeB)
    probe.appendChild(mk('span', 'ag-probe-ms', '—'))
    body.appendChild(probe)

    var refs = {
      sel: sel, addr: addrInp, keyBox: keyBox, keyInp: keyInp, keyMask: keyMask,
      model: modelInp, pull: pullBtn, pulled: pulled, ctx: ctxInp, ctxBox: ctxBox,
      probe: probe, probeSpan: probeSpan, probeB: probeB, probeMs: $('.ag-probe-ms', probe),
      addrBox: addrBox, modelBox: modelBox
    }
    S.drawerRefs = refs

    sel.addEventListener('change', function () {
      if (S.drawerProvider !== 'apikey') return
      var presets = (S.modelAccounts && S.modelAccounts.presets) || []
      var p = null
      presets.forEach(function (x) { if (String(x.id) === String(sel.value)) p = x })
      if (p) {
        refs.addr.value = p.base_url || ''
        if (p.model && !refs.model.value) refs.model.value = p.model
        if (!p.base_url) refs.addr.focus()
      }
    })
    pullBtn.addEventListener('click', pullModels)
    keyBox.addEventListener('click', function (e) { if (e.target === keyBox) keyInp.focus() })
    var foot = $('.ag-dr-foot')
    if (foot) {
      var pri = $('.ag-btn-pri', foot), sec = $('.ag-btn-sec', foot), quiet = $('.ag-btn-quiet', foot)
      if (pri) pri.addEventListener('click', saveDrawer)
      if (sec) sec.addEventListener('click', probeProvider)
      if (quiet) quiet.addEventListener('click', function () {
        var p = currentDrawerProvider()
        if (!p || p.provider !== 'apikey') { toast('只有「自己的 Key」通道需要清 Key'); return }
        armClick(quiet, 'clear-key', '再点一次确认清掉 Key（会写本机配置）', clearKey)
      })
    }
    return refs
  }

  function currentDrawerProvider() {
    var list = S.providers || []
    for (var i = 0; i < list.length; i++) if (String(list[i].provider) === String(S.drawerProvider)) return list[i]
    for (var j = 0; j < list.length; j++) if (list[j].provider === 'apikey') return list[j]
    return list[0] || null
  }

  function paintDrawer() {
    var refs = ensureDrawer()
    if (!refs) return
    var p = currentDrawerProvider()
    var foot = $('.ag-dr-foot')
    var pri = foot ? $('.ag-btn-pri', foot) : null
    var sec = foot ? $('.ag-btn-sec', foot) : null
    var quiet = foot ? $('.ag-btn-quiet', foot) : null
    if (!p) {
      refs.sel.disabled = true
      refs.addr.disabled = true
      refs.keyInp.disabled = true
      refs.model.disabled = true
      refs.ctx.disabled = true
      refs.pull.disabled = true
      refs.probeSpan.textContent = '尚未读到通道'
      return
    }
    var isKey = p.provider === 'apikey'
    var presets = (S.modelAccounts && Array.isArray(S.modelAccounts.presets)) ? S.modelAccounts.presets : []
    // 厂家下拉
    clear(refs.sel)
    if (isKey && presets.length) {
      presets.forEach(function (pr) {
        var o = mk('option', '', pr.name || pr.id)
        o.value = String(pr.id)
        refs.sel.appendChild(o)
      })
      var curBase = String(refs.addr && refs.addr.value ? refs.addr.value : (p.base_url || '')).trim().replace(/\/+$/, '').toLowerCase()
      var hit = ''
      presets.forEach(function (pr) {
        if (String(pr.base_url || '').trim().replace(/\/+$/, '').toLowerCase() === curBase && curBase) hit = String(pr.id)
      })
      refs.sel.value = hit || 'custom'
      refs.sel.disabled = false
    } else if (isKey) {
      var o2 = mk('option', '', p.name || '自己的 Key')
      o2.value = 'apikey'
      refs.sel.appendChild(o2)
      refs.sel.disabled = true
    } else {
      var o3 = mk('option', '', p.name || p.provider)
      o3.value = String(p.provider || '')
      refs.sel.appendChild(o3)
      refs.sel.disabled = true
    }
    // 地址
    if (isKey) {
      refs.addr.disabled = false
      refs.addr.value = p.base_url || ''
      if (!refs.addr.value && presets.length && refs.sel.value !== 'custom') {
        presets.forEach(function (pr) { if (String(pr.id) === refs.sel.value) refs.addr.value = pr.base_url || '' })
      }
    } else {
      refs.addr.disabled = true
      refs.addr.value = '登录态（由平台 CLI / 账号管理）'
    }
    // Key
    if (isKey) {
      refs.keyInp.disabled = false
      refs.keyInp.value = ''
      refs.keyInp.placeholder = p.key_masked ? String(p.key_masked) : 'sk-...'
      refs.keyMask.textContent = p.configured ? ('已配：' + (p.key_masked || '••••')) : '未填写'
      refs.keyBox.classList.toggle('is-empty', !p.configured)
      refs.keyBox.removeAttribute('aria-pressed')
    } else {
      refs.keyInp.disabled = true
      refs.keyInp.value = ''
      refs.keyInp.placeholder = '登录态'
      refs.keyMask.textContent = '不用 Key'
      refs.keyBox.classList.remove('is-empty')
    }
    // 型号
    refs.model.disabled = false
    refs.model.value = p.model || (S.modelAccounts && S.modelAccounts.model) || ''
    refs.pull.disabled = false
    // 窗宽
    if (isKey) {
      refs.ctx.disabled = false
      refs.ctx.value = p.ctx != null ? String(p.ctx) : (S.modelAccounts && S.modelAccounts.ctx != null ? String(S.modelAccounts.ctx) : '')
    } else {
      refs.ctx.disabled = true
      refs.ctx.value = p.ctx != null ? String(p.ctx) : (S.modelAccounts && S.modelAccounts.ctx != null ? String(S.modelAccounts.ctx) : '—')
    }
    // 拉回的型号
    renderPulledModels()
    // 探针条
    var bad = !p.usable
    refs.probe.classList.toggle('is-bad', bad)
    if (p.last_probe_at || p.latency_ms != null) {
      refs.probeSpan.textContent = p.usable ? '上次连通' : '上次不可用'
      refs.probeMs.textContent = p.latency_ms != null ? Math.round(Number(p.latency_ms)) + 'ms' : '—'
    } else {
      refs.probeSpan.textContent = p.usable ? '可用' : (p.configured ? '不可用' : '未配置')
      refs.probeMs.textContent = '—'
    }
    refs.probeB.textContent = p.model || '—'
    refs.probe.setAttribute('aria-label', refs.probeSpan.textContent + ' · ' + refs.probeB.textContent + ' · ' + refs.probeMs.textContent)
    // 底部按钮
    if (pri) {
      pri.textContent = isKey ? (p.selected ? '存下来' : '保存并设为当前') : '设为当前'
      pri.disabled = !isKey && !!p.selected
    }
    if (sec) sec.disabled = false
    if (quiet) {
      quiet.disabled = !isKey || !p.configured
      quiet.textContent = '清掉 Key'
    }
  }

  function renderPulledModels() {
    var refs = S.drawerRefs
    if (!refs) return
    var list = S.models[S.drawerProvider] || null
    clear(refs.pulled)
    if (!list) {
      var hint = mk('span', 'ag-pulled-hint', '点「拉取」现场问 /models，拉不到就手填型号')
      refs.pulled.appendChild(hint)
      return
    }
    if (!list.length) {
      refs.pulled.appendChild(mk('span', 'ag-pulled-hint', '没有拉到型号，请手填'))
      return
    }
    list.slice(0, 12).forEach(function (m) {
      var id = String(m.id || m.name || m || '')
      if (!id) return
      var b = mk('button', 'ag-mchip' + (refs.model.value === id ? ' on' : ''))
      b.type = 'button'
      b.setAttribute('role', 'option')
      b.setAttribute('aria-selected', refs.model.value === id ? 'true' : 'false')
      b.appendChild(mk('span', '', id))
      if (m && m.ctx) b.appendChild(mk('em', '', fmtCtx(m.ctx)))
      b.addEventListener('click', function () {
        refs.model.value = id
        if (m && m.ctx) refs.ctx.value = String(m.ctx)
        renderPulledModels()
        toast('已选型号：' + id)
      })
      refs.pulled.appendChild(b)
    })
  }

  function pullModels() {
    var refs = S.drawerRefs
    if (!refs) return
    var p = currentDrawerProvider()
    if (!p) return
    if (p.provider === 'apikey') {
      var base = (refs.addr.value || '').trim()
      var key = (refs.keyInp.value || '').trim()
      if (!base) { toast('先填地址'); refs.addr.focus(); return }
      refs.pull.classList.add('is-busy')
      toast('正在拉取型号…')
      V.api.tool('ai_models_probe', { base_url: base, api_key: key || undefined }, { timeoutMs: 35000 }).then(function (res) {
        refs.pull.classList.remove('is-busy')
        if (S.disposed) return
        if (!res.ok || !res.data || res.data.ok === false) {
          toast('拉取失败：' + errText(res.error || { kind: 'business', message: (res.data && res.data.error) || '拉不到型号' }))
          return
        }
        var d = res.data
        var list = Array.isArray(d.models) ? d.models : []
        S.models[p.provider] = list.map(function (m) { return { id: String(m.id || m.name || ''), ctx: m.ctx || null } }).filter(function (m) { return m.id })
        renderPulledModels()
        refs.pull.classList.add('is-done')
        window.setTimeout(function () { if (refs.pull) refs.pull.classList.remove('is-done') }, 900)
        toast(d.say || ('拉到 ' + S.models[p.provider].length + ' 个型号'))
      }).catch(function (e) {
        refs.pull.classList.remove('is-busy')
        if (S.disposed) return
        console.warn('[v16data] ai_models_probe', e)
        toast('拉取失败：' + String((e && e.message) || e || ''))
      })
    } else {
      refs.pull.classList.add('is-busy')
      toast('正在拉取型号…')
      V.api.tool('ai_models', { provider: p.provider }, { timeoutMs: 35000 }).then(function (res) {
        refs.pull.classList.remove('is-busy')
        if (S.disposed) return
        if (!res.ok || !res.data) { toast('拉取失败：' + errText(res.error)); return }
        var d = res.data
        var arr = Array.isArray(d.models) ? d.models : (Array.isArray(d.items) ? d.items : [])
        S.models[p.provider] = arr.map(function (m) {
          if (typeof m === 'string') return { id: m, ctx: null }
          return { id: String(m.id || m.name || ''), ctx: m.ctx || m.context_window || null }
        }).filter(function (m) { return m.id })
        renderPulledModels()
        toast(d.say || ('拉到 ' + S.models[p.provider].length + ' 个型号'))
      }).catch(function (e) {
        refs.pull.classList.remove('is-busy')
        if (S.disposed) return
        console.warn('[v16data] ai_models', e)
        toast('拉取失败：' + String((e && e.message) || e || ''))
      })
    }
  }

  function saveDrawer() {
    var refs = S.drawerRefs
    if (!refs || S.saving) return
    var p = currentDrawerProvider()
    if (!p) return
    if (p.provider === 'apikey') {
      var baseUrl = (refs.addr.value || '').trim()
      var model = (refs.model.value || '').trim()
      var apiKey = (refs.keyInp.value || '').trim()
      var ctxRaw = (refs.ctx.value || '').trim()
      if (!baseUrl) { toast('地址不能为空'); refs.addr.focus(); return }
      if (!model) { toast('型号不能为空'); refs.model.focus(); return }
      var body = { base_url: baseUrl, model: model }
      if (apiKey) body.api_key = apiKey
      if (ctxRaw !== '') {
        var ctxNum = Number(ctxRaw)
        if (!isFinite(ctxNum) || ctxNum <= 0 || Math.floor(ctxNum) !== ctxNum) {
          toast('上下文窗宽要填正整数（例如 128000）')
          refs.ctx.focus()
          return
        }
        body.ctx = Math.round(ctxNum)
      }
      S.saving = true
      var pri = $('.ag-dr-foot .ag-btn-pri')
      if (pri) { pri.disabled = true; pri.textContent = '保存中…' }
      var wasSelected = !!p.selected
      var restoreBtn = function () {
        if (!pri) return
        pri.disabled = false
        var cur = currentDrawerProvider()
        pri.textContent = wasSelected ? '存下来' : '保存并设为当前'
        void cur
      }
      V.api.put('/api/model-accounts/apikey', body, { retry: 0, timeoutMs: 15000 }).then(function (res) {
        S.saving = false
        if (S.disposed) return
        restoreBtn()
        if (!res.ok || !res.data || res.data.ok === false) {
          toast('保存失败：' + errText(res.error || { kind: 'business', message: (res.data && res.data.error) || '服务端拒绝' }))
          return
        }
        var d = res.data
        refs.keyInp.value = ''
        if (pri) pri.classList.add('is-flash')
        window.setTimeout(function () { if (pri) pri.classList.remove('is-flash') }, 600)
        function finish(switched, switchErr) {
          if (S.disposed) return
          // 主 toast 只报保存结果；后端 note 是审计口径说明，不当用户提示。
          var keyMasked = d.key_masked || (d.configured ? '已打码' : '未设置')
          var msg = d.say || ('已保存：模型 ' + (d.model || model) + ' · Key ' + keyMasked)
          if (ctxRaw !== '') msg += d.ctx != null ? (' · 窗宽 ' + d.ctx + ' tokens') : ' · 窗宽没写进去'
          if (switched) msg += ' · 已切到「自己的 Key」'
          else if (wasSelected) msg += ' · 当前通道：自己的 Key'
          else if (switchErr) msg += ' · 但切换当前通道失败：' + switchErr
          toast(msg)
          loadModel()
        }
        if (wasSelected) {
          finish(false, '')
          return
        }
        /* 保存自己的 Key 的语义就是「接下来用它」：之前当前通道若是 WorkBuddy/Trae，
           PUT 只写配置不改 current，界面会一直卡在别的通道回不来。 */
        V.api.tool('ai_use', { provider: 'apikey' }, { write: true, timeoutMs: 15000 }).then(function (r2) {
          if (S.disposed) return
          if (!r2 || !r2.ok || !r2.data) {
            finish(false, errText((r2 && r2.error) || { kind: 'business', message: '服务端拒绝' }))
            return
          }
          finish(true, '')
        }).catch(function (e2) {
          if (S.disposed) return
          console.warn('[v16data] ai_use apikey', e2)
          finish(false, String((e2 && e2.message) || e2 || ''))
        })
      }).catch(function (e) {
        S.saving = false
        restoreBtn()
        if (S.disposed) return
        console.warn('[v16data] model-accounts put', e)
        toast('保存失败：' + String((e && e.message) || e || ''))
      })
    } else {
      // 非 apikey 通道：切换当前使用
      var model2 = (refs.model.value || '').trim()
      S.saving = true
      V.api.tool('ai_use', { provider: p.provider, model: model2 || undefined }, { write: true, timeoutMs: 15000 }).then(function (res) {
        S.saving = false
        if (S.disposed) return
        if (!res.ok || !res.data) { toast('切换失败：' + errText(res.error)); return }
        toast(res.data.say || ('已切到 ' + (p.name || p.provider)))
        loadModel()
      }).catch(function (e) {
        S.saving = false
        if (S.disposed) return
        console.warn('[v16data] ai_use', e)
        toast('切换失败：' + String((e && e.message) || e || ''))
      })
    }
  }

  function probeProvider() {
    var refs = S.drawerRefs
    if (!refs) return
    var p = currentDrawerProvider()
    if (!p) return
    var sec = $('.ag-dr-foot .ag-btn-sec')
    if (sec) sec.disabled = true
    refs.probe.classList.remove('is-pulse'); void refs.probe.offsetWidth; refs.probe.classList.add('is-pulse')
    window.setTimeout(function () { if (refs.probe) refs.probe.classList.remove('is-pulse') }, 700)
    refs.probeSpan.textContent = '测试中…'
    refs.probeMs.textContent = '…'
    toast('正在试一句（可能等几秒）…')
    V.api.tool('ai_probe', { provider: p.provider }, { timeoutMs: 60000 }).then(function (res) {
      if (sec) sec.disabled = false
      if (S.disposed) return
      if (!res.ok || !res.data) {
        refs.probe.classList.add('is-bad')
        refs.probeSpan.textContent = '测试失败'
        refs.probeB.textContent = p.name || p.provider
        refs.probeMs.textContent = '—'
        toast('试一句失败：' + errText(res.error))
        return
      }
      var d = res.data
      var ok = !!d.ok && d.usable !== false
      refs.probe.classList.toggle('is-bad', !ok)
      refs.probeSpan.textContent = ok ? '连通' : '不可用'
      refs.probeB.textContent = d.model || p.model || '—'
      refs.probeMs.textContent = d.elapsed_ms != null ? Math.round(Number(d.elapsed_ms)) + 'ms' : '—'
      refs.probe.setAttribute('aria-label', refs.probeSpan.textContent + ' · ' + refs.probeB.textContent + ' · ' + refs.probeMs.textContent)
      toast(ok ? ('连通：' + refs.probeB.textContent + ' · ' + refs.probeMs.textContent) : ('不可用：' + (d.reason || d.note || d.error || '原因见服务端')))
      loadModel()
    }).catch(function (e) {
      if (sec) sec.disabled = false
      if (S.disposed) return
      console.warn('[v16data] ai_probe', e)
      refs.probe.classList.add('is-bad')
      refs.probeSpan.textContent = '测试失败'
      toast('试一句失败：' + String((e && e.message) || e || ''))
    })
  }

  function clearKey() {
    V.api.tool('ai_apikey_clear', {}, { write: true, confirm: true, timeoutMs: 15000 }).then(function (res) {
      if (S.disposed) return
      if (!res.ok || !res.data) { toast('清 Key 失败：' + errText(res.error)); return }
      toast(res.data.say || 'Key 已清掉')
      loadModel()
    }).catch(function (e) {
      if (S.disposed) return
      console.warn('[v16data] ai_apikey_clear', e)
      toast('清 Key 失败：' + String((e && e.message) || e || ''))
    })
  }

  if (modelsEl) {
    modelsEl.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.ag-set') : null
      if (!btn) return
      e.preventDefault()
      var pid = btn.getAttribute('data-provider') || 'apikey'
      S.drawerProvider = pid
      if (desk) desk.classList.remove('is-drawer-closed')
      paintDrawer()
      var p = null
      S.providers.forEach(function (x) { if (String(x.provider) === String(pid)) p = x })
      toast('正在查看：' + ((p && p.name) || pid))
    })
  }
  var drX = $('.ag-dr-x')
  if (drX) {
    drX.addEventListener('click', function (e) {
      e.preventDefault()
      if (desk) desk.classList.add('is-drawer-closed')
      toast('已收起「自己的 API」抽屉，点设置可重新打开')
    })
  }

  /* ---------- 7 个分区面板 ---------- */
  function loadSection(id) {
    if (!S.panels[id]) return
    var panel = S.panels[id]
    if (id === 'account') return loadAccount(panel)
    if (id === 'sources') return loadSources(panel)
    if (id === 'voice') return loadVoice(panel)
    if (id === 'keys') return paintKeys(panel)
    if (id === 'backup') return loadBackup(panel)
    if (id === 'about') return loadAbout(panel)
    if (id === 'danger') return paintDanger(panel)
  }

  function stopBiliQr() {
    S.qrSeq += 1
    window.clearTimeout(S.qrTimer)
    S.qrTimer = 0
    if (S.qrBox && S.qrBox.parentNode) S.qrBox.parentNode.removeChild(S.qrBox)
    S.qrBox = null
  }

  function startBiliQr(panel) {
    if (!panel) return
    stopBiliQr()
    var my = S.qrSeq
    toast('正在取 B 站登录二维码…')
    V.api.tool('bili_login_qr', {}, { timeoutMs: 15000 }).then(function (res) {
      if (S.disposed || my !== S.qrSeq) return
      var d = res && res.data ? res.data : {}
      if (!res || !res.ok || d.ok === false) {
        var msg = (d && (d.error || d.reason)) || errText((res && res.error) || { kind: 'business', message: '服务端没给二维码' })
        toast('取二维码失败：' + msg)
        return
      }
      var key = String(d.qrcode_key || '')
      if (!key) { toast('取二维码失败：服务端没有返回 qrcode_key'); return }
      var expires = Math.max(30, Number(d.expires_in) || 180)
      S.qrExpiresAt = Date.now() + expires * 1000

      var box = mk('div', 'ag-qr')
      box.setAttribute('role', 'group')
      box.setAttribute('aria-label', 'B 站扫码登录')
      var qrWrap = mk('div', 'ag-qr-img')
      if (d.svg) {
        var img = document.createElement('img')
        img.src = String(d.svg)
        img.alt = 'B 站登录二维码'
        img.width = 176
        img.height = 176
        qrWrap.appendChild(img)
      } else {
        qrWrap.appendChild(mk('span', 'ag-qr-noimg', '二维码图片没生成出来（缺 qrcode 库），用下面的链接打开授权页扫码'))
      }
      box.appendChild(qrWrap)

      var info = mk('div', 'ag-qr-info')
      info.appendChild(mk('b', 'ag-qr-title', '手机 B 站扫码登录'))
      if (d.note) info.appendChild(mk('div', 'ag-qr-sub', String(d.note)))
      var statusEl = mk('div', 'ag-qr-st ag-qr-wait', '正在获取扫码状态…')
      statusEl.setAttribute('role', 'status')
      statusEl.setAttribute('aria-live', 'polite')
      info.appendChild(statusEl)
      if (d.url) {
        var link = mk('a', 'ag-qr-link', '打不开二维码？打开授权链接')
        link.href = String(d.url)
        link.target = '_blank'
        link.rel = 'noreferrer'
        info.appendChild(link)
      }
      var acts = mk('div', 'ag-qr-acts')
      var again = actionBtn('重新获取', 'ag-btn-sec ag-mini-qr', function () { startBiliQr(panel) })
      var close = actionBtn('收起', 'ag-btn-sec ag-mini-qr', function () { stopBiliQr() })
      acts.appendChild(again)
      acts.appendChild(close)
      info.appendChild(acts)
      box.appendChild(info)
      panel.appendChild(box)
      S.qrBox = box

      function setStatus(txt, cls) {
        if (!statusEl) return
        statusEl.className = 'ag-qr-st ' + (cls || 'ag-qr-wait')
        statusEl.textContent = String(txt || '')
      }
      function schedule(sec) {
        if (S.disposed || my !== S.qrSeq) return
        if (Date.now() >= S.qrExpiresAt) {
          setStatus('二维码过期了，点「重新获取」或上方「扫码登录」再取一张', 'ag-qr-bad')
          S.qrTimer = 0
          return
        }
        S.qrTimer = window.setTimeout(poll, Math.max(2, Number(sec) || 5) * 1000)
      }
      function success(dd) {
        setStatus('登录成功：' + (dd.state || '凭证已存本机'), 'ag-qr-ok')
        toast(dd.say || 'B 站扫码登录成功，凭证已存进本机')
        window.clearTimeout(S.qrTimer)
        S.qrTimer = 0
        window.setTimeout(function () {
          if (S.disposed || my !== S.qrSeq) return
          stopBiliQr()
          if (S.section === 'account' && S.panels.account) loadAccount(S.panels.account)
        }, 650)
      }
      function poll() {
        S.qrTimer = 0
        if (S.disposed || my !== S.qrSeq) return
        if (!box.isConnected) { stopBiliQr(); return }
        if (Date.now() >= S.qrExpiresAt) {
          setStatus('二维码过期了，点「重新获取」或上方「扫码登录」再取一张', 'ag-qr-bad')
          return
        }
        V.api.tool('bili_login_poll', { qrcode_key: key }, { timeoutMs: 15000 }).then(function (r) {
          if (S.disposed || my !== S.qrSeq) return
          var dd = r && r.data ? r.data : {}
          var code = Number(dd.code)
          if ((r && r.ok && dd.ok !== false) || code === 0) { success(dd); return }
          if (code === 86101) {
            setStatus('还没扫：请用手机 B 站扫上面的码', 'ag-qr-wait')
            schedule(dd.refresh_in)
            return
          }
          if (code === 86090) {
            setStatus('已扫码，请在手机上点确认…', 'ag-qr-wait')
            schedule(dd.refresh_in)
            return
          }
          if (code === 86038) {
            setStatus('二维码过期了，点「重新获取」或上方「扫码登录」再取一张', 'ag-qr-bad')
            return
          }
          var stateTx = String(dd.state || '')
          if (stateTx) setStatus('扫码状态：' + stateTx, 'ag-qr-bad')
          else {
            var em = (dd.error && String(dd.error)) || (r && r.error && r.error.message) || '查询扫码状态失败'
            if (em === '工具自己判定这次没成') em = '扫码状态查询没成功'
            setStatus('扫码失败：' + em, 'ag-qr-bad')
          }
          /* 临时错误（网络抖动）按 refresh_in 再试一次；明确过期/失败则不自动重试 */
          if (dd.refresh_in && Number(dd.refresh_in) > 0) schedule(dd.refresh_in)
        }).catch(function (e) {
          if (S.disposed || my !== S.qrSeq) return
          setStatus('查询扫码状态失败：' + String((e && e.message) || e || ''), 'ag-qr-bad')
        })
      }
      poll()
    }).catch(function (e) {
      if (S.disposed || my !== S.qrSeq) return
      console.warn('[v16data] bili_login_qr', e)
      toast('取二维码失败：' + String((e && e.message) || e || ''))
    })
  }

  function loadAccount(panel) {
    stopBiliQr()
    panelStatus(panel, 'loading', '正在读取 B 站登录状态…')
    Promise.all([
      V.api.tool('bili_login_state', {}, { timeoutMs: 15000 }),
      V.api.tool('bili_sync', {}, { timeoutMs: 10000 })
    ]).then(function (out) {
      if (S.disposed) return
      var stRes = out[0], syncRes = out[1]
      if (!stRes.ok || !stRes.data) {
        panelStatus(panel, 'error', 'B 站账号读取失败：' + errText(stRes.error), function () { loadAccount(panel) })
        return
      }
      var st = stRes.data
      var syncOn = syncRes.ok && syncRes.data ? !!syncRes.data.on : false
      S.cache.account = { state: st }
      S.loadedSections.account = true
      clear(panel)
      var sw = switchRow('进度同步到 B 站', syncOn, function (next, revert) {
        V.api.tool('bili_sync', { on: next }, { write: true, timeoutMs: 15000 }).then(function (res) {
          if (S.disposed) return
          if (!res.ok || !res.data) { revert(); toast('切换失败：' + errText(res.error)); return }
          toast(res.data.say || ('进度同步：' + (res.data.on ? '开' : '关')))
        }).catch(function (e) { revert(); console.warn('[v16data] bili_sync', e); toast('切换失败：' + String((e && e.message) || e || '')) })
      })
      panel.appendChild(sw)
      var statusText = st.logged_in ? ('已登录' + (st.uname ? ' · ' + st.uname : '') + (st.expires_in_days != null ? ' · 约剩 ' + st.expires_in_days + ' 天' : '')) : (st.note || '未登录')
      panel.appendChild(prow('绑定状态', statusText))
      panel.appendChild(prow('登录方式', '扫码会话 / 本机凭证（不读浏览器 Cookie）'))
      if (st.note) panel.appendChild(prow('说明', String(st.note)))
      var acts = mk('div', 'ag-panel-acts')
      acts.appendChild(actionBtn('扫码登录', 'ag-btn-sec', function () { startBiliQr(panel) }))
      acts.appendChild(actionBtn('刷新状态', 'ag-btn-sec', function () { loadAccount(panel) }))
      if (st.logged_in) {
        var lg = actionBtn('退出登录', 'ag-btn-quiet', function (b) {
          armClick(b, 'bili-logout', '再点一次确认退出 B 站登录（清掉本机凭证）', function () {
            V.api.tool('bili_logout', {}, { timeoutMs: 15000 }).then(function (res) {
              if (S.disposed) return
              if (!res.ok || !res.data) { toast('退出失败：' + errText(res.error)); return }
              toast(res.data.say || '已退出登录')
              loadAccount(panel)
            }).catch(function (e) { console.warn('[v16data] bili_logout', e); toast('退出失败：' + String((e && e.message) || e || '')) })
          })
        })
        acts.appendChild(lg)
      }
      panel.appendChild(acts)
      updateHeaderCount()
    }).catch(function (e) {
      if (S.disposed) return
      console.warn('[v16data] bili_login_state', e)
      panelStatus(panel, 'error', 'B 站账号读取失败：' + String((e && e.message) || e || ''), function () { loadAccount(panel) })
    })
  }

  function connectXmind(panel) {
    toast('正在取 XMind 授权链接…')
    V.api.tool('xmind_connect', {}, { timeoutMs: 30000 }).then(function (res) {
      if (S.disposed) return
      var d = res && res.data ? res.data : {}
      if (!res || !res.ok || d.ok === false) {
        toast('连 XMind 失败：' + errText((res && res.error) || { kind: 'business', message: d.error || '服务端没给授权链接' }))
        return
      }
      if (d.connected || d.already) {
        toast(d.say || 'XMind 已经连着了')
        loadSources(panel)
        return
      }
      var url = String(d.url || '')
      if (!url) { toast('没拿到授权链接：' + (d.error || '服务端没返回 url')); return }
      try { window.open(url, '_blank', 'noopener,noreferrer') } catch (e) { /* 弹窗被拦就用下面的链接 */ }
      var old = $('.ag-xmind-auth', panel)
      if (old) old.remove()
      var row = mk('div', 'ag-prow ag-xmind-auth')
      row.appendChild(mk('span', 'ag-pk', 'XMind 授权'))
      var pv = mk('span', 'ag-pv ag-src-pv')
      var a = mk('a', 'ag-xmind-link', '打开官方授权页')
      a.href = url
      a.target = '_blank'
      a.rel = 'noreferrer'
      pv.appendChild(a)
      pv.appendChild(mk('span', 'ag-src-st', '　在授权页点同意，回来点「检查状态」'))
      row.appendChild(pv)
      panel.appendChild(row)
      toast(d.say || '授权页已打开，点同意后回来点「检查状态」')
    }).catch(function (e) {
      if (S.disposed) return
      console.warn('[v16data] xmind_connect', e)
      toast('连 XMind 失败：' + String((e && e.message) || e || ''))
    })
  }

  function makeAgentDialog(title, onClose) {
    var dlg = document.createElement('dialog')
    dlg.className = 'v16-dialog'
    dlg.setAttribute('aria-label', title)
    var head = mk('div', 'v16-dialog-head')
    head.appendChild(mk('b', 'v16-dialog-title', title))
    var x = mk('button', 'v16-dialog-x', '×')
    x.type = 'button'
    x.setAttribute('aria-label', '关闭')
    head.appendChild(x)
    var body = mk('div', 'v16-dialog-body')
    var err = mk('div', 'v16-dialog-err')
    var foot = mk('div', 'v16-dialog-foot')
    dlg.append(head, body, err, foot)
    function close() {
      try { if (typeof dlg.close === 'function' && dlg.open) dlg.close() } catch (e) { /* noop */ }
      try { if (dlg.parentNode) dlg.parentNode.removeChild(dlg) } catch (e) { /* noop */ }
      if (onClose) onClose()
    }
    function setErr(msg) {
      err.textContent = msg || ''
      if (msg) err.classList.add('is-on')
      else err.classList.remove('is-on')
    }
    x.addEventListener('click', close)
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close() })
    document.body.appendChild(dlg)
    try { if (typeof dlg.showModal === 'function') dlg.showModal() } catch (e) { dlg.setAttribute('open', ''); dlg.style.cssText = 'position:fixed;inset:0;margin:auto;z-index:120' }
    return { dlg: dlg, body: body, foot: foot, errBox: err, close: close, setErr: setErr }
  }

  function openSourceCfg(panel, src) {
    var hint = src.hint || {}
    var field = hint.field === 'token' ? 'token' : 'path'
    var isToken = field === 'token'
    var existing = src.cfg && (isToken ? src.cfg.token : src.cfg.path)
    var ui = makeAgentDialog('配置 ' + (src.name || src.id))
    var form = mk('div', 'v16-dialog-form')
    var f = mk('label', 'v16-dialog-field')
    f.appendChild(mk('span', 'v16-dialog-label', hint.label || (isToken ? 'Token' : '文件夹 / 文件路径')))
    var inp = document.createElement('input')
    inp.className = 'v16-dialog-input'
    inp.type = isToken ? 'password' : 'text'
    inp.autocomplete = 'off'
    inp.spellcheck = false
    inp.value = isToken ? '' : String(existing || '')
    inp.placeholder = existing ? (isToken ? '已保存（留空表示不改）' : String(existing)) : String(hint.eg || '')
    f.appendChild(inp)
    form.appendChild(f)
    if (hint.help) form.appendChild(mk('p', 'v16-dialog-note', String(hint.help)))
    if (src.how) form.appendChild(mk('p', 'v16-dialog-note', String(src.how)))
    if (isToken && existing) form.appendChild(mk('p', 'v16-dialog-note', '本机已保存过令牌；留空只修改其它项，不会覆盖旧令牌。'))
    ui.body.appendChild(form)
    var cancel = actionBtn('取消', 'ag-btn-sec', function () { ui.close() })
    var save = actionBtn('保存', 'ag-btn-pri', function () { saveCfg() })
    ui.foot.append(cancel, save)
    function saveCfg() {
      var val = String(inp.value || '').trim()
      if (!val && !existing) { ui.setErr('先填' + (hint.label || field)); inp.focus(); return }
      if (!val && existing) { ui.close(); return }
      var args = { src: src.id }
      args[field] = val
      save.disabled = true
      ui.setErr('')
      V.api.tool('note_src_cfg', args, { write: true, timeoutMs: 15000 }).then(function (res) {
        save.disabled = false
        if (S.disposed) return
        if (!res.ok || !res.data) { ui.setErr('保存失败：' + errText(res.error)); return }
        ui.close()
        toast(res.data.say || '配置已保存')
        loadSources(panel)
      }).catch(function (e) {
        save.disabled = false
        if (S.disposed) return
        console.warn('[v16data] note_src_cfg', e)
        ui.setErr('保存失败：' + String((e && e.message) || e || ''))
      })
    }
    try { inp.focus() } catch (e) { /* noop */ }
  }

  function openSourceImport(panel) {
    var ui = makeAgentDialog('导入自己的题源')
    var form = mk('div', 'v16-dialog-form')
    function field(label, placeholder, value) {
      var f = mk('label', 'v16-dialog-field')
      f.appendChild(mk('span', 'v16-dialog-label', label))
      var inp = document.createElement('input')
      inp.className = 'v16-dialog-input'
      inp.type = 'text'
      inp.value = value || ''
      inp.placeholder = placeholder || ''
      f.appendChild(inp)
      form.appendChild(f)
      return inp
    }
    var srcId = field('题源 id（英文短名，如 my-set）', 'my-set')
    var subject = field('科目 id（如 math / english / 自定义）', 'math')
    var subjectName = field('科目中文名（可选）', '高等数学')
    var name = field('题源名称（可选）', '我的练习题')
    var itemsField = mk('label', 'v16-dialog-field')
    itemsField.appendChild(mk('span', 'v16-dialog-label', '题目 JSON 数组'))
    var ta = document.createElement('textarea')
    ta.className = 'v16-dialog-input'
    ta.rows = 7
    ta.style.height = 'auto'
    ta.style.minHeight = '140px'
    ta.style.padding = '9px 10px'
    ta.placeholder = '[{"stem":"题干","opts":{"A":"…","B":"…"},"ans":"A","explain":"解析"}]'
    itemsField.appendChild(ta)
    form.appendChild(itemsField)
    form.appendChild(mk('p', 'v16-dialog-note', '字段：stem（题干）、opts（选项对象，可空）、ans（答案）、explain/topic/part 可选。保存后会写进本机 sources.json，出现在练习页题源里。'))
    ui.body.appendChild(form)
    var cancel = actionBtn('取消', 'ag-btn-sec', function () { ui.close() })
    var save = actionBtn('导入', 'ag-btn-pri', function () { submit(false) })
    ui.foot.append(cancel, save)
    var pending = null
    function submit(confirmed) {
      var payload = null
      if (confirmed && pending) {
        payload = pending
      } else {
        var sid = String(srcId.value || '').trim()
        var sub = String(subject.value || '').trim()
        var raw = String(ta.value || '').trim()
        if (!sid) { ui.setErr('先填题源 id'); srcId.focus(); return }
        if (!sub) { ui.setErr('先填科目 id'); subject.focus(); return }
        if (!raw) { ui.setErr('把题目 JSON 数组贴进来'); ta.focus(); return }
        var items = null
        try {
          var parsed = JSON.parse(raw)
          items = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.items) ? parsed.items : null)
        } catch (e) { items = null }
        if (!items || !items.length) { ui.setErr('题目 JSON 要是数组（或 {items:[…]}），且至少一条'); ta.focus(); return }
        payload = { source: sid, subject: sub, items: items, replace: true }
        if (String(subjectName.value || '').trim()) payload.subject_name = String(subjectName.value).trim()
        if (String(name.value || '').trim()) payload.name = String(name.value).trim()
        pending = null
      }
      save.disabled = true
      ui.setErr('')
      V.api.tool('source_import', payload, { write: true, confirm: !!confirmed, timeoutMs: 30000 }).then(function (res) {
        save.disabled = false
        if (S.disposed) return
        if (res.needConfirm) {
          pending = payload
          save.textContent = '确认导入'
          ui.setErr('这一步会写入本机题源文件，再点一次「确认导入」')
          return
        }
        if (!res.ok || !res.data) {
          ui.setErr((res.data && (res.data.error || res.data.say)) || errText(res.error) || '导入失败')
          return
        }
        ui.close()
        toast(res.data.say || '题源已导入')
        loadSources(panel)
      }).catch(function (e) {
        save.disabled = false
        if (S.disposed) return
        console.warn('[v16data] source_import', e)
        ui.setErr('导入失败：' + String((e && e.message) || e || ''))
      })
    }
  }

  function loadSources(panel) {
    panelStatus(panel, 'loading', '正在读取数据来源…')
    Promise.all([
      V.api.tool('note_sources', {}, { timeoutMs: 15000 }),
      V.api.tool('sync_status', {}, { timeoutMs: 10000 })
    ]).then(function (out) {
      if (S.disposed) return
      var srcRes = out[0], syncRes = out[1]
      clear(panel)
      var sources = (srcRes.ok && srcRes.data && Array.isArray(srcRes.data.sources)) ? srcRes.data.sources : null
      S.cache.sources = { sources: sources || [] }
      S.loadedSections.sources = true
      if (!srcRes.ok || !srcRes.data) {
        panelStatus(panel, 'error', '数据来源读取失败：' + errText(srcRes.error), function () { loadSources(panel) })
        return
      }
      if (!sources || !sources.length) {
        panel.appendChild(prow('数据来源', '没有可用的来源（当前工作区可能还没挂科目）'))
      } else {
        sources.slice(0, 10).forEach(function (s) {
          var stateText = s.connected ? (s.state || '已连接') : (s.state || (s.missing ? '缺配置：' + s.missing : '未连接'))
          var row = mk('div', 'ag-prow ag-src-row')
          row.appendChild(mk('span', 'ag-pk', s.name || s.id))
          var pv = mk('span', 'ag-pv ag-pv-acts ag-src-pv')
          pv.title = s.how || ''
          pv.appendChild(mk('span', 'ag-src-st', (s.connected ? '可用 · ' : '不可用 · ') + stateText))
          var acts = mk('span', 'ag-src-acts')
          if (s.id === 'xmind') {
            if (!s.connected) {
              acts.appendChild(actionBtn('登录 XMind', 'ag-btn-sec ag-btn-xs', function () { connectXmind(panel) }))
            }
            acts.appendChild(actionBtn('检查状态', 'ag-btn-sec ag-btn-xs', function () { loadSources(panel) }))
            if (s.connected) {
              var xb = actionBtn('断开', 'ag-btn-quiet ag-btn-xs', function (b) {
                armClick(b, 'xmind-disconnect', '再点一次确认断开 XMind（只清本机 token）', function () {
                  V.api.tool('xmind_disconnect', {}, { write: true, confirm: true, timeoutMs: 15000 }).then(function (r) {
                    if (S.disposed) return
                    if (!r.ok || !r.data) { toast('断开失败：' + errText(r.error)); return }
                    toast(r.data.say || 'XMind 已断开')
                    loadSources(panel)
                  }).catch(function (e) { console.warn('[v16data] xmind_disconnect', e); toast('断开失败：' + String((e && e.message) || e || '')) })
                })
              })
              acts.appendChild(xb)
            }
          } else if (s.kind === 'file' || s.kind === 'api' || (s.hint && s.hint.field)) {
            var canCfg = !!(s.hint && s.hint.field)
            if (canCfg) {
              var lbl = s.connected ? (s.hint.field === 'token' ? '改令牌' : '改路径') : '设置'
              acts.appendChild(actionBtn(lbl, 'ag-btn-sec ag-btn-xs', function () { openSourceCfg(panel, s) }))
            }
          }
          pv.appendChild(acts)
          row.appendChild(pv)
          panel.appendChild(row)
        })
      }
      if (syncRes.ok && syncRes.data) {
        var sy = syncRes.data
        if (sy.enabled === false) panel.appendChild(prow('多端同步', sy.note || '已关闭'))
        else panel.appendChild(prow('多端同步', (sy.dir_exists ? '目录就绪' : '目录未建立') + ' · 共 ' + (sy.bundles || 0) + ' 个包 · 本机 ' + (sy.mine || 0) + ' 个'))
      }
      var impRow = mk('div', 'ag-prow ag-src-row')
      impRow.appendChild(mk('span', 'ag-pk', '自己的题源'))
      var impPv = mk('span', 'ag-pv ag-pv-acts ag-src-pv')
      impPv.appendChild(mk('span', 'ag-src-st', '把 {题干, 选项, 答案} 的 JSON 导入成新题源；导入后去练习页选它'))
      var impActs = mk('span', 'ag-src-acts')
      impActs.appendChild(actionBtn('导入题源', 'ag-btn-sec ag-btn-xs', function () { openSourceImport(panel) }))
      var goCourses = actionBtn('去课程库', 'ag-btn-sec ag-btn-xs', function () { if (V && V.go) V.go('courses.html') })
      impActs.appendChild(goCourses)
      impPv.appendChild(impActs)
      impRow.appendChild(impPv)
      panel.appendChild(impRow)
      panel.appendChild(prow('说明', 'B 站课程 / 笔记软件等来源状态来自本机真实配置，没有假开关。'))
      updateHeaderCount()
    }).catch(function (e) {
      if (S.disposed) return
      console.warn('[v16data] note_sources', e)
      panelStatus(panel, 'error', '数据来源读取失败：' + String((e && e.message) || e || ''), function () { loadSources(panel) })
    })
  }

  /* 本机 UI 偏好（localStorage 只存界面偏好，不存业务数据） */
  function prefGet(k, d) {
    try { var v = localStorage.getItem(k); return v == null ? d : v } catch (e) { return d }
  }
  function prefSet(k, v) { try { localStorage.setItem(k, String(v)) } catch (e) { /* ignore */ } }

  function loadVoice(panel) {
    /* 先同步画本机 UI 偏好开关（不依赖网络），再异步补真实 ASR 状态 */
    clear(panel)
    var sens = parseInt(prefGet('v16.asr.sens', '70'), 10)
    if (!isFinite(sens)) sens = 70
    var rangeRow = mk('div', 'ag-range-row')
    rangeRow.appendChild(mk('span', 'ag-switch-k', '识别灵敏度'))
    var range = mk('input', 'ag-range')
    range.type = 'range'; range.min = '0'; range.max = '100'; range.value = String(sens)
    range.setAttribute('aria-label', '识别灵敏度')
    rangeRow.appendChild(range)
    rangeRow.appendChild(mk('span', 'ag-val', String(sens)))
    range.addEventListener('input', function () {
      rangeRow.querySelector('.ag-val').textContent = range.value
      prefSet('v16.asr.sens', range.value)
    })
    panel.appendChild(rangeRow)
    var noise = switchRow('嘈杂环境降噪', prefGet('v16.asr.noise', '1') === '1', function (next) {
      prefSet('v16.asr.noise', next ? '1' : '0')
      toast('本机界面偏好：嘈杂环境降噪 ' + (next ? '开' : '关'))
    }, '本机偏好')
    var punct = switchRow('自动标点', prefGet('v16.asr.punct', '1') === '1', function (next) {
      prefSet('v16.asr.punct', next ? '1' : '0')
      toast('本机界面偏好：自动标点 ' + (next ? '开' : '关'))
    }, '本机偏好')
    panel.appendChild(noise)
    panel.appendChild(punct)
    var statusBox = mk('div', 'ag-voice-status')
    panel.appendChild(statusBox)
    paintVoiceStatus(statusBox, null)

    V.api.tool('asr_status', {}, { timeoutMs: 10000 }).then(function (res) {
      if (S.disposed) return
      if (!res.ok || !res.data) {
        paintVoiceStatus(statusBox, res.error || { kind: 'business', message: '读取失败' }, true)
        return
      }
      S.cache.voice = res.data
      S.loadedSections.voice = true
      paintVoiceStatus(statusBox, res.data)
      updateHeaderCount()
    }).catch(function (e) {
      if (S.disposed) return
      console.warn('[v16data] asr_status', e)
      paintVoiceStatus(statusBox, { kind: 'business', message: String((e && e.message) || e) }, true)
    })
  }

  function paintVoiceStatus(host, d, isErr) {
    if (!host) return
    clear(host)
    if (isErr) {
      host.appendChild(prow('语音引擎', '读取失败：' + errText(d), 'ag-prow-danger'))
      host.appendChild(actionBtn('重试', 'ag-btn-sec', function () { loadVoice(S.panels.voice) }))
      return
    }
    if (!d) {
      host.appendChild(prow('语音引擎', '正在读取…'))
      return
    }
    var stateText = d.loaded ? '已加载到内存' : (d.installed ? '已安装（下次听写时加载）' : (d.job && d.job.running ? ('正在安装：' + (d.job.stage || '…')) : '未安装'))
    host.appendChild(prow('语音引擎', stateText + (d.engine ? ' · ' + d.engine : '')))
    if (d.size) host.appendChild(prow('模型大小', fmtBytes(d.size) + (d.cached && !d.installed ? '（本机缓存有现成的）' : '')))
    if (d.max_sec) host.appendChild(prow('最长听写', Math.round(d.max_sec) + ' 秒'))
    if (d.say) host.appendChild(prow('说明', String(d.say)))
    var acts = mk('div', 'ag-panel-acts')
    var running = !!(d.job && d.job.running)
    if (!d.installed && !running) {
      acts.appendChild(actionBtn('安装语音模型', 'ag-btn-sec', function (b) {
        if (b.disabled) return
        b.disabled = true
        toast('正在开始安装语音模型…')
        V.api.tool('asr_setup', { force: false }, { timeoutMs: 15000 }).then(function (res) {
          b.disabled = false
          if (S.disposed) return
          if (!res.ok || !res.data) { toast('安装失败：' + errText(res.error)); return }
          toast(res.data.say || '已开始安装')
          window.clearTimeout(S.asrTimer)
          S.asrTimer = window.setTimeout(function () { if (!S.disposed && S.section === 'voice') loadVoice(S.panels.voice) }, 1800)
        }).catch(function (e) { b.disabled = false; console.warn('[v16data] asr_setup', e); toast('安装失败：' + String((e && e.message) || e || '')) })
      }))
    }
    if (d.loaded) {
      acts.appendChild(actionBtn('卸载模型', 'ag-btn-quiet', function (b) {
        if (b.disabled) return
        b.disabled = true
        V.api.post('/api/asr/unload', {}, { retry: 0, timeoutMs: 10000 }).then(function (res) {
          b.disabled = false
          if (S.disposed) return
          if (!res.ok) { toast('卸载失败：' + errText(res.error)); return }
          toast('语音模型已从内存卸载')
          loadVoice(S.panels.voice)
        }).catch(function (e) { b.disabled = false; console.warn('[v16data] asr unload', e); toast('卸载失败：' + String((e && e.message) || e || '')) })
      }))
    }
    acts.appendChild(actionBtn('刷新状态', 'ag-btn-sec', function () { loadVoice(S.panels.voice) }))
    host.appendChild(acts)
    host.appendChild(prow('说明', '上方滑杆与两个开关是本机界面偏好（localStorage，未接后端）；下方是语音模型的真实安装/加载状态。'))
  }

  function paintKeys(panel) {
    clear(panel)
    panel.appendChild(prow('搜索', 'Ctrl K'))
    panel.appendChild(prow('发送', 'Enter'))
    panel.appendChild(prow('换行', 'Shift Enter'))
    panel.appendChild(prow('停止生成', 'Esc'))
    panel.appendChild(prow('说明', '以上为界面约定；快捷键暂无后端配置接口，只读展示。'))
    S.loadedSections.keys = true
  }

  function loadBackup(panel) {
    panelStatus(panel, 'loading', '正在读取备份列表…')
    V.api.tool('list_backups', { limit: 20 }, { timeoutMs: 15000 }).then(function (res) {
      if (S.disposed) return
      if (!res.ok || !res.data) { panelStatus(panel, 'error', '备份列表读取失败：' + errText(res.error), function () { loadBackup(panel) }); return }
      var d = res.data
      S.cache.backup = d
      S.loadedSections.backup = true
      clear(panel)
      var backups = Array.isArray(d.backups) ? d.backups : []
      panel.appendChild(prow('备份目录', String(d.dir || '—')))
      panel.appendChild(prow('已有备份', d.empty ? '还没有备份' : (d.count + ' 份' + (d.auto_count ? ' · 恢复前自动留了 ' + d.auto_count + ' 份' : ''))))
      if (backups.length) {
        var last = backups[0]
        panel.appendChild(prow('上次备份', (last.mtime || '—') + ' · ' + fmtBytes(last.size)))
        backups.slice(0, 4).forEach(function (b) {
          var row = mk('div', 'ag-prow')
          row.appendChild(mk('span', 'ag-pk', b.name || '备份'))
          var acts = mk('span', 'ag-pv ag-pv-acts')
          acts.appendChild(mk('span', '', fmtBytes(b.size)))
          if (b.broken) {
            acts.appendChild(mk('span', 'ag-broken-tag', '不完整 · 不能恢复'))
          } else {
            var rb = mk('button', 'ag-mini-btn', '恢复')
            rb.type = 'button'
            rb.addEventListener('click', function (e) {
              e.preventDefault(); e.stopPropagation()
              armClick(rb, 'restore-' + b.name, '再点一次确认用这份备份覆盖当前库（会先自动留安全副本）', function () {
                rb.disabled = true
                V.api.tool('restore_backup', { name: b.name }, { write: true, confirm: true, timeoutMs: 30000 }).then(function (r) {
                  rb.disabled = false
                  if (S.disposed) return
                  if (!r.ok || !r.data) { toast('恢复失败：' + errText(r.error)); return }
                  toast(r.data.say || '已从备份恢复')
                  loadBackup(panel)
                }).catch(function (e2) { rb.disabled = false; console.warn('[v16data] restore_backup', e2); toast('恢复失败：' + String((e2 && e2.message) || e2 || '')) })
              })
            })
            acts.appendChild(rb)
          }
          row.appendChild(acts)
          panel.appendChild(row)
        })
      }
      panel.appendChild(prow('说明', '备份会真写进本机 backup/ 目录；恢复是整库覆盖，有二次确认。'))
      var actsBox = mk('div', 'ag-panel-acts')
      actsBox.appendChild(actionBtn('立即备份', 'ag-btn-sec', function (b) {
        if (b.disabled) return
        b.disabled = true
        b.textContent = '正在备份…'
        V.api.tool('make_backup', {}, { write: true, timeoutMs: 30000 }).then(function (r) {
          b.disabled = false
          b.textContent = '立即备份'
          if (S.disposed) return
          if (!r.ok || !r.data) { toast('备份失败：' + errText(r.error)); return }
          toast(r.data.say || '已生成备份')
          loadBackup(panel)
        }).catch(function (e) { b.disabled = false; b.textContent = '立即备份'; console.warn('[v16data] make_backup', e); toast('备份失败：' + String((e && e.message) || e || '')) })
      }))
      actsBox.appendChild(actionBtn('刷新列表', 'ag-btn-sec', function () { loadBackup(panel) }))
      panel.appendChild(actsBox)
      updateHeaderCount()
    }).catch(function (e) {
      if (S.disposed) return
      console.warn('[v16data] list_backups', e)
      panelStatus(panel, 'error', '备份列表读取失败：' + String((e && e.message) || e || ''), function () { loadBackup(panel) })
    })
  }

  function loadAbout(panel) {
    panelStatus(panel, 'loading', '正在读取版本信息…')
    V.api.tool('about', {}, { timeoutMs: 15000 }).then(function (res) {
      if (S.disposed) return
      if (!res.ok || !res.data) { panelStatus(panel, 'error', '关于信息读取失败：' + errText(res.error), function () { loadAbout(panel) }); return }
      var d = res.data
      S.cache.about = d
      S.loadedSections.about = true
      clear(panel)
      panel.appendChild(prow('版本', 'v' + (d.version || '—') + (d.stage ? ' · ' + d.stage : '')))
      if (d.runtime) panel.appendChild(prow('运行环境', [d.runtime.python ? 'Python ' + d.runtime.python : '', d.runtime.platform || '', d.runtime.pid ? 'pid ' + d.runtime.pid : ''].filter(Boolean).join(' · ')))
      if (d.counts) {
        var parts = []
        Object.keys(d.counts).forEach(function (k) {
          if (k === 'db_bytes') parts.push('库 ' + fmtBytes(d.counts[k]))
          else parts.push(k + ' ' + d.counts[k])
        })
        if (parts.length) panel.appendChild(prow('本机规模', parts.join(' · ')))
      }
      if (d.vector) panel.appendChild(prow('向量', [d.vector.backend, d.vector.dim ? d.vector.dim + ' 维' : '', d.vector.model].filter(Boolean).join(' · ')))
      if (d.paths) panel.appendChild(prow('数据目录', String(d.paths.data || '—')))
      if (d.note) panel.appendChild(prow('说明', String(d.note)))
      panel.appendChild(prow('许可与来源', '本项目 · 个人项目，仅限学习交流使用。'))
      var repoRow = mk('div', 'ag-prow')
      repoRow.appendChild(mk('span', 'ag-pk', '源码仓库'))
      var repoPv = mk('span', 'ag-pv ag-about-repo')
      var repoA = mk('a', 'ag-repo-link', 'github.com/su-ni/hengwen_dianmo_harness')
      repoA.href = 'https://github.com/su-ni/hengwen_dianmo_harness'
      repoA.target = '_blank'
      repoA.rel = 'noreferrer'
      repoPv.appendChild(repoA)
      repoPv.appendChild(mk('span', 'ag-repo-note', '　公开仓库，只含源码与配置模板'))
      repoRow.appendChild(repoPv)
      panel.appendChild(repoRow)
      panel.appendChild(prow('光环控制台视觉', 'HALOFLUX（作者 Ryder191），PolyForm Noncommercial 1.0.0；原始声明与 LICENSE 保留在 web/halo/。'))
      var meta = $('.ph-meta')
      if (meta) meta.textContent = 'v' + (d.version || '—') + ' · 8 分区 · 本机'
      updateHeaderCount()
    }).catch(function (e) {
      if (S.disposed) return
      console.warn('[v16data] about', e)
      panelStatus(panel, 'error', '关于信息读取失败：' + String((e && e.message) || e || ''), function () { loadAbout(panel) })
    })
  }

  function paintDanger(panel) {
    clear(panel)
    var row = prow('清空本机学习数据', '不可撤销', 'ag-prow-danger')
    panel.appendChild(row)
    panel.appendChild(prow('影响范围', '进度 / 作答 / 词记忆 / 事件 / 已导入课程与题源；默认保留模型 Key、B 站与 XMind 登录态。'))
    var field = mk('label', 'ag-field')
    field.appendChild(mk('span', 'ag-fl', '确认输入「清空」后启用'))
    var inp = mk('input', 'ag-input ag-mono ag-confirm')
    inp.type = 'text'
    inp.placeholder = '清空'
    inp.autocomplete = 'off'
    inp.setAttribute('aria-label', '输入 清空 以确认')
    field.appendChild(inp)
    panel.appendChild(field)
    var btn = actionBtn('清空本机数据', 'ag-btn-danger ag-danger-go', function () {
      if (btn.disabled) return
      var word = (inp.value || '').trim()
      if (word !== '清空') { toast('要把确认词写成「清空」'); return }
      btn.disabled = true
      btn.textContent = '正在清空…'
      V.api.tool('platform_reset', { confirm: '清空', keep_model: true }, { write: true, confirm: true, timeoutMs: 120000 }).then(function (res) {
        if (S.disposed) return
        if (!res.ok || !res.data) {
          btn.disabled = false
          btn.textContent = '清空本机数据'
          toast('清空失败：' + errText(res.error))
          return
        }
        var d = res.data
        btn.textContent = '清空本机数据'
        inp.value = ''
        toast(d.say || '已清空本机学习数据')
        S.cache = {}
        S.loadedSections = {}
        loadModel()
      }).catch(function (e) {
        btn.disabled = false
        btn.textContent = '清空本机数据'
        console.warn('[v16data] platform_reset', e)
        toast('清空失败：' + String((e && e.message) || e || ''))
      })
    })
    btn.disabled = true
    inp.addEventListener('input', function () {
      var ok = inp.value.trim() === '清空'
      btn.disabled = !ok
      btn.classList.toggle('is-armed', ok)
    })
    panel.appendChild(btn)
    panel.appendChild(prow('说明', '清空前服务端会自动存一份全库快照；这是整库清空操作，需输入确认词。'))
    S.loadedSections.danger = true
  }

  /* ---------- 初始化 / 清理 ---------- */
  function cleanup() {
    S.disposed = true
    window.clearTimeout(S.asrTimer)
    window.clearTimeout(S.qrTimer)
    S.qrSeq += 1
    if (S.qrBox && S.qrBox.parentNode) S.qrBox.parentNode.removeChild(S.qrBox)
    S.qrBox = null
    Object.keys(S.armTimers).forEach(function (k) { window.clearTimeout(S.armTimers[k]) })
    if (S.ctrl) { try { S.ctrl.abort() } catch (e) { /* ignore */ } }
  }
  layer.addEventListener('v16:dispose', cleanup)

  /* 首帧：清掉静态演示卡与假抽屉，立即显示加载占位 */
  var phMeta0 = $('.ph-meta'); if (phMeta0) phMeta0.textContent = '设置 · 8 分区 · 本机'
  if (modelsEl) {
    clear(modelsEl)
    modelsEl.appendChild(mk('div', 'v16-loading', '正在读取模型通道…'))
  }
  var drBody = $('.ag-dr-body')
  if (drBody) clear(drBody)
  S.drawerRefs = null
  var judge = $('.ag-judge')
  if (judge) {
    var jt = $('.ag-jtag span', judge)
    if (jt) jt.textContent = '跟随主模型'
  }

  function boot() {
    if (!layer.isConnected) return
    setSection('model')
    loadModel()
    /* 数据（模型通道/上下文）走异步接口；桥接层等 data-v16-ready 落定后再写就绪态。
       放到下一个宏任务写，避免和底座 mount 的清状态同步写打架。 */
    window.setTimeout(function () { if (layer.isConnected) layer.dataset.v16Ready = 'ok' }, 0)
  }
  layer.__v16IntBoot = boot
  boot()
})()
