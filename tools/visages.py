# Têtes et mains tirées du maillage libre de MakeHuman (CC0) : variantes de visage, expressions, champs de distance, peaux.
# Usage : python3 tools/visages.py <dossier contenant base.obj, mh.whl, default.mhskel, default_weights.mhw, peau/>
import sys, io, json, zipfile, numpy as np
from scipy.spatial import cKDTree
D = sys.argv[1]; OUT = '.cache/mh/'
V=[];F=[];FT=[];G=[];VT=[];g=''
for l in open(D+'/base.obj'):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('vt '): VT.append([float(x) for x in l.split()[1:3]])
    elif l.startswith('g '): g=l[2:].strip()
    elif l.startswith('f '):
        q=[x.split('/') for x in l.split()[1:]]; F.append([int(x[0])-1 for x in q]); FT.append([int(x[1])-1 for x in q]); G.append(g)
V=np.array(V); VT=np.array(VT); G=np.array(G); print('sommets',V.shape,'groupes utiles',sorted(set(x for x in G if not x.startswith('joint')))[:40])
npz=np.load(io.BytesIO(zipfile.ZipFile(D+'/mh.whl').read('makehuman/data/targets.npz')),allow_pickle=False); names=set(x[8:].rsplit('.',1)[0] for x in npz.files if x.endswith('.index'))
def tg(n):
    if n not in names: raise SystemExit('cible absente : '+n)
    d=np.zeros_like(V); d[npz['targets/'+n+'.index']]=npz['targets/'+n+'.vector'].astype(float)*(1e-3 if npz['targets/'+n+'.vector'].dtype.kind=='i' else 1); return d
if len(sys.argv)>2 and sys.argv[2]=='noms': print('\n'.join(sorted(n for n in names if sys.argv[3] in n))); sys.exit()
J=json.load(open(D+'/default.mhskel')); joint=lambda P,n: P[J['joints'][n]].mean(0)
def corps(**k):
    P=V.copy()
    for n,w in k['t'].items():
        for s in ([n] if not n.startswith('*') else ['l-'+n[1:],'r-'+n[1:]]): P=P+w*tg(('/'.join([s.split('/')[0],s.split('/')[1]])) if '/' in s else s)
    return P
def lr(cat,n): return {cat+'/l-'+n:1,cat+'/r-'+n:1}
def macro(sex,age,muscle='averagemuscle',weight='averageweight'):
    # age : 0 jeune, 1 vieux
    t={}
    for a,w in (('young',1-age),('old',age)):
        if w>0: t['macrodetails/caucasian-%s-%s'%(sex,a)]=w; t['macrodetails/universal-%s-%s-%s-%s'%(sex,a,muscle,weight)]=w
    return t
def mix(*L):
    o={}
    for d,w in L:
        for k,v in d.items(): o[k]=o.get(k,0)+v*w
    return o
S=lambda cat,n,w:(lr(cat,n),w)
VARS=[
 ('h_jeune','male',0,mix((macro('male',.05),1),({'nose/nose-hump-incr':.25,'head/head-oval':.4,'chin/chin-width-incr':.2},1))),
 ('h_fort','male',0,mix((macro('male',.22,'maxmuscle'),1),({'head/head-square':.55,'chin/chin-width-incr':.5,'chin/chin-bones-incr':.5,'nose/nose-scale-horiz-incr':.5,'nose/nose-hump-incr':.3,'forehead/forehead-nubian-incr':.3},1),S('cheek','cheek-bones-incr',.3))),
 ('h_large','male',0,mix((macro('male',.45,'averagemuscle','maxweight'),.55),(macro('male',.45),.45),({'head/head-round':.6,'nose/nose-volume-incr':.6,'nose/nose-point-width-incr':.6,'nose/nose-flaring-incr':.4,'neck/neck-double-incr':.35},1),S('cheek','cheek-volume-incr',.4))),
 ('h_sec','male',0,mix((macro('male',.50,'averagemuscle','minweight'),.6),(macro('male',.50),.4),({'head/head-rectangular':.6,'nose/nose-hump-incr':.9,'nose/nose-point-down':.5,'nose/nose-scale-depth-incr':.5,'nose/nose-scale-vert-incr':.3,'chin/chin-prominent-incr':.4,'mouth/mouth-lowerlip-volume-decr':.4},1),S('cheek','cheek-inner-decr',.4))),
 ('h_vieux','male',0,mix((macro('male',.92),1),({'head/head-oval':.3,'nose/nose-volume-incr':.5,'nose/nose-hump-incr':.4,'head/head-age-incr':.5,'mouth/mouth-upperlip-height-decr':.3},1),S('eyes','eye-bag-incr',.5),S('ears','ear-scale-incr',.35))),
 ('h_vieux_rond','male',0,mix((macro('male',.8,'averagemuscle','maxweight'),.6),(macro('male',.8),.4),({'head/head-round':.5,'nose/nose-point-up':.3,'nose/nose-volume-incr':.8,'neck/neck-double-incr':.6,'head/head-age-incr':.3},1),S('cheek','cheek-volume-incr',.5),S('eyes','eye-bag-incr',.4))),
 ('h_gamin','male',0,mix(({'macrodetails/caucasian-male-young':.45,'macrodetails/caucasian-male-child':.55,'macrodetails/universal-male-young-averagemuscle-averageweight':.45,'macrodetails/universal-male-child-averagemuscle-averageweight':.55},1),({'nose/nose-point-up':.3},1))),
 ('h_fin','male',0,mix((macro('male',.12,'minmuscle'),1),({'head/head-triangular':.35,'nose/nose-scale-horiz-decr':.4,'nose/nose-scale-vert-incr':.35,'chin/chin-width-decr':.4,'mouth/mouth-scale-horiz-incr':.3},1),S('ears','ear-wing-incr',.5))),
 ('f_jeune','female',1,mix((macro('female',.06),1),({'head/head-oval':.4,'nose/nose-point-up':.15},1))),
 ('f_mure','female',1,mix((macro('female',.40),1),({'head/head-square':.25,'nose/nose-hump-incr':.35,'nose/nose-scale-vert-incr':.2,'chin/chin-prominent-incr':.2},1),S('cheek','cheek-bones-incr',.3))),
 ('f_vieille','female',1,mix((macro('female',.95),1),({'head/head-age-incr':.4,'nose/nose-point-down':.4,'nose/nose-volume-incr':.35,'chin/chin-prominent-incr':.3},1),S('eyes','eye-bag-incr',.4))),
 ('f_ronde','female',1,mix((macro('female',.25,'averagemuscle','maxweight'),.6),(macro('female',.25),.4),({'head/head-round':.6,'nose/nose-point-up':.2},1),S('cheek','cheek-volume-incr',.5))),
]
BASE={'male':mix((macro('male',.3),1)),'female':mix((macro('female',.3),1))}
u='expression/units/caucasian/'
EXPR={'machoire':{u+'mouth-open':.55},'paupieres':{u+'eye-left-closure':1,u+'eye-right-closure':1},'sourire':{u+'mouth-corner-puller':.9,'expression/units/caucasian/mouth-elevation':.0},'sourcils':{u+'eyebrows-left-up':.9,u+'eyebrows-right-up':.9},'fronce':{u+'eyebrows-left-down':.9,u+'eyebrows-right-down':.9},'rond':{u+'mouth-pursing':.7}}
# ── repère du jeu ──
body=(G=='body'); vb=np.zeros(len(V),bool)
for i in np.where(body)[0]: vb[F[i]]=True
eyeL=np.unique([v for i in range(len(F)) if G[i]=='helper-l-eye' for v in F[i]]); eyeR=np.unique([v for i in range(len(F)) if G[i]=='helper-r-eye' for v in F[i]])
def cadre(P,K,O): return (P-joint(P,'head____head'))*K+O
Pm=corps(t=BASE['male']); top=Pm[vb][:,1].max(); chin=Pm[J['joints']['jaw____tail']].mean(0)[1]; print('haut',top,'menton',chin,'yeux',Pm[eyeL].mean(0),'nuque',joint(Pm,'head____head'))
K=.238/(top-chin); O=np.array([0,1.6195-(Pm[eyeL].mean(0)[1]-joint(Pm,'head____head')[1])*K, .0665-(Pm[eyeL].mean(0)[2]-joint(Pm,'head____head')[2])*K]); print('échelle',K,'origine',O)
P0={s:cadre(corps(t=BASE[s]),K,O) for s in BASE}; PV={n:cadre(corps(t=t),K,O) for n,s,_,t in VARS}
for n in PV: print(n, 'haut %.3f menton %.3f larg %.3f œil %.4f %.4f %.4f nez %.3f'%(PV[n][vb][:,1].max(),PV[n][J['joints']['jaw____tail']].mean(0)[1],np.ptp(PV[n][vb&(P0['male'][:,1]>1.60)][:,0]),*PV[n][eyeL].mean(0),PV[n][vb&(P0['male'][:,1]>1.56)][:,2].max()))
np.savez(OUT+'corps.npz',V=V,VT=VT,vb=vb,eyeL=eyeL,eyeR=eyeR,K=K,O=O,P0m=P0['male'],P0f=P0['female'],PV=np.stack([PV[n] for n,_,_,_ in VARS]),EX=np.stack([sum(w*tg(k) for k,w in t.items())*K for t in EXPR.values()]))
json.dump({'vars':[(n,s) for n,s,_,_ in VARS],'expr':list(EXPR)},open(OUT+'noms.json','w'))
import pickle; pickle.dump((F,FT,list(G)),open(OUT+'faces.pkl','wb'))
