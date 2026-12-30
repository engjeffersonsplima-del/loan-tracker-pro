# Architecture

- Offline loan data is an explicitly saved device-local, account-scoped snapshot, never an authentication session or mutation queue; the remote source of truth remains Lovable Cloud.
- App-shell offline support uses vite-plugin-pwa generateSW with one guarded registration wrapper; development, iframe and Lovable preview hosts must never register an app service worker, to avoid stale previews.