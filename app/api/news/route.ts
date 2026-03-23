import { NextRequest, NextResponse } from "next/server";
import { callGeminiJson } from "../../../lib/gemini";

type NewsApiArticle = {
  title: string;
  description: string | null;
  url: string;
  publishedAt: string;
  urlToImage?: string | null;
  source?: {
    name?: string;
  };
};

type RankedArticle = {
  raw: NewsApiArticle;
  relevanceScore: number;
};

type RerankResponse = {
  selectedIndexes: number[];
};

export type Article = {
  title: string;
  description: string;
  url: string;
  publishedAt: string;
  source: string;
  imageUrl: string | null;
  relevanceScore: number;
};

function normalizeText(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function buildSearchTerms(topic: string) {
  const normalizedTopic = normalizeText(topic);
  const topicParts = normalizedTopic.split(" ").filter(Boolean);

  return Array.from(
    new Set(
      [normalizedTopic, ...topicParts].filter((term) => term.length >= 2)
    )
  );
}

function scoreArticle(article: NewsApiArticle, terms: string[]) {
  const haystack = normalizeText(
    [article.title, article.description || "", article.source?.name || ""].join(" ")
  );

  let score = 0;

  for (const term of terms) {
    if (haystack.includes(term)) {
      score += term.includes(" ") ? 5 : 2;
    }
  }

  if (normalizeText(article.title).includes(terms[0])) {
    score += 3;
  }

  return score;
}

function canonicalTitle(title: string) {
  return normalizeText(title).replace(/\b\d{4}\b/g, "").trim();
}

async function rerankArticlesWithGemini(
  topic: string,
  rankedArticles: RankedArticle[]
) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey || rankedArticles.length <= 5) {
    return rankedArticles.slice(0, 5);
  }

  try {
    const prompt = [
      `Topic: ${topic}`,
      "",
      "Select the 5 most relevant articles for this topic.",
      "Prefer direct relevance over general technology/economy overlap.",
      "Return only JSON in this exact format:",
      '{"selectedIndexes":[1,2,3,4,5]}',
      "",
      "Candidates:",
      ...rankedArticles.map((article, index) =>
        [
          `${index + 1}. ${article.raw.title}`,
          `Description: ${article.raw.description || "No description available."}`,
          `Source: ${article.raw.source?.name || "Unknown source"}`,
          `Heuristic Relevance: ${article.relevanceScore}`
        ].join("\n")
      )
    ].join("\n\n");

    const data = await callGeminiJson<RerankResponse>({
      apiKey,
      systemInstruction:
        "You are ranking news articles for topic relevance. Return valid JSON only.",
      prompt
    });

    const selectedIndexes = Array.isArray(data.selectedIndexes)
      ? data.selectedIndexes
          .filter((value): value is number => Number.isInteger(value))
          .map((value) => value - 1)
          .filter((value) => value >= 0 && value < rankedArticles.length)
      : [];

    const uniqueIndexes = Array.from(new Set(selectedIndexes)).slice(0, 5);

    if (uniqueIndexes.length === 0) {
      return rankedArticles.slice(0, 5);
    }

    const reranked = uniqueIndexes.map((index) => rankedArticles[index]);

    if (reranked.length < 5) {
      const existing = new Set(uniqueIndexes);
      for (let index = 0; index < rankedArticles.length && reranked.length < 5; index += 1) {
        if (!existing.has(index)) {
          reranked.push(rankedArticles[index]);
        }
      }
    }

    return reranked.slice(0, 5);
  } catch {
    return rankedArticles.slice(0, 5);
  }
}

export async function GET(request: NextRequest) {
  const topic = request.nextUrl.searchParams.get("topic")?.trim();
  const apiKey = process.env.NEWS_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(
      { error: "Missing NEWS_API_KEY in .env.local." },
      { status: 500 }
    );
  }

  if (!topic) {
    return NextResponse.json(
      { error: "A topic is required to fetch news articles." },
      { status: 400 }
    );
  }

  const url = new URL("https://newsapi.org/v2/everything");
  url.searchParams.set("q", topic);
  url.searchParams.set("pageSize", "12");
  url.searchParams.set("sortBy", "publishedAt");
  url.searchParams.set("language", "en");

  try {
    const response = await fetch(url.toString(), {
      headers: {
        "X-Api-Key": apiKey
      },
      next: { revalidate: 0 }
    });

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        {
          error:
            data?.message || "NewsAPI request failed while fetching articles."
        },
        { status: response.status }
      );
    }

    const searchTerms = buildSearchTerms(topic);

    const articles: Article[] = Array.isArray(data.articles)
      ? (await rerankArticlesWithGemini(
          topic,
          data.articles
          .filter((article: NewsApiArticle) => article.title && article.url)
          .map((article: NewsApiArticle): RankedArticle => ({
            raw: article,
            relevanceScore: scoreArticle(article, searchTerms)
          }))
          .filter((entry: RankedArticle) => entry.relevanceScore > 0)
          .sort((a: RankedArticle, b: RankedArticle) => b.relevanceScore - a.relevanceScore)
          .filter((entry: RankedArticle, index: number, all: RankedArticle[]) => {
            const currentTitle = canonicalTitle(entry.raw.title);

            return (
              all.findIndex(
                (candidate) =>
                  canonicalTitle(candidate.raw.title) === currentTitle
              ) === index
            );
          })
        ))
          .map((article: RankedArticle) => ({
            title: article.raw.title,
            description: article.raw.description || "No description available.",
            url: article.raw.url,
            publishedAt: article.raw.publishedAt,
            source: article.raw.source?.name || "Unknown source",
            imageUrl: article.raw.urlToImage || null,
            relevanceScore: article.relevanceScore
          }))
      : [];

    if (articles.length === 0) {
      return NextResponse.json(
        { error: `No recent articles found for "${topic}".` },
        { status: 404 }
      );
    }

    return NextResponse.json({ topic, articles });
  } catch {
    return NextResponse.json(
      { error: "Unable to reach NewsAPI right now. Please try again." },
      { status: 500 }
    );
  }
}
