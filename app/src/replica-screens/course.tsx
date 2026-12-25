import './course.css'

export const courseFace = "classroom"
export const courseTitle = "课程主页"

export function Course({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column' }}>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <symbol id="co-i-arr-r" viewBox="0 0 24 24">
            <path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </symbol>
          <symbol id="co-i-arr-l" viewBox="0 0 24 24">
            <path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </symbol>
          <symbol id="co-i-arr-ur" viewBox="0 0 24 24">
            <path d="M7 17L17 7M8.5 7H17v8.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </symbol>
          <symbol id="co-i-play" viewBox="0 0 24 24">
            <path d="M8.5 5.4v13.2L19 12z" fill="currentColor" />
          </symbol>
          <symbol id="co-i-book" viewBox="0 0 24 24">
            <path d="M4.5 5.5A1.8 1.8 0 0 1 6.3 3.7H19v14H6.3a1.8 1.8 0 0 0-1.8 1.8z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M4.5 18.5v-.9A1.8 1.8 0 0 1 6.3 16H19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          </symbol>
          <symbol id="co-i-nodes" viewBox="0 0 24 24">
            <circle cx="6" cy="6.5" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <circle cx="18" cy="9" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <circle cx="9" cy="18" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M8.4 7.2l7.1 1.3M7.4 8.9l1.2 6.6M16.6 11.2l-5.6 4.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </symbol>
          <symbol id="co-i-swap" viewBox="0 0 24 24">
            <path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </symbol>
          <symbol id="co-i-info" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="8.3" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M12 11v5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="12" cy="8" r="1.05" fill="currentColor" />
          </symbol>
        </defs>
      </svg>

      <main className="page">
        <div className="page-head">
          <div className="ph-l">
            <div className="crumb"><a href="#replica/classroom.html">课堂</a><span>/</span><span>课程主页</span></div>
            <h1 className="ph-title">高等数学</h1>
            <div className="ph-sub">专升本 · 28 讲 · 约 14 小时 · 已学 3 讲</div>
          </div>
          <div className="ph-r">
            <a className="btn ghost" href="#replica/classroom.html">← 返回课堂</a>
            <a className="btn white" href="#replica/courses.html"><svg className="co-ic"><use href="#co-i-swap" /></svg>换课程</a>
          </div>
        </div>

        <a className="card co-continue" href="#replica/classroom.html">
          <span className="co-c-play"><svg className="co-ic"><use href="#co-i-play" /></svg></span>
          <span className="co-c-main">
            <span className="co-c-kicker">继续学</span>
            <span className="co-c-title">第 4 讲 · 定积分</span>
          </span>
          <span className="co-c-mid">
            <span className="co-c-meta">已看到 <b>32:10</b> · 共 48:20</span>
            <span className="co-c-bar"><i></i></span>
          </span>
          <span className="co-c-go">继续<svg className="co-ic"><use href="#co-i-arr-r" /></svg></span>
        </a>

        <div className="co-body">
          <div className="co-main">
            <div className="co-sechead">
              <h2 className="co-sec-title">全部讲次</h2>
              <span className="co-sec-meta">第 1–12 讲 · 共 28 讲</span>
            </div>

            <div className="co-grid">
              <div className="card co-lec co-done">
                <span className="co-lec-top"><span className="co-lec-no">01</span><span className="pill mint">已学</span></span>
                <a className="co-lec-link" href="#replica/classroom.html"><span className="co-lec-kick">第 1 讲</span><span className="co-lec-name">函数与极限</span></a>
              </div>
              <div className="card co-lec co-done">
                <span className="co-lec-top"><span className="co-lec-no">02</span><span className="pill mint">已学</span></span>
                <a className="co-lec-link" href="#replica/classroom.html"><span className="co-lec-kick">第 2 讲</span><span className="co-lec-name">导数与微分</span></a>
              </div>
              <div className="card co-lec co-done">
                <span className="co-lec-top"><span className="co-lec-no">03</span><span className="pill mint">已学</span></span>
                <a className="co-lec-link" href="#replica/classroom.html"><span className="co-lec-kick">第 3 讲</span><span className="co-lec-name">微分中值定理</span></a>
              </div>
              <div className="card co-lec co-now">
                <span className="co-lec-top"><span className="co-lec-no">04</span><span className="pill ink">在学</span></span>
                <a className="co-lec-link" href="#replica/classroom.html"><span className="co-lec-kick">第 4 讲</span><span className="co-lec-name">定积分</span></a>
                <div className="co-lec-nowrow">
                  <span className="co-lec-time">32:10 / 48:20</span>
                  <a className="co-maplink" href="#replica/canvas.html">导图<svg className="co-ic"><use href="#co-i-arr-ur" /></svg></a>
                </div>
                <span className="co-lec-bar"><i></i></span>
              </div>
              <div className="card co-lec co-wait">
                <span className="co-lec-top"><span className="co-lec-no">05</span><span className="pill">待学</span></span>
                <a className="co-lec-link" href="#replica/classroom.html"><span className="co-lec-kick">第 5 讲</span><span className="co-lec-name">不定积分</span></a>
              </div>
              <div className="card co-lec co-wait">
                <span className="co-lec-top"><span className="co-lec-no">06</span><span className="pill">待学</span></span>
                <a className="co-lec-link" href="#replica/classroom.html"><span className="co-lec-kick">第 6 讲</span><span className="co-lec-name">微分方程</span></a>
              </div>
              <div className="card co-lec co-wait">
                <span className="co-lec-top"><span className="co-lec-no">07</span><span className="pill">待学</span></span>
                <a className="co-lec-link" href="#replica/classroom.html"><span className="co-lec-kick">第 7 讲</span><span className="co-lec-name">导数的应用</span></a>
              </div>
              <div className="card co-lec co-wait">
                <span className="co-lec-top"><span className="co-lec-no">08</span><span className="pill">待学</span></span>
                <a className="co-lec-link" href="#replica/classroom.html"><span className="co-lec-kick">第 8 讲</span><span className="co-lec-name">定积分的应用</span></a>
              </div>
              <div className="card co-lec co-wait">
                <span className="co-lec-top"><span className="co-lec-no">09</span><span className="pill">待学</span></span>
                <a className="co-lec-link" href="#replica/classroom.html"><span className="co-lec-kick">第 9 讲</span><span className="co-lec-name">多元函数微分学</span></a>
              </div>
              <div className="card co-lec co-wait">
                <span className="co-lec-top"><span className="co-lec-no">10</span><span className="pill">待学</span></span>
                <a className="co-lec-link" href="#replica/classroom.html"><span className="co-lec-kick">第 10 讲</span><span className="co-lec-name">二重积分</span></a>
              </div>
              <div className="card co-lec co-wait">
                <span className="co-lec-top"><span className="co-lec-no">11</span><span className="pill">待学</span></span>
                <a className="co-lec-link" href="#replica/classroom.html"><span className="co-lec-kick">第 11 讲</span><span className="co-lec-name">无穷级数</span></a>
              </div>
              <div className="card co-lec co-wait">
                <span className="co-lec-top"><span className="co-lec-no">12</span><span className="pill">待学</span></span>
                <a className="co-lec-link" href="#replica/classroom.html"><span className="co-lec-kick">第 12 讲</span><span className="co-lec-name">总复习 · 真题串讲</span></a>
              </div>
            </div>
          </div>

          <aside className="co-side">
            <a className="card co-material" href="#replica/library.html">
              <span className="co-mat-head">
                <span className="tile-ico"><svg className="co-ic"><use href="#co-i-book" /></svg></span>{' '}课程资料{' '}
                <span className="co-mat-arrow"><svg className="co-ic"><use href="#co-i-arr-ur" /></svg></span>
              </span>
              <span className="co-mat-sub">第 4 讲 · 定积分</span>
              <span className="co-mat-big">本讲资料都在这</span>
              <span className="co-mat-stats">
                <span className="co-mat-stat"><b>3</b><em>条本讲笔记</em></span>
                <span className="co-mat-stat"><b>42</b><em>张本讲截图</em></span>
              </span>
              <span className="co-mat-foot">进入资料库<svg className="co-ic"><use href="#co-i-arr-r" /></svg></span>
            </a>

            <section className="card co-info">
              <div className="co-info-head"><span className="tile-ico"><svg className="co-ic"><use href="#co-i-info" /></svg></span>课程信息</div>
              <dl className="co-info-list">
                <div><dt>来源</dt><dd>B 站 · 时长已核</dd></div>
                <div><dt>讲数</dt><dd>28 讲</dd></div>
                <div><dt>时长</dt><dd>约 14 小时</dd></div>
                <div><dt>进度</dt><dd>已学 3 / 28 讲</dd></div>
              </dl>
            </section>
          </aside>
        </div>
      </main>
    </div>
  )
}
