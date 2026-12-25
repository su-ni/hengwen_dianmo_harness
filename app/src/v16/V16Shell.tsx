/* ============================================================================
   v16 松果工作台 · 正式入口（全屏铺满 + 「墨引纸覆」动效）
   ----------------------------------------------------------------------------
   - 骨架与动效设计稿一致：#stage = #mv-shell(#mv-side + .main-col(#mv-topbar + #mv-page-wrap)) + #mv-full
   - 运行时：./motion/{shell,micro,content}.js —— 源自 designs/v16/motion-mvp，
     按正式入口做了两处适配（已在文件头注明）：全屏铺满（无 1440×900 缩放）、hash 路由 #/<file>。
   - 样式顺序与动效稿一致：common → 各屏样式（运行时插在 fill 之前）→ fill → shell → micro → content。
   - 页面挂载、转场、共享元素接力、内容入场、微交互都归 motion/shell.js；
     React 只负责渲染这份常驻骨架并在挂载后启动运行时一次。
   ============================================================================ */
import { useEffect } from 'react'
import commonCss from './common.css?raw'
import fillCss from './fill.css?raw'
import shellCss from './motion/shell.css?raw'
import microCss from './motion/micro.css?raw'
import contentCss from './motion/content.css?raw'
import microJs from './motion/micro.js?raw'
import contentJs from './motion/content.js?raw'
import shellJs from './motion/shell.js?raw'

declare global {
  interface Window {
    __v16MotionBooted?: boolean
  }
}

/* 样式随模块加载立即注入，避免首屏先闪一下无样式骨架 */
const CSS_PARTS: [string, string][] = [
  ['common', commonCss],
  ['fill', fillCss],
  ['shell', shellCss],
  ['micro', microCss],
  ['content', contentCss],
]

function injectStyles() {
  document.head.querySelectorAll('style[data-mv-app-css]').forEach((n) => n.remove())
  for (const [name, css] of CSS_PARTS) {
    const st = document.createElement('style')
    st.setAttribute('data-mv-app-css', name)
    st.textContent = css
    document.head.appendChild(st)
  }
}
injectStyles()

function runScript(code: string, name: string) {
  const el = document.createElement('script')
  el.setAttribute('data-mv-script', name)
  el.textContent = code
  document.body.appendChild(el)
  el.remove()
}

export function V16Shell() {
  useEffect(() => {
    if (window.__v16MotionBooted) return
    window.__v16MotionBooted = true
    /* 顺序：micro 挂全局按压/浮层/数字观察器 → content 定义 MotionContent → shell 启动路由 */
    runScript(microJs, 'micro')
    runScript(contentJs, 'content')
    runScript(shellJs, 'shell')
  }, [])

  return (
    <div id="mv-viewport" className="v16-root" data-screen="">
      <div id="stage" className="stage">
        <div id="mv-shell" className="shell">
          <aside id="mv-side" className="side" aria-label="工作区导航"></aside>
          <div className="main-col">
            <header id="mv-topbar" className="topbar"></header>
            <div id="mv-page-wrap"></div>
          </div>
        </div>
        <div id="mv-full" aria-live="polite"></div>
      </div>
    </div>
  )
}
