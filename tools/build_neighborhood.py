"""Build the neighborhood base from retained sources. Run with Blender's Python.
No source asset is overwritten. Triangle clipping retains mapped footprints/holes.
"""
import json, hashlib, math
from pathlib import Path
from collections import Counter
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from commercial_selection import select_commercial
from street_geometry import clean_ring, signed_area, clip_polygon_to_rect, horizontal_intervals, subtract_intervals

ROOT=Path(__file__).resolve().parents[1]
ORIGIN=(748.20765,763.5115)
SCOPE=(-760,-940,390,730) # east/south relative to preserved Shinyeong
PILOT=(-65,-55,55,55)
CHUNK=200

def load(path): return json.loads((ROOT/path).read_text(encoding='utf-8'))
def local(p):return [round(p[0]-ORIGIN[0],4),round(ORIGIN[1]-p[1],4)]
def polygons(g):
 if g.get('type')=='Polygon':return [g['coordinates']]
 if g.get('type')=='MultiPolygon':return g['coordinates']
 return []
def inside(p,ring):
 x,y=p;yes=False
 for a,b in zip(ring,ring[1:]+ring[:1]):
  if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:yes=not yes
 return yes

def triangles(ring):
 pts=clean_ring(ring)
 if signed_area(pts)<0:pts.reverse()
 for tri in tessellate_polygon([[Vector((x,z,0)) for x,z in pts]]):
  yield [pts[v] if isinstance(v,int) else (v.x,v.y) for v in tri]

def clipped(ring, exclude_pilot=False):
 # Clip individual convex triangles, never bridge a concave polygon's lobes.
 rects=[SCOPE]
 if exclude_pilot:
  a,b,c,d=SCOPE;l,t,r,bt=PILOT
  rects=[(a,b,l,d),(r,b,c,d),(l,b,r,t),(l,bt,r,d)]
 for tri in triangles(ring):
  for rect in rects:
   poly=clip_polygon_to_rect(tri,rect)
   for i in range(1,len(poly)-1):yield [poly[0],poly[i],poly[i+1]]

buffers={};features=[];skipped=[];source_counts=Counter()
def emit(kind, tri, height=0):
 xyz=[[p[0],height,p[1]] if len(p)==2 else p for p in tri]
 cx=sum(p[0] for p in xyz)/3;cz=sum(p[2] for p in xyz)/3
 key=f'{math.floor(cx/CHUNK)},{math.floor(cz/CHUNK)}/{kind}'
 buf=buffers.setdefault(key,{'kind':kind,'chunk':[math.floor(cx/CHUNK),math.floor(cz/CHUNK)],'positions':[]})
 # Explicit standard cross-product upward winding for right-handed mesh.
 a,b,c=xyz
 if len(tri[0])==2 and (b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])<0:b,c=c,b
 buf['positions'].extend(round(v,4) for p in [a,b,c] for v in p)
def flat(kind,ring,y=0,pilot=False):
 for tri in clipped(ring,pilot):emit(kind,tri,y)
def quad(kind,a,b,c,d):emit(kind,[a,b,c]);emit(kind,[a,c,d])

def building_shell(kind, ring, height, levels):
  commercial = kind == 'commercial'
  # Source observations preserve previously reviewed heights and identity.
  flat(kind,ring,height)
  pts=clean_ring(ring)
  if signed_area(pts)<0:pts.reverse()
  for a,b in zip(pts,pts[1:]+pts[:1]):
   ax,az=a;bx,bz=b;length=math.hypot(bx-ax,bz-az)
   quad(kind,[ax,0,az],[ax,height,az],[bx,height,bz],[bx,0,bz])
   if length<3:continue
   # Repeated windows are schematic facade rhythm, never surveyed openings.
   nx,nz=(bz-az)/length*.035,-(bx-ax)/length*.035
   if commercial:
    # Schematic street-level glazing and fascia, without inventing entrances or tenants.
    low,high=.3,min(2.5,height-.3)
    quad('shopfront',[ax+nx,low,az+nz],[ax+nx,high,az+nz],[bx+nx,high,bz+nz],[bx+nx,low,bz+nz])
    if height>3:
     quad('fascia',[ax+nx,2.55,az+nz],[ax+nx,2.95,az+nz],[bx+nx,2.95,bz+nz],[bx+nx,2.55,bz+nz])
   count=max(1,int(length/3.2));dx,dz=(bx-ax)/count,(bz-az)/count
   for floor in range(1 if commercial else 0,levels):
    for col in range(count):
     left,right=col+.25,col+.75;y=1+floor*height/levels;top=min(y+1.35,height-.25)
     quad('windows',[ax+dx*left+nx,y,az+dz*left+nz],[ax+dx*left+nx,top,az+dz*left+nz],[ax+dx*right+nx,top,az+dz*right+nz],[ax+dx*right+nx,y,az+dz*right+nz])

plan=load('docs/guro1_plan_2d.geojson');ngii=load('docs/reference/guil_ngii_road_surfaces.geojson')
observed={b['id']:b for b in load('docs/reference/guil_neighborhood_observations.json')['buildings']}
boundary=[local(p) for p in plan['metadata']['local_provisional_boundary_m']]
# NGII roads: source corridor is not labelled as measured carriageway width.
walk_candidates=[]
for f in ngii['features']:
 p=f['properties'];kind={'road_corridor':'road','walkway':'walkway'}.get(p.get('surfaceKind'))
 if not kind:continue
 for rings in polygons(p['local_geometry_m']):
  ring=[local(v) for v in rings[0]]
  if max(x for x,z in ring)<SCOPE[0] or min(x for x,z in ring)>SCOPE[2] or max(z for x,z in ring)<SCOPE[1] or min(z for x,z in ring)>SCOPE[3]:continue
  if len(rings)>1:skipped.append({'id':f['id'],'reason':'holes_require_review'});continue
  flat(kind,ring,.12 if kind=='walkway' else 0,True)
  features.append({'id':f['id'],'kind':kind,'rings':[ring],'source':'NGII 2025 1:1000','heightStatus':'temporary_flat_elevation'})
  source_counts[kind]+=1
  if kind=='walkway':
   for tri in clipped(ring,True):
    center=[sum(p[j] for p in tri)/3 for j in [0,1]]
    if inside(center,boundary):walk_candidates.append(center)

# Land context never supplies collision support. River remains non-traversable.
for f in plan['features']:
 p=f['properties'];cat=p['category'];g=p.get('local_geometry_m') or {};tags=p.get('osm_tags',{})
 if cat not in ['building','school','green','water','landuse','rail_area','surface']:continue
 if cat=='landuse' and tags.get('landuse') not in ['grass','forest','recreation_ground','railway','residential']:continue
 kind={'school':'school','green':'green','water':'water','landuse':'land','rail_area':'rail','surface':'paving'}.get(cat)
 for rings in polygons(g):
  ring=[local(v) for v in rings[0]]
  if len(ring)<3:continue
  center=[sum(v[j] for v in ring)/len(ring) for j in [0,1]]
  if cat!='building' and (max(v[0] for v in ring)<SCOPE[0] or min(v[0] for v in ring)>SCOPE[2] or max(v[1] for v in ring)<SCOPE[1] or min(v[1] for v in ring)>SCOPE[3]):continue
  if cat=='building' and not (SCOPE[0]<=center[0]<=SCOPE[2] and SCOPE[1]<=center[1]<=SCOPE[3]):continue
  if cat=='building' and f['id']=='south/shinyeong-footprint':
   source_counts['preservedLandmark']+=1;continue
  if len(rings)>1:
   if cat=='water':
    loops=[clean_ring([local(v) for v in r]) for r in rings]
    cuts=sorted(set([SCOPE[1],SCOPE[3]]+[v[1] for r in loops for v in r if SCOPE[1]<v[1]<SCOPE[3]]))
    for lo,hi in zip(cuts,cuts[1:]):
     if hi-lo<.00001:continue
     def intervals(z):
      spans=horizontal_intervals(loops[0],z)
      for hole in loops[1:]:spans=subtract_intervals(spans,horizontal_intervals(hole,z))
      return [(max(a,SCOPE[0]),min(b,SCOPE[2])) for a,b in spans if max(a,SCOPE[0])<min(b,SCOPE[2])]
     bottom,top=intervals(lo+1e-6),intervals(hi-1e-6)
     if len(bottom)!=len(top):raise ValueError('water strip topology changed')
     for (a,b),(c,d) in zip(bottom,top):
      emit('water',[[a,lo],[b,lo],[d,hi]],-.04);emit('water',[[a,lo],[d,hi],[c,hi]],-.04)
    features.append({'id':f['id'],'name':p.get('name'),'kind':'water','rings':[[local(v) for v in r] for r in rings]})
    continue
   skipped.append({'id':f['id'],'reason':'holes_require_review'});continue
  if cat!='building':
   flat(kind,ring,-.04 if kind=='water' else -.025,True)
   features.append({'id':f['id'],'name':p.get('name'),'kind':kind,'rings':[ring]});continue
  try:height=float(str(tags.get('height','')).replace('m','').strip());height_status='source_tag_not_field_verified'
  except ValueError:
   try:height=float(tags['building:levels'])*3; height_status='source_levels_times_temporary_3m'
   except (ValueError,KeyError,TypeError):height=9 if tags.get('building')!='apartments' else 30;height_status='unverified_massing_default'
  if f['id'] in observed:
   height=observed[f['id']]['height'];height_status=observed[f['id']]['heightStatus']
  height=max(3,min(height,120));levels=max(1,round(height/3))
  commercial = tags.get('building')=='commercial' or f['id']=='north/woosung-shop'
  kind='apartment' if tags.get('building')=='apartments' else 'commercial' if commercial else 'building'
  building_shell(kind,ring,height,levels)
  features.append({'id':f['id'],'name':p.get('name'),'kind':kind,'rings':[ring],'height':height,'heightStatus':height_status,'facadeStatus':'schematic_not_surveyed','useStatus':'source_commercial_or_observed_shop_building' if commercial else 'source_building_category','source':p.get('source')})
  source_counts[kind]+=1

# Supplemental footprints from the same 1:1,000 survey as the road surfaces.
commercial_input='docs/reference/guil_ngii_commercial_candidates.json'
survey=load(commercial_input)
if survey['metadata']['coordinateSystem'] != plan['metadata']['coordinate_system']:
 raise ValueError('NGII building coordinates do not match the plan')
landmark_feature=next(f for f in plan['features'] if f['id']=='south/shinyeong-footprint')
landmark=[local(p) for p in landmark_feature['properties']['local_geometry_m']['coordinates'][0]]
surface_rings=[(f['rings'][0], f['id']) for f in features if f['kind'] in ('road','walkway')]
# The detailed GLB already models No. 30 and its mechanical parking structures.
# The plan roof ring alone cannot identify every part of the same landmark.
added,commercial_audit,decisions=select_commercial(
 survey['features'],features,landmark,boundary,local,triangles,surface_rings,
 preserved_addresses={'구일로4길 30'})
known_addresses={'구일로4길 29':'포이스트 입점 건물', '구일로4길 33':'구일쇼핑 · 뚱이떡볶이 입점 건물'}
label_parts={address:max((item for item,ring in added if item['address']==address),
                         key=lambda item:decisions[item['id']]['areaM2'],default=None)
             for address in known_addresses}
for item,ring in added:
 address=item['address']
 label=known_addresses[address] if address in label_parts and label_parts[address]==item else None
 levels=item['floorCount'] or 1
 height=round(3.3*levels, 2)
 building_shell('commercial',ring,height,levels)
 features.append({'id':item['id'],'kind':'commercial','name':label,'rings':[ring],
                  'address':address,'height':height,'floorCount':item['floorCount'],
                  'heightStatus':'ngii_floors_times_assumed_3_3m' if item['floorCount'] else 'unverified_massing_default',
                  'facadeStatus':'schematic_not_surveyed','useStatus':'ngii_building_use',
                  'source':{'year':2025,'scale':'1:1000','layer':survey['metadata']['layer'],'ufid':item['ufid']},
                  'alignment':decisions[item['id']]})
 source_counts['commercial']+=1
print(json.dumps({'commercialAudit':commercial_audit,
                  'addressChecks':[{**{k:item[k] for k in ['id','address','floorCount']},**decisions.get(item['id'],{})}
                                   for item in survey['features'] if item['address'] in known_addresses]},
                 ensure_ascii=False))

# Retained OSM paths, a 2m symbolic strip only where an official surface is absent.
# Keep them as map lines in this pass, rather than fabricate connected ground.
paths=[]
for f in plan['features']:
 p=f['properties'];g=p.get('local_geometry_m') or {}
 if p['category'] not in ['path','road'] or g.get('type')!='LineString':continue
 line=[local(v) for v in g['coordinates']]
 paths.append({'id':f['id'],'name':p.get('name'),'kind':p['category'],'points':line,'widthStatus':'not_extruded_without_surface_evidence'})

landmarks=[('station','구일역 방향','relation/19442518'),('elementary','구일초 주변','way/250489312'),('middle','구일중 주변',None),('apartment114','주공 114동 주변','way/252997596'),('south','남측 주거지',None)]
def edge_distance(p,a,b):
 dx,dz=b[0]-a[0],b[1]-a[1];l=dx*dx+dz*dz
 t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l)) if l else 0
 return math.dist(p,[a[0]+dx*t,a[1]+dz*t])
walk_rings=[f['rings'][0] for f in features if f['kind']=='walkway']
solid_rings=[f['rings'][0] for f in features if f['kind'] in ['building','apartment','commercial']]
# Candidate must support the whole walking capsule, not only its centre.
walk_candidates=[p for p in walk_candidates if not (-65.7<p[0]<55.7 and -55.7<p[1]<55.7)
 and not any(inside(p,r) for r in solid_rings)
 and any(inside(p,r) and min(edge_distance(p,a,b) for a,b in zip(r,r[1:]+r[:1]))>.7 for r in walk_rings)]
nodes=[]
for id,name,sourceid in landmarks:
 match=next((f for f in plan['features'] if f['id']==sourceid),None)
 if id=='middle':match=next(f for f in plan['features'] if f['properties'].get('name')=='구일중학교')
 if match:
  ring=polygons(match['properties']['local_geometry_m'])[0][0];target=local([sum(v[j] for v in ring)/len(ring) for j in [0,1]])
 else:target=[-300,-300] if id=='middle' else [120,500]
 # Use generous triangle interiors; tests additionally verify each actual spawn footprint.
 pos=min(walk_candidates,key=lambda v:math.dist(v,target))
 nodes.append({'id':id,'name':name,'position':[round(pos[0],3),.12,round(pos[1],3)],'sourceId':match['id'] if match else None,'status':'mapped_walkway_near_landmark_not_verified_entrance'})

if all(label_parts.values()):
 # The preserved pilot waypoint already has verified in-game ground support.
 walk=load('web/assets/walk.json')
 start=next(p['position_m'] for p in walk['waypoints'] if p['id']=='opposite_sidewalk')
 nodes.append({'id':'guil4-commercial','name':'구일로4길 상가','position':start,
               'lookAt':[start[0]-15, start[1]+walk['eye_height_m'], start[2]],
               'sourceIds':[item['id'] for item in label_parts.values()],
               'status':'existing_pilot_sidewalk_viewpoint'})
sources=[{'path':f,'sha256':hashlib.sha256((ROOT/f).read_bytes()).hexdigest()} for f in ['docs/guro1_plan_2d.geojson','docs/reference/guil_ngii_road_surfaces.geojson','docs/reference/guil_neighborhood_observations.json',commercial_input]]
result={'schema':'guil.neighborhood.base.v1','coordinateSystem':'GLTF_METERS_X_EAST_Y_UP_Z_SOUTH_RIGHT_HANDED','originLocalEN':ORIGIN,'bounds':SCOPE,'boundary':boundary,'sources':sources,'features':features,'paths':paths,'nodes':nodes,'chunks':list(buffers.values()),'report':{'counts':dict(source_counts),'triangles':sum(len(b['positions'])//9 for b in buffers.values()),'chunks':len(buffers),'skipped':skipped,'commercialAudit':commercial_audit,'limitations':['Provisional administrative boundary retained; completeness unverified.','2025 NGII surfaces are not measured clear sidewalk widths.','Flat ground, building heights and repeated windows are provisional.','Source paths without surface geometry remain map lines, not traversable bridges.','No interiors, tenant allocation, entrances, NPC schedules or crosswalks are invented.']}}
output=ROOT/'web/assets/neighborhood.json';output.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print(json.dumps({'output':str(output),'bytes':output.stat().st_size,'report':result['report'],'nodes':nodes},ensure_ascii=False))
