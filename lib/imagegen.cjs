// 按请求文件出母图：node lib/imagegen.cjs <请求.json> [--force]
// 请求文件和母图同名（x.json → x.png），里面是 model、size、prompt、referenced_image_paths（相对请求文件，按顺序传）、
// 可选 mask（透明处可改）。没有参考图走 generations，有就走 edits。
// 接口是 OpenAI 兼容的：IMAGE_API_BASE（如 https://…/v1）、IMAGE_API_KEY。地址和密钥不进仓库。
// model 以 gemini- 开头的走 Google 的接口（gemini-nano-banana-3），不用设 IMAGE_API_BASE；密钥 GEMINI_API_KEY，
// 云端由代理注入，不用设。size 照写“宽x高”，换成最接近的宽高比和 1K/2K/4K；不支持 mask。按张收费，鉴权、参数错不重试。
// 没有种子，重发得到的图不一样：母图以各流程 masters.sha256 登记的那张为准，重出要换文件名。
const fs=require('node:fs'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const file=process.argv[2],force=process.argv.includes('--force')
if(!file){console.error('用法：node lib/imagegen.cjs <请求.json> [--force]');process.exit(1)}
const base=process.env.IMAGE_API_BASE,key=process.env.IMAGE_API_KEY||'none'
const req=JSON.parse(fs.readFileSync(file,'utf8')),dir=path.dirname(file)
const gemini=req.model.startsWith('gemini-')
if(!gemini&&!base){console.error('先设 IMAGE_API_BASE（OpenAI 兼容的图像接口地址）。');process.exit(1)}
const out=file.replace(/\.json$/,'.png')
if(fs.existsSync(out)&&!force){console.error(`${out} 已经有了。母图不覆盖：换文件名，或确认要重出时加 --force。`);process.exit(1)}
const refs=(req.referenced_image_paths||[]).map(r=>path.resolve(dir,r))
for(const r of refs)if(!fs.existsSync(r)){console.error('缺参考图 '+r);process.exit(1)}
const tmp=out+'.response'
// Gemini 只收固定的宽高比和档位，从“宽x高”换算
const geminiSize=size=>{
  const [w,h]=size.split('x').map(Number)
  if(!w||!h){console.error(`size 要写成“宽x高”，现在是 ${size}`);process.exit(1)}
  const off=r=>{const [a,b]=r.split(':');return Math.abs(Math.log(w/h*b/a))}
  const ratio=['1:1','2:3','3:2','3:4','4:3','4:5','5:4','9:16','16:9','21:9'].sort((a,b)=>off(a)-off(b))[0]
  const long=Math.max(w,h)
  return {aspect_ratio:ratio,image_size:long<=1536?'1K':long<=3072?'2K':'4K'}
}
const geminiArgs=()=>{
  if(req.mask){console.error('Gemini 不支持 mask，这张请用 GPT 出。');process.exit(1)}
  const mime=r=>/\.jpe?g$/i.test(r)?'image/jpeg':'image/png'
  const body={model:req.model,
    input:[{type:'text',text:req.prompt},...refs.map(r=>({type:'image',mime_type:mime(r),data:fs.readFileSync(r).toString('base64')}))],
    response_format:{type:'image',mime_type:'image/png',...geminiSize(req.size),...(req.background?{background:req.background}:{})}}
  fs.writeFileSync(tmp+'.body',JSON.stringify(body))
  return ['-sS','-m','600','-o',tmp,'-H','x-goog-api-key: '+(process.env.GEMINI_API_KEY||'none'),
    '-H','Content-Type: application/json','-H','Api-Revision: 2026-05-20','-d','@'+tmp+'.body',
    (process.env.GEMINI_API_BASE||'https://generativelanguage.googleapis.com/v1beta')+'/interactions']
}
const openaiArgs=()=>{
  const args=['-sS','-m','600','-o',tmp,'-H','Authorization: Bearer '+key]
  if(refs.length){
    args.push(base+'/images/edits','-F','model='+req.model,'-F','size='+req.size,'--form-string','prompt='+req.prompt)
    for(const r of refs)args.push('-F','image[]=@'+r)
    if(req.mask)args.push('-F','mask=@'+path.resolve(dir,req.mask))
  }else{
    args.push(base+'/images/generations','-H','Content-Type: application/json','-d',
      JSON.stringify({model:req.model,size:req.size,prompt:req.prompt,...(req.background?{background:req.background}:{})}))
  }
  return args
}
const args=gemini?geminiArgs():openaiArgs()
// 回图：GPT 在 data[0].b64_json；Gemini 在 steps 里最后一个 model_output 的图
const image=res=>gemini
  ?(res.steps||[]).filter(s=>s.type==='model_output').flatMap(s=>s.content||[]).filter(c=>c.type==='image').pop()?.data
  :res.data?.[0]?.b64_json
const clean=()=>{for(const f of [tmp,tmp+'.body'])fs.rmSync(f,{force:true})}
for(let attempt=1;attempt<=5;attempt++){
  const r=spawnSync('curl',args,{stdio:['ignore','inherit','inherit']})
  let data,code
  try{const res=[JSON.parse(fs.readFileSync(tmp,'utf8'))].flat()[0];data=image(res);code=res.error?.code}catch{}
  if(r.status===0&&data){
    fs.writeFileSync(out,Buffer.from(data,'base64'))
    clean()
    console.log('已出 '+out)
    process.exit(0)
  }
  const head=fs.existsSync(tmp)?fs.readFileSync(tmp,'utf8').slice(0,gemini?600:200):''
  console.error(`第 ${attempt} 次没成：${head}`)
  // 请求本身不对，或回了话却没有图（可能已经收费）：重发没有用
  if(gemini&&r.status===0&&(code?code<500&&code!==429:head))break
  spawnSync('sleep',[String(20*attempt)])
}
clean()
process.exit(1)
