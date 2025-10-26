// Cross-browser API compatibility layer
// This ensures the extension works on Chrome, Firefox, and Safari

export const browserApi = (() => {
  // Firefox uses 'browser' API, Chrome/Safari use 'chrome' API
  if (typeof browser !== 'undefined') {
    return browser;
  }
  // @ts-ignore - Chrome uses 'chrome' global
  if (typeof chrome !== 'undefined') {
    // @ts-ignore
    return chrome;
  }
  throw new Error('Browser extension API not available');
})();

// Type declaration for global browser API (Firefox)
declare global {
  const browser: typeof chrome | undefined;
}
