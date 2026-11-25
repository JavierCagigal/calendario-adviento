// Uso: node build.mjs friki
// Lee contenido.mjs (+ archivos de media/), lo cifra con el mote y genera datos.js.
// contenido.mjs y media/ NO se suben a git: la web solo lleva datos.js cifrado.
import fs from 'node:fs';
import path from 'node:path';

process.chdir(import.meta.dirname);
const { default: dias } = await import('./contenido.mjs');
const pass = (process.argv[2] || '').normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();
if (!pass) throw new Error('Falta el mote: node build.mjs <mote>');
if (dias.length !== 24) throw new Error(`Hay ${dias.length} días en contenido.mjs, tienen que ser 24`);

const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm', html: 'text/html' };
const incrustar = (html, dir = '.') => html
  .replace(/<!--[\s\S]*?-->/g, '') // los comentarios son notas para ti, no viajan
  .replace(/(src|href)="([^":#\[]+\.(\w+))"/g, (m, attr, ruta, ext) => {
    const tipo = MIME[ext.toLowerCase()];
    if (!tipo) return m;
    const f = path.join(dir, ruta);
    if (!fs.existsSync(f)) { console.warn('⚠️  No encuentro', f); return m; }
    let bytes = fs.readFileSync(f);
    if (tipo === 'text/html') bytes = Buffer.from(incrustar(bytes.toString(), path.dirname(f))); // la carta lleva su foto dentro
    return `${attr}="data:${tipo};base64,${bytes.toString('base64')}"`;
  });

const datos = new TextEncoder().encode(JSON.stringify(dias.map(d => ({ ...d, html: incrustar(d.html) }))));
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, datos));

const b64 = u => Buffer.from(u).toString('base64');
fs.writeFileSync('datos.js', `const DATOS = ${JSON.stringify({ salt: b64(salt), iv: b64(iv), ct: b64(ct) })};\n`);
console.log(`✅ datos.js generado (${(fs.statSync('datos.js').size / 1024).toFixed(0)} KB)`);
