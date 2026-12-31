import * as THREE from 'three';
import { litMaterial, G } from '../gfx/pipeline.js';
import { T } from '../gfx/materials.js';
import { serrees } from '../gfx/photos.js';
import { fichier, enJson } from '../core/reseau.js';
import { bakeClips, FRAMES } from './gestes.js';
import { APLOMB } from './allure.js';
import { clamp, lerp, rng } from '../core/util.js';

// Affichage des habitants, des ouvriers et des bêtes : corps partagés, squelette lu dans une
// texture, tenue et outil
// choisis par un masque de pièces propre à chaque instance.
export const PART = {
  GUIMPE: 28,
  TRESSE: 29,
  HAIR: 1,
  BEARD: 2,
  COIF: 3,
  HOOD: 4,
  STRAWHAT: 5,
  CAP: 6,
  APRON: 7,
  VEIL: 8,
  MITRE: 9,
  CAPE: 10,
  TONSURE: 11,
  MALLET: 12,
  TROWEL: 13,
  SHOVEL: 14,
  AXE: 15,
  BASKET: 16,
  HAMMER: 17,
  HOE: 18,
  STAFF: 19,
  ROD: 20,
  CANDLE: 21,
  CROZIER: 22,
  BUCKET: 23,
  PICK: 24,
  SACK: 25,
  BEAM: 26,
};
export const TOOLS = 0b111111111111111000000000000; // bits 12..26
/**
 * Mains fermées sur un manche : la droite, la gauche. Outils tenus d'une main, à deux mains, de la
 * gauche.
 */
export const POING = { D: 1 << 30, G: (1 << 31) >>> 0 };
const TIENT = new Set([12, 13, 14, 15, 17, 18, 19, 20, 21, 23, 24]);
const DEUX = new Set([14, 15, 18, 24]);
const uClip = { value: new THREE.Vector4(1, 1, 0, 0) };
const tClip = { value: null };
const tVis = { value: null };
const tPeau = { value: null };
/**
 * La pose du joueur, refaite à chaque image : une texture à elle, petite, pour ne pas toucher à
 * celle où puisent tous les autres.
 */
export const tMoi = { value: null };
/**
 * Visages : lignes de la table (0-11 formes, 12-17 expressions, 18-19 têtes de base, 20-31
 * normales).
 */
export const VISAGE = {
  h_jeune: 0,
  h_fort: 1,
  h_large: 2,
  h_sec: 3,
  h_vieux: 4,
  h_vieux_rond: 5,
  h_gamin: 6,
  h_fin: 7,
  f_jeune: 8,
  f_mure: 9,
  f_vieille: 10,
  f_ronde: 11,
};

const VERT = /* glsl */ `
in vec3 position;
in vec4 normal, aMat, aBone, aWt;
in uint aCol;
in vec4 iA, iB, iD, iE;
in uvec4 iC;
uniform highp sampler2D tClip, tVis, tMoi;
uniform vec4 uClip;
#ifndef DEPTH_PASS
out vec3 vP, vN, vR;
out float vO;
flat out vec4 vC;
flat out vec4 vK;
flat out int vM;
flat out vec4 vT;
#endif
flat out float vF;
mat3 tourne(vec2 a) {
  float c = cos(a.x), s = sin(a.x), d = cos(a.y), e = sin(a.y);
  return mat3(c, 0., -s, 0., 1., 0., s, 0., c)*mat3(1., 0., 0., 0., d, -e, 0., e, d);
}
vec4 B(float b, float k, float v) {
  float x = (b*3.+k+.5)*uClip.x;
  return abs(v-uClip.z)<.01?textureLod(tMoi, vec2(x, .5), 0.):textureLod(tClip, vec2(x, (v+.5)*uClip.y), 0.);
}
vec3 rgb(uint c) {
  vec3 k = vec3(float((c>>16u)&255u), float((c>>8u)&255u), float(c&255u))/255.;
  return k*k;
}
void main() {
  uint bit = uint(aMat.y+.5);
  vF = float(iC.w>>24u)/255.;
  uint fw = uint(aMat.w+.5);
  if (((iC.x>>bit)&1u)==0u||vF<=0.||(fw>0u&&((iC.x>>(29u+fw))&1u)==1u)) {
    gl_Position = vec4(0., 0., 9., 1.);
#ifndef DEPTH_PASS
    vP = vec3(0.);
    vN = vec3(0., 1., 0.);
    vR = vec3(0.);
    vO = 1.;
    vC = vec4(0.);
    vK = vec4(0.);
    vM = 0;
    vT = vec4(0.);
#endif
    return;
  }
  vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.);
  for (int i = 0; i<4; i++) {
    float w = aWt[i];
    if (w<.004)continue;
    float q = aBone[i];
    float k = 1.-iB.z;
    if (k>.001) {
      k *= w;
      a += k*B(q, 0., iB.x);
      b += k*B(q, 1., iB.x);
      c += k*B(q, 2., iB.x);
    }
    k = iB.z;
    if (k>.001) {
      k *= w;
      a += k*B(q, 0., iB.y);
      b += k*B(q, 1., iB.y);
      c += k*B(q, 2., iB.y);
    }
  }
  vec3 r = position*(1./12000.), r0 = r, nm = normal.xyz;
  if (bit==8u||bit==28u) {
    float e = (1.-smoothstep(1.335, 1.415, r.y))*smoothstep(-.03, .03, r.z);
    r.z -= .022*e;
    r.x *= 1.-.10*e;
  }
  /* le bas du voile reste sous la robe */int code = int(iD.x+.5), fac = code&15;
  if (aCol>0u) {
    int k = int(aCol&0x7fffu)-1;
    vec3 dl = texelFetch(tVis, ivec2(k, fac), 0).xyz+iD.y*texelFetch(tVis, ivec2(k, 12), 0).xyz+iD.z*texelFetch(tVis, ivec2(k, 13), 0).xyz;
    if (iD.w>.01)dl += iD.w*(texelFetch(tVis, ivec2(k, 14), 0).xyz+.35*texelFetch(tVis, ivec2(k, 15), 0).xyz);
    else if (iD.w<-.01)dl -= iD.w*texelFetch(tVis, ivec2(k, 16), 0).xyz;
    if (bit==2u||(bit==1u&&(iC.x&96u)!=0u)) {
      vec3 pb = texelFetch(tVis, ivec2(k, fac>7?19:18), 0).xyz;
      float q = bit==2u?iE.w:mix(1., .12, smoothstep(1.655, 1.68, r.y));
      r = pb+(r-pb)*q;
    }
    r += dl;
    if ((aCol&0x8000u)==0u)nm = texelFetch(tVis, ivec2(k, 20+fac), 0).xyz;
  }
  {
    float wh = 0.;
    for (int i = 0; i<4; i++)if(int(aBone[i]+.5)==2)wh += aWt[i];
#ifndef DEPTH_PASS
    if (iE.w<-.5&&(wh>.30||r.y>1.43)) {
      gl_Position = vec4(0., 0., 9., 1.);
      vP = vec3(0.);
      vN = vec3(0., 1., 0.);
      vR = vec3(0.);
      vO = 1.;
      vC = vec4(0.);
      vK = vec4(0.);
      vM = 0;
      vT = vec4(0.);
      return;
    }
#endif
    if (wh>.01&&aBone.x<14.5) {
      float hs = code>=128?1.20:1.;
      const vec3 pv = vec3(0., 1.515, -.030);
      mat3 R = tourne(iE.xy*wh);
      r = pv+R*(r-pv)*mix(1., hs, wh);
      nm = R*nm;
    }
  }
  vec4 h = vec4(r, 1.);
  vec3 p = vec3(dot(a, h), dot(b, h), dot(c, h))*iB.w;
  float s = sin(iA.w), o = cos(iA.w);
  vec3 w = vec3(o*p.x+s*p.z, p.y, -s*p.x+o*p.z)+iA.xyz;
#ifndef DEPTH_PASS
  vec3 n = vec3(dot(a.xyz, nm), dot(b.xyz, nm), dot(c.xyz, nm));
  vN = vec3(o*n.x+s*n.z, n.y, -s*n.x+o*n.z);
  vP = w;
  vR = r0;
  vT = vec4(float((code>>4)&7), float(fac), iE.z, iD.z);
  vO = aMat.z/255.;
  int m = int(aMat.x+.5);
  vM = m==1&&bit==4u?23:m;
  float tone = float(iC.y>>24u)/255., hair = float(iC.z>>24u)/255.;
  float sd = fract(float(iC.y&65535u)*.00137+float(iC.z&65535u)*.00211+iC2(iC.w));
  vec3 q = vec3(.5);
  float ro = .93;
  if (m==0) {
    q = vec3(tone);
    ro = .5;
  } else if (m==20) {
    q = hair>.45&&hair<.8?mix(vec3(.115, .19, .24), vec3(.16, .20, .12), step(.62, sd)):mix(vec3(.105, .058, .026), vec3(.17, .115, .05), step(.7, sd));
    ro = .07;
  } else if (m==21) {
    q = vec3(.60, .52, .38);
    ro = .25;
  } else if (m==22) {
    q = vec3(.25, .055, .045);
    ro = .35;
  } else if (m==1)q = rgb(iC.y);
  else if (m==2)q = rgb(iC.w);
  else if (m==3) {
    q = mix(vec3(.105, .062, .038), vec3(.19, .12, .07), sd);
    ro = .7;
  } else if (m==4) {
    q = vec3(.10, .055, .03);
    ro = .6;
  } else if (m==5) {
    q = hair<.45?mix(vec3(.035, .022, .014), vec3(.10, .055, .028), hair*2.2):hair<.7?vec3(.23, .135, .06):hair<.8?vec3(.26, .095, .035):vec3(.42, .40, .37);
    ro = .62;
  } else if (m==6)q = mix(vec3(.50, .45, .355), vec3(.68, .64, .55), sd);
  else if (m==7||m==11)q = rgb(iC.z);
  else if (m==8) {
    q = mix(vec3(.30, .19, .105), vec3(.52, .42, .29), step(.5, sd));
    ro = .8;
  } else if (m==9)q = vec3(.64, .49, .23);
  else if (m==10) {
    q = vec3(.86, .60, .22);
    ro = .34;
  } else if (m==12)q = vec3(.40, .27, .15);
  else if (m==13) {
    q = vec3(.24, .235, .225);
    ro = .42;
  } else if (m==14)q = vec3(.63, .55, .42);
  else if (m==15)q = vec3(.44, .33, .18);
  else if (m==16)q = vec3(1.);
  else if (m==17) {
    q = rgb(iC.y);
    ro = .62;
  } else if (m==18)q = vec3(.50, .43, .30);
  else if (m==19)q = vec3(.075, .06, .045);
  vC = vec4(q, ro);
  vK = vec4(sd, tone, hair, float((iC.x>>27u)&1u));
#endif
  gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.);
}
`.replace('iC2(iC.w)', 'float(iC.w&65535u)*.00093');

const FRAG = /* glsl */ `
in vec3 vP, vN, vR;
in float vO;
flat in vec4 vC;
flat in vec4 vK;
flat in int vM;
flat in vec4 vT;
flat in float vF;
uniform sampler2D tNoise;
uniform mediump sampler2DArray tPeau;
vec3 poil(float h) {
  return h<.45?mix(vec3(.030, .019, .012), vec3(.085, .047, .024), h*2.2):h<.7?vec3(.21, .12, .052):h<.8?vec3(.24, .085, .03):vec3(.40, .385, .355);
}
void main() {
  if (vF<.995&&hash12(gl_FragCoord.xy+floor(uTime*0.))>vF)discard;
  vec3 V = normalize(cameraPosition-vP), Ng = normalize(vN);
  if (!gl_FrontFacing)Ng = -Ng;
  vec3 N = Ng, a = vC.rgb;
  float ro = vC.a, f0 = .035, me = 0., tr = 0., ao = vO;
  vec3 em = vec3(0.);
  float dist = length(cameraPosition-vP), dl = clamp(1.4-dist*.05, 0., 1.);
  vec2 uv = abs(vR.x)>.19&&vR.y<1.45?vec2(vR.z*1.5+vR.x*.35, vR.y*.92-abs(vR.x)*.5):vec2(atan(vR.x, vR.z+.02)*.20+vR.x*.12, vR.y);
  if (vM==0) {
    float fine = clamp(1.6-dist*.22, 0., 1.), lay = vT.x;
    vec3 hc = poil(vK.z);
    if (vR.y>1.3) {
      float th = atan(vR.x, vR.z+.012), t = abs(th)*.31831;
      vec2 q = vec2(.5+.5*sign(th)*t*(1.9-.9*t), 1.-(vR.y-1.42)/.34);
      vec4 p = texture(tPeau, vec3(q, lay));
      a = p.rgb*vec3(.86, .975, 1.12);
      float br = smoothstep(.50, .66, p.a), st = min(p.a*2., 1.)*(1.-br);
      float bas = smoothstep(1.60, 1.57, vR.y)*step(-.02, vR.z);
      a = mix(a, mix(a*.60, hc, .40), st*mix(.85, .34+.5*vK.x, bas)*(vT.y>7.5?.7:1.));
      a = mix(a, hc*.9, br*.86);
      if (fine>0.) {
        const float e = 1./512.;
        float l0 = dot(p.rgb, vec3(.4)), lu = dot(texture(tPeau, vec3(q+vec2(e, 0.), lay)).rgb, vec3(.4)), lv = dot(texture(tPeau, vec3(q+vec2(0., e), lay)).rgb, vec3(.4));
        N = bump(Ng, vP, q, vec2(l0-lu, l0-lv)/max(l0, .05)*1.9, fine);
      }
      ro = mix(.50, .40, smoothstep(.055, .085, vR.z)*smoothstep(1.52, 1.60, vR.y));
      ro += .12*br+.1*st;
    } else {
      vec4 n2 = texture(tNoise, vR.zy*7.+vK.x);
      a = textureLod(tPeau, vec3(.37, .44, lay), 4.).rgb*(.86+.26*n2.x)*vec3(.87, .95, 1.05);
      a = mix(a, vec3(.30, .26, .21), .30*n2.w*vK.x);
      N = normalize(Ng+(n2.xyz-.5)*.10*fine);
      ro = .55;
    }
    a *= mix(vec3(1.05, 1.02, 1.), vec3(.66, .54, .46), vC.r*.85);
    tr = .09;
    f0 = .028;
  } else if (vM==20) {
    vec3 c = vR.z<.0681?vec3(.02998, 1.6162, .05121):vec3(.03051, 1.6195, .06646);
    /* l'œil suit le corps, pas le visage : la petite a celui de Colin */c.x *= sign(vR.x);
    vec3 d = normalize(vR-c), g = vec3(sin(vT.z), 0., cos(vT.z));
    float q = acos(clamp(dot(d, g), -1., 1.)), ir = smoothstep(.375, .350, q), pu = smoothstep(.150, .125, q);
    vec3 w = mix(vec3(.60, .565, .52), vec3(.50, .27, .22), smoothstep(.55, 1.05, abs(d.x))*.55);
    float ra = atan(d.y-g.y, d.x-g.x);
    vec3 ic = vC.rgb*(.75+.5*texture(tNoise, vec2(ra*.6+vK.x, q*.8)).w)*(1.+.9*smoothstep(.16, .25, q)*smoothstep(.33, .26, q));
    ic *= mix(1., .28, smoothstep(.30, .365, q));
    a = mix(w, ic, ir);
    a = mix(a, vec3(.004), pu);
    a *= mix(.30, 1., smoothstep(.0100, .0015, vR.y-c.y-.0012))*mix(.62, 1., smoothstep(-.0095, -.004, vR.y-c.y));
    ro = mix(.22, .06, ir);
    f0 = .03;
  } else if (vM==21) {
    a *= smoothstep(.035, .072, vR.z);
  } else if (vM==22) {
    a *= smoothstep(.015, .080, vR.z);
  } else if (vM==1||vM==2||vM==6||vM==7||vM==11||vM==8||vM==23) {
    vec4 n1 = texture(tNoise, uv*vec2(1.7, 1.1)+vK.x*3.), n2 = texture(tNoise, uv*vec2(9., 7.)+vK.x);
    float tw = sin((uv.x*1.6+uv.y)*900.)*sin((uv.x*1.6-uv.y)*900.);
    a *= .86+.20*n1.x+.12*(n2.w-.5);
    a *= 1.+.10*tw*dl*dl;
    N = bump(Ng, vP, uv, vec2(n2.x-.5, n2.y-.5)+vec2(n1.x-.5, 0.)*.8, .13*dl);
    tr = .08;
    // de tout près (les manches du joueur, qui lui parle) : une laine filée à la main, ses fils inégaux et ses plis
    if (dist<3.2) {
      float k = smoothstep(3.2, 1.1, dist), ax = abs(vR.x), y = vR.y, xc = y>1.12?.265-(y-1.12)*.26:.265+(1.12-y)*.42, bo = ax-xc+.058;
      bool bras = bo>0.&&y<1.40;
      // le bras a son propre tour, d'une photo exactement : la laine s'enroule sans couture. Ailleurs, le tour du corps
      float t1 = bras?atan(vR.z+.010, (ax-xc)*.92)*.15915494:uv.x*3.1, t2 = fract(t1), gx = dFdx(t1), gy = dFdy(t1);
      if (abs(dFdx(t2))+abs(dFdy(t2))<abs(gx)+abs(gy)) {
        gx = dFdx(t2);
        gy = dFdy(t2);
      }
      float v = (y*.92-(bras?ax*.4:0.))*3.1;
      vec2 q = vec2(t1, v), qx = vec2(gx, dFdx(v)), qy = vec2(gy, dFdy(v)), dc = vec2(vK.x*5., vK.x*3.);
      k *= smoothstep(0., .018, abs(bo))*(bras?1.:.7)*smoothstep(0., .018, abs(y-1.40)+step(bo, 0.));
      if (abs(qx.x)+abs(qy.x)+abs(qx.y)+abs(qy.y)<.5) {
        Ph f1 = photoG(MANCHE, q+dc, qx, qy), f2 = photoG(MANCHE, q.yx+dc.yx+.37, qx.yx, qy.yx);
        vec2 e1 = vec2(1., 1.25), e2 = vec2(2., 3.1);
        vec4 p1 = textureGrad(tNoise, q*e1+vK.x*7., qx*e1, qy*e1), p2 = textureGrad(tNoise, q*e2+vK.x, qx*e2, qy*e2);
        a *= mix(1., (.30+.70*sqrt(lum(f1.t)*lum(f2.t)))*(.80+.40*p1.y), k);
        N = bumpG(N, vP, qx, qy, (f1.n+f2.n.yx)*1.35+(p1.xz-.5)*2.1+(p2.xz-.5)*1.1, .62*k);
      }
      ro = .96;
    }
    a *= 1.+.55*pow(1.-clamp(dot(N, V), 0., 1.), 3.);
    if (vM==1||vM==2||vM==8) {
      float hem = smoothstep(.62, .30, vR.y);
      if (vM==1&&vK.w>.5)hem = smoothstep(.30, .04, vR.y);
      a = mix(a, mix(a*.55, vec3(.20, .15, .095), .45), hem*(.35+.5*n1.y)*(vM==2?.8:.6));
      float du = smoothstep(.40, 1.05, n1.z+n2.z*.25);
      a = mix(a, a*.6+vec3(.10, .09, .07), du*.35);
      if (vM==1&&vR.z>.03&&vR.y>1.33) {
        float ax = abs(vR.x), y = vR.y;
        float fe = smoothstep(.0022, .0010, ax)*smoothstep(1.375, 1.385, y), bo = smoothstep(.0155, .0135, ax)*smoothstep(1.352, 1.358, y)*step(y, 1.50);
        a = mix(a, a*1.28+vec3(.02), bo*.7);
        a *= 1.-.8*fe*dl;
        a *= 1.-.35*smoothstep(.0016, .0006, abs(ax-.0130))*step(1.355, y)*dl;
      }
    }
    if (vM==11) {
      vec2 g = vec2(uv.x*6.5, uv.y*6.5);
      vec2 c = fract(g+vec2(.5*mod(floor(g.y), 2.), 0.))-.5;
      float d = abs(length(c)-.30);
      float mo = smoothstep(.05, .02, d)+smoothstep(.13, .09, length(c))+smoothstep(.03, .01, abs(abs(c.x)-abs(c.y)))*step(length(c), .26)*.7;
      float bd = smoothstep(.012, .0, abs(abs(vR.x)-(.055+.11*clamp((1.44-vR.y)/1.32, 0., 1.)))-.030)*step(0., vR.z);
      bd = max(bd, smoothstep(.17, .15, vR.y));
      float k = clamp(max(mo*.55, bd), 0., 1.);
      a = mix(a, vec3(.80, .55, .20)*(.8+.4*n2.w), k);
      ro = mix(.72, .38, k);
      me = k*.7;
      f0 = mix(.05, .5, k);
    }
    if (vM==8) {
      ro = .72;
    }
  } else if (vM==5) {
    float s = texture(tNoise, vec2(vR.x*16.+vR.z*9., vR.y*2.3)).w;
    a *= .62+.8*s;
    N = normalize(Ng+vec3(s-.5, 0., texture(tNoise, vR.zy*vec2(15., 3.)).x-.5)*.5*dl);
  } else if (vM==9) {
    float s = texture(tNoise, vec2(length(vR.xz)*14., atan(vR.x, vR.z)*.9)).w;
    a *= .62+.65*s;
    N = normalize(Ng+(vec3(s)-.5)*.3);
  } else if (vM==10) {
    float mi = step(1.66, vR.y)*step(abs(vR.x), .14);
    float p = max(smoothstep(.016, .010, abs(vR.x)), smoothstep(.034, .026, vR.y-1.69));
    p = max(p, smoothstep(.012, .006, abs(length(vec2(abs(vR.x)-.045, vR.y-1.765))-.014)));
    p = mix(1., p, mi);
    a = mix(vec3(.62, .58, .49), vec3(1., .66, .24), p);
    me = p;
    f0 = mix(.04, .9, p);
    ro = mix(.8, .36, p);
  } else if (vM==12) {
    vec2 q = vec2(vR.y*2.1, (vR.x+vR.z)*2.6)+vK.x*3.;
    Ph w = photo(MANCHE, q);
    a *= mix(vec3(1.), w.t, .9)*(.86+.28*vK.x);
    N = bump(Ng, vP, q, w.n, .9*dl);
    ro = .74;
  } else if (vM==13) {
    vec2 q = vec2(vR.x+vR.z*.6, vR.y+vR.z*.4)*2.6+vK.x*3.;
    Ph w = photo(FER, q);
    float l = lum(w.t), r = smoothstep(.50, .78, texture(tNoise, vR.zy*3.+vK.x).x+(1.-l)*.3);
    a = mix(vec3(.155, .148, .140), vec3(.235, .115, .052), r*.8)*mix(.5, 1., l);
    N = bump(Ng, vP, q, w.n*1.5, dl);
    f0 = .10;
    me = .35*(1.-r);
    ro = .56+.16*r;
  } else if (vM==14) {
    a *= .75+.45*texture(tNoise, vR.xy*4.+vR.z*3.).w;
  } else if (vM==15) {
    float w = sin(vR.y*230.+floor(atan(vR.x+.17, vR.z+.10)*9.)*3.14159);
    a *= .78+.3*w*dl;
  } else if (vM==16) {
    em = vec3(16., 7.2, 1.9)*(.85+.25*sin(uTime*17.+vK.x*60.)+.15*sin(uTime*31.+vK.x*90.));
  } else if (vM==17) {
    vec4 n1 = texture(tNoise, vec2(vR.z*.55+vK.x*7., vR.y*.55+vR.x*.15+vK.y*5.)), n2 = texture(tNoise, vec2(vR.z*3., vR.y*7.));
    a *= .72+.36*n2.w+.2*n1.x;
    if (vK.z>.5)a = mix(a, vec3(.68, .62, .52), smoothstep(.53, .58, n1.x+.10*smoothstep(1., .7, vR.y)));
    a = mix(a, a*.42, smoothstep(.45, .12, vR.y)*.7);
    if (vR.z>.9&&vK.w<.5) {
      a = mix(a, vec3(.10, .07, .06), smoothstep(1.40, 1.48, vR.z));
      float e = length(vec2(abs(vR.x)-.115, vR.y-1.24));
      if (vR.z<1.3)a = mix(a, vec3(.02), smoothstep(.030, .018, length(vec3(abs(vR.x)-.118, vR.y-1.235, vR.z-1.19))));
    }
    ro = .58;
  } else if (vM==18)a = mix(a, vec3(.10, .08, .06), smoothstep(1.50, 1.62, vR.y));
  a *= mix(1., .80, uSeason.y*.8*step(1., float(vM))*step(float(vM), 15.));
  float up = Ng.y;
  vec4 am = ambientAt(vP, N);
  if (uIndoor>.5)am.rgb = max(am.rgb, vec3(.046, .041, .037)*(.45+.55*max(0., dot(N, V))));
  float sn = uSeason.x*smoothstep(.55, .85, up+texture(tNoise, vR.xz*3.).x*.3-.1)*smoothstep(.6, .9, am.a)*step(1., float(vM))*.5;
  a = mix(a, vec3(.86, .89, .94), sn);
  Surf s;
  s.P = vP;
  s.N = N;
  s.Ng = Ng;
  s.V = V;
  s.alb = a;
  s.rough = ro;
  s.f0 = f0;
  s.metal = me;
  s.ao = mix(.35, 1., ao)*mix(.62, 1., smoothstep(0., .5, vR.y));
  if (vM==20)s.ao *= .75;
  s.trans = tr;
  s.emis = em;
  vec4 c = shadeA(s, am);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`;

const dec = (s, A) => {
  const texte = atob(s);
  const u = new Uint8Array(texte.length);
  for (let i = 0; i < texte.length; i++) {
    u[i] = texte.charCodeAt(i);
  }

  return new A(u.buffer);
};

let mat = null;
const material = () =>
  (mat ||= litMaterial({
    name: 'gens',
    side: THREE.DoubleSide,
    vert: VERT,
    frag: FRAG,
    uniforms: { tClip, uClip, tVis, tMoi, tPeau, tNoise: T.noise },
    depthFrag: 'flat in float vF;void main(){if(vF<.5)discard;oCol=vec4(1.);}',
  }));

/** Un lot d'instances pour un niveau de détail donné. */
class Lot {
  constructor(rendu, lod, cap, shadowLod, shadow) {
    this.cap = cap;
    this.n = 0;
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.B = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.C = new THREE.InstancedBufferAttribute(new Uint32Array(cap * 4), 4);
    this.C.gpuType = THREE.IntType;
    this.D = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.E = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    for (const a of [this.A, this.B, this.C, this.D, this.E]) {
      a.setUsage(THREE.DynamicDrawUsage);
    }

    const mk = (l) => {
      const geometrie = new THREE.InstancedBufferGeometry();
      geometrie.setAttribute('position', new THREE.BufferAttribute(l.P, 3));
      geometrie.setAttribute('normal', new THREE.BufferAttribute(l.N, 4, true));
      geometrie.setAttribute('aMat', new THREE.BufferAttribute(l.A, 4));
      geometrie.setAttribute('aBone', new THREE.BufferAttribute(l.Bo, 4));
      geometrie.setAttribute('aWt', new THREE.BufferAttribute(l.We, 4, true));
      geometrie.setAttribute('iA', this.A);
      geometrie.setAttribute('iB', this.B);
      geometrie.setAttribute('iC', this.C);
      geometrie.setAttribute('iD', this.D);
      geometrie.setAttribute('iE', this.E);
      {
        const bufferAttribute = new THREE.BufferAttribute(l.C || (l.C = new Uint16Array(l.nv)), 1);
        bufferAttribute.gpuType = THREE.IntType;
        geometrie.setAttribute('aCol', bufferAttribute);
      }

      geometrie.setIndex(new THREE.BufferAttribute(l.I, 1));
      geometrie.instanceCount = 0;
      geometrie.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
      return geometrie;
    };

    const g = (this.g = mk(lod));
    const m = (this.m = new THREE.Mesh(g, material()));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    m.ws = new THREE.Sphere(new THREE.Vector3(), 1e4);
    m.visible = false;
    if (shadowLod) {
      this.sg = mk(shadowLod);
      m.userData.full = g;
      m.userData.sgeo = this.sg;
    }

    rendu.add(m, { shadow });
  }

  begin() {
    this.n = 0;
  }

  put(p, v0, v1, k, look) {
    if (this.n >= this.cap) {
      return false;
    }

    const i = this.n++ * 4;
    const array = this.A.array;
    const B = this.B.array;
    const C = this.C.array;
    array[i] = p.x;
    array[i + 1] = p.y;
    array[i + 2] = p.z;
    array[i + 3] = p.a;
    B[i] = v0;
    B[i + 1] = v1;
    B[i + 2] = k;
    B[i + 3] = p.s || 1;
    C[i] = p.mask >>> 0;
    C[i + 1] = look[0];
    C[i + 2] = look[1];
    C[i + 3] = ((look[2] & 0xffffff) | (Math.round(255 * clamp(p.fade ?? 1)) << 24)) >>> 0;
    const D = this.D.array;
    const E = this.E.array;
    D[i] = (p.vis || 0) + 16 * (p.peau || 0) + (p.petit ? 128 : 0);
    D[i + 1] = p.bouche || 0;
    D[i + 2] = p.cil || 0;
    D[i + 3] = p.mine || 0;
    E[i] = p.tl || 0;
    E[i + 1] = p.tt || 0;
    E[i + 2] = p.oeil || 0;
    E[i + 3] = p.barbe ?? 1;
    return true;
  }

  end() {
    const n = this.n;
    this.m.visible = n > 0;
    this.g.instanceCount = n;
    if (this.sg) {
      this.sg.instanceCount = n;
    }

    if (n) {
      for (const a of [this.A, this.B, this.C, this.D, this.E]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, n * 4);
        a.needsUpdate = true;
      }
    }
  }
}

/** Charge les corps et prépare les lots. */
export async function loadGens(url = 'assets/gens.json', astc = false) {
  const j = await fichier(url, enJson);
  for (const k of ['court', 'long', 'femme', 'boeuf', 'cheval']) {
    for (const l of j[k]) {
      l.P = dec(l.P, Int16Array);
      l.N = dec(l.N, Int8Array);
      l.A = dec(l.A, Uint8Array);
      const w = dec(l.W, Uint8Array);
      const nombre = l.nv;
      l.Bo = new Uint8Array(nombre * 4);
      l.We = new Uint8Array(nombre * 4);
      for (let i = 0; i < nombre; i++) {
        for (let c = 0; c < 4; c++) {
          l.Bo[i * 4 + c] = w[i * 8 + c];
          l.We[i * 4 + c] = w[i * 8 + 4 + c];
        }
      }

      l.I = dec(l.I, Uint16Array);
      if (l.C) {
        l.C = dec(l.C, Uint16Array);
      }
    }
  }

  const visages = j.visages;
  visages.D = dec(visages.D, Int16Array);
  visages.N = dec(visages.N, Int8Array);
  visages.B = dec(visages.B, Int16Array);
  const d = url.replace(/[^/]*$/, 'peaux');
  j.peaux =
    (astc && (await serrees([d + '.json'], 6).catch(() => null))) || (await peaux(d + '.webp'));
  return j;
}

/** Les six peaux : couleur en haut de l'image, poils en bas ; assemblées en couches. */
async function peaux(url) {
  const im = await fichier(url, (macon) => createImageBitmap(macon));
  const n = 512;
  const element = document.createElement('canvas');
  element.width = n;
  element.height = n;
  const x = element.getContext('2d', { willReadFrequently: true });
  const octets = new Uint8Array(n * n * 4 * 6);
  for (let k = 0; k < 6; k++) {
    x.drawImage(im, k * n, 0, n, n, 0, 0, n, n);
    const data = x.getImageData(0, 0, n, n).data;
    x.drawImage(im, k * n, n, n, n, 0, 0, n, n);
    const b = x.getImageData(0, 0, n, n).data;
    const q = k * n * n * 4;
    for (let i = 0; i < n * n * 4; i += 4) {
      octets[q + i] = data[i];
      octets[q + i + 1] = data[i + 1];
      octets[q + i + 2] = data[i + 2];
      octets[q + i + 3] = b[i];
    }
  }

  im.close();
  element.width = element.height = 1;
  const t = new THREE.DataArrayTexture(octets, n, n, 6);
  t.generateMipmaps = true;
  t.onUpdate = () => {
    t.onUpdate = null;
    t.image.data = null;
  };

  return t;
}

function tableVisages(V) {
  const nombre = V.n;
  const nv = 12;
  const ne = 6;
  const H = 32;
  const entiers = new Uint16Array(nombre * H * 4);
  const toHalfFloat = THREE.DataUtils.toHalfFloat;
  const put = (r, A, at, k) => {
    for (let c = 0; c < nombre; c++) {
      for (let q = 0; q < 3; q++) {
        entiers[(r * nombre + c) * 4 + q] = toHalfFloat(A[(at * nombre + c) * 3 + q] * k);
      }
    }
  };

  for (let i = 0; i < nv + ne; i++) {
    put(i, V.D, i, 5e-6);
  }

  for (let i = 0; i < 2; i++) {
    put(18 + i, V.B, i, 1 / 12000);
  }

  for (let i = 0; i < nv; i++) {
    put(20 + i, V.N, i, 1 / 127);
  }

  const t = new THREE.DataTexture(entiers, nombre, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

export const KINDS = ['court', 'long', 'femme', 'boeuf', 'cheval'];
/** ids de gestes → lignes de la texture. */
export let CLIP = {};
export class Folk {
  constructor(rendu, gens, q = 1) {
    this.rendu = rendu;
    const b = bakeClips();
    const entiers = new Uint16Array(b.data.length);
    for (let i = 0; i < entiers.length; i++) {
      entiers[i] = THREE.DataUtils.toHalfFloat(b.data[i]);
    }

    const t = new THREE.DataTexture(entiers, b.w, b.h, THREE.RGBAFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    tClip.value = this.tClip = t;
    uClip.value.set(1 / b.w, 1 / b.h, b.idx.joueur?.r ?? -9, 0);
    CLIP = this.clip = b.idx;
    this.lots = {};
    this.near = lerp(5, 13, q);
    this.mid = lerp(45, 95, q);
    this.capNear = Math.round(lerp(6, 26, q));
    tVis.value = tableVisages(gens.visages);
    {
      const t = gens.peaux;
      t.colorSpace = THREE.SRGBColorSpace;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.anisotropy = 4;
      t.needsUpdate = true;
      tPeau.value = t;
    }

    for (const k of KINDS) {
      const an = k === 'boeuf' || k === 'cheval';
      const L = gens[k];
      this.lots[k] = [
        new Lot(rendu, L[0], an ? 12 : 48, L[1], [0]),
        new Lot(rendu, L[1], an ? 24 : 160, L[2], [0]),
        new Lot(rendu, L[2], an ? 24 : 420, null, [0]),
      ];
    }

    this.sph = new THREE.Sphere(new THREE.Vector3(), 1.4);
    this.fr = new THREE.Frustum();
    this.mx = new THREE.Matrix4();
    this.count = 0;
  }

  /** Avance l'animation d'un acteur ; geste voulu dans p.clip, fondu enchaîné automatique. */
  /* p.rate : le rythme, une fois pour toutes ; dt est le temps, sans autre facteur. */
  animate(p, dt) {
    const q =
      p.clip === 'prie' && p.kind !== 'court' ? 'prieR' : this.clip[p.clip] ? p.clip : 'repos';
    const c = this.clip[q] || this.clip.repos;
    if (p.c1 !== q) {
      p.c0 = p.c1 || q;
      p.t0 = p.t1 ?? 0;
      p.c1 = q;
      p.t1 = !c.v
        ? (p.ph ?? 0)
        : this.clip[p.c0]?.v
          ? p.t0
          : p.t0 % 1 < 0.5
            ? APLOMB
            : APLOMB + 0.5;
      p.mix = p.c0 === p.c1 ? 1 : 0;
    }

    const rate = p.rate || 1;
    p.t1 =
      p.cale != null
        ? ((p.cale % 1) + 1) % 1 /* une machine lui donne le pas */
        : (p.t1 + (dt * rate) / c.T) % 1;
    if (p.mix < 1) {
      p.mix = Math.min(1, p.mix + dt / 0.38);
      const o = this.clip[p.c0] || this.clip.repos;
      p.t0 = (p.t0 + (dt * rate) / o.T) % 1;
    }
  }

  begin() {
    for (const cle in this.lots) {
      for (const l of this.lots[cle]) {
        l.begin();
      }
    }

    const cam = this.rendu.camera;
    this.mx.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.fr.setFromProjectionMatrix(this.mx);
    this.cp = cam.position;
    const f = this.rendu.focus[0];
    this.fx = f.x;
    this.fz = f.z;
    this.fr2 = (f.half * 1.45) ** 2;
    this.count = 0;
    this.nn = 0;
    this.f = 1 / Math.tan((cam.fov * Math.PI) / 360);
  }

  put(p) {
    if ((p.fade ?? 1) <= 0) {
      return;
    }

    const point = this.cp;
    const dx = p.x - point.x;
    const dy = p.y + 0.9 - point.y;
    const dz = p.z - point.z;
    const d = (Math.sqrt(dx * dx + dy * dy + dz * dz) * 1.9) / this.f;
    const big = p.kind === 'boeuf' || p.kind === 'cheval';
    this.sph.center.set(p.x, p.y + 0.9, p.z);
    this.sph.radius = big ? 2 : 1.5;
    const vis = this.fr.intersectsSphere(this.sph);
    if (!vis) {
      const ex = p.x - this.fx;
      const ez = p.z - this.fz;
      if (ex * ex + ez * ez > this.fr2 || d > 140) {
        return;
      }
    } else if (d > 420) {
      return;
    }

    const a = this.clip[p.c0] || this.clip.repos;
    const b = this.clip[p.c1] || a;
    const L = this.lots[p.kind] || this.lots.court;
    let l = d < this.near && vis && this.nn < this.capNear ? 0 : d < this.mid ? 1 : 2;
    const v0 = a.r + (p.t0 || 0) * FRAMES;
    const v1 = b.r + (p.t1 || 0) * FRAMES;
    const k = p.mix ?? 1;
    if (l === 0) {
      this.nn++;
    }

    while (l < 3 && !L[l].put(p, v0, v1, k, p.look)) {
      l++;
    }

    this.count++;
  }

  end() {
    for (const cle in this.lots) {
      for (const l of this.lots[cle]) {
        l.end();
      }
    }
  }
}

// ── Garde-robe du XIIe siècle ────────────────────────────────────────────────
// Laines non teintes, garance, guède (pastel), gaude, brou de noix.
const WOOL = [0x9c8a70, 0x7d6a52, 0xb0a084, 0x6d5a45, 0x8a7a66, 0xa38c68];
const DYE = [0x74453a, 0x84523e, 0x4a5868, 0x586874, 0x66694a, 0x8a7348, 0x6a463e, 0x545f50];
const RICH = [0x86302c, 0x35507e, 0x3c6650, 0x9c7634, 0x5c3a5a, 0x76303f];
const HOSE = [0x6b5a48, 0x4b4038, 0x77604a, 0x5a4a52, 0x3e4552, 0x8a7a60];
const pack = (c, hi) => ((c & 0xffffff) | (clamp(Math.round(hi * 255), 0, 255) << 24)) >>> 0;
const jit = (c, action, k = 0.12) => {
  const f = 1 + (action() - 0.5) * 2 * k;
  return (
    (clamp(Math.round(((c >> 16) & 255) * f), 0, 255) << 16) |
    (clamp(Math.round(((c >> 8) & 255) * f), 0, 255) << 8) |
    clamp(Math.round((c & 255) * f), 0, 255)
  );
};

/** Tenue complète d'un personnage selon son état. */
export function dress(role, r = Math.random) {
  const rr = Object.assign(() => r(), { pick: (liste) => liste[Math.floor(r() * liste.length)] });
  const bit = (...liste) => liste.reduce((total, x) => total | (1 << x), 1);
  const P = PART;
  let kind = 'court';
  let mask = 1;
  let tun = rr() < 0.62 ? rr.pick(WOOL) : rr.pick(DYE);
  let hat = rr() < 0.5 ? rr.pick(DYE) : rr.pick(WOOL);
  let hose = rr.pick(HOSE);
  let s = 0.95 + r() * 0.11;
  let hair = r();
  const head = () => {
    const k = r();
    return k < 0.34
      ? bit(P.COIF)
      : k < 0.55
        ? bit(P.HOOD)
        : k < 0.74
          ? bit(P.HAIR, P.CAP)
          : k < 0.86
            ? bit(P.HAIR)
            : bit(P.HAIR, P.STRAWHAT);
  };

  const beard = r() < 0.42 ? 1 << P.BEARD : 0;
  let petit = role === 'enfant';
  let nu = false;
  if (petit && r() < 0.5) {
    mask = bit(P.HAIR);
    hair *= 0.75;
    s = 0.66 + r() * 0.12;
  } else if (role === 'femme' || petit) {
    kind = 'femme';
    nu = petit || (hair < 0.8 && r() < 0.34);
    mask = nu
      ? bit(P.HAIR, P.TRESSE)
      : bit(P.VEIL) | (hair >= 0.8 || r() < 0.4 ? 1 << P.GUIMPE : 0);
    if (petit) {
      hair *= 0.75;
    }

    s = petit ? 0.66 + r() * 0.12 : 0.9 + r() * 0.08;
    tun = r() < 0.4 ? rr.pick(WOOL) : rr.pick(DYE);
  } else if (role === 'moine') {
    kind = 'long';
    tun = 0x2b2724;
    hat = 0x2b2724;
    mask = r() < 0.45 ? bit(P.HOOD) : bit(P.TONSURE);
    s = 0.96 + r() * 0.08;
  } else if (role === 'clerc') {
    kind = 'long';
    tun = 0xd8d2c2;
    hat = 0x33302e;
    mask = bit(P.TONSURE) | (r() < 0.5 ? 1 << P.CAPE : 0);
    hose = 0x222222;
  } else if (role === 'eveque') {
    kind = 'long';
    tun = 0xe4decd;
    hat = 0x7c1f2e;
    mask = bit(P.MITRE, P.CAPE, P.CROZIER, P.BEARD, P.TONSURE);
    hair = 0.9;
    s = 1.0;
  } else if (role === 'abbe') {
    kind = 'long';
    tun = 0x26221f;
    hat = 0x3a2a4e;
    mask = bit(P.TONSURE, P.CAPE, P.CROZIER);
    hair = 0.85;
  } else if (role === 'bourgeois' || role === 'maitre' || role === 'noble') {
    kind = 'long';
    tun = role === 'maitre' ? rr.pick([0x31486e, 0x6a2d28, 0x39543d]) : rr.pick(RICH);
    hat = role === 'noble' ? rr.pick(RICH) : 0x4a3426;
    mask = role === 'noble' ? bit(P.HAIR, P.CAPE) | beard : bit(P.HOOD) | beard;
    if (role === 'maitre') {
      mask = bit(P.HOOD, P.BEARD, P.ROD);
    }
  } else {
    mask = head() | beard;
    if (/tailleur|macon|forgeron|charpentier|verrier|sculpteur/.test(role) && r() < 0.75) {
      mask |= 1 << P.APRON;
    }

    if (role === 'forgeron') {
      tun = 0x5a4a3c;
      mask &= ~((1 << P.HOOD) | (1 << P.STRAWHAT));
      if (!(mask & ((1 << P.COIF) | (1 << P.CAP)))) {
        mask |= (1 << P.CAP) | (1 << P.HAIR);
      }
    }
  }

  if (kind === 'long') {
    mask |= 1 << 27;
  }

  if (kind === 'femme') {
    mask |= 1 << 27;
  }

  if (mask & ((1 << P.COIF) | (1 << P.HOOD) | (1 << P.VEIL))) {
    mask &= ~(1 << P.HAIR);
  }

  const fem = kind === 'femme';
  const gris = hair >= 0.8;
  const vis = petit
    ? fem
      ? 8
      : 6
    : fem
      ? gris
        ? 10
        : r() < 0.4
          ? 8
          : r() < 0.55
            ? 9
            : 11
      : gris
        ? rr.pick([4, 5, 3, 4])
        : rr.pick([0, 1, 2, 3, 7, 0, 1]);
  const peau = fem
    ? vis === 10
      ? 5
      : vis === 8
        ? 3
        : 4
    : gris
      ? 2
      : vis === 0 || vis === 7 || vis === 6
        ? 0
        : 1;
  return {
    kind,
    vis,
    peau,
    petit,
    barbe: 0.4 + r() * 0.7 + (gris ? 0.35 : 0),
    mask: mask >>> 0,
    s,
    look: [pack(jit(tun, rr), r() ** 2), pack(jit(hat, rr), hair), jit(hose, rr) & 0xffffff],
  };
}

const OXC = [0x8a5a34, 0xa06a3c, 0x6b4227, 0xb08a5c, 0x4a3022, 0x9a7a58];
const HOC = [0x6b4226, 0x3c2618, 0x8a6a4c, 0x9a938a, 0x5a3a22];
export function beastLook(kind, r = Math.random, yoke = true) {
  const c = (kind === 'boeuf' ? OXC : HOC)[Math.floor(r() * (kind === 'boeuf' ? OXC : HOC).length)];
  return {
    kind,
    mask: (1 | (yoke ? 2 : 0) | (kind === 'cheval' ? 1 << 27 : 0)) >>> 0,
    s: 0.96 + r() * 0.1,
    look: [pack(jit(c, r), r()), pack(0x3a2a1c, kind === 'cheval' ? r() * 0.4 : r()), 0x333333],
  };
}

/** Change l'outil en main. */
export const hold = (p, ...tools) => {
  let m = (p.mask & ~TOOLS & 0x3fffffff) >>> 0;
  for (const tool of tools) {
    if (tool) {
      m =
        (m |
          (1 << tool) |
          (TIENT.has(tool) ? POING.D : 0) |
          (DEUX.has(tool) || tool === 22 ? POING.G : 0)) >>>
        0;
    }
  }

  p.mask = m;
};
