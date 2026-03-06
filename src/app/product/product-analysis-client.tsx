"use client";

import { useEffect, useReducer, useRef, type Dispatch } from "react";

import type { BasicInfo } from "@/features/basic-info/api";
import type { Features } from "@/features/features/api";
import type { Overview } from "@/features/overview/api";
import type { ProsCons } from "@/features/pros-cons/api";
import type { Reviews } from "@/features/reviews/api";
import { ensureSession } from "@/lib/auth-client";

import { AnalysisProgress } from "./components/analysis-progress";
import { ErrorView } from "./components/error-view";
import { ProductResults } from "./components/product-results";
import { UsageLimitWall } from "./components/usage-limit-wall";

type AgentData = {
  "basic-info"?: BasicInfo;
  overview?: Overview;
  features?: Features;
  "pros-cons"?: ProsCons;
  reviews?: Reviews;
};

type AgentStatus = "pending" | "running" | "complete" | "error";

type AgentProgress = {
  id: string;
  name: string;
  status: AgentStatus;
};

type AgentErrors = {
  [agentId: string]: string;
};

const AGENTS: AgentProgress[] = [
  { id: "basic-info", name: "Basic Information", status: "pending" },
  { id: "overview", name: "Product Overview", status: "pending" },
  { id: "features", name: "Key Features", status: "pending" },
  { id: "pros-cons", name: "Pros & Cons", status: "pending" },
  { id: "reviews", name: "Reviews Analysis", status: "pending" },
  { id: "pricing-comparison", name: "Pricing Comparison", status: "pending" },
];

const MAIN_AGENTS = AGENTS.filter((agent) => agent.id !== "pricing-comparison");

type AnalysisStatus =
  | { type: "idle" }
  | { type: "analyzing" }
  | { type: "closing" }
  | { type: "complete" }
  | { type: "error"; message: string }
  | { type: "usage_limit"; used: number; limit: number };

type State = {
  agentData: AgentData;
  agentProgress: AgentProgress[];
  agentErrors: AgentErrors;
  status: AnalysisStatus;
};

type Action =
  | { type: "SET_ERROR"; message: string }
  | { type: "SET_USAGE_LIMIT"; used: number; limit: number }
  | { type: "START_ANALYSIS" }
  | { type: "AGENT_START"; agentId: string }
  | { type: "AGENT_COMPLETE"; agentId: string; data: unknown }
  | { type: "AGENT_ERROR"; agentId: string; error: string }
  | { type: "RETRY_AGENT"; agentId: string }
  | { type: "START_CLOSING" }
  | { type: "FINISH_CLOSING" };

const initialState: State = {
  agentData: {},
  agentProgress: AGENTS,
  agentErrors: {},
  status: { type: "idle" },
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "SET_ERROR":
      return {
        ...state,
        status: { type: "error", message: action.message },
      };

    case "SET_USAGE_LIMIT":
      return {
        ...state,
        status: { type: "usage_limit", used: action.used, limit: action.limit },
      };

    case "START_ANALYSIS":
      return {
        ...state,
        agentData: {},
        agentErrors: {},
        status: { type: "analyzing" },
        agentProgress: AGENTS.map((a) => ({ ...a, status: "pending" })),
      };

    case "AGENT_START":
      return {
        ...state,
        agentProgress: state.agentProgress.map((agent) =>
          agent.id === action.agentId
            ? { ...agent, status: "running" as AgentStatus }
            : agent,
        ),
      };

    case "AGENT_COMPLETE":
      return {
        ...state,
        agentData: {
          ...state.agentData,
          [action.agentId]: action.data,
        },
        agentProgress: state.agentProgress.map((agent) =>
          agent.id === action.agentId
            ? { ...agent, status: "complete" as AgentStatus }
            : agent,
        ),
      };

    case "AGENT_ERROR":
      return {
        ...state,
        agentErrors: {
          ...state.agentErrors,
          [action.agentId]: action.error,
        },
        agentProgress: state.agentProgress.map((agent) =>
          agent.id === action.agentId
            ? { ...agent, status: "error" as AgentStatus }
            : agent,
        ),
      };

    case "RETRY_AGENT":
      const newAgentErrors = { ...state.agentErrors };
      delete newAgentErrors[action.agentId];

      return {
        ...state,
        agentErrors: newAgentErrors,
        agentProgress: state.agentProgress.map((agent) =>
          agent.id === action.agentId
            ? { ...agent, status: "pending" as AgentStatus }
            : agent,
        ),
      };

    case "START_CLOSING":
      return { ...state, status: { type: "closing" } };

    case "FINISH_CLOSING":
      return { ...state, status: { type: "complete" } };

    default:
      return state;
  }
}

type Props = {
  productURL: string;
};

// With an agentId, reruns only that agent and leaves the rest of the page alone.
async function streamAnalysis(
  productURL: string,
  dispatch: Dispatch<Action>,
  signal?: AbortSignal,
  agentId?: string,
) {
  try {
    await ensureSession();

    const response = await fetch("/api/product/analyze", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: productURL }],
        agentId,
      }),
      signal,
    });

    if (response.status === 401) {
      throw new Error("Please sign in to analyze products");
    }

    if (response.status === 403) {
      const data = await response.json();
      if (data.error === "usage_limit_exceeded") {
        dispatch({
          type: "SET_USAGE_LIMIT",
          used: data.used,
          limit: data.limit,
        });
        return;
      }
    }

    if (!response.ok) {
      throw new Error("Failed to start analysis");
    }

    const reader = response.body?.getReader();
    const decoder = new TextDecoder();

    if (!reader) {
      throw new Error("No reader available");
    }

    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");

        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));

              if (data.type === "agent-start") {
                dispatch({ type: "AGENT_START", agentId: data.agentId });
              }

              if (
                data.type &&
                data.type !== "status" &&
                data.type !== "complete" &&
                data.type !== "error" &&
                data.type !== "agent-start"
              ) {
                dispatch({
                  type: "AGENT_COMPLETE",
                  agentId: data.type,
                  data: data.data,
                });
              }

              if (data.type === "error") {
                console.error(`Agent ${data.agentId} failed:`, data.error);

                if (!agentId && data.error?.includes("No product found")) {
                  dispatch({
                    type: "SET_ERROR",
                    message:
                      "No product found on this page. Please check the URL and try again.",
                  });
                  reader.cancel();
                  return;
                }

                dispatch({
                  type: "AGENT_ERROR",
                  agentId: data.agentId,
                  error: data.error || "Unknown error",
                });
              }

              if (!agentId && data.type === "complete") {
                dispatch({ type: "START_CLOSING" });
              }
            } catch (err) {
              console.warn("Failed to parse SSE message:", line, err);
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return;
    }
    console.error("Analysis failed:", err);
    const message = err instanceof Error ? err.message : "Analysis failed";
    dispatch(
      agentId
        ? { type: "AGENT_ERROR", agentId, error: message }
        : { type: "SET_ERROR", message },
    );
  }
}

export function ProductAnalysisClient({ productURL }: Props) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const abortRef = useRef<AbortController>(null);

  const retryAgent = (agentId: string) => {
    dispatch({ type: "RETRY_AGENT", agentId });
    streamAnalysis(productURL, dispatch, abortRef.current?.signal, agentId);
  };

  useEffect(() => {
    const abortController = new AbortController();
    abortRef.current = abortController;

    dispatch({ type: "START_ANALYSIS" });

    streamAnalysis(productURL, dispatch, abortController.signal);

    return () => {
      abortController.abort();
    };
  }, [productURL]);

  if (state.status.type === "usage_limit") {
    return (
      <UsageLimitWall
        used={state.status.used}
        limit={state.status.limit}
        productURL={productURL}
      />
    );
  }

  if (state.status.type === "error") {
    return <ErrorView message={state.status.message} />;
  }

  const completedCount = state.agentProgress.filter(
    (a) =>
      a.status === "complete" && MAIN_AGENTS.some((main) => main.id === a.id),
  ).length;
  const totalCount = MAIN_AGENTS.length;

  return (
    <>
      {(state.status.type === "analyzing" ||
        state.status.type === "closing") && (
        <AnalysisProgress
          agentProgress={state.agentProgress}
          completedCount={completedCount}
          totalCount={totalCount}
          isClosing={state.status.type === "closing"}
          onAnimationEnd={() => {
            if (state.status.type === "closing") {
              dispatch({ type: "FINISH_CLOSING" });
            }
          }}
        />
      )}

      <ProductResults
        agentData={state.agentData}
        agentErrors={state.agentErrors}
        agentProgress={state.agentProgress}
        onRetryAgent={retryAgent}
      />
    </>
  );
}
