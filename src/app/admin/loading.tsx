import Loading from "@/components/admin/Loading";

/**
 * Shown instantly while an admin page loads, so clicking a sidebar link
 * gives immediate feedback instead of the screen appearing frozen.
 */
export default function AdminLoading() {
  return <Loading />;
}
