"""Pack P11 in separate lossless pages, keeping only DeepSeek's pat eager."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image

from jobs import BATCH, CHARS, actions


def pack_page(char, pose, entry, atlas, stage):
    w, h = entry["width"], entry["height"]
    page_name = f"full_redraw_{pose}.webp"
    eager = pose == "petted"
    if len(entry["frames"]) != 6 or (page_name in atlas["pages"]) != eager:
        raise ValueError(f"Unexpected frame count or page placement for {char}/{pose}")
    if not eager and pose in atlas["poses"]:
        raise ValueError(f"{pose} is already eager")
    page_id = atlas["pages"].index(page_name) if eager else 0
    cols = min(6, 2044 // (w+4))
    if not cols:
        raise ValueError(f"Frame too wide for {char}/{pose}")
    canvas = Image.new("RGBA", (4 + cols*(w+4), 4 + ((6+cols-1)//cols)*(h+4)))
    if canvas.height > 2048:
        raise ValueError(f"Page too tall for {char}/{pose}")
    frames = []
    for i,path in enumerate(entry["frames"]):
        x, y = 4 + (i%cols)*(w+4), 4 + (i//cols)*(h+4)
        with Image.open(BATCH/path) as src:
            if src.size != (w,h) or src.mode != "RGBA":
                raise ValueError(path)
            canvas.paste(src, (x,y))
        frames.append([page_id,x,y,w,h,entry["feet_x"],entry["floor_y"],None,None,None])
    canvas.save(stage / page_name, lossless=True)
    if eager:
        keys = [f"l:petted:{i}" for i in range(6)]
        if char != "deepseek" or atlas["poses"][pose]["frames"] != keys:
            raise ValueError("Unrecognized pat pose")
        atlas["frames"].update(zip(keys, frames))
    else:
        atlas.setdefault("lazyPoses", {})[pose] = dict(page=page_name, fps=8, frames=frames)


def main(pilot):
    data = json.loads((BATCH/"manifest_p11.json").read_text())["characters"]
    with TemporaryDirectory(dir=CHARS) as tmp:
        root = Path(tmp)
        atlases = {}
        for i,(char,pose) in enumerate(actions()):
            if pilot and i >= 6:
                break
            if char not in atlases:
                atlases[char] = json.loads((CHARS/char/"full.json").read_text())
                (root/char).mkdir()
            entry = data[char]["full"]["loops"][pose]
            pack_page(char,pose,entry,atlases[char],root/char)
        for char, atlas in atlases.items():
            index = root/char/"full.json"
            index.write_text(json.dumps(atlas,separators=(",",":")))
            for page in index.parent.glob("*.webp"):
                page.replace(CHARS/char/page.name)
            index.replace(CHARS/char/index.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pilot", action="store_true")
    main(parser.parse_args().pilot)
