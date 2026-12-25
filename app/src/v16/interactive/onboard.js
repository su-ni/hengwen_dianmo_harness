/* onboard · 首启引导：上一步 / 下一步切步骤；开始用 / 跳过 → POST /api/onboard 后进首页 */
(function () {
  'use strict'
  var V = window.V16Data
  if (!V) return
  var layer = V.currentLayer(window.__v16File)
  if (!layer) return
  var st = layer.querySelector('.mv-full-page, main.page') || layer
  if (st.getAttribute('data-v16-int') === 'onboard') return
  st.setAttribute('data-v16-int', 'onboard')

  function $$(s) { return Array.prototype.slice.call(st.querySelectorAll(s)) }
  var steps = $$('.ob-step')
  var dots = $$('.ob-dots i')
  var prev = st.querySelector('.ob-prev')
  var next = st.querySelector('.ob-next')
  var no = st.querySelector('.ob-stepno')
  var card = st.querySelector('.ob-card')
  if (!steps.length) return

  var step = 1
  function paint(scroll) {
    if (no) no.textContent = step + ' / 3'
    dots.forEach(function (d, i) { d.classList.toggle('on', i === step - 1) })
    steps.forEach(function (s, i) { s.classList.toggle('v16-on', i === step - 1) })
    if (prev) prev.disabled = step === 1
    if (scroll && card && steps[step - 1] && steps[step - 1].scrollIntoView) {
      try { steps[step - 1].scrollIntoView({ block: 'nearest' }) } catch (e) {}
    }
  }
  if (next) next.addEventListener('click', function () {
    step = step >= 3 ? 1 : step + 1
    paint(true)
  })
  if (prev) prev.addEventListener('click', function () {
    if (step <= 1) return
    step -= 1
    paint(true)
  })
  steps.forEach(function (s, i) {
    s.setAttribute('role', 'button')
    s.setAttribute('tabindex', '0')
    function jump(e) {
      if (e.target && e.target.closest && e.target.closest('a,button')) return
      step = i + 1
      paint(true)
    }
    s.addEventListener('click', jump)
    s.addEventListener('keydown', function (e) {
      if (e.target !== s) return
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jump(e) }
    })
  })

  /* ---------- 开始用 / 跳过：真实写后端 onboarded，失败也放行（不卡死引导） ---------- */
  var busy = false
  var links = $$('.ob-start, .ob-skip')
  function finish() {
    if (busy) return
    busy = true
    links.forEach(function (a) {
      a.setAttribute('aria-busy', 'true')
      a.classList.add('v16-busy')
    })
    var ctx = V.screenCtx ? V.screenCtx() : null
    if (ctx && ctx.signal && ctx.signal.aborted) { busy = false; return }
    var api = (ctx && ctx.api) ? ctx.api : V.api
    var opts = { timeoutMs: 8000 }
    if (ctx && ctx.signal) opts.signal = ctx.signal
    Promise.resolve(api.post('/api/onboard', { done: true }, opts)).then(function (res) {
      if (res && !res.ok && res.error && res.error.kind !== 'aborted') {
        console.warn('[v16] onboard', res.error.message || '记录引导状态失败')
        if (V.ui && V.ui.toast) V.ui.toast('引导状态没记上，先带你进首页')
      }
    }, function (err) {
      console.warn('[v16] onboard', err && err.message ? err.message : err)
    }).then(function () {
      busy = false
      if (!st.isConnected) return
      if (ctx && ctx.signal && ctx.signal.aborted) return
      V.invalidate('base')
      V.go('home.html')
    })
  }
  links.forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault()
      finish()
    })
  })

  layer.addEventListener('v16:dispose', function cleanup() {
    busy = false
    layer.removeEventListener('v16:dispose', cleanup)
  })
})()
