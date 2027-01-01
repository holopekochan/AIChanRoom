"""Generate an offline review page from the manifest and comparison PNGs."""
import json

from pack import BATCH

HTML = """<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tall actions · P10</title>
<style>
body{background:#181723;color:#f6f1ff;font:16px Nunito,system-ui;margin:2rem auto;width:min(95%,1380px)}
nav{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
button{font:700 15px Nunito,system-ui;color:inherit;background:#ffffff12;border:1px solid #ffffff25;
padding:9px 16px;cursor:pointer;border-radius:999px}
button:focus-visible{outline:3px solid #ffb9cf}
button[aria-pressed=true]{color:#382635;background:#ffc6dc}
section{background:#0a0a0e;border-radius:20px;text-align:center;padding:10px;overflow:auto}
#loop{height:440px;display:flex;align-items:end;justify-content:center}
#sheet{max-width:100%;cursor:zoom-in}#sheet.big{max-width:none;cursor:zoom-out}
</style>
<h1>Tall actions</h1>
<nav id="cast"></nav><nav id="actions"></nav>
<section><div id="loop"><img id="live" alt="Current frame"></div></section>
<p id="info"></p><button id="toggle">Pause</button> <button id="step">Next frame</button>
<p>Compare with stand_front. Red marks standing height and blue marks the floor. Click to zoom.</p>
<section><img id="sheet" alt="Comparison"></section>
<script>
const data=DATA, el=id=>document.getElementById(id);
let timer,frames,index,playing=true;
function choices(id,items,select){
  const nav=el(id);nav.replaceChildren();
  for(const item of items){
    const b=document.createElement('button'); b.textContent=item;
    b.onclick=()=>{for(const child of nav.children)child.setAttribute('aria-pressed',child===b);select(item)};
    nav.append(b);
  }
  nav.firstChild.click();
}
function next(){index=(index+1)%frames.length;el('live').src=frames[index].src}
function play(on){playing=on;el('toggle').textContent=on?'Pause':'Play'}
el('toggle').onclick=()=>play(!playing);
el('step').onclick=()=>{play(false);next()};
el('sheet').onclick=()=>el('sheet').classList.toggle('big');
choices('cast',Object.keys(data).sort(),c=>{
  const {sprites,loops}=data[c].full, poses={...loops,...sprites};
  choices('actions',Object.keys(poses).sort(),a=>{
    clearInterval(timer);
    const p=poses[a];
    frames=(p.frames||[p.file]).map(f=>{const img=new Image();img.src='../'+f;return img});
    index=-1;next();
    el('sheet').src=c+'_'+a+'.png';
    el('info').textContent=c+' · '+a+' · '+frames.length+' frames · '+(p.fps||1)+' fps';
    timer=setInterval(()=>{if(playing)next()},1000/(p.fps||1));
  });
});
</script>"""

if __name__ == "__main__":
    data = json.loads((BATCH / "manifest_p10.json").read_text())
    (BATCH / "review/index.html").write_text(HTML.replace("DATA", json.dumps(data["characters"])))
