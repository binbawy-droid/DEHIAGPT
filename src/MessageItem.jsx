import React from "react";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";

export default function MessageItem({ message }) {
  const user = message.role === "user";
  return <article className={"message " + message.role}>
    <div className="role">{user ? "YOU" : "CYBERSPACE AI"}</div>
    <div className="body markdown-body"><ReactMarkdown remarkPlugins={[remarkGfm]} urlTransform={url => url.startsWith("cyberspace-asset://analysis/") ? url : defaultUrlTransform(url)} components={{
      code({ inline, className, children, ...props }) {
        const match = /language-([\\w-]+)/.exec(className || "");
        const code = String(children).replace(/\\n$/, "");
        return !inline && match ? <div className="code-block">
          <div className="code-toolbar"><span>{match[1]}</span><button onClick={() => navigator.clipboard.writeText(code)}>Copy</button></div>
          <SyntaxHighlighter style={vscDarkPlus} language={match[1]} PreTag="div" customStyle={{ margin: 0, padding: "1rem", background: "#10141d" }} {...props}>{code}</SyntaxHighlighter>
        </div> : <code className="inline-code" {...props}>{children}</code>;
      },
      img({ src, alt }) {
        if (!src || !src.startsWith("cyberspace-asset://analysis/")) return null;
        return <img src={src} alt={alt || "Python analysis chart"} loading="lazy" style={{ display: "block", maxWidth: "100%", height: "auto", borderRadius: "10px", margin: "12px 0" }} />;
      }
    }}>{message.content || ""}</ReactMarkdown></div>
  </article>;
}
