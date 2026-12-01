import { Component, type ReactNode } from 'react';

/** Rede de segurança: se a UI rebentar, mostra uma saída em vez de um ecrã branco. A cena nunca é apagada sem a pessoa pedir. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) {
    return { err };
  }
  componentDidCatch(err: Error) {
    console.error('Halation:', err);
  }
  reset = () => {
    try {
      for (const k of Object.keys(localStorage)) if (k.includes('scene') || k.includes('session')) localStorage.removeItem(k);
    } catch {
      /* ignora */
    }
    location.reload();
  };
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div role="alert" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: 'var(--bg, #0f0805)', color: 'var(--txt, #fff4ea)', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ maxWidth: 440 }}>
          <h1 style={{ fontSize: 24, margin: '0 0 8px' }}>Algo correu mal.</h1>
          <p style={{ opacity: 0.75, lineHeight: 1.5, margin: '0 0 6px' }}>A tua cena está guardada no teu computador. Tenta recarregar. Se continuar a falhar, repõe a sessão (apaga só a cena atual).</p>
          <code style={{ display: 'block', opacity: 0.6, fontSize: 12, margin: '10px 0 18px', wordBreak: 'break-word' }}>{this.state.err.message}</code>
          <button onClick={() => location.reload()} style={{ padding: '10px 18px', borderRadius: 10, border: 0, background: '#ff6a2b', color: '#1e0a02', fontWeight: 700, cursor: 'pointer', marginRight: 8 }}>
            Recarregar
          </button>
          <button onClick={this.reset} style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid #ffffff33', background: 'transparent', color: 'inherit', cursor: 'pointer' }}>
            Repor sessão
          </button>
        </div>
      </div>
    );
  }
}
