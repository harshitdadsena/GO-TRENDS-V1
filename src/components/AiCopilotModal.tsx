import React, { useState, useEffect, useRef, useMemo } from 'react';
import { DestinationEntity, TourismSeason } from '../services/destinationService';
import {
  ActiveLocation,
  formatActiveLocationLabel,
  getActiveLocationKey,
} from '../types/location';
import { MarkdownRenderer } from './MarkdownRenderer';
import {
  Sparkles,
  X,
  Send,
  Bot,
  User,
  Copy,
  Check,
  ArrowRight,
  Trash2,
  RotateCcw,
  Square,
  AlertCircle,
  Radio,
  Database,
  Cpu,
  WifiOff,
} from 'lucide-react';

interface GroundingSource {
  label: string;
  type: 'live' | 'cached' | 'historical' | 'catalog' | 'model' | 'unavailable';
  timestamp?: string;
}

interface AiCopilotModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeLocation: ActiveLocation;
  catalogDestination: DestinationEntity | null;
  selectedSeason?: TourismSeason;
  initialPrompt?: string;
  onConsumeInitialPrompt?: () => void;
}

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  source?: string;
  sources?: GroundingSource[];
  isError?: boolean;
  failedPrompt?: string;
}

const STORAGE_KEY = 'gotrends_copilot_history_v1';
const MAX_SAVED_MESSAGES = 40;
const CLIENT_TIMEOUT_MS = 28_000;

function loadSavedMessages(): Message[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m: any) =>
          m &&
          typeof m.id === 'string' &&
          (m.sender === 'user' || m.sender === 'assistant') &&
          typeof m.text === 'string' &&
          !m.isError
      )
      .slice(-MAX_SAVED_MESSAGES);
  } catch {
    return [];
  }
}

function saveMessages(messages: Message[]): void {
  try {
    const clean = messages.filter((m) => !m.isError).slice(-MAX_SAVED_MESSAGES);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export const AiCopilotModal: React.FC<AiCopilotModalProps> = ({
  isOpen,
  onClose,
  activeLocation,
  catalogDestination,
  selectedSeason = 'Spring',
  initialPrompt,
  onConsumeInitialPrompt,
}) => {
  const [messages, setMessages] = useState<Message[]>(() => loadSavedMessages());
  const [input, setInput] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingStage, setLoadingStage] = useState<string>('Fetching live weather & location data...');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const locationKey = getActiveLocationKey(activeLocation);
  const locationLabel = formatActiveLocationLabel(activeLocation);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef<boolean>(false);
  const requestEpochRef = useRef<number>(0);
  const messagesRef = useRef<Message[]>(messages);

  messagesRef.current = messages;

  // Persist non-error conversation history in localStorage
  useEffect(() => {
    saveMessages(messages);
  }, [messages]);

  // Dynamic, context-aware suggested prompts
  const suggestionChips = useMemo(() => {
    if (!catalogDestination) {
      return [
        `What is the current weather and 7-day forecast in my selected destination?`,
        `What is the best season to visit ${activeLocation.name} and what data is unavailable?`,
        `What are the current weather-related travel risks for this location?`,
        `Compare the tourism potential of my selected location with Kyoto.`,
      ];
    }
    const comparisonTarget =
      catalogDestination.id === 'kyoto' ? 'Manali' : 'Kyoto';
    return [
      `Provide a full executive tourism briefing for ${catalogDestination.name} in ${selectedSeason}.`,
      `What is the current weather and 7-day forecast impact in my selected destination?`,
      `Compare ${catalogDestination.name} and ${comparisonTarget} for ${selectedSeason} travel.`,
      `Rank the top 5 destinations for ${selectedSeason} with data provenance.`,
      `Which upcoming festivals trigger the largest modelled surge multipliers?`,
      `What are the current risks for this destination?`,
    ];
  }, [catalogDestination, activeLocation.name, selectedSeason]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  // Focus input when opened & consume initialPrompt cleanly exactly once
  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = setTimeout(() => textareaRef.current?.focus(), 80);

    if (initialPrompt && initialPrompt.trim()) {
      const promptToRun = initialPrompt.trim();
      onConsumeInitialPrompt?.();
      void handleSend(promptToRun);
    }

    return () => clearTimeout(focusTimer);
  }, [isOpen, initialPrompt]);

  // Keep scrolling smoothly to newest message
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen]);

  // Auto-cycle loading status text for clear feedback
  useEffect(() => {
    if (!isLoading) return;
    setLoadingStage('Fetching live weather & catalog data...');
    const t1 = setTimeout(() => {
      setLoadingStage('Evaluating seasonal trends & generating insights...');
    }, 1400);
    return () => clearTimeout(t1);
  }, [isLoading]);

  // Abort and invalidate any stale in-flight request when closing modal or switching destinations
  useEffect(() => {
    if (!isOpen) {
      requestEpochRef.current += 1;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      inFlightRef.current = false;
      setIsLoading(false);
    }
  }, [isOpen]);

  const prevLocationKeyRef = useRef<string>(locationKey);
  useEffect(() => {
    if (prevLocationKeyRef.current !== locationKey) {
      prevLocationKeyRef.current = locationKey;
      requestEpochRef.current += 1;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      inFlightRef.current = false;
      setIsLoading(false);
    }
  }, [locationKey]);

  // Cleanup any in-flight request on unmount
  useEffect(() => {
    return () => {
      requestEpochRef.current += 1;
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleStop = () => {
    requestEpochRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    inFlightRef.current = false;
    setIsLoading(false);
  };

  const handleClearChat = () => {
    handleStop();
    setMessages([]);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const handleSend = async (queryText?: string, isRetry = false) => {
    const textToSend = (queryText ?? input).trim();
    if (!textToSend || inFlightRef.current) return;

    // Build history from existing valid conversation turns BEFORE appending the new message
    const baseHistory = (isRetry
      ? messagesRef.current.filter((m) => !(m.isError && m.failedPrompt === textToSend))
      : messagesRef.current
    )
      .filter((m) => !m.isError && m.text.trim().length > 0)
      .slice(-16)
      .map((m) => ({
        role: m.sender === 'user' ? ('user' as const) : ('model' as const),
        text: m.text,
      }));

    if (isRetry) {
      setMessages((prev) =>
        prev.filter((m) => !(m.isError && m.failedPrompt === textToSend))
      );
    } else {
      const userMsg: Message = {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'user',
        text: textToSend,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
    }

    inFlightRef.current = true;
    setIsLoading(true);

    const myEpoch = requestEpochRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: textToSend,
          history: baseHistory,
          activeLocation: {
            id: activeLocation.id,
            name: activeLocation.name,
            admin1: activeLocation.admin1,
            district: activeLocation.district,
            country: activeLocation.country,
            latitude: activeLocation.latitude,
            longitude: activeLocation.longitude,
            source: activeLocation.source,
            catalogDestinationId: activeLocation.catalogDestinationId,
            indiaDestinationId: activeLocation.indiaDestinationId,
          },
          selectedSeason,
        }),
      });

      let data: any = null;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        data = await response.json();
      } else {
        const rawText = await response.text();
        data = { error: rawText?.slice(0, 200) || `Server returned HTTP ${response.status}` };
      }

      if (myEpoch !== requestEpochRef.current) return;

      if (!response.ok) {
        throw new Error(
          data?.error || `Request failed with status ${response.status}. Please try again.`
        );
      }

      const assistantText = typeof data?.text === 'string' ? data.text.trim() : '';
      if (!assistantText) {
        throw new Error('The AI engine returned an empty response. Please retry.');
      }

      const assistantMsg: Message = {
        id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'assistant',
        text: assistantText,
        timestamp: new Date(data.generatedAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        source: data.source || 'gemini-3.1-flash-lite',
        sources: Array.isArray(data.sources) ? data.sources : undefined,
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      if (myEpoch !== requestEpochRef.current) return;

      let errorText = 'Unable to reach the AI Copilot server. Please check your connection and try again.';
      if (err?.name === 'AbortError') {
        errorText = 'The request was cancelled or timed out. Please retry your question.';
      } else if (typeof err?.message === 'string' && err.message.trim()) {
        errorText = err.message.trim();
      }

      const errorMsg: Message = {
        id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'assistant',
        text: errorText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isError: true,
        failedPrompt: textToSend,
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      clearTimeout(timeoutId);
      if (myEpoch === requestEpochRef.current) {
        abortControllerRef.current = null;
        inFlightRef.current = false;
        setIsLoading(false);
      }
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failure in restricted iframe contexts
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const renderSourceBadge = (src: GroundingSource, idx: number) => {
    const title = src.timestamp ? `${src.label} · ${new Date(src.timestamp).toLocaleString()}` : src.label;
    if (src.type === 'live') {
      return (
        <span
          key={idx}
          title={title}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#C7F36B]/10 border border-[#C7F36B]/25 text-[#C7F36B] text-[9px] font-mono"
        >
          <Radio className="w-2.5 h-2.5" />
          {src.label}
        </span>
      );
    }
    if (src.type === 'cached') {
      return (
        <span
          key={idx}
          title={title}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/10 border border-sky-400/25 text-sky-300 text-[9px] font-mono"
        >
          <Radio className="w-2.5 h-2.5" />
          {src.label}
        </span>
      );
    }
    if (src.type === 'historical') {
      return (
        <span
          key={idx}
          title={title}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/10 border border-indigo-400/25 text-indigo-300 text-[9px] font-mono"
        >
          <Database className="w-2.5 h-2.5" />
          {src.label}
        </span>
      );
    }
    if (src.type === 'catalog') {
      return (
        <span
          key={idx}
          title={title}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#B69AE8]/10 border border-[#B69AE8]/25 text-[#C8B5EE] text-[9px] font-mono"
        >
          <Database className="w-2.5 h-2.5" />
          {src.label}
        </span>
      );
    }
    if (src.type === 'model') {
      return (
        <span
          key={idx}
          title={title}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#7655B8]/15 border border-[#7655B8]/35 text-[#B69AE8] text-[9px] font-mono"
        >
          <Cpu className="w-2.5 h-2.5" />
          {src.label}
        </span>
      );
    }
    return (
      <span
        key={idx}
        title={title}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-400/30 text-amber-300 text-[9px] font-mono"
      >
        <WifiOff className="w-2.5 h-2.5" />
        {src.label}
      </span>
    );
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 bg-black/75 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="GO TRENDS AI Copilot"
    >
      <div
        className="relative w-full sm:max-w-2xl md:max-w-3xl h-[92dvh] sm:h-[82vh] sm:max-h-[780px] rounded-t-2xl sm:rounded-2xl bg-[#251D33] border border-[rgba(182,154,232,0.28)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Wisteria-to-Lime accent top border */}
        <div className="h-1 w-full bg-gradient-to-r from-[#B69AE8] via-[#7655B8] to-[#C7F36B] shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[rgba(182,154,232,0.18)] bg-[#21182F] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#7655B8] to-[#C7F36B] p-0.5 flex items-center justify-center shadow shrink-0">
              <div className="w-full h-full rounded-[6px] bg-[#1E172B] flex items-center justify-center text-[#C7F36B]">
                <Sparkles className="w-4 h-4" />
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-[#F3F1FA]">GO TRENDS AI Copilot</h3>
                <span className="text-[10px] font-mono text-[#C7F36B] bg-[#C7F36B]/15 px-2 py-0.5 rounded border border-[#C7F36B]/30 font-bold">
                  Live Grounded
                </span>
              </div>
              <p className="text-[11px] text-[#9A92B0] truncate">
                Context: <span className="text-[#E6E0F5] font-medium">{locationLabel}</span> · {selectedSeason}
                {!catalogDestination ? ' · Geocoded (External)' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                onClick={handleClearChat}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] text-[#BCB5CE] hover:text-[#F3F1FA] hover:bg-[#342749] transition-colors"
                title="Clear conversation history"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#8E87A2] hover:text-[#F3F1FA] hover:bg-[#342749] transition-colors"
              title="Close (Esc)"
              aria-label="Close AI Copilot"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Message Flow */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4 bg-[#251D33]">
          {/* Dynamic Welcome / Empty State */}
          {messages.length === 0 && (
            <div className="rounded-xl bg-[#2B203D]/80 border border-[rgba(182,154,232,0.2)] p-4 sm:p-5 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-[#7655B8]/25 border border-[#B69AE8]/30 flex items-center justify-center text-[#C7F36B] shrink-0">
                  <Bot className="w-3.5 h-3.5" />
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-[#F3F1FA]">
                    Tourism Intelligence Analyst Ready
                  </p>
                  <p className="text-xs text-[#C7C0DA] leading-relaxed">
                    Ask about live <span className="text-[#C7F36B]">Open-Meteo weather &amp; 7-day forecasts</span>, destination comparisons, seasonal suitability, festival demand surges, or Trend Score drivers for all 12 tracked hubs.
                  </p>
                  <p className="text-[11px] text-[#9A92B0]">
                    Active focus: <strong className="text-[#F3F1FA]">{locationLabel}</strong>{' '}
                    {catalogDestination
                      ? `(${catalogDestination.primaryCategory} · Rank #${catalogDestination.rank} · ${selectedSeason})`
                      : `(${activeLocation.latitude.toFixed(3)}°, ${activeLocation.longitude.toFixed(3)}° · External geocoded location · ${selectedSeason})`}
                    . I remember follow-up questions throughout the conversation.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                {suggestionChips.slice(0, 4).map((chip, idx) => (
                  <button
                    key={idx}
                    onClick={() => void handleSend(chip)}
                    disabled={isLoading}
                    className="text-left text-[11px] text-[#DDD6EE] hover:text-[#C7F36B] bg-[#21182F] border border-[rgba(182,154,232,0.2)] hover:border-[#C7F36B]/45 px-3 py-2.5 rounded-lg transition-colors flex items-center justify-between gap-2"
                  >
                    <span className="leading-snug">{chip}</span>
                    <ArrowRight className="w-3 h-3 shrink-0 opacity-60" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => {
            const isUser = m.sender === 'user';

            if (m.isError) {
              return (
                <div key={m.id} className="flex gap-2.5 sm:gap-3 justify-start">
                  <div className="w-7 h-7 rounded-lg bg-red-500/15 border border-red-400/30 flex items-center justify-center text-red-300 shrink-0 mt-0.5">
                    <AlertCircle className="w-3.5 h-3.5" />
                  </div>
                  <div className="rounded-xl rounded-tl-none p-3.5 text-xs bg-[#321B2E] border border-red-400/35 text-red-100 max-w-[90%] sm:max-w-[85%] space-y-2">
                    <p className="font-medium leading-relaxed">{m.text}</p>
                    <div className="flex items-center justify-between gap-4 pt-1.5 border-t border-red-400/20 text-[10px] text-red-200/75">
                      <span>{m.timestamp}</span>
                      {m.failedPrompt && (
                        <button
                          onClick={() => void handleSend(m.failedPrompt, true)}
                          disabled={isLoading}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-500/20 hover:bg-red-500/35 text-red-100 font-semibold transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Retry
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={m.id}
                className={`flex gap-2.5 sm:gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="w-7 h-7 rounded-lg bg-[#7655B8]/25 border border-[#B69AE8]/30 flex items-center justify-center text-[#C7F36B] shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                )}

                <div
                  className={`relative rounded-xl px-3.5 sm:px-4 py-3 text-xs leading-relaxed max-w-[90%] sm:max-w-[86%] ${
                    isUser
                      ? 'bg-[#7655B8] text-white rounded-tr-none shadow-md'
                      : 'bg-[#2B203D] border border-[rgba(182,154,232,0.22)] text-[#F3F1FA] rounded-tl-none shadow-sm'
                  }`}
                >
                  {isUser ? (
                    <div className="whitespace-pre-wrap break-words font-sans">{m.text}</div>
                  ) : (
                    <MarkdownRenderer content={m.text} />
                  )}

                  {!isUser && m.sources && m.sources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-2.5 pt-2 border-t border-white/10">
                      {m.sources.map((src, idx) => renderSourceBadge(src, idx))}
                    </div>
                  )}

                  <div
                    className={`flex items-center justify-between gap-4 mt-2 pt-1.5 ${
                      !isUser && m.sources?.length ? '' : 'border-t border-white/10'
                    } text-[10px] ${isUser ? 'text-purple-100/80' : 'text-[#8E87A2]'}`}
                  >
                    <span>{m.timestamp}</span>
                    {!isUser && (
                      <button
                        onClick={() => void handleCopy(m.id, m.text)}
                        className="flex items-center gap-1 hover:text-[#C7F36B] transition-colors"
                      >
                        {copiedId === m.id ? (
                          <>
                            <Check className="w-3 h-3 text-[#C7F36B]" />
                            <span className="text-[#C7F36B]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {isUser && (
                  <div className="w-7 h-7 rounded-lg bg-[#3A2E50] flex items-center justify-center text-[#F3F1FA] shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            );
          })}

          {isLoading && (
            <div className="flex gap-2.5 sm:gap-3 justify-start items-start">
              <div className="w-7 h-7 rounded-lg bg-[#7655B8]/25 border border-[#B69AE8]/30 flex items-center justify-center text-[#C7F36B] shrink-0">
                <Bot className="w-3.5 h-3.5" />
              </div>
              <div className="px-4 py-3 rounded-xl rounded-tl-none bg-[#2B203D] border border-[rgba(182,154,232,0.22)] text-xs text-[#C7C0DA] flex items-center gap-3">
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B] animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#B69AE8] animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B] animate-bounce" />
                </span>
                <span>{loadingStage}</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Horizontal Suggested Prompts Strip (shown once chat has started) */}
        {messages.length > 0 && (
          <div className="px-4 sm:px-6 py-2 bg-[#21182F] border-t border-[rgba(182,154,232,0.15)] flex items-center gap-2 overflow-x-auto shrink-0">
            {suggestionChips.map((chip, idx) => (
              <button
                key={idx}
                onClick={() => void handleSend(chip)}
                disabled={isLoading}
                className="text-[11px] text-[#BCB5CE] hover:text-[#C7F36B] disabled:opacity-40 bg-[#2B203D] border border-[rgba(182,154,232,0.2)] hover:border-[#C7F36B]/40 px-2.5 py-1 rounded-md whitespace-nowrap transition-colors flex items-center gap-1 shrink-0"
              >
                <span>{chip}</span>
                <ArrowRight className="w-2.5 h-2.5 opacity-60" />
              </button>
            ))}
          </div>
        )}

        {/* Input Bar */}
        <div className="p-3 sm:p-4 bg-[#21182F] border-t border-[rgba(182,154,232,0.18)] shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="flex items-end gap-2"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={2000}
              placeholder={`Ask about ${activeLocation.name}, compare destinations, or check live weather...`}
              className="flex-1 resize-none max-h-28 bg-[#1A1426] border border-[rgba(182,154,232,0.25)] focus:border-[#C7F36B] text-xs text-[#F3F1FA] placeholder-[#8E87A2] rounded-xl px-3.5 py-2.5 outline-none transition-colors leading-relaxed"
            />
            {isLoading ? (
              <button
                type="button"
                onClick={handleStop}
                className="p-2.5 rounded-xl bg-[#3A2E50] border border-[rgba(182,154,232,0.35)] text-[#F3F1FA] hover:bg-[#4A3B66] transition-colors flex items-center justify-center shrink-0"
                title="Stop generating"
                aria-label="Stop generating"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="p-2.5 rounded-xl bg-gradient-to-r from-[#7655B8] to-[#C7F36B] text-[#111018] font-bold hover:opacity-90 disabled:opacity-40 transition-opacity flex items-center justify-center shrink-0 shadow"
                title="Send message (Enter)"
                aria-label="Send message"
              >
                <Send className="w-4 h-4 text-[#111018]" />
              </button>
            )}
          </form>
          <p className="text-[10px] text-[#7D7593] mt-1.5 px-1 hidden sm:block">
            Press Enter to send · Shift+Enter for new line · Live weather via Open-Meteo; demand benchmarks from GO TRENDS catalog.
          </p>
        </div>
      </div>
    </div>
  );
};
