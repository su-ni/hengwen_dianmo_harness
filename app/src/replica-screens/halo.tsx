import './halo.css'

export const haloFace = "stats"
export const haloTitle = "数据 · 光环"

export function Halo({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column' }}>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <symbol id="hi-sliders" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7h9M18.5 7H20M4 17h1.5M10.5 17H20" /><circle cx="15.5" cy="7" r="2.4" /><circle cx="8" cy="17" r="2.4" /></symbol>
          <symbol id="hi-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></symbol>
        </defs>
      </svg>

      <main className="page">

        <div className="page-head">
          <div className="ph-l">
            <div className="crumb"><a href="#replica/stats.html">数据</a><span>/</span><span>光环</span></div>
            <h1 className="ph-title">光环</h1>
            <div className="ph-sub">记忆场 · 5 类记忆 · 4 路召回 · 56 个可调参数</div>
          </div>
          <div className="ph-r">
            <a className="hl-back" href="#replica/stats.html">← 返回数据</a>
            <nav className="tabs" aria-label="数据视图">
              <a className="tab" href="#replica/stats.html">统计</a>
              <a className="tab on" href="#replica/halo.html" aria-current="page">光环</a>
              <a className="tab" href="#replica/skills.html">技能</a>
            </nav>
          </div>
        </div>

        <section className="hl-kpis" aria-label="光环四个指标">
          <div className="card hl-kpi hl-kpi-1" aria-label="记忆 66">
            <div className="hl-kpi-m"><span className="hl-kpi-l">记忆</span><span className="hl-kpi-s">5 类 · 共 66 条</span></div>
            <span className="hl-kpi-n">66</span>
          </div>
          <div className="card hl-kpi hl-kpi-2" aria-label="关联 375">
            <div className="hl-kpi-m"><span className="hl-kpi-l">关联</span><span className="hl-kpi-s">记忆之间的连线</span></div>
            <span className="hl-kpi-n">375</span>
          </div>
          <div className="card hl-kpi hl-kpi-3" aria-label="到期 42">
            <div className="hl-kpi-m"><span className="hl-kpi-l">到期</span><span className="hl-kpi-s">今日到期 · 待召回</span></div>
            <span className="hl-kpi-n">42</span>
          </div>
          <div className="card hl-kpi hl-kpi-4" aria-label="在跑 1">
            <div className="hl-kpi-m"><span className="hl-kpi-l">在跑</span><span className="hl-kpi-s"><i className="hl-live-dot"></i>召回执行中</span></div>
            <span className="hl-kpi-n">1</span>
          </div>
        </section>

        <section className="card hl-field" aria-label="记忆场时间轴">
          <div className="hl-field-head">
            <div className="hl-field-title">
              <div className="hl-eyebrow"><span className="hl-live"><i></i>在跑 1</span><span>记忆场 · 近 30 天</span></div>
              <h2 className="hl-field-h">记忆落点时间轴</h2>
            </div>
            <div className="hl-recall">
              <span className="hl-recall-cap">4 路召回</span>
              <span>关键词</span><i>→</i><span>语义</span><i>→</i><span>时间</span><i>→</i><span>关联</span>
            </div>
          </div>

          <div className="hl-axis">
            <span></span>
            <div className="hl-axis-ticks">
              <span>11-18</span><span>11-24</span><span>11-30</span><span>12-06</span><span>12-12</span><span>12-17 今天</span>
            </div>
          </div>

          <div className="hl-lanes">
            <div className="hl-lane hl-lane-1">
              <div className="hl-lane-name"><i></i>偏好<em>12</em></div>
              <div className="hl-track">
                <span className="hl-dot" style={{ left: '4%' }}></span><span className="hl-dot" style={{ left: '12%' }}></span><span className="hl-dot" style={{ left: '21%' }}></span><span className="hl-dot dim" style={{ left: '33%' }}></span><span className="hl-dot" style={{ left: '45%' }}></span><span className="hl-dot" style={{ left: '56%' }}></span><span className="hl-dot on" style={{ left: '66%' }}></span><span className="hl-dot" style={{ left: '75%' }}></span><span className="hl-dot" style={{ left: '83%' }}></span><span className="hl-dot" style={{ left: '92%' }}></span>
              </div>
            </div>
            <div className="hl-lane hl-lane-2">
              <div className="hl-lane-name"><i></i>事实<em>20</em></div>
              <div className="hl-track">
                <span className="hl-dot" style={{ left: '2%' }}></span><span className="hl-dot" style={{ left: '8%' }}></span><span className="hl-dot" style={{ left: '14%' }}></span><span className="hl-dot" style={{ left: '21%' }}></span><span className="hl-dot dim" style={{ left: '29%' }}></span><span className="hl-dot" style={{ left: '36%' }}></span><span className="hl-dot" style={{ left: '43%' }}></span><span className="hl-dot" style={{ left: '50%' }}></span><span className="hl-dot" style={{ left: '57%' }}></span><span className="hl-dot" style={{ left: '64%' }}></span><span className="hl-dot on" style={{ left: '71%' }}></span><span className="hl-dot" style={{ left: '79%' }}></span><span className="hl-dot" style={{ left: '86%' }}></span><span className="hl-dot" style={{ left: '93%' }}></span>
              </div>
            </div>
            <div className="hl-lane hl-lane-3">
              <div className="hl-lane-name"><i></i>困难点<em>8</em></div>
              <div className="hl-track">
                <span className="hl-dot" style={{ left: '11%' }}></span><span className="hl-dot dim" style={{ left: '25%' }}></span><span className="hl-dot" style={{ left: '39%' }}></span><span className="hl-dot" style={{ left: '52%' }}></span><span className="hl-dot on" style={{ left: '64%' }}></span><span className="hl-dot" style={{ left: '75%' }}></span><span className="hl-dot" style={{ left: '86%' }}></span><span className="hl-dot" style={{ left: '95%' }}></span>
              </div>
            </div>
            <div className="hl-lane hl-lane-4">
              <div className="hl-lane-name"><i></i>目标<em>14</em></div>
              <div className="hl-track">
                <span className="hl-dot" style={{ left: '3%' }}></span><span className="hl-dot" style={{ left: '10%' }}></span><span className="hl-dot" style={{ left: '18%' }}></span><span className="hl-dot" style={{ left: '28%' }}></span><span className="hl-dot dim" style={{ left: '40%' }}></span><span className="hl-dot" style={{ left: '50%' }}></span><span className="hl-dot" style={{ left: '61%' }}></span><span className="hl-dot" style={{ left: '70%' }}></span><span className="hl-dot on" style={{ left: '80%' }}></span><span className="hl-dot" style={{ left: '89%' }}></span>
              </div>
            </div>
            <div className="hl-lane hl-lane-5">
              <div className="hl-lane-name"><i></i>变更<em>12</em></div>
              <div className="hl-track">
                <span className="hl-dot" style={{ left: '14%' }}></span><span className="hl-dot dim" style={{ left: '28%' }}></span><span className="hl-dot" style={{ left: '44%' }}></span><span className="hl-dot" style={{ left: '59%' }}></span><span className="hl-dot on" style={{ left: '73%' }}></span><span className="hl-dot" style={{ left: '84%' }}></span><span className="hl-dot" style={{ left: '94%' }}></span>
              </div>
            </div>
          </div>

          <div className="hl-field-foot">
            <span>点 = 记忆落点 · 大点 = 本轮召回命中 · 暗点 = 已归档</span>
            <span>窗口 <b>11-18 → 12-17</b> · 共 30 天</span>
          </div>
        </section>

        <section className="card hl-params" aria-label="调参 56">
          <div className="hl-params-title">
            <div className="tile-head"><span className="tile-ico hl-pico"><svg><use href="#hi-sliders" /></svg></span>调参 56</div>
            <div className="hl-params-sub">常用 8 项 / 共 56 项</div>
          </div>
          <div className="hl-param-grid">
            <div className="hl-param"><div className="hl-param-top"><span>亮度</span><b>0.72</b></div><div className="hl-param-bar"><i style={{ width: '72%' }}></i></div></div>
            <div className="hl-param"><div className="hl-param-top"><span>速度</span><b>1.4</b></div><div className="hl-param-bar"><i style={{ width: '70%' }}></i></div></div>
            <div className="hl-param"><div className="hl-param-top"><span>密度</span><b>0.6</b></div><div className="hl-param-bar"><i style={{ width: '60%' }}></i></div></div>
            <div className="hl-param"><div className="hl-param-top"><span>引力</span><b>0.35</b></div><div className="hl-param-bar"><i style={{ width: '35%' }}></i></div></div>
            <div className="hl-param"><div className="hl-param-top"><span>半径</span><b>0.8</b></div><div className="hl-param-bar"><i style={{ width: '80%' }}></i></div></div>
            <div className="hl-param"><div className="hl-param-top"><span>衰减</span><b>0.92</b></div><div className="hl-param-bar"><i style={{ width: '92%' }}></i></div></div>
            <div className="hl-param"><div className="hl-param-top"><span>拖尾</span><b>0.45</b></div><div className="hl-param-bar"><i style={{ width: '45%' }}></i></div></div>
            <div className="hl-param"><div className="hl-param-top"><span>对比</span><b>0.62</b></div><div className="hl-param-bar"><i style={{ width: '62%' }}></i></div></div>
          </div>
        </section>

      </main>
    </div>
  )
}
