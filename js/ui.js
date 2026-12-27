// Toasts, modals and confirm dialogs styled as library stationery.
import { $, esc } from './util.js';
import { icon } from './icons.js';

const stack = [];

export function toast(message, { title = '', kind = 'info', timeout = 5000, actions = [] } = {}) {
  const host = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.setAttribute('role', kind === 'reminder' ? 'alert' : 'status');
  el.innerHTML = `
    <div class="toast-icon">${icon(kind === 'reminder' ? 'bell' : kind === 'success' ? 'check' : kind === 'error' ? 'alert' : 'quill')}</div>
    <div class="toast-body">${title ? `<strong>${esc(title)}</strong>` : ''}<span>${esc(message)}</span>
      ${actions.length ? `<div class="toast-actions">${actions.map((a, i) => `<button class="btn btn-sm ${i ? 'btn-ghost' : ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}</div>` : ''}
    </div>
    <button class="toast-close" aria-label="Dismiss">${icon('x')}</button>`;
  const close = () => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 300);
  };
  el.querySelector('.toast-close').onclick = close;
  el.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { actions[+b.dataset.i].onClick?.(); close(); }));
  host.appendChild(el);
  if (timeout) setTimeout(close, timeout);
  return close;
}

/**
 * modal({ title, body: html|Node, actions: [{label, kind, onClick(root) -> false keeps open}], wide, onOpen(root) })
 */
export function modal({ title = '', subtitle = '', body = '', actions = [], wide = false, onOpen, onClose, className = '' }) {
  const root = document.createElement('div');
  root.className = 'modal-backdrop';
  root.innerHTML = `
    <div class="modal ${wide ? 'modal-wide' : ''} ${className}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="modal-head">
        <div><h2>${esc(title)}</h2>${subtitle ? `<p class="muted">${esc(subtitle)}</p>` : ''}</div>
        <button class="icon-btn modal-x" aria-label="Close">${icon('x')}</button>
      </header>
      <div class="modal-body"></div>
      ${actions.length ? `<footer class="modal-foot">${actions.map((a, i) => `<button class="btn ${a.kind ? 'btn-' + a.kind : ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}</footer>` : ''}
    </div>`;
  const bodyEl = root.querySelector('.modal-body');
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else if (body) bodyEl.appendChild(body);

  const close = () => {
    const i = stack.indexOf(api);
    if (i >= 0) stack.splice(i, 1);
    root.classList.add('leaving');
    setTimeout(() => root.remove(), 220);
    onClose?.();
  };
  const api = { root, close };
  root.addEventListener('mousedown', (e) => { if (e.target === root) close(); });
  root.querySelector('.modal-x').onclick = close;
  root.querySelectorAll('.modal-foot [data-i]').forEach((b) => {
    b.onclick = async () => {
      const r = await actions[+b.dataset.i].onClick?.(root);
      if (r !== false) close();
    };
  });
  $('#modal-root').appendChild(root);
  stack.push(api);
  requestAnimationFrame(() => root.classList.add('open'));
  onOpen?.(root);
  setTimeout(() => root.querySelector('[autofocus], input, textarea, select')?.focus(), 60);
  return api;
}

export const hasOpenModal = () => stack.length > 0;
export const closeTopModal = () => stack[stack.length - 1]?.close();

export function confirmBox(message, { title = 'Are you sure?', okLabel = 'Delete', cancelLabel = 'Cancel', danger = true } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    modal({
      title,
      body: `<p>${esc(message)}</p>`,
      actions: [
        { label: cancelLabel, kind: 'ghost', onClick: () => { answered = true; resolve(false); } },
        { label: okLabel, kind: danger ? 'danger' : 'primary', onClick: () => { answered = true; resolve(true); } },
      ],
      onClose: () => { if (!answered) resolve(false); },
    });
  });
}

export function promptBox(label, { title = '', value = '', okLabel = 'Save', placeholder = '' } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    modal({
      title: title || label,
      body: `<label class="field"><span>${esc(label)}</span><input class="input" name="v" value="${esc(value)}" placeholder="${esc(placeholder)}" autofocus></label>`,
      onOpen: (root) => root.querySelector('input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') root.querySelector('.modal-foot .btn-primary').click();
      }),
      actions: [
        { label: 'Cancel', kind: 'ghost', onClick: () => { answered = true; resolve(null); } },
        { label: okLabel, kind: 'primary', onClick: (root) => { answered = true; resolve(root.querySelector('input').value.trim()); } },
      ],
      onClose: () => { if (!answered) resolve(null); },
    });
  });
}

/** Read named form controls inside root into a plain object. */
export function formData(root) {
  const o = {};
  root.querySelectorAll('[name]').forEach((el) => {
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'file') return;
    else o[el.name] = el.value;
  });
  return o;
}
