// Alpha-aware resampling. Keep 48px cells, integer anchors and small gutter adjustments in source space.
const P=require('../../paths.cjs')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {png,read,save,boxes,sample:chroma}=require('../../lib/sample.cjs')
const {PNG}=require('pngjs')
process.chdir(__dirname)
require('../../lib/sums.cjs').verify('sources.sha256')
const target=P.dist()+'/'
const sheets={
  item:{cols:6,rows:4},
  mob:{cols:4,rows:3,ys:[0,351,705,1086],xs:[[0,368,728,1048,1448],[0,374,723,1057,1448],[0,364,707,1072,1448]]},
  icon:{cols:6,rows:4,ys:[0,269,517,754,1024],xs:[[0,278,527,767,1020,1278,1536],[0,272,512,769,1016,1225,1536]]},
}
const {items,mobs,bosses,kinds}=require('./layout.json')
const output=png(12*48,14*48)
const used=new Set()
function put(index,tile,defender=false){
  assert(!used.has(index)&&index<168,'duplicate or out of bounds: '+index)
  assert(tile.width<=48&&tile.height<=48)
  let visible=0
  for(let k=3;k<tile.data.length;k+=4){
    assert(tile.data[k]===0||tile.data[k]===255,'partial alpha: '+index)
    if(tile.data[k])visible++
  }
  assert(visible>80,'empty cell: '+index)
  used.add(index)
  const left=index%12*48,top=Math.floor(index/12)*48
  if(!defender){
    PNG.bitblt(tile,output,0,0,tile.width,tile.height,left+Math.floor((48-tile.width)/2),top+(tile.height===48?0:47-tile.height))
    return
  }
  for(let x=0;x<48;x++){
    assert.equal(tile.data[4*(47*48+x)+3],0,'Foot would be clipped')
    PNG.bitblt(tile,output,x,0,1,47,left+47-x,top+1)
  }
}
function sample(p,x0,y0,w,h,W,H,opaque=false){
  const result=png(W,H), {data}=result
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    let sum=0,r=0,g=0,b=0
    for(let j=0;j<5;j++)for(let i=0;i<5;i++){
      const u=Math.floor(x0+(x+.18+i*.16)*w/W), v=Math.floor(y0+(y+.18+j*.16)*h/H)
      const k=4*(u+v*p.width)
      if(p.data[k+3]<145)continue
      sum++;r+=p.data[k];g+=p.data[k+1];b+=p.data[k+2]
    }
    if(sum<11)continue
    const k=4*(x+W*y)
    for(const [c,s] of [r,g,b].entries()){
      const a=s/sum
      data[k+c]=Math.min(255,Math.max(0,Math.round((a+(a-100)*(opaque?.035:.13))/6)*6))
    }
    data[k+3]=255
  }
  return result
}
const offsets={item:0,mob:24,icon:52}
for(const [name,{cols,rows,xs,ys}] of Object.entries(sheets)){
  // 道具母图第二版：只换了墓碑那一格（去掉幽灵，幽灵少女改做部下了），其余逐像素没动
  const p=read('src/'+(name==='item'?'item-v2':name)+'.png')
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const slot=offsets[name]+j*cols+i
    if([24,34,35].includes(slot))continue
    const X=k=>xs?.[j]?.[k]??k*p.width/cols,Y=k=>ys?.[k]??k*p.height/rows
    let l=X(i+1),r=0,t=Y(j+1),b=0
    for(let y=Y(j);y<Y(j+1);y++)for(let x=X(i);x<X(i+1);x++){
      if(p.data[(y*p.width+x)*4+3]<190)continue
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
    }
    const w=r-l+1,h=b-t+1,scale=46/Math.max(w,h)
    const W=Math.round(w*scale),H=Math.round(h*scale)
    assert(W>10&&H>10,name+' '+slot)
    const tile=sample(p,l,t,w,h,W,H)
    put(slot,tile)
  }
}
const art=(id,key='equipped')=>read('../../out/g/'+id+'/'+key+'.png')
const special=require('./evolution.cjs')()
put(24,art('mob-skeleton'),true)
put(100,art('mob-skeleton','portrait'))
mobs.forEach((id,i)=>{
  const [head,body]=special[id]||[art('mob-'+id,'portrait'),art('mob-'+id)]
  put(36+i,body,true)
  put(101+i,head)
})
bosses.forEach((id,i)=>{
  put(i<2?34+i:44+i,art('boss-'+id),true)
  put(111+i,art('boss-'+id,'portrait'))
})
items.forEach((id,i)=>put(76+i,art('item_leg-'+id),true))
kinds.forEach((id,i)=>put(118+i,art('kind-'+id)))
const talents=read(require("./talents.json").output)
boxes(talents).forEach((rect,i)=>{
  const scale=46/Math.max(rect[2],rect[3])
  const w=Math.round(rect[2]*scale),h=Math.round(rect[3]*scale)
  put(128+i,chroma(talents,rect,w,h,{x:Math.round((48-w)/2),y:Math.round((48-h)/2)}))
})
function publish(file,p){
  if(process.argv.includes('--publish'))save(target+file+'.png',p)
  else assert.deepEqual(read(target+file+'.png').data,p.data,file)
}
// 界面图标 32 格（宝箱六档关、开，霜石，11 枚天赋）：一张 6×4 的母图，接在第 13、14 行（144 起），格子在 layout.json 的 extra。
// 颜色只用界面色板：每枚只压到 icons32.json 里它许用的几种色，每色五档，不描边，底下垫一格厚底色。
// 画在 32 格里，最近邻放大 1.5 倍进 48 格：界面按 32 显示时逐像素还原。
{
  const p=read('src/icons32-v2.png'),{ids,colors,use}=require('./src/icons32-v2.json'),{extra}=require('./layout.json')
  assert.deepEqual(Object.keys(extra),ids)
  assert.deepEqual(Object.keys(use),ids)
  const cw=p.width/6,ch=p.height/4
  const rgb=h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16))
  const BASE=rgb(colors.base),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
  const tones=c=>[mix(c,[255,255,255],.5),mix(c,[255,255,255],.25),c,mix(c,BASE,.21),mix(c,BASE,.42)]
  const lab=c=>{
    const [r,g,b]=c.map(v=>{v/=255;return v>.04045?((v+.055)/1.055)**2.4:v/12.92})
    const f=v=>v>.008856?Math.cbrt(v):7.787*v+16/116
    const x=f((.4124*r+.3576*g+.1805*b)/.9505),y=f(.2126*r+.7152*g+.0722*b),z=f((.0193*r+.1192*g+.9505*b)/1.089)
    return [116*y-16,500*(x-y),200*(y-z)]
  }
  const DEEPEN=1.3 // 比整枚中间亮度暗的地方再压深：母图的暗部比色板的暗档浅，直接取最近色铆钉和纹路会糊掉
  const solid=(x,y)=>p.data[(y*p.width+x)*4+3]>128
  // 格线按名义位置附近最空的一行、一列取（母图的格子不完全等宽）。
  const cut=(k,n,size,count)=>{
    if(k===0||k===n)return k*size
    let best=k*size,low=Infinity
    for(let c=k*size-40;c<=k*size+40;c++){const v=count(c)+Math.abs(c-k*size)*.01;if(v<low){low=v;best=c}}
    assert(low<1,'格线上有东西：'+k)
    return best
  }
  const ys=[0,1,2,3,4].map(k=>cut(k,4,ch,y=>{let m=0;for(let x=0;x<p.width;x++)m+=solid(x,y);return m}))
  const cells=ids.map((id,n)=>{
    const i=n%6,j=Math.floor(n/6)
    const col=k=>cut(k,6,cw,x=>{let m=0;for(let y=ys[j];y<ys[j+1];y++)m+=solid(x,y);return m})
    const x0=col(i),x1=col(i+1)
    let l=x1,r=x0,t=ys[j+1],b=ys[j]
    for(let y=ys[j];y<ys[j+1];y++)for(let x=x0;x<x1;x++)if(solid(x,y)){
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
    }
    assert(r>l&&b>t,id)
    return {X:l,Y:t,w:r-l+1,h:b-t+1}
  })
  // 十二只宝箱同一个缩放、底边对齐：关、开互换时不跳。
  const chest=Math.min(30/Math.max(...cells.slice(0,12).map(c=>c.w)),30/Math.max(...cells.slice(0,12).map(c=>c.h)))
  ids.forEach((id,n)=>{
    const {X,Y,w,h}=cells[n],scale=n<12?chest:Math.min(30/w,30/h)
    const pal=[...use[id].flatMap(k=>tones(rgb(colors[k]))),BASE].map(c=>c.map(Math.round))
    const labs=pal.map(lab)
    // 先把大图每个像素压到色板，再按块取最多的那个色（透明过半就空）
    const L=[],idx=new Int16Array(w*h).fill(-1),lights=[]
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      if(!solid(X+x,Y+y)){L.push(null);continue}
      const k=((Y+y)*p.width+X+x)*4,v=lab([p.data[k],p.data[k+1],p.data[k+2]])
      L.push(v);lights.push(v[0])
    }
    lights.sort((a,b)=>a-b)
    const mid=lights.length%2?lights[(lights.length-1)/2]:(lights[lights.length/2-1]+lights[lights.length/2])/2
    L.forEach((v,i)=>{
      if(!v)return
      const l=v[0]<mid?mid+(v[0]-mid)*DEEPEN:v[0]
      let best=0,low=Infinity
      labs.forEach((q,j)=>{const d=(l-q[0])**2+(v[1]-q[1])**2+(v[2]-q[2])**2;if(d<low){low=d;best=j}})
      idx[i]=best
    })
    const W=Math.min(32,Math.max(1,Math.round(w*scale))),H=Math.min(31,Math.max(1,Math.round(h*scale)))
    const small=png(32,32),left=Math.floor((32-W)/2),top=n<12?31-H:Math.floor((31-H)/2)
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const y0=Math.floor(y/scale),y1=Math.min(h,Math.max(y0+1,Math.floor((y+1)/scale)))
      const x0=Math.floor(x/scale),x1=Math.min(w,Math.max(x0+1,Math.floor((x+1)/scale)))
      const count=new Array(pal.length).fill(0);let empty=0,total=0
      for(let b=y0;b<y1;b++)for(let a=x0;a<x1;a++){total++;const v=idx[b*w+a];if(v<0)empty++;else count[v]++}
      if(!total||empty*2>total)continue
      const c=pal[count.indexOf(Math.max(...count))],k=((top+y)*32+left+x)*4
      small.data[k]=c[0];small.data[k+1]=c[1];small.data[k+2]=c[2];small.data[k+3]=255
    }
    // 垫底：不透明像素正下方的空格填厚底色
    const shown=Array.from({length:32*32},(_,i)=>small.data[i*4+3]>0)
    for(let y=1;y<32;y++)for(let x=0;x<32;x++)if(shown[(y-1)*32+x]&&!shown[y*32+x]){
      const k=(y*32+x)*4
      small.data[k]=BASE[0];small.data[k+1]=BASE[1];small.data[k+2]=BASE[2];small.data[k+3]=255
    }
    const tile=png(48,48)
    for(let y=0;y<48;y++)for(let x=0;x<48;x++)
      small.data.copy(tile.data,(y*48+x)*4,(Math.floor((y+.5)/1.5)*32+Math.floor((x+.5)/1.5))*4,(Math.floor((y+.5)/1.5)*32+Math.floor((x+.5)/1.5))*4+4)
    assert.equal(extra[id],144+n)
    put(144+n,tile)
  })
}
assert.equal(used.size,164)
publish('treasury',output)
for(const id of ['battle','hall']){
  const p=read('src/'+id+'.png')
  publish(id,sample(p,0,0,p.width,p.height,432,144,true))
}
console.log(used.size+' tiles + two backdrops')
