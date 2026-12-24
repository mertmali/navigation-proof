import {build} from 'esbuild';
import {cp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),dist=resolve(root,'dist-lab');
await rm(dist,{recursive:true,force:true});await mkdir(dist,{recursive:true});
await cp(resolve(root,'lab/index.html'),resolve(dist,'index.html'));await cp(resolve(root,'lab/style.css'),resolve(dist,'style.css'));
for(const d of ['fixtures','proof','evidence']){await mkdir(resolve(dist,d),{recursive:true});}
for(const f of ['revision-a','revision-b-good','revision-b-broken'])for(const ext of ['pdf','json'])await cp(resolve(root,'fixtures',f+'.'+ext),resolve(dist,'fixtures',f+'.'+ext));
for(const f of ['skills.v5','pin.json','policy.json']) await cp(resolve(root,'proof',f),resolve(dist,'proof',f));
for(const f of ['target','ambiguity','release'])for(const suffix of ['receipt','verify','cite'])await cp(resolve(root,'evidence',f+'.'+suffix+'.json'),resolve(dist,'evidence',f+'.'+suffix+'.json'));
await mkdir(resolve(dist,'vendor'),{recursive:true});
const pdf=resolve(root,'node_modules/pdfjs-dist');
for(const f of ['pdf.min.mjs','pdf.worker.min.mjs'])await cp(resolve(pdf,'legacy/build',f),resolve(dist,'vendor',f));
for(const f of ['cmaps','standard_fonts','wasm','iccs'])await cp(resolve(pdf,f),resolve(dist,'vendor',f),{recursive:true});
await cp(resolve(pdf,'LICENSE'),resolve(dist,'vendor/PDFJS-LICENSE.txt'));
await cp(resolve(root,'LICENSE'),resolve(dist,'LICENSE.txt'));
await build({entryPoints:[resolve(root,'lab/app.mjs')],bundle:true,format:'esm',target:'es2022',platform:'browser',outfile:resolve(dist,'app.js'),external:['./vendor/pdf.min.mjs'],legalComments:'linked',minify:true});
await cp(resolve(root,'THIRD_PARTY_NOTICES.md'),resolve(dist,'THIRD_PARTY_NOTICES.md'));
console.log('Built independently reproducible browser lab: dist-lab/');
