"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createStoryAction, updateStoryAction } from "@/app/admin/actions";
import { CONNECT_MSG, driveConnectUrl, uploadStoryImage } from "@/services/imageService";
import type { District, Category } from "@/types/entities";

interface StoryFormProps {
  districts: District[];
  categories: Category[];
  /** Prefill when editing one of the author's own stories. */
  initial?: Record<string, string>;
}

export default function StoryForm({ districts, categories, initial }: StoryFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const draftId = searchParams.get("draft");
  const error = searchParams.get("error");

  const [formData, setFormData] = useState({
    title: initial?.title ?? "",
    slug: "",
    excerpt: initial?.excerpt ?? "",
    body: initial?.body ?? "",
    district: initial?.district ?? "",
    category: initial?.category ?? "",
    reading: initial?.reading ?? "5",
    tags: initial?.tags ?? "",
  });
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [coverImageUrl, setCoverImageUrl] = useState<string>(initial?.coverImageUrl ?? "");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(error);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  useEffect(() => {
    if (error) {
      setSubmitError(decodeURIComponent(error));
    }
  }, [error]);

  // Auto-generate slug from title
  useEffect(() => {
    const slug = formData.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    setFormData((prev) => ({ ...prev, slug }));
  }, [formData.title]);

  const handleImageUpload = async (file: File) => {
    setIsUploading(true);
    setUploadError(null);

    // Generate a temporary ID for upload
    const tempId = draftId || `temp-${Date.now()}`;
    const result = await uploadStoryImage(file, tempId);

    if (result.error) {
      setUploadError(result.error);
    } else if (result.url) {
      setCoverImageUrl(result.url);
    }

    setIsUploading(false);
  };

  const handleSubmit = async (action: "draft" | "publish") => {
    setIsSubmitting(true);
    setSubmitError(null);

    // Upload cover image if selected
    let finalCoverImageUrl = coverImageUrl;
    if (coverImage && !coverImageUrl) {
      const tempId = draftId || `temp-${Date.now()}`;
      const uploadResult = await uploadStoryImage(coverImage, tempId);
      if (uploadResult.error) {
        setSubmitError(uploadResult.error);
        setIsSubmitting(false);
        return;
      }
      finalCoverImageUrl = uploadResult.url || "";
    }

    const formDataToSend = new FormData();
    formDataToSend.append("title", formData.title);
    formDataToSend.append("slug", formData.slug);
    formDataToSend.append("excerpt", formData.excerpt);
    formDataToSend.append("body", formData.body);
    formDataToSend.append("district", formData.district);
    formDataToSend.append("category", formData.category);
    formDataToSend.append("reading", formData.reading);
    formDataToSend.append("tags", formData.tags);
    formDataToSend.append("action", action);
    if (finalCoverImageUrl) {
      formDataToSend.append("featured_image", finalCoverImageUrl);
    }

    if (draftId) {
      formDataToSend.append("id", draftId);
    }

    try {
      if (draftId) {
        await updateStoryAction(formDataToSend);
      } else {
        await createStoryAction(formDataToSend);
      }
      
      // Success - show success message and redirect
      setSubmitSuccess(true);
      setTimeout(() => {
        router.push("/stories/my-stories");
      }, 1500);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to save story");
      setIsSubmitting(false);
    }
  };

  return (
    <form className="space-y-5" onSubmit={(e) => e.preventDefault()}>
      {submitSuccess && (
        <div className="rounded-lg bg-green-50 border border-green-200 p-4 text-sm text-green-700">
          ✓ Story submitted successfully! Redirecting to My Stories...
        </div>
      )}
      {submitError && (
        <div className="rounded-lg bg-spice/10 border border-spice/20 p-4 text-sm text-spice">
          {submitError}
        </div>
      )}

      <div>
        <label className="mb-1 block text-sm font-medium text-ink" htmlFor="title">
          Title *
        </label>
        <input
          id="title"
          name="title"
          placeholder="A weekend in Wayanad…"
          value={formData.title}
          onChange={(e) => setFormData({ ...formData, title: e.target.value })}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none placeholder:text-ink-soft/50 focus:border-kerala-green"
          required
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-ink" htmlFor="slug">
          Slug *
        </label>
        <input
          id="slug"
          name="slug"
          placeholder="a-weekend-in-wayanad"
          value={formData.slug}
          onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none placeholder:text-ink-soft/50 focus:border-kerala-green"
          required
        />
        <p className="mt-1 text-xs text-ink-soft">
          This will be used in the URL: /stories/{formData.slug || "your-slug"}
        </p>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-ink" htmlFor="excerpt">
          Excerpt
        </label>
        <input
          id="excerpt"
          name="excerpt"
          placeholder="One or two lines that tease the story"
          value={formData.excerpt}
          onChange={(e) => setFormData({ ...formData, excerpt: e.target.value })}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none placeholder:text-ink-soft/50 focus:border-kerala-green"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-ink" htmlFor="cover">
          Cover image
        </label>
        <div className="space-y-2">
          <input
            id="cover"
            name="cover"
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                setCoverImage(file);
                // Create preview
                const reader = new FileReader();
                reader.onloadend = () => {
                  setCoverImageUrl(reader.result as string);
                };
                reader.readAsDataURL(file);
              }
            }}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-kerala-green"
            disabled={isUploading}
          />
          {uploadError && (
            <p className="text-xs text-spice">
              {uploadError}{" "}
              {uploadError === CONNECT_MSG && (
                <a className="underline" href={driveConnectUrl("/stories/write")}>
                  Connect Google Drive
                </a>
              )}
            </p>
          )}
          {coverImageUrl && (
            <div className="relative aspect-[16/10] overflow-hidden rounded-lg bg-sand-light">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={coverImageUrl}
                alt="Cover preview"
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setCoverImage(null);
                  setCoverImageUrl("");
                }}
                className="absolute right-2 top-2 rounded-full bg-black/50 px-3 py-1 text-xs font-medium text-white hover:bg-black/70"
              >
                Remove
              </button>
            </div>
          )}
          <p className="text-xs text-ink-soft">
            JPEG, PNG, or WebP (max 5MB)
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-ink" htmlFor="category">
            Category
          </label>
          <select
            id="category"
            name="category"
            value={formData.category}
            onChange={(e) => setFormData({ ...formData, category: e.target.value })}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-kerala-green"
          >
            <option value="">General</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-ink" htmlFor="district">
            District
          </label>
          <select
            id="district"
            name="district"
            value={formData.district}
            onChange={(e) => setFormData({ ...formData, district: e.target.value })}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-kerala-green"
          >
            <option value="">Anywhere</option>
            {districts.map((d) => (
              <option key={d.id} value={d.slug}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-ink" htmlFor="reading">
            Reading time (minutes)
          </label>
          <input
            id="reading"
            name="reading"
            type="number"
            min={1}
            value={formData.reading}
            onChange={(e) => setFormData({ ...formData, reading: e.target.value })}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-kerala-green"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-ink" htmlFor="tags">
          Tags (comma separated)
        </label>
        <input
          id="tags"
          name="tags"
          placeholder="trekking, monsoon, tea"
          value={formData.tags}
          onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none placeholder:text-ink-soft/50 focus:border-kerala-green"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-ink" htmlFor="body">
          Story *
        </label>
        <textarea
          id="body"
          name="body"
          rows={12}
          placeholder="Tell us everything…"
          value={formData.body}
          onChange={(e) => setFormData({ ...formData, body: e.target.value })}
          className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm outline-none placeholder:text-ink-soft/50 focus:border-kerala-green min-h-[300px]"
          required
        />
        <p className="mt-1 text-xs text-ink-soft">
          You can use basic markdown: **bold**, *italic*, # headings
        </p>
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => handleSubmit("draft")}
          disabled={isSubmitting || !formData.title || !formData.body}
          className="rounded-full border border-ink/15 px-5 py-2 text-sm font-medium text-ink-soft transition-colors hover:border-kerala-green hover:text-kerala-green disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? "Saving..." : "Save draft"}
        </button>
        <button
          type="button"
          onClick={() => handleSubmit("publish")}
          disabled={isSubmitting || !formData.title || !formData.body}
          className="rounded-full bg-kerala-green px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-kerala-green-light disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? "Submitting..." : "Submit for review"}
        </button>
      </div>
    </form>
  );
}
