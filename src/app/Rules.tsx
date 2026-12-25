import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';

function fmt(s: string) {
  const parts = s.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => (p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p));
}

/** tiny markdown subset: "## heading", "- bullet" or "* bullet", **bold**, blank-line paragraphs */
export function RulesText({ text }: { text: string }) {
  const out: any[] = [];
  let list: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) { out.push(<p key={out.length}>{fmt(para.join(' '))}</p>); para = []; }
    if (list.length) { out.push(<ul key={out.length}>{list.map((l, i) => <li key={i}>{fmt(l)}</li>)}</ul>); list = []; }
  };
  for (const raw of text.trim().split('\n')) {
    const l = raw.trim();
    if (!l) { flush(); continue; }
    if (l.startsWith('## ')) { flush(); out.push(<h3 key={out.length}>{l.slice(3)}</h3>); continue; }
    if (l.startsWith('- ') || l.startsWith('* ')) { if (para.length) { out.push(<p key={out.length}>{fmt(para.join(' '))}</p>); para = []; } list.push(l.slice(2)); continue; }
    if (list.length) flush();
    para.push(l);
  }
  flush();
  return <div class="rules">{out}</div>;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose(): void; children: ComponentChildren; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  return (
    <div class="modal-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="modal" style={wide ? { maxWidth: '860px' } : undefined} role="dialog" aria-label={title}>
        <div class="mh">
          <h2>{title}</h2>
          <button class="btn icon" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div class="mb">{children}</div>
      </div>
    </div>
  );
}

let toastTimer: any;
export function toast(msg: string, ms = 2400) {
  let el = document.getElementById('op-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'op-toast';
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el!.style.display = 'none'), ms);
}
