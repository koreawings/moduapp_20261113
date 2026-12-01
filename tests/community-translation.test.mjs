import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
import { createGoogleTranslator, TranslationError } from '../server/translation.mjs';

const password = 'Translation-isolated-test-2026!';
const fixedTime = Date.parse('2026-11-16T08:00:00Z');
const ok = (response, status = 200) => {
  assert.equal(response.status, status, JSON.stringify(response.body));
  return response.body;
};
const target = (targetType, targetId, targetLanguage = 'en') => ({ targetType, targetId, targetLanguage });

async function harness(t, options = {}) {
  const calls = [];
  const errors = [];
  const translator = options.translator === undefined ? {
    provider: 'Isolated translation fixture',
    async translate(text, targetLanguage) { calls.push({ text, targetLanguage }); return { text: `TRANSLATED ${targetLanguage} ${text}`, sourceLanguage: 'ko' }; },
  } : options.translator;
  const app = createApp({ dbPath: ':memory:', now: () => fixedTime, ...options, translator, onError: error => errors.push(error) });
  const address = await app.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${address.port}`;
  t.after(async () => { await app.close(); assert.deepEqual(errors, []); });
  function client() {
    let cookie = '';
    return {
      async call(path, body, method = body === undefined ? 'GET' : 'POST', extraHeaders = {}) {
        const response = await fetch(`${base}/api${path}`, {
          method,
          headers: { ...(cookie ? { Cookie: cookie } : {}), ...(method !== 'GET' ? { Origin: base, 'Content-Type': 'application/json' } : {}), ...extraHeaders },
          ...(method !== 'GET' ? { body: JSON.stringify(body ?? {}) } : {}),
        });
        if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
        return { status: response.status, body: await response.json(), headers: response.headers };
      },
    };
  }
  async function member(username) {
    const c = client();
    const { user } = ok(await c.call('/auth/register', { username, displayName: username, password }));
    return Object.assign(c, { user });
  }
  return { app, calls, errors, guest: client(), owner: await member('translation-owner'), reader: await member('translation-reader'), outsider: await member('translation-outsider') };
}

async function board(owner, visibility = 'public') {
  const { section } = ok(await owner.call('/board-sections', { name: `Board ${visibility}`, visibility }));
  const { post } = ok(await owner.call('/posts', { section: section.id, title: `Original ${visibility}`, body: `Original body ${visibility}` }));
  const { comment } = ok(await owner.call(`/posts/${post.id}/comments`, { body: `Original comment ${visibility}` }));
  return { section, post, comment };
}
async function room(owner, visibility = 'public') {
  return ok(await owner.call('/rooms', { name: `Room ${visibility}`, visibility })).room;
}
async function message(owner, roomId, body, clientMessageId) {
  return ok(await owner.call(`/rooms/${roomId}/messages`, { body, clientMessageId })).message;
}
const translate = (client, type, id, lang = 'en') => client.call('/translations', target(type, id, lang));

test('translation reads stored posts and comments under public, personal and invitation permissions without changing originals', async t => {
  const h = await harness(t);
  for (const visibility of ['public', 'personal', 'invite-only']) {
    const { section, post, comment } = await board(h.owner, visibility);
    const before = h.app.db.prepare('SELECT title,body FROM posts WHERE id=?').get(post.id);
    for (const [type, item, lang] of [['post', post, 'en'], ['comment', comment, 'zh-TW']]) {
      const ownerResult = await h.owner.call('/translations', { ...target(type, item.id, lang), text: 'CALLER INJECTED TEXT', body: 'CALLER INJECTED BODY', userId: h.outsider.user.id });
      const translated = ok(ownerResult);
      assert.equal(ownerResult.headers.get('cache-control'), 'no-store');
      assert.equal(translated.targetLanguage, lang);
      assert.ok(translated.text.includes(item.body));
      assert.equal(translated.text.includes('CALLER INJECTED'), false);
      ok(await translate(h.guest, type, item.id), 401);
      const count = h.calls.length;
      for (const c of [h.reader, h.outsider]) ok(await translate(c, type, item.id), visibility === 'public' ? 200 : 404);
      if (visibility !== 'public') assert.equal(h.calls.length, count, 'denied requests never reach the provider');
    }
    if (visibility === 'invite-only') {
      ok(await h.owner.call(`/board-sections/${section.id}/invitations`, { username: h.reader.user.username }));
      ok(await translate(h.reader, 'post', post.id, 'ko'));
      ok(await translate(h.reader, 'comment', comment.id, 'zh-TW'));
      ok(await translate(h.outsider, 'post', post.id), 404);
    }
    assert.deepEqual(h.app.db.prepare('SELECT title,body FROM posts WHERE id=?').get(post.id), before);
    assert.equal(h.app.db.prepare('SELECT body FROM comments WHERE id=?').get(comment.id).body, comment.body);
  }
  assert.deepEqual(new Set(h.calls.map(call => call.targetLanguage)), new Set(['ko', 'en', 'zh-TW']));
  assert.ok(h.calls.some(call => call.text === 'Original public\n\nOriginal body public'));
});

test('message translation enforces room visibility, invitation, current membership and sequence-based join history', async t => {
  const h = await harness(t);
  for (const visibility of ['public', 'personal', 'invite-only']) {
    const created = await room(h.owner, visibility);
    const earlier = await message(h.owner, created.id, 'Before reader joined', `earlier-${visibility}`);
    ok(await translate(h.owner, 'message', earlier.id));
    const before = h.calls.length;
    ok(await translate(h.guest, 'message', earlier.id), 401);
    ok(await translate(h.outsider, 'message', earlier.id), visibility === 'public' ? 403 : 404);
    assert.equal(h.calls.length, before);
    if (visibility === 'personal') {
      ok(await translate(h.reader, 'message', earlier.id), 404);
      continue;
    }
    if (visibility === 'invite-only') {
      ok(await h.owner.call(`/rooms/${created.id}/invitations`, { username: h.reader.user.username }));
      ok(await translate(h.reader, 'message', earlier.id), 403);
    }
    ok(await h.reader.call(`/rooms/${created.id}/join`, {}));
    ok(await translate(h.reader, 'message', earlier.id), 404); // Same timestamp is not enough to bypass the join sequence.
    const later = await message(h.owner, created.id, 'After reader joined', `later-${visibility}`);
    ok(await translate(h.reader, 'message', later.id, 'zh-TW'));
    ok(await h.reader.call(`/rooms/${created.id}/membership`, {}, 'DELETE'));
    ok(await translate(h.reader, 'message', later.id, 'zh-TW'), 403); // Cached translation is not an authorization grant.
    ok(await h.reader.call(`/rooms/${created.id}/join`, {}));
    ok(await translate(h.reader, 'message', later.id, 'zh-TW'), 404);
    assert.equal(h.app.db.prepare('SELECT body FROM messages WHERE id=?').get(later.id).body, later.body);
  }
});

test('hidden records, hidden parent posts and blocked authors remain inaccessible through cached translations', async t => {
  const h = await harness(t);
  const { post, comment } = await board(h.owner);
  const ownReply = ok(await h.reader.call(`/posts/${post.id}/comments`, { body: 'Reader reply under owner post' })).comment;
  const created = await room(h.owner);
  ok(await h.reader.call(`/rooms/${created.id}/join`, {}));
  const sent = await message(h.owner, created.id, 'Message to hide', 'message-hide-test');
  for (const [type, item] of [['post', post], ['comment', comment], ['comment', ownReply], ['message', sent]]) ok(await translate(h.reader, type, item.id));
  const count = h.calls.length;
  ok(await h.reader.call('/blocks', { userId: h.owner.user.id }));
  for (const [type, item] of [['post', post], ['comment', comment], ['comment', ownReply], ['message', sent]]) ok(await translate(h.reader, type, item.id), 404);
  assert.equal(h.calls.length, count);
  ok(await h.reader.call(`/blocks/${h.owner.user.id}`, {}, 'DELETE'));
  ok(await h.outsider.call('/blocks', { userId: h.reader.user.id }));
  ok(await translate(h.outsider, 'comment', ownReply.id), 404);
  h.app.db.prepare('UPDATE comments SET hidden=1 WHERE id=?').run(comment.id);
  h.app.db.prepare('UPDATE messages SET hidden=1 WHERE id=?').run(sent.id);
  ok(await translate(h.reader, 'comment', comment.id), 404);
  ok(await translate(h.reader, 'message', sent.id), 404);
  h.app.db.prepare('UPDATE posts SET hidden=1 WHERE id=?').run(post.id);
  ok(await translate(h.reader, 'post', post.id), 404);
  ok(await translate(h.reader, 'comment', ownReply.id), 404);
  assert.equal(h.calls.length, count);
});

test('translation cache is user and content scoped, expires, and rechecks invitation and account revocation', async t => {
  let at = fixedTime;
  const h = await harness(t, { now: () => at });
  const { section, post } = await board(h.owner, 'invite-only');
  ok(await h.owner.call(`/board-sections/${section.id}/invitations`, { username: h.reader.user.username }));
  ok(await translate(h.owner, 'post', post.id));
  ok(await translate(h.owner, 'post', post.id));
  assert.equal(h.calls.length, 1);
  ok(await translate(h.reader, 'post', post.id));
  assert.equal(h.calls.length, 2, 'a second account does not reuse another account cache entry');
  h.app.db.prepare('DELETE FROM board_section_invites WHERE section_id=? AND user_id=?').run(section.id, h.reader.user.id);
  ok(await translate(h.reader, 'post', post.id), 404);
  assert.equal(h.calls.length, 2);
  h.app.db.prepare('UPDATE users SET suspended=1 WHERE id=?').run(h.owner.user.id);
  ok(await translate(h.owner, 'post', post.id), 403);
  h.app.db.prepare('UPDATE users SET suspended=0 WHERE id=?').run(h.owner.user.id);
  at += 5 * 60000 + 1;
  ok(await translate(h.owner, 'post', post.id));
  assert.equal(h.calls.length, 3);
  h.app.db.prepare('UPDATE posts SET body=? WHERE id=?').run('Changed source body', post.id);
  assert.ok(ok(await translate(h.owner, 'post', post.id)).text.includes('Changed source body'));
  assert.equal(h.calls.length, 4);
  ok(await h.owner.call('/auth/logout', {}));
  ok(await translate(h.owner, 'post', post.id), 401);
});

test('an external translation in flight cannot return text after permission revocation or source replacement', async t => {
  for (const kind of ['board-invite', 'room-invite', 'room-membership', 'hidden', 'block', 'source-change', 'session']) {
    await t.test(kind, { timeout: 5000 }, async t => {
      const started = Promise.withResolvers();
      const released = Promise.withResolvers();
      const h = await harness(t, { translator: { provider: 'Deferred fixture', async translate(text) { started.resolve(); await released.promise; return { text: `PRIVATE TRANSLATED ${text}` }; } } });
      let item, type;
      let revoke;
      if (kind.startsWith('room-')) {
        const created = await room(h.owner, 'invite-only');
        ok(await h.owner.call(`/rooms/${created.id}/invitations`, { username: h.reader.user.username }));
        ok(await h.reader.call(`/rooms/${created.id}/join`, {}));
        item = await message(h.owner, created.id, 'Private in-flight text', `in-flight-${kind}`);
        type = 'message';
        revoke = kind === 'room-invite'
          ? () => h.app.db.prepare('DELETE FROM room_invites WHERE room_id=? AND user_id=?').run(created.id, h.reader.user.id)
          : async () => ok(await h.reader.call(`/rooms/${created.id}/membership`, {}, 'DELETE'));
      } else {
        const created = await board(h.owner, 'invite-only'); item = created.post; type = 'post';
        ok(await h.owner.call(`/board-sections/${created.section.id}/invitations`, { username: h.reader.user.username }));
        revoke = {
          'board-invite': () => h.app.db.prepare('DELETE FROM board_section_invites WHERE section_id=? AND user_id=?').run(created.section.id, h.reader.user.id),
          hidden: () => h.app.db.prepare('UPDATE posts SET hidden=1 WHERE id=?').run(item.id),
          block: async () => ok(await h.reader.call('/blocks', { userId: h.owner.user.id })),
          'source-change': () => h.app.db.prepare('UPDATE posts SET body=? WHERE id=?').run('Replacement source', item.id),
          session: async () => ok(await h.reader.call('/auth/logout', {})),
        }[kind];
      }
      const pending = translate(h.reader, type, item.id);
      await started.promise;
      try { await revoke(); } finally { released.resolve(); }
      const result = await pending;
      ok(result, kind === 'source-change' ? 409 : kind === 'room-membership' ? 403 : kind === 'session' ? 401 : 404);
      assert.equal('text' in result.body, false);
      assert.equal(JSON.stringify(result.body).includes('PRIVATE TRANSLATED'), false);
    });
  }
});

test('translation rejects unauthenticated, cross-origin and malformed targets before calling a provider', async t => {
  const h = await harness(t);
  const { post } = await board(h.owner);
  for (const changes of [
    { targetType: 'users' }, { targetType: 'posts; DROP TABLE users' }, { targetLanguage: 'zh-CN' }, { targetLanguage: 'fr' },
    { targetId: '' }, { targetId: 'x'.repeat(81) }, { targetId: { id: post.id } },
  ]) ok(await h.owner.call('/translations', { ...target('post', post.id), ...changes }), 400);
  ok(await translate(h.guest, 'post', post.id), 401);
  ok(await translate(h.owner, 'post', 'missing-target'), 404);
  ok(await h.owner.call('/translations', target('post', post.id), 'POST', { Origin: 'https://untrusted.example' }), 403);
  assert.equal(h.calls.length, 0);
  ok(await h.owner.call('/translations', { ...target('post', post.id), text: 'x'.repeat(8500) }));
  assert.equal(h.calls[0].text, `${post.title}\n\n${post.body}`);
});

test('unavailable or failing translation providers return bounded errors without credentials, upstream bodies or original text', async t => {
  const secret = 'FAKE-TEST-KEY-DO-NOT-LEAK';
  const sourceMarker = 'PRIVATE-ORIGINAL-TEXT';
  const upstreamMarker = 'UPSTREAM-SENSITIVE-ERROR';
  const behaviors = [
    ['disabled', null, 503],
    ['denied', async () => new Response(`${secret} ${upstreamMarker}`, { status: 403 }), 503],
    ['limited', async () => new Response(`${secret} ${upstreamMarker}`, { status: 429 }), 429],
    ['invalid-json', async () => new Response(`${secret} ${upstreamMarker}`, { status: 200 }), 503],
    ['empty', async () => Response.json({ data: { translations: [{ translatedText: ' ' }] } }), 503],
    ['oversize', async () => Response.json({ data: { translations: [{ translatedText: 'x'.repeat(40001) }] } }), 503],
    ['network', async () => { throw new Error(`${secret} ${upstreamMarker}`); }, 503],
  ];
  for (const [name, fetchImpl, status] of behaviors) await t.test(name, async t => {
    const translator = fetchImpl ? createGoogleTranslator({ apiKey: secret, fetchImpl }) : null;
    const h = await harness(t, { translator });
    const { post } = ok(await h.owner.call('/posts', { title: 'Test original', body: sourceMarker }));
    const result = await translate(h.owner, 'post', post.id);
    ok(result, status);
    const encoded = JSON.stringify(result.body);
    for (const marker of [secret, sourceMarker, upstreamMarker]) assert.equal(encoded.includes(marker), false);
    assert.equal(result.body.code, status === 429 ? 'translation_limit' : 'translation_unavailable');
    assert.equal(h.errors.length, 0);
  });
});

test('Google adapter sends plaintext only for the three targets, validates size and accounts Unicode characters and daily quota', async () => {
  let at = fixedTime;
  const requests = [];
  const adapter = createGoogleTranslator({ apiKey: ' fake-key ', now: () => at, dailyCharacters: 6,
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return Response.json({ data: { translations: [{ translatedText: 'Translated test', detectedSourceLanguage: 'ko' }] } });
    },
  });
  assert.equal(createGoogleTranslator({ apiKey: ' ' }), null);
  for (const lang of ['ko', 'en', 'zh-TW']) assert.equal((await adapter.translate('😀한', lang)).targetLanguage, lang);
  assert.equal(requests.length, 3);
  for (const { url, options } of requests) {
    assert.equal(url, 'https://translation.googleapis.com/language/translate/v2');
    assert.equal(url.includes('fake-key'), false);
    assert.equal(options.headers['X-Goog-Api-Key'], 'fake-key');
    assert.equal(options.redirect, 'error');
    assert.equal(options.signal instanceof AbortSignal, true);
    assert.deepEqual(JSON.parse(options.body).q, ['😀한']);
    assert.equal(JSON.parse(options.body).format, 'text');
  }
  await assert.rejects(adapter.translate('a', 'en'), error => error instanceof TranslationError && error.code === 'translation_limit');
  at += 24 * 60 * 60 * 1000;
  await adapter.translate('a', 'en');
  for (const [text, lang] of [[' ', 'en'], ['x'.repeat(8201), 'en'], ['a', 'fr'], [null, 'en']]) {
    await assert.rejects(adapter.translate(text, lang), error => error instanceof TranslationError && error.code === 'translation_invalid');
  }
  assert.equal(requests.length, 4);
});
