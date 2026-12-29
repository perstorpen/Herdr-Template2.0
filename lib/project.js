'use strict';
// The project a folder belongs to: the git repository's top folder, else the folder itself. A link to a folder is that folder.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

function projectOf(dir) {
  let folder = path.resolve(dir || process.cwd());
  try { folder = fs.realpathSync(folder); } catch { /* not there: as it was given */ }
  const git = spawnSync('git', ['-C', folder, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  return git.status === 0 && git.stdout.trim() ? git.stdout.trim() : folder;
}

module.exports = { projectOf };
