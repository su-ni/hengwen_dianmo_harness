/* ============================================================================
   衡文点墨 · v16 正式入口「墨引纸覆」运行时（全屏铺满 + hash 路由）
   常驻壳 + 唯一侧栏墨块 + 同级页面关联转场 + 共享元素接力。
   源自 designs/v16/motion-mvp/shell.js：去掉动效稿工具条与 1440×900 缩放，
   路由改为 #/<file>，屏片段与 proto 从 app/public/v16/motion/ 取。
   无依赖，只占 MotionDraft / __v16File。
   ============================================================================ */
(function () {
  'use strict'

  var HOME = 'home.html'
  /* 屏片段与 vendor/proto.js 的静态根：由当前页面地址推（/app/v16.html → /app/v16/motion/） */
  var ASSET = (function () {
    try { return new URL('v16/motion/', location.href).href } catch (e) { return 'v16/motion/' }
  })()
  var ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.2V20h13V9.2"/><path d="M9.5 20v-5.5h5V20"/>',
    today: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"/>',
    classroom: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>',
    courses: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20v5H6.5A2.5 2.5 0 0 1 4 18.5z"/>',
    schedule: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    practice: '<path d="M4 19.5 8.5 15 19 4.5a2 2 0 0 1 3 3L11.5 18 4 19.5z"/><path d="M14.6 6.4l3 3"/>',
    vocab: '<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M8 9.5h8M8 13.5h5"/>',
    notes: '<path d="M5 4h14v16H5z"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
    canvas: '<rect x="3" y="9" width="6" height="6" rx="1.5"/><rect x="15" y="4" width="6" height="6" rx="1.5"/><rect x="15" y="14" width="6" height="6" rx="1.5"/><path d="M9 12h3M12 12V7h3M12 12v5h3"/>',
    shots: '<rect x="3" y="6" width="18" height="14" rx="3"/><circle cx="12" cy="13" r="3.2"/><path d="M8.5 6l1.2-2h4.6l1.2 2"/>',
    writing: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h6M9 16h4"/>',
    exam: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="m9 13 2 2 4-4"/>',
    skills: '<path d="M13 2 5 13h6l-1 9 8-11h-6z"/>',
    halo: '<ellipse cx="12" cy="12" rx="9" ry="4.5"/><circle cx="12" cy="12" r="2.5"/>',
    settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/>',
    spark: '<path d="M12 2.5l2.1 6.4L20.5 11l-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.1z"/>',
    'arrow-right': '<path d="M5 12h14M13 6l6 6-6 6"/>'
  }

  var S = {
    file: null, pending: null, meta: null, layer: null, last: null,
    slow: false, reduce: false, userReduce: false, sideCollapsed: false,
    trans: false, token: 0, ivs: [], inkY: 0, inkCur: null, inkRaf: 0, sideRaf: 0, booted: false
  }
  var manifest, navIdx = {}, faceFile = {}, proto = '', cache = {}, cssList = [], timers = []

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  }

  function icon(name, cls) {
    return '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
      + ' stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
      + (ICONS[name] || '') + '</svg>'
  }

  /* ---------------------------------------------------------------- 取文本（缓存） */
  function get(url, optional) {
    if (cache[url]) return cache[url]
    var p = fetch(ASSET + url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' → HTTP ' + r.status)
      return r.text()
    })
    p = optional
      ? p.catch(function (e) { console.warn('[mv] 可选资源缺失：' + e.message); return '' })
      : p.catch(function (e) { delete cache[url]; throw e })
    cache[url] = p
    return p
  }

  /* ---------------------------------------------------------------- 壳：只建一次 */
  function sideHTML() {
    /* 两层同一份导航几何：
       .mv-nav-base 是真实可点层（深色字），被「墨块外」裁切；
       .mv-nav-lit 是 aria-hidden 的奶油字副本，被「墨块内」裁切。
       两层的裁切由 shell.js 每帧用同一组数字写，字色由像素位置决定，
       不存在「按项切色」那种半截字压在米纸上的中间态。 */
    function groupsHTML(withLinks) {
      return (manifest.nav || []).map(function (g) {
        var items = (g.items || []).map(function (it) {
          var glyph = icon(it.icon, 'side-ico') + '<span>' + esc(it.label) + '</span>'
          return withLinks
            ? '<a class="side-item" href="' + esc(it.file) + '">' + glyph + '</a>'
            : '<span class="mv-lit-item">' + glyph + '</span>'
        }).join('')
        return '<div class="side-group"><div class="side-h">' + esc(g.group) + '</div>' + items + '</div>'
      }).join('')
    }
    return '<button class="side-toggle" type="button" aria-label="收起侧栏" title="收起侧栏">'
      + '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg></button>'
      + '<a class="side-brand" href="home.html" aria-label="衡文点墨 · 首页">'
      + '<span class="mark mark-30">墨</span>'
      + '<span class="side-brand-tx"><b>衡文点墨</b><em>HARNESS</em></span></a>'
      + '<a class="side-ws" href="today.html"><span class="side-ws-ava">演</span>'
      + '<span class="side-ws-name">演示 · 专升本备考</span>' + icon('arrow-right', 'ico-14 side-ws-arr') + '</a>'
      + '<a class="side-ai" href="chat.html">' + icon('spark', 'ico-18')
      + '<span class="side-ai-name">问点墨</span>' + icon('arrow-right', 'ico-14 side-ai-arr') + '</a>'
      + '<nav class="side-nav" aria-label="主导航"><i class="mv-nav-ink" aria-hidden="true"></i>'
      + '<div class="mv-nav-base">' + groupsHTML(true) + '</div>'
      + '<div class="mv-nav-lit" aria-hidden="true">' + groupsHTML(false) + '</div>'
      + '</nav><div class="side-foot"><i class="dot"></i><span>本地优先</span></div>'
  }

  function barHTML() {
    return '<a class="tb-brand" href="home.html" aria-label="衡文点墨 · 首页"><span class="mark mark-24">墨</span></a>'
      + '<nav class="tb-crumb" aria-label="当前位置"><a href="today.html">演示 · 专升本备考</a>'
      + '<i hidden>/</i><span data-mv-crumb hidden></span>'
      + '<i hidden>/</i><b data-mv-leaf hidden></b></nav>'
      + '<div class="tb-right"><a class="tb-pill tb-ai" href="chat.html">' + icon('spark', 'ico-16')
      + '<span>问点墨</span></a><a class="tb-pill tb-search" href="search.html">' + icon('search', 'ico-16')
      + '<span>搜索</span><kbd>Ctrl K</kbd></a><a class="tb-ava" href="agent.html" aria-label="设置">墨</a></div>'
  }

  /* 工作区侧栏可折叠成图标栏（64px）：只动宽度，墨块/文字裁切由 syncLit + setActive 重新量 */
  function applySideCollapsed(on, silent) {
    S.sideCollapsed = !!on
    var side = document.getElementById('mv-side')
    var stage = document.getElementById('stage')
    if (side) {
      side.classList.toggle('mv-collapsed', S.sideCollapsed)
      var tg = side.querySelector('.side-toggle')
      if (tg) {
        var label = S.sideCollapsed ? '展开侧栏' : '收起侧栏'
        tg.setAttribute('aria-label', label)
        tg.setAttribute('title', label)
        tg.setAttribute('aria-pressed', S.sideCollapsed ? 'true' : 'false')
      }
    }
    if (stage) stage.style.setProperty('--mv-side-w', S.sideCollapsed ? '64px' : '224px')
    try { localStorage.setItem('v16_side_collapsed', S.sideCollapsed ? '1' : '0') } catch (e) { /* 忽略 */ }
    if (!silent && S.file && manifest) {
      setActive(S.file, true)
      fitArtifacts(S.layer || document)
      /* 折叠/展开的 240ms 宽度过渡期间，每帧重新量 active 项并重写墨块/奶油字裁切：
         只设起始值与 260ms 收尾会在整段过渡里让墨块悬在旧位置/旧宽度，看起来像脱开。 */
      if (S.sideRaf) { cancelAnimationFrame(S.sideRaf); S.sideRaf = 0 }
      var dur = S.reduce ? 0 : 300
      var t0 = 0
      function tick(now) {
        if (!S.file || !manifest) { S.sideRaf = 0; return }
        if (!t0) t0 = now
        if (!S.trans) setActive(S.file, true)
        if (now - t0 < dur) S.sideRaf = requestAnimationFrame(tick)
        else { S.sideRaf = 0; if (!S.trans) setActive(S.file, true) }
      }
      if (dur > 0) S.sideRaf = requestAnimationFrame(tick)
    }
  }

  function renderShell() {
    var side = document.getElementById('mv-side')
    var bar = document.getElementById('mv-topbar')
    if (side) {
      side.innerHTML = sideHTML()      // sideHTML 已含唯一 .mv-nav-ink
      var tg = side.querySelector('.side-toggle')
      if (tg) tg.addEventListener('click', function () { applySideCollapsed(!S.sideCollapsed) })
    }
    if (bar) bar.innerHTML = barHTML()
    applySideCollapsed(S.sideCollapsed, true)
  }

  /* 外层 .v16-root[data-screen] 供测试/外部脚本读当前屏 id */
  function setRootScreen(meta) {
    var root = document.querySelector('.v16-root')
    if (root && meta && meta.id) root.setAttribute('data-screen', meta.id)
  }

  /* 正式入口全屏铺满，不做 1440×900 缩放（--mv-fit 恒为 1，见 motion/shell.css） */

  /* 动手看 iframe：同 common.js，k = min(W/900, H/740)，居中缩放并写 data-scale */
  function fitArtifacts(root) {
    var boxes = (root || document).querySelectorAll('.artifact-fit')
    for (var i = 0; i < boxes.length; i++) {
      var box = boxes[i], f = box.querySelector('iframe')
      if (!f) continue
      var W = box.clientWidth, H = box.clientHeight
      if (!W || !H) continue
      var k = Math.min(W / 900, H / 740)
      f.style.position = 'absolute'
      f.style.width = '900px'
      f.style.height = '740px'
      f.style.left = ((W - 900 * k) / 2).toFixed(1) + 'px'
      f.style.top = ((H - 740 * k) / 2).toFixed(1) + 'px'
      f.style.transformOrigin = '0 0'
      f.style.transform = 'scale(' + k.toFixed(4) + ')'
      box.setAttribute('data-scale', k.toFixed(4))
    }
  }

  /* ---------------------------------------------------------------- 面包屑：只换中间级与末级 */
  function updateCrumb(meta, dir) {
    var nav = document.querySelector('#mv-topbar .tb-crumb')
    if (!nav) return
    var span = nav.querySelector('[data-mv-crumb]')
    var leaf = nav.querySelector('[data-mv-leaf]')
    var is = nav.querySelectorAll('i')
    var dy = dir === 'up' ? '-6px' : '6px'
    function swap(el, text) {
      if (!el) return
      if (!text) { el.hidden = true; el.textContent = ''; return }
      el.hidden = false
      if (el.textContent === text) return
      if (S.reduce) { el.textContent = text; return }
      el.style.setProperty('--mv-crumb-dy', dy)
      // 旧字只给 48ms 退场（与设计说明一致）；之前沿用 base 的 160ms，换字那一刻旧字还停在 ~0.6 透明度。
      el.style.transitionDuration = ms(48) + 'ms'
      el.classList.add('mv-crumb-swap')
      // 设计说明 3.3：旧字在前 30% 退完（48ms），新字在后 70%（112ms）进，合计 160ms。
      // 两段都随慢放乘 --mv-k；固定 70ms 在 0.25× 下会让旧字还停在 .94 时就跳成新字。
      timers.push(setTimeout(function () {
        el.style.transitionDuration = ms(112) + 'ms'
        el.textContent = text
        el.classList.remove('mv-crumb-swap')
      }, ms(48)))
      timers.push(setTimeout(function () { el.style.transitionDuration = '' }, ms(48 + 112 + 40)))
    }
    swap(span, meta.crumb || '')
    swap(leaf, meta.leaf || '')
    if (is[0]) is[0].hidden = !(meta.crumb || meta.leaf)
    if (is[1]) is[1].hidden = !meta.leaf
  }

  /* ---------------------------------------------------------------- 侧栏墨块 */
  function ink() { return document.querySelector('.mv-nav-ink') }

  function activeItem(file) {
    var m = manifest.screens[file]
    var target = m && m.face ? faceFile[m.face] : ''
    if (!target) return null
    var items = document.querySelectorAll('#mv-side .side-item')
    for (var i = 0; i < items.length; i++) {
      if ((items[i].getAttribute('href') || '').replace(/^.*\//, '') === target) return items[i]
    }
    return null
  }

  /* 与 --mv-ease-move 同一条曲线的求值器（墨块位移用） */
  function bezier(x1, y1, x2, y2) {
    function cx(t, a, b) { return 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t }
    function cy(t, a, b) { return 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t }
    return function (x) {
      if (x <= 0) return 0
      if (x >= 1) return 1
      var t = x
      for (var i = 0; i < 6; i++) {
        var dx = cx(t, x1, x2) - x
        var d = 3 * x1 * (1 - t) * (1 - t) + 6 * (x2 - x1) * t * (1 - t) + 3 * (1 - x2) * t * t
        if (Math.abs(d) < 1e-6) break
        t -= dx / d
        if (t < 0) t = 0
        if (t > 1) t = 1
      }
      return cy(t, y1, y2)
    }
  }
  var easeMove = bezier(0.16, 1, 0.3, 1)

  /* 墨块位移每帧由 JS 写：位置与 .mv-nav-lit 的裁切必须同一帧、同一组数字。 */
  function slideInk(fromY, toY, durMs, hgt, sy, w) {
    if (S.inkRaf) { cancelAnimationFrame(S.inkRaf); S.inkRaf = 0 }
    var el = ink()
    if (!el) return
    if (fromY === toY || durMs <= 0) {
      el.style.setProperty('--mv-ink-y', toY + 'px')
      S.inkCur = toY
      markInkUnder(toY, hgt, sy, w)
      return
    }
    var t0 = 0
    function step(now) {
      if (!t0) t0 = now
      var k = Math.min(1, (now - t0) / durMs)
      var y = fromY + (toY - fromY) * easeMove(k)
      el.style.setProperty('--mv-ink-y', y + 'px')
      S.inkCur = y
      markInkUnder(y, hgt, sy, w)
      if (k < 1) S.inkRaf = requestAnimationFrame(step)
      else {
        S.inkRaf = 0
        el.style.setProperty('--mv-ink-y', toY + 'px')
        S.inkCur = toY
        markInkUnder(toY, hgt, sy, w)
      }
    }
    S.inkRaf = requestAnimationFrame(step)
  }

  /* 把「墨块矩形」投影成两层裁切：
       底座（深字）   = 整块导航去掉墨块矩形（evenodd 挖洞）
       奶油层（浅字） = 只剩墨块矩形
     两层用同一组 t/b 数字，同一帧写入，字色当且仅当像素落在墨块里，
     任何一帧都不会出现 1.0–1.5 这种不可读组合，也不需要按项切类。 */
  function paintNav(inkTop, inkH, inkW) {
    var nav = document.querySelector('#mv-side .side-nav')
    var base = nav && nav.querySelector('.mv-nav-base')
    var lit = nav && nav.querySelector('.mv-nav-lit')
    if (!nav || !base || !lit) return
    var el = ink()
    var o = el ? parseFloat(el.style.getPropertyValue('--mv-ink-o') || getComputedStyle(el).opacity) : 0
    if (!(o > 0.5) || typeof inkTop !== 'number' || !(inkH > 0)) {
      base.style.clipPath = 'none'
      lit.style.clipPath = 'inset(0 0 100% 0)'
      return
    }
    var W = nav.clientWidth || 198
    var H = nav.clientHeight || 1
    var w = inkW > 0 ? inkW : W
    var t = Math.max(0, Math.min(H, inkTop))
    var b = Math.max(0, Math.min(H, inkTop + inkH))
    if (b - t < 0.5) {
      base.style.clipPath = 'none'
      lit.style.clipPath = 'inset(0 0 100% 0)'
      return
    }
    lit.style.clipPath = 'inset(' + t.toFixed(2) + 'px 0 ' + (H - b).toFixed(2) + 'px 0)'
    /* polygon() 不认 evenodd 关键字，填充按 nonzero 环绕数算：
       外框顺时针、内洞也顺时针（同向叠加两圈 → 环绕数为 0 → 挖空）。
       内层的右边界必须与外框一致（贴到 W），只用墨块宽度 w 会让
       墨块右侧那条竖带留在「挖空」之外，字被裁成两截。
       实测（.tmp_m2/wind.mjs）：两环同向 = 中心被挖空，反向 = 整块填满。 */
    var t2 = t.toFixed(2), b2 = b.toFixed(2)
    var W2 = (W + 2).toFixed(2)
    base.style.clipPath = 'polygon('
      + '-2px -2px, ' + W2 + 'px -2px, ' + W2 + 'px ' + (H + 2) + 'px, -2px ' + (H + 2) + 'px, '   // 外框
      + '-2px ' + t2 + 'px, ' + W2 + 'px ' + t2 + 'px, ' + W2 + 'px ' + b2 + 'px, -2px ' + b2 + 'px)' // 内洞（同向）
    // 奶油层裁到墨块的横向范围：宽度用实测项宽，避免墨块比项窄时露出底座
    lit.style.clipPath = 'inset(' + t2 + 'px 0 ' + (H - b).toFixed(2) + 'px 0)'
  }

  function markInkUnder(y, hgt, sy, w) {
    if (typeof y !== 'number' || typeof hgt !== 'number') { paintNav(0, 0, 0); return }
    var scale = typeof sy === 'number' && sy > 0 ? sy : 1
    var visH = hgt * scale
    paintNav(y + hgt / 2 - visH / 2, visH, w)
  }

  /* 奶油字副本逐项对齐真实 .side-item：直接量 offsetTop/offsetLeft/宽高写进
     绝对定位的 .mv-lit-item，矮窗下响应式改项高/组距/组标题高也不会错位。 */
  function syncLit() {
    var base = document.querySelectorAll('#mv-side .side-item')
    var lit = document.querySelectorAll('#mv-side .mv-lit-item')
    if (!base.length || base.length !== lit.length) return
    for (var i = 0; i < base.length; i++) {
      var b = base[i], l = lit[i]
      l.style.left = b.offsetLeft + 'px'
      l.style.top = b.offsetTop + 'px'
      l.style.width = b.offsetWidth + 'px'
      l.style.height = b.offsetHeight + 'px'
    }
  }

  /* 选中项切换：墨块的位移与「奶油色字挂在哪一项」由 slideInk 在同一 rAF 里一起写，
     所以任意一帧都不会出现浅字压米纸或深字压深墨。 */
  function setActive(file, instant) {
    syncLit()
    var all = document.querySelectorAll('#mv-side .side-item')
    for (var i = 0; i < all.length; i++) {
      all[i].classList.remove('on')
      all[i].removeAttribute('aria-current')
    }
    var lits = document.querySelectorAll('.mv-nav-lit .mv-lit-item')
    var litLinks = document.querySelectorAll('.mv-nav-lit .mv-lit-item')
    for (var j = 0; j < lits.length; j++) lits[j].classList.remove('on')
    var it = activeItem(file)
    var el = ink()
    if (!el) return
    if (!it) {
      el.style.setProperty('--mv-ink-o', '0')
      markInkUnder(0, 0, 0)
      return
    }
    it.classList.add('on')
    it.setAttribute('aria-current', 'page')
    // 奶油层同序号那一项也带 .on：两层字重一致，切色时不会出现粗细跳变
    var idx = Array.prototype.indexOf.call(document.querySelectorAll('#mv-side .side-item'), it)
    if (idx >= 0 && litLinks[idx]) litLinks[idx].classList.add('on')
    var y = it.offsetTop
    var dist = Math.abs(y - S.inkY)
    var sy = dist >= 100 ? Math.min(1 + 0.06 * dist / 300, 1.06) : 1
    var inkH = it.offsetHeight
    var inkW = it.offsetWidth
    el.style.setProperty('--mv-ink-w', inkW + 'px')
    // 折叠态项在 46px 导航内居中（offsetLeft=3），墨块横向也跟实测，否则左偏 3px
    el.style.setProperty('--mv-ink-x', (it.offsetLeft || 0) + 'px')
    // 高矮窗下各屏会改 .side-item 高度（25/26/27）；墨块跟着实测走，否则固定 32 会压到下一行
    el.style.setProperty('--mv-ink-h', inkH + 'px')
    el.style.setProperty('--mv-ink-o', '1')

    if (instant || S.reduce) {
      el.classList.add('mv-instant')
      el.style.setProperty('--mv-ink-sy', '1')
      void el.offsetWidth
      el.classList.remove('mv-instant')
      slideInk(y, y, 0, inkH, 1, inkW)
    } else {
      el.style.setProperty('--mv-ink-sy', String(sy))
      if (sy > 1) timers.push(setTimeout(function () {
        el.style.setProperty('--mv-ink-sy', '1')
      }, S.slow ? 352 : 88))
      // 位置与颜色都在这个 rAF 循环里写：同一帧、同一组数字
      var from = (typeof S.inkCur === 'number') ? S.inkCur : S.inkY
      slideInk(from, y, S.slow ? 220 * 4 : 220, inkH, sy, inkW)
    }
    S.inkY = y
  }

  /* ---------------------------------------------------------------- 方向与距离（设计说明 3.3 / 3.4） */
  function plan(oldFile, newFile) {
    var o = manifest.screens[oldFile] || {}
    var n = manifest.screens[newFile] || {}
    if (n.parent === oldFile) return { dir: 'down', dur: 260, shift: 24 }   // 进子屏：从下来
    if (o.parent === newFile) return { dir: 'up', dur: 200, shift: 16 }     // 回父屏：从上来
    var a = navIdx[oldFile], b = navIdx[newFile]
    if (a !== undefined && b !== undefined && a !== b) {
      var d = Math.abs(b - a)
      return {
        dir: b > a ? 'down' : 'up',
        dur: d >= 3 ? 320 : d === 2 ? 290 : 260,
        shift: d >= 3 ? 28 : d === 2 ? 22 : 16
      }
    }
    return { dir: 'up', dur: 200, shift: 12 }                              // 关系弱：最轻一档
  }

  /* ---------------------------------------------------------------- 屏样式：插在 shell.css 之前 */
  function addCss(css) {
    var st = document.createElement('style')
    st.setAttribute('data-mv-screen', '')
    st.textContent = css
    /* 屏样式必须排在 common 之后、fill/shell/micro/content 之前（与动效稿同一顺序）：
       由 V16Shell 注入的 fill 样式作锚点 */
    var anchor = document.querySelector('style[data-mv-app-css="fill"]')
    document.head.insertBefore(st, anchor || null)
    cssList.push(st)
    return st
  }

  /* 旧层还在屏上时必须保留它自己的屏样式：屏 css 只作用于无命名空间的裸选择器
     （如 .td-col / .cl-player），提前删掉会把正在定住的旧页打回无样式裸排。
     因此屏样式跟着自己那一层走：层被移除时才删（releaseCss）。 */
  function releaseCss(layer) {
    if (!layer || !layer.__mvCss) return
    var st = layer.__mvCss
    layer.__mvCss = null
    if (st.parentNode) st.parentNode.removeChild(st)
    var i = cssList.indexOf(st)
    if (i >= 0) cssList.splice(i, 1)
  }

  /* 兜底：清掉已脱离文档的层留下的样式（打断时可能漏删） */
  function pruneCss() {
    for (var i = cssList.length - 1; i >= 0; i--) {
      var st = cssList[i]
      var owner = st.__mvOwner
      if (!st.parentNode || (owner && !owner.isConnected)) {
        if (st.parentNode) st.parentNode.removeChild(st)
        cssList.splice(i, 1)
      }
    }
  }

  /* ---------------------------------------------------------------- 屏脚本：登记 interval，切屏清理 */
  function clearIntervals() {
    for (var i = 0; i < S.ivs.length; i++) {
      try { clearInterval(S.ivs[i]) } catch (e) { /* noop */ }
    }
    S.ivs = []
  }

  function run(code, name) {
    if (!code) return
    var real = window.setInterval
    window.setInterval = function () {
      var id = real.apply(window, arguments)
      S.ivs.push(Number(id))
      return id
    }
    try {
      var el = document.createElement('script')
      el.textContent = code + '\n//# sourceURL=mv-screen-' + name + '.js'
      document.body.appendChild(el)
      el.remove()
    } catch (e) {
      console.error('[mv] 屏脚本执行失败（' + name + '）：', e)
    } finally {
      window.setInterval = real
    }
  }

  /* 旧屏挂在 #stage 上的临时浮层（toast / note / 小结弹层）随切屏清掉：
     否则每进一次带 toast 的屏就多一枚 .v16-toast，重叠加塞、旧计时器还可能把节点重新点亮 */
  function clearScreenFloat() {
    var st = document.getElementById('stage')
    if (!st) return
    var kids = st.querySelectorAll(':scope > .v16-toast, :scope > .v16-note, :scope > .vc-modal, :scope > .cv-lightbox, :scope > .wr-modal')
    for (var i = 0; i < kids.length; i++) kids[i].remove()
  }

  /* 屏脚本的重复挂载守卫（data-v16-int / dataset.v16Xxx）挂在常驻 #stage 上，
     不清掉的话第二次进入同一屏脚本会直接 return，按钮全部失效 */
  function clearGuards() {
    var st = document.getElementById('stage')
    if (!st) return
    var names = []
    for (var i = 0; i < st.attributes.length; i++) {
      if (/^data-v16-/i.test(st.attributes[i].name)) names.push(st.attributes[i].name)
    }
    for (var k = 0; k < names.length; k++) st.removeAttribute(names[k])
  }

  /* ---------------------------------------------------------------- 资源：只取、建层，不执行脚本 */
  function load(meta) {
    var jobs = [
      get('screens/' + meta.id + '.html'),
      get('screens/' + meta.id + '.css', true),
      get('screens/' + meta.id + '.js', true)
    ]
    if (!proto) jobs.push(get('vendor/proto.js'))
    return Promise.all(jobs).then(function (r) {
      if (r[3]) proto = r[3]
      var layer = document.createElement('div')
      layer.className = 'mv-layer'
      layer.setAttribute('data-mv-file', meta.file)
      var host = document.createElement(meta.shell ? 'main' : 'div')
      host.className = meta.shell ? 'page' : 'mv-full-page'
      host.innerHTML = r[0]
      layer.appendChild(host)
      return { layer: layer, css: r[1] || '', js: r[2] || '' }
    })
  }

  /* ---------------------------------------------------------------- 纸面转场 */
  var EASE = 'cubic-bezier(.22,1,.36,1)'
  /* 首页 ↔ 工作区侧栏接力过渡（#stage.mv-swap-work / .mv-swap-home / .mv-swap-on）：
     过渡期间写在 #stage 上的临时类与实测变量，落定、打断、失败都要清干净。 */
  function clearSwap(stg) {
    stg = stg || document.getElementById('stage')
    if (!stg) return
    stg.classList.remove('mv-swap-work', 'mv-swap-home', 'mv-swap-on')
    stg.style.removeProperty('--mv-swap-side')
    stg.style.removeProperty('--mv-swap-bx')
    stg.style.removeProperty('--mv-swap-by')
  }

  /* 硬边必须与裁切同一曲线（shell.css 的 --mv-ease-move），否则中途两者会错开几十像素：
     边线飞在纸面前头，像两条无关的线。 */
  var EASE_MOVE = 'cubic-bezier(.16,1,.3,1)'
  /* 首页 ↔ 工作区互切：纸面 / 侧栏宽度 / 侧栏内容共用同一时长（克制的一档，260–420ms 内） */
  var SWAP_DUR = 320

  function ms(v) { return S.slow ? v * 4 : v }

  function killAnims() {
    for (var i = 0; i < timers.length; i++) clearTimeout(timers[i])
    timers = []
    var layers = document.querySelectorAll('.mv-layer')
    for (var j = 0; j < layers.length; j++) {
      layers[j].classList.remove('mv-anim', 'mv-entering', 'mv-from-down', 'mv-from-up')
      // 被打断的旧层要重新完整可见：清掉「让位」裁切，否则它会一直停在半截/全裁状态
      layers[j].classList.remove('mv-covered', 'mv-cover-on', 'mv-cover-down', 'mv-cover-up')
      // 共享元素接力被打断：清掉从目标卡片长出来的裁切与旧层淡出
      layers[j].classList.remove('mv-morph', 'mv-morph-on', 'mv-morph-out', 'mv-morph-out-on')
      layers[j].style.removeProperty('--mv-mt')
      layers[j].style.removeProperty('--mv-mr')
      layers[j].style.removeProperty('--mv-mb')
      layers[j].style.removeProperty('--mv-ml')
      layers[j].classList.add('mv-settled')          // 被打断的纸面立刻落定，不停在半截裁切
      var host = layers[j].firstElementChild
      if (host) host.style.transform = ''
    }
    var edges = document.querySelectorAll('.mv-edge')
    for (var e = 0; e < edges.length; e++) edges[e].remove()
    var ghosts = document.querySelectorAll('.mv-ghost')
    for (var g = 0; g < ghosts.length; g++) ghosts[g].remove()
    var rails = document.querySelectorAll('.mv-rail')
    for (var r = 0; r < rails.length; r++) rails[r].remove()
    document.documentElement.classList.remove('mv-railing')
    var stg = document.getElementById('stage')
    if (stg) {
      stg.classList.remove('mv-leave-shell', 'mv-enter-shell')
      clearSwap(stg)
    }
    restoreHidden()
    if (window.MotionContent) window.MotionContent.stopAll()
  }

  /* 纸面转场不再画那根横扫的墨线：新纸直接覆上，边界靠裁切与旧层让位对齐，
     没有线要收尾、也没有归位动作。 */

  /* 新纸：起始裁切 → 下一帧去掉，由 CSS 过渡到终态。
     旧层不铺底色的新纸要露出光斑点阵，所以旧层同步把「已被盖住」的一半收掉（.mv-covered）。 */
  function enter(layer, opt, instant, oldLayer) {
    var durMs = ms(opt.dur)
    if (S.reduce || instant) {
      layer.classList.add('mv-settled')
      return Promise.resolve()
    }
    layer.style.setProperty('--mv-page-dur', opt.dur + 'ms')
    layer.style.setProperty('--mv-shift', opt.shift + 'px')
    layer.classList.add('mv-entering', 'mv-anim', opt.dir === 'down' ? 'mv-from-down' : 'mv-from-up')

    // 旧层让位：与新纸裁切在同一次样式刷新里起步，边界才会严丝合缝。
    // 分两次 flush（先起始态、再终态）会让两层差出一帧，接缝处露一条重影带。
    var cover = null
    if (oldLayer && oldLayer !== layer) {
      cover = oldLayer
      cover.style.setProperty('--mv-page-dur', opt.dur + 'ms')
      cover.classList.add('mv-covered', opt.dir === 'down' ? 'mv-cover-down' : 'mv-cover-up')
    }

    // 两层起始态一起落定，然后同一次任务里切到终态：过渡同时开始
    void layer.offsetWidth
    layer.classList.remove('mv-from-down', 'mv-from-up')
    if (cover) cover.classList.add('mv-cover-on')
    return new Promise(function (res) {
      timers.push(setTimeout(function () {
        layer.classList.remove('mv-anim', 'mv-entering')
        layer.classList.add('mv-settled')
        if (cover) {
          // 落定前把旧层整块收起：不加裁切过渡，避免与新层同一帧收尾不一致
          cover.classList.add('mv-settled')
          cover.classList.remove('mv-covered', 'mv-cover-on', 'mv-cover-down', 'mv-cover-up')
        }
        res()
      }, durMs + 24))
    })
  }

  /* ---------------------------------------------------------------- 路由（hash：#/<file>，与正式入口约定一致） */
  function readFile() {
    var h = location.hash || ''
    if (!h || h === '#' || h === '#/') return HOME
    var raw = h.replace(/^#\/?/, '')
    try { raw = decodeURIComponent(raw) } catch (e) { /* 保留原文 */ }
    var f = raw.split('?')[0].toLowerCase()
    if (manifest && manifest.screens[f]) return f
    /* 页内锚点（如 canvas.html#gallery 未劫持时改地址）不是路由：留在当前屏 */
    if (!/\.html$/i.test(f)) return S.file || HOME
    return HOME
  }

  function normalize(file) {
    var f = String(file || '').split('#')[0].split('?')[0].replace(/^.*\//, '').toLowerCase()
    return manifest && manifest.screens[f] ? f : HOME
  }

  function pushUrl(file, replace) {
    var url = '#/' + file
    if (location.hash === url) return
    try {
      if (replace) history.replaceState({ mv: file }, '', url)
      else history.pushState({ mv: file }, '', url)
    } catch (e) {
      try { location.hash = '/' + file } catch (e2) { console.warn('[mv] hash 写入失败：', e2) }
    }
  }

  function status() {
    var el = document.querySelector('[data-mv-status]')
    if (!el) return
    var m = S.meta || {}
    var tags = []
    if (S.slow) tags.push('慢放 0.25×')
    if (S.reduce) tags.push('减少动效')
    el.textContent = (m.name || m.file || '加载中…') + (tags.length ? ' · ' + tags.join(' · ') : '')
  }

  /* ---------------------------------------------------------------- 页面间共享元素（接力）
     关系表：from 屏里点中的 src（默认取点击锚点最近的祖先；byLayer 时取整层第一处）
     在新屏里对应 dst。命中后不再整页上下盖，而是「源卡片 → 目标卡片」接力，
     新屏从目标卡片的位置长出来。 */
  var MORPH = [
    { from: 'today.html', to: 'classroom.html', src: ['.td-task-hi', '.td-ctx'], dst: '.cl-player' },
    { from: 'chat.html', to: 'classroom.html', src: ['.td-task-hi', '.td-ctx'], dst: '.cl-player' },
    { from: 'chat.html', to: 'vocab.html', src: ['.td-task'], dst: '.vc-card' },
    { from: 'chat.html', to: 'practice.html', src: ['.td-task'], dst: '.pr-set' },
    { from: 'chat.html', to: 'todayplan.html', src: ['.td-plan'], dst: '.tp-hero', byLayer: true },
    { from: 'chat.html', to: 'explain.html', src: ['.td-sugg a'], dst: '.ex-card' },
    { from: 'chat.html', to: 'notes.html', src: ['.td-sugg a'], dst: '.nd-board' },
    { from: 'chat.html', to: 'schedule.html', src: ['.td-sugg a'], dst: '.sc-kpis' },
    { from: 'today.html', to: 'courses.html', src: ['.st-kpi.candy-green'], dst: '.cs-grid' },
    { from: 'today.html', to: 'vocab.html', src: ['.st-kpi.candy-pink'], dst: '.vc-card' },
    { from: 'today.html', to: 'practice.html', src: ['.st-kpi.candy-yellow'], dst: '.pr-set' },
    { from: 'today.html', to: 'vocab.html', src: ['.td-task'], dst: '.vc-card' },
    { from: 'today.html', to: 'practice.html', src: ['.td-task'], dst: '.pr-set' },
    { from: 'today.html', to: 'todayplan.html', src: ['.td-plan'], dst: '.tp-hero', byLayer: true },
    { from: 'today.html', to: 'stats.html', src: ['.td-sugg a'], dst: '.st-kpis' },
    { from: 'today.html', to: 'explain.html', src: ['.td-sugg a'], dst: '.ex-card' },
    { from: 'today.html', to: 'notes.html', src: ['.td-sugg a'], dst: '.nd-board' },
    { from: 'today.html', to: 'schedule.html', src: ['.td-sugg a'], dst: '.sc-kpis' },
    { from: 'todayplan.html', to: 'classroom.html', src: ['.tp-row-hi', '.tp-hero'], dst: '.cl-player' },
    { from: 'todayplan.html', to: 'vocab.html', src: ['.tp-row', '.tp-kpi'], dst: '.vc-card' },
    { from: 'todayplan.html', to: 'practice.html', src: ['.tp-row', '.tp-kpi'], dst: '.pr-set' },
    { from: 'todayplan.html', to: 'stats.html', src: ['.tp-kpi'], dst: '.st-kpis' },
    { from: 'todayplan.html', to: 'courses.html', src: ['.tp-kpi'], dst: '.cs-grid' },
    { from: 'classroom.html', to: 'explain.html', src: ['.cl-quiz'], dst: '.ex-card' },
    { from: 'classroom.html', to: 'practice.html', src: ['.cl-quiz'], dst: '.pr-set' },
    { from: 'practice.html', to: 'explain.html', src: ['.pr-wrow'], dst: '.ex-card' },
    { from: 'stats.html', to: 'courses.html', src: ['.st-kpi.candy-green'], dst: '.cs-grid' },
    { from: 'stats.html', to: 'vocab.html', src: ['.st-kpi.candy-pink'], dst: '.vc-card' },
    { from: 'stats.html', to: 'practice.html', src: ['.st-kpi.candy-yellow'], dst: '.pr-set' },
    { from: 'courses.html', to: 'coursehome.html', src: ['.cs-card'], dst: '.ch-cover' },
    { from: 'notesall.html', to: 'classroom.html', src: ['.nt-note'], dst: '.cl-player' }
  ]

  function morphRule(from, to) {
    for (var i = 0; i < MORPH.length; i++) {
      if (MORPH[i].from === from && MORPH[i].to === to) return MORPH[i]
    }
    return null
  }

  /* ---------------------------------------------------------------- 侧栏分隔线接力
     首页 / AI 流程 / 考场答题这些无壳屏自带一条 280px 的左栏（分隔线在 x≈280），
     有壳屏的壳侧栏是 224px（分隔线在 x≈224）。两边直接硬切时，那条竖线会「跳」一下。
     这里在换页时把「旧侧栏」克隆成一块绝对定位的纸板，宽度从旧值滑到新值：
     右边那条 2px 墨线就是分隔线，跟着一起滑；纸面同步覆上内容列，
     落定后纸板撤掉，露出的正是新侧栏 —— 视觉上是同一条线带着侧栏一起挪过去。 */
  var RAIL_SHADOW = {
    'home.html': true,
    'airun.html': true,
    'aiintake.html': true,
    'aiask.html': true,
    'aiconfirm.html': true,
    'aiplan.html': true,
    'aioffline.html': true,
    'aistop.html': true
  }

  /* 壳侧栏实际宽度：展开 224 / 手动折叠 64 / 窄窗自动收成图标栏（≤900 也是 64）
     都由样式决定，不能再拿 S.sideCollapsed 猜 —— 否则窄窗自动收起时 slideRail 会按 224
     画线，线先变宽又缩回 64。壳被 #mv-full 盖住时 offsetWidth 为 0，退回 computedStyle.width。 */
  function sideWidthNow() {
    var side = document.getElementById('mv-side')
    if (side) {
      var w = side.getBoundingClientRect().width
      if (w > 0.5) return Math.round(w)
      try {
        var cw = parseFloat(getComputedStyle(side).width)
        if (cw > 0.5) return Math.round(cw)
      } catch (e) { /* 忽略 */ }
    }
    var narrow = false
    try { narrow = !!(window.matchMedia && window.matchMedia('(max-width: 900px)').matches) } catch (e2) { /* 忽略 */ }
    return (S.sideCollapsed || narrow) ? 64 : 224
  }

  /* 首页侧栏宽度（半屏收窄 232 / 窄轨 96 / 宽屏 280）：与 shell.css 的 --mv-home-side 同一真源 */
  function homeSideWidth() {
    var w = 0
    try { w = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mv-home-side')) } catch (e) { /* 忽略 */ }
    return w > 0 ? Math.round(w) : 280
  }

  function railWidth(file, shell) {
    if (shell) return sideWidthNow()
    if (file === HOME) return homeSideWidth()
    return RAIL_SHADOW[file] ? 280 : 0
  }

  /* 只动那条线，不克隆侧栏内容：
     换页前一条 2px 墨线从旧位置（实际侧栏宽）滑到新位置，纸面在它滑动时同步覆上；
     落定时线与真实侧栏边线重合，撤掉替身，视觉上就是同一条线跟着页面挪了一步。
     起止等宽（如折叠态 shell→shell 64=64）直接不画线，避免无意义的一条线跳出来。 */
  function slideRail(fromFile, toFile, fromShell, toShell, durMs) {
    if (S.reduce) return
    var a = railWidth(fromFile, fromShell)
    var b = railWidth(toFile, toShell)
    if (!a || !b || Math.abs(a - b) < 1) return
    var stage = document.getElementById('stage')
    if (!stage) return
    var rail = document.createElement('div')
    rail.className = 'mv-rail'
    /* 从「侧栏右缘」算起：有壳 224 / 无壳 280，线宽 2px 居中于该位置 */
    rail.style.left = (a - 2) + 'px'
    stage.appendChild(rail)
    try {
      rail.animate([
        { transform: 'translateX(0)' },
        { transform: 'translateX(' + (b - a) + 'px)' }
      ], { duration: durMs, easing: EASE_MOVE, fill: 'forwards' })
    } catch (e) { /* noop */ }
    document.documentElement.classList.add('mv-railing')
    timers.push(setTimeout(function () {
      rail.remove()
      document.documentElement.classList.remove('mv-railing')
    }, durMs + 40))
  }

  function morphSrc(rule, anchor, layer) {
    if (!rule || !layer) return null
    var sels = rule.src || []
    if (anchor && layer.contains(anchor)) {
      for (var i = 0; i < sels.length; i++) {
        var a = anchor.closest ? anchor.closest(sels[i]) : null
        if (a && layer.contains(a)) return a
      }
    }
    if (rule.byLayer) {
      for (var j = 0; j < sels.length; j++) {
        var b = layer.querySelector(sels[j])
        if (b) return b
      }
    }
    return null
  }

  /* 元素在 #stage 坐标系里的矩形（全屏铺满无缩放，直接取 CSS px） */
  function stageBox(el) {
    var stage = document.getElementById('stage')
    if (!stage || !el) return null
    var sr = stage.getBoundingClientRect()
    var r = el.getBoundingClientRect()
    if (!r.width || !r.height) return null
    return { x: r.left - sr.left, y: r.top - sr.top, w: r.width, h: r.height }
  }

  function layerBox(layer) {
    var stage = document.getElementById('stage')
    var sr = stage.getBoundingClientRect()
    var r = layer.getBoundingClientRect()
    return { x: r.left - sr.left, y: r.top - sr.top, w: r.width, h: r.height }
  }

  function hideEl(el) {
    if (!el) return
    el.style.visibility = 'hidden'
    el.setAttribute('data-mv-hidden', '')
  }

  function restoreHidden() {
    var list = document.querySelectorAll('[data-mv-hidden]')
    for (var i = 0; i < list.length; i++) {
      list[i].style.visibility = ''
      list[i].removeAttribute('data-mv-hidden')
    }
  }

  /* 一张会变形的「纸卡」：外框从源矩形飞到目标矩形，内部源快照淡出、目标快照淡入。
     不缩放文字，落点时与真实目标卡逐像素重合。 */
  function makeGhost(srcEl, src, dstEl, dst, durMs) {
    var stage = document.getElementById('stage')
    if (!stage) return null
    var csS = getComputedStyle(srcEl), csD = getComputedStyle(dstEl)
    var stageBg = getComputedStyle(stage).backgroundColor || 'rgb(247, 245, 240)'
    function solid(bg) {
      return (!bg || bg === 'transparent' || /rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)/.test(bg)) ? stageBg : bg
    }
    var bgS = solid(csS.backgroundColor), bgD = solid(csD.backgroundColor)
    var ghost = document.createElement('div')
    ghost.className = 'mv-ghost'
    ghost.style.left = src.x + 'px'
    ghost.style.top = src.y + 'px'
    ghost.style.width = src.w + 'px'
    ghost.style.height = src.h + 'px'
    /* 外框不带 border：带 border 会把幽灵的内容盒缩掉 4px（.nd-board 这类目标有 2px 墨线），
       落点时快照比真卡小一圈、位移 2px；边框由源/目标快照自己画。 */
    ghost.style.borderRadius = csS.borderRadius
    ghost.style.backgroundColor = bgS
    ghost.style.boxShadow = csS.boxShadow

    function clone(el, box, isSrc) {
      var c = el.cloneNode(true)
      if (c.id) c.removeAttribute('id')
      var ids = c.querySelectorAll('[id]')
      for (var i = 0; i < ids.length; i++) ids[i].removeAttribute('id')
      /* cloneNode 会把源/目标当前的 inline visibility:hidden 一起复制过来，
         快照就全透明了；这里把接力用的临时隐藏状态从快照里清掉 */
      c.style.visibility = ''
      c.removeAttribute('data-mv-hidden')
      var hids = c.querySelectorAll('[data-mv-hidden]')
      for (var h = 0; h < hids.length; h++) {
        hids[h].style.visibility = ''
        hids[h].removeAttribute('data-mv-hidden')
      }
      c.style.position = 'absolute'
      c.style.left = '0'
      c.style.top = '0'
      c.style.margin = '0'
      c.style.boxSizing = 'border-box'
      c.style.flex = 'none'
      c.style.pointerEvents = 'none'
      c.style.overflow = 'hidden'
      c.style.opacity = isSrc ? '1' : '0'
      if (isSrc) {
        /* 源快照保持原尺寸，不从源行/胶囊被拉成一张大空卡（之前的白板遮罩就是这么来的）；
           只把它快速淡出，由外框底色接住变形过程。 */
        c.style.setProperty('width', box.w + 'px', 'important')
        c.style.setProperty('height', box.h + 'px', 'important')
      } else {
        /* 目标快照保持最终卡片的宽高来排版，外框溢出裁切：不是每帧重排文字宽度/高度，
           大字（背单词）不会塌成小字，章节卡里的圆点也不会被压扁叠在一起；
           外框长到目标尺寸时 100% 与 min-* 重合，与真卡逐像素对齐。
           屏响应式里 .cl-player 之类带 !important 的 width/height:auto 也要压住。 */
        c.style.setProperty('width', '100%', 'important')
        c.style.setProperty('height', '100%', 'important')
        c.style.setProperty('min-width', box.w + 'px', 'important')
        c.style.setProperty('min-height', box.h + 'px', 'important')
      }
      return c
    }
    var a = clone(srcEl, src, true)
    var b = clone(dstEl, dst, false)
    /* 幽灵挂在 #stage 上，脱离了目标屏的祖先链；屏里写在祖先（如 .vc-grid）上的自定义属性
       （--vc-x 这类高窗缩放变量）不会继承过来，克隆卡里的 calc(72px + var(--vc-x)*.09) 会因
       变量缺失整条失效 → 字号/间距退回默认、卡片塌成一片空白底，飞过半程就像一块遮罩压在页面上
       再消失。这里把源/目标元素上算好的全部 --* 变量抄到幽灵外框，克隆快照与真卡同构。 */
    function copyVars(target, el) {
      if (!el) return
      var cs = getComputedStyle(el)
      for (var i = 0; i < cs.length; i++) {
        var p = cs[i]
        if (p.charAt(0) === '-' && p.charAt(1) === '-' && p.length > 2) {
          var v = cs.getPropertyValue(p)
          if (v && v.trim()) target.style.setProperty(p, v)
        }
      }
    }
    copyVars(ghost, srcEl)
    copyVars(ghost, dstEl)
    ghost.appendChild(a)
    ghost.appendChild(b)
    stage.appendChild(ghost)

    var noShadow = '0px 0px 0px 0px rgba(0, 0, 0, 0)'
    var full = [
      { left: src.x + 'px', top: src.y + 'px', width: src.w + 'px', height: src.h + 'px',
        borderRadius: csS.borderRadius, backgroundColor: bgS,
        boxShadow: csS.boxShadow === 'none' ? noShadow : csS.boxShadow },
      { left: dst.x + 'px', top: dst.y + 'px', width: dst.w + 'px', height: dst.h + 'px',
        borderRadius: csD.borderRadius, backgroundColor: bgD,
        boxShadow: csD.boxShadow === 'none' ? noShadow : csD.boxShadow }
    ]
    var rectOnly = [
      { left: src.x + 'px', top: src.y + 'px', width: src.w + 'px', height: src.h + 'px' },
      { left: dst.x + 'px', top: dst.y + 'px', width: dst.w + 'px', height: dst.h + 'px' }
    ]
    try {
      ghost.animate(full, { duration: durMs, easing: EASE_MOVE, fill: 'both' })
    } catch (err) {
      try { ghost.animate(rectOnly, { duration: durMs, easing: EASE_MOVE, fill: 'both' }) } catch (e2) { /* noop */ }
    }
    try {
      /* 外形用 EASE_MOVE（前 20% 时间就长到 ~76% 大小），内容交叉溶解必须跟着外形走：
         0.02→0.20 互补对切（源退多少、目标就进多少，叠加保持不透明）。
         末尾必须显式给 offset:1 的保持帧：WAAPI 缺 100% 关键帧会拿元素的基准
         opacity（源=1、目标=0）当终点，等于在最后 30% 又把源快照淡回来、把目标
         快照淡出去——落点前幽灵变成一张“源行/胶囊撑大的空卡”罩住页面，随后被删掉，
         就是肉眼看到的“动画结束形成遮挡再消失”。 */
      a.animate([
        { opacity: 1 }, { opacity: 1, offset: 0.02 }, { opacity: 0, offset: 0.20 }, { opacity: 0, offset: 1 }
      ], { duration: durMs, easing: 'linear', fill: 'both' })
      b.animate([
        { opacity: 0 }, { opacity: 0, offset: 0.02 }, { opacity: 1, offset: 0.20 }, { opacity: 1, offset: 1 }
      ], { duration: durMs, easing: 'linear', fill: 'both' })
    } catch (err2) { /* noop */ }
    return ghost
  }

  /* 共享元素转场：新屏裁切从目标卡片矩形向四周长满整页；旧层快速淡出；
     幽灵卡从源矩形飞到目标矩形，落点同一帧换成真实目标卡。 */
  function morphEnter(layer, oldLayer, srcEl, src, dstEl, dst) {
    /* 目标卡在飞行途中已经展示过完整内容；落点后不要再把它内部重播一遍（会像重载）。
       课程主页封面除外：横幅本身无入场，内部标题/统计需要在落点后接手。 */
    if (dstEl && layer.getAttribute('data-mv-file') !== 'coursehome.html') dstEl.setAttribute('data-mv-noanim', '')
    var base = 440
    var durMs = ms(base)
    var lb = layerBox(layer)
    var top = Math.max(0, dst.y - lb.y)
    var left = Math.max(0, dst.x - lb.x)
    var right = Math.max(0, lb.w - (left + dst.w))
    var bottom = Math.max(0, lb.h - (top + dst.h))
    layer.style.setProperty('--mv-page-dur', base + 'ms')
    layer.style.setProperty('--mv-mt', top.toFixed(2) + 'px')
    layer.style.setProperty('--mv-mr', right.toFixed(2) + 'px')
    layer.style.setProperty('--mv-mb', bottom.toFixed(2) + 'px')
    layer.style.setProperty('--mv-ml', left.toFixed(2) + 'px')
    layer.classList.add('mv-morph')
    if (oldLayer) oldLayer.classList.add('mv-morph-out')
    hideEl(srcEl)
    hideEl(dstEl)
    void layer.offsetWidth
    layer.classList.add('mv-morph-on')
    if (oldLayer) oldLayer.classList.add('mv-morph-out-on')
    makeGhost(srcEl, src, dstEl, dst, durMs)
    return new Promise(function (res) {
      timers.push(setTimeout(function () {
        restoreHidden()
        var ghosts = document.querySelectorAll('.mv-ghost')
        for (var i = 0; i < ghosts.length; i++) ghosts[i].remove()
        layer.classList.remove('mv-morph', 'mv-morph-on')
        layer.classList.add('mv-settled')
        if (oldLayer) oldLayer.classList.remove('mv-morph-out', 'mv-morph-out-on')
        res()
      }, durMs + 24))
    })
  }

  /* go(file, { instant, replace, plan, replay, anchor }) */
  function go(file, opts) {
    opts = opts || {}
    if (!manifest) return Promise.resolve()
    var target = normalize(file)
    // 转场中 S.file 还是落定值：此时「点回当前屏」必须照做（最新目标胜出），
    // 只跳过「已经去的是同一屏」和「静止时点当前屏」两种真 no-op
    if (!opts.replay) {
      if (S.trans ? target === S.pending : target === S.file) {
        // 静止时点当前屏：不转场，但顺手把奶油层对齐一次（窗口刚变过时可能还没跟上）
        if (!S.trans && target === S.file) syncLit()
        return Promise.resolve()
      }
    }

    var token = ++S.token
    var fromFile = S.file
    S.pending = target
    var meta = manifest.screens[target]
    var p = opts.plan || plan(fromFile, target)
    var oldLayer = S.layer
    var first = !S.booted
    var wasShell = S.meta ? S.meta.shell : true
    var wrap = document.getElementById('mv-page-wrap')
    var full = document.getElementById('mv-full')
    var stage = document.getElementById('stage')

    /* 首页 ↔ 工作区专属接力过渡：只有「首页→有壳」与「有壳→首页」挂 stage 类，
       壳 ↔ 壳 / 其他无壳屏互切一律不挂，原有壳零位移约束不受影响。
       swap-work = 首页去工作区；swap-home = 工作区回首页。 */
    var swapKind = ''
    if (!first && !opts.instant && !S.reduce) {
      if (fromFile === HOME && meta.shell) swapKind = 'work'
      else if (wasShell && target === HOME) swapKind = 'home'
    }
    if (swapKind) p = { dir: p.dir, dur: SWAP_DUR, shift: p.shift }

    /* 共享元素：只有从内容区入口点出去才接力；侧栏 / 键盘直达仍走纸面转场 */
    var rule = morphRule(fromFile, target)
    var mSrc = null, mSrcBox = null
    if (rule && oldLayer && !first && !opts.instant && !S.reduce) {
      mSrc = morphSrc(rule, opts.anchor || null, oldLayer)
      mSrcBox = mSrc ? stageBox(mSrc) : null
      if (!mSrcBox) mSrc = null
    }

    S.trans = true
    document.documentElement.classList.add('mv-transitioning')
    killAnims()
    clearGuards()
    clearScreenFloat()

    // 壳 ↔ 无壳：旧底先留在原处，新纸才有东西可覆
    if (!first) {
      if (wasShell && !meta.shell) {
        stage.classList.add('mv-full', 'mv-keep-shell', 'mv-leave-shell')
        if (swapKind === 'home') stage.classList.add('mv-swap-home')
      }
      if (!wasShell && meta.shell) {
        stage.classList.remove('mv-full')
        stage.classList.add('mv-keep-full', 'mv-raise-chrome', 'mv-enter-shell')
        if (swapKind === 'work') stage.classList.add('mv-swap-work')
      }
      if (swapKind) stage.style.setProperty('--mv-swap-side', sideWidthNow() + 'px')
      /* 有壳 224/64 ↔ 无壳 280 的左栏分隔线：替身线先滑到新位置，纸面同步覆上。
         首页 ↔ 工作区的 swap 过渡在层就绪后随侧栏宽度一起起走（见下方 then），这里不提前画。
         线先走（约占 55% 时长），纸面随后覆上：先看到分隔线挪位，再看到页面换。 */
      else slideRail(fromFile, target, wasShell, meta.shell, Math.round(ms(p.dur) * 0.55))
    }
    // 被打断时留下的孤层：只认 S.layer（样式随层一起释放，避免旧屏样式泄漏）
    var stale = document.querySelectorAll('.mv-layer')
    for (var si = 0; si < stale.length; si++) {
      if (stale[si] !== oldLayer) { releaseCss(stale[si]); stale[si].remove() }
    }

    return load(meta).then(function (res) {
      if (token !== S.token) { releaseCss(res.layer); res.layer.remove(); return }
      var layer = res.layer
      var fullMode = !meta.shell
      // 新层样式插在 shell.css 之前、旧层样式之后：同源顺序冲突时新屏胜出；
      // 旧层样式保留到它真正被移除为止（否则旧页在转场中变成无样式裸排）
      if (res.css) {
        layer.__mvCss = addCss(res.css)
        layer.__mvCss.__mvOwner = layer
      }
      window.__v16File = meta.file          // canvas / notes / shots / vocab 等按它判屏

      if (oldLayer) oldLayer.classList.add('mv-leaving')
      if (fullMode) full.appendChild(layer)
      else {
        wrap.appendChild(layer)
        if (!wasShell && !first) layer.classList.add('mv-over')
      }

      setActive(target, opts.instant || S.reduce || first)
      updateCrumb(meta, p.dir)
      setRootScreen(meta)
      status()
      S.layer = layer                        // 途中再点别的屏时，本轮新层就是下一轮的旧层

      /* 先让旧层离开 #stage，再跑新屏脚本：屏脚本都按 document.querySelector('.stage')
         找容器，旧层还在就会先命中旧页节点。旧层只是暂时摘下来（原父级、原位置不变），
         脚本跑完立刻插回；全部发生在同一个任务里，浏览器不会画出空档。 */
      var oldParent = oldLayer ? oldLayer.parentNode : null
      var oldNext = oldLayer ? oldLayer.nextSibling : null
      /* 旧层里带 iframe（讲题 / 首启）：摘下来再插回会让 iframe 整页重载一次，
         所以这类旧层不摘，就地留在 #stage 里（新层的脚本按各自前缀查询，不会打架） */
      var oldHasIframe = !!(oldLayer && oldLayer.querySelector('iframe'))
      var detached = false
      if (oldParent && !oldHasIframe) { oldParent.removeChild(oldLayer); detached = true }

      pushUrl(target, opts.replace || first)   // proto.js 按 location 判屏，必须先改地址
      clearIntervals()
      run(proto, 'proto')
      run(res.js, meta.id)
      dispatchEvent(new CustomEvent('mv:screen', { detail: meta }))
      document.title = '衡文点墨 HARNESS · ' + (meta.name || meta.file)
      status()
      fitArtifacts(layer)                      // 转场前适配 iframe，落定后不再二次重排
      /* 内容入场统一交给数据层：等真实数据落到 DOM 后再播一次（data/client.ts 里的 refresh）。
         壳层不再在转场开始时对设计稿占位内容 prepare/play，否则“占位内容播一次 + 数据到达后再播一次”
         会变成两次动画，看起来就是动画后又重排一次。转场本身的纸面动画照旧。 */

      if (detached) oldParent.insertBefore(oldLayer, oldNext && oldNext.parentNode === oldParent ? oldNext : null)

      /* 目标卡在脚本跑完、布局落定之后再量：共享元素接力要落到最终位置 */
      var morph = null
      if (mSrc && mSrcBox && rule) {
        var dstEl = layer.querySelector(rule.dst)
        var dstBox = dstEl ? stageBox(dstEl) : null
        if (dstBox) morph = { srcEl: mSrc, src: mSrcBox, dstEl: dstEl, dst: dstBox }
      }


      /* 首页 ↔ 工作区：层就绪后才起走侧栏接力（加载等待不吃过渡时长）。
         打断后旧层若已不是首页，退回普通跨壳转场（避免透明壳侧栏悬空）。 */
      if (swapKind === 'work' && !(oldLayer && oldLayer.querySelector('.hm-side'))) {
        swapKind = ''
        clearSwap(stage)
      }
      if (swapKind) {
        if (swapKind === 'work') {
          /* 壳侧栏品牌从旧首页品牌的位置起步（实测两者差 6px/2px 左右），再滑回自己的位 */
          var sSide = document.getElementById('mv-side')
          var sBrand = sSide && sSide.querySelector('.side-brand')
          var hBrand = oldLayer && oldLayer.querySelector('.hm-brand')
          if (sSide && sBrand && hBrand) {
            var hb = hBrand.getBoundingClientRect()
            var sb = sSide.getBoundingClientRect()
            stage.style.setProperty('--mv-swap-bx', (hb.left - sb.left - sBrand.offsetLeft).toFixed(1) + 'px')
            stage.style.setProperty('--mv-swap-by', (hb.top - sb.top - sBrand.offsetTop).toFixed(1) + 'px')
          }
        }
        void layer.offsetWidth                   // 起点态落定：首页侧栏起点宽 / 壳侧栏内容隐藏
        stage.classList.add('mv-swap-on')        // 宽度过渡 + 内容错峰动效一起起走
        slideRail(fromFile, target, wasShell, meta.shell, ms(p.dur))
      }

      var move = morph
        ? morphEnter(layer, oldLayer, morph.srcEl, morph.src, morph.dstEl, morph.dst)
        : enter(layer, p, opts.instant || first, oldLayer)

      return move.then(function () {
        if (token !== S.token) return
        if (fullMode) {
          stage.classList.add('mv-full')
          stage.classList.remove('mv-keep-shell', 'mv-keep-full', 'mv-raise-chrome', 'mv-leave-shell', 'mv-enter-shell')
          layer.classList.remove('mv-over')
        } else {
          stage.classList.remove('mv-full', 'mv-keep-shell', 'mv-keep-full', 'mv-raise-chrome', 'mv-leave-shell', 'mv-enter-shell')
          layer.classList.remove('mv-over')
        }
        clearSwap(stage)                         // 过渡类 / 内联变量全部清掉，终态与静态一致
        if (oldLayer && oldLayer.parentNode) {
          oldLayer.parentNode.removeChild(oldLayer)
          releaseCss(oldLayer)                 // 旧层离场后它的屏样式才可删
        }
        pruneCss()
        S.file = target
        S.pending = null
        S.meta = meta
        S.booted = true
        S.trans = false
        /* 落定后再按新屏对齐一次：转场期间的 resize 被跳过，且新屏布局（滚动条/字号）
           可能刚稳定，避免高亮停在上一项。 */
        setActive(target, true)
        if (first) document.documentElement.classList.remove('mv-boot')   // 首屏就位后再恢复侧栏过渡
        if (!first) S.last = { from: fromFile, to: target, dir: p.dir, dur: p.dur, shift: p.shift }
        document.documentElement.classList.remove('mv-transitioning')
        status()
      })
    }).catch(function (e) {
      S.trans = false
      document.documentElement.classList.remove('mv-transitioning')
      stage.classList.remove('mv-keep-shell', 'mv-keep-full', 'mv-raise-chrome', 'mv-leave-shell', 'mv-enter-shell')
      if (token === S.token) clearSwap(stage)
      if (first) document.documentElement.classList.remove('mv-boot')
      console.error('[mv] 挂载失败（' + target + '）：', e)
      var st = document.querySelector('[data-mv-status]')
      if (st) st.textContent = '加载失败：' + target
      throw e
    })
  }

  /* ---------------------------------------------------------------- 控制条与 API */
  function applySlow(on) {
    S.slow = !!on
    document.documentElement.classList.toggle('mv-slow', S.slow)
    var b = document.querySelector('#mv-deck [data-mv-slow]')
    if (b) b.setAttribute('aria-pressed', S.slow ? 'true' : 'false')
    status()
  }

  function applyReduce(on) {
    S.reduce = !!on
    document.documentElement.classList.toggle('mv-reduce', S.reduce)
    var b = document.querySelector('#mv-deck [data-mv-reduce]')
    if (b) b.setAttribute('aria-pressed', S.reduce ? 'true' : 'false')
    if (S.reduce && S.file) setActive(S.file, true)
    status()
  }

  function replay() {
    if (!manifest || !S.file) return Promise.resolve()
    var last = S.last
    var p = last
      ? { dir: last.dir, dur: last.dur, shift: last.shift }
      : { dir: 'up', dur: 220, shift: 16 }
    return go(S.file, { replay: true, replace: true, plan: p })
  }

  function state() {
    return {
      file: S.file,
      slow: S.slow,
      reduce: S.reduce,
      transitioning: S.trans,
      last: S.last ? { from: S.last.from, to: S.last.to, dir: S.last.dir } : null
    }
  }

  function bindDeck() {
    var slow = document.querySelector('#mv-deck [data-mv-slow]')
    var reduce = document.querySelector('#mv-deck [data-mv-reduce]')
    var rep = document.querySelector('#mv-deck [data-mv-replay]')
    if (slow) slow.addEventListener('click', function () { applySlow(!S.slow) })
    if (reduce) reduce.addEventListener('click', function () {
      S.userReduce = true
      applyReduce(!S.reduce)
    })
    if (rep) rep.addEventListener('click', function () {
      replay().catch(function () { /* go 内已提示 */ })
    })
  }

  /* ---------------------------------------------------------------- 链接代理与历史 */
  function linkFile(a) {
    var raw = a.getAttribute('href') || ''
    if (!raw || /^(#|https?:|mailto:|javascript:|tel:|data:|blob:)/i.test(raw)) return null
    if (a.target && a.target !== '_self') return null
    if (a.hasAttribute('download')) return null
    var clean = raw.split('#')[0].split('?')[0]
    if (!/\.html$/i.test(clean)) return null
    var f = clean.replace(/^.*\//, '').toLowerCase()
    return manifest && manifest.screens[f] ? f : null
  }

  function onClick(e) {
    if (e.defaultPrevented || !manifest) return          // 页面脚本已接管（如 agent 分区）
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null
    if (!a) return
    var f = linkFile(a)
    if (!f) return
    e.preventDefault()
    // e.detail === 0 是键盘激活（Enter / Space）：设计说明 3.2 要求键盘一律零毫秒即时
    go(f, { instant: e.detail === 0, anchor: a }).catch(function () { /* 已提示 */ })
  }

  function onPop() {
    if (!manifest) return
    var f = readFile()
    if (f === S.file || (S.trans && f === S.pending)) return
    go(f, { instant: true, replace: true }).catch(function () { /* 已提示 */ })
  }

  /* ---------------------------------------------------------------- 启动 */
  function start() {
    /* 启动期间关掉侧栏宽度/列宽过渡：折叠态从 localStorage 恢复时侧栏要一次就位，
       否则 224→64 的 240ms 过渡会让首屏 setActive 量到半途的项位/项宽，墨块 --mv-ink-x 偏到中间。 */
    document.documentElement.classList.add('mv-boot')
    try { S.sideCollapsed = localStorage.getItem('v16_side_collapsed') === '1' } catch (e) { /* 忽略 */ }
    bindDeck()

    var mq = matchMedia('(prefers-reduced-motion: reduce)')
    applyReduce(mq.matches)                              // 默认跟随系统，点按钮后可覆盖
    if (mq.addEventListener) {
      mq.addEventListener('change', function () { if (!S.userReduce) applyReduce(mq.matches) })
    }

    addEventListener('resize', function () {
      /* 转场中 S.file 还是旧屏；这时若窗口 resize（例如作文页滚动条出现改变视口宽），
         拿旧 S.file 重算会把刚点中的新项高亮打回旧项（实测点作文变回画布）。
         转场期间跳过，落定后 go() 的 move.then 会按新屏再对齐一次。 */
      if (S.trans) return
      // 矮窗规则会改 .side-item 高度：窗口一变就重写墨块高，否则会停在旧值上
      if (S.file) setActive(S.file, true)
      fitArtifacts(S.layer || document)
      // 媒体查询换档与布局落定可能晚一拍：下一帧再对一次，奶油层绝不留在旧档位上
      requestAnimationFrame(function () {
        if (!S.file || S.trans) return
        setActive(S.file, true)
      })
    })
    addEventListener('popstate', onPop)
    addEventListener('hashchange', onPop)
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault()
        if (manifest) go('search.html', { instant: true }).catch(function () { /* 已提示 */ })
      }
    })

    get('screens/manifest.json').then(function (txt) {
      manifest = JSON.parse(txt)
      var i = 0
      for (var g = 0; g < manifest.nav.length; g++) {
        var items = manifest.nav[g].items
        for (var k = 0; k < items.length; k++) {
          navIdx[items[k].file] = i++
          faceFile[items[k].icon] = items[k].file
        }
      }
      renderShell()
      go(readFile(), { instant: true, replace: true })   // 未知路由：纠正到 today，不新增历史
    }).catch(function (e) {
      console.error('[mv] manifest 读取失败：', e)
      document.documentElement.classList.remove('mv-boot')
      var st = document.querySelector('[data-mv-status]')
      if (st) st.textContent = 'manifest 读取失败'
    })
  }

  window.MotionDraft = {
    go: function (f) { return go(f) },
    replay: replay,
    state: state,
    setSlow: function (v) { applySlow(v) },
    setReduce: function (v) { S.userReduce = true; applyReduce(v) }
  }
  window.__v16File = ''

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
  else start()
})()
