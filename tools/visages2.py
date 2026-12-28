# Suite : carte dépliée du visage (peau peinte), champ de distance de la tête, mains pliées. python3 tools/visages2.py <dossier> [taille]
import sys, json, pickle, numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, map_coordinates, distance_transform_edt
D=sys.argv[1]; N=int(sys.argv[2]) if len(sys.argv)>2 else 1024; OUT='.cache/mh/'
Z=np.load(OUT+'corps.npz'); F,FT,G=pickle.load(open(OUT+'faces.pkl','rb')); G=np.array(G); VT=Z['VT']; names=json.load(open(OUT+'noms.json')); ZC=-.012; Y0,Y1=1.42,1.76
def uvn(P):
    th=np.arctan2(P[...,0],P[...,2]-ZC); t=np.abs(th)/np.pi; return np.stack([.5+.5*np.sign(th)*t*(1.9-.9*t),(P[...,1]-Y0)/(Y1-Y0)],-1)
def normales(P,T):
    n=np.zeros_like(P); a=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); [np.add.at(n,T[:,k],a) for k in range(3)]; return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
fb=[i for i in range(len(F)) if G[i]=='body']
def tris(P,cut):
    T=[];TT=[]
    for i in fb:
        q=F[i]
        if P[q][:,1].min()<cut: continue
        t=FT[i]; T.append([q[0],q[1],q[2]]);TT.append([t[0],t[1],t[2]])
        if len(q)>3: T.append([q[0],q[2],q[3]]);TT.append([t[0],t[2],t[3]])
    return np.array(T),np.array(TT)
def deplie(P,n):
    T,TT=tris(P,1.395); NR=normales(P,T); U=uvn(P); R=np.full((n,n),-1.); pos=np.zeros((n,n,3)); nor=np.zeros((n,n,3)); old=np.zeros((n,n,2)); r=np.hypot(P[:,0],P[:,2]-ZC)
    for f,ft in zip(T,TT):
        u=U[f].copy()
        if np.ptp(u[:,0])>.5: u[u[:,0]>.5,0]-=1
        for sh in ((0,) if u[:,0].min()>=0 else (0,1)):
            a=(u+[sh,0])*n-.5; x0,y0=np.floor(a.min(0)).astype(int); x1,y1=np.ceil(a.max(0)).astype(int); x0,y0=max(x0,0),max(y0,0); x1,y1=min(x1,n-1),min(y1,n-1)
            if x1<x0 or y1<y0: continue
            gx,gy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); d=(a[1,1]-a[2,1])*(a[0,0]-a[2,0])+(a[2,0]-a[1,0])*(a[0,1]-a[2,1])
            if abs(d)<1e-9: continue
            w0=((a[1,1]-a[2,1])*(gx-a[2,0])+(a[2,0]-a[1,0])*(gy-a[2,1]))/d; w1=((a[2,1]-a[0,1])*(gx-a[2,0])+(a[0,0]-a[2,0])*(gy-a[2,1]))/d; w2=1-w0-w1; m=(w0>-.02)&(w1>-.02)&(w2>-.02); rr=w0*r[f[0]]+w1*r[f[1]]+w2*r[f[2]]; m&=rr>R[y0:y1+1,x0:x1+1]
            if not m.any(): continue
            W=np.stack([w0,w1,w2],-1)[m]; ys,xs=gy[m],gx[m]; R[ys,xs]=rr[m]; pos[ys,xs]=W@P[f]; nor[ys,xs]=W@NR[f]; old[ys,xs]=W@VT[ft]
    M=R>0; idx=distance_transform_edt(~M,return_distances=False,return_indices=True); return M,pos[tuple(idx)],nor[tuple(idx)],old[tuple(idx)],R[tuple(idx)]
rng=np.random.default_rng(1163)
def bruit(n,s,seed,wrap=True):
    r=np.random.default_rng(seed).standard_normal((n,n)); g=gaussian_filter(r,s*n/1024,mode='wrap'); return g/g.std()
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def peau(fic,carte,sexe,age,seed):
    M,P,NR,old,R=carte; n=M.shape[0]; im=np.asarray(Image.open(D+'/peau/'+fic+'.png').convert('RGB')).astype(float)/255; h=im.shape[0]
    im=np.stack([gaussian_filter(im[...,c],.35) for c in range(3)],-1); yy=(1-old[...,1])*h-.5; xx=old[...,0]*h-.5; c=np.stack([map_coordinates(im[...,k],[yy,xx],order=3,mode='nearest') for k in range(3)],-1).clip(0,1)**2.2
    x,y,z=P[...,0],P[...,1],P[...,2]; ax=np.abs(x); lum=c.mean(-1)
    # teint moyen pris sur les joues, puis remplacement du cuir chevelu
    jo=(ax>.028)&(ax<.05)&(y>1.565)&(y<1.60)&(z>.03); tm=np.median(c[jo],0); hl=1.683-.10*np.clip((ax-.03),0,.1)-2.2*np.clip(.035-z,0,.05); cuir=sm(-.012,.006,y-hl)*sm(.075,.045,z+0*y); cuir=np.maximum(cuir,sm(-.004,.012,y-1.690)); der=sm(.012,-.012,z)*sm(1.50,1.53,y); cuir=np.maximum(cuir,der*(ax<.074)); c=c*(1-cuir[...,None])+tm*1.02*cuir[...,None]
    b1,b2,b3,b4=bruit(n,26,seed),bruit(n,9,seed+1),bruit(n,2.2,seed+2),bruit(n,.75,seed+3)
    c*=(1+.030*b1+.022*b2)[...,None]; red=np.array([1.05,.965,.955]); roug=(np.exp(-((ax-.040)/.018)**2-((y-1.590)/.020)**2)*.9+np.exp(-(x/.013)**2-((y-1.592)/.012)**2)*sm(.08,.10,z)*1.1+sm(.066,.078,ax)*sm(.03,0,z)*sm(1.57,1.59,y)*.8)*(1+.35*b2); hale={'j':.8,'m':1.15,'v':1.0}[age]
    for _ in range(3): c*=1+(red-1)*(roug*hale)[...,None]
    # lèvres : contour raffermi à partir de la rougeur
    ry=c[...,0]/(c[...,1]+1e-6); zm=np.exp(-(x/.027)**4-((y-1.5535)/.0145)**4)*sm(.055,.066,z); ref=np.median(ry[jo]); lv=sm(.10,.34,(ry-ref)/ref+.05*b2*0)*zm; lv=gaussian_filter(lv,1.2*n/1024); pli=np.sin(x*1900+b2*1.3)*.5+.5; c*=(1-lv*(.10+.10*pli))[...,None]; c=c*(1-.18*lv[...,None])+np.array([.36,.13,.10])*.18*lv[...,None]*(1.15 if sexe=='f' else .95)
    # pores, grain
    c*=(1+.028*b4*(1-.5*lv)+.018*b3)[...,None]
    tac=bruit(n,2.6,seed+7); t=sm(2.1,2.7,tac+.3*b1)*{'j':.28,'m':.35,'v':.55}[age]*(1-lv); c*=1-(np.array([.30,.42,.52])*t[...,None])
    # rides
    L=np.zeros((n,n)); k={'j':.06,'m':.5,'v':1.}[age]; w=.0011
    for q,a in ((1.664,.9),(1.6725,1.),(1.682,.8)): L+=a*np.exp(-((y-q-.0022*np.sin(ax*75+q*900)-.0010*b1)/w)**2)*sm(.050,.030,ax)*sm(.05,.065,z)
    ec=np.array([.0475,1.6165]); dx,dy=ax-ec[0],y-ec[1]; rr=np.hypot(dx,dy); an=np.arctan2(dy,dx); L+=.95*np.exp(-((np.mod(an*4.6+.4+.25*b1,1)-.5)/.13)**2)*sm(.004,.008,rr)*sm(.026,.013,rr)*sm(-.001,.004,dx)
    for (x0,y0,x1,y1,a) in ((.0165,1.588,.0305,1.556,1.25),(.0275,1.549,.030,1.530,.7)):
        tt=np.clip(((ax-x0)*(x1-x0)+(y-y0)*(y1-y0))/((x1-x0)**2+(y1-y0)**2),0,1); bx=.0035*np.sin(tt*3.14); L+=a*np.exp(-((np.hypot(ax-(x0+(x1-x0)*tt+bx),y-(y0+(y1-y0)*tt)))/(w*1.25))**2)*sm(.03,.05,z)
    for q,a in ((1.6045,.8),(1.6000,.6)): L+=a*np.exp(-((y-q-14*(ax-.030)**2+.002*0)/w)**2)*sm(.020,.012,np.abs(ax-.031))*sm(.03,.045,z)
    L+=.55*np.exp(-((ax-.0055)/w)**2)*sm(1.632,1.638,y)*sm(1.655,1.647,y); 
    for q in (1.478,1.462): L+=.7*np.exp(-((y-q-.004*np.cos(x*40)-.001*b1)/(w*1.3))**2)*sm(-.02,.0,z)
    L=np.clip(L,0,1.4)*k*(1-lv); c*=1-(np.array([.26,.34,.38])*L[...,None])
    # paupières et bord des cils
    for s in (1,-1):
        e=np.array([s*.0305,1.6195 if sexe=='h' else 1.6140,.0665 if sexe=='h' else .0515]); d=np.linalg.norm(P-e,axis=-1); ey=Z['eyeL']; bord=sm(RO+.0016,RO+.0002,d)*(z>e[2]-.004); c*=1-(np.array([.50,.60,.62])*bord[...,None]*(1. if sexe=='f' else .85)); cer=np.exp(-((ax-.030)/.017)**2-((y-(e[1]-.010))/.007)**2)*.16*(1+k*.5); c*=1-(np.array([.55,.9,.75])*cer[...,None])
    # poils : sourcils (.5..1), barbe naissante et cuir chevelu (0..0.5)
    A=np.zeros((n,n)); S2=2; big=np.zeros((n*S2,n*S2)); ye=0 if sexe=='h' else -.0045; zz=0
    rg=np.random.default_rng(seed+11)
    def trait(p0,p1,lar,val):
        k=int(max(3,np.hypot(*((p1-p0)*n*S2))*1.4)); 
        for q in np.linspace(0,1,k):
            p=(p0+(p1-p0)*q)*n*S2; r=lar*(1-.75*q)*S2*n/1024; xi,yi=int(p[0]),int(p[1]); R0=int(np.ceil(r))+1
            for j in range(-R0,R0+1):
                for i in range(-R0,R0+1):
                    if 0<=yi+j<n*S2 and 0<=xi+i<n*S2: big[yi+j,xi+i]=max(big[yi+j,xi+i],val*np.clip(r+.6-np.hypot(xi+i+.5-p[0],yi+j+.5-p[1]),0,1))
    epais=1. if sexe=='h' else .62; dens=int(330*epais*(1.15 if age=='v' else 1))
    for s in (1,-1):
        for _ in range(dens):
            t=rg.random()**.9; bx=.0085+.0425*t; by=1.6395+ye+.0060*np.sin(min(1,t*1.25)*2.0)-.0060*max(0,t-.55)/.45; ep=(.0043 if t<.65 else .0043*(1-(t-.65)/.40))*epais; oy=(rg.random()-.5)*2*ep; a=(1.05-1.25*t+rg.normal()*.16); L0=(.0050+.0025*rg.random())*(1-.25*t); dxy=np.array([np.cos(a)*L0,np.sin(a)*L0*.8]); p=np.array([bx,by+oy]); zf=.078-.010*(bx/.05)**2-.012*(bx/.05)**4 if sexe=='h' else .064-.010*(bx/.05)**2-.012*(bx/.05)**4
            q0=uvn(np.array([s*p[0],p[1],zf])); q1=uvn(np.array([s*(p[0]+dxy[0]),p[1]+dxy[1],zf-.002])); trait(q0,q1,.95,.75+.25*rg.random())
    br=big.reshape(n,S2,n,S2).mean((1,3)); 
    if sexe=='h':
        my=1.5535; bar=sm(1.592,1.570,y+.35*np.clip(.055-ax,0,.03)*0)*sm(1.462,1.492,y)*sm(-.018,.006,z+.25*(1.58-y)); fav=sm(.052,.062,ax)*sm(.018,.004,np.abs(z+.004))*sm(1.55,1.58,y)*sm(1.63,1.60,y); mou=np.exp(-((y-1.5665)/.0060)**2)*sm(.031,.024,ax)*sm(.05,.06,z); jou=sm(.0,.018,(1.578-y)+ .55*(ax-.030)); bar=np.maximum(np.maximum(bar*jou,mou*.95),fav*.8)*(1-lv)*(1-sm(.008,.003,np.hypot(ax*.6,y-1.5415))*.3); g=np.clip(.62+.55*b4*.8+.25*b3,0,1.3); A=bar*g*.34
    A=np.maximum(A,cuir*np.clip(.70+.40*b4+.12*b2,0,1)*.5*.9); A=np.where(br>.12,.5+.5*np.clip(br*1.15,0,1),A*1.)
    o=np.concatenate([np.clip(c,0,1)**(1/2.2),np.clip(A,0,1)[...,None]],-1); return o[::-1]
RO=float(np.linalg.norm(Z['P0m'][Z['eyeL']]-Z['P0m'][Z['eyeL']].mean(0),axis=1).max()); print('rayon œil',RO,'centre h',Z['P0m'][Z['eyeL']].mean(0),'centre f',Z['P0f'][Z['eyeL']].mean(0))
if __name__=='__main__':
    ca={'h':deplie(Z['P0m'],N),'f':deplie(Z['P0f'],N)}; np.savez(OUT+'depli.npz',mh=ca['h'][0],ph=ca['h'][1].astype(np.float32),nh=ca['h'][2].astype(np.float32),mf=ca['f'][0],pf=ca['f'][1].astype(np.float32),nf=ca['f'][2].astype(np.float32))
    L=[('young_lightskinned_male_diffuse2','h','j',11),('middleage_lightskinned_male_diffuse','h','m',23),('old_lightskinned_male_diffuse','h','v',37),('young_lightskinned_female_diffuse','f','j',41),('middleage_lightskinned_female_diffuse','f','m',53),('old_lightskinned_female_diffuse','f','v',67)]
    for i,(f,s,a,sd) in enumerate(L): o=peau(f,ca[s],s,a,sd); Image.fromarray((o*255+.5).astype(np.uint8),'RGBA').save(OUT+'peau%d.png'%i)
    W=Image.new('RGB',(512*6,1024)); 
    for i in range(6): q=Image.open(OUT+'peau%d.png'%i).resize((512,512),Image.LANCZOS); W.paste(q.convert('RGB'),(512*i,0)); W.paste(q.split()[3].convert('RGB'),(512*i,512))
    W.save(OUT+'vue.png')
