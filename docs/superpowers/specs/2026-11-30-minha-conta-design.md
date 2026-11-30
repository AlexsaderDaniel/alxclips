# Minha conta: Perfil e Configurações

Aprovado pelo dono em 30/11/2026 ("Pode fazer").

## Intenção
O menu da conta (canto superior direito) ganha personalidade: a pessoa troca a foto e o nome e acha as configurações no mesmo lugar.

## Entra
- Menu: foto, nome, "Perfil", "Configurações", "Painel admin" (só admin), "Sair".
- Página `/app/conta`, abas Perfil e Configurações (`?aba=configuracoes`).
- Perfil: enviar foto, usar a da Twitch, remover (volta às iniciais); mudar o nome (2 a 40 letras).
- Configurações: ver o e-mail; receber o link para trocar a senha; ver ou conectar a Twitch; sair de todos os aparelhos.

## Fica fora
Excluir conta e baixar os dados (sexta, 04/12). Trocar o e-mail. Foto visível para outras pessoas.

## Escolhas
- Foto no armazenamento (`avatars/<conta>/<uuid>`), coluna `users.avatar_key`; o navegador reduz para 256 px antes de enviar; o servidor confere o conteúdo (JPG, PNG, WEBP) e o limite de 1 MB, e só entrega a foto à própria pessoa. A foto da Twitch é copiada para o mesmo lugar.
  - Descartado: guardar a imagem no banco (incha as cópias de segurança) e apontar para o endereço da Twitch (dois caminhos para a mesma coisa).
- Senha: o link por e-mail que já existe, pedido de dentro da conta (sem captcha, com o mesmo teto de 3 por hora).
- Sair de todos os aparelhos: sobe `users.session_version`.

## Antes de publicar
Migração de banco (024) e uma frase nova na Política de Privacidade, que o dono lê antes.
