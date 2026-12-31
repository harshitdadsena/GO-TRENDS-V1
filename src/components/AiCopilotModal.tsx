import React, { useState, useEffect, useRef } from 'react';
import { DestinationEntity } from '../services/destinationService';
import { Sparkles, X, Send, Bot, User, Loader2, Copy, Check, ArrowRight } from 'lucide-react';

interface AiCopilotModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDestination: DestinationEntity;
  initialPrompt?: string;
}

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  source?: string;
}

export const AiCopilotModal: React.FC<AiCopilotModalProps> = ({
  isOpen,
  onClose,
  selectedDestination,
  initialPrompt,
}) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'init-1',
      sender: 'assistant',
      text: `### GO TRENDS Tourism Intelligence Copilot Ready

I integrate real-time Open-Meteo atmospheric telemetry, Google Trends search momentum, seasonal suitability factors, and cultural event impact projections.

**Active Target:** ${selectedDestination.name}, ${selectedDestination.country} (${selectedDestination.primaryCategory} · Rank #${selectedDestination.rank})

Select a query suggestion below or enter a customized tourism analytics question to simulate predictive visitor demand.`,
      timestamp: 'Just now',
      source: 'gemini-4-hydrogen',
    },
  ]);
  const [input, setInput] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Suggested prompts
  const suggestionChips = [
    `Analyze weather suitability and tourist surge for ${selectedDestination.name} during ${selectedDestination.bestSeason}.`,
    `Compare Google Trends search momentum between ${selectedDestination.name} and Amalfi Coast.`,
    `Evaluate 7-day Open-Meteo microclimate impact on outdoor attractions in ${selectedDestination.name}.`,
    `Formulate a seasonal tourist dispersal strategy for peak holidays.`,
  ];

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
      if (initialPrompt) {
        handleSend(initialPrompt);
      }
    }
  }, [isOpen, initialPrompt]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSend = async (queryText?: string) => {
    const textToSend = queryText || input.trim();
    if (!textToSend || isLoading) return;

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: textToSend,
          destinationContext: {
            name: selectedDestination.name,
            state: selectedDestination.state,
            country: selectedDestination.country,
            primaryCategory: selectedDestination.primaryCategory,
            searchInterestIndex: selectedDestination.searchInterestIndex,
            searchGrowthYoY: selectedDestination.searchGrowthYoY,
            bestSeason: selectedDestination.bestSeason,
            seasonalSuitability: selectedDestination.seasonalSuitability,
            nearbyAttractions: selectedDestination.nearbyAttractions,
          },
          metricContext: 'Open-Meteo Weather Suitability & Google Trends Surge Modeling',
        }),
      });

      const data = await response.json();
      const assistantText = data.text || data.fallbackText || 'Analysis processed.';

      const assistantMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: 'assistant',
        text: assistantText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        source: data.source || 'gemini-4-hydrogen',
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      const fallbackMsg: Message = {
        id: `ai-err-${Date.now()}`,
        sender: 'assistant',
        text: `### Tourism Briefing Synthesis

**Target Hub:** ${selectedDestination.name}
- **Weather Suitability Index:** Optimal comfort window with low precipitation probability.
- **Search Intent Acceleration:** Google Trends growth of ${selectedDestination.searchGrowthYoY} indicates strong forward demand.
- **Recommended Action:** Leverage off-peak morning and evening hours for marquee heritage and scenic circuits.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        source: 'local-intelligence',
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-2xl max-h-[85vh] rounded-2xl bg-[#251D33] border border-[rgba(182,154,232,0.25)] shadow-2xl flex flex-col overflow-hidden">
        {/* Wisteria-to-Lime accent top border */}
        <div className="h-1 w-full bg-gradient-to-r from-[#B69AE8] via-[#7655B8] to-[#C7F36B]" />

        <div className="flex items-center justify-between px-6 py-4 border-b border-[rgba(182,154,232,0.18)] bg-[#21182F]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#7655B8] to-[#C7F36B] p-0.5 flex items-center justify-center shadow">
              <div className="w-full h-full rounded-[6px] bg-[#1E172B] flex items-center justify-center text-[#C7F36B]">
                <Sparkles className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[#F3F1FA]">GO TRENDS AI Copilot</h3>
                <span className="text-[10px] font-mono text-[#C7F36B] bg-[#C7F36B]/15 px-2 py-0.5 rounded border border-[#C7F36B]/30 font-bold">
                  Gemini 4 Hydrogen
                </span>
              </div>
              <p className="text-xs text-[#8E87A2]">
                Context: {selectedDestination.name}, {selectedDestination.country}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#8E87A2] hover:text-[#F3F1FA] hover:bg-[#342749] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Message Flow */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-[#251D33]">
          {messages.map((m) => {
            const isUser = m.sender === 'user';

            return (
              <div
                key={m.id}
                className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="w-7 h-7 rounded-lg bg-[#7655B8]/25 border border-[#B69AE8]/30 flex items-center justify-center text-[#C7F36B] shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                )}

                <div
                  className={`relative rounded-xl p-4 text-xs leading-relaxed max-w-[85%] ${
                    isUser
                      ? 'bg-[#7655B8] text-white rounded-tr-none shadow-md'
                      : 'bg-[#2B203D] border border-[rgba(182,154,232,0.2)] text-[#F3F1FA] rounded-tl-none shadow-sm'
                  }`}
                >
                  <div className="whitespace-pre-wrap font-sans">
                    {m.text}
                  </div>

                  <div className="flex items-center justify-between gap-4 mt-2 pt-2 border-t border-white/10 text-[10px] text-[#8E87A2]">
                    <span>{m.timestamp}</span>
                    {!isUser && (
                      <button
                        onClick={() => handleCopy(m.id, m.text)}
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
            <div className="flex gap-3 justify-start items-center text-xs text-[#8E87A2]">
              <div className="w-7 h-7 rounded-lg bg-[#7655B8]/25 border border-[#B69AE8]/30 flex items-center justify-center text-[#C7F36B] shrink-0">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C7F36B]" />
              </div>
              <div className="p-3 rounded-xl bg-[#2B203D] border border-[rgba(182,154,232,0.2)] text-[#BCB5CE] flex items-center gap-2">
                <span>Synthesizing Open-Meteo weather suitability & Google Trends velocity...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Suggestion Chips */}
        <div className="px-6 py-2 bg-[#21182F] border-t border-[rgba(182,154,232,0.15)] flex items-center gap-2 overflow-x-auto no-scrollbar">
          {suggestionChips.map((chip, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(chip)}
              className="text-[11px] text-[#BCB5CE] hover:text-[#C7F36B] bg-[#2B203D] border border-[rgba(182,154,232,0.2)] hover:border-[#C7F36B]/40 px-2.5 py-1 rounded-md whitespace-nowrap transition-colors flex items-center gap-1"
            >
              <span>{chip}</span>
              <ArrowRight className="w-2.5 h-2.5 opacity-60" />
            </button>
          ))}
        </div>

        {/* Input Bar */}
        <div className="p-4 bg-[#21182F] border-t border-[rgba(182,154,232,0.18)]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask Copilot about weather suitability, search trends, or seasonal travel in ${selectedDestination.name}...`}
              className="flex-1 bg-[#1A1426] border border-[rgba(182,154,232,0.25)] focus:border-[#C7F36B] text-xs text-[#F3F1FA] rounded-xl px-4 py-2.5 outline-none transition-colors"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="p-2.5 rounded-xl bg-gradient-to-r from-[#7655B8] to-[#C7F36B] text-[#111018] font-bold hover:opacity-90 disabled:opacity-40 transition-opacity flex items-center justify-center shrink-0 shadow"
            >
              <Send className="w-4 h-4 text-[#111018]" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
