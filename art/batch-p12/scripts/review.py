"""Build a local gallery and a synchronized five-loop preview for each character."""
from PIL import Image, ImageDraw

from build import BG, REVIEW, save_gif
from jobs import CAST, actions

NAMES = {"gpt":"GPT","ernie":"ERNIE","glm":"GLM","minimax":"MiniMax","deepseek":"DeepSeek"}
LABELS = {"dance_hop":"Hop","dance_spin":"Spin","dance":"Sway"}


def gallery():
    html = ['''<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI-chan Room · Dance review</title>
<style>
body{margin:2rem auto;padding:0 1rem;max-width:1420px;background:#1c1925;color:#fff6ec;
font:16px Nunito,system-ui,sans-serif}h1,h2{letter-spacing:-.02em}a{color:#ffd4da}
nav{display:flex;gap:.5rem;flex-wrap:wrap}nav a{font-weight:700;text-decoration:none;
padding:.5rem 1rem;border-radius:999px;border:1px solid #ffffff32;background:#ffffff12}
nav a:hover,nav a:focus-visible{border-color:#ffafb7}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:8px}
figure{margin:0;background:#0a0a0e;border-radius:20px;text-align:center;padding:8px}
img{max-width:100%;height:auto}figure a{display:flex;height:100%;flex-direction:column;
justify-content:flex-end;align-items:center;text-decoration:none}
figcaption{padding:.75rem;font-weight:700}
</style>
<h1>Dance review</h1><p>Each loop lasts one second. Select a dancer to see all eight frames, or a name below to see five loops in sync.</p>''']
    nav, sections = [], []
    for c in CAST:
        name = NAMES.get(c,c.title())
        items = []
        for char, style, pose in actions():
            if char != c:
                continue
            stem = f"{c}_{style}_{pose}"
            if not (REVIEW/f"{stem}.gif").exists():
                continue
            label = ("Tall" if style == "full" else "Chibi") + " · " + LABELS[pose]
            items.append((stem,label))
        if len(items) != 5:
            continue
        nav.append(f'<a href="#{c}">{name}</a>')
        cards = []
        clips = []
        for stem,label in items:
            cards.append(f'<figure><a href="{stem}.png"><img loading="lazy" src="{stem}.gif" '
                         f'alt="{name} {label}"><figcaption>{label}</figcaption></a></figure>')
            clips.append(Image.open(REVIEW/f"{stem}.gif"))
        sections.append(f'<h2 id="{c}"><a href="{c}.gif">{name}</a></h2><section>{"".join(cards)}</section>')
        frames = []
        height = max(g.height for g in clips) + 32
        for i in range(8):
            im = Image.new("RGB",(sum(g.width for g in clips),height),BG)
            x = 0
            for g,(_,label) in zip(clips,items):
                g.seek(i)
                im.paste(g.convert("RGB"),(x,height-g.height-32))
                ImageDraw.Draw(im).text((x+g.width//2,height-17),label,anchor="mm",
                                        font_size=16,fill="#ffd4da")
                x += g.width
            frames.append(im)
        save_gif(REVIEW/f"{c}.gif",frames)
    (REVIEW/"index.html").write_text("\n".join(html+['<nav>',*nav,'</nav>',*sections,'</html>']))


if __name__ == "__main__":
    gallery()
