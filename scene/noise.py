"""Layered value noise, compiled with numba."""

import numpy as np
from numba import njit, prange


@njit(fastmath=True)
def h2(i, j, s):
    n = (i * 374761393 + j * 668265263 + s * 1274126177) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


@njit(parallel=True, fastmath=True)
def fbm(X, Y, sc, o, s, ridge=False):
    A = np.empty(X.shape, np.float32)
    for r in prange(X.shape[0]):
        for c in range(X.shape[1]):
            x = X[r, c] / sc
            y = Y[r, c] / sc
            v = 0.0
            a = 0.5
            n = 0.0
            for k in range(o):
                i = int(np.floor(x))
                j = int(np.floor(y))
                u = x - i
                w = y - j
                u = u * u * (3 - 2 * u)
                w = w * w * (3 - 2 * w)
                q = (h2(i, j, s + k) * (1 - u) + h2(i + 1, j, s + k) * u) * (1 - w) + (
                    h2(i, j + 1, s + k) * (1 - u) + h2(i + 1, j + 1, s + k) * u
                ) * w
                if ridge:
                    q = 1 - abs(2 * q - 1)
                v += a * q
                n += a
                a *= 0.5
                x, y = x * 1.6 - y * 1.2 + 13.7, x * 1.2 + y * 1.6 + 7.1
            A[r, c] = v / n
    return A
