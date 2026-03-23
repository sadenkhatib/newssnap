import { NextResponse } from "next/server";
import { buildArticleContext, callGeminiJson } from "../../../lib/gemini";

type Article = {
  title: string;
  description: string;
  source: string;
  publishedAt: string;
  relevanceScore?: number;
};

type FollowUpResponse = {
  answer: string;
};

const SYSTEM_PROMPT =
  'You answer follow-up questions about a small set of news articles. Return valid JSON only with this schema: {"answer":"string"}. Keep the answer concise, direct, and grounded only in the supplied articles.';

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
    const question = body?.question?.trim();
    const articles = Array.isArray(body?.articles) ? (body.articles as Article[]) : [];

    if (!topic || !question || articles.length === 0) {
      return NextResponse.json(
        { error: "A topic, question, and article set are required." },
        { status: 400 }
      );
    }

    const articleContext = buildArticleContext(articles);
    const response = await callGeminiJson<FollowUpResponse>({
      apiKey,
      systemInstruction: SYSTEM_PROMPT,
      prompt: `Topic: ${topic}\nQuestion: ${question}\n\nArticles:\n${articleContext}`
    });

    if (!response?.answer || typeof response.answer !== "string") {
      return NextResponse.json(
        { error: "Gemini returned an invalid follow-up response." },
        { status: 500 }
      );
    }

    return NextResponse.json({ answer: response.answer.trim() });
  } catch {
    return NextResponse.json(
      { error: "Unable to answer that follow-up right now. Please try again." },
      { status: 500 }
    );
  }
}
