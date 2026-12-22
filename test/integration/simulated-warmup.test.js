// The simulated Warmup, driven through the real client with only `fetch`
// replaced. Later tests rest on it behaving as these say.

const { Warmup4IE } = require('../../src/lib/warmup4ie');
const { SimulatedWarmup } = require('../simulated-warmup');

const FIRST = 100001;
const SECOND = 100002;

describe('simulated Warmup', () => {
  let warmup;
  let restoreFetch;

  beforeEach(() => {
    jest.useFakeTimers();
    warmup = new SimulatedWarmup([{ id: FIRST }, { id: SECOND }]);
    restoreFetch = warmup.install();
  });
  afterEach(() => {
    restoreFetch();
    jest.useRealTimers();
  });

  const advance = (ms) => jest.advanceTimersByTimeAsync(ms);

  async function connect() {
    return new Promise((resolve, reject) => {
      const client = new Warmup4IE(
        { username: 'u', password: 'p', duration: 60 },
        (err) => (err ? reject(err) : resolve(client))
      );
    });
  }

  const readRoom = async (client, id) => (await client.getStatus()).find((room) => room.roomId === id);
  const modes = () => [warmup.room(FIRST).runMode, warmup.room(SECOND).runMode];

  test('the client logs in and reads the rooms', async () => {
    const client = await connect();

    expect(client.room[FIRST]).toMatchObject({
      roomName: `Room ${FIRST}`, runMode: 'schedule', targetTemp: 190, comfortTemp: 200, minTemp: 50, lock: false
    });
    expect(warmup.requests.map((request) => request.op)).toEqual(['login', 'query']);
  });

  test('each per-room write changes its own room, and is listed', async () => {
    const client = await connect();

    await client.setRoomFixed(FIRST, 22);
    expect(await readRoom(client, FIRST)).toMatchObject({ runMode: 'fixed', targetTemp: 220, fixedTemp: 220 });
    await client.setRoomOff(FIRST);
    expect(await readRoom(client, FIRST)).toMatchObject({ runMode: 'off', targetTemp: 0 });
    await client.setTargetTemperature(FIRST, 23);
    expect(await readRoom(client, FIRST)).toMatchObject({ runMode: 'override', overrideTemp: 230, overrideDur: 60 });
    await client.setRoomAuto(FIRST);
    expect(await readRoom(client, FIRST)).toMatchObject({ runMode: 'schedule', targetTemp: 190 });
    await client.setRoomChildLock(FIRST, true);
    expect(await readRoom(client, FIRST)).toMatchObject({ lock: true });

    expect(warmup.sent()).toEqual([
      `hold 22 ${FIRST}`, `off ${FIRST}`, `override 23 ${FIRST}`, `schedule ${FIRST}`, `lock ${FIRST}`
    ]);
    expect(warmup.room(SECOND)).toMatchObject({ runMode: 'schedule', lock: 0 });
  });

  test('a brightness write changes the screen level and leaves the lock alone', async () => {
    const client = await connect();
    await client.setRoomChildLock(FIRST, true);

    await client.setRoomStandbyBrightness(FIRST, 3);

    expect(await readRoom(client, FIRST)).toMatchObject({ lock: true, standbyBrightness: 3 });
    expect(warmup.sent()).toEqual([`lock ${FIRST}`, `screen 3 ${FIRST}`]);
    expect(warmup.room(SECOND).brightnessStdby).toBe(7);
  });

  test('the whole-house writes reach every room, and a cancelled Vacation gives back what was there', async () => {
    const client = await connect();
    await client.setRoomOff(SECOND);

    await client.setLocationFrost();
    expect(modes()).toEqual(['anti_frost', 'anti_frost']);
    await client.clearLocationFrost();
    expect(modes()).toEqual(['schedule', 'schedule']);

    await client.setRoomOff(SECOND);
    await client.setLocationHoliday();
    expect(modes()).toEqual(['holiday', 'holiday']);
    await client.clearLocationHoliday();
    expect(modes()).toEqual(['schedule', 'off']);

    expect(warmup.sent().filter((line) => line.endsWith('house'))).toEqual([
      'frost house', 'schedule house', 'holiday 5 house', 'cancel holiday house'
    ]);
  });

  test('a write without an optional room id reaches every room, and without a required one is refused', async () => {
    const client = await connect();
    // Straight to the transport: the client's own methods are what must not do this.
    await client._graphql('mutation DeviceOff($lid: Int!, $rid: Int) { deviceOff(lid: $lid, rid: $rid) }', { lid: 12345 });
    expect(modes()).toEqual(['off', 'off']);

    await expect(client._graphql(
      'mutation DeviceFixed($lid: Int!, $rid: Int!, $temperature: Int!) { deviceFixed(lid: $lid, rid: $rid, temperature: $temperature) }',
      { lid: 12345, temperature: 220 }
    )).rejects.toThrow('Variable "$rid" of required type "Int!" was not provided.');
    expect(modes()).toEqual(['off', 'off']);
  });

  test.each([
    { behaviour: { refuse: true }, error: 'Warmup GraphQL: Operation failed' },
    { behaviour: { http: 409 }, error: 'Warmup HTTP 409' },
    { behaviour: { drop: true }, error: 'Warmup network error: The operation was aborted due to timeout' }
  ])('a write can fail with $behaviour and leave the room alone', async ({ behaviour, error }) => {
    const client = await connect();
    warmup.next('deviceOff', behaviour);

    await expect(client.setRoomOff(FIRST)).rejects.toThrow(error);
    expect(warmup.room(FIRST).runMode).toBe('schedule');
  });

  test('a write can take effect without answering', async () => {
    const client = await connect();
    warmup.next('deviceOff', { lose: true });

    await expect(client.setRoomOff(FIRST)).rejects.toThrow(/Warmup network error: .*timeout/);
    expect(warmup.room(FIRST).runMode).toBe('off');
  });

  test('a write can be accepted and ignored, or answered false', async () => {
    const client = await connect();
    warmup.next('deviceOff', { ignore: true });
    await expect(client.setRoomOff(FIRST)).resolves.toEqual({ deviceOff: true });
    expect(warmup.room(FIRST).runMode).toBe('schedule');

    warmup.next('deviceOff', { answer: false });
    await expect(client.setRoomOff(FIRST)).resolves.toEqual({ deviceOff: false });
  });

  test('a change can show in readings later than it happened', async () => {
    const client = await connect();
    warmup.next('deviceOff', { showAfter: 1500 });
    await client.setRoomOff(FIRST);

    expect(warmup.room(FIRST).runMode).toBe('off');
    await advance(1499);
    expect((await readRoom(client, FIRST)).runMode).toBe('schedule');
    await advance(1);
    expect((await readRoom(client, FIRST)).runMode).toBe('off');
  });

  test('a later change is not undone when an earlier one shows late', async () => {
    const client = await connect();
    warmup.next('deviceOff', { showAfter: 3000 });
    await client.setRoomOff(FIRST);
    await client.setRoomFixed(FIRST, 22);

    await advance(5000);
    expect((await readRoom(client, FIRST)).runMode).toBe('fixed');
  });

  test('a request can arrive late, and an answer can come late', async () => {
    const client = await connect();
    warmup.next('deviceOff', { arriveAfter: 2000, answerAfter: 3000 });
    let answered = false;
    const written = client.setRoomOff(FIRST).then(() => { answered = true; });

    await advance(1999);
    expect(warmup.room(FIRST).runMode).toBe('schedule');
    await advance(1);
    expect(warmup.room(FIRST).runMode).toBe('off');
    expect(answered).toBe(false);
    await advance(3000);
    await written;
    expect(answered).toBe(true);
  });

  test('a request can be held until the test releases it', async () => {
    const client = await connect();
    const gate = warmup.hold('deviceOff');
    const written = client.setRoomOff(FIRST);

    await advance(60000);
    expect(warmup.room(FIRST).runMode).toBe('schedule');
    gate.release();
    await written;
    expect(warmup.room(FIRST).runMode).toBe('off');
  });

  test('rooms can be changed, added and removed from outside', async () => {
    const client = await connect();

    warmup.apply('deviceOff', { rid: FIRST });
    warmup.change(SECOND, { runMode: null });
    warmup.add({ id: 100003, hasThermostat: false });
    expect((await client.getStatus()).map((room) => [room.roomId, room.runMode, room.hasThermostat])).toEqual([
      [FIRST, 'off', true], [SECOND, null, true], [100003, 'schedule', false]
    ]);

    warmup.remove(FIRST);
    warmup.remove(SECOND);
    warmup.remove(100003);
    await expect(client.getStatus()).resolves.toEqual([]);

    warmup.noLocation = true;
    await expect(client.getStatus()).rejects.toThrow('No locations on Warmup account.');
    expect(warmup.sent()).toEqual([]);
  });

  test('an override runs out, back to the schedule', async () => {
    const client = await connect();
    await client.setTargetTemperature(FIRST, 23);

    await advance(60 * 60000 - 1);
    expect((await readRoom(client, FIRST)).runMode).toBe('override');
    await advance(1);
    expect(await readRoom(client, FIRST)).toMatchObject({ runMode: 'schedule', targetTemp: 190, overrideTemp: 0 });
  });

  test('a login can be refused, with the code for wrong credentials', async () => {
    warmup.next('login', { refuse: true });

    await expect(connect()).rejects.toThrow('Warmup API: invalid email or password (errorCode 101)');
    expect(warmup.count('query')).toBe(0);
  });

  test('a standing behaviour can depend on the request, and can be ended', async () => {
    const client = await connect();
    warmup.always('*', ({ variables }) => (variables.rid === SECOND ? { refuse: 'busy' } : null));

    await client.setRoomOff(FIRST);
    await expect(client.setRoomOff(SECOND)).rejects.toThrow('Warmup GraphQL: busy');
    warmup.always('*', null);
    await client.setRoomOff(SECOND);
    expect(modes()).toEqual(['off', 'off']);
  });
});
