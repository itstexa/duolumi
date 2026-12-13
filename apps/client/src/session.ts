import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type Session = {id:string;name:string;token?:string;expiresAt?:number};
export type Media = {key:string;provider:'tiktok'|'instagram'|'youtube';url:string;mode:'sync'|'together';addedBy:string};
export type Room = {id:string;name:string;owner:string;capacity:number;mode:'host'|'everyone';seq:number;members:{id:string;name:string;online:boolean;ready:boolean}[];current:Media|null;queue:Media[];history:Media[];chat:{id:string;name:string;text:string;at:number}[];playback:{revision:number;epoch:number;status:string}};
export type Event = {type:string;[key:string]:unknown};
export function apiOrigin() {
  const raw=process.env.EXPO_PUBLIC_API_URL || (Platform.OS==='web' && typeof location!=='undefined' ? location.origin : '');
  if(!raw) throw new Error('EXPO_PUBLIC_API_URL ayarlanmadı.');
  const url=new URL(raw);
  if(url.origin!==raw || !['https:','http:'].includes(url.protocol) || (!__DEV__ && Platform.OS!=='web' && url.protocol!=='https:')) throw new Error('Geçerli bir backend origin ve yayın sürümünde HTTPS gerekli.');
  if(Platform.OS==='web' && typeof location!=='undefined' && url.origin!==location.origin) throw new Error('Web istemcisi backend ile aynı origin üzerinden sunulmalıdır.');
  return url.origin;
}
const storageKey='duolumi.guest.v1';
async function stored(origin:string):Promise<Session|undefined>{
  if(Platform.OS==='web') return;
  try {
    const raw=await SecureStore.getItemAsync(storageKey);
    if(!raw)return;
    const parsed=JSON.parse(raw);
    if(parsed.origin===origin && typeof parsed.session?.token==='string' && parsed.session.expiresAt>Date.now())return parsed.session;
  } catch { /* invalid local entry: create a new guest */ }
}
export async function openSession(name:string):Promise<Session>{
  const origin=apiOrigin(),native=Platform.OS!=='web';
  const old=await stored(origin);
  async function request(token?:string){
    return fetch(origin+(native?'/api/native/session':'/api/session'),{method:'POST',credentials:native?'omit':'same-origin',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({name})});
  }
  let response=await request(old?.token);
  if(response.status===401&&old)response=await request();
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||'Oturum açılamadı.');
  if(typeof data.id!=='string'||typeof data.name!=='string')throw new Error('Geçersiz oturum yanıtı.');
  const session:Session={id:data.id,name:data.name,...(native?{token:data.token??old?.token,expiresAt:data.expiresAt}:{})};
  if(native){
    if(!session.token || !/^[A-Za-z0-9_-]{32}$/.test(session.token) || !session.expiresAt)throw new Error('Geçersiz native oturum.');
    await SecureStore.setItemAsync(storageKey,JSON.stringify({origin,session}));
  }
  return session;
}
export function openSocket(session:Session):WebSocket {
  const origin=apiOrigin(),ws=origin.replace(/^http/,'ws');
  if(Platform.OS==='web')return new WebSocket(ws+'/ws');
  // React Native supports native HTTP headers on WebSocket; browser WebSocket does not.
  const NativeWebSocket=WebSocket as unknown as new(url:string,protocols:string[],options:{headers:Record<string,string>})=>WebSocket;
  return new NativeWebSocket(ws+'/ws/native',[],{headers:{Authorization:'Bearer '+session.token,Origin:origin}});
}
export function inviteUrl(id:string){
  const origin=process.env.EXPO_PUBLIC_INVITE_ORIGIN||apiOrigin();
  const url=new URL(origin);
  if(url.origin!==origin||!['http:','https:'].includes(url.protocol))throw new Error('Geçersiz davet adresi.');
  return origin+'/?room='+id;
}
