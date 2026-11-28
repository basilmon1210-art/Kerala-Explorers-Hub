import { requireRole } from "@/lib/auth";
import { PageTitle } from "@/components/admin/ui";
import { fetchSuggestions, countSuggestions } from "@/services/suggestionService";
import SuggestionsDashboard from "./SuggestionsDashboard";
import Loading from "@/components/admin/Loading";

export const dynamic = "force-dynamic";

export default async function AdminSuggestionsPage() {
  await requireRole("admin", "moderator");

  const [newSuggestions, approvedSuggestions, rejectedSuggestions, pendingCount, approvedCount, rejectedCount] = await Promise.all([
    fetchSuggestions({ status: "submitted", limit: 50 }),
    fetchSuggestions({ status: "approved", limit: 50 }),
    fetchSuggestions({ status: "rejected", limit: 50 }),
    countSuggestions({ status: "submitted" }),
    countSuggestions({ status: "approved" }),
    countSuggestions({ status: "rejected" }),
  ]);

  if (!newSuggestions || !approvedSuggestions || !rejectedSuggestions) {
    return <Loading />;
  }

  return (
    <div>
      <PageTitle title="Suggestions" subtitle="Review and manage user-submitted content suggestions" />
      <SuggestionsDashboard
        initialSuggestions={newSuggestions}
        approvedSuggestions={approvedSuggestions}
        rejectedSuggestions={rejectedSuggestions}
        pendingCount={pendingCount}
        approvedCount={approvedCount}
        rejectedCount={rejectedCount}
      />
    </div>
  );
}
