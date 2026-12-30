import type { ReactNode } from 'react';
import OverviewPage from './pages/OverviewPage';
import VideoStudioPage from './pages/VideoStudioPage';
import ImageStudioPage from './pages/ImageStudioPage';
import CinemaStudioPage from './pages/CinemaStudioPage';
import AnimationStudioPage from './pages/AnimationStudioPage';
import CharacterStudioPage from './pages/CharacterStudioPage';
import VideoEditorPage from './pages/VideoEditorPage';
import MyCreationsPage from './pages/MyCreationsPage';
import CommunityPage from './pages/CommunityPage';
import SettingsPage from './pages/SettingsPage';

export interface RouteConfig {
  name: string;
  path: string;
  element: ReactNode;
  visible?: boolean;
  /** Accessible without login. Routes without this flag require authentication. */
  public?: boolean;
}

export const routes: RouteConfig[] = [
  { name: 'Overview', path: '/', element: <OverviewPage /> },
  { name: 'AI Video', path: '/video', element: <VideoStudioPage /> },
  { name: 'AI Image', path: '/image', element: <ImageStudioPage /> },
  { name: 'Cinema Studio', path: '/cinema', element: <CinemaStudioPage /> },
  { name: 'Animation', path: '/animation', element: <AnimationStudioPage /> },
  { name: 'Character Studio', path: '/characters', element: <CharacterStudioPage /> },
  { name: 'Video Editor', path: '/editor', element: <VideoEditorPage /> },
  { name: 'My Creations', path: '/creations', element: <MyCreationsPage /> },
  { name: 'Community', path: '/community', element: <CommunityPage /> },
  { name: 'Settings', path: '/settings', element: <SettingsPage /> },
];
