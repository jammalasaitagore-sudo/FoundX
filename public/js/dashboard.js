import { api, requireLogin, session } from './api.js';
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

requireLogin();
renderHeader();

const user = session.user;
qs('#welcome').textContent = `Hi, ${user?.full_name?.split(' ')[0] ?? 'student'}`;

const panels = {
  listings: qs('#tab-listings'),
  claims: qs('#tab-claims'),
  received: qs('#tab-received'),
  notifications: qs('#tab-notifications'),
};

/* ------------------------------- tabs ---------------------------------- */

qsa('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    qsa('.tab').forEach((other) => {
      other.classList.toggle('active', other === tab);
      other.setAttribute('aria-selected', String(other === tab));
    });
    Object.entries(panels).forEach(([key, panel]) =>
      panel.classList.toggle('hidden', key !== tab.dataset.tab),
    );
    loadTab(tab.dataset.tab);
  });
});

function loadTab(name) {
  if (name === 'listings') loadListings();
  if (name === 'claims') loadMyClaims();
  if (name === 'received') loadReceived();
  if (name === 'notifications') loadNotifications();
}

/* ------------------------------ summary -------------------------------- */

async function loadSummary() {
  try {
    const [listings, claims, received, notifications] = await Promise.all([
      api('/items/mine?limit=50'),
      api('/claims/mine?limit=50'),
      api('/claims/received?limit=50'),
      api('/notifications/unread-count'),
    ]);

    const myItems = listings.data.items;
    const pendingOnMine = received.data.claims.filter((c) => c.status === 'pending').length;

    qs('#summary').innerHTML = `
      <div class="stat brand"><div class="value">${myItems.length}</div><div class="label">My listings</div></div>
      <div class="stat"><div class="value">${myItems.filter((i) => i.status === 'open').length}</div><div class="label">Still open</div></div>
      <div class="stat lost"><div class="value">${pendingOnMine}</div><div class="label">Claims to review</div></div>
      <div class="stat found"><div class="value">${claims.data.claims.length}</div><div class="label">Claims I made</div></div>
    `;

    qs('#subtitle').textContent = `${myItems.length} listings · ${claims.data.claims.length} claims made · ${notifications.data.unread_count} unread notifications`;

    if (pendingOnMine) qs('#pending-badge').innerHTML = ` <span class="badge badge-pending">${pendingOnMine}</span>`;
    if (notifications.data.unread_count) {
      qs('#unread-badge').innerHTML = ` <span class="badge badge-pending">${notifications.data.unread_count}</span>`;
    }
  } catch (error) {
    qs('#subtitle').textContent = `Could not load the summary: ${error.message}`;
  }
}

/* ------------------------------ listings ------------------------------- */

async function loadListings() {
  panels.listings.innerHTML = '<div class="skeleton" style="height:160px"></div>';

  try {
    const { data } = await api('/items/mine?limit=50');
    if (!data.items.length) {
      panels.listings.innerHTML = emptyState(
        'You have not reported anything yet.',
        '/report.html',
        'Report your first item',
      );
      return;
    }

    panels.listings.innerHTML = `
      <div class="panel">
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Item</th><th>Type</th><th>Status</th><th>Claims</th><th>Reported</th><th></th></tr>
            </thead>
            <tbody>
              ${data.items
                .map(
                  (item) => `
                <tr>
                  <td><a href="/item.html?id=${item.id}">${escapeHtml(item.title)}</a>
                      <div class="muted" style="font-size:.78rem">${escapeHtml(item.location)}</div></td>
                  <td>${typeBadge(item.listing_type)}</td>
                  <td>${statusBadge(item.status)}</td>
                  <td>${item.claim_count ?? 0}${
                    item.pending_claims ? ` <span class="badge badge-pending">${item.pending_claims} new</span>` : ''
                  }</td>
                  <td><small>${formatDate(item.created_at)}</small></td>
                  <td class="actions">
                    <a class="btn btn-ghost btn-sm" href="/item.html?id=${item.id}">Open</a>
                  </td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (error) {
    panels.listings.innerHTML = `<div class="alert alert-error">${escapeHtml(error.message)}</div>`;
  }
}

/* ------------------------------ my claims ------------------------------ */

async function loadMyClaims() {
  panels.claims.innerHTML = '<div class="skeleton" style="height:160px"></div>';

  try {
    const { data } = await api('/claims/mine?limit=50');
    if (!data.claims.length) {
      panels.claims.innerHTML = emptyState(
        'You have not claimed anything yet.',
        '/browse.html',
        'Browse items to claim',
      );
      return;
    }

    panels.claims.innerHTML = `
      <div class="stack">
        ${data.claims
          .map(
            (claim) => `
          <div class="card card-flat">
            <div class="row-between">
              <div>
                <a href="/item.html?id=${claim.item_id}"><strong>${escapeHtml(claim.item?.title ?? 'Item removed')}</strong></a>
                <div class="muted" style="font-size:.82rem">Submitted ${timeAgo(claim.created_at)}</div>
              </div>
              ${statusBadge(claim.status)}
            </div>
            <p style="font-size:.9rem;margin:.6rem 0 0">${escapeHtml(claim.message)}</p>
            ${
              claim.review_note
                ? `<p class="muted" style="font-size:.82rem;margin:.4rem 0 0">Owner note: ${escapeHtml(claim.review_note)}</p>`
                : ''
            }
            ${
              claim.status === 'pending'
                ? `<div class="row mt-2">
                     <button class="btn btn-ghost btn-sm" data-withdraw="${claim.id}">Withdraw claim</button>
                   </div>`
                : ''
            }
          </div>`,
          )
          .join('')}
      </div>
    `;

    qsa('[data-withdraw]', panels.claims).forEach((button) => {
      button.addEventListener('click', async () => {
        if (!confirm('Withdraw this claim?')) return;
        await withBusy(button, async () => {
          try {
            await api(`/claims/${button.dataset.withdraw}`, { method: 'DELETE' });
            toast('Claim withdrawn.', 'success');
            loadMyClaims();
            loadSummary();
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

/* --------------------------- received claims --------------------------- */

async function loadReceived() {
  panels.received.innerHTML = '<div class="skeleton" style="height:160px"></div>';

  try {
    const { data } = await api('/claims/received?limit=50');
    if (!data.claims.length) {
      panels.received.innerHTML = emptyState(
        'Nobody has claimed your listings yet.',
        '/report.html',
        'Report an item',
      );
      return;
    }

    panels.received.innerHTML = `
      <div class="stack">
        ${data.claims
          .map(
            (claim) => `
          <div class="card card-flat">
            <div class="row-between">
              <div>
                <strong>${escapeHtml(claim.claimant?.full_name ?? 'Student')}</strong>
                <span class="muted" style="font-size:.82rem">
                  ${claim.claimant?.roll_number ? ` · ${escapeHtml(claim.claimant.roll_number)}` : ''}
                  ${claim.claimant?.department ? ` · ${escapeHtml(claim.claimant.department)}` : ''}
                </span>
                <div class="muted" style="font-size:.82rem">
                  Claimed <a href="/item.html?id=${claim.item_id}">${escapeHtml(claim.item?.title ?? 'item')}</a>
                  · ${timeAgo(claim.created_at)}
                </div>
              </div>
              ${statusBadge(claim.status)}
            </div>
            <p style="font-size:.9rem;margin:.6rem 0 0">${escapeHtml(claim.message)}</p>
            ${
              claim.proof_description
                ? `<p class="muted" style="font-size:.82rem;margin:.35rem 0 0">Proof: ${escapeHtml(claim.proof_description)}</p>`
                : ''
            }
            ${
              claim.contact_info
                ? `<p class="muted" style="font-size:.82rem;margin:.35rem 0 0">Contact: ${escapeHtml(claim.contact_info)}</p>`
                : ''
            }
            ${
              claim.status === 'pending'
                ? `<div class="row mt-2">
                     <button class="btn btn-success btn-sm" data-approve="${claim.id}">Approve</button>
                     <button class="btn btn-danger btn-sm" data-reject="${claim.id}">Reject</button>
                   </div>`
                : ''
            }
          </div>`,
          )
          .join('')}
      </div>
    `;

    qsa('[data-approve], [data-reject]', panels.received).forEach((button) => {
      button.addEventListener('click', async () => {
        const status = button.dataset.approve ? 'approved' : 'rejected';
        const id = button.dataset.approve ?? button.dataset.reject;
        await withBusy(button, async () => {
          try {
            await api(`/claims/${id}/status`, { method: 'PATCH', body: { status } });
            toast(`Claim ${status}.`, 'success');
            loadReceived();
            loadSummary();
          } catch (error) {
            toast(error.message, 'error');
          }
        });
      });
    });
  } catch (error) {
    panels.received.innerHTML = `<div class="alert alert-error">${escapeHtml(error.message)}</div>`;
  }
}

/* ---------------------------- notifications ---------------------------- */

const NOTIFICATION_ICON = {
  claim_received: '📥',
  claim_approved: '✅',
  claim_rejected: '❌',
  duplicate_alert: '🔁',
  item_resolved: '🎉',
  system: '🔔',
};

async function loadNotifications() {
  panels.notifications.innerHTML = '<div class="skeleton" style="height:160px"></div>';

  try {
    const { data } = await api('/notifications?limit=50');

    if (!data.notifications.length) {
      panels.notifications.innerHTML = emptyState('No notifications yet. They appear when someone claims your item.');
      return;
    }

    panels.notifications.innerHTML = `
      <div class="row-between mb-2">
        <span class="muted">${data.unread_count} unread of ${data.pagination.total}</span>
        <button class="btn btn-ghost btn-sm" id="mark-all">Mark all as read</button>
      </div>
      <div class="stack">
        ${data.notifications
          .map(
            (note) => `
          <div class="card card-flat" style="${note.is_read ? 'opacity:.72' : 'border-color:#c7d2fe'}">
            <div class="row-between">
              <div class="row" style="gap:.6rem">
                <span aria-hidden="true">${NOTIFICATION_ICON[note.type] ?? '🔔'}</span>
                <div>
                  <strong>${escapeHtml(note.title)}</strong>
                  <div class="muted" style="font-size:.84rem">${escapeHtml(note.body ?? '')}</div>
                  <div class="muted" style="font-size:.76rem">${timeAgo(note.created_at)}</div>
                </div>
              </div>
              ${
                note.is_read
                  ? ''
                  : `<button class="btn btn-ghost btn-sm" data-read="${note.id}">Mark read</button>`
              }
            </div>
          </div>`,
          )
          .join('')}
      </div>
    `;

    qsa('[data-read]', panels.notifications).forEach((button) => {
      button.addEventListener('click', async () => {
        await withBusy(button, async () => {
          try {
            await api(`/notifications/${button.dataset.read}/read`, { method: 'PATCH' });
            loadNotifications();
            loadSummary();
          } catch (error) {
            toast(error.message, 'error');
          }
        });
      });
    });

    qs('#mark-all')?.addEventListener('click', async (event) => {
      await withBusy(event.currentTarget, async () => {
        try {
          await api('/notifications/read-all', { method: 'POST' });
          toast('All notifications marked as read.', 'success');
          loadNotifications();
          loadSummary();
        } catch (error) {
          toast(error.message, 'error');
        }
      });
    });
  } catch (error) {
    panels.notifications.innerHTML = `<div class="alert alert-error">${escapeHtml(error.message)}</div>`;
  }
}

/* -------------------------------- boot --------------------------------- */

loadSummary();
loadListings();
