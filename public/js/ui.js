/**
 * Shared UI helpers: header, toasts, formatting and the item card renderer.
 * Everything here is plain DOM - no framework.
 */
import { api, session } from './api.js';

export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => [...root.querySelectorAll(selector)];

export function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${String(date.getDate()).padStart(2, '0')} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function timeAgo(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  return formatDate(value);
}

export const badge = (text, kind = '') => `<span class="badge ${kind ? 'badge-' + kind : ''}">${escapeHtml(text)}</span>`;
export const typeBadge = (type) => badge(type === 'lost' ? 'Lost' : 'Found', type);
export const statusBadge = (status) => badge(status, status);

/* ------------------------------- toasts ------------------------------- */

function toastHost() {
  let host = qs('#toasts');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toasts';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }
  return host;
}

export function toast(message, type = 'info') {
  const host = toastHost();
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity .25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3600);
}

export function alertBox(container, message, type = 'error') {
  if (!container) return;
  container.innerHTML = `<div class="alert alert-${type}">${escapeHtml(message)}</div>`;
}

export function clearAlert(container) {
  if (container) container.innerHTML = '';
}

/** Disables a button and shows a spinner while an async action runs. */
export async function withBusy(button, task) {
  if (!button) return task();
  const original = button.innerHTML;
  button.disabled = true;
  button.innerHTML = '<span class="spinner"></span> Working...';
  try {
    return await task();
  } finally {
    button.disabled = false;
    button.innerHTML = original;
  }
}

/* ------------------------------- header ------------------------------- */

const NAV = [
  { href: '/browse.html', label: 'Browse' },
  { href: '/report.html', label: 'Report an item' },
  { href: '/dashboard.html', label: 'Dashboard' },
];

export function renderHeader() {
  const host = qs('#app-header');
  if (!host) return;

  const path = location.pathname === '/' ? '/index.html' : location.pathname;
  const user = session.user;

  const navLinks = NAV.map(
    (item) =>
      `<a href="${item.href}"${path === item.href ? ' aria-current="page"' : ''}>${item.label}</a>`,
  ).join('');

  const adminLink = session.isAdmin
    ? `<a href="/admin.html"${path === '/admin.html' ? ' aria-current="page"' : ''}>Admin</a>`
    : '';

  const actions = session.isLoggedIn
    ? `<span class="muted" style="font-size:.85rem">${escapeHtml(user?.full_name ?? 'Account')}</span>
       <button class="btn btn-ghost btn-sm" id="logout-btn" type="button">Log out</button>`
    : `<a class="btn btn-ghost btn-sm" href="/login.html">Log in</a>
       <a class="btn btn-sm" href="/register.html">Sign up</a>`;

  host.className = 'site-header';
  host.innerHTML = `
    <div class="container header-inner">
      <a class="brand" href="/">
        <span class="brand-mark" aria-hidden="true">F</span>
        <span>Found<span class="brand-x">X</span></span>
      </a>
      <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="primary-nav" aria-label="Open menu">&#9776;</button>
      <nav class="nav" id="primary-nav" aria-label="Primary">
        ${navLinks}${adminLink}
      </nav>
      <div class="header-actions">${actions}</div>
    </div>
  `;

  const toggle = qs('.nav-toggle', host);
  const nav = qs('#primary-nav', host);
  toggle?.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  });

  qs('#logout-btn', host)?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    await withBusy(button, async () => {
      try {
        await api('/auth/logout', { method: 'POST' });
      } catch {
        /* the local session is cleared either way */
      }
      session.clear();
      toast('Logged out.', 'success');
      setTimeout(() => location.assign('/'), 350);
    });
  });
}

/* ------------------------------ item card ----------------------------- */

export function itemCard(item) {
  const photo = item.image_url
    ? `<img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}" loading="lazy">`
    : '<span aria-hidden="true">&#128230;</span>';

  return `
    <article class="item-card">
      <div class="thumb">${photo}</div>
      <div class="body">
        <div class="row" style="gap:.4rem">
          ${typeBadge(item.listing_type)}
          ${statusBadge(item.status)}
        </div>
        <h3><a href="/item.html?id=${item.id}">${escapeHtml(item.title)}</a></h3>
        <div class="meta">
          <span>${escapeHtml(item.category?.name ?? 'Uncategorised')}</span>
          <span>${escapeHtml(item.location)}</span>
        </div>
        <div class="foot">
          <small>${timeAgo(item.created_at)}</small>
          <small>${escapeHtml(item.campus_building ?? '')}</small>
        </div>
      </div>
    </article>
  `;
}

export function emptyState(message, actionHref, actionLabel) {
  return `
    <div class="empty">
      <div class="big" aria-hidden="true">&#128269;</div>
      <p>${escapeHtml(message)}</p>
      ${actionHref ? `<a class="btn btn-soft" href="${actionHref}">${escapeHtml(actionLabel)}</a>` : ''}
    </div>
  `;
}

export function skeletonGrid(count = 4) {
  return `<div class="item-grid">${Array.from({ length: count })
    .map(
      () => `
      <div class="item-card">
        <div class="skeleton" style="aspect-ratio:4/3"></div>
        <div class="body">
          <div class="skeleton" style="height:14px;width:60%"></div>
          <div class="skeleton" style="height:18px;width:90%"></div>
          <div class="skeleton" style="height:12px;width:70%"></div>
        </div>
      </div>`,
    )
    .join('')}</div>`;
}
