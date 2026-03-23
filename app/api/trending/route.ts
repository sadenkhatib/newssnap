import { NextResponse } from "next/server";

type NewsApiArticle = {
  title: string;
  url?: string;
  urlToImage?: string | null;
  source?: {
    name?: string;
  };
};

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "that",
  "this",
  "into",
  "after",
  "amid",
  "over",
  "more",
  "than",
  "have",
  "will",
  "about",
  "their",
  "they",
  "says",
  "say",
  "latest",
  "news",
  "top",
  "new",
  "how",
  "why",
  "its",
  "his",
  "her",
  "our",
  "you",
  "your",
  "are",
  "was",
  "were",
  "has",
  "had",
  "not",
  "but",
  "who",
  "what",
  "when",
  "where",
  "2026"
]);

function toTitleCase(value: string) {
  return value
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function extractTopics(headlines: string[]) {
  const scores = new Map<string, number>();

  for (const headline of headlines) {
    const normalizedWords = headline
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length >= 3 && !STOP_WORDS.has(word));

    for (const word of normalizedWords) {
      scores.set(word, (scores.get(word) ?? 0) + 1);
    }

    for (let index = 0; index < normalizedWords.length - 1; index += 1) {
      const phrase = `${normalizedWords[index]} ${normalizedWords[index + 1]}`;
      if (
        normalizedWords[index].length >= 4 &&
        normalizedWords[index + 1].length >= 4
      ) {
        scores.set(phrase, (scores.get(phrase) ?? 0) + 2);
      }
    }
  }

  const topics = Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([topic]) => toTitleCase(topic))
    .filter((topic, index, all) => all.indexOf(topic) === index)
    .slice(0, 6);

  return topics;
}

export async function GET() {
  const apiKey = process.env.NEWS_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json({ topics: [], cards: [], source: "empty" }, { status: 200 });
  }

  const url = new URL("https://newsapi.org/v2/top-headlines");
  url.searchParams.set("country", "us");
  url.searchParams.set("pageSize", "20");

  try {
    const response = await fetch(url.toString(), {
      headers: {
        "X-Api-Key": apiKey
      },
      next: { revalidate: 300 }
    });

    const data = await response.json();

    if (!response.ok || !Array.isArray(data.articles)) {
      return NextResponse.json({ topics: [], cards: [], source: "empty" }, { status: 200 });
    }

    const cards = data.articles
      .filter(
        (article: NewsApiArticle) =>
          typeof article.title === "string" &&
          typeof article.url === "string" &&
          typeof article.urlToImage === "string"
      )
      .slice(0, 3)
      .map((article: NewsApiArticle) => ({
        title: article.title,
        url: article.url,
        imageUrl: article.urlToImage,
        source: article.source?.name || "Top Headline"
      }));

    const topics = extractTopics(
      data.articles
        .map((article: NewsApiArticle) => article.title)
        .filter((title: unknown): title is string => typeof title === "string")
    );

    return NextResponse.json({ topics, cards, source: "live" });
  } catch {
    return NextResponse.json({ topics: [], cards: [], source: "empty" }, { status: 200 });
  }
}
