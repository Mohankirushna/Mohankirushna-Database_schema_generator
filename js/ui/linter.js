// Linter / validation panel — calls /api/validate and shows issues inline.

import { store } from '../state.js';

let elPanel, elBadge, debounceTimer;

const LEVEL_ICON = { error: '🔴', warning: '🟡', info: '🔵' };

export function initLinter({ panel, badge }) {
  elPanel = panel; elBadge = badge;
  store.subscribe(() => scheduleLint());
  scheduleLint();
}

function scheduleLint() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(runLint, 800);
}

async function runLint() {
  const issues = await store.lint().catch(() => []);
  render(issues);
}

function render(issues) {
  if (!elPanel) return;
  const errors   = issues.filter(i => i.level === 'error').length;
  const warnings = issues.filter(i => i.level === 'warning').length;
  const infos    = issues.filter(i => i.level === 'info').length;

  if (elBadge) {
    if (errors)        { elBadge.textContent = errors;   elBadge.className = 'lint-badge error'; }
    else if (warnings) { elBadge.textContent = warnings; elBadge.className = 'lint-badge warn'; }
    else               { elBadge.textContent = '✓';      elBadge.className = 'lint-badge ok'; }
  }

  if (!issues.length) {
    elPanel.innerHTML = '<div class="lint-ok">✓ No issues found.</div>'; return;
  }

  const rows = issues.map(i => {
    const loc = [i.table && `table:${i.table}`, i.column && `col:${i.column}`].filter(Boolean).join(' · ');
    return `<div class="lint-row lint-${i.level}">
      <span class="lint-icon">${LEVEL_ICON[i.level] || '•'}</span>
      <div>
        <span class="lint-code">${esc(i.code)}</span>
        ${loc ? `<span class="lint-loc">${esc(loc)}</span>` : ''}
        <div class="lint-msg">${esc(i.message)}</div>
      </div>
    </div>`;
  });
  elPanel.innerHTML = `<div class="lint-summary">${errors} error${errors !== 1 ? 's' : ''} · ${warnings} warning${warnings !== 1 ? 's' : ''} · ${infos} info</div>` + rows.join('');
}

function esc(s) {
  return String(s || '').replace(/[&<>]/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;' }[m]));
}
