/* bootfail · 启动失败：真实重试 / 重新拉取 base；成功回首页，失败按真实结果重绘 */
(function () {
  'use strict'
  var V = window.V16Data
  if (!V) return
  var layer = V.currentLayer(window.__v16File)
  if (!layer || layer.dataset.v16Int === 'bootfail') return
  layer.dataset.v16Int = 'bootfail'

  var st = layer.querySelector('.mv-full-page, main.page') || layer

  var TRIES_KEY = 'v16.bootfail.tries'
  var busy = false

  function getTries() {
    try {
      var n = Number(sessionStorage.getItem(TRIES_KEY) || '0')
      return isFinite(n) && n > 0 ? Math.floor(n) : 0
    } catch (e) { return 0 }
  }
  function setTries(n) {
    try { sessionStorage.setItem(TRIES_KEY, String(n)) } catch (e) {}
  }
  function showLoading(on) {
    var loading = st.querySelector('.bf-loading')
    var fail = st.querySelector('.bf-fail')
    if (loading) loading.style.display = on ? '' : 'none'
    if (fail) fail.style.display = on ? 'none' : ''
  }
  function currentApi() {
    var ctx = V.screenCtx ? V.screenCtx() : null
    return (ctx && ctx.api) ? ctx.api : V.api
  }

  function forceBase() {
    return Promise.resolve(currentApi().base({ force: true })).then(function (base) { return !!base }, function () { return false })
  }

  st.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null
    if (!t) return
    var retry = t.closest('.bf-retry')
    var reload = t.closest('.bf-reload')
    if (retry) {
      e.preventDefault()
      if (busy) return
      if (layer.dataset.v16BootOk === '1') {
        V.go('home.html')
        return
      }
      busy = true
      retry.setAttribute('aria-busy', 'true')
      showLoading(true)
      setTries(getTries() + 1)
      forceBase().then(function (ok) {
        if (!st.isConnected) return
        if (ok) {
          setTries(0)
          V.go('home.html')
          return
        }
        busy = false
        retry.removeAttribute('aria-busy')
        showLoading(false)
        V.reload(window.__v16File)
      })
      return
    }
    if (reload) {
      e.preventDefault()
      if (busy) return
      busy = true
      showLoading(true)
      setTries(getTries() + 1)
      forceBase().then(function () {
        return V.reload(window.__v16File)
      }).then(function (r) {
        busy = false
        if (!st.isConnected) return
        if (r && r.status === 'skipped') showLoading(false)
      }, function (err) {
        busy = false
        if (st.isConnected) showLoading(false)
        console.warn('[v16] bootfail reload', err && err.message ? err.message : err)
      })
    }
  })

  layer.addEventListener('v16:dispose', function cleanup() {
    busy = false
    layer.removeEventListener('v16:dispose', cleanup)
  })
})()
