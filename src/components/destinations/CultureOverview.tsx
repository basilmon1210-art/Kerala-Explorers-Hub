import DestinationGallery from "@/components/destinations/DestinationGallery";
import type { DestinationGalleryItem, DestinationWithRelations } from "@/types/entities";

const traditions = new Map([
  ["kathakali-kerala-kathakali-centre", [
    "Kathakali", "A singer carries the words of the story while the actor shapes each line with hand gestures, facial expressions and the movement of the eyes. The chenda and maddalam mark changes in pace and emotion.",
    "Follow the eyes before the hands. A single glance can establish where an unseen character stands. The raised white border around the face, called chutti, makes subtle movements easier to read from a distance.",
  ]],
  ["kalaripayattu-cvn-kalari", [
    "Kalaripayattu", "Training in a kalari begins with body control. Students practise low stances, kicks and linked sequences before progressing to paired work with wooden weapons and, later, metal ones.",
    "Watch the feet during a change of direction. The fighter shifts weight into a low stance before the upper body turns. In paired sequences, the distance between the two students matters as much as speed.",
  ]],
  ["kannur-handloom-weaving", [
    "Kannur handloom weaving", "A handloom holds long warp threads under tension. The weaver presses the treadles to separate them, passes the shuttle through the gap and packs each new row of weft against the last.",
    "Look for the edge where the shuttle turns. The evenness of that narrow line reflects how consistently the weaver controls the tension. A striped warp can run the full length of a cloth.",
  ]],
  ["theyyam-parassinikadavu", [
    "Theyyam", "In North Malabar, Theyyam is an act of worship rooted in a shrine and its community. Song, percussion, painted faces and costume tell the story of a particular deity. At Parassinikadavu that story centres on Muthappan.",
    "Listen for the change from sung narrative to the rhythm that accompanies movement. Devotees may approach for blessings. Follow the shrine’s customs and ask permission before taking photographs.",
  ]],
  ["kerala-kalamandalam", [
    "Learning the classical arts", "At Kerala Kalamandalam, dancers, actors, vocalists and percussionists study distinct parts of the same performance. A student may practise a short phrase repeatedly, refining the timing of a gesture against a drum pattern.",
    "In the koothambalam, notice the relationship between the space for the actor and the musicians. A change of rhythm can shift the mood of a scene before the actor takes another step.",
  ]],
]);

export default function CultureOverview({ dest, gallery }: {
  dest: DestinationWithRelations;
  gallery: DestinationGalleryItem[];
}) {
  const tradition = traditions.get(dest.slug);
  const introduction = tradition?.[1] || dest.description || dest.short_description;
  return (
    <div className="space-y-8">
      <section className="max-w-3xl">
        <h2 className="font-display text-2xl font-bold text-kerala-green">{tradition?.[0] || dest.name}</h2>
        <p className="mt-3 text-lg leading-relaxed">{introduction}</p>
      </section>
      {tradition && (
        <section className="max-w-3xl rounded-2xl bg-card-beige shadow-card p-6">
          <h2 className="font-display text-xl text-kerala-green-dark">What to notice</h2>
          <p className="mt-2 leading-relaxed">{tradition[2]}</p>
        </section>
      )}
      {dest.history && (
        <section className="max-w-3xl">
          <h2 className="font-display text-xl text-kerala-green">History and heritage</h2>
          <p className="mt-2 leading-relaxed">{dest.history}</p>
        </section>
      )}
      <DestinationGallery images={gallery} destinationName={dest.name} />
    </div>
  );
}
