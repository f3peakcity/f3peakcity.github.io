// #112 Leaderboard page logic
// Source: Raw tab — computed in JS from attendance records
//   Columns used: Date (YYYY-MM-DD), Name (PAX), Site, Role ("Q" or "P")

const LB_MONTH_NAMES = ['JAN','FEB','MAR','APR','MAY','JUNE','JULY','AUG','SEP','OCT','NOV','DEC'];
// A year's twelve month labels ('JAN 2027' … 'DEC 2027').
const lbMonths = year => LB_MONTH_NAMES.map(m => `${m} ${year}`);
const lbShortMonth = label => label.split(' ')[0];
const POST_GOAL = 12;
// The first season the page offers. 2025 attendance is too thin before August to score.
const LB_FIRST_SEASON = 2026;

// AOs that may be counted as an extra post on top of a Saturday workout.
// Peak City allows double-downs on Saturdays only, and only when the second
// post is one of these. Two regular AOs on one morning remain a single post.
// Dads workouts are logged as Peak City Dads; F3 Dads has no Site rows yet and
// is listed in case a backblast uses that name. WWCM (Western Wake Crisis Ministry)
// merged into NeighborUp in Aug 2026 — historical "WWCM" rows are rewritten to
// "NeighborUp" by f3CanonicalSite before this list is ever checked, so WWCM
// itself no longer needs an entry here.
const LB_SECOND_POST_SITES = ['NeighborUp', 'F3 Dads', 'Peak City Dads'];
const LB_SECOND_POST_SITES_LC = new Set(LB_SECOND_POST_SITES.map(s => s.toLowerCase()));
const LB_SATURDAY = 6;

// The rule above is forward-looking: it applies from this month (YYYY-MM) on.
// Earlier months keep the original one-post-per-record count so that nobody
// loses a #112 month they had already finished under the old counting.
const LB_DAY_CREDIT_FROM = '2026-08';

// The month label a raw Date belongs to ('AUG 2026'), or null when it isn't a
// YYYY-MM-DD date. Any year: callers pick the year by the rows they pass in.
function lbMonthLabel(dateStr) {
  if (!/^[0-9]{4}-/.test(dateStr || '')) return null;
  const name = LB_MONTH_NAMES[parseInt(dateStr.slice(5, 7)) - 1];
  return name ? `${name} ${dateStr.slice(0, 4)}` : null;
}

// Posts earned by one PAX on one calendar day, given that day's Site values.
// A calendar day is worth one post however many records it carries, which
// collapses both double-imported rows and two posts at the same AO. Saturdays
// additionally earn one post per distinct qualifying AO (LB_SECOND_POST_SITES).
function lbDayPostCredit(dateStr, sites) {
  if (!sites || sites.length === 0) return 0;
  const secondary = new Set();
  let primary = 0;
  sites.forEach(s => {
    const key = String(s ?? '').trim().toLowerCase();
    if (LB_SECOND_POST_SITES_LC.has(key)) secondary.add(key);
    else primary++;
  });
  // f3ParseLocalDate reads YYYY-MM-DD as local midnight. new Date(str) would
  // read it as UTC and land on Friday west of GMT, silently disabling every
  // Saturday double-down.
  const d = f3ParseLocalDate(dateStr);
  if (!d || d.getDay() !== LB_SATURDAY) return 1;
  return (primary > 0 ? 1 : 0) + secondary.size;
}

// Aggregates raw attendance rows into per-PAX, per-month post and Q counts.
// Rows are grouped by PAX and calendar day before anything is summed, so the
// day-level rules above decide what a day is worth. Qs stay a per-record tally:
// #112 only asks whether a PAX led at least one workout during the month.
function lbMonthlyPostCredit(rows) {
  const agg = {};
  const byPaxDay = {};
  rows.forEach(r => {
    const name = (r['Name'] || '').trim();
    if (!name) return;
    const date = (r['Date'] || '').trim();
    const month = lbMonthLabel(date);
    if (!month) return;
    if (!agg[name]) agg[name] = { posts: {}, qs: {} };
    if (!byPaxDay[name]) byPaxDay[name] = {};
    if (!byPaxDay[name][date]) byPaxDay[name][date] = { month, sites: [] };
    byPaxDay[name][date].sites.push(r['Site']);
    if ((r['Role'] || '').trim() === 'Q')
      agg[name].qs[month] = (agg[name].qs[month] || 0) + 1;
  });
  Object.entries(byPaxDay).forEach(([name, days]) => {
    Object.entries(days).forEach(([date, day]) => {
      const credit = date.slice(0, 7) >= LB_DAY_CREDIT_FROM
        ? lbDayPostCredit(date, day.sites)
        : day.sites.length;
      agg[name].posts[day.month] = (agg[name].posts[day.month] || 0) + credit;
    });
  });
  return agg;
}

// This year's months through now's, and the ones streaks are counted over: the
// previous month stands until the 14th, so a new month doesn't open with
// everyone at zero. Streaks start fresh in January, so January has no previous
// month to stand on.
function lbActiveMonths(now) {
  const active = lbMonths(now.getFullYear()).slice(0, now.getMonth() + 1);
  return { active, streak: now.getDate() < 14 && active.length > 1 ? active.slice(0, -1) : active };
}

// Pure: every year's rows -> one leaderboard row per PAX who posted in now's
// year. Only that year is scored; PC Regular status reads every year, because
// its 26-week window reaches back past January.
function lbBuildRows(everyRow, now) {
  const year = now.getFullYear();
  const pcRegMap = f3PcRegularMap(everyRow, now);
  const { streak: streakMonths } = lbActiveMonths(now);
  return Object.entries(lbMonthlyPostCredit(f3YearRows(everyRow, year))).map(([name, agg]) => {
    const row = { 'PAX': name, 'PC Reg.': pcRegMap[name] ? 'TRUE' : 'FALSE' };
    lbMonths(year).forEach(m => { row[m] = agg.posts[m] ? String(agg.posts[m]) : ''; });
    row['_qs'] = agg.qs;

    const completedMonths = streakMonths.map(m =>
      (parseInt(row[m]) || 0) >= POST_GOAL && (agg.qs[m] || 0) >= 1
    );
    let streak = 0;
    for (let i = completedMonths.length - 1; i >= 0; i--) {
      if (completedMonths[i]) streak++;
      else break;
    }
    row['Streakers'] = `${streak}/${completedMonths.filter(Boolean).length}`;
    return row;
  }).sort((a, b) => a['PAX'].localeCompare(b['PAX']));
}

// Seasons to offer, newest first, and the one to open on: this year's, or last
// year's final standings until someone has posted this year.
function lbSeasons(everyRow, now) {
  const year = now.getFullYear();
  const seasons = [];
  for (let y = year; y >= LB_FIRST_SEASON; y--) seasons.push(y);
  const open = f3YearRows(everyRow, year).length || seasons.length < 2 ? year : year - 1;
  return { seasons, open };
}

// The moment a season is scored at: now, or the last second of a finished year.
function lbSeasonAsOf(year, now) {
  return year < now.getFullYear() ? new Date(year, 11, 31, 23, 59, 59) : now;
}

// Months a PAX completed in a season, from his 'Streakers' value ('2/7').
const lbMonthsDone = row => parseInt(String(row['Streakers'] || '0/0').split('/')[1]) || 0;

async function lbInit() {
  const now = new Date();
  // Set by openSeason().
  let year, isFinal, MONTHS, activeMonths, streakMonths, currentMonth;
  let everyRow = [];
  let allRows = [];
  let filteredRows = [];
  let showRegularsOnly = true;
  let barChart = null;
  let barOptions = null;

  try {
    everyRow = await f3LoadRawRows();
  } catch (e) {
    ['leaderboard-heatmap', 'chart-monthly-completions', 'leaderboard-table'].forEach(id => f3ShowError(id));
    return;
  }

  const { seasons, open } = lbSeasons(everyRow, now);
  const seasonGroup = document.getElementById('lb-seasons');
  seasonGroup.innerHTML = seasons.map(y =>
    `<button type="button" data-season="${y}" aria-pressed="${y === open}">${y}</button>`).join('');
  seasonGroup.hidden = seasons.length < 2;
  seasonGroup.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn || Number(btn.dataset.season) === year) return;
    f3SetPressed(btn);
    openSeason(Number(btn.dataset.season));
  });
  openSeason(open);

  function scopeRows() {
    filteredRows = showRegularsOnly
      ? allRows.filter(r => (r['PC Reg.'] || '').trim().toUpperCase() === 'TRUE')
      : [...allRows];
    // A finished season reads as standings: most months completed first.
    if (isFinal) filteredRows.sort((a, b) => lbMonthsDone(b) - lbMonthsDone(a) || a['PAX'].localeCompare(b['PAX']));
  }

  function openSeason(y) {
    year = y;
    isFinal = y < now.getFullYear();
    const asOf = lbSeasonAsOf(y, now);
    MONTHS = lbMonths(y);
    ({ active: activeMonths, streak: streakMonths } = lbActiveMonths(asOf));
    currentMonth = activeMonths[activeMonths.length - 1];
    allRows = lbBuildRows(everyRow, asOf);
    scopeRows();

    document.getElementById('lb-season').textContent = isFinal ? `${y} season · final` : `${y} season`;
    document.getElementById('lb-crew-year').textContent = isFinal ? `In the crew in ${y}` : 'In the crew this year';
    document.getElementById('lb-grid-title').textContent = isFinal ? 'Final standings' : 'Year at a glance';
    // Progress cards are about the month under way, so a finished season has none.
    document.getElementById('lb-crew-section').hidden = isFinal;
    document.getElementById('stat-month-bar').parentElement.style.display = isFinal ? 'none' : '';
    setTip('lb-crew-tip', isFinal
      ? `PAX in the current view with at least one post in ${y}. PC Regulars are as of Dec 31, ${y}.`
      : 'PAX in the current view (PC Regulars or All Crew) with at least one post this year');
    setTip('lb-month-tip', isFinal
      ? `Months of #112 completed in ${y} by everyone in this view: 12+ posts and at least one Peak City Q in the month`
      : 'Crew who have completed #112 this month: 12+ posts and at least one Peak City Q');
    setTip('lb-streak-tip', isFinal
      ? `Crew who completed December ${y}, finishing the year on a run of one month or more`
      : 'Crew on an active run of consecutive months completing #112 (12 posts + 1 Q). Early in a new month this counts through the prior month.');
    renderAll();
  }

  function setTip(id, tip) {
    const el = document.getElementById(id);
    el.dataset.tip = tip;
    el.setAttribute('aria-label', tip);
  }

  ['btn-pc-reg', 'btn-all-crew'].forEach(id => {
    const btn = document.getElementById(id);
    btn.addEventListener('click', () => {
      const regulars = id === 'btn-pc-reg';
      if (regulars === showRegularsOnly) return;
      showRegularsOnly = regulars;
      scopeRows();
      f3SetPressed(btn);
      renderAll();
    });
  });

  function computeFilteredTotals(rows) {
    const totals = {};
    MONTHS.forEach(m => {
      totals[m] = rows.filter(r =>
        (parseInt(r[m]) || 0) >= POST_GOAL && (r['_qs']?.[m] || 0) >= 1
      ).length;
    });
    return totals;
  }

  function renderAll() {
    if (!allRows.length) {
      ['stat-total-crew', 'stat-current-month', 'stat-streakers'].forEach(id => { document.getElementById(id).textContent = '0'; });
      document.getElementById('stat-current-month-name').textContent = '';
      document.getElementById('stat-month-bar').style.width = '0%';
      document.getElementById('stat-month-label').textContent = 'Month completions';
      document.getElementById('stat-streakers-label').textContent = 'Active streakers';
      if (barChart) { barChart.destroy(); barChart = null; }
      barOptions = null;
      ['leaderboard-heatmap', 'chart-monthly-completions', 'leaderboard-table']
        .forEach(id => f3ShowEmpty(id, `No ${year} posts logged yet`));
      return;
    }
    const filteredTotals = computeFilteredTotals(filteredRows);
    const allTotals      = computeFilteredTotals(allRows);
    renderStatCards(filteredTotals);
    renderBarChart(allTotals);
    renderHabitCards();
    renderYearGrid();
  }

  function renderStatCards(monthlyTotals) {
    document.getElementById('stat-total-crew').textContent = filteredRows.length;

    if (isFinal) {
      const done = filteredRows.reduce((s, r) => s + lbMonthsDone(r), 0);
      const onStreak = filteredRows.filter(r => parseInt(r['Streakers']) > 0).length;
      document.getElementById('stat-current-month').textContent = done;
      document.getElementById('stat-current-month-name').textContent = '';
      document.getElementById('stat-month-label').textContent = 'Months completed';
      document.getElementById('stat-streakers').textContent = onStreak;
      document.getElementById('stat-streakers-label').textContent = 'Finished on a streak';
      return;
    }

    const currentCount = monthlyTotals[currentMonth] || 0;
    document.getElementById('stat-current-month').textContent = currentCount;
    document.getElementById('stat-current-month-name').textContent =
      `${lbShortMonth(currentMonth)}, so far`;

    const pct = filteredRows.length > 0 ? Math.round((currentCount / filteredRows.length) * 100) : 0;
    const barEl = document.getElementById('stat-month-bar');
    const lblEl = document.getElementById('stat-month-label');
    if (barEl) barEl.style.width = pct + '%';
    if (lblEl) lblEl.textContent = `Month completions · ${currentCount} of ${filteredRows.length}`;

    const streakers = filteredRows.filter(r => {
      const s = (r['Streakers'] || '0/0').toString();
      return parseInt(s.split('/')[0]) > 0;
    }).length;
    document.getElementById('stat-streakers').textContent = streakers;

    const streakersLabel = document.getElementById('stat-streakers-label');
    if (streakersLabel) {
      if (streakMonths.length < activeMonths.length && streakMonths.length > 0) {
        const prevMonthShort = lbShortMonth(streakMonths[streakMonths.length - 1]);
        streakersLabel.textContent = `Active streakers · thru ${prevMonthShort}`;
      } else {
        streakersLabel.textContent = 'Active streakers';
      }
    }
  }

  // All 12 months: the current one is the green column (the best month in
  // a finished season), future months stay empty.
  function renderBarChart(monthlyTotals) {
    const data = MONTHS.map(m => (activeMonths.includes(m) ? monthlyTotals[m] || 0 : null));
    barOptions = f3ColumnOptions(MONTHS.map(m => lbShortMonth(m).slice(0, 3)), 'Completions', data,
      { highlight: isFinal ? undefined : MONTHS.indexOf(currentMonth), fmt: v => (v === null ? '' : v) });
    if (barChart) {
      barChart.updateOptions(barOptions);
    } else {
      // The season may change before the chart scrolls into view: draw the latest.
      f3LazyChart('chart-monthly-completions', () => {
        if (!barOptions) { f3ShowEmpty('chart-monthly-completions', `No ${year} posts logged yet`); return; }
        barChart = new ApexCharts(document.getElementById('chart-monthly-completions'), barOptions);
        barChart.render();
      });
    }
  }

  function renderHabitCards() {
    const container = document.getElementById('leaderboard-heatmap');

    const rank = r => {
      if ((parseInt(r[currentMonth]) || 0) >= POST_GOAL && (r['_qs']?.[currentMonth] || 0) >= 1) return 0;
      if ((parseInt(r[currentMonth]) || 0) >= POST_GOAL) return 1;
      return 2;
    };
    const sorted = [...filteredRows].sort((a, b) =>
      rank(a) - rank(b) ||
      (parseInt(b[currentMonth]) || 0) - (parseInt(a[currentMonth]) || 0) ||
      a['PAX'].localeCompare(b['PAX'])
    );

    const cards = sorted.map(r => {
      const currentPosts = parseInt(r[currentMonth]) || 0;
      const pct = Math.min(100, Math.round((currentPosts / POST_GOAL) * 100));

      const dots = MONTHS.map(m => {
        const raw = (r[m] || '').trim();
        const val = parseInt(raw) || 0;
        const hasData = raw !== '';
        const isCurrent = m === currentMonth;
        const qDone = (r['_qs']?.[m] || 0) >= 1;
        let cls = 'lb-dot';
        if (hasData && val >= POST_GOAL && qDone) cls += ' filled';
        else if (hasData && val >= POST_GOAL)     cls += ' filled-nq';
        else if (hasData && val > 0)              cls += ' partial';
        if (isCurrent) cls += ' is-current';
        const qCount = r['_qs']?.[m] || 0;
        const label = hasData
          ? `${lbShortMonth(m)}: ${val} post${val !== 1 ? 's' : ''} · ${qCount} Q${qCount !== 1 ? 's' : ''}`
          : `${lbShortMonth(m)}: —`;
        return `<span class="${cls}" title="${label}"></span>`;
      }).join('');

      const streakStr = (r['Streakers'] || '0/0').toString();
      const streakCurrent = parseInt(streakStr.split('/')[0]) || 0;
      const streakBadge = streakCurrent >= 2
        ? `<div class="lb-streak-badge">
            <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2L3 14h8l-1 8 10-12h-8z"/></svg>
            ${streakCurrent}-mo streak
          </div>`
        : '';

      const qDoneCurrent = (r['_qs']?.[currentMonth] || 0) >= 1;
      let statusCls, statusText;
      if (currentPosts >= POST_GOAL && qDoneCurrent)
        { statusCls = 'lb-status-done';   statusText = 'Complete'; }
      else if (currentPosts >= POST_GOAL)
        { statusCls = 'lb-status-needsq'; statusText = 'Needs Q'; }
      else if (currentPosts >= 7)
        { statusCls = 'lb-status-track';  statusText = 'On Track'; }
      else if (currentPosts > 0)
        { statusCls = 'lb-status-behind'; statusText = `Need ${POST_GOAL - currentPosts}`; }
      else
        { statusCls = 'lb-status-ghost';  statusText = 'Not Started'; }

      const countCls = (currentPosts >= POST_GOAL && qDoneCurrent) ? ' lb-complete' : currentPosts < 4 ? ' lb-behind' : '';

      return `<div class="lb-pax-card">
        <div class="lb-pax-name">${f3PaxLink(r['PAX'])}</div>
        <div class="lb-dot-row">${dots}</div>
        <div class="lb-mini-bar-track">
          <div class="lb-mini-bar-fill" style="width:${pct}%"></div>
        </div>
        <div class="lb-progress-line">
          <span>${f3Esc(lbShortMonth(currentMonth))} &mdash; <span class="lb-progress-count${countCls}">${currentPosts}/${POST_GOAL}</span></span>
          <span class="lb-status-tag ${statusCls}">${statusText}</span>
        </div>
        ${streakBadge}
      </div>`;
    }).join('');

    container.innerHTML = `<div class="lb-pax-grid">${cards}</div>`;
  }

  // The handoff's four-level key. A Q in a month that fell short of 12 posts
  // keeps its old marker as `.has-q`, so the grid loses nothing it used to show.
  function renderYearGrid() {
    const container = document.getElementById('leaderboard-table');
    if (!container) return;

    function cellClass(raw, qCount) {
      const n = parseInt(raw) || 0;
      const hasQ = (qCount || 0) >= 1;
      if (n === 0)       return 'cell';
      if (n < 6)         return hasQ ? 'cell cell--low has-q' : 'cell cell--low';
      if (n < POST_GOAL) return hasQ ? 'cell cell--mid has-q' : 'cell cell--mid';
      return hasQ ? 'cell cell--done' : 'cell cell--noq';
    }

    const header = `<div class="heat-row heat-head">
      <span class="label">PAX</span>
      ${MONTHS.map(m => `<span class="label">${f3Esc(lbShortMonth(m).slice(0, 3))}</span>`).join('')}
      <span class="label">Streak ${f3InfoDot('Current streak / total months completed')}</span>
    </div>`;

    const rows = filteredRows.map(r => {
      const cells = MONTHS.map(m => {
        if (!activeMonths.includes(m)) return '<span class="cell cell--future"></span>';
        const val = (r[m] || '').trim();
        const qCount = r['_qs']?.[m] || 0;
        const tip = `${lbShortMonth(m)}: ${val || 0} posts · ${qCount} Q${qCount === 1 ? '' : 's'}`;
        return `<span class="${cellClass(val, qCount)}" title="${tip}">${f3Esc(val)}</span>`;
      }).join('');
      return `<div class="heat-row">
        <span class="bar-name">${f3PaxLink(r['PAX'])}</span>
        ${cells}
        <span class="heat-streak">${f3Esc(r['Streakers'] || '—')}</span>
      </div>`;
    }).join('');

    container.innerHTML = `<div class="heat"><div class="heat-inner">${header}${rows}</div></div>`;
  }
}

// Browser only — requiring this file from a Node test must not start a fetch.
// Only on the leaderboard page: pax-detail.html loads this file too, for the
// credit rules its #112 calendar reuses (lbDayPostCredit, lbMonthlyPostCredit).
if (typeof document !== 'undefined' && document.getElementById('leaderboard-table')) {
  lbInit();
}

// Export for Node.js tests
if (typeof module !== 'undefined') {
  module.exports = {
    lbMonths, POST_GOAL, LB_SECOND_POST_SITES, LB_SECOND_POST_SITES_LC, LB_SATURDAY, LB_DAY_CREDIT_FROM,
    lbMonthLabel, lbDayPostCredit, lbMonthlyPostCredit, lbActiveMonths, lbBuildRows,
    LB_FIRST_SEASON, lbSeasons, lbSeasonAsOf, lbMonthsDone,
  };
}
