"""holes.py names...: looks at each near model from 13 directions and lists where the inside of a surface is seen first (a hole, or a face the wrong way round).
Thin things that are meant to be seen from both sides (leaves, fins, flames) are left out by their size."""
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import numpy as np, math, collections
from models import MODELS
K=14
def look(V,F,paint,az,el):
    a,e=math.radians(az),math.radians(el); d=np.array([math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)]); r=np.array([math.cos(a),math.sin(a),0]); u=np.cross(d,r); X,Y,Z=V@r,V@u,V@d; lo=(X.min(),Y.min()); w,h=int((X.max()-lo[0])*K)+2,int((Y.max()-lo[1])*K)+2
    D=np.full((h,w),-1e9); I=np.full((h,w),-1); B=np.zeros((h,w),bool)
    for i,t in F:
        x,y,z=(X[t]-lo[0])*K,(Y[t]-lo[1])*K,Z[t]; q=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
        if abs(q)<1e-9: continue
        x0,x1,y0,y1=int(x.min()),int(x.max())+1,int(y.min()),int(y.max())+1; gx,gy=np.arange(x0,min(x1,w-1)+1)[None]+.5,np.arange(y0,min(y1,h-1)+1)[:,None]+.5
        b=((gx-x[0])*(y[2]-y[0])-(x[2]-x[0])*(gy-y[0]))/q; c=((x[1]-x[0])*(gy-y[0])-(gx-x[0])*(y[1]-y[0]))/q; m=(1-b-c>=0)&(b>=0)&(c>=0)
        if not m.any(): continue
        zz=(1-b-c)*z[0]+b*z[1]+c*z[2]; S=(slice(y0,y0+m.shape[0]),slice(x0,x0+m.shape[1])); o=m&(zz>D[S]); D[S][o]=zz[o]; I[S][o]=i; B[S][o]=q<0
    return I,B
for n in sys.argv[1:] or MODELS:
    s=MODELS[n](); V=np.array(s.v); F=[(i,np.array((f[0],f[j],f[j+1]))) for i,f in enumerate(s.f) for j in range(1,len(f)-1)]; C=collections.Counter(); mid={}
    for az,el in [(0,2),(45,2),(90,2),(135,2),(180,2),(225,2),(270,2),(315,2),(30,40),(150,40),(210,40),(330,40),(0,89)]:
        I,B=look(V,F,s.paint,az,el)
        for i,k in zip(*np.unique(I[B&(I>=0)],return_counts=True)):
            if k/K/K>.02: C[(s.paint[i],)]+=k/K/K; mid.setdefault(s.paint[i],[]).append((round(k/K/K,2),(az,el),tuple(np.round(V[list(s.f[i])].mean(0),1))))
    print(f'{n:14s}',' '.join(f'{p[0]}:{a:.1f}' for p,a in C.most_common(7)))
    for p,_ in C.most_common(3): print('      ',p[0],sorted(mid[p[0]],reverse=True)[:3])
