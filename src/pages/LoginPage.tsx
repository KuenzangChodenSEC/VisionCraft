import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Clapperboard, Image as ImageIcon, Loader2, Sparkles, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

const HIGHLIGHTS = [
  { icon: Clapperboard, title: 'Text & image to video', copy: 'Cinematic clips with real camera language.' },
  { icon: ImageIcon, title: 'Studio-grade images', copy: 'Inpaint, outpaint, upscale, remove backgrounds.' },
  { icon: Wand2, title: 'Character consistency', copy: 'Reuse the same face across every scene.' },
];

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { signInWithUsername, signUpWithUsername, requestPasswordReset } = useAuth();

  const [tab, setTab] = useState('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetName, setResetName] = useState('');
  const [resetSending, setResetSending] = useState(false);

  const redirectTo = (location.state as { from?: string } | null)?.from || '/';

  const validate = () => {
    if (!USERNAME_PATTERN.test(username.trim())) {
      toast.error('Username must be 3–20 characters using letters, numbers or underscores');
      return false;
    }
    if (password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return false;
    }
    if (tab === 'signup' && !agreed) {
      toast.error('Please accept the User Agreement and Privacy Policy');
      return false;
    }
    return true;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      if (tab === 'signin') {
        const { error } = await signInWithUsername(username, password);
        if (error) throw error;
        toast.success('Welcome back to VisionCraft');
        navigate(redirectTo, { replace: true });
      } else {
        const { error, needsConfirmation } = await signUpWithUsername(username, password, displayName);
        if (error) throw error;
        if (needsConfirmation) {
          toast.success('Account created. Check your inbox to confirm the address before signing in.');
          setTab('signin');
        } else {
          toast.success('Studio ready. Let’s create something.');
          navigate(redirectTo, { replace: true });
        }
      }
    } catch (error) {
      toast.error((error as Error).message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async () => {
    if (!USERNAME_PATTERN.test(resetName.trim())) {
      toast.error('Enter the username you registered with');
      return;
    }
    setResetSending(true);
    const { error } = await requestPasswordReset(resetName);
    setResetSending(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setResetOpen(false);
    toast.success('If that account exists, a recovery link is on its way.');
  };

  return (
    <div className="flex min-h-screen w-full flex-col md:flex-row">
      <section className="relative flex flex-1 flex-col justify-between overflow-hidden bg-sidebar px-6 py-10 md:px-12 md:py-14">
        <div className="glow-orb -left-24 top-10 h-72 w-72 bg-primary/40" />
        <div className="glow-orb bottom-0 right-0 h-80 w-80 bg-accent/30" />
        <div className="relative z-10">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-primary shadow-card">
              <Sparkles className="h-5 w-5 text-primary-foreground" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-sidebar-foreground">VisionCraft AI</span>
          </div>
          <h1 className="mt-10 max-w-md text-balance text-3xl font-semibold leading-tight text-sidebar-foreground md:mt-16 md:text-4xl">
            The creative studio that never asks for a credit card.
          </h1>
          <p className="mt-4 max-w-md text-pretty text-sm leading-relaxed text-sidebar-foreground/70 md:text-base">
            Generate video, images and animation from a single prompt. Every tool is unlocked — no credits, no
            subscriptions, no watermarks.
          </p>
        </div>
        <ul className="relative z-10 mt-10 space-y-4 md:mt-0">
          {HIGHLIGHTS.map((item) => (
            <li key={item.title} className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5">
                <item.icon className="h-4 w-4 text-primary" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-sidebar-foreground">{item.title}</p>
                <p className="text-pretty text-xs text-sidebar-foreground/60">{item.copy}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-1 items-center justify-center px-4 py-10 md:px-10">
        <div className="w-full max-w-md">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-card md:p-8">
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="signin">Sign in</TabsTrigger>
                <TabsTrigger value="signup">Create account</TabsTrigger>
              </TabsList>

              <TabsContent value="signin" className="mt-6">
                <h2 className="text-balance text-xl font-semibold">Welcome back</h2>
                <p className="mt-1 text-pretty text-sm text-muted-foreground">
                  Sign in to reach your projects and generation history.
                </p>
              </TabsContent>
              <TabsContent value="signup" className="mt-6">
                <h2 className="text-balance text-xl font-semibold">Create your studio</h2>
                <p className="mt-1 text-pretty text-sm text-muted-foreground">
                  Free forever. No card, no credits, no quotas.
                </p>
              </TabsContent>
            </Tabs>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username">Username</Label>
                <Input
                  id="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="your_studio"
                  autoComplete="username"
                  className="px-3"
                />
              </div>

              {tab === 'signup' && (
                <div className="space-y-2">
                  <Label htmlFor="displayName">Display name</Label>
                  <Input
                    id="displayName"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    placeholder="How your work is credited"
                    className="px-3"
                  />
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="password">Password</Label>
                  {tab === 'signin' && (
                    <Dialog open={resetOpen} onOpenChange={setResetOpen}>
                      <DialogTrigger asChild>
                        <button type="button" className="text-xs font-medium text-primary hover:underline">
                          Forgot password?
                        </button>
                      </DialogTrigger>
                      <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
                        <DialogHeader>
                          <DialogTitle>Recover your account</DialogTitle>
                          <DialogDescription>
                            Enter your username and we will send a recovery link to the address registered on the
                            account.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-2">
                          <Label htmlFor="reset-username">Username</Label>
                          <Input
                            id="reset-username"
                            value={resetName}
                            onChange={(event) => setResetName(event.target.value)}
                            placeholder="your_studio"
                            className="px-3"
                          />
                        </div>
                        <DialogFooter>
                          <Button type="button" onClick={handleReset} disabled={resetSending}>
                            {resetSending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Send recovery link
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  )}
                </div>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 6 characters"
                  autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                  className="px-3"
                />
              </div>

              {tab === 'signup' && (
                <label className="flex min-h-12 items-start gap-3 rounded-lg border border-border bg-muted/40 p-3">
                  <Checkbox
                    checked={agreed}
                    onCheckedChange={(value) => setAgreed(value === true)}
                    className="mt-0.5"
                  />
                  <span className="text-pretty text-xs leading-relaxed text-muted-foreground">
                    I agree to the User Agreement and Privacy Policy. My generated media is stored on this account and
                    only shared when I mark it public.
                  </span>
                </label>
              )}

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="mr-2 h-4 w-4" />
                )}
                {tab === 'signin' ? 'Sign in' : 'Create account'}
              </Button>
            </form>
          </div>

          <p className="mt-6 text-center text-pretty text-xs text-muted-foreground">
            VisionCraft AI runs on open generation engines. If an engine is unavailable the studio tells you instead of
            faking a result.
          </p>
        </div>
      </section>
    </div>
  );
}
