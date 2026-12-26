import ctypes,numpy as np,time,sys,cv2
L=ctypes.CDLL('./sculpt.so');f=ctypes.c_float;fp=ctypes.POINTER(f)
def mesh(h):
    from skimage.measure import marching_cubes
    x0,y0,z0=-.72,-.02,-.30;nx,ny,nz=int(1.44/h),int(2.62/h),int(.62/h);o=np.empty((ny,nz,nx),np.float32)
    L.grid(o.ctypes.data_as(fp),nx,ny,nz,f(x0),f(y0),f(z0),f(h));v,t,n,_=marching_cubes(o,0.0,spacing=(h,h,h));v=v[:,[2,0,1]]+[x0,y0,z0];return v.astype(np.float32),t
def normals(v):
    v=np.ascontiguousarray(v,np.float32);o=np.empty_like(v);L.normals(v.ctypes.data_as(fp),o.ctypes.data_as(fp),ctypes.c_long(len(v)));return o
def zbuf(v,col,S,cx,cy,rot):
    c,s=np.cos(rot),np.sin(rot);x=v[:,0]*c+v[:,2]*s;z=-v[:,0]*s+v[:,2]*c;return x,z
if __name__=='__main__':
    t=time.time();v,fa=mesh(.0045);print(len(v),len(fa),time.time()-t);n=normals(v);ims=[]
    def shot(rot,cx,cy,S,W,H):
        c,s=np.cos(rot),np.sin(rot);x=v[:,0]*c+v[:,2]*s;z=-v[:,0]*s+v[:,2]*c;nx=n[:,0]*c+n[:,2]*s;nz=-n[:,0]*s+n[:,2]*c
        u=((x-cx)*S+W/2).astype(int);w=(H/2-(v[:,1]-cy)*S).astype(int);k=(u>=0)&(u<W-12)&(w>=0)&(w<H-12)&(nz>0);sh=np.clip(nx*-.45+n[:,1]*.5+nz*.75,0,1)*.8+.08+.25*np.clip(nx,0,1)**2;im=np.zeros((H,W),np.float32);o=np.argsort(z[k]);r=int(S*.0045)+2
        uu,ww,ss=u[k][o],w[k][o],sh[k][o]
        for a in range(r):
            for b in range(r):
                m=np.full((H,W),-9.,np.float32)
                pass
        dep=np.full((H,W),-9,np.float32)
        for a in range(r):
            for b in range(r):
                np.maximum.at(dep,(ww+a,uu+b),z[k][o])
        for a in range(r):
            for b in range(r):
                g=z[k][o]>=dep[ww+a,uu+b]-1e-4;im[(ww+a)[g],(uu+b)[g]]=ss[g]
        return im
    a=[shot(r,0,1.3,330,420,900) for r in(0,.8,1.57,3.14)]
    hd=np.hstack([shot(0,0,2.33,1500,560,560),shot(.9,.03,2.33,1500,560,560),shot(.25,.55,.85,1200,560,560)])
    top=np.hstack(a);hd=cv2.resize(hd,(top.shape[1],int(560*top.shape[1]/1680)));cv2.imwrite('/tmp/mon.jpg',np.vstack([top,hd])*255)
