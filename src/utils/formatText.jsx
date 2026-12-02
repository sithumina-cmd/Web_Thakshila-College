import React from 'react';

/**
 * Render multi-paragraph text while preserving user-typed spaces,
 * indentation, and line breaks via CSS `white-space: pre-wrap`.
 */
export function renderFormattedParagraphs(rawText, className = 'home-flag-caption') {
  if (!rawText) return null;
  const paragraphs = String(rawText)
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.replace(/\r/g, ''))
    .filter((p) => p.trim().length > 0);

  return paragraphs.map((para, idx) => (
    <p key={idx} className={className}>
      {para}
    </p>
  ));
}
