import { Resolver } from 'node:dns/promises';
import { request } from 'node:https';
import { isIPv4 } from 'node:net';
import { resolveMedia } from './media.js';

const hosts=new Set(['vm.tiktok.com','vt.tiktok.com','www.tiktok.com','tiktok.com','m.tiktok.com']);
function shortLink(url){
  return hosts.has(url.hostname)&&(
    (['vm.tiktok.com','vt.tiktok.com'].includes(url.hostname)&&/^\/[A-Za-z0-9_-]{1,100}\/?$/.test(url.pathname))||
    /^\/t\/[A-Za-z0-9_-]{1,100}\/?$/.test(url.pathname));
}
function safeUrl(input){
  const url=new URL(input);
  if(url.protocol!=='https:'||url.username||url.password||url.port||!hosts.has(url.hostname))throw new Error('TikTok yönlendirmesi reddedildi.');
  return url;
}
export function publicIPv4(ip){
  if(!isIPv4(ip))return false;
  const [a,b,c]=ip.split('.').map(Number);
  return a!==0&&a!==10&&a!==127&&a<224&&
    !(a===100&&b>=64&&b<=127)&&!(a===169&&b===254)&&
    !(a===172&&b>=16&&b<=31)&&!(a===192&&(b===168||(b===0&&(c===0||c===2))||(b===88&&c===99)))&&
    !(a===198&&(b===18||b===19||(b===51&&c===100)))&&!(a===203&&b===0&&c===113);
}
async function redirect(url,signal){
  const resolver=new Resolver({timeout:2000,tries:1});
  const cancel=()=>resolver.cancel();
  signal.addEventListener('abort',cancel,{once:true});
  let addresses;
  try{signal.throwIfAborted();addresses=await resolver.resolve4(url.hostname);}
  finally{signal.removeEventListener('abort',cancel);}
  if(!addresses.length||addresses.some(ip=>!publicIPv4(ip)))throw new Error('TikTok adresi güvenli değil.');
  const pinned=addresses[0];
  return new Promise((resolve,reject)=>{
    const req=request(url,{
      method:'GET',signal,family:4,autoSelectFamily:false,agent:false,
      maxHeaderSize:8192,headers:{'User-Agent':'Duolumi link resolver','Accept':'text/html'},
      lookup:(_host,opts,callback)=>opts.all?callback(null,[{address:pinned,family:4}]):callback(null,pinned,4)
    },res=>{
      const location=res.headers.location,status=res.statusCode;
      res.destroy(); // only redirect headers; never read or proxy media
      if(![301,302,303,307,308].includes(status)||typeof location!=='string'||location.length>2048)reject(new Error('TikTok kısa bağlantısı açılamadı.'));
      else resolve(location);
    });
    req.on('error',reject);req.end();
  });
}
export async function resolveSharedUrl(input,transport=redirect){
  // Other providers and canonical links are parsed without network access.
  if(typeof input!=='string'||input.length>2048)return resolveMedia(input).url;
  let url;
  try{url=new URL(input.trim());}catch{return resolveMedia(input).url;}
  if(!shortLink(url))return resolveMedia(input).url;
  const signal=AbortSignal.timeout(7000);
  try{
    for(let i=0;i<4;i++){
      url=safeUrl(url.href);
      if(!shortLink(url)){
        const result=resolveMedia(url.href);
        if(result.provider!=='tiktok')throw new Error('Geçersiz TikTok videosu.');
        return result.url;
      }
      signal.throwIfAborted();
      url=safeUrl(new URL(await transport(url,signal),url).href);
    }
    if(!shortLink(url))return resolveMedia(url.href).url;
    throw new Error('Çok fazla yönlendirme.');
  }catch{throw new Error('Kısa TikTok bağlantısı çözülemedi. Videonun tam adresini kullan.');}
}
