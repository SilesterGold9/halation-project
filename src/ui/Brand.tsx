import markRaw from '../assets/brand/marca-dourado.svg?raw';
import wordRaw from '../assets/brand/wordmark-dourado.svg?raw';

/** SVG embutido (sem máscaras nem data-URIs), pintado com currentColor: dourado no escuro, preto no claro. */
const inline = (raw: string) => raw.replace(/fill="#[0-9a-fA-F]{3,6}"/g, 'fill="currentColor"');
const MARK = inline(markRaw);
const WORD = inline(wordRaw);

export const BrandMark = ({ h = 40 }: { h?: number }) => (
  <span className="dmark" role="img" aria-label="Dourado" style={{ height: h, width: h * 0.6407 }} dangerouslySetInnerHTML={{ __html: MARK }} />
);
export const BrandWordmark = ({ h = 32 }: { h?: number }) => (
  <span className="dmark" role="img" aria-label="Dourado Industries" style={{ height: h, width: h * 3.7947 }} dangerouslySetInnerHTML={{ __html: WORD }} />
);
