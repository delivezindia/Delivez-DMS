// Proof of delivery: per-business proof configuration, OTP log, signature and photo evidence,
// and the shipment chain of custody built from tracking events.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { BUS6, gm, gt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { RULE, sortCode } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'

const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
RULE.otpAll ??= 1
RULE.photoCod ??= 5000
RULE.sigVal ??= 10000

export const POD_UI = { b: 'exp', coc: '' }
export const BUS = BUS6

/* ---------- evidence ---------- */
export const SIG = {} // order id → PNG data URL
export const PH = {} // order id → JPEG data URL
export const sigNeed = (o) => o.ch === 'B2B' || o.val >= RULE.sigVal
export const phNeed = (o) => (o.pay === 'COD' && o.cod >= RULE.photoCod) || o.ob || o.opt === 'Pickup point'
export const sigSynth = (o) => h01(o.id + 'sg') > 0.15
export const phSynth = (o) => h01(o.id + 'ph') > 0.2
export const sigHas = (o) => !!SIG[o.id] || sigSynth(o)
export const phHas = (o) => !!PH[o.id] || phSynth(o)
export const phWhy = (o) => [o.pay === 'COD' && o.cod >= RULE.photoCod && 'High COD', o.ob && 'Open box', o.opt === 'Pickup point' && 'Counter pickup'].filter(Boolean).join(', ')
export function saveSig(id, url) {
  SIG[id] = url
  bump()
}
export function savePhoto(id, url) {
  PH[id] = url
  bump()
}
// A synthetic handwritten-looking signature for deliveries signed on the rider app.
export function squig(id) {
  let d = 'M10 30'
  for (let i = 0; i < 7; i++) {
    const x = 10 + (i + 1) * 16
    d += ` Q${(x - 8).toFixed(1)} ${(8 + h01(id + 'q' + i) * 34).toFixed(1)} ${x} ${(18 + h01(id + 'p' + i) * 20).toFixed(1)}`
  }
  return d
}

// Wrong OTP entries are counted on the order by the delivery attempt screen.
export const otpTries = (o) => 1 + (o.otpBad || 0)

/* ---------- POD configuration ---------- */
export const PODG = [
  ['ID proof verification', '#6d5dfc', [['idp', 'ID proof required', 'For high-value shipments'], ['face', 'Face match required', 'Compare with ID proof']]],
  ['Photo and timestamp', '#2f7bf6', [['photo', 'Photo required', 'Capture delivery photo'], ['dsig', 'Digital signature', 'E-signature on device']]],
  ['Delivery', '#2f7bf6', [['open', 'Open box required', 'Open box upon delivery'], ['vpod', 'Video proof of delivery (VPOD)', 'Validate video proof']]],
  ['OTP and seal verification', '#16a34a', [['otp', 'OTP required', 'Delivery verification'], ['seal', 'Seal and signature', 'Signed invoice copy']]],
  ['Multi-signature support', '#a855f7', [['csig', 'Customer signature', 'Customer’s signature at delivery'], ['ssig', 'Security desk signature', 'Security desk or gate signature'], ['wsig', 'Warehouse receiving signature', 'Warehouse receiver’s signature']]],
  ['Smart capture mode', '#f97316', [['shelf', 'Shelf or rack delivery', 'For retail store or enterprise deliveries'], ['multi', 'Multi-package capture', 'Capture multiple boxes together']]],
  ['Authority to leave (ATL) or safe drop', '#16a34a', [['atl', 'Pre-approved ATL', 'Authority to leave is pre-approved'], ['atlotp', 'OTP approval', 'Approve delivery using OTP'], ['atlsms', 'SMS confirmation', 'Confirmation via SMS'], ['atlapp', 'App confirmation', 'Confirmation through mobile app'], ['atlwa', 'WhatsApp approval', 'Approve delivery via WhatsApp']]],
]
const PODD = { biz: { seal: 1, csig: 1, wsig: 1, multi: 1, dsig: 1 }, exp: { otp: 1, photo: 1 }, one: { otp: 1, dsig: 1 }, now: { otp: 1, atl: 1, atlwa: 1 }, ful: { seal: 1, wsig: 1, multi: 1 }, spc: { idp: 1, face: 1, otp: 1, dsig: 1, csig: 1, vpod: 1 } }
const PODC_S = {}
export const PODC = (b) => (PODC_S[b] ??= { ...PODD[b] })
export function podWarn(c) {
  const W = []
  if (c.face && !c.idp) W.push('Face match needs ID proof switched on')
  if (c.atl && !(c.atlotp || c.atlsms || c.atlapp || c.atlwa)) W.push('Pre-approved ATL needs at least one approval channel')
  if (c.atl && (c.idp || c.seal)) W.push('Safe drop cannot be used where ID proof or seal checks are required')
  if (!PODG.flatMap((g) => g[2]).some(([k]) => c[k])) W.push('At least one proof must be required')
  return W
}
export const POD_AUDIT = []
export function podToggle(b, k, on, by) {
  PODC(b)[k] = on ? 1 : 0
  POD_AUDIT.unshift({ t: Date.now(), by, a: `POD rule ${k} ${on ? 'on' : 'off'} for ${b}` })
  bump()
}

/* ---------- chain of custody ---------- */
export function custodyChain(o) {
  const bag = gm(o.mf)
  const trip = bag && gt(bag.trip)
  return o.ev.map((e, i) => {
    const holder =
      e.s === 'NEW' || e.s === 'RTD' ? `${FCS[o.fc].name} · dock`
      : e.s === 'MAN' ? `${FCS[o.fc].name} · bag ${o.mf ?? '—'}`
      : e.s === 'LH' ? (trip ? `Driver ${trip.drv} · seal ${trip.seal}` : `Line-haul carrier · ${e.loc}`)
      : e.s === 'INB' ? e.loc
      : e.s === 'DS' || e.s === 'HOLD' ? `${STATIONS[o.stn].name} · bay ${sortCode(o).split('· ')[2]}`
      : e.s === 'OFD' ? `Rider ${o.rider || ''}`
      : e.s === 'DEL' ? `Customer ${o.pod?.rcv ?? o.cust}`
      : e.loc
    return { e, holder, gap: i ? (e.t - o.ev[i - 1].t) / 36e5 : 0 }
  })
}
