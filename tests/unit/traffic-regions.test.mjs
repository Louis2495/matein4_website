import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { lookup } from '../../supabase/functions/traffic-region/lookup.ts';

const read = file => readFileSync('supabase/functions/traffic-region/' + file);
const regions = JSON.parse(read('regions.json'));

test('regional lookup covers US states, international traffic and unallocated gaps', () => {
  const states = JSON.parse(read('states.json'));
  for (const code of Object.keys(states)) assert.ok(regions.includes('US-' + code));
  const ipv4 = gunzipSync(read('v4.gz'));
  assert.equal(lookup([8, 8, 8, 8], ipv4, regions), 'US-CA');
  assert.equal(lookup([81, 2, 69, 142], ipv4, regions), 'GB');
  assert.equal(lookup([127, 0, 0, 1], ipv4, regions), '');
  const ipv6 = gunzipSync(read('v6.gz'));
  assert.equal(lookup(new Array(16).fill(0), ipv6, regions), '');
  assert.match(lookup(Buffer.from('20014860486000000000000000008888', 'hex'), ipv6, regions), /^[A-Z]{2}/);
});
