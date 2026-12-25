/* 复刻交互反馈：轻提示。复刻里所有按钮都必须有可见结果（不是死按钮）。 */
let timer: number | undefined

export function rpToast(message: string) {
  let el = document.getElementById('rp-toast')
  if (!el) {
    el = document.createElement('div')
    el.id = 'rp-toast'
    el.setAttribute('role', 'status')
    document.body.appendChild(el)
  }
  el.textContent = message
  el.classList.remove('show')
  // 强制重排让动画能重播
  void (el as HTMLElement).offsetWidth
  el.classList.add('show')
  window.clearTimeout(timer)
  timer = window.setTimeout(() => el?.classList.remove('show'), 1800)
}
