/**
 * Application-wide constants
 */

// LocalStorage Keys
export const STORAGE_KEYS = {
  AUTOSAVE_PROJECT: 'htmleditor_autosave_project',
  AUTOSAVE_TIME: 'htmleditor_autosave_time',
  USER_PREFERENCES: 'htmleditor_preferences',
};

// Canvas Settings
export const CANVAS = {
  MIN_DIMENSION: 1,
  MAX_DIMENSION: 10000,
  DEFAULT_WIDTH: 1080,
  DEFAULT_HEIGHT: 1350,
  DEFAULT_BACKGROUND: '#F5F5EF',
  PADDING: 40,
};

// History Settings
export const HISTORY = {
  MAX_ITEMS: 50,
};

// Autosave Settings
export const AUTOSAVE = {
  INTERVAL_MS: 30000, // 30 seconds
  MAX_AGE_MS: 24 * 60 * 60 * 1000, // 24 hours
};

// Z-Index Layers
export const Z_INDEX = {
  BASE: 1,
  CANVAS: 10,
  PANELS: 100,
  DROPDOWN: 500,
  MODAL_BACKDROP: 9998,
  MODAL: 9999,
  CONTEXT_MENU: 10000,
  TOOLTIP: 10001,
};

// Animation Settings
export const ANIMATION = {
  MARCHING_ANTS_SPEED: 0.5,
  MARCHING_ANTS_MAX: 10,
  DEBOUNCE_MS: 100,
};

// File Settings
export const FILE = {
  MAX_IMAGE_SIZE: 10 * 1024 * 1024, // 10MB
  SUPPORTED_IMAGE_FORMATS: ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp'],
  SUPPORTED_IMPORT_FORMATS: ['.html', '.psd', '.json'],
};

// Grid Settings
export const GRID = {
  DEFAULT_SIZE: 20,
  MIN_SIZE: 5,
  MAX_SIZE: 100,
};

// Error Messages
export const ERRORS = {
  AUTOSAVE_FAILED: 'Failed to auto-save your project. Storage may be full.',
  EXPORT_FAILED: 'Failed to export your project.',
  IMPORT_FAILED: 'Failed to import file.',
  INVALID_DIMENSIONS: 'Canvas dimensions must be between 1 and 10000 pixels.',
  STORAGE_QUOTA: 'Storage quota exceeded. Please clear some space.',
};
