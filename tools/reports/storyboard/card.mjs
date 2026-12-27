// The two JSON blocks of a mission's design card. Schema: docs/missions/README.md. Pure functions (no I/O except readCard).
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

/** The parsed block of a card's text, or null when it has none (or it is not valid JSON: then {error}). Only `repeats` is read (tools/review). */
export function parseExperienceBlock(markdown){
  const found=/```json[ \t]+experience[ \t]*\r?\n([\s\S]*?)```/.exec(markdown??'');
  if(!found)return null;
  try{return JSON.parse(found[1]);}catch(error){return {error:'experience block is not valid JSON: '+error.message};}
}
/** The parsed `json threads` block (story plants, payoffs, secret; schema in docs/plans/mission-storyboard.md), null, or {error}. */
export function parseThreadsBlock(markdown){
  const found=/```json[ \t]+threads[ \t]*\r?\n([\s\S]*?)```/.exec(markdown??'');
  if(!found)return null;
  try{return JSON.parse(found[1]);}catch(error){return {error:'threads block is not valid JSON: '+error.message};}
}
/** Chapter cards live under ch<chapter>. Independent arcs share docs/missions/arcs. */
export function readCard(root,definition){
  const folder=definition.chapter!=null?'ch'+definition.chapter:definition.kind==='arc'?'arcs':null;
  if(!folder)return null;
  const path=join(root,'docs','missions',folder,definition.id+'.md');
  if(!existsSync(path))return null;
  const text=readFileSync(path,'utf8');
  return {path,block:parseExperienceBlock(text),threads:parseThreadsBlock(text)};
}
