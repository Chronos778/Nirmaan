import type { FilterSpecification, StyleSpecification } from 'maplibre-gl'

export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/bright'

const RANGE_OPS = new Set(['<', '<=', '>', '>='])

const isGet = (node: unknown): node is ['get', string] =>
  Array.isArray(node) && node.length === 2 && node[0] === 'get' && typeof node[1] === 'string'

/** Guard numeric expression comparisons so missing or null tile attributes return false without console warnings. */
function guardNumericFilter(node: unknown): unknown {
  if (!Array.isArray(node) || node.length === 0) return node
  const op = node[0]
  if (typeof op === 'string' && RANGE_OPS.has(op) && node.length === 3) {
    const guards = [node[1], node[2]].filter(isGet).map((arg) => ['==', ['typeof', arg], 'number'])
    if (guards.length > 0) {
      return ['case', guards.length === 1 ? guards[0] : ['all', ...guards], node, false]
    }
  }
  return [op, ...node.slice(1).map(guardNumericFilter)]
}

/*
 * The free street tiles come from OpenStreetMap, which does not draw India's borders as the official map of India does.
 * Drop boundary layers before loading so no national or state borders are drawn or evaluated. Roads, towns and names stay.
 */
export function cleanMapStyle(style: StyleSpecification): StyleSpecification {
  return {
    ...style,
    layers: (style.layers ?? [])
      .filter((layer) => !('source-layer' in layer && layer['source-layer'] === 'boundary'))
      .map((layer) => ('filter' in layer && layer.filter
        ? { ...layer, filter: guardNumericFilter(layer.filter) as FilterSpecification }
        : layer)),
  }
}

let cachedStyle: Promise<StyleSpecification> | null = null

export function loadMapStyle(): Promise<StyleSpecification> {
  if (!cachedStyle) {
    cachedStyle = fetch(MAP_STYLE_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`Map style failed: ${res.status}`)
        return res.json() as Promise<StyleSpecification>
      })
      .then(cleanMapStyle)
      .catch((err) => { cachedStyle = null; throw err })
  }
  return cachedStyle
}
