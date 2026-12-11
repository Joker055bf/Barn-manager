import React from 'react';

/** The app's own symbols (public/icons/sym, cut from the notification pictures). */
export type SymName =
  | 'feed' | 'vaccine' | 'birth' | 'sick' | 'weaning' | 'isolation' | 'breeding' | 'newborn' | 'sale'
  | 'data' | 'treatment' | 'chat' | 'summary' | 'bell' | 'death' | 'exclude' | 'delete' | 'move'
  | 'coins' | 'expense' | 'birth-done' | 'worker' | 'slaughter' | 'dead' | 'sell' | 'other' | 'add-sheep' | 'hay' | 'barn' | 'add-barn' | 'sort' | 'filter' | 'settings' | 'logout';

/**
 * Drop-in for a lucide icon: takes `size` and `className`, and is drawn in the current text colour
 * (the picture is used as a mask), so `text-red-600` etc. colour it like any other icon.
 */
export const Sym: React.FC<{ name: SymName; size?: number | string; className?: string; style?: React.CSSProperties }> = ({ name, size, className = '', style }) => {
  const url = `url(${new URL(`icons/sym/${name}.png`, document.baseURI).href})`;
  // a Tailwind w-/h- class sizes it when no size is given (like lucide icons); otherwise lucide's 24
  const sized = size !== undefined || !/(^|\s)(w|h|size)-/.test(className);
  const px = size ?? 24;
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
      style={{
        ...(sized ? { width: px, height: px } : {}),
        backgroundColor: 'currentColor',
        WebkitMaskImage: url, maskImage: url,
        WebkitMaskSize: 'contain', maskSize: 'contain',
        WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center', maskPosition: 'center',
        ...style,
      }}
    />
  );
};

/** A lucide-style component bound to one symbol, for maps like `{ feed: Wheat }`. */
export const symIcon = (name: SymName): React.FC<{ size?: number | string; className?: string; style?: React.CSSProperties; [k: string]: any }> =>
  ({ size, className, style }) => <Sym name={name} size={size} className={className} style={style} />;
