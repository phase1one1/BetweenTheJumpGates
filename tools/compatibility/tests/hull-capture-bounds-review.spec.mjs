import {test,expect} from '@playwright/test';
test('inspect hull canvas and element screenshot dimensions',async({page})=>{
  await page.goto('/hull-views-review.html?view=rear&revision=v006');
  await expect(page.locator('#status')).toHaveText('Ready: rear',{timeout:20000});
  const layout=await page.locator('#scene').evaluate(el=>{
    const r=el.getBoundingClientRect(),s=getComputedStyle(el);
    return {x:r.x,y:r.y,width:r.width,height:r.height,canvasWidth:el.width,canvasHeight:el.height,clientWidth:el.clientWidth,clientHeight:el.clientHeight,dpr:devicePixelRatio,display:s.display,transform:s.transform,bodyZoom:getComputedStyle(document.body).zoom};
  });
  const shot=await page.locator('#scene').screenshot();
  const png={width:shot.readUInt32BE(16),height:shot.readUInt32BE(20)};
  console.log('CAPTURE_BOUNDS',JSON.stringify({layout,png}));
  expect(layout.canvasWidth).toBe(640);expect(layout.canvasHeight).toBe(480);
  expect(layout.width).toBe(640);expect(layout.height).toBe(480);
  expect(png.width).toBe(640);
  // Controlled diagnostic only: align the same canvas to an integer page Y.
  await page.locator('#scene').evaluate(el=>{const y=el.getBoundingClientRect().y;el.style.transform=`translateY(${Math.ceil(y)-y}px)`;});
  const alignedY=await page.locator('#scene').evaluate(el=>el.getBoundingClientRect().y);
  const aligned=await page.locator('#scene').screenshot();
  const alignedPng={width:aligned.readUInt32BE(16),height:aligned.readUInt32BE(20)};
  console.log('ALIGNED_BOUNDS',JSON.stringify({y:alignedY,png:alignedPng}));
  expect(alignedY).toBe(Math.ceil(layout.y));
  expect(alignedPng).toEqual({width:640,height:480});
});
