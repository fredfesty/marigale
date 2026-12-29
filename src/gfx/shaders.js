// All shaders. World: metres, z up. Positions reach the shader minus the camera's own whole-metre origin, so nothing jitters far from home.
export const NOISE_FS = `in vec2 uv;out vec4 o;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p,float w){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(h(mod(i,w)),h(mod(i+vec2(1,0),w)),f.x),mix(h(mod(i+vec2(0,1),w)),h(mod(i+1.,w)),f.x),f.y);}
float fb(vec2 p,float w,float s){float a=.5,r=0.,t=0.;for(int i=0;i<6;i++){r+=a*n(p*w+s*17.,w);t+=a;a*=.5;w*=2.;}return r/t;}
void main(){float c=1.;vec2 g=uv*24.;vec2 i=floor(g);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 q=i+vec2(x,y);vec2 k=mod(q,24.);vec2 r=q+vec2(h(k),h(k+7.3))-g;c=min(c,length(r));}
 o=vec4(fb(uv,8.,0.),fb(uv,16.,1.),c,h(floor(uv*512.)));}`;
const COM = `
uniform vec3 uOrg,uCam,uL,uSun,uZen,uHor,uGlow,uGnd;uniform vec4 uFog,uNoiseP,uMisc,uFx;uniform float uTime,uNight;uniform sampler2D uN;
uniform sampler2DShadow uS0,uS1;uniform mat4 uM0,uM1;uniform vec4 uPl[12];uniform vec3 uPc[12];uniform int uPn;uniform vec4 uHd[2];uniform vec3 uHdir;
// uFog: density, height falloff, base height, sun scatter. uMisc: wet, indoor, underwater, shadow strength
float sat(float x){return clamp(x,0.,1.);}
#ifdef LITE
// The light mode chooses each surface with ifs. A texture that picks its own sharpness would make the card run every branch, so the sharpness is worked out once, in gL.
float gL=0.;
#ifdef GRAD
#define TN(p,k) texture(uN,p)
#else
#define TN(p,k) textureLod(uN,p,max(0.,gL+log2(k)))
#endif
#define TL(p,l) textureLod(uN,p,l)
#define TS(s,p) textureLod(s,p,0.)
#define SHN 3
#define SHARP gL=log2(512.*sqrt(length(dFdx(vP))*length(dFdy(vP)))+1e-6);
#else
#define TN(p,k) texture(uN,p)
#define TL(p,l) texture(uN,p)
#define TS(s,p) texture(s,p)
#define SHN 6
#define SHARP
#endif
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 skyc(vec3 d){float z=max(d.z,0.);vec3 c=mix(uHor,uZen,1.-pow(1.-z,mix(4.6,1.6,uMisc.z)));float s=max(dot(d,uL),0.);c+=uGlow*(pow(s,8.)*.24+pow(s,48.)*.6)*(1.-.5*z);if(d.z<0.)c=mix(c,uHor*.8+uGnd*.2,sat(-d.z*3.));return c;}
vec3 fogc(vec3 d){float s=max(dot(d,uL),0.);return uHor+uGlow*(pow(s,8.)*.24+pow(s,48.)*.45)*uFog.w;}
vec3 fog(vec3 c,vec3 P){vec3 v=P-uCam;float l=length(v);vec3 d=v/l;float h0=uCam.z-uFog.z,f=uFog.y;float k=exp(-max(h0,-20.)*f);float q=d.z*f;float od=uFog.x*k*(abs(q*l)<1e-3?l:(1.-exp(-q*l))/q);float t=exp(-od);return mix(fogc(d),c,t);}
float sm(sampler2DShadow s,mat4 M,vec3 P,float r,out float e){vec4 h=M*vec4(P-uOrg,1.);vec3 q=h.xyz*.5+.5;vec2 a=abs(q.xy-.5)*2.;e=max(a.x,a.y);if(e>1.||q.z>1.)return 1.;float t=0.;float an=ign(gl_FragCoord.xy)*6.283;vec2 c=vec2(cos(an),sin(an));mat2 R=mat2(c.x,c.y,-c.y,c.x);const vec2 K[6]=vec2[6](vec2(.2,.1),vec2(-.5,.4),vec2(.3,-.7),vec2(.8,.5),vec2(-.8,-.4),vec2(-.1,.95));for(int i=0;i<SHN;i++)t+=TS(s,vec3(q.xy+R*K[i*(6/SHN)]*r,q.z));return t/float(SHN);}
float shadow(vec3 P,vec3 N){float nl=dot(N,uL);if(nl<=0.)return 0.;float e,a=sm(uS0,uM0,P+N*(.05+.06*(1.-nl)),.0011,e);float s=a;if(e>.85){float e2;float b=sm(uS1,uM1,P+N*(.25+.3*(1.-nl)),.0009,e2);b=mix(b,1.,smoothstep(.8,1.,e2));s=mix(a,b,smoothstep(.85,.98,e));}return mix(1.,s,uMisc.w);}
float D_G(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(3.14159*d*d+1e-6);}
float caus(vec2 p){float a=TN(p*.045+uTime*vec2(.012,.008),.045).z,b=TN(p*.045*1.31-uTime*vec2(.010,.013),.045).z;return pow(sat(min(a,b)*1.55),3.)*2.6;}
// one surface, all lights. alb linear; r roughness; m metal; tr: light through leaves and cloth
vec3 shade(vec3 P,vec3 N,vec3 alb,float r,float m,float ao,float tr,float sh,float refl){
 vec3 V=normalize(uCam-P);float nl=sat(dot(N,uL)),nv=sat(dot(N,V))+.02;vec3 H=normalize(V+uL);vec3 f0=mix(vec3(.04),alb,m);float a=max(r*r,.004);
 vec3 F=f0+(1.-f0)*pow(1.-sat(dot(V,H)),5.);vec3 dif=alb*(1.-m);vec3 K=uSun*sh;if(uMisc.z>.01)K*=mix(1.,.35+caus(P.xy+P.z*.4),uMisc.z);
 vec3 c=dif*K*mix(nl,sat(dot(N,uL)*.5+.5)*.8,tr*.6)+K*nl*F*min(D_G(sat(dot(N,H)),a)*.25/(nl*nv+.15),12.);
 c+=dif*K*tr*pow(sat(dot(-V,uL)),3.)*.9;
 vec3 up=mix(uGnd,mix(uHor,uZen,.6),N.z*.5+.5);float in_=mix(1.,.16,uMisc.y);c+=dif*up*ao*in_*1.0;
 vec3 R=reflect(-V,N);float fr=pow(1.-nv,5.);vec3 E=f0+(max(vec3(1.-r),f0)-f0)*fr;c+=skyc(normalize(R+vec3(0,0,r*.4)))*E*refl*ao*in_*smoothstep(-.25,.2,R.z);
 for(int i=0;i<uPn;i++){vec3 l=uPl[i].xyz-P;float d2=dot(l,l),rr=uPl[i].w;if(d2<rr*rr){float d=sqrt(d2);l/=d;float at=1.-d/rr;at*=at;float q=at/(1.+d2*.045);vec3 h=normalize(l+V);c+=uPc[i]*q*(dif*sat(dot(N,l)*.8+.2)+E*0.+f0*D_G(sat(dot(N,h)),max(a,.02))*.06);}}
 if(uNight>.01)for(int i=0;i<2;i++){vec3 l=P-uHd[i].xyz;float d=length(l);l/=d;float k=smoothstep(.86,.985,dot(l,uHdir));float q=k*uNight*26./(8.+d*d*.055)*smoothstep(130.,50.,d);c+=dif*vec3(1.,.90,.70)*q*(.25+.75*sat(dot(N,-l)+.25));}
 return c;}
vec3 waterc(vec3 P,vec3 V,float dep,vec3 deep,vec3 shal,out float fr){vec2 q=P.xy;float d=length(uCam-P);float lod=1./(1.+d*.012);vec2 g=vec2(0);vec2 e=vec2(.35,0.);
 #define WH(p) (TN((p)*.021+uTime*vec2(.011,.006),.021).x+TN((p)*.053-uTime*vec2(.013,.017),.053).y*.55+TN((p)*.13+uTime*vec2(.03,-.02),.13).x*.28)
 float h=WH(q);g=vec2(WH(q+e.xy)-h,WH(q+e.yx)-h)/e.x;vec3 N=normalize(vec3(-g*(1.6*lod+.12),1.));float nv=sat(dot(N,V));fr=.02+.98*pow(1.-nv,5.);vec3 R=reflect(-V,N);R.z=abs(R.z);
 vec3 c=mix(deep,shal,exp(-dep*.42))*(uSun*sat(uL.z)*.5+mix(uHor,uZen,.5)*.75);c=mix(c,skyc(R),fr);float s=sat(dot(R,uL));c+=uSun*(pow(s,420.)*9.+pow(s,60.)*.35);return c;}
`;
export const LIB = COM;
// ------------------------------------------------------------------ props and cars
export const MESH_VS = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;layout(location=3) in vec4 aM;layout(location=4) in vec4 i0;layout(location=5) in vec4 i1;layout(location=6) in vec4 i2;layout(location=7) in vec4 iT;
uniform mat4 uVP;uniform vec3 uOrg;uniform float uTime,uWind;out vec3 vP,vN,vL;out vec4 vC,vT;flat out vec4 vM;
void main(){int k=int(aM.w*255.+.5);vec3 p=aP;vec4 h=vec4(p,1.);vec3 w=vec3(dot(i0,h),dot(i1,h),dot(i2,h));if(k==3||k==8){float a=uTime*1.7+i0.w*.13+i1.w*.17+p.z*.35;float q=(k==8?.16:.030)*uWind*min(p.z,14.);w.xy+=vec2(sin(a)+.4*sin(a*2.7),cos(a*.8)*.6)*q*.35;}
 vP=w+uOrg;vL=aP;vN=vec3(dot(i0.xyz,aN),dot(i1.xyz,aN),dot(i2.xyz,aN));vC=aC;vM=vec4(aM.xyz,float(k));vT=iT;gl_Position=uVP*vec4(w,1.);}`;
export const MESH_FS = COM + `in vec3 vP,vN,vL;in vec4 vC,vT;flat in vec4 vM;out vec4 o;uniform float uBrake,uFadeN;
void main(){SHARP vec3 N=normalize(vN),V=normalize(uCam-vP);int k=int(vM.w+.5);if(!gl_FrontFacing)N=-N;vec3 c=vC.rgb*vC.rgb;float r=vM.x,m=vM.y,e=vM.z,al=0.,tr=0.,ao=1.,rf=1.;float dist=length(uCam-vP);
 if(dist<uFadeN&&ign(gl_FragCoord.xy)>dist/uFadeN)discard;
 if(k==3){float n=TN((vL.xy+vL.z*.7)*.23+vT.w,.23).z,n2=TN((vL.yz+vL.x*.4)*.21,.21).z;float q=min(n,n2);float g=abs(dot(N,V));if(g<.42*smoothstep(.1,.45,q)&&dist<260.)discard;c*=vT.rgb*(.62+.75*(1.-q));N=normalize(N+(vec3(n,n2,.5)-.4)*.9);tr=1.;rf=.25;r=.75;ao=.65+.35*sat(N.z*.5+.6);}
 else if(k==5||k==8){c*=vT.rgb;if(k==8)tr=.8;}
 else if(k==1){c*=vT.rgb;}
 float sh=shadow(vP,N);
 if(k==4){vec2 q=abs(N.z)>.6?vec2(0.):vec2(dot(vL.xy,abs(N.x)>abs(N.y)?vec2(0,1):vec2(1,0)),vL.z);vec2 g=q*vec2(.42,.31),i=floor(g),f=fract(g);float h=TL((i+vT.w*37.)/512.+.001,0.).w;float w=step(.14,f.x)*step(f.x,.86)*step(.2,f.y)*step(f.y,.82);if(abs(N.z)>.6)w=0.;vec3 lit=mix(vec3(1.,.62,.26),mix(vec3(.45,.75,1.),vec3(1.,.35,.7),step(.93,h)),step(.80,h));float on=step(.52,h)*w*uNight;c=mix(c*vT.rgb,vec3(.03,.04,.06),w);r=mix(r,.08,w);vec3 s=shade(vP,N,c,r,m,1.,0.,sh,1.);s+=lit*on*(.5+h)*1.5;o=vec4(fog(s,vP),0.);return;}
 vec3 s;if(k==1){s=shade(vP,N,c,.42,0.,1.,0.,sh,.0);float nv=sat(dot(N,V));vec3 R=reflect(-V,N);float in_=mix(1.,.14,uMisc.y);vec3 sk=skyc(R)*in_;float ho=smoothstep(-.06,.10,R.z);sk=mix(uGnd*.35+uHor*.10,sk*(1.+.35*smoothstep(.12,.02,abs(R.z-.12))),ho);sk*=.72+.5*TL(R.xy*.35+vP.xy*.004,3.).x;s*=1.+uNight*.9;s+=c*uNight*.10;s+=mix(vec3(dot(sk,vec3(.33))),sk,.55)*(.035+.85*pow(1.-nv,4.5))*.8;vec3 H=normalize(V+uL);s+=uSun*sh*min(pow(sat(dot(N,H)),900.)*14.+pow(sat(dot(N,H)),60.)*.25,10.);for(int i=0;i<uPn;i++){vec3 l=uPl[i].xyz-vP;float d=length(l);if(d<uPl[i].w){s+=uPc[i]*pow(sat(dot(R,l/d)),90.)*2.2*(1.-d/uPl[i].w);}}al=-1.;}
 else if(k==2){float nv=sat(dot(N,V));vec3 R=reflect(-V,N);s=c*.25*(uHor+uSun*.1)*mix(1.,.2,uMisc.y)+skyc(R)*mix(1.,.2,uMisc.y)*(.08+.92*pow(1.-nv,3.5))*(.75+.4*TL(R.xy*.4+vP.xy*.004,3.).x);s+=uSun*sh*pow(sat(dot(R,uL)),500.)*10.;for(int i=0;i<uPn;i++){vec3 l=uPl[i].xyz-vP;float d=length(l);if(d<uPl[i].w)s+=uPc[i]*pow(sat(dot(R,l/d)),120.)*3.*(1.-d/uPl[i].w);}al=-1.;}
 else{s=shade(vP,N,c,r,m,ao,tr,sh,rf);if(k==6)s+=c*mix(vec3(1.),vT.rgb,step(vT.r+vT.g+vT.b,2.99))*e*(1.2+4.*uNight);if(k==9)s+=c*(e*(.5+1.5*uNight)+vT.w*5.);if((k==0||k==5)&&e>0.)s+=c*e*(.5+3.*uNight);}
 s=fog(s,vP);if(vT.w<-.5)s=mix(s,vec3(1.),.4);o=vec4(min(s,vec3(24.)),al);}`;
export const SHADOW_VS = `layout(location=0) in vec3 aP;layout(location=3) in vec4 aM;layout(location=4) in vec4 i0;layout(location=5) in vec4 i1;layout(location=6) in vec4 i2;uniform mat4 uVP;void main(){vec4 h=vec4(aP,1.);gl_Position=uVP*vec4(dot(i0,h),dot(i1,h),dot(i2,h),1.);}`;
export const SHADOW_FS = `void main(){}`;
// ------------------------------------------------------------------ land, road, water
// aA: s, x across, half width of the road, kind (0 land 1 road 2 tunnel). aB: height above the sea, rock, occlusion, void
export const LAND_VS = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aA;layout(location=3) in vec4 aB;uniform mat4 uVP;uniform vec3 uOrg;out vec3 vP,vN;out vec4 vA,vB;
void main(){vP=aP;vN=aN;vA=aA;vB=aB;gl_Position=uVP*vec4(aP-uOrg,1.);}`;
export const LAND_SH_VS = `layout(location=0) in vec3 aP;uniform mat4 uVP;uniform vec3 uOrg;void main(){gl_Position=uVP*vec4(aP-uOrg,1.);}`;
export const LAND_FS = COM + `in vec3 vP,vN;in vec4 vA,vB;out vec4 o;uniform vec3 uA[10],uB[10];uniform vec2 uLen;uniform int uStyle,uFork;uniform float uTun;
// colours: 0,1 ground 2 rock 3 road 4 lines 5,6 kerb 7 verge 8,9 deep and shallow water
#define COL(i) mix(uA[i],uB[i],bl)
void main(){SHARP float fwX=fwidth(vA.y),fwS=fwidth(vA.x);vec3 flatN=cross(dFdx(vP),dFdy(vP));float s=vA.x,x=vA.y,w=vA.z;vec3 P=vP,N=uStyle==6&&int(vA.w+.5)==0&&vA.x>200.&&abs(vA.y)>vA.z+3.?normalize(flatN):normalize(vN),V=normalize(uCam-P);float dist=length(uCam-P);if(vB.w>.5)discard;
 float bl=smoothstep(60.,420.,s),st=uFork>0?smoothstep(180.,460.,s):1.;float sf=st*(1.-smoothstep(uLen.x-330.,uLen.x-160.,s)*uLen.y);
 vec4 n1=TN(P.xy*.0071,.0071),n2=TN(P.xy*.047,.047),n3=TN(P.xy*.31,.31);float near=1.-smoothstep(25.,140.,dist);float al=0.,r=.85,ao=vB.z,tr=0.;vec3 c,em=vec3(0.),bump=vec3(0.);float sh;int K=int(vA.w+.5);
 if(K==1){ // the road
  float a=abs(x),px=max(fwX,.01),ps=max(fwS,.02);c=COL(3)*.62*(.74+.40*n2.x+.50*(n3.y-.5)*near)*(.90+.20*n1.y);r=.78;
  float lane=w/1.5/8.2>1.?0.:0.;float tr1=0.;for(int i=0;i<3;i++){float c0=(float(i)-1.)*w*.64;tr1+=smoothstep(.55,.0,abs(abs(x-c0)-.85));}c*=1.-.13*tr1;
  float band=step(.5,fract(s/40.));c*=mix(.965,1.035,band);
  #define LINE(d,h) (1.-smoothstep((h)-px*.7,(h)+px*.7,abs(d)))*min(1.,(h)*2./px+.15)
  float wd=smoothstep(8.4,9.4,w);float ln=max(LINE(a-(w-.45),.10),LINE(a-(w-.75),.04));
  float dash=smoothstep(0.,.04,fract(s/14.)-.0)*(1.-smoothstep(.42,.46,fract(s/14.)));ln=max(ln,LINE(a-8.2*.32,.075)*dash*(1.-wd));
  if(wd>0.){float mid=smoothstep(13.,16.,w);ln=max(ln,wd*LINE(a-w*.33,.075)*dash);ln=max(ln,wd*LINE(a-w*.66,.075)*dash);float hz=mid*step(a,.9+1.2*smoothstep(uLen.x-60.,uLen.x,s))*step(.5,fract((s+a*1.2)/3.));ln=max(ln,hz);}
  c=mix(c,COL(4),ln*(.82-.25*n3.y*near));r=mix(r,.55,ln);
  // kerb stripes
  float kb=smoothstep(w-px,w+px,a);if(kb>0.){float q=step(.5,fract(s/6.));q=mix(q,.5,smoothstep(1.,4.,ps));vec3 kc=mix(COL(5),COL(6),q);float out_=smoothstep(w+.95-px,w+.95+px,a);c=mix(c,mix(kc*(.9+.2*n3.y),COL(7)*(.7+.5*n2.x),out_),kb);r=mix(r,.6,kb);}
  if(uStyle==7){float dr=smoothstep(.60,.80,n2.x*.45+n3.x*.15+n1.y*.15+smoothstep(w*.55,w*1.02,a)*.42);c=mix(c,vec3(.80,.86,.95),dr*.72*sf);}
  if(uStyle==8){float dr=smoothstep(.62,.84,n2.x*.45+n3.x*.15+n1.x*.1+smoothstep(w*.55,w,a)*.40);c=mix(c,uB[0],dr*.8*sf);}
  if(uStyle==4){float dr=smoothstep(.62,.8,n2.y*.6+n3.x*.25+smoothstep(w*.5,w,a)*.25);c=mix(c,vec3(.10,.13,.05),dr*.6*sf);}
  float wet=uMisc.x;if(wet>0.){float pd=smoothstep(.40,.62,n1.x*.55+n2.y*.5);float k=wet*mix(.55,1.,pd)*(1.-.4*kb);c*=1.-.55*k;r=mix(r,.10,k);al=k*.9*step(uMisc.y,.9);bump=vec3((TN(P.xy*.31+uTime*.05,.31).xy-.5)*.035*(1.-pd*.6),0.);}
 }else if(K==2){ // tunnel lining
  float ring=smoothstep(.06,.02,abs(fract(s/8.)-.5)*1.);c=uB[2]*(.6+.6*n3.x)*(1.-.35*ring);r=.6;if(uStyle==12)c=vec3(.10,.30,.34)*(.6+.6*n3.x);if(uStyle==7){c=vec3(.30,.58,.80)*(.55+.7*n3.x);r=.12;em=vec3(.05,.20,.34)*(.4+.9*n2.x);}
  float lp=step(abs(fract(s/20.)-.5),.10)*smoothstep(.25,.05,abs(vA.y-.5))*0.;em+=vec3(1.,.75,.4)*lp*3.;ao=.9;
 }else{ // open land, shoreline and sea
  float d=vB.x;N*=N.z<0.?-1.:1.;float rk=uStyle==6?smoothstep(.8,.5,N.z)*.8:sat(vB.y+(n2.x-.5)*.5);vec3 g=mix(COL(0),COL(1),smoothstep(.36,.64,n1.x*.6+n2.y*.4+(n3.x-.5)*.3*near));g*=.74+.34*n3.y*near+.17*(1.-near)+.12*n2.x;
  // the oldest trick in the book: broad light and dark bands across the land
  g*=mix(.955,1.045,step(.5,fract(s/40.)));
  vec3 rc=COL(2)*(.55+.75*n2.x)*(.8+.4*n3.x);tr=.0;
  if(sf>0.){
   if(uStyle==1){ // flower strips
    float q=fract(s/16.),h=floor(s/16.);float ax=abs(x)-w;float f=smoothstep(12.,14.,ax)*smoothstep(95.,80.,ax)*(1.-smoothstep(.3,.5,vB.y));float a=fract(ax/9.),hh=fract(floor(ax/9.)*.381+floor(s/240.)*.27);vec3 fc=hh<.25?vec3(.95,.08,.30):hh<.5?vec3(1.,.62,.03):hh<.75?vec3(.62,.16,.75):vec3(.95,.90,.85);float rw=smoothstep(.0,.12,a)*smoothstep(.95,.83,a);g=mix(g,mix(g*.55,fc*(.55+.5*n3.x)*(.75+.5*smoothstep(.3,.6,n3.y)),rw),f*sf);tr=.4*f;}
   else if(uStyle==2){ // lavender rows and straw
    float ax=abs(x)-w;float fd=step(.45,fract(floor(s/330.)*.618+(x>0.?.37:.0)));float f=smoothstep(8.,11.,ax)*smoothstep(170.,140.,ax);float a=fract(ax/3.4);float rw=smoothstep(.10,.30,a)*smoothstep(.90,.70,a);vec3 lv=mix(vec3(.10,.13,.05),mix(vec3(.24,.10,.52),vec3(.42,.20,.75),n3.x),rw);vec3 sw=mix(vec3(.62,.38,.09),vec3(.86,.60,.18),n3.x)*(.8+.3*smoothstep(.2,.8,fract(ax/7.)));g=mix(g,mix(sw,lv,fd),f*sf);tr=.3*f;}
   else if(uStyle==3){ // red strata
    float z=P.z+n2.x*2.2+n1.x*7.;float b1=TN(vec2(z*.021,.3),.021).x,b2=TN(vec2(z*.11,.7),.11).y;vec3 q=mix(vec3(.50,.13,.055),vec3(.86,.38,.15),smoothstep(.35,.65,b1));q=mix(q,vec3(.92,.66,.42),smoothstep(.56,.66,b2)*.65);rc=q*(.65+.55*n2.x);}
   else if(uStyle==4){float q=smoothstep(.45,.7,n2.x);g=mix(g,vec3(.16,.09,.04)*(.6+.8*n3.x),q*.6*sf);}
   else if(uStyle==5){ // salt mirror
    float cr=TN(P.xy*.033,.033).z;float e=smoothstep(.62,.80,cr);vec3 salt=mix(vec3(.80,.78,.82),vec3(.95,.90,.90),n2.x);float wt=smoothstep(.30,.52,n1.x*.7+n1.y*.4);g=mix(g,salt*(1.-.12*e),sf);al=wt*sf*.95;g*=mix(1.,.38,wt*sf);r=mix(r,.06,wt*sf);}
   else if(uStyle==6){ // paddies: flat treads hold water
    float fl=smoothstep(.985,.998,N.z)*smoothstep(3.,6.,abs(x)-w);float sp=smoothstep(.42,.62,TN(P.xy*.021,.021).x);vec2 rp=abs(fract(P.xy*.9)-.5);float sh2=smoothstep(.22,.1,length(rp))*near;g=mix(g,mix(vec3(.05,.09,.07),vec3(.20,.42,.06),max(sh2*.8,sp*.85)),fl*sf);al=fl*sf*(1.-sp)*.8;rk*=1.-fl;}
   else if(uStyle==7){ // snow
    float q=smoothstep(.62,.30,vB.y+(n2.x-.5)*.6);vec3 sn=vec3(.86,.91,.99)*(.90+.14*n2.x);g=mix(g,sn,sf);rc=mix(rc,sn,q*sf);rk*=1.-q*sf;em+=uSun*step(.996,TN(P.xy*.9,.9).w)*near*.5*sf;}
   else if(uStyle==8){ // dunes with wind ripples
    float rp=sin(P.x*1.9+P.y*1.1+n2.x*14.)*.5+.5;g=mix(g,uB[0]*(.88+.16*rp*near+.1*n2.x),sf);bump=vec3(cos(P.x*1.9+P.y*1.1+n2.x*14.)*.12*near*vec2(.8,.5),0.)*sf;}
   else if(uStyle==9){ // paving
    vec2 q=vec2(s,x)/2.4,f=abs(fract(q)-.5);float j=smoothstep(.49,.46,max(f.x,f.y));g=mix(g,uB[0]*(.7+.5*TL(floor(q)/512.+.001,0.).w)*mix(.5,1.,j),sf);r=.6;al=uMisc.x*.45*sf*n2.x;}
   else if(uStyle==12){ // sea bed
    float rp=sin(P.x*1.2+P.y*1.7+n2.x*11.)*.5+.5;g=mix(g,uB[0]*(.8+.25*rp),sf);}
  }
  c=mix(g,rc,rk);r=mix(r,.8,rk);bump+=vec3((n3.xy-.5)*.5*near*(1.-al),0.)+vec3((n2.xy-.5)*.7*rk,0.);
  if(uLen.y>-1.&&d<1.6&&uMisc.z<.5){float sand=smoothstep(1.6,.5,d+(n2.x-.5));c=mix(c,vec3(.80,.66,.42)*(.8+.3*n3.x),sand*(1.-rk*.7));
   if(d<.12){float fr;vec3 wc=waterc(P,V,max(.12-d,0.),COL(8),COL(9),fr);float fo=smoothstep(.75,.0,-d+.45*sin(uTime*.9+n2.x*16.+s*.05)-.1)*smoothstep(.35,.55,n3.x+n2.y*.4);float wh=smoothstep(.70,.78,TN(P.xy*.02+uTime*.004,.02).x+.12*n3.x)*.5;wc=mix(wc,vec3(.95)*(uSun*.45+uHor*.5),max(fo,wh)*.9);float t=smoothstep(.12,-.02,d);sh=shadow(P,vec3(0,0,1));vec3 lc=shade(P,N,c,r,0.,ao,0.,sh,.3);o=vec4(fog(mix(lc,wc*mix(.75,1.,sh),t),P),0.);return;}}
 }
 N=normalize(N+bump);sh=shadow(P,N);vec3 q=shade(P,N,c,r,0.,ao,tr,sh,al>0.?.0:.35);if(al>.01){vec3 R=reflect(-V,N);R.z=abs(R.z);float f=al*(.10+.90*pow(1.-sat(dot(N,V)),K==1?4.:3.));q=q*(1.-f)+skyc(R)*f+uSun*sh*pow(sat(dot(R,uL)),260.)*5.*al;al=f;}
 o=vec4(min(fog(q+em,P),vec3(20.)),al*exp(-dist*.004));}`;
// ------------------------------------------------------------------ sky, far land
export const SKY_VS = `out vec2 q;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));q=p*2.-1.;gl_Position=vec4(q,.9999999,1.);}`;
export const SKY_FS = COM + `in vec2 q;out vec4 o;uniform mat4 uIV;uniform vec4 uCl,uMt;uniform vec2 uFar;uniform vec3 uClC,uClS,uFarC,uMtC,uW0,uW1;uniform float uStar,uAur;
// uCl: amount, height scale, drift, sharpness. uMt: height, second height, roughness, kind. uFar: level, kind
float cl(vec2 p){return texture(uN,p).x*.62+texture(uN,p*2.7+.3).y*.27+texture(uN,p*7.1).x*.13;}
float ridge(float a,float f,float s){float x=a*f+s;return texture(uN,vec2(x*.05,.13+s)).x*.62+texture(uN,vec2(x*.17,.61+s)).y*.28+texture(uN,vec2(x*.6,.37)).x*.10;}
void main(){vec4 h=uIV*vec4(q,1.,1.);vec3 d=normalize(h.xyz/h.w);vec3 c=skyc(d);float s=max(dot(d,uL),0.);
 if(uMisc.z>.5){float up=pow(sat(d.z),1.5);vec2 p=d.xy/(abs(d.z)+.25)*6.;c+=uGlow*up*(.2+caus(p*3.+uCam.xy*.3)*.8);for(int i=0;i<3;i++){float a=atan(d.y,d.x)*(5.+float(i)*3.)+float(i);c+=uGlow*.10*pow(texture(uN,vec2(a*.05,uTime*.01+float(i)*.3)).x*1.4,6.)*sat(d.z+.3);}o=vec4(c,0.);return;}
 if(d.z>0.){
  if(uStar>0.){vec2 g=vec2(atan(d.y,d.x)*60.,d.z*70.);vec2 i=floor(g);float r=texture(uN,(i+.5)/512.).w;vec2 f=fract(g)-.5;float t=step(.955,r)*smoothstep(.16,.0,length(f+(r-.97)*8.))*(.6+.4*sin(uTime*3.+r*900.));c+=vec3(.9,.95,1.)*t*uStar*smoothstep(.02,.2,d.z)*2.2;float mw=pow(texture(uN,vec2(d.x*.4+d.z*.8,d.y*.5)).x*1.45,5.);c+=vec3(.25,.22,.45)*mw*uStar*.35;}
  if(uAur>0.){vec2 p=d.xy/(d.z+.12);float a=0.;for(int i=0;i<3;i++){float fi=float(i);float l=texture(uN,vec2(p.x*.045+fi*.31+uTime*.0025,.2+fi*.2)).x*7.-3.5;float e=p.y*.55-l+fi*.9-1.;float k=exp(-abs(e)*(e>0.?2.6:16.))*(.55+.7*texture(uN,vec2(p.x*.35+uTime*.012,fi*.4)).x);a+=k;}vec3 ac=mix(vec3(.10,1.,.55),vec3(.55,.25,1.),sat(d.z*1.5));c+=ac*a*uAur*smoothstep(.03,.25,d.z);}
  float sd=smoothstep(.99955,.99985,s);c+=uSun*(sd*7.+pow(s,900.)*1.5);
  if(uCl.x>0.){vec2 p=d.xy/(d.z+.07)*uCl.y+uTime*uCl.z*vec2(.002,.0012);float n=cl(p*.12),t=1.-uCl.x*.62;float a=smoothstep(t,t+uCl.w,n);float n2=cl(p*.12+uL.xy*.018);float li=sat((n-n2)*5.+.55);vec3 cc=mix(uClS,uClC,li*.75+.25*(1.-a))+uGlow*pow(s,8.)*.8*(1.-a*.6);a*=smoothstep(.0,.10,d.z);c=mix(c,cc,a*.93);}
 }
 float az=atan(d.y,d.x);if(uMt.x>0.){for(int i=0;i<2;i++){float hh=i==0?uMt.y:uMt.x;float r=i==0?ridge(az,4.,2.):ridge(az,6.5,7.);if(uMt.w>.5)r=.30+.34*smoothstep(.44,.50,r)+.22*smoothstep(.54,.58,r);float e=(r-.30)*hh;float pw=.0012;float a=1.-smoothstep(e-pw,e+pw,d.z);vec3 mc=mix(uMtC,fogc(d),i==0?.62:.36);mc*=.86+.30*sat(d.z/max(e,.01));if(uMt.w<-.5&&d.z>e-.035*hh/.2){mc=mix(mc,vec3(.9,.94,1.)*(uSun*.25+uHor*.6),.7);}c=mix(c,mc,a*step(-.02,d.z));}}
 if(d.z<0.){float t=(uFar.x-uCam.z)/min(d.z,-1e-4);vec3 P=uCam+d*t;vec3 g;int k=int(uFar.y+.5);float hz=smoothstep(0.,-.012,d.z);
  if(k==1){float fr;g=waterc(P,-d,30.,uW0,uW1,fr);float wh=smoothstep(.70,.78,texture(uN,P.xy*.02+uTime*.004).x);g=mix(g,vec3(.9)*(uSun*.4+uHor*.5),wh*.4);}
  else if(k==2){float n=cl(P.xy*.0007+uTime*.0006),n2=cl(P.xy*.0007+uTime*.0006+uL.xy*.03);float bi=smoothstep(.38,.62,n);g=mix(uClS*.75,uClC*1.05,sat((n-n2)*5.+.15+bi*.55));}
  else if(k==5){g=uFarC*.4;vec2 i=floor(P.xy*.03);float r=texture(uN,i/512.+.001).w;vec2 f=fract(P.xy*.03)-.5;g+=mix(vec3(1.,.6,.25),vec3(.4,.7,1.),step(.985,r))*step(.86,r)*smoothstep(.3,.0,length(f))*uNight*.8;}
  else{g=uFarC*(.75+.5*texture(uN,P.xy*.0016).x)*(uSun*sat(uL.z)*.32+uHor*.45+uZen*.25);}
  g=fog(g,P);c=mix(c,g,hz);}
 o=vec4(min(c,vec3(22.)),0.);}`;
// ------------------------------------------------------------------ signs
export const SIGN_VS = `uniform mat4 uVP;uniform vec3 uOrg;layout(location=0) in vec4 i0;layout(location=1) in vec4 i1;layout(location=2) in vec4 i2;layout(location=3) in vec4 iT;out vec2 uv;out vec3 vP;flat out vec3 vN;flat out float vE;void main(){vec2 k=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));vec4 h=vec4(0.,(k.x-.5),(k.y-.5),1.);vec3 w=vec3(dot(i0,h),dot(i1,h),dot(i2,h));vN=-normalize(vec3(i0.x,i1.x,i2.x));vP=w+uOrg;uv=vec2(mix(iT.x+iT.z,iT.x,k.x),iT.y+(1.-k.y)*abs(iT.w));vE=iT.w<0.?1.:0.;gl_Position=uVP*vec4(w,1.);}`;
export const SIGN_FS = COM + `in vec2 uv;in vec3 vP;flat in vec3 vN;flat in float vE;out vec4 o;uniform sampler2D uT;void main(){vec4 t=texture(uT,uv);if(t.a<.4)discard;vec3 c=t.rgb*t.rgb;vec3 s=shade(vP,vN,c,.6,0.,1.,.6,shadow(vP,vN),.2);s+=c*(vE>.5?mix(.6,2.6,uNight):uNight*.35);o=vec4(fog(s,vP),0.);}`;
// ------------------------------------------------------------------ sprites: a = position, type; b = size, size, turn, age; c = colour
export const FX_VS = `layout(location=0) in vec4 iA;layout(location=1) in vec4 iB;layout(location=2) in vec4 iC;layout(location=3) in vec4 iD;uniform mat4 uVP;uniform vec3 uOrg,uCR,uCU;out vec2 q;flat out vec4 vA,vB,vC;out vec3 vP;
void main(){vec2 k=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;q=k;vA=iA;vB=iB;vC=iC;int t=int(iA.w+.5);vec3 X,Y;float c=cos(iB.z),s=sin(iB.z);if(t==3||t==6){X=normalize(iD.xyz+vec3(1e-5));vec3 e=normalize(iA.xyz-uOrg);Y=normalize(cross(X,e));}else if(t==4||t==7){X=vec3(c,s,0.)*cos(iD.x)+vec3(0,0,1)*sin(iD.x);Y=normalize(vec3(-s*cos(iD.y),c*cos(iD.y),sin(iD.y)));}else if(t==5){X=vec3(c,s,0.);Y=vec3(-s,c,0.);}else{X=uCR*c+uCU*s;Y=uCU*c-uCR*s;}
 vec3 p=iA.xyz-uOrg+X*k.x*iB.x+Y*k.y*iB.y;vP=p+uOrg;gl_Position=uVP*vec4(p,1.);}`;
export const FX_FS = COM + `in vec2 q;flat in vec4 vA,vB,vC;in vec3 vP;out vec4 o;void main(){int t=int(vA.w+.5);float r=length(q),a=vC.a;vec3 c=vC.rgb;vec4 R=vec4(0);
 if(t==0){R=vec4(c*max(exp(-r*r*4.5)-.012,0.)*a,0.);}
 else if(t==1){float n=texture(uN,q*.16+vB.w*.13+vA.xy*.01).x;float k=smoothstep(1.,.15,r+(n-.5)*.9)*a;vec3 l=c*(uSun*.35+mix(uHor,uZen,.5)*.75)*mix(1.,.3,uMisc.y);R=vec4(fog(l,vP)*k,k);}
 else if(t==2){float k=smoothstep(1.,.6,r)*a;R=vec4(c*k,k*.0);}
 else if(t==3){float k=max(1.-q.y*q.y,0.)*smoothstep(-1.,.6,q.x)*smoothstep(1.,.8,q.x)*a;R=vec4(c*k,0.);}
 else if(t==4){vec2 b=abs(q);if(max(b.x,b.y)>1.)discard;float fl=smoothstep(.09,.0,abs(q.y-(.95-1.1*abs(q.x))))*.35;vec3 l=(c-fl)*(uSun*.4+uHor*.6);R=vec4(fog(l,vP),1.);}
 else if(t==5){float k=smoothstep(1.,.3,r)*a;R=vec4(vec3(0.),k);}
 else if(t==6){float k=pow(max(1.-abs(q.y),0.),1.5)*pow(max(sin((q.x*.5+.5)*3.14159),0.),.7)*a*(.6+.6*texture(uN,vec2(q.x*.2,vA.x*.1+uTime*.02)).x);R=vec4(c*k,0.);}
 else if(t==7){float k=1.-smoothstep(.75,1.,abs(q.x)*.9+q.y*q.y*.9);if(k<.3)discard;R=vec4(fog(c*(uSun*.4+uHor*.6),vP),1.);}
 o=R;}`;
export const SKID_VS = `layout(location=0) in vec4 aP;uniform mat4 uVP;uniform vec3 uOrg;out float a;out vec3 vP;void main(){a=aP.w;vP=aP.xyz;vec4 p=uVP*vec4(aP.xyz-uOrg,1.);p.z-=.00012*p.w;gl_Position=p;}`;
export const SKID_FS = COM + `in float a;in vec3 vP;out vec4 o;void main(){o=vec4(fogc(normalize(vP-uCam))*0.+vec3(.012)*a,a);}`;
// ------------------------------------------------------------------ after the picture is drawn
export const SSR_FS = `in vec2 uv;out vec4 o;uniform sampler2D uC,uD,uN;uniform mat4 uIVP,uVP;uniform vec3 uCam,uOrg;uniform float uTime;

#ifdef LITE
#define texture(s,p) textureLod(s,p,0.)
#define NS 16
#define GS 1.36
#else
#define NS 34
#define GS 1.14
#endif
vec3 wp(vec2 p,float d){vec4 h=uIVP*vec4(vec3(p,d)*2.-1.,1.);return h.xyz/h.w;}
void main(){vec4 c=texture(uC,uv);float k=c.a;if(k<.012){o=c;return;}float d=texture(uD,uv).r;vec3 P=wp(uv,d),E=uCam-uOrg,V=normalize(P-E);vec2 w=(P+uOrg).xy;vec3 N=normalize(vec3((texture(uN,w*.23+uTime*.02).xy-.5)*.045+(texture(uN,w*1.1).xy-.5)*.02,1.));vec3 R=reflect(V,N);
 float t=.4,st=.55;vec3 hit=vec3(0);float f=0.;float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));t+=j*st*.5;for(int i=0;i<NS;i++){vec3 Q=P+R*t;vec4 h=uVP*vec4(Q,1.);if(h.w<.1)break;vec3 s=h.xyz/h.w*.5+.5;if(s.x<0.||s.x>1.||s.y<0.||s.y>1.)break;float z=texture(uD,s.xy).r;if(z<s.z){vec3 G=wp(s.xy,z);float th=length(G-E)-length(Q-E);if(th>-(1.2+st*1.6)){vec2 e=smoothstep(vec2(0.),vec2(.08),s.xy)*smoothstep(vec2(1.),vec2(.92),s.xy);f=e.x*e.y;float lo=max(t-st,.05),hi=t;vec2 u=s.xy;for(int k=0;k<6;k++){float m=(lo+hi)*.5;vec4 g=uVP*vec4(P+R*m,1.);vec3 v=g.xyz/g.w*.5+.5;if(texture(uD,v.xy).r<v.z){hi=m;u=v.xy;}else lo=m;}hit=texture(uC,u).rgb;break;}}t+=st;st*=GS;}
 o=vec4(c.rgb+(min(hit,vec3(6.))-0.)*k*f*(1.)-c.rgb*k*f*.55,0.);}`;
export const DOWN_FS = `in vec2 uv;out vec4 o;uniform sampler2D uT;uniform vec2 uPx;uniform float uTh;void main(){vec3 s=vec3(0);float w=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 c=min(texture(uT,uv+vec2(x,y)*uPx*1.2).rgb,vec3(30.));if(uTh>0.){float l=max(c.r,max(c.g,c.b));c*=max(0.,l-uTh)/max(l,1e-3);}float k=(x==0?2.:1.)*(y==0?2.:1.);k/=1.+max(c.r,max(c.g,c.b))*.2;s+=c*k;w+=k;}o=vec4(s/w,1.);}`;
export const UP_FS = `in vec2 uv;out vec4 o;uniform sampler2D uT;uniform vec2 uPx;void main(){vec3 s=texture(uT,uv).rgb*4.;s+=(texture(uT,uv+uPx*vec2(1,0)).rgb+texture(uT,uv-uPx*vec2(1,0)).rgb+texture(uT,uv+uPx*vec2(0,1)).rgb+texture(uT,uv-uPx*vec2(0,1)).rgb)*2.;s+=texture(uT,uv+uPx).rgb+texture(uT,uv-uPx).rgb+texture(uT,uv+uPx*vec2(1,-1)).rgb+texture(uT,uv+uPx*vec2(-1,1)).rgb;o=vec4(s/16.*.86,1.);}`;
// light streaming round whatever stands before the sun
export const RAY_FS = `in vec2 uv;out vec4 o;uniform sampler2D uC,uD;uniform vec2 uS;uniform float uK;void main(){vec2 d=(uS-uv)*.75/28.;float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));vec2 p=uv+d*j;float a=1.,t=0.;vec3 c=vec3(0);for(int i=0;i<28;i++){float z=texture(uD,p).r;c+=(z>.99999?min(texture(uC,p).rgb,vec3(5.)):vec3(0.))*a;t+=a;a*=.955;p+=d;}float f=smoothstep(1.1,.0,length((uS-uv)*vec2(1.6,1.)));o=vec4(c/t*f*uK,1.);}`;
export const FINAL_FS = `in vec2 uv;out vec4 o;uniform sampler2D uC,uD,uB,uR,uN;uniform mat4 uIVP,uPVP;uniform vec2 uPx,uRes,uS;uniform vec3 uDelta,uTint;uniform float uMb,uExp,uSat,uVig,uFade,uFlash,uTime,uScan,uBoost,uSunV,uBl,uRain,uUw;uniform vec3 uFlashC,uSunC;
#ifdef LITE
#define texture(s,p) textureLod(s,p,0.)
#define MBN 4
#define BSN 4
// edges are smoothed here, as there is no multisampling in the light mode
float lu(vec3 c){float l=max(c.r,max(c.g,c.b));return l/(1.+l);}
vec3 tk(vec2 p){vec3 c=texture(uC,p).rgb;return c/(1.+max(c.r,max(c.g,c.b)));}
vec3 edge(vec2 p,vec3 c){float a=lu(texture(uC,p+uPx*vec2(-.5,-.5)).rgb),b=lu(texture(uC,p+uPx*vec2(.5,-.5)).rgb),d=lu(texture(uC,p+uPx*vec2(-.5,.5)).rgb),e=lu(texture(uC,p+uPx*.5).rgb);if(max(max(a,b),max(d,e))-min(min(a,b),min(d,e))<.04)return c;vec2 v=vec2(d+e-a-b,a+d-b-e);v=clamp(v/(min(abs(v.x),abs(v.y))+max((a+b+d+e)*.03,.008)),-6.,6.)*uPx;vec3 s=(tk(p-v*.1667)+tk(p+v*.1667))*.5;return s/(1.-min(max(s.r,max(s.g,s.b)),.98));}
#else
#define MBN 8
#define BSN 7
#define edge(p,c) c
#endif
vec3 tm(vec3 x){x=max(x,0.);vec3 a=x*(2.35*x+.06),b=x*(2.18*x+.62)+.13;return clamp(a/b,0.,1.);}
void main(){vec2 p=uv;if(uUw>0.)p+=uUw*vec2(sin(p.y*17.+uTime*1.4),cos(p.x*19.+uTime*1.2))*.0011;if(uRain>0.){vec2 g=p*vec2(16.,9.);vec2 i=floor(g);float h=fract(sin(dot(i,vec2(12.98,78.2)))*43758.5);float t=fract(uTime*.6+h);vec2 f=fract(g)-.5-(vec2(h,fract(h*7.))-.5)*.6;float k=smoothstep(.10,.0,length(f))*(1.-t)*step(.86,h)*uRain;p+=f*k*.25;}
 float d=texture(uD,p).r;vec4 c0=texture(uC,p);vec3 c=edge(p,c0.rgb);
 if(uMb>0.&&d<.9999999){vec4 h=uIVP*vec4(vec3(p,d)*2.-1.,1.);vec3 P=h.xyz/h.w;vec4 q=uPVP*vec4(P+uDelta,1.);vec2 v=(p-(q.xy/q.w*.5+.5))*uMb;float z=length(P);if(q.w>.1){v*=smoothstep(4.,16.,z);float l=length(v);v*=min(1.,.045/max(l,1e-5));if(c0.a>-.5&&l>.0008){float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5;vec3 s=c;float w=1.;for(int i=0;i<MBN;i++){vec2 u=p+v*((float(i)+.5+j)/float(MBN)-.5);vec4 t=texture(uC,u);float k=t.a<-.5?0.:1.;s+=t.rgb*k;w+=k;}c=s/w;}}}
 vec2 e=p-.5;float r2=dot(e,e);if(uBoost>0.){vec3 s=c;float w=1.;for(int i=1;i<BSN;i++){vec2 u=p-e*float(i)*(.072/float(BSN-1))*uBoost*smoothstep(.02,.22,r2);s+=texture(uC,u).rgb;w+=1.;}c=s/w;}
 c+=texture(uB,p).rgb*uBl;c+=texture(uR,p).rgb;
 if(uSunV>0.){vec2 a=vec2(uRes.x/uRes.y,1.);for(int i=0;i<5;i++){float k=i==0?-.35:i==1?-.7:i==2?.45:i==3?-1.15:-.95;float rd=i==0?.035:i==1?.09:i==2?.02:i==3?.15:.028;vec2 g=.5+(uS-.5)*k;float l=length((uv-g)*a);vec3 q=i==0?vec3(.3,.9,1.):i==1?vec3(1.,.6,.2):i==2?vec3(1.,.9,.5):i==3?vec3(.3,.5,1.):vec3(.9,.3,.7);c+=uSunC*q*smoothstep(rd,rd*.75,l)*(.35+.65*smoothstep(rd*.5,rd,l))*.022*uSunV;}}
 c*=uExp*uTint;c=tm(c);float l=dot(c,vec3(.25,.62,.13));c=mix(vec3(l),c,uSat);c=clamp(c,0.,1.);c=mix(c,c*c*(3.-2.*c),.42);c*=1.-uVig*r2*.8;c=mix(c,uFlashC,uFlash);c*=uFade;c=pow(clamp(c,0.,1.),vec3(1./2.2));
 if(uScan>0.){float y=uv.y*uRes.y/max(1.,floor(uRes.y/270.));c*=1.-uScan*.30*smoothstep(.35,1.,abs(fract(y)-.5)*2.);c*=1.+uScan*.08;}
 c+=(fract(52.98*fract(dot(gl_FragCoord.xy+uTime*7.,vec2(.0671,.00584))))-.5)/200.;o=vec4(c,1.);}`;

// a small, fixed piece of work to time the graphics card with
export const BENCH_FS = `
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec2 p,vec2 per){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(h12(mod(i,per)),h12(mod(i+vec2(1,0),per)),f.x),mix(h12(mod(i+vec2(0,1),per)),h12(mod(i+1.,per)),f.x),f.y);}
float fbmT(vec2 p,vec2 per,int o){float a=.5,s=0.,w=0.;for(int i=0;i<o;i++){s+=a*vn(p,per);w+=a;p=p*2.+7.;per*=2.;a*=.5;}return s/w;}
float ridT(vec2 p,vec2 per,int o){float a=.5,s=0.,w=0.;for(int i=0;i<o;i++){float n=1.-abs(vn(p,per)*2.-1.);s+=a*n*n;w+=a;p=p*2.+7.;per*=2.;a*=.5;}return s/w;}
vec3 worT(vec2 p,vec2 per){vec2 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,per);vec2 o=h22(c);float d=length(g+o-f);if(d<a){b=a;a=d;id=h12(c+3.7);}else if(d<b)b=d;}return vec3(a,b,id);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+1.),f.x),f.y),f.z);}
float fbm3(vec3 p,int o){float a=.5,s=0.,w=0.;for(int i=0;i<o;i++){s+=a*vn3(p);w+=a;p=p*2.03+vec3(17.1,3.7,9.2);a*=.5;}return s/w;}
in vec2 uv;out vec4 o;uniform float uSeed;
float den(vec3 p,float t,out float hot){float e=1.-pow(1.-t,2.6),r=mix(.26,.86,e);float l=length(p)/r;if(l>1.75){hot=0.;return 0.;}
 vec3 q=p*mix(3.6,2.1,e)+vec3(uSeed*13.7,uSeed*5.1,-t*1.3);vec3 w=vec3(vn3(q*1.1),vn3(q*1.1+31.),vn3(q*1.1+57.))-.5;float n=fbm3(q+w*1.5,5),b=1.-abs(fbm3(q*1.6+w+9.,4)*2.-1.);
 float d=1.-l+(n-.5)*1.9-(b)*.30;float hole=smoothstep(.25,1.,t)*(.55+.9*(n-.42));d-=hole*1.15;d=smoothstep(.0,.34,d);
 hot=clamp((1.12-t*1.18)*(1.35-l*.75)+(n-.5)*1.5*(.35+t),0.,1.6)*d;return d;}
void main(){vec2 g=uv*8.;vec2 c=floor(g);float t=(c.x+(7.-c.y)*8.)/64.;vec2 p=(fract(g)-.5)*2.12;float T=1.,H=0.,B=0.;const int N=36;float ds=2./float(N);float j=h12(gl_FragCoord.xy);
 for(int i=0;i<N;i++){float z=1.-(float(i)+j)*ds;float hh;vec3 q=vec3(p,z);float d=den(q,t,hh);if(d>.004){float ld=0.,x;for(int k=1;k<=3;k++)ld+=den(q+normalize(vec3(-.5,.6,.65))*.17*float(k),t,x);float a=1.-exp(-d*ds*8.5);H+=T*a*hh*1.05;B+=T*a*exp(-ld*.85);T*=1.-a;if(T<.01)break;}}
 float e=smoothstep(1.06,.86,max(abs(p.x),abs(p.y)));o=vec4(clamp(H*.8,0.,1.),(1.-T)*e,B,1.)*vec4(e,1.,e,1.);}`;
