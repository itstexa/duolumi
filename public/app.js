import { players } from './players.js';
import { targetPosition,clockSample,shouldCorrect } from './sync.js';
const $=id=>document.getElementById(id);
let socket,user,room,player,mediaKey=null,offset=0,bestRtt=Infinity,lastCorrection=0,lastRevision=-1,joinId=null,retry=0,reconnectTimer,noticeTimer,reactionTimer;
let pending=null;
const inviteCode=new URLSearchParams(location.search).get('room');
if(inviteCode && /^[A-Za-z0-9_-]{24}$/.test(inviteCode)) $('room-code').value=inviteCode;
function notice(message){$('notice').textContent=message;$('notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{$('notice').hidden=true;},6000);}
function send(event){if(socket?.readyState!==WebSocket.OPEN){notice('Bağlantı kuruluyor.');return false;}socket.send(JSON.stringify(event));return true;}
function command(type,extra={}){if(room)send({type,revision:room.playback.revision,...extra});}
function status(value){$('connection').textContent=value;}
function canControl(){return room&&(room.owner===user?.id||room.mode==='everyone');}
function sync(force=false){
  if(!room||!player?.ready||room.current?.mode!=='sync')return;
  const p=room.playback;
  let target=targetPosition(p,Date.now()+offset);
  const duration=player.duration();
  if(Number.isFinite(duration)&&duration>0)target=Math.min(target,Math.max(0,duration-.1));
  if(force||p.revision!==lastRevision){
    player.seek(target);
    if(p.status==='playing')player.play();else player.pause();
    lastRevision=p.revision;lastCorrection=Date.now();
  }else if(!player.buffering()&&shouldCorrect(player.time(),target,lastCorrection,Date.now())){
    player.seek(target);if(p.status==='playing')player.play();else player.pause();lastCorrection=Date.now();
  }
}
function mount(){
  const current=room.current;
  if(mediaKey===(current?.key??null)&&$('video').childElementCount)return;
  player?.destroy();player=null;mediaKey=current?.key??null;lastRevision=-1;
  $('external').hidden=!current;
  $('provider').textContent=current?({tiktok:'TikTok',youtube:'YouTube',instagram:'Instagram'}[current.provider]):'Birlikte izleyin';
  if(!current){
    const empty=document.createElement('div');empty.className='empty';empty.textContent='İlk videonu ekle. Bir bağlantı yeter.';$('video').replaceChildren(empty);$('player-status').textContent='';return;
  }
  $('external').href=current.url;
  $('player-status').textContent=current.mode==='together'?'Birlikte modu · Instagram oynatmayı herkes kendi başlatır. Embed çalışmazsa kaynağında aç.':'Oynatıcı yükleniyor…';
  const key=mediaKey;
  player=players[current.provider]($('video'),current,event=>{
    if(mediaKey!==key||!room)return;
    if(event==='ready'){$('player-status').textContent='Hazır · oda kontrolünü kullan.';sync(true);}
    if(event==='playing')$('player-status').textContent='Oynatılıyor';
    if(event==='buffering')$('player-status').textContent='Video yükleniyor…';
    if(event==='blocked')$('player-status').textContent='Tarayıcı oynatmayı engelledi. Oynatıcıya dokun veya Eşitle’yi dene.';
    if(event==='error')$('player-status').textContent='Video açılamadı. Kaynağında açmayı veya başka video eklemeyi dene.';
    if(event==='ended'&&room.owner===user?.id&&room.playback.status==='playing'&&player?.ready){
      const duration=player.duration(),actual=player.time();
      if(Number.isFinite(duration)&&duration>0&&Number.isFinite(actual)&&actual>=duration-2&&targetPosition(room.playback,Date.now()+offset)>=duration-3)command('ended');
    }
  });
}
function render(){
  $('lobby').hidden=!!room;$('room').hidden=!room;
  if(!room){player?.destroy();player=null;mediaKey=null;$('video').replaceChildren();return;}
  $('title').textContent=room.name;
  $('members').replaceChildren(...room.members.map(m=>{const el=document.createElement('span');el.className='member'+(m.online?'':' offline');el.textContent=(m.id===room.owner?'★ ':'')+m.name+(m.id===user.id?' (sen)':'')+(m.online?(room.current?.mode==='together'&&m.ready?' · hazır':''):' · yeniden bağlanıyor');return el;}));
  mount();sync();
  const control=canControl(),hasSync=room.current?.mode==='sync';
  for(const key of ['play','replay','seek'])$(key).disabled=!control||!hasSync;
  $('seek-form').hidden=!hasSync;$('seek-form').querySelector('button').disabled=!control;
  $('resync').disabled=!hasSync;
  $('ready').hidden=room.current?.mode!=='together';
  $('ready').textContent=room.members.find(m=>m.id===user.id)?.ready?'Hazır değilim':'Hazırım';
  $('play').textContent=room.playback.status==='playing'?'Duraklat':'Oynat';
  $('next').disabled=!control||!room.current;$('previous').disabled=!control||!room.history.length;
  $('mode').value=room.mode;$('mode').disabled=room.owner!==user.id;
  $('queue-count').textContent=room.queue.length;$('queue-empty').hidden=!!room.queue.length;
  $('queue-list').replaceChildren(...room.queue.map(item=>{
    const li=document.createElement('li'),a=document.createElement('a'),b=document.createElement('button'),actions=document.createElement('span');actions.className='queue-actions';
    a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=item.provider+' · '+item.addedBy;
    b.textContent='×';b.setAttribute('aria-label','Kuyruktan çıkar');b.disabled=!control;b.onclick=()=>command('remove',{key:item.key});const action=(label,title,type,extra)=>{const el=document.createElement('button');el.textContent=label;el.title=title;el.setAttribute('aria-label',title);el.disabled=!control;el.onclick=()=>command(type,{key:item.key,...extra});return el;};
    actions.append(action('▶','Şimdi oynat','playNow',{}),action('↑','Yukarı taşı','move',{direction:-1}),action('↓','Aşağı taşı','move',{direction:1}),b);li.append(a,actions);return li;
  }));
  const list=$('messages');
  const atBottom=list.scrollHeight-list.scrollTop-list.clientHeight<50;
  const last=room.chat.at(-1)?.id??'';
  if(list.dataset.last!==last){
    list.replaceChildren(...room.chat.map(m=>{const li=document.createElement('li'),name=document.createElement('b');name.textContent=m.name;li.append(name,document.createTextNode(m.text));return li;}));
    list.dataset.last=last;if(atBottom)list.scrollTop=list.scrollHeight;
  }
}
function connect(){
  clearTimeout(reconnectTimer);
  status('Bağlanıyor…');
  const ws=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/ws');
  socket=ws;
  ws.onopen=()=>{if(socket!==ws)return;status('Çevrimiçi');retry=0;bestRtt=Infinity;send({type:'ping',sentAt:Date.now()});if(joinId)send({type:'join',id:joinId});else if(pending){send(pending);pending=null;}};
  ws.onmessage=e=>{
    if(socket!==ws)return;
    const event=JSON.parse(e.data);
    if(event.type==='hello')user=event.user;
    if(event.type==='snapshot'){
      if(room?.id===event.room.id&&event.room.seq<room.seq)return;
      const changed=room?.id!==event.room.id;
      room=event.room;joinId=room.id;
      if(changed)$('messages').dataset.last='__new';
      history.replaceState(null,'','/?room='+room.id);
      render();
    }
    if(event.type==='pong'){
      const sample=clockSample(event.sentAt,Date.now(),event.serverAt);
      if(sample.rtt>=0&&sample.rtt<bestRtt){bestRtt=sample.rtt;offset=sample.offset;}
    }
    if(event.type==='reaction'){
      $('reaction-feed').textContent=event.emoji+' '+event.name;clearTimeout(reactionTimer);reactionTimer=setTimeout(()=>{$('reaction-feed').textContent='';},2500);
    }
    if(event.type==='error'){
      notice(event.message);
      if(!room||event.message==='Oda bulunamadı veya süresi doldu.'){joinId=null;room=null;render();}
    }
    if(event.type==='left'){room=null;joinId=null;history.replaceState(null,'','/');render();}
  };
  ws.onclose=e=>{
    if(socket!==ws)return;
    status('Bağlantı kesildi');
    if(e.code===4001){notice('Oturum başka bir sekmede açıldı.');return;}
    if(joinId||pending){if(retry>=8){$('room-code').value=joinId??'';joinId=null;pending=null;room=null;render();notice('Bağlantı kurulamadı. Odaya tekrar katılmayı dene.');return;}status('Yeniden bağlanıyor…');reconnectTimer=setTimeout(connect,Math.min(10000,500*2**Math.min(retry++,5)));}
  };
}
$('entry').addEventListener('submit',async e=>{
  e.preventDefault();const submitter=e.submitter;
  if(socket?.readyState===WebSocket.CONNECTING)return;
  const action=submitter?.value??'create';
  const code=$('room-code').value.trim();
  if(action==='join'&&!/^[A-Za-z0-9_-]{24}$/.test(code)){notice('Geçerli oda kodunu gir.');return;}
  submitter && (submitter.disabled=true);
  try{
    const response=await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:$('name').value})});
    const result=await response.json();if(!response.ok)throw new Error(result.error);
    user=result;
    const event=action==='join'?{type:'join',id:code}:{type:'create',name:$('room-name').value.trim()||'Bizim odamız',duo:$('duo').checked};
    if(socket?.readyState===WebSocket.OPEN)send(event);else{pending=event;connect();}
  }catch(err){notice(err.message||'Oturum açılamadı.');}finally{if(submitter)submitter.disabled=false;}
});
$('add').onsubmit=e=>{e.preventDefault();if(send({type:'add',url:$('url').value}))$('url').value='';};
$('chat-form').onsubmit=e=>{e.preventDefault();if(send({type:'chat',text:$('message').value}))$('message').value='';};
$('play').onclick=()=>command(room.playback.status==='playing'?'pause':'play');
$('next').onclick=()=>command('next');$('previous').onclick=()=>command('previous');$('replay').onclick=()=>command('replay');
$('resync').onclick=()=>sync(true);
$('ready').onclick=()=>command('ready',{epoch:room.playback.epoch,ready:!room.members.find(m=>m.id===user.id)?.ready});
$('seek-form').onsubmit=e=>{e.preventDefault();command('seek',{position:Number($('seek').value)});};
$('mode').onchange=()=>command('mode',{mode:$('mode').value});
$('leave').onclick=()=>{if(socket?.readyState===WebSocket.OPEN)send({type:'leave'});else{joinId=null;room=null;clearTimeout(reconnectTimer);history.replaceState(null,'','/');render();}};
$('invite').onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+'/?room='+room.id);notice('Davet bağlantısı kopyalandı.');}catch{notice('Oda kodu: '+room.id);}};
for(const emoji of ['❤️','😂','😭','😮','🔥','👏','💀','🥹']){const b=document.createElement('button');b.textContent=emoji;b.setAttribute('aria-label','Reaksiyon '+emoji);b.onclick=()=>send({type:'react',emoji});$('reactions').append(b);}
setInterval(()=>{if(socket?.readyState===WebSocket.OPEN){send({type:'ping',sentAt:Date.now()});if(bestRtt>1000)bestRtt=Infinity;}},5000);
setInterval(()=>{if(room){sync();$('position').textContent=room.current?.mode==='sync'?Math.floor(targetPosition(room.playback,Date.now()+offset))+' sn':'';}},1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){bestRtt=Infinity;if(socket?.readyState===WebSocket.OPEN){send({type:'ping',sentAt:Date.now()});sync(true);}}});
