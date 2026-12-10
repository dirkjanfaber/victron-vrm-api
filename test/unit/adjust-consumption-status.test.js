// test/unit/adjust-consumption-status.test.js
const helper = require('node-red-node-test-helper')
const configNode = require('../../src/nodes/config-vrm-api.js')
const vrmApiNode = require('../../src/nodes/vrm-api.js')

helper.init(require.resolve('node-red'))

const flow = [
  { id: 'config1', type: 'config-vrm-api', name: 'Test Config' },
  {
    id: 'vrm1',
    type: 'vrm-api',
    name: 'Test adjust consumption',
    vrm: 'config1',
    api_type: 'installations',
    installations: 'post-adjust-consumption',
    idSite: '102195',
    wires: [['helper1']]
  },
  { id: 'helper1', type: 'helper' }
]

const credentials = { config1: { token: 'test_token_64_characters_long_abcdef0123456789abcdef012345' } }

describe('Adjust consumption status', () => {
  beforeEach((done) => {
    helper.startServer(done)
  })

  afterEach((done) => {
    helper.unload()
    helper.stopServer(done)
  })

  it.each([
    ['every hour when entries set different fields',
      { payload: [{ offset: 1, base: 2000 }, { offset: 2, ev: 500 }, { offset: 3, ev: 300, hp: 200 }] }, '3 hours adjusted'],
    ['only entries with a timestamp in a raw body',
      { payload: { vrm_consumption_fc_adj: [{ ts: 1, value: 1 }, { ts: 2, value: 2 }] } }, '0 hours adjusted'],
    ['an adjustment when msg.reset is null',
      { payload: { offset: 1, ev: 500 }, reset: null }, '1 hour adjusted']
  ])('should count %s', (_, input, text) => new Promise((resolve, reject) => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue(JSON.stringify({ success: true }))
    })

    helper.load([configNode, vrmApiNode], flow, credentials, () => {
      const vrmNode = helper.getNode('vrm1')

      helper.getNode('helper1').on('input', () => {
        try {
          const statusCalls = vrmNode.status.args.map(a => a[0])
          expect(statusCalls[statusCalls.length - 1]).toEqual({ fill: 'green', shape: 'dot', text })
          resolve()
        } catch (err) {
          reject(err)
        }
      })

      vrmNode.receive(input)
    })
  }))
})
