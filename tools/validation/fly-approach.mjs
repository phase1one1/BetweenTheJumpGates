// Exercise the assisted approach using public HUD controls in a browser room.
export async function useInWindowFlightPointer(page) {
  // Long headless Chromium flights use the same virtual stick available on
  // HTTP LAN origins. Native capture is exercised by flight-pointer-browser.
  await page.addInitScript(()=>{HTMLCanvasElement.prototype.requestPointerLock=undefined;});
}

export async function clickFlightControl(button,options) {
  const page=button.page();
  if(await page.locator('body').evaluate(body=>body.classList.contains('flying-pointer')))
    await page.keyboard.press('Escape');
  return button.click(options);
}

export async function engageFlight(page) {
  await page.waitForFunction(()=>document.getElementById('dock').textContent!=='Computer control' &&
    !document.getElementById('transitNotice').textContent.includes('clearing the arrival gate'));
  const canvas=page.locator('#space');
  if(await page.locator('body').evaluate(body=>!body.classList.contains('flying-pointer')))await canvas.click();
  else await canvas.focus();
}

export async function flyApproach(page,{timeout=65000}={}) {
  await engageFlight(page);
  await page.keyboard.down('g');
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(()=>
      document.querySelector('#bearing').classList.contains('in-range') &&
      !document.querySelector('#dock').hidden &&
      parseInt(document.querySelector('#speed').textContent)<3,null,{timeout});
  } catch (error) {
    const readout=await page.locator('#bearing,#speed,#combatNotice,#objective,#brakingAdvice').allTextContents();
    throw new Error('Approach did not arrive: '+readout.join(' / '),{cause:error});
  } finally {
    await page.keyboard.up('w');
    await page.keyboard.up('g');
  }
}
