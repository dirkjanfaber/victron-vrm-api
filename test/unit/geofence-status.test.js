// test/unit/geofence-status.test.js
const helper = require('node-red-node-test-helper')
const configNode = require('../../src/nodes/config-vrm-api.js')
const vrmApiNode = require('../../src/nodes/vrm-api.js')

helper.init(require.resolve('node-red'))

const flow = [
  { id: 'config1', type: 'config-vrm-api', name: 'Test Config' },
  {
    id: 'vrm1',
    type: 'vrm-api',
    name: 'Test geofence',
    vrm: 'config1',
    api_type: 'installations',
    installations: 'post-geofence',
    idSite: '102195',
    wires: [['helper1']]
  },
  { id: 'helper1', type: 'helper' }
]

const credentials = { config1: { token: 'test_token_64_characters_long_abcdef0123456789abcdef012345' } }

const circle = { type: 'circle', radius: 500, center: { lat: 53.2, lng: 5.64 } }

describe('Geofence', () => {
  beforeEach((done) => {
    helper.startServer(done)
  })

  afterEach((done) => {
    helper.unload()
    helper.stopServer(done)
  })

  function send (installations, payload, answer, onOutput) {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue(JSON.stringify(answer))
    })

    helper.load([configNode, vrmApiNode], [{ ...flow[0] }, { ...flow[1], installations }, flow[2]], credentials, () => {
      const vrmNode = helper.getNode('vrm1')
      helper.getNode('helper1').on('input', (msg) => onOutput(msg, vrmNode.status.args.map(a => a[0]).pop()))
      vrmNode.receive({ payload })
    })
  }

  it.each([
    ['geofence', 'GET', undefined, { geofence: circle, geofenceEnabled: true }, 'Geofence on'],
    ['post-geofence', 'POST', { geofence: circle, geofenceEnabled: true }, { geofence: circle, geofenceEnabled: true }, 'Geofence on'],
    ['post-geofence', 'POST', { geofenceEnabled: false }, { geofence: circle, geofenceEnabled: false }, 'Geofence off'],
    ['post-geofence', 'POST', { geofence: null, geofenceEnabled: false }, { geofence: null, geofenceEnabled: false }, 'Geofence off']
  ])('%s should %s %j to the geofence endpoint', (installations, method, payload, data, text, done) => {
    const answer = { success: true, idSite: 102195, data }
    send(installations, payload, answer, (msg, status) => {
      try {
        const [url, options] = global.fetch.mock.calls[0]
        expect(url).toMatch(/\/installations\/102195\/geofence$/)
        expect(options.method).toBe(method)
        expect(options.body && JSON.parse(options.body)).toEqual(payload)
        expect(msg.payload).toEqual(answer)
        expect(status).toEqual({ fill: 'green', shape: 'dot', text })
        done()
      } catch (err) {
        done(err)
      }
    })
  })

  it('should pass a custom call through without a geofence status', (done) => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue(JSON.stringify({ success: true }))
    })
    helper.load([configNode, vrmApiNode], flow, credentials, () => {
      const vrmNode = helper.getNode('vrm1')
      helper.getNode('helper1').on('input', (msg) => {
        try {
          expect(msg.payload).toEqual({ success: true })
          expect(vrmNode.status.args.map(a => a[0]).pop()).toEqual({ fill: 'green', shape: 'dot', text: 'Ok' })
          done()
        } catch (err) {
          done(err)
        }
      })
      vrmNode.receive({ query: 'users/me', method: 'GET' })
    })
  })
})
