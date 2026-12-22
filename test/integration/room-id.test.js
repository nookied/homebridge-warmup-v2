// A per-room call with no room id is not a smaller request: where the document
// declares the id as optional, leaving it out reaches every room.

const { Warmup4IE } = require('../../src/lib/warmup4ie');
const { SimulatedWarmup } = require('../simulated-warmup');

const FIRST = 100001;
const SECOND = 100002;

const CALLS = [
  { method: 'setRoomOff', call: (client, id) => client.setRoomOff(id) },
  { method: 'setRoomAuto', call: (client, id) => client.setRoomAuto(id) },
  { method: 'setTargetTemperature', call: (client, id) => client.setTargetTemperature(id, 22) },
  { method: 'setRoomFixed', call: (client, id) => client.setRoomFixed(id, 22) },
  { method: 'setRoomChildLock', call: (client, id) => client.setRoomChildLock(id, true) },
  { method: 'setRoomStandbyBrightness', call: (client, id) => client.setRoomStandbyBrightness(id, 3) }
];
const NOT_ROOM_IDS = [undefined, null, NaN, 0, -1, 1.5, '100001'];

describe.each(CALLS)('$method', ({ call }) => {
  let warmup;
  let restoreFetch;
  let client;

  beforeEach(async () => {
    // One room held and one Off, so that any write to both would show.
    warmup = new SimulatedWarmup([
      { id: FIRST, runMode: 'fixed', roomMode: 'fixed', targetTemp: 210 },
      { id: SECOND, runMode: 'off', targetTemp: 0 }
    ]);
    restoreFetch = warmup.install();
    client = await new Promise((resolve, reject) => {
      const created = new Warmup4IE(
        { username: 'u', password: 'p', duration: 60 },
        (err) => (err ? reject(err) : resolve(created))
      );
    });
  });
  afterEach(() => restoreFetch());

  const rooms = () => [warmup.room(FIRST), warmup.room(SECOND)];

  test.each(NOT_ROOM_IDS)('with room id %p sends nothing and rejects', async (roomId) => {
    const before = rooms();

    const outcome = await call(client, roomId).then(() => 'accepted', (err) => err.message);

    expect(warmup.sent()).toEqual([]);
    expect(rooms()).toEqual(before);
    expect(outcome).toMatch(/no room id/);
  });

  test('with a room id writes to that room alone', async () => {
    const [, second] = rooms();

    await call(client, FIRST);

    expect(warmup.sent()).toHaveLength(1);
    expect(warmup.sent()[0].endsWith(` ${FIRST}`)).toBe(true);
    expect(warmup.room(SECOND)).toEqual(second);
  });
});
