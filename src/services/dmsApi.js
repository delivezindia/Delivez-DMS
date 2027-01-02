import { DMS_API_URL } from '@/config/env.js'

/* =========================================================
   DMS backend client (Backend/src/dms, /api/dms/v1).
   - Access token: memory only (15 min). Refresh token: localStorage when "Keep me signed in", else sessionStorage.
   - One refresh at a time; a 401 refreshes once and retries. If the session can't be renewed, listeners
     registered with onSessionEnd() are told and the stored session is cleared.
   - Another tab may rotate the refresh token first: a 409 (just rotated) waits for that tab to save the new token
     and retries with it. A 409 never ends the session (it is still valid).
   - 403 with reason account_inactive / no_dms_access (access removed or account switched off) ends the session.
========================================================= */
export const REFRESH_KEY = 'dms_refresh'
export const USER_KEY = 'dms_user'

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message)
    this.status = status
    this.data = data
  }
}

let access = null
let accessUntil = 0
let refreshing = null
let epoch = 0 // bumped whenever this tab's session is cleared or replaced; a refresh started earlier must not write back
const listeners = new Set()

// this tab's own session (sessionStorage) wins over a "Keep me signed in" one shared by all tabs
const stores = () => [sessionStorage, localStorage]
export const storedRefresh = () => {
  for (const s of stores()) {
    const t = s.getItem(REFRESH_KEY)
    if (t) return { token: t, store: s }
  }
  return null
}
/* A duplicated browser tab copies sessionStorage, so both tabs would share one refresh token and the first rotation
   would end the session in the other (reuse detection). Each tab keeps an id in sessionStorage and answers on a
   BroadcastChannel; a tab that finds its copied id still answered by a live tab is a copy and drops the copied
   per-tab session (it signs in on its own). A reload keeps the session: the old page is gone and nobody answers. */
const TAB_KEY = 'dms_tab'
let tabReady = Promise.resolve()
try {
  if (typeof BroadcastChannel !== 'undefined') {
    const copied = sessionStorage.getItem(TAB_KEY)
    const mine = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`
    sessionStorage.setItem(TAB_KEY, mine)
    const ch = new BroadcastChannel('dms_tabs')
    ch.addEventListener('message', (e) => {
      if (e.data?.type === 'who' && e.data.id === mine) ch.postMessage({ type: 'here', id: mine })
    })
    if (copied && sessionStorage.getItem(REFRESH_KEY)) {
      tabReady = new Promise((resolve) => {
        const timer = setTimeout(resolve, 300)
        ch.addEventListener('message', (e) => {
          if (e.data?.type !== 'here' || e.data.id !== copied) return
          clearTimeout(timer)
          sessionStorage.removeItem(REFRESH_KEY)
          sessionStorage.removeItem(USER_KEY)
          resolve()
        })
        ch.postMessage({ type: 'who', id: copied })
      })
    }
  }
} catch {
  /* storage blocked: nothing to protect */
}

export const getAccessToken = () => (access && Date.now() < accessUntil ? access : null)
/** forget this tab's access token (another tab switched the signed-in user) */
export const dropAccess = () => {
  access = null
  accessUntil = 0
}
const ACCOUNT_OFF = ['account_inactive', 'no_dms_access']
const accountOff = (e) => e?.status === 403 && ACCOUNT_OFF.includes(e.data?.reason)

function keepTokens({ accessToken, refreshToken, expiresIn }, store) {
  access = accessToken
  accessUntil = Date.now() + Math.max(30, (Number(expiresIn) || 900) - 30) * 1000
  if (refreshToken && store) store.setItem(REFRESH_KEY, refreshToken)
}

/** saves a new session (after the code step); the user snapshot goes to the same storage */
export function saveSession(tokens, remember, user) {
  // this tab's old session goes; another user's "Keep me signed in" session stays unless this one replaces it
  clearSession(remember ? 'all' : sessionStorage)
  const store = remember ? localStorage : sessionStorage
  keepTokens(tokens, store)
  if (user) store.setItem(USER_KEY, JSON.stringify(user))
}
export function saveUser(user) {
  const s = storedRefresh()?.store
  if (s) s.setItem(USER_KEY, JSON.stringify(user))
}
/** clears this tab's session only: a per-tab session never wipes another user's "Keep me signed in" one.
    which: 'own' (the store holding this tab's session), a given store, or 'all' */
export function clearSession(which = 'own') {
  epoch++
  access = null
  accessUntil = 0
  const own = which === 'own' ? storedRefresh()?.store : which
  for (const s of stores()) {
    if (which === 'all' || s === own) {
      s.removeItem(REFRESH_KEY)
      s.removeItem(USER_KEY)
    }
    s.removeItem('dms_token')
  }
}
export const onSessionEnd = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const endSession = (reason) => {
  clearSession()
  listeners.forEach((fn) => fn(reason))
}

async function raw(path, { method = 'GET', body, token, query } = {}) {
  const qs = query ? `?${new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString()}` : ''
  let res
  try {
    res = await fetch(`${DMS_API_URL}${path}${qs}`, {
      method,
      headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'omit',
      cache: 'no-store',
    })
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0)
  }
  let json = null
  try {
    json = await res.json()
  } catch {
    /* empty or non-JSON body */
  }
  if (!res.ok || json?.status === false) {
    const msg = json?.message || (res.status >= 500 ? 'The server had a problem. Try again in a moment.' : `Request failed (${res.status}).`)
    throw new ApiError(msg, res.status, json?.data ?? null)
  }
  return json?.data ?? null
}

/** renews the access token with the stored refresh token (single flight) */
export function refresh() {
  if (refreshing) return refreshing
  refreshing = (async () => {
    await tabReady
    const run = async (retry) => {
      const cur = storedRefresh()
      if (!cur) throw new ApiError('Sign in required.', 401)
      const started = epoch
      try {
        const tokens = await raw('/auth/refresh', { method: 'POST', body: { refreshToken: cur.token } })
        // signed out (or another account signed in) while this was on the way: don't bring the old session back
        if (started !== epoch || cur.store.getItem(REFRESH_KEY) !== cur.token) {
          const stale = new ApiError('Sign in required.', 401)
          stale.stale = true
          stale.tokens = { accessToken: tokens?.accessToken } // only for logout to end that session
          throw stale
        }
        keepTokens(tokens, cur.store)
      } catch (e) {
        // 409: another tab rotated this token a moment ago; wait (up to 3 s) for it to save the new one, then use it
        if (e.status === 409 && retry) {
          for (let i = 0; i < 15; i++) {
            await new Promise((r) => setTimeout(r, 200))
            if (storedRefresh()?.token !== cur.token) return run(false)
          }
        }
        throw e
      }
    }
    try {
      await run(true)
    } catch (e) {
      if (!e.stale && (e.status === 401 || accountOff(e))) endSession(e.message)
      throw e
    }
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

/* a change saved on the server: listeners (the sidebar badges) load their counts again */
export const DMS_WRITE = 'dms:write'
const wrote = (opts, r) => {
  if (opts.method && opts.method !== 'GET' && typeof window !== 'undefined') window.dispatchEvent(new Event(DMS_WRITE))
  return r
}

/** authenticated call: refreshes when needed, retries once after a 401 */
export async function api(path, opts = {}) {
  if (!getAccessToken()) await refresh()
  try {
    return wrote(opts, await raw(path, { ...opts, token: getAccessToken() }))
  } catch (e) {
    if (accountOff(e)) endSession(e.message)
    if (e.status !== 401) throw e
    await refresh()
    try {
      return wrote(opts, await raw(path, { ...opts, token: getAccessToken() }))
    } catch (e2) {
      if (e2.status === 401 || accountOff(e2)) endSession(e2.message)
      throw e2
    }
  }
}

/* ── sign-in and password reset (no token) ── */
export const authApi = {
  login: (identifier, password) => raw('/auth/login', { method: 'POST', body: { identifier, password } }),
  verify: (challengeId, otp, remember = false) => raw('/auth/verify-otp', { method: 'POST', body: { challengeId, otp, remember: remember === true } }),
  resend: (challengeId) => raw('/auth/resend-otp', { method: 'POST', body: { challengeId } }),
  forgot: (identifier) => raw('/auth/password/forgot', { method: 'POST', body: { identifier } }),
  forgotResend: (challengeId) => raw('/auth/password/resend-otp', { method: 'POST', body: { challengeId } }),
  forgotVerify: (challengeId, otp) => raw('/auth/password/verify-otp', { method: 'POST', body: { challengeId, otp } }),
  reset: (resetToken, password) => raw('/auth/password/reset', { method: 'POST', body: { resetToken, password } }),
  me: () => api('/me'),
  sessions: () => api('/auth/sessions'),
  endSession: (id) => api(`/auth/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  logoutAll: () => api('/auth/logout-all', { method: 'POST' }),
  /** ends the session on the server. Local tokens are cleared at once; an expired access token is renewed first
      with the refresh token taken before clearing, so the server session never stays open. */
  logout: async () => {
    let t = getAccessToken()
    const r = storedRefresh()
    const pending = refreshing
    clearSession()
    try {
      // a renewal already on the way rotates the token: its (discarded) new access token ends the server session
      if (!t && pending) t = await pending.then(getAccessToken, (e) => e?.tokens?.accessToken ?? null)
      if (!t && r) t = (await raw('/auth/refresh', { method: 'POST', body: { refreshToken: r.token } }))?.accessToken
      if (t) await raw('/auth/logout', { method: 'POST', token: t })
    } catch {
      /* the session is already over or the server is unreachable: nothing left to end here */
    }
  },
}

/* ── Administration (step 1) ── */
export const adminApi = {
  roles: () => api('/roles'),
  saveRole: (key, body) => api(`/roles/${encodeURIComponent(key)}`, { method: 'PUT', body }),
  role: (key) => api(`/roles/${encodeURIComponent(key)}`),
  createRole: (body) => api('/roles', { method: 'POST', body }),
  deleteRole: (key) => api(`/roles/${encodeURIComponent(key)}`, { method: 'DELETE' }),
  users: (query) => api('/user-access', { query: { pageSize: 200, ...query } }),
  invite: (body) => api('/user-access', { method: 'POST', body }),
  candidates: (q) => api('/user-access/candidates', { query: { q } }),
  updateUser: (userId, body) => api(`/user-access/${encodeURIComponent(userId)}`, { method: 'PUT', body }),
  user: (userId) => api(`/user-access/${encodeURIComponent(userId)}`),
  settings: () => api('/settings'),
  setting: (key) => api(`/settings/${encodeURIComponent(key)}`),
  saveSetting: (key, value) => api(`/settings/${encodeURIComponent(key)}`, { method: 'PUT', body: { value } }),
  removeSetting: (key) => api(`/settings/${encodeURIComponent(key)}`, { method: 'DELETE' }),
  audit: (query) => api('/audit-log', { query }),
}

/* ── Delivery Management: scheduled deliveries, delivery slots, address intelligence ── */
export const deliveryApi = {
  scheduled: () => api('/delivery/scheduled'),
  reschedule: (orderId, body) => api(`/delivery/scheduled/${encodeURIComponent(orderId)}/reschedule`, { method: 'POST', body }),
  slots: (day) => api('/delivery/slots', { query: { day } }),
  slotAction: (body) => api('/delivery/slots', { method: 'POST', body }),
  addresses: () => api('/delivery/addresses'),
  checkAddress: (address) => api('/delivery/addresses/check', { method: 'POST', body: { address } }),
  confirmAddress: (orderId) => api(`/delivery/addresses/${encodeURIComponent(orderId)}/confirm`, { method: 'POST', body: {} }),
  shipment: (code) => api(`/delivery/shipments/${encodeURIComponent(code)}`),
  notDuplicate: (orderIds) => api('/delivery/addresses/not-duplicate', { method: 'POST', body: { orderIds } }),
  lifecycle: () => api('/delivery/lifecycle'),
  createOptions: () => api('/delivery/create/options'),
  createSkus: (clientId, warehouseCode) => api('/delivery/create/skus', { query: { clientId, warehouseCode } }),
  createPin: (pin) => api(`/delivery/create/pin/${encodeURIComponent(pin)}`),
  createDelivery: (body) => api('/delivery/create', { method: 'POST', body }),
  bulkUpload: (rows, create) => api('/delivery/bulk-upload', { method: 'POST', body: { rows, create } }),
  documents: (doc) => api('/delivery/documents', { query: { doc } }),
  document: (doc, id) => api(`/delivery/documents/${encodeURIComponent(doc)}/${encodeURIComponent(id)}`),
}

/* ── Order intake (step A, read-only): Delivez-network orders from WMS / OMS ── */
export const ordersApi = {
  summary: () => api('/orders/summary'),
  list: (query) => api('/orders', { query }),
  get: (orderId) => api(`/orders/${encodeURIComponent(orderId)}`),
}

/* ── Hub receiving (step B): Hub Operations › Inbound receiving ── */
const tripPath = (dispatchNo, hubId) => `/receiving/trips/${encodeURIComponent(dispatchNo)}/hubs/${encodeURIComponent(hubId)}`
export const receivingApi = {
  list: (query) => api('/receiving/trips', { query }),
  get: (dispatchNo, hubId) => api(tripPath(dispatchNo, hubId)),
  arrive: (dispatchNo, hubId, body) => api(`${tripPath(dispatchNo, hubId)}/arrival`, { method: 'POST', body }),
  bag: (dispatchNo, hubId, body) => api(`${tripPath(dispatchNo, hubId)}/bags`, { method: 'POST', body }),
  shipment: (dispatchNo, hubId, body) => api(`${tripPath(dispatchNo, hubId)}/shipments`, { method: 'POST', body }),
  close: (dispatchNo, hubId, body) => api(`${tripPath(dispatchNo, hubId)}/close`, { method: 'POST', body }),
  damaged: (dispatchNo, hubId, body) => api(`${tripPath(dispatchNo, hubId)}/damaged`, { method: 'POST', body }),
}

/* ── Last mile (step C): riders, run sheets (DRS), POD ── */
export const lastMileApi = {
  hubs: () => api('/lastmile/hubs'),
  riders: (query) => api('/riders', { query }),
  addRider: (body) => api('/riders', { method: 'POST', body }),
  saveRider: (code, body) => api(`/riders/${encodeURIComponent(code)}`, { method: 'PUT', body }),
  ready: (hubId) => api('/lastmile/ready', { query: { hubId } }),
  sheets: (query) => api('/run-sheets', { query }),
  sheet: (runNo) => api(`/run-sheets/${encodeURIComponent(runNo)}`),
  dispatch: (body) => api('/run-sheets', { method: 'POST', body }),
  deliver: (runNo, orderId, body) => api(`/run-sheets/${encodeURIComponent(runNo)}/items/${encodeURIComponent(orderId)}/deliver`, { method: 'POST', body }),
  fail: (runNo, orderId, body) => api(`/run-sheets/${encodeURIComponent(runNo)}/items/${encodeURIComponent(orderId)}/fail`, { method: 'POST', body }),
  close: (runNo, body) => api(`/run-sheets/${encodeURIComponent(runNo)}/close`, { method: 'POST', body }),
  // pending allocation, auto-dispatch, dispatch approval, reassignment
  pending: (hubId) => api('/lastmile/pending', { query: { hubId } }),
  allocate: (body) => api('/lastmile/allocate', { method: 'POST', body }),
  autoPlan: (hubId) => api('/lastmile/auto-plan', { query: { hubId } }),
  autoRun: (body) => api('/lastmile/auto-dispatch', { method: 'POST', body }),
  requests: (hubId) => api('/dispatch-requests', { query: { hubId } }),
  decide: (reqNo, body) => api(`/dispatch-requests/${encodeURIComponent(reqNo)}/decision`, { method: 'POST', body }),
  reassign: (runNo, body) => api(`/run-sheets/${encodeURIComponent(runNo)}/reassign`, { method: 'POST', body }),
  reassignments: (hubId) => api('/reassignments', { query: { hubId } }),
  // dispatch workspace: queue, crew and vehicles of a station; the best rider for a selection; dispatch / override
  workspace: (hubId) => api('/lastmile/workspace', { query: { hubId } }),
  wsMatch: (hubId, orderIds) => api('/lastmile/workspace/match', { method: 'POST', body: { hubId, orderIds } }),
  wsDispatch: (body) => api('/lastmile/workspace/dispatch', { method: 'POST', body }),
}

/* Step D: NDR decisions, station counter pickup, return to origin, COD bank deposits and hub cash */
export const exceptionsApi = {
  ndr: (query) => api('/ndr', { query }),
  act: (id, body) => api(`/ndr/${encodeURIComponent(id)}/action`, { method: 'POST', body }),
  reply: (id, reply) => api(`/ndr/${encodeURIComponent(id)}/reply`, { method: 'POST', body: { reply } }),
  remind: (id) => api(`/ndr/${encodeURIComponent(id)}/reminder`, { method: 'POST', body: {} }),
  // exception cases (and Workflow simulator) and interception
  cases: (query) => api('/exception-cases', { query }),
  case: (caseNo) => api(`/exception-cases/${encodeURIComponent(caseNo)}`),
  caseAct: (caseNo, body) => api(`/exception-cases/${encodeURIComponent(caseNo)}/action`, { method: 'POST', body }),
  icpBoard: () => api('/interception'),
  icpFind: (code) => api('/interception/find', { query: { code } }),
  icp: (code, act) => api('/interception', { method: 'POST', body: { code, act } }),
  icpRelease: (id) => api(`/interception/holds/${encodeURIComponent(id)}/release`, { method: 'POST', body: {} }),
  counter: (hubId, status) => api('/counter-pickups', { query: { hubId, ...(status ? { status } : {}) } }),
  handover: (id, body) => api(`/counter-pickups/${encodeURIComponent(id)}/handover`, { method: 'POST', body }),
  counterRto: (id, body) => api(`/counter-pickups/${encodeURIComponent(id)}/rto`, { method: 'POST', body: body || {} }),
  rto: (query) => api('/rto', { query }),
  rtoHandover: (body) => api('/rto/handover', { method: 'POST', body }),
  rtoRetry: (orderId) => api(`/rto/${encodeURIComponent(orderId)}/wms-return`, { method: 'POST', body: {} }),
}
export const cashApi = {
  deposits: (query) => api('/cash/deposits', { query }),
  create: (body) => api('/cash/deposits', { method: 'POST', body }),
  reference: (depositNo, body) => api(`/cash/deposits/${encodeURIComponent(depositNo)}/reference`, { method: 'PUT', body }),
  decide: (depositNo, body) => api(`/cash/deposits/${encodeURIComponent(depositNo)}/decision`, { method: 'POST', body }),
  hubs: (query) => api('/cash/hubs', { query }),
}

/* Step E (read-only): shipment tracking and custody, re-attempts, crew cash, OTP log */
export const trackingApi = {
  track: (code) => api(`/tracking/${encodeURIComponent(code)}`),
  recent: () => api('/tracking/recent'),
  crew: (hubId) => api('/tracking/crew', { query: { hubId } }),
  reattempts: (query) => api('/reattempts', { query }),
  crewCash: (query) => api('/cash/crew', { query }),
  otpLog: (query) => api('/pod/otp-log', { query }),
  photos: (query) => api('/pod/photos', { query }),
  podConfig: () => api('/pod/config'),
  podSet: (biz, key, on) => api(`/pod/config/${encodeURIComponent(biz)}`, { method: 'PUT', body: { key, on } }),
  signatures: (query) => api('/pod/signatures', { query }),
}

// Reverse pickup (step G): customer returns collected by station riders
const rvPath = (no, step) => `/reverse-pickups/${encodeURIComponent(no)}/${step}`
export const reverseApi = {
  list: (hubId) => api('/reverse-pickups', { query: hubId ? { hubId } : {} }),
  assign: (no, riderCode) => api(rvPath(no, 'assign'), { method: 'POST', body: { riderCode } }),
  pickedUp: (no, checks, note) => api(rvPath(no, 'picked-up'), { method: 'POST', body: { checks, note } }),
  qcFailed: (no, note) => api(rvPath(no, 'qc-failed'), { method: 'POST', body: { note } }),
  notPicked: (no, reason, note) => api(rvPath(no, 'not-picked'), { method: 'POST', body: { reason, note } }),
  ship: (no) => api(rvPath(no, 'ship'), { method: 'POST' }),
}

// Sidebar badges: live work-queue counts for the menus the role can view, keyed by sub-menu path
export const menuApi = {
  counts: () => api('/menu-counts'),
}

// Header inboxes (Approval inbox, Task inbox, Notifications) on live data; an approval decision is saved for everyone
export const inboxApi = {
  get: () => api('/inbox'),
  decide: (key, decision) => api(`/approvals/${encodeURIComponent(key)}/decision`, { method: 'POST', body: { decision } }),
}

// Control Tower (step E2): network overview, hub picker and one hub's board
export const towerApi = {
  overview: (query) => api('/tower/overview', { query }),
  hubs: () => api('/tower/hubs'),
  hub: (query) => api('/tower/hub', { query }),
  national: (query) => api('/tower/national', { query }),
  business: (query) => api('/tower/business', { query }),
  city: (query) => api('/tower/city', { query }),
  region: (query) => api('/tower/region', { query }),
  slaRule: () => api('/tower/sla-rule'),
}

/* Alert centre + war room (step I-2): alerts from the live network, with their state kept on the server */
const alertPath = (key, step) => `/alerts/${encodeURIComponent(key)}/${step}`
export const alertsApi = {
  list: (query) => api('/alerts', { query }),
  raise: (body) => api('/alerts', { method: 'POST', body }),
  acknowledge: (key, query) => api(alertPath(key, 'acknowledge'), { method: 'POST', body: {}, query }),
  assign: (key, body, query) => api(alertPath(key, 'assign'), { method: 'POST', body, query }),
  escalate: (key, query) => api(alertPath(key, 'escalate'), { method: 'POST', body: {}, query }),
  resolve: (key, body, query) => api(alertPath(key, 'resolve'), { method: 'POST', body, query }),
}

// Pickup management (step P): merchant pickups, the first mile
const pkPath = (no, step) => `/pickups/${encodeURIComponent(no)}/${step}`
const post = (path, body) => api(path, { method: 'POST', body: body || {} })
/* Courier bags (step K): the WMS bags, worked on with the WMS bagging functions */
const bagPath = (no, step = '') => `/bags/${encodeURIComponent(no)}${step ? `/${step}` : ''}`
export const bagApi = {
  list: () => api('/bags'),
  // bag receiving (seal read), bag transfer, bag inventory
  receiving: (hubId) => api('/bag-receiving', { query: { hubId } }),
  readSeal: (body) => post('/bag-receiving/seal', body),
  transfer: () => api('/bag-transfer'),
  inventory: () => api('/bag-inventory'),
  sendEmpty: (hubId) => post('/bag-inventory/send', { hubId }),
  // de-bagging: bags received with the seal read, opened and reconciled
  debag: () => api('/de-bagging'),
  debagGet: (no) => api(`/de-bagging/${encodeURIComponent(no)}`),
  debagScan: (no, code) => post(`/de-bagging/${encodeURIComponent(no)}/scan`, { code }),
  debagDone: (no, seal) => post(`/de-bagging/${encodeURIComponent(no)}/complete`, { seal: seal || '' }),
  options: (warehouseId) => api('/bags/options', { query: warehouseId ? { warehouseId } : {} }),
  get: (no) => api(bagPath(no)),
  eligible: (no) => api(bagPath(no, 'eligible')),
  create: (body) => post('/bags', body),
  scan: (no, code) => post(bagPath(no, 'scan'), { code }),
  remove: (no, code) => post(bagPath(no, 'remove'), { code }),
  close: (no) => post(bagPath(no, 'close')),
  reopen: (no) => post(bagPath(no, 'reopen')),
  discard: (no) => post(bagPath(no, 'discard')),
  seal: (no, body) => post(bagPath(no, 'seal'), body),
}

/* Hub operations › Sorting by destination hub: bag a chute (bags closed, sealed in Bag sealing) */
// Transport management (read-only): WMS trips with Delivez shipments, the movement chain, first and last mile
// Fleet management, Group A: the vehicle master, live vehicle state, reservations (Backend src/dms/services/fleet.js)
const fleetV = (reg) => `/fleet/vehicles/${encodeURIComponent(reg)}`
export const fleetApi = {
  vehicles: (days) => api(`/fleet/vehicles?days=${encodeURIComponent(days || 7)}`),
  add: (body) => post('/fleet/vehicles', body),
  assets: () => api('/fleet/assets'),
  recoveries: () => api('/fleet/recoveries'),
  recoverItem: (refNo, key) => post(`/fleet/recoveries/${encodeURIComponent(refNo)}/items`, { key, done: true }),
  escalateRecovery: (refNo) => post(`/fleet/recoveries/${encodeURIComponent(refNo)}/escalate`),
  closeRecovery: (refNo) => post(`/fleet/recoveries/${encodeURIComponent(refNo)}/close`),
  edit: (reg, body) => post(fleetV(reg), body),
  status: (reg, status) => post(`${fleetV(reg)}/status`, { status }),
  reserve: (body) => post('/fleet/reservations', body),
  cancel: (refNo) => post(`/fleet/reservations/${encodeURIComponent(refNo)}/cancel`),
  maintenance: () => api('/fleet/maintenance'),
  inspect: (body) => post('/fleet/inspections', body),
  openJob: (body) => post('/fleet/jobs', body),
  bookService: (regNo) => post('/fleet/services/book', { regNo }),
  addPart: (ref, body) => post(`/fleet/jobs/${encodeURIComponent(ref)}/parts`, body),
  addLabour: (ref) => post(`/fleet/jobs/${encodeURIComponent(ref)}/labour`),
  passQc: (ref, items) => post(`/fleet/jobs/${encodeURIComponent(ref)}/qc`, { items }),
  closeJob: (ref, body) => post(`/fleet/jobs/${encodeURIComponent(ref)}/close`, body),
  report: (body) => post('/fleet/breakdowns', body),
  help: (ref) => post(`/fleet/breakdowns/${encodeURIComponent(ref)}/help`),
  replace: (ref) => post(`/fleet/breakdowns/${encodeURIComponent(ref)}/replace`),
  resolve: (ref) => post(`/fleet/breakdowns/${encodeURIComponent(ref)}/resolve`),
  // Group C: accidents and claims, insurance, fuel, tyres (Backend src/dms/services/fleetRecords.js)
  records: () => api('/fleet/records'),
  accident: (body) => post('/fleet/accidents', body),
  claimNext: (claimNo, from) => post(`/fleet/claims/${encodeURIComponent(claimNo)}/next`, { from }),
  renewInsurance: (reg) => post(`${fleetV(reg)}/insurance/renew`),
  addFuel: (body) => post('/fleet/fuel', body),
  replaceTyre: (reg, position) => post(`${fleetV(reg)}/tyres/replace`, { position }),
}
// Crew management, Group A: crew directory, profile and employee records (Backend src/dms/services/crew.js)
const crewP = (code) => `/crew/${encodeURIComponent(code)}`
export const crewApi = {
  list: () => api('/crew'),
  profile: (code) => api(crewP(code)),
  add: (body) => post('/crew', body),
  verify: (code) => post(`${crewP(code)}/documents/verify`),
  // Group B: roster, relievers, shift replacement, attendance, overtime, leave (Backend src/dms/services/crewTime.js)
  care: () => api('/crew/care'),
  asset: (empCode, kind, action) => post(`/crew/${encodeURIComponent(empCode)}/assets/${encodeURIComponent(kind)}`, { action }),
  train: (empCode, course, pass) => post(`/crew/${encodeURIComponent(empCode)}/training/${encodeURIComponent(course)}`, { pass }),
  renewLicence: (empCode) => post(`/crew/${encodeURIComponent(empCode)}/licence/renew`),
  complianceTraining: (empCode) => post(`/crew/${encodeURIComponent(empCode)}/compliance-training`),
  incident: (body) => post('/crew/incidents', body),
  closeIncident: (refNo) => post(`/crew/incidents/${encodeURIComponent(refNo)}/close`),
  sosHelp: (refNo) => post(`/crew/sos/${encodeURIComponent(refNo)}/help`),
  sosResolve: (refNo) => post(`/crew/sos/${encodeURIComponent(refNo)}/resolve`),
  custody: () => api('/crew/custody'),
  issueVehicle: (regNo, body) => post(`/crew/custody/${encodeURIComponent(regNo)}/issue`, body),
  returnVehicle: (regNo, body) => post(`/crew/custody/${encodeURIComponent(regNo)}/return`, body),
  payroll: (days) => api(`/crew/payroll?days=${encodeURIComponent(days || 7)}`),
  payCycle: (body) => post('/crew/payroll/cycles', body),
  payInputs: () => post('/crew/payroll/send'),
  work: (days) => api(`/crew/work?days=${encodeURIComponent(days || 7)}`),
  time: (from, days) => api(`/crew/time?from=${encodeURIComponent(from || '')}&days=${encodeURIComponent(days || 7)}`),
  setShift: (empCode, day, shift) => post('/crew/roster', { empCode, day, shift }),
  publish: (body) => post('/crew/roster/publish', body),
  addCover: (hubId, day) => post('/crew/covers', { hubId, day }),
  fillCovers: (from) => post('/crew/covers/fill', { from }),
  replace: (gap, cover) => post('/crew/replacements', { gap, cover }),
  decideReplace: (refNo, approve) => post(`/crew/replacements/${encodeURIComponent(refNo)}/decision`, { approve }),
  checkIn: (code, method) => post(`${crewP(code)}/attendance/check-in`, method ? { method } : {}),
  brk: (code, action) => post(`${crewP(code)}/attendance/break`, { action }),
  checkOut: (code) => post(`${crewP(code)}/attendance/check-out`),
  setStatus: (code, status) => post(`${crewP(code)}/attendance/status`, { status }),
  stop: (code) => post(`${crewP(code)}/attendance/stop`),
  decideOt: (code, day, approve) => post(`${crewP(code)}/overtime/${encodeURIComponent(day)}/decision`, { approve }),
  exportOt: () => post('/crew/overtime/export'),
  leave: (body) => post('/crew/leave', body),
  decideLeave: (id, approve) => post(`/crew/leave/${encodeURIComponent(id)}/decision`, { approve }),
}
const tmTrip = (no, step) => `/transport/trips/${encodeURIComponent(no)}/${step}`
export const transportApi = {
  trips: () => api('/transport/trips'),
  overview: () => api('/transport/overview'),
  firstMile: () => api('/transport/first-mile'),
  lastMile: () => api('/transport/last-mile'),
  planData: () => api('/transport/plan-data'),
  backhaul: () => api('/transport/backhaul'),
  plan: (body) => post('/transport/trips', body),
  incident: (no, body) => post(tmTrip(no, 'incidents'), body),
  resolve: (refNo) => post(`/transport/incidents/${encodeURIComponent(refNo)}/resolve`),
  close: (no, body) => post(tmTrip(no, 'close'), body),
  approveExpense: (no) => post(tmTrip(no, 'expense/approve')),
  lr: (no) => post(tmTrip(no, 'lr')),
  partB: (no) => post(tmTrip(no, 'part-b')),
  vehicleType: (no, vehicleType) => post(tmTrip(no, 'vehicle-type'), { vehicleType }),
  relayPlan: (no, driver) => post(tmTrip(no, 'relay/plan'), { driver }),
  relayDone: (no, driver) => post(tmTrip(no, 'relay/done'), driver ? { driver } : {}),
  backhaulGo: (no) => post(tmTrip(no, 'backhaul')),
  addSchedule: (body) => post('/transport/schedules', body),
  generate: () => post('/transport/schedules/generate'),
  toggleSchedule: (code, active) => post(`/transport/schedules/${encodeURIComponent(code)}/toggle`, { active }),
}

// Resource assignment: vehicle matching and driver assignment on planned trips
const raTrip = (no, step) => `/resource-assignment/trips/${encodeURIComponent(no)}/${step}`
export const resourceApi = {
  board: () => api('/resource-assignment'),
  vehicles: (no) => api(raTrip(no, 'vehicles')),
  match: (no, body) => post(raTrip(no, 'vehicle'), body),
  drivers: (no) => api(raTrip(no, 'drivers')),
  assign: (no, key) => post(raTrip(no, 'driver'), { key }),
  coDriver: (no, key) => post(raTrip(no, 'co-driver'), { key }),
}

export const hubOpsApi = {
  bagChute: (body) => post('/hubops/chutes/bag', body),
  manifests: () => api('/hubops/manifests'),
  overview: () => api('/hubops/overview'),
  // hub master: the DMS profile of a Delivez hub (code and docks come from Hub Management)
  hubMaster: () => api('/hubops/hub-master'),
  saveHubProfile: (hubId, body) => api(`/hubops/hub-master/${encodeURIComponent(hubId)}`, { method: 'PUT', body }),
  // dock appointments and the gate / yard visits of a Delivez hub
  docks: (hubId) => api('/hubops/docks', { query: { hubId } }),
  bookDock: (hubId, tripRef, kind) => post('/hubops/docks/book', { hubId, tripRef, kind }),
  apptCheckIn: (no) => post(`/hubops/docks/${encodeURIComponent(no)}/check-in`, {}),
  apptDone: (no) => post(`/hubops/docks/${encodeURIComponent(no)}/done`, {}),
  yard: (hubId) => api('/hubops/yard', { query: { hubId } }),
  yardStep: (body) => post('/hubops/yard/step', body),
  // unloading, cross-docking and hub inventory of a Delivez hub
  unloading: (hubId) => api('/hubops/unloading', { query: { hubId } }),
  saveUnload: (ref, body) => api(`/hubops/unloading/${encodeURIComponent(ref)}`, { method: 'PUT', body }),
  completeUnload: (ref, hubId) => post(`/hubops/unloading/${encodeURIComponent(ref)}/complete`, { hubId }),
  crossDock: () => api('/hubops/cross-dock'),
  crossDockBag: (bagNo) => post(`/hubops/cross-dock/${encodeURIComponent(bagNo)}`, {}),
  hubInventory: (hubId) => api('/hubops/hub-inventory', { query: { hubId } }),
  countAsset: (body) => post('/hubops/hub-inventory/count', body),
  replenishAsset: (hubId, type) => post('/hubops/hub-inventory/replenish', { hubId, type }),
  returns: () => api('/hubops/returns'),
  transfers: () => api('/hubops/transfers'),
  // station line-haul (Delivez Biz shipments for another station): transfers between delivery stations
  lineHaul: () => api('/hubops/line-haul'),
  lhStart: (fromHubId, toHubId) => post('/hubops/line-haul', { fromHubId, toHubId }),
  lhLoad: (no, code, remove = false) => post(`/hubops/line-haul/${encodeURIComponent(no)}/load`, { code, remove }),
  lhDispatch: (no, body) => post(`/hubops/line-haul/${encodeURIComponent(no)}/dispatch`, body),
  lhCancel: (no) => post(`/hubops/line-haul/${encodeURIComponent(no)}/cancel`, {}),
  lhArrive: (no, sealNo) => post(`/hubops/line-haul/${encodeURIComponent(no)}/arrive`, { sealNo }),
  lhReceive: (no, code, damaged = false) => post(`/hubops/line-haul/${encodeURIComponent(no)}/receive`, { code, damaged }),
  lhClose: (no, note) => post(`/hubops/line-haul/${encodeURIComponent(no)}/close`, { note }),
  // outbound loading (scanning) and warehouse handover, on the WMS trips
  loading: (warehouseId) => api('/hubops/loading', { query: { warehouseId } }),
  loadScan: (tripNo, code) => post(`/hubops/loading/${encodeURIComponent(tripNo)}/scan`, { code }),
  custody: (tripNo, crewId) => post(`/hubops/loading/${encodeURIComponent(tripNo)}/custody`, { crewId }),
  approve: (tripNo) => post(`/hubops/loading/${encodeURIComponent(tripNo)}/approve`, {}),
  handovers: (warehouseId) => api('/hubops/handover', { query: { warehouseId } }),
  handover: (tripNo) => api(`/hubops/handover/${encodeURIComponent(tripNo)}`),
  discrepancy: (tripNo, body) => post(`/hubops/handover/${encodeURIComponent(tripNo)}/discrepancy`, body),
  release: (tripNo, body) => post(`/hubops/handover/${encodeURIComponent(tripNo)}/release`, body),
  accept: (tripNo) => post(`/hubops/handover/${encodeURIComponent(tripNo)}/accept`, {}),
  // trip manifest: approvals, closure, reopen, amendment
  tripManifests: () => api('/hubops/trip-manifests'),
  tripManifest: (tripNo) => api(`/hubops/trip-manifests/${encodeURIComponent(tripNo)}`),
  tmApprove: (tripNo, step) => post(`/hubops/trip-manifests/${encodeURIComponent(tripNo)}/approve`, { step }),
  tmClose: (tripNo) => post(`/hubops/trip-manifests/${encodeURIComponent(tripNo)}/close`, {}),
  tmReopen: (tripNo, reason) => post(`/hubops/trip-manifests/${encodeURIComponent(tripNo)}/reopen`, { reason }),
  tmAmend: (tripNo, text) => post(`/hubops/trip-manifests/${encodeURIComponent(tripNo)}/amend`, { text }),
  // hub discrepancies: raised by hub receiving, resolved here
  discrepancies: (hubId) => api(`/hubops/discrepancies${hubId ? `?hubId=${encodeURIComponent(hubId)}` : ''}`),
  resolveDiscrepancy: (ref, outcome, note) => post(`/hubops/discrepancies/${encodeURIComponent(ref)}/resolve`, { outcome, note }),
}

/* Courier bags › Discrepancy investigation */
const casePath = (no, step) => `/bag-cases/${encodeURIComponent(no)}/${step}`
export const bagCaseApi = {
  list: () => api('/bag-cases'),
  lost: (bagNo) => post('/bag-cases/lost', { bagNo }),
  assign: (no, owner) => post(casePath(no, 'assign'), { owner }),
  close: (no, resolution) => post(casePath(no, 'close'), { resolution }),
}

const obTrip = (no, step) => `/outbound/trips/${encodeURIComponent(no)}/${step}`
export const outboundApi = {
  board: (warehouseId, trip) => api('/outbound', { query: warehouseId ? { warehouseId } : trip ? { trip } : {} }),
  create: (body) => post('/outbound/trips', body),
  addBags: (no) => post(obTrip(no, 'add-bags')),
  removeBag: (no, bagNo) => post(obTrip(no, 'remove-bag'), { bagNo }),
  edit: (no, body) => post(obTrip(no, 'edit'), body),
  loadAll: (no) => post(obTrip(no, 'load-all')),
  vehicleSeal: (no, sealCode) => post(obTrip(no, 'vehicle-seal'), { sealCode }),
  ewayBill: (no, ewayBillNo) => post(obTrip(no, 'eway-bill'), { ewayBillNo }),
  delay: (no, body) => post(obTrip(no, 'delay'), body),
  gateOut: (no, body) => post(obTrip(no, 'gate-out'), body),
  split: (bagNo) => post(`/outbound/bags/${encodeURIComponent(bagNo)}/split`),
}

export const pickupApi = {
  list: (hubId) => api('/pickups', { query: hubId ? { hubId } : {} }),
  create: (body) => post('/pickups', body),
  approve: (no) => post(pkPath(no, 'approve')),
  schedule: (no, body) => post(pkPath(no, 'schedule'), body),
  fail: (no, body) => post(pkPath(no, 'fail'), body),
  editFailure: (no, body) => api(pkPath(no, 'failure'), { method: 'PUT', body }),
  retry: (no) => post(pkPath(no, 'retry')),
  escalate: (no) => post(pkPath(no, 'escalate')),
  scan: (no, barcode) => post(pkPath(no, 'scan'), { barcode }),
  condition: (no, barcode, cond) => post(pkPath(no, 'condition'), { barcode, cond }),
  confirm: (no, short) => post(pkPath(no, 'confirm'), { short }),
  allocate: (hubId) => post('/pickups/allocate', hubId ? { hubId } : {}),
  handover: (hubId, riderCode) => post('/pickups/handover', { hubId, riderCode }),
  // a Delivez Biz sender drops a booked shipment at the station: its LR / tracking no. is scanned there
  selfDrop: (hubId, code) => post('/pickups/self-drop', { hubId, code }),
  consolidate: (hubId, ids) => post('/pickup-bulks', { hubId, ids }),
  assignBulk: (no, body) => post(`/pickup-bulks/${encodeURIComponent(no)}/assign`, body),
  schedules: () => api('/pickup-schedules'),
  generate: () => post('/pickup-schedules/generate'),
  editSchedule: (id, body) => api(`/pickup-schedules/${encodeURIComponent(id)}`, { method: 'PUT', body }),
  reserve: (id) => post(`/pickup-schedules/${encodeURIComponent(id)}/reserve`),
  setActive: (id, on) => api(`/pickup-schedules/${encodeURIComponent(id)}/active`, { method: 'PUT', body: { on } }),
  merchants: () => api('/pickup-merchants'),
  hold: (id) => post(`/pickup-merchants/${encodeURIComponent(id)}/hold`),
  release: (id) => post(`/pickup-merchants/${encodeURIComponent(id)}/release`),
  notify: (id) => post(`/pickup-merchants/${encodeURIComponent(id)}/notify`),
}

/* ── Planning: planner, pooling engine, route builder, optimisation engine, shipment builder, calendar ── */
export const planningApi = {
  board: () => api('/planning/board'),
  plan: (items) => post('/planning/plan', { items }),
  autoPlan: (hubId) => post('/planning/plan', { auto: true, hubId: hubId || undefined }),
  unplan: (pk) => api(`/planning/plan/${encodeURIComponent(pk)}`, { method: 'DELETE' }),
  setConfig: (key, value) => api('/planning/config', { method: 'PUT', body: { key, value } }),
  runPooling: (hubId, day) => post('/planning/pools/run', { hubId, day }),
  decidePool: (poolNo, decision) => post(`/planning/pools/${encodeURIComponent(poolNo)}/decide`, { decision }),
  buildRoute: (poolNo) => post(`/planning/pools/${encodeURIComponent(poolNo)}/route`),
  editRoute: (routeNo, body) => api(`/planning/routes/${encodeURIComponent(routeNo)}`, { method: 'PATCH', body }),
  deleteRoute: (routeNo) => api(`/planning/routes/${encodeURIComponent(routeNo)}`, { method: 'DELETE' }),
  publishRoute: (routeNo) => post(`/planning/routes/${encodeURIComponent(routeNo)}/publish`),
  optimise: (hubId, day, objective) => post('/planning/optimise', { hubId, day, objective }),
  applyOptimise: (hubId, day, objective) => post('/planning/optimise/apply', { hubId, day, objective }),
  build: (body) => post('/planning/build', body),
}

// Network planning (Backend src/dms/services/networkPlan.js): rules in the "network.config" setting, capacity by day
// (relievers and shifted riders are Crew management covers), promise, forecast, orchestration suggestions, corridors.
export const networkApi = {
  serviceability: (pin) => api('/network/serviceability', { query: { pin } }),
  testAddress: (text) => api('/network/address', { query: { text } }),
  suspendPin: (pin, reason) => post(`/network/pins/${encodeURIComponent(pin)}/suspend`, { reason }),
  resumePin: (pin) => post(`/network/pins/${encodeURIComponent(pin)}/resume`),
  restrict: (pin, service, restricted) => post(`/network/pins/${encodeURIComponent(pin)}/restrict`, { service, restricted }),
  toggleZone: (hubId, off) => post(`/network/zones/${encodeURIComponent(hubId)}/toggle`, { off }),
  setRadius: (hubId, km) => api(`/network/zones/${encodeURIComponent(hubId)}/radius`, { method: 'PUT', body: { km } }),
  capacity: (q) => api('/network/capacity', { query: q }),
  reserve: (body) => post('/network/capacity/reserve', body),
  release: (id) => api(`/network/capacity/reserve/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  shift: (body) => post('/network/capacity/shift', body),
  promise: (q) => api('/network/promise', { query: q }),
  setCutoff: (key, hour) => api('/network/cutoff', { method: 'PUT', body: { key, hour } }),
  addHoliday: (day, name) => post('/network/holidays', { day, name }),
  removeHoliday: (day) => api(`/network/holidays/${encodeURIComponent(day)}`, { method: 'DELETE' }),
  forecast: (q) => api('/network/forecast', { query: q }),
  planStaffing: (body) => post('/network/forecast/staffing', body),
  orchestration: () => api('/network/orchestration'),
  board: () => api('/network/board'),
  addLane: (a, b) => post('/network/lanes', { a, b }),
}
