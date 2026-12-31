"""Slice one native-alpha P10 row, keeping the first figure for calibration."""

import numpy as np
from PIL import Image
from scipy import ndimage


def _figure_groups(mask, count, watering=False):
    # Preserve disconnected strands and accessories. A column cut can clip
    # outstretched arms even when the figures themselves are fully separated.
    labels, n = ndimage.label(mask, structure=np.ones((3, 3)))
    bounds = ndimage.find_objects(labels)
    sizes = np.bincount(labels.ravel(), minlength=n + 1)
    largest = sizes[1:].max(initial=0)
    bodies = [i for i in range(1, n + 1) if sizes[i] >= largest * 0.15]
    if len(bodies) != count:
        raise ValueError(f"Expected {count} separate figures, found {len(bodies)}")

    def center(i):
        x = bounds[i - 1][1]
        return (x.start + x.stop) / 2

    bodies.sort(key=center)
    centers = np.array([center(i) for i in bodies])
    left = np.array([bounds[i - 1][1].start for i in bodies])
    owner = np.zeros(n + 1, dtype=np.int32)
    for i in range(1, n + 1):
        # Ignore detached marks outside the vertical range of the cast.
        y = bounds[i - 1][0]
        if any(y.start < bounds[b-1][0].stop and y.stop > bounds[b-1][0].start for b in bodies):
            # A left-facing can has its spout at the left edge. Falling
            # drops can be closer to the previous character's center.
            distance = abs(left - center(i))
            if watering and i not in bodies and distance.min() < 50:
                owner[i] = 1 + np.argmin(distance)
            else:
                owner[i] = 1 + np.argmin(abs(centers - center(i)))
    return owner[labels]


def _remove_seat(rgba):
    # Only key the lower part of the action figure, leaving pink hair and
    # the reference unchanged. Require a solid #FF00FF core before keying.
    r, g, b, alpha = rgba.transpose(2, 0, 1)
    magenta = np.minimum(r, b).astype(np.int16) - g
    core = (magenta >= 190) & (alpha >= 12)
    core[:len(core) // 2] = False
    rows = np.flatnonzero(core.sum(axis=1) >= max(2, core.shape[1] // 30))
    if not len(rows):
        raise ValueError("No magenta seat found on seated action")
    top = int(rows[0])
    # Narrow gaps between shoes can contain darker magenta than the box.
    spill = (magenta >= 95) & (alpha >= 12)
    spill[:max(0, top - 4)] = False
    near = ndimage.binary_dilation(core | spill, iterations=3)
    alpha[near & (magenta >= 65)] = 0
    return top


def slice_sheet(path, count, seated=False, watering=False):
    """Return reference, actions and per-action seat heights in source px.

    Count includes the reference. Pass seated=True only for magenta seats.
    """
    with Image.open(path) as image:
        if image.format != "PNG" or image.mode != "RGBA":
            raise ValueError(f"{path}: expected a transparent RGBA PNG")
        rgba = np.array(image)
    alpha = rgba[..., 3]
    alpha[alpha < 12] = 0
    if np.count_nonzero(alpha == 0) < alpha.size * 0.1:
        raise ValueError(f"{path}: missing transparent background")

    # Fine strands can bridge two figures. Find separate cores, then give
    # translucent pixels to their nearest core without changing their alpha.
    for threshold in (12, 32, 80, 160, 210):
        try:
            groups = _figure_groups(alpha >= threshold, count, watering)
            break
        except ValueError:
            if threshold == 210:
                raise
    if threshold > 12:
        nearest = ndimage.distance_transform_edt(groups == 0, return_distances=False,
                                                 return_indices=True)
        groups = np.where(alpha > 0, groups[tuple(nearest)], 0)
    frames, seats = [], []
    for i, box in enumerate(ndimage.find_objects(groups), 1):
        crop = rgba[box].copy()
        crop[groups[box] != i] = 0
        seat = _remove_seat(crop) if seated and i > 1 else None
        frame = Image.fromarray(crop)
        bbox = frame.getchannel("A").getbbox()
        if not bbox or (seat is not None and bbox[3] <= seat):
            raise ValueError(f"{path}: invalid figure {i} after seat removal")
        frames.append(frame.crop(bbox))
        seats.append(None if seat is None else bbox[3] - seat)
    return frames[0], frames[1:], seats[1:]
