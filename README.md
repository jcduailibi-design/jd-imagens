# JD Imagens Livre

Aplicação web **100% estática** desenvolvida pela **JD Sistemas** para buscar imagens gratuitas e em alta resolução em bancos com licença de uso livre, evitando resultados cheios de marca d'água ou cobranças logo no início da pesquisa.

## Funcionalidades

* **Busca unificada em 6 bancos:** consulta simultaneamente **Wikimedia Commons**, **Openverse** e **NASA** (sem chave) e, quando configuradas, **Pexels**, **Pixabay** e **Unsplash**.
* **Licença e autor em cada imagem:** cada card mostra a licença (ex.: `CC BY 4.0`, `CC0`, `Licença Pexels`) e o autor. O preview traz o link da licença e o botão **Copiar crédito**, que gera o texto de atribuição pronto.
* **Filtro de uso comercial:** o Openverse é consultado apenas com licenças que permitem uso comercial e modificação. Na Wikimedia, são descartadas imagens sem licença identificada, com licenças NC/ND, não livres ou com restrições (marcas registradas, direitos de personalidade).
* **Tradução automática PT → EN:** dicionário local (inclusive para frases formadas só por palavras do dicionário) com fallback de tradução online.
* **Filtros práticos:** orientação (*Paisagem*, *Retrato*, *Quadrada*) e opção de ativar/desativar a tradução.
* **Download em HD:** exibe as dimensões no card e baixa o arquivo pelo navegador com a extensão correta. Para a NASA, busca o arquivo original. Se a fonte bloquear o download direto (CORS), a imagem abre em nova aba.
* **Chaves salvas localmente:** as API keys opcionais ficam apenas no `localStorage` do navegador, sem envio para servidor próprio.

## Aviso sobre licenças

"Licença de uso livre" não significa "sem regras". Licenças como `CC BY` e `CC BY-SA` **exigem atribuição** ao autor, e `CC BY-SA` exige ainda que obras derivadas usem a mesma licença. A NASA proíbe sugerir endosso e o uso de imagens com pessoas identificáveis ou logos pode ter restrições. Nenhuma fonte garante 100% que o enviador era o detentor dos direitos, então, para uso comercial importante, guarde o link da fonte e a licença no momento do download.

## Estrutura do Projeto

```text
/
├── index.html
├── style.css
├── app.js
└── README.md
```
