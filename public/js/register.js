import { api, session } from './api.js';
import { alertBox, qs, renderHeader, toast, withBusy } from './ui.js';

renderHeader();

const form = qs('#register-form');
const alertHost = qs('#form-alert');

function setFieldError(fieldId, message) {
  const input = qs(`#${fieldId}`);
  const error = qs(`#${fieldId}-error`);
  if (!error) return;
  input.classList.toggle('invalid', Boolean(message));
  error.textContent = message ?? '';
  error.classList.toggle('show', Boolean(message));
}

function validate() {
  const values = {
    full_name: qs('#full_name').value.trim(),
    email: qs('#email').value.trim(),
    password: qs('#password').value,
    confirm: qs('#confirm').value,
    phone: qs('#phone').value.trim(),
  };

  ['full_name', 'email', 'password', 'confirm', 'phone'].forEach((field) => setFieldError(field, ''));
  let valid = true;

  if (values.full_name.length < 2) {
    setFieldError('full_name', 'Enter your full name.');
    valid = false;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    setFieldError('email', 'Enter a valid email address.');
    valid = false;
  }
  if (values.password.length < 8) {
    setFieldError('password', 'Use at least 8 characters.');
    valid = false;
  }
  if (values.password !== values.confirm) {
    setFieldError('confirm', 'The two passwords do not match.');
    valid = false;
  }
  if (values.phone && !/^[0-9+\-\s]{7,15}$/.test(values.phone)) {
    setFieldError('phone', 'Enter a valid phone number.');
    valid = false;
  }

  return valid ? values : null;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  alertHost.innerHTML = '';

  const values = validate();
  if (!values) return;

  await withBusy(qs('button[type="submit"]', form), async () => {
    try {
      const { data } = await api('/auth/register', {
        method: 'POST',
        auth: false,
        body: {
          full_name: values.full_name,
          email: values.email,
          password: values.password,
          roll_number: qs('#roll_number').value.trim() || undefined,
          department: qs('#department').value.trim() || undefined,
          phone: values.phone || undefined,
        },
      });

      if (data.access_token) {
        session.save(data);
        toast('Account created. Welcome to FoundX!', 'success');
        setTimeout(() => location.assign('/dashboard.html'), 400);
      } else {
        toast('Account created. Please log in.', 'success');
        setTimeout(() => location.assign('/login.html'), 600);
      }
    } catch (error) {
      if (error.status === 409) {
        setFieldError('email', 'An account with this email already exists.');
      } else if (error.details?.length) {
        error.details.forEach((detail) => setFieldError(detail.field, detail.message));
        alertBox(alertHost, 'Please fix the highlighted fields.');
      } else {
        alertBox(alertHost, error.message);
      }
    }
  });
});
