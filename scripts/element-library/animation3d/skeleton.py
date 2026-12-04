"""Read the gymnast glb (JSON chunk + binary buffer, numpy only) and do forward kinematics.

The engine works in glTF world space: Y up, metres, the gymnast faces +Z, her left is +X.
Every bone transform is built from the exact rest offsets stored in the file, so a viewer that
only assigns local quaternions (and the pelvis local translation) reproduces the engine's pose.
"""
from __future__ import annotations

import json
import struct
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from mathutil import quat_to_mat, mat_to_quat

COMPONENT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NCOMP = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def _read_glb(path):
    raw = Path(path).read_bytes()
    magic, _version, _length = struct.unpack("<4sII", raw[:12])
    assert magic == b"glTF", "not a glb file"
    off, doc, blob = 12, None, b""
    while off < len(raw):
        clen, ctype = struct.unpack("<I4s", raw[off:off + 8])
        chunk = raw[off + 8:off + 8 + clen]
        if ctype == b"JSON":
            doc = json.loads(chunk)
        elif ctype == b"BIN\x00":
            blob = chunk
        off += 8 + clen
    return doc, blob


def _accessor(doc, blob, index):
    acc = doc["accessors"][index]
    view = doc["bufferViews"][acc["bufferView"]]
    dtype = COMPONENT[acc["componentType"]]
    n = NCOMP[acc["type"]]
    start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
    stride = view.get("byteStride", 0)
    item = np.dtype(dtype).itemsize * n
    if stride and stride != item:
        rows = [np.frombuffer(blob, dtype, n, start + i * stride) for i in range(acc["count"])]
        arr = np.stack(rows)
    else:
        arr = np.frombuffer(blob, dtype, acc["count"] * n, start).reshape(acc["count"], n)
    if acc.get("normalized"):
        arr = arr.astype(np.float64) / np.iinfo(dtype).max
    return arr.astype(np.float64) if dtype == np.float32 else arr


@dataclass
class Skeleton:
    names: list[str]
    parent: list[int]                 # -1 for the rig root
    rest_t: np.ndarray                # (n,3) local translation
    rest_r: np.ndarray                # (n,3,3) local rotation
    rest_world_r: np.ndarray          # (n,3,3)
    rest_world_p: np.ndarray          # (n,3)
    index: dict = field(default_factory=dict)
    # skinned mesh (for contact points and penetration checks)
    verts: np.ndarray | None = None   # (V,3) bind-pose positions
    joints: np.ndarray | None = None  # (V,4) indices into names
    weights: np.ndarray | None = None  # (V,4)
    inv_bind: np.ndarray | None = None  # (n,4,4) per bone (identity where not a joint)

    def i(self, name):
        return self.index[name]

    def children(self, name):
        k = self.index[name]
        return [self.names[c] for c, p in enumerate(self.parent) if p == k]

    # ----------------------------------------------------------------- forward kinematics
    def world_from_local(self, local_r, local_t=None):
        """local_r: (n,3,3); local_t: (n,3) or None (rest offsets). Returns world R (n,3,3), p (n,3)."""
        n = len(self.names)
        lt = self.rest_t if local_t is None else local_t
        wr = np.empty((n, 3, 3))
        wp = np.empty((n, 3))
        for k in range(n):
            p = self.parent[k]
            if p < 0:
                wr[k] = local_r[k]
                wp[k] = lt[k]
            else:
                wr[k] = wr[p] @ local_r[k]
                wp[k] = wp[p] + wr[p] @ lt[k]
        return wr, wp

    def local_from_world(self, world_r):
        n = len(self.names)
        lr = np.empty((n, 3, 3))
        for k in range(n):
            p = self.parent[k]
            lr[k] = world_r[k] if p < 0 else world_r[p].T @ world_r[k]
        return lr

    def positions_from_world_r(self, world_r, pelvis_world):
        """Joint positions when bone world rotations are given and the pelvis head is placed at pelvis_world.
        Bones above the pelvis (GymnastRig, Root) keep their rest transforms."""
        n = len(self.names)
        wp = np.empty((n, 3))
        pel = self.index["pelvis"]
        for k in range(n):
            p = self.parent[k]
            if k == pel:
                wp[k] = pelvis_world
            elif p < 0:
                wp[k] = self.rest_t[k]
            else:
                wp[k] = wp[p] + world_r[p] @ self.rest_t[k]
        return wp

    def skin(self, world_r, world_p, verts=None):
        """Linear blend skinning of the mesh (or of given bind-pose points) for a pose."""
        v = self.verts if verts is None else verts
        n = len(self.names)
        mats = np.zeros((n, 4, 4))
        mats[:, :3, :3] = world_r
        mats[:, :3, 3] = world_p
        mats[:, 3, 3] = 1.0
        skin_m = mats @ self.inv_bind                     # (n,4,4)
        vh = np.concatenate([v, np.ones((len(v), 1))], axis=1)
        out = np.zeros((len(v), 3))
        for c in range(4):
            m = skin_m[self.joints[:, c]]                 # (V,4,4)
            out += self.weights[:, c:c + 1] * np.einsum("vij,vj->vi", m, vh)[:, :3]
        return out


def load(path) -> Skeleton:
    doc, blob = _read_glb(path)
    nodes = doc["nodes"]
    parent_of = {}
    for i, nd in enumerate(nodes):
        for c in nd.get("children", []):
            parent_of[c] = i
    skin = doc["skins"][0]
    joint_nodes = skin["joints"]
    # keep the rig root, Root and every joint; order parents first
    rig_root = parent_of[joint_nodes[0]]
    while rig_root in parent_of:
        rig_root = parent_of[rig_root]
    keep = []

    def visit(k):
        if k == rig_root or k in joint_nodes or nodes[k].get("name") == "Root":
            keep.append(k)
            for c in nodes[k].get("children", []):
                visit(c)
    visit(rig_root)
    pos = {k: i for i, k in enumerate(keep)}
    names = [nodes[k]["name"] for k in keep]
    parent = [pos.get(parent_of.get(k, -1), -1) for k in keep]
    rest_t = np.array([nodes[k].get("translation", [0, 0, 0]) for k in keep], float)
    rest_r = np.array([quat_to_mat(nodes[k].get("rotation", [0, 0, 0, 1])) for k in keep])
    for k in keep:
        s = nodes[k].get("scale")
        if s is not None:
            assert np.allclose(s, 1, atol=1e-5), f"unexpected scale on {nodes[k]['name']}"
    sk = Skeleton(names, parent, rest_t, rest_r, None, None)
    sk.index = {nm: i for i, nm in enumerate(names)}
    sk.rest_world_r, sk.rest_world_p = sk.world_from_local(rest_r)

    # mesh: concatenate primitives
    ibm = _accessor(doc, blob, skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)  # column-major
    inv_bind = np.tile(np.eye(4), (len(names), 1, 1))
    for j, node in enumerate(joint_nodes):
        inv_bind[pos[node]] = ibm[j]
    remap = np.array([pos[nd] for nd in joint_nodes])
    vs, js, ws = [], [], []
    for prim in doc["meshes"][0]["primitives"]:
        a = prim["attributes"]
        vs.append(_accessor(doc, blob, a["POSITION"]))
        js.append(remap[_accessor(doc, blob, a["JOINTS_0"]).astype(int)])
        w = _accessor(doc, blob, a["WEIGHTS_0"])
        ws.append(w / w.sum(axis=1, keepdims=True))
    sk.verts, sk.joints, sk.weights = np.concatenate(vs), np.concatenate(js), np.concatenate(ws)
    sk.inv_bind = inv_bind
    return sk


if __name__ == "__main__":
    import sys
    sk = load(sys.argv[1] if len(sys.argv) > 1 else "gimnasta-f.glb")
    for nm, p in zip(sk.names, sk.rest_world_p):
        if not any(f in nm for f in ("index", "middle", "ring", "pinky", "thumb")):
            print(f"{nm:12s} {p.round(3)}")
    rest = sk.skin(sk.rest_world_r, sk.rest_world_p)
    print("mesh bbox", rest.min(0).round(3), rest.max(0).round(3), "bind check", np.abs(rest - sk.verts).max())
    _ = mat_to_quat
