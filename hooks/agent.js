#!/usr/bin/env node
'use strict';
// The "agent" command. A UserPromptSubmit hook that decides how a chat uses extra agents:
//   agent <number>   start exactly that many extra agents (0 means none)
//   agent rec        the chat chooses the number
//   anything else    the chat chooses too, unless the message is only a question, an answer or a comment
// The chat shows its choice in a first line ("Agenter: +2 – ...") before it starts working.
// The instructions are added to every message in every chat, so keep them short.
const fs = require('fs');
const os = require('os');
const path = require('path');
const tillval = require('../tillval/tillval.js');

// How a chat leads a task with helpers. Made from what was published on leading Opus and Astra together (the skill
// model-jobs has the sources): plan and fix what the parts share first, brief with what done means, take each part in as it
// lands, and let the other model check.
const RUNNING = `How to run extra agents (the skill model-jobs has the why and the details; read it before splitting a task):
- **Plan first**, in a few lines: the parts, one owner for each file, and the names and data shapes the parts share, fixed before anyone starts. Only parts that do not wait on each other run side by side; tightly bound work stays in one hand. One helper for one bounded part, up to 5 for parts that are truly separate; more only for clearly separate areas.
- **Every brief**, to Codex or to a fork: the goal and what done means (the check or test that proves it), the files it owns, the functions that already do part of it, what is ruled out, and its end report. Give Astra the outcome and the checks, not a list of steps, and never tell it to stop after a first version.
- **Astra does about half the work**. Astra is the stronger model at most things, so it should work about as much as Opus. In every task beyond a quick answer or a one-line fix, a Codex helper (GPT-6.3-Astra, the Codex tab) gets a real share, aiming at about half of it: the building of the parts (or the whole build while this chat leads and checks), tests, a refactor, animations, a bug hunt, the review of what Opus built. That doing it yourself is quicker is no reason to skip it. \`codex-agent run <name> @<brief file>\` in the background makes the helper (a worktree of this folder's HEAD; add \`--with-changes\` when it needs this folder's uncommitted work), runs the task in its pane and prints a status line and its report as JSON; another \`run\` to the same name goes on in its session. \`codex-agent diff <name> | git apply\` brings its changes in, then \`codex-agent stop <name>\` and \`clean <name>\`. It has no network and commits nothing. At most 5 at once (the ChatGPT limit). **The ChatGPT limit comes first:** with under 10 % of the 5-hour limit left (the GPT limit box in herdr's sidebar) no Codex agent is started or given a task, and \`codex-agent\` refuses; Opus (this chat or a fork) does Astra's parts, and the share line says what really happened. Helpers still running when it nears 10 % hand their part over to Opus.
- **A fork** (Opus: Agent tool, subagent_type "fork", all calls in one message; it inherits this conversation, tools, skills and model) takes what needs the browser, the network or a server, a look at a page, or a security review. One that changes files gets isolation "worktree", which starts from origin's main branch: if the task builds on this chat's unsaved or unpushed work, tell it to first run \`git reset --hard <this chat's HEAD commit>\` there, then \`git -C <this chat's folder> diff HEAD | git apply\`, and copy new untracked files it needs.
- **Take each part in as it lands**: read every changed line, run its tests, then bring it in, while the others still work. A helper's "done" or a passing exit code is no proof. A helper whose base has moved gets the new work applied first.
- **The other model checks**: what Opus built, an Astra helper reviews before it goes out, and what Astra built, this chat checks. A review reports findings with how to see each happen; only what reproduces is fixed.
- This chat leads: it plans, briefs, waits for every agent, checks the combined result itself, and reports in Swedish what each did. The user's other rules apply to every agent. The first line names them: \`Agenter: +3 – 2 Astra: …, 1 Opus: …\`. Once they have started, show the user who does what in a table: one row per agent (Astra 1, Astra 2, Opus 1 …) with its part in plain Swedish; a part one model refused (Astra may refuse a security review) says so on its row, with who took it instead.`;

// A chat that stops while its agents still work shows as done in herdr, and the user then looks for something that is not there.
// So the chat waits for its own work, and every report says in one unmistakable line whether work is still going or all of it is done.
const STATUS = `Say unmistakably whether work is still going or everything is done:
- Do not end your reply while agents, test runs or other background work you started for the task are still going. Wait for them in the same turn, then report.
- If you write to the user while something is still going, the message begins with a \`diff\` code block holding one line: \`- PÅGÅENDE: <what is still running>\`. Such a message never says or suggests that the work is done.
- Only when everything is finished and checked, and nothing you started is still running, the final report begins with a \`diff\` code block holding one line: \`+ 100 % KLART: inget arbete pågår\`. Never write that line, or the word "klart", before that.
- When that final report ends a task that took 3 minutes or more (from the user's message that gave the task until this report, with every agent done, checked with \`date\`: a notification, an answer to your question or a comment from the user while the task runs does not restart it, so count from the arrival time of the message that gave the task, the earliest one since the last final report; near 3 minutes, or in doubt, count it as more), its very last lines are one more \`diff\` code block holding one line: \`+ KLART · Opus ~N % · Astra ~M % (uppskattning, uppdraget tog X min)\`, X being that whole time: your estimate of how much of the work this chat and its forks (Opus) did and how much Codex agents (Astra) did, together 100 %.`;

// Long reports drifted into Norwegian once (2026-12-21: "ikke", "feil", "funn" in a Swedish report), so every prompt says the language.
const LANGUAGE = `Write every message to the user in Swedish (svenska), from the first line to the last, however long the report and also right after reading English or Norwegian text. Never Norwegian or Danish: "ikke, feil, funn, rettet, hvert, kun, omtrent, bare, også" are Norwegian; Swedish says "inte, fel, fynd, rättat, varje, endast, ungefär, bara, också". Read a long report over once before sending it and put every Norwegian word into Swedish.`;

const FIRST_LINE = `Your very first output, before any tool call, is one line in Swedish: \`Agenter: +N – short reason\`, where N is the number of extra agents.`;

const CHOOSING = `Choose how many extra agents suit the task, counting what really runs in parallel and what the extra cost buys. Often no fork is needed: a small fix, one connected change, or changes to the same files. Astra's share (below) holds all the same. If you must ask the user something first, write \`Agenter: väljs efter dina svar\` instead, and choose after the answer.`;

const { COMMAND: COLOUR_COMMAND } = require('../theme/colours.js');

// Prompts the template's other commands, or Claude Code itself, handle: info, uppdatera, pause (and its forms), time, to do ...,
// do list, gör punkt N, projekt, nytt/öppna projekt <namn>, spara/hämta chattar, färg <namn>, tillval (and its
// forms), slash commands and ! commands.
const HANDLED_ELSEWHERE = [
  /^\s*(?:info|time|do[\s-]?list(?:an)?|uppdatera(?:\s+mallen)?|update)\s*[.!?]?\s*$/i,
  /^\s*pause(?:\s+(?:off|av|on|på|\d{1,3})\s*%?)?\s*[.!]?\s*$/i,
  /^\s*to[\s-]?do\b/i,
  /^\s*gör\s+punkt(?:en|erna)?\s+\d/i,
  /^\s*(?:projekt(?:en)?\s*[.!?]?\s*$|(?:nytt|öppna)\s+projekt\s)/i,
  COLOUR_COMMAND,
  /^\s*(?:spara|hämta)\s+(?:alla\s+)?chatt(?:ar|arna)?\s*[.!]?\s*$/i,
  /^\s*[/!]/,
];
const isHandledElsewhere = prompt => HANDLED_ELSEWHERE.some(pattern => pattern.test(prompt)) || tillval.parse(prompt) !== null;

function parseCommand(prompt) {
  const match = /^\s*agent\s+(rec|\d+)[:,.;]?(?:\s+[–-]?\s*([\s\S]*))?$/i.exec(prompt);
  if (!match) return null;
  const amount = match[1].toLowerCase();
  return { count: amount === 'rec' ? null : Number(amount), mission: (match[2] ?? '').trim() };
}

function amountRule(count) {
  if (count === null) return CHOOSING;
  if (count === 0) return 'The user chose no extra agents for this, so start none, Codex helpers included: that wins over Astra\'s share and the review rule below.';
  const noun = count === 1 ? '1 extra agent' : `${count} extra agents`;
  return `Start exactly ${noun}, Codex helpers and forks counted together: the user chose this number, so don't change it, and it wins over the share and the review rule below. If the task doesn't split into that many separate parts, give the extra ones other useful angles on it, such as testing or review.`;
}

function commandContext({ count, mission }) {
  const missionRule = mission
    ? 'The task is the text after the command.'
    : 'The message has no task, so it is the task this chat is working on or was last given. If there is none, ask what it is and start no agents.';
  return `The user used the "agent" command, an explicit request about parallel agents. If the words after "agent" only talk about an existing agent (such as "agent 2 verkar ha fastnat"), treat the message as a normal one instead.
${missionRule}
${amountRule(count)}
${FIRST_LINE}
${RUNNING}
${STATUS}
${LANGUAGE}`;
}

const DEFAULT_CONTEXT = `The user's standing rule, which is an explicit request for parallel agents when they help. If this message is only a question, an answer to your question, or a comment, reply as usual, with no extra agents and without the line below. If it asks for work, it is a task:
${CHOOSING}
${FIRST_LINE}
${RUNNING}
${STATUS}
${LANGUAGE}`;

// A notification that background work ended (an agent, a test run) also comes as a prompt, and so does an agent's own
// message (its final report, <agent-message>). It is no new task, so it gets no
// new arrival time: the task's time counts from the user's message that gave it, not from the last small part.
const isNotification = prompt => /^\s*(?:<task-notification>|\[SYSTEM NOTIFICATION|<agent-message[\s>])/.test(prompt);
const NOTIFICATION = 'This is a notification about background work, not a message from the user and not a new task: the task\'s time still counts from the user\'s message that gave it.' + ' ' + LANGUAGE;

// The user's messages in this chat are kept with the time each came (the newest few, from the last day), so a notification can
// name them again: after the conversation is compacted, the time of the message that gave the task may be gone from it.
const arrivalsDir = () => process.env.AGENT_ARRIVALS_DIR || path.join(process.env.HERDR_TEMPLATE_DATA || path.join(os.homedir(), '.claude', 'herdr-template'), 'arrivals');
const ARRIVALS_KEPT = 8;
const DAY_MS = 24 * 60 * 60 * 1000;
const arrivalsFile = sessionId => (/^[\w-]+$/.test(String(sessionId ?? '')) ? path.join(arrivalsDir(), `${sessionId}.json`) : null);

function readArrivals(sessionId, now = Date.now()) {
  try {
    const list = JSON.parse(fs.readFileSync(arrivalsFile(sessionId), 'utf8'));
    return Array.isArray(list) ? list.filter(at => Number.isFinite(at) && now - at < DAY_MS) : [];
  } catch { return []; }
}

function noteArrival(sessionId, now = Date.now()) {
  const file = arrivalsFile(sessionId);
  if (!file) return;
  fs.mkdirSync(arrivalsDir(), { recursive: true });
  fs.writeFileSync(`${file}.${process.pid}.tmp`, JSON.stringify([...readArrivals(sessionId, now), now].slice(-ARRIVALS_KEPT)));
  fs.renameSync(`${file}.${process.pid}.tmp`, file);
  try {
    for (const name of fs.readdirSync(arrivalsDir())) {
      const other = path.join(arrivalsDir(), name);
      if (now - fs.statSync(other).mtimeMs > 30 * DAY_MS) fs.rmSync(other, { force: true });
    }
  } catch { /* another chat took it */ }
}

function notificationContext(arrivals = []) {
  if (!arrivals.length) return NOTIFICATION;
  return `${NOTIFICATION} The user's latest messages in this chat came at ${arrivals.map(at => swedishTime(new Date(at))).join(', ')} (Swedish time, newest last).`;
}

function contextFor(prompt, arrivals = []) {
  if (process.env.TODO_WORKER || !prompt.trim() || isHandledElsewhere(prompt)) return null;
  if (isNotification(prompt)) return notificationContext(arrivals);
  const command = parseCommand(prompt);
  return `${command ? commandContext(command) : DEFAULT_CONTEXT}
${arrivedLine()}`;
}

// The time the message came, so the chat can tell whether the task took 3 minutes or more.
const swedishTime = date => date.toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit', second: '2-digit' });

function arrivedLine(now = new Date()) {
  return `This message came at ${swedishTime(now)} (Swedish time).`;
}

function runHook() {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  const prompt = input.prompt ?? '';
  const context = contextFor(prompt, readArrivals(input.session_id));
  if (!context) return;
  // Only the hook's own note: a failure to keep the time must never stop the message.
  if (!isNotification(prompt)) try { noteArrival(input.session_id); } catch { /* the time is still in the context */ }
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: context } }));
}

if (require.main === module) runHook();

module.exports = { parseCommand, commandContext, contextFor, arrivedLine, isHandledElsewhere, isNotification, notificationContext, readArrivals, noteArrival, DEFAULT_CONTEXT };
