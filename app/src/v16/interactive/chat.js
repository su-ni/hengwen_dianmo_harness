/* chat · 问点墨：真实会话列表/历史 + V16Data.agent 流式运行 + 模式/权限/模型真实切换 */
(function () {
  'use strict'
  var F = 'chat.html'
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
  /* AI 正文统一走安全 Markdown 富文本渲染（标题/列表/表格/代码/公式） */
  function mdBox(tag, cls, text) {
    var n = mk(tag, cls + ' v16-md')
    if (V.ui && V.ui.renderMd) V.ui.renderMd(n, text)
    else n.textContent = String(text == null ? '' : text)
    return n
  }
  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild) }
  function textOf(el) { return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '' }
  function errText(e) {
    try { return V.ui && V.ui.errorText ? V.ui.errorText(e) : ((e && e.message) || '操作失败') }
    catch (x) { return (e && e.message) || '操作失败' }
  }
  function toast(msg) {
    try { V.ui.toast(msg) } catch (e) { /* ignore */ }
  }
  function svgNode(str) { var w = document.createElement('span'); w.innerHTML = str; return w.firstElementChild }
  function todayLabel() {
    var d = new Date()
    var w = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
    function p(n) { return n < 10 ? '0' + n : '' + n }
    return '今天 · ' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + w
  }
  function clockShort(sec) {
    if (sec === null || sec === undefined || sec === '') return ''
    var s = Number(sec)
    if (!isFinite(s)) return ''
    s = Math.floor(s)
    return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60)
  }
  function fmtNum(n) {
    n = Number(n)
    if (!isFinite(n)) return ''
    try { return Math.round(n).toLocaleString('zh-CN') } catch (e) { return String(Math.round(n)) }
  }

  var SPARK_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5l2.1 6.4L20.5 11l-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.1z"/></svg>'
  var SEND_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>'
  var STOP_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>'
  var PAGE_FILE = {
    classroom: 'classroom.html', vocab: 'vocab.html', practice: 'practice.html',
    todayplan: 'todayplan.html', explain: 'explain.html', notes: 'notes.html',
    today: 'today.html', stats: 'stats.html', schedule: 'schedule.html'
  }

  var threadEl = $('.td-thread')
  var sessBtn = $('.td-sess')
  var sp = $('.td-in-sp')
  var sendBtn = $('.td-send')
  var composer = $('.td-composer')

  var state = {
    disposed: false,
    seq: 0,
    ctrl: null,
    sessions: [],
    currentSession: '',
    history: [],
    plan: null,
    planError: '',
    lessonInfo: null,
    perm: null,
    mode: null,
    providers: [],
    agentSub: null,
    raf: 0,
    postTimer: 0,
    sendHtml: SEND_SVG,
    openPop: null,
    popAnchor: null,
    onDocClick: null,
    onDocKey: null,
    lastSuggest: [],
    historyLoadedAt: 0,
    busySend: false,
    asr: null
  }

  /* ---------- 浮层 ---------- */
  function closePop() {
    if (state.openPop && state.openPop.parentNode) state.openPop.parentNode.removeChild(state.openPop)
    state.openPop = null
    if (state.popAnchor) {
      state.popAnchor.classList.remove('v16-open')
      state.popAnchor.setAttribute('aria-expanded', 'false')
      state.popAnchor = null
    }
    if (state.onDocClick) { document.removeEventListener('click', state.onDocClick, true); state.onDocClick = null }
    if (state.onDocKey) { document.removeEventListener('keydown', state.onDocKey, true); state.onDocKey = null }
  }
  function showPop(anchor, parent, cls, setBody) {
    if (!anchor || !parent) return null
    closePop()
    var pop = mk('div', 'v16-pop ' + cls)
    parent.appendChild(pop)
    state.openPop = pop
    state.popAnchor = anchor
    anchor.classList.add('v16-open')
    anchor.setAttribute('aria-expanded', 'true')
    state.onDocClick = function (e) {
      if (!state.openPop) return
      if (state.openPop.contains(e.target)) return
      if (e.target && e.target.closest && e.target.closest('.v16-open')) return
      closePop()
    }
    state.onDocKey = function (e) { if (e.key === 'Escape') closePop() }
    document.addEventListener('click', state.onDocClick, true)
    document.addEventListener('keydown', state.onDocKey, true)
    if (typeof setBody === 'function') setBody(pop)
    return pop
  }

  /* ---------- 头部上下文（当前讲次） ---------- */
  function paintCtxPill() {
    var a = $('.td-ctx')
    if (!a) return
    var info = state.lessonInfo || {}
    var les = info.lesson
    var sub = info.subject
    var ws = V.ws && V.ws.current ? V.ws.current() : null
    clear(a)
    a.appendChild(svgNode('<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/></svg>'))
    var span = mk('span')
    var parts = []
    if (ws && ws.name) parts.push(ws.name)
    if (les) {
      var n = les.n
      parts.push((n ? '第 ' + n + ' 讲 · ' : '') + (les.title || les.id || ''))
    } else if (sub && sub.name) {
      parts.push(sub.name)
    } else {
      parts.push('还没有当前讲')
    }
    span.appendChild(document.createTextNode(parts.join(' · ')))
    var pos = clockShort(info.pos_sec)
    if (les && pos) {
      span.appendChild(document.createTextNode(' · '))
      var b = mk('b', '', pos)
      span.appendChild(b)
    }
    a.appendChild(span)
    a.href = 'classroom.html'
    a.setAttribute('title', les ? '去课堂继续这一讲' : '去课堂')
  }

  /* ---------- 会话列表浮层 ---------- */
  function openSessionPop() {
    if (!sessBtn) return
    if (state.openPop && state.openPop.getAttribute('data-for') === 'sess') { closePop(); return }
    var parent = sessBtn.closest('.td-head')
    var pop = showPop(sessBtn, parent, 'v16-sess-pop', function (popEl) {
      popEl.setAttribute('data-for', 'sess')
      popEl.appendChild(mk('div', 'v16-pop-h', '最近会话'))
      if (!state.sessions.length) {
        var empty = mk('button', 'v16-pop-item', '')
        empty.type = 'button'
        empty.appendChild(mk('span', '', '还没有会话'))
        empty.addEventListener('click', function () { closePop(); newSession() })
        popEl.appendChild(empty)
      } else {
        state.sessions.slice(0, 12).forEach(function (s) {
          var sid = String(s.id || '')
          var on = sid === String(state.currentSession || '')
          var it = mk('button', 'v16-pop-item' + (on ? ' on' : ''))
          it.type = 'button'
          it.setAttribute('data-sid', sid)
          it.appendChild(mk('span', '', s.title || s.last_text || sid))
          var meta = s.updated_at ? String(s.updated_at).slice(5, 16) : ((s.events || 0) + ' 步')
          it.appendChild(mk('em', '', meta))
          it.addEventListener('click', function () {
            closePop()
            switchSession(sid)
          })
          popEl.appendChild(it)
        })
      }
      var sep = mk('div', 'v16-pop-sep')
      sep.style.height = '1px'; sep.style.background = 'var(--line)'; sep.style.margin = '4px 2px'
      popEl.appendChild(sep)
      var add = mk('button', 'v16-pop-item')
      add.type = 'button'
      add.appendChild(mk('span', '', '＋ 新会话'))
      add.addEventListener('click', function () { closePop(); newSession() })
      popEl.appendChild(add)
    })
    if (pop && sessBtn) sessBtn.setAttribute('aria-expanded', 'true')
  }

  function switchSession(sid) {
    if (!sid) return
    var doSwitch = function () {
      V.api.tool('session_switch', { sid: sid }, { timeoutMs: 15000 }).then(function (res) {
        if (state.disposed) return
        if (!res.ok || !res.data) { toast('切换会话失败：' + errText(res.error)); return }
        toast(res.data.note || '已切换会话')
        state.currentSession = sid
        loadAll(true)
      }).catch(function (e) {
        if (state.disposed) return
        console.warn('[v16data] session_switch', e)
        toast('切换会话失败：' + String((e && e.message) || e || ''))
      })
    }
    if (V.agent && V.agent.isRunning && V.agent.isRunning()) {
      toast('正在回复中，先停止当前轮再切换会话')
      V.agent.stop().then(doSwitch)
    } else {
      doSwitch()
    }
  }
  function newSession() {
    V.api.tool('session_new', {}, { timeoutMs: 15000 }).then(function (res) {
      if (state.disposed) return
      if (!res.ok || !res.data) { toast('新建会话失败：' + errText(res.error)); return }
      toast(res.data.note || res.data.say || '新会话已开好')
      state.currentSession = res.data.id || ''
      V.agent.reset && (V.agent.current() && !V.agent.isRunning() && V.agent.reset())
      loadAll(true)
    }).catch(function (e) {
      if (state.disposed) return
      console.warn('[v16data] session_new', e)
      toast('新建会话失败：' + String((e && e.message) || e || ''))
    })
  }

  /* ---------- 今日编排卡 ---------- */
  function renderPlanCard() {
    var plan = state.plan || {}
    var rows = Array.isArray(plan.rows) ? plan.rows : []
    var card = mk('section', 'td-plan')
    card.setAttribute('aria-label', '今日编排')
    var head = mk('div', 'td-plan-head')
    var ico = mk('span', 'td-plan-ico'); ico.setAttribute('aria-hidden', 'true')
    ico.appendChild(svgNode('<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>'))
    head.appendChild(ico)
    head.appendChild(mk('h2', 'td-plan-title', '今日编排'))
    head.appendChild(mk('span', 'td-plan-meta', rows.length + ' 项' + (plan.rule ? ' · ' + plan.rule : '')))
    card.appendChild(head)
    var tasks = mk('div', 'td-tasks')
    if (state.planError) {
      var er = mk('div', 'td-task td-task-hi')
      er.appendChild(mk('span', 'td-num', '--'))
      var etx = mk('div', 'td-task-tx')
      etx.appendChild(mk('div', 'td-task-t', '今日编排读取失败'))
      etx.appendChild(mk('div', 'td-task-m', state.planError))
      er.appendChild(etx)
      tasks.appendChild(er)
    } else if (!rows.length) {
      var em = mk('div', 'td-task td-task-hi')
      em.appendChild(mk('span', 'td-num', '--'))
      var mtx = mk('div', 'td-task-tx')
      mtx.appendChild(mk('div', 'td-task-t', '今天还没有编排'))
      mtx.appendChild(mk('div', 'td-task-m', plan.say || '工作区还没挂科目，或暂时没有待学内容'))
      em.appendChild(mtx)
      tasks.appendChild(em)
    } else {
      var ordered = rows.slice()
      var clsIdx = -1
      for (var k = 0; k < ordered.length; k++) { if (String(ordered[k].page || '') === 'classroom') { clsIdx = k; break } }
      if (clsIdx > 0) { var clsRow = ordered.splice(clsIdx, 1)[0]; ordered.unshift(clsRow) }
      ordered.slice(0, 4).forEach(function (row, i) {
        var hi = i === 0
        var task = mk('div', 'td-task' + (hi ? ' td-task-hi' : ''))
        task.style.setProperty('--mv-i', String(i))
        task.appendChild(mk('span', 'td-num', (i + 1 < 10 ? '0' : '') + (i + 1)))
        var tx = mk('div', 'td-task-tx')
        tx.appendChild(mk('div', 'td-task-t', Us(row.title || '待办')))
        tx.appendChild(mk('div', 'td-task-m', row.meta || ''))
        task.appendChild(tx)
        var pageKey = String(row.page || '')
        var file = PAGE_FILE[pageKey] || 'today.html'
        var a = mk('a', 'btn ' + (hi ? 'btn-primary' : 'btn-sec') + ' td-act')
        a.href = file
        a.appendChild(mk('span', '', row.action || '去做'))
        if (pageKey === 'classroom' || pageKey === 'vocab' || pageKey === 'practice') {
          a.appendChild(svgNode('<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'))
        }
        task.appendChild(a)
        tasks.appendChild(task)
      })
    }
    card.appendChild(tasks)
    return card
  }
  function Us(s) { return String(s == null ? '' : s) }

  /* ---------- 建议行 ---------- */
  function renderSugg() {
    var nav = $('.td-sugg')
    if (!nav) nav = mk('nav', 'td-sugg')
    clear(nav)
    nav.setAttribute('aria-label', '下一步建议')
    var sugg = state.lastSuggest && state.lastSuggest.length ? state.lastSuggest : null
    if (sugg) {
      sugg.slice(0, 4).forEach(function (s, si) {
        var a = mk('a')
        a.style.setProperty('--mv-i', String(si))
        a.href = 'chat.html'
        a.setAttribute('data-suggest', '1')
        a.appendChild(svgNode('<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l2.1 6.4L20.5 11l-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.1z"/></svg>'))
        a.appendChild(mk('span', '', String(s)))
        a.addEventListener('click', function (e) {
          e.preventDefault()
          if (sp) { sp.textContent = String(s); putCaretEnd(sp); sp.focus() }
        })
        nav.appendChild(a)
      })
    } else {
      var links = [
        ['todayplan.html', '看今天的安排'],
        ['classroom.html', '去课堂'],
        ['notes.html', '回看笔记'],
        ['stats.html', '这周进度']
      ]
      links.forEach(function (p, li) {
        var a = mk('a')
        a.style.setProperty('--mv-i', String(li))
        a.href = p[0]
        a.appendChild(svgNode('<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l2.1 6.4L20.5 11l-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.1z"/></svg>'))
        a.appendChild(mk('span', '', p[1]))
        nav.appendChild(a)
      })
    }
    return nav
  }

  /* ---------- 线程渲染 ---------- */
  function stepsSummary(msg) {
    var steps = []
    if (Array.isArray(msg.steps)) {
      msg.steps.forEach(function (s) {
        if (s && s.k === 'tool' && s.x) steps.push({ name: s.x.tool || s.x.name, ok: s.x.ok, ms: s.x.ms, err: s.x.error, summary: s.x.summary })
      })
    } else if (Array.isArray(msg.trace)) {
      msg.trace.forEach(function (t) { if (t) steps.push({ name: t.tool || t.name, ok: t.ok, ms: t.ms, err: t.error, summary: t.summary }) })
    }
    return steps
  }

  function appendToolLines(box, calls, collapsed) {
    if (!calls || !calls.length) return
    var wrap = mk('div', 'td-agent-steps')
    calls.slice(0, 8).forEach(function (c) {
      var row = mk('div', 'td-step-row')
      var ok = c.ok === false || c.error
      row.classList.toggle('is-bad', !!ok)
      row.appendChild(mk('span', 'td-step-name', '工具 · ' + (c.name || '—')))
      var extra = c.error ? String(c.error) : (c.summary ? String(c.summary) : '')
      if (extra) row.appendChild(mk('span', 'td-step-sum', extra.slice(0, 80)))
      if (c.ms != null) row.appendChild(mk('span', 'td-step-ms', Math.round(Number(c.ms)) + 'ms'))
      wrap.appendChild(row)
    })
    if (collapsed) {
      var d = document.createElement('details')
      d.className = 'td-agent-steps-wrap'
      var sm = document.createElement('summary')
      sm.textContent = '执行过程 · ' + calls.length + ' 步'
      d.appendChild(sm)
      d.appendChild(wrap)
      box.appendChild(d)
    } else {
      box.appendChild(wrap)
    }
  }

  function appendAssistantMsg(msg) {
    if (!msg) return
    var content = String(msg.content != null ? msg.content : (msg.text != null ? msg.text : '')).trim()
    var calls = stepsSummary(msg)
    var think = msg.think ? String(msg.think).trim() : ''
    if (!content && !calls.length && !think) return
    var wrap = mk('div', 'td-local-msg')
    var ava = mk('span', 'td-ava'); ava.setAttribute('aria-hidden', 'true')
    ava.appendChild(svgNode(SPARK_SVG))
    wrap.appendChild(ava)
    var rep = mk('div', 'td-local-reply')
    if (think) rep.appendChild(mk('div', 'td-think', '思考：' + (think.length > 200 ? think.slice(0, 200) + '…' : think)))
    appendToolLines(rep, calls, true)
    if (content) rep.appendChild(mdBox('div', 'td-agent-text', content))
    wrap.appendChild(rep)
    threadEl.appendChild(wrap)
  }

  function renderSnap(snap) {
    if (!snap) return
    var body = snap.body && typeof snap.body.text === 'string' ? snap.body.text : ''
    if (body.trim()) {
      var b = mk('div', 'td-bubble td-bubble-live', body.trim())
      threadEl.appendChild(b)
    }
    var wrap = mk('div', 'td-local-msg')
    var ava = mk('span', 'td-ava'); ava.setAttribute('aria-hidden', 'true')
    ava.appendChild(svgNode(SPARK_SVG))
    wrap.appendChild(ava)
    var rep = mk('div', 'td-local-reply')
    var running = snap.status === 'running' || snap.status === 'stopping'
    if (running) {
      var line = mk('div', 'td-agent-status', snap.status === 'stopping' ? '正在停止…' : (snap.toolCalls && snap.toolCalls.length ? '正在思考并调用工具…' : '正在思考…'))
      rep.appendChild(line)
    }
    if (snap.think) rep.appendChild(mk('div', 'td-think', '思考：' + (snap.think.length > 240 ? snap.think.slice(0, 240) + '…' : snap.think)))
    appendToolLines(rep, snap.toolCalls || [], !running)
    if (snap.text && snap.text.trim()) rep.appendChild(mdBox('div', 'td-agent-text', snap.text))
    if (snap.error && snap.status === 'error') {
      var errDiv = mk('div', 'td-agent-err', '这一轮没跑完：' + errText(snap.error))
      rep.appendChild(errDiv)
      var link = mk('a', 'td-agent-link', '查看离线说明 →')
      link.href = 'aioffline.html'
      rep.appendChild(link)
    }
    if (snap.status === 'stopped') rep.appendChild(mk('div', 'td-agent-status', '已停止这一轮（上下文仍保留）'))
    if (snap.pending) {
      var pbox = mk('div', 'td-agent-pending')
      var ptxt = '需要确认后执行：' + (snap.pending.tool || '工具') + (snap.pending.desc ? ' · ' + snap.pending.desc : '')
      pbox.appendChild(mk('div', 'td-agent-pending-tx', ptxt))
      var pbtn = mk('button', 'btn btn-primary td-act', '确认执行')
      pbtn.type = 'button'
      pbtn.addEventListener('click', function () {
        pbtn.disabled = true
        var pending = snap.pending
        V.agent.start({ text: '', confirmed: { tool: pending.tool, args: pending.args || {} }, focus: 'chat' }, { screen: 'chat' })
        toast('已确认：' + (pending.tool || '工具'))
      })
      pbox.appendChild(pbtn)
      rep.appendChild(pbox)
    }
    if (snap.ask) {
      var ask = snap.ask
      var abox = mk('div', 'td-agent-pending')
      var asummary = ask.title || ask.question || ask.prompt || ask.text || (typeof ask === 'string' ? ask : '模型有问题需要你确认')
      abox.appendChild(mk('div', 'td-agent-pending-tx', String(asummary).slice(0, 120)))
      var abtn = mk('button', 'btn btn-primary td-act', '去回答')
      abtn.type = 'button'
      abtn.addEventListener('click', function () {
        V.go('aiask.html', { session_id: snap.sessionId || '' })
      })
      abox.appendChild(abtn)
      rep.appendChild(abox)
    }
    if (!rep.firstChild) rep.appendChild(mk('div', 'td-agent-status', snap.status === 'done' ? '（这一轮没有正文）' : '…'))
    wrap.appendChild(rep)
    threadEl.appendChild(wrap)
  }

  function renderThread() {
    if (!threadEl) return
    clear(threadEl)
    threadEl.appendChild(buildDateLine())
    var hist = state.history || []
    hist.forEach(function (m) {
      if (!m) return
      if (m.role === 'user') {
        var txt = String(m.content != null ? m.content : (m.text != null ? m.text : '')).trim()
        if (txt) {
          var b = mk('div', 'td-bubble', txt)
          b.addEventListener('click', function () { if (sp) { sp.textContent = txt; putCaretEnd(sp); sp.focus() } })
          threadEl.appendChild(b)
        }
      } else if (m.role === 'assistant') {
        appendAssistantMsg(m)
      }
    })
    var snap = V.agent && V.agent.current ? V.agent.current() : null
    var running = snap && (snap.status === 'running' || snap.status === 'stopping')
    if (snap && (running || snap.startedAt > state.historyLoadedAt)) renderSnap(snap)
    if (state.historyError && !hist.length) {
      var eh = mk('div', 'td-local-msg')
      var eava = mk('span', 'td-ava'); eava.setAttribute('aria-hidden', 'true'); eava.appendChild(svgNode(SPARK_SVG)); eh.appendChild(eava)
      var erep = mk('div', 'td-local-reply')
      erep.appendChild(mk('div', 'td-agent-err', '历史会话读取失败：' + state.historyError))
      eh.appendChild(erep)
      threadEl.appendChild(eh)
    } else if (!hist.length && !(snap && (running || snap.startedAt > state.historyLoadedAt))) {
      var welcome = mk('div', 'td-local-msg')
      var ava = mk('span', 'td-ava'); ava.setAttribute('aria-hidden', 'true')
      ava.appendChild(svgNode(SPARK_SVG))
      welcome.appendChild(ava)
      var rep = mk('div', 'td-local-reply')
      rep.appendChild(mdBox('div', 'td-agent-text', '你好，我是问点墨。可以让我帮你排今天的计划、讲题、翻译英文材料，或者查本机课程与资料。'))
      welcome.appendChild(rep)
      threadEl.appendChild(welcome)
    }
    if (state.plan !== null || state.planError) threadEl.appendChild(renderPlanCard())
    var oldSugg = $('.td-sugg')
    if (oldSugg && oldSugg.parentNode) oldSugg.parentNode.removeChild(oldSugg)
    var sugg = renderSugg()
    threadEl.appendChild(sugg)
    threadEl.scrollTop = threadEl.scrollHeight
    updateStat(snap, hist)
    updateComposerState(snap)
  }

  function buildDateLine() {
    var d = mk('div', 'td-date')
    d.appendChild(mk('i'))
    d.appendChild(mk('span', '', todayLabel()))
    d.appendChild(mk('i'))
    return d
  }

  function lastAssistantMeta(hist) {
    for (var i = (hist || []).length - 1; i >= 0; i--) {
      var m = hist[i]
      if (m && m.role === 'assistant' && m.meta) return m.meta
    }
    return null
  }

  function updateStat(snap, hist) {
    var stat = $('.td-stat')
    if (!stat) return
    var meta = null
    var toolCount = 0
    if (snap && (snap.status === 'running' || snap.status === 'stopping' || snap.startedAt > state.historyLoadedAt)) {
      meta = snap.end || null
      toolCount = (snap.toolCalls || []).length
    } else {
      meta = lastAssistantMeta(hist)
      if (hist && hist.length) {
        var last = hist[hist.length - 1]
        toolCount = last && last.role === 'assistant' ? stepsSummary(last).length : 0
      }
    }
    var usage = meta && meta.usage ? meta.usage : null
    var rounds = meta && meta.rounds != null ? meta.rounds : null
    clear(stat)
    var left = mk('span')
    if (rounds != null) {
      left.appendChild(mk('b', '', rounds + ' 轮' + (toolCount ? ' ' + toolCount + ' 步' : '')))
      if (usage && usage.tok_s != null && isFinite(Number(usage.tok_s))) left.appendChild(document.createTextNode(' · ' + Number(usage.tok_s).toFixed(1) + ' tok/s'))
    } else {
      left.appendChild(mk('b', '', '还没有轮次'))
    }
    stat.appendChild(left)
    stat.appendChild(mk('i', 'td-stat-sep'))
    var right = mk('span')
    if (usage && usage.total_tokens != null) {
      right.appendChild(document.createTextNode(fmtNum(usage.total_tokens) + ' tok'))
      if (usage.prompt_tokens && usage.cache_read_input_tokens != null) {
        var cp = Math.round((Number(usage.cache_read_input_tokens) / Number(usage.prompt_tokens)) * 100)
        if (isFinite(cp)) right.appendChild(document.createTextNode(' · 缓存命中 ' + cp + '%'))
      }
    } else {
      right.appendChild(document.createTextNode('用量 —'))
    }
    stat.appendChild(right)
    var statR = mk('span', 'td-stat-r')
    var pct = null
    if (meta && meta.ctx_pct != null && isFinite(Number(meta.ctx_pct))) pct = Number(meta.ctx_pct)
    else if (usage && usage.ctx_pct != null && isFinite(Number(usage.ctx_pct))) pct = Number(usage.ctx_pct)
    var ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    ring.setAttribute('class', 'td-ring'); ring.setAttribute('viewBox', '0 0 18 18'); ring.setAttribute('aria-hidden', 'true')
    var trk = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); trk.setAttribute('class', 'trk'); trk.setAttribute('cx', '9'); trk.setAttribute('cy', '9'); trk.setAttribute('r', '7')
    var arc = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); arc.setAttribute('class', 'arc'); arc.setAttribute('cx', '9'); arc.setAttribute('cy', '9'); arc.setAttribute('r', '7'); arc.setAttribute('transform', 'rotate(-90 9 9)')
    var C = 43.98
    var dash = pct == null ? 0 : Math.max(0, Math.min(100, pct)) / 100 * C
    arc.setAttribute('stroke-dasharray', dash.toFixed(2) + ' ' + C)
    ring.appendChild(trk); ring.appendChild(arc)
    statR.appendChild(ring)
    var ctxSpan = mk('span')
    ctxSpan.appendChild(document.createTextNode('上下文 '))
    ctxSpan.appendChild(mk('b', '', pct == null ? '—' : Math.round(pct) + '%'))
    statR.appendChild(ctxSpan)
    stat.appendChild(statR)
  }

  function updateComposerState(snap) {
    var running = !!(snap && (snap.status === 'running' || snap.status === 'stopping'))
    if (sendBtn) {
      if (running) {
        sendBtn.classList.add('is-running')
        sendBtn.setAttribute('aria-label', '停止生成')
        sendBtn.innerHTML = STOP_SVG
      } else {
        sendBtn.classList.remove('is-running')
        sendBtn.setAttribute('aria-label', '发送')
        sendBtn.innerHTML = SEND_SVG
      }
    }
    if (sp) {
      var want = !running
      if (want && sp.getAttribute('contenteditable') !== 'true') sp.setAttribute('contenteditable', 'true')
      if (!want && sp.getAttribute('contenteditable') !== 'false') sp.setAttribute('contenteditable', 'false')
    }
    if (composer) composer.classList.toggle('is-busy', running)
  }

  /* ---------- 发送 / 停止 ---------- */
  function putCaretEnd(el) {
    try {
      var sel = window.getSelection && window.getSelection()
      if (!sel) return
      var r = document.createRange()
      r.selectNodeContents(el); r.collapse(false)
      sel.removeAllRanges(); sel.addRange(r)
    } catch (e) { /* ignore */ }
  }
  function keepOneLine(el) {
    var raw = el.textContent || ''
    var flat = raw.replace(/[\r\n]+/g, '')
    if (flat === raw) return
    el.textContent = flat
    putCaretEnd(el)
  }
  function sendNow() {
    if (!sp) return
    var snap = V.agent && V.agent.current ? V.agent.current() : null
    if (snap && (snap.status === 'running' || snap.status === 'stopping')) {
      toast('正在回复中，点右侧按钮可停止')
      return
    }
    var t = (sp.textContent || '').replace(/\s+/g, ' ').trim()
    if (!t) {
      sp.focus()
      sp.classList.add('v16-nudge')
      window.setTimeout(function () { if (sp) sp.classList.remove('v16-nudge') }, 500)
      return
    }
    var info = state.lessonInfo || {}
    var les = info.lesson
    var sub = info.subject
    var ctx = { page: 'chat.html' }
    if (les && les.id) ctx.lesson_id = String(les.id)
    if (info.pos_sec != null) ctx.pos_sec = Number(info.pos_sec)
    if (sub && sub.id) ctx.subject = String(sub.id)
    sp.textContent = ''
    state.lastSuggest = []
    state.busySend = true
    V.agent.start({ text: t, focus: 'chat', context: ctx }, { screen: 'chat' })
    state.busySend = false
    renderThread()
  }

  /* ---------- 数据加载 ---------- */
  function loadAll(silent) {
    var my = ++state.seq
    if (state.ctrl) { try { state.ctrl.abort() } catch (e) { /* ignore */ } }
    state.ctrl = new AbortController()
    var sig = state.ctrl.signal
    var jobs = [
      V.api.tool('session_list', { limit: 30 }, { signal: sig, timeoutMs: 15000 }),
      V.api.tool('get_current_lesson', {}, { signal: sig, timeoutMs: 10000 }),
      V.api.tool('agent_history', { limit: 40 }, { signal: sig, timeoutMs: 15000 }),
      /* 今日编排走纯读的 /api/today/overview（plan 字段）；不调 plan_today 工具——
         那个工具会写 plan_today 事件 + tool_calls 审计，打开页面不该写库（启动只读） */
      V.api.get('/api/today/overview', { query: { days: 7 }, signal: sig, timeoutMs: 15000 })
    ]
    Promise.all(jobs).then(function (out) {
      if (state.disposed || my !== state.seq) return
      var sRes = out[0], lRes = out[1], hRes = out[2], pRes = out[3]
      if (sRes && sRes.ok && sRes.data) {
        state.sessions = Array.isArray(sRes.data.sessions) ? sRes.data.sessions : []
        state.currentSession = String(sRes.data.current || state.currentSession || '')
        var n = $('.td-sess-n')
        if (n) n.textContent = String(state.sessions.length)
        if (sessBtn) sessBtn.setAttribute('aria-label', '会话（' + state.sessions.length + ' 条）')
      }
      if (lRes && lRes.ok && lRes.data) state.lessonInfo = lRes.data
      state.lessonInfo = state.lessonInfo || null
      if (hRes && hRes.ok && hRes.data) {
        state.history = Array.isArray(hRes.data.messages) ? hRes.data.messages : []
        state.historyError = ''
        state.historyLoadedAt = Date.now()
        if (hRes.data.session) state.currentSession = String(hRes.data.session)
      } else if (hRes && !hRes.ok) {
        state.history = []
        state.historyError = errText(hRes.error)
      }
      var planData = (pRes && pRes.ok && pRes.data && typeof pRes.data.plan === 'object') ? pRes.data.plan : null
      if (planData) {
        state.plan = planData
        state.planError = ''
      } else {
        state.plan = { rows: [] }
        state.planError = errText((pRes && pRes.error) || { kind: 'business', message: '读取失败' })
      }
      paintCtxPill()
      renderThread()
      if (V.ui && V.ui.composer) { V.ui.composer.paint(page); V.ui.composer.paintAll() }
      if (!silent) delete layer.dataset.v16Ready
      layer.dataset.v16Ready = 'ok'
    }).catch(function (e) {
      if (state.disposed || my !== state.seq) return
      console.warn('[v16data] chat load', e)
      layer.dataset.v16Ready = 'error'
      toast('对话数据读取失败：' + String((e && e.message) || e || ''))
    })
  }

  function preloadOptions() {
    V.api.get('/api/perm', { timeoutMs: 10000 }).then(function (res) {
      if (state.disposed) return
      if (res.ok && res.data) state.perm = res.data
    }).catch(function () { /* 非致命 */ })
    V.api.get('/api/mode', { timeoutMs: 10000 }).then(function (res) {
      if (state.disposed) return
      if (res.ok && res.data) state.mode = res.data
    }).catch(function () { /* 非致命 */ })
    V.api.tool('ai_providers', {}, { timeoutMs: 10000 }).then(function (res) {
      if (state.disposed) return
      if (res.ok && res.data) state.providers = Array.isArray(res.data.providers) ? res.data.providers : []
    }).catch(function () { /* 非致命 */ })
    if (V.ui && V.ui.composer) {
      V.ui.composer.paint(page)
      V.ui.composer.paintAll()
    }
  }

  /* ---------- 工具条菜单 ---------- */
  function toolButtonByText(txt) {
    var list = $$('.td-tool')
    for (var i = 0; i < list.length; i++) {
      if (textOf(list[i]) === txt) return list[i]
    }
    return null
  }
  function openModeMenu(btn) {
    if (state.openPop && state.openPop.getAttribute('data-for') === 'mode') { closePop(); return }
    V.api.get('/api/mode', { timeoutMs: 10000 }).then(function (res) {
      if (state.disposed) return
      if (!res.ok || !res.data) { toast('读取模式失败：' + errText(res.error)); return }
      state.mode = res.data
      var all = Array.isArray(res.data.all) ? res.data.all : []
      showPop(btn, composer, 'v16-menu', function (pop) {
        pop.setAttribute('data-for', 'mode')
        pop.appendChild(mk('div', 'v16-pop-h', '模式'))
        all.forEach(function (m) {
          var it = mk('button', 'v16-pop-item' + (m.on ? ' on' : ''))
          it.type = 'button'
          it.appendChild(mk('span', '', m.cn || m.k))
          it.appendChild(mk('em', '', m.k || ''))
          it.addEventListener('click', function () {
            closePop()
            V.api.post('/api/mode', { mode: m.k }, { retry: 0, timeoutMs: 10000 }).then(function (r) {
              if (state.disposed) return
              if (!r.ok || !r.data || r.data.ok === false) { toast('切换模式失败：' + errText(r.error || { kind: 'business', message: (r.data && r.data.error) || '失败' })); return }
              toast('模式：' + (m.cn || m.k))
              btn.classList.add('v16-on')
            }).catch(function (e) { console.warn('[v16data] mode', e); toast('切换模式失败：' + String((e && e.message) || e || '')) })
          })
          pop.appendChild(it)
        })
        if (res.data.info && res.data.info.desc) pop.appendChild(mk('div', 'v16-pop-h', res.data.info.desc))
      })
    }).catch(function (e) { console.warn('[v16data] mode get', e); toast('读取模式失败') })
  }
  function permLabel(id) {
    return { readonly: '只读', ask: '询问', auto: '自动' }[id] || id
  }
  function openPermMenu(btn) {
    if (state.openPop && state.openPop.getAttribute('data-for') === 'perm') { closePop(); return }
    V.api.get('/api/perm', { timeoutMs: 10000 }).then(function (res) {
      if (state.disposed) return
      if (!res.ok || !res.data) { toast('读取权限失败：' + errText(res.error)); return }
      state.perm = res.data
      var modes = Array.isArray(res.data.modes) ? res.data.modes : []
      showPop(btn, composer, 'v16-menu', function (pop) {
        pop.setAttribute('data-for', 'perm')
        pop.appendChild(mk('div', 'v16-pop-h', '权限档'))
        modes.forEach(function (m) {
          var on = String(m.id) === String(res.data.mode)
          var it = mk('button', 'v16-pop-item' + (on ? ' on' : ''))
          it.type = 'button'
          it.appendChild(mk('span', '', permLabel(m.id)))
          it.appendChild(mk('em', '', m.id || ''))
          it.title = m.why || ''
          it.addEventListener('click', function () {
            closePop()
            V.api.post('/api/perm', { mode: m.id }, { retry: 0, timeoutMs: 10000 }).then(function (r) {
              if (state.disposed) return
              if (!r.ok || !r.data || r.data.ok === false) { toast('切换权限失败：' + errText(r.error || { kind: 'business', message: (r.data && r.data.error) || '失败' })); return }
              toast('权限：' + permLabel(m.id))
              btn.classList.add('v16-on')
            }).catch(function (e) { console.warn('[v16data] perm', e); toast('切换权限失败：' + String((e && e.message) || e || '')) })
          })
          pop.appendChild(it)
        })
      })
    }).catch(function (e) { console.warn('[v16data] perm get', e); toast('读取权限失败') })
  }
  function openModelMenu(btn) {
    if (state.openPop && state.openPop.getAttribute('data-for') === 'model') { closePop(); return }
    V.api.tool('ai_providers', {}, { timeoutMs: 10000 }).then(function (res) {
      if (state.disposed) return
      if (!res.ok || !res.data) { toast('读取模型通道失败：' + errText(res.error)); return }
      var d = res.data
      state.providers = Array.isArray(d.providers) ? d.providers : []
      showPop(btn, composer, 'v16-menu', function (pop) {
        pop.setAttribute('data-for', 'model')
        pop.appendChild(mk('div', 'v16-pop-h', '模型通道' + (d.model ? ' · ' + d.model : '')))
        state.providers.forEach(function (p) {
          var on = !!p.selected || p.provider === d.current
          var it = mk('button', 'v16-pop-item' + (on ? ' on' : ''))
          it.type = 'button'
          it.appendChild(mk('span', '', (p.name || p.provider || '') + (p.usable ? '' : '（不可用）')))
          it.appendChild(mk('em', '', p.model || ''))
          it.addEventListener('click', function () {
            closePop()
            if (on) return
            V.api.tool('ai_use', { provider: p.provider }, { write: true, timeoutMs: 15000 }).then(function (r) {
              if (state.disposed) return
              if (!r.ok || !r.data) { toast('切换模型失败：' + errText(r.error)); return }
              toast(r.data.say || ('已切到 ' + (p.name || p.provider)))
              btn.classList.add('v16-on')
            }).catch(function (e) { console.warn('[v16data] ai_use', e); toast('切换模型失败：' + String((e && e.message) || e || '')) })
          })
          pop.appendChild(it)
        })
        if (!state.providers.length) pop.appendChild(mk('div', 'v16-pop-h', '没有可用通道'))
      })
    }).catch(function (e) { console.warn('[v16data] ai_providers', e); toast('读取模型通道失败') })
  }
  function openPlusMenu(btn) {
    if (state.openPop && state.openPop.getAttribute('data-for') === 'plus') { closePop(); return }
    var info = state.lessonInfo || {}
    var les = info.lesson
    var items = []
    if (les) {
      var ref = '@' + ((les.n ? '第 ' + les.n + ' 讲 ' : '') + (les.title || les.id || '')) + ' '
      items.push([ref.trim(), ref])
    }
    var pos = clockShort(info.pos_sec)
    if (les && pos) items.push(['@当前进度 ' + pos, '@' + pos + ' '])
    if (!items.length) items.push(['还没有当前讲（先去课堂选一讲）', ''])
    showPop(btn, composer, 'v16-menu', function (pop) {
      pop.setAttribute('data-for', 'plus')
      pop.appendChild(mk('div', 'v16-pop-h', '引用到当前对话'))
      items.forEach(function (pair) {
        var it = mk('button', 'v16-pop-item')
        it.type = 'button'
        it.appendChild(mk('span', '', pair[0]))
        it.addEventListener('click', function () {
          closePop()
          if (!pair[1]) return
          if (sp) { sp.textContent = (sp.textContent || '') + pair[1]; sp.focus(); putCaretEnd(sp) }
          btn.classList.add('v16-on')
        })
        pop.appendChild(it)
      })
    })
  }

  /* ---------- 输入与按钮绑定 ---------- */
  if (sp) {
    sp.setAttribute('contenteditable', 'true')
    sp.setAttribute('role', 'textbox')
    sp.setAttribute('aria-label', '输入消息')
    sp.setAttribute('spellcheck', 'false')
    sp.addEventListener('input', function () { keepOneLine(sp) })
    sp.addEventListener('paste', function (e) {
      var t = e.clipboardData && e.clipboardData.getData('text/plain')
      if (t == null) return
      e.preventDefault()
      try { document.execCommand('insertText', false, t.replace(/[\r\n]+/g, '')) } catch (err) { sp.textContent = (sp.textContent || '') + t.replace(/[\r\n]+/g, '') }
    })
    sp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sendNow() }
    })
  }
  if (composer) {
    composer.addEventListener('click', function (e) {
      if (!sp) return
      if (e.target && e.target.closest && e.target.closest('button')) return
      if (sp.getAttribute('contenteditable') === 'false') return
      sp.focus()
    })
  }
  if (sendBtn) {
    sendBtn.addEventListener('click', function () {
      var snap = V.agent && V.agent.current ? V.agent.current() : null
      if (snap && (snap.status === 'running' || snap.status === 'stopping')) {
        V.agent.stop()
        toast('正在停止当前轮…')
        return
      }
      sendNow()
    })
  }
  if (sessBtn) {
    sessBtn.setAttribute('aria-expanded', 'false')
    sessBtn.setAttribute('aria-haspopup', 'true')
    sessBtn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openSessionPop() })
  }
  var plusBtn = $('.td-tool-plus')
  if (plusBtn) plusBtn.addEventListener('click', function () { openPlusMenu(plusBtn) })
  var atBtn = $('.td-tool-at')
  if (atBtn) atBtn.addEventListener('click', function () {
    if (!sp) return
    if (sp.getAttribute('contenteditable') === 'false') return
    sp.textContent = (sp.textContent || '') + '@'
    sp.focus(); putCaretEnd(sp)
    atBtn.classList.add('v16-on')
  })
  var modeBtn = toolButtonByText('模式')
  if (modeBtn) { modeBtn.setAttribute('data-v16-tool', 'mode'); modeBtn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); V.ui.composer.open(modeBtn, 'mode') }) }
  var permBtn = toolButtonByText('权限')
  if (permBtn) { permBtn.setAttribute('data-v16-tool', 'perm'); permBtn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); V.ui.composer.open(permBtn, 'perm') }) }
  var modelBtn = toolButtonByText('模型')
  if (modelBtn) { modelBtn.setAttribute('data-v16-tool', 'model'); modelBtn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); V.ui.composer.open(modelBtn, 'model') }) }
  var micBtn = $('.td-tool-mic')
  if (micBtn) micBtn.addEventListener('click', function () {
    V.api.tool('asr_status', {}, { timeoutMs: 10000 }).then(function (res) {
      if (state.disposed) return
      if (!res.ok || !res.data) { toast('语音状态读取失败：' + errText(res.error)); return }
      var d = res.data
      micBtn.classList.add('v16-on')
      toast(d.loaded ? '语音模型已就绪；本屏暂未接入录音入口' : (d.installed ? '语音模型已安装但未加载；本屏暂未接入录音入口' : '语音模型未安装，可到设置 → 语音输入安装'))
      window.setTimeout(function () { if (micBtn.isConnected) micBtn.classList.remove('v16-on') }, 1400)
    }).catch(function (e) { console.warn('[v16data] asr_status', e); toast('语音状态读取失败') })
  })

  /* ---------- 订阅 agent 快照（rAF 节流） ---------- */
  function scheduleRender() {
    if (state.raf) return
    state.raf = window.requestAnimationFrame(function () {
      state.raf = 0
      if (state.disposed) return
      try { renderThread() } catch (e) { console.warn('[v16data] chat render', e) }
    })
  }
  function setupAgent() {
    if (!V.agent || typeof V.agent.subscribe !== 'function') return
    state.agentSub = V.agent.subscribe(function (ev) {
      if (state.disposed) return
      if (ev && ev.type === 'end') {
        state.lastSuggest = (ev.end && Array.isArray(ev.end.suggest)) ? ev.end.suggest.slice(0, 4) : []
        scheduleRender()
        window.clearTimeout(state.postTimer)
        state.postTimer = window.setTimeout(function () {
          if (state.disposed) return
          loadAll(true)
          if (sp && sp.getAttribute('contenteditable') === 'true') sp.focus()
        }, 500)
        return
      }
      if (ev && ev.run) state.lastSuggest = []
      scheduleRender()
    })
  }
  if (V.agent && typeof V.agent.attach === 'function') { try { V.agent.attach('chat') } catch (e) { /* ignore */ } }

  /* ---------- 清理 ---------- */
  function cleanup() {
    state.disposed = true
    if (state.raf) { cancelAnimationFrame(state.raf); state.raf = 0 }
    window.clearTimeout(state.postTimer)
    if (state.agentSub) { try { state.agentSub() } catch (e) { /* ignore */ } state.agentSub = null }
    if (state.ctrl) { try { state.ctrl.abort() } catch (e) { /* ignore */ } }
    closePop()
  }
  layer.addEventListener('v16:dispose', cleanup)

  /* 首帧：清掉写死的演示对话与演示统计，立即显示加载占位 */
  var fakeCaret = $('.td-caret'); if (fakeCaret && fakeCaret.parentNode) fakeCaret.parentNode.removeChild(fakeCaret)
  updateStat(null, [])
  var ctxPill0 = $('.td-ctx span')
  if (ctxPill0) ctxPill0.textContent = '正在读取当前讲…'
  var sn0 = $('.td-sess-n'); if (sn0) sn0.textContent = '…'
  if (threadEl) {
    clear(threadEl)
    threadEl.appendChild(buildDateLine())
    threadEl.appendChild(mk('div', 'td-local-msg td-loading-msg', '正在读取对话…'))
  }
  if (sendBtn) { state.sendHtml = sendBtn.innerHTML; sendBtn.setAttribute('aria-label', '发送') }

  setupAgent()
  preloadOptions()
  function boot() {
    delete layer.dataset.v16Ready
    loadAll(false)
  }
  layer.__v16IntBoot = boot
  boot()
})()
