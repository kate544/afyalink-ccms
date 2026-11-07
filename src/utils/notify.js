// Problem 3 (accessibility): the dashboards used the browser's alert() for
// every confirmation and error. Those pop-ups block the page, can't be
// styled, and are announced inconsistently by screen readers. notify() is a
// drop-in replacement: same call shape, but it shows an in-page message
// (rendered by <ToastHost />) inside a proper ARIA live region.
//
// The message type is inferred from the leading emoji the code already used:
//   ❌ -> error, ⚠️ -> warning, anything else -> success.

let listeners = [];
let nextId = 1;

const detectType = (message) => {
  const text = String(message).trimStart();
  if (text.startsWith('❌')) return 'error';
  if (text.startsWith('⚠')) return 'warning';
  return 'success';
};

export const notify = (message, type) => {
  const toast = {
    id: nextId++,
    message: String(message),
    type: type || detectType(message),
  };
  listeners.forEach((listener) => listener(toast));
};

export const subscribe = (listener) => {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
};