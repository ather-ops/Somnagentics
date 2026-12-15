-- Atlas runtime configuration seeds.
-- Apply after db/015_atlas_digests.sql.
-- These values mirror server/atlas-config.js. Re-running this migration does not
-- overwrite operator changes; tests compare the two sources for drift.
-- Board lists are intentionally empty until approved source tokens are supplied.

CREATE TABLE IF NOT EXISTS public.atlas_config (
  config_key text PRIMARY KEY CHECK (char_length(config_key) BETWEEN 1 AND 80),
  config_value jsonb NOT NULL
    CHECK (jsonb_typeof(config_value) IN ('object', 'array', 'string', 'number', 'boolean')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.atlas_config (config_key, config_value) VALUES
  ('default_timezone', '"Asia/Kolkata"'::jsonb),
  ('digest_interval_hours', '6'::jsonb),
  ('default_slot_times', '["00:00","06:00","12:00","18:00"]'::jsonb),
  ('default_threshold', '80'::jsonb),
  ('description_cap', '2500'::jsonb),
  ('min_description_chars', '80'::jsonb),
  ('max_digest_jobs', '10'::jsonb),
  ('max_job_skills', '20'::jsonb),
  ('max_explanation_chars', '240'::jsonb),
  ('match_weights', '{"skills":35,"experience":20,"role":20,"location":15,"employment":10}'::jsonb),
  ('status_thresholds', '{"strong":85,"potential":70}'::jsonb),
  ('trusted_ats_hosts', '["boards.greenhouse.io","job-boards.greenhouse.io","boards-api.greenhouse.io","jobs.lever.co","api.lever.co"]'::jsonb),
  ('source_hosts', '{"greenhouse":"boards-api.greenhouse.io","lever":"api.lever.co"}'::jsonb),
  ('source_lists', '{"greenhouse":[],"lever":[]}'::jsonb),
  ('employment_types', '["internship","full-time","part-time","contract"]'::jsonb),
  ('experience_level_aliases', '{"student / fresher":"entry","fresher":"entry","student":"entry","entry":"entry","1-3 years":"mid","1 to 3 years":"mid","junior":"mid","mid":"mid","3+ years":"senior","3 plus years":"senior","experienced":"senior","senior":"senior"}'::jsonb),
  ('seniority_allowances', '{"entry":["entry"],"mid":["entry","mid"],"senior":["entry","mid","senior"]}'::jsonb),
  ('seniority_required_years', '{"entry":0,"mid":2,"senior":5}'::jsonb),
  ('skill_vocabulary', '["python","sql","pandas","numpy","excel","statistics","tableau","power bi","dbt","spark","airflow","data analysis","business analysis","product analytics","experimentation","machine learning","deep learning","nlp","computer vision","pytorch","tensorflow","scikit-learn","rag","llm","prompt engineering","javascript","typescript","react","next.js","vue","angular","html","css","tailwind","node.js","java","go","rust","ruby","php","swift","kotlin","android","ios","fastapi","rest apis","graphql","postgresql","mongodb","redis","kafka","docker","kubernetes","terraform","aws","azure","gcp","linux","bash","git","ci/cd","testing","jest","playwright","accessibility","devops","cybersecurity","penetration testing","soc 2","c","c++","c#",".net","figma","ux design","ui design","user research","design systems","technical writing","seo","sem","copywriting","content strategy","email marketing","google analytics","hubspot","salesforce","crm","market research","sales","business development","customer success","technical support","project management","scrum","agile","jira","stakeholder management","operations","supply chain","procurement","logistics","inventory management","finance","financial modelling","accounting","bookkeeping","payroll","quickbooks","recruiting","people operations","teaching","curriculum design","translation","public policy","legal research","contract review","nursing","clinical research","pharmacovigilance","medical writing","product management"]'::jsonb),
  ('scam_patterns', '["registration\\s+fee","training\\s+fee","security\\s+deposit","pay(?:ment)?\\s+(?:a|any)\\s+fee","upfront\\s+(?:payment|fee)","whats\\s?app","telegram","no\\s+interview","interview\\s+not\\s+required","send\\s+(?:us\\s+)?money","bank\\s+(?:account|details)","guaranteed\\s+(?:job|placement|income)"]'::jsonb)
ON CONFLICT (config_key) DO NOTHING;

ALTER TABLE public.atlas_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.atlas_config FROM anon, authenticated;

COMMENT ON TABLE public.atlas_config IS
  'Operator-editable Atlas weights, thresholds, vocabularies, host allowlists and board lists.';
COMMENT ON COLUMN public.atlas_config.config_value IS
  'JSONB configuration value. Never store secrets, tokens, or personal data here.';
