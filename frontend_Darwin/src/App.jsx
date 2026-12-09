import { useState, useEffect } from 'react'
import './App.css'

const AMENITY_OPTIONS = [
  { id: 1, name: 'In-unit laundry', group: 'Laundry' },
  { id: 2, name: 'Shared on-site laundry', group: 'Laundry' },
  { id: 3, name: 'Dishwasher', group: 'Kitchen' }
]

const HOUSING_TYPES = [
  { id: '', name: 'Any Type' },
  { id: '1', name: 'Apartment' },
  { id: '2', name: 'Duplex' }
]

const PRESETS = [
  {
    id: 'exact',
    label: '2-Bed Under $1,300',
    values: {
      city: 'Moscow',
      state: 'ID',
      maxRent: '1300',
      minBeds: '2',
      minSqft: '800',
      amenityIds: [],
      relaxEnabled: false,
      rentOverage: '0',
      sqftShortfall: '0',
      allowRelatedHousing: false,
      allowRelatedAmenities: false
    }
  },
  {
    id: 'rent',
    label: 'Flexible Budget',
    values: {
      city: 'Moscow',
      state: 'ID',
      maxRent: '1200',
      minBeds: '2',
      minSqft: '',
      amenityIds: [],
      relaxEnabled: true,
      rentOverage: '200',
      sqftShortfall: '0',
      allowRelatedHousing: false,
      allowRelatedAmenities: false
    }
  },
  {
    id: 'tah',
    label: 'Flexible Laundry',
    values: {
      city: 'Moscow',
      state: 'ID',
      maxRent: '1250',
      minBeds: '2',
      minSqft: '',
      amenityIds: [1, 3],
      relaxEnabled: true,
      rentOverage: '0',
      sqftShortfall: '0',
      allowRelatedHousing: false,
      allowRelatedAmenities: true
    }
  },
  {
    id: 'combined',
    label: 'Best Nearby Matches',
    values: {
      city: 'Moscow',
      state: 'ID',
      maxRent: '1200',
      minBeds: '2',
      minSqft: '800',
      amenityIds: [1, 3],
      relaxEnabled: true,
      rentOverage: '200',
      sqftShortfall: '100',
      allowRelatedHousing: false,
      allowRelatedAmenities: true
    }
  }
]

function formatCloseMatchReason(rel) {
  if (rel.field === 'monthly_rent') {
    const diff = rel.actual - rel.requested
    return `$${diff} over your $${rel.requested}/mo budget ($${rel.actual}/mo)`
  }
  if (rel.field === 'square_feet') {
    const diff = rel.requested - rel.actual
    return `${diff} sq ft smaller than your ${rel.requested} sq ft minimum (${rel.actual} sq ft)`
  }
  if (rel.field === 'housing_type_id') {
    return 'Similar home type to what you selected'
  }
  if (rel.field === 'amenity_ids') {
    return 'Includes a similar amenity (e.g. shared on-site laundry instead of in-unit)'
  }
  return rel.explanation
}

function App() {
  const [activePreset, setActivePreset] = useState('combined')

  // Search filters
  const [city, setCity] = useState('Moscow')
  const [state, setState] = useState('ID')
  const [zip, setZip] = useState('')
  const [housingTypeId, setHousingTypeId] = useState('')
  const [maxRent, setMaxRent] = useState('1200')
  const [minBeds, setMinBeds] = useState('2')
  const [minBaths, setMinBaths] = useState('')
  const [minSqft, setMinSqft] = useState('800')
  const [availableBy, setAvailableBy] = useState('')
  const [amenityIds, setAmenityIds] = useState([1, 3])

  // Flexible search options
  const [relaxEnabled, setRelaxEnabled] = useState(true)
  const [rentOverage, setRentOverage] = useState('200')
  const [sqftShortfall, setSqftShortfall] = useState('100')
  const [allowRelatedHousing, setAllowRelatedHousing] = useState(false)
  const [allowRelatedAmenities, setAllowRelatedAmenities] = useState(true)
  const [limit, setLimit] = useState('10')

  // Results state
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  function toggleAmenity(id) {
    setActivePreset(null)
    setAmenityIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    )
  }

  function applyPreset(preset) {
    const v = preset.values
    setActivePreset(preset.id)
    setCity(v.city ?? '')
    setState(v.state ?? '')
    setZip(v.zip ?? '')
    setHousingTypeId(v.housingTypeId ?? '')
    setMaxRent(v.maxRent ?? '')
    setMinBeds(v.minBeds ?? '')
    setMinBaths(v.minBaths ?? '')
    setMinSqft(v.minSqft ?? '')
    setAvailableBy(v.availableBy ?? '')
    setAmenityIds(v.amenityIds ?? [])
    setRelaxEnabled(v.relaxEnabled ?? false)
    setRentOverage(v.rentOverage ?? '0')
    setSqftShortfall(v.sqftShortfall ?? '0')
    setAllowRelatedHousing(v.allowRelatedHousing ?? false)
    setAllowRelatedAmenities(v.allowRelatedAmenities ?? false)
    setLimit('10')
  }

  // Live search whenever any filter or flexible option changes
  useEffect(() => {
    const controller = new AbortController()

    const timer = setTimeout(async () => {
      setLoading(true)
      setError('')

      const filters = {
        city: city.trim() ? city.trim() : null,
        state: state.trim() ? state.trim() : null,
        zip: zip.trim() ? zip.trim() : null,
        housing_type_id: housingTypeId ? parseInt(housingTypeId, 10) : null,
        max_rent: maxRent !== '' ? Number(maxRent) : null,
        min_beds: minBeds !== '' ? parseInt(minBeds, 10) : null,
        min_baths: minBaths !== '' ? Number(minBaths) : null,
        min_square_feet: minSqft !== '' ? parseInt(minSqft, 10) : null,
        available_by: availableBy ? availableBy : null,
        amenity_ids: amenityIds
      }

      const relaxation = {
        enabled: relaxEnabled,
        rent_overage: rentOverage !== '' ? Number(rentOverage) : 0,
        square_feet_shortfall: sqftShortfall !== '' ? Number(sqftShortfall) : 0,
        allow_related_housing_types: allowRelatedHousing,
        allow_related_amenities: allowRelatedAmenities
      }

      const parsedLimit = limit !== '' ? parseInt(limit, 10) : 10

      try {
        const res = await fetch('/api/apartments/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filters, relaxation, limit: parsedLimit }),
          signal: controller.signal
        })
        const json = await res.json()
        if (!res.ok) {
          setError(json.error ? json.error.message : 'Something went wrong with your search.')
          setData(null)
        } else {
          setData(json)
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError('Unable to reach the apartment listings right now. Please try again.')
          setData(null)
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }, 250)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [
    city,
    state,
    zip,
    housingTypeId,
    maxRent,
    minBeds,
    minBaths,
    minSqft,
    availableBy,
    amenityIds,
    relaxEnabled,
    rentOverage,
    sqftShortfall,
    allowRelatedHousing,
    allowRelatedAmenities,
    limit
  ])

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <div className="brand-badge">SB</div>
          <div>
            <h1>SmartBase Apartment Finder</h1>
            <p className="subtitle">
              Find your next home — with smart close matches when exact listings aren&apos;t available
            </p>
          </div>
        </div>
      </header>

      <div className="presets-bar">
        <span className="presets-label">Popular Searches</span>
        <div className="presets-group">
          {PRESETS.map(p => (
            <button
              key={p.id}
              type="button"
              className={`preset-btn ${activePreset === p.id ? 'active' : ''}`}
              onClick={() => applyPreset(p)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="workspace-grid">
        {/* Left colum */}
        <form onSubmit={e => e.preventDefault()} className="controls-column">
          <div className="panel">
            <div className="panel-title-row">
              <h2>Search Filters</h2>
              <span className="panel-tag">Your Wishlist</span>
            </div>

            <div className="input-grid">
              <div className="field">
                <label>City</label>
                <input value={city} onChange={e => setCity(e.target.value)} placeholder="Moscow" />
              </div>
              <div className="field">
                <label>State</label>
                <input
                  value={state}
                  maxLength={2}
                  onChange={e =>
                    setState(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2))
                  }
                  placeholder="ID"
                />
              </div>
              <div className="field">
                <label>Zip Code</label>
                <input
                  value={zip}
                  inputMode="numeric"
                  maxLength={5}
                  onChange={e =>
                    setZip(e.target.value.replace(/\D/g, '').slice(0, 5))
                  }
                  placeholder="83843"
                />
              </div>
              <div className="field">
                <label>Home Type</label>
                <select value={housingTypeId} onChange={e => setHousingTypeId(e.target.value)}>
                  {HOUSING_TYPES.map(ht => (
                    <option key={ht.id} value={ht.id}>
                      {ht.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Max Rent ($)</label>
                <input
                  type="number"
                  min="1"
                  value={maxRent}
                  onChange={e => setMaxRent(e.target.value)}
                  placeholder="1200"
                />
              </div>
              <div className="field">
                <label>Min Beds</label>
                <input
                  type="number"
                  min="0"
                  value={minBeds}
                  onChange={e => setMinBeds(e.target.value)}
                  placeholder="2"
                />
              </div>
              <div className="field">
                <label>Min Baths</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={minBaths}
                  onChange={e => setMinBaths(e.target.value)}
                  placeholder="1"
                />
              </div>
              <div className="field">
                <label>Min Size (SqFt)</label>
                <input
                  type="number"
                  min="0"
                  value={minSqft}
                  onChange={e => setMinSqft(e.target.value)}
                  placeholder="800"
                />
              </div>
              <div className="field">
                <label>Move-in By</label>
                <input
                  type="date"
                  value={availableBy}
                  onChange={e => setAvailableBy(e.target.value)}
                />
              </div>
            </div>

            <div className="chip-section">
              <span className="field-section-label">Must-Have Amenities</span>
              <div className="chip-row">
                {AMENITY_OPTIONS.map(a => {
                  const selected = amenityIds.includes(a.id)
                  return (
                    <button
                      key={a.id}
                      type="button"
                      className={`toggle-chip ${selected ? 'selected' : ''}`}
                      onClick={() => toggleAmenity(a.id)}
                    >
                      <span className="chip-check">{selected ? '✓' : '+'}</span>
                      {a.name}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="panel relaxation-panel">
            <div className="panel-title-row">
              <div>
                <h2>Flexible Search</h2>
                <p className="panel-desc">Show close matches if no exact listings are found</p>
              </div>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={relaxEnabled}
                  onChange={e => setRelaxEnabled(e.target.checked)}
                />
                <span className="slider" />
              </label>
            </div>

            <div className={`relaxation-body ${!relaxEnabled ? 'disabled-area' : ''}`}>
              <div className="input-grid">
                <div className="field">
                  <label>Budget Flex (+$)</label>
                  <input
                    type="number"
                    min="0"
                    disabled={!relaxEnabled}
                    value={rentOverage}
                    onChange={e => setRentOverage(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Size Flex (-SqFt)</label>
                  <input
                    type="number"
                    min="0"
                    disabled={!relaxEnabled}
                    value={sqftShortfall}
                    onChange={e => setSqftShortfall(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Max Results</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={limit}
                    onChange={e => setLimit(e.target.value)}
                  />
                </div>
              </div>

              <div className="chip-section">
                <span className="field-section-label">Include Similar Options</span>
                <div className="chip-row">
                  <button
                    type="button"
                    disabled={!relaxEnabled}
                    className={`toggle-chip tah ${allowRelatedHousing ? 'selected' : ''}`}
                    onClick={() => setAllowRelatedHousing(prev => !prev)}
                  >
                    <span className="chip-check">{allowRelatedHousing ? '✓' : '+'}</span>
                    Similar Home Types (Apartment / Duplex)
                  </button>
                  <button
                    type="button"
                    disabled={!relaxEnabled}
                    className={`toggle-chip tah ${allowRelatedAmenities ? 'selected' : ''}`}
                    onClick={() => setAllowRelatedAmenities(prev => !prev)}
                  >
                    <span className="chip-check">{allowRelatedAmenities ? '✓' : '+'}</span>
                    Similar Amenities (In-unit / Shared Laundry)
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>

        {/* right colum */}
        <section className="results-column">
          {error && <div className="error-box">{error}</div>}

          {data && (
            <>
              <div className="summary-bar">
                <div>
                  <div className="summary-label">
                    Search Results {loading ? '• Updating...' : ''}
                  </div>
                  <div className="summary-message">
                    {data.summary.exact_count > 0
                      ? 'Exact matches found for your search.'
                      : data.summary.approximate_count > 0
                        ? 'No exact matches — showing the closest available homes.'
                        : 'No apartments matched your search.'}
                  </div>
                </div>
                <div className="summary-stats">
                  <div className="stat-box">
                    <span className="stat-val">{data.summary.returned_count}</span>
                    <span className="stat-name">Total</span>
                  </div>
                  <div className="stat-box exact">
                    <span className="stat-val">{data.summary.exact_count}</span>
                    <span className="stat-name">Exact</span>
                  </div>
                  <div className="stat-box approx">
                    <span className="stat-val">{data.summary.approximate_count}</span>
                    <span className="stat-name">Close</span>
                  </div>
                </div>
              </div>

              {data.results.length === 0 ? (
                <div className="empty-state">
                  <h3>No Apartments Found</h3>
                  <p>
                    Try turning on <strong>Flexible Search</strong> or widening your budget and size
                    preferences.
                  </p>
                </div>
              ) : (
                <div className="results-list">
                  {data.results.map(unit => {
                    const similarity = Math.max(
                      0,
                      Math.round((1 - unit.match.distance_score) * 100)
                    )
                    return (
                      <article
                        key={unit.unit_id}
                        className={`unit-card ${unit.match.is_exact ? 'card-exact' : 'card-relaxed'}`}
                      >
                        <div className="card-header">
                          <div>
                            <div className="card-badges">
                              <span
                                className={`match-badge ${
                                  unit.match.is_exact ? 'exact' : 'relaxed'
                                }`}
                              >
                                {unit.match.is_exact ? 'Exact Match' : 'Close Match'}
                              </span>
                              <span className="type-badge">
                                {unit.property.housing_type.type_name}
                              </span>
                            </div>
                            <h3>
                              {unit.property.address} — Unit {unit.unit_number}
                            </h3>
                            <p className="card-location">
                              {unit.property.city}, {unit.property.state} {unit.property.zip}
                            </p>
                          </div>

                          <div className="price-block">
                            <span className="price-amount">${unit.monthly_rent}</span>
                            <span className="price-unit">/month</span>
                          </div>
                        </div>

                        <div className="specs-grid">
                          <div className="spec-pill">
                            <span className="spec-label">Beds</span>
                            <strong>{unit.beds}</strong>
                          </div>
                          <div className="spec-pill">
                            <span className="spec-label">Baths</span>
                            <strong>{unit.baths}</strong>
                          </div>
                          <div className="spec-pill">
                            <span className="spec-label">Size</span>
                            <strong>{unit.square_feet} sq ft</strong>
                          </div>
                          <div className="spec-pill">
                            <span className="spec-label">Available</span>
                            <strong>{unit.date_available || 'Now'}</strong>
                          </div>
                        </div>

                        <div className="score-row">
                          <div className="score-meta">
                            <span>Match Score: <strong>{similarity}%</strong></span>
                          </div>
                          <div className="score-track">
                            <div
                              className={`score-fill ${unit.match.is_exact ? 'exact' : 'relaxed'}`}
                              style={{ width: `${similarity}%` }}
                            />
                          </div>
                        </div>

                        <div className="card-amenities">
                          {unit.amenities.length > 0 ? (
                            unit.amenities.map(a => (
                              <span key={a.amenity_id} className="amenity-tag">
                                {a.amenity_name}
                              </span>
                            ))
                          ) : (
                            <span className="muted-text">No listed amenities</span>
                          )}
                        </div>

                        {unit.match.relaxations && unit.match.relaxations.length > 0 && (
                          <div className="relaxation-notes">
                            <div className="notes-title">How this differs from your wishlist</div>
                            <ul>
                              {unit.match.relaxations.map((rel, idx) => (
                                <li key={idx}>{formatCloseMatchReason(rel)}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </article>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}

export default App