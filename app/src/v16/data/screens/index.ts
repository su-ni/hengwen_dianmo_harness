/* ============================================================================
   v16 屏幕定义汇总
   ----------------------------------------------------------------------------
   defs/ 是独立子目录，import.meta.glob 不会匹配到本文件自身。
   新增/实现某屏：只改 app/src/v16/data/screens/defs/<id>.ts。
   ============================================================================ */
import type { ScreenDef } from '../types'

const mods = import.meta.glob('./defs/*.ts', { eager: true, import: 'default' }) as Record<string, ScreenDef<any>>

export function screenDefs(): ScreenDef<any>[] {
  const out: ScreenDef<any>[] = []
  for (const key of Object.keys(mods)) {
    const def = mods[key]
    if (def && typeof def === 'object' && typeof (def as any).file === 'string') {
      out.push(def)
    }
  }
  return out
}
