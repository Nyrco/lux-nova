import * as THREE from 'three';
import { litMaterial, G } from './pipeline.js';

// Matériaux du chantier. Tous partagent la même mécanique de pose : `prm.x` = avancement de
// l'ouvrage, comparé à aOrder.
export const T = { noise: { value: null } };
export const setTextures = (t) => {
  for (const cle in t) {
    T[cle].value = t[cle];
  }

  if (!S.uMark.value) {
    const texture = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    texture.needsUpdate = true;
    S.uMark.value = texture;
  }
};

/** Paramètres du chantier communs : âge de l'édifice, marque du maître, forces... */
export const S = {
  uAge: { value: 0.15 },
  uMark: { value: null },
  uForces: { value: 0 },
  uPaint: { value: 0 },
  uGhost: { value: 0 },
  uStraw: { value: 0 },
  uUsure: { value: 0 },
  uPick: { value: new THREE.Vector4(0, 0, 0, 0) },
  uLab: { value: new THREE.Vector4(0, 0, 0, 1) },
  uLit: { value: 0 },
};

/**
 * Labyrinthe à onze circuits (type Chartres) : renvoie 1 sur les filets sombres. q dans le disque
 * unité.
 */
const LABY = /* glsl */ `
float laby(vec2 q) {
  float r = length(q)*12.9;
  float a = atan(q.y, q.x);
  float w = .16;
  float k = r-1.45;
  if (r<1.45)return smoothstep(w, .0, abs(r-1.40))*step(.35, abs(a));
  float ring = floor(k+.5);
  float line = smoothstep(w, w*.4, abs(k-ring))*step(-.5, ring)*step(ring, 11.5);
  float c = floor(k);
  for (int i = 0; i<4; i++) {
    float ax = float(i)*1.5707963;
    float da = a-ax;
    da = abs(mod(da+3.1415927, 6.2831853)-3.1415927)*r;
    float m = mod(c+(i==0?0.:i==2?1.:i==1?2.:0.), 4.);
    bool bar = i==0?true:(m<2.);
    if (c>=0.&&c<11.) {
      float open = i==0?step(.55, abs(mod(c, 2.)-.5)*0.+1.):1.;
      if (bar)line = max(line, smoothstep(w, w*.4, da)*open);
      else if (abs(k-ring)<w)line *= smoothstep(.45, .6, da)*0.+1.;
      if (!bar&&da<.55)line = max(line*0.+line, 0.);
      if (bar&&abs(ring-k)<w&&mod(ring+float(i), 2.)<.5&&ring>0.&&ring<11.)line *= smoothstep(.62, .78, da)+smoothstep(w, w*.4, da);
    }
  }
  return clamp(line, 0., 1.);
}
`;

export const LAY_VERT = /* glsl */ `
mat4 objM(out vec3 prm) {
  mat4 M = modelMatrix;
  prm = vec3(M[0][1], M[2][1], M[1][1]-1.);
  M[0][1] = 0.;
  M[2][1] = 0.;
  M[1][1] = 1.;
  return M;
}
// Renvoie l'âge de pose : <0 pas encore posée. Décale la pierre pendant qu'elle descend à sa place.
float lay(vec3 prm, float ord, inout vec3 w, float drop) {
  float a = (prm.x-ord)/max(prm.z, 1e-5);
  float k = clamp(a, 0., 1.);
  k = 1.-(1.-k)*(1.-k);
  w.y += (1.-k)*drop;
  return a;
}
`;

export function stoneMaterial(o = {}) {
  return litMaterial({
    name: 'pierre',
    uniforms: { tNoise: T.noise, ...S, ...(o.uniforms || {}) },
    vert:
      o.vert ||
      /* glsl */ `
in vec3 position;
in vec4 normal, aEdge, aInfo;
in float aOrder;
#ifndef DEPTH_PASS
out vec3 vP, vN;
out vec4 vE;
flat out vec4 vI;
out float vA, vO;
flat out float vS;
#endif
${LAY_VERT} void main() {
  vec3 prm;
  mat4 M = objM(prm);
  vec4 w = M*vec4(position, 1.);
  float a = lay(prm, aOrder, w.xyz, .42);
  if (a<=0.) {
    gl_Position = vec4(0., 0., 9., 1.);
#ifndef DEPTH_PASS
    vP = vec3(0.);
    vN = vec3(0., 1., 0.);
    vE = vec4(1.);
    vI = vec4(0.);
    vA = vO = 0.;
    vS = 0.;
#endif
    return;
  }
#ifndef DEPTH_PASS
  vP = w.xyz;
  vN = mat3(M)*normal.xyz;
  vE = aEdge*4.;
  vI = aInfo;
  vO = aInfo.z/255.;
  vI.x = fract(aInfo.x/255.+prm.y*7.137);
  vA = a*prm.z;
  vS = prm.y;
#endif
  gl_Position = projectionMatrix*viewMatrix*w;
}
`,
    frag: /* glsl */ `
in vec3 vP, vN;
in vec4 vE;
flat in vec4 vI;
in float vA, vO;
flat in float vS;
uniform sampler2D tNoise, uMark;
uniform float uAge, uForces, uPaint, uStraw, uUsure;
uniform vec4 uLab;
${LABY} const vec3 TEINTE[10] = vec3[10](vec3(.8), vec3(.82, .58, .43), vec3(.30, .17, .09), vec3(.62, .10, .06), vec3(.07, .17, .46), vec3(.10, .33, .17), vec3(.74, .50, .16), vec3(.92, .66, .24), vec3(.86, .82, .72), vec3(.38, .09, .24));
void main() {
  vec3 V = normalize(cameraPosition-vP);
  vec3 Ng = normalize(vN);
  if (!gl_FrontFacing)Ng = -Ng;
  float dist = length(cameraPosition-vP);
  int mat = int(vI.y+.5);
  float rn = vI.x, r2 = fract(rn*57.31), r3 = fract(rn*131.7);
  // coordonnées propres à chaque pierre, tournées au hasard : aucune répétition visible
  float an = (r2>.5?.0:1.35)+(r3-.5)*.5;
  mat2 R = mat2(cos(an), -sin(an), sin(an), cos(an));
  vec2 uv = R*vE.xy*1.12+vec2(r2, r3)*17.;
  Ph ph = photo(PIERRE, uv);
  vec4 tx = vec4(ph.n*.5+.5, ph.h, sat(.5*lum(ph.t)));
  vec4 nz = texture(tNoise, vP.xz*.021+vP.y*vec2(.013, .017));
  vec4 nz2 = texture(tNoise, vec2(vP.x+vP.z, vP.y)*.09+vS);
  vec2 nn = tx.xy*2.-1.;
  float rough = .86;
  float cav = tx.z;
  // teintes du banc : crème, miel, gris rosé ; chaque pierre a la sienne
  vec3 a = mix(vec3(.800, .715, .565), vec3(.765, .655, .480), r2*.85);
  a = mix(a, vec3(.720, .690, .625), step(.82, r3)*.75);
  a = mix(a, vec3(.735, .590, .385), step(r3, .10)*.6);
  a *= .845+.235*rn;
  // chaque campagne de travaux, chaque lit de carrière a son ton : l'œil lit les saisons du chantier dans la hauteur des murs
  float camp = texture(tNoise, vec2(vS*.37+(vP.x-vP.z)*.0016, vP.y*.041)).w;
  a *= mix(vec3(.90, .905, .93), vec3(1.055, 1.02, .955), smoothstep(.30, .70, camp));
  a *= teinte(ph, .95);
  bool sculpt = mat==7;
  float moul = float(mat==1||sculpt);
  nn *= mix(1., .42, moul);
  if (sculpt) {
    nn *= .42;
    a = mix(a, vec3(.79, .715, .585)*(.92+.16*tx.w), .7);
  }
  if (mat==2) {
    a = mix(vec3(.50, .44, .35), vec3(.62, .55, .44), nz2.y);
    float dr = step(abs(Ng.y), .5);
    uv = mix(vP.xz+vP.y*.36, vec2(vP.x+vP.z, -vP.y), dr)*.5;
    Ph g = photo(MOELLON, uv);
    nn = g.n*1.5;
    tx.z = g.h;
    cav = g.h;
    a *= g.t*mix(.80+.4*nz2.y, .84+.30*rn, dr);
  } else if (mat==5)a *= vec3(.80, .77, .72);
  else if (mat==4)a = mix(vec3(.80, .74, .62), vec3(.72, .64, .50), nz2.x)*(.9+.2*tx.w);
  else if (mat==3) { // dallage : liais clair, usé et poli par les pas ; labyrinthe dans la nef
    a = mix(vec3(.70, .63, .50), vec3(.60, .54, .45), r2)*(.86+.24*tx.w)*(.93+.12*rn);
    nn *= .35;
    if (uLab.z>1.) {
      vec2 q = vP.xz-uLab.xy;
      float r = length(q);
      if (r<uLab.z) {
        float n = laby(q/uLab.z);
        a = mix(a, vec3(.115, .125, .15), n*smoothstep(uLab.z, uLab.z-.06, r)*uLab.w);
      }
    }
    float wear = smoothstep(.35, .75, nz2.x);
    rough = mix(.62, .34, wear);
  }
  // joints de mortier et arêtes adoucies
  vec2 e2 = sculpt?vec2(1.):min(vE.xy, vE.zw);
  float ed = min(e2.x, e2.y);
  float fw = max(fwidth(ed), 1e-4);
  float jw = mat==3?.004:moul>.5?.0035:.0075;
  float jt = (1.-smoothstep(jw, jw+fw*1.2+.004, ed))*clamp(jw*2.4/fw, 0., 1.);
  float wet = (1.-smoothstep(0., .05, vA))*float(vA>0.);
  vec3 mor = mix(vec3(.80, .755, .655), vec3(.60, .545, .45), wet);
  float be = 1.-smoothstep(jw, jw+.028, ed);
  vec2 bd = vec2(0.);
  if (e2.x<e2.y)bd.x = vE.x<vE.z?-1.:1.;
  else bd.y = vE.y<vE.w?-1.:1.;
  float lod = clamp(.035/fw, 0., 1.);
  a *= 1.-be*.10*lod;
  a = mix(a, mor*(.86+.2*nz2.x), jt*.82);
  nn = mix(nn, vec2(0.), jt*.8);
  // marque de tâcheron gravée sur quelques parements
  if (moul<.5&&mat==0&&dist<26.) {
    float k = step(.90, rn);
    vec2 q = (vE.xy-vec2(.07+.1*r2, .06+.08*r3))/.17;
    if (k>.5&&q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.) {
      float g = texture(uMark, q).r, g2 = texture(uMark, q+vec2(.02, -.02)).r;
      a *= 1.-.52*g;
      a *= 1.+.25*max(0., g2-g);
      nn += vec2(g-g2)*1.4;
    }
  }
  // bosse : arête + taille
  vec3 N = Ng;
  float dl = clamp(1.6-dist*.018, .0, 1.);
  if (dl>.0) {
    N = bump(Ng, vP, uv, nn, .44*dl);
    if (moul<.5&&mat!=2) {
      vec3 N2 = bump(Ng, vP, vE.xy, bd*be*(1.-jt), .55*lod);
      N = normalize(N+N2-Ng);
    }
  }
  // sculpture : plis fins, mèches et galons creusés selon la phase portée par les sommets
  float crx = 1.;
  if (sculpt) {
    float ph = vE.z*8., am = vE.w*.01, px = dFdx(ph), py = dFdy(ph), kf = 1.-smoothstep(.22, .62, abs(px)+abs(py));
    float f = fract(ph)-.5, g = abs(f)*2.;
    crx = 1.-g*g*g*g;
    if (kf>0.&&am>1e-5) {
      vec3 dx = dFdx(vP), dy = dFdy(vP), R1 = cross(dy, N), R2 = cross(N, dx);
      float det = dot(dx, R1);
      vec3 gr = sign(det)*(px*R1+py*R2)*(-8.*g*g*g*sign(f)*am*kf);
      float l = length(gr), m = abs(det)*1.25;
      if (l>m)gr *= m/l;
      N = normalize(abs(det)*N-gr);
    }
    float w = smoothstep(.0, .004, am);
    crx = mix(1., mix(.62, crx, kf), w);
    a *= .90+.10*crx;
  }
  // patine : pluie, mousse au pied, noircissement sous les corniches
  float up = Ng.y;
  float st = texture(tNoise, vec2((vP.x+vP.z*1.013)*.11, vP.y*.018)).w;
  float st2 = texture(tNoise, vec2((vP.x-vP.z)*.031+.3, vP.y*.007)).x;
  float age = uAge*(1.-uIndoor);
  float str = smoothstep(.46, .74, st*.6+st2*.55)*(1.-abs(up))*smoothstep(-1., 5., vP.y);
  a = mix(a, a*vec3(.60, .585, .56), str*age*.85);
  float damp_ = smoothstep(2.6, -.4, vP.y+nz.x*2.4)*(1.-abs(up)*.5);
  a = mix(a, a*vec3(.62, .62, .54), damp_*(.35+.4*age));
  a = mix(a, vec3(.20, .235, .115), smoothstep(.55, .9, damp_*(nz2.x+.45))*.55*(.3+age));
  a = mix(a, a*vec3(.66, .67, .60), smoothstep(.55, .95, up)*age*(.4+.6*nz2.x));
  a = mix(a, a*vec3(.92, .96, 1.04)*.97, smoothstep(.4, .7, nz.x)*.5);
  float ao = mix(1., .55+.6*cav, .55*dl)*vO*(.58+.42*crx);
  if (mat!=3)rough = mix(.90, .72, moul*.4);
  rough -= uSeason.y*.32*sat(.5+up)*(1.-step(.5, float(mat==3)));
  a *= 1.-uSeason.y*.22*sat(.6+up*.6);
  vec4 am = ambientAt(vP, N);
  float met = 0.;
  // couverture d'hiver : paille et fumier sur les arases
  if (mat==2&&uStraw>.01) {
    float k = uStraw*smoothstep(.55, .85, up)*smoothstep(.35, .65, am.a);
    vec4 g = texture(tNoise, vP.xz*.9);
    float f = texture(tNoise, vP.xz*vec2(3.7, .6)+vP.zx*.8).x;
    a = mix(a, mix(vec3(.34, .24, .11), vec3(.66, .52, .25), f*.8+.2*g.x)*(.7+.5*g.y), k);
    nn = mix(nn, (g.yz*2.-1.)*1.5, k);
  }
  // décor peint : badigeon ocre, faux joints blancs, nervures claires, filet rouge
  if (sculpt||vI.w>.5) {
    int id = int(vI.w+.5);
    float pe = uPaint;
    if (id>15) {
      pe = 1.;
      id = id==16?6:id-16;
    }
    if (pe>.01) {
      float k = pe*(id>0?.80:0.)*(.72+.28*crx)*(.80+.20*smoothstep(.2, .5, nz2.x));
      a = mix(a, TEINTE[id]*(.82+.30*tx.w)*(.70+.30*crx), k);
      if (id==7) {
        rough = mix(rough, .38, k);
        met = .85*k;
      }
    }
  } else if (uPaint>.01&&mat!=3&&mat!=2) {
    float k = uPaint*(1.-smoothstep(.20, .52, am.a))*smoothstep(0., .6, vP.y);
    vec3 o = mix(vec3(.80, .62, .34), vec3(.86, .72, .46), nz2.x);
    o = mix(o, vec3(.90, .86, .76), moul);
    if (moul<.5) {
      float j = 1.-smoothstep(.012, .012+fw+.004, ed);
      o = mix(o, vec3(.93, .90, .82), j*clamp(.03/fw, 0., 1.));
    } else o = mix(o, vec3(.60, .16, .10), step(.80, r2)*.75);
    a = mix(a, o*(.90+.14*tx.w), k*.88);
    rough = mix(rough, .8, k);
  }
  // vieille pierre descendue de son mur : crasse dans les creux, usure claire sur les bosses, lichen
  if (uUsure>.01) {
    float q = texture(tNoise, vP.xy*.83+vP.z*.61).x, r = texture(tNoise, vP.zy*2.3+vP.x*1.7).w, h = texture(tNoise, vP.xy*7.1+vP.z*5.3).x;
    a = mix(a, a*mix(vec3(.40, .35, .285), vec3(.95, .90, .81), smoothstep(.22, .74, q*.42+r*.34+h*.24+.16*(vO-.6)+.10*up)), uUsure);
    a = mix(a, vec3(.40, .405, .255)*(.7+.6*h), uUsure*smoothstep(.60, .74, r*.7+q*.36)*.55);
  }
  // neige
  float sn = uSeason.x*smoothstep(.5, .78, up+nz2.x*.22-.08)*smoothstep(.45, .75, am.a);
  a = mix(a, vec3(.86, .89, .94), sn);
  N = normalize(mix(N, Ng, sn*.8));
  if (uForces>.01) { // lecture des poussées : bleu = compression sage, rouge = tension
    float k = smoothstep(0., 34., vP.y);
    vec3 f = mix(vec3(.10, .30, .75), vec3(.95, .55, .12), k*.8+.1*sin(vP.y*1.7+uTime*2.));
    a = mix(a, f, uForces*.55);
  }
  Surf s;
  s.P = vP;
  s.N = N;
  s.Ng = Ng;
  s.V = V;
  s.alb = a;
  s.rough = rough;
  s.f0 = .035;
  s.metal = met;
  s.ao = ao;
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 c = shadeA(s, am);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
  });
}

/** Épure d'un ouvrage à venir : arêtes de pierre tracées dans l'air. */
export function ghostMaterial() {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: {
      uTime: G.uTime,
      uK: { value: 0 },
      uCol: { value: new THREE.Vector3(0.35, 0.62, 1.1) },
      uSweep: { value: new THREE.Vector2(-2, 60) },
    },
    vertexShader: `
precision highp float;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
in vec3 position;
in vec4 normal, aEdge;
out vec4 vE;
out vec3 vP, vN;
void main() {
  mat4 M = modelMatrix;
  M[0][1] = 0.;
  M[2][1] = 0.;
  M[1][1] = 1.;
  vec4 w = M*vec4(position, 1.);
  vE = aEdge*4.;
  vP = w.xyz;
  vN = mat3(M)*normal.xyz;
  gl_Position = projectionMatrix*viewMatrix*w;
}
`,
    fragmentShader: `
precision highp float;
in vec4 vE;
in vec3 vP, vN;
uniform float uK, uTime;
uniform vec3 uCol, cameraPosition;
uniform vec2 uSweep;
layout(location = 0) out vec4 oCol;
void main() {
  vec2 e = min(vE.xy, vE.zw);
  float d = min(e.x, e.y), f = max(fwidth(d), 1e-4);
  float l = (1.-smoothstep(.012, .012+f*1.6, d))*clamp(.035/f, .10, 1.);
  vec3 V = normalize(cameraPosition-vP);
  float r = 1.-abs(dot(normalize(vN), V));
  float y = mix(uSweep.x, uSweep.y, fract(uTime*.16));
  float s = exp(-abs(vP.y-y)*1.1);
  float a = (.035+.10*r*r+l*.34+s*.35)*uK;
  oCol = vec4(uCol*a*1.5, a*.55);
}
`,
  });
}

/** Bois, plomb, tuile, fer, bronze, or, chaume, corde, toile : tout ce qui n'est pas pierre. */
export function craftMaterial(o = {}) {
  return litMaterial({
    name: 'charpente',
    uniforms: { tNoise: T.noise, ...S },
    vert:
      o.vert ||
      /* glsl */ `
in vec3 position;
in vec4 normal, aEdge, aInfo;
in float aOrder;
#ifndef DEPTH_PASS
out vec3 vP, vN;
out vec4 vE;
flat out vec4 vI;
out float vA;
#endif
${LAY_VERT} void main() {
  vec3 prm;
  mat4 M = objM(prm);
  vec4 w = M*vec4(position, 1.);
  float a = lay(prm, aOrder, w.xyz, int(aInfo.y+.5)==1?.16:.7);
  if (a<=0.) {
    gl_Position = vec4(0., 0., 9., 1.);
#ifndef DEPTH_PASS
    vP = vec3(0.);
    vN = vec3(0., 1., 0.);
    vE = vec4(1.);
    vI = vec4(0.);
    vA = 0.;
#endif
    return;
  }
#ifndef DEPTH_PASS
  vP = w.xyz;
  vN = mat3(M)*normal.xyz;
  vE = aEdge*4.;
  vI = aInfo;
  vI.x = fract(aInfo.x/255.+prm.y*7.137);
  vA = a*prm.z;
#endif
  gl_Position = projectionMatrix*viewMatrix*w;
}
`,
    frag:
      (o.objet ? '#define OBJET\n' : '') +
      /* glsl */ `
in vec3 vP, vN;
in vec4 vE;
flat in vec4 vI;
in float vA;
uniform sampler2D tNoise;
uniform float uAge, uForces, uLit;
#ifdef OBJET
in vec3 vL;
flat in float vF;
// Ce qui se tient à la main se regarde à cinquante centimètres : photos serrées, arêtes adoucies, usure. Tout suit l'objet, rien ne glisse quand il bouge.
/** Dans le fil : le long du plus grand côté d'une planchette, le long d'un manche. */ vec2 fil() {
  return abs(vE.z-1.)+abs(vE.w-1.)>.002&&vE.y+vE.w>vE.x+vE.z?vE.yx:vE.xy;
}
/** Arêtes abattues de quelques millimètres. */ vec3 arete(vec3 N, float r) {
  vec2 b = vec2(smoothstep(r, 0., vE.z)-smoothstep(r, 0., vE.x), smoothstep(r, 0., vE.w)-smoothstep(r, 0., vE.y));
  return dot(b, b)>0.?bump(N, vP, vE.xy, b, .85):N;
}
/** Osier tressé : des brins de neuf millimètres qui passent devant un montant, derrière le suivant. */ void osier(vec2 e, float dl, inout vec3 a, inout vec3 N, inout float ao) {
  vec2 q = e*vec2(37., 112.);
  float f = max(fwidth(q.y), fwidth(q.x)), lw = sat(1.6-f*1.5), row = floor(q.y), fy = fract(q.y)*2.-1., x = q.x+mod(row, 2.), ov = cos(3.14159*x), c = sqrt(max(0., 1.-fy*fy*.92)), h = hash12(vec2(row, floor((x+1.)*.5)));
  Ph w = photo(MANCHE, vec2(e.x*2.1+h*3., e.y*5.+h));
  vec3 br = mix(vec3(.40, .275, .135), vec3(.63, .475, .27), h*.75+.25*fract(h*7.3))*teinte(w, .8)*(.30+.70*c)*(.60+.40*ov);
  float m = smoothstep(.42, .16, abs(fract(q.x+.5)-.5))*smoothstep(-.25, -.8, ov);
  br = mix(br, vec3(.36, .25, .13)*(.55+.45*h), m*.8);
  a = mix(vec3(.385, .275, .145), br, lw);
  ao *= mix(1., .55+.45*c, lw);
  N = bump(N, vP, e, vec2(sin(3.14159*x)*.55, fy*.95)*lw+w.n*.5, dl);
}
#endif
void main() {
  vec3 V = normalize(cameraPosition-vP);
  vec3 Ng = normalize(vN);
  if (!gl_FrontFacing)Ng = -Ng;
  float dist = length(cameraPosition-vP);
  int mat = int(vI.y+.5);
  float rn = vI.x, r2 = fract(rn*57.31), r3 = fract(rn*131.7);

#ifdef OBJET
  vec4 nz = texture(tNoise, vL.xz*.9+vL.y*vec2(.53, .71)+rn*3.);
  bool fin = vF>.5;
#else
  vec4 nz = texture(tNoise, vP.xz*.05+vP.y*vec2(.03, .041));
#endif
  vec3 N = Ng;
  vec3 a;
  float rough = .8, f0 = .04, metal = 0., em = 0.;
  float dl = clamp(1.5-dist*.02, 0., 1.);
  float ao = vI.z/255.;
  float ed = min(min(vE.x, vE.y), min(vE.z, vE.w));
  float up = Ng.y;

#ifdef OBJET
  if (fin&&mat==0&&(vI.w<.5||vI.w>2.5)) { // manches et planchettes : bois lissé par la main, crasse dans les creux. 3 : fil debout ; 4 : douelles d'un seau
    vec2 e = vI.w>2.5?vE.yx:fil(), uv = e*vec2(1.9, 2.3)+vec2(r2*7., r3*5.);
    float dv = 1., jn = 0.;
    if (vI.w>3.5) {
      float s = (vE.x-1.)*13.5, k = floor(s);
      dv = hash11(k+rn*40.);
      uv += vec2(dv*3.7, dv*9.1);
      jn = 1.-smoothstep(.0, .055+fwidth(s), min(fract(s), 1.-fract(s)));
    }
    Ph w = photo(MANCHE, uv), g = photo(BOIS, e*vec2(1.1, 3.1)+vec2(r3*3., r2*9.));
    float cr = smoothstep(.40, .74, nz.x*.65+nz.w*.35);
    a = mix(vec3(.40, .262, .140), vec3(.535, .375, .215), .2+.6*r3)*(.84+.28*rn)*(vI.w>3.5?.78+.44*dv:1.);
    a *= teinte(w, 1.)*teinte(g, .45);
    a *= mix(vec3(1.), vec3(.60, .52, .45), cr*.75);
    N = arete(Ng, .0035);
    N = bump(N, vP, e, w.n+g.n*.35, 1.25*dl);
    rough = .74-.16*(1.-cr);
    f0 = .045;
    ao *= (.72+.28*smoothstep(0., .35, w.h))*(1.-.75*jn);
    a *= 1.-.55*jn;
    a *= mix(.80, 1., smoothstep(0., .004, ed));
  } else if (fin&&mat==3) { // fer forgé : peau noire de la forge, rouille dans les creux, arêtes et tranchant polis par le travail. 5 : vE.y part du tranchant
    vec2 uv = vE.xy*2.3+vec2(r2, r3)*5.;
    Ph w = photo(FER, uv), g = photo(FER, uv.yx*3.7+.31);
    float l = lum(w.t), l2 = lum(g.t), ro = smoothstep(.50, .82, nz.x*.62+nz.z*.38+(1.-l)*.32);
    float po = smoothstep(.007, .0, ed+(1.-l2)*.003)*.75;
    if (vI.w>4.5)po = max(po, smoothstep(.105, .012, vE.y+(nz.y-.5)*.075+(1.-l)*.022));
    po *= 1.-ro*.6;
    a = mix(vec3(.150, .142, .135), vec3(.235, .112, .050), ro*.80)*mix(.45, 1., l)*(.72+.34*l2);
    a = mix(a, vec3(.44, .425, .405)*(.62+.42*l*l2), po);
    N = arete(Ng, .0045);
    N = bump(N, vP, uv, w.n*1.5+g.n.yx*.7, mix(1.5, .75, po)*dl);
    f0 = mix(.055, .30, po);
    metal = mix(.18, .80, po)*(1.-ro*.7);
    rough = mix(.66, .40, po)+ro*.16-.10*(l-1.);
    ao *= .80+.20*w.h;
  } else if (fin&&mat==22) {
    if (vE.x<.999&&vE.w>.999) {
      float s = vE.x*46.+vE.y*(1./.069)*2., f = fract(s)*2.-1., c = sqrt(max(0., 1.-f*f*.9)), h = hash11(floor(s)+rn*20.);
      Ph w = photo(MANCHE, vec2(s*.06, vE.x*3.));
      a = mix(vec3(.36, .245, .12), vec3(.56, .415, .23), h)*(.34+.66*c)*teinte(w, .7);
      N = bump(Ng, vP, vE.xy, vec2(f, f*.6)*.8, dl);
      ao *= .6+.4*c;
    } else osier(vE.xy, dl, a, N, ao);
    rough = .80;
  } else if (fin&&mat==8) {
    vec2 q = vE.xy*620.;
    float lw = sat(1.4-max(fwidth(q.x), fwidth(q.y))*.6);
    vec4 p = texture(tNoise, vE.xy*vec2(2.3, 1.6)+rn), p2 = texture(tNoise, vE.xy*vec2(6.1, 4.7)+r2);
    a = mix(vec3(.60, .525, .385), vec3(.475, .40, .275), p.x)*(1.+.16*lw*sin(q.x)*sin(q.y))*(.80+.40*p2.w);
    N = bump(Ng, vP, vE.xy, (p.xz-.5)*1.7+(p2.xz-.5)*.9, .9*dl);
    rough = .96;
  } else if (fin&&mat==20) {
    vec2 q = vE.xy*2.6+vec2(r2, r3)*3.;
    Ph w = photo(FER, q);
    vec4 p = texture(tNoise, vE.xy*3.7+rn);
    float l = lum(w.t);
    a = mix(vec3(.215, .118, .062), vec3(.375, .225, .120), p.x)*mix(.6, 1., l)*(.84+.3*rn);
    N = arete(Ng, .005);
    N = bump(N, vP, q, w.n+(p.xz-.5)*1.1, 1.1*dl);
    rough = .60+.12*p.w;
    f0 = .045;
  } else
#endif
  if (mat==0) {
    vec2 uv = vec2(vE.x*.80+r2*7., vE.y*1.30+r3*5.);
    Ph w = photo(BOIS, uv);
    a = mix(vec3(.43, .295, .165), vec3(.575, .425, .255), .25+.5*r3)*(.80+.34*rn);
    a = mix(a, vec3(.335, .31, .275), uAge*.55*(1.-uIndoor));
    a *= teinte(w, .90);
    N = bump(Ng, vP, uv, w.n, 1.15*dl);
    a *= mix(.62, 1., smoothstep(0., .018, ed));
    rough = .82;
    if (vI.w>1.5) {
      vec4 b = texture(tNoise, vP.xy*.9+vP.z*.7+rn);
      float q = vE.x*58.+b.x*3., l = abs(fract(q)-.5)*2.;
      a = mix(vec3(.60, .455, .29), vec3(.40, .275, .155), smoothstep(.55, .98, l)*.75)*(.86+.22*b.y);
      a = mix(a, a*vec3(.80, .70, .62), smoothstep(.16, .05, vE.x));
      a = mix(vec3(.10, .08, .062), a, smoothstep(.012, .024, vE.y));
      N = Ng;
      rough = .88;
    } else if (vI.w>.5) {
      a *= vec3(.50, .43, .37);
      rough = .66;
    }
  } else if (mat==1) {
    float ox = nz.x*.6+texture(tNoise, vP.xz*.31+vP.y*.23).x*.5;
    a = mix(vec3(.285, .31, .345), vec3(.52, .545, .565), smoothstep(.35, .8, ox))*(.86+.24*rn);
    float dk = smoothstep(.0, .05, ed);
    a *= mix(.55, 1., dk);
    N = normalize(Ng+(vec3(nz.x, nz.y, nz.z)-.5)*.10+(vec3(rn, r2, r3)-.5)*.05);
    rough = .50+.18*ox;
    f0 = .20;
    metal = .25;
  } else if (mat==2&&vI.w>.5) {
    vec2 q = vec2(vP.x+vP.z, vP.y);
    q = q*vec2(.8, 1.3)+rn;
    Ph w = photo(BOIS, q);
    a = mix(vec3(.38, .27, .165), vec3(.30, .28, .25), uAge*.6)*w.t;
    N = bump(Ng, vP, q, w.n, dl);
    rough = .88;
  } else if (mat==2) {
    vec2 q = vE.xy, qt = vec2(q.x/.18, q.y/.13), fw = fwidth(qt);
    float lf = sat(1.55-max(fw.x, fw.y)*1.5), ly = sat(1.5-fw.y*1.35);
    float row = floor(qt.y), sh = .5*mod(row, 2.), col = floor(qt.x+sh);
    float h = mix(.5, hash12(vec2(col, row)+rn*50.), lf);
    float fy = fract(qt.y), fx = fract(qt.x+sh);
    vec2 wp = vec2(vP.x+vP.z, vP.y*1.35+(vP.x-vP.z)*.31);
    vec4 gz = texture(tNoise, wp*.11), gf = texture(tNoise, wp*.62), gh = texture(tNoise, wp*vec2(2.9, 3.7));
    float eX = smoothstep(.03, .10, min(vE.x, vE.z));
    a = mix(vec3(.40, .165, .085), vec3(.63, .35, .185), clamp(h*.8+gz.x*.55-.17+(gh.x-.5)*1.5*(1.-.6*lf), 0., 1.));
    a = mix(a, vec3(.25, .18, .14), mix(smoothstep(.56, .80, gh.w)*.75, step(.86, fract(h*7.)), lf)*.7);
    a = mix(a, vec3(.50, .36, .235), smoothstep(.50, .80, gf.x)*.42);
    a *= .64+.34*nz.x+.34*gz.w;
    float gp = mix(1., smoothstep(.0, .06, fx)*smoothstep(1., .94, fx), eX), gy = smoothstep(0., .22, fy);
    a *= mix(.93, mix(.45, 1., gp), lf)*mix(.86, mix(.42, 1., gy), ly);
    vec2 b = vec2((fx-.5)*.5+(h-.5)*.3, -.55*smoothstep(.25, .0, fy))*vec2(lf, ly);
    N = bump(Ng, vP, q, b, .7*dl);
    float ms = smoothstep(.55, .8, nz.x+nz.w*.3)*uAge;
    a = mix(a, vec3(.24, .26, .12), ms*.6);
    rough = .88;
  } else if (mat==3) {
    a = vec3(.12, .11, .10)*(.7+.6*nz.x);
    a = mix(a, vec3(.28, .13, .06), smoothstep(.5, .75, nz.x)*.5);
    f0 = .3;
    metal = .55;
    rough = .52;
  } else if (mat==4) {
    a = mix(vec3(.55, .36, .14), vec3(.33, .26, .13), nz.x);
    a = mix(a, vec3(.16, .33, .25), uAge*.5*smoothstep(.45, .7, nz.x));
    f0 = .5;
    metal = .8;
    rough = .36;
  } else if (mat==5) {
    vec4 m1 = texture(tNoise, vP.zy*2.3+vP.x), m2 = texture(tNoise, vP.yz*7.1+vP.x*3.);
    a = mix(vec3(1., .74, .32), vec3(.92, .60, .22), m1.x);
    N = normalize(Ng+(vec3(m1.y, m2.y, m1.z)-.5)*.16*dl+(vec3(m2.x, m2.z, m2.w)-.5)*.14*dl);
    ao *= .75+.4*m1.x;
    f0 = .9;
    metal = 1.;
    rough = .24+.16*m2.x;
  } else if (mat==6) {
    vec2 q = vE.xy;
    float bl = texture(tNoise, q*.13+rn).x, un = texture(tNoise, vec2(q.x*.42+rn, q.y*.23)).x, s1 = texture(tNoise, vec2(q.x*2.1+rn*9., q.y*.38)).w;
    // brins couchés dans le sens de la pente, bouts coupés en ourlets très adoucis
    vec2 uv = vec2(q.x*.46+rn*7.+(un-.5)*.10, q.y*.60+r2*3.);
    Ph w = photo(CHAUME, uv);
    float br = q.y/.78+(un-.5)*1.5+(s1-.5)*.55, fy = fract(br), bt = smoothstep(.0, .10, fy)*smoothstep(1., .90, fy);
    a = mix(vec3(.455, .365, .215), vec3(.40, .365, .30), .22+.55*uAge+.26*bl);
    a *= teinte(w, .95)*mix(.86, 1.03, bt)*(.86+.28*un);
    a = mix(a, vec3(.205, .215, .095)*w.t, smoothstep(.56, .84, bl*.9+(Ng.z<0.?.10:0.))*.45);
    N = bump(Ng, vP, uv, w.n+vec2(0., (bt-1.)*.12), 1.*dl);
    rough = .97;
    ao *= .86+.14*bt;
    if (vI.w>.5) {
      vec2 e = vec2(vP.x*.9+vP.z*1.1, -vP.y)*.8+rn;
      w = photo(CHAUME, e);
      a = mix(vec3(.40, .325, .195), vec3(.33, .29, .215), bl)*teinte(w, 1.);
      N = bump(Ng, vP, e, w.n, 1.2*dl);
      ao = .62+.4*w.h;
    }
  } else if (mat==7) {
    float tw = sin((vE.x*3.+vE.y)*140.);
    a = vec3(.50, .40, .25)*(.75+.2*tw);
    rough = .95;
  } else if (mat==8) {
    a = mix(vec3(.72, .66, .52), vec3(.60, .52, .38), nz.x);
    rough = .95;
  } else if (mat==10) {
    float k = fract(rn*3.7);
    a = mix(vec3(.78, .70, .55), k<.33?vec3(.72, .55, .34):k<.6?vec3(.80, .77, .70):vec3(.70, .60, .44), .8)*(.84+.22*nz.x);
    float dr = smoothstep(.45, .75, texture(tNoise, vec2((vP.x+vP.z)*.3, vP.y*.05)).w);
    a *= 1.-.28*dr;
    vec2 q = vE.xy*.5+vec2(r2, r3)*7.;
    Ph w = photo(ENDUIT, q);
    a = mix(a, vec3(.36, .26, .15), smoothstep(.72, .8, nz.x+nz.y*.1)*.7);
    a *= teinte(w, .9);
    N = bump(Ng, vP, q, w.n, .75*dl);
    rough = .95;
  } else if (mat==11) {
    vec2 q = vE.xy*vec2(.8, 1.3)+rn;
    Ph w = photo(BOIS, q);
    a = vec3(.15, .095, .055)*w.t;
    N = bump(Ng, vP, q, w.n, .9*dl);
    rough = .8;
  } else if (mat==12) {
    a = vec3(.035, .030, .028);
    rough = .4;
  } else if (mat==13) {
    vec2 uv = vE.xy*vec2(.5, -.5)+vec2(floor(r2*9.)*.37, floor(r3*9.)*.41);
    Ph w = photo(MOELLON, uv);
    vec4 wv = texture(tNoise, vE.xy*.9+rn*3.);
    a = mix(vec3(.58, .515, .405), vec3(.50, .455, .375), rn)*teinte(w, .80)*(.86+.28*wv.x);
    ao *= .78+.27*w.h;
    N = bump(Ng, vP, uv, w.n, 1.1*dl);
    float dm = smoothstep(1.4, -.6, vP.y+.9+nz.x*1.2);
    a *= 1.-.3*dm;
    if (vI.w>.5)a *= mix(vec3(.16, .15, .145), vec3(.62, .60, .58), smoothstep(.30, .72, wv.x*.55+texture(tNoise, vP.xy*.13+vP.z*.11).x*.5));
    rough = .92;
  } else if (mat==15) {
    float an = (r2>.5?0.:1.35)+(r3-.5)*.5;
    mat2 R = mat2(cos(an), -sin(an), sin(an), cos(an));
    vec2 uv = R*vE.xy*1.12+vec2(r2, r3)*17.;
    Ph w = photo(PIERRE, uv);
    vec4 t = vec4(w.n*.5+.5, w.h, sat(.5*lum(w.t)));
    a = mix(vec3(.80, .715, .565), vec3(.765, .655, .48), r2*.85);
    a = mix(a, vec3(.745, .70, .62), step(.86, r3)*.7);
    if (vI.w>.5) {
      if (vI.w<1.5)a = mix(vec3(.74, .725, .68), vec3(.66, .655, .63), t.w);
      else if (vI.w<2.5) {
        vec4 u = texture(tNoise, vE.xy*2.7+rn);
        a = mix(vec3(.90, .72, .43), vec3(.83, .60, .29), u.x)*(.80+.30*u.y);
      } else if (vI.w<3.5) {
        float w = texture(tNoise, vec2(vE.x*.35+rn, vE.y*.21)).x, y = vE.y*21.+w*3.4, f = fract(y), h = hash11(floor(y)+rn*30.);
        a = mix(vec3(.80, .71, .55), vec3(.66, .54, .37), h*.9)*(.86+.2*w);
        float l = smoothstep(.0, .10, f)*smoothstep(1., .80, f);
        a *= mix(mix(.42, .80, step(.45, h)), 1., l);
      } else a = mix(vec3(.80, .71, .56), vec3(.70, .59, .43), smoothstep(.3, .7, texture(tNoise, vE.xy*.8+rn).x));
    }
    a *= teinte(w, .95)*(.845+.235*rn);
    // pierre fraîche : sillons du taillant bien marqués, arêtes vives un peu ébréchées
    float gv = dot(t.xy*2.-1., vec2(.61, .79));
    a *= 1.+gv*.16*dl;
    float be = 1.-smoothstep(.0, .022, ed);
    float eb = smoothstep(.50, .72, texture(tNoise, vP.xy*1.7+vP.z*1.3+rn).x)*be;
    a *= 1.+be*.07-eb*.16;
    N = bump(Ng, vP, uv, (t.xy*2.-1.), (.80+.5*eb)*dl);
    rough = .90;
    ao *= mix(1., .55+.6*t.z, .5*dl)*(1.-.25*eb);
  } else if (mat==19) {
    vec4 t = texture(tNoise, vP.xz*1.5+vP.y*1.1), t2 = texture(tNoise, vP.zx*4.1-vP.y*2.3+vec2(0., uTime*.006));
    em = sat(t.x*.75+t2.x*.55-.34+.10*sin(uTime*1.7+rn*30.+t.y*9.));
    a = vec3(.07, .06, .055)*(.6+.8*t2.y);
    N = bump(Ng, vP, vP.xz, vec2(t2.x-.5, t2.w-.5)*2., .8*dl);
    rough = .95;
  } else if (mat==16) {
    vec4 t = texture(tNoise, vP.xz*.35+vP.y*.3), t2 = texture(tNoise, vP.xz*1.7+vP.y);
    float sb = step(.5, rn);
    vec2 q = vP.xz*.77+vP.y*vec2(.41, .33);
    Ph w = photo(TERRE, q);
    a = mix(mix(vec3(.34, .26, .165), vec3(.235, .175, .115), t.x), mix(vec3(.66, .55, .36), vec3(.56, .46, .29), t.x)*(.82+.36*t2.w), sb)*teinte(w, .9-.65*sb);
    N = bump(Ng, vP, q, w.n*(1.2-.8*sb)+vec2(t2.x-.5, t2.y-.5)*.8*sb, .9*dl);
    rough = .97;
  } else if (mat==17) {
    vec4 t = texture(tNoise, vec2(vE.x*2.3+rn*5., vE.y*.5)), t2 = texture(tNoise, vec2(vE.x*.6, vE.y*3.1)+rn);
    a = mix(vec3(.40, .32, .15), vec3(.66, .55, .29), t.w*.7+t2.w*.4);
    a *= .7+.5*t2.x;
    N = normalize(Ng+(vec3(t.x, t2.y, t.z)-.5)*.6);
    rough = .97;
  } else if (mat==18) {
    vec4 t = texture(tNoise, vec2(vE.x*.35+rn*3., vE.y*3.2)), w = grain(BOIS, vec2(vE.x*.6+r2, vE.y*1.1+r3));
    a = mix(vec3(.30, .235, .17), vec3(.46, .37, .27), t.w)*(.72+.5*w.w);
    a = mix(a, vec3(.56, .44, .29), smoothstep(.62, .75, t.x)*.45);
    N = bump(Ng, vP, vE.xy, vec2((w.x-.5), (t.w-.5)*1.4), .6*dl);
    rough = .93;
#define ECO(q) (abs(texture(tNoise,vec2((q).x*.40+rn*3.,(q).y*1.45)).x-.5)*2.7+abs(texture(tNoise,vec2((q).x*1.1,(q).y*4.3)+r2).x-.5)*1.1)
    if (vI.w>.5) {
      float h = ECO(vE.xy), hx = ECO(vE.xy+vec2(.03, 0.)), hy = ECO(vE.xy+vec2(0., .010)), s = smoothstep(.10, .80, h);
      vec4 c = texture(tNoise, vE.xy*vec2(1.7, 2.3)+r3);
      a = mix(vec3(.050, .040, .031), vec3(.345, .30, .245), s)*(.72+.5*c.z);
      a = mix(a, vec3(.36, .385, .29), smoothstep(.55, .72, c.w)*.40*s);
      N = bump(Ng, vP, vE.xy, vec2(h-hx, h-hy)*1.5, .9*dl);
      rough = .96;
      ao *= mix(.55, 1., s);
    }
  } else if (mat==20) {
    a = mix(vec3(.22, .13, .075), vec3(.36, .23, .13), nz.x)*(.8+.35*rn);
    rough = .62;
  } else if (mat==21) {
    a = vec3(.045, .05, .045);
    rough = .08;
    f0 = .03;
    N = normalize(Ng+vec3(sin(vP.x*9.+uTime*1.3), 0., cos(vP.z*8.+uTime*1.1))*.02);
  } else if (mat==22) {
    vec2 q = vE.xy*vec2(9., 22.);
    float lw = 1./(1.+dot(fwidth(q), vec2(1.))*1.3);
    float c = floor(q.x);
    float wv = sin(q.y*3.14159+mod(c, 2.)*3.14159)*lw;
    float h = hash12(vec2(c, floor(q.y))+rn*40.);
    float ex = abs(fract(q.x)-.5)*2.*lw;
    a = mix(vec3(.36, .28, .165), vec3(.55, .44, .27), mix(.5, h, lw))*(.72+.30*wv)*(.80+.20*(1.-ex*ex));
    N = normalize(Ng+vec3(0., 0., wv*.25));
    rough = .95;
  } else if (mat==23) {
    vec4 t = texture(tNoise, vP.xz*.6+vP.y*.4);
    vec4 t2 = texture(tNoise, vP.xz*2.7+vP.y*1.9);
    a = vec3(.86, .845, .80)*(.74+.22*t.x+.16*t2.x);
    N = bump(Ng, vP, vP.xz, vec2(t.x-.5+(t2.x-.5)*.7, t.z-.5+(t2.z-.5)*.7), .6*dl);
    rough = .95;
  } else if (mat==14) {
    a = mix(vec3(.34, .07, .05), mix(vec3(.10, .16, .34), vec3(.52, .38, .14), step(.66, rn)), step(.33, rn))*(.8+.4*nz.x);
    rough = .95;
    if (vI.w>1.5)a = (vI.w<2.5?vec3(.36, .05, .045):vI.w<3.5?vec3(.075, .13, .36):vec3(.075, .22, .12))*(.8+.4*nz.x);
    else if (vI.w>.5) {
      vec2 q = vE.xy/.030, f = fract(q)-.5;
      float d = length(f), w = fwidth(q.x)+fwidth(q.y), g = 1.-smoothstep(.17, .17+w, d);
      a = mix(mix(vec3(.030, .085, .36), vec3(.10, .42, .44), smoothstep(.36, .30, d)), vec3(.95, .66, .28), g*sat(1.6-w));
      rough = .20;
      f0 = .06;
    }
  } else {
    a = vec3(.86, .83, .76)*(.8+.3*nz.x);
    rough = .85;
  }
  a *= mix(1., .86, uSeason.y*sat(.5+up)*(1.-metal));
  rough = mix(rough, rough*.6, uSeason.y*sat(up));
  vec4 am = ambientAt(vP, N);
  float sn = uSeason.x*smoothstep(.35, .62, up+nz.x*.22-.08)*smoothstep(.45, .75, am.a);
  a = mix(a, vec3(.86, .89, .94), sn);
  metal *= 1.-sn;
  rough = mix(rough, .9, sn);
  f0 = mix(f0, .04, sn);
  if (uForces>.01)a = mix(a, vec3(lum(a)), uForces*.7);
  Surf s;
  s.P = vP;
  s.N = N;
  s.Ng = Ng;
  s.V = V;
  s.alb = a;
  s.rough = rough;
  s.f0 = f0;
  s.metal = metal;
  s.ao = ao;
  s.trans = mat==8||mat==14&&abs(vI.w-1.)>.5?.35:0.;
  s.emis = mat==12?vec3(1., .55, .20)*uLit*step(.42, fract(rn*17.3))*(.35+.65*fract(rn*9.1)):mat==19?mix(vec3(.10, .008, .0), mix(vec3(2.6, .42, .03), vec3(10., 4.2, .95), em*em), smoothstep(.10, .62, em)):vec3(0.);
  if (metal>.5&&uCier[0].w>0.) {
    s.emis += a*cierges(vP, N)*.40*(1.-smoothstep(.05, .40, am.a));
    vec3 l = uCier[0].xyz-vP;
    float d2 = dot(l, l);
    if (d2<60.) {
      vec3 rf = reflect(-V, N);
      float s1 = sat(dot(rf, normalize(l+vec3(0., .15, 1.12)))), s2 = sat(dot(rf, normalize(l+vec3(0., .15, -1.12)))), df = .17+.23*sat(dot(N, l)/sqrt(d2))+.9*(pow(s1, 7.)+pow(s2, 7.))+2.6*(pow(s1, 60.)+pow(s2, 60.));
      s.emis += a*vec3(1., .66, .36)*uCier[0].w*ao*df*(.95+.05*sin(uTime*7.3))/(d2+.5);
    }
  }
  vec4 c = shadeA(s, am);
  c.rgb = applyFog(c.rgb, vP);
  if (mat==7)c.a = 0.;
  oCol = c;
}
`,
  });
}
