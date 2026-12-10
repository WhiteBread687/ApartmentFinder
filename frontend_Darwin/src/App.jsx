import { useState, useEffect } from 'react'
import './App.css'

const AMENITY_OPTIONS = [
  { id: 1, name: 'In-unit laundry', group: 'Laundry' },
  { id: 2, name: 'Shared on-site laundry', group: 'Laundry' },
  { id: 3, name: 'Dishwasher', group: 'Kitchen' },
  { id: 4, name: 'Microwave', group: 'Kitchen' },
  { id: 5, name: 'Garbage disposal', group: 'Kitchen' },
  { id: 6, name: 'AC', group: 'Climate control' },
  { id: 7, name: 'Heating', group: 'Climate control' },
  { id: 8, name: 'Covered parking', group: 'Parking' },
  { id: 9, name: 'Pet friendly', group: 'Pet policy' },
  { id: 10, name: 'Wheelchair accessible', group: 'Accessibility' }
]

const HOUSING_TYPES = [
  { id: '', name: 'Any Type' },
  { id: '1', name: 'Apartment' },
  { id: '2', name: 'Duplex' }
]

function formatCloseMatchReason(rel) {
  return rel.explanation
}

function App() {
  // Search filters
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [zip, setZip] = useState('')
  const [housingTypeId, setHousingTypeId] = useState('')
  const [maxRent, setMaxRent] = useState('')
  const [minBeds, setMinBeds] = useState('')
  const [minBaths, setMinBaths] = useState('')
  const [minSqft, setMinSqft] = useState('')
  const [availableBy, setAvailableBy] = useState('')
  const [amenityIds, setAmenityIds] = useState([])

  // Results state
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [visibleCount, setVisibleCount] = useState(10)

  function toggleAmenity(id) {
    setAmenityIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    )
  }

  // Live search with automatic close-match fallback built in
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
        enabled: true,
        rent_overage: 250,
        square_feet_shortfall: 150,
        allow_related_housing_types: true,
        allow_related_amenities: true
      }

      try {
        const res = await fetch('/api/apartments/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filters, relaxation, limit: 10 }),
          signal: controller.signal
        })
        const json = await res.json()
        if (controller.signal.aborted) return
        if (!res.ok) {
          setError(json.error ? json.error.message : 'Something went wrong with your search.')
          setData(null)
        } else {
          setData(json)
          setVisibleCount(10)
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
    amenityIds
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

      <div className="workspace-grid">
        {/* Left column */}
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
                  placeholder="Any"
                />
              </div>
              <div className="field">
                <label>Min Beds</label>
                <input
                  type="number"
                  min="0"
                  value={minBeds}
                  onChange={e => setMinBeds(e.target.value)}
                  placeholder="Any"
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
                  placeholder="Any"
                />
              </div>
              <div className="field">
                <label>Min Size (SqFt)</label>
                <input
                  type="number"
                  min="0"
                  value={minSqft}
                  onChange={e => setMinSqft(e.target.value)}
                  placeholder="Any"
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
              <span className="field-section-label">Preferred Amenities</span>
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
        </form>

        {/* Right column */}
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
                    Try widening your budget, size, or location filters to see more available homes.
                  </p>
                </div>
              ) : (
                <div className="results-list">
                  {data.results.slice(0, visibleCount).map(unit => {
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

                  <div className="show-more-section" style={{ textAlign: 'center', padding: '16px 0' }}>
                    <p className="muted-text" aria-live="polite">
                      Showing {Math.min(visibleCount, data.results.length)} of {data.results.length} apartments
                    </p>
                    {visibleCount < data.results.length && (
                      <button
                        type="button"
                        className="show-more-btn"
                        disabled={loading}
                        onClick={() => setVisibleCount(prev => Math.min(prev + 10, data.results.length))}
                        style={{
                          padding: '12px 28px',
                          background: '#7c3aed',
                          color: '#fff',
                          border: '1px solid #8b5cf6',
                          borderRadius: '10px',
                          fontSize: '15px',
                          fontWeight: 600,
                          cursor: loading ? 'default' : 'pointer',
                          opacity: loading ? 0.6 : 1
                        }}
                      >
                        Show More Apartments
                      </button>
                    )}
                  </div>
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