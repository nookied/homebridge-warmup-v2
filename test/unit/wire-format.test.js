// Wire-format builders: each `setX(...)` method must produce the expected
// GraphQL mutation + variables. Verified against the schema dump at
// jondarrer/warmup-api/warmup-schema.graphql (M3, v3.0.0).

const { Warmup4IE } = require('../../src/lib/warmup4ie');
const { stubGraphQLClient } = require('../helpers');

// The room query in full. What it asks of `parameters` depends on a setting.
const roomQuery = (parameters) => `
  query OwnedAndRooms {
    user {
      owned {
        id
        name
        rooms {
          id
          roomName
          runMode
          roomMode
          targetTemp
          currentTemp
          mainTemp
          mainLabel
          secondaryTemp
          secondaryLabel
          overrideDur
          overrideTemp
          fixedTemp
          comfortTemp
          energy
          cost
          total
          thermostat4ies {
            deviceSN
            heatingTarget
            appFw
            wifiFw
            airTemp
            floor1Temp
            floor2Temp
            minTemp
            maxTemp
            lastPoll
            isFaultAir
            isFaultFloor1
            isFaultFloor2
            parameters { ${parameters} }
          }
        }
      }
    }
  }
`.trim();

describe('GraphQL wire-format builders', () => {
  describe('setRoomOff', () => {
    test('uses the deviceOff mutation with lid and rid (per-room hard off)', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.setRoomOff(123);

      expect(captured).toHaveLength(1);
      expect(captured[0].query).toMatch(/mutation DeviceOff/);
      expect(captured[0].query).toMatch(/deviceOff\(lid: \$lid, rid: \$rid\)/);
      expect(captured[0].variables).toEqual({ lid: 12345, rid: 123 });
    });

    test('rid is the per-room id (regression sentinel: v2 used location-wide setModes)', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.setRoomOff(999);
      // v3 unlock: rid is set, so only that room turns off — not the whole location
      expect(captured[0].variables.rid).toBe(999);
    });
  });

  describe('setTargetTemperature', () => {
    test('uses deviceOverride with temperature×10 and minutes (no HH:MM until)', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      client._duration = 90;

      await client.setTargetTemperature(456, 21.5);

      expect(captured[0].query).toMatch(/mutation DeviceOverride/);
      expect(captured[0].variables).toEqual({
        lid: 12345,
        rid: 456,
        temperature: 215,
        minutes: 90
      });
    });

    test('temperatures are scaled by 10 (HomeKit decimal °C → Warmup integer tenths)', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.setTargetTemperature(1, 18);
      await client.setTargetTemperature(1, 22.5);
      await client.setTargetTemperature(1, 5);
      await client.setTargetTemperature(1, 19.9);

      expect(captured[0].variables.temperature).toBe(180);
      expect(captured[1].variables.temperature).toBe(225);
      expect(captured[2].variables.temperature).toBe(50);
      expect(captured[3].variables.temperature).toBe(199);
    });

    test('rejects non-numeric target temperatures before hitting GraphQL', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await expect(client.setTargetTemperature(1, 'not-a-number')).rejects.toThrow(/Invalid target temperature/);
      expect(captured).toHaveLength(0);
    });

    test('duration is sent verbatim as minutes (regression sentinel: v2 had UTC HH:MM bug)', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      client._duration = 60;
      await client.setTargetTemperature(1, 20);
      expect(captured[0].variables.minutes).toBe(60);

      client._duration = 30;
      await client.setTargetTemperature(1, 20);
      expect(captured[1].variables.minutes).toBe(30);
    });
  });

  describe('setRoomAuto', () => {
    test('uses deviceProgram mutation with lid and rid', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.setRoomAuto(789);

      expect(captured[0].query).toMatch(/mutation DeviceProgram\b/);
      expect(captured[0].query).toMatch(/deviceProgram\(lid: \$lid, rid: \$rid\)/);
      expect(captured[0].variables).toEqual({ lid: 12345, rid: 789 });
    });
  });

  describe('location-wide mode mutations (M6 batch 4)', () => {
    test('setLocationFrost: deviceFrost(lid) without rid', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.setLocationFrost();

      expect(captured[0].query).toMatch(/mutation DeviceFrostAll/);
      expect(captured[0].query).toMatch(/deviceFrost\(lid: \$lid\)/);
      expect(captured[0].variables).toEqual({ lid: 12345 });
    });

    test('clearLocationFrost: deviceProgram(lid) without rid (resume schedule)', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.clearLocationFrost();

      expect(captured[0].query).toMatch(/mutation DeviceProgramAll/);
      expect(captured[0].variables).toEqual({ lid: 12345 });
    });

    test('setLocationHoliday: deviceHoliday with default 5°C × 365 days', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.setLocationHoliday();

      expect(captured[0].query).toMatch(/mutation DeviceHoliday/);
      const v = captured[0].variables;
      expect(v.lid).toBe(12345);
      expect(v.temperature).toBe(50);  // 5°C × 10
      expect(v.days).toBe(365);
      expect(v.start).toMatch(/^\d{4}-\d{2}-\d{2} 00:00:00$/);
      expect(v.end).toMatch(/^\d{4}-\d{2}-\d{2} 23:59:59$/);
    });

    test('setLocationHoliday with explicit temperature + days args', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.setLocationHoliday(8, 14);

      const v = captured[0].variables;
      expect(v.temperature).toBe(80);
      expect(v.days).toBe(14);
    });

    test('clearLocationHoliday: cancelHoliday(lid)', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.clearLocationHoliday();

      expect(captured[0].query).toMatch(/mutation CancelHoliday/);
      expect(captured[0].variables).toEqual({ lid: 12345 });
    });
  });

  describe('child lock (M6 batch 5)', () => {
    test('setRoomChildLock(roomId, true) sends deviceAdvanced(lock: true)', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.setRoomChildLock(123, true);

      expect(captured[0].query).toMatch(/mutation DeviceAdvancedLock/);
      expect(captured[0].query).toMatch(/deviceAdvanced\(lid: \$lid, rid: \$rid, lock: \$lock\)/);
      expect(captured[0].variables).toEqual({ lid: 12345, rid: 123, lock: true });
    });

    test('setRoomChildLock(roomId, false) sends lock: false', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.setRoomChildLock(456, false);

      expect(captured[0].variables).toEqual({ lid: 12345, rid: 456, lock: false });
    });

    test('setRoomChildLock coerces truthy/falsy values to Boolean', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.setRoomChildLock(1, 1);
      await client.setRoomChildLock(1, 0);
      await client.setRoomChildLock(1, null);
      await client.setRoomChildLock(1, 'on');

      expect(captured[0].variables.lock).toBe(true);
      expect(captured[1].variables.lock).toBe(false);
      expect(captured[2].variables.lock).toBe(false);
      expect(captured[3].variables.lock).toBe(true);
    });

    test('the lock query selects a field of the Room that deviceAdvanced returns', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.setRoomChildLock(123, true);

      // The whole document, because the stub accepts any query: without the
      // `{ id }` sub-selection Warmup rejects the request.
      expect(captured[0].query).toBe(
        'mutation DeviceAdvancedLock($lid: Int!, $rid: Int!, $lock: Boolean!) { deviceAdvanced(lid: $lid, rid: $rid, lock: $lock) { id } }'
      );
    });
  });

  describe('setRoomFixed (permanent hold)', () => {
    test('sends exactly the deviceFixed document, with the temperature in tenths', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.setRoomFixed(456, 21.5);

      expect(captured).toEqual([{
        query: 'mutation DeviceFixed($lid: Int!, $rid: Int!, $temperature: Int!) '
          + '{ deviceFixed(lid: $lid, rid: $rid, temperature: $temperature) }',
        variables: { lid: 12345, rid: 456, temperature: 215 }
      }]);
    });

    // An id that is left out means every room in the location.
    test.each([undefined, null, NaN])('sends nothing when the room id is %s', async (roomId) => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await expect(client.setRoomFixed(roomId, 21)).rejects.toThrow(/room id/);
      expect(captured).toHaveLength(0);
    });

    test('rejects a non-numeric temperature before hitting GraphQL', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await expect(client.setRoomFixed(1, 'warm')).rejects.toThrow(/Invalid target temperature/);
      expect(captured).toHaveLength(0);
    });

    test('leaves the last known room snapshot alone', async () => {
      const { client } = stubGraphQLClient(Warmup4IE);
      client.room[456] = { roomId: 456, runMode: 'schedule', targetTemp: 200 };
      await client.setRoomFixed(456, 21);
      expect(client.room[456]).toEqual({ roomId: 456, runMode: 'schedule', targetTemp: 200 });
    });
  });

  describe('standby brightness', () => {
    test('sends exactly the deviceAdvanced document, with the level as it is', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await client.setRoomStandbyBrightness(456, 7);

      expect(captured).toEqual([{
        query: 'mutation DeviceAdvancedStandby($lid: Int!, $rid: Int!, $value: Int!) '
          + '{ deviceAdvanced(lid: $lid, rid: $rid, brightnessStandby: $value) { id } }',
        variables: { lid: 12345, rid: 456, value: 7 }
      }]);
    });

    // An id that is left out means every room in the location.
    test.each([undefined, null, NaN])('sends nothing when the room id is %s', async (roomId) => {
      const { client, captured } = stubGraphQLClient(Warmup4IE);
      await expect(client.setRoomStandbyBrightness(roomId, 7)).rejects.toThrow(/room id/);
      expect(captured).toHaveLength(0);
    });

    // Warmup reads it as `brightnessStdby` and writes it as `brightnessStandby`.
    test('the room query asks for it under parameters, by its name for reading', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE, { graphqlResponse: { user: { owned: [{ id: 1 }] } } });
      client._enableScreenBrightness = true;
      await client.getStatus();
      expect(captured[0].query).toContain('parameters { outputStatus lock brightnessStdby }');
      expect(captured[0].query).not.toContain('brightnessStandby');
    });

    // Asked for only with the Screen light on, as an account that refused the
    // field would lose every poll.
    test.each([
      { options: {}, parameters: 'outputStatus lock' },
      { options: { enableScreenBrightness: false }, parameters: 'outputStatus lock' },
      { options: { enableScreenBrightness: true }, parameters: 'outputStatus lock brightnessStdby' }
    ])('with options $options the whole room query is as written', async ({ options, parameters }) => {
      const client = new Warmup4IE(options);
      const sent = [];
      client._graphql = async (query) => {
        sent.push(query);
        return { user: { owned: [{ id: 1 }] } };
      };

      await client.getStatus();

      expect(sent).toEqual([roomQuery(parameters)]);
    });

    // Level 0 is a level; an absent one must not become it.
    test.each([
      { parameters: { brightnessStdby: 4 }, expected: 4 },
      { parameters: { brightnessStdby: 0 }, expected: 0 },
      { parameters: { brightnessStdby: null }, expected: null },
      { parameters: {}, expected: null },
      { parameters: null, expected: null }
    ])('parameters $parameters is normalized to $expected', async ({ parameters, expected }) => {
      const graphqlResponse = { user: { owned: [{ id: 1, rooms: [{ id: 1, thermostat4ies: [{ parameters }] }] }] } };
      const { client } = stubGraphQLClient(Warmup4IE, { graphqlResponse });
      const [room] = await client.getStatus();
      expect(room.standbyBrightness).toBe(expected);
    });
  });

  describe('comfort temperature', () => {
    const payload = (fields) => ({ user: { owned: [{ id: 12345, rooms: [{ id: 1, ...fields }] }] } });

    test('is asked for on each room', async () => {
      const { client, captured } = stubGraphQLClient(Warmup4IE, { graphqlResponse: payload({}) });
      await client.getStatus();
      // On `Room`, ahead of the thermostat selection.
      expect(captured[0].query).toMatch(/rooms \{[^{}]*\bcomfortTemp\b[^{}]*thermostat4ies/);
    });

    test.each([
      { fields: { comfortTemp: 200 }, expected: 200 },
      { fields: { comfortTemp: '195' }, expected: 195 },
      { fields: { comfortTemp: null }, expected: null },
      { fields: {}, expected: null }
    ])('$fields is normalized to $expected', async ({ fields, expected }) => {
      const { client } = stubGraphQLClient(Warmup4IE, { graphqlResponse: payload(fields) });
      const [room] = await client.getStatus();
      expect(room.comfortTemp).toBe(expected);
    });
  });

  describe('write cache behaviour', () => {
    test('setRoomOff preserves the last known room snapshot until the next poll', async () => {
      const { client } = stubGraphQLClient(Warmup4IE);
      client.room[123] = { roomId: 123, runMode: 'schedule' };
      await client.setRoomOff(123);
      expect(client.room[123]).toEqual({ roomId: 123, runMode: 'schedule' });
    });

    test('setTargetTemperature preserves the last known room snapshot until the next poll', async () => {
      const { client } = stubGraphQLClient(Warmup4IE);
      client.room[456] = { roomId: 456, runMode: 'schedule', targetTemp: 200 };
      await client.setTargetTemperature(456, 21);
      expect(client.room[456]).toEqual({ roomId: 456, runMode: 'schedule', targetTemp: 200 });
    });

    test('setRoomAuto preserves the last known room snapshot until the next poll', async () => {
      const { client } = stubGraphQLClient(Warmup4IE);
      client.room[789] = { roomId: 789, runMode: 'fixed' };
      await client.setRoomAuto(789);
      expect(client.room[789]).toEqual({ roomId: 789, runMode: 'fixed' });
    });
  });
});
