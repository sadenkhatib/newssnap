# NewsSnap

NewsSnap is a news briefing web app built with Next.js and TypeScript. Search any topic, pull in fresh articles, and turn them into a cleaner summary with sentiment, source consensus, and the key takeaways that actually matter.

## What It Does

- Fetches recent articles for any topic with NewsAPI
- Uses Gemini to rerank articles before summarizing
- Generates a structured brief with:
  - overview
  - sentiment
  - takeaways
  - why it matters
  - source consensus
- Shows supporting article cards with images, source info, and links
- Surfaces live trending topics and front-page visuals

## Tech Stack

- Next.js App Router
- TypeScript
- Tailwind CSS
- NewsAPI
- Google Gemini API

## Local Setup

1. Clone the repo
2. Run `npm install`
3. Copy `.env.example` to `.env.local`
4. Add your API keys to `.env.local`
5. Run `npm run dev`

## Environment Variables

Create a `.env.local` file with:

```env
NEWS_API_KEY=
GEMINI_API_KEY=
```

## Deploying

The easiest way to deploy NewsSnap is with Vercel.

1. Push the project to GitHub
2. Import the repo into Vercel
3. Add `NEWS_API_KEY` and `GEMINI_API_KEY` in the Vercel project settings
4. Deploy

## Notes

- News and trending data are only as fresh as the upstream APIs
- Gemini free-tier limits can temporarily block summaries if you hit quota
- Some articles may not include images, so the app falls back to a styled visual card
