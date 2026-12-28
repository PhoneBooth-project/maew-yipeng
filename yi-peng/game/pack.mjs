// For a host that does not pack models by itself (Cloudflare Pages): bun pack.mjs FOLDER KEEP. Every .glb and .bin of the folder is replaced by itself packed with brotli, under the same name;
// the host has to say so: in FOLDER/_headers  /*.glb  Content-Encoding: br  and the same for /*.bin. Packed files are kept in KEEP by their hash, so the next time costs nothing.
import {brotliCompress,constants as C} from 'node:zlib';import {promisify} from 'node:util';import {createHash} from 'node:crypto'
import {readdirSync,readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';import {join} from 'node:path'
const [dir,keep]=process.argv.slice(2),pack=promisify(brotliCompress);mkdirSync(keep,{recursive:true})
const list=readdirSync(dir,{recursive:true}).filter(f=>/\.(glb|bin)$/.test(f)).map(f=>join(dir,f));let raw=0,small=0
await Promise.all([0,1,2,3].map(async()=>{for(let f;f=list.pop();){
  const b=readFileSync(f),at=join(keep,createHash('sha1').update(b).digest('hex')+'.br');if(!existsSync(at))writeFileSync(at,await pack(b,{params:{[C.BROTLI_PARAM_QUALITY]:10,[C.BROTLI_PARAM_LGWIN]:24,[C.BROTLI_PARAM_SIZE_HINT]:b.length}}))
  const p=readFileSync(at);raw+=b.length;small+=p.length;writeFileSync(f,p)}}))
console.log(`models and maps ${(raw/1e6).toFixed(1)} MB -> ${(small/1e6).toFixed(1)} MB`)
