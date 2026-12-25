import './library.css'
import { rpToast } from '../replica-feedback'

export const libraryFace = "library"
export const libraryTitle = "资料 · 笔记"

export function Library({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim">
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
        <symbol id="i-note" viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h8" /></symbol>
        <symbol id="i-arrow-ur" viewBox="0 0 24 24"><path d="M7 17 17 7M8.5 7H17v8.5" /></symbol>
        <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5.5v13M5.5 12h13" /></symbol>
      </defs></svg>
      <main className="page li-page">
        <div className="page-head li-head">
          <div className="ph-l">
            <div className="ph-kicker">资料 · 笔记</div>
            <h1 className="ph-title">资料</h1>
            <div className="ph-sub">全部笔记 · 6 条</div>
          </div>
          <div className="ph-r">
            <nav className="tabs" aria-label="资料分区">
              <a className="tab on" href="#replica/library.html" aria-current="page">笔记</a>
              <a className="tab" href="#replica/shots.html">截图库</a>
              <a className="tab" href="#replica/writing.html">作文</a>
            </nav>
        <button className="btn ink li-new" type="button" onClick={() => rpToast('已新建笔记 · 未命名笔记')}>＋ 新建笔记</button>
          </div>
        </div>

        <div className="li-grid">
          <section className="card li-list" aria-label="笔记列表">
            <div className="li-bar">
              <span className="li-bar-t">全部笔记</span>
              <span className="li-bar-c">6 条</span>
              <span className="li-bar-sort">按最近编辑 ↓</span>
            </div>

            <article className="li-row">
              <span className="li-num">01</span>
              <div className="li-body">
                <h2 className="li-title">定积分 · 换元法错题整理</h2>
                <p className="li-sum">换元三步：换元、换微分、换上下限。u = 2x+1，du = 2dx，x: 0→1 则 u: 1→3。</p>
                <div className="li-meta">
                  <span className="li-src"><em>来源</em>第 4 讲 · 12-16</span>
                  <span className="li-tags"><span className="pill mint">换元法</span><span className="pill pink">错题</span></span>
                </div>
              </div>
            </article>

            <article className="li-row">
              <span className="li-num">02</span>
              <div className="li-body">
                <h2 className="li-title">定积分 · 定积分的几何意义</h2>
                <p className="li-sum">定积分是有向面积：x 轴上方取正、下方取负；求平面面积要分段加绝对值。</p>
                <div className="li-meta">
                  <span className="li-src"><em>来源</em>第 4 讲 · 08:45</span>
                  <span className="li-tags"><span className="pill butter">概念</span></span>
                </div>
              </div>
            </article>

            <article className="li-row">
              <span className="li-num">03</span>
              <div className="li-body">
                <h2 className="li-title">极限 · 等价无穷小替换</h2>
                <p className="li-sum">x→0 时 sin x ~ x，ln(1+x) ~ x；加减法里不能随手替换，先化成乘除。</p>
                <div className="li-meta">
                  <span className="li-src"><em>来源</em>第 1 讲 · 21:30</span>
                  <span className="li-tags"><span className="pill butter">公式</span></span>
                </div>
              </div>
            </article>

            <article className="li-row">
              <span className="li-num">04</span>
              <div className="li-body">
                <h2 className="li-title">英语 · 定语从句</h2>
                <p className="li-sum">先行词、关系词、从句三件事；that 不能直接跟在介词后面。</p>
                <div className="li-meta">
                  <span className="li-src"><em>来源</em>英语 · 语法第 2 讲</span>
                  <span className="li-tags"><span className="pill">语法</span></span>
                </div>
              </div>
            </article>

            <article className="li-row">
              <span className="li-num">05</span>
              <div className="li-body">
                <h2 className="li-title">议论文 · 开头三句框架</h2>
                <p className="li-sum">亮观点 → 给理由 → 引例子，三句话把立场说清。</p>
                <div className="li-meta">
                  <span className="li-src"><em>来源</em>英语作文 · 第 3 篇</span>
                  <span className="li-tags"><span className="pill mint">作文</span></span>
                </div>
              </div>
            </article>

            <article className="li-row">
              <span className="li-num">06</span>
              <div className="li-body">
                <h2 className="li-title">错题：换元漏乘 ½</h2>
                <p className="li-sum">u = 2x+1 时 du = 2dx，dx = du/2；u⁴/8 已经含 ½，别再乘一次。</p>
                <div className="li-meta">
                  <span className="li-src"><em>来源</em>第 4 讲 · 32:10</span>
                  <span className="li-tags"><span className="pill pink">错题</span><span className="pill mint">换元法</span></span>
                </div>
              </div>
            </article>
          </section>

          <aside className="li-side">
            <a className="card tile li-class" href="#replica/classroom.html">
              <div className="tile-head">
                <span className="tile-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><use href="#i-note" /></svg></span>
                <span>本讲笔记</span>
                <span className="tile-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><use href="#i-arrow-ur" /></svg></span>
              </div>
              <div className="li-class-n"><span className="stat-num">6</span><span className="li-class-u">条</span></div>
              <div className="li-class-t">第 4 讲 · 定积分</div>
              <p className="li-class-p">课堂 32:10 的换元推导，都在这一讲里。</p>
              <div className="li-class-prog">
                <div className="li-class-prog-top"><span>已看到</span><b>32:10</b><span>/ 48:20</span></div>
                <div className="li-class-prog-bar"><i></i></div>
              </div>
              <div className="tile-foot"><b>本讲笔记 3 条 →</b></div>
            </a>

            <div className="card li-tagbox">
              <div className="li-tagbox-h">标签 <span>6 条笔记</span></div>
              <div className="li-taglist">
                <span className="pill mint">换元法</span>
                <span className="pill pink">错题</span>
                <span className="pill butter">概念</span>
                <span className="pill butter">公式</span>
                <span className="pill">语法</span>
                <span className="pill">作文</span>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  )
}
