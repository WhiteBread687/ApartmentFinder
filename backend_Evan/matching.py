"""Exact first, then classify candidates by earliest allowed relaxation level."""
from copy import deepcopy
from decimal import Decimal
from queries import candidates
from hierarchy import load_hierarchies
from search_policy import EXACT, LEVELS, MAX_ALTERNATIVES, WEIGHTS


def numeric_distance(requested, actual, maximum):
    return min(1.0, float(actual / (requested * Decimal(str(maximum))))) if requested else 0.0


def strict_match(unit, f):
    p = unit['property']

    for key in ('city', 'state', 'zip'):
        if f.get(key) is not None and f[key].casefold() != p[key].casefold():
            return False

    for key, field in [('min_beds', 'beds'), ('min_baths', 'baths')]:
        if f.get(key) is not None and (unit[field] is None or unit[field] < f[key]):
            return False

    if f.get('available_by') and (not unit['date_available'] or unit['date_available'] > f['available_by']):
        return False

    return True


def amenity_assignment(missing, unused, tree, max_distance):
    """Maximum bipartite matching; exact amenities are reserved.
    Current policy permits only distance 2 siblings, so all
    permitted substitutions cost .5.
    Each actual amenity can substitute for at most one requested amenity.
    """

    owner = {}

    def augment(wanted, seen):
        for actual in sorted(unused):
            d = tree.distance(wanted, actual)

            if actual in seen or d is None or not 0 < d <= max_distance:
                continue

            seen.add(actual)

            if actual not in owner or augment(owner[actual], seen):
                owner[actual] = wanted
                return True

        return False

    for wanted in missing:
        augment(wanted, set())

    return {wanted: actual for actual, wanted in owner.items()}


def evaluate(unit, criteria, level, hierarchy=None):
    f = criteria['filters']

    if not strict_match(unit, f):
        return None

    changes, distances = [], {}

    # Evaluate numerical preferences: rent and square footage.
    for key, field, weight, sign, allowed, maximum in (
        ('max_rent', 'monthly_rent', 'rent', 1,
         level.rent_overage, LEVELS[-1].rent_overage),

        ('min_square_feet', 'square_feet', 'area', -1,
         level.area_shortfall, LEVELS[-1].area_shortfall)
    ):
        if f.get(key) is None:
            continue

        if unit[field] is None:
            return None

        requested = Decimal(str(f[key]))
        actual = Decimal(str(unit[field]))

        diff = max(Decimal(0), sign * (actual - requested))

        if diff > requested * Decimal(str(allowed)):
            return None

        distances[weight] = numeric_distance(
            requested, diff, maximum
        )

        if diff:
            explanation = (
                f'${diff:,.2f} above your monthly budget.'
                if weight == 'rent'
                else f'{diff:g} square feet below your requested minimum.'
            )

            changes.append(dict(
                field=field,
                requested=f[key],
                actual=unit[field],
                explanation=explanation
            ))

    # Evaluate housing type using the TAH.
    wanted = f.get('housing_type_id')
    actual = unit['property']['housing_type']['type_id']

    if wanted is not None:
        distances['housing'] = 0.0

        if wanted != actual:
            if not level.housing_distance or hierarchy is None:
                return None

            d = hierarchy.housing.distance(wanted, actual)

            if d is None or d > level.housing_distance:
                return None

            distances['housing'] = min(1.0, d / 2)

            changes.append(dict(
                field='housing_type_id',
                requested=wanted,
                actual=actual,
                explanation=(
                    f'{hierarchy.housing.name(actual)} instead of '
                    f'{hierarchy.housing.name(wanted)}.'
                )
            ))

    # Evaluate requested amenities.
    wanted_ids = f['amenity_ids']

    if wanted_ids:
        available = {
            a['amenity_id'] for a in unit['amenities']
        }

        missing = [
            x for x in wanted_ids if x not in available
        ]

        # Pet policy and accessibility cannot be relaxed.
        strict_amenities = {9, 10}

        if strict_amenities.intersection(missing):
            return None

        # Exact searches cannot contain missing amenities.
        if missing and not level.number:
            return None

        # Attempt to substitute missing amenities using the TAH.
        assignments = (
            amenity_assignment(
                missing,
                available - set(wanted_ids),
                hierarchy.amenities,
                level.amenity_distance
            )
            if missing else {}
        )

        # Identify amenities that could not be substituted.
        absent = [
            x for x in missing if x not in assignments
        ]

        if len(absent) > level.missing_amenities:
            return None

        # Substituted amenities receive a smaller penalty
        # than completely missing amenities.
        distances['amenities'] = (
            .5 * len(assignments) + len(absent)
        ) / len(wanted_ids)

        # Generate explanations for relaxed amenities.
        for wanted in missing:
            actual = assignments.get(wanted)

            explanation = (
                f'{hierarchy.amenities.name(actual)} instead of '
                f'{hierarchy.amenities.name(wanted)}.'
                if actual is not None
                else f'{hierarchy.amenities.name(wanted)} is not listed for this apartment.'
            )

            changes.append(dict(
                field='amenity_ids',
                requested=wanted,
                actual=actual,
                kind='substitution' if actual is not None else 'missing',
                explanation=explanation
            ))

    # Calculate the normalized weighted distance score.
    total_weight = sum(
        WEIGHTS[k] for k in distances
    )

    score = (
        sum(WEIGHTS[k] * v for k, v in distances.items())
        / total_weight
        if total_weight else 0.0
    )

    # Preserve the original apartment data.
    out = deepcopy(unit)

    out['match'] = dict(
        is_exact=not changes,
        relaxation_level=level.number,
        distance_score=round(score, 6),
        relaxations=changes
    )

    return out


def rank(unit):
    """Rank by relaxation level, distance, rent, and unit ID."""

    return (
        unit['match']['relaxation_level'],
        unit['match']['distance_score'],
        unit['monthly_rent'],
        unit['unit_id']
    )


def search(criteria):
    """Return exact matches followed by ranked close matches."""

    # Retrieve and evaluate exact candidates.
    exact = [
        match
        for unit in candidates(criteria, EXACT)
        if (match := evaluate(unit, criteria, EXACT)) is not None
    ]

    # Sort exact matches.
    exact = sorted(exact, key=rank)

    # Track exact match IDs to prevent duplicate results.
    exact_ids = {
        unit['unit_id'] for unit in exact
    }

    # Load the type abstraction hierarchies.
    hierarchy = load_hierarchies()
    hierarchy.check_requested(criteria['filters'])

    # Retrieve candidates within the maximum permitted relaxation.
    expanded = candidates(criteria, LEVELS[-1])

    alternatives = {}

    # Evaluate close matches.
    for unit in expanded:

        # Skip apartments that are already exact matches.
        if unit['unit_id'] in exact_ids:
            continue

        # Find the earliest relaxation level the apartment satisfies.
        for level in LEVELS:
            match = evaluate(
                unit,
                criteria,
                level,
                hierarchy
            )

            if match is not None:
                if not match['match']['is_exact']:
                    if (
                        unit['unit_id'] not in alternatives
                        or rank(match) < rank(
                            alternatives[unit['unit_id']]
                        )
                    ):
                        alternatives[unit['unit_id']] = match

                break

    # Rank close matches and apply the maximum alternative limit.
    close_matches = sorted(
        alternatives.values(),
        key=rank
    )[:MAX_ALTERNATIVES]

    # Return exact matches first, followed by close matches.
    return exact + close_matches