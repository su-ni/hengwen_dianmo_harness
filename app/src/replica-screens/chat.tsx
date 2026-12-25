import { useRef, useState } from 'react'
import './chat.css'
import { rpToast } from '../replica-feedback'

export const chatFace = "chat"
export const chatTitle = "对话"

export function Chat({ go }: { go?: (f: string) => void }) {
  const [sent, setSent] = useState<string[]>([])
  const box = useRef<HTMLTextAreaElement>(null)
  const send = () => {
    const v = (box.current?.value || '').trim()
    if (!v) { rpToast('先写一句要问的'); box.current?.focus(); return }
    setSent(s => [...s, v])
    if (box.current) box.current.value = ''
    rpToast('已发送 · 点墨正在查课堂、笔记与错题')
  }
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column' }}>
      <main className="page">

        <div className="page-head">
          <div className="ph-l">
            <div className="ph-kicker">工作区 · 对话</div>
            <h1 className="ph-title">对话</h1>
            <div className="ph-sub">演示 · 专升本备考 · 工作区对话</div>
          </div>
          <div className="ph-r">
            <a className="chip ch-ctx" href="#replica/classroom.html">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.2" /><path d="M12 7.6V12l3 1.8" /></svg>
              上下文 · 第 4 讲 定积分 32:10
            </a>
          </div>
        </div>

        <div className="ch-grid">

          <section className="card ch-room" aria-label="与衡文点墨的对话">
            <div className="ch-head">
              <div className="ch-agent">
                <span className="ch-ava">墨</span>
                <div className="ch-agent-txt">
                  <b>衡文点墨</b>
                  <span className="ch-status"><i className="dot"></i>本地模型 · 已接入工作区记忆</span>
                </div>
              </div>
              <div className="ch-head-r">
                <span className="chip">第 4 讲 · 定积分</span>
                <span className="chip">本讲笔记 3 条</span>
              </div>
            </div>

            <div className="ch-stream">
              <div className="ch-time"><span>今天 · 12-17</span></div>

              <div className="ch-me"><p>定积分和不定积分怎么区分？</p></div>
              <div className="ch-bot">
                <span className="ch-ava sm">墨</span>
                <div className="ch-bubble">
                  <p>定积分有上下限，算出来是一个数；不定积分没有上下限，算出来是一族原函数。</p>
                </div>
              </div>

              <div className="ch-me"><p>第 4 讲里换元积分法那块没懂</p></div>
              <div className="ch-bot">
                <span className="ch-ava sm">墨</span>
                <div className="ch-bubble">
                  <p>换元积分法记住一句话：换元就换限。令 u = 2x + 1，x 从 0 到 1 时 u 从 1 到 3，原式 = ∫₁³ u³ · ½ du = 10，选 B。</p>
                  <p>你在 32:10 停下来的那句「上下限跟着 u 走」说的就是这一步——u 换了，上下限也要一起换，不能还写 0 到 1。</p>
                  <a className="ch-src" href="#replica/classroom.html">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="6" width="12.5" height="12" rx="3" /><path d="M15.5 10.2l5-2.7v9l-5-2.7z" /></svg>
                    依据：课堂 32:10
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                  </a>
                </div>
              </div>

              <div className="ch-tools">
                <span className="ch-tools-title">工具调用摘要</span>
                <span className="ch-tool"><code>kb_search</code><b>3 条</b></span>
                <span className="ch-tool mem"><code>memory_recall</code><b>2 条</b></span>
                <span className="ch-tools-state"><i className="dot"></i>已返回</span>
              </div>

              <div className="ch-sugs">
                <span className="ch-sugs-lbl">接着问</span>
                <span className="ch-sug" onClick={() => { if (box.current) { box.current.value = '为什么令 u = 2x + 1？'; box.current.focus() } }}>为什么令 u = 2x + 1？</span>
                <span className="ch-sug" onClick={() => { if (box.current) { box.current.value = '再来一道同型题'; box.current.focus() } }}>再来一道同型题</span>
                <span className="ch-sug" onClick={() => go?.('wrong.html')}>看看我的错题</span>
              </div>
            </div>

            {sent.map((q, i) => (
              <div key={i}>
                <div className="ch-me"><p>{q}</p></div>
                <div className="ch-bot"><span className="ch-ava sm">墨</span><div className="ch-bubble"><p>收到。我去查一下「{q}」相关的课堂、笔记和错题。</p></div></div>
              </div>
            ))}

            <div className="ch-compose">
              <div className="ch-input">
                <span className="ch-plus"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13" /></svg></span>
                <textarea rows={1} placeholder="问一句…" aria-label="问一句" ref={box} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}></textarea>
                <button className="ch-send" type="button" aria-label="发送" onClick={send}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
                </button>
              </div>
              <div className="ch-compose-foot">
                <span>回答会引用课堂、笔记、错题与本工作区记忆</span>
                <span><span className="ch-kbd">Enter</span> 发送 · <span className="ch-kbd">Shift</span> + <span className="ch-kbd">Enter</span> 换行</span>
              </div>
            </div>
          </section>

          <aside className="ch-side">
            <section className="card ch-mem" aria-labelledby="chMemTitle">
              <div className="ch-side-head">
                <span className="tile-ico" style={{ background: 'var(--mint)' }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3.5l1.9 4.8 4.8 1.9-4.8 1.9L12 17l-1.9-4.9L5.3 10.2l4.8-1.9z" /><path d="M18.5 16.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" /></svg></span>
                <h2 id="chMemTitle">相关记忆</h2>
                <span className="pill mint">2 条</span>
              </div>
              <div className="ch-mem-list">
                <article className="ch-mem-item">
                  <div className="ch-mem-top"><span className="ch-mem-tag">薄弱点</span><span className="ch-mem-time">09-28 对话</span></div>
                  <p>换元之后总忘记改上下限，连着三道题都错在这一步。</p>
                </article>
                <article className="ch-mem-item">
                  <div className="ch-mem-top"><span className="ch-mem-tag sky">错题</span><span className="ch-mem-time">12-15</span></div>
                  <p>∫₀¹ (2x+1)³ dx：你选了 C，正确答案 B。</p>
                </article>
              </div>
              <div className="ch-mem-foot">
                <span><i className="dot"></i>memory_recall · 2 条</span>
                <span>本工作区</span>
              </div>
            </section>

            <section className="card ch-sess" aria-labelledby="chSessTitle">
              <div className="ch-side-head">
                <span className="tile-ico" style={{ background: 'var(--sky)' }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 6.5h15v10.4h-7.2L8 20.4v-3.5H4.5z" /></svg></span>
                <h2 id="chSessTitle">本会话</h2>
                <span className="pill">4 条消息</span>
              </div>
              <div className="ch-sess-body">
                <span className="stat-num">4</span><span className="ch-sess-unit">条消息</span>
                <span className="ch-sess-meta">2 轮问答<br />2 次工具调用</span>
              </div>
            </section>

            <nav className="ch-links" aria-label="接着去哪">
              <a className="btn white" href="#replica/today.html">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
                回到今日
              </a>
              <a className="btn ink" href="#replica/classroom.html">回看课堂 32:10 →</a>
            </nav>
          </aside>

        </div>

      </main>
    </div>
  )
}
