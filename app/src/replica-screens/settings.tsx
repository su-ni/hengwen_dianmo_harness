import { useState } from 'react'
import './settings.css'
import { rpToast } from '../replica-feedback'

export const settingsFace = ""
export const settingsTitle = "设置"

export function Settings({ go }: { go?: (f: string) => void }) {
  const [model, setModel] = useState('deepseek-chat')
  const [perm, setPerm] = useState('先问我')
  return (
    <div className="rp-static anim" style={{ display: 'flex', flexDirection: 'column' }}>
      <main className="page">

        <div className="page-head">
          <div className="ph-l">
            <div className="ph-kicker">全局 · 本机</div>
            <h1 className="ph-title">设置</h1>
            <p className="ph-sub">本机优先 · 数据不出本机</p>
          </div>
          <div className="ph-r st-links">
            <a className="st-keylink" href="#replica/search.html">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4.2-4.2" /></svg>
              快捷键 · <kbd className="st-kbd">Ctrl K</kbd> 搜索
            </a>
            <a className="btn white" href="#replica/today.html">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6" /></svg>
              回今日
            </a>
          </div>
        </div>

        <div className="st-grid">

          <div className="st-l">
            <section className="card st-card st-model bg-sky" data-no="01" aria-labelledby="stModelTitle">
              <div className="st-head">
                <span className="tile-ico">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.6" /><path d="M9 2.6v3.4M15 2.6v3.4M9 18v3.4M15 18v3.4M2.6 9H6M2.6 15H6M18 9h3.4M18 15h3.4" /><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" /></svg>
                </span>
                <h2 className="st-h" id="stModelTitle">模型</h2>
                <span className="st-no">01</span>
                <button className="btn white sm st-hbtn" type="button" onClick={() => setModel(m => m === 'deepseek-chat' ? 'deepseek-reasoner' : 'deepseek-chat')}>切换</button>
              </div>

              <div className="st-modelbody">
                <div className="st-modbox">
                  <div className="st-modcap"><span>对话模型</span><i className="st-mdot">·</i><span>主推理</span><span className="pill ink st-mpill">当前</span></div>
                  <div className="st-modname">{model}</div>
                  <div className="st-moddesc">讲题、答疑、改写，默认由它来答。</div>
                </div>
                <div className="st-modalt">
                  <span className="st-modcap">判断小模型</span><i className="st-mdot">·</i>
                  <span className="st-modaltname">讲题判断</span>
                  <span className="st-modaltnote">对错判定 · 下一步选择</span>
                </div>
              </div>
            </section>

            <section className="card st-card st-perm bg-butter" data-no="02" aria-labelledby="stPermTitle">
              <div className="st-head">
                <span className="tile-ico">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l7 2.7v5.6c0 4.3-2.8 7.6-7 9.5-4.2-1.9-7-5.2-7-9.5V5.7L12 3z" /><path d="m8.7 12 2.2 2.2 4.4-4.5" /></svg>
                </span>
                <h2 className="st-h" id="stPermTitle">权限档</h2>
                <span className="st-no">02</span>
                <span className="st-hint">当前 · {perm}</span>
              </div>

              <div className="st-seg" role="group" aria-label="权限档">
                <button className={'st-segbtn' + (perm === '只读' ? ' on' : '')} type="button" aria-pressed={perm === '只读'} onClick={() => setPerm('只读')}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></svg>
                  <b>只读</b><span>只看，不改</span>
                </button>
                <button className={'st-segbtn' + (perm === '先问我' ? ' on' : '')} type="button" aria-pressed={perm === '先问我'} onClick={() => setPerm('先问我')}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 11V7.5a4 4 0 0 1 8 0V11" /><rect x="4.5" y="11" width="15" height="9.5" rx="2.5" /><path d="M12 15v2.2" /></svg>
                  <b>先问我</b><span>动手前确认</span>
                </button>
                <button className={'st-segbtn' + (perm === '完全信任' ? ' on' : '')} type="button" aria-pressed={perm === '完全信任'} onClick={() => setPerm('完全信任')}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M13 2.8 4.5 13.5h6L10 21.2l8.5-10.7h-6L13 2.8z" /></svg>
                  <b>完全信任</b><span>直接执行</span>
                </button>
              </div>

              <p className="st-permnote"><b>先问我</b> — 读资料、讲题、记笔记直接做；改文件、装工具、删数据前先确认。</p>
            </section>
          </div>

          <div className="st-r">
            <section className="card st-card st-ws" data-no="03" aria-labelledby="stWsTitle">
              <div className="st-head">
                <span className="tile-ico">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.2h7.5A2.5 2.5 0 0 1 21 9.7v7.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" /></svg>
                </span>
                <h2 className="st-h" id="stWsTitle">工作区</h2>
                <span className="st-no">03</span>
                <span className="pill mint st-hint">当前</span>
              </div>
              <div className="st-wsbody">
                <span className="st-wsbadge">专</span>
                <div className="st-wstxt">
                  <div className="st-wsname">演示 · 专升本备考</div>
                  <div className="st-wssub">高等数学 · 28 讲 · 专升本</div>
                </div>
              </div>
              <div className="st-wsacts">
                <button className="btn white sm" type="button" onClick={() => rpToast('已导出工作区 zip · 演示')}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v10m0 0 4-4m-4 4-4-4" /><path d="M4.5 17v2.5h15V17" /></svg>
                  导出
                </button>
                <button className="btn ghost sm" type="button" onClick={() => rpToast('已归档 · 演示 · 专升本备考')}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="4.5" rx="1.5" /><path d="M5 9v8.5A2 2 0 0 0 7 19.5h10a2 2 0 0 0 2-2V9" /><path d="M10 13h4" /></svg>
                  归档
                </button>
              </div>
            </section>

            <section className="card st-card st-data" data-no="04" aria-labelledby="stDataTitle">
              <div className="st-head">
                <span className="tile-ico">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><ellipse cx="12" cy="6" rx="7.5" ry="3" /><path d="M4.5 6v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6" /><path d="M4.5 12v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6" /></svg>
                </span>
                <h2 className="st-h" id="stDataTitle">本机数据</h2>
                <span className="st-no">04</span>
              </div>
              <div className="st-dblock">
                <span className="st-dk">存储位置</span>
                <span className="st-path mono">data/study.db</span>
              </div>
              <div className="st-dfoot">
                <span className="st-dk">占用</span>
                <span className="st-dnum"><span className="stat-num">38</span><span className="st-dunit">MB</span></span>
                <span className="st-dnote">只写本机 · 不上传</span>
              </div>
            </section>

            <section className="card st-card st-about" data-no="05" aria-labelledby="stAboutTitle">
              <div className="st-head">
                <span className="tile-ico">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.6" /><path d="M12 11.2v5" /><circle cx="12" cy="8" r=".9" fill="currentColor" stroke="none" /></svg>
                </span>
                <h2 className="st-h" id="stAboutTitle">关于</h2>
                <span className="st-no">05</span>
              </div>
              <div className="st-abody">
                <span className="st-amark">墨</span>
                <div className="st-atxt"><b>衡文点墨 HARNESS</b><span>拼贴工作台</span></div>
              </div>
              <div className="st-ameta">版本 v0.8 · 构建 2026-12-17</div>
            </section>
          </div>

        </div>
      </main>
    </div>
  )
}
