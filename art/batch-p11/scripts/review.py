"""Create a local gallery of animated P11 previews and their reference sheets."""
from html import escape

from jobs import BATCH, CAST, GIFTS

OUT = BATCH / "review"


def gallery():
    parts = ['''<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI-chan Room · Gift reactions</title>
<style>
body{margin:2rem auto;padding:0 1rem;max-width:1400px;background:#1b1825;color:#fff6ec;
font:16px Nunito,system-ui,sans-serif}h1,h2{letter-spacing:-.02em}a{color:#ffcbce}
nav{display:flex;gap:.5rem;flex-wrap:wrap}nav a{font-weight:700;text-decoration:none;
padding:.5rem 1rem;border-radius:999px;border:1px solid #ffffff32;background:#ffffff12}
nav a:hover,nav a:focus-visible{border-color:#ffafb7}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:8px}
figure{margin:0;background:#0a0a0e;border-radius:20px;text-align:center;padding:8px}
img{max-width:100%;height:auto}figure a{display:flex;height:100%;flex-direction:column;
justify-content:space-between;align-items:center;text-decoration:none}
figcaption{padding:.75rem;font-weight:700}
</style>
<h1>Gift reactions</h1><p>Open an animation to compare its six frames with the standing reference.</p>''']
    parts.append('<nav>'+''.join(f'<a href="#{c}">{c}</a>' for c in CAST)+'</nav>')
    for c in CAST:
        cards = []
        for pose in [*GIFTS, "petted"]:
            stem = f"{c}_{pose}"
            if not (OUT/f"{stem}.gif").exists():
                continue
            title = escape(pose.removeprefix("gift_").replace("_"," ").title())
            cards.append(f'<figure><a href="{stem}.png"><img loading="lazy" src="{stem}.gif" '
                         f'alt="{c} {title}"><figcaption>{title}</figcaption></a></figure>')
        if cards:
            parts.append(f'<h2 id="{c}">{c}</h2><section>{"".join(cards)}</section>')
    (OUT/"index.html").write_text("\n".join(parts)+"</html>")


if __name__ == "__main__":
    gallery()
