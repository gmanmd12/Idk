"""Handheld phone footage over one room photo, for the browser test. Each frame carries its number in a
   strip at the left edge (outside what the phone screen shows), so the stand-in for Claude knows where
   the camera points.    make_footage.py out_folder room2.jpg"""
import sys, json, numpy as np, cv2
out, photo = sys.argv[1], sys.argv[2]
rng = np.random.default_rng(5); im = cv2.resize(cv2.imread(photo), (1280, 960)); FPS, w, h = 30, 720, 1280
keys = np.array([(0, 590, 520, 800), (4.5, 600, 525, 800), (6.5, 880, 560, 760), (9.5, 885, 560, 760), (12, 300, 560, 780), (15, 300, 560, 780), (17, 590, 520, 800), (22, 600, 520, 800)])
T = np.arange(0, keys[-1][0], 1 / FPS)
def ease(col):
    r = []
    for t in T:
        i = min(np.searchsorted(keys[:, 0], t, 'right') - 1, len(keys) - 2); u = (t - keys[i, 0]) / (keys[i + 1, 0] - keys[i, 0]); r.append(keys[i, col] + (keys[i + 1, col] - keys[i, col]) * u * u * (3 - 2 * u))
    return np.array(r)
wob = lambda a, f: a * sum(np.sin(2 * np.pi * f * k * T + rng.uniform(0, 7)) / k for k in (1, 1.7, 2.9))
cx, cy, vh, rot = ease(1) + wob(5, .4), ease(2) + wob(5, .5), ease(3) * (1 + wob(.005, .4)), wob(.013, .4)
vw = cv2.VideoWriter(out + '/room.avi', cv2.VideoWriter_fourcc(*'MJPG'), FPS, (w, h)); vw.set(cv2.VIDEOWRITER_PROP_QUALITY, 92); poses = []
for i in range(len(T)):
    s = h / vh[i]; c, n = np.cos(rot[i]) * s, np.sin(rot[i]) * s
    P = np.array([[c, -n, w / 2 - c * cx[i] + n * cy[i]], [n, c, h / 2 - n * cx[i] - c * cy[i]]]); poses.append(P.tolist())
    f = cv2.warpAffine(im, P, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    f[:12 * 32, :24] = 0
    for b in range(12):
        if i >> b & 1: f[b * 32:(b + 1) * 32, :24] = 255
    vw.write(f)
vw.release(); json.dump({'w': w, 'h': h, 'poses': poses}, open(out + '/room.json', 'w')); print(len(T))
