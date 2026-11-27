import { useCallback, useEffect, useRef, useState } from 'react';
import { LANGUAGE_OPTIONS } from '../i18n/translations';
import type { SupportedLanguage } from '../types';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function useSpeechRecognition(
  language: SupportedLanguage,
  onFinalTranscript: (text: string) => void
) {
  const [isSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const onFinalRef = useRef(onFinalTranscript);
  onFinalRef.current = onFinalTranscript;

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore stop errors
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    setError(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError(
        'Browser speech recognition is unavailable here. Use the text input or sample voice buttons below.'
      );
      return;
    }

    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }

    const recognition = new Ctor();
    const locale =
      LANGUAGE_OPTIONS.find((l) => l.code === language)?.speechLocale || 'en-IN';
    recognition.lang = locale;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let finalBuffer = '';

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const phrase = result[0]?.transcript || '';
        if (result.isFinal) {
          finalBuffer += (finalBuffer ? ' ' : '') + phrase.trim();
        } else {
          interim += phrase;
        }
      }
      setInterimTranscript(interim);
      if (finalBuffer) {
        onFinalRef.current(finalBuffer);
        finalBuffer = '';
      }
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setError(
          'Microphone permission was denied. Please allow mic access or type your complaint below.'
        );
      } else if (event.error === 'no-speech') {
        setError('No speech detected. Tap the microphone and speak clearly, or type below.');
      } else if (event.error === 'network') {
        setError(
          'Browser speech service requires internet access. You can type or test a sample phrase below.'
        );
      } else {
        setError(`Speech recognition stopped (${event.error}). You can type your report below.`);
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimTranscript('');
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setError('Could not start microphone capture. Please use the text box below.');
      setIsListening(false);
    }
  }, [language]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
    };
  }, []);

  return {
    isSupported,
    isListening,
    interimTranscript,
    error,
    clearError: () => setError(null),
    startListening,
    stopListening,
  };
}

export function speakAloud(
  text: string,
  language: SupportedLanguage
): { supported: boolean; voiceMatched: boolean } {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { supported: false, voiceMatched: false };
  }
  const synth = window.speechSynthesis;
  synth.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  const targetLocale =
    LANGUAGE_OPTIONS.find((l) => l.code === language)?.speechLocale || 'en-IN';
  utterance.lang = targetLocale;
  utterance.rate = 0.96;

  const voices = synth.getVoices();
  const langPrefix = targetLocale.split('-')[0].toLowerCase();
  const matchedVoice =
    voices.find((v) => v.lang.toLowerCase() === targetLocale.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
    null;

  if (matchedVoice) {
    utterance.voice = matchedVoice;
  }

  synth.speak(utterance);
  return { supported: true, voiceMatched: Boolean(matchedVoice) };
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
