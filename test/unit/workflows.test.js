// Guard for the two workflow files: only the step that publishes may publish,
// and every action is pinned to a commit.
//
// release.yml runs only when a tag is pushed, so nothing else would notice a
// slip in it before then. What stands before its jobs, and its `publish` and
// `release` jobs, are therefore held to the exact text below.
//
// A CHANGE TO ANY OF THOSE IN release.yml HAS TO BE MADE HERE TOO, on purpose.
// Comments, blank lines and commit ids are not compared, so rewording a comment
// or moving a pin needs no change here.

const fs = require('fs');
const path = require('path');

const HEAD = `name: Release
on:
  push:
    tags:
      - 'v*'
permissions: {}
jobs:
`;

const PUBLISH = `  publish:
    needs: test
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@<commit>
        with:
          persist-credentials: false
      - uses: actions/setup-node@<commit>
        with:
          node-version: lts/*
          package-manager-cache: false
      - name: Verify tag matches package.json version
        run: |
          TAG="\${GITHUB_REF#refs/tags/v}"
          PKG=$(node -p "require('./package.json').version")
          if [ "$TAG" != "$PKG" ]; then
            echo "::error::Tag v$TAG does not match package.json version $PKG"
            exit 1
          fi
          echo "Tag and package.json version both: $PKG"
      - name: Verify npm supports trusted publishing
        run: |
          echo "node $(node --version), npm $(npm --version)"
          node -e '
            const need = [11, 5, 1];
            const got = process.argv[1].split(".").map(Number);
            const ok = got[0] > need[0] ||
              (got[0] === need[0] && (got[1] > need[1] ||
                (got[1] === need[1] && got[2] >= need[2])));
            if (!ok) {
              console.error(\`::error::npm \${process.argv[1]} is too old for trusted publishing (need >= 11.5.1). Pin node-version, or add a corepack/npm upgrade step.\`);
              process.exit(1);
            }
          ' "$(npm --version)"
      - name: Ensure no stale npm auth blocks the OIDC exchange
        run: |
          NPMRC="$(npm config get userconfig)"
          if [ -f "$NPMRC" ] && grep -q '_authToken' "$NPMRC"; then
            echo "Removing _authToken line from $NPMRC"
            sed -i '/_authToken/d' "$NPMRC"
          else
            echo "No _authToken in $NPMRC — nothing to do"
          fi
      - name: Publish to npm
        run: npm publish --access public --ignore-scripts \${{ contains(github.ref_name, '-') && '--tag beta' || '' }}`;

const RELEASE = `  release:
    needs: publish
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@<commit>
        with:
          persist-credentials: false
      - name: Create GitHub Release
        uses: softprops/action-gh-release@<commit>
        with:
          tag_name: \${{ github.ref_name }}
          name: \${{ github.ref_name }}
          generate_release_notes: true
          body_path: CHANGELOG.md
          draft: false
          prerelease: \${{ contains(github.ref_name, '-') }}
        env:
          GITHUB_TOKEN: \${{ secrets.GITHUB_TOKEN }}`;

const FILES = ['release.yml', 'ci.yml'];

// A workflow file without its comments and blank lines.
function read(file) {
  const text = fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', file), 'utf8');
  return text
    .split('\n')
    .map((line) => line.replace(/(^|\s)#.*$/, '').trimEnd())
    .filter(Boolean)
    .join('\n');
}

const code = Object.fromEntries(FILES.map((file) => [file, read(file)]));

// release.yml taken apart: what stands before the jobs, and one text per job.
// The last job runs to the end of the file, so nothing can follow it unseen.
const jobsAt = code['release.yml'].indexOf('\njobs:\n') + '\njobs:\n'.length;
const head = code['release.yml'].slice(0, jobsAt);
const body = code['release.yml'].slice(jobsAt);
const jobs = body.split(/\n(?= {2}\S)/);
const job = (name) => jobs.find((text) => text.startsWith(`  ${name}:\n`)) ?? '';

// Every `permissions` key in a text, with the lines under it.
function rights(text) {
  return [...text.matchAll(/^( *)permissions:.*(?:\n\1 .*)*/gm)].map((match) => match[0]);
}

describe('workflow files', () => {
  test.each(FILES)('%s names every action by a 40-character commit', (file) => {
    const actions = [...code[file].matchAll(/^\s*(?:- )?uses:\s*(\S+)/gm)].map((match) => match[1]);
    expect(actions.length).toBeGreaterThan(0);
    expect(actions.filter((action) => !/@[0-9a-f]{40}$/.test(action))).toEqual([]);
  });

  test.each(FILES)('%s sets no registry-url and no environment, and never names latest', (file) => {
    expect(code[file]).not.toMatch(/registry-url/);
    expect(code[file]).not.toMatch(/\benvironment:/);
    expect(code[file]).not.toMatch(/--tag[\s=]+["']?latest/);
  });

  test('release.yml grants nothing by itself and has exactly its three jobs', () => {
    expect(head).toBe(HEAD);
    expect(jobs.map((text) => text.split('\n')[0])).toEqual(['  test:', '  publish:', '  release:']);
    // Nothing stands at the top level after the jobs.
    expect(body).not.toMatch(/^\S/m);
  });

  test.each([
    ['publish', PUBLISH],
    ['release', RELEASE],
  ])('the %s job of release.yml is exactly the text above', (name, expected) => {
    expect(job(name).replace(/@[0-9a-f]{40}\b/g, '@<commit>')).toBe(expected);
  });

  test('the test job and ci.yml may only read', () => {
    expect(rights(job('test'))).toEqual(['    permissions:\n      contents: read']);
    expect(rights(code['ci.yml'])).toEqual(['permissions:\n  contents: read']);
  });
});
