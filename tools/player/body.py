# Athletic body from MakeHuman (CC0): shape, joints, weights, and moving it between poses. Units: metres, y up, facing +z.
import json,gzip,numpy as np
D='/tmp/mh/mpfb/src/mpfb/data/'
V=[];F=[];G=[];g=''
for l in open(D+'3dobjs/base.obj'):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): g=l.split()[1]
    elif l.startswith('f '): F.append([int(x.split('/')[0])-1 for x in l.split()[1:]]); G.append(g)
V=np.array(V); G=np.array(G)
def tgt(n):
    o=np.zeros_like(V)
    for l in gzip.open(D+'targets/'+n+'.target.gz','rt'):
        if l[0]=='#' or not l.strip(): continue
        a=l.split(); o[int(a[0])]=[float(x) for x in a[1:4]]
    return o
def shape(muscle=.72,weight=.42,height=.62,ideal=.8,extra=()):
    v=V.copy(); mk=lambda x,lo,mid,hi:{lo:max(0,1-2*x),mid:1-abs(2*x-1),hi:max(0,2*x-1)}
    M=mk(muscle,'minmuscle','averagemuscle','maxmuscle'); W=mk(weight,'minweight','averageweight','maxweight')
    for r in('caucasian','african','asian'): v+=tgt(f'macrodetails/{r}-male-young')*{'caucasian':.5,'african':.25,'asian':.25}[r]
    for m,a in M.items():
        for w,b in W.items():
            if a*b<1e-3: continue
            v+=a*b*tgt(f'macrodetails/universal-male-young-{m}-{w}')
            v+=a*b*max(0,2*height-1)*tgt(f'macrodetails/height/male-young-{m}-{w}-maxheight')
            v+=a*b*max(0,2*ideal-1)*tgt(f'macrodetails/proportions/male-young-{m}-{w}-idealproportions')
    for n,k in extra: v+=k*tgt(n)
    return v*.1
rig=json.load(open(D+'rigs/standard/rig.mixamo.json'))['bones']; wj=json.load(open(D+'rigs/standard/weights.mixamo.json'))['weights']
short=lambda n:n.replace('mixamorig:','')
ORDER=[]
def walk(p):
    for n in rig:
        if rig[n]['parent']==p: ORDER.append(n); walk(n)
walk(''); NAMES=[short(n) for n in ORDER]; PAR=[ORDER.index(rig[n]['parent']) if rig[n]['parent'] else -1 for n in ORDER]; I={n:i for i,n in enumerate(NAMES)}
cube={}
for f,gn in zip(F,G):
    if gn.startswith('joint'): cube.setdefault(gn,set()).update(f)
def joint(v,h):
    s=h['strategy']
    if s=='CUBE': return v[list(cube[h['cube_name']])].mean(0)
    if s=='MEAN': return v[h['vertex_indices']].mean(0)
    if s=='VERTEX': return v[h['vertex_index']]
    raise Exception(s)
def joints(v): return np.array([joint(v,rig[n]['head']) for n in ORDER]),np.array([joint(v,rig[n]['tail']) for n in ORDER])
W=np.zeros((len(V),len(ORDER)))
for n,a in wj.items():
    if n in ORDER:
        for i,w in a: W[i,ORDER.index(n)]=w
s=W.sum(1); W[s>0]/=s[s>0][:,None]
def rot(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);c=np.cross(a,b);d=a@b
    if np.linalg.norm(c)<1e-9:return np.eye(3)
    K=np.array([[0,-c[2],c[1]],[c[2],0,-c[0]],[-c[1],c[0],0]]);return np.eye(3)+K+K@K/(1+d)
def axis(ax,t):
    ax=np.array(ax,float);ax/=np.linalg.norm(ax);K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]);return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
def solve(J,R):
    """world rotation per bone (from the starting pose) -> 4x4 that moves the skin, and new joints"""
    N=len(J);P=np.zeros_like(J);M=np.zeros((N,4,4))
    for i in range(N):
        p=PAR[i];P[i]=J[i] if p<0 else P[p]+R[p]@(J[i]-J[p]);M[i]=np.eye(4);M[i,:3,:3]=R[i];M[i,:3,3]=P[i]-R[i]@J[i]
    return M,P
def skin(M,w,v): return np.einsum('ni,ijk,nk->nj',w,M,np.c_[v,np.ones(len(v))])[:,:3]
def tpose(J,T):
    """T-pose: arms out level, palms down, fingers straight, legs straight down, feet pointing forward"""
    R=[np.eye(3) for _ in J]
    ch={'Arm':'ForeArm','ForeArm':'Hand'}
    for S,s in(('Left',1),('Right',-1)):
        X=np.array([s,0,0.]);j=lambda n:J[I[S+n]]
        for a,b in ch.items(): R[I[S+a]]=rot(j(b)-j(a),X)
        r=rot(j('HandMiddle1')-j('Hand'),X); side=r@(j('HandIndex1')-j('HandPinky1')); side[0]=0 # index forward, little finger back
        R[I[S+'Hand']]=axis([1,0,0],-np.arctan2(-side[1],side[2])*1)@r if 0 else rot(side,np.array([0,0,1.]))@r
        h=R[I[S+'Hand']]
        for f in('Index','Middle','Ring','Pinky'):
            for k in(1,2,3):
                i=I[f'{S}Hand{f}{k}'];d=(J[I[f'{S}Hand{f}{k+1}']] if k<3 else T[i])-J[i];q=h@d;fan=q.copy();fan[1]=0
                R[i]=rot(q,fan)@h
        for k in(1,2,3): R[I[f'{S}HandThumb{k}']]=h
        for a,b in(('UpLeg','Leg'),('Leg','Foot')): R[I[S+a]]=rot(j(b)-j(a),np.array([0,-1.,0]))
        d=j('ToeBase')-j('Foot');R[I[S+'Foot']]=R[I[S+'ToeBase']]=axis([0,1,0],-np.arctan2(d[0],d[2]))
    return R
