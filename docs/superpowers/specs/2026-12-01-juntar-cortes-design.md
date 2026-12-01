# Juntar vários cortes num projeto (aprovado pelo dono em 01/12/2026)

## Pedido
Montar um vídeo com vários cortes sem abrir um por um: marcar na aba Cortes e mandar todos para o editor.

## Caminhos considerados
1. **Copiar os vídeos para o projeto novo (escolhido):** excluir, descartar ou vencer o corte original não estraga a montagem. Gasta mais espaço (conta no armazenamento do plano).
2. Apontar para os arquivos dos cortes: não gasta espaço, mas o corte some da montagem quando o original sai.

## Como funciona
- Cortes > "Selecionar": marca de 2 a 10 cortes (pendentes ou aprovados, de qualquer canal). O número no cartão é a ordem no vídeo.
- Escolhe vertical ou horizontal e clica "Juntar no editor": `POST /api/moments/join` `{ids, aspect}` → `{projectId}`.
- Projeto novo, sem `moment_id`: os cortes em sequência, cada um com o seu início e fim e a sua câmera. Corte que já está no formato escolhido vai como está; no outro formato, é reenquadrado.
- Vão junto só o vídeo da live (ação e câmera). Textos, músicas e legendas de um corte não vão.
- Os pendentes marcados passam a Aprovados (como no botão Editar). Os projetos originais não mudam.
- Os arquivos copiados (com a cópia leve e a miniatura) vencem em 7 dias; a faxina tira a montagem de Projetos junto (com vídeo exportado no prazo, fica só para baixar).
- Bloqueios: plano encerrado ou sem espaço para as cópias.

## Limite conhecido
Com câmera, reordenar dentro do editor pede mover as duas camadas (o mesmo limite de cortar o meio).
