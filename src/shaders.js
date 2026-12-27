// All surface shading. Light comes from baked maps; reflections march the level grid in the shader.
export const common = /* glsl */`
precision highp float; precision highp sampler2DArray;
uniform vec2 uWO; uniform float uFar,uFogK; uniform vec3 uHue; uniform sampler2D uAmb, uAmbG, uGrid, uLampTex, uNoise;
uniform float uTime, uMain, uExposure, uDirect, uClay, uFlashOn, uLmRange, uFlRange;
uniform sampler2D uRip; uniform vec4 uRipO,uGloom; uniform float uUnder;
uniform vec3 uSig, uFlashPos, uFlashDir, uCam, uHit, uHitC;
uniform vec3 uAlb[16];
const vec3 G1=vec3(1.05,.98,.78), G2=vec3(1.75,.72,.2), G3=vec3(1.5,.07,.04);
vec3 dec(vec3 v,float r){ return pow(max(v,vec3(0.)),vec3(2.2))*r; }
vec3 grp(vec3 g){ return G1*(g.x*uSig.x)+G2*(g.y*uSig.y)+G3*(g.z*uSig.z); }
float gloom(vec2 p){ vec2 d=p-uGloom.xy; return 1.-uGloom.w*exp(-dot(d,d)/(uGloom.z*uGloom.z)); }
vec4 rip(vec2 p,out vec2 g){ vec2 u=(p-uRipO.xy)/uRipO.z; float e=uRipO.w; g=vec2(0.); if(any(lessThan(u,vec2(e*2.)))||any(greaterThan(u,vec2(1.-e*2.)))) return vec4(0.); float a=texture(uRip,u+vec2(e,0.)).r,b=texture(uRip,u-vec2(e,0.)).r,c=texture(uRip,u+vec2(0.,e)).r,d=texture(uRip,u-vec2(0.,e)).r; vec4 h=texture(uRip,u); g=vec2(a-b,c-d)/(2.*e*uRipO.z); return vec4(h.rg,(a+b+c+d-4.*h.r),1.); }
vec3 ambient(vec2 xz){ vec2 u=(xz-uWO)/120.; return gloom(xz)*dec(texture(uAmb,u).rgb,uLmRange)*uMain+gloom(xz)*grp(dec(texture(uAmbG,u).rgb,uFlRange)); }
float lum(vec3 c){ return dot(c,vec3(.3,.6,.1)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec3 aces(vec3 c){
  c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;
  vec3 a=c*(c+.0245786)-.000090537, b=c*(.983729*c+.432951)+.238081; c=a/b;
  return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
vec3 srgb(vec3 c){ return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
vec4 finish(vec3 c,float a){ c*=uHue; if(uDirect<.5) return vec4(min(c,vec3(60.)),a); return vec4(srgb(aces(c*uExposure*1.5))+(ign(gl_FragCoord.xy)-.5)/255.,a); }
vec3 flashAt(vec3 p,out vec3 l){ vec3 d=p-uFlashPos; float r2=dot(d,d); l=d/sqrt(r2+1e-5); float c=dot(l,uFlashDir);
  float an=acos(clamp(c,-1.,1.)); float s=exp(-an*an*38.)*.75+exp(-an*an*9.)*.2*smoothstep(1.,.45,an); s*=.97+.03*cos(an*70.); l=-l; return vec3(1.,.95,.84)*(uFlashOn*s*17./(r2+2.2)); }
uniform vec4 uTP[3]; uniform vec3 uTD[3]; uniform int uTN;
vec3 torches(vec3 p,vec3 n){ vec3 s=vec3(0.); for(int i=0;i<3;i++){ if(i>=uTN) break; vec3 d=p-uTP[i].xyz; float r2=dot(d,d), r=sqrt(r2+1e-5); vec3 l=d/r; float an=acos(clamp(dot(l,uTD[i]),-1.,1.)); float k=(exp(-an*an*38.)*.75+exp(-an*an*9.)*.2*smoothstep(1.,.45,an))*smoothstep(uTP[i].w+1.1,uTP[i].w+.3,r); float nl=dot(n,n)>.1?max(-dot(n,l),0.):.12; vec3 h=uTP[i].xyz+uTD[i]*uTP[i].w-p; float w2=uTP[i].w*uTP[i].w; s+=vec3(1.,.95,.84)*(k*nl*53./(r2+2.2)+.75*w2/(w2+2.2)/(dot(h,h)+1.4)*step(.1,uTP[i].w)); } return s; }
vec3 bounce(vec3 p,vec3 n){ vec3 d=uHit-p; float r2=dot(d,d); vec3 b=uHitC*(uFlashOn*(.55+.45*dot(n,d)/sqrt(r2+1e-4))/(r2+1.4)); return uTN>0?b+torches(p,n):b; }
vec3 haze(vec3 col,vec3 p){
  if(uUnder>.5){ vec3 v=p-uCam; float L=length(v); v/=L; vec3 q=uCam+v*min(L*.5,3.); vec3 a=ambient(q.xz)*(.55+.45*clamp(v.y+.4,0.,1.)); vec3 lf; vec3 f=flashAt(uCam+v*min(L*.6,2.),lf); return col*exp(-vec3(.42,.075,.06)*L)+(a*vec3(.018,.115,.125)+f*vec3(.004,.02,.02))*(1.-exp(-L*.30)); }
  vec3 d=p-uCam; float L=min(length(d),60.); d=normalize(d); float st=L/float(HAZE), t=st*(HAZE>3?ign(gl_FragCoord.xy):.5), T=1.; vec3 acc=vec3(0.);
  for(int i=0;i<HAZE;i++){ vec3 q=uCam+d*t; float den=texture(uAmb,(q.xz-uWO)/120.).a*.1*uFogK; float a=exp(-den*st); vec3 l; vec3 e=ambient(q.xz)*(.75+.2*q.y);
    #if HAZE>3
      e+=flashAt(q,l)*.1+bounce(q,vec3(0.));
    #endif
    acc+=T*(1.-a)*e*.24; T*=a; t+=st; }
  return col*T+acc; }
float caustic(vec2 p){ float t=uTime*.55; vec2 i=p; float c=1.; for(int n=0;n<3;n++){ float k=t*(1.-3.5/float(n+1)); i=p+vec2(cos(k-i.x)+sin(k+i.y),sin(k-i.y)+cos(k+i.x)); c+=1./length(vec2(p.x/(sin(i.x+k)/.005),p.y/(cos(i.y+k)/.005))); } c=1.17-pow(c/3.,1.4); return min(pow(abs(c),8.),3.); }
vec3 lampAt(vec2 xz,float sharp){ vec4 a=texture(uLampTex,(xz-uWO)/120.); vec3 s=a.rgb*uMain+max(a.a,0.)*uSig.x*G1+max(-a.a,0.)*uSig.y*G2;
  vec4 b=texelFetch(uLampTex,ivec2((xz-uWO)*2.),0); vec3 h=b.rgb*uMain+max(b.a,0.)*uSig.x*G1+max(-b.a,0.)*uSig.y*G2; return mix(s,h,sharp)*gloom(xz); }
// march a ray through the level; returns the radiance it sees
vec3 march(vec3 o,vec3 d,int steps,float sharp){
  vec2 g=(o.xz-uWO)*2., s=sign(d.xz), id=.5/max(abs(d.xz),1e-5); ivec2 c=ivec2(floor(g));
  vec2 tm=(s*(vec2(c)-g+.5)+.5)*id; float t=0.; vec3 hit=o;
  #ifdef COLS
    float tc=1e4; vec3 cn; for(int k=0;k<12;k++){ vec2 q=vec2(72.25+float(k%4)*6.+(k%4>1?2.:0.),10.25+float(k/4)*6.5)-o.xz; float dd=dot(d.xz,d.xz), b=dot(q,d.xz)/dd, h=.1156-dot(q,q)+b*b*dd; if(h>0.&&b>0.){ float x=b-sqrt(h/dd); if(x>.02&&x<tc){ tc=x; cn=vec3(-(q-d.xz*x)/.34,0.); } } }
  #endif
  for(int i=0;i<steps;i++){
    vec4 q=texelFetch(uGrid,c,0); float te=min(tm.x,tm.y); float y=o.y+d.y*te;
    #ifdef COLS
      if(tc<te){ vec3 p=o+d*tc; return uAlb[3]*ambient(p.xz)*(.24+.08*cn.x); }
    #endif
    if(y>q.g&&d.y>0.){ vec3 p=o+d*((q.g-o.y)/d.y); int m=int(q.b)%16; return lampAt(p.xz,sharp)+uAlb[m]*ambient(p.xz)*.26; }
    if(y<q.r&&d.y<0.){ vec3 p=o+d*((q.r-o.y)/d.y); int m=int(q.b)/256; return uAlb[m]*ambient(p.xz)*.3; }
    vec2 p0=o.xz+d.xz*(te-.12); int mw=(int(q.b)/16)%16; bvec2 b=lessThan(tm.xy,tm.yx); if(tm.x==tm.y) b=bvec2(true,false);
    tm+=vec2(b)*id; c+=ivec2(vec2(b)*s); vec4 n=texelFetch(uGrid,c,0);
    if(n.a>.5||y<n.r||y>n.g) return uAlb[mw]*ambient(p0)*(.27+.03*clamp(y,0.,2.));
    t=te; hit=o+d*t; }
  if(d.y>.03){ vec4 q=texelFetch(uGrid,c,0); float tc=(q.g-o.y)/d.y; vec3 p=o+d*tc; vec4 e=texelFetch(uGrid,ivec2(clamp((p.xz-uWO)*2.,0.,239.)),0); if(tc<45.&&e.a<.5&&abs(e.g-q.g)<.1) return lampAt(p.xz,sharp)+uAlb[int(e.b)%16]*ambient(p.xz)*.26; }
  return ambient(hit.xz)*.14; }
`;
export const surfV = /* glsl */`
#ifdef PROP
in vec4 aMT; in vec3 aL, aG, aD; centroid out vec3 vL, vG, vD; flat out vec3 vTint;
#else
in vec2 aLm, aHM; centroid out vec2 vLm; out float vH;
#endif
in vec2 aUv; out vec2 vUv; out vec3 vP, vN; flat out int vM;
void main(){
  #ifdef PROP
    vL=aL; vG=aG; vD=aD; vTint=aMT.yzw; vM=int(aMT.x+.5);
  #else
    vLm=aLm; vH=aHM.x; vM=int(aHM.y+.5);
  #endif
  vUv=aUv; vP=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
export const surfF = common + /* glsl */`
uniform sampler2DArray uTex, uSurf; uniform sampler2D uLight, uFlick, uDirTex; uniform float uLmV;
#ifdef PROP
centroid in vec3 vL, vG, vD; flat in vec3 vTint;
#else
centroid in vec2 vLm; in float vH;
#endif
in vec2 vUv; in vec3 vP, vN; flat in int vM; out vec4 oC;
const float SC[16]=float[16](1.,1.5,1.,1.,4.,3.,2.,1.,1.,1.,1.,1.2,1.,2.,1.,1.);
void main(){
  int m=vM; vec2 uv=vUv; vec3 Ng=normalize(vN); float tintK=0.; vec3 tint=vec3(1.); float bev=0.;
  #ifndef PROP
    if(m==0&&vH<.11&&vH>-.5){ m=13; tint=vec3(.86,.8,.62); bev=smoothstep(.095,.11,vH)-smoothstep(.012,0.,vH)*.5; }
    else if(m==10&&vH<.14&&vH>-.5){ m=13; tint=vec3(.5,.18,.17); bev=smoothstep(.12,.14,vH); }
    else if(m==7&&vH<1.02&&vH>-.5){ if(vH>.95){ uv=uv.yx*vec2(1.,.2)+.07; bev=(vH-.985)*22.; m=8; tint=vec3(1.5,1.4,1.2); uv.y=.04+.05*fract(vUv.x); } else if(vH<.13){ m=8; uv=vec2(vUv.x*.3,.03+vH*.12); bev=smoothstep(.1,.13,vH); } else { m=8; uv.y=(vH-.13)/.82; } }
  #else
    tint=vTint;
  #endif
  uv/=SC[m];
  if(m==8&&abs(Ng.y)<.5) uv.y=clamp(uv.y,.002,.998);
  vec3 tex=texture(uTex,vec3(uv,float(m))).rgb; vec3 alb=pow(tex,vec3(2.2))*tint; vec3 sf=texture(uSurf,vec3(uv,float(m))).rgb; float rough=sf.b;
  vec4 nz=texture(uNoise,vP.xz*.031+vP.y*.021), nf=texture(uNoise,vP.xz*.19+vP.y*.13); bool floorish=Ng.y>.7;
  vec2 b=(sf.rg*2.-1.)*1.15; float wet=0.;
  #ifndef PROP
    // age: damp carpet, tide marks near ceilings, scuffed skirting, puddles
    if(m==1){ float s=smoothstep(.56,.72,nz.x*.75+nf.y*.25); alb*=1.-.42*s; rough-=.3*s; alb*=.93+.14*nf.x; }
    else if(m==0){ float s=smoothstep(.6,.74,nz.y*.72+nf.x*.28); float e=smoothstep(.0,.05,abs(s-.35)); alb*=mix(vec3(1.),vec3(.7,.58,.4),s*.75); alb*=mix(.86,1.,e); alb*=mix(.8,1.,smoothstep(.1,.5,vH)); }
    else if(m==2){ float s=smoothstep(.64,.76,nz.z*.7+nf.y*.3); alb*=mix(vec3(1.),vec3(.62,.44,.24),s*(.55+.45*step(.12,s)*step(s,.8))); }
    else if(m==5||m==11||m==13){ alb*=.93+.13*nz.x; if(vH>-.5) alb*=mix(.72,1.,smoothstep(0.,.7,vH+nf.x*.4)); }
    if(m==5&&vH>-.5&&vP.x>62.&&vP.x<120.&&vP.z>53.&&vP.z<100.){ float s=smoothstep(.0,.01,vH-.95)*smoothstep(.0,.01,1.2-vH)*smoothstep(.2,.45,nf.y); alb=mix(alb,vec3(.55,.36,.03),s*.85); float k=smoothstep(.0,.01,vH-1.26)*smoothstep(.0,.01,1.3-vH); alb=mix(alb,vec3(.04),k*.7); }
    if(m==4){ float p=smoothstep(.53,.6,nz.x*.8+nf.x*.2); wet=p; alb*=mix(1.,.42,smoothstep(.44,.56,nz.x*.8+nf.x*.2)); rough=mix(rough,.02,p); b*=(1.-.98*p)*.6;
      if(vP.x>62.&&vP.x<120.&&vP.z>53.&&vP.z<100.){ vec2 q=vec2(mod(vP.x-66.5,3.),vP.z); float ln=smoothstep(.06,.05,abs(q.x-1.5))*step(abs(mod(vP.z-59.,12.)-6.),2.6); alb=mix(alb,vec3(.5,.47,.38),ln*.6*smoothstep(.25,.5,nf.y)); } }
  #endif
  #ifdef GEN
    if(m==1){ float s=smoothstep(.56,.72,nz.x*.75+nf.y*.25); alb*=1.-.42*s; rough-=.3*s; alb*=.93+.14*nf.x; }
    else if(m==0){ float s=smoothstep(.6,.74,nz.y*.72+nf.x*.28); alb*=mix(vec3(1.),vec3(.7,.58,.4),s*.75); }
    else if(m==2){ float s=smoothstep(.64,.76,nz.z*.7+nf.y*.3); alb*=mix(vec3(1.),vec3(.62,.44,.24),s*.7); }
    else if(m==13||m==15) alb*=.93+.13*nz.x;
  #endif
  b.y+=bev*.5;
  vec3 up=abs(Ng.y)>.7?vec3(0.,0.,1.):vec3(0.,1.,0.);
  vec3 T=abs(Ng.y)>.7?vec3(1.,0.,0.):normalize(cross(up,Ng));
  #ifndef PROP
    if(abs(Ng.y)<.7) T=abs(Ng.x)>.5?vec3(0.,0.,1.):vec3(1.,0.,0.);
  #endif
  vec3 N=normalize(Ng+T*b.x+up*b.y);
  #ifdef PROP
    vec3 E=dec(vL,uLmRange)*uMain+grp(dec(vG,uFlRange)); vec3 D=vD*2.-1.;
  #else
    vec2 lu=vec2(vLm.x,vLm.y*uLmV); vec3 E=dec(texture(uLight,lu).rgb,uLmRange)*uMain+grp(dec(texture(uFlick,lu).rgb,uFlRange)); vec3 D=texture(uDirTex,lu).rgb*2.-1.;
  #endif
  E*=gloom(vP.xz); float dl=length(D); D/=dl+1e-4; dl=min(dl,1.);
  float hl=(dot(N,D)*.5+.5)/max(dot(Ng,D)*.5+.5,.12); E*=mix(1.,clamp(hl*hl,0.,2.2),dl);
  vec3 Vv=normalize(uCam-vP); float nv=max(dot(N,Vv),.02); bool pool=vP.x>64.&&vP.x<120.&&vP.z>0.&&vP.z<48.9;
  if(uClay>.5){ alb=vec3(.62); }
  float under=0.;
  if(pool&&vP.y<-.11){ under=-.11-vP.y; float c=caustic(mod(vP.xz*1.7+vP.y*.6,6.2832)-250.); E*=.72+.5*c*exp(-under*.35); vec2 rg; vec4 rh=rip(vP.xz,rg); E*=clamp(1.-rh.b*16.*exp(-under*.25),.55,2.4); }
  else if(pool){ float f=exp(-max(vP.y,0.)*.3)*(floorish?0.:1.); vec2 cp=vec2(vP.x+vP.z,vP.y*1.5+(Ng.y<-.5?vP.z-vP.x:0.)); f=Ng.y<-.5?.55:f; if(f>.01){ float c=caustic(mod(cp*1.05,6.2832)-250.); E*=1.+(c-.25)*.38*f; } }
  vec3 fl; vec3 F3=flashAt(vP,fl); float fnl=max(dot(N,fl),0.);
  vec3 col=alb*(E+F3*fnl*3.1416+bounce(vP,N))*.31831;
  // highlights from the dominant baked direction and the torch
  float a2=max(rough*rough,.02); a2*=a2; vec3 H=normalize(Vv+D); float nh=max(dot(N,H),0.), dg=a2/(3.1416*pow(nh*nh*(a2-1.)+1.,2.)); float f0=m==12?.45:.04; float fr=f0+(1.-f0)*pow(1.-nv,5.);
  col+=E*dl*min(dg,8.)*fr*.25*max(dot(N,D),0.)*(m==12?tint*vec3(1.):vec3(1.));
  vec3 H2=normalize(Vv+fl); float nh2=max(dot(N,H2),0.); col+=F3*fnl*min(a2/(3.1416*pow(nh2*nh2*(a2-1.)+1.,2.)),30.)*fr*.25;
  #ifdef REFLECT
    float gl=m==4?wet:(1.-smoothstep(.1,.62,rough)); if(gl>.02&&under<=0.){ vec3 R=reflect(-Vv,normalize(mix(Ng,N,m==4?.12:.45))); R.y=max(R.y,.02); float k=(.045+.955*pow(1.-max(dot(Ng,Vv),0.),5.))*gl; k=min(k*1.15,.85); col=mix(col,march(vP+vec3(0.,.004,0.),R,REFL,wet>.5?.8:.15),k); }
  #else
    #ifdef PROP
    col+=ambient(vP.xz)*.2*fr*(1.-rough)*(m==12?tint*2.2:vec3(1.3));
    #endif
  #endif
  if(under>0.&&uUnder<.5){ float vy=max(Vv.y,.12); float path=under/vy; vec3 k=vec3(.34,.075,.055)*(under>1.5?.8:1.); col=col*exp(-k*min(path,14.))+ambient(vP.xz)*vec3(.012,.075,.085)*(1.-exp(-path*.32)); }
  col=max(haze(col,vP),vec3(0.));
  #ifdef GEN
    col*=1.-smoothstep(uFar*.62,uFar*.96,length(vP.xz-uCam.xz));
  #endif
  oC=finish(col,1.); }`;

export const lampV = `in vec3 aCol; in vec4 aUS; in float aGr; out vec3 vC,vP; out vec4 vU; flat out float vG; void main(){ vC=aCol; vU=aUS; vG=aGr; vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
export const lampF = common + /* glsl */`
in vec3 vC,vP; in vec4 vU; flat in float vG; out vec4 oC;
void main(){ float s=vG<.5?uMain:vG<1.5?uSig.x:vG<2.5?uSig.y:uSig.z; vec3 c=vC*s; s*=gloom(vP.xz); vec3 e=ambient(vP.xz);
  if(vU.z>0.){ vec2 p=vU.xy, h=vU.zw*.5, d=h-abs(p-h); float ed=min(d.x,d.y); vec2 q=h.x>h.y?p:p.yx; float w=min(h.x,h.y)*2.; float nT=max(1.,floor(w/.24)); float tb=abs(fract(q.y/w*nT)-.5); 
    float tube=.5+1.05*exp(-tb*tb*26.); tube*=mix(.72,1.,smoothstep(0.,.14,min(q.x,max(h.x,h.y)*2.-q.x))); float far=smoothstep(3.,14.,length(uCam-vP)); vec2 pr=abs(fract(p*42.)-.5); float prism=mix(.8+.5*(pr.x+pr.y),1.05,far);
    c*=tube*prism; c+=vec3(.5,.49,.44)*e*.3; float fr=smoothstep(.028,.024,ed); c=mix(c,vec3(.62,.6,.54)*(e*.3+vC*s*.02),fr*(1.-far*.3)); }
  c=haze(c,vP); if(vP.x<0.||vP.z<0.||vP.x>120.||vP.z>120.) c*=1.-smoothstep(uFar*.62,uFar*.96,length(vP.xz-uCam.xz)); oC=finish(c,1.); }`;

export const waterV = `uniform float uTime; out vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
export const waterF = common + /* glsl */`
in vec3 vP; out vec4 oC;
void main(){ vec3 V=uCam-vP; float dist=length(V); V/=dist; float t=uTime;
  vec2 n=(texture(uNoise,vP.xz*.12+vec2(t*.009,t*.006)).rg-.5)*1.1+(texture(uNoise,vP.xz*.34-vec2(t*.016,-t*.011)).gb-.5)*.6+(texture(uNoise,vP.xz*.9+vec2(-t*.03,t*.024)).br-.5)*.22;
  float cp=vP.z<33.?1.:.55; vec2 rg; vec4 rh=rip(vP.xz,rg); vec3 wv=vec3(.020*cos(dot(vP.xz,vec2(.9,.5))+1.1*t),.013*cos(dot(vP.xz,vec2(-.6,1.1))+1.5*t),.008*cos(dot(vP.xz,vec2(1.7,-1.3))+2.1*t)); vec2 sw=wv.x*vec2(.9,.5)+wv.y*vec2(-.6,1.1)+wv.z*vec2(1.7,-1.3);
  vec3 N=normalize(vec3(n.x*.16*cp-rg.x*1.7-sw.x*1.6,1.,n.y*.16*cp-rg.y*1.7-sw.y*1.6));
  if(uUnder>.5){ float ca=abs(dot(N,V)), tir=smoothstep(.72,.60,ca); vec3 up=ambient(vP.xz); vec3 lm=lampAt(vP.xz-V.xz/max(-V.y,.15)*2.5,.0); vec3 c=mix(lm*.35+up*vec3(.05,.13,.14),up*vec3(.015,.085,.095)*(1.+dot(rg,vec2(3.)))+caustic(mod(vP.xz*1.7,6.2832)-250.)*up*.03,tir); c=haze(c,vP); float al=mix(.45,.96,tir); if(uDirect>.5) oC=vec4(srgb(aces(c*uExposure*1.5))*al,al); else oC=vec4(c*al,al); return; }
  vec3 R=reflect(-V,N); R.y=max(abs(R.y),.02);
  float f=.02+.98*pow(1.-max(dot(N,V),0.),5.); vec3 r=march(vP+vec3(0.,.003,0.),normalize(R),REFL,.9);
  vec3 fl; vec3 F3=flashAt(vP,fl); vec3 H=normalize(V+fl); r+=F3*pow(max(dot(N,H),0.),400.)*6.;
  float fo=smoothstep(.035,.12,abs(rh.g)*2.+abs(rh.b)*.8)*smoothstep(.35,.7,texture(uNoise,vP.xz*2.3+t*.05).r); // the further you look through it, the greener and thicker it gets
  float d0=max(0.,vP.y-texelFetch(uGrid,ivec2(clamp((vP.xz-uWO)*2.,0.,239.)),0).r); vec2 fp=vP.xz-V.xz/max(V.y,.35)*d0*.7; vec4 gd=texelFetch(uGrid,ivec2(clamp((fp-uWO)*2.,0.,239.)),0); float dep=gd.a>.5?d0:max(0.,vP.y-gd.r), path=dep/max(V.y*.6+.4,.4), th=1.-exp(-path*.19);
  vec3 am=ambient(vP.xz), base=am*(vec3(.006,.02,.022)+fo*.24+mix(vec3(.02,.075,.075),vec3(.008,.045,.055),clamp(dep*.4,0.,1.))*th); float a=clamp(f+.04+fo*.5+th*.62,0.,1.); vec3 c=haze(r*f+base,vP);
  if(uDirect>.5){ vec3 q=srgb(aces(c/a*uExposure*1.5))*a; oC=vec4(q,a); } else oC=vec4(min(c,vec3(40.)),a); }`;

export const dynV = `uniform float uEmit; out vec3 vN,vP; void main(){ vec4 p=vec4(position,1.);
  #ifdef USE_INSTANCING
  p=instanceMatrix*p; vN=mat3(modelMatrix)*mat3(instanceMatrix)*normal;
  #else
  vN=mat3(modelMatrix)*normal;
  #endif
  p=modelMatrix*p; vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`;
export const dynF = common + `uniform vec3 uCol; uniform float uEmit; in vec3 vN,vP; out vec4 oC; void main(){ vec3 N=normalize(vN),V=normalize(uCam-vP); vec3 e=ambient(vP.xz); float r=pow(1.-max(dot(N,V),0.),3.); oC=finish(uCol*e*(.24+.12*N.y)+e*r*.06+uCol*uEmit,1.); }`;

export const fsV = `out vec2 u; void main(){ u=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
export const downF = `precision highp float; uniform sampler2D uT; uniform vec2 uPx; in vec2 u; out vec4 o; void main(){ vec3 c=texture(uT,u).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(i%2*2-1,i/2*2-1); c+=texture(uT,u+d*uPx).rgb*2.+texture(uT,u+d*uPx*.5).rgb; } o=vec4(c/16.,1.); }`;
export const upF = `precision highp float; uniform sampler2D uT,uB; uniform vec2 uPx; uniform float uK; in vec2 u; out vec4 o; void main(){ vec3 c=texture(uT,u).rgb*4.; c+=(texture(uT,u+vec2(uPx.x,0.)).rgb+texture(uT,u-vec2(uPx.x,0.)).rgb+texture(uT,u+vec2(0.,uPx.y)).rgb+texture(uT,u-vec2(0.,uPx.y)).rgb)*2.; c+=texture(uT,u+uPx).rgb+texture(uT,u-uPx).rgb+texture(uT,u+vec2(uPx.x,-uPx.y)).rgb+texture(uT,u-vec2(uPx.x,-uPx.y)).rgb; o=vec4(mix(texture(uB,u).rgb,c/16.,uK),1.); }`;
export const finalF = common + `uniform sampler2D uT,uB; uniform float uFx; in vec2 u; out vec4 o; uniform float uFear,uFade,uLens; void main(){ vec2 u2=u+uUnder*vec2(sin(u.y*17.+uTime*1.9),cos(u.x*14.+uTime*1.6))*.0028; float ld=0.;
  if(uLens>.01&&uUnder<.5){ // water running down the lens after you come up
    for(int i=0;i<2;i++){ float s=i==0?9.:17.; vec2 g=vec2(u.x*1.7,u.y)*s; float col=floor(g.x), h=fract(sin(col*91.7+float(i)*7.)*4373.5); g.y+=uTime*(.35+h*1.4)*(1.+.6*sin(uTime*2.+h*20.)); vec2 id=floor(g), q=fract(g)-.5; float r=fract(sin(dot(id,vec2(12.98,78.23)))*43758.5); q.x+=(r-.5)*.5; q.y*=.62; float m=smoothstep(.22,.03,length(q))*step(1.-uLens*.55,r); u2+=q*m*.09; ld+=m; } } vec2 d=u2-.5; float r=dot(d,d); vec2 k=d*r*(.012+.05*uFear)*uFx; vec3 c=vec3(texture(uT,u2+k).r,texture(uT,u2).g,texture(uT,u2-k).b); vec3 b=texture(uB,u2).rgb; c=mix(c,b,.075+ld*.10); c*=(1.-r*.75*uFx)*(1.-smoothstep(.12,.55,r)*uFear*.85)*(1.-uFade); c=srgb(aces(c*uExposure*1.5)); c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),uFear*.35); float g=ign(gl_FragCoord.xy+fract(uTime*7.13)*311.)-.5; c+=g*(.022*uFx*(1.-.6*lum(c))+1./255.); o=vec4(c,1.); }`;
