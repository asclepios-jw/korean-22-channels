// 인공와우를 흉내 낸 소리. src/vocode.py와 같은 셈: 채널마다 크기의 변화(포락선)만 남겨 같은 폭의 잡음에 입힌다
// S: 2차 토막들의 계수 [b0,b1,b2,1,a1,a2, …]. 앞으로 한 번, 뒤로 한 번 걸러 때가 밀리지 않게 한다. pad는 양 끝을 뒤집어 붙이는 길이(scipy와 같음)
function filt(S, x) {
  const L = S.length / 6, pad = Math.min(x.length - 1, 3 * (2 * L + 1 - Math.min(...[2, 5].map(k => { let n = 0; for (let i = 0; i < L; i++) if (S[i * 6 + k] === 0) n++; return n; })))), n = x.length, y = new Float64Array(n + 2 * pad); y.set(x, pad); for (let i = 0; i < pad; i++) { y[i] = 2 * x[0] - x[pad - i]; y[n + pad + i] = 2 * x[n - 1] - x[n - 2 - i]; }
  const go = () => { let k = y[0]; for (let s = 0; s < L; s++) { const [b0, b1, b2, , a1, a2] = S.slice(s * 6, s * 6 + 6), g = (b0 + b1 + b2) / (1 + a1 + a2); let z1 = (g - b0) * k, z2 = (b2 - a2 * g) * k; k *= g; for (let i = 0; i < y.length; i++) { const v = y[i], o = b0 * v + z1; z1 = b1 * v - a1 * o + z2; z2 = b2 * v - a2 * o; y[i] = o; } } };
  go(); y.reverse(); go(); y.reverse(); return y.subarray(pad, pad + n);
}
const rms = x => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / x.length); };
// 돌려주는 값: y 바뀐 소리, env 채널마다의 포락선. noise를 주지 않으면 씨앗을 고정한 잡음을 만든다
function vocode(x, B, low, noise) {
  const n = x.length, w = noise || (() => { let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647; return Float64Array.from({ length: n }, () => Math.sqrt(-2 * Math.log(r())) * Math.cos(2 * Math.PI * r())); })(), y = new Float64Array(n), env = [];
  for (const S of B) { const b = filt(S, x), e = filt(low, b.map(Math.abs)).map(v => Math.max(v, 0)), c = filt(S, w), g = rms(c), z = filt(S, e.map((v, i) => v * c[i] / g)), k = rms(b) / Math.max(rms(z), 1e-9); for (let i = 0; i < n; i++) y[i] += z[i] * k; env.push(e); }
  const k = rms(x) / Math.max(rms(y), 1e-9); for (let i = 0; i < n; i++) y[i] *= k; return { y, env };
}
if (typeof module !== 'undefined') module.exports = { filt, vocode, rms };
