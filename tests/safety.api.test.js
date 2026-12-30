import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {startServer} from './server-helper.js';

const valid = {roomId: 1, owner: 'Nam', title: 'H��?p th��-', date: '2030-05-06', startTime: '09:00', endTime: '10:00'};

describe('Booking API safety', () => {
  let server;
  before(async () => {
    server = await startServer();
  });
  after(async () => {
    await server.stop();
  });

  const post = (body) => server.api('/api/bookings', {method: 'POST', body});

  it('rejects a title made of spaces only', async () => {
    assert.equal((await post(JSON.stringify({...valid, title: '   '}))).status, 400);
  });

  it('rejects a date that does not exist', async () => {
    assert.equal((await post(JSON.stringify({...valid, date: '2030-02-31'}))).status, 400);
  });

  it('rejects a room that does not exist', async () => {
    assert.equal((await post(JSON.stringify({...valid, roomId: 9999}))).status, 400);
  });

  it('moves a booking to a free time', async () => {
    assert.equal((await post(JSON.stringify({...valid, date: '2030-05-07'}))).status, 201);
    const list = (await server.api('/api/bookings')).body;
    const target = list.find((booking) => booking.date === '2030-05-07');
    const moved = await server.api(`/api/bookings/${target.id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({startTime: '09:30', endTime: '10:30'}),
    });
    assert.equal(moved.status, 200);
  });

  it('refuses to move a booking onto another one', async () => {
    await post(JSON.stringify({...valid, date: '2030-05-08'}));
    await post(JSON.stringify({...valid, date: '2030-05-08', startTime: '11:00', endTime: '12:00'}));
    const list = (await server.api('/api/bookings')).body;
    const second = list.find((booking) => booking.date === '2030-05-08' && booking.startTime === '11:00');
    const moved = await server.api(`/api/bookings/${second.id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({startTime: '09:30', endTime: '10:30'}),
    });
    assert.equal(moved.status, 409);
  });
});

describe('Booking API malformed input does not crash server', () => {
  let server;
  before(async () => {
    server = await startServer();
  });
  after(async () => {
    await server.stop();
  });

  const malformedBodies = [
    {name: 'malformed JSON', body: '{bad'},
    {name: 'empty body', body: ''},
    {name: 'null body', body: 'null'},
  ];
  const missingFieldBody = {name: 'missing fields object', body: '{"roomId":1}'};

  for (const {name, body} of [...malformedBodies, missingFieldBody]) {
    it(`POST /api/bookings returns 400 for ${name} and server stays alive`, async () => {
      const res = await server.api('/api/bookings', {method: 'POST', body});
      assert.equal(res.status, 400);
      assert.equal(typeof res.body.error, 'string');

      const health = await server.api('/api/health');
      assert.equal(health.status, 200);
      assert.equal(health.body.ok, true);
    });
  }

  for (const {name, body} of malformedBodies) {
    it(`PATCH /api/bookings/1/cancel returns 400 for ${name} and server stays alive`, async () => {
      const res = await server.api('/api/bookings/1/cancel', {method: 'PATCH', body});
      assert.equal(res.status, 400);
      assert.equal(typeof res.body.error, 'string');

      const health = await server.api('/api/health');
      assert.equal(health.status, 200);
      assert.equal(health.body.ok, true);
    });
  }

  it('POST /api/bookings/1/cancel returns 400 for malformed JSON and server stays alive', async () => {
    const res = await server.api('/api/bookings/1/cancel', {method: 'POST', body: '{bad'});
    assert.equal(res.status, 400);
    const health = await server.api('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.ok, true);
  });

  it('POST /api/bookings/1/cancel returns 400 for missing scope field and server stays alive', async () => {
    const res = await server.api('/api/bookings/1/cancel', {method: 'POST', body: '{"foo":1}'});
    assert.equal(res.status, 400);
    const health = await server.api('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.ok, true);
  });

  for (const {name, body} of malformedBodies) {
    it(`PATCH /api/bookings/1/reschedule returns 400 for ${name} and server stays alive`, async () => {
      const res = await server.api('/api/bookings/1/reschedule', {method: 'PATCH', body});
      assert.equal(res.status, 400);
      assert.equal(typeof res.body.error, 'string');
      const health = await server.api('/api/health');
      assert.equal(health.status, 200);
      assert.equal(health.body.ok, true);
    });
  }
});
