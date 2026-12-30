from cloth import *; import pickle,struct
from mathutils.bvhtree import BVHTree; from mathutils import Vector
r=pickle.load(open('/tmp/fig/cloth.pkl','rb')); v,J,T,R0,MA=r['v'],r['J'],r['T'],r['R0'],r['M']; rng=np.random.default_rng(3)
BF=[f for f,g in zip(F,G) if g=='body']; EF=[f for f,g in zip(F,G) if g.endswith('-eye')]
MT,PT=solve(J,R0)
def tris(Q): return [t for q in Q for t in ([q] if len(q)==3 else [[q[0],q[i],q[i+1]] for i in range(1,len(q)-1)])]
def normals(c,Q):
    t=np.array(tris(Q)); n=np.cross(c[t[:,1]]-c[t[:,0]],c[t[:,2]]-c[t[:,0]]); o=np.zeros_like(c); [np.add.at(o,t[:,k],n) for k in range(3)]; return o/np.maximum(np.linalg.norm(o,axis=1),1e-12)[:,None]
def used(c,Q,w):
    m=np.zeros(len(c),bool); m[[a for q in Q for a in q]]=True; return keep(c,Q,w,m)
def unskin(M,w,c): A=np.einsum('ni,ijk->njk',w,M); return np.einsum('njk,nk->nj',np.linalg.inv(A),np.c_[c,np.ones(len(c))])[:,:3]
def laplace(c,Q,n,k=.5):
    A=[set() for _ in c]
    for q in Q:
        for a,b in zip(q,q[1:]+q[:1]): A[a].add(b);A[b].add(a)
    L=max(map(len,A)); ix=np.array([list(a)+[i]*(L-len(a)) for i,a in enumerate(A)]); ct=np.array([len(a) for a in A])[:,None]
    for _ in range(n): c=c+k*((c[ix].sum(1)-c*(L-ct))/ct-c)
    return c
# everything first in the model's own pose
parts={}
tc,tq_,tw=r['tee']; sc_,sq,sw=r['short']
tee=[unskin(MA,tw,tc),tq_,tw]; sho=[unskin(MA,sw,sc_),sq,sw]; q_=laplace(sho[0],sq,14); k_=np.clip(1-(np.abs(sho[0][:,0])-.02)/.05,0,1)[:,None]; sho[0]=sho[0]*(1-k_)+q_*k_
def edges(Q):
    E={}
    for q in Q:
        for a,b in zip(q,q[1:]+q[:1]): E[(min(a,b),max(a,b))]=E.get((min(a,b),max(a,b)),0)+1
    return [e for e,k in E.items() if k==1]
def tidy(c,Q,n):
    """smooth along the open edges only, so hems are even"""
    N={}
    for a,b in edges(Q): N.setdefault(a,[]).append(b);N.setdefault(b,[]).append(a)
    k=np.array([a for a in N if len(N[a])==2]); P=np.array([N[a] for a in k]); c=c.copy()
    for _ in range(n): c[k]=.5*c[k]+.25*(c[P[:,0]]+c[P[:,1]])
    return c
for g_ in(tee,sho): g_[0]=tidy(g_[0],g_[1],14)
q_=laplace(tee[0],tq_,16); arm_=np.clip((np.abs(tee[0][:,0])-.15)/.05,0,1)[:,None]; one=laplace(tee[0],tq_,2); tee[0]=one*(1-arm_)+(q_*.8+one*.2)*arm_; tee[0]=tidy(tee[0],tq_,6)
hem=tee[0][:,1].min()
# below the waist the shirt moves exactly like the shorts under it, so they never cross
d_,i_=cKDTree(sho[0]).query(tee[0],k=6); kk=1/(d_+.004); kk/=kk.sum(1)[:,None]; near=(sho[2][i_]*kk[...,None]).sum(1); k=np.clip((hem+.24-tee[0][:,1])/.13,0,1)[:,None]; tee[2]=smooth(tee[2]*(1-k)+near*k,tq_,5)
hem=tee[0][:,1].min(); sho=list(keep(*sho,sho[0][:,1]<J[I['Hips']][1]-.03)) # what the shirt hides
q_=np.clip((sho[0][:,1]-(hem-.035))/.05,0,1)[:,None]; sho[0]=sho[0]-normals(sho[0],sho[1])*q_*.009; tn=normals(tee[0],tee[1]); q_=np.clip((hem+.12-tee[0][:,1])/.1,0,1)[:,None]; tee[0]=tee[0]+tn*np.array([1,0,1.])*q_*.010
c,Q,w=proxy('shoes05',v); shoe=[c,Q,w]
# hair: the scalp, thickened, with combed grooves running front to back
eye=v[list({a for f in EF for a in f})].mean(0); ey=eye[1]; hd=v[:13380]; top=hd[:,1].max(); hm=(hd[:,1]>ey)&(np.abs(hd[:,0])<.1); cz=(hd[hm,2].max()+hd[hm,2].min())/2
def line(th): return np.interp(np.degrees(np.abs(th)),[0,30,48,62,74,84,112,126,145,180],[.063,.067,.062,.03,-.008,.026,.028,-.03,-.07,-.082])+ey
def subdiv(c,Q,w,n):
    for _ in range(n):
        E={};P=[*c];X=[*w];o=[]
        def mid(a,b):
            k_=(min(a,b),max(a,b))
            if k_ not in E: E[k_]=len(P);P.append((c[a]+c[b])/2);X.append((w[a]+w[b])/2)
            return E[k_]
        for q in Q:
            m=[mid(a,b) for a,b in zip(q,q[1:]+q[:1])]; C=len(P);P.append(c[q].mean(0));X.append(w[q].mean(0))
            for i in range(len(q)): o.append([q[i],m[i],C,m[i-1]])
        c,Q,w=np.array(P),o,np.array(X)
    return c,Q,w
def hair(thick,groove,seed,back):
    m=np.array([i<13380 and v[i,1]>ey-.1 and v[i,2]<eye[2]+.05 for i in range(len(v))]); th=np.arctan2(v[:,0],v[:,2]-cz); m&=v[:,1]>line(th)-.02
    c,Q,w=keep(v,BF,W,m); c,Q,w=used(c,Q,w); c,Q,w=subdiv(c,Q,w,2); c=laplace(c,Q,3); n=normals(c,Q); th=np.arctan2(c[:,0],c[:,2]-cz); sl=(line(th+.02)-line(th-.02))/.04/.085; d=(c[:,1]-line(th))/np.sqrt(1+sl**2)
    e=np.clip((d+.004)/.022,0,1); e=np.sqrt(1-(1-e)**2); ax=np.array([0,.80,-.60]); ff=np.array([0,.60,.80]); pc=c-np.array([0,ey+.005,cz]); u=np.arctan2(c[:,0],pc@ff); z=pc@ax; rs=np.random.default_rng(seed); ph=rs.uniform(0,6.28,8)
    warp=u+.10*np.sin(z*28+ph[0])+.05*np.sin(z*61+u*5+ph[1]); g=.55*np.sin(warp*21+ph[2])+.3*np.sin(warp*47+ph[3]+z*9)+.26*np.sin(warp*83+ph[4]+z*40)+.5*np.sin(z*55+u*3+ph[5])*np.sin(u*4+ph[6])
    crown=np.clip((c[:,1]-ey-.05)/.06,0,1); nape=np.clip((-z-.02)/.08,0,1)
    t=thick*(.55+.6*crown+back*nape)+groove*g; c=c+n*(np.where(d<-.003,-.004,t*e))[:,None]; c[:,1]-=back*.012*nape*e
    c,Q,w=keep(c,Q,w,d>-.006); return [*used(c,Q,w)]
hairA=hair(.0215,.0042,3,.55); hairB=hair(.0135,.0030,8,0)
def ring(center,axis_,ref,outer,half,over,n=96,smoothn=6):
    """a soft band around whatever is inside it"""
    a=axis_/np.linalg.norm(axis_); x=ref-a*(ref@a); x/=np.linalg.norm(x); y=np.cross(a,x); vv=np.concatenate([o[0] for o in outer]); QQ=[];o_=0
    for o in outer: QQ+=[[i+o_ for i in t] for t in tris(o[1])]; o_+=len(o[0])
    bv=BVHTree.FromPolygons(vv.tolist(),QQ); prof=[(-1,.0),(-.98,.6),(-.8,1),(-.4,1.12),(0,1.15),(.4,1.12),(.8,1),(.98,.6),(1,.0)]; rows=[]
    for h,o in prof:
        R=[]
        for i in range(n):
            t=2*np.pi*i/n; d=x*np.cos(t)+y*np.sin(t); p=center+a*h*half+d*.3; q=bv.ray_cast(Vector(p),Vector(-d)); R.append(.3-q[3] if q[0] else np.nan)
        R=np.array(R); R=np.where(np.isnan(R),np.nanmedian(R),R)
        for _ in range(smoothn): R=(np.roll(R,1)+2*R+np.roll(R,-1))/4
        rows.append(R)
    base=np.max(rows,0); c=[]
    for (h,o),R in zip(prof,rows): c+= [center+a*h*half+(x*np.cos(2*np.pi*i/n)+y*np.sin(2*np.pi*i/n))*((R[i]*.6+base[i]*.4)+(o*over if o else -.004)) for i in range(n)]
    m=len(prof); return np.array(c),[[j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i] for j in range(m-1) for i in range(n)]
head=[v,[f for f in BF if v[f,1].min()>ey-.12],W]; hw=np.zeros((1,len(ORDER)))
bc,bq=ring(np.array([0,ey+.047,cz-.0]),np.array([0,1,.2]),np.array([0,0,1.]),[head,hairA],.017,.0028); w=np.zeros((len(bc),len(ORDER)));w[:,I['Head']]=1; band=[bc,bq,w]
wr={}
for S in('Left','Right'):
    a,b=J[I[S+'ForeArm']],J[I[S+'Hand']]; u=(b-a)/np.linalg.norm(b-a); near=[f for f in BF if np.linalg.norm(v[f].mean(0)-b)<.16 and (v[f].mean(0)-b)@u<.01]; cc,qq=ring(b-u*.058,u,np.array([0,1.,.2]),[[v,near,W]],.034,.0042,n=48,smoothn=4); w=np.zeros((len(cc),len(ORDER)));w[:,I[S+'ForeArm']]=1; wr[S]=[cc,qq,w]
# hide skin that clothes cover
cov=[tee,sho,shoe]; vv=np.concatenate([o[0] for o in cov]);QQ=[];o_=0
for o in cov: QQ+=[[int(i)+o_ for i in t] for t in tris(o[1])]; o_+=len(o[0])
bv=BVHTree.FromPolygons(vv.tolist(),QQ); n=normals(v,BF); hid=np.zeros(len(v),bool)
for i in range(13380):
    q=bv.ray_cast(Vector(v[i]-n[i]*.004),Vector(n[i]),.11); hid[i]=q[0] is not None or v[i,1]<shoe[0][:,1].max()-.035
nb=[set() for _ in range(13380)]
for q in BF:
    for a in q: nb[a].update(q)
for _ in range(1): hid[:13380]=[hid[i] and all(hid[j] for j in nb[i]) for i in range(13380)]
trunk=W[:13380][:,[I[n] for n in('Hips','Spine','LeftUpLeg','RightUpLeg')]].sum(1)>.5; hid[:13380]|=trunk&(v[:13380,1]>sho[0][:,1].min()+.045)&(v[:13380,1]<J[I['Spine1']][1]+.05)
mouth=np.array([(v[f].mean(0)[2]) for f in BF])
body=used(v,[f for f in BF if not all(hid[a] for a in f)],W); eyes=used(v,EF,W)
parts=dict(body=body,eyes=eyes,shoes=shoe,tee=tee,shorts=sho,hairA=hairA,hairB=hairB,band=band,wristL=wr['Left'],wristR=wr['Right'])
print({k:(len(p[0]),len(tris(p[1]))) for k,p in parts.items()},'verts',sum(len(p[0]) for p in parts.values()))
pickle.dump(dict(parts=parts,J=J,R0=R0,MT=MT,PT=PT,MA=MA),open('/tmp/fig/parts.pkl','wb'))

# soft contact shadows, measured in a natural stance with everything on
allp=[p for k,p in parts.items() if k not in('hairB',)]; P=[skin(MA,p[2],p[0]) for p in allp]; vv=np.concatenate(P);QQ=[];o_=0
for p,c in zip(allp,P): QQ+=[[int(i)+o_ for i in t] for t in tris(p[1])]; o_+=len(c)
own=np.concatenate([np.full(len(c),j) for j,c in enumerate(P)]); fo=[own[t[0]] for t in QQ]; bv=BVHTree.FromPolygons(vv.tolist(),QQ); names=[k for k in parts if k!='hairB']; K=56; ii=np.arange(K)+.5; ph=np.pi*(1+5**.5)*ii; ct=np.sqrt(1-ii/K); st=np.sqrt(ii/K); H=np.c_[np.cos(ph)*st,np.sin(ph)*st,ct]
for k,p in parts.items():
    c=skin(MA,p[2],p[0]); n=normals(c,p[1]); ao=np.ones(len(c)); me=names.index(k) if k in names else -1
    for i in range(len(c)):
        z=n[i]; x=np.cross(z,[0,1,0] if abs(z[1])<.9 else [1,0,0]); x/=np.linalg.norm(x)+1e-9; y=np.cross(z,x); hit=0.
        for h in H:
            d=x*h[0]+y*h[1]+z*h[2]; q=bv.ray_cast(Vector(c[i]+z*.0025),Vector(d),.3)
            if q[0] and fo[q[2]]!=me and q[3]<.03: q=bv.ray_cast(Vector(c[i]+z*.0025+d*(q[3]+.004)),Vector(d),.27) # a layer worn right on top is not a shadow
            if q[0]: hit+=(1-q[3]/.3)**.6
        ao[i]=.3+.7*(1-hit/K)
    if k=='hairB': ao=np.maximum(ao,.8)
    p.append(ao) if isinstance(p,list) else None
    if not isinstance(p,list): parts[k]=[*p,ao]
pickle.dump(dict(parts=parts,J=J,R0=R0,MT=MT,PT=PT,MA=MA),open('/tmp/fig/parts.pkl','wb'))
# write the model: T-pose, joints without rotation, so it drops in where the old figure was
ground=min(skin(MT,p[2],p[0])[:,1].min() for p in parts.values()); off=np.array([0,-ground,0]); JT=PT+off; off2=JT[I['Hips']].copy(); off2[1]=0; JT=JT-off2
buf=b'';acc=[];views=[]
def add(a,t,ct,target=None,mm=False):
    global buf
    while len(buf)%4: buf+=b'\0'
    views.append({'buffer':0,'byteOffset':len(buf),'byteLength':a.nbytes,**({'target':target} if target else {})}); buf+=a.tobytes(); x={'bufferView':len(views)-1,'componentType':ct,'count':len(a),'type':t}
    if mm: x['min']=a.min(0).tolist();x['max']=a.max(0).tolist()
    acc.append(x);return len(acc)-1
nodes=[{'name':n,'translation':(JT[i]-(JT[PAR[i]] if PAR[i]>=0 else 0)).tolist(),**({'children':[j for j in range(len(ORDER)) if PAR[j]==i]} if i in PAR else {})} for i,n in enumerate(NAMES)]; meshes=[]
for k,p in parts.items():
    c=skin(MT,p[2],p[0])+off-off2; n=normals(c,p[1]); w=p[2]; ix=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,ix,1); ww/=ww.sum(1)[:,None]; ix=np.where(ww>0,ix,0)
    col=np.repeat((np.clip(p[3],0,1)*255).round().astype('u1')[:,None],4,1); col[:,3]=255
    q=np.array(tris(p[1]),'u4').ravel()
    meshes.append({'name':k,'primitives':[{'attributes':{'POSITION':add(c.astype('f4'),'VEC3',5126,34962,True),'NORMAL':add(n.astype('f4'),'VEC3',5126,34962),'COLOR_0':add(col,'VEC4',5121,34962),'JOINTS_0':add(ix.astype('u1'),'VEC4',5121,34962),'WEIGHTS_0':add(ww.astype('f4'),'VEC4',5126,34962)},'indices':add(q,'SCALAR',5125,34963),'material':0}]}); acc[meshes[-1]['primitives'][0]['attributes']['COLOR_0']]['normalized']=True
ib=np.tile(np.eye(4),(len(ORDER),1,1)); ib[:,:3,3]=-JT; ibm=add(ib.transpose(0,2,1).astype('f4').reshape(-1,16),'MAT4',5126)
N=len(ORDER); root=N+len(meshes); nodes+=[{'name':m['name'],'mesh':i,'skin':0} for i,m in enumerate(meshes)]+[{'name':'Armature','children':[0]+list(range(N,N+len(meshes)))}]
js={'asset':{'version':'2.0','copyright':'Body, shirt and shoes from MakeHuman (CC0)'},'scene':0,'scenes':[{'nodes':[root]}],'nodes':nodes,'meshes':meshes,'skins':[{'joints':list(range(N)),'inverseBindMatrices':ibm,'skeleton':0}],'materials':[{'name':'clay','doubleSided':True}],'accessors':acc,'bufferViews':views,'buffers':[{'byteLength':len(buf)}]}
j=json.dumps(js).encode(); j+=b' '*(-len(j)%4); buf+=b'\0'*(-len(buf)%4)
open('/tmp/fig/player.glb','wb').write(struct.pack('<III',0x46546C67,2,12+8+len(j)+8+len(buf))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(buf),0x004E4942)+buf); print('glb',12+16+len(j)+len(buf))
