import { useState } from 'react';

interface ProductIconProps {
  id: string;
  name?: string;
  size?: number;
  circle?: boolean;
}

const FULL_BLEED_IDS = new Set(['flow', 'flowmusic', 'stitch', 'pomelli']);

export function ProductIcon({ id, name, size = 20, circle = true }: ProductIconProps) {
  const [failed, setFailed] = useState(false);
  const box = size >= 22 ? 36 : size >= 18 ? 30 : 26;
  const fullBleed = FULL_BLEED_IDS.has(id);
  const imgSize = fullBleed ? box : Math.round(box * 0.7);

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08)] ring-1 ring-slate-200/70 overflow-hidden ${
        circle ? 'rounded-full' : 'rounded-lg'
      }`}
      style={{ width: box, height: box }}
    >
      {failed ? (
        <span className="text-[11px] font-bold text-slate-600 uppercase select-none">
          {(name ?? id).slice(0, 1)}
        </span>
      ) : (
        <img
          src={`./icons/products/${id}.png`}
          alt={name ?? id}
          width={imgSize}
          height={imgSize}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(true)}
          className={`${fullBleed ? 'object-cover' : 'object-contain'} select-none`}
          style={{ width: imgSize, height: imgSize }}
        />
      )}
    </span>
  );
}
