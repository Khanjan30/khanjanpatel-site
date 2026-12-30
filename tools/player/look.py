import bpy,numpy as np,math
def render(parts,path,views=((20,1.0,3.4,.1),),size=(520,900),samples=24):
    """parts: [(verts y-up, faces, (r,g,b))]"""
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=samples; sc.cycles.use_denoising=False
    try: sc.cycles.use_denoising=True
    except: pass
    for n,(v,F,c) in enumerate(parts):
        m=bpy.data.meshes.new('p');m.from_pydata(np.c_[v[:,0],-v[:,2],v[:,1]].tolist(),[],[list(map(int,f)) for f in F]);m.update();o=bpy.data.objects.new('p',m);sc.collection.objects.link(o)
        for p in m.polygons:p.use_smooth=True
        t=bpy.data.materials.new('m');t.use_nodes=True;b=t.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=.75;m.materials.append(t)
    w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.16,.2,.18,1);w.node_tree.nodes['Background'].inputs[1].default_value=1
    L=bpy.data.lights.new('k','AREA');L.energy=95;L.size=1.2;lo=bpy.data.objects.new('k',L);sc.collection.objects.link(lo);lo.location=(-2.4,-2.2,2.4)
    from mathutils import Vector
    def at(o,t): o.rotation_euler=(Vector(t)-o.location).to_track_quat('-Z','Y').to_euler()
    at(lo,(0,0,.3)); c=bpy.data.cameras.new('c');c.lens=60;co=bpy.data.objects.new('c',c);sc.collection.objects.link(co);sc.camera=co
    sc.render.resolution_x,sc.render.resolution_y=size;sc.view_settings.view_transform='Standard'
    from PIL import Image; ims=[]
    for i,(yaw,h,d,ty) in enumerate(views):
        a=math.radians(yaw);co.location=(math.sin(a)*d,-math.cos(a)*d,h);at(co,(0,0,ty));sc.render.filepath=f'/tmp/fig/_{i}.png';bpy.ops.render.render(write_still=True);ims.append(Image.open(f'/tmp/fig/_{i}.png').convert('RGB'))
    o=Image.new('RGB',(sum(i.width for i in ims),ims[0].height));x=0
    for i in ims:o.paste(i,(x,0));x+=i.width
    o.save(path)
