"""Server-owned cumulative search bounds and normalized scoring weights."""
from dataclasses import dataclass

MAX_ALTERNATIVES = 10

@dataclass(frozen=True)
class Level:
    number: int
    rent_overage: float
    area_shortfall: float
    amenity_distance: int
    housing_distance: int
    missing_amenities: int

EXACT = Level(0, 0, 0, 0, 0, 0)
LEVELS = (
    Level(1, .05, .05, 2, 0, 0),
    Level(2, .10, .10, 2, 2, 0),
    Level(3, .20, .15, 2, 2, 1),
    Level(4, .30, .25, 2, 2, 2),
)
WEIGHTS = dict(rent=.40, area=.20, amenities=.25, housing=.15)
# Fixed across levels: one related substitution costs .5; missing costs 1.
