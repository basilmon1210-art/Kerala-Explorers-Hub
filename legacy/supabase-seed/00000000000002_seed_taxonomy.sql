-- ============================================================================
-- KERALA EXPLORER HUB — Seed: Taxonomy (v2 schema)
-- Districts (14) · Categories (10) · Subcategories (50)
-- Idempotent: safe to re-run (on conflict do nothing).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Districts (all 14) — coordinates are district HQ towns; population/area per
-- Census 2011 (approximate).
-- ---------------------------------------------------------------------------
insert into public.districts
  (name, slug, description, best_season, latitude, longitude, population, area, nearest_airport)
values
  ('Alappuzha', 'alappuzha',
   'The "Venice of the East" — a lattice of canals, lagoons and below-sea-level paddy fields where houseboats drift past coir villages and snake-boat racecourses.',
   'November – February', 9.4981, 76.3388,
   'Approx. 2.12 million', '1,414 km²', 'Cochin International Airport (COK)'),
  ('Ernakulam', 'ernakulam',
   'Kerala''s commercial heartbeat, anchored by Kochi — a 600-year-old spice port where Portuguese, Dutch, Jewish and Chinese legacies share the streets with a thriving art scene.',
   'October – March', 9.9312, 76.2673,
   'Approx. 3.28 million', '3,068 km²', 'Cochin International Airport (COK)'),
  ('Idukki', 'idukki',
   'The high ranges: mist-wrapped tea estates of Munnar, the wildlife-rich forests of Thekkady, and some of the highest peaks in the Western Ghats.',
   'September – May', 9.8494, 76.9702,
   'Approx. 1.11 million', '4,358 km²', 'Cochin International Airport (COK)'),
  ('Kannur', 'kannur',
   'The land of looms and lores — Theyyam ritual performances, colonial forts, and Kerala''s only drive-in beach along an unhurried Malabar coastline.',
   'November – March', 11.8745, 75.3704,
   'Approx. 2.52 million', '2,966 km²', 'Kannur International Airport (CNN)'),
  ('Kasaragod', 'kasaragod',
   'Kerala''s northernmost district, crowned by the sea-facing Bekal Fort and threaded by the unspoiled Valiyaparamba backwaters.',
   'November – March', 12.4996, 74.9869,
   'Approx. 1.31 million', '1,992 km²', 'Kannur International Airport (CNN)'),
  ('Kollam', 'kollam',
   'Gateway to the backwaters on Ashtamudi Lake — an ancient cashew and spice trading port ringed by canals, lighthouses and forest waterfalls.',
   'November – March', 8.8932, 76.6141,
   'Approx. 2.63 million', '2,491 km²', 'Trivandrum International Airport (TRV)'),
  ('Kottayam', 'kottayam',
   'The land of letters, latex and lakes — Kumarakom''s bird-rich shores of Vembanad Lake meet rubber plantations climbing into the hills.',
   'September – March', 9.5916, 76.5222,
   'Approx. 1.97 million', '2,208 km²', 'Cochin International Airport (COK)'),
  ('Kozhikode', 'kozhikode',
   'The city of truth and taste — where Vasco da Gama landed in 1498, dhows are still built by hand at Beypore, and Malabar cuisine reaches its peak.',
   'October – March', 11.2588, 75.7804,
   'Approx. 3.09 million', '2,344 km²', 'Calicut International Airport (CCJ)'),
  ('Malappuram', 'malappuram',
   'Hills, rivers and teak country — a culturally rich district along the Bharathappuzha with deep Mamankam-era history and legendary biriyani.',
   'October – March', 11.0510, 76.0711,
   'Approx. 4.11 million', '3,550 km²', 'Calicut International Airport (CCJ)'),
  ('Palakkad', 'palakkad',
   'The granary of Kerala — palmyra-fringed paddy plains guarded by Tipu''s fort, opening through the Palakkad Gap to Silent Valley''s pristine rainforest.',
   'September – March', 10.7867, 76.6548,
   'Approx. 2.81 million', '4,480 km²', 'Cochin International Airport (COK)'),
  ('Pathanamthitta', 'pathanamthitta',
   'The pilgrim capital — home to Sabarimala, the Aranmula boat race, and forested river country on the Pamba.',
   'November – February', 9.2648, 76.7870,
   'Approx. 1.20 million', '2,637 km²', 'Trivandrum International Airport (TRV)'),
  ('Thiruvananthapuram', 'thiruvananthapuram',
   'The capital city of gentle hills and golden shores — Sree Padmanabhaswamy Temple, the cliffs of Varkala, and the crescent coves of Kovalam.',
   'October – March', 8.5241, 76.9366,
   'Approx. 3.30 million', '2,192 km²', 'Trivandrum International Airport (TRV)'),
  ('Thrissur', 'thrissur',
   'The cultural capital — the thunder of Thrissur Pooram, the classical arts of Kerala Kalamandalam, and the roar of Athirappilly falls.',
   'September – March', 10.5276, 76.2144,
   'Approx. 3.12 million', '3,032 km²', 'Cochin International Airport (COK)'),
  ('Wayanad', 'wayanad',
   'A green plateau in the clouds — prehistoric petroglyphs at Edakkal, wildlife corridors linking three states, and peaks, lakes and waterfalls in every direction.',
   'September – May', 11.6854, 76.1320,
   'Approx. 0.82 million', '2,131 km²', 'Kannur International Airport (CNN)')
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Categories (10)
-- ---------------------------------------------------------------------------
insert into public.categories (name, slug, icon, description, display_order, is_active) values
  ('Beaches', 'beaches', 'waves',
   'Golden shores of the Arabian Sea — from dramatic laterite cliffs to quiet fishing coves.', 1, true),
  ('Temples', 'temples', 'landmark',
   'Sacred architecture and living traditions — from hilltop shrines to grand gopurams.', 2, true),
  ('Waterfalls', 'waterfalls', 'droplets',
   'Monsoon-fed cascades tumbling out of the Western Ghats.', 3, true),
  ('Backwaters', 'backwaters', 'ship',
   'The emerald network of lakes, canals and lagoons that defines Kerala.', 4, true),
  ('Wildlife Sanctuaries', 'wildlife-sanctuaries', 'trees',
   'Tiger reserves, national parks and bird sanctuaries across the Ghats and wetlands.', 5, true),
  ('Festivals', 'festivals', 'party-popper',
   'Poorams, boat races, Theyyam and Onam — the living calendar of Kerala.', 6, true),
  ('Arts & Culture', 'arts-culture', 'drama',
   'Kathakali, Kalaripayattu, palaces, forts and heritage quarters.', 7, true),
  ('Ayurveda & Wellness', 'ayurveda-wellness', 'leaf',
   'The birthplace of Ayurveda — resorts, therapies and yoga retreats.', 8, true),
  ('Culinary', 'culinary', 'utensils',
   'Sadhya feasts, Malabar biriyani, karimeen fry and toddy-shop classics.', 9, true),
  ('Hill Stations', 'hill-stations', 'mountain',
   'Cool, misty escapes in the high ranges — tea, spice and cloud forests.', 10, true)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Subcategories — display_order = row position within its category
-- ---------------------------------------------------------------------------
insert into public.subcategories (name, slug, category_id, display_order)
select v.name, v.slug, c.id, v.display_order
from (values
  -- Beaches
  ('Kovalam',                    'kovalam',                    'beaches',              1),
  ('Varkala',                    'varkala',                    'beaches',              2),
  ('Cherai',                     'cherai',                     'beaches',              3),
  ('Marari',                     'marari',                     'beaches',              4),
  ('Bekal',                      'bekal',                      'beaches',              5),
  ('Drive-in Beaches',           'drive-in-beaches',           'beaches',              6),
  ('Urban Beaches',              'urban-beaches',              'beaches',              7),
  -- Temples
  ('Padmanabhaswamy Temple',     'padmanabhaswamy-temple',     'temples',              1),
  ('Guruvayur Temple',           'guruvayur-temple',           'temples',              2),
  ('Sabarimala',                 'sabarimala',                 'temples',              3),
  ('Shiva Temples',              'shiva-temples',              'temples',              4),
  ('Krishna Temples',            'krishna-temples',            'temples',              5),
  ('Devi Temples',               'devi-temples',               'temples',              6),
  -- Waterfalls
  ('Athirappilly',               'athirappilly',               'waterfalls',           1),
  ('Meenmutty',                  'meenmutty',                  'waterfalls',           2),
  ('Thommankuthu',               'thommankuthu',               'waterfalls',           3),
  ('Monsoon Waterfalls',         'monsoon-waterfalls',         'waterfalls',           4),
  -- Backwaters
  ('Alleppey Houseboats',        'alleppey-houseboats',        'backwaters',           1),
  ('Kumarakom',                  'kumarakom',                  'backwaters',           2),
  ('Kollam Backwaters',          'kollam-backwaters',          'backwaters',           3),
  ('Island Villages',            'island-villages',            'backwaters',           4),
  -- Wildlife Sanctuaries
  ('Periyar Tiger Reserve',      'periyar-tiger-reserve',      'wildlife-sanctuaries', 1),
  ('Wayanad Wildlife Sanctuary', 'wayanad-wildlife-sanctuary', 'wildlife-sanctuaries', 2),
  ('National Parks',             'national-parks',             'wildlife-sanctuaries', 3),
  ('Bird Sanctuaries',           'bird-sanctuaries',           'wildlife-sanctuaries', 4),
  ('Elephant Camps',             'elephant-camps',             'wildlife-sanctuaries', 5),
  -- Festivals
  ('Thrissur Pooram',            'thrissur-pooram',            'festivals',            1),
  ('Onam',                       'onam',                       'festivals',            2),
  ('Theyyam',                    'theyyam',                    'festivals',            3),
  ('Boat Races',                 'boat-races',                 'festivals',            4),
  -- Arts & Culture
  ('Kathakali',                  'kathakali',                  'arts-culture',         1),
  ('Mohiniyattam',               'mohiniyattam',               'arts-culture',         2),
  ('Kalaripayattu',              'kalaripayattu',              'arts-culture',         3),
  ('Museums & Palaces',          'museums-palaces',            'arts-culture',         4),
  ('Heritage Quarters',          'heritage-quarters',          'arts-culture',         5),
  ('Forts & Monuments',          'forts-monuments',            'arts-culture',         6),
  -- Ayurveda & Wellness
  ('Ayurvedic Resorts',          'ayurvedic-resorts',          'ayurveda-wellness',    1),
  ('Massage Therapy',            'massage-therapy',            'ayurveda-wellness',    2),
  ('Yoga Centers',               'yoga-centers',               'ayurveda-wellness',    3),
  -- Culinary
  ('Sadhya',                     'sadhya',                     'culinary',             1),
  ('Karimeen Fry',               'karimeen-fry',               'culinary',             2),
  ('Puttu',                      'puttu',                      'culinary',             3),
  ('Banana Chips',               'banana-chips',               'culinary',             4),
  ('Seafood',                    'seafood',                    'culinary',             5),
  ('Malabar Cuisine',            'malabar-cuisine',            'culinary',             6),
  -- Hill Stations
  ('Munnar',                     'munnar',                     'hill-stations',        1),
  ('Wayanad Hills',              'wayanad-hills',              'hill-stations',        2),
  ('Ponmudi',                    'ponmudi',                    'hill-stations',        3),
  ('Vagamon',                    'vagamon',                    'hill-stations',        4),
  ('Nelliyampathy',              'nelliyampathy',              'hill-stations',        5)
) as v(name, slug, category_slug, display_order)
join public.categories c on c.slug = v.category_slug
on conflict (category_id, slug) do nothing;
