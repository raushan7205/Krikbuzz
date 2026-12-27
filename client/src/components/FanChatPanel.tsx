import { useMutation } from '@tanstack/react-query';
import { MessageSquare, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../services/api';
import type { ChatMessageItem } from '../types';

export function FanChatPanel({
  matchId,
  messages,
}: {
  matchId: string;
  messages: ChatMessageItem[];
}) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const sendMutation = useMutation({
    mutationFn: async (msgText: string) => {
      return api.post<{ message: ChatMessageItem }>(`/api/matches/${matchId}/chat`, {
        text: msgText,
      });
    },
    onSuccess: () => {
      setText('');
      setErrorMsg(null);
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Could not send message');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sendMutation.isPending) return;
    sendMutation.mutate(trimmed);
  };

  return (
    <section
      aria-label="Live Fan Chat"
      className="rounded-2xl border border-[#1E2530] bg-[#11151B] flex flex-col h-[420px]"
    >
      <div className="flex items-center justify-between border-b border-[#1E2530] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#00E676]" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#F4F6F8]">Fan Chat</h2>
        </div>
        <span className="text-[11px] text-[#64748B]">AI Moderated • 5 msg / 10s</span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center text-xs text-[#64748B]">
            No messages yet. Start the match banter!
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = user?.id === msg.userId;
            return (
              <div
                key={msg.id}
                className={`rounded-xl px-3.5 py-2 text-xs sm:text-sm border ${
                  isMine
                    ? 'border-[#00E676]/25 bg-[#00E676]/[0.06]'
                    : 'border-[#1A2029] bg-[#0B0E13]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <span className={`font-semibold text-xs ${isMine ? 'text-[#00E676]' : 'text-[#CBD5E1]'}`}>
                    {msg.userName}
                  </span>
                  <time className="font-mono-num text-[10px] text-[#64748B]">
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </time>
                </div>
                <p className="text-[#E2E8F0] break-words">{msg.text}</p>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-[#1E2530] p-3 space-y-2">
        {errorMsg && (
          <p className="rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-1.5 text-xs text-[#FCA5A5]">
            {errorMsg}
          </p>
        )}

        {user ? (
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={text}
              maxLength={500}
              onChange={(e) => setText(e.target.value)}
              placeholder="Cheer for your team..."
              aria-label="Chat message"
              className="flex-1 rounded-xl border border-[#242C38] bg-[#090B0E] px-3.5 py-2 text-sm text-white placeholder-[#64748B] focus:border-[#00E676] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!text.trim() || sendMutation.isPending}
              aria-label="Send chat message"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#00E676] text-[#06140C] hover:bg-[#1AF087] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <div className="flex items-center justify-between text-xs text-[#94A3B8] px-1">
            <span>Sign in to join fan chat</span>
            <Link to="/login" className="font-semibold text-[#00E676] hover:underline">
              Log in →
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
