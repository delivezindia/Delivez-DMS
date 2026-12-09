// Crew management: employees (riders, sort associates, supervisors) with attendance, identity check-in,
// timesheets, rosters, leave and replacement, overtime, payroll inputs, training, safety, kit, vehicle
// custody and documents. Attendance, shift, licence and duty stops live in the dispatch service so that
// dispatch eligibility follows what is recorded here.
import { STATIONS } from '@/config/scope.js'
import { NETWORK, RIDERS } from '@/data/network.js'
import { FLEET } from '@/data/fleet.js'
import { PICKUPS } from '@/data/pickups.js'
import { bump } from '@/data/store.js'
import { ATT, COSTD, DSTOP, LIC, RULE, RSK, SHF, SKN, attOf, crew, day0, licExp, licOk, rLoad, setAtt, shiftOf, ymd } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'

export { ATT, COSTD, DSTOP, LIC, RSK, SHF, SKN, attOf, crew, licExp, licOk, rLoad, setAtt, shiftOf, ymd, day0 }
export const now = () => Date.now()
const DAY = 864e5
export const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const rnd = (a) => a[Math.floor(Math.random() * a.length)]
export const hm = (t) => new Date(t).toTimeString().slice(0, 5)
export const hrs = (h) => `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}m`
export const daysTo = (t) => Math.floor((t - day0()) / DAY)

export const CR_UI = { q: '', p: '', tab: 'Overview', cal: 'Week', calh: '', rcf: null }
export const empId = (c) => `DZE${10000 + Math.floor(h01(c.id) * 89999)}`
export const cOf = (id) => crew().find((c) => c.id === id)
export const scopeCrew = (stations) => crew().filter((c) => stations.includes(c.stn))
export const ROLE_LABEL = { Rider: 'Delivery associate', Sorter: 'Sort associate', Supervisor: 'Station supervisor' }
export const stnName = (k) => `${STATIONS[k].name}, ${STATIONS[k].city}`
export const SHIFTS = ['Morning 06:00–14:00', 'Evening 14:00–22:00', 'Night 22:00–06:00']
export const SHH = { 'Morning 06:00–14:00': 6, 'Evening 14:00–22:00': 14, 'Night 22:00–06:00': 22 }
export const ATT_ST = ['Present', 'Late', 'Absent', 'On leave']
export const attTone = (a) => (a === 'Present' ? 'g' : a === 'Late' ? 'y' : a === 'Weekly off' ? 'n' : 'r')
export const DEPT = { Rider: 'Last-mile operations', Sorter: 'Hub operations', Supervisor: 'Station supervision' }
export const joinOf = (c) => day0() - Math.round(60 + h01(`${c.id}jn`) * 1400) * DAY
export const PCYC = { Rider: ['Weekly', 'Mon–Sun, sent every Tuesday'], Sorter: ['Fortnightly', '1st–15th and 16th–month end'], Supervisor: ['Monthly', 'Calendar month, sent on the 1st'] }

/* ---------- timesheets ---------- */
const TS = {} // date → crewId → { in, out, br: [[s, e]] }
const TSK = () => (TS[ymd(now())] ??= {})
export function tsOf(c) {
  const T = TSK()
  if (T[c.id]) return T[c.id]
  const a = attOf(c)
  if (!['Present', 'Late'].includes(a)) return null
  const st = day0() + (SHH[shiftOf(c)] ?? 6) * 36e5
  const h = h01(c.id + ymd(now()))
  const i = st + (a === 'Late' ? 20 + h * 40 : -10 + h * 15) * 6e4
  if (i > now()) return null
  const end = st + 8.5 * 36e5
  const ot = h < 0.35 ? Math.round(h * 200) : 0
  const o = now() > end + ot * 6e4 ? end + ot * 6e4 : 0
  const b = i + 3.5 * 36e5
  return { in: i, out: o, br: b < now() ? [[b, Math.min(now(), b + 30 * 6e4)]] : [], auto: 1 }
}
export const tsWork = (t) => (t ? Math.max(0, ((t.out || now()) - t.in - t.br.reduce((a, [s, x]) => a + ((x || now()) - s), 0)) / 36e5) : 0)
export const tsOT = (t) => Math.max(0, tsWork(t) - 8)
export const onBreak = (t) => !!t?.br.some((b) => !b[1])
const editable = (c) => (TSK()[c.id] ??= structuredClone({ ...tsOf(c), auto: undefined }))
export const ts = {
  in(c) {
    TSK()[c.id] = { in: now(), out: 0, br: [] }
    bump()
  },
  brk(c) {
    editable(c).br.push([now(), 0])
    bump()
  },
  brkEnd(c) {
    const b = editable(c).br.find((x) => !x[1])
    if (b) b[1] = now()
    bump()
  },
  out(c) {
    const t = editable(c)
    t.br.forEach((b) => (b[1] ||= now()))
    t.out = now()
    bump()
    return `${c.n} checked out · ${hrs(tsWork(t))} worked${tsOT(t) ? ` · ${hrs(tsOT(t))} overtime` : ''}`
  },
}
// Live attendance status for the monitor.
export function liveSt(c) {
  const a = attOf(c)
  if (a === 'Absent' || a === 'On leave') return a
  const t = tsOf(c)
  if (!t) return 'Not yet in'
  if (t.out) return 'Checked out'
  if (onBreak(t)) return 'On break'
  return a === 'Late' ? 'Late' : 'Checked in'
}

/* ---------- identity check-in ---------- */
export const ID_METHODS = ['Face match', 'Fingerprint', 'Hub QR + selfie']
const IDV = {}
const idvDay = () => (IDV[ymd(now())] ??= {})
export function idvOf(c) {
  const s = idvDay()[c.id]
  if (s) return s
  const a = attOf(c)
  if (!['Present', 'Late'].includes(a)) return null
  const h = h01(`${c.id + ymd(now())}id`)
  const t = tsOf(c)
  return { m: h < 0.6 ? ID_METHODS[0] : h < 0.85 ? ID_METHODS[1] : ID_METHODS[2], sc: +(0.9 + h * 0.09).toFixed(2), km: +(0.02 + h * 0.15).toFixed(2), t: t ? t.in : now(), ok: 1 }
}
export function idCheck(c, m) {
  const sc = +(0.82 + Math.random() * 0.17).toFixed(2)
  const km = +(Math.random() * 0.18).toFixed(2)
  const ok = sc >= 0.85
  idvDay()[c.id] = { m, sc, km, t: now(), ok }
  if (ok) {
    const st = day0() + (SHH[shiftOf(c)] ?? 6) * 36e5
    setAtt(c, now() > st + 15 * 6e4 ? 'Late' : 'Present')
    TSK()[c.id] = { in: now(), out: 0, br: [] }
  }
  bump()
  return ok ? { msg: `${c.n} verified (${Math.round(sc * 100)}%) and checked in` } : { err: `${c.n}: match ${Math.round(sc * 100)}% below 85% · retry or use another method` }
}
export const ATT_LOG = []
export function overrideAtt(c, v, by) {
  setAtt(c, v)
  ATT_LOG.unshift({ t: now(), c: c.id, v, by })
  bump()
}

/* ---------- leave ---------- */
export const LTYPES = { CL: 'Casual', SL: 'Sick', EL: 'Earned' }
export const LBAL = { CL: 8, SL: 6, EL: 15 }
export const LV = []
export const lvOn = (c, d) => LV.some((l) => l.c === c.id && l.st === 'Approved' && d >= l.a && d <= l.b)
export const lvDays = (l) => Math.round((l.b - l.a) / DAY) + 1
export const lvUsed = (c, t) => LV.filter((l) => l.c === c.id && l.ty === t && l.st === 'Approved').reduce((a, l) => a + lvDays(l), 0) + Math.floor(h01(c.id + t) * 3)
export const lvLeft = (c, t) => LBAL[t] - lvUsed(c, t)

/* ---------- rosters and relievers ---------- */
const RELIEF = { BLR: ['Arun S (reliever)', 'Pooja K (reliever)'], BOM: ['Manoj T (reliever)', 'Sneha D (reliever)'], DEL: ['Vikas R (reliever)', 'Neeraj P (reliever)'], HYD: ['Sai K (reliever)', 'Ramya N (reliever)'], MAA: ['Karthik M (reliever)'], CCU: ['Subho G (reliever)'], NAG: ['Amol W (reliever)'] }
export const relOf = (k) => RELIEF[STATIONS[k].city] ?? ['Pool reliever']
export const wk0 = () => day0() - ((new Date(day0()).getDay() + 6) % 7) * DAY
export const SHC = { M: 'Morning', E: 'Evening', N: 'Night', OFF: 'Weekly off', LV: 'Leave' }
export const ROS = {} // crewId|date → M/E/N/OFF
export const REPS = {} // station|date → [names covering]
export function rosOf(c, d) {
  const k = `${c.id}|${ymd(d)}`
  if (ROS[k]) return ROS[k]
  if (lvOn(c, d)) return 'LV'
  if ((new Date(d).getDay() + 6) % 7 === Math.floor(h01(`${c.id}wo`) * 7)) return 'OFF'
  return shiftOf(c)[0]
}
// Attendance on a past day: from the roster, with a few absences and late arrivals.
export function attOn(c, d) {
  if (d === day0()) return attOf(c)
  const r = rosOf(c, d)
  if (r === 'OFF') return 'Weekly off'
  if (r === 'LV') return 'On leave'
  const h = h01(c.id + ymd(d))
  return h < 0.05 ? 'Absent' : h < 0.18 ? 'Late' : 'Present'
}
export function dayTimes(c, d) {
  const a = attOn(c, d)
  if (!['Present', 'Late'].includes(a)) return null
  const st = d + (SHH[shiftOf(c)] ?? 6) * 36e5
  const h = h01(`${c.id + ymd(d)}t`)
  const i = st + (a === 'Late' ? 20 + h * 40 : -10 + h * 15) * 6e4
  const ot = h < 0.3 ? Math.round(h * 200) : 0
  return { in: i, out: st + 8.5 * 36e5 + ot * 6e4, br: 30, ot: ot / 60 }
}
export const weeklyOff = (c) => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][Math.floor(h01(`${c.id}wo`) * 7)]
export function rosGap(k, d) {
  const C = crew().filter((c) => c.stn === k)
  const on = (r) => C.filter((c) => c.r === r && ['M', 'E', 'N'].includes(rosOf(c, d))).length
  const R = REPS[`${k}|${ymd(d)}`] || []
  const sv = R.filter((x) => /supervisor/i.test(x)).length
  return { rid: on('Rider') + R.length - sv, sup: on('Supervisor') + sv, needR: Math.max(2, RIDERS[k].length - 1), rep: R.length }
}
export function setRos(c, d, v) {
  ROS[`${c.id}|${ymd(d)}`] = v
  bump()
}
// Add one cover for a station day: an acting supervisor when none is on, else the next reliever.
export function addReliever(k, d) {
  const key = `${k}|${ymd(d)}`
  const L = (REPS[key] ??= [])
  const g = rosGap(k, d)
  if (!g.sup) {
    const n = `Acting supervisor · ${crew().find((c) => c.stn === k && c.r === 'Rider')?.n ?? 'senior rider'}`
    L.push(n)
    bump()
    return `${n} covers ${STATIONS[k].name}`
  }
  const r = relOf(k).find((x) => !L.includes(x)) ?? `Rider from ${Object.keys(STATIONS).find((s) => s !== k && STATIONS[s].city === STATIONS[k].city) ?? 'pool'} (${L.length + 1})`
  L.push(r)
  bump()
  return `${r} covers ${STATIONS[k].name} on ${new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
}
export function fillGaps(stations) {
  let n = 0
  stations.forEach((k) => {
    for (let i = 0; i < 7; i++) {
      const d = wk0() + i * DAY
      let guard = 0
      while (guard++ < 10) {
        const g = rosGap(k, d)
        if (g.sup && g.rid >= g.needR) break
        addReliever(k, d)
        n++
      }
    }
  })
  return n
}
export const PATS = { 'Fixed mornings': ['M', 'M', 'M', 'M', 'M', 'M', 'OFF'], 'Fixed evenings': ['E', 'E', 'E', 'E', 'E', 'E', 'OFF'], 'Rotating weekly': ['M', 'M', 'M', 'E', 'E', 'E', 'OFF'], 'Night shift': ['N', 'N', 'N', 'N', 'N', 'OFF', 'OFF'] }
export const rcEligible = (f) => crew().filter((c) => c.stn === f.stn && c.r === f.role && (f.role !== 'Rider' || f.sk.every((k) => RSK(c.n)[k])))
export function rcPreview(f) {
  const C = rcEligible(f).slice(0, f.hc * 2)
  const sh = PATS[f.pat]
  return Array.from({ length: 7 }, (_, i) => {
    const d = wk0() + 7 * DAY + i * DAY
    const n = { M: 0, E: 0, N: 0 }
    C.forEach((c, j) => {
      const s = sh[(i + j * 2) % 7]
      if (!lvOn(c, d) && n[s] !== undefined) n[s]++
    })
    const used = Object.entries(n).filter(([s]) => sh.includes(s))
    return { d, n, short: used.some(([, v]) => v < f.hc) }
  })
}
export function rcPublish(f) {
  const C = rcEligible(f)
  const sh = PATS[f.pat]
  let n = 0
  C.forEach((c, j) => {
    for (let i = 0; i < 7 * f.wk; i++) {
      const d = wk0() + 7 * DAY + i * DAY
      if (lvOn(c, d)) continue
      ROS[`${c.id}|${ymd(d)}`] = sh[(i + j * 2) % 7]
      n++
    }
  })
  bump()
  return `Roster published: ${C.length} employees, ${n} shifts from ${new Date(wk0() + 7 * DAY).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
}

/* ---------- shift replacement ---------- */
export const RPLQ = []
export const LIM = { day: 9, week: 48, ot: 2, brk: 5 }
export const wkHrs = (c) => +(tsWork(tsOf(c)) + (30 + h01(`${c.id}wk`) * 22)).toFixed(1)
export function gapsToday(stations) {
  return scopeCrew(stations).filter((c) => ['M', 'E', 'N'].includes(rosOf(c, day0())) && ['Absent', 'On leave'].includes(attOf(c)) && !RPLQ.some((r) => r.gap === c.id && r.st !== 'Rejected'))
}
export function replCands(g) {
  const L = crew().filter((c) => c.stn === g.stn && c.r === g.r && c.id !== g.id && rosOf(c, day0()) === 'OFF' && !lvOn(c, day0())).map((c) => ({ n: c.n, wk: wkHrs(c), rest: 14 + Math.round(h01(`${c.id}rs`) * 10), b2b: RSK(c.n).b2b, rel: false }))
  if (g.r === 'Rider') relOf(g.stn).forEach((n) => L.push({ n, wk: 16, rest: 24, b2b: true, rel: true }))
  return L.map((x) => ({ ...x, why: x.wk + 8 > LIM.week ? `Would pass ${LIM.week} h this week` : x.rest < 11 ? 'Less than 11 h rest' : g.r === 'Rider' && RSK(g.n).b2b && !x.b2b ? 'Missing B2B dock skill' : '' }))
}
export function rpRequest(g, n, by) {
  RPLQ.push({ id: `RP${101 + RPLQ.length}`, gap: g.id, n, d: day0(), by, t: now(), st: 'Pending' })
  bump()
}
const SUP_ROLES = ['super_admin', 'national_ops_head', 'city_ops_manager', 'hub_manager', 'crew_supervisor']
export function rpDecide(r, ok, user) {
  if (!SUP_ROLES.includes(user.role)) return { err: 'Only a supervisor or city operations can approve' }
  if (ok && r.by === user.name && user.role !== 'super_admin') return { err: 'Another supervisor or city operations must approve' }
  r.st = ok ? 'Approved' : 'Rejected'
  r.ap = user.name
  if (ok) {
    const g = cOf(r.gap)
    const L = (REPS[`${g.stn}|${ymd(r.d)}`] ??= [])
    if (!L.includes(r.n)) L.push(r.n)
    const x = crew().find((y) => y.n === r.n && y.stn === g.stn)
    if (x) ROS[`${x.id}|${ymd(r.d)}`] = shiftOf(g)[0]
  }
  bump()
  return { msg: ok ? `${r.n} covers ${cOf(r.gap).n}'s shift` : 'Request rejected' }
}

/* ---------- overtime ---------- */
export const OTA = {} // crewId|date → { st, by, t, x }
export function otEntries(stations) {
  const out = []
  scopeCrew(stations).forEach((c) => {
    for (let i = 0; i < 7; i++) {
      const d = day0() - i * DAY
      const ot = i === 0 ? tsOT(tsOf(c)) : ['M', 'E', 'N'].includes(rosOf(c, d)) && h01(c.id + ymd(d) + 'ot') < 0.3 ? +(0.3 + h01(c.id + ymd(d)) * 2.6).toFixed(1) : 0
      if (ot <= 0.05) continue
      const k = `${c.id}|${ymd(d)}`
      const over = ot > LIM.ot
      const def = i > 2 ? { st: over ? 'Approved by city ops' : 'Approved', by: 'Station supervisor', x: i > 4 ? `HX-${ymd(d + 2 * DAY).replace(/-/g, '')}` : '' } : { st: over ? 'Needs city approval' : 'Pending' }
      out.push({ c, d, ot, k, over, ...def, ...OTA[k] })
    }
  })
  return out.sort((a, b) => b.d - a.d)
}
export function otDecide(e, ok, user) {
  if (ok && e.over && !['super_admin', 'national_ops_head', 'city_ops_manager'].includes(user.role)) return { err: `More than ${LIM.ot} h needs city operations approval` }
  OTA[e.k] = { st: ok ? (e.over ? 'Approved by city ops' : 'Approved') : 'Rejected', by: user.name, t: now(), x: '' }
  bump()
  return { msg: ok ? 'Overtime authorised' : 'Overtime rejected' }
}
export function otExport(entries) {
  const id = `HX-${ymd(now()).replace(/-/g, '')}-${Object.keys(OTA).length + 1}`
  let n = 0
  entries.filter((e) => /Approved/.test(e.st) && !e.x).forEach((e) => {
    OTA[e.k] = { st: e.st, by: e.by, t: e.t ?? now(), x: id }
    n++
  })
  bump()
  return n ? { msg: `${n} approved entries sent to HRMS as ${id}` } : { err: 'Nothing new to export' }
}

/* ---------- duty limits ---------- */
export function breaches(c) {
  const t = tsOf(c)
  const w = tsWork(t)
  const B = []
  if (w > LIM.day) B.push(`Over ${LIM.day} h today`)
  if (wkHrs(c) > LIM.week) B.push(`Over ${LIM.week} h this week`)
  if (tsOT(t) > LIM.ot) B.push(`Overtime over ${LIM.ot} h`)
  if (t && !t.br.length && w > LIM.brk) B.push(`No break after ${LIM.brk} h`)
  return B
}
export const isStopped = (c) => (DSTOP[c.id] || 0) >= day0()
export function dutyStop(c, on) {
  if (on) DSTOP[c.id] = now()
  else delete DSTOP[c.id]
  bump()
  return on ? 'No new tasks will be assigned today' : 'Assignments resumed'
}

/* ---------- payroll ---------- */
export const PAY = []
const PAYC = {}
export function cycles(role) {
  const [ty] = PCYC[role]
  const L = []
  const today = new Date(day0())
  for (let i = 0; i < 3; i++) {
    let a
    let b
    if (ty === 'Weekly') {
      a = wk0() - i * 7 * DAY
      b = a + 6 * DAY
    } else if (ty === 'Monthly') {
      a = new Date(today.getFullYear(), today.getMonth() - i, 1).getTime()
      b = new Date(today.getFullYear(), today.getMonth() - i + 1, 0).getTime()
    } else {
      const half = today.getDate() > 15
      const m = today.getMonth() - Math.floor((i + (half ? 0 : 1)) / 2)
      const first = (i % 2 === 0) === half
      a = new Date(today.getFullYear(), m, first ? 16 : 1).getTime()
      b = first ? new Date(today.getFullYear(), m + 1, 0).getTime() : new Date(today.getFullYear(), m, 15).getTime()
    }
    const k = `${role}|${ymd(a)}`
    L.push({ k, a, b, cur: i === 0, st: PAYC[k] || (b < day0() ? (i === 1 ? 'Ready to verify' : 'Acknowledged by HRMS') : 'Open') })
  }
  return L
}
export function payCycle(k, st) {
  PAYC[k] = st
  bump()
}
export function payGo(n) {
  const id = `HRP${5100 + PAY.length}`
  PAY.push({ id, per: `${new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' })} (to date)`, n, t: now() })
  bump()
  return `${id}: attendance, overtime and incentive bands sent to HR`
}

/* ---------- performance ---------- */
export function riderStats(c, orders) {
  const mine = orders.filter((o) => o.rider === c.n && o.stn === c.stn)
  const del = mine.filter((o) => o.st === 'DEL')
  const ndr = mine.filter((o) => ['NDR', 'RTO'].includes(o.st))
  const fa = del.length ? Math.round((del.filter((o) => !o.att).length / del.length) * 100) : null
  const sla = del.length ? Math.round((del.filter((o) => o.pod.t <= o.sla).length / del.length) * 100) : null
  const rt = +(3.9 + h01(`${c.id}rt`) * 1).toFixed(1)
  const cnt = 20 + Math.floor(h01(`${c.id}rc`) * 80)
  const short = NETWORK.drs.some((d) => d.rider === c.n && d.st === 'Closed' && d.cash < d.cashExp)
  const duty = Math.max(1, tsWork(tsOf(c)) || 8)
  const score = Math.round(Math.min(100, (fa ?? 80) * 0.35 + (sla ?? 85) * 0.3 + (rt - 3) * 15 + (short ? 0 : 5)))
  return { del: del.length, ofd: mine.filter((o) => o.st === 'OFD').length, ndr: ndr.length, fa, sla, rt, cnt, short, perHr: +(del.length / duty).toFixed(1), score }
}
export function quality(c) {
  const pc = 96 + Math.round(h01(`${c.id}pc`) * 4)
  const cm = Math.floor(h01(`${c.id}cm`) * 3)
  return { pc, cm, q: 100 - cm * 8 - (100 - pc) * 2 }
}

/* ---------- training ---------- */
export const COURSES = [['cold', 'Cold chain handling'], ['med', 'Pharma good distribution practice'], ['fragile', 'White-glove installation'], ['hv', 'High-value secure custody'], ['conf', 'Confidential document handling'], ['drone', 'Drone ground handover'], ['ride', 'Defensive riding'], ['aid', 'First aid'], ['cod', 'COD and cash handling'], ['dg', 'Dangerous goods awareness']]
export const MANDATORY = ['ride', 'aid', 'cod']
const TRC = {}
export function trOf(c, k) {
  const s = TRC[`${c.id}|${k}`]
  if (s) return s
  const h = h01(`${c.id + k}tr`)
  if (MANDATORY.includes(k) && c.r === 'Rider') return h < 0.12 ? { st: 'Expired', exp: day0() - Math.round(h * 200) * DAY } : { st: 'Certified', exp: day0() + Math.round(40 + h * 300) * DAY }
  return h < 0.35 ? { st: 'Certified', exp: day0() + Math.round(10 + h * 500) * DAY } : h < 0.45 ? { st: 'Enrolled', at: day0() + Math.round(2 + h * 20) * DAY } : { st: 'Not trained' }
}
export const trLabel = (t) => (t.st === 'Certified' && t.exp - now() < 30 * DAY ? 'Expiring' : t.st)
export function trSet(c, k, pass) {
  TRC[`${c.id}|${k}`] = pass ? { st: 'Certified', exp: day0() + 365 * DAY } : { st: 'Enrolled', at: day0() + 3 * DAY }
  bump()
  return pass ? `${c.n} certified · valid 12 months` : `${c.n} enrolled`
}
export const TRN = ['Safety induction', 'COD and cash handling', 'Customer etiquette']
export const CERT = { ob: 'Open-box delivery', qc: 'Doorstep QC', b2b: 'B2B dock delivery' }
const TRND = {}
export const trnOk = (c, t) => TRND[c.id + t] || h01(c.id + t) > 0.1
export function trnDone(c) {
  TRN.forEach((t) => (TRND[c.id + t] = 1))
  bump()
}
export function licRenew(c) {
  LIC[c.n] = ymd(now() + 5 * 365 * DAY)
  bump()
}

/* ---------- safety ---------- */
export const INC_TYPES = ['Road accident', 'Near miss', 'Injury at hub', 'Theft or robbery', 'Harassment', 'Vehicle breakdown']
let INC = null
export const incidents = () => {
  if (INC) return INC
  const C = crew().filter((c) => c.r === 'Rider')
  INC = [['Road accident · minor', 'High', 'Outer Ring Road, Bellandur', 'Rider treated at hospital, vehicle repaired'], ['Near miss · pothole', 'Low', 'Andheri Kurla Road', 'Pothole reported to the municipal corporation'], ['Dog bite', 'Medium', 'Sector 62, Noida', 'Anti-rabies course started'], ['Verbal abuse by customer', 'Medium', 'Madhapur', 'Customer flagged; police complaint not needed']].map((x, i) => ({ id: `INC${410 + i}`, c: C[(i * 5) % C.length].id, ty: x[0], sev: x[1], loc: x[2], t: now() - (i * 2 + 1) * DAY, st: i ? 'Closed' : 'Under review', act: x[3] }))
  return INC
}
let SOS = null
export const sosList = () => {
  if (SOS) return SOS
  const c = crew().filter((x) => x.r === 'Rider')[4]
  SOS = [{ id: 'SOS90', c: c.id, t: now() - 7 * 6e4, loc: `${STATIONS[c.stn].area} · 1.2 km from station`, st: 'Active', why: 'Vehicle breakdown at night, rider alone' }]
  return SOS
}
export function incNew(c, ty, sev) {
  incidents().push({ id: `INC${410 + incidents().length}`, c: c.id, ty, sev, loc: STATIONS[c.stn].area, t: now(), st: 'Under review', act: 'Reported by supervisor · safety desk notified' })
  bump()
}

/* ---------- assets ---------- */
export const ASSETS = [['uni', 'Uniform (2 sets)', 12], ['hel', 'Helmet', 24], ['dev', 'Handheld device', 36], ['bag', 'Delivery bag', 12], ['rain', 'Rain gear', 12], ['pb', 'Power bank', 18]]
export const needA = (c, k) => c.r === 'Rider' || ['uni', 'dev'].includes(k)
const AST = {}
export function astOf(c, k) {
  const s = AST[`${c.id}|${k}`]
  if (s) return s
  const h = h01(`${c.id + k}as`)
  return h < 0.05 ? { st: 'Not issued' } : { st: 'Issued', aid: `${k.toUpperCase()}-${1000 + Math.floor(h * 8999)}`, t: day0() - Math.round(h * 16) * 30 * DAY, cond: h > 0.9 ? 'Worn' : 'Good' }
}
export function astSet(c, k, st) {
  AST[`${c.id}|${k}`] = st === 'Issued' ? { st, aid: `${k.toUpperCase()}-${1000 + Math.floor(Math.random() * 8999)}`, t: now(), cond: 'New' } : { st }
  bump()
}

/* ---------- vehicle custody ---------- */
const VC = {}
const vcDay = () => (VC[ymd(now())] ??= {})
export const custodyFleet = (stations) => FLEET.filter((f) => stations.includes(f.base) && ['Two-wheeler', 'Electric cargo loader', 'Cargo three-wheeler'].includes(f.t))
export function vcOf(f) {
  const V = vcDay()
  if (V[f.id]) return V[f.id]
  const c = crew().find((x) => x.n === f.who && x.r === 'Rider')
  const t = c && tsOf(c)
  if (!t) return null
  f.odo ??= 8000 + Math.round(h01(f.id) * 30000)
  const h = h01(f.id + ymd(now()))
  return { who: f.who, out: { t: t.in + 5 * 6e4, odo: f.odo, lvl: Math.round(70 + h * 30), cond: 'OK' }, back: t.out ? { t: t.out - 5 * 6e4, odo: f.odo + Math.round(30 + h * 60), lvl: Math.round(15 + h * 40), cond: h < 0.1 ? 'Scratch on left panel' : 'OK' } : null }
}
export function vcIssue(f) {
  f.odo ??= 8000 + Math.round(h01(f.id) * 30000)
  const r = f.who || RIDERS[f.base]?.[0] || 'Crew'
  vcDay()[f.id] = { who: r, out: { t: now(), odo: f.odo, lvl: Math.round(80 + Math.random() * 20), cond: 'OK' }, back: null }
  bump()
  return `${f.id} issued to ${r}`
}
export function vcReturn(f) {
  const v = vcDay()[f.id] ?? structuredClone(vcOf(f))
  const km = Math.round(20 + Math.random() * 50)
  v.back = { t: now(), odo: v.out.odo + km, lvl: Math.max(5, v.out.lvl - Math.round(km * 0.8)), cond: 'OK' }
  f.odo = (f.odo ?? v.out.odo) + km
  vcDay()[f.id] = v
  bump()
  return `${f.id} returned · ${km} km`
}

/* ---------- documents ---------- */
export const EDOCS = [['aad', 'Aadhaar eKYC'], ['pan', 'PAN'], ['dl', 'Driving licence'], ['pv', 'Police verification'], ['addr', 'Address proof'], ['bank', 'Bank account (penny drop)'], ['med', 'Medical fitness']]
const DOC = {}
export function docOf(c, k) {
  const s = DOC[`${c.id}|${k}`]
  if (s) return s
  if (k === 'dl') return c.r !== 'Rider' ? { st: 'Not required' } : { st: licOk(c.n) ? 'Verified' : 'Expired', exp: licExp(c.n) }
  if (k === 'med' && c.r !== 'Rider') return { st: 'Not required' }
  const h = h01(`${c.id + k}dc`)
  return { st: h < 0.08 ? 'Pending' : h < 0.11 ? 'Rejected' : 'Verified', t: day0() - Math.round(h * 300) * DAY }
}
export function docVerify(c) {
  EDOCS.forEach(([k]) => {
    const d = docOf(c, k)
    if (['Verified', 'Not required'].includes(d.st)) return
    if (k === 'dl') LIC[c.n] = ymd(now() + 5 * 365 * DAY)
    DOC[`${c.id}|${k}`] = { st: 'Verified', t: now(), exp: k === 'dl' ? now() + 5 * 365 * DAY : undefined }
  })
  bump()
  return `${c.n}: verification refreshed from HRMS`
}

/* ---------- crew app ---------- */
const SYNC = {}
export const ALERTS = []
export function appOf(c) {
  const h = h01(`${c.id}app`)
  const last = SYNC[c.id] ?? now() - Math.round(1 + h * (h < 0.15 ? 180 : 25)) * 6e4
  return { ver: h < 0.2 ? '3.7.9' : '3.8.2', last, pend: h < 0.15 ? 1 + Math.floor(h * 20) : 0, stale: now() - last > 30 * 6e4 }
}
export function appSync(c) {
  SYNC[c.id] = now()
  bump()
  return `${empId(c)}: tasks, route and alerts pushed · uploads received`
}
export function appAlert() {
  ALERTS.unshift({ t: now(), m: rnd(['Heavy rain in the city: ride carefully and keep parcels covered', 'Collect COD only by cash or UPI today: card terminals are down', 'Return to station by 21:30 for run-sheet closure']), n: Object.values(RIDERS).flat().length })
  bump()
}

/* ---------- tasks for the profile ---------- */
export const tasksOf = (c) => ({
  del: NETWORK.orders.filter((o) => o.st === 'OFD' && o.rider === c.n && o.stn === c.stn),
  pk: PICKUPS.filter((p) => p.r === c.n && ['Requested', 'Assigned'].includes(p.st)),
  tr: NETWORK.trips.filter((t) => t.drv === c.n && t.st !== 'Arrived'),
})
export const demand = (k, i, orders) => {
  const base = orders.filter((o) => o.stn === k && ['DS', 'OFD', 'INB', 'LH'].includes(o.st)).length
  const f = Math.round(base * (0.8 + h01(`${k}dm${i}`) * 0.6) + 6 + h01(`${k}d${i}`) * 10)
  return { f, lo: Math.round(f * 0.85), hi: Math.round(f * 1.15), need: Math.ceil(f / (RULE.maxDrops * 0.85)) }
}

/* ---------- seed: leave requests ---------- */
;(() => {
  const C = crew()
  ;[[2, 'SL', 0, 0, 'Approved'], [7, 'CL', 1, 2, 'Pending'], [11, 'EL', 3, 6, 'Pending'], [15, 'CL', -3, -2, 'Approved'], [19, 'SL', 2, 2, 'Pending']].forEach(([i, ty, a, b, st], n) => {
    const c = C[i % C.length]
    LV.push({ id: `LV${500 + n}`, c: c.id, ty, a: day0() + a * DAY, b: day0() + b * DAY, st, cov: st === 'Approved' && c.r === 'Rider' ? relOf(c.stn)[0] : '' })
  })
  LV.filter((l) => l.st === 'Approved' && l.a <= day0() && l.b >= day0()).forEach((l) => setAtt(cOf(l.c), 'On leave'))
})()
export function lvDecide(l, ok) {
  if (!ok) {
    l.st = 'Rejected'
    bump()
    return {}
  }
  const c = cOf(l.c)
  if (lvLeft(c, l.ty) < lvDays(l)) return { err: 'Not enough leave balance' }
  l.st = 'Approved'
  if (c.r === 'Rider') {
    const r = relOf(c.stn)[0]
    l.cov = r
    for (let d = l.a; d <= l.b; d += DAY) {
      const L = (REPS[`${c.stn}|${ymd(d)}`] ??= [])
      if (!L.includes(r)) L.push(r)
    }
  }
  if (l.a <= day0() && l.b >= day0()) setAtt(c, 'On leave')
  bump()
  return { msg: `Approved${l.cov ? ` · ${l.cov} covers` : ''}` }
}
export function lvNew(cid, ty, a, b) {
  if (!cid) return { err: 'Choose the employee' }
  if (!(a <= b)) return { err: 'Check the dates' }
  LV.push({ id: `LV${500 + LV.length}`, c: cid, ty, a, b, st: 'Pending' })
  bump()
  return { msg: 'Request submitted' }
}
export { rLoad as riderLoad }

export const RULE_CAP = () => RULE.maxDrops
