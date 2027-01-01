// F3 Peak City Stats — Shared Data Utilities
// ============================================================
// Every page reads same-origin data/raw.json, built daily from
// Slack_Data_Collector's per-year ledger files (#75). The pages
// never read the Google Sheet: it holds only the current year (#77).
// ============================================================

function f3ParseCSVLine(line) {
  line = line.replace(/\r$/, '');
  const result = [];
  let inQuote = false;
  let current = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuote && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuote = !inQuote;
      }
    } else if (ch === ',' && !inQuote) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

// headerRowIndex: 0-based index of the row containing column headers.
// All rows before headerRowIndex are skipped (metadata rows).
// NOTE: Does not support quoted fields containing literal newlines (RFC 4180 §2.6).
// Google Sheets "Publish to Web" CSV output does not emit embedded newlines
// for the sheet tabs used by this dashboard.
function f3ParseCSV(text, headerRowIndex) {
  const lines = text.trim().split('\n');
  const headers = f3ParseCSVLine(lines[headerRowIndex]).map(h => h.trim());
  return lines
    .slice(headerRowIndex + 1)
    .filter(line => line.trim() !== '')
    .map(line => {
      const vals = f3ParseCSVLine(line);
      return Object.fromEntries(headers.map((h, i) => [h, (vals[i] ?? '').trim()]));
    });
}

// Parse a date string as local midnight regardless of format.
// Handles ISO (YYYY-MM-DD) and Google Sheets M/D/YYYY formats.
function f3ParseLocalDate(str) {
  if (!str) return null;
  const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return new Date(+iso[1], +iso[2] - 1, +iso[3]);
  const mdy = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mdy) return new Date(+mdy[3], +mdy[1] - 1, +mdy[2]);
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

// Filters rows where row[field] falls within [from, to] date strings.
// Rows with unparseable dates are kept (never silently dropped).
function f3FilterByDateRange(rows, field, from, to) {
  const fromDate = from ? f3ParseLocalDate(from) : null;
  const toDate   = to   ? f3ParseLocalDate(to)   : null;
  return rows.filter(row => {
    const val = row[field];
    if (!val) return true;
    const d = f3ParseLocalDate(val);
    if (!d) return true;
    if (fromDate && d < fromDate) return false;
    if (toDate   && d > toDate)   return false;
    return true;
  });
}

function f3ShowLoading(containerId) {
  const el = document.getElementById(containerId);
  if (el) el.innerHTML = '<div class="status label" role="status">Loading…</div>';
}

function f3ShowError(containerId, msg = 'Data unavailable — try refreshing the page') {
  const el = document.getElementById(containerId);
  if (el) el.innerHTML = `<div class="status status--error label" role="alert">${f3Esc(msg)}</div>`;
}

function f3ShowEmpty(containerId, msg = 'No data yet') {
  delete _f3LazyPending[containerId];  // a chart still waiting to scroll in must not draw over this
  const el = document.getElementById(containerId);
  if (el) el.innerHTML = `<div class="status label empty-state">${f3Esc(msg)}</div>`;
}

// Marks `btn` as the pressed option within its .toggle group.
function f3SetPressed(btn) {
  btn.parentElement.querySelectorAll('button').forEach(b =>
    b.setAttribute('aria-pressed', String(b === btn)));
}

// ── ApexCharts theme ──
// One shared base so every chart reads as the handoff's flat ink bars:
// ink by default, green for exactly one bar, no grid, no toolbar.
const F3_INK = '#1a1a1a', F3_GREEN = '#4a5e3a', F3_MUTED = '#8a7a60';
const F3_UI_FONT = "'Open Sans', sans-serif", F3_DISPLAY_FONT = "'Barlow Condensed', sans-serif";

function f3Merge(base, over) {
  const out = { ...base };
  Object.entries(over || {}).forEach(([k, v]) => {
    const b = out[k];
    out[k] = (v && b && typeof v === 'object' && typeof b === 'object' && !Array.isArray(v) && !Array.isArray(b))
      ? f3Merge(b, v) : v;
  });
  return out;
}

function f3ApexOptions(over) {
  const axisLabels = { style: { colors: F3_MUTED, fontFamily: F3_UI_FONT, fontSize: '11px', fontWeight: 600 } };
  return f3Merge({
    chart: { toolbar: { show: false }, fontFamily: F3_UI_FONT, background: 'transparent', foreColor: F3_MUTED },
    colors: [F3_INK],
    grid: { show: false, padding: { left: 12, right: 0 } },
    fill: { opacity: 1 },
    dataLabels: { enabled: false },
    plotOptions: { bar: { borderRadius: 0 } },
    states: { hover: { filter: { type: 'darken', value: 0.85 } } },
    stroke: { show: false },
    legend: { fontFamily: F3_UI_FONT, fontSize: '11px', labels: { colors: F3_INK }, markers: { radius: 0 } },
    xaxis: { axisBorder: { color: F3_INK }, axisTicks: { show: false }, labels: axisLabels },
    yaxis: { labels: axisLabels },
    tooltip: { theme: 'light', style: { fontFamily: F3_UI_FONT } },
    noData: { text: 'No data yet', style: { fontFamily: F3_UI_FONT, color: F3_MUTED } },
  }, over);
}

// Colors function for a single-series bar chart: green at `index`, ink elsewhere.
function f3HighlightAt(index) {
  return [({ dataPointIndex }) => (dataPointIndex === index ? F3_GREEN : F3_INK)];
}

// Horizontal bars sorted high to low: the handoff's ranked list, with the
// leader in green and the value printed past the end of each bar.
// `fmt` formats the printed value (e.g. v => v + '%').
function f3RankedBarOptions(names, seriesName, data, fmt) {
  return f3ApexOptions({
    chart: { type: 'bar', height: Math.max(260, names.length * 30) },
    series: [{ name: seriesName, data }],
    xaxis: { categories: names, labels: { show: false }, axisBorder: { show: false } },
    colors: f3HighlightAt(0),
    plotOptions: { bar: { horizontal: true, barHeight: '45%', dataLabels: { position: 'top' } } },
    dataLabels: {
      enabled: true, offsetX: 24, textAnchor: 'start',
      formatter: fmt || (v => v),
      style: { fontSize: '15px', fontFamily: F3_DISPLAY_FONT, fontWeight: 800, colors: [F3_INK] },
    },
    tooltip: { y: { formatter: fmt || (v => v) } },
    yaxis: {
      // Headroom past the longest bar so its printed value is not clipped.
      max: Math.max(...data.map(Number)) * 1.3,
      labels: { maxWidth: 200, style: { colors: F3_INK, fontFamily: F3_DISPLAY_FONT, fontSize: '14px', fontWeight: 700 } },
    },
    grid: { padding: { right: 32 } },
  });
}

// Vertical columns (days, months, buckets) with the value printed on top.
// `highlight` is the one green column's index (default: the tallest).
function f3ColumnOptions(labels, seriesName, data, { highlight, fmt, height = 240 } = {}) {
  return f3ApexOptions({
    chart: { type: 'bar', height },
    series: [{ name: seriesName, data }],
    xaxis: { categories: labels, labels: { rotate: 0, hideOverlappingLabels: false } },
    yaxis: { show: false, min: 0, max: Math.max(1, ...data.map(Number)) * 1.2 },
    colors: f3HighlightAt(highlight === undefined ? f3MaxIndex(data) : highlight),
    plotOptions: { bar: { columnWidth: '70%', dataLabels: { position: 'top' } } },
    dataLabels: {
      enabled: true, offsetY: -28, formatter: fmt || (v => v),
      style: { fontSize: '16px', fontFamily: F3_DISPLAY_FONT, fontWeight: 800, colors: [F3_INK] },
    },
    tooltip: { y: { formatter: fmt || (v => v) } },
  });
}

// Index of the largest value (first one on ties); -1 for an empty list.
function f3MaxIndex(values) {
  let best = -1;
  values.forEach((v, i) => { if (best < 0 || v > values[best]) best = i; });
  return best;
}

// Sort order for a table column: blanks ('' / null / undefined) always last,
// numbers numerically, anything else as text. Columns mix numbers with blanks
// (e.g. "Days to 2nd" for an FNG who never came back), so never assume strings.
function f3CompareValues(a, b, dir = 1) {
  const blank = v => v === '' || v === null || v === undefined;
  if (blank(a) || blank(b)) return blank(a) === blank(b) ? 0 : blank(a) ? 1 : -1;
  const an = parseFloat(a);
  const bn = parseFloat(b);
  if (!isNaN(an) && !isNaN(bn)) return (an - bn) * dir;
  return String(a).localeCompare(String(b)) * dir;
}

// Attaches click-to-sort behavior to all <th data-sort="colName"> elements
// within the given table element.
// getRows: a function that returns the current rows to sort (enables live filtering)
function f3MakeSortable(tableId, getRows, renderFn) {
  const table = document.getElementById(tableId);
  if (!table) return;
  let sortCol = null;
  let sortDir = 1;
  table.querySelectorAll('th[data-sort]').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.sort;
      if (sortCol === col) {
        sortDir *= -1;
      } else {
        sortCol = col;
        sortDir = 1;
      }
      table.querySelectorAll('th[data-sort]').forEach(h => h.classList.remove('asc', 'desc'));
      th.classList.add(sortDir === 1 ? 'asc' : 'desc');
      const sorted = [...getRows()].sort((a, b) => f3CompareValues(a[col], b[col], sortDir));
      renderFn(sorted);
    });
  });
}

// Escapes a value for safe insertion into innerHTML.
// Use on all string fields from CSV when rendering to the DOM.
function f3Esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Lazily initializes a chart when its container scrolls near the viewport.
// Stores the latest renderFn so re-renders before scroll always use fresh data.
const _f3LazyPending = {};
function f3LazyChart(containerId, renderFn) {
  _f3LazyPending[containerId] = renderFn;
  const el = document.getElementById(containerId);
  if (!el || el.dataset.f3Lazy) return;
  el.dataset.f3Lazy = '1';
  const obs = new IntersectionObserver((entries, o) => {
    if (!entries[0].isIntersecting) return;
    o.disconnect();
    el.removeAttribute('data-f3-lazy');
    const fn = _f3LazyPending[containerId];
    if (fn) { delete _f3LazyPending[containerId]; el.innerHTML = ''; fn(); }
  }, { rootMargin: '300px 0px' });
  obs.observe(el);
}

// ── Info-dot (ⓘ) tooltips ──
// A focusable button carrying an explanation. One shared popover (appended to
// <body>, so scrolling tables can't clip it) shows on hover, keyboard focus or
// tap, and closes on Esc or an outside tap. Event delegation means
// re-rendered markup needs no re-init.
function f3InfoDot(tip) {
  return `<button type="button" class="info-dot" data-tip="${f3Esc(tip)}" aria-label="${f3Esc(tip)}">&#9432;</button>`;
}

// Table header text. Headers may wrap, but the last word, the ⓘ and the sort
// arrow (drawn on .th-tail) stay together so icons never strand on a line.
function f3ThLabel(label, tip) {
  const words = f3Esc(label).split(' ');
  const last = words.pop();
  const dot = tip ? `&nbsp;${f3InfoDot(tip)}` : '';
  return `${words.length ? words.join(' ') + ' ' : ''}<span class="th-tail">${last}${dot}</span>`;
}

// A PAX name linking to their PAX Detail page (escaped).
function f3PaxLink(name) {
  return `<a class="pax-link" href="pax-detail.html?pax=${encodeURIComponent(String(name || '').trim())}">${f3Esc(name)}</a>`;
}

// Stacked-card tables (.table--stack, under 800px): each cell shows its
// column's header as a label. Call after every body render (sorting re-renders).
function f3StackLabels(table) {
  if (!table) return;
  const labels = [...table.querySelectorAll('thead th')].map(th => th.textContent.replace('\u24D8', '').trim());
  table.querySelectorAll('tbody tr').forEach(tr =>
    [...tr.children].forEach((td, i) => { if (labels[i]) td.dataset.label = labels[i]; }));
}

function f3InitInfoDots() {
  const pop = document.createElement('div');
  pop.className = 'tip-pop';
  pop.setAttribute('role', 'tooltip');
  pop.hidden = true;
  document.body.appendChild(pop);
  let current = null;

  const dotOf = el => (el instanceof Element ? el.closest('.info-dot') : null);
  const hide = () => { current = null; pop.hidden = true; };
  const show = dot => {
    current = dot;
    pop.textContent = dot.dataset.tip;
    pop.hidden = false;
    const r = dot.getBoundingClientRect();
    const p = pop.getBoundingClientRect();
    const left = Math.min(Math.max(8, r.left + r.width / 2 - p.width / 2), innerWidth - p.width - 8);
    const top = r.top - p.height - 8 >= 8 ? r.top - p.height - 8 : r.bottom + 8;
    pop.style.left = `${left + scrollX}px`;
    pop.style.top = `${top + scrollY}px`;
  };

  document.addEventListener('mouseover', e => { const d = dotOf(e.target); if (d && d !== current) show(d); });
  document.addEventListener('mouseout', e => {
    const d = dotOf(e.target);
    if (d && dotOf(e.relatedTarget) !== d && document.activeElement !== d) hide();
  });
  document.addEventListener('focusin', e => { const d = dotOf(e.target); if (d) show(d); });
  document.addEventListener('focusout', e => { if (dotOf(e.target)) hide(); });
  // Capture phase: a dot inside a sortable <th> must not trigger the sort.
  document.addEventListener('click', e => {
    const d = dotOf(e.target);
    if (!d) { hide(); return; }
    e.stopPropagation();
    e.preventDefault();
    // Always open, never toggle: a tap fires hover + focus first, which have
    // already opened it, and a toggle would close it again.
    show(d);
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  // Page coordinates survive a page scroll; a scrolled table moves the dot, so
  // re-anchor rather than close (focus() scrolling a dot into view fires this).
  addEventListener('scroll', () => { if (current) show(current); }, { passive: true, capture: true });
}

if (typeof document !== 'undefined') f3InitInfoDots();

// Two distinct questions get asked about a Site value across the stats pages —
// keep them as two functions rather than one, since collapsing them changes
// real PAX's numbers (see f3IsRealAo below).

// "Should this post count toward attendance-based aggregates at all" — PC
// Regular windows and a PAX's Favorite AO. Only #downrange and Shield Lock
// are excluded; junk/administrative AO names still count here.
const F3_ATTENDANCE_EXCLUDED_SITES = ['#downrange', 'Shield Lock'];
function f3CountsTowardAttendance(site) {
  return !F3_ATTENDANCE_EXCLUDED_SITES.includes(String(site || '').trim());
}

// Special events / CSAUPs: real posts by real PAX, so they count toward
// attendance like any workout, but they aren't AOs. Hidden from AO charts and
// cards unless includeSpecialEvents is set (the AO page's toggle). Add the next
// one here, lowercased, under every spelling the sheet uses — or, for a
// recurring event whose Site carries a team/edition suffix, as a prefix.
const F3_SPECIAL_EVENT_SITES_LC = new Set([
  '#ohnocho',
  'the odyssey',
  'odyssey',
]);
// Whole-word prefixes: 'brr' matches "BRR - 6 Pack No Abs" (one Site per BRR
// team, 2025), 'pm2hr' matches "PM2HR (Pilot Mountain to Hanging Rock)".
const F3_SPECIAL_EVENT_PREFIXES_LC = ['brr', 'pm2hr'];
function f3IsSpecialEvent(site) {
  const s = String(site || '').trim().toLowerCase();
  return F3_SPECIAL_EVENT_SITES_LC.has(s)
    || F3_SPECIAL_EVENT_PREFIXES_LC.some(p => s === p || s.startsWith(p + ' '));
}

// "Is this a distinct, currently-tracked AO worth its own chart bar or card."
// Excludes #downrange/Shieldlock (spelled two ways across tabs; toggle with
// includeDownrange/includeShieldlock), special events (includeSpecialEvents)
// plus known junk/administrative names.
const F3_AO_DISPLAY_EXCLUSIONS_LC = new Set([
  'convergence',
  'raiders of the locked park',
  'who let the dogs out (possible new ao?) hunter street',
  'ruck the hall',
  'q-source q',
  'floppy ruck',
  'disturbing the peace (dtp)',
  '#ao-mon-ateam',
]);
function f3IsRealAo(site, opts = {}) {
  const { includeDownrange = false, includeShieldlock = false, includeSpecialEvents = false } = opts;
  const s = String(site || '').trim().toLowerCase();
  if (!s) return false;
  if (!includeDownrange && s === '#downrange') return false;
  if (!includeShieldlock && (s === 'shield lock' || s === 'shieldlock')) return false;
  if (!includeSpecialEvents && f3IsSpecialEvent(s)) return false;
  return !F3_AO_DISPLAY_EXCLUSIONS_LC.has(s);
}

// PC Regular: 26+ posts in the trailing 26 weeks, or 3+ in the trailing 3 weeks.
// The single implementation of this rule — pax.js and leaderboard.js both call
// it instead of each keeping their own copy of the thresholds and windows.
const F3_PC_REGULAR_WEEKS = 26;
const F3_PC_REGULAR_RECENT_WEEKS = 3;
const F3_PC_REGULAR_RECENT_MIN = 3;
const F3_MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;

// `now` is also the as-of date: posts after it are ignored, so passing a past
// month end gives the regulars as they stood then (the PC Regulars trend).
function f3PcRegularMap(rows, now) {
  const cutoff26w = new Date(now - F3_PC_REGULAR_WEEKS * F3_MS_PER_WEEK);
  const cutoff3w  = new Date(now - F3_PC_REGULAR_RECENT_WEEKS * F3_MS_PER_WEEK);

  const counts = {};
  rows.forEach(r => {
    const site = (r['Site'] || '').trim();
    if (!f3CountsTowardAttendance(site)) return;
    const d = f3ParseLocalDate(r['Date']);
    if (!d || d < cutoff26w || d > now) return;
    const name = r['Name'].trim();
    if (!counts[name]) counts[name] = { w26: 0, w3: 0 };
    counts[name].w26++;
    if (d >= cutoff3w) counts[name].w3++;
  });

  const map = {};
  Object.entries(counts).forEach(([name, c]) => {
    map[name] = c.w26 >= F3_PC_REGULAR_WEEKS || c.w3 >= F3_PC_REGULAR_RECENT_MIN;
  });
  return map;
}

// Men left off the PAX page's Potential Cotters list, for any reason (moved,
// injured, stepped away on purpose, asked not to be listed). Lowercase name ->
// short reason. Step-by-step: scripts/README-stats.md, "Potential Cotters".
const F3_COTTER_EXCLUDED_LC = {
  // 'example name': 'moved to Charlotte, 2026-09',
  'pet sounds': 'home region ≠ Peak City',
  'hook': 'home region ≠ Peak City',
};

function f3IsFng(r) {
  return r['Role'] === 'FNG';
}

// Takeovers: days when another region's men led our workouts. Their Q records
// are real posts (attendance, #112 and PAX totals keep them) but they are not
// Peak City leadership, so every Q-depth metric skips them via f3IsVisitingQ.
// Add a line per takeover; dates are inclusive.
// `keep` = Peak City men who Q'd during a takeover: their Qs still count
// (lowercase names; the export's who2q_config.json keeps the same men by user id).
const F3_VISITING_Q_WINDOWS = [
  { from: '2026-09-22', to: '2026-09-25', note: 'South Cary (SCary) takeover: their men Q\'d our workouts',
    keep: ['santa maria'] },
];
function f3IsVisitingQ(r) {
  const d = r['Date'] || '';
  const name = String(r['Name'] || '').trim().toLowerCase();
  return r['Role'] === 'Q' &&
    F3_VISITING_Q_WINDOWS.some(w => d >= w.from && d <= w.to && !(w.keep || []).includes(name));
}

// Q load per AO over the last `days`: Q-led records, unique Qs, and the share
// led by the two busiest Qs. A high share is a succession risk, not a verdict:
// if those two men step back, the AO has no one else in rotation.
// Q records at #downrange / Shield Lock don't count (they aren't Peak City Qs).
const F3_Q_LOAD_ALERT = 0.5;   // top-2 share at or above this is flagged
const F3_Q_LOAD_WATCH = 0.4;
const F3_Q_LOAD_MIN = 6;       // fewer Q-led workouts than this is too few to judge
function f3QLoadByAo(rows, now, days = 90) {
  const cutoff = new Date(now - days * 864e5);
  const bySite = {};
  rows.forEach(r => {
    if (r['Role'] !== 'Q' || f3IsVisitingQ(r)) return;
    const site = (r['Site'] || '').trim();
    if (!f3CountsTowardAttendance(site)) return;
    const d = f3ParseLocalDate(r['Date']);
    if (!d || d < cutoff || d > now) return;
    const m = bySite[site] = bySite[site] || {};
    const n = r['Name'].trim();
    m[n] = (m[n] || 0) + 1;
  });
  const out = {};
  Object.entries(bySite).forEach(([site, m]) => {
    const counts = Object.values(m).sort((a, b) => b - a);
    const qLed = counts.reduce((a, b) => a + b, 0);
    const top2 = (counts[0] || 0) + (counts[1] || 0);
    out[site] = { qLed, uniqueQs: counts.length, top2Share: qLed ? top2 / qLed : 0 };
  });
  return out;
}

// Tone for a top-2 share: 'alert' / 'watch', or 'none' when there are too few
// Q-led workouts to judge. Healthy spread stays uncolored rather than green —
// most AOs are fine, and a wall of green would bury the one that isn't.
function f3QLoadTone(load) {
  if (!load || load.qLed < F3_Q_LOAD_MIN) return 'none';
  if (load.top2Share >= F3_Q_LOAD_ALERT) return 'alert';
  if (load.top2Share >= F3_Q_LOAD_WATCH) return 'watch';
  return 'none';
}

// Site names that changed identity in the real world — historical raw rows
// still carry the old name, so every page needs to read them as the new one.
// Western Wake Crisis Ministry (WWCM) merged into NeighborUp in Aug 2026;
// rows before that date still say "WWCM" in the sheet. "Neighbor Up" (with a
// space) is a hand-typed variant that otherwise shows as a second AO.
const F3_SITE_ALIASES_LC = { 'wwcm': 'NeighborUp', 'neighbor up': 'NeighborUp' };
function f3CanonicalSite(site) {
  const s = String(site || '').trim();
  return F3_SITE_ALIASES_LC[s.toLowerCase()] || s;
}

// ── Raw attendance tab: the one loader every stats page uses ──
// Columns the pages read. A published tab missing any of them is the wrong
// shape (a renamed column, an HTML error page served as 200), and should read
// as an error, not as "no posts yet".
const F3_RAW_COLUMNS = ['Date', 'Name', 'Site', 'Role'];

// The FNG tag is the Q's guess (a placeholder name, a regular re-tagged): it
// counts only on a man's earliest record, all years and sites. Later FNG rows
// read as P. A same-day FNG row stays FNG.
function f3DeriveFng(rows) {
  const key = r => String(r['Name'] || '').trim().toLowerCase();
  const first = {};
  rows.forEach(r => {
    const n = key(r);
    if (n && (!first[n] || r['Date'] < first[n])) first[n] = r['Date'];
  });
  return rows.map(r => (r['Role'] === 'FNG' && r['Date'] > first[key(r)] ? { ...r, Role: 'P' } : r));
}

// Checks the header, rewrites migrated site names, drops rows with no PAX
// name, derives FNG (all years) and then applies `year` (e.g. '2026'), which
// keeps only that year's rows.
function f3CleanRawRows(header, rows, { year } = {}) {
  const missing = F3_RAW_COLUMNS.filter(c => !header.includes(c));
  if (missing.length) throw new Error(`Sheet is missing column(s): ${missing.join(', ')}`);
  return f3DeriveFng(rows
    .map(r => ({ ...r, Site: f3CanonicalSite(r['Site']) }))
    .filter(r => r['Name'] && r['Name'].trim()))
    .filter(r => !year || r['Date'].startsWith(year + '-'));
}

// One calendar year's rows, for the #112 leaderboard's seasons. Page totals use
// f3Last12Rows instead, so they don't go empty on January 1.
function f3YearRows(rows, year) {
  return rows.filter(r => r['Date'].startsWith(year + '-'));
}

// ── Region FNG count ──
// The FNG rows every page's headline counts: a first post at any Peak City
// workout, convergences and special events included. #downrange and Shield Lock
// firsts are another region's new men. Lists by AO can add up to less, because
// a convergence isn't an AO.
function f3RegionFngs(rows) {
  return rows.filter(r => f3IsFng(r) && f3CountsTowardAttendance(r['Site']));
}

// ── Last 12 months ──
// The window for every total on the landing, AO, PAX, FNG and PAX detail pages:
// this calendar month and the 11 before it. Whole months, so totals add up to
// the month-by-month charts and no chart opens on a part month.
// ['2026-02', …, '2027-01'] for any date in January 2027.
function f3Last12Months(now) {
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
}

// First day of the window, as YYYY-MM-DD.
const f3Last12Start = now => `${f3Last12Months(now)[0]}-01`;

function f3Last12Rows(rows, now) {
  const start = f3Last12Start(now);
  return rows.filter(r => /^[0-9]{4}-/.test(r['Date']) && r['Date'] >= start);
}

// 'Jan' for '2027-01'.
function f3MonthAbbr(ym) {
  return new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1).toLocaleDateString('en-US', { month: 'short' });
}

// Page heading: every .f3-window element gets the window's start date.
function f3SetWindowLabel(now) {
  const since = f3ParseLocalDate(f3Last12Start(now))
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  document.querySelectorAll('.f3-window').forEach(el => { el.textContent = `Last 12 months · since ${since}`; });
}

// The Raw tab as published CSV. No page loads CSV any more; kept for tests and
// for Slack_Data_Collector's leaderboard112.py parity check (tests/parity).
function f3RawRowsFromCsv(text, opts) {
  const header = f3ParseCSVLine((text || '').split('\n')[0] || '').map(h => h.trim());
  return f3CleanRawRows(header, f3ParseCSV(text || '', 0), opts);
}

// The Raw tab as data/raw.json: the rows f3ParseCSV builds from the CSV,
// snapshotted daily by Slack_Data_Collector's stats-json workflow (#69).
function f3RawRowsFromJson(rows, opts) {
  if (!Array.isArray(rows)) throw new Error('raw.json is not a list of rows');
  return f3CleanRawRows(Object.keys(rows[0] || {}), rows, opts);
}

// A snapshot timestamp (ISO with offset) as Eastern date and time, e.g.
// "Oct 29, 2026, 8:55 AM EDT". Pinned to America/New_York so every visitor sees
// the region's clock, whatever their own time zone. '' for a missing/bad value.
function f3FormatRefreshed(iso) {
  const d = new Date(iso);
  if (!iso || isNaN(d)) return '';
  return d.toLocaleString('en-US', {
    timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  });
}

// Footer freshness: every element with class f3-as-of gets the snapshot time.
function f3SetAsOf(text) {
  document.querySelectorAll('.f3-as-of').forEach(el => { el.textContent = text; });
}

// The same-origin snapshot only. A missing or malformed raw.json throws, so the
// page shows its error state: there is no live-sheet fallback, because the
// sheet holds only the current year (#77) and would silently drop history.
async function f3LoadRawRows(opts) {
  f3SetWindowLabel(new Date());
  const res = await fetch('data/raw.json');
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching raw.json`);
  const rows = f3RawRowsFromJson(await res.json(), opts);
  fetch('data/meta.json')
    .then(r => (r.ok ? r.json() : Promise.reject()))
    .then(m => {
      const when = f3FormatRefreshed(m.generated_at);
      f3SetAsOf(when ? `Last refreshed ${when}` : 'Refresh time unavailable');
    })
    .catch(() => f3SetAsOf('Refresh time unavailable'));
  return rows;
}

// Export for Node.js tests
if (typeof module !== 'undefined') {
  module.exports = {
    f3ParseCSVLine, f3ParseCSV, f3ParseLocalDate, f3FilterByDateRange, f3Esc, f3FormatRefreshed,
    f3YearRows, f3RegionFngs, f3Last12Months, f3Last12Start, f3Last12Rows, f3MonthAbbr, f3CountsTowardAttendance, f3IsRealAo, f3IsSpecialEvent, f3PcRegularMap, f3CanonicalSite,
    f3Merge, f3ApexOptions, f3MaxIndex, f3RawRowsFromCsv, f3RawRowsFromJson, f3QLoadByAo, f3QLoadTone, f3IsVisitingQ, f3IsFng, f3DeriveFng, f3PaxLink, f3CompareValues, F3_COTTER_EXCLUDED_LC,
  };
}
