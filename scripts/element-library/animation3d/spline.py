"""Multi-channel keyframe curves. Every channel has its own keys (a key only constrains the channels
it lists, so e.g. the heel lift can be keyed more densely than the arms). Interpolation is cubic
Hermite with monotone (Fritsch-Carlson) tangents, so a joint never overshoots the keyed extremes,
plus optional explicit tangents at chosen keys (used to match centre-of-mass velocity and angular
momentum at take-off and landing)."""
from __future__ import annotations

import numpy as np


def _auto(t, y):
    n = len(t)
    m = np.zeros(n)
    if n < 3:
        return m
    d = np.diff(y) / np.diff(t)
    for k in range(1, n - 1):
        if d[k - 1] * d[k] <= 0:
            m[k] = 0.0
        else:
            w1 = 2 * (t[k + 1] - t[k]) + (t[k] - t[k - 1])
            w2 = (t[k + 1] - t[k]) + 2 * (t[k] - t[k - 1])
            m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k])
    return m


class Keys:
    def __init__(self, keys, base=None):
        """keys: list of (t, {channel: value}). Channels only listed in `base` stay constant."""
        per = {}
        for t, vals in sorted(keys, key=lambda k: k[0]):
            for c, v in vals.items():
                per.setdefault(c, []).append((float(t), float(v)))
        for c, v in (base or {}).items():
            if c not in per:
                per[c] = [(0.0, float(v))]
        self.t, self.v, self.tan_in, self.tan_out = {}, {}, {}, {}
        for c, lst in per.items():
            ts = np.array([a for a, _ in lst])
            assert np.all(np.diff(ts) > 1e-6), f"channel {c}: key times must increase: {ts}"
            self.t[c] = ts
            self.v[c] = np.array([b for _, b in lst])
        self.channels = sorted(per)
        self.retangent()

    def retangent(self):
        for c in self.channels:
            self.tan_in[c] = _auto(self.t[c], self.v[c])
            self.tan_out[c] = self.tan_in[c].copy()

    def key_index(self, c, t):
        k = int(np.argmin(np.abs(self.t[c] - t)))
        assert abs(self.t[c][k] - t) < 1e-6, f"channel {c} has no key at t={t}"
        return k

    def has_key(self, c, t):
        return c in self.t and np.min(np.abs(self.t[c] - t)) < 1e-6

    def set_value(self, c, t, val):
        self.v[c][self.key_index(c, t)] = val

    def value(self, t, rate=False):
        out = {}
        for c in self.channels:
            ts, y = self.t[c], self.v[c]
            if len(ts) == 1 or t <= ts[0] or t >= ts[-1]:
                out[c] = 0.0 if rate else (y[0] if t <= ts[0] else y[-1])
                continue
            k = int(np.searchsorted(ts, t, side="right") - 1)
            t0, t1 = ts[k], ts[k + 1]
            h = t1 - t0
            s = (t - t0) / h
            s2, s3 = s * s, s * s * s
            if not rate:
                h00, h10, h01, h11 = 2 * s3 - 3 * s2 + 1, s3 - 2 * s2 + s, -2 * s3 + 3 * s2, s3 - s2
            else:
                h00, h10, h01, h11 = (6 * s2 - 6 * s) / h, (3 * s2 - 4 * s + 1) / h, (-6 * s2 + 6 * s) / h, (3 * s2 - 2 * s) / h
            out[c] = h00 * y[k] + h10 * h * self.tan_out[c][k] + h01 * y[k + 1] + h11 * h * self.tan_in[c][k + 1]
        return out

    def natural(self, c, t, side, factor=2.0):
        """Set the tangent at key t to `factor` x the mean slope of the adjacent segment: with a zero
        tangent at the other end this is a uniformly accelerating (side 'in') or decelerating
        (side 'out') movement, the profile of a push-off or of a landing absorption."""
        k = self.key_index(c, t)
        if side == "in":
            slope = (self.v[c][k] - self.v[c][k - 1]) / (self.t[c][k] - self.t[c][k - 1])
            self.tan_in[c][k] = factor * slope
        else:
            slope = (self.v[c][k + 1] - self.v[c][k]) / (self.t[c][k + 1] - self.t[c][k])
            self.tan_out[c][k] = factor * slope
