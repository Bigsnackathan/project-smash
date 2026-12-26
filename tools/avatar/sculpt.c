// The player body, sculpted as a signed distance field. +Z is its front, +X its left.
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

static F rb(V p,V c,V h,F r){V q=sb(p,c);F x=fabsf(q.x)-h.x+r,y=fabsf(q.y)-h.y+r,z=fabsf(q.z)-h.z+r;F X=fmaxf(x,0),Y=fmaxf(y,0),Z=fmaxf(z,0);return sqrtf(X*X+Y*Y+Z*Z)+fminf(fmaxf(x,fmaxf(y,z)),0)-r;}
static F cyl(V p,V a,V b,F r,F e){V ba=sb(b,a),pa=sb(p,a);F L=ln(ba);V d=ml(ba,1/L);F t=dt(pa,d);F q=ln(sb(pa,ml(d,t)))-r,y=fabsf(t-L*.5f)-L*.5f;F X=fmaxf(q+e,0),Y=fmaxf(y+e,0);return sqrtf(X*X+Y*Y)+fminf(fmaxf(q+e,y+e),0)-e;}
static F fing(V p,V a,V d,V c,F L,F r){F D=1e3;V q=a;F l[3]={.42f*L,.32f*L,.26f*L};for(int i=0;i<3;i++){V n=ad(d,ml(c,i*.45f));n=ml(n,1/ln(n));V e=ad(q,ml(n,l[i]));D=smin(D,rc(p,q,e,r*(1-.06f*i),r*(1-.06f*(i+1))),.004f);q=e;}return D;}
int part; // 0 suit 1 rubber 2 mask 3 glass 4 strap 5 metal
static void put(F*d,int*m,F e,int k){if(e<*d){*d=e;*m=k;}}
static F folds(V p,V a,V b,F amp,F fr){V ba=sb(b,a),pa=sb(p,a);F L=ln(ba),t=dt(pa,ba)/L;V r=sb(pa,ml(ba,t/L));F an=atan2f(r.x,r.z);F e=expf(-fminf(t,L-t)*fminf(t,L-t)/(L*L*.05f));F w=sinf(t*fr+an+2.6f*noise3(p.x*11,p.y*11,p.z*11));w=w>0?w:w*.45f;return amp*(.22f+.72f*e)*w*(.35f+1.1f*noise3(p.x*9+3,p.y*7,p.z*9));}
F bodym(V p,int*mt){F sx=p.x<0?-1:1,ax=fabsf(p.x);V q=v(ax,p.y,p.z);F d=1e3;int m=0;
 V S=v(.185f,1.435f,-.012f),E=v(.325f,1.185f,-.022f),W=v(.435f,.955f,.012f),H=v(.088f,.935f,.0f),K=v(.103f,.50f,.018f),A=v(.112f,.10f,-.022f);
 // boiler suit
 F t=el(q,v(0,.975f,-.004f),v(.158f,.135f,.118f));t=smin(t,el(q,v(0,1.12f,.0f),v(.148f,.17f,.110f)),.07f);t=smin(t,el(q,v(0,1.325f,-.004f),v(.168f,.19f,.122f)),.07f);t=smin(t,rc(q,v(.05f,1.455f,-.012f),S,.062f,.064f),.06f);t=smin(t,rc(q,v(0,1.44f,-.012f),v(0,1.56f,.004f),.074f,.064f),.05f);
 t-=.0065f*sinf(p.y*52+3*noise3(p.x*8,p.y*8,p.z*8)+ax*9)*ss(1.03f,1.10f,p.y)*ss(1.26f,1.15f,p.y);t-=.005f*(noise3(p.x*13,p.y*7,p.z*13)-.5f);
 F ar=rc(q,S,E,.061f,.050f);ar=smin(ar,rc(q,E,v(.398f,1.03f,.004f),.050f,.040f),.03f);ar-=folds(q,S,E,.0052f,64)*(ax>.12f);ar-=folds(q,E,W,.0052f,70)*ss(1.05f,1.09f,p.y);t=smin(t,ar,.045f);
 F lg=rc(q,H,K,.088f,.064f);lg=smin(lg,rc(q,K,v(.108f,.24f,-.004f),.064f,.058f),.035f);lg-=folds(q,H,K,.0058f,46);lg-=folds(q,K,A,.0066f,58);t=smin(t,lg,.05f);
 // zip, chest pockets, hood seam
 t+=.0035f*ss(.0045f,.0015f,ax)*(p.z>.03f)*ss(1.02f,1.05f,p.y)*ss(1.52f,1.5f,p.y);
 F hd=el(q,v(0,1.652f,-.002f),v(.113f,.128f,.126f));hd=smin(hd,rc(q,v(0,1.55f,-.01f),v(0,1.62f,-.01f),.086f,.10f),.05f);t=smin(t,hd,.035f);t=smin(t,rc(q,v(.0f,1.522f,-.08f),v(.085f,1.515f,.02f),.022f,.020f),.02f);t=smin(t,rc(q,v(.085f,1.515f,.02f),v(0,1.50f,.082f),.020f,.018f),.02f);put(&d,&m,t,0);
 // mask: visor frame, glass, twin filters
 F he=el(q,v(0,1.655f,.0f),v(.114f,.126f,.127f));F vy=fabsf(p.y-1.672f-.10f*ax*ax/.09f);F lat=(powf(powf(ax/.086f,3)+powf(vy/.052f,3),1.f/3)-1)*.055f;F fr=sqrtf(lat*lat+(he-.002f)*(he-.002f))-.0095f;if(p.z<.0f)fr+=.05f;
 F ms=el(q,v(0,1.585f,.088f),v(.058f,.046f,.052f));ms=smin(ms,fr,.016f);ms=smin(ms,cyl(p,v(0,1.582f,.12f),v(0,1.576f,.156f),.027f,.006f),.01f);for(int i=0;i<3;i++)ms=smin(ms,rb(p,v(0,1.567f+i*.010f,.157f),v(.017f,.0022f,.0045f),.002f),.002f);put(&d,&m,ms,2);
 F gl=fmaxf(he-.0015f,lat);if(p.z>.0f)put(&d,&m,gl,3);
 V f0=v(.046f,1.578f,.104f),f1=v(.082f,1.560f,.134f);F ft=cyl(q,f0,f1,.031f,.006f);V fa=sb(f1,f0);F fl=ln(fa),fu=dt(sb(q,f0),ml(fa,1/fl));ft+=.0028f*ss(.004f,.002f,fabsf(fu-.030f));put(&d,&m,ft,5);put(&d,&m,cyl(q,f1,ad(f1,v(.004f,-.002f,.0035f)),.024f,.002f),2);
 // pack, straps, belt, pouches
 F pk=rb(p,v(0,1.29f,-.168f),v(.128f,.172f,.062f),.03f);pk=smin(pk,rb(q,v(.0f,1.20f,-.238f),v(.085f,.065f,.022f),.014f),.008f);put(&d,&m,pk,4);put(&d,&m,cyl(p,v(-.115f,1.485f,-.165f),v(.115f,1.485f,-.165f),.036f,.012f),4);put(&d,&m,cyl(q,v(.045f,1.485f,-.165f),v(.052f,1.485f,-.165f),.0385f,.002f),5);
 F sh=fmaxf(fabsf(ax-.098f-.03f*ss(1.2f,1.45f,p.y))-.019f,fmaxf(1.12f-p.y,p.y-1.55f));F sp=fmaxf(t-.0065f,sh);put(&d,&m,sp,4);F bl=fmaxf(t-.0085f,fabsf(p.y-1.028f)-.021f);put(&d,&m,bl,4);put(&d,&m,rb(p,v(0,1.028f,.121f),v(.030f,.024f,.010f),.005f),5);put(&d,&m,rb(q,v(.150f,1.0f,.045f),v(.028f,.045f,.042f),.011f),4);put(&d,&m,rb(q,v(.156f,1.034f,.045f),v(.030f,.014f,.045f),.006f),4);
 // boots
 if(p.y<.40f){F b=rc(q,v(.107f,.27f,-.006f),A,.0635f,.055f);b=smin(b,rc(q,v(.112f,.082f,-.045f),v(.122f,.064f,.115f),.054f,.049f),.045f);b=smin(b,el(q,v(.123f,.060f,.135f),v(.050f,.048f,.062f)),.03f);b=fmaxf(b,-(p.y-.012f));F so=fmaxf(b-.007f,p.y-.030f);so=fmaxf(so,-p.y+.0f);so+=.004f*(sinf(p.z*190)>.3f)*(p.y<.012f);b-=.0035f*ss(.004f,.0f,fabsf(p.y-.255f)-.006f);put(&d,&m,fminf(b,so),1);F sl=fabsf(fmodf(p.y+.004f,.026f)-.013f)-.0045f;F la=fmaxf(fmaxf(b-.005f,sl),fmaxf(fmaxf(ax-.136f,.088f-ax),fmaxf(p.y-.24f,fmaxf(.10f-p.y,-p.z+.02f))));put(&d,&m,la,4);}
 // gloves
 if(ax>.33f&&p.y<1.12f){F g=rc(q,v(.396f,1.035f,-.0005f),W,.0465f,.037f);g=smin(g,ln(sb(q,v(.399f,1.03f,-.001f)))-.049f,.006f);V n=v(.43f,-.90f,.05f);n=ml(n,1/ln(n));V k=ad(W,ml(n,.078f));g=smin(g,rc(q,W,ad(W,ml(n,.028f)),.031f,.030f),.02f);for(int i=0;i<4;i++){F z=(1.5f-i)*.0205f;V kn=ad(k,v(0,-.004f+.004f*(i==1||i==2),z));g=smin(g,rc(q,ad(W,v(.006f,-.02f,z*.7f)),kn,.0165f,.0135f),.012f);g=smin(g,fing(q,kn,ad(n,v(0,0,z*2.2f)),v(-.42f,-.05f,0),(i==3?.066f:i==0?.080f:.087f),.0118f),.006f);}g=smin(g,fing(q,ad(W,v(-.006f,-.018f,.026f)),v(-.05f,-.72f,.66f),v(-.2f,-.35f,-.1f),.088f,.0135f),.012f);put(&d,&m,g,1);}
 if(mt)*mt=m;return d;}
F body(V p){return bodym(p,0);}
static F detail(V p,F d){int m;bodym(p,&m);F w=0;if(m==0||m==4){w=.0006f*sinf(p.x*2600)*sinf(p.y*2600)*0+.0011f*(fbm(p,60,3)-.45f)+.0016f*(fbm(v(p.x,p.y*.5f,p.z),22,2)-.4f);}else if(m==1)w=.0007f*(fbm(p,130,2)-.4f);else if(m==2)w=.0003f*(noise3(p.x*700,p.y*700,p.z*700)-.5f);return d-w;}
void mats(F*P,int*O,long n){for(long i=0;i<n;i++)bodym(v(P[i*3],P[i*3+1],P[i*3+2]),O+i);}
F field(F x,F y,F z,int fine){V p=v(x,y,z);F d=body(p);return fine?detail(p,d):d;}
typedef struct{F*o;int nx,ny,nz,t;F x0,y0,z0,h;}J;static void*gj(void*a){J*j=a;for(int y=j->t;y<j->ny;y+=2)for(int z=0;z<j->nz;z++)for(int x=0;x<j->nx;x++)j->o[(y*j->nz+z)*(long)j->nx+x]=field(j->x0+x*j->h,j->y0+y*j->h,j->z0+z*j->h,0);return 0;}
void grid(F*o,int nx,int ny,int nz,F x0,F y0,F z0,F h){pthread_t t[2];J j[2];for(int i=0;i<2;i++){j[i]=(J){o,nx,ny,nz,i,x0,y0,z0,h};pthread_create(t+i,0,gj,j+i);}for(int i=0;i<2;i++)pthread_join(t[i],0);}
static V grad(V p,int f,F e){F a=field(p.x+e,p.y-e,p.z-e,f),b=field(p.x-e,p.y-e,p.z+e,f),c=field(p.x-e,p.y+e,p.z-e,f),d=field(p.x+e,p.y+e,p.z+e,f);V n=v(a-b-c+d,-a-b+c+d,-a+b-c+d);return ml(n,1/(ln(n)+1e-12f));}
// per texel: project to surface, fine normal, ambient occlusion, curvature, thickness
typedef struct{F*P;F*O;long n;int t;}B;static void*bj(void*a){B*b=a;for(long i=b->t;i<b->n;i+=2){F*q=b->P+i*3,*o=b->O+i*9;V p=v(q[0],q[1],q[2]);for(int k=0;k<4;k++){V n=grad(p,1,.0012f);p=sb(p,ml(n,field(p.x,p.y,p.z,1)*.8f));}V n=grad(p,1,.0009f),g=grad(p,0,.006f);F ao=0,tw=0;for(int s=0;s<28;s++){F u=(s+.5f)/28,ph=s*2.39996f,r=sqrtf(u),h=sqrtf(1-u);V t=fabsf(g.y)>.9f?v(1,0,0):v(0,1,0),b1=v(g.y*t.z-g.z*t.y,g.z*t.x-g.x*t.z,g.x*t.y-g.y*t.x);b1=ml(b1,1/ln(b1));V b2=v(g.y*b1.z-g.z*b1.y,g.z*b1.x-g.x*b1.z,g.x*b1.y-g.y*b1.x);V d=ad(ad(ml(b1,cosf(ph)*r),ml(b2,sinf(ph)*r)),ml(g,h));F t0=.006f,oc=1;for(int k=0;k<9&&t0<.2f;k++){F ds=field(p.x+d.x*t0,p.y+d.y*t0,p.z+d.z*t0,0);if(ds<.0006f){oc=t0/.2f*.5f;break;}t0+=fmaxf(ds,.004f);}ao+=oc;tw+=1;}
 F th=0;for(int k=1;k<6;k++)th+=cl(-field(p.x-g.x*.009f*k,p.y-g.y*.009f*k,p.z-g.z*.009f*k,0)/(.009f*k),0,1);F cu=(field(p.x+g.x*.01f,p.y+g.y*.01f,p.z+g.z*.01f,0)+field(p.x-g.x*.01f,p.y-g.y*.01f,p.z-g.z*.01f,0));
 o[0]=p.x;o[1]=p.y;o[2]=p.z;o[3]=n.x;o[4]=n.y;o[5]=n.z;o[6]=ao/tw;o[7]=th/5;o[8]=cu;}return 0;}
void bake(F*P,F*O,long n){pthread_t t[2];B b[2];for(int i=0;i<2;i++){b[i]=(B){P,O,n,i};pthread_create(t+i,0,bj,b+i);}for(int i=0;i<2;i++)pthread_join(t[i],0);}
void normals(F*P,F*O,long n){for(long i=0;i<n;i++){V g=grad(v(P[i*3],P[i*3+1],P[i*3+2]),0,.003f);O[i*3]=g.x;O[i*3+1]=g.y;O[i*3+2]=g.z;}}
