import { copyFile, mkdir } from 'node:fs/promises';
const root = new URL('../',import.meta.url);
const output = new URL('docs/static/vendor/',root);
await mkdir(output,{recursive:true});
await copyFile(new URL('node_modules/markdown-it/dist/markdown-it.min.js',root),new URL('markdown-it.min.js',output));
