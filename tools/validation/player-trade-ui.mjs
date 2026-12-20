import { expect } from '@playwright/test';

export const approval = desk=>desk.getByRole('button',{name:'Approve current offer'});
export const exchangeComplete = desk=>desk.getByText('Exchange completed with both captains.',{exact:true});

// Docked player trade starts in the Trading post panel "Trade with other captains" (the Hail contact button no longer opens it).
export const tradeRow = (page,partner)=>page.locator('.trade-request-rows li').filter({has:page.locator('strong',{hasText:new RegExp('^'+partner+'$')})});
export const requestPopup = page=>page.getByRole('dialog',{name:'Trade request'});

export async function openTradingPost(page) {
  await page.locator('#portServices [data-service="market"]').click();
  await expect(page.locator('.trade-request-panel')).toBeVisible();
}

export async function requestTrade(page,partner) {
  if(!await page.locator('.trade-request-panel').isVisible())await openTradingPost(page);
  const row=tradeRow(page,partner);
  await expect(row.getByRole('button',{name:'Request trade'})).toBeEnabled();
  await row.getByRole('button',{name:'Request trade'}).click();
  await expect(row).toContainText('Waiting for '+partner);
}

export async function answerTradeRequest(page,answer) {
  const popup=requestPopup(page);
  await expect(popup).toBeVisible();
  await popup.getByRole('button',{name:answer,exact:true}).click();
  await expect(popup).toBeHidden();
}

export async function startTrade(sender,recipient,partner,{item,credits,crates}={}) {
  await requestTrade(sender,partner);
  await answerTradeRequest(recipient,'Accept');
  const desk=sender.getByRole('dialog',{name:'Player trade'});
  const other=recipient.getByRole('dialog',{name:'Player trade'});
  await expect(desk).toBeVisible();await expect(other).toBeVisible();
  if (item) await desk.getByRole('button',{name:'Offer '+item,exact:true}).click();
  if (credits) await desk.getByRole('spinbutton',{name:'Credits',exact:true}).fill(String(credits));
  if (crates) await desk.getByRole('spinbutton',{name:'Seal crates',exact:true}).fill(String(crates));
  if(credits || crates)await desk.getByRole('button',{name:'Update credits and cargo'}).click();
  return [desk,other];
}

export async function offerCredits(desk,amount) {
  await desk.getByRole('spinbutton',{name:'Credits',exact:true}).fill(String(amount));
  await desk.getByRole('button',{name:'Update credits and cargo'}).click();
}

export async function closeTrade(desk) {
  await desk.getByRole('button',{name:'Close player trade'}).click();
  await expect(desk).toBeHidden();
}
