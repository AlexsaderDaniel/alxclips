# Paridade entre a prévia do editor e o render (primeira medição, 23/11/2026)

Pergunta: o que o usuário vê no editor (OpenReel, no navegador) é o que sai no MP4 (FFmpeg, no servidor)? O mesmo JSON alimenta os dois, mas são motores diferentes.

## Como foi medido

1. Projeto: o corte de exemplo (fonte sintética `testsrc2`, 1920x1080), recorte central 9:16, legenda "kkkkk olha isso" a partir de 0 s, depois de uma divisão de clipe feita no editor (2 clipes, revisão 4).
2. **Prévia:** o `<canvas>` de prévia do editor (1080x1920 internos) foi lido de dentro do iframe e reduzido para 270x480.
3. **Render:** o MP4 exportado pelo servidor (fila, créditos e tudo), quadro em t = 0 reduzido para 270x480.
4. SSIM pelo filtro `ssim` do ffmpeg: `node scripts/ssim.mjs previa.png render.png`.

Isso foi feito à mão no navegador embutido. A automação com Playwright fica para depois (baixar navegadores do Playwright é pesado); o script `scripts/ssim.mjs` já mede e aceita um limiar.

## Números

| Comparação | SSIM |
|---|---|
| Prévia em t = 0 contra render em t = 0 | **0,853** |
| Prévia em t = 0 contra render em t = 0,2 / 0,4 / 0,6 / 1,0 / 2,0 / 3,0 s | 0,827 / 0,827 / 0,852 / 0,856 / 0,873 / 0,887 |

O SSIM quase não muda com o instante do render: a fonte sintética tem uma varredura e uma barra que se movem, e isso domina a diferença; a estrutura que importa (faixas de cor recortadas, legenda) bate.

## Divergências encontradas

1. **Posição vertical da legenda.** No render a legenda fica em y = 78% da altura (o que o JSON diz). No OpenReel a legenda só tem três posições (topo, centro, base) e ficou em cerca de 86%. É uma diferença de modelo, não de bug: o JSON do ALXclips é a verdade, e o render a respeita. O adaptador converte `y` em topo, centro ou base, então **a prévia aproxima a posição**. Se o usuário precisar de posição exata, a legenda precisa ser editada como texto (que tem posição livre, normalizada 0 a 1, e foi conferida no render).
2. **Quadro do vídeo em t = 0.** A varredura da fonte sintética aparece em ângulos diferentes na prévia e no render. Pode ser a prévia mostrando um quadro um pouco antes ou depois do instante pedido (o editor estava parado, sem busca exata); **não confirmado**. Precisa de uma fonte sem movimento contínuo (ou do PNG de teste do plano) para separar "tempo" de "estilo".
3. **Recorte, formato e texto:** a faixa recortada (9:16 a partir de 16:9) coincide nos dois; texto com aspas, `%` e dois-pontos renderiza certo no servidor.

## Limiar acordado (provisório)

SSIM ≥ **0,80** em cenas sintéticas com legenda. É um piso para detectar quebras grosseiras (recorte errado, legenda sumida, quadro preto), não uma garantia de fidelidade. Deve ser remedido com vídeo real e com o editor parado num instante exato, e o piso reavaliado.

## O que ficou por fazer

- Repetir com fade, texto sobreposto e velocidade diferente de 1.
- Teste automatizado (Playwright) que carrega o projeto fixo, para em t = 1,0 s, captura o canvas e chama `ssim.mjs` com o limiar.
- Decidir, com o protótipo visual do Claude Design em mãos, se a legenda do editor deve ser editada como texto livre para eliminar a divergência 1.
