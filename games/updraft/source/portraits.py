# Run Blender from the game directory with --background -P source/portraits.py.
import os,bpy,math
from mathutils import Vector
for form in ([os.environ['UPDRAFT_FORM']] if os.environ.get('UPDRAFT_FORM') else ['kai','ember','volt','marin','aegis']):
    os.environ['UPDRAFT_FORM']=form
    ns={}
    exec(open('source/kai.py').read(),ns)
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=56
    scene.cycles.use_denoising=False
    scene.render.film_transparent=True
    scene.render.resolution_x=380
    scene.render.resolution_y=416
    scene.render.resolution_percentage=100
    scene.view_settings.view_transform='AgX'
    scene.view_settings.exposure=.33
    mat=bpy.data.materials.new('Cloth')
    mat.use_nodes=True
    n=mat.node_tree.nodes.new('ShaderNodeVertexColor')
    n.layer_name='cloth'
    mat.node_tree.links.new(n.outputs[0],mat.node_tree.nodes.get('Principled BSDF').inputs[0])
    for name,pivot,verts,faces,cols in ns['parts']:
        m=bpy.data.objects[name].data
        ca=m.color_attributes.new(name='cloth',domain='POINT',type='BYTE_COLOR')
        for v,c in zip(ca.data,cols):v.color_srgb=[i/255 for i in c]+[1]
        for f in m.polygons:f.use_smooth=True
        m.materials.append(mat)
    def aim(obj,point=(0,1.38,0)):
        obj.rotation_euler=(Vector(point)-obj.location).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.camera_add(location=(.98,1.53,-2.84))
    cam=scene.camera=bpy.context.object
    cam.data.type='ORTHO'
    cam.data.ortho_scale=1.01 if form=='ember' else .96
    aim(cam)
    # Pose the metre-scale rig with its vertical Y axis toward the top of frame.
    from mathutils import Matrix
    back=(cam.location-Vector((0,1.38,0))).normalized()
    side=Vector((0,1,0)).cross(back).normalized()
    cam.rotation_euler=Matrix((side,back.cross(side),back)).transposed().to_euler()
    if form=='ember':cam.location.y+=.044
    glow={'aegis':(1,.62,.11),'kai':(.14,1,.89),'ember':(1,.2,.06),'volt':(.6,.27,1),'marin':(.13,.58,1)}[form]
    for pt,color,power,size in [((1,2.2,-1.6),(1,.86,.79),44,1.65),((-.88,1.56,-.7),(.53,.76,1),13,1.1),((-.4,2.1,.6),glow,74,.7),((1.25,1,.7),glow,52,.4)]:
        bpy.ops.object.light_add(type='AREA',location=pt)
        o=bpy.context.object
        o.data.energy=power
        o.data.color=color
        o.data.size=size
        aim(o)
    scene.render.image_settings.file_format='WEBP'
    scene.render.image_settings.quality=91
    scene.render.image_settings.color_mode='RGBA'
    scene.render.filepath=os.path.abspath('media/'+form+'.webp')
    bpy.ops.render.render(write_still=True)
