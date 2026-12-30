export function isPreviewHost(host: string) {
  const label = host.split('.')[0];
  return ((host.endsWith('.lovable.app') || host.endsWith('.gpt-eng.com') || host.endsWith('.gptengineer.run')) &&
    (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(label) || /^project--.+-dev$/.test(label))) ||
    ['lovableproject.com', 'lovableproject-dev.com', 'beta.lovable.dev'].some(domain => host === domain || host.endsWith(`.${domain}`));
}

export async function registerOfflineApp() {
  if (!('serviceWorker' in navigator)) return;
  const refused = !import.meta.env.PROD || window.self !== window.top ||
    isPreviewHost(window.location.hostname.toLowerCase()) || new URLSearchParams(window.location.search).get('sw') === 'off';
  if (refused) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.filter(r => [r.active, r.waiting, r.installing].some(w => w && new URL(w.scriptURL).pathname === '/sw.js')).map(r => r.unregister()));
    return;
  }
  const { registerSW } = await import('virtual:pwa-register');
  registerSW({ immediate: true, onRegisteredSW: () => {
    // Seed the current document so the very first connected visit is usable offline.
    if (location.pathname.startsWith('/~oauth')) return;
    void fetch(location.href, { cache: 'reload' }).then(async response => {
      if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
        const cache = await caches.open('cobracerto-pages');
        await cache.put(location.href, response);
      }
    }).catch(() => undefined);
  } });
}