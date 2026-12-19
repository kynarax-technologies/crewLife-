import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { AIConversation, AIMessage, WorkspacePayload } from '../../types/crewlife';
import { authFetch } from '../../lib/firebase';
import { EmptyState } from '../ui/FeedbackStates';

interface AssistantViewProps {
  workspace: WorkspacePayload;
  onRefreshWorkspace: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const SUGGESTED_PROMPTS = [
  'I spent 45 euros on dinner in Paris yesterday.',
  'How much did I spend this month and which category was highest?',
  'Compare my spending this month with last month.',
  'Estimate my end-of-month balance based on my records.',
  'Help me plan a five-day personal trip to Istanbul with a budget of 3,000.',
];

export function AssistantView({ workspace, onRefreshWorkspace, onNotify }: AssistantViewProps) {
  const [conversations, setConversations] = useState<AIConversation[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadConversations = async () => {
    try {
      const res = await authFetch('/api/ai/conversations');
      if (!res.ok) return;
      const data = await res.json();
      setConversations(data.conversations || []);
      if (!activeId && data.conversations?.length > 0) {
        setActiveId(data.conversations[0].id);
      }
    } catch {
      // handled silently on init
    }
  };

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    authFetch(`/api/ai/conversations/${activeId}/messages`)
      .then((r) => r.json())
      .then((d) => setMessages(d.messages || []))
      .catch(() => setError('Unable to load conversation messages.'));
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading]);

  const startNewChat = async () => {
    try {
      const res = await authFetch('/api/ai/conversations', {
        method: 'POST',
        body: JSON.stringify({ title: 'New conversation' }),
      });
      const data = await res.json();
      if (res.ok && data.conversation) {
        setConversations((prev) => [data.conversation, ...prev]);
        setActiveId(data.conversation.id);
        setMessages([]);
        setError(null);
      }
    } catch {
      onNotify('Could not start a new conversation.', 'error');
    }
  };

  const deleteConversation = async (id: number) => {
    try {
      await authFetch(`/api/ai/conversations/${id}`, { method: 'DELETE' });
      const remaining = conversations.filter((c) => c.id !== id);
      setConversations(remaining);
      if (activeId === id) {
        setActiveId(remaining[0]?.id ?? null);
        setMessages([]);
      }
      onNotify('Conversation deleted.');
    } catch {
      onNotify('Could not delete conversation.', 'error');
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || loading) return;
    setError(null);
    setLoading(true);
    setInput('');

    try {
      let convId = activeId;
      if (!convId) {
        const createdRes = await authFetch('/api/ai/conversations', {
          method: 'POST',
          body: JSON.stringify({ title: content.slice(0, 56) }),
        });
        const createdData = await createdRes.json();
        if (!createdRes.ok) throw new Error(createdData.error || 'Could not start chat.');
        convId = createdData.conversation.id;
        setConversations((prev) => [createdData.conversation, ...prev]);
        setActiveId(convId);
      }

      const res = await authFetch(`/api/ai/conversations/${convId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ message: content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'CrewLife AI could not respond.');

      setMessages((prev) => [...prev, data.userMessage, data.assistantMessage]);
      loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmAction = async (msg: AIMessage) => {
    setConfirmingId(msg.id);
    try {
      const res = await authFetch(`/api/ai/messages/${msg.id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ action: msg.proposedAction }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save action.');
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, actionStatus: 'confirmed' } : m)),
      );
      await onRefreshWorkspace();
      onNotify('Action confirmed and saved to your records.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Confirmation failed.', 'error');
    } finally {
      setConfirmingId(null);
    }
  };

  const handleCancelAction = async (msg: AIMessage) => {
    setConfirmingId(msg.id);
    try {
      await authFetch(`/api/ai/messages/${msg.id}/cancel`, { method: 'POST' });
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, actionStatus: 'cancelled' } : m)),
      );
      onNotify('Proposed action cancelled.');
    } catch {
      onNotify('Could not cancel action.', 'error');
    } finally {
      setConfirmingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F1FC]">CrewLife AI</h1>
          <p className="mt-1 text-sm text-[#B9B1C9]">
            Grounded in your real {workspace.user.preferredCurrency} records. Every write action asks for confirmation first.
          </p>
        </div>
        <button
          type="button"
          onClick={startNewChat}
          className="cl-btn-secondary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <MessageSquarePlus className="w-4 h-4 text-[#9A60EC]" />
          New chat
        </button>
      </div>

      {/* Educational disclaimer */}
      <div className="cl-glass rounded-xl px-4 py-2.5 flex items-center gap-2.5 text-xs text-[#B9B1C9]">
        <ShieldAlert className="w-4 h-4 text-[#F9D8A1] shrink-0" />
        <span>
          CrewLife AI is an educational financial organisation assistant, not a licensed financial adviser. Forecasts are estimates only.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[540px]">
        {/* Private Conversation History */}
        <aside className="lg:col-span-3 cl-glass rounded-2xl p-4 flex flex-col max-h-[600px]">
          <p className="text-xs font-medium text-[#B9B1C9] mb-3">Private chat history</p>
          {conversations.length === 0 ? (
            <p className="text-xs text-[#B9B1C9]/70 py-4">Your conversations appear here and can be deleted anytime.</p>
          ) : (
            <div className="space-y-1.5 overflow-y-auto flex-1">
              {conversations.map((c) => (
                <div
                  key={c.id}
                  className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs ${
                    activeId === c.id
                      ? 'bg-[#27154F] text-[#F5F1FC]'
                      : 'text-[#B9B1C9] hover:bg-[#211A35]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveId(c.id)}
                    className="flex-1 text-left truncate cursor-pointer"
                  >
                    {c.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteConversation(c.id)}
                    aria-label={`Delete conversation ${c.title}`}
                    className="opacity-70 hover:opacity-100 text-[#B9B1C9] hover:text-[#F07183] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Active Chat Thread */}
        <div className="lg:col-span-9 cl-glass rounded-2xl flex flex-col h-[600px] overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col justify-center">
                <EmptyState
                  icon={<MessageSquarePlus className="w-7 h-7" />}
                  title="Ask about your finances or log an entry naturally"
                  description="Try a suggested prompt below to query your real spending or prepare a transaction for confirmation."
                />
                <div className="mt-5 flex flex-wrap gap-2 justify-center">
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      className="cl-btn-secondary px-3 py-2 text-xs text-left cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#552D9C] text-[#F5F1FC]'
                        : 'bg-[#211A35] border border-[#342A4D] text-[#F5F1FC]'
                    }`}
                  >
                    {msg.content}
                  </div>

                  {/* Confirmation Card for Proposed Action */}
                  {msg.proposedAction && (
                    <div className="mt-2.5 w-full max-w-md rounded-2xl border border-[#9A60EC]/50 bg-[#171226] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#F9D8A1]">
                          Proposed action · Confirmation required
                        </span>
                        {msg.actionStatus === 'confirmed' && (
                          <span className="inline-flex items-center gap-1 text-xs text-[#42C99A]">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Saved
                          </span>
                        )}
                        {msg.actionStatus === 'cancelled' && (
                          <span className="inline-flex items-center gap-1 text-xs text-[#B9B1C9]">
                            <XCircle className="w-3.5 h-3.5" /> Cancelled
                          </span>
                        )}
                      </div>

                      <dl className="grid grid-cols-2 gap-2 text-xs">
                        {Object.entries(msg.proposedAction)
                          .filter(([k, v]) => k !== 'type' && v !== undefined && v !== '')
                          .map(([k, v]) => (
                            <div key={k}>
                              <dt className="text-[#B9B1C9] capitalize">{k.replace(/([A-Z])/g, ' $1')}</dt>
                              <dd className="text-[#F5F1FC] font-mono-num truncate">{String(v)}</dd>
                            </div>
                          ))}
                      </dl>

                      {msg.actionStatus === 'pending' && (
                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#342A4D]">
                          <button
                            type="button"
                            disabled={confirmingId === msg.id}
                            onClick={() => handleCancelAction(msg)}
                            className="cl-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={confirmingId === msg.id}
                            onClick={() => handleConfirmAction(msg)}
                            className="cl-btn-primary px-3.5 py-1.5 text-xs cursor-pointer"
                          >
                            {confirmingId === msg.id ? 'Saving…' : 'Confirm & save'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
            {loading && (
              <div className="text-xs text-[#B9B1C9] italic">CrewLife AI is checking your records…</div>
            )}
            {error && (
              <div role="alert" className="rounded-xl border border-[#F07183]/45 bg-[#F07183]/10 px-4 py-2.5 text-xs text-[#F5F1FC]">
                {error}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-4 border-t border-[#342A4D] flex items-center gap-2.5"
          >
            <input
              aria-label="Ask CrewLife AI"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='Ask a question or try "I paid 120 QAR for groceries today"'
              className="cl-input flex-1 px-3.5 py-2.5 text-sm"
              disabled={loading}
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="cl-btn-primary px-4 py-2.5 inline-flex items-center gap-1.5 text-sm cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
