import React from 'react';

/**
 * Error Boundary Component
 * 
 * Catches React errors and displays a user-friendly error message
 * instead of showing a blank white screen.
 * 
 * Usage:
 *   <ErrorBoundary>
 *     <YourComponent />
 *   </ErrorBoundary>
 */
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null
    };
  }

  static getDerivedStateFromError(error) {
    // Update state so the next render will show the fallback UI
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    // Log error for debugging
    console.error('❌ ErrorBoundary caught an error:', error, errorInfo);
    
    // Attempt to log to backend on port 5008
    try {
      fetch('http://localhost:5008/api/log-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: error.toString(),
          stack: errorInfo.componentStack,
          component: 'ReactErrorBoundary',
          userAgent: navigator.userAgent
        })
      }).catch(e => console.warn('Could not log to backend:', e));
    } catch (e) {
      console.warn('Could not send error report:', e);
    }

    this.setState({
      error: error,
      errorInfo: errorInfo
    });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null
    });
  };

  handleCopyError = () => {
    const { error, errorInfo } = this.state;
    const text = `Error: ${error?.toString()}\n\nStack Trace:\n${errorInfo?.componentStack}`;
    
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        this.setState({ copied: true });
        setTimeout(() => this.setState({ copied: false }), 2000);
      }).catch(err => {
        console.error('Could not copy text: ', err);
        this.fallbackCopyText(text);
      });
    } else {
      this.fallbackCopyText(text);
    }
  };

  fallbackCopyText = (text) => {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    document.body.appendChild(textArea);
    textArea.select();
    try {
      document.execCommand('copy');
      alert('Error details copied to clipboard (fallback)!');
    } catch (err) {
      console.error('Fallback copy failed', err);
    }
    document.body.removeChild(textArea);
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          padding: '40px',
          backgroundColor: '#0a0d12',
          color: '#ffffff',
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
          backgroundImage: 'radial-gradient(circle at 50% 50%, #1a1f2e 0%, #0a0d12 100%)'
        }}>
          <div style={{ 
            maxWidth: '640px', 
            textAlign: 'center',
            backgroundColor: 'rgba(20, 25, 35, 0.8)',
            padding: '60px',
            borderRadius: '24px',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            backdropFilter: 'blur(20px)',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
          }}>
            <div style={{ 
              fontSize: '64px', 
              marginBottom: '24px',
              filter: 'drop-shadow(0 0 10px rgba(239, 68, 68, 0.3))'
            }}>
              ⚠️
            </div>
            
            <h1 style={{ 
              fontSize: '32px', 
              marginBottom: '16px',
              fontWeight: '700',
              letterSpacing: '-0.02em',
              background: 'linear-gradient(to right, #fff, #94a3b8)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent'
            }}>
              Runtime Error Detected
            </h1>
            
            <p style={{ 
              fontSize: '16px', 
              marginBottom: '32px',
              color: '#94a3b8',
              lineHeight: '1.6'
            }}>
              We've encountered an unexpected issue. The error has been logged automatically. 
              You can try to recover by reloading or resetting the state.
            </p>
            
            {this.state.error && (
              <div style={{
                backgroundColor: 'rgba(0, 0, 0, 0.3)',
                padding: '24px',
                borderRadius: '16px',
                marginBottom: '32px',
                textAlign: 'left',
                fontSize: '13px',
                fontFamily: '"Fira Code", "JetBrains Mono", monospace',
                color: '#f87171',
                maxHeight: '220px',
                overflow: 'auto',
                border: '1px solid rgba(239, 68, 68, 0.15)',
                boxShadow: 'inset 0 2px 4px 0 rgba(0, 0, 0, 0.06)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <strong style={{ opacity: 0.8, color: '#fca5a5' }}>FATAL_EXCEPTION</strong>
                  <button 
                    onClick={this.handleCopyError}
                    style={{
                      padding: '6px 12px',
                      fontSize: '12px',
                      backgroundColor: 'rgba(255, 255, 255, 0.05)',
                      color: '#ddd',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                    onMouseOver={(e) => {
                      e.target.style.backgroundColor = 'rgba(255, 255, 255, 0.1)';
                      e.target.style.borderColor = 'rgba(255, 255, 255, 0.2)';
                    }}
                    onMouseOut={(e) => {
                      e.target.style.backgroundColor = 'rgba(255, 255, 255, 0.05)';
                      e.target.style.borderColor = 'rgba(255, 255, 255, 0.1)';
                    }}
                  >
                    <span>{this.state.copied ? '✅' : '📋'}</span> {this.state.copied ? 'Copied to Clipboard!' : 'Copy Entire Error & Trace'}
                  </button>
                </div>
                <div style={{ fontWeight: '600', marginBottom: '8px' }}>{this.state.error.toString()}</div>
                {this.state.errorInfo && (
                  <details style={{ marginTop: '12px' }}>
                    <summary style={{ cursor: 'pointer', opacity: 0.5, fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>View Trace Details</summary>
                    <pre style={{ 
                      marginTop: '12px', 
                      fontSize: '11px',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-all',
                      opacity: 0.7,
                      color: '#94a3b8'
                    }}>
                      {this.state.errorInfo.componentStack}
                    </pre>
                  </details>
                )}
              </div>
            )}
            
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                onClick={this.handleReload}
                style={{
                  padding: '12px 28px',
                  fontSize: '14px',
                  backgroundColor: '#3b82f6',
                  color: 'white',
                  border: 'none',
                  borderRadius: '12px',
                  cursor: 'pointer',
                  fontWeight: '600',
                  transition: 'all 0.2s ease',
                  boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)'
                }}
                onMouseOver={(e) => e.target.style.transform = 'translateY(-1px)'}
                onMouseOut={(e) => e.target.style.transform = 'translateY(0)'}
              >
                Reload App
              </button>
              
              <button
                onClick={this.handleReset}
                style={{
                  padding: '12px 28px',
                  fontSize: '14px',
                  backgroundColor: '#1e293b',
                  color: '#f1f5f9',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '12px',
                  cursor: 'pointer',
                  fontWeight: '600',
                  transition: 'all 0.2s ease'
                }}
                onMouseOver={(e) => e.target.style.backgroundColor = '#334155'}
                onMouseOut={(e) => e.target.style.backgroundColor = '#1e293b'}
              >
                Reset Workspace
              </button>
            </div>
            
            <p style={{ 
              marginTop: '40px',
              fontSize: '12px',
              color: '#475569',
              fontWeight: '500'
            }}>
              PRO TIP: Send the copied error to support for faster resolution.
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
