/**
 * Debug Logger Utility
 * 
 * Provides conditional logging that only outputs in development mode.
 * Errors and warnings are always logged.
 * 
 * Usage:
 *   import { logger } from './utils/logger';
 *   logger.log('Debug info');    // Only in dev
 *   logger.info('Info message'); // Only in dev
 *   logger.warn('Warning');      // Always logs
 *   logger.error('Error');       // Always logs
 */

const DEBUG = import.meta.env.DEV;

export const logger = {
  /**
   * Debug logging - only shows in development
   */
  log: (...args) => {
    if (DEBUG) {
      console.log(...args);
    }
  },

  /**
   * Info logging - only shows in development
   */
  info: (...args) => {
    if (DEBUG) {
      console.info(...args);
    }
  },

  /**
   * Warning logging - always shows
   */
  warn: (...args) => {
    console.warn(...args);
  },

  /**
   * Error logging - always shows
   */
  error: (msg, detail) => {
    console.error(msg, detail);
    // Bridge to store for UI reporting
    try {
      // Dynamic import to avoid circular dependency
      import('../store/editorStore').then(m => {
        if (m.useEditorStore?.getState) {
          m.useEditorStore.getState().logError(msg, detail);
        }
      });
    } catch(e) {
      console.warn('Could not bridge log to editor store:', e);
    }
  },

  /**
   * Group logging - only in development
   */
  group: (label) => {
    if (DEBUG) {
      console.group(label);
    }
  },

  /**
   * End group - only in development
   */
  groupEnd: () => {
    if (DEBUG) {
      console.groupEnd();
    }
  },

  /**
   * Table logging - only in development
   */
  table: (data) => {
    if (DEBUG) {
      console.table(data);
    }
  }
};

// Export DEBUG flag for components that need conditional behavior
export { DEBUG };
