// 按请求文件出母图：node lib/imagegen.cjs <请求.json> [--force]
// 请求文件和母图同名（x.json → x.png），里面是 model、size、prompt、referenced_image_paths（相对请求文件，按顺序传）、
// 可选 mask（透明处可改）。没有参考图走 generations，有就走 edits。
// 接口是 OpenAI 兼容的：IMAGE_API_BASE（如 https://…/v1）、IMAGE_API_KEY。地址和密钥不进仓库。
// 没有种子，重发得到的图不一样：母图以各流程 masters.sha256 登记的那张为准，重出要换文件名。
const fs=require('node:fs'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const file=process.argv[2],force=process.argv.includes('--force')
if(!file){console.error('用法：node lib/imagegen.cjs <请求.json> [--force]');process.exit(1)}
const base=process.env.IMAGE_API_BASE,key=process.env.IMAGE_API_KEY||'none'
if(!base){console.error('先设 IMAGE_API_BASE（OpenAI 兼容的图像接口地址）。');process.exit(1)}
const req=JSON.parse(fs.readFileSync(file,'utf8')),dir=path.dirname(file)
const out=file.replace(/\.json$/,'.png')
if(fs.existsSync(out)&&!force){console.error(`${out} 已经有了。母图不覆盖：换文件名，或确认要重出时加 --force。`);process.exit(1)}
const refs=(req.referenced_image_paths||[]).map(r=>path.resolve(dir,r))
for(const r of refs)if(!fs.existsSync(r)){console.error('缺参考图 '+r);process.exit(1)}
const tmp=out+'.response'
const args=['-sS','-m','600','-o',tmp,'-H','Authorization: Bearer '+key]
if(refs.length){
  args.push(base+'/images/edits','-F','model='+req.model,'-F','size='+req.size,'--form-string','prompt='+req.prompt)
  for(const r of refs)args.push('-F','image[]=@'+r)
  if(req.mask)args.push('-F','mask=@'+path.resolve(dir,req.mask))
}else{
  args.push(base+'/images/generations','-H','Content-Type: application/json','-d',
    JSON.stringify({model:req.model,size:req.size,prompt:req.prompt,...(req.background?{background:req.background}:{})}))
}
for(let attempt=1;attempt<=5;attempt++){
  const r=spawnSync('curl',args,{stdio:['ignore','inherit','inherit']})
  let data
  try{data=JSON.parse(fs.readFileSync(tmp,'utf8')).data?.[0]?.b64_json}catch{}
  if(r.status===0&&data){
    fs.writeFileSync(out,Buffer.from(data,'base64'))
    fs.rmSync(tmp)
    console.log('已出 '+out)
    process.exit(0)
  }
  const head=fs.existsSync(tmp)?fs.readFileSync(tmp,'utf8').slice(0,200):''
  console.error(`第 ${attempt} 次没成：${head}`)
  spawnSync('sleep',[String(20*attempt)])
}
if(fs.existsSync(tmp))fs.rmSync(tmp)
process.exit(1)
