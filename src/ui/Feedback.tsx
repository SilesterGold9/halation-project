import { Check, Copy, MessageCircle, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { asText, buildReport, captureScreenshot, hasEndpoint, hasWhatsApp, KIND_LABEL, openWhatsApp, sceneJson, submit, type FeedbackItem, type FeedbackKind } from '../lib/feedback';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';

const KINDS: FeedbackKind[] = ['bug', 'ideia', 'elogio'];
const HINT: Record<FeedbackKind, string> = {
  bug: 'O que aconteceu? O que esperavas que acontecesse?',
  ideia: 'Que ideia tens ou o que gostavas de poder fazer?',
  elogio: 'O que gostaste?',
};
const CKEY = 'halation-feedback-contact';
const readContact = () => {
  try {
    return localStorage.getItem(CKEY) ?? '';
  } catch {
    return '';
  }
};

/** Feedback sem contas: escreves, vês exatamente o que vai, e envias. Nada sai sem carregares em Enviar. */
export function Feedback() {
  const open = useUI((s) => s.feedbackOpen);
  const close = () => useUI.getState().setFeedbackOpen(false);
  const toast = useStore((s) => s.toast);
  const [kind, setKind] = useState<FeedbackKind>('bug');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState(readContact);
  const [withShot, setWithShot] = useState(true);
  const [withScene, setWithScene] = useState(false);
  const [shot, setShot] = useState<string | null>(null);
  const [report, setReport] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | 'sent' | 'queued'>(null);

  useEffect(() => {
    if (!open) return;
    setDone(null);
    setReport(buildReport());
    setShot(null);
    let live = true;
    captureScreenshot().then((s) => live && setShot(s));
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', k);
    return () => {
      live = false;
      removeEventListener('keydown', k);
    };
  }, [open]);

  const item = (): FeedbackItem => ({
    id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`,
    at: new Date().toISOString(),
    kind,
    message: message.trim(),
    contact: contact.trim(),
    report,
    screenshot: withShot ? shot : null,
    scene: withScene ? sceneJson() : null,
  });

  const send = async () => {
    if (!message.trim() || busy) return;
    setBusy(true);
    try {
      localStorage.setItem(CKEY, contact.trim());
    } catch {
      /* ignora */
    }
    const r = await submit(item());
    setBusy(false);
    setDone(r);
    if (r === 'sent') setMessage('');
  };
  const copy = () => navigator.clipboard.writeText(asText(item())).then(() => toast('success', 'Copiado. Podes colar onde quiseres.'), () => toast('error', 'Não consegui copiar.'));

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="scrim fmt-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <motion.section role="dialog" aria-modal="true" aria-label="Feedback" className="fmt-sheet fb-sheet" initial={{ y: 24, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 12, opacity: 0 }} transition={{ type: 'spring', stiffness: 340, damping: 34 }}>
            <header className="fmt-head">
              <div>
                <h2>Feedback</h2>
                <p>Um problema, uma ideia ou um elogio. Não precisas de conta e nada é enviado sem carregares em Enviar.</p>
              </div>
              <button className="btn icon ghost" onClick={close} aria-label="Fechar" title="Fechar (Esc)">
                <X size={16} />
              </button>
            </header>

            {done ? (
              <div className="fb-done" role="status">
                <Check size={28} />
                <strong>{done === 'sent' ? 'Enviado. Obrigado!' : 'Guardado para enviar'}</strong>
                <p>{done === 'sent' ? 'Vou ler com atenção. Se deixaste contacto, posso responder-te.' : hasEndpoint() ? 'Sem ligação agora: envio sozinho assim que a internet voltar.' : 'O envio automático ainda não está ligado. Usa «Copiar» ou «WhatsApp» para me mandares isto já.'}</p>
                <div className="fb-row">
                  {done === 'queued' && (
                    <button className="btn sub" onClick={copy}>
                      <Copy size={14} /> Copiar
                    </button>
                  )}
                  {done === 'queued' && hasWhatsApp() && (
                    <button className="btn sub" onClick={() => openWhatsApp(asText(item()))}>
                      <MessageCircle size={14} /> WhatsApp
                    </button>
                  )}
                  <button className="btn solid" onClick={close}>
                    Fechar
                  </button>
                </div>
              </div>
            ) : (
              <div className="fb-body">
                <div className="fb-kinds" role="radiogroup" aria-label="Tipo">
                  {KINDS.map((k) => (
                    <button key={k} role="radio" aria-checked={kind === k} data-on={kind === k} className="chip" onClick={() => setKind(k)}>
                      {KIND_LABEL[k]}
                    </button>
                  ))}
                </div>
                <label className="fb-field">
                  <span>Mensagem</span>
                  <textarea className="txt-in" rows={5} autoFocus value={message} placeholder={HINT[kind]} maxLength={2000} onChange={(e) => setMessage(e.target.value)} />
                </label>
                <label className="fb-field">
                  <span>Contacto (opcional)</span>
                  <input className="txt-in" value={contact} placeholder="WhatsApp ou email, se quiseres resposta" maxLength={120} onChange={(e) => setContact(e.target.value)} />
                </label>
                <div className="fb-attach">
                  <label className="fb-check">
                    <input type="checkbox" checked={withShot} onChange={(e) => setWithShot(e.target.checked)} />
                    <span>Anexar captura da tua cena</span>
                  </label>
                  {withShot && (shot ? <img className="fb-shot" src={shot} alt="Captura que vai ser enviada" /> : <small className="fb-wait">A preparar a captura…</small>)}
                  <label className="fb-check">
                    <input type="checkbox" checked={withScene} onChange={(e) => setWithScene(e.target.checked)} />
                    <span>Anexar o projeto (ajuda a reproduzir o problema)</span>
                  </label>
                </div>
                <details className="fb-details">
                  <summary>Ver o que será enviado</summary>
                  <pre>{asText({ kind, message: message || '(a tua mensagem)', contact, report })}</pre>
                  <small>{withShot ? 'Mais a captura. ' : ''}{withScene ? 'Mais o ficheiro do projeto. ' : ''}Nada mais: sem nome, sem ficheiros, sem localização.</small>
                </details>
              </div>
            )}

            {!done && (
              <footer className="fmt-foot">
                <button className="btn ghost" onClick={copy} disabled={!message.trim()} title="Copia o texto completo">
                  <Copy size={14} /> Copiar
                </button>
                {hasWhatsApp() && (
                  <button className="btn ghost" onClick={() => openWhatsApp(asText(item()))} disabled={!message.trim()} title="Abre o WhatsApp com o texto pronto (sem captura)">
                    <MessageCircle size={14} /> WhatsApp
                  </button>
                )}
                <span className="sp" />
                <button className="btn ghost" onClick={close}>
                  Cancelar
                </button>
                <button className="btn solid" disabled={!message.trim() || busy} onClick={send}>
                  {busy ? 'A enviar…' : 'Enviar'}
                </button>
              </footer>
            )}
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
