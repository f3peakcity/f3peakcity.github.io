// Node.js unit tests for data.js pure functions
// Run with: node static/stats/test/data.test.js

const assert = require('assert');
const dataUtils12 = require('../assets/js/data.js');
const { f3FormatRefreshed, f3ParseCSVLine, f3ParseCSV, f3FilterByDateRange, f3Esc, f3CountsTowardAttendance, f3IsRealAo, f3IsSpecialEvent, f3PcRegularMap, f3CanonicalSite, f3Merge, f3ApexOptions, f3MaxIndex, f3RawRowsFromCsv, f3RawRowsFromJson, f3QLoadByAo, f3QLoadTone, f3IsVisitingQ, f3CompareValues } = require('../assets/js/data.js');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (e) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${e.message}`);
    failed++;
  }
}

// --- f3ParseCSVLine ---
console.log('\nf3ParseCSVLine');

test('splits simple CSV line', () => {
  assert.deepStrictEqual(f3ParseCSVLine('foo,bar,baz'), ['foo', 'bar', 'baz']);
});

test('handles quoted fields with commas', () => {
  assert.deepStrictEqual(f3ParseCSVLine('"Biner, Jr",Q,12'), ['Biner, Jr', 'Q', '12']);
});

test('handles escaped double quotes', () => {
  assert.deepStrictEqual(f3ParseCSVLine('"say ""hello""",test'), ['say "hello"', 'test']);
});

test('handles empty fields', () => {
  assert.deepStrictEqual(f3ParseCSVLine('foo,,baz'), ['foo', '', 'baz']);
});

test('strips Windows CR from last field', () => {
  assert.deepStrictEqual(f3ParseCSVLine('foo,bar\r'), ['foo', 'bar']);
});

// --- f3ParseCSV ---
console.log('\nf3ParseCSV');

test('parses CSV with header at row 0', () => {
  const csv = 'Name,Posts,Status\nBig Red,12,Active\nBiner,8,Active';
  const rows = f3ParseCSV(csv, 0);
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[0]['Name'], 'Big Red');
  assert.strictEqual(rows[0]['Posts'], '12');
  assert.strictEqual(rows[1]['Name'], 'Biner');
});

test('parses CSV with header at row 2 (skips metadata rows)', () => {
  const csv = 'meta1,meta2\n\nName,Posts\nBig Red,12\nBiner,8';
  const rows = f3ParseCSV(csv, 2);
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[0]['Name'], 'Big Red');
});

test('skips blank data rows', () => {
  const csv = 'Name,Posts\nBig Red,12\n\nBiner,8';
  const rows = f3ParseCSV(csv, 0);
  assert.strictEqual(rows.length, 2);
});

test('trims header whitespace', () => {
  const csv = 'Name , Posts \nBig Red,12';
  const rows = f3ParseCSV(csv, 0);
  assert.strictEqual(rows[0]['Name'], 'Big Red');
  assert.strictEqual(rows[0]['Posts'], '12');
});

// --- f3FilterByDateRange ---
console.log('\nf3FilterByDateRange');

test('returns all rows when no from/to given', () => {
  const rows = [{ Date: '2026-01-01' }, { Date: '2026-03-01' }];
  assert.strictEqual(f3FilterByDateRange(rows, 'Date', '', '').length, 2);
});

test('filters rows before from date', () => {
  const rows = [{ Date: '2025-12-01' }, { Date: '2026-02-01' }];
  const result = f3FilterByDateRange(rows, 'Date', '2026-01-01', '');
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0]['Date'], '2026-02-01');
});

test('filters rows after to date', () => {
  const rows = [{ Date: '2026-01-01' }, { Date: '2026-04-01' }];
  const result = f3FilterByDateRange(rows, 'Date', '', '2026-02-01');
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0]['Date'], '2026-01-01');
});

test('keeps rows with unparseable dates', () => {
  const rows = [{ Date: 'Never' }, { Date: '2026-01-01' }];
  const result = f3FilterByDateRange(rows, 'Date', '2025-01-01', '2026-12-31');
  assert.strictEqual(result.length, 2);
});

test('filters M/D/YYYY dates from Google Sheets format', () => {
  const rows = [{ Date: '1/15/2025' }, { Date: '6/1/2025' }, { Date: '12/31/2025' }];
  const result = f3FilterByDateRange(rows, 'Date', '2025-03-01', '2025-09-01');
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0]['Date'], '6/1/2025');
});

// --- f3Esc ---
console.log('\nf3Esc');

test('escapes HTML special characters', () => {
  assert.strictEqual(f3Esc('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
});

test('escapes double quotes', () => {
  assert.strictEqual(f3Esc('"hello"'), '&quot;hello&quot;');
});

test('escapes ampersands', () => {
  assert.strictEqual(f3Esc('A&B'), 'A&amp;B');
});

test('handles null/undefined gracefully', () => {
  assert.strictEqual(f3Esc(null), '');
  assert.strictEqual(f3Esc(undefined), '');
});

console.log('\nf3CountsTowardAttendance');

test('a normal AO counts toward attendance', () => {
  assert.strictEqual(f3CountsTowardAttendance('Half Dome'), true);
});

test('#downrange does not count toward attendance', () => {
  assert.strictEqual(f3CountsTowardAttendance('#downrange'), false);
});

test('Shield Lock does not count toward attendance', () => {
  assert.strictEqual(f3CountsTowardAttendance('Shield Lock'), false);
});

test('a junk-AO display name still counts toward attendance (different concept)', () => {
  assert.strictEqual(f3CountsTowardAttendance('Convergence'), true);
});

console.log('\nf3IsRealAo — defaults (ao.js / pax.js Popular-AO chart behavior)');

test('a normal AO is real', () => {
  assert.strictEqual(f3IsRealAo('Half Dome'), true);
});

test('#downrange is excluded by default', () => {
  assert.strictEqual(f3IsRealAo('#downrange'), false);
});

test('Shieldlock is excluded by default', () => {
  assert.strictEqual(f3IsRealAo('Shieldlock'), false);
});

test('a junk-AO display name is excluded by default', () => {
  assert.strictEqual(f3IsRealAo('Convergence'), false);
});

test('"Neighbor Up" (spaced) attributes to NeighborUp', () => {
  assert.strictEqual(f3CanonicalSite('Neighbor Up'), 'NeighborUp');
});

test('matching ignores case and surrounding whitespace', () => {
  assert.strictEqual(f3IsRealAo('  CONVERGENCE  '), false);
  assert.strictEqual(f3IsRealAo('#DOWNRANGE'), false);
});

console.log('\nf3IsRealAo — pax-detail.js carve-out (includeDownrange + includeShieldlock)');

test('#downrange gets its own card when includeDownrange is set', () => {
  assert.strictEqual(f3IsRealAo('#downrange', { includeDownrange: true, includeShieldlock: true }), true);
});

test('Shieldlock gets its own card when includeShieldlock is set', () => {
  assert.strictEqual(f3IsRealAo('Shieldlock', { includeDownrange: true, includeShieldlock: true }), true);
});

test('junk-AO display names are still excluded even with both options set', () => {
  assert.strictEqual(f3IsRealAo('Convergence', { includeDownrange: true, includeShieldlock: true }), false);
});

console.log('\nf3IsRealAo — special events / CSAUPs');

test('special events are hidden from AO displays by default', () => {
  ['#ohnocho', 'The Odyssey', 'Odyssey', '  #OHNOCHO '].forEach(s =>
    assert.strictEqual(f3IsRealAo(s), false, s));
});

test('includeSpecialEvents shows them', () => {
  assert.strictEqual(f3IsRealAo('#ohnocho', { includeSpecialEvents: true }), true);
  assert.strictEqual(f3IsRealAo('The Odyssey', { includeSpecialEvents: true }), true);
});

test('special events still count toward attendance', () => {
  assert.strictEqual(f3CountsTowardAttendance('#ohnocho'), true);
  assert.strictEqual(f3CountsTowardAttendance('The Odyssey'), true);
});

test('BRR teams and PM2HR are special events (prefix match)', () => {
  ['BRR - 6 Pack No Abs', "BRR - Blackburn's Revenge", 'BRR - Chafing the Dream', 'BRR',
   'PM2HR (Pilot Mountain to Hanging Rock)', 'PM2HR'].forEach(s => {
    assert.strictEqual(f3IsSpecialEvent(s), true, s);
    assert.strictEqual(f3IsRealAo(s), false, s);
    assert.strictEqual(f3IsRealAo(s, { includeSpecialEvents: true }), true, s);
    assert.strictEqual(f3CountsTowardAttendance(s), true, s);
  });
});

test('prefixes match whole words only', () => {
  assert.strictEqual(f3IsSpecialEvent('Brrr Cold Ruck'), false);
  assert.strictEqual(f3IsSpecialEvent('PM2HRX'), false);
});

test('f3IsSpecialEvent knows events from AOs', () => {
  assert.strictEqual(f3IsSpecialEvent(' the odyssey '), true);
  assert.strictEqual(f3IsSpecialEvent('Half Dome'), false);
  assert.strictEqual(f3IsSpecialEvent(''), false);
});

console.log('\nf3PcRegularMap — the shared PC Regular rule');

const row = (date, name, site) => ({ Date: date, Name: name, Site: site || 'Half Dome' });
const NOW = new Date('2026-08-15T12:00:00');

test('26+ posts in the trailing 26 weeks is PC Regular', () => {
  const rows = [];
  for (let i = 0; i < 26; i++) rows.push(row('2026-08-01', 'Jockey'));
  assert.strictEqual(f3PcRegularMap(rows, NOW)['Jockey'], true);
});

test('3+ posts in the trailing 3 weeks is PC Regular even under 26 total', () => {
  const rows = [
    row('2026-08-05', 'Rooney'),
    row('2026-08-08', 'Rooney'),
    row('2026-08-11', 'Rooney'),
  ];
  assert.strictEqual(f3PcRegularMap(rows, NOW)['Rooney'], true);
});

test('below both thresholds is not PC Regular', () => {
  const rows = [row('2026-08-01', 'Sooey')];
  assert.strictEqual(f3PcRegularMap(rows, NOW)['Sooey'], false);
});

test('exactly 26 in the 26-week window is the inclusive boundary', () => {
  // Dated outside the 3-week window so only the 26-week count is in play.
  const rows = [];
  for (let i = 0; i < 25; i++) rows.push(row('2026-06-01', 'Iceman'));
  assert.strictEqual(f3PcRegularMap(rows, NOW)['Iceman'], false);
  rows.push(row('2026-06-01', 'Iceman'));
  assert.strictEqual(f3PcRegularMap(rows, NOW)['Iceman'], true);
});

test('#downrange does not count toward either window', () => {
  const rows = [
    row('2026-08-05', 'Cataracts', '#downrange'),
    row('2026-08-08', 'Cataracts', '#downrange'),
    row('2026-08-11', 'Cataracts', '#downrange'),
  ];
  assert.ok(!f3PcRegularMap(rows, NOW)['Cataracts']);
});

test('as-of: posts after the date are ignored', () => {
  const rows = [row('2026-08-20', 'Rooney'), row('2026-08-21', 'Rooney'), row('2026-08-22', 'Rooney')];
  assert.ok(!f3PcRegularMap(rows, NOW)['Rooney']);
});

console.log('\nf3CanonicalSite — WWCM merged into NeighborUp');

test('WWCM historical posts attribute to NeighborUp', () => {
  assert.strictEqual(f3CanonicalSite('WWCM'), 'NeighborUp');
});

test('matching ignores case and surrounding whitespace', () => {
  assert.strictEqual(f3CanonicalSite('  wwcm  '), 'NeighborUp');
  assert.strictEqual(f3CanonicalSite('Wwcm'), 'NeighborUp');
});

test('NeighborUp posts pass through unchanged', () => {
  assert.strictEqual(f3CanonicalSite('NeighborUp'), 'NeighborUp');
});

test('an unrelated site passes through unchanged', () => {
  assert.strictEqual(f3CanonicalSite('Half Dome'), 'Half Dome');
});

test('handles null/empty gracefully', () => {
  assert.strictEqual(f3CanonicalSite(''), '');
  assert.strictEqual(f3CanonicalSite(null), '');
});

// --- Apex theme helpers ---
console.log('\nf3Merge / f3ApexOptions / f3MaxIndex');

test('f3Merge deep-merges objects and replaces arrays', () => {
  const m = f3Merge({ a: { b: 1, c: 2 }, arr: [1, 2] }, { a: { c: 3 }, arr: [9] });
  assert.deepStrictEqual(m, { a: { b: 1, c: 3 }, arr: [9] });
});

test('f3ApexOptions keeps base keys a page does not override', () => {
  const o = f3ApexOptions({ chart: { type: 'bar', height: 300 } });
  assert.strictEqual(o.chart.type, 'bar');
  assert.strictEqual(o.chart.toolbar.show, false);
  assert.strictEqual(o.grid.show, false);
});

test('f3MaxIndex returns the first max, -1 when empty', () => {
  assert.strictEqual(f3MaxIndex([3, 9, 9, 1]), 1);
  assert.strictEqual(f3MaxIndex([]), -1);
});

// --- f3RawRowsFromCsv ---
console.log('\nf3RawRowsFromCsv');

test('keeps named rows, canonicalizes sites, filters by year', () => {
  const csv = 'Date,Name,Site,Role\n2026-08-01,Imp,WWCM,Q\n2025-12-31,Imp,Das Boot,\n2026-08-02, ,Das Boot,\n';
  const rows = f3RawRowsFromCsv(csv, { year: '2026' });
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].Site, 'NeighborUp');
  assert.strictEqual(f3RawRowsFromCsv(csv).length, 2);
});

test('a header-only sheet is empty, not an error', () => {
  assert.deepStrictEqual(f3RawRowsFromCsv('Date,Name,Site,Role\n'), []);
});

test('a sheet without the expected columns throws', () => {
  assert.throws(() => f3RawRowsFromCsv('<html>not csv</html>\n'), /missing column/);
  assert.throws(() => f3RawRowsFromCsv(''), /missing column/);
});

// --- f3RawRowsFromJson (data/raw.json = f3ParseCSV rows of the Raw tab) ---
console.log('\nf3RawRowsFromJson');

test('the JSON snapshot reads exactly like the CSV it came from', () => {
  const csv = 'Date,Name,Site,Role\n2026-08-01,Imp,WWCM,Q\n2025-12-31,Imp,Das Boot,\n2026-08-02, ,Das Boot,\n';
  const json = JSON.parse(JSON.stringify(f3ParseCSV(csv, 0)));
  assert.deepStrictEqual(f3RawRowsFromJson(json, { year: '2026' }), f3RawRowsFromCsv(csv, { year: '2026' }));
  assert.deepStrictEqual(f3RawRowsFromJson(json), f3RawRowsFromCsv(csv));
});

test('an empty or wrong-shaped snapshot throws (the loader then falls back to the sheet)', () => {
  assert.throws(() => f3RawRowsFromJson([]), /missing column/);
  assert.throws(() => f3RawRowsFromJson({ rows: [] }), /not a list/);
  assert.throws(() => f3RawRowsFromJson([{ Date: '2026-01-01' }]), /missing column/);
});

// --- f3QLoadByAo / f3QLoadTone ---
console.log('\nf3QLoadByAo');

const qRow = (date, name, site) => ({ Date: date, Name: name, Site: site, Role: 'Q' });
const QNOW = new Date(2026, 8, 28);

test('top-2 share counts only Q records in the window, per AO', () => {
  const rows = [
    qRow('2026-09-01', 'A', 'Half Dome'), qRow('2026-09-08', 'A', 'Half Dome'),
    qRow('2026-09-15', 'B', 'Half Dome'), qRow('2026-09-19', 'C', 'Half Dome'),
    qRow('2026-01-05', 'Z', 'Half Dome'),                      // outside 90 days
    { Date: '2026-09-02', Name: 'D', Site: 'Half Dome', Role: 'P' }, // not a Q
    qRow('2026-09-03', 'E', '#downrange'),                     // not a Peak City Q
  ];
  const load = f3QLoadByAo(rows, QNOW);
  assert.deepStrictEqual(Object.keys(load), ['Half Dome']);
  assert.strictEqual(load['Half Dome'].qLed, 4);
  assert.strictEqual(load['Half Dome'].uniqueQs, 3);
  assert.strictEqual(load['Half Dome'].top2Share, 0.75);
});

test('takeover Q records are skipped; posts and other dates are not', () => {
  assert.strictEqual(f3IsVisitingQ({ Date: '2026-09-23', Role: 'Q' }), true);
  assert.strictEqual(f3IsVisitingQ({ Date: '2026-09-23', Role: 'P' }), false);
  assert.strictEqual(f3IsVisitingQ({ Date: '2026-09-26', Role: 'Q' }), false);
  // A Peak City man on the window's keep list Q'd during the takeover: his Q counts.
  assert.strictEqual(f3IsVisitingQ({ Date: '2026-09-23', Role: 'Q', Name: ' Santa Maria ' }), false);
  assert.strictEqual(f3IsVisitingQ({ Date: '2026-09-23', Role: 'Q', Name: 'Spade (South Cary)' }), true);
  const load = f3QLoadByAo([qRow('2026-09-23', 'Visitor', 'Das Boot'), qRow('2026-09-10', 'Local', 'Das Boot')], QNOW);
  assert.deepStrictEqual([load['Das Boot'].qLed, load['Das Boot'].uniqueQs], [1, 1]);
});

test('tone flags concentrated load but not a sample too small to judge', () => {
  assert.strictEqual(f3QLoadTone({ qLed: 12, top2Share: 0.71 }), 'alert');
  assert.strictEqual(f3QLoadTone({ qLed: 12, top2Share: 0.45 }), 'watch');
  assert.strictEqual(f3QLoadTone({ qLed: 12, top2Share: 0.30 }), 'none');
  assert.strictEqual(f3QLoadTone({ qLed: 4, top2Share: 1 }), 'none');
});

// --- f3CompareValues (table sorting) ---
console.log('\nf3CompareValues');

test('numbers sort numerically and blanks stay last in both directions', () => {
  const vals = [23, '', 3, null, 51, '2', undefined];
  const asc = [...vals].sort((a, b) => f3CompareValues(a, b, 1));
  const desc = [...vals].sort((a, b) => f3CompareValues(a, b, -1));
  assert.deepStrictEqual(asc.slice(0, 4), ['2', 3, 23, 51]);
  assert.deepStrictEqual(desc.slice(0, 4), [51, 23, 3, '2']);
  assert.ok(asc.slice(4).every(v => v === '' || v == null), 'blanks last ascending');
  assert.ok(desc.slice(4).every(v => v === '' || v == null), 'blanks last descending');
});

test('text sorts as text, and a number never throws against a string', () => {
  assert.ok(f3CompareValues('Das Boot', 'Half Dome') < 0);
  assert.doesNotThrow(() => f3CompareValues(5, 'Ghosted'));
});

// --- Summary ---
// --- f3FormatRefreshed ---
console.log('\nf3FormatRefreshed');
test('formats a UTC snapshot time in Eastern, with the zone', () => {
  assert.strictEqual(f3FormatRefreshed('2026-10-29T12:55:47+00:00'), 'Oct 29, 2026, 8:55 AM EDT');
  assert.strictEqual(f3FormatRefreshed('2026-12-02T02:05:00+00:00'), 'Dec 1, 2026, 9:05 PM EST'); // crosses midnight
});
test('empty for missing or bad input', () => {
  assert.strictEqual(f3FormatRefreshed(undefined), '');
  assert.strictEqual(f3FormatRefreshed('not a date'), '');
});

console.log('\nLast 12 months window');

test('this month and the 11 before it, across New Year and from a 31st', () => {
  const m = iso => dataUtils12.f3Last12Months(new Date(iso));
  assert.deepStrictEqual([m('2027-01-01T00:30:00')[0], m('2027-01-01T00:30:00')[11]], ['2026-02', '2027-01']);
  assert.deepStrictEqual([m('2026-12-31T23:30:00')[0], m('2026-12-31T23:30:00')[11]], ['2026-01', '2026-12']);
  assert.strictEqual(new Set(m('2026-10-31T12:00:00')).size, 12);
});

test('rows before the window and rows without a real date are dropped', () => {
  const rows = ['2026-01-31', '2026-02-01', '2027-01-01', 'n/a', ''].map(Date => ({ Date }));
  assert.deepStrictEqual(dataUtils12.f3Last12Rows(rows, new Date('2027-01-01T12:00:00')).map(r => r.Date), ['2026-02-01', '2027-01-01']);
});

console.log(`\n${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
