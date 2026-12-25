import { useState } from 'react'
import './classroom.css'
import { rpToast } from '../replica-feedback'

export const classroomFace = "classroom"
export const classroomTitle = "课堂"

export function Classroom({ go }: { go?: (f: string) => void }) {
  const [playing, setPlaying] = useState(false)
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column' }}>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
        <symbol id="cl-i-arr-r" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></symbol>
        <symbol id="cl-i-arr-ur" viewBox="0 0 24 24"><path d="M7 17L17 7M8.5 7H17v8.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></symbol>
        <symbol id="cl-i-play" viewBox="0 0 24 24"><path d="M8.5 5.4v13.2L19 12z" fill="currentColor"/></symbol>
        <symbol id="cl-i-video" viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="3.2" fill="none" stroke="currentColor" strokeWidth="1.8"/><path d="M10 9.4v5.2l4.8-2.6z" fill="currentColor"/></symbol>
        <symbol id="cl-i-camera" viewBox="0 0 24 24"><path d="M4 9.2a2.2 2.2 0 0 1 2.2-2.2h1.5l1.2-2.2h6.2l1.2 2.2h1.5A2.2 2.2 0 0 1 20 9.2v7.6a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 16.8z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><circle cx="12" cy="13" r="3.1" fill="none" stroke="currentColor" strokeWidth="1.8"/></symbol>
        <symbol id="cl-i-flag" viewBox="0 0 24 24"><path d="M6 4.5h12v15l-6-3.8-6 3.8z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/></symbol>
        <symbol id="cl-i-chat" viewBox="0 0 24 24"><path d="M4 6.2A2.2 2.2 0 0 1 6.2 4h11.6A2.2 2.2 0 0 1 20 6.2v8.1a2.2 2.2 0 0 1-2.2 2.2H10.4L6 19.8v-3.3A2 2 0 0 1 4 14.5z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/></symbol>
        <symbol id="cl-i-book" viewBox="0 0 24 24"><path d="M4.5 5.5A1.8 1.8 0 0 1 6.3 3.7H19v14H6.3a1.8 1.8 0 0 0-1.8 1.8z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><path d="M4.5 18.5v-.9A1.8 1.8 0 0 1 6.3 16H19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/></symbol>
        <symbol id="cl-i-nodes" viewBox="0 0 24 24"><circle cx="6" cy="6.5" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.8"/><circle cx="18" cy="9" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.8"/><circle cx="9" cy="18" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.8"/><path d="M8.4 7.2l7.1 1.3M7.4 8.9l1.2 6.6M16.6 11.2l-5.6 4.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></symbol>
        <symbol id="cl-i-edit" viewBox="0 0 24 24"><path d="M4.5 19.5l1-4L16.6 4.4a2.05 2.05 0 0 1 2.9 2.9L8.4 18.5z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/><path d="M14.6 6.4l3 3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></symbol>
        <symbol id="cl-i-swap" viewBox="0 0 24 24"><path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></symbol>
        <symbol id="cl-i-list" viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><circle cx="4.2" cy="6" r="1.1" fill="currentColor"/><circle cx="4.2" cy="12" r="1.1" fill="currentColor"/><circle cx="4.2" cy="18" r="1.1" fill="currentColor"/></symbol>
        <symbol id="cl-i-arrow-line" viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></symbol>
      </defs></svg>
      <main className="page">
          <div className="page-head">
            <div className="ph-l">
              <div className="crumb"><a href="#replica/classroom.html">课堂</a><span>/</span><span>第 4 讲 · 定积分</span></div>
              <h1 className="ph-title">第 4 讲 · 定积分</h1>
              <div className="ph-sub">高等数学 · 48:20 · 已看到 32:10</div>
            </div>
            <div className="ph-r">
              <a className="btn ghost" href="#replica/maps.html">导图库</a><a className="btn white" href="#replica/course.html"><svg className="cl-ic"><use href="#cl-i-book"/></svg>课程主页</a>
              <a className="btn ghost" href="#replica/courses.html"><svg className="cl-ic"><use href="#cl-i-swap"/></svg>换课程</a>
            </div>
          </div>

          <div className="cl-grid">
            <div className="cl-left">
              <section className="cl-player" data-vt-share="lesson" aria-label="第 4 讲 · 定积分 · 视频">
                <svg className="cl-art" viewBox="0 0 1008 567" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
                  <defs>
                    <linearGradient id="cl-bg" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0" stopColor="#1D3B69"/>
                      <stop offset=".5" stopColor="#14213A"/>
                      <stop offset="1" stopColor="#0B162B"/>
                    </linearGradient>
                    <radialGradient id="cl-glow" cx="82%" cy="8%" r="58%">
                      <stop offset="0" stopColor="#6EA8FF" stopOpacity=".28"/>
                      <stop offset="1" stopColor="#6EA8FF" stopOpacity="0"/>
                    </radialGradient>
                    <pattern id="cl-grid" width="48" height="48" patternUnits="userSpaceOnUse">
                      <path d="M48 0H0V48" fill="none" stroke="#FFFFFF" strokeOpacity=".045"/>
                    </pattern>
                  </defs>
                  <rect width="1008" height="567" fill="url(#cl-bg)"/>
                  <rect width="1008" height="567" fill="url(#cl-glow)"/>
                  <rect width="1008" height="567" fill="url(#cl-grid)"/>
                  <text x="866" y="535" fontFamily="Songti SC, STSong, Noto Serif SC, SimSun, Georgia, serif" fontSize="300" fill="#FFFFFF" opacity=".03">∫</text>

                  <text x="56" y="110" fontSize="14" fontWeight="700" fill="#9DB8DD" letterSpacing="1.4">第 4 讲 · 定积分</text>
                  <text x="56" y="180" fontFamily="Songti SC, STSong, Noto Serif SC, SimSun, Georgia, serif" fontSize="46" fontWeight="700" fill="#F5F2EA" letterSpacing="1">定积分的几何意义</text>
                  <text x="56" y="216" fontSize="16" fill="#FFFFFF" fillOpacity=".55">把区间切成 n 份，每份宽度 Δx，用矩形面积和逼近曲边梯形</text>

                  <text x="56" y="306" fontFamily="Songti SC, STSong, Noto Serif SC, SimSun, Georgia, serif" fontSize="46" fontWeight="700" fill="#FFF3CF">∫₀¹ (2x+1)³ dx</text>
                  <text x="56" y="340" fontSize="14" fill="#FFF3CF" fillOpacity=".68" letterSpacing=".4">Δx = 1 / n　·　n → ∞</text>

                  <g fontSize="13" fontWeight="700" fill="#FFFFFF">
                    <rect x="56" y="362" width="52" height="30" rx="15" fill="#FFFFFF" fillOpacity=".08"/>
                    <text x="82" y="382" textAnchor="middle" fillOpacity=".82">分割</text>
                    <rect x="116" y="362" width="52" height="30" rx="15" fill="#FFFFFF" fillOpacity=".08"/>
                    <text x="142" y="382" textAnchor="middle" fillOpacity=".82">近似</text>
                    <rect x="176" y="362" width="52" height="30" rx="15" fill="#FFFFFF" fillOpacity=".08"/>
                    <text x="202" y="382" textAnchor="middle" fillOpacity=".82">求和</text>
                    <rect x="236" y="362" width="66" height="30" rx="15" fill="#FFFFFF" fillOpacity=".08"/>
                    <text x="269" y="382" textAnchor="middle" fillOpacity=".82">取极限</text>
                  </g>

                  <g>
                    <path d="M584 386H952" fill="none" stroke="#FFFFFF" strokeOpacity=".3" strokeWidth="1.5" strokeLinecap="round"/>
                    <path d="M606 386V126" fill="none" stroke="#FFFFFF" strokeOpacity=".16" strokeWidth="1.5" strokeLinecap="round"/>
                    <rect x="600" y="371.2" width="68" height="14.8" rx="3" fill="#DCE9FF" fillOpacity=".12" stroke="#DCE9FF" strokeOpacity=".4"/>
                    <rect x="668" y="345.1" width="68" height="40.9" rx="3" fill="#DCE9FF" fillOpacity=".12" stroke="#DCE9FF" strokeOpacity=".4"/>
                    <rect x="736" y="304.4" width="68" height="81.6" rx="3" fill="#DCE9FF" fillOpacity=".12" stroke="#DCE9FF" strokeOpacity=".4"/>
                    <rect x="804" y="245.8" width="68" height="140.2" rx="3" fill="#DCE9FF" fillOpacity=".12" stroke="#DCE9FF" strokeOpacity=".4"/>
                    <rect x="872" y="166" width="68" height="220" rx="3" fill="#DCE9FF" fillOpacity=".12" stroke="#DCE9FF" strokeOpacity=".4"/>
                    <path d="M600 386L634 379.8L668 371.2L702 359.8L736 345.1L770 326.8L804 304.4L838 277.5L872 245.8L906 208.7L940 166" fill="none" stroke="#FFF0C2" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
                    <text x="600" y="406" fontSize="13" fill="#FFFFFF" fillOpacity=".5">a</text>
                    <text x="934" y="406" fontSize="13" fill="#FFFFFF" fillOpacity=".5">b</text>
                    <text x="950" y="391" fontSize="13" fill="#FFFFFF" fillOpacity=".45">x</text>
                    <text x="590" y="136" fontSize="13" fill="#FFFFFF" fillOpacity=".45">y</text>
                    <text x="716" y="232" fontSize="14" fontWeight="600" fill="#FFF0C2" fillOpacity=".8">y = (2x+1)³</text>
                    <text x="606" y="150" fontSize="13" fill="#9DB8DD">n = 5　Δx = 0.2</text>
                    <path d="M600 414v6M668 414v6M600 417h68" fill="none" stroke="#FFFFFF" strokeOpacity=".4" strokeWidth="1.2"/>
                    <text x="634" y="437" textAnchor="middle" fontSize="13" fill="#FFFFFF" fillOpacity=".55">Δx</text>
                  </g>
                </svg>

                <span className="cl-ratio"><svg className="cl-ic"><use href="#cl-i-video"/></svg>16:9</span>
                <span className="cl-vtag">字幕 · 中文</span>
          <button className="cl-bigplay" type="button" aria-label={playing ? '暂停' : '从 32:10 继续播放'} aria-pressed={playing} onClick={() => { setPlaying(p => !p); rpToast(playing ? '已暂停 · 32:10' : '继续播放 · 32:10') }}><svg className="cl-ic"><use href="#cl-i-play"/></svg></button>

                <div className="cl-vfoot">
                  <p className="cl-sub"><span className="cl-subtag">字幕</span><span className="cl-subtxt">把区间切成 n 份，每份宽度 Δx…… · 32:10</span></p>
                  <span className="cl-time">32:10<i> / </i>48:20</span>
                </div>
                <div className="cl-prog"><i></i></div>
              </section>

              <div className="cl-tools">
            <button className="btn white" type="button" onClick={() => rpToast('已截帧 32:10 · 已存进截图库 42 → 43')}><svg className="cl-ic"><use href="#cl-i-camera"/></svg>截帧</button>
            <button className="btn white" type="button" onClick={() => rpToast('已标记 32:10')}><svg className="cl-ic"><use href="#cl-i-flag"/></svg>标记</button>
            <button className="btn ink" type="button" onClick={() => go?.('chat.html')}><svg className="cl-ic"><use href="#cl-i-chat"/></svg>提问</button>
                <span className="cl-tool-note">提问会带上 32:10 的画面与字幕</span>
                <span className="cl-tools-sp"></span>
                <a className="cl-shots" href="#replica/shots.html">本讲截图 <b>42</b> 张<svg className="cl-ic"><use href="#cl-i-arr-r"/></svg></a>
              </div>

              <div className="cl-links">
                <a className="card tile cl-lcard" href="#replica/library.html">
                  <div className="tile-head"><span className="tile-ico"><svg className="cl-ic"><use href="#cl-i-book"/></svg></span>本讲笔记<span className="tile-arrow"><svg className="cl-ic"><use href="#cl-i-arr-ur"/></svg></span></div>
                  <div className="cl-lfoot"><b>3</b> 条</div>
                </a>
                <a className="card tile bg-sky cl-lcard" href="#replica/canvas.html">
                  <div className="tile-head"><span className="tile-ico"><svg className="cl-ic"><use href="#cl-i-nodes"/></svg></span>本讲导图<span className="tile-arrow"><svg className="cl-ic"><use href="#cl-i-arr-ur"/></svg></span></div>
                  <div className="cl-lfoot"><b>12</b> 个节点</div>
                </a>
                <a className="card tile bg-butter cl-lcard" href="#replica/practice.html">
                  <div className="tile-head"><span className="tile-ico"><svg className="cl-ic"><use href="#cl-i-edit"/></svg></span>本讲练习<span className="tile-arrow"><svg className="cl-ic"><use href="#cl-i-arr-ur"/></svg></span></div>
                  <div className="cl-lfoot"><b>10</b> 题 <em>· 已做 3 题</em></div>
                </a>
                <a className="card tile cl-lcard cl-lcard-cta" href="#replica/practice.html">
                  <div className="tile-head"><span className="tile-ico"><svg className="cl-ic"><use href="#cl-i-arrow-line"/></svg></span>学完这讲 · 去练习<span className="tile-arrow"><svg className="cl-ic"><use href="#cl-i-arr-ur"/></svg></span></div>
                  <div className="cl-lfoot">10 题 · 已做 3 题</div>
                </a>
              </div>
            </div>

            <aside className="cl-side">
              <section className="card cl-toc">
                <div className="cl-toc-head">
                  <div className="tile-head"><span className="tile-ico"><svg className="cl-ic"><use href="#cl-i-list"/></svg></span>本讲目录</div>
                  <span className="cl-toc-count">6 / 28</span>
                </div>
                <ol className="cl-toc-list">
                  <li><a className="cl-toc-item" href="#replica/classroom.html"><span className="cl-toc-txt"><span className="cl-toc-kick">第 1 讲</span><span className="cl-toc-name">函数与极限</span></span><span className="cl-toc-state">已学</span></a></li>
                  <li><a className="cl-toc-item" href="#replica/classroom.html"><span className="cl-toc-txt"><span className="cl-toc-kick">第 2 讲</span><span className="cl-toc-name">导数与微分</span></span><span className="cl-toc-state">已学</span></a></li>
                  <li><a className="cl-toc-item" href="#replica/classroom.html"><span className="cl-toc-txt"><span className="cl-toc-kick">第 3 讲</span><span className="cl-toc-name">微分中值定理</span></span><span className="cl-toc-state">已学</span></a></li>
                  <li><a className="cl-toc-item on" href="#replica/classroom.html" aria-current="page"><span className="cl-toc-txt"><span className="cl-toc-kick">第 4 讲</span><span className="cl-toc-name">定积分</span></span><span className="cl-toc-state">在学</span></a></li>
                  <li><a className="cl-toc-item" href="#replica/classroom.html"><span className="cl-toc-txt"><span className="cl-toc-kick">第 5 讲</span><span className="cl-toc-name">不定积分</span></span><span className="cl-toc-state">待学</span></a></li>
                  <li><a className="cl-toc-item" href="#replica/classroom.html"><span className="cl-toc-txt"><span className="cl-toc-kick">第 6 讲</span><span className="cl-toc-name">微分方程</span></span><span className="cl-toc-state">待学</span></a></li>
                </ol>
                <a className="cl-toc-all" href="#replica/course.html"><span>全部 28 讲<svg className="cl-ic"><use href="#cl-i-arr-r"/></svg></span><em>已学 3 / 28</em></a>
              </section>

              <a className="card cl-course-card" href="#replica/course.html">
                <span className="cl-cc-ico"><svg className="cl-ic"><use href="#cl-i-book"/></svg></span>
                <span className="cl-cc-txt">
                  <em>课程</em>
                  <b>高等数学</b>
                  <span>28 讲 · 已学 3 讲</span>
                </span>
                <span className="cl-cc-arrow"><svg className="cl-ic"><use href="#cl-i-arr-ur"/></svg></span>
              </a>
            </aside>
          </div>
        </main>
    </div>
  )
}

