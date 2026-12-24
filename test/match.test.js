const test = require('node:test');
const assert = require('node:assert/strict');
const { compareIncome, compareName, compareEmployer, runChecks } = require('../src/match');

test('income', () => {
  assert.equal(compareIncome('85,000', 85000.0).status, 'pass');
  assert.equal(compareIncome('85000', 86275).status, 'review');   // about 1.5% off
  assert.equal(compareIncome('$95,000', 85000).status, 'fail');
  assert.equal(compareIncome('abc', 85000).status, 'review');
});

test('names', () => {
  assert.equal(compareName('José Tremblay', 'TREMBLAY, JOSE').status, 'pass');
  assert.equal(compareName('Marie Tremblay', 'TREMBLAY, MARIE ANNE').status, 'pass');
  assert.equal(compareName('Bob Smith', 'Robert Smith').status, 'review');
  assert.equal(compareName('Smith John', 'John Smith').status, 'review');
  assert.equal(compareName('Jane Doe', 'Mary Chen').status, 'fail');
});

test('employers', () => {
  assert.equal(compareEmployer('Acme', 'Acme Inc.').status, 'pass');
  assert.equal(compareEmployer('Groupe Alpha', 'Groupe Alpha Ltée').status, 'pass');
  assert.equal(compareEmployer('Tim Hortons', 'The TDL Group Corp.').status, 'review');
});

test('low confidence never passes silently', () => {
  const t4 = { employee_name: 'Jane Doe', employer_name: 'Acme Inc.', box_14: 85000,
               confidence: { employee_name: 0.99, employer_name: 0.99, box_14: 0.5 } };
  const checks = runChecks({ name: 'Jane Doe', employer: 'Acme', income: '85000' }, t4);
  assert.deepEqual(checks.map(c => c.status), ['pass', 'pass', 'review']);
});
