"""Local Guro 1-dong survey. Standard library only. No source files in the web build."""
import argparse
import base64
import csv
import hashlib
import html
import io
import json
import math
import re
import struct
import zipfile
import zlib
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHOP_URL = 'https://www.data.go.kr/data/15083033/fileData.do'
DISTRICT_URL = 'https://github.com/vuski/admdongkor/tree/master/ver20261001'
LEGEND = {
    'unresolved': ('세부 용도 미상', '#dbdcd7'),
    'residential': ('주거 단지 공용부', '#d1dfd8'),
    'school': ('교육 부지', '#ecd79b'),
    'green': ('녹지·경작지', '#8dc19a'),
    'bank': ('하천 구역·습지', '#abd4cb'),
    'water': ('수면·저수지', '#73b7d4'),
    'rail': ('철도·차량기지', '#a59eb8'),
    'sport': ('운동장·교내 포장', '#dbc48b'),
    'corridor': ('도로 구역 잔여면', '#627887'),
    'junction': ('교차로', '#516678'),
    'parking': ('주차·단지 내 혼합면', '#8998af'),
    'bridge': ('교량·입체 교통', '#8499a2'),
    'walk': ('보도·보행 육교', '#ffedd0'),
    'island': ('안전지대', '#d2aea1'),
    'crossing': ('횡단보도', '#f9bc59'),
    'other': ('일반 건물·부속 구조', '#8c948e'),
    'housing': ('주거 건물', '#738c86'),
    'education': ('교육·연구 건물', '#c69852'),
    'shop': ('근린·판매·의료 건물', '#c46a51'),
    'auto': ('자동차 정비·세차 등', '#957162'),
    'garage': ('주차 구조물·출입구', '#48557c'),
    'utility': ('지하 환기구', '#716565'),
    'charging': ('충전·주유 시설', '#227788'),
    'stairs': ('계단·스탠드', '#845450'),
}
NGII = {
    'A0010000':'corridor', 'A0033320':'walk', 'A0043325':'crossing', 'A0053326':'island',
    'A0063321':'walk', 'A0070000':'bridge', 'A0080000':'junction','A0090000':'bridge', 'A0100000':'bridge',
    'C0423365':'charging','C0470000':'utility',
    'A0160024':'rail','A0201222':'rail','C0390000':'stairs','C0430000':'parking',
    'D0010000':'green','E0010001':'bank','E0032111':'water','E0052114':'water','G0020000':'bank',
}
# Main structures identified from the saved multi-view review. Never choose a
# garage or small adjunct solely because it shares a street number.
REVIEWED = {
    '구일로4길 30': ('신영상가', 'ngii/376120316/N1A_B0010000/45', 'south/shinyeong-footprint'),
    '구일로4길 33': ('구일쇼핑 · 주공상가', 'ngii/376120316/N1A_B0010000/42', None),
    '구일로4길 29': ('포이스트 입점 건물', 'ngii/376120316/N1A_B0010000/52', None),
}
DATE = '2026-09-30'
DISTRICT = '1153052000'
PREFIX = '서울특별시 구로구 '
ORIGIN = (748.20765, 763.5115)


def read(p):
    return json.loads(p.read_bytes().decode('utf-8-sig'))


def write(p, data):
    p.write_text(json.dumps(data, ensure_ascii=False, separators=(',',':'),allow_nan=False),encoding='utf-8')


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()


def project(p, cs):
    return [(p[0]-cs['origin_lon_lat'][0])*cs['meters_per_degree_lon'],
            (p[1]-cs['origin_lon_lat'][1])*cs['meters_per_degree_lat']]


def local(p):
    return [round(p[0]-ORIGIN[0],3),round(ORIGIN[1]-p[1],3)]


def bounds(rings):
    ps = [p for ring in rings for p in ring]
    return (min(p[0] for p in ps),min(p[1] for p in ps),
            max(p[0] for p in ps),max(p[1] for p in ps))


def inside(x,y,rings):
    flag = False
    for ring in rings:
        for (a,b),(c,d) in zip(ring,ring[1:]+ring[:1]):
            if (b>y)!=(d>y) and x < a+(y-b)*(c-a)/(d-b):
                flag = not flag
    return flag


def surface(f):
    if f.get('structure')=='어린이보호구역':
        # This restriction overlaps carriageways, sidewalks and junctions.
        return None
    if f['layer']!='N1A_B0010000':
        return NGII.get(f['layer'][4:])
    annotation=(f.get('annotation') or '')+' '+(f.get('name') or '')
    if re.search('주차(장출입구|타워|빌딩|동|장입구|장진입)|기계식주차',annotation):
        return 'garage'
    if f.get('type') in ('무벽건물','가건물','공사중건물') or re.search('경비실|관리사무소|경로당|자전거보관',annotation):
        return 'other'
    if f.get('use')=='자동차관련시설':
        return 'auto'
    if f.get('use') in ('근린생활시설','의료시설','판매시설'):
        return 'shop'
    if f.get('type') in ('아파트','일반주택','연립주택') or f.get('use')=='주택':
        return 'housing'
    return 'education' if f.get('use')=='교육연구시설' else 'other'


def plan_layers(plan):
    for f in plan['features']:
        p=f['properties']
        g=p.get('local_geometry_m') or {}
        if g.get('type') not in ('MultiPolygon','Polygon'):
            continue
        land=p.get('osm_tags',{}).get('landuse')
        cls={'green':'green','water':'water','school':'school','rail_area':'rail'}.get(p['category'])
        if p['category']=='surface':
            cls='parking' if '주차' in (p.get('name') or '') else 'sport'
        if p['category']=='landuse':
            cls={'residential':'residential','railway':'rail','grass':'green','forest':'green'}.get(land)
        if not cls:
            continue
        for rings in (g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]):
            yield cls, f['id'], rings


class Grid:
    """Scan each metre at cell centre, even-odd rings including holes and disjoint parts."""
    def __init__(self, rings):
        left,bottom,right,top = bounds(rings)
        self.x,self.y=math.floor(left),math.floor(bottom)
        self.width,self.height=math.ceil(right)-self.x, math.ceil(top)-self.y
        self.size=self.height*self.width

    def spans(self, rings):
        crossings=defaultdict(list)
        for ring in rings:
            for (a,b),(c,d) in zip(ring,ring[1:]+ring[:1]):
                if d==b:
                    continue
                lo=max(self.y,math.ceil(min(b,d)-.5))
                hi=min(self.y+self.height,math.ceil(max(b,d)-.5))
                for j in range(lo,hi):
                    crossings[j].append(a+(j+.5-b)*(c-a)/(d-b))
        for j,values in crossings.items():
            values.sort()
            assert len(values)%2==0
            row=(self.height-1-j+self.y)*self.width
            for a,c in zip(values[::2],values[1::2]):
                x=max(0,math.ceil(a-self.x-.5))
                u=min(self.width,math.ceil(c-self.x-.5))
                if x<u:
                    yield row+x,row+u

    def paint(self,area,rings,code,mask=None):
        count=0
        for l,r in self.spans(rings):
            if mask is not None:
                count+=mask.count(1,l,r)
            area[l:r]=bytes([code])*(r-l)
        return count

    def mask(self,polygons):
        m=bytearray(self.size)
        for rings in polygons:
            self.paint(m,rings,1)
        return m

    def image(self,data):
        # Indexed PNG for an offline, north-up interactive map.
        def chunk(tag,body):
            return struct.pack('>I',len(body))+tag+body+struct.pack('>I',zlib.crc32(tag+body))
        palette=b'\xf5\xf6\xf3'+b''.join(bytes.fromhex(col[1:]) for _,col in LEGEND.values())
        header=struct.pack('>2I5B',self.width,self.height,8,3,0,0,0)
        lines=b''.join(b'\0'+data[i:i+self.width] for i in range(0,self.size,self.width))
        return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+chunk(b'PLTE',palette)+chunk(b'IDAT',zlib.compress(lines,9))+chunk(b'IEND',b'')

def classify(plan,areas,polys):
    government=[f['localRings'] for f in areas if f['layer']=='N1A_G0010000']
    grid=Grid([r for p in polys+government for r in p])
    mask=grid.mask(polys)
    official=grid.mask(government)
    old=grid.mask([[plan['metadata']['local_provisional_boundary_m']]])
    by_class=defaultdict(list)
    for k,fid,rings in plan_layers(plan):
        by_class[k].append((fid,rings,None))
    for f in areas:
        k=surface(f)
        if k:
            by_class[k].append((f['id'],f['localRings'],f))
    union=bytearray(a|b for a,b in zip(mask,official))
    result=bytearray(union)
    records=[]
    for index,kind in enumerate(LEGEND,1):
        for fid,rings,f in by_class[kind]:
            hit=grid.paint(result,rings,index,union)
            if hit:
                records.append({'id':fid,'category':kind,'coveredCells':hit,
                                'source': 'NGII 2025' if f else 'plan 2026',
                                'address':(f or {}).get('address') or '', 'ufid':(f or {}).get('ufid') or ''})
    for f in areas:
        if f.get('structure')=='어린이보호구역':
            hit=sum(union.count(1,l,r) for l,r in grid.spans(f['localRings']))
            if hit:
                records.append({'id':f['id'],'category':'schoolZoneOverlay','coveredCells':hit,
                                'source':'NGII 2025','ufid':f['ufid']})
    govmap=bytes(c if v else 0 for c,v in zip(result,official))
    result=bytes(c if v else 0 for c,v in zip(result,mask))
    official_counts=Counter(govmap)
    counts=Counter(result)
    metrics={k:counts[i] for i,k in enumerate(LEGEND,1)}
    assert sum(metrics.values())==sum(mask)
    info={'metres':1,'northWest':[grid.x,grid.y+grid.height],'width':grid.width,'height':grid.height,
          'areaCells':sum(mask),'govAreaCells':sum(official),
          'govAreas':{k:official_counts[i] for i,k in enumerate(LEGEND,1)},'ngii2025Disagree':sum(a!=b for a,b in zip(mask,official)),
          'priorDisagree':sum(a!=b for a,b in zip(mask,old)),'areas':metrics,
          'sourceFeatures':dict(Counter(r['category'] for r in records))}
    return grid.image(result),grid.image(govmap),info,records


def shops(zip_path,cs,polys,municipal):
    groups={}
    ids=set()
    ignored=Counter()
    west,south,east,north=bounds([r for p in polys for r in p])
    with zipfile.ZipFile(zip_path) as z:
        source,=[f for f in z.namelist() if '_서울_202609.csv' in f]
        with z.open(source) as raw:
            rows=csv.DictReader(io.TextIOWrapper(raw,encoding='utf-8-sig',newline=''))
            for r in rows:
                target=(r['행정동코드']==DISTRICT[:8] and r['시군구명']=='구로구')
                if not r['경도'] or not r['위도']:
                    if target:
                        raise ValueError('Missing store coordinates')
                    continue
                x,y=project((float(r['경도']),float(r['위도'])),cs)
                contained=west<=x<=east and south<=y<=north and any(inside(x,y,p) for p in polys)
                if not target:
                    if contained:
                        ignored[r['행정동명']+' · '+r['도로명주소'].removeprefix(PREFIX)]+=1
                    continue
                assert r['행정동명']=='구로1동' and r['상가업소번호'] not in ids
                ids.add(r['상가업소번호'])
                address=r['도로명주소'].removeprefix(PREFIX)
                code=r['건물관리번호']
                assert code and address
                g=groups.setdefault(code,{'id':code,'address':address,'name':r['건물명'],'shops':[],
                                         'points':Counter()})
                g['points'][round(x,3),round(y,3),contained,any(inside(x,y,p) for p in municipal)]+=1
                if g['address']!=address:
                    raise ValueError('Building ID has multiple addresses')
                raw_level=r['층정보'].strip()
                level='미기재'
                if raw_level=='지':
                    level='지하·단수 미상'
                elif raw_level.isdecimal() and 0<int(raw_level)<=60:
                    level=str(int(raw_level))+'층'
                elif raw_level:
                    level='원문 이상·보류'
                # Suppress any room-like identifiers embedded in a business label.
                name=' '.join(a.strip() for a in (r['상호명'],r['지점명']) if a.strip())
                name=re.sub(r'\d+동\s*\d{3,}호?', ' (호수 생략)',name)
                g['shops'].append({'id':r['상가업소번호'],'name':name,'sector':r['상권업종대분류명'],
                    'kind':r['상권업종소분류명'],'level':level})
    if not groups:
        raise ValueError('Empty district')
    # A mixed-use complex can have several versions of the same address
    # point. The most common one is a map label, never a shop doorway.
    for g in groups.values():
        points=g.pop('points')
        x,y,within,ngii=min(points,key=lambda p:(-points[p],p))
        g.update(x=x,y=y,within=within,ngii=ngii,pointCount=len(points),
                 spread=round(max(math.hypot(a-x,b-y) for a,b,_,_ in points),1),
                 outside=sum(n for p,n in points.items() if not p[2]),
                 outsideNGII=sum(n for p,n in points.items() if not p[3]))
    return sorted(groups.values(),key=lambda g:g['address']),dict(ignored)


def seam_pair(candidates):
    # Same address and use are not enough. Require two common, separated
    # survey vertices on separate sheets and consistent storey counts.
    if len(candidates)!=2:
        return False
    a,b=candidates
    if a['id'].split('/')[1]==b['id'].split('/')[1] or not a['floorCount'] or a['floorCount']!=b['floorCount']:
        return False
    common=[p for p in a['localRings'][0] if any(math.dist(p,q)<.12 for q in b['localRings'][0])]
    return any(math.dist(p,q)>1 for p in common for q in common)


def match(groups,areas,world):
    # Two separate associations. Business -> address via public building ID,
    # address -> footprint only if supported. A shared centroid is not a door.
    index=defaultdict(list)
    for f in areas:
        if f['layer']=='N1A_B0010000' and f.get('address'):
            index[f['address']].append(f)
    world_ids={f['id'] for f in world['features']}
    models={f['id']:f for f in world['features'] if f['kind'] in ('apartment','building','commercial')}
    for g in groups:
        addr=g['address']
        rows=index[addr]
        g['addressParts']=len(rows)
        vehicle=any(r['kind'].startswith('자동차 ') for r in g['shops'])
        def usable(f):
            if f['type'] in ('무벽건물','가건물','공사중건물') or surface(f)=='garage':
                return False
            txt=(f.get('annotation') or '')+(f.get('name') or '')
            if re.search(r'관리사무소|경비실|경로당|주차|보관소|기계실|정화조|유치원|화장실|어린이집',txt):
                return False
            # A small repair shop can occupy a whole low-rise structure.
            # Only relax the area threshold on a compatible use at this address.
            if vehicle and surface(f)=='auto':
                return True
            pts=f['localRings'][0]
            return abs(sum(x*v-y*u for (x,y),(u,v) in zip(pts,pts[1:]+pts[:1])))>=80
        eligible=[f for f in rows if usable(f)]
        retail=[f for f in eligible if surface(f)=='shop']
        auto=[f for f in eligible if vehicle and surface(f)=='auto']
        candidates=(retail+auto) or eligible
        g['status']='주소만'
        if addr in REVIEWED:
            name,fid,model=REVIEWED[addr]
            verified=next(f for f in candidates if f['id']==fid)
            candidates=[verified]
            g['name']=name
            g['status']='외관 대조'
        elif auto:
            g['status']='자동차시설 후보' if len(candidates)==1 else '복수 동·분할 검토'
        elif len(retail)==1:
            g['status']='상가동 후보'
        elif seam_pair(retail):
            g['status']='도엽 경계 후보'
        elif len(candidates)>1:
            g['status']='복수 동·분할 검토'
        elif candidates:
            g['status']='비상가 주소 검토'
        g['models']=[]
        g['matches']=[]
        for f in candidates:
            geom=f['localRings']
            x0,y0,x1,y1=bounds(geom)
            models_here=[]
            if f['id'] in world_ids:
                models_here=[f['id']]
            elif addr in REVIEWED and REVIEWED[addr][2]:
                models_here=[REVIEWED[addr][2]]
            else:
                # Screen existing game models by sampled footprint coverage.
                # This relation does not promote a tenant to confirmed occupancy.
                for mid,m in models.items():
                    if m.get('address') and m['address']!=addr:
                        continue
                    a,b,c,d=bounds(m['rings'])
                    if a>x1-ORIGIN[0] or c<x0-ORIGIN[0] or b>ORIGIN[1]-y0 or d<ORIGIN[1]-y1:
                        continue
                    samples=[(x0+(x1-x0)*i/12,y0+(y1-y0)*j/12) for i in range(1,12) for j in range(1,12)]
                    samples=[q for q in samples if inside(*q,geom)]
                    if samples and sum(inside(*local(q),m['rings']) for q in samples)>.65*len(samples):
                        models_here.append(mid)
            g['matches'].append({'id':f['id'],'ufid':f['ufid'],'game':models_here,'rings':geom,
                'floors':f.get('floorCount'),'type':f['use'] or f.get('type')})
            g['models'].extend(models_here)
        g['models']=sorted(set(g['models']))
        if g['status'] in ('외관 대조','상가동 후보','도엽 경계 후보','자동차시설 후보'):
            x,y,u,v=bounds([r for m in g['matches'] for r in m['rings']])
            g['anchor']=[(x+u)/2,(y+v)/2]
        else:
            g['anchor']=[g['x'],g['y']]
        def norm(s):
            return re.sub(r'[^0-9a-z가-힣]','',s.lower())
        notes=' '.join((f.get('annotation') or '')+' '+(f.get('name') or '') for f in candidates)
        for r in g['shops']:
            r['crossCheck']=''
            name=norm(r['name'])
            if len(name)>=4 and any(name in norm(t) for t in notes.split(',')):
                r['crossCheck']='수치지도 명칭 대조'
            if (addr,r['name']) in [('구일로4길 30','해솔온누리약국'),('구일로4길 33','뚱이떡볶이'),('구일로4길 29','포이스트')]:
                r['crossCheck']='추가 주소 대조'
        g['shops'].sort(key=lambda r:(int(r['level'][:-1]) if r['level'].endswith('층') else 0 if r['level'].startswith('지하') else 99,r['sector'],r['name']))

def publish_local(groups,info,out,image,govimage):
    # Offline only. No raw ZIP, shape files, personal contact columns or map imagery in web/.
    template=Path(__file__).with_name('district_inventory.html').read_text(encoding='utf-8-sig')
    obj={'places':groups,'survey':info,'images':[base64.b64encode(b).decode() for b in (image,govimage)]}
    safe=json.dumps(obj,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
    (out/'구로1동_지도.html').write_text(template.replace('__DATA__',safe),encoding='utf-8')
    seats=[r for g in groups for r in g['shops']]
    floors=Counter(r['level'] for r in seats)
    statuses=Counter(g['status'] for g in groups)
    multi=sum(g['pointCount']>1 for g in groups)
    codes=Counter(r['sector'] for r in seats)
    lines=['# 구로1동 공간 분류와 건물별 입점업체','',
        f"2026년 9월 30일 [소상공인시장진흥공단 상가정보]({SHOP_URL}) 서울 파일에서 행정동 코드 11530520에 해당하는 **{len(seats)}개 업소번호**를 **{len(groups)}개 건물관리번호**로 묶었습니다. 한 주소에 상가동과 여러 주거동이 함께 있을 수 있습니다. 현재 영업 여부, 점포 출입문과 호실은 별도 확인이 필요합니다.",
        '',f"층 정보는 {floors['미기재']}건이 비어 있고 {floors['지하·단수 미상']}건은 지하로만 기재돼 있습니다. {floors['원문 이상·보류']}건은 층 숫자가 비정상적이라 보류했습니다. 동·호수로 보이는 표기는 숨겼습니다. 같은 상호가 보여도 업소번호가 다르면 원본대로 보존했습니다.",'',
        f"한 주소에 좌표가 여러 개인 곳은 {multi}개입니다. 지도는 외관을 대조했거나 단일 건물 후보로 좁혔으면 건물 중심을, 그 밖에는 가장 자주 나온 주소 좌표를 표시합니다. 원본 좌표 중 게임 경계 밖은 {sum(g['outside'] for g in groups)}건입니다.",'',
        '## 건물 대조 결과','',
        '| 범위 | 주소 수 | 업소 기록 |','|---|---:|---:|']
    for key,num in statuses.items():
        lines.append(f"| {key} | {num} | {sum(len(g['shops']) for g in groups if g['status']==key)} |")
    lines += ['', '외관 대조는 기존 사진과 영업장 주소로 본관을 확인한 범위입니다. 상가동 후보는 같은 주소에서 좁은 부속물과 주차장 등을 제외하고 남은 상업용 건물입니다. 일반 후보는 면적 40㎡ 이상으로 좁혔습니다. 자동차 정비·세차업이 있는 주소는 관련 용도 건물도 면적과 관계없이 검토했습니다. 구일로2길 28은 벽이 있는 2층 자동차시설 한 곳이 후보입니다. 도엽 경계 후보는 서로 다른 도엽에서 같은 층수와 경계 꼭짓점을 공유합니다. 나머지는 개별 동 배정을 보류했습니다.',
        '', '업체 주소 추가 대조에 [해솔온누리약국](https://ijip.app/s/wezh4z29), [뚱이떡볶이](https://www.diningcode.com/profile.php?rid=k7f8kMCEb2hR), [포이스트](https://diningtalk.co.kr/s/xm1ezvpwxv)를 사용했습니다. 수치지도 명칭 대조는 건물 주기에 업체명 문자열이 있는 경우입니다. 두 경우 모두 게시일 이후의 변동 가능성이 있습니다.',
        '', ' · '.join(f'{k} {v}건' for k,v in codes.most_common()),'',
        '## 경계와 공간 용도','',
        f"기존 게임 경계와 [2026년 10월 행정동 자료]({DISTRICT_URL})는 같은 1m 격자에서 {info['priorDisagree']:,}칸 차이입니다. [국토지리정보원](https://map.ngii.go.kr/) 2025년 1대 1,000 수치지도 {info['sheets']}도엽의 구로제1동 면과 비교하면 {info['ngii2025Disagree']:,}칸에서 경계 포함 여부가 다릅니다. 서부샛길 822는 2026년 도형 밖에 좌표가 있지만 구로1동으로 등록돼 포함했습니다. 구일로 133의 구로2동 3건은 제외했습니다.",'',
        '공간은 [수치지형도 도형 분류표](https://www.codil.or.kr/filebank/original/RK/OTKCRK220813/OTKCRK220813.pdf?stream=T#page=382)에 맞춰 용도를 나눴습니다. WGS84 경위도를 동쪽과 북쪽이 양수인 로컬 미터 좌표로 바꿨습니다. 원점은 동경 126.868도, 북위 37.485도입니다. 게임의 X는 동쪽 좌표에서 748.20765m를 빼고, Z는 763.5115m에서 북쪽 좌표를 뺀 값입니다.','',
        '| 용도 | 게임 기준 ㎡ | NGII 기준 ㎡ |','|---|---:|---:|']
    for k,(title,_) in LEGEND.items():
        lines.append(f"| {title} | {info['areas'][k]:,} | {info['govAreas'][k]:,} |")
    lines += [f"| 합계 | {info['areaCells']:,} | {info['govAreaCells']:,} |",'',
        '격자 중심에 겹치는 도형 중 표의 아래쪽 항목을 우선 적용했습니다. 도로 구역 잔여면은 차도폭이나 차량 통행 가능 여부를 뜻하지 않습니다. 횡단보도는 수치지도 도형으로만 분류했고 어린이보호구역은 중첩 정보로 남겼습니다. 주차·단지 내 혼합면과 공용부는 [기존 평면도](guro1_plan_2d.geojson)의 관찰 및 [OpenStreetMap 기여자](https://www.openstreetmap.org/copyright) 자료를 포함합니다. 면적은 평면 추정치이며 미상 구역에는 통행 속성을 부여하지 않습니다.',
        '', '## 도로명주소별 목록','']
    def clean(s):
        return html.escape(s).replace('|','&#124;').replace('\n',' ')
    for g in groups:
        name=' · '+clean(g['name']) if g['name'] else ''
        lines += [f"### {g['address']}{name}",'',f"{len(g['shops'])}건 · {g['status']} · 건물관리번호 `{g['id']}`",'',
                  '| 상호·지점 | 업종 | 층 | 추가 대조 |','|---|---|---|---|']
        for r in g['shops']:
            lines.append('| '+' | '.join(clean(r[k]) or '—' for k in ['name','kind','level','crossCheck'])+' |')
        lines.append('')
    lines += ['## 재현 방법','',
        '로컬 work 폴더에 상가정보 원본 `sbiz202609.zip`과 행정동 원본 `korea-adm202610.geojson`을 둡니다. Python 3.11 이상과 기존 동네 지도, 국토지리정보원 원본 도엽이 있는 PC에서 실행합니다. `$sourceRoot`는 `ngii-import` 상위 폴더, `$proj4`는 기존 `ngii/public-proj4.js` 경로입니다.','',
        '```powershell','node tools/extract_ngii_commercial.mjs $sourceRoot $proj4 work/guil-areas.json --inventory',
        'python tools/build_district_inventory.py','```','',
        '생성된 `work/guro1/구로1동_지도.html`을 브라우저에서 열면 업체명, 건물명, 업종 또는 주소로 검색할 수 있습니다. CSV를 스프레드시트에서 가져올 때에는 긴 건물관리번호 열을 텍스트로 지정합니다.','',
        '결과는 `work/guro1`에 생성합니다. `inventory.json`에 건물·업소 연결 근거와 입력 해시, `source-index.json`에 도형별 원천 ID를 기록합니다. 원자료와 지도는 로컬에 보관합니다.','',
        f"상가정보 원본 SHA-256 `{info['hashes']['sbiz202609.zip']}`",'']
    (ROOT/'docs'/'구로1동_건물별_입점업체.md').write_text('\n'.join(lines),encoding='utf-8')

def csv_file(path, rows):
    def protect(v):
        return "'"+v if isinstance(v,str) and v.lstrip().startswith(('=','+','-','@')) else v
    with path.open('w',encoding='utf-8-sig',newline='') as f:
        wr=csv.writer(f)
        for row in rows:
            wr.writerow([protect(v) for v in row])


def inventory():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--work',default=ROOT/'work',type=Path)
    parser.add_argument('--out',default=ROOT/'work'/'guro1',type=Path)
    args=parser.parse_args()
    w=args.work
    out=args.out
    out.mkdir(parents=True,exist_ok=True)
    inputs=[w/'guil-areas.json',w/'korea-adm202610.geojson',w/'sbiz202609.zip',
            ROOT/'docs/guro1_plan_2d.geojson',ROOT/'web/assets/neighborhood.json']
    survey=read(inputs[0])
    plan=read(inputs[3])
    scene=read(inputs[4])
    cs=plan['metadata']['coordinate_system']
    assert survey['metadata']['coordinateSystem']==cs and tuple(scene['originLocalEN'])==ORIGIN
    assert survey['metadata']['layer']=='N1A'
    area=survey['features']
    gov=[f['localRings'] for f in area if f['layer']=='N1A_G0010000']
    assert gov
    district,=[f for f in read(inputs[1])['features'] if f['properties']['adm_cd2']==DISTRICT]
    assert district['properties']['adm_nm']==PREFIX+'구로1동'
    polys=[[[project(p,cs) for p in ring] for ring in poly] for poly in district['geometry']['coordinates']]
    image,govimage,info,records=classify(plan,area,polys)
    groups,excluded=shops(inputs[2],cs,polys,gov)
    match(groups,area,scene)
    info.update({'asOf':DATE,'district':district['properties']['adm_nm'],'sheets':len({s['tile'] for s in survey['metadata']['sheets']}),
      'shopCount':sum(len(g['shops']) for g in groups),'buildingIDs':len(groups),
      'spatialOnly':excluded, 'boundary':polys,'legend':LEGEND,'cs':cs,
      'hashes':{f.name:digest(f) for f in inputs}})
    print({k:v for k,v in info.items() if k not in ('hashes','boundary','cs','legend','sourceFeatures','govAreas')})
    print(Counter(g['status'] for g in groups), Counter(g['status'] for g in groups for r in g['shops']))
    print('coords outside',[(g['address'],g['within'],g['ngii']) for g in groups if not g['within'] or not g['ngii']])
    print('missing matches',[g['address'] for g in groups if not g['matches']])
    (out/'공간분류.png').write_bytes(image)
    (out/'공간분류_NGII.png').write_bytes(govimage)
    write(out/'inventory.json',{'survey':info,'places':groups})
    write(out/'source-index.json',records)
    rows=[['업소번호','상호·지점','업종','세부 업종','자료상 층','도로명주소','건물·단지명','건물관리번호','외곽선 판단','후보 도형 ID','웹 모델 후보','추가 대조','기준일']]
    for g in groups:
        for r in g['shops']:
            rows.append([r['id'],r['name'],r['sector'],r['kind'],r['level'],PREFIX+g['address'],g['name'],
                         g['id'],g['status'],' | '.join(m['id'] for m in g['matches']),' | '.join(g['models']),
                         r['crossCheck'],DATE])
    csv_file(out/'건물별_입점업체.csv',rows)
    return groups,info,out,image,govimage


if __name__=='__main__':
    publish_local(*inventory())
