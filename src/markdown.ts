// A small, safe Markdown renderer for chat answers (escapes everything first).
function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function inline(s: string) {
  const codes: string[] = [];
  s = s.replace(/`([^`]+)`/g, (_m, c) => {
    codes.push(`<code>${c}</code>`);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = s
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
    .replace(/~~([^~]+)~~/g, "<del>$1</del>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  return s.replace(/\u0000(\d+)\u0000/g, (_m, i) => codes[Number(i)]);
}

export function renderMarkdown(src: string): string {
  const text = esc(src.replace(/\r\n/g, "\n"));
  const out: string[] = [];
  const lines = text.split("\n");
  let i = 0;
  let list: "ul" | "ol" | null = null;
  const closeList = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join("<br>"))}</p>`);
    para = [];
  };
  while (i < lines.length) {
    const ln = lines[i];
    const fence = ln.match(/^```\s*([\w+-]*)/);
    if (fence) {
      flush();
      closeList();
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) buf.push(lines[i++]);
      i++;
      out.push(`<pre><code>${buf.join("\n")}</code></pre>`);
      continue;
    }
    const h = ln.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      flush();
      closeList();
      const lvl = Math.min(4, h[1].length + 2);
      out.push(`<h${lvl}>${inline(h[2])}</h${lvl}>`);
      i++;
      continue;
    }
    const ul = ln.match(/^\s*[-*+]\s+(.*)$/);
    const ol = ln.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ul || ol) {
      flush();
      const kind = ul ? "ul" : "ol";
      if (list !== kind) {
        closeList();
        out.push(`<${kind}>`);
        list = kind;
      }
      out.push(`<li>${inline((ul ?? ol)![1])}</li>`);
      i++;
      continue;
    }
    if (/^\s*&gt;\s?/.test(ln)) {
      flush();
      closeList();
      out.push(`<blockquote>${inline(ln.replace(/^\s*&gt;\s?/, ""))}</blockquote>`);
      i++;
      continue;
    }
    if (/^\s*(---|\*\*\*)\s*$/.test(ln)) {
      flush();
      closeList();
      out.push("<hr>");
      i++;
      continue;
    }
    if (!ln.trim()) {
      flush();
      closeList();
      i++;
      continue;
    }
    closeList();
    para.push(ln);
    i++;
  }
  flush();
  closeList();
  return out.join("");
}
