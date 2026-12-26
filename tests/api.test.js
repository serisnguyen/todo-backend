const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../server');

async function start(dbFile) {
  const app = await createApp({dbFile});
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {server.once('listening', resolve); server.once('error', reject);});
  const base = 'http://127.0.0.1:' + server.address().port;
  return {base, close: () => new Promise(resolve => server.close(resolve)),
    async req(method, suffix='', body) {
      const res = await fetch(base + '/api/v1/todos' + suffix, {method, headers: body === undefined ? {} : {'content-type':'application/json'}, body: body === undefined ? undefined : JSON.stringify(body)});
      return {status:res.status, data:await res.json()};
    }};
}

test('CRUD, validation, reload persistence and static UI', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'todo-test-'));
  const db = path.join(dir,'data.json');
  let s = await start(db);
  try {
    assert.equal((await fetch(s.base+'/')).status,200);
    assert.deepEqual((await s.req('GET')).data, []);
    for (const title of ['',null,123,'x'.repeat(201)]) assert.equal((await s.req('POST','',{title})).status,400);
    let created = await s.req('POST','',{title:'  Test task  '});
    assert.equal(created.status,201); assert.equal(created.data.title,'Test task'); assert.equal(created.data.completed,false);
    const id = created.data.id;
    assert.equal((await s.req('PUT','/'+id,{completed:'true'})).status,400);
    assert.equal((await s.req('PUT','/'+id,{title:' '})).status,400);
    assert.equal((await s.req('PUT','/'+id,{})).status,400);
    assert.equal((await s.req('PUT','/missing',{completed:true})).status,404);
    const updated = await s.req('PUT','/'+id,{title:'Updated',completed:true});
    assert.equal(updated.data.completed,true); assert.equal(updated.data.title,'Updated');
    await s.close(); s = await start(db);
    assert.deepEqual((await s.req('GET')).data,[updated.data]);
    assert.equal((await s.req('DELETE','/'+id)).status,200);
    assert.equal((await s.req('DELETE','/'+id)).status,404);
    assert.deepEqual((await s.req('GET')).data,[]);
  } finally {await s.close(); await fs.rm(db,{force:true}); await fs.rmdir(dir);}
});

test('concurrent writes do not lose tasks; malformed JSON is rejected', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'todo-test-'));
  const db = path.join(dir,'data.json'); const s = await start(db);
  try {
    const responses = await Promise.all(Array.from({length:12},(_,i)=>s.req('POST','',{title:'Task '+i})));
    assert.ok(responses.every(r=>r.status===201)); assert.equal(new Set(responses.map(r=>r.data.id)).size,12);
    assert.equal((await s.req('GET')).data.length,12);
    assert.equal(JSON.parse(await fs.readFile(db,'utf8')).length,12);
    const malformed = await fetch(s.base+'/api/v1/todos',{method:'POST',headers:{'content-type':'application/json'},body:'{oops'});
    assert.equal(malformed.status,400);
    assert.equal((await fetch(s.base+'/data.local.json')).status,404);
  } finally {await s.close(); await fs.rm(db,{force:true}); await fs.rmdir(dir);}
});

test('invalid storage is not silently overwritten', async () => {
 const dir = await fs.mkdtemp(path.join(os.tmpdir(),'todo-test-')); const db = path.join(dir,'data.json');
 try { await fs.writeFile(db,'not JSON'); await assert.rejects(createApp({dbFile:db})); assert.equal(await fs.readFile(db,'utf8'),'not JSON'); }
 finally {await fs.rm(db,{force:true}); await fs.rmdir(dir);}
});
