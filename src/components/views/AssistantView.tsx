import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Mic,
  NotebookPen,
  Pencil,
  Plus,
  Send,
  ShieldAlert,
  Square,
  Trash2,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AIConversation,
  AIMessage,
  NoteItem,
  WorkspacePayload,
} from '../../types/crewlife';
import { authFetch } from '../../lib/firebase';
import { EmptyState } from '../ui/FeedbackStates';
import { ConfirmDialog, Modal } from '../ui/Modal';

interface AssistantViewProps {
  workspace: WorkspacePayload;
  onRefreshWorkspace: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type NoteCategory = NoteItem['category'];
type VoiceName = 'Kore' | 'Zephyr';

const SUGGESTED_PROMPTS = [
  'How did my spending look this month, briefly?',
  'Save a note: follow up on my layover allowance next Monday.',
  'I spent 45 euros on dinner in Paris yesterday.',
  'Am I on track with my current budgets?',
  'Estimate my end-of-month balance and state your assumptions.',
];

const NOTE_CATEGORIES: Array<{ value: NoteCategory; label: string }> = [
  { value: 'general', label: 'General' },
  { value: 'finance', label: 'Finance' },
  { value: 'travel', label: 'Travel' },
  { value: 'duty', label: 'Duty' },
  { value: 'reminder', label: 'Reminder' },
];

const MAX_RECORD_SECONDS = 60;

function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatNoteDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function AssistantView({
  workspace,
  onRefreshWorkspace,
  onNotify,
}: AssistantViewProps) {
  const [activeTab, setActiveTab] = useState<'chat' | 'notes'>('chat');

  // Chat state
  const [conversations, setConversations] = useState<AIConversation[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [input, setInput] = useState('');
  const [inputFromVoice, setInputFromVoice] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Voice playback (TTS) state
  const [voice, setVoice] = useState<VoiceName>('Kore');
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<number | null>(null);
  const [loadingSpeechId, setLoadingSpeechId] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());

  // Voice recording (STT) state
  const [recordingTarget, setRecordingTarget] = useState<'chat' | 'note' | null>(null);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const cancelRecordingRef = useRef(false);

  // Notes state
  const [notesFilter, setNotesFilter] = useState<'all' | NoteCategory>('all');
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteCategory, setNoteCategory] = useState<NoteCategory>('general');
  const [noteSource, setNoteSource] = useState<NoteItem['source']>('text');
  const [savingNote, setSavingNote] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<NoteItem | null>(null);
  const [deletingNote, setDeletingNote] = useState(false);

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
    return () => {
      stopAudioPlayback();
      cleanupRecorderStream();
    };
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
    if (activeTab === 'chat') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, loading, activeTab]);

  const stopAudioPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setSpeakingMsgId(null);
  };

  const cleanupRecorderStream = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
    chunksRef.current = [];
  };

  const speakMessage = async (msg: AIMessage) => {
    if (speakingMsgId === msg.id) {
      stopAudioPlayback();
      return;
    }
    stopAudioPlayback();
    setError(null);

    const cacheKey = `${msg.id}:${voice}`;
    const cached = audioCacheRef.current.get(cacheKey);
    const playBase64 = async (audioBase64: string) => {
      const audio = new Audio(`data:audio/wav;base64,${audioBase64}`);
      audioRef.current = audio;
      setSpeakingMsgId(msg.id);
      audio.onended = () => {
        setSpeakingMsgId(null);
        audioRef.current = null;
      };
      audio.onerror = () => {
        setSpeakingMsgId(null);
        audioRef.current = null;
        onNotify('Could not play that audio clip.', 'error');
      };
      await audio.play();
    };

    try {
      if (cached) {
        await playBase64(cached);
        return;
      }
      setLoadingSpeechId(msg.id);
      const res = await authFetch('/api/ai/speak', {
        method: 'POST',
        body: JSON.stringify({
          text: msg.content.slice(0, 1500),
          voice,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Voice playback is unavailable right now.');
      if (!data.audioBase64) throw new Error('No audio returned.');
      audioCacheRef.current.set(cacheKey, data.audioBase64);
      await playBase64(data.audioBase64);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to speak this reply.', 'error');
    } finally {
      setLoadingSpeechId(null);
    }
  };

  const startRecording = async (target: 'chat' | 'note') => {
    if (recordingTarget || transcribing) return;
    setError(null);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onNotify('Voice recording is not supported in this browser.', 'error');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      cancelRecordingRef.current = false;
      chunksRef.current = [];

      const preferredMime = pickRecorderMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const wasCancelled = cancelRecordingRef.current;
        const mimeType = recorder.mimeType || preferredMime || 'audio/webm';
        const blobs = [...chunksRef.current];
        cleanupRecorderStream();
        setRecordingTarget(null);
        setRecordSeconds(0);

        if (wasCancelled || blobs.length === 0) return;

        const audioBlob = new Blob(blobs, { type: mimeType });
        if (audioBlob.size < 256) {
          onNotify('Recording was too short. Please try again.', 'error');
          return;
        }

        setTranscribing(true);
        try {
          const base64 = await blobToBase64(audioBlob);
          const res = await authFetch('/api/ai/transcribe', {
            method: 'POST',
            body: JSON.stringify({
              audioBase64: base64,
              mimeType,
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Could not transcribe audio.');
          const transcript = String(data.transcript || '').trim();
          if (!transcript) {
            onNotify('I didn’t catch any clear words. Please try again closer to the mic.', 'error');
            return;
          }

          if (target === 'note') {
            setNoteContent((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
            if (!noteTitle.trim()) {
              setNoteTitle(transcript.split(/\s+/).slice(0, 6).join(' '));
            }
            setNoteSource('voice');
            onNotify('Voice note transcribed and ready to review.');
          } else {
            setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
            setInputFromVoice(true);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Transcription failed.';
          setError(msg);
          onNotify(msg, 'error');
        } finally {
          setTranscribing(false);
        }
      };

      recorderRef.current = recorder;
      setRecordingTarget(target);
      setRecordSeconds(0);
      recorder.start();

      timerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORD_SECONDS && recorderRef.current?.state === 'recording') {
            recorderRef.current.stop();
          }
          return next;
        });
      }, 1000);
    } catch {
      cleanupRecorderStream();
      setRecordingTarget(null);
      onNotify('Microphone access was blocked. Please allow microphone permission and try again.', 'error');
    }
  };

  const stopRecording = (cancel = false) => {
    cancelRecordingRef.current = cancel;
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    } else {
      cleanupRecorderStream();
      setRecordingTarget(null);
      setRecordSeconds(0);
    }
  };

  const startNewChat = async () => {
    try {
      stopAudioPlayback();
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
        setActiveTab('chat');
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
    setInputFromVoice(false);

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

      if (autoSpeak && data.assistantMessage) {
        void speakMessage(data.assistantMessage as AIMessage);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const openNewNoteModal = (prefillContent = '', prefillSource: NoteItem['source'] = 'text') => {
    setEditingNote(null);
    const suggestedTitle = prefillContent
      ? prefillContent.trim().split(/\s+/).slice(0, 6).join(' ')
      : '';
    setNoteTitle(suggestedTitle);
    setNoteContent(prefillContent);
    setNoteCategory('general');
    setNoteSource(prefillSource);
    setNoteModalOpen(true);
  };

  const openEditNoteModal = (note: NoteItem) => {
    setEditingNote(note);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setNoteCategory(note.category);
    setNoteSource(note.source);
    setNoteModalOpen(true);
  };

  const saveDraftAsVoiceNote = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    openNewNoteModal(trimmed, 'voice');
    setInput('');
    setInputFromVoice(false);
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) {
      onNotify('Please add both a title and note text.', 'error');
      return;
    }
    setSavingNote(true);
    try {
      const endpoint = editingNote ? `/api/notes/${editingNote.id}` : '/api/notes';
      const method = editingNote ? 'PATCH' : 'POST';
      const res = await authFetch(endpoint, {
        method,
        body: JSON.stringify({
          title: noteTitle.trim(),
          content: noteContent.trim(),
          category: noteCategory,
          source: noteSource,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save note.');
      await onRefreshWorkspace();
      setNoteModalOpen(false);
      setActiveTab('notes');
      onNotify(editingNote ? 'Note updated.' : 'Note saved to your CrewLife notes.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save note.', 'error');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async () => {
    if (!deleteTarget) return;
    setDeletingNote(true);
    try {
      const res = await authFetch(`/api/notes/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not delete note.');
      }
      await onRefreshWorkspace();
      setDeleteTarget(null);
      onNotify('Note deleted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete note.', 'error');
    } finally {
      setDeletingNote(false);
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
      const actionType = msg.proposedAction?.type;
      onNotify(
        actionType === 'save_note'
          ? 'Note confirmed and stored in Saved Notes.'
          : 'Action confirmed and saved to your records.',
      );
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

  const filteredNotes = workspace.notes.filter((n) =>
    notesFilter === 'all' ? true : n.category === notesFilter,
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F1FC]">
            CrewLife AI
          </h1>
          <p className="mt-1 text-sm text-[#B9B1C9]">
            Speak or type naturally. Grounded in your {workspace.user.preferredCurrency} records, never guesses, and always asks before saving.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Voice Controls */}
          <label className="inline-flex items-center gap-2 cl-glass rounded-xl px-3 py-2 text-xs text-[#F5F1FC] cursor-pointer">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              className="accent-[#9A60EC]"
            />
            Auto-speak replies
          </label>
          <select
            aria-label="Assistant voice"
            value={voice}
            onChange={(e) => {
              stopAudioPlayback();
              setVoice(e.target.value as VoiceName);
            }}
            className="cl-input px-3 py-2 text-xs"
          >
            <option value="Kore">Voice: Kore</option>
            <option value="Zephyr">Voice: Zephyr</option>
          </select>
          <button
            type="button"
            onClick={() => openNewNoteModal('', 'text')}
            className="cl-btn-secondary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#F9D8A1]" />
            New note
          </button>
          <button
            type="button"
            onClick={startNewChat}
            className="cl-btn-secondary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4 text-[#9A60EC]" />
            New chat
          </button>
        </div>
      </div>

      {/* Mode Switch Tabs */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div
          role="tablist"
          aria-label="CrewLife AI workspace"
          className="inline-flex rounded-xl bg-[#171226] border border-[#342A4D] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'chat'}
            onClick={() => setActiveTab('chat')}
            className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'chat'
                ? 'bg-[#27154F] text-[#F5F1FC]'
                : 'text-[#B9B1C9] hover:text-[#F5F1FC]'
            }`}
          >
            Assistant
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'notes'}
            onClick={() => setActiveTab('notes')}
            className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer inline-flex items-center gap-2 ${
              activeTab === 'notes'
                ? 'bg-[#27154F] text-[#F5F1FC]'
                : 'text-[#B9B1C9] hover:text-[#F5F1FC]'
            }`}
          >
            <NotebookPen className="w-3.5 h-3.5 text-[#F9D8A1]" />
            Saved Notes
            <span className="font-mono-num text-xs text-[#B9B1C9]">
              ({workspace.notes.length})
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#B9B1C9]">
          <ShieldAlert className="w-4 h-4 text-[#F9D8A1] shrink-0" />
          <span>Educational assistant, not a licensed financial adviser. Estimates are clearly noted.</span>
        </div>
      </div>

      {activeTab === 'chat' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[540px]">
          {/* Private Conversation History */}
          <aside className="lg:col-span-3 cl-glass rounded-2xl p-4 flex flex-col max-h-[600px]">
            <p className="text-xs font-medium text-[#B9B1C9] mb-3">Private chat history</p>
            {conversations.length === 0 ? (
              <p className="text-xs text-[#B9B1C9]/70 py-4">
                Your conversations stay private here and can be deleted anytime.
              </p>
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
                    icon={<Mic className="w-7 h-7" />}
                    title="At your service—speak or type a request"
                    description="Check your spending, dictate a quick note to keep, or prepare an entry for review before saving."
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

                    {msg.role === 'assistant' && (
                      <div className="mt-1.5 flex items-center gap-3 text-xs text-[#B9B1C9]">
                        <button
                          type="button"
                          onClick={() => speakMessage(msg)}
                          disabled={loadingSpeechId === msg.id}
                          className="inline-flex items-center gap-1.5 hover:text-[#F5F1FC] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {loadingSpeechId === msg.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9A60EC]" />
                          ) : speakingMsgId === msg.id ? (
                            <Square className="w-3 h-3 text-[#F9D8A1] fill-[#F9D8A1]" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5 text-[#9A60EC]" />
                          )}
                          {loadingSpeechId === msg.id
                            ? 'Preparing voice…'
                            : speakingMsgId === msg.id
                              ? 'Stop audio'
                              : 'Listen'}
                        </button>
                      </div>
                    )}

                    {/* Confirmation Card for Proposed Action */}
                    {msg.proposedAction && (
                      <div className="mt-2.5 w-full max-w-md rounded-2xl border border-[#9A60EC]/50 bg-[#171226] p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#F9D8A1]">
                            {msg.proposedAction.type === 'save_note'
                              ? 'Proposed note · Confirmation required'
                              : 'Proposed action · Confirmation required'}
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
                              <div key={k} className={k === 'content' || k === 'notes' ? 'col-span-2' : ''}>
                                <dt className="text-[#B9B1C9] capitalize">
                                  {k.replace(/([A-Z])/g, ' $1')}
                                </dt>
                                <dd className="text-[#F5F1FC] font-mono-num whitespace-pre-wrap break-words">
                                  {String(v)}
                                </dd>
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
                <div className="text-xs text-[#B9B1C9] italic">
                  Checking your records now…
                </div>
              )}
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#F07183]/45 bg-[#F07183]/10 px-4 py-2.5 text-xs text-[#F5F1FC]"
                >
                  {error}
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Voice transcript quick-save bar */}
            {inputFromVoice && input.trim() && !recordingTarget && (
              <div className="px-4 py-2 border-t border-[#342A4D] bg-[#211A35]/70 flex items-center justify-between gap-2 text-xs text-[#B9B1C9]">
                <span>Voice note transcribed. Send to the assistant or save directly to Notes.</span>
                <button
                  type="button"
                  onClick={saveDraftAsVoiceNote}
                  className="text-[#F9D8A1] hover:underline font-medium shrink-0 cursor-pointer"
                >
                  Save as voice note
                </button>
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="p-4 border-t border-[#342A4D] flex items-center gap-2.5"
            >
              {recordingTarget === 'chat' ? (
                <div className="flex-1 flex items-center justify-between gap-3 rounded-xl bg-[#27154F]/70 border border-[#9A60EC]/60 px-3.5 py-2">
                  <span className="text-xs sm:text-sm text-[#F5F1FC] font-mono-num">
                    Recording · {formatTimer(recordSeconds)} / 1:00
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => stopRecording(true)}
                      aria-label="Cancel recording"
                      className="cl-btn-secondary px-2.5 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => stopRecording(false)}
                      className="cl-btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      Stop &amp; transcribe
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => startRecording('chat')}
                    disabled={loading || transcribing || recordingTarget !== null}
                    aria-label="Record voice message or note"
                    title="Record voice note or question"
                    className="cl-btn-secondary p-2.5 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {transcribing ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#9A60EC]" />
                    ) : (
                      <Mic className="w-4 h-4 text-[#9A60EC]" />
                    )}
                  </button>
                  <input
                    aria-label="Ask CrewLife AI"
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      if (!e.target.value.trim()) setInputFromVoice(false);
                    }}
                    placeholder={
                      transcribing
                        ? 'Transcribing your voice note…'
                        : 'Speak or type—ask a question or say "Save a note: …"'
                    }
                    className="cl-input flex-1 px-3.5 py-2.5 text-sm"
                    disabled={loading || transcribing}
                  />
                  <button
                    type="submit"
                    disabled={loading || transcribing || !input.trim()}
                    aria-label="Send message"
                    className="cl-btn-primary px-4 py-2.5 inline-flex items-center gap-1.5 text-sm cursor-pointer shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    Send
                  </button>
                </>
              )}
            </form>
          </div>
        </div>
      ) : (
        /* Saved Notes Tab */
        <section className="cl-glass rounded-2xl p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['all', ...NOTE_CATEGORIES.map((c) => c.value)] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNotesFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                    notesFilter === cat
                      ? 'bg-[#27154F] text-[#F5F1FC] border border-[#9A60EC]/50'
                      : 'text-[#B9B1C9] border border-[#342A4D] hover:text-[#F5F1FC] hover:bg-[#211A35]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => openNewNoteModal('', 'voice')}
              className="cl-btn-primary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer self-start"
            >
              <Mic className="w-4 h-4" />
              Take voice note
            </button>
          </div>

          {filteredNotes.length === 0 ? (
            <EmptyState
              icon={<NotebookPen className="w-7 h-7" />}
              title={notesFilter === 'all' ? 'No notes saved yet' : `No ${notesFilter} notes yet`}
              description="Dictate a quick voice note between sectors, ask CrewLife AI to save one, or write a typed reminder."
              action={
                <button
                  type="button"
                  onClick={() => openNewNoteModal('', 'text')}
                  className="cl-btn-primary px-4 py-2 text-sm cursor-pointer"
                >
                  Add your first note
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredNotes.map((note) => (
                <article
                  key={note.id}
                  className="rounded-2xl bg-[#171226]/90 border border-[#342A4D] p-4 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[#F5F1FC] leading-snug">
                      {note.title}
                    </h2>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditNoteModal(note)}
                        aria-label={`Edit note ${note.title}`}
                        className="p-1.5 rounded-lg text-[#B9B1C9] hover:text-[#F5F1FC] hover:bg-[#342A4D]/50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(note)}
                        aria-label={`Delete note ${note.title}`}
                        className="p-1.5 rounded-lg text-[#B9B1C9] hover:text-[#F07183] hover:bg-[#342A4D]/50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-[#B9B1C9] leading-relaxed whitespace-pre-wrap flex-1">
                    {note.content}
                  </p>
                  <div className="pt-2 border-t border-[#342A4D]/70 text-xs text-[#B9B1C9] capitalize">
                    {note.category} · {note.source === 'voice' ? 'Voice note' : note.source === 'ai' ? 'Saved via AI' : 'Typed'} · {formatNoteDate(note.updatedAt)}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Create / Edit Note Modal */}
      <Modal
        open={noteModalOpen}
        onClose={() => {
          if (recordingTarget === 'note') stopRecording(true);
          setNoteModalOpen(false);
        }}
        title={editingNote ? 'Edit note' : 'New note'}
        subtitle="Dictate with your microphone or type below. Notes stay strictly private to your account."
      >
        <form onSubmit={handleSaveNote} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="note-title" className="block text-xs font-medium text-[#B9B1C9] mb-1.5">
                Title
              </label>
              <input
                id="note-title"
                required
                maxLength={140}
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="e.g. Tokyo layover reminder"
                className="cl-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="note-category" className="block text-xs font-medium text-[#B9B1C9] mb-1.5">
                Category
              </label>
              <select
                id="note-category"
                value={noteCategory}
                onChange={(e) => setNoteCategory(e.target.value as NoteCategory)}
                className="cl-input w-full px-3 py-2.5 text-sm"
              >
                {NOTE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="note-content" className="text-xs font-medium text-[#B9B1C9]">
                Note details
              </label>
              {recordingTarget === 'note' ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono-num text-[#F9D8A1]">
                    {formatTimer(recordSeconds)} / 1:00
                  </span>
                  <button
                    type="button"
                    onClick={() => stopRecording(true)}
                    className="text-xs text-[#B9B1C9] hover:text-[#F5F1FC] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => stopRecording(false)}
                    className="text-xs font-medium text-[#9A60EC] hover:underline cursor-pointer"
                  >
                    Stop &amp; transcribe
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => startRecording('note')}
                  disabled={transcribing || recordingTarget !== null}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9A60EC] hover:text-[#F5F1FC] cursor-pointer disabled:opacity-50"
                >
                  {transcribing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                  {transcribing ? 'Transcribing…' : 'Dictate note'}
                </button>
              )}
            </div>
            <textarea
              id="note-content"
              required
              rows={5}
              maxLength={4000}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Write your note or click Dictate note to record…"
              className="cl-input w-full px-3.5 py-2.5 text-sm resize-y"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#342A4D]">
            <button
              type="button"
              onClick={() => {
                if (recordingTarget === 'note') stopRecording(true);
                setNoteModalOpen(false);
              }}
              className="cl-btn-secondary px-4 py-2 text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingNote || transcribing || recordingTarget === 'note'}
              className="cl-btn-primary px-4 py-2 text-sm cursor-pointer disabled:opacity-50"
            >
              {savingNote ? 'Saving…' : editingNote ? 'Save changes' : 'Save note'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteNote}
        title="Delete note"
        message={`Permanently delete "${deleteTarget?.title ?? ''}"? This cannot be undone.`}
        confirmLabel="Delete note"
        loading={deletingNote}
      />
    </div>
  );
}
