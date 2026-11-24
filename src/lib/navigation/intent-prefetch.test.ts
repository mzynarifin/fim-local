import assert from 'node:assert/strict';
import test from 'node:test';
import { createIntentPrefetcher } from './intent-prefetch';

test('prefetches each route only once across repeated intent events', () => {
  const prefetchedRoutes: string[] = [];
  const prefetchOnIntent = createIntentPrefetcher((href) => {
    prefetchedRoutes.push(href);
  });

  prefetchOnIntent('/leads');
  prefetchOnIntent('/leads');
  prefetchOnIntent('/catalog');

  assert.deepEqual(prefetchedRoutes, ['/leads', '/catalog']);
});
