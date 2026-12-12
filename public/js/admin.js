import { api, requireAdmin } from './api.js';
import {
  emptyState,
  escapeHtml,
  formatDate,
  qs,
  qsa,
  renderHeader,
  statusBadge,
  timeAgo,
  toast,
  typeBadge,
  withBusy,
} from './ui.js';

renderHeader();
requireAdmin();

const panels = {
  items: qs('#tab-items'),
  claims: qs('#tab-claims'),
  users: qs('#tab-users'),
};

qsa('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    qsa('.tab').forEach((other) => {
      other.classList.toggle('active', other === tab);
      other.setAttribute('aria-selected', String(other === tab));
    });
    Object.entries(panels).forEach(([key, panel]) => panel.classList.toggle('hidden', key !== tab.dataset.tab));
    loadTab(tab.dataset.tab);
  });
});

function loadTab(name) {
  if (name === 'items') loadItems();
  if (name === 'claims') loadClaims();
  if (name === 'users') loadUsers();
}

/* ------------------------------- charts -------------------------------- */

function barChart(host, rows, valueKey = 'count', labelKey = 'name') {
  const max = Math.max(...rows.map((row) => row[valueKey]), 1);
  host.innerHTML = rows.length
    ? rows
        .map(
          (row) => `
        <div class="bar-row">
          <span class="bar-label" title="${escapeHtml(row[labelKey])}">${escapeHtml(row[labelKey])}</span>
          <span class="bar-track"><span class="bar-fill" style="width:${Math.round((row[valueKey] / max) * 100)}%"></span></span>
          <span class="bar-value">${row[valueKey]}</span>
        </div>`,
        )
        .join('')
    : '<p class="muted" style="margin:0">No data yet.</p>';
}

async function loadStats() {
  try {
    const { data } = await api('/admin/stats');
    const totals = data.totals;

    qs('#stat-cards').innerHTML = `
      <div class="stat brand"><div class="value">${totals.total_items ?? 0}</div><div class="label">Total listings</div></div>
      <div class="stat lost"><div class="value">${totals.lost_items ?? 0}</div><div class="label">Lost</div></div>
      <div class="stat found"><div class="value">${totals.found_items ?? 0}</div><div class="label">Found</div></div>
      <div class="stat"><div class="value">${totals.pending_claims ?? 0}</div><div class="label">Pending claims</div></div>
      <div class="stat"><div class="value">${totals.total_users ?? 0}</div><div class="label">Users</div></div>
      <div class="stat"><div class="value">${totals.resolution_rate ?? 0}%</div><div class="label">Resolved</div></div>
    `;

    barChart(qs('#chart-category'), data.by_category.slice(0, 7));
    barChart(
      qs('#chart-status'),
      data.by_status.map((row) => ({ name: row.status, count: row.count })),
    );
    barChart(
      qs('#chart-claims'),
      data.claims_by_status.map((row) => ({ name: row.status, count: row.count })),
    );

    const maxDay = Math.max(...data.last_7_days.map((day) => day.count), 1);
    qs('#chart-days').innerHTML = data.last_7_days
      .map((day) => {
        const height = Math.max(4, Math.round((day.count / maxDay) * 100));
        const label = new Date(day.date).toLocaleDateString('en-IN', { weekday: 'short' });
        return `<div class="col" title="${day.date}: ${day.count} item(s)">
                  <div class="bar" style="height:${height}%"></div>
                  <span class="day">${label}</span>
                </div>`;
      })
      .join('');
  } catch (error) {
    qs('#stat-cards').innerHTML = `<div class="alert alert-error">${escapeHtml(error.message)}</div>`;
  }
}

/* ------------------------------- items --------------------------------- */

let itemStatusFilter = '';

async function loadItems() {
  panels.items.innerHTML = '<div class="skeleton" style="height:200px"></div>';

  try {
    const params = new URLSearchParams({ limit: '20', sort: 'newest' });
    if (itemStatusFilter) params.set('status', itemStatusFilter);
    const { data } = await api(`/items?${params.toString()}`, { auth: false });

    panels.items.innerHTML = `
      <div class="row-between mb-2">
        <div class="chip-row">
          ${['', 'open', 'claimed', 'resolved', 'archived']
            .map(
              (status) =>
                `<button class="chip ${itemStatusFilter === status ? 'active' : ''}" data-status="${status}">
                   ${status || 'All'}
                 </button>`,
            )
            .join('')}
        </div>
        <span class="muted">${data.pagination.total} listings</span>
      </div>
      <div class="panel">
        <div class="table-wrap">
          <table>
            <thead><tr><th>Item</th><th>Type</th><th>Status</th><th>Owner</th><th>Reported</th><th>Change status</th></tr></thead>
            <tbody>
              ${
                data.items.length
                  ? data.items
                      .map(
                        (item) => `
                  <tr>
                    <td><a href="/item.html?id=${item.id}">${escapeHtml(item.title)}</a>
                        <div class="muted" style="font-size:.78rem">${escapeHtml(item.location)}</div></td>
                    <td>${typeBadge(item.listing_type)}</td>
                    <td>${statusBadge(item.status)}</td>
                    <td><small>${escapeHtml(item.owner?.full_name ?? '-')}</small></td>
                    <td><small>${timeAgo(item.created_at)}</small></td>
                    <td class="actions">
                      <select data-item="${item.id}" style="width:auto;padding:.3rem .5rem;font-size:.82rem">
                        ${['open', 'claimed', 'resolved', 'archived']
                          .map((status) => `<option value="${status}" ${status === item.status ? 'selected' : ''}>${status}</option>`)
                          .join('')}
                      </select>
                    </td>
                  </tr>`,
                      )
                      .join('')
                  : `<tr><td colspan="6" class="center muted">No listings match this filter.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    qsa('.chip[data-status]', panels.items).forEach((chip) => {
      chip.addEventListener('click', () => {
        itemStatusFilter = chip.dataset.status;
        loadItems();
      });
    });

    qsa('select[data-item]', panels.items).forEach((select) => {
      select.addEventListener('change', async () => {
        try {
          await api(`/admin/items/${select.dataset.item}/status`, {
            method: 'PATCH',
            body: { status: select.value },
          });
          toast('Status updated.', 'success');
          loadStats();
        } catch (error) {
          toast(error.message, 'error');
          loadItems();
        }
      });
    });
  } catch (error) {
    panels.items.innerHTML = `<div class="alert alert-error">${escapeHtml(error.message)}</div>`;
  }
}

/* ------------------------------- claims -------------------------------- */

async function loadClaims() {
  panels.claims.innerHTML = '<div class="skeleton" style="height:200px"></div>';

  try {
    const { data } = await api('/claims?limit=50');

    if (!data.claims.length) {
      panels.claims.innerHTML = emptyState('No claims have been submitted yet.');
      return;
    }

    panels.claims.innerHTML = `
      <div class="panel">
        <div class="table-wrap">
          <table>
            <thead><tr><th>Item</th><th>Claimant</th><th>Status</th><th>Message</th><th>Submitted</th><th>Actions</th></tr></thead>
            <tbody>
              ${data.claims
                .map(
                  (claim) => `
                <tr>
                  <td><a href="/item.html?id=${claim.item_id}">${escapeHtml(claim.item?.title ?? 'Item removed')}</a></td>
                  <td><small>${escapeHtml(claim.claimant?.full_name ?? '-')}<br>${escapeHtml(claim.claimant?.roll_number ?? '')}</small></td>
                  <td>${statusBadge(claim.status)}</td>
                  <td><small>${escapeHtml(claim.message.slice(0, 90))}${claim.message.length > 90 ? '…' : ''}</small></td>
                  <td><small>${formatDate(claim.created_at)}</small></td>
                  <td class="actions">
                    ${
                      claim.status === 'pending'
                        ? `<button class="btn btn-success btn-sm" data-approve="${claim.id}">Approve</button>
                           <button class="btn btn-danger btn-sm" data-reject="${claim.id}">Reject</button>`
                        : '<small class="muted">Reviewed</small>'
                    }
                  </td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    // Administrators can review claims here, not only on the item page.
    qsa('[data-approve], [data-reject]', panels.claims).forEach((button) => {
      button.addEventListener('click', async () => {
        const status = button.dataset.approve ? 'approved' : 'rejected';
        const id = button.dataset.approve ?? button.dataset.reject;
        await withBusy(button, async () => {
          try {
            await api(`/claims/${id}/status`, { method: 'PATCH', body: { status } });
            toast(`Claim ${status}.`, 'success');
            loadClaims();
            loadStats();
          } catch (error) {
            toast(error.message, 'error');
          }
        });
      });
    });
  } catch (error) {
    panels.claims.innerHTML = `<div class="alert alert-error">${escapeHtml(error.message)}</div>`;
  }
}

/* -------------------------------- users -------------------------------- */

async function loadUsers() {
  panels.users.innerHTML = '<div class="skeleton" style="height:200px"></div>';

  try {
    const { data } = await api('/admin/users?limit=50');

    panels.users.innerHTML = `
      <div class="panel">
        <div class="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Roll no.</th><th>Department</th><th>Role</th><th>Joined</th></tr></thead>
            <tbody>
              ${data.users
                .map(
                  (user) => `
                <tr>
                  <td>${escapeHtml(user.full_name)}</td>
                  <td><small>${escapeHtml(user.email)}</small></td>
                  <td><small>${escapeHtml(user.roll_number ?? '-')}</small></td>
                  <td><small>${escapeHtml(user.department ?? '-')}</small></td>
                  <td>${user.role === 'admin' ? '<span class="badge badge-admin">admin</span>' : '<span class="badge">student</span>'}</td>
                  <td><small>${formatDate(user.created_at)}</small></td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (error) {
    panels.users.innerHTML = `<div class="alert alert-error">${escapeHtml(error.message)}</div>`;
  }
}

/* -------------------------------- boot --------------------------------- */

loadStats();
loadItems();
