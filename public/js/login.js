import { api, param, session } from './api.js';
import { alertBox, qs, renderHeader, toast, withBusy } from './ui.js';

renderHeader();

const form = qs('#login-form');
const alertHost = qs('#form-alert');

/** Only ever redirect to a same-origin path, never to an absolute URL. */
function safeNext() {
  const next = param('next');
  return next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard.html';
}

// Already signed in? No need to see this page.
if (session.isLoggedIn) {
  location.replace(safeNext());
}

// Arriving here because a request returned 401? Say so plainly.
if (param('expired') === '1') {
  alertBox(alertHost, 'Your session expired. Please log in again to continue.', 'info');
}

function setFieldError(fieldId, message) {
  const input = qs(`#${fieldId}`);
  const error = qs(`#${fieldId}-error`);
  input.classList.toggle('invalid', Boolean(message));
  error.textContent = message ?? '';
  error.classList.toggle('show', Boolean(message));
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  const email = qs('#email').value.trim();
  const password = qs('#password').value;
  let valid = true;

  setFieldError('email', '');
  setFieldError('password', '');
  alertHost.innerHTML = '';

  if (!email.includes('@')) {
    setFieldError('email', 'Enter a valid email address.');
    valid = false;
  }
  if (!password) {
    setFieldError('password', 'Enter your password.');
    valid = false;
  }
  if (!valid) return;

  await withBusy(qs('button[type="submit"]', form), async () => {
    try {
      const { data } = await api('/auth/login', { method: 'POST', body: { email, password }, auth: false });
      session.save(data);
      toast(`Welcome back, ${data.user.full_name.split(' ')[0]}.`, 'success');
      setTimeout(() => location.assign(safeNext()), 350);
    } catch (error) {
      alertBox(alertHost, error.status === 401 ? 'Invalid email or password.' : error.message);
    }
  });
});
