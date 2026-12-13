import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { Rooms } from './rooms.js';
import { resolveSharedUrl } from './short-links.js';

const SESSION_TTL = 24 * 60 * 60 * 1000;
const assets = {
  '/': ['../public/index.html','text/html; charset=utf-8'],
  '/app.js': ['../public/app.js','text/javascript; charset=utf-8'],
  '/players.js': ['../public/players.js','text/javascript; charset=utf-8'],
  '/style.css': ['../public/style.css','text/css; charset=utf-8'],
  '/brand.svg': ['../public/brand.svg','image/svg+xml'],
  '/together.svg': ['../public/together.svg','image/svg+xml'],
  '/media.js': ['./media.js','text/javascript; charset=utf-8'],
  '/sync.js': ['./sync.js','text/javascript; charset=utf-8']
};
const id = () => randomBytes(24).toString('base64url');
const cookie = req => /(?:^|;\s*)duolumi=([A-Za-z0-9_-]{32})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
const json = (res, status, body) => {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'});
  res.end(JSON.stringify(body));
};
const rate = (bucket, limit, windowMs = 10000) => {
  const now = Date.now();
  if (now - bucket.at >= windowMs) { bucket.at = now; bucket.count = 0; }
  return ++bucket.count <= limit;
};
async function body(req) {
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) throw new Error('İstek çok büyük.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export function createApp({ origin = 'http://localhost:3000', allowedWebOrigins = [] } = {}) {
  function validateOrigin(value) {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== value) throw new Error('Web origins must be exact HTTP(S) origins.');
    return url;
  }
  const parsed = validateOrigin(origin);
  const trusted = new Set([origin, ...allowedWebOrigins]);
  for (const value of trusted) {
    if (validateOrigin(value).protocol !== parsed.protocol) throw new Error('All web origins must use the PUBLIC_ORIGIN protocol.');
  }
  const socketOrigins = [...trusted].map(value => value.replace(/^http/, 'ws')).join(' ');
  const isWebOrigin = req => trusted.has(req.headers.origin);
  const secure = parsed.protocol === 'https:';
  const rooms = new Rooms();
  const sessions = new Map();
  const sessionRate = new Map();
  const getSession = (req, native = false) => {
    const key = native ? /^Bearer ([A-Za-z0-9_-]{32})$/.exec(req.headers.authorization ?? '')?.[1] : cookie(req);
    const s = sessions.get(key);
    return s && s.native === native && s.expires > Date.now() ? s : null;
  };
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), display-capture=()');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' https://www.youtube.com https://s.ytimg.com; style-src 'self'; frame-src https://www.youtube.com https://www.tiktok.com https://www.instagram.com; connect-src 'self' " + socketOrigins + "; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    if (secure) res.setHeader('Strict-Transport-Security','max-age=31536000');
    try {
      const path = new URL(req.url, origin).pathname;
      if (req.method === 'GET' && ['/healthz','/readyz'].includes(path)) return json(res, 200, {ok:true});
      if (['/api/session','/api/native/session'].includes(path) && req.method === 'POST') {
        const native = path === '/api/native/session';
        // Native credentials are separate bearer sessions, never browser cookies.
        // A missing Origin is not proof of identity; this endpoint issues guest identities only.
        if ((native ? req.headers.origin !== undefined || req.headers.cookie !== undefined : !isWebOrigin(req)) || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) return json(res,403,{error:'İstek reddedildi.'});
        const ip = req.socket.remoteAddress;
        if (!sessionRate.has(ip) && sessionRate.size >= 10000) return json(res,429,{error:'Çok fazla istek.'});
        const bucket = sessionRate.get(ip) ?? {at:Date.now(),count:0};
        sessionRate.set(ip,bucket);
        if (!rate(bucket, 100, 60000)) return json(res,429,{error:'Çok fazla istek.'});
        const existing = getSession(req, native);
        if (existing) return json(res,200,{id:existing.id,name:existing.name,...(native ? {expiresAt:existing.expires} : {})});
        if (native && req.headers.authorization !== undefined) return json(res,401,{error:'Oturum geçersiz veya süresi doldu.'});
        const data = await body(req);
        if (!data || typeof data.name !== 'string' || !data.name.trim() || data.name.length > 32) return json(res,400,{error:'1–32 karakterli bir isim gir.'});
        if (sessions.size >= 10000) return json(res,503,{error:'Sunucu dolu.'});
        const key = id();
        const user = {id:id(),name:data.name.trim(),native,expires:Date.now()+SESSION_TTL};
        sessions.set(key,user);
        if (native) return json(res,200,{id:user.id,name:user.name,token:key,expiresAt:user.expires});
        res.setHeader('Set-Cookie','duolumi='+key+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400'+(secure?'; Secure':''));
        return json(res,200,{id:user.id,name:user.name});
      }
      const asset = Object.hasOwn(assets,path) ? assets[path] : null;
      if (req.method !== 'GET' || !asset) return json(res,404,{error:'Bulunamadı.'});
      const content = await readFile(new URL(asset[0],import.meta.url));
      res.writeHead(200,{'Content-Type':asset[1],'Cache-Control':'no-cache'});
      res.end(content);
    } catch { if (!res.headersSent) json(res,400,{error:'İstek işlenemedi.'}); else res.end(); }
  });
  const wss = new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false});
  server.on('upgrade',(req,socket,head)=>{
    const native = req.url === '/ws/native';
    const user = getSession(req,native);
    const allowed = native ? (req.headers.origin === undefined || isWebOrigin(req)) && req.headers.cookie === undefined : req.url === '/ws' && isWebOrigin(req);
    if (!allowed || !user || wss.clients.size >= 2000) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return;
    }
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,user));
  });
  wss.on('connection',(ws,user)=>{
    let room = null, adding = false;
    const bucket = {at:Date.now(),count:0};
    ws.alive = true;
    ws.sessionExpiry = user.expires;
    ws.on('pong',()=>{ws.alive=true;});
    ws.on('error',()=>{ /* socket close performs cleanup */ });
    const send = data => { if (ws.readyState === 1) ws.send(JSON.stringify(data)); };
    send({type:'hello',user:{id:user.id,name:user.name}});
    ws.on('message',async(raw,binary)=>{
      try {
        if (binary || !rate(bucket, 50) || user.expires <= Date.now()) { ws.close(1008,'Policy violation'); return; }
        const event = JSON.parse(raw.toString());
        if (!event || typeof event !== 'object' || Array.isArray(event) || typeof event.type !== 'string') throw new Error('Geçersiz işlem.');
        if (event.type === 'ping') {
          if (!Number.isFinite(event.sentAt)) throw new Error('Geçersiz saat.');
          return send({type:'pong',sentAt:event.sentAt,serverAt:Date.now()});
        }
        if (event.type === 'create' || event.type === 'join') {
          if (room) throw new Error('Önce mevcut odadan ayrıl.');
          if (event.type === 'join' && (typeof event.id !== 'string' || !/^[A-Za-z0-9_-]{24}$/.test(event.id))) throw new Error('Geçersiz oda kodu.');
          const target = event.type === 'create' ? rooms.create(user,event).id : event.id;
          room = rooms.join(target,user,ws);
        } else if (event.type === 'leave') {
          rooms.disconnect(room,user.id,ws,true); room=null; send({type:'left'});
         } else if (event.type === 'add') {
          if (!room || room.members.get(user.id)?.socket !== ws) throw new Error('Önce odaya katıl.');
          if (adding) throw new Error('Önceki bağlantı işleniyor.');
          adding=true;
          const target=room;
          try {
            const url=await resolveSharedUrl(event.url);
            if (room!==target || ws.readyState!==1 || user.expires<=Date.now()) return;
            rooms.dispatch(target,user,ws,{...event,url});
          } finally { adding=false; }
        } else rooms.dispatch(room,user,ws,event);
      } catch (err) { send({type:'error',message:err instanceof SyntaxError ? 'Geçersiz mesaj.' : err.message}); }
    });
    ws.on('close',()=>rooms.disconnect(room,user.id,ws));
  });
  const timer = setInterval(()=>{
    rooms.sweep();
    for (const [key,s] of sessions) if (s.expires <= Date.now()) sessions.delete(key);
    for (const [ip,b] of sessionRate) if (Date.now()-b.at > 60000) sessionRate.delete(ip);
    for (const ws of wss.clients) {
      if (!ws.alive || ws.sessionExpiry <= Date.now()) ws.terminate();
      else { ws.alive=false; ws.ping(); }
    }
  },5000);
  timer.unref();
  return {server,rooms,close:()=>new Promise(resolve=>{
    clearInterval(timer); for(const ws of wss.clients) ws.terminate(); wss.close();
    server.close(resolve);
  })};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  const app = createApp({
    origin:process.env.PUBLIC_ORIGIN ?? 'http://localhost:'+port,
    allowedWebOrigins:(process.env.ALLOWED_WEB_ORIGINS ?? '').split(',').map(s=>s.trim()).filter(Boolean)
  });
  app.server.listen(port,'0.0.0.0',()=>console.log(JSON.stringify({event:'listening',port})));
  for(const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>{app.close().then(()=>process.exit(0));});
}
