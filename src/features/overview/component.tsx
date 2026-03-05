"use client";

import { useEffect, useRef, useState } from "react";

import { CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function OverviewComponent({ overview }: { overview: string }) {
  const textRef = useRef<HTMLParagraphElement>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);

  // Only offer the toggle when the clamp hides text, which depends on screen width.
  useEffect(() => {
    const text = textRef.current;
    if (!text || isExpanded) return;

    const observer = new ResizeObserver(() =>
      setIsTruncated(text.scrollHeight > text.clientHeight),
    );
    observer.observe(text);
    return () => observer.disconnect();
  }, [isExpanded, overview]);

  return (
    <>
      <CardHeader className="animate-[fadeIn_0.45s_ease] gap-4 pb-2">
        <CardTitle className="text-3xl font-semibold tracking-tight text-foreground">
          Overview
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 pt-2">
        <p
          ref={textRef}
          className={cn(
            "text-base leading-relaxed text-muted-foreground md:text-lg",
            !isExpanded && "line-clamp-4",
          )}
        >
          {overview}
        </p>
        {isTruncated && (
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={() => setIsExpanded(!isExpanded)}
            className="py-2 text-sm font-medium text-primary hover:underline"
          >
            {isExpanded ? "Show less" : "Read more"}
          </button>
        )}
      </CardContent>
    </>
  );
}

export { SpecificationsComponent } from "./overview-client";
