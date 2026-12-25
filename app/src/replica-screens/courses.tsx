import './courses.css'
import { rpToast } from '../replica-feedback'

export const coursesFace = "classroom"
export const coursesTitle = "课程库"

export function Courses({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim">
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
        <symbol id="cs-i-arr-r" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></symbol>
        <symbol id="cs-i-arr-ur" viewBox="0 0 24 24"><path d="M7 17L17 7M8.5 7H17v8.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></symbol>
      </defs></svg>

      <main className="page">
        <div className="page-head">
          <div className="ph-l">
            <div className="crumb"><a href="#replica/classroom.html">课堂</a><span>/</span><span>课程库</span></div>
            <h1 className="ph-title">课程库</h1>
            <div className="ph-sub">4 门课程 · 来自 B 站 · AI 已核时长</div>
          </div>
          <div className="ph-r">
            <a className="btn ghost" href="#replica/classroom.html">← 返回课堂</a>
  <button className="btn ink" type="button" onClick={() => { rpToast('打开搜课 · 输入课程名或 BV 号'); go?.('search.html') }}>＋ 添加课程</button>
          </div>
        </div>

        <div className="cs-grid">
          <a className="card cs-course cs-math" href="#replica/course.html">
            <span className="cs-cover">
              <span className="cs-cover-top">01</span>
              <span className="cs-glyph">∫</span>
              <span className="cs-cover-bot">专升本</span>
            </span>
            <span className="cs-body">
              <span className="cs-top">
                <span className="pill sky">学习中</span>
                <span className="cs-arrow"><svg className="cs-ic"><use href="#cs-i-arr-ur" /></svg></span>
              </span>
              <span className="cs-name">高等数学</span>
              <span className="cs-src">来源 B 站 · AI 已核时长</span>
              <span className="cs-facts">
                <span className="cs-fact"><em>讲数</em><b>28 讲</b></span>
                <span className="cs-fact"><em>时长</em><b>约 14 小时</b></span>
                <span className="cs-fact"><em>进度</em><b>3 / 28 讲</b></span>
              </span>
              <span className="cs-prog"><i style={{ width: '10.7%' }}></i></span>
              <span className="cs-go">进入课程<svg className="cs-ic"><use href="#cs-i-arr-r" /></svg></span>
            </span>
          </a>

          <a className="card cs-course cs-comp" href="#replica/course.html">
            <span className="cs-cover">
              <span className="cs-cover-top">02</span>
              <span className="cs-glyph cs-glyph-mono">01</span>
              <span className="cs-cover-bot">专升本</span>
            </span>
            <span className="cs-body">
              <span className="cs-top">
                <span className="pill cs-idle">未开始</span>
                <span className="cs-arrow"><svg className="cs-ic"><use href="#cs-i-arr-ur" /></svg></span>
              </span>
              <span className="cs-name">计算机基础</span>
              <span className="cs-src">来源 B 站 · AI 已核时长</span>
              <span className="cs-facts">
                <span className="cs-fact"><em>讲数</em><b>24 讲</b></span>
                <span className="cs-fact"><em>时长</em><b>约 9 小时</b></span>
                <span className="cs-fact"><em>进度</em><b>0 / 24 讲</b></span>
              </span>
              <span className="cs-prog"><i style={{ width: '0%' }}></i></span>
              <span className="cs-go">进入课程<svg className="cs-ic"><use href="#cs-i-arr-r" /></svg></span>
            </span>
          </a>

          <a className="card cs-course cs-eng" href="#replica/course.html">
            <span className="cs-cover">
              <span className="cs-cover-top">03</span>
              <span className="cs-glyph cs-glyph-sans">Aa</span>
              <span className="cs-cover-bot">专升本</span>
            </span>
            <span className="cs-body">
              <span className="cs-top">
                <span className="pill sky">学习中</span>
                <span className="cs-arrow"><svg className="cs-ic"><use href="#cs-i-arr-ur" /></svg></span>
              </span>
              <span className="cs-name">大学英语</span>
              <span className="cs-src">来源 B 站 · AI 已核时长</span>
              <span className="cs-facts">
                <span className="cs-fact"><em>讲数</em><b>16 讲</b></span>
                <span className="cs-fact"><em>时长</em><b>约 8 小时</b></span>
                <span className="cs-fact"><em>进度</em><b>5 / 16 讲</b></span>
              </span>
              <span className="cs-prog"><i style={{ width: '31.25%' }}></i></span>
              <span className="cs-go">进入课程<svg className="cs-ic"><use href="#cs-i-arr-r" /></svg></span>
            </span>
          </a>

          <a className="card cs-course cs-pol" href="#replica/course.html">
            <span className="cs-cover">
              <span className="cs-cover-top">04</span>
              <span className="cs-glyph">政</span>
              <span className="cs-cover-bot">专升本</span>
            </span>
            <span className="cs-body">
              <span className="cs-top">
                <span className="pill cs-idle">未开始</span>
                <span className="cs-arrow"><svg className="cs-ic"><use href="#cs-i-arr-ur" /></svg></span>
              </span>
              <span className="cs-name">政治理论</span>
              <span className="cs-src">来源 B 站 · AI 已核时长</span>
              <span className="cs-facts">
                <span className="cs-fact"><em>讲数</em><b>20 讲</b></span>
                <span className="cs-fact"><em>时长</em><b>约 7 小时</b></span>
                <span className="cs-fact"><em>进度</em><b>0 / 20 讲</b></span>
              </span>
              <span className="cs-prog"><i style={{ width: '0%' }}></i></span>
              <span className="cs-go">进入课程<svg className="cs-ic"><use href="#cs-i-arr-r" /></svg></span>
            </span>
          </a>
        </div>

        <div className="cs-bot">
          <a className="btn white" href="#replica/today.html">回今日 →</a>
          <span className="cs-bot-note">课程都来自 B 站 · 时长由 AI 逐讲核对</span>
        </div>
      </main>
    </div>
  )
}
