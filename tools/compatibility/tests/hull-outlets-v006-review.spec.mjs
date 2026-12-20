import {test,expect} from '@playwright/test';
test('capture matched rear views of v005 and v006',async({page},info)=>{
  for(const revision of ['v005','v006'])for(const view of ['rear','rear_three_quarter']){
    await page.goto(`/hull-views-review.html?view=${view}&revision=${revision}`);
    await expect(page.locator('#status')).toHaveText(`Ready: ${view}`,{timeout:20000});
    await page.locator('#scene').screenshot({path:info.outputPath(`${revision}-${view}.png`)});
  }
});
