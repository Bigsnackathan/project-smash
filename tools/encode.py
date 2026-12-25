#!/usr/bin/env python3
"""Packs the baker's float output into images the browser can load. Encoding: v = (x / range) ^ (1/2.2)"""
import numpy as np, cv2, json, gzip
LM=4096; RNG=10.0; GR=3.0
E=np.fromfile('build/lm.raw',np.float32).reshape(-1,LM,6); Dr=np.fromfile('build/dir.raw',np.float32).reshape(-1,LM,3)
print('nan',np.isnan(E).sum(),np.isnan(Dr).sum(),'max',E.max((0,1)),'p99',np.percentile(E[::8,::8,:3],99))
rows=E.shape[0]; H=(rows+15)//16*16; pad=lambda a:np.pad(a,((0,H-rows),(0,0),(0,0)))
E=pad(np.nan_to_num(E)); Dr=pad(np.nan_to_num(Dr))
rng=np.random.default_rng(1)
def enc(x,r): 
    v=np.clip(x/r,0,1)**(1/2.2)*255; return np.clip(v+rng.random(v.shape,np.float32)*.98,0,255).astype(np.uint8)
def jpg(n,im,q): cv2.imwrite(n,im[...,::-1],[cv2.IMWRITE_JPEG_QUALITY,q,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444,cv2.IMWRITE_JPEG_OPTIMIZE,1])
half=lambda a:cv2.resize(a,(LM//2,H//2),interpolation=cv2.INTER_AREA)
main=enc(E[...,:3],RNG); jpg('assets/light.jpg',main,91); jpg('assets/light_half.jpg',enc(half(E[...,:3]),RNG),92)
jpg('assets/flicker.jpg',enc(half(E[...,3:]),GR),88); jpg('assets/lightdir.jpg',(np.clip(half(Dr)*.5+.5,0,1)*255).astype(np.uint8),88)
V=np.fromfile('build/verts.raw',np.float32).reshape(-1,9); l=V[:,:3]@np.float32([.3,.6,.1])+V[:,3:6].sum(1)+1e-6
o=np.zeros((len(V),12),np.uint8); g=lambda x,r:(np.clip(np.nan_to_num(x)/r,0,1)**(1/2.2)*255+.5).astype(np.uint8)
o[:,0:3]=g(V[:,:3],RNG); o[:,4:7]=g(V[:,3:6],GR); o[:,8:11]=(np.clip(V[:,6:]/l[:,None]*.5+.5,0,1)*255+.5).astype(np.uint8); o.tofile('build/pLight.bin')
A=np.fromfile('build/amb.raw',np.float32).reshape(240,240,6); W=(A.sum(2)>0).astype(np.float32)
B=A.copy()
for _ in range(4): # spread into walls so bilinear lookups stay clean
    k=np.ones((3,3),np.float32); s=np.stack([cv2.filter2D(B[...,c]*W,-1,k,borderType=cv2.BORDER_CONSTANT) for c in range(6)],-1); w=cv2.filter2D(W,-1,k,borderType=cv2.BORDER_CONSTANT)
    B=np.where((W==0)[...,None],s/np.maximum(w,1)[...,None],B); W=np.maximum(W,(w>0).astype(np.float32))
a=np.zeros((240,480,4),np.uint8); a[:,:240,:3]=g(B[...,:3],RNG); a[:,240:,:3]=g(B[...,3:],GR); a[...,3]=255; a.tofile('build/amb.bin')
world=open('assets/world.bin','rb').read(); base=len(world); m=json.load(open('assets/world.json')); off=0
if 'pLight' in m['off']: raise SystemExit('run gen_map.mjs first')
for n in('pLight','amb'):
    b=open(f'build/{n}.bin','rb').read(); m['off'][n]=[len(world),len(b)]; world+=b
b=open('assets/pvs.bin','rb').read(); m['off']['pvs']=[len(world),len(b)]; world+=b
m.update(lmH=H,lmRange=RNG,flRange=GR); json.dump(m,open('assets/world.json','w'),separators=(',',':'))
gzip.open('assets/world.bin.gz','wb',9).write(world)
import os; os.remove('assets/world.bin'); os.remove('assets/pvs.bin')
cv2.imwrite('/tmp/lm.jpg',cv2.resize(main,(1600,H*1600//4096),interpolation=cv2.INTER_AREA)[...,::-1])
