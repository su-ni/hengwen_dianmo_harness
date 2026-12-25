import './maps.css'

export const mapsFace = "classroom"
export const mapsTitle = "导图库"

export function Maps({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim">
      <main className="page">
        <div className="page-head">
          <div className="ph-l">
            <div className="crumb"><a href="#replica/classroom.html">课堂</a><span>/</span><span>导图库</span></div>
            <h1 className="ph-title">导图库</h1>
            <p className="ph-sub">12 张导图 · 6 个讲次 · 最近编辑 12-17</p>
          </div>
          <div className="ph-r">
            <a className="btn white" href="#replica/classroom.html">← 回第 4 讲</a>
            <a className="btn ink" href="#replica/canvas.html">打开第 4 讲导图 →</a>
          </div>
        </div>

        <div className="mp-tools">
          <span className="chip" style={{ background: 'var(--butter)', boxShadow: 'inset 0 0 0 1px rgba(25,25,25,.1)' }}>全部 12</span>
          <span className="chip">按讲次</span>
          <span className="chip">错题导图</span>
          <span className="chip">我收藏的</span>
          <span className="mp-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/></svg>搜索导图…</span>
          <a className="btn ghost sm" href="#replica/guide.html" style={{ marginLeft: 'auto' }}>导图怎么用 →</a>
        </div>

        <section className="mp-grid" aria-label="全部导图">
          <a className="mp-card bg-sky" data-vt-share="map" href="#replica/canvas.html">
            <div className="mp-top"><b>第 4 讲 · 定积分</b><span className="mp-n">12 节点 · 12-17</span><span className="mp-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9"/></svg></span></div>
            <div className="mp-art">
              <svg viewBox="0 0 420 150" aria-hidden="true"><path d="M90 75H155M155 75 220 36M155 75 220 114" stroke="rgba(25,25,25,.28)" strokeWidth="1.5"/><rect x="24" y="57" width="66" height="36" rx="11" fill="#fff"/><text x="57" y="80" textAnchor="middle" fontSize="14" fontWeight="800" fill="#191919">定积分</text><rect x="155" y="18" width="92" height="36" rx="11" fill="#fff"/><text x="201" y="41" textAnchor="middle" fontSize="12" fontWeight="700" fill="#191919">换元积分法</text><rect x="155" y="96" width="92" height="36" rx="11" fill="#fff"/><text x="201" y="119" textAnchor="middle" fontSize="12" fontWeight="700" fill="#191919">分部积分法</text><rect x="259" y="57" width="124" height="36" rx="11" fill="#fff"/><text x="321" y="80" textAnchor="middle" fontSize="12" fontWeight="700" fill="#191919">牛顿-莱布尼茨公式</text></svg>
            </div>
            <div className="mp-bottom"><span className="pill mint">当前 · 在学</span><span>第 4 讲 · 定积分 · 12 节点</span></div>
          </a>

          <a className="mp-card" href="#replica/canvas.html">
            <div className="mp-top"><b>第 1 讲 · 函数与极限</b><span className="mp-n">18 节点 · 12-15</span><span className="mp-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9"/></svg></span></div>
            <div className="mp-art">
              <svg viewBox="0 0 420 150" aria-hidden="true"><path d="M60 75H170M170 75 300 35M170 75 300 115" stroke="rgba(25,25,25,.25)" strokeWidth="1.5"/><rect x="20" y="57" width="60" height="36" rx="11" fill="#FFF0C2"/><text x="50" y="80" textAnchor="middle" fontSize="13" fontWeight="800" fill="#191919">极限</text><rect x="170" y="18" width="120" height="36" rx="11" fill="#FFF0C2"/><text x="230" y="41" textAnchor="middle" fontSize="12" fontWeight="700" fill="#191919">两个重要极限</text><rect x="170" y="97" width="120" height="36" rx="11" fill="#FFF0C2"/><text x="230" y="120" textAnchor="middle" fontSize="12" fontWeight="700" fill="#191919">等价无穷小</text></svg>
            </div>
            <div className="mp-bottom"><span className="pill">已学</span><span>第 1 讲 · 18 节点</span></div>
          </a>

          <a className="mp-card" href="#replica/canvas.html">
            <div className="mp-top"><b>第 2 讲 · 导数与微分</b><span className="mp-n">14 节点 · 12-14</span><span className="mp-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9"/></svg></span></div>
            <div className="mp-art">
              <svg viewBox="0 0 420 150" aria-hidden="true"><path d="M70 75H180M180 75 300 38M180 75 300 112" stroke="rgba(25,25,25,.25)" strokeWidth="1.5"/><rect x="20" y="57" width="72" height="36" rx="11" fill="#DCE9FF"/><text x="56" y="80" textAnchor="middle" fontSize="13" fontWeight="800" fill="#191919">导数</text><rect x="180" y="20" width="110" height="36" rx="11" fill="#DCE9FF"/><text x="235" y="43" textAnchor="middle" fontSize="12" fontWeight="700" fill="#191919">导数的定义</text><rect x="180" y="96" width="110" height="36" rx="11" fill="#DCE9FF"/><text x="235" y="119" textAnchor="middle" fontSize="12" fontWeight="700" fill="#191919">求导法则</text></svg>
            </div>
            <div className="mp-bottom"><span className="pill">已学</span><span>第 2 讲 · 14 节点</span></div>
          </a>

          <a className="mp-card" href="#replica/canvas.html">
            <div className="mp-top"><b>第 3 讲 · 微分中值定理</b><span className="mp-n">9 节点 · 12-13</span><span className="mp-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9"/></svg></span></div>
            <div className="mp-art">
              <svg viewBox="0 0 420 150" aria-hidden="true"><path d="M70 75H190M190 75 310 40M190 75 310 110" stroke="rgba(25,25,25,.25)" strokeWidth="1.5"/><rect x="18" y="57" width="84" height="36" rx="11" fill="#D7F2E4"/><text x="60" y="80" textAnchor="middle" fontSize="13" fontWeight="800" fill="#191919">中值定理</text><rect x="190" y="22" width="110" height="36" rx="11" fill="#D7F2E4"/><text x="245" y="45" textAnchor="middle" fontSize="12" fontWeight="700" fill="#191919">罗尔定理</text><rect x="190" y="96" width="110" height="36" rx="11" fill="#D7F2E4"/><text x="245" y="119" textAnchor="middle" fontSize="12" fontWeight="700" fill="#191919">拉格朗日中值</text></svg>
            </div>
            <div className="mp-bottom"><span className="pill">已学</span><span>第 3 讲 · 9 节点</span></div>
          </a>

          <a className="mp-card" href="#replica/canvas.html">
            <div className="mp-top"><b>第 5 讲 · 不定积分</b><span className="mp-n">10 节点 · 12-12</span><span className="mp-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9"/></svg></span></div>
            <div className="mp-art">
              <svg viewBox="0 0 420 150" aria-hidden="true"><path d="M70 75H190M190 75 300 42M190 75 300 110" stroke="rgba(25,25,25,.25)" strokeWidth="1.5"/><rect x="18" y="57" width="86" height="36" rx="11" fill="#FCE4E4"/><text x="61" y="80" textAnchor="middle" fontSize="13" fontWeight="800" fill="#191919">不定积分</text><rect x="190" y="24" width="110" height="36" rx="11" fill="#FCE4E4"/><text x="245" y="47" textAnchor="middle" fontSize="12" fontWeight="700" fill="#191919">基本积分表</text><rect x="190" y="96" width="110" height="36" rx="11" fill="#FCE4E4"/><text x="245" y="119" textAnchor="middle" fontSize="12" fontWeight="700" fill="#191919">第一类换元</text></svg>
            </div>
            <div className="mp-bottom"><span className="pill">待学</span><span>第 5 讲 · 10 节点</span></div>
          </a>

          <a className="mp-card" href="#replica/canvas.html">
            <div className="mp-top"><b>错题 · 换元积分法</b><span className="mp-n">8 节点 · 12-16</span><span className="mp-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9"/></svg></span></div>
            <div className="mp-art">
              <svg viewBox="0 0 420 150" aria-hidden="true"><path d="M80 75H210M210 75 320 40M210 75 320 110" stroke="rgba(25,25,25,.25)" strokeWidth="1.5"/><rect x="20" y="57" width="90" height="36" rx="11" fill="#fff"/><text x="65" y="80" textAnchor="middle" fontSize="13" fontWeight="800" fill="#191919">换元三步</text><rect x="210" y="22" width="100" height="36" rx="11" fill="#FFF0C2"/><text x="260" y="45" textAnchor="middle" fontSize="12" fontWeight="700" fill="#191919">换元</text><rect x="210" y="96" width="100" height="36" rx="11" fill="#FFF0C2"/><text x="260" y="119" textAnchor="middle" fontSize="12" fontWeight="700" fill="#191919">换上下限</text></svg>
            </div>
            <div className="mp-bottom"><span className="pill pink">错题导图</span><span>来自 2 道错题 · 8 节点</span></div>
          </a>
        </section>

        <div className="mp-foot">
          <span>导图来源：课堂板书 · 错题整理 · 新建</span>
          <a href="#replica/classroom.html">← 回课堂</a>
          <a href="#replica/canvas.html">打开第 4 讲导图 →</a>
          <a href="#replica/course.html">看全部 28 讲 →</a>
          <span style={{ marginLeft: 'auto' }}>共 12 张 · 显示 6 张</span>
        </div>
      </main>
    </div>
  )
}

