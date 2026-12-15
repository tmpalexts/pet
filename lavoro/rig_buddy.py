import bpy, math
from collections import defaultdict
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/home/user/pet_studio/nina_demo/assets/Buddy.glb')
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
arm=bpy.data.armatures.new('Buddy scheletro prova');rig=bpy.data.objects.new('Buddy rig sperimentale',arm);bpy.context.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig;rig.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
def bone(name,h,t,parent=None):
 b=arm.edit_bones.new(name);b.head=h;b.tail=t
 if parent:b.parent=arm.edit_bones[parent]
 return b
bone('Corpo',(0.14,0,0.13),(0.23,0,0.13));bone('Testa',(0.27,0,0.19),(0.35,0,0.23),'Corpo')
for front,x in [('Ant',.245),('Post',.075)]:
 for side,y in [('S',-.045),('D',.045)]:
  name=f'{front}_{side}'
  bone(name,(x,y,.12),(x,y,.062),'Corpo')
  bone(name+'_low',(x,y,.062),(x,y,.023),name)
bpy.ops.object.mode_set(mode='OBJECT')
# Quantised proximity weights for connected body; fur receives matching geometric rule.
for ob in meshes:
 names=['Corpo','Testa','Ant_S','Ant_D','Post_S','Post_D','Ant_S_low','Ant_D_low','Post_S_low','Post_D_low'];groups={n:ob.vertex_groups.new(name=n) for n in names}; buckets=defaultdict(list)
 if ob.name not in ('Corpo','Corpo_ciuffi'):
  name='Corpo' if ob.name in ['Collare','Anello','Medaglietta','Bordo','Zampa_c','Zampa_d0','Zampa_d1','Zampa_d2','Zampa_d3'] else 'Testa'
  for v in ob.data.vertices:buckets[(name,20)].append(v.index)
 else:
  for v in ob.data.vertices:
   x,y,z=v.co; nearf=math.exp(-((x-.245)/.055)**2); nearb=math.exp(-((x-.075)/.055)**2); low=max(0,min(1,(.145-z)/.075)); lr=max(0,min(1,(abs(y)-.008)/.027)); amount=min(.94,low*max(nearf,nearb)*lr); n=('Ant_' if nearf>nearb else 'Post_')+('D' if y>=0 else 'S');q=round(amount*20)
   if q:
    lower=max(0,min(1,(.080-z)/.045))
    ql=round(q*lower);qu=q-ql
    if qu:buckets[(n,qu)].append(v.index)
    if ql:buckets[(n+'_low',ql)].append(v.index)
   if q<20:buckets[('Corpo',20-q)].append(v.index)
 for (name,q),idx in buckets.items(): groups[name].add(idx,q/20,'REPLACE')
 m=ob.modifiers.new('Scheletro Buddy prova','ARMATURE');m.object=rig;ob.parent=rig
# A small library of skeletal blockouts; these are not final anatomical animation.
limbs=['Ant_S','Ant_D','Post_S','Post_D']
for p in rig.pose.bones: p.rotation_mode='XYZ'
for clip in ['Riposo','Camminata','Corsa','Salto','Gira','Sedersi','Abbassarsi']:
 rig.animation_data_clear();rig.animation_data_create();rig.animation_data.action=bpy.data.actions.new(clip+' - prova scheletrica')
 for frame in [1,7,13,19,25]:
  u=(frame-1)/24; wave=math.sin(u*2*math.pi); arch=math.sin(u*math.pi)**2
  for p in rig.pose.bones:
   p.rotation_euler=(0,0,0);p.location=(0,0,0)
  root=rig.pose.bones['Corpo']
  if clip in ('Camminata','Corsa'):
   for n in limbs:
    phase=0 if n in ('Ant_S','Post_D') else math.pi
    rig.pose.bones[n].rotation_euler.z=(.23 if clip=='Camminata' else .40)*math.sin(u*2*math.pi+phase)
  elif clip=='Salto':
   root.location.y=arch*.035
   for n in limbs:rig.pose.bones[n].rotation_euler.z=(.16 if n.startswith('Ant') else -.13)*arch
  elif clip=='Gira': root.rotation_euler.x=wave*.12
  elif clip=='Sedersi':
   root.rotation_euler.y=.14*arch
   for n in ['Post_S','Post_D']:rig.pose.bones[n].rotation_euler.z=-.35*arch
  elif clip=='Abbassarsi':
   for n in limbs:rig.pose.bones[n].rotation_euler.z=(.24 if n.startswith('Ant') else -.24)*arch
  else: rig.pose.bones['Testa'].rotation_euler.z=wave*.025
  for p in rig.pose.bones:
   p.keyframe_insert(data_path='rotation_euler',frame=frame,group=p.name)
   if p.name=='Corpo':p.keyframe_insert(data_path='location',frame=frame,group=p.name)
 rig.animation_data.action.use_fake_user=True
bpy.context.scene.frame_start=1;bpy.context.scene.frame_end=25;bpy.context.scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath='/home/user/pet_studio/work/Buddy_rig_prova.blend')
bpy.ops.export_scene.gltf(filepath='/home/user/pet_studio/nina_demo/assets/Buddy_rig_prova.glb',export_format='GLB',export_animations=True,export_animation_mode='ACTIONS')
print('DONE')
