import './plan.css'

export const planFace = "plan"
export const planTitle = "计划"

export function Plan({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column' }}>
      <main className="page">

        <div className="page-head">
          <div className="ph-l">
            <div className="ph-kicker">学习计划 · 第 8 周</div>
            <h1 className="ph-title">计划</h1>
            <div className="ph-sub">2027-03-15 考试 · 每天 120 分钟 · 距考试 88 天</div>
          </div>
          <div className="ph-r">
            <a className="btn ink" href="#replica/chat.html">调整计划</a>
          </div>
        </div>

        <section className="card pl-stats" aria-label="本周学习概览">
          <div className="pl-stat">
            <div className="pl-stat-cap">本周</div>
            <div className="pl-stat-line"><span className="stat-num">7.3</span><span className="pl-stat-unit">小时</span></div>
            <div className="pl-stat-note">学习时长</div>
          </div>
          <div className="pl-stat">
            <div className="pl-stat-cap">完成</div>
            <div className="pl-stat-line"><span className="stat-num">73%</span></div>
            <div className="pl-bar"><i></i></div>
          </div>
          <div className="pl-stat">
            <div className="pl-stat-cap">连续</div>
            <div className="pl-stat-line"><span className="stat-num">12</span><span className="pl-stat-unit">天</span></div>
            <div className="pl-stat-note">本周已打卡 3 天</div>
          </div>
          <div className="pl-stat">
            <div className="pl-stat-cap">剩余</div>
            <div className="pl-stat-line"><span className="stat-num">88</span><span className="pl-stat-unit">天</span></div>
            <div className="pl-stat-note">距 2027-03-15 考试</div>
          </div>
          <a className="btn white pl-return" href="#replica/today.html">回到今日 →</a>
        </section>

        <section className="card pl-week" aria-label="本周计划">
          <div className="pl-week-head">
            <div className="pl-week-left">
              <span className="tile-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="15" rx="3.5"/><path d="M8 3.5v4M16 3.5v4M3.5 10.5h17"/></svg></span>
              <span className="pl-week-title">本周计划</span>
              <span className="pl-week-range">12 月 14 日 — 12 月 20 日</span>
            </div>
            <div className="pl-legend" aria-label="图例">
              <span className="pl-lg"><i className="lg-mint"></i>课堂</span>
              <span className="pl-lg"><i className="lg-sky"></i>练习</span>
              <span className="pl-lg"><i className="lg-butter"></i>单词</span>
              <span className="pl-lg"><i className="lg-done"></i>已完成</span>
            </div>
          </div>

          <div className="pl-grid">

            <div className="pl-day">
              <div className="pl-day-head"><span className="pl-dow">周一</span><span className="pl-date">12-14</span></div>
              <div className="pl-tasks">
                <div className="pl-task pl-t-mint">
                  <span className="pl-ck"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.6l4.6 4.6L19 7.6"/></svg></span>
                  <span className="pl-task-name">第 4 讲 定积分</span>
                  <span className="pl-task-time">45′</span>
                </div>
                <div className="pl-task pl-t-sky">
                  <span className="pl-ck"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.6l4.6 4.6L19 7.6"/></svg></span>
                  <span className="pl-task-name">定积分 10 题</span>
                  <span className="pl-task-time">30′</span>
                </div>
              </div>
              <div className="pl-day-foot"><span>已完成 2/2</span><b>75 分钟</b></div>
            </div>

            <div className="pl-day">
              <div className="pl-day-head"><span className="pl-dow">周二</span><span className="pl-date">12-15</span></div>
              <div className="pl-tasks">
                <div className="pl-task pl-t-mint">
                  <span className="pl-ck"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.6l4.6 4.6L19 7.6"/></svg></span>
                  <span className="pl-task-name">第 4 讲 定积分</span>
                  <span className="pl-task-time">45′</span>
                </div>
                <div className="pl-task pl-t-butter">
                  <span className="pl-ck"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.6l4.6 4.6L19 7.6"/></svg></span>
                  <span className="pl-task-name">背单词</span>
                  <span className="pl-task-time">15′</span>
                </div>
              </div>
              <div className="pl-day-foot"><span>已完成 2/2</span><b>60 分钟</b></div>
            </div>

            <div className="pl-day">
              <div className="pl-day-head"><span className="pl-dow">周三</span><span className="pl-date">12-16</span></div>
              <div className="pl-tasks">
                <div className="pl-task pl-t-sky">
                  <span className="pl-ck"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.6l4.6 4.6L19 7.6"/></svg></span>
                  <span className="pl-task-name">定积分 10 题</span>
                  <span className="pl-task-time">30′</span>
                </div>
                <div className="pl-task pl-t-sky">
                  <span className="pl-ck"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.6l4.6 4.6L19 7.6"/></svg></span>
                  <span className="pl-task-name">错题 10 道</span>
                  <span className="pl-task-time">20′</span>
                </div>
              </div>
              <div className="pl-day-foot"><span>已完成 2/2</span><b>50 分钟</b></div>
            </div>

            <div className="pl-day is-today" aria-current="date">
              <div className="pl-day-head"><span className="pl-dow">周四</span><span className="pl-date">12-17</span><span className="pl-today-tag">今天</span></div>
              <div className="pl-tasks">
                <div className="pl-task pl-t-mint">
                  <span className="pl-task-name">第 4 讲 定积分<span className="pl-task-sub">已看到 32:10 / 48:20</span></span>
                  <span className="pl-task-time">45′</span>
                </div>
                <div className="pl-task pl-t-sky">
                  <span className="pl-task-name">定积分 10 题</span>
                  <span className="pl-task-time">30′</span>
                </div>
                <div className="pl-extra">✓ 背单词 15′</div>
                <div className="pl-task pl-t-butter">
                  <span className="pl-task-name">错题复习 3 道</span>
                  <span className="pl-task-time">30′</span>
                </div>
              </div>
              <div className="pl-day-foot"><span>4 项</span><b>120 分钟</b></div>
            </div>

            <div className="pl-day">
              <div className="pl-day-head"><span className="pl-dow">周五</span><span className="pl-date">12-18</span></div>
              <div className="pl-tasks">
                <div className="pl-task pl-t-mint">
                  <span className="pl-task-name">第 5 讲 不定积分</span>
                  <span className="pl-task-time">45′</span>
                </div>
                <div className="pl-task pl-t-butter">
                  <span className="pl-task-name">背单词</span>
                  <span className="pl-task-time">15′</span>
                </div>
              </div>
              <div className="pl-day-foot"><span>2 项</span><b>60 分钟</b></div>
            </div>

            <div className="pl-day">
              <div className="pl-day-head"><span className="pl-dow">周六</span><span className="pl-date">12-19</span></div>
              <div className="pl-tasks">
                <div className="pl-task pl-t-mint">
                  <span className="pl-task-name">第 5 讲 不定积分</span>
                  <span className="pl-task-time">45′</span>
                </div>
                <div className="pl-task pl-t-sky">
                  <span className="pl-task-name">定积分 10 题</span>
                  <span className="pl-task-time">30′</span>
                </div>
              </div>
              <div className="pl-day-foot"><span>2 项</span><b>75 分钟</b></div>
            </div>

            <div className="pl-day">
              <div className="pl-day-head"><span className="pl-dow">周日</span><span className="pl-date">12-20</span></div>
              <div className="pl-restbox">
                <span className="pl-rest-word">休息</span>
                <span className="pl-rest-sub">这周到这里<br />留一点白</span>
              </div>
              <div className="pl-day-foot"><span>休息日</span><b>0 分钟</b></div>
            </div>

          </div>
        </section>

        <section className="card pl-today" aria-labelledby="plTodayTitle">
          <div className="pl-today-side">
            <div className="pl-today-kicker">12-17 周四 · 今天</div>
            <h2 className="pl-today-h" id="plTodayTitle">今天要做</h2>
            <div className="pl-today-meta">4 项 · 120 分钟</div>
          </div>
          <div className="pl-today-list">
            <a className="pl-today-row" href="#replica/classroom.html" aria-label="第 4 讲 定积分 · 课堂 · 已看到 32:10 · 45 分钟">
              <span className="pl-row-ico pl-ico-mint"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="6" width="12.5" height="12" rx="3"/><path d="M15.5 10.2l5-2.7v9l-5-2.7z"/></svg></span>
              <span className="pl-row-txt"><b>第 4 讲 定积分</b><em>课堂 · 已看到 32:10 / 48:20</em></span>
              <span className="pl-row-time">45′</span>
              <span className="pl-row-go">继续学 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>
            </a>
            <a className="pl-today-row" href="#replica/practice.html" aria-label="定积分 10 题 · 练习 · 已做 3 题 · 30 分钟">
              <span className="pl-row-ico pl-ico-sky"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 19.5l1-4L16.6 4.4a2.05 2.05 0 0 1 2.9 2.9L8.4 18.5z"/><path d="M14.6 6.4l3 3"/></svg></span>
              <span className="pl-row-txt"><b>定积分 10 题</b><em>练习 · 第 4 讲 · 已做 3 题</em></span>
              <span className="pl-row-time">30′</span>
              <span className="pl-row-go">去练习 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>
            </a>
            <a className="pl-today-row" href="#replica/vocab.html" aria-label="背单词 · 今日待复习 24 词 · 15 分钟">
              <span className="pl-row-ico pl-ico-butter"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5.5c2.7-.9 5.3-.6 8 1 2.7-1.6 5.3-1.9 8-1v12c-2.7-.9-5.3-.6-8 1-2.7-1.6-5.3-1.9-8-1z"/><path d="M12 6.5v12"/></svg></span>
              <span className="pl-row-txt"><b>背单词</b><em>今日待复习 24 词</em></span>
              <span className="pl-row-time">15′</span>
              <span className="pl-row-go">去背单词 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>
            </a>
            <a className="pl-today-row" href="#replica/wrong.html" aria-label="错题复习 · 3 道 · 30 分钟">
              <span className="pl-row-ico pl-ico-sky"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4 4L19 6.5"/></svg></span>
              <span className="pl-row-txt"><b>错题复习 3 道</b><em>错题本 · 错 2 次</em></span>
              <span className="pl-row-time">30′</span>
              <span className="pl-row-go">去复习 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>
            </a>
          </div>
        </section>

      </main>
    </div>
  )
}
