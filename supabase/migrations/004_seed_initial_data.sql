-- PSSMx Expols (Police Secondary School Minna, 2014 Set)
-- Migration 004: Initial Seed Data

-- 1. Default Site Settings (editable from Admin -> Website Content)
INSERT INTO public.site_settings (key, value)
VALUES
  ('general', '{
    "platform_name": "PSSMx Expols",
    "institution": "Police Secondary School, Minna",
    "alumni_set": "2014 Set",
    "motto": "Courage and Perseverance",
    "registration_mode": "open",
    "monthly_dues": 1000,
    "dues_start_year": 2026,
    "dues_start_month": 7
  }'::jsonb),
  ('hero', '{
    "headline": "One School. One Set. A Lifetime of Brotherhood.",
    "subheadline": "Welcome to PSSMx Expols, the digital community of Police Secondary School Minna, 2014 Set. Reconnecting classmates, preserving memories and building a stronger community together.",
    "hero_image": "/images/pss-gate.jpg",
    "secondary_image": "/images/pss-parade.jpg"
  }'::jsonb),
  ('about', '{
    "story": "Born on the parade grounds and classrooms of Police Secondary School, Minna, the Class of 2014 shares an unbreakable bond forged through discipline, camaraderie, and shared dreams. PSSMx Expols is our official digital home—built to keep every classmate connected across Nigeria and the diaspora, preserve our cherished memories, and drive transparent collective growth.",
    "mission": "To foster lifelong unity among the 2014 graduating set of Police Secondary School, Minna through mutual support, transparent financial stewardship, and impactful community initiatives.",
    "vision": "A thriving, accountable, and deeply connected alumni brotherhood where every member is empowered and no classmate is left behind.",
    "values": [
      {"title": "Brotherhood & Unity", "description": "Standing together in celebration, service, and times of need—once a soldier, always a soldier."},
      {"title": "Financial Transparency", "description": "Every naira contributed since July 2026 is tracked in an open ledger accessible to all registered members."},
      {"title": "Courage & Perseverance", "description": "Carrying forward the timeless motto of Police Secondary School, Minna in our careers and communities."},
      {"title": "Preserving Heritage", "description": "Keeping our shared school days, achievements, and friendships alive for generations."}
    ]
  }'::jsonb),
  ('contact', '{
    "email": "secretariat@pssmxexpols2014.org",
    "phone": "+234 800 000 2014",
    "address": "Police Secondary School, Minna, Niger State, Nigeria",
    "bank_name": "First Bank of Nigeria",
    "account_name": "PSSMx Expols 2014 Alumni",
    "account_number": "2014000000",
    "whatsapp_link": "",
    "instagram_link": "",
    "facebook_link": ""
  }'::jsonb),
  ('footer', '{
    "about_text": "Official alumni association platform for the 2014 Graduating Set of Police Secondary School, Minna.",
    "copyright": "© 2026 PSSMx Expols — Police Secondary School Minna, 2014 Set. All rights reserved."
  }'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 2. Default Gallery Categories
INSERT INTO public.gallery_categories (name, slug, description, display_order)
VALUES
  ('School Days', 'school-days', 'Everyday life, classrooms, and campus moments at PSS Minna.', 1),
  ('Class Memories', 'class-memories', 'Classmates, study groups, and house memories.', 2),
  ('Graduation', 'graduation', 'Passing out parade and 2014 graduation celebrations.', 3),
  ('Alumni Gatherings', 'alumni-gatherings', 'Hangouts, meetups, and chapter gatherings.', 4),
  ('Reunions', 'reunions', 'Official 2014 Set reunions and anniversaries.', 5),
  ('Other Memories', 'other-memories', 'Special moments and throwbacks.', 6)
ON CONFLICT (slug) DO NOTHING;

-- 3. Default Gallery Photos from Supporting Documents
INSERT INTO public.gallery (category_id, title, caption, image_url, is_featured, display_order)
SELECT c.id, v.title, v.caption, v.image_url, v.is_featured, v.display_order
FROM (VALUES
  ('school-days', 'Police Secondary School, Minna Main Gate', 'The iconic blue, yellow, and green gate of our alma mater — Courage and Perseverance.', '/images/pss-gate.jpg', true, 1),
  ('graduation', 'Once a Soldier is Always a Soldier', 'Regimental passing out parade formation — discipline and pride of the 2014 Set.', '/images/pss-parade.jpg', true, 2),
  ('class-memories', 'SS1C Class & Form Master', 'Classmates in green berets outside SS1C classroom at PSS Minna.', '/images/pss-class-ss1c.jpg', true, 3),
  ('graduation', 'Class of 2014 Ceremonial Group', 'Unforgettable ceremonial day smiles with the full squad.', '/images/pss-graduation.jpg', true, 4),
  ('other-memories', 'PSS Minna Throwback Collage', 'A collection of treasured memories from our years in Minna.', '/images/pss-collage.jpg', true, 5)
) AS v(slug, title, caption, image_url, is_featured, display_order)
JOIN public.gallery_categories c ON c.slug = v.slug
WHERE NOT EXISTS (SELECT 1 FROM public.gallery WHERE image_url = v.image_url);

-- 4. Default Community Chat Groups
INSERT INTO public.chat_groups (name, description, group_type, is_default)
VALUES
  ('PSSMx Expols – 2014 General Community', 'Official general discussion room for all verified members of the 2014 Set.', 'general', true),
  ('Welfare Committee', 'Coordinating member welfare, support, and outreach initiatives.', 'committee', false),
  ('Event Planning', 'Planning reunions, hangouts, and anniversary events.', 'committee', false),
  ('Exco & Admin Room', 'Private coordination channel for administrators and finance officers.', 'admin', false)
ON CONFLICT DO NOTHING;
