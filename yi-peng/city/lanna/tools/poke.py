"""what sticks out of the roofs: looks straight down on every roofed model and names the paints that lie on top inside the roof's outline"""
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import numpy as np, collections
from models import MODELS
K=20
for n in sys.argv[1:] or ['VIHARN_L','VIHARN_M','UBOSOT','TEAK_HALL','HO_TRAI','SALA','KUTI_L','KUTI_S','BELL_TOWER']:
    s=MODELS[n](); V=np.array(s.v); lo=V.min(0); hi=V.max(0); w,h=int((hi[0]-lo[0])*K)+2,int((hi[1]-lo[1])*K)+2; Z=np.full((h,w),-9.); I=np.full((h,w),-1); R=np.full((h,w),-9.)
    for fi,f in enumerate(s.f):
        for i in range(1,len(f)-1):
            t=V[[f[0],f[i],f[i+1]]]; x,y,z=(t[:,0]-lo[0])*K,(t[:,1]-lo[1])*K,t[:,2]; q=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
            if abs(q)<1e-9: continue
            x0,x1,y0,y1=int(x.min()),int(x.max())+1,int(y.min()),int(y.max())+1; gx,gy=np.arange(x0,x1+1)[None]+.5,np.arange(y0,y1+1)[:,None]+.5
            b=((gx-x[0])*(y[2]-y[0])-(x[2]-x[0])*(gy-y[0]))/q; c=((x[1]-x[0])*(gy-y[0])-(gx-x[0])*(y[1]-y[0]))/q; m=(1-b-c>=0)&(b>=0)&(c>=0)
            if not m.any(): continue
            zz=(1-b-c)*z[0]+b*z[1]+c*z[2]; S=(slice(y0,y1+1),slice(x0,x1+1)); mm=m[:Z[S].shape[0],:Z[S].shape[1]]; zz=zz[:mm.shape[0],:mm.shape[1]]; o=mm&(zz>Z[S]); Z[S][o]=zz[o]; I[S][o]=fi
            if s.paint[fi].startswith('tile'): R[S][mm]=np.maximum(R[S][mm],zz[mm])
    C=collections.defaultdict(list)
    for j,i in zip(*np.nonzero((I>=0)&(R>-8))):
        p=s.paint[I[j,i]]
        if not p.startswith('tile'): C[p].append((round((i+.5)/K+lo[0],2),round((j+.5)/K+lo[1],2),round(Z[j,i],2)))
    print(n,{p:(len(q),q[len(q)//2]) for p,q in C.items()})
