/** Has the finished game kept for the next visit (tools/build/serviceWorker.js). Call when the line has nothing better to do. */
export function keepForNextTime(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // A browser that refuses, as in a private window, just fetches the game again next time.
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((err: unknown) => console.warn('not kept for next time:', err));
}
