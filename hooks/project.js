#!/usr/bin/env node
'use strict';
// Projects. A UserPromptSubmit hook: the chat answers at once, without going to Claude.
//   nytt projekt <namn>     makes the folder ~/projekt/<namn> and opens it in a space of its own in herdr, with the
//                           template's tabs (the chats, To Do List, Kontroll, Codex) working in that folder, and a
//                           colour no other project has (theme/colours.js)
//   öppna projekt <namn>    the same for a project that is there: its space is opened, or shown if it is open already
//   projekt                 lists the projects
// Every project's chats are saved on GitHub as a project of their own (chats/chats.js names them by their folder).
// The folder for projects is $HERDR_TEMPLATE_PROJECTS or ~/projekt; the space is made by start.sh --space, or by
// $HERDR_TEMPLATE_START (the tests set both).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { choose, colourForNew } = require('../theme/colours.js');

const ROOT = process.env.HERDR_TEMPLATE_PROJECTS || path.join(os.homedir(), 'projekt');
const START = process.env.HERDR_TEMPLATE_START || path.join(__dirname, '..', 'start.sh');
const shown = folder => (folder.startsWith(`${os.homedir()}/`) ? `~${folder.slice(os.homedir().length)}` : folder);

function parse(prompt) {
  if (/^\s*projekt(?:en)?\s*[.!?]?\s*$/i.test(prompt)) return { list: true };
  const match = /^\s*(nytt|öppna)\s+projekt\s+([\s\S]*?)\s*[.!]?\s*$/i.exec(prompt);
  if (!match) return null;
  return { open: match[1].toLowerCase() === 'öppna', name: match[2] };
}

// A folder name from what was typed: letters (å, ä, ö too), digits, - and _, spaces made dashes. Null if nothing is left
// or something else was typed (a slash, a dot first), so a name never reaches outside the projects folder.
function folderName(typed) {
  const name = typed.trim().replace(/\s+/g, '-');
  if (!name || name.length > 60 || !/^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u.test(name)) return null;
  return name;
}

const projects = () => (fs.existsSync(ROOT)
  ? fs.readdirSync(ROOT, { withFileTypes: true }).filter(one => one.isDirectory() && !one.name.startsWith('.')).map(one => one.name).sort()
  : []);

function answer(command) {
  if (command.list) {
    const all = projects();
    return all.length
      ? `Dina projekt i ${shown(ROOT)}:\n${all.map(name => `  ${name}`).join('\n')}\n\nSkriv  öppna projekt <namn>  för att öppna ett, eller  nytt projekt <namn>  för ett nytt.`
      : `Du har inga projekt i ${shown(ROOT)} än. Skriv  nytt projekt <namn>  för att starta ett.`;
  }
  const name = folderName(command.name);
  if (!name) {
    return 'Skriv ett namn efter projekt, till exempel  nytt projekt kundportal. Bokstäver, siffror, mellanslag, - och _ går bra (högst 60 tecken).';
  }
  const folder = path.join(ROOT, name);
  const there = fs.existsSync(folder);
  if (command.open && !there) return `Det finns inget projekt som heter ${name}. Skriv  projekt  för att se dina, eller  nytt projekt ${name}  för att starta det.`;
  if (!process.env.HERDR_SOCKET_PATH) return 'Projekt öppnas i herdr. Starta mallen med  herdr-template  och skriv det i en chatt där.';
  fs.mkdirSync(folder, { recursive: true });
  const colour = colourForNew(name);
  if (!there) choose(name, colour);
  spawn('bash', [START, '--space', folder], { detached: true, stdio: 'ignore' }).unref();
  return there
    ? `Projektet ${name} öppnas i sin space (${shown(folder)}).`
    : `Projektet ${name} är startat i mappen ${shown(folder)} och öppnas i en egen space med alla flikar. Byt mellan projekten i listan över spaces i herdr. Dess färg är ${colour}, och  färg  i en chatt där byter den. Chattarna där sparas på GitHub som ett eget projekt.`;
}

function main() {
  let prompt = '';
  try { prompt = JSON.parse(fs.readFileSync(0, 'utf8')).prompt ?? ''; } catch { return; }
  const command = parse(prompt);
  if (command) process.stdout.write(JSON.stringify({ continue: false, stopReason: answer(command) }));
}

if (require.main === module) main();

module.exports = { parse, folderName };
