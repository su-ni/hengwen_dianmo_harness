import './stats.css'

export const statsFace = "stats"
export const statsTitle = "数据 · 统计"

export function Stats({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim">
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
          <symbol id="si-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.6l4.6 4.6L19 7.6" /></symbol>
          <symbol id="si-target" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.4" /><circle cx="12" cy="12" r=".9" fill="currentColor" stroke="none" /></symbol>
          <symbol id="si-bolt" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M13.2 3L5.6 13.4h5.2L10 21l7.6-10.4H12.4z" /></symbol>
          <symbol id="si-clock" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="8" /><path d="M12 7.6V12l3 1.9" /></symbol>
          <symbol id="si-chart" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M5 19.5v-8M10 19.5V5M15 19.5v-5.5M20 19.5v-11" /></symbol>
          <symbol id="si-ring" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="3.6" /><circle cx="12" cy="12" r="7.6" strokeDasharray="2.6 4.2" /></symbol>
          <symbol id="si-stack" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3.5l8.5 4.5-8.5 4.5L3.5 8z" /><path d="M3.5 12.5L12 17l8.5-4.5" /><path d="M3.5 16.2L12 20.7l8.5-4.5" opacity=".55" /></symbol>
          <symbol id="si-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></symbol>
        </defs></svg>

      <main className="page">

            <div className="page-head">
              <div className="ph-l">
                <div className="ph-kicker">数据 · 统计</div>
                <h1 className="ph-title">数据</h1>
                <div className="ph-sub">截至 12 月 17 日 · 高等数学 28 讲 · 136 个考点</div>
              </div>
              <div className="ph-r">
                <nav className="tabs" aria-label="数据视图">
                  <a className="tab on" href="#replica/stats.html" aria-current="page">统计</a>
                  <a className="tab" href="#replica/halo.html">光环</a>
                  <a className="tab" href="#replica/skills.html">技能</a>
                </nav>
              </div>
            </div>

            <section className="st-kpis" aria-label="四个关键指标">
              <div className="card st-kpi st-k1" aria-label="完成 73%">
                <div className="st-kpi-top"><span>完成</span><span className="st-kpi-ico"><svg><use href="#si-check" /></svg></span></div>
                <div className="st-kpi-num"><span className="stat-num">73</span><i>%</i></div>
                <div className="st-kpi-cap">每日预算 120 分钟</div>
              </div>
              <div className="card st-kpi st-k2" aria-label="正确率 78%">
                <div className="st-kpi-top"><span>正确率</span><span className="st-kpi-ico"><svg><use href="#si-target" /></svg></span></div>
                <div className="st-kpi-num"><span className="stat-num">78</span><i>%</i></div>
                <div className="st-kpi-cap">本讲练习 10 题 · 已做 3 题</div>
              </div>
              <div className="card st-kpi st-k3" aria-label="连续 12 天">
                <div className="st-kpi-top"><span>连续</span><span className="st-kpi-ico"><svg><use href="#si-bolt" /></svg></span></div>
                <div className="st-kpi-num"><span className="stat-num">12</span><i>天</i></div>
                <div className="st-kpi-cap">本周已打卡 3 天</div>
              </div>
              <div className="card st-kpi st-k4" aria-label="待复习 42">
                <div className="st-kpi-top"><span>待复习</span><span className="st-kpi-ico"><svg><use href="#si-clock" /></svg></span></div>
                <div className="st-kpi-num"><span className="stat-num">42</span></div>
                <div className="st-kpi-cap">单词 24 词 · 错题 10 道 · 其他 8</div>
              </div>
            </section>

            <div className="st-main">
              <section className="card st-dist">
                <div className="st-cardhead">
                  <div className="tile-head"><span className="tile-ico st-ico-mint"><svg><use href="#si-chart" /></svg></span>熟练度分布</div>
                  <span className="pill st-pill">136 考点</span>
                </div>
                <div className="st-dist-body">
                  <div className="st-lead">
                    <div className="st-lead-num">73<i>%</i></div>
                    <div className="st-lead-txt"><b>熟练 + 掌握</b><span>136 个考点里占 73%</span></div>
                  </div>
                  <div className="st-dist-list">
                    <div className="st-dist-row st-row-1">
                      <span className="st-dist-name"><i></i>熟练</span>
                      <span className="st-dist-track"><i style={{ width: '31%' }}></i></span>
                      <span className="st-dist-pct">31%</span>
                    </div>
                    <div className="st-dist-row st-row-2">
                      <span className="st-dist-name"><i></i>掌握</span>
                      <span className="st-dist-track"><i style={{ width: '42%' }}></i></span>
                      <span className="st-dist-pct">42%</span>
                    </div>
                    <div className="st-dist-row st-row-3">
                      <span className="st-dist-name"><i></i>生疏</span>
                      <span className="st-dist-track"><i style={{ width: '15%' }}></i></span>
                      <span className="st-dist-pct">15%</span>
                    </div>
                    <div className="st-dist-row st-row-4">
                      <span className="st-dist-name"><i></i>未学</span>
                      <span className="st-dist-track"><i style={{ width: '12%' }}></i></span>
                      <span className="st-dist-pct">12%</span>
                    </div>
                  </div>
                </div>
                <div className="st-dist-foot">按 136 个考点最近 3 次作答计算 · 每次作答后自动更新</div>
              </section>

              <section className="card st-week">
                <div className="st-cardhead">
                  <div className="tile-head"><span className="tile-ico st-ico-sky"><svg><use href="#si-chart" /></svg></span>近 7 天</div>
                  <span className="pill st-pill">7 天 761 题</span>
                </div>
                <svg className="st-chart" viewBox="0 0 480 252" role="img" aria-label="近 7 天答题柱状图：110、95、90、120、130、140、76">
                  <text x="470" y="18" textAnchor="end" fontSize="12" fill="#8C8A84" fontWeight="600">单位：题</text>
                  <line x1="16" y1="210" x2="460" y2="210" stroke="#E4E1DA" strokeWidth="1" />
                  <line x1="16" y1="135" x2="460" y2="135" stroke="#EFEDE7" strokeWidth="1" strokeDasharray="3 6" />
                  <line x1="16" y1="60" x2="460" y2="60" stroke="#EFEDE7" strokeWidth="1" strokeDasharray="3 6" />

                  <rect x="22" y="92.1" width="32" height="117.9" rx="10" fill="#DCE9FF" />
                  <rect x="88" y="108.2" width="32" height="101.8" rx="10" fill="#DCE9FF" />
                  <rect x="154" y="113.6" width="32" height="96.4" rx="10" fill="#DCE9FF" />
                  <rect x="220" y="81.4" width="32" height="128.6" rx="10" fill="#DCE9FF" />
                  <rect x="286" y="70.7" width="32" height="139.3" rx="10" fill="#DCE9FF" />
                  <rect x="352" y="60" width="32" height="150" rx="10" fill="#191919" />
                  <rect x="418" y="128.6" width="32" height="81.4" rx="10" fill="#FFF0C2" />

                  <text x="38" y="84.1" textAnchor="middle" fontSize="13" fontWeight="700" fill="#5C5B57">110</text>
                  <text x="104" y="100.2" textAnchor="middle" fontSize="13" fontWeight="700" fill="#5C5B57">95</text>
                  <text x="170" y="105.6" textAnchor="middle" fontSize="13" fontWeight="700" fill="#5C5B57">90</text>
                  <text x="236" y="73.4" textAnchor="middle" fontSize="13" fontWeight="700" fill="#5C5B57">120</text>
                  <text x="302" y="62.7" textAnchor="middle" fontSize="13" fontWeight="700" fill="#5C5B57">130</text>
                  <text x="368" y="52" textAnchor="middle" fontSize="13" fontWeight="800" fill="#191919">140</text>
                  <text x="434" y="120.6" textAnchor="middle" fontSize="13" fontWeight="700" fill="#5C5B57">76</text>

                  <text x="38" y="232" textAnchor="middle" fontSize="12.5" fill="#5C5B57">周五</text>
                  <text x="104" y="232" textAnchor="middle" fontSize="12.5" fill="#5C5B57">周六</text>
                  <text x="170" y="232" textAnchor="middle" fontSize="12.5" fill="#5C5B57">周日</text>
                  <text x="236" y="232" textAnchor="middle" fontSize="12.5" fill="#5C5B57">周一</text>
                  <text x="302" y="232" textAnchor="middle" fontSize="12.5" fill="#5C5B57">周二</text>
                  <text x="368" y="232" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#191919">周三</text>
                  <text x="434" y="232" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#191919">今天</text>
                </svg>
                <div className="st-week-foot">
                  <span>最高 <b>周三 140 题</b></span>
                  <span>今日 <b>76 题</b> · 截至 19:00</span>
                </div>
              </section>
            </div>

            <div className="st-links">
              <a className="card st-link tile" href="#replica/halo.html">
                <span className="st-link-ico st-ico-mint"><svg><use href="#si-ring" /></svg></span>
                <span className="st-link-tx"><b>光环</b><span>记忆场 · 5 类记忆 · 4 路召回 · 56 个可调参数</span></span>
                <span className="tile-arrow"><svg><use href="#si-arrow" /></svg></span>
              </a>
              <a className="card st-link tile" href="#replica/skills.html">
                <span className="st-link-ico st-ico-sky"><svg><use href="#si-stack" /></svg></span>
                <span className="st-link-tx"><b>技能</b><span>12 项技能 · 来自 28 讲</span></span>
                <span className="tile-arrow"><svg><use href="#si-arrow" /></svg></span>
              </a>
            </div>

          </main>
    </div>
  )
}
