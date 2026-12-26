import numpy as np,cv2,json,gzip
from look import normals
d=np.load('/tmp/abake.npz');v,f,uv,M,O=[d[k] for k in('v','f','uv','M','O')];S=M.shape[0];rng=np.random.default_rng(11)
# ───── bones (rest pose has no rotations, so every bone is just an offset)
B=[];ix={}
def bone(n,parent,p,tip,r): ix[n]=len(B);B.append(dict(n=n,p=ix.get(parent,-1),h=[float(x) for x in p],t=[float(x) for x in tip],r=r))
A=np.array
bone('hips','',A([0,.97,0]),A([0,1.04,0]),.13);bone('spine1','hips',A([0,1.09,0]),A([0,1.18,0]),.12);bone('spine2','spine1',A([0,1.20,0]),A([0,1.29,0]),.13);bone('chest','spine2',A([0,1.31,-.005]),A([0,1.44,-.01]),.14)
bone('neck','chest',A([0,1.50,-.008]),A([0,1.545,0]),.055);bone('head','neck',A([0,1.56,.002]),A([0,1.70,.01]),.11)
for s,sg in(('L',1),('R',-1)):
    m=A([sg,1,1]);Sh=A([.185,1.435,-.012]);E=A([.325,1.185,-.022]);W=A([.435,.955,.012]);nn=A([.43,-.90,.05]);nn=nn/np.linalg.norm(nn);K=W+nn*.078
    bone('clav'+s,'chest',A([.04,1.44,-.005])*m,A([.15,1.44,-.01])*m,.05);bone('arm'+s,'clav'+s,Sh*m,E*m,.055);bone('fore'+s,'arm'+s,E*m,W*m,.045);bone('hand'+s,'fore'+s,W*m,K*m,.03)
    def fin(n,a,dr,cu,Ln,par):
        q=a.copy()
        for i,l in enumerate((.42*Ln,.32*Ln,.26*Ln)):
            v_=dr+cu*i*.45;v_=v_/np.linalg.norm(v_);e=q+v_*l;bone(f'{n}{i}{s}',par,q*m,e*m,.0115);par=f'{n}{i}{s}';q=e
    for i in range(4): z=(1.5-i)*.0205;fin('f'+str(i),K+A([0,-.004+.004*(i in(1,2)),z]),nn+A([0,0,z*2.2]),A([-.42,-.05,0]),.066 if i==3 else .080 if i==0 else .087,'hand'+s)
    fin('th',W+A([-.006,-.018,.026]),A([-.05,-.72,.66]),A([-.2,-.35,-.1]),.088,'hand'+s)
    bone('thigh'+s,'hips',A([.088,.935,0])*m,A([.103,.50,.018])*m,.075);bone('shin'+s,'thigh'+s,A([.103,.50,.018])*m,A([.112,.10,-.022])*m,.06);bone('foot'+s,'shin'+s,A([.112,.10,-.022])*m,A([.12,.05,.08])*m,.05);bone('toe'+s,'foot'+s,A([.122,.045,.095])*m,A([.124,.045,.16])*m,.045)
n=len(B);print('bones',n)
# ───── weights: distance to bone capsules, region rules, then smoothing over the mesh
D=np.zeros((len(v),n),np.float32)
for i,b in enumerate(B):
    a,t=A(b['h']),A(b['t']);ba=t-a;h=np.clip(((v-a)@ba)/(ba@ba),0,1);D[:,i]=np.linalg.norm(v-a-h[:,None]*ba,axis=1)-b['r']
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
W=1/np.maximum(D+.02,.006)**5
side=np.where(v[:,0]>0,'L','R')
for i,b in enumerate(B):
    nm=b['n']
    if nm[-1] in'LR' and nm not in('',):W[(side!=nm[-1]),i]=0
    if nm.startswith(('f0','f1','f2','f3','th')) and not nm.startswith('thigh'):W[:,i]*=(v[:,1]<.955)&(np.abs(v[:,0])>.40)
    if nm.startswith(('arm','fore','hand')):W[:,i]*=(np.abs(v[:,0])>.13)&(v[:,1]>.7)
    if nm.startswith(('thigh','shin','foot','toe')):W[:,i]*=(np.abs(v[:,0])<.24)&(v[:,1]<1.04)
    if nm in('hips','spine1','spine2','chest'):W[:,i]*=(np.abs(v[:,0])<.25)
hd=v[:,1]>1.555;W[hd]=0;W[hd,ix['head']]=1;W[~hd,ix['head']]*=.2
pk=(v[:,2]<-.105)&(v[:,1]>1.08)&(np.abs(v[:,0])<.15)&(v[:,1]<1.54);W[pk]=0;W[pk,ix['chest']]=1
W/=W.sum(1,keepdims=True)
key=np.round(v*1e5).astype(np.int64);_,inv=np.unique(key,axis=0,return_inverse=True);inv=inv.ravel();nu=inv.max()+1
from scipy.sparse import coo_matrix,diags
e=np.concatenate([inv[f[:,[0,1]]],inv[f[:,[1,2]]],inv[f[:,[2,0]]]]);G=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(nu,nu)).tocsr();G=((G+G.T)>0).astype(np.float32);G=diags(1/np.maximum(np.asarray(G.sum(1)).ravel(),1))@G
Wu=np.zeros((nu,n),np.float32);Wu[inv]=W;hu=np.zeros(nu,bool);hu[inv]=hd
for _ in range(7): Wn=.45*Wu+.55*(G@Wu);Wu=Wn
W=Wu[inv];o=np.argsort(-W,1)[:,:4];w4=np.take_along_axis(W,o,1);w4/=w4.sum(1,keepdims=True)
# ───── paint: suit stays pale so each player's colour can tint it (mask in mix.b)
mt=np.load('/tmp/abake.npz')['mt'];P,N,ao,th,cu=O[:,:3],O[:,3:6],O[:,6],O[:,7],O[:,8]
def ns(p,fr,seed=0,oc=3):
    s=0;a=.5
    for k in range(oc):
        r=np.random.default_rng(seed+k);g=r.random((48,48,48)).astype(np.float32);q=p*fr;i=np.floor(q).astype(int);t=q-i;t=t*t*(3-2*t);i%=48;j=(i+1)%48;c=0
        for dx in(0,1):
            for dy in(0,1):
                for dz in(0,1):c=c+g[(j if dx else i)[:,0],(j if dy else i)[:,1],(j if dz else i)[:,2]]*(t[:,0] if dx else 1-t[:,0])*(t[:,1] if dy else 1-t[:,1])*(t[:,2] if dz else 1-t[:,2])
        s=s+a*c;a*=.5;fr*=2.1
    return s/(1-.5**oc)
mx=lambda a,b,t:a+(np.asarray(b,np.float32)-a)*t[:,None]
x,y,z=P.T;ax=np.abs(x);n1=ns(P,9,1);n2=ns(P,34,5);n3=ns(P,150,9)
pal=np.float32([[.80,.80,.78],[.10,.10,.105],[.085,.09,.095],[.03,.035,.04],[.235,.215,.17],[.42,.43,.42]]);c=pal[mt].copy();c*=(.92+.12*(n3-.5)+.14*(n2-.5))[:,None]
su=mt==0;gr=np.clip(ss(.56,.72,n1*.7+n2*.3+.16*ss(.9,.3,y)+.10*ss(.75,.45,ao))*.75,0,1);c=mx(c,[.30,.25,.16],gr*su*.75);c=mx(c,[.17,.14,.09],ss(.42,.25,y)*su*(.35+.4*n2));c=mx(c,[.33,.28,.18],ss(.5,.68,n2*.6+n1*.4)*(mt==1)*.45*ss(.35,.0,y))
stripe=su&(((np.abs(y-1.255)<.018)&(ax<.24)&(z>-.2)&(ax<.19))|(np.abs(y-.36)<.017))
arm=su&(ax>.2)&(np.abs((ax-.255)*.49+(y-1.31)*-.87)<.017);re=stripe|arm;c[re]=[.72,.74,.70]
c*=(.45+.55*ss(.05,.8,ao))[:,None];c*=(1+np.clip(cu*22,-.2,.25))[:,None];c[mt==3]=[.02,.025,.03]
ro=np.float32([.86,.55,.48,.07,.88,.33])[mt]+.12*(n2-.5)+.1*gr*su;ro[re]=.35;ro=np.clip(ro,.05,.97);tint=(su&~re).astype(np.float32)*(1-gr*.5)
def tex(vals,ch,fill=0):
    im=np.zeros((S,S,ch),np.float32);im[M>0]=vals;m=(M>0).astype(np.uint8)
    for _ in range(10):
        k=np.ones((3,3),np.float32);w=cv2.filter2D(m.astype(np.float32),-1,k);b=cv2.filter2D(im*m[...,None],-1,k);b=b[...,None] if b.ndim==2 else b;g=(m==0)&(w>0);im[g]=b[g]/w[g][:,None];m[g]=1
    return im
import os;out='../project-smash/assets/avatar';os.makedirs(out,exist_ok=True)
sv=lambda nm,im,q,s=S:cv2.imwrite(f'{out}/{nm}.webp',(np.clip(cv2.resize(im,(s,s),interpolation=cv2.INTER_AREA),0,1)*255+.5).astype(np.uint8)[...,::-1],[cv2.IMWRITE_WEBP_QUALITY,q])
sv('skin',tex(c,3),88,1024);sv('normal',tex(N*.5+.5,3),90,1024);sv('mix',tex(np.stack([ao,ro,tint],1),3),88,1024)
n0=normals(v)
bl=[np.float32(v),np.int8(np.clip(np.c_[n0,np.zeros(len(v))]*127,-127,127)),np.uint16(np.clip(uv,0,1)*65535),np.uint8(o),np.uint8(np.round(w4*255)),np.uint32(f)]
names=['pos','nrm','uv','si','sw','idx'];raw=b'';off={}
for nm,a in zip(names,bl):b=a.tobytes();b+=b'\0'*(-len(b)%4);off[nm]=[len(raw),a.nbytes];raw+=b
h=json.dumps(dict(off=off,bones=[{k:b[k] for k in('n','p','h')} for b in B])).encode();h+=b' '*(-len(h)%4)
import struct;gzip.open(out+'/avatar.bin.gz','wb',9).write(struct.pack('<I',len(h))+h+raw)
print('ok',len(v),len(f))
