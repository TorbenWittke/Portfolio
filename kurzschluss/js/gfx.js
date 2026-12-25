// KURZSCHLUSS – WebGL2: Reaktorhalle, Glaskarten, Funken, Blitze, Überstrahlung, Druckwellen
{
  const G = KS.G = { q: 1, fx: 1, t: 0, objs: new Map(), u: { energy: .35, prog: 0, boom: 0, ks: 0, dim: 0, flash: 0, ca: 0, zoom: 1, shake: 0, a: [.1, .3, .9], b: [.1, .75, 1], core: [600, 250], R: 90 } }, cv = document.querySelector('#gl');
  const gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); G.ok = !!gl; if (!gl) throw document.body.classList.add('kein-gl');
  const half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear');
  const VS = `#version 300 es
in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}`, H = `#version 300 es
precision highp float;out vec4 o;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.03+7.1;a*=.5;}return s;}
float n2(vec2 p){return n3(vec3(p,3.7));}
`;
  const prog = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const L = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; L[n.replace('[0]', '')] = gl.getUniformLocation(p, n); } return { p, L }; };

  // ---------- Reaktorhalle ----------
  const BG = prog(VS, H + `in vec2 v;uniform vec2 res,core;uniform float R,t,en,pr,boom,ks,dim;uniform vec3 A,B;
void main(){
 vec2 p=(vec2(v.x,1.-v.y)*res-core)/R;float r=length(p),a=atan(p.y,p.x);vec3 c=vec3(0);
 // Schacht aus Panzerringen in Fluchtperspektive
 float z=log(max(r,.2))*2.1-t*(.05+en*.22+ks*.5),ring=floor(z),fz=fract(z);float seg=8.+4.*mod(ring,3.),rot=t*.03*(mod(ring,2.)*2.-1.)+ring*.37,aa=(a+rot)/6.28318*seg,ca=floor(aa),fa=fract(aa);
 float id=h1(vec2(ring,mod(ca,seg))),ex=min(min(fz,1.-fz)*1.2,min(fa,1.-fa)*r*6.28/seg*.9),pan=smoothstep(.03,.075,ex),bev=smoothstep(.16,.05,ex)*pan;
 float grain=n2(vec2(aa*9.,z*40.))*.5+n2(p*7.)*.5,light=1.35/(1.+r*r*.16)+.03;
 vec3 steel=mix(vec3(.035,.042,.055),vec3(.085,.09,.105),id)*(.6+.7*grain);
 float facing=.35+.65*pow(fz,1.5);vec3 lb=mix(B,vec3(dot(B,vec3(.33))),.38),la=mix(A,vec3(dot(A,vec3(.33))),.25);c+=pan*steel*light*(lb*1.25+la*.7+.16)*facing*(1.+en*1.1);c+=bev*light*(lb*.45+.12)*.24;
 float slot=step(.82,id)*smoothstep(.06,.0,abs(fz-.5)-.05)*smoothstep(.36,.3,abs(fa-.5));float bl=.5+.5*sin(t*(1.+id*5.)+id*40.+ring);c+=slot*mix(A,B,bl)*(.35+1.4*en)*bl*(1.2/(1.+r*.12));
 float cable=smoothstep(.05,.0,abs(fract(aa*.5+.25)-.5)*r*.9)*step(.6,h1(vec2(ca,ring+9.)));float run=exp(-9.*fract(fz*.5-t*(.6+en*2.)+id));c+=cable*(vec3(.02)+B*run*(.5+en*2.))*light;
 // Lichtschächte und Dunst
 float ray=n2(vec2(a*5.+t*.05,t*.18))*n2(vec2(a*13.-t*.11,2.));c+=mix(A,B,.6)*ray*(.55+en*1.5)/(1.+r*.85);
 float fog=fb(vec3(p*.42+vec2(t*.05,0),t*.07));c+=A*fog*fog*.24/(1.+r*.14);
 // Magnetringe mit Fortschritt
 for(int i=0;i<2;i++){float fi=float(i),rr=1.42+fi*.3,w=.055+.02*fi,d=abs(r-rr)-w;float k=60.-24.*fi,n=(a+1.5708+6.28318)/6.28318;n=fract(n);float cell=floor(n*k)/k,g=smoothstep(.12,.2,abs(fract(n*k)-.5)*-1.+.62);float m=smoothstep(.012,-.012,d)*g;
  c=mix(c,vec3(.02,.024,.032)+.05*vec3(1.-smoothstep(0.,w,abs(r-rr+w*.5))),m*.95);if(i==0){float on=step(cell+1e-3,pr);float tip=exp(-60.*abs(cell-pr));vec3 lc=mix(B,vec3(1.,.95,.85),clamp(pr-.7,0.,.3)*2.);c+=m*(on*lc*(1.1+.5*sin(t*6.-cell*40.))+tip*2.*step(.001,pr));}else c+=m*A*.7*step(.72,h1(vec2(cell*99.,floor(t*3.))))*(.4+en);}
 // Plasmakern
 float s=1.+.03*sin(t*3.)+en*.06+boom*3.;float q=r/s;float cor=fb(vec3(p/s*1.6*(1.+.1*sin(t)),t*.6)+vec3(0,0,q*2.));c+=B*pow(max(0.,1.2-abs(q-1.)*1.9),4.)*cor*(.6+en*1.3);
 if(q<1.){float zz=sqrt(1.-q*q);vec3 n=vec3(p/s,zz);float cs=cos(t*.35),sn=sin(t*.35);n.xz=mat2(cs,-sn,sn,cs)*n.xz;vec3 w=n*2.3;float f1=fb(w+t*.25),f=fb(w*1.3+f1*2.6-t*.4);float vein=pow(1.-abs(f*2.-1.),9.);float fr=pow(1.-zz,2.2);
  vec3 pc=mix(A*.05,mix(A,B,.6)*.55,smoothstep(.34,.72,f))*(.35+.6*en)+vein*(B*1.25+.35)*(.85+en*1.6)+fr*B*(.95+en*1.2);pc+=vec3(1)*pow(zz,14.)*max(0.,en-.55)*.7;pc=mix(pc,vec3(.0)+vein*vec3(1.6,1.5,1.8)*1.6+fr*vec3(1.9,.4,2.2)*2.2,ks*.85);c=mix(c,pc,smoothstep(1.,.985,q));}
 c*=1.-dim*.72;c+=boom*(1.-boom)*3.*exp(-r*.35)*(B+.6);
 o=vec4(c,1);}`);

  // ---------- Karten, Module, Chips ----------
  const CV = `#version 300 es
in vec2 p;uniform vec2 res,pos,size;uniform vec3 rot;uniform float pad;out vec2 q;out vec3 N;
void main(){vec2 l=p*.5*size*pad;q=l;vec3 c=cos(rot),s=sin(rot);mat3 X=mat3(1,0,0,0,c.x,s.x,0,-s.x,c.x),Y=mat3(c.y,0,-s.y,0,1,0,s.y,0,c.y),Z=mat3(c.z,s.z,0,-s.z,c.z,0,0,0,1);mat3 M=Z*Y*X;vec3 P=M*vec3(l,0);N=M*vec3(0,0,1);float w=1.-P.z/900.;vec2 S=pos+P.xy/w;gl_Position=vec4((S/res*2.-1.)*vec2(1,-1)*w,0,w);}`;
  const CARD = prog(CV, H + `in vec2 q;in vec3 N;uniform vec2 size,pos,core;uniform float t,sel,burn,shape,coat,back,off,hot,seed,ks,alpha;uniform vec3 c1,c2,B;uniform sampler2D tex;
float box(vec2 p,vec2 b,float r){p=abs(p)-b;float d=length(max(p,0.))+min(max(p.x,p.y),0.);return d;}
float sd(vec2 p){vec2 b=size*.5;float ch=shape<.5?size.x*.09:shape<1.5?size.x*.24:size.x*.3;vec2 a=abs(p);float d=box(p,b,0.);float cut=(a.x+a.y-(b.x+b.y-ch))*.7071;if(shape<.5){float two=sign(p.x)*sign(p.y);cut=two<0.?cut:d;}return max(d,cut);}
vec3 hue(float h){return .5+.5*cos(6.28318*(h+vec3(0,.33,.67)));}
void main(){
 float d=sd(q);vec2 uv=q/size+.5;float px=max(fwidth(d),.6);float in_=smoothstep(px,-px,d);vec3 n=normalize(N);
 // Kontaktschatten und Leuchtsaum außerhalb
 float ds=sd(q-vec2(0,size.y*.045));float sh=(1.-in_)*.62*exp(-max(ds,0.)/(size.x*.07));vec3 halo=(sel*1.1+hot*1.8)*c1*exp(-max(d,0.)/(size.x*.045))*(1.-in_);
 if(in_<.002){o=vec4(halo,sh)*alpha*(1.-smoothstep(0.,.35,burn));return;}
 vec2 e=vec2(1.5,0);vec2 g=vec2(sd(q+e.xy)-sd(q-e.xy),sd(q+e.yx)-sd(q-e.yx));float bw=size.x*.045,bev=smoothstep(-bw,-bw*.15,d);vec3 nn=normalize(n+vec3(g*bev*.75,0));
 vec4 T=texture(tex,uv);float eng=T.g;
 vec3 L=normalize(vec3(core-pos-q,size.x*2.2)),V=vec3(0,0,1),Hh=normalize(L+V);float df=max(dot(nn,L),0.),sp=pow(max(dot(nn,Hh),0.),60.);
 // Schwarzes Glas mit ziehenden Spiegelungen
 float rx=nn.x*3.2+nn.y*1.4+(uv.x*.55+uv.y*.42);float str=smoothstep(.06,.0,abs(fract(rx*.9+seed*.1)-.5)-.07)*.5+smoothstep(.03,.0,abs(fract(rx*.9+.22+seed*.1)-.5)-.012);
 float sc=n2(uv*vec2(260.,9.)+seed)*.5+.5;vec3 body=mix(vec3(.012,.014,.02),vec3(.038,.042,.055),1.-uv.y)*(.8+.4*sc);body+=B*df*.05+str*(.022+.03*B);body+=eng*(vec3(.09,.1,.125)+B*df*.16);
 vec3 em=c1*T.r*1.55+c2*T.b*1.35+vec3(1)*(pow(T.r,6.)*.55+pow(T.b,6.)*.4);float k=1.;
 if(coat>.5&&coat<1.5){float m=n2(vec2(uv.x*3.+nn.x*7.,uv.y*2.+nn.y*7.))+.55*n2(vec2(uv.y*9.+nn.x*12.,uv.x*4.));float ch=smoothstep(.25,.95,m);body=mix(body,vec3(.62,.7,.8)*ch*ch*.72+.03,.72);em=em*1.2;}
 if(coat>1.5&&coat<2.5){float ln=smoothstep(.1,0.,abs(fract(uv.y*13.-t*.7)-.5)-.03);float ed=smoothstep(.05,0.,abs(d+size.x*.075)/size.x);body+=vec3(.1,.8,1.)*(ln*.1+ed*(1.1+.5*sin(t*9.+uv.y*20.)));em*=1.25+.2*sin(t*17.);}
 if(coat>2.5&&coat<3.5){vec3 w=vec3(uv*vec2(3.2,4.4),t*.22+seed);float f=fb(w+fb(w*1.7)*1.8);float cr=smoothstep(.09,0.,abs(f-.5));body=mix(body,vec3(.05,.012,.008),.7)+vec3(1.9,.42,.06)*cr+vec3(1.,.12,.02)*smoothstep(.55,.8,f)*.7;}
 if(coat>3.5&&coat<4.5){float hx=fract(uv.x*.7+uv.y*.9+nn.x*2.6+nn.y*2.2+.12*sin(uv.y*14.+t));vec2 tri=abs(fract(uv*vec2(7.,10.)+vec2(0,.5*floor(uv.x*7.)))-.5);float fac=.45+.55*step(tri.x+tri.y,.5);body+=hue(hx)*fac*.34;em=mix(em,em*(.55+hue(hx+.3)*1.1),.7);}
 if(coat>4.5){float br=n2(vec2(uv.x*4.,uv.y*170.));float glz=pow(.5+.5*sin((uv.x+uv.y*.6+nn.x*2.4+nn.y*2.)*6.+t*.5),5.);body=vec3(.55,.34,.08)*(.32+.42*br+df*.4)+vec3(1.,.82,.42)*glz*.75;em=mix(em,vec3(.05,.02,0.),.0)+eng*.1;}
 vec3 col=body+em*k*(1.-off*.8)*(1.+hot*1.1);
 // Kante: gefasstes, beleuchtetes Glas
 float rim=smoothstep(px*1.6,0.,abs(d+px*1.4));col+=bev*(.03+df*.5)*(B*.55+.2)*.5+rim*(vec3(.12,.13,.16)+c1*(.35+sel*1.6+hot*2.));col+=sp*(.55+bev)*(B*.6+.5);col+=ks*(.05+rim*1.5)*vec3(1.2,.2,1.8)*(.6+.4*sin(t*30.+seed*9.));
 col=mix(col,vec3(dot(col,vec3(.3)))*.55,off*.75);
 float fade=in_;if(burn>0.){float f=fb(vec3(uv*vec2(5.,7.),seed))*.75+.25*h1(floor(uv*90.));float th=burn*1.15-.05;float edge=f-th;fade*=step(0.,edge);col+=smoothstep(.12,0.,edge)*(c1*3.+vec3(2.,1.1,.5))+burn*c1*.5;}
 o=vec4(col*fade+halo*(1.-burn),max(fade,sh*(1.-burn)*(1.-in_)))*alpha;}`);

  // ---------- Funken und Blitze ----------
  const PMAX = 7000, PD = new Float32Array(PMAX * 8), PS = []; const PART = prog(`#version 300 es
in vec2 p;layout(location=1) in vec4 a;layout(location=2) in vec4 b;uniform vec2 res;out vec2 q;out vec4 c;void main(){vec2 d=a.zw;float l=length(d);vec2 x=l>.01?d/l:vec2(1,0),y=vec2(-x.y,x.x);float s=b.w;q=p;vec2 P=a.xy+x*p.x*(s+l)+y*p.y*s;c=vec4(b.rgb,1);gl_Position=vec4((P/res*2.-1.)*vec2(1,-1),0,1);}`, `#version 300 es
precision highp float;in vec2 q;in vec4 c;out vec4 o;void main(){float d=length(q);float f=exp(-d*d*5.5)-.004;o=vec4(max(f,0.)*c.rgb+pow(max(f,0.),5.)*dot(c.rgb,vec3(.3)),0);}`);
  const BOLT = prog(`#version 300 es
in vec2 p;layout(location=1) in vec4 a;layout(location=2) in vec4 b;uniform vec2 res;out vec2 q;out vec4 c;out float L;void main(){vec2 d=a.zw-a.xy;float l=max(length(d),.01);vec2 x=d/l,y=vec2(-x.y,x.x);float w=b.w*9.;vec2 P=(a.xy+a.zw)*.5+x*p.x*(l*.5+w)+y*p.y*w;q=vec2(p.x*(l*.5+w),p.y*w);L=l*.5;c=vec4(b.rgb,b.w);gl_Position=vec4((P/res*2.-1.)*vec2(1,-1),0,1);}`, `#version 300 es
precision highp float;in vec2 q;in vec4 c;in float L;out vec4 o;void main(){float d=length(vec2(max(abs(q.x)-L,0.),q.y))/c.a;float g=max(exp(-d*.62)-.0045,0.)*.55+exp(-d*d*1.8)*1.6;o=vec4(c.rgb*g+vec3(1.4)*exp(-d*d*2.6)*step(.2,dot(c.rgb,vec3(1))),0);}`);
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const vao = inst => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); if (inst) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, PMAX * 32, gl.DYNAMIC_DRAW); for (const i of [1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); } v.b = b; } return v; }, VQ = vao(), VP = vao(1), VB = vao(1);
  const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
  // m: 0 frei, 1 wird zum Kern gezogen
  G.burst = (x, y, n, c, o = {}) => { n = Math.round(n * G.fx * (G.q < .6 ? .5 : 1)); for (let i = 0; i < n && PS.length < PMAX; i++) { const a = o.a !== undefined ? o.a + rnd(-1, 1) * (o.sp ?? .5) : rnd(0, 6.283), v = (o.v || 420) * Math.pow(Math.random(), .6); PS.push({ x: x + rnd(-1, 1) * (o.w || 4), y: y + rnd(-1, 1) * (o.h || 4), vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, k: 1 / ((o.life || .8) * rnd(.4, 1.3)), s: (o.s || 2.2) * rnd(.5, 1.5), c, g: o.g ?? 500, m: o.m || 0, d: o.d ?? 1.6 }); } };
  const bolts = [];
  G.bolt = (x0, y0, x1, y1, c, o = {}) => bolts.push({ x0, y0, x1, y1, c, w: o.w || 1.6, l: 1, k: 1 / (o.life || .32), j: o.j ?? .2, br: o.br ?? 3, next: 0, seg: null });
  const zig = (x0, y0, x1, y1, j) => { let P = [[x0, y0], [x1, y1]]; let L = Math.hypot(x1 - x0, y1 - y0) * j; for (let n = 0; n < 6; n++) { const Q = []; for (let i = 0; i < P.length - 1; i++) { const [a, b] = [P[i], P[i + 1]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, r = rnd(-1, 1) * L * .5; Q.push(a, [(a[0] + b[0]) / 2 - dy / l * r, (a[1] + b[1]) / 2 + dx / l * r]); } Q.push(P.at(-1)); P = Q; L *= .52; } return P; };
  const build = b => { b.seg = []; const P = zig(b.x0, b.y0, b.x1, b.y1, b.j); for (let i = 0; i < P.length - 1; i++) b.seg.push([...P[i], ...P[i + 1], 1]); const len = Math.hypot(b.x1 - b.x0, b.y1 - b.y0); for (let n = 0; n < b.br; n++) { const i = Math.floor(rnd(.15, .85) * (P.length - 1)), [x, y] = P[i], a = Math.atan2(b.y1 - b.y0, b.x1 - b.x0) + rnd(-1, 1), l = len * rnd(.12, .35), Q = zig(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, .3); for (let k = 0; k < Q.length - 1; k += 1) b.seg.push([...Q[k], ...Q[k + 1], .55 * (1 - k / Q.length)]); } };
  const waves = []; G.wave = (x, y, amp = 1, sp = 1) => { waves.push({ x, y, t: 0, amp, sp }); if (waves.length > 4) waves.shift(); };
  G.kick = (n, x = 0) => { const u = G.u; u.shake = Math.min(60, u.shake + n * G.fx); u.ca = Math.min(3, u.ca + n * .05); u.flash = Math.min(1, u.flash + x * G.fx); };

  // ---------- Nachbearbeitung ----------
  const DOWN = prog(VS, `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=texture(t,v).rgb*4.;c+=texture(t,v-px).rgb+texture(t,v+px).rgb+texture(t,v+vec2(px.x,-px.y)).rgb+texture(t,v-vec2(px.x,-px.y)).rgb;c/=8.;if(th>0.){float m=max(c.r,max(c.g,c.b));c*=max(m-th,0.)/max(m,.001);c=min(c,vec3(12));}o=vec4(c,1);}`);
  const UP = prog(VS, `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D t;uniform vec2 px;void main(){vec3 c=vec3(0);c+=texture(t,v+vec2(-px.x*2.,0)).rgb+texture(t,v+vec2(px.x*2.,0)).rgb+texture(t,v+vec2(0,px.y*2.)).rgb+texture(t,v-vec2(0,px.y*2.)).rgb;c+=2.*(texture(t,v+px).rgb+texture(t,v-px).rgb+texture(t,v+vec2(px.x,-px.y)).rgb+texture(t,v+vec2(-px.x,px.y)).rgb);o=vec4(c/12.,1);}`);
  const POST = prog(VS, H + `in vec2 v;uniform sampler2D s,b;uniform vec2 res,off,core;uniform vec4 w[4];uniform float t,ca,flash,ks,zoom;uniform vec3 B;
void main(){vec2 u=v;vec2 cc=vec2(core.x,res.y-core.y)/res;u=(u-cc)/zoom+cc+off;float g=0.;for(int i=0;i<4;i++){if(w[i].w<=0.)continue;vec2 c=vec2(w[i].x,res.y-w[i].y),d=v*res-c;float l=length(d),x=(l-w[i].z)/(34.+w[i].z*.12);float k=exp(-x*x)*w[i].w;u-=normalize(d+.001)*k*30./res*sin(clamp(x,-2.,2.)*1.5+1.57);g+=k;}
 vec2 d=(v-.5)*(ca*.011+g*.012+ks*.004);vec3 c=vec3(texture(s,u-d).r,texture(s,u).g,texture(s,u+d).b);c+=vec3(texture(b,u-d*2.).r,texture(b,u).g,texture(b,u+d*2.).b)*(.55+.25*ks);c+=g*B*.13;
 vec2 e=v-.5;c*=1.-dot(e,e)*1.5;c+=flash*flash*(B*1.1+.8);c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c+=(h1(v*res+fract(t)*91.)-.5)*.022;o=vec4(pow(max(c,0.),vec3(.94)),1);}`);
  const target = (w, h, f) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); f && half ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const b = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, b, w, h }; };
  let W = 0, HH = 0, FT = {}; const size = () => { const dpr = Math.min(2, devicePixelRatio || 1) * G.q, w = Math.max(2, innerWidth * dpr | 0), h = Math.max(2, innerHeight * dpr | 0); W = innerWidth; HH = innerHeight; if (cv.width === w && cv.height === h) return; cv.width = w; cv.height = h; for (const f of [FT.s, FT.g, ...(FT.m || [])]) if (f) { gl.deleteTexture(f.t); gl.deleteFramebuffer(f.b); } const bq = Math.min(1, 1100 / w) * .75; FT = { s: target(w, h, 1), g: target(Math.max(2, w * bq | 0), Math.max(2, h * bq | 0), 1), m: [] }; let a = w, b = h; for (let i = 0; i < 6 && a > 16 && b > 16; i++) { a >>= 1; b >>= 1; FT.m.push(target(a, b, 1)); } };
  G.texture = c => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t; };
  const set = (P, o) => { gl.useProgram(P.p); for (const k in o) { const l = P.L[k], v = o[k]; if (!l) continue; typeof v === 'number' ? gl.uniform1f(l, v) : v.length === 2 ? gl.uniform2fv(l, v) : v.length === 3 ? gl.uniform3fv(l, v) : gl.uniform4fv(l, v); } }, bind = (P, n, t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.L[n], i); }, full = f => { gl.bindFramebuffer(gl.FRAMEBUFFER, f?.b || null); gl.viewport(0, 0, f?.w || cv.width, f?.h || cv.height); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  const COPY = prog(VS, `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D t;void main(){o=texture(t,v);}`);

  let last = 0, slow = 0, cnt = 0, mx = 0, my = 0; addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; }); G.mouse = () => [mx, my]; G.frames = 0;
  const spring = (o, k, v, tgt, st, da, dt) => { o[v] = (o[v] || 0) + ((tgt - o[k]) * st - (o[v] || 0) * da) * dt; o[k] += o[v] * dt; };
  const frame = now => {
    requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (document.hidden || !G.on) return; const dt = Math.min(.033, raw); G.t += dt; G.frames++; const u = G.u, T = G.t;
    // Bildrate messen und Auflösung anpassen
    if (raw < .5) { slow += raw; if (++cnt === 45) { const ms = slow / 45 * 1000; if (ms > 23 && G.q > .45) G.q = Math.max(.45, G.q - .15); else if (ms < 13 && G.q < 1 && !G.fixed) { G.q = Math.min(1, G.q + .1); G.fixed = 1; } slow = cnt = 0; } }
    size(); G.tick?.(dt); u.shake *= Math.exp(-dt * 5.5); u.ca *= Math.exp(-dt * 3.2); u.flash *= Math.exp(-dt * 6); const damp = (k, v, s) => { u[k] += (v - u[k]) * (1 - Math.exp(-dt * s)); };
    if (G.want) for (const k in G.want) Array.isArray(G.want[k]) ? G.want[k].forEach((v, i) => { u[k][i] += (v - u[k][i]) * (1 - Math.exp(-dt * 4)); }) : damp(k, G.want[k], k === 'ks' ? 7 : 4);
    gl.bindVertexArray(VQ); gl.disable(gl.BLEND); set(BG, { res: [W, HH], core: u.core, R: u.R, t: T, en: u.energy, pr: u.prog, boom: u.boom, ks: u.ks, dim: u.dim, A: u.a, B: u.b }); full(FT.g); gl.useProgram(COPY.p); bind(COPY, 't', FT.g.t, 0); full(FT.s);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const L = [...G.objs.values()].sort((a, b) => (a.z || 0) - (b.z || 0));
    set(CARD, { res: [W, HH], core: u.core, t: T, B: u.b, ks: u.ks }); for (const o of L) {
      const st = o.st || 190, da = o.da || 21; spring(o, 'x', 'vx', o.tx, st, da, dt); spring(o, 'y', 'vy', o.ty, st, da, dt); spring(o, 's', 'vs', o.ts ?? 1, 260, 20, dt); o.hot = (o.hot || 0) * Math.exp(-dt * 5); o.sel += ((o.tsel || 0) - o.sel) * Math.min(1, dt * 14); o.flip += ((o.tflip || 0) - o.flip) * Math.min(1, dt * 9);
      let rx = Math.sin(T * .9 + o.seed * 7) * .05, ry = Math.cos(T * .7 + o.seed * 5) * .06; const hw = o.w * o.s / 2, hh = o.h * o.s / 2, hx = (mx - o.x) / hw, hy = (my - o.y) / hh, hov = o.hit && Math.abs(hx) < 1.05 && Math.abs(hy) < 1.05 && G.hover === o.key; if (hov) { ry += hx * .42; rx -= hy * .32; } o.rx += (rx - o.rx) * Math.min(1, dt * 12); o.ry += (ry - o.ry) * Math.min(1, dt * 12); const rz = (o.tz || 0) + Math.max(-.35, Math.min(.35, (o.vx || 0) * .00035)); o.rz += (rz - o.rz) * Math.min(1, dt * 12);
      if (o.burn > 0) { o.burn += dt * (o.bs || 1.7); if (o.burn > 1.05) { G.objs.delete(o.key); continue; } if (Math.random() < .8) G.burst(o.x, o.y, 2, o.c1, { v: 90, g: -160, life: .7, w: hw, h: hh, s: 1.6 }); }
      const j = (o.hot || 0) * 5; set(CARD, { pos: [o.x + (Math.random() - .5) * j, o.y + (Math.random() - .5) * j - (o.lift || 0)], size: [o.w * o.s, o.h * o.s], rot: [o.rx, o.ry + Math.sin(Math.min(1, Math.max(0, o.flip)) * Math.PI) * 1.45, o.rz], pad: 1.35, c1: o.c1, c2: o.c2, sel: o.sel, burn: Math.max(0, o.burn || 0), shape: o.shape || 0, coat: o.coat || 0, back: o.flip, off: o.off || 0, hot: Math.min(1.4, o.hot || 0), seed: o.seed, alpha: o.alpha ?? 1 }); bind(CARD, 'tex', o.flip > .5 && o.tb ? o.tb : o.tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, FT.s.b); gl.viewport(0, 0, FT.s.w, FT.s.h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.blendFunc(gl.ONE, gl.ONE); gl.bindFramebuffer(gl.FRAMEBUFFER, FT.s.b); gl.viewport(0, 0, FT.s.w, FT.s.h);
    let n = 0; for (let i = PS.length - 1; i >= 0; i--) { const p = PS[i]; p.l -= p.k * dt; if (p.l <= 0) { PS[i] = PS[PS.length - 1]; PS.pop(); continue; } const f = Math.exp(-p.d * dt); p.vx *= f; p.vy = p.vy * f + p.g * dt; if (p.m) { const dx = u.core[0] - p.x, dy = u.core[1] - p.y, l = Math.hypot(dx, dy) || 1; p.vx += (dx / l * 2600 - dy / l * 900) * dt; p.vy += (dy / l * 2600 + dx / l * 900) * dt; if (l < 22) p.l = 0; } p.x += p.vx * dt; p.y += p.vy * dt; const e = Math.min(1, p.l * 2) * 2.1, k = n++ * 8; PD[k] = p.x; PD[k + 1] = p.y; PD[k + 2] = p.vx * .022; PD[k + 3] = p.vy * .022; PD[k + 4] = p.c[0] * e; PD[k + 5] = p.c[1] * e; PD[k + 6] = p.c[2] * e; PD[k + 7] = p.s * (.5 + p.l) * 1.7; }
    const inst = (P, V, d, n) => { if (!n) return; gl.bindVertexArray(V); gl.bindBuffer(gl.ARRAY_BUFFER, V.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n * 8); set(P, { res: [W, HH] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }; inst(PART, VP, PD, n);
    n = 0; for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.l -= b.k * dt; if (b.l <= 0) { bolts.splice(i, 1); continue; } if (T > b.next || !b.seg) { build(b); b.next = T + .045; } const e = Math.min(1, b.l * 1.6) * (Math.random() < .12 ? .4 : 1); for (const s of b.seg) { if (n >= PMAX) break; PD.set([s[0], s[1], s[2], s[3], b.c[0] * e * s[4], b.c[1] * e * s[4], b.c[2] * e * s[4], b.w * (.45 + .55 * s[4])], n++ * 8); } } inst(BOLT, VB, PD, n);
    // Überstrahlung in Stufen
    gl.bindVertexArray(VQ); gl.disable(gl.BLEND); gl.useProgram(DOWN.p); let src = FT.s; FT.m.forEach((m, i) => { set(DOWN, { px: [.5 / m.w, .5 / m.h], th: i ? 0 : .78 }); bind(DOWN, 't', src.t, 0); full(m); src = m; }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = FT.m.length - 1; i > 0; i--) { set(UP, { px: [.5 / FT.m[i].w, .5 / FT.m[i].h] }); bind(UP, 't', FT.m[i].t, 0); full(FT.m[i - 1]); } gl.disable(gl.BLEND);
    const wv = new Float32Array(16); for (let i = waves.length - 1; i >= 0; i--) { const w = waves[i]; w.t += dt; const R = w.t * 1150 * w.sp, a = w.amp * Math.max(0, 1 - w.t / 1.1); if (a <= 0) { waves.splice(i, 1); continue; } wv.set([w.x, w.y, R, a * G.fx], i * 4); }
    set(POST, { res: [W, HH], off: [(Math.random() - .5) * u.shake / W, (Math.random() - .5) * u.shake / HH], core: u.core, t: T, ca: u.ca * G.fx, flash: u.flash, ks: u.ks, zoom: u.zoom, B: u.b }); gl.uniform4fv(POST.L.w, wv); bind(POST, 's', FT.s.t, 0); bind(POST, 'b', FT.m[0].t, 1); full(null); G.after?.(u);
  };
  G.add = o => { const e = { key: '', x: 0, y: 0, tx: 0, ty: 0, s: 1, ts: 1, w: 100, h: 140, rx: 0, ry: 0, rz: 0, sel: 0, flip: o.tflip || 0, seed: Math.random() * 10, burn: 0, c1: [1, 1, 1], c2: [1, 1, 1], ...o }; G.objs.set(e.key, e); return e; };
  G.start = () => { G.on = true; requestAnimationFrame(frame); };
}
