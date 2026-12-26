// Law and boarding notices (`account.lawNotice`) are one-shot messages, but some 30 call sites only ever set the text and nothing cleared it,
// so a notice such as "Local warrant cleared." stayed on the account (and in the save) and came back as a banner whenever the law panel
// changed (owner 2026-12-05). Each tick a pilot's notice ages; one that has not changed for NOTICE_SECONDS is cleared. The age lives on the
// pilot, not the account, so it is never saved: a notice loaded from an old save simply expires NOTICE_SECONDS after the seat joins.
export const NOTICE_SECONDS=30;

// Which notices are good news (pay, a prize, a commendation): the client must not draw them as a red alert. Only the wording is held, never
// saved, and capped.
const good=new Set();
export function goodNews(text){
  if(text){good.delete(text);good.add(text);if(good.size>100)good.delete(good.values().next().value);}
  return text;
}
export const isGoodNews=text=>good.has(text);

export function ageLawNotice(pilot,dt) {
  const account=pilot?.account;
  if(!account?.lawNotice){pilot && (pilot.lawNoticeSeen=undefined);return;}
  if(pilot.lawNoticeSeen!==account.lawNotice){pilot.lawNoticeSeen=account.lawNotice;pilot.lawNoticeAge=0;return;}
  pilot.lawNoticeAge=(Number.isFinite(pilot.lawNoticeAge)?pilot.lawNoticeAge:0)+(Number.isFinite(dt)?dt:0);
  if(pilot.lawNoticeAge>=NOTICE_SECONDS){account.lawNotice='';pilot.lawNoticeSeen=undefined;pilot.lawNoticeAge=0;}
}
