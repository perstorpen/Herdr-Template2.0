// What the command and the server share.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const PORT = Number(process.env.PREV_PORT) || 4890;
export const DATA = process.env.PREV_DATA || path.join(os.homedir(), '.local', 'share', 'prev');
const HAR = path.dirname(fileURLToPath(import.meta.url));

/** Changes when the code does: the command then replaces the older server, an open window loads the new page, and an older helper leaves. */
export const kodVersion = () => {
  const h = crypto.createHash('sha256');
  const web = fs.readdirSync(path.join(HAR, 'web')).filter((f) => /\.(js|css|html)$/.test(f)).sort().map((f) => `web/${f}`);
  for (const f of ['server.mjs', 'lager.mjs', 'chatt.mjs', 'gemensamt.mjs', ...web, '../windows/fonster.ps1']) h.update(fs.readFileSync(path.join(HAR, f)));
  return h.digest('hex').slice(0, 12);
};

export function lasNyckel(skapa = false) {
  const f = path.join(DATA, 'nyckel');
  try { return fs.readFileSync(f, 'utf8').trim(); } catch (e) { if (!skapa || e.code !== 'ENOENT') throw e; }
  const n = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(f, n, { mode: 0o600, flag: 'wx' });
  return n;
}
