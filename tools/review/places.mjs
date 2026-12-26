// Where a review reads and writes. In the frozen copy of a run (frozen.mjs) the source is the copy, and the results and the owner's play log
// belong to the live tree it was made from. Run by hand in a checkout, both are that checkout.
import {existsSync,readFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export const MARK='frozen.json';
export const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
/** C:\a\b as Linux names it, and back: the copy is made on one side and may be read on the other. */
export const hereIs=(path,platform=process.platform)=>platform==='win32'?path.replace(/^\/mnt\/([a-z])\//,(_,drive)=>drive.toUpperCase()+':/'):path.replace(/^([A-Za-z]):[\\/]/,(_,drive)=>'/mnt/'+drive.toLowerCase()+'/').replaceAll('\\','/');
export const live=existsSync(join(root,MARK))?resolve(hereIs(JSON.parse(readFileSync(join(root,MARK),'utf8')).live)):root;
export const results=join(live,'.tmp/mission-review');
/** The folder of one mission's results, or of a single scene of it. */
export const folderOf=(id,scene)=>scene?join(results,id,'scenes',scene):join(results,id);
