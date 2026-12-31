import { localeUrlPrefix } from '@ep/contracts'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import i18n, { getAppLocale } from '../app/i18n.ts'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
}

/**
 * Top-level crash boundary so a runtime UI defect never leaves players on a blank screen.
 * Preserves localStorage room tokens so reloading drops the player straight back into the room.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ErrorBoundary]', error, info.componentStack)
  }

  private handleReload = () => {
    window.location.reload()
  }

  private handleGoHome = () => {
    this.setState({ hasError: false })
    window.location.assign(`/${localeUrlPrefix(getAppLocale())}/episodes`)
  }

  override render() {
    if (!this.state.hasError) return this.props.children

    return (
      <div
        role="alert"
        className="flex min-h-screen flex-col items-center justify-center bg-bg-canvas px-6 py-12 text-center text-ink-primary"
      >
        <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-bg-surface p-8 shadow-lg">
          <h1 className="font-display text-2xl font-bold text-ink-primary">
            {i18n.t('errorBoundary.title')}
          </h1>
          <p className="mt-3 text-sm text-ink-secondary">{i18n.t('errorBoundary.body')}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={this.handleReload}
              className="rounded-xl bg-accent-primary px-5 py-2.5 text-sm font-semibold text-ink-inverse transition hover:opacity-90"
            >
              {i18n.t('errorBoundary.reload')}
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="rounded-xl border border-border-subtle bg-bg-elevated px-5 py-2.5 text-sm font-semibold text-ink-primary transition hover:opacity-90"
            >
              {i18n.t('errorBoundary.home')}
            </button>
          </div>
        </div>
      </div>
    )
  }
}
