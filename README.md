# Weblance CRM V2 — Google Sheets como banco oficial

Esta versão preserva o design e as funcionalidades da V2. O Google Sheets passa a ser a fonte oficial dos leads, assinaturas e operações de trading; o `localStorage` serve apenas como cache local e para guardar preferências/URL.

## O que foi alterado
- Ao abrir, o CRM busca leads e operações no Google Sheets.
- Cadastro/edição e exclusão de leads são gravados individualmente na aba `LEADS`.
- Cadastro/edição e exclusão de trades são gravados individualmente na aba `TRADES`.
- Alterar a etapa do pipeline também é persistido.
- O botão da nuvem recarrega os dados oficiais do Sheets.
- O CRM detecta quando o Apps Script ainda está na versão antiga.
- Se a planilha estiver vazia e houver dados no cache local, a primeira abertura importa esses dados para a planilha.
- O mesmo banco pode ser usado no PC e no celular.

## Instalação / atualização obrigatória do Apps Script

1. Abra a planilha Google usada pelo CRM.
2. Entre em **Extensões → Apps Script**.
3. Substitua o código antigo pelo conteúdo completo de `google-apps-script.js` deste pacote.
4. Clique em **Salvar**.
5. Vá em **Implantar → Gerenciar implantações**.
6. Edite a implantação do tipo **Aplicativo da Web**, escolha **Nova versão** e implante. Mantenha o acesso compatível com o uso do seu CRM (normalmente “Qualquer pessoa”, se for um app pessoal sem login Google).
7. Copie/guarde a URL terminada em `/exec`. O projeto já vem com a URL usada anteriormente como padrão; se a URL mudar, abra o console do navegador e execute `configureSheets("SUA_URL/exec")`.
8. Abra o CRM e clique no botão da nuvem. O status do botão mostra se está conectado.

**Importante:** não use o CRM com o Apps Script antigo. O script antigo só aceitava substituir toda a base e não atende às ações individuais desta versão. Atualize e publique o Apps Script antes de começar a editar os dados.

## Abas e campos
O Apps Script cria automaticamente as abas `LEADS` e `TRADES` com os cabeçalhos esperados. Não renomeie as colunas da primeira linha.

## Publicar o frontend
Pode hospedar os arquivos `index.html`, `style.css` e `app.js` no GitHub Pages. O Apps Script funciona como API e a planilha como banco compartilhado.

## Observações
- O Google Sheets é adequado para uso pessoal/pequena operação; não é um banco infinito nem ideal para muitas gravações simultâneas.
- A URL do Apps Script é pública para quem tiver acesso ao endpoint. Não armazene dados sensíveis de clientes.
