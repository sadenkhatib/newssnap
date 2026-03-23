type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  error?: {
    message?: string;
  };
};

export type NewsContextArticle = {
  title: string;
  description: string;
  source: string;
  publishedAt: string;
  relevanceScore?: number;
};

export function extractJson(text: string) {
  const fencedMatch = text.match(/```json\s*([\s\S]*?)```/i);
  if (fencedMatch) {
    return fencedMatch[1].trim();
  }

  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");

  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return text.slice(firstBrace, lastBrace + 1);
  }

  return text;
}

export function buildArticleContext(articles: NewsContextArticle[]) {
  return articles
    .map((article, index) => {
      const publishedDate = article.publishedAt
        ? new Date(article.publishedAt).toLocaleString("en-US", {
            dateStyle: "medium",
            timeStyle: "short"
          })
        : "Unknown date";

      return [
        `Article ${index + 1}:`,
        `Headline: ${article.title}`,
        `Description: ${article.description}`,
        `Source: ${article.source}`,
        `Published: ${publishedDate}`,
        `Relevance Score: ${article.relevanceScore ?? "unknown"}`
      ].join("\n");
    })
    .join("\n\n");
}

export async function callGeminiJson<T>({
  apiKey,
  systemInstruction,
  prompt
}: {
  apiKey: string;
  systemInstruction: string;
  prompt: string;
}) {
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }]
        },
        contents: [
          {
            parts: [{ text: prompt }]
          }
        ]
      })
    }
  );

  const data = (await response.json()) as GeminiResponse;

  if (!response.ok) {
    throw new Error(
      data?.error?.message || "Gemini API request failed."
    );
  }

  const rawText = data.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();

  if (!rawText) {
    throw new Error("Gemini did not return content.");
  }

  try {
    return JSON.parse(extractJson(rawText)) as T;
  } catch {
    throw new Error("Gemini returned invalid JSON.");
  }
}
