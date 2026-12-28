# Une main droite à l'index tendu, pour écrire dans la cendre : la main ouverte des habitants, repliée autrement.
# python3 tools/doigt.py <dossier MakeHuman> → js/recit/doigt.js
import sys, json, pickle, base64, numpy as np
from scipy.spatial import cKDTree
D=sys.argv[1]; OUT='.cache/mh/'; Z=np.load(OUT+'corps.npz'); F,FT,G=pickle.load(open(OUT+'faces.pkl','rb')); G=np.array(G); V=Z['V']
sk=json.load(open(D+'/default.mhskel')); W=json.load(open(D+'/default_weights.mhw'))['weights']; fb=[i for i in range(len(F)) if G[i]=='body']
def normales(P,T):
    n=np.zeros_like(P); a=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); [np.add.at(n,T[:,k],a) for k in range(3)]; return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
Pm=Z['P0m']; jt=lambda n:Pm[sk['joints'][n]].mean(0); B={b:(jt(v['head']),jt(v['tail'])) for b,v in sk['bones'].items()}
norm=lambda a:a/np.linalg.norm(a); wr=B['wrist.L'][0]; Y=norm(B['finger3-1.L'][0]-wr); Zi=B['finger2-1.L'][0]-B['finger5-1.L'][0]; Zi=norm(Zi-Y*Zi.dot(Y)); X=np.cross(Y,Zi)
def rot(a,t): a=norm(a); c,s=np.cos(t),np.sin(t); x,y,z=a; return np.array([[c+x*x*(1-c),x*y*(1-c)-z*s,x*z*(1-c)+y*s],[y*x*(1-c)+z*s,c+y*y*(1-c),y*z*(1-c)-x*s],[z*x*(1-c)-y*s,z*y*(1-c)+x*s,c+z*z*(1-c)]])
wv={}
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
            else: ax=norm(np.cross(norm(B[b][1]-B[b][0]),X)); a=np.deg2rad(plis[f-2][s-1])
            acc=acc@mat4(rot(ax,a),hd); M[b]=acc.copy()
    vs=set(v for v,l in wv.items() if sum(w for b,w in l if hb(b))>.5 or (sum(w for b,w in l if b=='lowerarm02.L')>.3 and np.dot(Pm[v]-wr,Y)>-.045)); T=[]
    for i in fb:
        f=F[i]
        if all(v in vs for v in f): T+=[[f[0],f[1],f[2]]]+([[f[0],f[2],f[3]]] if len(f)>3 else [])
    T=np.array(T); us=np.unique(T); Q=[]
    for v in us:
        p=np.append(Pm[v],1); o=np.zeros(3); tw=0
        for b,w in wv[v]: o+=w*((M[b]@p)[:3] if b in M else p[:3]); tw+=w
        Q.append(o/tw)
    Q=(np.array(Q)-wr)@RM.T+J['wr']; mp=-np.ones(len(V),int); mp[us]=np.arange(len(us)); t=mp[T]; tip=[i for i,v in enumerate(us) if sum(w for b,w in wv[v] if b=='finger2-3.L')>.6]
    return Q,normales(Q,t),tip
Q0,N0,_=pose([(48,66,40),(52,70,42),(56,72,44),(60,72,46)],(34,22,34,(-.15,-1.,.1),(-.75,.1,-.65)))
Q1,N1,tip=pose([(14,10,8),(60,84,50),(66,86,52),(70,86,54)],(66,40,48,(.767,.587,.26),(-.75,.1,-.65)))
L=json.load(open('assets/gens.json'))['court'][0]; P=np.frombuffer(base64.b64decode(L['P']),np.int16).reshape(-1,3)/12000.; Nm=np.frombuffer(base64.b64decode(L['N']),np.int8).reshape(-1,4)[:,:3]/127.; A=np.frombuffer(base64.b64decode(L['A']),np.uint8).reshape(-1,4); ix=np.nonzero(A[:,3]==1)[0]; assert (np.diff(ix)==1).all()
p=P[ix]*[-1,1,1]-[.011,.006,0]; n=Nm[ix]*[-1,1,1]; t=cKDTree(Q0); d,j=t.query(p,k=14); print('écart au modèle : médiane %.4f, max %.4f'%(np.median(d[:,0]),d[:,0].max()))
ok=(N0[j]*n[:,None]).sum(-1)>.35; dd=np.where(ok,d,d+.03); o=np.argsort(dd,1)[:,:4]; r=np.arange(len(p))[:,None]; jj=j[r,o]; w=1/np.maximum(dd[r,o],2e-4)**2; w/=w.sum(1,keepdims=True)
q=p+((Q1[jj]-Q0[jj])*w[...,None]).sum(1); m=(N1[jj]*w[...,None]).sum(1); m/=np.linalg.norm(m,axis=1,keepdims=True)
q=(q+[.011,.006,0])*[-1,1,1]; m=m*[-1,1,1]; b=Q1[tip]; b=(b[np.argmin(b[:,1])]+[.011,.006,0])*[-1,1,1]; hd=(J['hd']+[.011,.006,0])*[-1,1,1]; print('sommets',len(ix),'bout de l’index',b.round(4),'paume',hd.round(4))
e=lambda a,t:base64.b64encode(np.asarray(a).round().astype(t).tobytes()).decode()
open('js/recit/doigt.js','w',encoding='utf8').write("""/** La main droite à l'index tendu : mêmes sommets que la main ouverte, autrement pliée (tools/doigt.py). */
export const DOIGT = { d: %d, n: %d, bout: [%s], P: '%s',
  N: '%s' };
"""%(ix[0],len(ix),', '.join('%.4f'%v for v in b),e(q*12000,np.int16),e(m*127,np.int8)))
