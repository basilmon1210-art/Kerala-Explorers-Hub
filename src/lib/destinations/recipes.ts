type Recipe = {
  intro: string;
  title: string;
  yield: string;
  time: string;
  ingredients: string[];
  steps: string[];
  serving: string;
};

export const recipes: Readonly<Record<string, Recipe>> = {
  "karimeen-trail-kumarakom": {
    intro: "In the backwaters of Kerala, cooks wrap pearl spot in a banana leaf with a thick shallot masala. The leaf traps steam while the hot pan browns the spice paste against the skin.",
    title: "Banana-leaf pearl spot",
    yield: "Serves 2", time: "20 min prep · 25 min cooking",
    ingredients: [
      "2 cleaned whole pearl spot, about 250 g each", "2 banana-leaf squares, about 35 cm across",
      "1 tbsp lime juice, ½ tsp turmeric and ¾ tsp salt", "2 tsp Kashmiri chilli powder, divided",
      "3 tbsp coconut oil", "12 shallots, thinly sliced", "1 tbsp each minced garlic and ginger",
      "1 green chilli, slit, and 1 sprig curry leaves", "1 ripe tomato, chopped", "¼ cup thick coconut milk",
    ],
    steps: [
      "Pat the fish dry and cut three shallow slits across each side. Rub in the lime juice, turmeric, half the salt and 1 tsp chilli powder. Refrigerate for 15 minutes.",
      "Wash and dry the leaves. Pass each over a warm pan until glossy and flexible. Cut out any stiff rib. Use baking parchment if banana leaves are unavailable.",
      "Heat 2 tbsp oil in a wide pan over medium heat. Sear the fish for 2 minutes on each side, then lift out carefully. The centre will still be undercooked.",
      "Add the remaining oil and cook the shallots for 5 minutes until golden. Stir in the ginger, garlic, green chilli and curry leaves for a minute. Add the remaining chilli powder, tomato and salt. Cook until the tomato breaks down.",
      "Stir in the coconut milk and simmer until the paste holds its shape. Spread a quarter on each leaf, lay a fish on top and divide the remaining paste between them. Fold the sides in to seal.",
      "Place the parcels seam down in the pan. Cover and cook over medium-low heat for 5 to 7 minutes per side, until the thickest flesh reaches 63°C and flakes easily. Open away from your face to release the steam.",
    ],
    serving: "Serve in the opened leaf with matta rice, lime wedges and sliced shallots.",
  },
  "malabar-cuisine-trail-kozhikode": {
    intro: "Small, fragrant jeerakasala rice gives Thalassery-style biriyani its distinctive texture. The rice and chicken masala cook separately before a final spell under a tight lid lets the aromas mingle.",
    title: "Malabar chicken dum biriyani",
    yield: "Serves 4", time: "30 min prep · 55 min cooking",
    ingredients: [
      "600 g bone-in chicken pieces", "2 cups jeerakasala rice, rinsed and drained",
      "½ cup plain yoghurt, 1 tbsp lime juice and ½ tsp turmeric", "1½ tsp salt, divided, plus more to taste",
      "3 large onions, thinly sliced", "3 tbsp ghee and 2 tbsp oil",
      "2 tbsp ginger-garlic paste and 3 crushed green chillies", "2 tomatoes, chopped",
      "1½ tsp biriyani masala and ½ tsp black pepper", "½ cup chopped mint and coriander",
      "4 cardamom pods, 4 cloves and a 5 cm cinnamon stick", "3 cups hot water", "2 tbsp each cashews and raisins",
    ],
    steps: [
      "Coat the chicken with yoghurt, lime, turmeric and ¾ tsp salt. Refrigerate for 25 minutes while you prepare the onions.",
      "Heat the oil and 1 tbsp ghee in a heavy pot. Fry the cashews until pale gold and the raisins until plump. Remove both. Fry one onion until crisp and brown, then drain on a plate.",
      "Soften the other onions in the same pot for 8 minutes. Add the ginger-garlic paste and chillies. After a minute, add the tomatoes, pepper and 1 tsp biriyani masala. Cook until pulpy.",
      "Add the chicken with its marinade. Cover and simmer for 20 to 25 minutes, stirring occasionally, until the thickest piece reaches 74°C away from the bone. Uncover and reduce any watery gravy to a thick coating. Stir in half the herbs.",
      "In a second pan, warm the remaining ghee with the whole spices for 30 seconds. Stir in the drained rice for 2 minutes. Add the hot water and remaining salt. Cover and cook on low for 8 to 10 minutes, until the water is absorbed and the grains are just firm.",
      "Spread the rice over the chicken. Scatter the remaining masala, herbs, fried onion, cashews and raisins on top. Cover tightly and cook over the lowest heat for 12 minutes. Rest off the heat for 10 minutes before lifting portions from the bottom.",
    ],
    serving: "Serve with onion raita and lime pickle. A glass of black tea with lemon is a traditional finish.",
  },
  "sadhya-experience-tvm": {
    intro: "Sadhya is a vegetarian feast served on a banana leaf. A spoonful of tangy pachadi, a dry thoran and a mellow coconut-rich avial each bring a different texture to the rice. This recipe makes avial, one part of the spread.",
    title: "Sadhya-style avial",
    yield: "Serves 6 as a side", time: "20 min prep · 20 min cooking",
    ingredients: [
      "150 g each raw plantain, carrot, ash gourd and yellow cucumber", "100 g long beans",
      "½ tsp turmeric and ¾ tsp salt", "½ cup water, plus a splash if needed",
      "1 cup freshly grated coconut", "½ tsp cumin seeds and 2 green chillies",
      "½ cup slightly sour plain yoghurt, whisked", "2 sprigs curry leaves", "1 tbsp virgin coconut oil",
    ],
    steps: [
      "Peel the plantain, carrot and gourds. Remove the soft seeds from the gourds. Cut the vegetables and beans into even batons about 5 cm long so they hold their shape.",
      "Put the carrot and plantain in a wide pan with the turmeric, salt and water. Cover and simmer for 5 minutes.",
      "Layer the beans, ash gourd and cucumber on top. Cook covered for 6 to 8 minutes until a knife slides through with a little resistance. Add a spoonful of water only if the pan starts to dry.",
      "Pulse the coconut, cumin and chillies with 2 tbsp of the cooking liquid to a coarse paste. Leave small flecks of coconut for texture.",
      "Fold the paste and half the curry leaves gently through the vegetables. Cook uncovered for 3 minutes until the coconut clings to each piece.",
      "Turn off the heat and wait until bubbling stops. Fold in the yoghurt without boiling it. Crush the remaining curry leaves between your palms, scatter them over the avial and drizzle with coconut oil. Cover for 5 minutes.",
    ],
    serving: "For a small sadhya, put avial, thoran, pickle and pappadam along the upper edge of a washed banana leaf. Serve rice below with parippu, then sambar. Finish with payasam.",
  },
  "toddy-shop-cuisine-alappuzha": {
    intro: "Kappa and meen curry pair soft, coconut-seasoned cassava with a sharp red fish curry. Kudampuli, a dried sour fruit smoked over a hearth, gives the gravy its deep tang.",
    title: "Kappa and kudampuli fish curry",
    yield: "Serves 4", time: "20 min prep · 35 min cooking",
    ingredients: [
      "750 g peeled sweet cassava, fresh or frozen", "½ cup grated coconut, ½ tsp cumin seeds and 2 green chillies",
      "500 g cleaned firm fish steaks, such as kingfish", "2 small pieces kudampuli soaked in ½ cup warm water for 15 minutes",
      "2 tbsp coconut oil", "½ tsp mustard seeds and ¼ tsp fenugreek seeds",
      "8 sliced shallots, 1 tbsp sliced ginger and 5 sliced garlic cloves", "2 sprigs curry leaves",
      "1 tbsp Kashmiri chilli powder, 1 tsp hot chilli powder and ½ tsp turmeric",
      "1¼ tsp salt, divided, plus more to taste", "1 cup water for the gravy, plus water for boiling",
    ],
    steps: [
      "Use only sweet cassava sold for cooking. Remove all peel and the pink layer beneath it. Cut into small chunks, split out the tough centre and rinse. Never taste raw cassava.",
      "Boil the cassava uncovered in plenty of fresh water for 20 to 30 minutes until completely soft. Drain and discard all cooking water. Follow package directions for frozen cassava.",
      "Meanwhile mix the chilli powders and half the turmeric with 3 tbsp water to make a paste. Heat the oil in a wide pot. Let the mustard seeds pop, then add fenugreek and one sprig of curry leaves.",
      "Add shallots, ginger and garlic. Cook for 5 minutes until golden. Lower the heat and stir in the spice paste for a minute. Add the kudampuli with its soaking water, the cup of fresh water and ¾ tsp salt. Simmer for 6 minutes.",
      "Lay the fish in a single layer. Cover and simmer gently for 8 to 12 minutes until the thickest piece reaches 63°C and flakes easily. Swirl the pot instead of stirring to keep the steaks intact.",
      "Crush coconut, cumin, green chillies and the remaining turmeric together. Fold into the drained cassava with the remaining salt, curry leaves and 2 tbsp fresh water. Cover on low heat for 4 minutes, then mash lightly.",
    ],
    serving: "Spoon the hot kappa beside the fish. Ladle the sour gravy over it just before eating.",
  },
};
