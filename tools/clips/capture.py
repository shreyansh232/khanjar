"""Reads a motion capture (BVH, 100STYLE) and finds its steady strides, each from one left footfall to the next."""
import numpy as np

from skeleton import qmul, qnorm, qrot

FPS = 60
# Frames a found stride is resampled to (plus the one that closes the loop).
FRAMES = 48


def turn_about(axis, degrees):
    half = np.radians(degrees) / 2
    q = np.zeros(degrees.shape + (4,))
    q[..., 'XYZ'.index(axis)] = np.sin(half)
    q[..., 3] = np.cos(half)
    return q


def yaw_turn(yaw):
    q = np.zeros(np.shape(yaw) + (4,))
    q[..., 1] = np.sin(np.asarray(yaw) / 2)
    q[..., 3] = np.cos(np.asarray(yaw) / 2)
    return q


def smooth(x, width):
    kernel = np.hanning(width + 2)[1:-1]
    kernel /= kernel.sum()
    padded = np.pad(x, [(width, width)] + [(0, 0)] * (x.ndim - 1), 'edge')
    return np.apply_along_axis(lambda v: np.convolve(v, kernel, 'same'), 0, padded)[width:-width]


class Capture:
    """World places P (m) and turns Q of every joint, per frame; `offsets` are the joints' places in their parents (cm)."""

    def __init__(self, path):
        with open(path) as file:
            lines = file.read().split('\n')
        first = self._read_joints(lines)
        self._read_frames(np.array([[float(x) for x in line.split()] for line in lines[first + 3:] if line.strip()]))
        self.idx = {name: i for i, name in enumerate(self.names)}

    def _read_joints(self, lines):
        self.names, self.parent, self.offsets, self.channels = [], [], [], []
        open_joints, at_end, current, i = [], False, -1, 0
        while not lines[i].startswith('MOTION'):
            words = lines[i].split()
            i += 1
            if not words:
                continue
            if words[0] in ('ROOT', 'JOINT'):
                self.names.append(words[1])
                self.parent.append(open_joints[-1] if open_joints else -1)
                self.offsets.append(None)
                self.channels.append([])
                current = len(self.names) - 1
            elif words[0] == 'End':
                at_end = True
            elif words[0] == '{':
                open_joints.append(-9 if at_end else current)
            elif words[0] == '}':
                open_joints.pop()
                at_end = False
            elif words[0] == 'OFFSET' and not at_end:
                self.offsets[current] = [float(x) for x in words[1:]]
            elif words[0] == 'CHANNELS':
                self.channels[current] = words[2:]
        self.offsets = np.array(self.offsets)
        return i

    def _read_frames(self, data):
        n, column = len(data), 0
        P, Q = np.zeros((n, len(self.names), 3)), np.zeros((n, len(self.names), 4))
        for j, parent in enumerate(self.parent):
            q = np.zeros((n, 4))
            q[:, 3] = 1
            t = np.repeat(self.offsets[j][None], n, 0)
            for channel in self.channels[j]:
                values = data[:, column]
                column += 1
                if channel.endswith('position'):
                    t[:, 'XYZ'.index(channel[0])] = values
                else:
                    q = qmul(q, turn_about(channel[0], values))
            if parent < 0:
                P[:, j], Q[:, j] = t, q
            else:
                P[:, j] = P[:, parent] + qrot(Q[:, parent], t)
                Q[:, j] = qmul(Q[:, parent], q)
        self.P, self.Q = P / 100, Q

    def strides(self, ahead, right, slowest=.35, fastest=9):
        """Every steady stride whose travel points along (ahead, right), a unit vector in the walker's own frame."""
        P, Q = self.P, self.Q
        facing = qrot(Q[:, self.idx['Hips']], np.array([0, 0, 1.]))
        yaw = smooth(np.unwrap(np.arctan2(facing[:, 0], facing[:, 2]))[:, None], 75)[:, 0]
        v = np.gradient(smooth(P[:, self.idx['Hips']], 75), 1 / FPS, axis=0)
        v_ahead = v[:, 0] * np.sin(yaw) + v[:, 2] * np.cos(yaw)
        v_right = -(v[:, 0] * np.cos(yaw) - v[:, 2] * np.sin(yaw))
        down = self._left_foot_down()
        starts = [i for i in range(1, len(down)) if down[i] and not down[i - 1] and down[i:i + 6].all()]
        found = []
        for a, b in zip(starts, starts[1:]):
            f, r = v_ahead[a:b].mean(), v_right[a:b].mean()
            speed = np.hypot(f, r)
            steady = 25 < b - a < 130 and slowest <= speed <= fastest and abs(yaw[b] - yaw[a]) <= .35
            if steady and (f * ahead + r * right) / speed >= .93:
                found.append(self._stride(a, b, yaw, speed))
        return found

    def _left_foot_down(self):
        toe = self.P[:, self.idx['LeftToe']]
        speed = np.linalg.norm(np.gradient(smooth(toe, 5), 1 / FPS, axis=0)[:, [0, 2]], axis=1)
        return (toe[:, 1] < np.percentile(toe[:, 1], 5) + .035) & (speed < .5)

    def _stride(self, a, b, yaw, speed):
        """Frames a..b resampled, turned to face +Z, the hips' travel taken out."""
        P, Q = self.P, self.Q
        t = np.linspace(a, b, FRAMES + 1)
        i = np.minimum(t.astype(int), len(P) - 2)
        k = (t - i)[:, None]
        unturn = yaw_turn(-np.interp(t, np.arange(len(yaw)), yaw))
        places = P[i] * (1 - k[..., None]) + P[i + 1] * k[..., None]
        q0, q1 = Q[i], Q[i + 1]
        q1 = np.where((q0 * q1).sum(-1, keepdims=True) < 0, -q1, q1)
        turns = qnorm(q0 + (q1 - q0) * k[..., None])
        hip = places[:, 0].copy()
        still = hip - (hip[0] + (hip[-1] - hip[0]) * np.linspace(0, 1, FRAMES + 1)[:, None])
        still[:, 1] = hip[:, 1]
        return dict(time=(b - a) / FPS, speed=speed, hip=qrot(unturn, still), Q=qmul(unturn[:, None], turns))
