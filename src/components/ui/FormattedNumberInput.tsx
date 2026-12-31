import React, { useLayoutEffect, useRef } from 'react';

export function formatThousandNumber(raw: string, allowNegative = false): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (allowNegative && trimmed === '-') return '-';

  const isNeg = allowNegative && trimmed.startsWith('-');
  const unsigned = isNeg ? trimmed.slice(1) : trimmed;

  let digits: string;
  if (/^\d+\.\d+$/.test(unsigned)) {
    digits = String(Math.round(parseFloat(unsigned)));
  } else {
    digits = unsigned.replace(/\D/g, '');
  }

  if (!digits) return isNeg ? '-' : '';

  const normalized = digits.replace(/^0+(?=\d)/, '');
  const grouped = normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return isNeg ? `-${grouped}` : grouped;
}

export function sanitizeNumericString(input: string, allowNegative = false): string {
  if (!input) return '';
  const trimmed = input.trim();
  const isNeg = allowNegative && trimmed.startsWith('-');
  const digits = trimmed.replace(/\D/g, '');

  if (!digits) return isNeg ? '-' : '';

  const normalized = digits.replace(/^0+(?=\d)/, '');
  return isNeg ? `-${normalized}` : normalized;
}

function countSignificantTokens(str: string, endIndex: number, allowNegative: boolean): number {
  let count = 0;
  const limit = Math.min(endIndex, str.length);
  for (let i = 0; i < limit; i++) {
    const ch = str[i];
    if (ch >= '0' && ch <= '9') {
      count++;
    } else if (allowNegative && ch === '-' && i === 0) {
      count++;
    }
  }
  return count;
}

function findCaretPositionForTokens(
  formatted: string,
  tokenTarget: number,
  allowNegative: boolean
): number {
  if (tokenTarget <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    const ch = formatted[i];
    if ((ch >= '0' && ch <= '9') || (allowNegative && ch === '-' && i === 0)) {
      seen++;
      if (seen === tokenTarget) {
        return i + 1;
      }
    }
  }
  return formatted.length;
}

export interface FormattedNumberInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: string;
  onValueChange: (rawDigits: string) => void;
  allowNegative?: boolean;
}

export const FormattedNumberInput: React.FC<FormattedNumberInputProps> = ({
  value,
  onValueChange,
  allowNegative = false,
  onKeyDown,
  inputMode,
  autoComplete = 'off',
  ...rest
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingTokenCountRef = useRef<number | null>(null);

  const displayValue = formatThousandNumber(value, allowNegative);

  useLayoutEffect(() => {
    if (pendingTokenCountRef.current === null || !inputRef.current) return;
    const targetTokens = pendingTokenCountRef.current;
    pendingTokenCountRef.current = null;

    if (document.activeElement === inputRef.current) {
      const nextPos = findCaretPositionForTokens(displayValue, targetTokens, allowNegative);
      try {
        inputRef.current.setSelectionRange(nextPos, nextPos);
      } catch {
        // Ignore selection errors on unsupported inputs
      }
    }
  }, [displayValue, allowNegative]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawInput = e.target.value;
    const caret = e.target.selectionStart ?? rawInput.length;

    const hadLeadingZeroTrimmed =
      /^-?0\d/.test(rawInput.replace(/\./g, '')) && rawInput.replace(/\D/g, '').length > 1;
    const tokensBeforeCaret = countSignificantTokens(rawInput, caret, allowNegative);
    pendingTokenCountRef.current = hadLeadingZeroTrimmed
      ? Math.max(0, tokensBeforeCaret - 1)
      : tokensBeforeCaret;

    const nextRaw = sanitizeNumericString(rawInput, allowNegative);
    onValueChange(nextRaw);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && inputRef.current) {
      const start = inputRef.current.selectionStart;
      const end = inputRef.current.selectionEnd;
      if (start !== null && end !== null && start === end && start > 1 && displayValue[start - 1] === '.') {
        e.preventDefault();
        // Delete the digit immediately before the thousand separator dot
        const withoutPrecedingDigit =
          displayValue.slice(0, start - 2) + displayValue.slice(start);
        const tokensRemainingLeft = countSignificantTokens(
          displayValue,
          start - 2,
          allowNegative
        );
        pendingTokenCountRef.current = tokensRemainingLeft;
        onValueChange(sanitizeNumericString(withoutPrecedingDigit, allowNegative));
        return;
      }
    }
    onKeyDown?.(e);
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode={inputMode ?? (allowNegative ? 'text' : 'numeric')}
      autoComplete={autoComplete}
      value={displayValue}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      {...rest}
    />
  );
};
