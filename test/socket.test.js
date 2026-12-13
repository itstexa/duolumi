import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createApp } from '../src/server.js';

const origin='http://localhost:3000';
async function connect(base,name){
  const r=await fetch(base+'/api/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({name})});
  assert.equal(r.status,200);
  const user=await r.json(),cookie=r.headers.get('set-cookie').split(';')[0];
  return open(base,cookie,user);
}
async function open(base,cookie,user){
  const ws=new WebSocket(base.replace('http:','ws:')+'/ws',{origin,headers:{Cookie:cookie}});
  const inbox=[],waiting=[];
  ws.on('message',raw=>{
    const e=JSON.parse(raw);
    const i=waiting.findIndex(w=>w.predicate(e));
    if(i>=0){const w=waiting.splice(i,1)[0];clearTimeout(w.timer);w.resolve(e);}
    else inbox.push(e);
  });
  await once(ws,'open');
  const receive=(predicate)=>new Promise((resolve,reject)=>{
    const i=inbox.findIndex(predicate);
    if(i>=0)return resolve(inbox.splice(i,1)[0]);
    const w={predicate,resolve,timer:setTimeout(()=>{const n=waiting.indexOf(w);if(n>=0)waiting.splice(n,1);reject(new Error('Event timeout'));},3000)};
    waiting.push(w);
  });
  return {ws,user,cookie,send:e=>ws.send(JSON.stringify(e)),receive};
}
const snap=(client,predicate)=>client.receive(e=>e.type==='snapshot'&&predicate(e.room)).then(e=>e.room);
test('two authenticated sockets share playback, chat, reactions, reconnect and host transfer',async t=>{
  const app=createApp({origin});
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  t.after(()=>app.close());
  const base='http://127.0.0.1:'+app.server.address().port;
  const bad=await fetch(base+'/api/session',{method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/json'},body:'{"name":"Bad"}'});
  assert.equal(bad.status,403);
  const a=await connect(base,'A'),b=await connect(base,'B');
  a.send({type:'create',name:'Duo',duo:true});
  const created=await snap(a,r=>r.members.length===1);
  b.send({type:'join',id:created.id});
  await snap(a,r=>r.members.length===2);await snap(b,r=>r.members.length===2);
  a.send({type:'add',url:'https://www.tiktok.com/@test/video/6718335390845095173'});
  const added=await snap(a,r=>r.current?.provider==='tiktok');await snap(b,r=>r.current?.provider==='tiktok');
  b.send({type:'play',revision:added.playback.revision});assert.equal((await b.receive(e=>e.type==='error')).type,'error');
  a.send({type:'play',revision:added.playback.revision});
  const playing=await snap(a,r=>r.playback.status==='playing');await snap(b,r=>r.playback.status==='playing');
  a.send({type:'seek',position:12,revision:playing.playback.revision});
  const seeked=await snap(b,r=>r.playback.position===12);
  a.send({type:'pause',revision:seeked.playback.revision});await snap(b,r=>r.playback.status==='paused'&&r.playback.revision>seeked.playback.revision);
  b.send({type:'chat',text:'Merhaba'});await snap(a,r=>r.chat.some(m=>m.text==='Merhaba'));
  a.send({type:'react',emoji:'😂'});assert.equal((await b.receive(e=>e.type==='reaction')).emoji,'😂');
  b.ws.close();await once(b.ws,'close');await snap(a,r=>r.members.some(m=>m.id===b.user.id&&!m.online));
  const resumed=await open(base,b.cookie,b.user);resumed.send({type:'join',id:created.id});
  const restored=await snap(resumed,r=>r.members.length===2&&r.members.every(m=>m.online));
  assert.equal(restored.playback.status,'paused');assert.equal(restored.chat[0].text,'Merhaba');
  a.send({type:'leave'});await snap(resumed,r=>r.owner===b.user.id);
});
