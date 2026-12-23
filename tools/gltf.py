"""Reads and writes GLB files: the little of glTF 2.0 that the game's assets need."""

import json
import struct

import numpy as np

BYTE, UBYTE, USHORT, UINT, FLOAT = 5120, 5121, 5123, 5125, 5126
VERTICES, INDICES = 34962, 34963


def load(path):
    """The JSON of a GLB and its binary part."""
    data = open(path, "rb").read()
    size = struct.unpack("<I", data[12:16])[0]
    return json.loads(data[20 : 20 + size]), data[20 + size + 8 :]


def packed(normals):
    """Unit vectors in a signed byte each, with a fourth to keep vertices on four-byte steps."""
    return np.pad(np.round(normals * 127).astype(np.int8), ((0, 0), (0, 1)))


def indices(faces, vertices):
    """Triangles in the smallest whole numbers that reach every vertex, and what glTF calls that type."""
    wide = vertices >= 65535
    return faces.astype(np.uint32 if wide else np.uint16).ravel(), UINT if wide else USHORT


class Glb:
    """A file in the making: `put` arrays, add to `meshes` and `nodes`, then `save`."""

    def __init__(self, generator):
        self.generator = generator
        self.meshes, self.nodes = [], []
        self._views, self._accessors, self._chunks, self._size = [], [], [], 0

    def put(self, array, component, kind, target=VERTICES, normalized=False, bounds=False, stride=None):
        """Stores an array and answers the number of its accessor."""
        array = np.ascontiguousarray(array)
        raw = array.tobytes()
        raw += b"\0" * (-len(raw) % 4)
        view = dict(buffer=0, byteOffset=self._size, byteLength=len(raw))
        if target:
            view["target"] = target
        if stride:
            view["byteStride"] = stride
        self._views.append(view)
        self._chunks.append(raw)
        self._size += len(raw)
        accessor = dict(bufferView=len(self._views) - 1, componentType=component, count=len(array), type=kind)
        if normalized:
            accessor["normalized"] = True
        if bounds:
            accessor["min"], accessor["max"] = array.min(0).tolist(), array.max(0).tolist()
        self._accessors.append(accessor)
        return len(self._accessors) - 1

    def save(self, path, roots, **more):
        """Writes the file. `roots` are the numbers of the scene's top nodes; `more` holds materials and skins."""
        head = dict(
            asset=dict(version="2.0", generator=self.generator),
            extensionsUsed=["KHR_mesh_quantization"],
            extensionsRequired=["KHR_mesh_quantization"],
            scene=0,
            scenes=[dict(nodes=roots)],
            nodes=self.nodes,
            meshes=self.meshes,
            **more,
            accessors=self._accessors,
            bufferViews=self._views,
            buffers=[dict(byteLength=self._size)],
        )
        text = json.dumps(head, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        with open(path, "wb") as file:
            file.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + self._size))
            file.write(struct.pack("<I4s", len(text), b"JSON") + text)
            file.write(struct.pack("<I4s", self._size, b"BIN\0") + b"".join(self._chunks))
