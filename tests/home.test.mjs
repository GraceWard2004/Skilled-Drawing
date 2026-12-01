// Where the library lives: one folder in the person's own user folder that every copy of the app uses. Made the
// first time with the starter set in it, and after that never touched by this step. Tried in a folder made for the
// test, never in a real user folder.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { homeLibrary, prepareLibrary, picturesLeftIn, HOME_NAME, STARTER } from '../server/home.mjs';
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

test('pictures left in the app’s own folder are counted, apart from the starter set and names passed over', async () => {
  const own = path.join(work, 'app', 'library');
  put(path.join(own, STARTER[0], 'sphere.png'), picture(4, 4, () => [1, 1, 1]));
  put(path.join(own, STARTER[1]), 'guide');
  assert.equal(await picturesLeftIn(own), 0);
  put(path.join(own, 'Figure', 'Standing', 'a.jpg'), 'x');
  put(path.join(own, 'Hands', 'b.PNG'), 'x');
  put(path.join(own, 'Hands', 'notes.txt'), 'x');
  put(path.join(own, '_later', 'c.png'), 'x');
  put(path.join(own, 'details.json'), '{}');
  assert.equal(await picturesLeftIn(own), 2);
  assert.equal(await picturesLeftIn(path.join(work, 'nowhere')), 0, 'a folder that is not there holds nothing');
  assert.ok(existsSync(path.join(own, 'Hands', 'b.PNG')), 'counting changes nothing');
});
