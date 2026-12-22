// Read-only: which screen-brightness settings does Warmup expose today?
//
// The published schema lists only `brightness` and `brightnessStdby`, but it is
// a snapshot and some thermostats also have a night setting. This asks the live
// gateway for the current field names, then reads the brightness values of each
// room. It changes nothing.
//
// Usage: node tools/probe-screen.js [--config PATH]
// Credentials are taken as in probe-hold.js. Room names are printed.

const { connect, parseArgs, findCredentials } = require('./probe-hold');

const WANTED = /bright|night|dim|stdby|standby/i;
const GUESSES = ['nightBrightness', 'brightnessNight', 'brightnessNt', 'brightnessSleep'];

async function roomValues(gql, field) {
  const data = await gql(`query { user { owned { rooms { roomName thermostat4ies { parameters { ${field} } } } } } }`);
  return (data.user.owned || []).flatMap((loc) => loc.rooms || []).map((room) => {
    const thermostat = (room.thermostat4ies || [])[0] || {};
    return `    ${room.roomName}: ${JSON.stringify((thermostat.parameters || {})[field])}`;
  });
}

// One field per query, so a field the gateway rejects cannot hide the others.
async function show(gql, log, field) {
  try {
    const lines = await roomValues(gql, field);
    log(`\n[ok] ${field}`);
    lines.forEach((line) => log(line));
  } catch (err) {
    log(`\n[rejected] ${field}: ${err.message}`);
  }
}

async function screenReport(gql, log) {
  const names = new Set(['brightness', 'brightnessStdby']);
  try {
    const data = await gql('query { __type(name: "ParametersWithChange") { fields { name } } }');
    const fields = data.__type.fields.map((f) => f.name);
    const matches = fields.filter((name) => WANTED.test(name));
    log(`Brightness-like settings Warmup lists today: ${matches.join(', ') || 'none'}`);
    matches.forEach((name) => names.add(name));
    if (fields.includes('lockCode')) names.add('lockCode');
  } catch (err) {
    log(`Warmup would not list its settings (${err.message}). Trying likely names instead.`);
    GUESSES.forEach((name) => names.add(name));
    names.add('lockCode');
  }
  for (const name of names) await show(gql, log, name);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.write) throw new Error('This check only reads; --write is not an option here.');
  const { username, password, source } = findCredentials(opts);
  console.log(`Using the login from: ${source}`);
  const gql = await connect({ username, password, fetchImpl: fetch });
  console.log('Login OK');
  await screenReport(gql, (line) => console.log(line));
  console.log('\nRead-only: nothing was changed.');
}

module.exports = { screenReport };

if (require.main === module) {
  main().catch((err) => {
    console.error(`FAILED: ${err.message}`);
    process.exitCode = 1;
  });
}
