"""Quaternions (x, y, z, w), and a GLB's skeleton with its clips."""
import json
import struct

import numpy as np

COMPONENTS = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}


def qmul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0)
    bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([
        aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz,
    ], -1)


def qinv(q):
    return q * np.array([-1, -1, -1, 1.])


def qrot(q, v):
    u, w = q[..., :3], q[..., 3:]
    t = 2 * np.cross(u, v)
    return v + w * t + np.cross(u, t)


def qnorm(q):
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


def between(a, b):
    """The shortest turn from direction a to direction b."""
    a = a / np.linalg.norm(a)
    b = b / np.linalg.norm(b)
    return qnorm(np.append(np.cross(a, b), 1 + a @ b))


class Rig:
    """A skeleton at rest (R, T, S per node) and its clips, read from a GLB."""

    def __init__(self, path):
        with open(path, 'rb') as file:
            data = file.read()
        size = struct.unpack('<I', data[12:16])[0]
        self.json = json.loads(data[20:20 + size])
        self.bin = data[20 + size + 8:]
        nodes = self.json['nodes']
        self.names = [n.get('name', '') for n in nodes]
        self.idx = {name: i for i, name in enumerate(self.names)}
        self.parent = [-1] * len(nodes)
        for i, node in enumerate(nodes):
            for child in node.get('children', []):
                self.parent[child] = i
        self.T = np.array([n.get('translation', [0, 0, 0]) for n in nodes], float)
        self.R = np.array([n.get('rotation', [0, 0, 0, 1]) for n in nodes], float)
        self.S = np.array([n.get('scale', [1, 1, 1]) for n in nodes], float)
        self.order = []
        for i in range(len(nodes)):
            if self.parent[i] < 0:
                self._walk(i)
        self.clips = {a['name']: a for a in self.json.get('animations', [])}

    def _walk(self, i):
        self.order.append(i)
        for child in self.json['nodes'][i].get('children', []):
            self._walk(child)

    def accessor(self, i):
        accessor = self.json['accessors'][i]
        view = self.json['bufferViews'][accessor['bufferView']]
        offset = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        width = COMPONENTS[accessor['type']]
        return np.frombuffer(self.bin, '<f4', count=accessor['count'] * width, offset=offset).reshape(-1, width).astype(float)

    def bake(self, name, fps=60):
        """A clip read at a steady rate: rotations and translations of every node, per frame."""
        clip = self.clips[name]
        tracks = []
        for channel in clip['channels']:
            sampler = clip['samplers'][channel['sampler']]
            tracks.append((channel['target'], self.accessor(sampler['input'])[:, 0], self.accessor(sampler['output'])))
        length = max(times[-1] for _, times, _ in tracks)
        at = np.linspace(0, length, int(round(length * fps)) + 1)
        R = np.repeat(self.R[None], len(at), 0)
        T = np.repeat(self.T[None], len(at), 0)
        for target, times, values in tracks:
            i = np.clip(np.searchsorted(times, at, 'right') - 1, 0, max(0, len(times) - 2))
            after = np.minimum(i + 1, len(times) - 1)
            k = np.clip((at - times[i]) / np.maximum(1e-9, times[after] - times[i]), 0, 1)[:, None]
            p, q = values[i], values[after]
            if target['path'] == 'rotation':
                q = np.where((p * q).sum(-1, keepdims=True) < 0, -q, q)
                R[:, target['node']] = qnorm(p + (q - p) * k)
            elif target['path'] == 'translation':
                T[:, target['node']] = p + (q - p) * k
        return R, T

    def world(self, R, T):
        """Forward kinematics: world places and turns of every node, per frame."""
        P, Q = np.zeros_like(T), np.zeros_like(R)
        for i in self.order:
            p = self.parent[i]
            if p < 0:
                P[:, i], Q[:, i] = T[:, i], R[:, i]
            else:
                P[:, i] = P[:, p] + qrot(Q[:, p], T[:, i] * self.S[p])
                Q[:, i] = qmul(Q[:, p], R[:, i])
        return P, Q
