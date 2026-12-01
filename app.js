const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TYPES = {bank:'Bank',cash:'Cash',equity:'Stocks',mf:'Mutual funds',debt:'Fixed income',gold:'Gold',property:'Property',crypto:'Crypto',liability:'Liability'};
const COLORS = ['#8b7cff','#3ee0c1','#ffb454','#ff6b8b','#5aa9ff','#c4f06a','#d58bff','#7a86a8'];
const S = {cfg: JSON.parse(localStorage.getItem('nw_cfg') || '{}'), data: {accounts:[], entries:[], goal:0}, sha: null, live: false};
let charts = {};

/* ---------- formatting ---------- */
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
const short = n => {
  const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (a >= 1e7) return s + '₹' + (a / 1e7).toFixed(2) + ' Cr';
  if (a >= 1e5) return s + '₹' + (a / 1e5).toFixed(2) + ' L';
  return s + '₹' + Math.round(a).toLocaleString('en-IN');
};
const pct = n => (n >= 0 ? '+' : '') + n.toFixed(1) + '%';
const dlabel = d => new Date(d + 'T00:00').toLocaleDateString('en-IN', {day:'numeric', month:'short', year:'2-digit'});
const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); setTimeout(() => e.classList.remove('on'), 2600); };

/* ---------- data helpers ---------- */
const sign = a => a.type === 'liability' ? -1 : 1;
const net = e => S.data.accounts.reduce((s, a) => s + (e.v[a.id] || 0) * sign(a), 0);
const sorted = () => [...S.data.entries].sort((a, b) => a.date.localeCompare(b.date));
const isOpening = d => d.endsWith('-01');
function months() {
  const m = {};
  sorted().forEach(e => { (m[e.date.slice(0, 7)] ||= []).push(e); });
  return Object.entries(m).map(([k, es]) => ({k, open: es[0], close: es[es.length - 1], n: es.length}));
}

/* ---------- GitHub storage (private repo) ---------- */
const api = () => `https://api.github.com/repos/${S.cfg.owner}/${S.cfg.repo}/contents/${S.cfg.path || 'data.json'}`;
const hdr = () => ({Authorization: 'Bearer ' + S.cfg.token, Accept: 'application/vnd.github+json'});
const b64d = s => decodeURIComponent(escape(atob(s.replace(/\n/g, ''))));
const b64e = s => btoa(unescape(encodeURIComponent(s)));

async function load() {
  if (!S.cfg.token) return demo();
  try {
    const r = await fetch(api(), {headers: hdr(), cache: 'no-store'});
    if (r.status === 404) { S.data = {accounts:[], entries:[], goal:0}; S.sha = null; }
    else if (!r.ok) throw new Error(r.status);
    else { const j = await r.json(); S.sha = j.sha; S.data = JSON.parse(b64d(j.content)); }
    S.live = true;
  } catch (e) { toast('Could not load data. Check owner, repo and token.'); return demo(); }
  render();
}
async function save(retry) {
  if (!S.live) return toast('Demo mode: changes are not saved. Connect a repo first.');
  const body = {message: 'Update ' + new Date().toISOString().slice(0, 10), content: b64e(JSON.stringify(S.data, null, 2))};
  if (S.sha) body.sha = S.sha;
  const r = await fetch(api(), {method: 'PUT', headers: hdr(), body: JSON.stringify(body)});
  if (r.status === 409 || r.status === 422) {
    if (retry) return toast('Save conflict. Reload the page and try again.');
    const g = await fetch(api(), {headers: hdr(), cache: 'no-store'});
    if (g.ok) {
      const j = await g.json(), rm = JSON.parse(b64d(j.content)); S.sha = j.sha;
      rm.accounts.forEach(a => { if (!S.data.accounts.find(x => x.id === a.id)) S.data.accounts.push(a); });
      rm.entries.forEach(e => { if (!S.data.entries.find(x => x.date === e.date)) S.data.entries.push(e); });
      S.data.goal = S.data.goal || rm.goal; render(); toast('Merged changes from another device');
      return save(true);
    }
  }
  if (!r.ok) return toast('Save failed (' + r.status + '). Token needs Contents: read and write.');
  S.sha = (await r.json()).content.sha;
  toast('Saved to private repo');
}

function demo() {
  S.live = false;
  const acc = [['hdfc','HDFC Savings','bank'],['cash','Cash','cash'],['eq','Stocks','equity'],['mf','Index funds','mf'],['fd','Fixed deposits','debt'],['gold','Gold','gold'],['cc','Credit card','liability']]
    .map(([id, name, type]) => ({id, name, type}));
  const base = {hdfc:240000, cash:20000, eq:420000, mf:650000, fd:300000, gold:150000, cc:30000};
  const entries = []; let t = 0;
  for (let i = 11; i >= 0; i--) {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
    const first = new Date(d), last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    [first, last].forEach(x => {
      t++; const g = 1 + t * 0.011 + Math.sin(t * 1.3) * 0.02, v = {};
      for (const k in base) v[k] = Math.round(base[k] * (k === 'cc' || k === 'cash' ? 1 + Math.sin(t) * .3 : g));
      entries.push({date: [x.getFullYear(), String(x.getMonth() + 1).padStart(2, '0'), String(x.getDate()).padStart(2, '0')].join('-'), v});
    });
  }
  S.data = {accounts: acc, entries: entries.filter(e => e.date <= new Date().toISOString().slice(0, 10)), goal: 5000000};
  render();
}

/* ---------- dialogs ---------- */
function ask(title, fields) {
  return new Promise(res => {
    const d = $('#dlg'), f = $('#dlg form');
    f.innerHTML = `<h3>${title}</h3>` + fields.map(x => `<label>${x.l}${x.o
      ? `<select name="${x.k}">${x.o.map(([v, t]) => `<option value="${esc(v)}" ${v === x.v ? 'selected' : ''}>${t}</option>`).join('')}</select>`
      : `<input name="${x.k}" type="${x.t || 'text'}" value="${esc(x.v ?? '')}" ${x.t === 'number' ? 'step="any"' : ''} ${x.r === false ? '' : 'required'}>`}</label>`).join('')
      + '<div class="row"><button value="x" formnovalidate>Cancel</button><button value="ok" class="pri">Save</button></div>';
    d.onclose = () => res(d.returnValue === 'ok' ? Object.fromEntries(new FormData(f)) : null);
    d.returnValue = ''; d.showModal();
  });
}

$('#cfg').onclick = async () => {
  const r = await ask('Connect private data repo', [
    {k:'owner', l:'GitHub username', v:S.cfg.owner}, {k:'repo', l:'Private repo name', v:S.cfg.repo},
    {k:'path', l:'Data file path', v:S.cfg.path || 'data.json'}, {k:'token', l:'Fine-grained token', t:'password', v:S.cfg.token}]);
  if (!r) return;
  S.cfg = r; localStorage.setItem('nw_cfg', JSON.stringify(r)); load();
};
$('#acct').onclick = async () => {
  const r = await ask('Add account', [{k:'name', l:'Name'}, {k:'type', l:'Type', o:Object.entries(TYPES)}]);
  if (!r) return;
  S.data.accounts.push({id: r.name.toLowerCase().replace(/\W+/g, '') + Math.random().toString(36).slice(2, 5), name: r.name, type: r.type});
  render(); save();
};
$('#snap').onclick = async () => {
  if (!S.data.accounts.length) return toast('Add an account first');
  const last = sorted().pop();
  const r = await ask('Add snapshot', [{k:'date', l:'Date (first or last day of the month)', t:'date', v:new Date().toISOString().slice(0, 10)},
    {k:'flow', l:'Money added since previous snapshot (optional, used for returns)', t:'number', r:false, v:''},
    ...S.data.accounts.filter(a => !a.closed).map(a => ({k:'a_' + a.id, l:esc(a.name) + (a.type === 'liability' ? ' (owed)' : ''), t:'number', v:last ? last.v[a.id] ?? 0 : 0}))]);
  if (!r) return;
  const v = {}; S.data.accounts.forEach(a => v[a.id] = +r['a_' + a.id] || 0);
  S.data.entries = S.data.entries.filter(e => e.date !== r.date); const en = {date: r.date, v}; if (r.flow !== '') en.flow = +r.flow; S.data.entries.push(en);
  render(); save();
};
$('#goal').onclick = async () => {
  const r = await ask('Net worth goal', [{k:'g', l:'Target in ₹', t:'number', v:S.data.goal || ''}]);
  if (!r) return; S.data.goal = +r.g; render(); save();
};
$('#eye').onclick = () => {
  const h = document.body.classList.toggle('hide'); localStorage.setItem('nw_hide', h ? 1 : '');
  $('#eye').textContent = h ? 'Show values' : 'Hide values';
};
$('#csv').onclick = () => {
  const A = S.data.accounts, rows = [['date', ...A.map(a => a.name + '|' + a.type), 'net worth']];
  sorted().forEach(e => rows.push([e.date, ...A.map(a => e.v[a.id] || 0), net(e)]));
  const url = URL.createObjectURL(new Blob([rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n')], {type:'text/csv'}));
  Object.assign(document.createElement('a'), {href:url, download:'networth.csv'}).click();
};

/* ---------- render ---------- */
function countUp(el, to, fmt) {
  const t0 = performance.now();
  (function f(t) {
    const p = Math.min((t - t0) / 900, 1), e = 1 - Math.pow(1 - p, 4);
    el.textContent = fmt(to * e); if (p < 1) requestAnimationFrame(f);
  })(t0);
}
function render() {
  const es = sorted(), A = S.data.accounts, last = es[es.length - 1], prev = es[es.length - 2];
  $('#mode').textContent = S.live ? 'Live from private repo' : 'Demo data (connect a repo to use yours)';
  $('#mode').classList.toggle('live', S.live);
  const nw = last ? net(last) : 0, pn = prev ? net(prev) : 0, d = nw - pn;
  const assets = last ? A.filter(a => a.type !== 'liability').reduce((s, a) => s + (last.v[a.id] || 0), 0) : 0;
  const debts = last ? A.filter(a => a.type === 'liability').reduce((s, a) => s + (last.v[a.id] || 0), 0) : 0;
  const ms = months().filter(m => m.n > 1), avg = ms.length ? ms.reduce((s, m) => s + net(m.close) - net(m.open), 0) / ms.length : 0;
  const gp = S.data.goal ? Math.max(0, Math.min(100, nw / S.data.goal * 100)) : 0;
  const rt = rate(es), x = xirr();
  const eta = S.data.goal && nw < S.data.goal && rt > 0 ? ', ETA ' + new Date(Date.now() + (S.data.goal - nw) / rt * 2629800000).toLocaleDateString('en-IN', {month:'short', year:'numeric'}) : '';

  const hero = $('#hero'); hero.className = 'hero sv'; countUp(hero, nw, inr);
  $('#kpis').innerHTML = [
    ['Since last snapshot', `<b class="sv ${d >= 0 ? 'up' : 'dn'}">${short(d)}</b><em class="sv">${pn ? pct(d / Math.abs(pn) * 100) : 'No earlier snapshot'}</em>`],
    ['Assets', `<b class="sv">${short(assets)}</b><em>${A.filter(a => a.type !== 'liability').length} accounts</em>`],
    ['Liabilities', `<b class="sv">${short(debts)}</b><em>${assets ? (debts / assets * 100).toFixed(1) : 0}% of assets</em>`],
    ['Avg change per month', `<b class="sv ${avg >= 0 ? 'up' : 'dn'}">${short(avg)}</b><em>Opening to closing</em>`],
    ['Annualised return', x == null ? '<b>Not enough data</b><em>Needs a few months</em>' : `<b class="${x >= 0 ? 'up' : 'dn'}">${pct(x * 100)}</b><em>Counts money added you enter</em>`],
    ['Goal', S.data.goal ? `<b class="sv">${gp.toFixed(0)}%</b><em class="sv">${short(nw)} of ${short(S.data.goal)}${eta}</em><div class="bar"><i id="gb"></i></div>` : '<b>Not set</b><em>Use Set goal</em>'],
  ].map(([l, h]) => `<div class="kpi"><small>${l}</small>${h}</div>`).join('');
  requestAnimationFrame(() => { const g = $('#gb'); if (g) g.style.width = gp + '%'; });

  if (!es.length) {
    $('#tbl').innerHTML = '<p class="empty">No snapshots yet. Add accounts, then add a snapshot for the first and last day of a month.</p>';
    Object.values(charts).forEach(c => c.destroy()); charts = {}; return;
  }
  drawCharts(es, A, last, prev); drawTable(A, last, prev, nw); drawMonths();
}
function drawTable(A, last, prev, nw) {
  const rows = A.filter(a => !a.closed || last.v[a.id]).map(a => ({a, v: last.v[a.id] || 0, p: prev ? prev.v[a.id] || 0 : 0})).sort((x, y) => y.v - x.v);
  const tot = rows.filter(r => r.a.type !== 'liability').reduce((s, r) => s + r.v, 0) || 1;
  $('#tbl').innerHTML = `<table><tr><th>Account<th>Balance<th>Change<th>Share of assets</tr>${rows.map(({a, v, p}) => {
    const c = (v - p) * sign(a);
    return `<tr data-id="${esc(a.id)}" title="Click to edit"><td>${esc(a.name)}<span class="tag">${TYPES[a.type]}</span><td class="sv">${a.type === 'liability' ? '-' : ''}${inr(v)}<td class="sv ${c >= 0 ? 'up' : 'dn'}">${prev ? short(c) : '-'}<td>${a.type === 'liability' ? '-' : `<span class="share" style="width:${v / tot * 90}px"></span><span class="sv">${(v / tot * 100).toFixed(1)}%</span>`}</tr>`;
  }).join('')}</table>`;
}
function drawCharts(es, A, last) {
  Object.values(charts).forEach(c => c.destroy());
  Chart.defaults.color = '#8a91ad'; Chart.defaults.font.family = "'Space Grotesk',sans-serif";
  const grid = {color: 'rgba(255,255,255,.06)'}, tick = {callback: v => short(v)};
  const tip = {backgroundColor: '#10142a', borderColor: 'rgba(255,255,255,.1)', borderWidth: 1, padding: 12, displayColors: false};
  const blur = document.body.classList.contains('hide');

  const pj = S.proj ? projection(es) : null;
  charts.c1 = new Chart($('#c1'), {type: 'line', data: {labels: pj ? pj.labels : es.map(e => dlabel(e.date)), datasets: [{
    data: es.map(net), tension: .35, borderColor: '#8b7cff', borderWidth: 2.5, fill: true,
    backgroundColor: c => { const {ctx, chartArea: a} = c.chart; if (!a) return; const g = ctx.createLinearGradient(0, a.top, 0, a.bottom); g.addColorStop(0, 'rgba(139,124,255,.4)'); g.addColorStop(1, 'rgba(139,124,255,0)'); return g; },
    pointRadius: 4, pointHoverRadius: 7, pointBackgroundColor: es.map(e => isOpening(e.date.slice(8)) || e.date.endsWith('-01') ? '#3ee0c1' : '#8b7cff'), pointBorderWidth: 0}, ...(pj ? [pj.ds] : [])]},
    options: {maintainAspectRatio: false, animation: {duration: 1400, easing: 'easeOutQuart'}, interaction: {mode: 'index', intersect: false},
      plugins: {legend: {display: false}, tooltip: {...tip, callbacks: {label: c => inr(c.parsed.y), title: c => { const e = es[c[0].dataIndex]; return c[0].label + (e ? (e.date.endsWith('-01') ? ' (opening)' : ' (closing)') : ' (projected)'); }}}},
      scales: {x: {grid: {display: false}, ticks: {maxTicksLimit: 8}}, y: {grid, ticks: tick}}}});

  const alloc = {}; A.forEach(a => { if (a.type !== 'liability') alloc[TYPES[a.type]] = (alloc[TYPES[a.type]] || 0) + (last.v[a.id] || 0); });
  charts.c2 = new Chart($('#c2'), {type: 'doughnut', data: {labels: Object.keys(alloc), datasets: [{data: Object.values(alloc), backgroundColor: COLORS, borderColor: '#0d1124', borderWidth: 3, hoverOffset: 8}]},
    options: {maintainAspectRatio: false, cutout: '68%', animation: {animateRotate: true, duration: 1400}, plugins: {legend: {position: 'right', labels: {usePointStyle: true, boxWidth: 8}}, tooltip: {...tip, callbacks: {label: c => c.label + ': ' + inr(c.parsed)}}}}});

  const ms = months().filter(m => m.n > 1), ch = ms.map(m => net(m.close) - net(m.open));
  charts.c3 = new Chart($('#c3'), {type: 'bar', data: {labels: ms.map(m => new Date(m.k + '-01T00:00').toLocaleDateString('en-IN', {month: 'short', year: '2-digit'})), datasets: [{data: ch, borderRadius: 8, backgroundColor: ch.map(v => v >= 0 ? '#3ee0c1' : '#ff6b8b')}]},
    options: {maintainAspectRatio: false, animation: {duration: 1200}, plugins: {legend: {display: false}, tooltip: {...tip, callbacks: {label: c => inr(c.parsed.y)}}}, scales: {x: {grid: {display: false}}, y: {grid, ticks: tick}}}});
  drawHist(es);
  if (blur) Object.values(charts).forEach(c => c.canvas.style.filter = 'blur(10px)');
}

function rate(es) {
  if (es.length < 2) return 0;
  const m = (new Date(es[es.length - 1].date) - new Date(es[0].date)) / 2629800000;
  return m > 0 ? (net(es[es.length - 1]) - net(es[0])) / m : 0;
}
function projection(es) {
  const L = es[es.length - 1], r = rate(es), n = net(L), labels = es.map(e => dlabel(e.date)), data = es.slice(1).map(() => null);
  data.push(n);
  for (let i = 1; i <= 12; i++) {
    const d = new Date(L.date + 'T00:00'); d.setMonth(d.getMonth() + i);
    labels.push(d.toLocaleDateString('en-IN', {day:'numeric', month:'short', year:'2-digit'})); data.push(n + r * i);
  }
  return {labels, ds: {label: 'Projected', data, borderColor: '#ffb454', borderDash: [6, 6], borderWidth: 2, fill: false, tension: 0, pointRadius: 0, pointHoverRadius: 5}};
}
function xirr() {
  const es = sorted(); if (es.length < 2) return null;
  const t0 = new Date(es[0].date), yr = d => (new Date(d) - t0) / 31557600000, L = es[es.length - 1];
  if (yr(L.date) < 0.08) return null;
  const cf = [[0, -net(es[0])]];
  es.slice(1).forEach(e => { if (e.flow) cf.push([yr(e.date), -e.flow]); });
  cf.push([yr(L.date), net(L)]);
  const f = r => cf.reduce((s, [t, c]) => s + c / Math.pow(1 + r, t), 0);
  let lo = -.95, hi = 20; if (f(lo) * f(hi) > 0) return null;
  for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; f(lo) * f(m) <= 0 ? hi = m : lo = m; }
  return (lo + hi) / 2;
}
function drawMonths() {
  let pc = null;
  const rows = months().map(m => {
    const o = net(m.open), c = net(m.close), w = m.n > 1 ? c - o : null, mom = pc === null ? null : c - pc, r = {m, o, c, w, mom, mp: mom !== null && pc ? mom / Math.abs(pc) * 100 : null};
    pc = c; return r;
  }).reverse();
  const cell = v => v === null ? '<td>-' : `<td class="sv ${v >= 0 ? 'up' : 'dn'}">${short(v)}`;
  $('#mt').innerHTML = `<table><tr><th>Month<th>Opening<th>Closing<th>Within month<th>vs previous closing<th>%</tr>${rows.map(r =>
    `<tr><td>${new Date(r.m.k + '-01T00:00').toLocaleDateString('en-IN', {month:'short', year:'numeric'})}<td class="sv">${short(r.o)}<td class="sv">${short(r.c)}${cell(r.w)}${cell(r.mom)}<td class="sv ${r.mp >= 0 ? 'up' : 'dn'}">${r.mp === null ? '-' : pct(r.mp)}</tr>`).join('')}</table>`;
}
function drawHist(es) {
  const A = S.data.accounts, sel = $('#hs');
  sel.innerHTML = A.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
  if (!A.find(a => a.id === S.hist)) S.hist = A[0] && A[0].id;
  sel.value = S.hist;
  const a = A.find(x => x.id === S.hist); if (!a) return;
  charts.c4 = new Chart($('#c4'), {type: 'line', data: {labels: es.map(e => dlabel(e.date)), datasets: [{data: es.map(e => e.v[a.id] || 0), borderColor: '#3ee0c1', backgroundColor: 'rgba(62,224,193,.12)', fill: true, tension: .35, pointRadius: 3, borderWidth: 2.5}]},
    options: {maintainAspectRatio: false, animation: {duration: 900}, plugins: {legend: {display: false}, tooltip: {backgroundColor: '#10142a', padding: 12, displayColors: false, callbacks: {label: c => inr(c.parsed.y)}}},
      scales: {x: {grid: {display: false}, ticks: {maxTicksLimit: 8}}, y: {grid: {color: 'rgba(255,255,255,.06)'}, ticks: {callback: v => short(v)}}}}});
}
$('#hs').onchange = e => { S.hist = e.target.value; charts.c4.destroy(); drawHist(sorted()); if (document.body.classList.contains('hide')) charts.c4.canvas.style.filter = 'blur(10px)'; };
$('#proj').onclick = () => { S.proj = !S.proj; $('#proj').textContent = S.proj ? 'Hide projection' : 'Projection'; render(); };
$('#imp').onclick = () => $('#file').click();
$('#file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  const rows = (await f.text()).trim().split(/\r?\n/).map(l => l.split(',').map(c => c.replace(/^"|"$/g, '').trim()));
  const cols = rows.shift().map((c, i) => {
    if (i === 0 || /^net worth$/i.test(c)) return null;
    const [n, t] = c.split('|'); let a = S.data.accounts.find(x => x.name.toLowerCase() === n.trim().toLowerCase());
    if (!a) { a = {id: n.toLowerCase().replace(/\W+/g, '') + Math.random().toString(36).slice(2, 5), name: n.trim(), type: TYPES[(t || '').trim()] ? t.trim() : 'bank'}; S.data.accounts.push(a); }
    return a;
  });
  let n = 0;
  rows.forEach(r => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r[0])) return;
    const v = {}; cols.forEach((a, i) => { if (a) v[a.id] = +r[i] || 0; });
    S.data.entries = S.data.entries.filter(x => x.date !== r[0]); S.data.entries.push({date: r[0], v}); n++;
  });
  toast(`Imported ${n} snapshots`); render(); save();
};
async function editAcct(id) {
  const a = S.data.accounts.find(x => x.id === id); if (!a) return;
  const r = await ask('Edit account', [{k:'name', l:'Name', v:a.name}, {k:'type', l:'Type', o:Object.entries(TYPES), v:a.type},
    {k:'closed', l:'Status', o:[['no', 'Open'], ['yes', 'Closed (left out of new snapshots)']], v:a.closed ? 'yes' : 'no'}]);
  if (!r) return;
  a.name = r.name.trim() || a.name; a.type = r.type;
  if (r.closed === 'yes') a.closed = true; else delete a.closed;
  render(); save();
}
$('#tbl').onclick = e => { const t = e.target.closest('tr[data-id]'); if (t) editAcct(t.dataset.id); };
$('#edit').onclick = async () => {
  if (!S.data.accounts.length) return toast('No accounts yet');
  const r = await ask('Edit which account?', [{k:'id', l:'Account', o:S.data.accounts.map(a => [a.id, esc(a.name)])}]);
  if (r) editAcct(r.id);
};
const _eye = $('#eye').onclick;
$('#eye').onclick = () => { _eye(); Object.values(charts).forEach(c => c.canvas.style.filter = document.body.classList.contains('hide') ? 'blur(10px)' : ''); };
if (localStorage.getItem('nw_hide')) { document.body.classList.add('hide'); $('#eye').textContent = 'Show values'; }
load();
