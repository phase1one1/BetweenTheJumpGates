// The Credits page of Settings, built from sound-credits.json (committed data: title, author, source URL, licence).
// Pure DOM building: the document and the credits are passed in, so a Node test can check it.
export function creditLines(credits){
  return credits.required.map(c=>({text:`"${c.title}" by ${c.author}, ${c.licence}. Edited for the game. ${c.use}.`,source:c.source,licenceUrl:c.licenceUrl}));
}
// Fill the Credits page (once). Returns false when there is no place for it.
export function mountSoundCredits(credits,doc=globalThis.document){
  const page=doc?.getElementById?.('settingsCredits');
  if(!page || doc.getElementById('soundCredits'))return false;
  const box=doc.createElement('div');box.id='soundCredits';
  const list=doc.createElement('ul');
  for(const line of creditLines(credits)){
    const item=doc.createElement('li');item.append(line.text+' ');
    for(const [label,href] of [['Source',line.source],['Licence',line.licenceUrl]]){
      const link=doc.createElement('a');link.href=href;link.textContent=label;link.target='_blank';link.rel='noopener noreferrer';
      item.append(link,' ');
    }
    list.append(item);
  }
  const more=doc.createElement('p');
  more.textContent='Also with thanks (CC0, no credit required): '+credits.courtesy.authors.join(', ')+'.';
  box.append(list,more);
  // The score's orchestral samples (CC0; the collection asks for credit, so it gets its own line).
  if(credits.music){
    const music=doc.createElement('p');
    music.append(`Music samples: ${credits.music.title} by ${credits.music.author}, ${credits.music.licence}. ${credits.music.use}. `);
    const link=doc.createElement('a');link.href=credits.music.source;link.textContent='Source';link.target='_blank';link.rel='noopener noreferrer';
    music.append(link);box.append(music);
  }
  page.append(box);return true;
}
