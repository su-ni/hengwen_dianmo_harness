import './writing.css'
import { rpToast } from '../replica-feedback'

export const writingFace = "library"
export const writingTitle = "资料 · 作文"

export function Writing({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column' }}>
      <main className="page wr-page">
        <div className="page-head wr-head">
          <div className="ph-l">
            <div className="crumb"><a href="#replica/library.html">资料</a><span>/</span><span>作文</span></div>
            <h1 className="ph-title">作文</h1>
            <div className="ph-sub">英语 · 议论文 · 2 篇</div>
          </div>
          <div className="ph-r">
            <nav className="tabs" aria-label="资料分区">
              <a className="tab" href="#replica/library.html">笔记</a>
              <a className="tab" href="#replica/shots.html">截图库</a>
              <a className="tab on" href="#replica/writing.html" aria-current="page">作文</a>
            </nav>
            <a className="btn white" href="#replica/library.html">← 回到资料</a>
          </div>
        </div>

        <div className="wr-grid">
          <section className="card wr-main">
            <div className="wr-top">
              <span className="wr-kicker">英语 · 议论文</span>
              <span className="pill butter">待批改</span>
            </div>
            <h2 className="wr-title">The Power of Habit</h2>
            <div className="wr-meta" aria-label="2023 真题 · 议论文 · 148 词 · 待批改">
              <span>2023 真题</span><i>·</i><span>议论文</span><i>·</i><span>148 词</span><i>·</i><span>待批改</span>
            </div>

            <div className="wr-paper">
              <span className="wr-paper-cap">正文预览</span>
              <p className="wr-line">Habits shape the small choices we make every day, and those choices quietly add up.</p>
              <p className="wr-line">A good habit saves willpower: it turns a goal into something we do without thinking.</p>
              <p className="wr-line">When I began reading for twenty minutes before breakfast, I learned this for myself.<span className="wr-caret"></span></p>
            </div>

            <div className="wr-foot">
<button className="btn ink wr-write" type="button" onClick={() => rpToast('已进入写作 · 接着第三段')}>继续写</button>
              <span className="wr-foot-note">接着第三段往下写</span>
              <span className="wr-saved"><i></i>自动保存</span>
            </div>
          </section>

          <aside className="wr-side">
            <section className="card wr-list">
              <div className="wr-side-head"><b>我的作文</b><span>2 篇</span></div>
              <a className="wr-item on" href="#replica/writing.html" aria-current="page">
                <span className="wr-item-main"><b>The Power of Habit</b><em>2023 真题 · 148 词 · 待批改</em></span>
                <span className="wr-item-tag">正在写</span>
              </a>
              <a className="wr-item" href="#replica/writing.html">
                <span className="wr-item-main"><b>我的理想</b><em>2024 真题 · 132 词 · 已批改</em></span>
              </a>
            </section>

            <section className="card wr-advice">
              <div className="wr-advice-h"><b>批改建议</b><span className="pill butter">3 条</span></div>
              <div className="wr-adv-list">
                <div className="wr-adv">
                  <span className="wr-adv-n">01</span>
                  <div className="wr-adv-body">
                    <b>开头 · 观点更直接</b>
                    <p>把 <span>It is widely believed that…</span> 换成短句，第一段就亮出观点。</p>
                  </div>
                </div>
                <div className="wr-adv">
                  <span className="wr-adv-n">02</span>
                  <div className="wr-adv-body">
                    <b>论据 · 补一个例子</b>
                    <p>第三段只有观点，补上「每天晨读 20 分钟」的具体场景。</p>
                  </div>
                </div>
                <div className="wr-adv">
                  <span className="wr-adv-n">03</span>
                  <div className="wr-adv-body">
                    <b>结尾 · 句子收短</b>
                    <p><span>In conclusion</span> 换成 <span>For me</span>，两个长句拆开写。</p>
                  </div>
                </div>
              </div>
            </section>
          </aside>
        </div>
      </main>
    </div>
  )
}
