import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Loader2, LogOut, RefreshCw, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/components/common/PageHeader';
import { UploadDropzone } from '@/components/common/UploadDropzone';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/db/supabase';
import { ASPECT_RATIOS, STYLE_PRESETS } from '@/lib/constants';
import { updateProfile } from '@/services/api';

const PREF_ASPECT_KEY = 'visioncraft.defaultAspectRatio';
const PREF_STYLE_KEY = 'visioncraft.defaultStyle';

type EngineState = 'checking' | 'online' | 'auth' | 'unconfigured' | 'degraded' | 'offline';

interface EngineResult {
  state: EngineState;
  detail: string;
}

const ENGINES = [
  {
    id: 'image-generation-submit',
    label: 'Image engine',
    description: 'Text-to-image, image-to-image and multi-reference composition.',
  },
  {
    id: 'video-generation-submit',
    label: 'Video engine',
    description: 'Text-to-video, image-to-video and multi-shot storyboards.',
  },
  {
    id: 'prompt-assistant',
    label: 'Prompt assistant',
    description: 'Prompt rewriting and creative suggestions.',
  },
];

const STATE_META: Record<EngineState, { label: string; dot: string; text: string }> = {
  checking: { label: 'Checking', dot: 'bg-muted-foreground', text: 'text-muted-foreground' },
  online: { label: 'Reachable', dot: 'bg-success', text: 'text-success' },
  auth: { label: 'Auth required', dot: 'bg-warning', text: 'text-warning' },
  unconfigured: { label: 'Not configured', dot: 'bg-warning', text: 'text-warning' },
  degraded: { label: 'Degraded', dot: 'bg-warning', text: 'text-warning' },
  offline: { label: 'Unreachable', dot: 'bg-destructive', text: 'text-destructive' },
};

/** Probe an edge function with an empty payload and classify the response. */
async function probeEngine(name: string): Promise<EngineResult> {
  try {
    const { error } = await supabase.functions.invoke(name, { body: {} });
    if (!error) {
      return { state: 'online', detail: 'Reachable — answered the probe request.' };
    }
    const status = (error as { context?: Response }).context?.status;
    if (status === 401) return { state: 'auth', detail: 'Reachable — sign-in required.' };
    if (status === 404) return { state: 'offline', detail: 'Function is not deployed on this project.' };
    if (status === 503) return { state: 'unconfigured', detail: 'Engine not configured on this deployment.' };
    if (status === 400 || status === 200) {
      return { state: 'online', detail: 'Reachable — rejected the probe payload as expected.' };
    }
    if (status === 402 || status === 429) {
      return { state: 'degraded', detail: 'Gateway reachable, the upstream engine is rate limiting right now.' };
    }
    if (status === 502) {
      return { state: 'degraded', detail: 'Gateway reachable, the upstream engine returned an error.' };
    }
    return { state: 'degraded', detail: status ? `Unexpected response (${status}).` : error.message };
  } catch (error) {
    return { state: 'offline', detail: (error as Error).message };
  }
}

export default function SettingsPage() {
  const navigate = useNavigate();
  const { user, profile, refreshProfile, updatePassword, signOut } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [profileErrors, setProfileErrors] = useState<{ displayName?: string; bio?: string }>({});
  const [savingProfile, setSavingProfile] = useState(false);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<{ password?: string; confirm?: string }>({});
  const [savingPassword, setSavingPassword] = useState(false);

  const [engineResults, setEngineResults] = useState<Record<string, EngineResult>>({});
  const [checkingEngines, setCheckingEngines] = useState(false);

  const [defaultAspect, setDefaultAspect] = useState('16:9');
  const [defaultStyle, setDefaultStyle] = useState('cinematic');

  const accountEmail = profile?.email ?? user?.email ?? '—';

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.display_name ?? '');
    setBio(profile.bio ?? '');
    setAvatarUrl(profile.avatar_url ?? null);
  }, [profile]);

  useEffect(() => {
    setDefaultAspect(localStorage.getItem(PREF_ASPECT_KEY) ?? '16:9');
    setDefaultStyle(localStorage.getItem(PREF_STYLE_KEY) ?? 'cinematic');
  }, []);

  const runEngineCheck = useCallback(async () => {
    setCheckingEngines(true);
    setEngineResults(
      Object.fromEntries(
        ENGINES.map((engine) => [engine.id, { state: 'checking', detail: 'Probing the gateway…' }] as const),
      ),
    );
    const results = await Promise.all(
      ENGINES.map(async (engine) => [engine.id, await probeEngine(engine.id)] as const),
    );
    setEngineResults(Object.fromEntries(results));
    setCheckingEngines(false);
  }, []);

  useEffect(() => {
    void runEngineCheck();
  }, [runEngineCheck]);

  const handleProfileSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) {
      toast.error('Sign in to update your profile');
      return;
    }

    const next: { displayName?: string; bio?: string } = {};
    const name = displayName.trim();
    if (name.length < 2) next.displayName = 'Use at least 2 characters.';
    else if (name.length > 40) next.displayName = 'Keep the display name under 40 characters.';
    if (bio.trim().length > 240) next.bio = 'Keep the bio under 240 characters.';
    setProfileErrors(next);
    if (Object.keys(next).length) return;

    setSavingProfile(true);
    try {
      await updateProfile(user.id, {
        display_name: name,
        bio: bio.trim() || null,
        avatar_url: avatarUrl,
      });
      await refreshProfile();
      toast.success('Profile updated');
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next: { password?: string; confirm?: string } = {};
    if (password.length < 8) next.password = 'Use at least 8 characters.';
    if (confirmPassword !== password) next.confirm = 'Passwords do not match.';
    setPasswordErrors(next);
    if (Object.keys(next).length) return;

    setSavingPassword(true);
    const { error } = await updatePassword(password);
    setSavingPassword(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setPassword('');
    setConfirmPassword('');
    setPasswordErrors({});
    toast.success('Password updated');
  };

  const handleAspectChange = (value: string) => {
    setDefaultAspect(value);
    localStorage.setItem(PREF_ASPECT_KEY, value);
    toast.success('Default aspect ratio saved');
  };

  const handleStyleChange = (value: string) => {
    setDefaultStyle(value);
    localStorage.setItem(PREF_STYLE_KEY, value);
    toast.success('Default style saved');
  };

  const clearPreferences = () => {
    localStorage.removeItem(PREF_ASPECT_KEY);
    localStorage.removeItem(PREF_STYLE_KEY);
    setDefaultAspect('16:9');
    setDefaultStyle('cinematic');
    toast.success('Local preferences cleared');
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Studio"
        title="Settings"
        description="Manage your profile, password, engine health and studio defaults."
      />

      {/* ------------------------------------------------------------- profile */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Profile</CardTitle>
          <CardDescription>How you appear across the studio and the community gallery.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleProfileSave} className="space-y-5">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-[180px_minmax(0,1fr)]">
              <UploadDropzone
                label="Avatar"
                hint="PNG, JPG or WEBP up to 20MB"
                value={avatarUrl}
                onChange={setAvatarUrl}
              />

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="display-name">Display name</Label>
                  <Input
                    id="display-name"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    placeholder="Your studio name"
                    className="h-12 md:h-9"
                  />
                  {profileErrors.displayName && <p className="text-xs text-destructive">{profileErrors.displayName}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="bio">Bio</Label>
                  <Textarea
                    id="bio"
                    value={bio}
                    onChange={(event) => setBio(event.target.value)}
                    rows={3}
                    placeholder="A line about the work you make"
                    className="resize-y"
                  />
                  <div className="flex items-start justify-between gap-2">
                    {profileErrors.bio ? (
                      <p className="text-xs text-destructive">{profileErrors.bio}</p>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">Shown on your public creations.</span>
                    )}
                    <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{bio.length}/240</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="account-email">Account email</Label>
                  <Input id="account-email" value={accountEmail} readOnly disabled className="h-12 md:h-9" />
                  <p className="text-[11px] text-muted-foreground">Your sign-in address. It cannot be changed here.</p>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={savingProfile} className="h-12 md:h-9">
                {savingProfile ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                Save profile
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* ------------------------------------------------------------ security */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Security</CardTitle>
          <CardDescription>Set a new password for your account.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePasswordSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="new-password">New password</Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  className="h-12 md:h-9"
                />
                {passwordErrors.password && <p className="text-xs text-destructive">{passwordErrors.password}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm-password">Confirm password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Repeat the new password"
                  className="h-12 md:h-9"
                />
                {passwordErrors.confirm && <p className="text-xs text-destructive">{passwordErrors.confirm}</p>}
              </div>
            </div>

            <p className="text-pretty text-[11px] leading-relaxed text-muted-foreground">
              You stay signed in on this device after the change. Other sessions keep their current password until
              they sign in again.
            </p>

            <div className="flex justify-end">
              <Button type="submit" variant="outline" disabled={savingPassword} className="h-12 md:h-9">
                {savingPassword ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <KeyRound className="mr-2 h-4 w-4" />
                )}
                Update password
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* -------------------------------------------------------- engine status */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="text-base">Engine status</CardTitle>
              <CardDescription>Live probe of the generation functions behind the studio.</CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-10 md:h-8"
              onClick={() => void runEngineCheck()}
              disabled={checkingEngines}
            >
              <RefreshCw className={`mr-2 h-3.5 w-3.5 ${checkingEngines ? 'animate-spin' : ''}`} />
              Re-run check
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {ENGINES.map((engine) => {
            const result = engineResults[engine.id] ?? {
              state: 'checking' as EngineState,
              detail: 'Waiting for the probe…',
            };
            const meta = STATE_META[result.state];
            return (
              <div
                key={engine.id}
                className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-3"
              >
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${meta.dot}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium">{engine.label}</p>
                    <span className={`text-[11px] font-medium uppercase tracking-wide ${meta.text}`}>
                      {meta.label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-pretty text-xs leading-relaxed text-muted-foreground">{result.detail}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground/80">{engine.description}</p>
                </div>
              </div>
            );
          })}

          <p className="text-pretty text-[11px] leading-relaxed text-muted-foreground">
            Generation runs on the platform gateway, so no provider keys ever reach the browser. A self-hosted
            ComfyUI or FastAPI backend can be plugged in later by pointing these functions at your own endpoint.
          </p>
        </CardContent>
      </Card>

      {/* --------------------------------------------------------- preferences */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Preferences</CardTitle>
          <CardDescription>Defaults applied when you open the video and image studios.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="default-aspect">Default aspect ratio</Label>
              <Select value={defaultAspect} onValueChange={handleAspectChange}>
                <SelectTrigger id="default-aspect" className="h-12 md:h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ASPECT_RATIOS.map((ratio) => (
                    <SelectItem key={ratio.id} value={ratio.id}>
                      {ratio.label} · {ratio.hint}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="default-style">Default style</Label>
              <Select value={defaultStyle} onValueChange={handleStyleChange}>
                <SelectTrigger id="default-style" className="h-12 md:h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STYLE_PRESETS.map((preset) => (
                    <SelectItem key={preset.id} value={preset.id}>
                      {preset.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] leading-relaxed text-muted-foreground">Stored in this browser only.</p>
            <Button variant="outline" size="sm" className="h-10 md:h-8" onClick={clearPreferences}>
              <Trash2 className="mr-2 h-3.5 w-3.5" />
              Clear local preferences
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ------------------------------------------------------------- account */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Account</CardTitle>
          <CardDescription>Session details for this device.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <p className="text-pretty text-xs leading-relaxed text-muted-foreground">
              VisionCraft is free to use. There are no credits, subscriptions or quotas — every render is unlimited.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{profile?.display_name ?? 'Signed in'}</p>
              <p className="truncate text-xs text-muted-foreground">{accountEmail}</p>
            </div>
            <Button variant="outline" className="h-12 md:h-9" onClick={() => void handleSignOut()}>
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
