'use strict';
// Active chats, their Claude and Codex helpers, and commands still running after a turn.

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const DATA_DIR = process.env.HERDR_TEMPLATE_DATA || path.join(os.homedir(), '.claude', 'herdr-template');

function optional(read, fallback) {
  try { return read(); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return fallback;
  }
}

function foregroundProcesses(paneId) {
  const response = JSON.parse(execFileSync(process.env.HERDR_BIN_PATH || 'herdr', ['pane', 'process-info', '--pane', paneId],
    { encoding: 'utf8', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] }));
  const result = response.result ?? response;
  const info = result.process_info ?? result;
  return info.foreground_processes;
}

function foregroundClaude(paneId) {
  return foregroundProcesses(paneId).find(p => p.name === 'claude')?.pid;
}

// A child may belong to any thread of the Claude process.
function claudeShells(pid) {
  const children = new Set();
  for (const task of fs.readdirSync(`/proc/${pid}/task`)) {
    const text = optional(() => fs.readFileSync(`/proc/${pid}/task/${task}/children`, 'utf8'), '');
    for (const child of text.split(/\s+/)) if (child) children.add(child);
  }
  return [...children].map(child => optional(() => fs.readFileSync(`/proc/${child}/cmdline`, 'utf8'), '').split('\0').join(' ').trim())
    .filter(Boolean);
}

function isJob(command) {
  // Match the Bash tool wrapper. Other children can mention the snapshot directory too.
  if (!/^(?:\S+\/)?(?:bash|zsh|sh)\s+-\w*c\s+/.test(command)) return false;
  const wrapper = command.match(/\bsource\s+[^\n]*?\/shell-snapshots\/.*?\beval\s+['"]?\s*/s);
  if (!wrapper) return false;
  // A helper launch counts as Astra. Its name can also occur in ordinary command arguments.
  const script = command.slice(wrapper.index + wrapper[0].length);
  return !/(?:^|&&|\|\||[;\n])\s*(?:\S+\/)?codex-agent\s+run(?=\s|$)/.test(script);
}

function countJobs(pane, claudePid, chatShells) {
  try {
    const pid = claudePid(pane);
    return pid ? chatShells(pid).filter(isJob).length : 0;
  } catch {
    return 0; // A missing or unreadable process affects only this pane.
  }
}

function isCodex(process) {
  if (Array.isArray(process)) {
    if (!process.length) throw Error('Missing foreground process');
    return process.some(isCodex);
  }
  if (!process?.name) throw Error('Missing foreground process');
  if (process.name !== 'node') return process.name === 'codex';
  const command = process.argv ?? process.cmdline ?? process.command_line ?? process.args ?? process.command;
  // herdr names a process without its arguments: a node beside the codex it started is not Codex itself.
  if (!command) return false;
  const args = Array.isArray(command) ? command : command.trim().split(/\s+/);
  const script = path.basename(args[0]) === 'node' ? args[1] : args[0];
  return ['codex', 'codex.js'].includes(path.basename(script ?? ''));
}

let ticksPerSecond;
function linuxStartMs(pid) {
  ticksPerSecond ??= Number(execFileSync('getconf', ['CLK_TCK'], { encoding: 'utf8' }));
  const boot = fs.readFileSync('/proc/stat', 'utf8').match(/^btime (\d+)/m)[1];
  const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
  // Field 2 (comm) can itself contain spaces and closing parentheses.
  const fields = stat.slice(stat.lastIndexOf(')') + 1).trim().split(/\s+/);
  return 1000 * (Number(boot) + Number(fields[22 - 3]) / ticksPerSecond);
}

const tailBytes = 2 * 1024 * 1024;
function transcriptTail(file, readText) {
  if (readText !== fs.readFileSync) return readText(file, 'utf8').slice(-tailBytes);
  const fd = fs.openSync(file, 'r');
  try {
    const { size } = fs.fstatSync(fd);
    const bytes = Buffer.alloc(Math.min(size, tailBytes));
    const length = fs.readSync(fd, bytes, 0, bytes.length, size - bytes.length);
    return bytes.toString('utf8', 0, length);
  } finally {
    fs.closeSync(fd);
  }
}

// Index completions and the latest assistant model in one pass per file.
function scanTranscript(file, readText, ended) {
  const tail = optional(() => transcriptTail(file, readText), '');
  let model;
  for (const line of tail.split('\n')) {
    if (!line.includes('tool_use_id') && !line.includes('<task-notification>') && !line.includes('"model"')) continue;
    let row;
    try { row = JSON.parse(line); } catch { continue; } // Tail may start or end mid-record.
    if (row?.type === 'assistant' && row.message?.model) model = row.message.model;
    if (row?.type !== 'user') continue;
    const content = row.message?.content;
    for (const block of Array.isArray(content) ? content : [content]) {
      if (block?.type === 'tool_result') ended.results.add(block.tool_use_id);
      const text = typeof block === 'string' ? block : block?.type === 'text' && block.text;
      if (typeof text !== 'string' || !text.startsWith('<task-notification>')) continue;
      const notification = text.split('</task-notification>', 1)[0];
      const id = notification.match(/<tool-use-id>([^<]+)<\/tool-use-id>/)?.[1];
      const status = notification.match(/<status>([^<]+)<\/status>/)?.[1].trim();
      if (id && status && status !== 'running') ended.notified.add(id);
    }
  }
  return model;
}

function countClaude(chat, panes, projects, { listDir, readText, statMs, claudePid, processStartMs }) {
  let earliest;
  for (const project of projects) {
    const base = path.join(project, chat.sessionId);
    const dir = path.join(base, 'subagents');
    const names = optional(() => listDir(dir), []);
    const pending = [];
    for (const name of names) {
      if (!name.endsWith('.meta.json')) continue;
      const file = path.join(dir, name);
      const raw = optional(() => readText(file, 'utf8'));
      let meta;
      try { meta = JSON.parse(raw); } catch { continue; }
      if (!meta || meta.finished === true || !meta.toolUseId) continue;
      // Only resolve process starts when a helper could still be active.
      earliest ??= Math.min(...panes.map(pane => {
        const pid = claudePid(pane);
        if (!pid) throw Error('Missing Claude process');
        const start = processStartMs(pid);
        if (!Number.isFinite(start)) throw Error('Missing Claude start time');
        return start;
      }));
      if (optional(() => statMs(file)) >= earliest) {
        pending.push({ meta, transcript: name.replace(/\.meta\.json$/, '.jsonl') });
      }
    }
    if (!pending.length) continue;
    const ended = { results: new Set(), notified: new Set() };
    const chatModel = scanTranscript(base + '.jsonl', readText, ended);
    const models = new Map();
    for (const name of names) {
      if (name.startsWith('agent-') && name.endsWith('.jsonl')) {
        models.set(name, scanTranscript(path.join(dir, name), readText, ended));
      }
    }
    for (const { meta, transcript } of pending) {
      // A background agent answers its tool call immediately on launch.
      if ((meta.requestShape === 'background' ? ended.notified : ended.results).has(meta.toolUseId)) continue;
      const model = models.get(transcript) ?? (meta.model === 'inherit' ? chatModel : meta.model);
      if (String(model).includes('opus')) chat.opus++;
      else chat.otherClaude++;
    }
  }
}

function collect(options) {
  try { return collectState(options); } catch { return null; }
}

function collectState({
  snapshot, codexState = {}, now = Date.now(),
  claudeDir = path.join(os.homedir(), '.claude'),
  codexRunsDir = path.join(DATA_DIR, 'codex-runs'),
  claudePid = foregroundClaude, paneProcess = foregroundProcesses, processStartMs = linuxStartMs, chatShells = claudeShells,
  readText = fs.readFileSync, listDir = fs.readdirSync,
  statMs = file => fs.statSync(file).mtimeMs,
} = {}) {
  if (!Array.isArray(snapshot?.agents)) return null;
  if (!codexState || typeof codexState !== 'object' || Array.isArray(codexState)) return null;
  const tabs = new Map((snapshot.tabs ?? []).map(t => [t.tab_id, t.label]));
  const workspaces = new Map((snapshot.workspaces ?? []).map(w => [w.workspace_id, w.label]));
  const agents = new Map(snapshot.agents.map(a => [a.pane_id, a]));
  const panes = new Map((snapshot.panes ?? snapshot.agents).map(p => [p.pane_id, p.workspace_id]));
  const helpers = Object.entries(codexState).filter(([name, h]) => !name.startsWith('_') && h?.pane && !h.stopped);
  const helperPanes = new Set(helpers.map(([, h]) => h.pane));
  const busy = a => ['working', 'blocked'].includes(a?.agent_status);
  const sessions = new Map();
  const owners = new Map();
  const candidates = [];

  for (const a of snapshot.agents) {
    const sessionId = a.agent_session?.value || null;
    if (a.agent !== 'claude' && (a.agent !== 'codex' || helperPanes.has(a.pane_id))) continue;
    const hasSession = a.agent === 'claude' && typeof sessionId === 'string' && sessionId !== '';
    const existing = hasSession && sessions.get(sessionId);
    const chat = existing?.chat ?? { kind: a.agent, sessionId, opus: 0, otherClaude: 0, astra: 0, jobs: 0 };
    if (!existing) candidates.push(chat);
    if (!existing || (!chat.busy && busy(a))) {
      Object.assign(chat, {
        paneId: a.pane_id, tabId: a.tab_id, tab: tabs.get(a.tab_id) ?? '',
        workspaceId: a.workspace_id, workspace: workspaces.get(a.workspace_id) ?? '',
        status: a.agent_status ?? 'unknown', busy: busy(a),
      });
    }
    owners.set(a.pane_id, chat);
    if (hasSession) {
      const session = existing ?? { chat, panes: [] };
      session.panes.push(a.pane_id);
      sessions.set(sessionId, session);
    }
  }

  const root = path.join(claudeDir, 'projects');
  const projects = sessions.size ? optional(() => listDir(root), []).map(name => path.join(root, name)) : [];
  for (const { chat, panes } of sessions.values()) {
    countClaude(chat, panes, projects, { listDir, readText, statMs, claudePid, processStartMs });
  }
  // Pane processes are available even when herdr has no session ID for the chat.
  for (const [pane, chat] of owners) {
    if (chat.kind === 'claude' && !chat.busy) chat.jobs += countJobs(pane, claudePid, chatShells);
  }

  const unowned = { astra: 0, bySpace: {} };   // helpers whose chat is not known, and the space each one's pane is in
  for (const [name, h] of helpers) {
    if (h.mode === 'exec') {
      if (!panes.has(h.pane)) continue;
      const exit = path.join(codexRunsDir, name, 'exit');
      if (optional(() => statMs(exit)) != null) continue;
      if (!isCodex(paneProcess(h.pane))) continue;
    } else {
      const agent = agents.get(h.pane);
      if (agent?.agent !== 'codex' || !busy(agent)) continue;
    }
    const owner = owners.get(h.owner_pane);
    (owner ?? unowned).astra++;
    if (!owner) {
      const space = panes.get(h.pane) ?? agents.get(h.pane)?.workspace_id;
      unowned.bySpace[space] = (unowned.bySpace[space] ?? 0) + 1;
    }
  }

  const chats = candidates.filter(c => c.busy || c.opus || c.otherClaude || c.astra || c.jobs);
  const totals = { chats: chats.length, opus: 0, otherClaude: 0, astra: unowned.astra, jobs: 0 };
  for (const chat of chats) {
    totals.opus += chat.opus;
    totals.otherClaude += chat.otherClaude;
    totals.astra += chat.astra;
    totals.jobs += chat.jobs;
  }
  return { chats, totals, unowned };
}

module.exports = { collect, DATA_DIR, claudeShells, isJob };
