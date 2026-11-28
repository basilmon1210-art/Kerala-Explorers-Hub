"use client";

import { useState } from "react";
import { Badge, GlassCard, actionBtn } from "@/components/admin/ui";
import type { SuggestionWithRelations, SuggestionStatus, SuggestionType } from "@/types/entities";
import {
  claimSuggestionAction,
  approveSuggestionAction,
  rejectSuggestionAction,
  requestSuggestionChangesAction,
  deleteSuggestionAction,
} from "@/app/admin/actions";

interface SuggestionsDashboardProps {
  initialSuggestions: SuggestionWithRelations[];
  approvedSuggestions: SuggestionWithRelations[];
  rejectedSuggestions: SuggestionWithRelations[];
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
}

type Tab = "new" | "preview" | "completed";
type CompletedFilter = "approved" | "rejected" | "all";

export default function SuggestionsDashboard({
  initialSuggestions,
  approvedSuggestions,
  rejectedSuggestions,
  pendingCount,
  approvedCount,
  rejectedCount,
}: SuggestionsDashboardProps) {
  const [activeTab, setActiveTab] = useState<Tab>("new");
  const [completedFilter, setCompletedFilter] = useState<CompletedFilter>("all");
  const [selectedSuggestion, setSelectedSuggestion] = useState<SuggestionWithRelations | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionWithRelations[]>(initialSuggestions);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleClaim = async (id: string) => {
    setIsProcessing(true);
    const formData = new FormData();
    formData.append("id", id);
    await claimSuggestionAction(formData);
    setSuggestions(suggestions.filter((s) => s.id !== id));
    setIsProcessing(false);
  };

  const handleApprove = async (editedData?: Record<string, unknown>) => {
    if (!selectedSuggestion) return;
    setIsProcessing(true);
    const formData = new FormData();
    formData.append("id", selectedSuggestion.id);
    if (editedData) {
      formData.append("edited_data", JSON.stringify(editedData));
    }
    await approveSuggestionAction(formData);
    setSelectedSuggestion(null);
    setActiveTab("new");
    setIsProcessing(false);
  };

  const handleReject = async (reason: string) => {
    if (!selectedSuggestion) return;
    setIsProcessing(true);
    const formData = new FormData();
    formData.append("id", selectedSuggestion.id);
    formData.append("reason", reason);
    await rejectSuggestionAction(formData);
    setSelectedSuggestion(null);
    setActiveTab("new");
    setIsProcessing(false);
  };

  const handleRequestChanges = async (notes: string) => {
    if (!selectedSuggestion) return;
    setIsProcessing(true);
    const formData = new FormData();
    formData.append("id", selectedSuggestion.id);
    formData.append("notes", notes);
    await requestSuggestionChangesAction(formData);
    setSelectedSuggestion(null);
    setActiveTab("new");
    setIsProcessing(false);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this suggestion?")) return;
    setIsProcessing(true);
    const formData = new FormData();
    formData.append("id", id);
    await deleteSuggestionAction(formData);
    setSuggestions(suggestions.filter((s) => s.id !== id));
    setIsProcessing(false);
  };

  const getStatusBadge = (status: SuggestionStatus) => {
    switch (status) {
      case "submitted":
        return <Badge tone="neutral">Submitted</Badge>;
      case "under_review":
        return <Badge tone="sand">Under Review</Badge>;
      case "claimed":
        return <Badge tone="orange">Claimed</Badge>;
      case "approved":
        return <Badge tone="green">Approved</Badge>;
      case "rejected":
        return <Badge tone="red">Rejected</Badge>;
      case "needs_changes":
        return <Badge tone="orange">Needs Changes</Badge>;
      default:
        return null;
    }
  };

  const getTypeLabel = (type: SuggestionType) => {
    const labels: Record<SuggestionType, string> = {
      category: "Category",
      subcategory: "Subcategory",
      destination: "Destination",
      food: "Food",
      festival: "Festival",
      other: "Other",
    };
    return labels[type] || type;
  };

  const getCompletedSuggestions = () => {
    switch (completedFilter) {
      case "approved":
        return approvedSuggestions;
      case "rejected":
        return rejectedSuggestions;
      case "all":
        return [...approvedSuggestions, ...rejectedSuggestions];
      default:
        return [];
    }
  };

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <GlassCard>
          <p className="text-2xl font-semibold text-white">{pendingCount}</p>
          <p className="text-sm text-white/60">Pending Review</p>
        </GlassCard>
        <GlassCard>
          <p className="text-2xl font-semibold text-green-400">{approvedCount}</p>
          <p className="text-sm text-white/60">Approved</p>
        </GlassCard>
        <GlassCard>
          <p className="text-2xl font-semibold text-red-400">{rejectedCount}</p>
          <p className="text-sm text-white/60">Rejected</p>
        </GlassCard>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-white/10 pb-4">
        <button
          onClick={() => setActiveTab("new")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "new"
              ? "bg-white/10 text-white"
              : "text-white/60 hover:text-white"
          }`}
        >
          New Suggestions ({pendingCount})
        </button>
        <button
          onClick={() => setActiveTab("preview")}
          disabled={!selectedSuggestion}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "preview"
              ? "bg-white/10 text-white"
              : "text-white/60 hover:text-white disabled:opacity-50"
          }`}
        >
          Preview {selectedSuggestion && `(${selectedSuggestion.title})`}
        </button>
        <button
          onClick={() => setActiveTab("completed")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "completed"
              ? "bg-white/10 text-white"
              : "text-white/60 hover:text-white"
          }`}
        >
          Completed ({approvedCount + rejectedCount})
        </button>
      </div>

      {/* Content */}
      {activeTab === "new" && (
        <GlassCard className="p-0">
          {suggestions.length === 0 ? (
            <div className="py-12 text-center text-white/40">No pending suggestions</div>
          ) : (
            <div className="divide-y divide-white/10">
              {suggestions.map((suggestion) => (
                <div
                  key={suggestion.id}
                  className="flex items-center justify-between p-4 hover:bg-white/5"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3">
                      {getStatusBadge(suggestion.status)}
                      <h3 className="font-medium text-white">{suggestion.title}</h3>
                      <Badge tone="sand">{getTypeLabel(suggestion.suggestion_type)}</Badge>
                    </div>
                    <div className="mt-1 flex items-center gap-4 text-sm text-white/60">
                      <span>{suggestion.user?.full_name || suggestion.user?.email || "Unknown"}</span>
                      <span>·</span>
                      <span>{new Date(suggestion.created_at).toLocaleDateString()}</span>
                      {suggestion.claimed_by_user && (
                        <>
                          <span>·</span>
                          <span className="text-orange-400">
                            Claimed by {suggestion.claimed_by_user.full_name || suggestion.claimed_by_user.username}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setSelectedSuggestion(suggestion)}
                      className={actionBtn}
                    >
                      Preview
                    </button>
                    {!suggestion.claimed_by && (
                      <button
                        onClick={() => handleClaim(suggestion.id)}
                        disabled={isProcessing}
                        className="rounded-lg border border-kerala-green/30 px-3 py-1.5 text-sm font-medium text-kerala-green transition-colors hover:bg-kerala-green/10 disabled:opacity-50"
                      >
                        Claim
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      )}

      {activeTab === "preview" && selectedSuggestion && (
        <SuggestionPreview
          suggestion={selectedSuggestion}
          onApprove={handleApprove}
          onReject={handleReject}
          onRequestChanges={handleRequestChanges}
          onDelete={() => handleDelete(selectedSuggestion.id)}
          isProcessing={isProcessing}
        />
      )}

      {activeTab === "completed" && (
        <GlassCard className="p-6">
          <div className="mb-4 flex gap-2">
            <button
              onClick={() => setCompletedFilter("all")}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                completedFilter === "all"
                  ? "bg-white/10 text-white"
                  : "text-white/60 hover:text-white"
              }`}
            >
              All ({approvedCount + rejectedCount})
            </button>
            <button
              onClick={() => setCompletedFilter("approved")}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                completedFilter === "approved"
                  ? "bg-white/10 text-white"
                  : "text-white/60 hover:text-white"
              }`}
            >
              Approved ({approvedCount})
            </button>
            <button
              onClick={() => setCompletedFilter("rejected")}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                completedFilter === "rejected"
                  ? "bg-white/10 text-white"
                  : "text-white/60 hover:text-white"
              }`}
            >
              Rejected ({rejectedCount})
            </button>
          </div>
          <div className="divide-y divide-white/10">
            {getCompletedSuggestions().length === 0 ? (
              <div className="py-8 text-center text-white/40">No completed suggestions</div>
            ) : (
              getCompletedSuggestions().map((suggestion) => (
                <div
                  key={suggestion.id}
                  className="flex items-center justify-between p-4 hover:bg-white/5"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3">
                      {getStatusBadge(suggestion.status)}
                      <h3 className="font-medium text-white">{suggestion.title}</h3>
                      <Badge tone="sand">{getTypeLabel(suggestion.suggestion_type)}</Badge>
                    </div>
                    <div className="mt-1 flex items-center gap-4 text-sm text-white/60">
                      <span>{suggestion.user?.full_name || suggestion.user?.email || "Unknown"}</span>
                      <span>·</span>
                      <span>{new Date(suggestion.created_at).toLocaleDateString()}</span>
                      {suggestion.reviewed_by_user && (
                        <>
                          <span>·</span>
                          <span className="text-white/80">
                            Reviewed by {suggestion.reviewed_by_user.full_name || suggestion.reviewed_by_user.username}
                          </span>
                        </>
                      )}
                    </div>
                    {suggestion.rejection_reason && (
                      <div className="mt-2 text-sm text-red-300">
                        Rejection reason: {suggestion.rejection_reason}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </GlassCard>
      )}
    </div>
  );
}

function SuggestionPreview({
  suggestion,
  onApprove,
  onReject,
  onRequestChanges,
  onDelete,
  isProcessing,
}: {
  suggestion: SuggestionWithRelations;
  onApprove: (editedData?: Record<string, unknown>) => void;
  onReject: (reason: string) => void;
  onRequestChanges: (notes: string) => void;
  onDelete: () => void;
  isProcessing: boolean;
}) {
  const [rejectionReason, setRejectionReason] = useState("");
  const [changeNotes, setChangeNotes] = useState("");
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [showChangesDialog, setShowChangesDialog] = useState(false);

  return (
    <GlassCard className="p-6">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h2 className="text-xl font-semibold text-white">{suggestion.title}</h2>
          <div className="mt-2 flex items-center gap-3 text-sm text-white/60">
            <span>Submitted by {suggestion.user?.full_name || suggestion.user?.email}</span>
            <span>·</span>
            <span>{new Date(suggestion.created_at).toLocaleString()}</span>
          </div>
        </div>
        <button
          onClick={() => onDelete()}
          className="rounded-lg border border-red-400/30 px-3 py-1.5 text-sm font-medium text-red-300 transition-colors hover:bg-red-500/10"
        >
          Delete
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <h3 className="mb-2 text-sm font-medium text-white/80">Description</h3>
          <p className="text-white/70">{suggestion.description}</p>
        </div>

        {suggestion.data && Object.keys(suggestion.data).length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-medium text-white/80">Additional Information</h3>
            <pre className="overflow-auto rounded-lg bg-white/5 p-4 text-xs text-white/70">
              {JSON.stringify(suggestion.data, null, 2)}
            </pre>
          </div>
        )}

        {suggestion.district && (
          <div>
            <h3 className="mb-2 text-sm font-medium text-white/80">District</h3>
            <p className="text-white/70">{suggestion.district.name}</p>
          </div>
        )}

        {suggestion.category && (
          <div>
            <h3 className="mb-2 text-sm font-medium text-white/80">Category</h3>
            <p className="text-white/70">{suggestion.category.name}</p>
          </div>
        )}

        {suggestion.tags && suggestion.tags.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-medium text-white/80">Tags</h3>
            <div className="flex flex-wrap gap-2">
              {suggestion.tags.map((tag) => (
                <span key={tag} className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/80">
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}

        {suggestion.images && suggestion.images.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-medium text-white/80">Images</h3>
            <div className="grid grid-cols-4 gap-2">
              {suggestion.images.map((img, idx) => (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  key={idx}
                  src={img}
                  alt={`Image ${idx + 1}`}
                  className="aspect-square rounded-lg object-cover"
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="mt-6 flex gap-3 border-t border-white/10 pt-6">
        <button
          onClick={() => onApprove()}
          disabled={isProcessing}
          className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-green-700 disabled:opacity-50"
        >
          Approve
        </button>
        <button
          onClick={() => setShowRejectDialog(true)}
          disabled={isProcessing}
          className="rounded-lg border border-red-400/30 px-4 py-2 text-sm font-medium text-red-300 transition-colors hover:bg-red-500/10 disabled:opacity-50"
        >
          Reject
        </button>
        <button
          onClick={() => setShowChangesDialog(true)}
          disabled={isProcessing}
          className="rounded-lg border border-orange-400/30 px-4 py-2 text-sm font-medium text-orange-300 transition-colors hover:bg-orange-500/10 disabled:opacity-50"
        >
          Request Changes
        </button>
      </div>

      {showRejectDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <GlassCard className="w-full max-w-md p-6">
            <h3 className="mb-4 text-lg font-semibold text-white">Reject Suggestion</h3>
            <textarea
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Reason for rejection..."
              className="w-full rounded-lg border border-white/10 bg-white/5 p-3 text-sm text-white outline-none focus:border-white/30"
              rows={4}
            />
            <div className="mt-4 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowRejectDialog(false);
                  setRejectionReason("");
                }}
                className="rounded-lg px-4 py-2 text-sm font-medium text-white/60 transition-colors hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onReject(rejectionReason);
                  setShowRejectDialog(false);
                  setRejectionReason("");
                }}
                disabled={!rejectionReason.trim() || isProcessing}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
              >
                Reject
              </button>
            </div>
          </GlassCard>
        </div>
      )}

      {showChangesDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <GlassCard className="w-full max-w-md p-6">
            <h3 className="mb-4 text-lg font-semibold text-white">Request Changes</h3>
            <textarea
              value={changeNotes}
              onChange={(e) => setChangeNotes(e.target.value)}
              placeholder="What changes are needed?"
              className="w-full rounded-lg border border-white/10 bg-white/5 p-3 text-sm text-white outline-none focus:border-white/30"
              rows={4}
            />
            <div className="mt-4 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowChangesDialog(false);
                  setChangeNotes("");
                }}
                className="rounded-lg px-4 py-2 text-sm font-medium text-white/60 transition-colors hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onRequestChanges(changeNotes);
                  setShowChangesDialog(false);
                  setChangeNotes("");
                }}
                disabled={!changeNotes.trim() || isProcessing}
                className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-orange-700 disabled:opacity-50"
              >
                Request Changes
              </button>
            </div>
          </GlassCard>
        </div>
      )}
    </GlassCard>
  );
}
