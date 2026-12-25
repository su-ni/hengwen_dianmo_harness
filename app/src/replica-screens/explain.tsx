import './explain.css'

export const explainFace = "practice"
export const explainTitle = "讲题"

export function Explain({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim">
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
        <symbol id="i-check" viewBox="0 0 24 24"><path d="M5 12.6l4.6 4.6L19 7.6"/></symbol>
      </defs></svg>
      <main className="page ex-page">
        <div className="page-head ex-head">
          <div className="ph-l">
            <div className="crumb"><a href="#replica/practice.html">练习</a><span>/</span><span>第 3 题</span><span>/</span><span>讲题</span></div>
            <h1 className="ph-title">这题怎么算</h1>
            <div className="ph-sub">第 4 讲 · 定积分 · 换元积分法</div>
          </div>
          <div className="ph-r">
            <a className="btn white" href="#replica/practice.html">← 返回练习</a>
          </div>
        </div>

        <div className="ex-grid">
          <section className="card ex-main">
            <div className="ex-block">
              <div className="ex-rail"><span className="ex-num">01</span><span className="ex-lab">定位</span></div>
              <div className="ex-body">
                <div className="ex-lead">换元积分法</div>
                <p className="ex-text">被积函数 (2x+1)<sup>3</sup> 是复合函数，内层 2x+1 为一次式，直接令 u = 2x+1。</p>
              </div>
            </div>

            <div className="ex-block">
              <div className="ex-rail"><span className="ex-num">02</span><span className="ex-lab">依据</span></div>
              <div className="ex-body">
                <p className="ex-text">令 u = 2x+1，du = 2dx；x: 0→1 ⇒ u: 1→3。</p>
                <div className="ex-formula">原式 = ½∫<sub>1</sub><sup>3</sup>u<sup>3</sup>du = ½·[u<sup>4</sup>/4]<sub>1</sub><sup>3</sup> = (81−1)/8 = 10</div>
                <div className="ex-src">
                  <span className="ex-src-lab">出处</span>
                  <a className="chip" href="#replica/classroom.html">课堂截图帧 32:10</a>
                  <span className="chip">2023 真题第 3 题</span>
                </div>
              </div>
            </div>

            <div className="ex-block">
              <div className="ex-rail"><span className="ex-num">04</span><span className="ex-lab">判断</span></div>
              <div className="ex-body">
                <div className="ex-judge">
                  <div className="ex-opt">
                    <div className="ex-opt-top"><span className="ex-opt-k">A</span><span className="ex-opt-v">8</span><span className="ex-opt-s">未通过</span></div>
                    <span className="ex-opt-r">漏了上限代入</span>
                  </div>
                  <div className="ex-opt ok">
                    <div className="ex-opt-top"><span className="ex-opt-k">B</span><span className="ex-opt-v">10</span><span className="ex-opt-s">通过</span></div>
                    <span className="ex-opt-r">正确答案</span>
                  </div>
                  <div className="ex-opt bad">
                    <div className="ex-opt-top"><span className="ex-opt-k">C</span><span className="ex-opt-v">12</span><span className="ex-opt-s">未通过</span></div>
                    <span className="ex-opt-r">重复乘 ½</span>
                  </div>
                  <div className="ex-opt">
                    <div className="ex-opt-top"><span className="ex-opt-k">D</span><span className="ex-opt-v">16</span><span className="ex-opt-s">未验证</span></div>
                    <span className="ex-opt-r">未给出推导</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="ex-block">
              <div className="ex-rail"><span className="ex-num">05</span><span className="ex-lab">纠错</span></div>
              <div className="ex-body">
                <div className="ex-fix">
                  <span className="ex-pick">你选了 C</span>
                  <p>错在第三步：<b>u⁴/8</b> 已经含 ½，又乘了一次 ½。</p>
                </div>
              </div>
            </div>
          </section>

          <aside className="ex-side">
            <section className="card ex-sum" data-vt-share="question">
              <div className="ex-sum-top"><span className="ex-sum-cap">题目摘要</span><span className="ex-sum-id">第 3 题 · 单项选择</span></div>
              <div className="ex-sum-eq">∫<sub>0</sub><sup>1</sup> (2x+1)<sup>3</sup> dx = ?</div>
              <div className="ex-sum-ans">
                <span className="pill pink">你选 C（12）</span>
                <span className="pill mint">正确答案 B（10）</span>
              </div>
            </section>

            <section className="card ex-live">
              <div className="ex-live-head">
                <span className="ex-num">03</span>
                <div className="ex-live-h">
                  <div className="ex-live-title">动手看 · 定积分：把面积切成矩形</div>
                  <span className="ex-hit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><use href="#i-check"/></svg>共享库命中 · 断言 7/7</span>
                </div>
              </div>
              <div className="ex-live-frame">
                <object
                  data="replica/assets/jifen-artifact.html"
                  type="text/html"
                  title="动手看 · 定积分：把面积切成矩形"
                  style={{ position: 'absolute', left: 0, top: 0, width: 900, height: 740, border: 0, transform: 'scale(.5022)', transformOrigin: 'top left', background: '#f1ebde' }}
                />
              </div>
              <div className="ex-live-foot">
                <span className="ex-live-hint">拖动 n，看矩形和怎样逼近 10</span>
                <a className="ex-open" href="replica/assets/jifen-artifact.html">新窗口打开 <span>↗</span></a>
              </div>
            </section>
          </aside>
        </div>

        <footer className="ex-foot">
          <span className="ex-foot-note">这一步看懂，再把过程自己写一遍。</span>
          <div className="ex-foot-btns">
            <a className="btn white" href="#replica/classroom.html">回看课堂 32:10 →</a>
            <a className="btn ink" href="#replica/practice.html">再做一题 →</a>
          </div>
        </footer>
      </main>
    </div>
  )
}


