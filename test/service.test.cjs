'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const entry = require.resolve('../bin/lekalo-mysql.cjs');
const { dispatch } = require(entry);
const manifest = require('../lekalo.package.json');

for (const engine of ['mysql', 'mariadb']) {
  test(engine + ' catalog type comparisons preserve v0.4.0 drift semantics', () => {
    const fixtures = [
      ['varchar(64)', 'varchar(064)', true],
      ['varchar(200)', 'varchar(64)', false],
      ['datetime(6)', 'datetime', true],
      ['decimal(10,4)', 'decimal(010,04)', true],
      ['decimal(10,4)', 'decimal(10,2)', false],
      ['decimal(10,4)', 'decimal(10)', false],
      ['bigint', 'bigint(20) unsigned', true],
      ['binary(16)', 'binary unsigned', true],
      ['varchar(64)', 'char(64)', false],
      ['unknown_a', 'unknown_b', false],
      ['varchar(18446744073709551616)', 'varchar(018446744073709551616)', false]
    ];
    const types = fixtures.map(([declared, observed]) => ({declared, observed}));
    assert.deepEqual(dispatch('storage.compare-types', {engine, types}).equal, fixtures.map(f => f[2]));
    assert.deepEqual(dispatch('storage.compare-types', {engine, types: []}), {equal: []});
  });
}

test('the installed entry point echoes one runtime envelope and advertises the operation', () => {
  const request = {protocol: 'lekalo/runtime/v1', request_id: 'sha256:' + 'c'.repeat(64), operation: 'describe', input: {}};
  const invoke = value => spawnSync(process.execPath, [entry], {input: JSON.stringify(value), encoding: 'utf8'});
  const describe = invoke(request);
  assert.equal(describe.status, 0, describe.stderr);
  const reply = JSON.parse(describe.stdout);
  assert.equal(reply.protocol, request.protocol);
  assert.equal(reply.request_id, request.request_id);
  assert.equal(reply.result.id, manifest.id);
  assert.equal(reply.result.version, manifest.version);
  assert.ok(reply.result.operations.includes('storage.compare-types'));

  const result = invoke({...request, operation: 'storage.compare-types', input: {engine: 'mariadb', types: [{declared: 'text', observed: 'blob'}]}});
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).result, {equal:[false]});

  for (const invalid of [{...request, protocol:'other'}, {...request, operation:'unknown'}, {...request, operation:'storage.compare-types', input:{engine:'other', types:[]}}]) {
    const refusal = invoke(invalid);
    assert.notEqual(refusal.status, 0);
    assert.equal(refusal.stdout, '');
  }
});

test('rejects invalid rows and oversized type strings', () => {
  const compare = pair => dispatch('storage.compare-types', {engine: 'mysql', types: [pair]});
  for (const bad of [null, {}, {declared:'text', observed:''}, {declared:'text', observed:'é'.repeat(33)}]) {
    assert.throws(() => compare(bad));
  }
});
