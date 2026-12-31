import React from 'react';
import { splitHighlightSegments } from '../utils/destinationSearch';

interface HighlightTextProps {
  text: string;
  query: string;
  highlightClassName?: string;
}

export const HighlightText: React.FC<HighlightTextProps> = ({
  text,
  query,
  highlightClassName = 'bg-[#C7F36B]/25 text-[#C7F36B] rounded-sm px-0.5 font-semibold',
}) => {
  const segments = splitHighlightSegments(text, query);
  return (
    <>
      {segments.map((seg, i) =>
        seg.match ? (
          <mark key={i} className={highlightClassName}>
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={i}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
};
