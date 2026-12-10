"""Preserve frontend-compatible unit fields and report exact/approximate status."""
def group_rows(rows):
    units = {}
    for r in rows:
        uid = r['UnitID']
        if uid not in units:
            units[uid] = dict(unit_id=uid,unit_number=r['UnitNumber'],
                monthly_rent=float(r['Rent']),beds=r['Beds'],baths=float(r['Baths']),
                square_feet=r['SquareFeet'],date_available=r['DateAvailable'].isoformat() if r['DateAvailable'] else None,
                property=dict(property_id=r['PropertyID'],address=r['Address'],city=r['City'],state=r['State'],zip=r['Zip'],
                housing_type=dict(type_id=r['TypeID'],type_name=r['TypeName'])),amenities=[])
        if r['AmenityID'] is not None:
            a = dict(amenity_id=r['AmenityID'],amenity_name=r['AmenityName'],amenity_group=r['AmenityGroup'])
            if a not in units[uid]['amenities']:
                units[uid]['amenities'].append(a)
    return list(units.values())


def response(criteria, results):
    exact = sum(x['match']['is_exact'] for x in results)
    kind = 'exact' if exact else 'approximate' if results else 'none'
    message = {'exact':'Exact matches found.',
               'approximate':'No exact matches. Showing closest alternatives.',
               'none':'No suitable apartments found within permitted limits.'}[kind]
    return dict(search=criteria,summary=dict(match_type=kind,returned_count=len(results),
        exact_count=exact,approximate_count=len(results)-exact,message=message),results=results)
