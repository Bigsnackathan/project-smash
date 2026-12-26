import numpy as np,ctypes,cv2,json,gzip,time,struct
from look import mesh,normals,L,fp
import fast_simplification,xatlas
rng=np.random.default_rng(4);t0=time.time()
v,f=mesh(.0034)
# keep the main body only
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
g=coo_matrix((np.ones(len(f)),(f[:,0],f[:,1])),shape=(len(v),)*2);n,l=connected_components(g,False);big=np.bincount(l).argmax();print('islands',n);f=f[l[f[:,0]]==big]
f=f[:,::-1] if np.mean(np.einsum('ij,ij->i',np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]),normals(v[f[:,0]])))<0 else f
used=np.unique(f);m=np.full(len(v),-1);m[used]=np.arange(len(used));v=v[used];f=m[f]
# keep more triangles on head and hands: simplify by region through scaling
def warp(p): return p
v,f=fast_simplification.simplify(v.astype(np.float32),f.astype(np.int32),target_count=13000,agg=4);print('tris',len(f),time.time()-t0)
vm,idx,uv=xatlas.parametrize(v,f);v=v[vm];f=idx.astype(np.int64);print('verts',len(v),time.time()-t0)
S=1536
# rasterise positions into the texture
P=np.zeros((S,S,3),np.float32);M=np.zeros((S,S),np.uint8);px=uv*S-.5
for t in f:
    a,b,c=px[t];x0,y0=np.floor(np.minimum(np.minimum(a,b),c)).astype(int)-1;x1,y1=np.ceil(np.maximum(np.maximum(a,b),c)).astype(int)+1;x0=max(x0,0);y0=max(y0,0);x1=min(x1,S-1);y1=min(y1,S-1)
    X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    if abs(den)<1e-9:continue
    w0=((b[1]-c[1])*(X-c[0])+(c[0]-b[0])*(Y-c[1]))/den;w1=((c[1]-a[1])*(X-c[0])+(a[0]-c[0])*(Y-c[1]))/den;w2=1-w0-w1;k=(w0>=-.02)&(w1>=-.02)&(w2>=-.02)
    if not k.any():continue
    q=w0[k][:,None]*v[t[0]]+w1[k][:,None]*v[t[1]]+w2[k][:,None]*v[t[2]];P[Y[k],X[k]]=q;M[Y[k],X[k]]=1
print('raster',M.mean(),time.time()-t0)
pt=np.ascontiguousarray(P[M>0],np.float32);O=np.zeros((len(pt),9),np.float32);L.bake(pt.ctypes.data_as(fp),O.ctypes.data_as(fp),ctypes.c_long(len(pt)));print('baked',time.time()-t0)
pm=np.ascontiguousarray(O[:,:3],np.float32);mt=np.zeros(len(pm),np.int32);L.mats(pm.ctypes.data_as(fp),mt.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),ctypes.c_long(len(pm)))
np.savez('/tmp/abake.npz',v=v,f=f,uv=uv,M=M,O=O,mt=mt)
