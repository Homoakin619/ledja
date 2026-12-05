import { useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import {
  Activity,
  ArrowUp,
  Bot,
  ChevronRight,
  History,
  Loader2,
  MessageSquarePlus,
  Percent,
  PiggyBank,
  Receipt,
  Repeat,
  Sparkles,
  Square,
  Trash2,
  TrendingUp,
  TriangleAlert,
  Wallet,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import Markdown from 'react-markdown';
import { useSearchParams } from 'react-router';
import remarkGfm from 'remark-gfm';
import { InvestmentProposalModal } from '../components/InvestmentProposalModal';
import { ProposalCard } from '../components/ProposalCard';
import { ToolRunCard } from '../components/ToolRunCard';
import { ConfirmDialog, Empty, IconButton, useToast } from '../components/ui';
import { api, streamEvents } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useInvestmentProfile, useProposals } from '../lib/investments';
import type { AssistantEvent, ChatMessage, ConversationSummary, InvestmentProposal } from '../lib/types';

interface ToolActivity {
  id: string;
  title: string;
  status: 'running' | 'done' | 'error';
}

interface LiveMessage extends ChatMessage {
  live?: boolean;
  activity?: ToolActivity[];
  error?: string;
}

const SUGGESTIONS = [
  {
    icon: TrendingUp,
    title: 'Monthly Performance',
    prompt: 'How am I doing this month? Give me the headline and the three things that matter most.',
  },
  {
    icon: Wallet,
    title: 'Spending Breakdown',
    prompt: "What's eating my money? Break down my biggest spending categories and merchants.",
  },
  {
    icon: Percent,
    title: 'Savings Accelerator',
    prompt: 'How could I free up an extra ₦100,000 a month? Be specific about what to cut.',
  },
  {
    icon: Repeat,
    title: 'Subscriptions Audit',
    prompt: 'Review my recurring payments and subscriptions. Which ones should I reconsider?',
  },
  {
    icon: Activity,
    title: 'Financial Health Diagnostic',
    prompt: 'Explain my financial health score and what would raise it the fastest.',
  },
  {
    icon: Receipt,
    title: 'Bank Charges Leakage',
    prompt: 'How much am I paying in bank charges and levies, and how can I reduce them?',
  },
  {
    icon: PiggyBank,
    title: 'Surplus & Wealth Engine',
    prompt: 'Calculate my safe investable surplus and recommend SEC-regulated mutual funds or treasury bills.',
  },
];

function useConversations() {
  return useQuery({
    queryKey: ['assistant', 'conversations'],
    queryFn: () => api<{ conversations: ConversationSummary[] }>('/assistant/conversations').then((r) => r.conversations),
  });
}

function ConversationList({
  activeId,
  onSelect,
  onNew,
  onDelete,
}: {
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (c: ConversationSummary) => void;
}) {
  const { data = [], isLoading } = useConversations();
  const groups: [string, ConversationSummary[]][] = [];
  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 86_400_000).toDateString();
  for (const c of data) {
    const d = new Date(c.updatedAt).toDateString();
    const label = d === today ? 'Today' : d === yesterday ? 'Yesterday' : new Date(c.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const last = groups[groups.length - 1];
    if (last && last[0] === label) last[1].push(c);
    else groups.push([label, [c]]);
  }
  return (
    <div className="flex h-full flex-col">
      <div className="p-3">
        <button
          onClick={onNew}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand text-on-brand px-3 py-2.5 text-sm font-semibold shadow-xs transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          <MessageSquarePlus className="size-4" /> New Conversation
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {isLoading ? (
          <Loader2 className="mx-auto mt-6 size-4 animate-spin text-muted" />
        ) : data.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-muted">Your past financial discussions will appear here.</p>
        ) : (
          groups.map(([label, items]) => (
            <div key={label} className="mb-4">
              <p className="px-3 pb-1.5 text-[10px] font-bold tracking-wider text-muted uppercase">{label}</p>
              {items.map((c) => (
                <div
                  key={c.id}
                  className={clsx(
                    'group flex items-center rounded-xl transition-all',
                    c.id === activeId ? 'bg-primary/10 text-primary font-semibold shadow-2xs ring-1 ring-primary/20' : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
                  )}
                >
                  <button onClick={() => onSelect(c.id)} className="min-w-0 flex-1 truncate px-3 py-2 text-left text-xs">
                    {c.title}
                  </button>
                  <IconButton label={`Delete "${c.title}"`} className="mr-1 size-7 opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => onDelete(c)}>
                    <Trash2 className="size-3.5" />
                  </IconButton>
                </div>
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function ToolChips({ activity }: { activity: ToolActivity[] }) {
  if (!activity.length) return null;
  return (
    <div className="mb-3 space-y-1.5">
      {activity.map((a) => (
        <ToolRunCard
          key={a.id}
          label={a.title}
          status={a.status}
        />
      ))}
    </div>
  );
}

function Bubble({ m }: { m: LiveMessage }) {
  if (m.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-xs bg-brand text-on-primary px-4 py-3 text-sm font-medium shadow-xs whitespace-pre-wrap">
          {m.text}
        </div>
      </div>
    );
  }
  const activity = m.activity ?? m.tools.map((t, i) => ({ id: String(i), title: t, status: 'done' as const }));
  const thinking = m.live && !m.text && !activity.some((a) => a.status === 'running');
  return (
    <div className="flex gap-3">
      <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-surface-raised border border-brand/20 text-brand shadow-xs">
        <Sparkles className="size-4" />
      </div>
      <div className="min-w-0 flex-1 rounded-2xl rounded-tl-xs border border-line bg-surface p-4 shadow-xs">
        <ToolChips activity={activity} />
        {thinking && (
          <div className="flex items-center gap-2 text-xs text-ink-3">
            <Loader2 className="size-3.5 animate-spin text-brand" />
            <span>Analyzing financial data across accounts…</span>
          </div>
        )}
        {m.text && (
          <div className={clsx('prose prose-sm max-w-none text-ink leading-relaxed', m.live && 'caret')}>
            <Markdown remarkPlugins={[remarkGfm]}>{m.text}</Markdown>
          </div>
        )}
        {m.error && (
          <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-critical">
            <TriangleAlert className="size-4" /> {m.error}
          </p>
        )}
      </div>
    </div>
  );
}

export function Assistant() {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [conversationId, setConversationId] = useState<string | null>(params.get('c'));
  const [messages, setMessages] = useState<LiveMessage[]>([]);
  const [input, setInput] = useState(params.get('prompt') ?? '');
  const [busy, setBusy] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [deleting, setDeleting] = useState<ConversationSummary | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);

  const status = useQuery({
    queryKey: ['assistant', 'status'],
    queryFn: () => api<{ enabled: boolean; provider: { id: string; label: string; streaming: boolean } | null }>('/assistant/status'),
    staleTime: 300_000,
  });

  const proposalsQuery = useProposals();
  const profileQuery = useInvestmentProfile();
  const [selectedProposal, setSelectedProposal] = useState<InvestmentProposal | null>(null);

  const pendingProposals = (proposalsQuery.data ?? []).filter(
    (p) => p.status === 'PENDING' || p.status === 'APPROVED_AWAITING_FUNDS' || p.status === 'PARTIALLY_FUNDED',
  );

  useEffect(() => {
    if (!conversationId || busy) return;
    let cancelled = false;
    api<{ messages: ChatMessage[] }>(`/assistant/conversations/${conversationId}`)
      .then((c) => !cancelled && setMessages(c.messages))
      .catch(() => {
        if (cancelled) return;
        setConversationId(null);
        setMessages([]);
      });
    return () => {
      cancelled = true;
    };
  }, [conversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (messages.length) bottom.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  useEffect(() => {
    const next = new URLSearchParams(params);
    if (conversationId) next.set('c', conversationId);
    else next.delete('c');
    next.delete('prompt');
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
  }, [conversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateLast = (fn: (m: LiveMessage) => LiveMessage) => setMessages((ms) => [...ms.slice(0, -1), fn(ms[ms.length - 1]!)]);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || busy) return;
      setInput('');
      setBusy(true);
      setMessages((ms) => [...ms, { role: 'user', text: message, tools: [] }, { role: 'assistant', text: '', tools: [], live: true, activity: [] }]);
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        await streamEvents<AssistantEvent>(
          '/assistant/chat',
          { conversationId: conversationId ?? undefined, message },
          (e) => {
            if (e.type === 'start') setConversationId(e.conversationId);
            else if (e.type === 'text') updateLast((m) => ({ ...m, text: m.text + e.delta }));
            else if (e.type === 'tool')
              updateLast((m) => {
                const activity = m.activity ?? [];
                const exists = activity.some((a) => a.id === e.id);
                return { ...m, activity: exists ? activity.map((a) => (a.id === e.id ? { ...a, status: e.status } : a)) : [...activity, { id: e.id, title: e.title, status: e.status }] };
              });
            else if (e.type === 'error') updateLast((m) => ({ ...m, error: e.message }));
          },
          controller.signal,
        );
      } catch (err) {
        if (!controller.signal.aborted) updateLast((m) => ({ ...m, error: err instanceof Error ? err.message : 'Something went wrong.' }));
      } finally {
        updateLast((m) => ({ ...m, live: false }));
        setBusy(false);
        abortRef.current = null;
        void qc.invalidateQueries({ queryKey: ['assistant', 'conversations'] });
        textarea.current?.focus();
      }
    },
    [busy, conversationId, qc],
  );

  const autoSent = useRef(false);
  useEffect(() => {
    const prompt = params.get('prompt');
    if (prompt && status.data?.enabled && !autoSent.current) {
      autoSent.current = true;
      void send(prompt);
    }
  }, [status.data?.enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const newChat = () => {
    abortRef.current?.abort();
    setConversationId(null);
    setMessages([]);
    setShowHistory(false);
    textarea.current?.focus();
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(input);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    await api(`/assistant/conversations/${deleting.id}`, { method: 'DELETE' });
    if (deleting.id === conversationId) newChat();
    setDeleting(null);
    void qc.invalidateQueries({ queryKey: ['assistant', 'conversations'] });
    toast({ message: 'Conversation deleted' });
  };

  const disabled = status.data && !status.data.enabled;

  return (
    <div className="flex h-full w-full min-h-0 overflow-hidden">
      {/* Conversation history */}
      <aside className="hidden w-64 shrink-0 border-r border-line bg-surface lg:flex flex-col h-full min-h-0">
        <ConversationList activeId={conversationId} onSelect={setConversationId} onNew={newChat} onDelete={setDeleting} />
      </aside>
      {showHistory && (
        <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setShowHistory(false)}>
          <div className="animate-in h-full w-72 bg-surface" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line px-3 py-3">
              <span className="text-sm font-semibold text-ink">Conversations</span>
              <IconButton label="Close" onClick={() => setShowHistory(false)}>
                <X className="size-4" />
              </IconButton>
            </div>
            <ConversationList
              activeId={conversationId}
              onSelect={(id) => {
                setConversationId(id);
                setShowHistory(false);
              }}
              onNew={newChat}
              onDelete={setDeleting}
            />
          </div>
        </div>
      )}

      <section className="flex min-w-0 min-h-0 flex-1 flex-col h-full bg-surface/30 overflow-hidden">
        <header className="flex items-center gap-3 border-b border-line bg-surface px-4 py-3 sm:px-6 shrink-0">
          <IconButton label="Conversations" className="lg:hidden" onClick={() => setShowHistory(true)}>
            <History className="size-4" />
          </IconButton>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <div className="flex size-6 items-center justify-center rounded-lg bg-brand text-on-brand">
                <Sparkles className="size-3.5" />
              </div>
              <h1 className="text-base font-bold tracking-tight text-ink">Ledja Copilot</h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-good/10 px-2 py-0.5 text-[10px] font-semibold text-good-text">
                <span className="size-1.5 rounded-full bg-good animate-ping" /> Real-Time Intelligence
              </span>
            </div>
            <p className="truncate text-xs text-ink-3">
              Reads transactions securely in-memory. Zero third-party retention.
              {status.data?.provider && <span className="hidden sm:inline"> · Powered by {status.data.provider.label}</span>}
            </p>
          </div>
          {messages.length > 0 && (
            <IconButton label="New conversation" onClick={newChat} className="rounded-xl border border-line">
              <MessageSquarePlus className="size-4" />
            </IconButton>
          )}
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto">
          <div className="mx-auto w-full max-w-3xl px-4 py-4 sm:px-6">
            {disabled ? (
              <Empty
                icon={<Bot className="size-10 text-muted" />}
                title="Ledja Copilot is offline"
                body="Connect an AI provider or configure ANTHROPIC_API_KEY in your environment settings to unlock conversational intelligence."
              />
            ) : messages.length === 0 ? (
              <div className="py-3 sm:py-5">
                <div className="mb-5 text-center">
                  <div className="mx-auto mb-2.5 flex size-11 items-center justify-center rounded-xl bg-brand text-on-brand shadow-sm">
                    <Sparkles className="size-5" />
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-ink font-display">
                    Hello, {user?.name.split(' ')[0]} 👋
                  </h2>
                  <p className="mx-auto mt-1 max-w-md text-xs sm:text-sm text-ink-2">
                    Ask me anything about your cash flow, recurring bills, bank charges, or savings potential.
                  </p>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => {
                    const Icon = s.icon;
                    return (
                      <button
                        key={s.title}
                        onClick={() => void send(s.prompt)}
                        className="group flex flex-col justify-between rounded-xl border border-line bg-surface p-3 text-left transition-all hover:border-brand/40 hover:bg-surface-raised cursor-pointer shadow-2xs"
                      >
                        <div>
                          <div className="flex size-7 items-center justify-center rounded-lg bg-surface-raised group-hover:bg-brand-subtle text-ink-2 group-hover:text-brand transition-colors">
                            <Icon className="size-3.5" />
                          </div>
                          <p className="mt-2 text-xs font-bold text-ink group-hover:text-brand transition-colors">{s.title}</p>
                          <p className="mt-0.5 text-[11px] text-ink-3 line-clamp-2 leading-relaxed">{s.prompt}</p>
                        </div>
                        <div className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-brand opacity-0 transition-opacity group-hover:opacity-100">
                          Ask Copilot <ChevronRight className="size-3" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-6" aria-live="polite">
                {messages.map((m, i) => (
                  <Bubble key={i} m={m} />
                ))}
              </div>
            )}
            <div ref={bottom} />
          </div>
        </div>

        {pendingProposals.length > 0 && (
          <div className="border-t border-line/60 bg-surface/80 px-4 pt-3 pb-2 sm:px-6 shrink-0">
            <div className="mx-auto w-full max-w-3xl space-y-2">
              {pendingProposals.map((p) => (
                <ProposalCard
                  key={p.id}
                  variant="inline"
                  proposal={p}
                  onReview={(prop) => setSelectedProposal(prop)}
                />
              ))}
            </div>
          </div>
        )}

        <form onSubmit={onSubmit} className="border-t border-line bg-surface px-4 py-3 sm:px-6 shrink-0">
          <div className="mx-auto flex w-full max-w-3xl items-end gap-2 rounded-2xl bg-surface-raised p-2 border border-line focus-within:border-brand focus-within:ring-1 focus-within:ring-brand shadow-xs">
            <textarea
              ref={textarea}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              rows={1}
              maxLength={4000}
              disabled={!!disabled}
              placeholder={disabled ? 'Copilot unavailable' : 'Ask about your spending, recurring bills, budgets…'}
              aria-label="Message Ledja Copilot"
              className="max-h-40 min-h-9 flex-1 resize-none bg-transparent px-3 py-1.5 text-sm text-ink outline-none placeholder:text-ink-3 [field-sizing:content]"
            />
            {busy ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                aria-label="Stop generation"
                className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface text-ink shadow-2xs hover:bg-surface-raised cursor-pointer"
              >
                <Square className="size-3.5 fill-current text-ink" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() || !!disabled}
                aria-label="Send message"
                className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand text-on-brand shadow-2xs transition-transform hover:scale-105 active:scale-95 disabled:opacity-30 disabled:hover:scale-100 cursor-pointer"
              >
                <ArrowUp className="size-4" />
              </button>
            )}
          </div>
          <p className="mx-auto mt-2 max-w-3xl text-center text-[11px] text-ink-3">
            Ledja AI provides financial intelligence based on your transaction history. Always verify critical decisions.
          </p>
        </form>
      </section>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete this conversation?"
        body={`"${deleting?.title}" will be permanently removed.`}
        onConfirm={() => void remove()}
      />

      <InvestmentProposalModal
        open={!!selectedProposal}
        proposal={selectedProposal}
        onClose={() => setSelectedProposal(null)}
        walletBalance={profileQuery.data?.profile?.cachedWalletBalanceNgn ?? 0}
      />
    </div>
  );
}
