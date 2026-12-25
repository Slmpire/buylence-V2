import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, errorMessage: '' }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected display error occurred.',
    }
  }

  componentDidCatch(error, info) {
    console.error('Buylence UI ErrorBoundary caught:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh',
          backgroundColor: '#F7F4EF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px 16px',
          fontFamily: 'Inter, sans-serif',
        }}>
          <div style={{
            backgroundColor: 'white',
            border: '1px solid #E4DDD3',
            borderRadius: 16,
            padding: '28px 24px',
            maxWidth: 420,
            width: '100%',
            textAlign: 'center',
            boxShadow: '0 8px 30px rgba(0,0,0,0.06)',
          }}>
            <p style={{ fontSize: 34, margin: '0 0 10px' }}>⚠️</p>
            <h1 style={{ fontSize: 20, fontWeight: 900, margin: '0 0 8px', color: '#1A1A1A' }}>
              Something went wrong on this screen
            </h1>
            <p style={{ fontSize: 13, color: '#7F766B', margin: '0 0 20px', lineHeight: 1.6 }}>
              Don't worry — your cart and account are safe. Reload the page to continue.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  padding: '11px 20px',
                  borderRadius: 10,
                  border: 'none',
                  backgroundColor: '#BE6B1A',
                  color: 'white',
                  fontWeight: 800,
                  fontSize: 13,
                  cursor: 'pointer',
                  fontFamily: 'Inter, sans-serif',
                }}
              >
                Reload Page
              </button>
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, errorMessage: '' })
                  window.location.href = '/'
                }}
                style={{
                  padding: '11px 20px',
                  borderRadius: 10,
                  border: '1.5px solid #E4DDD3',
                  backgroundColor: 'white',
                  color: '#1A1A1A',
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: 'pointer',
                  fontFamily: 'Inter, sans-serif',
                }}
              >
                Go to Home
              </button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
