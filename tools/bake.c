// Lightmap baker: area-light direct light with soft shadows + 5 bounces, traced through the level grid and props.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
#include <pthread.h>
typedef float F; typedef struct{F x,y,z;}V;
#define PI 3.14159265f
enum{NTH=2};
static int N,LM,D,NC,NL,NP,NV,CH,ROWS; static F alb[16][3];
static uint8_t*solid,*mf,*mw,*mc,*lamp; static F*fl,*ce; static int*tbl;
typedef struct{F d,pl,u0,len,y0,y1,px,py,w,h,m,_;}Chart; typedef struct{F t,x,y,z,hx,hz,c[3],g;}Light;
typedef struct{F t,x,y,z,hx,hy,hz,yaw,c[3];}Prim; static Chart*ch; static Light*li; static Prim*pr; static F*pcs; static F*pv;
static int*pstart,*plist; static F *E,*G,*Pv,*Nx,*Dr; // E,G totals; Pv prev bounce (6), Nx next (6), Dr dir
static int *sid; static int *lstart,*llist; enum{LG=30};
static V sub(V a,V b){return(V){a.x-b.x,a.y-b.y,a.z-b.z};} static F dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
typedef struct{uint32_t s;}Rn; static inline F rnd(Rn*r){r->s^=r->s<<13;r->s^=r->s>>17;r->s^=r->s<<5;return (r->s>>8)*(1.f/16777216.f);}
static Rn seedr(uint32_t a){a=(a^61)^(a>>16);a*=9;a^=a>>4;a*=0x27d4eb2d;a^=a>>15;Rn r={a|1};for(int i=0;i<3;i++)rnd(&r);return r;}
static inline int slab(F o,F id,F h,F*a,F*b){F t0=(-h-o)*id,t1=(h-o)*id;if(t0>t1){F q=t0;t0=t1;t1=q;}if(t0>*a)*a=t0;if(t1<*b)*b=t1;return*a<=*b;}
static F hitPrim(int k,V o,V d,F tm){Prim*p=pr+k;V q={o.x-p->x,o.y-p->y,o.z-p->z};int t=(int)p->t;
  if(t==0){if(p->yaw!=0){F c=pcs[k*2],s=pcs[k*2+1];V a={q.x*c-q.z*s,q.y,q.x*s+q.z*c},b={d.x*c-d.z*s,d.y,d.x*s+d.z*c};q=a;d=b;}
    F a=-1e9,b=1e9;if(!slab(q.x,1/(d.x+(d.x==0)*1e-9f),p->hx,&a,&b)||!slab(q.y,1/(d.y+(d.y==0)*1e-9f),p->hy,&a,&b)||!slab(q.z,1/(d.z+(d.z==0)*1e-9f),p->hz,&a,&b))return-1;return a>1e-4f&&a<tm?a:-1;}
  if(t<4){F ox,oy,oh,dx,dy,dh;if(t==1){ox=q.x;oy=q.z;oh=q.y;dx=d.x;dy=d.z;dh=d.y;}else if(t==2){ox=q.y;oy=q.z;oh=q.x;dx=d.y;dy=d.z;dh=d.x;}else{ox=q.x;oy=q.y;oh=q.z;dx=d.x;dy=d.y;dh=d.z;}
    F A=dx*dx+dy*dy,B=ox*dx+oy*dy,C=ox*ox+oy*oy-p->hx*p->hx,a=-1e9,b=1e9;if(A>1e-9f){F q2=B*B-A*C;if(q2<0)return-1;q2=sqrtf(q2);a=(-B-q2)/A;b=(-B+q2)/A;}else if(C>0)return-1;
    if(!slab(oh,1/(dh+(dh==0)*1e-9f),p->hy,&a,&b))return-1;return a>1e-4f&&a<tm?a:-1;}
  q.y*=p->hx/p->hy;d.y*=p->hx/p->hy;F A=dot(d,d),B=dot(q,d),C=dot(q,q)-p->hx*p->hx,q2=B*B-A*C;if(q2<0)return-1;F a=(-B-sqrtf(q2))/A;return a>1e-4f&&a<tm?a:-1;}
typedef struct{int kind,cell,dir,slot,prim;F t;V p;}Hit;
static int trace(V o,V d,F tm,Hit*h){ // returns 1 on hit; h==NULL => shadow ray
  F gx=o.x*2,gz=o.z*2;int x=(int)floorf(gx),z=(int)floorf(gz);if(x<0||z<0||x>=N||z>=N)return 1;
  int sx=d.x>0?1:-1,sz=d.z>0?1:-1;F ix=fabsf(d.x)>1e-7f?.5f/fabsf(d.x):1e9f,iz=fabsf(d.z)>1e-7f?.5f/fabsf(d.z):1e9f;
  F tx=(d.x>0?x+1-gx:gx-x)*ix,tz=(d.z>0?z+1-gz:gz-z)*iz,t=0;F best=1e9;int bp=-1;
  for(int it=0;it<700;it++){int i=z*N+x;for(int k=pstart[i];k<pstart[i+1];k++){F q=hitPrim(plist[k],o,d,best<tm?best:tm);if(q>0){if(!h)return 1;best=q;bp=plist[k];}}
    F te=tx<tz?tx:tz;F yl=o.y+d.y*(te<tm?te:tm);F tc=1e9;int kd=-1;if(yl<fl[i]&&d.y<0){tc=(fl[i]-o.y)/d.y;kd=0;}else if(yl>ce[i]&&d.y>0){tc=(ce[i]-o.y)/d.y;kd=1;}
    if(best<=te&&best<tc&&best<tm){h->kind=3;h->prim=bp;h->cell=i;h->t=best;h->p=(V){o.x+d.x*best,o.y+d.y*best,o.z+d.z*best};return 1;}
    if(kd>=0&&tc<tm){if(!h)return 1;h->kind=kd;h->cell=i;h->t=tc;h->p=(V){o.x+d.x*tc,o.y+d.y*tc,o.z+d.z*tc};return 1;}
    if(te>=tm)return 0;int dr;if(tx<tz){x+=sx;tx+=ix;dr=sx>0?0:1;}else{z+=sz;tz+=iz;dr=sz>0?2:3;}if(x<0||z<0||x>=N||z>=N)return 1;int j=z*N+x;F y=o.y+d.y*te;
    int s=-1;if(solid[j]||y<fl[j])s=0;else if(y>ce[j])s=1;if(s>=0){if(!h)return 1;h->kind=2;h->cell=i;h->dir=dr;h->slot=s;h->t=te;h->p=(V){o.x+d.x*te,y,o.z+d.z*te};return 1;}}
  return 1;}
static inline int cl(int v,int a,int b){return v<a?a:v>b?b:v;}
static int lmIndex(Hit*h,F*al){int u,v;if(h->kind<2){u=cl((int)(h->p.x*D),0,N*D/2-1);v=cl((int)(h->p.z*D),0,N*D/2-1);if(h->kind)u+=N*D/2;int m=h->kind?mc[h->cell]:mf[h->cell];memcpy(al,alb[m],12);if(h->kind&&lamp[h->cell])al[0]=al[1]=al[2]=0;return v*LM+u;}
  int c=tbl[h->cell*8+h->dir*2+h->slot];if(c<0)return-1;Chart*k=ch+c;F uu=(h->dir<2?h->p.z:h->p.x)-k->u0;u=(int)k->px+cl((int)(uu*D),0,(int)k->w-1);v=(int)k->py+cl((int)((h->p.y-k->y0)*D),0,(int)k->h-1);memcpy(al,alb[(int)k->m],12);return v*LM+u;}
static void radiosity(Hit*h,const F*src,F*o){F a[3];if(h->kind==3){Prim*p=pr+h->prim;int u=cl((int)(h->p.x*D),0,N*D/2-1),v=cl((int)(h->p.z*D),0,N*D/2-1);const F*f=src+(size_t)(v*LM+u)*6,*g=src+(size_t)(v*LM+u+N*D/2)*6;F l=(p->c[0]+p->c[1]+p->c[2])/3;for(int k=0;k<6;k++)o[k]=(f[k]+g[k])*.5f*(k<3?p->c[k]:l);return;}
  int i=lmIndex(h,a);if(i<0){memset(o,0,24);return;}const F*f=src+(size_t)i*6;F l=(a[0]+a[1]+a[2])/3;for(int k=0;k<6;k++)o[k]=f[k]*(k<3?a[k]:l);}
static F lum(const F*c){return .3f*c[0]+.6f*c[1]+.1f*c[2];}
static void direct(V p,V n,F*o,F*dr,Rn*r,int sphere){int gx=cl((int)(p.x/4),0,LG-1),gz=cl((int)(p.z/4),0,LG-1),c=gz*LG+gx;
  for(int q=lstart[c];q<lstart[c+1];q++){Light*l=li+llist[q];V d={l->x-p.x,l->y-p.y,l->z-p.z};F d2=dot(d,d)+1e-4f,A=l->t==0?4*l->hx*l->hz:PI*l->hx*l->hx,L=lum(l->c);if(d2>2500)continue;
    F id=1/sqrtf(d2),cr=sphere?.25f:dot(n,d)*id+(l->hx+l->hz)*id;if(cr<=0)continue;if(cr>1)cr=1;F clg=l->t==0?(d.y*id+.02f):1;if(clg<=0)continue;F est=L*A*cr*clg/(d2+A*.5f),w=1;int s=1;
    if(est<.03f){F pp=est/.03f;if(pp<.004f)continue;if(rnd(r)>pp)continue;w=1/pp;}else s=est>.5f?4:est>.12f?3:2;
    if(l->t==1&&s>2)s=2;F iw=w/(s*s);
    for(int a=0;a<s;a++)for(int b=0;b<s;b++){F u=(a+rnd(r))/s,v=(b+rnd(r))/s;V t;F el;if(l->t==0)t=(V){l->x+(u*2-1)*l->hx,l->y-.002f,l->z+(v*2-1)*l->hz};else{F zz=1-2*u,rr=sqrtf(1-zz*zz)*l->hx;t=(V){l->x+rr*cosf(v*2*PI),l->y+zz*l->hx,l->z+rr*sinf(v*2*PI)};}
      V e=sub(t,p);F e2=dot(e,e),ie=1/sqrtf(e2+1e-9f);V w3={e.x*ie,e.y*ie,e.z*ie};F ct=sphere?.25f:dot(n,w3);if(ct<=0)continue;el=l->t==0?w3.y:1;if(el<=0)continue;if(e2<A*.05f)e2=A*.05f;F f=A*ct*el/e2*iw;
      if(trace(p,w3,1/ie-.003f,0))continue;int g=(int)l->g;F Lm=f*L;if(g==0)for(int k=0;k<3;k++)o[k]+=l->c[k]*f;else o[2+g]+=Lm;if(dr){dr[0]+=w3.x*Lm;dr[1]+=w3.y*Lm;dr[2]+=w3.z*Lm;}}}}
static void gather(V p,V n,int s,const F*src,F*o,F*dr,Rn*r){V t=fabsf(n.y)>.9f?(V){1,0,0}:(V){0,1,0};V b={n.y*t.z-n.z*t.y,n.z*t.x-n.x*t.z,n.x*t.y-n.y*t.x};F l=1/sqrtf(dot(b,b));b.x*=l;b.y*=l;b.z*=l;t=(V){b.y*n.z-b.z*n.y,b.z*n.x-b.x*n.z,b.x*n.y-b.y*n.x};
  F w=1.f/(s*s);for(int a=0;a<s;a++)for(int c=0;c<s;c++){F u=(a+rnd(r))/s,v=(c+rnd(r))/s*2*PI,q=sqrtf(u),h=sqrtf(1-u),cx=cosf(v)*q,cy=sinf(v)*q;V d={t.x*cx+b.x*cy+n.x*h,t.y*cx+b.y*cy+n.y*h,t.z*cx+b.z*cy+n.z*h};Hit H;H.kind=-1;if(!trace(p,d,200,&H)||H.kind<0)continue;F B[6];radiosity(&H,src,B);for(int k=0;k<6;k++)o[k]+=B[k]*w;if(dr){F L=(lum(B)+B[3]+B[4]+B[5])*w;dr[0]+=d.x*L;dr[1]+=d.y*L;dr[2]+=d.z*L;}}}
static int inPrim(V p,int i){for(int k=pstart[i];k<pstart[i+1];k++){Prim*q=pr+plist[k];V d={p.x-q->x,p.y-q->y,p.z-q->z};if(q->t==0){if(q->yaw!=0){F c=pcs[plist[k]*2],s=pcs[plist[k]*2+1];d=(V){d.x*c-d.z*s,d.y,d.x*s+d.z*c};}if(fabsf(d.x)<q->hx&&fabsf(d.y)<q->hy&&fabsf(d.z)<q->hz)return 1;}else if(q->t==1&&d.x*d.x+d.z*d.z<q->hx*q->hx&&fabsf(d.y)<q->hy)return 1;}return 0;}
static int bounce,rays;static volatile int job;static int njobs;
typedef void(*Fn)(int,F*);
static void texel(int idx,V p,V n,V ju,V jv,int cell){Rn r=seedr(idx*7+bounce*1000003u);F a=(rnd(&r)-.5f)/D,b=(rnd(&r)-.5f)/D;V q={p.x+ju.x*a+jv.x*b+n.x*.002f,p.y+ju.y*a+jv.y*b+n.y*.002f,p.z+ju.z*a+jv.z*b+n.z*.002f};F o[6]={0},*dr=bounce<3?Dr+(size_t)idx*3:0;
  if(!bounce)direct(q,n,o,dr,&r,0);else gather(q,n,rays,Pv,o,dr,&r);memcpy(Nx+(size_t)idx*6,o,24);}
static void rowJob(int y){int W=N*D/2;if(y<W){for(int s=0;s<2;s++)for(int x=0;x<W;x++){int i=y*LM+x+s*W;if(sid[i]<0)continue;int c=(y*2/D)*N+x*2/D;texel(i,(V){(x+.5f)/D,s?ce[c]:fl[c],(y+.5f)/D},(V){0,s?-1:1,0},(V){1,0,0},(V){0,0,1},c);}}
  else{int k=y-W;if(k>=NC)return;Chart*c=ch+k;int d=(int)c->d;V n={d==0?-1:d==1?1:0,0,d==2?-1:d==3?1:0},ju=d<2?(V){0,0,1}:(V){1,0,0};for(int v=0;v<(int)c->h;v++)for(int u=0;u<(int)c->w;u++){int i=((int)c->py+v)*LM+(int)c->px+u;F uu=c->u0+(u+.5f)/D,yy=c->y0+(v+.5f)/D;if(yy>c->y1-.01f)yy=c->y1-.01f;V p=d<2?(V){c->pl,yy,uu}:(V){uu,yy,c->pl};texel(i,p,n,ju,(V){0,.5f,0},0);}}}
static void vertJob(int j){int a=j*256,b=a+256;if(b>NV)b=NV;for(int i=a;i<b;i++){F*v=pv+i*12;V n={v[3],v[4],v[5]},p={v[0]+n.x*.006f,v[1]+n.y*.006f,v[2]+n.z*.006f};Rn r=seedr(i*13+5);F*o=Nx+(size_t)i*9;memset(o,0,36);int x=cl((int)(p.x*2),0,N-1),z=cl((int)(p.z*2),0,N-1);if(solid[z*N+x]){p.x+=n.x*.02f;p.z+=n.z*.02f;}for(int k=0;k<4;k++){F t[6]={0},d[3]={0};direct(p,n,t,d,&r,0);for(int q=0;q<6;q++)o[q]+=t[q]*.25f;for(int q=0;q<3;q++)o[6+q]+=d[q]*.25f;}gather(p,n,11,Pv,o,o+6,&r);}}
static F*amb;static void ambJob(int z){for(int x=0;x<N;x++){int i=z*N+x;F*o=amb+i*6;if(solid[i])continue;F y=(fl[i]<-.4f?0:fl[i])+1.4f;if(y>ce[i]-.3f)y=ce[i]-.3f;V p={x*.5f+.25f,y,z*.5f+.25f};Rn r=seedr(i+99);for(int k=0;k<4;k++){F t[6]={0};direct(p,(V){0,1,0},t,0,&r,1);for(int q=0;q<6;q++)o[q]+=t[q]*.25f;}for(int s=-1;s<2;s+=2){F t[6]={0};gather(p,(V){0,s,0},12,Pv,t,0,&r);for(int q=0;q<6;q++)o[q]+=t[q]*.5f;}}}
static uint8_t*pvs;static void pvsJob(int c){int C=N/CH;Rn r=seedr(c+7);int cx=c%C,cz=c/C;uint8_t*o=pvs+c*C*C;o[c]=1;for(int k=0;k<900000;k++){F x=(cx+rnd(&r))*CH*.5f,z=(cz+rnd(&r))*CH*.5f;int i=(int)(z*2)*N+(int)(x*2);if(solid[i])continue;F a=rnd(&r)*2*PI;V d={cosf(a),0,sinf(a)};int X=(int)(x*2),Q=(int)(z*2);F gx=x*2,gz=z*2;int sx=d.x>0?1:-1,sz=d.z>0?1:-1;F ix=1/(fabsf(d.x)+1e-9f),iz=1/(fabsf(d.z)+1e-9f),tx=(d.x>0?X+1-gx:gx-X)*ix,tz=(d.z>0?Q+1-gz:gz-Q)*iz;while(1){if(tx<tz){X+=sx;tx+=ix;}else{Q+=sz;tz+=iz;}if(X<0||Q<0||X>=N||Q>=N)break;o[(Q/CH)*C+X/CH]=1;if(solid[Q*N+X])break;}}}
static void(*cur)(int);static void*work(void*a){int j;while((j=__sync_fetch_and_add(&job,1))<njobs)cur(j);return 0;}
static void run(void(*f)(int),int n){cur=f;njobs=n;job=0;pthread_t t[NTH];for(int i=0;i<NTH;i++)pthread_create(t+i,0,work,0);for(int i=0;i<NTH;i++)pthread_join(t[i],0);}
static F*blurSrc;static int bs=1;static void blurRow(int y){static const F K[3]={.4f,.24f,.06f};for(int x=0;x<LM;x++){int i=y*LM+x;if(sid[i]<0)continue;F s[6]={0},w=0;for(int b=-2;b<=2;b++)for(int a=-2;a<=2;a++){int X=x+a*bs,Y=y+b*bs;if(X<0||Y<0||X>=LM||Y>=ROWS)continue;int j=Y*LM+X;if(sid[j]!=sid[i])continue;F k=K[abs(a)]*K[abs(b)];w+=k;for(int q=0;q<6;q++)s[q]+=blurSrc[(size_t)j*6+q]*k;}for(int q=0;q<6;q++)Pv[(size_t)i*6+q]=s[q]/w;}}
static void dil(F*a,int n){int*s2=malloc((size_t)LM*ROWS*4);for(int it=0;it<4;it++){memcpy(s2,sid,(size_t)LM*ROWS*4);for(int y=0;y<ROWS;y++)for(int x=0;x<LM;x++){int i=y*LM+x;if(s2[i]>=0)continue;F s[6]={0};int w=0;for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){int X=x+c,Y=y+b;if(X<0||Y<0||X>=LM||Y>=ROWS)continue;int j=Y*LM+X;if(s2[j]<0)continue;w++;for(int q=0;q<n;q++)s[q]+=a[(size_t)j*n+q];}if(w){for(int q=0;q<n;q++)a[(size_t)i*n+q]=s[q]/w;sid[i]=1<<29;}}}free(s2);}
static void*rd(FILE*f,size_t n){void*p=malloc(n+16);if(fread(p,1,n,f)!=n){puts("short read");exit(1);}return p;}
static void wr(const char*n,void*p,size_t b){FILE*f=fopen(n,"wb");fwrite(p,1,b,f);fclose(f);}
int main(int ac,char**av){int q=ac>1?atoi(av[1]):8;FILE*f=fopen("build/bake_in.bin","rb");int*h=rd(f,32);N=h[0];LM=h[1];D=h[2];NC=h[3];NL=h[4];NP=h[5];NV=h[6];CH=h[7];int n2=N*N;F*al=rd(f,192);memcpy(alb,al,192);solid=rd(f,n2);mf=rd(f,n2);mw=rd(f,n2);mc=rd(f,n2);lamp=rd(f,n2);fl=rd(f,n2*4);ce=rd(f,n2*4);tbl=rd(f,n2*32);ch=rd(f,NC*sizeof(Chart));li=rd(f,NL*sizeof(Light));pr=rd(f,NP*sizeof(Prim));pv=rd(f,(size_t)NV*48);
  ROWS=N*D/2;for(int i=0;i<NC;i++){int b=(int)(ch[i].py+ch[i].h)+2;if(b>ROWS)ROWS=b;}
  pcs=malloc(NP*8);pstart=calloc(n2+1,4);for(int pass=0;pass<2;pass++){for(int k=0;k<NP;k++){Prim*p=pr+k;pcs[k*2]=cosf(p->yaw);pcs[k*2+1]=sinf(p->yaw);F hx=p->hx,hz=p->hz;if(p->t==2){hx=p->hy;hz=p->hx;}if(p->t==3)hz=p->hy;if(p->t==0&&p->yaw!=0){F c=fabsf(cosf(p->yaw)),s=fabsf(sinf(p->yaw)),a=hx*c+hz*s;hz=hx*s+hz*c;hx=a;}
      int x0=cl((int)((p->x-hx)*2-.01f),0,N-1),x1=cl((int)((p->x+hx)*2+.01f),0,N-1),z0=cl((int)((p->z-hz)*2-.01f),0,N-1),z1=cl((int)((p->z+hz)*2+.01f),0,N-1);for(int z=z0;z<=z1;z++)for(int x=x0;x<=x1;x++){int i=z*N+x;if(!pass)pstart[i+1]++;else plist[pstart[i]++]=k;}}
    if(!pass){for(int i=0;i<n2;i++)pstart[i+1]+=pstart[i];plist=malloc(pstart[n2]*4+4);}else{for(int i=n2;i>0;i--)pstart[i]=pstart[i-1];pstart[0]=0;}}
  lstart=calloc(LG*LG+1,4);for(int pass=0;pass<2;pass++){int c=0;for(int g=0;g<LG*LG;g++){lstart[g]=c;for(int k=0;k<NL;k++){Light*l=li+k;if(lum(l->c)<=0)continue;F A=l->t==0?4*l->hx*l->hz:3.14f*l->hx*l->hx,R=sqrtf(lum(l->c)*A/.0025f);if(R>45)R=45;if(l->t==0&&l->y<4&&R>26)R=26;F gx=(g%LG+.5f)*4,gz=(g/LG+.5f)*4;if(hypotf(l->x-gx,l->z-gz)<R+2.9f){if(pass)llist[c]=k;c++;}}}lstart[LG*LG]=c;if(!pass)llist=malloc(c*4+4);}
  size_t T=(size_t)LM*ROWS;E=calloc(T*6,4);Pv=calloc(T*6,4);Nx=calloc(T*6,4);Dr=calloc(T*3,4);sid=malloc(T*4);memset(sid,255,T*4);int W=N*D/2;long nt=0;
  for(int y=0;y<W;y++)for(int x=0;x<W;x++){int c=(y*2/D)*N+x*2/D;if(solid[c])continue;for(int s=0;s<2;s++){V p={(x+.5f)/D,s?ce[c]-.004f:fl[c]+.004f,(y+.5f)/D};if(inPrim(p,c))continue;sid[y*LM+x+s*W]=1000000+(int)((s?ce[c]:fl[c])*100+800);nt++;}}
  for(int k=0;k<NC;k++)for(int v=0;v<(int)ch[k].h;v++)for(int u=0;u<(int)ch[k].w;u++){sid[((int)ch[k].py+v)*LM+(int)ch[k].px+u]=k;nt++;}
  printf("texels %.1fM rows %d\n",nt/1e6,ROWS);fflush(stdout);
  int R[6]={0,q*8/5,q,q/2,q/2,q/2};for(bounce=0;bounce<6;bounce++){rays=R[bounce];memset(Nx,0,T*24);run(rowJob,W+NC);
    blurSrc=Nx;if(bounce==0){memcpy(Pv,Nx,T*24);/* mild smoothing of soft-shadow noise */run(blurRow,ROWS);for(size_t i=0;i<T*6;i++)Pv[i]=.35f*Nx[i]+.65f*Pv[i];}else{/* a-trous: the later the bounce, the smoother it is in reality */int n=bounce<2?3:4;for(int k=0;k<n;k++){bs=1<<k;if(k)memcpy(Nx,Pv,T*24);run(blurRow,ROWS);}bs=1;}
    double s=0;for(size_t i=0;i<T*6;i++){E[i]+=Pv[i];s+=Pv[i];}printf("bounce %d energy %.0f\n",bounce,s);fflush(stdout);}
  memcpy(Pv,E,T*24);bounce=9;
  amb=calloc(n2*6,4);run(ambJob,N);wr("build/amb.raw",amb,n2*24);
  size_t need=(size_t)NV*36;if(need>T*24){free(Nx);Nx=malloc(need);}run(vertJob,(NV+255)/256);wr("build/verts.raw",Nx,need);
  int C=N/CH;pvs=calloc(C*C*C*C,1);run(pvsJob,C*C);wr("assets/pvs.bin",pvs,C*C*C*C);
  for(size_t i=0;i<T;i++){F l=lum(E+i*6)+E[i*6+3]+E[i*6+4]+E[i*6+5]+1e-6f;for(int k=0;k<3;k++)Dr[i*3+k]/=l;}
  int*keep=malloc(T*4);memcpy(keep,sid,T*4);dil(E,6);memcpy(sid,keep,T*4);dil(Dr,3);
  wr("build/lm.raw",E,T*24);wr("build/dir.raw",Dr,T*12);printf("done rows %d\n",ROWS);}
