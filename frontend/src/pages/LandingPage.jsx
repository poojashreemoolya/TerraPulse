import { useState } from 'react'
import { ArrowRight, Check, Leaf, Menu, X } from 'lucide-react'
import './LandingPage.css'
import heatIllustration from '../assets/heat-illustration.webp'
import floodIllustration from '../assets/flood-illustration.webp'
import airQualityIllustration from '../assets/air-quality-illustration.webp'
import communityReportsIllustration from '../assets/community-reports-illustration.webp'

const MODULES = [
  {
    id: 'heat',
    number: '01',
    eyebrow: 'Heat Intelligence',
    title: 'Know how hot your street will be, before the afternoon peaks.',
    body: 'Satellite land-surface temperature, tree canopy and hyperlocal weather are blended into a one-kilometre heat index — then translated into the moment you actually need to act.',
    points: [
      'Street-level heat index, refreshed with the latest weather',
      'Cooling centres and shaded walking routes nearby',
      'Risk breakdowns tuned to vulnerable residents',
    ],
    stats: [
      { value: '1 km', label: 'Grid resolution' },
      { value: '3 h', label: 'Refresh cadence' },
    ],
    cta: 'Explore heat intelligence',
    image: heatIllustration,
    alt: 'Illustration of a resident fanning themselves on a doorstep under a large sun, with a wilting potted plant beside them',
    tone: 'heat',
  },
  {
    id: 'flood',
    number: '02',
    eyebrow: 'Flood Intelligence',
    title: 'See water rising while there is still time to move.',
    body: 'A map-first flood view pairs rainfall outlooks with terrain detail, so you know which low-lying lanes, underpasses and homes are about to be at risk — not after the fact.',
    points: [
      'Rainfall outlooks on a live interactive map',
      'Low-lying street and underpass warnings',
      'Water bodies and drainage context in one view',
    ],
    stats: [
      { value: '48 h', label: 'Rainfall outlook' },
      { value: '10 m', label: 'Terrain detail' },
    ],
    cta: 'Explore flood intelligence',
    image: floodIllustration,
    alt: 'Illustration of a person wading through pale blue floodwater between houses, with a partially submerged car and floating furniture',
    tone: 'flood',
  },
  {
    id: 'air',
    number: '03',
    eyebrow: 'Air Quality Intelligence',
    title: 'Read the air between the sensors.',
    body: 'A calibrated blend of CAMS forecasts, pollutant readings and an interactive map gives you an honest air-quality picture for your block — with the standard you actually think in.',
    points: [
      'Block-level PM2.5, PM10, NO₂ and ozone',
      'US and European AQI standards, side by side',
      'Health guidance for the hours ahead',
    ],
    stats: [
      { value: '11 km', label: 'CAMS grid cell' },
      { value: '2', label: 'AQI standards' },
    ],
    cta: 'Explore air quality intelligence',
    image: airQualityIllustration,
    alt: 'Illustration of a person in a face mask walking past pastel apartment blocks under soft layers of haze',
    tone: 'air',
  },
  {
    id: 'reports',
    number: '04',
    eyebrow: 'Community Reports',
    title: 'The ground truth your models cannot generate.',
    body: 'Residents report flooding, heat stress and haze in seconds — with photos and a location. Every report is verified, geotagged and folded back into the intelligence layer, then surfaced on the dashboard.',
    points: [
      'Anonymous, photo-backed submissions',
      'Human verification before it shapes a forecast',
      'Neighbourhood feeds for local responders',
    ],
    stats: [
      { value: '5 min', label: 'To file a report' },
      { value: '24/7', label: 'Neighbourhood coverage' },
    ],
    cta: 'Read community reports',
    image: communityReportsIllustration,
    alt: 'Illustration of a resident photographing a flooded street with a phone, showing a map pin on the screen',
    tone: 'reports',
  },
]

const NAV_LINKS = [
  { id: 'heat', label: 'Heat' },
  { id: 'flood', label: 'Flood' },
  { id: 'air', label: 'Air Quality' },
  { id: 'reports', label: 'Community' },
]

const HERO_GALLERY = [
  { image: heatIllustration, alt: 'Heat intelligence illustration', tone: 'heat' },
  { image: floodIllustration, alt: 'Flood intelligence illustration', tone: 'flood' },
  { image: airQualityIllustration, alt: 'Air quality intelligence illustration', tone: 'air' },
  {
    image: communityReportsIllustration,
    alt: 'Community reports illustration',
    tone: 'reports',
  },
]

function Brand() {
  return (
    <span className="tp-brand">
      <span className="tp-brand__mark" aria-hidden="true">
        <Leaf className="tp-brand__icon" strokeWidth={2.2} />
      </span>
      <span className="tp-brand__text">
        <span className="tp-brand__name">TerraPulse</span>
        <span className="tp-brand__tagline">Hyperlocal Climate Intelligence</span>
      </span>
    </span>
  )
}

function LandingPage({ onNavigate }) {
  const [menuOpen, setMenuOpen] = useState(false)

  const goTo = (moduleId) => {
    setMenuOpen(false)
    onNavigate(moduleId)
  }

  return (
    <div className="tp-landing">
      <header className="tp-nav">
        <div className="tp-nav__inner">
          <button
            type="button"
            className="tp-nav__brand"
            onClick={() => goTo('heat')}
            aria-label="Go to TerraPulse heat intelligence"
          >
            <Brand />
          </button>

          <nav className="tp-nav__links" aria-label="TerraPulse modules">
            {NAV_LINKS.map((link) => (
              <button
                key={link.id}
                type="button"
                className="tp-nav__link"
                onClick={() => goTo(link.id)}
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="tp-nav__actions">
            <button
              type="button"
              className="tp-btn tp-btn--pill"
              onClick={() => goTo('dashboard')}
            >
              Open Dashboard
            </button>

            <button
              type="button"
              className="tp-nav__toggle"
              aria-expanded={menuOpen}
              aria-controls="tp-mobile-menu"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? (
                <X className="tp-nav__toggle-icon" />
              ) : (
                <Menu className="tp-nav__toggle-icon" />
              )}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="tp-nav__mobile" id="tp-mobile-menu">
            {NAV_LINKS.map((link) => (
              <button
                key={link.id}
                type="button"
                className="tp-nav__mobile-link"
                onClick={() => goTo(link.id)}
              >
                {link.label}
              </button>
            ))}
            <button
              type="button"
              className="tp-nav__mobile-link tp-nav__mobile-link--accent"
              onClick={() => goTo('dashboard')}
            >
              Open Dashboard
            </button>
          </div>
        )}
      </header>

      <section className="tp-hero">
        <div className="tp-hero__inner">
          <p className="tp-eyebrow">Hyperlocal climate intelligence</p>

          <h1 className="tp-hero__title tp-serif">
            <span className="tp-hero__title-line">Sense Your Surroundings.</span>
            <span className="tp-hero__title-line tp-hero__title-line--soft">
              Stay Ahead of Climate Risks.
            </span>
          </h1>

          <div className="tp-hero__actions">
            <button
              type="button"
              className="tp-btn tp-btn--primary"
              onClick={() => goTo('dashboard')}
            >
              Open the dashboard
              <ArrowRight className="tp-btn__icon" />
            </button>
            <a className="tp-btn tp-btn--ghost" href="#tp-modules">
              Explore the modules
            </a>
          </div>

          <div className="tp-gallery" aria-label="The four TerraPulse modules">
            {HERO_GALLERY.map((item) => (
              <figure className={`tp-gallery__card tp-gallery__card--${item.tone}`} key={item.tone}>
                <img className="tp-gallery__image" src={item.image} alt={item.alt} />
              </figure>
            ))}
          </div>

          <p className="tp-hero__footnote">
            Heat · Flood · Air Quality · Community Reports — four signals, one climate picture.
          </p>
        </div>
      </section>

      <div id="tp-modules" className="tp-modules">
        {MODULES.map((module, index) => (
          <section
            key={module.id}
            className={`tp-module tp-module--${module.tone} ${
              index % 2 === 1 ? 'tp-module--flip' : ''
            }`}
            aria-labelledby={`tp-module-${module.id}`}
          >
            <div className="tp-module__inner">
              <figure className="tp-module__figure">
                <div className="tp-module__frame">
                  <img className="tp-module__image" src={module.image} alt={module.alt} />
                  <figcaption className="tp-module__tag">{module.eyebrow}</figcaption>
                </div>
              </figure>

              <div className="tp-module__copy">
                <p className="tp-eyebrow tp-eyebrow--numbered">
                  <span className="tp-eyebrow__number">{module.number}</span>
                  {module.eyebrow}
                </p>

                <h2 className="tp-module__title tp-serif" id={`tp-module-${module.id}`}>
                  {module.title}
                </h2>

                <p className="tp-module__body">{module.body}</p>

                <ul className="tp-list">
                  {module.points.map((point) => (
                    <li className="tp-list__item" key={point}>
                      <span className="tp-list__check" aria-hidden="true">
                        <Check className="tp-list__check-icon" strokeWidth={2.6} />
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>

                <dl className="tp-stats">
                  {module.stats.map((stat) => (
                    <div className="tp-stats__item" key={stat.label}>
                      <dt className="tp-stats__label">{stat.label}</dt>
                      <dd className="tp-stats__value tp-serif">{stat.value}</dd>
                    </div>
                  ))}
                </dl>

                <button
                  type="button"
                  className="tp-link"
                  onClick={() => goTo(module.id)}
                >
                  {module.cta}
                  <ArrowRight className="tp-link__icon" />
                </button>
              </div>
            </div>
          </section>
        ))}
      </div>

      <section className="tp-cta" aria-labelledby="tp-cta-title">
        <div className="tp-cta__card">
          <div className="tp-cta__copy">
            <p className="tp-eyebrow tp-eyebrow--light">The dashboard</p>
            <h2 className="tp-cta__title tp-serif" id="tp-cta-title">
              One calm view of everything happening around you.
            </h2>
            <p className="tp-cta__body">
              Heat, flood, air quality and community reports in a single live picture — built for
              residents, responders and city teams who need to act, not scroll.
            </p>
            <div className="tp-cta__actions">
              <button
                type="button"
                className="tp-btn tp-btn--light"
                onClick={() => goTo('dashboard')}
              >
                Open the dashboard
                <ArrowRight className="tp-btn__icon" />
              </button>
              <button
                type="button"
                className="tp-cta__link"
                onClick={() => goTo('reports')}
              >
                Read community reports
              </button>
            </div>
          </div>

          <div className="tp-cta__visual">
            <img
              className="tp-cta__image"
              src={communityReportsIllustration}
              alt="Illustration of a resident reporting a flooded street with a phone"
            />
            <div className="tp-cta__chip">
              <span className="tp-cta__chip-label">Live feed</span>
              <span className="tp-cta__chip-value">5 recent reports</span>
            </div>
          </div>
        </div>
      </section>

      <footer className="tp-footer">
        <div className="tp-footer__inner">
          <div className="tp-footer__brand">
            <Brand />
            <p className="tp-footer__tagline">
              Hyperlocal climate intelligence for resilient neighbourhoods.
            </p>
          </div>

          <div className="tp-footer__column">
            <p className="tp-footer__heading">Platform</p>
            {NAV_LINKS.map((link) => (
              <button
                key={link.id}
                type="button"
                className="tp-footer__link"
                onClick={() => goTo(link.id)}
              >
                {link.label === 'Community' ? 'Community Reports' : link.label}
              </button>
            ))}
          </div>

          <div className="tp-footer__column">
            <p className="tp-footer__heading">Explore</p>
            <button
              type="button"
              className="tp-footer__link"
              onClick={() => goTo('dashboard')}
            >
              Dashboard
            </button>
            <span className="tp-footer__note">Open-Meteo weather · CAMS air quality</span>
            <span className="tp-footer__note">Modelled forecasts, not measurements</span>
          </div>

          <div className="tp-footer__column">
            <p className="tp-footer__heading">Contact</p>
            <a className="tp-footer__link" href="mailto:hello@terrapulse.app">
              hello@terrapulse.app
            </a>
            <span className="tp-footer__note">Built for local responders</span>
          </div>
        </div>

        <div className="tp-footer__bottom">
          <span>© {new Date().getFullYear()} TerraPulse</span>
          <span className="tp-footer__meta">Hyperlocal Climate Intelligence</span>
        </div>
      </footer>
    </div>
  )
}

export default LandingPage
