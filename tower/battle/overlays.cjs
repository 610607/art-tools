const fs=require('node:fs')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {PNG}=require('pngjs')
const root=path.join(__dirname,'overlays')
const hash=p=>createHash('sha256').update(p).digest('hex')

function create(dir,rig,look,clip,frame,fx=true){
  const {pixels}=rig.render(look,clip,frame,fx),H=pixels.length/192
  const meta={look,clip,frame,fx,sha256:hash(pixels)}
  fs.mkdirSync(dir,{recursive:true})
  fs.writeFileSync(path.join(dir,'frame.json'),JSON.stringify(meta,null,2)+'\n',{flag:'wx'})
  fs.writeFileSync(path.join(dir,'paint.png'),PNG.sync.write(new PNG({width:48,height:H})),{flag:'wx'})
  return pixels
}

function compile(dir,rig){
  const result={}
  if(!fs.existsSync(dir))return result
  for(const file of fs.readdirSync(dir,{recursive:true}).sort()){
    if(path.basename(file)!=='frame.json')continue
    const meta=path.join(dir,file)
    const {look,clip,frame,fx,sha256}=JSON.parse(fs.readFileSync(meta))
    const {pixels}=rig.render(look,clip,frame,fx)
    if(hash(pixels)!==sha256)throw Error('覆盖层过期：'+file)
    const key=rig.frameKey(look,clip,frame,fx)
    if(result[key])throw Error('重复覆盖层：'+file)
    const {width,height,data}=PNG.sync.read(fs.readFileSync(path.join(path.dirname(meta),'paint.png')))
    if(width!==48||height!==pixels.length/192)throw Error('覆盖层要和这一帧一样大（48 宽）：'+file)
    const edits=result[key]=[]
    for(let k=0;k<data.length;k+=4){
      const alpha=data[k+3]
      if(!alpha)continue
      const back=pixels[k+3]*(1-alpha/255),total=alpha+back
      const rgb=[0,1,2].map(i=>Math.round((alpha*data[k+i]+back*pixels[k+i])/total))
      edits.push([k,...rgb,Math.round(total)])
    }
  }
  return result
}
module.exports={compile,create,root}

if(require.main===module){
  const {makeRig,out}=require('./bake.cjs')
  const art=JSON.parse(fs.readFileSync(out+'/library.json'))
  delete art.overlays
  const rig=makeRig(art)
  const [id,clip,index]=process.argv.slice(2)
  const f=art.cast.findIndex(c=>c.id===id),frame=Number(index)
  if(f<0||!Number.isInteger(frame)||!art.clips[clip]?.[frame])throw Error('用法：node aurora/battle/overlays.cjs ivan walk 2')
  const look=rig.identity({kind:require('./looks.cjs')[f],id:f+1},0)
  const dir=path.join(root,id,clip+'-'+frame)
  const pixels=create(dir,rig,look,clip,frame)
  const src=path.join(out,id+'-'+clip+'-'+frame+'.png')
  fs.writeFileSync(src,PNG.sync.write({width:48,height:pixels.length/192,data:Buffer.from(pixels)}))
  console.log('底图',src,'手修目录',dir)
}
