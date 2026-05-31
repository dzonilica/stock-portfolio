# Stock Portfolio

Веб апликација за симулацију берзе. Корисник се региструје, добије 10.000 виртуелних долара, и може да купује и продаје праве акције (Apple, Tesla, Microsoft и друге) по тренутним тржишним ценама из Finnhub API-ја.

## Технологије

- **Бекенд:** Node.js + Express, SQLite (better-sqlite3), JWT, bcrypt
- **Фронтенд:** чист HTML, CSS и JavaScript (без фрејмворка)
- **Цене акција:** Finnhub API (бесплатан кључ, 60 позива/мин)

## Структура

```
stock-portfolio/
├── backend/
│   ├── server.js                главни сервер фајл
│   ├── config/db.js             SQLite база и адаптер
│   ├── routes/
│   │   ├── auth.js              регистрација и пријава
│   │   ├── portfolio.js         преглед, куповина, продаја
│   │   └── stocks.js            цене акција, watchlist
│   ├── services/stockService.js Finnhub комуникација + кеш
│   ├── middleware/authMiddleware.js JWT провера
│   └── .env                     тајни кључеви
└── frontend/
    ├── index.html               пријава/регистрација
    ├── dashboard.html           главна страна
    ├── style.css                стилови
    └── app.js                   клијентска логика
```

## Покретање

```powershell
cd backend
npm install
npm run dev
```

Сервер слуша на порту 5000. Фронтенд се отвара двокликом на `frontend/index.html`.

`.env` фајл мора да садржи:
```
JWT_SECRET=...
PORT=5000
FINNHUB_API_KEY=...
```

## Главне руте

| Метода | Путања | Опис |
|--------|--------|------|
| POST | `/api/auth/register` | Регистрација (email + password) |
| POST | `/api/auth/login` | Пријава, враћа JWT токен |
| GET  | `/api/portfolio` | Стање портфолија (cash + позиције) |
| POST | `/api/portfolio/buy` | Куповина акције |
| POST | `/api/portfolio/sell` | Продаја акције |
| GET  | `/api/stocks/quote/:symbol` | Тренутна цена једне акције |
| GET  | `/api/stocks/watchlist` | Цене 25 праћених акција |

Све руте под `/api/portfolio` захтевају `Authorization: Bearer <token>` заглавље.

## База података

SQLite фајл `backend/data.db` се прави аутоматски при првом покретању. Четири табеле:

- **users** — налози (`id`, `email`, `password_hash`)
- **portfolios** — кеш стање по кориснику (почетно $10.000)
- **positions** — акције које корисник тренутно поседује
- **transactions** — историја свих BUY и SELL операција

## Безбедност

- Лозинке се чувају као bcrypt хеш (cost 10)
- JWT токен потписан тајним кључем, важи 7 дана
- SQL упити користе параметризоване вредности (нема SQL injection-а)
- `.env` је у `.gitignore`-у
