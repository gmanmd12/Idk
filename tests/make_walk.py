"""Builds a handheld walk over still photos, with the true camera path, for testing the eye.
   make_walk.py out_folder photo photo photo      (photos are laid side by side as one long wall)"""
import sys, json, numpy as np, cv2
out, photos = sys.argv[1], sys.argv[2:]
rng = np.random.default_rng(3)
ims = [cv2.imread(p) for p in photos]; ims = [cv2.resize(i, (1280, 960)) for i in ims]
wall = np.concatenate(ims, 1); H, W = wall.shape[:2]
FPS = 30; w, h = 144, 256
# (seconds, centre x, centre y, view height in wall pixels)
keys = [(0, 560, 520, 860), (1.6, 560, 520, 860), (4.2, 930, 500, 860), (5.4, 930, 500, 860), (5.95, 1900, 540, 860), (7.6, 1900, 540, 860), (8.2, 580, 530, 850), (10.4, 560, 520, 860), (12.2, 610, 600, 440), (13.6, 610, 600, 440)]
T = np.arange(0, keys[-1][0], 1 / FPS); K = np.array(keys)
def ease(col):
    r = []
    for t in T:
        i = min(np.searchsorted(K[:, 0], t, 'right') - 1, len(K) - 2); u = (t - K[i, 0]) / (K[i + 1, 0] - K[i, 0]); u = u * u * (3 - 2 * u); r.append(K[i, col] + (K[i + 1, col] - K[i, col]) * u)
    return np.array(r)
def wob(a, f): return a * sum(np.sin(2 * np.pi * f * k * T + rng.uniform(0, 7)) / k for k in (1, 1.7, 2.9))
cx, cy, vh = ease(1) + wob(7, .5), ease(2) + wob(7, .6), ease(3) * (1 + wob(.006, .4)); rot = wob(.018, .45); gain = 1 + wob(.07, .23)
def pose(i):  # wall -> small frame
    s = h / vh[i]; c, n = np.cos(rot[i]) * s, np.sin(rot[i]) * s
    return np.array([[c, -n, w / 2 - c * cx[i] + n * cy[i]], [n, c, h / 2 - n * cx[i] - c * cy[i]]])
frames, poses = [], []
for i in range(len(T)):
    acc = 0; j = min(i + 1, len(T) - 1)
    for u in (0, .15, .3, .45): acc = acc + cv2.warpAffine(wall, pose(i) * (1 - u) + pose(j) * u, (w, h), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REFLECT).astype(np.float32)
    f = np.clip(acc / 4 * gain[i] + rng.normal(0, 3.2, (h, w, 3)), 0, 255).astype(np.uint8)
    frames.append(cv2.cvtColor(f, cv2.COLOR_BGR2RGBA)); poses.append((pose(i) * 1).tolist())
np.stack(frames).tofile(out + '/walk.rgba')
json.dump({'w': w, 'h': h, 'fps': FPS, 'n': len(T), 'poses': poses}, open(out + '/walk.json', 'w')); print(len(T), 'frames')
