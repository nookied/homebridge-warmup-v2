// Guard for the two workflow files: only the step that publishes may publish,
// and every action is pinned to a commit.
//
// release.yml runs only when a tag is pushed, so nothing else would notice a
// slip in it before then. Both files are read as text, with comments removed
// first: they name several of the things that must not be set.

const fs = require('fs');
const path = require('path');

const FILES = ['release.yml', 'ci.yml'];

function read(file) {
  const text = fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', file), 'utf8');
  return text
    .split('\n')
    .map((line) => line.replace(/(^|\s)#.*$/, '').trimEnd())
    .join('\n');
}

const code = Object.fromEntries(FILES.map((file) => [file, read(file)]));

// The lines of one job: from its key under `jobs:` to the next one.
function job(text, name) {
  const lines = text.split('\n');
  const start = lines.indexOf(`  ${name}:`);
  if (start === -1) return '';
  const end = lines.findIndex((line, i) => i > start && /^ {0,2}\S/.test(line));
  return lines.slice(start, end === -1 ? lines.length : end).join('\n');
}

describe('workflow files', () => {
  test.each(FILES)('%s names every action by a 40-character commit', (file) => {
    const actions = [...code[file].matchAll(/^\s*(?:- )?uses:\s*(\S+)/gm)].map((match) => match[1]);
    expect(actions.length).toBeGreaterThan(0);
    expect(actions.filter((action) => !/@[0-9a-f]{40}$/.test(action))).toEqual([]);
  });

  test('only the publish job may ask for the publishing token', () => {
    const both = FILES.map((file) => code[file]).join('\n');
    expect(both.match(/id-token:\s*write/g)).toHaveLength(1);
    expect(job(code['release.yml'], 'publish')).toMatch(/id-token:\s*write/);
    // `write-all` grants it without naming it.
    expect(both).not.toMatch(/write-all/);
  });

  test('the publish job installs nothing, caches nothing and runs no npm script', () => {
    const publish = job(code['release.yml'], 'publish');
    expect(publish).toContain('npm publish');
    expect(publish).not.toMatch(/npm (ci|install|i|test|t|run)\b|\bnpx\b|^\s*cache:/m);
  });

  test('the one npm publish command runs no lifecycle script', () => {
    const commands = code['release.yml'].match(/npm publish.*$/gm);
    expect(commands).toHaveLength(1);
    expect(commands[0]).toContain('--ignore-scripts');
    expect(job(code['release.yml'], 'publish')).toContain(commands[0]);
  });

  test.each(FILES)('%s sets no registry-url and no environment, and never names latest', (file) => {
    expect(code[file]).not.toMatch(/registry-url/);
    expect(code[file]).not.toMatch(/\benvironment:/);
    expect(code[file]).not.toMatch(/--tag[\s=]+["']?latest/);
  });
});
