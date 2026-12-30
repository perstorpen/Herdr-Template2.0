#!/usr/bin/env node
'use strict';
// Optional extras ("tillval"): things a person can add to the template if they want them. Nothing here is ever added by
// itself. The extras lie on the branch `tillval` of the template's own repository, one folder each, listed in its
// tillval.json. CLAUDE.md says how one is made and released.
//
//   herdr-tillval lista | installera <name> | ta-bort <name> | uppdatera
//   tillval.js hook      the UserPromptSubmit hook: `tillval`, `tillval <name>`, `tillval ta bort <name>`
//
// The branch is fetched without being checked out, and the extra's folder is unpacked from it to <data>/tillval/<id>/, where
// <data> is $HERDR_TEMPLATE_DATA or ~/.claude/herdr-template. Then its installera.sh is run there. What is installed, and which
// extras the person has seen, is in <data>/tillval.json.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { compareVersions, changelogSections } = require('../hooks/update.js');

const REPO = process.env.HERDR_TEMPLATE_REPO || path.join(__dirname, '..');
const DATA = process.env.HERDR_TEMPLATE_DATA || path.join(os.homedir(), '.claude', 'herdr-template');
const STATE = path.join(DATA, 'tillval.json');
const DIR = path.join(DATA, 'tillval');
const LOCK = path.join(DIR, '.lock');
const REF = 'refs/remotes/origin/tillval';
const FETCH_SECONDS = 60;
const SCRIPT_SECONDS = 180;
const LOCK_STALE_MS = 10 * 60 * 1000;

const HALF = '0'; // the version of an extra that could be neither installed nor cleared
const isId = text => typeof text === 'string' && /^[a-z0-9][a-z0-9-]{0,40}$/.test(text);
const isVersion = text => typeof text === 'string' && /^\d{1,6}(\.\d{1,6}){0,3}$/.test(text);
const plain = (text, max) => String(text ?? '').replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').trim().slice(0, max);

// A message meant for the person, not a fault in the code.
class Stop extends Error {}

// ---- What is installed and seen ----

function readState() {
  let raw = {};
  try { raw = JSON.parse(fs.readFileSync(STATE, 'utf8')) || {}; } catch { /* nothing yet */ }
  const installed = Object.entries(raw.installerade || {}).filter(([id, version]) => isId(id) && isVersion(version));
  const state = { installerade: Object.fromEntries(installed), sedda: Array.isArray(raw.sedda) ? raw.sedda.filter(isId) : [] };
  // The change that is going on, so that one that was cut off can be put right: { id, fore: the version before, or null }.
  if (raw.pagar && isId(raw.pagar.id)) state.pagar = { id: raw.pagar.id, fore: isVersion(raw.pagar.fore) ? raw.pagar.fore : null };
  return state;
}

function changeState(change) {
  const state = readState();
  change(state);
  state.sedda = [...new Set(state.sedda)];
  fs.mkdirSync(DATA, { recursive: true });
  const tmp = `${STATE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`);
  fs.renameSync(tmp, STATE);
}

// ---- The branch on GitHub ----

const git = (args, options = {}) => spawnSync('git', ['-C', REPO, ...args], {
  encoding: 'utf8', timeout: FETCH_SECONDS * 1000, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0' }, ...options,
});

// null when the branch was fetched, else what to tell the person.
function fetchBranch() {
  if (!fs.existsSync(path.join(REPO, '.git'))) return `Mallens mapp (${REPO}) är ingen git-mapp, så tillvalen går inte att hämta.`;
  const result = git(['fetch', '--quiet', 'origin', '+refs/heads/tillval:refs/remotes/origin/tillval']);
  if (result.status === 0) return null;
  if (/couldn't find remote ref/i.test(result.stderr || '')) {
    git(['update-ref', '-d', REF]); // what was fetched before is no longer on GitHub
    return 'Det finns inga tillval på GitHub än.';
  }
  return 'Mallen kunde inte nå GitHub, så tillvalen gick inte att hämta. Kolla att datorn har internet. I WSL tappar Ubuntu ibland '
    + 'nätverket: skriv wsl --shutdown i PowerShell, öppna Ubuntu igen och försök på nytt.';
}

// The extras in the list as last fetched, or null when there is no list to read. An entry that is not right is left out.
function catalog() {
  const shown = git(['show', `${REF}:tillval.json`]);
  if (shown.status !== 0) return null;
  let list;
  try { list = JSON.parse(shown.stdout).tillval; } catch { return null; }
  if (!Array.isArray(list)) return null;
  const known = new Set();
  return list.filter(item => item && isId(item.id) && isVersion(item.version) && !known.has(item.id) && known.add(item.id)).map(item => ({
    id: item.id, namn: plain(item.namn, 40) || item.id, version: item.version, kort: plain(item.kort, 200), kraver: item.kraver ? plain(item.kraver, 40) : null,
  }));
}

function hasWindows() {
  if (process.env.HERDR_TILLVAL_WINDOWS) return process.env.HERDR_TILLVAL_WINDOWS === '1'; // tests
  return [...(process.env.PATH || '').split(':').filter(Boolean), '/mnt/c/Windows/System32/WindowsPowerShell/v1.0']
    .some(dir => fs.existsSync(path.join(dir, 'powershell.exe')));
}

// Why an extra cannot be used on this computer, or null.
function missing(extra) {
  if (!extra.kraver) return null;
  if (extra.kraver.toLowerCase() === 'windows') return hasWindows() ? null : 'kräver Windows';
  return `kräver ${extra.kraver}`;
}

const find = (list, name) => {
  const wanted = String(name ?? '').trim().toLowerCase();
  return list.find(extra => extra.id === wanted) || list.find(extra => extra.namn.toLowerCase() === wanted) || null;
};

// ---- Folders ----

const folder = id => {
  if (!isId(id)) throw new Stop('Ett tillval heter bara små bokstäver, siffror och bindestreck.');
  return path.join(DIR, id);
};
const newFolder = id => path.join(DIR, `.${id}.new`);
const oldFolder = id => path.join(DIR, `.${id}.old`);
const removeFolder = dir => fs.rmSync(dir, { recursive: true, force: true });

// One change at a time, also with several chats. What a change that was cut off left behind is put right first.
function locked(change) {
  fs.mkdirSync(DIR, { recursive: true });
  try { fs.mkdirSync(LOCK); } catch {
    let age = 0;
    try { age = Date.now() - fs.statSync(LOCK).mtimeMs; } catch { /* just gone */ }
    if (age < LOCK_STALE_MS) throw new Stop('En annan chatt håller på med ett tillval just nu. Försök igen om en stund.');
    fs.utimesSync(LOCK, new Date(), new Date());
  }
  try {
    mend();
    return change();
  } finally { fs.rmSync(LOCK, { recursive: true, force: true }); }
}

// A change that was cut off is still in the state: the former version comes back, or a first install goes away again. Without it
// the change was done, and only what it left behind is cleared.
function mend() {
  const { pagar } = readState();
  for (const name of fs.readdirSync(DIR)) {
    const cut = /^\.([a-z0-9-]+)\.(new|old)$/.exec(name);
    if (!cut || !isId(cut[1])) continue;
    if (cut[2] === 'old' && pagar?.id === cut[1]) { removeFolder(folder(cut[1])); fs.renameSync(path.join(DIR, name), folder(cut[1])); } else removeFolder(path.join(DIR, name));
  }
  if (!pagar) return;
  const there = fs.existsSync(folder(pagar.id));
  if (pagar.fore && there) runScript(pagar.id, 'installera.sh', Date.now() + 60000);
  else if (there) undo(pagar.id);
  changeState(state => { delete state.pagar; });
}

// Takes a first install that failed away again. When that fails too, the folder stays and the extra stands as HALF, so that the
// person can still take it away or try again. True when nothing is left.
function undo(id) {
  if (runScript(id, 'ta-bort.sh', Date.now() + 30000).ok) {
    removeFolder(folder(id));
    changeState(state => { delete state.installerade[id]; });
    return true;
  }
  changeState(state => { state.installerade[id] = HALF; });
  return false;
}

function unpack(id) {
  const target = newFolder(id);
  removeFolder(target);
  const tar = git(['archive', '--format=tar', REF, `${id}/`], { encoding: 'buffer', maxBuffer: 500e6 });
  if (tar.status !== 0) throw new Stop(`Tillvalet ${id} finns i listan men inte dess mapp på GitHub.`);
  fs.mkdirSync(target);
  const out = spawnSync('tar', ['-x', '--no-same-owner', '--strip-components=1', '-C', target], { input: tar.stdout, encoding: 'utf8', timeout: FETCH_SECONDS * 1000 });
  if (out.status === 0 && ['installera.sh', 'ta-bort.sh'].every(name => fs.existsSync(path.join(target, name)))) return target;
  removeFolder(target);
  throw new Stop(`Tillvalet ${id} gick inte att packa upp, så inget ändrades.`);
}

// Runs one of the extra's own scripts in its folder. Its words go through a file, not a pipe: a program it leaves running
// would hold a pipe open and make this wait for it. `timeout` stops the script with everything it started.
function runScript(id, name, deadline) {
  const seconds = Math.max(1, Math.min(SCRIPT_SECONDS, Math.floor((deadline - Date.now()) / 1000)));
  const log = path.join(DIR, `.${id}.${process.pid}.log`);
  const fd = fs.openSync(log, 'w');
  let result;
  try {
    result = spawnSync('timeout', ['-k', '5', String(seconds), 'bash', name], {
      cwd: folder(id), stdio: ['ignore', fd, fd],
      env: { ...process.env, PATH: `${path.join(os.homedir(), '.local', 'bin')}:${process.env.PATH || '/usr/bin:/bin'}` },
    });
  } finally { fs.closeSync(fd); }
  let text = '';
  try { text = fs.readFileSync(log, 'utf8').trim(); } catch { /* nothing said */ }
  fs.rmSync(log, { force: true });
  if (result.status === 124 || result.status === 137) text = `${text}\nDet tog för lång tid (över ${seconds} sekunder).`.trim();
  return { ok: result.status === 0, text };
}

const lastLines = text => text.split('\n').slice(-6).join('\n');

// ---- The commands. Each gives the text for the person. ----

function news(id, from, to) {
  try { return changelogSections(fs.readFileSync(path.join(folder(id), 'NYTT.md'), 'utf8'), from, to); } catch { return []; }
}

function put(extra, deadline) {
  const { id, namn, version } = extra;
  const before = readState().installerade[id];
  if (!before && fs.existsSync(folder(id))) {
    throw new Stop(`Det ligger redan en mapp där ${namn} ska ligga, och den hör inte till mallen: ${folder(id)}\nFlytta den och försök igen.`);
  }
  unpack(id);
  const had = Boolean(before) && before !== HALF && fs.existsSync(folder(id));
  changeState(state => { state.pagar = { id, fore: had ? before : null }; });
  if (had) fs.renameSync(folder(id), oldFolder(id)); else removeFolder(folder(id));
  fs.renameSync(newFolder(id), folder(id));
  const run = runScript(id, 'installera.sh', deadline);
  if (run.ok) {
    changeState(state => { state.installerade[id] = version; state.sedda.push(id); delete state.pagar; });
    removeFolder(oldFolder(id));
    return run.text;
  }
  if (!had) {
    const gone = undo(id);
    changeState(state => { delete state.pagar; });
    throw new Stop(`${namn} gick inte att installera${gone ? ', så det lades inte till' : ''}:\n${lastLines(run.text) || 'okänt fel'}`
      + (gone ? '' : `\nEn del av det ligger kvar. Försök igen med  tillval ${id}  eller ta bort det med  tillval ta bort ${id}`));
  }
  removeFolder(folder(id));
  fs.renameSync(oldFolder(id), folder(id));
  const back = runScript(id, 'installera.sh', Date.now() + 60000);
  changeState(state => { delete state.pagar; });
  throw new Stop(`${namn} ${version} gick inte att installera:\n${lastLines(run.text) || 'okänt fel'}\n`
    + (back.ok ? `Version ${before || 'som fanns'} är tillbaka och fungerar som förut.`
      : `Den förra versionen lades tillbaka men startade inte heller. Be Claude: "Tillvalet ${namn} gick sönder, laga det".`));
}

function list() {
  const problem = fetchBranch();
  const extras = catalog();
  const { installerade, sedda } = readState();
  if (!extras) return problem || 'Listan över tillval på GitHub gick inte att läsa.';
  const lines = ['TILLVAL', 'Saker du kan lägga till i mallen om du vill ha dem. Inget kommer med av sig självt.', ''];
  if (problem) lines.push(problem, 'Så här såg listan ut senast:', '');
  if (!extras.length) lines.push('Listan är tom just nu.');
  for (const extra of extras) {
    const has = installerade[extra.id];
    const cannot = missing(extra);
    let how;
    if (has === HALF) how = `Halvt installerat. Försök igen: tillval ${extra.id}   Ta bort det: tillval ta bort ${extra.id}`;
    else if (has) how = `Installerat (${has}).${compareVersions(extra.version, has) > 0 ? ` Version ${extra.version} finns: skriv uppdatera.` : ''} Ta bort det: tillval ta bort ${extra.id}`;
    else if (cannot) how = `Går inte på den här datorn: ${cannot}.`;
    else how = `Lägg till det: tillval ${extra.id}`;
    lines.push(`  ${extra.namn}${!has && !cannot && !sedda.includes(extra.id) ? '   NYTT' : ''}`, ...(extra.kort ? [`    ${extra.kort}`] : []), `    ${how}`, '');
  }
  for (const [id, version] of Object.entries(installerade)) {
    if (!extras.some(extra => extra.id === id)) lines.push(`  ${id}`, `    Installerat (${version}). Finns inte längre på GitHub. Ta bort det: tillval ta bort ${id}`, '');
  }
  // Under the lock, or a removal at the same moment could be written over. When another chat holds it: seen next time.
  try { locked(() => changeState(state => state.sedda.push(...extras.map(extra => extra.id)))); } catch (error) { if (!(error instanceof Stop)) throw error; }
  return lines.join('\n').trim();
}

function install(name, deadline) {
  const problem = fetchBranch();
  if (problem) throw new Stop(problem);
  const extra = find(catalog() || [], name);
  if (!extra) throw new Stop(`Det finns inget tillval som heter ${plain(name, 40)}. Skriv tillval för att se vilka som finns.`);
  const cannot = missing(extra);
  if (cannot) throw new Stop(`${extra.namn} går inte att lägga till på den här datorn: ${extra.namn} ${cannot}.`);
  return locked(() => {
    const before = readState().installerade[extra.id];
    const said = put(extra, deadline);
    const head = !before || before === HALF ? `${extra.namn} ${extra.version} är tillagt.`
      : before === extra.version ? `${extra.namn} ${extra.version} är installerat på nytt.` : `${extra.namn} är uppdaterat från version ${before} till ${extra.version}.`;
    return [head, said, `Ta bort det igen: tillval ta bort ${extra.id}`].filter(Boolean).join('\n\n');
  });
}

function remove(name, deadline) {
  const { installerade } = readState();
  // Without GitHub too: the name is looked up in the list as last fetched.
  const extra = find(catalog() || [], name);
  const id = extra ? extra.id : String(name ?? '').trim().toLowerCase();
  const namn = extra ? extra.namn : id;
  if (!isId(id) || !(id in installerade)) throw new Stop(`${plain(extra ? namn : name, 40)} är inte installerat, så det finns inget att ta bort.`);
  return locked(() => {
    if (!(id in readState().installerade)) throw new Stop(`${namn} är redan borttaget.`);
    if (!fs.existsSync(path.join(folder(id), 'ta-bort.sh'))) {
      throw new Stop(`${namn} saknar sin mapp, så det går inte att ta bort rent. Skriv tillval ${id} så läggs det in på nytt, och ta sedan bort det.`);
    }
    const run = runScript(id, 'ta-bort.sh', deadline);
    if (!run.ok) throw new Stop(`${namn} gick inte att ta bort, så det ligger kvar:\n${lastLines(run.text) || 'okänt fel'}`);
    changeState(state => { delete state.installerade[id]; });
    removeFolder(folder(id));
    return [`${namn} är borttaget.`, run.text].filter(Boolean).join('\n\n');
  });
}

// Newer versions of what is installed, and only that. `quiet` (after the template's own update) says nothing when all is well.
function update(deadline, quiet = false) {
  const ids = Object.keys(readState().installerade);
  if (!ids.length) return quiet ? '' : 'Du har inga tillval. Skriv tillval för att se vilka som finns.';
  const problem = fetchBranch();
  if (problem) return `Dina tillval kollades inte. ${problem}`;
  const extras = catalog() || [];
  // One that is only half there waits for the person's own word.
  const isNewer = extra => { const has = readState().installerade[extra.id]; return Boolean(has) && has !== HALF && compareVersions(extra.version, has) > 0; };
  const newer = extras.filter(isNewer);
  if (!newer.length) return quiet ? '' : 'Dina tillval har redan den senaste versionen.';
  return locked(() => newer.filter(isNewer).map(extra => { // once more: another chat may have taken it away meanwhile
    const before = readState().installerade[extra.id];
    if (deadline - Date.now() < 20000) return `Tiden räckte inte till ${extra.namn}. Skriv uppdatera en gång till.`;
    const cannot = missing(extra);
    if (cannot) return `${extra.namn} ${extra.version} finns, men ${cannot}. Du har kvar version ${before}.`;
    try {
      const said = put(extra, deadline);
      return [`Tillvalet ${extra.namn} är uppdaterat från version ${before} till ${extra.version}.`, said, ...news(extra.id, before, extra.version)].filter(Boolean).join('\n\n');
    } catch (error) {
      if (error instanceof Stop) return error.message;
      throw error;
    }
  }).join('\n\n'));
}

// ---- For the status line ----

// Run with its six-hour check: the extras that can be used here, as last fetched when GitHub is out of reach.
function check() {
  fetchBranch();
  return (catalog() || []).filter(extra => !missing(extra)).map(({ id, namn, version }) => ({ id, namn, version }));
}

// What the status line says, or null: extras never seen, else a newer version of one that is installed.
function notice(extras) {
  if (!Array.isArray(extras) || !extras.length) return null;
  const { installerade, sedda } = readState();
  const unseen = extras.filter(extra => isId(extra.id) && !sedda.includes(extra.id) && !(extra.id in installerade));
  if (unseen.length === 1) return `Nytt tillval: ${plain(unseen[0].namn, 40)}, skriv tillval`;
  if (unseen.length) return `${unseen.length} nya tillval: skriv tillval`;
  const newer = extras.find(extra => installerade[extra.id] && installerade[extra.id] !== HALF && isVersion(extra.version) && compareVersions(extra.version, installerade[extra.id]) > 0);
  return newer ? `⬆ Ny version av ${plain(newer.namn, 40)}: skriv uppdatera` : null;
}

// ---- In a chat ----

// Is there an extra by this name, in the list as last fetched or installed? Only asked when a message is `tillval` and one word.
function isKnown(name) {
  const extras = catalog();
  return !extras || Boolean(find(extras, name)) || name.toLowerCase() in readState().installerade; // no list yet: the install fetches it
}

// { action, name } for a message that is only the command, else null: "tillval är en bra idé", "tillval PreV?" and "tillval
// varför" are for Claude.
function parse(prompt, known = isKnown) {
  const match = /^\s*tillval(?:\s+(?:(ta[\s-]?bort|installera|lägg\s+till)\s+)?([\p{L}\p{N}][\p{L}\p{N}-]*))?\s*([.!?])?\s*$/iu.exec(prompt);
  if (!match) return null;
  const [, verb, name, mark] = match;
  if (name && mark === '?') return null;
  if (!name || (!verb && /^lista$/i.test(name))) return { action: 'list' };
  if (!verb && /^(uppdatera|update)$/i.test(name)) return { action: 'update' };
  if (!verb && !known(name)) return null;
  return { action: verb && /^ta/i.test(verb) ? 'remove' : 'install', name };
}

function perform({ action, name }, deadline, quiet) {
  try {
    const text = action === 'list' ? list() : action === 'install' ? install(name, deadline) : action === 'remove' ? remove(name, deadline) : update(deadline, quiet);
    return { ok: true, text };
  } catch (error) {
    return { ok: false, text: error instanceof Stop ? error.message : `Tillvalen fungerade inte: ${error.message}` };
  }
}

const USAGE = `herdr-tillval lista                 vilka tillval som finns och vilka du har
herdr-tillval installera <namn>     lägg till ett
herdr-tillval ta-bort <namn>        ta bort ett
herdr-tillval uppdatera             hämta nya versioner av dem du har`;

function main(args) {
  const [word, ...rest] = args;
  if (word === 'hook') {
    let prompt = '';
    try { prompt = JSON.parse(fs.readFileSync(0, 'utf8')).prompt ?? ''; } catch { return; }
    const command = parse(prompt);
    // Within the hook's 300 seconds, with room to put a failed version back.
    if (command) process.stdout.write(JSON.stringify({ continue: false, stopReason: perform(command, Date.now() + 180000).text }));
    return;
  }
  const quiet = rest.includes('--quiet');
  const seconds = Number((rest.find(arg => arg.startsWith('--seconds=')) || '').slice(10)) || SCRIPT_SECONDS;
  const name = rest.filter(arg => !arg.startsWith('--')).join(' ');
  const action = { lista: 'list', installera: 'install', 'ta-bort': 'remove', uppdatera: 'update' }[word];
  if (!action || ((action === 'install' || action === 'remove') && !name)) {
    process.stdout.write(`${USAGE}\n`);
    process.exitCode = word ? 2 : 0;
    return;
  }
  const { ok, text } = perform({ action, name }, Date.now() + seconds * 1000, quiet);
  if (text) process.stdout.write(`${text}\n`);
  if (!ok) process.exitCode = 1;
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { parse, check, notice, missing };
