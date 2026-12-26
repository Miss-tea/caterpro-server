# CaterPro (server)

REST API for the CaterPro catering platform.

**Live URL:** https://caterpro-server-coral.vercel.app/

## Key features
- JWT verification and role-based access
- Package, booking, category and admin APIs
- Booking total calculated on the server
- SSLCommerz payment with server-side validation
- Gemini-based assistant that uses real package data

## npm packages
express, cors, dotenv, mongodb, jose, zod, sslcommerz-lts, @google/genai, express-rate-limit, nodemon

## Environment variables
PORT, MONGODB_URI, DB_NAME, CLIENT_URL, SERVER_URL, SSL_STORE_ID, SSL_STORE_PASS, SSL_LIVE, GEMINI_API_KEY, GEMINI_MODEL
