// Year in Review page logic: one finished year, from the same rows and rules as
// the other stats pages. The year is <main data-year>. Needs leaderboard.js
// loaded first, for the #112 rules.

const YR_TOP = 10;
const YR_BIG_DAYS = 5;
const YR_REGULAR_POSTS = 10;   // FNG -> Regular, as on the FNG page

// Mornings that need their own words, in place of the biggest AO's name.
const YR_DAY_NOTES = {
  '2026-01-08': 'Convergence ruck for our brother Floppy Crust',
};

// [[name, count], ...], highest first, ties by name.
function yrRank(counts) {
  return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

// The top `n`, plus anyone tied with the last man in.
function yrTop(ranked, n) {
  return ranked.length <= n ? ranked : ranked.filter(([, v]) => v >= ranked[n - 1][1]);
}

function yrCountBy(rows, key) {
  const out = {};
  rows.forEach(r => { const k = key(r); out[k] = (out[k] || 0) + 1; });
  return out;
}

// Mornings by how many different men were out at Peak City workouts. Counting
// men, not rows: a convergence can be logged under two AOs.
function yrBigDays(rows) {
  const days = {};
  rows.forEach(r => {
    const day = days[r['Date']] = days[r['Date']] || { men: new Set(), sites: {} };
    const site = r['Site'].trim();
    day.men.add(r['Name'].trim());
    (day.sites[site] = day.sites[site] || new Set()).add(r['Name'].trim());
  });
  return Object.entries(days).map(([date, d]) => {
    const sites = yrRank(Object.fromEntries(Object.entries(d.sites).map(([s, men]) => [s, men.size])));
    return { date, men: d.men.size, biggest: sites.filter(s => s[1] === sites[0][1]).map(s => s[0]), sites: sites.length };
  }).sort((a, b) => b.men - a.men || a.date.localeCompare(b.date));
}

function yrDayLabel(b) {
  return YR_DAY_NOTES[b.date] || (b.sites > 1 ? 'Biggest: ' : '') + b.biggest.join(' + ');
}

// Pure: every year's rows -> everything the page shows for `year`.
function yrBuild(everyRow, year) {
  const name = r => r['Name'].trim();
  const rows = f3YearRows(everyRow, year);
  const home = rows.filter(r => f3CountsTowardAttendance(r['Site']));
  const realAo = home.filter(r => f3IsRealAo(r['Site']));
  const qs = home.filter(r => r['Role'] === 'Q' && !f3IsVisitingQ(r));
  const qCounts = yrCountBy(qs, name);
  const homeCounts = yrCountBy(home, name);

  const aosByMan = {};
  realAo.forEach(r => { (aosByMan[name(r)] = aosByMan[name(r)] || new Set()).add(r['Site'].trim()); });

  const fngs = [...new Set(f3RegionFngs(rows).map(name))];
  const crew = lbBuildRows(everyRow, new Date(year, 11, 31, 23, 59, 59));
  const done = crew.filter(r => lbMonthsDone(r) > 0);

  return {
    posts: rows.length,
    pax: new Set(rows.map(name)).size,
    qMen: Object.keys(qCounts).length,
    fngs: fngs.length,
    aos: new Set(realAo.map(r => r['Site'].trim())).size,
    byMonth: Array.from({ length: 12 }, (_, m) =>
      rows.filter(r => Number(r['Date'].slice(5, 7)) === m + 1).length),
    topPosts: yrTop(yrRank(yrCountBy(rows, name)), YR_TOP),
    topQs: yrTop(yrRank(qCounts), YR_TOP),
    topAos: yrTop(yrRank(yrCountBy(realAo, r => r['Site'].trim())), YR_TOP),
    explorers: yrTop(yrRank(Object.fromEntries(Object.entries(aosByMan).map(([n, s]) => [n, s.size]))), YR_BIG_DAYS),
    bigDays: yrBigDays(home).slice(0, YR_BIG_DAYS),
    rookies: yrRank(Object.fromEntries(fngs.map(n => [n, homeCounts[n]])))
      .filter(([, v]) => v >= YR_REGULAR_POSTS).map(([n, posts]) => ({ name: n, posts, qs: qCounts[n] || 0 })),
    perfect: crew.filter(r => lbMonthsDone(r) === 12).map(r => r['PAX']),
    monthsDone: done.reduce((s, r) => s + lbMonthsDone(r), 0),
    monthsDoneMen: done.length,
  };
}

async function yrInit() {
  const year = Number(document.querySelector('main').dataset.year);
  const IDS = ['yr-perfect', 'yr-months', 'yr-posts', 'yr-qs', 'yr-days', 'yr-aos', 'yr-explorers', 'yr-rookies'];
  let d;
  try {
    d = yrBuild(await f3LoadRawRows(), year);
  } catch (e) {
    IDS.forEach(id => f3ShowError(id));
    return;
  }
  const set = (id, v) => { document.getElementById(id).textContent = v.toLocaleString(); };
  const html = (id, v) => { document.getElementById(id).innerHTML = v; };

  set('stat-posts', d.posts);
  set('stat-pax', d.pax);
  set('stat-qs', d.qMen);
  set('stat-fngs', d.fngs);
  set('stat-aos', d.aos);

  html('yr-perfect', `<ul class="yr-roll">${d.perfect.map(n => `<li>${f3PaxLink(n)}</li>`).join('')}</ul>`);
  set('yr-perfect-count', `${d.perfect.length} men`);
  set('yr-crew', `All told, ${d.monthsDoneMen} men completed ${d.monthsDone} months of #112 in ${year}.`);

  const bars = (id, list, label) => html(id, list.map(([n, v], i) => `
    <div class="bar-row bar-row--ranked${v === list[0][1] ? ' is-top' : ''}">
      <span class="bar-rank">${list.findIndex(x => x[1] === v) + 1}</span>
      <span class="bar-name">${label(n)}</span>
      <span class="bar-track"><span class="bar-fill" style="width:${v / list[0][1] * 100}%"></span></span>
      <span class="bar-val">${v.toLocaleString()}</span>
    </div>`).join(''));
  bars('yr-posts', d.topPosts, f3PaxLink);
  bars('yr-qs', d.topQs, f3PaxLink);
  bars('yr-aos', d.topAos, f3Esc);
  bars('yr-explorers', d.explorers, f3PaxLink);

  const peak = Math.max(...d.byMonth);
  // 85%: leaves room for the number above the tallest bar, so none is squashed.
  html('yr-months', `<div class="cols">${d.byMonth.map((v, m) => `
    <div class="col${v === peak ? ' is-top' : ''}">
      <div class="col-plot"><span class="col-val">${v.toLocaleString()}</span><span class="col-bar" style="height:${v / peak * 85}%"></span></div>
      <span class="label">${f3MonthAbbr(`${year}-${String(m + 1).padStart(2, '0')}`)}</span>
    </div>`).join('')}</div>`);

  const day = iso => f3ParseLocalDate(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  html('yr-days', d.bigDays.map(b => `
    <div class="row row--stacked">
      <span class="row-name">${day(b.date)}</span>
      <span class="label">${f3Esc(yrDayLabel(b))}</span>
      <span class="row-val" aria-label="${b.men} men">${b.men}</span>
    </div>`).join(''));

  set('yr-rookies-count', `${d.rookies.length} of ${d.fngs} FNGs`);
  html('yr-rookies', d.rookies.map(r => `
    <div class="row">
      <span class="row-name">${f3PaxLink(r.name)}</span>
      <span class="label">${r.qs ? `Led ${r.qs}` : ''}</span>
      <span class="row-val" aria-label="${r.posts} posts">${r.posts}</span>
    </div>`).join(''));
}

if (typeof document !== 'undefined') yrInit();

// Export for Node.js tests
if (typeof module !== 'undefined') {
  module.exports = { yrBuild, yrBigDays, yrDayLabel, yrTop, yrRank };
}
