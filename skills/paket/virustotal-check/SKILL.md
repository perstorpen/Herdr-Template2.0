---
name: virustotal-check
description: Verify anything downloaded (installer, archive, binary, script, non-registry package, model weights, firmware) with a SHA-256 check and VirusTotal before it is opened, run, installed or flashed.
---

# VirusTotal check for downloads

Rule: anything downloaded is verified with virustotal.com before it is used. This skill is the procedure. Nothing is run, installed, opened or flashed until step 6 gives the verdict OK.

## When it applies
Any downloaded installer, archive, binary, script, package from outside the normal registries (a release asset, a direct URL, a vendor SDK), model weights or checkpoints, and firmware. Packages from the normal registries (apt, PyPI, npm, crates) are covered by their own signed or hash-pinned index; use this skill on them only when something looks wrong or a human asks.

## Steps

1. **Quarantine download.** Put the file in its own new, empty folder (for example `downloads/<date>_<name>/`). Do not run, open, extract-and-run or double-click it. Note the source URL.
2. **Hash locally.** PowerShell: `Get-FileHash -Algorithm SHA256 <file>`. Linux/WSL/macOS: `sha256sum <file>`. Compare with the checksum the publisher gives (release page, `.sha256` file, package index, model hub) and verify a signature where one exists (Authenticode: `Get-AuthenticodeSignature`; GPG or minisign for tarballs). A mismatch means do not use, whatever VirusTotal says.
3. **Look the hash up.** Either open `https://www.virustotal.com/gui/file/<sha256>` in a browser, or call the API: `GET https://www.virustotal.com/api/v3/files/<sha256>` with header `x-apikey` taken from the user's own key, read from an environment variable (for example `VT_API_KEY`) or a key file only the user can read. Never print, log, paste or commit the key. A 404 means VirusTotal has never seen the file.
   - **Prove the lookup works.** Look up the EICAR test file hash (`275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f`) first. It must show many detections. If it shows 0 or an empty vendor panel, the page or API is not returning data (this has happened in automated browser sessions). Then no lookup in that session counts as evidence; use the API or ask a human to look.
   - The free API is rate limited (about 4 requests per minute). Wait between lookups and retry after a 429.
4. **Upload only if needed and allowed.** Upload only if the hash is unknown AND the file is public (a vendor or open-source release anyone can download) AND not confidential. Never upload company, customer or unreleased files, private firmware, recordings or data: uploads are visible to VirusTotal's community. If it is not clearly public, ask a human first. Via the API, `POST /api/v3/files` takes up to 32 MB; larger files go through `GET /api/v3/files/upload_url`. Poll the analysis until its status is `completed`.
5. **Read the result.** Record: malicious and suspicious counts over total engines, which vendors flag it and under what names, first-seen and last-analysed dates, signature/publisher, and whether file type and size match what you expect (a "PDF" that is an .exe is a fail).
6. **Give the verdict.**
   - **OK:** found or freshly scanned with 0 malicious and 0 suspicious, publisher checksum matches (or the source is official and hash-pinned), type/size/signature as expected.
   - **Do not use:** checksum mismatch, OR 3 or more engines flag it, OR any major engine (Microsoft, Kaspersky, ESET, Bitdefender, Symantec, Sophos, CrowdStrike, Trend Micro, McAfee, Malwarebytes, Google) names a malware family, OR type/signature is wrong. Do not argue it down; find another source.
   - **Ask a human:** 1 or 2 engines flag it, especially a single low-reputation engine with a generic label (Gen, Heur, ML, Suspicious, Unsafe). Do not use it meanwhile; prefer an alternative version or build from source. Also ask when the file is unknown to VirusTotal and there is no publisher checksum, when it is not clearly public, or when the lookup could not be proven (EICAR control failed).
   - **Unknown is not safe.** A new or rare file with 0 detections (or not found) proves nothing. It is acceptable only with a matching publisher checksum from an official source, or with a human's OK. Say so in the report.
7. **Record it.** Save the report next to the download (template below) and keep it with the project notes. Later work builds on the saved record.

## Large files (over VirusTotal's upload limit, for example model weights)
Do the hash lookup and the publisher or hub checksum comparison (for example the LFS sha256 on a model hub), and download only from the official source. Prefer safetensors, ONNX or GGUF over pickle formats (`.pt`, `.pth`, `.pkl`, `.npy` with objects), which can execute code on load; if a pickle is unavoidable, load it only with a restricted unpickler in an isolated environment and say so in the report. If VirusTotal does not know the hash, the verdict is "ask a human" unless the publisher checksum matched and the source is official. Never fall back to "upload it" for non-public weights.

## Never
- Run, install, open or flash the file before the verdict is OK.
- Disable or exclude antivirus, or turn off a Defender or SmartScreen check, to get a file through.
- Click through or bypass a browser, Defender or SmartScreen warning without a human deciding.
- Upload confidential files, or print, log or commit the API key.
- Treat a failed, empty or 0/0 lookup as a clean result.
- Install "just to test" outside an isolated machine or VM.

## Report template
```
VirusTotal check <YYYY-MM-DD HH:MM>
File:        <name>   Size: <bytes>
Source URL:  <url>
SHA-256:     <hash>
Publisher checksum/signature: <matches / mismatch / none published>
VT link:     https://www.virustotal.com/gui/file/<hash>
Result:      <malicious>/<engines> malicious, <suspicious> suspicious; flagged by: <vendor: name | none>
First seen / last analysed: <dates or "not in VT">
Uploaded:    <yes (public file) / no>   EICAR control: <ok / not run>
Verdict:     OK | DO NOT USE | ASK A HUMAN   Reason: <one line>
Decided by:  <agent or person>
```
