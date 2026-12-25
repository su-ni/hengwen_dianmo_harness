import './today.css'

export const todayFace = "today"
export const todayTitle = "今日"

export function Today({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim">
      <svg className="td-sprite" width="0" height="0" aria-hidden="true">
        <defs>
          <symbol id="td-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></symbol>
          <symbol id="td-up" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17L17 7M8.5 7H17v8.5" /></symbol>
          <symbol id="td-play" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M8.5 5.4v13.2L19 12z" /></symbol>
          <symbol id="td-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.6l4.6 4.6L19 7.6" /></symbol>
          <symbol id="td-cal" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="5.5" width="16" height="15" rx="3" /><path d="M4 10.5h16M8 3.5v4M16 3.5v4" /></symbol>
          <symbol id="td-list" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="4.5" width="16" height="15" rx="3" /><path d="M8.5 9.5h7.5M8.5 14h5.5" /><circle cx="5.9" cy="9.5" r=".8" fill="currentColor" stroke="none" /><circle cx="5.9" cy="14" r=".8" fill="currentColor" stroke="none" /></symbol>
          <symbol id="td-chart" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M5 19.5v-8M10 19.5V5M15 19.5v-5.5M20 19.5v-11" /></symbol>
          <symbol id="td-book" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 5.5A1.8 1.8 0 0 1 6.3 3.7H19v14H6.3a1.8 1.8 0 0 0-1.8 1.8z" /><path d="M4.5 18.5v-.9A1.8 1.8 0 0 1 6.3 16H19" /></symbol>
        </defs>
      </svg>

      <main className="page">
        <div className="page-head">
          <div className="ph-l">
            <div className="ph-kicker">2026 年 12 月 17 日 · 周四</div>
            <h1 className="ph-title">今日</h1>
            <div className="ph-sub">演示 · 专升本备考 · 每天 120 分钟</div>
          </div>
          <div className="ph-r">
            <span className="pill butter td-exam-pill"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="5.5" width="16" height="15" rx="3" /><path d="M4 10.5h16M8 3.5v4M16 3.5v4" /></svg>距考试 88 天</span>
            <a className="btn white sm" href="#replica/chat.html">问一句 →</a>
          </div>
        </div>

        <div className="td-grid">
          <a className="card tile bg-sky td-hero" data-vt-share="lesson" href="#replica/classroom.html" aria-label="继续学 · 第 4 讲 定积分">
            <div className="td-hero-top">
              <span className="td-hero-tag"><span className="td-hero-play"><svg><use href="#td-play" /></svg></span>继续学</span>
              <span className="td-hero-course">高等数学 · 28 讲</span>
            </div>
            <div className="td-hero-main">
              <h2 className="td-hero-title">第 4 讲 · 定积分</h2>
              <p className="td-hero-sub">高等数学 · 48:20 · 已看到 32:10</p>
            </div>
            <div className="td-hero-fig" aria-hidden="true">
              <div className="td-fig-cap"><span>定积分 · 面积</span><span>∫₀¹ f(x) dx</span></div>
              <svg viewBox="0 0 278 128" fill="none">
                <path d="M14 112H266M14 112V10" stroke="#22479E" strokeOpacity=".3" strokeWidth="1.4" />
                <path d="M20 100C64 93 112 78 158 58C192 43 226 30 252 23V112H20Z" fill="#DCE9FF" />
                <path d="M20 100C64 93 112 78 158 58C192 43 226 30 252 23" stroke="#191919" strokeWidth="2.2" strokeLinecap="round" />
                <path d="M252 23V112" stroke="#22479E" strokeWidth="1.4" strokeDasharray="4 4" />
                <circle cx="252" cy="23" r="4" fill="#191919" />
                <text x="174" y="16" fontSize="12" fontWeight="700" fill="#5C5B57">y = f(x)</text>
                <text x="20" y="126" fontSize="12" fontWeight="700" fill="#5C5B57">0</text>
                <text x="244" y="126" fontSize="12" fontWeight="700" fill="#5C5B57">1</text>
              </svg>
            </div>
            <div className="td-hero-prog">
              <div className="td-prog-cap"><span>本讲进度</span><b>66%</b></div>
              <div className="td-prog-track"><i></i></div>
            </div>
            <div className="td-hero-foot">
              <span className="td-hero-note"><svg><use href="#td-list" /></svg>本讲练习 10 题</span>
              <span className="btn ink td-hero-cta">继续看 →</span>
            </div>
          </a>

          <section className="card td-tasks">
            <div className="td-tasks-head">
              <div className="td-tasks-title"><span className="tile-ico"><svg><use href="#td-list" /></svg></span>今日任务</div>
              <span className="td-tasks-count"><b>1</b> / 4 已完成</span>
            </div>
            <div className="td-tasks-track" aria-hidden="true"><i></i></div>
            <div className="td-task-list">
              <a className="td-task" href="#replica/classroom.html">
                <span className="td-task-no">1</span>
                <span className="td-task-main">
                  <span className="td-task-name">课堂 · 第 4 讲 定积分</span>
                  <span className="td-task-meta">高等数学 · 48:20</span>
                </span>
                <span className="td-task-time">45 分钟</span>
                <span className="td-task-go"><svg><use href="#td-arrow" /></svg></span>
              </a>
              <a className="td-task" href="#replica/practice.html">
                <span className="td-task-no">2</span>
                <span className="td-task-main">
                  <span className="td-task-name">练习 · 定积分 10 题</span>
                  <span className="td-task-meta">本讲练习 · 已做 3 题</span>
                </span>
                <span className="td-task-time">30 分钟</span>
                <span className="td-task-go"><svg><use href="#td-arrow" /></svg></span>
              </a>
              <a className="td-task done" href="#replica/vocab.html">
                <span className="td-task-no"><svg><use href="#td-check" /></svg></span>
                <span className="td-task-main">
                  <span className="td-task-name">背单词 · 今日 24 词<span className="td-task-flag">已完成</span></span>
                  <span className="td-task-meta">今日待复习 24 词</span>
                </span>
                <span className="td-task-time">15 分钟</span>
                <span className="td-task-go"><svg><use href="#td-arrow" /></svg></span>
              </a>
              <a className="td-task" href="#replica/wrong.html">
                <span className="td-task-no">4</span>
                <span className="td-task-main">
                  <span className="td-task-name">错题复习 · 3 道</span>
                  <span className="td-task-meta">错题本 · 共 10 道</span>
                </span>
                <span className="td-task-time">30 分钟</span>
                <span className="td-task-go"><svg><use href="#td-arrow" /></svg></span>
              </a>
            </div>
          </section>

          <a className="card tile bg-butter td-mini td-week" href="#replica/plan.html">
            <div className="tile-head">
              <span className="tile-ico"><svg><use href="#td-cal" /></svg></span>本周计划 <span className="tile-arrow"><svg><use href="#td-up" /></svg></span>
            </div>
            <div className="td-week-days" aria-hidden="true">
              <span className="on">一</span><span className="on">二</span><span className="on">三</span><span className="today">四</span><span>五</span><span>六</span><span>日</span>
            </div>
            <div className="td-week-line">已打卡 <b>3</b> 天</div>
            <div className="tile-foot">12 月 14 日 — 12 月 20 日</div>
          </a>

          <a className="card tile bg-mint td-mini td-data" href="#replica/stats.html">
            <div className="tile-head">
              <span className="tile-ico"><svg><use href="#td-chart" /></svg></span>今日数据 <span className="tile-arrow"><svg><use href="#td-up" /></svg></span>
            </div>
            <div className="td-data-body">
              <div className="td-data-num"><span className="stat-num">78%</span><div className="stat-cap">正确率</div></div>
              <div className="td-data-side"><b>42</b><span>待复习</span></div>
            </div>
            <div className="tile-foot">正确率 78% · 待复习 42</div>
          </a>

          <a className="card tile td-mini td-note" href="#replica/library.html">
            <div className="tile-head">
              <span className="tile-ico"><svg><use href="#td-book" /></svg></span>最近笔记 <span className="tile-arrow"><svg><use href="#td-up" /></svg></span>
            </div>
            <div>
              <span className="td-note-tag">第 4 讲 · 定积分</span>
              <h3 className="td-note-title">定积分 · 换元法错题整理</h3>
            </div>
            <div className="tile-foot">本讲笔记 3 条</div>
          </a>
        </div>
      </main>
    </div>
  )
}

