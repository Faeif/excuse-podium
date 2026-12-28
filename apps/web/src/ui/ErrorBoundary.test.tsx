import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary.tsx'

describe('ErrorBoundary', () => {
  it('renders children normally when healthy', () => {
    const html = renderToStaticMarkup(
      <ErrorBoundary>
        <div>stage ok</div>
      </ErrorBoundary>,
    )
    expect(html).toContain('stage ok')
  })

  it('transitions to error state and renders recovery alert UI', () => {
    expect(ErrorBoundary.getDerivedStateFromError()).toEqual({ hasError: true })
    const instance = new ErrorBoundary({ children: <div>hidden</div> })
    instance.state = { hasError: true }
    const html = renderToStaticMarkup(instance.render() as React.ReactElement)
    expect(html).toContain('role="alert"')
    expect(html).toContain('<button')
  })
})
