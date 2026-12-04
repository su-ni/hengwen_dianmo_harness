import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './theme.css'
import './app.css'
import './cand.css'
import './aibadge.css'
import './modelpicker.css'
import './effort.css'
import './me.css'
import './slider.css'
import './perm.css'
import './chat.css'
import './dhome.css'
import './home-dock.css'
import './cmd.css'
import './ctxmenu.css'
import './home-polish.css'
import './toolpanel.css'
import './skills.css'
import './haloflux.css'
import './bubbles.css'
import './ui.css'
import './v6.css'
import './motion.css'
import './build/build.css'
import { App } from './App'
import { RootBoundary } from './components/Boundary'

/* RootBoundary 必须挂在 App 之外：App 自己渲染期抛错时，只有外层的
   错误边界能接住 —— 挂在 App 里面等于没挂（整棵树连同边界一起被卸载）。 */
createRoot(document.getElementById('root')!).render(
  <StrictMode><RootBoundary><App /></RootBoundary></StrictMode>,
)
