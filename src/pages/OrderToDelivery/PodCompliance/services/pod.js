// Proof of delivery: per-business proof configuration, OTP log, signature and photo evidence,
// and the shipment chain of custody built from tracking events.
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { BUS6, fo, gm, gt } from '@/data/hub.js'
import { NETWORK } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { audit } from '@/data/security.js'
import { onUserReset } from '@/services/userReset.js'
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
// sign-out: photos and signatures captured on this tab are not shown to the next user
export function resetPod() {
  for (const m of [SIG, PH]) for (const k of Object.keys(m)) delete m[k]
}
onUserReset(resetPod)
export const sigNeed = (o) => o.ch === 'B2B' || o.val >= RULE.sigVal
export const phNeed = (o) => (o.pay === 'COD' && o.cod >= RULE.photoCod) || o.ob || o.opt === 'Pickup point'
export const sigSynth = (o) => h01(o.id + 'sg') > 0.15
export const phSynth = (o) => h01(o.id + 'ph') > 0.2
export const sigHas = (o) => !!SIG[o.id] || sigSynth(o)
export const phHas = (o) => !!PH[o.id] || phSynth(o)
// OTP log: deliveries that needed a second try (artifact hrnd0(id+'otp') < .12).
export const otpRetry = (o) => h01(o.id + 'otp') < 0.12
export const otpTries = (o) => (otpRetry(o) ? 2 : 1)
export const phWhy = (o) => [o.pay === 'COD' && o.cod >= RULE.photoCod && 'High COD', o.ob && 'Open box', o.opt === 'Pickup point' && 'Counter pickup'].filter(Boolean).join(', ')
export function saveSig(id, url) {
  SIG[id] = url
  bump()
}
export function savePhoto(id, url) {
  PH[id] = url
  bump()
}
// A synthetic handwritten-looking signature for deliveries signed on the rider app (artifact squig).
export function squig(id) {
  let d = 'M10 30'
  let x = 10
  for (let i = 0; i < 7; i++) {
    x += 14 + h01(id + i) * 10
    d += ` Q${x - 8} ${8 + h01(id + i + 'a') * 40} ${x} ${18 + h01(id + i + 'b') * 20}`
  }
  return d
}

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
// Proof labels a business's riders must capture, in configuration order.
export const podOn = (b) => PODG.flatMap((g) => g[2]).filter(([k]) => PODC(b)[k])
export function podToggle(b, k, on, by) {
  PODC(b)[k] = on ? 1 : 0
  audit(by, `POD rule ${k} ${on ? 'on' : 'off'} for ${b}`, b, 'POD configuration')
  bump()
}

/* ---------- chain of custody ---------- */
// Artifact fo(): order id, AWB, or a package barcode (AWB-n).
export const cocFind = (k) => fo(k) ?? NETWORK.orders.find((o) => o.awb && k.startsWith(`${o.awb}-`))
// The shipment shown stays selected until it no longer exists (artifact COCQ: looked up in all orders, not only the scope).
export function cocPick(L) {
  if (!POD_UI.coc || !fo(POD_UI.coc)) POD_UI.coc = (L.find((o) => o.st === 'DEL') ?? L[0])?.id ?? ''
  return fo(POD_UI.coc)
}
export function custodyChain(o) {
  const trip = gt(gm(o.mf)?.trip) ?? {}
  return o.ev.map((e, i) => {
    const holder =
      e.s === 'NEW' || e.s === 'RTD' ? `${FCS[o.fc].name} · dock`
      : e.s === 'MAN' ? `${FCS[o.fc].name} · bag ${o.mf ?? ''}`
      : e.s === 'LH' ? `Driver ${trip.drv || ''} · seal ${trip.seal || ''}`
      : e.s === 'INB' ? e.loc
      : e.s === 'DS' || e.s === 'HOLD' ? `${STATIONS[o.stn].name} · bay ${sortCode(o).split('· ')[2]}`
      : e.s === 'OFD' ? `Rider ${o.rider || ''}`
      : e.s === 'DEL' ? `Customer ${o.pod ? o.pod.rcv : ''}`
      : e.loc
    return { e, holder, gap: i ? (e.t - o.ev[i - 1].t) / 36e5 : 0 }
  })
}
