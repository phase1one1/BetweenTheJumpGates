import registry from '../../content/consequences/canon-speakers.json' with {type:'json'};
import {formatVoices} from '../../packages/sim/node-voices.mjs';
import {portraitSlug,resolvePortrait} from './venue-slots.mjs';

const byName=new Map(registry.speakers.flatMap(speaker=>[speaker.name,...speaker.aliases].map(name=>[portraitSlug(name),speaker])));
const rank=/^(?:(?:dr|mr|ms|lt|cmdr|lieutenant|commander|captain|ambassador|chief)\.?\s+)+/i;
const nameOnly=value=>String(value??'').split(/,|\s+·\s+/u,1)[0].trim().replace(rank,'');
const paragraphsOf=text=>String(text??'').split(/\r?\n/);

// The names in "Name: “quote”" paragraphs, as written.
export const quoteLabels=text=>paragraphsOf(text).flatMap(paragraph=>{
  const match=paragraph.match(/^\s*([^:“"\n]{1,100}):\s*[“"]/u);
  return match?[match[1]]:[];
});

// The portrait of one named person in a year: a canon character only in the years they speak, never a look from a later year.
function portraitOf(speakerName,year,available){
  const name=nameOnly(speakerName);
  if(!name)return;
  const canon=byName.get(portraitSlug(name));
  if(canon&&(year<canon.years.from||year>canon.years.to))return;
  const portrait=resolvePortrait(canon?{name:canon.name,canon:canon.id}:{name},year,available);
  const era=Number(portrait?.match(/-(\d{4})$/)?.[1]??0);
  if(portrait&&era<=year)return {id:portrait,name:canon?.name??name};
}

// Candidates come from the actual speaker, a quote explicitly attributed at the start of a paragraph,
// or the visible voice rows. Mentions in narration and gated-off voices do not identify the speaker.
export function missionScenePortrait({speaker,text='',voices},year,available){
  if(!Number.isInteger(year))return;
  // A scene that names its speaker shows that person or nobody, never the next one who talks.
  for(const speakerName of speaker?.name?[speaker.name]:[...quoteLabels(text),...formatVoices(voices).map(voice=>voice.name)]){
    const found=portraitOf(speakerName,year,available);
    if(found)return found;
  }
}

// The longest run of up to three words from `from` that names a person with a portrait.
function namedAt(words,from,shortest,year,available){
  for(let length=Math.min(3,words.length-from);length>=shortest;length--){
    const name=words.slice(from,from+length).join(' ').replace(/[,.;:!?]+$/u,'');
    const found=!/[,.;:!?“”"]/u.test(name)&&portraitOf(name,year,available);
    if(found)return found;
  }
}

// Who a docked scene shows. The rules above decide first. Then the scene's own narration: a paragraph that begins with a person's name
// and holds a quote is that person speaking, and a short label ("Roke:") is the person whose full name stands in the same text.
// Only docked scenes use this. The radio asks missionScenePortrait, so a mention never puts a face on a call.
export function scenePerson({speaker,text='',voices},year,available){
  if(!Number.isInteger(year))return;
  const known=missionScenePortrait({speaker,text,voices},year,available);
  if(known||speaker?.name)return known;
  for(const paragraph of paragraphsOf(text)){
    const line=paragraph.trim();
    if(!line.includes('“')||line.startsWith('“'))continue;
    const found=namedAt(line.replace(rank,'').split(/\s+/),0,1,year,available);
    if(found)return found;
  }
  const words=String(text).split(/\s+/);
  for(const label of quoteLabels(text)){
    const short=portraitSlug(nameOnly(label));
    for(let from=0;short&&from<words.length;from++){
      const found=namedAt(words,from,2,year,available);
      if(found&&portraitSlug(found.name).split('-').includes(short))return found;
    }
  }
}
