import bpy, math
from collections import defaultdict
bpy.ops.wm.open_mainfile(filepath='/home/user/pet_studio/work/Buddy_31_ossa_prova.blend')
rig=bpy.data.objects.get('Buddy - rig 31 ossa');bpy.context.view_layer.objects.active=rig;rig.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
def add(name,h,t):
 b=rig.data.edit_bones.new(name);b.head=h;b.tail=t;b.parent=rig.data.edit_bones['Head'];b.use_deform=True
add('Face_Jaw',(0.355,0,.182),(.405,0,.168))
add('Face_Lid_L',(.385,-.033,.237),(.40,-.033,.237))
add('Face_Lid_R',(.385,.033,.237),(.40,.033,.237))
add('Face_Ear_L',(.32,-.075,.238),(.32,-.095,.19))
add('Face_Ear_R',(.32,.075,.238),(.32,.095,.19))
bpy.ops.object.mode_set(mode='OBJECT')
for ob in [o for o in bpy.context.scene.objects if o.type=='MESH']:
 head=ob.vertex_groups.get('Head');
 if head is None:continue
 jaw=ob.vertex_groups.get('Face_Jaw') or ob.vertex_groups.new(name='Face_Jaw');ls=ob.vertex_groups.get('Face_Lid_L') or ob.vertex_groups.new(name='Face_Lid_L');rs=ob.vertex_groups.get('Face_Lid_R') or ob.vertex_groups.new(name='Face_Lid_R');le=ob.vertex_groups.get('Face_Ear_L') or ob.vertex_groups.new(name='Face_Ear_L');re=ob.vertex_groups.get('Face_Ear_R') or ob.vertex_groups.new(name='Face_Ear_R')
 if ob.name.startswith('Orecchio_S'):
  inds=list(range(len(ob.data.vertices)));head.remove(inds);le.add(inds,1,'REPLACE')
 elif ob.name.startswith('Orecchio_D'):
  inds=list(range(len(ob.data.vertices)));head.remove(inds);re.add(inds,1,'REPLACE')
 elif ob.name.startswith('Palpebra_'):
  inds=list(range(len(ob.data.vertices)));target=ls if sum(v.co.y for v in ob.data.vertices)<0 else rs;head.remove(inds);target.add(inds,1,'REPLACE')
 elif ob.name.startswith('Bocca_'):
  inds=list(range(len(ob.data.vertices)));head.remove(inds);jaw.add(inds,1,'REPLACE')
 elif ob.name in ('Testa','Testa_ciuffi'):
  buckets=defaultdict(list)
  for v in ob.data.vertices:
   x,y,z=v.co
   w=max(0,min(1,(x-.35)/.045))*max(0,min(1,(.192-z)/.025))*max(0,min(1,(.065-abs(y))/.02))*.8
   q=round(w*20)
   if q:buckets[q].append(v.index)
  for q,inds in buckets.items():jaw.add(inds,q/20,'REPLACE');head.add(inds,1-q/20,'REPLACE')
bpy.ops.wm.save_as_mainfile(filepath='/home/user/pet_studio/work/Buddy_viso_base.blend')
bpy.ops.export_scene.gltf(filepath='/home/user/pet_studio/nina_demo/assets/Buddy_viso_base.glb',export_format='GLB',export_animations=False)
print('BONES',len(rig.data.bones))
