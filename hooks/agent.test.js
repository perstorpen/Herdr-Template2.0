'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync } = require('child_process');
const { parseCommand, commandContext, contextFor, arrivedLine, DEFAULT_CONTEXT } = require('./agent.js');

const withoutTime = context => context.replace(/\nThis message came at \d\d:\d\d:\d\d \(Swedish time\)\.$/, '');

const runHook = (prompt, env = {}) =>
  spawnSync(process.execPath, [path.join(__dirname, 'agent.js')], {
    input: JSON.stringify({ prompt }),
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });

test('reads the number of extra agents and the task', () => {
  assert.deepStrictEqual(parseCommand('agent 2'), { count: 2, mission: '' });
  assert.deepStrictEqual(parseCommand('agent 0 fixa detta'), { count: 0, mission: 'fixa detta' });
  assert.deepStrictEqual(parseCommand('Agent 12 fixa bilderna'), { count: 12, mission: 'fixa bilderna' });
  assert.deepStrictEqual(parseCommand(' agent 3: granska koden\noch testa\n'), { count: 3, mission: 'granska koden\noch testa' });
});

test('reads "rec" as the chat choosing the number', () => {
  assert.deepStrictEqual(parseCommand('agent rec'), { count: null, mission: '' });
  assert.deepStrictEqual(parseCommand('AGENT REC, gör en stor granskning'), { count: null, mission: 'gör en stor granskning' });
});

test('other prompts are not the command', () => {
  for (const prompt of ['agent', 'agent 2x', 'agent 2.5 fixa', 'agent recept', 'agentur 2', 'hej agent 2', 'agenter 2', '']) {
    assert.strictEqual(parseCommand(prompt), null, prompt);
  }
});

test('asks for exactly the number the user gave', () => {
  assert.match(commandContext({ count: 2, mission: 'x' }), /Start exactly 2 extra agents/);
  assert.match(commandContext({ count: 1, mission: 'x' }), /Start exactly 1 extra agent, /);
  assert.match(commandContext({ count: 0, mission: 'x' }), /start none, Codex helpers included: that wins over Astra's share/);
  assert.match(commandContext({ count: 2, mission: 'x' }), /Codex helpers and forks counted together.*wins over the share/);
});

test('"rec" leaves the number to the chat', () => {
  const context = commandContext({ count: null, mission: 'x' });
  assert.match(context, /Choose how many/);
  assert.doesNotMatch(context, /Start exactly/);
});

test('without a task it uses the chat\'s task, or asks', () => {
  assert.match(commandContext({ count: 2, mission: '' }), /has no task.*If there is none, ask/s);
  assert.match(commandContext({ count: 2, mission: 'x' }), /text after the command/);
});

test('a normal message gets the standing rule, and questions are left out by it', () => {
  assert.strictEqual(withoutTime(contextFor('fixa knappen på startsidan')), DEFAULT_CONTEXT);
  assert.strictEqual(withoutTime(contextFor('vad gör den här knappen?')), DEFAULT_CONTEXT);
  assert.match(DEFAULT_CONTEXT, /only a question, an answer to your question, or a comment/);
  assert.match(DEFAULT_CONTEXT, /Choose how many/);
});

test('every way of starting agents asks for the visible first line and the same way of running them', () => {
  for (const context of [DEFAULT_CONTEXT, commandContext({ count: 2, mission: 'x' }), commandContext({ count: null, mission: '' })]) {
    assert.match(context, /very first output, before any tool call/);
    assert.match(context, /`Agenter: \+N – short reason`/);
    assert.match(context, /subagent_type "fork"/);
    assert.match(context, /isolation "worktree"/);
    assert.match(context, /Astra does about half the work.*codex-agent run <name> @<brief file>/s);
    // the lead's way of working: plan, brief with what done means, take parts in as they land, the other model checks
    assert.match(context, /Plan first.*one owner for each file/s);
    assert.match(context, /what done means/);
    assert.match(context, /Take each part in as it lands/);
    assert.match(context, /The other model checks/);
    assert.match(context, /git -C <this chat's folder> diff HEAD \| git apply/);
    // the chat waits for its own work and says in one line whether work is going or all of it is done
    assert.match(context, /Do not end your reply while agents, test runs or other background work/);
    assert.match(context, /`- PÅGÅENDE: <what is still running>`/);
    assert.match(context, /`\+ 100 % KLART: inget arbete pågår`/);
    assert.match(context, /3 minutes or more.*in doubt, count it as more.*`\+ KLART · Opus ~N % · Astra ~M %/s);
  }
});

test('every context says when the message came, in Swedish time', () => {
  for (const prompt of ['fixa knappen', 'agent 2 fixa bilderna', 'agent rec']) {
    assert.match(contextFor(prompt), /\nThis message came at \d\d:\d\d:\d\d \(Swedish time\)\.$/);
  }
  assert.strictEqual(arrivedLine(new Date('2026-12-18T09:05:07Z')), 'This message came at 10:05:07 (Swedish time).');
});

test('stays out of prompts that are handled elsewhere', () => {
  for (const prompt of ['info', 'Info.', 'time', ' TIME\n', 'pause', 'pause 90', 'pause 90%', 'Pause off', 'pause av', 'pause on', 'do list', 'Do-list.',
    'gör punkt 3', 'Gör punkterna 2 och 4', '/compact', '!ls', 'to do köp lödtenn', 'todo köp lödtenn', '', '  ']) {
    assert.strictEqual(contextFor(prompt), null, prompt);
  }
  for (const prompt of ['time the upload and report it', 'info om knappen behövs', 'pausa agenterna', 'save', 'deploy']) {
    assert.strictEqual(withoutTime(contextFor(prompt)), DEFAULT_CONTEXT, prompt);
  }
});

test('the hook adds the instructions and keeps the prompt going', () => {
  for (const prompt of ['agent 2 fixa bilderna', 'fixa bilderna']) {
    const run = runHook(prompt);
    assert.strictEqual(run.status, 0);
    const answer = JSON.parse(run.stdout);
    assert.strictEqual(answer.hookSpecificOutput.hookEventName, 'UserPromptSubmit');
    assert.match(answer.hookSpecificOutput.additionalContext, /Agenter: \+N/);
    assert.strictEqual(answer.continue, undefined);
  }
});

test('the hook prints nothing for info, or inside the to do list\'s own model call', () => {
  assert.strictEqual(runHook('info').stdout, '');
  assert.strictEqual(runHook('fixa bilderna', { TODO_WORKER: '1' }).stdout, '');
});

test('the update command is left to its own hook', () => {
  const { isHandledElsewhere } = require('./agent.js');
  for (const prompt of ['uppdatera', 'Uppdatera mallen', 'update']) assert.ok(isHandledElsewhere(prompt), prompt);
  assert.ok(!isHandledElsewhere('uppdatera sidan med nya färger'));
  assert.ok(!isHandledElsewhere('kontroll genomgång'), 'the walkthrough is work, so the chat may choose agents');
  for (const prompt of ['nytt projekt kundportal', 'Öppna projekt kod', 'projekt', 'spara chattar', 'Hämta chattarna.']) {
    assert.ok(isHandledElsewhere(prompt), prompt);
  }
  for (const prompt of ['tillval', 'Tillval prev', 'tillval ta bort prev']) assert.ok(isHandledElsewhere(prompt), prompt);
  assert.ok(!isHandledElsewhere('jag vill ha tillvalet prev'));
  assert.ok(!isHandledElsewhere('vilket projekt ska vi börja med'));
  assert.ok(!isHandledElsewhere('spara chattarna i en mapp och förklara hur'));
});

test('a notification about background work gets no new arrival time, and the time counts from the task message', () => {
  const { isNotification } = require('./agent.js');
  for (const prompt of ['<task-notification>\n<task-id>x</task-id>\n<status>completed</status>', '[SYSTEM NOTIFICATION - NOT USER INPUT] done', '<agent-message from="a77">\n[Subagent hand-back] klar']) {
    assert.ok(isNotification(prompt));
    const context = contextFor(prompt);
    assert.doesNotMatch(context, /This message came at/);
    assert.match(context, /not a new task: the task's time still counts from the user's message that gave it/);
  }
  assert.ok(!isNotification('fixa knappen'));
  assert.match(contextFor('fixa knappen'), /from the user's message that gave the task until this report, with every agent done.*does not restart it/s);
});

test('only a notification at the very start of the prompt counts as one', () => {
  const { isNotification } = require('./agent.js');
  assert.ok(!isNotification('agent 0 förklara <task-notification> i loggen'));
  assert.ok(!isNotification('Debug [SYSTEM NOTIFICATION in logs'));
  assert.match(contextFor('agent 0 förklara <task-notification> i loggen'), /This message came at/);
});

test('the user\'s message times are kept per chat, and a notification names them again', () => {
  const fs = require('fs');
  const os = require('os');
  const { notificationContext, readArrivals, noteArrival } = require('./agent.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arrivals-'));
  const env = { AGENT_ARRIVALS_DIR: dir };
  const hook = (prompt, sessionId) => spawnSync(process.execPath, [path.join(__dirname, 'agent.js')], {
    input: JSON.stringify({ prompt, session_id: sessionId }), encoding: 'utf8', env: { ...process.env, ...env },
  });
  try {
    assert.match(notificationContext([Date.parse('2026-12-18T09:27:57Z'), Date.parse('2026-12-18T09:40:00Z')]),
      /The user's latest messages in this chat came at 10:27:57, 10:40:00 \(Swedish time, newest last\)\.$/);
    assert.doesNotMatch(notificationContext([]), /latest messages/);
    hook('fixa knappen', 'chat-a');
    hook('<task-notification>\n<status>completed</status>', 'chat-a');
    hook('info', 'chat-a');
    const answer = JSON.parse(hook('<task-notification>\n<status>completed</status>', 'chat-a').stdout);
    assert.match(answer.hookSpecificOutput.additionalContext, /latest messages in this chat came at \d\d:\d\d:\d\d \(Swedish time/);
    process.env.AGENT_ARRIVALS_DIR = dir;
    assert.strictEqual(readArrivals('chat-a').length, 1, 'notifications and commands are not the user\'s task messages');
    assert.deepStrictEqual(readArrivals('chat-b'), []);
    const now = Date.now();
    for (let i = 0; i < 12; i += 1) noteArrival('chat-c', now - (12 - i) * 1000);
    assert.strictEqual(readArrivals('chat-c').length, 8);
    noteArrival('../bad', now);
    assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['chat-a.json', 'chat-c.json']);
    assert.deepStrictEqual(readArrivals('chat-c', now + 25 * 60 * 60 * 1000), [], 'a message from more than a day ago is left out');
  } finally {
    delete process.env.AGENT_ARRIVALS_DIR;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('every prompt and every notification says to write in Swedish, never Norwegian', () => {
  for (const prompt of ['fixa knappen', 'vad gör den här?', 'agent 2 fixa knappen', '<task-notification>klar</task-notification>']) {
    const context = contextFor(prompt);
    assert.match(context, /in Swedish \(svenska\), from the first line to the last/, prompt);
    assert.match(context, /Never Norwegian or Danish/, prompt);
  }
});
