// Every name the client, the sim and the server use exists where it is used. Most of the client's screens run in no test, so a name that is out of
// reach shows up only when a pilot opens that screen (2026-12-26: talking to anybody with a job to offer threw).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const sources=folder=>fs.readdirSync(path.join(root,folder),{withFileTypes:true}).filter(row=>row.isFile()&&/\.m?js$/.test(row.name)&&!/\.test\.mjs$/.test(row.name)).map(row=>path.join(root,folder,row.name));
const NO_SUCH_NAME=new Set([2304,2552,18004]);// "Cannot find name", the same with a suggestion, and a shorthand property without a value

test('no file uses a name that does not exist there',()=>{
  const files=['apps/client','apps/server','packages/sim'].flatMap(sources);assert.ok(files.length>300);
  const program=ts.createProgram(files,{allowJs:true,checkJs:true,noEmit:true,noResolve:true,skipLibCheck:true,types:[],target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext,lib:['lib.esnext.d.ts','lib.dom.d.ts','lib.dom.iterable.d.ts']});
  const wrong=files.flatMap(file=>{const source=program.getSourceFile(file);return program.getSemanticDiagnostics(source).filter(row=>NO_SUCH_NAME.has(row.code)).map(row=>path.relative(root,file)+':'+(source.getLineAndCharacterOfPosition(row.start).line+1)+' '+ts.flattenDiagnosticMessageText(row.messageText,' '));});
  assert.deepEqual(wrong.filter(line=>!/'(process|Buffer|global|require|setImmediate|clearImmediate)'/.test(line)),[]);
});
