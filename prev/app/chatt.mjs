// The way back to the chat: an answer given in PreV goes in as a message in the pane that asked, through herdr.
import { execFile } from 'node:child_process';
import { VisaFel } from './lager.mjs';

const BORTA = 'Chatten som frågade är inte öppen längre. Skriv ditt val i en chatt i stället.';

const herdr = (chatt, args) => new Promise((klar) => {
  const env = { ...process.env, ...(chatt.socket ? { HERDR_SOCKET_PATH: chatt.socket } : {}) };
  execFile(chatt.herdr || 'herdr', args, { env, timeout: 10e3, encoding: 'utf8' }, (fel, ut, err) => {
    for (const s of [ut, err]) { try { return klar(JSON.parse(s)); } catch { /* not that one */ } }
    klar(fel ? { error: { code: fel.code === 'ENOENT' ? 'saknas' : 'fel', message: String(err || fel.message).trim().split('\n')[0] } } : { result: {} });
  });
});

/** Who sits in a pane now: { agent, session, terminal }, or null. Codex has no session in herdr. */
export async function iRutan(chatt) {
  const a = (await herdr(chatt, ['agent', 'get', chatt.ruta])).result?.agent;
  return a ? { agent: a.agent, session: a.agent_session?.value || null, terminal: a.terminal_id || null } : null;
}

/** One line without control characters: it is typed into a terminal. */
export const enRad = (s, max = 2000) => String(s ?? '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export const meddelande = (fraga, val, kommentar) => `Mitt val i PreV på frågan "${enRad(fraga.text, 300)}": ${enRad(val, 100)}.${kommentar ? ` Kommentar: ${kommentar}` : ''}`;

/** Sends the text, or says in Swedish why it did not go. A pane where another chat sits now gets nothing. */
export async function tillChatten(chatt, text) {
  const nu = await iRutan(chatt);
  if (!nu || nu.agent !== chatt.agent || ['session', 'terminal'].some((k) => chatt[k] && nu[k] !== chatt[k])) throw new VisaFel(BORTA);
  const { error } = await herdr(chatt, ['agent', 'prompt', chatt.ruta, text]);
  if (!error) return;
  if (error.code === 'agent_blocked') throw new VisaFel('Chatten väntar på ditt svar om något annat. Svara där först och tryck på Skicka igen.');
  throw new VisaFel(error.code === 'agent_not_found' ? BORTA : `Valet kom inte fram: ${error.message}`);
}
