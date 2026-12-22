# PWA implementation foundation

- `frontend/public/manifest.webmanifest` declares the approved green theme, standalone mode, and a `/login` start route. Public icons are visibly synthetic ORA placeholders; original images are supplied only through the ignored local asset workflow until redistribution is approved.
- The production Vite build emits `sw.js` from `src/sw-template.js`. Its cache name is versioned from emitted shell assets. The install phase caches the index, manifest, placeholder icons, and hashed JavaScript/CSS. Activation removes only older `ora-shell-*` caches.
- Navigation requests use network first with the cached index as the offline fallback. Only listed shell files use cache first. `/api/`, `/local-ora-assets/`, non-GET, and cross-origin requests are excluded. No participant response, credential, or private asset is cached by this worker.
- Registration runs only in production builds. Development unregisters a service worker with the application's root scope, preventing stale shell content from masking Vite HMR. A waiting worker raises an update notice; the user can activate it.
- `/prototype/*` and synthetic login are development-only. Production `/login` disables authentication controls until a real session service exists. The other five routes show pending states without participant data or simulated authentication. They are visual foundations, not authenticated participant functionality.
- The existing typed API envelope is retained. Requests use an 8-second timeout and same-origin credentials; the Home connection panel makes an explicit health request and supports retry. The app shell itself makes no API call.
- Local development: `./scripts/start-prototype.ps1` opens the approved preview on port 15173. Production preview tests use port 15174; normal backend development remains separate. Production asset deployment requires a private, authorized bundle supplied outside the public Git repository and CI artifacts.

Physical Android/iOS installability, permissions, background GPS/sync, and offline participant data behavior have not been verified. No live participant data or gameplay engine is included.
