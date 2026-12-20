import {test,expect} from '@playwright/test';
test('capture eight fixed orthographic views of the WIP Meridian hull',async({page},info)=>{
  for(const view of ['front','rear','left','right','top','bottom','front_three_quarter','rear_three_quarter']){
    await page.goto(`/hull-views-review.html?view=${view}`);
    await expect(page.locator('#status')).toHaveText(`Ready: ${view}`,{timeout:20000});
    await page.locator('#scene').screenshot({path:info.outputPath(`${view}.png`)});
  }
});
