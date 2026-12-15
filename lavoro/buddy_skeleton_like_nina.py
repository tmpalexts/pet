import bpy,math
from collections import defaultdict
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/home/user/google_drive/Nina.glb')
src=next(x for x in bpy.data.objects if x.type=='ARMATURE'); data=[]
for b in src.data.bones: data.append((b.name,b.parent.name if b.parent else None,tuple(b.head_local),tuple(b.tail_local),b.use_deform))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/home/user/pet_studio/nina_demo/assets/Buddy.glb')
meshes=[x for x in bpy.context.scene.objects if x.type=='MESH']
arm=bpy.data.armatures.new('Buddy - squeletro Nina');rig=bpy.data.objects.new('Buddy - rig 31 ossa',arm);bpy.context.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig;rig.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
def coord(v):return Vector((.34-.075*v[1],-.09*v[0],.145+.05*v[2]))
for name,parent,h,t,deform in data:
 b=arm.edit_bones.new(name);b.head=coord(h);b.tail=coord(t)
 if (b.tail-b.head).length<.001:b.tail.z+=.01
 b.use_deform=deform
for name,parent,h,t,deform in data:
 if parent:arm.edit_bones[name].parent=arm.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
for ob in meshes:
 groups={name:ob.vertex_groups.new(name=name) for name,*_ in data}; buckets=defaultdict(list)
 rigid='Head'
 if ob.name.startswith('Orecchio_S'):rigid='Ear.L'
 elif ob.name.startswith('Orecchio_D'):rigid='Ear.R'
 elif ob.name in ['Collare','Anello','Medaglietta','Bordo','Zampa_c','Zampa_d0','Zampa_d1','Zampa_d2','Zampa_d3']:rigid='Chest'
 if ob.name not in ('Corpo','Corpo_ciuffi'):
  buckets[(rigid,20)]=[v.index for v in ob.data.vertices]
 else:
  for v in ob.data.vertices:
   x,y,z=v.co
   front=math.exp(-((x-.245)/.055)**2);back=math.exp(-((x-.075)/.055)**2)
   low=max(0,min(1,(.15-z)/.075));side=max(0,min(1,(abs(y)-.008)/.027)); q=round(min(.95,low*max(front,back)*side)*20)
   if q:
    prefix='Front' if front>back else 'Hind';suffix='.L' if y<0 else '.R'
    foot=max(0,min(1,(.032-z)/.018));lower=max(0,min(1,(.085-z)/.040))*(1-foot)
    qf=round(q*foot);ql=round(q*lower);qu=max(0,q-qf-ql)
    for key,w in [(prefix+'Upper'+suffix,qu),(prefix+'Lower'+suffix,ql),(prefix+'Foot'+suffix,qf)]:
     if w:buckets[(key,w)].append(v.index)
   remainder=20-q
   if remainder:
    if x<.03 and z>.14: name='Tail1'
    elif x<.12:name='Pelvis'
    elif x<.20:name='Spine'
    else:name='Chest'
    buckets[(name,remainder)].append(v.index)
 for (name,w),inds in buckets.items():groups[name].add(inds,w/20,'REPLACE')
 ob.parent=rig;m=ob.modifiers.new('Skinning iniziale - da rifinire','ARMATURE');m.object=rig
bpy.ops.wm.save_as_mainfile(filepath='/home/user/pet_studio/work/Buddy_31_ossa_prova.blend')
bpy.ops.export_scene.gltf(filepath='/home/user/pet_studio/nina_demo/assets/Buddy_31_ossa_prova.glb',export_format='GLB',export_animations=False)
print('BONES',len(arm.bones), 'BONE_NAMES',','.join(x.name for x in arm.bones))
