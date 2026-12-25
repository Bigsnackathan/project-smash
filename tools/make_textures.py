#!/usr/bin/env python3
"""Procedural, tileable PBR surfaces. Writes one tall strip per map (16 layers, 1024x1024 each):
   assets/albedo.webp  rgb = colour (sRGB)
   assets/surface.webp r,g = normal xy, b = roughness
   build/albedo.json   mean linear colour per layer (used by the light baker)"""
import numpy as np, cv2, json, os
S=1024
yy,xx=np.mgrid[0:S,0:S].astype(np.float32)/S
rng=np.random.default_rng(7)
fx=np.fft.fftfreq(S)*S; FR=np.sqrt(fx[None,:]**2+fx[:,None]**2); FR[0,0]=1
def norm(a): a=a-a.mean(); return (a/(a.std()+1e-9)).astype(np.float32)
def noise(lo,hi,p=1.0,ax=1,ay=1):
    """tileable band-limited noise, unit variance"""
    r=np.sqrt((fx[None,:]*ax)**2+(fx[:,None]*ay)**2); r[0,0]=1
    f=np.where((r>=lo)&(r<=hi),r**-p,0)
    return norm(np.fft.ifft2(np.fft.fft2(rng.standard_normal((S,S)))*f).real)
def sm(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def hexc(h): return np.array([int(h[i:i+2],16) for i in (0,2,4)],np.float32)/255
def blur(a,s): 
    k=int(s*6)|1; return cv2.GaussianBlur(cv2.copyMakeBorder(a.astype(np.float32),k,k,k,k,cv2.BORDER_WRAP),(k,k),s)[k:-k,k:-k]
def mix(a,b,t): return a+(b-a)*t[...,None]
def flat(c): return np.ones((S,S,3),np.float32)*c
def grid(n,m,g,soft):
    """distance-to-joint mask, 1 on the tile, 0 in the joint"""
    u=np.abs((xx*n)%1-.5); v=np.abs((yy*m)%1-.5)
    return sm(.5-g/1.0*n-0,.5-g*n-soft*n,u)*sm(.5-g*m,.5-g*m-soft*m,v)
def cellrand(n,m,seed):
    r=np.random.default_rng(seed).random((m,n)).astype(np.float32)
    return r[(yy*m).astype(int)%m,(xx*n).astype(int)%n]
def scratches(n,seed,w=1):
    im=np.zeros((S,S),np.float32); r=np.random.default_rng(seed)
    for _ in range(n):
        x,y=r.random(2)*S; a=r.random()*6.28; l=r.random()*180+20
        for ox in(-S,0,S):
            for oy in(-S,0,S): cv2.line(im,(int(x+ox),int(y+oy)),(int(x+ox+np.cos(a)*l),int(y+oy+np.sin(a)*l)),float(r.random()),w,cv2.LINE_AA)
    return im
L=[]
def add(name,col,h,rough,bump): L.append((name,np.clip(col,0,1),h.astype(np.float32),np.clip(np.broadcast_to(rough,(S,S)),.03,1).astype(np.float32),bump))
fine=noise(60,400,.6); mid=noise(6,60,1.2); big=noise(1,8,1.4)

# 0 yellow wallpaper, 1 m repeat: faint stripes + small arrow motif
st=.5+.5*np.cos(xx*2*np.pi*8); st=sm(.35,.65,st)
u=(xx*8)%1-.5; v=(yy*8+.5*(np.floor(xx*8)%2))%1-.5
arrow=np.exp(-((np.abs(u)*.9+v)/.045)**2)*sm(.34,.28,np.abs(u))+np.exp(-((np.abs(u)*.9+v+.17)/.035)**2)*sm(.24,.18,np.abs(u))
dot=np.exp(-((u**2+(v-.28)**2)/.0018))
c=mix(flat(hexc('cbb873')),flat(hexc('c0aa62')),st); c=mix(c,flat(hexc('a18a48')),np.clip(arrow+dot,0,1)*.62)
c*=(1+.014*fine+.014*mid+.02*big)[...,None]
add('wallpaper',c,.2*fine+1.2*blur(arrow+dot,1.2)+.5*blur(st,2)+.04*mid,.72-.12*np.clip(arrow,0,1)+.04*mid,.5)

# 1 damp beige carpet, 1.5 m: looped pile
loop=noise(90,220,.2); fib=noise(180,500,.1)
c=flat(hexc('a3915f'))*(1+.16*loop+.09*fib+.05*mid+.05*big)[...,None]
c=mix(c,flat(hexc('6f6038')),sm(.9,2.4,big+.5*mid)*.5)
add('carpet',c,1.6*blur(loop,1)+.8*fib,.95,1.1)

# 2 ceiling tile, 1 m = 2 x 1 tiles of 0.5 x 1.0
t=grid(2,1,.006,.004); holes=sm(1.1,1.9,noise(60,200,.3)); worm=sm(1.25,1.7,noise(25,90,.6))
c=mix(flat(hexc('d9d2ba')),flat(hexc('d8d0b4'))*.93,cellrand(2,1,3)); c=mix(c,c*.52,np.clip(holes*.6+worm*.55,0,1)*t)
c=mix(flat(hexc('e4dfcf')),c,t); c*=(1+.012*fine)[...,None]
add('ceiltile',c,-1.5*blur(holes*t,.8)-1.6*blur(worm*t,1.1)-3.2*t+.1*fine,.9,.9)

# 3 pool tile, 1 m = 10 x 10 glossy
t=grid(10,10,.0028,.0022); rnd=cellrand(10,10,11); tilt=(cellrand(10,10,5)-.5)*((xx*10)%1-.5)+(cellrand(10,10,6)-.5)*((yy*10)%1-.5)
c=mix(flat(hexc('a9b9b4')),flat(hexc('e9f1ee'))*(1-.07*rnd)[...,None],t); c*=(1+.01*mid)[...,None]
add('pooltile',c,3.0*t+1.1*tilt+.05*mid,np.where(t>.6,.1+.03*rnd,.6),1.1)

# 4 concrete floor, 4 m
sp=sm(2.2,3.2,noise(80,350,.3)); cr=np.exp(-(np.abs(noise(2,40,1.5))/.012)**2)*sm(.4,1.4,noise(1,5,1))
c=flat(hexc('85837c'))*(1+.035*big+.03*mid+.05*fine)[...,None]; c=mix(c,flat(hexc('4c4a45')),np.clip(sp*.5+cr*.65,0,1)); c=mix(c,c*.8,sm(1,2.6,noise(2,14,1.3))*.5)
add('concfloor',c,.35*fine-2.4*sp-2.5*blur(cr,1)+.4*mid,.55+.1*mid,.6)

# 5 board-formed concrete wall, 3 m, tie holes
bl=np.zeros((S,S),np.float32); 
for a,b in((1/6,1/6),(5/6,1/6),(1/6,.5),(5/6,.5),(1/6,5/6),(5/6,5/6),(.5,1/6),(.5,.5),(.5,5/6)): bl+=sm(.0085,.0065,np.hypot(xx-a,yy-b))
seam=1-grid(1,2,.0022,.002); pits=sm(2.0,2.9,noise(50,260,.4)); drip=noise(8,120,.9,ax=1,ay=14)
c=flat(hexc('97948b'))*(1+.05*big+.06*mid+.03*fine-.05*np.clip(drip,0,3))[...,None]; c=mix(c,flat(hexc('4a4843')),np.clip(bl*.8+seam*.6+pits*.45,0,1))
add('concwall',c,.25*fine-5*blur(bl,1.2)-3*seam-2.6*pits+.5*mid,.8,.7)

# 6 hotel carpet, 2 m: interlocking geometric medallions
def med(n,ox=0,oy=0):
    u=((xx+ox)*n)%1-.5; v=((yy+oy)*n)%1-.5; r=np.hypot(u,v); a=np.arctan2(v,u); return r,a
r1,a1=med(4); r2,a2=med(4,.125,.125)
pet=sm(.02,-.02,r1-.33*(.72+.28*np.cos(8*a1))); ring=np.exp(-((r1-.4)/.022)**2); core=sm(.11,.09,r1); pet2=sm(.02,-.02,r2-.17*(.6+.4*np.cos(4*a2)))
c=flat(hexc('5a1218')); c=mix(c,flat(hexc('8a2a22')),pet); c=mix(c,flat(hexc('c08a3e')),np.clip(ring,0,1)*.85); c=mix(c,flat(hexc('d2a45a')),core); c=mix(c,flat(hexc('1f2a3a')),pet2*.9); c=mix(c,flat(hexc('d2a45a')),np.exp(-((r2-.05)/.02)**2))
pile=noise(120,400,.1); c*=(1+.15*pile+.05*mid)[...,None]
add('hotelcarpet',c,1.4*blur(pile,.8)+.5*pet,.95,.9)

# 7 hotel damask wallpaper, 1 m
def dam(ox,oy):
    u=((xx*3+ox)%1-.5)*1.0; v=((yy*2+oy)%1-.5)*1.5
    r=np.hypot(u,v*.8); a=np.arctan2(v,np.abs(u)); f=.34*(.62+.24*np.cos(5*a-1.2)+.16*np.cos(11*a+.7)); m=sm(.012,-.012,r-f); inn=sm(.01,-.01,r-f*.55)
    return m-inn*.8+sm(.01,-.01,r-f*.28)
d=np.clip(dam(0,0)+dam(.5,.5),0,1)
c=mix(flat(hexc('6d2a2a')),flat(hexc('a5674a')),d); c*=(1+.02*fine+.04*mid)[...,None]
add('damask',c,1.4*blur(d,1)+.25*fine,.62-.22*d,.5)

# 8 dark wood panelling, 1 m = 2 raised panels
g=noise(4,300,.8,ax=1,ay=16); w=noise(2,30,1.2,ax=1,ay=5); 
u=np.abs((xx*2)%1-.5); v=np.abs(yy-.5); inset=np.maximum(u-.36,(v-.40)*2); pan=sm(.02,-.02,inset); lip=np.exp(-(inset/.022)**2)
c=flat(hexc('5b3420'))*(1+.16*g+.1*w)[...,None]; c=mix(c,c*.62,lip)
add('wood',c,3.6*blur(pan,3)-1.6*lip+.2*g,.36+.05*g,1.1)

# 9 checker vinyl, 1 m = 2 x 2
ch=((np.floor(xx*2)+np.floor(yy*2))%2); t=grid(2,2,.0012,.001); s=scratches(260,4)
marb=np.exp(-(np.abs(noise(3,60,1.4))/.12)**2)
c=mix(flat(hexc('d9cfb4')),flat(hexc('8d2f3c')),ch); c=mix(c,c*.86,marb*.8); c=mix(c,flat(hexc('3a332b')),(1-t)*.7); c*=(1+.03*big-.06*s)[...,None]
add('checker',c,1.2*t-.4*s+.08*mid,.16+.2*s+.03*mid,.35)

# 10 faded party stripes, 1 m
k=np.floor(xx*6).astype(int)%6; pal=np.stack([hexc(h) for h in('c96a5a','e2d3a8','4f9a95','e2d3a8','d6a548','e2d3a8')]); c=pal[k]; star=np.zeros((S,S),np.float32)
e=np.abs((xx*6)%1-.5)
c=c*(1+.02*fine+.05*mid+.04*big)[...,None]; c=mix(c,flat(hexc('cdbd92')),sm(.8,2.6,noise(3,40,1))*.45)
add('party',c,.3*fine+.6*sm(.5,.46,e)+.2*mid,.7,.45)

# 11 painted service brick, 1.2 m
rows=16;row=np.floor(yy*rows); u=(xx*5+.5*(row%2))%1; v=(yy*rows)%1; t=sm(0,.035,u)*sm(1,.965,u)*sm(0,.12,v)*sm(1,.88,v)
idx=((np.floor(xx*5+.5*(row%2))%5)+row*5).astype(int); br=np.random.default_rng(3).random(200).astype(np.float32)[idx]
chip=sm(1.2,1.9,noise(6,120,.9)+.5*big)
c=flat(hexc('7e8274'))*(1-.09*br+.05*mid+.03*fine)[...,None]; c=mix(c,flat(hexc('7a4231'))*(1-.2*br)[...,None],chip*t); c=mix(c,flat(hexc('55564c')),(1-t)*.7)
add('brick',c,4*blur(t,1.5)+.6*br+.4*fine-.8*chip,.55+.3*chip,1.0)

# 12 galvanised / rusting metal, 1 m
ru=sm(.5,1.8,noise(3,90,1)+.35*fine); brush=noise(30,450,.4,ax=1,ay=18)
c=flat(hexc('8c8f8e'))*(1+.05*brush+.05*mid)[...,None]; c=mix(c,mix(flat(hexc('6e3a1c')),flat(hexc('9a5a2a')),sm(-1,1,fine)),ru)
add('metal',c,.25*brush+1.1*ru*(1+.4*fine),.34+.5*ru,.5)

# 13 painted plaster, 2 m
c=flat(hexc('dcd8cc'))*(1+.01*fine+.006*mid+.01*big)[...,None]
add('plaster',c,.5*noise(20,120,.6)+.25*fine,.75,.35)

# 14 crate timber, 1 m = 6 boards
bd=np.floor(xx*6); t=sm(0,.02,(xx*6)%1)*sm(1,.98,(xx*6)%1); br=np.random.default_rng(9).random(6).astype(np.float32)[bd.astype(int)%6]; g=noise(5,350,.7,ax=1,ay=18)
kn=sm(2.6,3.4,noise(6,24,.8))
c=flat(hexc('a57e4d'))*(.84+.3*br+.11*g+.03*mid)[...,None]; c=mix(c,flat(hexc('3a2716')),np.clip((1-t)*.9+kn*.6,0,1))
add('crate',c,3*t+.5*g-.6*kn,.78,.8)

# 15 plain smooth (tinted by props)
add('plain',flat(np.float32(.9))*(1+.006*mid)[...,None],.05*mid,.35,.2)

assert len(L)==16
A=np.concatenate([(l[1]*255+.5).astype(np.uint8) for l in L]); sv=[]; means={}
for n,c,h,r,b in L:
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*.5*b*.6; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*.5*b*.6
    q=1/np.sqrt(1+gx**2+gy**2); sv.append((np.stack([-gx*q*.5+.5,gy*q*.5+.5,r],-1)*255+.5).astype(np.uint8))
    means[n]=[round(float(v),4) for v in (np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)).mean((0,1))]
os.makedirs('build',exist_ok=True)
json.dump(means,open('build/albedo.json','w'),indent=1)
def save(n,im,q): cv2.imwrite(n,im[...,::-1],[cv2.IMWRITE_WEBP_QUALITY,q])
# WebP is limited to 16383 px, so the strip is 4 x 4
def sheet(im): return np.concatenate([np.concatenate([im[(r*4+c)*S:(r*4+c+1)*S] for c in range(4)],1) for r in range(4)],0)
save('assets/albedo.webp',sheet(A),86); save('assets/surface.webp',sheet(np.concatenate(sv)),88)
cv2.imwrite('/tmp/sheet.jpg',cv2.resize(sheet(A),(1600,1600),interpolation=cv2.INTER_AREA)[...,::-1]); print(means)
