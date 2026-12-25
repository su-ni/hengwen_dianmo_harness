import './guide.css'

export const guideFace = "guide"
export const guideTitle = "怎么用"

export function Guide({ go }: { go?: (f: string) => void }) {
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      <main className="page">
        <div className="page-head">
          <div className="ph-l">
            <div className="ph-kicker">衡文点墨 HARNESS · 工作区使用说明</div>
            <h1 className="ph-title">怎么用</h1>
            <p className="ph-sub">最上面是 AI「问点墨」，下面 8 个入口各管一件事。第一次用，照 01 → 04 走一遍就熟了。</p>
          </div>
          <div className="ph-r"><a className="btn white" href="#replica/overview.html">← 回工作区首页</a><a className="btn ink" href="#replica/today.html">从今日开始 →</a></div>
        </div>

        <section className="gd-steps">
          <a className="gd-step bg-mint" href="#replica/today.html">
            <span className="n">01</span><h3>今日：先看今天</h3>
            <p>今天要学哪一讲、做几道题、背几个词，四条任务都在。点「继续看」进课堂，点「去练习」做题。</p>
            <span className="go">打开今日 →</span>
          </a>
          <a className="gd-step bg-sky" href="#replica/classroom.html">
            <span className="n">02</span><h3>课堂：看课 + 截帧</h3>
            <p>视频下方是字幕和「截帧 / 标记 / 提问」。右边是本讲目录；「本讲导图」是这一讲的画布，右上「导图库」是全部导图的管理页。</p>
            <span className="go">打开课堂 →</span>
          </a>
          <a className="gd-step bg-butter" href="#replica/practice.html">
            <span className="n">03</span><h3>练习：做题 → 看讲解</h3>
            <p>选了答案，答错就点「看讲解」：定位 → 依据 → 动手看 → 判断 → 纠错。错题自动进「错题」。</p>
            <span className="go">打开练习 →</span>
          </a>
          <a className="gd-step bg-pink" href="#replica/chat.html">
            <span className="n">04</span><h3>对话：不会就问点墨</h3>
            <p>「第 4 讲换元积分法没懂」「帮我排一周计划」——它自己调工具，搜课、查记忆、记笔记。</p>
            <span className="go">打开对话 →</span>
          </a>
        </section>

        <section className="gd-map" aria-label="左侧入口说明">
          <div className="gd-map-h"><b>左边那八个入口 + 问点墨，各自干什么</b><span>不确定点哪，就看这一张</span></div>
          <div className="gd-rows">
            <div className="gd-row"><span className="gd-no">00</span><b className="gd-rm">首页</b><span className="gd-desc"><b>全部工作区 + 会话</b> · 最高一层</span></div>
            <div className="gd-row"><span className="gd-no">01</span><b className="gd-rm">工作区首页</b><span className="gd-desc"><b>工具全景</b> · 11 件工具摊在一张桌上，点格子就进</span></div>
            <div className="gd-row"><span className="gd-no">02</span><b className="gd-rm">今日</b><span className="gd-desc"><b>今天做什么</b> · 4 条任务、进度、最近笔记</span></div>
            <div className="gd-row"><span className="gd-no">03</span><b className="gd-rm">课堂</b><span className="gd-desc"><b>视频 · 字幕 · 截帧</b> · 看第 4 讲，写本讲笔记</span></div>
            <div className="gd-row"><span className="gd-no">04</span><b className="gd-rm">练习</b><span className="gd-desc"><b>新题 · 错题 · 真题卷 · 背单词</b> · 全都从这一格进</span></div>
            <div className="gd-row"><span className="gd-no">05</span><b className="gd-rm">资料</b><span className="gd-desc"><b>笔记 · 截图 · 作文</b> · 学过的都留在这</span></div>
            <div className="gd-row"><span className="gd-no">06</span><b className="gd-rm">计划</b><span className="gd-desc"><b>周历 · 每天 120 分钟</b> · 考试日期与每周排课</span></div>
            <div className="gd-row"><span className="gd-no">07</span><b className="gd-rm">数据</b><span className="gd-desc"><b>统计 · 光环 · 技能</b> · 熟练度、记忆场与 56 个调参</span></div>
            <div className="gd-row"><span className="gd-no">AI</span><b className="gd-rm">问点墨</b><span className="gd-desc"><b>问点墨</b> · 它能调 209 个工具：搜课、排计划、记笔记</span></div>
          </div>
        </section>

        <div className="gd-foot">
          <span>一句话记：<b>今日管今天，课堂管学，练习管会，资料管存，计划管安排，数据管看，对话管问。</b></span>
          <a href="#replica/overview.html">看全部工具 →</a>
          <a href="#replica/settings.html">设置 →</a>
        </div>
      </main>
    </div>
  )
}
