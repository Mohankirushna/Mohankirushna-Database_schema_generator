// Performance Simulator — heuristic estimates for a schema at a given row scale.
// Pure client-side calculation; no AI call needed.

import { store } from '../state.js';

export function initSimulator({ container }) {
  store.subscribe(() => { if (container.classList.contains('visible')) renderSim(container); });

  // render when tab becomes visible
  const btn = document.getElementById('btn-sim');
  if (btn) btn.addEventListener('click', () => {
    container.classList.toggle('visible');
    if (container.classList.contains('visible')) renderSim(container);
  });
}

function renderSim(container) {
  const ir = store.getIR();
  let html = `
    <div class="sim-header">
      <h4>Performance Simulator</h4>
      <div class="sim-scale-row">
        <label>Rows per table</label>
        <select id="sim-scale">
          <option value="1000">1K (dev)</option>
          <option value="100000">100K (small prod)</option>
          <option value="1000000" selected>1M (medium)</option>
          <option value="10000000">10M (large)</option>
          <option value="50000000">50M (very large)</option>
        </select>
      </div>
    </div>
    <div id="sim-results"></div>`;
  container.innerHTML = html;
  container.querySelector('#sim-scale').addEventListener('change', e => estimate(ir, +e.target.value, container));
  estimate(ir, 1_000_000, container);
}

function estimate(ir, scale, container) {
  const results = ir.tables.map(t => {
    const colBytes = t.columns.reduce((acc, c) => {
      const b = (c.type || '').split('(')[0].toLowerCase();
      const sizes = { uuid: 16, 'varchar': 100, text: 500, int: 4, bigint: 8, boolean: 1, timestamp: 8, date: 4, 'decimal': 8, json: 200, float: 8 };
      return acc + (sizes[b] || 100);
    }, 50); // 50b row overhead

    const fkCols   = t.columns.filter(c => c.fk).length;
    const idxCols  = (t.indexes || []).length + fkCols; // auto FK indexes
    const rowBytes = colBytes;
    const totalMB  = Math.round((scale * rowBytes) / (1024 * 1024));
    const idxMB    = Math.round((scale * idxCols * 12) / (1024 * 1024));

    // query latency heuristic
    const hasGoodIdx = idxCols > 0;
    const seqScan    = scale > 100_000;
    const latency    = !hasGoodIdx && seqScan
      ? `~${Math.round(scale / 50_000)}ms (full scan — add indexes!)`
      : scale > 5_000_000 ? '~50–200ms (consider partitioning)'
      : '~1–10ms (well-indexed)';

    const bottlenecks = [];
    if (t.columns.length > 20) bottlenecks.push('Wide table — consider vertical split');
    if (!hasGoodIdx && scale > 10_000) bottlenecks.push('No indexes — reads will be slow');
    if (fkCols > 0 && idxCols === 0) bottlenecks.push('FK columns unindexed — JOINs will be slow');
    const hasJson = t.columns.some(c => c.type?.startsWith('json'));
    if (hasJson) bottlenecks.push('JSON columns — avoid querying inside JSON at scale');

    const monthlyCost = totalMB < 10_000 ? '$0–5' : totalMB < 100_000 ? '$20–80' : '$100–500+';

    return { name: t.name, totalMB, idxMB, latency, bottlenecks, monthlyCost };
  });

  const totalStorage = results.reduce((s, r) => s + r.totalMB, 0);

  const rows = results.map(r => `
    <div class="sim-table">
      <div class="sim-tname">${esc(r.name)}</div>
      <div class="sim-metrics">
        <div><span>Data</span><b>${fmtMB(r.totalMB)}</b></div>
        <div><span>Indexes</span><b>${fmtMB(r.idxMB)}</b></div>
        <div><span>Read latency</span><b>${esc(r.latency)}</b></div>
        <div><span>~Storage cost</span><b>${esc(r.monthlyCost)}/mo</b></div>
      </div>
      ${r.bottlenecks.length ? `<ul class="sim-issues">${r.bottlenecks.map(b => `<li>⚠ ${esc(b)}</li>`).join('')}</ul>` : `<div class="sim-ok">✓ No bottlenecks detected at this scale.</div>`}
    </div>`).join('');

  const n = Number(scale).toLocaleString();
  document.getElementById('sim-results').innerHTML = `
    <div class="sim-total">Total storage estimate at ${n} rows/table: <b>${fmtMB(totalStorage)}</b></div>
    ${rows}`;
}

function fmtMB(mb) { return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`; }
function esc(s) { return String(s || '').replace(/[&<>]/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;' }[m])); }
