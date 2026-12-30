import sys; sys.path.insert(0,'/tmp/fig')
from body import *
import bpy,pickle
from scipy.spatial import cKDTree
import json
CL='/tmp/np/makehuman-data/package/public/data/proxies/clothes/'
def proxy(n,v,root=CL):
    d=json.load(open(f'{root}{n}/{n}.json')); r=np.array(d['ref_vIdxs']);w=np.array(d['weights']);o=np.array(d['offsets']); f=d['faces'];i=0;Q=[]
    while i<len(f):
        t=f[i];q=4 if t&1 else 3;Q.append(f[i+1:i+1+q]);i+=1+q+(1 if t&2 else 0)+(q if t&8 else 0)
    W2=(W[r]*w[...,None]).sum(1); W2=np.maximum(W2,0); W2/=W2.sum(1)[:,None]
    return (v[r]*w[...,None]).sum(1)+o*.1,Q,W2
def isl(n,Q):
    p=list(range(n))
    def f(a):
        while p[a]!=a: p[a]=p[p[a]];a=p[a]
        return a
    for q in Q:
        for x in q[1:]: p[f(x)]=f(q[0])
    return np.array([f(a) for a in range(n)])
def keep(c,Q,w,m):
    ix=np.cumsum(m)-1; return c[m],[[int(ix[a]) for a in q] for q in Q if all(m[a] for a in q)],w[m]
def smooth(w,Q,n):
    N=len(w);A=[set() for _ in range(N)]
    for q in Q:
        for a,b in zip(q,q[1:]+q[:1]): A[a].add(b);A[b].add(a)
    A=[np.array(sorted(a) or [i]) for i,a in enumerate(A)]
    for _ in range(n): w=np.array([.4*w[i]+.6*w[a].mean(0) for i,a in enumerate(A)])
    return w
toB=lambda v:np.c_[v[:,0],-v[:,2],v[:,1]]; frB=lambda v:np.c_[v[:,0],v[:,2],-v[:,1]]
LOOK=dict(muscle=.74,weight=.4,height=.56,ideal=.85,extra=[('arms/l-lowerarm-muscle-incr',.5),('arms/r-lowerarm-muscle-incr',.5),('legs/l-lowerleg-muscle-incr',.8),('legs/r-lowerleg-muscle-incr',.8),('legs/l-upperleg-muscle-incr',.5),('legs/r-upperleg-muscle-incr',.5),('arms/l-upperarm-shoulder-muscle-incr',.3),('arms/r-upperarm-shoulder-muscle-incr',.3),('chin/chin-width-incr',.25),('cheek/l-cheek-bones-incr',.3),('cheek/r-cheek-bones-incr',.3),('head/head-fat-decr',.5)])
def armdown(R,t):
    """swing both arms down by t from the T-pose, bend elbows a touch"""
    R=[r.copy() for r in R]
    for S,s in(('Left',1),('Right',-1)):
        k=axis([0,0,1],-s*t); k2=axis([0,1,0],-s*.3*min(1,t))@k
        for i,n in enumerate(NAMES):
            if n==S+'Arm': R[i]=k@R[i]
            elif n.startswith(S) and ('ForeArm' in n or 'Hand' in n): R[i]=k@axis([0,1,0],-s*.25*t)@R[i]
            elif n==S+'Shoulder': R[i]=axis([0,0,1],-s*t*.12)@R[i]
        l=axis([0,0,1],s*.07*t)
        for n in('UpLeg','Leg'): R[I[S+n]]=l@R[I[S+n]]
    return R
if __name__=='__main__':
    v=shape(**LOOK); J,T=joints(v); R0=tpose(J,T); body=slice(0,13380); print('height',np.ptp(v[body][:,1]))
    c,Q,w=proxy('male_casualsuit06',v); L=isl(len(c),Q); big=np.argmax(np.bincount(L)); tee=keep(c,Q,w,L==big); jeans=keep(c,Q,w,L!=big)
    knee=J[I['LeftLeg']][1]; c,Q,w=jeans; short=None
    M0,_=solve(J,R0); BF=[f for f,g in zip(F,G) if g=='body']; bt=cKDTree(v[body])
    # loosen, in the model's own pose: push out from the body, more toward hems
    def loosen(g,kind):
        c,Q,w=g; me=bpy.data.meshes.new('n');me.from_pydata(toB(c).tolist(),[],Q);me.update(); n=frB(np.array([x.normal[:] for x in me.vertices])); hips=J[I['Hips']][1]
        if kind=='tee':
            low=np.clip((J[I['Spine2']][1]-c[:,1])/.4,0,1); arm=np.clip((np.abs(c[:,0])-.2)/.14,0,1); k=.012+.02*low+.016*arm; flat=n.copy(); flat[:,1]*=.4; c=c+flat*k[:,None]; c[:,1]-=.1*low**1.7; c[:,0]*=1+.03*arm
            w=w.copy()
            for S in('Left','Right'): w[:,I['Hips']]+=w[:,I[S+'UpLeg']]; w[:,I[S+'UpLeg']]=0
        else:
            low=np.clip((hips-.02-c[:,1])/.35,0,1); k=.006+.034*low; flat=n.copy(); flat[:,1]=0; c=c+flat*k[:,None]
        return c,Q,smooth(w,Q,6)
    import bmesh
    from mathutils import Vector
    def cut(g,planes):
        c,Q,w=g; m=bpy.data.meshes.new('c'); m.from_pydata(toB(c).tolist(),[],Q); bm=bmesh.new(); bm.from_mesh(m)
        for co,no in planes:
            fs=bm.faces[:]
            if abs(no[0])>.1: fs=[f for f in fs if f.calc_center_median().x*np.sign(no[0])>.2 and (frB(np.array([f.calc_center_median()[:]]))[0]-co)@np.array(no)>-.12]
            es=list({e for f in fs for e in f.edges}); vs=list({x for f in fs for x in f.verts})
            bmesh.ops.bisect_plane(bm,geom=vs+es+fs,dist=1e-5,plane_co=Vector(toB(np.array([co]))[0]),plane_no=Vector(toB(np.array([no]))[0]),clear_outer=True)
        bm.verts.index_update(); c2=frB(np.array([x.co[:] for x in bm.verts])); Q2=[[x.index for x in f.verts] for f in bm.faces]; d,i=cKDTree(c).query(c2,k=3); k=1/(d+1e-6); k/=k.sum(1)[:,None]; return c2,Q2,(w[i]*k[...,None]).sum(1)
    def nolining(g,near):
        c,Q,w=g; me=bpy.data.meshes.new('n');me.from_pydata(toB(c).tolist(),[],Q);me.update(); fn=frB(np.array([p.normal[:] for p in me.polygons])); fc=np.array([c[q].mean(0) for q in Q]); d,i=bt.query(fc,k=4); out=fc-v[body][i].mean(1)
        bn=bpy.data.meshes.new('b');bn.from_pydata(toB(v[body]).tolist(),[],BF);bn.update(); vn=frB(np.array([x.normal[:] for x in bn.vertices])); inward=(fn*vn[i].mean(1)).sum(1)<.1
        Q=[q for q,x,f in zip(Q,inward,fc) if not(x and near(f))]; m=np.zeros(len(c),bool); m[[a for q in Q for a in q]]=True; return keep(c,Q,w,m)
    hem=tee[0][:,1].min(); sl={}
    for S,sg in(('Left',1),('Right',-1)):
        A=J[I[S+'Arm']]; u=J[I[S+'ForeArm']]-A; UL=np.linalg.norm(u); u/=UL; al=(tee[0]-A)@u; on=(tee[0][:,0]*sg>.2)&(al>0); sl[S]=(A,u,al[on].max(),UL)
    def nearhem(f): return any((f-A)@u>mx-.024 and f[0]*u[0]>0 for A,u,mx,_ in sl.values())
    tee=nolining(tee,nearhem); tee=cut(tee,[((0,hem+.045,0),(0,-1,0))]+[(A+u*(mx-.012),u) for A,u,mx,_ in sl.values()])
    c,Q,w=tee; c=c.copy()
    for S,(A,u,mx,UL) in sl.items():
        al=(c-A)@u; on=np.clip((al-.03)/.05,0,1)*(np.sign(c[:,0])==np.sign(u[0])); want=.6*UL; c+=u*(on*(al-.03)*max(0,(want-.03)/(mx-.042)-1))[:,None]
    tee=(c,Q,w)
    c,Q,w=jeans; short=cut(jeans,[((0,knee+.085,0),(0,-1,0))])
    tee,short=loosen(tee,'tee'),loosen(short,'short')
    # start in a wide-armed pose
    sc=bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    keys=[armdown(R0,t) for t in(.15,.4,.65,.9,1.05)]; Ms=[solve(J,R)[0] for R in keys]
    def mesh(n,v,Q): m=bpy.data.meshes.new(n);m.from_pydata(toB(v).tolist(),[],Q);m.update();o=bpy.data.objects.new(n,m);sc.collection.objects.link(o);return o
    B=mesh('body',skin(Ms[0],W[body],v[body]),BF); B.shape_key_add(name='b')
    for i,M in enumerate(Ms[1:],1):
        k=B.shape_key_add(name=str(i)); k.data.foreach_set('co',toB(skin(M,W[body],v[body])).ravel().astype('f'))
        for f,val in((8*(i-1)+1,0),(8*i+1,1),(8*(i+1)+1,0 if i<len(Ms)-1 else 1)): k.value=val; k.keyframe_insert('value',frame=f)
    B.modifiers.new('c','COLLISION'); B.collision.thickness_outer=.004; B.collision.cloth_friction=8
    out={}
    for n,g in(('tee',tee),('short',short)):
        c,Q,w=g; o=mesh(n,skin(Ms[0],w,c),Q); s=o.modifiers.new('s','SUBSURF'); s.levels=1 if n=='tee' else 2; s.subdivision_type='CATMULL_CLARK'
        att=o.data.attributes
        for j in range(len(ORDER)):
            if w[:,j].max()>0: vg=o.vertex_groups.new(name=NAMES[j]); [vg.add([i],float(x),'REPLACE') for i,x in enumerate(w[:,j]) if x>0]
        pin=o.vertex_groups.new(name='pin')
        if n=='short':
            top=c[:,1].max(); [pin.add([i],1.,'REPLACE') for i in range(len(c)) if c[i,1]>top-.03]
        bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.modifier_apply(modifier='s'); o.select_set(False)
        m=o.modifiers.new('cloth','CLOTH'); q=m.settings; q.quality=10; q.mass=.2; q.tension_stiffness=q.compression_stiffness=14; q.shear_stiffness=6; q.bending_stiffness=.5 if n=='tee' else .6; q.tension_damping=q.compression_damping=6; q.air_damping=1.5
        if n=='short': q.vertex_group_mass='pin'
        m.collision_settings.distance_min=.004; m.collision_settings.collision_quality=4; m.collision_settings.use_self_collision=True; m.collision_settings.self_distance_min=.003; m.point_cache.frame_end=80; out[n]=o
    import time; t0=time.time()
    for f in range(1,81): sc.frame_set(f)
    print('sim',time.time()-t0); dg=bpy.context.evaluated_depsgraph_get(); res=dict(v=v,J=J,T=T,R0=R0,M=Ms[-1],LOOK=LOOK)
    for n,o in out.items():
        e=o.evaluated_get(dg).to_mesh(); c=np.empty(len(e.vertices)*3,'f'); e.vertices.foreach_get('co',c); c=frB(c.reshape(-1,3)); w=np.zeros((len(c),len(ORDER)))
        for x in o.data.vertices:
            for y in x.groups:
                nm=o.vertex_groups[y.group].name
                if nm in I: w[x.index,I[nm]]=y.weight
        w/=w.sum(1)[:,None]; res[n]=(c,[list(p.vertices) for p in e.polygons],w); print(n,len(c),c.min(0).round(2),c.max(0).round(2),'nan',np.isnan(c).sum())
    pickle.dump(res,open('/tmp/fig/cloth.pkl','wb'))
