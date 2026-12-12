import { api, session } from './api.js';
import { emptyState, escapeHtml, itemCard, qs, renderHeader, skeletonGrid, toast } from './ui.js';

renderHeader();

// Signed-in visitors do not need the "create an account" line.
if (session.isLoggedIn) {
  document.getElementById('hero-auth')?.remove();
}

/* ---------------------------- search ---------------------------- */

qs('#search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const term = qs('#q').value.trim();
  location.assign(term ? `/browse.html?q=${encodeURIComponent(term)}` : '/browse.html');
});

/* ----------------------------- stats ---------------------------- */

async function loadStats() {
  const host = qs('#stats');
  try {
    const { data } = await api('/meta/stats', { auth: false });
    const { total, lost, found, resolved } = data.stats;

    host.innerHTML = `
      <div class="stat brand">
        <div class="value">${total}</div>
        <div class="label">Items reported</div>
      </div>
      <div class="stat lost">
        <div class="value">${lost}</div>
        <div class="label">Lost reports</div>
      </div>
      <div class="stat found">
        <div class="value">${found}</div>
        <div class="label">Found reports</div>
      </div>
      <div class="stat">
        <div class="value">${resolved}</div>
        <div class="label">Reunited</div>
      </div>
    `;
  } catch (error) {
    host.innerHTML = `<div class="alert alert-error">Could not load statistics: ${escapeHtml(error.message)}</div>`;
  }
}

/* -------------------------- recent items ------------------------ */

async function loadRecent() {
  const host = qs('#recent-items');
  host.innerHTML = skeletonGrid(4);

  try {
    const { data } = await api('/items?limit=8&sort=newest', { auth: false });
    host.innerHTML = data.items.length
      ? `<div class="item-grid">${data.items.map(itemCard).join('')}</div>`
      : emptyState('No items reported yet. Be the first to post one.', '/report.html', 'Report an item');
  } catch (error) {
    host.innerHTML = `<div class="alert alert-error">Could not load items: ${escapeHtml(error.message)}</div>`;
  }
}

loadStats();
loadRecent();

// A small nicety: if the API is unreachable the page says so once, not twice.
window.addEventListener('unhandledrejection', () => toast('Something went wrong loading the page.', 'error'));
