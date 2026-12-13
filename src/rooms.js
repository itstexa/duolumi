import { randomBytes, randomUUID } from 'node:crypto';
import { resolveMedia } from './media.js';
import { initialPlayback, transition } from './sync.js';

const token = () => randomBytes(18).toString('base64url');
const fail = (message) => { throw new Error(message); };
export const REACTIONS = ['❤️', '😂', '😭', '😮', '🔥', '👏', '💀', '🥹'];
const text = (value, max) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max) fail('Geçersiz metin.');
  return value.trim();
};

export class Rooms {
  constructor(now = Date.now) { this.rooms = new Map(); this.now = now; }
  create(user, input) {
    if (this.rooms.size >= 1000) fail('Oda kapasitesi dolu.');
    const room = {
      id: token(), name: text(input.name, 60), capacity: input.duo === true ? 2 : 12,
      owner: user.id, mode: input.mode === 'everyone' ? 'everyone' : 'host',
      members: new Map(), queue: [], history: [], current: null, chat: [],
      playback: initialPlayback(this.now()), seq: 0, emptyAt: null
    };
    this.rooms.set(room.id, room);
    return room;
  }
  join(id, user, socket) {
    const room = this.rooms.get(id);
    if (!room) fail('Oda bulunamadı veya süresi doldu.');
    const existing = room.members.get(user.id);
    if (!existing && room.members.size >= room.capacity) fail('Oda dolu.');
    if (existing?.socket && existing.socket !== socket) existing.socket.close(4001, 'Session replaced');
    room.members.set(user.id, { id: user.id, name: user.name, socket, offlineAt: null, readyEpoch: existing?.readyEpoch ?? null });
    room.emptyAt = null;
    if (!room.members.has(room.owner)) room.owner = user.id;
    this.publish(room);
    return room;
  }
  disconnect(room, userId, socket, explicit = false) {
    const member = room?.members.get(userId);
    if (!member || member.socket !== socket) return;
    if (explicit) this.remove(room, userId);
    else { member.socket = null; member.offlineAt = this.now(); }
    this.publish(room);
  }
  remove(room, id) {
    room.members.delete(id);
    if (room.owner === id) {
      room.owner = [...room.members.values()].find(m => m.socket)?.id ?? room.members.keys().next().value ?? null;
    }
    if (!room.members.size) room.emptyAt = this.now();
  }
  sweep() {
    const now = this.now();
    for (const room of this.rooms.values()) {
      let changed = false;
      for (const member of room.members.values()) {
        if (member.offlineAt !== null && now - member.offlineAt >= 15000) { this.remove(room, member.id); changed = true; }
      }
      if (room.emptyAt !== null && now - room.emptyAt >= 600000) this.rooms.delete(room.id);
      else if (changed) this.publish(room);
    }
  }
  snapshot(room) {
    return {
      id: room.id, name: room.name, capacity: room.capacity, owner: room.owner, mode: room.mode,
      members: [...room.members.values()].map(({id, name, socket, readyEpoch}) => ({id, name, online: !!socket, ready: readyEpoch === room.playback.epoch})),
      current: room.current, queue: room.queue, history: room.history, chat: room.chat, playback: room.playback, seq: room.seq
    };
  }
  broadcast(room, event) {
    const payload = JSON.stringify(event);
    for (const {socket} of room.members.values()) {
      if (socket?.readyState === 1) {
        if (socket.bufferedAmount > 512 * 1024) socket.close(1013, 'Slow connection');
        else socket.send(payload);
      }
    }
  }
  publish(room) { room.seq++; this.broadcast(room, { type: 'snapshot', room: this.snapshot(room) }); }
  changeMedia(room, media) { room.current = media ?? null; room.playback = initialPlayback(this.now(), room.playback); }
  next(room) {
    if (room.current) { room.history.push(room.current); if (room.history.length > 50) room.history.shift(); }
    this.changeMedia(room, room.queue.shift());
  }
  dispatch(room, user, socket, event) {
    if (room?.members.get(user.id)?.socket !== socket) fail('Önce odaya katıl.');
    const control = room.owner === user.id || room.mode === 'everyone';
    const authorize = () => { if (!control) fail('Bu işlemi oda yöneticisi yapabilir.'); };
    const revision = () => { if (event.revision !== room.playback.revision) fail('Oda durumu değişti, yeniden dene.'); };
    switch (event.type) {
      case 'add': {
        if (room.queue.length >= 50) fail('Video kuyruğu dolu.');
        const item = { ...resolveMedia(event.url), key: randomUUID(), addedBy: user.name };
        if (!room.current) this.changeMedia(room, item);
        else room.queue.push(item);
        break;
      }
      case 'remove': {
        authorize();
        const index = room.queue.findIndex(i => i.key === event.key);
        if (index === -1) fail('Video kuyrukta bulunamadı.');
        room.queue.splice(index, 1);
        break;
      }
      case 'next': authorize(); revision(); this.next(room); break;
      case 'previous': {
        authorize(); revision();
        if (!room.history.length) fail('Önceki video yok.');
        if (room.current && room.queue.length >= 50) fail('Video kuyruğu dolu.');
        if (room.current) room.queue.unshift(room.current);
        this.changeMedia(room, room.history.pop());
        break;
      }
      case 'play': case 'pause': case 'seek': case 'replay': case 'ended': {
        authorize(); revision();
        if (!room.current || room.current.mode !== 'sync') fail('Bu videoda ortak oynatma kontrolü yok.');
        if (event.type === 'ended' && (room.owner !== user.id || room.playback.status !== 'playing')) fail('Video bitişi geçersiz.');
        if (event.type === 'ended' && room.queue.length) this.next(room);
        else room.playback = transition(room.playback, event, this.now());
        break;
      }
      case 'ready':
        if (room.current?.mode !== 'together' || event.epoch !== room.playback.epoch) fail('Bu video için hazır olma işlemi geçersiz.');
        room.members.get(user.id).readyEpoch = event.ready === true ? room.playback.epoch : null;
        break;
      case 'playNow': {
        authorize(); revision();
        const index = room.queue.findIndex(i => i.key === event.key);
        if(index===-1) fail('Video kuyrukta bulunamadı.');
        const [item]=room.queue.splice(index,1);
        if(room.current){room.history.push(room.current);if(room.history.length>50)room.history.shift();}
        this.changeMedia(room,item);
        break;
      }
      case 'move': {
        authorize();
        const index=room.queue.findIndex(i=>i.key===event.key);
        const next=index+event.direction;
        if(index<0||![-1,1].includes(event.direction)||next<0||next>=room.queue.length)fail('Video taşınamadı.');
        [room.queue[index],room.queue[next]]=[room.queue[next],room.queue[index]];
        break;
      }
      case 'mode':
        if (room.owner !== user.id || !['host','everyone'].includes(event.mode)) fail('Bu ayarı yalnızca oda sahibi değiştirebilir.');
        room.mode = event.mode; break;
      case 'chat':
        room.chat.push({ id: randomUUID(), user: user.id, name: user.name, text: text(event.text, 500), at: this.now() });
        if (room.chat.length > 60) room.chat.shift();
        break;
      case 'react':
        if (!REACTIONS.includes(event.emoji)) fail('Geçersiz reaksiyon.');
        this.broadcast(room, { type: 'reaction', emoji: event.emoji, name: user.name }); return;
      default: fail('Bilinmeyen işlem.');
    }
    this.publish(room);
  }
}
