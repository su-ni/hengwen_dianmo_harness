import { useState } from 'react'
import './canvas.css'
import { rpToast } from '../replica-feedback'

export const canvasFace = "classroom"
export const canvasTitle = "本讲导图"

export function Canvas({ go }: { go?: (f: string) => void }) {
  const [zoom, setZoom] = useState(100)
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column' }}>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <symbol id="cv-i-nodes" viewBox="0 0 24 24">
            <circle cx="6" cy="6.5" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <circle cx="18" cy="9" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <circle cx="9" cy="18" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M8.4 7.2l7.1 1.3M7.4 8.9l1.2 6.6M16.6 11.2l-5.6 4.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </symbol>
          <symbol id="cv-i-fit" viewBox="0 0 24 24">
            <path d="M4.5 9V4.5H9M19.5 9V4.5H15M4.5 15v4.5H9M19.5 15v4.5H15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </symbol>
          <symbol id="cv-i-down" viewBox="0 0 24 24">
            <path d="M12 4v11M7.5 11.5L12 16l4.5-4.5M5 20h14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </symbol>
        </defs>
      </svg>

      <main className="page">
        <div className="page-head">
          <div className="ph-l">
            <div className="crumb"><a href="#replica/classroom.html">课堂</a><span>/</span><a href="#replica/maps.html">导图库</a><span>/</span><span>第 4 讲 · 定积分</span></div>
            <h1 className="ph-title">本讲导图</h1>
            <div className="ph-sub">第 4 讲 · 定积分 · 12 个节点</div>
          </div>
          <div className="ph-r">
            <a className="btn ghost" href="#replica/maps.html">← 全部导图</a>
            <a className="btn ghost" href="#replica/classroom.html">← 回到课堂</a>
            <a className="btn ink" href="#replica/practice.html">本讲练习 →</a>
          </div>
        </div>

        <div className="cv-bar card">
          <span className="cv-bar-name"><span className="tile-ico"><svg className="cv-ic"><use href="#cv-i-nodes" /></svg></span>第 4 讲 · 定积分</span>
          <span className="cv-count">12 个节点</span>
          <span className="cv-sp"></span>
          <span className="cv-hint">拖动节点 · 滚轮缩放</span>
          <div className="cv-zoom">
            <button type="button" aria-label="缩小" onClick={() => setZoom(z => Math.max(60, z - 10))}>−</button>
            <span className="cv-zoom-val">{zoom}%</span>
            <button type="button" aria-label="放大" onClick={() => setZoom(z => Math.min(180, z + 10))}>＋</button>
          </div>
          <span className="cv-div"></span>
          <button className="btn white sm" type="button" onClick={() => setZoom(100)}><svg className="cv-ic"><use href="#cv-i-fit" /></svg>适应画布</button>
          <button className="btn white sm" type="button" onClick={() => rpToast('已导出：第 4 讲 · 定积分 导图.svg')}><svg className="cv-ic"><use href="#cv-i-down" /></svg>导出</button>
        </div>

        <section className="card cv-canvas" data-vt-share="map">
          <svg className="cv-graph" viewBox="0 0 1360 600" preserveAspectRatio="xMidYMid meet" role="img" aria-label="第 4 讲 定积分 知识导图：中心为定积分，四个分支为定积分的几何意义、换元积分法、分部积分法、牛顿-莱布尼茨公式，共 12 个节点" style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'center center', transition: 'transform .24s cubic-bezier(.4,0,.2,1)' }}>
            <defs>
              <pattern id="cv-dots" width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.15" fill="#191919" fillOpacity=".09" />
              </pattern>
              <filter id="cv-shadow" x="-20%" y="-30%" width="140%" height="170%">
                <feDropShadow dx="0" dy="5" stdDeviation="7" floodColor="#191919" floodOpacity=".09" />
              </filter>
            </defs>
            <rect width="1360" height="600" fill="url(#cv-dots)" />

            <g fill="none" stroke="#191919" strokeOpacity=".18" strokeWidth="1.6" strokeLinecap="round">
              <path d="M620 256 C560 220 430 180 360 132" />
              <path d="M740 256 C800 220 930 180 1000 132" />
              <path d="M620 344 C560 380 430 420 360 468" />
              <path d="M740 344 C800 380 930 420 1000 468" />
              <path d="M220 88 C217 75 215 62 212 51" />
              <path d="M220 108 C217 114 215 119 212 121" />
              <path d="M1140 88 C1143 75 1145 62 1148 51" />
              <path d="M1140 108 C1143 114 1145 119 1148 121" />
              <path d="M220 486 C217 470 215 455 212 447" />
              <path d="M220 516 C217 517 215 518 212 519" />
              <path d="M1140 502 H1148" />
            </g>

            <g filter="url(#cv-shadow)">
              <rect x="576" y="256" width="208" height="88" rx="24" fill="#191919" />
              <text x="680" y="286" textAnchor="middle" fontSize="12" fontWeight="700" fill="#A7A6A1" letterSpacing="1.4">第 4 讲</text>
              <text x="680" y="324" textAnchor="middle" fontFamily="Songti SC, STSong, Noto Serif SC, SimSun, Georgia, serif" fontSize="32" fontWeight="700" fill="#FFFFFF" letterSpacing="1.5">定积分</text>
            </g>

            <g filter="url(#cv-shadow)">
              <rect x="220" y="64" width="280" height="68" rx="18" fill="#DCE9FF" />
              <text x="240" y="88" fontSize="12" fontWeight="700" fill="#22479E" opacity=".62">01</text>
              <text x="360" y="107" textAnchor="middle" fontSize="20" fontWeight="800" fill="#191919">定积分的几何意义</text>
            </g>
            <g>
              <rect x="16" y="28" width="196" height="46" rx="13" fill="#F3F8FF" stroke="#B9CFF2" strokeWidth="1.2" />
              <text x="114" y="57" textAnchor="middle" fontSize="17" fontWeight="700" fill="#191919">面积</text>
              <rect x="16" y="98" width="196" height="46" rx="13" fill="#F3F8FF" stroke="#B9CFF2" strokeWidth="1.2" />
              <text x="114" y="127" textAnchor="middle" fontSize="17" fontWeight="700" fill="#191919">旋转体体积</text>
            </g>

            <g filter="url(#cv-shadow)">
              <rect x="860" y="64" width="280" height="68" rx="18" fill="#D7F2E4" />
              <text x="880" y="88" fontSize="12" fontWeight="700" fill="#175C43" opacity=".62">02</text>
              <text x="1000" y="107" textAnchor="middle" fontSize="20" fontWeight="800" fill="#191919">换元积分法</text>
            </g>
            <g>
              <rect x="1148" y="28" width="196" height="46" rx="13" fill="#F1FAF5" stroke="#A9DCC5" strokeWidth="1.2" />
              <text x="1246" y="57" textAnchor="middle" fontFamily="ui-monospace, Consolas, monospace" fontSize="17" fontWeight="700" fill="#191919">u=2x+1</text>
              <rect x="1148" y="98" width="196" height="46" rx="13" fill="#F1FAF5" stroke="#A9DCC5" strokeWidth="1.2" />
              <text x="1246" y="127" textAnchor="middle" fontSize="17" fontWeight="700" fill="#191919">换元必换限</text>
            </g>

            <g filter="url(#cv-shadow)">
              <rect x="220" y="468" width="280" height="68" rx="18" fill="#FFF0C2" />
              <text x="240" y="492" fontSize="12" fontWeight="700" fill="#7A5600" opacity=".62">03</text>
              <text x="360" y="511" textAnchor="middle" fontSize="20" fontWeight="800" fill="#191919">分部积分法</text>
            </g>
            <g>
              <rect x="16" y="424" width="196" height="46" rx="13" fill="#FFFAEA" stroke="#E8D28F" strokeWidth="1.2" />
              <text x="114" y="453" textAnchor="middle" fontFamily="Georgia, Songti SC, serif" fontSize="14.5" fontWeight="700" fill="#191919">∫u dv = uv − ∫v du</text>
              <rect x="16" y="496" width="196" height="46" rx="13" fill="#FFFAEA" stroke="#E8D28F" strokeWidth="1.2" />
              <text x="114" y="525" textAnchor="middle" fontSize="17" fontWeight="700" fill="#191919">反对幂指三</text>
            </g>

            <g filter="url(#cv-shadow)">
              <rect x="860" y="468" width="280" height="68" rx="18" fill="#F4F3EE" stroke="#191919" strokeOpacity=".12" strokeWidth="1.4" />
              <text x="880" y="492" fontSize="12" fontWeight="700" fill="#5C5B57" opacity=".62">04</text>
              <text x="1000" y="511" textAnchor="middle" fontSize="20" fontWeight="800" fill="#191919">牛顿-莱布尼茨公式</text>
            </g>
            <g>
              <rect x="1148" y="479" width="196" height="46" rx="13" fill="#F7F6F2" stroke="#CFCDC6" strokeWidth="1.2" />
              <text x="1246" y="508" textAnchor="middle" fontFamily="Georgia, Songti SC, serif" fontSize="17" fontWeight="700" fill="#191919">F(b) − F(a)</text>
            </g>
          </svg>

          <div className="cv-foot">
            <span>来自第 4 讲</span><i>·</i><span>上次编辑 12-16</span><i>·</i><span>12 个节点</span>
          </div>
        </section>
      </main>
    </div>
  )
}

