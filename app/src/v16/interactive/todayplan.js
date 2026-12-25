/* todayplan · 今日安排：编排行选中态 + 真实跳转（V16Data.go 带 lesson_id/group/part 参数） */
(function () {
  'use strict'
  var V = window.V16Data
  if (!V) return
  var file = window.__v16File
  var layer = V.currentLayer(file)
  if (!layer) return
  var host = layer.querySelector('.mv-full-page, main.page') || layer
  if (host.getAttribute('data-v16-int') === 'todayplan') return
  host.setAttribute('data-v16-int', 'todayplan')

  function toggleRow(row) {
    var on = row.classList.toggle('v16-on')
    row.setAttribute('aria-pressed', on ? 'true' : 'false')
  }

  layer.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null
    if (!t) return

    var attach = t.closest('[data-act="attach"]')
    if (attach && layer.contains(attach)) {
      e.preventDefault()
      if (V.ws && V.ws.ensureDialog) V.ws.ensureDialog('attach')
      return
    }

    var go = t.closest('[data-go-page]')
    if (go && layer.contains(go)) {
      e.preventDefault()
      var page = go.getAttribute('data-go-page') || ''
      if (!page) return
      var params = {}
      var lid = go.getAttribute('data-go-lesson')
      var grp = go.getAttribute('data-go-group')
      var part = go.getAttribute('data-go-part')
      var subj = go.getAttribute('data-go-subject')
      if (lid) params.lesson_id = lid
      if (grp) params.group = grp
      if (part) params.part = part
      if (subj) params.subject = subj
      V.go(page, params)
      return
    }

    var row = t.closest('.tp-row')
    if (row && layer.contains(row)) {
      if (t.closest('a,button')) return
      if (row.classList.contains('tp-row-empty')) return
      toggleRow(row)
    }
  })

  layer.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return
    var t = e.target
    if (!t || !t.classList || !t.classList.contains('tp-row')) return
    if (t.classList.contains('tp-row-empty')) return
    e.preventDefault()
    toggleRow(t)
  })

  layer.addEventListener('v16:dispose', function cleanup() {
    layer.removeEventListener('v16:dispose', cleanup)
  })
})()
