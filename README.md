# JD Imagens Livre

Aplicação web **100% estática** desenvolvida pela **JD Sistemas** para buscar imagens gratuitas e em alta resolução em bancos livres de direitos, evitando resultados cheios de marca d'água ou cobranças logo no início da pesquisa.

## Funcionalidades

* **Busca unificada em bancos gratuitos:** Consulta simultaneamente a **Wikimedia Commons** (sem necessidade de chave) e, quando configuradas, **Pexels**, **Pixabay** e **Unsplash**.
* **Tradução automática PT → EN:** Conta com dicionário local rápido e fallback de tradução para melhorar a precisão das buscas em acervos internacionais.
* **Filtros práticos:** Filtro por orientação (*Paisagem*, *Retrato* e *Quadrada*) e opção de ativar ou desativar a tradução automática.
* **Resolução visível e download direto:** Exibe as dimensões da imagem (`largura × altura`) no card e permite baixar o arquivo diretamente pelo navegador.
* **Chaves salvas localmente:** As API keys opcionais ficam armazenadas apenas no `localStorage` do navegador do usuário, sem envio para servidor próprio.

## Estrutura do Projeto

```text
/
├── index.html
├── style.css
├── app.js
└── README.md
