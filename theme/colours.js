#!/usr/bin/env node
'use strict';
// Which colour each project has, and the command that chooses it. A UserPromptSubmit hook: the chat answers at once, without
// going to Claude.
//   färg            says which colour the project has, and which there are
//   färg röd        gives the project the chat is in that colour; theme.js turns herdr to it within a few seconds
// A project goes by its space's name in herdr. A new project (hooks/project.js) gets a colour no other has, and every other
// space is blue until one is chosen. Kept in colours.json in the template's data folder.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const DATA_DIR = process.env.HERDR_TEMPLATE_DATA || path.join(os.homedir(), '.claude', 'herdr-template');
const FILE = path.join(DATA_DIR, 'colours.json');
// The hue herdr's blue tones are turned to; null leaves them blue. In the order new projects take them.
const HUES = { blå: null, röd: 0, grön: 130, lila: 270, orange: 28, turkos: 175, rosa: 320, gul: 48 };

const COMMAND = /^\s*färg(?:en)?(?:\s+(\p{L}+))?\s*[.!?]?\s*$/iu;

function read(file = FILE) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; }
}

function choose(label, colour, file = FILE) {
  const colours = { ...read(file), [label]: colour };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const next = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(next, `${JSON.stringify(colours, null, 2)}\n`);
  fs.renameSync(next, file);
}

const colourOf = (label, colours = read()) => (Object.hasOwn(HUES, colours[label]) ? colours[label] : 'blå');
const hueOf = (label, colours = read()) => HUES[colourOf(label, colours)];

// The colour for a new project: the one it has, else the first that no project has, else the one the fewest have.
function colourForNew(label, colours = read()) {
  if (Object.hasOwn(HUES, colours[label])) return colours[label];
  const used = Object.values(colours);
  const count = colour => used.filter(one => one === colour).length;
  return Object.keys(HUES).filter(one => one !== 'blå').reduce((best, one) => (count(one) < count(best) ? one : best));
}

// The name of the space the chat is in, or null outside herdr.
function spaceLabel() {
  if (!process.env.HERDR_WORKSPACE_ID) return null;
  const run = spawnSync(process.env.HERDR_BIN_PATH || 'herdr', ['workspace', 'list'], { encoding: 'utf8', timeout: 5000 });
  try { return JSON.parse(run.stdout).result.workspaces.find(one => one.workspace_id === process.env.HERDR_WORKSPACE_ID)?.label ?? null; } catch { return null; }
}

function answer(typed) {
  const label = spaceLabel();
  if (!label) return 'Färgen är ett projekts i herdr. Skriv det i en chatt där.';
  const list = Object.keys(HUES).join(', ');
  if (!typed) return `Projektet ${label} är ${colourOf(label)}. Byt med till exempel  färg grön.  Färgerna: ${list}.`;
  const colour = typed.toLowerCase();
  if (!Object.hasOwn(HUES, colour)) return `Den färgen finns inte. Välj bland: ${list}.`;
  choose(label, colour);
  return `Projektet ${label} är nu ${colour}. herdr byter färg inom några sekunder, och varje gång du går till projektet.`;
}

function main() {
  let prompt = '';
  try { prompt = JSON.parse(fs.readFileSync(0, 'utf8')).prompt ?? ''; } catch { return; }
  const match = COMMAND.exec(prompt);
  if (match) process.stdout.write(JSON.stringify({ continue: false, stopReason: answer(match[1]) }));
}

if (require.main === module) main();

module.exports = { HUES, COMMAND, read, choose, colourOf, hueOf, colourForNew };
