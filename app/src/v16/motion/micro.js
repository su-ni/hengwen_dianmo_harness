/* 微交互 · 墨引纸覆（micro.js）
   只做加法：按压 + 墨洗/墨波、分段共享指示块与 tab 内容过渡、浮层触发角、Toast 入场、数字与展开轻动。
   不 preventDefault、不改页面原有事件与计时、不引外链；与 micro.css 钩子一一对应。 */
(function () {
  'use strict'
  if (window.__mvMicro) return
  window.__mvMicro = true

  var doc = document
  var EASE = 'cubic-bezier(.22, 1, .36, 1)'
  function qsa(sel, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(sel)) }
  function txt(el) { return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '' }

  /* 慢放 ×4（0.25×）、减少动效：直接读根类，与 micro.css 的 --mv-k 同源 */
  function slow() { return doc.documentElement.classList.contains('mv-slow') }
  function reduce() {
    if (doc.documentElement.classList.contains('mv-reduce')) return true
    if (doc.documentElement.classList.contains('mv-reduce-off')) return false
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }
  function ms(base) { return slow() ? base * 4 : base }

  /* ------------------------------------------------------------ 1 按压 + 墨洗 */
  var PRESS = 'a, button, [role="button"], [role="switch"], [role="tab"], .side-item, .tb-pill, .tb-ava,' +
    ' .pr-why, .vc-tier, .er-opt, .prr-opt, .chip, .pill-link, .sr-cat, .ag-nav-item, .pr-seg-p, .sh-seg,' +
    ' .nt-seg, .wr-seg, .cs-pill, .v16-pop-item, .tp-row, .sh-card, .cs-card, .sr-row, .pr-filter, .vc-next'
  var EXCL = 'input, textarea, select, option, [contenteditable="true"], [contenteditable=""]'
  // 设计说明 4.3：壳层（侧栏 / 顶栏）不做墨洗，只做 1px 按压与色变
  var INK = '.btn, .pill-link, .pr-seg-p, .pr-filter, .pr-why, .vc-tier,' +
    ' .er-opt, .prr-opt, .cl-opt, .tp-row, .sh-card, .cs-card, .sr-row, .v16-pop-item, .vc-next,' +
    ' .td-send, .td-sess'

  function pressable(el) {
    if (!el || !el.closest) return null
    var t = el.closest(PRESS)
    if (!t || t.closest(EXCL)) return null
    if (t.disabled || t.getAttribute('aria-disabled') === 'true') return null
    return t
  }

  var downEl = null
  function release() {
    if (downEl) downEl.classList.remove('mv-down')
    downEl = null
  }

  /* 墨洗 + 从点击点扩散的墨波；独立层、播完即删、不接管点击 */
  function wash(el, ev) {
    if (reduce() || !el.animate || !el.matches(INK)) return
    var box = el.getBoundingClientRect()
    if (!box.width || !box.height) return
    var old = el.querySelector(':scope > .mv-ink')
    if (old && old.parentNode) old.parentNode.removeChild(old)

    var wrap = doc.createElement('span')
    wrap.className = 'mv-ink'
    wrap.setAttribute('aria-hidden', 'true')
    var wave = doc.createElement('i')
    var d = Math.round(Math.max(box.width, box.height) * 2.4)
    wrap.style.setProperty('--mvx', Math.round(ev.clientX - box.left) + 'px')
    wrap.style.setProperty('--mvy', Math.round(ev.clientY - box.top) + 'px')
    wrap.style.setProperty('--mvd', d + 'px')
    wrap.appendChild(wave)
    el.appendChild(wrap)

    var dur = ms(180)
    function done() { if (wrap.parentNode) wrap.parentNode.removeChild(wrap) }
    wrap.animate([{ opacity: 0 }, { opacity: 1, offset: 0.28 }, { opacity: 0 }],
      { duration: dur, easing: EASE }).onfinish = done
    wave.animate([{ transform: 'scale(.04)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }],
      { duration: dur, easing: EASE })
    window.setTimeout(done, dur + 260)
  }

  doc.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    var el = pressable(e.target)
    if (!el) return
    release()
    downEl = el
    el.classList.add('mv-down')
    wash(el, e)
  }, true)
  doc.addEventListener('pointerup', release, true)
  doc.addEventListener('pointercancel', release, true)
  window.addEventListener('blur', release)

  /* ------------------------------------------------------------ 2 分段共享指示块 */
  var SEG = '.pr-seg, .sh-src, .nt-segs, .wr-segs, .ag-nav, .nd-segs, .cv-tabs, .cv-grp, .cv-chips, .ce-seg, .xm-seg, .sk-tabs, .sc-week, .hf-modes, .cl-lessons'
  function borderW(el, side) { return parseFloat(getComputedStyle(el)['border' + side + 'Width']) || 0 }

  function segInk(c) {
    var ink = c.querySelector(':scope > .mv-seg-ink')
    if (ink) return ink
    ink = doc.createElement('span')
    ink.className = 'mv-seg-ink mv-instant'
    ink.setAttribute('aria-hidden', 'true')
    c.appendChild(ink)            /* 追加到末尾：不打乱原有的 :nth-child 序号与布局 */
    c.classList.add('mv-has-ink')
    return ink
  }

  /* #stage 被 shell.js 等比缩放：rect 是视觉像素，而指示块的 width/transform 是 CSS 像素，
     所以量到的差值要除以舞台缩放比，否则会小几像素 */
  function stageScale() {
    var st = doc.getElementById('stage')
    if (!st || !st.offsetWidth) return 1
    var r = st.getBoundingClientRect()
    return (r.width / st.offsetWidth) || 1
  }

  function placeSeg(c) {
    initTab(c)
    var ink = segInk(c)
    var on = c.querySelector(':scope > .on')
    var box = c.getBoundingClientRect()
    if (!on || !box.width) { ink.classList.add('mv-hide'); return }
    var r = on.getBoundingClientRect()
    var k = stageScale()
    ink.classList.remove('mv-hide')
    /* 容器自身滚动时（作文年份条、目录等），绝对定位的墨块坐标要加回 scrollLeft/Top，否则会停在滚动前的位置 */
    var x = (r.left - box.left + c.scrollLeft) / k - borderW(c, 'Left')
    var y = (r.top - box.top + c.scrollTop) / k - borderW(c, 'Top')
    var w = Math.round((r.width / k) * 100) / 100
    var h = Math.round((r.height / k) * 100) / 100
    var tf = 'translate3d(' + (Math.round(x * 100) / 100) + 'px,' + (Math.round(y * 100) / 100) + 'px,0)'
    if (ink.style.width !== w + 'px') ink.style.width = w + 'px'
    if (ink.style.height !== h + 'px') ink.style.height = h + 'px'
    if (ink.style.transform !== tf) ink.style.transform = tf
    if (ink.classList.contains('mv-instant')) {
      requestAnimationFrame(function () { ink.classList.remove('mv-instant') })
    }
  }
  function placeSegs() { qsa(SEG).forEach(placeSeg) }

  /* ------------------------------------------------------------ 2b 分段 tab 内容过渡 */
  /* SEG 容器里激活项真的换了 → 给同屏受影响面板播一次 .mv-tab-in（200ms，从新 tab 方向 6px 淡入）。
     面板优先用各屏实测映射；未命中再退到 aria-controls / [role="tabpanel"]。
     点击用捕获阶段排队（页面脚本常 stopPropagation），脚本直接改类的（作文存档、技能卡）由观察器补；
     首屏 / 切屏扫描只登记当前项，不播。 */
  var TAB_PANELS = {
    '.pr-seg': '.pr-set, .pr-below',
    '.sh-src': '.sh-grid',
    '.nt-segs': '.nt-board',
    '.nd-segs': '.nd-board',
    '.wr-segs': '.wr-main',
    '.ag-nav': '.ag-main',
    '.cv-tabs': '.cv-board, .cv-gallery',
    '.cv-grp': '.cv-cards',
    '.cv-chips': '.cv-wall',
    '.ce-seg': '.ce-stage',
    '.xm-seg': '.xm-rows',
    '.sk-tabs': '.sk-md',
    '.sc-week': '.sc-board',
    '.hf-modes': '.hf-memrow, .hf-memcard',
    '.cl-lessons': '.cl-lead'
  }
  var tabEnd = new WeakMap()
  var tabQueue = []
  var tabRaf = 0

  function activeTab(c) { return c.querySelector(':scope > .on') }
  function initTab(c) {
    if (!c || c.__mvTabOn !== undefined) return
    c.__mvTabOn = activeTab(c) || null
  }
  function tabScope(c) { return c.closest('.mv-layer') || c.closest('#stage') || doc }
  function tabShown(el) {
    if (!el || !el.isConnected) return false
    if (el.hidden || (el.closest && el.closest('[hidden]'))) return false
    return el.getClientRects().length > 0
  }
  function tabPanels(c, active) {
    var scope = tabScope(c), out = [], sel = ''
    for (var k in TAB_PANELS) {
      if (Object.prototype.hasOwnProperty.call(TAB_PANELS, k) && c.matches(k)) { sel = TAB_PANELS[k]; break }
    }
    if (sel) out = qsa(sel, scope)
    if (!out.length) {
      var ids = ((active && active.getAttribute('aria-controls')) || c.getAttribute('aria-controls') || '').split(/\s+/)
      ids.forEach(function (id) {
        var el = id && doc.getElementById(id)
        if (el && out.indexOf(el) < 0) out.push(el)
      })
    }
    if (!out.length) out = qsa('[role="tabpanel"]', scope)
    return out
  }
  function endTab(el) {
    if (!el) return
    var t = tabEnd.get(el)
    if (t) { window.clearTimeout(t); tabEnd.delete(el) }
    el.classList.remove('mv-tab-in')
    el.style.removeProperty('--mv-tab-dx')
    el.style.removeProperty('--mv-tab-dy')
  }
  function playTab(el, dx, dy) {
    if (!el || reduce()) return
    el.style.setProperty('--mv-tab-dx', dx + 'px')
    el.style.setProperty('--mv-tab-dy', dy + 'px')
    /* 先摘类再强制回流：连点同一面板时从头播，不排队、不叠加 */
    el.classList.remove('mv-tab-in')
    void el.offsetWidth
    el.classList.add('mv-tab-in')
    var old = tabEnd.get(el)
    if (old) window.clearTimeout(old)
    tabEnd.set(el, window.setTimeout(function () { endTab(el) }, ms(240) + 120))
  }
  function flushTab(c) {
    if (!c || !c.isConnected) return
    var active = activeTab(c)
    if (c.__mvTabOn === undefined) { c.__mvTabOn = active || null; return }
    var prev = c.__mvTabOn
    if (prev === active) return
    c.__mvTabOn = active || null
    if (!active || reduce()) return
    var dx = 0, dy = 4
    if (prev && prev.isConnected) {
      var a = prev.getBoundingClientRect(), b = active.getBoundingClientRect()
      if (a.width || a.height) {
        var mx = (b.left + b.width / 2) - (a.left + a.width / 2)
        var my = (b.top + b.height / 2) - (a.top + a.height / 2)
        if (Math.abs(mx) >= Math.abs(my)) { dx = mx >= 0 ? 6 : -6; dy = 0 }
        else { dy = my >= 0 ? 6 : -6 }
      }
    }
    tabPanels(c, active).forEach(function (el) {
      if (tabShown(el)) playTab(el, dx, dy)
    })
  }
  function queueTab(c) {
    if (!c || tabQueue.indexOf(c) >= 0) return
    tabQueue.push(c)
    if (tabRaf) return
    tabRaf = requestAnimationFrame(function () {
      tabRaf = 0
      var list = tabQueue
      tabQueue = []
      list.forEach(flushTab)
    })
  }
  /* 捕获阶段先排队：页面点击处理（含 stopPropagation 的）跑完后再在同一帧量 tab 位置 */
  doc.addEventListener('click', function (e) {
    var t = e.target
    var c = t && t.closest ? t.closest(SEG) : null
    if (c) queueTab(c)
  }, true)
  doc.addEventListener('animationend', function (e) {
    var el = e.target
    if (!el || el.nodeType !== 1 || e.animationName !== 'mv-tab-in') return
    if (el.classList && el.classList.contains('mv-tab-in')) endTab(el)
  }, true)

  /* ------------------------------------------------------------ 3 浮层：触发角 + 入场 */
  function anchorFor(pop) {
    var scope = pop.closest('main, #mv-full, #stage') || doc
    var cands = qsa('[aria-expanded="true"]', scope).filter(function (el) {
      return el !== pop && !pop.contains(el) && !el.contains(pop)
    })
    if (!cands.length) cands = qsa('.v16-open', scope).filter(function (el) {
      return el !== pop && !pop.contains(el) && !el.contains(pop)
    })
    if (!cands.length) return null
    var pr = pop.getBoundingClientRect()
    var best = null, bestD = Infinity
    cands.forEach(function (el) {
      var r = el.getBoundingClientRect()
      var d = Math.abs((r.left + r.width / 2) - (pr.left + pr.width / 2)) +
        Math.abs((r.top + r.height / 2) - (pr.top + pr.height / 2))
      if (d < bestD) { bestD = d; best = el }
    })
    return best
  }

  function decoratePop(pop) {
    if (!pop || pop.getAttribute('data-mv-pop')) return
    pop.setAttribute('data-mv-pop', '1')
    var a = anchorFor(pop)
    if (!a) { pop.style.setProperty('--mv-pop-origin', 'top right'); return }
    var pr = pop.getBoundingClientRect(), ar = a.getBoundingClientRect()
    if (!pr.width || !ar.width) { pop.style.setProperty('--mv-pop-origin', 'top right'); return }
    var vert = pr.top >= ar.bottom - 1 ? 'top' : (pr.bottom <= ar.top + 1 ? 'bottom' : 'top')
    var horz = Math.abs(pr.left - ar.left) <= Math.abs(pr.right - ar.right) ? 'left' : 'right'
    pop.style.setProperty('--mv-pop-origin', vert + ' ' + horz)
  }

  /* ------------------------------------------------------------ 4 Toast / Note 入场 */
  function isToast(n) { return n.nodeType === 1 && n.matches && n.matches('.v16-toast') }
  function isNote(n) { return n.nodeType === 1 && n.matches && n.matches('.v16-note') }

  function enterToast(el) {
    if (el.classList.contains('is-on')) return
    el.classList.add('is-on')          /* 只补入场态；节点移除与计时仍归页面脚本 */
  }
  function enterNote(el) {
    if (!el.classList.contains('on')) return
    /* 已带 on 插入时浏览器没有「前一帧」可比，去掉再补一帧，过渡才会跑 */
    el.classList.remove('on')
    void el.offsetWidth
    requestAnimationFrame(function () { if (el.isConnected) el.classList.add('on') })
  }

  /* ------------------------------------------------------------ 5 展开擦出（.mv-reveal） */
  function reveal(el) {
    if (!el || reduce() || el.classList.contains('mv-reveal')) return
    el.classList.add('mv-reveal')
    window.setTimeout(function () { el.classList.remove('mv-reveal') }, ms(220) + 80)
  }
  /* 选中徽标：加类 → 播一次 → 移除；重复调用安全（已在播放中就直接跳过） */
  function pickTier(t) {
    if (!t || t.classList.contains('mv-picked')) return
    t.classList.add('mv-picked')
    window.setTimeout(function () { t.classList.remove('mv-picked') }, ms(140) + 80)
  }
  function revealedChild(host) {
    if (!host) return null
    if (host.matches('.pl-full, .pl-card, .cf-reason-panel')) {
      return host.classList.contains('v16-open') ? host : null
    }
    return null
  }

  /* ------------------------------------------------------------ 6 数字补间 */
  /* 设计说明 §4.4「数字 160–220ms 补间（从旧值到新值）」：把文本里的数字提出来，
     逐帧写到新值；不是淡入。首屏只登记不播；reduce 下直接写终值。 */
  var NUM = '.vc-prog-n, .vc-ring-n, .pr-pct, .er-sheet-cnt, .td-sess-n, .ag-val, .vc-kvt b, .vc-row-v b'
  var lastNum = new WeakMap()
  var NUM_RE = /\d+(?:\.\d+)?/g
  function numsOf(s) {
    var m = String(s).match(NUM_RE)
    return m ? m.map(Number) : null
  }
  function fmtLike(orig, v) {
    // 原值没有小数就取整，有小数保留一位，避免 8 → 8.0000001
    return orig.indexOf('.') >= 0 ? String(Math.round(v * 10) / 10) : String(Math.round(v))
  }
  function tickNum(el, fromText, toText) {
    if (!el || reduce()) return
    var from = numsOf(fromText), to = numsOf(toText)
    var fromRaw = String(fromText).match(NUM_RE) || []
    if (!from || !to || from.length !== to.length || from.length === 0) return
    if (from.every(function (v, i) { return v === to[i] })) return
    if (el.__mvTween) { cancelAnimationFrame(el.__mvTween); el.__mvTween = 0 }
    el.__mvTweening = true
    var t0 = performance.now()
    var dur = ms(220)
    function frame(now) {
      var k = Math.min(1, (now - t0) / dur)
      var e = 1 - Math.pow(1 - k, 3)                 // 与 --mv-ease-out 同族：起步快、收得稳
      var i = 0
      el.textContent = toText.replace(NUM_RE, function () {
        var idx = i++
        return fmtLike(fromRaw[idx], from[idx] + (to[idx] - from[idx]) * e)
      })
      if (k < 1) el.__mvTween = requestAnimationFrame(frame)
      else { el.textContent = toText; el.__mvTween = 0; el.__mvTweening = false }
    }
    el.__mvTween = requestAnimationFrame(frame)
  }
  function numCheck(el) {
    if (!el || el.nodeType !== 1 || !el.matches || !el.matches(NUM)) return
    if (el.__mvTweening) return                       // 补间自己写的帧不算「新值」
    var v = txt(el)
    var prev = lastNum.get(el)
    if (prev === v) return
    lastNum.set(el, v)
    if (prev !== undefined) tickNum(el, prev, v)      /* 首屏只是登记，不播 */
  }

  /* ------------------------------------------------------------ 7 统一观察器 */
  var rafSeg = 0
  function queueSegs() {
    if (rafSeg) return
    rafSeg = requestAnimationFrame(function () { rafSeg = 0; placeSegs() })
  }

  var mo = new MutationObserver(function (list) {
    var needSeg = false
    list.forEach(function (m) {
      if (m.type === 'attributes') {
        var t = m.target
        if (!t || t.nodeType !== 1) return
        var cls = t.classList
        var old = m.oldValue || ''
        /* 容器自身或其子项的变化（.on 切换、插入/删除子项）都要重新量 active */
        if (t.matches && t.matches(SEG)) needSeg = true
        if (t.closest && t.closest(SEG)) needSeg = true
        /* 脚本直接改类造成的激活项切换（不一定是点击）：补排一次内容过渡检查 */
        if (m.attributeName === 'class' && !cls.contains('mv-seg-ink')) {
          var sc = (t.matches && t.matches(SEG)) ? t : (t.closest ? t.closest(SEG) : null)
          if (sc) queueTab(sc)
        }
        /* 以下只在「由关到开」的那一次动手；写完的类名不会再次触发同类分支，避免自激 */
        var opened = m.attributeName === 'class' && cls.contains('v16-open') && old.indexOf('v16-open') < 0
        if (opened) {
          var host = revealedChild(t)
          if (host) reveal(host)
        }
        /* vocab 拼写区：is-collapsed 移除 = 展开，正文补一次擦出 */
        if (m.attributeName === 'class' && t.matches && t.matches('.vc-spell') &&
            /(^|\s)is-collapsed(\s|$)/.test(old) && !cls.contains('is-collapsed')) {
          reveal(t.querySelector(':scope > .vc-spell-body'))
        }
        /* 选中徽标：只在「变成选中」那一刻播一次，首屏与取消选中都不播 */
        if (m.attributeName === 'class' && t.matches && t.matches('.vc-tier') &&
            cls.contains('on') && !/(^|\s)on(\s|$)/.test(old)) {
          pickTier(t)
        }
        if (m.attributeName === 'open' && t.tagName === 'DETAILS' && t.open) {
          reveal(t.querySelector('.sr-rows'))
        }
        return
      }
      if (m.type === 'characterData') {
        numCheck(m.target.parentElement)
        return
      }
      /* textContent = '…' 会整节点替换，所以数字变化也走 childList 分支 */
      numCheck(m.target)
      Array.prototype.forEach.call(m.addedNodes, function (n) {
        if (n.nodeType !== 1) return
        if (n.matches('.v16-pop')) decoratePop(n)
        if (isToast(n)) enterToast(n)
        if (isNote(n)) enterNote(n)
        if (n.matches('.mv-has-ink') || n.matches(SEG)) needSeg = true
        if (n.matches(SEG)) initTab(n)
        qsa(SEG, n).forEach(function (x) { initTab(x); needSeg = true })
        qsa('.v16-pop', n).forEach(decoratePop)
        qsa('.v16-toast', n).forEach(enterToast)
        qsa('.v16-note', n).forEach(enterNote)
        qsa(NUM, n).forEach(function (el) { numCheck(el) })
      })
    })
    if (needSeg) queueSegs()
  })

  function observe(root) {
    if (!root) return
    mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ['class', 'open', 'aria-expanded'], attributeOldValue: true })
  }

  /* ------------------------------------------------------------ 8 初始化 / 切屏 */
  function scan(root) {
    qsa('.v16-pop', root).forEach(decoratePop)
    qsa('.v16-toast', root).forEach(enterToast)
    qsa(NUM, root).forEach(function (el) { lastNum.set(el, txt(el)) })
    qsa(SEG, root).forEach(initTab)
    placeSegs()
  }

  function init() {
    var stage = doc.getElementById('stage') || doc.body
    observe(stage)
    scan(stage)
    var t = 0
    window.addEventListener('resize', function () {
      window.clearTimeout(t)
      t = window.setTimeout(placeSegs, 120)
    })
    /* 分段容器自身被滚动（含隐藏滚动条的手势/程序滚动）时，墨块跟着选中项走 */
    doc.addEventListener('scroll', function (e) {
      var t = e.target
      if (!t || t.nodeType !== 1 || !t.matches) return
      if (t.matches(SEG) && t.classList.contains('mv-has-ink')) queueSegs()
    }, true)
  }

  window.addEventListener('mv:screen', function () {
    var stage = doc.getElementById('stage') || doc.body
    /* 旧页已卸载：清掉待办帧，按新页重来 */
    if (rafSeg) { cancelAnimationFrame(rafSeg); rafSeg = 0 }
    if (tabRaf) { cancelAnimationFrame(tabRaf); tabRaf = 0 }
    tabQueue = []
    placeSegs()
    scan(stage)
  })

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init)
  else init()


})()
