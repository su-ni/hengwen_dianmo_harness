/* ============================================================================
   衡文点墨 · v16 动效稿 · content.js
   ----------------------------------------------------------------------------
   页面内容动效的两件 JS 活（纯 CSS 的部分在 content.css）：
     1) 给需要按序入场的列表写 --mv-i（第几项），CSS 用同一个变量算延迟；
     2) 数字从 0 补间到真值（打卡 70 格、统计 KPI、讲次/题量等）。
   壳层调用时机（见 shell.js go()）：
     - prepare(layer, id)：脚本跑完、转场开始前：定宽 → 归零 → 写 --mv-i
     - play(layer, id)：转场开始（或共享元素落点）时：加 .mv-play 触发 CSS，启动数字补间
     - stopAll()：转场被打断时：取消 rAF 并把数字还原成真值
   ============================================================================ */
(function () {
  'use strict'

  /* 数字补间：只挑不在 micro.js NUM 列表里的节点，避免两边同时改 textContent 打架 */
  var COUNT = {
    'stats.html': ['.st-kpi-val b', '.st-cal-big b', '.st-ms-v', '.st-hist-n', '.st-weak-s', '.st-xf-v b', '.st-cov-p'],
    'today.html': ['.st-kpi-val b', '.st-cal-big b', '.st-ms-v', '.st-hist-n', '.st-weak-s', '.st-xf-v b', '.st-cov-p'],
    'practice.html': ['.pr-stat-v b'],
    'todayplan.html': ['.tp-kpi-val b'],
    'schedule.html': ['.sc-kpi-val b'],
    'courses.html': ['.cs-kpi-val b'],
    'coursehome.html': ['.ch-stat-v b'],
    'exam.html': ['.xm-stat-v b'],
    'writing.html': ['.wr-kpi-val b', '.wr-stat-v b', '.wr-live b'],
    'examresult.html': ['.xr-score-num b'],
    'canvas.html': ['.cv-subj-n']
  }

  /* 按序入场：给一组元素写 --mv-i，CSS 里统一 delay = base + i * step */
  var STAGGER = {
    'chat.html': ['.td-task', '.td-sugg a'],
    'today.html': ['.st-kpi', '.st-cal i', '.st-hist-col', '.st-weak-row', '.st-cov-row', '.st-box', '.st-boxbars i', '.st-ms-bar i'],
    'stats.html': ['.st-kpi', '.st-cal i', '.st-hist-col', '.st-weak-row', '.st-cov-row', '.st-box', '.st-boxbars i', '.st-ms-bar i'],
    'classroom.html': ['.cl-ticks i', '.cl-bars rect', '.cl-lesson', '.cl-lchip', '.cl-opt', '.cl-note', '.cl-thumb'],
    'vocab.html': ['.vc-tier', '.vc-tile'],
    'practice.html': ['.pr-prog i', '.pr-stat', '.pr-wrow'],
    'explain.html': ['.ex-sec', '.ex-opt'],
    'todayplan.html': ['.tp-kpi', '.tp-row'],
    'courses.html': ['.cs-kpi', '.cs-card'],
    'coursehome.html': ['.ch-stat', '.ch-row'],
    'notesall.html': ['.nt-note'],
    'schedule.html': ['.sc-kpi', '.sc-col'],
    'exam.html': ['.xm-stat', '.xm-row', '.xm-sc', '.xm-weak-row'],
    'agent.html': ['.ag-nav-item', '.ag-model-off', '.ag-field'],
    'skills.html': ['.sk-md-grid > section', '.sk-branch', '.sk-step'],
    'shots.html': ['.sh-card'],
    'writing.html': ['.wr-kpi', '.wr-pt', '.wr-word', '.wr-sheet p', '.wr-stat', '.wr-track b', '.wr-erow', '.wr-arow'],
    'canvas.html': ['.cv-card'],
    'canvasedit.html': ['.ce-oi', '.ce-node', '.ce-pin'],
    'search.html': ['.sr-pill', '.sr-grp', '.sr-row'],
    'askpractice.html': ['.ap-popt', '.ap-rail-card'],
    'askclassroom.html': ['.ac-step'],
    'examrun.html': ['.er-opt', '.er-cell', '.er-track i'],
    'practicerun.html': ['.prr-opt', '.prr-track i'],
    'examresult.html': ['.xr-type', '.xr-track b', '.xr-wrow', '.xr-step'],
    'home.html': ['.hm-pstep'],
    'onboard.html': ['.ob-step', '.ob-check', '.ob-pipe-row'],
    'bootfail.html': ['.bf-cell', '.bf-addr', '.bf-err', '.bf-acts'],
    'haloflux.html': ['.hf-kpi', '.hf-tile', '.hf-call'],
    'aiplan.html': ['.pl-les'],
    'aibuild.html': ['.bd-task'],
    'aiintake.html': ['.ai-receipt', '.ai-course']
  }

  function qsa(root, sel) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel))
  }

  function each(root, sel, fn) {
    qsa(root, sel).forEach(fn)
  }

  /* 真实数据条数不定：错峰最多排到第 STAGGER_CAP 项，后面的项跟同一拍落下，
     避免几十条数据把入场拖成好几秒；空列表 / 多列表自然无元素可写。 */
  var STAGGER_CAP = 12

  function setStagger(layer, id) {
    var lists = STAGGER[id] || []
    for (var i = 0; i < lists.length; i++) {
      qsa(layer, lists[i]).forEach(function (el, idx) {
        el.style.setProperty('--mv-i', String(Math.min(idx, STAGGER_CAP)))
      })
    }
  }

  /* 记下原值/原宽 → 宽度锁死 → 文本归零（布局不因数字位数变化而抖） */
  function prepareCounts(layer, id) {
    var sels = COUNT[id] || []
    for (var i = 0; i < sels.length; i++) {
      qsa(layer, sels[i]).forEach(function (el) {
        if (el.__mvCount) return
        var raw = (el.textContent || '').trim()
        if (!/^-?\d+(?:\.\d+)?$/.test(raw)) return
        var val = parseFloat(raw)
        var dec = (raw.split('.')[1] || '').length
        var cs = getComputedStyle(el)
        /* 实测宽要除掉舞台缩放（--mv-fit）：getBoundingClientRect 是缩放后的盒子，
           offsetWidth 又是取整的；直接用任何一个写进 style.width 都会在收尾变回自然宽时跳 0.1–4px。 */
        var fit = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mv-fit')) || 1
        var w = el.getBoundingClientRect().width / fit
        var rec = {
          raw: raw, val: val, dec: dec,
          display: el.style.display, width: el.style.width, textAlign: el.style.textAlign
        }
        el.__mvCount = rec
        el.setAttribute('data-mv-count', '')
        if (w > 0) {
          el.style.display = 'inline-block'
          el.style.width = w.toFixed(2) + 'px'
          el.style.textAlign = cs.textAlign === 'center' ? 'center' : cs.textAlign === 'right' ? 'right' : 'left'
        }
        el.textContent = (0).toFixed(dec)
      })
    }
  }

  function restoreCount(el) {
    var rec = el.__mvCount
    if (!rec) return
    el.textContent = rec.raw
    el.style.display = rec.display
    el.style.width = rec.width
    el.style.textAlign = rec.textAlign
    el.removeAttribute('data-mv-count')
    delete el.__mvCount
  }

  function stop(layer) {
    if (!layer) return
    if (layer.__mvRaf) {
      cancelAnimationFrame(layer.__mvRaf)
      layer.__mvRaf = 0
    }
    if (layer.__mvPlayTimer) {
      clearTimeout(layer.__mvPlayTimer)
      layer.__mvPlayTimer = 0
    }
    layer.classList.remove('mv-play')
    qsa(layer, '[data-mv-count]').forEach(restoreCount)
  }

  function prepare(layer, id) {
    if (!layer) return
    stop(layer)
    behave(layer, id)
    setStagger(layer, id)
    prepareCounts(layer, id)
    layer.__mvPrepared = true
  }

  /* 该层当前所有动画里最晚的结束时间（ms）。后端数据变多或慢放时，固定 2.6s 可能不够。 */
  function maxAnimEnd(layer) {
    if (!layer || typeof layer.getAnimations !== 'function') return 0
    var max = 0
    try {
      var list = layer.getAnimations({ subtree: true })
      for (var i = 0; i < list.length; i++) {
        var eff = list[i].effect
        var t = eff && eff.getComputedTiming ? eff.getComputedTiming() : null
        if (t && isFinite(t.endTime) && t.endTime > max) max = t.endTime
      }
    } catch (e) { /* 老浏览器：退回固定时长 */ }
    return max
  }

  function play(layer, id) {
    if (!layer) return
    layer.classList.add('mv-play')
    var slow = document.documentElement.classList.contains('mv-slow')
    void layer.offsetWidth
    /* 以实际最长的动画为准：保证滚动条隐藏 / 收尾清理发生在全部动画播完之后 */
    var hold = Math.max(2600 * (slow ? 4 : 1), Math.ceil(maxAnimEnd(layer)) + 250)
    if (layer.__mvPlayTimer) clearTimeout(layer.__mvPlayTimer)
    layer.__mvPlayTimer = setTimeout(function () {
      layer.classList.remove('mv-play')
      layer.__mvPlayTimer = 0
    }, hold)
    var els = qsa(layer, '[data-mv-count]').filter(function (el) { return el.__mvCount })
    if (!els.length) return
    var dur = 640 * (slow ? 4 : 1)
    var wait = 80 * (slow ? 4 : 1)
    var t0 = 0
    function frame(now) {
      if (!t0) t0 = now + wait
      var k = Math.max(0, Math.min(1, (now - t0) / dur))
      var e = 1 - Math.pow(1 - k, 3)
      for (var i = 0; i < els.length; i++) {
        var el = els[i], c = el.__mvCount
        if (!c) continue
        el.textContent = (c.val * e).toFixed(c.dec)
      }
      if (k < 1) {
        layer.__mvRaf = requestAnimationFrame(frame)
      } else {
        layer.__mvRaf = 0
        for (var j = 0; j < els.length; j++) restoreCount(els[j])
      }
    }
    layer.__mvRaf = requestAnimationFrame(frame)
  }

  function stopAll() {
    qsa(document, '.mv-layer').forEach(stop)
  }

  /* ============================================================================
     页面行为补丁（只补「外层容器该有、原稿没写」的交互，不改业务逻辑）
     ============================================================================ */
  var BEHAVE = {
    /* 问练习：提问抽屉默认收起，点「问助手」滑出；关闭按钮 / 点遮罩 / Esc 收回 */
    'askpractice.html': function (layer) {
      var page = layer.querySelector('main.page')
      if (!page) return
      var open = function () { page.classList.add('mv-ask-open') }
      var close = function () { page.classList.remove('mv-ask-open') }
      var ask = page.querySelector('.ap-asking')
      if (ask) ask.addEventListener('click', function () { open() })
      var x = page.querySelector('.ap-close')
      if (x) x.addEventListener('click', function (e) { e.preventDefault(); close() })
      var scrim = page.querySelector('.ap-scrim')
      if (scrim) scrim.addEventListener('click', close)
      page.addEventListener('keydown', function (e) { if (e.key === 'Escape') close() })
    }
  }

  function behave(layer, id) {
    if (!layer || layer.__mvBehaved) return
    layer.__mvBehaved = true
    var fn = BEHAVE[id]
    if (fn) fn(layer)
  }

  /* 真实接入：数据异步渲染完成后调用 refresh(layer, id) 重新跑一遍内容入场。
     规则只绑组件类名与 DOM 顺序（--mv-i），不依赖演示数据里的条目数或具体文案。 */
  function refresh(layer, id) {
    if (!layer) return
    /* 减少动效：不归零、不起 rAF 数字补间，只把挂起的旧补间收干净（数据由调用方写入） */
    if (document.documentElement.classList.contains('mv-reduce')) {
      stop(layer)
      return
    }
    stop(layer)
    behave(layer, id)
    setStagger(layer, id)
    prepareCounts(layer, id)
    void layer.offsetWidth
    play(layer, id)
  }

  /* 用户一旦与页面交互，立即停掉当前层还没播完的内容入场：
     这样切作文题/筛画布/筛截图时新插入的节点不会再带入场动画（避免“每切一次就重排一次”）。 */
  document.addEventListener('pointerdown', function (e) {
    var t = e.target
    var layer = t && t.closest ? t.closest('.mv-layer.mv-play') : null
    if (layer) layer.classList.remove('mv-play')
  }, true)

  window.MotionContent = {
    prepare: prepare,
    play: play,
    stop: stop,
    stopAll: stopAll,
    refresh: refresh
  }
})()
