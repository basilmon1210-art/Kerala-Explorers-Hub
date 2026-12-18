import type { Metadata } from "next";
import PageHero from "@/components/common/PageHero";
import DistrictExplorer from "@/components/districts/DistrictExplorer";
import { tileImage } from "@/lib/images";
import { fetchDistricts } from "@/services/taxonomyService";
import { fetchDestinationCountsByDistrict } from "@/services/destinationService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kerala Districts",
  description:
    "Explore all 14 districts of Kerala, each with its unique culture and attractions.",
};

export default async function DistrictsPage() {
  const [districts, destinationCounts] = await Promise.all([
    fetchDistricts(),
    fetchDestinationCountsByDistrict(),
  ]);

  return (
    <div>
      <PageHero
        crumb="Districts"
        title="Kerala Districts"
        subtitle="Explore all 14 districts of Kerala, each with its unique culture and attractions"
        image={tileImage("kerala-districts", 1600, 600)}
      />
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <DistrictExplorer
          districts={districts}
          destinationCounts={destinationCounts}
        />
      </div>
    </div>
  );
}
