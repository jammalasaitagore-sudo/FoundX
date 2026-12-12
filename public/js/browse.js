import { api } from './api.js';
import {
  emptyState,
  escapeHtml,
  itemCard,
  qs,
  qsa,
  renderHeader,
  skeletonGrid,
  toast,
} from './ui.js';

renderHeader();

const state = {
  q: '',
  type: '',
  category: '',
  building: '',
  location: '',
  sort: 'newest',
  page: 1,
  limit: 12,
};

const resultsHost = qs('#results');
const pagerHost = qs('#pager');
const countHost = qs('#result-count');

/* --------------------------- populate selects --------------------------- */

async function loadFilterOptions() {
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

    qs('#building').insertAdjacentHTML(
      'beforeend',
      buildings.data.buildings
        .map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`)
        .join(''),
    );
  } catch {
    toast('Could not load filters.', 'error');
  }
}

/* ------------------------------ url sync ------------------------------- */

function readFromUrl() {
  const params = new URLSearchParams(location.search);
  state.q = params.get('q') ?? '';
  state.type = params.get('type') ?? '';
  state.category = params.get('category') ?? '';
  state.building = params.get('building') ?? '';
  state.location = params.get('location') ?? '';
  state.sort = params.get('sort') ?? 'newest';
  state.page = Number(params.get('page') ?? 1);

  // Only assign values that exist as options, so a stale URL cannot leave the
  // select showing "All categories" while a filter is actually applied.
  const setSelect = (selector, value) => {
    const select = qs(selector);
    if ([...select.options].some((option) => option.value === value)) select.value = value;
  };

  qs('#q').value = state.q;
  setSelect('#category', state.category);
  setSelect('#building', state.building);
  qs('#location').value = state.location;
  setSelect('#sort', state.sort);

  qsa('.chip').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.type === state.type);
  });
}

function writeToUrl() {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.type) params.set('type', state.type);
  if (state.category) params.set('category', state.category);
  if (state.building) params.set('building', state.building);
  if (state.location) params.set('location', state.location);
  if (state.sort && state.sort !== 'newest') params.set('sort', state.sort);
  if (state.page > 1) params.set('page', String(state.page));
  const query = params.toString();
  history.replaceState(null, '', query ? `?${query}` : location.pathname);
}

/* ------------------------------- fetching ------------------------------ */

async function loadItems() {
  resultsHost.innerHTML = skeletonGrid(6);
  pagerHost.innerHTML = '';

  const params = new URLSearchParams();
  params.set('page', state.page);
  params.set('limit', state.limit);
  params.set('sort', state.sort);
  if (state.q) params.set('q', state.q);
  if (state.type) params.set('type', state.type);
  if (state.category) params.set('category', state.category);
  if (state.building) params.set('building', state.building);
  if (state.location) params.set('location', state.location);

  try {
    const { data } = await api(`/items?${params.toString()}`, { auth: false });
    const { items, pagination } = data;

    countHost.textContent = items.length
      ? `${pagination.total} item${pagination.total === 1 ? '' : 's'} found`
      : 'No items match these filters';

    resultsHost.innerHTML = items.length
      ? `<div class="item-grid">${items.map(itemCard).join('')}</div>`
      : emptyState(
          'Nothing matched. Try a different keyword, or clear the filters.',
          '/report.html',
          'Report this item instead',
        );

    renderPager(pagination);
  } catch (error) {
    resultsHost.innerHTML = `<div class="alert alert-error">${escapeHtml(error.message)}
      <button class="btn btn-ghost btn-sm" id="retry" style="margin-left:.6rem" type="button">Try again</button></div>`;
    qs('#retry')?.addEventListener('click', () => loadItems());
  }
}

function renderPager({ page, total_pages: totalPages }) {
  if (totalPages <= 1) {
    pagerHost.innerHTML = '';
    return;
  }

  const buttons = [];
  buttons.push(
    `<button class="btn btn-ghost btn-sm" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>Previous</button>`,
  );

  const windowStart = Math.max(1, page - 2);
  const windowEnd = Math.min(totalPages, windowStart + 4);
  for (let index = windowStart; index <= windowEnd; index += 1) {
    buttons.push(
      `<button class="btn ${index === page ? '' : 'btn-ghost'} btn-sm" data-page="${index}">${index}</button>`,
    );
  }

  buttons.push(
    `<button class="btn btn-ghost btn-sm" data-page="${page + 1}" ${page === totalPages ? 'disabled' : ''}>Next</button>`,
  );

  pagerHost.innerHTML = buttons.join('');

  qsa('button[data-page]', pagerHost).forEach((button) => {
    button.addEventListener('click', () => {
      const next = Number(button.dataset.page);
      if (!Number.isFinite(next) || next < 1 || next > totalPages) return;
      state.page = next;
      writeToUrl();
      loadItems();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

/* ------------------------------- events -------------------------------- */

qs('#filter-form').addEventListener('submit', (event) => {
  event.preventDefault();
  state.q = qs('#q').value.trim();
  state.category = qs('#category').value;
  state.building = qs('#building').value;
  state.location = qs('#location').value.trim();
  state.sort = qs('#sort').value;
  state.page = 1;
  writeToUrl();
  loadItems();
});

qsa('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    state.type = chip.dataset.type;
    state.page = 1;
    qsa('.chip').forEach((other) => other.classList.toggle('active', other === chip));
    writeToUrl();
    loadItems();
  });
});

qs('#reset-btn').addEventListener('click', () => {
  setTimeout(() => {
    state.q = '';
    state.type = '';
    state.category = '';
    state.building = '';
    state.location = '';
    state.sort = 'newest';
    state.page = 1;
    qsa('.chip').forEach((chip) => chip.classList.toggle('active', chip.dataset.type === ''));
    writeToUrl();
    loadItems();
  }, 0);
});

/* -------------------------------- boot --------------------------------- */

await loadFilterOptions();
readFromUrl();
loadItems();
