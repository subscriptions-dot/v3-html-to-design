let toastId = 0;
const toasts = [];
const listeners = new Set();

function notify() {
  const snapshot = [...toasts];
  listeners.forEach((listener) => listener(snapshot));
}

export function subscribeToasts(listener) {
  listeners.add(listener);
  listener([...toasts]);
  return () => listeners.delete(listener);
}

export function removeToast(id) {
  const index = toasts.findIndex((toast) => toast.id === id);
  if (index === -1) return;
  toasts.splice(index, 1);
  notify();
}

export function showToast(message, type = 'info', duration = 3000) {
  const id = toastId++;
  toasts.push({ id, message, type, duration });
  notify();

  if (duration > 0) {
    setTimeout(() => removeToast(id), duration);
  }
}
