"""Writes the skeleton with the clips it keeps and the new ones to a GLB."""
import copy
import json
import struct

import numpy as np

FLOAT = 5126
# The bones a new clip moves are those of this one.
MODEL = 'Sword_Regular_A'


class Buffer:
    def __init__(self):
        self.bytes, self.views, self.accessors = bytearray(), [], []

    def add(self, values, kind, bounds=False):
        values = np.asarray(values, '<f4')
        self.views.append(dict(buffer=0, byteOffset=len(self.bytes), byteLength=values.nbytes))
        self.bytes.extend(values.tobytes())
        accessor = dict(bufferView=len(self.views) - 1, componentType=FLOAT, count=len(values), type=kind)
        if bounds:
            accessor.update(min=[float(values.min())], max=[float(values.max())])
        self.accessors.append(accessor)
        return len(self.accessors) - 1


def keep_clips(rig, clips, buffer):
    """Copies the data of the base file's `clips` over, each accessor once."""
    copied = {}
    for clip in clips:
        for sampler in clip['samplers']:
            for end in ('input', 'output'):
                old = sampler[end]
                if old not in copied:
                    kind, values = rig.json['accessors'][old]['type'], rig.accessor(old)
                    copied[old] = buffer.add(values[:, 0] if kind == 'SCALAR' else values, kind, end == 'input')
                sampler[end] = copied[old]


def new_clip(rig, name, R, T, step, animated, buffer):
    every = 2 if step < .018 else 1  # 30 frames a second are enough
    R, T = R[::every], T[::every]
    times = buffer.add(np.arange(len(R)) * step * every, 'SCALAR', True)
    channels, samplers = [], []

    def track(node, path, values, kind):
        samplers.append(dict(input=times, output=buffer.add(values, kind), interpolation='LINEAR'))
        channels.append(dict(sampler=len(samplers) - 1, target=dict(node=node, path=path)))

    for node in animated:
        track(node, 'rotation', R[:, node], 'VEC4')
    pelvis = rig.idx['pelvis']
    track(pelvis, 'translation', T[:, pelvis], 'VEC3')
    return dict(name=name, channels=channels, samplers=samplers)


def write_glb(path, rig, dropped, made, only=None):
    """Returns the file's size and how many clips it holds. `only[name]`: the bones a clip moves, where not all of them."""
    out = copy.deepcopy(rig.json)
    clips = [clip for clip in out['animations'] if clip['name'] not in dropped]
    buffer = Buffer()
    keep_clips(rig, clips, buffer)
    moved = {channel['target']['node'] for channel in rig.clips[MODEL]['channels']}
    animated = [i for bone, i in rig.idx.items() if bone != 'root' and 'leaf' not in bone and i in moved]
    part = {name: [rig.idx[bone] for bone in bones] for name, bones in (only or {}).items()}
    clips += [new_clip(rig, name, *clip, part.get(name, animated), buffer) for name, clip in made.items()]
    out.update(animations=clips, bufferViews=buffer.views, accessors=buffer.accessors, buffers=[dict(byteLength=len(buffer.bytes))])
    out['asset']['generator'] = 'Khanjar clip builder'
    text = json.dumps(out, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    data = bytes(buffer.bytes) + b'\0' * (-len(buffer.bytes) % 4)
    size = 28 + len(text) + len(data)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, size) + struct.pack('<I4s', len(text), b'JSON') + text
                     + struct.pack('<I4s', len(data), b'BIN\0') + data)
    return size, len(clips)
