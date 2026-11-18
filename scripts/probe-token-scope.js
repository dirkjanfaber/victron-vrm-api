#!/usr/bin/env node
'use strict'

// Prints the HTTP status of the endpoints this node uses for one access
// token, to see what a token scope allows. GET requests only.
//
//   VRM_TOKEN=... node scripts/probe-token-scope.js [baseUrl]
//
// baseUrl defaults to the production API. Site and user IDs are not printed.

const baseUrl = process.argv[2] || 'https://vrmapi.victronenergy.com/v2'
const token = process.env.VRM_TOKEN

if (!token) {
  console.error('Set VRM_TOKEN')
  process.exit(1)
}

async function get (path) {
  const response = await fetch(baseUrl + path, {
    headers: { 'X-Authorization': `Token ${token}`, accept: 'application/json' }
  })
  let data = null
  try { data = await response.json() } catch (err) {}
  return { status: response.status, data }
}

function report (template, { status, data }) {
  const errors = typeof data?.errors === 'string' ? data.errors : JSON.stringify(data?.errors ?? '')
  const detail = status >= 300 && data ? ` ${data.error_code || ''} ${errors}`.trimEnd() : ''
  console.log(`${String(status).padEnd(4)} ${template}${detail}`)
}

async function main () {
  const me = await get('/users/me')
  report('/users/me', me)

  const user = me.data?.user
  const userId = user?.id
  const tokenId = user?.idAccessToken

  if (!userId) {
    console.log('-- no user id from /users/me; skipping /users/{idUser}/... and /installations/{idSite}/...')
    return
  }

  const installations = await get(`/users/${userId}/installations`)
  report('/users/{idUser}/installations', installations)

  const tokens = await get(`/users/${userId}/accesstokens`)
  report('/users/{idUser}/accesstokens', tokens)
  const own = tokens.data?.tokens?.find(t => t.idAccessToken === tokenId)
  if (own) console.log(`-- this token's scope: ${own.scopes}`)

  for (const path of ['info', 'settings', 'notifications', 'notification-channels']) {
    report(`/users/{idUser}/${path}`, await get(`/users/${userId}/${path}`))
  }

  const siteId = installations.data?.records?.[0]?.idSite
  if (!siteId) {
    console.log('-- no installation found; skipping /installations/{idSite}/...')
    return
  }
  for (const path of ['system-overview', 'stats?type=live_feed', 'alarms', 'widgets/BatterySummary', 'dynamic-ess-settings']) {
    report(`/installations/{idSite}/${path}`, await get(`/installations/${siteId}/${path}`))
  }
}

main().catch(err => {
  console.error(err.cause?.message || err.message)
  process.exit(1)
})
