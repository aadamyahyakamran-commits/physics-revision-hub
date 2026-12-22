// Offline generator for the Skyfront archipelago. gcc -O3 -march=native -ffast-math terrain.c -o t -lm && ./t
// Writes height.raw (uint16, HN*HN) and lit.raw (RGB8, CN*CN): eroded terrain with baked sun, shadows and AO.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define N 3072
#define SIZE 36000.f
#define HN 1024
#define CELL (SIZE/N)
static float *H,*F,*SH,*AO; static inline int I(int x,int y){return y*N+x;}
static unsigned rs=1234567; static inline float rnd(){rs^=rs<<13;rs^=rs>>17;rs^=rs<<5;return (rs&0xffffff)/16777216.f;}
static inline float clampf(float v,float a,float b){return v<a?a:v>b?b:v;} static inline float ss(float a,float b,float x){x=clampf((x-a)/(b-a),0,1);return x*x*(3-2*x);} static inline float mixf(float a,float b,float t){return a+(b-a)*t;}
static inline unsigned hsh(int x,int y,int s){unsigned h=x*374761393u+y*668265263u+s*2246822519u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
static inline float g2(int ix,int iy,int s,float dx,float dy){unsigned h=hsh(ix,iy,s);float a=(h&4095)*(6.2831853f/4096);return cosf(a)*dx+sinf(a)*dy;}
static float perlin(float x,float y,int s){int ix=floorf(x),iy=floorf(y);float fx=x-ix,fy=y-iy;float u=fx*fx*fx*(fx*(fx*6-15)+10),v=fy*fy*fy*(fy*(fy*6-15)+10);
 return 1.5f*mixf(mixf(g2(ix,iy,s,fx,fy),g2(ix+1,iy,s,fx-1,fy),u),mixf(g2(ix,iy+1,s,fx,fy-1),g2(ix+1,iy+1,s,fx-1,fy-1),u),v);}
static float fbm(float x,float y,int o,int s){float a=.5f,r=0;for(int i=0;i<o;i++){r+=a*perlin(x,y,s+i);x*=2.03f;y*=2.03f;a*=.5f;}return r;}
static float ridged(float x,float y,int o,int s){float a=.5f,r=0,w=1;for(int i=0;i<o;i++){float n=1-fabsf(perlin(x,y,s+i));n*=n*w;w=clampf(n*1.8f,0,1);r+=a*n;x*=2.07f;y*=2.07f;a*=.5f;}return r;}
static const float ISL[][4]={{-11500,1500,5200,1000},{-9000,-7000,3000,620},{-13500,9500,2600,420},{11500,-1500,5200,1000},{9000,7000,3000,620},{13500,-9500,2600,420},{0,0,6200,2350},{-2500,10500,2400,800},{2500,-10500,2400,800},{6000,13500,1400,320},{-6000,-13500,1400,320},{-5200,5600,900,240},{5200,-5600,900,240},{-16200,-2500,1000,200},{16200,2500,1000,200}};
static const float BAS[][3]={{-12200,2600,.0f},{-9300,-6300,.6f},{-10600,-1200,1.2f},{12200,-2600,.0f},{9300,6300,.6f},{10600,1200,1.2f}};
#define NI 15
static float raw(float x,float z){
  float wx=fbm(x*.00016f,z*.00016f,4,11)*2600+fbm(x*.0009f,z*.0009f,3,15)*420, wz=fbm(x*.00016f+9,z*.00016f-4,4,21)*2600+fbm(x*.0009f-3,z*.0009f+8,3,25)*420;
  float X=x+wx*.8f,Z=z+wz*.8f,m=0,pk=0,tw=0;
  for(int i=0;i<NI;i++){float dx=X-ISL[i][0],dz=Z-ISL[i][1],d2=(dx*dx+dz*dz)/(ISL[i][2]*ISL[i][2]);float w=expf(-d2*2.2f);if(w>m)m=w;float q=w*w;pk+=q*ISL[i][3];tw+=q;}
  pk/=tw+1e-6f; float c=m-.2f+fbm(x*.00042f,z*.00042f,5,31)*.34f+fbm(x*.0022f,z*.0022f,4,35)*.05f; float bf=1;for(int i=0;i<6;i++){float dx=x-BAS[i][0],dz=z-BAS[i][1];float d=sqrtf(dx*dx+dz*dz);bf=fminf(bf,ss(1000,3400,d));if(d<1700)c=fmaxf(c,.3f*(1-ss(900,1700,d)));}
  if(c<=0)return fmaxf(-120,c*620);
  float land=ss(0,.42f,c),r=ridged(X*.00026f,Z*.00026f,7,41),hl=fbm(x*.0005f,z*.0005f,5,51)*.5f+.5f;
  float mt=powf(ss(.12f,.95f,m),1.25f); 
  return ss(0,.05f,c)*(4+land*(18+hl*150))+pk*mt*powf(r,1.35f)*1.25f*ss(.05f,.4f,c)*bf;
}
static void erode(int drops){
  enum{R=3};static float bw[64];static int bx[64],by[64];int nb=0;float sw=0;for(int y=-R;y<=R;y++)for(int x=-R;x<=R;x++){float d=sqrtf(x*x+y*y);if(d<R){bx[nb]=x;by[nb]=y;bw[nb]=R-d;sw+=R-d;nb++;}}for(int i=0;i<nb;i++)bw[i]/=sw;
  for(int k=0;k<drops;k++){float px=4+rnd()*(N-9),py=4+rnd()*(N-9);if(H[I(px,py)]<2)continue;float dx=0,dy=0,sp=1,wat=1,sed=0;
    for(int s=0;s<64;s++){int nx=px,ny=py;float u=px-nx,v=py-ny;int i=I(nx,ny);float a=H[i],b=H[i+1],c=H[i+N],d=H[i+N+1];float gx=((b-a)*(1-v)+(d-c)*v)/CELL,gy=((c-a)*(1-u)+(d-b)*u)/CELL,h=a*(1-u)*(1-v)+b*u*(1-v)+c*(1-u)*v+d*u*v;
      dx=dx*.06f-gx*.94f;dy=dy*.06f-gy*.94f;float l=sqrtf(dx*dx+dy*dy);if(l<1e-5f)break;dx/=l;dy/=l;px+=dx;py+=dy;if(px<4||py<4||px>=N-5||py>=N-5)break;
      int mx=px,my=py;float u2=px-mx,v2=py-my;int j=I(mx,my);float nh=H[j]*(1-u2)*(1-v2)+H[j+1]*u2*(1-v2)+H[j+N]*(1-u2)*v2+H[j+N+1]*u2*v2,dh=nh-h;
      F[i]+=wat;if(nh<-4)break;float cap=fmaxf(-dh/CELL*sp*wat*9.f,.02f);
      if(sed>cap||dh>0){float dep=dh>0?fminf(dh,sed):(sed-cap)*.3f;sed-=dep;H[i]+=dep*(1-u)*(1-v);H[i+1]+=dep*u*(1-v);H[i+N]+=dep*(1-u)*v;H[i+N+1]+=dep*u*v;}
      else{float er=fminf((cap-sed)*.3f,-dh);for(int q=0;q<nb;q++)H[I(nx+bx[q],ny+by[q])]-=er*bw[q];sed+=er;}
      sp=sqrtf(fmaxf(0,sp*sp-dh*.35f));if(sp>7)sp=7;wat*=.985f;}
  }
}
static void thermal(int it){float *T=malloc(sizeof(float)*N*N);for(int k=0;k<it;k++){memcpy(T,H,sizeof(float)*N*N);for(int y=1;y<N-1;y++)for(int x=1;x<N-1;x++){int i=I(x,y);if(H[i]<0)continue;float h=H[i],s=0;const int o[4]={1,-1,N,-N};for(int q=0;q<4;q++){float d=h-H[i+o[q]],t=CELL*1.15f;if(d>t)s-=(d-t)*.12f;else if(d<-t)s+=(-d-t)*.12f;}T[i]=h+s;}memcpy(H,T,sizeof(float)*N*N);}free(T);}
static float at(float fx,float fy){fx=clampf(fx,0,N-1.001f);fy=clampf(fy,0,N-1.001f);int x=fx,y=fy;float u=fx-x,v=fy-y;int i=I(x,y);int r=x<N-1?1:0,d=y<N-1?N:0;return mixf(mixf(H[i],H[i+r],u),mixf(H[i+d],H[i+d+r],u),v);}
static float blurAt(float *B,int M,float x,float y){x=clampf(x,0,M-1.001f);y=clampf(y,0,M-1.001f);int a=x,b=y;float u=x-a,v=y-b;return mixf(mixf(B[b*M+a],B[b*M+a+1],u),mixf(B[(b+1)*M+a],B[(b+1)*M+a+1],u),v);}
typedef struct{float r,g,b;}C3; static C3 mx(C3 a,C3 b,float t){t=clampf(t,0,1);C3 c={mixf(a.r,b.r,t),mixf(a.g,b.g,t),mixf(a.b,b.b,t)};return c;}
static float vor(float x,float y,int s,unsigned *id,float *e){int ix=floorf(x),iy=floorf(y);float b=9,b2=9;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){unsigned h=hsh(ix+i,iy+j,s);float px=ix+i+(h&1023)/1023.f,py=iy+j+((h>>10)&1023)/1023.f;float d=(px-x)*(px-x)+(py-y)*(py-y);if(d<b){b2=b;b=d;*id=h;}else if(d<b2)b2=d;}*e=sqrtf(b2)-sqrtf(b);return sqrtf(b);}
int main(){
  H=malloc(sizeof(float)*N*N);F=calloc(N*N,sizeof(float));SH=malloc(sizeof(float)*N*N);AO=malloc(sizeof(float)*N*N);
  #pragma omp parallel for schedule(dynamic,16)
  for(int y=0;y<N;y++)for(int x=0;x<N;x++)H[I(x,y)]=raw((x+.5f)*CELL-SIZE/2,(y+.5f)*CELL-SIZE/2);
  erode(5200000);thermal(10);
  // airfields: flatten, then runway paint later
  for(int b=0;b<6;b++)for(int y=0;y<N;y++)for(int x=0;x<N;x++){float wx=(x+.5f)*CELL-SIZE/2-BAS[b][0],wz=(y+.5f)*CELL-SIZE/2-BAS[b][1],d=sqrtf(wx*wx+wz*wz);if(d<1500){float k=ss(540,1500,d);H[I(x,y)]=mixf(40,H[I(x,y)],k);}}
  // edge of the map sinks to deep water
  for(int y=0;y<N;y++)for(int x=0;x<N;x++){float e=fminf(fminf(x,N-1-x),fminf(y,N-1-y))*CELL;if(e<1500)H[I(x,y)]=mixf(-120,H[I(x,y)],ss(0,1500,e));}
  float sx=-.75f,sy=.44f,sz=-.5f,sl=sqrtf(sx*sx+sy*sy+sz*sz);sx/=sl;sy/=sl;sz/=sl;float hl=sqrtf(sx*sx+sz*sz),ux=sx/hl,uz=sz/hl,tn=sy/hl;
  #pragma omp parallel for schedule(dynamic,16)
  for(int y=0;y<N;y++)for(int x=0;x<N;x++){float h=fmaxf(H[I(x,y)],0),s=1;for(float t=1.5f;t<420;t*=1.045f,t+=.35f){float px=x+ux*t,py=y+uz*t;if(px<0||py<0||px>=N-1||py>=N-1)break;float ray=h+1.5f+tn*t*CELL;if(ray>2700)break;float d=ray-at(px,py);float p=d/(t*CELL*.028f+2.5f);if(p<s)s=p;if(s<=-1)break;}SH[I(x,y)]=ss(-1,1,s);}
  #pragma omp parallel for schedule(dynamic,16)
  for(int y=0;y<N;y++)for(int x=0;x<N;x++){float h=fmaxf(H[I(x,y)],0),o=0;for(int k=0;k<10;k++){float a=k*.6283f+((x*7+y*13)&15)*.04f,cx=cosf(a),cy=sinf(a),mxs=0;for(float t=1.5f;t<130;t*=1.6f){float q=(fmaxf(at(x+cx*t,y+cy*t),0)-h)/(t*CELL);if(q>mxs)mxs=q;}o+=1-mxs/sqrtf(1+mxs*mxs);}AO[I(x,y)]=o/10;}
  unsigned char*L=malloc(3*N*N);
  #pragma omp parallel for schedule(dynamic,16)
  for(int y=0;y<N;y++)for(int x=0;x<N;x++){int i=I(x,y);float h=H[i];int xl=x?x-1:0,xr=x<N-1?x+1:x,yu=y?y-1:0,yd=y<N-1?y+1:y;
    float gx=(H[I(xr,y)]-H[I(xl,y)])/((xr-xl)*CELL),gz=(H[I(x,yd)]-H[I(x,yu)])/((yd-yu)*CELL),sl2=sqrtf(gx*gx+gz*gz),nl=1/sqrtf(1+sl2*sl2),nx=-gx*nl,ny=nl,nz=-gz*nl;
    float wx=(x+.5f)*CELL-SIZE/2,wz=(y+.5f)*CELL-SIZE/2,n1=fbm(wx*.0011f,wz*.0011f,4,71),n2=fbm(wx*.006f,wz*.006f,4,81),n3=fbm(wx*.03f,wz*.03f,3,91),flow=clampf(logf(1+F[i])*.16f,0,1);
    C3 grass={.115f,.165f,.045f},lush={.06f,.115f,.028f},dry={.27f,.235f,.105f},forest={.024f,.052f,.018f},rock={.215f,.19f,.165f},rock2={.12f,.108f,.1f},scree={.29f,.26f,.225f},snow={.86f,.89f,.95f},sand={.56f,.46f,.3f},bed={.36f,.34f,.24f};
    C3 c=mx(grass,dry,n1*1.3f+.35f+h*.00035f);c=mx(c,lush,flow*1.2f-.2f);
    float fo=ss(.0f,.16f,n1*.7f+n2*.55f+.1f-flow*.1f)*ss(14,40,h)*(1-ss(720+n2*300,1000+n2*300,h))*(1-ss(.62f,.9f,sl2));
    // farmland on gentle lowland
    float fl=ss(.13f,.05f,sl2)*ss(12,24,h)*(1-ss(150,240,h))*ss(.02f,.12f,-n1+.12f);if(fl>.01f){unsigned id;float e;float ca=.86f,sa=.5f,rx=(wx*ca-wz*sa),rz=(wx*sa+wz*ca);vor(rx/300,rz/210,5,&id,&e);static const C3 pal[6]={{.17f,.2f,.06f},{.3f,.25f,.1f},{.1f,.14f,.035f},{.23f,.18f,.1f},{.36f,.31f,.13f},{.13f,.18f,.05f}};C3 p=pal[(id>>5)%6];float st=.93f+.07f*sinf((((id>>9)&1)?rx:rz)*.35f);p.r*=st;p.g*=st;p.b*=st;p=mx(forest,p,ss(.02f,.05f,e));c=mx(c,p,fl);fo*=1-fl;}
    float spk=.72f+.75f*(perlin(wx*.075f,wz*.075f,97)*.5f+.5f);C3 fc={forest.r*spk,forest.g*spk*1.15f,forest.b*spk};c=mx(c,fc,fo);
    float rk=ss(.52f,.92f,sl2+n2*.25f)+ss(1050,1500,h+n2*500)*.8f;C3 r=mx(rock,rock2,n2*.9f+.5f);float strat=.93f+.07f*sinf(h*.045f+n2*7);r.r*=strat;r.g*=strat;r.b*=strat;c=mx(c,r,rk);c=mx(c,scree,ss(.35f,.6f,sl2)*(1-ss(.6f,.85f,sl2))*ss(700,1100,h)*.7f);
    float sn=ss(1380,1640,h+n1*380+flow*120)*(1-ss(.85f,1.35f,sl2));c=mx(c,snow,sn);
    c=mx(c,sand,(1-ss(1.2f+n3*1.5f,3.2f+n2*3.5f,h))*(1-ss(.3f,.55f,sl2)));if(h<0)c=mx(bed,(C3){.1f,.12f,.1f},ss(-2,-40,h)+n2*.5f*ss(0,-3,h));
    // towns near the bases + airfields
    for(int b=0;b<6;b++){float bx=wx-BAS[b][0],bz=wz-BAS[b][1],d=sqrtf(bx*bx+bz*bz);if(d<1300){float ca=cosf(BAS[b][2]),sa=sinf(BAS[b][2]),u=bx*ca-bz*sa,v=bx*sa+bz*ca;
      if(d>560&&d<1250&&h>8&&sl2<.2f){unsigned id=hsh((int)floorf(u/26),(int)floorf(v/26),7);float fu=u/26-floorf(u/26),fv=v/26-floorf(v/26);float den=ss(1250,650,d)*.62f;if((id&255)/255.f<den&&fu>.2f&&fu<.8f&&fv>.25f&&fv<.75f){static const C3 rf[4]={{.42f,.2f,.14f},{.5f,.47f,.42f},{.34f,.33f,.34f},{.46f,.3f,.2f}};c=rf[(id>>9)&3];}else if(fmodf(fabsf(u),130)<9||fmodf(fabsf(v),130)<9)c=mx(c,(C3){.17f,.165f,.16f},den*1.3f);}
      if(d<620){C3 ap={.2f,.2f,.19f};if(fabsf(v)<34&&fabsf(u)<520){c=(C3){.075f,.075f,.08f};if(fabsf(v)<2.2f&&fmodf(fabsf(u),60)<34)c=(C3){.7f,.7f,.68f};if(fabsf(v)>29&&fabsf(v)<32)c=(C3){.6f,.6f,.58f};if(fabsf(u)>470&&fabsf(u)<505&&fmodf(fabsf(v)+2,9)<5)c=(C3){.7f,.7f,.68f};}
        else if(fabsf(v-120)<16&&fabsf(u)<460)c=(C3){.12f,.12f,.12f};else if(v>140&&v<300&&fabsf(u)<300)c=mx(ap,(C3){.26f,.255f,.24f},n3+.5f);else if((fabsf(u-440)<13||fabsf(u+440)<13||fabsf(u)<13)&&v>30&&v<125)c=(C3){.12f,.12f,.12f};}}}
    float nd=fmaxf(0,nx*sx+ny*sy+nz*sz)*SH[i],ao=AO[i],sky=(.5f+.5f*ny)*ao;float mot=.93f+.14f*n3;
    float R=c.r*(nd*2.95f+sky*.36f+(1-ao)*.1f)*mot,G=c.g*(nd*2.55f+sky*.5f+(1-ao)*.09f)*mot,B=c.b*(nd*1.95f+sky*.78f+(1-ao)*.07f)*mot;
    float *q=(float[3]){R,G,B};for(int k=0;k<3;k++){float v=q[k]*.62f;v=v<=.0031308f?v*12.92f:1.055f*powf(v,1/2.4f)-.055f;L[i*3+k]=(unsigned char)(clampf(v,0,1)*255+.5f);}}
  FILE*f=fopen("lit.raw","wb");fwrite(L,1,3*N*N,f);fclose(f);
  unsigned short*O=malloc(2*HN*HN);int K=N/HN;for(int y=0;y<HN;y++)for(int x=0;x<HN;x++){float s=0;for(int j=0;j<K;j++)for(int i=0;i<K;i++)s+=H[I(x*K+i,y*K+j)];s/=K*K;O[y*HN+x]=(unsigned short)clampf((s+160)*20+.5f,0,65535);}
  f=fopen("height.raw","wb");fwrite(O,2,HN*HN,f);fclose(f);float mxh=0;for(int i=0;i<N*N;i++)if(H[i]>mxh)mxh=H[i];printf("max %.0f m\n",mxh);
}
