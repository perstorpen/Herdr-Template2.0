#!/usr/bin/env node
'use strict';
// Saves every Claude chat on this computer in a private GitHub repository of the user's own, so nothing is lost when
// a computer breaks and a new computer can take the chats back. The chats are not in git (a long chat passes what git
// takes): every project (the folder the chats were started in) has a release of its own in the repository
// <user>/claude-chattar, titled with the folder, and each chat is one packed file on it, replaced by its newest version at
// every save. The repository is made private the first time, and nothing is sent to one that is not.
//   chats.js save      sends every chat that changed since it was last sent, and says how it went
//   chats.js fetch     takes every chat on GitHub that this computer lacks, or lacks the end of (open them with /resume)
//   chats.js auto      the Stop hook: a quiet save in the background, at most once every 20 minutes
//   chats.js hook      the UserPromptSubmit hook: answers "spara chattar" and "hämta chattar" without going to Claude
// It needs GitHub's own tool gh, logged in once with `gh auth login`.
// Folders: the data folder is $HERDR_TEMPLATE_DATA or ~/.claude/herdr-template; the chats are in $CLAUDE_PROJECTS or
// ~/.claude/projects; gh is $CHATS_GH or gh. The tests set them.
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { spawn, spawnSync } = require('child_process');

const HOME = os.homedir();
const DATA_DIR = process.env.HERDR_TEMPLATE_DATA || path.join(HOME, '.claude', 'herdr-template');
const PROJECTS = process.env.CLAUDE_PROJECTS || path.join(HOME, '.claude', 'projects');
const GH = process.env.CHATS_GH || 'gh';
const SENT_FILE = path.join(DATA_DIR, 'chats-sent.json');
const STATE_FILE = path.join(DATA_DIR, 'chats-state.json');
const LOCK_FILE = path.join(DATA_DIR, 'chats.lock');
const REPO_NAME = 'claude-chattar';
const AUTO_EVERY_MS = 20 * 60 * 1000;
const LOCK_STALE_MS = 30 * 60 * 1000;
const GH_TIMEOUT_MS = 15 * 60 * 1000;
// Claude Code names a chat's folder after the folder it was started in, every other character a dash. The release of a
// folder under the home folder is named without the home part (~/projekt/mitt is projekt-mitt), so the chats land right
// on a computer with another user name; the home folder itself is _hem, and a folder outside it _abs<its name>.
const HOME_FOLDER = HOME.replace(/[^a-zA-Z0-9]/g, '-');
const HOME_PREFIX = `${HOME_FOLDER}-`;
const AT_HOME = '_hem';
const OUTSIDE = '_abs';

// Only whole key shapes, so a chat that merely talks about keys is still saved.
const KEY_SHAPES = [
  /\bgh[pousr]_[A-Za-z0-9]{36,}/,
  /\bgithub_pat_[A-Za-z0-9_]{40,}/,
  /\bsk-ant-[A-Za-z0-9_-]{30,}/,
  /\bsk-(?:proj-)?[A-Za-z0-9_-]{40,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----\s*[A-Za-z0-9+/=]{40,}/,
];
const looksLikeKey = text => KEY_SHAPES.some(shape => shape.test(text));

const count = (number, one, many) => `${number} ${number === 1 ? one : many}`;

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 1));
  fs.renameSync(tmp, file);
}

// ---- Names: a release per project, a file <chat id>.jsonl.gz per chat ----

function tagOf(folder) {
  if (folder === HOME_FOLDER) return AT_HOME;
  // A name starting with a dash (a hidden folder) would read as an option to gh, so it takes the long form.
  if (folder.startsWith(HOME_PREFIX) && /^[A-Za-z0-9]/.test(folder.slice(HOME_PREFIX.length))) return folder.slice(HOME_PREFIX.length);
  return OUTSIDE + folder;
}

// The chat's file on this computer for a file on a release, or null for a name chats.js never makes.
function liveFileFor(tag, asset) {
  const match = /^([A-Za-z0-9-]+\.jsonl)\.gz$/.exec(asset);
  if (!match) return null;
  let folder = HOME_PREFIX + tag;
  if (tag === AT_HOME) folder = HOME_FOLDER;
  else if (tag.startsWith(OUTSIDE)) folder = tag.slice(OUTSIDE.length);
  if (!/^(?:_hem|_abs-[A-Za-z0-9-]+|[A-Za-z0-9][A-Za-z0-9-]*)$/.test(tag) || !/^[A-Za-z0-9-]+$/.test(folder)) return null;
  return path.join(PROJECTS, folder, match[1]);
}

// The folder the chats were started in, as the user knows it (~/projekt/mitt), read from a chat's own lines.
function titleOf(files, tag) {
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8').slice(0, 200000);
    const cwd = /"cwd":"((?:[^"\\]|\\.)*)"/.exec(text)?.[1];
    if (cwd) return cwd === HOME || cwd.startsWith(`${HOME}/`) ? `~${cwd.slice(HOME.length)}` : cwd;
  }
  return tag;
}

const folders = dir => (fs.existsSync(dir)
  ? fs.readdirSync(dir, { withFileTypes: true }).filter(one => one.isDirectory()).map(one => one.name) : []);
const chatFiles = dir => (fs.existsSync(dir) ? fs.readdirSync(dir).filter(name => name.endsWith('.jsonl')) : []);

// Every chat on this computer (an agent's own talk, in a chat's subfolder, is not a chat of its own).
function liveChats() {
  const chats = [];
  for (const folder of folders(PROJECTS)) {
    for (const name of chatFiles(path.join(PROJECTS, folder))) {
      chats.push({ tag: tagOf(folder), asset: `${name}.gz`, file: path.join(PROJECTS, folder, name) });
    }
  }
  return chats;
}

// Only complete lines: a chat that is working may be mid-write, and its last line waits for the next save.
function completeBytes(file) {
  const bytes = fs.readFileSync(file);
  return bytes.subarray(0, bytes.lastIndexOf(0x0a) + 1);
}

const linesOf = bytes => bytes.toString('utf8').split('\n').filter(Boolean);

// A chat only grows, so taking one in is adding the lines this computer lacks. Returns how many were added.
function addMissingLines(bytes, to) {
  const existing = new Set(fs.existsSync(to) ? linesOf(completeBytes(to)) : []);
  const missing = linesOf(bytes).filter(line => !existing.has(line));
  if (!missing.length) return 0;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.appendFileSync(to, `${missing.join('\n')}\n`);
  return missing.length;
}

// ---- GitHub ----

const ghError = run => (run.stderr || String(run.error || '')).trim().split('\n').filter(line => line.trim()).pop()
  || 'gh svarade inte';

function ghRun(args) {
  return spawnSync(GH, args, { encoding: 'utf8', timeout: GH_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024 });
}

function gh(...args) {
  const run = ghRun(args);
  if (run.status !== 0) throw new Error(ghError(run));
  return run.stdout;
}

// Why gh can't be used yet, in the user's words, or null when it can.
function ghProblem() {
  const run = ghRun(['auth', 'status']);
  if (run.error && run.error.code === 'ENOENT') return 'GitHubs verktyg gh finns inte. Kör mallens install.sh igen.';
  if (run.status !== 0) return 'Du är inte inloggad på GitHub. Skriv  ! gh auth login  i chatten en gång och följ stegen.';
  return null;
}

function repoName() {
  const login = gh('api', 'user', '--jq', '.login').trim();
  if (!/^[A-Za-z0-9-]+$/.test(login)) throw new Error('GitHub sa inte vem du är');
  return `${login}/${REPO_NAME}`;
}

// The repository, made private with a first file if it is missing. One that is not private is never used.
function ensureRepo(repo) {
  const run = ghRun(['repo', 'view', repo, '--json', 'visibility']);
  if (run.status !== 0) {
    if (!/not found|could not resolve/i.test(run.stderr)) throw new Error(ghError(run));
    gh('repo', 'create', repo, '--private', '--add-readme',
      '--description', 'Mina Claude-chattar, sparade av Herdr-Template2.0. Varje chatt ligger som en packad fil under Releases.');
    return;
  }
  if (JSON.parse(run.stdout).visibility !== 'PRIVATE') {
    throw new Error(`${repo} är inte privat, så inga chattar skickas dit. Gör det privat på GitHub och försök igen.`);
  }
}

// The files on a release, by name, with the id that changes each time one is replaced. Null when there is no release.
function releaseAssets(repo, tag) {
  const run = ghRun(['release', 'view', tag, '--repo', repo, '--json', 'assets']);
  if (run.status !== 0) {
    if (/not found/i.test(run.stderr)) return null;
    throw new Error(ghError(run));
  }
  return Object.fromEntries(JSON.parse(run.stdout).assets.map(asset => [asset.name, String(asset.id ?? asset.updatedAt)]));
}

const releaseTags = repo => JSON.parse(gh('release', 'list', '--repo', repo, '--limit', '1000', '--json', 'tagName'))
  .map(release => release.tagName);

// ---- Save and fetch ----

function withLock(work) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  try {
    fs.writeFileSync(LOCK_FILE, String(process.pid), { flag: 'wx' });
  } catch {
    let age = Infinity;
    try { age = Date.now() - fs.statSync(LOCK_FILE).mtimeMs; } catch { /* gone meanwhile */ }
    if (age < LOCK_STALE_MS) return { busy: true };
    fs.writeFileSync(LOCK_FILE, String(process.pid));
  }
  try {
    return work();
  } finally {
    fs.rmSync(LOCK_FILE, { force: true });
  }
}

function save() {
  const result = { sent: 0, saved: 0, skipped: [], projects: new Set(), problem: null };
  const problem = ghProblem();
  if (problem) return { ...result, problem };
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'chattar-ut-'));
  try {
    const repo = repoName();
    ensureRepo(repo);
    const sent = readJson(SENT_FILE, {});
    const byTag = new Map();
    for (const chat of liveChats()) byTag.set(chat.tag, [...(byTag.get(chat.tag) || []), chat]);
    for (const [tag, chats] of byTag) {
      let assets = releaseAssets(repo, tag);
      const toSend = [];
      for (const { asset, file } of chats) {
        const bytes = completeBytes(file);
        if (!bytes.length) continue;
        const key = `${tag}/${asset}`;
        if (assets?.[asset] && sent[key]?.id === assets[asset] && sent[key].size === bytes.length) {
          result.saved += 1;
        } else if (looksLikeKey(bytes.toString('utf8'))) {
          result.skipped.push(path.basename(file, '.jsonl'));
        } else {
          fs.writeFileSync(path.join(work, asset), zlib.gzipSync(bytes));
          toSend.push({ asset, size: bytes.length });
        }
      }
      if (!toSend.length) continue;
      if (!assets) {
        const title = titleOf(chats.map(chat => chat.file), tag);
        gh('release', 'create', tag, '--repo', repo, '--prerelease', '--title', title,
          '--notes', `Chattarna i ${title}, en packad fil per chatt, ersatt av den nyaste vid varje sparning. Skrivs av Herdr-Template2.0; ändra inget här för hand.`);
      }
      // A few at a time, so one call never holds every chat.
      for (let at = 0; at < toSend.length; at += 10) {
        gh('release', 'upload', tag, ...toSend.slice(at, at + 10).map(one => path.join(work, one.asset)), '--repo', repo, '--clobber');
      }
      assets = releaseAssets(repo, tag) || {};
      for (const { asset, size } of toSend) sent[`${tag}/${asset}`] = { id: assets[asset], size };
      for (const { asset } of toSend) fs.rmSync(path.join(work, asset), { force: true });
      writeJson(SENT_FILE, sent);
      result.sent += toSend.length;
      result.projects.add(tag);
    }
    result.saved += result.sent;
    result.repo = repo;
  } catch (error) {
    result.problem = error.message;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  writeJson(STATE_FILE, { ...readJson(STATE_FILE, {}), at: Date.now(), ok: !result.problem, problem: result.problem, skipped: result.skipped });
  return result;
}

function fetchAll() {
  const result = { added: 0, problem: null };
  const problem = ghProblem();
  if (problem) return { ...result, problem };
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'chattar-in-'));
  try {
    const repo = repoName();
    const tags = releaseTags(repo);
    if (!tags.length) return { ...result, problem: 'Det finns inga sparade chattar på GitHub än.' };
    const sent = readJson(SENT_FILE, {});
    for (const tag of tags) {
      for (const [asset, id] of Object.entries(releaseAssets(repo, tag) || {})) {
        const to = liveFileFor(tag, asset);
        if (!to) continue;
        gh('release', 'download', tag, '--repo', repo, '--pattern', asset, '--dir', work, '--clobber');
        const bytes = zlib.gunzipSync(fs.readFileSync(path.join(work, asset)));
        fs.rmSync(path.join(work, asset), { force: true });
        if (addMissingLines(bytes, to)) result.added += 1;
        // What GitHub has is now here too; a later save sends it only if it grows.
        if (completeBytes(to).length === bytes.length) sent[`${tag}/${asset}`] = { id, size: bytes.length };
      }
    }
    writeJson(SENT_FILE, sent);
  } catch (error) {
    result.problem = error.message;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  return result;
}

// ---- What the user is told ----

function saveText(result) {
  if (result.busy) return 'Chattarna sparas redan just nu. Försök igen om en stund.';
  if (result.problem) return `Chattarna kunde inte sparas: ${result.problem}`;
  const lines = [
    result.sent
      ? `Sparade ${count(result.sent, 'chatt', 'chattar')} i ${count(result.projects.size, 'projekt', 'projekt')} på GitHub (${result.repo}, under Releases). Alla ${result.saved} är nu sparade.`
      : `Alla ${count(result.saved, 'chatt', 'chattar')} var redan sparade på GitHub (${result.repo}).`,
  ];
  if (result.skipped.length) {
    lines.push(`${count(result.skipped.length, 'chatt sparades', 'chattar sparades')} inte, för de innehåller något som ser ut`
      + ` som en nyckel eller ett lösenord: ${result.skipped.join(', ')}.`);
  }
  lines.push('Chattarna sparas också av sig själva, högst var 20:e minut, när en chatt har svarat.');
  return lines.join('\n');
}

function fetchText(result) {
  if (result.busy) return 'Chattarna sparas eller hämtas redan just nu. Försök igen om en stund.';
  if (result.problem) return `Chattarna kunde inte hämtas: ${result.problem}`;
  return result.added
    ? `Hämtade ${count(result.added, 'chatt', 'chattar')} från GitHub. Öppna en med /resume i mappen den startades i.`
    : 'Den här datorn hade redan alla chattar som finns på GitHub.';
}

const isSave = prompt => /^\s*spara\s+(?:alla\s+)?chatt(?:ar|arna)?\s*[.!]?\s*$/i.test(prompt);
const isFetch = prompt => /^\s*hämta\s+(?:alla\s+)?chatt(?:ar|arna)?\s*[.!]?\s*$/i.test(prompt);

function hook() {
  let prompt = '';
  try { prompt = JSON.parse(fs.readFileSync(0, 'utf8')).prompt ?? ''; } catch { return; }
  let text = null;
  if (isSave(prompt)) text = saveText(withLock(save));
  else if (isFetch(prompt)) text = fetchText(withLock(fetchAll));
  if (text) process.stdout.write(JSON.stringify({ continue: false, stopReason: text }));
}

// The Stop hook: never makes a chat wait, and does nothing until gh is logged in.
function auto() {
  try { fs.readFileSync(0); } catch { /* no input */ }
  const state = readJson(STATE_FILE, {});
  if (Date.now() - (state.tried || 0) < AUTO_EVERY_MS) return;
  writeJson(STATE_FILE, { ...state, tried: Date.now() });
  spawn(process.execPath, [__filename, 'background'], { detached: true, stdio: 'ignore' }).unref();
}

function main() {
  const command = process.argv[2];
  if (command === 'hook') return hook();
  if (command === 'auto') return auto();
  if (command === 'background') {
    // Quiet: only a save that can be done is tried; the outcome is kept for "spara chattar" to tell.
    if (!ghProblem()) withLock(save);
    return;
  }
  if (command === 'save') return console.log(saveText(withLock(save)));
  if (command === 'fetch') return console.log(fetchText(withLock(fetchAll)));
  console.error('Användning: chats.js save | fetch | auto | hook');
  process.exit(1);
}

if (require.main === module) main();

module.exports = { tagOf, liveFileFor, looksLikeKey, isSave, isFetch, addMissingLines, HOME_PREFIX };
