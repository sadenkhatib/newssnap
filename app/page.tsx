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

const SENTIMENT_STYLES: Record<Sentiment, string> = {
  positive: "border-emerald-200 bg-emerald-50 text-emerald-700",
  neutral: "border-amber-200 bg-amber-50 text-amber-700",
  negative: "border-rose-200 bg-rose-50 text-rose-700"
};

const CONSENSUS_STYLES: Record<SummaryPayload["consensusLevel"], string> = {
  aligned: "border-emerald-200 bg-emerald-50 text-emerald-700",
  mixed: "border-amber-200 bg-amber-50 text-amber-700",
  divergent: "border-rose-200 bg-rose-50 text-rose-700"
};

function MetricTile({
  eyebrow,
  value
}: {
  eyebrow: string;
  value: string;
}) {
  return (
    <div className="paper-panel rounded-[1.2rem] px-4 py-4">
      <p className="sans text-[0.6rem] uppercase tracking-[0.24em] text-stone-500">
        {eyebrow}
      </p>
      <p className="mt-2 text-lg text-stone-900">{value}</p>
    </div>
  );
}

function ArticleVisual({
  imageUrl,
  title
}: {
  imageUrl: string | null;
  title: string;
}) {
  if (imageUrl) {
    return (
      <div className="overflow-hidden rounded-[1.35rem] border border-stone-200 bg-stone-100">
        <img
          alt={title}
          className="h-44 w-full object-cover"
          loading="lazy"
          src={imageUrl}
        />
      </div>
    );
  }

  return (
    <div className="flex h-44 items-end overflow-hidden rounded-[1.35rem] border border-stone-200 bg-[radial-gradient(circle_at_top,_rgba(224,102,74,0.20),_transparent_34%),linear-gradient(135deg,_rgba(255,249,242,1),_rgba(245,231,216,1))] p-5">
      <div>
        <p className="sans text-[0.68rem] uppercase tracking-[0.26em] text-amber-900/65">
          Source Visual
        </p>
        <p className="mt-3 max-w-xs text-lg leading-7 text-stone-900">{title}</p>
      </div>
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

  return (
    <main className="news-shell min-h-screen px-4 py-6 text-stone-900 sm:px-6 lg:px-8">
      <div className="floating-orb left-[-2rem] top-14 h-28 w-28 bg-orange-300/30" />
      <div className="floating-orb orb-2 right-8 top-32 h-36 w-36 bg-amber-300/25" />

      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <section className="glass-panel hero-glow overflow-hidden rounded-[2.2rem] p-6 sm:p-8">
          <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
            <div>
              <p className="sans editorial-kicker text-[0.7rem] uppercase">
                Newsroom Brief
              </p>
              <h1 className="mt-4 max-w-4xl text-4xl leading-tight text-stone-950 sm:text-5xl">
                A calmer way to follow fast-moving stories.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-8 text-stone-600">
                Search any topic, pull the freshest coverage, and turn the noise into
                a clear briefing with the mood, the key shifts, and the reasons it matters.
              </p>

              <form className="mt-8 flex flex-col gap-3 sm:flex-row" onSubmit={handleSearch}>
                <input
                  aria-label="News topic"
                  className="sans flex-1 rounded-[1.2rem] border border-stone-200 bg-white/90 px-5 py-4 text-base text-stone-800 outline-none placeholder:text-stone-400 focus:border-orange-400"
                  onChange={(event) => setTopic(event.target.value)}
                  placeholder="Search a company, country, trend, or event..."
                  value={topic}
                />
                <button
                  className="sans soft-pulse rounded-[1.2rem] bg-[#a0412f] px-6 py-4 text-sm font-semibold uppercase tracking-[0.18em] text-white transition hover:bg-[#8d3829] disabled:cursor-not-allowed disabled:bg-[#c98b7f]"
                  disabled={isLoading}
                  type="submit"
                >
                  {isLoading ? "Briefing..." : "Build Brief"}
                </button>
              </form>

              {error ? (
                <div className="sans mt-4 rounded-[1.1rem] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  {error}
                </div>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-2">
              <MetricTile
                eyebrow="Avg Relevance"
                value={articles.length ? `${insightValues.averageRelevance}/10` : "Waiting"}
              />
              <MetricTile
                eyebrow="Sources"
                value={articles.length ? `${insightValues.uniqueSources}` : "0"}
              />
              <MetricTile
                eyebrow="Latest Match"
                value={articles.length ? insightValues.newestArticle : "None"}
              />
              <MetricTile eyebrow="Sentiment" value={summary ? summary.sentiment : "Pending"} />
            </div>
          </div>
        </section>

        {trendingTopics.length > 0 ? (
          <section className="glass-panel rounded-[1.8rem] px-5 py-4 sm:px-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="sans text-[0.72rem] uppercase tracking-[0.3em] text-stone-500">
                  Trending Radar
                </p>
                <h3 className="mt-2 text-2xl text-stone-950">
                  Live topics worth exploring right now
                </h3>
              </div>
              <p className="sans text-sm text-stone-500">
                A quick scan of the day’s active conversations
              </p>
            </div>

            <div className="trend-cloud mt-4">
              {trendingTopics.map((quickTopic, index) => (
                <button
                  className={`trend-node node-${(index % 3) + 1} sans rounded-[1.15rem] border border-stone-200 bg-white/90 px-4 py-2.5 text-sm font-medium text-stone-700 shadow-[0_10px_24px_rgba(115,149,194,0.12)] transition hover:-translate-y-1 hover:border-orange-300 hover:bg-orange-50 hover:text-[#8d3829]`}
                  key={quickTopic}
                  onClick={() => void runSearch(quickTopic)}
                  type="button"
                >
                  {quickTopic}
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {!summary && frontPageCards.length > 0 ? (
          <section className="glass-panel rounded-[1.8rem] px-5 py-5 sm:px-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="sans text-[0.72rem] uppercase tracking-[0.3em] text-stone-500">
                  Front Page
                </p>
                <h3 className="mt-2 text-2xl text-stone-950">
                  A visual pulse before you search
                </h3>
              </div>
              <p className="sans text-sm text-stone-500">
                Fresh top-headline imagery to set the tone
              </p>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {frontPageCards.map((card, index) => (
                <a
                  className={`card-lift group overflow-hidden rounded-[1.5rem] border border-stone-200 bg-white reveal-up delay-${Math.min(index + 1, 3)}`}
                  href={card.url}
                  key={card.url}
                  rel="noreferrer"
                  target="_blank"
                >
                  <div className="relative h-52 overflow-hidden">
                    <img
                      alt={card.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]"
                      loading="lazy"
                      src={card.imageUrl}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/10 to-transparent" />
                    <div className="absolute bottom-0 left-0 right-0 p-4">
                      <p className="sans text-[0.68rem] uppercase tracking-[0.24em] text-orange-200/75">
                        {card.source}
                      </p>
                      <p className="mt-2 text-lg leading-7 text-white">{card.title}</p>
                    </div>
                  </div>
                </a>
              ))}
            </div>
          </section>
        ) : null}

        {recentSearches.length > 0 ? (
          <section className="glass-panel rounded-[1.8rem] px-5 py-4 sm:px-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="sans text-[0.72rem] uppercase tracking-[0.3em] text-stone-500">
                Recent Desk
              </p>
              <div className="flex items-center gap-4">
                <p className="sans text-sm text-stone-500">Your latest briefings stay close</p>
                <button
                  className="sans text-xs uppercase tracking-[0.22em] text-[#a0412f] transition hover:text-[#8d3829]"
                  onClick={clearRecentSearches}
                  type="button"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              {recentSearches.map((search) => (
                <button
                  className="sans rounded-full border border-stone-200 bg-white px-4 py-2 text-sm text-stone-700 transition hover:border-orange-300 hover:bg-orange-50 hover:text-[#8d3829]"
                  key={search}
                  onClick={() => void runSearch(search)}
                  type="button"
                >
                  {search}
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {isLoading ? (
          <section className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
            <div className="paper-panel rounded-[1.8rem] p-8">
              <p className="sans text-[0.72rem] uppercase tracking-[0.3em] text-stone-500">
                Building Your Briefing
              </p>
              <div className="mt-6 space-y-4">
                <div className="h-4 w-2/3 animate-pulse rounded-full bg-stone-200" />
                <div className="h-4 w-full animate-pulse rounded-full bg-stone-200" />
                <div className="h-4 w-5/6 animate-pulse rounded-full bg-stone-200" />
                <div className="h-4 w-3/4 animate-pulse rounded-full bg-stone-200" />
              </div>
            </div>
            <div className="paper-panel rounded-[1.8rem] p-8">
              <div className="h-6 w-28 animate-pulse rounded-full bg-stone-200" />
              <div className="mt-6 space-y-4">
                <div className="h-4 w-full animate-pulse rounded-full bg-stone-200" />
                <div className="h-4 w-4/5 animate-pulse rounded-full bg-stone-200" />
                <div className="h-4 w-5/6 animate-pulse rounded-full bg-stone-200" />
              </div>
            </div>
          </section>
        ) : null}

        {summary ? (
          <section className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
            <article className="paper-panel reveal-up rounded-[1.9rem] p-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="sans text-[0.72rem] uppercase tracking-[0.3em] text-stone-500">
                    Lead Brief
                  </p>
                  <h2 className="mt-3 text-3xl text-stone-900">{searchedTopic}</h2>
                </div>
                <span
                  className={`sans inline-flex rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] ${SENTIMENT_STYLES[summary.sentiment]}`}
                >
                  {summary.sentiment}
                </span>
              </div>

              <p className="mt-6 max-w-3xl text-lg leading-9 text-stone-700">
                {summary.overview}
              </p>

              <div className="mt-8 grid gap-4 md:grid-cols-2">
                <div className="rounded-[1.6rem] border border-stone-200 bg-stone-50/90 p-5 reveal-up delay-1">
                  <p className="sans text-[0.68rem] uppercase tracking-[0.26em] text-stone-500">
                    Why It Matters
                  </p>
                  <p className="mt-3 text-sm leading-7 text-stone-600">
                    {summary.whyItMatters}
                  </p>
                </div>
                <div className="rounded-[1.6rem] border border-stone-200 bg-stone-50/90 p-5 reveal-up delay-2">
                  <p className="sans text-[0.68rem] uppercase tracking-[0.26em] text-stone-500">
                    Coverage Angle
                  </p>
                  <p className="mt-3 text-sm leading-7 text-stone-600">
                    {summary.coverageAngle}
                  </p>
                </div>
              </div>

              <div className="mt-8 rounded-[1.6rem] border border-stone-200 bg-stone-50/90 p-5 reveal-up delay-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="sans text-[0.68rem] uppercase tracking-[0.26em] text-stone-500">
                    Source Consensus
                  </p>
                  <span
                    className={`sans inline-flex rounded-full border px-3 py-1.5 text-[0.65rem] font-semibold uppercase tracking-[0.18em] ${CONSENSUS_STYLES[summary.consensusLevel]}`}
                  >
                    {summary.consensusLevel}
                  </span>
                </div>
                <p className="mt-3 text-sm leading-7 text-stone-700">
                  {summary.consensusNote}
                </p>
                {summary.framingDifferences.length > 0 ? (
                  <ul className="mt-4 grid gap-3 md:grid-cols-2">
                    {summary.framingDifferences.map((difference) => (
                      <li
                        className="rounded-[1.15rem] border border-stone-200 bg-white px-4 py-3 text-sm leading-7 text-stone-600"
                        key={difference}
                      >
                        {difference}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </article>

            <aside className="grid gap-4">
              <div className="paper-panel reveal-up delay-1 rounded-[1.9rem] p-8">
                <p className="sans text-[0.72rem] uppercase tracking-[0.3em] text-stone-500">
                  Newsroom Notes
                </p>
                <ul className="mt-6 space-y-4">
                  {summary.takeaways.map((takeaway, index) => (
                    <li
                      className={`card-lift rounded-[1.45rem] border border-stone-200 bg-stone-50/90 p-4 reveal-up delay-${Math.min(index + 2, 4)}`}
                      key={takeaway}
                    >
                      <p className="sans text-[0.68rem] uppercase tracking-[0.24em] text-[#a0412f]/80">
                        Takeaway {index + 1}
                      </p>
                      <p className="mt-3 text-sm leading-7 text-stone-700">{takeaway}</p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="paper-panel reveal-up delay-2 rounded-[1.9rem] p-8">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="sans text-[0.72rem] uppercase tracking-[0.3em] text-stone-500">
                      Ask More
                    </p>
                    <h3 className="mt-2 text-2xl text-stone-900">
                      Follow the story further
                    </h3>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  {FOLLOW_UP_SUGGESTIONS.map((suggestion) => (
                    <button
                      className="sans rounded-full border border-stone-200 bg-white px-4 py-2 text-sm text-stone-700 transition hover:border-orange-300 hover:bg-orange-50 hover:text-[#8d3829]"
                      key={suggestion}
                      onClick={() => {
                        setFollowUpQuestion(suggestion);
                        void submitFollowUp(suggestion);
                      }}
                      type="button"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>

                <form className="mt-5 flex flex-col gap-3" onSubmit={handleFollowUpSubmit}>
                  <input
                    className="sans rounded-[1rem] border border-stone-200 bg-white px-4 py-3 text-sm text-stone-800 outline-none placeholder:text-stone-400 focus:border-orange-400"
                    onChange={(event) => setFollowUpQuestion(event.target.value)}
                    placeholder="Ask a follow-up about this topic..."
                    value={followUpQuestion}
                  />
                  <button
                    className="sans rounded-[1rem] bg-[#a0412f] px-5 py-3 text-sm font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-[#8d3829] disabled:cursor-not-allowed disabled:bg-[#c98b7f]"
                    disabled={followUpLoading || !followUpQuestion.trim()}
                    type="submit"
                  >
                    {followUpLoading ? "Thinking..." : "Ask"}
                  </button>
                </form>

                {followUpError ? (
                  <div className="sans mt-4 rounded-[1rem] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                    {followUpError}
                  </div>
                ) : null}

                {followUpAnswer ? (
                  <div className="mt-4 rounded-[1.2rem] border border-stone-200 bg-white px-4 py-4 text-sm leading-7 text-stone-700">
                    {followUpAnswer}
                  </div>
                ) : null}
              </div>
            </aside>
          </section>
        ) : null}

        {articles.length > 0 ? (
          <section className="pb-6">
            <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="sans text-[0.72rem] uppercase tracking-[0.3em] text-stone-500">
                  Source Deck
                </p>
                <h3 className="mt-2 text-3xl text-stone-900">Coverage behind the briefing</h3>
              </div>
              <p className="sans text-sm text-stone-500">
                Ranked for relevance and trimmed for duplicates
              </p>
            </div>

            <div className="grid gap-4">
              {articles.map((article, index) => (
                <article
                  className={`paper-panel card-lift rounded-[1.85rem] p-6 reveal-up delay-${(index % 4) + 1}`}
                  key={article.url}
                >
                  <div className="grid gap-5 lg:grid-cols-[0.36fr_0.64fr] lg:items-start">
                    <ArticleVisual imageUrl={article.imageUrl} title={article.title} />

                    <div className="flex flex-col gap-5 lg:justify-between">
                      <div className="sans flex flex-wrap items-center gap-3 text-xs uppercase tracking-[0.18em] text-stone-500">
                        <span className="text-[#a0412f]/85">Story {index + 1}</span>
                        <span>{article.source}</span>
                        <span>
                          {new Date(article.publishedAt).toLocaleDateString("en-US", {
                            dateStyle: "medium"
                          })}
                        </span>
                        <span className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-[0.65rem] text-stone-700">
                          Relevance {article.relevanceScore}
                        </span>
                      </div>

                      <h4 className="text-2xl leading-tight text-stone-950">
                        {article.title}
                      </h4>
                      <p className="max-w-2xl text-sm leading-8 text-stone-600">
                        {article.description}
                      </p>

                      <div>
                        <a
                          className="sans inline-flex shrink-0 items-center rounded-full border border-stone-200 bg-white px-5 py-3 text-sm font-semibold uppercase tracking-[0.14em] text-[#8d3829] transition hover:border-orange-300 hover:bg-orange-50"
                          href={article.url}
                          rel="noreferrer"
                          target="_blank"
                        >
                          Open Source
                        </a>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}
