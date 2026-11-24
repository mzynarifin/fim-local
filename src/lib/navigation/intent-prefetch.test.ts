import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createIntentPrefetchHandlers,
  createIntentPrefetcher,
} from './intent-prefetch';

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

test('exposes prefetch handlers for hover, focus, and pointer down intents', () => {
  const prefetchedRoutes: string[] = [];
  const handlers = createIntentPrefetchHandlers('/leads', (href) => {
    prefetchedRoutes.push(href);
  });

  handlers.onPointerEnter();
  handlers.onFocus();
  handlers.onPointerDown();

  assert.deepEqual(prefetchedRoutes, ['/leads', '/leads', '/leads']);
});
