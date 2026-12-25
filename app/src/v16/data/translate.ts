/* ============================================================================
   v16 · 免费翻译（前端统一入口）
   ----------------------------------------------------------------------------
   走 /api/translate → 后端 MyMemory 免费接口（不依赖模型 Key）。
   所有页面/屏幕都通过 V16Data.ui.translate 调用，返回 { ok, translation, error }。
   ============================================================================ */
import { apiCore } from './api'

export interface TranslateResult {
  ok: boolean
  translation: string
  target: string
  source: string
  provider: string
  error?: string
}

export async function translateViaApi(
  text: unknown,
  opts?: { target?: string; source?: string; timeoutMs?: number },
): Promise<TranslateResult> {
  const raw = String(text == null ? '' : text).trim()
  if (!raw) return { ok: false, translation: '', target: '', source: '', provider: '', error: '没有要翻译的文字' }
  try {
    const res = await apiCore.post<any>('/api/translate', {
      text: raw,
      target: opts && opts.target ? opts.target : undefined,
      source: opts && opts.source ? opts.source : undefined,
    }, { retry: 0, timeoutMs: opts && opts.timeoutMs ? opts.timeoutMs : 45000 })
    if (!res.ok || !res.data) {
      return {
        ok: false, translation: '', target: '', source: '', provider: '',
        error: (res.error && res.error.message) || '翻译服务暂时不可用',
      }
    }
    const d = res.data
    if (d.ok === false) {
      return {
        ok: false, translation: '', target: String(d.target || ''), source: String(d.source || ''),
        provider: String(d.provider || ''), error: String(d.error || '翻译失败'),
      }
    }
    const txt = String(d.translation != null ? d.translation : (d.text || ''))
    return {
      ok: !!txt, translation: txt, target: String(d.target || ''), source: String(d.source || ''),
      provider: String(d.provider || 'mymemory'), error: txt ? undefined : '翻译接口没有返回译文',
    }
  } catch (e: any) {
    return {
      ok: false, translation: '', target: '', source: '', provider: '',
      error: String((e && e.message) || e || '翻译服务暂时不可用'),
    }
  }
}
