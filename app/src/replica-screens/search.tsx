import './search.css'
import { rpToast } from '../replica-feedback'

export const searchFace = ""
export const searchTitle = "搜索"

export function Search({ go }: { go?: (f: string) => void }) {
  const pickTab = (name: string) => {
    document.querySelectorAll<HTMLElement>('.ss-tabs .tab').forEach(b => {
      const on = (b.textContent || '').indexOf(name) === 0
      b.classList.toggle('on', on)
      b.setAttribute('aria-selected', String(on))
    })
    document.querySelectorAll<HTMLElement>('.ss-group').forEach(g => {
      const n = g.querySelector<HTMLElement>('.ss-gname')?.textContent?.trim() || ''
      g.style.display = name === '全部' || n === name ? '' : 'none'
    })
    rpToast(name === '全部' ? '显示全部 4 条结果' : '已筛选：' + name)
  }
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      <main className="page">
        <div className="page-head">
          <div className="ph-l">
            <div className="ph-kicker">全局 · Ctrl K</div>
            <h1 className="ph-title">搜索</h1>
            <p className="ph-sub">课堂、笔记、题目、单词，一处搜到</p>
          </div>
        </div>

        <section className="card ss-panel" aria-label="全屏搜索">

          <div className="ss-top">
            <div className="ss-bar">
              <span className="ss-mag" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.6" /><path d="m20 20-4.2-4.2" /></svg>
              </span>
              <input className="ss-input" type="text" defaultValue="定积分" aria-label="搜索词" autoComplete="off" spellCheck="false" />
              <button className="ss-clear" type="button" aria-label="清空搜索词" onClick={() => { const i = document.querySelector<HTMLInputElement>('.ss-input'); if (i) { i.value = ''; i.focus() } rpToast('已清空搜索词') }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
              </button>
            </div>
            <span className="ss-esc"><kbd className="ss-kbd">Esc</kbd><span>关闭</span></span>
          </div>

          <div className="ss-tabsrow">
            <div className="tabs ss-tabs" role="tablist" aria-label="搜索分类">
              <button onClick={() => pickTab('全部')} className="tab on" type="button" role="tab" aria-selected="true">全部<b>4</b></button>
              <button onClick={() => pickTab('课堂')} className="tab" type="button" role="tab" aria-selected="false">课堂<b>1</b></button>
              <button onClick={() => pickTab('笔记')} className="tab" type="button" role="tab" aria-selected="false">笔记<b>1</b></button>
              <button onClick={() => pickTab('题目')} className="tab" type="button" role="tab" aria-selected="false">题目<b>1</b></button>
              <button onClick={() => pickTab('单词')} className="tab" type="button" role="tab" aria-selected="false">单词<b>1</b></button>
            </div>
            <span className="ss-total">共 <b>4</b> 条结果</span>
          </div>

          <div className="ss-list">

            <div className="ss-group">
              <div className="ss-ghead"><span className="ss-gno">01</span><span className="ss-gname">课堂</span><span className="ss-grule"></span><span className="ss-gcount">1</span></div>
              <a className="ss-row is-on" href="#replica/classroom.html">
                <span className="ss-ico" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.3v13.4L19.2 12z" /></svg>
                </span>
                <span className="ss-main">
                  <span className="ss-meta">第 4 讲 · <mark>定积分</mark> · 视频</span>
                  <span className="ss-name">换元积分法</span>
                </span>
                <span className="ss-side">
                  <span className="ss-time">32:10</span>
                  <span className="ss-go" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M8 7h9v9" /></svg></span>
                </span>
              </a>
            </div>

            <div className="ss-group">
              <div className="ss-ghead"><span className="ss-gno">02</span><span className="ss-gname">笔记</span><span className="ss-grule"></span><span className="ss-gcount">1</span></div>
              <a className="ss-row" href="#replica/library.html">
                <span className="ss-ico" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 4.5h9l3.5 3.5v11.5H6z" /><path d="M15 4.5V8h3.5" /><path d="M9 12.5h6M9 16h4" /></svg>
                </span>
                <span className="ss-main">
                  <span className="ss-meta">资料 · 笔记 · 第 4 讲</span>
                  <span className="ss-name"><mark>定积分</mark> · 换元法错题整理</span>
                </span>
                <span className="ss-side">
                  <span className="ss-mini">6 条</span>
                  <span className="ss-go" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M8 7h9v9" /></svg></span>
                </span>
              </a>
            </div>

            <div className="ss-group">
              <div className="ss-ghead"><span className="ss-gno">03</span><span className="ss-gname">题目</span><span className="ss-grule"></span><span className="ss-gcount">1</span></div>
              <a className="ss-row" href="#replica/explain.html">
                <span className="ss-ico" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="4.5" width="16" height="15" rx="3" /><path d="M8 9.5h8M8 13h5" /></svg>
                </span>
                <span className="ss-main">
                  <span className="ss-meta">高等数学 · <mark>定积分</mark> · 你选了 C，正确答案 B</span>
                  <span className="ss-name">2023 真题 第 3 题</span>
                </span>
                <span className="ss-side">
                  <span className="ss-mini">看讲解</span>
                  <span className="ss-go" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M8 7h9v9" /></svg></span>
                </span>
              </a>
            </div>

            <div className="ss-group">
              <div className="ss-ghead"><span className="ss-gno">04</span><span className="ss-gname">单词</span><span className="ss-grule"></span><span className="ss-gcount">1</span></div>
              <a className="ss-row" href="#replica/vocab.html">
                <span className="ss-ico" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 5.5h6.5A2.5 2.5 0 0 1 14 8v11a2 2 0 0 0-2-2H5z" /><path d="M19 5.5h-6.5A2.5 2.5 0 0 0 10 8v11a2 2 0 0 1 2-2h7z" /></svg>
                </span>
                <span className="ss-main">
                  <span className="ss-meta">单词 · 今日待复习 24 词</span>
                  <span className="ss-name"><span className="ss-word">acquire</span> <span className="ss-phon">/əˈkwaɪər/</span> <span className="ss-pos">v.</span> 获得；习得</span>
                </span>
                <span className="ss-side">
                  <span className="ss-mini">24 词</span>
                  <span className="ss-go" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M8 7h9v9" /></svg></span>
                </span>
              </a>
            </div>

          </div>

          <div className="ss-foot">
            <div className="ss-keys">
              <span className="ss-key"><kbd className="ss-kbd">↑</kbd><kbd className="ss-kbd">↓</kbd> 选择</span>
              <span className="ss-dot">·</span>
              <span className="ss-key"><kbd className="ss-kbd">Enter</kbd> 打开</span>
              <span className="ss-dot">·</span>
              <span className="ss-key"><kbd className="ss-kbd">Ctrl K</kbd> 关闭</span>
            </div>
            <a className="ss-settings" href="#replica/settings.html">设置 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></a>
          </div>

        </section>
      </main>
    </div>
  )
}
