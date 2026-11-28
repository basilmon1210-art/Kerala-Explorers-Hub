import type { ArticleWithRelations } from "@/services/storyService";

interface StoryContentProps {
  story: ArticleWithRelations;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export default function StoryContent({ story }: StoryContentProps) {
  // Process content - escape raw HTML first to prevent XSS
  const content = story.content || "";
  const sanitizedContent = escapeHtml(content);
  
  // Safe markdown parsing on sanitized text
  const processedContent = sanitizedContent
    .replace(/^### (.*$)/gim, '<h3 class="mt-8 mb-4 font-display text-2xl font-semibold text-ink">$1</h3>')
    .replace(/^## (.*$)/gim, '<h2 class="mt-8 mb-4 font-display text-3xl font-semibold text-ink">$1</h2>')
    .replace(/^# (.*$)/gim, '<h1 class="mt-8 mb-4 font-display text-4xl font-semibold text-ink">$1</h1>')
    .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold text-ink">$1</strong>')
    .replace(/\*(.*?)\*/g, '<em class="italic text-ink">$1</em>')
    .replace(/\n\n/g, '</p><p class="mb-4 text-ink-soft leading-relaxed">')
    .replace(/\n/g, '<br />');

  return (
    <article className="prose prose-lg max-w-none">
      <div 
        className="text-ink-soft leading-relaxed"
        dangerouslySetInnerHTML={{ __html: `<p class="mb-4">${processedContent}</p>` }}
      />
    </article>
  );
}
