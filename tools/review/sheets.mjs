// Turns the film of a mission (frames/, by packet.mjs) into what the cold readers get: contact sheets, the words and a list of the files.
//   makeSheets({folder,page,limits})     `page`: an open page of launchEdge, used only to put pictures together
import {mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {DARK,PLACE,VIEW,sheetScale,sheetsOf,stretches,tokensOfImage,tokensOfText,transcript} from './packet-text.mjs';

// Runs in the page. COMPOSE is also used by pair.mjs. SMALL: a picture as 64 × 36 values of brightness. COMPOSE: pictures and their places on a sheet as one JPEG.
const SMALL=`(async data=>{const im=await createImageBitmap(new Blob([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],{type:'image/jpeg'})),c=new OffscreenCanvas(64,36),g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(im,0,0,64,36);
  const d=g.getImageData(0,0,64,36).data,out=[];for(let i=0;i<d.length;i+=4)out.push(Math.round((d[i]+d[i+1]+d[i+2])/3));return JSON.stringify(out);})`;
export const COMPOSE=`(async(frames,titles,width,height)=>{
  const c=new OffscreenCanvas(width,height),g=c.getContext('2d');g.fillStyle='#101418';g.fillRect(0,0,width,height);g.textBaseline='middle';
  for(const f of frames){const im=await createImageBitmap(new Blob([Uint8Array.from(atob(f.data),x=>x.charCodeAt(0))],{type:'image/jpeg'}));g.imageSmoothingQuality='high';g.drawImage(im,f.x,f.y+18,f.w,f.h);
    g.font='bold 14px sans-serif';g.fillStyle='#e8eef4';g.fillText(f.label,f.x+6,f.y+9);}
  for(const t of titles??[]){g.fillStyle='#5a4210';g.fillRect(t.x,t.y,t.w,18);g.font='bold 14px sans-serif';g.fillStyle='#ffe2a0';g.fillText(t.text,t.x+6,t.y+9);}
  const b=await c.convertToBlob({type:'image/jpeg',quality:.88}),buf=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<buf.length;i+=8192)s+=String.fromCharCode(...buf.subarray(i,i+8192));return btoa(s);})`;
// Runs in the page. How bright the middle of a picture is, over a box so many pixels wide.
const BRIGHT=`(async(data,side)=>{const im=await createImageBitmap(new Blob([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],{type:'image/jpeg'})),h=Math.min(side,im.height),w=Math.min(side,im.width),c=new OffscreenCanvas(w,h),g=c.getContext('2d');
  g.drawImage(im,(im.width-w)/2,(im.height-h)/2,w,h,0,0,w,h);const d=g.getImageData(0,0,w,h).data;let sum=0;for(let i=0;i<d.length;i+=4)sum+=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];return sum/(d.length/4);})`;
export const clockOf=seconds=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;

export async function makeSheets({folder,page,limits}){
  const frames=join(folder,'frames'),packet=join(folder,'packet'),film=JSON.parse(readFileSync(join(frames,'film.json'),'utf8')),data=file=>readFileSync(join(frames,file)).toString('base64');
  rmSync(packet,{recursive:true,force:true});mkdirSync(packet,{recursive:true});
  const moments=[];for(const row of film.moments)moments.push({at:row.at,data:row.file,more:row.more,small:JSON.parse(await page.js(`${SMALL}(${JSON.stringify(data(row.file))})`))});
  const text=transcript(film.words,film.seconds,film.radio),scale=sheetScale(moments,film.places.length,limits.readerTokens-tokensOfText(text)-2500);let images=0,count=0,bytes=0;const dark=[];
  const put=async(file,sheet)=>{const filled=sheet.frames.map(frame=>({...frame,data:data(frame.data)})),out=Buffer.from(await page.js(`${COMPOSE}(${JSON.stringify(filled)},${JSON.stringify(sheet.titles??[])},${sheet.width},${sheet.height})`),'base64');
    writeFileSync(join(packet,file),out);images+=tokensOfImage(sheet.width,sheet.height);count++;bytes+=out.length;};
  for(const [i,sheet] of sheetsOf(moments,scale,clockOf).entries())await put(`picture-${String(i+1).padStart(3,'0')}.jpg`,sheet);
  for(const [i,place] of film.places.entries())await put(`place-${i+1}.jpg`,{width:PLACE[0],height:PLACE[1],frames:await Promise.all(place.frames.map(async(frame,j)=>{
    // A box of 500 m round the place, as large as it is in this picture.
    const bright=await page.js(`${BRIGHT}(${JSON.stringify(data(frame.file))},${Math.round(Math.max(60,500*764/frame.metres))})`);dark.push({place:place.name,view:frame.label,bright:Math.round(bright*10)/10});
    return {data:frame.file,label:(j?'':place.name.replace(/\s+/g,' ')+' · ')+frame.label+(bright<DARK?' · dark: a player sees it like this':''),x:j%3*(VIEW.w+VIEW.gap),y:Math.floor(j/3)*(VIEW.h+18),w:VIEW.w,h:VIEW.h};}))});
  writeFileSync(join(packet,'words.txt'),text);
  const first=['This is a recording of one flight in a space game, from start to end, shown as the player sees it.','',
    `picture-001.jpg and so on: one picture every 5 seconds, taken by the clock, with the time above each. Read the left column down, then the right one. Two smaller pictures under a large one are 1 and 2 seconds later. Where the picture hardly changes, the later ones stand in a strip of small pictures, still one every 5 seconds, and a yellow line says how long it lasted. The recording lasts ${clockOf(film.seconds)}.`,
    film.places.length?'place-1.jpg and so on: each place the ship came to: on the way in from far, middle and near, then from the left, the right and behind. The words on the screen and the ship are left out. These are extra: the player did not stop there.':'',
    'words.txt: every word on the screen, with the time it came, and every line heard on the radio. Read it beside the pictures: small print on a picture stands there in full. There is no sound in this folder.',
    'A test pilot is flying, not a person. Its way of flying is not part of the game. Where a person has flown this mission before, it flies slowly enough to take about as long over each part as that person did.',...(film.note?[film.note]:[]),'','The controls the player can look up:','',film.controls].filter((line,i,all)=>line||all[i-1]).join('\n')+'\n';
  writeFileSync(join(packet,'read-me-first.txt'),first);
  const still=stretches(moments).filter(row=>row.still),tokens=images+tokensOfText(text)+tokensOfText(first);
  const report={seconds:film.seconds,moments:moments.length,threes:moments.filter(row=>row.more.length).length,stillStretches:still.length,stillSeconds:still.reduce((sum,row)=>sum+row.still.at(-1).at-row.at,0),places:film.places.length,brightness:dark,files:count+2,megabytes:Math.round(bytes/1e5)/10,
    tokens,tokensOfImages:images,tokensOfWords:tokensOfText(text),scale,latest:film.latest,clicksThatFoundNothing:film.missed,errors:film.errors};
  mkdirSync(join(folder,'for-the-judge'),{recursive:true});writeFileSync(join(folder,'for-the-judge/packet.json'),JSON.stringify(report,null,1));
  console.log(`Packet for the readers: ${packet}\n  ${report.moments} moments in ${clockOf(film.seconds)}, ${report.threes} of them with three pictures, ${report.stillStretches} still stretches (${report.stillSeconds} s), ${report.places} places; ${report.files} files, ${report.megabytes} MB, about ${Math.round(tokens/1000)} thousand tokens (aim: ${limits.readerTokens/1000}): ${Math.round(images/1000)} for pictures, ${Math.round(report.tokensOfWords/1000)} for words. Pictures came at most ${film.latest} s late.${film.missed.length?` ${film.missed.length} clicks found nothing: ${film.missed.slice(0,3).join(', ')}.`:''}${film.errors.length?` Page errors: ${film.errors[0]}`:''}\n  For the judge: ${join(folder,'for-the-judge')}`);
  return report;
}
