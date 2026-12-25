// Bakes a photographic sky: Rayleigh/Mie atmosphere plus ray-marched volumetric clouds.
// gcc -O3 -march=native -ffast-math -fopenmp bake_sky.c -lm -o bake_sky && ./bake_sky <preset> <w> out.rgbf
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct{float x,y,z;}V; 
static inline V v(float x,float y,float z){V r={x,y,z};return r;}
static inline V add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);} static inline V mul(V a,float s){return v(a.x*s,a.y*s,a.z*s);} static inline V had(V a,V b){return v(a.x*b.x,a.y*b.y,a.z*b.z);}
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;} static inline V norm(V a){return mul(a,1.f/sqrtf(dot(a,a)));}
static inline float cl(float x,float a,float b){return x<a?a:x>b?b:x;} static inline float ss(float a,float b,float x){x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x);}
static unsigned char P[512];
#define NT 128
static float *TN; // tiling noise: r=perlin-worley base, g=worley detail
static inline unsigned h3(int x,int y,int z,int s){unsigned h=(unsigned)(x*374761393+y*668265263+z*1274126177+s*974711);h=(h^(h>>13))*1274126177u;return h^(h>>16);}
static float worley(float x,float y,float z,int per,int s){int xi=floorf(x),yi=floorf(y),zi=floorf(z);float m=9;for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int c=-1;c<2;c++){int X=xi+a,Y=yi+b,Z=zi+c;unsigned h=h3(((X%per)+per)%per,((Y%per)+per)%per,((Z%per)+per)%per,s);float dx=X+(h&1023)/1023.f-x,dy=Y+((h>>10)&1023)/1023.f-y,dz=Z+((h>>20)&1023)/1023.f-z;float d=dx*dx+dy*dy+dz*dz;if(d<m)m=d;}return 1-cl(sqrtf(m),0,1);}
static float gr(int X,int Y,int Z,int per,int s,float x,float y,float z){unsigned h=h3(((X%per)+per)%per,((Y%per)+per)%per,((Z%per)+per)%per,s)&15;float u=h<8?x:y,w=h<4?y:(h==12||h==14?x:z);return((h&1)?-u:u)+((h&2)?-w:w);}
static float perlin(float x,float y,float z,int per,int s){int X=floorf(x),Y=floorf(y),Z=floorf(z);x-=X;y-=Y;z-=Z;float u=x*x*x*(x*(x*6-15)+10),w=y*y*y*(y*(y*6-15)+10),t=z*z*z*(z*(z*6-15)+10);
#define L(a,b,k) ((a)+((b)-(a))*(k))
return L(L(L(gr(X,Y,Z,per,s,x,y,z),gr(X+1,Y,Z,per,s,x-1,y,z),u),L(gr(X,Y+1,Z,per,s,x,y-1,z),gr(X+1,Y+1,Z,per,s,x-1,y-1,z),u),w),L(L(gr(X,Y,Z+1,per,s,x,y,z-1),gr(X+1,Y,Z+1,per,s,x-1,y,z-1),u),L(gr(X,Y+1,Z+1,per,s,x,y-1,z-1),gr(X+1,Y+1,Z+1,per,s,x-1,y-1,z-1),u),w),t);}
static float pf(float x,float y,float z,int per,int s,int o){float a=1,t=0,n=0;for(int i=0;i<o;i++){t+=a*perlin(x*per,y*per,z*per,per,s+i);n+=a;a*=.5;per*=2;}return t/n;}
static void build(){TN=malloc(sizeof(float)*2*NT*NT*NT);
#pragma omp parallel for schedule(dynamic)
for(int k=0;k<NT;k++)for(int j=0;j<NT;j++)for(int i=0;i<NT;i++){float x=(i+.5f)/NT,y=(j+.5f)/NT,z=(k+.5f)/NT;
float p=cl(pf(x,y,z,4,1,6)*1.1f+.5f,0,1);float w=worley(x*4,y*4,z*4,4,9)*.625f+worley(x*8,y*8,z*8,8,10)*.25f+worley(x*16,y*16,z*16,16,11)*.125f;
float d=worley(x*6,y*6,z*6,6,20)*.55f+worley(x*13,y*13,z*13,13,21)*.28f+worley(x*28,y*28,z*28,28,22)*.17f;
float *o=TN+2*(k*NT*NT+j*NT+i);o[0]=cl(p+(w-0.0f)*(1-p)*.75f,0,1);o[1]=d;}}
static inline float tn(float x,float y,float z,int c){x-=floorf(x);y-=floorf(y);z-=floorf(z);x=x*NT-.5f;y=y*NT-.5f;z=z*NT-.5f;int i=floorf(x),j=floorf(y),k=floorf(z);x-=i;y-=j;z-=k;
#define T(a,b,e) TN[2*((((k+e)&(NT-1))*NT+((j+b)&(NT-1)))*NT+((i+a)&(NT-1)))+c]
return L(L(L(T(0,0,0),T(1,0,0),x),L(T(0,1,0),T(1,1,0),x),y),L(L(T(0,0,1),T(1,0,1),x),L(T(0,1,1),T(1,1,1),x),y),z);}
// presets -------------------------------------------------------------
static float AM=1;static float cover,dens,cb,ct,storm,cirrus,turb; static V sun; static float sunI;
static const float RE=6360e3f,RA=6420e3f;
static int hit(V o,V d,float R,float*t0,float*t1){float b=dot(o,d),c=dot(o,o)-R*R,D=b*b-c;if(D<0)return 0;D=sqrtf(D);*t0=-b-D;*t1=-b+D;return 1;}
static const V bR={5.8e-6f,13.5e-6f,33.1e-6f}; 
static V od(V p,V d,int n){float a,b;hit(p,d,RA,&a,&b);float s=b/n,r=0,m=0,o=0;for(int i=0;i<n;i++){float h=sqrtf(dot(add(p,mul(d,(i+.5f)*s)),add(p,mul(d,(i+.5f)*s))))-RE;if(h<0)h=0;r+=expf(-h/8000)*s;m+=expf(-h/1200)*s;o+=fmaxf(0,1-fabsf(h-25000)/15000)*s;}return v(r,m,o);}
static V trans(V k){float m=3.6e-6f*turb*1.1f;return v(expf(-bR.x*k.x-m*k.y-.65e-6f*k.z),expf(-bR.y*k.x-m*k.y-1.88e-6f*k.z),expf(-bR.z*k.x-m*k.y-.085e-6f*k.z));}
static V atmo(V d,V*tr){V o=v(0,RE+300,0);float a,b;hit(o,d,RA,&a,&b);float g0,g1;if(hit(o,d,RE,&g0,&g1)&&g0>0)b=g0;int n=48;float mu=dot(d,sun),pr=.0596831f*(1+mu*mu),g=.78f,pm=.1193662f*((1-g*g)*(1+mu*mu))/((2+g*g)*powf(1+g*g-2*g*mu,1.5f));
V R=v(0,0,0),M=v(0,0,0);V acc=v(0,0,0);float prev=0;for(int i=0;i<n;i++){float t1=b*powf((i+1.f)/n,2.f),s=t1-prev,tm=prev+s*.5f;prev=t1;V p=add(o,mul(d,tm));float h=sqrtf(dot(p,p))-RE;if(h<0)h=0;float hr=expf(-h/8000)*s,hm=expf(-h/1200)*s;acc=add(acc,v(hr,hm,fmaxf(0,1-fabsf(h-25000)/15000)*s));V k=add(acc,od(p,sun,8));V T=trans(k);float q,w;if(hit(p,sun,RE*.9995f,&q,&w)&&q>0)T=mul(T,.0f);R=add(R,mul(T,hr));M=add(M,mul(T,hm));}
*tr=trans(acc);V c=v(sunI*(R.x*bR.x*pr+M.x*3.6e-6f*turb*pm),sunI*(R.y*bR.y*pr+M.y*3.6e-6f*turb*pm),sunI*(R.z*bR.z*pr+M.z*3.6e-6f*turb*pm));
// cheap multiple scattering lift
V ms=mul(v(R.x*bR.x,R.y*bR.y,R.z*bR.z),sunI*.035f);return add(c,ms);}
static float cdens(V p,float h,int fine){float x=p.x,z=p.z;float f=(h-cb)/(ct-cb);if(f<0||f>1)return 0;
float w=pf(x/64000+.31f,.37f,z/64000+.77f,4,55,3);float c=cl(cover+w*.62f,0,1);
float top=.35f+.65f*cl(pf(x/52000+.1f,.6f,z/52000+.4f,4,77,2)+.5f,0,1);float prof=ss(0,.07f,f)*ss(top,top*.35f,f);
float n=tn(x/9200,h/9200,z/9200,0);float b=cl((n*prof-(1-c))/fmaxf(c,.02f),0,1);if(b<=0)return 0;
if(fine){float d=tn(x/1700+n*.2f,h/1700,z/1700,1);float e=L(d,1-d,cl(f*4,0,1)*.0f);b=cl((b-(1-e)*.60f*(1-b*.70f))/(1-(1-e)*.60f*.6f),0,1);float d2=tn(x/430,h/430,z/430,1);b=cl((b-(1-d2)*.30f*(1-b))/(1-.15f),0,1);}
return b*dens*(.35f+.9f*f);}
static inline float hg(float m,float g){return (1-g*g)/(12.566f*powf(1+g*g-2*g*m,1.5f));}
static V render(V d,unsigned*seed,V sunC,V amb){V tr;V sky=atmo(d,&tr);V o=v(0,RE+20,0);float a,t0,t1;V col=sky;
if(cirrus>0&&d.y>.01f){float q;hit(o,d,RE+9500,&q,&t1);V p=add(o,mul(d,t1));float x=p.x/42000,z=p.z/42000;// high ice clouds: long fibres combed by one wind, broken into patches
float u=x*.83f+z*.56f,w=z*.83f-x*.56f;w+=.05f*pf(u*.6f,.3f,w*.6f,4,8,2);float n=pf(u*.42f,.2f,w*1.9f,4,91,6)*.8f+pf(u*1.1f,.6f,w*6.5f,4,95,4)*.35f;float m=pf(x*.35f,.7f,z*.35f,4,92,3);float k=ss(.02f,.62f,n+m*.95f+cirrus-.5f)*ss(.02f,.22f,d.y);float mu=dot(d,sun);V cc=mul(sunC,(.32f+1.3f*hg(mu,.7f))*.55f);cc=add(cc,mul(amb,.6f));float T=.75f*k;col=add(mul(col,1-T),mul(cc,T));}
if(d.y>.004f){hit(o,d,RE+cb,&a,&t0);hit(o,d,RE+ct,&a,&t1);if(t0<90000){float far=fminf(t1,130000);int n=(int)(110+130*(1-d.y));float s=(far-t0)/n;if(s>420){s=420;n=(int)((far-t0)/s);if(n>420)n=420;}
*seed=*seed*1664525u+1013904223u;float t=t0+s*((*seed>>8)&65535)/65535.f;float mu=dot(d,sun),T=1;V L_=v(0,0,0);float ph=.72f*hg(mu,.62f)+.28f*hg(mu,-.22f),ph2=.6f*hg(mu,.35f)+.4f*hg(mu,-.1f);float tf=0,tw=0;
for(int i=0;i<n&&T>.012f;i++,t+=s){V p=add(o,mul(d,t));float h=sqrtf(dot(p,p))-RE;float de=cdens(p,h,1);if(de<=1e-6f)continue;
float ls=0,st=45;V q=p;for(int k=0;k<7;k++){q=add(q,mul(sun,st));float hh=sqrtf(dot(q,q))-RE;ls+=cdens(q,hh,k<3)*st;st*=1.75f;}
float f=(h-cb)/(ct-cb);float be=expf(-ls),b2=expf(-ls*.22f),b3=expf(-ls*.055f);float pw=1-.75f*expf(-de*140);
V in=mul(sunC,12.566f*(be*ph*1.05f+b2*ph2*.20f+b3*.0796f*.13f)*(.25f+.75f*pw)*.36f);in=add(in,mul(amb,(storm>.5f?.06f+.85f*f*f:.16f+.56f*f)*(.45f+.55f*expf(-de*60))*AM));
float dt=expf(-de*s);L_=add(L_,mul(in,T*(1-dt)));tf+=t*T*(1-dt);tw+=T*(1-dt);T*=dt;}
if(tw>1e-4f){tf/=tw;float fog=1-expf(-tf/ (storm>.5f?26000:52000));V cc=add(mul(L_,1-fog),mul(sky,fog*(1-T)));col=add(mul(col,T),cc);}}}
return col;}
int main(int c,char**A){int pr=atoi(A[1]),W=atoi(A[2]),Hh=W/4;build();sunI=22;storm=0;float el,az;
if(pr==0){el=7.5;az=-52;cover=.37;dens=.016;cb=1700;ct=4300;cirrus=.36;turb=2.3;AM=1.1;}
else if(pr==1){el=44;az=-125;cover=.38;dens=.020;cb=1600;ct=4300;cirrus=.12;turb=1.2;AM=1.0;}
else {el=16;az=-60;cover=.76;dens=.013;cb=1000;ct=4600;cirrus=0;turb=2.6;storm=1;sunI=17;AM=1.7;}
el*=M_PI/180;az*=M_PI/180;sun=v(sinf(az)*cosf(el),sinf(el),-cosf(az)*cosf(el));
V o=v(0,RE+2500,0);V T=trans(od(o,sun,32));V sunC=mul(T,sunI);V tr;V amb=v(0,0,0);for(int i=0;i<64;i++){float a=i*2.399963f,y=(i+.5f)/64;float r=sqrtf(1-y*y);amb=add(amb,mul(atmo(v(cosf(a)*r,y,sinf(a)*r),&tr),1.f/64));}
amb=mul(amb,storm>.5f?1.5f:1.25f);
V To=trans(od(v(0,RE+50,0),sun,32));fprintf(stderr,"sun %f %f %f  direct %f %f %f  amb %f %f %f\n",sun.x,sun.y,sun.z,To.x*sunI,To.y*sunI,To.z*sunI,amb.x,amb.y,amb.z);
float*B=malloc(sizeof(float)*3*W*Hh);int SS=c>4?atoi(A[4]):4;
#pragma omp parallel for schedule(dynamic,4)
for(int j=0;j<Hh;j++){unsigned seed=j*7919+17;for(int i=0;i<W;i++){V s=v(0,0,0);for(int k=0;k<SS;k++){float u=(i+((k&1)+.5f)*.5f)/W,w=(j+(((k>>1)&1)+.5f)*.5f)/Hh;
// v maps to elevation with extra precision near the horizon: el = 90 * w^1.5 (w=0 horizon)
float e=(M_PI/2)*powf(w,1.5f),a=(u-.5f)*2*M_PI;V d=v(sinf(a)*cosf(e),sinf(e),-cosf(a)*cosf(e));if(d.y<.0005f)d.y=.0005f;V q=render(norm(d),&seed,sunC,amb);s=add(s,q);}
s=mul(s,1.f/SS);float*o=B+3*((Hh-1-j)*W+i);o[0]=s.x;o[1]=s.y;o[2]=s.z;}}
FILE*f=fopen(A[3],"wb");fwrite(B,12,W*Hh,f);fclose(f);return 0;}
