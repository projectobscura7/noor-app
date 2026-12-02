export const mdxComponents = {
  h1: ({ children }) => (
    <h1 className="text-3xl font-bold text-foreground mb-6 mt-10 first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="text-2xl font-bold text-foreground mb-4 mt-10 pb-2 border-b border-border/30">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="text-xl font-bold text-foreground mb-3 mt-8">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="text-lg font-bold text-foreground mb-2 mt-6">
      {children}
    </h4>
  ),
  p: ({ children }) => (
    <p className="text-foreground/80 leading-relaxed mb-4 text-lg">
      {children}
    </p>
  ),
  a: ({ href, children, ...props }) => (
    <a
      href={href}
      className="text-emerald-400 hover:text-emerald-300 underline underline-offset-2 transition-colors"
      target={href?.startsWith('http') ? '_blank' : undefined}
      rel={href?.startsWith('http') ? 'noopener noreferrer' : undefined}
      {...props}
    >
      {children}
    </a>
  ),
  ul: ({ children }) => (
    <ul className="list-disc list-inside space-y-2 mb-4 text-lg text-foreground/80">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="list-decimal list-inside space-y-2 mb-4 text-lg text-foreground/80">
      {children}
    </ol>
  ),
  li: ({ children }) => (
    <li className="ml-4 mb-1 text-lg text-foreground/80">
      {children}
    </li>
  ),
  blockquote: ({ children }) => (
    <blockquote className="border-s-4 border-emerald-500 ps-6 py-2 my-6 italic text-foreground/70 text-lg">
      {children}
    </blockquote>
  ),
  code: ({ children, className, ...props }) => {
    const isInline = !className?.includes('language-');
    if (isInline) {
      return (
        <code
          className="bg-emerald-500/10 text-emerald-300 px-1.5 py-0.5 rounded text-sm font-mono"
          {...props}
        >
          {children}
        </code>
      );
    }
    return <code className={className} {...props}>{children}</code>;
  },
  pre: ({ children, className, ...props }) => (
    <pre
      className={`bg-[#0C0A09] border border-border/50 rounded-xl p-4 overflow-x-auto mb-6 ${className || ''}`}
      {...props}
    >
      {children}
    </pre>
  ),
  img: ({ src, alt, ...props }) => (
    <div className="my-8">
      <img
        src={src}
        alt={alt || ''}
        className="w-full max-w-full rounded-xl border border-border/50"
        loading="lazy"
        {...props}
      />
    </div>
  ),
  hr: () => (
    <hr className="border-border/30 my-12" />
  ),
  table: ({ children }) => (
    <div className="overflow-x-auto my-8">
      <table className="w-full border-collapse text-lg">
        {children}
      </table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border border-border/30 px-4 py-3 text-start font-semibold text-foreground bg-emerald-500/10">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border border-border/30 px-4 py-3 text-foreground/80">
      {children}
    </td>
  ),
  strong: ({ children }) => (
    <strong className="font-bold text-foreground">{children}</strong>
  ),
  em: ({ children }) => (
    <em className="italic text-foreground/80">{children}</em>
  ),
};