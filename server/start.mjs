// Starts Skilled Drawing on this computer and opens it in the browser.
//
//   node server/start.mjs               this computer only
//   node server/start.mjs --wifi        also for a phone or tablet on the same Wi-Fi (the window says which address)
//   node server/start.mjs --no-browser  do not open a browser window
//   node server/start.mjs --port 5000   another port (also: PORT=5000)
//
// The pictures live in one folder that every copy of the app uses: "Skilled Drawing library" in the person's own user
// folder (C:\Users\<you>\Skilled Drawing library on Windows). The first start makes it, with the starter set in it.
// Pictures in this app's own "library" folder (apart from the starter set) are copied into it once, at each start.
// LIBRARY_DIR=<folder> uses pictures from another folder.
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { bringIn, homeLibrary, prepareLibrary } from './home.mjs';
import { createApp, localAddresses, ROOT, VERSION } from './server.mjs';

const args = process.argv.slice(2), has = flag => args.includes(flag);
const option = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const wifi = has('--wifi'), wantedPort = Number(option('--port') || process.env.PORT) || 4250;
const dataDir = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const ownFolder = path.join(ROOT, 'library'), addresses = wifi ? localAddresses() : [], notices = [];

if (Number(process.versions.node.split('.')[0]) < 22) {
  console.log(`\nSkilled Drawing needs Node.js 22 or newer; this computer has ${process.versions.node}.\nThe current version is at https://nodejs.org (free).\n`);
  process.exit(1);
}

let libraryDir = path.resolve(process.env.LIBRARY_DIR || homeLibrary());
if (!process.env.LIBRARY_DIR) {
  try {
    if (await prepareLibrary(libraryDir, ownFolder) === 'made') console.log(`\nA library folder was made for your pictures, with the starter set in it:\n  ${libraryDir}`);
  } catch {
    console.log(`\nThe library folder could not be made at ${libraryDir}.\nThe pictures in this app's own folder are used instead.`);
    libraryDir = path.resolve(ownFolder);
  }
}
// Pictures that came inside this copy of the app (a ZIP of it can carry some) are copied into the library, once.
if (libraryDir !== path.resolve(ownFolder)) {
  const brought = await bringIn(ownFolder, libraryDir, path.join(dataDir, 'brought-in.json'),
    (done, of) => {
      if (done === 100) console.log(`\nCopying ${of.toLocaleString('en')} files that came with this copy of the app into your library. This happens once; please wait.`);
      if (done % 500 === 0) console.log(`  … ${done.toLocaleString('en')} of ${of.toLocaleString('en')}`);
    });
  if (brought.pictures) {
    notices.push(`${brought.pictures === 1 ? 'One picture' : `${brought.pictures.toLocaleString('en')} pictures`} that came with this copy of the app ` +
      `${brought.pictures === 1 ? 'was' : 'were'} copied into your library (${libraryDir}).`);
    console.log('\n' + notices.at(-1));
  }
  if (brought.failed) console.log(`\n${brought.failed.toLocaleString('en')} file${brought.failed === 1 ? '' : 's'} in ${ownFolder} could not be copied into your library.`);
}

// The Unsplash key for pictures from the internet is kept beside the user's own folder, so newer copies find it too.
const settingsFile = path.resolve(process.env.SETTINGS_FILE || path.join(os.homedir(), '.skilled-drawing', 'settings.json'));
const app = createApp({ libraryDir, dataDir, hosts: addresses, notices, settingsFile, unsplashKey: process.env.UNSPLASH_ACCESS_KEY || '', log: line => console.log(line) });

// The wanted port may be taken (often by an earlier window of this app that is still open): try the next few.
let port = 0;
for (let attempt = 0; attempt < 20 && !port; attempt++) {
  try { port = await app.listen(wantedPort + attempt, wifi ? '0.0.0.0' : '127.0.0.1'); }
  catch (error) { if (error.code !== 'EADDRINUSE') throw error; }
}
if (!port) { console.log(`\nNo free port was found from ${wantedPort} on. Close other windows of this app and start again.\n`); process.exit(1); }

const address = `http://localhost:${port}`;
console.log(`\nSkilled Drawing ${VERSION} is running.\n\n  On this computer:  ${address}`);
if (wifi) {
  if (addresses.length) for (const a of addresses) console.log(`  On your phone or tablet (same Wi-Fi):  http://${a}:${port}`);
  else console.log('  No Wi-Fi or network address was found on this computer, so only this computer can open it.');
  console.log('\n  Anyone on the same Wi-Fi who knows that address can look at the pictures while this window is open.\n  If Windows asks whether to allow access on private networks, say yes for your home network.');
}
console.log(`\n  Pictures are read from:  ${libraryDir}\n\nKeep this window open while you draw. Close it (or press Ctrl+C) to stop.\n`);

if (!has('--no-browser')) {
  const [command, commandArgs] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', address]]
    : process.platform === 'darwin' ? ['open', [address]] : ['xdg-open', [address]];
  try { spawn(command, commandArgs, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch { /* the address is printed above */ }
}

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { app.close().finally(() => process.exit(0)); });
