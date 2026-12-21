"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type Article = {
  title: string;
  description: string;
  url: string;
  publishedAt: string;
  source: string;
  imageUrl: string | null;
  relevanceScore: number;
};

type Sentiment = "positive" | "neutral" | "negative";

type SummaryPayload = {
  overview: string;
  sentiment: Sentiment;
  takeaways: string[];
  whyItMatters: string;
  coverageAngle: string;
  consensusLevel: "aligned" | "mixed" | "divergent";
  consensusNote: string;
  framingDifferences: string[];
};

type TrendingCard = {
  title: string;
  url: string;
  imageUrl: string;
  source: string;
};

const RECENT_SEARCHES_KEY = "newssnap-recent-searches";
const FOLLOW_UP_SUGGESTIONS = [
  "What changed today?",
  "Why does this matter?",
  "What are the main risks?",
  "Explain this simply"
];

const SENTIMENT_STYLES: Record<Sentiment, { dot: string; label: string }> = {
  positive: { dot: "bg-emerald-500", label: "Mostly positive coverage" },
  neutral: { dot: "bg-amber-400", label: "Neutral coverage" },
  negative: { dot: "bg-rose-500", label: "Mostly negative coverage" }
};

const CONSENSUS_STYLES: Record<
  SummaryPayload["consensusLevel"],
  { bar: string; label: string }
> = {
  aligned: { bar: "bg-emerald-500", label: "Sources largely agree" },
  mixed: { bar: "bg-amber-400", label: "Sources partly agree" },
  divergent: { bar: "bg-rose-500", label: "Sources disagree" }
};

function formatDate(value: string, options: Intl.DateTimeFormatOptions) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-US", options);
}

function Chip({
  children,
  onClick,
  tone = "light"
}: {
  children: React.ReactNode;
  onClick: () => void;
  tone?: "light" | "dark";
}) {
  const styles =
    tone === "dark"
      ? "border-white/20 text-white/85 hover:border-marker hover:bg-marker hover:text-ink"
      : "border-line bg-white text-ink hover:border-ink hover:bg-ink hover:text-white";

  return (
    <button
      className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${styles}`}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function ArticleThumb({ imageUrl, source }: { imageUrl: string | null; source: string }) {
  if (imageUrl) {
    return (
      <img
        alt=""
        className="h-24 w-32 shrink-0 rounded-xl bg-line object-cover sm:h-28 sm:w-40"
        loading="lazy"
        onError={(event) => {
          event.currentTarget.style.visibility = "hidden";
        }}
        src={imageUrl}
      />
    );
  }

  return (
    <div className="flex h-24 w-32 shrink-0 items-center justify-center rounded-xl bg-ink px-3 text-center text-sm font-semibold leading-tight text-marker sm:h-28 sm:w-40">
      {source}
    </div>
  );
}

export default function Home() {
  const [topic, setTopic] = useState("");
  const [searchedTopic, setSearchedTopic] = useState("");
  const [articles, setArticles] = useState<Article[]>([]);
  const [summary, setSummary] = useState<SummaryPayload | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [trendingTopics, setTrendingTopics] = useState<string[]>([]);
  const [frontPageCards, setFrontPageCards] = useState<TrendingCard[]>([]);
  const [followUpQuestion, setFollowUpQuestion] = useState("");
  const [followUpAnswer, setFollowUpAnswer] = useState("");
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [followUpError, setFollowUpError] = useState("");

  useEffect(() => {
    const savedSearches = window.localStorage.getItem(RECENT_SEARCHES_KEY);

    if (!savedSearches) {
      return;
    }

    try {
      const parsedSearches = JSON.parse(savedSearches);
      if (Array.isArray(parsedSearches)) {
        setRecentSearches(
          parsedSearches.filter((item): item is string => typeof item === "string")
        );
      }
    } catch {
      window.localStorage.removeItem(RECENT_SEARCHES_KEY);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadTrendingTopics() {
      try {
        const response = await fetch("/api/trending");
        const data = await response.json();

        if (isMounted && response.ok && Array.isArray(data.topics)) {
          setTrendingTopics(
            data.topics.filter((item: unknown): item is string => typeof item === "string")
          );
        }

        if (isMounted && response.ok && Array.isArray(data.cards)) {
          setFrontPageCards(
            data.cards.filter(
              (item: unknown): item is TrendingCard =>
                Boolean(
                  item &&
                    typeof item === "object" &&
                    typeof (item as TrendingCard).title === "string" &&
                    typeof (item as TrendingCard).url === "string" &&
                    typeof (item as TrendingCard).imageUrl === "string"
                )
            )
          );
        }
      } catch {
        setTrendingTopics([]);
        setFrontPageCards([]);
      }
    }

    void loadTrendingTopics();

    return () => {
      isMounted = false;
    };
  }, []);

  const insightValues = useMemo(() => {
    const averageRelevance = articles.length
      ? Math.round(
          articles.reduce((total, article) => total + article.relevanceScore, 0) /
            articles.length
        )
      : 0;

    const uniqueSources = new Set(articles.map((article) => article.source)).size;

    const newestArticle = articles[0]?.publishedAt
      ? new Date(articles[0].publishedAt).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric"
        })
      : "None";

    return {
      averageRelevance,
      uniqueSources,
      newestArticle
    };
  }, [articles]);

  function updateRecentSearches(nextTopic: string) {
    const nextSearches = [
      nextTopic,
      ...recentSearches.filter(
        (search) => search.toLowerCase() !== nextTopic.toLowerCase()
      )
    ].slice(0, 6);

    setRecentSearches(nextSearches);
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(nextSearches));
  }

  function clearRecentSearches() {
    setRecentSearches([]);
    window.localStorage.removeItem(RECENT_SEARCHES_KEY);
  }

  async function runSearch(nextTopic: string) {
    const trimmedTopic = nextTopic.trim();
    if (!trimmedTopic) {
      setError("Enter a topic to search for news.");
      return;
    }

    setTopic(trimmedTopic);
    setIsLoading(true);
    setError("");
    setSummary(null);
    setArticles([]);
    setSearchedTopic(trimmedTopic);
    setFollowUpQuestion("");
    setFollowUpAnswer("");
    setFollowUpError("");

    try {
      const newsResponse = await fetch(
        `/api/news?topic=${encodeURIComponent(trimmedTopic)}`
      );
      const newsData = await newsResponse.json();

      if (!newsResponse.ok) {
        throw new Error(newsData.error || "Unable to fetch articles.");
      }

      const fetchedArticles = newsData.articles as Article[];
      setArticles(fetchedArticles);

      const summaryResponse = await fetch("/api/summarize", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          topic: trimmedTopic,
          articles: fetchedArticles
        })
      });

      const summaryData = (await summaryResponse.json()) as SummaryPayload & {
        error?: string;
      };

      if (!summaryResponse.ok) {
        throw new Error(summaryData.error || "Unable to generate summary.");
      }

      setSummary(summaryData);
      updateRecentSearches(trimmedTopic);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Something went wrong. Please try again.";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }

  async function submitFollowUp(question: string) {
    const trimmedQuestion = question.trim();

    if (!trimmedQuestion || articles.length === 0 || !searchedTopic) {
      return;
    }

    setFollowUpLoading(true);
    setFollowUpError("");
    setFollowUpAnswer("");

    try {
      const response = await fetch("/api/follow-up", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          topic: searchedTopic,
          question: trimmedQuestion,
          articles
        })
      });

      const data = (await response.json()) as { answer?: string; error?: string };

      if (!response.ok) {
        throw new Error(data.error || "Unable to answer that follow-up.");
      }

      setFollowUpAnswer(data.answer || "");
    } catch (err) {
      setFollowUpError(
        err instanceof Error ? err.message : "Unable to answer that follow-up."
      );
    } finally {
      setFollowUpLoading(false);
    }
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runSearch(topic);
  }

  async function handleFollowUpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitFollowUp(followUpQuestion);
  }

  const hasResults = articles.length > 0;

  return (
    <main className="min-h-screen pb-20">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6 sm:px-8">
        <a className="flex items-center gap-2 text-lg font-bold tracking-tight" href="/">
          <span aria-hidden className="inline-block h-4 w-4 rotate-12 rounded-[4px] bg-marker ring-2 ring-ink" />
          NewsSnap
        </a>
        {recentSearches.length > 0 ? (
          <button
            className="text-sm text-slate underline-offset-4 hover:text-ink hover:underline"
            onClick={clearRecentSearches}
            type="button"
          >
            Clear history
          </button>
        ) : null}
      </header>

      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <section className="pt-8 pb-10 sm:pt-14">
          <form onSubmit={handleSearch}>
            <h1 className="text-[clamp(2.4rem,7vw,5.25rem)] font-semibold leading-[1.02] tracking-[-0.035em]">
              <label htmlFor="topic">Catch me up on</label>
              <span className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end">
                <input
                  autoComplete="off"
                  className="blank-input min-w-0 flex-1 pb-1 font-semibold tracking-[-0.035em] text-cobalt"
                  id="topic"
                  onChange={(event) => setTopic(event.target.value)}
                  placeholder="anything"
                  value={topic}
                />
                <button
                  className="shrink-0 self-start rounded-full bg-cobalt px-7 py-4 text-base font-semibold tracking-normal text-white transition-colors hover:bg-cobalt-deep disabled:cursor-not-allowed disabled:bg-slate sm:mb-2 sm:self-auto"
                  disabled={isLoading}
                  type="submit"
                >
                  {isLoading ? "Reading the news…" : "Build brief"}
                </button>
              </span>
            </h1>
          </form>

          {isLoading ? (
            <div className="loading-bar mt-6 rounded-full" role="status" aria-label="Building your brief" />
          ) : (
            <p className="mt-6 max-w-xl font-reading text-xl leading-relaxed text-slate">
              Type a company, country, or story. NewsSnap reads the latest coverage and
              tells you what happened, where sources agree, and why it matters.
            </p>
          )}

          {error ? (
            <p className="mt-5 inline-block rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </p>
          ) : null}

          {trendingTopics.length > 0 || recentSearches.length > 0 ? (
            <div className="mt-10 grid gap-6 sm:grid-cols-[auto_1fr] sm:gap-x-6 sm:gap-y-4">
              {trendingTopics.length > 0 ? (
                <>
                  <p className="pt-2 text-sm font-medium text-slate">Trending now</p>
                  <div className="flex flex-wrap gap-2">
                    {trendingTopics.map((quickTopic) => (
                      <Chip key={quickTopic} onClick={() => void runSearch(quickTopic)}>
                        {quickTopic}
                      </Chip>
                    ))}
                  </div>
                </>
              ) : null}
              {recentSearches.length > 0 ? (
                <>
                  <p className="pt-2 text-sm font-medium text-slate">You searched</p>
                  <div className="flex flex-wrap gap-2">
                    {recentSearches.map((search) => (
                      <Chip key={search} onClick={() => void runSearch(search)}>
                        {search}
                      </Chip>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </section>

        {!summary && !isLoading && frontPageCards.length > 0 ? (
          <section className="border-t-2 border-ink pt-6">
            <h2 className="text-2xl font-semibold tracking-tight">On the front page</h2>
            <div className="mt-6 grid gap-6 md:grid-cols-[1.5fr_1fr] md:grid-rows-2">
              {frontPageCards.map((card, index) => (
                <a
                  className={`group flex gap-4 ${
                    index === 0 ? "flex-col md:row-span-2" : "flex-row md:items-start"
                  }`}
                  href={card.url}
                  key={card.url}
                  rel="noreferrer"
                  target="_blank"
                >
                  <div
                    className={`overflow-hidden rounded-2xl bg-line ${
                      index === 0 ? "aspect-[16/10] w-full" : "h-28 w-36 shrink-0 sm:h-32 sm:w-44"
                    }`}
                  >
                    <img
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      loading="lazy"
                      onError={(event) => {
                        event.currentTarget.style.visibility = "hidden";
                      }}
                      src={card.imageUrl}
                    />
                  </div>
                  <div>
                    <p className="text-sm text-slate">{card.source}</p>
                    <p
                      className={`mt-1 font-semibold leading-snug tracking-tight group-hover:underline group-hover:decoration-marker group-hover:decoration-4 group-hover:underline-offset-4 ${
                        index === 0 ? "text-3xl" : "text-lg"
                      }`}
                    >
                      {card.title}
                    </p>
                  </div>
                </a>
              ))}
            </div>
          </section>
        ) : null}

        {isLoading ? (
          <section aria-hidden className="grid gap-8 border-t-2 border-ink pt-8 lg:grid-cols-[1.5fr_1fr]">
            <div className="space-y-4">
              <div className="h-10 w-1/2 animate-pulse rounded-lg bg-line" />
              <div className="h-4 w-full animate-pulse rounded bg-line" />
              <div className="h-4 w-11/12 animate-pulse rounded bg-line" />
              <div className="h-4 w-4/5 animate-pulse rounded bg-line" />
            </div>
            <div className="h-56 animate-pulse rounded-3xl bg-line" />
          </section>
        ) : null}

        {summary ? (
          <section className="border-t-2 border-ink pt-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <h2 className="text-[clamp(2rem,5vw,3.5rem)] font-semibold leading-none tracking-[-0.03em]">
                {searchedTopic}
              </h2>
              <p className="flex items-center gap-2 text-sm font-medium text-slate">
                <span className={`h-2.5 w-2.5 rounded-full ${SENTIMENT_STYLES[summary.sentiment].dot}`} />
                {SENTIMENT_STYLES[summary.sentiment].label}
              </p>
            </div>
            <p className="mt-3 text-sm text-slate">
              Based on {articles.length} {articles.length === 1 ? "article" : "articles"} from{" "}
              {insightValues.uniqueSources}{" "}
              {insightValues.uniqueSources === 1 ? "source" : "sources"}, newest from{" "}
              {insightValues.newestArticle}. Average relevance {insightValues.averageRelevance}/10.
            </p>

            <div className="mt-10 grid gap-10 lg:grid-cols-[1.5fr_1fr]">
              <article>
                <p className="font-reading text-[1.4rem] leading-[1.6] text-ink first-letter:float-left first-letter:mr-2 first-letter:font-display first-letter:text-[4.2rem] first-letter:font-bold first-letter:leading-[0.85] first-letter:text-cobalt">
                  {summary.overview}
                </p>

                <div className="mt-10 grid gap-8 sm:grid-cols-2">
                  <div>
                    <h3 className="text-lg font-semibold">Why it matters</h3>
                    <p className="mt-2 font-reading text-lg leading-relaxed text-slate">
                      {summary.whyItMatters}
                    </p>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold">How it’s being covered</h3>
                    <p className="mt-2 font-reading text-lg leading-relaxed text-slate">
                      {summary.coverageAngle}
                    </p>
                  </div>
                </div>

                <div className="mt-10 rounded-2xl bg-white p-6 ring-1 ring-line">
                  <div className="flex items-center gap-3">
                    <span className={`h-6 w-1.5 rounded-full ${CONSENSUS_STYLES[summary.consensusLevel].bar}`} />
                    <h3 className="text-lg font-semibold">
                      {CONSENSUS_STYLES[summary.consensusLevel].label}
                    </h3>
                  </div>
                  <p className="mt-3 font-reading text-lg leading-relaxed text-slate">
                    {summary.consensusNote}
                  </p>
                  {summary.framingDifferences.length > 0 ? (
                    <ul className="mt-4 space-y-2 border-t border-line pt-4">
                      {summary.framingDifferences.map((difference) => (
                        <li className="flex gap-3 text-[0.95rem] leading-relaxed text-ink" key={difference}>
                          <span aria-hidden className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ink" />
                          {difference}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </article>

              <aside className="flex flex-col gap-6">
                <div className="rounded-3xl bg-white p-7 ring-1 ring-line">
                  <h3 className="text-xl font-semibold tracking-tight">Key points</h3>
                  <ul className="mt-5 space-y-5">
                    {summary.takeaways.map((takeaway) => (
                      <li className="font-reading text-lg leading-[1.55]" key={takeaway}>
                        <span className="marker marker-sweep">{takeaway}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-3xl bg-ink p-7 text-white">
                  <h3 className="text-xl font-semibold tracking-tight">Ask a follow-up</h3>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {FOLLOW_UP_SUGGESTIONS.map((suggestion) => (
                      <Chip
                        key={suggestion}
                        onClick={() => {
                          setFollowUpQuestion(suggestion);
                          void submitFollowUp(suggestion);
                        }}
                        tone="dark"
                      >
                        {suggestion}
                      </Chip>
                    ))}
                  </div>

                  <form
                    className="mt-5 flex items-center gap-2 rounded-full bg-white/10 p-1.5 pl-5 focus-within:ring-2 focus-within:ring-marker"
                    onSubmit={handleFollowUpSubmit}
                  >
                    <input
                      aria-label="Follow-up question"
                      className="min-w-0 flex-1 bg-transparent text-[0.95rem] text-white outline-none placeholder:text-white/45"
                      onChange={(event) => setFollowUpQuestion(event.target.value)}
                      placeholder={`Ask about ${searchedTopic}…`}
                      value={followUpQuestion}
                    />
                    <button
                      className="rounded-full bg-marker px-5 py-2.5 text-sm font-semibold text-ink transition-opacity disabled:opacity-40"
                      disabled={followUpLoading || !followUpQuestion.trim()}
                      type="submit"
                    >
                      {followUpLoading ? "Thinking…" : "Ask"}
                    </button>
                  </form>

                  {followUpError ? (
                    <p className="mt-4 text-sm text-rose-300">{followUpError}</p>
                  ) : null}

                  {followUpAnswer ? (
                    <p className="mt-5 border-l-2 border-marker pl-4 font-reading text-lg leading-relaxed text-white/90">
                      {followUpAnswer}
                    </p>
                  ) : null}
                </div>
              </aside>
            </div>
          </section>
        ) : null}

        {hasResults ? (
          <section className="mt-16">
            <div className="flex items-baseline justify-between border-b-2 border-ink pb-3">
              <h2 className="text-2xl font-semibold tracking-tight">Sources</h2>
              <p className="text-sm text-slate">Most relevant first, duplicates removed</p>
            </div>

            <ol className="divide-y divide-line">
              {articles.map((article) => (
                <li key={article.url}>
                  <a
                    className="group flex items-start justify-between gap-6 py-6"
                    href={article.url}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <div className="min-w-0">
                      <p className="flex flex-wrap gap-x-3 text-sm text-slate">
                        <span className="font-semibold text-ink">{article.source}</span>
                        <span>{formatDate(article.publishedAt, { dateStyle: "medium" })}</span>
                        <span>Relevance {article.relevanceScore}/10</span>
                      </p>
                      <h3 className="mt-2 text-xl font-semibold leading-snug tracking-tight decoration-marker decoration-4 underline-offset-4 group-hover:underline">
                        {article.title}
                      </h3>
                      {article.description ? (
                        <p className="mt-2 max-w-2xl font-reading text-[1.05rem] leading-relaxed text-slate">
                          {article.description}
                        </p>
                      ) : null}
                    </div>
                    <ArticleThumb imageUrl={article.imageUrl} source={article.source} />
                  </a>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>
    </main>
  );
}
