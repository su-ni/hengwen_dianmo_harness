import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ReplicaShell } from './ReplicaShell'

/* 复刻设计稿入口：独立 bundle，不加载原 app 的深色壳与数据层。 */
createRoot(document.getElementById('root')!).render(
  <StrictMode><ReplicaShell /></StrictMode>,
)
