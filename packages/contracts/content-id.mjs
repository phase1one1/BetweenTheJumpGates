// Content identity syntax v1; registry semantics are validated separately.
const pattern = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+(?![\s\S])/;
export function isContentId(value) {
  return typeof value === 'string' && value.length <= 128 && pattern.test(value);
}
