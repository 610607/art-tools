const fs=require('node:fs')
const {GIFEncoder,quantize,applyPalette}=require('gifenc')

// 横排六人。蓄力和出手共用攻击时间线，另出两段便于逐段检查。
module.exports=function loops(out,rig,looks,clips){
  const w=48*looks.length,H=rig.render(looks[0],'idle',0).pixels.length/192
  const ranges={charge:['attack',[0,1,2,1]],strike:['attack',[2,3,4,5,6,7]]}
  for(const name of [...Object.keys(clips),...Object.keys(ranges)]){
    const [clip,indices]=ranges[name]??[name,Object.keys(clips[name]).map(Number)]
    const frames=indices.map(i=>{
      const rgba=new Uint8Array(w*H*4)
      for(const [n,l] of looks.entries()){
        const p=rig.render(l,clip,i).pixels
        for(let k=0;k<48*H;k++){
          const j=4*((k/48|0)*w+n*48+k%48)
          rgba.set(p[k*4+3]?p.subarray(k*4,k*4+4):[52,47,74,255],j)
        }
      }
      return rgba
    })
    const palette=quantize(Buffer.concat(frames),256)
    const indexed=frames.map(p=>applyPalette(p,palette))
    for(const s of [1,3]){
      const gif=GIFEncoder()
      let ms=0
      for(const [n,p] of indexed.entries()){
        const pixels=new Uint8Array(w*H*s*s)
        for(let y=0;y<H*s;y++)for(let x=0;x<w*s;x++)
          pixels[y*w*s+x]=p[(y/s|0)*w+(x/s|0)]
        const start=Math.round(ms/10)
        ms+=clips[clip][indices[n]]
        gif.writeFrame(pixels,w*s,H*s,{palette,delay:(Math.round(ms/10)-start)*10})
      }
      gif.finish()
      fs.writeFileSync(out+'/'+name+'-'+s+'x.gif',gif.bytes())
    }
  }
}
