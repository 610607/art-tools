// Publish only the data required by the Python game build. Compare decoded
// bytes so different Node/zlib versions can verify the same release.
const P=require('../paths.cjs')
const fs=require('node:fs')
const path=require('node:path')
const {gzipSync,gunzipSync}=require('node:zlib')
const {PNG}=require('pngjs')
const assert=require('node:assert/strict')
const src=P.out('company')
const dest=P.dist('company48')
const write=process.argv.includes('--write')
if(write)fs.mkdirSync(dest,{recursive:true})
// 目录和头像图层取带守方的那份（冒险者加守方人形，out/court/all），动作库在 out/company/battle。
const wide=P.out('court/all')
for(const name of ['catalog.json','bust-parts.png','battle/library.json']){
  const raw=fs.readFileSync(path.join(name.startsWith('battle/')?src:wide,name))
  const compress=name.startsWith('battle/')
  const file=path.join(dest,path.basename(name)+(compress?'.gz':''))
  if(write)fs.writeFileSync(file,compress?gzipSync(raw,{level:9}):raw)
  const stored=fs.readFileSync(file)
  const decode=data=>name.endsWith('.png')?PNG.sync.read(data).data:data
  assert(decode(raw).equals(decode(compress?gunzipSync(stored):stored)),name+' is out of date')
  console.log(path.basename(file),stored.length,'bytes')
}
