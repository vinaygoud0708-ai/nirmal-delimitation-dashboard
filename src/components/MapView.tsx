import { useEffect, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import type { AddLayerObject, MapMouseEvent } from 'maplibre-gl'
import { Crosshair, Layers3, Map as MapIcon, Maximize2, Minimize2, Satellite } from 'lucide-react'
import type { BasemapMode, FocusTarget, LayerKey, LayerVisibility } from '../types'
import {
  acBounds,
  acColors,
  acShortName,
  constituenciesGeo,
  data,
  districtBounds,
  districtGeo,
  forestsGeo,
  mandalById,
  mandalBounds,
  mandalsGeo,
  riversGeo,
  villageById,
  villagesGeo,
} from '../lib/data'
import { clamp, formatNumber, formatPct, pctOf } from '../lib/format'

export type MapSelectionMode = 'mandal' | 'village'

interface MapViewProps {
  selectedIds: string[]
  selectedVillageIds: string[]
  selectionMode: MapSelectionMode
  acFilter: string
  layers: LayerVisibility
  basemap: BasemapMode
  focus: FocusTarget | null
  fullscreen: boolean
  onToggleMandal: (id: string) => void
  onToggleVillage: (id: string) => void
  onBasemapChange: (mode: BasemapMode) => void
  onToggleFullscreen: () => void
}

interface HoverState {
  kind: MapSelectionMode
  id: string
  x: number
  y: number
}

type Bounds = [number, number, number, number]

function unionBounds(boxes: Bounds[]): Bounds {
  return [
    Math.min(...boxes.map((box) => box[0])),
    Math.min(...boxes.map((box) => box[1])),
    Math.max(...boxes.map((box) => box[2])),
    Math.max(...boxes.map((box) => box[3])),
  ]
}

const LAYER_GROUPS: Record<LayerKey, string[]> = {
  mandals: ['mandals-fill', 'mandals-hover', 'mandals-selected', 'mandals-outline', 'mandals-selected-outline'],
  villages: ['villages-fill', 'villages-outline', 'villages-selected', 'villages-selected-outline'],
  acBorders: ['ac-borders'],
  districtBoundary: ['district-boundary'],
  labels: [],
  forests: ['forests-fill', 'forests-line'],
  rivers: ['rivers-fill', 'rivers-line'],
}

const BASE_STYLE = {
  version: 8 as const,
  sources: {
    'carto-light': {
      type: 'raster' as const,
      tiles: [
        'https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png',
        'https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png',
        'https://c.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png',
      ],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors © CARTO',
    },
    'esri-imagery': {
      type: 'raster' as const,
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 17,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
    },
  },
  layers: [
    { id: 'background', type: 'background' as const, paint: { 'background-color': '#e6edf4' } },
    { id: 'carto-light', type: 'raster' as const, source: 'carto-light', paint: { 'raster-opacity': 1 } },
    {
      id: 'esri-imagery',
      type: 'raster' as const,
      source: 'esri-imagery',
      layout: { visibility: 'none' as const },
      paint: { 'raster-opacity': 0.95, 'raster-saturation': -0.08 },
    },
  ],
}

function createLabel(text: string, className: string, color?: string): HTMLDivElement {
  const element = document.createElement('div')
  element.className = `map-label ${className}`
  if (color) {
    element.style.borderColor = color
  }
  const dot = document.createElement('span')
  dot.className = 'map-label__dot'
  if (color) dot.style.backgroundColor = color
  const label = document.createElement('span')
  label.textContent = text
  element.append(dot, label)
  return element
}

export function MapView({
  selectedIds,
  selectedVillageIds,
  selectionMode,
  acFilter,
  layers,
  basemap,
  focus,
  fullscreen,
  onToggleMandal,
  onToggleVillage,
  onBasemapChange,
  onToggleFullscreen,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [ready, setReady] = useState(false)
  const [hovered, setHovered] = useState<HoverState | null>(null)
  const toggleRef = useRef(onToggleMandal)
  const toggleVillageRef = useRef(onToggleVillage)
  const modeRef = useRef(selectionMode)
  const layersRef = useRef(layers)
  const applyLabelsRef = useRef<() => void>(() => {})
  const wasFullscreenRef = useRef(false)
  const markerRef = useRef<{
    ac: Array<{ element: HTMLDivElement; marker: maplibregl.Marker }>
    mandal: Array<{ id: string; element: HTMLDivElement; marker: maplibregl.Marker }>
  }>({ ac: [], mandal: [] })

  toggleRef.current = onToggleMandal
  toggleVillageRef.current = onToggleVillage
  modeRef.current = selectionMode
  layersRef.current = layers
  const fullscreenToggleRef = useRef(onToggleFullscreen)
  fullscreenToggleRef.current = onToggleFullscreen

  useEffect(() => {
    if (!fullscreen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') fullscreenToggleRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [fullscreen])

  useEffect(() => {
    if (!containerRef.current) return
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: BASE_STYLE,
      bounds: districtBounds as [number, number, number, number],
      fitBoundsOptions: { padding: 36, maxZoom: 10.2 },
      attributionControl: false,
      minZoom: 5,
      maxZoom: 16,
      dragRotate: false,
      pitchWithRotate: false,
    })
    mapRef.current = map
    map.doubleClickZoom.disable()

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 90, unit: 'metric' }), 'bottom-right')
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right')

    const resizeObserver = new ResizeObserver(() => map.resize())
    resizeObserver.observe(containerRef.current)

    map.on('load', () => {
      if (!mapRef.current) return

      map.addSource('mandals', { type: 'geojson', data: mandalsGeo as never, promoteId: 'id' })
      map.addSource('villages', { type: 'geojson', data: villagesGeo as never, promoteId: 'id' })
      map.addSource('constituencies', { type: 'geojson', data: constituenciesGeo as never })
      map.addSource('district', { type: 'geojson', data: districtGeo as never })
      map.addSource('forests', { type: 'geojson', data: forestsGeo as never })
      map.addSource('rivers', { type: 'geojson', data: riversGeo as never })

      const addLayer = (layer: AddLayerObject) => map.addLayer(layer)

      addLayer({
        id: 'forests-fill',
        type: 'fill',
        source: 'forests',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': '#15803d', 'fill-opacity': 0.25 },
      })
      addLayer({
        id: 'forests-line',
        type: 'line',
        source: 'forests',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: {
          'line-color': '#15803d',
          'line-width': 1.1,
          'line-dasharray': [2, 2],
          'line-opacity': 0.85,
        },
      })
      addLayer({
        id: 'rivers-fill',
        type: 'fill',
        source: 'rivers',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': '#0284c7', 'fill-opacity': 0.32 },
      })
      addLayer({
        id: 'rivers-line',
        type: 'line',
        source: 'rivers',
        paint: {
          'line-color': '#0284c7',
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1, 13, 2.6],
          'line-opacity': 0.9,
        },
      })
      addLayer({
        id: 'mandals-fill',
        type: 'fill',
        source: 'mandals',
        paint: {
          'fill-color': [
            'match',
            ['get', 'acId'],
            'khanapur-st',
            '#93c5fd',
            'nirmal',
            '#5eead4',
            'mudhole',
            '#fcd34d',
            '#cbd5e1',
          ],
          'fill-opacity': 0.3,
        },
      })
      addLayer({
        id: 'villages-fill',
        type: 'fill',
        source: 'villages',
        filter: ['==', ['get', 'selectable'], true],
        paint: {
          'fill-color': [
            'match',
            ['get', 'acId'],
            'khanapur-st',
            '#93c5fd',
            'nirmal',
            '#5eead4',
            'mudhole',
            '#fcd34d',
            '#cbd5e1',
          ],
          'fill-opacity': 0.06,
        },
      })
      addLayer({
        id: 'villages-outline',
        type: 'line',
        source: 'villages',
        paint: { 'line-color': '#334155', 'line-width': 0.55, 'line-opacity': 0.45 },
      })
      addLayer({
        id: 'villages-selected',
        type: 'fill',
        source: 'villages',
        filter: ['==', ['get', 'villageId'], '__none__'],
        paint: { 'fill-color': '#d6a93b', 'fill-opacity': 0.5 },
      })
      addLayer({
        id: 'villages-selected-outline',
        type: 'line',
        source: 'villages',
        filter: ['==', ['get', 'villageId'], '__none__'],
        paint: { 'line-color': '#b45309', 'line-width': 1.8 },
      })
      addLayer({
        id: 'mandals-hover',
        type: 'fill',
        source: 'mandals',
        filter: ['==', ['get', 'id'], '__none__'],
        paint: { 'fill-color': '#0ea5e9', 'fill-opacity': 0.22 },
      })
      addLayer({
        id: 'mandals-selected',
        type: 'fill',
        source: 'mandals',
        filter: ['==', ['get', 'id'], '__none__'],
        paint: { 'fill-color': '#d6a93b', 'fill-opacity': 0.48 },
      })
      addLayer({
        id: 'mandals-outline',
        type: 'line',
        source: 'mandals',
        paint: { 'line-color': '#1e293b', 'line-width': 1.5, 'line-opacity': 0.8 },
      })
      addLayer({
        id: 'mandals-selected-outline',
        type: 'line',
        source: 'mandals',
        filter: ['==', ['get', 'id'], '__none__'],
        paint: { 'line-color': '#b45309', 'line-width': 2.6 },
      })
      addLayer({
        id: 'ac-borders',
        type: 'line',
        source: 'constituencies',
        paint: {
          'line-color': [
            'match',
            ['get', 'id'],
            'khanapur-st',
            acColors['khanapur-st'],
            'nirmal',
            acColors.nirmal,
            'mudhole',
            acColors.mudhole,
            '#0f172a',
          ],
          'line-width': 3,
          'line-opacity': 0.95,
        },
      })
      addLayer({
        id: 'district-boundary',
        type: 'line',
        source: 'district',
        paint: { 'line-color': '#0b1220', 'line-width': 4 },
      })

      // ---- Labels as DOM markers (no external glyph dependency) ----
      const acMarkers: Array<{ element: HTMLDivElement; marker: maplibregl.Marker }> = []
      for (const feature of constituenciesGeo.features) {
        const props = feature.properties
        const lng = Number(props.labelLng)
        const lat = Number(props.labelLat)
        if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue
        const id = String(props.id ?? '')
        const element = createLabel(String(props.shortName ?? props.name ?? id), 'map-label--ac', acColors[id])
        const marker = new maplibregl.Marker({ element, anchor: 'center' }).setLngLat([lng, lat]).addTo(map)
        acMarkers.push({ element, marker })
      }

      const mandalMarkers: Array<{ id: string; element: HTMLDivElement; marker: maplibregl.Marker }> = []
      for (const feature of mandalsGeo.features) {
        const props = feature.properties
        const lng = Number(props.labelLng)
        const lat = Number(props.labelLat)
        if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue
        const id = String(props.id ?? '')
        const element = createLabel(String(props.name ?? id), 'map-label--mandal')
        element.dataset.mandalId = id
        const marker = new maplibregl.Marker({ element, anchor: 'center' }).setLngLat([lng, lat]).addTo(map)
        mandalMarkers.push({ id, element, marker })
      }
      markerRef.current = { ac: acMarkers, mandal: mandalMarkers }

      const applyLabels = () => {
        const zoom = map.getZoom()
        const show = layersRef.current.labels
        for (const item of markerRef.current.ac) {
          item.element.style.opacity = show && zoom < 11.2 ? '1' : '0'
        }
        for (const item of markerRef.current.mandal) {
          item.element.style.opacity = show && zoom >= 10.7 ? '1' : '0'
        }
      }
      applyLabelsRef.current = applyLabels
      applyLabels()
      map.on('zoom', applyLabels)

      const syncSelectedLabels = (ids: string[]) => {
        for (const item of markerRef.current.mandal) {
          item.element.classList.toggle('map-label--selected', ids.includes(item.id))
        }
      }
      syncSelectedLabels([])

      setReady(true)
      map.resize()
    })

    map.on('mousemove', (event: MapMouseEvent) => {
      const villageMode = modeRef.current === 'village'
      const layer = villageMode ? 'villages-fill' : 'mandals-fill'
      if (!map.getLayer(layer)) return
      const features = map.queryRenderedFeatures(event.point, { layers: [layer] })
      const feature = features[0]
      if (feature && feature.properties?.id && (!villageMode || feature.properties.selectable)) {
        map.getCanvas().style.cursor = 'pointer'
        const id = String(villageMode ? feature.properties.villageId : feature.properties.id)
        setHovered((previous) =>
          previous?.id === id && previous.kind === (villageMode ? 'village' : 'mandal')
            ? previous
            : { kind: villageMode ? 'village' : 'mandal', id, x: event.point.x, y: event.point.y },
        )
      } else {
        map.getCanvas().style.cursor = ''
        setHovered(null)
      }
    })

    map.on('mouseout', () => {
      if (mapRef.current) mapRef.current.getCanvas().style.cursor = ''
      setHovered(null)
    })

    let lastClickAt = 0
    map.on('click', (event: MapMouseEvent) => {
      const villageMode = modeRef.current === 'village'
      const layer = villageMode ? 'villages-fill' : 'mandals-fill'
      if (!map.getLayer(layer)) return
      const now = Date.now()
      // Ignore the second click of a double-click so a selection is not toggled twice.
      if (now - lastClickAt < 280) {
        lastClickAt = 0
        return
      }
      lastClickAt = now
      const features = map.queryRenderedFeatures(event.point, { layers: [layer] })
      const feature = features[0]
      if (!feature || !feature.properties) return
      if (villageMode) {
        if (feature.properties.selectable && feature.properties.villageId) {
          toggleVillageRef.current(String(feature.properties.villageId))
        }
      } else if (feature.properties.id) {
        toggleRef.current(String(feature.properties.id))
      }
    })

    return () => {
      resizeObserver.disconnect()
      markerRef.current.ac.forEach((item) => item.marker.remove())
      markerRef.current.mandal.forEach((item) => item.marker.remove())
      markerRef.current = { ac: [], mandal: [] }
      map.remove()
      mapRef.current = null
      setReady(false)
    }
  }, [])

  // Selection + hover filters.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const selectionFilter = selectedIds.length
      ? ['in', ['get', 'id'], ['literal', selectedIds]]
      : ['==', ['get', 'id'], '__none__']
    map.setFilter('mandals-selected', selectionFilter as never)
    map.setFilter('mandals-selected-outline', selectionFilter as never)
    const villageSelectionFilter = selectedVillageIds.length
      ? ['in', ['get', 'villageId'], ['literal', selectedVillageIds]]
      : ['==', ['get', 'villageId'], '__none__']
    map.setFilter('villages-selected', villageSelectionFilter as never)
    map.setFilter('villages-selected-outline', villageSelectionFilter as never)
    const hoverFilter =
      hovered?.kind === 'mandal'
        ? ['==', ['get', 'id'], hovered.id]
        : ['==', ['get', 'id'], '__none__']
    map.setFilter('mandals-hover', hoverFilter as never)
    for (const item of markerRef.current.mandal) {
      item.element.classList.toggle('map-label--selected', selectedIds.includes(item.id))
    }
  }, [selectedIds, selectedVillageIds, hovered, ready])

  // AC scope dimming.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const baseColor = [
      'match',
      ['get', 'acId'],
      'khanapur-st',
      '#93c5fd',
      'nirmal',
      '#5eead4',
      'mudhole',
      '#fcd34d',
      '#cbd5e1',
    ]
    const baseOpacity = basemap === 'satellite' ? 0.2 : 0.3
    const fillColor =
      acFilter === 'all'
        ? baseColor
        : ['case', ['==', ['get', 'acId'], acFilter], baseColor, ['literal', '#cbd5e1']]
    const fillOpacity =
      acFilter === 'all'
        ? baseOpacity
        : ['case', ['==', ['get', 'acId'], acFilter], baseOpacity + 0.06, 0.08]
    map.setPaintProperty('mandals-fill', 'fill-color', fillColor)
    map.setPaintProperty('mandals-fill', 'fill-opacity', fillOpacity)
    map.setPaintProperty(
      'ac-borders',
      'line-opacity',
      acFilter === 'all' ? 0.95 : ['case', ['==', ['get', 'id'], acFilter], 1, 0.22],
    )
  }, [acFilter, basemap, ready])

  // Basemap swap.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    map.setLayoutProperty('carto-light', 'visibility', basemap === 'light' ? 'visible' : 'none')
    map.setLayoutProperty('esri-imagery', 'visibility', basemap === 'satellite' ? 'visible' : 'none')
  }, [basemap, ready])

  // Layer toggles.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    for (const [key, layerIds] of Object.entries(LAYER_GROUPS) as Array<[LayerKey, string[]]>) {
      if (key === 'labels') continue
      for (const layerId of layerIds) {
        if (map.getLayer(layerId)) {
          map.setLayoutProperty(layerId, 'visibility', layers[key] ? 'visible' : 'none')
        }
      }
    }
    applyLabelsRef.current()
  }, [layers, ready])

  // Village-mode emphasis and AC scope dimming.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const baseOpacity = selectionMode === 'village' ? 0.2 : 0.06
    const opacity =
      acFilter === 'all'
        ? baseOpacity
        : ['case', ['==', ['get', 'acId'], acFilter], baseOpacity, 0.02]
    map.setPaintProperty('villages-fill', 'fill-opacity', opacity)
    map.setPaintProperty('villages-outline', 'line-opacity', selectionMode === 'village' ? 0.8 : 0.45)
    map.setPaintProperty('villages-outline', 'line-width', selectionMode === 'village' ? 0.9 : 0.55)
  }, [selectionMode, acFilter, ready])

  // Entering full screen frames the current selection.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    if (fullscreen && !wasFullscreenRef.current) {
      const boxes: Bounds[] =
        selectionMode === 'village'
          ? selectedVillageIds
              .map((id) => villageById.get(id)?.bbox)
              .filter((box): box is Bounds => Boolean(box))
          : selectedIds
              .map((id) => mandalById.get(id)?.bbox)
              .filter((box): box is Bounds => Boolean(box))
      if (boxes.length) {
        map.fitBounds(unionBounds(boxes), {
          padding: { top: 80, right: 60, bottom: 70, left: 60 },
          maxZoom: 13,
          duration: 700,
        })
      }
    }
    wasFullscreenRef.current = fullscreen
    // Selection is read only at the moment full screen is entered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullscreen, ready])

  // Fit-to target from outside the map.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !focus) return
    const bounds =
      focus.kind === 'mandal'
        ? mandalBounds(focus.id ?? '')
        : focus.kind === 'village'
          ? (villageById.get(focus.id ?? '')?.bbox ?? null)
          : focus.kind === 'ac'
            ? acBounds(focus.id ?? '')
            : districtBounds
    if (!bounds) return
    map.fitBounds(bounds, {
      padding: { top: 80, right: 60, bottom: 70, left: 60 },
      maxZoom: focus.kind === 'village' ? 14 : focus.kind === 'mandal' ? 13 : focus.kind === 'ac' ? 11.4 : 10.1,
      duration: 850,
    })
  }, [focus, ready])

  const hoveredMandal = hovered?.kind === 'mandal' ? mandalById.get(hovered.id) : undefined
  const hoveredVillage = hovered?.kind === 'village' ? villageById.get(hovered.id) : undefined
  const width = containerRef.current?.clientWidth ?? 900
  const height = containerRef.current?.clientHeight ?? 600
  const cardLeft = hovered ? clamp(hovered.x + 16, 8, Math.max(8, width - 282)) : 0
  const cardTop = hovered ? clamp(hovered.y + 16, 8, Math.max(8, height - 196)) : 0

  function fitSelection() {
    const map = mapRef.current
    if (!map) return
    const boxes: Bounds[] =
      selectionMode === 'village'
        ? selectedVillageIds
            .map((id) => villageById.get(id)?.bbox)
            .filter((box): box is Bounds => Boolean(box))
        : selectedIds
            .map((id) => mandalById.get(id)?.bbox)
            .filter((box): box is Bounds => Boolean(box))
    if (!boxes.length) return
    map.fitBounds(unionBounds(boxes), {
      padding: { top: 80, right: 60, bottom: 70, left: 60 },
      maxZoom: 13,
      duration: 700,
    })
  }

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-50 h-screen min-h-0 w-screen overflow-hidden bg-[#e6edf4]'
          : 'relative h-full min-h-[480px] w-full overflow-hidden bg-[#e6edf4]'
      }
    >
      <div
        ref={containerRef}
        className="absolute inset-0"
        role="region"
        aria-label="Interactive map of Nirmal district, showing 19 mandals grouped into three Assembly Constituencies"
      />

      {/* District / map title overlay */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 flex items-start gap-2">
        <div className="rounded-xl border border-white/70 bg-white/90 px-3 py-2 shadow-card backdrop-blur">
          <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-ink-400">
            {selectionMode === 'village' ? 'Village view' : acFilter === 'all' ? 'District view' : 'AC view'}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 font-display text-[13px] font-extrabold leading-4 text-ink-900">
            {acFilter === 'all' ? 'Nirmal' : acShortName(acFilter)}
            <span className="rounded bg-ink-100 px-1.5 py-0.5 text-[9px] font-bold text-ink-500">TS</span>
          </p>
          <p className="mt-0.5 text-[9.5px] text-ink-400">
            {selectionMode === 'village'
              ? `${data.villages.length} villages · ${acFilter === 'all' ? '3 ACs' : `${acShortName(acFilter)} AC`} · Adilabad PC`
              : acFilter === 'all'
                ? '19 mandals · 3 ACs · Adilabad PC'
                : `${data.constituencies.find((ac) => ac.id === acFilter)?.mandalCount ?? 0} mandals · Adilabad PC`}
          </p>
        </div>
      </div>

      {/* Map controls */}
      <div className="absolute right-3 top-3 z-20 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1 rounded-xl border border-ink-200/80 bg-white/95 p-1 shadow-card backdrop-blur">
          <button
            type="button"
            onClick={() => onBasemapChange('light')}
            aria-label="Light basemap"
            className={
              basemap === 'light'
                ? 'inline-flex items-center gap-1.5 rounded-lg bg-ink-900 px-2.5 py-1.5 text-[10.5px] font-semibold text-white'
                : 'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10.5px] font-semibold text-ink-500 hover:bg-ink-50'
            }
            data-basemap
          >
            <MapIcon className="h-3.5 w-3.5" />
            Light
          </button>
          <button
            type="button"
            onClick={() => onBasemapChange('satellite')}
            aria-label="Satellite basemap"
            className={
              basemap === 'satellite'
                ? 'inline-flex items-center gap-1.5 rounded-lg bg-ink-900 px-2.5 py-1.5 text-[10.5px] font-semibold text-white'
                : 'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10.5px] font-semibold text-ink-500 hover:bg-ink-50'
            }
            data-basemap
          >
            <Satellite className="h-3.5 w-3.5" />
            Satellite
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            const map = mapRef.current
            if (map) {
              map.fitBounds(districtBounds, {
                padding: { top: 80, right: 60, bottom: 70, left: 60 },
                maxZoom: 10.1,
                duration: 800,
              })
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200/80 bg-white/95 px-2.5 py-1.5 text-[10.5px] font-semibold text-ink-600 shadow-card backdrop-blur transition-colors hover:bg-white"
        >
          <Crosshair className="h-3.5 w-3.5" />
          Fit district
        </button>
        {selectedIds.length > 0 || selectedVillageIds.length > 0 ? (
          <button
            type="button"
            onClick={fitSelection}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gold-500/40 bg-gold-500/10 px-2.5 py-1.5 text-[10.5px] font-semibold text-[#7c5a12] shadow-card backdrop-blur transition-colors hover:bg-gold-500/20"
          >
            <Crosshair className="h-3.5 w-3.5" />
            Fit selection ({selectionMode === 'village' ? selectedVillageIds.length : selectedIds.length})
          </button>
        ) : null}
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={fullscreen ? 'Exit full-screen map' : 'Open full-screen map'}
          aria-pressed={fullscreen}
          className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200/80 bg-white/95 px-2.5 py-1.5 text-[10.5px] font-semibold text-ink-600 shadow-card backdrop-blur transition-colors hover:bg-white"
        >
          {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          {fullscreen ? 'Exit full screen' : 'Full screen'}
        </button>
      </div>

      {/* Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden w-[196px] rounded-xl border border-white/70 bg-white/95 p-2.5 shadow-card backdrop-blur md:block">
        <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-ink-400">
          <Layers3 className="h-3 w-3" />
          Map legend
        </p>
        <div className="mt-1.5 space-y-1 text-[9.5px] text-ink-500">
          {data.constituencies.map((ac) => (
            <div key={ac.id} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: acColors[ac.id] }} />
                {acShortName(ac.id)} AC border
              </span>
              <span className="text-ink-300">{ac.mandalCount}</span>
            </div>
          ))}
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-gold-500" />
            Selected mandal
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm border border-slate-500 bg-slate-100" />
            Village boundary
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-0 w-3 border-t border-dashed border-[#15803d]" />
            Forest <span className="ml-auto text-[8.5px] font-bold uppercase text-rose-500">Not supplied</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-0.5 w-3 bg-[#0284c7]" />
            Rivers <span className="ml-auto text-[8.5px] font-bold uppercase text-rose-500">Not supplied</span>
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 hidden -translate-x-1/2 rounded-full border border-white/70 bg-white/85 px-3 py-1 text-[9.5px] font-medium text-ink-500 shadow-sm backdrop-blur sm:block">
        Hover to inspect · Click a {selectionMode === 'village' ? 'village' : 'mandal'} to add or remove it from the sandbox
      </div>

      {!ready ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-ink-50/60 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-full border border-ink-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-ink-500 shadow-card">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-ink-200 border-t-ink-700" />
            Preparing map…
          </div>
        </div>
      ) : null}

      {hoveredMandal ? (
        <div
          className="pointer-events-none absolute z-20 w-[266px] overflow-hidden rounded-xl border border-ink-200/80 bg-white/95 shadow-lift backdrop-blur"
          style={{ left: cardLeft, top: cardTop }}
        >
          <div className="h-0.5 w-full" style={{ backgroundColor: acColors[hoveredMandal.acId] }} />
          <div className="p-3">
            <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-ink-400">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[hoveredMandal.acId] }} />
              Mandal · {hoveredMandal.acName}
            </p>
            <p className="mt-0.5 font-display text-[15px] font-extrabold leading-5 text-ink-900">
              {hoveredMandal.name}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10.5px]">
              <div>
                <p className="text-[9px] uppercase tracking-wide text-ink-400">Population</p>
                <p className="font-semibold tabular-nums text-ink-800">{formatNumber(hoveredMandal.population)}</p>
              </div>
              <div>
                <p className="text-[9px] uppercase tracking-wide text-ink-400">Urban share</p>
                <p className="font-semibold tabular-nums text-ink-800">
                  {formatPct(pctOf(hoveredMandal.urban, hoveredMandal.population), 1)}
                </p>
              </div>
              <div>
                <p className="text-[9px] uppercase tracking-wide text-ink-400">SC</p>
                <p className="font-semibold tabular-nums text-ink-800">
                  {formatPct(hoveredMandal.scPct)} <span className="font-normal text-ink-400">({formatNumber(hoveredMandal.sc)})</span>
                </p>
              </div>
              <div>
                <p className="text-[9px] uppercase tracking-wide text-ink-400">ST</p>
                <p className="font-semibold tabular-nums text-ink-800">
                  {formatPct(hoveredMandal.stPct)} <span className="font-normal text-ink-400">({formatNumber(hoveredMandal.st)})</span>
                </p>
              </div>
            </div>
            <p className="mt-2 border-t border-ink-100 pt-1.5 text-[9.5px] text-ink-400">
              Click to {selectedIds.includes(hoveredMandal.id) ? 'remove from' : 'add to'} selection · 2011 Census
            </p>
          </div>
        </div>
      ) : hoveredVillage ? (
        <div
          className="pointer-events-none absolute z-20 w-[266px] overflow-hidden rounded-xl border border-ink-200/80 bg-white/95 shadow-lift backdrop-blur"
          style={{ left: cardLeft, top: cardTop }}
        >
          <div className="h-0.5 w-full" style={{ backgroundColor: acColors[hoveredVillage.acId] }} />
          <div className="p-3">
            <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-ink-400">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[hoveredVillage.acId] }} />
              Village · {hoveredVillage.mandalName} mandal
            </p>
            <p className="mt-0.5 font-display text-[15px] font-extrabold leading-5 text-ink-900">
              {hoveredVillage.name}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10.5px]">
              <div>
                <p className="text-[9px] uppercase tracking-wide text-ink-400">Population</p>
                <p className="font-semibold tabular-nums text-ink-800">{formatNumber(hoveredVillage.population)}</p>
              </div>
              <div>
                <p className="text-[9px] uppercase tracking-wide text-ink-400">Area type</p>
                <p className="font-semibold text-ink-800">{hoveredVillage.areaType}</p>
              </div>
              <div>
                <p className="text-[9px] uppercase tracking-wide text-ink-400">SC</p>
                <p className="font-semibold tabular-nums text-ink-800">
                  {formatPct(pctOf(hoveredVillage.sc, hoveredVillage.population))}{' '}
                  <span className="font-normal text-ink-400">({formatNumber(hoveredVillage.sc)})</span>
                </p>
              </div>
              <div>
                <p className="text-[9px] uppercase tracking-wide text-ink-400">ST</p>
                <p className="font-semibold tabular-nums text-ink-800">
                  {formatPct(pctOf(hoveredVillage.st, hoveredVillage.population))}{' '}
                  <span className="font-normal text-ink-400">({formatNumber(hoveredVillage.st)})</span>
                </p>
              </div>
            </div>
            <p className="mt-2 border-t border-ink-100 pt-1.5 text-[9.5px] text-ink-400">
              {hoveredVillage.acName} AC · Click to{' '}
              {selectedVillageIds.includes(hoveredVillage.id) ? 'remove from' : 'add to'} selection · Form 20 stays at
              mandal level
            </p>
          </div>
        </div>
      ) : null}
    </div>
  )
}
