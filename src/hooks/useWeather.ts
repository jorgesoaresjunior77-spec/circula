import { useCallback, useEffect, useState } from 'react'
import { cityFromPosition, currentPosition, fetchWeather, gpsEnabled, loadCity, saveCity, setGpsEnabled, WEATHER_CITY_EVENT } from '../lib/weather'
import type { WeatherCity, WeatherData } from '../lib/weather'

// Cidade escolhida (neste aparelho) + previsão dela. Sem cidade, não faz
// nenhuma chamada de rede. A previsão é guardada por 15 minutos e atualizada
// de 30 em 30 enquanto a tela estiver aberta. O botão da Home e a página de
// previsão usam o mesmo estado: trocar a cidade em um atualiza o outro.

const CACHE_MS = 15 * 60 * 1000
const REFRESH_MS = 30 * 60 * 1000
const cache = new Map<string, WeatherData>()

function keyOf(city: WeatherCity): string {
  return `${city.latitude.toFixed(3)},${city.longitude.toFixed(3)}`
}

export function useWeather() {
  const [city, setCityState] = useState<WeatherCity | null>(loadCity)
  const [data, setData] = useState<WeatherData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const sync = () => setCityState(loadCity())
    window.addEventListener(WEATHER_CITY_EVENT, sync)
    return () => window.removeEventListener(WEATHER_CITY_EVENT, sync)
  }, [])

  // GPS do celular: ao abrir o app (e a cada volta para ele), a previsão segue a posição atual.
  useEffect(() => {
    let cancelled = false
    async function locate() {
      if (!gpsEnabled()) return
      const pos = await currentPosition()
      if (!pos || cancelled) return
      const saved = loadCity()
      // mesma região (menos de ~5 km): não troca nada
      if (saved && Math.abs(saved.latitude - pos.latitude) < 0.05 && Math.abs(saved.longitude - pos.longitude) < 0.05) return
      const next = await cityFromPosition(pos.latitude, pos.longitude)
      if (!cancelled && gpsEnabled()) saveCity(next)
    }
    void locate()
    const onVisible = () => {
      if (!document.hidden) void locate()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const latitude = city?.latitude
  const longitude = city?.longitude

  useEffect(() => {
    if (!city) {
      setData(null)
      setError(null)
      return
    }
    let cancelled = false
    const key = keyOf(city)

    async function load(force: boolean) {
      if (!city) return
      const cached = cache.get(key)
      if (cached && !force && Date.now() - cached.fetchedAt < CACHE_MS) {
        setData(cached)
        setError(null)
        return
      }
      setLoading(true)
      try {
        const fresh = await fetchWeather(city)
        if (cancelled) return
        cache.set(key, fresh)
        setData(fresh)
        setError(null)
      } catch (e) {
        if (cancelled) return
        setError(e instanceof Error ? e.message : 'Não foi possível carregar a previsão agora.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load(false)
    const timer = window.setInterval(() => void load(true), REFRESH_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
    // A previsão depende só das coordenadas da cidade.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latitude, longitude])

  // escolher uma cidade à mão desliga o GPS (até tocar em "Usar minha localização")
  const setCity = useCallback((next: WeatherCity | null) => {
    setGpsEnabled(false)
    saveCity(next)
  }, [])

  const [locating, setLocating] = useState(false)
  const locateMe = useCallback(async () => {
    setGpsEnabled(true)
    setLocating(true)
    const pos = await currentPosition()
    if (pos) saveCity(await cityFromPosition(pos.latitude, pos.longitude))
    setLocating(false)
    return !!pos
  }, [])

  return { city, data, loading, error, setCity, locateMe, locating, gps: gpsEnabled() }
}
