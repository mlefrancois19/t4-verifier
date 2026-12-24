const test = require('node:test');
const assert = require('node:assert/strict');
delete process.env.ANTHROPIC_API_KEY;               // force demo mode
const app = require('../server');

test('POST /api/verify in demo mode', async () => {
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const body = new FormData();
  body.append('name', 'Marie-Anne Tremblay'); body.append('employer', 'Groupe Alpha'); body.append('income', '84250');
  body.append('t4', new Blob([Buffer.from('%PDF-1.4 test')], { type: 'application/pdf' }), 't4.pdf');
  const r = await fetch(`${base}/api/verify`, { method: 'POST', body });
  const data = await r.json();
  assert.equal(r.status, 200);
  assert.equal(data.overall, 'pass');

  const bad = new FormData();
  bad.append('name', 'x'); bad.append('employer', 'y'); bad.append('income', '1');
  bad.append('t4', new Blob(['not a real file']), 'x.pdf');
  assert.equal((await fetch(`${base}/api/verify`, { method: 'POST', body: bad })).status, 422);
  server.close();
});
