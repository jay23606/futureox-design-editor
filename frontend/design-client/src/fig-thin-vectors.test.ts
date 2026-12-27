import { expect, test } from 'vitest'
import { export_fig_json, VectorEngine } from './generated/design-kernel/design_kernel'
import { decodeFig, importFig } from './import-fig'
import { blank, node, validateDocument } from './model'

test.each([[16, 0.005], [0.002, 32], [10, 1e-6]])(
  'FIG keeps a positive %s × %s vector box and its editable endpoints',
  (width, height) => {
    const doc = blank('Thin vectors')
    const layer = node('vector', 5, 7, width, height)
    layer.network = {
      vertices: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: width, y: height }],
      edges: [{ id: 'ab', from: 'a', to: 'b' }], fillRule: 'nonzero',
    }
    doc.nodes[layer.id] = layer
    doc.pages[0].children.push(layer.id)
    const bytes = export_fig_json(JSON.stringify(doc))
    const record = decodeFig(bytes).data.nodeChanges.find((n: { type: string }) => n.type === 'VECTOR')
    const size = { x: Math.fround(width), y: Math.fround(height) }
    expect(record.size).toEqual(size)
    expect(record.vectorData.normalizedSize).toEqual(size)
    const reopened = importFig(bytes).document
    validateDocument(reopened)
    const n = reopened.nodes[reopened.pages[0].children[0]]
    expect([n.width, n.height]).toEqual([size.x, size.y])
    expect(n.network?.vertices.map(v => [v.x, v.y])).toEqual([[0, 0], [size.x, size.y]])
  },
)

test('FIG preserves the round cap of a single-point path alongside a baked fill', () => {
  const doc = blank('Dot')
  doc.schemaVersion = 44
  const dot = node('vector', 0, 0, 2, 2)
  dot.strokes[0].cap = 'round'
  dot.strokes[0].width = 2
  dot.vectorGeometry = { fillRule: 'nonzero', fill: [], stroke: [{ move: [1, 1] }] }
  doc.nodes[dot.id] = dot
  doc.pages[0].children.push(dot.id)
  const reopened = importFig(export_fig_json(JSON.stringify(doc))).document
  const engine = new VectorEngine()
  try {
    const pixels = (d: typeof doc) => {
      engine.load_document(JSON.stringify(d))
      return engine.render_rgba(JSON.stringify({
        pageId: d.pages[0].id, width: 32, height: 32, transparent: true,
        view: { x: 8, y: 8, zoom: 8 }, rasterProfile: 'analytic',
      })).slice()
    }
    const expected = pixels(doc)
    expect(expected.some((v, i) => i % 4 === 3 && v > 0)).toBe(true)
    expect(pixels(reopened)).toEqual(expected)
  } finally { engine.free() }
})
