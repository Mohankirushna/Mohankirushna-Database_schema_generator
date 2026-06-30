// Visual ER canvas: draggable table cards + SVG relationship lines, plus an inspector
// panel for inline editing. Every edit writes back to the store, which re-syncs all outputs.

import { store } from '../state.js';

let elCanvas, elSvg, elInspector;
let hooks = {};          // { requestDeleteTable, requestDeleteColumn }
const CARD_W = 240;

export function initCanvas({ canvas, svg, inspector, hooks: h }) {
  elCanvas = canvas;
  elSvg = svg;
  elInspector = inspector;
  hooks = h || {};
  store.subscribe(() => { render(store.getIR()); renderInspector(); });
  render(store.getIR());
  renderInspector();
}

function cardHeight(t) { return 38 + t.columns.length * 26 + 12; }

export function render(ir) {
  if (!elCanvas) return;
  // remove old cards (keep the svg layer which is first child)
  [...elCanvas.querySelectorAll('.tbl-card')].forEach((n) => n.remove());

  let maxX = 0, maxY = 0;
  for (const t of ir.tables) {
    const card = document.createElement('div');
    card.className = 'tbl-card' + (store.selected === t.id ? ' selected' : '');
    card.style.left = t.x + 'px';
    card.style.top = t.y + 'px';
    card.style.width = CARD_W + 'px';
    card.dataset.id = t.id;

    const head = document.createElement('div');
    head.className = 'tbl-head';
    head.innerHTML = `<span class="tbl-name">${esc(t.name)}</span>
      <span class="tbl-count">${t.columns.length}</span>`;
    card.appendChild(head);

    for (const c of t.columns) {
      const row = document.createElement('div');
      row.className = 'tbl-col';
      const flags = [c.pk ? 'PK' : '', c.fk ? 'FK' : '', c.unique && !c.pk ? 'U' : '']
        .filter(Boolean).join(' ');
      row.innerHTML =
        `<span class="col-name">${c.pk ? '🔑 ' : ''}${esc(c.name)}</span>
         <span class="col-type">${esc(c.type)}</span>
         ${flags ? `<span class="col-flag">${flags}</span>` : ''}`;
      card.appendChild(row);
    }

    head.addEventListener('pointerdown', (e) => startDrag(e, t.id, card));
    card.addEventListener('click', (e) => { e.stopPropagation(); select(t.id); });

    elCanvas.appendChild(card);
    maxX = Math.max(maxX, t.x + CARD_W);
    maxY = Math.max(maxY, t.y + cardHeight(t));
  }

  // size the canvas to fit content
  elCanvas.style.width = Math.max(maxX + 80, 1000) + 'px';
  elCanvas.style.height = Math.max(maxY + 80, 600) + 'px';
  elSvg.setAttribute('width', elCanvas.style.width.replace('px', ''));
  elSvg.setAttribute('height', elCanvas.style.height.replace('px', ''));
  renderLines(ir);
}

function renderLines(ir) {
  const pos = {};
  for (const t of ir.tables) pos[t.id] = t;
  const paths = [];
  for (const r of ir.relationships) {
    const [ft, fc] = (r.from || '').split('.');
    const [tt] = (r.to || '').split('.');
    const a = pos[ft], b = pos[tt];
    if (!a || !b) continue;
    const colIdx = Math.max(0, a.columns.findIndex((c) => c.name === fc));
    const ay = a.y + 38 + colIdx * 26 + 13;
    const by = b.y + 20;

    let ax, bx, cx1, cy1, cx2, cy2;
    // Tables in same column → route line around the left to stay visible
    if (Math.abs(a.x - b.x) < CARD_W) {
      ax = a.x; bx = b.x;
      const leftX = Math.min(a.x, b.x) - 60;
      cx1 = leftX; cy1 = ay; cx2 = leftX; cy2 = by;
    } else {
      ax = a.x + (a.x < b.x ? CARD_W : 0);
      bx = b.x + (b.x <= a.x ? CARD_W : 0);
      const mx = (ax + bx) / 2;
      cx1 = mx; cy1 = ay; cx2 = mx; cy2 = by;
    }
    paths.push(`<path d="M ${ax} ${ay} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${bx} ${by}"
      class="rel-line" fill="none"/>
      <circle cx="${ax}" cy="${ay}" r="3.5" class="rel-dot"/>
      <circle cx="${bx}" cy="${by}" r="3.5" class="rel-dot"/>`);
  }
  elSvg.innerHTML = paths.join('');
}

// ---- drag -----------------------------------------------------------------
let drag = null;
function startDrag(e, id, card) {
  e.preventDefault();
  const t = store.getTable(id);
  drag = { id, card, startX: e.clientX, startY: e.clientY, origX: t.x, origY: t.y, moved: false };
  card.classList.add('dragging');
  window.addEventListener('pointermove', onDrag);
  window.addEventListener('pointerup', endDrag);
}
function onDrag(e) {
  if (!drag) return;
  const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
  if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
  const nx = Math.max(0, drag.origX + dx), ny = Math.max(0, drag.origY + dy);
  drag.card.style.left = nx + 'px';
  drag.card.style.top = ny + 'px';
  drag.lastX = nx; drag.lastY = ny;
  // live-reroute lines
  const t = store.getTable(drag.id); t.x = nx; t.y = ny;
  renderLines(store.getIR());
}
function endDrag() {
  if (!drag) return;
  drag.card.classList.remove('dragging');
  window.removeEventListener('pointermove', onDrag);
  window.removeEventListener('pointerup', endDrag);
  if (drag.moved && drag.lastX != null) {
    const id = drag.id, x = drag.lastX, y = drag.lastY;
    store.commit((ir) => {
      const t = ir.tables.find((tb) => tb.id === id);
      if (t) { t.x = x; t.y = y; }
    }, { drag: true });
  }
  drag = null;
}

// ---- selection / inspector ------------------------------------------------
function select(id) {
  store.selected = id;
  render(store.getIR());
  renderInspector();
}

export function clearSelection() {
  store.selected = null;
  render(store.getIR());
  renderInspector();
}

const TYPES = ['uuid', 'varchar(255)', 'varchar(120)', 'text', 'int', 'bigint',
  'boolean', 'timestamp', 'date', 'decimal(10,2)', 'json'];

function renderInspector() {
  if (!elInspector) return;
  const t = store.selected ? store.getTable(store.selected) : null;
  if (!t) {
    elInspector.innerHTML = `<div class="insp-empty">Select a table on the canvas to edit its fields.</div>`;
    return;
  }
  const rows = t.columns.map((c, i) => `
    <div class="insp-col" data-i="${i}">
      <input class="i-name" value="${esc(c.name)}" data-i="${i}" />
      <select class="i-type" data-i="${i}">
        ${TYPES.concat(TYPES.includes(c.type) ? [] : [c.type]).map((ty) =>
          `<option ${ty === c.type ? 'selected' : ''}>${esc(ty)}</option>`).join('')}
      </select>
      <label title="primary key"><input type="checkbox" class="i-pk" data-i="${i}" ${c.pk ? 'checked' : ''}/>PK</label>
      <label title="nullable"><input type="checkbox" class="i-null" data-i="${i}" ${c.nullable ? 'checked' : ''}/>N</label>
      <label title="unique"><input type="checkbox" class="i-uniq" data-i="${i}" ${c.unique ? 'checked' : ''}/>U</label>
      <button class="i-del" data-i="${i}" title="delete column">×</button>
    </div>`).join('');

  elInspector.innerHTML = `
    <div class="insp-head">
      <input class="i-tname" value="${esc(t.name)}" />
      <button class="i-del-tbl" title="delete table">Delete table</button>
    </div>
    <div class="insp-cols">${rows}</div>
    <button class="i-add-col">+ Add column</button>`;

  // wire events
  const q = (s) => elInspector.querySelector(s);
  const qa = (s) => [...elInspector.querySelectorAll(s)];

  q('.i-tname').addEventListener('change', (e) => {
    const v = e.target.value.trim(); if (!v) return;
    store.commit((ir) => { const x = ir.tables.find((tb) => tb.id === t.id); x.name = v; }, {});
  });
  q('.i-del-tbl').addEventListener('click', () => hooks.requestDeleteTable && hooks.requestDeleteTable(t.id));
  q('.i-add-col').addEventListener('click', () => {
    store.commit((ir) => {
      const x = ir.tables.find((tb) => tb.id === t.id);
      let n = 'field', k = 1; while (x.columns.some((c) => c.name === n)) n = 'field' + (++k);
      x.columns.push({ name: n, type: 'varchar(120)', nullable: true });
    }, {});
  });

  qa('.i-name').forEach((inp) => inp.addEventListener('change', (e) => {
    const i = +e.target.dataset.i, v = e.target.value.trim(); if (!v) return;
    store.commit((ir) => { ir.tables.find((tb) => tb.id === t.id).columns[i].name = v; }, {});
  }));
  qa('.i-type').forEach((sel) => sel.addEventListener('change', (e) => {
    const i = +e.target.dataset.i;
    store.commit((ir) => { ir.tables.find((tb) => tb.id === t.id).columns[i].type = e.target.value; }, {});
  }));
  const toggle = (cls, prop) => qa(cls).forEach((cb) => cb.addEventListener('change', (e) => {
    const i = +e.target.dataset.i;
    store.commit((ir) => { ir.tables.find((tb) => tb.id === t.id).columns[i][prop] = e.target.checked; }, {});
  }));
  toggle('.i-pk', 'pk'); toggle('.i-null', 'nullable'); toggle('.i-uniq', 'unique');
  qa('.i-del').forEach((b) => b.addEventListener('click', (e) => {
    const i = +e.target.dataset.i;
    if (hooks.requestDeleteColumn) hooks.requestDeleteColumn(t.id, i);
  }));
}

export function refreshInspector() { renderInspector(); }

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (m) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
}
