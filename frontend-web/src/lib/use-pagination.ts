"use client";

import { useCallback, useState } from "react";

type CursorState = {
  cursor?: string;
  stack: Array<string | undefined>;
};

export type CursorPager = {
  cursor?: string;
  page: number;
  hasPrevious: boolean;
  next: (nextCursor?: string) => void;
  previous: () => void;
  reset: () => void;
};

export function useCursorPager(): CursorPager {
  const [state, setState] = useState<CursorState>({ stack: [] });

  const next = useCallback((nextCursor?: string) => {
    if (!nextCursor) return;
    setState((current) => ({
      cursor: nextCursor,
      stack: [...current.stack, current.cursor],
    }));
  }, []);

  const previous = useCallback(() => {
    setState((current) => {
      if (current.stack.length === 0) return current;
      const stack = [...current.stack];
      const cursor = stack.pop();
      return { cursor, stack };
    });
  }, []);

  const reset = useCallback(() => setState({ stack: [] }), []);

  return {
    cursor: state.cursor,
    page: state.stack.length + 1,
    hasPrevious: state.stack.length > 0,
    next,
    previous,
    reset,
  };
}
