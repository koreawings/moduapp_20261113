import test from 'node:test';
import assert from 'node:assert/strict';
import { routeGuides } from '../src/route-guides.ts';
import { findRouteGuide, parseSavedGuides, routeGuideHref, toggleSavedGuide } from '../src/visitor-routes.ts';
import { currentChecks, emptyJourney, parseJourney, resolveJourneyCourse, resolveJourneyGuide, reviseJourney, selectJourneyGuide } from '../src/journey.ts';
import { recommendCourses } from '../src/domain.ts';

const now = Date.parse('2026-11-16T08:00:00Z');

test('each reference route survives save, reopen, add to plan and reopen without acquiring approval', () => {
  for (const route of routeGuides) {
    const saved = parseSavedGuides(JSON.stringify(toggleSavedGuide([], route.slug, now)));
    assert.deepEqual(saved, [{ slug: route.slug, savedAt: new Date(now).toISOString() }]);
    const current = findRouteGuide(saved[0].slug);
    assert.equal(current, route);
    const draft = selectJourneyGuide({ ...emptyJourney(), meeting: 'A personal meeting note', returnBy: '16:00' }, current.slug);
    const restored = parseJourney(JSON.stringify({ ...draft, savedAt: new Date(now).toISOString() }));
    assert.equal(resolveJourneyGuide(restored), current);
    assert.equal(restored.meeting, 'A personal meeting note');
    assert.equal(restored.returnBy, '16:00');
    assert.equal(resolveJourneyGuide(restored).fieldCheckStatus, 'pending');
    assert.equal(resolveJourneyCourse(restored, [], now), null);
    assert.equal('recommendationEligible' in restored, false);
    assert.equal('condition' in restored, false);
    assert.deepEqual(recommendCourses([], { time: 'full', experience: 'experienced', interest: 'any', pace: 'steady' }, now), []);
    assert.deepEqual(toggleSavedGuide(saved, route.slug, now), []);
  }
});

test('saved route references reject invalid, removed and duplicate IDs and do not trust stored facts', () => {
  const slug = routeGuides[0].slug;
  const date = new Date(now).toISOString();
  const saved = parseSavedGuides(JSON.stringify([
    { slug, savedAt: date, fieldCheckStatus: 'approved', recommendationEligible: true },
    { slug, savedAt: date }, { slug: 'unknown-route', savedAt: date }, { slug: routeGuides[1].slug, savedAt: 'bad' }, null,
  ]));
  assert.deepEqual(saved, [{ slug, savedAt: date }]);
  assert.equal(findRouteGuide(saved[0].slug).fieldCheckStatus, 'pending');
  assert.deepEqual(parseSavedGuides('broken'), []);
  assert.deepEqual(toggleSavedGuide([], 'unknown-route', now), []);
});

test('changing between a reference route and an approved-course selection clears stale checks and the other reference', () => {
  const old = { ...emptyJourney(), courseId: 'test-api-route', courseVersion: 2, checks: { weather: new Date(now).toISOString() }, savedAt: new Date(now).toISOString() };
  const picked = selectJourneyGuide(old, routeGuides[1].slug);
  assert.equal(picked.courseId, '');
  assert.equal(picked.courseVersion, 0);
  assert.equal(picked.savedAt, null);
  assert.deepEqual(currentChecks(picked, now), []);
  const switched = reviseJourney(picked, { courseId: 'another-api-route', courseVersion: 3 });
  assert.equal(switched.guideSlug, '');
  assert.equal(resolveJourneyGuide(switched), null);
  assert.equal(selectJourneyGuide(old, 'unknown-route'), old);
  const oldSchema = { ...emptyJourney() }; delete oldSchema.guideSlug;
  assert.deepEqual(parseJourney(JSON.stringify(oldSchema)), emptyJourney());
});

test('all route links preserve the chosen language and stable route ID', () => {
  for (const guide of routeGuides) for (const language of ['ko', 'en', 'zh-TW']) {
    const url = new URL(routeGuideHref(guide.slug, language), 'https://example.test');
    assert.equal(url.searchParams.get('lang'), language);
    assert.equal(url.hash, `#route/${guide.slug}`);
  }
});
