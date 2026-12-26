import type { Metadata } from "next";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import SubmitBusinessForm from "./SubmitBusinessForm";

export const metadata: Metadata = {
  title: "Add a Hotel or Restaurant",
  description: "Suggest a hotel, homestay or restaurant for Kerala Explorers Hub.",
};

export default async function SubmitBusinessPage() {
  const user = await getSessionUser();
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-3xl font-semibold text-ink">Add a hotel or restaurant</h1>
      <p className="mt-2 text-sm text-ink-soft">
        Submissions are reviewed by our team before anything is published. Accurate coordinates help us show your
        business to travellers within 5 km of nearby destinations.
      </p>
      {user ? (
        <SubmitBusinessForm />
      ) : (
        <p className="mt-8 rounded-2xl bg-card-beige shadow-card p-6 text-sm text-ink-soft">
          Please{" "}
          <Link href="/login?next=/submit-business" className="font-semibold text-spice">
            sign in
          </Link>{" "}
          to submit a business.
        </p>
      )}
    </div>
  );
}
