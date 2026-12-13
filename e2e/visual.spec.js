import { test,expect } from '@playwright/test';
test('landing and empty room remain responsive in both themes',async({page},testInfo)=>{
  for(const colorScheme of ['light','dark']){
    await page.emulateMedia({colorScheme});
    for(const width of [320,360,375,390,430,768,1024,1440,1920,2560,3840]){
      await page.setViewportSize({width,height:900});
      await page.goto('/');
      await expect(page.locator('.hero-art')).toBeVisible();
      expect(await page.locator('.hero-art').evaluate(img=>img.complete&&img.naturalWidth>0)).toBeTruthy();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
      if([390,1440].includes(width))await page.screenshot({path:testInfo.outputPath('landing-'+colorScheme+'-'+width+'.png'),fullPage:true});
    }
    await page.setViewportSize({width:390,height:844});
    await page.locator('#name').fill('Ada');
    await page.getByRole('button',{name:'Oda oluştur'}).click();
    await expect(page.locator('#title')).toBeVisible();
    await page.screenshot({path:testInfo.outputPath('room-'+colorScheme+'-390.png'),fullPage:true});
    await page.setViewportSize({width:1440,height:900});
    await page.screenshot({path:testInfo.outputPath('room-'+colorScheme+'-1440.png'),fullPage:true});
    await page.locator('#leave').click();
    await expect(page.locator('#entry')).toBeVisible();
  }
});
