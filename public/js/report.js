import { api, param, requireLogin, session } from './api.js';
import {
  alertBox,
  escapeHtml,
  formatDate,
  qs,
  qsa,
  renderHeader,
  toast,
  typeBadge,
  withBusy,
} from './ui.js';

renderHeader();
requireLogin();

const form = qs('#report-form');
const alertHost = qs('#form-alert');
let listingType = 'found';

/* ------------------------- populate the selects ------------------------- */

async function init() {
  try {
    const [categories, buildings] = await Promise.all([
      api('/meta/categories', { auth: false }),
      api('/meta/buildings', { auth: false }),
    ]);

    qs('#category').insertAdjacentHTML(
      'beforeend',
      categories.data.categories
        .map((c) => `<option value="${escapeHtml(c.slug)}">${escapeHtml(c.name)}</option>`)
        .join(''),
    );

    qs('#campus_building').insertAdjacentHTML(
      'beforeend',
      buildings.data.buildings.map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`).join(''),
    );
  } catch (error) {
    alertBox(alertHost, `Could not load the form options: ${error.message}`);
  }
}

/* ------------------------------ type chips ------------------------------ */

const requestedType = param('type');
if (requestedType === 'lost' || requestedType === 'found') {
  listingType = requestedType;
  qsa('.chip').forEach((chip) => chip.classList.toggle('active', chip.dataset.type === listingType));
}

qsa('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    listingType = chip.dataset.type;
    qsa('.chip').forEach((other) => other.classList.toggle('active', other === chip));
  });
});

/* ----------------------------- date default ----------------------------- */

  // Local calendar date, not UTC: at 02:00 IST a UTC date is still yesterday.
  const today = new Date();
  const local = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  qs('#event_date').value = local;
  qs('#event_date').max = local;

/* ---------------------------- image preview ----------------------------- */

qs('#image').addEventListener('change', (event) => {
  const file = event.target.files?.[0];
  const preview = qs('#image-preview');
  preview.innerHTML = '';

  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    qs('#image').value = '';
    alertBox(alertHost, 'That image is larger than 5 MB. Please choose a smaller one.');
    return;
  }

  const url = URL.createObjectURL(file);
  preview.innerHTML = `<img src="${url}" alt="Preview" style="max-height:160px;border-radius:10px;border:1px solid var(--line)">`;
});

/* ------------------------------- submit -------------------------------- */

function setFieldError(field, message) {
  const input = qs(`#${field}`);
  const error = qs(`#${field}-error`);
  if (!error) return;
  input?.classList.toggle('invalid', Boolean(message));
  error.textContent = message ?? '';
  error.classList.toggle('show', Boolean(message));
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  alertHost.innerHTML = '';
  ['title', 'description', 'category', 'location', 'event_date'].forEach((f) => setFieldError(f, ''));

  const title = qs('#title').value.trim();
  const description = qs('#description').value.trim();
  const category = qs('#category').value;
  const location = qs('#location').value.trim();
  const eventDate = qs('#event_date').value;

  let valid = true;
  if (title.length < 3) { setFieldError('title', 'Give the item a name (3+ characters).'); valid = false; }
  if (description.length < 10) { setFieldError('description', 'Add a little more detail (10+ characters).'); valid = false; }
  if (!category) { setFieldError('category', 'Choose a category.'); valid = false; }
  if (!location) { setFieldError('location', 'Where was it lost or found?'); valid = false; }
  if (!eventDate) { setFieldError('event_date', 'Pick the date.'); valid = false; }
  if (!valid) return;

  const formData = new FormData();
  formData.append('title', title);
  formData.append('description', description);
  formData.append('listing_type', listingType);
  formData.append('category', category);
  formData.append('location', location);
  formData.append('event_date', eventDate);
  if (qs('#campus_building').value) formData.append('campus_building', qs('#campus_building').value);
  if (qs('#contact_info').value.trim()) formData.append('contact_info', qs('#contact_info').value.trim());

  const file = qs('#image').files?.[0];
  if (file) formData.append('image', file);

  await withBusy(qs('button[type="submit"]', form), async () => {
    try {
      const { data } = await api('/items', { method: 'POST', formData });
      showSuccess(data);
    } catch (error) {
      if (error.details?.length) {
        // The API names the field category_id; the form calls it category.
        const FIELD_ALIASES = { category_id: 'category' };
        error.details.forEach((detail) =>
          setFieldError(FIELD_ALIASES[detail.field] ?? detail.field, detail.message),
        );
        alertBox(alertHost, 'Please fix the highlighted fields.');
      } else {
        alertBox(alertHost, error.message);
      }
    }
  });
});

/* --------------------------- success + matches -------------------------- */

function showSuccess(data) {
  const { item, possible_duplicates: matches } = data;

  form.classList.add('hidden');
  qs('#report-heading').textContent = 'Report submitted';
  qs('#report-intro').textContent = 'Your listing is live. Here is what happens next.';

  const panel = qs('#success-panel');
  panel.classList.remove('hidden');

  const matchHtml = matches?.length
    ? `
      <div class="card card-flat mt-2" style="border-color:#c7d2fe;background:var(--brand-soft)">
        <h3 class="mt-0">Possible matches found</h3>
        <p class="muted" style="font-size:.88rem">
          These listings look like the same item. The people who posted them have been notified.
        </p>
        <div class="stack">
          ${matches
            .map(
              (match) => `
            <a class="card card-flat" href="/item.html?id=${match.id}" style="display:block;text-decoration:none;color:inherit">
              <div class="row-between">
                <div>
                  <strong>${escapeHtml(match.title)}</strong>
                  <div class="muted" style="font-size:.82rem">
                    ${escapeHtml(match.location)} · ${formatDate(match.event_date)}
                  </div>
                </div>
                ${typeBadge(match.listing_type)}
              </div>
            </a>`,
            )
            .join('')}
        </div>
      </div>`
    : `<p class="muted mt-2" style="font-size:.9rem">
         No similar listings yet. We will notify you if a matching report appears.
       </p>`;

  panel.innerHTML = `
    <div class="alert alert-success">
      <strong>${escapeHtml(item.title)}</strong> was reported successfully.
    </div>
    ${matchHtml}
    <div class="row mt-3">
      <a class="btn" href="/item.html?id=${item.id}">View my listing</a>
      <a class="btn btn-ghost" href="/dashboard.html">Go to dashboard</a>
      <a class="btn btn-ghost" href="/report.html">Report another item</a>
    </div>
  `;

  toast('Report submitted.', 'success');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

init();
