# Halation — pesquisa e direção (onboarding, UX experimental, CashApp)

## 1. Onboarding
Fonte: [Appcues, 10 padrões de onboarding](https://www.appcues.com/blog/user-onboarding-guide).

Padrões: boas-vindas, tours, barras de progresso, checklists, hotspots, tooltips, conta diferida, onboarding por persona, divulgação progressiva, estados vazios. A recomendação é combinar 2 a 4 e levar o utilizador depressa ao primeiro valor, mostrando só uma ou duas ações no início.

**O que o Halation já tem:** arranque com "Surpreende-me", boas-vindas com 1 ação principal, guia opcional, estado vazio útil, modal de novidades.
**O que falta (próximo passo):**
- Checklist leve de "primeiros passos" que se risca sozinho (aplicar um look, adicionar um efeito, exportar). Some quando completo.
- Dicas contextuais na 1.ª vez que se abre uma ferramenta (ex.: Dither, Imagem), em vez de um tour longo.
- Persona opcional na 1.ª abertura (wallpapers / capas / texturas para Photoshop) que escolhe o tamanho e o look inicial.

## 2. UX experimental
Não consegui abrir a fonte de tendências de 2026 (limite de uso), por isso **não há aqui nada confirmado sobre padrões como som ou háptica**. Ideias a validar com protótipo, não afirmações de pesquisa:
- Movimento com física (mola) em botões e sliders: já presente no protótipo CashApp.
- Atualização silenciosa com modal em "stories": já implementado.
- Sons curtos opcionais ao exportar (desligados por defeito).

## 3. Direção CashApp
Fontes: [Creative Bloq](https://www.creativebloq.com/design/branding/cash-apps-new-brand-guidelines-make-style-guides-fun), [Design Compass](https://designcompass.org/en/2025/12/03/cash-apps-new-design-language-and-ai-moneybot/), [Buck](https://www.buck.co/work/cash-app-visual-identity).

Princípios encontrados (sem valores exatos publicados de cor/peso/tempos):
- Um verde único, fluorescente, como assinatura.
- Tipografia própria e expressiva; guias que incentivam experimentar.
- Movimento "confiança ousada + leveza": ícones que flutuam e rodam, navegação com física.
- Ícones 3D tratados como colecionáveis; metáfora e charme em vez de literalidade.
- Poucos princípios aplicados com rigor; regras que libertam.

### Como foi traduzido no protótipo (`src/skin-cash.css`)
| Princípio | Tradução |
|---|---|
| Verde único | `--acc: #00e25b` (escuro) / `#00d64f` (claro), texto escuro sobre o verde |
| Tipografia bold | Bricolage Grotesque variável, títulos 800, ajuste negativo de espaçamento |
| Cantos grandes | painéis flutuantes de 28px, botões e paletas em pílula |
| Física | molas nos botões, nos sliders e nos cartões de tipo de camada |
| Estado ativo | camada selecionada ocupa a linha toda em verde |
| Modal de novidades | título de 46px, tag e CTA em verde, barras de progresso verdes |

## 4. Decisão
O protótipo é a **mesma app** com um alternador Atual / CashApp, para comparar lado a lado. A skin não altera lógica nem layout; se for adotada, entra como tema oficial. A marca (ícone Möbius e wordmark em Instrument Serif itálico) mantém-se nos dois.
