/* ============================================================================
   components/Boundary.tsx —— 两块错误边界（SPEC 1.1 / A2，第 1 周 D1–D2）

   RootBoundary：包住 <App/>。之前整棵树没有任何兜底 —— App 里任何一个
     渲染期异常，React 会把整棵树卸载，用户看到的是纯黑空页。
     这一层把「界面没能启动」说成人话，并给出重试与启动提示。

   PageBoundary：包住 19 个懒加载页的条件渲染块。单个页面崩了只换掉内容区，
     左栏、顶栏还在，用户能直接切到别的页；页面 chunk 下载失败也在这里接住
     （Suspense 不处理 lazy 的 reject，只有错误边界能接）。

   错误页只用 theme.css 的令牌（--bg/--card/--tx/--act…），不写死浅色、
   不依赖浏览器默认底色，所以永远是暗色，不会闪一块白。
   ============================================================================ */
import { Component, type ErrorInfo, type ReactNode } from 'react'

type Action = { label: string; onClick: () => void; primary?: boolean }

/* 内联样式而不是新开 CSS 文件：这两个态一共几十行，且必须在
   「任何 CSS 都可能还没生效」的时刻也保持暗色 —— 只读令牌，不依赖类名。 */
const S = {
  full: {
    position: 'fixed', inset: 0, zIndex: 9000, display: 'flex',
    alignItems: 'center', justifyContent: 'center', padding: 24,
    background: 'var(--bg)', color: 'var(--tx)', fontFamily: 'var(--f)',
    overflow: 'auto',
  } as React.CSSProperties,
  inline: {
    minHeight: 320, display: 'flex', alignItems: 'center',
    justifyContent: 'center', padding: '48px 24px', color: 'var(--tx)',
    fontFamily: 'var(--f)',
  } as React.CSSProperties,
  card: {
    width: '100%', maxWidth: 560, boxSizing: 'border-box',
    background: 'var(--card)', border: '1px solid var(--line)',
    borderRadius: 'var(--r2)', padding: '26px 24px',
  } as React.CSSProperties,
  h: { margin: '0 0 10px', fontSize: 20, fontWeight: 600, lineHeight: 1.35, color: 'var(--tx)' },
  p: { margin: '0 0 8px', fontSize: 14, lineHeight: 1.75, color: 'var(--tx2)' },
  hint: { margin: '12px 0 0', fontSize: 12.5, lineHeight: 1.7, color: 'var(--tx3)' },
  detail: {
    margin: '14px 0 0', padding: '10px 12px', maxHeight: 132, overflow: 'auto',
    background: 'var(--bg2)', border: '1px solid var(--line)',
    borderRadius: 'var(--r1)', color: 'var(--tx3)', fontFamily: 'var(--mono)',
    fontSize: 11.5, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word',
  } as React.CSSProperties,
  row: { display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 20 } as React.CSSProperties,
  btn: {
    font: 'inherit', fontSize: 13.5, fontWeight: 600, padding: '9px 16px',
    borderRadius: 'var(--r1)', border: '1px solid var(--line2)',
    background: 'transparent', color: 'var(--tx2)', cursor: 'pointer',
  } as React.CSSProperties,
  btnPrimary: {
    font: 'inherit', fontSize: 13.5, fontWeight: 600, padding: '9px 16px',
    borderRadius: 'var(--r1)', border: '1px solid transparent',
    background: 'var(--act)', color: 'var(--onact)', cursor: 'pointer',
  } as React.CSSProperties,
}

/** 暗色错误面：根级（整屏）与页级（只占内容区）共用同一套排版。 */
export function ErrorPanel({ full, title, reason, hint, detail, actions }: {
  full?: boolean
  title: string
  reason: string
  hint?: string
  detail?: string
  actions?: Action[]
}) {
  return (
    <div style={full ? S.full : S.inline} role="alert" aria-live="assertive">
      <div style={S.card}>
        <h1 style={S.h}>{title}</h1>
        <p style={S.p}>{reason}</p>
        {hint ? <p style={S.hint}>{hint}</p> : null}
        {detail ? <div style={S.detail}>{detail}</div> : null}
        {actions?.length ? (
          <div style={S.row}>
            {actions.map((a) => (
              <button key={a.label} type="button" onClick={a.onClick}
                style={a.primary ? S.btnPrimary : S.btn}>{a.label}</button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function messageOf(err: unknown): string {
  const e = err as { message?: unknown } | null | undefined
  return String(e?.message ?? err ?? '未知错误')
}

/** lazy 的 chunk 下载失败：用户能做的只有「重新取一次」，所以文案与按钮跟渲染错开。 */
function isChunkError(msg: string): boolean {
  return /dynamically imported module|Loading (CSS )?chunk|Importing a module script failed|Failed to fetch|NetworkError|Load failed/i.test(msg)
}

type BoundaryProps = { scope: 'root' | 'page'; children: ReactNode }
type BoundaryState = { error: Error | null }

class Boundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    /* 堆栈只落控制台：用户看人话，开发者看完整现场。 */
    console.error('[Boundary]', error, info.componentStack)
  }

  private reset = () => this.setState({ error: null })

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    const msg = messageOf(error)
    const chunk = isChunkError(msg)
    const reload = () => location.reload()

    if (this.props.scope === 'root') {
      return (
        <ErrorPanel
          full
          title="界面没能启动"
          reason={chunk
            ? '页面代码没有从本机服务下载下来。多半是服务刚重启，或者刚才网络断了一下。'
            : '界面在启动时遇到一个意外错误，整页已经停下，没有继续往下渲染。'}
          hint="打不开本机服务？先运行 star.bat（服务地址 127.0.0.1:8770），等窗口里出现监听提示后点「重试」。"
          detail={msg}
          actions={[
            { label: '重试', onClick: this.reset, primary: !chunk },
            { label: '重新加载', onClick: reload, primary: chunk },
          ]}
        />
      )
    }

    return (
      <ErrorPanel
        title="这一页没能打开"
        reason={chunk
          ? '这一页的代码没有下载下来（页面按需加载）。点「重新加载」重新取一次，通常就好。'
          : '这一页在渲染时出了错，只停下了内容区；左栏和顶栏还能用，可以先切到别的页。'}
        hint={chunk
          ? '如果一直失败，先确认 star.bat 开着的那个窗口没有关掉（服务地址 127.0.0.1:8770）。'
          : undefined}
        detail={msg}
        actions={[
          { label: '重试', onClick: this.reset, primary: !chunk },
          { label: '重新加载', onClick: reload, primary: chunk },
        ]}
      />
    )
  }
}

export function RootBoundary({ children }: { children: ReactNode }) {
  return <Boundary scope="root">{children}</Boundary>
}

export function PageBoundary({ children }: { children: ReactNode }) {
  return <Boundary scope="page">{children}</Boundary>
}
