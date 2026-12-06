# Ligar o feedback do Halation (15 minutos, sem servidor)

O botão **Feedback** da app envia o texto, a captura e (se o utilizador deixar) o projeto para um Google Apps Script teu. O script guarda tudo numa folha e numa pasta do Drive e avisa-te por WhatsApp. Sem este passo a app continua a funcionar: o utilizador vê «Copiar» e «WhatsApp».

## 1. Folha e pasta
1. No Google Drive cria uma **Folha de cálculo** nova («Halation feedback») e copia o id do URL (o texto entre `/d/` e `/edit`).
2. Cria uma **pasta** («Halation feedback ficheiros») e copia o id do URL (depois de `/folders/`).

## 2. O script
1. Em <https://script.google.com> cria um projeto novo e cola o conteúdo de `docs/feedback-apps-script.gs`.
2. **Definições do projeto > Propriedades do script**, adiciona: `SHEET_ID`, `FOLDER_ID`, `WA_PHONE`, `WA_KEY` (o passo 3 explica as duas últimas).
3. **Implementar > Nova implementação > Aplicação Web**: executar como **tu**, acesso para **Qualquer pessoa**. Autoriza as permissões e copia o URL que termina em `/exec`.

## 3. Aviso por WhatsApp (CallMeBot)
O CallMeBot é um serviço gratuito e não oficial que te manda mensagens a ti próprio. Pode mudar ou parar; a folha é sempre o registo certo.
1. Guarda nos contactos o número que o CallMeBot indica em <https://www.callmebot.com/blog/free-api-whatsapp-messages/>.
2. Manda-lhe «I allow callmebot to send me messages». Ele responde com a tua `apikey`.
3. Põe o teu número (só dígitos, com indicativo) em `WA_PHONE` e a chave em `WA_KEY`.

## 4. Na app
Abre `src/lib/feedback-config.ts` e preenche:
```ts
export const FEEDBACK_ENDPOINT = 'https://script.google.com/macros/s/…/exec';
export const FEEDBACK_WHATSAPP = '244900000000';
```
Lança uma versão. O botão **Feedback** (rodapé, ou Ctrl+K) passa a enviar de verdade.

## Notas
- A app não consegue ler a resposta do Apps Script (CORS), por isso assume que enviou se a rede respondeu. Um envio que falha por falta de rede fica numa fila e segue sozinho quando a internet voltar.
- Há um limite de 30 mensagens por hora no script, contra spam.
- Nunca vai nada sem o utilizador carregar em Enviar, e ele vê o texto exato em «Ver o que será enviado».
- Se deres o teu número em `FEEDBACK_WHATSAPP`, ele fica visível no código da app. Usa um número que não te importes de partilhar.
