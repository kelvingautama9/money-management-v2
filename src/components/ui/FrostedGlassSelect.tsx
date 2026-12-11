import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import { triggerHaptic } from '../../lib/haptics';

export interface FrostedOption {
  value: string;
  label: string;
}

interface FrostedGlassSelectProps {
  value: string;
  onChange: (value: string) => void;
  options?: FrostedOption[];
  children?: React.ReactNode;
  className?: string;
  isDark?: boolean;
  placeholder?: string;
  disabled?: boolean;
}

export const FrostedGlassSelect: React.FC<FrostedGlassSelectProps> = ({
  value,
  onChange,
  options,
  children,
  className = '',
  isDark,
  placeholder = 'Pilih...',
  disabled = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});

  // Resolve dark mode either from prop or document root class
  const resolvedDark = useMemo(() => {
    if (typeof isDark === 'boolean') return isDark;
    if (typeof document !== 'undefined') {
      return (
        document.documentElement.classList.contains('dark') ||
        document.documentElement.classList.contains('theme-dark') ||
        document.body.classList.contains('dark') ||
        document.body.classList.contains('theme-dark')
      );
    }
    return false;
  }, [isDark, isOpen]);

  // Extract options either from `options` prop or `<option>` children
  const parsedOptions = useMemo<FrostedOption[]>(() => {
    if (options && options.length > 0) return options;
    const list: FrostedOption[] = [];
    React.Children.forEach(children, (child) => {
      if (React.isValidElement(child) && child.type === 'option') {
        const props = child.props as { value?: string | number; children?: React.ReactNode };
        const val = props.value !== undefined ? String(props.value) : '';
        const labelText =
          typeof props.children === 'string'
            ? props.children
            : Array.isArray(props.children)
            ? props.children.join('')
            : String(props.children ?? val);
        list.push({ value: val, label: labelText.trim() });
      }
    });
    return list;
  }, [options, children]);

  const selectedOption = useMemo(() => {
    return parsedOptions.find((o) => o.value === value) || parsedOptions[0];
  }, [parsedOptions, value]);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const estimatedHeight = Math.min(280, parsedOptions.length * 36 + 12);
    const spaceBelow = viewportHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
    const menuWidth = Math.min(Math.max(rect.width, 156), viewportWidth - 16);
    const clampedLeft = Math.max(8, Math.min(rect.left, viewportWidth - menuWidth - 8));

    setMenuStyle({
      position: 'fixed',
      left: `${clampedLeft}px`,
      width: `${menuWidth}px`,
      ...(openUpward
        ? { bottom: `${viewportHeight - rect.top + 6}px` }
        : { top: `${rect.bottom + 6}px` }),
      zIndex: 10050
    });
  }, [parsedOptions.length]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleScrollOrResize = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen, updatePosition]);

  const triggerSurface = resolvedDark
    ? 'bg-slate-800/80 hover:bg-slate-800/90 backdrop-blur-md backdrop-saturate-150 border-slate-700/80 text-slate-100'
    : 'bg-slate-200/80 hover:bg-slate-200/90 backdrop-blur-md backdrop-saturate-150 border-slate-300/85 text-slate-900';

  // Slightly lower transparency (88% opacity) so dropdown menu items stay sharp and readable while preserving the frosted glass grey blur
  const menuSurface = resolvedDark
    ? 'bg-slate-900/88 backdrop-blur-lg backdrop-saturate-150 border-slate-700/85 text-slate-100 shadow-[0_16px_36px_-6px_rgba(0,0,0,0.65)]'
    : 'bg-slate-200/88 backdrop-blur-lg backdrop-saturate-150 border-slate-300/90 text-slate-900 shadow-[0_14px_32px_-6px_rgba(15,23,42,0.18)]';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          triggerHaptic('light');
          setIsOpen((prev) => !prev);
        }}
        className={`inline-flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-bold outline-none transition cursor-pointer select-none disabled:opacity-50 ${triggerSurface} ${className}`}
      >
        <span className="truncate text-left">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 opacity-65 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={menuStyle}
            className={`rounded-xl border p-1 max-h-72 overflow-y-auto transition-all duration-150 ${menuSurface}`}
          >
            {parsedOptions.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    onChange(opt.value);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#2563eb] text-white font-bold'
                      : resolvedDark
                      ? 'text-slate-100 hover:bg-slate-700/65 font-semibold'
                      : 'text-slate-800 hover:bg-slate-300/70 font-semibold'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-white" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
};
