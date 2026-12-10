const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

let counter = 0;

function randomChar(): string {
  const index = Math.floor(Math.random() * ALPHABET.length);
  return ALPHABET[index] as string;
}

export function generateId(prefix?: string): string {
  counter = (counter + 1) % 1000000;
  const timestamp = Date.now().toString(36);
  const random = Array.from({ length: 8 }, () => randomChar()).join('');
  const suffix = counter.toString(36);
  const base = `${timestamp}${random}${suffix}`;
  return prefix ? `${prefix}_${base}` : base;
}