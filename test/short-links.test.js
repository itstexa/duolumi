import test from 'node:test';
import assert from 'node:assert/strict';
import { publicIPv4,resolveSharedUrl } from '../src/short-links.js';
test('private, local, documentation and reserved IPv4 addresses rejected',()=>{
  for(const ip of ['0.0.0.0','10.1.2.3','127.0.0.1','169.254.1.1','172.16.0.1','192.168.1.1','100.64.0.1','198.18.0.1','192.0.2.1','198.51.100.1','203.0.113.1','224.0.0.1','::1'])assert.equal(publicIPv4(ip),false,ip);
  assert.equal(publicIPv4('8.8.8.8'),true);
});
test('TikTok short links validate every redirect and never fetch canonical video',async()=>{
  const seen=[];
  const result=await resolveSharedUrl('https://vm.tiktok.com/abc/',async url=>{seen.push(url.href);return 'https://www.tiktok.com/@test/video/6718335390845095173?x=1';});
  assert.equal(result,'https://www.tiktok.com/@test/video/6718335390845095173');
  assert.equal(seen.length,1);
  for(const url of ['http://www.tiktok.com/t/x/','https://vm.tiktok.com.evil.test/x/','https://user@vm.tiktok.com/x/'])await assert.rejects(()=>resolveSharedUrl(url,()=>{throw Error('must not fetch');}));
  for(const dest of ['https://127.0.0.1/','https://www.tiktok.com.evil.test/t/x/','https://youtu.be/dQw4w9WgXcQ','http://vm.tiktok.com/x/'])await assert.rejects(()=>resolveSharedUrl('https://vm.tiktok.com/abc/',async()=>dest));
  let count=0;
  await assert.rejects(()=>resolveSharedUrl('https://vm.tiktok.com/abc/',async()=>{count++;return 'https://vm.tiktok.com/abc/';}));
  assert.equal(count,4);
});
