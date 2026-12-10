"""Run from backend_Evan: python -m unittest -v test_backend"""
import os
os.environ['DATA_MODE'] = 'demo'
import unittest
from unittest.mock import patch
from copy import deepcopy
from app import app
from hierarchy import load_hierarchies, Tree, Node
from matching import search
from validation import validate
from queries import candidates

class SearchTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def request(self, filters, **extra):
        return self.client.post('/api/apartments/search', json=dict(filters=filters, **extra))

    def test_exact(self):
        with patch('matching.load_hierarchies', side_effect=AssertionError('TAH called on exact search')):
            r = self.request(dict(max_rent=1300,min_beds=2)).get_json()
        self.assertEqual([u['unit_id'] for u in r['results']], [1,2])
        self.assertEqual(r['summary']['match_type'], 'exact')
        self.assertTrue(all(u['match']['distance_score']==0 for u in r['results']))

    def test_automatic_and_legacy(self):
        f = dict(max_rent=1200,min_beds=2)
        a = self.request(f).get_json()
        b = self.request(f,relaxation={'enabled':False,'rent_overage':0},limit=1).get_json()
        self.assertEqual(a,b)
        self.assertEqual(a['summary']['match_type'],'approximate')
        self.assertEqual([u['unit_id'] for u in a['results']],[1,2,3])
        self.assertEqual([u['match']['relaxation_level'] for u in a['results']],[1,2,3])

    def test_hard_filters(self):
        for f in [dict(city='Pullman'),dict(state='WA'),dict(zip='00000'),dict(min_beds=4),dict(min_baths=2),dict(available_by='2026-01-01')]:
            self.assertEqual(self.request(f).get_json()['results'],[])

    def test_exact_prevents_relaxation(self):
        self.assertEqual(len(self.request(dict(max_rent=1250,min_beds=2)).get_json()['results']),1)

    def test_tah(self):
        r = self.request(dict(max_rent=1250,min_beds=2,amenity_ids=[1,3])).get_json()
        first = next(u for u in r['results'] if u['unit_id']==1)
        self.assertFalse(first['match']['is_exact'])
        self.assertEqual(first['match']['relaxations'][0]['kind'],'substitution')
        self.assertEqual(first['match']['relaxation_level'],1)

    def test_missing_amenity(self):
        r = self.request(dict(max_rent=1100,amenity_ids=[3],min_beds=1)).get_json()
        u = next(u for u in r['results'] if u['unit_id']==4)
        self.assertEqual(u['match']['relaxation_level'],3)
        self.assertEqual(u['match']['relaxations'][0]['kind'],'missing')
        self.assertIsNone(u['match']['relaxations'][0]['actual'])

    def test_hierarchy(self):
        h = load_hierarchies()
        self.assertEqual(h.amenities.distance(1,2),2)
        self.assertIsNone(h.amenities.distance(1,3))
        self.assertEqual(h.housing.distance(1,2),2)
        with self.assertRaises(ValueError):
            Tree({1:Node(None,'root'),2:Node(3,'a'),3:Node(2,'b')})

    def test_cap_and_exact_not_capped(self):
        base = candidates(validate({'filters':{}}))[0]
        units=[]
        for i in range(15):
            u=deepcopy(base); u.update(unit_id=i+1,monthly_rent=1201+i); units.append(u)
        with patch('matching.candidates',return_value=units):
            r=search(validate({'filters':{'max_rent':1200}}))
            self.assertEqual([u['unit_id'] for u in r],list(range(1,11)))
            self.assertEqual(len(search(validate({'filters':{'max_rent':1300}}))),15)

    def test_invalid(self):
        for f in [dict(max_rent=True),dict(max_rent=-1),dict(max_rent='1200'),dict(amenity_ids=False),dict(available_by='bad'),dict(typo=1),dict(amenity_ids=[999])]:
            self.assertEqual(self.request(f).status_code,400)

    def test_protocol(self):
        self.assertEqual(self.client.post('/api/apartments/search',data='bad',content_type='application/json').status_code,400)
        self.assertEqual(self.client.post('/api/apartments/search',data='bad').status_code,415)
        self.assertEqual(self.client.post('/api/apartments/search',json=[]).status_code,400)

if __name__=='__main__': unittest.main()
