import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { interfaceText } from "@/i18n/interface-text";
import { MCP_FAQS } from "./mcp-plugin-list";

export function McpFaqSection() {
    useTranslation();
    const [openIndex, setOpenIndex] = useState<number | null>(0);

    const toggle = (index: number) => {
        setOpenIndex(openIndex === index ? null : index);
    };

    return (
        <div id="faqs" className="mcp-faq-wrap">
            <div>
                <span className="mcp-eyebrow mcp-eyebrow--light">FAQ & TRANSPARENCY</span>
                <h2 className="mcp-section-h2">研发说明与常见问题</h2>
                <p className="mcp-section-lead">关于当前 MCP 构建进展、线上已开放连接器及未来安全边界的坦诚说明。</p>
            </div>

            <div className="mcp-faq-list">
                {MCP_FAQS.map((faq, idx) => {
                    const isOpen = openIndex === idx;
                    return (
                        <div key={faq.id} className="mcp-faq-item">
                            <button type="button" onClick={() => toggle(idx)} className="mcp-faq-trigger" aria-expanded={isOpen}>
                                <span>{interfaceText(faq.question)}</span>
                                <ChevronDown className={`size-4 shrink-0 transition-transform duration-200${isOpen ? " rotate-180" : ""}`} strokeWidth={1.8} aria-hidden="true" />
                            </button>
                            {isOpen ? <div className="mcp-faq-answer">{interfaceText(faq.answer)}</div> : null}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
