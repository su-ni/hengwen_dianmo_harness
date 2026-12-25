import './vocab.css'

export const vocabFace = "practice"
export const vocabTitle = "背单词"

export function Vocab({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column' }}>
      <main className="page">

            <div className="page-head">
              <div className="ph-l">
                <div className="crumb"><a href="#replica/practice.html">← 返回 练习</a><span>/</span><span>背单词</span></div>
                <h1 className="ph-title">背单词</h1>
                <p className="ph-sub">大学英语 · 今日待复习 24 词 · FSRS 排期</p>
              </div>
              <div className="ph-r">
                <nav className="tabs vc-tabs" aria-label="练习分区">
                  <a className="tab" href="#replica/practice.html">新题</a>
                  <a className="tab" href="#replica/wrong.html">错题 <b>10</b></a>
                  <a className="tab" href="#replica/exam.html">真题卷</a>
                  <a className="tab on" href="#replica/vocab.html" aria-current="page">背单词</a>
                </nav>
              </div>
            </div>

            <div className="vc-main">
              <div className="vc-col">

                <div className="vc-prog">
                  <div className="vc-prog-top">
                    <span>已复习 <b>8</b> / 24</span>
                    <span className="vc-streak">连续 12 天</span>
                  </div>
                  <div className="vc-prog-bar"><i></i></div>
                </div>

                <section className="card vc-card" aria-labelledby="vcWord">
                  <div className="vc-card-top">
                    <span className="pill butter">大学英语</span>
                    <span className="mono">08 / 24</span>
                  </div>
                  <h2 className="vc-word" id="vcWord">acquire</h2>
                  <p className="vc-phon">/əˈkwaɪər/</p>
                  <p className="vc-def"><span className="vc-pos">v.</span> 获得；习得</p>
                  <div className="vc-ex">
                    <span className="vc-ex-label">例句</span>
                    <p>She acquired a good knowledge of English.</p>
                    <p className="vc-ex-cn">她很好地掌握了英语。</p>
                  </div>
                </section>

                <div className="vc-acts">
                  <a className="vc-btn vc-yes" href="#replica/vocab.html">认识</a>
                  <a className="vc-btn vc-no" href="#replica/vocab.html">不认识</a>
                </div>

                <div className="vc-next" aria-label="接下来要复习的词">
                  <span className="vc-next-cap">接下来</span>
                  <a className="chip" href="#replica/vocab.html">abandon <em>v. 放弃</em></a>
                  <a className="chip" href="#replica/vocab.html">access <em>n. 使用</em></a>
                  <a className="chip" href="#replica/vocab.html">accomplish <em>v. 完成</em></a>
                </div>

                <a className="vc-back link-arrow" href="#replica/practice.html">← 返回练习</a>

              </div>
            </div>

          </main>
    </div>
  )
}
