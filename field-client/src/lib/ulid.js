/**
 * ULID (Universally Unique Lexicographically Sortable Identifier) Generator
 * Conforms to the ULID specification using Crockford's Base32 alphabet.
 */

const ENCODING = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const ENCODING_LEN = ENCODING.length;

function encodeTime(now, len) {
  let str = '';
  for (let i = len - 1; i >= 0; i--) {
    const mod = now % ENCODING_LEN;
    str = ENCODING.charAt(mod) + str;
    now = Math.floor(now / ENCODING_LEN);
  }
  return str;
}

function encodeRandom(len) {
  let str = '';
  for (let i = 0; i < len; i++) {
    const rand = Math.floor(Math.random() * ENCODING_LEN);
    str += ENCODING.charAt(rand);
  }
  return str;
}

export function generateULID(timestamp = Date.now()) {
  const timePart = encodeTime(timestamp, 10);
  const randomPart = encodeRandom(16);
  return `${timePart}${randomPart}`;
}

export default generateULID;
