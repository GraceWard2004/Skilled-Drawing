// Where the library lives: one folder in the person's own user folder that every copy of the app uses. Made the
// first time with the starter set in it, and after that never touched by this step. Tried in a folder made for the
// test, never in a real user folder.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { homeLibrary, prepareLibrary, bringIn, HOME_NAME, STARTER } from '../server/home.mjs';
import { ROOT } from '../server/server.mjs';
import { picture } from '../tools/png.mjs';

const work = mkdtempSync(path.join(tmpdir(), 'skilled-home-')), starter = path.join(ROOT, 'library');
const put = (file, bytes) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, bytes); };
const listed = dir => readdirSync(dir, { recursive: true }).map(n => n.split(path.sep).join('/')).sort();
after(() => rmSync(work, { recursive: true, force: true }));

test('the library is one folder in the person’s own folder, named the same for every copy of the app', () => {
  assert.equal(HOME_NAME, 'Skilled Drawing library');
  assert.equal(homeLibrary(path.join(work, 'someone')), path.join(work, 'someone', 'Skilled Drawing library'));
});

test('the first start makes it with a copy of the starter set and the guide, byte for byte', async () => {
  const lib = path.join(work, 'first', HOME_NAME);
  mkdirSync(path.dirname(lib));
  assert.equal(await prepareLibrary(lib, starter), 'made');
  assert.deepEqual(readdirSync(lib).sort(), [...STARTER].sort());
  const forms = path.join(starter, STARTER[0]);
  assert.deepEqual(listed(path.join(lib, STARTER[0])), listed(forms));
  for (const name of listed(forms).filter(n => n.endsWith('.png') || n.endsWith('.json'))) {
    assert.ok(readFileSync(path.join(lib, STARTER[0], name)).equals(readFileSync(path.join(forms, name))), name);
  }
});

test('a library that is already there is left exactly as it is: nothing added back, nothing replaced', async () => {
  const lib = path.join(work, 'later', HOME_NAME), mine = picture(10, 10, () => [9, 9, 9]);
  put(path.join(lib, 'Hands', 'mine.png'), mine);
  put(path.join(lib, 'How to add pictures.txt'), 'my own words');
  put(path.join(lib, 'details.json'), '{"version":1,"folders":{},"pictures":{}}');
  const before = listed(lib);
  assert.equal(await prepareLibrary(lib, starter), 'there');
  assert.deepEqual(listed(lib), before, 'the starter set the person removed does not come back');
  assert.ok(readFileSync(path.join(lib, 'Hands', 'mine.png')).equals(mine));
  assert.equal(readFileSync(path.join(lib, 'How to add pictures.txt'), 'utf8'), 'my own words');

  const empty = path.join(work, 'empty', HOME_NAME);
  mkdirSync(empty, { recursive: true });
  assert.equal(await prepareLibrary(empty, starter), 'there', 'an empty folder made by the person is theirs too');
  assert.deepEqual(readdirSync(empty), []);
});

test('pictures that came inside the app’s own folder are copied into the library once, and nothing is replaced', async () => {
  const own = path.join(work, 'app', 'library'), lib = path.join(work, 'brought', HOME_NAME), record = path.join(work, 'app', 'data', 'brought-in.json');
  const pin = n => picture(6, 6, () => [n, n, n]);
  put(path.join(own, STARTER[0], 'sphere.png'), pin(1));
  put(path.join(own, STARTER[1]), 'guide');
  put(path.join(own, 'Portrait', 'Pinterest', 'a_123.jpg'), pin(10));
  put(path.join(own, 'Portrait', 'Pinterest', '_folder.json'), '{"pictures":{"a_123.jpg":{"source":"https://www.pinterest.com/pin/123/"}}}');
  put(path.join(own, 'Hands', 'Pinterest', 'b_456.png'), pin(20));
  put(path.join(own, 'Hands', 'mine.png'), pin(30));
  put(path.join(own, 'Hands', 'notes.txt'), 'not brought');
  put(path.join(own, '.hidden', 'c.png'), pin(40));
  put(path.join(own, 'details.json'), '{"version":1,"folders":{},"pictures":{"Hands/mine.png":{"credit":"Me"}}}');
  put(path.join(lib, 'Hands', 'mine.png'), pin(99));                      // a place already taken in the library
  const before = listed(own);

  const first = await bringIn(own, lib, record);
  assert.deepEqual(first, { copied: 4, pictures: 2, there: 1, failed: 0 });
  assert.deepEqual(listed(lib), ['Hands', 'Hands/Pinterest', 'Hands/Pinterest/b_456.png', 'Hands/mine.png', 'Portrait', 'Portrait/Pinterest',
    'Portrait/Pinterest/_folder.json', 'Portrait/Pinterest/a_123.jpg', 'details.json']);
  assert.ok(readFileSync(path.join(lib, 'Portrait', 'Pinterest', 'a_123.jpg')).equals(pin(10)), 'a copy, byte for byte');
  assert.ok(readFileSync(path.join(lib, 'Hands', 'mine.png')).equals(pin(99)), 'what was in the library stays as it was');
  assert.deepEqual(listed(own), before, 'the app’s folder is not changed');

  // Each file once: a picture the owner deletes from the library afterwards does not come back.
  rmSync(path.join(lib, 'Hands', 'Pinterest', 'b_456.png'));
  put(path.join(own, 'Objects', 'new.webp'), pin(50));
  assert.deepEqual(await bringIn(own, lib, record), { copied: 1, pictures: 1, there: 0, failed: 0 });
  assert.ok(!existsSync(path.join(lib, 'Hands', 'Pinterest', 'b_456.png')));
  assert.deepEqual(await bringIn(own, lib, record), { copied: 0, pictures: 0, there: 0, failed: 0 });

  // A details.json the library has already is never replaced.
  const other = path.join(work, 'brought-2', HOME_NAME);
  put(path.join(other, 'details.json'), '{"mine":true}');
  await bringIn(own, other, path.join(work, 'app', 'data-2', 'brought-in.json'));
  assert.equal(readFileSync(path.join(other, 'details.json'), 'utf8'), '{"mine":true}');
  assert.deepEqual(await bringIn(path.join(work, 'nowhere'), lib, record), { copied: 0, pictures: 0, there: 0, failed: 0 }, 'nothing there, nothing done');
  assert.deepEqual(await bringIn(lib, lib, record), { copied: 0, pictures: 0, there: 0, failed: 0 }, 'a library is never copied onto itself');
});
