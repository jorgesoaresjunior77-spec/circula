import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useWeather } from '../hooks/useWeather'
import { weatherPhotoFor, cityLabel, describeWeather, hourLabel, searchCities, timeOnly, weatherScene, weekdayShort } from '../lib/weather'
import type { WeatherCity, WeatherHour } from '../lib/weather'
import { WeatherIcon } from './WeatherIcon'
import { WeatherScene } from './WeatherScene'

// Página da previsão do tempo: agora, detalhes e próximos 7 dias. A cidade é
// escolhida aqui e fica só neste aparelho; a previsão acompanha a cidade.

/** Linha do tempo de hoje: de hora em hora, com a hora atual em destaque. */
function HourlyTimeline({ hours, nowTime }: { hours: WeatherHour[]; nowTime: string | null }) {
  const nowHour = nowTime ? nowTime.slice(0, 13) : null
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const list = listRef.current
    const current = list?.querySelector<HTMLElement>('[data-now="true"]')
    if (list && current) list.scrollLeft = Math.max(0, current.offsetLeft - list.clientWidth / 2 + current.clientWidth / 2)
  }, [hours, nowHour])

  return (
    <section className="weather-hourly" aria-label="Previsão hora a hora de hoje">
      <h3 className="weather-heading">Hoje, hora a hora</h3>
      <ul className="weather-hours" ref={listRef}>
        {hours.map((h) => {
          const desc = describeWeather(h.code)
          const isNow = nowHour !== null && h.time.slice(0, 13) === nowHour
          return (
            <li key={h.time} className={'weather-hour' + (isNow ? ' weather-hour--now' : '')} data-now={isNow ? 'true' : undefined}>
              <span className="weather-hour-label">{isNow ? 'Agora' : hourLabel(h.time)}</span>
              <WeatherIcon kind={desc.kind} isDay={h.isDay} size={34} />
              <strong className="weather-hour-temp">{Math.round(h.temp)}°</strong>
              <span className="weather-hour-rain">{h.rainChance !== null && h.rainChance > 0 ? h.rainChance + '%' : ' '}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function CityPicker({ onPick, onCancel }: { onPick: (city: WeatherCity) => void; onCancel?: () => void }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<WeatherCity[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSearch(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      setResults(await searchCities(query))
    } catch (err) {
      setResults(null)
      setError(err instanceof Error ? err.message : 'Não foi possível buscar a cidade agora.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="weather-picker" onSubmit={handleSearch}>
      <label className="weather-picker-label" htmlFor="weather-city-input">
        Em que cidade você está agora?
      </label>
      <div className="weather-picker-row">
        <input
          id="weather-city-input"
          className="weather-picker-input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ex.: Lajeado"
          autoComplete="off"
        />
        <button type="submit" className="water-primary" disabled={busy || query.trim().length < 2}>
          {busy ? 'Buscando…' : 'Buscar'}
        </button>
      </div>
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      {results && results.length === 0 && <p className="home-muted">Nenhuma cidade encontrada. Tente outro nome.</p>}
      {results && results.length > 0 && (
        <ul className="weather-results">
          {results.map((c) => (
            <li key={`${c.latitude},${c.longitude}`}>
              <button type="button" className="weather-result" onClick={() => onPick(c)}>
                <strong>{cityLabel(c)}</strong>
                {c.country && <span>{c.country}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {onCancel && (
        <button type="button" className="water-link" onClick={onCancel}>
          Cancelar
        </button>
      )}
    </form>
  )
}

export function WeatherPage() {
  const { city, data, loading, error, setCity, locateMe, locating, gps } = useWeather()
  const [gpsMsg, setGpsMsg] = useState<string | null>(null)
  async function usarGps() {
    setGpsMsg(null)
    const ok = await locateMe()
    if (!ok) setGpsMsg('Não foi possível pegar a localização. Confira se o Círcula tem permissão de localização no celular.')
    setChanging(false)
  }
  const gpsButton = (
    <button type="button" className="water-primary weather-gps-btn" onClick={() => void usarGps()} disabled={locating}>
      {locating ? 'Localizando…' : 'Usar minha localização'}
    </button>
  )
  const [changing, setChanging] = useState(false)

  function pick(next: WeatherCity) {
    setCity(next)
    setChanging(false)
  }

  if (!city) {
    return (
      <section className="weather-page">
        <h2>Previsão do tempo</h2>
        <p className="water-note">A previsão segue a localização do seu celular: quando você muda de cidade, ela muda junto. Se preferir, escolha uma cidade.</p>
        {gpsButton}
        {gpsMsg && <p className="auth-error">{gpsMsg}</p>}
        <CityPicker onPick={pick} />
      </section>
    )
  }

  const now = data ? describeWeather(data.current.code) : null
  const sceneInfo = data && now ? weatherScene(now.kind, data.current.isDay, data.current.temp) : null
  const photo = sceneInfo ? weatherPhotoFor(sceneInfo.scene, import.meta.env.BASE_URL) : undefined

  return (
    <section className="weather-page">
      <h2>Previsão do tempo</h2>

      <div className="weather-city-row">
        <span className="weather-city">{cityLabel(city)}</span>
        {!changing && (
          <button type="button" className="water-link" onClick={() => setChanging(true)}>
            Alterar cidade
          </button>
        )}
      </div>

      <p className="home-muted weather-gps-note">
        {gps ? 'Seguindo a localização do seu celular.' : 'Cidade escolhida por você. Toque em Usar minha localização para a previsão seguir o celular.'}
      </p>
      {!gps && gpsButton}
      {gpsMsg && <p className="auth-error">{gpsMsg}</p>}
      {changing && <CityPicker onPick={pick} onCancel={() => setChanging(false)} />}

      {error && !data && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      {loading && !data && <p className="home-muted">Carregando a previsão…</p>}

      {data && now && (
        <>
          <article
            className={`weather-now weather-hero weather-hero--${sceneInfo?.scene ?? 'ceu-azul'}${photo ? ' weather-hero--photo' : ''}`}
            style={
              photo
                ? {
                    backgroundImage: `linear-gradient(180deg, rgba(20,14,10,0.15), rgba(20,14,10,0.6)), url("${photo.url}")`,
                  }
                : undefined
            }
          >
            <WeatherScene kind={now.kind} isDay={data.current.isDay} />
            <div className="weather-hero-top">
              <WeatherIcon kind={now.kind} isDay={data.current.isDay} size={72} />
              <div className="weather-now-text">
                <p className="weather-temp">{Math.round(data.current.temp)}°</p>
                <p className="weather-label">{now.label}</p>
              </div>
            </div>
            {sceneInfo && <p className="weather-hero-phrase">{sceneInfo.phrase}</p>}
            {photo && photo.credit && <p className="weather-hero-credit">{photo.credit}</p>}
          </article>

          <ul className="weather-facts">
            <li>
              <span>Sensação</span>
              <strong>{Math.round(data.current.feels)}°</strong>
            </li>
            <li>
              <span>Umidade</span>
              <strong>{Math.round(data.current.humidity)}%</strong>
            </li>
            <li>
              <span>Vento</span>
              <strong>{Math.round(data.current.wind)} km/h</strong>
            </li>
            <li>
              <span>Nascer do sol</span>
              <strong>{timeOnly(data.sunrise)}</strong>
            </li>
            <li>
              <span>Pôr do sol</span>
              <strong>{timeOnly(data.sunset)}</strong>
            </li>
          </ul>

          {data.hourly.length > 0 && <HourlyTimeline hours={data.hourly} nowTime={data.nowTime} />}

          <h3 className="weather-heading">Próximos dias</h3>
          <ul className="weather-days">
            {data.daily.map((d, i) => {
              const desc = describeWeather(d.code)
              return (
                <li key={d.date} className="weather-day">
                  <span className="weather-day-name">{weekdayShort(d.date, i)}</span>
                  <WeatherIcon kind={desc.kind} size={28} />
                  <span className="weather-day-rain">{d.rainChance !== null ? `${d.rainChance}%` : ''}</span>
                  <span className="weather-day-temps">
                    <strong>{Math.round(d.max)}°</strong> <span>{Math.round(d.min)}°</span>
                  </span>
                </li>
              )
            })}
          </ul>
          <p className="plans-note">Previsão atualizada automaticamente. Dados: Open-Meteo.com.</p>
        </>
      )}
    </section>
  )
}
