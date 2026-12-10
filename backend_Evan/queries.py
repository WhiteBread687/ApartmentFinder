"""Retrieve candidates with strict SQL filters and server-owned numeric bounds."""
import json
from decimal import Decimal
from config import DATA_MODE, BASE_DIR
from db import connection
from search_policy import EXACT
from serializers import group_rows


def candidates(criteria, level=EXACT):
    f = criteria['filters']
    if DATA_MODE == 'demo':
        return json.loads((BASE_DIR / 'demo_units.json').read_text())
    if DATA_MODE != 'mysql':
        raise RuntimeError('DATA_MODE must be demo or mysql')
    clauses, values = [], []
    for key, col, op in [('city','p.City','='), ('state','p.State','='),
                         ('zip','p.Zip','='), ('min_beds','u.Beds','>='),
                         ('min_baths','u.Baths','>='), ('available_by','u.DateAvailable','<=')]:
        if f.get(key) is not None:
            clauses.append(f'{col} {op} %s')
            values.append(f[key])
    if f.get('max_rent') is not None:
        clauses.append('u.Rent <= %s')
        values.append(Decimal(str(f['max_rent'])) * (1 + Decimal(str(level.rent_overage))))
    if f.get('min_square_feet') is not None:
        clauses.append('u.SquareFeet >= %s')
        values.append(Decimal(str(f['min_square_feet'])) * (1 - Decimal(str(level.area_shortfall))))
    sql = '''SELECT u.UnitID,u.UnitNumber,u.Rent,u.Beds,u.Baths,u.SquareFeet,u.DateAvailable,
        p.PropertyID,p.Address,p.City,p.State,p.Zip,h.TypeID,h.TypeName,
        a.AmenityID,a.AmenityName,a.AmenityGroup
        FROM ApartmentUnit u JOIN Property p ON u.PropertyID=p.PropertyID
        JOIN HousingType h ON p.TypeID=h.TypeID
        LEFT JOIN UnitAmenity ua ON ua.UnitID=u.UnitID
        LEFT JOIN Amenity a ON a.AmenityID=ua.AmenityID'''
    if clauses:
        sql += ' WHERE ' + ' AND '.join(clauses)
    with connection() as conn:
        cursor = conn.cursor(dictionary=True)
        try:
            cursor.execute(sql, values)
            return group_rows(cursor.fetchall())
        finally:
            cursor.close()
