# MovieMind2.0

Streaming landing page + working backend (Python 3 or Node/Express).

Run with Python 3 (zero extra packages needed):

    python server.py   # http://localhost:3000

Or with Node.js:

    npm install
    npm start          # http://localhost:3000

- Click any movie card in **Trending Now**, **Latest Movies**, or **My List** to watch its official trailer
- Email "Get Started" -> backend checks if account exists -> sign in or sign up
- Hashed passwords, JWT sessions (7 days), rate-limited auth routes
- My List (per-user watchlist) after sign-in
- Data stored in `data/db.json` (set `JWT_SECRET` env var in production)
- API: `/api/trending` `/api/latest` `/api/features` `/api/faq` `/api/auth/{check-email,register,login,me}` `/api/watchlist`
