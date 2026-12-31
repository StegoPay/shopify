import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {askBackend, nextCheck} from '../extensions/complete-payment/src/link.js';

const ext = (d, f) => readFileSync(new URL(`../extensions/${d}/${f}`, import.meta.url), 'utf8');

test('both extensions share the same code and words', () => {
  for (const f of ['src/link.js', 'src/Panel.jsx', 'src/backend.js', 'locales/en.default.json']) {
    assert.equal(ext('complete-payment', f), ext('complete-payment-account', f), f);
  }
});

test('nothing the buyer reads names the provider or overpromises', () => {
  for (const d of ['complete-payment', 'complete-payment-account']) {
    const words = ext(d, 'locales/en.default.json') + ext(d, 'src/Panel.jsx') + ext(d, 'shopify.extension.toml');
    assert.doesNotMatch(words, /stego|instant|audited|trusted by/i, d);
  }
  const en = JSON.parse(ext('complete-payment', 'locales/en.default.json'));
  assert.equal(en.button, 'Complete payment');
});

function fakeFetch(status, body, seen) {
  return async (url, init) => {
    seen?.push({url, init});
    return {ok: status >= 200 && status < 300, status, json: async () => body};
  };
}

test('asks with the session token, order id and confirmation number', async () => {
  const seen = [];
  const a = await askBackend({backend: 'https://b.example', token: 'jwt', orderId: 'gid://shopify/Order/1',
    confirmation: 'XK7P2M9QA', fetchImpl: fakeFetch(200, {state: 'pay', url: 'https://pay.example/checkout/pay_x'}, seen)});
  assert.equal(a.state, 'pay');
  assert.equal(seen[0].url, 'https://b.example/shopify/v1/order');
  assert.equal(seen[0].init.headers.Authorization, 'Bearer jwt');
  assert.deepEqual(JSON.parse(seen[0].init.body), {order_id: 'gid://shopify/Order/1', confirmation_number: 'XK7P2M9QA'});
});

test('bad answers become an error, unknown orders show nothing', async () => {
  const base = {backend: 'https://b', token: 't', orderId: 'o', confirmation: 'c'};
  assert.equal((await askBackend({...base, fetchImpl: fakeFetch(503, {detail: 'x'})})).state, 'error');
  assert.equal((await askBackend({...base, fetchImpl: fakeFetch(404, {})})).state, 'none');
  assert.equal((await askBackend({...base, fetchImpl: fakeFetch(200, {state: 'weird'})})).state, 'error');
  assert.equal((await askBackend({...base, fetchImpl: fakeFetch(200, {state: 'pay', url: 'javascript:alert(1)'})})).state, 'error');
  assert.equal((await askBackend({...base, fetchImpl: async () => { throw new Error('offline'); }})).state, 'error');
});

test('checks again while it matters, then stops', () => {
  assert.equal(nextCheck('wait', 1), 2000);
  assert.equal(nextCheck('wait', 15), null);
  assert.equal(nextCheck('pay', 3), 20000);
  assert.equal(nextCheck('paid', 1), null);
  assert.equal(nextCheck('none', 1), null);
  assert.equal(nextCheck('error', 5), null);
});
