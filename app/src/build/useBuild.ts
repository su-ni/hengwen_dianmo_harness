/* ============================================================================
   build/useBuild.ts —— 决定"这次要不要演"

   规矩：
     · 一台机器只演一次（sessionStorage），不能每次进页面都演，会烦
     · 只在真实工作区页演（首屏 / haloflux 除外）
     · 提供 replay() / start() 供手动重演与方案批准触发
   ============================================================================ */

import { useCallback, useEffect, useState } from 'react'
import { BUILD } from './config'

const KEY = 'sd.build.played.v1'

function shouldPlay(): boolean {
  if (!BUILD.ENABLED || !BUILD.AUTO_ON_FIRST_ENTER) return false
  let played = false
  try { played = sessionStorage.getItem(KEY) === '1' } catch { /* 隐私模式 */ }
  if (played) return false
  try { sessionStorage.setItem(KEY, '1') } catch { /* 记不住就每次演，无妨 */ }
  return true
}

export function useBuild(enabled: boolean) {
  const [active, setActive] = useState(false)
  const [nonce, setNonce] = useState(0)
  const [decided, setDecided] = useState(false)

  /* 首次进工作区页自动演一次 */
  useEffect(() => {
    if (!enabled || decided) return
    setDecided(true)
    if (shouldPlay()) { setActive(true); setNonce(n => n + 1) }
  }, [enabled, decided])

  const done = useCallback(() => setActive(false), [])

  /** 方案批准触发：直接把 active 置 true 并换一个 nonce，
      不经过 false→true 的来回（那会让 BuildLayer 先 destroy 再重建，
      中间出现一帧全空的页面）。 */
  const start = useCallback(() => {
    if (!BUILD.ENABLED) return
    setActive(true)
    setNonce(n => n + 1)
  }, [])

  const replay = useCallback(() => {
    if (!BUILD.ENABLED) return
    setActive(false)
    window.setTimeout(() => { setActive(true); setNonce(n => n + 1) }, 30)
  }, [])

  useEffect(() => {
    ;(window as any).__buildReplay = replay
    ;(window as any).__buildState = () => ({ active, decided, enabled, nonce })
    return () => {
      delete (window as any).__buildReplay
      delete (window as any).__buildState
    }
  }, [replay, active, decided, enabled, nonce])

  return { active, nonce, done, start, replay }
}
