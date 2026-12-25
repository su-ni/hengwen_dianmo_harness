import { useEffect, useRef, useState } from 'react'
import './home.css'
import { rpToast } from '../replica-feedback'

export const homeFace = "home"
export const homeTitle = "首页"

export function Home({ go }: { go?: (f: string) => void }) {
  const homeInput = useRef<HTMLInputElement>(null)
  const placeholders = ['继续说说你的需求…', '比如：帮我排一周计划', '比如：帮我找一门计算机课']
  const [phIdx, setPhIdx] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setPhIdx(i => (i + 1) % 3), 3600)
    return () => window.clearInterval(t)
  }, [])
  const say = () => {
    const v = (homeInput.current?.value || '').trim()
    if (!v) { rpToast('先说说你想学什么'); homeInput.current?.focus(); return }
    rpToast('已发送 · 点墨开始搜课 / 核时长 / 排计划')
    if (homeInput.current) homeInput.current.value = ''
  }
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      <svg className="hm-sprite" width="0" height="0" aria-hidden="true">
        <defs>
          <symbol id="hm-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></symbol>
          <symbol id="hm-up" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17L17 7M8.5 7H17v8.5" /></symbol>
          <symbol id="hm-plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M12 5.5v13M5.5 12h13" /></symbol>
          <symbol id="hm-chat" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M4 6.2A2.2 2.2 0 0 1 6.2 4h11.6A2.2 2.2 0 0 1 20 6.2v8.1a2.2 2.2 0 0 1-2.2 2.2H10.4L6 19.8v-3.3A2 2 0 0 1 4 14.5z" /></symbol>
          <symbol id="hm-layers" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3.5l8.5 4.5-8.5 4.5L3.5 8z" /><path d="M3.5 12.5L12 17l8.5-4.5" /><path d="M3.5 16.2L12 20.7l8.5-4.5" opacity=".55" /></symbol>
          <symbol id="hm-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.6l4.6 4.6L19 7.6" /></symbol>
          <symbol id="hm-spark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M12 3.2l1.9 5.9 5.9 1.9-5.9 1.9L12 18.8l-1.9-5.9-5.9-1.9 5.9-1.9z" /></symbol>
          <symbol id="hm-shield" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3.2l7.2 2.8v5.4c0 4.3-2.9 7.8-7.2 9.4-4.3-1.6-7.2-5.1-7.2-9.4V6z" /><path d="M9 12l2.2 2.2L15.2 10" /></symbol>
          <symbol id="hm-send" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" /></symbol>
          <symbol id="hm-search" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></symbol>
        </defs>
      </svg>

      <main className="page hm-main">
        <aside className="hm-side">
          <a className="hm-brand" href="#replica/home.html" aria-label="衡文点墨 HARNESS 首页">
            <span className="hm-brand-mark">墨</span>
            <span>
              <span className="hm-brand-name">衡文点墨</span>
              <span className="hm-brand-tag">HARNESS</span>
            </span>
          </a>

          <a className="btn ink hm-new" href="#replica/chat.html">＋ 新会话</a>

          <div className="hm-side-label">会话<span>3</span></div>
          <nav className="hm-sess" aria-label="会话">
            <a className="hm-sess-item on" href="#replica/chat.html" aria-current="page">
              <svg><use href="#hm-chat" /></svg>
              <span className="hm-sess-name">备考专升本计算机</span>
              <span className="hm-sess-now">当前</span>
            </a>
            <a className="hm-sess-item" href="#replica/chat.html">
              <svg><use href="#hm-chat" /></svg>
              <span className="hm-sess-name">高数 · 定积分</span>
            </a>
            <a className="hm-sess-item" href="#replica/chat.html">
              <svg><use href="#hm-chat" /></svg>
              <span className="hm-sess-name">英语 · 定语从句</span>
            </a>
          </nav>

          <div className="hm-side-label">工作区<span>1</span></div>
          <a className="hm-ws" href="#replica/overview.html">
            <span className="hm-ws-ico"><svg><use href="#hm-layers" /></svg></span>
            <span className="hm-ws-info">
              <b>演示 · 专升本备考</b>
              <em>· 2027-03-15 考试</em>
            </span>
            <span className="hm-ws-go"><svg><use href="#hm-up" /></svg></span>
          </a>
          <button className="hm-new-ws" type="button" onClick={() => rpToast('已新建工作区 · 去和点墨说一句需求')}>＋ 新建工作区</button>

          <div className="hm-side-foot">
            <i className="dot"></i>本地优先
            <span className="hm-foot-links"><a href="#replica/search.html">搜索</a><a href="#replica/settings.html">设置</a></span>
          </div>
        </aside>

        <section className="hm-conv">
          <div className="hm-top">
            <span className="hm-top-ava">墨</span>
            <span className="hm-top-name">备考专升本计算机</span>
            <span className="hm-top-sep">·</span>
            <span className="hm-top-model mono">deepseek-chat</span>
            <span className="hm-top-sep">·</span>
            <span className="hm-top-perm">先问我</span>
            <span className="hm-top-sp"></span>
            <span className="hm-top-state"><i className="dot"></i>本地优先</span>
          </div>

          <div className="hm-thread">
            <div className="hm-thread-in">
              <div className="hm-dayline">今天 · 2026 年 12 月 17 日 · 周四</div>

              <div className="hm-greet">
                <span className="hm-ai-ava">墨</span>
                <p>我是点墨。说说你要考什么、什么时候考、每天能学多久，我来搜课、核时长、入库、排计划。</p>
              </div>

              <div className="hm-user-row">
                <p className="hm-user-bubble">我要备考专升本计算机，2027 年 3 月考试，每天能学 120 分钟。</p>
              </div>

              <div className="hm-ai-row">
                <span className="hm-ai-ava">墨</span>
                <div className="hm-ai-col">
                  <section className="hm-exec" aria-label="点墨执行过程">
                    <div className="hm-exec-head">
                      <span className="hm-exec-title"><svg><use href="#hm-spark" /></svg>点墨 · 执行过程</span>
                      <span className="hm-exec-stat">4 步 · 已完成</span>
                    </div>
                    <div className="hm-steps">
                      <div className="hm-step">
                        <div className="hm-step-top"><span className="hm-step-num">01</span><span className="hm-step-tool hm-t-mint">bili_search</span></div>
                        <div className="hm-step-res">搜到 4 门课</div>
                        <div className="hm-step-note">「专升本 计算机」· 4 门候选</div>
                      </div>
                      <span className="hm-step-arr" aria-hidden="true"><svg><use href="#hm-arrow" /></svg></span>
                      <div className="hm-step">
                        <div className="hm-step-top"><span className="hm-step-num">02</span><span className="hm-step-tool hm-t-sky">bili_pages</span></div>
                        <div className="hm-step-res">核时长</div>
                        <div className="hm-step-note">逐讲核对 · 28 讲时长已确认</div>
                      </div>
                      <span className="hm-step-arr" aria-hidden="true"><svg><use href="#hm-arrow" /></svg></span>
                      <div className="hm-step">
                        <div className="hm-step-top"><span className="hm-step-num">03</span><span className="hm-step-tool hm-t-butter">course_add</span></div>
                        <div className="hm-step-res">入库</div>
                        <div className="hm-step-note">写入课程库 · 先问过你，已允许</div>
                      </div>
                      <span className="hm-step-arr" aria-hidden="true"><svg><use href="#hm-arrow" /></svg></span>
                      <div className="hm-step">
                        <div className="hm-step-top"><span className="hm-step-num">04</span><span className="hm-step-tool hm-t-ink">plan_from_sentence</span></div>
                        <div className="hm-step-res">排一周计划</div>
                        <div className="hm-step-note">每天 120 分钟 · 3 月 15 日考试</div>
                      </div>
                    </div>
                  </section>

                  <section className="hm-result" aria-label="执行结果">
                    <span className="hm-result-ico"><svg><use href="#hm-check" /></svg></span>
                    <div className="hm-result-txt">
                      <p className="hm-result-line"><b>工作区已建好：</b>演示 · 专升本备考 · <b>28 讲</b> · 每天 120 分钟</p>
                      <p className="hm-result-sub">课程、讲次时长与一周计划都已存好。</p>
                    </div>
                    <a className="btn ink hm-result-btn" href="#replica/overview.html">进入工作区 →</a>
                  </section>
                </div>
              </div>
            </div>
          </div>

          <div className="hm-compose">
            <div className="hm-compose-in">
              <div className="hm-inputbox">
                <button className="hm-input-plus" type="button" aria-label="添加附件" onClick={() => rpToast('已选择附件：定积分笔记.pdf')}><svg><use href="#hm-plus" /></svg></button>
                <input className="hm-input" type="text" placeholder={placeholders[phIdx]} aria-label="继续说说你的需求…" ref={homeInput} onKeyDown={(e) => { if (e.key === 'Enter') say() }} />
                <button className="hm-send" type="button" aria-label="发送" onClick={say}><svg><use href="#hm-send" /></svg></button>
              </div>
              <div className="hm-compose-hint"><kbd>Enter</kbd> 发送 · <kbd>Shift</kbd> + <kbd>Enter</kbd> 换行 · <kbd>Ctrl K</kbd> 搜索</div>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
