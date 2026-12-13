// Shared by browser and server. No network requests or arbitrary embed markup.
export const capabilities = Object.freeze({
  tiktok: Object.freeze({ embed: true, play: true, pause: true, seek: true, time: true, duration: true, ended: true, mode: 'sync' }),
  youtube: Object.freeze({ embed: true, play: true, pause: true, seek: true, time: true, duration: true, ended: true, mode: 'sync' }),
  instagram: Object.freeze({ embed: true, play: false, pause: false, seek: false, time: false, duration: false, ended: false, mode: 'together' })
});

export function resolveMedia(input) {
  if (typeof input !== 'string' || input.length > 2048) throw new Error('Geçersiz video bağlantısı.');
  let u;
  try { u = new URL(input.trim()); } catch { throw new Error('Tam video bağlantısını yapıştır.'); }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) throw new Error('Yalnızca güvenli HTTPS bağlantıları desteklenir.');
  const host = u.hostname;
  const path = u.pathname;
  let provider, id, url, embed;
  if (['www.tiktok.com', 'tiktok.com', 'm.tiktok.com'].includes(host)) {
    id = path.match(/^\/@[A-Za-z0-9_.-]+\/video\/(\d{15,25})\/?$/)?.[1];
    if (!id) throw new Error('TikTok uygulamasından tam video bağlantısını al. Kısa bağlantılar henüz desteklenmiyor.');
    provider = 'tiktok';
    url = 'https://www.tiktok.com' + path.replace(/\/$/, '');
    embed = 'https://www.tiktok.com/player/v1/' + id + '?autoplay=0&loop=0&rel=0&description=1&music_info=1';
  } else if (['vm.tiktok.com', 'vt.tiktok.com'].includes(host)) {
    throw new Error('Kısa TikTok bağlantısını tarayıcıda açıp tam video adresini kopyala.');
  } else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(host)) {
    id = host === 'youtu.be' ? path.match(/^\/([^/]+)\/?$/)?.[1] :
      path === '/watch' ? u.searchParams.get('v') : path.match(/^\/(?:shorts|embed)\/([^/]+)\/?$/)?.[1];
    if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) throw new Error('Geçerli bir YouTube videosu ekle.');
    provider = 'youtube';
    url = 'https://www.youtube.com/watch?v=' + id;
    embed = 'https://www.youtube.com/embed/' + id;
  } else if (['instagram.com', 'www.instagram.com'].includes(host)) {
    const match = path.match(/^\/(reel|reels|p)\/([A-Za-z0-9_-]{3,64})\/?$/);
    if (!match) throw new Error('Geçerli bir Instagram Reels veya gönderi bağlantısı ekle.');
    provider = 'instagram';
    id = match[2];
    url = 'https://www.instagram.com/' + (match[1] === 'p' ? 'p' : 'reel') + '/' + id + '/';
    embed = url + 'embed/';
  } else {
    throw new Error('Bu bağlantı desteklenmiyor.');
  }
  return { provider, id, url, embed, mode: capabilities[provider].mode };
}
