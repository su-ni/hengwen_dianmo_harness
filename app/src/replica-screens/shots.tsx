import './shots.css'

export const shotsFace = "library"
export const shotsTitle = "资料 · 截图库"

export function Shots({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column' }}>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
      <symbol id="i-arrow-ur" viewBox="0 0 24 24"><path d="M7 17 17 7M8.5 7H17v8.5"/></symbol>
        </defs></svg>
      <main className="page sh-page">
        <div className="page-head sh-head">
          <div className="ph-l">
            <div className="crumb"><a href="#replica/library.html">资料</a><span>/</span><span>截图库</span></div>
            <h1 className="ph-title">截图库</h1>
            <div className="ph-sub">42 张 · 来自 第 4 讲 · 定积分</div>
          </div>
          <div className="ph-r">
            <nav className="tabs" aria-label="资料分区">
              <a className="tab" href="#replica/library.html">笔记</a>
              <a className="tab on" href="#replica/shots.html" aria-current="page">截图库</a>
              <a className="tab" href="#replica/writing.html">作文</a>
            </nav>
            <a className="btn white" href="#replica/classroom.html">← 回到课堂</a>
          </div>
        </div>

        <div className="sh-tools">
          <div className="sh-filter" role="group" aria-label="筛选讲次">
            <a className="sh-f" href="#replica/shots.html">全部讲次</a>
            <a className="sh-f on" href="#replica/shots.html" aria-current="true">第 4 讲</a>
          </div>
          <span className="sh-tools-r">按时间倒序 · 共 42 张</span>
        </div>

        <div className="sh-grid">
          <a className="shot t-mint" href="#replica/classroom.html" aria-label="32:10 换元公式，回到课堂">
            <div className="shot-thumb">
              <div className="shot-top"><span className="shot-no">FRAME 01</span><span className="shot-lec">第 4 讲</span></div>
              <span className="shot-glyph">∫</span>
              <span className="shot-time">32:10</span>
            </div>
            <div className="shot-cap"><span className="shot-name">换元公式</span><span className="shot-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><use href="#i-arrow-ur"/></svg></span></div>
          </a>
          <a className="shot t-butter" href="#replica/classroom.html" aria-label="30:08 漏乘 ½ 的坑，回到课堂">
            <div className="shot-thumb">
              <div className="shot-top"><span className="shot-no">FRAME 02</span><span className="shot-lec">第 4 讲</span></div>
              <span className="shot-glyph">½</span>
              <span className="shot-time">30:08</span>
            </div>
            <div className="shot-cap"><span className="shot-name">漏乘 ½ 的坑</span><span className="shot-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><use href="#i-arrow-ur"/></svg></span></div>
          </a>
          <a className="shot t-sky" href="#replica/classroom.html" aria-label="28:04 定积分定义，回到课堂">
            <div className="shot-thumb">
              <div className="shot-top"><span className="shot-no">FRAME 03</span><span className="shot-lec">第 4 讲</span></div>
              <span className="shot-glyph">Σ</span>
              <span className="shot-time">28:04</span>
            </div>
            <div className="shot-cap"><span className="shot-name">定积分定义</span><span className="shot-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><use href="#i-arrow-ur"/></svg></span></div>
          </a>
          <a className="shot t-mint" href="#replica/classroom.html" aria-label="24:36 例题：换元法，回到课堂">
            <div className="shot-thumb">
              <div className="shot-top"><span className="shot-no">FRAME 04</span><span className="shot-lec">第 4 讲</span></div>
              <span className="shot-glyph">u</span>
              <span className="shot-time">24:36</span>
            </div>
            <div className="shot-cap"><span className="shot-name">例题：换元法</span><span className="shot-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><use href="#i-arrow-ur"/></svg></span></div>
          </a>
          <a className="shot t-butter" href="#replica/classroom.html" aria-label="18:15 定积分的性质，回到课堂">
            <div className="shot-thumb">
              <div className="shot-top"><span className="shot-no">FRAME 05</span><span className="shot-lec">第 4 讲</span></div>
              <span className="shot-glyph">∫</span>
              <span className="shot-time">18:15</span>
            </div>
            <div className="shot-cap"><span className="shot-name">定积分的性质</span><span className="shot-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><use href="#i-arrow-ur"/></svg></span></div>
          </a>
          <a className="shot t-sky" href="#replica/classroom.html" aria-label="12:40 分割区间，回到课堂">
            <div className="shot-thumb">
              <div className="shot-top"><span className="shot-no">FRAME 06</span><span className="shot-lec">第 4 讲</span></div>
              <span className="shot-glyph">Δx</span>
              <span className="shot-time">12:40</span>
            </div>
            <div className="shot-cap"><span className="shot-name">分割区间</span><span className="shot-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><use href="#i-arrow-ur"/></svg></span></div>
          </a>
          <a className="shot t-mint" href="#replica/classroom.html" aria-label="07:20 牛顿-莱布尼茨，回到课堂">
            <div className="shot-thumb">
              <div className="shot-top"><span className="shot-no">FRAME 07</span><span className="shot-lec">第 4 讲</span></div>
              <span className="shot-glyph">F</span>
              <span className="shot-time">07:20</span>
            </div>
            <div className="shot-cap"><span className="shot-name">牛顿-莱布尼茨</span><span className="shot-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><use href="#i-arrow-ur"/></svg></span></div>
          </a>
          <a className="shot t-sky" href="#replica/classroom.html" aria-label="03:52 曲边梯形，回到课堂">
            <div className="shot-thumb">
              <div className="shot-top"><span className="shot-no">FRAME 08</span><span className="shot-lec">第 4 讲</span></div>
              <span className="shot-glyph">A</span>
              <span className="shot-time">03:52</span>
            </div>
            <div className="shot-cap"><span className="shot-name">曲边梯形</span><span className="shot-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><use href="#i-arrow-ur"/></svg></span></div>
          </a>
        </div>
      </main>
    </div>
  )
}
