// The Windows side seen from WSL: opens the window on the laptop's screen and makes the shortcut. The work is done by
// windows/fonster.ps1 and windows/genvag.ps1; see docs/teknik.md, "The window".
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WINDOWS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'windows');
const POWERSHELL = '/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';

const kor = (program, args, ms) => new Promise((klar) => {
  execFile(program, args, { timeout: ms, encoding: 'utf8', maxBuffer: 1 << 20 }, (fel, ut, err) => klar({ fel, ut, err }));
});

async function windowsSokvag(p) {
  const { fel, ut } = await kor('wslpath', ['-w', p], 5000);
  if (fel) throw new Error(`Hittar inte Windows-sökvägen till ${p}.`);
  return ut.trim();
}

// Runs one of our PowerShell scripts and gives back the JSON it prints. Never throws: { ok:false, fel } instead.
async function skript(namn, args, { powershell = POWERSHELL, ms = 60000 } = {}) {
  if (!fs.existsSync(powershell)) return { ok: false, fel: 'Windows PowerShell hittades inte. PreV behöver köras i WSL på en Windows-dator.' };
  let fil;
  try { fil = await windowsSokvag(path.join(WINDOWS, namn)); } catch (e) { return { ok: false, fel: e.message }; }
  const { fel, ut, err } = await kor(powershell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', fil, ...args], ms);
  const rad = String(ut || '').split(/\r?\n/).reverse().find((r) => r.startsWith('{'));
  if (rad) { try { return JSON.parse(rad); } catch { /* falls through to the error */ } }
  const orsak = fel?.killed ? 'Windows svarade inte i tid.' : String(err || fel?.message || 'inget svar').trim().split('\n')[0];
  return { ok: false, fel: `Windows kunde inte nås: ${orsak}` };
}

// Only our own server's address may be opened. It ends up in a Windows command line, so it is written out anew by URL.
export function kontrolleraAdress(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(u.hostname) || u.username || u.password) return null;
  return u.href.replace(/"/g, '%22');
}

export function fonsterArgument(url, { fonsterTitel = 'PreV', profil, edge, vaxla, nyckelfil, version } = {}) {
  const args = ['-Url', url, '-Titel', fonsterTitel];
  if (profil) args.push('-Profil', profil);
  if (edge) args.push('-Edge', edge);
  if (vaxla) args.push('-Vaxla');
  if (nyckelfil && version) args.push('-Nyckelfil', nyckelfil, '-Version', version);
  return args;
}

// Opens the window, or brings the open one forward, without taking the keyboard. With `vaxla` a window that is seen is minimised
// instead: { minimerat: true }.
// `nyckelfil` (the server's key file, a path here) and `version` leave a helper behind that does it quicker the next time.
// `profil` (a Windows folder), `edge` and `powershell` are for tests.
export async function oppnaFonster(url, val = {}) {
  const adress = kontrolleraAdress(url);
  if (!adress) return { ok: false, nytt: false, skarm: 'annan', fel: `Fönstret öppnar bara PreV:s egen adress, inte ${url}` };
  const nyckelfil = val.nyckelfil && await windowsSokvag(val.nyckelfil).catch(() => null);
  return { nytt: false, skarm: 'annan', ...await skript('fonster.ps1', fonsterArgument(adress, { ...val, nyckelfil }), val) };
}

// Puts "PreV" on the desktop (or in `mapp`, a Windows folder). It runs `kommando` in WSL and shows no black window.
export async function skapaGenvag({ mapp, ikonmapp, kommando = 'prev --oppna --vanta', powershell } = {}) {
  // a Swedish WSL name would do too; the name is read from the path Windows uses for this Linux
  let distro, ikon;
  try {
    distro = (await windowsSokvag('/')).split('\\').filter(Boolean)[1];
    ikon = await windowsSokvag(path.join(WINDOWS, 'prev.ico'));
  } catch (e) { return { ok: false, fel: e.message }; }
  const args = ['-Distro', distro, '-Kommando', kommando, '-Ikon', ikon];
  if (mapp) args.push('-Mapp', mapp);
  if (ikonmapp) args.push('-Ikonmapp', ikonmapp);
  return skript('genvag.ps1', args, { powershell });
}

// The opposite, and Edge's folder for the window with it (`rot`, `mapp`: Windows folders, for tests).
export async function taBortGenvag({ mapp, rot, powershell } = {}) {
  return skript('ta-bort.ps1', [...(mapp ? ['-Mapp', mapp] : []), ...(rot ? ['-Rot', rot] : [])], { powershell });
}
