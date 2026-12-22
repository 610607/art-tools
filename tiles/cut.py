"""把出图切成单件、找回像素格、缩到 1:1。python3 cut.py → parts/*.png + parts.json"""
import json,sys
from pathlib import Path
import numpy as np
from PIL import Image
R=Path(__file__).parent; OUT=R/'parts'; OUT.mkdir(exist_ok=True)
SHEETS=json.loads((R/'sheets.json').read_text())
NAMES={k:v['names'] for k,v in SHEETS.items() if 'names' in v}
def comps(m):
    """按空隙合并：先膨胀再连通"""
    k=7; d=m.copy()
    for ax in (0,1):
        e=d.copy()
        for s in range(1,k+1): e|=np.roll(d,s,ax)|np.roll(d,-s,ax)
        d=e
    s=d[::4,::4]; lab=np.zeros(s.shape,int); n=0; out=[]
    for y,x in zip(*np.nonzero(s)):
        if lab[y,x]: continue
        n+=1; st=[(y,x)]; lab[y,x]=n; pts=[]
        while st:
            a,b=st.pop(); pts.append((a,b))
            for c,e in((a+1,b),(a-1,b),(a,b+1),(a,b-1)):
                if 0<=c<s.shape[0] and 0<=e<s.shape[1] and s[c,e] and not lab[c,e]: lab[c,e]=n; st.append((c,e))
        p=np.array(pts)*4; y0,x0=np.maximum(p.min(0)-8,0); y1,x1=p.max(0)+12
        out.append((x0,y0,x1,y1,len(pts)))
    return [c for c in out if c[4]>60]
def period(g,lo=4,hi=11):
    best=(-9,)
    n=len(g); x=np.arange(n); t=g.sum()
    for p in np.arange(lo,hi,.04):
        z=(g*np.exp(2j*np.pi*x/p)).sum()/t
        z2=(g*np.exp(4j*np.pi*x/p)).sum()/t
        s=abs(z)+.5*abs(z2)
        if s>best[0]: best=(s,p,(np.angle(z)/(2*np.pi)*p)%p)
    return best
def edges(a,ax):
    f=a[...,:3].astype(float)*(a[...,3:]>127)
    g=np.abs(np.diff(f,axis=ax)).sum(2); g=np.where(g>60,g,0)
    return np.concatenate([[0],g.sum(1-ax)])
def sample(a,p,ox,oy):
    h,w=a.shape[:2]; xs=np.arange(ox-p,w,p); ys=np.arange(oy-p,h,p); o=np.zeros((len(ys),len(xs),4),np.uint8)
    for j,y in enumerate(ys):
        for i,x in enumerate(xs):
            b=a[max(0,int(y+p*.25)):max(1,int(np.ceil(y+p*.75))),max(0,int(x+p*.25)):max(1,int(np.ceil(x+p*.75)))].reshape(-1,4)
            if len(b) and (b[:,3]>127).mean()>.5: o[j,i,:3]=np.median(b[b[:,3]>127][:,:3],0); o[j,i,3]=255
    ys_,xs_=np.nonzero(o[...,3]); return o[ys_.min():ys_.max()+1,xs_.min():xs_.max()+1]
info={}
import sys
for sheet,names in NAMES.items():
    if sys.argv[1:] and sheet not in sys.argv[1:]: continue
    a=np.asarray(Image.open(R/'out'/'raw'/f'{sheet}.png').convert('RGBA')).copy()
    if a[3,3,3]>200:
        r,g,b=[a[...,i].astype(int) for i in range(3)]; a[(r-g>90)&(b-g>90)&(abs(r-b)<70),3]=0
    c=comps(a[...,3]>127)
    # 分行
    c.sort(key=lambda b:b[3]); rows=[[c[0]]]
    for b in c[1:]:
        (rows[-1].append(b) if b[3]-rows[-1][0][3]<110 else rows.append([b]))
    c=[b for r in rows for b in sorted(r)]
    print(sheet,len(c),'/',len(names),[len(r) for r in rows])
    ps=[]
    for b in c:
        s=a[b[1]:b[3],b[0]:b[2]]; px=period(edges(s,1)); py=period(edges(s,0)); ps.append((px,py))
    P=[x[1] for q in ps for x in q]; w=[x[0] for q in ps for x in q]
    # 整张同一个格距：取得分最高的
    cand=np.arange(*SHEETS[sheet].get('pitch',(4.5,7)),.04); tot=[sum(abs((lambda g:(g*np.exp(2j*np.pi*np.arange(len(g))/p)).sum()/g.sum())(edges(a[b[1]:b[3],b[0]:b[2]],ax))) for b in c for ax in(0,1)) for p in cand]
    p0=cand[int(np.argmax(tot))]; print('  格距',round(p0,2),'得分',round(max(tot)/len(c)/2,2),'平均',round(np.mean(tot)/len(c)/2,2))
    for b,nm in zip(c,names):
        s=a[b[1]:b[3],b[0]:b[2]]
        p1=SHEETS[sheet].get('only',{}).get(nm)
        if p1: p0_,p0=p0,p1
        px=period(edges(s,1),p0*.96,p0*1.04); py=period(edges(s,0),p0*.96,p0*1.04)
        p=(px[1]+py[1])/2; o=sample(s,p,px[2],py[2])
        if p1: p0=p0_
        Image.fromarray(o).save(OUT/f'{nm}.png'); info[nm]=[o.shape[1],o.shape[0]]
print({k:v for k,v in info.items()})
