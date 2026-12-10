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

describe('Set geofence status', () => {
  beforeEach((done) => {
    helper.startServer(done)
  })

  afterEach((done) => {
    helper.unload()
    helper.stopServer(done)
  })

  function send (payload, onOutput) {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue(JSON.stringify({ success: true }))
    })

    helper.load([configNode, vrmApiNode], flow, credentials, () => {
      const vrmNode = helper.getNode('vrm1')
      helper.getNode('helper1').on('input', (msg) => onOutput(msg, vrmNode.status.args.map(a => a[0]).pop()))
      vrmNode.receive({ payload })
    })
  }

  it.each([
    [{ lat: 53.2, lng: 5.64, radius: 500 }, 'Geofence on'],
    [{ enabled: true }, 'Geofence on'],
    [{ enabled: false }, 'Geofence off']
  ])('should POST %j to settings and show "%s"', (payload, text, done) => {
    send(payload, (msg, status) => {
      try {
        const [url, options] = global.fetch.mock.calls[0]
        expect(url).toMatch(/\/installations\/102195\/settings$/)
        expect(options.method).toBe('POST')
        const body = JSON.parse(options.body)
        expect(body.geofenceEnabled).toBe(text === 'Geofence on')
        expect('geofence' in body).toBe('radius' in payload)
        expect(msg.payload).toEqual({ success: true })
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

  it('should show a validation error without calling VRM', (done) => {
    send({ lat: 0, lng: 0, radius: -1 }, (msg, status) => {
      try {
        const message = '"radius" must be a number of metres above 0, got -1'
        expect(global.fetch).not.toHaveBeenCalled()
        expect(msg.payload).toEqual({ error: message })
        expect(status).toEqual({ fill: 'red', shape: 'dot', text: message })
        done()
      } catch (err) {
        done(err)
      }
    })
  })
})
