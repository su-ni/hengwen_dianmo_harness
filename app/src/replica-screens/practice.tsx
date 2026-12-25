import './practice.css'

export const practiceFace = "practice"
export const practiceTitle = "练习"

export function Practice({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim">
      <main className="page">

        <div className="page-head">
          <div className="ph-l">
            <div className="ph-kicker">第 4 讲 · 本讲练习 10 题 · 已做 3 题</div>
            <h1 className="ph-title">练习</h1>
            <p className="ph-sub">高等数学 · 定积分</p>
          </div>
          <div className="ph-r">
            <nav className="tabs pr-tabs" aria-label="练习分区">
              <a className="tab on" href="#replica/practice.html" aria-current="page">新题</a>
              <a className="tab" href="#replica/wrong.html">错题 <b>10</b></a>
              <a className="tab" href="#replica/exam.html">真题卷</a>
              <a className="tab" href="#replica/vocab.html">背单词</a>
            </nav>
          </div>
        </div>

        <div className="pr-main">

          <section className="card pr-q" data-vt-share="question" aria-labelledby="prStem">
            <div className="pr-top">
              <span className="pill sky">单选题</span>
              <span className="pill">2023 真题 · 第 3 题</span>
              <a className="pr-src" href="#replica/classroom.html">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13L19 12z"/></svg>
                出自 课堂 32:10 →
              </a>
            </div>

            <h2 className="pr-stem" id="prStem">计算定积分 <span className="pr-math">∫₀¹ (2x+1)³ dx</span> ，结果是：</h2>

            <div className="pr-opts">
              <div className="pr-opt dim">
                <span className="pr-key">A</span>
                <span className="pr-val">8</span>
              </div>
              <div className="pr-opt good">
                <span className="pr-key">B</span>
                <span className="pr-val">10</span>
                <span className="pr-flag good">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>
                  正确答案
                </span>
              </div>
              <div className="pr-opt bad">
                <span className="pr-key">C</span>
                <span className="pr-val">12</span>
                <span className="pr-flag bad">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>
                  你选的
                </span>
              </div>
              <div className="pr-opt dim">
                <span className="pr-key">D</span>
                <span className="pr-val">16</span>
              </div>
            </div>

            <div className="pr-verdict">
              <span className="pr-vico" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>
              </span>
              <div className="pr-vtxt">
                <b>你选了 C，正确答案 B</b>
                <p>换元 u = 2x + 1 后，原式 = ½∫₁³ u³ du = 10。</p>
              </div>
              <span className="pr-vtag">换元积分法</span>
            </div>

            <div className="pr-foot">
              <a className="btn ink pr-btn" href="#replica/explain.html">看讲解 →</a>
              <a className="btn white pr-btn" href="#replica/practice.html">下一题 →</a>
              <a className="pr-note" href="#replica/wrong.html">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/><path d="M12 7.8v5.1"/><circle cx="12" cy="16.2" r=".9" fill="currentColor" stroke="none"/></svg>
                答错已记入错题 · 10 道 →
              </a>
            </div>
          </section>

          <aside className="pr-side">
            <section className="card pr-sheet" aria-labelledby="prSheetTitle">
              <div className="pr-sh-head">
                <h2 id="prSheetTitle">答题卡</h2>
                <span>已答 3 / 10</span>
              </div>
              <div className="pr-sheet-grid" aria-label="1 到 10 题答题卡">
                <a className="pr-sq ok" href="#replica/practice.html" aria-label="第 1 题，答对">1</a>
                <a className="pr-sq ok" href="#replica/practice.html" aria-label="第 2 题，答对">2</a>
                <a className="pr-sq bad now" href="#replica/practice.html" aria-label="第 3 题，答错，当前题" aria-current="true">3</a>
                <a className="pr-sq todo" href="#replica/practice.html" aria-label="第 4 题，未答">4</a>
                <a className="pr-sq todo" href="#replica/practice.html" aria-label="第 5 题，未答">5</a>
                <a className="pr-sq todo" href="#replica/practice.html" aria-label="第 6 题，未答">6</a>
                <a className="pr-sq todo" href="#replica/practice.html" aria-label="第 7 题，未答">7</a>
                <a className="pr-sq todo" href="#replica/practice.html" aria-label="第 8 题，未答">8</a>
                <a className="pr-sq todo" href="#replica/practice.html" aria-label="第 9 题，未答">9</a>
                <a className="pr-sq todo" href="#replica/practice.html" aria-label="第 10 题，未答">10</a>
              </div>
              <div className="pr-legend">
                <span className="pr-lg-cap">图例</span>
                <span className="pr-lg"><i className="ok"></i>答对 2</span>
                <span className="pr-lg"><i className="bad"></i>答错 1</span>
                <span className="pr-lg"><i className="todo"></i>未答 7</span>
              </div>
            </section>

            <section className="card pr-today" aria-labelledby="prTodayTitle">
              <div className="pr-td-head">
                <h2 id="prTodayTitle">今日累计</h2>
                <span>12-17</span>
              </div>
              <div className="pr-td-rate">
                <span className="pr-td-cap">正确率</span>
                <span className="stat-num">78%</span>
              </div>
              <div className="pr-td-track"><i></i></div>
              <div className="pr-td-rows">
                <div><span>已练 </span><b>76 题</b></div>
                <div><span>答对 </span><b>59 题</b></div>
              </div>
              <p className="pr-td-note">连续 12 天 · 每日预算 120 分钟</p>
            </section>
          </aside>

        </div>
      </main>
    </div>
  )
}

