"""Fabrique assets/models/corps-humain.glb (corps des héros) à partir des données CC0 de MakeHuman.
Usage : python corps-glb.py <dossier des données MakeHuman> <sortie.glb>
Données : github.com/makehumancommunity/makehuman (data/3dobjs, data/rigs, data/targets), licence CC0.
Le corps est découpé en zones de tenue (bords nets : les triangles sont coupés sur la limite), chaque zone a ses UV
« tour / hauteur » pour les textures peintes du jeu (v = 1 en haut). Formes (morphs) : mince, colosse, poing, et lissages sous un costume
(oreilles, visage, corps). Couleur de sommet = creux et reliefs. Chaque zone a une deuxième liste de triangles, allégée (ennemis)."""
import json, struct, sys, os
import numpy as np
SRC, OUT = sys.argv[1], sys.argv[2]
A = lambda n: os.path.join(SRC, n)

V, F, EYV, g = [], [], set(), None
for l in open(A('base.obj')):
    if l[:2] == 'v ': V.append([float(x) for x in l.split()[1:4]])
    elif l[:2] == 'g ': g = l.split()[1]
    elif l[:2] == 'f ' and g == 'helper-l-eye': EYV |= {int(x.split('/')[0]) - 1 for x in l.split()[1:]}
    elif l[:2] == 'f ' and g == 'body': F.append([int(x.split('/')[0]) - 1 for x in l.split()[1:]])
V = np.array(V); NB = 13380
def target(n):
    D = np.zeros_like(V)
    for l in open(A(n + '.target')):
        if l[0] != '#' and l.strip(): a = l.split(); D[int(a[0])] = [float(x) for x in a[1:4]]
    return D
com = V + target('caucasian-male-young'); ideal = target('male-young-maxmuscle-averageweight-idealproportions'); U = 'universal-male-young-'
vs, pc, ds, sq, ch = (target(n) for n in ('torso-vshape-incr', 'torso-muscle-pectoral-incr', 'torso-muscle-dorsi-incr', 'head-square', 'chin-width-incr'))
VAR = {
    'fort': com + target(U + 'maxmuscle-averageweight') + ideal * .7 + vs * .5 + pc * .35 + ds * .5 + sq * .35 + ch * .5,
    'mince': com + target(U + 'maxmuscle-minweight') * .8 + target(U + 'averagemuscle-minweight') * .2 + ideal * .5 + vs * .25,
    'colosse': com + target(U + 'maxmuscle-maxweight') * 1.15 + ideal * .3 + vs * .9 + pc * .9 + ds * 1.2 + sq * .9 + ch * 1.3 + target('chin-prominent-incr') * .5,
}
skel = json.load(open(A('default.mhskel'))); W0 = json.load(open(A('default_weights.mhw')))['weights']
def joint(X, b, e='head'): return X[skel['joints'][skel['bones'][b][e]]].mean(0)

# ------- os du jeu : L = x négatif (convention du jeu), R = x positif (« .L » de MakeHuman)
BONES = ['hips', 'spine', 'chest', 'neck', 'head'] + [n + s for s in 'LR' for n in ('delt', 'arm', 'fore', 'twist', 'hand', 'glut', 'thigh', 'shin', 'foot')]
def bone(n):
    b, _, s = n.partition('.'); s = {'L': 'R', 'R': 'L', '': ''}[s]
    for k, v in (('shoulder01', 'delt'), ('upperarm', 'arm'), ('lowerarm01', 'fore'), ('lowerarm02', 'twist'), ('wrist', 'hand'), ('metacarpal', 'hand'), ('finger', 'hand'), ('upperleg01', 'glut'), ('upperleg02', 'thigh'), ('lowerleg', 'shin'), ('foot', 'foot'), ('toe', 'foot')):
        if b.startswith(k): return v + s
    if b in ('root', 'pelvis'): return 'hips'
    if b in ('spine05', 'spine04'): return 'spine'
    if b.startswith(('spine', 'clavicle', 'breast')): return 'chest'
    return 'neck' if b.startswith('neck') else 'head'
W = np.zeros((len(V), len(BONES))); FW = {}
for b, L in W0.items():
    for i, w in L: W[i, BONES.index(bone(b))] += w
    if b.startswith('finger'): FW[b] = np.zeros(len(V)); FW[b][[i for i, _ in L]] = [w for _, w in L]
W = W[:NB]; W /= W.sum(1)[:, None]

# ------- lissages : oreilles et visage sous un masque, orteils, bouts de seins et nombril sous un costume
X = VAR['fort'][:NB]
E = set()
for f in F:
    for i in range(4): a, b = f[i], f[(i + 1) % 4]; E.add((min(a, b), max(a, b)))
E = np.array(sorted(E)); deg = np.bincount(E.ravel(), minlength=NB)[:, None]
def smooth(P, m, n):
    P = P.copy(); m = m[:, None] * .5
    for _ in range(n):
        S = np.zeros_like(P); np.add.at(S, E[:, 0], P[E[:, 1]]); np.add.at(S, E[:, 1], P[E[:, 0]]); P += m * (S / np.maximum(deg, 1) - P)
    return P
def grow(m, n):
    for _ in range(n): k = m.copy(); np.maximum.at(k, E[:, 0], m[E[:, 1]] * .75); np.maximum.at(k, E[:, 1], m[E[:, 0]] * .75); m = k
    return m
ear = np.zeros(NB)
for n in ('l-ear-wing-decr', 'r-ear-wing-decr'): d = np.linalg.norm(target(n)[:NB], axis=1); ear[d > d.max() * .12] = 1
sst = lambda a, b, x: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1))
x, y, z = X.T
face = sst(.2, .5, z) * sst(6.9, 7.2, y) * (1 - sst(8.6, 8.9, y)) * (W[:, BONES.index('head')] > .5)
dist = lambda *p: np.sqrt(((np.stack([np.abs(x), y, z], 1) - p) ** 2).sum(1))
def nip():  # bout de sein : point le plus en avant du pectoral
    k = (np.abs(x) > .7) & (np.abs(x) < 1.6) & (y > 4.2) & (y < 5.6); L = smooth(X, k * 1., 6); i = np.argmax(np.where(k, np.linalg.norm(X - L, axis=1), 0)); return abs(x[i]), y[i], z[i]
nav = (np.abs(x) < .25) & (y > 1.9) & (y < 2.8) & (z > .3)
corps = np.clip(np.exp(-(dist(*nip()) / .38) ** 2) * 1.6, 0, 1) + nav * .9 + ((np.abs(x) < .35) & (y < 2.2) & (y > .2) & (z < .2)) * .8
def membrane(P, m):  # surface tendue sur les points de m (oreille effacée)
    k = np.nonzero(m)[0]; at = -np.ones(NB, int); at[k] = range(len(k)); M = np.zeros((len(k), len(k))); B = np.zeros((len(k), 3)); M[range(len(k)), range(len(k))] = deg[k, 0]
    for a, b in np.concatenate([E, E[:, ::-1]]):
        if at[a] >= 0:
            if at[b] >= 0: M[at[a], at[b]] -= 1
            else: B[at[a]] += P[b]
    Q = P.copy(); Q[k] = np.linalg.solve(M, B); return Q
# tête sous un tissu ou un casque : enveloppe extérieure (rayon maximal par direction) lissée ; aucun creux possible au nez, aux yeux ou à la bouche
EFF = smooth(membrane(X, grow(ear, 1) > .5), np.clip(grow(ear, 3), 0, 1), 12); HD = W[:, BONES.index('head')]; CT = np.array([0, 7.95, .42]); NA, NP = 120, 60
def direc(P): q = P - CT; l = np.linalg.norm(q, axis=1); return np.arctan2(q[:, 0], q[:, 2]), np.arcsin(np.clip(q[:, 1] / l, -1, 1)), l
R0 = np.zeros((NP, NA)); g = (np.arange(9) + .5) / 9; u, v = [k.ravel() for k in np.meshgrid(g, g)]
for f in np.array(F)[HD[np.array(F)].min(1) > .5]:
    a, b, c, d = EFF[f]; Q = np.outer((1 - u) * (1 - v), a) + np.outer(u * (1 - v), b) + np.outer(u * v, c) + np.outer((1 - u) * v, d); t, e, l = direc(Q)
    np.maximum.at(R0, (np.minimum(((e / np.pi + .5) * NP).astype(int), NP - 1), ((t / np.pi / 2 + .5) * NA).astype(int) % NA), l)
def flou(R, s):  # flou gaussien sur la sphère, trous ignorés
    m = (R > 0) * 1.; k = np.arange(-int(3 * s), int(3 * s) + 1); w = np.exp(-.5 * (k / s) ** 2)
    def pas(A):
        B = sum(w[i] * np.roll(A, k[i], 1) for i in range(len(k))); y = np.arange(NP); return sum(w[i] * B[np.clip(y + k[i], 0, NP - 1)] for i in range(len(k)))
    return pas(R) / np.maximum(pas(m), 1e-9)
def enveloppe(s, poids, creux=.09):
    R = flou(R0, s); t, e, l = direc(EFF); a, b = (t / np.pi / 2 + .5) * NA - .5, np.clip((e / np.pi + .5) * NP - .5, 0, NP - 1.001); i, j = np.floor(a).astype(int), b.astype(int); fa, fb = a - i, b - j; k = np.minimum(b + .5, NP - 1).astype(int); fond = np.clip(R0[k, np.floor(a + .5).astype(int) % NA] - l - creux, 0, .16)  # intérieur (bouche, narines, paupières) : reste sous la surface
    r = (R[j, i % NA] * (1 - fa) + R[j, (i + 1) % NA] * fa) * (1 - fb) + (R[j + 1, i % NA] * (1 - fa) + R[j + 1, (i + 1) % NA] * fa) * fb
    return (CT + (EFF - CT) * ((r - fond) / l)[:, None] - EFF) * poids[:, None]
VIS = enveloppe(1.7, np.clip(smooth(np.repeat(((HD > .5) & (X[:, 1] > 6.95) & (X[:, 2] > .25))[:, None] * 1., 3, 1), np.ones(NB), 6)[:, 0] * 1.5, 0, 1))
CASQUE = enveloppe(5.5, np.clip(smooth(np.repeat(((HD > .5) & (X[:, 1] > 6.9))[:, None] * 1., 3, 1), np.ones(NB), 5)[:, 0] * 1.4, 0, 1), .3)
CORPS = smooth(X, np.clip(corps, 0, 1), 14); CORPS = smooth(CORPS, np.clip(np.exp(-(dist(*nip()) / .42) ** 2) * 1.4, 0, 1), 90)
LIS = {'oreilles': EFF - X, 'visage': VIS, 'heaume': CASQUE, 'corps': CORPS - X}
# creux (assombris) et reliefs (éclaircis) : courbure moyenne lissée
fq = np.array(F); vn = np.zeros_like(X); qn = np.cross(X[fq[:, 2]] - X[fq[:, 0]], X[fq[:, 3]] - X[fq[:, 1]])
for i in range(4): np.add.at(vn, fq[:, i], qn)
vn /= np.linalg.norm(vn, axis=1)[:, None] + 1e-9; cav = np.zeros(NB)
for n, k in ((1, 1.2), (6, 1.6), (18, 1.5)): cav += k * ((smooth(X, np.ones(NB), n) - X) * vn).sum(1) / n ** .5 / .05
cav = smooth(np.repeat(cav[:, None], 3, 1), np.ones(NB), 2)[:, :1]; LIS['cav'] = np.clip(1 - .55 * cav, .5, 1.12)

# ------- poing : flexion des trois phalanges de chaque doigt autour de l'axe des jointures
def rot(ax, a): ax = ax / np.linalg.norm(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
Xf = VAR['fort']; fist = np.zeros((NB, 3))
for s in 'LR':
    j = lambda b, e='head': joint(Xf, f'{b}.{s}', e)
    k1, k4, wr = j('finger2-1'), j('finger5-1'), j('wrist'); pn = np.cross(k1 - wr, k4 - wr); pn /= np.linalg.norm(pn)
    if pn @ (j('finger3-3', 'tail') - j('finger3-1') - (j('finger3-1') - wr) * .5) < 0: pn = -pn  # vers la paume (sens où les doigts plient déjà)
    P = {}
    for d in range(1, 6):
        M = np.eye(4); dirf = j(f'finger{d}-2') - j(f'finger{d}-1')
        ax = np.cross(dirf, pn) if d > 1 else np.cross(dirf, pn * .5 + (k4 - k1) / np.linalg.norm(k4 - k1))
        for q, a in enumerate((1.2, 1.55, .95) if d > 1 else (.45, .55, .75)):
            h = j(f'finger{d}-{q + 1}'); R = np.eye(4); R[:3, :3] = rot(ax, a); R[:3, 3] = h - R[:3, :3] @ h; M = M @ R; P[f'finger{d}-{q + 1}.{s}'] = M.copy()
    for b, M in P.items(): w = FW[b][:NB, None]; H = np.c_[X, np.ones(NB)] @ M.T; fist += w * (H[:, :3] - X)
LIS['poing'] = fist

# ------- découpe en zones
S = {k: v[:NB] for k, v in VAR.items()}; EYV = VAR['fort'][sorted(EYV)]; EYR = np.ptp(EYV[:, 1]) / 2; print('oeil', EYV.min(0), EYV.max(0), joint(VAR['fort'], 'eye.L'))
ATT = [S['fort'], S['mince'] - S['fort'], S['colosse'] - S['fort'], LIS['oreilles'], LIS['visage'], LIS['heaume'], LIS['corps'], LIS['poing'], LIS['cav'], W]
SP = np.cumsum([0] + [a.shape[1] for a in ATT]); D = np.concatenate(ATT, 1)
T = np.array([t for f in F for t in ((f[0], f[1], f[2]), (f[0], f[2], f[3]))])
ZONES = ['head', 'face', 'yeux', 'neck', 'torso', 'hips', 'shoulder', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot']
Zi = {z: i for i, z in enumerate(ZONES)}
grp = {'hips': 'hips', 'spine': 'torso', 'chest': 'torso', 'neck': 'neck', 'head': 'head', 'delt': 'shoulder', 'arm': 'arm', 'fore': 'fore', 'twist': 'fore', 'hand': 'hand', 'glut': 'thigh', 'thigh': 'thigh', 'shin': 'shin', 'foot': 'foot'}
B2Z = np.zeros((len(BONES), len(ZONES)))
for i, b in enumerate(BONES): B2Z[i, Zi[grp[b if b in grp else b[:-1]]]] = 1
lab = (W[T].sum(1) @ B2Z).argmax(1)
J = lambda b, e='head': joint(Xf, b + '.L', e) # côté x > 0 ; le champ est miroir (|x|)
def cut(field, N, neg, pos):
    """coupe les triangles de N sur field = 0, puis les nomme neg / pos"""
    global D, T, lab
    P = D[:, :3].copy(); f = field(np.abs(P[:, 0]), P[:, 1], P[:, 2]); f[np.abs(f) < .012] = 0
    sel = N(lab, P[T].mean(1)); new, add = {}, []
    for t in T[sel]:
        for i in range(3):
            a, b = sorted((int(t[i]), int(t[(i + 1) % 3])))
            if f[a] * f[b] < 0 and (a, b) not in new: k = f[a] / (f[a] - f[b]); new[a, b] = len(D) + len(add); add.append(D[a] * (1 - k) + D[b] * k)
    if add: D = np.concatenate([D, np.array(add)]); f = np.concatenate([f, np.zeros(len(add))])
    TT, LL, SS = [], [], []
    for t, l, s in zip(T, lab, sel):
        t = [int(i) for i in t]; e = [new.get((min(t[i], t[(i + 1) % 3]), max(t[i], t[(i + 1) % 3]))) for i in range(3)]; c = [i for i in range(3) if e[i] is not None]
        if not c: o = [t]
        elif len(c) == 1: i = c[0]; o = [[t[i], e[i], t[(i + 2) % 3]], [e[i], t[(i + 1) % 3], t[(i + 2) % 3]]]
        elif len(c) == 2: i = 3 - sum(c); i = (i + 2) % 3; p, q, r = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; o = [[p, e[i], e[(i + 2) % 3]], [e[i], q, r], [e[i], r, e[(i + 2) % 3]]]
        else: raise SystemExit('3 coupes')
        for k in o: TT.append(k); LL.append(l); SS.append(s)
    T, lab, SS = np.array(TT), np.array(LL), np.array(SS); lab = np.where(SS, np.where(f[T].mean(1) < 0, Zi[neg], Zi[pos]), lab)
IN = lambda *n: (lambda l, c: np.isin(l, [Zi[i] for i in n]))
def along(a, b):
    d = b - a; L = d @ d; return lambda x, y, z: ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / L
sh, el, wr, hi, kn, an = J('upperarm01'), J('lowerarm01'), J('wrist'), J('upperleg01'), J('lowerleg01'), J('foot'); tu, tf, ts = along(sh, el), along(el, wr), along(kn, an)
cut(lambda x, y, z: .93 * (x - 2.15) + .36 * (y - 5.2), lambda l, c: np.isin(l, [Zi['torso'], Zi['shoulder'], Zi['arm']]) & (c[:, 1] > 4.4), 'torso', 'shoulder')
cut(lambda x, y, z: tu(x, y, z) - .4, IN('shoulder', 'arm'), 'shoulder', 'arm')
cut(lambda x, y, z: tf(x, y, z) - .14, IN('arm', 'fore'), 'arm', 'fore')
cut(lambda x, y, z: tf(x, y, z) - .95, IN('fore', 'hand'), 'fore', 'hand')
cut(lambda x, y, z: y - 6.74 + .28 * z, lambda l, c: np.isin(l, [Zi['neck'], Zi['torso']]) & (np.abs(c[:, 0]) < 1.6) & (c[:, 1] > 6), 'torso', 'neck')
cut(lambda x, y, z: y - 7.18 + .27 * z, IN('head', 'neck'), 'neck', 'head')
cut(lambda x, y, z: y - 1.98, IN('torso', 'hips', 'thigh'), 'hips', 'torso')
cut(lambda x, y, z: y - .5 - .7 * (x - .08), IN('hips', 'thigh'), 'thigh', 'hips')
cut(lambda x, y, z: ts(x, y, z) - .085 + .05 * z, IN('thigh', 'shin'), 'thigh', 'shin')
cut(lambda x, y, z: ts(x, y, z) - .97, IN('shin', 'foot'), 'shin', 'foot')
top = lambda x: 7.7 + .24 * sst(.16, .5, x)
def smin(a, b, k=.12): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
cut(lambda x, y, z: smin(top(x) - y, z - .52 - .2 * sst(7.5, 7.9, y)), IN('head'), 'head', 'face')
cut(lambda x, y, z: 1 - ((x - .305) / .215) ** 2 - ((y - 8.185) / .125) ** 2, lambda l, c: (l == Zi['head']) & (c[:, 2] > .55) & (c[:, 1] > 7.95) & (c[:, 1] < 8.45), 'head', 'yeux')

# ------- unités du jeu : mètres, pieds à 0, 1,85 m
H = D[:, 1].max() - D[:, 1].min(); K = 1.85 / H; Y0 = D[:, 1].min()
JN = {}
for v, Xv in VAR.items():
    P = lambda b, e='head': ((joint(Xv, b, e) - [0, Y0, 0]) * K).round(5).tolist()
    d = {'root': P('spine05'), 'neck': P('neck01'), 'head': P('head')}
    for s, m in (('R', 'L'), ('L', 'R')):
        for n, b in (('arm', 'upperarm01'), ('fore', 'lowerarm01'), ('hand', 'wrist'), ('index', 'finger2-1'), ('majeur', 'finger3-1'), ('petit', 'finger5-1'), ('thigh', 'upperleg01'), ('shin', 'lowerleg01'), ('foot', 'foot'), ('toe', 'toe2-1'), ('eye', 'eye')): d[n + s] = P(f'{b}.{m}')
    JN[v] = d
D[:, 1] -= Y0; D[:, :24] *= K
P3 = D[:, :3]; JF = {k: np.array(v) for k, v in JN['fort'].items()}

# ------- UV : u = tour (0 devant ; buste 0,5 devant ; tête 0,25 devant), v = hauteur (1 en haut du membre)
# ------- version légère : effondrement d'arêtes (erreur quadrique), sur les mêmes points ; un point de bord reste sur son bord
def alleger(T, lab, P, but):
    import heapq
    T = T.copy(); n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); a = np.linalg.norm(n, axis=1); ok = a > 1e-12; T, lab, n, a = T[ok], lab[ok], n[ok], a[ok]; n = n / a[:, None]
    q = np.c_[n, -(n * P[T[:, 0]]).sum(1)]; KQ = q[:, :, None] * q[:, None, :] * a[:, None, None]; Q = np.zeros((len(P), 4, 4)); VT = [set() for _ in P]; ZV = [set() for _ in P]
    for i in range(3): np.add.at(Q, T[:, i], KQ)
    for t, (tri, l) in enumerate(zip(T.tolist(), lab.tolist())):
        for v in tri: VT[v].add(t); ZV[v].add(l)
    T = T.tolist(); alive = [True] * len(T); gone = {}; ver = [0] * len(P); Ph = np.c_[P, np.ones(len(P))]; heap = []
    def push(u, v):
        if ZV[u] <= ZV[v]: e = Ph[v] @ (Q[u] + Q[v]) @ Ph[v] + 1e-9 * ((P[u] - P[v]) ** 2).sum(); heapq.heappush(heap, (e, u, v, ver[u], ver[v]))
    for tri in T:
        for i in range(3): push(tri[i], tri[(i + 1) % 3]); push(tri[(i + 1) % 3], tri[i])
    left = len(T)
    while heap and left > but:
        e, u, v, a, b = heapq.heappop(heap)
        if u in gone or v in gone or ver[u] != a or ver[v] != b: continue
        bad = False; near = {w for t in VT[u] for w in T[t]}; far = {w for t in VT[v] for w in T[t]}
        if len(near & far - {u, v}) > 2: continue
        for t in VT[u]:
            if v in T[t]: continue
            o = [P[w] for w in T[t]]; m = [P[v] if w == u else P[w] for w in T[t]]; n0 = np.cross(o[1] - o[0], o[2] - o[0]); n1 = np.cross(m[1] - m[0], m[2] - m[0])
            if n0 @ n1 < .3 * np.linalg.norm(n0) * np.linalg.norm(n1): bad = True; break
        if bad: continue
        gone[u] = v; Q[v] += Q[u]; ver[v] += 1
        for t in list(VT[u]):
            if v in T[t]:
                for w in T[t]: VT[w].discard(t)
                alive[t] = False; left -= 1
            else: T[t] = [v if w == u else w for w in T[t]]; VT[v].add(t)
        for w in {w for t in VT[v] for w in T[t]} - {v}: push(w, v); push(v, w)
    k = np.nonzero(alive)[0]; return np.array([T[i] for i in k]), lab[k]
TL, labL = alleger(T, lab, P3, 5200)
VI, UV, IDX, IDL = [], [], [], []; seen = {}
def uvs(zone, p, side):
    if zone in ('head', 'face', 'yeux'): c = JF['head'] + [0, .05, -.0]; q = p - c; a = np.arctan2(q[:, 0], q[:, 2]); return .25 + a / 2 / np.pi, .5 + np.arcsin(np.clip(q[:, 1] / np.linalg.norm(q, axis=1), -1, 1)) / np.pi
    if zone in ('torso', 'hips', 'neck'):
        a = np.arctan2(p[:, 0], p[:, 2] + (.01 if zone != 'neck' else -.03)); u = a / 2 / np.pi
        return (u + .5, (p[:, 1] - 1.05) / .54) if zone == 'torso' else (u, (p[:, 1] - (.86 if zone == 'hips' else 1.5)) / (.28 if zone == 'hips' else .12))
    a0, b0 = {'shoulder': ('arm', 'fore'), 'arm': ('arm', 'fore'), 'fore': ('fore', 'hand'), 'hand': ('hand', 'majeur'), 'thigh': ('thigh', 'shin'), 'shin': ('shin', 'foot'), 'foot': ('foot', 'toe')}[zone]
    A0, B0 = JF[a0 + side], JF[b0 + side]; d = B0 - A0; L = np.linalg.norm(d); d = d / L; f = np.array([0, 0, 1.]) if zone != 'foot' else np.array([0, 1., 0]); f = f - d * (f @ d); f /= np.linalg.norm(f); r = np.cross(f, d) * -1
    if r[0] < 0: r = -r
    q = p - A0; return np.arctan2(q @ r, q @ f) / 2 / np.pi, 1 - (q @ d) / L
for (TT, ll, dst) in ((T, lab, IDX), (TL, labL, IDL)):
  for zi, zone in enumerate(ZONES):
    Tz = TT[ll == zi]; out = []
    for side in 'LR':
        c = P3[Tz].mean(1)[:, 0]; Q = Tz[(c < 0) if side == 'L' else (c >= 0)]
        if not len(Q): continue
        u, v = uvs(zone, P3[Q.ravel()], side); u = u.reshape(-1, 3); v = v.reshape(-1, 3)
        u = np.where((u.max(1) - u.min(1) > .5)[:, None] & (u < u.max(1)[:, None] - .5), u + 1, u)
        for t, a, b in zip(Q, u, v):
            for i in range(3):
                k = (zi, int(t[i]), round(float(a[i]), 4), round(float(b[i]), 4))
                if k not in seen: seen[k] = len(VI); VI.append(k[1]); UV.append((k[2], k[3]))
                out.append(seen[k])
    dst.append(np.array(out, np.uint16))
VI = np.array(VI); assert len(VI) < 65535
Wt = D[VI, 25:]; o = np.argsort(-Wt, 1)[:, :4]; w = np.take_along_axis(Wt, o, 1); w /= w.sum(1)[:, None]

# ------- écriture du .glb
buf, views, accs = b'', [], []
def view(a, tgt=None):
    global buf
    while len(buf) % 4: buf += b'\0'
    views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': a.nbytes, **({'target': tgt} if tgt else {})}); buf += a.tobytes(); return len(views) - 1
def acc(a, typ, ct, tgt=34962, mm=False, norm=False):
    d = {'bufferView': view(a, tgt), 'componentType': ct, 'count': len(a), 'type': typ}
    if mm: d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
    if norm: d['normalized'] = True
    accs.append(d); return len(accs) - 1
def sparse(a): # forme locale : seuls les points déplacés sont stockés
    i = np.nonzero(np.abs(a).max(1) > 1e-5)[0]
    if len(i) > len(a) * .7: return acc(a, 'VEC3', 5126, None, True)
    accs.append({'componentType': 5126, 'count': len(a), 'type': 'VEC3', 'min': a.min(0).tolist(), 'max': a.max(0).tolist(), 'sparse': {'count': len(i), 'indices': {'bufferView': view(i.astype(np.uint16)), 'componentType': 5123}, 'values': {'bufferView': view(a[i])}}}); return len(accs) - 1
f32 = lambda a: a.astype(np.float32)
nrm = np.zeros_like(P3); fn = np.cross(P3[T[:, 1]] - P3[T[:, 0]], P3[T[:, 2]] - P3[T[:, 0]])
for i in range(3): np.add.at(nrm, T[:, i], fn)
nrm /= np.linalg.norm(nrm, axis=1)[:, None] + 1e-12
at = {'POSITION': acc(f32(P3[VI]), 'VEC3', 5126, mm=True), 'NORMAL': acc(f32(nrm[VI]), 'VEC3', 5126), 'TEXCOORD_0': acc(f32(np.array(UV)), 'VEC2', 5126), 'JOINTS_0': acc(o.astype(np.uint8), 'VEC4', 5121), 'WEIGHTS_0': acc(f32(w), 'VEC4', 5126), 'COLOR_0': acc(f32(np.repeat(D[VI, 24:25], 3, 1)), 'VEC3', 5126), '_VID': acc(VI.astype(np.float32), 'SCALAR', 5126)}
MORPH = ['mince', 'colosse', 'oreilles', 'visage', 'heaume', 'corps', 'poing']; tg = [{'POSITION': sparse(f32(D[VI, 3 + 3 * i:6 + 3 * i]))} for i in range(len(MORPH))]
prims = [{'attributes': at, 'indices': acc(ix, 'SCALAR', 5123, 34963), 'targets': tg, 'material': 0, 'extras': {'zone': z, 'leger': j}} for j, I in enumerate((IDX, IDL)) for z, ix in zip(ZONES, I)]
par = {'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck', 'delt': 'chest', 'arm': 'chest', 'fore': 'arm', 'twist': 'fore', 'hand': 'fore', 'glut': 'hips', 'thigh': 'hips', 'shin': 'thigh', 'foot': 'shin'}
def pos(b):
    if b in ('hips', 'spine', 'chest'): return np.array([0, {'hips': .95}.get(b, 1.05), 0])
    s = b[-1] if b[-1] in 'LR' and b not in par else ''; n = b[:-1] if s else b; return JF[{'delt': 'arm', 'twist': 'fore', 'glut': 'thigh'}.get(n, n) + s]
nodes = [{'name': 'corps', 'mesh': 0, 'skin': 0}] # jeu : primitives lues par zone
for b in BONES:
    s = b[-1] if b not in par and b != 'hips' else ''; p = par.get(b[:-1] if s else b); p = p and (p + s if p + s in BONES else p)
    nodes.append({'name': b, 'translation': (pos(b) - (pos(p) if p else 0)).tolist()})
    if p: nodes[1 + BONES.index(p)].setdefault('children', []).append(1 + BONES.index(b))
ibm = np.array([[1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, *(-pos(b)), 1] for b in BONES], np.float32)
OEIL = float(EYR * K)
gl = {'asset': {'version': '2.0', 'generator': 'corps-glb.py', 'copyright': 'CC0, MakeHuman (makehumancommunity.org)'}, 'scene': 0, 'scenes': [{'nodes': [0, 1]}], 'nodes': nodes, 'skins': [{'joints': list(range(1, 1 + len(BONES))), 'inverseBindMatrices': acc(ibm, 'MAT4', 5126, None)}],
      'materials': [{'name': 'corps', 'pbrMetallicRoughness': {'baseColorFactor': [.8, .62, .5, 1], 'metallicFactor': 0, 'roughnessFactor': .55}}], 'meshes': [{'name': 'corps', 'primitives': prims, 'weights': [0] * len(MORPH), 'extras': {'targetNames': MORPH, 'bones': BONES, 'joints': JN, 'oeil': OEIL}}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}
js = json.dumps(gl, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); buf += b'\0' * (-len(buf) % 4)
open(OUT, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + buf)
print(len(VI), 'points', len(T), 'triangles', len(TL), 'en léger', {z: (len(i) // 3, len(j) // 3) for z, i, j in zip(ZONES, IDX, IDL)}, os.path.getsize(OUT) // 1024, 'Ko')
if len(sys.argv) > 3: np.savez(sys.argv[3], D=D, T=T, lab=lab, TL=TL, labL=labL)
