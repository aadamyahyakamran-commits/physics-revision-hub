// Offline cumulus sprites for Skyfront: 8 clouds, volumetrically marched. R/G/B = light arriving from the
// right / above / left, A = opacity, so the game can light them from any side. 
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define VX 256
#define VY 128
#define VZ 144
#define W 512
#define HH 256
static float D[VZ][VY][VX],LR[VZ][VY][VX],LL[VZ][VY][VX],LU[VZ][VY][VX];
static inline float cl(float v,float a,float b){return v<a?a:v>b?b:v;} static inline float ss(float a,float b,float x){x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x);} static inline float mixf(float a,float b,float t){return a+(b-a)*t;}
static inline float hf(int x,int y,int z){unsigned h=x*374761393u+y*668265263u+z*1440662683u;h=(h^(h>>13))*1274126177u;return ((h^(h>>16))&0xffffff)/16777216.f;}
static float vn(float x,float y,float z){int i=floorf(x),j=floorf(y),k=floorf(z);float u=x-i,v=y-j,w=z-k;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);return mixf(mixf(mixf(hf(i,j,k),hf(i+1,j,k),u),mixf(hf(i,j+1,k),hf(i+1,j+1,k),u),v),mixf(mixf(hf(i,j,k+1),hf(i+1,j,k+1),u),mixf(hf(i,j+1,k+1),hf(i+1,j+1,k+1),u),v),w);}
static float wor(float x,float y,float z){int i=floorf(x),j=floorf(y),k=floorf(z);float b=9;for(int c=-1;c<=1;c++)for(int d=-1;d<=1;d++)for(int e=-1;e<=1;e++){float px=i+e+hf(i+e,j+d,k+c)-x,py=j+d+hf(i+e+57,j+d+13,k+c+7)-y,pz=k+c+hf(i+e+91,j+d+37,k+c+61)-z,q=px*px+py*py+pz*pz;if(q<b)b=q;}return 1-sqrtf(b);}
int main(){unsigned char*O=calloc(4*W*4*HH*2,1);
 for(int c=0;c<8;c++){srand(c*77+5);int nb=7+rand()%4;float B[12][4];float wide=.62f+.3f*(rand()%100/100.f),tall=.5f+.5f*(rand()%100/100.f);
  for(int i=0;i<nb;i++){float t=(i+.5f)/nb*2-1;B[i][0]=t*wide*.95f+(rand()%100/100.f-.5f)*.2f;float mid=1-t*t*.8f;B[i][3]=(.2f+.17f*(rand()%100/100.f))*(.65f+.5f*mid);B[i][1]=.1f+B[i][3]*.55f+mid*tall*.34f*(rand()%100/100.f);B[i][2]=(rand()%100/100.f-.5f)*.42f;}
  #pragma omp parallel for
  for(int z=0;z<VZ;z++)for(int y=0;y<VY;y++)for(int x=0;x<VX;x++){float px=(x+.5f)/VX*2.2f-1.1f,py=(y+.5f)/VY*1.1f-.02f,pz=((z+.5f)/VZ*2-1)*.62f;float s=-3;for(int i=0;i<nb;i++){float dx=px-B[i][0],dy=(py-B[i][1])*1.08f,dz=pz-B[i][2],r=B[i][3];float q=1-sqrtf(dx*dx+dy*dy+dz*dz)/r;float m=fminf(s,q);s=fmaxf(s,q)+(m>-.25f?(m+.25f)*.22f:0);}
    float o=c*13.7f;float w=wor(px*4.2f+o,py*4.2f,pz*4.2f)*.56f+wor(px*8.8f+o,py*8.8f,pz*8.8f)*.3f+wor(px*18+o,py*18,pz*18)*.14f;float n=vn(px*3+o,py*3,pz*3)-.5f;
    float d=s*1.25f+(w-.5f)*1.05f+n*.35f;d*=ss(.02f+n*.03f,.13f,py);d=cl(d*3.4f,0,1);D[z][y][x]=d;}
  // light swept through the volume along each axis with a little blur between slices (cheap scattering)
  const float K=.052f;
  #pragma omp parallel for
  for(int z=0;z<VZ;z++)for(int y=0;y<VY;y++){float t=0;for(int x=VX-1;x>=0;x--){t+=D[z][y][x];LR[z][y][x]=expf(-t*K*.75f)*.72f+expf(-t*K*.16f)*.28f;}t=0;for(int x=0;x<VX;x++){t+=D[z][y][x];LL[z][y][x]=expf(-t*K*.75f)*.72f+expf(-t*K*.16f)*.28f;}}
  #pragma omp parallel for
  for(int z=0;z<VZ;z++)for(int x=0;x<VX;x++){float t=0;for(int y=VY-1;y>=0;y--){t+=D[z][y][x];LU[z][y][x]=expf(-t*K*.8f)*.7f+expf(-t*K*.17f)*.3f;}}
  #pragma omp parallel for
  for(int j=0;j<HH;j++)for(int i=0;i<W;i++){float fx=(i+.5f)/W*VX-.5f,fy=(1-(j+.5f)/HH)*VY-.5f;int x=cl(fx,0,VX-2),y=cl(fy,0,VY-2);float u=cl(fx-x,0,1),v=cl(fy-y,0,1),T=1,r=0,g=0,b=0;
    for(int z=0;z<VZ&&T>.01f;z++){
     #define S(A) mixf(mixf(A[z][y][x],A[z][y][x+1],u),mixf(A[z][y+1][x],A[z][y+1][x+1],u),v)
     float d=S(D);if(d<.004f)continue;float a=1-expf(-d*.17f),pw=1-expf(-d*2.6f)*.45f;r+=T*a*S(LR)*pw;g+=T*a*S(LU)*pw;b+=T*a*S(LL)*pw;T*=1-a;}
    float A=1-T;float ex=fminf(fminf(i,W-1-i)/26.f,fminf(j,HH-1-j)/14.f);A*=ss(0,1,ex);if(A>0){float q=1/fmaxf(1-T,.001f);r*=q;g*=q;b*=q;}
    int k=((j+(c/4)*HH)*W*4+i+(c%4)*W)*4;O[k]=cl(r,0,1)*255;O[k+1]=cl(g,0,1)*255;O[k+2]=cl(b,0,1)*255;O[k+3]=cl(A,0,1)*255;}
 }
 FILE*f=fopen("clouds.raw","wb");fwrite(O,1,4*W*4*HH*2,f);fclose(f);}
