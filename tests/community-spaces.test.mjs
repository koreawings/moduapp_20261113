import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';

const scopes = ['public', 'personal', 'invite-only'];
const testPassword = 'Local-spaces-fixture-2026!';

async function scenario(t) {
  const errors = [];
  const app = createApp({ dbPath: ':memory:', onError: error => errors.push(error) });
  t.after(async () => {
    await app.close();
    assert.deepEqual(errors, []);
  });
  const { port } = await app.listen(0, '127.0.0.1');
  const origin = `http://127.0.0.1:${port}`;

  function client(cookie) {
    return async (path, body) => {
      const headers = new Headers();
      if (cookie) headers.set('Cookie', cookie);
      if (body !== undefined) {
        headers.set('Origin', origin);
        headers.set('Content-Type', 'application/json');
      }
      const response = await fetch(`${origin}/api${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, cookie: response.headers.get('set-cookie'), body: await response.json() };
    };
  }

  const guest = client();
  async function member(username) {
    const registration = await guest('/auth/register', { username, displayName: username, password: testPassword });
    expectStatus(registration, 200);
    assert.match(registration.cookie, /^[^;]+;/);
    return client(registration.cookie.split(';', 1)[0]);
  }

  return { guest, owner: await member('space-owner'), invitee: await member('space-invitee'), other: await member('space-other') };
}

function expectStatus(result, status) {
  assert.equal(result.status, status, JSON.stringify(result.body));
  return result.body;
}

function fixtureIds(items, created) {
  const known = new Set(Object.values(created).map(item => item.id));
  return items.filter(item => known.has(item.id)).map(item => item.id).sort();
}

test('board sections keep personal posts and invite-only discussions within their intended audience', async t => {
  const { guest, owner, invitee, other } = await scenario(t);
  const sections = {};
  const posts = {};
  for (const visibility of scopes) {
    const { section } = expectStatus(await owner('/board-sections', { name: `Board ${visibility}`, visibility }), 200);
    assert.equal(section.visibility, visibility);
    assert.equal(section.canInvite, visibility === 'invite-only');
    sections[visibility] = section;
    const payload = { title: `Post ${visibility}`, body: `Discussion for ${visibility}`, section: section.id };
    posts[visibility] = expectStatus(await owner('/posts', payload), 200).post;
    assert.equal(posts[visibility].section, section.id);
  }

  assert.deepEqual(fixtureIds(expectStatus(await owner('/board-sections'), 200).sections, sections), scopes.map(scope => sections[scope].id).sort());
  for (const reader of [guest, other, invitee]) {
    assert.deepEqual(fixtureIds(expectStatus(await reader('/board-sections'), 200).sections, sections), [sections.public.id]);
    assert.deepEqual(fixtureIds(expectStatus(await reader('/posts'), 200).posts, posts), [posts.public.id]);
    assert.deepEqual(expectStatus(await reader(`/posts?section=${sections.public.id}`), 200).posts.map(item => item.id), [posts.public.id]);
  }

  const directPost = section => ({ title: 'Private discussion', body: 'Private discussion reply', section });
  expectStatus(await guest('/board-sections', { name: 'Guest board', visibility: 'personal' }), 401);
  for (const scope of ['personal', 'invite-only']) {
    const sectionId = sections[scope].id;
    const commentsPath = `/posts/${posts[scope].id}/comments`;
    expectStatus(await guest(`/posts?section=${sectionId}`), 404);
    expectStatus(await guest('/posts', directPost(sectionId)), 401);
    expectStatus(await guest(commentsPath, { body: 'Private discussion reply' }), 401);
    expectStatus(await other(`/posts?section=${sectionId}`), 404);
    expectStatus(await other('/posts', directPost(sectionId)), 404);
    expectStatus(await other(commentsPath, { body: 'Private discussion reply' }), 404);
  }

  const invitedSection = sections['invite-only'];
  const invitation = `/board-sections/${invitedSection.id}/invitations`;
  expectStatus(await owner(invitation, { username: 'SPACE-INVITEE' }), 200);
  const inviteeSections = expectStatus(await invitee('/board-sections'), 200).sections;
  assert.deepEqual(fixtureIds(inviteeSections, sections), [sections.public.id, invitedSection.id].sort());
  assert.deepEqual(fixtureIds(expectStatus(await invitee('/posts'), 200).posts, posts), [posts.public.id, posts['invite-only'].id].sort());
  const inviteeSection = inviteeSections.find(section => section.id === invitedSection.id);
  assert.equal(inviteeSection.invited, true);
  assert.equal(inviteeSection.canInvite, false);
  assert.deepEqual(expectStatus(await invitee(`/posts?section=${invitedSection.id}`), 200).posts.map(item => item.id), [posts['invite-only'].id]);
  const invitedPost = expectStatus(await invitee('/posts', directPost(invitedSection.id)), 200).post;
  assert.equal(invitedPost.section, invitedSection.id);
  const ownerPosts = expectStatus(await owner(`/posts?section=${invitedSection.id}`), 200).posts;
  assert.ok(ownerPosts.some(post => post.id === invitedPost.id));
  expectStatus(await invitee(`/posts?section=${sections.personal.id}`), 404);
  expectStatus(await other(`/posts?section=${invitedSection.id}`), 404);
});

test('chat room creation auto-joins the owner and gates private rooms by invitation', async t => {
  const { guest, owner, invitee, other } = await scenario(t);
  const rooms = {};
  const message = (body, clientMessageId) => ({ body, clientMessageId });
  for (const visibility of scopes) {
    const { room } = expectStatus(await owner('/rooms', { name: `Room ${visibility}`, visibility }), 200);
    assert.equal(room.visibility, visibility);
    assert.equal(room.joined, true);
    assert.equal(room.canInvite, visibility === 'invite-only');
    rooms[visibility] = room;
    const path = `/rooms/${room.id}/messages`;
    const sent = expectStatus(await owner(path, message(`Owner in ${visibility}`, `owner-${visibility}-001`)), 200).message;
    assert.deepEqual(expectStatus(await owner(path), 200).messages.map(item => item.id), [sent.id]);
  }

  assert.deepEqual(fixtureIds(expectStatus(await owner('/rooms'), 200).rooms, rooms), scopes.map(scope => rooms[scope].id).sort());
  for (const reader of [guest, other, invitee]) {
    assert.deepEqual(fixtureIds(expectStatus(await reader('/rooms'), 200).rooms, rooms), [rooms.public.id]);
  }
  expectStatus(await guest('/rooms', { name: 'Guest room', visibility: 'personal' }), 401);
  expectStatus(await guest(`/rooms/${rooms.public.id}/join`, {}), 401);
  expectStatus(await other(`/rooms/${rooms.public.id}/join`, {}), 200);
  for (const scope of ['personal', 'invite-only']) {
    const path = `/rooms/${rooms[scope].id}`;
    expectStatus(await guest(`${path}/join`, {}), 401);
    expectStatus(await guest(`${path}/messages`), 401);
    expectStatus(await guest(`${path}/messages`, message('Private room message', 'private-room-001')), 401);
    expectStatus(await other(`${path}/join`, {}), 404);
    expectStatus(await other(`${path}/messages`), 404);
    expectStatus(await other(`${path}/messages`, message('Private room message', 'private-room-001')), 404);
  }

  const invitedRoom = `/rooms/${rooms['invite-only'].id}`;
  expectStatus(await owner(`${invitedRoom}/invitations`, { username: 'SPACE-INVITEE' }), 200);
  const inviteeRooms = expectStatus(await invitee('/rooms'), 200).rooms;
  assert.deepEqual(fixtureIds(inviteeRooms, rooms), [rooms.public.id, rooms['invite-only'].id].sort());
  const invited = inviteeRooms.find(room => room.id === rooms['invite-only'].id);
  assert.equal(invited.invited, true);
  assert.equal(invited.joined, false);
  assert.equal(invited.canInvite, false);
  expectStatus(await invitee(`${invitedRoom}/messages`), 403);
  expectStatus(await invitee(`${invitedRoom}/join`, {}), 200);
  assert.deepEqual(expectStatus(await invitee(`${invitedRoom}/messages`), 200).messages, []);
  expectStatus(await owner(`${invitedRoom}/messages`, message('Owner after invitee joined', 'owner-after-invite-001')), 200);
  assert.deepEqual(expectStatus(await invitee(`${invitedRoom}/messages`), 200).messages.map(item => item.body), ['Owner after invitee joined']);
  expectStatus(await invitee(`${invitedRoom}/messages`, message('Invitee reply', 'invitee-reply-001')), 200);
  expectStatus(await other(`${invitedRoom}/join`, {}), 404);
  expectStatus(await invitee(`/rooms/${rooms.personal.id}/join`, {}), 404);
});
