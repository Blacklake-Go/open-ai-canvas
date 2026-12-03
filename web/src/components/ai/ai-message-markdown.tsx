import { lazy, memo, Suspense } from "react";
import type { Components } from "streamdown";

export type AIMessageMarkdownProps = {
    children: string;
    isStreaming?: boolean;
    streamingAnimation?: "word" | "char" | "none";
    className?: string;
    components?: Components;
};

const MarkdownRenderer = lazy(() => import("./ai-message-markdown-renderer"));

export const AIMessageMarkdown = memo(function AIMessageMarkdown(props: AIMessageMarkdownProps) {
    const { children, isStreaming, className = "" } = props;
    if (!children.trim()) return null;
    return (
        <Suspense
            fallback={
                <div className={`ai-message-markdown whitespace-pre-wrap ${isStreaming ? "ai-message-markdown-streaming" : ""} ${className}`.trim()} dir="auto">
                    {children}
                </div>
            }
        >
            <MarkdownRenderer {...props} />
        </Suspense>
    );
});
