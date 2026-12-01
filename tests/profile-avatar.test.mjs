import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';

const photo = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAwADADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCVACQAAAAAAAAAAAAAAAA//9k=';

test('a chat profile supports a friend, a normalized photo, and resetting to initials', async t => {
  const app = createApp({ dbPath: ':memory:' });
  const { port } = await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const origin = `http://127.0.0.1:${port}`;
  async function request(path, cookie, body, method = body ? 'POST' : 'GET') {
    return fetch(`${origin}/api${path}`, {
      method,
      headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { Origin: origin, 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  async function account(username) {
    const response = await request('/auth/register', '', { username, displayName: username, password: 'Local-test-only-2026!' });
    assert.equal(response.status, 200);
    return { cookie: response.headers.get('set-cookie').split(';')[0], user: (await response.json()).user };
  }
  const owner = await account('avatarauthor');
  const guest = await account('avatarreader');
  const outsider = await account('avatarother');

  const set = data => request('/profile/avatar', owner.cookie, data, 'PATCH');
  const friend = await set({ kind: 'friend', key: 'heukgit' });
  assert.equal(friend.status, 200);
  assert.deepEqual((await friend.json()).user.avatar, { kind: 'friend', key: 'heukgit' });
  assert.deepEqual((await (await request('/session', owner.cookie)).json()).user.avatar, { kind: 'friend', key: 'heukgit' });
  assert.equal((await set({ kind: 'friend', key: 'not-a-friend' })).status, 400);

  const roomResult = await request('/rooms', owner.cookie, { name: 'Photo group', visibility: 'invite-only' });
  assert.equal(roomResult.status, 200);
  const roomId = (await roomResult.json()).room.id;
  assert.equal((await request(`/rooms/${roomId}/invitations`, owner.cookie, { username: guest.user.username })).status, 200);
  assert.equal((await request(`/rooms/${roomId}/join`, guest.cookie, {})).status, 200);
  assert.equal((await request(`/rooms/${roomId}/messages`, owner.cookie, { body: 'Photo check', clientMessageId: 'avatar-message-check' })).status, 200);
  const messages = async () => (await (await request(`/rooms/${roomId}/messages`, guest.cookie)).json()).messages;
  assert.deepEqual((await messages())[0].authorAvatar, { kind: 'friend', key: 'heukgit' });

  const jpeg = Buffer.from(photo, 'base64');
  const metadata = Buffer.from('private-metadata');
  const comment = Buffer.from([0xff, 0xfe, 0x00, metadata.length + 2]);
  const tagged = Buffer.concat([jpeg.subarray(0, 2), comment, metadata, jpeg.subarray(2)]).toString('base64');
  assert.equal((await set({ kind: 'photo', image: Buffer.from('<svg/>').toString('base64') })).status, 400);
  const uploaded = await set({ kind: 'photo', image: tagged });
  assert.equal(uploaded.status, 200);
  const avatar = (await uploaded.json()).user.avatar;
  assert.equal(avatar.kind, 'photo');
  assert.deepEqual((await messages())[0].authorAvatar, avatar);
  assert.equal(JSON.stringify(await messages()).includes(tagged), false);

  const path = `/rooms/${roomId}/avatars/${owner.user.id}?v=${avatar.version}`;
  assert.equal((await request(path, outsider.cookie)).status, 404);
  const roomPhoto = await request(path, guest.cookie);
  assert.equal(roomPhoto.status, 200);
  assert.equal(roomPhoto.headers.get('content-type'), 'image/jpeg');
  assert.equal(roomPhoto.headers.get('cache-control'), 'private, no-store');
  assert.equal(Buffer.from(await roomPhoto.arrayBuffer()).includes(metadata), false);
  assert.equal((await request(`/profile/avatar/photo?v=${avatar.version}`, owner.cookie)).status, 200);
  assert.equal((await request('/blocks', guest.cookie, { userId: owner.user.id })).status, 200);
  assert.equal((await request(path, guest.cookie)).status, 404);

  assert.equal((await set({ kind: 'initial' })).status, 200);
  assert.equal((await (await request('/session', owner.cookie)).json()).user.avatar, null);
  assert.equal((await request(`/profile/avatar/photo?v=${avatar.version}`, owner.cookie)).status, 404);
});
