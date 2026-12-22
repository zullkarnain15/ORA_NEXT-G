export function registerPwa(onUpdate: () => void) {
  if (!('serviceWorker' in navigator)) return;
  if (import.meta.env.DEV) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((registrations) =>
        Promise.all(
          registrations
            .filter(
              (registration) => registration.scope === `${location.origin}/`,
            )
            .map((registration) => registration.unregister()),
        ),
      );
    return;
  }
  void navigator.serviceWorker
    .register('/sw.js')
    .then((registration) => {
      if (registration.waiting) onUpdate();
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => {
          if (
            worker.state === 'installed' &&
            navigator.serviceWorker.controller
          )
            onUpdate();
        });
      });
    })
    .catch(() => {
      // The app remains usable online when service workers are unavailable.
    });
}

export async function applyUpdate() {
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration?.waiting) return;
  navigator.serviceWorker.addEventListener(
    'controllerchange',
    () => location.reload(),
    { once: true },
  );
  registration.waiting.postMessage('SKIP_WAITING');
}
