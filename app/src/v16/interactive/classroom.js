/* classroom · 课堂（已接真实后端）：真实视频播放/拖动/画质/截帧/看完/播放打点、目录 pick_lesson 切讲、当堂测判分 */
(function () {
  'use strict'

  var V = window.V16Data
  if (!V) return
  var file = window.__v16File || 'classroom.html'
  var layer = V.currentLayer(file)
  if (!layer || layer.dataset.v16Classroom === '1') return
  layer.dataset.v16Classroom = '1'

  function $(s, r) { return (r || layer).querySelector(s) }
  function $$(s, r) { return Array.prototype.slice.call((r || layer).querySelectorAll(s)) }
  function toast(msg) { try { V.ui.toast(msg) } catch (e) { /* noop */ } }
  function errText(err) { try { return V.ui.errorText(err) } catch (e) { return '操作没成功' } }
  function state() {
    try { return V.state(file) || layer.__v16State || null } catch (e) { return layer.__v16State || null }
  }
  function ctx() { try { return V.screenCtx(file) } catch (e) { return null } }
  function api() { var c = ctx(); return c && c.api ? c.api : V.api }
  function signal() { var c = ctx(); return c && c.signal ? c.signal : undefined }
  function durText(sec) { try { return V.ui.fmt.duration(sec) } catch (e) { return '—' } }

  var CTRL_PLAY = '<svg width="14" height="16" viewBox="0 0 14 16"><path d="M1.5 1v14l12-7z" fill="currentColor"/></svg>'
  var CTRL_PAUSE = '<svg width="14" height="16" viewBox="0 0 14 16"><rect x="2" y="1.5" width="3.6" height="13" rx="1" fill="currentColor"/><rect x="8.4" y="1.5" width="3.6" height="13" rx="1" fill="currentColor"/></svg>'
  var ICON_OK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>'
  var ICON_X = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'

  var player = {
    video: null,
    cleanup: [],
    pending: 0,
    lastT: 0,
    shotTimer: 0,
    playPending: false,
    playToken: 0,
    resumeAfterLoad: false,
  }

  function setLoading(on, text) {
    var frame = $('.cl-frame')
    if (!frame) return
    frame.classList.toggle('is-loading', !!on)
    var el = frame.querySelector('.cl-video-loading')
    if (!on) {
      if (el && el.parentNode) el.parentNode.removeChild(el)
      return
    }
    if (!el) {
      el = document.createElement('div')
      el.className = 'cl-video-msg cl-video-loading'
      el.setAttribute('role', 'status')
      frame.appendChild(el)
    }
    el.textContent = text || '正在加载视频…'
  }

  function clearPlayer() {
    player.cleanup.forEach(function (fn) { try { fn() } catch (e) { /* noop */ } })
    player.cleanup = []
    player.video = null
    player.pending = 0
    player.playPending = false
    player.playToken++
    player.resumeAfterLoad = false
    setLoading(false)
  }

  function curSec() {
    var v = player.video
    if (v && isFinite(v.currentTime) && v.currentTime > 0) return v.currentTime
    var s = state()
    return s && s.posSec ? Number(s.posSec) : 0
  }

  function paintTimes(t, dur) {
    var s = state()
    var D = dur && isFinite(dur) && dur > 0 ? dur : (s && s.lesson ? Number(s.lesson.dur || 0) : 0)
    var ct = $('.cl-time')
    if (ct) ct.textContent = durText(t) + ' / ' + (D > 0 ? durText(D) : '—')
    var pct = D > 0 ? Math.max(0, Math.min(100, (t / D) * 100)) : 0
    var prog = $('.cl-prog')
    if (prog) {
      var i = prog.querySelector('i'), b = prog.querySelector('b')
      if (i) i.style.width = pct.toFixed(1) + '%'
      if (b) b.style.left = pct.toFixed(1) + '%'
    }
    var box = $('.cl-ticks')
    if (box) {
      var cells = box.children, n = cells.length
      var cur = Math.max(0, Math.min(n - 1, Math.floor((pct / 100) * n)))
      for (var k = 0; k < n; k++) cells[k].className = k < cur ? 'on' : (k === cur ? 'cur' : '')
    }
  }

  function flushWatch(force) {
    var s = state()
    if (!s || !s.lesson) return
    var delta = Math.round(player.pending * 10) / 10
    if (!force && delta < 30) return
    player.pending = 0
    if (delta < 1) return
    var v = player.video
    var pos = v && isFinite(v.currentTime) ? Math.round(v.currentTime) : Math.round(Number(s.posSec || 0))
    var c = ctx()
    var a = c && c.api ? c.api : V.api
    try {
      a.tool('log_playback', { lesson_id: s.lesson.id, pos_sec: pos, seconds: delta }, { write: true, timeoutMs: 15000 }).catch(function () { /* noop */ })
    } catch (e) { /* noop */ }
  }

  /* 真正起播：跟踪挂起的 play()，吞掉「被 pause()/load() 打断」的 AbortError；
     被浏览器自动播放策略拦截时退回静音再试一次（仍是对真实 /stream 的播放）。 */
  function startPlay(v) {
    if (!v || player.playPending) return
    player.playPending = true
    var token = ++player.playToken
    setLoading(true)
    function fail(e, allowMute) {
      if (token !== player.playToken) return
      player.playPending = false
      setLoading(false)
      var name = e && e.name ? String(e.name) : ''
      var msg = e && e.message ? String(e.message) : '浏览器拒绝了播放'
      if (name === 'AbortError' || /interrupted/i.test(msg)) return
      if (allowMute && (name === 'NotAllowedError' || /not allowed|autoplay|user gesture/i.test(msg))) {
        try {
          v.muted = true
          player.playPending = true
          var t2 = ++player.playToken
          var p2 = v.play()
          if (p2 && p2.then) {
            p2.then(function () {
              if (t2 !== player.playToken) return
              player.playPending = false
              setLoading(false)
            }).catch(function (e2) {
              if (t2 !== player.playToken) return
              player.playPending = false
              setLoading(false)
              if (e2 && e2.name === 'AbortError') return
              toast('播放不了：' + (e2 && e2.message ? e2.message : '浏览器拒绝了播放'))
            })
          } else {
            player.playPending = false
            setLoading(false)
          }
          toast('浏览器要求静音播放，已切到静音')
          return
        } catch (e2) {
          toast('播放不了：' + (e2 && e2.message ? e2.message : '浏览器拒绝了播放'))
          return
        }
      }
      toast('播放不了：' + msg)
    }
    var pr
    try {
      pr = v.play()
    } catch (e) {
      fail(e, false)
      return
    }
    if (!pr || typeof pr.then !== 'function') {
      if (token === player.playToken) { player.playPending = false; setLoading(false) }
      return
    }
    pr.then(function () {
      if (token !== player.playToken) return
      player.playPending = false
      setLoading(false)
    }).catch(function (e) {
      fail(e, true)
    })
  }

  function togglePlay() {
    var s = state()
    if (!s || !s.lesson) { toast('还没有可学的讲次'); return }
    var v = player.video
    if (!v) { toast('这一讲没有可播的视频源'); return }
    if (v.error) { toast('这一讲没有可播的视频源'); return }
    /* 起播/拉流还没完成时忽略重复点击：这时 v.paused 已是 false，
       再调 pause() 会把挂起的 play() 打断成 AbortError（就是「播放不了：interrupted by pause」） */
    if (player.playPending) return
    if (v.paused) {
      startPlay(v)
    } else {
      v.pause()
    }
  }

  function seekFromEvent(e) {
    var v = player.video
    if (!v || !isFinite(v.duration) || v.duration <= 0) { toast('视频还没加载完，先点播放再拖动'); return }
    var box = $('.cl-prog')
    if (!box) return
    var r = box.getBoundingClientRect()
    if (!r.width) return
    var frac = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
    try { v.currentTime = frac * v.duration } catch (err) { /* noop */ }
  }

  function setPlayBtn(playing) {
    var frame = $('.cl-frame')
    if (frame) frame.classList.toggle('is-playing', playing)
    var pb = $('.cl-playbig')
    if (pb) {
      pb.classList.toggle('is-playing', playing)
      pb.setAttribute('aria-label', playing ? '暂停' : '播放')
      pb.setAttribute('aria-pressed', playing ? 'true' : 'false')
    }
    var cp = $('.cl-ctrl-play')
    if (cp) cp.innerHTML = playing ? CTRL_PAUSE : CTRL_PLAY
  }

  function wireVideo() {
    clearPlayer()
    var s = state()
    if (!s || !s.lesson) return
    var v = $('video.cl-video')
    if (!v) return
    player.video = v
    var frame = $('.cl-frame')
    player.playPending = false
    player.playToken++
    player.resumeAfterLoad = false
    setLoading(false)

    function on(ev, fn) {
      v.addEventListener(ev, fn)
      player.cleanup.push(function () { v.removeEventListener(ev, fn) })
    }

    on('loadedmetadata', function () {
      var start = Number(s.posSec || 0)
      if (start > 0 && isFinite(v.duration) && start < v.duration - 1) {
        try { v.currentTime = start } catch (e) { /* noop */ }
      }
      paintTimes(v.currentTime || 0, v.duration)
      player.lastT = v.currentTime || 0
      if (player.resumeAfterLoad) {
        player.resumeAfterLoad = false
        if (v.paused) startPlay(v)
      }
    })
    on('playing', function () {
      player.playPending = false
      setLoading(false)
      setPlayBtn(true)
      player.lastT = v.currentTime || 0
    })
    on('waiting', function () {
      if (!v.paused && !player.playPending) setLoading(true, '正在缓冲…')
    })
    on('timeupdate', function () {
      var cur = v.currentTime || 0
      if (!v.paused && !v.seeking) {
        var d = cur - player.lastT
        if (d > 0 && d < 5) player.pending += d
      }
      player.lastT = cur
      paintTimes(cur, v.duration)
      if (player.pending >= 30) flushWatch()
    })
    on('play', function () { setPlayBtn(true); player.lastT = v.currentTime || 0 })
    on('pause', function () {
      player.playPending = false
      player.playToken++
      setLoading(false)
      setPlayBtn(false)
      flushWatch()
    })
    on('ended', function () { setPlayBtn(false); flushWatch() })
    on('seeked', function () { player.lastT = v.currentTime || 0 })
    on('error', function () {
      player.playPending = false
      player.playToken++
      setLoading(false)
      setPlayBtn(false)
      if (frame) { frame.classList.remove('has-video', 'is-playing', 'is-loading'); frame.classList.add('no-video') }
      try { v.style.display = 'none' } catch (e) { /* noop */ }
      if (frame && !frame.querySelector('.cl-video-msg')) {
        var msg = document.createElement('div')
        msg.className = 'cl-video-msg'
        msg.textContent = '这一讲没有可播的视频源（/stream/ 加载失败：可能是 B 站登录态/网络问题；本机会自动尝试 480P 单文件，不会因缺少 ffmpeg 而播不了）'
        frame.appendChild(msg)
      }
      toast('视频加载失败：这一讲暂时播不了')
    })
    var onVideoClick = function () { togglePlay() }
    v.addEventListener('click', onVideoClick)
    player.cleanup.push(function () { v.removeEventListener('click', onVideoClick) })

    setPlayBtn(false)
    paintTimes(Number(s.posSec || 0), Number(s.lesson.dur || 0))
  }

  /* ---------- 播放画质：点一下循环下一档（真实写 play_quality） ---------- */
  function cycleQuality() {
    var s = state()
    var q = s && s.quality
    if (!q || !Array.isArray(q.options) || !q.options.length) { toast('读不到画质选项'); return }
    var opts = q.options
    var idx = 0
    for (var i = 0; i < opts.length; i++) { if (opts[i].qn === q.qn) idx = i }
    var next = opts[(idx + 1) % opts.length]
    var chip = $('.cl-q-chip')
    api().tool('play_quality', { qn: next.qn }, { write: true, signal: signal() }).then(function (res) {
      if (!res.ok) { if (res.error && res.error.kind === 'aborted') return; toast((res.data && res.data.error) || errText(res.error)); return }
      var d = res.data || {}
      if (s) s.quality = Object.assign({}, s.quality, { qn: next.qn, name: d.name || next.name })
      if (chip) chip.textContent = d.name || next.name
      toast(d.say || ('画质改成 ' + (d.name || next.name)))
      var v = player.video
      if (v && s && s.lesson) {
        var at = v.currentTime || 0
        var wasPlaying = !v.paused
        s.posSec = Math.round(at)
        /* 切源后由 loadedmetadata 接手续播，避免 load() 触发的 pause 与 play() 竞态 */
        player.resumeAfterLoad = wasPlaying
        player.playPending = false
        player.playToken++
        setLoading(false)
        v.src = '/stream/' + encodeURIComponent(s.lesson.id) + '?q=' + next.qn
        try { v.load() } catch (e) { /* noop */ }
      }
    })
  }

  /* ---------- 截这一帧：从 <video> 抓真实画面 → shot_frame ---------- */
  function takeShot(btn) {
    var s = state()
    if (!s || !s.lesson) { toast('还没有可学的讲次'); return }
    var v = player.video
    if (!v || !v.videoWidth || v.readyState < 2) { toast('视频还没出画面（先点播放），截不了帧'); return }
    if (btn && btn.dataset.v16Busy === '1') return
    if (btn) { btn.dataset.v16Busy = '1'; btn.disabled = true }
    try {
      var cv = document.createElement('canvas')
      cv.width = v.videoWidth
      cv.height = v.videoHeight
      cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height)
      var data = cv.toDataURL('image/png')
      var pos = Math.round((v.currentTime || 0) * 10) / 10
      var title = String(s.lesson.title || s.lesson.id || '') + ' ' + durText(pos)
      api().tool('shot_frame', {
        data: data, subject: s.subjectId, lesson_id: s.lesson.id, pos_sec: pos,
        title: title, w: cv.width, h: cv.height,
      }, { write: true, timeoutMs: 30000, signal: signal() }).then(function (res) {
        if (btn) { delete btn.dataset.v16Busy; btn.disabled = false }
        if (!res.ok) { if (res.error && res.error.kind === 'aborted') return; toast((res.data && res.data.error) || errText(res.error)); return }
        var d = res.data || {}
        toast(d.say || '已截帧')
        onShotSaved(d, pos)
      }).catch(function () {
        if (btn) { delete btn.dataset.v16Busy; btn.disabled = false }
        toast('截帧失败')
      })
    } catch (err) {
      if (btn) { delete btn.dataset.v16Busy; btn.disabled = false }
      toast('截帧失败：' + (err && err.message ? err.message : '画布抓帧出错'))
    }
  }

  function onShotSaved(d, pos) {
    var s = state()
    var frame = $('.cl-frame')
    if (frame) {
      frame.classList.add('is-shot')
      if (player.shotTimer) window.clearTimeout(player.shotTimer)
      player.shotTimer = window.setTimeout(function () { frame.classList.remove('is-shot') }, 600)
    }
    if (!s) return
    var shot = d.shot || {}
    var n = s.shots.length + 1
    s.shots.unshift({ url: shot.url || '', pos_sec: pos, title: shot.title || '', age: shot.age || '' })
    if (s.shots.length > 24) s.shots.length = 24
    var heads = $$('.cl-r-head')
    heads.forEach(function (h) {
      if ((h.textContent || '').indexOf('这一讲的截图') >= 0) {
        var tag = h.querySelector('.tag')
        if (tag) tag.textContent = n + ' 张'
      }
    })
    var links = $$('.cl-r-link')
    var allLink = null
    links.forEach(function (a) { if (/全部\s*\d+\s*张/.test(a.textContent || '')) allLink = a })
    if (allLink) {
      var sp = allLink.querySelector('span') || allLink
      sp.textContent = '全部 ' + n + ' 张'
    }
    var thumbs = $('.cl-thumbs')
    if (thumbs && shot.url) {
      var oldEmpty = thumbs.querySelector('.cl-thumb-empty')
      if (oldEmpty) oldEmpty.remove()
      var a = document.createElement('a')
      a.className = 'cl-thumb'
      a.href = 'shots.html'
      a.setAttribute('data-v16-go', 'shots.html')
      a.setAttribute('aria-label', '截图 ' + durText(pos))
      var img = document.createElement('img')
      img.src = String(shot.url)
      img.alt = String(shot.title || '截图')
      img.loading = 'lazy'
      a.appendChild(img)
      var tm = document.createElement('span')
      tm.className = 'cl-thumb-time'
      tm.textContent = durText(pos)
      a.appendChild(tm)
      thumbs.insertBefore(a, thumbs.firstChild)
      while (thumbs.children.length > 4) thumbs.removeChild(thumbs.lastChild)
      if (thumbs.classList.contains('v16-scroll')) { /* noop */ }
    }
  }

  /* ---------- 标记看完：finish_lesson（真实写本机事件库） ---------- */
  function finishLesson(btn) {
    var s = state()
    if (!s || !s.lesson || !btn) { toast('还没有可学的讲次'); return }
    if (btn.dataset.v16Busy === '1') return
    btn.dataset.v16Busy = '1'
    api().tool('finish_lesson', {
      lesson_id: s.lesson.id, subject: s.subjectId, pos_sec: Math.round(curSec()),
    }, { write: true, signal: signal() }).then(function (res) {
      delete btn.dataset.v16Busy
      if (!res.ok) { if (res.error && res.error.kind === 'aborted') return; toast((res.data && res.data.error) || errText(res.error)); return }
      var d = res.data || {}
      btn.classList.add('on')
      btn.setAttribute('aria-pressed', 'true')
      var wasDone = !!s.done
      s.done = true
      if (!wasDone) s.lessonsDone = Number(s.lessonsDone || 0) + 1
      var tag = $('.cl-r-head .cl-r-title .tag')
      if (tag) tag.textContent = '已学 ' + s.lessonsDone + '/' + Number(s.lessonsTotal || 0)
      var l = (s.lessons || []).filter(function (x) { return x.id === s.lesson.id })[0]
      if (l) l.done = true
      toast(d.say || ('「' + String(s.lesson.title || '') + '」标成学完了'))
    })
  }

  /* ---------- 当堂测：点选项 → grade_answer（真实判分落库） ---------- */
  function paintGraded(chosen, d) {
    var opts = $$('.cl-opts .cl-opt[data-k]')
    var ans = d && d.ans != null ? String(d.ans) : ''
    opts.forEach(function (o) {
      var k = o.getAttribute('data-k')
      var old = o.querySelector('.cl-opt-v')
      if (old && old.parentNode) old.parentNode.removeChild(old)
      o.classList.toggle('sel', k === chosen)
      o.setAttribute('aria-pressed', k === chosen ? 'true' : 'false')
      if (ans && k === ans) {
        var v = document.createElement('span')
        v.className = 'cl-opt-v ok'
        v.innerHTML = ICON_OK
        v.appendChild(document.createTextNode(k === chosen ? '正确答案 · 你选的' : '正确答案'))
        o.appendChild(v)
      } else if (k === chosen && d && d.ok === false) {
        var b = document.createElement('span')
        b.className = 'cl-opt-v bad'
        b.innerHTML = ICON_X
        b.appendChild(document.createTextNode('你选的'))
        o.appendChild(b)
      }
    })
  }

  /* 把当堂测卡切到指定题（作答后进入下一题用）：真实状态来自 s.quiz.questions，不重载视频/页面 */
  function renderQuizQuestion(q) {
    var s = state()
    var quiz = s && s.quiz
    var box = $('.cl-quiz')
    if (!q || !quiz || !box) return
    var qs = Array.isArray(quiz.questions) ? quiz.questions : []
    var total = quiz.total != null ? Number(quiz.total) : qs.length
    var qsDone = quiz.done != null ? Number(quiz.done) : qs.filter(function (x) { return x && x.done }).length
    var kps = s.content && Array.isArray(s.content.points)
      ? s.content.points.map(function (x) { return String(x || '').trim() }).filter(Boolean)
      : []
    box.classList.remove('is-empty')
    var tag = $('.cl-q-tag'); if (tag) tag.textContent = '第 ' + q.no + ' 题'
    var formula = $('.cl-q-formula'); if (formula) formula.textContent = String(q.stem || '')
    var meta = $('.cl-q-meta')
    if (meta) meta.textContent = '本讲练习 ' + total + ' 题 · 已做 ' + qsDone + ' 题' +
      (kps.length ? ' · 知识点：' + kps.slice(0, 4).join(' / ') : '')
    box.setAttribute('data-v16-qno', String(q.no))
    if (quiz.source) box.setAttribute('data-v16-qsource', String(quiz.source))
    else box.removeAttribute('data-v16-qsource')
    if (q.part) box.setAttribute('data-v16-qpart', String(q.part))
    else box.removeAttribute('data-v16-qpart')
    var optsBox = $('.cl-opts')
    if (optsBox) {
      var nodes = []
      var opts = q.opts && typeof q.opts === 'object' ? q.opts : null
      if (opts && Object.keys(opts).length) {
        Object.keys(opts).sort().forEach(function (k) {
          var o = document.createElement('div')
          o.className = 'cl-opt'
          o.setAttribute('data-k', k)
          o.setAttribute('role', 'button')
          o.setAttribute('tabindex', '0')
          o.setAttribute('aria-pressed', 'false')
          var ks = document.createElement('span')
          ks.className = 'cl-opt-k'
          ks.textContent = k + ' ' + String(opts[k])
          ks.title = String(opts[k])
          o.appendChild(ks)
          nodes.push(o)
        })
      } else {
        var eo = document.createElement('div')
        eo.className = 'cl-opt cl-opt-empty'
        var ek = document.createElement('span')
        ek.className = 'cl-opt-k'
        ek.textContent = q ? '这道题不是选择题 · 到练习页作答' : '暂无题目'
        eo.appendChild(ek)
        nodes.push(eo)
      }
      optsBox.replaceChildren.apply(optsBox, nodes)
    }
    var acts = $$('.cl-q-actions a')
    if (acts[0]) {
      acts[0].style.display = ''
      if (quiz.source) {
        acts[0].setAttribute('data-source', String(quiz.source))
        acts[0].setAttribute('data-ref', String(q.no))
        acts[0].removeAttribute('data-v16-disabled')
      }
    }
    box.removeAttribute('data-v16-graded')
    delete box.dataset.v16Busy
  }

  function pickOption(opt) {
    var s = state()
    var quiz = s && s.quiz
    var box = $('.cl-quiz')
    if (!quiz || !box) return
    var qno = box.getAttribute('data-v16-qno')
    if (!qno) { toast('这一讲还没有当堂测题'); return }
    if (box.dataset.v16Busy === '1') return
    if (box.getAttribute('data-v16-graded') === '1') { toast('这一题已经判过了'); return }
    var source = box.getAttribute('data-v16-qsource') || quiz.source
    if (!source) { toast('这道题没有题源，判不了'); return }
    var k = opt.getAttribute('data-k')
    if (!k) return
    var part = box.getAttribute('data-v16-qpart') || ''
    box.dataset.v16Busy = '1'
    api().tool('grade_answer', {
      qno: Number(qno), chosen: k, kind: 'practice', source: source, part: part,
    }, { write: true, signal: signal() }).then(function (res) {
      delete box.dataset.v16Busy
      if (!res.ok) { if (res.error && res.error.kind === 'aborted') return; toast((res.data && res.data.error) || errText(res.error)); return }
      var d = res.data || {}
      box.setAttribute('data-v16-graded', '1')
      paintGraded(k, d)
      var qs = Array.isArray(quiz.questions) ? quiz.questions : []
      for (var i = 0; i < qs.length; i++) {
        if (String(qs[i].no) === String(qno)) {
          if (!qs[i].done) {
            qs[i].done = true
            quiz.done = Number(quiz.done || 0) + 1
            if (d.ok === true) quiz.right = Number(quiz.right || 0) + 1
          }
          qs[i].last_ok = d.ok === true ? 1 : (d.ok === false ? 0 : null)
          break
        }
      }
      var meta = $('.cl-q-meta')
      if (meta) meta.textContent = '本讲练习 ' + Number(quiz.total || qs.length) + ' 题 · 已做 ' + Number(quiz.done || 0) + ' 题'
      if (d.ok === true) toast('答对了 · 答案 ' + (d.ans || k))
      else if (d.ok === false) toast('答错了 · 答案 ' + (d.ans || '—'))
      else toast(d.note || d.say || '这题判不了（不写作答记录）')
      /* 作答后自动进入下一道未做的题；没有下一题就保留当前判定结果 */
      var nextQ = null
      for (var n = 0; n < qs.length; n++) {
        if (qs[n] && !qs[n].done) { nextQ = qs[n]; break }
      }
      if (nextQ) {
        window.setTimeout(function () {
          if (!layer.isConnected) return
          renderQuizQuestion(nextQ)
          toast('已跳到下一题：第 ' + nextQ.no + ' 题')
        }, 650)
      } else if (qs.length) {
        toast('本讲 ' + qs.length + ' 题已全部作答')
      }
    })
  }

  /* ---------- 记一条讲次笔记（真实 save_note，带当前 lesson_id / pos_sec） ---------- */
  var noteDlg = null
  function closeNoteEditor() {
    if (!noteDlg) return
    try { if (typeof noteDlg.close === 'function' && noteDlg.open) noteDlg.close() } catch (e) { /* noop */ }
    try { if (noteDlg.parentNode) noteDlg.parentNode.removeChild(noteDlg) } catch (e) { /* noop */ }
    noteDlg = null
  }
  function openNoteEditor() {
    var s = state()
    if (!s || !s.lesson) { toast('还没有可学的讲次'); return }
    closeNoteEditor()
    var pos = Math.round(curSec())
    var dlg = document.createElement('dialog')
    dlg.className = 'v16-dialog cl-note-dlg'
    dlg.setAttribute('data-v16-dialog', 'note')
    dlg.setAttribute('aria-label', '新建本讲笔记')

    var head = document.createElement('div')
    head.className = 'v16-dialog-head'
    var title = document.createElement('b')
    title.className = 'v16-dialog-title'
    title.textContent = '新建本讲笔记'
    var x = document.createElement('button')
    x.type = 'button'
    x.className = 'v16-dialog-x'
    x.setAttribute('aria-label', '关闭')
    x.textContent = '×'
    x.addEventListener('click', closeNoteEditor)
    head.append(title, x)

    var body = document.createElement('div')
    body.className = 'v16-dialog-body'
    var form = document.createElement('div')
    form.className = 'v16-dialog-form'
    var field = document.createElement('label')
    field.className = 'v16-dialog-field'
    var lab = document.createElement('span')
    lab.className = 'v16-dialog-label'
    lab.textContent = '笔记内容（挂在「' + String(s.lesson.title || s.lesson.id || '') + '」· ' + durText(pos) + '）'
    var ta = document.createElement('textarea')
    ta.className = 'v16-dialog-input cl-note-text'
    ta.rows = 7
    ta.style.height = 'auto'
    ta.style.minHeight = '156px'
    ta.style.padding = '9px 10px'
    ta.style.resize = 'vertical'
    ta.setAttribute('placeholder', '写下这一讲的重点、疑问或老师强调的地方…')
    ta.setAttribute('aria-label', '笔记内容')
    field.append(lab, ta)
    var hint = document.createElement('p')
    hint.className = 'v16-dialog-note'
    hint.textContent = '保存后写进本机笔记库，带当前讲次与时间点；在「笔记」页可按科目/章节看到。'
    form.append(field, hint)
    body.appendChild(form)

    var errBox = document.createElement('div')
    errBox.className = 'v16-dialog-err'
    function setErr(msg) {
      errBox.textContent = msg || ''
      if (msg) errBox.classList.add('is-on')
      else errBox.classList.remove('is-on')
    }

    var foot = document.createElement('div')
    foot.className = 'v16-dialog-foot'
    var cancel = document.createElement('button')
    cancel.type = 'button'
    cancel.className = 'btn btn-sec'
    cancel.textContent = '取消'
    cancel.addEventListener('click', closeNoteEditor)
    var save = document.createElement('button')
    save.type = 'button'
    save.className = 'btn btn-primary'
    save.textContent = '保存笔记'
    foot.append(cancel, save)

    save.addEventListener('click', function () {
      var text = String(ta.value || '').trim()
      if (!text) { setErr('先写点笔记内容'); ta.focus(); return }
      if (save.dataset.v16Busy === '1') return
      save.dataset.v16Busy = '1'
      save.disabled = true
      save.textContent = '保存中…'
      setErr('')
      api().tool('save_note', {
        lesson_id: s.lesson.id, subject: s.subjectId, text: text,
        pos_sec: pos, action: 'create',
      }, { write: true, timeoutMs: 15000, signal: signal() }).then(function (res) {
        delete save.dataset.v16Busy
        save.disabled = false
        save.textContent = '保存笔记'
        if (!res || !res.ok) {
          if (res && res.error && res.error.kind === 'aborted') return
          setErr((res && res.data && (res.data.error || res.data.say)) || errText(res && res.error) || '保存失败')
          return
        }
        var d = res.data || {}
        closeNoteEditor()
        toast(d.say || '笔记已保存')
      }).catch(function (err) {
        delete save.dataset.v16Busy
        save.disabled = false
        save.textContent = '保存笔记'
        setErr('保存失败：' + String((err && err.message) || err || ''))
      })
    })

    dlg.append(head, body, errBox, foot)
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); closeNoteEditor() })
    noteDlg = dlg
    document.body.appendChild(dlg)
    var shown = false
    try { if (typeof dlg.showModal === 'function') { dlg.showModal(); shown = true } } catch (e) { shown = false }
    if (!shown) {
      dlg.setAttribute('open', '')
      dlg.style.cssText = 'position:fixed;inset:0;margin:auto;z-index:120;width:min(560px,calc(100vw - 48px));max-height:min(720px,calc(100vh - 64px))'
    }
    try { ta.focus() } catch (e) { /* noop */ }
  }

  /* ---------- 点击 / 键盘委托 ---------- */
  function onLayerClick(e) {
    var t = e.target
    if (!t || !t.closest) return

    if (t.closest('[data-v16-note-new]')) {
      e.preventDefault()
      e.stopPropagation()
      openNoteEditor()
      return
    }
    if (t.closest('.cl-ctrl-play') || t.closest('.cl-playbig')) {
      e.preventDefault()
      e.stopPropagation()
      togglePlay()
      return
    }
    if (t.closest('.cl-prog')) {
      e.preventDefault()
      seekFromEvent(e)
      return
    }
    if (t.closest('.cl-q-chip')) {
      e.preventDefault()
      cycleQuality()
      return
    }
    var opt = t.closest('.cl-opt[data-k]')
    if (opt) {
      e.preventDefault()
      e.stopPropagation()
      pickOption(opt)
      return
    }
    var act = t.closest('[data-v16-act]')
    if (act) {
      e.preventDefault()
      e.stopPropagation()
      if (act.getAttribute('data-v16-disabled') === '1') { toast('还没有可学的讲次'); return }
      var which = act.getAttribute('data-v16-act')
      if (which === 'shot') takeShot(act)
      else if (which === 'done') finishLesson(act)
      return
    }
    var lesA = t.closest('a.cl-lesson')
    if (lesA && lesA.getAttribute('data-v16-disabled') === '1') {
      e.preventDefault()
      e.stopPropagation()
      toast('还没有可学的讲次')
      return
    }
    var a = t.closest('a[data-v16-go]')
    if (!a) return
    if (a.getAttribute('data-v16-disabled') === '1') {
      e.preventDefault()
      e.stopPropagation()
      toast('还没有可学的讲次')
      return
    }
    var target = a.getAttribute('data-v16-go')
    var lessonId = a.getAttribute('data-lesson-id')
    if (target === 'classroom.html' && lessonId) {
      e.preventDefault()
      e.stopPropagation()
      if (a.dataset.v16Busy === '1') return
      a.dataset.v16Busy = '1'
      var sid = a.getAttribute('data-subject') || ''
      var cur = state()
      if (cur && cur.lesson && cur.lesson.id === lessonId) { delete a.dataset.v16Busy; return }
      api().tool('pick_lesson', { lesson_id: lessonId, subject: sid }, { write: true }).then(function (res) {
        delete a.dataset.v16Busy
        if (res.error && res.error.kind === 'aborted') return
        if (!res.ok) toast(errText(res.error) || '切换讲次没成功')
        V.go('classroom.html', { lesson_id: lessonId, subject: sid })
      })
      return
    }
    var params = {}
    ;['subject', 'source', 'ref', 'lesson_id', 'scope'].forEach(function (k) {
      var v = a.getAttribute('data-' + k)
      if (v) params[k] = v
    })
    if (a.getAttribute('data-v16-framepos') === '1') params.pos_sec = Math.round(curSec())
    e.preventDefault()
    e.stopPropagation()
    V.go(target, params)
  }

  function onLayerKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return
    var t = e.target
    if (!t || !t.closest) return
    if (t.closest('a, button')) return
    var opt = t.closest('.cl-opt[data-k]')
    if (opt) { e.preventDefault(); opt.click(); return }
    if (t.closest('.cl-q-chip')) { e.preventDefault(); cycleQuality() }
  }

  function onVis() {
    try { if (document.visibilityState === 'hidden') flushWatch(true) } catch (e) { /* noop */ }
  }
  function onPageHide() { flushWatch(true) }

  layer.addEventListener('click', onLayerClick)
  layer.addEventListener('keydown', onLayerKey)
  document.addEventListener('visibilitychange', onVis)
  window.addEventListener('pagehide', onPageHide)

  function onData() { wireVideo() }
  layer.addEventListener('v16:data', onData)

  function cleanup() {
    flushWatch(true)
    clearPlayer()
    closeNoteEditor()
    if (player.shotTimer) { window.clearTimeout(player.shotTimer); player.shotTimer = 0 }
    layer.removeEventListener('click', onLayerClick)
    layer.removeEventListener('keydown', onLayerKey)
    layer.removeEventListener('v16:data', onData)
    document.removeEventListener('visibilitychange', onVis)
    window.removeEventListener('pagehide', onPageHide)
    layer.removeEventListener('v16:dispose', cleanup)
  }
  layer.addEventListener('v16:dispose', cleanup)
})()
