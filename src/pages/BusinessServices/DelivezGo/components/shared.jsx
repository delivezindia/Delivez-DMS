
export const say = (toast, r) => (r?.err ? toast(r.err, true) : r?.msg && toast(r.msg))
