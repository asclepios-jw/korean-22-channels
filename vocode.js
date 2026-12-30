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
  const n = x.length, w = noise || vocode.noise(n), y = new Float64Array(n), env = [];
  for (const S of B) { const b = filt(S, x), e = filt(low, b.map(Math.abs)).map(v => Math.max(v, 0)), c = filt(S, w), g = rms(c), z = filt(S, e.map((v, i) => v * c[i] / g)), k = rms(b) / Math.max(rms(z), 1e-9); for (let i = 0; i < n; i++) y[i] += z[i] * k; env.push(e); }
  const k = rms(x) / Math.max(rms(y), 1e-9); for (let i = 0; i < n; i++) y[i] *= k; return { y, env };
}
vocode.noise = n => { let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647; return Float64Array.from({ length: n }, () => Math.sqrt(-2 * Math.log(r())) * Math.cos(2 * Math.PI * r())); };
if (typeof module !== 'undefined') module.exports = { filt, vocode, rms };
// 울림으로 채우기(src/pitch.py와 같은 셈). f 표본마다의 높낮이(Hz), v 울리는 곳(1/0). 울리는 곳은 배음을 같은 크기로 쌓고, 나머지는 잡음
function buzz(f, v, w) {
  const n = f.length, y = new Float64Array(n), g = new Float64Array(n); let ph = 0, e = 0, m = 0; for (let i = 0; i < n; i++) { ph += 2 * Math.PI * f[i] / 16000; const H = Math.ceil(7900 / f[i]) - 1; for (let h = 1; h <= H; h++) y[i] += Math.cos(h * ph); if (v[i]) { e += y[i] * y[i]; m++; } }
  const k = m ? Math.max(Math.sqrt(e / m), 1e-9) : 1; let s = 0; for (let i = 0; i < 39; i++) s += v[i] || 0; for (let i = 0; i < n; i++) { s += (v[i + 39] || 0) - (v[i - 41] || 0); g[i] = s / 80; } return y.map((a, i) => a / k * g[i] + w[i] * (1 - g[i]));
}
function fill(x, B, low, low20, c0) {
  const n = x.length, y = new Float64Array(n); for (const S of B) { const e = filt(low, filt(S, x).map(Math.abs)).map(v => Math.max(v, 0)), c = filt(S, c0), p = c.map(a => a * a), fl = 1e-4 * p.reduce((a, b) => a + b, 0) / n, r = filt(low20, p), z = filt(S, e.map((a, i) => a * c[i] / Math.sqrt(Math.max(r[i], fl)))), k = rms(filt(S, x)) / Math.max(rms(z), 1e-9); for (let i = 0; i < n; i++) y[i] += z[i] * k; }
  const k = rms(x) / Math.max(rms(y), 1e-9); return y.map(a => a * k);
}
if (typeof module !== 'undefined') Object.assign(module.exports, { buzz, fill });
// 전기가 옆 줄로 번질 때(src/spread.py와 같은 셈): 줄마다의 포락선을 거리 1mm마다 db씩 약해지게 이웃과 섞는다. edge는 줄의 경계(Hz)
function leak(x, B, low, db, noise) {
  const n = x.length, N = B.length, q = f => Math.log10(f / 165.4 + 1) / 2.1, a = q(70), b = q(7900), ed = Array.from({ length: N + 1 }, (_, i) => 165.4 * (10 ** (2.1 * (a + (b - a) * i / N)) - 1)), pos = B.map((_, i) => 35 * q(Math.sqrt(ed[i] * ed[i + 1]))), w = noise || vocode.noise(n), X = B.map(S => filt(S, x)), E = X.map(v => filt(low, v.map(Math.abs)).map(u => Math.max(u, 0))), y = new Float64Array(n);
  B.forEach((S, i) => { const s = new Float64Array(n); E.forEach((e, j) => { const g = 10 ** (-db * Math.abs(pos[i] - pos[j]) / 20); if (g > 1e-9) for (let t = 0; t < n; t++) s[t] += e[t] * g; }); const c = filt(S, w), r = rms(c), z = filt(S, s.map((v, t) => v * c[t] / r)), k = rms(X[i]) * rms(s) / Math.max(rms(E[i]), 1e-9) / Math.max(rms(z), 1e-9); for (let t = 0; t < n; t++) y[t] += z[t] * k; });
  const k = rms(x) / Math.max(rms(y), 1e-9); return y.map(v => v * k);
}
if (typeof module !== 'undefined') module.exports.leak = leak;
// 말의 평균 빛깔을 가진 잡음. col은 0~8kHz의 크기 513칸. 역푸리에로 만든 짧은 거름으로 흰 잡음을 물들인다
function hiss(n, col) {
  const N = 1024, H = 256, h = Float64Array.from({ length: 2 * H + 1 }, (_, i) => { let s = 0; for (let k = 0; k <= N / 2; k++) s += col[k] * Math.cos(2 * Math.PI * k * (i - H) / N) * (k && k < N / 2 ? 2 : 1); return s / N * (.5 + .5 * Math.cos(Math.PI * (i - H) / H)); }), w = vocode.noise(n + 2 * H), y = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j <= 2 * H; j++) s += h[j] * w[i + j]; y[i] = s; } const r = rms(y); return y.map(v => v / r);
}
if (typeof module !== 'undefined') module.exports.hiss = hiss;
