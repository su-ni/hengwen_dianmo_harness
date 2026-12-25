import './data/client' // 第一行：共享数据客户端（window.V16Data）必须早于 createRoot 与任何屏脚本
import { createRoot } from 'react-dom/client'
import { V16Shell } from './V16Shell'

/* v16 松果工作台入口（全屏铺满版，独立 bundle，不加载旧 app 的样式与数据层）。
   不加 StrictMode：挂载后会执行各屏的内联交互脚本，StrictMode 的双跑会让监听器翻倍。 */
createRoot(document.getElementById('root')!).render(<V16Shell />)
