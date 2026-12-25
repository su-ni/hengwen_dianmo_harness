import './skills.css'

export const skillsFace = "stats"
export const skillsTitle = "数据 · 技能"

export function Skills({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim">
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
          <symbol id="ki-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></symbol>
          <symbol id="ki-stack" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3.5l8.5 4.5-8.5 4.5L3.5 8z" /><path d="M3.5 12.5L12 17l8.5-4.5" /><path d="M3.5 16.2L12 20.7l8.5-4.5" opacity=".55" /></symbol>
          <symbol id="ki-spark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M12 3.2l1.9 5.9 5.9 1.9-5.9 1.9L12 18.8l-1.9-5.9-5.9-1.9 5.9-1.9z" /></symbol>
          <symbol id="ki-target" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.4" /><circle cx="12" cy="12" r=".9" fill="currentColor" stroke="none" /></symbol>
        </defs></svg>

      <main className="page">

            <div className="page-head">
              <div className="ph-l">
                <div className="crumb"><a href="#replica/stats.html">数据</a><span>/</span><span>技能</span></div>
                <h1 className="ph-title">技能</h1>
                <div className="ph-sub">12 项技能 · 来自 28 讲</div>
              </div>
              <div className="ph-r">
                <a className="sk-back" href="#replica/stats.html">← 返回数据</a>
                <nav className="tabs" aria-label="数据视图">
                  <a className="tab" href="#replica/stats.html">统计</a>
                  <a className="tab" href="#replica/halo.html">光环</a>
                  <a className="tab on" href="#replica/skills.html" aria-current="page">技能</a>
                </nav>
              </div>
            </div>

            <section className="sk-sums" aria-label="三个摘要">
              <div className="card sk-sum sk-sum-1">
                <span className="sk-sum-tag">最强</span>
                <div className="sk-sum-main"><div className="sk-sum-v">定积分几何意义</div><div className="sk-sum-n">掌握 85% · 近 5 次全对</div></div>
              </div>
              <div className="card sk-sum sk-sum-2">
                <span className="sk-sum-tag">最弱</span>
                <div className="sk-sum-main"><div className="sk-sum-v">分部积分</div><div className="sk-sum-n">掌握 41% · 今天先补这项</div></div>
                <a className="btn ink sm sk-sum-btn" href="#replica/practice.html">去练这项 →</a>
              </div>
              <div className="card sk-sum sk-sum-3">
                <span className="sk-sum-tag">待练</span>
                <div className="sk-sum-main"><div className="sk-sum-v">4 项</div><div className="sk-sum-n">掌握度低于 60%</div></div>
              </div>
            </section>

            <section className="card sk-board" aria-label="技能列表">
              <div className="sk-board-head">
                <div className="tile-head"><span className="tile-ico sk-ico"><svg><use href="#ki-stack" /></svg></span>技能列表</div>
                <div className="sk-board-meta"><span className="pill">12 项 · 显示 10 项</span><span>每条可去练</span></div>
              </div>

              <div className="sk-list">
                <div className="sk-col">
                  <a className="sk-row sk-tier-mid" href="#replica/practice.html" aria-label="换元积分法 72%，去练这项">
                    <span className="sk-row-main">
                      <span className="sk-row-line"><b className="sk-row-name">换元积分法</b><em className="sk-row-src">第 4 讲 · 定积分</em></span>
                      <span className="sk-row-track"><i style={{ width: '72%' }}></i></span>
                    </span>
                    <span className="sk-row-pct">72<i>%</i></span>
                    <span className="sk-row-go"><svg><use href="#ki-arrow" /></svg></span>
                  </a>
                  <a className="sk-row sk-tier-hi" href="#replica/practice.html" aria-label="定积分几何意义 85%，去练这项">
                    <span className="sk-row-main">
                      <span className="sk-row-line"><b className="sk-row-name">定积分几何意义</b><em className="sk-row-src">第 4 讲 · 定积分</em></span>
                      <span className="sk-row-track"><i style={{ width: '85%' }}></i></span>
                    </span>
                    <span className="sk-row-pct">85<i>%</i></span>
                    <span className="sk-row-go"><svg><use href="#ki-arrow" /></svg></span>
                  </a>
                  <a className="sk-row sk-tier-low" href="#replica/practice.html" aria-label="分部积分 41%，待练，去练这项">
                    <span className="sk-row-main">
                      <span className="sk-row-line"><b className="sk-row-name">分部积分</b><span className="sk-flag">待练</span><em className="sk-row-src">第 5 讲 · 不定积分</em></span>
                      <span className="sk-row-track"><i style={{ width: '41%' }}></i></span>
                    </span>
                    <span className="sk-row-pct">41<i>%</i></span>
                    <span className="sk-row-go"><svg><use href="#ki-arrow" /></svg></span>
                  </a>
                  <a className="sk-row sk-tier-mid" href="#replica/practice.html" aria-label="极限计算 63%，去练这项">
                    <span className="sk-row-main">
                      <span className="sk-row-line"><b className="sk-row-name">极限计算</b><em className="sk-row-src">第 1 讲 · 函数与极限</em></span>
                      <span className="sk-row-track"><i style={{ width: '63%' }}></i></span>
                    </span>
                    <span className="sk-row-pct">63<i>%</i></span>
                    <span className="sk-row-go"><svg><use href="#ki-arrow" /></svg></span>
                  </a>
                  <a className="sk-row sk-tier-low" href="#replica/practice.html" aria-label="导数应用 58%，待练，去练这项">
                    <span className="sk-row-main">
                      <span className="sk-row-line"><b className="sk-row-name">导数应用</b><span className="sk-flag">待练</span><em className="sk-row-src">第 2 讲 · 导数与微分</em></span>
                      <span className="sk-row-track"><i style={{ width: '58%' }}></i></span>
                    </span>
                    <span className="sk-row-pct">58<i>%</i></span>
                    <span className="sk-row-go"><svg><use href="#ki-arrow" /></svg></span>
                  </a>
                </div>

                <div className="sk-col">
                  <a className="sk-row sk-tier-mid" href="#replica/practice.html" aria-label="定积分的定义 76%，去练这项">
                    <span className="sk-row-main">
                      <span className="sk-row-line"><b className="sk-row-name">定积分的定义</b><em className="sk-row-src">第 4 讲 · 定积分</em></span>
                      <span className="sk-row-track"><i style={{ width: '76%' }}></i></span>
                    </span>
                    <span className="sk-row-pct">76<i>%</i></span>
                    <span className="sk-row-go"><svg><use href="#ki-arrow" /></svg></span>
                  </a>
                  <a className="sk-row sk-tier-hi" href="#replica/practice.html" aria-label="牛顿-莱布尼茨公式 81%，去练这项">
                    <span className="sk-row-main">
                      <span className="sk-row-line"><b className="sk-row-name">牛顿-莱布尼茨公式</b><em className="sk-row-src">第 4 讲 · 定积分</em></span>
                      <span className="sk-row-track"><i style={{ width: '81%' }}></i></span>
                    </span>
                    <span className="sk-row-pct">81<i>%</i></span>
                    <span className="sk-row-go"><svg><use href="#ki-arrow" /></svg></span>
                  </a>
                  <a className="sk-row sk-tier-low" href="#replica/practice.html" aria-label="微分中值定理 54%，待练，去练这项">
                    <span className="sk-row-main">
                      <span className="sk-row-line"><b className="sk-row-name">微分中值定理</b><span className="sk-flag">待练</span><em className="sk-row-src">第 3 讲 · 微分中值定理</em></span>
                      <span className="sk-row-track"><i style={{ width: '54%' }}></i></span>
                    </span>
                    <span className="sk-row-pct">54<i>%</i></span>
                    <span className="sk-row-go"><svg><use href="#ki-arrow" /></svg></span>
                  </a>
                  <a className="sk-row sk-tier-low" href="#replica/practice.html" aria-label="一阶微分方程 47%，待练，去练这项">
                    <span className="sk-row-main">
                      <span className="sk-row-line"><b className="sk-row-name">一阶微分方程</b><span className="sk-flag">待练</span><em className="sk-row-src">第 6 讲 · 微分方程</em></span>
                      <span className="sk-row-track"><i style={{ width: '47%' }}></i></span>
                    </span>
                    <span className="sk-row-pct">47<i>%</i></span>
                    <span className="sk-row-go"><svg><use href="#ki-arrow" /></svg></span>
                  </a>
                  <a className="sk-row sk-tier-mid" href="#replica/practice.html" aria-label="函数的单调性 66%，去练这项">
                    <span className="sk-row-main">
                      <span className="sk-row-line"><b className="sk-row-name">函数的单调性</b><em className="sk-row-src">第 2 讲 · 导数与微分</em></span>
                      <span className="sk-row-track"><i style={{ width: '66%' }}></i></span>
                    </span>
                    <span className="sk-row-pct">66<i>%</i></span>
                    <span className="sk-row-go"><svg><use href="#ki-arrow" /></svg></span>
                  </a>
                </div>
              </div>

              <div className="sk-board-foot">
                <span>掌握度 = 最近 5 次作答 × 考频加权 · 每次作答后更新</span>
                <span><b>12 项技能</b> · 来自 28 讲</span>
              </div>
            </section>

          </main>
    </div>
  )
}
