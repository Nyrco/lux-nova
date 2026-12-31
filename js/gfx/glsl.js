// Bibliothèque GLSL partagée par tous les matériaux du jeu.
// L'éclairage est entièrement maison : soleil + cascades d'ombres + verre coloré, sondes
// d'ambiante, brume.

export const NOISE = /* glsl */ `
#define PI 3.14159265359
#define sat(x) clamp(x,0.,1.)
float hash11(float p) {
  p = fract(p*.1031);
  p *= p+33.33;
  p *= p+p;
  return fract(p);
}
float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx)*.1031);
  q += dot(q, q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec2 hash22(vec2 p) {
  vec3 q = fract(vec3(p.xyx)*vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx+33.33);
  return fract((q.xx+q.yz)*q.zy);
}
float hash13(vec3 p) {
  p = fract(p*.1031);
  p += dot(p, p.zyx+31.32);
  return fract((p.x+p.y)*p.z);
}
vec3 hash33(vec3 p) {
  p = fract(p*vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz+33.33);
  return fract((p.xxy+p.yxx)*p.zyx);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(hash12(i), hash12(i+vec2(1, 0)), f.x), mix(hash12(i+vec2(0, 1)), hash12(i+vec2(1, 1)), f.x), f.y);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(mix(hash13(i), hash13(i+vec3(1, 0, 0)), f.x), mix(hash13(i+vec3(0, 1, 0)), hash13(i+vec3(1, 1, 0)), f.x), f.y), mix(mix(hash13(i+vec3(0, 0, 1)), hash13(i+vec3(1, 0, 1)), f.x), mix(hash13(i+vec3(0, 1, 1)), hash13(i+vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec2 p) {
  float a = .5, s = 0.;
  for (int i = 0; i<4; i++) {
    s += a*vnoise(p);
    p = p*2.03+vec2(17.1, 9.7);
    a *= .5;
  }
  return s;
}
float lum(vec3 c) {
  return dot(c, vec3(.2126, .7152, .0722));
}
// Projection octaédrique d'un hémisphère (carte du ciel)
vec2 hemiOct(vec3 d) {
  d.y = max(d.y, 0.);
  vec2 p = d.xz/(abs(d.x)+d.y+abs(d.z));
  return vec2(p.x+p.y, p.x-p.y)*.5+.5;
}
vec3 hemiOctDir(vec2 uv) {
  vec2 e = uv*2.-1.;
  vec2 t = vec2(e.x+e.y, e.x-e.y)*.5;
  return normalize(vec3(t.x, 1.-abs(t.x)-abs(t.y), t.y));
}
`;

/** Uniformes globaux de lumière, communs à tous les matériaux de la scène. */
export const LIGHT_UNIFORMS = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir, uSunCol, cameraPosition;
uniform vec3 uSH[9];
uniform sampler2D uSky;
uniform highp sampler2DShadow uSh0, uSh1, uSh2;
uniform sampler2D uGl0, uGl1;
uniform mat4 uShM0, uShM1, uShM2;
uniform vec4 uShTex; // taille en mètres d'un texel (c0,c1,c2), w = résolution c0
uniform vec3 uShRes; // résolutions
uniform sampler2D uPr0, uPr1, uPr2; // sondes : SH ordre 1 par canal
uniform vec4 uPrMin, uPrN; // origine + pas ; dimensions + actif
uniform vec4 uPrAtl; // colonnes, lignes, 1/largeur, 1/hauteur
uniform vec4 uPlan[2]; // façade, égout des tribunes, claire-voie, dos des tours ; toit des chapelles (bord, faîte), haut des murs
uniform float uPrY; // clarté du ciel : les sondes gardent des valeurs rapportées à elle
uniform vec4 uCier[3];
uniform vec4 uFeu;
uniform vec4 uBout[8]; // feux de cire, grand feu, bouts de chandelle : position, force
uniform vec4 uFog; // densité, hauteur, intensité soleil, voile
uniform vec3 uFogCol;
uniform vec4 uSeason; // neige, humidité, automne, verdure
uniform sampler2D uCloudTex; // ombre des nuages au sol
uniform vec4 uCloud; // part des nuages photographiés (le soleil reste alors dégagé : pas d'ombre de nuage tout près), décalage x, décalage z, force des ombres
uniform float uIndoor;
`;

export const LIGHT = /* glsl */ `
float shPCF(highp sampler2DShadow m, vec3 c, float size) {
  vec2 uv = c.xy*size;
  vec2 b = floor(uv+.5);
  float s = uv.x+.5-b.x, t = uv.y+.5-b.y;
  b = (b-.5)/size;
  float k = 1./size;
  float uw0 = 4.-3.*s, uw1 = 7., uw2 = 1.+3.*s, u0 = (3.-2.*s)/uw0-2., u1 = (3.+s)/uw1, u2 = s/uw2+2.;
  float vw0 = 4.-3.*t, vw1 = 7., vw2 = 1.+3.*t, v0 = (3.-2.*t)/vw0-2., v1 = (3.+t)/vw1, v2 = t/vw2+2.;
  float r = 0.;
  r += uw0*vw0*texture(m, vec3(b+vec2(u0, v0)*k, c.z));
  r += uw1*vw0*texture(m, vec3(b+vec2(u1, v0)*k, c.z));
  r += uw2*vw0*texture(m, vec3(b+vec2(u2, v0)*k, c.z));
  r += uw0*vw1*texture(m, vec3(b+vec2(u0, v1)*k, c.z));
  r += uw1*vw1*texture(m, vec3(b+vec2(u1, v1)*k, c.z));
  r += uw2*vw1*texture(m, vec3(b+vec2(u2, v1)*k, c.z));
  r += uw0*vw2*texture(m, vec3(b+vec2(u0, v2)*k, c.z));
  r += uw1*vw2*texture(m, vec3(b+vec2(u1, v2)*k, c.z));
  r += uw2*vw2*texture(m, vec3(b+vec2(u2, v2)*k, c.z));
  return r/144.;
}
// Dedans, tout ce qui touche la vitre a déjà son jour coloré : sans cette marge, l'embrasure restait blanche sur une main de large
vec3 glassTint(sampler2D g, vec3 c) {
  vec4 t = texture(g, c.xy);
  return t.a<c.z+mix(-.0006, .0011, uIndoor)?t.rgb:vec3(1.);
}
float cloudShadow(vec3 P) {
  if (uCloud.w<.01||uSunDir.y<.02)return 1.;
  vec2 q = P.xz-uSunDir.xz*(P.y/max(uSunDir.y, .15));
  return 1.-uCloud.w*mix(1., smoothstep(60., 400., distance(P, cameraPosition)), uCloud.x)*textureLod(uCloudTex, q/6000.+.5, 0.).r;
}
// Lumière du soleil parvenue en P (colorée par les vitraux traversés)
vec3 sunAt(vec3 P, vec3 N) {
  vec3 r = vec3(1.);
  float sl = 1.-abs(dot(N, uSunDir));
  vec3 a = (uShM0*vec4(P+N*uShTex.x*(1.2+2.*sl), 1.)).xyz;
  vec3 e = abs(a-.5);
  float w = smoothstep(.5, .46, max(max(e.x, e.y), e.z));
  vec3 c1 = vec3(1.);
  if (w<1.) {
    vec3 b = (uShM1*vec4(P+N*uShTex.y*(1.2+2.*sl), 1.)).xyz;
    vec3 f = abs(b-.5);
    float w1 = smoothstep(.5, .47, max(max(f.x, f.y), f.z));
    vec3 c2 = vec3(1.);
    if (w1<1.) {
      vec3 d = (uShM2*vec4(P+N*uShTex.z*(1.5+2.*sl), 1.)).xyz;
      vec3 g = abs(d-.5);
      if (max(max(g.x, g.y), g.z)<.498)c2 = vec3(shPCF(uSh2, vec3(d.xy, d.z-.0012), uShRes.z));
    }
    if (w1>0.)c1 = vec3(shPCF(uSh1, vec3(b.xy, b.z-.0004), uShRes.y))*glassTint(uGl1, b);
    c1 = mix(c2, c1, w1);
  }
  if (w>0.)r = vec3(shPCF(uSh0, vec3(a.xy, a.z-.00007), uShRes.x))*glassTint(uGl0, a);
  return mix(c1, r, w)*cloudShadow(P);
}
// Version rapide : un seul prélèvement (rayons volumétriques, particules)
vec3 sunFast(vec3 P) {
  vec3 a = (uShM0*vec4(P, 1.)).xyz;
  vec3 e = abs(a-.5);
  if (max(max(e.x, e.y), e.z)<.49)return vec3(texture(uSh0, vec3(a.xy, a.z-.0005)))*glassTint(uGl0, a);
  a = (uShM1*vec4(P, 1.)).xyz;
  e = abs(a-.5);
  if (max(max(e.x, e.y), e.z)<.49)return vec3(texture(uSh1, vec3(a.xy, a.z-.0008)))*glassTint(uGl1, a);
  return vec3(1.);
}
vec3 skyIrr(vec3 n) {
  return max(vec3(0.), uSH[0]*.886227+uSH[1]*(1.023328*n.y)+uSH[2]*(1.023328*n.z)+uSH[3]*(1.023328*n.x) +uSH[4]*(.858086*n.x*n.y)+uSH[5]*(.858086*n.y*n.z)+uSH[6]*(.247708*(3.*n.y*n.y-1.))+uSH[7]*(.858086*n.x*n.z)+uSH[8]*(.429043*(n.x*n.x-n.z*n.z)))/PI;
}
// Sondes : atlas 2D de tranches horizontales, interpolation trilinéaire
void prFetch(vec3 g, float s, out vec4 a, out vec4 b, out vec4 c) {
  vec2 t = vec2(mod(s, uPrAtl.x), floor(s/uPrAtl.x));
  vec2 uv = (t*uPrN.xz+clamp(g.xz, vec2(.5), uPrN.xz-.5))*uPrAtl.zw;
  a = texture(uPr0, uv)*uPrY;
  b = texture(uPr1, uv)*uPrY;
  c = texture(uPr2, uv)*uPrY;
}
// Un point du dedans ne lit que des sondes du dedans : le point de lecture reste à plus d'un pas de la face extérieure des murs
vec3 borne(vec3 P, vec3 Q) {
  if (P.x<uPlan[0].x||P.y>uPlan[1].z||P.y<-1.2)return Q;
  const vec2 C = vec2(31.25, 0.);
  float ax = abs(P.x), az = abs(P.z);
  bool bas = P.y<uPlan[0].y;
  vec2 c = P.xz-C;
  if (c.x>0.) { // chevet : déambulatoire ou rond-point, puis chapelles rayonnantes
    float r = length(c);
    vec2 q = Q.xz-C;
    if (r<(bas?11.95:P.y<uPlan[0].z?6.5:6.1)) {
      float L = bas?10.6:4.8;
      q.y = clamp(q.y, -L, L);
      if (q.x>0.)q *= min(1., L/length(q));
      Q.xz = C+q;
    } else if (bas) {
      float k = floor(atan(c.y, c.x)/.628319+.5)*.628319;
      vec2 h = 12.24*vec2(cos(k), sin(k));
      float d = length(c-h), t = mix(uPlan[1].y, uPlan[1].x, d/3.73)-.25;
      if (d<3.1&&P.y<t) {
        Q.y = min(Q.y, t-uPrMin.w);
        q -= h;
        Q.xz = C+h+q*min(1., 1.7/length(q));
      }
    }
    return Q;
  }
  if (ax<6.4&&az>(bas?12.5:6.4)) {
    if (az<18.7) {
      Q.x = clamp(Q.x, -5.4, 5.4);
      Q.z = clamp(Q.z, -18.1, 18.1);
    }
  } // bras du transept
  else if (P.x<uPlan[0].w) {
    if (az<18.7) {
      Q.x = clamp(Q.x, uPlan[0].x+.53, bas||az<6.3?1e3:uPlan[0].w-.5);
      Q.z = clamp(Q.z, -18.1, 18.1);
    }
  } // tours
  else if (az<(bas?12.6:P.y<uPlan[0].z?6.6:6.24)) {
    float L = bas?11.6:5.3;
    Q.z = clamp(Q.z, -L, L);
  }
  return Q;
}
vec4 ambientAt(vec3 P, vec3 N) {
  vec3 sky = skyIrr(N);
  if (uPrN.w<.5)return vec4(sky, 1.);
  vec3 Q = borne(P, P+N*uPrMin.w*(abs(N.x)+abs(N.y)+abs(N.z))*.98);
  vec3 g = (Q-uPrMin.xyz)/uPrMin.w;
  vec3 m = min(g, uPrN.xyz-g);
  float in_ = sat(min(min(m.x, m.z), uPrN.y-g.y)/2.5);
  if (in_<=0.||g.y<-3.)return vec4(sky, 1.);
  g.y = clamp(g.y, .5, uPrN.y-.5);
  float s = g.y-.5, f = fract(s);
  s = floor(s);
  vec4 a, b, c, a2, b2, c2;
  prFetch(g, s, a, b, c);
  prFetch(g, min(s+1., uPrN.y-1.), a2, b2, c2);
  a = mix(a, a2, f);
  b = mix(b, b2, f);
  c = mix(c, c2, f);
  vec4 n = vec4(1., N*1.1547);
  vec3 e = max(vec3(dot(a, n), dot(b, n), dot(c, n)), vec3(a.x, b.x, c.x)*.12);
  float occ = sat(lum(vec3(a.x, b.x, c.x))/max(lum(sky), 1e-4));
  return vec4(mix(sky, e, in_), mix(1., occ, in_));
}
vec3 fogColor(vec3 rd) {
  vec3 h = textureLod(uSky, hemiOct(normalize(vec3(rd.x, max(rd.y, .03), rd.z))), 5.).rgb;
  float m = max(dot(rd, uSunDir), 0.);
  return h*.92+uSunCol*uFog.z*(pow(m, 8.)*.05+pow(m, 48.)*.12);
}
vec3 applyFog(vec3 col, vec3 P) {
  vec3 d = P-cameraPosition;
  float L = length(d);
  vec3 rd = d/max(L, 1e-3);
  float k = 1./uFog.y;
  float y0 = max(cameraPosition.y+14., 0.)*k, dy = rd.y*L*k;
  float od = uFog.x*L*exp(-y0)*(abs(dy)>1e-3?(1.-exp(-dy))/dy:1.);
  float f = 1.-exp(-od);
  return mix(col, fogColor(rd), sat(f)*(1.-uIndoor*.9));
}
float D_GGX(float nh, float a) {
  float a2 = a*a, d = nh*nh*(a2-1.)+1.;
  return a2/(PI*d*d);
}
float V_Smith(float nv, float nl, float a) {
  float a2 = a*a;
  return .5/max(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2), 1e-4);
}
vec3 skyRefl(vec3 r, float rough) {
  return textureLod(uSky, hemiOct(normalize(vec3(r.x, max(r.y, .02), r.z))), rough*7.).rgb*(r.y<0.?mix(1., .35, sat(-r.y*3.)):1.);
}

// Lumière des cierges, sans ombre portée. Elle porte plus loin que le carré de la distance : cent autres petits feux et la pierre claire la relaient
vec3 cierges(vec3 P, vec3 N) {
  float e = 0.;
  for (int i = 0; i<2; i++) {
    vec4 c = uCier[i];
    if (c.w<=0.)continue;
    vec3 l = c.xyz-P;
    float d2 = dot(l, l), k = sat(1.-d2/1100.);
    e += c.w*(.34+.66*sat(dot(N, l)*inversesqrt(d2)))/(1.+d2*.07)*k*k;
  }
  // les cinq chapelles, de 36° en 36° : seule compte la plus proche
  vec4 h = uCier[2];
  if (h.w>0.) {
    vec2 q = vec2(P.x-h.z, P.z);
    if (dot(q, q)<360.) {
      float a = clamp(floor(atan(q.y, q.x)*1.591549+.5), -2., 2.)*.6283185;
      vec3 l = vec3(h.z+cos(a)*h.x, h.y, sin(a)*h.x)-P;
      float d2 = dot(l, l), k = sat(1.-d2/42.);
      e += h.w*(.22+.78*sat(dot(N, l)*inversesqrt(d2)))/(1.+d2*.45)*k*k;
    }
  }
  return e*vec3(1., .57, .25)*(.95+.05*sin(uTime*7.3));
}
float brillant = 1.; // part de reflet gardée : l'herbe n'en a presque pas
struct Surf {
  vec3 P, N, Ng, V, alb;
  float rough, f0, metal, ao, trans;
  vec3 emis;
};
// Lueur d'un grand feu en plein air : incendie, feu de joie
vec3 brasier(vec3 P, vec3 N) {
  vec3 l = uFeu.xyz-P;
  float d2 = dot(l, l);
  return vec3(1., .46, .16)*uFeu.w*(.22+.78*sat(dot(N, l)*inversesqrt(d2)))/(1.+d2*.030)*(.86+.09*sin(uTime*11.)+.05*sin(uTime*23.7));
}
// Petites flammes nues : le cierge qu'on porte et les chandelles les plus proches. Elles n'éclairent que quelques pas
vec3 bouts(vec3 P, vec3 N) {
  float e = 0.;
  for (int i = 0; i<8; i++) {
    vec4 c = uBout[i];
    if (c.w<=0.)break;
    vec3 l = c.xyz-P;
    float d2 = dot(l, l), k = sat(1.-d2/170.);
    e += c.w*(.16+.84*sat(dot(N, l)*inversesqrt(d2)))/(.30+d2)*k*k*(.94+.04*sin(uTime*9.7+float(i)*2.3)+.02*sin(uTime*21.+float(i)*5.1));
  }
  return e*vec3(1., .55, .23);
}
// Renvoie la radiance et, en alpha, la part d'ambiante (pour l'occlusion en post-traitement)
vec4 shadeA(Surf s, vec4 am) {
  float nl = dot(s.N, uSunDir), ng = dot(s.Ng, uSunDir);
  float d = sat(nl)*smoothstep(-.08, .12, ng+(s.trans>0.?1.:0.));
  vec3 sun = vec3(0.), diff = vec3(0.), spec = vec3(0.);
  vec3 f0 = mix(vec3(s.f0), s.alb, s.metal);
  vec3 alb = s.alb*(1.-s.metal);
  float nv = max(dot(s.N, s.V), 1e-3);
  float tr = s.trans*sat(-nl*.8+.2);
  if ((d>0.||tr>0.)&&uSunCol.g>.0005) {
    sun = uSunCol*sunAt(s.P, s.Ng);
    diff = alb*sun*(d+tr)/PI;
    vec3 h = normalize(s.V+uSunDir);
    float a = max(s.rough*s.rough, .02);
    float nh = sat(dot(s.N, h)), vh = sat(dot(s.V, h));
    spec = sun*d*D_GGX(nh, a)*V_Smith(nv, max(d, 1e-3), a)*(f0+(1.-f0)*pow(1.-vh, 5.))*brillant;
  }
  vec3 F = f0+(max(vec3(1.-s.rough), f0)-f0)*pow(1.-nv, 5.);
  vec3 r = reflect(-s.V, s.N);
  float cl = 1.-smoothstep(.05, .40, am.a);
  vec3 amb = alb*(am.rgb+(cl>0.?cl*cierges(s.P, s.N):vec3(0.))+(uFeu.w>0.?brasier(s.P, s.N)*smoothstep(.02, .25, am.a):vec3(0.))+(uBout[0].w>0.?bouts(s.P, s.N):vec3(0.)))*s.ao*(1.-F*.5);
  vec3 as = mix(am.rgb*.9, skyRefl(r, s.rough), (1.-sat(s.rough*1.2-.1))*smoothstep(.04, .62, am.a))*F*s.ao*brillant;
  vec3 col = diff+spec+amb+as+s.emis;
  float af = lum(amb+as)/max(lum(col), 1e-5);
  return vec4(col, af);
}
vec4 shade(Surf s) {
  return shadeA(s, ambientAt(s.P, s.N));
}
// Repère tangent dérivé (relief sans tangentes précalculées)
vec3 bumpG(vec3 N, vec3 P, vec2 du1, vec2 du2, vec2 nxy, float k) {
  vec3 dp1 = dFdx(P), dp2 = dFdy(P);
  vec3 p2 = cross(dp2, N), p1 = cross(N, dp1);
  vec3 T = p2*du1.x+p1*du2.x, B = p2*du1.y+p1*du2.y;
  float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-3*dot(dp1, dp1)*dot(dp2, dp2)+1e-20)); // face sans coordonnées propres : pas de relief
  return normalize(N+(T*nxy.x+B*nxy.y)*im*k);
}
vec3 bump(vec3 N, vec3 P, vec2 uv, vec2 nxy, float k) {
  return bumpG(N, P, dFdx(uv), dFdy(uv), nxy, k);
}
`;

export const VERT_HEAD = /* glsl */ `
precision highp float;
precision highp int;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
`;
export const FRAG_HEAD = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler3D;
layout(location = 0) out vec4 oCol;
`;
/**
 * Extrait de la matrice du modèle les paramètres par objet cachés dans sa 4e ligne : (avancement,
 * graine, pas).
 */
export const OBJ_PARAMS = /* glsl */ `
mat4 objMatrix(out vec3 prm) {
  mat4 M = modelMatrix;
  prm = vec3(M[0][3], M[1][3], M[2][3]);
  M[0][3] = 0.;
  M[1][3] = 0.;
  M[2][3] = 0.;
  return M;
}
`;
/**
 * Matières photographiées (gfx/photos.js). La teinte est rapportée à sa moyenne : on la multiplie
 * au ton voulu, et de loin elle s'efface d'elle-même.
 */
export const PHOTO = /* glsl */ `
uniform highp sampler2DArray tPh;
#define CHEMIN 0.
#define TERRE 1.
#define PIERRE 2.
#define BOIS 3.
#define PAVE 4.
#define MOELLON 5.
#define CHAUME 6.
#define ENDUIT 7.
#define FER 8.
#define MANCHE 9.
struct Ph {
  vec3 t;
  vec2 n;
  float h;
}; // teinte (un en moyenne), relief dans le repère de uv, hauteur
Ph phDe(vec4 a, vec4 b) {
  return Ph(a.rgb*a.rgb*4., vec2(b.r, b.a)*2.-1., a.a);
}
Ph photo(float m, vec2 uv) {
  return phDe(texture(tPh, vec3(uv, m*2.)), texture(tPh, vec3(uv, m*2.+1.)));
}
Ph photoG(float m, vec2 uv, vec2 gx, vec2 gy) {
  return phDe(textureGrad(tPh, vec3(uv, m*2.), gx, gy), textureGrad(tPh, vec3(uv, m*2.+1.), gx, gy));
}
Ph mele(Ph a, Ph b, float k) {
  return Ph(mix(a.t, b.t, k), mix(a.n, b.n, k), mix(a.h, b.h, k));
}
vec3 teinte(Ph p, float k) {
  return mix(vec3(1.), p.t, k);
}
// relief, hauteur et clarté (un demi en moyenne)
vec4 grain(float m, vec2 uv) {
  Ph p = photo(m, uv);
  return vec4(p.n*.5+.5, p.h, sat(.5*lum(p.t)));
}
`;
export const FRAG_LIT = FRAG_HEAD + NOISE + LIGHT_UNIFORMS + LIGHT + PHOTO;
