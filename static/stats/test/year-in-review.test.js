// Node.js unit tests for year-in-review.js
// Run with: node static/stats/test/year-in-review.test.js

const assert = require('assert');
Object.assign(global, require('../assets/js/data.js'));
Object.assign(global, require('../assets/js/leaderboard.js'));
const { yrBuild, yrBigDays, yrDayLabel, yrTop } = require('../assets/js/year-in-review.js');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n    ${e.message}`); failed++; }
}
const row = (Date, Name, Site = 'Half Dome', Role = 'P') => ({ Date, Name, Site, Role });
const month = (name, ym) => Array.from({ length: 12 }, (_, i) =>
  row(`${ym}-${String(i + 1).padStart(2, '0')}`, name, 'Half Dome', i ? 'P' : 'Q'));

test('only the year counts, and a post the next January changes nothing', () => {
  const rows = [row('2025-12-31', 'Old'), row('2026-05-01', 'Jockey'), row('2026-05-02', 'Jockey')];
  const d = yrBuild(rows, 2026);
  assert.deepStrictEqual([d.posts, d.pax, d.topPosts], [2, 1, [['Jockey', 2]]]);
  assert.deepStrictEqual(yrBuild([...rows, row('2027-01-02', 'Jockey', 'Half Dome', 'Q')], 2026), d);
});

test('12 for 12 needs every month', () => {
  const yms = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`);
  const d = yrBuild([...yms.flatMap(m => month('Perfect', m)), ...yms.slice(1).flatMap(m => month('Eleven', m))], 2026);
  assert.deepStrictEqual([d.perfect, d.monthsDone, d.monthsDoneMen], [['Perfect'], 23, 2]);
});

test('a convergence logged under two AOs counts each man once', () => {
  const both = ['A', 'B'].flatMap(n => [row('2026-01-08', n, 'Bounty Hunters'), row('2026-01-08', n, 'Off The Rails')]);
  assert.deepStrictEqual(yrBigDays([...both, row('2026-01-08', 'C', 'Half Dome')]),
    [{ date: '2026-01-08', men: 3, biggest: ['Bounty Hunters', 'Off The Rails'], sites: 3 }]);
});

test('the Floppy Crust convergence is named, other days show their biggest AO', () => {
  assert.strictEqual(yrDayLabel({ date: '2026-01-08', sites: 2, biggest: ['Convergence'] }),
    'Convergence ruck for our brother Floppy Crust');
  assert.strictEqual(yrDayLabel({ date: '2026-07-10', sites: 3, biggest: ["Dante's Peak"] }), "Biggest: Dante's Peak");
});

test('takeover and #downrange Qs are not Peak City Qs', () => {
  const d = yrBuild([row('2026-09-23', 'Visitor', 'Half Dome', 'Q'), row('2026-05-01', 'Away', '#downrange', 'Q'),
    row('2026-05-01', 'Ours', 'Half Dome', 'Q')], 2026);
  assert.deepStrictEqual([d.qMen, d.topQs], [1, [['Ours', 1]]]);
});

test('FNGs: convergence firsts count, #downrange firsts do not; 10+ posts makes the class', () => {
  const regular = Array.from({ length: 10 }, (_, i) => row(`2026-03-${10 + i}`, 'Stuck', 'Half Dome', i ? 'P' : 'FNG'));
  const rows = [...regular, row('2026-11-26', 'Mike', 'Convergence', 'FNG'), row('2026-06-13', 'Away', '#downrange', 'FNG')];
  const d = yrBuild(rows, 2026);
  assert.deepStrictEqual([d.fngs, d.rookies], [2, [{ name: 'Stuck', posts: 10, qs: 0 }]]);
  assert.strictEqual(f3RegionFngs(rows).length, 2);
});

test('a tie for the last spot keeps everyone in it', () => {
  assert.deepStrictEqual(yrTop([['a', 3], ['b', 2], ['c', 2], ['d', 1]], 2).map(x => x[0]), ['a', 'b', 'c']);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
