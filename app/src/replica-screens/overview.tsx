import { useEffect, useState } from 'react'
import './overview.css'

export const overviewFace = "overview"
export const overviewTitle = "工作区首页"

export function Overview({ go }: { go?: (f: string) => void }) {
  const prompts = [
    ['第 4 讲里换元积分法那块没懂', '点墨会调工具，能查课、排计划、记笔记'],
    ['帮我按每天 120 分钟排一周计划', '点墨会拉计划、排周历'],
    ['把错题里换元法那几道讲一遍', '点墨会去错题本找题'],
  ]
  const [pi, setPi] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setPi(i => (i + 1) % 3), 4200)
    return () => window.clearInterval(t)
  }, [])
  return (
    <div className="rp-static anim">
      <main className="page">
        <div className="page-head">
          <div className="ph-l">
            <div className="ph-kicker">演示 · 专升本备考 · 2026-12-17 周四</div>
            <h1 className="ph-title">工作区首页</h1>
            <p className="ph-sub">11 件工具都摊在这张桌上。点一格进去；今天该做什么，去「今日」。</p>
          </div>
          <div className="ph-r">
            <a className="btn white" href="#replica/today.html">今天做什么 →</a>
            <a className="btn ink" href="#replica/chat.html">问一句 →</a>
          </div>
        </div>

        <section className="ov-grid" aria-label="工具总览">
          <a className="ov-tile ov-cr bg-sky" data-vt-share="lesson" href="#replica/classroom.html">
            <div className="ov-head"><span className="ov-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5.5" width="18" height="13" rx="3" /><path d="m10 9 5 3-5 3z" /></svg></span>课堂<span className="ov-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9" /></svg></span></div>
            <h2>第 4 讲 · 定积分</h2>
            <div className="sub">高等数学 · 48:20 · 已看到 32:10</div>
            <div className="bar"><i></i><span>66%</span></div>
            <div className="foot">视频 · 字幕 · 截帧 · 提问 —— 本讲笔记 3 条 · 本讲练习 10 题</div>
          </a>

          <a className="ov-tile ov-pr bg-butter" href="#replica/practice.html">
            <div className="ov-head"><span className="ov-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 19.5 8.5 15 19 4.5a2 2 0 0 1 3 3L11.5 18 4 19.5z" /></svg></span>练习<span className="ov-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9" /></svg></span></div>
            <div className="ov-q">∫₀¹ (2x+1)³ dx = ？</div>
            <div className="ov-cap">四段式讲题 · 错题 10 道 · 真题卷 3 套 · 背单词 24 词</div>
            <div className="ov-four"><span><i>01</i>定位</span><span><i>02</i>依据</span><span><i>03</i>判断</span><span><i>04</i>纠错</span></div>
          </a>

          <a className="ov-tile ov-vc bg-pink" href="#replica/vocab.html">
            <div className="ov-head"><span className="ov-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 5h7M4 12h7M4 19h7M14 5h6M12 12h8M14 19h6" /></svg></span>背单词<span className="ov-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9" /></svg></span></div>
            <div className="ov-word">acquire</div>
            <div className="ov-ph">/əˈkwaɪər/ <span>v. 获得；习得</span></div>
            <div className="ov-cap">今日待复习 24 词 · FSRS 排期</div>
          </a>

          <a className="ov-tile ov-sm bg-white" href="#replica/maps.html">
            <div className="ov-head"><span className="ov-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="5" cy="12" r="2.5" /><circle cx="19" cy="6" r="2.5" /><circle cx="19" cy="18" r="2.5" /><path d="M7.3 11 16.8 7M7.3 13l9.5 4" /></svg></span>画布<span className="ov-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9" /></svg></span></div>
            <div className="ov-canvas"><svg viewBox="0 0 220 88" aria-hidden="true"><path d="M38 44h36M92 24h30M92 64h30" stroke="rgba(25,25,25,.3)" strokeWidth="1.4" fill="none" /><rect x="4" y="32" width="42" height="24" rx="8" fill="#DCE9FF" /><text x="25" y="48" textAnchor="middle" fontSize="11" fontWeight="700" fill="#191919">定积分</text><rect x="80" y="12" width="52" height="24" rx="8" fill="#FFF0C2" /><text x="106" y="28" textAnchor="middle" fontSize="10" fontWeight="700" fill="#191919">换元积分法</text><rect x="80" y="52" width="52" height="24" rx="8" fill="#D7F2E4" /><text x="106" y="68" textAnchor="middle" fontSize="10" fontWeight="700" fill="#191919">分部积分法</text><rect x="146" y="12" width="66" height="24" rx="8" fill="#FCE4E4" /><text x="179" y="28" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#191919">牛顿-莱布尼茨</text></svg></div>
            <div className="ov-cap">12 张导图 · 本讲 12 个节点</div>
          </a>

          <a className="ov-tile ov-sm" href="#replica/halo.html" style={{ background: 'var(--mint)' }}>
            <div className="ov-head"><span className="ov-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg></span>光环<span className="ov-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9" /></svg></span></div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '8px' }}>
              <div className="ov-ring"><b>56</b></div>
              <div><div style={{ fontSize: '14px', fontWeight: '800' }}>记忆场</div><div className="ov-note">5 类记忆 · 4 路召回<br />66 条在册</div></div>
            </div>
            <div className="ov-cap">调参 56 · 三层 core / recall / archival</div>
          </a>

          <a className="ov-tile ov-sm bg-sky" href="#replica/stats.html">
            <div className="ov-head"><span className="ov-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2" /></svg></span>统计<span className="ov-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9" /></svg></span></div>
            <div className="ov-big">73%</div>
            <div className="ov-note">完成 73% · 正确率 78% · 连续 12 天</div>
            <div className="ov-bars"><i style={{ height: '38%' }}></i><i style={{ height: '53%' }}></i><i style={{ height: '48%' }}></i><i style={{ height: '72%' }}></i><i style={{ height: '100%' }}></i><i style={{ height: '88%' }}></i><i style={{ height: '55%' }}></i></div>
          </a>

          <a className="ov-tile ov-sm bg-butter" href="#replica/skills.html">
            <div className="ov-head"><span className="ov-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 6h16M4 12h16M4 18h10" /><circle cx="9" cy="6" r="1.5" fill="currentColor" /><circle cx="15" cy="12" r="1.5" fill="currentColor" /></svg></span>技能<span className="ov-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9" /></svg></span></div>
            <div className="ov-list"><span>定积分几何意义<b>85%</b></span><span>换元积分法<b>72%</b></span><span>分部积分<b>41%</b></span></div>
            <div className="ov-cap">12 项技能 · 最弱 分部积分</div>
          </a>

          <a className="ov-tile ov-sm bg-white" href="#replica/shots.html">
            <div className="ov-head"><span className="ov-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="14" rx="3" /><circle cx="8.5" cy="10" r="1.6" /><path d="m21 15-5-4-8 8" /></svg></span>截图库<span className="ov-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9" /></svg></span></div>
            <div className="ov-shot-row"><i>32:10</i><i>28:04</i><i>12:40</i></div>
            <div className="ov-cap">42 张 · 来自 第 4 讲 · 定积分</div>
          </a>

          <a className="ov-tile ov-sm bg-pink" href="#replica/writing.html">
            <div className="ov-head"><span className="ov-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 20h16M6 4h12v12H6z" /><path d="M9 8h6M9 12h4" /></svg></span>作文<span className="ov-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9" /></svg></span></div>
            <div style={{ fontFamily: 'var(--serif)', fontSize: '19px', fontWeight: '700', marginTop: '12px' }}>The Power of Habit</div>
            <div className="ov-cap">2023 真题 · 148 词 · 待批改</div>
          </a>

          <a className="ov-tile ov-sm bg-mint" href="#replica/plan.html">
            <div className="ov-head"><span className="ov-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></svg></span>计划<span className="ov-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9" /></svg></span></div>
            <div className="ov-wk"><i className="done">一</i><i className="done">二</i><i className="done">三</i><i className="on">四</i><i>五</i><i>六</i><i>日</i></div>
            <div className="ov-cap">本周 7.3 小时 · 今天 4 项 120 分钟</div>
          </a>

          <a className="ov-tile ov-sm bg-white" href="#replica/library.html">
            <div className="ov-head"><span className="ov-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 4h14v16H5z" /><path d="M8 8h8M8 12h8M8 16h5" /></svg></span>资料<span className="ov-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M7 17 17 7M8 7h9v9" /></svg></span></div>
            <div className="ov-list"><span>定积分 · 换元法错题整理</span><span>定积分 · 定积分的几何意义</span><span>错题：换元漏乘 ½</span></div>
            <div className="ov-cap">笔记 6 条 · 截图 · 作文</div>
          </a>
        </section>

        <a className="ov-ask" href="#replica/chat.html">
          <b>问一句：</b><span className="ov-ask-text" key={pi}>“{prompts[pi][0]}” —— {prompts[pi][1]}</span>
          <span className="go"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M13 6l6 6-6 6" /></svg></span>
        </a>
      </main>
    </div>
  )
}
