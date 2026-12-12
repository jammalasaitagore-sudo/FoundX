import { api, param, session } from './api.js';
import {
  alertBox,
  clearAlert,
  emptyState,
  escapeHtml,
  formatDate,
  itemCard,
  qs,
  renderHeader,
  statusBadge,
  timeAgo,
  toast,
  typeBadge,
  withBusy,
} from './ui.js';
renderHeader();

const itemId = param('id');
const root = qs('#item-root');
qs('#item-id').textContent = itemId || '-';

if (!itemId) {
  root.innerHTML = emptyState('No item was requested.', '/browse.html', 'Browse items');
}

let currentItem = null;

/* ------------------------------- render -------------------------------- */

function renderItem(item) {
  const isOwner = session.user?.id === item.owner?.id;
  const isAdmin = session.isAdmin;
  const canManage = isOwner || isAdmin;
  const canClaim = session.isLoggedIn && !isOwner && ['open', 'claimed'].includes(item.status);

  const photo = item.image_url
    ? `<img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}">`
    : '<span class="muted">No photo provided</span>';

  root.innerHTML = `
    <div class="detail-grid">
      <div>
        <div class="detail-photo">${photo}</div>

        <div class="card mt-2">
          <div class="row" style="gap:.5rem">
            ${typeBadge(item.listing_type)}
            ${statusBadge(item.status)}
            ${item.category ? `<span class="badge">${escapeHtml(item.category.name)}</span>` : ''}
          </div>
          <h1 class="mt-1">${escapeHtml(item.title)}</h1>
          <p style="white-space: pre-line">${escapeHtml(item.description)}</p>

          <dl class="detail-list">
            <dt>Location</dt><dd>${escapeHtml(item.location)}</dd>
            <dt>Building</dt><dd>${escapeHtml(item.campus_building ?? 'Not specified')}</dd>
            <dt>Date</dt><dd>${formatDate(item.event_date)}</dd>
            <dt>Reported</dt><dd>${timeAgo(item.created_at)}</dd>
            <dt>Posted by</dt>
            <dd>${escapeHtml(item.owner?.full_name ?? 'Unknown')}${
              item.owner?.department ? ` · ${escapeHtml(item.owner.department)}` : ''
            }</dd>
            ${item.contact_info ? `<dt>Contact</dt><dd>${escapeHtml(item.contact_info)}</dd>` : ''}
            <dt>Views</dt><dd>${item.views ?? 0}</dd>
            <dt>Claims</dt><dd>${item.claim_count ?? 0}</dd>
          </dl>
        </div>
      </div>

      <aside class="stack">
        <div class="card" id="action-card"></div>
        <div class="card" id="claims-card"></div>
      </aside>
    </div>
  `;

  renderActionCard(item, { canManage, canClaim, isOwner, isAdmin });
  if (canManage) loadClaimsForItem(item.id);
}

/* ----------------------------- action card ----------------------------- */

function renderActionCard(item, { canManage, canClaim, isOwner, isAdmin }) {
  const host = qs('#action-card');

  if (canClaim) {
    host.innerHTML = `
      <h2 class="mt-0" style="font-size: 1.1rem">Claim this item</h2>
      <p class="muted" style="font-size: 0.88rem">
        Describe something only the owner would know — a scratch, a sticker, what is inside.
        The person who posted the item reviews your claim.
      </p>
      <form id="claim-form" novalidate>
        <div id="claim-alert"></div>
        <label class="field">
          <span class="label">Why is this yours?</span>
          <textarea id="claim-message" required minlength="10" maxlength="1000"
            placeholder="It has a blue sticker on the back and my roll number inside..."></textarea>
          <span class="field-error" id="claim-message-error"></span>
        </label>
        <label class="field">
          <span class="label">Proof (optional)</span>
          <input type="text" id="claim-proof" maxlength="500" placeholder="I can show the purchase bill" />
        </label>
        <label class="field">
          <span class="label">How to reach you (optional)</span>
          <input type="tel" id="claim-contact" maxlength="160" placeholder="+91 90000 00000" />
        </label>
        <button class="btn btn-block" type="submit">Submit claim</button>
      </form>
    `;
    qs('#claim-form').addEventListener('submit', submitClaim);
    return;
  }

  if (canManage) {
    // Only offer the moves the API will actually accept.
    const STATUS_TRANSITIONS = {
      open: ['claimed', 'resolved', 'archived'],
      claimed: ['open', 'resolved', 'archived'],
      resolved: ['open', 'archived'],
      archived: ['open'],
    };
    const statuses = STATUS_TRANSITIONS[item.status] ?? [];

    host.innerHTML = `
      <h2 class="mt-0" style="font-size: 1.1rem">${isAdmin && !isOwner ? 'Admin actions' : 'Your listing'}</h2>
      <p class="muted" style="font-size: 0.88rem">
        ${isOwner ? 'You posted this item, so you can change its status or remove it.' : 'You are signed in as an administrator.'}
      </p>
      <div id="owner-alert"></div>
      ${
        statuses.length
          ? `<label class="field">
               <span class="label">Change status to</span>
               <select id="status-select">
                 ${statuses.map((status) => `<option value="${status}">${status}</option>`).join('')}
               </select>
             </label>
             <button class="btn btn-block" id="status-btn" type="button">Update status</button>`
          : '<p class="muted" style="font-size:.88rem">This listing is closed — no further status changes are possible.</p>'
      }
      <button class="btn btn-danger btn-block mt-1" id="delete-btn" type="button">Delete this item</button>
    `;

    qs('#status-btn')?.addEventListener('click', async (event) => {
      const status = qs('#status-select').value;
      await withBusy(event.currentTarget, async () => {
        try {
          const endpoint = isAdmin && !isOwner ? `/admin/items/${item.id}/status` : `/items/${item.id}/status`;
          await api(endpoint, { method: 'PATCH', body: { status } });
          toast('Status updated.', 'success');
          await load();
        } catch (error) {
          alertBox(qs('#owner-alert'), error.message);
        }
      });
    });

    qs('#delete-btn').addEventListener('click', async (event) => {
      if (!confirm('Delete this item permanently? Its claims will be removed too.')) return;
      await withBusy(event.currentTarget, async () => {
        try {
          await api(`/items/${item.id}`, { method: 'DELETE' });
          toast('Item deleted.', 'success');
          setTimeout(() => location.assign('/browse.html'), 500);
        } catch (error) {
          alertBox(qs('#owner-alert'), error.message);
        }
      });
    });
    return;
  }

  if (!session.isLoggedIn) {
    host.innerHTML = `
      <h2 class="mt-0" style="font-size: 1.1rem">Is this yours?</h2>
      <p class="muted" style="font-size: 0.88rem">Log in to claim this item.</p>
      <a class="btn btn-block" href="/login.html?next=${encodeURIComponent(`/item.html?id=${item.id}`)}">Log in to claim</a>
      <a class="btn btn-ghost btn-block mt-1" href="/register.html">Create an account</a>
    `;
    return;
  }

  host.innerHTML = `
    <h2 class="mt-0" style="font-size: 1.1rem">This item is ${escapeHtml(item.status)}</h2>
    <p class="muted" style="font-size: 0.88rem">It is no longer accepting new claims.</p>
    <a class="btn btn-ghost btn-block" href="/browse.html">Browse other items</a>
  `;
}

/* -------------------------------- claims -------------------------------- */

async function submitClaim(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = qs('button[type="submit"]', form);
  const message = qs('#claim-message').value.trim();
  const errorEl = qs('#claim-message-error');
  const alertHost = qs('#claim-alert');

  clearAlert(alertHost);
  errorEl.classList.remove('show');
  qs('#claim-message').classList.remove('invalid');

  if (message.length < 10) {
    qs('#claim-message').classList.add('invalid');
    errorEl.textContent = 'Please write at least 10 characters so the owner can verify it.';
    errorEl.classList.add('show');
    return;
  }

  await withBusy(button, async () => {
    try {
      await api(`/items/${currentItem.id}/claims`, {
        method: 'POST',
        body: {
          message,
          proof_description: qs('#claim-proof').value.trim() || undefined,
          contact_info: qs('#claim-contact').value.trim() || undefined,
        },
      });
      toast('Claim submitted. The owner has been notified.', 'success');
      form.reset();
      const host = qs('#action-card');
      host.innerHTML = `
        <h2 class="mt-0" style="font-size:1.1rem">Claim submitted</h2>
        <p class="muted" style="font-size:.88rem">You will get a notification once the owner reviews it.</p>
        <a class="btn btn-ghost btn-block" href="/dashboard.html">Go to my dashboard</a>
      `;
    } catch (error) {
      alertBox(alertHost, error.message);
    }
  });
}

async function loadClaimsForItem(id) {
  const host = qs('#claims-card');
  host.innerHTML = '<div class="skeleton" style="height:80px"></div>';

  try {
    const { data } = await api(`/items/${id}/claims`);
    if (!data.claims.length) {
      host.innerHTML = `
        <h2 class="mt-0" style="font-size:1.1rem">Claims</h2>
        <p class="muted" style="font-size:.88rem;margin:0">Nobody has claimed this item yet.</p>
      `;
      return;
    }

    host.innerHTML = `
      <h2 class="mt-0" style="font-size:1.1rem">Claims (${data.claims.length})</h2>
      <div class="stack" id="claims-list">
        ${data.claims
          .map(
            (claim) => `
          <div class="card card-flat" data-claim="${claim.id}">
            <div class="row-between">
              <strong>${escapeHtml(claim.claimant?.full_name ?? 'Student')}</strong>
              ${statusBadge(claim.status)}
            </div>
            <p style="font-size:.9rem;margin:.5rem 0">${escapeHtml(claim.message)}</p>
            ${
              claim.proof_description
                ? `<p class="muted" style="font-size:.82rem;margin:0">Proof: ${escapeHtml(claim.proof_description)}</p>`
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

    host.querySelectorAll('[data-approve], [data-reject]').forEach((button) => {
      button.addEventListener('click', async () => {
        const status = button.dataset.approve ? 'approved' : 'rejected';
        await withBusy(button, async () => {
          try {
            await api(`/claims/${button.dataset.approve ?? button.dataset.reject}/status`, {
              method: 'PATCH',
              body: { status },
            });
            toast(`Claim ${status}.`, 'success');
            await load();
          } catch (error) {
            toast(error.message, 'error');
          }
        });
      });
    });
  } catch (error) {
    host.innerHTML = `<div class="alert alert-error">${escapeHtml(error.message)}</div>`;
  }
}

/* ------------------------------- similar -------------------------------- */

async function loadSimilar(item) {
  const host = qs('#similar');
  if (!item.category?.slug) {
    qs('#similar-section').classList.add('hidden');
    return;
  }

  try {
    const { data } = await api(`/items?category=${item.category.slug}&limit=4&sort=newest`, { auth: false });
    const others = data.items.filter((other) => other.id !== item.id).slice(0, 4);
    if (!others.length) {
      qs('#similar-section').classList.add('hidden');
      return;
    }
    host.innerHTML = `<div class="item-grid">${others.map(itemCard).join('')}</div>`;
  } catch {
    qs('#similar-section').classList.add('hidden');
  }
}

/* -------------------------------- boot --------------------------------- */

async function load() {
  try {
    const { data } = await api(`/items/${itemId}`, { auth: false });
    currentItem = data.item;
    renderItem(currentItem);
    document.title = `${currentItem.title} — FoundX`;
    loadSimilar(currentItem);
  } catch (error) {
    root.innerHTML = emptyState(
      error.status === 404 ? 'That item does not exist or was removed.' : error.message,
      '/browse.html',
      'Browse items',
    );
  }
}

if (itemId) load();
