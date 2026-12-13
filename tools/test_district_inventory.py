"""Regression checks for local classification and the 2026-09 inventory export."""
import csv
from collections import Counter
import unittest

from build_district_inventory import Grid, LEGEND, ROOT, classify, inside, read, seam_pair, surface


def box(a,b,c,d):
    return [[a,b],[c,b],[c,d],[a,d],[a,b]]


class SurveyTests(unittest.TestCase):
    def test_holes_edges_separate_parts_and_clipping(self):
        rings=[box(-1.5,-1,3.5,3),box(0,0,2,2),box(5,1,6,2)]
        g=Grid([box(-2,-1,6,3)])
        mask=g.mask([rings])
        for row in range(g.height):
            for col in range(g.width):
                self.assertEqual(mask[row*g.width+col],inside(
                    g.x+col+.5,g.y+g.height-row-.5,rings))
        self.assertEqual(sum(mask),17)
        self.assertEqual(g.mask([[box(-7,1,-3,8)]]),bytearray(g.size))

    def test_precedence_does_not_double_count(self):
        square=[box(0,0,5,4)]
        plan={'metadata':{'local_provisional_boundary_m':square[0]},'features':[]}
        features=[]
        for i,(key,rings) in enumerate([
                ('G0010000',[box(1,0,5,4)]),('A0010000',square),
                ('A0033320',[box(0,0,2,4)]),('A0043325',[box(1,0,5,1)])]):
            features.append({'id':str(i),'layer':'N1A_'+key,'localRings':rings})
        features.append(dict(features[1],structure='어린이보호구역',id='s',ufid='k'))
        _,_,data,log=classify(plan,features,[square])
        self.assertEqual(data['areas']['crossing'],4)
        self.assertEqual(data['areas']['walk'],7)
        self.assertEqual(data['areas']['corridor'],9)
        self.assertEqual(data['ngii2025Disagree'],4)
        self.assertEqual(data['priorDisagree'],0)
        self.assertEqual(sum(data['govAreas'].values()),16)
        self.assertEqual(log[-1]['category'],'schoolZoneOverlay')

    def test_building_parts(self):
        base={'layer':'N1A_B0010000','use':'근린생활시설','localRings':[box(0,0,5,8)],
              'id':'ngii/100/a','floorCount':2}
        self.assertEqual(surface(base),'shop')
        self.assertEqual(surface(dict(base,annotation='기계식주차장')),'garage')
        self.assertEqual(surface(dict(base,type='무벽건물')),'other')
        other=dict(base,id='ngii/101/b',localRings=[box(5,0,11,8)])
        self.assertTrue(seam_pair([base,other]))
        self.assertFalse(seam_pair([base,dict(other,floorCount=1)]))
        self.assertFalse(seam_pair([base,dict(other,id='ngii/100/b')]))
        self.assertFalse(seam_pair([base,dict(other,localRings=[box(5,8,11,12)])]))


OUT=ROOT/'work'/'guro1'


@unittest.skipUnless((OUT/'inventory.json').is_file(),'requires local survey results')
class PublishedSurveyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        data=read(OUT/'inventory.json')
        cls.meta=data['survey']
        cls.places=data['places']
        cls.rows=[r for g in cls.places for r in g['shops']]

    def test_ids_and_outputs(self):
        self.assertEqual(len({g['id'] for g in self.places}),33)
        self.assertEqual(len({g['address'] for g in self.places}),33)
        self.assertEqual(len({r['id'] for r in self.rows}),291)
        self.assertEqual(len(self.rows),291)
        with (OUT/'건물별_입점업체.csv').open(encoding='utf-8-sig',newline='') as fp:
            records=list(csv.DictReader(fp))
        self.assertEqual(Counter(r['업소번호'] for r in records),Counter(r['id'] for r in self.rows))
        self.assertTrue(all(len(r['건물관리번호'])==25 for r in records))
        md=(ROOT/'docs'/'구로1동_건물별_입점업체.md').read_text(encoding='utf-8')
        self.assertEqual(md.count('### '),33)
        self.assertNotRegex(md,r'\d+동\s*\d{3,}호')
        self.assertFalse(any('504층' in r['level'] for r in self.rows))

    def test_boundary_and_known_tenants(self):
        self.assertEqual(sum(self.meta['areas'].values()),1083291)
        self.assertEqual(sum(self.meta['govAreas'].values()),1007893)
        self.assertEqual(set(self.meta['areas']),set(LEGEND))
        self.assertEqual(self.meta['priorDisagree'],0)
        places={g['address']:g for g in self.places}
        main=places['구일로4길 30']
        self.assertEqual(len(main['shops']),25)
        self.assertEqual([m['id'].split('/')[-1] for m in main['matches']],['45'])
        self.assertTrue(all(g['matches'] for g in self.places))
        repair=places['구일로2길 28']
        self.assertEqual(repair['status'],'자동차시설 후보')
        self.assertEqual([m['id'].split('/')[-1] for m in repair['matches']],['177'])
        self.assertEqual(places['가마산로 91-30']['status'],'복수 동·분할 검토')
        self.assertEqual(places['서부샛길 822']['outside'],4)
        self.assertNotIn('구일로 133',places)
        for address,name in [('30','해솔온누리약국'),('33','뚱이떡볶이'),('29','포이스트')]:
            self.assertTrue(any(r['name']==name for r in places['구일로4길 '+address]['shops']))


if __name__=='__main__':
    unittest.main()
