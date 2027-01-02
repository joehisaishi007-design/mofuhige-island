// 窓の奥の部屋: 窓の 1 画素ごとに、視線が家具・植物・商品のどれに当たるかを計算する。箱・円すい台・楕円体・葉の 4 つの形だけで作る。
// 長さは m。o=窓の上の位置、d=視線（奥が +z）。家具のまとまりごとに、囲む箱に当たるときだけ中を調べる（軽さのため）
/** home=住まいと仕事の部屋 shop=店 lobby=受付や待合。要るものだけを組みこむ */
export const ROOM = (home = 1, shop = 1, lobby = 1) => `#define RM_HOME ${home}
#define RM_SHOP ${shop}
#define RM_LOB ${lobby}
float rmF; // 遠くでは細かい模様を平均の色へ
vec3 rS = vec3(0.0, 1.0, 1.0); // 部屋から見た太陽の向き（外は -z）
float rmT = 0.0; // 店の種類 0=品物の棚 1=飲食 2=服と布 3=本 4=受付や待合 5=住まい（奥行きを浅くして、住まいの部屋にする）
vec3 rA, rB, rO, rD, rI, rN, rC, rFl; float rT, rM, rSh, rP; mat2 rQ; // rA,rB=もとの視線 rO,rD=家具から見た視線 rT=いちばん近い距離 rM=0 ふつう 1 棚の正面(z) 2 棚の正面(x) 3 光る物 4 金属や画面
void tr(vec2 c, float a) { float s = sin(a), k = cos(a); mat2 m = mat2(k, -s, s, k); rQ = mat2(k, s, -s, k); vec2 q = m * (rA.xz - c), e = m * rB.xz; rO = vec3(q.x, rA.y, q.y); rD = vec3(e.x, rB.y, e.y); if (abs(rD.x) < 1e-4) rD.x = 1e-4; if (abs(rD.z) < 1e-4) rD.z = 1e-4; rI = 1.0 / rD; }
void t0() { rQ = mat2(1.0); rO = rA; rD = rB; rI = 1.0 / rD; }
void ht(float s, vec3 n, vec3 c) { rT = s; n.xz = rQ * n.xz; rN = n; rC = c; rM = 0.0; }
bool bb(vec3 a, vec3 b) { vec3 m = (a - rO) * rI, n = (b - rO) * rI, q = min(m, n), w = max(m, n); float s = max(q.x, max(q.y, q.z)), e = min(w.x, min(w.y, w.z)); return s < e && e > 0.0 && s < rT; }
/** 箱 */
bool bx(vec3 a, vec3 b, vec3 c) { vec3 m = (a - rO) * rI, n = (b - rO) * rI, q = min(m, n), w = max(m, n); float s = max(q.x, max(q.y, q.z)), e = min(w.x, min(w.y, w.z)); if (s >= e || s <= 0.0 || s >= rT) return false; ht(s, s == q.x ? vec3(-sign(rD.x), 0.0, 0.0) : s == q.y ? vec3(0.0, -sign(rD.y), 0.0) : vec3(0.0, 0.0, -sign(rD.z)), c); return true; }
/** 円柱と円すい台。b=底のまんなか r0=底の半径 r1=上の半径 */
bool co(vec3 b, float r0, float r1, float h, vec3 c) {
  float k = (r1 - r0) / h, y0 = rO.y - b.y, rr = r0 + k * y0, dr = k * rD.y; vec2 q = rO.xz - b.xz; float A = dot(rD.xz, rD.xz) - dr * dr, B = dot(q, rD.xz) - rr * dr, C = dot(q, q) - rr * rr, D = B * B - A * C; if (abs(A) < 1e-6) A = 1e-6; bool hit = false;
  if (D > 0.0) { float s = (-B - sqrt(D)) / A, y = y0 + rD.y * s; if (s > 0.0 && s < rT && y > 0.0 && y < h) { ht(s, normalize(vec3(q + rD.xz * s, -k * (r0 + k * y)).xzy), c); hit = true; } }
  float yc = rD.y < 0.0 ? h : 0.0, s = (yc - y0) * rI.y; vec2 e = q + rD.xz * s; float rc = yc > 0.0 ? r1 : r0; if (s > 0.0 && s < rT && dot(e, e) < rc * rc) { ht(s, vec3(0.0, -sign(rD.y), 0.0), c); hit = true; } return hit; }
/** 楕円体 */
bool el(vec3 b, vec3 r, vec3 c) { vec3 q = (rO - b) / r, e = rD / r; float A = dot(e, e), B = dot(q, e), D = B * B - A * (dot(q, q) - 1.0); if (D <= 0.0) return false; float s = (-B - sqrt(D)) / A; if (s <= 0.0 || s >= rT) return false; ht(s, normalize((q + e * s) / r), c); return true; }
/** 葉 1 枚。b=つけ根 u_=のびる向き L=長さ W=幅の半分 bd=先のしだれ kd: 0 広い葉 1 剣の形 2 切れこみのある葉 */
void lf(vec3 b, vec3 u_, float L, float W, float bd, float kd, vec3 c) {
  vec3 w = normalize(vec3(-u_.z, 0.0, u_.x) + vec3(1e-4, 0.0, 0.0)); { float ro = kd > 0.5 && kd < 1.5 ? 0.9 * sin(b.x * 90.0 + L * 60.0) : 0.62 * sin(L * 170.0 + u_.x * 9.0); w = w * cos(ro) + cross(u_, w) * sin(ro); } vec3 n = cross(w, u_); if (n.y < 0.0) n = -n; float dn = dot(rD, n); if (abs(dn) < 0.02) return; float k = dot(b - rO, n), s = k / dn, u = 0.0, u1 = 0.0; vec3 q;
  for (int i = 0; i < 3; i++) { q = rO + rD * s - b; u1 = u; u = clamp(dot(q, u_) / L, 0.0, 1.0); s = (k - bd * L * u * u) / dn; } if (s <= 0.0 || s >= rT) return; q = rO + rD * s - b; u = dot(q, u_) / L; if (abs(u - u1) > 0.12) return; float v = dot(q, w) / W; if (u <= 0.0 || u >= 1.0 || abs(v) >= 1.0) return;
  float e = kd < 0.5 ? (u < 0.12 ? 0.07 : sin(3.1416 * pow((u - 0.12) / 0.88, 0.8))) : kd < 1.5 ? min(1.0, (1.0 - u) * 2.6) * (0.65 + 0.35 * u) : (u < 0.34 ? 0.05 : sin(3.1416 * pow((u - 0.34) / 0.66, 0.62)) * (abs(v) > 0.22 && fract(u * 11.0 - abs(v) * 1.6) < 0.30 ? 0.0 : 1.0)); if (abs(v) >= e) return;
  float a = abs(v); c *= kd > 0.5 && kd < 1.5 ? mix(0.75 + 0.35 * step(0.5, fract(u * 9.0 + 0.3 * sin(v * 5.0 + u * 30.0))), 1.0, rmF) : 0.86 + 0.30 * smoothstep(0.10, 0.0, a) + 0.10 * sin(u * 40.0 - a * 14.0) * (1.0 - rmF); if (kd > 0.5 && kd < 1.5 && a > e - 0.22) c = mix(c, vec3(0.62, 0.60, 0.26), 0.7);
  vec3 m = normalize(n + w * v * 0.55 + u_ * bd * 1.6 * u); if (dn > 0.0) { m = -m; c *= vec3(1.10, 1.12, 0.85); } ht(s, m, c); }
/** 床にできる影 */
void sd(vec2 c, vec2 h, float k) { vec2 q = max(abs(rFl.xz - c) - h, 0.0); rSh *= 1.0 - k * smoothstep(0.30, 0.0, length(q)); }
/** 布や品物の、落ち着いた色 */
vec3 pal(float h) { h = fract(h) * 7.0; return h < 1.0 ? vec3(0.17, 0.21, 0.31) : h < 2.0 ? vec3(0.76, 0.72, 0.64) : h < 3.0 ? vec3(0.46, 0.18, 0.16) : h < 4.0 ? vec3(0.32, 0.37, 0.26) : h < 5.0 ? vec3(0.60, 0.46, 0.31) : h < 6.0 ? vec3(0.20, 0.20, 0.21) : vec3(0.44, 0.50, 0.54); }
/** 手足。a から b まで、太さ r */
bool cap(vec3 a, vec3 b, float r, vec3 c) {
  vec3 ba = b - a, oa = rO - a; float bb_ = dot(ba, ba), bd = dot(ba, rD), bo = dot(ba, oa), rd = dot(rD, oa), oo = dot(oa, oa), dd = dot(rD, rD), A = bb_ * dd - bd * bd, B = bb_ * rd - bo * bd, C = bb_ * oo - bo * bo - r * r * bb_, h = B * B - A * C; if (h < 0.0) return false;
  float s = (-B - sqrt(h)) / max(A, 1e-6), y = bo + s * bd; if (y <= 0.0 || y >= bb_) { vec3 o = y <= 0.0 ? oa : rO - b; B = dot(rD, o); C = dot(o, o) - r * r; h = B * B - dd * C; if (h < 0.0) return false; s = (-B - sqrt(h)) / dd; y = y <= 0.0 ? 0.0 : bb_; } if (s <= 0.0 || s >= rT) return false; ht(s, normalize(oa + rD * s - ba * (y / bb_)), c); return true; }
/** 部屋の人。c=場所 a=向き（0 で窓のほう） st=1 すわる s=番号 */
void man(vec2 c, float a, float st, float s) {
  sd(c, vec2(0.10), 0.45); tr(c, a); float H = st > 0.5 ? -0.40 : 0.0, k = 0.94 + 0.09 * fract(s * 17.0), w = fract(s * 5.3) < 0.5 ? 1.0 : 0.0, sw = 0.012 * sin(uT * 0.7 + s * 40.0), nd = 0.05 * sin(uT * 0.23 + s * 70.0); if (!bb(vec3(-0.33, 0.0, -0.60), vec3(0.33, 1.78 + H, 0.24))) { t0(); return; }
  vec3 top = pal((floor(fract(s * 9.1) * 6.0) + (fract(s * 9.1) > 0.66 ? 1.5 : 0.5)) / 7.0) * 1.05, bt = fract(s * 3.7) < 0.5 ? vec3(0.13, 0.15, 0.20) : vec3(0.30, 0.27, 0.22), sk = mix(vec3(0.62, 0.43, 0.33), vec3(0.72, 0.53, 0.42), fract(s * 23.0)), hr = mix(vec3(0.045, 0.035, 0.03), vec3(0.16, 0.10, 0.06), step(0.6, fract(s * 31.0)));
  for (int i = 0; i < 2; i++) { float e = i == 0 ? -1.0 : 1.0; vec3 hp = vec3(e * 0.085, 0.90 + H + 0.03 * (1.0 + H), 0.03), kn = st > 0.5 ? vec3(e * 0.11, 0.51, -0.38) : vec3(e * 0.095, 0.49, -0.015 - 0.02 * e), ft = vec3(e * 0.105, 0.075, st > 0.5 ? -0.34 - 0.06 * e : 0.03);
    cap(hp, kn, 0.074, bt); cap(kn, ft, 0.052, bt * 0.95); el(ft + vec3(0.0, -0.035, -0.055), vec3(0.045, 0.040, 0.125), vec3(0.09, 0.07, 0.06));
    vec3 sh = vec3(e * 0.178, 1.335 * k + H, 0.0), eb = vec3(e * 0.232, 1.085 * k + H, st > 0.5 ? -0.07 : 0.035), hn = st > 0.5 ? vec3(e * 0.13, 1.09 * k + H + sw, -0.31) : vec3(e * (i == 0 ? 0.20 : 0.14), i == 0 ? 0.86 * k : 1.12 * k + sw, i == 0 ? -0.06 : -0.27);
    cap(sh, eb, 0.050, top * 0.96); cap(eb, hn, 0.040, top * 0.94); el(hn + normalize(hn - eb) * 0.055, vec3(0.034, 0.040, 0.048), sk); }
  if (st < 0.5) co(vec3(0.0, 0.84, 0.01), 0.142, 0.128, 0.20, top * 0.97); el(vec3(0.0, 0.95 + H, 0.015), vec3(0.146, 0.115, 0.115), st > 0.5 ? bt : top); el(vec3(0.0, 1.08 * k + H, 0.01), vec3(0.142, 0.230, 0.106), top); el(vec3(0.0, 1.23 * k + H, 0.005), vec3(0.166, 0.185, 0.108), top);
  cap(vec3(-0.135, 1.335 * k + H, 0.005), vec3(0.135, 1.335 * k + H, 0.005), 0.060, top); co(vec3(0.0, 1.365 * k + H, 0.006), 0.070, 0.054, 0.045, top * 0.85);
  cap(vec3(0.0, 1.36 * k + H, 0.01), vec3(nd * 0.2, 1.46 * k + H, -0.005), 0.047, sk); vec3 hd = vec3(nd * 0.35, 1.555 * k + H, -0.012); el(hd, vec3(0.071, 0.104, 0.086), sk); el(hd + vec3(0.0, -0.012, -0.084), vec3(0.012, 0.022, 0.018), sk);
  el(hd + vec3(0.0, 0.030, 0.022), vec3(0.083, 0.092, 0.088), hr); el(hd + vec3(0.0, 0.066, -0.028), vec3(0.074, 0.046, 0.066), hr); if (w > 0.5) el(hd + vec3(0.0, -0.06, 0.048), vec3(0.082, 0.150, 0.055), hr); t0(); }
/** 鉢植え。b=床の上の場所 h=高さ */
void plant(vec3 b, float h, float s) {
  float w = h * 0.46 + 0.10; sd(b.xz, vec2(0.10 * h), 0.5); if (!bb(b - vec3(w, 0.0, w), b + vec3(w, h * 1.18, w))) return; float ty = fract(s * 7.31), a0 = s * 40.0, ph = h * 0.24, pr = h * 0.12; vec3 pc = fract(s * 13.7) < 0.45 ? vec3(0.78, 0.76, 0.71) : fract(s * 13.7) < 0.75 ? vec3(0.50, 0.26, 0.16) : vec3(0.18, 0.19, 0.20);
  co(b, pr * 0.76, pr, ph, pc); co(b + vec3(0.0, ph - h * 0.035, 0.0), pr * 1.09, pr * 1.11, h * 0.036, pc * 1.08); co(b + vec3(0.0, ph, 0.0), pr * 0.90, pr * 0.90, 0.003, vec3(0.11, 0.08, 0.06)); vec3 g = mix(vec3(0.10, 0.24, 0.08), vec3(0.20, 0.34, 0.12), fract(s * 3.9)); int N = uPost > 0.5 ? int(mix(15.9, 8.0, rmF)) : 8;
  if (ty < 0.40) { vec3 r = b + vec3(0.0, ph, 0.0); co(r, 0.013, 0.008, h * 0.64, vec3(0.26, 0.18, 0.11)); // 幹に広い葉（ゴムの木のなかま）
    for (int i = 0; i < 15; i++) { if (i >= N) break; float f = (float(i) + 0.5) / float(N), a = a0 + float(i) * 2.4, r1 = h21(vec2(float(i), s * 91.0)), t = mix(0.42, 1.20, f * f); lf(r + vec3(0.0, h * (0.12 + 0.53 * f), 0.0), vec3(cos(a) * cos(t), sin(t), sin(a) * cos(t)), h * (0.24 + 0.09 * r1), h * 0.082, 0.50, 0.0, g * (0.75 + 0.6 * r1)); } }
  else if (ty < 0.72) for (int i = 0; i < 15; i++) { if (i >= N) break; float a = a0 + float(i) * 2.4, r1 = h21(vec2(float(i), s * 57.0)), t = mix(1.42, 0.62, float(i) / float(N)); lf(b + vec3(0.0, ph, 0.0), vec3(cos(a) * cos(t), sin(t), sin(a) * cos(t)), h * (0.60 + 0.20 * r1), h * 0.135, 0.36, 2.0, g * (0.75 + 0.6 * r1)); } // 切れこみのある大きな葉（モンステラのなかま）
  else for (int i = 0; i < 12; i++) { if (i >= N) break; float a = a0 + float(i) * 2.4, r1 = h21(vec2(float(i), s * 33.0)), q = pr * 0.62 * sqrt(float(i) / 12.0), t = 1.50 - 0.022 * float(i); lf(b + vec3(cos(a) * q, ph - 0.01, sin(a) * q), vec3(cos(a) * cos(t), sin(t), sin(a) * cos(t)), h * (0.50 + 0.28 * r1), h * 0.036, 0.03, 1.0, g * (0.85 + 0.5 * r1)); } } // まっすぐ立つ葉（サンセベリアのなかま）
/** つるした服 1 枚。x=横木の上の位置 y=肩の高さ L=丈 */
void gar(float x, float y, float L, vec3 c) {
  if (rP > 0.5) { if (!bx(vec3(x - 0.03, y - L, -0.17), vec3(x + 0.03, y - 0.05, 0.17), c)) bx(vec3(x - 0.02, y - L * 0.5, -0.21), vec3(x + 0.02, y - 0.09, 0.21), c); return; }
  vec3 a = vec3(x - 0.031, y - L, -0.225), b = vec3(x + 0.031, y, 0.225), m = (a - rO) * rI, n = (b - rO) * rI, q = min(m, n), w = max(m, n); float s = max(q.x, max(q.y, q.z)), e = min(w.x, min(w.y, w.z)); if (s >= e || s <= 0.0 || s >= rT) return;
  for (int i = 0; i < 3; i++) { vec3 h = rO + rD * s; float v = (y - h.y) / L, hw = v < 0.11 ? mix(0.055, 0.205, v / 0.11) : v < 0.50 ? 0.205 + 0.03 * v : 0.150 + 0.045 * v, th = 0.031 * min(1.0, 0.45 + v * 5.0) * (0.85 + 0.15 * sin(h.z * 46.0 + x * 40.0)), dz = abs(h.z) - hw, dx = abs(h.x - x) - th;
    if (max(dz, dx) < 0.0015) { bool sd_ = dz > dx - 0.001; vec3 k = sd_ ? vec3((h.x - x) / 0.031 * 0.8, 0.1, -sign(rD.z)) : vec3(-sign(rD.x), 0.12, 0.45 * cos(h.z * 46.0 + x * 40.0) * (1.0 - rmF)); c *= (sd_ ? 1.0 : 0.88 + 0.12 * step(0.012, abs(abs(h.z) - 0.150) + step(0.50, v))) * (v < 0.03 ? 0.7 : 1.0); ht(s, normalize(k), c); return; }
    float s2 = s; if (dz > 0.0) { if (h.z * rD.z > 0.0) return; s2 = max(s2, s + dz * abs(rI.z)); } if (dx > 0.0) { if ((h.x - x) * rD.x > 0.0) return; s2 = max(s2, s + dx * abs(rI.x)); } s = s2 + 1e-4; if (s >= e || s >= rT) return; } }
/** 横木にかけた服。x0 から len だけ、x の向きにならぶ */
void rack(float len, float y1, float n, bool leg) {
  if (!bb(vec3(-0.03, 0.0, -0.24), vec3(len + 0.03, y1 + 0.05, 0.24))) return; vec3 m = vec3(0.56, 0.56, 0.55); if (bx(vec3(0.0, y1 - 0.012, -0.012), vec3(len, y1 + 0.012, 0.012), m)) rM = 4.0; if (leg) for (int i = 0; i < 2; i++) { float x = float(i) * len; if (co(vec3(x, 0.0, 0.0), 0.014, 0.014, y1, m)) rM = 4.0; bx(vec3(x - 0.016, 0.0, -0.22), vec3(x + 0.016, 0.035, 0.22), m * 0.7); }
  float w = 0.075, s0 = max(0.0, max(min((0.0 - rO.x) * rI.x, (len - rO.x) * rI.x), min((-0.22 - rO.z) * rI.z, (0.22 - rO.z) * rI.z))), x0 = rO.x + rD.x * s0, c = floor(x0 / w), st = rD.x > 0.0 ? 1.0 : -1.0; c -= st; float T = rT;
  for (int i = 0; i < 9; i++) { if (c >= 0.0 && (c + 1.0) * w <= len) { float a = h21(vec2(c, n)), g = h21(vec2(floor(c / 5.0), n + 3.0)), L = 0.58 + 0.42 * h21(vec2(floor(c / 5.0), n)); if (a < 0.93) gar((c + 0.5) * w, y1 - 0.045, L, pal(g + step(0.8, a) * 0.3) * (0.8 + 0.4 * a)); } if (rT < T) break; c += st; } }
/** 商品の色 */
vec3 hue7(float hu_) { return hu_ < 1.0 ? vec3(0.62, 0.16, 0.12) : hu_ < 2.0 ? vec3(0.80, 0.58, 0.20) : hu_ < 3.0 ? vec3(0.20, 0.30, 0.46) : hu_ < 4.0 ? vec3(0.24, 0.38, 0.24) : hu_ < 5.0 ? vec3(0.84, 0.80, 0.70) : hu_ < 6.0 ? vec3(0.46, 0.30, 0.18) : vec3(0.72, 0.70, 0.68); }
/** 棚にならぶ品物。p=棚の面の上の位置(m) n=棚の番号 w=板の色。gI=品物の上か gB=棚の前からの奥まり gS=横の位置 */
float gI, gB, gS, gBk = 0.0;
vec3 goods(vec2 p, float n, vec3 w) {
  float rh = 0.34, r_ = floor(p.y / rh), y = p.y - r_ * rh, kd = h21(vec2(r_, n)), wd = gBk > 0.5 ? 0.042 : kd < 0.3 ? 0.075 : kd < 0.7 ? 0.13 : 0.24, c_ = floor(p.x / wd), x = p.x / wd - c_, a = h21(vec2(c_ + r_ * 31.0, n)), b = h21(vec2(c_ - 9.0, n + r_ * 3.0)); gI = 0.0; gB = 0.015 + 0.09 * h21(vec2(c_, r_ + n)); gS = x; if (gBk > 0.5) gB *= 0.4;
  if (y < 0.03) return w * 1.25;
  float hu_ = floor(h21(vec2(floor(c_ / 3.0) + r_ * 7.0, n + 1.0)) * 7.0); if (gBk > 0.5) hu_ = floor(a * 7.0); vec3 hue = hue7(hu_); vec3 c = mix(hue, vec3(0.62, 0.58, 0.50), 0.18) * (0.6 + 0.5 * b); // 同じ品が 3 つずつならぶ
  float top = 0.03 + (rh - 0.06) * (gBk > 0.5 ? 0.68 + 0.28 * a : 0.5 + 0.45 * h21(vec2(kd * 9.0, floor(c_ / 3.0)))), gp = gBk > 0.5 ? 0.03 : 0.07; bool can = gBk < 0.5 && kd < 0.3; if (can) gB += 0.03 * (1.0 - sin(3.1416 * clamp(x, 0.0, 1.0))); gI = step(gp, x) * step(x, 1.0 - gp) * step(y, top) * step(a, 0.93);
  c *= can ? 0.62 + 0.5 * sin(3.1416 * x) : 0.92 + 0.12 * b; float lb = step(0.35, y / top) * step(y / top, 0.62) * step(0.2, x) * step(x, 0.8); c = mix(c, vec3(0.86, 0.83, 0.76), lb * 0.7 * step(0.35, b) * (1.0 - gBk));
  return mix(mix(w * 0.26, c, gI), mix(w, vec3(0.34, 0.30, 0.26), 0.6), rmF); }
/** 奥行きのある棚。v=1m 奥へ進むあいだに、面の上でどれだけ動くか */
vec3 shelf(vec2 p, vec2 v, float n, vec3 w) {
  vec3 c = goods(p, n, w); if (rmF > 0.98 || uPost < 0.5) return c; if (gI < 0.5 && c.r > w.r) return c; v = clamp(v, -4.0, 4.0); vec2 q0 = p; float r0 = floor(p.y / 0.34);
  for (int i = 0; i < 8; i++) { float z = 0.015 + float(i) * 0.027; vec2 q = p + v * z; if (floor(q.y / 0.34) != r0) return mix(w * (v.y < 0.0 ? 1.05 : 0.38) * (1.0 - z * 2.0), c, rmF); vec3 g = goods(q, n, w); if (fract(q.y / 0.34) < 0.088) return mix(w * 1.05 * (1.0 - z * 2.2), g, rmF); if (gI > 0.5 && gB <= z) return g * mix(z - gB > 0.030 ? 0.62 : 1.0, 1.0, rmF) * (1.0 - z * 1.5 * (1.0 - rmF)); }
  return mix(w * 0.24, c, rmF); }
void shf(vec3 a, vec3 b, float m, vec3 w) { if (bx(a, b, w)) { if (m < 1.5 ? rN.z < -0.5 : abs(rN.x) > 0.5) rM = m; } }
/** いす。背は +z の側 */
void chair(vec2 c, float a, vec3 w, vec3 s) { sd(c, vec2(0.16), 0.38); tr(c, a); if (bb(vec3(-0.24, 0.0, -0.24), vec3(0.24, 0.90, 0.27))) { el(vec3(0.0, 0.455, 0.0), vec3(0.225, 0.035, 0.225), s); bx(vec3(-0.20, 0.415, -0.20), vec3(0.20, 0.445, 0.20), w * 0.9); el(vec3(0.0, 0.76, 0.225), vec3(0.215, 0.115, 0.022), w);
    for (int i = 0; i < 4; i++) { float x = i < 2 ? -0.18 : 0.18, z = (i == 0 || i == 2) ? -0.18 : 0.20; co(vec3(x, 0.0, z), 0.012, 0.017, z > 0.0 ? 0.80 : 0.42, w * 0.7); } } t0(); }
/** つり下げの灯り */
void pend(vec2 c, float y, float top, vec3 k, float lit) { if (!bb(vec3(c.x - 0.19, y - 0.02, c.y - 0.19), vec3(c.x + 0.19, top, c.y + 0.19))) return; float w = max(0.005, 0.0011 * length(vWP - cameraPosition) + 0.0009 * c.y); co(vec3(c.x, y + 0.15, c.y), w, w, top - y - 0.15, vec3(0.07)); if (el(vec3(c.x, y + 0.035, c.y), vec3(0.045), vec3(1.0, 0.86, 0.62) * (0.7 + 2.4 * lit))) rM = 3.0; if (co(vec3(c.x, y, c.y), 0.165, 0.045, 0.16, k)) { if (rN.y < -0.5) { rC = vec3(1.0, 0.82, 0.55) * (0.5 + 1.5 * lit); rM = 3.0; } else rC += vec3(0.30, 0.20, 0.10) * lit; } }
/** 長いす。背は +z の側。w=幅 */
void sofa(vec2 c, float a, float w, vec3 f) { sd(c, vec2(a == 0.0 ? w * 0.5 : 0.40, a == 0.0 ? 0.40 : w * 0.5), 0.55); tr(c, a); float h = w * 0.5; if (bb(vec3(-h, 0.0, -0.44), vec3(h, 0.84, 0.44))) { bx(vec3(-h, 0.09, -0.40), vec3(h, 0.28, 0.42), f * 0.80); bx(vec3(-h, 0.28, 0.22), vec3(h, 0.76, 0.42), f * 0.92); for (int i = 0; i < 2; i++) { float e = i == 0 ? -1.0 : 1.0; el(vec3(e * h * 0.42, 0.36, -0.07), vec3(h * 0.47, 0.115, 0.36), f * 1.06); el(vec3(e * h * 0.42, 0.60, 0.20), vec3(h * 0.45, 0.21, 0.10), f); bx(vec3(e > 0.0 ? h - 0.13 : -h, 0.09, -0.42), vec3(e > 0.0 ? h : -h + 0.13, 0.55, 0.42), f * 0.90); co(vec3(e * (h - 0.10), 0.0, -0.34), 0.014, 0.02, 0.09, vec3(0.20, 0.13, 0.08)); }
    el(vec3(-h * 0.60, 0.56, 0.02), vec3(0.19, 0.17, 0.075), pal(f.r * 9.0 + 0.4)); } t0(); }
/** 机。x0..x1、z0..z1、高さ h */
void desk(vec3 a, vec3 b, vec3 w) { sd((a.xz + b.xz) * 0.5, (b.xz - a.xz) * 0.5, 0.45); if (!bb(vec3(a.x, 0.0, a.z), b)) return; bx(vec3(a.x, b.y - 0.035, a.z), b, w * 1.12); for (int i = 0; i < 4; i++) { float x = i < 2 ? a.x + 0.05 : b.x - 0.05, z = (i == 0 || i == 2) ? a.z + 0.05 : b.z - 0.05; co(vec3(x, 0.0, z), 0.018, 0.022, b.y - 0.035, w * 0.62); } }
/** 画面と台。scr.z<0 の側が正面 */
void moni(vec3 b, float a, float lit) { tr(b.xz, a); if (bb(vec3(-0.31, b.y, -0.12), vec3(0.31, b.y + 0.52, 0.12))) { co(vec3(0.0, b.y, 0.0), 0.11, 0.10, 0.014, vec3(0.13)); bx(vec3(-0.022, b.y, -0.012), vec3(0.022, b.y + 0.20, 0.012), vec3(0.15)); if (bx(vec3(-0.29, b.y + 0.12, -0.035), vec3(0.29, b.y + 0.47, -0.012), vec3(0.09))) { vec3 q = rO + rD * rT; vec2 u = vec2(q.x / 0.29, (q.y - b.y - 0.295) / 0.175); if (rD.z > 0.0 && max(abs(u.x) * 1.0, abs(u.y)) < 0.94) { float l = step(0.45, fract(q.y * 38.0)) * step(u.x, 0.55 * sin(floor(q.y * 38.0) * 2.7)); rC = mix(vec3(0.05), vec3(0.22, 0.32, 0.45) + 0.30 * l * (1.0 - rmF), 0.2 + 0.8 * lit); rM = 4.0; } } } t0(); }
/** 窓の奥の部屋。sz=部屋の大きさ（奥行き 5m より深ければ店） id=部屋の番号 */
vec3 room(vec2 o, vec3 d, vec3 sz, vec2 id, float lit) {
  float r1 = h21(id), r2 = h21(id + 7.7), r3 = h21(id + 3.1), r4 = h21(id + 5.9), shop = step(5.0, sz.z); rmF = smoothstep(12.0, 34.0, length(vWP - cameraPosition)); d.z = max(d.z, 1e-3);
  if (abs(d.x) < 2e-4) d.x = 2e-4; if (abs(d.y) < 2e-4) d.y = 2e-4; // 視線が真横のとき 0 で割らない（窓に黒い横線が出る）
  if (shop < 0.5) { // カーテン・ブラインド（店にはかけない）。かくれる所は奥を計算しない
    float cx = o.x / sz.x, cover = r3 < 0.35 ? 0.0 : r3 < 0.7 ? 0.16 + 0.2 * r1 : r3 < 0.86 ? 0.5 : 0.0, fo = sin(o.x * 38.0 + 1.6 * sin(o.x * 9.0 + r1 * 6.0));
    if (min(cx, 1.0 - cx) < cover) return mix(vec3(0.72, 0.68, 0.60), vec3(0.55, 0.60, 0.58), r2) * (0.74 + 0.26 * fo * (1.0 - rmF)) * (0.8 + 0.4 * lit) * (0.8 + 0.2 * smoothstep(0.0, 0.5, o.y));
    if (r3 >= 0.86 && o.y > sz.y * (0.25 + 0.5 * r1)) return vec3(0.70, 0.70, 0.67) * (0.7 + 0.3 * mix(step(0.3, fract(o.y * 14.0)), 0.7, rmF)); }
  vec3 k = vec3((d.x > 0.0 ? sz.x - o.x : -o.x) / d.x, (d.y > 0.0 ? sz.y - o.y : -o.y) / d.y, sz.z / d.z);
  float t = max(min(k.x, min(k.y, k.z)), 1e-4); vec3 p = vec3(o, 0.0) + d * t;
  vec3 wall = mix(vec3(0.66, 0.62, 0.54), vec3(0.60, 0.63, 0.64), step(0.5, r2)) * (0.8 + 0.3 * r1), wood = mix(vec3(0.34, 0.23, 0.14), vec3(0.52, 0.42, 0.30), r2), c; float nb = id.x * 3.7 + id.y * 1.3, X = sz.x, Z = sz.z; bool eat = shop > 0.5 && rmT > 0.5 && rmT < 1.5, wear = shop > 0.5 && rmT > 1.5 && rmT < 2.5, book = shop > 0.5 && rmT > 2.5 && rmT < 3.5, lob = shop > 0.5 && rmT > 3.5, any = shop > 0.5 && rmT < 0.5; gBk = book ? 1.0 : 0.0;
  if (t == k.z) { // 奥の壁
    c = wall; float u = p.x / X;
    if (eat) { if (u > 0.70 && u < 0.88 && p.y < 1.95) c = vec3(0.26, 0.30, 0.42) * (0.75 + 0.2 * sin(p.x * 36.0)); } // のれん口
    else if (wear) { if (u > 0.80 && u < 0.95 && p.y < 2.0 && p.y > 0.2) c = vec3(0.55, 0.60, 0.62) * (0.7 + 0.25 * p.y / 2.0); } // 姿見
    else if (lob) { if (abs(u - 0.32) < 0.11 && abs(p.y - 1.65) < 0.34) c = mix(vec3(0.86), vec3(0.50, 0.47, 0.41) + 0.17 * cos(vec3(0.0, 0.5, 1.1) + r2 * 6.0 + p.y * 7.0 + sin(p.x * 3.0) * 1.2), step(abs(u - 0.32), 0.102) * step(abs(p.y - 1.65), 0.30)); else if (u > 0.62 && u < 0.80 && p.y < 2.05) c = mix(wood * 0.75, wood * 1.05, step(0.02, abs(u - 0.62)) * step(p.y, 2.0)) * (0.85 + 0.15 * step(0.5, fract(p.x * 3.0))); if (p.y < 0.09) c = wood * 0.5; }
    else if (shop > 0.5) { if (u >= 0.72 && u <= 0.92 && p.y < 2.0) c = mix(vec3(0.16, 0.13, 0.11), vec3(0.30, 0.34, 0.46) * (0.7 + r1), step(1.55, p.y)) * (0.9 + 0.1 * sin(p.x * 40.0)); } // 奥へののれん口
    c *= 0.72 + 0.28 * smoothstep(0.0, 0.5, min(p.x, X - p.x)); }
  else if (t == k.y) {
    if (d.y > 0.0) { float bar = step(abs(fract(p.x / (X / (shop > 0.5 ? 2.0 : 1.0))) - 0.5), 0.10) * step(0.14, fract(p.z / 1.5)) * step(0.4, p.z); vec2 g_ = abs(fract(p.xz / 0.6) - 0.5); c = vec3(0.60, 0.60, 0.58) * (1.0 - 0.18 * step(0.485, max(g_.x, g_.y)) * (1.0 - rmF)) + vec3(1.0, 0.95, 0.85) * bar * (0.35 + 2.1 * lit); }
    else { float pl = r3 < 0.5 ? floor(p.x / 0.12) : floor(p.x / 0.45) + floor(p.z / 0.45) * 7.0; c = (r3 < 0.5 ? wood * 1.05 : vec3(0.50, 0.49, 0.46)) * mix(0.82 + 0.3 * h21(vec2(pl, nb)), 0.97, rmF); c += vec3(0.30, 0.28, 0.24) * lit * smoothstep(0.24, 0.0, abs(fract(p.x / (X / (shop > 0.5 ? 2.0 : 1.0))) - 0.5)) * 0.6; } } // 床に映る天井の灯り
  else { c = wall * 0.86; if (eat && p.z > 0.7) { if (p.y < 0.95) c = wood * 0.6; else if (fract(p.z / 0.62) < 0.36 && p.y > 1.35 && p.y < 1.85) c = vec3(0.82, 0.77, 0.62) * (0.8 + 0.2 * step(0.3, fract(p.z / 0.62 * 14.0))); } c *= 0.75 + 0.25 * smoothstep(0.0, 0.5, Z - p.z); } // 壁の品書き
  rA = vec3(o, 0.0); rB = d; t0(); rT = t; rM = 0.0; rSh = 1.0; rN = vec3(0.0); rC = c; rFl = t == k.y && d.y < 0.0 ? p : vec3(1e3); vec3 cloth_ = pal(r4 + 0.13), P0 = vec3(0.0), P1 = vec3(0.0), fC = c, fN = vec3(0.0); vec2 S0 = vec2(0.0), S1 = vec2(0.0); vec4 M0 = vec4(0.0), M1 = vec4(0.0); float fT = t, fM = 0.0, fS = 1.0, sn = 0.0, sL = 0.0, r5 = h21(id + 11.3); bool who = lit + uDay > 0.15;
  for (int ps = 0; ps < 2; ps++) { // 1 回目は目から、2 回目は光のほうへ（影）
  rP = float(ps); if (ps == 1) { fC = rC; fN = rN; fT = rT; fM = rM; fS = rSh; rFl = vec3(1e3); p = vec3(o, 0.0) + d * fT; vec3 gn = fN != vec3(0.0) ? fN : t == k.z ? vec3(0.0, 0.0, -1.0) : t == k.y ? vec3(0.0, -sign(d.y), 0.0) : vec3(-sign(d.x), 0.0, 0.0), L = rS;
    if (rS.z < -0.06 && uDay > 0.02) { vec2 w_ = p.xy - rS.xy * (p.z / rS.z); float e_ = 0.012 + 0.012 * p.z, x_ = abs(w_.x - X * 0.5); sn = smoothstep(X * 0.5 - 0.22 + e_, X * 0.5 - 0.22 - e_, x_) * smoothstep(0.55 - e_, 0.55 + e_, w_.y + shop * 0.5) * smoothstep(sz.y - 0.35 + e_, sz.y - 0.35 - e_, w_.y) * smoothstep(0.02, 0.02 + e_ * 2.0, x_) * max(dot(gn, rS), 0.0) * uDay; }
    if (sn < 0.01) { L = vec3((shop > 0.5 ? (p.x < X * 0.5 ? 0.25 : 0.75) : 0.5) * X, sz.y, clamp(p.z, 0.8, Z - 0.6)) - p; sL = lit * step(0.05, dot(gn, L)); L /= max(length(L), 0.01); }
    if (rmF > 0.45 || uPost < 0.5 || max(sn, sL) < 0.02 || fM > 2.5) break; if (abs(L.x) < 2e-4) L.x = 2e-4; if (abs(L.y) < 2e-4) L.y = 2e-4; rA = p + gn * 0.012; rB = L; t0(); rT = sn > 0.01 ? -p.z / rS.z : (sz.y - p.y) / max(L.y, 0.05); rN = vec3(0.0); rM = 0.0; } // P,S=鉢植えの場所と、高さ・番号
#if RM_SHOP
  if (any || book) { // 品物の店: 壁の棚、まんなかの棚、手前の台
    shf(vec3(0.0, 0.0, Z - 0.38), vec3(X * 0.68, 2.07, Z), 1.0, wood); shf(vec3(0.0, 0.0, 0.95), vec3(0.34, 1.73, Z - 0.40), 2.0, wood); shf(vec3(X - 0.34, 0.0, 0.95), vec3(X, 1.73, Z - 0.40), 2.0, wood); sd(vec2(X * 0.34, Z), vec2(X * 0.34, 0.4), 0.5); sd(vec2(0.0, 3.2), vec2(0.34, 2.3), 0.5); sd(vec2(X, 3.2), vec2(0.34, 2.3), 0.5);
    float a0 = (0.16 + 0.20 * r3) * X, z0 = 2.7 + r1 * 0.8; shf(vec3(a0, 0.0, z0), vec3(a0 + 0.42 * X, 1.39, z0 + 0.62), 1.0, wood * 0.9); sd(vec2(a0 + 0.21 * X, z0 + 0.31), vec2(0.21 * X, 0.31), 0.6);
    float x0 = (r2 < 0.5 ? 0.09 : 0.58) * X, x1 = x0 + 0.32 * X, zt = 0.62 + r2 * 0.3; desk(vec3(x0, 0.0, zt), vec3(x1, 0.72, zt + 0.62), wood); if (bb(vec3(x0, 0.72, zt), vec3(x1, 1.14, zt + 0.62))) for (int i = 0; i < 12; i++) { float j = mod(float(i), 6.0), e = floor(float(i) / 6.0), g = h21(vec2(float(i), nb + 2.0)), x = x0 + 0.13 + j * (x1 - x0 - 0.26) / 5.0, z = zt + 0.16 + e * 0.27, hh = 0.09 + 0.15 * h21(vec2(floor(j / 2.0), nb + e)) + e * 0.07; vec3 q = hue7(floor(h21(vec2(floor(j / 2.0), nb + e * 3.0)) * 7.0)) * (0.85 + 0.3 * g);
      if (book) { float n_ = 2.0 + floor(g * 5.0); if (bx(vec3(x - 0.085, 0.72, z - 0.115), vec3(x + 0.085, 0.72 + n_ * 0.026, z + 0.115), q) && rN.y < 0.5) rC = mix(vec3(0.84, 0.81, 0.73), q, step(0.35, fract((rO.y + rD.y * rT - 0.72) / 0.026))); } else if (g < 0.38) { co(vec3(x, 0.72, z), 0.052, 0.052, hh, q); co(vec3(x, 0.72 + hh, z), 0.044, 0.040, 0.022, vec3(0.75)); } else if (g < 0.62) { co(vec3(x, 0.72, z), 0.045, 0.040, hh * 0.72, q); co(vec3(x, 0.72 + hh * 0.72, z), 0.018, 0.016, hh * 0.5, q * 0.7); } else bx(vec3(x - 0.062, 0.72, z - 0.05), vec3(x + 0.062, 0.72 + hh, z + 0.05), q); }
    if (who && r5 < 0.55) M0 = vec4(a0 + (0.10 + 0.22 * r4) * X, z0 - 0.42, 3.1416 + 0.4 * (r4 - 0.5), 0.0); if (who && r5 > 0.35 && r5 < 0.8) M1 = vec4(0.72, 2.2 + r3, 1.5708, 0.0);
    if (r4 < 0.4) { P0 = vec3(r2 < 0.5 ? X * 0.86 : X * 0.12, 0.0, 0.55); S0 = vec2(1.05 + 0.4 * r1, r4 + r1); } }
  else if (eat) { // 飲食の店: 奥の台とびん、食卓、いす、つり下げの灯り
    if (bb(vec3(0.0, 0.0, Z - 1.02), vec3(X * 0.64, 1.10, Z - 0.5))) { bx(vec3(0.0, 1.0, Z - 1.02), vec3(X * 0.64, 1.045, Z - 0.50), wood * 1.3); if (bx(vec3(0.0, 0.0, Z - 0.96), vec3(X * 0.63, 1.0, Z - 0.54), wood * 0.72)) rC *= 1.0 - 0.35 * step(fract((rO.x + rD.x * rT) / 0.5), 0.03) * (1.0 - rmF); } sd(vec2(X * 0.32, Z - 0.75), vec2(X * 0.32, 0.22), 0.55);
    if (bb(vec3(0.05, 1.18, Z - 0.24), vec3(X * 0.62, 1.95, Z))) { bx(vec3(0.05, 1.18, Z - 0.22), vec3(X * 0.62, 1.205, Z), wood * 1.2); bx(vec3(0.05, 1.55, Z - 0.22), vec3(X * 0.62, 1.575, Z), wood * 1.2); vec3 q = rO + rD * ((Z - 0.12 - rO.z) * rI.z); float rw = q.y > 1.56 ? 1.0 : 0.0, cx = floor(q.x / 0.105); for (int i = 0; i < 3; i++) { float x_ = cx + float(i) - 1.0, g = h21(vec2(x_, nb + rw)); if (g > 0.88 || x_ < 1.0 || x_ * 0.105 > X * 0.60) continue; vec3 b_ = vec3((x_ + 0.5) * 0.105, rw > 0.5 ? 1.575 : 1.205, Z - 0.12), q_ = g < 0.3 ? vec3(0.16, 0.26, 0.12) : g < 0.55 ? vec3(0.38, 0.19, 0.07) : vec3(0.68, 0.68, 0.62); if (co(b_, 0.036, 0.036, 0.17, q_)) { float y_ = rO.y + rD.y * rT - b_.y; if (y_ > 0.05 && y_ < 0.12) rC = mix(rC, vec3(0.86, 0.82, 0.72), 0.85); } co(b_ + vec3(0.0, 0.17, 0.0), 0.036, 0.012, 0.045, q_); co(b_ + vec3(0.0, 0.21, 0.0), 0.012, 0.012, 0.07, q_); } }
    for (int i = 0; i < 6; i++) { float j = mod(float(i), 3.0), e = floor(float(i) / 3.0), g = h21(vec2(float(i), nb)); vec2 q = vec2((j + 0.5) * X / 3.0, e < 0.5 ? 1.15 + r2 * 0.25 : 3.05 + r1 * 0.5); pend(q, 1.98, sz.y, wood * 0.45 + 0.05, lit);
      sd(q, vec2(0.40), 0.35); if (!bb(vec3(q.x - 0.86, 0.0, q.y - 0.44), vec3(q.x + 0.86, 0.98, q.y + 0.44))) { sd(q - vec2(0.60, 0.0), vec2(0.16), 0.38); sd(q + vec2(0.60, 0.0), vec2(0.16), 0.38); continue; }
      if (r3 < 0.5) co(vec3(q.x, 0.70, q.y), 0.38, 0.39, 0.032, wood * 1.35); else bx(vec3(q.x - 0.36, 0.70, q.y - 0.34), vec3(q.x + 0.36, 0.732, q.y + 0.34), wood * 1.35); co(vec3(q.x, 0.02, q.y), 0.026, 0.026, 0.68, vec3(0.13)); co(vec3(q.x, 0.0, q.y), 0.21, 0.19, 0.022, vec3(0.13));
      co(vec3(q.x + 0.13, 0.732, q.y + 0.10), 0.024, 0.024, 0.125, vec3(0.42, 0.10, 0.07)); co(vec3(q.x + 0.13, 0.857, q.y + 0.10), 0.016, 0.010, 0.022, vec3(0.75)); co(vec3(q.x - 0.15, 0.732, q.y - 0.09), 0.035, 0.068, 0.055, g < 0.5 ? vec3(0.80, 0.80, 0.76) : vec3(0.22, 0.30, 0.42)); if (g > 0.3) { co(vec3(q.x + 0.05, 0.732, q.y - 0.16), 0.028, 0.034, 0.085, vec3(0.70, 0.74, 0.74)); } bx(vec3(q.x - 0.03, 0.732, q.y + 0.10), vec3(q.x + 0.06, 0.90, q.y + 0.112), vec3(0.82, 0.77, 0.64));
      for (int e_ = 0; e_ < 2; e_++) { float e = e_ == 0 ? -1.0 : 1.0; chair(q + vec2(0.58 * e, 0.0), -1.5708 * e + (fract(g * 7.0 * e) - 0.5) * 0.5, wood * 0.85, cloth_); } }
    if (who && r5 < 0.75) { vec2 q = vec2((floor(mod(r5 * 37.0, 3.0)) + 0.5) * X / 3.0, 1.15 + r2 * 0.25); M0 = vec4(q + vec2(0.56, 0.0), -1.5708, 1.0); if (r5 < 0.5) M1 = vec4(q - vec2(0.56, 0.0), 1.5708, 1.0); }
    if (r4 < 0.6) { P0 = vec3(r2 < 0.5 ? X * 0.95 : X * 0.05, 0.0, 0.42); S0 = vec2(1.2 + 0.35 * r1, r4 + r2); } }
  else if (wear) { // 服の店: 壁ぞいと、まんなかの服かけ、胸像、たたんだ服の台
    float a0 = (0.20 + 0.20 * r3) * X, z0 = 2.75 + r1 * 0.7; for (int i = 0; i < 4; i++) { tr(i == 0 ? vec2(0.25, Z - 0.32) : i == 1 ? vec2(0.30, 1.0) : i == 2 ? vec2(X - 0.30, 1.0) : vec2(a0, z0), (i == 1 || i == 2) ? -1.5708 : 0.0); rack(i == 0 ? X * 0.70 : i == 1 ? Z - 1.9 : i == 2 ? Z - 1.6 : 0.38 * X, i == 0 ? 1.72 : i == 3 ? 1.36 : 1.62, nb + float(i) * 5.0, i == 3); } t0(); sd(vec2(a0 + 0.19 * X, z0), vec2(0.19 * X, 0.16), 0.35);
    if (who && r5 < 0.6) M0 = vec4(a0 + 0.18 * X, z0 - 0.42, 3.1416 + 0.5 * (r4 - 0.5), 0.0);
    vec2 m = vec2((r2 < 0.5 ? 0.22 : 0.78) * X, 0.95); vec3 f = pal(r3 + 0.21); sd(m, vec2(0.10), 0.45); if (bb(vec3(m.x - 0.26, 0.0, m.y - 0.20), vec3(m.x + 0.26, 1.62, m.y + 0.20))) { co(vec3(m.x, 0.0, m.y), 0.16, 0.15, 0.022, vec3(0.20, 0.15, 0.10)); co(vec3(m.x, 0.022, m.y), 0.013, 0.013, 0.85, vec3(0.24, 0.18, 0.12)); el(vec3(m.x, 1.27, m.y), vec3(0.190, 0.185, 0.115), f); el(vec3(m.x, 1.10, m.y), vec3(0.140, 0.20, 0.10), f); co(vec3(m.x, 0.76, m.y), 0.205, 0.130, 0.30, f * 0.92); el(vec3(m.x - 0.148, 1.335, m.y), vec3(0.055, 0.080, 0.072), f); el(vec3(m.x + 0.148, 1.335, m.y), vec3(0.055, 0.080, 0.072), f); co(vec3(m.x, 1.40, m.y), 0.052, 0.045, 0.12, vec3(0.78, 0.72, 0.62)); el(vec3(m.x, 1.525, m.y), vec3(0.046, 0.022, 0.046), wood); }
    float x0 = (r2 < 0.5 ? 0.42 : 0.14) * X; desk(vec3(x0, 0.0, 0.80), vec3(x0 + 0.44 * X, 0.74, 1.45), wood); if (bb(vec3(x0, 0.74, 0.80), vec3(x0 + 0.44 * X, 0.98, 1.45))) for (int i = 0; i < 10; i++) { float j = mod(float(i), 5.0), e = floor(float(i) / 5.0), g = h21(vec2(float(i), nb + 4.0)), n_ = 2.0 + floor(g * 4.0); vec2 q = vec2(x0 + 0.24 + j * (0.44 * X - 0.48) / 4.0, 0.98 + e * 0.32); if (bx(vec3(q.x - 0.15, 0.74, q.y - 0.12), vec3(q.x + 0.15, 0.74 + n_ * 0.042, q.y + 0.12), pal(g))) { float l = (rO.y + rD.y * rT - 0.741) / 0.042; rC = pal(g + floor(l) * 0.143 * step(rN.y, 0.5) + (rN.y > 0.5 ? (n_ - 1.0) * 0.143 : 0.0)); if (rN.y < 0.5) rC *= 0.55 + 0.45 * sin(3.1416 * fract(l)); } } }
  else
#endif
#if RM_LOB
  if (lob) { // 受付や待合: 台、画面、長いす、鉢植え
    float zc = 2.7 + r1 * 0.8; if (bb(vec3(X * 0.30, 0.0, zc), vec3(X * 0.86, 1.10, zc + 0.6))) { bx(vec3(X * 0.29, 1.0, zc - 0.05), vec3(X * 0.87, 1.045, zc + 0.6), vec3(0.78, 0.76, 0.72)); if (bx(vec3(X * 0.30, 0.0, zc), vec3(X * 0.86, 1.0, zc + 0.55), wood * 0.95)) rC *= 1.0 - 0.3 * step(fract((rO.x + rD.x * rT) / 0.7), 0.02) * (1.0 - rmF); } sd(vec2(X * 0.58, zc + 0.28), vec2(X * 0.28, 0.28), 0.6); moni(vec3(X * 0.68, 1.045, zc + 0.32), 3.1416 - 0.35, lit); if (who && r5 < 0.7) M0 = vec4(X * 0.52, zc + 0.86, 0.15, 0.0);
    vec3 f = mix(vec3(0.24, 0.30, 0.32), vec3(0.42, 0.30, 0.22), step(0.5, r1)); sofa(vec2(X * (0.16 + 0.10 * r2) + 0.5, 1.30), 0.0, min(1.7, X * 0.45), f); vec2 q = vec2(X * (0.16 + 0.10 * r2) + 0.5, 0.62); sd(q, vec2(0.3, 0.2), 0.35); if (bb(vec3(q.x - 0.42, 0.0, q.y - 0.24), vec3(q.x + 0.42, 0.42, q.y + 0.24))) { bx(vec3(q.x - 0.40, 0.33, q.y - 0.22), vec3(q.x + 0.40, 0.36, q.y + 0.22), wood * 1.2); bx(vec3(q.x - 0.36, 0.0, q.y - 0.18), vec3(q.x - 0.33, 0.33, q.y + 0.18), wood * 0.7); bx(vec3(q.x + 0.33, 0.0, q.y - 0.18), vec3(q.x + 0.36, 0.33, q.y + 0.18), wood * 0.7); bx(vec3(q.x - 0.12, 0.36, q.y - 0.10), vec3(q.x + 0.09, 0.385, q.y + 0.06), pal(r3)); }
    { P0 = vec3(X * 0.90, 0.0, 0.85); S0 = vec2(1.35 + 0.3 * r1, r2); } if (r3 < 0.6) { P1 = vec3(X * 0.20, 0.0, Z - 0.5); S1 = vec2(1.5, r3); } }
  else
#endif
#if RM_HOME
  if (r1 < 0.42) { // 仕事の部屋
    gBk = step(0.5, r4); float a = r3 < 0.5 ? 0.12 : X * 0.42, xl = X * 0.44; shf(vec3(a, 0.0, Z - 0.36), vec3(a + xl, 1.73, Z), 1.0, wood * 0.9); sd(vec2(a + xl * 0.5, Z), vec2(xl * 0.5, 0.36), 0.5);
    float x0 = (0.12 + 0.20 * r2) * X, x1 = x0 + 0.50 * X; desk(vec3(x0, 0.0, 1.55), vec3(x1, 0.72, 2.2), wood); vec2 m = vec2((x0 + x1) * 0.5, 1.85); moni(vec3(m, 0.72).xzy, 3.1416 * step(0.5, r3) + 0.25 * (r2 - 0.5), lit); bx(vec3(m.x - 0.20, 0.72, 2.0), vec3(m.x + 0.20, 0.738, 2.13), vec3(0.16)); co(vec3(x1 - 0.14, 0.72, 1.75), 0.034, 0.038, 0.09, pal(r2)); if (bx(vec3(x0 + 0.07, 0.72, 1.68), vec3(x0 + 0.28, 0.72 + 0.05 + 0.08 * r4, 1.97), vec3(0.80, 0.79, 0.74))) rC *= 1.0 - 0.25 * step(0.5, fract((rO.y + rD.y * rT) * 60.0)) * (1.0 - rmF);
    if (who && r5 < 0.45) M0 = vec4(m.x + 0.05, 2.60, 0.5 * (r4 - 0.5), 1.0);
    tr(vec2(m.x + 0.05, 2.62), 0.5 * (r4 - 0.5)); sd(vec2(m.x, 2.62), vec2(0.2), 0.4); if (bb(vec3(-0.32, 0.0, -0.32), vec3(0.32, 1.05, 0.34))) { vec3 f = cloth_ * 0.8; el(vec3(0.0, 0.47, 0.0), vec3(0.245, 0.05, 0.235), f); el(vec3(0.0, 0.78, 0.22), vec3(0.215, 0.27, 0.05), f); co(vec3(0.0, 0.10, 0.0), 0.026, 0.026, 0.33, vec3(0.15)); bx(vec3(-0.29, 0.05, -0.022), vec3(0.29, 0.10, 0.022), vec3(0.14)); bx(vec3(-0.022, 0.05, -0.29), vec3(0.022, 0.10, 0.29), vec3(0.14)); } t0();
    if (r4 > 0.35) { P0 = vec3(r3 < 0.5 ? X * 0.86 : X * 0.12, 0.0, 0.85 + r2 * 0.8); S0 = vec2(1.15 + 0.35 * r2, r4); } }
  else if (r1 < 0.74) { // くつろぐ部屋
    float q = r3 < 0.5 ? 0.0 : 1.0; vec3 f = mix(cloth_, vec3(0.5, 0.48, 0.44), 0.35); vec2 s = vec2(X * 0.46, Z - 0.75); sofa(s, 0.0, 1.9, f); if (abs(rA.x + rB.x * k.z - s.x) < 0.42 && t == k.z && ps == 0 && rM == 0.0 && rT == t && abs(p.y - 1.70) < 0.27) rC = mix(vec3(0.85), vec3(0.50, 0.47, 0.41) + 0.17 * cos(vec3(0.0, 0.5, 1.1) + r2 * 6.0 + p.y * 9.0 + sin(p.x * 4.0) * 1.3), step(abs(p.x - s.x), 0.38) * step(abs(p.y - 1.70), 0.23)) * 0.9; // 額の絵
    if (who && r5 < 0.45) M0 = vec4(s.x + (r5 < 0.22 ? 0.42 : -0.38), Z - 0.80, 0.12, 1.0);
    vec2 m = vec2(s.x, Z - 1.75); sd(m, vec2(0.35, 0.2), 0.4); if (bb(vec3(m.x - 0.52, 0.0, m.y - 0.32), vec3(m.x + 0.52, 0.62, m.y + 0.32))) { if (r4 < 0.5) co(vec3(m.x, 0.34, m.y), 0.44, 0.45, 0.03, wood * 1.2); else bx(vec3(m.x - 0.50, 0.34, m.y - 0.28), vec3(m.x + 0.50, 0.37, m.y + 0.28), wood * 1.2); for (int i = 0; i < 4; i++) co(vec3(m.x + (i < 2 ? -0.27 : 0.27), 0.0, m.y + ((i == 0 || i == 2) ? -0.18 : 0.18)), 0.012, 0.020, 0.34, wood * 0.7); co(vec3(m.x + 0.12, 0.37, m.y), 0.030, 0.036, 0.075, vec3(0.80, 0.79, 0.75)); bx(vec3(m.x - 0.26, 0.37, m.y - 0.10), vec3(m.x - 0.04, 0.395, m.y + 0.07), pal(r2)); }
    float lx = q > 0.5 ? 0.30 : X - 0.30; sd(vec2(lx, Z - 0.5), vec2(0.1), 0.35); if (bb(vec3(lx - 0.20, 0.0, Z - 0.70), vec3(lx + 0.20, 1.68, Z - 0.30))) { co(vec3(lx, 0.0, Z - 0.5), 0.14, 0.13, 0.025, vec3(0.16)); co(vec3(lx, 0.02, Z - 0.5), 0.010, 0.010, 1.38, vec3(0.20)); if (co(vec3(lx, 1.36, Z - 0.5), 0.19, 0.125, 0.29, vec3(0.86, 0.78, 0.62) * (0.75 + 1.3 * lit))) rM = lit > 0.1 ? 3.0 : 0.0; } // 立てた灯り
    float cx = q > 0.5 ? X - 0.62 : 0.62; if (bb(vec3(cx - 0.50, 0.0, 0.50), vec3(cx + 0.50, 0.62, 0.90))) { if (bx(vec3(cx - 0.50, 0.10, 0.50), vec3(cx + 0.50, 0.60, 0.88), wood)) rC *= 1.0 - 0.4 * step(abs(rO.x + rD.x * rT - cx), 0.006) * (1.0 - rmF); } sd(vec2(cx, 0.69), vec2(0.5, 0.19), 0.45); { P0 = vec3(cx - 0.18, 0.60, 0.69); S0 = vec2(0.62 + 0.2 * r2, r4); } if (r2 > 0.4) { P1 = vec3(q > 0.5 ? 0.42 : X - 0.42, 0.0, 1.25); S1 = vec2(1.35, r2); } }
  else { // 食卓の部屋
    vec2 q = vec2(X * (0.40 + 0.2 * r2), 2.05); desk(vec3(q.x - 0.62, 0.0, q.y - 0.38), vec3(q.x + 0.62, 0.72, q.y + 0.38), wood * 1.1); for (int i = 0; i < 4; i++) { float e = i < 2 ? 1.0 : -1.0, g = (i == 0 || i == 2) ? -1.0 : 1.0; chair(q + vec2(0.31 * g, 0.60 * e), (i < 2 ? 0.0 : 3.1416) - 0.17 * g * e, wood, cloth_); } pend(q, 1.55, sz.y, r4 < 0.5 ? vec3(0.72, 0.70, 0.64) : vec3(0.16, 0.17, 0.18), lit);
    if (bb(vec3(q.x - 0.4, 0.72, q.y - 0.25), vec3(q.x + 0.4, 1.12, q.y + 0.25))) { co(vec3(q.x, 0.72, q.y), 0.040, 0.026, 0.17, vec3(0.68, 0.74, 0.74)); el(vec3(q.x, 0.97, q.y), vec3(0.075, 0.07, 0.075), vec3(0.22, 0.34, 0.14)); el(vec3(q.x + 0.04, 1.01, q.y - 0.03), vec3(0.036), pal(r3 + 0.3) + 0.1); el(vec3(q.x - 0.045, 1.0, q.y - 0.02), vec3(0.034), vec3(0.82, 0.70, 0.42)); for (int i = 0; i < 2; i++) co(vec3(q.x + (i == 0 ? -0.30 : 0.30), 0.72, q.y - 0.12), 0.075, 0.105, 0.016, vec3(0.84, 0.83, 0.79)); }
    if (who && r5 < 0.45) { M0 = vec4(q + vec2(-0.31, -0.60), 3.1416 - 0.17, 1.0); if (r5 < 0.25) M1 = vec4(q + vec2(0.31, 0.60), -0.17, 1.0); }
    gBk = step(0.35, r4); float a = r3 < 0.5 ? 0.15 : X - 1.35; shf(vec3(a, 0.0, Z - 0.34), vec3(a + 1.2, 1.73, Z), 1.0, wood); sd(vec2(a + 0.6, Z), vec2(0.6, 0.34), 0.5); { P0 = vec3(r3 < 0.5 ? X - 0.45 : 0.45, 0.0, Z - 0.55); S0 = vec2(1.4, r4); } if (r2 > 0.5) { P1 = vec3(r3 < 0.5 ? X - 0.36 : 0.36, 0.0, 0.62); S1 = vec2(0.95, r2); } }
#else
  { }
#endif
  for (int i = 0; i < 2; i++) { vec2 q = i == 0 ? S0 : S1; if (q.x > 0.0) plant(i == 0 ? P0 : P1, q.x, q.y); vec4 m = i == 0 ? M0 : M1; if (m.x > 0.0) man(m.xy, m.z, m.w, fract(r5 * 7.7 + float(i) * 0.37)); }
  }
  float hid = rN != vec3(0.0) && (sn > 0.01 || sL > 0.0) && rmF <= 0.45 && uPost > 0.5 && fM < 2.5 && rM != 3.0 ? 1.0 : 0.0; rC = fC; rN = fN; rT = fT; rM = fM; rSh = fS;
  c = rC; if (rN != vec3(0.0)) { p = vec3(o, 0.0) + d * rT; // 当たった家具に、天井の灯りと窓の光を当てる
    if (rM > 0.5 && rM < 1.5) c = shelf(p.xy, d.xy / d.z, nb + 11.0 * step(p.z, Z - 1.0), c); else if (rM > 1.5 && rM < 2.5) c = shelf(p.zy, d.zy / abs(d.x), nb + 5.0 + step(0.0, d.x), c) * 0.95;
    if (rM < 2.5) { float up = max(rN.y, 0.0), fr = max(-rN.z, 0.0), dl = lit; c *= 0.50 + mix(0.24, 0.52, dl) * up + mix(0.50, 0.26, dl) * fr + 0.10 * abs(rN.x) + 0.06 * rN.x - 0.12 * max(-rN.y, 0.0); c *= 0.72 + 0.28 * smoothstep(0.0, 0.45, p.y); } else if (rM > 3.5) c *= 0.85 + 0.4 * max(rN.y, 0.0); }
  else c *= rSh;
  if (rM < 2.5) { c *= 1.0 - 0.34 * hid * sL * step(sn, 0.01) * smoothstep(0.45, 0.2, rmF); c *= 1.0 + vec3(2.7, 2.42, 1.98) * sn * (1.0 - hid * smoothstep(0.45, 0.2, rmF)); }
  if (rM < 2.5 || rM > 3.5) c *= mix(0.5, 1.0, exp(-p.z * 0.20)) * (0.86 + 0.14 * smoothstep(0.0, 1.2, p.y));
  return c;
}
`;
