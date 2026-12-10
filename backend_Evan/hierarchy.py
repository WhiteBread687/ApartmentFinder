"""Load two database-backed trees; demo mode uses an isolated fixture."""
from dataclasses import dataclass
from config import DATA_MODE
from db import connection
from validation import InvalidSearch

@dataclass(frozen=True)
class Node:
    parent: int | None
    name: str
    value: int | None = None

class Tree:
    def __init__(self, nodes):
        self.nodes = nodes
        self.leaves = {n.value: i for i, n in nodes.items() if n.value is not None}
        if len(self.leaves) != sum(n.value is not None for n in nodes.values()):
            raise ValueError('Duplicate hierarchy value')
        if sum(n.parent is None for n in nodes.values()) != 1:
            raise ValueError('Hierarchy must have exactly one root')
        for i, node in nodes.items():
            self.path(i)
            if node.value is not None and (node.parent is None or any(n.parent == i for n in nodes.values())):
                raise ValueError('Mapped values must be non-root leaves')

    def path(self, node):
        path = []
        while node is not None:
            if node in path or node not in self.nodes:
                raise ValueError('Invalid hierarchy: cycle or missing parent')
            path.append(node)
            node = self.nodes[node].parent
        return path

    def name(self, value):
        return self.nodes[self.leaves[value]].name if value in self.leaves else str(value)

    def distance(self, wanted, actual):
        if wanted == actual:
            return 0
        if wanted not in self.leaves or actual not in self.leaves:
            return None
        a, b = self.path(self.leaves[wanted]), self.path(self.leaves[actual])
        for i, ancestor in enumerate(a):
            if ancestor in b:
                # A common root alone never authorizes substitution.
                if self.nodes[ancestor].parent is None:
                    return None
                return i + b.index(ancestor)
        return None

@dataclass(frozen=True)
class Hierarchies:
    amenities: Tree
    housing: Tree

    def check_requested(self, filters):
        for value in filters['amenity_ids']:
            if value not in self.amenities.leaves:
                raise InvalidSearch('Unknown or unmapped amenity ID.', 'amenity_ids')
        value = filters.get('housing_type_id')
        if value is not None and value not in self.housing.leaves:
            raise InvalidSearch('Unknown or unmapped housing type ID.', 'housing_type_id')


def load_hierarchies():
    if DATA_MODE == 'demo':
        return Hierarchies(
            Tree({1: Node(None, 'Amenities'), 2: Node(1, 'Laundry'),
                  3: Node(1, 'Dishwashing'), 4: Node(2, 'In-unit laundry', 1),
                  5: Node(2, 'Shared on-site laundry', 2), 6: Node(3, 'Dishwasher', 3)}),
            Tree({1: Node(None, 'Residential housing'), 2: Node(1, 'Multi-unit housing'),
                  3: Node(2, 'Apartment', 1), 4: Node(2, 'Duplex', 2)}))
    if DATA_MODE != 'mysql':
        raise RuntimeError('DATA_MODE must be demo or mysql')
    with connection() as conn:
        cursor = conn.cursor(dictionary=True)
        try:
            def read(sql):
                cursor.execute(sql)
                return Tree({r['NodeID']: Node(r['ParentID'], r['NodeName'], r['ValueID'])
                             for r in cursor.fetchall()})
            return Hierarchies(
                read('SELECT NodeID, ParentID, NodeName, AmenityID AS ValueID FROM AmenityHierarchy'),
                read('SELECT NodeID, ParentID, NodeName, TypeID AS ValueID FROM HousingTypeHierarchy'))
        finally:
            cursor.close()
