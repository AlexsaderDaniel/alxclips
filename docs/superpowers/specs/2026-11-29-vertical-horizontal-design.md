# Cortes em vertical e horizontal, com facecam: desenho

Data: 29/11/2026. Estado: aprovado pelo dono em 29/11 ("pode fazer, ajustamos depois").

## O que se quer e por quê

- Todo corte sai disponível em **vertical e horizontal**; a pessoa escolhe depois, na aba Cortes.
- A aba **Monitores** fica mais limpa. O botão **Avançado** continua.
- Os cortes passam a ter **até 2 minutos**.
- No vertical, se a live tem câmera, a pessoa marca onde ela está: a câmera vai em cima e a parte de baixo é ajustável para enquadrar o que está acontecendo. Isso adianta a edição.

**Não entra:** detectar a câmera sozinho, duas ou mais câmeras, mudar o preço em créditos, regravar o vídeo de lançamento (ele mostra a tela de Monitores antiga; fica para depois).

**Seria um fracasso se:** o arquivo exportado saísse diferente da prévia, o som saísse dobrado, ou o gasto de espaço e processamento dobrasse por causa dos dois formatos.

## Jeitos considerados

| Jeito | A favor | Contra |
|---|---|---|
| **Duas camadas do mesmo vídeo (escolhido pelo dono)** | sem espera, sem arquivo extra, reajustável em Cortes e no editor | no editor, tirar um trecho do meio precisa ser feito nas duas |
| Gerar um vídeo vertical pronto | uma camada no editor | espera, mais espaço, mudar o enquadramento gera de novo |
| Uma camada com a montagem dentro | melhor no editor | exige alterar o editor em vários pontos; prévia pode divergir do exportado |

O arquivo guardado continua sendo a tela inteira da live. Vertical e horizontal são só enquadramentos no projeto.

## Monitores

- Saem os botões Curto / Padrão / Longo e 9:16 / 16:9.
- Ficam: link, forma de detectar e **Avançado** (margem antes, margem depois, intervalo mínimo). Uma linha avisa: "Cortes de até 2 minutos, em vertical e horizontal".
- Valores: duração de 15 s a 120 s; margem 12 s antes e 8 s depois; intervalo 60 s. O corte tem o tamanho do momento: a maioria continua curta.
- "Cortar agora" continua guardando os últimos 45 s.
- A página inicial deixa de falar em escolher tamanho e formato no Monitores.

## Aba Cortes

```
[ Vertical | Horizontal ]   [ Enquadrar ]
┌─────────┐
│ câmera  │
├─────────┤
│  ação   │
└─────────┘
```

- A escolha **Vertical | Horizontal** é por corte, fica salva e vale para **Editar** e **Baixar**. Começa em Vertical.
- Horizontal é a tela inteira da live.
- Vertical sem enquadramento salvo é o recorte central de hoje.
- Quem quiser os dois arquivos baixa um, troca o formato e baixa o outro (cada exportação cobra créditos).
- **Ajustar início e fim:** passa a permitir aparar quanto quiser para dentro (sobrando ao menos 1 s). Para fora continua 5 s, que é o que o arquivo guarda.

### Enquadrar (só no vertical)

```
Essa live tem câmera?  (Sim) (Não)

quadro da live                      prévia
┌───────────────────────────┐      ┌───────┐
│ ┌─câmera─┐   ┌─ação───┐   │      │ câmera│
│ └────────┘   │        │   │      ├───────┤
│              └────────┘   │      │ ação  │
└───────────────────────────┘      └───────┘
[x] Usar também nos próximos cortes deste canal        [Salvar]
```

- Com câmera: a caixa da câmera tem formato livre (desenha-se em volta dela). A altura da parte de cima acompanha esse formato, entre 25% e 50% da tela. A caixa da ação ocupa o resto e mantém a proporção: dá para arrastar e aumentar ou diminuir.
- Sem câmera: só a caixa da ação, em 9:16.
- As caixas também se movem pelo teclado (setas e + / −).
- Com a opção marcada (padrão), o enquadramento fica salvo para o canal, vale para os cortes novos e para os pendentes do canal que ainda não foram salvos no editor. Desmarcada, muda só este corte.

## Editor e exportação

- Vertical com câmera abre com duas camadas: **Vídeo** (ação, embaixo, com o som) e **Câmera** (em cima, sem som). Dá para mover e redimensionar cada uma, e o exportado segue.
- Trocar o formato no editor para outro que não seja 9:16 tira a camada da câmera e o vídeo volta inteiro. Para recuperar, escolher Vertical em Cortes.
- Trocar o formato em Cortes refaz o enquadramento do vídeo da live (mantém cortes no tempo, textos e músicas) e **realinha a câmera com o vídeo principal**; ajustes de posição feitos à mão no editor são substituídos.
- **Limite conhecido:** no editor, cortar um trecho do meio precisa ser feito nas duas camadas.

## Dados e peças

- Projeto: `transform.frame {x, y, w, h}` (opcional), o lugar da camada na tela final, em frações. O JSON do projeto segue como única fonte de verdade.
- `applyFraming(projeto, formato, enquadramento)`: função pura em `packages/project`, usada pelo site e pelo worker. Calcula recortes e lugares e refaz a camada da câmera a partir do vídeo principal.
- Banco (migração 020): tabela do enquadramento por usuário e canal; perfis de corte existentes passam a 120 s de máximo (inclusive monitores retomados).
- Rota nova para salvar formato e enquadramento do corte; só o dono do corte, com validação dos retângulos.
- A lista de cortes passa a ler o formato do projeto, não do perfil do monitor.
- Render (`packages/render`) e adaptador do editor (`packages/openreel-adapter`, ida e volta) passam a entender `frame`.

## O que muda no custo

Os dois formatos não gastam nada a mais. Cortes longos gastam: 2 minutos inteiros custam 12 créditos para exportar (o teste tem 50) e o arquivo fica umas 2 a 3 vezes maior que o de um corte comum (estimativa, não medida).

## Como conferir

- Testes antes do código: `applyFraming`, plano do ffmpeg, adaptador ida e volta, ajuste de início e fim, rota nova, perfil do monitor, página inicial.
- Exportação real com duas partes: posições certas e som uma vez só.
- No editor, comparar a prévia com o arquivo exportado.

## Etapa 2: vida nos Monitores

Feita depois do vertical e horizontal, a partir do rascunho animado mostrado ao dono. Só dados reais.

- Cartão do monitor ativo no modo buffer: gráfico "ao vivo" do chat (mensagens por segundo) ou do volume, conforme a detecção, com atraso de alguns segundos, lido do que o worker já grava. A linha "vira corte" só aparece se puder seguir a conta real do detector; senão o gráfico vai sem ela.
- Corte novo na sessão: o cartão brilha, o contador pula, a miniatura entra e o Alxinho comemora.
- Esperando a live: Alxinho dormindo no cartão.
- Entrada suave dos cartões e ponto "ao vivo" pulsando. Tudo respeita "reduzir movimento".

## Antes de publicar na VPS

Há migração de banco, então só publico com o seu aval. Além disso, o repositório já tem o login por e-mail **não publicado** (migração 019, faltam as chaves): publicar esta mudança do jeito que o repositório está levaria o login junto. Antes de publicar, decidir: publicar os dois, ou separar esta mudança a partir da versão que está no ar. Isso não muda o que será construído.

## Fica a cargo de quem implementa

Tamanho mínimo das caixas, forma de desenhar a prévia (um só vídeo, para não dessincronizar), numeração de versão do formato do projeto e nomes de rota e tabela.
