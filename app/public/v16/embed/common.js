/* ============================================================================
   衡文点墨 HARNESS · v16「松果工作台」· common.js
   只做五件事：注入顶栏 / 注入左侧栏 / 视口缩放居中 / 动手看 iframe 适配 / Ctrl K。
   没有任何「按文字猜页面」的逻辑——所有跳转都写在 HTML 的 <a href> 里。
   ============================================================================ */
(function () {
  'use strict'

  var FACE = document.body.getAttribute('data-face') || ''
  var host = document.getElementById('topbar')

  /* ------------------------------------------------------------------ 图标库
     24 栅格 · 1.75 描边 · 圆头圆角 · currentColor（附录 A 26 枚） */
  var ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.2V20h13V9.2"/><path d="M9.5 20v-5.5h5V20"/>',
    overview: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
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
    plus: '<path d="M12 5v14M5 12h14"/>',
    send: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7"/>',
    'arrow-left': '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    'arrow-right': '<path d="M5 12h14M13 6l6 6-6 6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    library: '<path d="M5 4h14v16H5z"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
    plan: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    stats: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>'
  }

  function icon(name, cls) {
    var p = ICONS[name] || ''
    return '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'
  }

  /* ------------------------------------------------------------------ 左栏入口（4 组 16 项，顺序同 screens.json nav） */
  var NAV = [
    ['开始', [
      ['home', 'home.html', '首页'],
      ['today', 'today.html', '今日']
    ]],
    ['学习', [
      ['classroom', 'classroom.html', '课堂'],
      ['courses', 'courses.html', '课程库'],
      ['schedule', 'schedule.html', '课表'],
      ['practice', 'practice.html', '练习'],
      ['vocab', 'vocab.html', '背单词']
    ]],
    ['资料', [
      ['notes', 'notesall.html', '笔记'],
      ['canvas', 'canvas.html', '画布'],
      ['shots', 'shots.html', '截图库'],
      ['writing', 'writing.html', '作文']
    ]],
    ['工作台', [
      ['exam', 'exam.html', '考场'],
      ['stats', 'stats.html', '统计'],
      ['skills', 'skills.html', '技能中心'],
      ['halo', 'haloflux.html', '光环'],
      ['settings', 'agent.html', '设置']
    ]]
  ]

  /* 顶栏面包屑：body 上的 data-crumb / data-leaf 显式给出，读不到时退回面名 */
  var FALLBACK_CRUMB = { classroom: '高等数学', practice: '练习', today: '今日' }
  var FALLBACK_LEAF = { classroom: '第 4 讲 · 定积分', practice: '第 3 题', today: '今日' }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  }

  /* ------------------------------------------------------------------ 顶栏 */
  function buildTopbar() {
    var crumb = document.body.getAttribute('data-crumb') || FALLBACK_CRUMB[FACE] || ''
    var leaf = document.body.getAttribute('data-leaf') || FALLBACK_LEAF[FACE] || ''
    return '' +
      '<header class="topbar">' +
        '<a class="tb-brand" href="home.html" aria-label="衡文点墨 · 首页"><span class="mark mark-24">墨</span></a>' +
        '<nav class="tb-crumb" aria-label="当前位置">' +
          '<a href="today.html">演示 · 专升本备考</a>' +
          (crumb ? '<i>/</i><span>' + esc(crumb) + '</span>' : '') +
          (leaf ? '<i>/</i><b>' + esc(leaf) + '</b>' : '') +
        '</nav>' +
        '<div class="tb-right">' +
          '<a class="tb-pill tb-ai" href="today.html">' + icon('spark', 'ico-16') + '<span>问点墨</span></a>' +
          '<a class="tb-pill tb-search" href="search.html">' + icon('search', 'ico-16') + '<span>搜索</span><kbd>Ctrl K</kbd></a>' +
          '<a class="tb-ava" href="agent.html" aria-label="设置">墨</a>' +
        '</div>' +
      '</header>'
  }

  if (FACE !== 'home' && host) {
    host.outerHTML = buildTopbar()
  }

  /* ------------------------------------------------------------------ 左侧栏 + 包壳 */
  function buildSide() {
    var groups = NAV.map(function (g) {
      var items = g[1].map(function (it) {
        var on = it[0] === FACE
        return '<a class="side-item' + (on ? ' on' : '') + '" href="' + it[1] + '"' + (on ? ' aria-current="page"' : '') + '>' +
          icon(it[0], 'side-ico') +
          '<span>' + it[2] + '</span>' +
        '</a>'
      }).join('')
      return '<div class="side-group"><div class="side-h">' + g[0] + '</div>' + items + '</div>'
    }).join('')

    return '' +
      '<aside class="side" aria-label="工作区导航">' +
        '<a class="side-brand" href="home.html">' +
          '<span class="mark mark-30">墨</span>' +
          '<span class="side-brand-tx"><b>衡文点墨</b><em>HARNESS</em></span>' +
        '</a>' +
        '<a class="side-ws" href="today.html">' +
          '<span class="side-ws-ava">演</span>' +
          '<span class="side-ws-name">演示 · 专升本备考</span>' +
          icon('arrow-right', 'ico-14 side-ws-arr') +
        '</a>' +
        '<a class="side-ai" href="today.html">' +
          icon('spark', 'ico-18') +
          '<span class="side-ai-name">问点墨</span>' +
          icon('arrow-right', 'ico-14 side-ai-arr') +
        '</a>' +
        '<nav class="side-nav" aria-label="主导航">' + groups + '</nav>' +
        '<div class="side-foot"><i class="dot"></i><span>本地优先</span></div>' +
      '</aside>'
  }

  if (FACE !== 'home' && host) {
    var stageEl = document.getElementById('stage')
    var main = stageEl ? stageEl.querySelector('main.page') : null
    var bar = stageEl ? stageEl.querySelector('header.topbar') : null
    if (stageEl && main) {
      var shell = document.createElement('div')
      shell.className = 'shell'
      var col = document.createElement('div')
      col.className = 'main-col'
      stageEl.appendChild(shell)
      shell.innerHTML = buildSide()
      shell.appendChild(col)
      if (bar) col.appendChild(bar)
      col.appendChild(main)
    }
  }

  /* ------------------------------------------------------------------ 视口缩放居中 */
  function fitStage() {
    var el = document.getElementById('stage')
    if (!el) return
    var s = Math.min(window.innerWidth / 1440, window.innerHeight / 900)
    el.style.transform = s === 1 ? '' : 'scale(' + s + ')'
  }
  window.addEventListener('resize', fitStage)
  fitStage()

  /* ------------------------------------------------------------------ 动手看 iframe 适配
     内部视口固定 900×740；按容器算缩放 k = min(W/900, H/740)，居中铺满并写 data-scale */
  function fitArtifacts() {
    var boxes = document.querySelectorAll('.artifact-fit')
    for (var i = 0; i < boxes.length; i++) {
      var box = boxes[i]
      var f = box.querySelector('iframe')
      if (!f) continue
      var W = box.clientWidth
      var H = box.clientHeight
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
  window.addEventListener('load', fitArtifacts)
  window.addEventListener('resize', fitArtifacts)
  fitArtifacts()

  /* ------------------------------------------------------------------ Ctrl / Cmd + K → 搜索 */
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault()
      location.href = 'search.html'
    }
  })
})()
