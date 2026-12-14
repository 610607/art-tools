// 动作数值质检（#8）：逐个职业、逐个动作量头部抖动、颈部错位、起伏、脚浮起和滑动、出框（碰到上、左、右边），
// 以及动作之间的差异。量的是不带手持、披风、帽子的光身，免得武器挡住头和脚。
// 做法参考 cayden970207/nb3-pixel-character-craft 的 tools/stabilize_strip.py（measure_strip_qc，MIT），
// 没有抄代码，按 48 格纸娃娃重写。
// 用法：node battle/qc.cjs 打表并对照基线；--save 重记基线（battle/qc.json）。
const fs=require('node:fs'),path=require('node:path')
const FILE=path.join(__dirname,'qc.json')
const N=48 // 宽；高按帧算（#16 起战斗小人 48×54）
const rowsOf=p=>p.length/(4*N)

// 一帧的读数。brow 是额头点，头部、上身按它取行。出框只看上、左、右三边：脚底贴最后一行是锚点，不算。
function frame({pixels,brow}){
 const M=rowsOf(pixels)
 const on=(x,y)=>x>=0&&y>=0&&x<N&&y<M&&pixels[4*(y*N+x)+3]>0
 let top=M,bottom=-1,left=N,right=-1,edge=0
 for(let y=0;y<M;y++)for(let x=0;x<N;x++)if(on(x,y)){
  top=Math.min(top,y);bottom=Math.max(bottom,y);left=Math.min(left,x);right=Math.max(right,x)
  if(x===0||y===0||x===N-1)edge=1
 }
 const centre=(a,b)=>{let s=0,n=0;for(let y=a;y<=b;y++)for(let x=0;x<N;x++)if(on(x,y)){s+=x;n++}return n?s/n:null}
 const head=centre(brow[1]-6,brow[1]+8),body=centre(brow[1]+14,brow[1]+22)
 const ground=[];for(let x=0;x<N;x++)if(on(x,bottom))ground.push(x)
 return {pixels,brow,top,bottom,left,right,edge,neck:head==null||body==null?0:head-body,ground}
}

// 两帧之间不同的格子占两帧不透明格并集的百分比；dx、dy 把 b 对齐到 a，用来去掉起伏和前后挪。
function diff(a,b,rows=[0,rowsOf(a)-1],dx=0,dy=0){
 const M=rowsOf(a)
 let changed=0,union=0
 for(let y=rows[0];y<=rows[1];y++)for(let x=0;x<N;x++){
  const xb=x+dx,yb=y+dy
  const i=4*(y*N+x),j=4*(yb*N+xb)
  const pa=a[i+3]>0,pb=xb>=0&&yb>=0&&xb<N&&yb<M&&b[j+3]>0
  if(!pa&&!pb)continue
  union++
  if(pa!==pb||a[i]!==b[j]||a[i+1]!==b[j+1]||a[i+2]!==b[j+2])changed++
 }
 return union?100*changed/union:0
}

const round=v=>Math.round(v*10)/10
const range=a=>a.length?Math.max(...a)-Math.min(...a):0

function clip(frames,name){
 const f0=frames[0]
 // 倒地另算：身子横过来，不量头和脚。
 const lying=name==='down'
 // 头部那一段：额头上 14 行到下 12 行，按额头点对齐后和第一帧比，量的是头本身变形、闪动。
 // 整个头挪动算在颈错和起伏里。
 const jitter=lying?0:Math.max(...frames.map(f=>{
  const dx=f.brow[0]-f0.brow[0],dy=f.brow[1]-f0.brow[1]
  return diff(f0.pixels,f.pixels,[Math.max(0,f0.brow[1]-14),Math.min(rowsOf(f0.pixels)-1,f0.brow[1]+12)],dx,dy)
 }))
 const ground=Math.max(...frames.map(f=>f.bottom))
 const float=lying?0:frames.filter(f=>f.bottom<ground).length
 // 脚滑：接地那一行最左、最右一格在帧间挪了多少（走路本来就要挪，只记不拦）。
 const contact=frames.filter(f=>f.bottom===ground&&f.ground.length)
 const slide=lying?0:Math.max(range(contact.map(f=>f.ground[0])),range(contact.map(f=>f.ground.at(-1))))
 return {
  jitter:round(jitter),
  neck:round(range(frames.map(f=>f.neck))),
  bob:range(frames.map(f=>f.top)),
  float,slide,
  edge:frames.filter(f=>f.edge).length
 }
}

// a 的每一帧找 b 里最像的一帧，取平均：越大越看得出是两个动作。
function apart(a,b){
 const v=a.map(fa=>Math.min(...b.map(fb=>diff(fa.pixels,fb.pixels))))
 return round(v.reduce((s,x)=>s+x,0)/v.length)
}

// looks 可选：{名字: 一身穿戴}，给了就量这些（守方人形用），不给照旧按职业量六名冒险者。
function measure({rig,art,jobs,looks}){
 const out={}
 const list=looks?Object.entries(looks):jobs.map((kind,f)=>[kind,rig.identity({kind,id:f+1},1)])
 for(const [kind,l] of list){
  const look={...l,gear:'none',cape:'none',hat:'none'}
  const clips={}
  for(const [name,times] of Object.entries(art.clips))
   clips[name]=[...times.keys()].map(i=>frame(rig.render(look,name,i)))
  const row={}
  for(const [name,frames] of Object.entries(clips))row[name]=clip(frames,name)
  row.apart={}
  for(const name of ['walk','attack','hurt','cheer'])if(clips[name]&&clips.idle)row.apart[name]=apart(clips[name],clips.idle)
  out[kind]=row
 }
 return out
}

// 哪个方向算变差。bob 和走路的 slide 只记不拦。
const worse={
 jitter:(now,was)=>now>was+0.5,
 neck:(now,was)=>now>was+0.5,
 float:(now,was)=>now>was,
 slide:(now,was,clip)=>clip!=='walk'&&now>was,
 edge:(now,was)=>now>was
}
function compare(now,base){
 const bad=[],good=[]
 for(const [kind,row] of Object.entries(now)){
  const old=base[kind]
  if(!old){bad.push(`${kind}：基线里没有`);continue}
  for(const [clip,m] of Object.entries(row)){
   if(clip==='apart'){
    for(const [k,v] of Object.entries(m)){
     const was=old.apart?.[k]
     if(was==null)bad.push(`${kind} ${k}对待机：基线里没有`)
     else if(v<was-0.5)bad.push(`${kind} ${k}对待机差异 ${v}%，基线 ${was}%`)
     else if(v>was+0.5)good.push(`${kind} ${k}对待机 ${was}→${v}`)
    }
    continue
   }
   const o=old[clip]
   if(!o){bad.push(`${kind} ${clip}：基线里没有`);continue}
   for(const [k,test] of Object.entries(worse)){
    if(test(m[k],o[k],clip))bad.push(`${kind} ${clip} ${k} ${m[k]}，基线 ${o[k]}`)
    else if(m[k]<o[k]&&(clip!=='walk'||k!=='slide'))good.push(`${kind} ${clip} ${k} ${o[k]}→${m[k]}`)
   }
  }
 }
 return {bad,good}
}

function table(now){
 const lines=['职业     动作    头抖% 颈错 起伏 浮起 脚滑 出框 | 对待机差异%']
 for(const [kind,row] of Object.entries(now))for(const [clip,m] of Object.entries(row)){
  if(clip==='apart')continue
  const a=row.apart[clip]
  lines.push([kind.padEnd(8),clip.padEnd(7),String(m.jitter).padStart(5),String(m.neck).padStart(4),
   String(m.bob).padStart(4),String(m.float).padStart(4),String(m.slide).padStart(4),String(m.edge).padStart(4),
   a==null?'':'| '+a].join(' '))
 }
 return lines.join('\n')
}

// file：基线文件，默认 battle/qc.json（六名冒险者）；守方人形的在 defenders/dolls/qc.json。
function check(ctx,{save=false,quiet=false,file=FILE}={}){
 const now=measure(ctx)
 if(!quiet)console.log(table(now))
 if(save||!fs.existsSync(file)){
  fs.writeFileSync(file,JSON.stringify(now,null,1)+'\n')
  console.log('动作质检：基线已记到 '+path.relative(path.dirname(__dirname),file))
  return now
 }
 const {bad,good}=compare(now,JSON.parse(fs.readFileSync(file,'utf8')))
 if(good.length)console.log('动作质检：比基线好了（确认后 node battle/qc.cjs --save）：\n  '+good.join('\n  '))
 if(bad.length)throw Error('动作质检比基线差：\n  '+bad.join('\n  '))
 console.log('动作质检：没有比基线差')
 return now
}

module.exports={measure,check,compare,table,diff}
if(require.main===module)check(require('./proof.cjs'),{save:process.argv.includes('--save')})
