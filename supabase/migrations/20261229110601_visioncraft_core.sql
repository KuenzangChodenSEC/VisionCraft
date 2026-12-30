-- ============================================================
-- VisionCraft AI — core schema
-- ============================================================

CREATE TYPE public.user_role AS ENUM ('user', 'admin');

-- ---------- profiles ----------
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  phone text,
  role public.user_role NOT NULL DEFAULT 'user'::public.user_role,
  display_name text,
  avatar_url text,
  bio text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, phone, role)
  VALUES (NEW.id, NEW.email, NEW.phone, 'user'::public.user_role);
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

CREATE FUNCTION public.get_user_role(uid uuid)
RETURNS public.user_role
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = uid;
$$;

CREATE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_touch_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ---------- characters ----------
CREATE TABLE public.characters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  appearance text,
  clothing text,
  facial_features text,
  reference_image_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX characters_owner_idx ON public.characters (owner_id, created_at DESC);

CREATE TRIGGER characters_touch_updated_at
  BEFORE UPDATE ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ---------- generations ----------
CREATE TABLE public.generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('video', 'image')),
  mode text NOT NULL DEFAULT 'text-to-video',
  prompt text NOT NULL,
  negative_prompt text,
  model text,
  aspect_ratio text,
  resolution text,
  duration integer,
  fps integer,
  seed bigint,
  style text,
  camera_motion text,
  character_id uuid REFERENCES public.characters(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'succeeded', 'failed')),
  provider text,
  provider_task_id text,
  output_url text,
  thumbnail_url text,
  error_message text,
  is_public boolean NOT NULL DEFAULT false,
  is_favorite boolean NOT NULL DEFAULT false,
  likes_count integer NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX generations_owner_idx ON public.generations (owner_id, created_at DESC);
CREATE INDEX generations_public_idx ON public.generations (is_public, created_at DESC) WHERE is_public = true;
CREATE INDEX generations_task_idx ON public.generations (provider_task_id);

CREATE TRIGGER generations_touch_updated_at
  BEFORE UPDATE ON public.generations
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ---------- projects (video editor) ----------
CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  timeline jsonb NOT NULL DEFAULT '{}'::jsonb,
  thumbnail_url text,
  duration numeric NOT NULL DEFAULT 0,
  is_public boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX projects_owner_idx ON public.projects (owner_id, updated_at DESC);

CREATE TRIGGER projects_touch_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ---------- saved prompts ----------
CREATE TABLE public.saved_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  prompt text NOT NULL,
  category text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX saved_prompts_owner_idx ON public.saved_prompts (owner_id, created_at DESC);

-- ---------- likes ----------
CREATE TABLE public.likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  generation_id uuid NOT NULL REFERENCES public.generations(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, generation_id)
);

CREATE INDEX likes_generation_idx ON public.likes (generation_id);

CREATE FUNCTION public.sync_generation_likes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.generations SET likes_count = likes_count + 1 WHERE id = NEW.generation_id;
    RETURN NEW;
  END IF;
  UPDATE public.generations SET likes_count = GREATEST(likes_count - 1, 0) WHERE id = OLD.generation_id;
  RETURN OLD;
END;
$$;

CREATE TRIGGER likes_sync_count
  AFTER INSERT OR DELETE ON public.likes
  FOR EACH ROW EXECUTE FUNCTION public.sync_generation_likes();

-- ---------- curated showcase ----------
CREATE TABLE public.showcase_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  prompt text NOT NULL,
  media_url text NOT NULL,
  media_type text NOT NULL DEFAULT 'image' CHECK (media_type IN ('image', 'video')),
  style text,
  author_label text NOT NULL DEFAULT 'VisionCraft Curated',
  likes_count integer NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- RLS
-- ============================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.characters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.showcase_items ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY "Admins have full access to profiles" ON public.profiles
  FOR ALL TO authenticated USING (public.get_user_role(auth.uid()) = 'admin'::public.user_role)
  WITH CHECK (public.get_user_role(auth.uid()) = 'admin'::public.user_role);

CREATE POLICY "Users can view their own profile" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id)
  WITH CHECK (role IS NOT DISTINCT FROM public.get_user_role(auth.uid()));

-- characters
CREATE POLICY "Owners manage characters" ON public.characters
  FOR ALL TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Admins manage all characters" ON public.characters
  FOR ALL TO authenticated USING (public.get_user_role(auth.uid()) = 'admin'::public.user_role)
  WITH CHECK (public.get_user_role(auth.uid()) = 'admin'::public.user_role);

-- generations
CREATE POLICY "Guests read public generations" ON public.generations
  FOR SELECT TO anon USING (is_public = true);

CREATE POLICY "Users read own or public generations" ON public.generations
  FOR SELECT TO authenticated USING (owner_id = auth.uid() OR is_public = true);

CREATE POLICY "Users insert own generations" ON public.generations
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Users update own generations" ON public.generations
  FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Users delete own generations" ON public.generations
  FOR DELETE TO authenticated USING (owner_id = auth.uid());

CREATE POLICY "Admins manage all generations" ON public.generations
  FOR ALL TO authenticated USING (public.get_user_role(auth.uid()) = 'admin'::public.user_role)
  WITH CHECK (public.get_user_role(auth.uid()) = 'admin'::public.user_role);

-- projects
CREATE POLICY "Owners manage projects" ON public.projects
  FOR ALL TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Admins manage all projects" ON public.projects
  FOR ALL TO authenticated USING (public.get_user_role(auth.uid()) = 'admin'::public.user_role)
  WITH CHECK (public.get_user_role(auth.uid()) = 'admin'::public.user_role);

-- saved prompts
CREATE POLICY "Owners manage saved prompts" ON public.saved_prompts
  FOR ALL TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Admins manage all saved prompts" ON public.saved_prompts
  FOR ALL TO authenticated USING (public.get_user_role(auth.uid()) = 'admin'::public.user_role)
  WITH CHECK (public.get_user_role(auth.uid()) = 'admin'::public.user_role);

-- likes
CREATE POLICY "Users read own likes" ON public.likes
  FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE POLICY "Users insert own likes" ON public.likes
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users delete own likes" ON public.likes
  FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE POLICY "Admins manage all likes" ON public.likes
  FOR ALL TO authenticated USING (public.get_user_role(auth.uid()) = 'admin'::public.user_role)
  WITH CHECK (public.get_user_role(auth.uid()) = 'admin'::public.user_role);

-- showcase
CREATE POLICY "Anyone reads showcase" ON public.showcase_items
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admins manage showcase" ON public.showcase_items
  FOR ALL TO authenticated USING (public.get_user_role(auth.uid()) = 'admin'::public.user_role)
  WITH CHECK (public.get_user_role(auth.uid()) = 'admin'::public.user_role);

-- ---------- public view ----------
CREATE VIEW public.public_profiles AS
  SELECT id, role, display_name, avatar_url FROM public.profiles;

-- ---------- storage policies ----------
CREATE POLICY "Public read generated media" ON storage.objects
  FOR SELECT TO anon, authenticated USING (bucket_id = 'generated-media');

CREATE POLICY "Public read user uploads" ON storage.objects
  FOR SELECT TO anon, authenticated USING (bucket_id = 'user-uploads');

CREATE POLICY "Users upload own media" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'user-uploads' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users update own media" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'user-uploads' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users delete own media" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'user-uploads' AND (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- curated seed ----------
INSERT INTO public.showcase_items (title, prompt, media_url, media_type, style, author_label, likes_count, sort_order) VALUES
('Neon Reverie', 'Cinematic close-up portrait of a woman lit by violet and cyan neon, shallow depth of field, 85mm lens, volumetric haze, film grain', 'https://miaoda-site-img.s3cdn.medo.dev/images/KLing_049336dc-9d92-4e49-b2b4-9e89519ad17e.jpg', 'image', 'Cinematic', 'VisionCraft Curated', 248, 1),
('Midnight Velocity', 'Futuristic sports car carving through a rain-slicked city at night, long exposure light trails, anamorphic flares, teal and magenta grade', 'https://miaoda-site-img.s3cdn.medo.dev/images/KLing_766a1bd8-cbd2-405e-827e-99143c6b7dc7.jpg', 'image', 'Cinematic', 'VisionCraft Curated', 193, 2),
('Above the Silence', 'Aerial drone shot gliding over a mist-filled mountain forest at dawn, layered ridges fading into fog, soft golden rim light', 'https://miaoda-site-img.s3cdn.medo.dev/images/KLing_7649ff45-8787-4bbb-95b1-fbb17463f788.jpg', 'image', 'Realistic', 'VisionCraft Curated', 311, 3);
