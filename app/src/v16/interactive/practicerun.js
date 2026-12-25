/* practicerun · 练习做题（已接真实后端）：逐题 grade_answer 判分落库、答错可 tag_error 打标、切题/跳题、讲题/问助手带真实题号与选项 */
(function () {
  'use strict'

  var V = window.V16Data
  if (!V) return
  var file = window.__v16File || 'practicerun.html'
  var layer = V.currentLayer(file)
  if (!layer || layer.dataset.v16Practicerun === '1') return
  layer.dataset.v16Practicerun = '1'

  function $(s, r) { return (r || layer).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || layer).querySelectorAll(s)) }
  function toast(msg) { try { V.ui.toast(msg) } catch (e) { /* noop */ } }
  function errText(err) { try { return V.ui.errorText(err) } catch (e) { return '操作没成功' } }
  function state() {
    try { return V.state(file) || layer.__v16State || null } catch (e) { return layer.__v16State || null }
  }
  function api() {
    try { var c = V.screenCtx(file); return c && c.api ? c.api : V.api } catch (e) { return V.api }
  }
  function signal() {
    try { var c = V.screenCtx(file); return c && c.signal ? c.signal : undefined } catch (e) { return undefined }
  }

  var ICON_CHECK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
  var ICON_X = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  var ICON_DASH = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/></svg>'
  var ICON_ARR = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'

  var cur = 0
  var picked = {}
  var results = {}
  var causes = {}
  var resultModal = null
  var matState = { src: '', text: '', showing: false }

  function closeResult() {
    if (!resultModal) return
    try { if (resultModal.parentNode) resultModal.parentNode.removeChild(resultModal) } catch (e) { /* noop */ }
    resultModal = null
  }

  function openResult() {
    var s = state()
    var items = itemsOf()
    if (!s || !items.length) { toast('还没有题目'); return }
    closeResult()
    var right = 0, wrong = 0, judged = 0, pending = 0, answered = 0
    var wrongRows = []
    for (var i = 0; i < items.length; i++) {
      var r = results[i]
      if (!r) continue
      answered += 1
      if (r.pending) { pending += 1; continue }
      if (r.ok === true) { right += 1; judged += 1 }
      else if (r.ok === false) {
        wrong += 1; judged += 1
        wrongRows.push({ idx: i, q: items[i], r: r })
      } else { pending += 1 }
    }
    var unanswered = Math.max(0, items.length - answered)
    var acc = judged > 0 ? Math.round((right / judged) * 100) : null

    var mask = document.createElement('div')
    mask.className = 'prr-res-mask'
    mask.setAttribute('role', 'dialog')
    mask.setAttribute('aria-modal', 'true')
    mask.setAttribute('aria-label', '本次练习结果')
    var card = document.createElement('div')
    card.className = 'prr-res'
    var head = document.createElement('div')
    head.className = 'prr-res-h'
    var title = document.createElement('b')
    title.className = 'prr-res-t'
    title.textContent = '本次练习完成'
    var x = document.createElement('button')
    x.type = 'button'
    x.className = 'prr-res-x'
    x.setAttribute('aria-label', '关闭结果')
    x.textContent = '×'
    x.addEventListener('click', closeResult)
    head.append(title, x)
    card.appendChild(head)

    var stats = document.createElement('div')
    stats.className = 'prr-res-stats'
    ;[
      { k: '总题数', v: items.length },
      { k: '已答', v: answered },
      { k: '答对', v: right },
      { k: '答错', v: wrong },
    ].forEach(function (st) {
      var cell = document.createElement('div')
      cell.className = 'prr-res-stat'
      var b = document.createElement('b'); b.textContent = String(st.v)
      var sp = document.createElement('span'); sp.textContent = st.k
      cell.append(b, sp)
      stats.appendChild(cell)
    })
    card.appendChild(stats)

    var note = document.createElement('p')
    note.className = 'prr-res-note'
    var parts = ['正确率 ' + (acc == null ? '—' : acc + '%')]
    if (unanswered) parts.push('未答 ' + unanswered + ' 题')
    if (pending) parts.push('待判/判分中 ' + pending + ' 题')
    if (s.title) parts.push(s.title)
    note.textContent = parts.join(' · ')
    card.appendChild(note)

    if (wrongRows.length) {
      var wbox = document.createElement('div')
      wbox.className = 'prr-res-wrong'
      wrongRows.slice(0, 5).forEach(function (it) {
        var row = document.createElement('div')
        row.className = 'prr-res-wrow'
        var no = document.createElement('b')
        no.textContent = '第 ' + (it.q.no != null ? it.q.no : it.idx + 1) + ' 题'
        var stem = document.createElement('span')
        stem.textContent = '答错 · ' + String(it.q.stem || '') + '（你选 ' + String(it.r.chosen || '—') + '，答案 ' + String(it.r.ans != null ? it.r.ans : '—') + '）'
        row.append(no, stem)
        wbox.appendChild(row)
      })
      if (wrongRows.length > 5) {
        var more = document.createElement('p')
        more.className = 'prr-res-note'
        more.textContent = '还有 ' + (wrongRows.length - 5) + ' 道错题，可回练习页错题卡查看。'
        wbox.appendChild(more)
      }
      card.appendChild(wbox)
    } else if (judged > 0) {
      var allOk = document.createElement('p')
      allOk.className = 'prr-res-note'
      allOk.textContent = '本次已判题目全部答对。'
      card.appendChild(allOk)
    }

    var acts = document.createElement('div')
    acts.className = 'prr-res-acts'
    var again = document.createElement('button')
    again.type = 'button'
    again.className = 'btn btn-sec'
    again.textContent = '再做一遍'
    again.addEventListener('click', function () {
      cur = 0; picked = {}; results = {}; causes = {}
      closeResult(); paint()
    })
    var back = document.createElement('button')
    back.type = 'button'
    back.className = 'btn btn-primary'
    back.textContent = '返回练习'
    back.addEventListener('click', function () {
      var p = {}
      if (s.subject) p.subject = s.subject
      if (s.source) p.source = s.source
      if (s.part) p.part = s.part
      if (V && V.go) V.go('practice.html', p)
      else window.location.href = 'practice.html'
    })
    var keep = document.createElement('button')
    keep.type = 'button'
    keep.className = 'btn btn-sec'
    keep.textContent = '继续检查'
    keep.addEventListener('click', closeResult)
    acts.append(keep, again, back)
    card.appendChild(acts)

    mask.appendChild(card)
    mask.addEventListener('click', function (e) { if (e.target === mask) closeResult() })
    document.body.appendChild(mask)
    resultModal = mask
  }

  function kindOf(opts) {
    return opts && typeof opts === 'object' && Object.keys(opts).length ? '单项选择' : '填空/解答'
  }

  function itemsOf() {
    var s = state()
    return s && Array.isArray(s.items) ? s.items : []
  }

  function setSuffix(btn, icon, label) {
    var s = document.createElement('span')
    s.className = 'prr-opt-s'
    s.innerHTML = icon
    s.appendChild(document.createTextNode(label))
    btn.appendChild(s)
  }

  function paint() {
    var s = state()
    if (!s) return
    var items = itemsOf()
    if (cur >= items.length) cur = Math.max(0, items.length - 1)
    var q = items[cur] || null
    var opts = q && q.opts && typeof q.opts === 'object' ? q.opts : {}
    var res = results[cur] || null
    var chosen = res ? res.chosen : picked[cur]

    var elTag = $('#prr-tag')
    var elSrc = $('#prr-src')
    var elStem = $('#prr-stem')
    var elCard = $('#prr-card')
    var elOpts = $('#prr-opts')
    var elVerdict = $('#prr-verdict')
    var elVico = $('#prr-vico')
    var elVtext = $('#prr-vtext')
    var elVsub = $('#prr-vsub')
    var elCauses = $('#prr-causes')
    var elProgress = $('#prr-progress')
    var elTrack = $('#prr-track')
    var elPrev = $('#prr-prev')
    var elNext = $('#prr-next')
    var causeBtns = $$('.prr-cause')
    var explainA = $('.prr-explain')
    var askA = $('.prr-ask')

    if (elProgress) elProgress.textContent = items.length ? '第 ' + (cur + 1) + ' / ' + items.length + ' 题' : '第 0 / 0 题'
    if (elTag) elTag.textContent = q ? '第 ' + q.no + ' 题 · ' + kindOf(opts) : '题目'
    if (elSrc) elSrc.textContent = s.sourceName || s.source || ''
    if (elStem) elStem.textContent = q ? (q.stem || '（题干为空）') : '还没有取到题目，回练习选一组'
    var elMat = $('#prr-material'), elMatBody = $('#prr-material-body'), elMatTrans = $('#prr-material-trans')
    var elMatTr = $('#prr-mat-tr'), elMatToggle = $('#prr-mat-toggle')
    var mt = q && q.material ? String(q.material) : ''
    if (elCard) elCard.classList.toggle('has-material', !!mt)
    if (elMat && elMatBody) {
      if (matState.src !== mt) {
        matState = { src: mt, text: '', showing: false }
        if (elMatTrans) { elMatTrans.replaceChildren(); elMatTrans.hidden = true }
        if (elMatTr) { elMatTr.disabled = false; elMatTr.textContent = '翻译' }
        if (elMatToggle) { elMatToggle.hidden = true; elMatToggle.textContent = '看译文' }
      }
      if (elMatBody.textContent !== mt) elMatBody.textContent = mt
      if (elMatBody) elMatBody.hidden = !!matState.showing
      if (elMatTrans) elMatTrans.hidden = !matState.showing
      elMat.hidden = !mt
    }
    if (elCard) elCard.setAttribute('aria-label', q ? '第 ' + q.no + ' 题 · ' + kindOf(opts) : '还没有题目')

    /* ---------- 选项 / 填空题 ---------- */
    if (elOpts) {
      var nodes = []
      if (!q) {
        var nb = document.createElement('button')
        nb.type = 'button'
        nb.className = 'prr-opt'
        nb.disabled = true
        nb.innerHTML = '<span class="prr-opt-k">—</span><span class="prr-opt-v">还没有题目</span>'
        nodes.push(nb)
      } else if (Object.keys(opts).length) {
        var keys = Object.keys(opts).sort()
        keys.forEach(function (k) {
          var b = document.createElement('button')
          b.type = 'button'
          b.className = 'prr-opt'
          b.setAttribute('data-k', k)
          var kEl = document.createElement('span')
          kEl.className = 'prr-opt-k'
          kEl.textContent = k
          var vEl = document.createElement('span')
          vEl.className = 'prr-opt-v'
          vEl.textContent = String(opts[k])
          b.appendChild(kEl)
          b.appendChild(vEl)
          var graded = !!(res && !res.pending)
          if (res && res.pending) {
            if (k === res.chosen) b.classList.add('is-pending')
          } else if (graded) {
            var ans = res.ans != null ? String(res.ans) : ''
            if (ans && k === ans) {
              b.classList.add('ok')
              if (k === res.chosen && res.ok === true) setSuffix(b, ICON_CHECK, '正确')
              else setSuffix(b, ICON_CHECK, '正确答案')
            } else if (k === res.chosen && res.ok === false) {
              b.classList.add('bad')
              setSuffix(b, ICON_X, '你选的')
            } else if (k === res.chosen && res.ok === true) {
              b.classList.add('ok')
              setSuffix(b, ICON_CHECK, '你选的')
            }
            b.disabled = true
          }
          nodes.push(b)
        })
      } else {
        var inp = document.createElement('input')
        inp.className = 'prr-input'
        inp.type = 'text'
        inp.id = 'prr-input'
        inp.setAttribute('placeholder', '这道题没有选项：填答案后回车 / 点提交')
        inp.setAttribute('aria-label', '填写答案')
        inp.value = (res ? String(res.chosen != null ? res.chosen : '') : (picked[cur] != null ? String(picked[cur]) : ''))
        if (res && !res.pending) inp.disabled = true
        nodes.push(inp)
        var sb = document.createElement('button')
        sb.type = 'button'
        sb.className = 'prr-opt prr-submit'
        sb.setAttribute('data-v16-submit', '1')
        sb.innerHTML = '<span class="prr-opt-k">提交</span><span class="prr-opt-v">你的答案</span>'
        if (res && !res.pending) sb.disabled = true
        nodes.push(sb)
      }
      elOpts.replaceChildren.apply(elOpts, nodes)
    }

    /* ---------- 判定条 ---------- */
    if (elVerdict) {
      elVerdict.className = 'prr-verdict'
      if (elVico) elVico.innerHTML = ICON_DASH
      if (!q) {
        if (elVtext) elVtext.textContent = '还没有题目'
        if (elVsub) elVsub.textContent = s.note || '回练习选一组'
      } else if (res && res.pending) {
        if (elVtext) elVtext.textContent = '判分中…'
        if (elVsub) elVsub.textContent = kindOf(opts)
      } else if (res) {
        if (res.ok === true) {
          elVerdict.classList.add('is-ok')
          if (elVico) elVico.innerHTML = ICON_CHECK
          if (elVtext) elVtext.textContent = '正确 · 答案 ' + (res.ans != null ? res.ans : '—')
          if (elVsub) elVsub.textContent = '你选 ' + res.chosen
        } else if (res.ok === false) {
          elVerdict.classList.add('is-bad')
          if (elVico) elVico.innerHTML = ICON_X
          if (elVtext) elVtext.textContent = '错误 · 答案 ' + (res.ans != null ? res.ans : '—')
          if (elVsub) elVsub.textContent = '你选 ' + res.chosen
        } else {
          if (elVtext) elVtext.textContent = '判不了 · 没写作答记录'
          if (elVsub) elVsub.textContent = res.note || res.say || '需要模型或人工判分'
        }
      } else {
        if (elVtext) elVtext.textContent = '未作答'
        if (elVsub) elVsub.textContent = kindOf(opts)
      }
    }

    /* ---------- 错因 chips ---------- */
    var wrong = !!(q && res && !res.pending && res.ok === false)
    if (elCauses) elCauses.hidden = !wrong
    for (var i = 0; i < causeBtns.length; i++) {
      var cb = causeBtns[i]
      var on = wrong && causes[cur] === cb.getAttribute('data-c')
      cb.classList.toggle('on', on)
      cb.setAttribute('aria-pressed', on ? 'true' : 'false')
      cb.disabled = !wrong
    }

    /* ---------- 进度条（每题一格，真实题数） ---------- */
    if (elTrack) {
      var n = Math.max(1, items.length)
      if (elTrack.children.length !== n) {
        elTrack.replaceChildren.apply(elTrack, Array.from({ length: n }, function () { return document.createElement('i') }))
      }
      var cells = elTrack.children
      for (var j = 0; j < cells.length; j++) {
        var rr = results[j]
        cells[j].className = j === cur ? 'cur' : (rr && !rr.pending ? 'done' : '')
      }
    }

    if (elPrev) elPrev.disabled = cur === 0
    if (elNext) {
      var isLast = cur >= items.length - 1
      elNext.disabled = !items.length
      var nextLabel = elNext.querySelector('span')
      if (nextLabel) nextLabel.textContent = isLast ? '查看结果' : '下一题'
      elNext.setAttribute('aria-label', isLast ? '查看本次练习结果' : '下一题')
    }

    /* 讲题 / 问助手 / 退出 链接带真实上下文 */
    if (explainA) {
      if (q && s.source) {
        explainA.href = 'explain.html'
        explainA.setAttribute('data-v16-go', 'explain.html')
        explainA.removeAttribute('data-v16-disabled')
        explainA.setAttribute('data-source', s.source)
        explainA.setAttribute('data-ref', String(q.no))
        if (chosen != null && chosen !== '') explainA.setAttribute('data-chosen', String(chosen))
        else explainA.removeAttribute('data-chosen')
        if (s.subject) explainA.setAttribute('data-subject', s.subject)
      } else {
        explainA.removeAttribute('data-v16-go')
        explainA.setAttribute('data-v16-disabled', '1')
      }
    }
    if (askA) {
      askA.href = 'askpractice.html'
      if (q && s.source) {
        askA.setAttribute('data-source', s.source)
        askA.setAttribute('data-qno', String(q.no))
        if (q.part != null) askA.setAttribute('data-part', String(q.part))
        if (s.subject) askA.setAttribute('data-subject', s.subject)
        if (chosen != null && chosen !== '') askA.setAttribute('data-chosen', String(chosen))
      }
    }
    var exitA = $('.prr-exit')
    if (exitA) {
      exitA.href = 'practice.html'
      exitA.setAttribute('data-v16-go', 'practice.html')
      if (s.subject) exitA.setAttribute('data-subject', s.subject)
    }
    void ICON_ARR
  }

  function grade(idx) {
    var s = state()
    if (!s) return
    var items = itemsOf()
    var q = items[idx]
    if (!q) return
    var res0 = results[idx]
    if (res0 && res0.pending) return
    if (res0) return
    var chosen = picked[idx]
    if (chosen == null || String(chosen).trim() === '') return
    var payload = { qno: q.no, chosen: String(chosen).trim(), kind: 'practice', source: s.source }
    if (q.part != null) payload.part = q.part
    results[idx] = { pending: true, chosen: String(chosen).trim() }
    paint()
    api().tool('grade_answer', payload, { write: true, signal: signal() }).then(function (res) {
      if (!res.ok) {
        if (res.error && res.error.kind === 'aborted') return
        delete results[idx]
        var d0 = res.data || {}
        toast(d0.error || d0.say || errText(res.error))
        paint()
        return
      }
      var d = res.data || {}
      results[idx] = {
        chosen: String(chosen).trim(),
        ok: d.ok === undefined ? null : d.ok,
        ans: d.ans,
        note: d.note,
        say: d.say,
        explain: d.explain,
      }
      paint()
      if (d.ok === true) toast('答对了 · 答案 ' + (d.ans != null ? d.ans : String(chosen)))
      else if (d.ok === false) toast('答错了 · 答案 ' + (d.ans != null ? d.ans : '—'))
      else toast(d.note || d.say || '这题判不了（不写作答记录）')
    })
  }

  function onSubmitInput() {
    var res0 = results[cur]
    if (res0) return
    var inp = $('#prr-input')
    if (!inp) return
    var val = String(inp.value || '').trim()
    if (!val) { toast('先填答案'); inp.focus(); return }
    picked[cur] = val
    grade(cur)
  }

  function onCause(btn) {
    var s = state()
    var items = itemsOf()
    var q = items[cur]
    var res = results[cur]
    if (!q || !res || res.pending || res.ok !== false) return
    if (btn.disabled) return
    if (btn.dataset.v16Busy === '1') return
    var tag = btn.getAttribute('data-c') || ''
    if (causes[cur] === tag) { toast('这道题已经标过「' + tag + '」'); return }
    var payload = { qno: q.no, tag: tag }
    if (q.part != null) payload.part = q.part
    if (s.source) payload.source = s.source
    btn.dataset.v16Busy = '1'
    api().tool('tag_error', payload, { write: true, signal: signal() }).then(function (r) {
      delete btn.dataset.v16Busy
      if (!r.ok) { if (r.error && r.error.kind === 'aborted') return; toast((r.data && r.data.error) || errText(r.error)); return }
      causes[cur] = tag
      paint()
      toast((r.data && r.data.say) || ('已标错因「' + tag + '」'))
    })
  }

  function askWithContext() {
    var s = state()
    var items = itemsOf()
    var q = items[cur] || null
    if (!s || !q) { toast('还没有题目可问'); return }
    var res = results[cur] || null
    var chosen = res ? res.chosen : picked[cur]
    var params = { source: s.source, qno: String(q.no) }
    if (q.part != null) params.part = String(q.part)
    if (s.subject) params.subject = s.subject
    if (chosen != null && chosen !== '') params.chosen = String(chosen)
    V.go('askpractice.html', params)
  }

  function setMatView(showTrans) {
    var body = $('#prr-material-body'), trans = $('#prr-material-trans'), tg = $('#prr-mat-toggle'), tr = $('#prr-mat-tr')
    var on = !!showTrans && !!matState.text
    matState.showing = on
    if (body) body.hidden = on
    if (trans) trans.hidden = !on
    if (tg) { tg.hidden = !matState.text; tg.textContent = on ? '看原文' : '看译文' }
    if (tr) tr.textContent = matState.text ? (on ? '重新翻译' : '翻译') : '翻译'
  }
  function translateMaterial() {
    var s = state()
    var items = itemsOf()
    var q = items[cur] || null
    var mt = q && q.material ? String(q.material) : ''
    if (!mt) { toast('这道题没有材料可翻译'); return }
    if (matState.text && matState.src === mt) { setMatView(!matState.showing); return }
    var tr = $('#prr-mat-tr')
    if (!V.ui || !V.ui.translate) { toast('翻译能力未加载'); return }
    if (tr) { tr.disabled = true; tr.textContent = '翻译中…' }
    Promise.resolve(V.ui.translate(mt)).then(function (res) {
      if (tr) tr.disabled = false
      if (!res || !res.ok || !res.translation) {
        if (tr) tr.textContent = '翻译'
        toast('翻译失败：' + ((res && res.error) || '请稍后再试'))
        return
      }
      matState = { src: mt, text: String(res.translation), showing: true }
      var trans = $('#prr-material-trans')
      if (trans) {
        if (V.ui.renderMd) V.ui.renderMd(trans, matState.text)
        else trans.textContent = matState.text
      }
      setMatView(true)
    }).catch(function (err) {
      if (tr) { tr.disabled = false; tr.textContent = '翻译' }
      toast('翻译失败：' + String((err && err.message) || err || '请稍后再试'))
    })
  }

  function onLayerClick(e) {
    var t = e.target
    if (!t || !t.closest) return
    if (t.closest('#prr-mat-tr')) { e.preventDefault(); translateMaterial(); return }
    if (t.closest('#prr-mat-toggle')) { e.preventDefault(); setMatView(!matState.showing); return }
    if (t.closest('#prr-prev')) {
      e.preventDefault()
      if (cur > 0) { cur -= 1; paint() }
      return
    }
    if (t.closest('#prr-next')) {
      e.preventDefault()
      var n = itemsOf().length
      if (!n) return
      if (cur < n - 1) { cur += 1; paint() }
      else openResult()
      return
    }
    var cell = t.closest('#prr-track i')
    if (cell) {
      var parent = cell.parentNode
      var idx = Array.prototype.indexOf.call(parent.children, cell)
      var len = itemsOf().length
      if (idx >= 0 && idx < len) { cur = idx; paint() }
      return
    }
    var cause = t.closest('.prr-cause')
    if (cause) {
      e.preventDefault()
      onCause(cause)
      return
    }
    var opt = t.closest('.prr-opt[data-k]')
    if (opt) {
      e.preventDefault()
      if (opt.disabled) return
      var k = opt.getAttribute('data-k')
      if (!k) return
      if (results[cur]) return
      picked[cur] = k
      grade(cur)
      return
    }
    var submit = t.closest('[data-v16-submit]')
    if (submit) {
      e.preventDefault()
      onSubmitInput()
      return
    }
    var askA = t.closest('.prr-ask')
    if (askA) {
      e.preventDefault()
      e.stopPropagation()
      askWithContext()
      return
    }
    var goA = t.closest('a[data-v16-go]')
    if (goA) {
      if (goA.getAttribute('data-v16-disabled') === '1') { e.preventDefault(); e.stopPropagation(); toast('还没有题目可讲'); return }
      var params = {}
      ;['subject', 'source', 'ref', 'chosen', 'lesson_id'].forEach(function (key) {
        var v = goA.getAttribute('data-' + key)
        if (v) params[key] = v
      })
      e.preventDefault()
      e.stopPropagation()
      V.go(goA.getAttribute('data-v16-go'), params)
    }
  }

  function onLayerKey(e) {
    if (e.key === 'Escape' && resultModal) { closeResult(); return }
    if (e.key !== 'Enter') return
    var t = e.target
    if (t && t.id === 'prr-input') { e.preventDefault(); onSubmitInput() }
  }

  function onData() {
    closeResult()
    cur = 0
    picked = {}
    results = {}
    causes = {}
    paint()
  }

  layer.addEventListener('click', onLayerClick)
  layer.addEventListener('keydown', onLayerKey)
  layer.addEventListener('v16:data', onData)

  function cleanup() {
    closeResult()
    layer.removeEventListener('click', onLayerClick)
    layer.removeEventListener('keydown', onLayerKey)
    layer.removeEventListener('v16:data', onData)
    layer.removeEventListener('v16:dispose', cleanup)
  }
  layer.addEventListener('v16:dispose', cleanup)
})()
