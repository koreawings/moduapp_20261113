import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';

// The same synthetic JPEG used by profile-avatar.test.mjs. No personal photo data.
const photo = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAwADADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCVACQAAAAAAAAAAAAAAAA//9k=';

function ok(result, expected = 200) {
  assert.equal(result.status, expected, JSON.stringify(result.body));
  return result.body;
}

async function scenario(t) {
  const errors = [];
  const app = createApp({ dbPath: ':memory:', onError: error => errors.push(error) });
  t.after(async () => {
    await app.close();
    assert.deepEqual(errors, [], 'the isolated server must not produce internal errors');
  });
  const { port } = await app.listen(0, '127.0.0.1');
  const origin = `http://127.0.0.1:${port}`;
  function client(cookie = '') {
    return async (pathname, body, method = body === undefined ? 'GET' : 'POST') => {
      const response = await fetch(`${origin}/api${pathname}`, {
        method,
        headers: {
          ...(cookie ? { Cookie: cookie } : {}),
          ...(method === 'GET' ? {} : { Origin: origin, 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const contentType = response.headers.get('content-type');
      return {
        status: response.status,
        headers: response.headers,
        body: contentType?.startsWith('image/') ? Buffer.from(await response.arrayBuffer()) : await response.json(),
      };
    };
  }
  const guest = client();
  async function account(username) {
    const registration = await guest('/auth/register', { username, displayName: username, password: 'History-fixture-only-2026!' });
    const { user } = ok(registration);
    return { user, call: client(registration.headers.get('set-cookie').split(';', 1)[0]) };
  }
  const [owner, reader, commenter, outsider] = await Promise.all(
    ['history-owner', 'history-reader', 'history-commenter', 'history-outsider'].map(account),
  );
  const upload = async person => ok(await person.call('/profile/avatar', { kind: 'photo', image: photo }, 'PATCH')).user.avatar;
  function seedMessage(room, person, id, hidden = 0) {
    app.db.prepare('INSERT INTO messages(id,room_id,author_id,body,client_message_id,created_at,hidden) VALUES(?,?,?,?,?,?,?)')
      .run(id, room.id, person.user.id, `Fixture ${id}`, `key-${id}`, '2026-11-16T00:00:00.000Z', hidden);
    return id;
  }
  return { app, guest, owner, reader, commenter, outsider, upload, seedMessage };
}

test('chat pages cover all visible history without duplicates and retain original join and avatar access boundaries', async t => {
  const { app, guest, owner, reader, commenter, outsider, upload, seedMessage } = await scenario(t);
  const ownerAvatar = await upload(owner);
  const prejoinAvatar = await upload(outsider);
  const blockedAvatar = await upload(commenter);
  const room = ok(await owner.call('/rooms', { name: 'Paged invitation room', visibility: 'invite-only' })).room;
  const base = `/rooms/${room.id}`;
  const beforeJoin = seedMessage(room, outsider, 'pre-join-message');
  ok(await owner.call(`${base}/invitations`, { username: reader.user.username }));
  ok(await reader.call(`${base}/join`, {}));
  const expected = [];
  for (let index = 0; index < 205; index += 1) {
    expected.push(seedMessage(room, index === 0 ? owner : reader, `visible-${String(index).padStart(3, '0')}`));
    if (index === 2 || index === 200) seedMessage(room, commenter, `blocked-${index}`);
    if (index === 90) seedMessage(room, owner, 'moderated-hidden', 1);
    if (index === 100) seedMessage(room, owner, 'deleted-fixture');
  }
  app.db.prepare('DELETE FROM messages WHERE id=?').run('deleted-fixture');
  ok(await reader.call('/blocks', { userId: commenter.user.id }));

  const first = ok(await reader.call(`${base}/messages`));
  assert.equal(first.messages.length, 200);
  assert.equal(first.hasMore, true);
  assert.equal(first.nextCursor, expected[5]);
  assert.deepEqual(first.messages.map(message => message.id), expected.slice(5));
  // A new message arriving between requests must not move the older-page boundary.
  const newer = seedMessage(room, reader, 'arrived-after-first-page');
  const second = ok(await reader.call(`${base}/messages?before=${encodeURIComponent(first.nextCursor)}`));
  assert.deepEqual(second.messages.map(message => message.id), expected.slice(0, 5));
  assert.equal(second.hasMore, false);
  assert.equal(second.nextCursor, null);
  const all = [...second.messages, ...first.messages].map(message => message.id);
  assert.deepEqual(all, expected);
  assert.equal(new Set(all).size, 205);
  const end = ok(await reader.call(`${base}/messages?before=${expected[0]}`));
  assert.deepEqual(end.messages, []);
  assert.equal(end.hasMore, false);
  assert.equal(end.nextCursor, null);
  assert.equal(ok(await reader.call(`${base}/messages`)).messages.at(-1).id, newer);

  const anotherRoom = ok(await owner.call('/rooms', { name: 'Other room', visibility: 'personal' })).room;
  const foreignCursor = seedMessage(anotherRoom, owner, 'foreign-room-cursor');
  ok(await reader.call(`${base}/messages?before=${foreignCursor}`), 404);
  ok(await reader.call(`${base}/messages?before=${beforeJoin}`), 404);
  ok(await reader.call(`${base}/messages?before=missing-message`), 404);
  ok(await outsider.call(`${base}/messages?before=${first.nextCursor}`), 404);
  ok(await guest(`${base}/messages?before=${first.nextCursor}`), 401);

  // This author's only visible message is outside the latest 200-message page.
  const avatarPath = `${base}/avatars/${owner.user.id}?v=${ownerAvatar.version}`;
  const image = await reader.call(avatarPath);
  ok(image);
  assert.equal(image.headers.get('content-type'), 'image/jpeg');
  assert.equal(image.headers.get('cache-control'), 'private, no-store');
  ok(await outsider.call(avatarPath), 404);
  ok(await guest(avatarPath), 401);
  ok(await reader.call(`${base}/avatars/${outsider.user.id}?v=${prejoinAvatar.version}`), 404);
  ok(await reader.call(`${base}/avatars/${commenter.user.id}?v=${blockedAvatar.version}`), 404);
  assert.deepEqual(second.messages[0].authorAvatar, ownerAvatar);
  assert.equal(JSON.stringify(first).includes(photo), false);

  ok(await reader.call(`${base}/membership`, undefined, 'DELETE'));
  ok(await reader.call(`${base}/messages`), 403);
  ok(await reader.call(avatarPath), 403);
  ok(await reader.call(`${base}/join`, {}));
  assert.deepEqual(ok(await reader.call(`${base}/messages`)).messages, []);
  ok(await reader.call(`${base}/messages?before=${newer}`), 404);
  ok(await reader.call(avatarPath), 404);
});

test('board avatars follow section audience and posts and comments return the saved profile reference', async t => {
  const { guest, owner, reader, commenter, outsider, upload } = await scenario(t);
  const ownerAvatar = await upload(owner);
  const outsiderAvatar = await upload(outsider);
  const friend = ok(await commenter.call('/profile/avatar', { kind: 'friend', key: 'geumsaemi' }, 'PATCH')).user.avatar;
  const sections = {};
  for (const visibility of ['public', 'personal', 'invite-only']) {
    const section = ok(await owner.call('/board-sections', { name: `Avatar ${visibility}`, visibility })).section;
    sections[visibility] = section;
    const post = ok(await owner.call('/posts', { section: section.id, title: `Post ${visibility}`, body: 'Board profile test' })).post;
    assert.deepEqual(post.authorAvatar, ownerAvatar);
    if (visibility === 'public') {
      const comment = ok(await commenter.call(`/posts/${post.id}/comments`, { body: 'Friend profile reply' })).comment;
      assert.deepEqual(comment.authorAvatar, friend);
    }
  }
  const publicPosts = ok(await guest(`/posts?section=${sections.public.id}`)).posts;
  assert.deepEqual(publicPosts[0].authorAvatar, ownerAvatar);
  assert.deepEqual(publicPosts[0].comments[0].authorAvatar, friend);
  assert.equal(JSON.stringify(publicPosts).includes(photo), false);
  const commenterAvatar = await upload(commenter);
  const publicBase = `/sections/${sections.public.id}/avatars`;
  for (const request of [guest, reader.call]) {
    const image = await request(`${publicBase}/${owner.user.id}?v=${ownerAvatar.version}`);
    ok(image);
    assert.equal(image.headers.get('content-type'), 'image/jpeg');
    assert.equal(image.headers.get('cache-control'), 'private, no-store');
    ok(await request(`${publicBase}/${commenter.user.id}?v=${commenterAvatar.version}`));
    ok(await request(`${publicBase}/${outsider.user.id}?v=${outsiderAvatar.version}`), 404);
  }
  assert.deepEqual(ok(await guest(`/posts?section=${sections.public.id}`)).posts[0].comments[0].authorAvatar, commenterAvatar);

  for (const visibility of ['personal', 'invite-only']) {
    const path = `/sections/${sections[visibility].id}/avatars/${owner.user.id}?v=${ownerAvatar.version}`;
    ok(await owner.call(path));
    for (const request of [guest, reader.call, outsider.call]) ok(await request(path), 404);
  }
  ok(await owner.call(`/board-sections/${sections['invite-only'].id}/invitations`, { username: reader.user.username }));
  ok(await reader.call(`/sections/${sections['invite-only'].id}/avatars/${owner.user.id}?v=${ownerAvatar.version}`));
  ok(await reader.call(`/sections/${sections.personal.id}/avatars/${owner.user.id}?v=${ownerAvatar.version}`), 404);
  ok(await guest(`${publicBase}/${owner.user.id}?v=outdated`), 404);
});

test('board photo URLs stop resolving when an author or parent is blocked, hidden, or removed', async t => {
  const { app, guest, owner, reader, commenter, upload } = await scenario(t);
  const ownerAvatar = await upload(owner);
  const commenterAvatar = await upload(commenter);
  const section = ok(await owner.call('/board-sections', { name: 'Visible board', visibility: 'public' })).section;
  const post = ok(await owner.call('/posts', { section: section.id, title: 'Parent post', body: 'Visible parent' })).post;
  const comment = ok(await commenter.call(`/posts/${post.id}/comments`, { body: 'Visible comment' })).comment;
  const parentPhoto = `/sections/${section.id}/avatars/${owner.user.id}?v=${ownerAvatar.version}`;
  const childPhoto = `/sections/${section.id}/avatars/${commenter.user.id}?v=${commenterAvatar.version}`;
  ok(await reader.call(parentPhoto));
  ok(await reader.call(childPhoto));

  ok(await reader.call('/blocks', { userId: owner.user.id }));
  assert.deepEqual(ok(await reader.call(`/posts?section=${section.id}`)).posts, []);
  ok(await reader.call(parentPhoto), 404);
  ok(await reader.call(childPhoto), 404);
  ok(await guest(childPhoto));
  ok(await reader.call(`/blocks/${owner.user.id}`, undefined, 'DELETE'));

  app.db.prepare('UPDATE comments SET hidden=1 WHERE id=?').run(comment.id);
  ok(await reader.call(childPhoto), 404);
  assert.deepEqual(ok(await reader.call(`/posts?section=${section.id}`)).posts[0].comments, []);
  ok(await reader.call(parentPhoto));
  app.db.prepare('UPDATE comments SET hidden=0 WHERE id=?').run(comment.id);
  app.db.prepare('UPDATE posts SET hidden=1 WHERE id=?').run(post.id);
  ok(await reader.call(parentPhoto), 404);
  ok(await reader.call(childPhoto), 404);
  ok(await guest(childPhoto), 404);
  app.db.prepare('UPDATE posts SET hidden=0 WHERE id=?').run(post.id);

  ok(await reader.call('/blocks', { userId: commenter.user.id }));
  ok(await reader.call(parentPhoto));
  ok(await reader.call(childPhoto), 404);
  assert.deepEqual(ok(await reader.call(`/posts?section=${section.id}`)).posts[0].comments, []);
  ok(await guest(childPhoto));
  app.db.prepare('DELETE FROM comments WHERE id=?').run(comment.id);
  ok(await guest(childPhoto), 404);
  app.db.prepare('DELETE FROM posts WHERE id=?').run(post.id);
  ok(await guest(parentPhoto), 404);
});
