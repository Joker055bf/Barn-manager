/**
 * Keeps an open tab / home-screen app on the latest deploy.
 *
 * A page left open (or kept in the background on a phone) keeps running the code it loaded, so a new
 * deploy only shows after the user fully closes it. Each time the app comes back to the screen we
 * fetch index.html fresh and compare its bundle name with ours; if it changed, reload. Checking only
 * on return (not on a timer) means nobody loses half-typed input to a sudden reload.
 */
const BUNDLE = /assets\/index-[\w-]+\.js/;

export function startAutoUpdate() {
  const mine = [...document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]')]
    .map(s => s.src.match(BUNDLE)?.[0]).find(Boolean);
  if (!mine) return; // dev server (no built bundle)

  let checking = false;
  const check = async () => {
    if (checking || document.visibilityState !== 'visible' || !navigator.onLine) return;
    checking = true;
    try {
      const html = await fetch(document.baseURI, { cache: 'no-store' }).then(r => (r.ok ? r.text() : ''));
      const latest = html.match(BUNDLE)?.[0];
      // reload once per new version, so a stale CDN copy can never cause a reload loop
      if (latest && latest !== mine && sessionStorage.getItem('reloadedFor') !== latest) {
        sessionStorage.setItem('reloadedFor', latest);
        location.reload();
      }
    } catch { /* offline or blocked: try again next time */ }
    checking = false;
  };
  document.addEventListener('visibilitychange', check);
  window.addEventListener('focus', check);
  window.addEventListener('pageshow', e => { if ((e as PageTransitionEvent).persisted) check(); });
}
