import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createApp } from '../src/server.js';

test('exact origin aliases and isolated native guest sessions', async t=>{
  const origin='http://localhost:18750', alias='http://127.0.0.1:18750';
  const app=createApp({origin,allowedWebOrigins:[alias]});
  app.server.listen(0,'127.0.0.1');
  await once(app.server,'listening');
  t.after(()=>app.close());
  const base='http://127.0.0.1:'+app.server.address().port;
  const post=(path,headers={})=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({name:'Duo'})});
  const rejected=await post('/api/session',{Origin:'http://127.0.0.1:18751'});
  assert.equal(rejected.status,403);
  assert.equal((await post('/api/session')).status,403);
  const web=await post('/api/session',{Origin:alias});
  assert.equal(web.status,200);
  const cookie=web.headers.get('set-cookie').split(';')[0];
  const page=await fetch(base);
  assert.match(page.headers.get('content-security-policy'),/ws:\/\/127\.0\.0\.1:18750/);
  assert.equal((await post('/api/native/session',{Origin:alias})).status,403);
  assert.equal((await post('/api/native/session',{Cookie:cookie})).status,403);
  const native=await post('/api/native/session');
  assert.equal(native.status,200);
  assert.equal(native.headers.get('set-cookie'),null);
  const {token,id}=await native.json();
  assert.match(token,/^[A-Za-z0-9_-]{32}$/);
  const auth={Authorization:'Bearer '+token};
  const resumed=await post('/api/native/session',auth);
  assert.equal((await resumed.json()).id,id);
  const wsBase=base.replace('http:','ws:');
  const open=async(path,options)=>{
    const ws=new WebSocket(wsBase+path,options);
    const messages=[];
    ws.on('message',raw=>messages.push(JSON.parse(raw)));
    await once(ws,'open');
    return {ws,messages};
  };
  const deny=async(path,options)=>{
    const ws=new WebSocket(wsBase+path,options);
    const [err]=await once(ws,'error');
    assert.match(err.message,/403/);
  };
  await deny('/ws',{headers:{Cookie:cookie}});
  await deny('/ws/native',{headers:{Cookie:cookie}});
  await deny('/ws/native',{origin:'https://evil.example',headers:auth});
  await deny('/ws/native',{headers:{Authorization:'Bearer '+cookie.split('=')[1]}});
  const a=await open('/ws',{origin:alias,headers:{Cookie:cookie}});
  const b=await open('/ws/native',{origin:alias,headers:auth});
  const snapshot=ws=>new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{ws.off('message',on);reject(new Error('snapshot timeout'));},3000);
    function on(raw){const e=JSON.parse(raw);if(e.type==='snapshot'){clearTimeout(timeout);ws.off('message',on);resolve(e.room);}}
    ws.on('message',on);
  });
  const created=snapshot(a.ws);
  a.ws.send(JSON.stringify({type:'create',name:'Duo',duo:true}));
  const room=await created;
  const joined=snapshot(b.ws);
  b.ws.send(JSON.stringify({type:'join',id:room.id}));
  assert.equal((await joined).members.length,2);
});
test('origin configuration rejects wildcards and mixed protocols',()=>{
  assert.throws(()=>createApp({allowedWebOrigins:['*']}));
  assert.throws(()=>createApp({allowedWebOrigins:['https://example.com']}));
});
