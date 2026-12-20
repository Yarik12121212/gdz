# ИИВАНЫЧ

[Сайт на GitHub Pages](https://yarik12121212.github.io/gdz/#chat) · [Панель Cloudflare](https://dash.cloudflare.com/)

Сайт работает без скачивания модели. На GitHub Pages и [на Cloudflare](https://gdz.yaroslava2000000000.workers.dev/#chat) чат отправляет вопросы в один Worker по пути `/api/chat`. Если сервис недоступен, чат показывает ответ из встроенного справочника.

## Подключение Cloudflare

1. В Cloudflare открой **Workers & Pages → Create application → GitHub**. Выбери создание Worker.
2. Разреши Cloudflare доступ только к **Yarik12121212/gdz** через **Only select repositories**. Выбери этот репозиторий.
3. Укажи имя **gdz**, ветку **main** и корень репозитория. Оставь **Build command** пустым. Для **Deploy command** используй `npx wrangler deploy`. Нажми **Deploy**. Если Cloudflare попросит выбрать поддомен workers.dev, выбери доступное имя.
4. На странице Worker открой адрес вида `https://gdz.ИМЯ.workers.dev` и перейди в **ИИ-бот**. Проверь вопросом «Почему зимой дни короче?» и уточнением «А на экваторе?».
5. Если меняешь адрес Worker, обнови значение `workerOrigin` в файле [index.html](index.html). Нужен адрес с https без завершающего слеша, без /api/chat и без #chat. Сохрани изменение в main.

Wrangler запускает [build.mjs](build.mjs) и копирует страницу в public. [wrangler.jsonc](wrangler.jsonc) подключает Workers AI и ограничитель запросов к [worker.mjs](worker.mjs). Ключи и пароли в репозитории не нужны.

## Лимиты и приватность

Worker использует [Llama 3.3 70B](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/). В Cloudflare отправляются вопрос до 1000 символов и до двух последних пар сообщений суммарно до 1600 символов. История чата хранится в памяти вкладки. Worker не записывает переписку в базу. Не отправляй личные данные.

На [Workers Free](https://developers.cloudflare.com/workers-ai/platform/pricing/) действует общий дневной лимит аккаунта. На платном плане превышение бесплатной квоты может стоить денег. Адрес API публичный. Ограничение в 6 запросов за минуту на IP действует приблизительно в каждой точке сети Cloudflare. Оно не гарантирует, что общей квоты хватит на день.

## Проверка

Для проверки обработчика с тестовыми ответами запусти `node --test worker.test.mjs` в Node.js 22 или новее. Для проверки сборки без публикации выполни `npx wrangler deploy --dry-run`.
