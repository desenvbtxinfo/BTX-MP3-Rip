# BTX MP3 Rip

App Android que salva o áudio de um vídeo em MP3, a partir do link.

## Recursos

- Botão para colar o link
- Barra de progresso do download
- Arquivos salvos em `Música/BTX`
- Botão para atualizar o motor de download

**Requisitos:** Android 10 ou mais novo (ARM de 32 ou 64 bits).

## Baixar o APK

1. Entre na sua conta do GitHub e abra a aba [Actions](https://github.com/desenvbtxinfo/BTX-MP3-Rip/actions).
2. Abra a execução concluída mais recente da branch `main`.
3. Em **Artifacts**, baixe `BTX-MP3-Rip-apk`, extraia o ZIP e abra o APK no celular.

Os artefatos do GitHub Actions expiram. Se não houver nenhum disponível, é preciso gerar o APK novamente.

É um APK de teste (debug), compilado pelo GitHub Actions. A assinatura pode mudar entre compilações; se o Android recusar a atualização, será preciso desinstalar a versão anterior, o que apaga os dados do app.

## Tecnologias

Kotlin e [youtubedl-android](https://github.com/yausername/youtubedl-android) (pacotes `io.github.junkfood02`), com yt-dlp e FFmpeg.

## Uso responsável

Baixe apenas conteúdo seu, de licença livre ou autorizado.
