// Providers expose only documented commands. Local player events never become room commands
// except an explicit ended notification from the host, guarded by the room revision.
function frame(container, url, title) {
  const el = document.createElement('iframe');
  el.title = title; el.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
  el.allowFullscreen = true; el.referrerPolicy = 'strict-origin-when-cross-origin';
  el.src = url; container.replaceChildren(el); return el;
}
const finite = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
export function mountTikTok(container, media, notify) {
  const el = frame(container,media.embed,'TikTok video');
  let ready=false, time=null, duration=null, state=-1;
  const receive = e => {
    if (e.origin !== 'https://www.tiktok.com' || e.source !== el.contentWindow) return;
    const d=e.data;
    if (!d || d['x-tiktok-player'] !== true || typeof d.type !== 'string') return;
    if (d.type==='onPlayerReady') {ready=true;notify('ready');}
    if (d.type==='onCurrentTime' && finite(d.value?.currentTime) && finite(d.value?.duration)) {
      time=d.value.currentTime;duration=d.value.duration;
    }
    if (d.type==='onStateChange' && [-1,0,1,2,3].includes(d.value)) {
      state=d.value;
      if(state===0) notify('ended');
      if(state===3) notify('buffering');
      if(state===1) notify('playing');
    }
    if (d.type==='onError' || d.type==='onPlayerError') notify(d.value?.errorCode===3002?'blocked':'error');
  };
  window.addEventListener('message',receive);
  const send=(type,value)=>{if(ready)el.contentWindow?.postMessage({type,value,'x-tiktok-player':true},'https://www.tiktok.com');};
  return {get ready(){return ready;},time:()=>time,duration:()=>duration,buffering:()=>state===3,
    play:()=>send('play'),pause:()=>send('pause'),seek:n=>send('seekTo',n),
    destroy:()=>{window.removeEventListener('message',receive);el.remove();}};
}

let ytLoader;
function loadYouTube(){
  if(window.YT?.Player)return Promise.resolve(window.YT);
  if(!ytLoader) ytLoader=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://www.youtube.com/iframe_api';
    const timeout=setTimeout(()=>{script.remove();reject(new Error('YouTube yüklenemedi.'));},15000);
    window.onYouTubeIframeAPIReady=()=>{clearTimeout(timeout);resolve(window.YT);};
    script.onerror=()=>{clearTimeout(timeout);script.remove();reject(new Error('YouTube yüklenemedi.'));};
    document.head.append(script);
  }).catch(err=>{ytLoader=null;throw err;});
  return ytLoader;
}
export function mountYouTube(container,media,notify){
  let player,ready=false,disposed=false,state=-1;
  const node=document.createElement('div');container.replaceChildren(node);
  loadYouTube().then(YT=>{
    if(disposed)return;
    player=new YT.Player(node,{videoId:media.id,playerVars:{playsinline:1,autoplay:0,origin:location.origin,rel:0},events:{
      onReady:()=>{if(!disposed){ready=true;notify('ready');}},
      onStateChange:e=>{if(disposed)return;state=e.data;if(state===0)notify('ended');if(state===3)notify('buffering');if(state===1)notify('playing');},
      onError:()=>{if(!disposed)notify('error');},
      onAutoplayBlocked:()=>{if(!disposed)notify('blocked');}
    }});
  }).catch(()=>{if(!disposed)notify('error');});
  return {get ready(){return ready;},time:()=>ready?player.getCurrentTime():null,duration:()=>ready?player.getDuration():null,
    buffering:()=>state===3,play:()=>{if(ready)player.playVideo();},pause:()=>{if(ready)player.pauseVideo();},
    seek:n=>{if(ready)player.seekTo(n,true);},destroy:()=>{disposed=true;player?.destroy();node.remove();}};
}
export function mountInstagram(container,media){
  const el=frame(container,media.embed,'Instagram gönderisi (manuel oynatma)');
  return {ready:false,destroy:()=>el.remove()};
}
export const players={tiktok:mountTikTok,youtube:mountYouTube,instagram:mountInstagram};
