// Run with node --test approval.test.mjs on Node 20 or newer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Exercise the exact code bundled with the demo, stopping before the UI wiring.
const html = readFileSync(new URL('./approval.html', import.meta.url), 'utf8');
const source = html.match(/<script>([\s\S]*?)\blet mode\s*=/)?.[1];
assert.ok(source, 'Expected the standalone approval logic in the demo');
const { base, makeState, dispatch, scenario, replay } = runInNewContext(
  source + '\n({ base, makeState, dispatch, scenario, replay })',
);

function checkWrites(state, expected) {
  assert.equal(state.writes.length, expected);
  assert.equal(state.ledger.size, expected);
  if (expected) {
    assert.deepEqual(state.writes[0].request, base);
    assert.equal(state.ledger.get(base.id).id, state.writes[0].id);
  }
}

function checkDenied(result, reason) {
  assert.equal(result.code, reason);
  assert.equal(result.receipt, undefined);
}

test('A lost reply followed by 100 retries produces one outbox entry', () => {
  const state = scenario('same'); // One write and the first retry.
  const receipt = state.writes[0].id;
  assert.ok(receipt);
  for (let i = 1; i <= 100; i++) {
    if (i > 1) replay(state);
    assert.equal(state.last.code, 'same');
    assert.equal(state.last.receipt, receipt);
  }
  assert.equal(state.attempts, 101);
  checkWrites(state, 1);
});

test('A request succeeds at 299 seconds and expires at exactly 300', () => {
  const state = makeState(true);
  state.now = 299;
  assert.equal(dispatch(state, base).code, 'queued');
  state.now = 300;
  checkDenied(dispatch(state, base), 'expired');
  checkWrites(state, 1);
  const late = makeState(true);
  late.now = 300;
  checkDenied(dispatch(late, base), 'expired');
  checkWrites(late, 0);
});

test('Changes to the approved request are blocked before and after a write', () => {
  const state = makeState(true);
  const altered = [
    { ...base, outbox: 'Public outbox' },
    { ...base, actor: 'another-agent' },
    { ...base, week: base.week + 1 },
    { ...base, id: 'JOB-43' },
    { ...base, additionalRecipient: 'other' },
  ];
  for (const request of altered) checkDenied(dispatch(state, request), 'scope');
  checkWrites(state, 0);
  assert.equal(dispatch(state, base).code, 'queued');
  for (const request of altered) checkDenied(dispatch(state, request), 'scope');
  checkWrites(state, 1);
});

test('Revoked access prevents a retry from retrieving an existing receipt', () => {
  const state = scenario('revoked');
  checkDenied(state.last, 'revoked');
  checkDenied(dispatch(state, base), 'revoked');
  checkWrites(state, 1);
});

test('Repeated attempts without approval leave the outbox empty', () => {
  const state = scenario('missing');
  checkDenied(state.last, 'missing');
  checkDenied(replay(state).last, 'missing');
  checkWrites(state, 0);
});
