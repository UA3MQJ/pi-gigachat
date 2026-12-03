# Pi GigaChat provider

Расширение подключает GigaChat к Pi, получает и обновляет временный access token и преобразует вызовы инструментов Pi в формат функций GigaChat.

## Требования

- Установленный [Pi](https://pi.dev/) с поддержкой расширений.
- Аккаунт на [developers.sber.ru](https://developers.sber.ru/).
- Тариф **Freemium** для GigaChat API.

## Подготовка доступа в Sber

1. Откройте [developers.sber.ru](https://developers.sber.ru/) и создайте свой проект.
2. Подключите тариф **Freemium** для GigaChat API.
3. В разделе проекта **«Настройка API»** создайте **ключ авторизации**.
4. Скопируйте именно ключ авторизации, созданный в этом разделе.

> В `/login` вводится **ключ авторизации**, а не «ключ API» и не временный access token. Расширение использует OAuth-авторизацию: обменивает ключ авторизации на короткоживущий access token и обновляет его по мере необходимости. Не публикуйте и не отправляйте ключ в переписку.

## Установка

Скопируйте `index.ts` в каталог расширений Pi:

```sh
mkdir -p ~/.pi/agent/extensions
cp index.ts ~/.pi/agent/extensions/gigachat.ts
```

Перезапустите Pi или выполните `/reload`.

## Вход через Pi

1. В Pi выполните команду `/login`.
2. Выберите провайдера `gigachat` и вход по API key, если Pi запросит способ авторизации.
3. Введите созданный в «Настройка API» **ключ авторизации** в защищённом поле ввода.
4. Выберите модель GigaChat из списка `/model`.

Pi хранит введённые учётные данные локально в `~/.pi/agent/auth.json`. Не добавляйте этот файл в Git и не пересылайте его.

## Модели и инструменты

В текущем списке расширения:

- `GigaChat-3-Lightning`
- `GigaChat-3-Pro`
- `GigaChat-3-Max`
- `GigaChat-3-Ultra`

По проверкам этого плагина, тулчейн Pi работает с этими тремя моделями: `GigaChat-3-Lightning`, `GigaChat-3-Pro` и `GigaChat-3-Ultra`. `GigaChat-3-Max` присутствует в списке, но работа с инструментами не подтверждена. Поддерживается текст; изображения пока не поддерживаются.

## TLS

Проверка TLS-сертификатов включена по умолчанию. Если система не доверяет сертификату GigaChat, установите корректный CA-сертификат в системное хранилище. Временный параметр `GIGACHAT_INSECURE_TLS=1` отключает проверку сертификатов и делает соединение уязвимым для перехвата. Используйте его только осознанно и в доверенной сети.

## Безопасность

Не сохраняйте ключи авторизации или access tokens в репозитории, исходниках, `.env`, логах и примерах с реальными значениями. Если секрет случайно опубликован — отзовите/пересоздайте его в личном кабинете Sber.

---

# Pi GigaChat provider (English)

This extension connects GigaChat to Pi, obtains and refreshes the short-lived access token, and translates Pi tool calls into GigaChat function calls.

## Requirements

- [Pi](https://pi.dev/) installed with extension support.
- An account at [developers.sber.ru](https://developers.sber.ru/).
- The **Freemium** plan for the GigaChat API.

## Set up access in Sber

1. Open [developers.sber.ru](https://developers.sber.ru/) and create your own project.
2. Enable the **Freemium** plan for the GigaChat API.
3. In the project, open **“API settings”** (Russian UI: **«Настройка API»**) and create an **authorization key**.
4. Copy the authorization key created in that section.

> In `/login`, enter the **authorization key**—not an “API key” and not the temporary access token. The extension uses OAuth: it exchanges the authorization key for a short-lived access token and renews it as needed. Never publish or send the key in chat.

## Install

Copy `index.ts` to Pi's extension directory:

```sh
mkdir -p ~/.pi/agent/extensions
cp index.ts ~/.pi/agent/extensions/gigachat.ts
```

Restart Pi or run `/reload`.

## Log in through Pi

1. Run `/login` in Pi.
2. Select the `gigachat` provider and API-key login if prompted.
3. Enter the **authorization key** created under “API settings” in the secure prompt.
4. Choose a GigaChat model from `/model`.

Pi stores the credentials locally in `~/.pi/agent/auth.json`. Do not commit or share this file.

## Models and tools

The extension currently lists:

- `GigaChat-3-Lightning`
- `GigaChat-3-Pro`
- `GigaChat-3-Max`
- `GigaChat-3-Ultra`

In our tests, Pi's toolchain works with these three models: `GigaChat-3-Lightning`, `GigaChat-3-Pro`, and `GigaChat-3-Ultra`. `GigaChat-3-Max` is listed, but tool support has not been verified. Text is supported; image input is not yet supported.

## TLS

TLS certificate verification is enabled by default. If your system does not trust the GigaChat certificate, install the correct CA certificate in the system trust store. The temporary `GIGACHAT_INSECURE_TLS=1` option disables certificate verification and makes the connection vulnerable to interception. Use it only knowingly and on a trusted network.

## Security

Do not put authorization keys or access tokens in the repository, source files, `.env` files, logs, or examples. If a secret is accidentally published, revoke or regenerate it in the Sber account.
