// Draft parser only: no schema validation, reference resolution or authorization.
// Limits and forbidden-key policy are provisional and not a W0 approval.
import jsonc from 'jsonc-parser';
import {isUint8Array} from 'node:util/types';

const {createScanner, parseTree, SyntaxKind, ScanError} = jsonc;
export const DRAFT_LIMITS = Object.freeze({maxBytes:1_048_576,maxDepth:64,maxTokens:50_000,maxStringUnits:16_384,maxNumericUnits:128,maxAbsExponent:10_000});
const forbidden = new Set(['__proto__','constructor','prototype']);
const typedArrayPrototype = Object.getPrototypeOf(Uint8Array.prototype);
const byteLengthGetter = Object.getOwnPropertyDescriptor(typedArrayPrototype, 'byteLength').get;
const bufferGetter = Object.getOwnPropertyDescriptor(typedArrayPrototype, 'buffer').get;
const sharedLengthGetter = Object.getOwnPropertyDescriptor(SharedArrayBuffer.prototype, 'byteLength').get;

export class StrictJsonError extends Error {
  constructor(code, offset = null, firstOffset = null) {
    super(`Strict JSON rejected: ${code}${offset === null ? '' : ` at UTF-16 offset ${offset}`}`);
    this.name = 'StrictJsonError'; this.code = code; this.offset = offset; this.firstOffset = firstOffset;
  }
}
const reject = (code, offset = null, firstOffset = null) => { throw new StrictJsonError(code,offset,firstOffset); };
function isWellFormedUtf16(text) {
  for (let i=0;i<text.length;i++) {
    const ch=text.charCodeAt(i);
    if (ch>=0xd800 && ch<=0xdbff) {
      const next=text.charCodeAt(++i);
      if (!(next>=0xdc00 && next<=0xdfff)) return false;
    } else if (ch>=0xdc00 && ch<=0xdfff) return false;
  }
  return true;
}

// Compare decimal mathematical values as sign, significant digits, exponent.
// This intentionally compares decimal renderings, not exact binary values.
// Both magnitude and token length are bounded before arithmetic.
function normalizeDecimal(literal, offset) {
  const match=/^(-?)(0|[1-9][0-9]*)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/.exec(literal);
  if (!match) reject('invalid_number',offset);
  const rawExponent=match[4] ?? '0';
  const exponentDigits=rawExponent.replace(/^[+-]?0*/,'') || '0';
  if (exponentDigits.length > 5 || Number(exponentDigits) > DRAFT_LIMITS.maxAbsExponent) reject('max_exponent',offset);
  const exponent=Number(rawExponent);
  const fraction=match[3] ?? '';
  let digits=(match[2]+fraction).replace(/^0+/,'');
  if (!digits) return 'zero'; // JSON.parse still preserves negative zero.
  const trailing=(digits.match(/0+$/) ?? [''])[0].length;
  if (trailing) digits=digits.slice(0,-trailing);
  return `${match[1]}${digits}e${exponent-fraction.length+trailing}`;
}

export function parseStrictJsonDraft(bytes) {
  if (!(bytes instanceof Uint8Array) || !isUint8Array(bytes)) reject('expected_bytes');
  let length, buffer;
  try {
    length = Reflect.apply(byteLengthGetter, bytes, []);
    buffer = Reflect.apply(bufferGetter, bytes, []);
  } catch { reject('expected_bytes'); }
  let shared = false;
  try { Reflect.apply(sharedLengthGetter, buffer, []); shared = true; } catch { /* ordinary ArrayBuffer */ }
  if (shared) reject('shared_bytes');
  if (length > DRAFT_LIMITS.maxBytes) reject('max_bytes');
  // Copy the bounded view so subsequent processing uses a private byte snapshot.
  const snapshot = new Uint8Array(length);
  try { Uint8Array.prototype.set.call(snapshot, bytes); }
  catch { reject('expected_bytes'); }
  let text;
  try { text = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(snapshot); }
  catch { reject('invalid_utf8'); }
  if (text.charCodeAt(0) === 0xfeff) reject('bom_not_allowed',0);
  const scanner=createScanner(text,false), nesting=[];
  let tokens=0;
  while (true) {
    const kind=scanner.scan(), offset=scanner.getTokenOffset();
    if (scanner.getTokenError() !== ScanError.None) reject('scan_error',offset);
    if (kind === SyntaxKind.EOF) break;
    if (kind === SyntaxKind.Trivia || kind === SyntaxKind.LineBreakTrivia) continue;
    if (++tokens > DRAFT_LIMITS.maxTokens) reject('max_tokens',offset);
    if (kind === SyntaxKind.LineCommentTrivia || kind === SyntaxKind.BlockCommentTrivia) reject('comments_not_allowed',offset);
    if (kind === SyntaxKind.Unknown) reject('invalid_token',offset);
    if (kind === SyntaxKind.StringLiteral) {
      const decoded=scanner.getTokenValue();
      if (decoded.length > DRAFT_LIMITS.maxStringUnits) reject('max_string',offset);
      if (!isWellFormedUtf16(decoded)) reject('invalid_unicode',offset);
    }
    if (kind === SyntaxKind.NumericLiteral) {
      const literal=scanner.getTokenValue();
      if (scanner.getTokenLength() > DRAFT_LIMITS.maxNumericUnits) reject('max_number_length',offset);
      const original=normalizeDecimal(literal,offset);
      const numeric=Number(literal);
      if (!Number.isFinite(numeric)) reject('nonfinite_number',offset);
      if (Number.isInteger(numeric) && !Number.isSafeInteger(numeric)) reject('unsafe_integer',offset);
      // A nonzero decimal underflowing to zero must not silently change value.
      if (numeric === 0 && /[1-9]/.test(literal.split(/[eE]/,1)[0])) reject('numeric_underflow',offset);
      if (original !== normalizeDecimal(numeric.toString(),offset)) reject('numeric_precision',offset);
    }
    if (kind === SyntaxKind.OpenBraceToken || kind === SyntaxKind.OpenBracketToken) {
      nesting.push(kind);
      if (nesting.length > DRAFT_LIMITS.maxDepth) reject('max_depth',offset);
    } else if (kind === SyntaxKind.CloseBraceToken || kind === SyntaxKind.CloseBracketToken) {
      const open=nesting.pop();
      if (open !== (kind === SyntaxKind.CloseBraceToken ? SyntaxKind.OpenBraceToken : SyntaxKind.OpenBracketToken)) reject('mismatched_bracket',offset);
    }
  }
  if (nesting.length) reject('unclosed_container',text.length);
  const errors=[];
  const tree=parseTree(text,errors,{disallowComments:true,allowTrailingComma:false,allowEmptyContent:false});
  if (errors.length || !tree) reject('parse_error',errors[0]?.offset ?? 0);
  const stack=[tree];
  while (stack.length) {
    const node=stack.pop();
    if (node.type === 'object') {
      const names=new Map();
      for (const property of node.children ?? []) {
        const key=property.children?.[0];
        if (property.type !== 'property' || key?.type !== 'string') reject('invalid_property',property.offset);
        if (forbidden.has(key.value)) reject('forbidden_key',key.offset);
        if (names.has(key.value)) reject('duplicate_key',key.offset,names.get(key.value));
        names.set(key.value,key.offset);
      }
    }
    for (const child of node.children ?? []) stack.push(child);
  }
  try { return JSON.parse(text); }
  catch { reject('parse_error'); }
}
