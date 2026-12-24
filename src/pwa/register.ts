/** Keeps the app available offline. Only in production, where scripts/build-sw.mjs writes sw.js. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
    .catch((error: unknown) => {
      console.warn('Offline use is not available:', error);
    });
}
