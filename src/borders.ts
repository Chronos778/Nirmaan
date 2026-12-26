import type { Map } from 'maplibre-gl'

/*
 * The free street tiles come from OpenStreetMap, which does not draw India's borders as the official map of India does.
 * So no national or state borders are drawn at all. Roads, towns and names stay.
 */
export function hideBorders(map: Map) {
  map.on('styledata', () => {
    for (const layer of map.getStyle()?.layers ?? []) {
      if ('source-layer' in layer && layer['source-layer'] === 'boundary' && map.getLayoutProperty(layer.id, 'visibility') !== 'none') map.setLayoutProperty(layer.id, 'visibility', 'none')
    }
  })
}
