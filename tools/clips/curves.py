"""Smooth tracks through keys, for the moves that are planned rather than captured."""
import numpy as np


def through(keys, at):
    """
    The value at each of `at` of a curve through `keys`, [(moment, value or vector), ...]. It is smooth, and it never
    swings past a key: between two equal ones it stays put.
    """
    moments = np.array([moment for moment, _ in keys], float)
    values = np.array([value for _, value in keys], float).reshape(len(keys), -1)
    slopes = np.diff(values, axis=0) / np.diff(moments)[:, None]
    # At each key the mean of the slopes beside it, nothing where they disagree, and no steeper than thrice either.
    tangents = np.zeros_like(values)
    before, after = slopes[:-1], slopes[1:]
    limit = 3 * np.minimum(np.abs(before), np.abs(after))
    tangents[1:-1] = np.where(before * after > 0, np.clip((before + after) / 2, -limit, limit), 0)
    i = np.clip(np.searchsorted(moments, at, side='right') - 1, 0, len(keys) - 2)
    width = (moments[i + 1] - moments[i])[:, None]
    u = np.clip((at - moments[i])[:, None] / width, 0, 1)
    out = ((2 * u ** 3 - 3 * u ** 2 + 1) * values[i] + (u ** 3 - 2 * u ** 2 + u) * width * tangents[i]
           + (-2 * u ** 3 + 3 * u ** 2) * values[i + 1] + (u ** 3 - u ** 2) * width * tangents[i + 1])
    return out if out.shape[1] > 1 else out[:, 0]
