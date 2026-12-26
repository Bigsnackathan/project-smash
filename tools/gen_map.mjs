// Builds the whole level on a 0.5 m grid: zones, props, lights, geometry, lightmap charts, tour path.
import fs from 'node:fs';
const N=240,S=.5,CH=20,LM=4096,D=16; // cells, metres/cell, cells/chunk, lightmap size, texels/metre
const M=Object.fromEntries('wallpaper carpet ceiltile pooltile concfloor concwall hotelcarpet damask wood checker party brick metal plaster crate plain'.split(' ').map((n,i)=>[n,i]));
const Z={lobby:0,blackout:1,pools:2,garage:3,pipes:4,hotel:5,party:6,exit:7};
let seed=20261225; const R=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const I=(x,z)=>z*N+x, A=(T,v=0)=>new T(N*N).fill(v);
const solid=A(Uint8Array,1),fl=A(Float32Array),ce=A(Float32Array,2.8),mf=A(Uint8Array),mw=A(Uint8Array),mc=A(Uint8Array),zone=A(Uint8Array),water=A(Float32Array,-99),lampCell=A(Uint8Array);
const rect=(x0,z0,x1,z1,o)=>{for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const i=I(x,z);
  if(o.open)solid[i]=0; if(o.wall)solid[i]=1; if('f'in o)fl[i]=o.f; if('c'in o)ce[i]=o.c; if('mf'in o)mf[i]=o.mf; if('mw'in o)mw[i]=o.mw; if('mc'in o)mc[i]=o.mc; if('z'in o)zone[i]=o.z; if('w'in o)water[i]=o.w;}};
const lights=[],prims=[],signs=[],arches=[];
const lampRect=(x0,z0,x1,z1,rgb,g=0,off=false)=>{ if(solid[I(x0,z0)]||solid[I(x1,z1)])return; const y=ce[I(x0,z0)];
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){if(ce[I(x,z)]!==y||lampCell[I(x,z)])return;} for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)lampCell[I(x,z)]=1;
  lights.push({t:0,x:(x0+x1+1)/2*S,z:(z0+z1+1)/2*S,hx:(x1-x0+1)/2*S,hz:(z1-z0+1)/2*S,y,c:off?[0,0,0]:rgb,g})};
const bulb=(x,y,z,r,rgb,g=0,mesh=1)=>lights.push({t:1,x,y,z,hx:r,hz:r,c:rgb,g,mesh});
const box=(x,y,z,hx,hy,hz,m,tint=[1,1,1],yaw=0)=>prims.push({t:0,x,y,z,hx,hy,hz,m,tint,yaw});
const cyl=(ax,x,y,z,r,h,m,tint=[1,1,1])=>prims.push({t:1+ax,x,y,z,hx:r,hy:h,hz:r,m,tint,yaw:0}); // ax 0=y 1=x 2=z
const ball=(x,y,z,rx,ry,m,tint)=>prims.push({t:4,x,y,z,hx:rx,hy:ry,hz:rx,m,tint,yaw:0});

// ───────── Level 0 lobby
const LX=2,LZ=2,P=6,NX=19,NZ=22,lob={c:2.8,mf:M.carpet,mw:M.wallpaper,mc:M.ceiltile,z:Z.lobby};
rect(LX+1,LZ+1,LX+NX*P-1,LZ+NZ*P-1,{open:1,...lob});
rect(3,99,37,133,{z:Z.blackout,c:2.5});
const field=(x,z)=>Math.sin(x*.9+1.3)*Math.cos(z*.7-.4)+.6*Math.sin(x*.37-z*.53+2);
const lat={h:{},v:{}},K=(a,b)=>a+','+b, inA=(i,j)=>i>=7&&i<12&&j>=7&&j<12;
for(let j=0;j<=NZ;j++)for(let i=0;i<=NX;i++){
  const p=field(i,j)>.45?.12:.5;
  if(i<NX&&j>0&&j<NZ&&!inA(i,j)&&!inA(i,j-1)&&R()<p)lat.h[K(i,j)]=R()<.27?2:1;
  if(j<NZ&&i>0&&i<NX&&!inA(i,j)&&!inA(i-1,j)&&R()<p)lat.v[K(i,j)]=R()<.27?2:1;
}
// atrium shell with openings
for(let k=7;k<12;k++){lat.h[K(k,7)]=k==9?0:1;lat.h[K(k,12)]=k==8||k==10?3:1;lat.v[K(7,k)]=k==9||k==11?3:1;lat.v[K(12,k)]=k==10?3:1}
lat.h[K(9,7)]=3;
// exit room shell
for(const[k,v]of[['h',K(0,20)],['h',K(1,20)]])lat[k][v]=1; lat.v[K(2,20)]=1;lat.v[K(2,21)]=1;delete lat.h[K(0,21)];delete lat.h[K(1,21)];delete lat.v[K(1,20)];delete lat.v[K(1,21)];
// connectivity of lattice rooms: open doors until all joined
const uf=[...Array(NX*NZ).keys()],find=a=>uf[a]===a?a:(uf[a]=find(uf[a])),un=(a,b)=>uf[find(a)]=find(b),q=(i,j)=>j*NX+i;
for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){if(i&&lat.v[K(i,j)]!==1)un(q(i,j),q(i-1,j));if(j&&lat.h[K(i,j)]!==1)un(q(i,j),q(i,j-1))}
for(let pass=0;pass<4;pass++)for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){ if(j>=20&&i<2)continue;
  if(i>0&&!(j>=20&&i==2)&&lat.v[K(i,j)]===1&&find(q(i,j))!==find(q(i-1,j))){lat.v[K(i,j)]=2;un(q(i,j),q(i-1,j))}
  if(j>0&&lat.h[K(i,j)]===1&&find(q(i,j))!==find(q(i,j-1))&&!(j==20&&i<2)){lat.h[K(i,j)]=2;un(q(i,j),q(i,j-1))}}
const wallH=(i,j,k)=>{const x=LX+i*P,z=LZ+j*P;rect(x,z,x+P,z,{wall:1});if(k>1)rect(x+2,z,x+(k==3?5:4),z,{open:1,c:2.2})};
const wallV=(i,j,k)=>{const x=LX+i*P,z=LZ+j*P;rect(x,z,x,z+P,{wall:1});if(k>1)rect(x,z+2,x,z+(k==3?5:4),{open:1,c:2.2})};
for(const k in lat.h)if(lat.h[k]==1)wallH(...k.split(',').map(Number),1); for(const k in lat.v)if(lat.v[k]==1)wallV(...k.split(',').map(Number),1);
for(const k in lat.h)if(lat.h[k]>1)wallH(...k.split(',').map(Number),lat.h[k]); for(const k in lat.v)if(lat.v[k]>1)wallV(...k.split(',').map(Number),lat.v[k]);
// pillars where nothing else touches
for(let j=1;j<NZ;j++)for(let i=1;i<NX;i++){ if(i>7&&i<12&&j>7&&j<12)continue; if(j>19&&i<3)continue;
  const x=LX+i*P,z=LZ+j*P; if(!solid[I(x,z)]&&[[1,0],[-1,0],[0,1],[0,-1]].every(([a,b])=>!solid[I(x+a,z+b)])&&R()<.72){const w=R()<.35?1:0;rect(x-w,z-w,x+w,z+w,{wall:1})}}
// atrium
rect(45,45,73,73,{c:11}); 
for(let s=0;s<22;s++)rect(48+s,46,48+s,50,{f:.25*(s+1)}); rect(70,46,73,50,{f:5.5}); rect(70,45,73,45,{f:5.5}); rect(48,45,69,45,{wall:1});
for(let a=0;a<3;a++)for(let b=0;b<3;b++)lampRect(48+a*9,55+b*6,51+a*9,57+b*6,[17,15.6,12]);
rect(15,128,19,128,{open:1,c:2.5}); // clear run up to the way out
// exit room
rect(3,123,13,133,{mf:M.plain,mw:M.plaster,mc:M.plaster,z:Z.exit,c:3}); rect(14,127,14,129,{open:1,c:2.2,mf:M.plain,mw:M.plaster,mc:M.plaster,z:Z.exit});
for(const x of[5,10])for(const z of[125,130])lampRect(x,z,x+1,z+1,[34,35,37]);
// lobby lamps
const WARM=[13.5,12.1,8.9];
for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){const x=LX+i*P+3,z=LZ+j*P+3; if(inA(i,j)||zone[I(x,z)]==Z.exit)continue;
  const v=R(); if(zone[I(x,z)]==Z.blackout){ lampRect(x,z,x+1,z,WARM.map(c=>c*1.2),1,!((i==4&&j==17)||(i==1&&j==18))); continue}
  lampRect(x,z,x+1,z,WARM,v<.06?1:0,v>.9)}
// ───────── Poolrooms
const pool={open:1,mf:M.pooltile,mw:M.pooltile,mc:M.plaster,z:Z.pools}, SKY=[9.5,11.4,12.2];
rect(128,6,199,61,{...pool,c:6.5}); rect(204,6,235,97,{...pool,c:5});
rect(140,16,188,50,{f:-1.2,w:-.14}); [-.3,-.6,-.9].forEach((f,k)=>rect(140+k,16,140+k,50,{f})); rect(163,16,165,50,{f:0,w:-99});
rect(163,30,165,35,{f:-1.2,w:-.14}); rect(162,30,162,35,{f:-.35});rect(166,30,166,35,{f:-.35});rect(161,30,161,35,{f:-.8});rect(167,30,167,35,{f:-.8});
rect(212,12,227,90,{f:-7,w:-.14}); rect(212,36,227,39,{f:0,w:-99}); rect(212,62,227,65,{f:0,w:-99});
for(const z of[16,34,52,70,86])for(const x of[131,151,173,193])if(z<56&&z!=34&&z!=16)0;
for(const x of[144,156,172,184])for(const z of[20,33,46]){const X=(x+.5)*S,Zz=(z+.5)*S;cyl(0,X,2.65,Zz,.34,3.85,M.pooltile);cyl(0,X,6.38,Zz,.5,.12,M.plaster)}
for(let x=133;x<196;x+=12)for(let z=11;z<58;z+=11)lampRect(x,z,x+3,z+2,SKY);
for(let z=14;z<94;z+=13)lampRect(218,z,221,z+3,SKY.map(c=>c*.55));
for(const z of[18,28,46,56,72,84]){bulb(106.35,-3.2,z*S+.25,.16,[10,75,82]);bulb(113.65,-3.2,(z+5)*S+.25,.16,[8,62,86])}
const cx=[128,152,176],cw=[22,22,23]; const tone=[[9,11,12],[4,9,16],[12,9.5,6],[5,12,9.5],[13,12.5,11],[13,5.5,7]];
cx.forEach((x,a)=>[66,83].forEach((z,b)=>{rect(x,z,x+cw[a],z+14,{...pool,c:3.4,f:-.35,w:-.1}); lampRect(x+9,z+6,x+12,z+8,tone[a+3*b]);
  if((a+b)%2)rect(x+5,z+4,x+6,z+5,{wall:1}),rect(x+16,z+9,x+17,z+10,{wall:1}); }));
const arch=(x0,z0,x1,z1,ax,f=0,o={})=>{rect(x0,z0,x1,z1,{...pool,c:3,f,...o});arches.push({x0,z0,x1,z1,ax})}; // ax 0: passage runs along x
for(const z of[70,87]){arch(151,z,151,z+3,0,-.35,{w:-.1});arch(175,z,175,z+3,0,-.35,{w:-.1})} for(const x of[136,162,186])arch(x,81,x+3,82,1,-.35,{w:-.1});
for(const x of[138,176])arch(x,62,x+3,65,1); for(const z of[18,44])arch(200,z,203,z+3,0); arch(200,87,203,90,0);
rect(115,30,127,33,{...pool,c:2.6,mw:M.plaster}); lampRect(120,31,121,32,SKY);
// ───────── Garage
const gar={open:1,mf:M.concfloor,mw:M.concwall,mc:M.concwall,z:Z.garage},COOL=[18,20.2,19.6];
rect(124,106,236,198,{...gar,c:4.5});
for(let z=112;z<198;z+=12)rect(124,z,236,z,{c:4});
rect(204,112,236,132,{f:1}); [.25,.5,.75].forEach((f,k)=>rect(201+k,116,201+k,128,{f}));
for(let x=132;x<234;x+=12)for(let z=112;z<198;z+=12)if(!(x>200&&z<134))rect(x,z,x+1,z+1,{wall:1});
rect(168,136,168,159,{wall:1});rect(168,136,191,136,{wall:1});rect(168,146,168,149,{open:1,c:2.3}); rect(191,136,191,146,{wall:1});
rect(144,176,144,197,{wall:1});rect(144,184,144,187,{open:1,c:2.3});
for(let x=126;x<234;x+=12)for(let z=106;z<198;z+=12){const v=R();lampRect(x+1,z+2,x+1,z+5,COOL,v<.07?1:0,v>.82)}
// ───────── Pipeworks
const pip={open:1,c:2.7,mf:M.concfloor,mw:M.brick,mc:M.concwall,z:Z.pipes},ORG=[26,11.5,3.4];
for(const z of[206,216,226])rect(68,z,234,z+3,pip); for(const x of[68,108,152,192,231])rect(x,206,x+3,229,pip);
rect(114,206,146,232,{...pip,c:5}); 
for(const z of[207,217,227])for(let x=76;x<232;x+=14)if(x<113||x>147)lampRect(x,z+(z%4>1?1:0),x,z+(z%4>1?1:0),ORG,R()<.22?2:0);
lampRect(120,212,121,213,[17,3.2,1.6]);lampRect(138,224,139,225,[17,3.2,1.6]);lampRect(129,218,130,219,ORG);
// ───────── Hotel
const hot={open:1,c:2.6,mf:M.hotelcarpet,mw:M.damask,mc:M.plaster,z:Z.hotel};
for(const z of[148,170,192,214,230])rect(4,z,57,z+3,hot); for(const x of[4,30,54])rect(x,148,x+3,233,hot); rect(14,192,50,217,{...hot,c:3.8});
for(const x of[20,30,41])lampRect(x,203,x+1,204,[15,10.5,6]);
// ───────── Party
const par={open:1,c:3.6,mf:M.checker,mw:M.party,mc:M.plaster,z:Z.party}; rect(70,150,114,194,par);
for(const x of[80,102])for(const z of[160,182])rect(x,z,x+1,z+1,{wall:1});
// ───────── Links
rect(30,132,33,147,{...hot,c:2.4,z:Z.hotel}); lampRect(31,140,32,140,[10,6.6,3.6]);
rect(116,120,123,123,{...gar,c:2.5}); lampRect(119,121,120,121,COOL);
rect(58,170,69,173,{...hot,c:2.4}); lampRect(63,171,64,171,[10,6.6,3.6]);
rect(115,160,123,163,{...par,c:2.5}); lampRect(118,161,119,161,[11,9,7]);
rect(180,199,183,205,{...gar,c:2.5}); rect(58,214,67,217,{...pip,c:2.4}); lampRect(62,215,62,215,ORG);
rect(160,98,163,105,{...pool,c:2.6,f:0}); lampRect(161,101,162,102,SKY);
for(let z=121;z<=122;z++)0; rect(113,120,115,123,{open:1}); rect(112,30,114,33,{open:1});

// ───────── grid helpers
const op=(x,z)=>x>=0&&z>=0&&x<N&&z<N&&!solid[I(x,z)];
const wallsOf=(zs)=>{const o=[];for(let z=1;z<N-1;z++)for(let x=1;x<N-1;x++)if(op(x,z)&&zs.includes(zone[I(x,z)]))for(const[dx,dz]of[[1,0],[-1,0],[0,1],[0,-1]])if(!op(x+dx,z+dz))o.push([x,z,dx,dz]);return o};
const flatWall=(x,z,dx,dz,n)=>{for(let k=-n;k<=n;k++){const a=x+dz*k,b=z+dx*k;if(!op(a,b)||op(a+dx,b+dz)||ce[I(a,b)]!==ce[I(x,z)]||fl[I(a,b)]!==fl[I(x,z)])return false}return true};
const face=(x,z,dx,dz)=>[(x+.5+dx*.5)*S,(z+.5+dz*.5)*S];
// outlets + vents in the lobby
for(const[x,z,dx,dz]of wallsOf([Z.lobby,Z.blackout]))if(R()<.028&&flatWall(x,z,dx,dz,1)){const[a,b]=face(x,z,dx,dz);box(a-dx*.006,.32,b-dz*.006,dx?.006:.037,.06,dx?.037:.006,M.plain,[.9,.86,.74]);for(const s of[-.022,.022])box(a-dx*.014,.32+s,b-dz*.014,dx?.003:.012,.011,dx?.012:.003,M.plain,[.25,.22,.18])}
for(let k=0;k<60;k++){const x=4+R()*110|0,z=4+R()*126|0;if(op(x,z)&&!lampCell[I(x,z)]&&zone[I(x,z)]<2&&ce[I(x,z)]<3){const y=ce[I(x,z)],X=(x+.5)*S,Zz=(z+.5)*S;box(X,y-.012,Zz,.24,.012,.24,M.plain,[.72,.7,.62]);for(let s=-3;s<=3;s++)box(X,y-.028,Zz+s*.06,.2,.006,.012,M.plain,[.42,.4,.34])}}
const local=(x,z,yaw)=>{const c=Math.cos(yaw),s=Math.sin(yaw);return{b:(a,h,b,hx,hy,hz,m,t=[1,1,1])=>box(x+a*c+b*s,h,z-a*s+b*c,hx,hy,hz,m,t,yaw),c:(a,h,b,r,L,m,t=[1,1,1])=>cyl(0,x+a*c+b*s,h,z-a*s+b*c,r,L,m,t)}};
const chair=(x,z,yaw,t,m=M.plain,y=0)=>{const o=local(x,z,yaw);o.b(0,y+.45,.005,.215,.016,.205,m,t);o.b(0,y+.432,.0,.19,.012,.18,m,t.map(v=>v*.7));for(const[h,d,w]of[[.62,-.2,.17],[.72,-.207,.195],[.82,-.214,.2],[.91,-.221,.185]])o.b(0,y+h,d,w,.056,.011,m,t);for(const a of[-.185,.185]){for(const b of[-.17,.17]){o.c(a,y+.218,b,.0115,.214,M.metal);o.c(a,y+.012,b,.017,.012,M.plain,[.08,.08,.08])}o.c(a,y+.68,-.205,.0115,.25,M.metal);o.b(a,y+.40,0,.009,.009,.17,M.metal);o.b(a,y+.16,0,.007,.007,.17,M.metal)}for(const b of[-.17,.17])o.b(0,y+.40,b,.185,.009,.009,M.metal)};
chair(29.8,31.6,2.6,[.62,.3,.16]);chair(12.4,20.6,.7,[.3,.38,.34]);chair(40.5,8.7,4,[.62,.3,.16]);chair(9.5,56.6,1.3,[.5,.5,.46]);chair(47.6,55.3,5.2,[.3,.38,.34]);
box(3.6,1.05,66.86,.48,1.05,.03,M.plain,[.55,.12,.1]);box(3.6,1.09,66.89,.55,1.12,.02,M.plain,[.9,.9,.9]);ball(3.98,1.02,66.8,.03,.03,M.metal,[1.4,1.2,.7]);
// pools: ladders, balls
for(const[x,z,s]of[[94.08,15,-1],[94.08,21,-1]]){for(const d of[-.24,.24]){cyl(0,x-.12,.02,z+d,.02,.85,M.plain,[.85,.9,.92]);cyl(1,x+.12,.87,z+d,.02,.24,M.plain,[.85,.9,.92]);cyl(0,x+.36,.43,z+d,.02,.44,M.plain,[.85,.9,.92])}for(let k=0;k<3;k++)cyl(2,x-.12,-.2-k*.28,z,.017,.24,M.plain,[.85,.9,.92])}

// crates, barrels, ducts in the garage
const crate=(x,z,s,y,yaw,m=M.crate,t=[1,1,1])=>{box(x,y+s,z,s,s,s,m,t,yaw);if(m==M.crate){const c=Math.cos(yaw),q=Math.sin(yaw);for(const h of[.05,2*s-.05])box(x,y+h,z,s+.015,.05,s+.015,m,[.8,.8,.8],yaw)}};
for(const[x,z]of[[65,57],[89,71.5],[108,62],[75,92],[66.5,94],[100,93],[112,86],[92,56.5]]){const f=fl[I(x/S|0,z/S|0)],a=R()*.5;crate(x,z,.55,f,a);crate(x+1.35,z+.2,.5,f,-a);if(R()<.7)crate(x+.5,z+.1,.42,f+1.1,a+.5);if(R()<.6)crate(x+.3,z+1.2,.38,f,a*2)}
for(const[x,z]of[[70.4,60.2],[98.6,69.8],[84.8,83.2],[107,97],[114,77],[63.2,75]])for(let k=0;k<4;k++){const t=[[.2,.36,.5],[.62,.2,.1],[.7,.56,.12]][k%3],a=k*1.9;const X=x+Math.cos(a)*.42*(k?1:0),Q=z+Math.sin(a)*.42*(k?1:0),f=fl[I(X/S|0,Q/S|0)];if(op(X/S|0,Q/S|0)){cyl(0,X,f+.44,Q,.28,.44,M.plain,t);for(const h of[.03,.3,.58,.86])cyl(0,X,f+h,Q,.293,.014,M.plain,t.map(v=>v*.8))}}
for(const z of[58.6,76.6,88.6]){cyl(1,90,3.72,z,.24,27.6,M.metal);for(let x=64;x<117;x+=3)cyl(1,x,3.72,z,.26,.03,M.metal,[.7,.7,.7])}
for(const x of[80.6,104.6])cyl(2,x,3.42,76,.06,22.6,M.plain,[.55,.09,.07]);
chair(87.6,71.9,.4,[.62,.1,.08],M.plain);
// pipes
const run=(ax,a,b,c,y,r,m,t)=>{const L=(b-a)/2,mid=(a+b)/2;ax==1?cyl(1,mid,y,c,r,L,m,t):cyl(2,c,y,mid,r,L,m,t);for(let p=a+1;p<b;p+=2.5){ax==1?cyl(1,p,y,c,r*1.28,.03,M.metal,[.6,.6,.6]):cyl(2,c,y,p,r*1.28,.03,M.metal,[.6,.6,.6])}};
for(const z of[206,216,226]){run(1,34.1,56.9,z*S+.2,2.38,.11,M.metal,[1,1,1]);run(1,73.1,117.4,z*S+.2,2.38,.11,M.metal,[1,1,1]);run(1,34.1,56.9,z*S+.17,2.12,.07,M.plain,[.5,.13,.08]);run(1,73.1,117.4,z*S+.17,2.12,.07,M.plain,[.5,.13,.08]);run(1,34.1,56.9,z*S+1.78,2.44,.15,M.plain,[.62,.6,.5]);run(1,73.1,117.4,z*S+1.78,2.44,.15,M.plain,[.62,.6,.5])}
for(const[x,z]of[[60,106],[64.2,106],[68.4,106],[60,112.6],[64.2,113.6],[70.3,113.4]]){cyl(0,x,1.6,z,.95,1.3,M.metal);cyl(0,x,.15,z,1.02,.15,M.concwall);ball(x,2.9,z,.95,.4,M.metal,[1,1,1]);cyl(0,x,4.1,z,.13,.9,M.plain,[.5,.13,.08]);for(const h of[.9,2.3])cyl(0,x,h,z,.975,.03,M.metal,[.6,.6,.6]);cyl(1,x+1.02,1.5,z,.12,.06,M.plain,[.9,.88,.8])}
run(1,57.2,73.4,110.6,4.2,.22,M.metal,[1,1,1]);
// hotel doors + sconces
const door=(a,b,dx,dz,no)=>{const w=dx?0:1,B=(o,h,d,hw,hh,hd,m,t)=>box(a-dx*d+(w?o:0),h,b-dz*d+(w?0:o),w?hw:hd,hh,w?hd:hw,m,t);B(0,1.03,.02,.45,1.03,.025,M.wood,[1.15,1.1,1]);for(const s of[-.5,.5])B(s,1.07,.03,.05,1.07,.035,M.plain,[.32,.2,.11]);B(0,2.12,.03,.55,.05,.035,M.plain,[.32,.2,.11]);for(const s of[-.2,.2])for(const h of[.55,1.5])B(s,h,.048,.14,h>1?.38:.3,.008,M.wood,[1.3,1.2,1.1]);ball(a-dx*.09+(w?.36:0),1.0,b-dz*.09+(w?0:.36),.032,.032,M.metal,[1.7,1.25,.6]);B(0,1.68,.05,.05,.03,.004,M.metal,[1.7,1.25,.6])};
const used=[];
for(const[x,z,dx,dz]of wallsOf([Z.hotel])){if(!flatWall(x,z,dx,dz,1)||z<147)continue;const c=dx?z:x,[a,b]=face(x,z,dx,dz);
  if(c%7==3&&flatWall(x,z,dx,dz,1)&&!used.some(u=>Math.hypot(u[0]-a,u[1]-b)<.6)){door(a,b,dx,dz);used.push([a,b])}
  else if(c%14==0){const h=1.72;box(a-dx*.02,h-.1,b-dz*.02,dx?.02:.05,.09,dx?.05:.02,M.metal,[1.7,1.25,.6]);cyl(0,a-dx*.11,h-.09,b-dz*.11,.05,.012,M.metal,[1.7,1.25,.6]);bulb(a-dx*.11,h,b-dz*.11,.065,[92,54,22],0)}}
// lounge
for(const[x,z]of[[12,99.5],[19,99.5],[12,105],[19,105]]){box(x,.24,z,.95,.16,.42,M.damask,[1,.8,.8]);box(x,.55,z-.4,.95,.4,.1,M.damask,[1,.8,.8]);for(const s of[-1.02,1.02])box(x+s,.36,z,.1,.3,.46,M.damask,[1,.8,.8]);box(x,.05,z,.98,.05,.42,M.wood);box(x,.36,z+1.2,.5,.03,.3,M.wood,[1.3,1.3,1.3]);for(const a of[-.42,.42])for(const b of[-.22,.22])box(x+a,.17,z+1.2+b,.025,.17,.025,M.wood)}
// party: tables, gifts, balloons, bulb strings
const pc=[[.88,.14,.16],[.1,.42,.78],[.95,.66,.08],[.16,.6,.3],[.62,.18,.66],[.95,.42,.1]];
for(const[x,z]of[[44,80],[49,80],[44,87],[49.5,87.5],[44,93],[50,93]]){cyl(0,x,.74,z,.72,.02,M.plain,[.96,.95,.9]);cyl(0,x,.37,z,.05,.36,M.metal);cyl(0,x,.02,z,.3,.02,M.metal);for(let k=0;k<4;k++){const a=k*1.571+R()*.5;chair(x+Math.sin(a)*1.05,z+Math.cos(a)*1.05,a+Math.PI,pc[(k+x|0)%6])}
  cyl(0,x,.81,z,.17,.05,M.plain,[.95,.8,.82]);cyl(0,x,.89,z,.12,.04,M.plain,[.97,.93,.9]);for(let k=0;k<5;k++)cyl(0,x+Math.cos(k*1.26)*.08,.965,z+Math.sin(k*1.26)*.08,.006,.035,M.plain,pc[k]);
  for(let k=0;k<4;k++)cyl(0,x+Math.cos(k*1.57+.6)*.5,.765,z+Math.sin(k*1.57+.6)*.5,.1,.006,M.plain,pc[(k+2)%6])}
for(let k=0;k<74;k++){const x=36+R()*20,z=76+R()*20;if(!op(x/S|0,z/S|0))continue;const up=k<56,r=.13+R()*.05,y=up?3.58-r*1.2:r*1.15;if(up&&Math.abs((x-36)%5)<.3)continue;ball(x,y,z,r,r*1.18,M.plain,pc[k%6]);if(up){cyl(0,x,y-r*1.2-.45,z,.003,.45,M.plain,[.9,.9,.9])}}
for(let k=0;k<16;k++){const s=.12+R()*.17,x=53.2+R()*2.4,z=75.8+R()*3,t=pc[k%6];box(x,s,z,s,s,s,M.plain,t,R());}
for(let l=0;l<4;l++)for(let k=0;k<20;k++){const x=36+k*1.03,z=78+l*5,y=3.12-.36*Math.abs(Math.sin(k*Math.PI/4.0));const c=[[70,12,9],[70,46,9],[10,60,22],[12,26,85],[62,14,60]][(k+l)%5];bulb(x,y,z,.045,c.map(v=>v*1.7),0);cyl(0,x,y+.07,z,.02,.03,M.plain,[.06,.06,.06])}
lampRect(91,171,92,172,[11,9.6,7.6]);
// ───────── furniture: placed against clear stretches of wall, on its own random stream so the maze itself never changes
let sd2=77;const Q=()=>{sd2=(sd2*16807)%2147483647;return sd2/2147483647};const taken=[],tori=[];const keep=(a,b)=>Math.hypot(a-7.5,b-64.8)<4.2||(a>22&&a<37&&b>26&&b<37)||Math.hypot(a-20.7,b-35.7)<2.5;
const spots=(zs,n,gap,fn)=>{const W=wallsOf(zs).filter(([x,z,dx,dz])=>{for(let a=-3;a<=3;a++)for(let d=0;d<=5;d++){const X=x+dz*a-dx*d,Y=z+dx*a-dz*d;if(!op(X,Y)||fl[I(X,Y)]!==fl[I(x,z)]||water[I(X,Y)]>-9)return false}return flatWall(x,z,dx,dz,2)});let k=0,guard=0;while(k<n&&guard++<4000&&W.length){const[x,z,dx,dz]=W[Q()*W.length|0],[a,b]=face(x,z,dx,dz);if(keep(a,b)||taken.some(t=>Math.hypot(t[0]-a,t[1]-b)<gap)||prims.some(p=>Math.hypot(p.x-a,p.z-b)<1.3&&p.y<2.2&&Math.max(p.hx,p.hz)>.08))continue;taken.push([a,b]);const yaw=Math.atan2(-dx,-dz);fn(local(a,b,yaw),fl[I(x,z)],yaw,k++,a,b)}};
const BEIGE=[.70,.64,.50],GREY=[.42,.43,.42],DARK=[.05,.05,.055];
const crt=(o,a,h,b)=>{o.b(a,h+.012,b,.13,.012,.12,M.plain,BEIGE);o.b(a,h+.04,b,.05,.03,.05,M.plain,BEIGE);o.b(a,h+.24,b+.03,.215,.18,.12,M.plain,BEIGE);o.b(a,h+.235,b-.14,.15,.13,.08,M.plain,BEIGE.map(v=>v*.92));o.b(a,h+.25,b+.148,.172,.137,.006,M.plain,[.03,.045,.04]);o.b(a+.16,h+.085,b+.152,.01,.006,.004,M.plain,[.1,.5,.12])};
const desk=(o,f,yaw,k,a,b)=>{o.b(0,f+.73,.40,.76,.018,.38,M.wood,[1.7,1.55,1.4]);for(const s of[-.72,.72])o.b(s,f+.355,.40,.018,.355,.35,M.metal);o.b(0,f+.45,.08,.70,.24,.01,M.metal);for(let d=0;d<3;d++){o.b(.50,f+.60-d*.21,.72,.19,.098,.012,M.plain,GREY);o.b(.50,f+.60-d*.21,.74,.05,.008,.009,M.metal,[1.3,1.3,1.3])}o.b(.50,f+.39,.42,.185,.31,.30,M.plain,GREY.map(v=>v*.8));crt(o,-.18,f+.748,.32);o.b(-.18,f+.762,.63,.22,.012,.075,M.plain,BEIGE);for(let r=0;r<4;r++)o.b(-.18,f+.777,.585+r*.03,.20,.005,.0115,M.plain,[.83,.8,.7]);o.c(.42,f+.795,.42,.04,.047,M.plain,[.7,.7,.66]);o.b(.36,f+.752,.62,.105,.004,.148,M.plain,[.93,.91,.84]);o.b(.52,f+.753,.55,.105,.004,.148,M.plain,[.9,.88,.8])};
const cabinet=(o,f)=>{o.b(0,f+.66,.31,.235,.66,.30,M.plain,GREY);for(let d=0;d<4;d++){o.b(0,f+.18+d*.32,.615,.215,.146,.012,M.plain,[.48,.49,.47]);o.b(0,f+.22+d*.32,.635,.05,.009,.012,M.metal,[1.4,1.4,1.4]);o.b(0,f+.27+d*.32,.630,.04,.016,.004,M.plain,[.85,.82,.7])}};
const cooler=(o,f)=>{o.b(0,f+.48,.19,.155,.48,.16,M.plain,[.82,.81,.74]);o.c(0,f+1.17,.19,.135,.17,M.plain,[.42,.62,.72]);o.c(0,f+.985,.19,.06,.025,M.plain,[.35,.5,.6]);o.c(0,f+1.35,.19,.12,.012,M.plain,[.45,.64,.74]);o.b(0,f+.62,.352,.10,.012,.03,M.plain,DARK);for(const s of[-.05,.05])o.b(s,f+.80,.362,.016,.03,.014,M.plain,s<0?[.12,.25,.6]:[.6,.12,.1])};
const vend=(o,f,yaw,k,a,b)=>{const t=[[.45,.05,.045],[.05,.16,.32],[.08,.25,.14]][k%3];o.b(0,f+.93,.40,.46,.93,.38,M.plain,t);o.b(-.10,f+1.08,.79,.31,.66,.008,M.plain,[.03,.035,.04]);o.b(.335,f+1.05,.795,.085,.42,.01,M.plain,[.12,.12,.12]);o.b(-.10,f+.26,.795,.26,.085,.01,M.plain,DARK);o.b(.335,f+1.18,.81,.055,.07,.006,M.plain,[.5,.62,.55]);for(let q=0;q<9;q++)o.b(.315+(q%3-1)*.032+.02,f+1.03-(q/3|0)*.035,.81,.012,.012,.006,M.plain,[.75,.74,.7]);for(let r=0;r<5;r++){o.b(-.10,f+.52+r*.25,.80,.30,.006,.018,M.metal);for(let c=0;c<6;c++)o.c(-.35+c*.10,f+.585+r*.25,.815,.030,.058,M.plain,pc0[(r*3+c+k)%6])}bulb(a+Math.sin(yaw)*1.15,f+1.25,b+Math.cos(yaw)*1.15,.10,[20,23,25],0,0)};
const pc0=[[.75,.1,.1],[.1,.35,.65],[.85,.6,.08],[.15,.5,.25],[.5,.15,.5],[.85,.85,.8]];
const rack=(o,f,yaw,k)=>{for(const s of[-1.15,1.15])for(const d of[.08,.62]){o.b(s,f+1.1,d,.022,1.1,.022,M.plain,[.12,.2,.42])}for(let r=0;r<4;r++){const h=f+.12+r*.62;o.b(0,h,.35,1.17,.016,.30,M.metal);o.b(0,h-.03,.06,1.15,.03,.012,M.plain,[.7,.32,.06]);o.b(0,h-.03,.64,1.15,.03,.012,M.plain,[.7,.32,.06]);if(r<3)for(let c=0;c<4;c++)if(Q()<.72){const w=.14+Q()*.10,hh=.10+Q()*.13;o.b(-.84+c*.56,h+.018+hh,.34+Q()*.05,w,hh,.17+Q()*.05,M.crate,[1.15,1.05,.9])}}};
const trash=(o,f)=>{o.c(0,f+.21,.22,.15,.21,M.metal);o.c(0,f+.425,.22,.158,.012,M.metal,[.7,.7,.7])};
spots([Z.lobby],11,9,(o,f,y,k,a,b)=>{desk(o,f,y,k,a,b);chair(a+Math.sin(y)*1.25-Math.cos(y)*.18,b+Math.cos(y)*1.25+Math.sin(y)*.18,y+Math.PI+Q()*.9-.45,[.13,.2,.27])});spots([Z.lobby],12,6,cabinet);spots([Z.lobby],6,7,cooler);spots([Z.lobby],8,5,trash);spots([Z.blackout],3,6,desk);spots([Z.blackout],3,4,cabinet);
spots([Z.lobby],2,20,vend);spots([Z.garage],2,20,vend);spots([Z.party],1,9,vend);spots([Z.garage],9,6,rack);spots([Z.pipes],4,14,rack);
// poolside: sunbeds and life rings
for(const[x,z]of[[66.2,9],[68.4,9],[70.6,9],[78,28.6],[80.2,28.6],[97.6,9],[97.6,24]]){const o=local(x,z,0);for(let k=0;k<11;k++)o.b(0,.33+(k>7?(k-7)*.055:0),-.82+k*.16,.31,.011,.066,M.plain,[.88,.92,.92]);for(const s of[-.32,.32]){o.b(s,.30,-.1,.018,.022,.88,M.plain,[.75,.8,.8]);for(const d of[-.78,.45])o.c(s,.14,d,.018,.14,M.plain,[.75,.8,.8])}o.b(0,.425,-.55,.29,.035,.17,M.plain,[.15,.5,.55])}
spots([Z.pools],5,12,(o,f,yaw,k,a,b)=>{const nx=Math.sin(yaw),nz=Math.cos(yaw);tori.push({x:a+nx*.07,y:f+1.35,z:b+nz*.07,R:.28,r:.062,nx,nz,m:M.plain});o.b(0,f+1.67,.03,.03,.03,.04,M.metal)});
// signs + emergency light
const exitSign=(x,z,dx,dz,y)=>{const[a,b]=face(x,z,dx,dz);box(a-dx*.04,y,b-dz*.04,dx?.04:.24,.11,dx?.24:.04,M.plain,[.12,.12,.12]);signs.push({p:[a-dx*.085,y,b-dz*.085],n:[-dx,-dz]});bulb(a-dx*.16,y,b-dz*.16,.09,[42,42,42],3,0)};
exitSign(15,126,-1,0,1.95);
for(const[zs,every]of[[[Z.lobby],400],[[Z.garage],260],[[Z.pipes],300],[[Z.blackout],150]]){let c=0;for(const[x,z,dx,dz]of wallsOf(zs))if(flatWall(x,z,dx,dz,1)&&++c%every==every/2)exitSign(x,z,dx,dz,2.05)}

// ───────── geometry + lightmap charts
const charts=[],quads=[];const tbl=new Int32Array(N*N*8).fill(-1);
const DIR=[[1,0],[-1,0],[0,1],[0,-1]];
for(let cz=0;cz<N;cz+=CH)for(let cx0=0;cx0<N;cx0+=CH){const ck=(cz/CH)*(N/CH)+cx0/CH;
  // floors + ceilings: greedy rectangles
  for(const up of[0,1]){const done=new Set();for(let z=cz;z<cz+CH;z++)for(let x=cx0;x<cx0+CH;x++){const i=I(x,z);if(solid[i]||done.has(i))continue;
    const Y=up?ce:fl,mm=up?mc:mf,same=(a,b)=>{const j=I(a,b);return!solid[j]&&!done.has(j)&&Y[j]===Y[i]&&mm[j]===mm[i]&&water[j]===water[i]};
    let w=1;while(x+w<cx0+CH&&same(x+w,z))w++;let h=1;o:while(z+h<cz+CH){for(let k=0;k<w;k++)if(!same(x+k,z+h))break o;h++}
    for(let b=0;b<h;b++)for(let a=0;a<w;a++)done.add(I(x+a,z+b));
    quads.push({ck,k:up?1:0,m:mm[i],x0:x*S,x1:(x+w)*S,z0:z*S,z1:(z+h)*S,y:Y[i],w:water[i]})}}
  for(let d=0;d<4;d++){const[dx,dz]=DIR[d];for(let line=0;line<CH;line++)for(const slot of[0,1]){let cur=null;for(let t=0;t<=CH;t++){let key=null,o=null;
    if(t<CH){const x=dx?cx0+line:cx0+t,z=dx?cz+t:cz+line,i=I(x,z);if(!solid[i]){const X=x+dx,Q=z+dz,ob=op(X,Q),j=ob?I(X,Q):-1;let y0,y1;
      if(!slot){y0=fl[i];y1=ob?Math.min(fl[j],ce[i]):ce[i]}else{y0=ob?Math.max(ce[j],fl[i]):9;y1=ob?ce[i]:9}
      if(y1>y0+.01){o={x,z,i,y0,y1,m:mw[i],f:fl[i],w:water[i]};key=[y0,y1,o.m,o.f,o.w].join()}}}
    if(cur&&cur.key!==key){const{o:a,n}=cur;const c={d,slot,pl:dx?(a.x+(dx>0?1:0))*S:(a.z+(dz>0?1:0))*S,u0:(dx?a.z:a.x)*S,len:n*S,y0:a.y0,y1:a.y1,m:a.m,f:a.f,ck,w:Math.round(n*S*D),h:Math.ceil((a.y1-a.y0)*D-1e-6),wa:a.w};
      for(let k=0;k<n;k++)tbl[I(dx?a.x:a.x+k,dx?a.z+k:a.z)*8+d*2+slot]=charts.length;charts.push(c);cur=null}
    if(key&&cur)cur.n++;else if(key)cur={key,o,n:1}}}}}
// shelf-pack wall charts under the two 1920 px floor/ceiling maps
const PAD=2,ord=charts.map((_,i)=>i).sort((a,b)=>charts[b].h-charts[a].h||charts[b].w-charts[a].w);let px=0,py=N*S*D,sh=0;
for(const i of ord){const c=charts[i];if(px+c.w+2*PAD>LM){px=0;py+=sh;sh=0}if(!sh)sh=c.h+2*PAD;c.px=px+PAD;c.py=py+PAD;px+=c.w+2*PAD}
const used2=py+sh;if(used2>LM)throw Error('lightmap overflow '+used2);

// ───────── vertices
const V=[],T=[];// world: pos3 nrm3 uv2 lm2 h1 mat1  = 12 floats
const chunkQ=Array.from({length:(N/CH)**2},()=>[]);
const E=.0015;
const quad=(ck,p,n,uv,lm,h,m)=>chunkQ[ck].push({p,n,uv,lm,h,m});
for(const q of quads){const{x0,x1,z0,z1,y}=q,ox=q.k?N*S*D:0,P4=[[x0-E,z0-E],[x1+E,z0-E],[x1+E,z1+E],[x0-E,z1+E]];const pp=q.k?P4:[...P4].reverse();
  quad(q.ck,pp.map(([a,b])=>[a,y,b]),[0,q.k?-1:1,0],pp,pp.map(([a,b])=>[(ox+a*D)/LM,b*D/LM]),[0,0,0,0].map(()=>q.k?99:-1),q.m)}
for(const c of charts){const[dx,dz]=DIR[c.d],a0=c.u0-E,a1=c.u0+c.len+E,b0=c.y0-E,b1=c.y1+E;let P=[[a0,b0],[a1,b0],[a1,b1],[a0,b1]];const n=[-dx,0,-dz];
  const pos=([u,y])=>dx?[c.pl,y,u]:[u,y,c.pl];const A3=pos(P[0]),B=pos(P[1]),C=pos(P[2]);const e1=B.map((v,i)=>v-A3[i]),e2=C.map((v,i)=>v-A3[i]);const cr=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]];
  if(cr[0]*n[0]+cr[2]*n[2]<0)P=[...P].reverse();
  const flip=(dx>0||dz<0)?1:-1; // texture u runs left to right as seen from inside
  quad(c.ck,P.map(pos),n,P.map(([u,y])=>[u*(dx?flip:-flip*-1),y]),P.map(([u,y])=>[(c.px+(u-c.u0)*D)/LM,(c.py+(y-c.y0)*D)/LM]),P.map(([,y])=>c.slot?y-c.f+50:y-c.f),c.m)}
const chunks=[];const wv=[],wi=[];const SHINY=new Set([M.pooltile,M.concfloor,M.checker,M.plain]);
for(let ck=0;ck<chunkQ.length;ck++){const groups=[chunkQ[ck].filter(q=>!(SHINY.has(q.m)&&q.n[1]>0)),chunkQ[ck].filter(q=>SHINY.has(q.m)&&q.n[1]>0)];const r=[];
  for(const g of groups){const s=wi.length;for(const q of g){const b=wv.length/12;for(let k=0;k<4;k++)wv.push(...q.p[k],...q.n,...q.uv[k],...q.lm[k],q.h[k],q.m);wi.push(b,b+1,b+2,b,b+2,b+3)}r.push(s,wi.length-s)}
  chunks.push(r)}
// water quads
const wq=[];for(let z=0;z<N;z++)for(let x=0;x<N;){const w=water[I(x,z)];if(solid[I(x,z)]||w<-9){x++;continue}let k=1;while(x+k<N&&!solid[I(x+k,z)]&&water[I(x+k,z)]===w&&k<40)k++;wq.push([x*S,(x+k)*S,z*S,(z+1)*S,w]);x+=k}
// merge water rows
for(let i=0;i<wq.length;i++)for(let j=i+1;j<wq.length;j++)if(wq[j][0]===wq[i][0]&&wq[j][1]===wq[i][1]&&wq[j][2]===wq[i][3]&&wq[j][4]===wq[i][4]&&wq[j][3]-wq[i][2]<20){wq[i][3]=wq[j][3];wq.splice(j,1);j=i}

// ───────── prop meshes (light is baked per vertex)
const pv=[],pi=[],pChunk=[];// pos3 nrm3 uv2 mat1 tint3 = 12
const propsByChunk=chunkQ.map(()=>[]);
for(const p of prims)propsByChunk[Math.min(11,p.z/10|0)*12+Math.min(11,p.x/10|0)].push(p);
for(const t of tori)propsByChunk[Math.min(11,t.z/10|0)*12+Math.min(11,t.x/10|0)].push({tor:t});
for(const a of arches)propsByChunk[Math.min(11,a.z0*S/10|0)*12+Math.min(11,a.x0*S/10|0)].push({arch:a});
const pushGrid=(nu,nv,f,m,tint)=>{const b=pv.length/12;for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const{p,n,uv}=f(i/nu,j/nv);pv.push(...p,...n,...uv,m,...tint)}
  const g=(i)=>pv.slice((b+i)*12,(b+i)*12+6);const mid=(nv>>1)*(nu+1)+(nu>>1);const a=g(mid),q=g(mid+1),r=g(mid+nu+2);const e1=[0,1,2].map(k=>q[k]-a[k]),e2=[0,1,2].map(k=>r[k]-a[k]);const c=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]],ok=c[0]*a[3]+c[1]*a[4]+c[2]*a[5]>=0;
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const s=b+j*(nu+1)+i,t=s+nu+1;ok?pi.push(s,s+1,t+1,s,t+1,t):pi.push(s,t+1,s+1,s,t,t+1)}};
const TAU=Math.PI*2;
for(let ck=0;ck<propsByChunk.length;ck++){const s0=pi.length;for(const p of propsByChunk[ck]){
  if(p.arch){const{x0,z0,x1,z1,ax}=p.arch,W=(ax?x1-x0+1:z1-z0+1)*S,r=W/2,top=3,a0=(ax?x0:z0)*S,b0=(ax?z0:x0)*S,b1=(ax?z1+1:x1+1)*S,sp=top-r;const P3=(u,y,w)=>ax?[u,y,w]:[w,y,u],N3=(a,y,b)=>ax?[a,y,b]:[b,y,a];
    for(const[w,sg]of[[b0+.002,-1],[b1-.002,1]])pushGrid(24,3,(i,j)=>{const t=Math.PI*(1-i),u=a0+r+Math.cos(t)*r,y0=sp+Math.sin(t)*r,y=y0+(top-y0)*j;return{p:P3(u,y,w),n:N3(0,0,sg),uv:[u,y]}},M.pooltile,[1,1,1]);
    pushGrid(24,4,(i,j)=>{const t=Math.PI*(1-i);return{p:P3(a0+r+Math.cos(t)*r,sp+Math.sin(t)*r,b0+(b1-b0)*j),n:N3(-Math.cos(t),-Math.sin(t),0),uv:[b0+(b1-b0)*j,r*t]}},M.pooltile,[1,1,1]);continue}
  if(p.tor){const t=p.tor;for(let k=0;k<8;k++)pushGrid(5,12,(i,j)=>{const a=(k+i)/8*TAU,b=j*TAU,cx=Math.cos(a),cy=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),u=(t.R+t.r*cb);return{p:[t.x+t.nz*cx*u+t.nx*sb*t.r,t.y+cy*u,t.z-t.nx*cx*u+t.nz*sb*t.r],n:[t.nz*cx*cb+t.nx*sb,cy*cb,-t.nx*cx*cb+t.nz*sb],uv:[a*.3,b*.06]}},t.m,k%2?[.85,.12,.08]:[.95,.94,.9]);continue}
  const{x,y,z,hx,hy,hz,m,tint}=p;
  if(p.t==0&&Math.min(hx,hy,hz)>=.0115&&Math.max(hx,hy,hz)>.045&&m!=M.concwall){const c=Math.cos(p.yaw),s=Math.sin(p.yaw),H=[hx,hy,hz],bv=Math.min(m==M.crate?.016:.011,.42*Math.min(...H));const line=(h)=>{const n=h<.35?1:Math.min(8,Math.ceil(h*2/.4)),o=[-h];for(let k=0;k<=n;k++)o.push(-(h-bv)+2*(h-bv)*k/n);o.push(h);return o};
    for(let a=0;a<3;a++)for(const sg of[-1,1]){const u=a==0?2:0,v=a==1?2:1,U=line(H[u]),W=line(H[v]);pushGrid(U.length-1,W.length-1,(i,j)=>{const l=[0,0,0];l[a]=sg*H[a];l[u]=U[Math.round(i*(U.length-1))];l[v]=W[Math.round(j*(W.length-1))];const q=l.map((e,k)=>Math.max(-(H[k]-bv),Math.min(H[k]-bv,e)));const n=l.map((e,k)=>e-q[k]),L=Math.hypot(...n),e=n.map((w,k)=>q[k]+w/L*bv),N=n.map(w=>w/L);return{p:[x+e[0]*c+e[2]*s,y+e[1],z-e[0]*s+e[2]*c],n:[N[0]*c+N[2]*s,N[1],-N[0]*s+N[2]*c],uv:[l[u]+(m==M.crate?H[u]:0),l[v]]}},m,tint)}}
  else if(p.t==0){const c=Math.cos(p.yaw),s=Math.sin(p.yaw),H=[hx,hy,hz];const tall=m==M.wood;for(let a=0;a<3;a++)for(const sg of[-1,1]){const u=a==0?2:0,v=a==1?2:1;const small=Math.max(H[u],H[v])<.08;
      pushGrid(small?1:Math.min(8,Math.ceil(H[u]*2/.28)),small?1:Math.min(10,Math.ceil(H[v]*2/.28)),(i,j)=>{const l=[0,0,0],n=[0,0,0];l[a]=sg*H[a];n[a]=sg;l[u]=(i*2-1)*H[u];l[v]=(j*2-1)*H[v];return{p:[x+l[0]*c+l[2]*s,y+l[1],z-l[0]*s+l[2]*c],n:[n[0]*c+n[2]*s,n[1],-n[0]*s+n[2]*c],uv:[l[u]+(m==M.crate?H[u]:0),l[v]]}},m,tint)}}
  else if(p.t<4){const r=hx,L=hy,ax=p.t-1,sg=r<.03?6:r<.15?12:r<.5?22:36;const O=(a,b,h)=>ax==0?[a,h,b]:ax==1?[h,a,b]:[a,b,h],at=o=>[x+o[0],y+o[1],z+o[2]];
      pushGrid(sg,Math.max(1,Math.min(140,Math.ceil(L*2/(r<.01?1:.4)))),(i,j)=>{const a=i*TAU;return{p:at(O(Math.cos(a)*r,Math.sin(a)*r,(j*2-1)*L)),n:O(Math.cos(a),Math.sin(a),0),uv:[Math.round(i*sg)/sg*Math.max(1,Math.round(TAU*r*5))/5,(j*2-1)*L]}},m,tint);
      if(r>.015)for(const e of[-1,1])pushGrid(sg,r>.4?3:1,(i,j)=>{const a=i*TAU,q=Math.max(j,.001)*r;return{p:at(O(Math.cos(a)*q,Math.sin(a)*q,e*L)),n:O(0,0,e),uv:[Math.cos(a)*q,Math.sin(a)*q]}},m,tint)}
  else pushGrid(hx<.05?10:20,hx<.05?6:12,(i,j)=>{const a=i*TAU,b=(j-.5)*Math.PI*.999,cb=Math.cos(b),n=[Math.cos(a)*cb/hx,Math.sin(b)/hy,Math.sin(a)*cb/hz],l=Math.hypot(...n);return{p:[x+Math.cos(a)*cb*hx,y+Math.sin(b)*hy,z+Math.sin(a)*cb*hz],n:n.map(v=>v/l),uv:[i*TAU*hx,b*hy]}},m,tint)}
  pChunk.push([s0,pi.length-s0])}

// ───────── collision at 0.25 m from props
const B2=N*2,block=new Uint8Array(B2*B2);
for(const p of prims){let hx=p.hx,hy=p.hy,hz=p.hz;if(p.t==2){hx=p.hy;hy=p.hx}else if(p.t==3){hz=p.hy;hy=p.hx}if(p.t==0&&p.yaw){const c=Math.abs(Math.cos(p.yaw)),s=Math.abs(Math.sin(p.yaw));[hx,hz]=[hx*c+hz*s,hx*s+hz*c]}
  if(Math.min(hx,hz)<.045&&Math.max(hx,hz)<.6)continue;if(p.t==4&&hx<.25)continue;const f=op(p.x/S|0,p.z/S|0)?fl[I(p.x/S|0,p.z/S|0)]:0;if(p.y+hy<f+.3||p.y-hy>f+1.85)continue;
  for(let z=Math.floor((p.z-hz)*4+.3);z<=Math.floor((p.z+hz)*4-.3);z++)for(let x=Math.floor((p.x-hx)*4+.3);x<=Math.floor((p.x+hx)*4-.3);x++)if(x>=0&&z>=0&&x<B2&&z<B2)block[z*B2+x]=1}
// solid shapes for hand and body contact in VR: [type, x, y, z, hx, hy, hz, yaw], and arches [9, axis, u0, w0, w1, radius, spring height]
const shapes=prims.filter(p=>!(p.t<4&&p.hx<.02&&p.hz<.02)&&Math.max(p.hx,p.hy,p.hz)>.1&&!(p.t>0&&p.t<4&&p.hx<.02)).map(p=>[p.t,p.x,p.y,p.z,p.hx,p.hy,p.hz,p.yaw].map(v=>+v.toFixed(3)));
for(const{x0,z0,x1,z1,ax}of arches){const r=(ax?x1-x0+1:z1-z0+1)*S/2;shapes.push([9,ax,(ax?x0:z0)*S,(ax?z0:x0)*S,(ax?z1+1:x1+1)*S,r,3-r])}
fs.writeFileSync('assets/shapes.json',JSON.stringify(shapes));
// ───────── walk graph, points of interest, tour
const walk=(x,z)=>op(x,z)&&!block[(z*2)*B2+x*2]&&!block[(z*2+1)*B2+x*2+1]&&!block[(z*2)*B2+x*2+1]&&!block[(z*2+1)*B2+x*2]&&fl[I(x,z)]>-1.4&&ce[I(x,z)]-fl[I(x,z)]>1.95;
const clear=A(Uint8Array);for(let z=1;z<N-1;z++)for(let x=1;x<N-1;x++){let c=0;for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++)if(!walk(x+a,z+b))c++;clear[I(x,z)]=c}
const path=(a,b,wet=true)=>{const D0=A(Float32Array,1e9),pr=A(Int32Array,-1),s=I(...a),g=I(...b);D0[s]=0;const bk=[[s]];for(let c=0;c<bk.length;c++)for(const i of bk[c]||[]){if((D0[i]*2|0)!==c)continue;if(i===g){const o=[];for(let k=g;k>=0;k=pr[k])o.push([k%N,k/N|0]);return o.reverse()}const x=i%N,z=i/N|0;
  for(const[dx,dz]of DIR){const X=x+dx,Q=z+dz;if(X<1||Q<1||X>N-2||Q>N-2||!walk(X,Q))continue;const j=I(X,Q);if(Math.abs(fl[j]-fl[i])>.4)continue;const d=D0[i]+1+clear[j]*.5+(water[j]>-9?wet?4:999:0)+(fl[j]>.6&&zone[j]==0?30:0);if(d<D0[j]){D0[j]=d;pr[j]=i;(bk[d*2|0]??=[]).push(j)}}}return null};
const poi=[['Level 0','The Lobby',[41,71],2.6],['The Atrium','Stairs to nowhere',[60,71],0],['Poolrooms','Hall of columns',[134,33],-1.57],['The Deep Canal','Do not swim',[207,10],3.5],['The Garage','Level 1',[139,146],-1.2],['Pipeworks','Level 2',[112,218],-1.57],['The Hotel','Vacancy',[31,150],3.14],['The Party','Everyone left',[73,172],-1.57],['The Blackout','Find the exit',[34,108],2.2],['The Exit','You made it?',[12,128],1.57]].map(([name,sub,c,yaw])=>{let best=null,bd=1e9;for(let z=c[1]-4;z<=c[1]+4;z++)for(let x=c[0]-4;x<=c[0]+4;x++)if(walk(x,z)){const d=Math.hypot(x-c[0],z-c[1])+clear[I(x,z)]*.4;if(d<bd){bd=d;best=[x,z]}}return{name,sub,cell:best,yaw,p:[(best[0]+.5)*S,fl[I(...best)],(best[1]+.5)*S]}});
const near=c=>{for(let r=0;r<9;r++)for(let b=-r;b<=r;b++)for(let a=-r;a<=r;a++)if(walk(c[0]+a,c[1]+b))return[c[0]+a,c[1]+b]};
const stops=[poi[0].cell,[29,28],[17,62],[41,59],[60,60],[59,71],[94,62],[112,31],[134,31],[164,12],[201,20],[208,38],[230,38],[230,64],[208,64],[201,88],[186,76],[161,84],[161,104],[161,122],[150,146],[207,122],[200,170],[181,200],[182,207],[130,217],[88,218],[62,215],[32,204],[31,172],[63,171],[75,172],[92,164],[92,177],[72,171],[32,172],[31,140],[26,116],[16,128],[8,128]].map(near);
let tour=[],bad=[];for(let i=0;i+1<stops.length;i++){const s=path(stops[i],stops[i+1],i<16);if(!s){bad.push([stops[i],stops[i+1]]);continue}tour.push(...(i?s.slice(1):s))}
for(const p of poi)if(!path(poi[0].cell,p.cell))bad.push(['poi',p.name]);
if(bad.length)console.log('UNREACHABLE',JSON.stringify(bad));
let tp=tour.map(([x,z])=>[(x+.5)*S,Math.max(fl[I(x,z)],-.36),(z+.5)*S]);
for(let k=0;k<14;k++)tp=tp.map((p,i)=>i&&i<tp.length-1?p.map((v,a)=>(tp[i-1][a]+2*v+tp[i+1][a])/4):p);
const reach=(()=>{let n=0,t=0;const seen=A(Uint8Array),st=[I(...poi[0].cell)];seen[st[0]]=1;while(st.length){const i=st.pop();n++;const x=i%N,z=i/N|0;for(const[dx,dz]of DIR){const j=I(x+dx,z+dz);if(!seen[j]&&walk(x+dx,z+dz)&&fl[j]-fl[i]<.4){seen[j]=1;st.push(j)}}}for(let z=0;z<N;z++)for(let x=0;x<N;x++)if(walk(x,z))t++;return[n,t]})();

// ───────── write
const f32=a=>Buffer.from(new Float32Array(a).buffer),i32=a=>Buffer.from(new Int32Array(a).buffer);
const alb=Object.values(JSON.parse(fs.readFileSync('build/albedo.json','utf8')));
fs.writeFileSync('build/bake_in.bin',Buffer.concat([i32([N,LM,D,charts.length,lights.length,prims.length,pv.length/12,CH]),f32(alb.flat()),Buffer.from(solid),Buffer.from(mf),Buffer.from(mw),Buffer.from(mc),Buffer.from(lampCell),Buffer.from(fl.buffer),Buffer.from(ce.buffer),i32(tbl),
  ...charts.map(c=>f32([c.d,c.pl,c.u0,c.len,c.y0,c.y1,c.px,c.py,c.w,c.h,c.m,0])),...lights.map(l=>f32([l.t,l.x,l.y,l.z,l.hx,l.hz,...l.c,l.g])),
  ...prims.map(p=>f32([p.t,p.x,p.y,p.z,p.hx,p.hy,p.hz,p.yaw,...p.tint.map((v,k)=>Math.min(.92,v*alb[p.m][k]))])),f32(pv)]));
// runtime binary: world pos f32x3 | nrm i8x4 | uv f32x2 | lm f32x2 | h f32 | mat  -> kept simple as floats, gzip handles it
const bin=[],meta={N,S,CH,LM,mats:Object.keys(M),zones:Object.keys(Z),off:{}};let o=0;const put=(n,b)=>{const pad=(4-b.length%4)%4;meta.off[n]=[o,b.length];bin.push(b,Buffer.alloc(pad));o+=b.length+pad};
const split=(a,st,cols)=>{const n=a.length/st,r=new Float32Array(n*cols.length);for(let i=0;i<n;i++)cols.forEach((c,k)=>r[i*cols.length+k]=a[i*st+c]);return Buffer.from(r.buffer)};
const i8=(a,st,cols)=>{const n=a.length/st,r=new Int8Array(n*4);for(let i=0;i<n;i++)cols.forEach((c,k)=>r[i*4+k]=Math.round(a[i*st+c]*127));return Buffer.from(r.buffer)};
put('wPos',split(wv,12,[0,1,2]));put('wNrm',i8(wv,12,[3,4,5]));put('wUv',split(wv,12,[6,7]));put('wLm',split(wv,12,[8,9]));put('wHM',split(wv,12,[10,11]));put('wIdx',Buffer.from(new Uint32Array(wi).buffer));
put('pPos',split(pv,12,[0,1,2]));put('pNrm',i8(pv,12,[3,4,5]));put('pUv',split(pv,12,[6,7]));put('pMT',split(pv,12,[8,9,10,11]));put('pIdx',Buffer.from(new Uint32Array(pi).buffer));
put('solid',Buffer.from(solid));put('floor',Buffer.from(fl.buffer));put('ceil',Buffer.from(ce.buffer));put('mats3',Buffer.from(Uint8Array.from({length:N*N*4},(_,i)=>[mf,mw,mc,lampCell][i%4][i>>2])));put('zone',Buffer.from(zone));put('water',Buffer.from(water.buffer));put('block',Buffer.from(block));put('tour',f32(tp.flat()));
Object.assign(meta,{chunks,pChunk,lights:lights.map(l=>({...l,x:+l.x.toFixed(3),z:+l.z.toFixed(3)})),signs,waterQuads:wq,poi:poi.map(({cell,...p})=>p),albedo:alb});
fs.writeFileSync('assets/world.bin',Buffer.concat(bin));fs.writeFileSync('assets/world.json',JSON.stringify(meta));
// overview picture
const pc2=[[205,181,98],[90,80,50],[150,215,220],[140,140,140],[170,90,50],[130,30,40],[230,150,190],[255,255,255]];let ppm=Buffer.alloc(N*N*3);for(let i=0;i<N*N;i++){const c=solid[i]?[20,20,24]:water[i]>-9?[40,140,190]:lampCell[i]?[255,250,210]:pc2[zone[i]];for(let k=0;k<3;k++)ppm[i*3+k]=c[k]}for(const[x,z]of tour){const i=I(x,z)*3;ppm[i]=255;ppm[i+1]=40;ppm[i+2]=40}
fs.writeFileSync('/tmp/map.ppm',Buffer.concat([Buffer.from(`P6 ${N} ${N} 255\n`),ppm]));
console.log({charts:charts.length,atlasRows:used2,wallM2:charts.reduce((s,c)=>s+c.len*(c.y1-c.y0),0)|0,worldTris:wi.length/3,propTris:pi.length/3,propVerts:pv.length/12,prims:prims.length,lights:lights.length,signs:signs.length,water:wq.length,reach,tourM:tour.length*S,bin:o});
