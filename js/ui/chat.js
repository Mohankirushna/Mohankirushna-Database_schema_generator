// AI chat / incremental-edit panel. Sends instructions to the provider, applies IR
// edits to the store, or shows textual answers.

import { store } from '../state.js';
import { providers } from '../ai/provider.js';

let elLog, elInput, elSend;

export function initChat({ log, input, send }) {
  elLog = log; elInput = input; elSend = send;
  elSend.addEventListener('click', submit);
  elInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
  });
  add('ai', 'Hi! Describe a change in plain English — e.g. “add coupons”, “add phone to users”, or ask “which indexes am I missing?”.');
}

function add(who, text) {
  const row = document.createElement('div');
  row.className = 'chat-msg ' + who;
  row.innerHTML = `<span class="chat-who">${who === 'ai' ? 'AI' : 'You'}</span><div class="chat-text">${esc(text)}</div>`;
  elLog.appendChild(row);
  elLog.scrollTop = elLog.scrollHeight;
  return row;
}

async function submit() {
  const text = elInput.value.trim();
  if (!text) return;
  elInput.value = '';
  add('you', text);
  const pending = add('ai', '…thinking');

  try {
    const res = await providers.edit(store.getIR(), text);
    if (res.action === 'edit' && res.ir) {
      store.replaceIR(res.ir, { source: 'chat' });
      pending.querySelector('.chat-text').textContent =
        (res.note || 'Done — schema updated.') + (providers.usedFallback ? ' (offline fallback)' : '');
    } else {
      pending.querySelector('.chat-text').textContent = res.text || 'Done.';
    }
  } catch (e) {
    pending.querySelector('.chat-text').textContent = 'Error: ' + e.message;
  }
}

export function chatNote(text) { add('ai', text); }

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
}
