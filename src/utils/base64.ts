const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const B64_LOOKUP: Record<string, number> = (() => {
  const table: Record<string, number> = {};
  for (let i = 0; i < B64_CHARS.length; i += 1) {
    table[B64_CHARS[i] as string] = i;
  }
  return table;
})();

export function base64Encode(input: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        const codePoint = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        bytes.push(
          0xf0 | (codePoint >> 18),
          0x80 | ((codePoint >> 12) & 0x3f),
          0x80 | ((codePoint >> 6) & 0x3f),
          0x80 | (codePoint & 0x3f),
        );
        i += 1;
      } else {
        bytes.push(0xef, 0xbf, 0xbd);
      }
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }

  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] as number;
    const b1 = i + 1 < bytes.length ? (bytes[i + 1] as number) : undefined;
    const b2 = i + 2 < bytes.length ? (bytes[i + 2] as number) : undefined;

    const triplet = (b0 << 16) | ((b1 ?? 0) << 8) | (b2 ?? 0);

    output += B64_CHARS[(triplet >> 18) & 0x3f];
    output += B64_CHARS[(triplet >> 12) & 0x3f];
    output += b1 === undefined ? '=' : B64_CHARS[(triplet >> 6) & 0x3f];
    output += b2 === undefined ? '=' : B64_CHARS[triplet & 0x3f];
  }

  return output;
}

export function base64Decode(input: string): string {
  const cleaned = input.replace(/[^A-Za-z0-9+/=]/g, '');
  const bytes: number[] = [];

  for (let i = 0; i < cleaned.length; i += 4) {
    const c0 = cleaned[i] as string;
    const c1 = cleaned[i + 1] as string;
    const c2 = cleaned[i + 2] as string;
    const c3 = cleaned[i + 3] as string;

    const n0 = B64_LOOKUP[c0];
    const n1 = B64_LOOKUP[c1];
    if (n0 === undefined || n1 === undefined) {
      break;
    }
    const n2 = c2 === '=' || c2 === undefined ? undefined : B64_LOOKUP[c2];
    const n3 = c3 === '=' || c3 === undefined ? undefined : B64_LOOKUP[c3];

    const triplet = (n0 << 18) | (n1 << 12) | ((n2 ?? 0) << 6) | (n3 ?? 0);

    bytes.push((triplet >> 16) & 0xff);
    if (n2 !== undefined) {
      bytes.push((triplet >> 8) & 0xff);
    }
    if (n3 !== undefined) {
      bytes.push(triplet & 0xff);
    }
  }

  let output = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i] as number;
    if (b0 < 0x80) {
      output += String.fromCharCode(b0);
      i += 1;
    } else if ((b0 & 0xe0) === 0xc0 && i + 1 < bytes.length) {
      const b1 = bytes[i + 1] as number;
      output += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
      i += 2;
    } else if ((b0 & 0xf0) === 0xe0 && i + 2 < bytes.length) {
      const b1 = bytes[i + 1] as number;
      const b2 = bytes[i + 2] as number;
      output += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
      i += 3;
    } else if ((b0 & 0xf8) === 0xf0 && i + 3 < bytes.length) {
      const b1 = bytes[i + 1] as number;
      const b2 = bytes[i + 2] as number;
      const b3 = bytes[i + 3] as number;
      const codePoint =
        ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
      const adjusted = codePoint - 0x10000;
      output += String.fromCharCode(0xd800 + (adjusted >> 10), 0xdc00 + (adjusted & 0x3ff));
      i += 4;
    } else {
      output += '\uFFFD';
      i += 1;
    }
  }

  return output;
}