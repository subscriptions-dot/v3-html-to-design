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
    
    // You can also log to an error reporting service here
    // Example: Sentry.captureException(error, { extra: errorInfo });
    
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

  render() {
    if (this.state.hasError) {
      // Custom fallback UI
      return (
        <div style={{
          padding: '40px',
          backgroundColor: '#1a1a1a',
          color: '#ffffff',
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'system-ui, -apple-system, sans-serif'
        }}>
          <div style={{ maxWidth: '600px', textAlign: 'center' }}>
            <h1 style={{ 
              fontSize: '48px', 
              marginBottom: '20px',
              color: '#ff5252'
            }}>
              ⚠️ Oops!
            </h1>
            
            <h2 style={{ 
              fontSize: '24px', 
              marginBottom: '20px',
              fontWeight: 'normal'
            }}>
              Something went wrong
            </h2>
            
            <p style={{ 
              fontSize: '16px', 
              marginBottom: '30px',
              color: '#aaaaaa',
              lineHeight: '1.5'
            }}>
              The application encountered an error and couldn't continue. 
              Don't worry—your work may still be saved in the browser's auto-save.
            </p>
            
            {this.state.error && (
              <div style={{
                backgroundColor: '#2a2a2a',
                padding: '20px',
                borderRadius: '8px',
                marginBottom: '30px',
                textAlign: 'left',
                fontSize: '14px',
                fontFamily: 'monospace',
                color: '#ff7777',
                maxHeight: '200px',
                overflow: 'auto'
              }}>
                <strong>Error:</strong> {this.state.error.toString()}
                {this.state.errorInfo && (
                  <details style={{ marginTop: '10px', color: '#999' }}>
                    <summary style={{ cursor: 'pointer' }}>Stack Trace</summary>
                    <pre style={{ 
                      marginTop: '10px', 
                      fontSize: '12px',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-all'
                    }}>
                      {this.state.errorInfo.componentStack}
                    </pre>
                  </details>
                )}
              </div>
            )}
            
            <div style={{ display: 'flex', gap: '15px', justifyContent: 'center' }}>
              <button
                onClick={this.handleReload}
                style={{
                  padding: '12px 24px',
                  fontSize: '16px',
                  backgroundColor: '#4CAF50',
                  color: 'white',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                  transition: 'background-color 0.2s'
                }}
                onMouseOver={(e) => e.target.style.backgroundColor = '#45a049'}
                onMouseOut={(e) => e.target.style.backgroundColor = '#4CAF50'}
              >
                🔄 Reload Application
              </button>
              
              <button
                onClick={this.handleReset}
                style={{
                  padding: '12px 24px',
                  fontSize: '16px',
                  backgroundColor: '#2196F3',
                  color: 'white',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                  transition: 'background-color 0.2s'
                }}
                onMouseOver={(e) => e.target.style.backgroundColor = '#0b7dda'}
                onMouseOut={(e) => e.target.style.backgroundColor = '#2196F3'}
              >
                ↩️ Try Again
              </button>
            </div>
            
            <p style={{ 
              marginTop: '30px',
              fontSize: '14px',
              color: '#666'
            }}>
              If the error persists, try refreshing the page or clearing your browser cache.
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
