import readline from 'node:readline';
import yauzl from 'yauzl';

// Open a zip once and stream any entry from it, as many times as needed 
export async function openZip(file) {
  const zip = await yauzl.openPromise(file, { autoClose: false });
  const entries = new Map((await Array.fromAsync(zip.eachEntry())).map((e) => [e.fileName, e]));
  return {
    async open(name) {
      const entry = entries.get(name);
      if (!entry) throw new Error(`${name} is missing from ${file}`);
      return zip.openReadStreamPromise(entry);
    },
    close: () => zip.close(),
  };
}

export async function* readCsv(zip, name, { prefilter } = {}) {
  const input = await zip.open(name);
  const lines = readline.createInterface({ input, crlfDelay: Infinity });
  try {
    let header = null;
    for await (const line of lines) {
      if (header === null) {
        header = parseCsvLine(line.replace(/^﻿/, ''));
        continue;
      }
      if (line === '' || (prefilter && !prefilter(line))) continue;
      const values = parseCsvLine(line);
      const row = {};
      for (let i = 0; i < header.length; i++) row[header[i]] = values[i] ?? '';
      yield row;
    }
  } finally {
    lines.close();
    input.destroy();
  }
}

export function parseCsvLine(line) {
  if (!line.includes('"')) return line.split(',');
  const out = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (line[i + 1] === '"') field += '"', i++;
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') out.push(field), (field = '');
    else field += c;
  }
  out.push(field);
  return out;
}

export function firstField(line) {
  const comma = line.indexOf(',');
  const field = comma < 0 ? line : line.slice(0, comma);
  return field.startsWith('"') ? field.slice(1, -1) : field;
}
