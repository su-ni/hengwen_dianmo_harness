import './exam.css'

export const examFace = "practice"
export const examTitle = "真题卷"

export function Exam({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column' }}>
      <main className="page">

            <div className="page-head">
              <div className="ph-l">
                <div className="crumb"><a href="#replica/practice.html">← 返回 练习</a><span>/</span><span>真题卷</span></div>
                <h1 className="ph-title">真题卷</h1>
                <p className="ph-sub">高等数学 · 2021—2023 真题 · 3 套</p>
              </div>
              <div className="ph-r ex-phr">
                <nav className="tabs ex-tabs" aria-label="练习分区">
                  <a className="tab" href="#replica/practice.html">新题</a>
                  <a className="tab" href="#replica/wrong.html">错题 <b>10</b></a>
                  <a className="tab on" href="#replica/exam.html" aria-current="page">真题卷</a>
                  <a className="tab" href="#replica/vocab.html">背单词</a>
                </nav>
                <div className="ex-headstat">平均 <b>78</b> 分 · 已做 <b>1</b> 套</div>
              </div>
            </div>

            <div className="ex-wrap">
              <div className="ex-grid">

                <section className="card ex-hero" aria-labelledby="exHeroTitle">
                  <div className="ex-hero-top">
                    <span className="pill mint">已做</span>
                    <span className="ex-kicker">高等数学 · 2023 年</span>
                    <span className="ex-no">01 / 03</span>
                  </div>

                  <div className="ex-hero-body">
                    <div className="ex-hero-l">
                      <h2 className="ex-hero-title" id="exHeroTitle"><span>2023</span> 真题</h2>
                      <p className="ex-hero-line">已做 78 分 · 60 分钟</p>
                      <p className="ex-hero-note">2023 年专升本 · 高等数学真题卷</p>
                    </div>
                    <div className="ex-ring" role="img" aria-label="2023 真题得分 78 分">
                      <div className="ex-ring-c"><b>78</b><span>分</span></div>
                    </div>
                  </div>

                  <div className="ex-hero-foot">
                    <p>已做 1 套 · 平均 78 分</p>
                    <a className="ex-hero-go" href="#replica/practice.html">再做一遍 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
                  </div>
                </section>

                <div className="ex-side">

                  <article className="card ex-item b-butter" aria-labelledby="ex2022">
                    <div className="ex-it-top">
                      <span className="ex-it-no">02 / 03</span>
                      <span className="pill">未做</span>
                    </div>
                    <h2 className="ex-it-title" id="ex2022"><b>2022</b> 真题</h2>
                    <p className="ex-it-meta">高等数学 · 60 分钟</p>
                    <div className="ex-it-foot">
                      <span>2022 年专升本</span>
                      <a className="ex-it-go" href="#replica/practice.html">开始 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
                    </div>
                  </article>

                  <article className="card ex-item b-sky" aria-labelledby="ex2021">
                    <div className="ex-it-top">
                      <span className="ex-it-no">03 / 03</span>
                      <span className="pill">未做</span>
                    </div>
                    <h2 className="ex-it-title" id="ex2021"><b>2021</b> 真题</h2>
                    <p className="ex-it-meta">高等数学 · 60 分钟</p>
                    <div className="ex-it-foot">
                      <span>2021 年专升本</span>
                      <a className="ex-it-go" href="#replica/practice.html">开始 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
                    </div>
                  </article>

                </div>
              </div>

              <div className="ex-foot">
                <p>一次一套，60 分钟限时作答，交卷即出分。</p>
                <a className="btn ink ex-go" href="#replica/practice.html">去练习 →</a>
              </div>
            </div>

          </main>
    </div>
  )
}
