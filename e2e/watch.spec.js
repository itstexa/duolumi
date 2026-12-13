import { test,expect } from '@playwright/test';

// This is intentionally a simulated third-party player, not a live TikTok integration test.
const mockTikTok = '<!doctype html><html><body data-state="paused" data-position="0"><script>'+
'const tell=(type,value)=>parent.postMessage({type,value,"x-tiktok-player":true},"http://localhost:3000");'+
'addEventListener("message",e=>{if(e.origin!=="http://localhost:3000"||e.source!==parent||!e.data["x-tiktok-player"])return;'+
'const d=e.data;if(d.type==="seekTo"){document.body.dataset.position=String(d.value);tell("onCurrentTime",{currentTime:d.value,duration:120});}'+
'if(d.type==="play"){document.body.dataset.state="playing";tell("onStateChange",1);}'+
'if(d.type==="pause"){document.body.dataset.state="paused";tell("onStateChange",2);}});'+
'setTimeout(()=>tell("onPlayerReady"),100);</script></body></html>';

async function intercept(context){
  await context.route('https://www.tiktok.com/player/**',route=>route.fulfill({contentType:'text/html',body:mockTikTok}));
}
test('two browser contexts share a room, simulated player controls, chat and reactions',async({browser})=>{
  const first=await browser.newContext({viewport:{width:1440,height:900}});
  const second=await browser.newContext({viewport:{width:390,height:844}});
  try{
    await intercept(first);await intercept(second);
    const a=await first.newPage(),b=await second.newPage();
    await a.goto('http://localhost:3000/');
    await a.locator('#name').fill('Ada');await a.locator('#room-name').fill('Duo test');
    await a.getByRole('button',{name:'Oda oluştur'}).click();
    await expect(a.locator('#title')).toHaveText('Duo test');
    await b.goto(a.url());await b.locator('#name').fill('Bora');
    await b.getByRole('button',{name:'Odaya katıl'}).click();
    await expect(a.locator('#members')).toContainText('Bora');await expect(b.locator('#title')).toHaveText('Duo test');
    await a.locator('#url').fill('https://www.tiktok.com/@test/video/6718335390845095173');await a.locator('#add button').click();
    const af=a.frameLocator('#video iframe').locator('body'),bf=b.frameLocator('#video iframe').locator('body');
    await expect(a.locator('#player-status')).toContainText('Hazır');await expect(b.locator('#player-status')).toContainText('Hazır');
    await expect(b.locator('#play')).toBeDisabled();
    await a.locator('#play').click();
    await expect(af).toHaveAttribute('data-state','playing');await expect(bf).toHaveAttribute('data-state','playing');
    await a.locator('#play').click();
    await expect(bf).toHaveAttribute('data-state','paused');
    await a.locator('#seek').fill('12');await a.locator('#seek-form button').click();
    await expect(bf).toHaveAttribute('data-position','12');
    await b.locator('#message').fill('Birlikte izliyoruz');await b.locator('#chat-form button').click();
    await expect(a.locator('#messages')).toContainText('Birlikte izliyoruz');
    await a.getByRole('button',{name:'Reaksiyon 😂'}).click();await expect(b.locator('#reaction-feed')).toContainText('😂');
    for(const width of [320,360,390,430,768,1024,1440,1920,2560,3840]){
      await b.setViewportSize({width,height:900});
      expect(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    }
    await a.locator('#leave').click();
    await expect(b.locator('#members')).toContainText('★ Bora');await expect(b.locator('#play')).toBeEnabled();
  }finally{await first.close();await second.close();}
});
