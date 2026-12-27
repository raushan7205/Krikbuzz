import { useMutation } from '@tanstack/react-query';
import { Bot, Send, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { api, ApiError } from '../services/api';

interface QAItem {
  id: string;
  question: string;
  answer: string;
}

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'Who has taken the most wickets?',
  'What is the current run rate?',
  'How many boundaries have been hit?',
  'What happened in the previous delivery?',
];

export function AskMatchPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<QAItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const askMutation = useMutation({
    mutationFn: async (q: string) => {
      const res = await api.post<{ answer: string }>(`/api/matches/${matchId}/ask`, {
        question: q,
      });
      return { q, answer: res.answer };
    },
    onSuccess: ({ q, answer }) => {
      setHistory((prev) => [
        ...prev,
        { id: `${Date.now()}-${Math.random()}`, question: q, answer },
      ]);
      setQuestion('');
      setErrorMsg(null);
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to answer right now');
    },
  });

  const submitQuestion = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || askMutation.isPending) return;
    askMutation.mutate(trimmed);
  };

  return (
    <section
      aria-label="Ask the Match AI"
      className="rounded-2xl border border-[#1E2530] bg-[#11151B] flex flex-col"
    >
      <div className="flex items-center justify-between border-b border-[#1E2530] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-[#00E676]" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#F4F6F8]">
            Ask the Match AI
          </h2>
        </div>
        <span className="inline-flex items-center gap-1 rounded bg-[#00E676]/10 px-2 py-0.5 text-[10px] font-semibold text-[#00E676]">
          <Sparkles className="h-3 w-3" />
          DB-Grounded
        </span>
      </div>

      <div className="p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={askMutation.isPending}
              onClick={() => submitQuestion(q)}
              className="rounded-full border border-[#242C38] bg-[#0B0E13] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] hover:border-[#00E676]/50 hover:text-[#00E676] transition-colors cursor-pointer disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        <div className="max-h-56 overflow-y-auto space-y-2.5">
          {history.length === 0 && !askMutation.isPending ? (
            <div className="rounded-xl border border-[#1A2029] bg-[#0B0E13] p-4 text-xs text-[#64748B]">
              Ask anything about verified live match stats — top scorer, wicket takers, run rate,
              last over, or boundaries. Unsupported questions are safely refused.
            </div>
          ) : (
            history.map((item) => (
              <div key={item.id} className="space-y-1.5">
                <div className="ml-6 rounded-xl bg-[#181E27] border border-[#263040] px-3 py-2 text-xs text-[#F4F6F8]">
                  {item.question}
                </div>
                <div className="mr-4 rounded-xl bg-[#00E676]/[0.06] border border-[#00E676]/25 px-3 py-2 text-xs sm:text-sm text-[#E2E8F0]">
                  {item.answer}
                </div>
              </div>
            ))
          )}

          {askMutation.isPending && (
            <div className="mr-4 rounded-xl bg-[#0B0E13] border border-[#1E2530] px-3 py-2.5 text-xs text-[#00E676] animate-pulse">
              Verifying match database facts...
            </div>
          )}
        </div>

        {errorMsg && (
          <p className="rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-1.5 text-xs text-[#FCA5A5]">
            {errorMsg}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
          className="flex items-center gap-2 pt-1"
        >
          <input
            type="text"
            value={question}
            maxLength={300}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a verified question about the match..."
            aria-label="Ask the Match question"
            className="flex-1 rounded-xl border border-[#242C38] bg-[#090B0E] px-3.5 py-2 text-sm text-white placeholder-[#64748B] focus:border-[#00E676] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!question.trim() || askMutation.isPending}
            aria-label="Submit AI question"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#00E676] text-[#06140C] hover:bg-[#1AF087] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </section>
  );
}
