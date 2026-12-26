// The plain part of the packet: the words by time, how the pictures are laid out, and what a reader pays for them.
export const tokensOfImage=(width,height)=>Math.ceil(width*height/750),tokensOfText=text=>Math.ceil(text.length/4);
const BAR=18,LARGEST=.5,SMALLEST=.4,TALL=880;    // the large picture against the screen's 1280 × 720; a sheet taller than TALL is shrunk before a reader sees it
export const STILL=2.2;                          // mean change of brightness, of 255, under which two pictures look the same
const change=(a,b)=>a.reduce((sum,value,i)=>sum+Math.abs(value-b[i]),0)/a.length;
/**
 * Stretches in which the picture hardly changes become one row: the first picture as usual, then a strip of small pictures, still one for every
 * 5 seconds, under the length of the stretch. `moments`: [{at, small:[brightness…], more:[…]}]. Returns [{...moment, still?:[moments]}].
 */
export function stretches(moments){
  const rows=[];
  for(const moment of moments){
    const first=rows.at(-1),before=first?.still?.at(-1)??first;
    if(first&&change(moment.small,before.small)<STILL&&change(moment.small,first.small)<STILL*2)(first.still??=[]).push(moment);else rows.push({...moment});
  }
  // One like the one before is not a stretch: it stays a picture.
  return rows.flatMap(row=>row.still?.length===1?[{...row,still:undefined},row.still[0]]:[row]);
}
const PER_ROW=4;
function cellsOf(rows,scale,clockOf){
  const w=Math.round(1280*scale),h=Math.round(720*scale),cells=[];
  for(const row of rows){
    cells.push({h:h+BAR,frames:[{data:row.data,label:clockOf(row.at),x:0,y:0,w,h}]});
    if(row.still){
      const tw=Math.floor(w/PER_ROW),th=Math.round(tw*9/16),last=row.still.at(-1).at,lines=Math.ceil(row.still.length/PER_ROW);
      for(let line=0;line<lines;line++)cells.push({h:th+BAR,frames:row.still.slice(line*PER_ROW,(line+1)*PER_ROW).map((one,i)=>({data:one.data,x:i*tw,y:0,w:tw,h:th,label:clockOf(one.at)})),
        ...(line===0&&{title:`${clockOf(row.at)} to ${clockOf(last)}: the picture hardly changes for ${Math.round(last-row.at)} seconds`})});
    }else if(row.more.length)cells.push({h:Math.round(h/2)+BAR,frames:row.more.map((data,i)=>({data,label:clockOf(row.at+i+1),x:i*Math.round(w/2),y:0,w:Math.round(w/2),h:Math.round(h/2)}))});
  }
  return cells.map(cell=>cell.title?{...cell,h:cell.h+BAR,frames:cell.frames.map(frame=>({...frame,y:BAR}))}:cell);
}
/** Two columns, read down the left one first. */
export function sheetsOf(moments,scale,clockOf){
  const w=Math.round(1280*scale),sheets=[];let sheet,column=0,y=0;
  for(const cell of cellsOf(stretches(moments),scale,clockOf)){
    if(sheet&&y+cell.h>TALL){y=0;column++;}
    if(!sheet||column>1){sheet={frames:[],titles:[],width:w,height:0};sheets.push(sheet);column=0;y=0;}
    for(const frame of cell.frames)sheet.frames.push({...frame,x:frame.x+column*(w+8),y:frame.y+y});
    if(cell.title)sheet.titles.push({text:cell.title,x:column*(w+8),y,w});
    y+=cell.h;sheet.height=Math.max(sheet.height,y);sheet.width=column?2*w+8:w;
  }
  return sheets;
}
export function sheetScale(moments,places,budget){
  let scale=LARGEST;const cost=()=>sheetsOf(moments,scale,String).reduce((sum,sheet)=>sum+tokensOfImage(sheet.width,sheet.height),0)+places*tokensOfImage(...PLACE);
  while(cost()>budget&&scale>SMALLEST)scale=Math.round((scale-.01)*100)/100;
  return scale;
}
export const VIEW={w:500,h:281,gap:8},PLACE=[3*VIEW.w+2*VIEW.gap,2*(VIEW.h+BAR)];
export const DARK=20; // mean brightness, of 255, of the part of a picture where the place stands, under which a player can hardly make it out
const quiet=text=>text.replace(/[\d.,:]+/g,'#'),PANEL=/^(assignment|objective|dispatch|dispatchStep|missionChecklist|missionClock)$/,RADIO=/^flightRadio(Earlier)?$/;
const clock=seconds=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`,tidy=text=>text.replace(/\s*(Open|Civilian) channel\s*/,': ').replace(/\s*×$/,'').trim();
export const spoken=tidy;
/**
 * Every 5 seconds: what has changed on the screen, apart from numbers. Radio lines at the second they came. `radio`: [{at,text}], the lines as
 * the flight recorded them; the words are read once a second only, and a line can be gone sooner.
 */
export function transcript(rows,seconds,radio){
  if(radio){const silent=rows.map(row=>({...row,parts:row.parts.filter(([area])=>!RADIO.test(area))}));rows=[...silent,...radio.filter(row=>row.at<=seconds).map(row=>({at:row.at,heard:row.text,parts:[],marks:[]}))].sort((a,b)=>a.at-b.at);}
  const lines=['The words on the screen. “Job” is the panel for the current job, “Marks” are the labels over the view, “Radio” is what somebody says.','A line is printed when it comes or changes, not when only a number in it changes. It stays on the screen until “gone”.',''],shown=new Map();let before='',next=5,empty=null;
  const idle=until=>{if(empty!==null)lines.push(empty===until?`${clock(empty)}  nothing new to read`:`${clock(empty)} to ${clock(until)}  nothing new to read`);empty=null;};
  let last=0;
  for(const row of rows){
    const parts=new Map(row.parts),heard=row.heard?tidy(row.heard):tidy([...parts].filter(([area])=>area==='flightRadio').map(([,text])=>text).join(' '));
    if(heard&&heard!==before){idle(last);lines.push(`${clock(row.at)}  Radio: ${heard}`);}before=heard||before;
    if(row.heard||row.at<next)continue;while(next<=row.at)next+=5;
    const now=new Map([...parts].filter(([area])=>!PANEL.test(area)&&!RADIO.test(area)).map(([area,text])=>[area,text.slice(0,6000)])),news=[];
    const job=[...new Set([...parts].filter(([area])=>PANEL.test(area)).map(([,text])=>text))].join(' | ');if(job)now.set('job','Job: '+job);if(row.marks.length)now.set('marks','Marks: '+row.marks.slice(0,8).join(' | '));
    for(const [area,text] of now)if(quiet(shown.get(area)??'')!==quiet(text)&&![...now].some(([other,longer])=>other!==area&&longer.length>text.length&&longer.includes(text)))news.push(text);
    if(shown.has('job')&&!now.has('job'))news.push('Job: gone');
    shown.clear();for(const [area,text] of now)shown.set(area,text);
    if(!news.length){empty??=row.at;last=row.at;continue;}
    idle(last);lines.push(clock(row.at),...news.map(text=>'  '+text));last=row.at;
  }
  idle(last);lines.push('',`${clock(seconds)}  The recording ends.`);
  return lines.join('\n')+'\n';
}
