// The Ballast, sculpted as a signed distance field. +Z is its front, +X its left.
#include <math.h>
#include <stdlib.h>
#include <pthread.h>
typedef float F; typedef struct{F x,y,z;}V;
static inline V v(F x,F y,F z){V a={x,y,z};return a;} static inline V sb(V a,V b){return v(a.x-b.x,a.y-b.y,a.z-b.z);} static inline V ad(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);} static inline V ml(V a,F s){return v(a.x*s,a.y*s,a.z*s);} static inline F dt(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} static inline F ln(V a){return sqrtf(dt(a,a));}
static inline F cl(F x,F a,F b){return x<a?a:x>b?b:x;} static inline F mixf(F a,F b,F t){return a+(b-a)*t;} static inline F ss(F a,F b,F x){F t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);}
static inline F smin(F a,F b,F k){F h=fmaxf(k-fabsf(a-b),0)/k;return fminf(a,b)-h*h*k*.25f;} static inline F smax(F a,F b,F k){return -smin(-a,-b,k);}
static F rc(V p,V a,V b,F r0,F r1){V ba=sb(b,a),pa=sb(p,a);F h=cl(dt(pa,ba)/dt(ba,ba),0,1);return ln(sb(pa,ml(ba,h)))-mixf(r0,r1,h);}
static F el(V p,V c,V r){V q=sb(p,c);F k0=ln(v(q.x/r.x,q.y/r.y,q.z/r.z)),k1=ln(v(q.x/(r.x*r.x),q.y/(r.y*r.y),q.z/(r.z*r.z)));return k1<1e-6f?-fminf(r.x,fminf(r.y,r.z)):k0*(k0-1)/k1;}
static F hsh(int x,int y,int z){unsigned h=x*374761393u+y*668265263u+z*2147483647u;h=(h^(h>>13))*1274126177u;return((h^(h>>16))&0xffffff)/(F)0xffffff;}
F noise3(F x,F y,F z){int i=floorf(x),j=floorf(y),k=floorf(z);x-=i;y-=j;z-=k;F u=x*x*(3-2*x),w=y*y*(3-2*y),t=z*z*(3-2*z);
#define H(a,b,c) hsh(i+a,j+b,k+c)
 return mixf(mixf(mixf(H(0,0,0),H(1,0,0),u),mixf(H(0,1,0),H(1,1,0),u),w),mixf(mixf(H(0,0,1),H(1,0,1),u),mixf(H(0,1,1),H(1,1,1),u),w),t);}
static F fbm(V p,F f,int o){F s=0,a=.5f;for(;o--;f*=2.03f,a*=.5f)s+=a*noise3(p.x*f+7.3f,p.y*f-2.1f,p.z*f+3.7f);return s;}
static F ribs(V p,F ax,F r,F k0){F d=1e3;for(int i=0;i<9;i++){F y0=2.045f-.047f*i,w=1-powf((i-3.2f)/7.5f,2)*.9f;if(fabsf(p.y-y0+.05f)>.13f)continue;V prev;for(int j=0;j<=7;j++){F a=(165-j*21.5f)*.0174533f,t=j/7.f;V q=v(sinf(a)*.158f*w,y0-.085f*t*t-.012f*sinf(t*3.1f)+.01f*sinf(i*2.3f),-.03f-cosf(a)*-.128f*w*1.0f);q.z=-.03f+cosf(a)*.128f*w;if(j)d=fminf(d,rc(v(ax,p.y,p.z),prev,q,r,r*.92f));prev=q;}}return d;}
static F finger(V p,V a,V dir,V curl,F L,F r){F d=1e3;V q=a;F l[3]={.44f*L,.32f*L,.34f*L};for(int i=0;i<3;i++){V n=ad(dir,ml(curl,i*.55f));n=ml(n,1/ln(n));V e=ad(q,ml(n,l[i]));F r0=r*(1-.17f*i),r1=i==2?.0022f:r*(1-.17f*(i+1));d=smin(d,rc(p,q,e,r0*.82f,r1*.82f),.006f);d=smin(d,ln(sb(p,q))-r0*1.12f,.008f);q=e;}return d;}
// base form; mask receives region ids for painting
F body(V p){F sx=p.x<0?-1:1,ax=fabsf(p.x);V q=v(ax,p.y,p.z);F d=1e3;
 // torso
 if(p.y>1.1f&&p.y<2.6f&&ax<.5f){d=el(q,v(0,1.30f,-.005f),v(.128f,.095f,.08f));d=smin(d,rc(q,v(.035f,1.32f,.055f),v(.135f,1.405f,-.005f),.02f,.017f),.03f);d=smin(d,rc(q,v(.03f,1.36f,-.075f),v(.12f,1.40f,-.03f),.02f,.016f),.03f);
  d=smin(d,rc(q,v(.02f,1.30f,-.01f),v(.015f,1.66f,-.05f),.066f,.058f),.07f);
  F rb=el(q,v(0,1.865f,-.03f),v(.15f,.245f,.118f));d=smin(d,rb,.06f);d=smin(d,ribs(p,ax,.0085f,0)+.0045f,.030f);
  d=smin(d,rc(q,v(0,2.05f,.085f),v(0,1.93f,.098f),.016f,.012f),.02f);
  d=smin(d,el(q,v(.082f,1.985f,.062f),v(.075f,.045f,.028f)),.03f);
  {V s=q;F a=.25f;V e=v(s.x-.105f,s.y-1.965f,s.z+.128f);V g=v(e.x*cosf(a)+e.y*sinf(a),-e.x*sinf(a)+e.y*cosf(a),e.z+e.x*.35f);d=smin(d,el(g,v(0,0,0),v(.048f,.088f,.016f)),.022f);d=smin(d,rc(q,v(.05f,2.03f,-.135f),v(.17f,2.055f,-.085f),.010f,.012f),.018f);}
  for(int i=0;i<17;i++){F y=1.33f+i*.0545f,t=i/16.f;F z=-.072f-.085f*sinf(cl((y-1.45f)/.75f,0,1)*3.0f)+.035f*ss(2.05f,2.25f,y);d=smin(d,el(q,v(0,y,z),v(.013f,.019f,.021f)),.030f);}
  d=smin(d,rc(q,v(.015f,2.075f,.066f),v(.19f,2.085f,.0f),.0105f,.012f),.016f);d=smin(d,rc(q,v(.175f,2.07f,-.025f),v(.03f,2.2f,-.015f),.026f,.032f),.05f);
  d=smax(d,-el(q,v(0,1.555f,.105f),v(.115f,.115f,.072f)),.06f);
  // neck
  d=smin(d,rc(q,v(0,2.07f,-.015f),v(0,2.29f,.015f),.048f,.040f),.035f);d=smin(d,rc(q,v(.014f,2.075f,.066f),v(.05f,2.31f,.012f),.0095f,.012f),.014f);d=smin(d,rc(q,v(.045f,2.09f,.02f),v(.045f,2.29f,-.02f),.008f,.010f),.014f);
  {F tr=rc(q,v(0,2.075f,.046f),v(0,2.20f,.040f),.0155f,.0145f)-.0018f*sinf(p.y*330);d=smin(d,tr,.012f);}
  // cavity in the chest, ribs left bare across it
  F cv=el(p,v(.012f,1.80f,.098f),v(.066f,.155f,.085f));cv+=.012f*(fbm(p,38,2)-.4f);d=smax(d,-cv,.014f);d=fminf(d,smax(ribs(p,ax,.0078f,0),el(p,v(.012f,1.80f,.09f),v(.085f,.175f,.09f)),.01f));
 }
 // head
 if(p.y>2.1f&&ax<.3f){F h=el(q,v(0,2.428f,-.02f),v(.077f,.108f,.122f));h=smin(h,rc(q,v(0,2.40f,.05f),v(0,2.32f,.075f),.056f,.045f),.05f);h=smin(h,rc(q,v(.034f,2.342f,.098f),v(.076f,2.362f,.03f),.0105f,.011f),.018f);h=smin(h,rc(q,v(.008f,2.408f,.107f),v(.062f,2.405f,.076f),.0135f,.012f),.022f);h=smin(h,rc(q,v(0,2.40f,.112f),v(0,2.345f,.124f),.007f,.010f),.018f);
  h=smin(h,rc(q,v(.068f,2.36f,.012f),v(.050f,2.215f,.048f),.014f,.012f),.022f);h=smin(h,rc(q,v(.050f,2.215f,.048f),v(.0f,2.105f,.112f),.0125f,.0150f),.02f);h=smin(h,el(q,v(0,2.225f,.060f),v(.047f,.095f,.043f)),.03f);
  h=smax(h,-el(q,v(.034f,2.374f,.115f),v(.0245f,.0235f,.055f)),.014f);h=smax(h,-el(q,v(.0065f,2.336f,.134f),v(.0045f,.011f,.012f)),.004f);h=smax(h,-el(q,v(.088f,2.42f,.055f),v(.02f,.045f,.04f)),.025f);h=smax(h,-el(q,v(.072f,2.30f,.075f),v(.022f,.045f,.03f)),.02f);
  F mo=el(q,v(0,2.218f,.122f),v(.0385f,.090f,.070f));h=smax(h,-mo,.009f);
  for(int i=0;i<5;i++){F y0=2.292f-.006f*i,x=(.023f+.0040f*i)*(i%2?1:-1);h=smin(h,rc(p,v(x,y0,.100f-.007f*i),v(x*.80f+.003f,2.150f+.008f*i,.098f-.006f*i),.0021f,.0016f),.007f);}
  d=smin(d,h,.028f);}
 // arms (its left arm hangs lower)
 if(ax>.12f){F L=sx>0?1.05f:1.0f;V S=v(.2f,2.035f,-.03f),E=v(.415f,2.035f-.49f*L,-.035f),W=v(.55f,2.035f-1.03f*L,.02f);F a=ln(sb(q,S))-.045f;a=smin(a,rc(q,S,E,.034f,.023f),.03f);a=smin(a,rc(q,v(.262f,1.90f,.0f),v(.365f,1.66f,-.016f),.020f,.008f),.04f);a=smin(a,rc(q,v(.27f,1.92f,-.055f),v(.385f,1.62f,-.046f),.015f,.006f),.035f);
  a=smin(a,ln(sb(q,ad(E,v(.004f,.004f,-.012f))))-.029f,.018f);a=smin(a,rc(q,E,W,.026f,.0155f),.022f);a=smin(a,rc(q,ad(E,v(.010f,-.03f,.016f)),ad(W,v(-.036f,.22f,.0f)),.018f,.006f),.034f);a=smin(a,rc(q,ad(E,v(.012f,-.02f,-.02f)),ad(W,v(.012f,.02f,-.016f)),.0095f,.0105f),.012f);
  V K=ad(W,v(.022f,-.105f,.012f));a=smin(a,rc(q,W,K,.0185f,.021f),.02f);for(int i=0;i<3;i++){F dz=(i-1)*.034f;V kn=ad(K,v(.004f,(i==1?-.008f:0),dz));a=smin(a,rc(q,ad(W,v(.004f,-.012f,dz*.3f)),kn,.0085f,.0095f),.012f);a=smin(a,finger(q,kn,v(.16f,-1,dz*4.2f),v(-.32f,-.1f,.06f),.30f-.03f*(i!=1),.0105f),.009f);}
  a=smin(a,finger(q,ad(W,v(-.004f,-.045f,.028f)),v(-.12f,-.72f,.62f),v(-.1f,-.4f,-.1f),.20f,.0105f),.012f);d=smin(d,a,.032f);}
 // legs
 if(p.y<1.42f){V H=v(.095f,1.27f,-.005f),K=v(.145f,.72f,.025f),A=v(.158f,.13f,-.045f);F l=rc(q,H,K,.052f,.029f);l=smin(l,rc(q,v(.105f,1.16f,.025f),v(.143f,.78f,.036f),.028f,.010f),.045f);l=smin(l,rc(q,v(.10f,1.17f,-.035f),v(.139f,.76f,.004f),.028f,.007f),.045f);l=smin(l,ln(sb(q,v(.146f,.715f,.043f)))-.030f,.022f);l=smin(l,rc(q,K,A,.028f,.0165f),.022f);l=smin(l,rc(q,v(.147f,.66f,-.005f),v(.156f,.36f,-.036f),.022f,.007f),.036f);l=smin(l,rc(q,v(.146f,.68f,.045f),v(.156f,.2f,-.018f),.010f,.009f),.014f);l=smin(l,rc(q,v(.156f,.40f,-.05f),v(.158f,.06f,-.09f),.0085f,.0095f),.012f);
  l=smin(l,ln(sb(q,v(.158f,.046f,-.085f)))-.030f,.022f);l=smin(l,ln(sb(q,v(.180f,.115f,-.045f)))-.0145f,.012f);l=smin(l,rc(q,v(.158f,.095f,-.03f),v(.168f,.033f,.10f),.026f,.0195f),.03f);l=smin(l,rc(q,v(.158f,.036f,-.08f),v(.172f,.026f,.09f),.02f,.022f),.03f);
  for(int i=0;i<4;i++){F dx=(i-1.5f)*.0215f;V a=v(.169f+dx*.9f,.030f,.095f-.006f*i),b=v(.172f+dx*1.55f,.024f,.165f-.012f*i),c=v(.172f+dx*1.8f,.010f,.215f-.017f*i);l=smin(l,rc(q,a,b,.0125f,.0105f),.008f);l=smin(l,rc(q,b,c,.011f,.003f),.006f);}
  l=fmaxf(l,-p.y);d=smin(d,l,.04f);}
 return d;}
static F detail(V p,F d){F w=0;F st=fbm(v(p.x*1.1f,p.y*.55f,p.z*1.1f),46,3);w+=.0042f*(st-.45f);F r=1-fabsf(2*fbm(v(p.x,p.y*1.9f,p.z),58,2)-.75f)*1.6f;w-=.0022f*powf(cl(r,0,1),5);F ve=1-fabsf(2*fbm(v(p.x*1.4f,p.y*.6f,p.z*1.4f),17,3)-.875f)*5;w+=.0017f*ss(.45f,1,ve);w+=.0007f*(noise3(p.x*420,p.y*420,p.z*420)-.5f);return d-w;}
F field(F x,F y,F z,int fine){V p=v(x,y,z);F d=body(p);d-=.004f*(fbm(p,11,2)-.38f);return fine?detail(p,d):d;}
typedef struct{F*o;int nx,ny,nz,t;F x0,y0,z0,h;}J;static void*gj(void*a){J*j=a;for(int y=j->t;y<j->ny;y+=2)for(int z=0;z<j->nz;z++)for(int x=0;x<j->nx;x++)j->o[(y*j->nz+z)*(long)j->nx+x]=field(j->x0+x*j->h,j->y0+y*j->h,j->z0+z*j->h,0);return 0;}
void grid(F*o,int nx,int ny,int nz,F x0,F y0,F z0,F h){pthread_t t[2];J j[2];for(int i=0;i<2;i++){j[i]=(J){o,nx,ny,nz,i,x0,y0,z0,h};pthread_create(t+i,0,gj,j+i);}for(int i=0;i<2;i++)pthread_join(t[i],0);}
static V grad(V p,int f,F e){F a=field(p.x+e,p.y-e,p.z-e,f),b=field(p.x-e,p.y-e,p.z+e,f),c=field(p.x-e,p.y+e,p.z-e,f),d=field(p.x+e,p.y+e,p.z+e,f);V n=v(a-b-c+d,-a-b+c+d,-a+b-c+d);return ml(n,1/(ln(n)+1e-12f));}
// per texel: project to surface, fine normal, ambient occlusion, curvature, thickness
typedef struct{F*P;F*O;long n;int t;}B;static void*bj(void*a){B*b=a;for(long i=b->t;i<b->n;i+=2){F*q=b->P+i*3,*o=b->O+i*9;V p=v(q[0],q[1],q[2]);for(int k=0;k<4;k++){V n=grad(p,1,.0012f);p=sb(p,ml(n,field(p.x,p.y,p.z,1)*.8f));}V n=grad(p,1,.0009f),g=grad(p,0,.006f);F ao=0,tw=0;for(int s=0;s<28;s++){F u=(s+.5f)/28,ph=s*2.39996f,r=sqrtf(u),h=sqrtf(1-u);V t=fabsf(g.y)>.9f?v(1,0,0):v(0,1,0),b1=v(g.y*t.z-g.z*t.y,g.z*t.x-g.x*t.z,g.x*t.y-g.y*t.x);b1=ml(b1,1/ln(b1));V b2=v(g.y*b1.z-g.z*b1.y,g.z*b1.x-g.x*b1.z,g.x*b1.y-g.y*b1.x);V d=ad(ad(ml(b1,cosf(ph)*r),ml(b2,sinf(ph)*r)),ml(g,h));F t0=.006f,oc=1;for(int k=0;k<9&&t0<.2f;k++){F ds=field(p.x+d.x*t0,p.y+d.y*t0,p.z+d.z*t0,0);if(ds<.0006f){oc=t0/.2f*.5f;break;}t0+=fmaxf(ds,.004f);}ao+=oc;tw+=1;}
 F th=0;for(int k=1;k<6;k++)th+=cl(-field(p.x-g.x*.009f*k,p.y-g.y*.009f*k,p.z-g.z*.009f*k,0)/(.009f*k),0,1);F cu=(field(p.x+g.x*.01f,p.y+g.y*.01f,p.z+g.z*.01f,0)+field(p.x-g.x*.01f,p.y-g.y*.01f,p.z-g.z*.01f,0));
 o[0]=p.x;o[1]=p.y;o[2]=p.z;o[3]=n.x;o[4]=n.y;o[5]=n.z;o[6]=ao/tw;o[7]=th/5;o[8]=cu;}return 0;}
void bake(F*P,F*O,long n){pthread_t t[2];B b[2];for(int i=0;i<2;i++){b[i]=(B){P,O,n,i};pthread_create(t+i,0,bj,b+i);}for(int i=0;i<2;i++)pthread_join(t[i],0);}
void normals(F*P,F*O,long n){for(long i=0;i<n;i++){V g=grad(v(P[i*3],P[i*3+1],P[i*3+2]),0,.003f);O[i*3]=g.x;O[i*3+1]=g.y;O[i*3+2]=g.z;}}
