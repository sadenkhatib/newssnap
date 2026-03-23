import { NextResponse } from "next/server";
import { buildArticleContext, callGeminiJson } from "../../../lib/gemini";

const SYSTEM_PROMPT =
  'You are a news summarizer assistant. When given a list of news articles on a topic, return valid JSON only. Use this exact schema: {"overview":"string","sentiment":"positive|neutral|negative","takeaways":["string","string","string"],"whyItMatters":"string","coverageAngle":"string","consensusLevel":"aligned|mixed|divergent","consensusNote":"string","framingDifferences":["string","string"]}. The overview must be 3-4 sentences. Keep the tone clear, professional, and grounded only in the supplied articles.';

type Article = {
  title: string;
  description: string;
  source: string;
  publishedAt: string;
  relevanceScore?: number;
};

type SummaryPayload = {
  overview: string;
  sentiment: "positive" | "neutral" | "negative";
  takeaways: string[];
  whyItMatters: string;
  coverageAngle: string;
  consensusLevel: "aligned" | "mixed" | "divergent";
  consensusNote: string;
  framingDifferences: string[];
};

function normalizeSummaryPayload(value: unknown): SummaryPayload | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const payload = value as Partial<SummaryPayload>;
  const sentiment =
    payload.sentiment === "positive" ||
    payload.sentiment === "neutral" ||
    payload.sentiment === "negative"
      ? payload.sentiment
      : "neutral";

  const consensusLevel =
    payload.consensusLevel === "aligned" ||
    payload.consensusLevel === "mixed" ||
    payload.consensusLevel === "divergent"
      ? payload.consensusLevel
      : "mixed";

  const takeaways = Array.isArray(payload.takeaways)
    ? payload.takeaways.filter((item): item is string => typeof item === "string").slice(0, 3)
    : [];

  const framingDifferences = Array.isArray(payload.framingDifferences)
    ? payload.framingDifferences
        .filter((item): item is string => typeof item === "string")
        .slice(0, 2)
    : [];

  if (
    typeof payload.overview !== "string" ||
    typeof payload.whyItMatters !== "string" ||
    typeof payload.coverageAngle !== "string" ||
    typeof payload.consensusNote !== "string"
  ) {
    return null;
  }

  return {
    overview: payload.overview.trim(),
    sentiment,
    takeaways,
    whyItMatters: payload.whyItMatters.trim(),
    coverageAngle: payload.coverageAngle.trim(),
    consensusLevel,
    consensusNote: payload.consensusNote.trim(),
    framingDifferences
  };
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(
      { error: "Missing GEMINI_API_KEY in .env.local." },
      { status: 500 }
    );
  }

  try {
    const body = await request.json();
    const topic = body?.topic?.trim();
    const articles = Array.isArray(body?.articles) ? (body.articles as Article[]) : [];

    if (!topic || articles.length === 0) {
      return NextResponse.json(
        { error: "A topic and at least one article are required for summarization." },
        { status: 400 }
      );
    }

    const articleContext = buildArticleContext(articles);

    const normalizedSummary = normalizeSummaryPayload(
      await callGeminiJson({
        apiKey,
        systemInstruction: SYSTEM_PROMPT,
        prompt: `Topic: ${topic}\n\nArticles:\n${articleContext}`
      })
    );

    if (!normalizedSummary) {
      return NextResponse.json(
        { error: "Gemini returned an invalid summary format." },
        { status: 500 }
      );
    }

    return NextResponse.json(normalizedSummary);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to generate a summary right now. Please try again.";

    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
