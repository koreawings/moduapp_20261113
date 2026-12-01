import test from 'node:test';
import assert from 'node:assert/strict';
import { routeGuides } from '../src/route-guides.ts';
import { isCourseEligible } from '../src/domain.ts';

test('official walking figures keep their source scopes', () => {
  assert.deepEqual(
    routeGuides.map(({ slug, distanceMeters, officialMinutes, scope }) => ({ slug, distanceMeters, officialMinutes, scope })),
    [
      { slug: 'beomeosa-north-gate', distanceMeters: 1450, officialMinutes: 40, scope: 'oneWay' },
      { slug: 'sanseong-godangbong', distanceMeters: 10000, officialMinutes: 180, scope: 'loop' },
      { slug: 'sanseong-village', distanceMeters: 3500, officialMinutes: 60, scope: 'loop' },
    ],
  );
  for (const guide of routeGuides.filter(guide => guide.scope === 'loop')) {
    assert.deepEqual(guide.trail[0], guide.trail.at(-1));
  }
});

test('reference guides are localized and cannot be offered as approved courses', () => {
  for (const guide of routeGuides) {
    assert.equal(isCourseEligible(guide), false);
    const labels = [guide.title, ...guide.outbound, ...guide.trail, guide.returnNote, ...guide.sources.map(source => source.label)];
    for (const label of labels) {
      for (const locale of ['ko', 'en', 'zh-TW']) assert.ok(label[locale]?.trim());
    }
    for (const source of guide.sources) assert.equal(new URL(source.href).protocol, 'https:');
  }
});
