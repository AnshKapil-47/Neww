import type { ReactNode } from 'react';
import { CommandPaletteProvider } from './components/CommandPalette';
import { ProjectDialogsProvider } from './components/ProjectDialogs';
import { Toaster } from './components/ui/toaster';
import { AuthProvider } from './lib/auth';
import { ProjectsProvider } from './lib/projects';
import { ThemeProvider } from './lib/theme';

/** Everything the pages read from context. Must be rendered inside a Router (the palette and dialogs navigate). */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ProjectsProvider>
          <ProjectDialogsProvider>
            <CommandPaletteProvider>
              {children}
              <Toaster />
            </CommandPaletteProvider>
          </ProjectDialogsProvider>
        </ProjectsProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
