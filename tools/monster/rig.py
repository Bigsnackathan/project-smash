import numpy as np,cv2,json,gzip
from look import normals
d=np.load('/tmp/bake.npz');v,f,uv,M,O=[d[k] for k in('v','f','uv','M','O')];S=M.shape[0];rng=np.random.default_rng(11)
# ───── bones (rest pose has no rotations, so every bone is just an offset)
B=[];ix={}
def bone(n,parent,p,tip,r): ix[n]=len(B);B.append(dict(n=n,p=ix.get(parent,-1),h=[float(x) for x in p],t=[float(x) for x in tip],r=r))
A=np.array
bone('hips','',A([0,1.30,-.01]),A([0,1.42,-.02]),.11);bone('spine1','hips',A([0,1.44,-.03]),A([0,1.60,-.045]),.065);bone('spine2','spine1',A([0,1.62,-.05]),A([0,1.76,-.04]),.11);bone('chest','spine2',A([0,1.78,-.045]),A([0,2.04,-.03]),.135)
bone('neck','chest',A([0,2.09,-.01]),A([0,2.24,.0]),.05);bone('head','neck',A([0,2.29,.01]),A([0,2.46,.01]),.09);bone('jaw','head',A([0,2.325,.035]),A([0,2.12,.105]),.03)
for s,sg,L in(('L',1,1.05),('R',-1,1.0)):
    m=A([sg,1,1]);Sh=A([.2,2.035,-.03]);E=A([.415,2.035-.49*L,-.035]);W=A([.55,2.035-1.03*L,.02]);K=W+A([.022,-.105,.012])
    bone('clav'+s,'chest',A([.03,2.06,.02])*m,A([.17,2.06,-.02])*m,.03);bone('arm'+s,'clav'+s,Sh*m,E*m,.036);bone('fore'+s,'arm'+s,E*m,W*m,.026);bone('hand'+s,'fore'+s,W*m,K*m,.03)
    def fin(n,a,dr,cu,Ln):
        q=a.copy();par='hand'+s
        for i,l in enumerate((.44*Ln,.32*Ln,.34*Ln)):
            nn=dr+cu*i*.55;nn=nn/np.linalg.norm(nn);e=q+nn*l;bone(f'{n}{i}{s}',par,q*m,e*m,.0095);par=f'{n}{i}{s}';q=e
    for i in range(3): dz=(i-1)*.034;fin('f'+str(i),K+A([.004,-.008 if i==1 else 0,dz]),A([.16,-1,dz*4.2]),A([-.32,-.1,.06]),.30-.03*(i!=1))
    fin('th',W+A([-.004,-.045,.028]),A([-.12,-.72,.62]),A([-.1,-.4,-.1]),.20)
    bone('thigh'+s,'hips',A([.095,1.27,-.005])*m,A([.145,.72,.025])*m,.05);bone('shin'+s,'thigh'+s,A([.145,.72,.025])*m,A([.158,.13,-.045])*m,.03);bone('foot'+s,'shin'+s,A([.158,.13,-.045])*m,A([.168,.035,.10])*m,.03);bone('toe'+s,'foot'+s,A([.169,.030,.10])*m,A([.172,.02,.21])*m,.02)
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
    if nm.startswith(('f0','f1','f2','th')) and not nm.startswith('thigh'):W[:,i]*=(v[:,1]<1.02)&(np.abs(v[:,0])>.40)
    if nm.startswith(('arm','fore','hand')):W[:,i]*=(np.abs(v[:,0])>.15)
    if nm.startswith(('thigh','shin','foot','toe')):W[:,i]*=(np.abs(v[:,0])<.32)&(v[:,1]<1.42)
    if nm in('hips','spine1','spine2','chest'):W[:,i]*=(np.abs(v[:,0])<.3)
def seg(p,a,b,r):
    a,b=np.float32(a),np.float32(b);ba=b-a;h=np.clip(((p-a)@ba)/(ba@ba),0,1);return np.linalg.norm(p-a-h[:,None]*ba,axis=1)-r
q=np.c_[np.abs(v[:,0]),v[:,1:]];dj=np.minimum.reduce([seg(q,[.068,2.36,.012],[.050,2.215,.048],.013),seg(q,[.050,2.215,.048],[0,2.105,.112],.014),seg(q,[.0,2.29,.075],[0,2.15,.085],.030)]);dn=np.minimum.reduce([seg(q,[0,2.07,-.015],[0,2.27,.012],.044),seg(q,[.014,2.075,.066],[.048,2.28,.014],.011),seg(q,[0,2.075,.046],[0,2.2,.04],.016),seg(q,[.045,2.09,.02],[.045,2.27,-.02],.01)])
hd=(np.abs(v[:,0])<.13)&(v[:,1]>2.08)&((v[:,1]>2.30)|(dj<dn))
jw=ss(2.335,2.265,v[:,1])*ss(.005,.04,v[:,2]);W[hd]=0;W[hd,ix['head']]=(1-jw)[hd];W[hd,ix['jaw']]=jw[hd];W[~hd,ix['jaw']]=0
W/=W.sum(1,keepdims=True)
key=np.round(v*1e5).astype(np.int64);_,inv=np.unique(key,axis=0,return_inverse=True);inv=inv.ravel();nu=inv.max()+1
from scipy.sparse import coo_matrix,diags
e=np.concatenate([inv[f[:,[0,1]]],inv[f[:,[1,2]]],inv[f[:,[2,0]]]]);G=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(nu,nu)).tocsr();G=((G+G.T)>0).astype(np.float32);G=diags(1/np.maximum(np.asarray(G.sum(1)).ravel(),1))@G
Wu=np.zeros((nu,n),np.float32);Wu[inv]=W;hu=np.zeros(nu,bool);hu[inv]=hd
for _ in range(7): Wn=.45*Wu+.55*(G@Wu);Wu=Wn
W=Wu[inv];o=np.argsort(-W,1)[:,:4];w4=np.take_along_axis(W,o,1);w4/=w4.sum(1,keepdims=True)
# ───── paint
P,N,ao,th,cu=O[:,:3],O[:,3:6],O[:,6],O[:,7],O[:,8]
sheet=cv2.imread('../project-smash/assets/albedo.webp')[...,::-1].astype(np.float32)/255;wp=sheet[:1024,:1024]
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
x,y,z=P.T;ax=np.abs(x);n1=ns(P,6,1);n2=ns(P,22,5);n3=ns(P,70,9)
c=np.tile(np.float32([.60,.545,.425]),(len(P),1));c=mx(c,[.47,.43,.37],ss(.45,.7,n1));c*=(.9+.24*(n3-.5)+.2*(n2-.5))[:,None]
ve=1-np.abs(2*ns(P*[1.4,.6,1.4],17,21)-1)*7;c=mx(c,[.30,.29,.36],np.clip(ve,0,1)*.5*ss(.25,.55,n1+.1))
# wallpaper growing out of the skin
wm=ss(.50,.60,n1*.6+n2*.4+.12*ss(1.2,2.0,y)-.12*(y>2.2)-.25*ss(.3,.55,ax)*ss(1.2,.9,y))*(ao>.35);u=np.where(np.abs(N[:,2])>.45,x*1.6,z*1.6+.5);tx=wp[((-y*1.6)%1*1023).astype(int),((u%1)*1023).astype(int)];c=c*(1-wm[:,None]*.85)+tx*.86*wm[:,None]*.85
edge=np.clip(1-np.abs(wm-.5)*2.4,0,1);c=mx(c,[.34,.16,.12],edge*.65)
# joints and thin skin go raw, ends go necrotic
c=mx(c,[.42,.20,.16],np.clip((.55-th)*1.2,0,1)*.45);tip=np.maximum(ss(1.12,.72,y)*(ax>.36),ss(.34,.03,y));c=mx(c,[.075,.065,.06],tip*(.75+.25*n2))
ey=np.exp(-((ax-.034)**2/.024**2+(y-2.374)**2/.026**2))*(z>.03);c=mx(c,[.05,.02,.02],np.clip(ey*1.25,0,.96))
mo=np.exp(-((x/.05)**2+((y-2.21)/.105)**2)**1.6)*(z>.03);c=mx(c,[.20,.035,.03],np.clip(mo*1.1,0,.92));run=ss(.52,.62,ns(P*[1,.12,1],60,31))*(ax<.06)*(y<2.2)*(y>1.72)*(z>.03);c=mx(c,[.13,.03,.022],run*.8)
cv=np.exp(-(((x-.012)/.085)**2+((y-1.80)/.18)**2)**2)*(z>-.02)*ss(.75,.4,ao);c=mx(c,[.33,.06,.045],np.clip(cv*1.3,0,.9))
c*=(.42+.58*ss(.05,.75,ao))[:,None];c*=(1+np.clip(-cu*18,-.25,.2))[:,None]
ro=np.clip(.62+.2*(n2-.5)+.1*wm-.42*np.clip(mo+cv+ey*.6+run*.6,0,1)-.12*tip,.12,.95)
def tex(vals,ch,fill=0):
    im=np.zeros((S,S,ch),np.float32);im[M>0]=vals;m=(M>0).astype(np.uint8)
    for _ in range(10):
        k=np.ones((3,3),np.float32);w=cv2.filter2D(m.astype(np.float32),-1,k);b=cv2.filter2D(im*m[...,None],-1,k);b=b[...,None] if b.ndim==2 else b;g=(m==0)&(w>0);im[g]=b[g]/w[g][:,None];m[g]=1
    return im
import os;out='../project-smash/assets/monster';os.makedirs(out,exist_ok=True)
sv=lambda nm,im,q,s=S:cv2.imwrite(f'{out}/{nm}.webp',(np.clip(cv2.resize(im,(s,s),interpolation=cv2.INTER_AREA),0,1)*255+.5).astype(np.uint8)[...,::-1],[cv2.IMWRITE_WEBP_QUALITY,q])
sv('skin',tex(c,3),88);sv('normal',tex(N*.5+.5,3),90);sv('mix',tex(np.stack([ao,ro,1-th],1),3),86,1024)
# ───── extras: teeth, tubes, paper strips.  one bone each. kind 0 paper 1 tooth 2 glass 3 metal
X=dict(p=[],n=[],u=[],b=[],k=[],s=[],i=[])
def put(ps,nsx,us,bn,kd,sw,tri):
    o=len(X['p']);X['p']+=[list(map(float,q)) for q in ps];X['n']+=[list(map(float,q)) for q in nsx];X['u']+=[list(map(float,q)) for q in us];X['b']+=[ix[bn]]*len(ps);X['k']+=[kd]*len(ps);X['s']+=list(map(float,sw));X['i']+=[o+int(q) for q in tri]
def cone(a,t,r0,r1,bn,kd,m=7,seg=3):
    a,t=A(a),A(t);w=(t-a)/np.linalg.norm(t-a);q=np.cross(w,[0,1,0] if abs(w[1])<.9 else [1,0,0]);q/=np.linalg.norm(q);k=np.cross(w,q);ps,ns_,us,tr=[],[],[],[]
    for j in range(seg+1):
        h=j/seg;r=r0+(r1-r0)*h**(1.4 if kd==1 else 1)
        for i in range(m+1):g=i/m*2*np.pi;dd=q*np.cos(g)+k*np.sin(g);ps.append(a+(t-a)*h+dd*r);ns_.append(dd);us.append([i/m,h])
    for j in range(seg):
        for i in range(m):s=j*(m+1)+i;tr+=[s,s+1,s+m+2,s,s+m+2,s+m+1]
    put(ps,ns_,us,bn,kd,[0]*len(ps),tr)
for i in range(26):
    g=i/26*2*np.pi+.1;up=np.sin(g)>-.12;
    if abs(np.sin(g))<.12: continue
    r=A([.034*np.cos(g),2.222+.080*np.sin(g),(.104 if up else .108)-.35*abs(np.cos(g))**2*.09]);t=A([.010*np.cos(g)+rng.normal()*.003,2.222+(.080*np.sin(g))*(.62+.2*rng.random()),r[2]+.004+rng.normal()*.003]);cone(r,t,.0042,.0006,'head' if up else 'jaw',1)
def tube(a,t,bn,r=.0125,cap0=1,cap1=1):
    a,t=A(a),A(t);w=(t-a)/np.linalg.norm(t-a);cone(a,t,r,r,bn,2,12,4)
    if cap0:cone(a-w*.004,a+w*.03,r*1.12,r*1.12,bn,3,12,1)
    if cap1:cone(t-w*.03,t+w*.004,r*1.12,r*1.12,bn,3,12,1)
    else:
        for k in range(5):g=k*1.3;sd=np.cross(w,[.3,.9,.2]);sd/=np.linalg.norm(sd);sq=np.cross(w,sd);dd=sd*np.cos(g)+sq*np.sin(g);cone(t-w*.004+dd*r*.8,t+w*(.015+.02*rng.random())+dd*r*.9,.004,.0004,bn,2,4,1)
tube([.034,1.665,.050],[-.012,1.945,.048],'chest');tube([-.012,1.67,.035],[.040,1.925,.030],'chest',.011)
tube([-.085,1.93,-.10],[-.19,2.27,-.27],'chest',.0125,0,0);tube([.055,1.99,-.13],[.135,2.33,-.31],'chest',.0125,0,0);tube([.10,1.80,-.12],[.27,1.99,-.33],'chest',.0125,0,0);tube([-.135,1.36,-.03],[-.27,1.50,-.17],'hips',.011,0,0)
def strip(a,dr,wd,ln_,bn,nr):
    a,dr,nr=A(a,float),A(dr,float),A(nr,float);nr/=np.linalg.norm(nr);dr/=np.linalg.norm(dr);sd=np.cross(dr,nr);sd/=np.linalg.norm(sd);sg=9;ps,ns_,us,sw,tr=[],[],[],[],[];u0=rng.random();ph=rng.random()*6
    for j in range(sg+1):
        h=j/sg;w=wd*(1-.55*h)*(1+.35*(rng.random()-.5));o=nr*(.012+.03*np.sin(h*4+ph)*h)+sd*.03*np.sin(h*3+ph)*h
        for e in(-1,0,1):ps.append(a+dr*ln_*h+o+sd*w*.5*e*(1+.3*(rng.random()-.5)));ns_.append(nr+sd*e*.25);us.append([u0+(e*w*.5),-h*ln_]);sw.append(h)
    for j in range(sg):
        for e in(0,1):s=j*3+e;tr+=[s,s+1,s+4,s,s+4,s+3]
    put(ps,ns_,us,bn,0,sw,tr)
for i in range(9):g=i/9*2*np.pi+.2;strip([.115*np.sin(g),1.40-.02*np.cos(g),.078*np.cos(g)-.005],[.10*np.sin(g),-1,.10*np.cos(g)],.085+.05*rng.random(),.28+.34*rng.random(),'hips',[np.sin(g),.1,np.cos(g)])
for s,sg in(('L',1),('R',-1)):
    for t in(.12,.34,.6):p=A([.415,1.54,-.035])*(1-t)+A([.55,.99,.02])*t;strip(p*[sg,1,1]+A([0,0,-.02]),[sg*.05,-1,-.12],.06,.18+.2*rng.random(),'fore'+s,[sg*.3,0,-1])
    strip([sg*.21,2.05,-.075],[sg*.05,-1,-.1],.10,.42+.15*rng.random(),'clav'+s,[sg*.2,.1,-1]);strip([sg*.07,1.99,-.155],[sg*.05,-1,-.05],.12,.55+.2*rng.random(),'chest',[0,.1,-1]);strip([sg*.13,.70,.02],[sg*.05,-1,-.08],.06,.24,'shin'+s,[sg,0,-.3])
n0=normals(v)
bl=[np.float32(v),np.int8(np.clip(np.c_[n0,np.zeros(len(v))]*127,-127,127)),np.uint16(np.clip(uv,0,1)*65535),np.uint8(o),np.uint8(np.round(w4*255)),np.uint32(f)]
xb=[np.float32(X['p']),np.int8(np.clip(np.c_[A(X['n']),np.zeros(len(X['n']))]*127,-127,127)),np.float32(X['u']),np.uint8(X['b']),np.uint8(X['k']),np.float32(X['s']),np.uint32(X['i'])]
names=['pos','nrm','uv','si','sw','idx','xpos','xnrm','xuv','xbone','xkind','xsway','xidx'];raw=b'';off={}
for nm,a in zip(names,bl+xb):b=a.tobytes();b+=b'\0'*(-len(b)%4);off[nm]=[len(raw),a.nbytes];raw+=b
h=json.dumps(dict(off=off,bones=[{k:b[k] for k in('n','p','h')} for b in B])).encode();h+=b' '*(-len(h)%4)
import struct;gzip.open(out+'/monster.bin.gz','wb',9).write(struct.pack('<I',len(h))+h+raw)
print('extra verts',len(X['p']),'tris',len(X['i'])//3);cv2.imwrite('/tmp/skin.jpg',(cv2.resize(tex(c,3),(900,900))*255)[...,::-1])
