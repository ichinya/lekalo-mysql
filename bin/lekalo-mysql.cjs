#!/usr/bin/env node
'use strict';

const { stdin, stdout, stderr } = require('node:process');
const { TextDecoder } = require('node:util');

const protocol = 'lekalo/runtime/v1';
const maxBytes = 8 * 1024 * 1024;
const maxTypeBytes = 64;
const maxPairs = 512 * 256;
const maxUint64 = (1n << 64n) - 1n;

function fail(reason) {
  throw new Error(reason);
}

function parameter(value) {
  const text = value.trim();
  if (/^\+?[0-9]+$/.test(text)) {
    const number = BigInt(text);
    if (number <= maxUint64) return number;
  }
  return text;
}

// The v0.4.0 catalog compares base families and two-sided parameters.
// An engine can omit its display width or append a presentation modifier.
function typeParts(type) {
  if (typeof type !== 'string' || type.length === 0 || Buffer.byteLength(type) > maxTypeBytes) {
    fail('type-invalid');
  }
  const open = type.indexOf('(');
  const close = type.lastIndexOf(')');
  const head = open < 0 ? type : type.slice(0, open);
  const family = head.split(' ', 1)[0];
  const parameters = open >= 0 && close > open
    ? type.slice(open + 1, close).split(',').map(parameter)
    : null;
  return { family, parameters };
}

function compareTypes(pair) {
  if (!pair || typeof pair !== 'object') fail('type-pair-invalid');
  const a = typeParts(pair.declared);
  const b = typeParts(pair.observed);
  if (a.family !== b.family) return false;
  if (!a.parameters || !b.parameters) return true;
  return a.parameters.length === b.parameters.length &&
    a.parameters.every((value, i) => value === b.parameters[i]);
}

function dispatch(operation, input) {
  switch (operation) {
    case 'describe':
      return {
        id: 'lekalo-mysql', version: '0.1.0',
        rules_api: ['lekalo/contract-rules/v1'],
        capabilities: ['storage.mysql', 'storage.mariadb'],
        operations: ['describe', 'storage.compare-types']
      };
    case 'storage.compare-types':
      if (!input || !['mysql', 'mariadb'].includes(input.engine) ||
          !Array.isArray(input.types) || input.types.length > maxPairs) {
        fail('input-invalid');
      }
      return { equal: input.types.map(compareTypes) };
    default:
      fail('operation-unsupported');
  }
}

async function serve() {
  const chunks = [];
  let size = 0;
  for await (const chunk of stdin) {
    size += chunk.length;
    if (size > maxBytes) fail('request-size');
    chunks.push(chunk);
  }
  let request;
  try {
    request = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    fail('request-invalid');
  }
  if (!request || request.protocol !== protocol || typeof request.request_id !== 'string' ||
      !/^sha256:[0-9a-f]{64}$/.test(request.request_id)) fail('request-envelope');
  const result = dispatch(request.operation, request.input);
  stdout.write(JSON.stringify({ protocol, request_id: request.request_id, result }) + '\n');
}

if (require.main === module) {
  serve().catch(error => {
    stderr.write(error.message + '\n');
    process.exitCode = 1;
  });
}
module.exports = { dispatch };
