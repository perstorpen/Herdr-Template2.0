'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { recolour, recolourConfig, recover, reloadIn, windows, backgroundCode } = require('./theme.js');

const temporary = text => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'theme-test-')), 'config.toml');
  fs.writeFileSync(file, text);
  return file;
};
const alone = file => assert.deepStrictEqual(fs.readdirSync(path.dirname(file)), ['config.toml']);

test('blue turns red as light as it was; green, orange and yellow stay', () => {
  assert.strictEqual(recolour('#5b9cff', 0), '#ff5b5b');
  assert.strictEqual(recolour('#0d1526', 0), '#260d0d');
  for (const kept of ['#46c37b', '#ff8050', '#f5b53f', '#f26b3a', '#ffffff']) assert.strictEqual(recolour(kept, 0), kept);
});

test('an agent that waits or is done never has the theme\'s own colour', () => {
  assert.strictEqual(recolour('#ff786b', 0), '#ffd23f');
  assert.strictEqual(recolour('#ff786b', 130), '#ff786b');
  assert.strictEqual(recolour('#46c37b', 130), '#5b9cff');
  assert.strictEqual(recolour('#46c37b', 0), '#46c37b');
});

test('the real config keeps no blue, and its comments are left', () => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'config', 'herdr-config.toml'), 'utf8');
  const red = recolourConfig(text, 0);
  for (const blue of ['#5b9cff', '#4cc2ff', '#0d1526', '#38bdf8']) assert.ok(!red.includes(blue), blue);
  assert.strictEqual(red.split('\n').length, text.split('\n').length);
  assert.strictEqual(recolourConfig('# a "#5b9cff"', 0), '# a "#5b9cff"');
});

test('backgrounds are very dark grey, and the lines stay red', () => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'config', 'herdr-config.toml'), 'utf8');
  const colours = Object.fromEntries([...recolourConfig(text, 0).matchAll(/^(\w+) = "#(\w{6})"/gm)].map(([, key, hex]) => [key, hex.match(/../g).map(part => parseInt(part, 16))]));
  for (const key of ['sidebar_bg', 'panel_bg', 'active_row_bg', 'selection_bg', 'surface0', 'surface1']) {
    const [r, g, b] = colours[key];
    assert.ok(r === g && g === b && r < 0x30, `${key} ${colours[key]}`);
  }
  for (const key of ['surface_dim', 'accent']) assert.ok(colours[key][0] > 2 * colours[key][1], `${key} ${colours[key]}`);
});

test('herdr reads the red config and the file is the blue one again, also when herdr fails', async () => {
  const file = temporary('accent = "#5b9cff"\n');
  let read;
  await reloadIn(0, { config: file, hold: 1, reload: async () => { read = fs.readFileSync(file, 'utf8'); } });
  assert.strictEqual(read, 'accent = "#ff5b5b"\n');
  assert.strictEqual(fs.readFileSync(file, 'utf8'), 'accent = "#5b9cff"\n');
  alone(file);
  await assert.rejects(reloadIn(0, { config: file, hold: 1, reload: async () => { throw new Error('no'); } }));
  assert.strictEqual(fs.readFileSync(file, 'utf8'), 'accent = "#5b9cff"\n');
  alone(file);
});

test('a change someone makes while herdr reads is kept', async () => {
  const file = temporary('accent = "#5b9cff"\n');
  await reloadIn(0, { config: file, hold: 1, reload: async () => fs.writeFileSync(file, 'new\n') });
  assert.strictEqual(fs.readFileSync(file, 'utf8'), 'new\n');
  alone(file);
});

test('a crash in between is put right, also one before the red text was in place, and a newer change is never undone', () => {
  const blue = 'accent = "#5b9cff"\n';
  const file = temporary(recolourConfig(blue, 0));
  const crash = () => fs.writeFileSync(`${file}.theme-base`, blue);
  crash();
  assert.ok(recover(file));
  assert.strictEqual(fs.readFileSync(file, 'utf8'), blue);
  fs.linkSync(file, `${file}.theme-base`);
  recover(file);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), blue);
  alone(file);
  crash();
  fs.writeFileSync(file, 'changed since\n');
  recover(file);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), 'changed since\n');
  alone(file);
  crash();
  fs.rmSync(file);
  recover(file);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), blue);
  alone(file);
});

test('the terminal gets its own background back in a blue space', () => {
  assert.strictEqual(backgroundCode(0), '\x1b]11;#101010\x1b\\');
  assert.strictEqual(backgroundCode(null), '\x1b]111\x1b\\');
});

test('two sessions never change the config at once, and a lock left by a crash is taken over', async () => {
  const file = temporary('accent = "#5b9cff"\n');
  const read = [];
  const reload = async () => { read.push(fs.readFileSync(file, 'utf8')); };
  await Promise.all([reloadIn(0, { config: file, hold: 20, reload }), reloadIn(130, { config: file, hold: 20, reload }), reloadIn(null, { config: file, reload })]);
  assert.deepStrictEqual(read.map(text => text.slice(10, 17)), ['#ff5b5b', '#5bff76', '#5b9cff']);
  alone(file);
  fs.mkdirSync(`${file}.theme-lock`);
  fs.utimesSync(`${file}.theme-lock`, 1, 1);
  await reloadIn(0, { config: file, hold: 1, reload });
  assert.strictEqual(read.length, 4);
  alone(file);
});

test('the windows are those of this session, not another\'s, a command\'s or the server\'s', () => {
  const proc = fs.mkdtempSync(path.join(os.tmpdir(), 'theme-test-'));
  const add = (pid, args, home = os.homedir()) => {
    fs.mkdirSync(path.join(proc, pid, 'fd'), { recursive: true });
    fs.writeFileSync(path.join(proc, pid, 'comm'), 'herdr\n');
    fs.writeFileSync(path.join(proc, pid, 'cmdline'), ['herdr', ...args, ''].join('\0'));
    fs.writeFileSync(path.join(proc, pid, 'environ'), `HOME=${home}\0`);
    fs.symlinkSync(`/dev/pts/${pid}`, path.join(proc, pid, 'fd', '1'));
  };
  add('1', ['--session', 'kod']);
  add('2', ['--session', 'annat']);
  add('3', ['--session', 'kod', 'tab', 'list']);
  add('4', ['server']);
  add('5', ['--session', 'kod'], '/home/annan');
  assert.deepStrictEqual(windows(proc, 'kod'), { 1: '/dev/pts/1' });
});
