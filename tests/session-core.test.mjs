// The arithmetic of a session: which pictures, for how long, what the clock says, what the log remembers, where
// grid lines fall.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rng, shuffle, pickPictures, rememberDrawn, PRESETS, LIMITS, customSteps, totalSeconds, clock, spoken, emptyLog, readLog, addSession,
  streak, weekMinutes, totals, logLine, addDays, dayKey, gridLines, GRIDS, fit, valueSteps } from '../web/core/session-core.js';

const pool = (set, n) => Array.from({ length: n }, (_, i) => ({ id: `${set}-${i}`, set }));

test('the same seed gives the same order; another seed gives another', () => {
  const list = Array.from({ length: 30 }, (_, i) => i);
  assert.deepEqual(shuffle(list, 'a'), shuffle(list, 'a'));
  assert.notDeepEqual(shuffle(list, 'a'), shuffle(list, 'b'));
  assert.deepEqual(shuffle(list, 'a').slice().sort((x, y) => x - y), list, 'every item is still there, once');
  const random = rng(7); const draws = Array.from({ length: 200 }, random);
  assert.ok(draws.every(v => v >= 0 && v < 1));
});

test('choosing pictures: as many as asked for, none twice, the same again for the same seed', () => {
  const all = pool('Figure', 40), first = pickPictures(all, { count: 10, seed: 's' });
  assert.equal(first.pictures.length, 10); assert.equal(first.repeated, 0);
  assert.equal(new Set(first.pictures.map(p => p.id)).size, 10);
  assert.deepEqual(first.pictures, pickPictures(all, { count: 10, seed: 's' }).pictures);
  assert.notDeepEqual(first.pictures, pickPictures(all, { count: 10, seed: 't' }).pictures);
  assert.equal(pickPictures(all, { count: 100, seed: 's' }).pictures.length, 40, 'a library smaller than the wish gives what it has');
  assert.equal(pickPictures(all, { count: 0 }).pictures.length, 1);
});

test('choosing pictures: several sets take turns, so a large set does not crowd out a small one', () => {
  const chosen = pickPictures([...pool('Figure', 300), ...pool('Hands', 12)], { count: 10, seed: 1 }).pictures;
  assert.equal(chosen.filter(p => p.set === 'Hands').length, 5);
  for (let i = 1; i < chosen.length; i++) assert.notEqual(chosen[i].set, chosen[i - 1].set, 'never two of the same set in a row while both have pictures');
  // When the small set runs out, the large one carries on.
  const long = pickPictures([...pool('Figure', 300), ...pool('Hands', 3)], { count: 12, seed: 1 }).pictures;
  assert.equal(long.length, 12); assert.equal(long.filter(p => p.set === 'Hands').length, 3);
});

test('choosing pictures: those not drawn lately come first; when they run out, the ones drawn longest ago return', () => {
  const all = pool('Figure', 10), drawn = ['Figure-0', 'Figure-1', 'Figure-2', 'Figure-3', 'Figure-4', 'Figure-5'];
  const fresh = pickPictures(all, { count: 4, seed: 9, avoid: drawn });
  assert.equal(fresh.repeated, 0);
  assert.ok(fresh.pictures.every(p => !drawn.includes(p.id)), 'four fresh pictures exist, so only those are taken');
  const mixed = pickPictures(all, { count: 6, seed: 9, avoid: drawn });
  assert.equal(mixed.repeated, 2);
  assert.deepEqual(mixed.pictures.slice(0, 4).map(p => p.id).sort(), ['Figure-6', 'Figure-7', 'Figure-8', 'Figure-9']);
  assert.ok(mixed.pictures.slice(4).every(p => ['Figure-0', 'Figure-1', 'Figure-2'].includes(p.id)), 'the repeats are from the half drawn longest ago');
  assert.equal(pickPictures(all, { count: 10, seed: 9, avoid: all.map(p => p.id) }).pictures.length, 10, 'everything drawn already: everything comes round again');
});

test('the list of drawn pictures keeps the latest last, no id twice, and has an end', () => {
  assert.deepEqual(rememberDrawn(['a', 'b', 'c'], ['b', 'd']), ['a', 'c', 'b', 'd']);
  assert.deepEqual(rememberDrawn(['a', 'b', 'c'], ['d', 'e'], 3), ['c', 'd', 'e']);
  assert.deepEqual(rememberDrawn('nonsense', ['a']), ['a']);
  assert.deepEqual(rememberDrawn(['a', 7, null], ['b']), ['a', 'b']);
});

test('rhythms: the ready-made ones, and one of your own within limits', () => {
  assert.deepEqual(PRESETS.map(p => p.id), ['gesture', 'minute', 'short', 'long', 'class']);
  assert.equal(totalSeconds(PRESETS.find(p => p.id === 'class').steps), 33 * 60);
  assert.equal(PRESETS.find(p => p.id === 'class').steps.length, 16);
  assert.deepEqual(customSteps(90, 3), [{ seconds: 90 }, { seconds: 90 }, { seconds: 90 }]);
  assert.equal(customSteps(1, 1)[0].seconds, LIMITS.minSeconds);
  assert.equal(customSteps(999999, 999).length, LIMITS.maxCount);
  assert.equal(customSteps(999999, 1)[0].seconds, LIMITS.maxSeconds);
  assert.deepEqual(customSteps('abc', ''), [{ seconds: 60 }]);
});

test('the clock counts down in whole seconds; lengths are said plainly', () => {
  assert.equal(clock(90), '1:30'); assert.equal(clock(59.2), '1:00'); assert.equal(clock(0.4), '0:01'); assert.equal(clock(0), '0:00'); assert.equal(clock(-3), '0:00');
  assert.equal(clock(3600), '1:00:00');
  assert.equal(spoken(45), '45 s'); assert.equal(spoken(150), '2 min 30 s'); assert.equal(spoken(3600), '1 h'); assert.equal(spoken(3725), '1 h 2 min 5 s');
});

test('the practice log: days in a row, minutes this week, and a reader that forgives', () => {
  let log = emptyLog();
  for (const [day, seconds] of [['2026-11-25', 600], ['2026-11-26', 300], ['2026-11-27', 120], ['2026-11-29', 900]]) log = addSession(log, { day, seconds, pictures: 5, sets: 'Figure' });
  assert.equal(streak(log, '2026-11-29'), 1, 'the 28th was missed');
  assert.equal(streak(log, '2026-11-27'), 3);
  assert.equal(streak(log, '2026-11-28'), 3, 'yesterday still counts until today is over');
  assert.equal(streak(log, '2026-12-05'), 0);
  assert.equal(weekMinutes(log, '2026-11-29'), 32);
  assert.deepEqual(totals(log), { sessions: 4, seconds: 1920, pictures: 20 });
  assert.equal(logLine(log, '2026-11-29'), 'Drawn today · 32 minutes this week');
  assert.equal(logLine(log, '2026-11-27'), '3 days running · 17 minutes this week');
  assert.equal(logLine(emptyLog(), '2026-11-29'), '');
  assert.equal(logLine(addSession(emptyLog(), { day: '2026-11-29', seconds: 12, pictures: 1 }), '2026-11-29'), 'Drawn today · under a minute this week', 'twelve seconds is not “nothing”');
  assert.equal(logLine(log, '2026-12-20'), 'nothing yet this week');
  assert.equal(addSession(log, { day: '2026-11-30', seconds: 0 }).sessions.length, 4, 'a session with no drawing is not written down');

  assert.deepEqual(readLog('not json'), emptyLog()); assert.deepEqual(readLog(null), emptyLog()); assert.deepEqual(readLog('{"sessions":"x"}'), emptyLog());
  const kept = readLog(JSON.stringify({ sessions: [{ day: '2026-11-29', seconds: 61.6, pictures: 2.2, sets: 'x'.repeat(500) }, { day: 'yesterday', seconds: 5 }, { day: '2026-11-28', seconds: -1 }, null] }));
  assert.equal(kept.sessions.length, 1); assert.equal(kept.sessions[0].seconds, 62); assert.equal(kept.sessions[0].pictures, 2); assert.equal(kept.sessions[0].sets.length, 120);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01'); assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(dayKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('grids: lines in percent of the picture; squares stay square whatever the picture’s shape', () => {
  assert.deepEqual(GRIDS.map(g => g.id), ['off', 'halves', 'thirds', 'quarters', 'squares', 'diagonals']);
  assert.deepEqual(gridLines('off'), []);
  assert.equal(gridLines('halves').length, 2); assert.equal(gridLines('thirds').length, 4); assert.equal(gridLines('quarters').length, 6); assert.equal(gridLines('diagonals').length, 4);
  assert.deepEqual(gridLines('thirds')[0].map(v => Math.round(v * 100) / 100), [33.33, 0, 33.33, 100]);
  // 300 × 200 with 4 squares along the short side: squares of 50, so 5 upright lines and 3 level ones.
  const squares = gridLines('squares', { width: 300, height: 200, cells: 4 });
  assert.equal(squares.filter(l => l[0] === l[2]).length, 5); assert.equal(squares.filter(l => l[1] === l[3]).length, 3);
  assert.equal(gridLines('squares', { width: 0, height: 0 }).length, 0);
});

test('fitting a picture into a frame, and the steps of a value filter', () => {
  assert.deepEqual(fit(400, 200, 100, 100), { width: 100, height: 50 });
  assert.deepEqual(fit(200, 400, 100, 100), { width: 50, height: 100 });
  assert.deepEqual(fit(0, 10, 100, 100), { width: 0, height: 0 });
  assert.deepEqual(valueSteps(2), [0, 1]); assert.deepEqual(valueSteps(3), [0, 0.5, 1]); assert.deepEqual(valueSteps(5), [0, 0.25, 0.5, 0.75, 1]);
  assert.equal(valueSteps(1).length, 2); assert.equal(valueSteps(50).length, 9);
});
