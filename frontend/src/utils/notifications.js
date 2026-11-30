export async function requestNotificationPermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export async function sendPushNotification(title, body, tag = 'suraksha-alert') {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;

  const options = {
    body,
    tag,
    icon: '/icon.svg',
    badge: '/icon.svg',
    requireInteraction: true,
    vibrate: [400, 150, 400],
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) {
        await reg.showNotification(title, options);
        return;
      }
    }
    new Notification(title, options);
  } catch {
    // fallback ignored
  }
}
