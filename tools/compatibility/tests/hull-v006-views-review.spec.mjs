import {test,expect} from '@playwright/test';
test('capture eight orthographic views of the v006 WIP hull',async({page},info)=>{
  for(const view of ['front','rear','left','right','top','bottom','front_three_quarter','rear_three_quarter']){
    await page.goto(`/hull-views-review.html?view=${view}&revision=v006`);
    await expect(page.locator('#status')).toHaveText(`Ready: ${view}`,{timeout:20000});
    await page.locator('#scene').screenshot({path:info.outputPath(`${view}.png`)});
  }
});
