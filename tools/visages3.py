# Fin : maillage de tête à colonnes, yeux, dents, mains pliées, champs de distance. python3 tools/visages3.py <dossier>
import sys, json, pickle, numpy as np
from scipy.spatial import cKDTree
SDF='sdf' in sys.argv; sys.argv=[sys.argv[0],sys.argv[1]]; sys.path.insert(0,'tools'); D=sys.argv[1]
from visages2 import Z,F,FT,G,names,normales,uvn,ZC,OUT,tris,fb
V=Z['V']; K=float(Z['K']); P0={'h':Z['P0m'],'f':Z['P0f']}; PV=Z['PV'].copy(); EX=Z['EX'];
def cou(P,r0):
    # le bas du cou se resserre pour rester sous le col
    y=P[:,1]; m=(y<1.505); k=np.clip((1.505-y)/.06,0,1); k=k*k*(3-2*k); r=np.hypot(P[:,0],P[:,2]+.030); lim=(.085*(1-k)+r0*k); f=np.where(m&(r>lim),lim/np.maximum(r,1e-6),1); o=P.copy(); o[:,0]*=f; o[:,2]=(P[:,2]+.030)*f-.030; return o
P0={'h':cou(P0['h'],.058),'f':cou(P0['f'],.050)}
for i,(n_,s_) in enumerate(names['vars']): PV[i]=cou(PV[i],.058 if s_=='male' else .050)
sk=json.load(open(D+'/default.mhskel')); W=json.load(open(D+'/default_weights.mhw'))['weights']
q=np.load(OUT+'depli.npz'); res={}
def sphere(P): A=np.c_[2*P,np.ones(len(P))]; s=np.linalg.lstsq(A,(P**2).sum(1),rcond=None)[0]; return s[:3],np.sqrt(s[3]+(s[:3]**2).sum())
res['yeux']={}
for k,P in P0.items():
    c,r=sphere(P[Z['eyeL']]); res['yeux'][k]=[*map(float,c),float(r)]
print('yeux',res['yeux'])
cv=[]
for i,(n,s) in enumerate(names['vars']): cl,_=sphere(PV[i][Z['eyeL']]); cr,_=sphere(PV[i][Z['eyeR']]); cv.append([list(map(float,cl)),list(map(float,cr))])
res['yeuxv']=cv
# tête : faces du corps au-dessus de la coupe, sans le fond des orbites, plus dents et langue
P=P0['h']; T,_=tris(P,1.405); ce=np.array(res['yeux']['h'][:3]); re=res['yeux']['h'][3]
def orb(t): c=P[t].mean(1); d=np.minimum(np.linalg.norm(c-ce,axis=1),np.linalg.norm(c-ce*[-1,1,1],axis=1)); return d<re*.985
T=T[~orb(T)]; n=q['mh'].shape[0]; R=np.hypot(q['ph'][...,0],q['ph'][...,2]-ZC); u=uvn(P); ix=np.clip((u*n).astype(int),0,n-1); rv=np.hypot(P[:,0],P[:,2]-ZC); prof=R[ix[:,1],ix[:,0]]-rv
bouche=(prof>.0045)&(np.abs(P[:,0])<.034)&(P[:,1]>1.515)&(P[:,1]<1.60)&(P[:,2]>.0)&(P[:,2]<.092); 
nar=(P[:,1]>1.572)&(P[:,2]>.075)
mat=np.zeros(len(P),int); mat[bouche&~nar]=1; mat[bouche&nar]=2
def grp(g):
    o=[]
    for i in range(len(F)):
        if G[i]==g: f=F[i]; o.append([f[0],f[1],f[2]]); 
        if G[i]==g and len(F[i])>3: o.append([F[i][0],F[i][2],F[i][3]])
    return np.array(o)
dh,db,la=grp('helper-upper-teeth'),grp('helper-lower-teeth'),grp('helper-tongue'); print('dents',len(dh),len(db),'langue',len(la),'tête',len(T),'bouche',int((mat==1).sum()),'narines',int((mat==2).sum()))
for g,m in ((dh,3),(db,3),(la,4)): mat[np.unique(g)]=m
A=np.concatenate([T,dh,db,la]); use=np.unique(A); mp=-np.ones(len(P),int); mp[use]=np.arange(len(use)); 
res['tete']={'P':{k:P0[k][use].round(6).ravel().tolist() for k in P0},'N':{k:normales(P0[k],A)[use].round(4).ravel().tolist() for k in P0},'mat':mat[use].tolist(),'T':mp[A].ravel().tolist(),'part':[len(T),len(dh),len(db),len(la)]}
res['tete']['V']=[(PV[i]-P0['h' if s=='male' else 'f'])[use].round(6).ravel().tolist() for i,(n_,s) in enumerate(names['vars'])]; res['tete']['VN']=[normales(PV[i],A)[use].round(4).ravel().tolist() for i in range(len(PV))]; res['tete']['E']=[e[use].round(6).ravel().tolist() for e in EX]
# champs de distance signés (seulement avec l'argument sdf)
lo=np.array([-.13,1.36,-.165]); h=.0025; dim=(105,174,126)
if SDF:
    gx=np.stack(np.meshgrid(*[lo[i]+h*np.arange(dim[i]) for i in range(3)],indexing='ij'),-1).reshape(-1,3)
    for k,sx in (('h','h'),('f','f')):
        m=q['m'+k]; p=q['p'+k][m]; nr=q['n'+k][m]; j=np.random.default_rng(1).permutation(len(p))[:90000]; p,nr=p[j],nr[j]
        t=cKDTree(p); d,i=t.query(gx,k=4,workers=4); w=1/np.maximum(d,1e-5)**2; w/=w.sum(1,keepdims=True); s=((gx[:,None]-p[i])*nr[i]).sum(-1); s=(s*w).sum(1); sd=np.where(s>0,1,-1)*np.maximum(np.abs(s)*(np.abs(s)<.006)+d[:,0]*(np.abs(s)>=.006),0)
        for sg in (1,-1): c=np.array(res['yeux'][k][:3])*[sg,1,1]; sd=np.minimum(sd,np.linalg.norm(gx-c,axis=1)-res['yeux'][k][3])
        sd.astype(np.float32).tofile(OUT+'sdf_%s.f32'%k); print('sdf',k,sd.min(),sd.max())
res['sdf']={'lo':lo.tolist(),'h':h,'dim':dim}
# mains
Pm=V.copy()*0+Z['P0m']; jt=lambda n:Pm[sk['joints'][n]].mean(0); B={b:(jt(v['head']),jt(v['tail'])) for b,v in sk['bones'].items()}
norm=lambda a:a/np.linalg.norm(a); wr=B['wrist.L'][0]; Y=norm(B['finger3-1.L'][0]-wr); Zi=B['finger2-1.L'][0]-B['finger5-1.L'][0]; Zi=norm(Zi-Y*Zi.dot(Y)); X=np.cross(Y,Zi)
def rot(a,t): a=norm(a); c,s=np.cos(t),np.sin(t); x,y,z=a; return np.array([[c+x*x*(1-c),x*y*(1-c)-z*s,x*z*(1-c)+y*s],[y*x*(1-c)+z*s,c+y*y*(1-c),y*z*(1-c)-x*s],[z*x*(1-c)-y*s,z*y*(1-c)+x*s,c+z*z*(1-c)]])
wv={}; 
for b,l in W.items():
    for v,w in l: wv.setdefault(int(v),[]).append((b,float(w)))
hb=lambda b:b.endswith('.L') and (b.startswith(('finger','metacarpal','wrist')))
J={'wr':np.array([.363,.874,.012]),'hd':np.array([.396,.788,.024])}; y2=norm(J['hd']-J['wr']); z2=np.array([0,0,1.]); z2=norm(z2-y2*z2.dot(y2)); x2=np.cross(y2,z2); RM=np.outer(x2,X)+np.outer(y2,Y)+np.outer(z2,Zi)
def pose(plis,pouce):
    M={}
    def mat4(R,p): m=np.eye(4); m[:3,:3]=R; m[:3,3]=p-R@p; return m
    for f in range(1,6):
        acc=np.eye(4)
        for s in (1,2,3):
            b='finger%d-%d.L'%(f,s); hd=B[b][0]
            if f==1: ax={1:pouce[3],2:pouce[4],3:pouce[4]}[s]; a=np.deg2rad(pouce[s-1]); ax=X*ax[0]+Y*ax[1]+Zi*ax[2]
            else: ax=-Zi; dirf=norm(B[b][1]-B[b][0]); ax=norm(np.cross(dirf,X)) if True else ax; a=np.deg2rad(plis[f-2][s-1])
            acc=acc@mat4(rot(ax,a),hd); M[b]=acc.copy()
    vs=[v for v,l in wv.items() if sum(w for b,w in l if hb(b))>.5 or (sum(w for b,w in l if b=='lowerarm02.L')>.3 and np.dot(Pm[v]-wr,Y)>-.045)]; vs=set(vs); T=[]
    for i in fb:
        f=F[i]
        if all(v in vs for v in f): T+= [[f[0],f[1],f[2]]]+([[f[0],f[2],f[3]]] if len(f)>3 else [])
    T=np.array(T); us=np.unique(T); Q=[]
    for v in us:
        p=np.append(Pm[v],1); o=np.zeros(3); tw=0
        for b,w in wv[v]: o+=w*((M[b]@p)[:3] if b in M else p[:3]); tw+=w
        Q.append(o/tw)
    Q=np.array(Q); Q=(Q-wr)@RM.T*1.0+J['wr']; mp=-np.ones(len(V),int); mp[us]=np.arange(len(us)); t=mp[T]
    on=np.zeros(len(us),int); 
    return {'P':Q.round(6).ravel().tolist(),'N':normales(Q,t).round(4).ravel().tolist(),'T':t.ravel().tolist()},Q
res['mainG'],Q1=pose([(24,34,22),(30,40,26),(36,44,28),(40,46,30)],(14,10,16,(-.2,-1.,.15),(-.75,.1,-.65)))
res['mainD'],Q2=pose([(48,66,40),(52,70,42),(56,72,44),(60,72,46)],(34,22,34,(-.15,-1.,.1),(-.75,.1,-.65)))
# poings : doigts refermés sur un manche, pouce par-dessus
res['poingG'],Q3=pose([(46,64,38),(50,68,40),(54,70,42),(58,70,44)],(79.2,51.6,57.3,(.767,.587,.26),(-.75,.1,-.65)))
res['poingD']=res['poingG']
print('main',len(Q1),len(res['mainG']['T'])//3,'étendue',Q1.min(0),Q1.max(0),Q2.min(0),Q2.max(0),'paume',X,'jointure majeur',(B['finger3-1.L'][0]-wr)@RM.T+J['wr'])
res['vars']=names['vars']; res['expr']=names['expr']; json.dump(res,open(OUT+'visages.json','w')); 
