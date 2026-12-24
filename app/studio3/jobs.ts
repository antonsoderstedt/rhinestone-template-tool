import { useLayoutEffect, useRef } from 'react';

// Discard a late decode/font result if the document changed while it was loading.
export function useJob(document: unknown) {
  const version = useRef(0);
  useLayoutEffect(
    () => () => {
      version.current++;
    },
    [document]
  );
  return () => {
    const job = ++version.current;
    return () => version.current === job;
  };
}
