import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import "./styles.css";
import "./globals.css";

// Global error recovery for non-React crashes
window.onerror = (msg, url, line, col, error) => {
  console.error("Global Error caught:", { msg, url, line, col, error });
  // Add to store if possible
  try {
    import('./store/editorStore').then(m => {
      if (m.useEditorStore?.getState) {
        m.useEditorStore.getState().logError(`GlobalError: ${msg}`, { line, col, url });
      }
    });
  } catch(e) {
    console.warn('Could not report global error:', e);
  }
  return false;
};

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
