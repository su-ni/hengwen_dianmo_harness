import './wrong.css'

export const wrongFace = "practice"
export const wrongTitle = "错题"

export function Wrong({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column' }}>
      <main className="page">

        <div className="page-head">
          <div className="ph-l">
            <div className="crumb"><a href="#replica/practice.html">← 返回 练习</a><span>/</span><span>错题</span></div>
            <h1 className="ph-title">错题</h1>
            <p className="ph-sub">10 道待重做 · 来自 3 次练习</p>
          </div>
          <div className="ph-r">
            <nav className="tabs wr-tabs" aria-label="练习分区">
              <a className="tab" href="#replica/practice.html">新题</a>
              <a className="tab on" href="#replica/wrong.html" aria-current="page">错题 <b>10</b></a>
              <a className="tab" href="#replica/exam.html">真题卷</a>
              <a className="tab" href="#replica/vocab.html">背单词</a>
            </nav>
          </div>
        </div>

        <div className="wr-main">

          <section className="card wr-list" aria-labelledby="wrListTitle">
            <div className="wr-head">
              <span className="tile-ico" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M6 4.5h12v15l-6-3.8-6 3.8z" /></svg>
              </span>
              <h2 id="wrListTitle">最近错题</h2>
              <span className="wr-head-note">显示最近 5 道 · 共 10 道</span>
            </div>

            <div className="wr-rows">
              <article className="wr-row">
                <div className="wr-no"><span>第</span><b>3</b><span>题</span></div>
                <div className="wr-body">
                  <p className="wr-stem">计算定积分 ∫₀¹ (2x+1)³ dx，结果是：</p>
                  <div className="wr-meta">
                    <span className="wr-k">错因</span><span className="pill wr-pink">计算失误</span>
                    <i className="wr-dot"></i><span className="wr-times">错 2 次</span>
                    <i className="wr-dot"></i><span className="wr-time">12-17 14:20</span>
                  </div>
                </div>
                <div className="wr-acts">
                  <a className="btn sm white wr-redo" href="#replica/practice.html">重做</a>
                  <a className="wr-explain" href="#replica/explain.html">看讲解 →</a>
                </div>
              </article>

              <article className="wr-row">
                <div className="wr-no"><span>第</span><b>5</b><span>题</span></div>
                <div className="wr-body">
                  <p className="wr-stem">求定积分 ∫₀² |x−1| dx 的值。</p>
                  <div className="wr-meta">
                    <span className="wr-k">错因</span><span className="pill wr-sky">概念混淆</span>
                    <i className="wr-dot"></i><span className="wr-times">错 1 次</span>
                    <i className="wr-dot"></i><span className="wr-time">12-16 20:12</span>
                  </div>
                </div>
                <div className="wr-acts">
                  <a className="btn sm white wr-redo" href="#replica/practice.html">重做</a>
                  <a className="wr-explain" href="#replica/explain.html">看讲解 →</a>
                </div>
              </article>

              <article className="wr-row">
                <div className="wr-no"><span>第</span><b>7</b><span>题</span></div>
                <div className="wr-body">
                  <p className="wr-stem">求曲线 y = x² 与直线 y = x 围成的图形面积。</p>
                  <div className="wr-meta">
                    <span className="wr-k">错因</span><span className="pill">审题不清</span>
                    <i className="wr-dot"></i><span className="wr-times">错 3 次</span>
                    <i className="wr-dot"></i><span className="wr-time">12-15 21:40</span>
                  </div>
                </div>
                <div className="wr-acts">
                  <a className="btn sm white wr-redo" href="#replica/practice.html">重做</a>
                  <a className="wr-explain" href="#replica/explain.html">看讲解 →</a>
                </div>
              </article>

              <article className="wr-row">
                <div className="wr-no"><span>第</span><b>8</b><span>题</span></div>
                <div className="wr-body">
                  <p className="wr-stem">计算定积分 ∫₁ᵉ (1/x) dx。</p>
                  <div className="wr-meta">
                    <span className="wr-k">错因</span><span className="pill wr-butter">公式记错</span>
                    <i className="wr-dot"></i><span className="wr-times">错 1 次</span>
                    <i className="wr-dot"></i><span className="wr-time">12-14 10:05</span>
                  </div>
                </div>
                <div className="wr-acts">
                  <a className="btn sm white wr-redo" href="#replica/practice.html">重做</a>
                  <a className="wr-explain" href="#replica/explain.html">看讲解 →</a>
                </div>
              </article>

              <article className="wr-row">
                <div className="wr-no"><span>第</span><b>10</b><span>题</span></div>
                <div className="wr-body">
                  <p className="wr-stem">若 ∫₀ᵃ x² dx = 9（a &gt; 0），则 a = ？</p>
                  <div className="wr-meta">
                    <span className="wr-k">错因</span><span className="pill wr-pink">计算失误</span>
                    <i className="wr-dot"></i><span className="wr-times">错 2 次</span>
                    <i className="wr-dot"></i><span className="wr-time">12-13 19:30</span>
                  </div>
                </div>
                <div className="wr-acts">
                  <a className="btn sm white wr-redo" href="#replica/practice.html">重做</a>
                  <a className="wr-explain" href="#replica/explain.html">看讲解 →</a>
                </div>
              </article>
            </div>
          </section>

          <aside className="wr-side">
            <section className="card wr-dist" aria-labelledby="wrDistTitle">
              <div className="wr-dh">
                <span className="tile-ico" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><circle cx="12" cy="12" r="8.4" /><path d="M12 7.5v5.1" /><circle cx="12" cy="16.2" r=".9" fill="currentColor" stroke="none" /></svg>
                </span>
                <h2 id="wrDistTitle">错因分布</h2>
                <span>10 道</span>
              </div>

              <div className="wr-ring-wrap">
                <div className="wr-ring" role="img" aria-label="错因分布：计算失误 4 道，概念混淆 3 道，公式记错 2 道，审题不清 1 道">
                  <div className="wr-ring-c"><b>10</b><span>道待重做</span></div>
                </div>
              </div>

              <div className="wr-legend">
                <div className="wr-lg"><i className="c-pink"></i>计算失误<b>4 道<span> · 40%</span></b></div>
                <div className="wr-lg"><i className="c-sky"></i>概念混淆<b>3 道<span> · 30%</span></b></div>
                <div className="wr-lg"><i className="c-butter"></i>公式记错<b>2 道<span> · 20%</span></b></div>
                <div className="wr-lg"><i className="c-rest"></i>审题不清<b>1 道<span> · 10%</span></b></div>
              </div>

              <a className="btn ink full wr-all" href="#replica/practice.html">全部重做 →</a>
              <p className="wr-dnote">按错因顺序出题，答对即可移出错题本。</p>
            </section>
          </aside>

        </div>
      </main>
    </div>
  )
}
