'use client';

import { useEffect, useRef } from 'react';

/** The part of `after` that was not in `before`, also when it replaced selected text. */
export function insertedText(before: string, after: string): string {
  const max = Math.min(before.length, after.length);
  let start = 0;
  while (start < max && before[start] === after[start]) start++;
  let end = 0;
  while (end < max - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  return after.slice(start, after.length - end);
}

/**
 * Did this text arrive in one go, instead of being typed? Phone keyboards can paste
 * without a paste event. A key press adds one character and a keyboard suggestion adds
 * one word, so several words, several lines or a piece of code means a paste.
 */
export function looksPasted(text: string): boolean {
  if (text.length <= 1) return false;
  return /\S\s+\S/.test(text) || (/\n/.test(text) && text.trim() !== '') || text.length > 25 || (text.length > 3 && /[;(){}[\]<>=#"%&*\\]/.test(text));
}

const BLOCKED_INPUT = new Set(['insertFromPaste', 'insertFromPasteAsQuotation', 'insertFromDrop', 'insertFromYank']);

/**
 * Blocks copy, cut, paste, drag and the right-click menu on the whole page.
 * Fields marked data-typed-only also refuse text inserted by a phone keyboard's clipboard.
 */
export function useNoClipboard(onBlocked: (action: 'copy' | 'paste') => void) {
  const callback = useRef(onBlocked);
  useEffect(() => { callback.current = onBlocked; });

  useEffect(() => {
    const block = (action?: 'copy' | 'paste') => (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (action) callback.current(action);
    };
    const onBeforeInput = (e: Event) => {
      const { inputType, data } = e as InputEvent;
      const typedOnly = e.target instanceof Element && e.target.closest('[data-typed-only]');
      const text = data ?? (e as InputEvent).dataTransfer?.getData('text/plain') ?? '';
      const inserted = inputType === 'insertText' || inputType === 'insertReplacementText';
      if (BLOCKED_INPUT.has(inputType) || (typedOnly && inserted && looksPasted(text))) block('paste')(e);
    };

    const listeners: [string, (e: Event) => void][] = [
      ['copy', block('copy')],
      ['cut', block('copy')],
      ['paste', block('paste')],
      ['drop', block('paste')],
      ['dragstart', block()],
      ['contextmenu', block()],
      ['beforeinput', onBeforeInput],
    ];
    // Capture phase, so this runs before anything else on the page
    listeners.forEach(([name, fn]) => document.addEventListener(name, fn, true));
    return () => listeners.forEach(([name, fn]) => document.removeEventListener(name, fn, true));
  }, []);
}
